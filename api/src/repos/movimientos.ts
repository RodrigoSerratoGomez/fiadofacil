import type { Medio, MovimientoBase } from '@fiadofacil/shared';
import { Prisma } from '../generado/prisma/client';

/** Un cambio de «Ver cambios», con los valores tal cual: el monto en céntimos y la fecha en ISO 8601. */
export interface Cambio {
  campo: 'monto' | 'descripcion' | 'fechaCompra';
  anterior: number | string;
  nuevo: number | string;
  motivo: string | null;
  en: Date;
}

/** Lo anotado, con la forma de E2.6 (R-06). Lo que falta lo agrega `calcularCuenta`. */
export interface MovimientoAnotado extends MovimientoBase<Date> {
  medio: Medio | null;
  descripcion: string;
  registradoEn: Date;
  anulado: { en: Date; motivo: string } | null;
  cambios: Cambio[];
}

const CON_CAMBIOS = { cambios: { orderBy: { id: 'asc' } } } satisfies Prisma.MovimientoInclude;
type FilaMovimiento = Prisma.MovimientoGetPayload<{ include: typeof CON_CAMBIOS }>;

function aCambio({
  campo,
  valorAnterior,
  valorNuevo,
  motivo,
  creadoEn,
}: FilaMovimiento['cambios'][number]): Cambio {
  const valor = (texto: string) => (campo === 'monto' ? Number(texto) : texto);
  return {
    campo: campo === 'fecha_compra' ? 'fechaCompra' : campo,
    anterior: valor(valorAnterior),
    nuevo: valor(valorNuevo),
    motivo,
    en: creadoEn,
  };
}

const aMovimiento = (fila: FilaMovimiento): MovimientoAnotado => ({
  id: fila.id,
  tipo: fila.tipo,
  monto: fila.montoCentimos,
  descripcion: fila.descripcion,
  medio: fila.medio,
  fechaCompra: fila.fechaCompra,
  registradoEn: fila.registradoEn,
  anulado:
    fila.anuladoEn !== null && fila.motivoAnulacion !== null
      ? { en: fila.anuladoEn, motivo: fila.motivoAnulacion }
      : null,
  cambios: fila.cambios.map(aCambio),
});

/** Todos los movimientos de un cliente, en el orden del cuaderno. Sirve también dentro de una transacción. */
export async function movimientosDe(
  db: Prisma.TransactionClient,
  clienteId: number,
): Promise<MovimientoAnotado[]> {
  const filas = await db.movimiento.findMany({
    where: { clienteId },
    include: CON_CAMBIOS,
    orderBy: { id: 'asc' },
  });
  return filas.map(aMovimiento);
}
