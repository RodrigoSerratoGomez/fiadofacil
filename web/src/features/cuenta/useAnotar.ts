import {
  calcularCuenta,
  formatearSoles,
  nuevoMovimiento,
  solesACentimos,
  type Medio,
} from '@fiadofacil/shared';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, ErrorApi, type Cliente, type CuentaCliente, type MovimientoAnotado } from '../../api';
import { useAvisos } from '../../app/avisos';
import { olvidarListados } from '../../app/olvidarListados';
import { TEXTOS } from '../../textos';

/** Lo que se escribió, sin convertir: el API pasa los soles a céntimos. */
interface Escrito {
  monto: string;
  descripcion: string;
  fechaCompra: string;
  /** Si nadie la cambió, la fecha avanza sola con el reloj (RN-09). No va al API. */
  fechaAMano: boolean;
}
export type DatosPago = Escrito & { tipo: 'pago'; medio: Medio };
export type Datos = DatosPago | (Escrito & { tipo: 'fiado' });

export const centimosDe = ({ monto }: Escrito) => solesACentimos(monto.trim());

/** Lo que va al API. */
function cuerpoDe(datos: Datos) {
  const { monto, descripcion, fechaCompra } = datos;
  return datos.tipo === 'pago'
    ? { tipo: datos.tipo, monto, descripcion, fechaCompra, medio: datos.medio }
    : { tipo: datos.tipo, monto, descripcion, fechaCompra };
}

/** El `id` es el orden del cuaderno: lo que aún no tiene el suyo va después de todo (ADR-05). */
export const ID_PROVISIONAL = Number.MAX_SAFE_INTEGER;
export const esProvisional = ({ id }: Pick<MovimientoAnotado, 'id'>) => id === ID_PROVISIONAL;

export function provisional(datos: Datos): MovimientoAnotado {
  const { monto, descripcion, fechaCompra } = nuevoMovimiento.parse(datos);
  return {
    id: ID_PROVISIONAL,
    tipo: datos.tipo,
    monto,
    descripcion,
    medio: datos.tipo === 'pago' ? datos.medio : null,
    fechaCompra: fechaCompra.toISOString(),
    registradoEn: new Date().toISOString(),
    anulado: null,
    cambios: [],
  };
}

/** Un envío que no tuvo respuesta: el servidor pudo haberlo guardado. */
interface Envio {
  datos: Datos;
  /** Los movimientos que ya estaban antes de enviarlo: uno igual no cuenta. */
  conocidos: ReadonlySet<number>;
  /** Los T-79 que lo dieron por fallido: se quitan si la cuenta ya lo muestra. */
  avisos: number[];
}

/** Por cliente, y fuera del formulario: siguen ahí al salir de la cuenta y volver. */
const enviosSinRespuesta = new WeakMap<QueryClient, Map<number, Envio>>();
function sinRespuestaDe(consultas: QueryClient) {
  const envios = enviosSinRespuesta.get(consultas) ?? new Map<number, Envio>();
  enviosSinRespuesta.set(consultas, envios);
  return envios;
}

function encontrar({ datos, conocidos }: Envio, { movimientos }: CuentaCliente) {
  const buscado = provisional(datos);
  return movimientos.find(
    (m) =>
      !conocidos.has(m.id) &&
      m.tipo === buscado.tipo &&
      m.monto === buscado.monto &&
      m.descripcion === buscado.descripcion &&
      m.medio === buscado.medio &&
      Date.parse(m.fechaCompra) === Date.parse(buscado.fechaCompra),
  );
}

/** Un movimiento anotado y lo que se envió para anotarlo. */
export interface Anotado {
  movimiento: MovimientoAnotado;
  datos: Datos;
}

/** La fecha solo cuenta si se cambió a mano. */
export const esLoMismo = (a: Datos, b: Datos) =>
  a.tipo === b.tipo &&
  centimosDe(a) === centimosDe(b) &&
  a.descripcion.trim() === b.descripcion.trim() &&
  (a.fechaCompra === b.fechaCompra || (!a.fechaAMano && !b.fechaAMano)) &&
  (a.tipo === 'fiado' || b.tipo === 'fiado' || a.medio === b.medio);

export const claveAnotar = (clienteId: number) => ['anotar', clienteId];

/**
 * Anota un fiado o un pago. El pago es optimista (ADR-07): el saldo baja al instante y, si falla, vuelve.
 * Sin respuesta, antes de dar un error o de volver a enviar mira si ya quedó anotado (E2.3 §5).
 */
export function useAnotar({ id: clienteId, nombre }: Pick<Cliente, 'id' | 'nombre'>) {
  const consultas = useQueryClient();
  const { avisar, cerrar } = useAvisos();
  const queryKey = ['cuenta', clienteId];
  const sinRespuesta = sinRespuestaDe(consultas);

  const enLaCuenta = useRef(false);
  useEffect(() => {
    enLaCuenta.current = true;
    return () => {
      enLaCuenta.current = false;
    };
  }, []);

  /** Quita el provisional, pone el movimiento que llega y vuelve a calcular la cuenta. */
  const cambiarCuenta = (nuevo?: MovimientoAnotado) =>
    consultas.setQueryData<CuentaCliente>(queryKey, (antes) => {
      if (!antes) return antes;
      const otros: MovimientoAnotado[] = antes.movimientos.filter(
        ({ id }) => id !== ID_PROVISIONAL && id !== nuevo?.id,
      );
      return { ...antes, ...calcularCuenta(nuevo ? [...otros, nuevo] : otros) };
    });

  /**
   * Si la cuenta ya muestra el envío que no tuvo respuesta, queda resuelto y se olvida (E2.3 §5):
   * lo que se envíe después es otro movimiento, aunque sea igual.
   */
  const resolver = (cuenta: CuentaCliente): Anotado | undefined => {
    const envio = sinRespuesta.get(clienteId);
    const movimiento = envio && encontrar(envio, cuenta);
    if (!movimiento) return undefined;
    sinRespuesta.delete(clienteId);
    envio.avisos.forEach(cerrar);
    return { movimiento, datos: envio.datos };
  };

  const enviar = async (datos: Datos): Promise<Anotado> => {
    const conocidos = new Set(
      consultas.getQueryData<CuentaCliente>(queryKey)?.movimientos.map(({ id }) => id),
    );
    if (sinRespuesta.has(clienteId)) {
      const cuenta = await api.cuenta(clienteId).catch(() => {
        throw ErrorApi.sinRespuesta();
      });
      const anterior = resolver(cuenta);
      if (anterior) {
        consultas.setQueryData(queryKey, cuenta);
        return anterior;
      }
      sinRespuesta.delete(clienteId);
      for (const { id } of cuenta.movimientos) conocidos.add(id);
    }

    try {
      const { movimiento } = await api.registrarMovimiento(clienteId, cuerpoDe(datos));
      return { movimiento, datos };
    } catch (error) {
      if (!(error instanceof ErrorApi && error.sinRespuesta)) throw error;
      // Se recuerda aunque ahora no esté: el servidor podría terminar de guardarlo después
      sinRespuesta.set(clienteId, { datos, conocidos, avisos: [] });
      const cuenta = await api.cuenta(clienteId).catch(() => null);
      if (!cuenta) throw error;
      consultas.setQueryData(queryKey, cuenta);
      const anotado = resolver(cuenta);
      if (!anotado) throw error;
      return anotado;
    }
  };

  /** T-79: ya salió de la cuenta y el formulario no guarda lo que escribió. */
  const avisarSiSalio = (datos: Datos) => {
    if (enLaCuenta.current) return;
    const id = avisar({
      tipo: 'error',
      titulo: TEXTOS.anotar.falloAlSalir[datos.tipo](nombre),
      detalle: `${formatearSoles(centimosDe(datos))} · ${datos.descripcion.trim()}`,
      enlace: { a: `/clientes/${clienteId}`, texto: TEXTOS.anotar.verSuCuenta },
    });
    // El que espera respuesta puede ser otro: este aviso no es suyo
    const envio = sinRespuesta.get(clienteId);
    if (envio && esLoMismo(envio.datos, datos)) envio.avisos.push(id);
  };

  const { mutate } = useMutation({
    mutationKey: claveAnotar(clienteId),
    mutationFn: enviar,
    onMutate: async (datos) => {
      // Una recarga en curso traería el saldo de antes y pisaría el provisional
      await consultas.cancelQueries({ queryKey });
      if (datos.tipo === 'pago') cambiarCuenta(provisional(datos));
    },
    onSuccess: ({ movimiento, datos: anotados }, datos) => {
      cambiarCuenta(movimiento);
      // Se descubrió el envío anterior: este no salió
      if (!esLoMismo(anotados, datos)) avisarSiSalio(datos);
    },
    onError: (_, datos) => {
      cambiarCuenta();
      avisarSiSalio(datos);
    },
    onSettled: () => {
      void consultas.invalidateQueries({ queryKey });
      olvidarListados(consultas);
    },
  });
  return { mutate, resolver };
}

const CAMPOS = ['monto', 'medio', 'descripcion', 'fechaCompra'] as const;

/** Los errores del API que van junto a un campo; vacío si el error es general. */
export function erroresDeCampo(error: unknown) {
  if (!(error instanceof ErrorApi)) return [];
  const campos: Readonly<Record<string, string>> =
    error.codigo === 'PAGO_MAYOR_DEUDA' ? { monto: error.message } : error.campos;
  return CAMPOS.flatMap((campo) => {
    const message = campos[campo];
    return message ? [{ campo, type: error.codigo, message }] : [];
  });
}
