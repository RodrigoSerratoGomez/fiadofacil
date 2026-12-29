import type { CambioFiado, Medio, MovimientoBase, NuevoMovimiento } from '@fiadofacil/shared';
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

type Db = Prisma.TransactionClient;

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
export async function movimientosDe(db: Db, clienteId: number): Promise<MovimientoAnotado[]> {
  const filas = await db.movimiento.findMany({
    where: { clienteId },
    include: CON_CAMBIOS,
    orderBy: { id: 'asc' },
  });
  return filas.map(aMovimiento);
}

/** Un movimiento no cambia de cliente. `undefined` si no existe. */
export async function clienteDe(db: Db, id: number): Promise<number | undefined> {
  const fila = await db.movimiento.findUnique({ where: { id }, select: { clienteId: true } });
  return fila?.clienteId;
}

export async function anotar(
  db: Db,
  clienteId: number,
  { monto, ...datos }: NuevoMovimiento,
): Promise<void> {
  await db.movimiento.create({ data: { ...datos, clienteId, montoCentimos: monto } });
}

type DatosFiado = Pick<CambioFiado, 'monto' | 'descripcion' | 'fechaCompra'>;
type CambioNuevo = Omit<Cambio, 'en'>;

/**
 * Guarda los datos nuevos y una entrada en «Ver cambios» por cada uno (RN-18). Va en una transacción.
 * Son dos llamadas a propósito: Prisma comprueba en cada una que la transacción siga abierta. En una
 * sola, si vence durante el UPDATE, el INSERT de los cambios entra después del ROLLBACK y queda guardado.
 */
export async function editar(
  db: Db,
  id: number,
  { monto, descripcion, fechaCompra }: DatosFiado,
  cambios: CambioNuevo[],
): Promise<void> {
  await db.movimiento.update({
    where: { id },
    data: { montoCentimos: monto, descripcion, fechaCompra },
  });
  await db.cambioMovimiento.createMany({
    data: cambios.map(({ campo, anterior, nuevo, motivo }) => ({
      movimientoId: id,
      campo: campo === 'fechaCompra' ? 'fecha_compra' : campo,
      valorAnterior: String(anterior),
      valorNuevo: String(nuevo),
      motivo,
    })),
  });
}

export async function anular(db: Db, id: number, motivo: string): Promise<void> {
  await db.movimiento.update({
    where: { id },
    data: { anuladoEn: new Date(), motivoAnulacion: motivo },
  });
}
