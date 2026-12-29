// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, useLocation } from 'react-router';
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
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/clientes']}>
        <Direccion />
        <VentanaCliente {...(cliente && { cliente })} alCerrar={alCerrar} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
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

  it('si el API falla, lo dice sin detalles técnicos y conserva lo escrito', async () => {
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
