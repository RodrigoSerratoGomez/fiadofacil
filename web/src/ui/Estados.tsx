import type { ReactNode } from 'react';
import { TEXTOS } from '../textos';
import { Boton } from './Boton';
import { Icono } from './Icono';
import { Tarjeta } from './Tarjeta';

/** Primera carga: el texto y un esqueleto (N-6). */
export function Cargando({
  tarjetas = 4,
  textoOculto = false,
}: {
  tarjetas?: number;
  /** Cuando el título de la pantalla ya dice «Cargando…». */
  textoOculto?: boolean;
}) {
  return (
    <div role="status" className="flex flex-col gap-2.5">
      <p className={textoOculto ? 'sr-only' : 'font-semibold text-secundario'}>{TEXTOS.cargando}</p>
      <div
        aria-hidden="true"
        className="grid gap-2.5 motion-safe:animate-pulse lg:grid-cols-3 lg:gap-3"
      >
        {Array.from({ length: tarjetas }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-2.5 rounded-xl border border-borde bg-superficie p-3.5"
          >
            <span className="h-4 w-3/5 rounded-md bg-superficie-2" />
            <span className="h-3 w-2/5 rounded-md bg-superficie-2" />
            <span className="h-10 rounded-[10px] bg-superficie-2" />
          </div>
        ))}
      </div>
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

/** T-73 y T-74: el mismo diseño a pantalla completa. */
export function PantallaError({
  titulo,
  detalle,
  children,
}: PropsError & { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-120 flex-col items-start justify-center gap-4 p-4">
      <BloqueError titulo={<h1 tabIndex={-1}>{titulo}</h1>} detalle={detalle} />
      {children}
    </main>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <Tarjeta className="p-4.5">
      <p className="text-lg font-bold">{titulo}</p>
      {children}
    </Tarjeta>
  );
}
