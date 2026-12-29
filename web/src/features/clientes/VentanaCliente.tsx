import { nuevoCliente } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { startTransition, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { api, ErrorApi, type Cliente, type CuentaCliente } from '../../api';
import { olvidarListados } from '../../app/olvidarListados';
import { useSinVolver } from '../../app/useSinVolver';
import { TEXTOS } from '../../textos';
import { Boton } from '../../ui/Boton';
import { Campo } from '../../ui/Campo';
import { Dialogo } from '../../ui/Dialogo';
import { BloqueError } from '../../ui/Estados';

const T = TEXTOS.ventanaCliente;
const CAMPOS = ['nombre', 'celular'] as const;

interface Props {
  /** Sin cliente es el alta; con cliente, «Editar datos». */
  cliente?: Pick<Cliente, 'id' | 'nombre' | 'celular'>;
  /** En el alta, lo que ya se escribió en «¿A quién?» (RN-32). */
  inicial?: { nombre?: string; celular?: string };
  alCerrar: () => void;
}

export function VentanaCliente({ cliente, inicial, alCerrar }: Props) {
  const navegar = useNavigate();
  const consultas = useQueryClient();
  // Dos envíos seguidos crearían un falso «Ya hay un cliente con ese celular»
  const guardando = useRef(false);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    // `raw`: al API va lo que se escribió, no la salida del esquema (ADR-02)
    resolver: zodResolver(nuevoCliente, undefined, { raw: true }),
    defaultValues: {
      nombre: cliente?.nombre ?? inicial?.nombre ?? '',
      celular: cliente?.celular ?? inicial?.celular ?? '',
    },
  });

  // Se compara como se guardaría: un espacio de más no es un cambio
  const escrito = nuevoCliente.safeParse(useWatch({ control }));
  const sinCambios =
    cliente !== undefined &&
    escrito.success &&
    escrito.data.nombre === cliente.nombre &&
    escrito.data.celular === cliente.celular;

  const guardar = useMutation({
    mutationFn: (datos: { nombre: string; celular: string }) =>
      cliente ? api.editarCliente(cliente.id, datos) : api.crearCliente(datos),
    onSuccess: (guardado) => {
      olvidarListados(consultas);
      // Si no, al reabrir «Editar datos» antes de la recarga se guardaría encima lo viejo
      consultas.setQueryData<CuentaCliente>(
        ['cuenta', guardado.cliente.id],
        (antes) => antes && { ...antes, cliente: guardado.cliente },
      );
      void consultas.invalidateQueries({ queryKey: ['cuenta', guardado.cliente.id] });
    },
  });

  const soltarHistorial = useSinVolver(guardar.isPending);

  const enviar = handleSubmit((datos) => {
    if (guardando.current) return;
    guardando.current = true;
    guardar.mutate(datos, {
      onSuccess: (guardado) => {
        if (cliente) return alCerrar();
        soltarHistorial();
        // El formulario de la cuenta abre en «Fiado» (HU-01)
        void navegar(`/clientes/${guardado.cliente.id}?registrar=fiado`);
        // A la vez que cambia la pantalla: si un «Atrás» justo ahora la deja en la lista, sin la ventana
        startTransition(alCerrar);
      },
      // Si se guardó, no: la ventana sigue un instante, y otro Enter lo enviaría de nuevo
      onError: (error) => {
        guardando.current = false;
        if (!(error instanceof ErrorApi)) return;
        if (error.codigo === 'CELULAR_REPETIDO')
          setError(
            'celular',
            { type: error.codigo, message: error.message },
            { shouldFocus: true },
          );
        // Al revés, para que el foco quede en el primero
        for (const campo of CAMPOS.toReversed()) {
          const message = error.campos[campo];
          if (message) setError(campo, { type: error.codigo, message }, { shouldFocus: true });
        }
      },
    });
  });

  const fallo = guardar.error instanceof ErrorApi ? guardar.error : null;
  const enUnCampo =
    fallo?.codigo === 'CELULAR_REPETIDO' || CAMPOS.some((campo) => fallo?.campos[campo]);

  return (
    <Dialogo titulo={cliente ? T.editar : T.nuevo} alCerrar={alCerrar} fija={guardar.isPending}>
      <form noValidate onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-3.5">
        <Campo
          etiqueta={T.nombre}
          error={errors.nombre?.message}
          autoComplete="off"
          data-foco-inicial
          readOnly={guardar.isPending}
          {...register('nombre')}
        />
        <Campo
          etiqueta={T.celular}
          error={errors.celular?.message}
          autoComplete="off"
          inputMode="numeric"
          readOnly={guardar.isPending}
          {...register('celular')}
        >
          {errors.celular?.type === 'CELULAR_REPETIDO' && fallo?.clienteId !== undefined && (
            <Link
              to={`/clientes/${fallo.clienteId}`}
              onClick={alCerrar}
              className="inline-flex min-h-11 items-center self-start font-bold text-enlace underline underline-offset-2"
            >
              {T.verSuCuenta}
            </Link>
          )}
        </Campo>
        {fallo && !enUnCampo && <BloqueError titulo={fallo.message} />}
        <Boton type="submit" disabled={sinCambios} className="min-h-13">
          {guardar.isPending ? T.guardando : T.guardar}
        </Boton>
      </form>
    </Dialogo>
  );
}
