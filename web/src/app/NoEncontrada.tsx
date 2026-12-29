import { TEXTOS } from '../textos';
import { EnlaceBoton } from '../ui/Boton';
import { BOTON_DE_PANTALLA, PantallaError } from '../ui/Estados';

/** Una dirección que no existe (T-73). */
export function NoEncontrada() {
  const { titulo, detalle, boton } = TEXTOS.noEncontrada;
  return (
    <PantallaError
      icono="buscar"
      color="bg-superficie-2 text-secundario"
      titulo={titulo}
      detalle={detalle}
    >
      <EnlaceBoton to="/" className={BOTON_DE_PANTALLA}>
        {boton}
      </EnlaceBoton>
    </PantallaError>
  );
}
