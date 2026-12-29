import { formatearSoles } from '@fiadofacil/shared';
import type { FiadoListado } from '../../api';
import { formatearCelular, formatearFechaCorta, formatearFechaHora } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { Icono } from '../../ui/Icono';
import { Tarjeta } from '../../ui/Tarjeta';

const T = TEXTOS.fiados;
const ESTADO = TEXTOS.movimiento;

const COLORES = {
  pendiente: 'bg-pendiente-fondo text-pendiente',
  parcial: 'bg-parcial-fondo text-parcial',
  pagado: 'bg-pagado-fondo text-pagado',
  anulado: 'bg-anulado-fondo text-anulado',
} as const;

/** La tarjeta completa (E2.3 §3). */
export function TarjetaFiado({ fiado }: { fiado: FiadoListado }) {
  const { cliente, descripcion, monto, falta, estado, editado, anulado } = fiado;
  const { id, nombre, celular } = cliente;
  // Del fiado y no del filtro: mientras se actualiza se ve la lista anterior
  const porCobrar = estado === 'pendiente' || estado === 'parcial';
  const tachado = anulado ? 'text-secundario line-through' : '';
  const cuenta = `/clientes/${id}`;
  return (
    <Tarjeta>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={`min-w-0 text-[17px] font-bold wrap-anywhere lg:text-lg ${tachado}`}>
          {descripcion}
        </h2>
        <span className={`text-[17px] font-extrabold whitespace-nowrap lg:text-lg ${tachado}`}>
          {formatearSoles(monto)}
        </span>
      </div>
      <p className="wrap-anywhere text-secundario">
        {nombre} · <span className="whitespace-nowrap">{formatearCelular(celular)}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${COLORES[estado]}`}
        >
          {estado === 'anulado' && <Icono nombre="anulado" tamano={16} />}
          {estado === 'parcial' ? ESTADO.parcial(formatearSoles(falta)) : ESTADO[estado]}
        </span>
        {editado && <span className="text-secundario">{ESTADO.editado}</span>}
      </div>
      {anulado && <p className="wrap-anywhere">{T.anulado(anulado.motivo)}</p>}
      <p>
        {formatearFechaHora(fiado.fechaCompra)}{' '}
        <span className="whitespace-nowrap text-secundario">
          · {ESTADO.anotado(formatearFechaCorta(fiado.registradoEn))}
        </span>
      </p>
      <div className="mt-auto grid auto-cols-fr grid-flow-col gap-2 text-center *:px-2">
        <EnlaceBoton
          to={cuenta}
          variante="secundario"
          aria-label={TEXTOS.clientes.de(T.verCuenta, nombre)}
        >
          {T.verCuenta}
        </EnlaceBoton>
        {porCobrar && (
          <EnlaceBoton
            to={`${cuenta}?registrar=pago`}
            aria-label={TEXTOS.clientes.de(T.registrarPago, nombre)}
          >
            {T.registrarPago}
          </EnlaceBoton>
        )}
      </div>
    </Tarjeta>
  );
}
