import { formatearSoles } from '@fiadofacil/shared';
import type { ClienteListado } from '../../api';
import { diasDesde, formatearCelular, formatearFecha } from '../../app/formato';
import { TEXTOS } from '../../textos';
import { EnlaceBoton } from '../../ui/Boton';
import { Barra, BarraBoton, TextoCargando } from '../../ui/Estados';
import { Tarjeta } from '../../ui/Tarjeta';

const T = TEXTOS.clientes;

/** En PC angosta, el saldo va en su propio renglón, a la derecha: al lado partiría el nombre. */
const ENCABEZADO =
  'flex items-start justify-between gap-x-2 lg:max-xl:flex-col lg:max-xl:items-stretch';
const SALDO = 'lg:max-xl:w-full lg:max-xl:text-right';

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
      <div className={ENCABEZADO}>
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[17px] lg:text-lg">{primera ? <TextoCargando /> : <Barra />}</span>
          <Barra className="w-2/5" />
        </div>
        <span className={`w-1/4 text-[17px] lg:text-lg ${SALDO}`}>
          <Barra className="w-full lg:max-xl:ml-auto lg:max-xl:w-1/2" />
        </span>
      </div>
      <div className="text-sm lg:max-xl:text-[13px]">
        <Barra className="w-4/5" />
      </div>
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
      <div className={ENCABEZADO}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-[17px] font-bold wrap-anywhere lg:text-lg">{nombre}</h2>
          <span className="text-secundario">{formatearCelular(celular)}</span>
        </div>
        {estado && (
          <span className={`text-[17px] font-extrabold whitespace-nowrap lg:text-lg ${SALDO}`}>
            {estado}
          </span>
        )}
      </div>
      <p className="text-sm text-secundario lg:max-xl:text-[13px]">{fechaDelCliente(cliente)}</p>
      <div className="mt-auto grid grid-cols-2 gap-2 text-center *:px-2 lg:max-xl:gap-1.5 lg:max-xl:*:px-0">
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
