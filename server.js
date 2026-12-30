const express = require('express');
const path = require('path');
const app = express();
app.use(express.json({ limit: '6mb' }));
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

// Encabezados de seguridad para todas las respuestas.
// CSP: solo se ejecuta JavaScript servido por el propio POS (nada en línea ni
// de otros dominios); fuentes propias; fotos de la cámara como blob/data.
// 'wasm-unsafe-eval' lo necesita el motor de reconocimiento facial.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' data: blob:", // la librería de rostros carga su imagen de calentamiento como data:
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (ENTORNO !== 'local') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  res.setHeader('Content-Security-Policy', CSP);
  next();
});
// Comprime JS, CSS, HTML y JSON (la librería de rostros pesa varios MB).
app.use(require('compression')());

// Las respuestas de datos y el HTML nunca se guardan en caché: así cada
// tablet recibe siempre la última versión desplegada.
function sinCache(req, res, next) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}
app.use('/api', sinCache);
// Solo las tablets autorizadas (dadas de alta con PIN de gerente) pueden
// leer personal y rostros o registrar operaciones. Ver operacion.js.
let verificador = null;
let usuarios = null; // se monta más abajo (usuarios.js)
app.use('/api', (req, res, next) => (verificador ? verificador(req, res, next) : next()));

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
// Altas y bajas del POS (personal.js): quién aparece en cada tienda.
const personalPOS = require('./personal')({ erp, listaERP, cache, fechaHoraMX: (...a) => fechaHoraMX(...a) });

// Gerentes que aparecen en una tienda: los usuarios Gerente asignados a ella
// en la pantalla Admin. Mientras no haya usuarios dados de alta, todos los
// empleados con puesto "Gerente Liverpool" (regla anterior).
async function gerentesERP(tienda, campos) { return personalPOS.sinBajas(await gerentesAsignados(tienda, campos)); }
async function gerentesAsignados(tienda, campos) {
  const ids = usuarios ? await usuarios.gerentesDeTienda(tienda) : null;
  if (!ids) return listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Gerente Liverpool']]);
  if (!ids.length) return [];
  return listaERP('Employee', campos, [['status', '=', 'Active'], ['name', 'in', ids]]);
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
        personalPOS.vendedores(tienda, campos),
        gerentesERP(tienda, campos),
      ]);
      return personalPOS.unir(vend, ger);
    });
    const deFacial = await personalPOS.facialistas();
    const vendedores = filas.map(f => {
      const nombre = [f.first_name, f.last_name].filter(Boolean).join(' ') || f.employee_name;
      const corto = (f.first_name && f.last_name) ? f.first_name.trim().split(/\s+/)[0] + ' ' + f.last_name.trim().split(/\s+/)[0] : nombre;
      return { id: f.name, nombre, corto, iniciales: (f.first_name && f.last_name) ? (f.first_name.trim()[0] + f.last_name.trim()[0]).toUpperCase() : iniciales(nombre), rol: f.designation === 'Gerente Liverpool' ? 'gerente' : 'vendedor', facialista: deFacial.has(f.name) };
    }).sort((a, b) => (a.rol === b.rol ? a.nombre.localeCompare(b.nombre, 'es') : a.rol === 'vendedor' ? -1 : 1));
    res.json({ modo: 'erpnext', tienda, vendedores });
  } catch (e) { errorERP(res, e); }
});

// ── Autorización de gerente ──────────────────────────────────────────────
// El PIN de cada gerente o admin se define en /admin (usuarios.js) y solo
// sirve en las tiendas que tiene asignadas. Mientras se migra, sigue valiendo
// la variable PINES_GERENTES de Railway (HR-EMP-00108=1234,…), sin límite de
// tienda, pero solo para empleados que todavía no tienen usuario en /admin.
// Cuando todos tengan usuario y PIN, se puede borrar la variable.
// Sin ERPNext, el PIN de prueba es 1234.
function leerPines() {
  const mapa = {};
  String(process.env.PINES_GERENTES || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean).forEach(par => {
    const [id, pin] = par.split('=').map(x => (x || '').trim());
    if (id && /^\d{4,6}$/.test(pin)) mapa[pin] = id;
  });
  return mapa;
}
const intentosPIN = new Map(); // ip -> { n, desde }
function pinBloqueado(ip) {
  const r = intentosPIN.get(ip);
  return r && r.n >= 5 && Date.now() - r.desde < 5 * 60 * 1000;
}
function anotarFalloPIN(ip) {
  const r = intentosPIN.get(ip);
  if (!r || Date.now() - r.desde > 5 * 60 * 1000) intentosPIN.set(ip, { n: 1, desde: Date.now() });
  else r.n++;
}
async function validarPIN(pin, ip, tienda) {
  if (pinBloqueado(ip)) { const e = new Error('Demasiados intentos. Espera 5 minutos.'); e.estado = 429; throw e; }
  pin = String(pin || '').trim();
  if (!ERP_CONFIGURADO) { if (pin === '1234') return { id: 'demo', nombre: 'Gerente de prueba' }; anotarFalloPIN(ip); return null; }
  const deUsuario = usuarios ? await usuarios.porPIN(pin, tienda) : null;
  if (deUsuario) { intentosPIN.delete(ip); return deUsuario; }
  const id = leerPines()[pin];
  if (!id || (usuarios && await usuarios.tieneUsuario(id))) { anotarFalloPIN(ip); return null; }
  intentosPIN.delete(ip);
  try {
    const e = (await erp(`/api/resource/Employee/${encodeURIComponent(id)}`)).data;
    return { id, nombre: [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name };
  } catch (err) { return { id, nombre: id }; }
}
app.post('/api/autorizar', async (req, res) => {
  try {
    const g = await validarPIN(req.body && req.body.pin, req.ip, req.tienda || (req.body && req.body.tienda));
    if (!g) return res.status(401).json({ ok: false, error: 'PIN incorrecto' });
    res.json({ ok: true, gerente: g });
  } catch (e) { res.status(e.estado || 500).json({ ok: false, error: e.message }); }
});

// ── Rostros (documento "Rostro Liverpool" en ERPNext) ────────────────────
async function personalDeTienda(tienda) {
  const campos = ['name', 'first_name', 'last_name', 'employee_name', 'designation'];
  const [vend, ger] = await Promise.all([
    personalPOS.vendedores(tienda, campos),
    gerentesERP(tienda, campos),
  ]);
  return personalPOS.unir(vend, ger);
}
// Solo valen las plantillas del motor actual: las de otro motor no se pueden
// comparar y la persona se registra de nuevo. Debe coincidir con rostro.js.
const MODELO_ROSTRO = 'dlib-128';
app.get('/api/rostros', async (req, res) => {
  const tienda = String(req.query.tienda || '').trim();
  if (!ERP_CONFIGURADO) return res.json({ modo: 'prueba', rostros: [] });
  if (!tienda) return res.status(400).json({ error: 'Falta la tienda' });
  try {
    const filas = await conCache('rostros:' + tienda, 30 * 1000, async () => {
      const ids = (await personalDeTienda(tienda)).map(p => p.name);
      if (!ids.length) return [];
      return listaERP('Rostro Liverpool', ['empleado', 'plantilla'], [['activo', '=', 1], ['modelo', '=', MODELO_ROSTRO], ['empleado', 'in', ids]]);
    });
    res.json({ modo: 'erpnext', rostros: filas.map(f => { let p = []; try { p = JSON.parse(f.plantilla || '[]'); } catch (e) {} return { empleado: f.empleado, plantilla: p }; }).filter(x => x.plantilla.length) });
  } catch (e) { errorERP(res, e); }
});
// Bitácora de intentos de check in con la cara (reconocidos, repetidos y
// no reconocidos), con la foto adjunta, para revisar quién intentó qué.
const RESULTADOS_INTENTO = { reconocido: 'Reconocido', repetido: 'Ya tenía check in', dudoso: 'No estoy seguro', desconocido: 'No reconocido', sin_vida: 'Sin prueba de vida', sin_cara: 'Sin cara' };
app.post('/api/checkin/intento', async (req, res) => {
  const b = req.body || {};
  if (!ERP_CONFIGURADO) return res.json({ ok: true });
  try {
    const resultado = RESULTADOS_INTENTO[b.resultado];
    if (!resultado) return res.status(400).json({ error: 'Resultado inválido' });
    const sim = Number(b.similitud);
    const doc = (await erp('/api/resource/Intento%20Check%20in%20Liverpool', { method: 'POST', body: JSON.stringify({
      fecha_hora: fechaHoraMX(), tienda: req.tienda || null, resultado, empleado: b.empleado || null,
      similitud: Number.isFinite(sim) ? sim : null, dispositivo: req.dispositivo || null,
    }) })).data;
    if (b.foto) await subirFoto(b.foto, 'Intento Check in Liverpool', doc.name, `intento-${doc.name}-${b.camara === 'environment' ? 'trasera' : 'frontal'}.jpg`).catch(() => false);
    res.json({ ok: true });
  } catch (e) { errorERP(res, e); }
});

// ── Rostros desde /admin: quién ya registró su cara y borrarla ──────────
// Admin ve todas las tiendas; gerente, solo las suyas. Borrar elimina la
// plantilla (dato biométrico) y la persona vuelve a registrarse en la tablet.
async function sesionConTienda(req, res, tienda) {
  const u = usuarios ? await usuarios.sesion(req).catch(() => null) : null;
  if (!u) { res.status(401).json({ error: 'Tu sesión terminó. Vuelve a entrar.', codigo: 'sesion' }); return null; }
  if (u.rol !== 'Admin' && !u.tiendas.includes(tienda)) { res.status(403).json({ error: 'No tienes asignada ' + tienda }); return null; }
  return u;
}
app.get('/api/admin/rostros', async (req, res) => {
  const tienda = String(req.query.tienda || '').trim();
  if (!ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
  if (!tienda) return res.status(400).json({ error: 'Falta la tienda' });
  try {
    if (!await sesionConTienda(req, res, tienda)) return;
    const personal = await personalDeTienda(tienda);
    const ids = personal.map(p => p.name);
    const rostros = ids.length ? await listaERP('Rostro Liverpool', ['empleado', 'activo', 'modelo', 'muestras', 'fecha_registro'], [['empleado', 'in', ids]]) : [];
    const ultimos = ids.length ? await listaERP('Employee Checkin', ['employee', 'time', 'custom_metodo'], [['employee', 'in', ids], ['log_type', '=', 'IN']], { order_by: 'time desc', limit_page_length: '500' }) : [];
    const de = {}; rostros.forEach(r => { de[r.empleado] = r; });
    const ult = {}; ultimos.forEach(c => { if (!ult[c.employee]) ult[c.employee] = c; });
    res.json({ tienda, personas: personal.map(p => {
      const r = de[p.name];
      const c = ult[p.name];
      return { id: p.name, nombre: p.employee_name || [p.first_name, p.last_name].filter(Boolean).join(' '), puesto: p.designation || '',
        rostro: r && Number(r.activo) && r.modelo === MODELO_ROSTRO ? { fecha: r.fecha_registro || '', muestras: r.muestras || 0 } : null,
        ultimoCheckin: c ? { fecha: String(c.time).slice(0, 16), metodo: c.custom_metodo || '' } : null };
    }) });
  } catch (e) { errorERP(res, e); }
});
app.post('/api/admin/rostros/borrar', async (req, res) => {
  const b = req.body || {};
  const tienda = String(b.tienda || '').trim();
  if (!ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
  try {
    if (!await sesionConTienda(req, res, tienda)) return;
    if (!(await personalDeTienda(tienda)).some(p => p.name === b.empleado)) return res.status(400).json({ error: 'Esa persona no es de ' + tienda });
    try {
      await erp(`/api/resource/Rostro%20Liverpool/${encodeURIComponent(b.empleado)}`, { method: 'PUT', body: JSON.stringify({ activo: 0, plantilla: '[]', muestras: 0 }) });
    } catch (e) { if (e.estado !== 404) throw e; }
    [...cache.keys()].filter(k => k.startsWith('rostros:')).forEach(k => cache.delete(k));
    res.json({ ok: true });
  } catch (e) { errorERP(res, e); }
});

app.post('/api/rostros', async (req, res) => {
  const b = req.body || {};
  if (!ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
  try {
    const g = await validarPIN(b.pin, req.ip, req.tienda || b.tienda);
    if (!g) return res.status(401).json({ error: 'PIN incorrecto' });
    if (!b.empleado || !Array.isArray(b.plantilla) || b.plantilla.length < 3) return res.status(400).json({ error: 'Faltan muestras del rostro' });
    if (b.modelo !== MODELO_ROSTRO || !b.plantilla.every(m => Array.isArray(m) && m.length === 128 && m.every(Number.isFinite))) return res.status(400).json({ error: 'La app de la tablet está desactualizada: ciérrala, vuelve a abrirla y registra el rostro otra vez' });
    if (!b.firma) return res.status(400).json({ error: 'Falta la firma del consentimiento' });
    const doc = {
      empleado: b.empleado, activo: 1, autorizado_por: g.id === 'demo' ? null : g.id,
      fecha_registro: fechaHoraMX(), tienda: b.tienda || null,
      modelo: String(b.modelo || ''), muestras: b.plantilla.length, plantilla: JSON.stringify(b.plantilla),
      aviso_version: String(b.avisoVersion || ''), firma_consentimiento: String(b.firma).slice(0, 400000),
    };
    let existe = true;
    try { await erp(`/api/resource/Rostro%20Liverpool/${encodeURIComponent(b.empleado)}`); } catch (e) { if (e.estado === 404) existe = false; else throw e; }
    if (existe) await erp(`/api/resource/Rostro%20Liverpool/${encodeURIComponent(b.empleado)}`, { method: 'PUT', body: JSON.stringify(doc) });
    else await erp('/api/resource/Rostro%20Liverpool', { method: 'POST', body: JSON.stringify(doc) });
    [...cache.keys()].filter(k => k.startsWith('rostros:')).forEach(k => cache.delete(k));
    res.json({ ok: true, autorizadoPor: g });
  } catch (e) { e.estado === 429 ? res.status(429).json({ error: e.message }) : errorERP(res, e); }
});

// ── Check in (Employee Checkin en ERPNext) ───────────────────────────────
function fechaHoraMX(d) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d || new Date());
  const v = Object.fromEntries(p.map(x => [x.type, x.value]));
  return `${v.year}-${v.month}-${v.day} ${v.hour === '24' ? '00' : v.hour}:${v.minute}:${v.second}`;
}
async function subirFoto(dataUrl, doctype, docname, nombre) {
  const m = /^data:(image\/\w+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(m[2], 'base64')], { type: m[1] }), nombre);
  fd.append('is_private', '1'); fd.append('doctype', doctype); fd.append('docname', docname);
  const r = await fetch(ERP.url + '/api/method/upload_file', { method: 'POST', headers: { Authorization: `token ${ERP.llave}:${ERP.secreto}` }, body: fd, signal: AbortSignal.timeout(20000) });
  return r.ok;
}
app.get('/api/checkins', async (req, res) => {
  const tienda = String(req.query.tienda || '').trim();
  if (!ERP_CONFIGURADO) return res.json({ modo: 'prueba', checkins: [] });
  try {
    const ids = (await conCache('vendids:' + tienda, 60 * 1000, () => personalDeTienda(tienda))).map(p => p.name);
    const hoy = fechaHoraMX().slice(0, 10);
    if (!ids.length) return res.json({ fecha: hoy, checkins: [], dias: {} });
    // ?semana=lunes: entradas y salidas de los siete días, por fecha.
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.semana || ''))) {
      const fin = new Date(req.query.semana + 'T12:00:00Z'); if (isNaN(fin)) return res.status(400).json({ error: 'Fecha inválida' });
      fin.setUTCDate(fin.getUTCDate() + 7);
      const fs = await listaERP('Employee Checkin', ['employee', 'time', 'log_type'], [['employee', 'in', ids], ['time', '>=', req.query.semana + ' 00:00:00'], ['time', '<', fin.toISOString().slice(0, 10) + ' 00:00:00'], ['log_type', 'in', ['IN', 'OUT']]], { order_by: 'time asc', limit_page_length: '2000' });
      const dias = {};
      fs.forEach(f => {
        const dia = String(f.time).slice(0, 10), h = String(f.time).slice(11, 16), l = dias[dia] || (dias[dia] = []), ya = l.find(x => x.vendedorId === f.employee);
        if (f.log_type === 'OUT') { if (ya) ya.salida = h; } else if (!ya) l.push({ vendedorId: f.employee, hora: h, salida: null });
      });
      return res.json({ modo: 'erpnext', fecha: hoy, dias });
    }
    const filas = await listaERP('Employee Checkin', ['employee', 'time', 'log_type', 'custom_metodo'], [['employee', 'in', ids], ['time', '>=', hoy + ' 00:00:00'], ['log_type', 'in', ['IN', 'OUT']]], { order_by: 'time asc' });
    const de = new Map();
    filas.forEach(f => {
      const h = String(f.time).slice(11, 16);
      if (f.log_type === 'OUT') { if (de.has(f.employee)) de.get(f.employee).salida = h; }
      else if (!de.has(f.employee)) de.set(f.employee, { vendedorId: f.employee, hora: h, metodo: f.custom_metodo || '', salida: null });
    });
    res.json({ modo: 'erpnext', fecha: hoy, checkins: [...de.values()] });
  } catch (e) { errorERP(res, e); }
});
// Salidas que faltan de los últimos 7 días (sin contar hoy). El gerente pone
// la hora con su PIN; el sistema nunca inventa una.
const { INICIO_SALIDAS } = require('./movimientos');
async function salidasFaltantes(tienda) {
  const hoy = fechaHoraMX().slice(0, 10);
  const d7 = new Date(hoy + 'T12:00:00Z'); d7.setUTCDate(d7.getUTCDate() - 7);
  const desde = [d7.toISOString().slice(0, 10), INICIO_SALIDAS].sort()[1];
  if (desde >= hoy) return [];
  const filas = await listaERP('Employee Checkin', ['employee', 'employee_name', 'time', 'log_type'], [['custom_tienda', '=', tienda], ['time', '>=', desde + ' 00:00:00'], ['time', '<', hoy + ' 00:00:00']], { order_by: 'time asc' });
  const dias = new Map();
  filas.forEach(f => {
    const fecha = String(f.time).slice(0, 10), k = fecha + f.employee;
    if (!dias.has(k)) dias.set(k, { empleado: f.employee, nombre: f.employee_name || f.employee, fecha, entrada: null, salida: false });
    const x = dias.get(k);
    if (f.log_type === 'OUT') x.salida = true; else if (!x.entrada) x.entrada = String(f.time).slice(11, 16);
  });
  return [...dias.values()].filter(x => x.entrada && !x.salida).map(({ salida, ...x }) => x);
}
app.get('/api/checkin/faltantes', async (req, res) => {
  if (!ERP_CONFIGURADO) return res.json({ faltantes: [] });
  try { res.json({ faltantes: await salidasFaltantes(req.tienda) }); } catch (e) { errorERP(res, e); }
});
app.post('/api/checkin/faltantes', async (req, res) => {
  const b = req.body || {};
  if (!ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
  try {
    const g = await validarPIN(b.pin, req.ip, req.tienda);
    if (!g) return res.status(401).json({ error: 'PIN incorrecto' });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.hora || ''))) return res.status(400).json({ error: 'Escribe la hora de salida' });
    const x = (await salidasFaltantes(req.tienda)).find(y => y.empleado === b.empleado && y.fecha === b.fecha);
    if (!x) return res.status(400).json({ error: 'Esa salida ya está registrada' });
    if (b.hora <= x.entrada) return res.status(400).json({ error: 'La salida debe ser después de la entrada (' + x.entrada + ')' });
    await erp('/api/resource/Employee%20Checkin', { method: 'POST', body: JSON.stringify({ employee: x.empleado, time: `${x.fecha} ${b.hora}:00`, log_type: 'OUT', device_id: ('POS ' + req.tienda).slice(0, 140), custom_metodo: 'Manual autorizado', custom_autorizado_por: g.id !== 'demo' ? g.id : null, custom_tienda: req.tienda }) });
    res.json({ ok: true, autorizadoPor: g });
  } catch (e) { e.estado === 429 ? res.status(429).json({ error: e.message }) : errorERP(res, e); }
});
// Check in hecho sin internet: la tablet manda la hora de su reloj, cuánto
// difería del servidor la última vez que habló con él, y su reloj de ahora.
// Si la diferencia cambió, alguien movió la hora: se guarda, pero marcado.
function momentoSinConexion(b) {
  const num = (x) => (x == null || x === '' ? NaN : Number(x)), ahora = Date.now();
  const m = num(b.momento), desfaseHoy = ahora - num(b.relojAlSubir);
  if (!Number.isFinite(m) || !Number.isFinite(desfaseHoy)) return null;
  const desfase = Number.isFinite(num(b.desfase)) ? num(b.desfase) : desfaseHoy;
  let t = m + desfase, revisar = !!b.relojMovido || Math.abs(desfaseHoy - desfase) > 5 * 60000;
  if (t > ahora) { if (t - ahora > 2 * 60000) revisar = true; t = ahora; }
  return ahora - t > 31 * 864e5 ? null : { hora: fechaHoraMX(new Date(t)), revisar };
}
app.post('/api/checkin', async (req, res) => {
  const b = req.body || {};
  if (!ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
  try {
    if (!b.empleado || !b.tienda) return res.status(400).json({ error: 'Faltan datos del check in' });
    if (await personalPOS.deBaja(b.empleado)) return res.status(403).json({ error: 'Esta persona está dada de baja. Pide al administrador que la reactive.' });
    let gerente = null;
    if (b.metodo !== 'facial') {
      gerente = await validarPIN(b.pin, req.ip, req.tienda || b.tienda);
      if (!gerente) return res.status(401).json({ error: 'PIN incorrecto' });
    } else if (!(Number(b.similitud) > 0)) return res.status(400).json({ error: 'Falta la similitud facial' });
    let fuera = null;
    if (b.sinConexion) {
      if (b.metodo !== 'facial') return res.status(400).json({ error: 'Sin conexión solo se registra con el rostro' });
      if (!(fuera = momentoSinConexion(b))) return res.status(400).json({ error: 'La hora guardada en la tablet no es válida' });
    }
    const cuando = fuera ? fuera.hora : fechaHoraMX(), hoy = cuando.slice(0, 10);
    const deHoy = await listaERP('Employee Checkin', ['name', 'time', 'log_type'], [['employee', '=', b.empleado], ['time', '>=', hoy + ' 00:00:00'], ['time', '<=', hoy + ' 23:59:59'], ['log_type', 'in', ['IN', 'OUT']]], { order_by: 'time asc' });
    const horaDe = (t) => { const x = deHoy.find(f => f.log_type === t); return x ? String(x.time).slice(11, 16) : null; };
    const entrada = horaDe('IN'), salida = horaDe('OUT'), esSalida = b.tipo === 'salida';
    if (esSalida && !entrada) return res.status(400).json({ error: 'Todavía no tienes entrada de hoy: primero registra tu llegada' });
    // Lo guardado sin conexión puede ser anterior a lo que ya está: la llegada
    // real es la primera. (5 min: el mismo registro que sí alcanzó a subir.)
    const antes = (h) => fuera && h && (Number(h.slice(0, 2)) * 60 + Number(h.slice(3))) - (Number(cuando.slice(11, 13)) * 60 + Number(cuando.slice(14, 16))) > 5;
    if (esSalida && entrada > cuando.slice(11, 16)) return res.status(400).json({ error: `La salida (${cuando.slice(11, 16)}) es anterior a la entrada (${entrada})` });
    if (esSalida ? salida : entrada && !antes(entrada)) return res.json({ ok: true, repetido: true, tipo: esSalida ? 'salida' : 'entrada', hora: esSalida ? salida : entrada });
    const doc = {
      employee: b.empleado, time: cuando, log_type: esSalida ? 'OUT' : 'IN', device_id: ('POS ' + b.tienda).slice(0, 140),
      custom_metodo: b.metodo === 'facial' ? 'Reconocimiento facial' : 'Manual autorizado',
      custom_similitud: b.metodo === 'facial' ? Number(b.similitud) : null,
      custom_autorizado_por: gerente && gerente.id !== 'demo' ? gerente.id : null,
      custom_tienda: b.tienda,
    };
    if (fuera) Object.assign(doc, { custom_sin_conexion: 1, custom_subido_en: fechaHoraMX(), custom_revisar_reloj: fuera.revisar ? 1 : 0 });
    const creado = (await erp('/api/resource/Employee%20Checkin', { method: 'POST', body: JSON.stringify(doc) })).data;
    let foto = false;
    if (b.foto) { try { foto = await subirFoto(b.foto, 'Employee Checkin', creado.name, `checkin-${creado.name}.jpg`); } catch (e) { console.error('Foto de check in:', e.message); } }
    res.json({ ok: true, hora: doc.time.slice(11, 16), id: creado.name, foto, autorizadoPor: gerente });
  } catch (e) { e.estado === 429 ? res.status(429).json({ error: e.message }) : errorERP(res, e); }
});

// Usuarios (gerentes y admin), sus tiendas y su PIN.
usuarios = require('./usuarios')(app, { erp, listaERP, cache, fechaHoraMX, ERP_CONFIGURADO });
personalPOS.montar(app, usuarios);

const procedimientos = require('./procedimientos')(app, { erp, listaERP, cache, usuarios, ERP_URL: ERP.url, ERP_AUTH: `token ${ERP.llave}:${ERP.secreto}` });

// Ventas, cortesías, inventario y tablets autorizadas.
const operacion = require('./operacion')(app, { erp, listaERP, conCache, cache, fechaHoraMX, validarPIN, subirFoto, errorERP, ERP_CONFIGURADO, usuarios, personalDeTienda, procedimientos, ERP_URL: ERP.url, ERP_AUTH: `token ${ERP.llave}:${ERP.secreto}` });
// Inventario por Excel, desde Reportes.
require('./inventario-excel')(app, { listaERP, usuarios, operacion, fechaHoraMX });
// Agenda propia de faciales (mientras no hay Flowww).
// Horarios semanales del personal (los define un gerente o admin con contraseña).
require('./horarios')(app, { erp, listaERP, fechaHoraMX, personalDeTienda, ERP_CONFIGURADO, usuarios });
let conciliacion = null;
require('./citas')(app, { erp, listaERP, procedimientos, personalDeTienda, validarPIN, ticketDe: (...a) => conciliacion.ticketDe(...a), fechaHoraMX, subirFoto, ERP_CONFIGURADO });
const voucher = require('./voucher')(app, { personalPOS, procedimientos, erp, listaERP, conCache, fechaHoraMX, subirFoto, errorERP, ERP_CONFIGURADO });
const reportes = require('./reportes')(app, { erp, listaERP, conCache, fechaHoraMX, validarPIN, ERP_CONFIGURADO, usuarios });
const { tiendasPermitidas, ruta: rutaReporte, nombresEmpleados } = require('./movimientos')(app, { listaERP, conCache, fechaHoraMX, reportes, ERP_CONFIGURADO });
require('./existencias')({ listaERP, reportes, ruta: rutaReporte });
require('./sesiones')(app, { listaERP, reportes, tiendasPermitidas, ruta: rutaReporte, nombresEmpleados, ERP_CONFIGURADO, ERP_URL: ERP.url, ERP_AUTH: `token ${ERP.llave}:${ERP.secreto}` });
conciliacion = require('./conciliacion')(app, { erp, listaERP, cache, fechaHoraMX, reportes, voucher, tiendasPermitidas, ERP_CONFIGURADO });
require('./mantenimiento')(app, { erp, listaERP, cache, fechaHoraMX, personalDeTienda, usuarios, ERP_CONFIGURADO });
const carga = require('./carga')(app, { personalPOS, erp, listaERP, conCache, fechaHoraMX, subirFoto, llaveCompu: reportes.llaveCompu, leerConIA: voucher.leerConIA, aVenta: voucher.aVenta });
require('./revision')(app, { erp, listaERP, fechaHoraMX, reportes, subirFoto, carga, personalPOS, ERP_CONFIGURADO, ERP_URL: ERP.url, ERP_AUTH: `token ${ERP.llave}:${ERP.secreto}` });
verificador = operacion.verificarDispositivo;

app.get('/api/config', (req, res) => res.json({ erpnext: ERP_CONFIGURADO, entorno: ENTORNO }));

app.get('/entorno.js', sinCache, (req, res) => {
  res.type('application/javascript');
  res.send(`window.ENTORNO=${JSON.stringify(ENTORNO)};window.VERSION_APP=${JSON.stringify(PAQUETE.version)};`);
});

// Service worker: abre el POS sin internet (ver sw.js).
const versionDe = (p) => { try { return JSON.parse(require('fs').readFileSync(path.join(__dirname, 'node_modules', p, 'package.json'), 'utf8')).version; } catch (e) { return '0'; } };
const SW = require('fs').readFileSync(path.join(__dirname, 'sw.js'), 'utf8').replaceAll('__VERSION__', PAQUETE.version).replaceAll('__MOTOR__', versionDe('@vladmandic/face-api') + '-' + versionDe('@tensorflow/tfjs-backend-wasm'));
app.get('/sw.js', sinCache, (req, res) => res.type('application/javascript').send(SW));

// Librería de reconocimiento facial servida desde este mismo servidor (sin
// depender de un CDN externo en la tienda).
const DIR_ROSTRO = path.join(__dirname, 'node_modules', '@vladmandic', 'face-api');
app.use('/vendor/rostro/dist', express.static(path.join(DIR_ROSTRO, 'dist'), { maxAge: '7d' }));
app.use('/vendor/rostro/model', express.static(path.join(DIR_ROSTRO, 'model'), { maxAge: '30d' }));
app.use('/vendor/rostro/wasm', express.static(path.join(__dirname, 'node_modules', '@tensorflow', 'tfjs-backend-wasm', 'dist'), { maxAge: '30d' }));

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, ruta) => {
    // Siempre se revalida (ETag): la tablet recibe la última versión, pero si
    // no cambió el servidor responde 304 sin volver a mandar el archivo.
    if (ruta.endsWith('.html') || ruta.endsWith('.js') || ruta.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (ruta.endsWith('.woff2')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));
// Sistema interno: que ningún buscador lo indexe.
app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
app.get('/reportes', sinCache, (req, res) => res.sendFile(path.join(__dirname, 'public', 'reportes.html')));
app.get('/admin', sinCache, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*', sinCache, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`POS Liverpool v${PAQUETE.version} (${ENTORNO}) en puerto ${PORT}`));
