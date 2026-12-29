import { useId, useRef } from 'react';
import { TEXTOS } from '../textos';

interface Props {
  pagina: number;
  totalPaginas: number;
  alCambiar: (pagina: number) => void;
}

const boton = 'min-h-11 rounded-[10px] bg-superficie-2 px-3.5 text-base font-bold';

/** Sin botones deshabilitados: el que no aplica no se muestra (T-72). */
export function Paginacion({ pagina, totalPaginas, alCambiar }: Props) {
  const id = useId();
  const actual = useRef<HTMLSpanElement>(null);
  const irA = (nueva: number) => {
    // En la primera y en la última desaparece el botón que se usó: el foco pasa al texto (N-7)
    if (nueva <= 1 || nueva >= totalPaginas) actual.current?.focus();
    alCambiar(nueva);
  };
  return (
    <nav aria-labelledby={id} className="flex items-center justify-center gap-4 pt-1">
      {pagina > 1 && (
        <button type="button" className={boton} onClick={() => irA(pagina - 1)}>
          {TEXTOS.paginacion.anterior}
        </button>
      )}
      <span ref={actual} id={id} tabIndex={-1} className="rounded-md text-base font-semibold">
        {TEXTOS.paginacion.pagina(pagina, totalPaginas)}
      </span>
      {pagina < totalPaginas && (
        <button type="button" className={boton} onClick={() => irA(pagina + 1)}>
          {TEXTOS.paginacion.siguiente}
        </button>
      )}
    </nav>
  );
}
