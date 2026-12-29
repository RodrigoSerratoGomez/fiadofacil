import { ERRORES } from '@fiadofacil/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ErrorApi } from '../error';

/** Una ruta que no existe, del API o de la web (E-07). */
export const rutaInexistente: RequestHandler = () => {
  throw new ErrorApi('NO_EXISTE', ERRORES.NO_EXISTE.mensaje.ruta);
};

/**
 * Errores de `express.json()`: JSON mal formado, muy grande o en una codificación que no se lee.
 * Un cuerpo comprimido y dañado no trae `type`, solo el 400.
 */
const esCuerpoIlegible = (error: unknown): boolean =>
  error instanceof Error &&
  (('type' in error &&
    typeof error.type === 'string' &&
    /^(entity|encoding|charset|request)\./.test(error.type)) ||
    ('status' in error && error.status === 400));

function traducir(error: unknown): ErrorApi {
  if (error instanceof ErrorApi) return error;
  // URIError: la dirección trae un % mal escrito
  if (esCuerpoIlegible(error) || error instanceof URIError)
    return new ErrorApi('DATOS_INVALIDOS', ERRORES.DATOS_INVALIDOS.mensaje);
  return new ErrorApi('ERROR_INTERNO', ERRORES.ERROR_INTERNO.mensaje, { cause: error });
}

/** Todo error sale con el contrato de E2.6 §1. Los detalles técnicos solo van al log. */
export const errores: ErrorRequestHandler = (error, req, res, next) => {
  const { codigo, message: mensaje, detalle } = traducir(error);
  const { campos, clienteId, cause, http = ERRORES[codigo].http } = detalle;
  if (http >= 500) console.error(`${req.method} ${req.path} → ${http}:`, cause);
  if (res.headersSent) return next(error);
  // JSON no escribe los que son undefined
  res.status(http).json({ error: { codigo, mensaje, campos, clienteId } });
};
