import { z } from 'zod';
import { ERRORES, VALIDACION } from '../mensajes';
import { sinCaracterNulo } from './texto';

const nombre = z
  .string({ error: ({ input }) => (input == null ? VALIDACION.nombreVacio : VALIDACION.nombre) })
  .refine(sinCaracterNulo, { error: VALIDACION.nombre, abort: true })
  .transform((texto) => texto.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(1, { error: VALIDACION.nombreVacio, abort: true })
      .min(2, VALIDACION.nombre)
      .max(60, VALIDACION.nombre),
  );

/** Los espacios se quitan: «987 654 321» se guarda como 987654321 (RN-02). */
const celular = z
  .string({ error: VALIDACION.celular })
  .transform((texto) => texto.replace(/\s/g, ''))
  .pipe(z.string().regex(/^9\d{8}$/, VALIDACION.celular));

const error = ERRORES.DATOS_INVALIDOS.mensaje;

export const nuevoCliente = z.object({ nombre, celular }, { error });
export type NuevoCliente = z.infer<typeof nuevoCliente>;

/** Un cambio vacío se rechaza (E2.6 §3). */
export const cambioCliente = z
  .object({ nombre: nombre.optional(), celular: celular.optional() }, { error })
  .refine((cambio) => cambio.nombre !== undefined || cambio.celular !== undefined, { error });
export type CambioCliente = z.infer<typeof cambioCliente>;
