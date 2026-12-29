import { useEffect } from 'react';

/** El lugar en el historial, que React Router guarda en cada entrada. */
const lugar = () => {
  const estado: unknown = window.history.state;
  return typeof estado === 'object' && estado !== null && 'idx' in estado
    ? Number(estado.idx)
    : Number.NaN;
};

/** Donde hay que quedarse, mientras algo lo pida. */
let fijo: number | null = null;

// Al cargar el archivo, para llegar antes que React Router: Chrome llama a los de `window`
// en el orden en que se agregaron, también con `capture`
window.addEventListener('popstate', (evento) => {
  if (fijo === null) return;
  const pasos = fijo - lugar();
  if (Number.isNaN(pasos)) return;
  evento.stopImmediatePropagation();
  if (pasos !== 0) window.history.go(pasos);
});

const soltar = () => {
  fijo = null;
};

/**
 * Mientras está activo, «Atrás» y «Adelante» del navegador no cambian de pantalla (T-61).
 * El navegador no deja cancelarlos: se vuelve al mismo lugar sin que React Router se entere.
 * `useBlocker` haría esto, pero no funciona con `BrowserRouter`.
 * Devuelve cómo soltarlo antes de navegar, sin esperar a que se vuelva a dibujar.
 */
export function useSinVolver(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    fijo = lugar();
    return soltar;
  }, [activo]);
  return soltar;
}
