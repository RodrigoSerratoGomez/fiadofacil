import { armarMensajeWhatsApp, calcularCuenta } from '@fiadofacil/shared';
import type { CuentaCliente } from '../../api';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { Icono } from '../../ui/Icono';
import { ID_PROVISIONAL } from './useAnotar';

/** El mensaje cuenta solo lo guardado: un pago que se está confirmando todavía puede fallar. */
function enlaceDeCobro({ cliente: { nombre, celular }, movimientos: todos }: CuentaCliente) {
  const { cuenta, movimientos } = calcularCuenta(todos.filter(({ id }) => id !== ID_PROVISIONAL));
  const { saldo, ultimoPago } = cuenta;
  const mensaje = armarMensajeWhatsApp({ nombre, saldo, movimientos, ultimoPago });
  return `https://wa.me/51${celular}?text=${encodeURIComponent(mensaje)}`;
}

/** Solo si debe (RN-28). Abre WhatsApp con el mensaje escrito: el dueño decide si lo envía. */
export function CobrarPorWhatsApp({ cuenta }: { cuenta: CuentaCliente }) {
  if (cuenta.cuenta.saldo <= 0) return null;
  return (
    <EnlaceBoton
      variante="secundario"
      to={enlaceDeCobro(cuenta)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 min-h-12 px-3! font-bold! lg:min-h-11"
    >
      <Icono nombre="whatsapp" tamano={20} />
      {TEXTOS.cuenta.cobrarPorWhatsApp}
    </EnlaceBoton>
  );
}
