import { useId } from 'react';

interface Props<Valor extends string> {
  etiqueta: string;
  /** Cada valor de la URL con su texto, en el orden en que se muestran. */
  opciones: Readonly<Record<Valor, string>>;
  valor: Valor;
  alElegir: (valor: Valor) => void;
}

const lista = <Valor extends string>(opciones: Readonly<Record<Valor, string>>) =>
  Object.entries(opciones) as [Valor, string][];

/** Radios nativos con forma de botones segmentados (E2.3 §6). */
export function Segmentado<Valor extends string>({
  etiqueta,
  opciones,
  valor,
  alElegir,
}: Props<Valor>) {
  const nombre = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{etiqueta}</legend>
      <div className="grid auto-cols-fr grid-flow-col rounded-[10px] bg-superficie-2 p-[3px]">
        {lista(opciones).map(([opcion, texto]) => (
          <label
            key={opcion}
            className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-secundario has-checked:bg-superficie has-checked:font-bold has-checked:text-tinta dark:has-checked:bg-fondo"
          >
            <input
              type="radio"
              name={nombre}
              className="sr-only"
              checked={opcion === valor}
              onChange={() => alElegir(opcion)}
            />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Lista desplegable nativa (E2.3 §6). */
export function Lista<Valor extends string>({ etiqueta, opciones, valor, alElegir }: Props<Valor>) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 lg:flex-col lg:items-stretch lg:gap-1">
      <label htmlFor={id} className="font-semibold whitespace-nowrap">
        {etiqueta}
      </label>
      <select
        id={id}
        value={valor}
        onChange={({ target }) => {
          const elegida = lista(opciones).find(([opcion]) => opcion === target.value);
          if (elegida) alElegir(elegida[0]);
        }}
        className="h-12 min-w-0 flex-1 rounded-[10px] border-[1.5px] border-borde-control bg-superficie px-2.5 text-base lg:flex-none"
      >
        {lista(opciones).map(([opcion, texto]) => (
          <option key={opcion} value={opcion}>
            {texto}
          </option>
        ))}
      </select>
    </div>
  );
}
