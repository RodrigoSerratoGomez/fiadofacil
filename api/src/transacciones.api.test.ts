import { setTimeout as esperar } from 'node:timers/promises';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from './app';
import { limpiarBase, quitarDemoras, URL_PRUEBAS } from './pruebas/base';
import { crearBase, crearPrisma } from './repos/base';

const base = crearBase(URL_PRUEBAS);
const db = crearPrisma(base);
const api = request(crearApp({ base, web: '.', simularFalloPagos: '0' }));
/** Prepara y mira la base por fuera del API, sin sus límites. */
const aparte = new Pool({ connectionString: URL_PRUEBAS });

const log = vi.spyOn(console, 'error');

/** Un disparador diferido corre durante el COMMIT: así tarda lo que se pida. */
const demorarCommit = async (segundos: number) => {
  await quitarDemoras(aparte);
  await aparte.query(`
    CREATE FUNCTION commit_lento() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_sleep(${segundos}); RETURN NULL; END $$;
    CREATE CONSTRAINT TRIGGER commit_lento AFTER INSERT OR UPDATE ON movimiento
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commit_lento()`);
};
/** El INSERT o el UPDATE del movimiento tarda lo que se pida. */
const demorarEscritura = async (segundos: number) => {
  await quitarDemoras(aparte);
  await aparte.query(`
    CREATE FUNCTION escritura_lenta() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_sleep(${segundos}); RETURN NEW; END $$;
    CREATE TRIGGER escritura_lenta BEFORE INSERT OR UPDATE ON movimiento
      FOR EACH ROW EXECUTE FUNCTION escritura_lenta()`);
};

let pepe: number;
beforeEach(async () => {
  log.mockReset();
  await quitarDemoras(aparte);
  await limpiarBase(aparte);
  const { id } = await db.cliente.create({
    data: { nombre: 'Pepe Pérez', nombreBusqueda: 'pepe perez', celular: '900000301' },
  });
  pepe = id;
}, 30_000);
// Quitar el disparador espera a que termine un COMMIT que siga en curso
afterEach(async () => {
  await quitarDemoras(aparte);
  await limpiarBase(aparte);
}, 30_000);
afterAll(async () => {
  log.mockRestore();
  await base.end();
  await aparte.end();
});

const E09 = {
  error: { codigo: 'ERROR_INTERNO', mensaje: 'Algo falló de nuestro lado. Inténtalo otra vez' },
};
const FIADO = {
  tipo: 'fiado',
  monto: 10,
  descripcion: 'Arroz',
  fechaCompra: '2026-12-01T10:00:00.000Z',
};
const registrar = () => api.post(`/api/clientes/${pepe}/movimientos`).send(FIADO);
const anotar = async (): Promise<number> => (await registrar().expect(201)).body.movimiento.id;

/** Los movimientos guardados, con el número de cambios de cada uno. */
const guardados = async () =>
  (
    await aparte.query(`
      SELECT m.id, m.monto_centimos AS monto, m.anulado_en IS NOT NULL AS anulado,
             (SELECT count(*)::int FROM cambio_movimiento c WHERE c.movimiento_id = m.id) AS cambios
      FROM movimiento m ORDER BY m.id`)
  ).rows;

const cronometrar = async (peticion: request.Test) => {
  const inicio = performance.now();
  const res = await peticion;
  return { status: res.status, body: res.body, ms: performance.now() - inicio };
};
const pid = async () => (await base.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
/** Las conexiones del grupo que alguien está usando. */
const ocupadas = () => base.totalCount - base.idleCount;

describe('Un COMMIT que tarda 3 s', () => {
  it('registrar: 201 y el movimiento queda una sola vez', async () => {
    await demorarCommit(3);
    const { status, ms } = await cronometrar(registrar());
    expect(status).toBe(201);
    expect(ms).toBeGreaterThan(2900);
    expect(await guardados()).toEqual([{ id: 1, monto: 1000, anulado: false, cambios: 0 }]);
  }, 20_000);

  it('editar: 200 y el cambio queda una sola vez', async () => {
    const id = await anotar();
    await demorarCommit(3);
    const { status, ms } = await cronometrar(
      api.patch(`/api/movimientos/${id}`).send({ monto: 12 }),
    );
    expect(status).toBe(200);
    expect(ms).toBeGreaterThan(2900);
    expect(await guardados()).toEqual([{ id, monto: 1200, anulado: false, cambios: 1 }]);
  }, 20_000);

  it('anular: 200 y el movimiento queda anulado', async () => {
    const id = await anotar();
    await demorarCommit(3);
    const { status, ms } = await cronometrar(
      api.post(`/api/movimientos/${id}/anulacion`).send({ motivo: 'Mal anotado' }),
    );
    expect(status).toBe(200);
    expect(ms).toBeGreaterThan(2900);
    expect(await guardados()).toEqual([{ id, monto: 1000, anulado: true, cambios: 0 }]);
  }, 20_000);
});

describe('Los límites de una transacción', () => {
  it('los 5 s por consulta y los 5 s de Prisma no cortan el COMMIT', async () => {
    await demorarCommit(6);
    const { status, ms } = await cronometrar(registrar());
    expect(status).toBe(201);
    expect(ms).toBeGreaterThan(5900);
    expect(await guardados()).toHaveLength(1);
  }, 20_000);

  it('si se acaban los 10 s durante el COMMIT: 500, se guarda después y la conexión vuelve sana', async () => {
    const conexion = await pid();
    await demorarCommit(12);
    const { status, body, ms } = await cronometrar(registrar());
    expect({ status, body }).toEqual({ status: 500, body: E09 });
    expect(ms).toBeGreaterThan(9900);
    expect(ms).toBeLessThan(11_500);
    expect(log).toHaveBeenCalledOnce();

    // El COMMIT sigue: todavía no se ve nada y nadie más recibe esa conexión
    expect(await guardados()).toEqual([]);
    expect(ocupadas()).toBe(1);

    await vi.waitFor(() => expect(ocupadas()).toBe(0), { timeout: 5000 });
    expect(await guardados()).toEqual([{ id: 1, monto: 1000, anulado: false, cambios: 0 }]);
    expect(await pid()).toBe(conexion);
    await api.get(`/api/clientes/${pepe}`).expect(200);
  }, 30_000);

  it('si la cuenta sigue bloqueada: 500 a los 5 s, no se guarda y la conexión vuelve sana', async () => {
    const otra = await aparte.connect();
    try {
      await otra.query('BEGIN');
      await otra.query('SELECT id FROM cliente WHERE id = $1 FOR UPDATE', [pepe]);
      const { status, body, ms } = await cronometrar(registrar());
      expect({ status, body }).toEqual({ status: 500, body: E09 });
      expect(ms).toBeGreaterThan(4500);
      expect(ms).toBeLessThan(8000);
    } finally {
      await otra.query('ROLLBACK');
      otra.release();
    }
    await vi.waitFor(() => expect(ocupadas()).toBe(0));
    await esperar(300);
    expect(await guardados()).toEqual([]);
    await registrar().expect(201);
    expect(await guardados()).toHaveLength(1);
  }, 20_000);
});

describe('Los 5 s de Prisma vencen con la escritura en curso', () => {
  /** La cuenta se libera a los 3 s y la escritura tarda otros 3: ninguna consulta pasa de 5 s. */
  const conEsperas = async (peticion: () => request.Test) => {
    await demorarEscritura(3);
    const otra = await aparte.connect();
    try {
      await otra.query('BEGIN');
      await otra.query('SELECT id FROM cliente WHERE id = $1 FOR UPDATE', [pepe]);
      const respuesta = cronometrar(peticion());
      await esperar(3000);
      await otra.query('ROLLBACK');
      const { status, body, ms } = await respuesta;
      expect({ status, body }).toEqual({ status: 500, body: E09 });
      expect(ms).toBeGreaterThan(5500);
      expect(ms).toBeLessThan(8000);
    } finally {
      otra.release();
    }
    await vi.waitFor(() => expect(ocupadas()).toBe(0));
    await esperar(300);
  };

  it('editar: ni el monto ni «Ver cambios» cambian (RN-18)', async () => {
    const id = await anotar();
    await conEsperas(() => api.patch(`/api/movimientos/${id}`).send({ monto: 12 }));
    expect(await guardados()).toEqual([{ id, monto: 1000, anulado: false, cambios: 0 }]);
  }, 20_000);

  it('registrar: no queda nada', async () => {
    await conEsperas(registrar);
    expect(await guardados()).toEqual([]);
  }, 20_000);

  it('anular: sigue vigente', async () => {
    const id = await anotar();
    await conEsperas(() =>
      api.post(`/api/movimientos/${id}/anulacion`).send({ motivo: 'Mal anotado' }),
    );
    expect(await guardados()).toEqual([{ id, monto: 1000, anulado: false, cambios: 0 }]);
  }, 20_000);
});
