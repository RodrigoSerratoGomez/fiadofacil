import { NavLink, Outlet, useMatch, useNavigate } from 'react-router';
import { TEXTOS } from '../textos';
import { Icono, type NombreIcono } from '../ui/Icono';
import { AvisosFlotantes } from './AvisosFlotantes';
import { BotonTema, SelectorTema } from './SelectorTema';
import { useTema } from './tema';

const SECCIONES: readonly { a: string; icono: NombreIcono & keyof typeof TEXTOS.menu }[] = [
  { a: '/', icono: 'inicio' },
  { a: '/clientes?estado=con-deuda&orden=recientes', icono: 'clientes' }, // RN-24
  { a: '/fiados', icono: 'fiados' },
];

function Marca() {
  return (
    <span className="font-extrabold tracking-[-0.01em]">
      {TEXTOS.marca.inicio}
      <span className="ml-px rounded-md bg-acento px-1 text-sobre-acento">
        {TEXTOS.marca.resaltado}
      </span>
    </span>
  );
}

function Atras({ className }: { className: string }) {
  const navegar = useNavigate();
  // Si se entró por un enlace directo no hay a dónde volver: va a Mis clientes.
  // Se mira `idx`, que React Router guarda en el historial, porque cambiar de pestaña cambia la `key`
  const volver = () => {
    const estado: unknown = window.history.state;
    const hayAnterior =
      typeof estado === 'object' && estado !== null && 'idx' in estado && Number(estado.idx) > 0;
    return hayAnterior ? navegar(-1) : navegar('/clientes');
  };
  return (
    <button
      type="button"
      onClick={() => void volver()}
      className={`min-h-11 items-center gap-1 text-base font-semibold ${className}`}
    >
      <Icono nombre="atras" tamano={20} />
      {TEXTOS.atras}
    </button>
  );
}

export function Layout() {
  const tema = useTema();
  const enCuenta = useMatch('/clientes/:id') !== null;

  return (
    <div className="flex min-h-dvh flex-col pb-16 lg:flex-row lg:pb-0">
      <a
        href="#contenido"
        onClick={(e) => {
          // Sin navegar: una entrada más en el historial dejaría a «← Atrás» sin los filtros (ADR-06)
          e.preventDefault();
          document.querySelector('main')?.focus();
        }}
        className="sr-only z-20 rounded-[10px] bg-superficie font-bold focus:not-sr-only focus:fixed focus:top-1.5 focus:left-2 focus:px-4 focus:py-3"
      >
        {TEXTOS.irAlContenido}
      </a>

      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-borde bg-superficie pr-2 pl-4 text-[17px] lg:hidden">
        {enCuenta ? <Atras className="-ml-2 flex" /> : <Marca />}
        <BotonTema {...tema} />
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-3 border-t border-borde bg-superficie lg:sticky lg:inset-auto lg:top-0 lg:flex lg:h-dvh lg:w-65 lg:shrink-0 lg:flex-col lg:gap-1.5 lg:border-t-0 lg:bg-menu lg:px-4 lg:py-5 lg:[--foco:var(--foco-en-menu)] dark:lg:border-r">
        <div className="hidden px-3 pt-1 pb-5 text-xl text-white lg:block">
          <Marca />
        </div>
        {SECCIONES.map(({ a, icono }) => (
          <NavLink
            key={icono}
            to={a}
            end={a === '/'}
            className="group flex flex-col items-center justify-center gap-0.5 text-[13px] text-secundario lg:text-base aria-[current=page]:font-extrabold aria-[current=page]:text-tinta lg:min-h-11 lg:flex-row lg:justify-start lg:gap-2.5 lg:rounded-[10px] lg:px-3 lg:text-menu-tinta lg:aria-[current=page]:bg-acento lg:aria-[current=page]:text-sobre-acento"
          >
            <span className="flex h-8 w-14 items-center justify-center rounded-full group-aria-[current=page]:bg-acento group-aria-[current=page]:text-sobre-acento lg:size-auto">
              <Icono nombre={icono} />
            </span>
            {TEXTOS.menu[icono]}
          </NavLink>
        ))}
        <div className="mt-auto hidden lg:block">
          <SelectorTema {...tema} />
        </div>
      </nav>

      <AvisosFlotantes />

      <main
        id="contenido"
        tabIndex={-1}
        // En PC usa todo el ancho al lado del menú, hasta 1600 px; si sobra, se reparte a los dos lados
        className="flex w-full min-w-0 flex-col gap-4 p-4 outline-none lg:mx-auto lg:max-w-400 lg:gap-5 lg:px-10 lg:py-8"
      >
        {enCuenta && <Atras className="hidden self-start text-enlace lg:flex" />}
        <Outlet />
      </main>
    </div>
  );
}
