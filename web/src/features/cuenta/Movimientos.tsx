import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Cliente, Movimiento } from '../../api';
import { TEXTOS } from '../../textos';
import { Vacio } from '../../ui/Estados';
import { TarjetaMovimiento, type NombreVentana } from './TarjetaMovimiento';
import { VentanaAnular } from './VentanaAnular';
import { VentanaCambios } from './VentanaCambios';
import { VentanaEditar } from './VentanaEditar';
import { leerVista, movimientosDe, VISTAS, type Vista } from './vistas';

const T = TEXTOS.cuenta;

const VENTANAS = { editar: VentanaEditar, anular: VentanaAnular, cambios: VentanaCambios };

/** Lo que mide el margen de los lados. */
const MARGEN = 16;

/**
 * El navegador da por vista una pestaña que asoma: la que recibe el foco con el teclado se ve entera (N-7).
 * Al tocarla no se mueve: el clic caería fuera.
 */
function mostrarEntera({ currentTarget: barra, target }: FocusEvent<HTMLElement>) {
  if (!target.matches(':focus-visible')) return;
  const { left, right } = barra.getBoundingClientRect();
  const pestana = target.getBoundingClientRect();
  if (pestana.left < left) barra.scrollLeft += pestana.left - left - MARGEN;
  else if (pestana.right > right) barra.scrollLeft += pestana.right - right + MARGEN;
}

interface Props {
  cliente: Pick<Cliente, 'id' | 'nombre'>;
  movimientos: readonly Movimiento[];
}

export function Movimientos({ cliente, movimientos }: Props) {
  const [params] = useSearchParams();
  const vista = leerVista(params.get('vista'));
  const visibles = movimientosDe(vista, movimientos);
  const [abierta, setAbierta] = useState<{ cual: NombreVentana; movimiento: Movimiento } | null>(
    null,
  );
  const Ventana = abierta && VENTANAS[abierta.cual];
  // El de ahora: si la cuenta se recarga con la ventana abierta, la ventana también cambia (E2.3 §5)
  const enVentana =
    abierta && (movimientos.find((m) => m.id === abierta.movimiento.id) ?? abierta.movimiento);

  const pestanas = useRef<HTMLElement>(null);
  const abridor = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (abierta || !abridor.current || abridor.current.isConnected) return;
    abridor.current = null;
    // El botón que la abrió ya no está, por ejemplo porque se anuló: el foco no se pierde (E2.3 §6)
    if (document.activeElement === document.body)
      pestanas.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
  }, [abierta, movimientos]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <nav
        ref={pestanas}
        aria-label={T.pestanas.nombre}
        onFocus={mostrarEntera}
        // La línea de abajo es una sombra interior: con un borde, las pestañas sobresalían 1 px para
        // taparlo y se podían desplazar en vertical
        className="-mx-4 flex gap-0.5 overflow-x-auto overflow-y-hidden px-4 shadow-[inset_0_-1px_var(--borde)] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
      >
        {(Object.keys(VISTAS) as Vista[]).map((opcion) => (
          <Link
            key={opcion}
            to={{ search: `?vista=${opcion}` }}
            // Una pestaña no es otra pantalla: «← Atrás» sale de la cuenta
            replace
            preventScrollReset
            aria-current={opcion === vista ? 'page' : undefined}
            className="flex min-h-11 shrink-0 items-center border-b-3 border-transparent px-2.5 whitespace-nowrap text-secundario -outline-offset-3 aria-[current=page]:border-tinta aria-[current=page]:font-extrabold aria-[current=page]:text-tinta"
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
              <TarjetaMovimiento
                movimiento={movimiento}
                alAbrir={(cual, boton) => {
                  abridor.current = boton;
                  setAbierta({ cual, movimiento });
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {enVentana && Ventana && (
        <Ventana cliente={cliente} movimiento={enVentana} alCerrar={() => setAbierta(null)} />
      )}
    </div>
  );
}
