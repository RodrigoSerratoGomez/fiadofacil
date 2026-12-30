// @vitest-environment jsdom
import { calcularCuenta, cambioFiado } from '@fiadofacil/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MovimientoAnotado } from '../../api';
import { AvisosFlotantes, ProveedorAvisos } from '../../app/AvisosFlotantes';
import { retener } from '../../pruebas/retener';
import '../../pruebas/ventanas';
import { CuentaCliente } from './CuentaCliente';

const cliente = {
  id: 7,
  nombre: 'Pepe Pérez',
  celular: '987654321',
  creadoEn: '2026-11-12T15:00:00Z',
};
const EN = '2026-12-27T19:35:00.000Z';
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
  // Con segundos, que el campo de la fecha no muestra
  fechaCompra: '2026-12-15T19:35:27.000Z',
  registradoEn: '2026-12-15T19:40:00.000Z',
  anulado: null,
  cambios: [],
  ...extra,
});
const anulado = { en: EN, motivo: 'se anotó dos veces' };
/** Arroz pagado, Balón parcial y Pan pendiente. */
const donPepe = [
  mov(1, 'fiado', 1000, 'Arroz'),
  mov(2, 'fiado', 2500, 'Balón de gas'),
  mov(3, 'pago', 1500, 'Pago por Yape'),
  mov(4, 'fiado', 600, 'Pan'),
];

let guardados: MovimientoAnotado[] = [];
let enviados: unknown[] = [];
let respuesta: Promise<void> | undefined;
/** La próxima corrección se guarda, pero su respuesta se pierde. */
let perder = false;
const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterAll(() => servidor.close());
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});

const E05 = 'Este movimiento ya está anulado';
const E09 = 'Algo falló de nuestro lado. Inténtalo otra vez';
const rechazo = (status: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ error: { codigo, mensaje, campos: {} } }, { status });
const noExiste = () => rechazo(404, 'NO_EXISTE', 'No encontramos este movimiento');
const guardar = (id: number, cambio: (m: MovimientoAnotado) => MovimientoAnotado) => {
  guardados = guardados.map((m) => (m.id === id ? cambio(m) : m));
  const movimiento = calcularCuenta(guardados).movimientos.find((m) => m.id === id);
  if (perder) {
    perder = false;
    return HttpResponse.error();
  }
  return HttpResponse.json({ movimiento });
};
beforeEach(() => {
  guardados = donPepe;
  enviados = [];
  respuesta = undefined;
  perder = false;
  servidor.use(
    http.get('*/api/clientes/7', () =>
      HttpResponse.json({ cliente, ...calcularCuenta(guardados) }),
    ),
    // Como el API: valida con el mismo esquema, guarda solo lo distinto, con una entrada por campo
    // (RN-18), y si no hay nada distinto responde 400 (E2.6 §3)
    http.patch('*/api/movimientos/:id', async ({ request, params }) => {
      const cuerpo = await request.json();
      enviados.push(cuerpo);
      await respuesta;
      const { motivo = null, monto, descripcion, fechaCompra } = cambioFiado.parse(cuerpo);
      const id = Number(params.id);
      const actual = guardados.find((m) => m.id === id);
      if (!actual) return noExiste();
      const cambios = [...actual.cambios];
      const nuevo = { ...actual, cambios };
      if (monto !== undefined && monto !== actual.monto) {
        cambios.push({ campo: 'monto', anterior: actual.monto, nuevo: monto, motivo, en: EN });
        nuevo.monto = monto;
      }
      if (descripcion !== undefined && descripcion !== actual.descripcion) {
        const { descripcion: anterior } = actual;
        cambios.push({ campo: 'descripcion', anterior, nuevo: descripcion, motivo, en: EN });
        nuevo.descripcion = descripcion;
      }
      const iso = fechaCompra?.toISOString();
      if (iso !== undefined && iso !== actual.fechaCompra) {
        const { fechaCompra: anterior } = actual;
        cambios.push({ campo: 'fechaCompra', anterior, nuevo: iso, motivo, en: EN });
        nuevo.fechaCompra = iso;
      }
      if (cambios.length === actual.cambios.length)
        return rechazo(400, 'DATOS_INVALIDOS', 'Revisa los datos marcados');
      return guardar(id, () => nuevo);
    }),
    http.post('*/api/movimientos/:id/anulacion', async ({ request, params }) => {
      const cuerpo = (await request.json()) as { motivo: string };
      enviados.push(cuerpo);
      await respuesta;
      const id = Number(params.id);
      if (guardados.find((m) => m.id === id)?.anulado) return rechazo(409, 'ANULADO', E05);
      return guardar(id, (m) => ({ ...m, anulado: { en: EN, ...cuerpo } }));
    }),
  );
});

const responde = (status: number, error: object) => {
  const resolver = () => HttpResponse.json({ error }, { status });
  servidor.use(
    http.patch('*/api/movimientos/:id', resolver),
    http.post('*/api/movimientos/:id/anulacion', resolver),
  );
};
const sinRecarga = () =>
  servidor.use(http.get('*/api/clientes/7', () => new HttpResponse(null, { status: 502 })));
const conRecarga = () =>
  servidor.use(
    http.get('*/api/clientes/7', () =>
      HttpResponse.json({ cliente, ...calcularCuenta(guardados) }),
    ),
  );
/** Otro equipo cambia un movimiento. */
const enOtroEquipo = (id: number, cambio: Partial<MovimientoAnotado>) => {
  guardados = guardados.map((m) => (m.id === id ? { ...m, ...cambio } : m));
};

const abrir = async (vista = 'por-cobrar') => {
  const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={consultas}>
      <MemoryRouter initialEntries={[`/clientes/7?vista=${vista}`]}>
        <ProveedorAvisos>
          <AvisosFlotantes />
          <Link to="/clientes">lista</Link>
          <Routes>
            <Route path="/clientes" element={<h1 tabIndex={-1}>Mis clientes</h1>} />
            <Route path="/clientes/:id" element={<CuentaCliente />} />
          </Routes>
        </ProveedorAvisos>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
  return consultas;
};
const boton = (name: string | RegExp) => screen.getByRole('button', { name });
const pulsar = (name: string | RegExp) => userEvent.click(boton(name));
const ventana = () => within(screen.getByRole('dialog'));
const enVentana = (name: string) => ventana().getByLabelText<HTMLInputElement>(name);
const cambiar = async (name: string, texto: string) => {
  await userEvent.clear(enVentana(name));
  if (texto) await userEvent.type(enVentana(name), texto);
};
const guardarCambios = () =>
  ventana().getByRole<HTMLButtonElement>('button', { name: 'Guardar cambios' });
const cerrada = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const tarjeta = (titulo: string) => {
  const li = screen.getByRole('heading', { level: 2, name: titulo }).closest('li');
  if (!li) throw new Error(`Sin tarjeta: ${titulo}`);
  return li;
};
const botonesDe = (titulo: string) =>
  within(tarjeta(titulo))
    .queryAllByRole('button')
    .map((b) => b.textContent);
const pestana = () => screen.getByRole('link', { current: 'page' });
/** Con la fecha en que se anotó, no la de la compra (14:35). */
const EDITAR = 'Editar: Pan, S/ 6.00, 15/12 14:40';
const recargar = (consultas: QueryClient) =>
  act(() => consultas.invalidateQueries({ queryKey: ['cuenta', 7] }));

describe('Los botones de cada tarjeta (E2.3 §3)', () => {
  it('pendiente: Editar y Anular; parcial: ninguno y la nota; pago: Anular; pagado y anulado: ninguno', async () => {
    guardados = [
      ...donPepe,
      mov(5, 'fiado', 400, 'Gaseosa', { anulado }),
      mov(6, 'pago', 200, 'Vuelto', { anulado, medio: 'plin' }),
    ];
    await abrir('todo');
    expect(botonesDe('Pan')).toEqual(['Editar', 'Anular']);
    expect(botonesDe('Balón de gas')).toEqual([]);
    const nota = 'Este fiado ya recibió pagos y no se puede modificar';
    expect(within(tarjeta('Balón de gas')).getByText(nota)).toBeTruthy();
    expect(screen.getAllByText(nota)).toHaveLength(1);
    expect(botonesDe('Pago por Yape')).toEqual(['Anular']);
    expect(botonesDe('Arroz')).toEqual([]);
    expect(botonesDe('Fiado · Gaseosa')).toEqual([]);
    expect(botonesDe('Pago · Vuelto')).toEqual([]);
    // El pago anulado conserva su medio (HU-05)
    expect(within(tarjeta('Pago · Vuelto')).getByText('Plin')).toBeTruthy();
  });

  it('«Ver cambios» sale en todo fiado editado, también pagado, parcial o anulado', async () => {
    const cambios: MovimientoAnotado['cambios'] = [
      { campo: 'monto', anterior: 500, nuevo: 600, motivo: null, en: EN },
      { campo: 'descripcion', anterior: 'x', nuevo: 'y', motivo: null, en: EN },
    ];
    guardados = [
      ...donPepe.map((m) => (m.tipo === 'fiado' ? { ...m, cambios } : m)),
      mov(5, 'fiado', 400, 'Gaseosa', { anulado, cambios }),
    ];
    await abrir('todo');
    for (const titulo of ['Arroz', 'Balón de gas', 'Fiado · Gaseosa'])
      expect(botonesDe(titulo)).toEqual(['Ver cambios (2)']);
    expect(botonesDe('Pan')).toEqual(['Ver cambios (2)', 'Editar', 'Anular']);
  });

  it('cada botón dice de qué movimiento es', async () => {
    guardados = [...donPepe, mov(5, 'fiado', 700, 'Pan')];
    await abrir('todo');
    const nombres = screen
      .getAllByRole('button', { name: /^(Editar|Anular): / })
      .map((b) => b.getAttribute('aria-label'));
    expect(nombres).toHaveLength(5);
    expect(new Set(nombres).size).toBe(5);
    expect(nombres).toContain(EDITAR);
    expect(nombres).toContain('Anular: Pan, S/ 6.00, 15/12 14:40');
  });

  it('la etiqueta lleva la fecha de anotado en hora de Perú, también en «Ver cambios»', async () => {
    guardados = [
      mov(1, 'fiado', 600, 'Pan', {
        registradoEn: '2026-12-16T03:10:00.000Z',
        cambios: [{ campo: 'monto', anterior: 500, nuevo: 600, motivo: null, en: EN }],
      }),
    ];
    await abrir();
    for (const texto of ['Editar', 'Anular', 'Ver cambios (1)'])
      expect(boton(`${texto}: Pan, S/ 6.00, 15/12 22:10`)).toBeTruthy();
  });

  it('un pago que todavía se está guardando no se puede anular', async () => {
    const { respuesta: sinSoltar, soltar } = retener();
    servidor.use(
      http.post('*/api/clientes/7/movimientos', async () => {
        await sinSoltar;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await abrir('pagos');
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Monto' }), '2');
    await pulsar('Registrar pago');
    await pulsar('Sí, registrar pago');
    await screen.findByRole('link', { name: 'Pagos (2)' });
    expect(screen.getAllByRole('button', { name: /^Anular/ })).toHaveLength(1);
    soltar();
    await screen.findByRole('link', { name: 'Pagos (1)' });
  });
});

describe('Editar fiado (HU-06)', () => {
  it('A-04: guarda, el saldo cambia y queda en «Ver cambios»', async () => {
    await abrir();
    await pulsar(EDITAR);
    expect(screen.getByRole('dialog', { name: 'Editar fiado' })).toBeTruthy();
    expect(document.activeElement).toBe(enVentana('Monto'));
    expect(enVentana('Monto').value).toBe('6.00');
    expect(enVentana('Fecha de la compra').value).toBe('2026-12-15T14:35');

    await cambiar('Monto', '8.5');
    await cambiar('Motivo (opcional)', 'precio mal anotado{Enter}');
    await cerrada();
    // La fecha y la descripción no se tocaron: no se envían
    expect(enviados).toEqual([{ monto: '8.5', motivo: 'precio mal anotado' }]);
    expect(screen.getByText('S/ 28.50')).toBeTruthy();
    expect(document.activeElement).toBe(boton('Editar: Pan, S/ 8.50, 15/12 14:40'));

    await pulsar(/^Ver cambios \(1\)/);
    const cambios = screen.getByRole('dialog', { name: 'Cambios del fiado' });
    expect(within(cambios).getByRole('listitem').textContent).toBe(
      '27/12 14:35Monto: S/ 6.00 → S/ 8.50Motivo: precio mal anotado',
    );
    expect(document.activeElement?.textContent).toBe('Cerrar');
    await userEvent.keyboard('{Enter}');
    await cerrada();
    expect(document.activeElement).toBe(boton(/^Ver cambios \(1\)/));
  });

  it('la descripción y la fecha también, con su formato en el historial', async () => {
    await abrir();
    await pulsar(EDITAR);
    await cambiar('Descripción', 'Pan francés');
    fireEvent.change(enVentana('Fecha de la compra'), { target: { value: '2026-12-14T09:05' } });
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ descripcion: 'Pan francés', fechaCompra: '2026-12-14T09:05' }]);
    await pulsar(/^Ver cambios \(2\)/);
    expect(
      ventana()
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '27/12 14:35Descripción: Pan → Pan francés',
      '27/12 14:35Fecha de la compra: 15/12/2026 14:35 → 14/12/2026 09:05',
    ]);
  });

  it('«Guardar cambios» está desactivado mientras no cambien el monto, la descripción o la fecha', async () => {
    await abrir();
    await pulsar(EDITAR);
    expect(guardarCambios().disabled).toBe(true);
    await cambiar('Motivo (opcional)', 'a'.repeat(121));
    expect(guardarCambios().disabled).toBe(true);
    await cambiar('Monto', '6');
    await cambiar('Descripción', ' Pan ');
    expect(guardarCambios().disabled).toBe(true);
    await cambiar('Descripción', 'Pan de molde');
    expect(guardarCambios().disabled).toBe(false);
    await cambiar('Descripción', 'Pan');
    expect(guardarCambios().disabled).toBe(true);
  });

  it.each([
    ['Monto', '', 'El monto debe ser mayor que 0'],
    ['Monto', '10000.01', 'El monto no puede pasar de S/ 10,000.00'],
    ['Monto', '1.005', 'Usa como máximo 2 decimales'],
    ['Monto', '12,50', 'Escribe el monto solo con números y punto, como 12.50'],
    ['Descripción', '', 'Escribe una descripción'],
    ['Descripción', 'a'.repeat(121), 'La descripción puede tener hasta 120 letras'],
    ['Fecha de la compra', '', 'Elige la fecha de la compra'],
    ['Fecha de la compra', '2099-01-01T10:00', 'La fecha no puede ser futura'],
  ])('%s «%s»: %s, junto al campo y con el foco ahí', async (name, value, mensaje) => {
    await abrir();
    await pulsar(EDITAR);
    fireEvent.change(enVentana(name), { target: { value } });
    await userEvent.click(guardarCambios());
    expect((await ventana().findByRole('alert')).textContent).toBe(mensaje);
    expect(enVentana(name).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(enVentana(name));
    expect(enviados).toEqual([]);
  });

  it('un motivo de más de 120 letras lo dice (V-11)', async () => {
    await abrir();
    await pulsar(EDITAR);
    await cambiar('Monto', '8');
    fireEvent.change(enVentana('Motivo (opcional)'), { target: { value: 'a'.repeat(121) } });
    await userEvent.click(guardarCambios());
    await ventana().findByText('El motivo puede tener hasta 120 letras');
    expect(enviados).toEqual([]);
  });

  it('un mensaje del API va junto a su campo', async () => {
    const campos = { fechaCompra: 'La fecha no puede ser futura' };
    responde(400, { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados', campos });
    await abrir();
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByText('La fecha no puede ser futura');
    expect(document.activeElement).toBe(enVentana('Fecha de la compra'));
    expect(ventana().queryByText('Revisa los datos marcados')).toBeNull();
  });

  it('no es optimista: mientras guarda no se cierra, no se repite y el saldo no cambia', async () => {
    const retenida = retener();
    respuesta = retenida.respuesta;
    await abrir();
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}{Enter}');
    await ventana().findByRole('button', { name: 'Guardando…' });
    expect(enVentana('Monto').readOnly).toBe(true);
    expect(fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))).toBe(
      false,
    );
    expect(screen.getByText('S/ 26.00')).toBeTruthy();
    retenida.soltar();
    await cerrada();
    expect(enviados).toHaveLength(1);
    expect(screen.getByText('S/ 28.00')).toBeTruthy();
  });

  it('lo guardado se ve aunque falle la recarga', async () => {
    await abrir();
    sinRecarga();
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await cerrada();
    expect(screen.getByText('S/ 28.00')).toBeTruthy();
    expect(within(tarjeta('Pan')).getByText('S/ 8.00')).toBeTruthy();
  });

  it('409: si ya recibió pagos en otra parte, lo dice, recarga la cuenta y el foco no se pierde', async () => {
    const mensaje = 'Este fiado ya recibió pagos y no se puede modificar';
    await abrir();
    await pulsar(EDITAR);
    guardados = [...donPepe, mov(5, 'pago', 2200, 'Pago por Plin')];
    responde(409, { codigo: 'FIADO_CON_PAGOS', mensaje });
    await cambiar('Monto', '8{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(mensaje);
    await screen.findByText('S/ 4.00');
    // La ventana sigue, con su mensaje y lo escrito
    expect(ventana().getByRole('alert').textContent).toBe(mensaje);
    expect(enVentana('Monto').value).toBe('8');
    expect(botonesDe('Pan')).toEqual([]);
    await userEvent.click(ventana().getByRole('button', { name: 'Cerrar' }));
    await cerrada();
    expect(document.activeElement).toBe(pestana());
  });
});

describe('Anular (HU-07)', () => {
  it('A-05: sin motivo no se envía y lo dice (V-10); con más de 120 letras, también (V-11)', async () => {
    await abrir('pagos');
    await pulsar(/^Anular/);
    expect(document.activeElement).toBe(enVentana('Motivo'));
    await userEvent.type(enVentana('Motivo'), '   {Enter}');
    await ventana().findByText('Escribe el motivo de la anulación');
    expect(document.activeElement).toBe(enVentana('Motivo'));
    fireEvent.change(enVentana('Motivo'), { target: { value: 'a'.repeat(121) } });
    await ventana().findByText('El motivo puede tener hasta 120 letras');
    await userEvent.keyboard('{Enter}');
    expect(enviados).toEqual([]);
  });

  it('la ventana dice qué se anula y qué pasa; «Volver» no anula nada y devuelve el foco', async () => {
    await abrir('todo');
    await pulsar(/^Anular: Pago por Yape/);
    const pago = screen.getByRole('dialog', { name: 'Anular pago' });
    expect(pago.textContent).toContain('Pago por Yape · − S/ 15.0015/12/2026 14:35');
    expect(pago.textContent).toContain(
      'El pago queda tachado y visible, deja de contar y no se puede deshacer. Si estaba mal anotado, anótalo de nuevo después.',
    );
    await userEvent.click(ventana().getByRole('button', { name: 'Volver' }));
    await cerrada();
    expect(document.activeElement).toBe(boton(/^Anular: Pago por Yape/));
    await pulsar(/^Anular: Pan/);
    const fiado = screen.getByRole('dialog', { name: 'Anular fiado' });
    expect(fiado.textContent).toContain('Pan · S/ 6.00');
    expect(fiado.textContent).toContain(
      'El fiado queda tachado y visible, deja de contar y no se puede deshacer. Si estaba mal anotado, anótalo de nuevo después.',
    );
    expect(enviados).toEqual([]);
  });

  it.each([
    ['por-cobrar', /^Anular: Pan/, 'Anulados (1)'],
    ['pagos', /^Anular: Pago/, 'Anulados (1)'],
    ['todo', /^Anular: Pan/, 'Anulados (1)'],
  ])('desde «%s»: queda anulado y el foco va a la pestaña', async (vista, name, anulados) => {
    await abrir(vista);
    await pulsar(name);
    await userEvent.type(enVentana('Motivo'), 'se repitió{Enter}');
    await cerrada();
    expect(enviados).toEqual([{ motivo: 'se repitió' }]);
    const enlace = screen.getByRole('link', { name: anulados });
    expect(document.activeElement).toBe(pestana());
    await userEvent.click(enlace);
    expect(screen.getByText('Anulado el 27/12: se repitió')).toBeTruthy();
  });

  it('anular el pago que saldó la cuenta la reabre (RN-21)', async () => {
    guardados = [mov(1, 'fiado', 1000, 'Arroz'), mov(2, 'pago', 1000, 'Pago por Yape')];
    await abrir('pagos');
    expect(screen.getByText('Al día')).toBeTruthy();
    sinRecarga();
    await pulsar(/^Anular/);
    await userEvent.type(enVentana('Motivo'), 'no pagó{Enter}');
    await cerrada();
    expect(screen.queryByText('Al día')).toBeNull();
    expect(screen.getByText('S/ 10.00')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Por cobrar (1)' }));
    expect(botonesDe('Arroz')).toEqual(['Editar', 'Anular']);
  });

  it('E-06: si la deuda quedaría negativa, lo dice y no anula', async () => {
    const mensaje = 'Con este cambio la deuda quedaría negativa';
    responde(409, { codigo: 'DEUDA_NEGATIVA', mensaje });
    await abrir('pagos');
    await pulsar(/^Anular/);
    await userEvent.type(enVentana('Motivo'), 'me equivoqué{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(mensaje);
    expect(enVentana('Motivo').value).toBe('me equivoqué');
    expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy();
  });

  it('mientras guarda no se cierra ni se repite; si falla, se puede intentar otra vez', async () => {
    const { respuesta: sinSoltar, soltar } = retener();
    let veces = 0;
    servidor.use(
      http.post('*/api/movimientos/:id/anulacion', async () => {
        veces++;
        await sinSoltar;
        return HttpResponse.json(
          { error: { codigo: 'ERROR_INTERNO', mensaje: E09 } },
          { status: 500 },
        );
      }),
    );
    await abrir('pagos');
    await pulsar(/^Anular/);
    await userEvent.type(enVentana('Motivo'), 'repetido{Enter}{Enter}');
    await ventana().findByRole('button', { name: 'Guardando…' });
    for (const name of ['Volver', 'Cerrar'])
      expect(ventana().getByRole('button', { name }).className).toContain('invisible');
    soltar();
    expect((await ventana().findByRole('alert')).textContent).toBe(E09);
    expect(veces).toBe(1);
    await userEvent.type(enVentana('Motivo'), '{Enter}');
    await waitFor(() => expect(veces).toBe(2));
  });

  it('los listados se vuelven a pedir', async () => {
    const consultas = await abrir();
    consultas.setQueryData(['clientes'], 'viejo');
    consultas.setQueryData(['resumen'], 'viejo');
    await pulsar(/^Anular: Pan/);
    await userEvent.type(enVentana('Motivo'), 'repetido{Enter}');
    await cerrada();
    expect(consultas.getQueryData(['clientes'])).toBeUndefined();
    expect(consultas.getQueryData(['resumen'])).toBeUndefined();
  });
});

describe('La ventana muestra el valor actual y conserva lo escrito (E2.3 §5)', () => {
  it('«Anular» abierta: el monto cambia en la ventana y el motivo sigue', async () => {
    const consultas = await abrir();
    await pulsar(/^Anular: Pan/);
    await userEvent.type(enVentana('Motivo'), 'se repitió');
    enOtroEquipo(4, { monto: 6000 });
    await recargar(consultas);
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('Pan · S/ 60.00'));
    expect(enVentana('Motivo').value).toBe('se repitió');
  });

  it('«Editar» abierta: lo que no se tocó muestra el valor nuevo y no se envía', async () => {
    const consultas = await abrir();
    await pulsar(EDITAR);
    await cambiar('Descripción', 'Pan francés');
    enOtroEquipo(4, { monto: 900, fechaCompra: '2026-12-14T15:00:09.000Z' });
    await recargar(consultas);
    await waitFor(() => expect(enVentana('Monto').value).toBe('9.00'));
    expect(enVentana('Fecha de la compra').value).toBe('2026-12-14T10:00');
    expect(enVentana('Descripción').value).toBe('Pan francés');
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ descripcion: 'Pan francés' }]);
    expect(guardados.at(-1)).toMatchObject({ monto: 900, descripcion: 'Pan francés' });
  });

  it('lo que se tocó y se dejó como estaba tampoco cuenta; lo escrito sigue aunque coincida un rato', async () => {
    const consultas = await abrir();
    await pulsar(EDITAR);
    await cambiar('Monto', '6');
    await cambiar('Descripción', 'Pan francés');
    enOtroEquipo(4, { monto: 900, descripcion: 'Pan francés' });
    await recargar(consultas);
    await waitFor(() => expect(enVentana('Monto').value).toBe('9.00'));
    expect(guardarCambios().disabled).toBe(true);
    enOtroEquipo(4, { descripcion: 'Pan de yema' });
    await recargar(consultas);
    await waitFor(() => expect(guardarCambios().disabled).toBe(false));
    expect(enVentana('Descripción').value).toBe('Pan francés');
  });

  it('«Ver cambios» abierta muestra también el cambio que llega', async () => {
    const cambio = { campo: 'monto', anterior: 500, nuevo: 600, motivo: null, en: EN } as const;
    guardados = [mov(1, 'fiado', 600, 'Pan', { cambios: [cambio] })];
    const consultas = await abrir();
    await pulsar(/^Ver cambios/);
    enOtroEquipo(1, { monto: 700, cambios: [cambio, { ...cambio, anterior: 600, nuevo: 700 }] });
    await recargar(consultas);
    await waitFor(() => expect(ventana().getAllByRole('listitem')).toHaveLength(2));
  });
});

describe('Sin respuesta del servidor (E2.3 §5)', () => {
  const anularPan = async () => {
    await pulsar(/^Anular: Pan/);
    await userEvent.type(enVentana('Motivo'), 'se repitió{Enter}');
  };

  it('si la edición sí se guardó, se cierra como éxito, y se puede volver a 6.00', async () => {
    await abrir();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await cerrada();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('S/ 28.00')).toBeTruthy();
    await pulsar(/^Editar: Pan, S\/ 8.00/);
    await cambiar('Monto', '6{Enter}');
    await cerrada();
    expect(enviados).toEqual([{ monto: '8' }, { monto: '6' }]);
    expect(guardados.at(-1)?.monto).toBe(600);
  });

  it('si tampoco se pudo mirar la cuenta, volver a 6.00 en la misma ventana lo deja en 6.00', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(E09);
    expect(guardados.at(-1)?.monto).toBe(800);
    await cambiar('Monto', '6.00');
    expect(guardarCambios().disabled).toBe(false);
    conRecarga();
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ monto: '8' }, { monto: '6.00' }]);
    expect(guardados.at(-1)?.monto).toBe(600);
    expect(screen.getByText('S/ 26.00')).toBeTruthy();
  });

  it('si la recarga llega después de volver a escribir 6.00, no lo pisa y quita el error', async () => {
    const consultas = await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await cambiar('Monto', '6.00');
    conRecarga();
    await recargar(consultas);
    await screen.findByText('S/ 28.00');
    expect(enVentana('Monto').value).toBe('6.00');
    expect(ventana().queryByRole('alert')).toBeNull();
    // Otra recarga tampoco lo pisa
    enOtroEquipo(4, { descripcion: 'Pan de yema' });
    await recargar(consultas);
    await waitFor(() => expect(enVentana('Descripción').value).toBe('Pan de yema'));
    expect(enVentana('Monto').value).toBe('6.00');
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(guardados.at(-1)?.monto).toBe(600);
  });

  it('«Guardar» otra vez primero mira: si ya está, no lo envía y se cierra', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    // Mientras no se pueda mirar, no se envía nada
    await userEvent.click(guardarCambios());
    await ventana().findByRole('alert');
    expect(enviados).toHaveLength(1);
    conRecarga();
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toHaveLength(1);
    expect(screen.getByText('S/ 28.00')).toBeTruthy();
  });

  it('también si se cierra la ventana y se escribe lo mismo en otra', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await userEvent.click(ventana().getByRole('button', { name: 'Cerrar' }));
    await cerrada();
    await pulsar(EDITAR);
    expect(guardarCambios().disabled).toBe(true);
    await cambiar('Monto', '8');
    conRecarga();
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toHaveLength(1);
  });

  it('lo que ya se guardó deja de ser un cambio: no pisa el de otro equipo', async () => {
    const consultas = await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await cambiar('Descripción', 'Pan francés');
    conRecarga();
    await recargar(consultas);
    await waitFor(() => expect(ventana().queryByRole('alert')).toBeNull());
    enOtroEquipo(4, { monto: 900 });
    await recargar(consultas);
    await waitFor(() => expect(enVentana('Monto').value).toBe('9.00'));
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ monto: '8' }, { descripcion: 'Pan francés' }]);
    expect(guardados.at(-1)?.monto).toBe(900);
  });

  it('al repetir con algo más, solo se envía lo que la cuenta no muestra', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await cambiar('Descripción', 'Pan francés');
    conRecarga();
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ monto: '8' }, { descripcion: 'Pan francés' }]);
  });

  it('si una recarga lo mostró mientras se guardaba, se cierra aunque después no se pueda mirar', async () => {
    const consultas = await abrir();
    const retenida = retener();
    servidor.use(
      http.patch('*/api/movimientos/:id', async () => {
        enOtroEquipo(4, { monto: 800 });
        await retenida.respuesta;
        return HttpResponse.error();
      }),
    );
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await waitFor(() => expect(guardados.at(-1)?.monto).toBe(800));
    await recargar(consultas);
    await screen.findByText('S/ 28.00');
    sinRecarga();
    retenida.soltar();
    await cerrada();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('volver a 6.00 sin poder mirar nunca se da por guardado', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await cambiar('Monto', '6.00{Enter}');
    await waitFor(() => expect(guardarCambios().textContent).toBe('Guardar cambios'));
    expect(ventana().getByRole('alert').textContent).toBe(E09);
    expect(enviados).toHaveLength(1);
  });

  it('tampoco si se pudo mirar antes de enviar, pero no después', async () => {
    await abrir();
    sinRecarga();
    perder = true;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await ventana().findByRole('alert');
    await cambiar('Monto', '6.00');
    conRecarga();
    let veces = 0;
    servidor.use(
      http.patch('*/api/movimientos/:id', () => {
        veces++;
        sinRecarga();
        return HttpResponse.error();
      }),
    );
    await userEvent.click(guardarCambios());
    await waitFor(() => expect(veces).toBe(1));
    await waitFor(() => expect(guardarCambios().textContent).toBe('Guardar cambios'));
    expect(ventana().getByRole('alert').textContent).toBe(E09);
    expect(guardados.at(-1)?.monto).toBe(800);
  });

  it('si no se guardó, sale el error con lo escrito, y al repetir se envía una vez más', async () => {
    await abrir();
    servidor.use(http.patch('*/api/movimientos/:id', () => HttpResponse.error(), { once: true }));
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(E09);
    expect(enVentana('Monto').value).toBe('8');
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ monto: '8' }]);
  });

  it('un campo que otro equipo cambió tampoco viaja al repetir', async () => {
    await abrir();
    servidor.use(http.patch('*/api/movimientos/:id', () => HttpResponse.error(), { once: true }));
    await pulsar(EDITAR);
    await cambiar('Descripción', 'Pan francés{Enter}');
    await ventana().findByRole('alert');
    enOtroEquipo(4, { monto: 900 });
    await userEvent.click(guardarCambios());
    await cerrada();
    expect(enviados).toEqual([{ descripcion: 'Pan francés' }]);
    expect(guardados.at(-1)?.monto).toBe(900);
  });

  it('si la anulación sí se guardó, se cierra como éxito', async () => {
    await abrir();
    perder = true;
    await anularPan();
    await cerrada();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviados).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Anulados (1)' })).toBeTruthy();
  });

  it('si la recarga la muestra después, la ventana se cierra sola, sin error', async () => {
    const consultas = await abrir();
    sinRecarga();
    perder = true;
    await anularPan();
    expect((await ventana().findByRole('alert')).textContent).toBe(E09);
    conRecarga();
    await recargar(consultas);
    await cerrada();
    expect(enviados).toHaveLength(1);
    expect(document.activeElement).toBe(pestana());
  });

  it('si el primer envío termina tarde y el segundo recibe E-05, también es un éxito', async () => {
    await abrir();
    servidor.use(
      http.post('*/api/movimientos/:id/anulacion', () => HttpResponse.error(), { once: true }),
    );
    await anularPan();
    await ventana().findByRole('alert');
    servidor.use(
      http.post('*/api/movimientos/:id/anulacion', () => {
        enOtroEquipo(4, { anulado });
        return rechazo(409, 'ANULADO', E05);
      }),
    );
    await userEvent.type(enVentana('Motivo'), '{Enter}');
    await cerrada();
    expect(screen.getByRole('link', { name: 'Anulados (1)' })).toBeTruthy();
  });
});

describe('Rechazos del API', () => {
  it('E-04: un pago no se edita', async () => {
    const mensaje = 'Un pago no se modifica: anúlalo y anótalo de nuevo';
    responde(409, { codigo: 'PAGO_NO_EDITABLE', mensaje });
    await abrir();
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(mensaje);
    expect(enVentana('Monto').value).toBe('8');
  });

  it('E-05: si otro equipo ya lo anuló, lo dice, no se cierra y la cuenta se recarga', async () => {
    await abrir();
    await pulsar(/^Anular: Pan/);
    enOtroEquipo(4, { anulado });
    await userEvent.type(enVentana('Motivo'), 'me equivoqué{Enter}');
    expect((await ventana().findByRole('alert')).textContent).toBe(E05);
    await screen.findByRole('link', { name: 'Anulados (1)' });
    expect(ventana().getByRole('alert').textContent).toBe(E05);
    expect(guardados.at(-1)?.anulado).toEqual(anulado);
    // Sigue en la cuenta: T-82 es solo para quien salió
    expect(screen.queryByText(/^No se pudo/)).toBeNull();
  });

  it.each([
    [EDITAR, 'Monto', '8{Enter}'],
    [/^Anular: Pan/, 'Motivo', 'se repitió{Enter}'],
  ])(
    '404 en %s: lo dice en la ventana, aunque ya no esté en la cuenta',
    async (name, campo, texto) => {
      await abrir();
      await pulsar(name);
      guardados = guardados.filter((m) => m.id !== 4);
      responde(404, { codigo: 'NO_EXISTE', mensaje: 'No encontramos este movimiento' });
      await cambiar(campo, texto);
      expect((await ventana().findByRole('alert')).textContent).toBe(
        'No encontramos este movimiento',
      );
      await screen.findByText('S/ 20.00');
      expect(ventana().getByRole('alert').textContent).toBe('No encontramos este movimiento');
    },
  );
});

describe('Con un pago guardándose', () => {
  const pagar = async () => {
    const retenida = retener();
    servidor.use(
      http.post('*/api/clientes/7/movimientos', async () => {
        await retenida.respuesta;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Pago' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Monto' }), '2');
    await pulsar('Registrar pago');
    await pulsar('Sí, registrar pago');
    await screen.findByText('S/ 24.00');
    return retenida.soltar;
  };

  it.each([
    ['con respuesta', false],
    ['sin respuesta', true],
  ])('editar, %s: el saldo provisional no salta', async (_, pierde) => {
    await abrir('todo');
    const soltar = await pagar();
    perder = pierde;
    await pulsar(EDITAR);
    await cambiar('Monto', '8{Enter}');
    await cerrada();
    // 26 − 2 del pago, que sigue sin confirmar, + 2 de la edición
    expect(screen.getByText('S/ 26.00')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pagos (2)' })).toBeTruthy();
    soltar();
    await screen.findByText('S/ 28.00');
    expect(screen.getByRole('link', { name: 'Pagos (1)' })).toBeTruthy();
  });

  it.each([
    ['con respuesta', false],
    ['sin respuesta', true],
  ])('anular, %s: el saldo provisional no salta', async (_, pierde) => {
    await abrir('todo');
    const soltar = await pagar();
    perder = pierde;
    await pulsar(/^Anular: Pan/);
    await userEvent.type(enVentana('Motivo'), 'se repitió{Enter}');
    await cerrada();
    expect(screen.getByText('S/ 18.00')).toBeTruthy();
    soltar();
    await screen.findByText('S/ 20.00');
    expect(screen.getByRole('link', { name: 'Anulados (1)' })).toBeTruthy();
  });
});

describe('Salir de la cuenta mientras se guarda (T-82)', () => {
  let consultas: QueryClient;
  const salir = async (name: string | RegExp, campo: string, texto: string) => {
    const retenida = retener();
    respuesta = retenida.respuesta;
    consultas = await abrir('todo');
    await pulsar(name);
    await cambiar(campo, `${texto}{Enter}`);
    await ventana().findByRole('button', { name: 'Guardando…' });
    await waitFor(() => expect(enviados).toHaveLength(1));
    fireEvent.click(screen.getByText('lista'));
    await screen.findByRole('heading', { name: 'Mis clientes' });
    return retenida.soltar;
  };

  it('editar: dice de qué fiado, con su monto de ahora, y lleva a su cuenta', async () => {
    const soltar = await salir(EDITAR, 'Monto', '8');
    // La petición que ya salió recibe un 404
    guardados = guardados.filter((m) => m.id !== 4);
    soltar();
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toBe(
      'No se pudo guardar el cambio del fiado de Pepe PérezS/ 6.00 · Pan',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Ver su cuenta' }));
    await screen.findByRole('heading', { level: 1, name: 'Pepe Pérez' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [/^Anular: Pan/, 4, 'No se pudo anular el fiado de Pepe PérezS/ 6.00 · Pan'],
    [/^Anular: Pago/, 3, 'No se pudo anular el pago de Pepe PérezS/ 15.00 · Pago por Yape'],
  ])('%s: dice qué no se anuló', async (name, id, texto) => {
    const soltar = await salir(name, 'Motivo', 'se repitió');
    enOtroEquipo(id, { anulado });
    soltar();
    expect((await screen.findByRole('alert')).textContent).toBe(texto);
  });

  it('el monto del aviso es el último que se conoce', async () => {
    const soltar = await salir(EDITAR, 'Monto', '8');
    enOtroEquipo(4, { monto: 900 });
    await act(() => consultas.refetchQueries({ queryKey: ['cuenta', 7], type: 'all' }));
    guardados = guardados.filter((m) => m.id !== 4);
    soltar();
    expect((await screen.findByRole('alert')).textContent).toContain('S/ 9.00 · Pan');
  });

  it('sin respuesta y sin poder mirar la cuenta, avisa', async () => {
    const soltar = await salir(EDITAR, 'Monto', '8');
    perder = true;
    sinRecarga();
    soltar();
    await screen.findByText('No se pudo guardar el cambio del fiado de Pepe Pérez');
  });

  it.each([
    ['editar', EDITAR, 'Monto', '8'],
    ['anular', /^Anular: Pan/, 'Motivo', 'se repitió'],
  ])('%s sin respuesta: si la cuenta ya lo muestra, no avisa', async (_, name, campo, texto) => {
    const soltar = await salir(name, campo, texto);
    perder = true;
    let miradas = 0;
    servidor.use(
      http.get('*/api/clientes/7', () => {
        miradas++;
        return HttpResponse.json({ cliente, ...calcularCuenta(guardados) });
      }),
    );
    soltar();
    await waitFor(() => expect(miradas).toBe(1));
    await act(() => new Promise((listo) => setTimeout(listo, 50)));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si sale bien, no avisa nada', async () => {
    const soltar = await salir(EDITAR, 'Monto', '8');
    soltar();
    await waitFor(() => expect(guardados.at(-1)?.monto).toBe(800));
    await act(() => new Promise((listo) => setTimeout(listo, 50)));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Un 500 puede haberse guardado (E2.3 §5)', () => {
  const fallo500 = () => rechazo(500, 'ERROR_INTERNO', E09);
  /** La próxima corrección responde 500; `guarda` dice si llegó a guardarse. */
  const responde500 = (guarda: boolean) => {
    const resolver = async ({ request }: { request: Request }) => {
      const cuerpo = (await request.json()) as { motivo: string };
      enviados.push(cuerpo);
      if (guarda) alGuardar();
      return fallo500();
    };
    servidor.use(
      http.patch('*/api/movimientos/:id', resolver, { once: true }),
      http.post('*/api/movimientos/:id/anulacion', resolver, { once: true }),
    );
  };
  let alGuardar: () => void;
  const quieta = (consultas: QueryClient) =>
    waitFor(() => expect(consultas.isMutating() + consultas.isFetching()).toBe(0));

  const CASOS = [
    {
      que: 'editar',
      guardarlo: () => enOtroEquipo(4, { monto: 500 }),
      preparar: async () => {
        await pulsar(EDITAR);
        await cambiar('Monto', '5');
      },
      enviarlo: () => userEvent.click(guardarCambios()),
      seVe: () => within(tarjeta('Pan')).getByText('S/ 5.00'),
      escrito: () => expect(enVentana('Monto').value).toBe('5'),
    },
    {
      que: 'anular',
      guardarlo: () => enOtroEquipo(4, { anulado }),
      preparar: async () => {
        await pulsar(EDITAR.replace('Editar', 'Anular'));
        await userEvent.type(enVentana('Motivo'), 'se repitió');
      },
      enviarlo: () => userEvent.click(ventana().getByRole('button', { name: 'Anular fiado' })),
      seVe: () => screen.getByRole('link', { name: 'Anulados (1)' }),
      escrito: () => expect(enVentana('Motivo').value).toBe('se repitió'),
    },
  ];

  it.each(CASOS)('$que: si sí se guardó, se cierra como éxito', async (caso) => {
    await abrir();
    await caso.preparar();
    alGuardar = caso.guardarlo;
    responde500(true);
    await caso.enviarlo();
    await cerrada();
    caso.seVe();
    expect(enviados).toHaveLength(1);
  });

  it.each(CASOS)(
    '$que: si no se guardó, sale el error con lo escrito, y al repetir se envía una vez más',
    async (caso) => {
      await abrir();
      await caso.preparar();
      responde500(false);
      await caso.enviarlo();
      await screen.findByText(E09);
      caso.escrito();
      await caso.enviarlo();
      await cerrada();
      caso.seVe();
      expect(enviados).toHaveLength(2);
    },
  );

  it.each(CASOS)('$que: si tampoco se puede mirar, al repetir primero mira', async (caso) => {
    await abrir();
    await caso.preparar();
    alGuardar = caso.guardarlo;
    responde500(true);
    sinRecarga();
    await caso.enviarlo();
    await screen.findByText(E09);
    conRecarga();
    await caso.enviarlo();
    await cerrada();
    caso.seVe();
    expect(enviados).toHaveLength(1);
  });

  it.each(CASOS)(
    '$que: si se guarda después de mirar, una recarga cierra la ventana',
    async (caso) => {
      const consultas = await abrir();
      await caso.preparar();
      responde500(false);
      await caso.enviarlo();
      await screen.findByText(E09);
      await quieta(consultas);
      caso.guardarlo();
      await recargar(consultas);
      await cerrada();
      caso.seVe();
      expect(enviados).toHaveLength(1);
    },
  );

  it.each(CASOS)('$que: si se guarda después de mirar, al repetir no se envía', async (caso) => {
    const consultas = await abrir();
    await caso.preparar();
    responde500(false);
    await caso.enviarlo();
    await screen.findByText(E09);
    await quieta(consultas);
    caso.guardarlo();
    await caso.enviarlo();
    await cerrada();
    caso.seVe();
    expect(enviados).toHaveLength(1);
  });

  /** Lo que hace el API con `?esperar=1`; sin él, la cuenta responde como está. */
  const alEsperar = (responder: () => Response | undefined) =>
    servidor.use(
      http.get('*/api/clientes/7', ({ request }) =>
        new URL(request.url).searchParams.get('esperar') === '1' ? responder() : undefined,
      ),
    );

  it.each(CASOS)('$que: mira cuando termina de guardarse, y no sale el error', async (caso) => {
    await abrir();
    await caso.preparar();
    responde500(false);
    alEsperar(() => void caso.guardarlo());
    await caso.enviarlo();
    await cerrada();
    caso.seVe();
    expect(screen.queryByText(E09)).toBeNull();
    expect(enviados).toHaveLength(1);
  });

  it.each(CASOS)(
    '$que: al repetir también; si no se puede mirar, no envía y conserva lo escrito',
    async (caso) => {
      await abrir();
      await caso.preparar();
      responde500(false);
      let miradas = 0;
      alEsperar(() => {
        miradas++;
        return fallo500();
      });
      await caso.enviarlo();
      await screen.findByText(E09);
      expect(miradas).toBe(1);
      await caso.enviarlo();
      await waitFor(() => expect(miradas).toBe(2));
      await screen.findByText(E09);
      caso.escrito();
      expect(enviados).toHaveLength(1);

      alEsperar(() => void caso.guardarlo());
      await caso.enviarlo();
      await cerrada();
      caso.seVe();
      expect(enviados).toHaveLength(1);
    },
  );
});
