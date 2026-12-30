import { formatearSoles, type Medio } from '@fiadofacil/shared';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Dialogo } from '../../ui/Dialogo';

const T = TEXTOS.confirmarPago;

interface Props {
  nombre: string;
  /** En céntimos, como el saldo. */
  monto: number;
  medio: Medio;
  saldo: number;
  /** T-60: «Se paga primero lo más antiguo: …» */
  cubre: string;
  alConfirmar: () => void;
  alCerrar: () => void;
}

/** Ningún pago se registra sin esta ventana (RN-11). */
export function ConfirmarPago({
  nombre,
  monto,
  medio,
  saldo,
  cubre,
  alConfirmar,
  alCerrar,
}: Props) {
  return (
    <Dialogo titulo={T.titulo} alCerrar={alCerrar}>
      <p className="wrap-anywhere text-secundario">
        <span className="text-[30px] leading-tight font-extrabold text-tinta">
          {formatearSoles(monto)}
        </span>{' '}
        {medio !== 'otro' && <span className="text-lg font-semibold">{T.medio[medio]} </span>}·{' '}
        {nombre}
      </p>
      <p className="flex items-center justify-between gap-2 rounded-xl bg-fondo px-3.5 py-3">
        <span className="text-[13px] text-secundario">
          {T.debe}{' '}
          <span className="block text-xl font-bold text-tinta">{formatearSoles(saldo)}</span>
        </span>{' '}
        <span className="text-xl text-secundario">→</span>{' '}
        <span className="text-right text-[13px] text-secundario">
          {T.quedaraEn}{' '}
          <span className="block text-xl font-extrabold text-tinta">
            {formatearSoles(saldo - monto)}
          </span>
        </span>
      </p>
      <p className="wrap-anywhere text-secundario">{cubre}</p>
      <Boton
        data-foco-inicial
        // Con Enter apretado desde Monto, la repetición confirmaría sin querer
        onKeyDown={(evento) => {
          if (evento.repeat) evento.preventDefault();
        }}
        onClick={alConfirmar}
        className="min-h-13"
      >
        {T.confirmar}
      </Boton>
      <Boton variante="secundario" onClick={alCerrar} className="min-h-12">
        {T.volver}
      </Boton>
    </Dialogo>
  );
}
