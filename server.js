const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const PAQUETE = require('./package.json');
const ARRANCADO_EN = new Date().toISOString();

// Mismo criterio que el POS de Hogar y Spa: la variable ENTORNO manda; si no
// está, una rama distinta de main/master delata al servicio de pruebas; si no
// hay nada, se asume producción para que una variable olvidada no detenga
// una venta.
function detectarEntorno() {
  const explicito = String(process.env.ENTORNO || '').trim().toLowerCase();
  if (explicito) return explicito;
  const rama = String(process.env.RAILWAY_GIT_BRANCH || '').trim().toLowerCase();
  if (rama && rama !== 'master' && rama !== 'main') return 'pruebas';
  return 'produccion';
}
const ENTORNO = detectarEntorno();

// Las respuestas de datos y el HTML nunca se guardan en caché: así cada
// tablet recibe siempre la última versión desplegada.
function sinCache(req, res, next) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}
app.use('/api', sinCache);

// Hora del servidor: las pantallas muestran la hora real del negocio aunque
// el reloj de la tablet esté mal puesto.
app.get('/api/hora', (req, res) => res.json({ iso: new Date().toISOString() }));

// Qué versión está corriendo de verdad en este servicio.
app.get('/api/version', (req, res) => res.json({
  servicio: PAQUETE.name,
  version: PAQUETE.version,
  commit: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7),
  arrancadoEn: ARRANCADO_EN,
  entorno: ENTORNO,
}));

app.get('/entorno.js', sinCache, (req, res) => {
  res.type('application/javascript');
  res.send(`window.ENTORNO=${JSON.stringify(ENTORNO)};window.VERSION_APP=${JSON.stringify(PAQUETE.version)};`);
});

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, ruta) => {
    if (ruta.endsWith('.html') || ruta.endsWith('.js') || ruta.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  },
}));
app.get('*', sinCache, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`POS Liverpool v${PAQUETE.version} (${ENTORNO}) en puerto ${PORT}`));
