import type { MEDIOS } from '../esquemas/movimiento';

export type Medio = (typeof MEDIOS)[number];
export type EstadoFiado = 'pendiente' | 'parcial' | 'pagado' | 'anulado';

/** Lo que hace falta para calcular. La fecha es `Date` en el API y texto ISO en la web: aquí solo se copia. */
export interface MovimientoBase<Fecha = Date | string> {
  id: number;
  tipo: 'fiado' | 'pago';
  /** En céntimos. */
  monto: number;
  medio: Medio | null;
  fechaCompra: Fecha;
  /** `null` si está vigente. */
  anulado: object | null;
}

/** `estado` es del fiado (RN-14): en un pago es `null`. */
export type Calculado<M> = Omit<M, 'estado' | 'cubierto' | 'falta'> & {
  estado: EstadoFiado | null;
  cubierto: number;
  falta: number;
};

export interface Cuenta<M extends MovimientoBase> {
  saldo: number;
  cuentaActual: { debe: number; pagado: number; total: number };
  saldadaEl: M['fechaCompra'] | null;
  ultimoPago: M | null;
}

const estadoDe = (monto: number, falta: number): EstadoFiado =>
  falta === 0 ? 'pagado' : falta === monto ? 'pendiente' : 'parcial';

/**
 * Lo pagado se reparte entre los fiados, del más antiguo al más nuevo (E2.5 §2).
 * El orden es el `id`, la línea del cuaderno (ADR-05); la fecha de la compra no mueve nada.
 */
export function calcularCuenta<M extends MovimientoBase>(
  movimientos: readonly M[],
): { cuenta: Cuenta<M>; movimientos: Calculado<M>[] } {
  const enOrden = movimientos.toSorted((a, b) => a.id - b.id);
  const vigentes = enOrden.filter((m) => m.anulado === null);

  let saldo = 0;
  let cuentaActual = { debe: 0, pagado: 0, total: 0 };
  for (const { tipo, monto } of vigentes) {
    if (tipo === 'fiado') {
      saldo += monto;
      cuentaActual.total += monto;
    } else {
      saldo -= monto;
      cuentaActual.pagado += monto;
    }
    // Al llegar a 0 la cuenta se cierra: lo siguiente abre una nueva (RN-15 y RN-16)
    if (saldo === 0) cuentaActual = { debe: 0, pagado: 0, total: 0 };
  }
  cuentaActual.debe = saldo;

  const ultimoPago = vigentes.findLast((m) => m.tipo === 'pago') ?? null;

  let porRepartir = vigentes.reduce((suma, m) => (m.tipo === 'pago' ? suma + m.monto : suma), 0);
  const calculados = enOrden.map((m): Calculado<M> => {
    if (m.tipo === 'pago') return { ...m, estado: null, cubierto: 0, falta: 0 };
    if (m.anulado !== null) return { ...m, estado: 'anulado', cubierto: 0, falta: 0 };
    const cubierto = Math.min(porRepartir, m.monto);
    porRepartir -= cubierto;
    const falta = m.monto - cubierto;
    return { ...m, estado: estadoDe(m.monto, falta), cubierto, falta };
  });

  return {
    cuenta: {
      saldo,
      cuentaActual,
      saldadaEl: saldo === 0 ? (ultimoPago?.fechaCompra ?? null) : null,
      ultimoPago,
    },
    movimientos: calculados,
  };
}
