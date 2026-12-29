import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { TEXTOS } from '../textos';
import { Icono } from './Icono';

interface Props {
  titulo: string;
  /** Al cerrar con × o Esc. Quien la abrió deja de mostrarla. */
  alCerrar: () => void;
  /** Mientras guarda: ni ×, ni Esc, ni el gesto de volver (T-61). */
  fija?: boolean;
  children: ReactNode;
}

/**
 * Una ventana (E2.3 §4): se monta para abrirla y se desmonta para cerrarla.
 * El foco va a lo que lleve `data-foco-inicial` y, al cerrar, vuelve al botón que la abrió.
 */
export function Dialogo({ titulo, alCerrar, fija = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const ventana = ref.current;
    if (!ventana) return;
    ventana.showModal();
    ventana.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
    // `close` devuelve el foco, y tiene que correr antes de quitar la ventana
    return () => ventana.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      {...(fija && { closedby: 'none' })}
      // Sin `closedby`, un segundo Esc seguido cierra aunque se cancele el primero
      onKeyDown={(evento) => {
        if (fija && evento.key === 'Escape') evento.preventDefault();
      }}
      onCancel={(evento) => {
        if (fija) evento.preventDefault();
      }}
      // StrictMode la cierra y la vuelve a abrir: ese `close` llega con la ventana abierta
      onClose={(evento) => {
        if (!evento.currentTarget.open) alCerrar();
      }}
      className="mt-auto max-h-[90dvh] w-full max-w-none rounded-t-[18px] bg-superficie px-5 pt-2.5 pb-6 text-tinta backdrop:bg-black/50 lg:m-auto lg:max-w-110 lg:rounded-[18px] lg:pt-5 dark:bg-superficie-2"
    >
      <div className="flex flex-col gap-3.5">
        <span
          aria-hidden="true"
          className="h-1 w-10 self-center rounded-full bg-borde-control lg:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="text-[22px] font-extrabold">
            {titulo}
          </h2>
          <button
            type="button"
            aria-label={TEXTOS.cerrar}
            onClick={() => ref.current?.close()}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-superficie-2 text-secundario dark:bg-superficie ${fija ? 'invisible' : ''}`}
          >
            <Icono nombre="cerrar" tamano={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
