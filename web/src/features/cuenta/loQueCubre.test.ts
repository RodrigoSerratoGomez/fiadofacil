import { calcularCuenta } from '@fiadofacil/shared';
import { describe, expect, it } from 'vitest';
import type { MovimientoAnotado } from '../../api';
import { loQueCubre } from './loQueCubre';

const mov = (id: number, tipo: 'fiado' | 'pago', soles: number, descripcion: string) =>
  ({
    id,
    tipo,
    monto: soles * 100,
    descripcion,
    medio: tipo === 'pago' ? 'yape' : null,
    fechaCompra: '2026-12-15T19:35:00Z',
    registradoEn: '2026-12-15T19:40:00Z',
    anulado: null,
    cambios: [],
  }) satisfies MovimientoAnotado;
const fiados = [
  mov(1, 'fiado', 10, 'A'),
  mov(2, 'fiado', 10, 'B'),
  mov(3, 'fiado', 10, 'C'),
  mov(4, 'fiado', 10, 'D'),
];

describe('Lo que cubre un pago (T-60)', () => {
  it.each([
    [10, '«A» queda pagado y «B» sigue pendiente'],
    [20, '«A» y «B» quedan pagados y «C» sigue pendiente'],
    [30, '«A» y 2 más quedan pagados y «D» sigue pendiente'],
    [4, '«A» queda parcial, falta S/ 6.00'],
    [25, '«A» y «B» quedan pagados y «C» queda parcial, falta S/ 5.00'],
    [40, '«A» y 3 más quedan pagados'],
  ])('con S/ %d', (soles, texto) => {
    const { movimientos } = calcularCuenta(fiados);
    expect(loQueCubre(movimientos, mov(9, 'pago', soles, 'Pago'))).toBe(
      `Se paga primero lo más antiguo: ${texto}`,
    );
  });

  it('no nombra lo que ya estaba pagado', () => {
    const { movimientos } = calcularCuenta([...fiados, mov(5, 'pago', 15, 'Pago')]);
    expect(loQueCubre(movimientos, mov(9, 'pago', 5, 'Pago'))).toBe(
      'Se paga primero lo más antiguo: «B» queda pagado y «C» sigue pendiente',
    );
  });
});
