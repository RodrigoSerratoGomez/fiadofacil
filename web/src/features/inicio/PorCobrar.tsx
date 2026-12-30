import { formatearSoles } from '@fiadofacil/shared';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useId, useRef } from 'react';
import { Link } from 'react-router';
import { api, type FiadoListado, type Resumen } from '../../api';
import { formatearDia } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Barra, ErrorDeCarga, TextoCargando, Vacio } from '../../ui/Estados';
import { Icono } from '../../ui/Icono';
import { useEsPc } from './useEsPc';

const T = TEXTOS.inicio.porCobrar;

/** En el celular se ven 5 y el 6.º asoma cortado (RN-33); en PC se ven los 6. */
const VISIBLES = { celular: 5, pc: 6 };
const PEDIDO = { estado: 'por-cobrar', orden: 'recientes', porPagina: VISIBLES.pc } as const;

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

function Cargando({ tarjetas }: { tarjetas: number }) {
  return (
    <div role="status" className={CUADRICULA}>
      {Array.from({ length: tarjetas }, (_, i) => (
        <div key={i} className={TARJETA}>
          <div className="flex justify-between gap-2 text-[17px]">
            <span className="flex-1">{i === 0 ? <TextoCargando /> : <Barra />}</span>
            <span className="w-1/5">
              <Barra className="w-full" />
            </span>
          </div>
          <Barra className="w-4/5" />
          <Barra className="w-2/5" />
        </div>
      ))}
    </div>
  );
}

/** Los últimos fiados por cobrar (RN-33). El resumen solo sirve para saber si ya hay clientes. */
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
  const esPc = useEsPc();
  const visibles = esPc ? VISIBLES.pc : VISIBLES.celular;
  const asoma = items[visibles];
  // Al cruzar el corte de PC, la 6.ª tarjeta o «Ver más» desaparecen: el foco pasa al bloque (N-7)
  const alQuitar = useCallback(
    (nodo: HTMLElement | null) => () => {
      if (nodo?.contains(document.activeElement)) bloque.current?.focus();
    },
    [],
  );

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
    if (!data || (items.length === 0 && primerResumen)) return <Cargando tarjetas={visibles} />;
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
        {items.slice(0, visibles).map((fiado) => (
          <li key={fiado.id} ref={alQuitar} className="grid min-w-0">
            <Link to={`/clientes/${fiado.cliente.id}`} className={TARJETA}>
              <Fiado fiado={fiado} />
            </Link>
          </li>
        ))}
        {asoma && (
          // Solo en el celular. Sin enlace: no recibe el foco
          <li
            aria-hidden="true"
            className="relative -mb-2 h-10 min-w-0 overflow-hidden select-none"
          >
            <div className={`opacity-50 ${TARJETA}`}>
              <Fiado fiado={asoma} />
            </div>
            <div className="absolute inset-0 bg-linear-to-b from-transparent to-fondo" />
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
      className="flex flex-col gap-2 rounded-xl lg:gap-3"
    >
      <h2 id={idTitulo} className="text-lg font-bold lg:text-[22px]">
        {T.titulo}
      </h2>
      <div className="min-w-0">{mostrar()}</div>
      {data && data.total > visibles && (
        <div ref={alQuitar} className="grid max-lg:mt-2 lg:justify-center">
          <Link
            to="/fiados"
            className="flex min-h-11 items-center justify-center rounded-[10px] bg-superficie-2 px-3 font-semibold lg:min-w-50"
          >
            {T.verMas}
          </Link>
        </div>
      )}
    </section>
  );
}
