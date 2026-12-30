// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Movimientos } from './Movimientos';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Pestañas de la cuenta (N-7)', () => {
  // jsdom no calcula posiciones: la barra va de 0 a 360 y la pestaña, donde diga cada caso
  it.each([
    ['cortada a la derecha', 341, 453, 100 + 93 + 16, true],
    ['cortada a la izquierda', -24, 82, 100 - 24 - 16, true],
    ['entera', 143, 249, 100, true],
    ['cortada, al tocarla: no se mueve o el clic caería fuera', 341, 453, 100, false],
  ])('la que recibe el foco, %s', (_, left, right, desplazada, conTeclado) => {
    render(
      <MemoryRouter>
        <Movimientos cliente={{ id: 1, nombre: 'Pepe Pérez' }} movimientos={[]} />
      </MemoryRouter>,
    );
    const barra = screen.getByRole('navigation', { name: 'Movimientos' });
    const pestana = screen.getByRole('link', { name: 'Anulados (0)' });
    barra.scrollLeft = 100;
    vi.spyOn(barra, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 360, 44));
    vi.spyOn(pestana, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(left, 0, right - left, 44),
    );
    vi.spyOn(pestana, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' && conTeclado,
    );
    act(() => pestana.focus());
    expect(barra.scrollLeft).toBe(desplazada);
  });
});
