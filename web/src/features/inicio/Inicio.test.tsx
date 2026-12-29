// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FiadoListado, PaginaFiados, Resumen } from '../../api';
import { App } from '../../app/App';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';
import { hoyEnLima, useHoyEnLima } from './hoyEnLima';

const RESUMEN: Resumen = {
  totalPorCobrar: 124550,
  clientesQueDeben: 14,
  totalClientes: 25,
  fiadosSinPagar: 31,
  cuentasPorCerrar: 6,
};
const fiado = (id: number, datos: Partial<FiadoListado> = {}): FiadoListado => ({
  id,
  cliente: { id: id + 100, nombre: `Cliente ${id}`, celular: '987654321' },
  descripcion: `Compra ${id}`,
  monto: 600,
  cubierto: 0,
  falta: 600,
  estado: 'pendiente',
  fechaCompra: '2026-12-27T15:00:00.000Z',
  registradoEn: '2026-12-28T15:00:00.000Z',
  editado: false,
  anulado: null,
  ...datos,
});
const pagina = (cuantos: number): PaginaFiados => ({
  items: Array.from({ length: cuantos }, (_, i) => fiado(i + 1)),
  filtroCliente: null,
  pagina: 1,
  porPagina: 6,
  total: cuantos,
});
const FALLO = { error: { codigo: 'ERROR_INTERNO', mensaje: 'P2002 en /api' } };

/** Lo que responde cada ruta en la prueba, y cuántas veces se pidió. */
let resumen: () => Resumen | null | Promise<Resumen | null>;
let fiados: () => PaginaFiados | null | Promise<PaginaFiados | null>;
let pedidos: { resumen: number; fiados: URLSearchParams[] };
const responder = (dato: object | null) =>
  dato ? HttpResponse.json(dato) : HttpResponse.json(FALLO, { status: 500 });

const servidor = setupServer(
  http.get('*/api/resumen', async () => {
    pedidos.resumen += 1;
    return responder(await resumen());
  }),
  http.get('*/api/fiados', async ({ request }) => {
    pedidos.fiados.push(new URL(request.url).searchParams);
    return responder(await fiados());
  }),
);
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  servidor.use(
    http.get('*/api/clientes', () =>
      HttpResponse.json({ items: [], pagina: 1, porPagina: 5, total: 0, totalSinFiltro: 0 }),
    ),
  );
  resumen = () => RESUMEN;
  fiados = () => pagina(6);
  pedidos = { resumen: 0, fiados: [] };
});
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

const abrir = () => {
  window.history.pushState(null, '', '/');
  render(<App />);
};
const contenido = () => within(screen.getByRole('main'));
const enlace = (name: string | RegExp) => contenido().getByRole('link', { name });
const lista = () => contenido().findByRole('list');
const TODO_AL_DIA = 'No hay fiados por cobrar. ¡Todo al día!';
const PRIMER_CLIENTE = 'Empieza registrando a tu primer cliente';
const REVISA = 'Revisa tu conexión e inténtalo de nuevo.';

describe('C-04 · Inicio con datos', () => {
  it('C-04: el resumen, y cada número lleva a su filtro', async () => {
    abrir();
    const porCobrar = await contenido().findByRole('link', { name: /^Por cobrar.*S\/ 1,245\.50$/ });
    expect(porCobrar.getAttribute('href')).toBe('/fiados?estado=por-cobrar');
    expect(enlace(/^Clientes que deben.*14 de 25$/).getAttribute('href')).toBe(
      '/clientes?estado=con-deuda',
    );
    expect(enlace(/^Fiados sin pagar del todo.*31$/).getAttribute('href')).toBe(
      '/fiados?estado=por-cobrar',
    );
    const porCerrar = contenido().getByText('Cuentas por cerrar');
    expect(porCerrar.closest('a')).toBeNull();
    expect(porCerrar.parentElement?.parentElement?.textContent).toBe('Cuentas por cerrar6');
  });

  it('C-04: 5 fiados por cobrar, y el 6.º asoma sin recibir el foco con Tab', async () => {
    abrir();
    await enlaceDeFiado(1);
    expect(Object.fromEntries(pedidos.fiados[0] ?? [])).toEqual({
      estado: 'por-cobrar',
      orden: 'recientes',
      porPagina: '6',
    });
    const tarjetas = within(await lista()).getAllByRole('link');
    expect(tarjetas.map((t) => t.getAttribute('href'))).toEqual(
      [101, 102, 103, 104, 105].map((id) => `/clientes/${id}`),
    );
    const sexto = contenido().getByText('Cliente 6');
    expect(sexto.closest('[aria-hidden="true"]')).not.toBeNull();

    // Una vuelta completa con Tab: pasa por las 5 tarjetas y «Ver más», nunca por el 6.º
    await contenido().findByText('S/ 1,245.50');
    const vistos: (Element | null)[] = [];
    do {
      await userEvent.tab();
      vistos.push(document.activeElement);
    } while (document.activeElement !== document.body && vistos.length < 50);
    expect(vistos.at(-1)).toBe(document.body);
    expect(vistos).toEqual(expect.arrayContaining([...tarjetas, enlace('Ver más')]));
    expect(vistos.some((e) => e !== document.body && e?.contains(sexto))).toBe(false);
  });

  it('C-04: «Ver más» lleva a /fiados', async () => {
    abrir();
    await userEvent.click(await contenido().findByRole('link', { name: 'Ver más' }));
    expect(window.location.pathname).toBe('/fiados');
  });

  it('con 5 no asoma ninguno', async () => {
    fiados = () => pagina(5);
    abrir();
    expect((await lista()).children).toHaveLength(5);
  });

  it('la tarjeta corta: lo que falta, la descripción y el estado con la fecha de la compra', async () => {
    const parcial = { monto: 2500, cubierto: 500, falta: 2000, estado: 'parcial' } as const;
    fiados = () => ({ ...pagina(0), total: 2, items: [fiado(1, parcial), fiado(2)] });
    abrir();
    const [una, otra] = within(await lista()).getAllByRole('link');
    expect(una?.textContent).toBe(
      'Cliente 1 S/ 20.00Compra 127/12 · Parcial: pagado S/ 5.00 de S/ 25.00',
    );
    expect(otra?.textContent).toBe('Cliente 2 S/ 6.00Compra 227/12 · Pendiente');
  });

  it('los accesos, y «Nuevo fiado» abre «¿A quién le fías?»', async () => {
    abrir();
    expect(enlace('Mis clientes').getAttribute('href')).toBe(
      '/clientes?estado=con-deuda&orden=recientes',
    );
    expect(enlace('Mis fiados').getAttribute('href')).toBe('/fiados');
    await userEvent.click(contenido().getByRole('button', { name: 'Nuevo fiado' }));
    expect(screen.getByRole('dialog', { name: '¿A quién le fías?' })).toBeTruthy();
  });
});

const enlaceDeFiado = (id: number) =>
  contenido().findByRole('link', { name: new RegExp(`^Cliente ${id} `) });

describe('C-04 · los dos bloques son independientes', () => {
  it('C-04: si el resumen falla, solo su franja muestra el error, y «Reintentar» pide solo eso', async () => {
    resumen = () => null;
    abrir();
    await enlaceDeFiado(1);
    const alerta = await contenido().findByRole('alert');
    expect(alerta.textContent).toBe(`No pudimos cargar el resumen${REVISA}`);
    expect(contenido().getAllByRole('alert')).toHaveLength(1);

    resumen = () => RESUMEN;
    await userEvent.click(contenido().getByRole('button', { name: 'Reintentar' }));
    // El foco pasa a algo con nombre para el lector de pantalla
    expect(document.activeElement).toBe(contenido().getByRole('heading', { name: 'Inicio' }));
    await contenido().findByText('S/ 1,245.50');
    expect(contenido().queryByRole('alert')).toBeNull();
    expect(pedidos).toMatchObject({ resumen: 2, fiados: { length: 1 } });
  });

  it('C-04: si fallan los fiados, el resumen sigue, y «Reintentar» pide solo eso', async () => {
    fiados = () => null;
    abrir();
    await contenido().findByText('S/ 1,245.50');
    const alerta = await contenido().findByRole('alert');
    expect(alerta.textContent).toBe(`No pudimos cargar tus fiados${REVISA}`);
    expect(contenido().queryByRole('link', { name: 'Ver más' })).toBeNull();

    fiados = () => pagina(1);
    await userEvent.click(contenido().getByRole('button', { name: 'Reintentar' }));
    expect(document.activeElement).not.toBe(document.body);
    await enlaceDeFiado(1);
    expect(pedidos).toMatchObject({ resumen: 1, fiados: { length: 2 } });
  });

  it('C-04: «Cargando…» en cada bloque hasta que llega lo suyo', async () => {
    const [delResumen, deFiados] = [retener(), retener()];
    resumen = () => delResumen.respuesta.then(() => RESUMEN);
    fiados = () => deFiados.respuesta.then(() => pagina(2));
    abrir();
    const cargando = () => contenido().queryAllByText('Cargando…');
    expect(cargando()).toHaveLength(2);
    deFiados.soltar();
    await enlaceDeFiado(1);
    expect(cargando()).toHaveLength(1);
    delResumen.soltar();
    await contenido().findByText('S/ 1,245.50');
    expect(cargando()).toHaveLength(0);
  });
});

describe('C-04 · sin fiados por cobrar', () => {
  beforeEach(() => {
    fiados = () => pagina(0);
  });

  it('C-04: con clientes, «¡Todo al día!»', async () => {
    abrir();
    await contenido().findByText(TODO_AL_DIA);
    expect(contenido().queryByText(PRIMER_CLIENTE)).toBeNull();
    expect(contenido().queryByRole('link', { name: 'Ver más' })).toBeNull();
  });

  it('desde «¡Todo al día!», «Nuevo fiado» también crea al cliente y abre su cuenta', async () => {
    servidor.use(
      http.post('*/api/clientes', () =>
        HttpResponse.json({ cliente: { id: 40, nombre: 'Ana', celular: '987654321' } }),
      ),
      http.get('*/api/clientes/40', () => HttpResponse.json(FALLO, { status: 500 })),
    );
    abrir();
    const vacio = (await contenido().findByText(TODO_AL_DIA)).closest('article');
    if (!vacio) throw new Error('Falta la tarjeta del vacío');
    await userEvent.click(within(vacio).getByRole('button', { name: 'Nuevo fiado' }));
    await userEvent.type(screen.getByRole('searchbox'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Crear cliente «Ana»' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Celular' }), '987654321{Enter}');
    await waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe(
        '/clientes/40?registrar=fiado',
      ),
    );
  });

  it('sin ningún cliente, «Empieza registrando a tu primer cliente», sin pasar por el otro', async () => {
    const espera = retener();
    resumen = () => espera.respuesta.then(() => ({ ...RESUMEN, totalClientes: 0 }));
    abrir();
    await waitFor(() => expect(pedidos.fiados).toHaveLength(1));
    expect(contenido().queryByText(TODO_AL_DIA)).toBeNull();
    espera.soltar();
    await contenido().findByText(PRIMER_CLIENTE);
    expect(contenido().queryByText(TODO_AL_DIA)).toBeNull();
  });

  it('si el resumen falla, «¡Todo al día!», y reintentar no lo borra', async () => {
    resumen = () => null;
    abrir();
    await contenido().findByText(TODO_AL_DIA);
    const espera = retener();
    resumen = () => espera.respuesta.then(() => RESUMEN);
    await userEvent.click(contenido().getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(pedidos.resumen).toBe(2));
    expect(contenido().getByText(TODO_AL_DIA)).toBeTruthy();
    espera.soltar();
    await contenido().findByText('S/ 1,245.50');
  });
});

describe('La línea de contexto (T-05)', () => {
  it('es la fecha de Lima', () => {
    expect(hoyEnLima(new Date('2026-12-29T04:59:59Z'))).toBe('Lunes 28 de diciembre');
    expect(hoyEnLima(new Date('2026-12-29T05:00:00Z'))).toBe('Martes 29 de diciembre');
  });

  it('cambia sola al pasar la medianoche de Lima', () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T04:59:58Z') });
    try {
      const { result } = renderHook(() => useHoyEnLima());
      act(() => vi.advanceTimersByTime(1000));
      expect(result.current).toBe('Lunes 28 de diciembre');
      act(() => vi.advanceTimersByTime(1000));
      expect(result.current).toBe('Martes 29 de diciembre');
    } finally {
      vi.useRealTimers();
    }
  });

  it('va encima del título', () => {
    abrir();
    const titulo = screen.getByRole('heading', { level: 1, name: 'Inicio' });
    const fecha = contenido().getByText(hoyEnLima());
    expect(fecha.compareDocumentPosition(titulo)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
