import type { ReactNode } from 'react';

/** El título de la pantalla: recibe el foco al llegar (E2.3 §6). Debajo va su línea de contexto. */
export function Titulo({ children, contexto }: { children: ReactNode; contexto?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 pt-1">
      <h1
        tabIndex={-1}
        className="scroll-mt-20 wrap-anywhere text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] lg:text-[32px]"
      >
        {children}
      </h1>
      {contexto && <p className="text-[15px] text-secundario">{contexto}</p>}
    </div>
  );
}
