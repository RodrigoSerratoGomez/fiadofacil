import { calcularCuenta, formatearSoles } from '@fiadofacil/shared';
import type { Movimiento, MovimientoAnotado } from '../../api';
import { TEXTOS } from '../../textos';

const T = TEXTOS.confirmarPago;

/** T-60: qué fiados quedan pagados con este pago y cuál sigue (RN-13). */
export function loQueCubre(movimientos: readonly Movimiento[], pago: MovimientoAnotado): string {
  const faltaba = new Map(movimientos.map(({ id, falta }) => [id, falta]));
  const fiados = calcularCuenta<MovimientoAnotado>([...movimientos, pago]).movimientos.filter(
    ({ id }) => (faltaba.get(id) ?? 0) > 0,
  );
  const pagados = fiados.filter(({ falta }) => falta === 0).map(({ descripcion }) => descripcion);
  // El primero que no queda pagado: el pago lo cubre a medias o no lo alcanza
  const siguiente = fiados.find(({ falta }) => falta > 0);
  const partes = [];
  if (pagados.length > 0) partes.push(T.quedanPagados(pagados));
  if (siguiente) {
    const { id, descripcion, falta } = siguiente;
    partes.push(
      falta < (faltaba.get(id) ?? 0)
        ? T.quedaParcial(descripcion, formatearSoles(falta))
        : T.siguePendiente(descripcion),
    );
  }
  return T.primeroLoAntiguo(partes);
}
