import type { ClientBase, Pool } from 'pg';

/** La base de las pruebas del API (E2.9 §1). Va fija para no tocar nunca la de la app. */
export const URL_PRUEBAS = 'postgresql://fiadofacil:fiadofacil@127.0.0.1:5433/fiadofacil_pruebas';

/** Deja vacías las tablas. Para las pruebas que confirman datos: se llama antes y después de cada una. */
export async function limpiarBase(base: ClientBase | Pool): Promise<void> {
  const { rows } = await base.query<{ nombre: string }>('SELECT current_database() AS nombre');
  if (rows[0]?.nombre !== 'fiadofacil_pruebas')
    throw new Error('limpiarBase solo se usa en fiadofacil_pruebas');
  await base.query('TRUNCATE cliente, movimiento, cambio_movimiento RESTART IDENTITY');
}

/** Quita los disparadores de `transacciones.api.test.ts`. Espera a que termine un COMMIT que siga en curso. */
export async function quitarDemoras(base: ClientBase | Pool): Promise<void> {
  await base.query(`
    DROP TRIGGER IF EXISTS commit_lento ON movimiento;
    DROP TRIGGER IF EXISTS escritura_lenta ON movimiento;
    DROP FUNCTION IF EXISTS commit_lento, escritura_lenta`);
}
