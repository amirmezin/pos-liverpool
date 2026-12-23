// ─────────────────────────────────────────────────────────────────────────
//  Usuarios del POS Liverpool: inicio de sesión, tiendas asignadas y PIN.
//
//  Viven en ERPNext, en el documento "Usuario POS Liverpool" (con la tabla
//  hija "Usuario POS Liverpool Tienda"). Las contraseñas y los PIN se guardan
//  solo como hash (scrypt) calculado aquí; ERPNext nunca ve el texto.
//
//  Roles:
//    Admin   → todas las tiendas; da de alta usuarios y les asigna tiendas.
//    Gerente → solo sus tiendas; su PIN autoriza en las tablets de esas tiendas.
//
//  Primer administrador: mientras no exista ninguno, la página /admin deja
//  crearlo con la clave de la variable ADMIN_CLAVE_INICIAL (Railway).
//
//  Rutas (sesión en el encabezado X-POS-Sesion):
//    GET  /api/admin/estado                 ¿hay admin? ¿hay ERPNext?
//    POST /api/admin/inicial                crea el primer admin
//    POST /api/sesion                       { usuario, clave } → token
//    GET  /api/sesion                       quién soy
//    POST /api/sesion/clave                 { actual, nueva }
//    POST /api/sesion/pin                   { clave, pin }  (pin vacío = quitarlo)
//    GET  /api/admin/usuarios               (admin)
//    POST /api/admin/usuarios               (admin) alta o cambio
//    POST /api/admin/usuarios/:id/clave     (admin) contraseña temporal nueva
//    POST /api/admin/usuarios/:id/sin-pin   (admin) le quita el PIN
//    GET  /api/admin/empleados?q=           (admin) buscar empleados
// ─────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');

const DT = 'Usuario POS Liverpool';
const DT_URL = '/api/resource/' + encodeURIComponent(DT);
const SESION_HORAS = 12;

module.exports = function montarUsuarios(app, d) {
  const { erp, listaERP, cache, fechaHoraMX } = d;
  const configurado = () => d.ERP_CONFIGURADO;
  const secreto = crypto.createHash('sha256').update(String(process.env.POS_SECRETO || process.env.ERPNEXT_API_SECRET || 'pos') + '|sesion').digest();
  const enc = encodeURIComponent;

  // ── Hash de contraseñas y PIN ───────────────────────────────────────
  const scrypt = (texto, sal) => new Promise((ok, mal) => crypto.scrypt(String(texto), sal, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? mal(e) : ok(k)));
  async function hashear(texto) {
    const sal = crypto.randomBytes(16);
    return 's1$' + sal.toString('base64') + '$' + (await scrypt(texto, sal)).toString('base64');
  }
  async function coincide(texto, guardado) {
    const [v, sal, h] = String(guardado || '').split('$');
    if (v !== 's1' || !sal || !h) return false;
    const a = await scrypt(texto, Buffer.from(sal, 'base64'));
    const b = Buffer.from(h, 'base64');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const nuevoSello = () => crypto.randomBytes(9).toString('base64url');

  // ── Tokens de sesión (firmados) ─────────────────────────────────────
  function firmar(datos) {
    const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
    return cuerpo + '.' + crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url');
  }
  function leerToken(t) {
    const [cuerpo, firma] = String(t || '').split('.');
    if (!cuerpo || !firma) return null;
    const ok = crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url');
    if (ok.length !== firma.length || !crypto.timingSafeEqual(Buffer.from(ok), Buffer.from(firma))) return null;
    try { const x = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()); return x.vence > Date.now() ? x : null; } catch (e) { return null; }
  }

  // ── Lectura de usuarios (con sus tiendas) ───────────────────────────
  const CAMPOS = ['name', 'usuario', 'nombre', 'empleado', 'rol', 'activo', 'cambiar_clave', 'tiene_pin', 'ultimo_acceso', 'clave_hash', 'pin_hash', 'sello'];
  async function todos() {
    const c = cache.get('usuarios');
    if (c && c.vence > Date.now()) return c.v;
    const [filas, hijos] = await Promise.all([
      listaERP(DT, CAMPOS, [], { limit_page_length: '500', order_by: 'nombre asc' }),
      listaERP(DT, ['name', 'tiendas.tienda as tienda'], [], { limit_page_length: '5000' }),
    ]);
    const tiendas = {};
    hijos.forEach(h => { if (h.tienda) (tiendas[h.name] = tiendas[h.name] || []).push(h.tienda); });
    const v = filas.map(f => Object.assign({}, f, { tiendas: [...new Set(tiendas[f.name] || [])].sort() }));
    cache.set('usuarios', { v, vence: Date.now() + 30 * 1000 });
    return v;
  }
  const olvidar = () => cache.delete('usuarios');
  const publico = (u) => ({ id: u.name, usuario: u.usuario, nombre: u.nombre, empleado: u.empleado || null, rol: u.rol, activo: !!Number(u.activo),
    tiendas: u.rol === 'Admin' ? ['*'] : u.tiendas, cambiarClave: !!Number(u.cambiar_clave), tienePin: !!u.pin_hash, ultimoAcceso: u.ultimo_acceso || null });
  async function guardar(id, cambios) {
    await erp(`${DT_URL}/${enc(id)}`, { method: 'PUT', body: JSON.stringify(cambios) });
    olvidar();
  }

  // ── Errores y límites de intentos ───────────────────────────────────
  const errorU = (estado, msg) => Object.assign(new Error(msg), { estado, usuario: true });
  function falla(res, e) {
    if (e.usuario || e.estado === 429) return res.status(e.estado).json({ error: e.message });
    console.error('[usuarios]', e.message);
    res.status(502).json({ error: 'No se pudo leer ERPNext: ' + e.message });
  }
  const intentos = new Map();
  function revisarIntentos(clave) {
    const r = intentos.get(clave);
    if (r && r.n >= 5 && Date.now() - r.desde < 10 * 60 * 1000) throw errorU(429, 'Demasiados intentos. Espera 10 minutos.');
  }
  function anotarFallo(clave) {
    const r = intentos.get(clave);
    if (!r || Date.now() - r.desde > 10 * 60 * 1000) intentos.set(clave, { n: 1, desde: Date.now() }); else r.n++;
  }

  const normUsuario = (x) => String(x || '').trim().toLowerCase();
  const usuarioValido = (x) => /^[a-z0-9._-]{3,30}$/.test(x);
  const claveValida = (x) => typeof x === 'string' && x.length >= 8 && x.length <= 100;

  // ── Sesión actual ───────────────────────────────────────────────────
  async function sesion(req) {
    const t = leerToken(req.get('X-POS-Sesion') || req.query.sesion);
    if (!t || t.tipo) return null; // un permiso de 15 min no sirve como sesión
    const u = (await todos()).find(x => x.name === t.id);
    if (!u || !Number(u.activo) || (u.sello || '') !== t.sello) return null;
    return u;
  }
  function conSesion(soloAdmin) {
    return async (req, res, next) => {
      if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
      try {
        const u = await sesion(req);
        if (!u) return res.status(401).json({ error: 'Tu sesión terminó. Vuelve a entrar.', codigo: 'sesion' });
        if (soloAdmin && u.rol !== 'Admin') return res.status(403).json({ error: 'Solo un administrador puede hacer esto' });
        req.usuarioPOS = u; next();
      } catch (e) { falla(res, e); }
    };
  }

  // ── PIN: lo usa validarPIN del servidor ─────────────────────────────
  // Regresa { id, nombre, usuario } si el PIN es de un usuario activo con
  // acceso a la tienda (los admin sirven en todas). null si no.
  async function porPIN(pin, tienda) {
    if (!configurado() || !/^\d{4}$/.test(String(pin || ''))) return null;
    const candidatos = (await todos()).filter(u => Number(u.activo) && u.pin_hash && (u.rol === 'Admin' || !tienda || u.tiendas.includes(tienda)));
    for (const u of candidatos) if (await coincide(pin, u.pin_hash)) return { id: u.empleado || null, nombre: u.nombre, usuario: u.usuario };
    return null;
  }
  // ¿Este empleado ya tiene usuario? Entonces su PIN de Railway deja de valer.
  async function tieneUsuario(empleado) {
    if (!configurado() || !empleado) return false;
    return (await todos()).some(u => u.empleado === empleado);
  }
  // Gerentes asignados a una tienda (para la lista de personal de la tablet).
  async function gerentesDeTienda(tienda) {
    if (!configurado()) return null;
    const us = (await todos()).filter(u => Number(u.activo) && u.rol === 'Gerente' && u.empleado);
    if (!us.length) return null; // aún no hay usuarios: se usa la regla anterior
    return us.filter(u => u.tiendas.includes(tienda)).map(u => u.empleado);
  }
  // Tiendas que puede ver una sesión: null = todas.
  const tiendasDe = (u) => u.rol === 'Admin' ? null : u.tiendas;

  // ── Rutas: estado y primer admin ────────────────────────────────────
  app.get('/api/admin/estado', async (req, res) => {
    if (!configurado()) return res.json({ erpnext: false, hayAdmin: false });
    try {
      const us = await todos();
      res.json({ erpnext: true, hayAdmin: us.some(u => u.rol === 'Admin' && Number(u.activo)), claveInicial: !!process.env.ADMIN_CLAVE_INICIAL });
    } catch (e) {
      if (e.estado === 404 || e.estado === 403) return res.json({ erpnext: true, hayAdmin: false, falta: `No existe o no se puede leer "${DT}" en ERPNext` });
      falla(res, e);
    }
  });

  app.post('/api/admin/inicial', async (req, res) => {
    const b = req.body || {};
    try {
      if (!configurado()) throw errorU(400, 'ERPNext no está configurado');
      revisarIntentos('inicial:' + req.ip);
      const esperada = String(process.env.ADMIN_CLAVE_INICIAL || '');
      if (esperada.length < 8) throw errorU(400, 'Falta la variable ADMIN_CLAVE_INICIAL en Railway (mínimo 8 caracteres)');
      const dada = String(b.claveInicial || '');
      if (dada.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(dada), Buffer.from(esperada))) { anotarFallo('inicial:' + req.ip); throw errorU(401, 'La clave inicial no es correcta'); }
      olvidar();
      if ((await todos()).some(u => u.rol === 'Admin' && Number(u.activo))) throw errorU(409, 'Ya existe un administrador. Entra con tu usuario.');
      const usuario = normUsuario(b.usuario);
      if (!usuarioValido(usuario)) throw errorU(400, 'El usuario debe tener de 3 a 30 letras minúsculas, números, punto o guion');
      if (!claveValida(b.clave)) throw errorU(400, 'La contraseña debe tener al menos 8 caracteres');
      const nombre = String(b.nombre || '').trim().slice(0, 80);
      if (!nombre) throw errorU(400, 'Falta el nombre');
      await erp(DT_URL, { method: 'POST', body: JSON.stringify({ usuario, nombre, rol: 'Admin', activo: 1, cambiar_clave: 0, clave_hash: await hashear(b.clave), sello: nuevoSello(), tiendas: [] }) });
      olvidar();
      res.json({ ok: true });
    } catch (e) { falla(res, e); }
  });

  // ── Rutas: sesión ───────────────────────────────────────────────────
  app.post('/api/sesion', async (req, res) => {
    const b = req.body || {};
    const usuario = normUsuario(b.usuario);
    const llave = 'sesion:' + req.ip + ':' + usuario;
    try {
      if (!configurado()) throw errorU(400, 'ERPNext no está configurado');
      revisarIntentos(llave);
      const u = (await todos()).find(x => x.usuario === usuario);
      const ok = u && Number(u.activo) && await coincide(String(b.clave || ''), u.clave_hash);
      if (!ok) { anotarFallo(llave); throw errorU(401, 'Usuario o contraseña incorrectos'); }
      intentos.delete(llave);
      const sello = u.sello || nuevoSello();
      const cambios = { ultimo_acceso: fechaHoraMX() };
      if (!u.sello) cambios.sello = sello;
      guardar(u.name, cambios).catch(() => {});
      res.json({ ok: true, token: firmar({ id: u.name, sello, vence: Date.now() + SESION_HORAS * 3600 * 1000 }), usuario: publico(u) });
    } catch (e) { falla(res, e); }
  });

  app.get('/api/sesion', conSesion(false), (req, res) => res.json({ ok: true, usuario: publico(req.usuarioPOS) }));

  app.post('/api/sesion/clave', conSesion(false), async (req, res) => {
    const b = req.body || {}, u = req.usuarioPOS;
    try {
      if (!await coincide(String(b.actual || ''), u.clave_hash)) throw errorU(401, 'La contraseña actual no es correcta');
      if (!claveValida(b.nueva)) throw errorU(400, 'La contraseña nueva debe tener al menos 8 caracteres');
      if (b.nueva === b.actual) throw errorU(400, 'La contraseña nueva debe ser distinta');
      const sello = nuevoSello();
      await guardar(u.name, { clave_hash: await hashear(b.nueva), cambiar_clave: 0, sello });
      res.json({ ok: true, token: firmar({ id: u.name, sello, vence: Date.now() + SESION_HORAS * 3600 * 1000 }) });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/sesion/pin', conSesion(false), async (req, res) => {
    const b = req.body || {}, u = req.usuarioPOS;
    try {
      if (!await coincide(String(b.clave || ''), u.clave_hash)) throw errorU(401, 'La contraseña no es correcta');
      const pin = String(b.pin || '').trim();
      if (!pin) { await guardar(u.name, { pin_hash: '', tiene_pin: 0 }); return res.json({ ok: true, tienePin: false }); }
      if (!/^\d{4}$/.test(pin)) throw errorU(400, 'El PIN debe tener 4 números');
      if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw errorU(400, 'Ese PIN es muy fácil de adivinar');
      for (const otro of (await todos()).filter(x => x.name !== u.name && x.pin_hash)) {
        if (await coincide(pin, otro.pin_hash)) throw errorU(409, 'Ese PIN ya lo usa otra persona. Elige otro.');
      }
      await guardar(u.name, { pin_hash: await hashear(pin), tiene_pin: 1 });
      res.json({ ok: true, tienePin: true });
    } catch (e) { falla(res, e); }
  });

  // ── Autorización con contraseña en la tablet ────────────────────────
  // Para desbloquear horarios o inventario: un gerente de la tienda (o un
  // admin) escribe su usuario y contraseña. Se entrega un permiso firmado de
  // 15 minutos, solo para esa tienda.
  const MIN_PERMISO = 15;
  app.post('/api/autorizar-clave', async (req, res) => {
    const b = req.body || {};
    const usuario = normUsuario(b.usuario);
    const llave = 'clave:' + req.ip + ':' + usuario;
    try {
      if (!configurado()) throw errorU(400, 'ERPNext no está configurado');
      revisarIntentos(llave);
      const u = (await todos()).find(x => x.usuario === usuario);
      const ok = u && Number(u.activo) && await coincide(String(b.clave || ''), u.clave_hash);
      if (!ok) { anotarFallo(llave); throw errorU(401, 'Usuario o contraseña incorrectos'); }
      intentos.delete(llave);
      if (u.rol !== 'Admin' && !u.tiendas.includes(req.tienda)) throw errorU(403, 'No tienes asignada ' + req.tienda);
      res.json({ ok: true, nombre: u.nombre, token: firmar({ tipo: 'permiso', id: u.name, sello: u.sello || '', tienda: req.tienda, vence: Date.now() + MIN_PERMISO * 60 * 1000 }) });
    } catch (e) { falla(res, e); }
  });
  // Lee el permiso del encabezado X-POS-Autoriza. Regresa { id, nombre } o null.
  async function permisoClave(req) {
    const t = leerToken(req.get('X-POS-Autoriza'));
    if (!t || t.tipo !== 'permiso' || t.tienda !== req.tienda) return null;
    const u = (await todos()).find(x => x.name === t.id);
    if (!u || !Number(u.activo) || (u.sello || '') !== t.sello) return null;
    return { id: u.empleado || null, nombre: u.nombre, usuario: u.usuario };
  }

  // Reinicio de tienda (mantenimiento.js): el admin repite su contraseña y
  // recibe un permiso corto, atado a la tienda y a lo que marcó.
  async function confirmarClave(u, clave, ip) {
    const llave = 'reinicio:' + ip + ':' + u.usuario;
    revisarIntentos(llave);
    if (!await coincide(String(clave || ''), u.clave_hash)) { anotarFallo(llave); throw errorU(401, 'La contraseña no es correcta'); }
    intentos.delete(llave);
  }
  const permisoReinicio = (u, datos) => firmar(Object.assign({}, datos, { tipo: 'reinicio', id: u.name, sello: u.sello || '', vence: Date.now() + 30 * 60 * 1000 }));
  function leerPermisoReinicio(u, t) { const x = leerToken(t); return x && x.tipo === 'reinicio' && x.id === u.name && x.sello === (u.sello || '') ? x : null; }

  // ── Rutas: administración ───────────────────────────────────────────
  app.get('/api/admin/usuarios', conSesion(true), async (req, res) => {
    try { res.json({ usuarios: (await todos()).map(publico) }); } catch (e) { falla(res, e); }
  });

  const temporal = () => {
    const letras = 'abcdefghjkmnpqrstuvwxyz', nums = '23456789';
    const r = (s, n) => Array.from({ length: n }, () => s[crypto.randomInt(s.length)]).join('');
    return r(letras, 4) + '-' + r(nums, 4);
  };

  app.post('/api/admin/usuarios', conSesion(true), async (req, res) => {
    const b = req.body || {};
    try {
      const rol = b.rol === 'Admin' ? 'Admin' : 'Gerente';
      const nombre = String(b.nombre || '').trim().slice(0, 80);
      if (!nombre) throw errorU(400, 'Falta el nombre');
      const validas = new Set((await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).map(t => t.name));
      const tiendas = [...new Set((Array.isArray(b.tiendas) ? b.tiendas : []).map(String))].filter(t => validas.has(t));
      if (rol === 'Gerente' && !tiendas.length) throw errorU(400, 'Asigna al menos una tienda');
      const empleado = String(b.empleado || '').trim() || null;
      const lista = await todos();
      if (empleado && lista.some(x => x.empleado === empleado && x.name !== b.id)) throw errorU(409, 'Ese empleado ya tiene usuario');
      const datos = { nombre, rol, empleado, tiendas: tiendas.map(t => ({ tienda: t })) };

      if (b.id) { // cambio
        const u = lista.find(x => x.name === b.id);
        if (!u) throw errorU(404, 'No existe ese usuario');
        datos.activo = b.activo === false ? 0 : 1;
        const quedanAdmins = lista.filter(x => x.rol === 'Admin' && Number(x.activo) && x.name !== u.name).length;
        if (u.rol === 'Admin' && (rol !== 'Admin' || !datos.activo) && !quedanAdmins) throw errorU(400, 'Debe quedar al menos un administrador activo');
        if (u.name === req.usuarioPOS.name && (!datos.activo || rol !== 'Admin')) throw errorU(400, 'No puedes quitarte a ti mismo el acceso de administrador');
        if (!datos.activo || (u.rol === 'Admin' && rol !== 'Admin')) datos.sello = nuevoSello(); // cierra sus sesiones
        await guardar(u.name, datos);
        return res.json({ ok: true, id: u.name });
      }
      // alta
      const usuario = normUsuario(b.usuario);
      if (!usuarioValido(usuario)) throw errorU(400, 'El usuario debe tener de 3 a 30 letras minúsculas, números, punto o guion');
      if (lista.some(x => x.usuario === usuario)) throw errorU(409, 'Ese usuario ya existe');
      const clave = temporal();
      const nuevo = (await erp(DT_URL, { method: 'POST', body: JSON.stringify(Object.assign(datos, { usuario, activo: 1, cambiar_clave: 1, clave_hash: await hashear(clave), sello: nuevoSello() })) })).data;
      olvidar();
      res.json({ ok: true, id: nuevo.name, claveTemporal: clave });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/admin/usuarios/:id/clave', conSesion(true), async (req, res) => {
    try {
      const u = (await todos()).find(x => x.name === req.params.id);
      if (!u) throw errorU(404, 'No existe ese usuario');
      const clave = temporal();
      await guardar(u.name, { clave_hash: await hashear(clave), cambiar_clave: 1, sello: nuevoSello() });
      res.json({ ok: true, claveTemporal: clave });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/admin/usuarios/:id/sin-pin', conSesion(true), async (req, res) => {
    try {
      const u = (await todos()).find(x => x.name === req.params.id);
      if (!u) throw errorU(404, 'No existe ese usuario');
      await guardar(u.name, { pin_hash: '', tiene_pin: 0 });
      res.json({ ok: true });
    } catch (e) { falla(res, e); }
  });

  app.get('/api/admin/empleados', conSesion(true), async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 40);
    try {
      const extra = { limit_page_length: '20', order_by: 'employee_name asc' };
      if (q) extra.or_filters = JSON.stringify([['employee_name', 'like', `%${q}%`], ['name', 'like', `%${q}%`]]);
      const filas = await listaERP('Employee', ['name', 'employee_name', 'designation', 'branch'], [['status', '=', 'Active']], extra);
      res.json({ empleados: filas.map(f => ({ id: f.name, nombre: f.employee_name, puesto: f.designation || '', tienda: f.branch || '' })) });
    } catch (e) { falla(res, e); }
  });

  // Baja desde Altas y bajas: cierra sus sesiones, su acceso y su PIN.
  async function desactivar(id, quien) {
    const l = await todos(), u = l.find(x => x.name === id);
    if (!u) return false;
    if (u.name === quien.name) throw errorU(400, 'No puedes darte de baja a ti mismo');
    if (u.rol === 'Admin' && !l.some(x => x.rol === 'Admin' && Number(x.activo) && x.name !== u.name)) throw errorU(400, 'Debe quedar al menos un administrador activo');
    await guardar(u.name, { activo: 0, sello: nuevoSello(), pin_hash: '', tiene_pin: 0 });
    return true;
  }
  const activar = (id) => guardar(id, { activo: 1, sello: nuevoSello() });
  const lista = async () => (await todos()).map(publico);
  return { lista, desactivar, activar, conSesion, confirmarClave, permisoReinicio, leerPermisoReinicio, porPIN, permisoClave, tieneUsuario, gerentesDeTienda, sesion, tiendasDe, RUTAS: ['/admin/estado', '/admin/inicial', '/sesion', '/sesion/clave', '/sesion/pin', '/admin/usuarios', '/admin/empleados'] };
};
