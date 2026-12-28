# FiadoFácil

Cuaderno de fiados digital para bodegas de barrio. Registra lo que cada cliente se lleva a crédito y lo que paga, calcula el saldo a partir del historial y prepara el mensaje de cobro por WhatsApp.

> **Estado del proyecto:** en planificación. La fase de requerimientos está cerrada. Este documento se amplía al cierre de cada fase: las instrucciones para levantar la aplicación, las decisiones técnicas y la tabla del núcleo obligatorio se incorporarán en las próximas etapas.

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
- **Primero, a quién cobrar.** El listado prioriza a los clientes con deuda.
- **El cobro va con el detalle.** El mensaje incluye lo que se debe y desde cuándo.

## Alcance del MVP

| Área | Funcionalidad |
| --- | --- |
| Clientes | Alta con nombre y celular, que no se repite entre clientes; ambos datos se pueden corregir |
| Movimientos | Fiados y pagos en un solo formulario · medio de pago: efectivo, Yape, Plin, transferencia u otro · fecha de la operación editable y fecha de registro fija |
| Pagos parciales | Cada pago cubre los fiados en el orden en que se registraron, y cada fiado se muestra como pendiente, parcial o cancelado |
| Correcciones | Edición del monto, la descripción, la fecha y el medio de pago, con historial de cambios · anulación con motivo |
| Cuenta del cliente | Saldo calculado, historial completo y cierre de la cuenta cuando el saldo llega a cero |
| Listado | Búsqueda por nombre · filtro «todos / con deuda / al día» · orden por más recientes, mayor saldo o más tiempo sin pagar · paginación |
| Resumen | Total por cobrar, clientes con deuda, fiados sin pagar del todo y cuentas por cerrar |
| Cobro | Mensaje de WhatsApp con el saldo, el detalle de lo pendiente y el último pago; el dueño decide si lo envía |

Durante la planificación, el alcance de la propuesta inicial se amplió con las correcciones, los pagos parciales, el medio de pago y la fecha editable: sin ellos, el registro no sería coherente con el uso real de una bodega. El motivo de cada decisión se documentará en la sección de decisiones.

## Fuera del alcance (próximas versiones)

- Inicio de sesión y varias bodegas. El MVP funciona para una sola bodega y no pide usuario.
- Un enlace para que el cliente consulte su propia cuenta.
- Recordatorios automáticos programados.
- Reportes mensuales.
- Funcionamiento sin conexión.
- Eliminar clientes y asignar un pago a mano a fiados específicos.
