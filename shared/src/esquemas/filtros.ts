import { z } from 'zod';
import { ERRORES } from '../mensajes';
import { sinCaracterNulo } from './texto';

const error = ERRORES.DATOS_INVALIDOS.mensaje;

// Los parámetros de la URL llegan como texto
const enteroPositivo = z.coerce.number({ error }).int({ error }).min(1, { error });

/** Un tope para que una petición no pida toda la base (E2.6 §3). */
const MAXIMO_POR_PAGINA = 50;

const comunes = {
  q: z.string({ error }).refine(sinCaracterNulo, { error }).default(''),
  pagina: enteroPositivo.default(1),
  porPagina: enteroPositivo.max(MAXIMO_POR_PAGINA, { error }).default(10),
};

export const filtrosClientes = z.object({
  ...comunes,
  estado: z.enum(['todos', 'con-deuda', 'al-dia'], { error }).default('con-deuda'),
  orden: z.enum(['recientes', 'saldo', 'antiguedad'], { error }).default('recientes'),
});
export type FiltrosClientes = z.infer<typeof filtrosClientes>;

export const filtrosFiados = z.object({
  ...comunes,
  // `cliente=` vacío es «sin filtro de cliente» (RN-31)
  cliente: z
    .union([z.literal('').transform(() => undefined), enteroPositivo], { error })
    .optional(),
  estado: z.enum(['por-cobrar', 'pagados', 'anulados'], { error }).default('por-cobrar'),
  orden: z.enum(['recientes', 'antiguos', 'mayor-falta'], { error }).default('recientes'),
});
export type FiltrosFiados = z.infer<typeof filtrosFiados>;
