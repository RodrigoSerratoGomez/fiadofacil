import { TEXTOS } from '../textos';
import { EnlaceBoton } from '../ui/Boton';
import { PantallaError } from '../ui/Estados';

/** Una dirección que no existe (T-73). */
export function NoEncontrada() {
  const { titulo, detalle, boton } = TEXTOS.noEncontrada;
  return (
    <PantallaError titulo={titulo} detalle={detalle}>
      <EnlaceBoton to="/">{boton}</EnlaceBoton>
    </PantallaError>
  );
}
