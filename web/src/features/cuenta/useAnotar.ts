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
  /** Otros intentos de lo mismo, también sin respuesta: la fecha pudo avanzar con el reloj. */
  intentos: Datos[];
  /** Los movimientos que ya estaban antes de enviarlo: uno igual no cuenta. */
  conocidos: ReadonlySet<number>;
  /** Ya se dijo que falló. */
  conError: boolean;
}

interface Pendientes {
  sinRespuesta: Envio | null;
  /** Los T-79 de cada pago o fiado: se quitan si la cuenta ya lo muestra o si se anota con éxito. */
  fallidos: { datos: Datos; aviso: number }[];
}

/** Por cliente, y fuera del formulario: siguen ahí al salir de la cuenta y volver. */
const porCliente = new WeakMap<QueryClient, Map<number, Pendientes>>();
function pendientesDe(consultas: QueryClient, clienteId: number) {
  const clientes = porCliente.get(consultas) ?? new Map<number, Pendientes>();
  porCliente.set(consultas, clientes);
  const pendientes = clientes.get(clienteId) ?? { sinRespuesta: null, fallidos: [] };
  clientes.set(clienteId, pendientes);
  return pendientes;
}

function encontrar({ datos, intentos, conocidos }: Envio, { movimientos }: CuentaCliente) {
  const buscado = provisional(datos);
  const fechas = [datos, ...intentos].map((d) => Date.parse(provisional(d).fechaCompra));
  return movimientos.find(
    (m) =>
      !conocidos.has(m.id) &&
      m.tipo === buscado.tipo &&
      m.monto === buscado.monto &&
      m.descripcion === buscado.descripcion &&
      m.medio === buscado.medio &&
      fechas.includes(Date.parse(m.fechaCompra)),
  );
}

/** Un movimiento anotado y lo que se envió para anotarlo. */
export interface Anotado {
  movimiento: MovimientoAnotado;
  datos: Datos;
  /** Si se descubrió en la cuenta después de darlo por fallido: con un error en el formulario o con T-79. */
  antes?: 'error' | 'T-79' | undefined;
}

/** La fecha solo cuenta si se cambió a mano. */
export const esLoMismo = (a: Datos, b: Datos) =>
  a.tipo === b.tipo &&
  centimosDe(a) === centimosDe(b) &&
  a.descripcion.trim() === b.descripcion.trim() &&
  (a.fechaCompra === b.fechaCompra || (!a.fechaAMano && !b.fechaAMano)) &&
  (a.tipo === 'fiado' || b.tipo === 'fiado' || a.medio === b.medio);

/** T-80 con la descripción, que dice cuál es. */
export const pagoDescubierto = ({
  monto,
  descripcion,
}: Pick<MovimientoAnotado, 'monto' | 'descripcion'>) =>
  TEXTOS.anotar.pagoDescubierto(formatearSoles(monto), descripcion);

export const claveAnotar = (clienteId: number) => ['anotar', clienteId];

/**
 * Anota un fiado o un pago. El pago es optimista (ADR-07): el saldo baja al instante y, si falla, vuelve.
 * Sin respuesta, antes de dar un error o de volver a enviar mira si ya quedó anotado (E2.3 §5).
 */
export function useAnotar({ id: clienteId, nombre }: Pick<Cliente, 'id' | 'nombre'>) {
  const consultas = useQueryClient();
  const { avisar, cerrar } = useAvisos();
  const queryKey = ['cuenta', clienteId];
  const pendientes = pendientesDe(consultas, clienteId);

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

  /** Quita los T-79 de ese pago o fiado, y dice si había alguno. */
  const quitarFallidos = (datos: Datos) => {
    const suyos = pendientes.fallidos.filter((fallido) => esLoMismo(fallido.datos, datos));
    pendientes.fallidos = pendientes.fallidos.filter((fallido) => !suyos.includes(fallido));
    for (const { aviso } of suyos) cerrar(aviso);
    return suyos.length > 0;
  };

  /**
   * Si la cuenta ya muestra el envío que no tuvo respuesta, queda resuelto y se olvida (E2.3 §5):
   * lo que se envíe después es otro movimiento, aunque sea igual.
   */
  const resolver = (cuenta: CuentaCliente): Anotado | undefined => {
    const envio = pendientes.sinRespuesta;
    const movimiento = envio && encontrar(envio, cuenta);
    if (!movimiento) return undefined;
    pendientes.sinRespuesta = null;
    const { datos, conError } = envio;
    return {
      movimiento,
      datos,
      antes: quitarFallidos(datos) ? 'T-79' : conError ? 'error' : undefined,
    };
  };

  const enviar = async (datos: Datos): Promise<Anotado> => {
    const conocidos = new Set(
      consultas.getQueryData<CuentaCliente>(queryKey)?.movimientos.map(({ id }) => id),
    );
    const enDuda = pendientes.sinRespuesta;
    if (enDuda) {
      const cuenta = await api.cuentaAlTerminar(clienteId).catch(() => {
        throw ErrorApi.sinRespuesta();
      });
      const anterior = resolver(cuenta);
      if (anterior) {
        consultas.setQueryData(queryKey, cuenta);
        return anterior;
      }
      pendientes.sinRespuesta = null;
      for (const { id } of cuenta.movimientos) conocidos.add(id);
    }

    try {
      const { movimiento } = await api.registrarMovimiento(clienteId, cuerpoDe(datos));
      return { movimiento, datos };
    } catch (error) {
      const seRechazo = !(error instanceof ErrorApi && error.sinRespuesta);
      // Si ya había uno en duda, pudo terminar de guardarse justo antes de este
      if (seRechazo && !enDuda) throw error;
      // Se recuerda aunque ahora no esté: el servidor podría terminar de guardarlo después
      const intentos =
        enDuda && esLoMismo(enDuda.datos, datos) ? [enDuda.datos, ...enDuda.intentos] : [];
      const envio = seRechazo && enDuda ? enDuda : { datos, intentos, conocidos, conError: false };
      pendientes.sinRespuesta = envio;
      const cuenta = await api.cuentaAlTerminar(clienteId).catch(() => null);
      if (cuenta) consultas.setQueryData(queryKey, cuenta);
      const anotado = cuenta && resolver(cuenta);
      if (anotado) return anotado;
      envio.conError = true;
      if (seRechazo && cuenta) pendientes.sinRespuesta = null;
      throw error;
    }
  };

  /** T-79: ya salió de la cuenta y el formulario no guarda lo que escribió. */
  const avisarSiSalio = (datos: Datos) => {
    if (enLaCuenta.current) return;
    const aviso = avisar({
      tipo: 'error',
      titulo: TEXTOS.anotar.falloAlSalir[datos.tipo](nombre),
      detalle: `${formatearSoles(centimosDe(datos))} · ${datos.descripcion.trim()}`,
      enlace: { a: `/clientes/${clienteId}`, texto: TEXTOS.anotar.verSuCuenta },
    });
    pendientes.fallidos.push({ datos, aviso });
  };

  const { mutate } = useMutation({
    mutationKey: claveAnotar(clienteId),
    mutationFn: enviar,
    onMutate: async (datos) => {
      // Una recarga en curso traería el saldo de antes y pisaría el provisional
      await consultas.cancelQueries({ queryKey });
      if (datos.tipo === 'pago') cambiarCuenta(provisional(datos));
    },
    onSuccess: ({ movimiento, datos: anotados, antes }, datos) => {
      cambiarCuenta(movimiento);
      quitarFallidos(anotados);
      // Si ya se había dado por fallido, T-80 lo corrige donde esté la persona
      if (antes && anotados.tipo === 'pago' && !enLaCuenta.current)
        avisar({ tipo: 'exito', titulo: pagoDescubierto(movimiento) });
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
