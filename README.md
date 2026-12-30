# POS Liverpool — Hogar y Spa

Punto de venta para tablet de la línea Liverpool. **No cobra: registra** ventas,
cortesías, faciales, check in e inventario.

## Cómo correrlo

```
npm install
npm start          # http://localhost:3000
```

En Railway se despliega igual que los otros sistemas (auto-deploy desde GitHub,
Node 22). Variables en Railway:

| Variable | Para qué |
|---|---|
| `ERPNEXT_URL`, `ERPNEXT_API_KEY`, `ERPNEXT_API_SECRET` | Conexión con ERPNext (usuario con rol *POS Liverpool API*) |
| `ADMIN_CLAVE_INICIAL` | Clave (mínimo 8) para crear el primer administrador en `/admin`. Solo sirve mientras no exista ninguno; después se puede borrar |
| `PINES_GERENTES` | **Transitorio.** PIN por empleado (`HR-EMP-00108=1234,…`) para quien aún no tiene usuario en `/admin`. Se puede borrar cuando todos los gerentes tengan usuario y PIN |
| `POS_SECRETO` | Opcional: llave para firmar las credenciales de las tablets (si no está, se deriva de `ERPNEXT_API_SECRET`; cambiarla obliga a re-autorizar todas las tablets) |
| `ENTORNO` | Opcional: `pruebas` en el servicio de pruebas |
| `ANTHROPIC_API_KEY` | Lectura del voucher con IA (la misma llave del bot). Sin ella, la venta se captura a mano |
| `ANTHROPIC_MODELO` | Opcional, por defecto `claude-sonnet-4-6` |
| `BOT_LLAVE` | Llave que usa el bot de WhatsApp para registrar ventas (mínimo 16 caracteres; en el bot va en `POS_LIVERPOOL_LLAVE`) |
| `REPORTES_LLAVE` | Clave para abrir `/reportes` desde la compu, para ver reportes y subir tickets por foto (mínimo 8 caracteres) |

## Usuarios y tiendas (`/admin`)

- **Admin**: ve todas las tiendas, da de alta gerentes y administradores, les asigna tiendas, genera contraseñas temporales y da de baja.
- Administración (`/admin`): `public/admin.html`, `dashboard.css` + `admin.css` y `public/js/pagina-admin*.js`.
- Dashboard Liverpool (`/reportes`): `public/reportes.html`, `public/css/dashboard.css` y `public/js/pagina-*.js`. Las vistas están en `VISTAS` de `pagina-reportes.js`; cada una abre con su dirección (`/reportes#tickets`).
- Facturas y citas por ticket (`/reportes`): las reglas del cruce están en `cuadre.js` (sin red) y las rutas en `conciliacion.js`. Solo el admin o la clave de reportes pueden subir, ligar o cargar historial.
- **Gerente**: entra con usuario y contraseña, pone su PIN y ve los reportes de sus tiendas. Su PIN solo autoriza en las tablets de sus tiendas, y en esas tablets aparece como gerente.
- Contraseñas y PIN se guardan como hash (scrypt); ERPNext nunca ve el texto. 5 intentos fallidos bloquean 10 minutos. Cambiar la contraseña o dar de baja cierra las sesiones abiertas.

## Estructura

```
server.js            Servidor Express: archivos, /api/hora, /api/version, /entorno.js
public/index.html    Contenedor de la app
public/css/app.css   Estilos (fondo rosa Liverpool, tamaños para tablet)
public/js/iconos.js  Íconos
public/js/datos.js   CAPA DE DATOS — único lugar que lee y guarda
public/js/app.js     Pantallas, ventanas emergentes y navegación
```

## Pantallas (fase 1, navegables)

| Ruta | Pantalla |
|---|---|
| `#/inicio` | Inicio con los 7 botones |
| `#/ventas` | Resumen del día, registrar venta, buscar, dividir, manual, cancelar (PIN), verificar |
| `#/checkin` | Horario semanal y check in (con rostro funciona sin internet; ver `sw.js` y la cola en `datos.js`) |
| `#/floww` | Citas del día, facial realizado (facialista, cabina, firma), facial sin cita |
| `#/inventario` | Existencias, contar, recibir, dar de baja |
| `#/existencias/:tipo` | insumos · mercancia · merma |
| `#/conteo/:tipo` | insumos · mercancia · merma · total |
| `#/catalogo/:tipo` | servicios · productos |
| (ventana) | Registrar cortesía, desde Inicio |

## Modo prueba

Mientras no esté conectado a Firestore, `datos.js` usa datos de ejemplo
guardados en la tablet (localStorage). PIN de gerente de prueba: **1234**.
Para empezar de cero: en la consola del navegador, `Datos.reiniciarDemo()`.

## En ERPNext

| Documento | Para qué |
|---|---|
| Usuario POS Liverpool (+ *Usuario POS Liverpool Tienda*) | Usuarios de `/admin`: gerentes y administradores, sus tiendas, y el hash de su contraseña y PIN. Se administran desde `/admin`, no a mano |
| Horario Liverpool (+ *Horario Liverpool Turno*) | Horario semanal por tienda (entrada, salida o descanso por persona y día). Lo guarda un gerente o admin con su contraseña y queda bloqueado |
| Inventario Liverpool | Bloqueo del inventario por tienda: después de confirmar un conteo, el siguiente pide contraseña de gerente o admin |
| Cita Liverpool | Agenda propia de faciales (mientras no hay Flowww): citas por tienda, estado (Agendada, Realizada, No asistió, Cancelada), facialista, cabina y firma adjunta; los faciales sin cita llevan *Llegó sin cita*. Guarda también el tipo de sesión, minutos, pago ($1 por minuto), quién autorizó y el historial de correcciones; el reporte está en `sesiones.js` |
| Dispositivo POS Liverpool | Tablets autorizadas (desmarcar *Activo* bloquea una tablet) |
| Venta Liverpool | Ventas registradas (con vendedores y artículos) |
| Cortesia Liverpool | Cortesías (vendedor e insumos usados; el campo *tipo* ya no se usa) |
| Producto Liverpool | Catálogo de Liverpool: nombre, precio, SKU, imagen y el artículo de ERPNext al que se le mueve el inventario. Solo los activos aparecen en el POS |
| Procedimiento Liverpool | Faciales y paquetes que se venden y agendan (precio, tiempo, foto, tiendas) |
| Rostro Liverpool | Plantillas faciales del check in |
| Intento Check in Liverpool | Bitácora de cada intento de check in con la cara (resultado, % y foto) |
| Grupo de artículos *Insumos Liverpool* | Qué artículos son insumos de cabina |
| Almacenes `Liverpool <tienda> - HYS` y `Merma Liverpool <tienda> - HYS` | Inventario de cada tienda y su merma |

## Pendiente

- Conectar `datos.js` a Firestore (trabajadores, ventas, cortesías, citas, inventario).
- Lectura con IA del ticket del paquete (la del voucher ya está; falta probarla con fotos reales).
- Reconocimiento facial reutilizando el de Asistencia (face-api.js).
- Horario semanal desde Asistencia.
- Después: pasar la capa de datos a ERPNext a través del backend.
