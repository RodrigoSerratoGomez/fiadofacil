import { formatearSoles } from '@fiadofacil/shared';
import { useIsMutating, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { api, ErrorApi, type CuentaCliente as Datos } from '../../api';
import { formatearCelular, formatearFecha } from '../../app/formato';
import { Titulo } from '../../app/Titulo';
import { TEXTOS } from '../../textos';
import { Boton, EnlaceBoton } from '../../ui/Boton';
import { Barra, ErrorDeCarga } from '../../ui/Estados';
import { VentanaCliente } from '../clientes/VentanaCliente';
import { CargandoCuenta, DOS_COLUMNAS } from './CargandoCuenta';
import { CobrarPorWhatsApp } from './CobrarPorWhatsApp';
import { FormularioMovimiento } from './FormularioMovimiento';
import { Movimientos } from './Movimientos';
import { claveAnotar } from './useAnotar';

const T = TEXTOS.cuenta;
const ID_MAXIMO = 2 ** 31 - 1;

function Saldo({
  cuenta: { saldo, cuentaActual, saldadaEl },
  children,
}: {
  cuenta: Datos['cuenta'];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-[14px] border border-borde bg-superficie px-4 py-3.5">
      {saldo > 0 ? (
        <>
          <p className="text-[15px] text-secundario">
            {T.debe}{' '}
            <span className="block text-[40px] leading-[1.05] font-extrabold tracking-[-0.02em] text-tinta lg:text-[44px]">
              {formatearSoles(saldo)}
            </span>
          </p>
          <p className="text-secundario first-letter:uppercase">
            {T.pagadoDe(formatearSoles(cuentaActual.pagado), formatearSoles(cuentaActual.total))}
          </p>
        </>
      ) : (
        <>
          <p className="text-[40px] leading-[1.05] font-extrabold tracking-[-0.02em] lg:text-[44px]">
            {T.alDia}
          </p>
          {saldadaEl && (
            <p className="text-[15px] text-secundario first-letter:uppercase">
              {T.saldadaEl(formatearFecha(saldadaEl))}
            </p>
          )}
        </>
      )}
      {children}
    </div>
  );
}

function Contenido({ id }: { id: number }) {
  const [editando, setEditando] = useState(false);
  const anotando = useIsMutating({ mutationKey: claveAnotar(id) }) > 0;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['cuenta', id],
    queryFn: ({ signal }) => api.cuenta(id, signal),
    // Mientras se anota, una recarga pisaría el saldo provisional; al terminar se vuelve a pedir
    enabled: id > 0 && !anotando,
  });
  const [estabaEnCache] = useState(data !== undefined);
  const noExiste =
    id === 0 ||
    (error instanceof ErrorApi && ['NO_EXISTE', 'DATOS_INVALIDOS'].includes(error.codigo));
  const falla = !data && error !== null && !isFetching;

  const sinCuenta = noExiste || falla;
  const antesSinCuenta = useRef(false);
  useEffect(() => {
    if (!sinCuenta && !antesSinCuenta.current) return;
    antesSinCuenta.current = sinCuenta;
    // Lo que tenía el foco («Cargando…» o «Reintentar») desapareció: pasa al título nuevo (N-7)
    if (document.activeElement === document.body) document.querySelector('h1')?.focus();
  }, [sinCuenta]);

  if (noExiste)
    return (
      <div className="flex flex-col items-start gap-4">
        <Titulo>{T.noExiste}</Titulo>
        <EnlaceBoton to="/clientes">{T.volver}</EnlaceBoton>
      </div>
    );
  if (falla)
    return (
      <ErrorDeCarga
        titulo={<h1 tabIndex={-1}>{T.errorDeCarga}</h1>}
        detalle={TEXTOS.revisaConexion}
        alReintentar={() => void refetch()}
      />
    );

  return (
    <>
      <div className="flex items-start justify-between gap-2 lg:items-end">
        <Titulo
          contexto={
            data ? (
              T.contexto(
                formatearCelular(data.cliente.celular),
                formatearFecha(data.cliente.creadoEn),
              )
            ) : (
              <Barra className="w-60" />
            )
          }
        >
          {data?.cliente.nombre ?? TEXTOS.cargando}
        </Titulo>
        {data && (
          <Boton
            variante="secundario"
            onClick={() => setEditando(true)}
            className="shrink-0 px-3 lg:px-4"
          >
            {T.editarDatos}
          </Boton>
        )}
      </div>
      {data ? (
        <div className={DOS_COLUMNAS}>
          <div className="flex flex-col gap-3.5 lg:sticky lg:top-0 lg:-m-2 lg:max-h-dvh lg:overflow-y-auto lg:p-2">
            <Saldo cuenta={data.cuenta}>
              <CobrarPorWhatsApp cuenta={data} />
            </Saldo>
            <FormularioMovimiento cuenta={data} anotando={anotando} alLlegar={estabaEnCache} />
          </div>
          <Movimientos cliente={data.cliente} movimientos={data.movimientos} />
        </div>
      ) : (
        <CargandoCuenta />
      )}
      {editando && data && (
        <VentanaCliente cliente={data.cliente} alCerrar={() => setEditando(false)} />
      )}
    </>
  );
}

export function CuentaCliente() {
  const { id: texto = '' } = useParams();
  const id = /^[1-9]\d*$/.test(texto) && Number(texto) <= ID_MAXIMO ? Number(texto) : 0;
  // Con `key`, lo escrito para un cliente no pasa a la cuenta de otro
  return <Contenido key={id} id={id} />;
}
