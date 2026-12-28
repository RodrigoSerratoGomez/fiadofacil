import { describe, expect, it } from 'vitest';
import { interpretarBusqueda, normalizar } from './index';

describe('U-04 · normalizar', () => {
  it.each([
    ['Pérez', 'perez'],
    ['JOSÉ Muñoz', 'jose munoz'],
  ])('%s → %s', (texto, esperado) => {
    expect(normalizar(texto)).toBe(esperado);
  });
});

describe('U-04 · interpretarBusqueda', () => {
  it.each([
    ['987', { por: 'celular', texto: '987' }],
    ['98', null],
    ['987 654 321', { por: 'celular', texto: '987654321' }],
    [' 9 8 7 ', { por: 'celular', texto: '987' }],
    ['9 8', null],
    ['pepe 2', { por: 'nombre', texto: 'pepe 2' }],
    ['Pé', { por: 'nombre', texto: 'pe' }],
    ['p', null],
    ['  Juan  Pérez ', { por: 'nombre', texto: 'juan perez' }],
    ['', null],
    ['   ', null],
    ['--', null],
  ])('«%s» → %o', (q, esperado) => {
    expect(interpretarBusqueda(q)).toEqual(esperado);
  });
});
