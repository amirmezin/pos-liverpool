# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado: SemVer.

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
