/** «Pérez» → «perez»: minúsculas y sin tildes (RN-25). */
export const normalizar = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export type Busqueda = { por: 'celular' | 'nombre'; texto: string } | null;

/** Solo dígitos, desde 3 y sin contar espacios → celular. Con letras, desde 2 → nombre. Si no, `null`: no filtra (E2.6 §3). */
export function interpretarBusqueda(q: string): Busqueda {
  const texto = normalizar(q).trim().replace(/\s+/g, ' ');
  const sinEspacios = texto.replaceAll(' ', '');
  if (/^\d+$/.test(sinEspacios))
    return sinEspacios.length >= 3 ? { por: 'celular', texto: sinEspacios } : null;
  return /\p{L}/u.test(texto) && texto.length >= 2 ? { por: 'nombre', texto } : null;
}
