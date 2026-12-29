import type { ComponentProps } from 'react';
import { Link } from 'react-router';

const VARIANTES = {
  principal: 'bg-primario text-sobre-primario font-bold',
  secundario: 'border-[1.5px] border-borde-control text-tinta font-semibold',
  /** «Anular» en una tarjeta */
  peligro: 'border-[1.5px] border-peligro text-peligro font-semibold',
  /** «Anular» en su ventana */
  peligroRelleno: 'bg-peligro text-sobre-peligro font-bold',
} as const;

type Variante = keyof typeof VARIANTES;

const clases = (variante: Variante, extra = '') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-base disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTES[variante]} ${extra}`;

export function Boton({
  variante = 'principal',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variante?: Variante }) {
  return <button type={type} className={clases(variante, className)} {...props} />;
}

/** Un enlace con forma de botón: para ir a otra pantalla. */
export function EnlaceBoton({
  variante = 'principal',
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, 'className'> & { variante?: Variante; className?: string }) {
  return <Link className={clases(variante, className)} {...props} />;
}
