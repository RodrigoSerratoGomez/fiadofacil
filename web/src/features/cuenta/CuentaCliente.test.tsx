// @vitest-environment jsdom
import { calcularCuenta } from '@fiadofacil/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MovimientoAnotado } from '../../api';
import { ahoraEnLima } from '../../app/formato';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';
import { CuentaCliente } from './CuentaCliente';

const cliente = {
  id: 7,
  nombre: 'Pepe Pérez',
  celular: '987654321',
  creadoEn: '2026-11-12T15:00:00Z',
};
const mov = (
  id: number,
  tipo: 'fiado' | 'pago',
  monto: number,
  descripcion: string,
  extra: Partial<MovimientoAnotado> = {},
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
  ...extra,
});
const anulado = { en: '2026-12-27T15:00:00Z', motivo: 'se anotó dos veces' };
const donPepe = [
  mov(1, 'fiado', 1000, 'Arroz'),
  // La fecha de la compra no cambia el orden del cuaderno
  mov(2, 'fiado', 1500, 'Aceite', { fechaCompra: '2026-11-20T15:00:00Z' }),
  mov(3, 'fiado', 2500, 'Balón de gas'),
  mov(4, 'pago', 3000, 'Pago por Yape'),
  mov(5, 'fiado', 400, 'Gaseosa', { anulado }),
  mov(6, 'pago', 200, 'Pago por Plin', { anulado, medio: 'plin' }),
  mov(7, 'fiado', 600, 'Pan', {
    cambios: [{ campo: 'monto', anterior: '500', nuevo: '600', motivo: null, en: anulado.en }],
  } as Partial<MovimientoAnotado>),
];

let guardados: MovimientoAnotado[] = [];
let enviados: Record<string, unknown>[] = [];
let respuesta: Promise<void> | undefined;
const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  guardados = [];
  enviados = [];
  respuesta = undefined;
  servidor.use(
    http.get('*/api/clientes/:id', ({ params }) =>
      Number(params.id) > 8
        ? HttpResponse.json(
            { error: { codigo: 'NO_EXISTE', mensaje: 'No existe' } },
            { status: 404 },
          )
        : HttpResponse.json({
            cliente: { ...cliente, id: Number(params.id) },
            ...calcularCuenta(guardados),
          }),
    ),
    http.post('*/api/clientes/7/movimientos', async ({ request }) => {
      const cuerpo = (await request.json()) as Record<string, string>;
      enviados.push(cuerpo);
      await respuesta;
      const id = guardados.length + 1;
      guardados = [
        ...guardados,
        mov(id, 'fiado', Math.round(Number(cuerpo.monto) * 100), String(cuerpo.descripcion).trim()),
      ];
      const { cuenta, movimientos } = calcularCuenta(guardados);
      return HttpResponse.json({ cuenta, movimiento: movimientos.at(-1) }, { status: 201 });
    }),
  );
});
const retenerRespuesta = () => {
  const retenida = retener();
  respuesta = retenida.respuesta;
  return retenida.soltar;
};
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

function Direccion() {
  const { pathname, search } = useLocation();
  return <output data-testid="direccion">{pathname + search}</output>;
}
const abrir = (ruta = '/clientes/7') => {
  const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={consultas}>
      <MemoryRouter initialEntries={[ruta]}>
        <Direccion />
        <Link to="/clientes/8">otra cuenta</Link>
        <Routes>
          <Route path="/clientes/:id" element={<CuentaCliente />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return consultas;
};
const campo = (name: string) => screen.findByRole<HTMLInputElement>('textbox', { name });
const fecha = () => screen.getByLabelText<HTMLInputElement>('Fecha de la compra');
const enviar = (name = 'Registrar fiado') => userEvent.click(screen.getByRole('button', { name }));
const tarjetas = () => screen.queryAllByRole('listitem').map((li) => li.textContent);
const titulos = () =>
  within(screen.getByRole('list'))
    .getAllByRole('heading', { level: 2 })
    .map((h) => h.textContent);
const escribir = async (monto: string, descripcion: string) => {
  await userEvent.type(await campo('Monto'), monto);
  await userEvent.type(await campo('Descripción'), descripcion);
};

describe('Cuenta del cliente', () => {
  it('muestra la cabecera y el saldo de la cuenta actual', async () => {
    guardados = donPepe;
    abrir();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cargando…');
    await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
    expect(screen.getByText('987 654 321 · Cliente desde 12/11/2026')).toBeTruthy();
    expect(screen.getByText('S/ 26.00')).toBeTruthy();
    expect(screen.getByText('pagado S/ 30.00 de S/ 56.00')).toBeTruthy();
  });

  it('con saldo 0 dice «Al día» y cuándo se saldó; sin pagos, solo «Al día»', async () => {
    guardados = [mov(1, 'fiado', 1000, 'Arroz'), mov(2, 'pago', 1000, 'Pago')];
    abrir();
    await screen.findByText('Al día');
    expect(screen.getByText('saldada el 15/12/2026')).toBeTruthy();
    cleanup();
    guardados = [];
    abrir();
    await screen.findByText('Al día');
    expect(screen.queryByText(/saldada/)).toBeNull();
  });

  it('reparte los movimientos en pestañas, en el orden del cuaderno', async () => {
    guardados = donPepe;
    abrir();
    const nav = await screen.findByRole('navigation', { name: 'Movimientos' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Por cobrar (2)', 'Pagados (2)', 'Pagos (1)', 'Anulados (2)', 'Todo']);
    expect(tarjetas()).toEqual([
      'PanS/ 6.00PendienteEditado15/12/2026 14:35 · anotado 15/12 14:40',
      'Balón de gasS/ 25.00Parcial · falta S/ 20.0015/12/2026 14:35 · anotado 15/12 14:40' +
        'Este fiado ya recibió pagos y no se puede modificar',
    ]);

    await userEvent.click(within(nav).getByRole('link', { name: 'Pagados (2)' }));
    expect(screen.getByTestId('direccion').textContent).toBe('/clientes/7?vista=pagados');
    expect(titulos()).toEqual(['Aceite', 'Arroz']);
    const actual = within(nav).getByRole('link', { current: 'page' });
    expect(actual.textContent).toBe('Pagados (2)');

    await userEvent.click(within(nav).getByRole('link', { name: 'Pagos (1)' }));
    expect(tarjetas()).toEqual([
      'Pago por Yape− S/ 30.00Yape15/12/2026 14:35 · anotado 15/12 14:40',
    ]);
    await userEvent.click(within(nav).getByRole('link', { name: 'Anulados (2)' }));
    expect(titulos()).toEqual(['Pago · Pago por Plin', 'Fiado · Gaseosa']);
    expect(screen.getAllByText('Anulado el 27/12: se anotó dos veces')).toHaveLength(2);
    await userEvent.click(within(nav).getByRole('link', { name: 'Todo' }));
    expect(tarjetas()).toHaveLength(7);
  });

  it('cada pestaña vacía lo dice, y una vista inventada abre «Por cobrar»', async () => {
    guardados = [mov(1, 'fiado', 1000, 'Arroz')];
    abrir('/clientes/7?vista=pagos');
    await screen.findByText('No hay pagos todavía');
    cleanup();
    abrir('/clientes/7?vista=toString');
    expect((await screen.findByRole('link', { current: 'page' })).textContent).toBe(
      'Por cobrar (1)',
    );
  });

  it('un cliente que no existe, o un id que no es un número, lo dice', async () => {
    for (const ruta of ['/clientes/99', '/clientes/abc', '/clientes/0']) {
      abrir(ruta);
      await screen.findByRole('heading', { level: 1, name: 'Este cliente no existe' });
      const volver = screen.getByRole('link', { name: 'Volver a Mis clientes' });
      expect(volver.getAttribute('href')).toBe('/clientes');
      cleanup();
    }
  });

  it('si no carga, lo dice; «Reintentar» la vuelve a pedir y el foco va al título', async () => {
    guardados = donPepe;
    servidor.use(
      http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 }), { once: true }),
    );
    abrir();
    await screen.findByText('No pudimos cargar la cuenta');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    const titulo = await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
    expect(document.activeElement).toBe(titulo);
  });

  it('al editar se ven los datos nuevos aunque falle la recarga, y no se pisan después', async () => {
    const cambios: unknown[] = [];
    abrir();
    await campo('Monto');
    servidor.use(
      http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })),
      http.patch('*/api/clientes/7', async ({ request }) => {
        const cuerpo = (await request.json()) as Partial<typeof cliente>;
        cambios.push(cuerpo);
        return HttpResponse.json({ cliente: { ...cliente, ...cuerpo } });
      }),
    );
    const editar = () => userEvent.click(screen.getByRole('button', { name: 'Editar datos' }));
    await editar();
    await userEvent.clear(await campo('Celular'));
    await userEvent.type(await campo('Celular'), '955444333{Enter}');
    await screen.findByText('955 444 333 · Cliente desde 12/11/2026');
    await editar();
    await userEvent.type(await campo('Nombre'), ' Ríos{Enter}');
    await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez Ríos' });
    expect(cambios.at(-1)).toEqual({ nombre: 'Pepe Pérez Ríos', celular: '955444333' });
  });
});

describe('Anotar un fiado', () => {
  it('sin movimientos empieza en Monto y, al anotar, el saldo sube y queda listo para otro', async () => {
    const soltar = retenerRespuesta();
    abrir();
    await screen.findByText('Todavía no hay movimientos');
    expect(document.activeElement).toBe(await campo('Monto'));
    await escribir('12.50', ' arroz y aceite');
    await enviar();
    await screen.findByRole('button', { name: 'Guardando…' });

    soltar();
    await screen.findByText('Fiado anotado: S/ 12.50 arroz y aceite');
    expect(screen.getByText('S/ 12.50', { selector: 'p span' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();
    expect((await campo('Monto')).value).toBe('');
    expect((await campo('Descripción')).value).toBe('');
    expect(document.activeElement).toBe(await campo('Monto'));
    // Lo que se escribió, en soles y sin `medio`
    expect(enviados).toEqual([
      {
        tipo: 'fiado',
        monto: '12.50',
        descripcion: ' arroz y aceite',
        fechaCompra: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/) as string,
      },
    ]);
  });

  it('dos envíos seguidos anotan un solo fiado', async () => {
    const soltar = retenerRespuesta();
    abrir();
    await escribir('5', 'pan{Enter}{Enter}');
    soltar();
    await screen.findByText('Fiado anotado: S/ 5.00 pan');
    expect(enviados).toHaveLength(1);
  });

  it('mientras guarda no cambia nada, y al terminar se puede anotar otro', async () => {
    const soltar = retenerRespuesta();
    abrir();
    await escribir('5', 'pan');
    await enviar();
    await screen.findByRole('button', { name: 'Guardando…' });
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await userEvent.type(await campo('Monto'), '9');
    expect((await campo('Monto')).value).toBe('5');
    soltar();
    await screen.findByText('Fiado anotado: S/ 5.00 pan');
    await escribir('6', 'leche');
    await enviar();
    await screen.findByText('Fiado anotado: S/ 6.00 leche');
    expect(enviados).toHaveLength(2);
  });

  it('si la cuenta se recarga mientras guarda, el fiado sale una sola vez', async () => {
    const soltar = retenerRespuesta();
    const consultas = abrir();
    await escribir('5', 'pan');
    await enviar();
    await waitFor(() => expect(enviados).toHaveLength(1));
    // El API ya lo anotó y su respuesta viene en camino
    const { cuenta, movimientos } = calcularCuenta([mov(1, 'fiado', 500, 'pan')]);
    consultas.setQueryData(['cuenta', 7], { cliente, cuenta, movimientos });
    servidor.use(http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })));
    soltar();
    await screen.findByText('Fiado anotado: S/ 5.00 pan');
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
    expect(tarjetas()).toHaveLength(1);
  });

  it('el saldo sube aunque después falle la recarga', async () => {
    abrir();
    await escribir('5', 'pan');
    servidor.use(http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })));
    await enviar();
    await screen.findByText('Fiado anotado: S/ 5.00 pan');
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
  });

  it('cada campo que falta muestra su mensaje y el foco va al primero', async () => {
    abrir();
    await campo('Monto');
    await userEvent.clear(fecha());
    await enviar();
    await screen.findByText('El monto debe ser mayor que 0');
    expect(screen.getByText('Escribe una descripción')).toBeTruthy();
    expect(screen.getByText('Elige la fecha de la compra')).toBeTruthy();
    expect(document.activeElement).toBe(await campo('Monto'));
    expect(enviados).toEqual([]);
  });

  it('si el API falla, lo dice y conserva lo escrito', async () => {
    servidor.use(
      http.post('*/api/clientes/7/movimientos', () => new HttpResponse(null, { status: 502 })),
    );
    abrir();
    await escribir('5', 'pan');
    await enviar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Algo falló de nuestro lado. Inténtalo otra vez',
    );
    expect([(await campo('Monto')).value, (await campo('Descripción')).value]).toEqual([
      '5',
      'pan',
    ]);
  });

  it('lo escrito para un cliente no pasa a la cuenta de otro', async () => {
    abrir();
    await escribir('5', 'pan');
    await userEvent.click(screen.getByRole('link', { name: 'otra cuenta' }));
    await waitFor(async () => expect((await campo('Monto')).value).toBe(''));
  });

  it('la fecha viene con la de ahora en Lima', async () => {
    const antes = ahoraEnLima();
    abrir();
    await campo('Monto');
    expect([antes, ahoraEnLima()]).toContain(fecha().value);
  });
});

describe('El tipo Pago', () => {
  it('precarga la descripción según el medio, sin pisar lo que se escribió', async () => {
    guardados = donPepe;
    abrir();
    await campo('Monto');
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    expect((await campo('Descripción')).value).toBe('Pago en efectivo');
    expect(screen.getByText('Se paga primero lo más antiguo · debe S/ 26.00')).toBeTruthy();
    await userEvent.click(screen.getByRole('radio', { name: 'Yape' }));
    expect((await campo('Descripción')).value).toBe('Pago por Yape');

    await userEvent.click(screen.getByRole('radio', { name: 'Fiado' }));
    expect((await campo('Descripción')).value).toBe('');
    await userEvent.type(await campo('Descripción'), 'lo de ayer');
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Plin' }));
    expect((await campo('Descripción')).value).toBe('lo de ayer');
  });

  it('valida, pero no registra nada sin la confirmación (RN-11)', async () => {
    guardados = donPepe;
    abrir();
    await campo('Monto');
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await enviar('Registrar pago');
    await screen.findByText('El monto debe ser mayor que 0');
    await userEvent.type(await campo('Monto'), '20');
    await enviar('Registrar pago');
    await waitFor(() => expect(screen.queryByText('El monto debe ser mayor que 0')).toBeNull());
    expect(enviados).toEqual([]);
  });
});
