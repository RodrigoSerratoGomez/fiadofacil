import { ERRORES, formatearSoles } from '@fiadofacil/shared';
import type { ReactNode } from 'react';
import type { Movimiento } from '../../api';
import { formatearDia, formatearFechaCorta, formatearFechaHora } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Icono } from '../../ui/Icono';
import { Tarjeta } from '../../ui/Tarjeta';
import { esProvisional } from './useAnotar';

const T = TEXTOS.movimiento;

const COLORES = {
  pendiente: 'bg-pendiente-fondo text-pendiente',
  parcial: 'bg-parcial-fondo text-parcial',
  pagado: 'bg-pagado-fondo text-pagado',
  anulado: 'bg-anulado-fondo text-anulado',
  medio: 'bg-superficie-2 text-secundario',
} as const;

function Etiqueta({ color, children }: { color: keyof typeof COLORES; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold ${COLORES[color]}`}
    >
      {children}
    </span>
  );
}

function Estado({ movimiento: { anulado, estado, falta, medio } }: { movimiento: Movimiento }) {
  const etiquetaMedio = medio && <Etiqueta color="medio">{TEXTOS.anotar.medios[medio]}</Etiqueta>;
  if (anulado)
    return (
      <>
        <Etiqueta color="anulado">
          <Icono nombre="anulado" tamano={16} />
          {T.anulado}
        </Etiqueta>
        {etiquetaMedio}
      </>
    );
  if (estado === 'pendiente') return <Etiqueta color="pendiente">{T.pendiente}</Etiqueta>;
  if (estado === 'parcial')
    return <Etiqueta color="parcial">{T.parcial(formatearSoles(falta))}</Etiqueta>;
  if (estado === 'pagado') return <Etiqueta color="pagado">{T.pagado}</Etiqueta>;
  return etiquetaMedio;
}

/** Descripción y monto arriba, y lo demás debajo. En PC, el monto y los botones van a la
 * derecha, y los botones ocupan siempre lo mismo: el monto queda en una sola columna. */
export const EN_PC =
  'grid! grid-cols-[minmax(0,1fr)_auto] items-baseline xl:grid-cols-[minmax(0,1fr)_auto_11.5rem] xl:gap-x-0';

export type NombreVentana = 'editar' | 'anular' | 'cambios';

interface Props {
  movimiento: Movimiento;
  /** Con el botón que se pulsó, para devolverle el foco. */
  alAbrir: (ventana: NombreVentana, boton: HTMLElement) => void;
}

export function TarjetaMovimiento({ movimiento, alAbrir }: Props) {
  const { tipo, descripcion, monto, anulado, estado, cambios, fechaCompra, registradoEn } =
    movimiento;
  const tachado = anulado ? 'text-secundario line-through' : '';
  const seEdita = estado === 'pendiente';
  const seAnula = seEdita || (tipo === 'pago' && !anulado && !esProvisional(movimiento));
  /** Empieza con lo que se ve y dice de qué movimiento es, con la fecha en que se anotó. */
  const boton = (ventana: NombreVentana, texto: string) => ({
    children: texto,
    'aria-label': `${texto}: ${descripcion}, ${formatearSoles(monto)}, ${formatearFechaCorta(registradoEn)}`,
    onClick: ({ currentTarget }: { currentTarget: HTMLElement }) => alAbrir(ventana, currentTarget),
  });
  return (
    <Tarjeta className={EN_PC}>
      <h2 className={`min-w-0 text-[17px] font-bold wrap-anywhere ${tachado}`}>
        {anulado && `${TEXTOS.anotar.tipo.opciones[tipo]} · `}
        {descripcion}
      </h2>
      <span
        className={`text-right text-[17px] font-extrabold whitespace-nowrap lg:text-lg xl:row-span-2 xl:self-center xl:pl-4 ${tachado}`}
      >
        {tipo === 'pago' && '− '}
        {formatearSoles(monto)}
      </span>
      <div className="col-span-2 flex flex-col gap-2 xl:col-span-1 xl:row-start-2 xl:gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Estado movimiento={movimiento} />
          {cambios.length > 0 && (
            <span className="flex items-center gap-1 text-secundario">
              <span className="text-[13px]">{T.editado} ·</span>
              <button
                type="button"
                className="min-h-11 px-1 text-base font-bold text-tinta underline underline-offset-2"
                {...boton('cambios', T.verCambios(cambios.length))}
              />
            </span>
          )}
        </div>
        {anulado && (
          <p className="wrap-anywhere">{T.anuladoEl(formatearDia(anulado.en), anulado.motivo)}</p>
        )}
        <p>
          {/* Si no cabe en un renglón, el punto se queda al final del primero */}
          <span className="whitespace-nowrap">
            {formatearFechaHora(fechaCompra)} <span className="text-[13px] text-secundario">·</span>
          </span>{' '}
          <span className="text-[13px] whitespace-nowrap text-secundario">
            {T.anotado(formatearFechaCorta(registradoEn))}
          </span>
        </p>
        {estado === 'parcial' && (
          <p className="text-sm text-secundario">{ERRORES.FIADO_CON_PAGOS.mensaje}</p>
        )}
      </div>
      {seAnula && (
        <div className="col-span-2 grid grid-cols-2 gap-2 xl:col-span-1 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:flex xl:justify-end xl:self-center xl:pl-4 xl:*:px-3.5">
          {seEdita && <Boton variante="secundario" {...boton('editar', T.editar)} />}
          <Boton variante="peligro" {...boton('anular', T.anular)} />
        </div>
      )}
    </Tarjeta>
  );
}
