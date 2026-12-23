// ─────────────────────────────────────────────────────────────────────────
// CAPA DE DATOS
//
// Todas las pantallas piden y guardan datos SOLO a través de este objeto
// `Datos`. Hoy usa datos de prueba guardados en la propia tablet
// (localStorage) para que todo el POS se pueda navegar y probar.
//
// Para conectar Firestore (y después ERPNext) se reemplaza el cuerpo de cada
// función por la llamada real, sin tocar las pantallas. Cada función ya
// devuelve una promesa, igual que lo hará la versión conectada.
// ─────────────────────────────────────────────────────────────────────────
(function () {
  const CLAVE = 'posLiverpool.demo.v1';
  const PIN_GERENTE_DEMO = '1234';

  // Hora del negocio: la del servidor, no la del reloj de la tablet.
  let desfaseMs = 0;
  fetch('/api/hora').then(r => r.json()).then(j => { desfaseMs = new Date(j.iso).getTime() - Date.now(); }).catch(() => {});
  function ahora() { return new Date(Date.now() + desfaseMs); }
  function fechaISO(d) {
    const x = d || ahora();
    return x.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  }
  function horaTexto(d) {
    return (d || ahora()).toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false });
  }
  function nuevoId(pref) { return pref + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function espera(v) { return new Promise(r => setTimeout(() => r(v), 120)); }

  const VENDEDORES = [
    { id: 'v1', nombre: 'Vendedor 1', iniciales: 'V1' },
    { id: 'v2', nombre: 'Vendedor 2', iniciales: 'V2' },
    { id: 'v3', nombre: 'Vendedor 3', iniciales: 'V3' },
    { id: 'v4', nombre: 'Vendedor 4', iniciales: 'V4' }
  ];
  // Día de descanso de cada vendedor (0 = lunes … 6 = domingo).
  const DESCANSO = { v1: 6, v2: 0, v3: 3, v4: 5 };
  const TURNOS = { v1: ['11:00', '20:00'], v2: ['11:00', '20:00'], v3: ['12:00', '21:00'], v4: ['12:00', '21:00'] };
  const TIPOS_CORTESIA = ['Tipo de cortesía 1', 'Tipo de cortesía 2', 'Tipo de cortesía 3'];
  const LUGARES = ['Cabina 1', 'Cabina 2', 'Silla 1', 'Silla 2'];
  const INSUMOS = ['Insumo 1', 'Insumo 2', 'Insumo 3', 'Insumo 4', 'Insumo 5', 'Insumo 6'];

  function semilla() {
    const hoy = fechaISO();
    const citas = ['11:00', '12:00', '13:30', '15:00', '16:30', '18:00', '19:30'].map((h, i) => ({
      id: 'c' + i, fecha: hoy, hora: h, cliente: 'Cliente de ejemplo ' + (i + 1),
      dcto: String(100200 + i * 7), facialNum: (i % 4) + 1, facialTotal: 5,
      realizado: null
    }));
    return {
      ventas: [], cortesias: [], checkins: [], faciales: [], citas,
      movimientos: [],
      existencias: {
        insumos: INSUMOS.map((n, i) => ({ sku: 'INS-00' + (i + 1), nombre: n, cantidad: 12 - i * 2, minimo: 4 })),
        mercancia: Array.from({ length: 8 }, (_, i) => ({ sku: 'MER-00' + (i + 1), nombre: 'Producto de ejemplo ' + (i + 1), cantidad: 9 - i, minimo: 3 })),
        merma: [{ sku: 'MER-003', nombre: 'Producto de ejemplo 3', cantidad: 1, minimo: 0 }]
      },
      catalogo: {
        servicios: [
          { sku: 'SRV-001', nombre: 'Facial individual (ejemplo)', precio: 0, nota: 'Precio por definir' },
          { sku: 'SRV-002', nombre: 'Paquete de 5 faciales (ejemplo)', precio: 0, nota: 'Precio por definir' },
          { sku: 'SRV-003', nombre: 'Paquete de 10 faciales (ejemplo)', precio: 0, nota: 'Precio por definir' }
        ],
        productos: Array.from({ length: 8 }, (_, i) => ({ sku: 'MER-00' + (i + 1), nombre: 'Producto de ejemplo ' + (i + 1), precio: 0, nota: 'Precio por definir' }))
      }
    };
  }
  let db;
  try { db = JSON.parse(localStorage.getItem(CLAVE)) || semilla(); } catch (e) { db = semilla(); }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) {} }
  guardar();

  function lunesDe(fecha) {
    const d = new Date(fecha + 'T12:00:00');
    const dia = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dia);
    return d;
  }

  // Personal: viene de ERPNext cuando el servidor tiene las llaves; si no,
  // se usan los vendedores de ejemplo.
  const CLAVE_TIENDA = 'posLiverpool.tienda.v2';
  // Tablet autorizada: { token, tienda } (se da de alta con PIN de gerente).
  const CLAVE_DISPOSITIVO = 'posLiverpool.dispositivo.v1';
  function leerDispositivo() { try { return JSON.parse(localStorage.getItem(CLAVE_DISPOSITIVO)) || null; } catch (e) { return null; } }
  // Sesión del gerente o admin (la misma que usa /admin en este navegador).
  const CLAVE_SESION = 'posLiverpool.sesion', CLAVE_SESION_U = 'posLiverpool.sesion.usuario';
  function leerSesion() {
    try {
      const token = localStorage.getItem(CLAVE_SESION);
      const usuario = JSON.parse(localStorage.getItem(CLAVE_SESION_U) || 'null');
      return token ? { token, usuario } : null;
    } catch (e) { return null; }
  }
  function guardarSesion(token, usuario) {
    try {
      if (token) localStorage.setItem(CLAVE_SESION, token); else localStorage.removeItem(CLAVE_SESION);
      if (usuario) localStorage.setItem(CLAVE_SESION_U, JSON.stringify(usuario)); else localStorage.removeItem(CLAVE_SESION_U);
    } catch (e) {}
  }
  // fetch con la credencial de la tablet. Si el servidor dice que la tablet
  // ya no está autorizada, se borra la credencial y se pide darla de alta.
  async function apiFetch(url, opciones) {
    opciones = opciones || {};
    const disp = leerDispositivo();
    const headers = Object.assign({}, opciones.headers || {});
    if (disp && disp.token) headers['X-POS-Dispositivo'] = disp.token;
    const ses = leerSesion();
    if (ses && ses.token) headers['X-POS-Sesion'] = ses.token;
    if (opciones.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const r = await fetch(url, Object.assign({ cache: 'no-store' }, opciones, { headers }));
    if (r.status === 401) {
      const j = await r.clone().json().catch(() => ({}));
      if (j.codigo === 'dispositivo') { localStorage.removeItem(CLAVE_DISPOSITIVO); if (location.hash !== '#/tienda') location.hash = '#/tienda'; }
    }
    return r;
  }
  window.apiFetch = apiFetch;
  let personalCache = null, personalTienda = null;
  const mapaPersonal = {};
  // Lecturas: si no hay internet, se usa la última respuesta guardada en la
  // tablet para que el POS siga funcionando (ventas manuales, cortesías…).
  const CLAVE_RESP = 'posLiverpool.resp.';
  function guardarResp(url, j) { try { localStorage.setItem(CLAVE_RESP + url, JSON.stringify(j)); } catch (e) {} }
  function leerResp(url) { try { return JSON.parse(localStorage.getItem(CLAVE_RESP + url)); } catch (e) { return null; } }
  async function obtenerJSON(url) {
    let r;
    try { r = await apiFetch(url); }
    catch (e) { const c = leerResp(url); if (c) return c; const x = new Error('Sin conexión'); x.sinRed = true; throw x; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const x = new Error(j.error || ('Error ' + r.status)); x.estado = r.status; throw x; }
    guardarResp(url, j);
    return j;
  }

  window.Datos = {
    modo: 'prueba',
    fuentePersonal: 'prueba',
    ahora, fechaISO, horaTexto, lunesDe,
    async iniciar() {
      try { const c = await obtenerJSON('/api/config'); this.fuentePersonal = c.erpnext ? 'erpnext' : 'prueba'; } catch (e) { this.fuentePersonal = 'prueba'; }
      if (this.fuentePersonal === 'erpnext' && leerSesion()) await this.refrescarSesion().catch(() => {});
      return this.fuentePersonal;
    },

    // ── Sesión de gerente / admin ──
    sesion() { const s = leerSesion(); return s && s.usuario ? s.usuario : null; },
    async iniciarSesion(usuario, clave) {
      const r = await apiFetch('/api/sesion', { method: 'POST', body: JSON.stringify({ usuario, clave }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo iniciar sesión');
      guardarSesion(j.token, j.usuario);
      return j.usuario;
    },
    // Confirma con el servidor que la sesión sigue viva (y trae sus tiendas al día).
    async refrescarSesion() {
      const r = await apiFetch('/api/sesion');
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { guardarSesion(null, null); return null; }
      if (!r.ok) throw new Error(j.error || 'Sin conexión');
      const s = leerSesion(); guardarSesion(s && s.token, j.usuario);
      return j.usuario;
    },
    async cambiarClave(actual, nueva) {
      const r = await apiFetch('/api/sesion/clave', { method: 'POST', body: JSON.stringify({ actual, nueva }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo cambiar la contraseña');
      const u = Object.assign({}, this.sesion(), { cambiarClave: false });
      guardarSesion(j.token, u);
      return u;
    },
    cerrarSesion() { guardarSesion(null, null); },
    // Tiendas que puede autorizar la sesión actual (admin: todas).
    async tiendasDeSesion() {
      const u = this.sesion();
      if (!u) return [];
      const todas = await this.tiendas();
      return u.tiendas.includes('*') ? todas : todas.filter(t => u.tiendas.includes(t));
    },
    tienda: () => {
      const disp = leerDispositivo();
      if (window.Datos && Datos.fuentePersonal === 'erpnext') return { nombre: disp ? disp.tienda : 'Tienda sin autorizar', elegida: !!(disp && disp.token) };
      const t = localStorage.getItem(CLAVE_TIENDA);
      return { nombre: t || 'Tienda de prueba', elegida: !!t };
    },
    async tiendas() { return (await obtenerJSON('/api/tiendas')).tiendas || []; },
    elegirTienda(nombre) { localStorage.setItem(CLAVE_TIENDA, nombre); personalCache = null; },
    // Da de alta esta tablet en una tienda con el PIN de un gerente, o sin
    // PIN si hay sesión de gerente/admin con esa tienda asignada.
    async altaDispositivo(tienda, pin) {
      const r = await apiFetch('/api/dispositivo', { method: 'POST', body: JSON.stringify({ tienda, pin: pin || undefined, descripcion: (navigator.userAgent || '').slice(0, 120) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo autorizar la tablet');
      localStorage.setItem(CLAVE_DISPOSITIVO, JSON.stringify({ token: j.token, tienda: j.tienda }));
      localStorage.setItem(CLAVE_TIENDA, j.tienda);
      personalCache = null;
      return j;
    },
    reiniciarDemo() { db = semilla(); guardar(); },

    // ── Personal ──
    async vendedores(forzar) {
      if (this.fuentePersonal !== 'erpnext') { VENDEDORES.forEach(v => { mapaPersonal[v.id] = v; }); return espera(VENDEDORES.slice()); }
      const tienda = this.tienda().nombre;
      if (!forzar && personalCache && personalTienda === tienda) return personalCache.slice();
      const j = await obtenerJSON('/api/vendedores?tienda=' + encodeURIComponent(tienda));
      personalCache = j.vendedores || []; personalTienda = tienda;
      personalCache.forEach(v => { mapaPersonal[v.id] = v; });
      return personalCache.slice();
    },
    vendedor: (id) => mapaPersonal[id] || VENDEDORES.find(v => v.id === id) || { id, nombre: String(id), iniciales: '?' },
    async horarioSemana(fechaCualquiera) {
      const personal = await this.vendedores();
      const lunes = lunesDe(fechaCualquiera || fechaISO());
      const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(lunes); d.setDate(d.getDate() + i); return d; });
      if (this.fuentePersonal === 'erpnext') {
        let h = { turnos: [] };
        try { h = await this.horariosDe(fechaISO(lunes)); } catch (e) { console.warn('Horarios:', e.message); }
        const de = {}; (h.turnos || []).forEach(t => { de[t.empleado + ':' + t.dia] = t; });
        return {
          semana: fechaISO(lunes), existe: !!h.existe, bloqueado: !!h.bloqueado, guardadoPor: h.guardadoPor || '', anterior: h.anterior || null,
          dias: dias.map(d => ({ fecha: fechaISO(d), num: d.getDate(), nombre: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'][(d.getDay() + 6) % 7] })),
          filas: personal.map(v => ({ vendedor: v, turnos: dias.map((d, i) => { const t = de[v.id + ':' + i]; return !t ? { sinHorario: true } : (t.descanso ? null : { entrada: t.entrada, salida: t.salida }); }) }))
        };
      }
      return espera({
        dias: dias.map(d => ({ fecha: fechaISO(d), num: d.getDate(), nombre: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'][(d.getDay() + 6) % 7] })),
        // Los horarios reales vendrán de Asistencia; mientras tanto, el
        // personal de ERPNext aparece "sin horario cargado".
        filas: personal.map(v => ({
          vendedor: v,
          turnos: dias.map((d, i) => TURNOS[v.id] ? (DESCANSO[v.id] === i ? null : { entrada: TURNOS[v.id][0], salida: TURNOS[v.id][1] }) : { sinHorario: true })
        }))
      });
    },
    async checkinsDe(fecha) {
      if (this.fuentePersonal === 'erpnext' && (!fecha || fecha === fechaISO())) {
        return (await obtenerJSON('/api/checkins?tienda=' + encodeURIComponent(this.tienda().nombre))).checkins || [];
      }
      return espera(db.checkins.filter(c => c.fecha === (fecha || fechaISO())));
    },
    // Con check in hoy y que siguen en la isla. Quien ya salió solo aparece si
    // un gerente lo incluyó (30 min) o si se piden todos (dividir una venta).
    async vendedoresConCheckin(todos) {
      const hoy = (await this.checkinsDe()).filter(c => todos || !c.salida || this.incluidoTrasSalida(c.vendedorId)).map(c => c.vendedorId);
      const personal = await this.vendedores();
      return personal.filter(v => hoy.includes(v.id));
    },
    // datos: { empleado, metodo: 'facial'|'manual', similitud, pin, foto }
    async registrarCheckin(datos) {
      if (typeof datos === 'string') datos = { empleado: datos, metodo: 'manual' };
      if (this.fuentePersonal === 'erpnext') {
        const r = await apiFetch('/api/checkin', { method: 'POST', body: JSON.stringify(Object.assign({ tienda: this.tienda().nombre }, datos)) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'No se pudo registrar el check in');
        return j;
      }
      const vendedorId = datos.empleado;
      const ya = db.checkins.find(c => c.fecha === fechaISO() && c.vendedorId === vendedorId);
      if (datos.tipo === 'salida') {
        if (!ya) throw new Error('Todavía no tienes entrada de hoy: primero registra tu llegada');
        if (ya.salida) return espera({ ok: true, repetido: true, tipo: 'salida', hora: ya.salida });
        ya.salida = horaTexto(); guardar(); return espera({ ok: true, hora: ya.salida });
      }
      if (ya) return espera({ ok: true, repetido: true, tipo: 'entrada', hora: ya.hora });
      const reg = { id: nuevoId('chk'), fecha: fechaISO(), hora: horaTexto(), vendedorId };
      db.checkins.push(reg); guardar();
      return espera({ ok: true, hora: reg.hora });
    },
    // Devuelve el gerente que autoriza, o null si el PIN no es válido.
    async pinGerenteValido(pin) {
      try {
        const t = this.tienda(); // el PIN solo vale para gerentes de esta tienda
        const r = await apiFetch('/api/autorizar', { method: 'POST', body: JSON.stringify({ pin, tienda: t && t.elegida ? t.nombre : undefined }) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 429) throw new Error(j.error);
        return j.ok ? j.gerente : null;
      } catch (e) { if (/intentos/.test(e.message)) throw e; return pin === PIN_GERENTE_DEMO ? { id: 'demo', nombre: 'Gerente de prueba' } : null; }
    },
    // ── Rostros ──
    async rostros() {
      if (this.fuentePersonal === 'erpnext') return (await obtenerJSON('/api/rostros?tienda=' + encodeURIComponent(this.tienda().nombre))).rostros || [];
      return espera((db.rostros || []).slice());
    },
    async guardarRostro(datos) {
      if (this.fuentePersonal === 'erpnext') {
        const r = await apiFetch('/api/rostros', { method: 'POST', body: JSON.stringify(Object.assign({ tienda: this.tienda().nombre }, datos)) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'No se pudo guardar el rostro');
        return j;
      }
      db.rostros = (db.rostros || []).filter(x => x.empleado !== datos.empleado).concat([{ empleado: datos.empleado, plantilla: datos.plantilla }]);
      guardar(); return espera({ ok: true });
    },

    // ── Ventas ──
    async ventasDe(fecha) { return espera(db.ventas.filter(v => v.fecha === (fecha || fechaISO()))); },
    async registrarVenta(v) {
      const reg = Object.assign({ id: nuevoId('vta'), fecha: fechaISO(), hora: horaTexto(), cancelada: false, porVerificar: !!v.manual }, v);
      db.ventas.push(reg); guardar();
      return espera(reg);
    },
    async dividirVenta(id, reparto) {
      const v = db.ventas.find(x => x.id === id); if (!v) throw new Error('No se encontró la venta');
      v.vendedores = reparto; guardar(); return espera(v);
    },
    async cancelarVenta(id, motivo) {
      const v = db.ventas.find(x => x.id === id); if (!v) throw new Error('No se encontró la venta');
      v.cancelada = true; v.motivoCancelacion = motivo || ''; guardar(); return espera(v);
    },
    async verificarVenta(id, foto) {
      const v = db.ventas.find(x => x.id === id); if (!v) throw new Error('No se encontró la venta');
      v.porVerificar = false; v.fotoVerificacion = foto ? 'guardada' : ''; guardar(); return espera(v);
    },
    async buscarVentas(texto) {
      const t = (texto || '').trim().toLowerCase();
      const lista = db.ventas.slice().reverse();
      return espera(t ? lista.filter(v => (v.dcto || '').toLowerCase().includes(t) || String(v.monto).includes(t) || v.fecha.includes(t)) : lista);
    },

    // ── Cortesías ──
    tiposCortesia: () => espera(TIPOS_CORTESIA.slice()),
    insumos: () => espera(INSUMOS.slice()),
    cortesiasDe: (fecha) => espera(db.cortesias.filter(c => c.fecha === (fecha || fechaISO()))),
    async registrarCortesia(c) {
      const reg = Object.assign({ id: nuevoId('cor'), fecha: fechaISO(), hora: horaTexto() }, c);
      db.cortesias.push(reg);
      (c.insumos || []).forEach(n => { const e = db.existencias.insumos.find(x => x.nombre === n); if (e) e.cantidad = Math.max(0, e.cantidad - 1); });
      guardar(); return espera(reg);
    },

    // ── Floww: citas y faciales ──
    lugares: () => espera(LUGARES.slice()),
    citasDe: (fecha) => espera(db.citas.filter(c => c.fecha === (fecha || fechaISO()))),
    cita: (id) => db.citas.find(c => c.id === id),
    async registrarFacialRealizado(citaId, datos) {
      const c = db.citas.find(x => x.id === citaId); if (!c) throw new Error('No se encontró la cita');
      c.realizado = Object.assign({ hora: horaTexto() }, datos, { firma: datos.firma ? 'guardada' : '' });
      guardar(); return espera(c);
    },
    async guardarCita(c) {
      if (c.id) { const x = db.citas.find(y => y.id === c.id); if (!x) throw new Error('No se encontró la cita'); Object.assign(x, c, { estado: 'Agendada' }); }
      else db.citas.push(Object.assign({ id: nuevoId('cit'), estado: 'Agendada' }, c));
      db.citas.sort((a, b) => a.hora.localeCompare(b.hora)); guardar(); return espera({ ok: true });
    },
    async cambiarEstadoCita(id, estado) { const x = db.citas.find(y => y.id === id); if (x) x.estado = estado; guardar(); return espera({ ok: true }); },
    facialesSinCitaDe: (fecha) => espera(db.faciales.filter(f => f.fecha === (fecha || fechaISO()))),
    async leerTicketPaquete() {
      // Aquí irá la lectura con IA. Mientras no hay tickets reales para
      // probarla, regresa campos vacíos para capturarlos a mano.
      return espera({ dcto: '', paquete: '', fechaCompra: '', facialNum: '', facialTotal: '' });
    },
    async registrarFacialSinCita(f) {
      const reg = Object.assign({ id: nuevoId('fsc'), fecha: fechaISO(), hora: horaTexto() }, f);
      db.faciales.push(reg); guardar(); return espera(reg);
    },

    // ── Inventario ──
    existencias: (tipo) => espera((db.existencias[tipo] || []).slice()),
    catalogo: (tipo) => espera((db.catalogo[tipo] || []).slice()),
    async registrarConteo(tipo, conteos) {
      const tipos = tipo === 'total' ? ['insumos', 'mercancia', 'merma'] : [tipo];
      tipos.forEach(t => (db.existencias[t] || []).forEach(e => { if (conteos[t + ':' + e.sku] != null) e.cantidad = Number(conteos[t + ':' + e.sku]); }));
      db.movimientos.push({ id: nuevoId('cnt'), tipo: 'conteo', de: tipo, fecha: fechaISO(), hora: horaTexto() });
      guardar(); return espera(true);
    },
    async recibirMercancia(lineas) {
      lineas.forEach(l => { const e = db.existencias.mercancia.find(x => x.sku === l.sku); if (e) e.cantidad += Number(l.cantidad) || 0; });
      db.movimientos.push({ id: nuevoId('rec'), tipo: 'recepcion', lineas, fecha: fechaISO(), hora: horaTexto() });
      guardar(); return espera(true);
    },
    async darDeBaja(linea) {
      const origen = db.existencias[linea.origen] || [];
      const e = origen.find(x => x.sku === linea.sku); if (!e) throw new Error('No se encontró el artículo');
      e.cantidad = Math.max(0, e.cantidad - (Number(linea.cantidad) || 0));
      db.movimientos.push(Object.assign({ id: nuevoId('baj'), tipo: 'baja', fecha: fechaISO(), hora: horaTexto() }, linea));
      guardar(); return espera(true);
    },
    ultimoConteo() { const c = db.movimientos.filter(m => m.tipo === 'conteo').pop(); return c ? c.fecha + ' ' + c.hora : 'sin registro'; }
  };

  // ───────────────────────────────────────────────────────────────────────
  // MODO ERPNext: ventas, cortesías e inventario reales.
  // Las funciones de prueba de arriba se usan solo si el servidor no tiene
  // las llaves de ERPNext.
  // ───────────────────────────────────────────────────────────────────────
  const demo = Object.assign({}, window.Datos);
  const D = window.Datos;
  const enERP = () => D.fuentePersonal === 'erpnext';
  async function pedir(url, metodo, cuerpo, encabezados) {
    if (!metodo) return obtenerJSON(url);
    let r;
    try { r = await apiFetch(url, { method: metodo, body: cuerpo ? JSON.stringify(cuerpo) : undefined, headers: encabezados || undefined }); }
    catch (e) { const x = new Error('Sin conexión'); x.sinRed = true; throw x; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const x = new Error(j.error || ('Error ' + r.status)); x.estado = r.status; x.codigo = j.codigo; throw x; }
    return j;
  }

  // Cola de envíos pendientes (ventas y cortesías hechas sin internet o que
  // no alcanzaron a subir). Cada una lleva un id único: si se reintenta, el
  // servidor no la duplica.
  const CLAVE_COLA = 'posLiverpool.cola.v1';
  const leerCola = () => { try { return JSON.parse(localStorage.getItem(CLAVE_COLA)) || []; } catch (e) { return []; } };
  const guardarCola = (c) => { try { localStorage.setItem(CLAVE_COLA, JSON.stringify(c)); } catch (e) { console.error('No cupo la cola', e); } };
  function encolar(tipo, datos) { const c = leerCola(); c.push({ tipo, datos, en: new Date().toISOString(), intentos: 0 }); guardarCola(c); }
  let procesando = false;
  async function procesarCola() {
    if (!enERP() || procesando || !navigator.onLine) return;
    procesando = true;
    try {
      let cola = leerCola(), cambios = false;
      for (const item of cola.slice()) {
        try {
          await pedir(item.tipo === 'venta' ? '/api/ventas' : '/api/cortesias', 'POST', item.datos);
          cola = cola.filter(x => x !== item); cambios = true;
        } catch (e) {
          if (e.sinRed || e.estado >= 500 || e.estado === 429) break;
          item.intentos++; item.error = e.message; cambios = true;
          if (item.intentos >= 5) { cola = cola.filter(x => x !== item); console.error('Descartado de la cola', item, e.message); }
        }
      }
      if (cambios) { guardarCola(cola); window.dispatchEvent(new CustomEvent('cola-cambio')); }
    } finally { procesando = false; }
  }
  window.addEventListener('online', procesarCola);
  setInterval(procesarCola, 60000);
  D.procesarCola = procesarCola;
  D.pendientesDeSubir = () => leerCola().length;
  const idLocal = (pref) => pref + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  function ventaDeCola(item) {
    const v = item.datos;
    return { id: v.idLocal, fecha: v.fecha, hora: v.hora, tipo: v.tipo, monto: Number(v.monto) || 0, dcto: v.dcto || '', vendedores: v.vendedores || [], cancelada: false, porVerificar: true, pendiente: true };
  }

  // ── Ventas ──
  D.ventasDe = async function (fecha) {
    if (!enERP()) return demo.ventasDe.call(D, fecha);
    const f = fecha || fechaISO();
    const j = await pedir('/api/ventas?fecha=' + f);
    return (j.ventas || []).concat(leerCola().filter(x => x.tipo === 'venta' && x.datos.fecha === f).map(ventaDeCola));
  };
  D.registrarVenta = async function (v) {
    if (!enERP()) return demo.registrarVenta.call(D, v);
    const datos = Object.assign({ idLocal: idLocal('V'), fecha: fechaISO(), hora: horaTexto() }, v);
    if (v.manual || !navigator.onLine) { encolar('venta', datos); procesarCola(); return { ok: true, enCola: true }; }
    try { return await pedir('/api/ventas', 'POST', datos); }
    catch (e) { if (e.sinRed || e.estado >= 500) { encolar('venta', datos); return { ok: true, enCola: true }; } throw e; }
  };
  // Lectura del voucher con IA. Sin internet o sin IA configurada regresa
  // null y la venta se captura a mano como siempre.
  D.leerVoucher = async function (foto) {
    if (!enERP() || !foto || !navigator.onLine) return null;
    try { return await pedir('/api/leer-voucher', 'POST', { foto }); }
    catch (e) { console.warn('Lectura del voucher:', e.message); return { ok: false, error: e.message }; }
  };
  // Token de 30 min para los reportes (lo pide el PIN del gerente).
  D.tokenReportes = async function (pin) {
    if (!enERP()) return null;
    const r = await pedir('/api/reportes/token', 'POST', { pin });
    return r.token;
  };
  D.dividirVenta = async function (id, reparto) { if (!enERP()) return demo.dividirVenta.call(D, id, reparto); return pedir('/api/ventas/' + encodeURIComponent(id) + '/dividir', 'POST', { vendedores: reparto }); };
  D.cancelarVenta = async function (id, motivo, pin) { if (!enERP()) return demo.cancelarVenta.call(D, id, motivo); return pedir('/api/ventas/' + encodeURIComponent(id) + '/cancelar', 'POST', { motivo, pin }); };
  D.verificarVenta = async function (id, foto) { if (!enERP()) return demo.verificarVenta.call(D, id, foto); return pedir('/api/ventas/' + encodeURIComponent(id) + '/verificar', 'POST', { foto }); };
  D.buscarVentas = async function (texto, modo) {
    if (!enERP()) return demo.buscarVentas.call(D, texto);
    const q = (texto || '').trim();
    const j = await pedir(modo === 'verificar' ? '/api/ventas?pendientes=1' : (q ? '/api/ventas?q=' + encodeURIComponent(q) : '/api/ventas?fecha=' + fechaISO()));
    const locales = leerCola().filter(x => x.tipo === 'venta').map(ventaDeCola).filter(v => !q || (v.dcto || '').includes(q));
    return locales.concat(j.ventas || []);
  };

  // ── Cortesías ──
  D.tiposCortesia = async function () { if (!enERP()) return demo.tiposCortesia.call(D); return (await pedir('/api/cortesias/tipos')).tipos || []; };
  D.insumos = async function () { if (!enERP()) return demo.insumos.call(D); return (await pedir('/api/insumos')).insumos || []; };
  D.cortesiasDe = async function (fecha) {
    if (!enERP()) return demo.cortesiasDe.call(D, fecha);
    const f = fecha || fechaISO();
    const j = await pedir('/api/cortesias?fecha=' + f);
    return (j.cortesias || []).concat(leerCola().filter(x => x.tipo === 'cortesia' && x.datos.fecha === f).map(x => ({ id: x.datos.idLocal, pendiente: true })));
  };
  D.registrarCortesia = async function (c) {
    if (!enERP()) return demo.registrarCortesia.call(D, c);
    const datos = { idLocal: idLocal('C'), fecha: fechaISO(), hora: horaTexto(), empleado: c.vendedorId, insumos: c.insumos || [] };
    if (!navigator.onLine) { encolar('cortesia', datos); return { ok: true, enCola: true }; }
    try { return await pedir('/api/cortesias', 'POST', datos); }
    catch (e) { if (e.sinRed || e.estado >= 500) { encolar('cortesia', datos); return { ok: true, enCola: true }; } throw e; }
  };

  // Personas que ya salieron y el gerente volvió a incluir (30 min).
  const incluidos = {};
  D.incluirTrasSalida = (id) => { incluidos[id] = Date.now() + 30 * 60 * 1000; };
  D.incluidoTrasSalida = (id) => (incluidos[id] || 0) > Date.now();
  D.salidasFaltantes = async function () { if (!enERP()) return []; return (await pedir('/api/checkin/faltantes')).faltantes || []; };
  D.registrarSalidaFaltante = (x) => pedir('/api/checkin/faltantes', 'POST', x);
  D.movimientos = (token, desde, hasta) => pedir('/api/reportes/movimientos?' + new URLSearchParams({ token, desde, hasta }));

  // Bitácora de intentos de check in con la cara (no bloquea si falla).
  D.registrarIntento = function (x) {
    if (!enERP() || !navigator.onLine) return;
    pedir('/api/checkin/intento', 'POST', x).catch((e) => console.warn('Intento de check in:', e.message));
  };

  // ── Permiso con contraseña (gerente o admin) para desbloquear ──
  // Dura 15 minutos y es solo para la tienda de esta tablet.
  let permiso = null;
  const permisoVigente = () => permiso && permiso.vence > Date.now();
  D.autorizarConClave = async function (usuario, clave) {
    if (!enERP()) { permiso = { token: 'demo', nombre: 'Gerente (prueba)', vence: Date.now() + 15 * 60000 }; return permiso; }
    const j = await pedir('/api/autorizar-clave', 'POST', { usuario, clave });
    permiso = { token: j.token, nombre: j.nombre, vence: Date.now() + 14 * 60000 };
    return permiso;
  };
  D.permiso = () => (permisoVigente() ? permiso : null);
  D.olvidarPermiso = () => { permiso = null; };

  // ── Horarios ──
  D.horariosDe = async function (semana) {
    if (!enERP()) return { semana, existe: false, turnos: [] };
    return pedir('/api/horarios?semana=' + semana);
  };
  D.guardarHorarios = async function (semana, turnos) {
    if (!enERP()) throw new Error('En modo prueba los horarios no se guardan');
    return pedir('/api/horarios', 'POST', { semana, turnos }, permisoVigente() ? { 'X-POS-Autoriza': permiso.token } : null);
  };
  D.serviciosAgenda = async function () {
    if (!enERP()) return [{ codigo: 'SRV-001', nombre: 'Facial 50 min (ejemplo)', grupo: 'Faciales', precio: 1200 }];
    return (await pedir('/api/citas/servicios')).servicios || [];
  };

  // ── Agenda de faciales (propia, en ERPNext) ──
  // Una sola consulta trae las citas y los faciales sin cita del día; si se
  // piden a la vez, la segunda espera a la primera.
  const citasMem = {}, enCurso = {};
  function cargarDia(f) {
    if (!enCurso[f]) enCurso[f] = pedir('/api/citas?fecha=' + f).then(j => {
      (j.citas || []).concat(j.sinCita || []).forEach(c => { citasMem[c.id] = c; });
      return j;
    }).finally(() => { setTimeout(() => { delete enCurso[f]; }, 0); });
    return enCurso[f];
  }
  D.citasDe = async function (fecha) {
    if (!enERP()) return demo.citasDe.call(D, fecha);
    return (await cargarDia(fecha || fechaISO())).citas || [];
  };
  D.facialesSinCitaDe = async function (fecha) {
    if (!enERP()) return demo.facialesSinCitaDe.call(D, fecha);
    return (await cargarDia(fecha || fechaISO())).sinCita || [];
  };
  D.cita = function (id) { return enERP() ? citasMem[id] : demo.cita.call(D, id); };
  D.guardarCita = async function (c) {
    if (!enERP()) return demo.guardarCita.call(D, c);
    return pedir('/api/citas', 'POST', Object.assign({ idLocal: c.id ? undefined : idLocal('CI') }, c));
  };
  D.cambiarEstadoCita = async function (id, estado) { if (!enERP()) return demo.cambiarEstadoCita.call(D, id, estado); return pedir('/api/citas/' + encodeURIComponent(id) + '/estado', 'POST', { estado }); };
  D.registrarFacialRealizado = async function (id, datos) {
    if (!enERP()) return demo.registrarFacialRealizado.call(D, id, datos);
    return pedir('/api/citas/' + encodeURIComponent(id) + '/realizada', 'POST', { facialista: datos.facialistaId, lugar: datos.lugar, firma: datos.firma });
  };
  D.registrarFacialSinCita = async function (f) {
    if (!enERP()) return demo.registrarFacialSinCita.call(D, f);
    return pedir('/api/citas/sin-cita', 'POST', { idLocal: idLocal('SC'), cliente: f.cliente, dcto: f.dcto, servicio: f.paquete, facialNum: f.facialNum, facialTotal: f.facialTotal, facialista: f.vendedorId, lugar: f.lugar, foto: f.foto });
  };

  // ── Inventario ──
  D.existencias = async function (tipo) { if (!enERP()) return demo.existencias.call(D, tipo); return (await pedir('/api/existencias?tipo=' + tipo)).existencias || []; };
  D.buscarArticulos = async function (tipo, q) {
    if (!enERP()) {
      const lista = tipo === 'servicio' ? await demo.catalogo.call(D, 'servicios') : await demo.existencias.call(D, tipo === 'insumo' ? 'insumos' : 'mercancia');
      const t = (q || '').toLowerCase();
      return lista.filter(e => !t || e.nombre.toLowerCase().includes(t)).map(e => ({ codigo: e.sku, nombre: e.nombre, existencia: e.cantidad == null ? null : e.cantidad }));
    }
    return (await pedir('/api/articulos?tipo=' + encodeURIComponent(tipo) + '&q=' + encodeURIComponent(q || ''))).articulos || [];
  };
  D.catalogo = async function (tipo) {
    if (!enERP()) return demo.catalogo.call(D, tipo);
    return (await D.buscarArticulos(tipo === 'servicios' ? 'servicio' : 'mercancia', '')).map(a => ({ sku: a.codigo, nombre: a.nombre, precio: a.precio || 0, nota: a.existencia == null ? (a.grupo || '') : ('Existencia: ' + a.existencia) }));
  };
  // conteos: [{ codigo, contado, zona: 'tienda'|'merma' }]
  D.registrarConteo = async function (tipo, conteos, empleado) {
    if (!enERP()) {
      const mapa = {}; conteos.forEach(c => { mapa[(c.zona === 'merma' || c.zona === 'tester' ? c.zona : (c.tipoOrigen || 'mercancia')) + ':' + c.codigo] = c.contado; });
      return demo.registrarConteo.call(D, tipo, mapa);
    }
    return pedir('/api/conteo', 'POST', { tipo, conteos, empleado }, permisoVigente() ? { 'X-POS-Autoriza': permiso.token } : null);
  };
  D.estadoInventario = async function () {
    if (!enERP()) return { bloqueado: false };
    return pedir('/api/inventario/estado');
  };
  D.recibirMercancia = async function (lineas, empleado) {
    if (!enERP()) return demo.recibirMercancia.call(D, lineas.map(l => ({ sku: l.codigo, cantidad: l.cantidad })));
    return pedir('/api/recepcion', 'POST', { lineas, empleado });
  };
  D.darDeBaja = async function (linea, pin) {
    if (!enERP()) return demo.darDeBaja.call(D, { origen: linea.origen, sku: linea.codigo, cantidad: linea.cantidad, motivo: linea.motivo });
    return pedir('/api/baja', 'POST', Object.assign({ pin }, linea));
  };
  // URL de la imagen de un artículo con la credencial de la tablet.
  D.urlImagen = function (rel) { if (!rel) return ''; const disp = leerDispositivo(); return rel + (disp && disp.token ? '&d=' + encodeURIComponent(disp.token) : ''); };
  D.ultimoConteo = function () { return enERP() ? null : demo.ultimoConteo.call(D); };
})();
