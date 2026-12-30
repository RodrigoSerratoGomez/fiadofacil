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

function mensaje(
  anotados: (ReturnType<typeof fiado> | ReturnType<typeof pago>)[],
  nombre = 'Pepe',
) {
  const { cuenta, movimientos } = calcularCuenta(anotados);
  const { saldo, ultimoPago } = cuenta;
  return armarMensajeWhatsApp({ nombre, saldo, ultimoPago, movimientos });
}
const muchos = (n: number) =>
  Array.from({ length: n }, (_, i) => fiado(i + 1, 100, '2026-12-05T15:00:00Z', `pan ${i + 1}`));

describe('U-05 · armarMensajeWhatsApp', () => {
  it('el ejemplo de E2.4 §4, letra por letra', () => {
    const anotados = [
      fiado(1, 5000, '2026-12-29T14:00:00Z', '10 kg de papa'),
      fiado(2, 1000, '2026-12-29T15:00:00Z', '2 kg de azúcar'),
      pago(3, 2000, '2026-12-29T16:00:00Z', 'efectivo'),
      pago(4, 1000, '2026-12-29T17:00:00Z', 'yape'),
    ];
    expect(mensaje(anotados, 'Mariano Melgar')).toBe(
      [
        'Hola Mariano Melgar, tu cuenta es de S/ 30.00',
        '• 29/12 10 kg de papa, valor S/ 50.00, pagaste S/ 30.00',
        '• 29/12 2 kg de azúcar, valor S/ 10.00',
        '• Último pago: S/ 10.00 por Yape el 29/12',
        'Falta por pagar S/ 30.00',
        '¡Gracias!',
      ].join('\n'),
    );
  });

  it('el ejemplo de RN-28: sin los pagados y con las fechas en hora de Perú', () => {
    expect(
      mensaje([
        fiado(1, 1000, '2026-12-01T15:00:00Z', 'leche'),
        pago(2, 1000, '2026-12-02T15:00:00Z', 'efectivo'),
        fiado(3, 5000, '2026-12-16T03:00:00Z', 'arroz y aceite'),
        pago(4, 3000, '2026-12-20T15:00:00Z', 'yape'),
      ]),
    ).toBe(
      [
        'Hola Pepe, tu cuenta es de S/ 20.00',
        '• 15/12 arroz y aceite, valor S/ 50.00, pagaste S/ 30.00',
        '• Último pago: S/ 30.00 por Yape el 20/12',
        'Falta por pagar S/ 20.00',
        '¡Gracias!',
      ].join('\n'),
    );
  });

  it('saluda con el nombre tal como está guardado', () => {
    const datos = { saldo: 0, movimientos: [], ultimoPago: null };
    expect(armarMensajeWhatsApp({ ...datos, nombre: 'Don Pepe Pérez' })).toMatch(
      /^Hola Don Pepe Pérez, tu cuenta es de /,
    );
  });

  it('sin pagos no lleva la línea del último pago', () => {
    expect(mensaje([fiado(1, 123450, '2027-01-05T15:00:00Z', 'víveres')])).toBe(
      'Hola Pepe, tu cuenta es de S/ 1,234.50\n• 05/01 víveres, valor S/ 1,234.50\nFalta por pagar S/ 1,234.50\n¡Gracias!',
    );
  });

  it('10 fiados van completos', () => {
    const lineas = mensaje(muchos(10)).split('\n');
    expect(lineas.filter((l) => l.startsWith('•'))).toHaveLength(10);
    expect(lineas.at(-3)).toBe('• 05/12 pan 10, valor S/ 1.00');
  });

  it('con 13 van los 10 primeros del cuaderno y «y 3 más»', () => {
    const lineas = mensaje(muchos(13)).split('\n');
    expect(lineas.filter((l) => l.startsWith('•'))).toHaveLength(10);
    expect(lineas.slice(-4)).toEqual([
      '• 05/12 pan 10, valor S/ 1.00',
      'y 3 más',
      'Falta por pagar S/ 13.00',
      '¡Gracias!',
    ]);
  });

  it.each<[Medio, string]>([
    ['efectivo', '• Último pago: S/ 1.00 en efectivo el 06/12'],
    ['yape', '• Último pago: S/ 1.00 por Yape el 06/12'],
    ['plin', '• Último pago: S/ 1.00 por Plin el 06/12'],
    ['transferencia', '• Último pago: S/ 1.00 por transferencia el 06/12'],
    ['otro', '• Último pago: S/ 1.00 el 06/12'],
  ])('último pago con %s', (medio, linea) => {
    const anotados = [...muchos(2), pago(3, 100, '2026-12-06T15:00:00Z', medio)];
    expect(mensaje(anotados).split('\n')).toContain(linea);
  });
});
