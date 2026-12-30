import { calcularCuenta, formatearSoles } from '@fiadofacil/shared';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import { api, ErrorApi, type Cliente, type CuentaCliente, type Movimiento } from '../../api';
import { useAvisos } from '../../app/avisos';
import { olvidarListados } from '../../app/olvidarListados';
import { TEXTOS } from '../../textos';

/** Lo que recibe cada ventana de un movimiento. */
export interface PropsVentana {
  cliente: Pick<Cliente, 'id' | 'nombre'>;
  /** Como está ahora en la cuenta: cambia si se recarga con la ventana abierta (E2.3 §5). */
  movimiento: Movimiento;
  alCerrar: () => void;
}

interface Opciones<Datos, Nombre extends string> extends PropsVentana {
  enviar: (datos: Datos) => Promise<{ movimiento: Movimiento }>;
  /** De lo enviado, lo que el movimiento todavía no muestra; `null` si ya lo muestra todo. */
  queFalta: (datos: Datos, movimiento: Movimiento) => Datos | null;
  /** Lo enviado sí se guardó: dice si, además, queda algo escrito sin guardar. */
  hayMas?: (guardado: Datos) => boolean;
  /** T-82 */
  falloAlSalir: string;
  /** Los de la ventana, en el orden en que se ven. */
  campos: readonly Nombre[];
  /** Pone el mensaje del API junto a su campo. */
  alFallarCampo: (campo: Nombre, error: { type: string; message: string }) => void;
}

const sinRespuesta = (error: unknown) => error instanceof ErrorApi && error.sinRespuesta;

/** Los movimientos con un envío que no tuvo respuesta: siguen aquí al cerrar la ventana y volver a abrirla. */
const enDuda = new WeakMap<QueryClient, Set<number>>();
function enDudaDe(consultas: QueryClient) {
  const ids = enDuda.get(consultas) ?? new Set<number>();
  enDuda.set(consultas, ids);
  return ids;
}

/**
 * Edita o anula un movimiento. No es optimista: la cuenta cambia con la respuesta (RN-11).
 * Sin respuesta, antes de dar un error o de volver a enviar mira si ya quedó guardado (E2.3 §5).
 */
export function useCorregir<Datos, Nombre extends string>({
  cliente,
  movimiento,
  alCerrar,
  enviar,
  queFalta,
  hayMas,
  falloAlSalir,
  campos,
  alFallarCampo,
}: Opciones<Datos, Nombre>) {
  const consultas = useQueryClient();
  const { avisar } = useAvisos();
  // Un doble Enter envía una sola vez: no espera a que se vuelva a dibujar, como `isPending`
  const enCurso = useRef(false);
  const queryKey = ['cuenta', cliente.id];
  const { id } = movimiento;

  const enLaCuenta = useRef(false);
  useEffect(() => {
    enLaCuenta.current = true;
    return () => {
      enLaCuenta.current = false;
    };
  }, []);

  const mirar = async () => {
    const cuenta = await api.cuentaAlTerminar(cliente.id).catch(() => null);
    return cuenta?.movimientos.find((m) => m.id === id);
  };

  const enCache = () =>
    consultas.getQueryData<CuentaCliente>(queryKey)?.movimientos.find((m) => m.id === id);

  const guardarUnaVez = async (datos: Datos): Promise<Movimiento> => {
    const dudosos = enDudaDe(consultas);
    const dudaba = dudosos.has(id);
    let porEnviar = datos;
    if (dudaba) {
      const actual = await mirar();
      if (!actual) throw ErrorApi.sinRespuesta();
      dudosos.delete(id);
      const falta = queFalta(datos, actual);
      if (!falta) return actual;
      porEnviar = falta;
    }
    const yaSeVeia = !queFalta(porEnviar, enCache() ?? movimiento);
    try {
      return (await enviar(porEnviar)).movimiento;
    } catch (error) {
      // Si ya había uno en duda, pudo terminar de guardarse justo antes de este
      if (!sinRespuesta(error) && !dudaba) throw error;
      // Una recarga pudo mostrarlo mientras se guardaba
      const actual = (await mirar()) ?? (yaSeVeia ? undefined : enCache());
      if (actual && !queFalta(porEnviar, actual)) return actual;
      // Se recuerda aunque ahora no esté: el servidor podría terminar de guardarlo después
      if (sinRespuesta(error)) dudosos.add(id);
      throw error;
    }
  };

  const { mutate, isPending, error, variables, reset } = useMutation({
    mutationFn: guardarUnaVez,
    onSuccess: (guardado) => {
      // Se ve aunque después falle la recarga. Solo ese: puede haber un pago guardándose
      consultas.setQueryData<CuentaCliente>(
        queryKey,
        (antes) =>
          antes && {
            ...antes,
            ...calcularCuenta(antes.movimientos.map((m) => (m.id === id ? guardado : m))),
          },
      );
    },
    onError: () => {
      if (enLaCuenta.current) return;
      const { monto, descripcion } = enCache() ?? movimiento;
      avisar({
        tipo: 'error',
        titulo: falloAlSalir,
        detalle: `${formatearSoles(monto)} · ${descripcion}`,
        enlace: { a: `/clientes/${cliente.id}`, texto: TEXTOS.anotar.verSuCuenta },
      });
    },
    // También si falla: con un 409, la cuenta cambió en otra parte
    onSettled: () => {
      void consultas.invalidateQueries({ queryKey });
      olvidarListados(consultas);
    },
  });

  const sinResolver = sinRespuesta(error) ? variables : undefined;

  const alCambiar = useEffectEvent(() => {
    if (sinResolver === undefined || queFalta(sinResolver, movimiento)) return;
    // La cuenta ya muestra lo que se quedó sin respuesta: no falló
    if (hayMas?.(sinResolver)) reset();
    else alCerrar();
  });
  const { monto, descripcion, fechaCompra } = movimiento;
  const anulado = movimiento.anulado !== null;
  useEffect(() => alCambiar(), [monto, descripcion, fechaCompra, anulado]);

  const guardar = (datos: Datos) => {
    if (enCurso.current) return;
    enCurso.current = true;
    mutate(datos, {
      onSuccess: alCerrar,
      onError: (fallo) => {
        if (!(fallo instanceof ErrorApi)) return;
        // Al revés, para que el foco quede en el primero
        for (const campo of campos.toReversed()) {
          const message = fallo.campos[campo];
          if (message) alFallarCampo(campo, { type: fallo.codigo, message });
        }
      },
      onSettled: () => (enCurso.current = false),
    });
  };

  const general =
    error instanceof ErrorApi && !campos.some((campo) => error.campos[campo])
      ? error.message
      : null;
  return { guardar, guardando: isPending, errorGeneral: general, sinResolver };
}
