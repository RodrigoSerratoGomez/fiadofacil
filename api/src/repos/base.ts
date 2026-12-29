import { Pool } from 'pg';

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

/** Falla si la base no responde. */
export async function comprobarBase(base: Pool): Promise<void> {
  await base.query('SELECT 1');
}
