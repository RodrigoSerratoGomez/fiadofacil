// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useState } from 'react';
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';
import { VentanaCliente } from './VentanaCliente';

const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

const pepe = { id: 7, nombre: 'Pepe Pérez', celular: '987654321' };
const alCerrar = vi.fn<() => void>();

function Direccion() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}
const abrir = (cliente?: typeof pepe) => {
  alCerrar.mockClear();
  const consultas = new QueryClient();
  render(
    <QueryClientProvider client={consultas}>
      <MemoryRouter initialEntries={['/clientes']}>
        <Direccion />
        <VentanaCliente {...(cliente && { cliente })} alCerrar={alCerrar} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return consultas;
};
const nombre = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Nombre' });
const celular = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Celular' });
const boton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Guardar cliente' });
const direccion = () => screen.getByRole('status').textContent;

describe('Nuevo cliente', () => {
  it('cada campo que falta muestra su mensaje y el foco va al primero', async () => {
    abrir();
    expect(boton().disabled).toBe(false);
    await userEvent.click(boton());
    await screen.findByText('Escribe el nombre del cliente');
    expect(screen.getByText('El celular debe tener 9 dígitos y empezar en 9')).toBeTruthy();
    expect(document.activeElement).toBe(nombre());
    expect(nombre().getAttribute('aria-invalid')).toBe('true');
  });

  it('envía lo que se escribió, una sola vez, y abre la cuenta en «Fiado»', async () => {
    const cuerpos: unknown[] = [];
    const { respuesta, soltar } = retener();
    servidor.use(
      http.post('*/api/clientes', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json({ cliente: { ...pepe, id: 31 } }, { status: 201 });
      }),
    );
    abrir();
    await userEvent.type(nombre(), ' Pepe  Pérez');
    await userEvent.type(celular(), '987 654 321{Enter}{Enter}');
    soltar();
    await waitFor(() => expect(direccion()).toBe('/clientes/31?registrar=fiado'));
    expect(cuerpos).toEqual([{ nombre: ' Pepe  Pérez', celular: '987 654 321' }]);
  });

  it('un Enter justo después de la respuesta no lo envía otra vez', async () => {
    let envios = 0;
    servidor.use(
      http.post('*/api/clientes', () => {
        envios++;
        return HttpResponse.json({ cliente: { ...pepe, id: 31 } }, { status: 201 });
      }),
    );
    const consultas = abrir();
    await userEvent.type(nombre(), 'Pepe Pérez');
    await userEvent.type(celular(), '987654321');
    const formulario = boton().form;
    // Ya se creó, pero la ventana sigue ahí hasta que se dibuja la cuenta
    let reenviado = false;
    consultas.getMutationCache().subscribe(({ mutation }) => {
      if (mutation?.state.status !== 'success' || reenviado || !formulario) return;
      reenviado = true;
      queueMicrotask(() => fireEvent.submit(formulario));
    });
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(direccion()).toBe('/clientes/31?registrar=fiado'));
    await act(() => new Promise((listo) => setTimeout(listo, 50)));
    expect([reenviado, envios]).toEqual([true, 1]);
  });

  it('un celular repetido lo dice junto al campo, con «Ver su cuenta»', async () => {
    const mensaje = 'Ya hay un cliente con ese celular';
    servidor.use(
      http.post('*/api/clientes', () =>
        HttpResponse.json(
          { error: { codigo: 'CELULAR_REPETIDO', mensaje, clienteId: 3 } },
          { status: 409 },
        ),
      ),
    );
    abrir();
    await userEvent.type(nombre(), 'Rosa Quispe');
    await userEvent.type(celular(), '987654321{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(mensaje);
    await waitFor(() => expect(document.activeElement).toBe(celular()));
    await userEvent.click(screen.getByRole('link', { name: 'Ver su cuenta' }));
    expect(direccion()).toBe('/clientes/3');
    expect(alCerrar).toHaveBeenCalled();
  });

  it('un dato que solo rechaza el API muestra su mensaje en el campo', async () => {
    const campos = { nombre: 'El nombre debe tener entre 2 y 60 letras' };
    servidor.use(
      http.post('*/api/clientes', () =>
        HttpResponse.json(
          { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados', campos } },
          { status: 400 },
        ),
      ),
    );
    abrir();
    await userEvent.type(nombre(), 'Rosa');
    await userEvent.type(celular(), '987654321{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(campos.nombre);
    await waitFor(() => expect(document.activeElement).toBe(nombre()));
  });

  it('si el API falla, lo dice sin detalles técnicos, conserva lo escrito y deja reintentar', async () => {
    servidor.use(
      http.post('*/api/clientes', () => new HttpResponse('<h1>502</h1>', { status: 502 })),
    );
    abrir();
    await userEvent.type(nombre(), 'Rosa');
    await userEvent.type(celular(), '987654321{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Algo falló de nuestro lado. Inténtalo otra vez',
    );
    expect([nombre().value, celular().value]).toEqual(['Rosa', '987654321']);
    servidor.use(
      http.post('*/api/clientes', () =>
        HttpResponse.json({ cliente: { ...pepe, id: 31 } }, { status: 201 }),
      ),
    );
    await userEvent.type(celular(), '{Enter}');
    await waitFor(() => expect(direccion()).toBe('/clientes/31?registrar=fiado'));
  });
});

describe('Editar datos', () => {
  it('«Guardar cliente» se activa solo cuando algo cambió', async () => {
    abrir(pepe);
    expect(screen.getByRole('dialog', { name: 'Editar datos' })).toBeTruthy();
    expect([nombre().value, celular().value]).toEqual(['Pepe Pérez', '987654321']);
    expect(boton().disabled).toBe(true);
    await userEvent.type(nombre(), 'z');
    expect(boton().disabled).toBe(false);
    await userEvent.type(nombre(), '{Backspace}');
    expect(boton().disabled).toBe(true);
  });

  it('lo que se guardaría igual no cuenta como un cambio', async () => {
    abrir(pepe);
    await userEvent.type(nombre(), ' ');
    await userEvent.clear(celular());
    await userEvent.type(celular(), '987 654 321');
    expect(boton().disabled).toBe(true);
    // Vacío sí es un cambio: se puede pulsar y dice qué falta
    await userEvent.clear(nombre());
    expect(boton().disabled).toBe(false);
  });

  it('mientras guarda dice «Guardando…» y no se puede cerrar; con el error, sí', async () => {
    const { respuesta, soltar } = retener();
    servidor.use(
      http.patch('*/api/clientes/7', async () => {
        await respuesta;
        return new HttpResponse(null, { status: 502 });
      }),
    );
    abrir(pepe);
    await userEvent.type(nombre(), ' Ríos{Enter}');
    await screen.findByRole('button', { name: 'Guardando…' });
    const ventana = screen.getByRole('dialog');
    const intentar = () => {
      const esc = createEvent.keyDown(ventana, { key: 'Escape' });
      const cancelar = createEvent('cancel', ventana, { cancelable: true });
      fireEvent(ventana, esc);
      fireEvent(ventana, cancelar);
      return [esc.defaultPrevented, cancelar.defaultPrevented];
    };
    expect(intentar()).toEqual([true, true]);
    expect(ventana.getAttribute('closedby')).toBe('none');
    expect(screen.getByLabelText('Cerrar').className).toContain('invisible');
    expect(alCerrar).not.toHaveBeenCalled();

    soltar();
    await screen.findByRole('alert');
    expect(intentar()).toEqual([false, false]);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(alCerrar).toHaveBeenCalled();
  });

  it('guarda y se cierra sin cambiar de pantalla', async () => {
    let cuerpo: unknown;
    servidor.use(
      http.patch('*/api/clientes/7', async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json({ cliente: pepe });
      }),
    );
    abrir(pepe);
    await userEvent.type(nombre(), ' Ríos{Enter}');
    await waitFor(() => expect(alCerrar).toHaveBeenCalled());
    expect(cuerpo).toEqual({ nombre: 'Pepe Pérez Ríos', celular: '987654321' });
    expect(direccion()).toBe('/clientes');
  });
});

describe('«Atrás» del navegador mientras guarda (T-61)', () => {
  const ir = (haciaDonde: 'back' | 'forward') =>
    act(async () => {
      window.history[haciaDonde]();
      // El navegador va y la ventana lo devuelve: son dos pasos
      await new Promise((listo) => setTimeout(listo, 50));
    });
  function Lista() {
    const [abierta, setAbierta] = useState(true);
    return abierta && <VentanaCliente alCerrar={() => setAbierta(false)} />;
  }
  const abrirEnLaLista = async () => {
    window.history.pushState({ idx: 0 }, '', '/');
    window.history.pushState({ idx: 1 }, '', '/clientes');
    window.history.pushState({ idx: 2 }, '', '/fiados');
    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe('/clientes'));
    const consultas = new QueryClient();
    render(
      <QueryClientProvider client={consultas}>
        <BrowserRouter>
          <Direccion />
          <Routes>
            <Route path="/clientes" element={<Lista />} />
            <Route path="*" element={null} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>,
    );
    return consultas;
  };
  const guardar = async () => {
    await userEvent.type(nombre(), 'Rosa');
    await userEvent.type(celular(), '987654321{Enter}');
    await screen.findByRole('button', { name: 'Guardando…' });
  };

  it.each(['back', 'forward'] as const)(
    '«%s» no quita la ventana; al terminar abre la cuenta y de ahí se vuelve a la lista',
    async (haciaDonde) => {
      const { respuesta, soltar } = retener();
      servidor.use(
        http.post('*/api/clientes', async () => {
          await respuesta;
          return HttpResponse.json({ cliente: { ...pepe, id: 31 } }, { status: 201 });
        }),
      );
      await abrirEnLaLista();
      await guardar();
      // Dos veces: no basta con parar la primera
      for (let i = 0; i < 2; i++) {
        await ir(haciaDonde);
        expect([direccion(), window.location.pathname]).toEqual(['/clientes', '/clientes']);
        expect(nombre().value).toBe('Rosa');
      }
      soltar();
      await waitFor(() => expect(direccion()).toBe('/clientes/31?registrar=fiado'));
      await ir('back');
      expect(direccion()).toBe('/clientes');
    },
  );

  it('si «Atrás» llega justo después de la respuesta, la ventana no se queda en la lista', async () => {
    servidor.use(
      http.post('*/api/clientes', () =>
        HttpResponse.json({ cliente: { ...pepe, id: 31 } }, { status: 201 }),
      ),
    );
    const consultas = await abrirEnLaLista();
    let volvio = false;
    consultas.getMutationCache().subscribe(({ mutation }) => {
      if (mutation?.state.status !== 'success' || volvio) return;
      volvio = true;
      // La cuenta ya está en el historial, pero todavía no se dibuja
      queueMicrotask(() => {
        expect(window.location.pathname).toBe('/clientes/31');
        window.history.replaceState({ idx: 1 }, '', '/clientes');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    });
    await userEvent.type(nombre(), 'Rosa');
    await userEvent.type(celular(), '987654321{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect([volvio, direccion()]).toEqual([true, '/clientes']);
  });

  it('si el API falla, «Atrás» vuelve a funcionar', async () => {
    const { respuesta, soltar } = retener();
    servidor.use(
      http.post('*/api/clientes', async () => {
        await respuesta;
        return new HttpResponse(null, { status: 502 });
      }),
    );
    await abrirEnLaLista();
    await guardar();
    await ir('back');
    soltar();
    await screen.findByRole('alert');
    await ir('back');
    expect(direccion()).toBe('/');
  });
});
