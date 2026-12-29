import { describe, expect, it } from 'vitest';
import {
  diasDesde,
  formatearCelular,
  formatearFecha,
  ahoraEnLima,
  formatearDia,
  formatearFechaCorta,
  formatearFechaHora,
} from './formato';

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

describe('fecha y hora de Lima', () => {
  it('pasa de un día al otro a las 05:00 UTC, con 00:00 y no 24:00', () => {
    expect(ahoraEnLima(new Date('2026-12-28T04:59:59Z'))).toBe('2026-12-27T23:59');
    expect(ahoraEnLima(new Date('2026-12-28T05:00:00Z'))).toBe('2026-12-28T00:00');
  });
  it('da los tres formatos de las tarjetas', () => {
    const iso = '2027-01-01T02:05:00Z';
    expect(formatearFechaHora(iso)).toBe('31/12/2026 21:05');
    expect(formatearFechaCorta(iso)).toBe('31/12 21:05');
    expect(formatearDia(iso)).toBe('31/12');
  });
});
