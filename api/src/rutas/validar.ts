import { ERRORES } from '@fiadofacil/shared';
import { ErrorApi } from '../error';

/** Lo que se usa de un esquema Zod de `shared`. */
interface Esquema<T> {
  safeParse(
    dato: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

/** Valida un cuerpo o una query; si falla, 400 con el primer mensaje de cada campo (N-2). */
export function validar<T>(esquema: Esquema<T>, dato: unknown): T {
  const resultado = esquema.safeParse(dato);
  if (resultado.success) return resultado.data;
  const campos: Record<string, string> = {};
  for (const { path, message } of resultado.error.issues)
    if (path.length > 0) campos[path.join('.')] ??= message;
  throw new ErrorApi('DATOS_INVALIDOS', ERRORES.DATOS_INVALIDOS.mensaje, { campos });
}
