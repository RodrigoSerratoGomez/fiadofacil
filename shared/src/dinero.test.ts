import { describe, expect, it } from 'vitest';
import { formatearSoles, solesACentimos, tieneMaximoDosDecimales } from './index';

describe('U-03 · dinero', () => {
  it.each([
    ['0.29', true],
    ['12', true],
    ['12.5', true],
    ['1.005', false],
    ['12.500', false],
  ])('2 decimales sobre el texto: %s → %s', (texto, esperado) => {
    expect(tieneMaximoDosDecimales(texto)).toBe(esperado);
  });

  it.each([
    ['0.29', 29],
    ['.5', 50],
    ['12.', 1200],
    ['12.5', 1250],
    ['1.05', 105],
    ['10000', 1_000_000],
  ])('soles a céntimos: %s → %i', (texto, centimos) => {
    expect(solesACentimos(texto)).toBe(centimos);
  });

  it.each([
    [123450, 'S/ 1,234.50'],
    [2000, 'S/ 20.00'],
    [5, 'S/ 0.05'],
    [1_000_000, 'S/ 10,000.00'],
  ])('formato: %i → %s', (centimos, texto) => {
    expect(formatearSoles(centimos)).toBe(texto);
  });
});
