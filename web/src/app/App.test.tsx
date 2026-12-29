// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { LimiteDeError } from './LimiteDeError';

const servidor = setupServer(
  http.get('*/api/clientes', () =>
    HttpResponse.json({ items: [], pagina: 1, porPagina: 10, total: 0, totalSinFiltro: 0 }),
  ),
  http.get('*/api/resumen', () => HttpResponse.json({ totalClientes: 0, clientesQueDeben: 0 })),
  http.get('*/api/fiados', () => HttpResponse.json({ items: [], total: 0 })),
);
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterAll(() => servidor.close());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const abrir = (url: string) => {
  window.history.pushState(null, '', url);
  render(<App />);
};

describe('App · rutas', () => {
  it.each([
    ['/', 'Inicio', 'Inicio'],
    ['/clientes?estado=con-deuda&orden=saldo&pagina=2', 'Mis clientes', 'Clientes'],
    ['/fiados', 'Mis fiados', 'Fiados'],
    ['/clientes/7', 'Cargando…', 'Clientes'],
  ])('%s abre «%s» y marca «%s» en el menú', (url, titulo, seccion) => {
    abrir(url);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(titulo);
    const menu = within(screen.getByRole('navigation'));
    expect(menu.getByRole('link', { current: 'page' }).textContent).toBe(seccion);
  });
});

describe('App · foco', () => {
  it.each([
    ['/', 'Clientes', 'Mis clientes'],
    ['/no-existe', 'Ir al inicio', 'Inicio'],
  ])('de %s con «%s», el foco va al título «%s»', async (url, enlace, titulo) => {
    abrir(url);
    fireEvent.click(screen.getByRole('link', { name: enlace }));
    const h1 = await screen.findByRole('heading', { level: 1, name: titulo });
    await waitFor(() => expect(document.activeElement).toBe(h1));
  });
});

describe('App · pantallas de error', () => {
  it('una dirección que no existe', () => {
    abrir('/no-existe');
    expect(screen.getByRole('alert').textContent).toBe(
      'No encontramos esta páginaRevisa la dirección o vuelve al inicio.',
    );
    expect(screen.getByRole('link', { name: 'Ir al inicio' }).getAttribute('href')).toBe('/');
  });

  it('un fallo inesperado, sin detalles técnicos', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Rota = () => {
      throw new Error('P2002 en /api/clientes');
    };
    render(
      <LimiteDeError>
        <Rota />
      </LimiteDeError>,
    );
    expect(document.body.textContent).toBe(
      'Algo falló de nuestro ladoInténtalo otra vez en un momento.Reintentar',
    );
  });
});
