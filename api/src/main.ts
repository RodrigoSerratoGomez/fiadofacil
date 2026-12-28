import { join } from 'node:path';
import express from 'express';
import { Pool } from 'pg';

const PUERTO = 3000;
const WEB = join(import.meta.dirname, '../../web/dist');

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error('Falta la variable de entorno DATABASE_URL');

const base = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
});
// Sin esto, el proceso se cae cuando la base se detiene
base.on('error', (error) => console.error('Conexión con la base perdida:', error.message));

const app = express();

app.get('/api/salud', async (_req, res) => {
  try {
    await base.query('SELECT 1');
    res.json({ ok: true });
  } catch (error) {
    console.error('La base no responde:', error instanceof Error ? error.message : error);
    res.status(503).end();
  }
});

app.use(express.static(WEB));

app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`FiadoFácil en el puerto ${PUERTO}`);
});
