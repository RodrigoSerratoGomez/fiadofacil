import { formatearSoles } from '@fiadofacil/shared';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useId, useRef } from 'react';
import { Link } from 'react-router';
import { api, type FiadoListado, type Resumen } from '../../api';
import { formatearDia } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { ErrorDeCarga, Vacio } from '../../ui/Estados';
import { Icono } from '../../ui/Icono';

const T = TEXTOS.inicio.porCobrar;

const VISIBLES = 5;
/** Uno más, para el que asoma (RN-33). */
const PEDIDO = { estado: 'por-cobrar', orden: 'recientes', porPagina: VISIBLES + 1 } as const;

const CUADRICULA = 'grid gap-2 lg:grid-cols-3 lg:gap-3';
const TARJETA =
  'flex min-w-0 flex-col gap-1 rounded-xl border border-borde bg-superficie px-3.5 py-2.5 lg:px-4 lg:py-3.5';

/** Los datos de la tarjeta corta (E2.3 §3). */
function Fiado({ fiado }: { fiado: FiadoListado }) {
  const { cliente, descripcion, monto, cubierto, falta, estado, fechaCompra } = fiado;
  return (
    <>
      <p className="flex items-baseline justify-between gap-2 text-[17px]">
        <span className="truncate font-bold">{cliente.nombre}</span>{' '}
        <span className="font-extrabold whitespace-nowrap">{formatearSoles(falta)}</span>
      </p>
      <p className="truncate text-secundario">{descripcion}</p>
      <p className="text-secundario">
        {formatearDia(fechaCompra)} ·{' '}
        {estado === 'parcial' ? (
          <span className="font-semibold text-parcial">
            {T.parcial(formatearSoles(cubierto), formatearSoles(monto))}
          </span>
        ) : (
          <span className="font-semibold text-pendiente">{T.pendiente}</span>
        )}
      </p>
    </>
  );
}

function Cargando() {
  return (
    <div role="status" className={CUADRICULA}>
      {Array.from({ length: VISIBLES }, (_, i) => (
        <div key={i} className={`min-h-26.5 lg:min-h-28.5 justify-between ${TARJETA}`}>
          {i === 0 ? (
            <span className="text-secundario">{TEXTOS.cargando}</span>
          ) : (
            <span className="h-4 w-3/5 rounded-md bg-superficie-2 motion-safe:animate-pulse" />
          )}
          <span className="h-3.5 w-4/5 rounded-md bg-superficie-2 motion-safe:animate-pulse" />
          <span className="h-3.5 w-2/5 rounded-md bg-superficie-2 motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

/** Los 5 últimos fiados por cobrar (RN-33). El resumen solo sirve para saber si ya hay clientes. */
export function PorCobrar({
  resumen,
  alNuevoFiado,
}: {
  resumen: UseQueryResult<Resumen>;
  alNuevoFiado: () => void;
}) {
  const idTitulo = useId();
  const bloque = useRef<HTMLElement>(null);
  const { data, error, refetch } = useQuery({
    queryKey: ['fiados', PEDIDO],
    queryFn: ({ signal }) => api.fiados(PEDIDO, signal),
  });
  const items = data?.items ?? [];
  const asoma = items[VISIBLES];

  const mostrar = () => {
    if (!data && error)
      return (
        <ErrorDeCarga
          titulo={T.errorDeCarga}
          detalle={TEXTOS.revisaConexion}
          alReintentar={() => {
            // El botón desaparece: el foco pasa al bloque (N-7)
            bloque.current?.focus();
            void refetch();
          }}
        />
      );
    // Sin fiados, espera la primera respuesta del resumen para no cambiar de mensaje a la vista
    const primerResumen = resumen.isPending && resumen.errorUpdateCount === 0;
    if (!data || (items.length === 0 && primerResumen)) return <Cargando />;
    if (items.length === 0)
      return resumen.data?.totalClientes === 0 ? (
        <Vacio titulo={T.sinClientes} />
      ) : (
        <Vacio titulo={T.nadaPorCobrar}>
          <Boton onClick={alNuevoFiado} className="mt-1.5 min-h-12 lg:self-start">
            <Icono nombre="mas" tamano={20} />
            {TEXTOS.inicio.accesos.nuevoFiado}
          </Boton>
        </Vacio>
      );
    return (
      <ul className={CUADRICULA}>
        {items.slice(0, VISIBLES).map((fiado) => (
          <li key={fiado.id} className="grid min-w-0">
            <Link to={`/clientes/${fiado.cliente.id}`} className={TARJETA}>
              <Fiado fiado={fiado} />
            </Link>
          </li>
        ))}
        {asoma && (
          // Sin enlace: no recibe el foco. En el celular se corta; en PC queda atenuado
          <li
            aria-hidden="true"
            className="relative h-10 min-w-0 overflow-hidden select-none max-lg:-mb-2 lg:h-auto"
          >
            <div className={`opacity-50 ${TARJETA} lg:h-full`}>
              <Fiado fiado={asoma} />
            </div>
            <div className="absolute inset-0 bg-linear-to-b from-transparent to-fondo lg:bg-linear-to-r" />
          </li>
        )}
      </ul>
    );
  };

  return (
    <section
      ref={bloque}
      tabIndex={-1}
      aria-labelledby={idTitulo}
      className="flex flex-col gap-2 rounded-xl lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-3"
    >
      <h2 id={idTitulo} className="flex items-center text-lg font-bold lg:min-h-11 lg:text-[22px]">
        {T.titulo}
      </h2>
      <div className="min-w-0 lg:col-span-2">{mostrar()}</div>
      {items.length > 0 && (
        <Link
          to="/fiados"
          className="flex min-h-11 items-center justify-center rounded-[10px] bg-superficie-2 px-3 font-semibold max-lg:mt-2 lg:col-start-2 lg:row-start-1 lg:bg-transparent lg:font-bold lg:text-enlace lg:underline lg:underline-offset-2"
        >
          {T.verMas}
        </Link>
      )}
    </section>
  );
}
