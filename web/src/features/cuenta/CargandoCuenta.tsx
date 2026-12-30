import { TEXTOS } from '../../textos';
import { Barra, BarraBoton } from '../../ui/Estados';
import { Tarjeta } from '../../ui/Tarjeta';
import { EN_PC } from './TarjetaMovimiento';

export const DOS_COLUMNAS =
  'flex flex-col gap-3.5 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-5';

const BLOQUE = 'flex flex-col rounded-[14px] border border-borde bg-superficie px-4 py-3.5';

const Campo = () => (
  <div className="flex flex-col gap-1">
    <Barra className="w-1/4" />
    <BarraBoton />
  </div>
);

/** La cuenta mientras carga: saldo, formulario, pestañas y movimientos. El título ya dice «Cargando…» (T-02). */
export function CargandoCuenta() {
  return (
    <div role="status">
      <p className="sr-only">{TEXTOS.cargando}</p>
      <div aria-hidden="true" className={DOS_COLUMNAS}>
        <div className="flex flex-col gap-3.5">
          <div className={`${BLOQUE} gap-1`}>
            <Barra className="w-1/5" />
            <span className="text-[40px] leading-[1.05] lg:text-[44px]">
              <Barra className="w-1/2" />
            </span>
            <Barra className="w-3/5" />
          </div>
          <div className={`${BLOQUE} gap-3`}>
            {[0, 1, 2, 3].map((i) => (
              <Campo key={i} />
            ))}
            <BarraBoton />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex min-h-11 items-center gap-4 border-b border-borde *:flex-1">
            {[0, 1, 2, 3].map((i) => (
              <Barra key={i} className="w-full" />
            ))}
          </div>
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <Tarjeta key={i} className={EN_PC}>
                <span className="text-[17px]">
                  <Barra />
                </span>
                <span className="w-15 text-[17px] xl:row-span-2 xl:self-center">
                  <Barra className="w-full" />
                </span>
                <div className="col-span-2 flex flex-col gap-2 xl:col-span-1 xl:row-start-2 xl:gap-1.5">
                  <Barra className="w-1/4" />
                  <Barra className="w-4/5" />
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-2 xl:col-span-1 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:self-center xl:pl-4">
                  <BarraBoton />
                  <BarraBoton />
                </div>
              </Tarjeta>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
