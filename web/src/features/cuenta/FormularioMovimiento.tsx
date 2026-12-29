import { formatearSoles, MEDIOS, nuevoMovimiento, type Medio } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { api, ErrorApi, type CuentaCliente } from '../../api';
import { ahoraEnLima } from '../../app/formato';
import { olvidarListados } from '../../app/olvidarListados';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campo';
import { BloqueError } from '../../ui/Estados';
import { Segmentado } from '../../ui/Filtros';

const T = TEXTOS.anotar;
const CAMPOS = ['monto', 'descripcion', 'fechaCompra'] as const;

interface Valores {
  tipo: 'fiado' | 'pago';
  monto: string;
  descripcion: string;
  fechaCompra: string;
  medio: Medio;
}

const limpio = (): Valores & { tipo: 'fiado' } => ({
  tipo: 'fiado',
  monto: '',
  descripcion: '',
  fechaCompra: ahoraEnLima(),
  medio: 'efectivo',
});

const esPrecargada = (texto: string) =>
  texto.trim() === '' || Object.values<string>(T.precargada).includes(texto);

interface Props {
  clienteId: number;
  saldo: number;
  /** Sin movimientos, el foco va a Monto (E2.3 §5). */
  sinMovimientos: boolean;
}

/** El formulario fijo de la cuenta: anota un fiado o prepara un pago. */
export function FormularioMovimiento({ clienteId, saldo, sinMovimientos }: Props) {
  const consultas = useQueryClient();
  const [aviso, setAviso] = useState('');
  // Dos envíos seguidos anotarían la deuda dos veces
  const guardando = useRef(false);
  const {
    clearErrors,
    control,
    formState: { errors, dirtyFields },
    getValues,
    handleSubmit,
    register,
    reset,
    resetField,
    setError,
    setFocus,
    setValue,
  } = useForm({
    // `raw`: al API va el monto como se escribió, sin pasarlo a céntimos (ADR-02)
    resolver: zodResolver(nuevoMovimiento, undefined, { raw: true }),
    defaultValues: limpio(),
  });
  const tipo = useWatch({ control, name: 'tipo' });

  const vacioAlEntrar = useRef(sinMovimientos);
  useEffect(() => {
    const { activeElement } = document;
    const libre = activeElement === document.body || activeElement?.tagName === 'H1';
    if (vacioAlEntrar.current && libre) setFocus('monto');
  }, [setFocus]);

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

  const anotar = useMutation({
    mutationFn: (datos: Omit<Valores, 'medio' | 'tipo'>) =>
      api.registrarMovimiento(clienteId, { ...datos, tipo: 'fiado' }),
    onSuccess: ({ cuenta, movimiento }) => {
      // El saldo sube con esta respuesta, aunque la recarga de abajo falle
      consultas.setQueryData<CuentaCliente>(
        ['cuenta', clienteId],
        (antes) =>
          antes && {
            ...antes,
            cuenta,
            // Si la cuenta se recargó mientras se guardaba, ya lo trae
            movimientos: [
              ...antes.movimientos.filter(({ id }) => id !== movimiento.id),
              movimiento,
            ],
          },
      );
      void consultas.invalidateQueries({ queryKey: ['cuenta', clienteId] });
      olvidarListados(consultas);
    },
  });

  const enviar = handleSubmit(() => {
    const { monto, descripcion, fechaCompra, tipo: elegido } = getValues();
    // El pago se confirma antes de registrarlo (RN-11): lo conecta T16
    if (elegido === 'pago' || guardando.current) return;
    guardando.current = true;
    setAviso('');
    anotar.mutate(
      { monto: String(monto), descripcion, fechaCompra },
      {
        onSuccess: ({ movimiento }) => {
          // Antes de `reset`, que olvida los campos hasta que se vuelven a dibujar
          setFocus('monto');
          reset(limpio());
          setAviso(T.fiadoAnotado(formatearSoles(movimiento.monto), movimiento.descripcion));
        },
        onError: (error) => {
          if (!(error instanceof ErrorApi)) return;
          // Al revés, para que el foco quede en el primero
          for (const campo of CAMPOS.toReversed()) {
            const message = error.campos[campo];
            if (message) setError(campo, { type: error.codigo, message }, { shouldFocus: true });
          }
        },
        onSettled: () => (guardando.current = false),
      },
    );
  });

  const precargar = (descripcion: string) => {
    if (!esPrecargada(getValues('descripcion'))) return;
    setValue('descripcion', descripcion);
    clearErrors('descripcion');
  };
  const elegirTipo = (nuevo: Valores['tipo']) => {
    if (guardando.current) return;
    setValue('tipo', nuevo);
    setAviso('');
    anotar.reset();
    precargar(nuevo === 'pago' ? T.precargada[getValues('medio') ?? 'efectivo'] : '');
  };

  const campoMedio = register('medio', {
    onChange: () => precargar(T.precargada[getValues('medio') ?? 'efectivo']),
  });

  const fallo = anotar.error instanceof ErrorApi ? anotar.error : null;
  const enUnCampo = CAMPOS.some((campo) => fallo?.campos[campo]);

  return (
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
        readOnly={anotar.isPending}
        {...register('monto')}
      />
      {tipo === 'pago' && (
        <fieldset>
          <legend className="mb-1.5 font-semibold">{T.comoPago}</legend>
          <div className="flex flex-wrap gap-1.5">
            {MEDIOS.map((medio) => (
              <label
                key={medio}
                className="relative flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] border-borde-control px-3.5 has-checked:border-primario has-checked:bg-primario has-checked:font-bold has-checked:text-sobre-primario"
              >
                <input type="radio" value={medio} className="sr-only" {...campoMedio} />
                {T.medios[medio]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Campo
        etiqueta={T.descripcion}
        error={errors.descripcion?.message}
        placeholder={tipo === 'fiado' ? T.ejemplo : undefined}
        autoComplete="off"
        readOnly={anotar.isPending}
        {...register('descripcion')}
      />
      <Campo
        etiqueta={T.fecha}
        type="datetime-local"
        error={errors.fechaCompra?.message}
        readOnly={anotar.isPending}
        {...register('fechaCompra')}
      />
      {tipo === 'pago' && (
        <p className="rounded-lg bg-pendiente-fondo px-2.5 py-2 text-pendiente">
          {/* Con espacio duro, el monto no se parte en dos líneas */}
          {T.nota(formatearSoles(saldo).replace(' ', '\u00a0'))}
        </p>
      )}
      {fallo && !enUnCampo && <BloqueError titulo={fallo.message} />}
      <Boton type="submit" className="min-h-13">
        {anotar.isPending ? T.guardando : T.boton[tipo]}
      </Boton>
      <p role="status" className="font-semibold wrap-anywhere text-pagado empty:-mt-3">
        {aviso}
      </p>
    </form>
  );
}
