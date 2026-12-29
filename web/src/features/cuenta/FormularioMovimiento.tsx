import { ERRORES, formatearSoles, MEDIOS, nuevoMovimiento } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { useLocation, useSearchParams } from 'react-router';
import { ErrorApi, type api, type CuentaCliente } from '../../api';
import { useAvisos, type Aviso } from '../../app/avisos';
import { ahoraEnLima } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo, MensajeDeError } from '../../ui/Campo';
import { Segmentado } from '../../ui/Filtros';
import { ConfirmarPago } from './ConfirmarPago';
import { loQueCubre } from './loQueCubre';
import {
  centimosDe,
  claveAnotar,
  erroresDeCampo,
  esLoMismo,
  provisional,
  useAnotar,
  type Anotado,
  type Datos,
  type DatosPago,
} from './useAnotar';

const T = TEXTOS.anotar;

/** Lo que entra en el esquema: el monto como se escribió, en soles. */
type Valores = Parameters<typeof api.registrarMovimiento>[1];

const limpio = (tipo: Valores['tipo'] = 'fiado'): Valores => ({
  tipo,
  monto: '',
  descripcion: tipo === 'pago' ? T.precargada.efectivo : '',
  fechaCompra: ahoraEnLima(),
  medio: 'efectivo',
});

const esPrecargada = (texto: string) =>
  texto.trim() === '' || Object.values<string>(T.precargada).includes(texto);

interface Props {
  cuenta: CuentaCliente;
  /** Hay un fiado o un pago sin respuesta, aunque se haya enviado antes de salir y volver. */
  anotando: boolean;
}

/** El formulario fijo de la cuenta: anota un fiado o, tras confirmarlo, un pago. */
export function FormularioMovimiento({ cuenta, anotando }: Props) {
  const {
    cliente,
    cuenta: { saldo },
    movimientos,
  } = cuenta;
  const { mutate, resolver } = useAnotar(cliente);
  const { avisar, cerrar } = useAvisos();
  const aviso = useRef<number | null>(null);
  /** Lo último que se quiso anotar aquí, si se quedó sin respuesta. */
  const sinRespuesta = useRef<Datos | null>(null);
  const consultas = useQueryClient();
  const [params] = useSearchParams();
  // `?registrar=` solo decide cómo se abre (E2.3 §2)
  const [registrar] = useState(() => params.get('registrar'));
  const idErrorMedio = useId();
  const [porConfirmar, setPorConfirmar] = useState<DatosPago | null>(null);
  // Dos envíos seguidos anotarían lo mismo dos veces. No espera a que se vuelva a dibujar, como `anotando`
  const yaSeAnota = () => consultas.isMutating({ mutationKey: claveAnotar(cliente.id) }) > 0;
  const {
    clearErrors,
    control,
    formState: { errors, dirtyFields },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    reset,
    resetField,
    setError,
    setFocus,
    setValue,
  } = useForm<Valores, unknown, Valores>({
    // `raw`: al API va el monto como se escribió, sin pasarlo a céntimos (ADR-02)
    resolver: zodResolver(nuevoMovimiento, undefined, { raw: true }),
    defaultValues: limpio(registrar === 'pago' ? 'pago' : 'fiado'),
  });
  const tipo = useWatch({ control, name: 'tipo' });

  const { key: visita } = useLocation();
  const sinMovimientos = movimientos.length === 0;
  const alAbrir = useRef(registrar === 'pago' || registrar === 'fiado');
  useEffect(() => {
    // Sin movimientos, también (E2.3 §5), y cada vez que se llega: «Ver su cuenta» puede llevar a esta misma
    const empiezaEnMonto = alAbrir.current || sinMovimientos;
    alAbrir.current = false;
    if (empiezaEnMonto && document.activeElement?.matches('body, main, h1')) setFocus('monto');
  }, [visita, sinMovimientos, setFocus]);

  const fechaTocada = Boolean(dirtyFields.fechaCompra);
  useEffect(() => {
    if (fechaTocada) return;
    // Si nadie la cambió, la fecha sigue siendo la de este momento (RN-09)
    const alDia = () => {
      if (document.activeElement?.getAttribute('name') !== 'fechaCompra')
        resetField('fechaCompra', { defaultValue: ahoraEnLima() });
    };
    const reloj = setInterval(alDia, 20_000);
    document.addEventListener('visibilitychange', alDia);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alDia);
    };
  }, [fechaTocada, resetField]);

  const quitarAviso = useCallback(() => {
    if (aviso.current !== null) cerrar(aviso.current);
    aviso.current = null;
  }, [cerrar]);
  const mostrar = (nuevo: Aviso) => {
    quitarAviso();
    aviso.current = avisar(nuevo);
  };
  // Lo que dice es de este formulario: al salir de la cuenta, se va
  useEffect(() => quitarAviso, [quitarAviso]);

  /** «Reintentar» se dibujó antes de la recarga: su `saldo` puede ser viejo. */
  const saldoAhora = () =>
    consultas.getQueryData<CuentaCliente>(['cuenta', cliente.id])?.cuenta.saldo ?? saldo;

  const loEscrito = (): Datos => {
    const { tipo: elegido, monto, descripcion, fechaCompra } = getValues();
    const fechaAMano = getFieldState('fechaCompra').isDirty;
    const escrito = { monto: String(monto), descripcion, fechaCompra, fechaAMano };
    return elegido === 'pago'
      ? { ...escrito, tipo: elegido, medio: getValues('medio') ?? 'efectivo' }
      : { ...escrito, tipo: elegido };
  };
  const sigueEscrito = (datos: Datos) => esLoMismo(datos, loEscrito());

  /** T-80. Si se confirmaba otro pago, la descripción aclara cuál es el que se registró. */
  const avisarExito = (
    { tipo: anotado, monto, descripcion }: Anotado['movimiento'],
    seConfirmabaOtro: boolean,
  ) => {
    sinRespuesta.current = null;
    const soles = formatearSoles(monto);
    const titulo =
      anotado === 'fiado'
        ? T.fiadoAnotado(soles)
        : seConfirmabaOtro
          ? T.pagoDescubierto(soles, descripcion)
          : T.pagoRegistrado(soles);
    mostrar({ tipo: 'exito', titulo });
  };

  // Con la ventana abierta, el foco no puede ir al formulario: espera a que se cierre
  const alCerrarseAMonto = useRef(false);
  useEffect(() => {
    if (porConfirmar || !alCerrarseAMonto.current) return;
    alCerrarseAMonto.current = false;
    setFocus('monto');
  }, [porConfirmar, setFocus]);

  const alRecargar = useEffectEvent((recargada: CuentaCliente) => {
    const resuelto = resolver(recargada);
    // Ya muestra el envío que se quedó sin respuesta: «Reintentar» lo anotaría otra vez.
    // Si se envió antes de salir y volver, solo importa si justo se está confirmando un pago
    if (resuelto && (sinRespuesta.current || porConfirmar)) {
      const eraEste = sigueEscrito(resuelto.datos);
      // El otro puede estar en la ventana, o ya confirmado y sin salir porque no se pudo mirar la cuenta
      const fallido = sinRespuesta.current;
      const seConfirmabaOtro =
        (porConfirmar !== null && !eraEste) ||
        (fallido?.tipo === 'pago' && !esLoMismo(resuelto.datos, fallido));
      if (porConfirmar) {
        // Si era de otro pago, sigue escrito para confirmarlo con la deuda de ahora
        alCerrarseAMonto.current = true;
        setPorConfirmar(null);
      } else if (eraEste) setFocus('monto');
      if (eraEste) reset(limpio());
      avisarExito(resuelto.movimiento, seConfirmabaOtro);
      if (eraEste) return;
    }
    // La deuda bajó con la confirmación abierta y el pago ya no cabe
    if (porConfirmar && !cabeEnLaDeuda(porConfirmar)) setPorConfirmar(null);
  });
  useEffect(() => {
    if (!anotando) alRecargar(cuenta);
  }, [anotando, cuenta]);

  const anotar = (datos: Datos) => {
    if (yaSeAnota()) return;
    quitarAviso();
    // «Reintentar» llega aquí sin pasar por la confirmación
    if (datos.tipo === 'pago' && !cabeEnLaDeuda(datos)) return;
    mutate(datos, {
      onSuccess: ({ movimiento, datos: anotados }) => {
        // Antes de `reset`, que olvida los campos hasta que se vuelven a dibujar
        setFocus('monto');
        // Si lo anotado fue un envío anterior y ya se escribió otra cosa, eso se conserva
        if (sigueEscrito(anotados)) reset(limpio());
        avisarExito(movimiento, datos.tipo === 'pago' && !esLoMismo(anotados, datos));
      },
      onError: (error) => {
        sinRespuesta.current = error instanceof ErrorApi && error.sinRespuesta ? datos : null;
        const enCampos = erroresDeCampo(error);
        // Al revés, para que el foco quede en el primero
        for (const { campo, ...detalle } of enCampos.toReversed())
          setError(campo, detalle, { shouldFocus: true });
        if (enCampos.length > 0) return;
        mostrar({
          tipo: 'error',
          ...(datos.tipo === 'pago'
            ? {
                titulo: T.pagoFallido,
                detalle: T.saldoVolvio(formatearSoles(saldoAhora())),
              }
            : { titulo: error.message }),
          ...(error instanceof ErrorApi &&
            error.sinRespuesta && {
              boton: {
                texto: TEXTOS.reintentar,
                // Si se corrigió algo, se valida y se confirma de nuevo (RN-11)
                alPulsar: () => (sigueEscrito(datos) ? anotar(datos) : void enviar()),
              },
            }),
        });
      },
    });
  };

  /** RN-10, con la deuda de ahora. El API la vuelve a comprobar. */
  const cabeEnLaDeuda = (datos: DatosPago) => {
    const deuda = saldoAhora();
    if (centimosDe(datos) <= deuda) return true;
    const message = ERRORES.PAGO_MAYOR_DEUDA.mensaje(deuda);
    setError('monto', { type: 'PAGO_MAYOR_DEUDA', message }, { shouldFocus: true });
    return false;
  };

  const enviar = handleSubmit(() => {
    if (yaSeAnota()) return;
    const datos = loEscrito();
    if (datos.tipo === 'fiado') return anotar(datos);
    quitarAviso();
    if (cabeEnLaDeuda(datos)) setPorConfirmar(datos);
  });

  const confirmar = (datos: DatosPago) => {
    // Cerrada ya: con la ventana abierta, el foco no puede ir al formulario
    flushSync(() => setPorConfirmar(null));
    anotar(datos);
  };

  // No llega a verse una deuda negativa: `alRecargar` la cierra y lo dice
  const yaNoCabe = porConfirmar !== null && centimosDe(porConfirmar) > saldo;

  const precargar = (descripcion: string) => {
    if (!esPrecargada(getValues('descripcion'))) return;
    setValue('descripcion', descripcion);
    clearErrors('descripcion');
  };
  const elegirTipo = (nuevo: Valores['tipo']) => {
    if (anotando) return;
    setValue('tipo', nuevo);
    // E-02 es solo del pago
    if (errors.monto?.type === 'PAGO_MAYOR_DEUDA') clearErrors('monto');
    quitarAviso();
    precargar(nuevo === 'pago' ? T.precargada[getValues('medio') ?? 'efectivo'] : '');
  };

  const campoMedio = register('medio', {
    onChange: () => precargar(T.precargada[getValues('medio') ?? 'efectivo']),
  });

  const errorMedio = 'medio' in errors ? errors.medio : undefined;

  return (
    <>
      <form
        noValidate
        onSubmit={(evento) => void enviar(evento)}
        className="flex flex-col gap-3 rounded-[14px] border border-borde bg-superficie px-4 py-3.5"
      >
        <Segmentado {...T.tipo} valor={tipo} alElegir={elegirTipo} />
        <Campo
          etiqueta={T.monto}
          prefijo="S/"
          error={errors.monto?.message}
          inputMode="decimal"
          autoComplete="off"
          // Al terminar se limpia: lo que se escriba mientras guarda se perdería
          readOnly={anotando}
          {...register('monto')}
        />
        {tipo === 'pago' && (
          <fieldset aria-describedby={errorMedio ? idErrorMedio : undefined}>
            <legend className="mb-1.5 font-semibold">{T.comoPago}</legend>
            <div className="flex flex-wrap gap-1.5">
              {MEDIOS.map((medio) => (
                <label
                  key={medio}
                  className="relative flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] border-borde-control px-3.5 has-checked:border-primario has-checked:bg-primario has-checked:font-bold has-checked:text-sobre-primario"
                >
                  <input
                    type="radio"
                    value={medio}
                    className="sr-only"
                    // Un radio no tiene `readOnly`
                    onClick={(evento) => {
                      if (anotando) evento.preventDefault();
                    }}
                    {...campoMedio}
                  />
                  {T.medios[medio]}
                </label>
              ))}
            </div>
            {errorMedio && <MensajeDeError id={idErrorMedio}>{errorMedio.message}</MensajeDeError>}
          </fieldset>
        )}
        <Campo
          etiqueta={T.descripcion}
          error={errors.descripcion?.message}
          placeholder={tipo === 'fiado' ? T.ejemplo : undefined}
          autoComplete="off"
          readOnly={anotando}
          {...register('descripcion')}
        />
        <Campo
          etiqueta={T.fecha}
          type="datetime-local"
          error={errors.fechaCompra?.message}
          readOnly={anotando}
          {...register('fechaCompra')}
        />
        {tipo === 'pago' && (
          <p className="rounded-lg bg-pendiente-fondo px-2.5 py-2 text-pendiente">
            {/* Con espacio duro, el monto no se parte en dos líneas */}
            {T.nota(formatearSoles(saldo).replace(' ', '\u00a0'))}
          </p>
        )}
        <Boton type="submit" className="min-h-13">
          {anotando ? T.guardando : T.boton[tipo]}
        </Boton>
      </form>
      {porConfirmar && !yaNoCabe && (
        <ConfirmarPago
          nombre={cliente.nombre}
          monto={centimosDe(porConfirmar)}
          medio={porConfirmar.medio}
          saldo={saldo}
          cubre={loQueCubre(movimientos, provisional(porConfirmar))}
          alConfirmar={() => confirmar(porConfirmar)}
          alCerrar={() => setPorConfirmar(null)}
        />
      )}
    </>
  );
}
