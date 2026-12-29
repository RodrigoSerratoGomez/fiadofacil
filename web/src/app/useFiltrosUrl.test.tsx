// @vitest-environment jsdom
import { filtrosClientes, filtrosFiados } from '@fiadofacil/shared';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { BrowserRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { useFiltrosUrl } from './useFiltrosUrl';

afterEach(cleanup);

const envoltura = ({ children }: { children: ReactNode }) => (
  <BrowserRouter>{children}</BrowserRouter>
);

const abrirClientes = (url: string) => {
  window.history.pushState(null, '', url);
  return renderHook(() => ({ ...useFiltrosUrl(filtrosClientes), url: useLocation().search }), {
    wrapper: envoltura,
  }).result;
};
const abrirFiados = (url: string) => {
  window.history.pushState(null, '', url);
  return renderHook(() => ({ ...useFiltrosUrl(filtrosFiados), url: useLocation().search }), {
    wrapper: envoltura,
  }).result;
};
const atras = () =>
  act(async () => {
    const volvio = new Promise((listo) =>
      window.addEventListener('popstate', listo, { once: true }),
    );
    window.history.back();
    await volvio;
  });

describe('useFiltrosUrl · leer', () => {
  it('sin parámetros: los valores por defecto, sin tocar la URL', () => {
    const hook = abrirClientes('/clientes');
    expect(hook.current.filtros).toEqual({
      q: '',
      estado: 'con-deuda',
      orden: 'recientes',
      pagina: 1,
      porPagina: 10,
    });
    expect(hook.current.url).toBe('');
  });

  it('el enlace de N-4 abre esa vista', () => {
    const hook = abrirClientes('/clientes?estado=todos&orden=saldo&pagina=2');
    expect(hook.current.filtros).toMatchObject({ estado: 'todos', orden: 'saldo', pagina: 2 });
  });

  it('un parámetro inválido vuelve a su valor por defecto y los demás quedan', () => {
    const hook = abrirClientes('/clientes?estado=x&orden=saldo&pagina=2&porPagina=500');
    expect(hook.current.filtros).toMatchObject({
      estado: 'con-deuda',
      orden: 'saldo',
      pagina: 2,
      porPagina: 10,
    });
    expect(abrirClientes('/clientes?orden=saldo&pagina=0').current.filtros).toMatchObject({
      orden: 'saldo',
      pagina: 1,
    });
  });
});

describe('useFiltrosUrl · cambiar', () => {
  it.each([{ estado: 'todos' }, { orden: 'antiguedad' }, { q: 'sal' }] as const)(
    '%o vuelve a la página 1',
    (cambio) => {
      const hook = abrirClientes('/clientes?estado=con-deuda&orden=saldo&pagina=2');
      act(() => hook.current.cambiar(cambio));
      expect(hook.current.filtros).toMatchObject({ orden: 'saldo', ...cambio, pagina: 1 });
    },
  );

  it('cambiar de página conserva lo demás', () => {
    const hook = abrirClientes('/clientes?estado=todos&orden=saldo&q=sal');
    act(() => hook.current.cambiar({ pagina: 3 }));
    expect(Object.fromEntries(new URLSearchParams(hook.current.url))).toEqual({
      estado: 'todos',
      orden: 'saldo',
      q: 'sal',
      pagina: '3',
    });
  });

  it('en Mis fiados, quitar el cliente limpia la URL y vuelve a la página 1', () => {
    const hook = abrirFiados('/fiados?estado=pagados&cliente=12&pagina=2');
    expect(hook.current.filtros).toMatchObject({ estado: 'pagados', cliente: 12, pagina: 2 });
    act(() => hook.current.cambiar({ cliente: undefined }));
    expect(hook.current.filtros.cliente).toBeUndefined();
    expect(hook.current.url).toBe('?estado=pagados&pagina=1&orden=recientes');
  });
});

describe('useFiltrosUrl · «Atrás»', () => {
  it('vuelve a la vista anterior al filtro', async () => {
    const hook = abrirClientes('/clientes?estado=con-deuda&orden=saldo&pagina=2');
    act(() => hook.current.cambiar({ estado: 'todos' }));
    await atras();
    expect(hook.current.url).toBe('?estado=con-deuda&orden=saldo&pagina=2');
  });

  it('deja la búsqueda entera, no letra por letra', async () => {
    const hook = abrirClientes('/clientes?pagina=2');
    for (const q of ['s', 'sa', 'sal']) act(() => hook.current.cambiar({ q }));
    expect(hook.current.filtros).toMatchObject({ q: 'sal', pagina: 1 });
    await atras();
    expect(hook.current.filtros).toMatchObject({ q: '', pagina: 2 });
  });
});

// La URL se actualiza en una transición: lo que se hace enseguida todavía ve la vista anterior
describe('useFiltrosUrl · dos cambios antes de que se vuelva a dibujar', () => {
  it('escribir muy rápido sigue siendo una sola vista para «Atrás»', async () => {
    const hook = abrirClientes('/clientes?estado=todos&pagina=2');
    const antes = window.history.length;
    act(() => {
      for (const q of ['s', 'sa', 'sal']) hook.current.cambiar({ q });
    });
    expect(hook.current.filtros).toMatchObject({ q: 'sal', estado: 'todos', pagina: 1 });
    expect(window.history.length).toBe(antes + 1);
    await atras();
    expect(hook.current.filtros).toMatchObject({ q: '', estado: 'todos', pagina: 2 });
  });

  it('escribir justo después de elegir un filtro no lo pierde', async () => {
    const hook = abrirClientes('/clientes?estado=con-deuda');
    act(() => {
      hook.current.cambiar({ estado: 'todos' });
      hook.current.cambiar({ q: 'sal' });
    });
    expect(hook.current.filtros).toMatchObject({ estado: 'todos', q: 'sal' });
    await atras();
    expect(hook.current.filtros).toMatchObject({ estado: 'todos', q: '' });
  });
});

describe('useFiltrosUrl · «Atrás» después de editar una búsqueda', () => {
  it.each([{ pagina: 2 }, { estado: 'todos' }] as const)(
    'vuelve a la vista con %o',
    async (cambio) => {
      const hook = abrirClientes('/clientes');
      act(() => hook.current.cambiar({ q: 'sal' }));
      act(() => hook.current.cambiar(cambio));
      for (const q of ['salu', 'salud']) act(() => hook.current.cambiar({ q }));
      await atras();
      expect(hook.current.filtros).toMatchObject({ q: 'sal', ...cambio });
    },
  );
});

describe('useFiltrosUrl · escribir', () => {
  function Buscador() {
    const { filtros, cambiar } = useFiltrosUrl(filtrosClientes);
    return <input value={filtros.q} onChange={(e) => cambiar({ q: e.target.value })} />;
  }

  it('un campo atado a la URL no pierde letras', async () => {
    window.history.pushState(null, '', '/clientes');
    render(<Buscador />, { wrapper: envoltura });
    await userEvent.type(screen.getByRole('textbox'), 'salud');
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('salud');
    expect(new URLSearchParams(window.location.search).get('q')).toBe('salud');
  });
});
