// Fechas en hora de Perú (RN-29)
const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Lima',
});

/** «20/12/2026» */
export const formatearFecha = (iso: string): string => formatoFecha.format(new Date(iso));

const formatoFechaHora = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Lima',
});

function partes(fecha: Date) {
  const valor = Object.fromEntries(
    formatoFechaHora.formatToParts(fecha).map(({ type, value }) => [type, value]),
  );
  return { ...valor, hora: `${valor.hour}:${valor.minute}` } as Record<
    'day' | 'month' | 'year' | 'hora',
    string
  >;
}

/** «27/12/2026 14:35» */
export function formatearFechaHora(iso: string): string {
  const { day, month, year, hora } = partes(new Date(iso));
  return `${day}/${month}/${year} ${hora}`;
}

/** «27/12 14:35» */
export function formatearFechaCorta(iso: string): string {
  const { day, month, hora } = partes(new Date(iso));
  return `${day}/${month} ${hora}`;
}

/** «27/12» */
export const formatearDia = (iso: string): string => formatearFecha(iso).slice(0, 5);

/** «2026-12-27T14:35», como lo pide un campo `datetime-local`, sin importar la zona del equipo (RN-09). */
export function ahoraEnLima(ahora = new Date()): string {
  const { day, month, year, hora } = partes(ahora);
  return `${year}-${month}-${day}T${hora}`;
}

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
