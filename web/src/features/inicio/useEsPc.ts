import { useSyncExternalStore } from 'react';

/** El mismo corte que `lg:` en Tailwind. */
const PC = '(width >= 64rem)';

const suscribir = (alCambiar: () => void) => {
  const consulta = window.matchMedia(PC);
  consulta.addEventListener('change', alCambiar);
  return () => consulta.removeEventListener('change', alCambiar);
};

/** Para lo que cambia de orden o de enlaces entre el celular y PC: con solo CSS, Tab no lo seguiría. */
export const useEsPc = () => useSyncExternalStore(suscribir, () => window.matchMedia(PC).matches);
