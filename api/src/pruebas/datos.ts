import { normalizar } from '@fiadofacil/shared';
import type { Prisma, PrismaClient } from '../generado/prisma/client';

export const dia = (numero: number) => new Date(Date.UTC(2026, 10, numero, 15));

type Linea = Omit<Prisma.MovimientoUncheckedCreateInput, 'clienteId'>;
/** `registradoEn` es la fecha de la compra, salvo que se diga otra cosa. */
export const fiado = (
  montoCentimos: number,
  fechaCompra: Date,
  extra: Partial<Linea> = {},
): Linea => ({
  tipo: 'fiado',
  montoCentimos,
  descripcion: 'Arroz',
  fechaCompra,
  registradoEn: fechaCompra,
  ...extra,
});
export const pago = (monto: number, fecha: Date, extra: Partial<Linea> = {}) =>
  fiado(monto, fecha, { tipo: 'pago', medio: 'yape', descripcion: 'Pago por Yape', ...extra });
export const anulado = (en: Date) => ({ anuladoEn: en, motivoAnulacion: 'Mal anotado' });

/** Guarda un cliente con sus líneas, directo en la base, y devuelve su `id`. */
export const guardarEn =
  (db: PrismaClient) =>
  async (
    nombre: string,
    lineas: Linea[] = [],
    datos: { celular?: string; creadoEn?: Date } = {},
  ): Promise<number> => {
    const celular = String(900000201 + (await db.cliente.count()));
    const { id } = await db.cliente.create({
      data: { nombre, nombreBusqueda: normalizar(nombre), celular, ...datos },
    });
    for (const linea of lineas) await db.movimiento.create({ data: { ...linea, clienteId: id } });
    return id;
  };
