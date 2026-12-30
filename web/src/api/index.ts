import type {
  anulacion,
  cambioCliente,
  cambioFiado,
  Cuenta,
  FiltrosClientes,
  FiltrosFiados,
  nuevoCliente,
  nuevoMovimiento,
} from '@fiadofacil/shared';
import { pedir } from './http';
import type {
  Cliente,
  CuentaCliente,
  Movimiento,
  MovimientoAnotado,
  PaginaClientes,
  PaginaFiados,
  Resumen,
} from './tipos';

export { ErrorApi } from './http';
export type * from './tipos';

/**
 * Lo que escribió el usuario, no la salida del esquema: el API valida y convierte
 * los soles a céntimos, y enviar la salida los convertiría dos veces.
 */
type Entrada<Esquema extends { '~standard': { types?: { input: unknown } | undefined } }> =
  NonNullable<Esquema['~standard']['types']>['input'];

// Una función por ruta de E2.6 §2. El `signal` cancela la petición (N-5).
export const api = {
  /** R-02 */
  resumen: (signal?: AbortSignal) => pedir<Resumen>('GET', '/resumen', { signal }),

  /** R-03 */
  clientes: (filtros: Partial<FiltrosClientes>, signal?: AbortSignal) =>
    pedir<PaginaClientes>('GET', '/clientes', { query: filtros, signal }),

  /** R-04 */
  crearCliente: (datos: Entrada<typeof nuevoCliente>, signal?: AbortSignal) =>
    pedir<{ cliente: Cliente }>('POST', '/clientes', { cuerpo: datos, signal }),

  /** R-05 */
  editarCliente: (id: number, datos: Entrada<typeof cambioCliente>, signal?: AbortSignal) =>
    pedir<{ cliente: Cliente }>('PATCH', `/clientes/${id}`, { cuerpo: datos, signal }),

  /** R-06 */
  cuenta: (id: number, signal?: AbortSignal) =>
    pedir<CuentaCliente>('GET', `/clientes/${id}`, { signal }),

  /** R-06 cuando termine lo que se esté guardando en la cuenta: dice si quedó un envío en duda (E2.3 §5). */
  cuentaAlTerminar: (id: number) =>
    pedir<CuentaCliente>('GET', `/clientes/${id}`, { query: { esperar: 1 } }),

  /** R-07 */
  registrarMovimiento: (
    clienteId: number,
    datos: Entrada<typeof nuevoMovimiento>,
    signal?: AbortSignal,
  ) =>
    pedir<{ movimiento: Movimiento; cuenta: Cuenta<MovimientoAnotado> }>(
      'POST',
      `/clientes/${clienteId}/movimientos`,
      { cuerpo: datos, signal },
    ),

  /** R-08 */
  editarFiado: (id: number, datos: Entrada<typeof cambioFiado>, signal?: AbortSignal) =>
    pedir<{ movimiento: Movimiento }>('PATCH', `/movimientos/${id}`, { cuerpo: datos, signal }),

  /** R-09 */
  anular: (id: number, datos: Entrada<typeof anulacion>, signal?: AbortSignal) =>
    pedir<{ movimiento: Movimiento }>('POST', `/movimientos/${id}/anulacion`, {
      cuerpo: datos,
      signal,
    }),

  /** R-10 */
  fiados: (filtros: Partial<FiltrosFiados>, signal?: AbortSignal) =>
    pedir<PaginaFiados>('GET', '/fiados', { query: filtros, signal }),
};
