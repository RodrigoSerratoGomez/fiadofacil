import { formatearSoles } from './dinero';
import type { Medio } from './dominio/cuenta';

const MAXIMO_FIADOS = 10;

/** Como en las descripciones de T-44: «Otro» no se nombra. */
const TEXTO_MEDIO: Record<Medio, string> = {
  efectivo: ' en efectivo',
  yape: ' por Yape',
  plin: ' por Plin',
  transferencia: ' por transferencia',
  otro: '',
};

// Con el año: sin él, `es-PE` quita los ceros («5/12»)
const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Lima',
});
/** «05/12», en hora de Perú (RN-29). */
const dia = (fecha: Date | string): string => formatoFecha.format(new Date(fecha)).slice(0, 5);

export interface DatosMensaje {
  nombre: string;
  /** En céntimos, como todos los montos. */
  saldo: number;
  movimientos: readonly {
    id: number;
    estado: string | null;
    descripcion: string;
    falta: number;
    fechaCompra: Date | string;
  }[];
  ultimoPago: { monto: number; medio: Medio | null; fechaCompra: Date | string } | null;
}

/** El mensaje de cobro de E2.4 §4 (RN-28). El nombre va como está guardado; los fiados, los más antiguos primero. */
export function armarMensajeWhatsApp({
  nombre,
  saldo,
  movimientos,
  ultimoPago,
}: DatosMensaje): string {
  const porCobrar = movimientos
    .filter((m) => m.estado === 'pendiente' || m.estado === 'parcial')
    .toSorted((a, b) => a.id - b.id);
  const lineas = [`Hola ${nombre} 👋`, `Tu cuenta: ${formatearSoles(saldo)}`];
  for (const { fechaCompra, descripcion, falta } of porCobrar.slice(0, MAXIMO_FIADOS))
    lineas.push(`• ${dia(fechaCompra)} ${descripcion}: faltan ${formatearSoles(falta)}`);
  if (porCobrar.length > MAXIMO_FIADOS) lineas.push(`y ${porCobrar.length - MAXIMO_FIADOS} más`);
  if (ultimoPago) {
    const medio = TEXTO_MEDIO[ultimoPago.medio ?? 'otro'];
    lineas.push(
      `Último pago: ${formatearSoles(ultimoPago.monto)}${medio} el ${dia(ultimoPago.fechaCompra)}`,
    );
  }
  lineas.push('¡Gracias!');
  return lineas.join('\n');
}
