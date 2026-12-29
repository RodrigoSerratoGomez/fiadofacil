import { execSync } from 'node:child_process';
import { Client } from 'pg';
import { limpiarBase, quitarDemoras, URL_PRUEBAS } from './base';

/** Corre una vez antes de las pruebas del API: comprueba la base, la migra, la vacía, le quita las demoras y hace que el API la use. */
export default async function preparar() {
  const base = new Client({ connectionString: URL_PRUEBAS, connectionTimeoutMillis: 3000 });
  try {
    await base.connect();
    await base.end();
  } catch (causa) {
    throw new Error(
      'Las pruebas del API necesitan la base de pruebas (puerto 5433). Levántala desde la raíz con:\n' +
        '  docker compose -f docker-compose.yml -f docker-compose.pruebas.yml up -d db',
      { cause: causa },
    );
  }
  process.env.DATABASE_URL = URL_PRUEBAS;
  execSync('npx prisma migrate deploy', {
    cwd: new URL('../..', import.meta.url),
    stdio: 'pipe',
  });
  // Una corrida interrumpida pudo dejar datos y disparadores
  const limpieza = new Client({ connectionString: URL_PRUEBAS });
  await limpieza.connect();
  try {
    await quitarDemoras(limpieza);
    await limpiarBase(limpieza);
  } finally {
    await limpieza.end();
  }
}
