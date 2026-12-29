import { formatearSoles } from '@fiadofacil/shared';
import type { ClienteListado } from '../../api';
import { diasDesde, formatearCelular, formatearFecha } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { Barra, BarraBoton, TextoCargando } from '../../ui/Estados';
import { Tarjeta } from '../../ui/Tarjeta';

const T = TEXTOS.clientes;

/** La fecha que acompaña al saldo (RN-22). */
function fechaDelCliente({ saldo, ultimoMovimientoEn, saldadaEl, sinMovimientos }: ClienteListado) {
  if (sinMovimientos) return T.sinMovimientos;
  if (saldo > 0) return T.ultimoMovimiento(diasDesde(ultimoMovimientoEn));
  return saldadaEl && T.saldada(formatearFecha(saldadaEl));
}

/** Mientras carga: los mismos renglones y botones, en gris. */
export function EsqueletoCliente({ primera }: { primera: boolean }) {
  return (
    <Tarjeta role="presentation">
      <div className="flex justify-between gap-2">
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[17px] lg:text-lg">{primera ? <TextoCargando /> : <Barra />}</span>
          <Barra className="w-2/5" />
        </div>
        <span className="w-1/4 text-[17px] lg:text-lg">
          <Barra className="w-full" />
        </span>
      </div>
      <Barra className="w-4/5" />
      <div className="mt-auto grid grid-cols-2 gap-2">
        <BarraBoton />
        <BarraBoton />
      </div>
    </Tarjeta>
  );
}

export function TarjetaCliente({ cliente }: { cliente: ClienteListado }) {
  const { id, nombre, celular, saldo, sinMovimientos } = cliente;
  // Sin movimientos no es «Al día»: tampoco sale en ese filtro (RN-22)
  const estado = saldo > 0 ? T.debe(formatearSoles(saldo)) : !sinMovimientos && T.alDia;
  return (
    <Tarjeta>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-[17px] font-bold wrap-anywhere lg:text-lg">{nombre}</h2>
          <span className="text-secundario">{formatearCelular(celular)}</span>
        </div>
        {estado && (
          <span className="text-[17px] font-extrabold whitespace-nowrap lg:text-lg">{estado}</span>
        )}
      </div>
      <p className="text-secundario">{fechaDelCliente(cliente)}</p>
      <div className="mt-auto grid grid-cols-2 gap-2 *:px-2">
        <EnlaceBoton to={`/clientes/${id}`} aria-label={T.de(T.verCuenta, nombre)}>
          {T.verCuenta}
        </EnlaceBoton>
        <EnlaceBoton
          to={`/fiados?cliente=${id}`}
          variante="secundario"
          aria-label={T.de(T.verFiados, nombre)}
        >
          {T.verFiados}
        </EnlaceBoton>
      </div>
    </Tarjeta>
  );
}
