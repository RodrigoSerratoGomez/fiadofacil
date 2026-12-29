import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { Titulo } from '../../app/Titulo';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { hoyEnLima } from './hoyEnLima';
import { PorCobrar } from './PorCobrar';
import { Resumen } from './Resumen';
import { A_CLIENTES } from './rutas';

const T = TEXTOS.inicio.accesos;

/** Los dos bloques son independientes: cada uno con su carga, su error y su «Reintentar» (E2.3 §5). */
export function Inicio() {
  const resumen = useQuery({
    queryKey: ['resumen'],
    queryFn: ({ signal }) => api.resumen(signal),
  });

  return (
    <>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-5">
        <div className="flex flex-col">
          <p className="font-semibold text-secundario">{hoyEnLima()}</p>
          <Titulo>{TEXTOS.titulos.inicio}</Titulo>
        </div>
        <Resumen consulta={resumen} />
        <div className="grid grid-cols-2 gap-2 *:min-h-12 *:bg-superficie lg:col-start-2 lg:row-start-1 lg:gap-2.5 lg:*:min-h-11">
          <EnlaceBoton to={`${A_CLIENTES}&orden=recientes`} variante="secundario">
            {T.clientes}
          </EnlaceBoton>
          <EnlaceBoton to="/fiados" variante="secundario">
            {T.fiados}
          </EnlaceBoton>
        </div>
      </div>
      <PorCobrar resumen={resumen} />
    </>
  );
}
