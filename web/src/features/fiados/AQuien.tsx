import { formatearSoles, interpretarBusqueda } from '@fiadofacil/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, type ClienteListado } from '../../api';
import { formatearCelular } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { Campo } from '../../ui/Campo';
import { Dialogo } from '../../ui/Dialogo';
import { ErrorDeCarga } from '../../ui/Estados';
import { Icono } from '../../ui/Icono';

const T = TEXTOS.aQuien;
const C = TEXTOS.clientes;

const VISIBLES = 5;
const FILA =
  'flex min-h-14 items-center justify-between gap-2 rounded-xl border border-borde px-3.5 py-2';

function Opcion({ cliente }: { cliente: ClienteListado }) {
  const { id, nombre, celular, saldo, sinMovimientos } = cliente;
  // Sin movimientos no es «Al día» (RN-22)
  const estado = saldo > 0 ? C.debe(formatearSoles(saldo)) : sinMovimientos ? null : C.alDia;
  return (
    <Link to={`/clientes/${id}?registrar=fiado`} className={`scroll-mb-28 ${FILA}`}>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold wrap-anywhere">{nombre}</span>{' '}
        <span className="text-secundario">{formatearCelular(celular)}</span>
      </span>{' '}
      {estado && <span className="font-bold whitespace-nowrap">{estado}</span>}
    </Link>
  );
}

function Esqueleto() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 motion-safe:animate-pulse">
      {Array.from({ length: VISIBLES }, (_, i) => (
        <div key={i} className={FILA}>
          <span className="h-4 w-2/5 rounded-md bg-superficie-2 dark:bg-superficie" />
          <span className="h-4 w-1/5 rounded-md bg-superficie-2 dark:bg-superficie" />
        </div>
      ))}
    </div>
  );
}

interface Props {
  /** «Crear cliente», con lo escrito en el buscador. */
  alCrear: (escrito: string) => void;
  alCerrar: () => void;
}

/** «¿A quién?» (E2.3 §4): busca en todos los clientes, no solo en los que deben. */
export function AQuien({ alCrear, alCerrar }: Props) {
  const [texto, setTexto] = useState('');
  const buscador = useRef<HTMLInputElement>(null);
  const escrito = texto.trim();
  // Una búsqueda demasiado corta no filtra (RN-25): siguen los más recientes
  const q = interpretarBusqueda(escrito) ? escrito : '';
  const pedido = { q, estado: 'todos', orden: 'recientes', porPagina: VISIBLES } as const;
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ['clientes', pedido],
    queryFn: async ({ signal }) => ({ ...(await api.clientes(pedido, signal)), filtros: pedido }),
    placeholderData: keepPreviousData,
  });

  const encabezado = () => {
    if (!data) return error ? '' : TEXTOS.cargando;
    if (isPlaceholderData) return TEXTOS.actualizando;
    if (data.total === 0) return '';
    return data.filtros.q ? T.encontrados(data.total, data.filtros.q) : T.recientes;
  };

  return (
    <Dialogo titulo={T.titulo} alCerrar={alCerrar}>
      <Campo
        ref={buscador}
        etiqueta={C.buscador.etiqueta}
        placeholder={C.buscador.marcador}
        type="search"
        icono="buscar"
        autoComplete="off"
        data-foco-inicial
        value={texto}
        onChange={({ target }) => setTexto(target.value)}
      />
      <p
        role="status"
        className="text-sm font-semibold wrap-anywhere text-secundario empty:-mt-3.5"
      >
        {encabezado()}
      </p>
      {!data && !error && <Esqueleto />}
      {!data && error && (
        <div className="[&_button]:scroll-mb-28">
          <ErrorDeCarga
            titulo={C.errorDeCarga}
            detalle={TEXTOS.revisaConexion}
            alReintentar={() => {
              // El botón desaparece: el foco vuelve al buscador (N-7)
              buscador.current?.focus();
              void refetch();
            }}
          />
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className={`flex flex-col gap-2 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          {data.items.map((cliente) => (
            <li key={cliente.id}>
              <Opcion cliente={cliente} />
            </li>
          ))}
        </ul>
      )}
      {/* Fijo abajo: siempre visible. `scroll-mb` en las opciones y en «Reintentar» evita que tape lo enfocado */}
      <div className="sticky bottom-0 -mx-5 -mt-2 bg-superficie px-5 pt-2 after:absolute after:inset-x-0 after:-z-1 after:top-full after:h-6 after:bg-inherit dark:bg-superficie-2">
        <button
          type="button"
          onClick={() => alCrear(escrito)}
          className="flex w-full min-h-13 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-borde-control px-3 py-2 font-bold"
        >
          <Icono nombre="mas" tamano={20} />
          <span className="line-clamp-2 min-w-0 wrap-anywhere">{T.crear(escrito)}</span>
        </button>
      </div>
    </Dialogo>
  );
}
