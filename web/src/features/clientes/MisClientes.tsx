import { filtrosClientes, interpretarBusqueda } from '@fiadofacil/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
import { EsqueletoCliente, TarjetaCliente } from './TarjetaCliente';
import { VentanaCliente } from './VentanaCliente';

const T = TEXTOS.clientes;

export function MisClientes() {
  const { filtros, cambiar } = useFiltrosUrl(filtrosClientes);
  const { texto, escribir } = useBusqueda(filtros.q, (q) => cambiar({ q }));
  const [ventanaAbierta, setVentanaAbierta] = useState(false);
  const resultado = useRef<HTMLDivElement>(null);

  // Una búsqueda demasiado corta no filtra (RN-25)
  const q = interpretarBusqueda(filtros.q) ? filtros.q : '';
  const pedido = { ...filtros, q };
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ['clientes', pedido],
    // El `signal` cancela la petición de una búsqueda que ya cambió (N-5)
    // Con sus filtros: mientras se actualiza, lo que se ve es todavía la vista anterior
    queryFn: async ({ signal }) => ({ ...(await api.clientes(pedido, signal)), filtros: pedido }),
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

  const sinClientes = data?.totalSinFiltro === 0;
  const abrirVentana = () => setVentanaAbierta(true);
  // El botón que se usó desaparece: el foco pasa a la lista (N-7)
  const enfocarResultado = () => resultado.current?.focus();

  /** En PC va junto al título y en el celular, después de los filtros: el foco sigue ese orden (N-7). */
  const botonNuevo = (className: string) => (
    <Boton onClick={abrirVentana} className={className}>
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
    if (!data || paginaDeMas) return <CargandoLista tarjeta={EsqueletoCliente} />;
    if (sinClientes)
      return (
        <div className={LISTA}>
          <button
            type="button"
            onClick={abrirVentana}
            className="flex min-h-43 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-borde-control bg-superficie p-4"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-superficie-2">
              <Icono nombre="mas" tamano={26} />
            </span>
            <span className="text-[19px] font-extrabold">{T.nuevo}</span>
            <span className="text-[15px] text-secundario">{T.sinClientes}</span>
          </button>
        </div>
      );
    if (data.items.length === 0) {
      const { estado, q: buscado } = data.filtros;
      const delFiltro = estado === 'al-dia' ? T.nadieAlDia : T.nadieDebe;
      return (
        <Vacio titulo={buscado ? T.sinCoincidencias(buscado.trim()) : delFiltro}>
          {estado !== 'todos' && (
            <button
              type="button"
              onClick={() => {
                enfocarResultado();
                cambiar({ estado: 'todos', q: texto });
              }}
              className="min-h-11 self-start font-bold text-enlace underline underline-offset-2"
            >
              {T.verTodos}
            </button>
          )}
        </Vacio>
      );
    }
    return (
      <ul className={LISTA}>
        {data.items.map((cliente) => (
          <li key={cliente.id} className="grid">
            <TarjetaCliente cliente={cliente} />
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
              <Barra className="w-45" />
            ) : (
              resumen.data &&
              resumen.data.totalClientes > 0 &&
              T.contexto(resumen.data.totalClientes, resumen.data.clientesQueDeben)
            )
          }
        >
          {TEXTOS.titulos.clientes}
        </Titulo>
        {!sinClientes && (
          <>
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
          </>
        )}
      </div>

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

      {ventanaAbierta && <VentanaCliente alCerrar={() => setVentanaAbierta(false)} />}
    </>
  );
}
