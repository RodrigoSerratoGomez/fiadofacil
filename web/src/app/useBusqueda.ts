import { useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { ESCRIBIENDO } from './useFiltrosUrl';

/**
 * Lo escrito vive en el campo: la URL se actualiza en una transición y llega tarde.
 * Solo se copia de la URL cuando el cambio no vino de escribir («Atrás», un enlace).
 */
export function useBusqueda(q: string, alEscribir: (q: string) => void) {
  const { key, state } = useLocation();
  const tipo = useNavigationType();
  const [texto, setTexto] = useState(q);
  const [entrada, setEntrada] = useState(key);
  if (key !== entrada) {
    setEntrada(key);
    if (tipo === 'POP' || state !== ESCRIBIENDO) setTexto(q);
  }
  const escribir = (nuevo: string) => {
    setTexto(nuevo);
    alEscribir(nuevo);
  };
  return { texto, escribir };
}
