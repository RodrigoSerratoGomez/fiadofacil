// Fechas en hora de Perú (RN-29)
const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Lima',
});

/** «20/12/2026» */
export const formatearFecha = (iso: string): string => formatoFecha.format(new Date(iso));

/** El día del calendario de Lima, como número. */
function diaEnLima(fecha: Date): number {
  const [dia, mes, anio] = formatoFecha.format(fecha).split('/').map(Number);
  return Date.UTC(anio ?? 0, (mes ?? 1) - 1, dia) / 86_400_000;
}

/** Días de calendario, no bloques de 24 horas: lo de anoche es «hace 1 día». */
export const diasDesde = (iso: string, ahora = new Date()): number =>
  Math.max(0, diaEnLima(ahora) - diaEnLima(new Date(iso)));

/** «987 654 321» */
export const formatearCelular = (celular: string): string =>
  celular.replace(/(\d{3})(?=\d)/g, '$1 ');
