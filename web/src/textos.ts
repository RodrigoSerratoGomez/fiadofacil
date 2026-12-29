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
  // T-66
  cerrar: 'Cerrar',
  // T-70
  cargando: 'Cargando…',
  // T-71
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
