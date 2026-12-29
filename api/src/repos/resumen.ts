import type { Prisma } from '../generado/prisma/client';

export interface Resumen {
  totalPorCobrar: number;
  clientesQueDeben: number;
  totalClientes: number;
  fiadosSinPagar: number;
  cuentasPorCerrar: number;
}

/** R-02: los números de RN-27, de todo hasta ahora. Las vistas ya dejan fuera los anulados. */
export async function calcular(db: Prisma.TransactionClient): Promise<Resumen | undefined> {
  const [resumen] = await db.$queryRaw<Resumen[]>`
    SELECT coalesce(sum(saldo), 0)::int AS "totalPorCobrar",
           (count(*) FILTER (WHERE saldo > 0))::int AS "clientesQueDeben",
           count(*)::int AS "totalClientes",
           (SELECT count(*)::int FROM v_fiado WHERE falta > 0) AS "fiadosSinPagar",
           (count(*) FILTER (WHERE por_cerrar))::int AS "cuentasPorCerrar"
    FROM v_cliente`;
  return resumen;
}
