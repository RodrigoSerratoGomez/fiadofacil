import { createContext, useContext } from 'react';

export interface Aviso {
  tipo: 'error' | 'exito';
  titulo: string;
  detalle?: string;
  enlace?: { a: string; texto: string };
  boton?: { texto: string; alPulsar: () => void };
}

export type AvisoVisible = Aviso & { id: number };

export interface Avisos {
  avisos: readonly AvisoVisible[];
  /** Muestra un aviso y devuelve su `id`, para cerrarlo. */
  avisar: (aviso: Aviso) => number;
  /** Quita ese aviso, si todavía se ve. */
  cerrar: (id: number) => void;
}

export const ContextoAvisos = createContext<Avisos | null>(null);

export function useAvisos(): Avisos {
  const avisos = useContext(ContextoAvisos);
  if (!avisos) throw new Error('Falta <ProveedorAvisos>');
  return avisos;
}
