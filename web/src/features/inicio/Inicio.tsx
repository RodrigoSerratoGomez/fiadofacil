import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { Titulo } from '../../app/Titulo';
import { TEXTOS } from '../../textos';
import { Boton, EnlaceBoton } from '../../ui/Boton';
import { Icono } from '../../ui/Icono';
import { useNuevoFiado } from '../fiados/useNuevoFiado';
import { useHoyEnLima } from './hoyEnLima';
import { PorCobrar } from './PorCobrar';
import { Resumen } from './Resumen';
import { A_CLIENTES } from './rutas';

const T = TEXTOS.inicio.accesos;

/** Los dos bloques son independientes: cada uno con su carga, su error y su «Reintentar» (E2.3 §5). */
export function Inicio() {
  const hoy = useHoyEnLima();
  // Aquí y no en «¡Todo al día!»: ese bloque se desmonta al crear un cliente
  const nuevoFiado = useNuevoFiado();
  const resumen = useQuery({
    queryKey: ['resumen'],
    queryFn: ({ signal }) => api.resumen(signal),
  });

  return (
    <>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-5">
        <div className="flex flex-col">
          <p className="font-semibold text-secundario">{hoy}</p>
          <Titulo>{TEXTOS.titulos.inicio}</Titulo>
        </div>
        <Resumen consulta={resumen} />
        <div className="grid grid-cols-2 gap-2 *:min-h-12 lg:col-start-2 lg:row-start-1 lg:flex lg:gap-2.5 lg:*:min-h-11">
          <EnlaceBoton
            to={`${A_CLIENTES}&orden=recientes`}
            variante="secundario"
            className="bg-superficie"
          >
            {T.clientes}
          </EnlaceBoton>
          <EnlaceBoton to="/fiados" variante="secundario" className="bg-superficie">
            {T.fiados}
          </EnlaceBoton>
          <Boton onClick={nuevoFiado.abrir} className="col-span-2">
            <Icono nombre="mas" tamano={20} />
            {T.nuevoFiado}
          </Boton>
        </div>
      </div>
      <PorCobrar resumen={resumen} alNuevoFiado={nuevoFiado.abrir} />
      {nuevoFiado.ventana}
    </>
  );
}
