// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FiadoListado, PaginaFiados } from '../../api';
import { App } from '../../app/App';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';

const fiado = (id: number, datos: Partial<FiadoListado> = {}): FiadoListado => ({
  id,
  cliente: { id: 7, nombre: 'Pepe Pérez', celular: '987654321' },
  descripcion: `Compra ${id}`,
  monto: 2500,
  cubierto: 0,
  falta: 2500,
  estado: 'pendiente',
  fechaCompra: '2026-12-15T19:35:00.000Z',
  registradoEn: '2026-12-15T19:40:00.000Z',
  editado: false,
  anulado: null,
  ...datos,
});
const pagina = (items: FiadoListado[], datos: Partial<PaginaFiados> = {}): PaginaFiados => ({
  items,
  filtroCliente: null,
  pagina: 1,
  porPagina: 10,
  total: items.length,
  ...datos,
});
const PEPE = { id: 7, nombre: 'Pepe Pérez' };

/** Lo que responde el API en la prueba, y lo que se le pidió. */
let responder: (params: URLSearchParams) => PaginaFiados | null | Promise<PaginaFiados | null>;
let pedidos: Record<string, string>[];

const servidor = setupServer(
  http.get('*/api/fiados', async ({ request }) => {
    const params = new URL(request.url).searchParams;
    pedidos.push(Object.fromEntries(params));
    const respuesta = await responder(params);
    return respuesta
      ? HttpResponse.json(respuesta)
      : HttpResponse.json({ error: { codigo: 'P2002', mensaje: 'x' } }, { status: 500 });
  }),
  http.get('*/api/resumen', () => HttpResponse.json({ totalClientes: 25, fiadosSinPagar: 31 })),
);
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  responder = () => pagina([fiado(1)]);
  pedidos = [];
});
afterEach(cleanup);
afterAll(() => servidor.close());

const abrir = (url = '/fiados') => {
  window.history.pushState(null, '', url);
  render(<App />);
};
const urlActual = () => Object.fromEntries(new URLSearchParams(window.location.search));
const titulo = (name: string) => screen.findByRole('heading', { name });
const boton = (name: string) => screen.getByRole('button', { name });
const atras = () =>
  act(async () => {
    const volvio = new Promise((listo) =>
      window.addEventListener('popstate', listo, { once: true }),
    );
    window.history.back();
    await volvio;
  });

describe('A-07 · Mis fiados: filtros, orden, búsqueda y páginas', () => {
  it('A-07: abre en «Por cobrar» y «Más recientes», de 10 en 10', async () => {
    abrir();
    await titulo('Compra 1');
    expect(pedidos).toEqual([
      { estado: 'por-cobrar', orden: 'recientes', pagina: '1', porPagina: '10' },
    ]);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Por cobrar' }).checked).toBe(true);
    expect(await screen.findByText('31 por cobrar')).toBeTruthy();
  });

  it('A-07: cada filtro y cada orden va a la URL y al API, y vuelve a la página 1', async () => {
    responder = (params) =>
      pagina([fiado(1, { descripcion: `${params.get('estado')} ${params.get('orden')}` })], {
        total: 35,
      });
    abrir('/fiados?cliente=7&pagina=2');
    await titulo('por-cobrar recientes');
    const orden = screen.getByRole('combobox', { name: 'Ordenar por' });
    expect(
      within(orden)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Más recientes', 'Más antiguos', 'Mayor por cobrar']);
    await userEvent.selectOptions(orden, 'Más antiguos');
    await titulo('por-cobrar antiguos');
    await userEvent.selectOptions(orden, 'Mayor por cobrar');
    await titulo('por-cobrar mayor-falta');
    await userEvent.click(screen.getByRole('radio', { name: 'Pagados' }));
    await titulo('pagados mayor-falta');
    await userEvent.click(screen.getByRole('radio', { name: 'Anulados' }));
    await titulo('anulados mayor-falta');
    expect(urlActual()).toEqual({
      estado: 'anulados',
      orden: 'mayor-falta',
      pagina: '1',
      cliente: '7',
    });
    expect(pedidos.at(-1)).toMatchObject({ estado: 'anulados', cliente: '7', pagina: '1' });
    await atras();
    await titulo('pagados mayor-falta');
  });

  it('A-07: la búsqueda desde 2 letras o 3 números; más corta no filtra', async () => {
    abrir();
    await titulo('Compra 1');
    const buscador = screen.getByRole('searchbox', { name: 'Buscar fiados' });
    await userEvent.type(buscador, 'pe');
    await waitFor(() => expect(pedidos.at(-1)?.q).toBe('pe'));
    expect(urlActual().q).toBe('pe');
    await userEvent.clear(buscador);
    await userEvent.type(buscador, '987');
    await waitFor(() => expect(pedidos.at(-1)?.q).toBe('987'));
    // Ninguna de las cortas («p», «9», «98») llegó al API
    expect(new Set(pedidos.map(({ q }) => q))).toEqual(new Set([undefined, 'pe', '987']));
  });

  it('A-07: páginas, y una que no existe lleva a la última sin atrapar a «Atrás»', async () => {
    responder = (params) => {
      const n = Number(params.get('pagina'));
      return pagina(n > 4 ? [] : [fiado(n)], { pagina: n, total: 31 });
    };
    window.history.pushState(null, '', '/no-existe');
    abrir('/fiados?pagina=99');
    await titulo('Compra 4');
    expect(urlActual().pagina).toBe('4');
    expect(screen.getByText('Página 4 de 4')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull();
    await userEvent.click(boton('Anterior'));
    await titulo('Compra 3');
    await atras();
    await atras();
    expect(window.location.pathname).toBe('/no-existe');
  });

  it('al cambiar de filtro se ve «Actualizando…» con la lista anterior', async () => {
    const { respuesta, soltar } = retener();
    responder = async (params) => {
      if (params.get('estado') === 'por-cobrar') return pagina([fiado(1)]);
      await respuesta;
      return pagina([fiado(2, { estado: 'pagado' })]);
    };
    abrir();
    await titulo('Compra 1');
    await userEvent.click(screen.getByRole('radio', { name: 'Pagados' }));
    await screen.findByText('Actualizando…');
    expect(screen.getByText('Compra 1')).toBeTruthy();
    expect(screen.queryByText('Cargando…')).toBeNull();
    soltar();
    await titulo('Compra 2');
    expect(screen.queryByText('Actualizando…')).toBeNull();
  });
});

describe('Mis fiados · tarjeta completa', () => {
  it('cada estado con lo suyo, y «Registrar pago» solo si está por cobrar', async () => {
    responder = () =>
      pagina([
        fiado(1, { editado: true }),
        fiado(2, { estado: 'parcial', cubierto: 500, falta: 2000 }),
        fiado(3, { estado: 'pagado', cubierto: 2500, falta: 0 }),
        fiado(4, {
          estado: 'anulado',
          falta: 0,
          anulado: { en: '2026-12-27T15:00:00.000Z', motivo: 'se repitió' },
        }),
      ]);
    abrir();
    await titulo('Compra 1');
    const quien = 'S/ 25.00Pepe Pérez · 987 654 321';
    const cuando = '15/12/2026 14:35 · anotado 15/12 14:40';
    expect(screen.getAllByRole('article').map((t) => t.textContent)).toEqual([
      `Compra 1${quien}PendienteEditado${cuando}Ver cuentaRegistrar pago`,
      `Compra 2${quien}Parcial · falta S/ 20.00${cuando}Ver cuentaRegistrar pago`,
      `Compra 3${quien}Pagado${cuando}Ver cuenta`,
      `Compra 4${quien}AnuladoAnulado: se repitió${cuando}Ver cuenta`,
    ]);
    const enlaces = (name: string) =>
      screen.getAllByRole('link', { name }).map((e) => e.getAttribute('href'));
    expect(enlaces('Ver cuenta de Pepe Pérez')).toEqual(Array(4).fill('/clientes/7'));
    expect(enlaces('Registrar pago de Pepe Pérez')).toEqual(
      Array(2).fill('/clientes/7?registrar=pago'),
    );
  });
});

describe('A-07 · Mis fiados de un cliente', () => {
  it('A-07: «Cliente: Pepe Pérez», y «Quitar filtro» muestra los de todos', async () => {
    const { respuesta, soltar } = retener();
    responder = async (params) => {
      if (params.has('cliente')) return pagina([fiado(1)], { filtroCliente: PEPE });
      await respuesta;
      return pagina([fiado(2)]);
    };
    abrir('/fiados?cliente=7&estado=pagados');
    await screen.findByText('Cliente: Pepe Pérez');
    await userEvent.click(boton('Quitar filtro'));
    // La etiqueta se va enseguida, sin esperar la respuesta
    await waitFor(() => expect(screen.queryByText('Cliente: Pepe Pérez')).toBeNull());
    expect(document.activeElement).not.toBe(document.body);
    soltar();
    await titulo('Compra 2');
    expect(urlActual()).toEqual({ estado: 'pagados', orden: 'recientes', pagina: '1' });
  });

  it.each([
    ['por-cobrar', 'Pepe Pérez no tiene fiados por cobrar'],
    ['pagados', 'No hay fiados pagados'],
    ['anulados', 'No hay anulados'],
  ])('sin fiados en «%s»: «%s» con «Ver su cuenta»', async (estado, texto) => {
    responder = () => pagina([], { filtroCliente: PEPE });
    abrir(`/fiados?cliente=7&estado=${estado}`);
    await screen.findByText(texto);
    expect(screen.getByRole('link', { name: 'Ver su cuenta' }).getAttribute('href')).toBe(
      '/clientes/7',
    );
  });

  it('A-07: uno que no existe: «No encontramos este cliente», y «Ver todos» quita el filtro', async () => {
    responder = (params) => pagina(params.has('cliente') ? [] : [fiado(2)]);
    abrir('/fiados?cliente=9999');
    await screen.findByText('No encontramos este cliente');
    expect(screen.queryByText(/^Cliente:/)).toBeNull();
    await userEvent.click(boton('Ver todos'));
    await titulo('Compra 2');
    expect(urlActual().cliente).toBeUndefined();
    expect(document.activeElement).not.toBe(document.body);
  });
});

describe('Mis fiados · carga, error y vacíos (N-6)', () => {
  it('«Cargando…», el error sin detalles técnicos y «Reintentar»', async () => {
    responder = () => null;
    abrir();
    expect(screen.getByText('Cargando…')).toBeTruthy();
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe(
      'No pudimos cargar tus fiadosRevisa tu conexión e inténtalo de nuevo.',
    );
    responder = () => pagina([fiado(1)]);
    await userEvent.click(boton('Reintentar'));
    expect(document.activeElement).not.toBe(document.body);
    await titulo('Compra 1');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['', 'No hay fiados por cobrar'],
    ['?estado=pagados', 'No hay fiados pagados'],
    ['?estado=anulados', 'No hay anulados'],
    ['?q=zarate', 'No hay fiados que coincidan con «zarate»'],
  ])('«/fiados%s» sin nada: «%s»', async (query, texto) => {
    responder = () => pagina([]);
    abrir(`/fiados${query}`);
    expect(await screen.findByText(texto)).toBeTruthy();
  });

  it('N-7: en PC se llega a «Nuevo fiado» antes que a los filtros y en el celular, después', async () => {
    abrir();
    await screen.findByRole('searchbox');
    const [enPc, enCelular, ...otros] = screen.getAllByRole('button', { name: 'Nuevo fiado' });
    expect(otros).toEqual([]);
    // jsdom no aplica el CSS: el orden del foco es el del DOM, y la clase dice en qué ancho se ve
    expect(enPc?.className).toContain('max-lg:hidden');
    expect(enCelular?.className).toMatch(/(^| )lg:hidden/);
    const filtros = screen.getByRole('searchbox');
    expect(enPc?.compareDocumentPosition(filtros)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(enCelular?.compareDocumentPosition(filtros)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });
});
