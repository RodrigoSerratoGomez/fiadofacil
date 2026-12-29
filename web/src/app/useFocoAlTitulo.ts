import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/** Al cambiar de pantalla, el foco va al título (E2.3 §6). */
export function useFocoAlTitulo() {
  const { pathname } = useLocation();
  const anterior = useRef(pathname);
  useEffect(() => {
    if (anterior.current === pathname) return;
    anterior.current = pathname;
    const contenido = document.querySelector('main');
    // Si la pantalla ya puso el foco en un campo, se respeta. En un botón, no: el «← Atrás» de PC
    // sigue ahí al pasar de una cuenta a otra
    const { activeElement } = document;
    if (contenido?.contains(activeElement) && activeElement?.matches('input, select, textarea'))
      return;
    contenido?.querySelector('h1')?.focus();
  }, [pathname]);
}
