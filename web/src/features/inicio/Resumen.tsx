import { formatearSoles } from '@fiadofacil/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Resumen as Numeros } from '../../api';
import { TEXTOS } from '../../textos';
import { Barra, ErrorDeCarga, TextoCargando } from '../../ui/Estados';
import { A_CLIENTES, A_FIADOS } from './rutas';

const T = TEXTOS.inicio.resumen;

// En PC, el primero crece con su monto en vez de cortarlo
const CUADRICULA =
  'grid grid-cols-2 gap-2 lg:grid-cols-[minmax(max-content,1fr)_repeat(3,minmax(0,1fr))] lg:gap-3';
const NUMERO =
  'flex flex-col justify-between gap-1.5 rounded-[14px] border px-3.5 py-3 lg:px-4.5 lg:py-4';
const ANCHO = 'col-span-2 lg:col-span-1';
// El último va en una línea en el celular, como en el lienzo
const EN_LINEA = 'max-lg:flex-row max-lg:items-center';
const NEUTRO = 'border-borde bg-superficie';
const LIMA = 'border-acento bg-acento text-sobre-acento';
const VALOR = 'text-[22px] leading-tight font-extrabold lg:text-[26px] xl:text-[30px]';
const VALOR_GRANDE =
  'text-[32px] leading-[1.05] font-extrabold tracking-[-0.02em] whitespace-nowrap lg:text-[26px] xl:text-[30px] lg:leading-tight';

function Etiqueta({ children, enlace }: { children: ReactNode; enlace?: boolean }) {
  return (
    <span className="flex justify-between gap-1 text-sm leading-[1.3] lg:text-[15px]">
      {children}
      {enlace && <span aria-hidden="true">›</span>}
    </span>
  );
}

function Cargando() {
  return (
    <div role="status" className={CUADRICULA}>
      {[ANCHO, '', '', `${ANCHO} ${EN_LINEA}`].map((ancho, i) => (
        <div
          key={i}
          className={`${i % 3 ? 'max-lg:min-h-24' : ''} lg:max-xl:min-h-28 ${NUMERO} ${NEUTRO} ${ancho}`}
        >
          <span className="flex-1 text-sm leading-[1.3] lg:text-[15px]">
            {i === 0 ? <TextoCargando /> : <Barra />}
          </span>
          <span className={`${i === 0 ? VALOR_GRANDE : VALOR} ${i === 3 ? 'max-lg:w-1/5' : ''}`}>
            <Barra className={i === 3 ? 'w-full lg:w-2/5' : 'w-2/5'} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Los 4 números de RN-27. */
export function Resumen({ consulta }: { consulta: UseQueryResult<Numeros> }) {
  const { data, error, refetch } = consulta;

  const mostrar = () => {
    if (!data && error)
      return (
        <ErrorDeCarga
          titulo={T.errorDeCarga}
          detalle={TEXTOS.revisaConexion}
          alReintentar={() => {
            // El botón desaparece: el foco pasa al título, que está justo encima y tiene nombre (N-7)
            document.querySelector<HTMLElement>('main h1')?.focus();
            void refetch();
          }}
        />
      );
    if (!data) return <Cargando />;
    return (
      <div className={CUADRICULA}>
        <Link to={A_FIADOS} className={`${NUMERO} ${LIMA} ${ANCHO}`}>
          <span className="font-semibold">
            <Etiqueta enlace>{T.porCobrar}</Etiqueta>
          </span>
          <span className={VALOR_GRANDE}>{formatearSoles(data.totalPorCobrar)}</span>
        </Link>
        <Link to={A_CLIENTES} className={`${NUMERO} ${NEUTRO}`}>
          <span className="text-secundario">
            <Etiqueta enlace>{T.clientesQueDeben}</Etiqueta>
          </span>
          <span className={VALOR}>{T.deTotal(data.clientesQueDeben, data.totalClientes)}</span>
        </Link>
        <Link to={A_FIADOS} className={`${NUMERO} ${NEUTRO}`}>
          <span className="text-secundario">
            <Etiqueta enlace>{T.fiadosSinPagar}</Etiqueta>
          </span>
          <span className={VALOR}>{data.fiadosSinPagar}</span>
        </Link>
        {/* No lleva a ninguno: ese filtro no existe */}
        <div className={`${NUMERO} ${NEUTRO} ${ANCHO} ${EN_LINEA}`}>
          <span className="text-secundario">
            <Etiqueta>{T.cuentasPorCerrar}</Etiqueta>
          </span>
          <span className={VALOR}>{data.cuentasPorCerrar}</span>
        </div>
      </div>
    );
  };

  return <section className="lg:col-span-2">{mostrar()}</section>;
}
