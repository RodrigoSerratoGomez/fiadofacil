// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ClienteListado, PaginaClientes } from '../../api';
import { App } from '../../app/App';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';

const cliente = (id: number, nombre: string, datos: Partial<ClienteListado> = {}) => ({
  id,
  nombre,
  celular: '987654321',
  saldo: 2000,
  ultimoMovimientoEn: '2026-12-28T15:00:00.000Z',
  saldadaEl: null,
  sinPagarDesde: null,
  sinMovimientos: false,
  ...datos,
});
const pagina = (items: ClienteListado[], total = items.length): PaginaClientes => ({
  items,
  pagina: 1,
  porPagina: 5,
  total,
  totalSinFiltro: 25,
});
const RECIENTES = [
  cliente(7, 'Pepe Pérez'),
  cliente(8, 'Ana Ríos', { saldo: 0 }),
  cliente(9, 'Luz Vega', { saldo: 0, sinMovimientos: true }),
];

let responder: (q: string) => PaginaClientes | null | Promise<PaginaClientes | null>;
let pedidos: Record<string, string>[];
const servidor = setupServer(
  http.get('*/api/clientes', async ({ request }) => {
    const params = new URL(request.url).searchParams;
    pedidos.push(Object.fromEntries(params));
    const respuesta = await responder(params.get('q') ?? '');
    return respuesta ? HttpResponse.json(respuesta) : new HttpResponse(null, { status: 500 });
  }),
  http.get('*/api/fiados', () =>
    HttpResponse.json({ items: [], filtroCliente: null, pagina: 1, porPagina: 10, total: 0 }),
  ),
  http.get('*/api/resumen', () => HttpResponse.json({ totalClientes: 25, fiadosSinPagar: 0 })),
  http.get('*/api/clientes/:id', () => new HttpResponse(null, { status: 500 })),
);
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  responder = (q) => (q ? pagina([]) : pagina(RECIENTES, 25));
  pedidos = [];
});
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

const abrir = async () => {
  window.history.pushState(null, '', '/fiados');
  render(<App />);
  // Hay dos en el DOM, uno por ancho; en el navegador solo se ve uno
  const [nuevo] = screen.getAllByRole('button', { name: 'Nuevo fiado' });
  if (!nuevo) throw new Error('Falta «Nuevo fiado»');
  await userEvent.click(nuevo);
};
const ventana = () => within(screen.getByRole('dialog', { name: '¿A quién le fías?' }));
const buscador = () => ventana().getByRole('searchbox', { name: 'Buscar cliente' });
const direccion = () => window.location.pathname + window.location.search;

describe('¿A quién le fías?', () => {
  it('antes de escribir, los 5 más recientes de todos, con el foco en el buscador', async () => {
    await abrir();
    expect(document.activeElement).toBe(buscador());
    await ventana().findByText('Clientes recientes');
    expect(pedidos).toEqual([{ estado: 'todos', orden: 'recientes', porPagina: '5' }]);
    const opciones = ventana().getAllByRole('link');
    expect(opciones.map((o) => o.textContent)).toEqual([
      'Pepe Pérez 987 654 321 Debe S/ 20.00',
      'Ana Ríos 987 654 321 Al día',
      'Luz Vega 987 654 321 ',
    ]);
    expect(ventana().getByRole('button', { name: 'Crear cliente' })).toBeTruthy();
  });

  it('elegir a uno abre su cuenta en «Fiado»', async () => {
    await abrir();
    await userEvent.click(await ventana().findByRole('link', { name: /^Ana Ríos/ }));
    expect(direccion()).toBe('/clientes/8?registrar=fiado');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dice cuántos coinciden, aunque no quepan todos', async () => {
    responder = (q) => (q === 'ro' ? pagina(RECIENTES, 12) : pagina(RECIENTES.slice(0, 1)));
    await abrir();
    await userEvent.type(buscador(), 'ro');
    await ventana().findByText('12 clientes con «ro»');
    await userEvent.type(buscador(), 's');
    await ventana().findByText('1 cliente con «ros»');
  });

  it('sin resultados, solo «Crear cliente», que abre el alta con el nombre', async () => {
    await abrir();
    await userEvent.type(buscador(), ' Rosa Díaz ');
    await waitFor(() => expect(ventana().queryAllByRole('link')).toHaveLength(0));
    await userEvent.click(ventana().getByRole('button', { name: 'Crear cliente «Rosa Díaz»' }));
    const alta = within(screen.getByRole('dialog', { name: 'Nuevo cliente' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(alta.getByRole<HTMLInputElement>('textbox', { name: 'Nombre' }).value).toBe('Rosa Díaz');
    expect(alta.getByRole<HTMLInputElement>('textbox', { name: 'Celular' }).value).toBe('');
  });

  it('si son dígitos, van al celular, y al guardar se abre su cuenta en «Fiado»', async () => {
    let cuerpo: unknown;
    servidor.use(
      http.post('*/api/clientes', async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json({ cliente: { id: 40 } }, { status: 201 });
      }),
    );
    await abrir();
    await userEvent.type(buscador(), '987 111 222');
    await userEvent.click(ventana().getByRole('button', { name: 'Crear cliente «987 111 222»' }));
    const nombre = screen.getByRole<HTMLInputElement>('textbox', { name: 'Nombre' });
    expect(nombre.value).toBe('');
    await userEvent.type(nombre, 'Rosa{Enter}');
    await waitFor(() => expect(direccion()).toBe('/clientes/40?registrar=fiado'));
    expect(cuerpo).toEqual({ nombre: 'Rosa', celular: '987 111 222' });
  });

  it('si falla: el error con «Reintentar», y «Crear cliente» sigue ahí', async () => {
    const { respuesta, soltar } = retener();
    responder = () => respuesta.then(() => null);
    await abrir();
    expect(ventana().getByText('Cargando…')).toBeTruthy();
    soltar();
    const alerta = await ventana().findByRole('alert');
    expect(alerta.textContent).toBe(
      'No pudimos cargar tus clientesRevisa tu conexión e inténtalo de nuevo.',
    );
    expect(ventana().getByRole('button', { name: 'Crear cliente' })).toBeTruthy();
    responder = () => pagina(RECIENTES);
    await userEvent.click(ventana().getByRole('button', { name: 'Reintentar' }));
    expect(document.activeElement).toBe(buscador());
    await ventana().findByText('Clientes recientes');
  });
});
