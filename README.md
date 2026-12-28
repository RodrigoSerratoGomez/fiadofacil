# FiadoFácil

Cuaderno de fiados digital para bodegas de barrio. Registra lo que cada cliente se lleva a crédito y lo que paga, calcula el saldo a partir del historial y prepara el mensaje de cobro por WhatsApp.

> **Estado del proyecto:** en planificación. Las fases de requerimientos, de diseño de la solución y del plan de trabajo están cerradas; el código empieza ahora. FiadoFácil es la respuesta a un reto práctico para un puesto Fullstack TypeScript + React: la consigna fija un **núcleo obligatorio** de 8 puntos técnicos que el MVP debe cumplir (ver más abajo).
>
> **Pendiente para las próximas etapas:** las instrucciones completas para levantarlo, la columna «dónde se demuestra» de la tabla del núcleo, la sección «Uso de IA» y el manual de usuario (`MANUAL.md`).

## Contexto

En Perú, el fiado es una práctica diaria en las bodegas: el dueño entrega productos a clientes de confianza y anota la deuda para cobrarla después. Ese registro suele llevarse en un cuaderno de papel, a veces complementado con mensajes o con la memoria.

| Situación actual | Costo para el negocio |
| --- | --- |
| Cada pago obliga a sumar a mano | Tiempo perdido y errores de cálculo |
| Un único registro físico | Si el cuaderno se daña o se pierde, se pierden las deudas |
| No se ve la antigüedad de cada deuda | Las deudas viejas se olvidan y no se cobran |
| No hay un detalle que mostrar al cliente | Discusiones que terminan en descuentos o en clientes que no vuelven |

## Propuesta

FiadoFácil hace una sola tarea, llevar las cuentas de fiado, en pocos pasos y pensada para el celular. Las aplicaciones de gestión para tiendas que ya existen, como Treinta, incluyen el fiado junto a inventario, ventas y caja, y eso hace más difícil adoptarlas para quien solo quiere dejar el cuaderno.

**Principios del producto:**

- **El saldo se calcula, nunca se escribe.** Siempre sale del historial de movimientos, así no hay errores de suma.
- **Nada se borra.** Las correcciones y las anulaciones quedan registradas, con su fecha y su motivo.
- **Primero, a quién cobrar.** Al entrar se ve lo que hay por cobrar, y el listado de clientes empieza por los que deben.
- **El cobro va con el detalle.** El mensaje incluye lo que se debe y desde cuándo.

## Alcance del MVP

| Área | Funcionalidad |
| --- | --- |
| Inicio | Resumen de la bodega y los últimos fiados por cobrar |
| Clientes | Alta con nombre y celular · el celular no se repite entre clientes; el nombre sí puede repetirse · ambos datos se pueden corregir |
| Movimientos | Fiados y pagos en un solo formulario · medio de pago: efectivo, Yape, Plin, transferencia u otro · fecha de la operación editable y fecha de registro fija · un pago no puede ser mayor que la deuda |
| Pagos parciales | Cada pago cubre los fiados sin pagar en el orden del cuaderno, es decir, en el orden en que se anotaron (no por la fecha de la operación), y cada fiado se muestra como pendiente, parcial o pagado |
| Correcciones | Edición del monto, la descripción y la fecha de un fiado pendiente, con historial de cambios · un fiado pendiente o un pago se anula con motivo · el pago se confirma antes de registrarlo y no se edita: si está mal, se anula y se anota de nuevo |
| Cuenta del cliente | Saldo calculado, movimientos por estado (por cobrar, pagados, pagos, anulados y todo) · cuando el saldo llega a cero, la cuenta queda saldada sola, con la fecha de ese pago, y el siguiente fiado abre una cuenta nueva |
| Listado de clientes | Búsqueda por nombre o celular · filtro «todos / con deuda / al día» · orden por más recientes, mayor saldo o más tiempo sin pagar · paginación |
| Listado de fiados | Los fiados de todos los clientes, con búsqueda, filtro por estado, orden y paginación |
| Resumen | Total por cobrar, clientes con deuda, fiados sin pagar del todo y cuentas por cerrar (clientes con deuda que ya abonaron algo) |
| Cobro | Mensaje de WhatsApp con el saldo, el detalle de lo pendiente y el último pago; el dueño decide si lo envía |
| Interfaz | Pensada para el celular y adaptada a la computadora · modo claro y oscuro, según el equipo o a elección |

Durante la planificación, el alcance de la propuesta inicial se amplió con las correcciones, los pagos parciales, el medio de pago y la fecha editable: sin ellos, el registro no sería coherente con el uso real de una bodega. Las razones están en «Decisiones importantes».

## Decisiones importantes

**Del producto**

| Decisión | Por qué |
| --- | --- |
| El saldo y el estado de cada fiado se calculan a partir del historial; nunca se guardan | No hay sumas a mano ni datos que se contradigan entre sí |
| Un pago cubre primero los fiados más antiguos del cuaderno, en el orden en que se anotaron, aunque luego se corrija la fecha de alguno | Es como funciona el cuaderno: se explica en una frase y el dueño no tiene que repartir el pago a mano |
| El pago se confirma antes de registrarlo y después no se edita: si está mal, se anula con un motivo y se anota de nuevo | El pago se registra con el cliente delante, y la aplicación puede usarla también un ayudante: cada corrección queda a la vista |
| Un fiado que ya recibió pagos no se edita ni se anula | Cambiarlo alteraría pagos que ya se aplicaron |
| Al registrar un pago, el saldo baja al instante; si el servidor falla, vuelve a su valor con el aviso «No se pudo registrar el pago». Para probarlo, el fallo se provoca con `SIMULAR_FALLO_PAGOS=1` | La caja no espera a la red, y un error nunca deja un saldo falso |
| La aplicación abre en un inicio con lo que hay por cobrar | La pregunta del día es a quién cobrar |

**Técnicas**

| Decisión | Por qué |
| --- | --- |
| TypeScript estricto en todo el proyecto: React y Vite en la web, Node y Express en el API, PostgreSQL con Prisma | Un solo lenguaje, con el compilador revisando los tipos de punta a punta |
| Un solo esquema de validación (Zod), compartido por el formulario y el API | Un dato inválido que se salta el formulario lo rechaza el servidor con el mismo mensaje |
| Los listados filtran, ordenan y paginan en la base de datos; la cuenta usa la misma regla (el reparto de los pagos y el estado de cada fiado) escrita en TypeScript, y una prueba compara ambas | Los listados siguen siendo rápidos con muchos clientes, sin dos cálculos que se separen |
| Cada registro de un movimiento bloquea la cuenta de ese cliente mientras se anota | Dos pagos simultáneos no pueden dejar el saldo en negativo |
| La búsqueda cancela la petición anterior en cada tecla | Una respuesta vieja que llega tarde nunca reemplaza a la nueva; una prueba hace llegar las respuestas en desorden |
| Los filtros, el orden y la página de cada listado viven en la URL | La vista se comparte con un enlace, y «Atrás» vuelve a donde se estaba |
| El API se organiza en tres capas: rutas, casos de uso y acceso a datos | Basta para separar responsabilidades, y un cambio toca pocos archivos |
| Los colores son variables con versión clara y oscura (Tailwind) | Un mismo componente sirve en los dos modos, en el celular y en la computadora |
| Todo se levanta con un solo comando, `docker compose up`: la base de datos y la aplicación | Quien evalúa no instala nada más que Docker |

## Cómo levantarlo

Requisito: Docker. Comando: `docker compose up`, que levanta la base de datos y la aplicación. *Las instrucciones completas, la dirección para abrirla y cómo correr las pruebas se agregan cuando exista el código.*

## Núcleo obligatorio → dónde se demuestra

| # | Punto del núcleo | Dónde se demuestra |
| --- | --- | --- |
| 1 | TypeScript estricto en la web y en el API, sin `any` ni `@ts-ignore` | *Pendiente* |
| 2 | El mismo esquema de validación en el formulario y en el API, con el mismo mensaje | *Pendiente* |
| 3 | Pago optimista con reversión y aviso si el servidor falla (`SIMULAR_FALLO_PAGOS=1`) | *Pendiente* |
| 4 | Filtros, orden y página del listado en la URL | *Pendiente* |
| 5 | Búsqueda que descarta respuestas viejas, con una prueba de respuestas en desorden | *Pendiente* |
| 6 | Estados de carga, error y vacío en las vistas que piden datos | *Pendiente* |
| 7 | Flujo principal solo con teclado | *Pendiente* |
| 8 | Prueba de punta a punta con Playwright y todo con `docker compose up` | *Pendiente* |

## Fuera del alcance (próximas versiones)

- Inicio de sesión y varias bodegas. El MVP funciona para una sola bodega y no pide usuario.
- Un enlace para que el cliente consulte su propia cuenta.
- Recordatorios automáticos programados.
- Reportes mensuales.
- Funcionamiento sin conexión.
- Eliminar clientes y asignar un pago a mano a fiados específicos.
- Editar un pago: se anula y se registra de nuevo.

## Uso de IA

*Pendiente: se completa al final con las herramientas usadas, para qué se usaron y ejemplos de propuestas de la IA que se corrigieron.*
