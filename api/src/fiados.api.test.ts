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
const guardar = guardarEn(db);

beforeEach(() => limpiarBase(base));
afterEach(() => limpiarBase(base));
afterAll(() => base.end());

const E08 = { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados' };

interface Pagina {
  items: { id: number; descripcion: string; cliente: { nombre: string } }[];
  total: number;
  filtroCliente: { id: number; nombre: string } | null;
}
type Filtros = Record<string, string | number>;
async function listar(filtros: Filtros = {}) {
  const res = await api.get('/api/fiados').query(filtros).expect(200);
  return res.body as Pagina;
}
const descripciones = async (filtros: Filtros) =>
  (await listar(filtros)).items.map((f) => f.descripcion);

describe('A-07 · Mis fiados: filtros', () => {
  let pepe: number;
  let ana: number;
  const con = (descripcion: string) => ({ descripcion });
  beforeEach(async () => {
    pepe = await guardar('Pepe Pérez', [
      fiado(1000, dia(1), con('Pagado')),
      fiado(2000, dia(2), {
        ...con('Parcial'),
        cambios: {
          create: [
            { campo: 'monto', valorAnterior: '2500', valorNuevo: '2200' },
            { campo: 'monto', valorAnterior: '2200', valorNuevo: '2000' },
          ],
        },
      }),
      fiado(700, dia(3), { ...con('Anulado'), ...anulado(dia(4)) }),
      pago(1500, dia(5)),
      pago(300, dia(5), anulado(dia(6))),
    ]);
    ana = await guardar('Ana Salazar', [fiado(3000, dia(6), con('Pendiente'))]);
    await guardar('Sin Movimientos');
  });

  it('A-07: sin parámetros, por cobrar y más recientes, con la forma del contrato', async () => {
    const res = await api.get('/api/fiados').expect(200);
    const fechas = (numero: number) => ({
      fechaCompra: dia(numero).toISOString(),
      registradoEn: dia(numero).toISOString(),
    });
    expect(res.body).toEqual({
      items: [
        {
          id: 6,
          cliente: { id: ana, nombre: 'Ana Salazar', celular: '900000202' },
          descripcion: 'Pendiente',
          monto: 3000,
          cubierto: 0,
          falta: 3000,
          estado: 'pendiente',
          ...fechas(6),
          editado: false,
          anulado: null,
        },
        {
          id: 2,
          cliente: { id: pepe, nombre: 'Pepe Pérez', celular: '900000201' },
          descripcion: 'Parcial',
          monto: 2000,
          cubierto: 500,
          falta: 1500,
          estado: 'parcial',
          ...fechas(2),
          editado: true,
          anulado: null,
        },
      ],
      filtroCliente: null,
      pagina: 1,
      porPagina: 10,
      total: 2,
    });
  });

  it('A-07: pagados', async () => {
    expect(await listar({ estado: 'pagados' })).toMatchObject({
      total: 1,
      items: [{ descripcion: 'Pagado', estado: 'pagado', cubierto: 1000, falta: 0 }],
    });
  });

  it('A-07: anulados, con su motivo y sin los pagos', async () => {
    expect(await listar({ estado: 'anulados' })).toMatchObject({
      total: 1,
      items: [
        {
          descripcion: 'Anulado',
          monto: 700,
          estado: 'anulado',
          cubierto: 0,
          falta: 0,
          anulado: { en: dia(4).toISOString(), motivo: 'Mal anotado' },
        },
      ],
    });
  });

  it('A-07: ?cliente= trae solo los suyos y su nombre, y se suma al estado y a la búsqueda', async () => {
    const filtroCliente = { id: pepe, nombre: 'Pepe Pérez' };
    const suyos = await listar({ cliente: pepe });
    expect(suyos).toMatchObject({ total: 1, filtroCliente, items: [{ descripcion: 'Parcial' }] });
    expect(await descripciones({ cliente: pepe, estado: 'pagados' })).toEqual(['Pagado']);
    expect(await listar({ cliente: pepe, q: 'ana' })).toMatchObject({ total: 0, filtroCliente });
  });

  it('A-07: ?cliente= sin fiados en ese estado: vacío, con su nombre', async () => {
    expect(await listar({ cliente: ana, estado: 'pagados' })).toMatchObject({
      items: [],
      total: 0,
      filtroCliente: { id: ana, nombre: 'Ana Salazar' },
    });
  });

  it('A-07: ?cliente= vacío no filtra', async () => {
    expect(await listar({ cliente: '' })).toMatchObject({ total: 2, filtroCliente: null });
  });

  it.each([99, 2147483648, Number.MAX_SAFE_INTEGER])(
    'A-07: ?cliente=%i no existe: vacío y sin nombre',
    async (cliente) => {
      expect(await listar({ cliente })).toMatchObject({ items: [], total: 0, filtroCliente: null });
    },
  );

  it.each([
    { estado: 'todos' },
    { orden: 'monto; DROP TABLE cliente' },
    { cliente: 'x' },
    { pagina: '0' },
    { porPagina: '0' },
    { porPagina: '51' },
    { q: 'pe\0pe' },
  ])('A-07: un parámetro inválido, 400: %j', async (filtros) => {
    const res = await api.get('/api/fiados').query(filtros).expect(400);
    const [campo = ''] = Object.keys(filtros);
    expect(res.body).toEqual({ error: { ...E08, campos: { [campo]: E08.mensaje } } });
  });

  it.each([
    ['perez', ['Parcial']],
    ['SÁL', ['Pendiente']],
    ['202', ['Pendiente']],
    ['900 000 201', ['Parcial']],
    ['a%z', []],
    ['p\\', []],
    // Muy corta: no filtra
    ['p', ['Pendiente', 'Parcial']],
    // La descripción no se busca
    ['parcial', []],
  ])('A-07: buscar «%s»', async (q, esperado) => {
    expect(await descripciones({ q })).toEqual(esperado);
  });
});

describe('A-07 · Mis fiados: órdenes y páginas', () => {
  // 25 clientes con un fiado; hay empates de a 8 o 9, que cruzan de una página a otra.
  // El id, la fecha de la compra y la de registro llevan órdenes distintos
  const letras = 'QWERTYUIOPASDFGHJKLÑZXCVB';
  const datos = Array.from({ length: 25 }, (_, i) => ({
    nombre: `${letras[i]} Cliente`,
    registro: i % 3,
    falta: (i + 1) % 3,
    id: i + 1,
  }));
  beforeEach(async () => {
    for (const { nombre, registro, falta, id } of datos)
      await guardar(nombre, [
        fiado(1000 * (falta + 1), dia(26 - id), { registradoEn: dia(27 + registro) }),
      ]);
  });

  const porNombre = (a: { nombre: string }, b: { nombre: string }) =>
    normalizar(a.nombre) < normalizar(b.nombre) ? -1 : 1;

  it.each([
    ['recientes', datos.toSorted((a, b) => b.registro - a.registro || porNombre(a, b))],
    ['antiguos', datos],
    ['mayor-falta', datos.toSorted((a, b) => b.falta - a.falta || porNombre(a, b))],
  ])('A-07: orden %s, 10 por página y sin repetidos', async (orden, esperados) => {
    const paginas = await Promise.all([1, 2, 3].map((pagina) => listar({ orden, pagina })));
    expect(paginas.map((p) => p.items.length)).toEqual([10, 10, 5]);
    expect(paginas.map((p) => p.total)).toEqual([25, 25, 25]);
    const vistos = paginas.flatMap((p) => p.items);
    expect(new Set(vistos.map((f) => f.id)).size).toBe(25);
    expect(vistos.map((f) => f.cliente.nombre)).toEqual(esperados.map((d) => d.nombre));
  });

  it('A-07: «mayor por cobrar» mira lo que falta, no el monto', async () => {
    await limpiarBase(base);
    await guardar('Monto Mayor', [fiado(9000, dia(1)), pago(8000, dia(2))]);
    await guardar('Falta Más', [fiado(2000, dia(3))]);
    const { items } = await listar({ orden: 'mayor-falta' });
    expect(items.map((f) => f.cliente.nombre)).toEqual(['Falta Más', 'Monto Mayor']);
  });

  it.each(['pagados', 'anulados'])(
    'A-07: «mayor por cobrar» en %s queda por nombre: a ninguno le falta nada',
    async (estado) => {
      await limpiarBase(base);
      // El id, el monto y las fechas dan otros órdenes
      const cerrado = (monto: number, numero: number) =>
        estado === 'pagados'
          ? [fiado(monto, dia(numero)), pago(monto, dia(numero))]
          : [fiado(monto, dia(numero), anulado(dia(numero)))];
      await guardar('Úrsula', cerrado(2000, 3));
      await guardar('Álvaro', cerrado(1000, 1));
      await guardar('Marta', cerrado(3000, 2));
      const { items } = await listar({ estado, orden: 'mayor-falta' });
      expect(items.map((f) => f.cliente.nombre)).toEqual(['Álvaro', 'Marta', 'Úrsula']);
    },
  );

  it.each(['recientes', 'mayor-falta'])(
    'A-07: orden %s, con el mismo nombre y todo igual, desempata el id',
    async (orden) => {
      await limpiarBase(base);
      // Dos tocayos con los id intercalados y al revés. Con pocas filas, PostgreSQL las da por id sin
      // que se lo pidan; con 30, la prueba falla si el id no está en el ORDER BY
      const ids = Array.from({ length: 30 }, (_, i) => 30 - i);
      for (const resto of [0, 1])
        await guardar(
          'Tocayo',
          ids.filter((id) => id % 2 === resto).map((id) => fiado(1000, dia(1), { id })),
        );
      const paginas = await Promise.all([1, 2, 3].map((pagina) => listar({ orden, pagina })));
      expect(paginas.flatMap((p) => p.items.map((f) => f.id))).toEqual(ids.toReversed());
    },
  );

  it('A-07: el Inicio pide 6', async () => {
    expect(await listar({ porPagina: 6 })).toMatchObject({ porPagina: 6, total: 25 });
    expect((await listar({ porPagina: 6 })).items).toHaveLength(6);
  });

  it.each([99, Number.MAX_SAFE_INTEGER])(
    'A-07: la página %i no existe: vacía, con su total',
    async (pagina) => {
      expect(await listar({ pagina })).toMatchObject({ items: [], pagina, total: 25 });
    },
  );
});

describe('A-09 · resumen (RN-27)', () => {
  const resumen = async () => (await api.get('/api/resumen').expect(200)).body;

  it('A-09: los 4 números con datos conocidos', async () => {
    // Debe 1500 y ya abonó: por cerrar. Un fiado pagado, uno parcial y uno pendiente
    await guardar('Abonó', [
      fiado(1000, dia(1)),
      fiado(1500, dia(2)),
      fiado(500, dia(3)),
      pago(1000, dia(4)),
      pago(500, dia(5)),
      pago(500, dia(6), anulado(dia(7))),
    ]);
    // Debe 700, pero su pago es de la cuenta anterior: no está por cerrar
    await guardar('Reabierta', [fiado(1000, dia(1)), pago(1000, dia(2)), fiado(700, dia(3))]);
    // Debe 300 y su único pago está anulado: no está por cerrar
    await guardar('Pago Anulado', [fiado(300, dia(1)), pago(100, dia(2), anulado(dia(3)))]);
    await guardar('Al Día', [fiado(900, dia(1)), pago(900, dia(2))]);
    await guardar('Todo Anulado', [fiado(4000, dia(1), anulado(dia(2)))]);
    await guardar('Sin Movimientos');
    expect(await resumen()).toEqual({
      totalPorCobrar: 1500 + 700 + 300,
      clientesQueDeben: 3,
      totalClientes: 6,
      fiadosSinPagar: 4,
      cuentasPorCerrar: 1,
    });
  });

  it('A-09: sin clientes, todo en 0', async () => {
    expect(await resumen()).toEqual({
      totalPorCobrar: 0,
      clientesQueDeben: 0,
      totalClientes: 0,
      fiadosSinPagar: 0,
      cuentasPorCerrar: 0,
    });
  });
});
