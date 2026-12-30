# Manual de FiadoFácil

FiadoFácil es un cuaderno de fiados para tu bodega. Anotas lo que cada cliente se lleva y lo que te paga, y la aplicación saca la cuenta sola. También te muestra a quién cobrar y te deja escrito el mensaje de WhatsApp.

Este manual es para quien atiende la bodega. No hace falta saber de computadoras.

**Contenido**

1. [Cómo entrar](#1-cómo-entrar)
2. [Las partes de la aplicación](#2-las-partes-de-la-aplicación)
3. [Registrar un cliente](#3-registrar-un-cliente)
4. [Anotar un fiado](#4-anotar-un-fiado)
5. [Registrar un pago](#5-registrar-un-pago)
6. [Ver a quién cobrar](#6-ver-a-quién-cobrar)
7. [Cobrar por WhatsApp](#7-cobrar-por-whatsapp)
8. [Corregir un error](#8-corregir-un-error)
9. [Mensajes que pueden salir y qué hacer](#9-mensajes-que-pueden-salir-y-qué-hacer)
10. [Preguntas frecuentes](#10-preguntas-frecuentes)

## 1. Cómo entrar

Abre el navegador y escribe la dirección que te dio la persona que instaló FiadoFácil. En la misma computadora donde está instalado es **http://localhost:3000**. No pide usuario ni contraseña.

Si vas a instalarlo tú, los pasos están en el [README del proyecto](https://github.com/RodrigoSerratoGomez/fiadofacil/blob/main/README.md#cómo-levantarlo).

La primera vez verás 25 clientes de ejemplo, inventados, para que practiques sin miedo. En **Clientes** se muestran primero solo los que deben; para verlos a todos, elige «Todos».

<img src="docs/manual/01-inicio.png" alt="Inicio en el celular: el total por cobrar, los otros tres números, los botones y los últimos fiados por cobrar" width="320">

## 2. Las partes de la aplicación

El menú está abajo en el celular y a la izquierda en la computadora. Tiene tres partes:

| Parte | Para qué sirve |
| --- | --- |
| **Inicio** | Ver de un vistazo cuánto te deben y lo último que anotaste por cobrar |
| **Clientes** | Buscar a un cliente, ver cuánto debe y entrar a su cuenta |
| **Fiados** | Ver los fiados de todos los clientes juntos |

Cada cliente tiene **su cuenta**, donde anotas sus fiados y sus pagos. Para entrar, toca **Ver cuenta** en Clientes, o toca un fiado en el Inicio.

**Colores claros u oscuros.** En el celular, toca el ícono de arriba a la derecha. En la computadora, la opción «Tema» está al pie del menú. Puedes elegir «Claro», «Oscuro» o «Sistema», que usa el modo de tu equipo.

## 3. Registrar un cliente

1. Entra a **Clientes** y toca **Nuevo cliente**.
2. Escribe su **Nombre** y su **Celular**. El celular tiene 9 dígitos y empieza en 9.
3. Toca **Guardar cliente**.

Se abre su cuenta, lista para anotar el primer fiado.

<img src="docs/manual/02-nuevo-cliente.png" alt="Ventana «Nuevo cliente» en el celular, con el nombre, el celular y el botón «Guardar cliente»" width="320">

Dos clientes no pueden tener el mismo celular. Si ya existe, sale «Ya hay un cliente con ese celular» y un enlace, **Ver su cuenta**, para ir a ese cliente.

**Si cambió de número o el nombre está mal escrito,** entra a su cuenta y toca **Editar datos**.

## 4. Anotar un fiado

1. En el Inicio o en Fiados, toca **Nuevo fiado**.
2. Busca al cliente por su nombre o su celular y tócalo. Si no existe, toca **Crear cliente**.
3. Escribe el **Monto** y la **Descripción**, por ejemplo «arroz y aceite».
4. Revisa la **Fecha de la compra**. Viene con la de ese momento; cámbiala solo si la compra fue antes.
5. Toca **Registrar fiado**.

Sale el aviso «Fiado anotado: S/ 4.50» y la deuda sube.

<img src="docs/manual/03-a-quien-le-fias.png" alt="Ventana «¿A quién le fías?» en el celular: el buscador, los clientes recientes y el botón «Crear cliente»" width="320">
<img src="docs/manual/04-cuenta-con-deuda.png" alt="Cuenta de un cliente con deuda en el celular: cuánto debe, el botón «Cobrar por WhatsApp» y el formulario en Fiado" width="320">

El monto se escribe solo con números y punto, como `12.50`. Lo más que se puede anotar de una vez es S/ 10,000.00.

## 5. Registrar un pago

El cliente puede pagarte todo o solo una parte.

1. Entra a la cuenta del cliente y elige **Pago**.
2. Escribe el **Monto**.
3. En **¿Cómo pagó?**, elige Efectivo, Yape, Plin, Transferencia u Otro. La **Descripción** se llena sola, por ejemplo «Pago en efectivo», y la fecha es la de ese momento. Puedes cambiarlas.
4. Toca **Registrar pago**.
5. La aplicación te pregunta **¿Registrar este pago?** y te muestra cuánto debe y en cuánto va a quedar. Revísalo con el cliente delante.
6. Si está bien, toca **Sí, registrar pago**. Si no, toca **Volver** y corrige.

<img src="docs/manual/05-confirmar-pago.png" alt="Ventana «¿Registrar este pago?» en el celular: el monto, cuánto debe y en cuánto va a quedar" width="320">

**¿Qué fiado se paga primero?** El que anotaste primero, igual que en el cuaderno. Por ejemplo, si te debe un fiado de S/ 20 y otro de S/ 30, y te paga S/ 25, el primero queda pagado y del segundo faltan S/ 25.

| Estado del fiado | Qué quiere decir |
| --- | --- |
| **Pendiente** | Todavía no recibió ningún pago |
| **Parcial** | Ya recibió una parte. Dice cuánto falta |
| **Pagado** | Está pagado completo |
| **Anulado** | Lo quitaste de la cuenta. Lo encuentras, tachado, en la pestaña **Anulados** |

Cuando paga todo, su cuenta dice **Al día**.

## 6. Ver a quién cobrar

**En el Inicio** ves cuatro números:

| Número | Qué es |
| --- | --- |
| **Por cobrar** | Todo lo que te deben, sumado |
| **Clientes que deben** | Cuántos de tus clientes tienen deuda |
| **Fiados sin pagar del todo** | Fiados pendientes o pagados a medias |
| **Cuentas por cerrar** | Clientes que ya te pagaron una parte y todavía deben |

Toca cualquiera de los tres primeros para ver su lista. Debajo está **Por cobrar, lo último anotado**, con los fiados más recientes. Si hay más, toca **Ver más**.

**En Clientes** puedes:

- **Buscar** por nombre o celular. Escribe al menos 2 letras o 3 números.
- **Mostrar** todos, solo los que tienen deuda o solo los que están al día. Un cliente nuevo, sin nada anotado, sale solo en «Todos».
- **Ordenar** por los más recientes, los que más deben («Mayor saldo») o los que llevan «Más tiempo sin pagar».

**En Fiados** puedes ver los que están por cobrar, los pagados y los anulados. En cada fiado por cobrar, **Registrar pago** te lleva directo a anotarlo.

<img src="docs/manual/06-mis-clientes.png" alt="Mis clientes en la computadora: el buscador, los filtros y las tarjetas con lo que debe cada cliente" width="800">
<img src="docs/manual/07-mis-fiados.png" alt="Mis fiados en el celular: el buscador, los filtros y los fiados por cobrar con el botón «Registrar pago»" width="320">

## 7. Cobrar por WhatsApp

1. Entra a la cuenta de un cliente que te deba.
2. Toca **Cobrar por WhatsApp**, debajo de su deuda. El botón se ve en la imagen de [Anotar un fiado](#4-anotar-un-fiado).
3. Se abre WhatsApp con el mensaje ya escrito.
4. Léelo, cámbialo si quieres y envíalo tú.

Por ejemplo, Rosa se llevó dos fiados, de S/ 20.00 y S/ 10.00, y ya pagó S/ 5.00. Su mensaje sale así:

```text
Hola Rosa Quispe, tu cuenta es de S/ 25.00
• 20/12 Arroz y aceite, valor S/ 20.00, pagaste S/ 5.00
• 22/12 Pan y leche, valor S/ 10.00
• Último pago: S/ 5.00 por Yape el 23/12
Falta por pagar S/ 25.00
¡Gracias!
```

El pago se descuenta del fiado más antiguo; por eso «pagaste» sale en el primero.

El mensaje muestra hasta 10 fiados, empezando por el más antiguo. Si el cliente tiene 13, después del décimo dice «y 3 más». El total siempre incluye todos.

**FiadoFácil nunca envía el mensaje solo.** Si el cliente no debe nada, el botón no aparece.

## 8. Corregir un error

En FiadoFácil no se borra ningún fiado ni pago: lo que corriges o anulas queda a la vista. Así puedes explicarle la cuenta a tu cliente.

**Me equivoqué en un fiado**

1. En la cuenta del cliente, busca el fiado y toca **Editar**.
2. Cambia el monto, la descripción o la fecha. Si quieres, escribe el motivo.
3. Toca **Guardar cambios**. El botón se activa cuando cambias algo.

El fiado queda marcado como «Editado». Con **Ver cambios** ves lo que decía antes.

<img src="docs/manual/08-editar-fiado.png" alt="Ventana «Editar fiado» en el celular, con el monto, la descripción, la fecha y el motivo" width="320">

**Me equivoqué en un pago**

Un pago no se edita. Se anula y se anota de nuevo:

1. En la cuenta del cliente, entra a la pestaña **Pagos** y toca **Anular**.
2. Escribe el **Motivo**. Es obligatorio.
3. Toca **Anular pago**.
4. Anota el pago correcto.

<img src="docs/manual/09-anular-pago.png" alt="Ventana «Anular pago» en el celular, con el pago, el motivo y el botón «Anular pago»" width="320">

**Anoté un fiado que no era**

Toca **Anular** en ese fiado, escribe el motivo y toca **Anular fiado**.

**¿Por qué un fiado no tiene los botones «Editar» y «Anular»?** Porque ya recibió un pago, aunque sea una parte. Si de verdad está mal, anula pagos en la pestaña **Pagos** hasta que el fiado diga «Pendiente», corrige el fiado y vuelve a anotar los pagos que sí te hicieron.

**Una anulación no se puede deshacer.** Si te equivocaste al anular, anota el movimiento de nuevo.

## 9. Mensajes que pueden salir y qué hacer

| Mensaje | Qué pasó | Qué hacer |
| --- | --- | --- |
| **No se pudo registrar el pago** | La aplicación no pudo confirmar el pago y la deuda volvió a su valor. Lo que escribiste sigue ahí | Toca «Reintentar». Si cerraste o recargaste la página, mira primero en la pestaña **Pagos** si ya está |
| **No se pudo registrar el pago de…** / **No se pudo anotar el fiado de…** | Saliste de la cuenta antes de que terminara de guardar, y falló | Toca «Ver su cuenta», mira si el movimiento está y, si no, anótalo de nuevo |
| **No se pudo guardar el cambio…** / **No se pudo anular…** | Saliste mientras se guardaba una corrección, y falló | Toca «Ver su cuenta» y haz la corrección otra vez |
| **El pago no puede ser mayor que la deuda** | Escribiste más de lo que debe | Revisa el monto. El mensaje dice cuánto debe |
| **El monto debe ser mayor que 0** | Falta el monto, o es 0 | Escribe el monto |
| **Escribe el monto solo con números y punto, como 12.50** | Hay una letra, una coma o un símbolo | Quita lo que sobra |
| **Usa como máximo 2 decimales** | Pusiste más de dos números después del punto | Escribe, por ejemplo, 12.50 |
| **El monto no puede pasar de S/ 10,000.00** | El monto es muy alto | Revísalo. Si es correcto, anótalo en dos partes |
| **Escribe una descripción** | La descripción está vacía | Escribe qué se llevó o cómo pagó |
| **Este fiado ya recibió pagos y no se puede modificar** | El cliente ya pagó una parte de ese fiado | Si está mal, mira [Corregir un error](#8-corregir-un-error) |
| **Escribe el motivo de la anulación** | Falta el motivo | Escríbelo y toca otra vez el botón para anular |
| **El nombre debe tener entre 2 y 60 letras** | El nombre es muy corto o muy largo | Corrige el nombre |
| **El celular debe tener 9 dígitos y empezar en 9** | Falta o sobra un número | Revisa el celular |
| **Ya hay un cliente con ese celular** | Ese número ya está registrado | Toca «Ver su cuenta» para ir a ese cliente |
| **La fecha no puede ser futura** | Elegiste un día o una hora que todavía no llega | Cambia la fecha |
| **No pudimos cargar…** | Se cortó la conexión, o la computadora donde está instalado FiadoFácil no responde | Revisa tu conexión y que esa computadora esté encendida, y toca «Reintentar» |
| **Este cliente no existe** | La dirección es de un cliente que no está registrado | Búscalo en Clientes |
| **No encontramos esta página** | La dirección está mal escrita | Toca «Ir al inicio» |
| **Algo falló de nuestro lado** | Hubo un problema en la aplicación | Espera un momento y toca «Reintentar». Si no aparece, toca otra vez el botón con el que guardabas: lo que escribiste sigue ahí. Si el mensaje ocupa toda la pantalla, «Reintentar» vuelve a cargar la página: antes de repetir lo último, mira en la cuenta si quedó anotado. Si continúa, avisa a quien la instaló |

<img src="docs/manual/10-pago-fallido.png" alt="Aviso «No se pudo registrar el pago» en el celular, con el botón «Reintentar»" width="320">

## 10. Preguntas frecuentes

**¿Puedo borrar un cliente?** No. Si no tiene deuda, elige «Con deuda» en Clientes y no lo verás en la lista.

**¿Puedo cobrar intereses?** No. FiadoFácil solo suma lo que fías y resta lo que te pagan.

**¿Funciona sin internet?** No. Necesita conexión con la computadora donde está instalado.

**¿Mi cliente puede ver su cuenta?** No tiene un acceso propio. FiadoFácil no pide contraseña: quien tenga la dirección y pueda llegar a tu computadora por la red ve todas las cuentas. No la compartas. Para mostrarle el detalle a un cliente, envíaselo por WhatsApp.

**Anoté tarde una compra de hace días. ¿Qué pasa?** Cambia la fecha de la compra para acordarte del día. Los pagos siguen el orden en que anotaste, no esa fecha.
