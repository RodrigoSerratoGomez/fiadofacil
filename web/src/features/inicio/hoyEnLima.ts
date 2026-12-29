import { useEffect, useState } from 'react';

const formato = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Lima',
});

/** «Lunes 28 de diciembre», sin importar la zona del equipo (T-05). */
export function hoyEnLima(ahora = new Date()): string {
  const texto = formato.format(ahora).replace(',', '');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** La misma fecha, que cambia sola al pasar la medianoche. */
export function useHoyEnLima(): string {
  const [hoy, setHoy] = useState(() => hoyEnLima());
  useEffect(() => {
    // Cada poco y no con un solo aviso a medianoche: un equipo suspendido lo atrasaría
    const alDia = () => setHoy(hoyEnLima());
    const reloj = setInterval(alDia, 1000);
    document.addEventListener('visibilitychange', alDia);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alDia);
    };
  }, []);
  return hoy;
}
