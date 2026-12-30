import { useRef } from 'react';
import { TEXTOS } from '../textos';
import { Icono } from '../ui/Icono';
import { TEMAS, type Tema } from './tema';

interface Props {
  tema: Tema;
  elegirTema: (tema: Tema) => void;
}

const { grupo, opciones, boton, ayuda } = TEXTOS.tema;

/** Celular: un botón en la barra superior que abre un menú nativo (`popover`). */
export function BotonTema({ tema, elegirTema }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const abridor = useRef<HTMLButtonElement>(null);
  const cerrar = () => {
    menu.current?.hidePopover();
    // Al pulsar el texto de una opción, el navegador no devuelve el foco (N-7). Sin mover la página
    abridor.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={abridor}
        type="button"
        popoverTarget="menu-tema"
        aria-label={boton(opciones[tema])}
        className="flex size-11 items-center justify-center rounded-full"
      >
        <Icono nombre={tema} />
      </button>
      <div
        ref={menu}
        id="menu-tema"
        popover="auto"
        // Con las flechas se prueba cada tema sin cerrar; Esc lo cierra el navegador
        onKeyDown={(evento) => {
          if (evento.key !== 'Enter') return;
          // El foco vuelve al botón: sin esto, el mismo Enter abriría el menú otra vez
          evento.preventDefault();
          cerrar();
        }}
        className="fixed inset-auto top-15.5 right-2 w-57.5 rounded-[14px] border border-borde bg-superficie p-2.5 text-tinta shadow-lg dark:bg-superficie-2"
      >
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 px-1.5 text-[13px] font-bold text-secundario">{grupo}</legend>
          {TEMAS.map((opcion) => (
            <label
              key={opcion}
              // `detail` es 0 si el clic viene del teclado
              onClick={({ detail }) => {
                if (detail > 0) cerrar();
              }}
              className="flex min-h-11 items-center gap-2.5 rounded-[10px] px-2.5 has-checked:bg-superficie-2 has-checked:font-bold dark:has-checked:bg-superficie"
            >
              <input
                type="radio"
                name="tema-celular"
                className="size-4.5 accent-primario"
                checked={tema === opcion}
                onChange={() => elegirTema(opcion)}
              />
              {opciones[opcion]}
            </label>
          ))}
          <p className="px-2.5 pt-1 text-[13px] text-secundario">{ayuda}</p>
        </fieldset>
      </div>
    </>
  );
}

/** PC: siempre visible, al pie del menú lateral. */
export function SelectorTema({ tema, elegirTema }: Props) {
  return (
    <fieldset className="flex flex-col py-3 text-menu-tinta">
      <legend className="mb-1.5 text-[13px] font-semibold">{grupo}</legend>
      <div className="grid grid-cols-3 rounded-[10px] bg-menu-control p-[3px]">
        {TEMAS.map((opcion) => (
          <label
            key={opcion}
            className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-base has-checked:bg-menu-elegido has-checked:font-bold has-checked:text-sobre-menu-elegido"
          >
            <input
              type="radio"
              name="tema-pc"
              className="sr-only"
              checked={tema === opcion}
              onChange={() => elegirTema(opcion)}
            />
            {opciones[opcion]}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-[13px]">{ayuda}</p>
    </fieldset>
  );
}
