// @vitest-environment jsdom
import { calcularCuenta } from '@fiadofacil/shared';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pantalla } from '../pruebas/pantalla';
import '../pruebas/ventanas';
import { App } from './App';
import { LimiteDeError } from './LimiteDeError';

const en = '2026-12-15T19:35:00Z';
const nombreDe = (id: unknown) => (id === '8' ? 'Rosa Díaz' : 'Pepe Pérez');
const arroz = {
  id: 1,
  tipo: 'fiado' as const,
  monto: 1000,
  descripcion: 'Arroz',
  medio: null,
  fechaCompra: en,
  registradoEn: en,
  anulado: null,
  cambios: [],
};

const servidor = setupServer(
  http.get('*/api/clientes/:id', ({ params: { id } }) =>
    HttpResponse.json({
      cliente: { id: Number(id), nombre: nombreDe(id), celular: '987654321', creadoEn: en },
      ...calcularCuenta([arroz]),
    }),
  ),
  http.get('*/api/clientes', () =>
    HttpResponse.json({ items: [], pagina: 1, porPagina: 10, total: 0, totalSinFiltro: 0 }),
  ),
  http.get('*/api/resumen', () => HttpResponse.json({ totalClientes: 0, clientesQueDeben: 0 })),
  http.get('*/api/fiados', () =>
    HttpResponse.json({ items: [], filtroCliente: null, pagina: 1, porPagina: 10, total: 0 }),
  ),
);
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => pantalla('celular'));
afterAll(() => servidor.close());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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

const pulsarEnter = async (elemento: HTMLElement) => {
  act(() => elemento.focus());
  await userEvent.keyboard('{Enter}');
};
const enfocado = (titulo: string) =>
  waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: titulo })),
  );
const irAlContenido = () => pulsarEnter(screen.getByRole('link', { name: 'Ir al contenido' }));
/** El de la barra del celular o, dentro de `<main>`, el de PC. */
const botonAtras = (donde: 'banner' | 'main') =>
  within(screen.getByRole(donde)).getByRole('button', { name: 'Atrás' });
const direccion = () => window.location.pathname + window.location.search + window.location.hash;

describe('App · «Ir al contenido»', () => {
  it('enfoca `<main>` y no agrega nada al historial', async () => {
    abrir('/clientes?estado=todos&orden=saldo');
    const antes = [window.history.length, window.history.state, direccion()];
    await irAlContenido();
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect([window.history.length, window.history.state, direccion()]).toEqual(antes);
  });

  it.each(['banner', 'main'] as const)(
    'después, «← Atrás» de la cuenta (%s) vuelve con los mismos filtros',
    async (donde) => {
      const lista = '/clientes?estado=todos&orden=saldo';
      window.history.pushState({ idx: 0 }, '', lista);
      window.history.pushState({ idx: 1 }, '', '/clientes/7');
      render(<App />);
      await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
      await irAlContenido();
      await pulsarEnter(botonAtras(donde));
      await enfocado('Mis clientes');
      expect(direccion()).toBe(lista);
    },
  );
});

describe('App · foco al cambiar de pantalla', () => {
  it('desde el menú, va al título', async () => {
    abrir('/');
    for (const [enlace, titulo] of [
      ['Clientes', 'Mis clientes'],
      ['Fiados', 'Mis fiados'],
      ['Inicio', 'Inicio'],
    ] as const) {
      await pulsarEnter(within(screen.getByRole('navigation')).getByRole('link', { name: enlace }));
      await enfocado(titulo);
    }
  });

  it('desde una dirección que no existe, va al título', async () => {
    abrir('/no-existe');
    await pulsarEnter(screen.getByRole('link', { name: 'Ir al inicio' }));
    await enfocado('Inicio');
  });

  it('si el foco estaba en `<main>`, va al título', async () => {
    window.history.pushState({ idx: 0 }, '', '/clientes');
    window.history.pushState({ idx: 1 }, '', '/clientes/7');
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
    await irAlContenido();
    act(() => window.history.back());
    await enfocado('Mis clientes');
    await irAlContenido();
    act(() => window.history.forward());
    await enfocado('Pepe Pérez');
  });

  it('de una cuenta a otra con «← Atrás», va al título aunque el botón siga ahí', async () => {
    window.history.pushState({ idx: 0 }, '', '/clientes/7');
    window.history.pushState({ idx: 1 }, '', '/clientes/8');
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Rosa Díaz' });
    await pulsarEnter(botonAtras('main'));
    await enfocado('Pepe Pérez');
  });

  it('con `?registrar=`, se queda en Monto', async () => {
    window.history.pushState({ idx: 0 }, '', '/clientes/7?registrar=pago');
    window.history.pushState({ idx: 1 }, '', '/clientes');
    render(<App />);
    await irAlContenido();
    act(() => window.history.back());
    const monto = await screen.findByRole('textbox', { name: /^Monto/ });
    await waitFor(() => expect(document.activeElement).toBe(monto));
  });
});

describe('App · pantallas de error', () => {
  /** E2.3 §5: sin menú ni marca, y en este orden: ícono, título, descripción y botón. */
  const tieneElDiseño = (boton: HTMLElement) => {
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('banner')).toBeNull();
    const main = screen.getByRole('main');
    expect(main.textContent).not.toContain('Fácil');
    const [icono, texto, ultimo, ...otros] = main.children;
    expect(icono?.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(texto?.firstElementChild).toBe(screen.getByRole('heading', { level: 1 }));
    expect(ultimo).toBe(boton);
    expect(otros).toEqual([]);
  };

  it('una dirección que no existe', () => {
    abrir('/no-existe');
    expect(screen.getByRole('alert').textContent).toBe(
      'No encontramos esta páginaRevisa la dirección o vuelve al inicio.',
    );
    const boton = screen.getByRole('link', { name: 'Ir al inicio' });
    expect(boton.getAttribute('href')).toBe('/');
    tieneElDiseño(boton);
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
    tieneElDiseño(screen.getByRole('button', { name: 'Reintentar' }));
  });
});
