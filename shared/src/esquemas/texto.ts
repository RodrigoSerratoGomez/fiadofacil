/** PostgreSQL no guarda el carácter nulo: un texto que lo trae se rechaza (E2.6 §3). */
export const sinCaracterNulo = (texto: string): boolean => !texto.includes('\0');
