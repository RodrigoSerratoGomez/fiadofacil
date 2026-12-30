import type { Busqueda, FiltrosClientes } from '@fiadofacil/shared';
import { Prisma } from '../generado/prisma/client';

type Db = Prisma.TransactionClient;

const CLIENTE = {
  id: true,
  nombre: true,
  celular: true,
  creadoEn: true,
} satisfies Prisma.ClienteSelect;
export type Cliente = Prisma.ClienteGetPayload<{ select: typeof CLIENTE }>;

type DatosCliente = Pick<Prisma.ClienteCreateInput, 'nombre' | 'nombreBusqueda' | 'celular'>;

export const crear = (db: Db, data: DatosCliente): Promise<Cliente> =>
  db.cliente.create({ data, select: CLIENTE });

export const editar = (db: Db, id: number, data: Partial<DatosCliente>): Promise<Cliente> =>
  db.cliente.update({ where: { id }, data, select: CLIENTE });

export const buscarPorId = (db: Db, id: number): Promise<Cliente | null> =>
  db.cliente.findUnique({ where: { id }, select: CLIENTE });

/**
 * Bloquea al cliente hasta que termine la transacción: nadie más anota en su cuenta (E2.5 §3).
 * `false` si no existe.
 */
export async function bloquear(tx: Db, id: number): Promise<boolean> {
  const filas = await tx.$queryRaw<unknown[]>`SELECT id FROM cliente WHERE id = ${id} FOR UPDATE`;
  return filas.length > 0;
}

/**
 * Espera a que termine quien tenga la cuenta con `bloquear`, también si está en el COMMIT.
 * Lo que se lea después, en otra consulta, ya trae lo que guardó. `false` si no existe.
 */
export async function esperarCuenta(tx: Db, id: number): Promise<boolean> {
  const filas = await tx.$queryRaw<unknown[]>`SELECT id FROM cliente WHERE id = ${id} FOR SHARE`;
  return filas.length > 0;
}

export const buscarPorCelular = (db: Db, celular: string): Promise<Cliente | null> =>
  db.cliente.findUnique({ where: { celular }, select: CLIENTE });

/** El celular es lo único que no se repite en `cliente`. */
export const esCelularRepetido = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

export interface ClienteListado {
  id: number;
  nombre: string;
  celular: string;
  saldo: number;
  ultimoMovimientoEn: Date;
  saldadaEl: Date | null;
  sinPagarDesde: Date | null;
  sinMovimientos: boolean;
}

// Mapas cerrados: el texto del usuario nunca llega al SQL. Un filtro o un orden nuevo es una entrada más

/** RN-22: sin movimientos vigentes no es «Al día». */
const ESTADOS: Record<FiltrosClientes['estado'], Prisma.Sql> = {
  todos: Prisma.sql`TRUE`,
  'con-deuda': Prisma.sql`v.saldo > 0`,
  'al-dia': Prisma.sql`v.saldo = 0 AND NOT v.sin_movimientos`,
};

/** RN-23. En «antigüedad», los que no deben van al final (E1.3). */
const ORDENES: Record<FiltrosClientes['orden'], Prisma.Sql> = {
  recientes: Prisma.sql`v.ultimo_movimiento_en DESC`,
  saldo: Prisma.sql`v.saldo DESC`,
  antiguedad: Prisma.sql`v.sin_pagar_desde ASC NULLS LAST`,
};

const COLUMNAS: Record<NonNullable<Busqueda>['por'], Prisma.Sql> = {
  nombre: Prisma.sql`c.nombre_busqueda`,
  celular: Prisma.sql`c.celular`,
};

/**
 * RN-25, sobre `cliente c`. Con strpos, un «%» o un «_» de la búsqueda no son comodines, como en LIKE.
 */
export const coincide = (busqueda: Busqueda): Prisma.Sql =>
  busqueda
    ? Prisma.sql`strpos(${COLUMNAS[busqueda.por]}, ${busqueda.texto}) > 0`
    : Prisma.sql`TRUE`;

interface Consulta extends Pick<FiltrosClientes, 'estado' | 'orden' | 'pagina' | 'porPagina'> {
  busqueda: Busqueda;
}

/** `total` cuenta lo filtrado; `totalSinFiltro`, todos los clientes. */
export async function listar(
  db: Db,
  { busqueda, estado, orden, pagina, porPagina }: Consulta,
): Promise<{ items: ClienteListado[]; total: number; totalSinFiltro: number }> {
  const filtrados = Prisma.sql`
    FROM cliente c JOIN v_cliente v ON v.cliente_id = c.id
    WHERE ${ESTADOS[estado]} AND ${coincide(busqueda)}`;

  const [items, [conteo]] = await Promise.all([
    // Empates: por nombre, sin que cuenten las tildes, y luego por id
    db.$queryRaw<ClienteListado[]>`
      SELECT c.id, c.nombre, c.celular, v.saldo,
             v.ultimo_movimiento_en AS "ultimoMovimientoEn",
             v.saldada_el AS "saldadaEl",
             v.sin_pagar_desde AS "sinPagarDesde",
             v.sin_movimientos AS "sinMovimientos"
      ${filtrados}
      ORDER BY ${ORDENES[orden]}, c.nombre_busqueda, c.id
      LIMIT ${porPagina} OFFSET (${pagina}::bigint - 1) * ${porPagina}`,
    db.$queryRaw<{ total: number; totalSinFiltro: number }[]>`
      SELECT count(*)::int AS total,
             (SELECT count(*)::int FROM cliente) AS "totalSinFiltro"
      ${filtrados}`,
  ]);
  return { items, total: conteo?.total ?? 0, totalSinFiltro: conteo?.totalSinFiltro ?? 0 };
}
