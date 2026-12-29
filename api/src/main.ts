import { join } from 'node:path';
import { crearApp } from './app';
import { crearBase } from './repos/base';

const PUERTO = 3000;
const WEB = join(import.meta.dirname, '../../web/dist');

const { DATABASE_URL, SIMULAR_FALLO_PAGOS } = process.env;
if (!DATABASE_URL) throw new Error('Falta la variable de entorno DATABASE_URL');

const app = crearApp({
  base: crearBase(DATABASE_URL),
  web: WEB,
  simularFalloPagos: SIMULAR_FALLO_PAGOS,
});

app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`FiadoFácil en el puerto ${PUERTO}`);
});
