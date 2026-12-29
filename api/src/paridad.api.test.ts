import { calcularCuenta, type MovimientoBase } from '@fiadofacil/shared';
import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { URL_PRUEBAS } from './pruebas/base';

const HISTORIAS = 200;
const CLIENTES_POR_HISTORIA = 3;
const MAXIMO_OPERACIONES = 40;

const base = new Client({ connectionString: URL_PRUEBAS });
beforeAll(() => base.connect());
afterAll(() => base.end());
// Cada prueba corre en una transacción que se revierte: no deja datos ni ve los de otras
beforeEach(() => base.query('BEGIN'));
afterEach(() => base.query('ROLLBACK'));

type Movimiento = MovimientoBase<Date>;
/** `cliente` es la posición en la historia; el `id` es la línea del cuaderno. */
type Linea = Movimiento & { cliente: number };

const dia = (numero: number) => new Date(Date.UTC(2026, 10, numero, 15));
const ANULADO = { motivo: 'mal anotado' };

const fiado = (monto: number, fecha: Date, extra: Partial<Linea> = {}): Omit<Linea, 'id'> => ({
  cliente: 0,
  tipo: 'fiado',
  monto,
  medio: null,
  fechaCompra: fecha,
  anulado: null,
  ...extra,
});
const pago = (monto: number, fecha: Date, extra: Partial<Linea> = {}) =>
  fiado(monto, fecha, { tipo: 'pago', medio: 'yape', ...extra });

async function crearClientes(cuantos: number): Promise<number[]> {
  const { rows } = await base.query<{ id: number }>(
    `INSERT INTO cliente (nombre, nombre_busqueda, celular)
     SELECT 'Cliente ' || n, 'cliente ' || n, (900000000 + n)::text FROM generate_series(1, $1::int) n
     RETURNING id`,
    [cuantos],
  );
  return rows.map((fila) => fila.id).toSorted((a, b) => a - b);
}

/** Anota las líneas en su orden, así el `id` sigue el cuaderno, y devuelve sus `id`. */
async function anotar(clientes: number[], lineas: Omit<Linea, 'id'>[]): Promise<number[]> {
  const filas = lineas.map((m) => ({ ...m, cliente: clientes[m.cliente], anulado: !!m.anulado }));
  const { rows } = await base.query<{ id: number }>(
    `INSERT INTO movimiento
       (cliente_id, tipo, monto_centimos, descripcion, medio, fecha_compra, anulado_en, motivo_anulacion)
     SELECT cliente, tipo, monto, 'x', medio, "fechaCompra",
            CASE WHEN anulado THEN now() END, CASE WHEN anulado THEN 'mal anotado' END
     FROM ROWS FROM (json_to_recordset($1::json) AS (
       cliente int, tipo tipo_movimiento, monto int, medio medio_pago, "fechaCompra" timestamptz, anulado boolean
     )) WITH ORDINALITY AS l(cliente, tipo, monto, medio, "fechaCompra", anulado, orden)
     ORDER BY orden
     RETURNING id`,
    [JSON.stringify(filas)],
  );
  return rows.map((fila) => fila.id).toSorted((a, b) => a - b);
}

type Fila = Movimiento & { clienteId: number; cubierto: number | null; falta: number };

/** `v_fiado` solo tiene fiados vigentes; el estado sale de lo que falta (E2.5 §2). */
const fiadoEnVista = ({ id, monto, cubierto, falta }: Fila) => {
  if (cubierto === null) return { id, estado: 'anulado', cubierto: 0, falta: 0 };
  const estado = falta === 0 ? 'pagado' : falta === monto ? 'pendiente' : 'parcial';
  return { id, estado, cubierto, falta };
};

/** Por cliente: lo que dan las vistas y lo que da `calcularCuenta` con las mismas filas, en la misma forma. */
async function comparar(clientes: number[]) {
  const { rows: filas } = await base.query<Fila>(
    `SELECT m.id, m.cliente_id AS "clienteId", m.tipo, m.monto_centimos AS monto, m.medio,
            m.fecha_compra AS "fechaCompra",
            CASE WHEN m.anulado_en IS NOT NULL THEN json_build_object('motivo', m.motivo_anulacion) END AS anulado,
            v.cubierto, v.falta
     FROM movimiento m LEFT JOIN v_fiado v ON v.movimiento_id = m.id
     WHERE m.cliente_id = ANY($1)
     ORDER BY m.id`,
    [clientes],
  );
  const { rows: cuentas } = await base.query<{
    clienteId: number;
    saldo: number;
    saldadaEl: Date | null;
  }>(
    `SELECT cliente_id AS "clienteId", saldo, saldada_el AS "saldadaEl"
     FROM v_cliente WHERE cliente_id = ANY($1)`,
    [clientes],
  );

  return clientes.map((cliente) => {
    const suyas = filas.filter((f) => f.clienteId === cliente);
    const { cuenta, movimientos } = calcularCuenta<Movimiento>(suyas);
    return {
      vistas: {
        cuentas: cuentas
          .filter((c) => c.clienteId === cliente)
          .map(({ saldo, saldadaEl }) => ({ saldo, saldadaEl })),
        fiados: suyas.filter((f) => f.tipo === 'fiado').map(fiadoEnVista),
      },
      dominio: {
        cuentas: [{ saldo: cuenta.saldo, saldadaEl: cuenta.saldadaEl }],
        fiados: movimientos
          .filter((m) => m.tipo === 'fiado')
          .map(({ id, estado, cubierto, falta }) => ({ id, estado, cubierto, falta })),
      },
    };
  });
}

describe('A-08 · paridad entre las vistas SQL y calcularCuenta: casos fijos', () => {
  /** Los fiados van como «estado cubierto/falta». */
  const casos: {
    nombre: string;
    lineas: Omit<Linea, 'id'>[];
    saldo: number;
    saldadaEl: Date | null;
    fiados: string[];
  }[] = [
    {
      nombre: 'don Pepe',
      lineas: [fiado(1000, dia(1)), fiado(1500, dia(8)), fiado(2500, dia(15)), pago(3000, dia(20))],
      saldo: 2000,
      saldadaEl: null,
      fiados: ['pagado 1000/0', 'pagado 1500/0', 'parcial 500/2000'],
    },
    {
      nombre: 'doña María',
      lineas: [fiado(2000, dia(27)), fiado(500, dia(28)), pago(2000, dia(28))],
      saldo: 500,
      saldadaEl: null,
      fiados: ['pagado 2000/0', 'pendiente 0/500'],
    },
    {
      nombre: 'cuenta saldada, con la fecha del último pago anotado',
      lineas: [fiado(1000, dia(1)), pago(400, dia(20)), pago(600, dia(18))],
      saldo: 0,
      saldadaEl: dia(18),
      fiados: ['pagado 1000/0'],
    },
    {
      nombre: 'fiado anulado: no cuenta',
      lineas: [
        fiado(1000, dia(1)),
        fiado(700, dia(2), { anulado: ANULADO }),
        fiado(300, dia(3)),
        pago(1100, dia(4)),
      ],
      saldo: 200,
      saldadaEl: null,
      fiados: ['pagado 1000/0', 'anulado 0/0', 'parcial 100/200'],
    },
    {
      nombre: 'sin movimientos',
      lineas: [],
      saldo: 0,
      saldadaEl: null,
      fiados: [],
    },
  ];

  it.each(casos)('$nombre', async ({ lineas, saldo, saldadaEl, fiados }) => {
    const clientes = await crearClientes(1);
    await anotar(clientes, lineas);
    const [cuenta] = await comparar(clientes);
    expect(cuenta?.vistas).toEqual(cuenta?.dominio);
    expect(cuenta?.vistas.cuentas).toEqual([{ saldo, saldadaEl }]);
    expect(cuenta?.vistas.fiados.map((f) => `${f.estado} ${f.cubierto}/${f.falta}`)).toEqual(
      fiados,
    );
  });

  it('fiado editado: vale el monto nuevo', async () => {
    const clientes = await crearClientes(1);
    const [, segundo] = await anotar(clientes, [fiado(1000, dia(1)), fiado(2500, dia(2))]);
    await base.query('UPDATE movimiento SET monto_centimos = 2000 WHERE id = $1', [segundo]);
    await anotar(clientes, [pago(1200, dia(3))]);
    const [cuenta] = await comparar(clientes);
    expect(cuenta?.vistas).toEqual(cuenta?.dominio);
    expect(cuenta?.vistas.cuentas).toEqual([{ saldo: 1800, saldadaEl: null }]);
    expect(cuenta?.vistas.fiados).toMatchObject([
      { estado: 'pagado', cubierto: 1000, falta: 0 },
      { estado: 'parcial', cubierto: 200, falta: 1800 },
    ]);
  });
});

/** Números al azar que se repiten con la misma semilla (mulberry32). */
function azar(semilla: number) {
  let estado = semilla;
  const siguiente = () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  /** Un entero entre `min` y `max`, los dos incluidos. */
  return (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1));
}

/** Varios clientes con sus líneas mezcladas, como en el cuaderno. Respeta RN-10, RN-20 y RN-21. */
function historiaAlAzar(semilla: number): Linea[] {
  const entre = azar(semilla);
  const lineas: Linea[] = [];
  const cambiar = (id: number, cambio: Partial<Linea>) => {
    const linea = lineas.find((m) => m.id === id);
    if (linea) Object.assign(linea, cambio);
  };

  const operaciones = entre(1, MAXIMO_OPERACIONES);
  for (let i = 0; i < operaciones; i++) {
    const cliente = entre(0, CLIENTES_POR_HISTORIA - 1);
    const { cuenta, movimientos } = calcularCuenta(lineas.filter((m) => m.cliente === cliente));
    const { saldo } = cuenta;
    // La fecha de la compra no sigue el orden del cuaderno (ADR-05)
    const nueva = { id: i, cliente };
    const fecha = dia(entre(1, 28));
    const operacion = entre(1, 100);

    if (operacion <= 40 || (operacion <= 75 && saldo === 0)) {
      lineas.push({ ...fiado(entre(1, 5000), fecha), ...nueva });
    } else if (operacion <= 75) {
      // Un pago nunca pasa la deuda (RN-10); a veces la salda
      const monto = entre(1, 3) === 1 ? saldo : entre(1, saldo);
      lineas.push({ ...pago(monto, fecha), ...nueva });
    } else if (operacion <= 90) {
      // Solo se edita o se anula un fiado pendiente (RN-20)
      const pendientes = movimientos.filter((m) => m.estado === 'pendiente');
      const elegido = pendientes[entre(0, pendientes.length - 1)];
      if (elegido) {
        cambiar(elegido.id, operacion <= 82 ? { monto: entre(1, 5000) } : { anulado: ANULADO });
      }
    } else {
      // Anular un pago sube la deuda: nunca la deja negativa (RN-21)
      const pagos = movimientos.filter((m) => m.tipo === 'pago' && m.anulado === null);
      const elegido = pagos[entre(0, pagos.length - 1)];
      if (elegido) cambiar(elegido.id, { anulado: ANULADO });
    }
  }
  return lineas;
}

const enTexto = (lineas: Linea[]) =>
  lineas
    .map(
      (m) =>
        `cliente ${m.cliente}: ${m.tipo} ${m.monto} del ${m.fechaCompra.toISOString().slice(0, 10)}${m.anulado ? ' (anulado)' : ''}`,
    )
    .join('\n');

describe('A-08 · paridad entre las vistas SQL y calcularCuenta: historias al azar', () => {
  const semillas = Array.from({ length: HISTORIAS }, (_, i) => i + 1);

  // Para repetir una sola: npm run test:api -- -t "semilla 17$"
  it.each(semillas)('semilla %i', async (semilla) => {
    const lineas = historiaAlAzar(semilla);
    const clientes = await crearClientes(CLIENTES_POR_HISTORIA);
    await anotar(clientes, lineas);
    for (const [i, { vistas, dominio }] of (await comparar(clientes)).entries()) {
      expect(vistas, `Semilla ${semilla}, cliente ${i}\n${enTexto(lineas)}`).toEqual(dominio);
    }
  });

  it('las historias pasan por todos los casos', () => {
    const vistos = new Set<string>();
    for (const semilla of semillas) {
      const lineas = historiaAlAzar(semilla);
      for (let cliente = 0; cliente < CLIENTES_POR_HISTORIA; cliente++) {
        const { cuenta, movimientos } = calcularCuenta(lineas.filter((m) => m.cliente === cliente));
        expect(cuenta.saldo).toBeGreaterThanOrEqual(0);
        vistos.add(cuenta.saldadaEl ? 'saldada' : cuenta.saldo > 0 ? 'con deuda' : 'sin fecha');
        for (const m of movimientos) {
          vistos.add(m.estado ?? (m.anulado ? 'pago anulado' : 'pago'));
        }
      }
    }
    expect([...vistos].toSorted()).toEqual([
      'anulado',
      'con deuda',
      'pagado',
      'pago',
      'pago anulado',
      'parcial',
      'pendiente',
      'saldada',
      'sin fecha',
    ]);
  });
});
