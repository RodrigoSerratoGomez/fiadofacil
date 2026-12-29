// Datos de ejemplo (E2.5 §4): 25 clientes inventados, solo si la base está vacía.
import { normalizar, type Medio } from '@fiadofacil/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generado/prisma/client';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
const PERU = 5 * 60 * MINUTO; // UTC−5 todo el año

const ahora = Date.now();
const medianoche = Math.floor((ahora - PERU) / DIA) * DIA + PERU;

/** Un día anterior, a una hora de Perú: `hace(1, '18:30')` es ayer a las 6:30 p. m. */
const hace = (dias: number, hora: string): Date => {
  const [horas = 0, minutos = 0] = hora.split(':').map(Number);
  return new Date(medianoche - dias * DIA + (horas * 60 + minutos) * MINUTO);
};
/** Hoy, sin pasar a ayer aunque la app se levante justo después de medianoche. */
const hoyHace = (minutos: number): Date => new Date(Math.max(medianoche, ahora - minutos * MINUTO));

interface Extra {
  anulado?: { en: Date; motivo: string };
  /** El monto que tenía antes de editarlo. */
  editado?: { en: Date; montoAnterior: number; motivo: string };
}
interface Movimiento extends Extra {
  tipo: 'fiado' | 'pago';
  fecha: Date;
  monto: number;
  descripcion: string;
  medio: Medio | null;
}

const DESCRIPCION_PAGO: Record<Medio, string> = {
  efectivo: 'Pago en efectivo',
  yape: 'Pago por Yape',
  plin: 'Pago por Plin',
  transferencia: 'Pago por transferencia',
  otro: 'Pago',
};

// Los montos van en céntimos
const fiado = (fecha: Date, monto: number, descripcion: string, extra: Extra = {}): Movimiento => ({
  tipo: 'fiado',
  fecha,
  monto,
  descripcion,
  medio: null,
  ...extra,
});
const pago = (fecha: Date, monto: number, medio: Medio, extra: Extra = {}): Movimiento => ({
  tipo: 'pago',
  fecha,
  monto,
  descripcion: DESCRIPCION_PAGO[medio],
  medio,
  ...extra,
});

interface Cliente {
  nombre: string;
  celular: string;
  creadoEn: Date;
  movimientos: Movimiento[];
}
const cliente = (
  nombre: string,
  celular: string,
  creadoEn: Date,
  ...movimientos: Movimiento[]
): Cliente => ({ nombre, celular, creadoEn, movimientos });

const CLIENTES: Cliente[] = [
  // Don Pepe: el pago de S/ 30 deja dos fiados pagados y uno parcial; debe S/ 20
  cliente(
    'Pepe Pérez',
    '900000101',
    hace(27, '09:00'),
    fiado(hace(27, '09:10'), 1000, 'Arroz'),
    fiado(hace(20, '18:40'), 1500, 'Aceite'),
    fiado(hace(13, '11:25'), 2500, 'Gas'),
    pago(hace(8, '19:05'), 3000, 'yape'),
  ),
  // Doña María: hoy pagó los S/ 20 de ayer y quedan pendientes los S/ 5 de hoy
  cliente(
    'María Quispe',
    '900000102',
    hace(1, '17:30'),
    fiado(hace(1, '17:35'), 2000, 'Pollo y verduras'),
    fiado(hoyHace(40), 500, 'Pan y leche'),
    pago(hoyHace(35), 2000, 'efectivo'),
  ),
  // Cuenta saldada
  cliente(
    'Rosa Mamani',
    '900000103',
    hace(40, '10:00'),
    fiado(hace(40, '10:05'), 3500, 'Leche, azúcar y avena'),
    fiado(hace(30, '16:20'), 1850, 'Detergente y jabón'),
    pago(hace(9, '12:15'), 5350, 'plin'),
  ),
  // Fiado anulado con motivo
  cliente(
    'Luis Huamán',
    '900000104',
    hace(16, '08:30'),
    fiado(hace(16, '08:35'), 1250, 'Fideos y atún'),
    fiado(hace(6, '20:10'), 4800, 'Una caja de gaseosas', {
      anulado: { en: hace(6, '20:30'), motivo: 'Lo anoté en la cuenta equivocada' },
    }),
  ),
  // Fiado editado, con su historial
  cliente(
    'Carmen Flores',
    '900000105',
    hace(11, '13:00'),
    fiado(hace(11, '13:05'), 2000, 'Aceite y menestras', {
      editado: { en: hace(10, '09:15'), montoAnterior: 2500, motivo: 'Precio mal anotado' },
    }),
  ),
  // Pago anulado y anotado de nuevo
  cliente(
    'Jorge Ramos',
    '900000106',
    hace(22, '15:00'),
    fiado(hace(22, '15:05'), 6000, 'Víveres de la semana'),
    pago(hace(7, '18:00'), 5000, 'transferencia', {
      anulado: { en: hace(7, '18:10'), motivo: 'El monto correcto era S/ 15.00' },
    }),
    pago(hace(7, '18:12'), 1500, 'transferencia'),
  ),
  // Nombres parecidos, para la búsqueda
  cliente(
    'Salud Medina',
    '900000107',
    hace(18, '09:40'),
    fiado(hace(18, '09:45'), 1720, 'Huevos y mantequilla'),
  ),
  cliente(
    'Saludina Vargas',
    '900000108',
    hace(12, '10:10'),
    fiado(hace(12, '10:15'), 2350, 'Arroz y lentejas'),
    pago(hace(4, '17:50'), 1000, 'efectivo'),
  ),
  cliente(
    'Ana Salazar',
    '900000109',
    hace(25, '11:00'),
    fiado(hace(25, '11:05'), 890, 'Galletas y yogur'),
    fiado(hace(15, '19:30'), 1460, 'Café y azúcar'),
  ),
  cliente(
    'Víctor Salazar',
    '900000110',
    hace(5, '14:00'),
    fiado(hace(5, '14:05'), 3200, 'Balón de gas'),
  ),
  // Reabierta: saldó una cuenta y volvió a fiar
  cliente(
    'Elena Condori',
    '900000111',
    hace(35, '08:00'),
    fiado(hace(35, '08:05'), 2700, 'Leche y pañales'),
    pago(hace(21, '18:20'), 2700, 'yape'),
    fiado(hace(3, '08:45'), 1580, 'Pan, queso y jamón'),
  ),
  cliente(
    'Miguel Torres',
    '900000112',
    hace(33, '16:00'),
    fiado(hace(33, '16:05'), 8900, 'Víveres del mes'),
    fiado(hace(19, '12:40'), 2450, 'Detergente y lejía'),
  ),
  cliente(
    'Julia Cárdenas',
    '900000113',
    hace(14, '18:00'),
    fiado(hace(14, '18:05'), 1130, 'Atún y limones'),
    pago(hace(2, '19:40'), 500, 'yape'),
  ),
  cliente(
    'Pedro Rojas',
    '900000114',
    hace(9, '07:30'),
    fiado(hace(9, '07:35'), 640, 'Pan y mantequilla'),
  ),
  cliente(
    'Lucía Paredes',
    '900000115',
    hace(29, '12:00'),
    fiado(hace(29, '12:05'), 4300, 'Pollo, papas y arroz'),
    pago(hace(17, '20:00'), 2000, 'plin'),
    fiado(hace(10, '12:30'), 1900, 'Aceite y huevos'),
  ),
  cliente(
    'Raúl Choque',
    '900000116',
    hace(24, '19:00'),
    fiado(hace(24, '19:05'), 1500, 'Gaseosas y hielo'),
  ),
  cliente(
    'Teresa Núñez',
    '900000117',
    hace(8, '10:20'),
    fiado(hace(8, '10:25'), 2780, 'Leche, avena y quinua'),
  ),
  cliente(
    'Óscar Benites',
    '900000118',
    hace(31, '17:00'),
    fiado(hace(31, '17:05'), 12500, 'Víveres para la fiesta'),
    pago(hace(20, '11:10'), 6000, 'transferencia'),
  ),
  cliente(
    'Gladys Apaza',
    '900000119',
    hace(4, '09:00'),
    fiado(hace(4, '09:05'), 970, 'Jabón y champú'),
    fiado(hace(2, '09:20'), 730, 'Fideos y salsa de tomate'),
  ),
  cliente(
    'Fernando Ccori',
    '900000120',
    hace(13, '20:30'),
    fiado(hace(13, '20:35'), 2100, 'Pilas y focos'),
  ),
  cliente(
    'Sonia Valdivia',
    '900000121',
    hace(26, '15:30'),
    fiado(hace(26, '15:35'), 3650, 'Útiles de limpieza'),
    pago(hace(12, '16:45'), 1650, 'otro'),
  ),
  cliente(
    'Hugo Zegarra',
    '900000122',
    hace(1, '19:50'),
    fiado(hace(1, '19:55'), 1840, 'Pollo y gaseosa'),
  ),
  // Dos cuentas al día más
  cliente(
    'Nelly Arce',
    '900000123',
    hace(38, '13:20'),
    fiado(hace(38, '13:25'), 2240, 'Arroz y pollo'),
    pago(hace(23, '18:30'), 2240, 'efectivo'),
  ),
  cliente(
    'Iván Lazo',
    '900000124',
    hace(20, '08:10'),
    fiado(hace(20, '08:15'), 960, 'Desayuno para llevar'),
    pago(hace(6, '08:20'), 960, 'yape'),
  ),
  // Todavía sin movimientos
  cliente('Patricia Olivares', '900000125', hace(2, '16:00')),
];

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const porFecha = (a: Date, b: Date) => a.getTime() - b.getTime();

try {
  if ((await db.cliente.count()) > 0) {
    console.log('La base ya tiene clientes: no se cargan los datos de ejemplo');
  } else {
    // Todo o nada: si algo falla, la base sigue vacía
    await db.$transaction(
      async (tx) => {
        const anotados: (Movimiento & { clienteId: number })[] = [];
        for (const { movimientos, ...datos } of CLIENTES.toSorted((a, b) =>
          porFecha(a.creadoEn, b.creadoEn),
        )) {
          const { id } = await tx.cliente.create({
            data: { ...datos, nombreBusqueda: normalizar(datos.nombre) },
          });
          anotados.push(...movimientos.map((m) => ({ ...m, clienteId: id })));
        }
        // El id es la línea del cuaderno (ADR-05): se insertan en el orden en que se anotaron
        for (const m of anotados.toSorted((a, b) => porFecha(a.fecha, b.fecha))) {
          await tx.movimiento.create({
            data: {
              clienteId: m.clienteId,
              tipo: m.tipo,
              montoCentimos: m.monto,
              descripcion: m.descripcion,
              medio: m.medio,
              fechaCompra: m.fecha,
              registradoEn: m.fecha,
              anuladoEn: m.anulado?.en,
              motivoAnulacion: m.anulado?.motivo,
              cambios: m.editado && {
                create: {
                  campo: 'monto',
                  // El valor tal cual, en céntimos (E2.5 §1)
                  valorAnterior: String(m.editado.montoAnterior),
                  valorNuevo: String(m.monto),
                  motivo: m.editado.motivo,
                  creadoEn: m.editado.en,
                },
              },
            },
          });
        }
      },
      { timeout: 30_000 },
    );
    console.log(`Datos de ejemplo cargados: ${CLIENTES.length} clientes`);
  }
} finally {
  await db.$disconnect();
}
