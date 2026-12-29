import {
  calcularCuenta,
  ERRORES,
  type Anulacion,
  type CambioFiado,
  type NuevoMovimiento,
} from '@fiadofacil/shared';
import { cambioVacio, ErrorApi } from '../error';
import type { Prisma, PrismaClient } from '../generado/prisma/client';
import { transaccion } from '../repos/base';
import { bloquear } from '../repos/clientes';
import * as repo from '../repos/movimientos';

type Tx = Prisma.TransactionClient;

const noExisteCliente = () => new ErrorApi('NO_EXISTE', ERRORES.NO_EXISTE.mensaje.cliente);
const noExisteMovimiento = () => new ErrorApi('NO_EXISTE', ERRORES.NO_EXISTE.mensaje.movimiento);

const leerCuenta = async (tx: Tx, clienteId: number) =>
  calcularCuenta(await repo.movimientosDe(tx, clienteId));

/** R-07 */
export const registrarMovimiento = (db: PrismaClient, clienteId: number, datos: NuevoMovimiento) =>
  transaccion(db, async (tx) => {
    // Primero el bloqueo y después las reglas: dos pagos a la vez no pasan la deuda (RN-10)
    if (!(await bloquear(tx, clienteId))) throw noExisteCliente();
    if (datos.tipo === 'pago') {
      const { saldo } = (await leerCuenta(tx, clienteId)).cuenta;
      if (datos.monto > saldo)
        throw new ErrorApi('PAGO_MAYOR_DEUDA', ERRORES.PAGO_MAYOR_DEUDA.mensaje(saldo));
    }
    await repo.anotar(tx, clienteId, datos);
    const { cuenta, movimientos } = await leerCuenta(tx, clienteId);
    // El último del cuaderno es el que se acaba de anotar
    return { movimiento: movimientos.at(-1), cuenta };
  });

/** Bloquea al cliente del movimiento y lee los dos. Un anulado ya no se toca (RN-19). */
async function abrirVigente(tx: Tx, id: number) {
  const clienteId = await repo.clienteDe(tx, id);
  if (clienteId === undefined) throw noExisteMovimiento();
  await bloquear(tx, clienteId);
  const { movimientos } = await leerCuenta(tx, clienteId);
  const movimiento = movimientos.find((m) => m.id === id);
  if (!movimiento) throw noExisteMovimiento();
  if (movimiento.anulado) throw new ErrorApi('ANULADO', ERRORES.ANULADO.mensaje);
  return { clienteId, movimiento, movimientos };
}

type Vigente = Awaited<ReturnType<typeof abrirVigente>>['movimiento'];

/** RN-20 */
function exigirPendiente({ estado }: Vigente) {
  if (estado !== 'pendiente')
    throw new ErrorApi('FIADO_CON_PAGOS', ERRORES.FIADO_CON_PAGOS.mensaje);
}

const releer = async (tx: Tx, clienteId: number, id: number) =>
  (await leerCuenta(tx, clienteId)).movimientos.find((m) => m.id === id);

/** Solo lo que de verdad cambia, con los valores tal cual (E2.5 §1). */
function compararFiado(actual: Vigente, datos: CambioFiado) {
  const { monto, descripcion, fechaCompra, motivo = null } = datos;
  return [
    { campo: 'monto' as const, anterior: actual.monto, nuevo: monto },
    { campo: 'descripcion' as const, anterior: actual.descripcion, nuevo: descripcion },
    {
      campo: 'fechaCompra' as const,
      anterior: actual.fechaCompra.toISOString(),
      nuevo: fechaCompra?.toISOString(),
    },
  ].flatMap(({ campo, anterior, nuevo }) =>
    nuevo === undefined || nuevo === anterior ? [] : [{ campo, anterior, nuevo, motivo }],
  );
}

/** R-08 */
export const editarFiado = (db: PrismaClient, id: number, datos: CambioFiado) =>
  transaccion(db, async (tx) => {
    const { clienteId, movimiento } = await abrirVigente(tx, id);
    if (movimiento.tipo === 'pago')
      throw new ErrorApi('PAGO_NO_EDITABLE', ERRORES.PAGO_NO_EDITABLE.mensaje);
    exigirPendiente(movimiento);
    const cambios = compararFiado(movimiento, datos);
    if (cambios.length === 0) throw cambioVacio();
    await repo.editar(tx, id, datos, cambios);
    return releer(tx, clienteId, id);
  });

/** R-09 */
export const anularMovimiento = (db: PrismaClient, id: number, { motivo }: Anulacion) =>
  transaccion(db, async (tx) => {
    const { clienteId, movimiento, movimientos } = await abrirVigente(tx, id);
    if (movimiento.tipo === 'fiado') exigirPendiente(movimiento);
    // RN-21
    const { cuenta } = calcularCuenta(movimientos.filter((m) => m.id !== id));
    if (cuenta.saldo < 0) throw new ErrorApi('DEUDA_NEGATIVA', ERRORES.DEUDA_NEGATIVA.mensaje);
    await repo.anular(tx, id, motivo);
    return releer(tx, clienteId, id);
  });
