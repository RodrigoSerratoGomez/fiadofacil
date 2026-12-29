import {
  anulacion,
  cambioFiado,
  ERRORES,
  nuevoMovimiento,
  type NuevoMovimiento,
} from '@fiadofacil/shared';
import { Router } from 'express';
import { anularMovimiento, editarFiado, registrarMovimiento } from '../casos/movimientos';
import type { PrismaClient } from '../generado/prisma/client';
import { falloSimulado } from '../middlewares/falloSimulado';
import { leerId, validar } from './validar';

const { cliente, movimiento } = ERRORES.NO_EXISTE.mensaje;

/** R-07 a R-09, bajo `/api`. `simularFalloPagos` es el texto de `SIMULAR_FALLO_PAGOS`. */
export function movimientos(db: PrismaClient, simularFalloPagos: string | undefined): Router {
  const rutas = Router();

  rutas.post<string, { id: string }>(
    '/clientes/:id/movimientos',
    (req, _res, next) => {
      leerId(req.params.id, cliente);
      req.body = validar(nuevoMovimiento, req.body);
      next();
    },
    // Después de validar: un pago inválido sigue dando 400 (E2.6 §3)
    falloSimulado(simularFalloPagos),
    async (req, res) => {
      const datos: NuevoMovimiento = req.body;
      res.status(201).json(await registrarMovimiento(db, leerId(req.params.id, cliente), datos));
    },
  );

  rutas.patch('/movimientos/:id', async (req, res) => {
    const id = leerId(req.params.id, movimiento);
    res.json({ movimiento: await editarFiado(db, id, validar(cambioFiado, req.body)) });
  });

  rutas.post('/movimientos/:id/anulacion', async (req, res) => {
    const id = leerId(req.params.id, movimiento);
    res.json({ movimiento: await anularMovimiento(db, id, validar(anulacion, req.body)) });
  });

  return rutas;
}
