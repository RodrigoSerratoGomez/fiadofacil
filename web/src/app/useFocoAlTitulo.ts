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
    // Si la pantalla ya puso el foco en un campo, se respeta
    const { activeElement } = document;
    if (activeElement !== contenido && contenido?.contains(activeElement)) return;
    contenido?.querySelector('h1')?.focus();
  }, [pathname]);
}
