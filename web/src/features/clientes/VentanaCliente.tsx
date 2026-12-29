import { nuevoCliente } from '@fiadofacil/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { api, ErrorApi, type Cliente } from '../../api';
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
  alCerrar: () => void;
}

export function VentanaCliente({ cliente, alCerrar }: Props) {
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    // `raw`: al API va lo que se escribió, no la salida del esquema (ADR-02)
    resolver: zodResolver(nuevoCliente, undefined, { raw: true }),
    defaultValues: { nombre: cliente?.nombre ?? '', celular: cliente?.celular ?? '' },
  });

  const guardar = useMutation({
    mutationFn: (datos: { nombre: string; celular: string }) =>
      cliente ? api.editarCliente(cliente.id, datos) : api.crearCliente(datos),
    onSuccess: (guardado) => {
      const cambiaron = [['clientes'], ['resumen'], ['fiados'], ['cuenta', guardado.cliente.id]];
      for (const queryKey of cambiaron) void consultas.invalidateQueries({ queryKey });
    },
  });

  const enviar = handleSubmit((datos) => {
    if (guardar.isPending) return;
    guardar.mutate(datos, {
      onSuccess: (guardado) => {
        if (cliente) alCerrar();
        // El formulario de la cuenta abre en «Fiado» (HU-01)
        else void navegar(`/clientes/${guardado.cliente.id}?registrar=fiado`);
      },
      onError: (error) => {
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
    <Dialogo titulo={cliente ? T.editar : T.nuevo} alCerrar={alCerrar}>
      <form noValidate onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-3.5">
        <Campo
          etiqueta={T.nombre}
          error={errors.nombre?.message}
          autoComplete="off"
          data-foco-inicial
          {...register('nombre')}
        />
        <Campo
          etiqueta={T.celular}
          error={errors.celular?.message}
          autoComplete="off"
          inputMode="numeric"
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
        <Boton type="submit" disabled={cliente !== undefined && !isDirty} className="min-h-13">
          {guardar.isPending ? T.guardando : T.guardar}
        </Boton>
      </form>
    </Dialogo>
  );
}
