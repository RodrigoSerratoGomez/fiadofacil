import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient, type Prisma } from '../generado/prisma/client';

/** Lo que espera `/api/salud`. */
const LIMITE_SALUD = 2000;
/** Lo que espera cada consulta, también por el bloqueo de la cuenta. La corta PostgreSQL y no alcanza al COMMIT. */
const LIMITE_CONSULTA = 5000;
/**
 * Los de Prisma: conseguir la conexión y llegar al COMMIT. Juntos son menos que `LIMITE_TRANSACCION`:
 * así, a los 10 s, o el COMMIT ya empezó o la transacción ya no se guarda.
 */
const LIMITES_PRISMA = { maxWait: 2000, timeout: 5000 };
/** Lo que espera una transacción en total, con el COMMIT. Menos que los 15 s de la web. */
const LIMITE_TRANSACCION = 10_000;

export function crearBase(url: string): Pool {
  const base = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 2000,
    statement_timeout: LIMITE_CONSULTA,
  });
  // Sin esto, el proceso se cae cuando la base se detiene
  base.on('error', (error) => console.error('Conexión con la base perdida:', error.message));
  return base;
}

/** Prisma sobre las mismas conexiones. */
export const crearPrisma = (base: Pool): PrismaClient =>
  new PrismaClient({ adapter: new PrismaPg(base), transactionOptions: LIMITES_PRISMA });

/**
 * Una transacción con un límite total. Si se acaba durante el COMMIT, no se sabe si se guardó:
 * la base lo termina por su cuenta y la conexión vuelve al grupo recién entonces.
 */
export async function transaccion<T>(
  db: PrismaClient,
  hacer: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let reloj: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(
      () => rechazar(new Error(`La transacción pasó de ${LIMITE_TRANSACCION} ms`)),
      LIMITE_TRANSACCION,
    );
  });
  try {
    return await Promise.race([db.$transaction(hacer), limite]);
  } finally {
    clearTimeout(reloj);
  }
}

/** Falla si la base no responde. */
export async function comprobarBase(base: Pool): Promise<void> {
  const consulta = { text: 'SELECT 1', query_timeout: LIMITE_SALUD };
  await base.query(consulta);
}
