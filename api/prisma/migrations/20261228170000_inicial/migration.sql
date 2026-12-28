-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "tipo_movimiento" AS ENUM ('fiado', 'pago');

-- CreateEnum
CREATE TYPE "medio_pago" AS ENUM ('efectivo', 'yape', 'plin', 'transferencia', 'otro');

-- CreateEnum
CREATE TYPE "campo_editable" AS ENUM ('monto', 'descripcion', 'fecha_compra');

-- CreateTable
CREATE TABLE "cliente" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "nombre_busqueda" VARCHAR(60) NOT NULL,
    "celular" CHAR(9) NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimiento" (
    "id" SERIAL NOT NULL,
    "cliente_id" INTEGER NOT NULL,
    "tipo" "tipo_movimiento" NOT NULL,
    "monto_centimos" INTEGER NOT NULL,
    "descripcion" VARCHAR(120) NOT NULL,
    "medio" "medio_pago",
    "fecha_compra" TIMESTAMPTZ NOT NULL,
    "registrado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "anulado_en" TIMESTAMPTZ,
    "motivo_anulacion" VARCHAR(120),

    CONSTRAINT "movimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cambio_movimiento" (
    "id" SERIAL NOT NULL,
    "movimiento_id" INTEGER NOT NULL,
    "campo" "campo_editable" NOT NULL,
    "valor_anterior" TEXT NOT NULL,
    "valor_nuevo" TEXT NOT NULL,
    "motivo" VARCHAR(120),
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cambio_movimiento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_celular_key" ON "cliente"("celular");

-- AddForeignKey
ALTER TABLE "movimiento" ADD CONSTRAINT "movimiento_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cambio_movimiento" ADD CONSTRAINT "cambio_movimiento_movimiento_id_fkey" FOREIGN KEY ("movimiento_id") REFERENCES "movimiento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lo que Prisma no expresa en schema.prisma

-- Restricciones de los datos (E2.5 §1)
ALTER TABLE "cliente"
    ADD CONSTRAINT "cliente_nombre_check" CHECK (nombre = btrim(nombre) AND char_length(nombre) >= 2),
    ADD CONSTRAINT "cliente_celular_check" CHECK (celular ~ '^9[0-9]{8}$');

ALTER TABLE "movimiento"
    ADD CONSTRAINT "movimiento_monto_check" CHECK (monto_centimos BETWEEN 1 AND 1000000),
    ADD CONSTRAINT "movimiento_descripcion_check" CHECK (btrim(descripcion) <> ''),
    -- Pago si y solo si tiene medio
    ADD CONSTRAINT "movimiento_medio_check" CHECK ((tipo = 'pago') = (medio IS NOT NULL)),
    -- No futura, con 1 minuto de tolerancia por el reloj del celular
    ADD CONSTRAINT "movimiento_fecha_compra_check" CHECK (fecha_compra <= now() + interval '1 minute'),
    -- Anulado si y solo si tiene motivo
    ADD CONSTRAINT "movimiento_anulacion_check" CHECK (
        (anulado_en IS NOT NULL) = (motivo_anulacion IS NOT NULL) AND btrim(motivo_anulacion) <> ''
    );

-- Los movimientos vigentes de un cliente, en el orden del cuaderno
CREATE INDEX "movimiento_vigente_idx" ON "movimiento"("cliente_id", "id") WHERE anulado_en IS NULL;

-- Lo pagado se reparte entre los fiados vigentes, del más antiguo al más nuevo.
-- cubierto = min(max(pagado - fiados anteriores, 0), monto)
CREATE VIEW "v_fiado" AS
WITH reparto AS (
    SELECT
        id,
        cliente_id,
        tipo,
        monto_centimos,
        coalesce(sum(monto_centimos) FILTER (WHERE tipo = 'pago') OVER (PARTITION BY cliente_id), 0) AS pagado,
        coalesce(
            sum(monto_centimos) FILTER (WHERE tipo = 'fiado') OVER (
                PARTITION BY cliente_id ORDER BY id
                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
            ),
            0
        ) AS anteriores
    FROM movimiento
    WHERE anulado_en IS NULL
),
cobertura AS (
    SELECT
        id,
        cliente_id,
        monto_centimos,
        least(greatest(pagado - anteriores, 0), monto_centimos) AS cubierto
    FROM reparto
    WHERE tipo = 'fiado'
)
SELECT
    id AS movimiento_id,
    cliente_id,
    cubierto::int AS cubierto,
    (monto_centimos - cubierto)::int AS falta
FROM cobertura;

-- Un renglón por cliente, también si no tiene movimientos vigentes
CREATE VIEW "v_cliente" AS
WITH linea AS (
    SELECT
        id,
        cliente_id,
        tipo,
        fecha_compra,
        registrado_en,
        sum(CASE tipo WHEN 'fiado' THEN monto_centimos ELSE -monto_centimos END)
            OVER (PARTITION BY cliente_id ORDER BY id) AS acumulado
    FROM movimiento
    WHERE anulado_en IS NULL
),
-- El saldo es el acumulado de la última línea
ultima_linea AS (
    SELECT DISTINCT ON (cliente_id) cliente_id, registrado_en, acumulado AS saldo
    FROM linea
    ORDER BY cliente_id, id DESC
),
ultimo_pago AS (
    SELECT DISTINCT ON (cliente_id) cliente_id, id, fecha_compra
    FROM linea
    WHERE tipo = 'pago'
    ORDER BY cliente_id, id DESC
),
-- La cuenta actual empieza después de la última línea con saldo 0
ultimo_cierre AS (
    SELECT cliente_id, max(id) AS id
    FROM linea
    WHERE acumulado = 0
    GROUP BY cliente_id
),
primer_fiado_con_falta AS (
    SELECT DISTINCT ON (f.cliente_id) f.cliente_id, m.fecha_compra
    FROM v_fiado f
    JOIN movimiento m ON m.id = f.movimiento_id
    WHERE f.falta > 0
    ORDER BY f.cliente_id, f.movimiento_id
)
SELECT
    c.id AS cliente_id,
    coalesce(u.saldo, 0)::int AS saldo,
    CASE WHEN u.saldo = 0 THEN p.fecha_compra END AS saldada_el,
    -- greatest ignora los NULL: sin pagos, cuenta desde el primer fiado con falta
    CASE WHEN u.saldo > 0 THEN greatest(p.fecha_compra, f.fecha_compra) END AS sin_pagar_desde,
    coalesce(u.saldo > 0 AND p.id > coalesce(z.id, 0), false) AS por_cerrar,
    coalesce(u.registrado_en, c.creado_en) AS ultimo_movimiento_en,
    u.cliente_id IS NULL AS sin_movimientos
FROM cliente c
LEFT JOIN ultima_linea u ON u.cliente_id = c.id
LEFT JOIN ultimo_pago p ON p.cliente_id = c.id
LEFT JOIN ultimo_cierre z ON z.cliente_id = c.id
LEFT JOIN primer_fiado_con_falta f ON f.cliente_id = c.id;
