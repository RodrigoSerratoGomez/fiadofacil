import { normalizar } from '@fiadofacil/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from './app';
import { limpiarBase, URL_PRUEBAS } from './pruebas/base';
import { anulado, dia, fiado, guardarEn, pago } from './pruebas/datos';
import { crearBase, crearPrisma } from './repos/base';

const base = crearBase(URL_PRUEBAS);
const db = crearPrisma(base);
const api = request(crearApp({ base, web: '.', simularFalloPagos: '0' }));

beforeEach(() => limpiarBase(base));
afterEach(() => limpiarBase(base));
afterAll(() => base.end());

const E07 = { error: { codigo: 'NO_EXISTE', mensaje: 'No encontramos este cliente' } };
const E08 = { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados' };
const repetido = (clienteId: number) => ({
  error: { codigo: 'CELULAR_REPETIDO', mensaje: 'Ya hay un cliente con ese celular', clienteId },
});
const FECHA_ISO = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

const guardar = guardarEn(db);

interface Pagina {
  items: { id: number; nombre: string }[];
  total: number;
}
async function listar(filtros: Record<string, string | number>) {
  const res = await api.get('/api/clientes').query(filtros).expect(200);
  return res.body as Pagina;
}
const nombres = async (filtros: Record<string, string | number>) =>
  (await listar(filtros)).items.map((c) => c.nombre);

describe('R-04 · alta', () => {
  it('201 con el cliente, sin espacios de más', async () => {
    const res = await api
      .post('/api/clientes')
      .send({ nombre: '  Pepe   Pérez ', celular: '987 654 321' })
      .expect(201);
    expect(res.body).toEqual({
      cliente: { id: 1, nombre: 'Pepe Pérez', celular: '987654321', creadoEn: FECHA_ISO },
    });
    expect(await nombres({ estado: 'todos', q: 'perez' })).toEqual(['Pepe Pérez']);
  });

  it('un dato inválido: 400 con el mensaje de cada campo', async () => {
    const res = await api.post('/api/clientes').send({ nombre: '', celular: '123' }).expect(400);
    expect(res.body).toEqual({
      error: {
        ...E08,
        campos: {
          nombre: 'Escribe el nombre del cliente',
          celular: 'El celular debe tener 9 dígitos y empezar en 9',
        },
      },
    });
  });
});

describe('A-02 · celular repetido', () => {
  it('A-02: al crear, 409 con el clienteId dentro de error', async () => {
    await guardar('Ana Salazar');
    const pepe = await guardar('Pepe Pérez', [], { celular: '987654321' });
    const res = await api
      .post('/api/clientes')
      .send({ nombre: 'Otro Pepe', celular: '987 654 321' })
      .expect(409);
    expect(res.body).toEqual(repetido(pepe));
    expect(await db.cliente.count()).toBe(2);
  });

  it('A-02: al editar, 409 con el clienteId y sin cambiar nada', async () => {
    const pepe = await guardar('Pepe Pérez', [], { celular: '987654321' });
    const ana = await guardar('Ana Salazar', [], { celular: '912345678' });
    const res = await api
      .patch(`/api/clientes/${ana}`)
      .send({ nombre: 'Ana', celular: '987654321' })
      .expect(409);
    expect(res.body).toEqual(repetido(pepe));
    expect(await db.cliente.findUnique({ where: { id: ana } })).toMatchObject({
      nombre: 'Ana Salazar',
      celular: '912345678',
    });
  });

  it('A-02: dos altas a la vez, una 201 y la otra 409 con el clienteId', async () => {
    const alta = (nombre: string) =>
      api.post('/api/clientes').send({ nombre, celular: '987654321' });
    const respuestas = await Promise.all([alta('Pepe Pérez'), alta('José Pérez')]);
    const [creada, rechazada] = respuestas.toSorted((a, b) => a.status - b.status);
    expect([creada?.status, rechazada?.status]).toEqual([201, 409]);
    expect(rechazada?.body).toEqual(repetido(creada?.body.cliente.id));
  });
});

describe('R-05 · edición', () => {
  it('cambia el nombre, y la búsqueda lo encuentra por el nuevo', async () => {
    const id = await guardar('Pepe Pérez', [], { celular: '987654321' });
    const res = await api.patch(`/api/clientes/${id}`).send({ nombre: 'José Núñez' }).expect(200);
    expect(res.body).toEqual({
      cliente: { id, nombre: 'José Núñez', celular: '987654321', creadoEn: FECHA_ISO },
    });
    expect(await nombres({ estado: 'todos', q: 'nunez' })).toEqual(['José Núñez']);
    expect(await nombres({ estado: 'todos', q: 'pepe' })).toEqual([]);
  });

  it.each([
    [{ celular: '912 345 678' }, { nombre: 'Pepe Pérez', celular: '912345678' }],
    [
      { nombre: 'Pepe Pérez', celular: '912345678' },
      { nombre: 'Pepe Pérez', celular: '912345678' },
    ],
    [
      { nombre: 'José Núñez', celular: '987 654 321' },
      { nombre: 'José Núñez', celular: '987654321' },
    ],
  ])('con un dato distinto basta: %j', async (datos, esperado) => {
    const id = await guardar('Pepe Pérez', [], { celular: '987654321' });
    const res = await api.patch(`/api/clientes/${id}`).send(datos).expect(200);
    expect(res.body.cliente).toMatchObject(esperado);
    expect(await db.cliente.findUnique({ where: { id } })).toMatchObject(esperado);
  });

  it.each([
    { nombre: 'Pepe Pérez', celular: '987654321' },
    { nombre: '  Pepe   Pérez ' },
    { celular: '987 654 321' },
  ])('con los valores que ya tiene, 400 como un cambio vacío: %j', async (datos) => {
    const id = await guardar('Pepe Pérez', [], { celular: '987654321' });
    const antes = await db.cliente.findUnique({ where: { id } });
    const res = await api.patch(`/api/clientes/${id}`).send(datos).expect(400);
    expect(res.body).toEqual({ error: { ...E08, campos: {} } });
    expect(await db.cliente.findUnique({ where: { id } })).toEqual(antes);
  });

  it('con {}: 400', async () => {
    const id = await guardar('Pepe Pérez');
    const res = await api.patch(`/api/clientes/${id}`).send({}).expect(400);
    expect(res.body).toEqual({ error: { ...E08, campos: {} } });
  });
});

describe('Un cliente que no existe', () => {
  it.each(['99', '0', '-1', '1.5', 'abc', '2147483648', '99999999999'])(
    'el id %s: 404 al ver y al editar',
    async (id) => {
      expect((await api.get(`/api/clientes/${id}`).expect(404)).body).toEqual(E07);
      const res = await api.patch(`/api/clientes/${id}`).send({ nombre: 'Pepe' }).expect(404);
      expect(res.body).toEqual(E07);
    },
  );
});

describe('R-06 · cuenta', () => {
  it('trae el cliente, la cuenta y todos los movimientos, con la forma del contrato', async () => {
    const id = await guardar(
      'Pepe Pérez',
      [
        fiado(1000, dia(1)),
        fiado(2000, dia(2), {
          cambios: {
            create: [
              {
                campo: 'monto',
                valorAnterior: '2500',
                valorNuevo: '2000',
                motivo: 'Precio mal anotado',
                creadoEn: dia(3),
              },
              {
                campo: 'fecha_compra',
                valorAnterior: dia(1).toISOString(),
                valorNuevo: dia(2).toISOString(),
                creadoEn: dia(4),
              },
              { campo: 'descripcion', valorAnterior: '25', valorNuevo: 'Arroz', creadoEn: dia(5) },
            ],
          },
        }),
        fiado(700, dia(5), anulado(dia(6))),
        pago(1500, dia(7)),
        pago(300, dia(8), anulado(dia(9))),
      ],
      { celular: '987654321', creadoEn: dia(1) },
    );
    await guardar('Ana Salazar', [fiado(9900, dia(1))]);

    const iso = (numero: number) => dia(numero).toISOString();
    const comun = { descripcion: 'Arroz', medio: null, anulado: null, cambios: [] };
    const pagado = { ...comun, descripcion: 'Pago por Yape', medio: 'yape' };
    const nada = { cubierto: 0, falta: 0 };
    const fechas = (numero: number) => ({ fechaCompra: iso(numero), registradoEn: iso(numero) });
    const elPago = { ...pagado, id: 4, tipo: 'pago', monto: 1500, ...fechas(7) };

    const res = await api.get(`/api/clientes/${id}`).expect(200);
    expect(res.body).toEqual({
      cliente: { id, nombre: 'Pepe Pérez', celular: '987654321', creadoEn: iso(1) },
      cuenta: {
        saldo: 1500,
        cuentaActual: { debe: 1500, pagado: 1500, total: 3000 },
        saldadaEl: null,
        ultimoPago: elPago,
      },
      movimientos: [
        {
          ...comun,
          id: 1,
          tipo: 'fiado',
          monto: 1000,
          ...fechas(1),
          estado: 'pagado',
          cubierto: 1000,
          falta: 0,
        },
        {
          ...comun,
          id: 2,
          tipo: 'fiado',
          monto: 2000,
          ...fechas(2),
          estado: 'parcial',
          cubierto: 500,
          falta: 1500,
          cambios: [
            {
              campo: 'monto',
              anterior: 2500,
              nuevo: 2000,
              motivo: 'Precio mal anotado',
              en: iso(3),
            },
            { campo: 'fechaCompra', anterior: iso(1), nuevo: iso(2), motivo: null, en: iso(4) },
            { campo: 'descripcion', anterior: '25', nuevo: 'Arroz', motivo: null, en: iso(5) },
          ],
        },
        {
          ...comun,
          id: 3,
          tipo: 'fiado',
          monto: 700,
          ...fechas(5),
          estado: 'anulado',
          ...nada,
          anulado: { en: iso(6), motivo: 'Mal anotado' },
        },
        { ...elPago, estado: null, ...nada },
        {
          ...pagado,
          id: 5,
          tipo: 'pago',
          monto: 300,
          ...fechas(8),
          estado: null,
          ...nada,
          anulado: { en: iso(9), motivo: 'Mal anotado' },
        },
      ],
    });
  });

  it('saldada: con la fecha del último pago', async () => {
    const id = await guardar('Rosa Mamani', [fiado(1000, dia(1)), pago(1000, dia(9))]);
    const res = await api.get(`/api/clientes/${id}`).expect(200);
    expect(res.body.cuenta).toMatchObject({
      saldo: 0,
      cuentaActual: { debe: 0, pagado: 0, total: 0 },
      saldadaEl: dia(9).toISOString(),
    });
  });

  it('un fiado de hoy con fecha de compra antigua: guarda las dos fechas', async () => {
    const id = await guardar('Pepe', [fiado(1000, dia(1), { registradoEn: dia(20) })]);
    const res = await api.get(`/api/clientes/${id}`).expect(200);
    expect(res.body.movimientos).toMatchObject([
      { fechaCompra: dia(1).toISOString(), registradoEn: dia(20).toISOString() },
    ]);
  });

  it('sin movimientos', async () => {
    const id = await guardar('Patricia Olivares');
    const res = await api.get(`/api/clientes/${id}`).expect(200);
    expect(res.body).toMatchObject({
      cuenta: { saldo: 0, saldadaEl: null, ultimoPago: null },
      movimientos: [],
    });
  });
});

describe('A-07 · listado de clientes: filtros', () => {
  beforeEach(async () => {
    await guardar('Con Deuda', [fiado(2000, dia(1)), pago(500, dia(4))]);
    await guardar('Al Día', [fiado(1000, dia(2)), pago(1000, dia(3))]);
    await guardar('Sin Movimientos', [], { creadoEn: dia(6) });
    await guardar('Todo Anulado', [fiado(1000, dia(1), anulado(dia(2)))], { creadoEn: dia(5) });
  });

  it('A-07: sin parámetros, con deuda y más recientes, con la forma del contrato', async () => {
    const res = await api.get('/api/clientes').expect(200);
    expect(res.body).toEqual({
      items: [
        {
          id: 1,
          nombre: 'Con Deuda',
          celular: '900000201',
          saldo: 1500,
          ultimoMovimientoEn: dia(4).toISOString(),
          saldadaEl: null,
          sinPagarDesde: dia(4).toISOString(),
          sinMovimientos: false,
        },
      ],
      pagina: 1,
      porPagina: 10,
      total: 1,
      totalSinFiltro: 4,
    });
  });

  it('A-07: «Al día» no trae a los que no tienen movimientos vigentes', async () => {
    const { items, total } = await listar({ estado: 'al-dia' });
    expect(total).toBe(1);
    expect(items).toMatchObject([
      { nombre: 'Al Día', saldo: 0, saldadaEl: dia(3).toISOString(), sinPagarDesde: null },
    ]);
  });

  it('A-07: «Todos» trae a todos; sin movimientos, por su fecha de alta', async () => {
    const { items } = await listar({ estado: 'todos' });
    expect(items).toMatchObject([
      { nombre: 'Sin Movimientos', sinMovimientos: true, ultimoMovimientoEn: dia(6).toISOString() },
      { nombre: 'Todo Anulado', sinMovimientos: true, saldo: 0, saldadaEl: null },
      { nombre: 'Con Deuda', sinMovimientos: false },
      { nombre: 'Al Día', sinMovimientos: false },
    ]);
  });

  it('A-07: la búsqueda se suma al filtro', async () => {
    expect(await nombres({ estado: 'todos', q: 'movimientos' })).toEqual(['Sin Movimientos']);
    expect(await nombres({ estado: 'con-deuda', q: 'movimientos' })).toEqual([]);
    expect(await nombres({ estado: 'al-dia', q: 'movimientos' })).toEqual([]);
  });

  it.each([
    { estado: 'x' },
    { orden: 'nombre; DROP TABLE cliente' },
    { pagina: '0' },
    { porPagina: '0' },
    { porPagina: '51' },
  ])('A-07: un parámetro inválido, 400: %o', async (filtros) => {
    const res = await api.get('/api/clientes').query(filtros).expect(400);
    const [campo = ''] = Object.keys(filtros);
    expect(res.body).toEqual({ error: { ...E08, campos: { [campo]: E08.mensaje } } });
  });
});

describe('A-07 · listado de clientes: órdenes y páginas', () => {
  // 25 clientes; con deuda hay empates de a 6, que cruzan de una página a otra
  const DEUDORES = 18;
  const letras = 'QWERTYUIOPASDFGHJKLÑZXCVB';
  const clientes = Array.from({ length: 25 }, (_, i) => ({
    nombre: `${letras[i]} Cliente`,
    grupo: i < DEUDORES ? i % 3 : null,
  }));
  beforeEach(async () => {
    for (const { nombre, grupo } of clientes) {
      const lineas =
        grupo === null
          ? [fiado(500, dia(1)), pago(500, dia(20))]
          : [fiado(1000 * (grupo + 1), dia(5 + grupo))];
      await guardar(nombre, lineas);
    }
  });

  const porNombre = (a: { nombre: string }, b: { nombre: string }) =>
    normalizar(a.nombre) < normalizar(b.nombre) ? -1 : 1;
  /** Los grupos en ese orden, y cada uno por nombre. */
  const esperados = (grupos: (number | null)[]) =>
    grupos.flatMap((grupo) =>
      clientes
        .filter((c) => c.grupo === grupo)
        .toSorted((a, b) => porNombre(a, b))
        .map((c) => c.nombre),
    );

  it.each([
    ['recientes', [null, 2, 1, 0]],
    ['saldo', [2, 1, 0, null]],
    ['antiguedad', [0, 1, 2, null]],
  ])('A-07: orden %s, 10 por página y sin repetidos', async (orden, grupos) => {
    const paginas = await Promise.all(
      [1, 2, 3].map((pagina) => listar({ estado: 'todos', orden, pagina })),
    );
    expect(paginas.map((p) => p.items.length)).toEqual([10, 10, 5]);
    expect(paginas.map((p) => p.total)).toEqual([25, 25, 25]);
    const vistos = paginas.flatMap((p) => p.items);
    expect(new Set(vistos.map((c) => c.id)).size).toBe(25);
    expect(vistos.map((c) => c.nombre)).toEqual(esperados(grupos));
  });

  it('A-07: «recientes» usa la fecha de registro, no la de la compra', async () => {
    await limpiarBase(base);
    await guardar('Ayer', [fiado(1000, dia(19))]);
    await guardar('Hoy, Compra Antigua', [fiado(1000, dia(1), { registradoEn: dia(20) })]);
    expect((await listar({})).items).toMatchObject([
      { nombre: 'Hoy, Compra Antigua', ultimoMovimientoEn: dia(20).toISOString() },
      { nombre: 'Ayer', ultimoMovimientoEn: dia(19).toISOString() },
    ]);
  });

  it('A-07: con el mismo nombre, desempata el id', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 3; i++) ids.push(await guardar('Tocayo', [fiado(99999, dia(1))]));
    const { items } = await listar({ orden: 'saldo', porPagina: 3 });
    expect(items.map((c) => c.id)).toEqual(ids);
  });

  it.each([99, Number.MAX_SAFE_INTEGER])(
    'A-07: la página %i no existe: vacía, con su total',
    async (pagina) => {
      expect(await listar({ pagina })).toEqual({
        items: [],
        pagina,
        porPagina: 10,
        total: DEUDORES,
        totalSinFiltro: 25,
      });
    },
  );
});

describe('A-07 · listado de clientes: antigüedad (E1.3)', () => {
  it('A-07: desde lo más reciente entre el último pago y el primer fiado sin pagar', async () => {
    await guardar('Pagó Y Volvió', [fiado(1000, dia(1)), pago(1000, dia(2)), fiado(500, dia(20))]);
    await guardar('Pepe', [fiado(5000, dia(1)), pago(3000, dia(15))]);
    await guardar('Nunca Pagó', [fiado(1000, dia(5)), fiado(1000, dia(25))]);
    const { items } = await listar({ orden: 'antiguedad' });
    expect(items).toMatchObject([
      { nombre: 'Nunca Pagó', sinPagarDesde: dia(5).toISOString() },
      { nombre: 'Pepe', sinPagarDesde: dia(15).toISOString() },
      { nombre: 'Pagó Y Volvió', sinPagarDesde: dia(20).toISOString() },
    ]);
  });
});

describe('A-07 · antigüedad con fechas desordenadas respecto al id', () => {
  it('A-07: manda el orden del cuaderno, no la fecha', async () => {
    // El primer fiado sin pagar es el del día 10, aunque el siguiente tenga una fecha anterior
    await guardar('Fiados', [fiado(1000, dia(10)), fiado(1000, dia(2))]);
    // El último pago anotado es el del día 5, aunque el anterior tenga una fecha posterior
    await guardar('Pagos', [fiado(5000, dia(1)), pago(500, dia(20)), pago(500, dia(5))]);
    const { items } = await listar({ orden: 'antiguedad' });
    expect(items).toMatchObject([
      { nombre: 'Pagos', sinPagarDesde: dia(5).toISOString() },
      { nombre: 'Fiados', sinPagarDesde: dia(10).toISOString() },
    ]);
  });
});

describe('A-07 · listado de clientes: búsqueda (RN-25)', () => {
  beforeEach(async () => {
    await guardar('Juan Pérez', [], { celular: '987654321' });
    await guardar('Salud Medina', [], { celular: '912345678' });
    await guardar('Ana Salazar', [], { celular: '955555321' });
  });

  it.each([
    ['perez', ['Juan Pérez']],
    ['PÉREZ', ['Juan Pérez']],
    ['sal', ['Ana Salazar', 'Salud Medina']],
    ['321', ['Ana Salazar', 'Juan Pérez']],
    ['987 654 321', ['Juan Pérez']],
    ['a%z', []],
    ['a_a', []],
    ["o'; DROP TABLE cliente", []],
    ['a\\', []],
    // Sin letras: no filtra
    ['\\', ['Ana Salazar', 'Juan Pérez', 'Salud Medina']],
    // Muy corta: no filtra
    ['s', ['Ana Salazar', 'Juan Pérez', 'Salud Medina']],
    ['32', ['Ana Salazar', 'Juan Pérez', 'Salud Medina']],
  ])('A-07: buscar «%s»', async (q, esperado) => {
    // Con el mismo saldo, el orden es por nombre
    expect(await nombres({ estado: 'todos', orden: 'saldo', q })).toEqual(esperado);
  });
});
