import { describe, expect, it } from 'vitest';
import { diasDesde, formatearCelular, formatearFecha } from './formato';

describe('Formatos', () => {
  it('la fecha va en hora de Perú', () => {
    expect(formatearFecha('2026-12-06T04:59:00Z')).toBe('05/12/2026');
    expect(formatearFecha('2026-12-06T05:00:00Z')).toBe('06/12/2026');
  });

  it('cuenta días de calendario en Lima, no bloques de 24 horas', () => {
    const ahora = new Date('2026-12-28T05:10:00Z'); // 00:10 en Lima
    expect(diasDesde('2026-12-28T05:01:00Z', ahora)).toBe(0);
    expect(diasDesde('2026-12-28T04:59:00Z', ahora)).toBe(1); // 23:59 de la noche anterior
    expect(diasDesde('2026-11-30T12:00:00Z', ahora)).toBe(28);
    expect(diasDesde('2026-12-28T06:00:00Z', ahora)).toBe(0);
  });

  it('separa el celular de 3 en 3', () => {
    expect(formatearCelular('987654321')).toBe('987 654 321');
  });
});
