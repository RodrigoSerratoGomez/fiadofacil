import { formatearSoles } from '@fiadofacil/shared';
import type { Cambio } from '../../api';
import { formatearFechaCorta, formatearFechaHora } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Dialogo } from '../../ui/Dialogo';
import type { PropsVentana } from './useCorregir';

const T = TEXTOS.cambios;

const CAMPOS = {
  monto: TEXTOS.anotar.monto,
  descripcion: TEXTOS.anotar.descripcion,
  fechaCompra: TEXTOS.anotar.fecha,
} as const;

function valoresDe(cambio: Cambio): [anterior: string, nuevo: string] {
  if (cambio.campo === 'monto')
    return [formatearSoles(cambio.anterior), formatearSoles(cambio.nuevo)];
  const { campo, anterior, nuevo } = cambio;
  return campo === 'fechaCompra'
    ? [formatearFechaHora(anterior), formatearFechaHora(nuevo)]
    : [anterior, nuevo];
}

/** El historial de un fiado (RN-18), de solo lectura. */
export function VentanaCambios({ movimiento: { descripcion, cambios }, alCerrar }: PropsVentana) {
  return (
    <Dialogo titulo={T.titulo} alCerrar={alCerrar}>
      <p className="font-bold wrap-anywhere">{descripcion}</p>
      <ol className="flex flex-col gap-2.5">
        {cambios.map((cambio, i) => {
          const [anterior, nuevo] = valoresDe(cambio);
          return (
            <li
              key={i}
              className="flex flex-col gap-0.5 border-l-3 border-borde-control py-0.5 pl-3 wrap-anywhere"
            >
              <span className="text-[13px] text-secundario">{formatearFechaCorta(cambio.en)}</span>
              <span>
                <strong>{CAMPOS[cambio.campo]}:</strong> {anterior} → {nuevo}
              </span>
              {cambio.motivo && <span className="text-secundario">{T.motivo(cambio.motivo)}</span>}
            </li>
          );
        })}
      </ol>
      <Boton
        variante="secundario"
        data-foco-inicial
        // Con Enter apretado desde «Ver cambios», la repetición la cerraría enseguida
        onKeyDown={(evento) => {
          if (evento.repeat) evento.preventDefault();
        }}
        onClick={alCerrar}
        className="min-h-12"
      >
        {TEXTOS.cerrar}
      </Boton>
    </Dialogo>
  );
}
