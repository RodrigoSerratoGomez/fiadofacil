import { setTimeout as esperar } from 'node:timers/promises';
import { formatearSoles } from '@fiadofacil/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from './app';
import { limpiarBase, URL_PRUEBAS } from './pruebas/base';
import { crearBase, crearPrisma } from './repos/base';

const base = crearBase(URL_PRUEBAS);
const db = crearPrisma(base);
const apiCon = (simularFalloPagos: string) =>
  request(crearApp({ base, web: '.', simularFalloPagos }));
const api = apiCon('0');

let pepe: number;
beforeEach(async () => {
  await limpiarBase(base);
  const { id } = await db.cliente.create({
    data: { nombre: 'Pepe Pérez', nombreBusqueda: 'pepe perez', celular: '900000301' },
  });
  pepe = id;
});
afterEach(() => limpiarBase(base));
afterAll(() => base.end());

const E08 = { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados' };
const VACIO = { error: { ...E08, campos: {} } };
const E03 = {
  error: {
    codigo: 'FIADO_CON_PAGOS',
    mensaje: 'Este fiado ya recibió pagos y no se puede modificar',
  },
};
const E04 = {
  error: {
    codigo: 'PAGO_NO_EDITABLE',
    mensaje: 'Un pago no se modifica: anúlalo y anótalo de nuevo',
  },
};
const E05 = { error: { codigo: 'ANULADO', mensaje: 'Este movimiento ya está anulado' } };
const sinCliente = { error: { codigo: 'NO_EXISTE', mensaje: 'No encontramos este cliente' } };
const sinMovimiento = { error: { codigo: 'NO_EXISTE', mensaje: 'No encontramos este movimiento' } };
const mayorQueDeuda = (centimos: number) => ({
  error: {
    codigo: 'PAGO_MAYOR_DEUDA',
    mensaje: `El pago no puede ser mayor que la deuda (${formatearSoles(centimos)})`,
  },
});
const FECHA_ISO = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

// En las peticiones, el monto va en soles
const FIADO = {
  tipo: 'fiado',
  monto: 10,
  descripcion: 'Arroz',
  fechaCompra: '2026-12-01T10:00:00.000Z',
};
const PAGO = { ...FIADO, tipo: 'pago', descripcion: 'Pago por Yape', medio: 'yape' };

const registrar = (datos: object, por = api) =>
  por.post(`/api/clientes/${pepe}/movimientos`).send(datos);
/** Anota y devuelve el `id`. */
const anotar = async (datos: object): Promise<number> =>
  (await registrar(datos).expect(201)).body.movimiento.id;
const fiado = (monto: number) => anotar({ ...FIADO, monto });
const pago = (monto: number) => anotar({ ...PAGO, monto });
const editar = (id: number | string, datos: object) =>
  api.patch(`/api/movimientos/${id}`).send(datos);
const anular = (id: number | string, datos: object = { motivo: 'Mal anotado' }) =>
  api.post(`/api/movimientos/${id}/anulacion`).send(datos);

/** La cuenta como la da R-06. */
const verCuenta = async () => (await api.get(`/api/clientes/${pepe}`).expect(200)).body;
const enCuenta = async (id: number) =>
  (await verCuenta()).movimientos.find((m: { id: number }) => m.id === id);

describe('R-07 · registrar', () => {
  it('un fiado: 201 con el movimiento completo y la cuenta', async () => {
    const res = await registrar({ ...FIADO, monto: 12.5 }).expect(201);
    const movimiento = {
      id: 1,
      tipo: 'fiado',
      monto: 1250,
      descripcion: 'Arroz',
      medio: null,
      fechaCompra: FIADO.fechaCompra,
      registradoEn: FECHA_ISO,
      estado: 'pendiente',
      cubierto: 0,
      falta: 1250,
      anulado: null,
      cambios: [],
    };
    const cuenta = {
      saldo: 1250,
      cuentaActual: { debe: 1250, pagado: 0, total: 1250 },
      saldadaEl: null,
      ultimoPago: null,
    };
    expect(res.body).toEqual({ movimiento, cuenta });
    expect(await verCuenta()).toMatchObject({ cuenta, movimientos: [res.body.movimiento] });
  });

  it('don Pepe: con S/ 30 de S/ 50, dos pagados y uno parcial', async () => {
    for (const monto of [10, 15, 25]) await fiado(monto);
    const res = await registrar({ ...PAGO, monto: 30 }).expect(201);
    expect(res.body).toMatchObject({
      movimiento: { tipo: 'pago', medio: 'yape', monto: 3000, estado: null, cubierto: 0, falta: 0 },
      cuenta: {
        saldo: 2000,
        cuentaActual: { debe: 2000, pagado: 3000, total: 5000 },
        ultimoPago: { id: 4 },
      },
    });
    const { movimientos } = await verCuenta();
    expect(movimientos.map((m: { estado: string | null }) => m.estado)).toEqual([
      'pagado',
      'pagado',
      'parcial',
      null,
    ]);
  });

  it('un pago igual a la deuda la salda, con la fecha de ese pago', async () => {
    await fiado(10);
    const res = await registrar(PAGO).expect(201);
    expect(res.body.cuenta).toMatchObject({ saldo: 0, saldadaEl: PAGO.fechaCompra });
  });

  it('el año 0000: 400; el año 0001 se guarda', async () => {
    const res = await registrar({ ...FIADO, fechaCompra: '0000-01-01T00:00' }).expect(400);
    expect(res.body.error.campos).toEqual({ fechaCompra: 'Elige la fecha de la compra' });
    const id = await anotar({ ...FIADO, fechaCompra: '0001-01-01T00:00Z' });
    expect((await enCuenta(id)).fechaCompra).toBe('0001-01-01T00:00:00.000Z');
  });

  it('un carácter nulo en la descripción: 400 con su mensaje', async () => {
    const res = await registrar({ ...FIADO, descripcion: 'Arroz\0' }).expect(400);
    expect(res.body).toEqual({
      error: { ...E08, campos: { descripcion: 'Escribe una descripción' } },
    });
  });
});

describe('Carácter nulo en la búsqueda', () => {
  it('%00 en q: 400', async () => {
    const res = await api.get('/api/clientes?q=pe%00pe').expect(400);
    expect(res.body).toEqual({ error: { ...E08, campos: { q: E08.mensaje } } });
  });
});

describe('A-01 · N-2: el API rechaza lo que se salta el formulario', () => {
  it.each([FIADO, PAGO])('A-01: monto −5 en un $tipo, 400 con su mensaje', async (datos) => {
    const res = await registrar({ ...datos, monto: -5 }).expect(400);
    expect(res.body).toEqual({
      error: { ...E08, campos: { monto: 'El monto debe ser mayor que 0' } },
    });
    expect(await db.movimiento.count()).toBe(0);
  });
});

describe('A-03 · un pago no pasa la deuda (RN-10)', () => {
  it('A-03: pago mayor que la deuda, 409 con la deuda del momento', async () => {
    await fiado(45.5);
    const res = await registrar({ ...PAGO, monto: 45.51 }).expect(409);
    expect(res.body).toEqual(mayorQueDeuda(4550));
    expect(res.body.error.mensaje).toBe('El pago no puede ser mayor que la deuda (S/ 45.50)');
    expect(await db.movimiento.count()).toBe(1);
  });

  it('A-03: una cuenta sin deuda no acepta un pago', async () => {
    expect((await registrar(PAGO).expect(409)).body).toEqual(mayorQueDeuda(0));
  });

  it('A-03: dos pagos iguales al saldo a la vez, uno 201 y otro 409', async () => {
    await fiado(10);
    // Con el cliente bloqueado desde fuera, los dos llegan antes de que ninguno termine
    const otro = await base.connect();
    let respuestas;
    try {
      await otro.query('BEGIN');
      await otro.query('SELECT id FROM cliente WHERE id = $1 FOR UPDATE', [pepe]);
      const pagos = Promise.all([registrar(PAGO), registrar(PAGO)]);
      await esperar(500);
      expect(await db.movimiento.count()).toBe(1);
      await otro.query('COMMIT');
      respuestas = await pagos;
    } finally {
      otro.release();
    }
    const [aceptado, rechazado] = respuestas.toSorted((a, b) => a.status - b.status);
    expect([aceptado?.status, rechazado?.status]).toEqual([201, 409]);
    expect(rechazado?.body).toEqual(mayorQueDeuda(0));
    const { cuenta, movimientos } = await verCuenta();
    expect(cuenta.saldo).toBe(0);
    expect(movimientos).toHaveLength(2);
  });

  it('A-03: un pago y la edición del fiado a la vez, solo entra uno', async () => {
    const id = await fiado(10);
    const respuestas = await Promise.all([registrar(PAGO), editar(id, { monto: 5 })]);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(1);
    expect((await verCuenta()).cuenta.saldo).toBeGreaterThanOrEqual(0);
  });
});

describe('A-04 · editar un fiado', () => {
  it('A-04: cambia los datos y deja una entrada por cada campo, con los valores tal cual', async () => {
    const id = await fiado(10);
    const { registradoEn } = await enCuenta(id);
    const res = await editar(id, {
      monto: 25,
      descripcion: 'Aceite',
      fechaCompra: '2026-12-02T09:30',
      motivo: ' Precio mal anotado ',
    }).expect(200);
    const comun = { motivo: 'Precio mal anotado', en: FECHA_ISO };
    expect(res.body).toEqual({
      movimiento: {
        id,
        tipo: 'fiado',
        monto: 2500,
        descripcion: 'Aceite',
        medio: null,
        fechaCompra: '2026-12-02T14:30:00.000Z',
        registradoEn,
        estado: 'pendiente',
        cubierto: 0,
        falta: 2500,
        anulado: null,
        cambios: [
          { ...comun, campo: 'monto', anterior: 1000, nuevo: 2500 },
          { ...comun, campo: 'descripcion', anterior: 'Arroz', nuevo: 'Aceite' },
          {
            ...comun,
            campo: 'fechaCompra',
            anterior: '2026-12-01T10:00:00.000Z',
            nuevo: '2026-12-02T14:30:00.000Z',
          },
        ],
      },
    });
    expect(await enCuenta(id)).toEqual(res.body.movimiento);
    expect((await verCuenta()).cuenta.saldo).toBe(2500);
  });

  it('A-04: sin motivo queda null, y otra edición se suma al historial', async () => {
    const id = await fiado(10);
    await editar(id, { monto: 12 }).expect(200);
    const res = await editar(id, { monto: 14 }).expect(200);
    expect(res.body.movimiento.cambios).toMatchObject([
      { anterior: 1000, nuevo: 1200, motivo: null },
      { anterior: 1200, nuevo: 1400, motivo: null },
    ]);
  });

  it('A-04: solo los campos que de verdad cambian dejan entrada', async () => {
    const id = await fiado(10);
    const res = await editar(id, { ...FIADO, descripcion: 'Aceite' }).expect(200);
    expect(res.body.movimiento.cambios).toMatchObject([{ campo: 'descripcion' }]);
  });

  it.each([
    ['vacío', {}],
    ['solo con motivo', { motivo: 'Precio mal anotado' }],
    [
      'con los mismos valores',
      { monto: 10, descripcion: ' Arroz ', fechaCompra: '2026-12-01T05:00' },
    ],
  ])('A-04: un cambio %s, 400 sin entrada en el historial', async (_caso, datos) => {
    const id = await fiado(10);
    expect((await editar(id, datos).expect(400)).body).toEqual(VACIO);
    expect(await db.cambioMovimiento.count()).toBe(0);
  });

  it.each([
    ['parcial', 4],
    ['pagado', 10],
  ])('A-04: un fiado %s no se edita, 409', async (_estado, monto) => {
    const id = await fiado(10);
    await pago(monto);
    const antes = await verCuenta();
    expect((await editar(id, { monto: 20 }).expect(409)).body).toEqual(E03);
    expect(await verCuenta()).toEqual(antes);
  });

  it('A-04: un fiado posterior sin pagos sí se edita', async () => {
    await fiado(10);
    const segundo = await fiado(20);
    await pago(10);
    await editar(segundo, { monto: 30 }).expect(200);
    expect((await verCuenta()).cuenta.saldo).toBe(3000);
  });

  it('A-04: un pago no se edita, 409', async () => {
    await fiado(10);
    const id = await pago(5);
    const antes = await verCuenta();
    expect((await editar(id, { monto: 6 }).expect(409)).body).toEqual(E04);
    expect(await verCuenta()).toEqual(antes);
  });

  it('A-04: un pago ya anulado no se edita, 409 ANULADO', async () => {
    await fiado(10);
    const id = await pago(5);
    await anular(id).expect(200);
    expect((await editar(id, { monto: 6 }).expect(409)).body).toEqual(E05);
  });

  it('A-04: un anulado no se edita, 409', async () => {
    const id = await fiado(10);
    await anular(id).expect(200);
    expect((await editar(id, { monto: 6 }).expect(409)).body).toEqual(E05);
  });
});

describe('A-05 · anular', () => {
  it('A-05: un fiado pendiente queda visible, con su motivo, y deja de contar', async () => {
    const id = await fiado(10);
    const antes = await enCuenta(id);
    const res = await anular(id, { motivo: ' Mal anotado ' }).expect(200);
    expect(res.body).toEqual({
      movimiento: {
        ...antes,
        estado: 'anulado',
        cubierto: 0,
        falta: 0,
        anulado: { en: FECHA_ISO, motivo: 'Mal anotado' },
      },
    });
    const { cuenta, movimientos } = await verCuenta();
    expect(cuenta.saldo).toBe(0);
    expect(movimientos).toEqual([res.body.movimiento]);
  });

  it.each([
    [{}, 'Escribe el motivo de la anulación'],
    [{ motivo: '  ' }, 'Escribe el motivo de la anulación'],
    [{ motivo: 'a'.repeat(121) }, 'El motivo puede tener hasta 120 letras'],
  ])('A-05: sin un motivo válido, 400: %j', async (datos, motivo) => {
    const id = await fiado(10);
    expect((await anular(id, datos).expect(400)).body).toEqual({
      error: { ...E08, campos: { motivo } },
    });
    expect((await enCuenta(id)).anulado).toBeNull();
  });

  it('A-05: dos veces, 409, y queda el primer motivo', async () => {
    const id = await fiado(10);
    await anular(id).expect(200);
    expect((await anular(id, { motivo: 'Otro' }).expect(409)).body).toEqual(E05);
    expect((await enCuenta(id)).anulado.motivo).toBe('Mal anotado');
  });

  it('A-05: un fiado con pagos, 409', async () => {
    const id = await fiado(10);
    await pago(4);
    expect((await anular(id).expect(409)).body).toEqual(E03);
  });

  it('A-05: al anular el pago que la saldó, la cuenta se reabre', async () => {
    const id = await fiado(10);
    const elPago = await pago(10);
    expect((await verCuenta()).cuenta.saldadaEl).not.toBeNull();
    const res = await anular(elPago).expect(200);
    expect(res.body.movimiento).toMatchObject({
      estado: null,
      cubierto: 0,
      falta: 0,
      anulado: { motivo: 'Mal anotado' },
    });
    expect((await verCuenta()).cuenta).toEqual({
      saldo: 1000,
      cuentaActual: { debe: 1000, pagado: 0, total: 1000 },
      saldadaEl: null,
      ultimoPago: null,
    });
    expect((await enCuenta(id)).estado).toBe('pendiente');
  });

  it('A-05: anular un pago que deja la deuda negativa, 409', async () => {
    // Anular un pago sube la deuda: por el API no se llega aquí. Los pagos de más van directo a la base
    await fiado(10);
    const crearPago = (montoCentimos: number) =>
      db.movimiento.create({
        data: {
          clienteId: pepe,
          tipo: 'pago',
          medio: 'yape',
          montoCentimos,
          descripcion: 'Pago por Yape',
          fechaCompra: new Date(PAGO.fechaCompra),
        },
      });
    await crearPago(3000);
    const { id } = await crearPago(500);
    expect((await anular(id).expect(409)).body).toEqual({
      error: { codigo: 'DEUDA_NEGATIVA', mensaje: 'Con este cambio la deuda quedaría negativa' },
    });
    expect((await enCuenta(id)).anulado).toBeNull();
  });
});

describe('A-06 · fallo simulado contra la base (N-3)', () => {
  const conFallo = apiCon('1');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  afterAll(() => log.mockRestore());

  it('A-06: el fiado se guarda y el pago no', async () => {
    await registrar(FIADO, conFallo).expect(201);
    const res = await registrar(PAGO, conFallo).expect(500);
    expect(res.body.error.codigo).toBe('ERROR_INTERNO');
    const { cuenta, movimientos } = await verCuenta();
    expect(cuenta.saldo).toBe(1000);
    expect(movimientos).toHaveLength(1);
  });

  it('A-06: un pago inválido sigue dando 400 con su mensaje', async () => {
    const res = await registrar({ ...PAGO, monto: -5 }, conFallo).expect(400);
    expect(res.body.error.campos).toEqual({ monto: 'El monto debe ser mayor que 0' });
  });
});

describe('Lo que no existe: 404', () => {
  it.each(['99', '0', 'abc', '1.5', '2147483648'])('el id %s', async (id) => {
    const alta = await api.post(`/api/clientes/${id}/movimientos`).send(FIADO).expect(404);
    expect(alta.body).toEqual(sinCliente);
    expect((await editar(id, { monto: 5 }).expect(404)).body).toEqual(sinMovimiento);
    expect((await anular(id).expect(404)).body).toEqual(sinMovimiento);
  });
});
