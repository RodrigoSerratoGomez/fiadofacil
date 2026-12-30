import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router';
import { TEXTOS } from '../textos';
import { Boton, EnlaceBoton } from '../ui/Boton';
import { BloqueError, BloqueExito } from '../ui/Estados';
import { Icono } from '../ui/Icono';
import { ContextoAvisos, useAvisos, type Aviso, type AvisoVisible } from './avisos';

const EXITO_VISIBLE_MS = 5_000;

/** Todo el contenedor va del color del aviso, también la ✕ (E2.3 §5). */
const DE_TIPO = {
  error: { Bloque: BloqueError, color: 'border-error bg-error-fondo text-error' },
  exito: { Bloque: BloqueExito, color: 'border-pagado bg-pagado-fondo text-pagado' },
};

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<readonly AvisoVisible[]>([]);
  const siguiente = useRef(0);
  const avisar = useCallback((aviso: Aviso) => {
    // Con `id` propio, al cerrar uno los demás siguen con su cuenta
    const id = siguiente.current++;
    setAvisos((antes) => [...antes, { ...aviso, id }]);
    return id;
  }, []);
  const cerrar = useCallback(
    (id: number) => setAvisos((antes) => antes.filter((aviso) => aviso.id !== id)),
    [],
  );
  const valor = useMemo(() => ({ avisos, avisar, cerrar }), [avisos, avisar, cerrar]);
  return <ContextoAvisos value={valor}>{children}</ContextoAvisos>;
}

/** Lo que tenía el foco desaparece: pasa al contenido, sin mover la pantalla (N-7). */
const enfocarContenido = () => document.querySelector('main')?.focus({ preventScroll: true });

function Flotante({ aviso }: { aviso: AvisoVisible }) {
  const { cerrar } = useAvisos();
  const { tipo, titulo, detalle, enlace, boton } = aviso;
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const quitar = () => {
    enfocarContenido();
    cerrar(aviso.id);
  };
  const seguirEnlace = () => {
    quitar();
    // Al cambiar de pantalla, el foco va solo al título. Si ya está en ella, no cambia nada
    if (enlace?.a === pathname) document.querySelector<HTMLElement>('main h1')?.focus();
  };

  // Los éxitos se cierran solos; los errores, no (E2.3 §5)
  useEffect(() => {
    if (tipo !== 'exito') return;
    const reloj = setTimeout(() => cerrar(aviso.id), EXITO_VISIBLE_MS);
    return () => clearTimeout(reloj);
  }, [tipo, cerrar, aviso.id]);
  // También un error se quita solo si la cuenta ya muestra ese movimiento
  useLayoutEffect(() => {
    const nodo = ref.current;
    return () => {
      if (nodo?.contains(document.activeElement)) enfocarContenido();
    };
  }, []);

  const { Bloque, color } = DE_TIPO[tipo];
  return (
    <div
      ref={ref}
      data-aviso
      className={`pointer-events-auto flex flex-col gap-2 rounded-[10px] border p-2 shadow-lg ${color}`}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <Bloque titulo={titulo} {...(detalle && { detalle })} />
        </div>
        <button
          type="button"
          aria-label={TEXTOS.cerrar}
          onClick={quitar}
          className="flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <Icono nombre="cerrar" tamano={20} />
        </button>
      </div>
      {enlace && (
        <EnlaceBoton to={enlace.a} onClick={seguirEnlace} className="self-start">
          {enlace.texto}
        </EnlaceBoton>
      )}
      {boton && (
        <Boton
          onClick={() => {
            quitar();
            boton.alPulsar();
          }}
          className="self-start"
        >
          {boton.texto}
        </Boton>
      )}
    </div>
  );
}

/** Si los avisos tapan lo que tiene el foco o su etiqueta, la página baja lo justo (N-7). */
function descubrirLoEnfocado(contenedor: HTMLElement | null) {
  const conFoco = document.activeElement;
  // Una ventana se ve encima de los avisos: la página de atrás no se mueve
  if (
    !contenedor ||
    !conFoco?.matches('main :is(a, button, input, select)') ||
    conFoco.closest('dialog')
  )
    return;
  const { top, bottom, left, right } = conFoco.getBoundingClientRect();
  const etiqueta = conFoco instanceof HTMLInputElement && conFoco.labels?.[0];
  const desde = etiqueta ? Math.min(top, etiqueta.getBoundingClientRect().top) : top;
  // Cuenta lo que se ve de cada aviso, no el margen transparente que los rodea
  const tapado = [...contenedor.querySelectorAll('[data-aviso]')].some((nodo) => {
    const aviso = nodo.getBoundingClientRect();
    return desde < aviso.bottom && bottom > aviso.top && left < aviso.right && right > aviso.left;
  });
  if (tapado) window.scrollBy(0, desde - contenedor.getBoundingClientRect().bottom);
}

/** Debajo de la barra superior, o en la esquina superior derecha en PC, y encima del contenido (E2.3 §5). */
export function AvisosFlotantes() {
  const { avisos } = useAvisos();
  const contenedor = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (avisos.length === 0) return;
    const descubrir = () => descubrirLoEnfocado(contenedor.current);
    // Lo que ya tenía el foco, como Monto después de anotar
    descubrir();
    // Y lo que lo reciba mientras se ven, cuando el navegador ya lo trajo a la pantalla
    let cuadro = 0;
    // Al pulsar con el ratón o el dedo no se mueve nada hasta el clic: caería fuera. No sirve
    // `:focus-visible`: con Shift+Tab, Chromium no lo da en el campo de fecha
    let pulsado = false;
    const alPulsar = () => (pulsado = true);
    // Después del clic, el foco lo pone la app, como en Monto si falta. En la captura: antes que ella
    const alSoltar = () => (pulsado = false);
    const alEnfocar = () => {
      cancelAnimationFrame(cuadro);
      if (!pulsado) cuadro = requestAnimationFrame(descubrir);
    };
    document.addEventListener('pointerdown', alPulsar, true);
    document.addEventListener('click', alSoltar, true);
    document.addEventListener('keydown', alSoltar, true);
    document.addEventListener('focusin', alEnfocar);
    return () => {
      cancelAnimationFrame(cuadro);
      document.removeEventListener('pointerdown', alPulsar, true);
      document.removeEventListener('click', alSoltar, true);
      document.removeEventListener('keydown', alSoltar, true);
      document.removeEventListener('focusin', alEnfocar);
    };
  }, [avisos]);
  const deTipo = (tipo: Aviso['tipo']) =>
    avisos.flatMap((aviso) =>
      aviso.tipo === tipo ? [<Flotante key={aviso.id} aviso={aviso} />] : [],
    );
  return (
    <div
      ref={contenedor}
      className="pointer-events-none fixed inset-x-0 top-14 z-20 mx-auto flex max-w-120 flex-col gap-2 p-2 lg:top-0 lg:left-auto lg:mx-0 lg:w-120 lg:p-4"
    >
      {deTipo('error')}
      {/* Siempre está: el lector de pantalla anuncia lo que entra (N-7) */}
      <div role="status" className="flex flex-col gap-2">
        {deTipo('exito')}
      </div>
    </div>
  );
}
