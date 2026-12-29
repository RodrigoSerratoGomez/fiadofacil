import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import {
  anulacion,
  cambioCliente,
  cambioFiado,
  ERRORES,
  filtrosClientes,
  filtrosFiados,
  nuevoCliente,
  nuevoMovimiento,
} from '../index';

/** Los mensajes de cada campo, como los arma el API en `campos`. */
function errores(esquema: z.ZodType, dato: unknown): Record<string, string[]> {
  const campos: Record<string, string[]> = {};
  for (const { path, message } of esquema.safeParse(dato).error?.issues ?? [])
    (campos[path.join('.')] ??= []).push(message);
  return campos;
}

const AHORA = new Date('2026-12-28T15:00:00Z');
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

const cliente = { nombre: 'Pepe Pérez', celular: '987654321' };
const fiado = {
  tipo: 'fiado',
  monto: 12.5,
  descripcion: 'arroz y aceite',
  fechaCompra: '2026-12-28T14:00:00Z',
};
const pago = { ...fiado, tipo: 'pago', medio: 'yape' };

const V01 = 'El nombre debe tener entre 2 y 60 letras';
const V02 = 'El celular debe tener 9 dígitos y empezar en 9';
const V03 = 'El monto debe ser mayor que 0';
const V04 = 'El monto no puede pasar de S/ 10,000.00';
const V05 = 'Usa como máximo 2 decimales';
const V06 = 'Escribe una descripción';
const V07 = 'La descripción puede tener hasta 120 letras';
const V08 = 'La fecha no puede ser futura';
const V09 = 'Elige cómo pagó';
const V10 = 'Escribe el motivo de la anulación';
const V11 = 'El motivo puede tener hasta 120 letras';
const V12 = 'Elige la fecha de la compra';
const V13 = 'Escribe el nombre del cliente';
const V14 = 'Escribe el monto solo con números y punto, como 12.50';
const E08 = 'Revisa los datos marcados';

describe('U-03 · clientes', () => {
  it.each(['A', '  A  ', 'a'.repeat(61)])('V-01 · nombre %o', (nombre) => {
    expect(errores(nuevoCliente, { ...cliente, nombre })).toEqual({ nombre: [V01] });
    expect(errores(cambioCliente, { nombre })).toEqual({ nombre: [V01] });
  });

  it.each([null, '', '   '])('V-13 · nombre %o', (nombre) => {
    expect(errores(nuevoCliente, { ...cliente, nombre })).toEqual({ nombre: [V13] });
    expect(errores(cambioCliente, { nombre })).toEqual({ nombre: [V13] });
  });

  it('V-13 · el nombre falta: error en el alta, no en el cambio', () => {
    expect(errores(nuevoCliente, { celular: cliente.celular })).toEqual({ nombre: [V13] });
    expect(errores(cambioCliente, { celular: cliente.celular })).toEqual({});
  });

  it.each([undefined, null, 987654321, '', '887654321', '98765432', '9876543210', '98765432a'])(
    'V-02 · celular %o',
    (celular) => {
      expect(errores(nuevoCliente, { ...cliente, celular })).toEqual({ celular: [V02] });
    },
  );

  it.each(['', '   ', '887 654 321', '987 654 32', '987-654-321'])(
    'V-02 · celular %o, en el alta y en el cambio',
    (celular) => {
      expect(errores(nuevoCliente, { ...cliente, celular })).toEqual({ celular: [V02] });
      expect(errores(cambioCliente, { celular })).toEqual({ celular: [V02] });
    },
  );

  it.each(['987 654 321', ' 987654321 '])('el celular %o sale sin espacios', (celular) => {
    expect(nuevoCliente.parse({ ...cliente, celular })).toEqual(cliente);
    expect(cambioCliente.parse({ celular })).toEqual({ celular: '987654321' });
  });

  it('quita los espacios sobrantes del nombre', () => {
    expect(nuevoCliente.parse({ ...cliente, nombre: '  Pepe   Pérez ' })).toEqual(cliente);
  });

  it('el cambio usa las mismas reglas, campo por campo', () => {
    expect(cambioCliente.parse({ celular: '912345678' })).toEqual({ celular: '912345678' });
    expect(errores(cambioCliente, { nombre: 'A', celular: '1' })).toEqual({
      nombre: [V01],
      celular: [V02],
    });
  });

  it.each([{}, { otro: 1 }])('E-08 · un cambio vacío: %o', (cambio) => {
    expect(errores(cambioCliente, cambio)).toEqual({ '': [E08] });
  });
});

describe('U-03 · movimientos', () => {
  it.each([
    [undefined, V03],
    [null, V03],
    [NaN, V03],
    ['', V03],
    ['   ', V03],
    ['abc', V14],
    ['1e3', V14],
    ['12,50', V14],
    ['1,234.50', V14],
    ['-12,50', V14],
    ['+5', V14],
    ['S/ 5', V14],
    ['1 000', V14],
    [true, V14],
    [0, V03],
    ['0', V03],
    [-5, V03],
    ['-5', V03],
    [-5.555, V03],
    [10000.01, V04],
    ['10000.01', V04],
    [10000.001, V04],
    [1e21, V04],
    [1.005, V05],
    ['1.005', V05],
    [1e-7, V05],
  ])('V-03 a V-05 y V-14 · monto %o → %s', (monto, mensaje) => {
    expect(errores(nuevoMovimiento, { ...fiado, monto })).toEqual({ monto: [mensaje] });
    expect(errores(nuevoMovimiento, { ...pago, monto })).toEqual({ monto: [mensaje] });
  });

  it('V-04 · un monto enorme en el JSON (1e999)', () => {
    const monto: unknown = JSON.parse('1e999');
    expect(errores(nuevoMovimiento, { ...fiado, monto })).toEqual({ monto: [V04] });
    expect(errores(cambioFiado, { monto })).toEqual({ monto: [V04] });
  });

  it.each([
    [12.5, 1250],
    ['12.50', 1250],
    [0.29, 29],
    [0.01, 1],
    [10000, 1_000_000],
  ])('el monto %o sale en céntimos: %i', (monto, centimos) => {
    expect(nuevoMovimiento.parse({ ...fiado, monto }).monto).toBe(centimos);
  });

  it.each([
    [undefined, V06],
    [null, V06],
    ['', V06],
    ['   ', V06],
    ['a'.repeat(121), V07],
  ])('V-06 y V-07 · descripción %o', (descripcion, mensaje) => {
    expect(errores(nuevoMovimiento, { ...fiado, descripcion })).toEqual({ descripcion: [mensaje] });
  });

  it('V-08 · fecha futura, con 1 minuto de tolerancia', () => {
    const con = (ms: number) => ({
      ...fiado,
      fechaCompra: new Date(AHORA.getTime() + ms).toISOString(),
    });
    expect(errores(nuevoMovimiento, con(60_000))).toEqual({});
    expect(errores(nuevoMovimiento, con(60_001))).toEqual({ fechaCompra: [V08] });
  });

  it.each([undefined, null, 5, '', 'ayer', '28/12/2026', '2026-02-30T10:00'])(
    'V-12 · fecha %o',
    (fechaCompra) => {
      expect(errores(nuevoMovimiento, { ...fiado, fechaCompra })).toEqual({ fechaCompra: [V12] });
    },
  );

  it.each(['0000-01-01T00:00', '0000-12-31T18:59', '0001-01-01T00:00+05:00'])(
    'V-12 · el año 0000 no existe: %s',
    (fechaCompra) => {
      expect(errores(nuevoMovimiento, { ...fiado, fechaCompra })).toEqual({ fechaCompra: [V12] });
      expect(errores(nuevoMovimiento, { ...pago, fechaCompra })).toEqual({ fechaCompra: [V12] });
      expect(errores(cambioFiado, { fechaCompra })).toEqual({ fechaCompra: [V12] });
    },
  );

  it('una fecha sin zona es hora de Perú', () => {
    const { fechaCompra } = nuevoMovimiento.parse({ ...fiado, fechaCompra: '2026-12-28T09:30' });
    expect(fechaCompra).toEqual(new Date('2026-12-28T14:30:00Z'));
  });

  it.each([
    '2026-12-28T09:30-05:00',
    '2026-12-28T14:30Z',
    '2026-12-28T09:30:00-05:00',
    '2026-12-28T14:30:00.000Z',
  ])('acepta ISO 8601 con zona, con o sin segundos: %s', (fechaCompra) => {
    expect(nuevoMovimiento.parse({ ...fiado, fechaCompra }).fechaCompra).toEqual(
      new Date('2026-12-28T14:30:00Z'),
    );
  });

  it.each([undefined, null, '', 'tarjeta'])('V-09 · medio %o en un pago', (medio) => {
    expect(errores(nuevoMovimiento, { ...pago, medio })).toEqual({ medio: [V09] });
  });

  it('un fiado no lleva medio', () => {
    expect(nuevoMovimiento.parse({ ...fiado, medio: 'yape' })).not.toHaveProperty('medio');
  });

  it.each([undefined, 'prestamo'])('tipo %o no existe', (tipo) => {
    expect(errores(nuevoMovimiento, { ...fiado, tipo })).toEqual({ tipo: [E08] });
  });

  it('editar un fiado: todo es opcional y con las mismas reglas', () => {
    expect(cambioFiado.parse({ monto: 20, motivo: '  ' })).toEqual({ monto: 2000 });
    expect(errores(cambioFiado, { monto: -5, descripcion: '', motivo: 'a'.repeat(121) })).toEqual({
      monto: [V03],
      descripcion: [V06],
      motivo: [V11],
    });
  });

  it.each([{}, { motivo: 'Precio mal anotado' }, { motivo: '  ' }])(
    'E-08 · un cambio vacío o solo con motivo: %o',
    (cambio) => {
      expect(errores(cambioFiado, cambio)).toEqual({ '': [E08] });
    },
  );

  it.each([{ monto: 20 }, { descripcion: 'Aceite' }, { fechaCompra: '2026-12-28T09:30' }])(
    'basta con cambiar un dato: %o',
    (cambio) => {
      expect(errores(cambioFiado, cambio)).toEqual({});
    },
  );

  it.each([
    [undefined, V10],
    [null, V10],
    ['  ', V10],
    ['a'.repeat(121), V11],
  ])('V-10 y V-11 · motivo de anulación %o', (motivo, mensaje) => {
    expect(errores(anulacion, { motivo })).toEqual({ motivo: [mensaje] });
  });
});

describe('U-03 · filtros', () => {
  it('valores por defecto', () => {
    expect(filtrosClientes.parse({})).toEqual({
      q: '',
      estado: 'con-deuda',
      orden: 'recientes',
      pagina: 1,
      porPagina: 10,
    });
    const url = { estado: 'por-cobrar', orden: 'recientes', pagina: '1', q: '', cliente: '' };
    const esperado = { estado: 'por-cobrar', orden: 'recientes', pagina: 1, porPagina: 10, q: '' };
    expect(filtrosFiados.parse({})).toEqual(esperado);
    expect(filtrosFiados.parse(url)).toEqual(esperado);
  });

  it('lee los números de la URL', () => {
    expect(filtrosFiados.parse({ cliente: '7', pagina: '2', porPagina: '6' })).toMatchObject({
      cliente: 7,
      pagina: 2,
      porPagina: 6,
    });
  });

  it.each([filtrosClientes, filtrosFiados])('porPagina va de 1 a 50', (esquema) => {
    for (const porPagina of ['1', '50']) expect(errores(esquema, { porPagina })).toEqual({});
    for (const porPagina of ['0', '51', '-1'])
      expect(errores(esquema, { porPagina })).toEqual({ porPagina: [E08] });
  });

  it('rechaza lo que no existe', () => {
    expect(errores(filtrosClientes, { estado: 'x', orden: 'x', pagina: '0' })).toEqual({
      estado: [E08],
      orden: [E08],
      pagina: [E08],
    });
    expect(errores(filtrosFiados, { cliente: 'x', porPagina: '1.5' })).toEqual({
      cliente: [E08],
      porPagina: [E08],
    });
  });
});

describe('U-03 · carácter nulo (E2.6 §3)', () => {
  it.each(['\0', 'Pepe\0', '\0'.repeat(130)])(
    '%j se rechaza con el mensaje de su campo',
    (texto) => {
      expect(errores(nuevoCliente, { ...cliente, nombre: texto })).toEqual({ nombre: [V01] });
      expect(errores(cambioCliente, { nombre: texto })).toEqual({ nombre: [V01] });
      for (const movimiento of [fiado, pago])
        expect(errores(nuevoMovimiento, { ...movimiento, descripcion: texto })).toEqual({
          descripcion: [V06],
        });
      expect(errores(cambioFiado, { descripcion: texto })).toEqual({ descripcion: [V06] });
      expect(errores(cambioFiado, { monto: 20, motivo: texto })).toEqual({ motivo: [E08] });
      expect(errores(anulacion, { motivo: texto })).toEqual({ motivo: [V10] });
      for (const filtros of [filtrosClientes, filtrosFiados])
        expect(errores(filtros, { q: texto })).toEqual({ q: [E08] });
    },
  );
});

describe('U-03 · errores del API', () => {
  it('E-02 lleva la deuda con su formato', () => {
    expect(ERRORES.PAGO_MAYOR_DEUDA.mensaje(4550)).toBe(
      'El pago no puede ser mayor que la deuda (S/ 45.50)',
    );
  });
});
