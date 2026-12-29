import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ERRORES, nuevoMovimiento } from '@fiadofacil/shared';
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from './app';
import { ErrorApi } from './error';
import { errores } from './middlewares/errores';
import { falloSimulado } from './middlewares/falloSimulado';
import { limpiarBase, URL_PRUEBAS } from './pruebas/base';
import { crearBase } from './repos/base';
import { validar } from './rutas/validar';

const E07 = { error: { codigo: 'NO_EXISTE', mensaje: 'No encontramos lo que buscas' } };
const E08 = { error: { codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa los datos marcados' } };
const E09 = {
  error: {
    codigo: 'ERROR_INTERNO',
    mensaje: 'Algo falló de nuestro lado. Inténtalo otra vez',
  },
};
const PAGINA = '<div id="root"></div>';
const MOVIMIENTOS = '/api/clientes/1/movimientos';

const base = crearBase(URL_PRUEBAS);
let web: string;
beforeAll(async () => {
  web = await mkdtemp(join(tmpdir(), 'fiadofacil-web-'));
  await writeFile(join(web, 'index.html'), PAGINA);
});
afterAll(async () => {
  await base.end();
  await rm(web, { recursive: true });
});

const log = vi.spyOn(console, 'error');
beforeEach(() => log.mockReset());
afterAll(() => log.mockRestore());

const app = (simularFalloPagos?: string) => crearApp({ base, web, simularFalloPagos });
/** Una app mínima con el contrato de errores y una sola ruta. */
const appCon = (...ruta: RequestHandler[]) =>
  express()
    .use(express.json({ type: () => true }))
    .use(...ruta)
    .use(errores);

describe('R-01 · /api/salud', () => {
  it('con la base, 200', async () => {
    const res = await request(app()).get('/api/salud').expect(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('sin la base, 503 con E-09 y la causa solo en el log', async () => {
    const sinBase = crearBase('postgresql://x:x@127.0.0.1:1/x');
    const inicio = performance.now();
    const res = await request(crearApp({ base: sinBase, web, simularFalloPagos: '0' }))
      .get('/api/salud')
      .expect(503);
    expect(performance.now() - inicio).toBeLessThan(3000);
    expect(res.body).toEqual(E09);
    expect(log).toHaveBeenCalledOnce();
    await sinBase.end();
  });
});

describe('A-06 · fallo simulado de pagos (N-3)', () => {
  it('A-06: con SIMULAR_FALLO_PAGOS=1, el pago espera unos 800 ms y responde 500', async () => {
    const pago = {
      tipo: 'pago',
      monto: 10,
      descripcion: 'Pago por Yape',
      medio: 'yape',
      fechaCompra: '2026-12-01T10:00',
    };
    const inicio = performance.now();
    const res = await request(app('1')).post(MOVIMIENTOS).send(pago);
    const espera = performance.now() - inicio;
    expect(res.status).toBe(500);
    expect(res.body).toEqual(E09);
    expect(espera).toBeGreaterThanOrEqual(750);
    expect(espera).toBeLessThan(2000);
  });

  it.each([
    ['1', 'fiado'],
    ['0', 'pago'],
    ['', 'pago'],
    ['true', 'pago'],
    [undefined, 'pago'],
  ])('A-06: con SIMULAR_FALLO_PAGOS=%j, un %s pasa de largo', async (valor, tipo) => {
    const llega = appCon(falloSimulado(valor), (_req, res) => void res.status(201).json({}));
    await request(llega).post(MOVIMIENTOS).send({ tipo }).expect(201);
  });

  it('A-06: sin cuerpo, pasa de largo', async () => {
    const llega = appCon(falloSimulado('1'), (_req, res) => void res.status(201).json({}));
    await request(llega).post(MOVIMIENTOS).expect(201);
  });
});

describe('Contrato de errores (E2.6 §1)', () => {
  it.each(['get', 'post', 'patch'] as const)('%s a una ruta /api que no existe: 404', async (m) => {
    const res = await request(app())[m]('/api/nada').expect(404);
    expect(res.body).toEqual(E07);
  });

  it('un JSON mal formado: 400, sin detalles técnicos', async () => {
    const res = await request(app()).post(MOVIMIENTOS).type('json').send('{"tipo":').expect(400);
    expect(res.body).toEqual(E08);
  });

  it.each([
    ['que no es gzip', Buffer.from('{"tipo":"fiado"}')],
    ['cortado', gzipSync('{"tipo":"fiado"}').subarray(0, 15)],
  ])('un cuerpo gzip %s: 400', async (_caso, cuerpo) => {
    const res = await request(app())
      .post(MOVIMIENTOS)
      .type('json')
      .set('Content-Encoding', 'gzip')
      // Sin esto, supertest manda el Buffer como JSON
      .serialize(() => cuerpo as unknown as string)
      .send(cuerpo)
      .expect(400);
    expect(res.body).toEqual(E08);
    expect(log).not.toHaveBeenCalled();
  });

  it('una dirección mal escrita: 400', async () => {
    const res = await request(app()).post('/api/clientes/%E0%A4%A/movimientos').expect(400);
    expect(res.body).toEqual(E08);
  });

  it('un error inesperado: 500 con E-09, y el detalle solo en el log', async () => {
    const falla = new Error('relation "cliente" does not exist');
    const res = await request(appCon(() => Promise.reject(falla)))
      .get('/')
      .expect(500);
    expect(res.body).toEqual(E09);
    expect(log).toHaveBeenCalledWith(expect.any(String), falla);
  });

  it('un dato inválido: el mensaje de cada campo, aunque curl no mande el tipo JSON', async () => {
    const valida = appCon((req, res) => void res.json(validar(nuevoMovimiento, req.body)));
    const res = await request(valida)
      .post('/')
      .type('application/x-www-form-urlencoded')
      .send('{"tipo":"fiado","monto":-5,"descripcion":"x","fechaCompra":"2026-12-28T09:30"}')
      .expect(400);
    expect(res.body).toEqual({
      error: { ...E08.error, campos: { monto: 'El monto debe ser mayor que 0' } },
    });
  });

  it('el clienteId de un celular repetido va dentro de error', async () => {
    const { mensaje } = ERRORES.CELULAR_REPETIDO;
    const repetido = appCon(() => {
      throw new ErrorApi('CELULAR_REPETIDO', mensaje, { clienteId: 7 });
    });
    const res = await request(repetido).post('/').expect(409);
    expect(res.body).toEqual({ error: { codigo: 'CELULAR_REPETIDO', mensaje, clienteId: 7 } });
  });
});

describe('La web construida (N-4)', () => {
  it.each([
    '/',
    '/clientes?estado=con-deuda',
    '/clientes?q=a.b',
    '/clientes/7',
    '/fiados?estado=pagados',
  ])('%s abre la app', async (ruta) => {
    const res = await request(app()).get(ruta).expect(200).expect('Content-Type', /html/);
    expect(res.text).toBe(PAGINA);
  });

  it.each([
    ['get', '/assets/no-existe.js'],
    ['post', '/nada'],
    ['post', '/clientes'],
  ] as const)('%s %s: 404 con E-07, sin la página de Express', async (metodo, ruta) => {
    const res = await request(app())[metodo](ruta).expect(404);
    expect(res.body).toEqual(E07);
  });
});

describe('limpiarBase', () => {
  afterEach(() => limpiarBase(base));

  it('borra los datos confirmados y reinicia los id', async () => {
    const crear = () =>
      base.query<{ id: number }>(
        `INSERT INTO cliente (nombre, nombre_busqueda, celular)
         VALUES ('Pepe', 'pepe', '900000001') RETURNING id`,
      );
    await crear();
    await limpiarBase(base);
    expect((await crear()).rows).toEqual([{ id: 1 }]);
  });
});
