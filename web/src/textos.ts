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
  // T-10 a T-13 y T-71
  inicio: {
    resumen: {
      porCobrar: 'Por cobrar',
      clientesQueDeben: 'Clientes que deben',
      deTotal: (n: number, total: number) => `${n} de ${total}`,
      fiadosSinPagar: 'Fiados sin pagar del todo',
      cuentasPorCerrar: 'Cuentas por cerrar',
      errorDeCarga: 'No pudimos cargar el resumen',
    },
    accesos: { clientes: 'Mis clientes', fiados: 'Mis fiados', nuevoFiado: 'Nuevo fiado' },
    porCobrar: {
      titulo: 'Por cobrar, lo último anotado',
      verMas: 'Ver más',
      pendiente: 'Pendiente',
      /** E2.3 §3 */
      parcial: (pagado: string, monto: string) => `Parcial: pagado ${pagado} de ${monto}`,
      nadaPorCobrar: 'No hay fiados por cobrar. ¡Todo al día!',
      sinClientes: 'Empieza registrando a tu primer cliente',
      errorDeCarga: 'No pudimos cargar tus fiados',
    },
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
  // T-05, T-30 a T-32, T-34, T-35, T-50, T-71 y T-77. Los estados (T-33) están en `movimiento`
  fiados: {
    contexto: (porCobrar: number) => `${porCobrar} por cobrar`,
    buscador: { etiqueta: 'Buscar fiados', marcador: 'Nombre o celular' },
    filtro: {
      etiqueta: 'Mostrar',
      opciones: { 'por-cobrar': 'Por cobrar', pagados: 'Pagados', anulados: 'Anulados' },
    },
    orden: {
      etiqueta: 'Ordenar por',
      opciones: {
        recientes: 'Más recientes',
        antiguos: 'Más antiguos',
        'mayor-falta': 'Mayor por cobrar',
      },
    },
    delCliente: (nombre: string) => `Cliente: ${nombre}`,
    quitarFiltro: 'Quitar filtro',
    anulado: (motivo: string) => `Anulado: ${motivo}`,
    verCuenta: 'Ver cuenta',
    registrarPago: 'Registrar pago',
    nuevo: 'Nuevo fiado',
    vacios: {
      'por-cobrar': 'No hay fiados por cobrar',
      pagados: 'No hay fiados pagados',
      anulados: 'No hay anulados',
    },
    clienteSinPorCobrar: (nombre: string) => `${nombre} no tiene fiados por cobrar`,
    verSuCuenta: 'Ver su cuenta',
    verTodos: 'Ver todos',
    sinCoincidencias: (busqueda: string) => `No hay fiados que coincidan con «${busqueda}»`,
    errorDeCarga: 'No pudimos cargar tus fiados',
  },
  // T-62
  aQuien: {
    titulo: '¿A quién le fías?',
    recientes: 'Clientes recientes',
    encontrados: (n: number, busqueda: string) =>
      `${n} ${n === 1 ? 'cliente' : 'clientes'} con «${busqueda}»`,
    crear: (nombre: string) => (nombre ? `Crear cliente «${nombre}»` : 'Crear cliente'),
  },
  // T-05, T-33, T-40 a T-48, T-50 y T-71
  cuenta: {
    contexto: (celular: string, desde: string) => `${celular} · Cliente desde ${desde}`,
    editarDatos: 'Editar datos',
    debe: 'Debe',
    pagadoDe: (pagado: string, total: string) => `pagado ${pagado} de ${total}`,
    alDia: 'Al día',
    saldadaEl: (fecha: string) => `saldada el ${fecha}`,
    cobrarPorWhatsApp: 'Cobrar por WhatsApp',
    noExiste: 'Este cliente no existe',
    volver: 'Volver a Mis clientes',
    errorDeCarga: 'No pudimos cargar la cuenta',
    pestanas: {
      nombre: 'Movimientos',
      'por-cobrar': (n: number) => `Por cobrar (${n})`,
      pagados: (n: number) => `Pagados (${n})`,
      pagos: (n: number) => `Pagos (${n})`,
      anulados: (n: number) => `Anulados (${n})`,
      todo: () => 'Todo',
    },
    vacios: {
      'por-cobrar': 'No hay fiados por cobrar',
      pagados: 'No hay fiados pagados',
      pagos: 'No hay pagos todavía',
      anulados: 'No hay anulados',
      todo: 'Todavía no hay movimientos',
    },
  },
  movimiento: {
    pendiente: 'Pendiente',
    parcial: (falta: string) => `Parcial · falta ${falta}`,
    pagado: 'Pagado',
    anulado: 'Anulado',
    anuladoEl: (dia: string, motivo: string) => `Anulado el ${dia}: ${motivo}`,
    editado: 'Editado',
    anotado: (fecha: string) => `anotado ${fecha}`,
    // T-49
    editar: 'Editar',
    anular: 'Anular',
    verCambios: (n: number) => `Ver cambios (${n})`,
  },
  anotar: {
    tipo: { etiqueta: '¿Qué vas a anotar?', opciones: { fiado: 'Fiado', pago: 'Pago' } },
    monto: 'Monto',
    descripcion: 'Descripción',
    ejemplo: 'Por ejemplo: arroz y aceite',
    fecha: 'Fecha de la compra',
    comoPago: '¿Cómo pagó?',
    medios: {
      efectivo: 'Efectivo',
      yape: 'Yape',
      plin: 'Plin',
      transferencia: 'Transferencia',
      otro: 'Otro',
    },
    /** T-44: la descripción que se precarga según el medio (RN-08). */
    precargada: {
      efectivo: 'Pago en efectivo',
      yape: 'Pago por Yape',
      plin: 'Pago por Plin',
      transferencia: 'Pago por transferencia',
      otro: 'Pago',
    },
    nota: (deuda: string) => `Se paga primero lo más antiguo · debe ${deuda}`,
    boton: { fiado: 'Registrar fiado', pago: 'Registrar pago' },
    guardando: 'Guardando…',
    // T-80
    fiadoAnotado: (monto: string) => `Fiado anotado: ${monto}`,
    pagoRegistrado: (monto: string) => `Pago registrado: ${monto}`,
    /** El que se había quedado sin respuesta, descubierto mientras se confirma otro. */
    pagoDescubierto: (monto: string, descripcion: string) =>
      `Pago registrado: ${monto} · ${descripcion}`,
    pagoFallido: 'No se pudo registrar el pago',
    saldoVolvio: (saldo: string) =>
      `El saldo volvió a ${saldo}. Lo que escribiste sigue en el formulario.`,
    // T-79
    falloAlSalir: {
      fiado: (nombre: string) => `No se pudo anotar el fiado de ${nombre}`,
      pago: (nombre: string) => `No se pudo registrar el pago de ${nombre}`,
    },
    verSuCuenta: 'Ver su cuenta',
  },
  // T-60
  confirmarPago: {
    titulo: '¿Registrar este pago?',
    /** «S/ 30.00 por Yape». Como en T-44, «Otro» no se nombra. */
    medio: {
      efectivo: 'en efectivo',
      yape: 'por Yape',
      plin: 'por Plin',
      transferencia: 'por transferencia',
    },
    debe: 'Debe',
    quedaraEn: 'quedará en',
    primeroLoAntiguo: (partes: readonly string[]) =>
      `Se paga primero lo más antiguo: ${partes.join(' y ')}`,
    quedanPagados: ([primero = '', segundo, ...otros]: readonly string[]) =>
      segundo === undefined
        ? `«${primero}» queda pagado`
        : otros.length === 0
          ? `«${primero}» y «${segundo}» quedan pagados`
          : `«${primero}» y ${otros.length + 1} más quedan pagados`,
    quedaParcial: (descripcion: string, falta: string) =>
      `«${descripcion}» queda parcial, falta ${falta}`,
    siguePendiente: (descripcion: string) => `«${descripcion}» sigue pendiente`,
    confirmar: 'Sí, registrar pago',
    volver: 'Volver',
  },
  // T-63
  editarFiado: {
    titulo: 'Editar fiado',
    motivo: 'Motivo (opcional)',
    guardar: 'Guardar cambios',
    // T-82
    falloAlSalir: (nombre: string) => `No se pudo guardar el cambio del fiado de ${nombre}`,
  },
  // T-64
  anular: {
    titulo: { fiado: 'Anular fiado', pago: 'Anular pago' },
    explicacion: {
      fiado:
        'El fiado queda tachado y visible, deja de contar y no se puede deshacer. Si estaba mal anotado, anótalo de nuevo después.',
      pago: 'El pago queda tachado y visible, deja de contar y no se puede deshacer. Si estaba mal anotado, anótalo de nuevo después.',
    },
    motivo: 'Motivo',
    volver: 'Volver',
    // T-82
    falloAlSalir: {
      fiado: (nombre: string) => `No se pudo anular el fiado de ${nombre}`,
      pago: (nombre: string) => `No se pudo anular el pago de ${nombre}`,
    },
  },
  // T-65
  cambios: {
    titulo: 'Cambios del fiado',
    motivo: (motivo: string) => `Motivo: ${motivo}`,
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
