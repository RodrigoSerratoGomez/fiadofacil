// @vitest-environment jsdom
import { calcularCuenta } from '@fiadofacil/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MovimientoAnotado } from '../../api';
import { ProveedorAvisos } from '../../app/AvisosFlotantes';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';
import { CuentaCliente } from './CuentaCliente';

const mov = (
  id: number,
  tipo: 'fiado' | 'pago',
  monto: number,
  descripcion: string,
): MovimientoAnotado => ({
  id,
  tipo,
  monto,
  descripcion,
  medio: tipo === 'pago' ? 'yape' : null,
  fechaCompra: '2026-12-15T19:35:00Z',
  registradoEn: '2026-12-15T19:40:00Z',
  anulado: null,
  cambios: [],
});

let guardados: MovimientoAnotado[] = [];
let pago = retener();
let falla = false;
const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  guardados = [mov(1, 'fiado', 1000, 'Arroz'), mov(2, 'fiado', 4000, 'Balón de gas')];
  pago = retener();
  falla = false;
  servidor.use(
    http.get('*/api/clientes/7', () =>
      HttpResponse.json({
        cliente: {
          id: 7,
          nombre: 'Pepe Pérez',
          celular: '987654321',
          creadoEn: '2026-11-12T15:00:00Z',
        },
        ...calcularCuenta(guardados),
      }),
    ),
    http.post('*/api/clientes/7/movimientos', async ({ request }) => {
      const { monto } = (await request.json()) as { monto: string };
      await pago.respuesta;
      if (falla)
        return HttpResponse.json(
          { error: { codigo: 'ERROR_INTERNO', mensaje: 'Algo falló' } },
          { status: 500 },
        );
      guardados = [...guardados, mov(3, 'pago', Number(monto) * 100, 'Pago por Yape')];
      const { cuenta, movimientos } = calcularCuenta(guardados);
      return HttpResponse.json({ cuenta, movimiento: movimientos.at(-1) }, { status: 201 });
    }),
  );
});
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

const abrir = async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/clientes/7?registrar=pago']}>
        <ProveedorAvisos>
          <Routes>
            <Route path="/clientes/:id" element={<CuentaCliente />} />
          </Routes>
        </ProveedorAvisos>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Pepe Pérez' });
};
const buscarEnlace = () =>
  screen.queryByRole<HTMLAnchorElement>('link', { name: 'Cobrar por WhatsApp' });
const direccion = () => buscarEnlace()?.getAttribute('href') ?? '';
/** Sin `searchParams`: convierte «+» en espacio y taparía un error. */
const mensaje = () => decodeURIComponent(direccion().split('?text=')[1] ?? '');
const pagar = async (monto: string) => {
  await userEvent.type(await screen.findByRole('textbox', { name: 'Monto' }), monto);
  await userEvent.click(screen.getByRole('radio', { name: 'Yape' }));
  await userEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Sí, registrar pago' }));
};

const SIN_PAGO = [
  'Hola Pepe Pérez, tu cuenta es de S/ 50.00',
  '• 15/12 Arroz, valor S/ 10.00',
  '• 15/12 Balón de gas, valor S/ 40.00',
  'Falta por pagar S/ 50.00',
  '¡Gracias!',
].join('\n');

describe('Cobrar por WhatsApp (RN-28)', () => {
  it('abre WhatsApp en otra pestaña, con el celular y el mensaje bien codificado', async () => {
    guardados = [mov(1, 'fiado', 2000, 'Piña & maní #2 + 50% más')];
    await abrir();
    expect(mensaje()).toBe(
      'Hola Pepe Pérez, tu cuenta es de S/ 20.00\n• 15/12 Piña & maní #2 + 50% más, valor S/ 20.00\nFalta por pagar S/ 20.00\n¡Gracias!',
    );
    expect(direccion()).toMatch(
      /^https:\/\/wa\.me\/51987654321\?text=Hola%20Pepe%20P%C3%A9rez%2C%20/,
    );
    // Un «&», un «#» o un «+» sueltos cortarían o cambiarían el mensaje
    expect(direccion().split('?text=')[1]).not.toMatch(/[&#+\s]/);
    for (const codigo of ['%0A', '%26', '%232', '%2B', '50%25'])
      expect(direccion()).toContain(codigo);
    expect(buscarEnlace()?.target).toBe('_blank');
    expect(buscarEnlace()?.rel).toBe('noopener noreferrer');
  });

  it('si no debe, no aparece', async () => {
    guardados = [mov(1, 'fiado', 1000, 'Arroz'), mov(2, 'pago', 1000, 'Pago por Yape')];
    await abrir();
    expect(screen.getByText('Al día')).toBeTruthy();
    expect(buscarEnlace()).toBeNull();
  });

  it('no cuenta un pago hasta que se guarda', async () => {
    await abrir();
    expect(mensaje()).toBe(SIN_PAGO);
    await pagar('30');
    // El saldo en pantalla ya bajó
    await screen.findByText('S/ 20.00', { selector: 'p span' });
    expect(mensaje()).toBe(SIN_PAGO);

    pago.soltar();
    await waitFor(() =>
      expect(mensaje()).toBe(
        [
          'Hola Pepe Pérez, tu cuenta es de S/ 20.00',
          '• 15/12 Balón de gas, valor S/ 40.00, pagaste S/ 20.00',
          '• Último pago: S/ 30.00 por Yape el 15/12',
          'Falta por pagar S/ 20.00',
          '¡Gracias!',
        ].join('\n'),
      ),
    );
  });

  it('mientras se confirma el pago de todo no aparece, y vuelve si falla', async () => {
    falla = true;
    await abrir();
    await pagar('50');
    await screen.findByText('Al día');
    expect(buscarEnlace()).toBeNull();

    pago.soltar();
    await waitFor(() => expect(mensaje()).toBe(SIN_PAGO));
  });
});
