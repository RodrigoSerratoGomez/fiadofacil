import { ERRORES, type CodigoError } from '@fiadofacil/shared';

interface Detalle {
  /** El mensaje de cada campo (V-xx). */
  campos?: Record<string, string>;
  /** Solo en `CELULAR_REPETIDO`: el cliente que ya tiene ese celular. */
  clienteId?: number;
  /** Solo si no es el de `ERRORES`: `/api/salud` responde 503. */
  http?: number;
  /** La causa técnica: va al log, nunca a la respuesta. */
  cause?: unknown;
}

/** Un error del contrato (E2.6 §1). `mensaje` es un texto de E2.4. No conoce Express: lo lanzan los casos. */
export class ErrorApi extends Error {
  override name = 'ErrorApi';

  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly detalle: Detalle = {},
  ) {
    super(mensaje, { cause: detalle.cause });
  }
}

/** Editar con los valores que ya tiene responde igual que `{}` (E2.6 §3). */
export const cambioVacio = () =>
  new ErrorApi('DATOS_INVALIDOS', ERRORES.DATOS_INVALIDOS.mensaje, { campos: {} });
