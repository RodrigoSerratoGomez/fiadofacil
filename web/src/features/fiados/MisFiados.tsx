import { ERRORES, filtrosFiados, interpretarBusqueda } from '@fiadofacil/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { Titulo } from '../../app/Titulo';
import { useBusqueda } from '../../app/useBusqueda';
import { useFiltrosUrl } from '../../app/useFiltrosUrl';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campo';
import { Barra, CargandoLista, ErrorDeCarga, LISTA, Vacio } from '../../ui/Estados';
import { Lista, Segmentado } from '../../ui/Filtros';
import { Icono } from '../../ui/Icono';
import { Paginacion } from '../../ui/Paginacion';
import { EsqueletoFiado, TarjetaFiado } from './TarjetaFiado';
import { useNuevoFiado } from './useNuevoFiado';

const T = TEXTOS.fiados;
const ENLACE = 'min-h-11 self-start font-bold text-enlace underline underline-offset-2';

/** Los fiados de todos los clientes, o de uno con `?cliente=` (RN-31). */
export function MisFiados() {
  const { filtros, cambiar } = useFiltrosUrl(filtrosFiados);
  const { texto, escribir } = useBusqueda(filtros.q, (q) => cambiar({ q }));
  const nuevoFiado = useNuevoFiado();
  const resultado = useRef<HTMLDivElement>(null);

  // Una búsqueda demasiado corta no filtra (RN-25)
  const q = interpretarBusqueda(filtros.q) ? filtros.q : '';
  const pedido = { ...filtros, q };
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ['fiados', pedido],
    // Con sus filtros: mientras se actualiza, lo que se ve es todavía la vista anterior
    queryFn: async ({ signal }) => ({ ...(await api.fiados(pedido, signal)), filtros: pedido }),
    placeholderData: keepPreviousData,
  });
  const resumen = useQuery({
    queryKey: ['resumen'],
    queryFn: ({ signal }) => api.resumen(signal),
  });

  const cambioDePagina = useRef(false);
  useEffect(() => {
    // Si la página pedida falla, la paginación desaparece con el foco: pasa al resultado (N-7)
    if (!error) return;
    if (cambioDePagina.current && document.activeElement === document.body)
      resultado.current?.focus();
    cambioDePagina.current = false;
  }, [error]);

  const totalPaginas = data ? Math.ceil(data.total / data.porPagina) : 0;
  // De la respuesta y no de la URL: vale también mientras llega la última página
  const paginaDeMas = data !== undefined && totalPaginas > 0 && data.filtros.pagina > totalPaginas;
  const actualizando = isPlaceholderData && !paginaDeMas;
  useEffect(() => {
    if (paginaDeMas && !isPlaceholderData) cambiar({ pagina: totalPaginas }, { reemplazar: true });
  }, [paginaDeMas, isPlaceholderData, totalPaginas, cambiar]);

  // El de la URL: al quitarlo, la etiqueta se va sin esperar la respuesta
  const cliente = data?.filtroCliente?.id === filtros.cliente ? data?.filtroCliente : null;
  // El botón que se usó desaparece: el foco pasa a la lista (N-7)
  const enfocarResultado = () => resultado.current?.focus();
  const quitarCliente = () => {
    enfocarResultado();
    cambiar({ cliente: undefined, q: texto });
  };

  /** En PC va junto al título y en el celular, después de los filtros: el foco sigue ese orden (N-7). */
  const botonNuevo = (className: string) => (
    <Boton onClick={nuevoFiado.abrir} className={className}>
      <Icono nombre="mas" tamano={20} />
      {T.nuevo}
    </Boton>
  );

  const mostrarResultado = () => {
    if (!data && error)
      return (
        <ErrorDeCarga
          titulo={T.errorDeCarga}
          detalle={TEXTOS.revisaConexion}
          alReintentar={() => {
            enfocarResultado();
            void refetch();
            if (resumen.isError) void resumen.refetch();
          }}
        />
      );
    if (!data || paginaDeMas) return <CargandoLista tarjeta={EsqueletoFiado} />;
    if (data.items.length === 0) {
      const { estado, q: buscado, cliente: pedidoDe } = data.filtros;
      const { filtroCliente } = data;
      if (pedidoDe !== undefined && !filtroCliente)
        return (
          <Vacio titulo={ERRORES.NO_EXISTE.mensaje.cliente}>
            <button type="button" onClick={quitarCliente} className={ENLACE}>
              {T.verTodos}
            </button>
          </Vacio>
        );
      if (buscado) return <Vacio titulo={T.sinCoincidencias(buscado.trim())} />;
      if (!filtroCliente) return <Vacio titulo={T.vacios[estado]} />;
      return (
        <Vacio
          titulo={
            estado === 'por-cobrar' ? T.clienteSinPorCobrar(filtroCliente.nombre) : T.vacios[estado]
          }
        >
          <Link
            to={`/clientes/${filtroCliente.id}`}
            className={`inline-flex items-center ${ENLACE}`}
          >
            {T.verSuCuenta}
          </Link>
        </Vacio>
      );
    }
    return (
      <ul className={LISTA}>
        {data.items.map((fiado) => (
          <li key={fiado.id} className="grid">
            <TarjetaFiado fiado={fiado} />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-5">
        <Titulo
          contexto={
            resumen.isPending ? (
              <Barra className="w-30" />
            ) : (
              resumen.data && T.contexto(resumen.data.fiadosSinPagar)
            )
          }
        >
          {TEXTOS.titulos.fiados}
        </Titulo>
        {botonNuevo('max-lg:hidden')}
        <div className="flex flex-col gap-3 lg:col-span-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[2fr_2fr_auto] lg:items-end lg:rounded-[14px] lg:border lg:border-borde lg:bg-superficie lg:px-4 lg:py-3.5">
          <Campo
            etiqueta={T.buscador.etiqueta}
            placeholder={T.buscador.marcador}
            type="search"
            icono="buscar"
            autoComplete="off"
            value={texto}
            onChange={({ target }) => escribir(target.value)}
          />
          <Segmentado
            {...T.filtro}
            valor={filtros.estado}
            alElegir={(estado) => cambiar({ estado, q: texto })}
          />
          <Lista
            {...T.orden}
            valor={filtros.orden}
            alElegir={(orden) => cambiar({ orden, q: texto })}
          />
        </div>
        {botonNuevo('min-h-12 lg:hidden')}
      </div>

      {cliente && (
        <p className="flex min-h-11 items-center gap-1 self-start rounded-full bg-primario pl-3.5 font-bold text-sobre-primario">
          <span className="min-w-0 wrap-anywhere">{T.delCliente(cliente.nombre)}</span>
          <button
            type="button"
            aria-label={T.quitarFiltro}
            onClick={quitarCliente}
            className="flex size-11 shrink-0 items-center justify-center rounded-full"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-superficie text-tinta">
              <Icono nombre="cerrar" tamano={16} />
            </span>
          </button>
        </p>
      )}

      <div ref={resultado} tabIndex={-1} className="relative flex flex-col gap-3 rounded-xl">
        {/* Flota sobre la lista atenuada, y vacío tampoco ocupa lugar, para que nada salte */}
        <p
          role="status"
          className={
            actualizando
              ? 'absolute top-2 left-1/2 z-1 -translate-x-1/2 rounded-full border border-borde bg-superficie px-4 py-1.5 font-semibold'
              : 'absolute'
          }
        >
          {actualizando ? TEXTOS.actualizando : ''}
        </p>
        <div className={actualizando ? 'min-h-14 opacity-60' : ''}>{mostrarResultado()}</div>
        {totalPaginas > 1 && !paginaDeMas && (
          <Paginacion
            // La pedida, para que dos clics seguidos avancen dos páginas
            pagina={Math.min(filtros.pagina, totalPaginas)}
            totalPaginas={totalPaginas}
            alCambiar={(pagina) => {
              cambioDePagina.current = true;
              cambiar({ pagina });
            }}
          />
        )}
      </div>

      {nuevoFiado.ventana}
    </>
  );
}
