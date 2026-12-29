import type { QueryClient } from '@tanstack/react-query';

/**
 * Después de guardar, los listados se vuelven a pedir desde cero. Con `invalidateQueries`, al volver
 * se vería por un instante lo de antes («Nadie te debe ahora» con un fiado recién anotado).
 */
export function olvidarListados(consultas: QueryClient) {
  for (const clave of ['clientes', 'fiados', 'resumen'])
    void consultas.resetQueries({ queryKey: [clave] });
}
