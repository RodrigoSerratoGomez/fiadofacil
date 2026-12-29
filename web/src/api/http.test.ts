// @vitest-environment jsdom
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, ErrorApi } from './index';

const servidor = setupServer();
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterEach(() => servidor.resetHandlers());
afterAll(() => servidor.close());

const E09 = 'Algo falló de nuestro lado. Inténtalo otra vez';
const fallo = async (promesa: Promise<unknown>): Promise<unknown> =>
  promesa.then(
    () => expect.unreachable('debía fallar'),
    (error: unknown) => error,
  );

describe('Cliente HTTP · peticiones', () => {
  it('arma la query sin los filtros vacíos', async () => {
    let busqueda = '';
    servidor.use(
      http.get('*/api/fiados', ({ request }) => {
        busqueda = new URL(request.url).search;
        return HttpResponse.json({ items: [] });
      }),
    );
    await api.fiados({ q: '', cliente: undefined, estado: 'por-cobrar', porPagina: 6 });
    expect(busqueda).toBe('?estado=por-cobrar&porPagina=6');
  });

  it('envía el monto como se escribió, sin convertirlo a céntimos', async () => {
    let cuerpo: unknown;
    servidor.use(
      http.post('*/api/clientes/7/movimientos', async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const datos = {
      tipo: 'fiado' as const,
      monto: '12.50',
      descripcion: 'pan',
      fechaCompra: '2026-12-28T09:30',
    };
    await api.registrarMovimiento(7, datos);
    expect(cuerpo).toEqual(datos);
  });
});

describe('Cliente HTTP · errores', () => {
  const responde = (cuerpo: object, status: number) =>
    servidor.use(http.post('*/api/clientes', () => HttpResponse.json(cuerpo, { status })));
  const crear = () => fallo(api.crearCliente({ nombre: 'Pepe', celular: '987654321' }));

  it('conserva el código, el mensaje y los campos', async () => {
    const campos = { celular: 'El celular debe tener 9 dígitos y empezar en 9' };
    responde(
      { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados', campos } },
      400,
    );
    const error = await crear();
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({
      codigo: 'DATOS_INVALIDOS',
      message: 'Revisa los datos marcados',
      campos,
    });
  });

  it('conserva el clienteId de un celular repetido', async () => {
    const mensaje = 'Ya hay un cliente con ese celular';
    responde({ error: { codigo: 'CELULAR_REPETIDO', mensaje, clienteId: 3 } }, 409);
    expect(await crear()).toMatchObject({
      codigo: 'CELULAR_REPETIDO',
      message: mensaje,
      clienteId: 3,
    });
  });

  it('un 500 tampoco dice si se guardó; un 400, 404, 409 o 422 sí: no se guardó', async () => {
    for (const [status, sinRespuesta] of [
      [500, true],
      [400, false],
      [404, false],
      [409, false],
      [422, false],
    ] as const) {
      responde({ error: { codigo: 'ERROR_INTERNO', mensaje: E09 } }, status);
      expect(await crear(), String(status)).toMatchObject({ message: E09, sinRespuesta });
    }
  });

  it.each([
    ['sin red', () => HttpResponse.error()],
    ['cuerpo vacío', () => new HttpResponse(null, { status: 503 })],
    ['HTML', () => HttpResponse.html('<h1>502 Bad Gateway</h1>', { status: 502 })],
    ['HTML con 200', () => HttpResponse.html('<div id="root"></div>')],
    [
      'código desconocido',
      () => HttpResponse.json({ error: { codigo: 'P2002' } }, { status: 500 }),
    ],
  ])('%s: ERROR_INTERNO con su texto, sin detalles técnicos', async (_, respuesta) => {
    servidor.use(http.get('*/api/resumen', respuesta));
    expect(await fallo(api.resumen())).toMatchObject({
      codigo: 'ERROR_INTERNO',
      message: E09,
      sinRespuesta: true,
    });
  });
});

describe('Cliente HTTP · tiempo límite', () => {
  it('a los 15 segundos corta la petición, y no antes', async () => {
    vi.useFakeTimers();
    let cortada = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_, init) =>
        new Promise((_listo, rechazar) =>
          init?.signal?.addEventListener('abort', () => {
            cortada = true;
            rechazar(new DOMException('Cortada', 'AbortError'));
          }),
        ),
    );
    try {
      const pendiente = fallo(api.clientes({}, new AbortController().signal));
      await vi.advanceTimersByTimeAsync(14_999);
      expect(cortada).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await pendiente).toMatchObject({ message: E09, sinRespuesta: true });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});

describe('Cliente HTTP · cancelación', () => {
  it('el signal corta la petición en curso y no se convierte en un ErrorApi', async () => {
    let cancelada = false;
    const llego = Promise.withResolvers<void>();
    servidor.use(
      http.get('*/api/clientes', async ({ request }) => {
        request.signal.addEventListener('abort', () => (cancelada = true));
        llego.resolve();
        await delay(400);
        return HttpResponse.json({ items: [] });
      }),
    );
    const control = new AbortController();
    const pendiente = fallo(api.clientes({ q: 'sal' }, control.signal));
    await llego.promise;
    control.abort();
    const error = await pendiente;
    expect(error).not.toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(cancelada).toBe(true);
  });
});
