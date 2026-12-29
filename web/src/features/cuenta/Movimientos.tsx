import { Link, useSearchParams } from 'react-router';
import type { Movimiento } from '../../api';
import { TEXTOS } from '../../textos';
import { Vacio } from '../../ui/Estados';
import { TarjetaMovimiento } from './TarjetaMovimiento';
import { leerVista, movimientosDe, VISTAS, type Vista } from './vistas';

const T = TEXTOS.cuenta;

export function Movimientos({ movimientos }: { movimientos: readonly Movimiento[] }) {
  const [params] = useSearchParams();
  const vista = leerVista(params.get('vista'));
  const visibles = movimientosDe(vista, movimientos);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <nav
        aria-label={T.pestanas.nombre}
        className="-mx-4 flex gap-0.5 overflow-x-auto border-b border-borde px-4 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        {(Object.keys(VISTAS) as Vista[]).map((opcion) => (
          <Link
            key={opcion}
            to={{ search: `?vista=${opcion}` }}
            // Una pestaña no es otra pantalla: «← Atrás» sale de la cuenta
            replace
            preventScrollReset
            aria-current={opcion === vista ? 'page' : undefined}
            className="-mb-px flex min-h-11 shrink-0 items-center border-b-3 border-transparent px-2.5 whitespace-nowrap text-secundario -outline-offset-3 aria-[current=page]:border-tinta aria-[current=page]:font-extrabold aria-[current=page]:text-tinta"
          >
            {T.pestanas[opcion](movimientosDe(opcion, movimientos).length)}
          </Link>
        ))}
      </nav>
      {visibles.length === 0 ? (
        <Vacio titulo={T.vacios[movimientos.length === 0 ? 'todo' : vista]} />
      ) : (
        <ul className="flex flex-col gap-2">
          {visibles.map((movimiento) => (
            <li key={movimiento.id}>
              <TarjetaMovimiento movimiento={movimiento} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
