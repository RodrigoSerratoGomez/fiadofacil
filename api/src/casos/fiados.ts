import { interpretarBusqueda, type FiltrosFiados } from '@fiadofacil/shared';
import type { PrismaClient } from '../generado/prisma/client';
import * as repo from '../repos/fiados';

/** R-10 */
export async function listarFiados(db: PrismaClient, { q, ...filtros }: FiltrosFiados) {
  const { pagina, porPagina } = filtros;
  const { items, total, filtroCliente } = await repo.listar(db, {
    ...filtros,
    busqueda: interpretarBusqueda(q),
  });
  return { items, filtroCliente, pagina, porPagina, total };
}
