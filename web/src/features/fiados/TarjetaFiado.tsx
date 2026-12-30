import { formatearSoles } from '@fiadofacil/shared';
import type { FiadoListado } from '../../api';
import { formatearCelular, formatearFechaCorta, formatearFechaHora } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { Barra, BarraBoton, TextoCargando } from '../../ui/Estados';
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

/** Mientras carga: los mismos renglones y botones, en gris. */
export function EsqueletoFiado({ primera }: { primera: boolean }) {
  return (
    <Tarjeta role="presentation">
      <div className="flex justify-between gap-2 text-[17px] lg:text-lg">
        <span className="flex-1">{primera ? <TextoCargando /> : <Barra />}</span>
        <span className="w-1/4">
          <Barra className="w-full" />
        </span>
      </div>
      <Barra />
      <span className="py-0.5 text-[13px]">
        <Barra className="w-2/5" />
      </span>
      <div>
        <Barra className="w-4/5" />
        {/* En las de PC angostas, la fecha ocupa dos renglones */}
        <div className="text-[13px] max-lg:hidden min-[85rem]:hidden">
          <Barra className="w-2/5" />
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2">
        <BarraBoton />
        <BarraBoton />
      </div>
    </Tarjeta>
  );
}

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
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold ${COLORES[estado]}`}
        >
          {estado === 'anulado' && <Icono nombre="anulado" tamano={16} />}
          {estado === 'parcial' ? ESTADO.parcial(formatearSoles(falta)) : ESTADO[estado]}
        </span>
        {editado && (
          <span className="rounded-full border border-borde-control px-2.5 py-0.5 text-[13px] font-semibold text-secundario">
            {ESTADO.editado}
          </span>
        )}
      </div>
      {anulado && <p className="wrap-anywhere">{T.anulado(anulado.motivo)}</p>}
      <p>
        {/* Si no cabe en un renglón, el punto se queda al final del primero */}
        <span className="whitespace-nowrap">
          {formatearFechaHora(fiado.fechaCompra)}{' '}
          <span className="text-[13px] text-secundario">·</span>
        </span>{' '}
        <span className="text-[13px] whitespace-nowrap text-secundario">
          {ESTADO.anotado(formatearFechaCorta(fiado.registradoEn))}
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
