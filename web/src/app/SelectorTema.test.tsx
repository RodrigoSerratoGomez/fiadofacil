// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BotonTema } from './SelectorTema';
import { useTema } from './tema';

const CLAVE = 'fiadofacil:tema';
const ocultar = vi.fn<() => void>();

/** El modo del equipo. */
let oscuro = false;
let alCambiarEquipo = () => {};
const cambiarEquipo = (nuevo: boolean) => {
  oscuro = nuevo;
  alCambiarEquipo();
};

/** Como al abrir la página: corre el script de index.html. */
const abrirPagina = () => {
  const [, script] = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8')) ?? [];
  if (!script) throw new Error('Falta el script de index.html');
  window.eval(script);
};
const bloquear = (...metodos: ('getItem' | 'setItem' | 'removeItem')[]) => {
  for (const metodo of metodos)
    vi.spyOn(Storage.prototype, metodo).mockImplementation(() => {
      throw new DOMException('Bloqueado', 'SecurityError');
    });
};

function Menu() {
  return <BotonTema {...useTema()} />;
}
// jsdom no abre un `popover`: el menú cuenta como oculto
const opcion = (name: string) =>
  screen.getByRole<HTMLInputElement>('radio', { name, hidden: true });
const elegir = (name: string) => fireEvent.click(opcion(name), { detail: 0 });
const temaDeLaPagina = () => document.documentElement.dataset.tema;

beforeEach(() => {
  oscuro = false;
  document.head.innerHTML = '<meta name="theme-color" content="" />';
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return oscuro;
    },
    addEventListener: (_: string, alCambiar: () => void) => (alCambiarEquipo = alCambiar),
  }));
  HTMLElement.prototype.hidePopover = ocultar;
  ocultar.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Menú de tema', () => {
  it('con las flechas cambia el tema sin cerrarse; con Enter se cierra', () => {
    abrirPagina();
    render(<Menu />);
    for (const [nombre, tema] of [
      ['Oscuro', 'oscuro'],
      ['Claro', 'claro'],
    ] as const) {
      // Una flecha llega como un clic sin puntero
      elegir(nombre);
      expect([opcion(nombre).checked, temaDeLaPagina()]).toEqual([true, tema]);
    }
    expect(ocultar).not.toHaveBeenCalled();

    const enter = createEvent.keyDown(opcion('Claro'), { key: 'Enter' });
    fireEvent(opcion('Claro'), enter);
    expect(ocultar).toHaveBeenCalledOnce();
    // Si no, el mismo Enter lo abriría otra vez desde el botón
    expect(enter.defaultPrevented).toBe(true);
  });

  it('con un clic o un toque en el texto, elige, se cierra y el foco vuelve al botón', () => {
    abrirPagina();
    render(<Menu />);
    const enfocar = vi.spyOn(screen.getByRole('button'), 'focus');
    fireEvent.click(screen.getByText('Oscuro'), { detail: 1 });
    expect(temaDeLaPagina()).toBe('oscuro');
    expect(ocultar).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tema: Oscuro' }));
    // La barra es fija: sin esto, la página salta en el celular
    expect(enfocar).toHaveBeenCalledWith({ preventScroll: true });
  });
});

describe('Tema elegido', () => {
  it('se recuerda al recargar', () => {
    abrirPagina();
    render(<Menu />);
    elegir('Oscuro');
    expect(localStorage.getItem(CLAVE)).toBe('oscuro');
    cleanup();
    delete window.temaElegido;
    abrirPagina();
    render(<Menu />);
    expect([opcion('Oscuro').checked, temaDeLaPagina()]).toEqual([true, 'oscuro']);
  });

  it.each([
    ['todo bloqueado', ['getItem', 'setItem', 'removeItem']],
    ['solo sin poder guardar', ['setItem', 'removeItem']],
  ] as const)('%s: vale hasta cerrar la página', (_, metodos) => {
    bloquear(...metodos);
    abrirPagina();
    render(<Menu />);
    elegir('Claro');
    act(() => cambiarEquipo(true));
    expect(temaDeLaPagina()).toBe('claro');
    // Al pasar por «No encontramos esta página», el menú se quita y vuelve
    cleanup();
    render(<Menu />);
    expect(opcion('Claro').checked).toBe(true);
    // «Sistema» sí sigue al equipo
    elegir('Sistema');
    expect(temaDeLaPagina()).toBe('oscuro');
    act(() => cambiarEquipo(false));
    expect(temaDeLaPagina()).toBe('claro');
  });
});
