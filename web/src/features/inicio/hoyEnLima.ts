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
