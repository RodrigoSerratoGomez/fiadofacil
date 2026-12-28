import { describe, expect, it } from 'vitest';
import { calcularCuenta, type MovimientoBase } from '../index';

type Mov = MovimientoBase<string>;
const fiado = (id: number, monto: number, dia: number, extra: Partial<Mov> = {}): Mov => ({
  id,
  tipo: 'fiado',
  monto,
  medio: null,
  fechaCompra: `2026-12-${String(dia).padStart(2, '0')}T15:00:00.000Z`,
  anulado: null,
  ...extra,
});
const pago = (id: number, monto: number, dia: number, extra: Partial<Mov> = {}): Mov =>
  fiado(id, monto, dia, { tipo: 'pago', medio: 'yape', ...extra });
const anulado = { en: '2026-12-27T15:00:00.000Z', motivo: 'mal anotado' };

/** Los fiados como «id estado cubierto/falta». */
const fiados = (movimientos: Mov[]) =>
  calcularCuenta(movimientos)
    .movimientos.filter((m) => m.tipo === 'fiado')
    .map((m) => `${m.id} ${m.estado} ${m.cubierto}/${m.falta}`);

const donPepe = [fiado(1, 1000, 1), fiado(2, 1500, 8), fiado(3, 2500, 15), pago(4, 3000, 20)];

describe('U-01 · don Pepe', () => {
  it('un pago de S/ 30 deja dos fiados pagados y uno parcial', () => {
    expect(fiados(donPepe)).toEqual(['1 pagado 1000/0', '2 pagado 1500/0', '3 parcial 500/2000']);
  });

  it('debe S/ 20 · pagado S/ 30 de S/ 50', () => {
    expect(calcularCuenta(donPepe).cuenta).toEqual({
      saldo: 2000,
      cuentaActual: { debe: 2000, pagado: 3000, total: 5000 },
      saldadaEl: null,
      ultimoPago: donPepe[3],
    });
  });

  it('el orden es el id: ni el orden de llegada ni la fecha de la compra cambian el reparto', () => {
    const esperado = fiados(donPepe);
    expect(fiados(donPepe.toReversed())).toEqual(esperado);
    expect(fiados([fiado(1, 1000, 19), ...donPepe.slice(1)])).toEqual(esperado);
  });

  it('volver a calcular reemplaza lo calculado (pago optimista) y no cambia la entrada', () => {
    const antes = donPepe.map((m) => ({ ...m }));
    const { movimientos } = calcularCuenta(donPepe);
    expect(donPepe).toEqual(antes);
    const despues = calcularCuenta([...movimientos, pago(5, 2000, 21)]);
    expect(despues.movimientos[2]).toMatchObject({ estado: 'pagado', cubierto: 2500, falta: 0 });
    expect(despues.cuenta.saldo).toBe(0);
  });
});

describe('U-02 · otros casos', () => {
  it('doña María: el fiado de ayer queda pagado y el de hoy, pendiente', () => {
    const cuenta = [fiado(1, 2000, 27), fiado(2, 500, 28), pago(3, 2000, 28)];
    expect(fiados(cuenta)).toEqual(['1 pagado 2000/0', '2 pendiente 0/500']);
    expect(calcularCuenta(cuenta).cuenta.saldo).toBe(500);
  });

  it('sin movimientos: al día y sin fecha', () => {
    expect(calcularCuenta([]).cuenta).toEqual({
      saldo: 0,
      cuentaActual: { debe: 0, pagado: 0, total: 0 },
      saldadaEl: null,
      ultimoPago: null,
    });
  });

  it('cuenta saldada: con la fecha de la compra del último pago anotado', () => {
    const cuenta = [fiado(1, 1000, 1), pago(2, 400, 20), pago(3, 600, 18)];
    expect(calcularCuenta(cuenta).cuenta).toEqual({
      saldo: 0,
      cuentaActual: { debe: 0, pagado: 0, total: 0 },
      saldadaEl: cuenta[2]?.fechaCompra,
      ultimoPago: cuenta[2],
    });
  });

  it('un fiado después de saldar abre una cuenta nueva', () => {
    const { cuenta } = calcularCuenta([fiado(1, 1000, 1), pago(2, 1000, 2), fiado(3, 700, 3)]);
    expect(cuenta.cuentaActual).toEqual({ debe: 700, pagado: 0, total: 700 });
    expect(cuenta.saldadaEl).toBeNull();
    expect(cuenta.ultimoPago?.id).toBe(2);
  });

  it('saldada por anulación: con la fecha del último pago vigente', () => {
    const cuenta = [fiado(1, 1000, 1), fiado(2, 500, 2, { anulado }), pago(3, 1000, 5)];
    expect(calcularCuenta(cuenta).cuenta).toMatchObject({
      saldo: 0,
      saldadaEl: cuenta[2]?.fechaCompra,
    });
  });

  it('saldo 0 por anulación y sin pagos: al día sin fecha', () => {
    expect(calcularCuenta([fiado(1, 1000, 1, { anulado })]).cuenta).toMatchObject({
      saldo: 0,
      saldadaEl: null,
    });
  });

  it('los anulados no cuentan: el fiado sale del reparto y el pago anulado reabre la cuenta', () => {
    const cuenta = [
      fiado(1, 1000, 1, { anulado }),
      fiado(2, 1500, 2),
      pago(3, 500, 3),
      pago(4, 1000, 4, { anulado }),
    ];
    expect(fiados(cuenta)).toEqual(['1 anulado 0/0', '2 parcial 500/1000']);
    expect(calcularCuenta(cuenta).cuenta).toEqual({
      saldo: 1000,
      cuentaActual: { debe: 1000, pagado: 500, total: 1500 },
      saldadaEl: null,
      ultimoPago: cuenta[2],
    });
  });

  it('fiado editado: vale el monto nuevo', () => {
    const cuenta = [fiado(1, 1000, 1), pago(2, 1000, 2), fiado(3, 2500, 3)];
    expect(calcularCuenta(cuenta).cuenta.saldo).toBe(2500);
    const editada = [...cuenta.slice(0, 2), fiado(3, 2000, 1)];
    expect(calcularCuenta(editada).cuenta.saldo).toBe(2000);
    expect(fiados(editada)).toEqual(['1 pagado 1000/0', '3 pendiente 0/2000']);
  });
});
