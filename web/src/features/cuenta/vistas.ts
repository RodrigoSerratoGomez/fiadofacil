import type { Movimiento } from '../../api';

/** Las pestañas (RN-34) y qué entra en cada una. */
export const VISTAS = {
  'por-cobrar': (m: Movimiento) => m.estado === 'pendiente' || m.estado === 'parcial',
  pagados: (m: Movimiento) => m.estado === 'pagado',
  pagos: (m: Movimiento) => m.tipo === 'pago' && m.anulado === null,
  anulados: (m: Movimiento) => m.anulado !== null,
  todo: () => true,
} as const satisfies Record<string, (m: Movimiento) => boolean>;

export type Vista = keyof typeof VISTAS;

/** Una vista que no existe abre «Por cobrar» (E2.6 §1). */
export const leerVista = (texto: string | null): Vista =>
  texto !== null && Object.hasOwn(VISTAS, texto) ? (texto as Vista) : 'por-cobrar';

/** En el orden del cuaderno, con lo último anotado arriba (ADR-05). */
export const movimientosDe = (vista: Vista, movimientos: readonly Movimiento[]): Movimiento[] =>
  movimientos.filter(VISTAS[vista]).toSorted((a, b) => b.id - a.id);
