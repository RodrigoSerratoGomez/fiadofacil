import { useCallback, useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router';

interface FiltrosBase {
  q: string;
  pagina: number;
  porPagina: number;
}

/** Lo que el hook usa de un esquema de filtros de `shared`. */
interface EsquemaFiltros<Filtros> {
  safeParse(
    dato: unknown,
  ):
    | { success: true; data: Filtros }
    | { success: false; error: { issues: readonly { path: readonly PropertyKey[] }[] } };
}

/** Un parámetro inválido vuelve a su valor por defecto; los demás se respetan (E2.6 §1). */
function leerFiltros<Filtros>(esquema: EsquemaFiltros<Filtros>, params: URLSearchParams): Filtros {
  const datos = Object.fromEntries(params);
  delete datos.porPagina; // No es un filtro de la URL: siempre 10 (RN-26)
  const leido = esquema.safeParse(datos);
  if (leido.success) return leido.data;

  for (const { path } of leido.error.issues) delete datos[String(path[0])];
  const corregido = esquema.safeParse(datos);
  if (corregido.success) return corregido.data;
  throw new Error('El esquema de filtros necesita un valor por defecto en cada campo');
}

/** Marca la entrada del historial que creó el buscador. */
export const ESCRIBIENDO = 'escribiendo-busqueda';

/**
 * Los filtros de un listado viven en la URL (N-4, ADR-06).
 * Varios cambios a la vez van en una sola llamada a `cambiar`.
 * Con `reemplazar`, la vista actual no queda en el historial.
 */
export function useFiltrosUrl<Filtros extends FiltrosBase>(esquema: EsquemaFiltros<Filtros>) {
  const [params, setParams] = useSearchParams();
  const estadoHistorial: unknown = useLocation().state;
  const filtros = useMemo(() => leerFiltros(esquema, params), [esquema, params]);

  const cambiar = useCallback(
    (cambios: Partial<Omit<Filtros, 'porPagina'>>, { reemplazar = false } = {}) => {
      // Todo cambio que no sea de página vuelve a la 1 (RN-26)
      const nuevos = { ...filtros, pagina: 1, ...cambios };
      const siguientes = new URLSearchParams(params);
      for (const [clave, valor] of Object.entries(nuevos)) {
        if (valor === undefined || valor === '' || clave === 'porPagina') siguientes.delete(clave);
        else siguientes.set(clave, String(valor));
      }
      // Una búsqueda es una sola vista: «Atrás» la deja entera, no letra por letra
      const escribe = Object.keys(cambios).join() === 'q';
      setParams(siguientes, {
        replace: reemplazar || (escribe && estadoHistorial === ESCRIBIENDO),
        state: escribe ? ESCRIBIENDO : null,
      });
    },
    [estadoHistorial, filtros, params, setParams],
  );

  return { filtros, cambiar };
}
