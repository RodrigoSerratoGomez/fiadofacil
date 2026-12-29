import type { Busqueda, EstadoFiado, FiltrosFiados } from '@fiadofacil/shared';
import { Prisma } from '../generado/prisma/client';
import { coincide } from './clientes';

type Db = Prisma.TransactionClient;

interface FilaFiado {
  id: number;
  clienteId: number;
  nombre: string;
  celular: string;
  descripcion: string;
  monto: number;
  cubierto: number;
  falta: number;
  estado: EstadoFiado;
  fechaCompra: Date;
  registradoEn: Date;
  editado: boolean;
  anuladoEn: Date | null;
  motivoAnulacion: string | null;
}

const aFiado = ({
  clienteId,
  nombre,
  celular,
  anuladoEn,
  motivoAnulacion,
  ...fiado
}: FilaFiado) => ({
  ...fiado,
  cliente: { id: clienteId, nombre, celular },
  anulado:
    anuladoEn !== null && motivoAnulacion !== null
      ? { en: anuladoEn, motivo: motivoAnulacion }
      : null,
});
export type FiadoListado = ReturnType<typeof aFiado>;

// Mapas cerrados, como en clientes.ts: un filtro o un orden nuevo es una entrada más

/** `v_fiado` solo tiene los vigentes: en un anulado, `falta` es NULL. */
const ESTADOS: Record<FiltrosFiados['estado'], Prisma.Sql> = {
  'por-cobrar': Prisma.sql`v.falta > 0`,
  pagados: Prisma.sql`v.falta = 0`,
  anulados: Prisma.sql`m.anulado_en IS NOT NULL`,
};

/** RN-31 */
const ORDENES: Record<FiltrosFiados['orden'], Prisma.Sql> = {
  recientes: Prisma.sql`m.registrado_en DESC`,
  // El orden del cuaderno (ADR-05)
  antiguos: Prisma.sql`m.id`,
  'mayor-falta': Prisma.sql`coalesce(v.falta, 0) DESC`,
};

interface Consulta extends Omit<FiltrosFiados, 'q'> {
  busqueda: Busqueda;
}

/** R-10: `filtroCliente` es `null` sin filtro o si ese cliente no existe. */
export async function listar(
  db: Db,
  { busqueda, cliente, estado, orden, pagina, porPagina }: Consulta,
): Promise<{
  items: FiadoListado[];
  total: number;
  filtroCliente: { id: number; nombre: string } | null;
}> {
  // bigint: el número de la dirección puede no caber en un int
  const delCliente =
    cliente === undefined ? Prisma.sql`TRUE` : Prisma.sql`c.id = ${cliente}::bigint`;
  const filtrados = Prisma.sql`
    FROM movimiento m
    JOIN cliente c ON c.id = m.cliente_id
    LEFT JOIN v_fiado v ON v.movimiento_id = m.id
    WHERE m.tipo = 'fiado' AND ${ESTADOS[estado]} AND ${delCliente} AND ${coincide(busqueda)}`;

  const [filas, [conteo], [filtroCliente]] = await Promise.all([
    // Empates: por nombre, sin que cuenten las tildes, y luego por id
    db.$queryRaw<FilaFiado[]>`
      SELECT m.id, c.id AS "clienteId", c.nombre, c.celular, m.descripcion,
             m.monto_centimos AS monto,
             coalesce(v.cubierto, 0) AS cubierto,
             coalesce(v.falta, 0) AS falta,
             CASE
               WHEN m.anulado_en IS NOT NULL THEN 'anulado'
               WHEN v.falta = 0 THEN 'pagado'
               WHEN v.cubierto = 0 THEN 'pendiente'
               ELSE 'parcial'
             END AS estado,
             m.fecha_compra AS "fechaCompra",
             m.registrado_en AS "registradoEn",
             EXISTS (SELECT FROM cambio_movimiento h WHERE h.movimiento_id = m.id) AS editado,
             m.anulado_en AS "anuladoEn",
             m.motivo_anulacion AS "motivoAnulacion"
      ${filtrados}
      ORDER BY ${ORDENES[orden]}, c.nombre_busqueda, m.id
      LIMIT ${porPagina} OFFSET (${pagina}::bigint - 1) * ${porPagina}`,
    db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${filtrados}`,
    cliente === undefined
      ? []
      : db.$queryRaw<
          { id: number; nombre: string }[]
        >`SELECT c.id, c.nombre FROM cliente c WHERE ${delCliente}`,
  ]);
  return {
    items: filas.map(aFiado),
    total: conteo?.total ?? 0,
    filtroCliente: filtroCliente ?? null,
  };
}
