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
