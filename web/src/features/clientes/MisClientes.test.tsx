// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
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
  saldo: 4550,
  ultimoMovimientoEn: new Date().toISOString(),
  saldadaEl: null,
  sinPagarDesde: null,
  sinMovimientos: false,
  ...datos,
});
const pagina = (items: ClienteListado[], datos: Partial<PaginaClientes> = {}): PaginaClientes => ({
  items,
  pagina: 1,
  porPagina: 10,
  total: items.length,
  totalSinFiltro: 25,
  ...datos,
});
const responder = (respuesta: (params: URLSearchParams) => PaginaClientes) =>
  http.get('*/api/clientes', ({ request }) =>
    HttpResponse.json(respuesta(new URL(request.url).searchParams)),
  );

const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() =>
  servidor.use(
    http.get('*/api/resumen', () =>
      HttpResponse.json({ totalClientes: 25, clientesQueDeben: 14, totalPorCobrar: 1 }),
    ),
    // «Atrás» puede volver a Mis fiados
    http.get('*/api/fiados', () =>
      HttpResponse.json({ items: [], filtroCliente: null, pagina: 1, porPagina: 10, total: 0 }),
    ),
  ),
);
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

const abrir = (url = '/clientes') => {
  window.history.pushState(null, '', url);
  render(<App />);
};
const buscador = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Buscar cliente' });
const urlActual = () => Object.fromEntries(new URLSearchParams(window.location.search));
const atras = () =>
  act(async () => {
    const volvio = new Promise((listo) =>
      window.addEventListener('popstate', listo, { once: true }),
    );
    window.history.back();
    await volvio;
  });

describe('Mis clientes · búsqueda', () => {
  it('C-01 (N-5): la respuesta vieja de «sal» no pisa la de «salud»', async () => {
    const señales = new Map<string, AbortSignal>();
    const respondidas: string[] = [];
    const sal = retener();
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? '';
        señales.set(q, request.signal);
        if (q === 'sal') await sal.respuesta;
        respondidas.push(q);
        return HttpResponse.json(pagina([cliente(1, `Cliente de «${q}»`)]));
      }),
    );
    abrir();
    await screen.findByText('Cliente de «»');

    await userEvent.type(buscador(), 'sal');
    await waitFor(() => expect(señales.has('sal')).toBe(true));
    await userEvent.type(buscador(), 'ud');

    await screen.findByText('Cliente de «salud»');
    expect(respondidas).not.toContain('sal');
    sal.soltar();
    await waitFor(() => expect(respondidas).toContain('sal'));
    await act(() => delay(100));
    expect(screen.getByText('Cliente de «salud»')).toBeTruthy();
    expect(screen.queryByText('Cliente de «sal»')).toBeNull();
    expect(señales.get('sal')?.aborted).toBe(true);
    expect(señales.get('salud')?.aborted).toBe(false);
  });

  it('corregir en medio del texto no mueve el cursor ni pierde letras', async () => {
    servidor.use(responder(() => pagina([cliente(1, 'Pepe Pérez')])));
    abrir('/clientes?q=slud');
    await userEvent.type(buscador(), 'aa', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    expect(buscador().value).toBe('saalud');
    expect(buscador().selectionStart).toBe(3);
    await waitFor(() => expect(urlActual().q).toBe('saalud'));
  });

  it('«Atrás» también actualiza el campo', async () => {
    servidor.use(responder(() => pagina([cliente(1, 'Pepe Pérez')])));
    abrir('/clientes?q=ana');
    await userEvent.type(buscador(), ' maria');
    await userEvent.click(screen.getByRole('radio', { name: 'Todos' }));
    await waitFor(() => expect(urlActual()).toMatchObject({ estado: 'todos', q: 'ana maria' }));
    await atras();
    await atras();
    await waitFor(() => expect(buscador().value).toBe('ana'));
  });
});

describe('Mis clientes · estados', () => {
  it('C-03 (N-6): «Cargando…», el error con «Reintentar» y el vacío', async () => {
    let pedidos = 0;
    servidor.use(
      http.get('*/api/clientes', async () => {
        pedidos += 1;
        await delay(30);
        return pedidos === 1
          ? HttpResponse.json({ error: { codigo: 'P2002', mensaje: 'x' } }, { status: 500 })
          : HttpResponse.json(pagina([], { totalSinFiltro: 0 }));
      }),
    );
    abrir();
    expect(screen.getByText('Cargando…')).toBeTruthy();

    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe(
      'No pudimos cargar tus clientesRevisa tu conexión e inténtalo de nuevo.',
    );
    expect(pedidos).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(document.activeElement).not.toBe(document.body);

    expect(await screen.findByText('Todavía no tienes clientes')).toBeTruthy();
    expect(pedidos).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('el filtro no da nada: «Nadie te debe ahora», y «Ver todos» los muestra', async () => {
    servidor.use(
      responder((params) =>
        pagina(params.get('estado') === 'todos' ? [cliente(1, 'Pepe Pérez')] : []),
      ),
    );
    abrir();
    await screen.findByText('Nadie te debe ahora');
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(await screen.findByRole('heading', { name: 'Pepe Pérez' })).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Todos' }).checked).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('«Al día» sin nadie no dice «Nadie te debe ahora»', async () => {
    servidor.use(responder(() => pagina([])));
    abrir('/clientes?estado=al-dia');
    expect(await screen.findByText('No hay clientes al día')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver todos' })).toBeTruthy();
  });

  it('la búsqueda no da nada: «Ver todos» busca lo mismo en «Todos»', async () => {
    servidor.use(
      responder((params) =>
        pagina(
          params.get('estado') === 'todos' && params.get('q') === 'ana'
            ? [cliente(8, 'Ana Ríos', { saldo: 0 })]
            : [],
        ),
      ),
    );
    abrir('/clientes?q=ana');
    await screen.findByText('No hay clientes que coincidan con «ana»');
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    await screen.findByRole('heading', { name: 'Ana Ríos' });
    expect(buscador().value).toBe('ana');
  });

  it('la búsqueda no da nada en «Todos»: sin «Ver todos»', async () => {
    servidor.use(responder(() => pagina([])));
    abrir('/clientes?estado=todos&q=zarate');
    await screen.findByText('No hay clientes que coincidan con «zarate»');
    expect(screen.queryByRole('button', { name: 'Ver todos' })).toBeNull();
  });

  it('mientras se actualiza, el vacío sigue hablando de la vista anterior', async () => {
    const { respuesta, soltar } = retener();
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        const q = new URL(request.url).searchParams.get('q');
        if (!q) await respuesta;
        return HttpResponse.json(pagina(q ? [] : [cliente(1, 'Pepe Pérez')]));
      }),
    );
    abrir('/clientes?q=zzz');
    await screen.findByText('No hay clientes que coincidan con «zzz»');
    await userEvent.clear(buscador());
    await screen.findByText('Actualizando…');
    expect(screen.getByText('No hay clientes que coincidan con «zzz»')).toBeTruthy();
    expect(screen.queryByText('Nadie te debe ahora')).toBeNull();
    soltar();
    await screen.findByRole('heading', { name: 'Pepe Pérez' });
  });

  it('«Reintentar» también recupera la línea de contexto', async () => {
    let falla = true;
    const error = () => new HttpResponse(null, { status: 500 });
    servidor.use(
      http.get('*/api/clientes', () =>
        falla ? error() : HttpResponse.json(pagina([cliente(1, 'Pepe Pérez')])),
      ),
      http.get('*/api/resumen', () =>
        falla ? error() : HttpResponse.json({ totalClientes: 1, clientesQueDeben: 1 }),
      ),
    );
    abrir();
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    await act(() => delay(50));
    falla = false;
    await userEvent.click(reintentar);
    expect(await screen.findByText('1 cliente · 1 con deuda')).toBeTruthy();
  });

  it('al cambiar de filtro se ve «Actualizando…» con la lista anterior', async () => {
    const { respuesta, soltar } = retener();
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        const todos = request.url.includes('estado=todos');
        if (todos) await respuesta;
        return HttpResponse.json(pagina([cliente(1, todos ? 'Nueva' : 'Anterior')]));
      }),
    );
    abrir();
    await screen.findByText('Anterior');
    await userEvent.click(screen.getByRole('radio', { name: 'Todos' }));
    expect(await screen.findByText('Actualizando…')).toBeTruthy();
    expect(screen.getByText('Anterior')).toBeTruthy();
    expect(screen.queryByText('Cargando…')).toBeNull();
    soltar();
    await screen.findByText('Nueva');
    expect(screen.queryByText('Actualizando…')).toBeNull();
  });
});

describe('Mis clientes · lista', () => {
  it('cada tarjeta dice cómo va su cuenta', async () => {
    servidor.use(
      responder(() =>
        pagina([
          cliente(7, 'Pepe Pérez'),
          cliente(8, 'Ana Ríos', { saldo: 0, saldadaEl: '2026-12-21T02:00:00Z' }),
          cliente(9, 'Luz Vega', { saldo: 0, sinMovimientos: true }),
        ]),
      ),
    );
    abrir();
    const tarjetas = await screen.findAllByRole('article');
    expect(tarjetas.map((t) => t.textContent)).toEqual([
      'Pepe Pérez987 654 321Debe S/ 45.50Último movimiento hoyVer cuentaVer fiados',
      'Ana Ríos987 654 321Al díaSaldada el 20/12/2026Ver cuentaVer fiados',
      'Luz Vega987 654 321Sin movimientosVer cuentaVer fiados',
    ]);
    const enlace = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(enlace('Ver cuenta de Pepe Pérez')).toBe('/clientes/7');
    expect(enlace('Ver fiados de Pepe Pérez')).toBe('/fiados?cliente=7');
    expect(await screen.findByText('25 clientes · 14 con deuda')).toBeTruthy();
  });

  const porPagina = (params: URLSearchParams) => {
    const n = Number(params.get('pagina'));
    const datos = { pagina: n, total: 25 };
    return pagina(n > 3 ? [] : [cliente(n, `${params.get('orden')} ${n}`)], datos);
  };

  it('el enlace con filtros abre esa vista y «Atrás» vuelve a la anterior (N-4)', async () => {
    servidor.use(responder(porPagina));
    abrir('/clientes?estado=con-deuda&orden=saldo&pagina=2');
    await screen.findByRole('heading', { name: 'saldo 2' });
    expect(screen.getByText('Página 2 de 3')).toBeTruthy();
    const orden = screen.getByRole<HTMLSelectElement>('combobox');
    expect(orden.value).toBe('saldo');

    await userEvent.selectOptions(orden, 'Más recientes');
    await screen.findByRole('heading', { name: 'recientes 1' });
    await atras();
    await screen.findByRole('heading', { name: 'saldo 2' });
    expect(urlActual()).toEqual({ estado: 'con-deuda', orden: 'saldo', pagina: '2' });
  });

  it('una página que no existe lleva a la última, sin atrapar a «Atrás»', async () => {
    servidor.use(responder(porPagina));
    window.history.pushState(null, '', '/fiados');
    abrir('/clientes?pagina=99');
    await screen.findByRole('heading', { name: 'recientes 3' });
    expect(urlActual().pagina).toBe('3');
    expect(screen.queryByText('Nadie te debe ahora')).toBeNull();
    await atras();
    expect(window.location.pathname).toBe('/fiados');
  });

  it('con el API lento, una página que no existe nunca muestra un vacío falso', async () => {
    const { respuesta, soltar } = retener();
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get('pagina') === '3') await respuesta;
        return HttpResponse.json(porPagina(params));
      }),
    );
    abrir('/clientes?pagina=99');
    await waitFor(() => expect(urlActual().pagina).toBe('3'));
    expect(screen.getByText('Cargando…')).toBeTruthy();
    expect(screen.queryByText('Nadie te debe ahora')).toBeNull();
    expect(screen.queryByText(/^Página/)).toBeNull();
    soltar();
    await screen.findByRole('heading', { name: 'recientes 3' });
  });

  it('con el API lento, dos clics en «Siguiente» avanzan dos páginas', async () => {
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        await delay(100);
        return HttpResponse.json(porPagina(new URL(request.url).searchParams));
      }),
    );
    abrir();
    const siguiente = await screen.findByRole('button', { name: 'Siguiente' });
    await userEvent.dblClick(siguiente);
    await screen.findByRole('heading', { name: 'recientes 3' });
    await atras();
    await screen.findByRole('heading', { name: 'recientes 2' });
    expect(urlActual().pagina).toBe('2');
  });

  it('si la página siguiente falla, el foco pasa al resultado (N-7)', async () => {
    servidor.use(
      http.get('*/api/clientes', ({ request }) => {
        const params = new URL(request.url).searchParams;
        return params.get('pagina') === '2'
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(porPagina(params));
      }),
    );
    abrir();
    (await screen.findByRole('button', { name: 'Siguiente' })).focus();
    await userEvent.keyboard('{Enter}');
    const alerta = await screen.findByRole('alert');
    expect(document.activeElement?.contains(alerta)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('en la última página y en la primera, el foco no se pierde (N-7)', async () => {
    servidor.use(responder(porPagina));
    abrir('/clientes?pagina=2');
    (await screen.findByRole('button', { name: 'Siguiente' })).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'recientes 3' });
    expect(document.activeElement?.textContent).toBe('Página 3 de 3');
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await screen.findByRole('heading', { name: 'recientes 2' });
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await screen.findByRole('heading', { name: 'recientes 1' });
    expect(document.activeElement?.textContent).toBe('Página 1 de 3');
  });
});

describe('Mis clientes · nuevo cliente', () => {
  it('abre la ventana con el foco en Nombre', async () => {
    servidor.use(responder(() => pagina([cliente(1, 'Pepe Pérez')])));
    abrir();
    // Hay dos en el DOM, uno por ancho; en el navegador solo se ve uno
    const [nuevo] = screen.getAllByRole('button', { name: 'Nuevo cliente' });
    if (!nuevo) throw new Error('Falta «Nuevo cliente»');
    await userEvent.click(nuevo);
    const ventana = within(screen.getByRole('dialog', { name: 'Nuevo cliente' }));
    expect(document.activeElement).toBe(ventana.getByLabelText('Nombre'));
  });

  it('N-7: en PC se llega a «Nuevo cliente» antes que a los filtros y en el celular, después', async () => {
    servidor.use(responder(() => pagina([cliente(1, 'Pepe Pérez')])));
    abrir();
    await screen.findByRole('heading', { name: 'Pepe Pérez' });
    const [enPc, enCelular, ...otros] = screen.getAllByRole('button', { name: 'Nuevo cliente' });
    expect(otros).toEqual([]);
    // jsdom no aplica el CSS: el orden del foco es el del DOM, y la clase dice en qué ancho se ve
    expect(enPc?.className).toContain('max-lg:hidden');
    expect(enCelular?.className).toMatch(/(^| )lg:hidden/);
    const filtros = screen.getByRole('searchbox');
    expect(enPc?.compareDocumentPosition(filtros)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(enCelular?.compareDocumentPosition(filtros)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it('N-6: mientras carga, tarjetas grises con «Cargando…» a la vista', async () => {
    const espera = retener();
    servidor.use(
      http.get('*/api/clientes', async () => {
        await espera.respuesta;
        return HttpResponse.json(pagina([cliente(1, 'Pepe Pérez')]));
      }),
    );
    abrir();
    const texto = screen.getByText('Cargando…');
    expect(texto.closest('.sr-only')).toBeNull();
    expect(texto.closest('[aria-hidden="true"]')).toBeNull();
    expect(texto.closest('[role="status"]')?.children).toHaveLength(6);
    espera.soltar();
    await screen.findByRole('heading', { name: 'Pepe Pérez' });
    expect(screen.queryByText('Cargando…')).toBeNull();
  });
});
