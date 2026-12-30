// @vitest-environment jsdom
import { calcularCuenta } from '@fiadofacil/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useMemo, type ReactNode } from 'react';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MovimientoAnotado } from '../../api';
import { AvisosFlotantes, ProveedorAvisos } from '../../app/AvisosFlotantes';
import { ContextoAvisos, useAvisos, type Aviso } from '../../app/avisos';
import { ahoraEnLima } from '../../app/formato';
import { useFocoAlTitulo } from '../../app/useFocoAlTitulo';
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
    cambios: [{ campo: 'monto', anterior: 500, nuevo: 600, motivo: null, en: anulado.en }],
  }),
];

const E09 = 'Algo falló de nuestro lado. Inténtalo otra vez';
const fallo500 = () =>
  HttpResponse.json({ error: { codigo: 'ERROR_INTERNO', mensaje: E09 } }, { status: 500 });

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
        mov(
          id,
          cuerpo.tipo === 'pago' ? 'pago' : 'fiado',
          Math.round(Number(cuerpo.monto) * 100),
          String(cuerpo.descripcion).trim(),
          {
            medio: (cuerpo.medio ?? null) as MovimientoAnotado['medio'],
            fechaCompra: new Date(`${cuerpo.fechaCompra}:00-05:00`).toISOString(),
          },
        ),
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
  alAvisar = undefined;
  vi.useRealTimers();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());

function Direccion() {
  const { pathname, search } = useLocation();
  return <output data-testid="direccion">{pathname + search}</output>;
}
/** Corre apenas la app avisa algo, antes de que se vuelva a dibujar la pantalla. */
let alAvisar: (() => void) | undefined;
function EspiaDeAvisos({ children }: { children: ReactNode }) {
  const avisos = useAvisos();
  const valor = useMemo(
    () => ({
      ...avisos,
      avisar: (aviso: Aviso) => {
        const id = avisos.avisar(aviso);
        alAvisar?.();
        return id;
      },
    }),
    [avisos],
  );
  return <ContextoAvisos value={valor}>{children}</ContextoAvisos>;
}
function Pantallas() {
  useFocoAlTitulo();
  return (
    <Routes>
      <Route path="/clientes" element={<h1 tabIndex={-1}>Mis clientes</h1>} />
      <Route path="/clientes/:id" element={<CuentaCliente />} />
    </Routes>
  );
}
const abrir = (ruta = '/clientes/7') => {
  const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={consultas}>
      <MemoryRouter initialEntries={[ruta]}>
        <ProveedorAvisos>
          <Direccion />
          <Link to="/clientes/8">otra cuenta</Link>
          <Link to="/clientes">lista</Link>
          <Link to="/clientes/7">la cuenta</Link>
          <Link to="/clientes/7?registrar=pago">a pagar</Link>
          <AvisosFlotantes />
          <EspiaDeAvisos>
            <main tabIndex={-1}>
              <Pantallas />
            </main>
          </EspiaDeAvisos>
        </ProveedorAvisos>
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
      'PanS/ 6.00PendienteEditado ·Ver cambios (1)15/12/2026 14:35 · anotado 15/12 14:40' +
        'EditarAnular',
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
      'Pago por Yape− S/ 30.00Yape15/12/2026 14:35 · anotado 15/12 14:40Anular',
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
    await screen.findByText('Fiado anotado: S/ 12.50');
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
    await screen.findByText('Fiado anotado: S/ 5.00');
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
    await screen.findByText('Fiado anotado: S/ 5.00');
    await escribir('6', 'leche');
    await enviar();
    await screen.findByText('Fiado anotado: S/ 6.00');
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
    await screen.findByText('Fiado anotado: S/ 5.00');
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
    expect(tarjetas()).toHaveLength(1);
  });

  it('el saldo sube aunque después falle la recarga', async () => {
    abrir();
    await escribir('5', 'pan');
    servidor.use(http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })));
    await enviar();
    await screen.findByText('Fiado anotado: S/ 5.00');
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
    servidor.use(http.post('*/api/clientes/7/movimientos', () => fallo500()));
    abrir();
    await escribir('5', 'pan');
    await enviar();
    expect((await screen.findByRole('alert')).textContent).toBe(E09);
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
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.type(await campo('Monto'), '20');
    await enviar('Registrar pago');
    await screen.findByRole('dialog', { name: '¿Registrar este pago?' });
    expect(enviados).toEqual([]);
  });
});

describe('Registrar un pago', () => {
  const deuda = (soles: string) => screen.findByText(soles, { selector: 'p.text-secundario span' });
  const falloDelApi = (status: number, error: object) =>
    servidor.use(
      http.post('*/api/clientes/7/movimientos', async () => {
        await respuesta;
        return HttpResponse.json({ error }, { status });
      }),
    );
  /** Desde aquí la cuenta no se puede recargar: lo que se ve lo puso la app. */
  const sinRecarga = () =>
    servidor.use(http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })));
  const elegir = (name: string) => userEvent.click(screen.getByRole('radio', { name }));
  const pedirPago = async (monto: string, medio = 'Yape') => {
    await userEvent.type(await campo('Monto'), monto);
    await elegir(medio);
    await enviar('Registrar pago');
    return screen.findByRole('dialog', { name: '¿Registrar este pago?' });
  };
  const confirmar = () => enviar('Sí, registrar pago');
  const escrito = async () => [
    (await campo('Monto')).value,
    (await campo('Descripción')).value,
    fecha().value,
    screen.getByRole<HTMLInputElement>('radio', { name: 'Yape' }).checked,
  ];
  const abrirEnPago = async () => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    return consultas;
  };

  it('C-02 (N-3): el saldo baja al instante y, si el API responde 500, vuelve con el aviso y el formulario conserva lo escrito', async () => {
    await abrirEnPago();
    const soltar = retenerRespuesta();
    falloDelApi(500, { codigo: 'ERROR_INTERNO', mensaje: E09 });
    await userEvent.clear(fecha());
    await userEvent.type(fecha(), '2026-12-20T17:45');
    await userEvent.clear(await campo('Descripción'));
    await userEvent.type(await campo('Descripción'), 'a cuenta');
    await pedirPago('20');
    sinRecarga();
    await confirmar();

    await deuda('S/ 6.00');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    // Mientras se guarda, el medio tampoco cambia
    await elegir('Plin');

    soltar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo registrar el pago' +
        'El saldo volvió a S/ 26.00. Lo que escribiste sigue en el formulario.',
    );
    await deuda('S/ 26.00');
    expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy();
    expect(await escrito()).toEqual(['20', 'a cuenta', '2026-12-20T17:45', true]);
  });

  it('la confirmación dice cuánto, cómo, quién y en cuánto queda, y empieza en «Sí»', async () => {
    await abrirEnPago();
    const ventana = await pedirPago('20');
    expect(ventana.textContent).toContain('S/ 20.00 por Yape · Pepe Pérez');
    expect(ventana.textContent).toContain('Debe S/ 26.00 → quedará en S/ 6.00');
    expect(ventana.textContent).toContain(
      'Se paga primero lo más antiguo: «Balón de gas» queda pagado y «Pan» sigue pendiente',
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sí, registrar pago' }));
  });

  it.each([
    ['Efectivo', 'S/ 20.00 en efectivo · Pepe Pérez'],
    ['Plin', 'S/ 20.00 por Plin · Pepe Pérez'],
    ['Transferencia', 'S/ 20.00 por transferencia · Pepe Pérez'],
    ['Otro', 'S/ 20.00 · Pepe Pérez'],
  ])('con %s, la confirmación dice «%s»', async (medio, texto) => {
    await abrirEnPago();
    expect((await pedirPago('20', medio)).textContent).toContain(texto);
  });

  it('«Volver» no registra nada y conserva lo escrito', async () => {
    await abrirEnPago();
    await pedirPago('20');
    const antes = await escrito();
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await escrito()).toEqual(antes);
    expect(enviados).toEqual([]);
  });

  it('si sale bien, el pago queda una sola vez, cubre lo más antiguo y el formulario se limpia', async () => {
    await abrirEnPago();
    const soltar = retenerRespuesta();
    await pedirPago('20');
    sinRecarga();
    await confirmar();
    await deuda('S/ 6.00');
    soltar();
    await screen.findByText('Pago registrado: S/ 20.00');
    await deuda('S/ 6.00');
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pagados (3)' })).toBeTruthy();
    expect(titulos()).toEqual(['Pan']);
    expect((await campo('Monto')).value).toBe('');
    expect(document.activeElement).toBe(await campo('Monto'));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Fiado' }).checked).toBe(true);
    // Lo que se escribió, en soles
    expect(enviados).toEqual([
      {
        tipo: 'pago',
        monto: '20',
        descripcion: 'Pago por Yape',
        medio: 'yape',
        fechaCompra: expect.any(String) as string,
      },
    ]);
  });

  it('dos confirmaciones seguidas registran un solo pago', async () => {
    await abrirEnPago();
    const soltar = retenerRespuesta();
    await pedirPago('5');
    await userEvent.dblClick(screen.getByRole('button', { name: 'Sí, registrar pago' }));
    await deuda('S/ 21.00');
    await userEvent.type(await campo('Monto'), '{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    soltar();
    await screen.findByText('Pago registrado: S/ 5.00');
    expect(enviados).toHaveLength(1);
  });

  it('una recarga de antes del pago no pisa el saldo provisional', async () => {
    const consultas = await abrirEnPago();
    const soltar = retenerRespuesta();
    await pedirPago('20');
    const vieja = retener();
    let pedida = false;
    let cortada = false;
    servidor.use(
      http.get(
        '*/api/clientes/7',
        async ({ request }) => {
          request.signal.addEventListener('abort', () => (cortada = true));
          pedida = true;
          await vieja.respuesta;
          return HttpResponse.json({ cliente, ...calcularCuenta(donPepe) });
        },
        { once: true },
      ),
    );
    void consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await waitFor(() => expect(pedida).toBe(true));
    await confirmar();
    await deuda('S/ 6.00');
    await waitFor(() => expect(cortada).toBe(true));
    vieja.soltar();
    // Otra recarga a mitad del pago tampoco sale
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await deuda('S/ 6.00');
    soltar();
    await screen.findByText('Pago registrado: S/ 20.00');
    await deuda('S/ 6.00');
  });

  it('un pago mayor que la deuda lo dice junto a Monto, sin abrir la ventana', async () => {
    await abrirEnPago();
    await userEvent.type(await campo('Monto'), '26.01');
    await enviar('Registrar pago');
    await screen.findByText('El pago no puede ser mayor que la deuda (S/ 26.00)');
    expect(document.activeElement).toBe(await campo('Monto'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(enviados).toEqual([]);
  });

  it('si el API rechaza el monto (409), lo dice junto a Monto y la cuenta se recarga', async () => {
    await abrirEnPago();
    const mensaje = 'El pago no puede ser mayor que la deuda (S/ 10.00)';
    falloDelApi(409, { codigo: 'PAGO_MAYOR_DEUDA', mensaje });
    await pedirPago('20');
    // Otro equipo cobró S/ 16.00 mientras tanto
    guardados = [...donPepe, mov(8, 'pago', 1600, 'Pago')];
    await confirmar();
    await screen.findByText(mensaje);
    await deuda('S/ 10.00');
    expect(document.activeElement).toBe(await campo('Monto'));
    expect((await campo('Monto')).value).toBe('20');
    expect(screen.queryByText('No se pudo registrar el pago')).toBeNull();
  });

  it('al pasar a Fiado se borra E-02, pero no los demás errores', async () => {
    await abrirEnPago();
    const e02 = 'El pago no puede ser mayor que la deuda (S/ 26.00)';
    await userEvent.type(await campo('Monto'), '30');
    await enviar('Registrar pago');
    await screen.findByText(e02);
    await elegir('Fiado');
    expect(screen.queryByText(e02)).toBeNull();

    await elegir('Pago');
    await userEvent.clear(await campo('Monto'));
    await enviar('Registrar pago');
    await screen.findByText('El monto debe ser mayor que 0');
    await elegir('Fiado');
    expect(screen.getByText('El monto debe ser mayor que 0')).toBeTruthy();
  });

  it('si la deuda baja con la confirmación abierta y el pago ya no cabe, la cierra y lo dice', async () => {
    const consultas = await abrirEnPago();
    await pedirPago('20');
    guardados = [...donPepe, mov(8, 'pago', 1600, 'Pago')];
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByText('El pago no puede ser mayor que la deuda (S/ 10.00)');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(await campo('Monto'));
    expect(enviados).toEqual([]);
  });

  it('si el API rechaza el medio (V-09), lo dice junto al medio, con el foco ahí', async () => {
    await abrirEnPago();
    const campos = { medio: 'Elige cómo pagó' };
    falloDelApi(400, { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados', campos });
    await pedirPago('20');
    await confirmar();
    await screen.findByText('Elige cómo pagó');
    expect(document.activeElement?.getAttribute('name')).toBe('medio');
    expect(screen.queryByText('No se pudo registrar el pago')).toBeNull();
  });

  it('pagar todo deja la cuenta «Al día» y dice cuándo se saldó', async () => {
    await abrirEnPago();
    await pedirPago('26');
    sinRecarga();
    await confirmar();
    await screen.findByText('Pago registrado: S/ 26.00');
    expect(screen.getByText('Al día')).toBeTruthy();
    const [anio, mes, dia] = ahoraEnLima().slice(0, 10).split('-');
    expect(screen.getByText(`saldada el ${dia}/${mes}/${anio}`)).toBeTruthy();
  });

  it('`?registrar=` abre el formulario en ese tipo, con el foco en Monto', async () => {
    guardados = donPepe;
    for (const [valor, tipo, descripcion] of [
      ['pago', 'Pago', 'Pago en efectivo'],
      ['fiado', 'Fiado', ''],
    ] as const) {
      abrir(`/clientes/7?registrar=${valor}`);
      const monto = await campo('Monto');
      expect(document.activeElement).toBe(monto);
      expect(screen.getByRole<HTMLInputElement>('radio', { name: tipo }).checked).toBe(true);
      expect((await campo('Descripción')).value).toBe(descripcion);
      cleanup();
    }
    abrir('/clientes/7?registrar=otro');
    await campo('Monto');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Fiado' }).checked).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('con `?registrar=pago` y la cuenta en caché, el foco va a Monto aunque siga en lo que se pulsó', async () => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7');
    await campo('Monto');
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    expect(consultas.getQueryData(['cuenta', 7])).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'a pagar' }));
    const monto = await campo('Monto');
    await waitFor(() => expect(document.activeElement).toBe(monto));
  });

  it('si la cuenta tarda y ya se avanzó con Tab, el foco no se mueve', async () => {
    guardados = donPepe;
    const espera = retener();
    servidor.use(http.get('*/api/clientes/7', () => espera.respuesta.then(() => undefined)));
    abrir('/clientes/7?registrar=pago');
    const enlace = screen.getByRole('link', { name: 'lista' });
    enlace.focus();
    espera.soltar();
    await campo('Monto');
    expect(document.activeElement).toBe(enlace);
  });
});

describe('Sin respuesta del servidor (E2.3 §5)', () => {
  const rutaPost = '*/api/clientes/7/movimientos';
  /** El API recibe el envío pero su respuesta se pierde, o es un 500; `guarda` dice si llegó a anotarlo. */
  const seCorta = (guarda: boolean, responder: () => Response = HttpResponse.error) =>
    servidor.use(
      http.post(
        rutaPost,
        async ({ request }) => {
          const cuerpo = (await request.json()) as Record<string, string>;
          enviados.push(cuerpo);
          await respuesta;
          if (guarda)
            guardados = [
              ...guardados,
              mov(
                guardados.length + 1,
                cuerpo.tipo === 'pago' ? 'pago' : 'fiado',
                Number(cuerpo.monto) * 100,
                String(cuerpo.descripcion),
                {
                  medio: cuerpo.tipo === 'pago' ? 'efectivo' : null,
                  fechaCompra: new Date(`${cuerpo.fechaCompra}:00-05:00`).toISOString(),
                },
              ),
            ];
          return responder();
        },
        { once: true },
      ),
    );
  /** La siguiente vez que se pide la cuenta, falla; con `veces`, las primeras. */
  const cuentaCaida = () => {
    let caida = true;
    servidor.use(http.get('*/api/clientes/7', () => (caida ? HttpResponse.error() : undefined)));
    return () => (caida = false);
  };
  const pagar = async (monto: string) => {
    await userEvent.type(await campo('Monto'), monto);
    await enviar('Registrar pago');
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, registrar pago' }));
  };
  const reintentar = async () =>
    userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

  it('si el pago sí se guardó, lo da por registrado sin volver a enviarlo', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    seCorta(true);
    await pagar('20');
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    expect((await campo('Monto')).value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(1);
  });

  it('si no se guardó, sale el error, y «Reintentar» lo registra una vez', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    seCorta(false);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy();
    expect((await campo('Monto')).value).toBe('20');
    await reintentar();
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.queryByText('No se pudo registrar el pago')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    expect(enviados).toHaveLength(2);
  });

  it('si se corrige algo antes de «Reintentar», se confirma de nuevo y se envía lo corregido', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    seCorta(false);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    await userEvent.clear(await campo('Monto'));
    await userEvent.type(await campo('Monto'), '15');
    await userEvent.clear(fecha());
    await userEvent.type(fecha(), '2026-12-20T17:45');
    await reintentar();
    const ventana = await screen.findByRole('dialog');
    expect(ventana.textContent).toContain('S/ 15.00 en efectivo');
    expect(enviados).toHaveLength(1);
    await enviar('Sí, registrar pago');
    await screen.findByText('Pago registrado: S/ 15.00');
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({ monto: '15', fechaCompra: '2026-12-20T17:45' });
  });

  it('si solo se corrige la fecha, «Reintentar» también la confirma de nuevo', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    seCorta(false);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    await userEvent.clear(fecha());
    await userEvent.type(fecha(), '2026-12-20T17:45');
    await reintentar();
    await screen.findByRole('dialog');
    expect(enviados).toHaveLength(1);
  });

  it('si no se puede recargar, «Reintentar» primero mira y no lo anota dos veces', async () => {
    abrir();
    await escribir('5', 'pan');
    seCorta(true);
    const levantar = cuentaCaida();
    await enviar();
    await screen.findByText(E09);
    // Sigue sin poder mirar: tampoco envía
    await reintentar();
    await screen.findByText(E09);
    expect(enviados).toHaveLength(1);
    levantar();
    await reintentar();
    await screen.findByText('Fiado anotado: S/ 5.00');
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
    expect(enviados).toHaveLength(1);
  });

  it('el botón del formulario también mira antes, y conserva lo que se escribió después', async () => {
    abrir();
    await escribir('5', 'pan');
    seCorta(true);
    const levantar = cuentaCaida();
    await enviar();
    await screen.findByText(E09);
    levantar();
    await userEvent.type(await campo('Descripción'), ' y leche');
    await enviar();
    await screen.findByText('Fiado anotado: S/ 5.00');
    expect((await campo('Descripción')).value).toBe('pan y leche');
    expect(enviados).toHaveLength(1);
  });

  it('uno igual que ya estaba no cuenta', async () => {
    abrir();
    await escribir('5', 'pan');
    const conFecha = { fechaCompra: new Date(`${fecha().value}:00-05:00`).toISOString() };
    cleanup();
    guardados = [mov(1, 'fiado', 500, 'pan', conFecha)];
    abrir();
    await escribir('5', 'pan');
    seCorta(false);
    await enviar();
    await screen.findByText(E09);
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
  });

  it('si sale de la cuenta y falla, el aviso dice qué se perdió y lleva a su cuenta (T-79)', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    const soltar = retenerRespuesta();
    seCorta(false);
    await pagar('4.50');
    await waitFor(() => expect(enviados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    soltar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo registrar el pago de Pepe PérezS/ 4.50 · Pago en efectivo',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Ver su cuenta' }));
    expect(screen.getByTestId('direccion').textContent).toBe('/clientes/7');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('T-79 también para un fiado, y si sale bien no avisa nada', async () => {
    abrir();
    await escribir('4.50', '2 leches');
    let soltar = retenerRespuesta();
    seCorta(false);
    await enviar();
    await waitFor(() => expect(enviados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    soltar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo anotar el fiado de Pepe PérezS/ 4.50 · 2 leches',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('alert')).toBeNull();

    await userEvent.click(screen.getByRole('link', { name: 'la cuenta' }));
    await escribir('6', 'queso');
    soltar = retenerRespuesta();
    await enviar();
    await waitFor(() => expect(enviados).toHaveLength(2));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    soltar();
    await waitFor(() => expect(guardados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'la cuenta' }));
    await screen.findByRole('link', { name: 'Por cobrar (1)' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Fiado anotado/)).toBeNull();
  });

  it('si sale y vuelve antes de la respuesta, no se puede registrar otra vez', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    const soltar = retenerRespuesta();
    await pagar('20');
    await waitFor(() => expect(enviados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    await userEvent.click(screen.getByRole('link', { name: 'la cuenta' }));
    await screen.findByRole('button', { name: 'Guardando…' });
    // El saldo sigue siendo el provisional
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    await userEvent.type(await campo('Monto'), '20{Enter}');
    expect((await campo('Monto')).value).toBe('');
    soltar();
    await screen.findByRole('button', { name: 'Registrar fiado' });
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    expect(enviados).toHaveLength(1);
  });

  /** Se guarda un pago de S/ 20.00, se pierde su respuesta y tampoco se puede recargar la cuenta. */
  const perderPagoDe20 = async () => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    seCorta(true);
    const levantar = cuentaCaida();
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    return { levantar, recargar: () => consultas.invalidateQueries({ queryKey: ['cuenta', 7] }) };
  };

  it.each(['6', '3'])(
    'dos pagos seguidos distintos: si la cuenta ya mostró el primero, el de S/ %s llega al servidor',
    async (segundo) => {
      const { levantar, recargar } = await perderPagoDe20();
      await userEvent.clear(await campo('Monto'));
      await userEvent.type(await campo('Monto'), segundo);
      levantar();
      await recargar();
      // El aviso habla del primero y el segundo sigue escrito
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(screen.queryByRole('alert')).toBeNull();
      expect((await campo('Monto')).value).toBe(segundo);

      await enviar('Registrar pago');
      const ventana = await screen.findByRole('dialog');
      expect(ventana.textContent).toContain('Debe S/ 6.00');
      await enviar('Sí, registrar pago');
      await screen.findByText(`Pago registrado: S/ ${segundo}.00`);
      expect(enviados.map(({ monto }) => monto)).toEqual(['20', segundo]);
      expect(screen.getByRole('link', { name: 'Pagos (3)' })).toBeTruthy();
    },
  );

  it('dos pagos seguidos iguales: si la cuenta ya mostró el primero, el segundo llega al servidor', async () => {
    guardados = [mov(1, 'fiado', 5000, 'Balón de gas')];
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    seCorta(true);
    const levantar = cuentaCaida();
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    levantar();
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByText('Pago registrado: S/ 20.00');
    // Ese pago ya está: ni error, ni «Reintentar», ni lo escrito
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect((await campo('Monto')).value).toBe('');

    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await pagar('20');
    await screen.findByRole('link', { name: 'Pagos (2)' });
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(enviados.map(({ monto }) => monto)).toEqual(['20', '20']);
    expect(guardados).toHaveLength(3);
  });

  it('dos iguales también si se sale y se vuelve a la cuenta entre uno y otro', async () => {
    guardados = [mov(1, 'fiado', 5000, 'Balón de gas')];
    abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    seCorta(true);
    const levantar = cuentaCaida();
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    levantar();
    await userEvent.click(screen.getByRole('link', { name: 'la cuenta' }));
    await screen.findByRole('link', { name: 'Pagos (1)' });
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await pagar('20');
    // «Pagos (2)» ya sale con el provisional: se espera el envío
    await waitFor(() => expect(enviados).toHaveLength(2));
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
  });

  it('si se descubre con su confirmación abierta otra vez, la cierra y solo dice que se registró', async () => {
    const { levantar, recargar } = await perderPagoDe20();
    await enviar('Registrar pago');
    await screen.findByRole('dialog');
    levantar();
    await recargar();
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/El pago no puede ser mayor/)).toBeNull();
    expect((await campo('Monto')).value).toBe('');
    expect(enviados).toHaveLength(1);
  });

  it('si el primero se descubre al confirmar otro, el aviso dice su monto y el otro se confirma de nuevo', async () => {
    const { levantar } = await perderPagoDe20();
    await userEvent.clear(await campo('Monto'));
    levantar();
    await pagar('6');
    await screen.findByText('Pago registrado: S/ 20.00 · Pago en efectivo');
    expect(enviados).toHaveLength(1);
    expect((await campo('Monto')).value).toBe('6');
    await enviar('Registrar pago');
    const ventana = await screen.findByRole('dialog');
    expect(ventana.textContent).toContain('Debe S/ 6.00 → quedará en S/ 0.00');
    await enviar('Sí, registrar pago');
    await screen.findByText('Pago registrado: S/ 6.00');
    expect(enviados.map(({ monto }) => monto)).toEqual(['20', '6']);
  });

  it('si además salió de la cuenta, avisa que el otro no se registró (T-79)', async () => {
    const { levantar } = await perderPagoDe20();
    await userEvent.clear(await campo('Monto'));
    levantar();
    const vieja = retener();
    let pedida = false;
    servidor.use(
      http.get(
        '*/api/clientes/7',
        async () => {
          pedida = true;
          await vieja.respuesta;
        },
        { once: true },
      ),
    );
    await pagar('6');
    await waitFor(() => expect(pedida).toBe(true));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    vieja.soltar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo registrar el pago de Pepe PérezS/ 6.00 · Pago en efectivo',
    );
    expect(enviados).toHaveLength(1);
  });

  it('«Reintentar» usa la deuda de ahora: si el pago ya no cabe, lo dice y no lo envía', async () => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    seCorta(false);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    // Otro equipo cobró S/ 16.00
    guardados = [...donPepe, mov(8, 'pago', 1600, 'Pago')];
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByRole('link', { name: 'Pagos (2)' });
    await reintentar();
    await screen.findByText('El pago no puede ser mayor que la deuda (S/ 10.00)');
    expect(document.activeElement).toBe(await campo('Monto'));

    expect(enviados).toHaveLength(1);
  });

  it('«Reintentar» con el monto corregido confirma con la deuda de ahora', async () => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    seCorta(false);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    guardados = [...donPepe, mov(8, 'pago', 1600, 'Pago')];
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByRole('link', { name: 'Pagos (2)' });
    await userEvent.clear(await campo('Monto'));
    await userEvent.type(await campo('Monto'), '12');
    await reintentar();
    await screen.findByText('El pago no puede ser mayor que la deuda (S/ 10.00)');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /** Sale mientras se guarda un fiado que se pierde; la cuenta queda como estaba. */
  const perderFiadoAlSalir = async () => {
    abrir();
    await escribir('4.50', '2 leches');
    const soltar = retenerRespuesta();
    seCorta(false);
    await enviar();
    await waitFor(() => expect(enviados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    soltar();
    await screen.findByRole('alert');
  };
  const verSuCuenta = () => userEvent.click(screen.getByRole('link', { name: 'Ver su cuenta' }));

  it.each(['lista', 'la cuenta'])(
    '«Ver su cuenta» desde «%s» lleva el foco al título',
    async (desde) => {
      guardados = donPepe;
      await perderFiadoAlSalir();
      await userEvent.click(screen.getByRole('link', { name: desde }));
      await verSuCuenta();
      const titulo = await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
      await waitFor(() => expect(document.activeElement).toBe(titulo));
    },
  );

  it.each(['lista', 'la cuenta'])(
    '«Ver su cuenta» desde «%s», sin movimientos, lleva el foco a Monto',
    async (desde) => {
      await perderFiadoAlSalir();
      await userEvent.click(screen.getByRole('link', { name: desde }));
      await verSuCuenta();
      const monto = await campo('Monto');
      await waitFor(() => expect(document.activeElement).toBe(monto));
    },
  );

  /** Con deuda de S/ 50.00: se guarda uno de S/ 20.00 «a cuenta», se pierde su respuesta y no se puede recargar. */
  const perderPagoACuenta = async () => {
    guardados = [mov(1, 'fiado', 5000, 'Balón de gas')];
    const consultas = abrir('/clientes/7?registrar=pago');
    await userEvent.clear(await campo('Descripción'));
    await userEvent.type(await campo('Descripción'), 'a cuenta');
    seCorta(true);
    const levantar = cuentaCaida();
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    return {
      consultas,
      levantar,
      recargar: () => consultas.invalidateQueries({ queryKey: ['cuenta', 7] }),
    };
  };
  const cambiarFecha = async () => {
    await userEvent.clear(fecha());
    await userEvent.type(fecha(), '2026-12-20T17:45');
  };
  const cambios: [string, () => Promise<unknown>, object][] = [
    [
      'el medio',
      () => userEvent.click(screen.getByRole('radio', { name: 'Yape' })),
      { medio: 'yape' },
    ],
    ['la fecha', cambiarFecha, { fechaCompra: '2026-12-20T17:45' }],
    [
      'la descripción',
      async () => userEvent.type(await campo('Descripción'), ' de ayer'),
      { descripcion: 'a cuenta de ayer' },
    ],
  ];
  const elOtroSigueYSeEnviaUnaVez = async (esperado: object) => {
    await screen.findByText('Pago registrado: S/ 20.00 · a cuenta');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(enviados).toHaveLength(1);
    expect((await campo('Monto')).value).toBe('20');
    await enviar('Registrar pago');
    const ventana = await screen.findByRole('dialog');
    expect(ventana.textContent).toContain('Debe S/ 30.00 → quedará en S/ 10.00');
    await enviar('Sí, registrar pago');
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({ monto: '20', descripcion: 'a cuenta', ...esperado });
    expect(enviados[1]).not.toHaveProperty('fechaAMano');
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
  };

  it.each(cambios)(
    'si se descubre al confirmar otro que solo cambia %s, dice cuál era y el nuevo se confirma de nuevo',
    async (_, cambiar, esperado) => {
      const { levantar } = await perderPagoACuenta();
      await cambiar();
      levantar();
      await enviar('Registrar pago');
      await enviar('Sí, registrar pago');
      await elOtroSigueYSeEnviaUnaVez(esperado);
    },
  );

  it.each(cambios)(
    'lo mismo si lo descubre una recarga con la confirmación abierta y solo cambia %s',
    async (_, cambiar, esperado) => {
      const { levantar, recargar } = await perderPagoACuenta();
      await cambiar();
      await enviar('Registrar pago');
      await screen.findByRole('dialog');
      levantar();
      await recargar();
      await elOtroSigueYSeEnviaUnaVez(esperado);
    },
  );

  it.each(cambios)(
    'lo mismo si el otro ya se confirmó y no salió porque falló mirar la cuenta, y solo cambia %s',
    async (_, cambiar, esperado) => {
      const { levantar, recargar } = await perderPagoACuenta();
      await cambiar();
      await enviar('Registrar pago');
      await enviar('Sí, registrar pago');
      await screen.findByText('No se pudo registrar el pago');
      levantar();
      await recargar();
      await elOtroSigueYSeEnviaUnaVez(esperado);
    },
  );

  it('volver a la fecha inicial, si el primero llevaba otra, también es un cambio', async () => {
    guardados = [mov(1, 'fiado', 5000, 'Balón de gas')];
    abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    const inicial = fecha().value;
    await cambiarFecha();
    seCorta(true);
    const levantar = cuentaCaida();
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    await userEvent.clear(fecha());
    await userEvent.type(fecha(), inicial);
    levantar();
    await enviar('Registrar pago');
    await enviar('Sí, registrar pago');
    await screen.findByText('Pago registrado: S/ 20.00 · Pago en efectivo');
    expect((await campo('Monto')).value).toBe('20');
  });

  it('si se descubre con su confirmación abierta y el monto todavía cabe, el foco va a Monto', async () => {
    const { levantar, recargar } = await perderPagoACuenta();
    await enviar('Registrar pago');
    await screen.findByRole('dialog');
    levantar();
    await recargar();
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await campo('Monto')).value).toBe('');
    const monto = await campo('Monto');
    await waitFor(() => expect(document.activeElement).toBe(monto));
  });

  /** Confirma el pago del formulario y sale mientras la app mira si el anterior quedó anotado. */
  const confirmarYSalir = async (levantar: () => void) => {
    levantar();
    const mirada = retener();
    let pedida = false;
    servidor.use(
      http.get(
        '*/api/clientes/7',
        async () => {
          pedida = true;
          await mirada.respuesta;
        },
        { once: true },
      ),
    );
    await enviar('Registrar pago');
    await enviar('Sí, registrar pago');
    await waitFor(() => expect(pedida).toBe(true));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    mirada.soltar();
  };

  it('fuera de la cuenta, T-79 sale también si solo cambió la fecha a mano', async () => {
    const { levantar } = await perderPagoACuenta();
    await cambiarFecha();
    await confirmarYSalir(levantar);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo registrar el pago de Pepe PérezS/ 20.00 · a cuenta',
    );
    expect(enviados).toHaveLength(1);
  });

  it('la fecha que avanza sola con el reloj no es un cambio: es el mismo pago y no sale T-79', async () => {
    const { consultas, levantar } = await perderPagoACuenta();
    const antes = fecha().value;
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5 * 60_000 });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(fecha().value).not.toBe(antes));
    await confirmarYSalir(levantar);
    await waitFor(() => expect(consultas.isMutating()).toBe(0));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(1);
  });

  /** Sale mientras se guarda un pago de S/ 20.00; se pierde la respuesta y sale T-79. */
  const perderPagoAlSalir = async (guarda: boolean) => {
    guardados = donPepe;
    const consultas = abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    const soltar = retenerRespuesta();
    seCorta(guarda);
    const levantar = cuentaCaida();
    await pagar('20');
    await waitFor(() => expect(enviados).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    soltar();
    await screen.findByText('No se pudo registrar el pago de Pepe Pérez');
    return { consultas, levantar };
  };
  const volverALaCuenta = () => userEvent.click(screen.getByRole('link', { name: 'la cuenta' }));
  const irALaLista = () => userEvent.click(screen.getByRole('link', { name: 'lista' }));
  /** T-80, en lugar del aviso que lo daba por fallido. */
  const DESCUBIERTO = 'Pago registrado: S/ 20.00 · Pago en efectivo';
  const elegirPago = async () =>
    userEvent.click(await screen.findByRole('radio', { name: 'Pago' }));

  it('T-79 se cambia por T-80 cuando la cuenta ya muestra ese pago', async () => {
    const { levantar } = await perderPagoAlSalir(true);
    levantar();
    await volverALaCuenta();
    await screen.findByRole('link', { name: 'Pagos (2)' });
    await screen.findByText(DESCUBIERTO);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(1);
  });

  it('T-79 se queda si la cuenta no muestra ese pago', async () => {
    const { consultas, levantar } = await perderPagoAlSalir(false);
    levantar();
    await volverALaCuenta();
    await campo('Monto');
    await waitFor(() => expect(consultas.isFetching()).toBe(0));
    expect(consultas.getQueryState(['cuenta', 7])?.status).toBe('success');
    expect(screen.getByRole('alert').textContent).toContain('No se pudo registrar el pago');
  });

  it('solo se quita el T-79 de ese pago: el de otro se queda', async () => {
    const { levantar } = await perderPagoAlSalir(true);
    // Otro pago, que tampoco sale: aún no se puede mirar la cuenta
    await volverALaCuenta();
    await userEvent.click(await screen.findByRole('radio', { name: 'Pago' }));
    const mirada = retener();
    let pedida = false;
    servidor.use(
      http.get(
        '*/api/clientes/7',
        async () => {
          pedida = true;
          await mirada.respuesta;
          return HttpResponse.error();
        },
        { once: true },
      ),
    );
    await pagar('6');
    await waitFor(() => expect(pedida).toBe(true));
    await userEvent.click(screen.getByRole('link', { name: 'lista' }));
    mirada.soltar();
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));

    levantar();
    await volverALaCuenta();
    await screen.findByRole('link', { name: 'Pagos (2)' });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.getByRole('alert').textContent).toContain('S/ 6.00');
    expect(enviados).toHaveLength(1);
  });

  it('al volver, si la recarga lo descubre con la confirmación de otro abierta, dice cuál era', async () => {
    const { consultas, levantar } = await perderPagoAlSalir(true);
    await volverALaCuenta();
    await userEvent.click(await screen.findByRole('radio', { name: 'Pago' }));
    await userEvent.type(await campo('Monto'), '6');
    await enviar('Registrar pago');
    await screen.findByRole('dialog');
    levantar();
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByText('Pago registrado: S/ 20.00 · Pago en efectivo');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await campo('Monto')).value).toBe('6');
    expect(enviados).toHaveLength(1);
  });

  it('T-79 también se quita si el pago se descubre al confirmar otro', async () => {
    const { levantar } = await perderPagoAlSalir(true);
    await volverALaCuenta();
    await userEvent.click(await screen.findByRole('radio', { name: 'Pago' }));
    // La recarga al volver falló: se descubre recién al confirmar
    await waitFor(() => expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy());
    levantar();
    await pagar('6');
    await screen.findByText('Pago registrado: S/ 20.00 · Pago en efectivo');
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await campo('Monto')).value).toBe('6');
  });

  it('T-79 se quita al anotar ese mismo pago con éxito, y no se envía de más', async () => {
    const { levantar } = await perderPagoAlSalir(false);
    levantar();
    await volverALaCuenta();
    await elegirPago();
    await pagar('20');
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(2);
    expect(guardados).toHaveLength(donPepe.length + 1);
  });

  it('T-79 se queda si lo que se anota es otro pago', async () => {
    const { levantar } = await perderPagoAlSalir(false);
    levantar();
    await volverALaCuenta();
    await elegirPago();
    await pagar('6');
    await screen.findByText('Pago registrado: S/ 6.00');
    expect(screen.getByRole('alert').textContent).toContain('S/ 20.00');
  });

  it('T-79 también se quita si el API lo había rechazado y después se anota', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    await campo('Monto');
    const soltar = retenerRespuesta();
    servidor.use(
      http.post(
        rutaPost,
        async () => {
          await respuesta;
          return fallo500();
        },
        { once: true },
      ),
    );
    await pagar('20');
    await irALaLista();
    soltar();
    await screen.findByText('No se pudo registrar el pago de Pepe Pérez');
    await volverALaCuenta();
    await elegirPago();
    await pagar('20');
    await screen.findByText('Pago registrado: S/ 20.00');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(1);
  });

  it('T-79 se quita si el segundo envío pierde la respuesta y se descubre enseguida', async () => {
    const { levantar } = await perderPagoAlSalir(false);
    levantar();
    await volverALaCuenta();
    await elegirPago();
    seCorta(true);
    await pagar('20');
    await screen.findByText(DESCUBIERTO);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(2);
    expect(guardados).toHaveLength(donPepe.length + 1);
  });

  it('T-79 se quita si el segundo envío pierde la respuesta y lo descubre una recarga', async () => {
    const { consultas, levantar } = await perderPagoAlSalir(false);
    levantar();
    await volverALaCuenta();
    await elegirPago();
    // La mirada de antes de enviar responde; desde que se envía, la cuenta no se puede pedir
    let caida = true;
    servidor.use(
      http.get('*/api/clientes/7', () =>
        caida && enviados.length === 2 ? HttpResponse.error() : undefined,
      ),
    );
    seCorta(true);
    await pagar('20');
    await screen.findByText('No se pudo registrar el pago');
    expect(enviados).toHaveLength(2);
    caida = false;
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByText(DESCUBIERTO);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(guardados).toHaveLength(donPepe.length + 1);
  });

  it('si el error se vio dentro de la cuenta antes de salir, al volver sale T-80', async () => {
    const { levantar } = await perderPagoDe20();
    await irALaLista();
    expect(screen.queryByRole('alert')).toBeNull();
    levantar();
    await volverALaCuenta();
    await screen.findByText(DESCUBIERTO);
    expect(enviados).toHaveLength(1);
  });

  it('si al volver también falla un fiado, T-80 dice cuál era el pago y el fiado sigue escrito', async () => {
    const { levantar, recargar } = await perderPagoDe20();
    await irALaLista();
    await volverALaCuenta();
    await escribir('5', 'pan');
    await enviar();
    await screen.findByText(E09);
    levantar();
    await recargar();
    await screen.findByText(DESCUBIERTO);
    expect((await campo('Monto')).value).toBe('5');
    expect((await campo('Descripción')).value).toBe('pan');
    expect(enviados).toHaveLength(1);
  });

  it('si la cuenta ya muestra un fiado dado por fallido, al volver sale «Fiado anotado»', async () => {
    abrir();
    await escribir('4.50', '2 leches');
    const soltar = retenerRespuesta();
    seCorta(true);
    const levantar = cuentaCaida();
    await enviar();
    await waitFor(() => expect(enviados).toHaveLength(1));
    await irALaLista();
    soltar();
    await screen.findByText('No se pudo anotar el fiado de Pepe Pérez');
    levantar();
    await volverALaCuenta();
    await screen.findByText('Fiado anotado: S/ 4.50');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
    expect(enviados).toHaveLength(1);
  });

  it('si al volver ya se había escrito ese mismo pago, T-80 y el formulario queda limpio', async () => {
    const { consultas, levantar } = await perderPagoAlSalir(true);
    await volverALaCuenta();
    await elegirPago();
    await userEvent.type(await campo('Monto'), '20');
    levantar();
    await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
    await screen.findByText(DESCUBIERTO);
    expect((await campo('Monto')).value).toBe('');
    expect(enviados).toHaveLength(1);
  });

  it('si se descubre otra vez fuera de la cuenta, T-80 reemplaza a T-79 ahí mismo', async () => {
    const { levantar } = await perderPagoAlSalir(true);
    await volverALaCuenta();
    await elegirPago();
    await userEvent.type(await campo('Monto'), '20');
    await confirmarYSalir(levantar);
    await screen.findByText(DESCUBIERTO);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByText(/Pago registrado/)).toHaveLength(1);
    expect(enviados).toHaveLength(1);
  });

  it('«Reintentar» con un monto que no es válido muestra su mensaje y no envía', async () => {
    guardados = donPepe;
    abrir('/clientes/7?registrar=pago');
    seCorta(false);
    await pagar('20.05');
    await screen.findByText('No se pudo registrar el pago');
    await userEvent.clear(await campo('Monto'));
    await userEvent.type(await campo('Monto'), '20.005');
    await reintentar();
    await screen.findByText('Usa como máximo 2 decimales');
    expect(screen.queryByRole('dialog')).toBeNull();
    const monto = await campo('Monto');
    await waitFor(() => expect(document.activeElement).toBe(monto));
    expect(monto.value).toBe('20.005');
    expect(enviados).toHaveLength(1);
  });

  it.each(['en la misma visita', 'al salir y volver'])(
    'si se descubre con su confirmación abierta, «Sí» en ese instante no lo envía otra vez (%s)',
    async (visita) => {
      // Con deuda de sobra: el segundo pago también cabría
      const { consultas, levantar } = await perderPagoACuenta();
      if (visita === 'al salir y volver') {
        await irALaLista();
        await volverALaCuenta();
        await elegirPago();
        await userEvent.clear(await campo('Descripción'));
        await userEvent.type(await campo('Descripción'), 'a cuenta');
        await userEvent.type(await campo('Monto'), '20');
      }
      await enviar('Registrar pago');
      await screen.findByRole('dialog');
      const boton = screen.getByRole('button', { name: 'Sí, registrar pago' });
      let seVeia: boolean | undefined;
      alAvisar = () => {
        alAvisar = undefined;
        seVeia = boton.isConnected;
        boton.click();
      };
      levantar();
      await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
      await screen.findByText(/^Pago registrado: S\/ 20\.00/);
      expect(seVeia).toBe(true);
      await waitFor(() => expect(consultas.isMutating() + consultas.isFetching()).toBe(0));
      expect(enviados).toHaveLength(1);
      expect(guardados).toHaveLength(2);
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it('si falla un pago y se descubre al enviar después un fiado, T-80 dice cuál era', async () => {
    const { levantar } = await perderPagoDe20();
    await userEvent.click(screen.getByRole('radio', { name: 'Fiado' }));
    await userEvent.clear(await campo('Monto'));
    levantar();
    await escribir('5', 'pan');
    await enviar();
    await screen.findByText(DESCUBIERTO);
    expect((await campo('Monto')).value).toBe('5');
    expect((await campo('Descripción')).value).toBe('pan');
    expect(enviados).toHaveLength(1);
  });

  describe('un 500 puede haberse guardado', () => {
    /** El movimiento del último envío aparece después de haber respondido 500 (el corte cayó en el COMMIT). */
    const seGuardaTarde = () => {
      const cuerpo = enviados.at(-1) as Record<string, string>;
      guardados = [
        ...guardados,
        mov(
          guardados.length + 1,
          cuerpo.tipo === 'pago' ? 'pago' : 'fiado',
          Number(cuerpo.monto) * 100,
          String(cuerpo.descripcion),
          {
            medio: cuerpo.tipo === 'pago' ? 'efectivo' : null,
            fechaCompra: new Date(`${cuerpo.fechaCompra}:00-05:00`).toISOString(),
          },
        ),
      ];
    };
    const abrirEnPago = async (movimientos: MovimientoAnotado[]) => {
      guardados = movimientos;
      const consultas = abrir('/clientes/7?registrar=pago');
      await campo('Monto');
      return consultas;
    };
    const FALLO = 'No se pudo registrar el pago';
    const quieta = (consultas: QueryClient) =>
      waitFor(() => expect(consultas.isMutating() + consultas.isFetching()).toBe(0));

    it('un pago con 500 que sí se guardó es un éxito y no se envía otra vez', async () => {
      await abrirEnPago(donPepe);
      seCorta(true, fallo500);
      await pagar('20');
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(screen.queryByRole('alert')).toBeNull();
      expect((await campo('Monto')).value).toBe('');
      expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
      expect(enviados).toHaveLength(1);
    });

    it('un fiado con 500 que sí se guardó, también', async () => {
      abrir();
      await escribir('5', 'pan');
      seCorta(true, fallo500);
      await enviar();
      await screen.findByText('Fiado anotado: S/ 5.00');
      expect(screen.getByRole('link', { name: 'Por cobrar (1)' })).toBeTruthy();
      expect(enviados).toHaveLength(1);
    });

    it('si no se guardó, sale el error y «Reintentar» lo registra una sola vez', async () => {
      await abrirEnPago(donPepe);
      seCorta(false, fallo500);
      await pagar('20');
      await screen.findByText(FALLO);
      expect((await campo('Monto')).value).toBe('20');
      await reintentar();
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(enviados).toHaveLength(2);
      expect(guardados).toHaveLength(donPepe.length + 1);
    });

    it('si tampoco se puede mirar, «Reintentar» primero vuelve a mirar', async () => {
      await abrirEnPago(donPepe);
      seCorta(true, fallo500);
      const levantar = cuentaCaida();
      await pagar('20');
      await screen.findByText(FALLO);
      levantar();
      await reintentar();
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(enviados).toHaveLength(1);
      expect(guardados).toHaveLength(donPepe.length + 1);
    });

    it.each(['una recarga', '«Reintentar»'])(
      'si se guarda después de mirar, lo descubre %s y no se envía otra vez',
      async (como) => {
        const consultas = await abrirEnPago(donPepe);
        seCorta(false, fallo500);
        await pagar('20');
        await screen.findByText(FALLO);
        await quieta(consultas);
        seGuardaTarde();
        if (como === 'una recarga') await consultas.invalidateQueries({ queryKey: ['cuenta', 7] });
        else await reintentar();
        await screen.findByText('Pago registrado: S/ 20.00');
        await quieta(consultas);
        expect(screen.queryByRole('alert')).toBeNull();
        expect((await campo('Monto')).value).toBe('');
        expect(enviados).toHaveLength(1);
        expect(guardados).toHaveLength(donPepe.length + 1);
      },
    );

    it('uno igual de antes no cuenta, y dos iguales a propósito son dos', async () => {
      const deuda = [mov(1, 'fiado', 5000, 'Balón de gas')];
      const consultas = await abrirEnPago(deuda);
      await pagar('10');
      await screen.findByText('Pago registrado: S/ 10.00');
      await quieta(consultas);
      await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
      seCorta(false, fallo500);
      await pagar('10');
      await screen.findByText(FALLO);
      expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy();
      await reintentar();
      await screen.findByRole('link', { name: 'Pagos (2)' });
      await screen.findByText('Pago registrado: S/ 10.00');
      expect(enviados).toHaveLength(3);
      expect(guardados).toHaveLength(3);
    });

    describe('mira la cuenta cuando termina lo que se está guardando', () => {
      /** Lo que hace el API con `?esperar=1`; sin él, la cuenta responde como está. */
      const alEsperar = (responder: () => Response | undefined) =>
        servidor.use(
          http.get('*/api/clientes/7', ({ request }) =>
            new URL(request.url).searchParams.get('esperar') === '1' ? responder() : undefined,
          ),
        );
      const CASOS = [
        {
          que: 'pago',
          enviarlo: async () => {
            await abrirEnPago(donPepe);
            seCorta(false, fallo500);
            await pagar('20');
          },
          exito: 'Pago registrado: S/ 20.00',
          error: FALLO,
          monto: '20',
        },
        {
          que: 'fiado',
          enviarlo: async () => {
            guardados = donPepe;
            abrir();
            await escribir('5', 'pan');
            seCorta(false, fallo500);
            await enviar();
          },
          exito: 'Fiado anotado: S/ 5.00',
          error: E09,
          monto: '5',
        },
      ];

      it.each(CASOS)('$que: tras el 500, no sale el error', async ({ enviarlo, exito }) => {
        alEsperar(() => void seGuardaTarde());
        await enviarlo();
        await screen.findByText(exito);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(enviados).toHaveLength(1);
        expect(guardados).toHaveLength(donPepe.length + 1);
      });

      it.each(CASOS)(
        '$que: antes de cada «Reintentar»; si no se puede mirar, no envía y conserva lo escrito',
        async ({ enviarlo, exito, error, monto }) => {
          let miradas = 0;
          alEsperar(() => {
            miradas++;
            return fallo500();
          });
          await enviarlo();
          for (const veces of [1, 2]) {
            await screen.findByText(error);
            expect(miradas).toBe(veces);
            expect((await campo('Monto')).value).toBe(monto);
            await reintentar();
            await waitFor(() => expect(miradas).toBe(veces + 1));
          }
          await screen.findByText(error);
          expect(enviados).toHaveLength(1);

          alEsperar(() => void seGuardaTarde());
          await reintentar();
          await screen.findByText(exito);
          expect(enviados).toHaveLength(1);
          expect(guardados).toHaveLength(donPepe.length + 1);
        },
      );

      it('si no hay nada en duda, la cuenta se pide como siempre', async () => {
        const esperar = vi.fn(() => undefined);
        alEsperar(esperar);
        const consultas = await abrirEnPago(donPepe);
        await pagar('20');
        await screen.findByText('Pago registrado: S/ 20.00');
        await quieta(consultas);
        expect(esperar).not.toHaveBeenCalled();
      });
    });

    it('si el primero termina de guardarse y el segundo recibe 409, sale T-80 y no el rechazo', async () => {
      const mensaje = 'El pago no puede ser mayor que la deuda (S/ 0.00)';
      await abrirEnPago([mov(1, 'fiado', 2000, 'Arroz')]);
      seCorta(false, fallo500);
      await pagar('20');
      await screen.findByText(FALLO);
      seCorta(false, () => {
        // El segundo esperó a que terminara el primero
        seGuardaTarde();
        return HttpResponse.json(
          { error: { codigo: 'PAGO_MAYOR_DEUDA', mensaje } },
          { status: 409 },
        );
      });
      await reintentar();
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(screen.queryByText(mensaje)).toBeNull();
      expect((await campo('Monto')).value).toBe('');
      expect(screen.getByText('Al día')).toBeTruthy();
      expect(guardados).toHaveLength(2);
    });

    it('si el segundo recibe 409 y el primero no se guardó, sale el rechazo', async () => {
      const mensaje = 'El pago no puede ser mayor que la deuda (S/ 10.00)';
      await abrirEnPago(donPepe);
      seCorta(false, fallo500);
      await pagar('20');
      await screen.findByText(FALLO);
      seCorta(false, () =>
        HttpResponse.json({ error: { codigo: 'PAGO_MAYOR_DEUDA', mensaje } }, { status: 409 }),
      );
      await reintentar();
      await screen.findByText(mensaje);
      expect((await campo('Monto')).value).toBe('20');
      expect(guardados).toHaveLength(donPepe.length);
    });

    it('dos fallos seguidos con cambio de minuto: descubre el primero y no lo duplica', async () => {
      const consultas = await abrirEnPago(donPepe);
      seCorta(false, fallo500);
      await pagar('20');
      await screen.findByText(FALLO);
      const primero = enviados[0];
      const antes = fecha().value;
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
      document.dispatchEvent(new Event('visibilitychange'));
      await waitFor(() => expect(fecha().value).not.toBe(antes));

      // Con el botón del formulario: «Reintentar» repite la fecha de antes
      seCorta(false, fallo500);
      await enviar('Registrar pago');
      await userEvent.click(await screen.findByRole('button', { name: 'Sí, registrar pago' }));
      await waitFor(() => expect(enviados).toHaveLength(2));
      await screen.findByText(FALLO);
      await quieta(consultas);
      expect(enviados[1]?.fechaCompra).not.toBe(primero?.fechaCompra);

      enviados.push(primero ?? {});
      seGuardaTarde();
      enviados.pop();
      await reintentar();
      await screen.findByText('Pago registrado: S/ 20.00');
      expect(enviados).toHaveLength(2);
      expect(guardados).toHaveLength(donPepe.length + 1);
    });

    it('un 409 no se guardó: no hay nada que reintentar', async () => {
      await abrirEnPago(donPepe);
      const mensaje = 'El pago no puede ser mayor que la deuda (S/ 10.00)';
      seCorta(false, () =>
        HttpResponse.json({ error: { codigo: 'PAGO_MAYOR_DEUDA', mensaje } }, { status: 409 }),
      );
      await pagar('20');
      await screen.findByText(mensaje);
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    });
  });
});
