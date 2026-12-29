/** Textos de pantalla, tal cual E2.4 §3. Los de validación y errores del API están en `shared`. */
export const TEXTOS = {
  /** El nombre de la app; la segunda parte va resaltada */
  marca: { inicio: 'Fiado', resaltado: 'Fácil' },
  // T-01
  menu: { inicio: 'Inicio', clientes: 'Clientes', fiados: 'Fiados' },
  irAlContenido: 'Ir al contenido',
  // T-02
  titulos: { inicio: 'Inicio', clientes: 'Mis clientes', fiados: 'Mis fiados' },
  // T-03: la flecha es un ícono
  atras: 'Atrás',
  // T-04
  tema: {
    grupo: 'Tema',
    opciones: { claro: 'Claro', oscuro: 'Oscuro', sistema: 'Sistema' },
    boton: (opcion: string) => `Tema: ${opcion}`,
    ayuda: 'Sistema usa el modo de tu equipo',
  },
  // T-05, T-20 a T-24, T-71 y T-75 a T-77
  clientes: {
    contexto: (total: number, conDeuda: number) =>
      `${total} ${total === 1 ? 'cliente' : 'clientes'} · ${conDeuda} con deuda`,
    buscador: { etiqueta: 'Buscar cliente', marcador: 'Nombre o celular' },
    filtro: {
      etiqueta: 'Mostrar',
      opciones: { todos: 'Todos', 'con-deuda': 'Con deuda', 'al-dia': 'Al día' },
    },
    orden: {
      etiqueta: 'Ordenar por',
      opciones: {
        recientes: 'Más recientes',
        saldo: 'Mayor saldo',
        antiguedad: 'Más tiempo sin pagar',
      },
    },
    nuevo: 'Nuevo cliente',
    debe: (soles: string) => `Debe ${soles}`,
    alDia: 'Al día',
    ultimoMovimiento: (dias: number) =>
      dias === 0
        ? 'Último movimiento hoy'
        : `Último movimiento hace ${dias} ${dias === 1 ? 'día' : 'días'}`,
    saldada: (fecha: string) => `Saldada el ${fecha}`,
    sinMovimientos: 'Sin movimientos',
    verCuenta: 'Ver cuenta',
    verFiados: 'Ver fiados',
    /** Nombre accesible (E2.3 §3): «Ver cuenta de Pepe Pérez». */
    de: (accion: string, nombre: string) => `${accion} de ${nombre}`,
    sinClientes: 'Todavía no tienes clientes',
    nadieDebe: 'Nadie te debe ahora',
    nadieAlDia: 'No hay clientes al día',
    verTodos: 'Ver todos',
    sinCoincidencias: (busqueda: string) => `No hay clientes que coincidan con «${busqueda}»`,
    errorDeCarga: 'No pudimos cargar tus clientes',
  },
  // T-61, y T-46 mientras se guarda
  ventanaCliente: {
    nuevo: 'Nuevo cliente',
    editar: 'Editar datos',
    nombre: 'Nombre',
    celular: 'Celular',
    guardar: 'Guardar cliente',
    guardando: 'Guardando…',
    verSuCuenta: 'Ver su cuenta',
  },
  // T-66
  cerrar: 'Cerrar',
  // T-70
  cargando: 'Cargando…',
  actualizando: 'Actualizando…',
  // T-71
  revisaConexion: 'Revisa tu conexión e inténtalo de nuevo.',
  reintentar: 'Reintentar',
  // T-72
  paginacion: {
    anterior: 'Anterior',
    pagina: (n: number, total: number) => `Página ${n} de ${total}`,
    siguiente: 'Siguiente',
  },
  // T-73
  noEncontrada: {
    titulo: 'No encontramos esta página',
    detalle: 'Revisa la dirección o vuelve al inicio.',
    boton: 'Ir al inicio',
  },
  // T-74
  falloInesperado: {
    titulo: 'Algo falló de nuestro lado',
    detalle: 'Inténtalo otra vez en un momento.',
    boton: 'Reintentar',
  },
} as const;
