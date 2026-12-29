import { useId, type ComponentProps, type ReactNode } from 'react';
import { Icono, type NombreIcono } from './Icono';

interface Props extends ComponentProps<'input'> {
  etiqueta: string;
  /** El mensaje de E2.4 §1 o §2. */
  error?: string | undefined;
  /** Por ejemplo, «S/». */
  prefijo?: string;
  icono?: NombreIcono;
  /** Debajo del error, por ejemplo «Ver su cuenta». */
  children?: ReactNode;
}

/** El mensaje junto al campo (E2.4 §1), anunciado al aparecer. */
export function MensajeDeError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-center gap-1.5 text-base font-semibold text-error"
    >
      <Icono nombre="error" tamano={16} />
      {children}
    </p>
  );
}

/** Acepta lo que da `register` de React Hook Form, incluido el `ref`. */
export function Campo({
  etiqueta,
  error,
  prefijo,
  icono,
  children,
  className = '',
  ...input
}: Props) {
  const propio = useId();
  const id = input.id ?? propio;
  const idError = `${id}-error`;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-base font-semibold">
        {etiqueta}
      </label>
      <div className="relative">
        {prefijo && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-lg font-bold text-secundario"
          >
            {prefijo}
          </span>
        )}
        {icono && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-secundario">
            <Icono nombre={icono} tamano={20} />
          </span>
        )}
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idError : undefined}
          className={`h-12 w-full rounded-[10px] border-[1.5px] border-borde-control bg-superficie px-3 text-base text-tinta placeholder:text-secundario aria-invalid:border-2 aria-invalid:border-error ${prefijo ? 'pl-10 text-lg font-bold' : ''} ${icono ? 'pl-10' : ''}`}
        />
      </div>
      {error && <MensajeDeError id={idError}>{error}</MensajeDeError>}
      {children}
    </div>
  );
}
