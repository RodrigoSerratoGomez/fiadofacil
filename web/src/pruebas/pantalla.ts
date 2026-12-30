import { vi } from 'vitest';

const oyentes = new Set<() => void>();

/**
 * jsdom no tiene `matchMedia`: responde como el celular o como PC, que en la app es `lg:`.
 * Con la app ya abierta, es cambiar el ancho de la ventana: va dentro de `act`.
 */
export const pantalla = (cual: 'celular' | 'pc') => {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: cual === 'pc' && consulta === '(width >= 64rem)',
    addEventListener: (_: 'change', oyente: () => void) => oyentes.add(oyente),
    removeEventListener: (_: 'change', oyente: () => void) => oyentes.delete(oyente),
  }));
  oyentes.forEach((avisar) => avisar());
};
