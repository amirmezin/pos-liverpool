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

// ── ERPNext ───────────────────────────────────────────────────────────────
// La tablet nunca ve las llaves: todo lo que va a ERPNext pasa por aquí.
// Si faltan las variables, el POS sigue en modo prueba.
const ERP = {
  url: String(process.env.ERPNEXT_URL || '').trim().replace(/\/+$/, ''),
  llave: String(process.env.ERPNEXT_API_KEY || '').trim(),
  secreto: String(process.env.ERPNEXT_API_SECRET || '').trim(),
};
const ERP_CONFIGURADO = !!(ERP.url && ERP.llave && ERP.secreto);
async function erp(ruta, opciones = {}) {
  if (!ERP_CONFIGURADO) throw new Error('ERPNext no está configurado');
  const r = await fetch(ERP.url + ruta, {
    ...opciones,
    headers: { Authorization: `token ${ERP.llave}:${ERP.secreto}`, Accept: 'application/json', 'Content-Type': 'application/json', ...(opciones.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });
  const texto = await r.text();
  let cuerpo; try { cuerpo = JSON.parse(texto); } catch (e) { cuerpo = { texto: texto.slice(0, 300) }; }
  if (!r.ok) { const err = new Error(`ERPNext respondió ${r.status}`); err.estado = r.status; err.cuerpo = cuerpo; throw err; }
  return cuerpo;
}

// Se abre en el navegador para comprobar que las variables quedaron bien.
// Nunca muestra la llave ni el secreto.
app.get('/api/erpnext/estado', async (req, res) => {
  const base = { configurado: ERP_CONFIGURADO, url: ERP.url || null, faltan: ['ERPNEXT_URL', 'ERPNEXT_API_KEY', 'ERPNEXT_API_SECRET'].filter(k => !String(process.env[k] || '').trim()) };
  if (!ERP_CONFIGURADO) return res.json({ ...base, conectado: false, mensaje: 'Faltan variables de entorno en Railway' });
  try {
    const yo = await erp('/api/method/frappe.auth.get_logged_user');
    res.json({ ...base, conectado: true, usuario: yo.message, mensaje: 'Conexión correcta con ERPNext' });
  } catch (e) {
    const pista = e.estado === 401 || e.estado === 403 ? 'La llave o el secreto no son válidos, o el usuario no tiene permiso' : e.estado ? 'ERPNext respondió con error' : 'No se pudo llegar a ERPNext: revisa ERPNEXT_URL';
    res.json({ ...base, conectado: false, error: e.message, mensaje: pista });
  }
});

app.get('/api/config', (req, res) => res.json({ erpnext: ERP_CONFIGURADO, entorno: ENTORNO }));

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
