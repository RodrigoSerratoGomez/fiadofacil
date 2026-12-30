import {
  calcularCuenta,
  ERRORES,
  interpretarBusqueda,
  normalizar,
  type CambioCliente,
  type FiltrosClientes,
  type NuevoCliente,
} from '@fiadofacil/shared';
import { cambioVacio, ErrorApi } from '../error';
import type { Prisma, PrismaClient } from '../generado/prisma/client';
import { transaccion } from '../repos/base';
import * as repo from '../repos/clientes';
import { movimientosDe } from '../repos/movimientos';

const noExiste = () => new ErrorApi('NO_EXISTE', ERRORES.NO_EXISTE.mensaje.cliente);

/**
 * RN-03: el celular no se repite. Lo decide la base al escribir, así tampoco pasan dos altas a la vez;
 * después se busca de quién es, para «Ver su cuenta».
 */
async function sinRepetirCelular<T>(
  db: PrismaClient,
  celular: string | undefined,
  escribir: () => Promise<T>,
): Promise<T> {
  try {
    return await escribir();
  } catch (error) {
    if (celular === undefined || !repo.esCelularRepetido(error)) throw error;
    const dueno = await repo.buscarPorCelular(db, celular);
    throw new ErrorApi('CELULAR_REPETIDO', ERRORES.CELULAR_REPETIDO.mensaje, {
      clienteId: dueno?.id,
    });
  }
}

/** R-03 */
export async function listarClientes(db: PrismaClient, { q, ...filtros }: FiltrosClientes) {
  const { pagina, porPagina } = filtros;
  const { items, total, totalSinFiltro } = await repo.listar(db, {
    ...filtros,
    busqueda: interpretarBusqueda(q),
  });
  return { items, pagina, porPagina, total, totalSinFiltro };
}

/** R-04 */
export const crearCliente = (db: PrismaClient, { nombre, celular }: NuevoCliente) =>
  sinRepetirCelular(db, celular, () =>
    repo.crear(db, { nombre, nombreBusqueda: normalizar(nombre), celular }),
  );

/** R-05: solo guarda lo que de verdad cambia (E2.6 §3). Sin historial (RN-04). */
export async function editarCliente(db: PrismaClient, id: number, datos: CambioCliente) {
  const actual = await repo.buscarPorId(db, id);
  if (!actual) throw noExiste();
  const nombre = datos.nombre === actual.nombre ? undefined : datos.nombre;
  const celular = datos.celular === actual.celular ? undefined : datos.celular;
  if (nombre === undefined && celular === undefined) throw cambioVacio();
  return sinRepetirCelular(db, celular, () =>
    repo.editar(db, id, {
      nombre,
      nombreBusqueda: nombre === undefined ? undefined : normalizar(nombre),
      celular,
    }),
  );
}

/** R-06: el saldo y los estados se calculan, nunca se guardan (ADR-04). */
export async function verCuenta(db: Prisma.TransactionClient, id: number) {
  const cliente = await repo.buscarPorId(db, id);
  if (!cliente) throw noExiste();
  return { cliente, ...calcularCuenta(await movimientosDe(db, id)) };
}

/**
 * R-06 con `?esperar=1`: si se está guardando algo en la cuenta, responde cuando termina. Tras un 500 o
 * sin respuesta, dice de verdad si lo enviado quedó. Espera lo que cualquier consulta; si no alcanza, 500.
 */
export const verCuentaAlTerminar = (db: PrismaClient, id: number) =>
  transaccion(db, async (tx) => {
    if (!(await repo.esperarCuenta(tx, id))) throw noExiste();
    return verCuenta(tx, id);
  });
