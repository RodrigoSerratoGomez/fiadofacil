import { vi } from 'vitest';

/** jsdom no tiene `matchMedia`: responde como el celular o como PC, que en la app es `lg:`. */
export const pantalla = (cual: 'celular' | 'pc') =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: cual === 'pc' && consulta === '(width >= 64rem)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
