# Bitácora de trabajo — POS Liverpool

Registro en español plano de lo que se ha hecho al sistema.

---

## 30 de diciembre de 2026  ·  `v0.35.0`

- Al registrar una venta ya se puede anotar qué facialista ayudó. Es opcional y no lleva porcentaje.
- En el Dashboard, Ventas → Colaboraciones dice en cuántas ventas ayudó cada facialista.
- Facialistas de Insurgentes: Valeria Hernández, Mileidy Rubio, Brandon Mancilla y Lizbeth Valverde.
- Quién es facialista se cambia en Administración → Altas y bajas.

---

## 29 de diciembre de 2026  ·  `v0.34.0`

- La página de Administración ya tiene el mismo diseño que el Dashboard Liverpool.
- No se quitó ninguna opción. Se agregó un buscador de usuarios.
- Si entras desde el Dashboard con tu usuario, al terminar te regresa al Dashboard.
- También se puede usar desde el celular.

---

## 29 de diciembre de 2026  ·  `v0.33.1`

- El Dashboard Liverpool ya tiene el diseño nuevo: más limpio, con menos scroll y un menú de 5 secciones.
- Hay un Resumen con las ventas y lo que falta atender.
- Se agregaron la lista de todos los tickets y las existencias de todas las tiendas.
- No se quitó ninguna opción. Subir tickets e Historial del bot están en el menú, en "Más".
- También se puede usar desde el celular.

---

## 29 de diciembre de 2026  ·  `v0.32.1`

- La página de reportes ahora se llama Dashboard Liverpool. La dirección es la misma.

---

## 29 de diciembre de 2026  ·  `v0.32.0`

- El inventario de cada tienda ya se puede subir en Excel desde Reportes.
- Solo lo pueden hacer administradores y gerentes; cada gerente, el de sus tiendas.
- Se agregaron los tester que faltaban de la hoja de papel; ya son 47.

---

## 29 de diciembre de 2026  ·  `v0.31.0`

- Ya están registrados 23 tester y 12 regalos de Liverpool.
- Los tester se llevan en dos estados: nuevo (cerrado) y en uso (abierto), con un control diario igual a la hoja de papel.
- Los regalos se eligen al registrar una cortesía.
- La pantalla de Check in ya muestra las entradas y salidas de toda la semana.

---

## 29 de diciembre de 2026  ·  `v0.30.0`

- Para registrar una sesión basta la foto de la tarjeta del cliente: el sistema llena los datos, se revisan y el cliente firma en la tablet.
- La foto queda guardada y se ve en Reportes, en la pestaña Sesiones.
- Se cargaron las 9 sesiones del 28 de diciembre de Insurgentes: 370 minutos, $370.

---

## 29 de diciembre de 2026  ·  `v0.29.0`

- La pantalla de Check in ahora tiene dos botones: Check in para la llegada y Check out para la salida.
- El POS estuvo sin datos en la mañana porque ERPNext dejó de aceptar su llave; se resolvió actualizando el acceso.

---

## 28 de diciembre de 2026  ·  `v0.28.1`

- Ya se pueden agendar citas con servicios nuevos, como Glow Passport. Antes salía el error 417.
- Si algo falla al guardar una cita, la tablet ya dice el motivo.

---

## 28 de diciembre de 2026  ·  `v0.28.0`

- Las sesiones ya se registran en la tablet con firma del cliente y calculan su pago: $1 por minuto.
- Regalo y cortesía se registran, pero no se pagan.
- Si una sesión se repite o pasa del paquete, se necesita el PIN del gerente.
- Nueva Hoja de sesiones en la tablet y pestaña Sesiones en Reportes, con pago por persona y por semana y Excel.
- Al dividir una venta ya aparecen quienes no hicieron check in.

---

## 28 de diciembre de 2026  ·  `v0.27.2`

- "Mercancía" ahora dice "Producto" en la tablet, los reportes y los Excel.
- Nueva pestaña Servicios en la administración: nombre, precio, tiempo, foto y tiendas. Todo queda en ERPNext.
- La tablet muestra solo los servicios de su tienda, con foto y tiempo.
- La agenda usa el tiempo de cada servicio para avisar si dos citas se enciman.

---

## 28 de diciembre de 2026  ·  `v0.26.1`

- La agenda avisa si dos citas se enciman con la misma persona o la misma cabina.
- Ahora se elige la cabina o silla desde que se agenda.

---

## 28 de diciembre de 2026  ·  `v0.25.1`

- El check in y la salida funcionan sin internet, con el rostro. Se suben solos con su hora real.
- La app abre aunque no haya conexión.
- Asistencia marca lo que se hizo sin conexión y avisa si movieron el reloj de la tablet.
- Las ventas pendientes ya no se borran si el servidor las rechaza.
- Se corrigió que quien ya salió seguía apareciendo para ventas.

---

## 23 de diciembre de 2026  ·  `v0.24.1`

- Reportes ya tiene botón para regresar a Horarios, Usuarios y lo demás.
- Desde la administración en la tablet se puede regresar al POS.
- El botón atrás del navegador ya funciona entre pestañas.

---

## 23 de diciembre de 2026  ·  `v0.24.0`

- Los tickets por revisar se abren con su foto al lado, para corregirlos o confirmarlos.
- Si un ticket está repetido, se compara con el otro y se cancela el que sobra.
- Queda registrado quién revisó y qué cambió.

---

## 23 de diciembre de 2026  ·  `v0.23.0`

- Apartado de altas y bajas: se da de alta, se cambia de tienda, se da de baja con motivo y se reactiva.
- La baja quita el acceso, el PIN y el rostro en un solo paso, y todo queda en un historial.
- Pendiente: ligar a los gerentes con su empleado de ERPNext.

---

## 23 de diciembre de 2026  ·  `v0.22.0`

- Los horarios ya se pueden modificar o subir por Excel desde el admin.
- Se puede reiniciar una tienda para quitar los datos de prueba, con respaldo y contraseña.
- Una tienda "En operación" ya no se puede reiniciar por accidente.
- Se pueden dar de baja las tablets que sobran.
- Pendiente: reiniciar Insurgentes, cargar su horario y marcarla en operación.

---

## 22 de diciembre de 2026  ·  `v0.21.0`

- Ya se puede vender desde el catálogo: se tocan los productos o servicios y la venta sale casi llena.
- Existe el inventario de testers: se reciben, se cuentan, se pasan desde mercancía y se dan de baja.
- Al recibir se elige si entra para venta, insumo, tester o merma.
- Pendiente: agregar Glow Passport al catálogo de servicios; paquetes compartidos e historial por cliente.

---

## 22 de diciembre de 2026  ·  `v0.20.0`

- Reporte nuevo "Facturas": se sube la lista de Liverpool y el sistema dice cuáles cuadran con los tickets y cuáles no.
- Reporte nuevo "Citas por ticket": cuántas sesiones trae cada ticket, cuántas se aplicaron y cuántas faltan.
- Botón para cargar el historial del Google Sheet del bot.
- Pendiente: confirmar cuántas sesiones trae cada paquete.

---

## 22 de diciembre de 2026  ·  `v0.19.0`

- El check in ahora también registra la salida. Si alguien la olvida, el gerente pone la hora con su PIN.
- Reporte nuevo de movimientos de inventario: qué entró, qué salió, qué pasó a merma, quién y por qué.
- Reporte nuevo de asistencia con horas por persona.
- Al recibir mercancía y al contar se elige quién lo hizo.

---

## 22 de diciembre de 2026  ·  `v0.18.0`

- El POS ya muestra solo los 26 productos de Liverpool, con su foto, precio y SKU. Antes salían 461 de todas las líneas.
- La lista se administra en ERPNext, en "Producto Liverpool". Quitar "Activo" lo esconde del POS.
- Se dieron de alta en ERPNext el Kit fango balance & detox y el Gua Sha Contour.
- Al contar insumos ya se pueden agregar insumos desde el buscador.

---

## 21 de diciembre de 2026  ·  `v0.17.0`

- Se encontró por qué cualquier cara hacía check in: en la tablet, el motor de reconocimiento veía iguales todas las caras.
- Se cambió por otro motor que no usa el chip gráfico de la tablet. En pruebas con 8 personas, ninguna cara ajena entró.
- Hay que registrar de nuevo los rostros.
- Pendiente: una foto de la persona registrada todavía puede pasar.

---

## 21 de diciembre de 2026  ·  `v0.16.0`

- El check in tiene un botón para usar la cámara trasera o la frontal. La tablet recuerda cuál se eligió.
- La foto de cada intento dice con qué cámara se tomó, para comparar cuál reconoce mejor.

---

## 21 de diciembre de 2026  ·  `v0.15.0`

- El recuadro de la cámara del check in ahora es vertical, igual que el óvalo para la cara.
- El reconocimiento es más exigente: compara contra las 3 fotos más parecidas de cada persona, no solo contra la mejor.
- Cada intento de check in con la cara queda guardado en ERPNext ("Intento Check in Liverpool") con foto y % de parecido.
- En /admin hay una pestaña "Rostros y check in" para ver quién ya registró su cara y borrarla si hay que registrarla de nuevo.

---

## 21 de diciembre de 2026  ·  `v0.14.1`

**Lo que se arregló**

- Check in: cuando el sistema no estaba seguro de quién era, sugería el nombre de la persona más parecida, y con el PIN del gerente se registraba aunque fuera otra cara. Ya no sugiere nombre, y ahora pide un parecido mucho mayor para reconocer a alguien.

## 21 de diciembre de 2026  ·  `v0.14.0`

**Lo nuevo**

- **Horarios:** desde Check in, un gerente o administrador escribe su contraseña y define el horario de la semana. Al guardarlo queda bloqueado; para cambiarlo hay que volver a escribir la contraseña.
- **Inventario bloqueado:** al terminar un conteo se muestra un resumen para confirmar. Después de confirmar, el inventario queda bloqueado y un nuevo conteo pide contraseña de gerente o administrador.
- **Agenda:** al agendar se elige el servicio de una lista con su precio (para mostrárselo al cliente) y quién vende o hace el facial. Ya no se pide teléfono.

**Lo que se arregló**

- Check in: la cara se detecta a más distancia de la tablet.
- El registro del rostro ya no se queda atorado en "Sube un poco la barbilla".

## 21 de diciembre de 2026  ·  `v0.13.0`

**Lo nuevo**

- **Agenda de faciales propia**, mientras se resuelve lo de Flowww. Desde la tablet se agendan citas (cliente, teléfono, fecha, hora, servicio y datos del paquete) y quedan guardadas en ERPNext por tienda.
- Al tocar una cita se registra el facial realizado (facialista, cabina y firma del cliente), se cambia la fecha u hora, o se marca "No asistió" o "Cancelada".
- El "Facial sin cita" ya se guarda de verdad (antes era de ejemplo), con la foto del ticket.

## 21 de diciembre de 2026  ·  `v0.12.0`

**Lo nuevo**

- Protección contra código inyectado (CSP): el navegador solo ejecuta el código del propio POS. Si alguien lograra meter un script en algún texto, no correría, y así no podría robar la sesión de un gerente.
- La letra del POS (Nunito) ya viene del propio POS y no de Google: la pantalla aparece más rápido y no depende de otro servicio.

## 21 de diciembre de 2026  ·  `v0.11.1`

**Lo que se mejoró (diagnóstico de calidad)**

- La app descarga menos datos: los archivos van comprimidos y, si no cambiaron, la tablet ya no los vuelve a bajar. El reconocimiento facial baja de 2 MB a medio MB.
- Protecciones extra del navegador (la página no se puede meter dentro de otra, cámara solo para el propio POS).
- El POS ya no aparece en buscadores como Google.
- Mejor contraste en el encabezado de /admin y /reportes.

## 21 de diciembre de 2026  ·  `v0.11.0`

**Lo nuevo**

- En la tablet, el botón de arriba a la derecha ahora es **Iniciar sesión**. El gerente entra con su usuario y la tablet queda en su tienda sin pedir PIN.
- Si el gerente tiene varias tiendas, la tablet le muestra solo las suyas para escoger. Si la tablet estaba en otra tienda, pregunta antes de cambiarla.
- Con la sesión abierta, la pantalla dice "¡Hola, (nombre)!" y desde su nombre puede cerrar sesión o ir a su PIN y contraseña.

**Lo que cambió**

- El PIN de cada usuario es de 4 números.

## 21 de diciembre de 2026  ·  `v0.10.0`

**Lo nuevo**

- Página **/admin** para dar de alta a los gerentes y administradores del POS y asignarle a cada gerente sus tiendas. Se entra con usuario y contraseña.
- Cada usuario nuevo recibe una contraseña temporal y la cambia por una suya al entrar la primera vez.
- Cada gerente pone su propio PIN desde "Mi cuenta". Ese PIN solo funciona en las tablets de sus tiendas.
- Los gerentes también pueden ver en /reportes las ventas de sus tiendas con su usuario.

**Lo que cambió**

- Los PIN ya no se capturan en Railway. La variable PINES_GERENTES sigue sirviendo solo para quien todavía no tiene usuario; cuando todos tengan, se borra.

## 21 de diciembre de 2026  ·  `v0.9.0`

**Lo nuevo**

- En la página de reportes hay una pestaña nueva, **Subir tickets**: eliges la tienda, arrastras las fotos de los tickets y la IA las lee. Revisas la tabla, corriges lo que haga falta (monto, número de documento, vendedor) y le das **Registrar**. Cada venta queda en ERPNext con su foto.
- Un ticket que ya estaba (por WhatsApp, la tablet o una carga anterior) se marca y no se vuelve a registrar. Tampoco se registra dos veces la misma foto.

**Lo que se arregló**

- La clave de la página de reportes no dejaba entrar.
- La lectura con IA en la tablet no funcionaba porque la variable de la llave quedó escrita como ANTROPIC_API_KEY; ahora se acepta así.

## 17 de diciembre de 2026  ·  `v0.8.0`

**Lo nuevo**

- Reportes de ventas en Excel. Desde la compu, en la página **/reportes** con una clave, se ven todas las tiendas. Desde la tablet, con el botón **Reportes** en Ventas y el PIN del gerente, solo se ve su tienda.
- El Excel trae: resumen, ventas por día y tienda, por vendedor, el detalle de cada ticket (Docto, TERM, VEND, productos, monto), lo que hay que revisar y las canceladas. Los totales se calculan desde el detalle, así que siempre cuadran.
- Un mismo ticket ya no se cuenta dos veces: se compara la tienda, el número de documento y la fecha.
- Las ventas que ya estaban en el Google Sheet del bot se pueden pasar al POS para que el reporte tenga todo el historial.

## 11 de diciembre de 2026  ·  `v0.7.1`

**Lo que cambió**

- Al registrar una cortesía ya no se pregunta el tipo; solo a nombre de quién va y qué insumos se usaron.

## 10 de diciembre de 2026  ·  `v0.7.0`

**Lo nuevo**

- El catálogo ahora se ve en tarjetas con la foto de cada producto; al tocar una, se abre en grande para enseñársela al cliente.
- Los productos que aún no tienen foto muestran un dibujo según su tipo (aceite, vela, difusor…), marcado como imagen ilustrativa.

## 10 de diciembre de 2026  ·  `v0.6.1`

**Lo nuevo**

- El POS ya se ve bien con la tablet en vertical: nada se encima y todo cabe en la pantalla, en todas las secciones.

## 10 de diciembre de 2026  ·  `v0.6.0`

**Lo nuevo**

- Al tomar la foto del voucher, la IA llena sola el monto, el número de documento y si es mercancía o servicio. La vendedora solo confirma. Si la lectura es dudosa (por ejemplo, monto escrito a mano), avisa para revisarlo.
- Las ventas que se mandan por foto al grupo de WhatsApp de la tienda también quedan registradas en el POS (en ERPNext), además del Google Sheet. Si en el grupo piden un "cambio", la venta del POS se corrige sola.
- Si el bot no reconoce a la vendedora en ERPNext, la venta queda "por verificar".
- Un mismo ticket no se registra dos veces: si ya entró por WhatsApp, la tablet avisa que ya está.

## 8 de diciembre de 2026  ·  `v0.5.0`

**Lo nuevo**

- Las ventas, cortesías e inventario ya se guardan en ERPNext, ya no solo en la tablet.
- Al vender mercancía se eligen los productos y se descuentan del inventario de la tienda; si se cancela la venta (con PIN del gerente), el inventario regresa.
- Las cortesías descuentan los insumos usados.
- Inventario: conteo, recepción de mercancía y bajas (con PIN) ya mueven el inventario real en ERPNext.
- Cada tablet se autoriza una sola vez con el PIN de un gerente; si una tablet se pierde, se bloquea desde ERPNext.
- Sin internet, las ventas y cortesías se guardan en la tablet y se suben solas al volver la señal.
- Floww sigue pendiente (citas de ejemplo).

## 7 de diciembre de 2026  ·  `v0.4.1`

**Lo nuevo**

- Todo el POS cabe en la pantalla de la Galaxy Tab A11 sin tener que deslizar.
- En el horario del check in, los vendedores aparecen con nombre corto y los gerentes rotativos en una línea abajo.
- Si se instala en la tablet como app, abre a pantalla completa.

## 3 de diciembre de 2026  ·  `v0.4.0`

**Lo nuevo**

- El check in ya reconoce la cara: la persona se para frente a la tablet y queda registrada en ERPNext con la hora y una foto de evidencia.
- La primera vez, cada quien firma el aviso de privacidad, la tablet toma 5 muestras de su rostro y un gerente lo autoriza con su PIN.
- Si la tablet no la reconoce, solo puede checar con el PIN de un gerente, y queda marcado como "manual autorizado".
- Los PIN de los gerentes se ponen en Railway (variable PINES_GERENTES). Tras 5 intentos fallidos, se bloquea 5 minutos.

## 3 de diciembre de 2026  ·  `v0.3.0`

**Lo nuevo**

- Los vendedores ya salen de ERPNext: cada tablet elige su tienda una vez y ve solo a los vendedores de esa sucursal, más los gerentes Liverpool que rotan entre tiendas.
- Cambiar la tienda de una tablet pide el PIN del gerente.
- Ventas, citas e inventario siguen siendo de ejemplo; el horario aparece vacío hasta conectarlo con Asistencia.

## 3 de diciembre de 2026  ·  `v0.2.0`

**Lo nuevo**

- El POS ya puede conectarse a ERPNext. Las llaves se ponen en Railway y nunca se guardan en la tablet.
- Nueva página para revisar la conexión: abrir `/api/erpnext/estado` en el navegador dice si quedó bien y, si no, qué falta.

## 3 de diciembre de 2026  ·  `v0.1.0`

**Lo nuevo**

- Nace el POS de Liverpool para tablet, con el fondo rosa y los botones grandes del diseño.
- Todas las pantallas del diseño ya se pueden recorrer y usar: Inicio, Ventas, Check in, Cortesía, Floww, Inventario y los dos catálogos.
- Por ahora trabaja en **modo prueba**: los datos son de ejemplo y se quedan solo en la tablet. Todavía no guarda nada en la base de datos de la empresa.
- La IA que lee vouchers y tickets todavía no está: los datos se capturan a mano mientras conseguimos fotos reales para probarla.
- El check in abre la cámara, pero por ahora cada quien toca su nombre; el reconocimiento facial se conectará con el de Asistencia.
