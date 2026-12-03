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

// ── Lecturas de ERPNext para el POS ──────────────────────────────────────
// Caché corta en memoria: las tablets preguntan seguido y el plan de Frappe
// Cloud cobra por tiempo de cómputo.
const cache = new Map();
async function conCache(clave, ms, fn) {
  const c = cache.get(clave);
  if (c && Date.now() - c.t < ms) return c.v;
  const v = await fn();
  cache.set(clave, { t: Date.now(), v });
  return v;
}
function listaERP(doctype, campos, filtros, extra = {}) {
  const q = new URLSearchParams({ fields: JSON.stringify(campos), filters: JSON.stringify(filtros || []), limit_page_length: '1000', ...extra });
  return erp(`/api/resource/${encodeURIComponent(doctype)}?${q}`).then(j => j.data || []);
}
function iniciales(nombre) {
  const p = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
}
function errorERP(res, e) {
  console.error('ERPNext:', e.message, e.cuerpo ? JSON.stringify(e.cuerpo).slice(0, 300) : '');
  res.status(502).json({ error: 'No se pudo leer de ERPNext', detalle: e.message });
}

// Tiendas Liverpool = sucursales (Branch) cuyo nombre empieza con "Liverpool ".
app.get('/api/tiendas', async (req, res) => {
  if (!ERP_CONFIGURADO) return res.json({ modo: 'prueba', tiendas: [] });
  try {
    const filas = await conCache('tiendas', 5 * 60 * 1000, () => listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']]));
    res.json({ modo: 'erpnext', tiendas: filas.map(f => f.name).sort((a, b) => a.localeCompare(b, 'es')) });
  } catch (e) { errorERP(res, e); }
});

// Personal de una tienda: vendedores con esa sucursal + gerentes Liverpool
// (son rotativos y pueden estar en cualquier tienda).
app.get('/api/vendedores', async (req, res) => {
  const tienda = String(req.query.tienda || '').trim();
  if (!ERP_CONFIGURADO) return res.json({ modo: 'prueba', vendedores: [] });
  if (!tienda) return res.status(400).json({ error: 'Falta la tienda' });
  try {
    const filas = await conCache('vend:' + tienda, 60 * 1000, async () => {
      const campos = ['name', 'employee_name', 'first_name', 'last_name', 'designation', 'branch'];
      const [vend, ger] = await Promise.all([
        listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Vendedor Liverpool'], ['branch', '=', tienda]]),
        listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Gerente Liverpool']]),
      ]);
      return vend.concat(ger);
    });
    const vendedores = filas.map(f => {
      const nombre = [f.first_name, f.last_name].filter(Boolean).join(' ') || f.employee_name;
      return { id: f.name, nombre, iniciales: (f.first_name && f.last_name) ? (f.first_name.trim()[0] + f.last_name.trim()[0]).toUpperCase() : iniciales(nombre), rol: f.designation === 'Gerente Liverpool' ? 'gerente' : 'vendedor' };
    }).sort((a, b) => (a.rol === b.rol ? a.nombre.localeCompare(b.nombre, 'es') : a.rol === 'vendedor' ? -1 : 1));
    res.json({ modo: 'erpnext', tienda, vendedores });
  } catch (e) { errorERP(res, e); }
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
