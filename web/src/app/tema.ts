import { useState } from 'react';

export const TEMAS = ['claro', 'oscuro', 'sistema'] as const;
export type Tema = (typeof TEMAS)[number];

declare global {
  interface Window {
    /** La define el script de index.html, que la usa antes de pintar. */
    aplicarTema: (tema: Tema) => void;
    /** El de esta página, aunque el navegador no deje guardarlo. Lo pone `aplicarTema`. */
    temaElegido?: string | null;
  }
}

const CLAVE = 'fiadofacil:tema';

function leerTema(): Tema {
  const { temaElegido } = window;
  return temaElegido === 'claro' || temaElegido === 'oscuro' ? temaElegido : 'sistema';
}

/** Se recuerda en este navegador; «Sistema» es no tener nada guardado. */
export function useTema() {
  const [tema, setTema] = useState(leerTema);
  const elegirTema = (nuevo: Tema) => {
    try {
      if (nuevo === 'sistema') localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin permiso para guardar, vale hasta cerrar la página
    }
    window.aplicarTema(nuevo);
    setTema(nuevo);
  };
  return { tema, elegirTema };
}
