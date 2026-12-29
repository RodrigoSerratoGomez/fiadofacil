import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generado/prisma/client';

export function crearBase(url: string): Pool {
  const base = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 2000,
    query_timeout: 2000,
  });
  // Sin esto, el proceso se cae cuando la base se detiene
  base.on('error', (error) => console.error('Conexión con la base perdida:', error.message));
  return base;
}

/** Prisma sobre las mismas conexiones. */
export const crearPrisma = (base: Pool): PrismaClient =>
  new PrismaClient({ adapter: new PrismaPg(base) });

/** Falla si la base no responde. */
export async function comprobarBase(base: Pool): Promise<void> {
  await base.query('SELECT 1');
}
