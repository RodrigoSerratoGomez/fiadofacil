import { describe, expect, it } from 'vitest';
import { armarMensajeWhatsApp, calcularCuenta, type Medio } from './index';

const base = { medio: null, anulado: null };
const fiado = (id: number, monto: number, fechaCompra: string, descripcion: string) => ({
  ...base,
  id,
  tipo: 'fiado' as const,
  monto,
  fechaCompra,
  descripcion,
});
const pago = (id: number, monto: number, fechaCompra: string, medio: Medio) => ({
  ...base,
  id,
  tipo: 'pago' as const,
  monto,
  fechaCompra,
  descripcion: 'Pago',
  medio,
});

function mensaje(anotados: (ReturnType<typeof fiado> | ReturnType<typeof pago>)[]) {
  const { cuenta, movimientos } = calcularCuenta(anotados);
  const { saldo, ultimoPago } = cuenta;
  return armarMensajeWhatsApp({ nombre: 'Pepe', saldo, ultimoPago, movimientos });
}
const muchos = (n: number) =>
  Array.from({ length: n }, (_, i) => fiado(i + 1, 100, '2026-12-05T15:00:00Z', `pan ${i + 1}`));

describe('U-05 · armarMensajeWhatsApp', () => {
  it('el ejemplo de E2.4 §4, con las fechas en hora de Perú', () => {
    expect(
      mensaje([
        fiado(1, 1000, '2026-12-01T15:00:00Z', 'leche'),
        fiado(2, 1500, '2026-12-08T15:00:00Z', 'gas'),
        fiado(3, 2500, '2026-12-16T03:00:00Z', 'arroz y aceite'),
        pago(4, 3000, '2026-12-20T15:00:00Z', 'yape'),
      ]),
    ).toBe(
      [
        'Hola Pepe 👋',
        'Tu cuenta: S/ 20.00',
        '• 15/12 arroz y aceite: faltan S/ 20.00',
        'Último pago: S/ 30.00 por Yape el 20/12',
        '¡Gracias!',
      ].join('\n'),
    );
  });

  it('saluda con el nombre tal como está guardado', () => {
    const datos = { saldo: 0, movimientos: [], ultimoPago: null };
    expect(armarMensajeWhatsApp({ ...datos, nombre: 'Don Pepe Pérez' })).toMatch(
      /^Hola Don Pepe Pérez 👋\n/,
    );
  });

  it('sin pagos no lleva la línea del último pago', () => {
    expect(mensaje([fiado(1, 123450, '2027-01-05T15:00:00Z', 'víveres')])).toBe(
      'Hola Pepe 👋\nTu cuenta: S/ 1,234.50\n• 05/01 víveres: faltan S/ 1,234.50\n¡Gracias!',
    );
  });

  it('10 fiados van completos', () => {
    const lineas = mensaje(muchos(10)).split('\n');
    expect(lineas.filter((l) => l.startsWith('•'))).toHaveLength(10);
    expect(lineas.at(-2)).toBe('• 05/12 pan 10: faltan S/ 1.00');
  });

  it('con 13 van los 10 primeros del cuaderno y «y 3 más»', () => {
    const lineas = mensaje(muchos(13)).split('\n');
    expect(lineas.filter((l) => l.startsWith('•'))).toHaveLength(10);
    expect(lineas.slice(-3)).toEqual(['• 05/12 pan 10: faltan S/ 1.00', 'y 3 más', '¡Gracias!']);
  });

  it.each<[Medio, string]>([
    ['efectivo', 'Último pago: S/ 1.00 en efectivo el 06/12'],
    ['yape', 'Último pago: S/ 1.00 por Yape el 06/12'],
    ['plin', 'Último pago: S/ 1.00 por Plin el 06/12'],
    ['transferencia', 'Último pago: S/ 1.00 por transferencia el 06/12'],
    ['otro', 'Último pago: S/ 1.00 el 06/12'],
  ])('último pago con %s', (medio, linea) => {
    const anotados = [...muchos(2), pago(3, 100, '2026-12-06T15:00:00Z', medio)];
    expect(mensaje(anotados).split('\n')).toContain(linea);
  });
});
