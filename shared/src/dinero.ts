// En la base y en las respuestas del API el dinero va en céntimos enteros; en las peticiones, en soles.

const numeroEnTexto = /^-?(\d+\.?\d*|\.\d+)$/;

/** El texto es un número escrito con dígitos y punto decimal («12.5», «-5»). */
export const esNumero = (texto: string): boolean => numeroEnTexto.test(texto);

/** Se mira el texto y no `× 100`: en coma flotante, `1.005 * 100` da `100.49999…`. */
export const tieneMaximoDosDecimales = (texto: string): boolean =>
  esNumero(texto) && (texto.split('.')[1] ?? '').length <= 2;

/** «12.5» → 1250. Espera un texto ya validado: positivo y con 2 decimales como máximo. */
export function solesACentimos(texto: string): number {
  const [soles = '', decimales = ''] = texto.split('.');
  return Number(soles) * 100 + Number(decimales.padEnd(2, '0'));
}

const formato = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always',
});

/** 123450 → «S/ 1,234.50» (RN-29). */
export const formatearSoles = (centimos: number): string => `S/ ${formato.format(centimos / 100)}`;
