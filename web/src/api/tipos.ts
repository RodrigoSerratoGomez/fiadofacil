import type { Calculado, Cuenta, EstadoFiado, MovimientoBase } from '@fiadofacil/shared';

// Respuestas de E2.6 §2: montos en céntimos y fechas en ISO 8601

export interface Cliente {
  id: number;
  nombre: string;
  celular: string;
  creadoEn: string;
}

export interface Resumen {
  totalPorCobrar: number;
  clientesQueDeben: number;
  totalClientes: number;
  fiadosSinPagar: number;
  cuentasPorCerrar: number;
}

export interface Pagina<Item> {
  items: Item[];
  pagina: number;
  porPagina: number;
  total: number;
}

export interface ClienteListado {
  id: number;
  nombre: string;
  celular: string;
  saldo: number;
  ultimoMovimientoEn: string;
  saldadaEl: string | null;
  sinPagarDesde: string | null;
  sinMovimientos: boolean;
}

export interface PaginaClientes extends Pagina<ClienteListado> {
  totalSinFiltro: number;
}

export interface Anulacion {
  en: string;
  motivo: string;
}

export interface FiadoListado {
  id: number;
  cliente: Pick<Cliente, 'id' | 'nombre' | 'celular'>;
  descripcion: string;
  monto: number;
  cubierto: number;
  falta: number;
  estado: EstadoFiado;
  fechaCompra: string;
  registradoEn: string;
  editado: boolean;
  anulado: Anulacion | null;
}

export interface PaginaFiados extends Pagina<FiadoListado> {
  filtroCliente: Pick<Cliente, 'id' | 'nombre'> | null;
}

/** Los valores llegan tal cual (E2.6 §3): el monto en céntimos y la fecha en ISO 8601. */
export type Cambio = { motivo: string | null; en: string } & (
  | { campo: 'monto'; anterior: number; nuevo: number }
  | { campo: 'descripcion' | 'fechaCompra'; anterior: string; nuevo: string }
);

/** Lo anotado, sin lo que calcula `calcularCuenta`. */
export interface MovimientoAnotado extends MovimientoBase<string> {
  descripcion: string;
  registradoEn: string;
  anulado: Anulacion | null;
  cambios: Cambio[];
}

export type Movimiento = Calculado<MovimientoAnotado>;

export interface CuentaCliente {
  cliente: Cliente;
  cuenta: Cuenta<MovimientoAnotado>;
  movimientos: Movimiento[];
}
