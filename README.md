# FiadoFácil

Cuaderno de fiados digital para bodegas de barrio. Registra lo que cada cliente se lleva a crédito y lo que paga, calcula el saldo a partir del historial y prepara el mensaje de cobro por WhatsApp.

> FiadoFácil es la respuesta a un reto práctico para un puesto Fullstack TypeScript + React. La consigna fija un **núcleo obligatorio** de 8 puntos técnicos; la tabla [«Núcleo obligatorio → dónde se demuestra»](#núcleo-obligatorio--dónde-se-demuestra) dice dónde verlos.
>
> El manual para quien va a usar la aplicación, sin conocimientos técnicos, está en [`MANUAL.md`](MANUAL.md).

## Cómo levantarlo

Requisito: Docker Engine 25 o más nuevo (Docker Desktop actualizado lo cumple).

```bash
git clone https://github.com/RodrigoSerratoGomez/fiadofacil.git
cd fiadofacil
docker compose up
```

La primera vez tarda unos minutos, porque construye la imagen. Cuando aparece «FiadoFácil en el puerto 3000», la aplicación está en **http://localhost:3000**, con 25 clientes de ejemplo.

| Para | Comando |
| --- | --- |
| Usar otro puerto | `PUERTO=3001 docker compose up` · se abre en http://localhost:3001, aunque el mensaje diga 3000 |
| Provocar el fallo de los pagos | `SIMULAR_FALLO_PAGOS=1 docker compose up` |
| Volver a los datos de ejemplo, borrando lo registrado | `docker compose down -v` y después `docker compose up` |

En PowerShell, la variable va antes, por separado: `$env:PUERTO = "3001"; docker compose up` o `$env:SIMULAR_FALLO_PAGOS = "1"; docker compose up`. Para quitarlas: `Remove-Item Env:PUERTO` y `Remove-Item Env:SIMULAR_FALLO_PAGOS`.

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
- **Nada se borra.** Las correcciones de un fiado y las anulaciones quedan registradas, con su fecha. El motivo es obligatorio al anular y opcional al corregir un fiado. El nombre y el celular de un cliente se cambian sin historial.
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

El alcance creció respecto de la propuesta inicial con las correcciones, los pagos parciales, el medio de pago y la fecha editable: sin ellos, el registro no sería coherente con el uso real de una bodega. Las razones están en «Decisiones importantes».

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

## Núcleo obligatorio → dónde se demuestra

| # | Punto del núcleo | Dónde se demuestra |
| --- | --- | --- |
| 1 | TypeScript estricto en la web y en el API, sin `any` ni `@ts-ignore` | `strict: true` en los `tsconfig.json` de `api`, `web` y `shared`; las dos reglas, en `eslint.config.js`. Se comprueba con `npm run typecheck` y `npm run lint` |
| 2 | El mismo esquema de validación en el formulario y en el API, con el mismo mensaje | Esquemas en `shared/src/esquemas/` y mensajes en `shared/src/mensajes.ts`. Prueba **A-01** (`api/src/movimientos.api.test.ts`): un monto de −5 enviado directo al API responde 400 con «El monto debe ser mayor que 0» |
| 3 | Pago optimista con reversión y aviso si el servidor falla | Con `SIMULAR_FALLO_PAGOS=1`: se registra un pago, el saldo baja al instante y, cerca de un segundo después, vuelve con «No se pudo registrar el pago». Pruebas **C-02** (`web/src/features/cuenta/CuentaCliente.test.tsx`) y **A-06** (`api/src/movimientos.api.test.ts`) |
| 4 | Filtros, orden y página del listado en la URL | Con la aplicación levantada, `/clientes?estado=con-deuda&orden=saldo&pagina=2` abre esa vista y «Atrás» vuelve a la anterior. Prueba en `web/src/features/clientes/MisClientes.test.tsx` |
| 5 | Búsqueda que descarta respuestas viejas | Prueba **C-01** (`web/src/features/clientes/MisClientes.test.tsx`): la respuesta de «sal» llega después de la de «salud» y no la reemplaza |
| 6 | Estados de carga, error y vacío en las vistas que piden datos | Inicio, Mis clientes, Mis fiados y la cuenta. Pruebas **C-03** (`MisClientes.test.tsx`) y **C-04** (`web/src/features/inicio/Inicio.test.tsx`) |
| 7 | Flujo principal solo con teclado | Prueba **E-01** (`e2e/`): crear un cliente, anotar un fiado y registrar un pago sin un solo clic |
| 8 | Prueba de punta a punta y todo con un comando | La misma **E-01**, con Playwright, contra la aplicación levantada con `docker compose up` |

Para ver el punto 2 sin la prueba, con la aplicación levantada (Bash):

```bash
curl -X POST http://localhost:3000/api/clientes/1/movimientos \
  -H 'Content-Type: application/json' \
  -d '{"tipo":"fiado","monto":-5,"descripcion":"Pan","fechaCompra":"2026-12-29T10:00"}'
```

```json
{"error":{"codigo":"DATOS_INVALIDOS","mensaje":"Revisa los datos marcados","campos":{"monto":"El monto debe ser mayor que 0"}}}
```

## Pruebas

Requisitos: Node 26 y, para las pruebas del API, Docker Compose 2.30 o más nuevo. Primero, `npm ci`.

| Qué comprueba | Comando |
| --- | --- |
| Tipos y reglas de código | `npm run typecheck` y `npm run lint` |
| Cálculo de la cuenta, validaciones y pantallas (sin base de datos) | `npm test` |
| El API contra PostgreSQL | `docker compose -f docker-compose.yml -f docker-compose.pruebas.yml up -d db` y después `npm run test:api` |
| El flujo principal de punta a punta | `npx playwright install chromium` (solo la primera vez) y, con la aplicación levantada, `npx playwright test` |

- **El flujo principal necesita la aplicación sin `SIMULAR_FALLO_PAGOS`:** con el fallo activado, la prueba no pasa, porque registra un pago. Si se usa otro puerto, Playwright necesita la misma variable: `PUERTO=3001 npx playwright test`.
- Cada corrida del flujo principal deja un cliente nuevo, «Rosa Quispe».
- El comando del API abre la base de datos en el puerto 5433. Si la aplicación ya está levantada, vuelve a crear el contenedor de la base; los datos se conservan.

## Cómo está organizado

| Carpeta | Qué tiene |
| --- | --- |
| `shared/` | Lo que usan los dos lados: esquemas de validación, mensajes, dinero en céntimos, el cálculo de la cuenta y el texto de WhatsApp |
| `api/` | Express en tres capas: `rutas`, `casos` y `repos`. El esquema, las migraciones y los datos de ejemplo están en `prisma/` |
| `web/` | React: una carpeta por pantalla en `features/` y las piezas comunes en `ui/` |
| `e2e/` | La prueba de punta a punta con Playwright |
| `docs/` | Las imágenes del manual |

## Fuera del alcance (próximas versiones)

- Inicio de sesión y varias bodegas. El MVP funciona para una sola bodega y no pide usuario.
- Un enlace para que el cliente consulte su propia cuenta.
- Recordatorios automáticos programados.
- Reportes mensuales.
- Funcionamiento sin conexión.
- Eliminar clientes y asignar un pago a mano a fiados específicos.
- Editar un pago: se anula y se registra de nuevo.

## Límites conocidos

- **Conexión cortada al registrar.** La aplicación espera la respuesta hasta 15 segundos. Si no llega, antes de volver a enviar mira la cuenta, normalmente hasta 5 segundos más, para saber si ya se guardó. Aun así, el registro puede quedar dos veces si el navegador repite el envío por su cuenta, o si se recarga la página antes de que termine y se anota lo mismo otra vez. Evitarlo del todo pide una clave única por envío en el API.
- **Base de datos muy lenta.** Si guardar tarda más de 15 segundos, el aviso de error y la deuda anterior se quedan en pantalla aunque el registro termine de guardarse. Cuando termina, reintentar o recargar lo corrige sin duplicarlo. Antes de eso, reintentar espera hasta 5 segundos más: si termina en ese tiempo, lo da por registrado; si no, vuelve a dar el error, sin enviarlo otra vez. Recargar y anotar lo mismo puede dejarlo dos veces.
- **Dos equipos que corrigen el mismo fiado a la vez.** Vale el último cambio, y el anterior queda en «Ver cambios». Si los dos lo anulan, queda el motivo del primero.
- **Dos ediciones del mismo cliente en el mismo instante** pueden quedar mezcladas.
- **Dos equipos que anotan el mismo fiado o el mismo pago a la vez**, con los mismos datos: si a uno se le corta la respuesta, la aplicación puede tomar el del otro como suyo.
- **Un nombre largo en coreano** puede dar un error al guardarlo, desde unas 21 letras. En español entran las 60.
- **Alertas de seguridad al instalar.** `npm ci` avisa de 4 vulnerabilidades altas que llegan con Prisma 7.10.1, por sus dependencias `effect` y `mysql2`. La aplicación usa PostgreSQL, no MySQL. Al elegir las versiones, Prisma 8 todavía no tenía publicado su cliente, así que se mantuvo la 7.

## Uso de IA

El proyecto se hizo con IA de principio a fin, bajo mi dirección: yo definí el producto, tomé las decisiones y aprobé cada tarea antes de que entrara a `main`.

| Herramienta | Para qué |
| --- | --- |
| Claude (chat) | Planificar los requerimientos, la solución y el orden de trabajo; diseñar las pantallas; preparar este README y el manual |
| Claude Code | Escribir el código y las pruebas, con un agente que reparte las tareas y dos que las construyen en paralelo |
| Agentes de revisión | Comparar cada tarea con los requerimientos y correr sus pruebas antes de mi aprobación |

**Algunas propuestas de la IA que corregí:**

| La IA propuso | Se cambió a | Por qué |
| --- | --- | --- |
| Repartir los pagos según la fecha de la compra, que se puede editar | El orden del cuaderno, es decir, el orden en que se anotó | Corregir una fecha, o anotar tarde una compra vieja, cambiaba qué fiados figuraban pagados |
| Permitir editar un pago | El pago se confirma antes, no se edita y se anula con un motivo | El pago se registra con el cliente delante: cada corrección tiene que quedar a la vista |
| Simular el fallo de los pagos antes de validar los datos | Validar primero | Un pago inválido tiene que seguir mostrando su mensaje; solo uno válido muestra la reversión |
| Subir la pantalla hasta el aviso cuando un pago falla | Un aviso flotante, siempre visible, para toda la aplicación | En el celular, el aviso podía quedar fuera de la vista o debajo del menú |
| Cortar toda consulta a la base a los 2 segundos | Ese límite solo en la revisión de salud; 5 segundos por consulta y 10 por operación completa | Probando a mano vi un error al editar un fiado que sí se había guardado. El límite cortaba también la confirmación final, con todas las pruebas en verde |
