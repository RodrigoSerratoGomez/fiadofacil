import type { ComponentType, ReactNode } from 'react';
import { TEXTOS } from '../textos';
import { Boton } from './Boton';
import { Icono, type NombreIcono } from './Icono';
import { Tarjeta } from './Tarjeta';

/** La cuadrícula de tarjetas de Mis clientes y Mis fiados. */
export const LISTA = 'grid gap-3 lg:grid-cols-3';

/** Un renglón gris: ocupa el alto de una línea de texto, para que nada salte al llegar los datos. */
export function Barra({ className = 'w-3/5' }: { className?: string }) {
  return (
    <span aria-hidden="true" className="flex h-[1lh] items-center">
      <span
        className={`h-[0.7em] rounded-md bg-superficie-2 motion-safe:animate-pulse ${className}`}
      />
    </span>
  );
}

/** Un botón gris, del alto de los de verdad. */
export function BarraBoton() {
  return (
    <span
      aria-hidden="true"
      className="min-h-11 rounded-[10px] bg-superficie-2 motion-safe:animate-pulse"
    />
  );
}

/** «Cargando…» discreto, en el lugar del primer renglón (N-6). */
export function TextoCargando() {
  return <span className="text-base font-normal text-secundario">{TEXTOS.cargando}</span>;
}

const TARJETAS = [0, 1, 2, 3, 4, 5];

/** Primera carga de un listado: su misma cuadrícula, con la tarjeta gris que le toque (E2.3 §5). */
export function CargandoLista({
  tarjeta: EsqueletoDeTarjeta,
}: {
  tarjeta: ComponentType<{ primera: boolean }>;
}) {
  return (
    <div role="status" className={LISTA}>
      {TARJETAS.map((i) => (
        <EsqueletoDeTarjeta key={i} primera={i === 0} />
      ))}
    </div>
  );
}

interface PropsError {
  titulo: ReactNode;
  detalle?: string;
}

/** El único diseño de error (E2.3 §5). El botón, si hay, va fuera del bloque. */
export function BloqueError({ titulo, detalle }: PropsError) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 border-l-4 border-error bg-error-fondo px-3.5 py-3"
    >
      <span className="text-error">
        <Icono nombre="error" />
      </span>
      <div className="flex flex-col gap-0.5">
        <div className="text-base font-bold text-error">{titulo}</div>
        {detalle && <p className="text-secundario">{detalle}</p>}
      </div>
    </div>
  );
}

/** La misma pieza en verde, para los éxitos (E2.3 §5). Lo anuncia quien lo muestra. */
export function BloqueExito({ titulo, detalle }: PropsError) {
  return (
    <div className="flex items-start gap-2.5 border-l-4 border-pagado bg-pagado-fondo px-3.5 py-3">
      <span className="text-pagado">
        <Icono nombre="listo" />
      </span>
      <div className="flex flex-col gap-0.5">
        <div className="text-base font-bold text-pagado">{titulo}</div>
        {detalle && <p className="text-secundario">{detalle}</p>}
      </div>
    </div>
  );
}

export function ErrorDeCarga({
  alReintentar,
  ...error
}: PropsError & { alReintentar: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 *:first:self-stretch">
      <BloqueError {...error} />
      <Boton onClick={alReintentar}>{TEXTOS.reintentar}</Boton>
    </div>
  );
}

/** T-73 y T-74: a pantalla completa y todo centrado, sin menú ni marca (E2.3 §5). */
export function PantallaError({
  icono,
  color,
  titulo,
  detalle,
  children,
}: {
  icono: NombreIcono;
  /** El del círculo y su ícono. */
  color: string;
  titulo: string;
  detalle: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6">
      <main className="flex w-full max-w-80 flex-col items-center gap-6 text-center lg:max-w-120 lg:gap-7">
        <span
          className={`flex size-22 items-center justify-center rounded-full lg:size-28 [&>svg]:size-10.5 lg:[&>svg]:size-13 ${color}`}
        >
          <Icono nombre={icono} />
        </span>
        <div role="alert" className="flex flex-col gap-2">
          <h1
            tabIndex={-1}
            className="text-2xl leading-[1.2] font-extrabold tracking-[-0.02em] text-balance lg:text-[32px]"
          >
            {titulo}
          </h1>
          <p className="text-base text-secundario lg:text-lg">{detalle}</p>
        </div>
        {children}
      </main>
    </div>
  );
}

/** El de esas pantallas: en el celular ocupa todo el ancho. */
export const BOTON_DE_PANTALLA = 'min-h-12 w-full px-6 lg:w-auto lg:min-w-50';

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <Tarjeta className="p-4.5">
      <p className="text-lg font-bold">{titulo}</p>
      {children}
    </Tarjeta>
  );
}
