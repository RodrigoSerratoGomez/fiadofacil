import { setTimeout as esperar } from 'node:timers/promises';
import { ERRORES } from '@fiadofacil/shared';
import type { RequestHandler } from 'express';
import { ErrorApi } from '../error';

/** Sin la espera, el saldo bajaría y volvería tan rápido que no se vería. */
const ESPERA_MS = 800;

/**
 * N-3: con `SIMULAR_FALLO_PAGOS=1`, un pago espera y responde 500. Los fiados pasan de largo.
 * Se compara con `'1'` porque el valor por defecto, `'0'`, es un texto y por eso es verdadero.
 */
export const falloSimulado =
  (valor: string | undefined): RequestHandler =>
  async (req, _res, next) => {
    if (valor === '1' && req.body?.tipo === 'pago') {
      await esperar(ESPERA_MS);
      throw new ErrorApi('ERROR_INTERNO', ERRORES.ERROR_INTERNO.mensaje, {
        cause: 'fallo simulado con SIMULAR_FALLO_PAGOS=1',
      });
    }
    next();
  };
