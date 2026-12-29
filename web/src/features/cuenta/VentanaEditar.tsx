import { cambioFiado } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { api, type Movimiento } from '../../api';
import { ahoraEnLima } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campo';
import { Dialogo } from '../../ui/Dialogo';
import { BloqueError } from '../../ui/Estados';
import { useCorregir, type PropsVentana } from './useCorregir';

const T = TEXTOS.editarFiado;
const EDITABLES = ['monto', 'descripcion', 'fechaCompra'] as const;
type Editable = (typeof EDITABLES)[number];
const CAMPOS = [...EDITABLES, 'motivo'] as const;

/** Lo que entra en el esquema: el monto como se escribió, en soles. */
type Valores = Parameters<typeof api.editarFiado>[1];

const valoresDe = ({ monto, descripcion, fechaCompra }: Movimiento): Valores => ({
  monto: (monto / 100).toFixed(2),
  descripcion,
  fechaCompra: ahoraEnLima(new Date(fechaCompra)),
  motivo: '',
});

/**
 * Solo lo que cambió, como se escribió. El campo de la fecha no tiene segundos: enviarla
 * sin que nadie la toque dejaría un cambio falso en el historial.
 * Lo que está en duda cuenta aunque se vea igual: el servidor pudo haber guardado otro valor.
 */
function cambiosDe(escrito: Valores, movimiento: Movimiento, enDuda: Valores = {}): Valores {
  const { monto, descripcion, fechaCompra } = escrito;
  const cambios: Valores = {};
  // «6» y «6.00» son lo mismo. Si no es un monto, cuenta como cambio y al enviar sale su mensaje
  const mismoMonto = cambioFiado.safeParse({ monto }).data?.monto === movimiento.monto;
  if (monto !== undefined && (!mismoMonto || enDuda.monto !== undefined)) cambios.monto = monto;
  const mismaDescripcion = descripcion?.trim() === movimiento.descripcion;
  if (descripcion !== undefined && (!mismaDescripcion || enDuda.descripcion !== undefined))
    cambios.descripcion = descripcion;
  const mismaFecha = fechaCompra === valoresDe(movimiento).fechaCompra;
  if (fechaCompra !== undefined && (!mismaFecha || enDuda.fechaCompra !== undefined))
    cambios.fechaCompra = fechaCompra;
  return cambios;
}

const vacio = (cambios: Valores) => Object.keys(cambios).length === 0;

/** De lo enviado, lo que el fiado todavía no tiene. */
function queFalta(enviado: Valores, movimiento: Movimiento): Valores | null {
  const cambios = cambiosDe(enviado, movimiento);
  if (vacio(cambios)) return null;
  return { ...cambios, ...(enviado.motivo && { motivo: enviado.motivo }) };
}

/** Solo un fiado pendiente (RN-17 y RN-20). */
export function VentanaEditar({ cliente, movimiento, alCerrar }: PropsVentana) {
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<Valores, unknown, Valores>({
    // `raw`: al API va el monto como se escribió, sin pasarlo a céntimos (ADR-02)
    resolver: zodResolver(cambioFiado, undefined, { raw: true }),
    defaultValues: valoresDe(movimiento),
  });

  // Si la cuenta se recarga, lo que la persona cambió se queda y lo demás muestra el valor de ahora
  const tocados = useRef(new Set<Editable>());
  const alCambiar = useEffectEvent(() => {
    const actuales = valoresDe(movimiento);
    for (const campo of EDITABLES)
      if (!tocados.current.has(campo)) setValue(campo, actuales[campo]);
  });
  const { monto, descripcion, fechaCompra } = movimiento;
  useLayoutEffect(() => alCambiar(), [monto, descripcion, fechaCompra]);

  const { guardar, guardando, errorGeneral, sinResolver } = useCorregir({
    cliente,
    movimiento,
    alCerrar,
    enviar: (datos: Valores) => api.editarFiado(movimiento.id, datos),
    queFalta,
    hayMas: (guardado) => {
      const cambios = cambiosDe(getValues(), movimiento);
      // Lo que ya se guardó deja de ser un cambio de la persona
      for (const campo of EDITABLES)
        if (campo in guardado && !(campo in cambios)) tocados.current.delete(campo);
      return !vacio(cambios);
    },
    falloAlSalir: T.falloAlSalir(cliente.nombre),
    campos: CAMPOS,
    alFallarCampo: (campo, error) => setError(campo, error, { shouldFocus: true }),
  });

  const registrar = (campo: Editable) =>
    register(campo, {
      onChange: () => {
        if (campo in cambiosDe(getValues(), movimiento, sinResolver)) tocados.current.add(campo);
        else tocados.current.delete(campo);
      },
    });
  const sinCambios = vacio(cambiosDe(useWatch({ control }), movimiento, sinResolver));

  const enviar = handleSubmit((datos) => {
    const motivo = datos.motivo?.trim();
    guardar({ ...cambiosDe(datos, movimiento, sinResolver), ...(motivo && { motivo }) });
  });

  return (
    <Dialogo titulo={T.titulo} alCerrar={alCerrar} fija={guardando}>
      <form noValidate onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-3.5">
        <Campo
          etiqueta={TEXTOS.anotar.monto}
          prefijo="S/"
          error={errors.monto?.message}
          inputMode="decimal"
          autoComplete="off"
          data-foco-inicial
          readOnly={guardando}
          {...registrar('monto')}
        />
        <Campo
          etiqueta={TEXTOS.anotar.descripcion}
          error={errors.descripcion?.message}
          autoComplete="off"
          readOnly={guardando}
          {...registrar('descripcion')}
        />
        <Campo
          etiqueta={TEXTOS.anotar.fecha}
          type="datetime-local"
          error={errors.fechaCompra?.message}
          readOnly={guardando}
          {...registrar('fechaCompra')}
        />
        <Campo
          etiqueta={T.motivo}
          error={errors.motivo?.message}
          autoComplete="off"
          readOnly={guardando}
          {...register('motivo')}
        />
        {errorGeneral && <BloqueError titulo={errorGeneral} />}
        <Boton type="submit" disabled={sinCambios && !guardando} className="min-h-13">
          {guardando ? TEXTOS.anotar.guardando : T.guardar}
        </Boton>
      </form>
    </Dialogo>
  );
}
