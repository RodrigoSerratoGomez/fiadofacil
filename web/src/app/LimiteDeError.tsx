import { Component, type ReactNode } from 'react';
import { TEXTOS } from '../textos';
import { Boton } from '../ui/Boton';
import { PantallaError } from '../ui/Estados';

/** Un fallo inesperado de la app (T-74). El detalle queda en la consola, nunca en la pantalla. */
export class LimiteDeError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  override state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  override render() {
    if (!this.state.fallo) return this.props.children;
    const { titulo, detalle, boton } = TEXTOS.falloInesperado;
    return (
      <PantallaError titulo={titulo} detalle={detalle}>
        <Boton onClick={() => window.location.reload()}>{boton}</Boton>
      </PantallaError>
    );
  }
}
