import { Titulo } from '../../app/Titulo';
import { TEXTOS } from '../../textos';

/** Hasta tener los datos del cliente, el título es el de la carga (E2.3 §5). */
export function CuentaCliente() {
  return <Titulo>{TEXTOS.cargando}</Titulo>;
}
