# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado: SemVer.

## [0.35.0] - 2026-12-30

### Added
- Colaboraciones de facialistas: al registrar una venta se anota, opcional, qué facialista ayudó. No lleva porcentaje: la venta sigue completa para el vendedor. Se corrige el mismo día en "Dividir venta" y después en el Dashboard.
- Dashboard → Ventas → Colaboraciones: cuántas ventas por facialista, a quién ayudó y el ticket. Dos hojas nuevas en el Excel de ventas.
- Administración → Altas y bajas: función Vendedor o Facialista (`POST /api/admin/personal/funcion`), con historial.
- ERPNext: *Venta Liverpool* `facialistas` (claves separadas por coma) y tipo "Función" en *Movimiento Personal Liverpool*.
- `POST /api/ventas/:id/colaboracion`.

## [0.34.0] - 2026-12-29

### Added
- Administración con el mismo diseño del Dashboard: menú a la izquierda, abajo en el celular, y una vista a la vez. Estilos propios en `public/css/admin.css`.
- Buscador de usuarios. "Entrar con mi usuario" en el Dashboard regresa al Dashboard al terminar (`/admin?ir=dashboard`).

### Changed
- Usuarios, Altas y bajas y Tiendas se dividen en vistas (lista, gerentes por tienda, historial, tablets). Los botones de guardar quedan siempre a la vista.
- Rostros abre en Insurgentes. Salir avisa si hay un horario sin guardar.

## [0.33.1] - 2026-12-29

### Fixed
- El panel de detalle del Dashboard ya no abre con contorno rosa.

## [0.33.0] - 2026-12-29

### Added
- Dashboard Liverpool con diseño nuevo: menú de 5 secciones (Resumen, Ventas, Sesiones, Inventario, Asistencia) y "Más" con Subir tickets, Historial del bot y Administración. Vista para celular con el menú abajo.
- Resumen: ventas por hora, día o mes, por tienda o vendedor, sesiones por pagar y "Por atender", que lleva a cada pendiente.
- Ventas → Tickets: lista completa con buscador (`/api/reportes/ventas?detalle=1`). Panel al lado con la foto para confirmar o corregir.
- Inventario → Existencias: lo que hay hoy en cada tienda, con fecha del último conteo y Excel (`existencias.js`, `/api/reportes/existencias`).
- Sesiones: al tocar a una persona se ven sus últimas sesiones con la firma.

### Changed
- Subir inventario va en 3 pasos. Un administrador con su usuario puede subir tickets escribiendo la clave de reportes ahí mismo.
- La tienda y el periodo se aplican al elegirlos. Lo ya leído se reusa un minuto; el botón Actualizar lo vuelve a pedir.
- El enlace viejo `/reportes#reportes` abre Ventas → Vendedores; sin nada abre Resumen.

## [0.32.1] - 2026-12-29

### Changed
- La página de reportes ahora se llama "Dashboard Liverpool" (título, encabezado y enlace desde la administración). La dirección `/reportes` no cambia.

## [0.32.0] - 2026-12-29

### Added
- Reportes → Subir inventario: Excel por tienda con productos, insumos, regalos y tester (nuevo y en uso). Se descarga, se llena "Contado" y se sube; muestra las diferencias antes de guardar. Lo vacío no cambia. Acepta varias tiendas, una por hoja.
- Solo con usuario de administrador (todas las tiendas) o gerente (las suyas). La clave compartida de reportes no da acceso.
- Se guarda como conteo: ajusta en ERPNext, bloquea el inventario y queda en Movimientos con el nombre de quien lo subió.
- 24 tester más de la hoja de papel (`TES-LIV-24` a `47`): aparatología, crioterapia, imán, refills y otros.

## [0.31.0] - 2026-12-29

### Added
- 23 tester (`TES-LIV-01` a `23`, grupo "Tester Liverpool") y 12 regalos (`REG-LIV-01` a `12`, grupo "Regalos Liverpool") en ERPNext.
- Tester en dos estados: nuevo (cerrado) y en uso (abierto). Almacén "Tester nuevo Liverpool …" por tienda; el de siempre, "Tester Liverpool …", es el de en uso.
- Control de tester (antes Existencias tester), como la hoja de papel: había, entró, salió y hay de cerrados; había, abrió, vacíos y hay de abiertos. Se consulta por día. Tocar un tester registra que se abrió uno o que se terminó (con PIN del gerente).
- Los regalos se eligen al registrar una cortesía y se descuentan del inventario.
- Conteo de tester con todos los registrados y sus dos estados. Reporte de movimientos con tester nuevo y en uso.

### Changed
- "Foto de la tarjeta" ahora dice "Foto del voucher de seguimiento".

### Fixed
- La pantalla de Check in muestra las entradas y salidas de toda la semana; antes solo las de hoy.

## [0.30.0] - 2026-12-29

### Added
- "Registrar sesión" (antes "Sesión sin cita") con foto de la tarjeta del cliente o de su ticket: la IA llena cliente, Dcto, número de sesión, servicio, cabina o silla y quién la dio cuando se puede. La persona revisa y el cliente firma en la tablet. Ruta `POST /api/leer-tarjeta`.
- Si el Dcto de la foto tiene cita pendiente hoy, se cierra esa cita en lugar de crear otra sesión.
- La foto queda guardada con la sesión y se ve en Reportes → Sesiones, junto a la firma.
- Una sesión puede llevar dos Doctos ("2921/6125"); los avisos de repetida y Citas por ticket revisan ambos.
- Las sesiones cargadas de la hoja de papel salen con firma "En papel" en el reporte y el Excel.

## [0.29.0] - 2026-12-29

### Added
- Botón "Check out" en la pantalla de Check in, aparte de "Check in". Cada uno registra solo lo suyo: si ya hay llegada, "Check in" lo avisa; si no la hay, "Check out" pide registrarla primero. La salida se sigue confirmando con "Sí, ya me voy".

### Changed
- El botón "Check in" es más chico para dar lugar al de salida.
- Los avisos largos se quedan más tiempo en pantalla.

## [0.28.1] - 2026-12-28

### Fixed
- Las citas con un servicio dado de alta en Servicios (como Glow Passport) fallaban con "ERPNext respondió 417": `servicio_codigo` exigía que el servicio existiera como artículo de ERPNext. El campo de Cita Liverpool ahora es de texto.
- Si ERPNext rechaza una cita o sesión, la tablet muestra el motivo y no solo el número de error.

## [0.28.0] - 2026-12-28

### Added
- Sesiones: $1 por minuto a quien da la sesión (facialista o vendedor), aparte de la comisión por venta. Solo se pagan las realizadas con firma del cliente; regalo y cortesía van en $0.
- Al registrar una sesión, con o sin cita: tipo, Dcto y número de sesión (obligatorios si es pagada), servicio, quién la dio, cabina o silla y firma. Los minutos salen del servicio; solo se eligen (30, 50 o 60) si el servicio no tiene tiempo.
- Pide PIN del gerente si la sesión está repetida, pasa de las que trae el ticket, el total no coincide con el ticket o la cita era de otro día.
- Hoja de sesiones por día en la tablet, con total por persona. Desde ahí se corrige o anula con PIN y motivo; queda el historial.
- `/reportes` → Sesiones: totales de 30, 50 y 60 min, pago por persona y por semana (lunes a domingo), firma y Excel con la hoja del día.
- Cita Liverpool: campos `tipo_sesion`, `minutos`, `pago`, `firmada`, `autorizado_por` e `historial_sesion`.

### Changed
- Al dividir una venta aparece todo el personal de la tienda; quien no ha hecho check in sale marcado "Sin check in hoy".
- Citas por ticket ya no cuenta las sesiones de regalo o cortesía, y cuenta bien dos sesiones distintas del mismo ticket el mismo día.

## [0.27.2] - 2026-12-28

### Changed
- "Mercancía" ahora dice "Producto" o "Productos" en la tablet, los reportes y los Excel. En ERPNext el valor guardado sigue siendo "Mercancía", para no partir el historial.

## [0.27.1] - 2026-12-28

### Changed
- En la administración y la tablet, "Procedimientos" ahora se llama "Servicios". En ERPNext el registro sigue siendo `Procedimiento Liverpool`, porque `Servicio Liverpool` ya guarda las sesiones por código de ticket.

## [0.27.0] - 2026-12-28

### Added
- `/admin` → Procedimientos (solo administrador): ver, agregar, editar y ocultar, con nombre, precio, tiempo, foto y si va en todas las tiendas o solo en algunas. Se guardan en ERPNext en `Procedimiento Liverpool`.
- Los servicios "LIV …" que ya existían aparecen solos y conservan su código; el artículo original de ERPNext no se modifica.
- Código del ticket de Liverpool opcional, para que sus sesiones se cuenten en Citas por ticket.

### Changed
- En la tablet, "Catálogo de servicios" ahora se llama "Procedimientos" y muestra foto y tiempo. Cada tienda ve, vende y agenda solo los suyos.
- El aviso de citas encimadas usa el tiempo del procedimiento.

## [0.26.1] - 2026-12-28

### Fixed
- La duración de la cita se lee como viene en el catálogo ("LIV Contour Glow 30").

## [0.26.0] - 2026-12-28

### Added
- Agenda: avisa si una cita se encima con otra de la misma persona o la misma cabina o silla, tomando en cuenta la duración del servicio (50 min si el nombre no la dice). Dice con quién choca y permite agendar de todos modos. También avisa al reactivar una cita.
- Al agendar se puede elegir la cabina o silla; al registrar el facial ya aparece marcada, igual que quien atiende.
- Al elegir la hora se ven las otras citas de ese momento, aunque no tengan persona ni cabina.

## [0.25.1] - 2026-12-28

### Fixed
- La copia de la app para abrir sin internet lleva su número de versión, para que se renueve completa en cada actualización.

## [0.25.0] - 2026-12-28

### Added
- Check in y salida sin internet: la tablet reconoce el rostro, guarda la hora real y la foto, y los sube sola al volver la conexión.
- La app abre sin internet (`sw.js` guarda la app y el motor de reconocimiento facial).
- "Por subir": lista de lo guardado en la tablet, con botón para subirlo y el motivo si el servidor no lo aceptó.
- Reportes → Asistencia marca "Sin conexión" y "Revisar reloj" (si se movió la hora de la tablet); el Excel trae la nota.
- Campos en `Employee Checkin`: `custom_sin_conexion`, `custom_subido_en`, `custom_revisar_reloj`.

### Changed
- Nada de lo guardado en la tablet se borra solo: tras 5 rechazos queda en la lista hasta que un gerente lo quite con su PIN.
- Con Wi-Fi pero sin internet la app ya no se queda esperando.

### Fixed
- La tablet no recibía las salidas de hoy: quien ya se fue seguía apareciendo para ventas y se le volvía a preguntar.
- Una venta guardada justo mientras se subía otra se podía perder.
- Sin internet, el PIN de prueba 1234 se aceptaba en pantalla (el servidor nunca lo aceptó).

## [0.24.1] - 2026-12-23

### Fixed
- `/reportes` no tenía cómo regresar a la administración: ahora hay un botón "Regresar" que abre la pestaña en la que estabas (Horarios, Usuarios, etc.).
- `/admin` abierto desde la tablet tiene "Regresar al POS".
- El botón atrás del navegador regresa a la pestaña anterior en `/admin` y `/reportes`.
- Si sales de `/admin` con un horario sin guardar, el navegador avisa antes.

## [0.24.0] - 2026-12-23

### Added
- `/reportes` → Tickets por revisar: cada ticket se abre con su foto junto a los datos. Se corrige a mano o se confirma con "Todo está correcto", y pasa solo al siguiente. La foto se amplía y se gira; si falta, se puede agregar.
- Si hay otro ticket con el mismo Dcto y fecha, se muestra para comparar; el que sobra se cancela ahí mismo con motivo.
- Queda registrado quién revisó, cuándo y qué cambió (`revisado_en`, `revisado_por` y `revision` en `Venta Liverpool`).
- La foto también se abre desde el detalle de Facturas y de Citas por ticket.

### Changed
- Un ticket ya revisado sale de la lista. Si después llega un cambio por WhatsApp, no pisa lo corregido: vuelve a la lista con el aviso.

## [0.23.0] - 2026-12-23

### Added
- `/admin` → Altas y bajas (solo admin): quién usa el POS y en qué tienda. Alta de un empleado de ERPNext, cambio de tienda, baja con motivo y reingreso. La baja cierra su usuario, su PIN y sus sesiones, y borra su rostro. Historial y Excel.
- Avisos: usuarios activos de gente que RH ya dio de baja, personas sin tienda y gerentes sin ligar a su empleado.
- ERPNext: DocType `Movimiento Personal Liverpool`. El expediente del empleado no se modifica.

## [0.22.0] - 2026-12-23

### Added
- `/admin` → Horarios: ver y modificar el horario semanal de cada tienda, copiar la semana anterior y subirlo desde una plantilla de Excel. Admin: todas las tiendas; gerente: las suyas. Es el mismo horario de la tablet. Avisa si alguien más lo guardó mientras se editaba.
- `/admin` → Tiendas (solo admin): reinicio de una tienda para quitar datos de prueba, con lista previa, respaldo en Excel obligatorio, nombre de la tienda y contraseña. No toca usuarios, empleados, catálogo, precios ni tablets. Los tickets de WhatsApp, historial o foto van desmarcados.
- Marca "En operación": bloquea el reinicio de esa tienda.
- Lista de tablets autorizadas, con baja de las que ya no se usan.

### Changed
- El reporte de movimientos no muestra lo que canceló un reinicio.
- Al guardar un horario, quien ya no está en la tienda conserva sus turnos de esa semana.

## [0.21.0] - 2026-12-22

### Added
- Vender desde el catálogo de productos y de servicios: cada tarjeta tiene un "+" que la agrega a la venta; al registrar ya van los artículos, el tipo y el monto sugerido. Si el monto del ticket no coincide con el catálogo, avisa.
- Las ventas de servicio hechas desde el catálogo guardan el código de Liverpool, para contar sus sesiones en Citas por ticket (`servicios-liv.js`).
- Tester: almacén propio por tienda (`Tester Liverpool …` en ERPNext), con existencias, conteo, traspaso desde mercancía o insumos y salida. Con PIN de gerente.
- Recibir permite elegir cómo entra cada artículo: para venta, insumo, tester o merma. Antes solo aceptaba mercancía para venta.
- Movimientos de inventario: columnas y totales de tester.

### Changed
- El catálogo de servicios muestra solo los servicios de Liverpool.

## [0.20.0] - 2026-12-22

### Added
- `/reportes` → Facturas: se sube la lista de facturas de Liverpool (Excel o CSV) y se cruza con los tickets de mercancía y servicio por tienda, Dcto, fecha y monto. Reconoce varios tickets en una factura, varias facturas de un ticket y el total del día; separa fecha distinta, monto distinto, factura sin ticket y ticket sin factura. El admin puede ligar a mano, dar por buena o ignorar una factura con motivo. Excel.
- `/reportes` → Citas por ticket: sesiones incluidas, aplicadas, pendientes, agendadas y no aplicadas de cada ticket de servicio. Las sesiones por servicio se editan ahí mismo, y se pueden fijar para un solo ticket. Las hojas con el Dcto mal leído se ligan a su ticket con sugerencias. Excel.
- `/reportes` → Historial del bot (solo admin): carga el Google Sheet del bot (tickets y hojas de servicio) con vista previa, sin duplicar y sin mover inventario.
- ERPNext: DocTypes `Factura Liverpool`, `Sesion Liverpool` y `Servicio Liverpool`; campo `sesiones_ticket` en `Venta Liverpool`.

## [0.19.0] - 2026-12-22

### Added
- Salida: el mismo botón de Check in registra la salida de quien ya entró, con confirmación. Quien ya salió deja de aparecer en ventas, cortesías y faciales; el gerente puede incluirlo 30 minutos con su PIN. Para dividir una venta siguen apareciendo todos.
- Salidas sin registrar de los últimos 7 días: el gerente pone la hora real con su PIN. El sistema nunca inventa una hora. Informativo: no genera multas ni descuentos.
- Reporte de movimientos de inventario (`/reportes` y en la tablet, Inventario → Movimientos): recepciones, ventas, cortesías, merma, bajas, ajustes por conteo, cancelaciones y lo hecho directo en ERPNext, con quién, por qué y cuánto. Resumen por producto y Excel.
- El reporte marca lo vendido o usado que no se pudo descontar por falta de existencia.
- Reporte de asistencia (`/reportes`): entradas, salidas y horas por persona y día, con Excel.

### Changed
- Al recibir mercancía y al confirmar un conteo se elige quién lo hizo.
- La página de reportes tiene pestañas: Ventas, Movimientos de inventario, Asistencia y Subir tickets.

## [0.18.0] - 2026-12-22

### Added
- Catálogo propio de Liverpool (DocType `Producto Liverpool`): 26 productos con nombre, SKU de Liverpool, código de barras, precio, imagen y descripción, ligados al artículo de ERPNext. Fuente: "Base maestra mercaderia liverpool", hoja "Lista de precios_LIV_MERCADERÍA".
- El catálogo muestra precio; al abrir un producto se ven también su descripción y SKU de Liverpool. Se puede buscar por SKU, código de barras o categoría, con o sin acentos.

### Changed
- Catálogo de productos, ventas, conteo y recepción ofrecen solo los productos activos en `Producto Liverpool` (antes 461 artículos de todas las líneas). Los precios y fotos de las otras líneas no se tocan.

### Fixed
- Conteo de insumos: el buscador para agregar artículos solo ofrecía mercancía; ahora ofrece insumos.

## [0.17.0] - 2026-12-21

### Fixed
- Check in: cualquier cara entraba como la persona registrada. En la tablet, el motor anterior (human con WebGL) generaba la misma plantilla para todas las caras (hasta 100% de parecido con desconocidos), así que ningún umbral podía arreglarlo.

### Changed
- Motor de reconocimiento nuevo: `@vladmandic/face-api` (red dlib de 128 valores) en el procesador (WASM), no en el chip gráfico. Prueba en la app con 8 personas: 0 de 33 intentos ajenos aceptados (parecido máximo 0.39; se acepta desde 0.50).
- Los rostros registrados con el motor anterior ya no sirven: aparecen como "Sin registrar" y hay que registrarlos de nuevo. El servidor rechaza plantillas de otro motor.
- El registro exige que todas las muestras sean de la misma persona.

### Removed
- `@vladmandic/human`, con su prueba anti-foto, que dejaba pasar fotos (36 de 39 en la prueba). Una foto de la persona registrada puede pasar.

## [0.16.0] - 2026-12-21

### Added
- Check in: botón para cambiar entre la cámara frontal y la trasera (la trasera se pide a 1080p). La tablet recuerda la elegida; si no hay trasera, regresa a la frontal y avisa. Sirve también para registrar rostros.
- La foto de cada intento lleva en su nombre la cámara usada (`-frontal` / `-trasera`), para comparar el % entre ambas.

### Fixed
- Al volver rápido desde "Es mi primera vez" podían quedar dos reconocimientos corriendo a la vez.

## [0.15.0] - 2026-12-21

### Changed
- Check in: la cámara y el óvalo de la cara ahora son verticales (3:4), como se para una persona frente a la tablet. En la tablet parada la cámara es más grande.
- Reconocimiento más estricto: el parecido de cada persona es el promedio de sus 3 muestras más parecidas (antes bastaba con una sola). Una cara ajena puede parecerse por casualidad a una muestra, pero no a tres.
- Al reconocer se muestra el % de parecido. Si la persona ya tenía check in ese día, se aclara que no se registró otro.

### Added
- Bitácora de intentos de check in con la cara (DocType `Intento Check in Liverpool`): fecha, tienda, resultado (reconocido, repetido, dudoso, desconocido, sin vida, sin cara), empleado, % de parecido y foto. Sirve para revisar si alguien entró con otra cara.
- /admin → pestaña "Rostros y check in": por tienda, quién ya registró su cara, cuándo, y su último check in. Botón "Borrar rostro" (pide confirmar) para que la persona se registre de nuevo. El gerente solo ve sus tiendas.

## [0.14.1] - 2026-12-21

### Fixed
- Check in: una cara no registrada podía quedar a un paso de registrarse como otra persona. Si el parecido caía en la zona de duda, la pantalla "¿Quién eres?" ya traía preseleccionado al empleado más parecido y bastaba el PIN del gerente. Ahora la duda no sugiere ningún nombre.
- Umbrales recalibrados con las plantillas reales (misma persona: 0.85–1.00 entre muestras): se acepta desde 0.72 (antes 0.58), duda entre 0.62 y 0.72, margen contra el segundo más parecido 0.08. El mensaje de "No te reconozco" muestra el % de parecido para poder calibrar.

## [0.14.0] - 2026-12-21

### Added
- **Horarios** (`horarios.js`, *Horario Liverpool*): en Check in, "Definir/Cambiar horario" pide usuario y contraseña de un gerente de la tienda o de un admin y abre el editor semanal (entrada/salida o descanso por persona y día, aplicar a varios días, copiar la semana anterior). Al guardar queda **bloqueado**; para cambiarlo se pide de nuevo la contraseña. El horario de Check in ya sale de ERPNext.
- **Inventario bloqueado** (*Inventario Liverpool*): al terminar un conteo se muestra un resumen de diferencias para **confirmar**; al confirmar se ajusta y el inventario queda bloqueado. Un nuevo conteo pide contraseña de gerente o admin (el servidor responde 423 sin ella). La pantalla de inventario muestra el candado y la fecha del último conteo.
- `POST /api/autorizar-clave`: usuario + contraseña → permiso de 15 min solo para la tienda de la tablet (encabezado `X-POS-Autoriza`). Un permiso no sirve como sesión.
- Agenda: lista de servicios Liverpool con **precio** (precio de lista de ERPNext) y **vendedor o facialista** en lista desplegable. La cita guarda servicio, precio y vendedor.
- Catálogo: los artículos muestran su precio de lista.

### Changed
- Agenda: ya no se pide ni guarda teléfono del cliente.
- Check in: el tamaño mínimo de cara es relativo al video (16% del lado corto) en vez de 150 px fijos, con aviso "Aléjate" si está demasiado cerca.
- Registro de rostro: no se atora en una postura (después de 8 s toma la cara como venga), tope de 60 s y basta con 3 muestras buenas.

## [0.13.0] - 2026-12-21

### Added
- Agenda propia de faciales mientras no hay conexión con Flowww (`citas.js`, DocType *Cita Liverpool* en ERPNext). La pantalla "Floww Liverpool" pasa a "Agenda de faciales" y deja de usar citas de ejemplo.
  - **Nueva cita**: cliente, teléfono (opcional), fecha, hora (cada 15 min, 9:00–21:00), servicio, Dcto y número de facial del paquete, notas.
  - Al tocar una cita: registrar realizado (facialista, cabina y firma del cliente, que se adjunta en ERPNext), cambiar fecha/hora/datos, marcar *No asistió* o *Cancelada*, y volver a dejarla pendiente.
  - **Facial sin cita** se guarda en ERPNext como cita realizada con *Llegó sin cita* y la foto del ticket adjunta.
  - Resumen del día: realizadas, pendientes, sin cita, no asistió y canceladas.
- `GET/POST /api/citas`, `POST /api/citas/sin-cita`, `POST /api/citas/:id/realizada`, `POST /api/citas/:id/estado`. Siempre de la tienda de la tablet; alta idempotente con `idLocal`.

## [0.12.0] - 2026-12-21

### Added
- Política de seguridad de contenido (CSP) en todas las respuestas: solo corre JavaScript servido por el propio POS (nada en línea ni de otros dominios), sin `<object>`, sin incrustar el POS en otra página (`frame-ancestors 'none'`). Permite `wasm-unsafe-eval` y `connect-src data:/blob:`, que necesita la librería de rostros.
- Fuente Nunito servida desde el POS (`public/fonts`, variable, latin + latin-ext, licencia OFL) en lugar de Google Fonts; caché de un año.

### Changed
- Los scripts de `/admin` y `/reportes` pasan a `public/js/pagina-admin.js` y `public/js/pagina-reportes.js` (antes en línea).
- La foto de artículo que no carga se cambia por su ícono con un escucha global, no con `onerror` en línea.

## [0.11.1] - 2026-12-21

Diagnóstico de calidad web (Lighthouse 12 en local, tablet 800×1280) y correcciones.

### Changed
- Compresión gzip (`compression`) en JS, CSS, HTML y JSON: la librería de rostros baja de 2.0 MB a 0.47 MB por descarga.
- Los `.js`, `.css` y `.html` pasan de `no-store` a `no-cache`: siempre se revalidan (la tablet sigue recibiendo la última versión), pero si no cambiaron el servidor contesta 304 sin reenviarlos. Las respuestas de `/api` siguen sin caché.
- Encabezados de seguridad en todas las respuestas: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (cámara solo propia) y HSTS; se quita `X-Powered-By`.
- `robots.txt` (`Disallow: /`) y `<meta name="robots" content="noindex">`: es un sistema interno y no debe aparecer en buscadores.
- Contraste del subtítulo del encabezado en `/admin` y `/reportes` (3.5:1 → 4.5:1).

## [0.11.0] - 2026-12-21

### Added
- Inicio de sesión del gerente en la tablet: el botón de la esquina superior derecha (antes decía "se conectará en la siguiente fase") abre el inicio de sesión con el usuario de `/admin`. Con sesión, el saludo muestra su nombre y el botón abre su sesión (tiendas, cambiar tienda, ir a `/admin`, cerrar sesión).
- Al entrar, la tablet se acomoda sola: si el gerente tiene una sola tienda y la tablet no está autorizada, se autoriza en ella sin PIN; si está en otra tienda, pregunta si se cambia; si tiene varias (o es admin), muestra solo sus tiendas para elegir.
- Si entra con contraseña temporal, la tablet le pide cambiarla ahí mismo.
- `POST /api/dispositivo` acepta la sesión (`X-POS-Sesion`) en lugar del PIN, solo para tiendas asignadas al usuario.

### Changed
- El PIN de los usuarios de `/admin` es de 4 dígitos (el teclado de la tablet es de 4).

## [0.10.0] - 2026-12-21

### Added
- Inicio de sesión con usuario y contraseña (`usuarios.js`) y página `/admin` para administrarlos. Los usuarios viven en ERPNext en *Usuario POS Liverpool* (con la tabla hija *Usuario POS Liverpool Tienda*); contraseña y PIN solo como hash scrypt.
- Roles: **Admin** (todas las tiendas, administra usuarios) y **Gerente** (solo sus tiendas). Alta con contraseña temporal que se cambia al primer ingreso; reinicio de contraseña; quitar PIN; baja (cierra sus sesiones).
- Primer administrador desde `/admin` con la variable `ADMIN_CLAVE_INICIAL`.
- "Mi cuenta": cada usuario pone o quita su PIN (4–6 dígitos, único, sin secuencias obvias) y cambia su contraseña.
- `/reportes` acepta la sesión de `/admin`: el gerente ve solo sus tiendas; el admin, todas. La clave `REPORTES_LLAVE` sigue funcionando.

### Changed
- El PIN de gerente se valida contra los usuarios de `/admin` y **solo vale en las tiendas asignadas** (los admin, en todas). `validarPIN` recibe la tienda de la tablet.
- `PINES_GERENTES` queda como transitorio: solo vale para empleados que todavía no tienen usuario.
- En la tablet, los gerentes que aparecen en cada tienda son los usuarios Gerente asignados a ella (mientras no haya usuarios, sigue la regla anterior: todos los "Gerente Liverpool").

## [0.9.0] - 2026-12-21

### Added
- Subir tickets por foto (`carga.js`, pestaña "Subir tickets" en `/reportes`): se eligen o arrastran varias fotos, la IA las lee de 2 en 2, se revisan y corrigen en una tabla (fecha, hora, Docto, monto, tipo, vendedor) y se registran como *Venta Liverpool* con la foto adjunta y `origen` = "Carga manual". Endpoints `GET /api/carga/vendedores`, `POST /api/carga/leer`, `POST /api/carga/registrar` con la clave de reportes (`X-Reportes-Llave`).
- Sin duplicados: misma foto (`id_local` = `carga-<huella>`) o mismo tienda + Docto + fecha (contra WhatsApp, tablet y cargas anteriores). El vendedor se sugiere si el mismo VEND ya se asignó antes en esa tienda.

### Fixed
- La clave de `/reportes` no entraba: ahora se ignoran espacios y comillas alrededor de `REPORTES_LLAVE`.
- La lectura con IA acepta también la variable `ANTROPIC_API_KEY` (así quedó escrita en Railway).
- El POS usa el mismo criterio de lectura que el bot (TERM, VEND, hora, ticket de regalo, monto a mano; órdenes de compra no son tickets).

## [0.8.0] - 2026-12-17

### Added
- Reportes de ventas (`reportes.js`): `GET /api/reportes/ventas` en JSON o Excel (`formato=xlsx`) con hojas Resumen, Por día y tienda, Por vendedor, Detalle, Revisar y Canceladas. Los totales son fórmulas (SUMIFS) sobre la hoja Detalle, así que cuadran con los tickets. Las canceladas no suman.
- Página `/reportes` para la compu, con la clave `REPORTES_LLAVE` (todas las tiendas, atajos de fecha, vista previa y descarga).
- Botón "Reportes" en Ventas de la tablet: PIN de gerente → token de 30 min (`POST /api/reportes/token`), solo la tienda de la tablet.
- La venta del bot guarda los datos del ticket en campos nuevos de *Venta Liverpool* (si existen): `origen`, `ticket_term`, `ticket_tda`, `ticket_vend`, `ticket_productos`, `lectura_confianza`, `lectura_notas`, `vendedor_bot`, `registrado_en`. Sin esos campos todo sigue funcionando.
- Historial del Google Sheet del bot (`origen` = "Historial Sheet", `id_local` = `hoja-…`), con la hora de registro cuando el ticket no la trae.

### Changed
- Duplicados: un ticket es el mismo si coinciden tienda + No. Dcto (sin ceros a la izquierda) + fecha, tanto para el bot como para la tablet.
- Las ventas de la tablet se marcan con `origen` = "Tablet".

## [0.7.1] - 2026-12-11

### Changed
- La ventana *Registrar cortesía* ya no pide tipo de cortesía: solo vendedor (con check in hoy) e insumos usados.
- `POST /api/cortesias` ya no exige `tipo`. En ERPNext el campo *tipo* de *Cortesia Liverpool* quedó opcional y oculto (las cortesías anteriores lo conservan).

## [0.7.0] - 2026-12-10

### Added
- Catálogo de productos y servicios en tarjetas con foto (campo *Imagen* del artículo en ERPNext); al tocar una tarjeta se abre una vista grande para enseñarla al cliente, con existencia en tienda.
- `GET /api/imagen?ruta=` sirve las imágenes de ERPNext a la tablet (la credencial de la tablet viaja en `?d=` porque las `<img>` no mandan encabezados).
- Mientras un artículo no tenga foto se muestra un ícono ilustrativo según su grupo (aceite, vela, difusor, brisa, crema, kit, facial), marcado como "imagen ilustrativa".

## [0.6.1] - 2026-12-10

### Changed
- Diseño para tablet en vertical (Galaxy Tab A11 de pie, ~600×930 px): Inicio con Check in a lo ancho y 6 botones en 2 columnas; Ventas, Check in y Floww con el panel arriba y las acciones abajo en 2 columnas; Inventario en 2 columnas; ventanas emergentes en una columna. Todo cabe sin scroll y sin elementos encimados.
- El ajuste automático de escala también aplica en vertical (pantallas de 480 px o más de ancho).
- Las tarjetas de tiendas al autorizar la tablet ya no se estiran a toda la pantalla.

## [0.6.0] - 2026-12-10

### Added
- Lectura del voucher con IA (`POST /api/leer-voucher`, `voucher.js`): al tomar la foto en *Registrar venta* se llenan solos monto, No. Dcto y tipo (SECC 706 → mercancía, 708 → servicio), con aviso si la lectura es dudosa. Usa el mismo criterio que oliel-bot. Variables: `ANTHROPIC_API_KEY`, opcional `ANTHROPIC_MODELO`.
- Entrada del bot de WhatsApp (`POST /api/bot/ventas`, llave `BOT_LLAVE` en el encabezado `X-Bot-Llave`): registra como *Venta Liverpool* cada voucher que llega al grupo de la tienda. Tienda por nombre ("Tezontle" → "Liverpool Tezontle"), vendedor por celular (`cell_number`) o nombre completo; sin vendedor identificado queda por verificar. Un "cambio" en el grupo actualiza la misma venta (`id_local` = `wa-<mensaje>`); si el No. Dcto ya existe en la tienda no se duplica.

### Changed
- Registrar venta desde la tablet rechaza (409) un No. Dcto que ya registró el bot en esa tienda.
- Límite del cuerpo JSON a 6 MB (fotos del bot).

## [0.5.0] - 2026-12-08

### Added
- Tablets autorizadas: cada tablet se da de alta en su tienda con PIN de gerente (documento *Dispositivo POS Liverpool* en ERPNext; se bloquea desmarcando "Activo"). Todas las lecturas y escrituras del POS exigen la credencial de la tablet y respetan su tienda.
- Ventas en ERPNext (documento *Venta Liverpool*): registro con foto del voucher, vendedores con porcentaje, artículos vendidos (mercancía) que se descuentan del almacén de la tienda con un *Stock Entry*; dividir, cancelar con PIN (regresa el inventario), verificar con foto, búsqueda por Dcto o fecha.
- Cortesías en ERPNext (documento *Cortesia Liverpool*): tipos desde *Tipo Cortesia Liverpool*, insumos del grupo *Insumos Liverpool* descontados del almacén.
- Inventario en ERPNext: existencias por almacén de tienda y de merma, conteo que ajusta la diferencia (entrada/salida), recepción de mercancía, baja con PIN (mercancía/insumos → merma; merma → salida).
- Catálogos y buscador de artículos desde ERPNext.
- Cola sin internet: ventas y cortesías se guardan en la tablet y se suben solas al volver la conexión, sin duplicarse (id único). Las lecturas usan la última respuesta guardada cuando no hay red.
- Registrar venta de mercancía en dos pasos: datos del voucher y artículos vendidos.

### Changed
- Las fotos se reducen a ~1280 px antes de subirlas.
- La franja de "modo prueba" solo aparece sin ERPNext (y en Floww, que sigue con citas de ejemplo).

## [0.4.1] - 2026-12-07

### Changed
- Diseño compacto para tablets de ~8.7" (Galaxy Tab A11, ~1000×530 px útiles): todas las pantallas caben sin scroll; ventanas emergentes más compactas.
- Ajuste automático de escala (mínimo 70%) si algo aún no cabe en pantallas más chicas.
- Horario: solo vendedores en la tabla, con nombre corto; los gerentes rotativos van en una línea aparte.
- La app instalada abre a pantalla completa (`display: fullscreen`).

## [0.4.0] - 2026-12-03

### Added
- Check in con reconocimiento facial en la tablet (@vladmandic/human 3.3.6, servido desde el propio servidor): compara solo contra el personal de la tienda, con umbral, margen contra el segundo más parecido, 5 cuadros por decisión y prueba de vida/anti-foto.
- Registro de rostro la primera vez: aviso de privacidad con firma, 5 muestras guiadas y autorización del gerente con PIN. Se guarda en el documento "Rostro Liverpool" de ERPNext.
- Si no reconoce o hay duda, el check in se registra solo con PIN del gerente y queda como "Manual autorizado".
- `POST /api/autorizar`, `GET/POST /api/rostros`, `GET /api/checkins`, `POST /api/checkin` (crea *Employee Checkin* con método, similitud, quién autorizó, tienda y foto privada adjunta).
- PIN de gerentes en la variable `PINES_GERENTES` de Railway; bloqueo de 5 minutos tras 5 intentos fallidos.

### Changed
- El PIN de gerente se valida en el servidor (también para cambiar de tienda).

## [0.3.0] - 2026-12-03

### Added
- `GET /api/tiendas`: sucursales (Branch) de ERPNext que empiezan con "Liverpool ".
- `GET /api/vendedores?tienda=`: empleados activos con puesto "Vendedor Liverpool" de esa sucursal más los "Gerente Liverpool" (rotativos), con caché de 60 s.
- Pantalla para elegir la tienda de la tablet (la primera vez sin PIN; cambiarla pide PIN de gerente).
- Check in, cortesía, ventas y Floww usan el personal real de ERPNext cuando está configurado.

### Changed
- El horario muestra "—" para el personal sin horario cargado (pendiente de conectar con Asistencia).

## [0.2.0] - 2026-12-03

### Added
- Conexión con ERPNext desde el servidor mediante las variables `ERPNEXT_URL`, `ERPNEXT_API_KEY` y `ERPNEXT_API_SECRET` (las llaves nunca llegan a la tablet).
- `GET /api/erpnext/estado` para comprobar la conexión desde el navegador, sin mostrar llaves.
- `GET /api/config` indica si ERPNext está configurado.

## [0.1.0] - 2026-12-03

### Added
- Servidor Express con `/api/hora`, `/api/version`, `/entorno.js` y HTML sin caché.
- Capa de datos `public/js/datos.js` con datos de prueba en localStorage, intercambiable por Firestore/ERPNext.
- Pantalla Inicio con 7 accesos.
- Ventas: resumen por vendedor (mercancía/servicios/total), cifras del día, registrar venta con foto del voucher, registro manual por verificar, buscar ticket, dividir venta por porcentaje, cancelar con PIN de gerente, verificar ventas manuales con foto.
- Check in: horario semanal navegable, cámara frontal y registro de llegada (selección manual mientras se conecta el reconocimiento facial).
- Registrar cortesía: tipo, vendedor con check in e insumos usados en una sola ventana.
- Floww Liverpool: citas por día, facial realizado con facialista, cabina/silla y firma en pantalla; facial sin cita con foto del ticket del paquete.
- Inventario: existencias de insumos, mercancía y merma; conteo por tipo o total; recibir mercancía; dar de baja con motivo.
- Catálogos de servicios y productos con búsqueda.
