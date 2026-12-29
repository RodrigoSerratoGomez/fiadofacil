import { ERRORES } from '@fiadofacil/shared';
import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { ErrorApi } from '../error';
import { comprobarBase } from '../repos/base';

/** R-01: 200 con la base; sin ella, 503 con E-09. */
export const salud =
  (base: Pool): RequestHandler =>
  async (_req, res) => {
    try {
      await comprobarBase(base);
    } catch (cause) {
      throw new ErrorApi('ERROR_INTERNO', ERRORES.ERROR_INTERNO.mensaje, { http: 503, cause });
    }
    res.json({ ok: true });
  };
