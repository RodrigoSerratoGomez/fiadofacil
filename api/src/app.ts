import { posix } from 'node:path';
import express, { type Express } from 'express';
import type { Pool } from 'pg';
import { errores, rutaInexistente } from './middlewares/errores';
import { crearPrisma } from './repos/base';
import { clientes } from './rutas/clientes';
import { fiados } from './rutas/fiados';
import { movimientos } from './rutas/movimientos';
import { salud } from './rutas/salud';

interface Opciones {
  base: Pool;
  /** La carpeta de la web construida. */
  web: string;
  /** El texto de `SIMULAR_FALLO_PAGOS`. */
  simularFalloPagos: string | undefined;
}

/** Arma la app sin abrir un puerto, para probarla con supertest. */
export function crearApp({ base, web, simularFalloPagos }: Opciones): Express {
  const app = express();
  const db = crearPrisma(base);

  // Todo cuerpo se lee como JSON: el curl de N-2 (E2.6 §3) no manda Content-Type
  app.use('/api', express.json({ type: () => true }));

  app.get('/api/salud', salud(base));
  app.use('/api/clientes', clientes(db));
  app.use('/api', fiados(db));
  app.use('/api', movimientos(db, simularFalloPagos));
  app.use('/api', rutaInexistente);

  app.use(express.static(web));
  // Las rutas de la web (N-4): abrir /clientes?estado=con-deuda directo da la app.
  // Con extensión es un archivo que no existe; `req.path` no trae la query
  app.get('/{*ruta}', (req, res, next) => {
    if (posix.extname(req.path)) return next();
    res.sendFile('index.html', { root: web });
  });
  app.use(rutaInexistente);

  app.use(errores);
  return app;
}
