import { anulacion, formatearSoles } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { api } from '../../api';
import { formatearFechaHora } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campo';
import { Dialogo } from '../../ui/Dialogo';
import { BloqueError } from '../../ui/Estados';
import { useCorregir, type PropsVentana } from './useCorregir';

const T = TEXTOS.anular;
const CAMPOS = ['motivo'] as const;

/** Un fiado pendiente o un pago, siempre con motivo (RN-19 a RN-21). */
export function VentanaAnular({ cliente, movimiento, alCerrar }: PropsVentana) {
  const { id, tipo, descripcion, monto, fechaCompra } = movimiento;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(anulacion, undefined, { raw: true }),
    defaultValues: { motivo: '' },
  });
  const { guardar, guardando, errorGeneral } = useCorregir({
    cliente,
    movimiento,
    alCerrar,
    enviar: (datos: { motivo: string }) => api.anular(id, datos),
    queFalta: (datos, { anulado }) => (anulado ? null : datos),
    falloAlSalir: T.falloAlSalir[tipo](cliente.nombre),
    campos: CAMPOS,
    alFallarCampo: (campo, error) => setError(campo, error, { shouldFocus: true }),
  });
  const enviar = handleSubmit(guardar);

  return (
    <Dialogo titulo={T.titulo[tipo]} alCerrar={alCerrar} fija={guardando}>
      <div className="flex flex-col gap-0.5 rounded-xl bg-fondo px-3.5 py-3">
        <p className="font-bold wrap-anywhere">
          {descripcion} ·{' '}
          <span className="whitespace-nowrap">
            {tipo === 'pago' && '− '}
            {formatearSoles(monto)}
          </span>
        </p>
        <p className="text-sm text-secundario">{formatearFechaHora(fechaCompra)}</p>
      </div>
      <p className="text-sm text-secundario">{T.explicacion[tipo]}</p>
      <form noValidate onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-3.5">
        <Campo
          etiqueta={T.motivo}
          error={errors.motivo?.message}
          autoComplete="off"
          data-foco-inicial
          readOnly={guardando}
          {...register('motivo')}
        />
        {errorGeneral && <BloqueError titulo={errorGeneral} />}
        <Boton type="submit" variante="peligroRelleno" className="min-h-13">
          {guardando ? TEXTOS.anotar.guardando : T.titulo[tipo]}
        </Boton>
        <Boton
          variante="secundario"
          onClick={alCerrar}
          // Como la ×: mientras guarda, la ventana no se cierra (T-61)
          className={`min-h-12 ${guardando ? 'invisible' : ''}`}
        >
          {T.volver}
        </Boton>
      </form>
    </Dialogo>
  );
}
