import { useState } from 'react';
import { VentanaCliente } from '../clientes/VentanaCliente';
import { AQuien } from './AQuien';

type Ventana = { tipo: 'a-quien' } | { tipo: 'crear'; escrito: string } | null;

/** Lo escrito es el celular si son dígitos; si no, el nombre (RN-32). */
const datosDe = (escrito: string) =>
  /^\d[\d\s]*$/.test(escrito) ? { celular: escrito } : { nombre: escrito };

/** «+ Nuevo fiado»: «¿A quién?» y, si no existe, «Nuevo cliente». Se cierra una y se abre la otra. */
export function useNuevoFiado() {
  const [ventana, setVentana] = useState<Ventana>(null);
  // El `close` de la que se va llega tarde: solo cierra la suya
  const cerrar = (tipo: 'a-quien' | 'crear') => () =>
    setVentana((actual) => (actual?.tipo === tipo ? null : actual));

  return {
    abrir: () => setVentana({ tipo: 'a-quien' }),
    ventana:
      ventana?.tipo === 'a-quien' ? (
        <AQuien
          key="a-quien"
          alCrear={(escrito) => setVentana({ tipo: 'crear', escrito })}
          alCerrar={cerrar('a-quien')}
        />
      ) : (
        ventana && (
          <VentanaCliente
            key="crear"
            inicial={datosDe(ventana.escrito)}
            alCerrar={cerrar('crear')}
          />
        )
      ),
  };
}
