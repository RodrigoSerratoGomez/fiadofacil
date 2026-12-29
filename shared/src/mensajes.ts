import { formatearSoles } from './dinero';

/** Validación (E2.4 §1): los usan el formulario y el API (N-2). */
export const VALIDACION = {
  nombre: 'El nombre debe tener entre 2 y 60 letras', // V-01
  celular: 'El celular debe tener 9 dígitos y empezar en 9', // V-02
  montoMinimo: 'El monto debe ser mayor que 0', // V-03
  montoMaximo: 'El monto no puede pasar de S/ 10,000.00', // V-04
  montoDecimales: 'Usa como máximo 2 decimales', // V-05
  descripcionVacia: 'Escribe una descripción', // V-06
  descripcionLarga: 'La descripción puede tener hasta 120 letras', // V-07
  fechaFutura: 'La fecha no puede ser futura', // V-08
  medio: 'Elige cómo pagó', // V-09
  motivoVacio: 'Escribe el motivo de la anulación', // V-10
  motivoLargo: 'El motivo puede tener hasta 120 letras', // V-11
  fechaVacia: 'Elige la fecha de la compra', // V-12
  nombreVacio: 'Escribe el nombre del cliente', // V-13
  montoFormato: 'Escribe el monto solo con números y punto, como 12.50', // V-14
} as const;

/** Errores del API (E2.4 §2), por su `codigo`. */
export const ERRORES = {
  // E-01
  CELULAR_REPETIDO: { http: 409, mensaje: 'Ya hay un cliente con ese celular' },
  // E-02
  PAGO_MAYOR_DEUDA: {
    http: 409,
    mensaje: (deudaCentimos: number) =>
      `El pago no puede ser mayor que la deuda (${formatearSoles(deudaCentimos)})`,
  },
  // E-03
  FIADO_CON_PAGOS: {
    http: 409,
    mensaje: 'Este fiado ya recibió pagos y no se puede modificar',
  },
  // E-04
  PAGO_NO_EDITABLE: {
    http: 409,
    mensaje: 'Un pago no se modifica: anúlalo y anótalo de nuevo',
  },
  // E-05
  ANULADO: { http: 409, mensaje: 'Este movimiento ya está anulado' },
  // E-06
  DEUDA_NEGATIVA: { http: 409, mensaje: 'Con este cambio la deuda quedaría negativa' },
  // E-07
  NO_EXISTE: {
    http: 404,
    mensaje: {
      cliente: 'No encontramos este cliente',
      movimiento: 'No encontramos este movimiento',
      ruta: 'No encontramos lo que buscas',
    },
  },
  // E-08
  DATOS_INVALIDOS: { http: 400, mensaje: 'Revisa los datos marcados' },
  // E-09
  ERROR_INTERNO: { http: 500, mensaje: 'Algo falló de nuestro lado. Inténtalo otra vez' },
} as const;

export type CodigoError = keyof typeof ERRORES;
