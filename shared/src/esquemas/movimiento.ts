import { z } from 'zod';
import { esNumero, solesACentimos, tieneMaximoDosDecimales } from '../dinero';
import { ERRORES, VALIDACION } from '../mensajes';
import { sinCaracterNulo } from './texto';

const MONTO_MAXIMO_SOLES = 10_000;
const TOLERANCIA_RELOJ_MS = 60_000;

const error = ERRORES.DATOS_INVALIDOS.mensaje;

export const MEDIOS = ['efectivo', 'yape', 'plin', 'transferencia', 'otro'] as const;

/** Entra en soles (número del API o texto del formulario) y sale en céntimos (E2.6 §1). */
const monto = z
  .union([z.number(), z.string()], {
    error: ({ input }) =>
      // Zod no acepta Infinity como número: es lo que da JSON.parse('1e999')
      input === Infinity
        ? VALIDACION.montoMaximo
        : input == null || typeof input === 'number'
          ? VALIDACION.montoMinimo
          : VALIDACION.montoFormato,
  })
  .transform((valor, ctx) => {
    const texto = String(valor).trim();
    const soles = Number(texto);
    const mensaje =
      typeof valor === 'string' && texto !== '' && !esNumero(texto)
        ? VALIDACION.montoFormato
        : soles <= 0
          ? VALIDACION.montoMinimo
          : soles > MONTO_MAXIMO_SOLES
            ? VALIDACION.montoMaximo
            : tieneMaximoDosDecimales(texto)
              ? null
              : VALIDACION.montoDecimales;
    if (mensaje === null) return solesACentimos(texto);
    ctx.addIssue({ code: 'custom', message: mensaje });
    return z.NEVER;
  });

const descripcion = z
  .string({ error: VALIDACION.descripcionVacia })
  .refine(sinCaracterNulo, { error: VALIDACION.descripcionVacia, abort: true })
  .trim()
  .min(1, VALIDACION.descripcionVacia)
  .max(120, VALIDACION.descripcionLarga);

/** ISO 8601. Sin zona, como la da el formulario, es hora de Perú (RN-09). */
const fechaCompra = z
  .string({ error: VALIDACION.fechaVacia })
  // Zod exige los segundos cuando hay zona; ISO 8601 no
  .transform((texto) => texto.replace(/T(\d{2}:\d{2})(?=Z|[+-]|$)/, 'T$1:00'))
  .pipe(z.iso.datetime({ local: true, offset: true, error: VALIDACION.fechaVacia }))
  .transform((texto) => new Date(/(Z|[+-]\d{2}:\d{2})$/.test(texto) ? texto : `${texto}-05:00`))
  // PostgreSQL no guarda el año 0000. Se mira ya en UTC, que es lo que recibe
  .refine((fecha) => fecha.getUTCFullYear() >= 1, VALIDACION.fechaVacia)
  .refine((fecha) => fecha.getTime() <= Date.now() + TOLERANCIA_RELOJ_MS, VALIDACION.fechaFutura);

const comunes = { monto, descripcion, fechaCompra };

export const nuevoMovimiento = z.discriminatedUnion(
  'tipo',
  [
    z.object({ tipo: z.literal('fiado'), ...comunes }),
    z.object({
      tipo: z.literal('pago'),
      ...comunes,
      medio: z.enum(MEDIOS, { error: VALIDACION.medio }),
    }),
  ],
  { error },
);
export type NuevoMovimiento = z.infer<typeof nuevoMovimiento>;

/** Un cambio vacío, o solo con el motivo, se rechaza (E2.6 §3). */
export const cambioFiado = z
  .object(
    {
      monto: monto.optional(),
      descripcion: descripcion.optional(),
      fechaCompra: fechaCompra.optional(),
      motivo: z
        .string({ error })
        .refine(sinCaracterNulo, { error, abort: true })
        .trim()
        .max(120, VALIDACION.motivoLargo)
        .transform((texto) => texto || undefined)
        .optional(),
    },
    { error },
  )
  .refine(
    ({ monto, descripcion, fechaCompra }) =>
      monto !== undefined || descripcion !== undefined || fechaCompra !== undefined,
    { error },
  );
export type CambioFiado = z.infer<typeof cambioFiado>;

export const anulacion = z.object(
  {
    motivo: z
      .string({ error: VALIDACION.motivoVacio })
      .refine(sinCaracterNulo, { error: VALIDACION.motivoVacio, abort: true })
      .trim()
      .min(1, VALIDACION.motivoVacio)
      .max(120, VALIDACION.motivoLargo),
  },
  { error },
);
export type Anulacion = z.infer<typeof anulacion>;
