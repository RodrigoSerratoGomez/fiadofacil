// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvisosFlotantes, ProveedorAvisos } from './AvisosFlotantes';
import { useAvisos } from './avisos';

function Botones() {
  const { avisar } = useAvisos();
  return (
    <main tabIndex={-1}>
      {['uno', 'dos'].map((titulo) => (
        <button key={titulo} onClick={() => avisar({ tipo: 'exito', titulo })}>
          éxito {titulo}
        </button>
      ))}
      <button onClick={() => avisar({ tipo: 'error', titulo: 'falló' })}>error</button>
      <label htmlFor="monto">Monto</label>
      <input id="monto" />
      <dialog open>
        <button>en la ventana</button>
      </dialog>
    </main>
  );
}
const pulsar = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pasar = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  render(
    <MemoryRouter>
      <ProveedorAvisos>
        <AvisosFlotantes />
        <Botones />
      </ProveedorAvisos>
    </MemoryRouter>,
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Avisos flotantes (E2.3 §5)', () => {
  it('el de éxito se cierra solo a los 5 segundos y no mueve el foco', () => {
    const boton = screen.getByRole('button', { name: 'éxito uno' });
    boton.focus();
    pulsar('éxito uno');
    pasar(4_999);
    expect(screen.getByText('uno')).toBeTruthy();
    pasar(1);
    expect(screen.queryByText('uno')).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it('si el foco estaba en el aviso que se cierra, pasa al contenido', () => {
    pulsar('éxito uno');
    screen.getByRole('button', { name: 'Cerrar' }).focus();
    pasar(5_000);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('el de error se queda hasta que se cierra', () => {
    pulsar('error');
    pasar(60_000);
    expect(screen.getByRole('alert').textContent).toBe('falló');
    pulsar('Cerrar');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['éxito uno', 'pagado'],
    ['error', 'error'],
  ])('«%s»: todo el contenedor va de su color, también la ✕', (cual, color) => {
    pulsar(cual);
    const cerrar = screen.getByRole('button', { name: 'Cerrar' });
    const clases = cerrar.parentElement?.parentElement?.className.split(' ');
    expect(clases).toEqual(
      expect.arrayContaining([`bg-${color}-fondo`, `border-${color}`, `text-${color}`]),
    );
    // La ✕ no tiene color propio: hereda el del contenedor
    expect(cerrar.className).not.toMatch(/text-|bg-/);
  });

  describe('lo que tiene el foco queda debajo', () => {
    // jsdom no calcula posiciones: los avisos ocupan de 56 a 256 y lo demás va donde diga cada caso
    const poner = (posiciones: readonly (readonly [Element, top: number, left?: number])[]) => {
      const lugares = new Map(posiciones.map(([nodo, ...lugar]) => [nodo, lugar]));
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const [top = 56, left = 16] = lugares.get(this) ?? [];
        return new DOMRect(left, top, 300, lugares.has(this) ? 48 : 200);
      });
      return vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    };
    const botonError = () => screen.getByRole('button', { name: 'error' });

    it('lo tapado baja lo justo, sin perder el foco', () => {
      const mover = poner([[botonError(), 100]]);
      botonError().focus();
      pulsar('error');
      expect(mover).toHaveBeenCalledExactlyOnceWith(0, 100 - 256);
      expect(document.activeElement).toBe(botonError());
    });

    it('un campo, con su etiqueta', () => {
      const campo = screen.getByRole('textbox', { name: 'Monto' });
      const mover = poner([
        [campo, 270],
        [screen.getByText('Monto'), 240],
      ]);
      campo.focus();
      pulsar('error');
      expect(mover).toHaveBeenCalledExactlyOnceWith(0, 240 - 256);
    });

    it.each([
      ['más abajo', 256, 16],
      ['más arriba, fuera de la pantalla', -200, 16],
      ['al lado, como en PC', 100, 500],
    ])('%s: no se mueve nada', (_, top, left) => {
      const mover = poner([[botonError(), top, left]]);
      botonError().focus();
      pulsar('error');
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
    });

    it('debajo del aviso, en el margen que no se ve: no se mueve nada', () => {
      pulsar('error');
      const aviso = document.querySelector('[data-aviso]');
      if (!aviso) throw new Error('Falta el aviso');
      // El aviso acaba en 104 y su contenedor, en 256
      const mover = poner([
        [aviso, 56],
        [botonError(), 150],
      ]);
      botonError().focus();
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
    });

    it('al pulsar con el ratón o el dedo no se mueve nada: el clic caería fuera', () => {
      const mover = poner([[botonError(), 100]]);
      pulsar('error');
      const boton = botonError();
      fireEvent.pointerDown(boton);
      boton.focus();
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
      // Con el teclado, otra vez sí
      boton.blur();
      fireEvent.keyDown(document.body, { key: 'Tab' });
      boton.focus();
      pasar(100);
      expect(mover).toHaveBeenCalledOnce();
    });

    it('después del clic, el foco que pone la app también queda debajo', () => {
      const campo = screen.getByRole('textbox', { name: 'Monto' });
      pulsar('error');
      const mover = poner([
        [campo, 100],
        [screen.getByText('Monto'), 70],
      ]);
      // Uno que no avisa: si cambian los avisos, la página se mueve por otro camino
      const boton = screen.getByRole('button', { name: 'en la ventana' });
      boton.addEventListener('click', () => campo.focus(), { once: true });
      fireEvent.pointerDown(boton);
      fireEvent.pointerUp(boton);
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
      // El foco se pone al atender el clic, como al enviar un formulario que no es válido
      act(() => boton.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      pasar(100);
      expect(mover).toHaveBeenCalledExactlyOnceWith(0, 70 - 256);
    });

    it('también lo que se enfoca después, hasta que se cierra', () => {
      const [uno, dos] = ['éxito uno', 'éxito dos'].map((name) =>
        screen.getByRole('button', { name }),
      );
      if (!uno || !dos) throw new Error('Faltan los botones');
      const mover = poner([
        [uno, 100],
        [dos, 400],
      ]);
      pulsar('error');
      dos.focus();
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
      uno.focus();
      pasar(100);
      expect(mover).toHaveBeenCalledExactlyOnceWith(0, 100 - 256);
      pulsar('Cerrar');
      uno.focus();
      pasar(100);
      expect(mover).toHaveBeenCalledOnce();
    });

    it('con una ventana abierta, la página de atrás no se mueve', () => {
      const enVentana = screen.getByRole('button', { name: 'en la ventana' });
      const mover = poner([[enVentana, 100]]);
      enVentana.focus();
      pulsar('error');
      pasar(100);
      expect(mover).not.toHaveBeenCalled();
    });
  });

  it('cada aviso lleva su propia cuenta', () => {
    pulsar('éxito uno');
    pasar(3_000);
    pulsar('éxito dos');
    pasar(2_000);
    expect(screen.queryByText('uno')).toBeNull();
    pasar(2_999);
    expect(screen.getByText('dos')).toBeTruthy();
    pasar(1);
    expect(screen.queryByText('dos')).toBeNull();
  });
});
