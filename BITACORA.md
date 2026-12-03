# Bitácora de trabajo — POS Liverpool

Registro en español plano de lo que se ha hecho al sistema.

---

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
