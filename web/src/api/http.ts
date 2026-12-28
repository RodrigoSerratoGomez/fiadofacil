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
  ) {
    super(mensaje);
  }
}

const esObjeto = (dato: unknown): dato is Record<string, unknown> =>
  typeof dato === 'object' && dato !== null;

const esCodigo = (dato: unknown): dato is CodigoError =>
  typeof dato === 'string' && Object.hasOwn(ERRORES, dato);

/** Sin red o con una respuesta fuera del contrato: E-09, sin detalles técnicos (E2.3 §5). */
const errorInterno = () => new ErrorApi('ERROR_INTERNO', ERRORES.ERROR_INTERNO.mensaje);

function leerError(cuerpo: unknown): ErrorApi {
  const error = esObjeto(cuerpo) ? cuerpo.error : undefined;
  if (!esObjeto(error) || !esCodigo(error.codigo) || typeof error.mensaje !== 'string')
    return errorInterno();
  const campos: Record<string, string> = {};
  for (const [campo, mensaje] of Object.entries(esObjeto(error.campos) ? error.campos : {}))
    if (typeof mensaje === 'string') campos[campo] = mensaje;
  const clienteId = typeof error.clienteId === 'number' ? error.clienteId : undefined;
  return new ErrorApi(error.codigo, error.mensaje, campos, clienteId);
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

  const init: RequestInit = { method: metodo, signal: signal ?? null };
  if (cuerpo !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(cuerpo);
  }

  let ok: boolean;
  let datos: unknown;
  try {
    const respuesta = await fetch(url, init);
    ok = respuesta.ok;
    datos = await respuesta.json();
  } catch (error) {
    // Una petición cancelada no es un fallo: TanStack Query la descarta (N-5)
    if (signal?.aborted) throw error;
    throw errorInterno();
  }
  if (!ok) throw leerError(datos);
  return datos as Respuesta;
}
