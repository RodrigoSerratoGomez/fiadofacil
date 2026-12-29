import { filtrosFiados } from '@fiadofacil/shared';
import { Router } from 'express';
import { listarFiados } from '../casos/fiados';
import type { PrismaClient } from '../generado/prisma/client';
import { calcular } from '../repos/resumen';
import { validar } from './validar';

/** R-02 y R-10, bajo `/api`: lo que ve el Inicio y Mis fiados. */
export function fiados(db: PrismaClient): Router {
  const rutas = Router();

  // Sin caso de uso: no hay reglas, solo una consulta
  rutas.get('/resumen', async (_req, res) => {
    res.json(await calcular(db));
  });

  rutas.get('/fiados', async (req, res) => {
    res.json(await listarFiados(db, validar(filtrosFiados, req.query)));
  });

  return rutas;
}
