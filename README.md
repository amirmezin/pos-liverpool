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
| `PINES_GERENTES` | PIN de cada gerente: `HR-EMP-00108=1234,HR-EMP-00153=5678` |
| `POS_SECRETO` | Opcional: llave para firmar las credenciales de las tablets (si no está, se deriva de `ERPNEXT_API_SECRET`; cambiarla obliga a re-autorizar todas las tablets) |
| `ENTORNO` | Opcional: `pruebas` en el servicio de pruebas |
| `ANTHROPIC_API_KEY` | Lectura del voucher con IA (la misma llave del bot). Sin ella, la venta se captura a mano |
| `ANTHROPIC_MODELO` | Opcional, por defecto `claude-sonnet-4-6` |
| `BOT_LLAVE` | Llave que usa el bot de WhatsApp para registrar ventas (mínimo 16 caracteres; en el bot va en `POS_LIVERPOOL_LLAVE`) |
| `REPORTES_LLAVE` | Clave para abrir `/reportes` desde la compu, para ver reportes y subir tickets por foto (mínimo 8 caracteres) |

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
| `#/checkin` | Horario semanal y check in |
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
| Dispositivo POS Liverpool | Tablets autorizadas (desmarcar *Activo* bloquea una tablet) |
| Venta Liverpool | Ventas registradas (con vendedores y artículos) |
| Cortesia Liverpool | Cortesías (vendedor e insumos usados; el campo *tipo* ya no se usa) |
| Rostro Liverpool | Plantillas faciales del check in |
| Grupo de artículos *Insumos Liverpool* | Qué artículos son insumos de cabina |
| Almacenes `Liverpool <tienda> - HYS` y `Merma Liverpool <tienda> - HYS` | Inventario de cada tienda y su merma |

## Pendiente

- Conectar `datos.js` a Firestore (trabajadores, ventas, cortesías, citas, inventario).
- Lectura con IA del ticket del paquete (la del voucher ya está; falta probarla con fotos reales).
- Reconocimiento facial reutilizando el de Asistencia (face-api.js).
- Horario semanal desde Asistencia.
- Después: pasar la capa de datos a ERPNext a través del backend.
