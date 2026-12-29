import { ERRORES, type CodigoError } from '@fiadofacil/shared';

/** Un error del API (E2.6 §1). `message` y `campos` son textos de E2.4: se pueden mostrar. */
export class ErrorApi extends Error {
  override name = 'ErrorApi';

  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly campos: Readonly<Record<string, string>> = {},
    /** Solo en `CELULAR_REPETIDO`: el cliente que ya tiene ese celular. */
    readonly clienteId?: number,
    /**
     * No llegó una respuesta del API, o fue un 500: no se sabe si guardó lo que se envió, y puede
     * terminar de guardarlo después (E2.3 §5).
     */
    readonly sinRespuesta = false,
  ) {
    super(mensaje);
  }

  /** Se acabó el tiempo, se cortó la red o llegó algo fuera del contrato: E-09, sin detalles técnicos (E2.3 §5). */
  static sinRespuesta() {
    const { mensaje } = ERRORES.ERROR_INTERNO;
    return new ErrorApi('ERROR_INTERNO', mensaje, {}, undefined, true);
  }
}

const esObjeto = (dato: unknown): dato is Record<string, unknown> =>
  typeof dato === 'object' && dato !== null;

const esCodigo = (dato: unknown): dato is CodigoError =>
  typeof dato === 'string' && Object.hasOwn(ERRORES, dato);

const TIEMPO_LIMITE_MS = 15_000;

function leerError(cuerpo: unknown, status: number): ErrorApi {
  const error = esObjeto(cuerpo) ? cuerpo.error : undefined;
  if (!esObjeto(error) || !esCodigo(error.codigo) || typeof error.mensaje !== 'string')
    return ErrorApi.sinRespuesta();
  const campos: Record<string, string> = {};
  for (const [campo, mensaje] of Object.entries(esObjeto(error.campos) ? error.campos : {}))
    if (typeof mensaje === 'string') campos[campo] = mensaje;
  const clienteId = typeof error.clienteId === 'number' ? error.clienteId : undefined;
  // La base puede confirmar aunque el API ya haya respondido 500. Con un 4xx no se guardó nada
  return new ErrorApi(error.codigo, error.mensaje, campos, clienteId, status >= 500);
}

type Metodo = 'GET' | 'POST' | 'PATCH';

interface Opciones {
  query?: Readonly<Record<string, string | number | undefined>>;
  cuerpo?: unknown;
  signal?: AbortSignal | undefined;
}

export async function pedir<Respuesta>(
  metodo: Metodo,
  ruta: string,
  { query = {}, cuerpo, signal }: Opciones = {},
): Promise<Respuesta> {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(query))
    if (valor !== undefined && valor !== '') parametros.set(clave, String(valor));
  const url = `/api${ruta}${parametros.size > 0 ? `?${parametros}` : ''}`;

  const limite = new AbortController();
  const reloj = setTimeout(() => limite.abort(), TIEMPO_LIMITE_MS);
  const init: RequestInit = {
    method: metodo,
    signal: signal ? AbortSignal.any([signal, limite.signal]) : limite.signal,
  };
  if (cuerpo !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(cuerpo);
  }

  let ok: boolean;
  let status: number;
  let datos: unknown;
  try {
    const respuesta = await fetch(url, init);
    ({ ok, status } = respuesta);
    datos = await respuesta.json();
  } catch (error) {
    // Una petición cancelada no es un fallo: TanStack Query la descarta (N-5)
    if (signal?.aborted) throw error;
    throw ErrorApi.sinRespuesta();
  } finally {
    clearTimeout(reloj);
  }
  if (!ok) throw leerError(datos, status);
  return datos as Respuesta;
}
