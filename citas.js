// ─────────────────────────────────────────────────────────────────────────
//  Agenda propia de faciales (mientras no hay conexión con Flowww).
//  Cada cita es un "Cita Liverpool" en ERPNext, siempre de la tienda de la
//  tablet que la registra (req.tienda, ver operacion.js).
//
//    GET  /api/citas?fecha=AAAA-MM-DD     citas del día (y sin cita)
//    POST /api/citas                      nueva cita o cambio (con id)
//    POST /api/citas/:id/realizada        sesión de una cita, con firma del cliente
//    GET  /api/citas/paquete?dcto=        sesiones del ticket y cuáles ya se dieron
//    POST /api/citas/revisar              valida la sesión antes de pedir la firma
//    POST /api/citas/:id/corregir         corrige una sesión (PIN y motivo)
//    POST /api/citas/:id/anular           anula una sesión (PIN y motivo)
//    POST /api/citas/:id/estado           { estado: Agendada|No asistió|Cancelada }
//    POST /api/citas/sin-cita             sesión de cliente que llegó sin cita
// ─────────────────────────────────────────────────────────────────────────
const DT = 'Cita Liverpool';
const URL_DT = '/api/resource/' + encodeURIComponent(DT);
const CAMPOS = ['name', 'fecha', 'hora', 'estado', 'sin_cita', 'cliente', 'servicio', 'servicio_codigo', 'precio', 'vendedor', 'dcto', 'facial_num', 'facial_total', 'facialista', 'lugar', 'hora_realizado', 'agendado_por', 'notas', 'tipo_sesion', 'minutos', 'pago', 'firmada', 'autorizado_por', 'historial_sesion'];
// Lo que se paga a quien da la sesión: $1 por minuto. Solo las pagadas y con
// firma del cliente; las de regalo y cortesía se registran con pago 0.
const PESOS_POR_MINUTO = 1, TIPOS = ['Pagada', 'Regalo', 'Cortesía'];
const { doctosDe } = require('./cuadre');

module.exports = function montarCitas(app, d) {
  const { erp, listaERP, fechaHoraMX, subirFoto } = d;
  const enc = encodeURIComponent;
  const errorU = (estado, msg) => Object.assign(new Error(msg), { estado, usuario: true });
  function falla(res, e) {
    if (e.usuario) return res.status(e.estado).json(Object.assign({ error: e.message }, e.extra || {}));
    let motivo = ''; // lo que explica ERPNext, no solo el número de error
    try { motivo = JSON.parse(e.cuerpo._server_messages).map(x => JSON.parse(x).message).join(' ').replace(/<[^>]+>/g, '').slice(0, 200); } catch (x) { /* sin detalle */ }
    console.error('[citas]', e.message, motivo);
    res.status(502).json({ error: 'No se pudo guardar en ERPNext: ' + (motivo || e.message) });
  }
  const sinConfig = (res) => res.status(400).json({ error: 'ERPNext no está configurado' });
  const fechaValida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ''));
  const horaValida = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''));
  const texto = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
  const entero = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) && n > 0 && n < 100 ? n : null; };
  // Cuánto dura: el tiempo del procedimiento; si no lo tiene, el nombre del servicio ("… 30 min" o, como en
  // el catálogo, "LIV Contour Glow 30"); si no, 50.
  const DURA = 50;
  let MIN = new Map(); // código → minutos, de procedimientos.js
  const cargarMinutos = async () => { MIN = new Map((await d.procedimientos.lista().catch(() => [])).map(p => [p.codigo, p.minutos])); };
  const dura = (c) => MIN.get(c.servicio_codigo) || duracion(c.servicio);
  function duracion(servicio) { const n = [...String(servicio || '').matchAll(/(\d{2,3})\s*(?:min|m\b|$)/gi)].map(m => Number(m[1])).filter(x => x >= 10 && x <= 240); return n.length ? Math.max(...n) : DURA; }
  const aMin = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  const aHora = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  // Citas del mismo día que se enciman con la misma persona o el mismo lugar.
  async function revisarEncimadas(tienda, c, propia) {
    if (!c.vendedor && !c.lugar) return;
    await cargarMinutos();
    const ini = aMin(c.hora), fin = ini + dura(c);
    const filas = await listaERP(DT, CAMPOS, [['tienda', '=', tienda], ['fecha', '=', c.fecha], ['estado', 'in', ['Agendada', 'Realizada']]], { order_by: 'hora asc', limit_page_length: '300' });
    const choques = filas.filter(f => f.name !== propia).map(f => {
      const i = aMin(f.hora), t = i + dura(f), quien = f.facialista || f.vendedor;
      if (i >= fin || ini >= t) return null;
      const persona = !!c.vendedor && quien === c.vendedor, lugar = !!c.lugar && f.lugar === c.lugar;
      return persona || lugar ? { id: f.name, cliente: f.cliente, hora: aHora(i), fin: aHora(t), persona: persona ? quien : null, lugar: lugar ? f.lugar : null } : null;
    }).filter(Boolean);
    if (choques.length) throw Object.assign(errorU(409, 'Se encima con otra cita'), { extra: { codigo: 'encimada', choques } });
  }
  const aCita = (f) => ({
    id: f.name, fecha: f.fecha, hora: f.hora, estado: f.estado, sinCita: !!Number(f.sin_cita), cliente: f.cliente,
    servicio: f.servicio || '', servicioCodigo: f.servicio_codigo || '', precio: f.precio == null ? null : Number(f.precio), vendedorId: f.vendedor || null, dcto: f.dcto || '', facialNum: f.facial_num || null, facialTotal: f.facial_total || null,
    realizado: f.estado === 'Realizada' ? { facialistaId: f.facialista || null, lugar: f.lugar || '', hora: f.hora_realizado || '' } : null,
    sesion: f.estado === 'Realizada' ? { tipo: f.tipo_sesion || '', minutos: Number(f.minutos) || null, pago: Number(f.pago) || 0, firmada: !!Number(f.firmada), autorizo: f.autorizado_por || '', historial: f.historial_sesion || '' } : null,
    lugar: f.lugar || '', fin: aHora(aMin(f.hora) + dura(f)), notas: f.notas || '',
  });
  async function deLaTienda(req, id) {
    let c;
    try { c = (await erp(`${URL_DT}/${enc(id)}`)).data; } catch (e) { if (e.estado === 404) throw errorU(404, 'No existe esa cita'); throw e; }
    if (c.tienda !== req.tienda) throw errorU(403, 'Esa cita es de otra tienda');
    return c;
  }
  // Procedimientos que se ofrecen en la tienda (ver procedimientos.js).
  const servicios = async (tienda) => (await d.procedimientos.deTienda(tienda)).map(p => ({ codigo: p.codigo, nombre: p.nombre, grupo: p.grupo, precio: p.precio, minutos: p.minutos }));
  // La cita guarda el nombre y el precio del servicio tal como estaban al agendar.
  async function datosCita(b, tienda, antes) {
    const cliente = texto(b.cliente, 120);
    if (!cliente) throw errorU(400, 'Falta el nombre del cliente');
    if (!fechaValida(b.fecha)) throw errorU(400, 'Fecha inválida');
    if (!horaValida(b.hora)) throw errorU(400, 'Hora inválida');
    let servicio = texto(b.servicio, 140), codigo = texto(b.servicioCodigo, 40) || null, precio = null;
    if (codigo) {
      const s = (await servicios(tienda)).find(x => x.codigo === codigo);
      // Al cambiar una cita se conserva su servicio aunque ya no se ofrezca.
      if (!s && antes && antes.servicio_codigo === codigo) { servicio = antes.servicio; precio = antes.precio; }
      else if (!s) throw errorU(400, 'Ese servicio ya no se ofrece en esta tienda');
      else { servicio = s.nombre; precio = s.precio; }
    }
    return {
      fecha: b.fecha, hora: b.hora, cliente, servicio, servicio_codigo: codigo, precio, vendedor: texto(b.vendedor, 30) || null,
      dcto: texto(b.dcto, 30), facial_num: entero(b.facialNum), facial_total: entero(b.facialTotal), lugar: texto(b.lugar, 40), notas: texto(b.notas, 500),
    };
  }

  app.get('/api/citas/servicios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.json({ servicios: [] });
    try { res.json({ servicios: await servicios(req.tienda) }); } catch (e) { falla(res, e); }
  });

  app.get('/api/citas', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const fecha = fechaValida(req.query.fecha) ? req.query.fecha : fechaHoraMX().slice(0, 10);
    try {
      const filas = await listaERP(DT, CAMPOS, [['tienda', '=', req.tienda], ['fecha', '=', fecha]], { order_by: 'hora asc', limit_page_length: '300' });
      await cargarMinutos();
      const todas = filas.map(aCita);
      res.json({ fecha, citas: todas.filter(c => !c.sinCita), sinCita: todas.filter(c => c.sinCita) });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const c = b.id ? await deLaTienda(req, b.id) : null, datos = await datosCita(b, req.tienda, c);
      if (c) { // cambio (reprogramar o corregir)
        if (c.estado === 'Realizada') throw errorU(400, 'Esa cita ya se realizó; no se puede cambiar');
        if (!b.aceptarEncimada) await revisarEncimadas(req.tienda, datos, c.name);
        await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify(Object.assign(datos, { estado: 'Agendada' })) });
        return res.json({ ok: true, id: c.name });
      }
      if (b.idLocal) { // idempotente: si la tablet reintenta, no se duplica
        const ya = await listaERP(DT, ['name'], [['id_local', '=', texto(b.idLocal, 60)]]);
        if (ya.length) return res.json({ ok: true, id: ya[0].name, repetida: true });
      }
      if (!b.aceptarEncimada) await revisarEncimadas(req.tienda, datos);
      const doc = (await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign(datos, { tienda: req.tienda, estado: 'Agendada', agendado_por: texto(b.agendadoPor, 30) || null, id_local: texto(b.idLocal, 60) || null })) })).data;
      res.json({ ok: true, id: doc.name });
    } catch (e) { falla(res, e); }
  });

  // ── Sesiones realizadas ───────────────────────────────────────────────
  const hoyMX = () => fechaHoraMX().slice(0, 10);
  const dm = (f) => String(f).slice(8, 10) + '/' + String(f).slice(5, 7);
  const hace = (dias) => new Date(Date.parse(hoyMX() + 'T12:00:00Z') - dias * 864e5).toISOString().slice(0, 10);
  const pagoDe = (tipo, minutos, firmada) => (tipo === 'Pagada' && firmada ? minutos * PESOS_POR_MINUTO : 0);
  const nombreDe = (e) => [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name || e.name;
  // Qué trae el ticket y qué sesiones ya se dieron. Los Dcto se repiten con
  // los años: si el ticket está registrado, solo cuentan las de esa compra.
  async function paqueteDe(tienda, dcto, propia) {
    const ns = doctosDe(dcto).slice(0, 3); if (!ns.length) return { ticket: null, sesiones: [] };
    const leer = (n) => listaERP(DT, ['name', 'fecha', 'dcto', 'cliente', 'facial_num', 'facial_total', 'tipo_sesion'], [['tienda', '=', tienda], ['dcto', 'like', '%' + n + '%'], ['estado', '=', 'Realizada'], ['fecha', '>=', hace(366)]], { order_by: 'fecha asc', limit_page_length: '300' });
    const [tks, ls] = await Promise.all([
      Promise.all(ns.map(n => d.ticketDe(tienda, n).catch(e => { console.error('[citas] ticket:', e.message); return null; }))),
      Promise.all(ns.map(leer)),
    ]);
    const T = tks.filter(Boolean), filas = [...new Map(ls.flat().map(f => [f.name, f])).values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
    // Pagado en dos tickets: con uno solo no se sabe cuántas sesiones trae.
    const completo = T.length === ns.length && T.every(t => t.incluidas != null);
    const ticket = T.length ? { id: T[0].id, fecha: T.map(t => t.fecha).sort()[0], incluidas: completo ? T.reduce((a, t) => a + t.incluidas, 0) : null } : null;
    const sesiones = filas.filter(f => doctosDe(f.dcto).some(x => ns.includes(x)) && f.name !== propia && (!f.tipo_sesion || f.tipo_sesion === 'Pagada') && (!ticket || f.fecha >= ticket.fecha))
      .map(f => ({ id: f.name, num: Number(f.facial_num) || null, total: Number(f.facial_total) || null, fecha: f.fecha, cliente: f.cliente }));
    return { ticket, sesiones };
  }
  async function datosSesion(req, b, c) {
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : null, quien = texto(b.facialista, 30), lugar = texto(b.lugar, 40), cliente = texto(b.cliente, 120) || (c && c.cliente) || '';
    if (!cliente) throw errorU(400, 'Falta el nombre del cliente');
    if (!tipo) throw errorU(400, 'Elige si es pagada, regalo o cortesía');
    if (!quien) throw errorU(400, 'Falta quién dio la sesión');
    const p = (await d.personalDeTienda(req.tienda)).find(x => x.name === quien); if (!p) throw errorU(400, 'Esa persona no es de ' + req.tienda);
    if (!lugar) throw errorU(400, 'Falta la cabina o silla');
    let codigo = texto(b.servicioCodigo, 40), servicio = '', precio = null, minutos = null;
    if (codigo) {
      const s = (await d.procedimientos.lista()).find(x => x.codigo === codigo); if (!s) throw errorU(400, 'Ese servicio ya no existe');
      servicio = s.nombre; precio = s.precio; minutos = s.minutos;
      if (c && c.servicio_codigo === codigo) { servicio = c.servicio || servicio; precio = c.precio == null ? precio : c.precio; }
    } else if (c && c.servicio) servicio = c.servicio;
    if (!servicio) throw errorU(400, 'Elige el servicio');
    // El tiempo lo dice el servicio; solo se elige si no lo tiene.
    if (!minutos) { minutos = Number(b.minutos); if (![30, 50, 60].includes(minutos)) throw errorU(400, 'Elige cuántos minutos duró'); }
    const dcto = texto(b.dcto, 30), num = entero(b.facialNum), total = entero(b.facialTotal);
    if (tipo === 'Pagada') {
      if (!/\d/.test(dcto)) throw errorU(400, 'Falta el Dcto del ticket. Sin ticket solo puede ser regalo o cortesía.');
      if (!num || !total) throw errorU(400, 'Falta el número de sesión, por ejemplo 3 de 6');
    }
    if (num && total && num > total) throw errorU(400, `No puede ser la sesión ${num} de ${total}`);
    return { nombre: nombreDe(p), doc: { cliente, servicio, servicio_codigo: codigo || null, precio, dcto, facial_num: num, facial_total: total, facialista: quien, lugar, tipo_sesion: tipo, minutos } };
  }
  // Lo que necesita al gerente: repetida, de más, o de una cita de otro día.
  async function razonesDe(tienda, x, fecha, propia) {
    const r = [], hoy = hoyMX();
    if (fecha > hoy) throw errorU(400, `Esa cita es del ${dm(fecha)}. Cámbiala a hoy para registrar la sesión.`);
    if (fecha < hoy) r.push(`La cita era del ${dm(fecha)}, no de hoy.`);
    if (x.tipo_sesion !== 'Pagada') return r;
    const { ticket, sesiones } = await paqueteDe(tienda, x.dcto, propia), ya = sesiones.find(s => s.num === x.facial_num);
    if (ya) r.push(`La sesión ${x.facial_num} del Dcto ${x.dcto} ya se registró el ${dm(ya.fecha)} (${ya.cliente}).`);
    const trae = ticket && ticket.incluidas != null ? ticket.incluidas : null;
    if (trae != null && sesiones.length >= trae) r.push(trae ? `El ticket trae ${trae} ${trae === 1 ? 'sesión' : 'sesiones'} y ya se registraron ${sesiones.length}.` : 'Ese ticket no incluye sesiones.');
    else if (trae != null && x.facial_total > trae) r.push(`El ticket trae ${trae} ${trae === 1 ? 'sesión' : 'sesiones'}, no ${x.facial_total}.`);
    return r;
  }
  async function autoriza(req, razones) {
    if (!razones.length) return null;
    if (!req.body.pin) throw Object.assign(errorU(409, razones.join(' ')), { extra: { codigo: 'sesion', razones } });
    const g = await d.validarPIN(req.body.pin, req.ip, req.tienda).catch(e => { throw errorU(429, e.message); });
    if (!g) throw errorU(403, 'PIN incorrecto');
    return g;
  }
  const linea = (g, t) => `${dm(hoyMX())} ${fechaHoraMX().slice(11, 16)} · ${g ? g.nombre : 'POS'}: ${t}`;
  const firmaValida = (f) => /^data:image\/png;base64,[A-Za-z0-9+/=]{400,}$/.test(String(f || ''));
  // Primero se guarda la firma: sin ella la sesión no queda realizada.
  async function cerrarSesion(req, name, x, g, razones, antes) {
    const b = req.body, ok = await subirFoto(b.firma, DT, name, `firma-${name}.png`).catch(() => false);
    if (!ok) throw errorU(502, 'No se pudo guardar la firma. Inténtalo otra vez.');
    const pago = pagoDe(x.doc.tipo_sesion, x.doc.minutos, true), nota = texto(b.comentario, 300);
    await erp(`${URL_DT}/${enc(name)}`, { method: 'PUT', body: JSON.stringify(Object.assign({}, x.doc, {
      estado: 'Realizada', hora_realizado: fechaHoraMX().slice(11, 16), pago, firmada: 1, autorizado_por: g ? g.nombre : '',
      notas: [antes && antes.notas, nota].filter(Boolean).join(' · ').slice(0, 500),
      historial_sesion: [antes && antes.historial_sesion, g ? linea(g, 'autorizó. ' + razones.join(' ')) : ''].filter(Boolean).join('\n'),
    })) });
    return { ok: true, id: name, pago, minutos: x.doc.minutos };
  }

  // La foto es respaldo: si falla, la sesión ya firmada no se pierde.
  async function guardarFoto(foto, name) {
    if (!foto) return null;
    return await subirFoto(foto, DT, name, `tarjeta-${name}.jpg`).catch(() => false) ? null : 'No se pudo guardar la foto de la tarjeta';
  }

  app.get('/api/citas/paquete', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    try {
      const { ticket, sesiones } = await paqueteDe(req.tienda, texto(req.query.dcto, 30), texto(req.query.id, 40)), hechas = new Set(sesiones.map(s => s.num));
      const total = (ticket && ticket.incluidas) || (sesiones.length ? sesiones[sesiones.length - 1].total : null);
      let sig = 1; while (hechas.has(sig)) sig++;
      res.json({ ticket, sesiones, total, siguiente: (ticket || sesiones.length) && (!total || sig <= total) ? sig : null });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/revisar', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    try {
      const c = req.body.id ? await deLaTienda(req, req.body.id) : null, x = await datosSesion(req, req.body, c);
      const razones = await razonesDe(req.tienda, x.doc, c ? c.fecha : hoyMX(), c && c.name);
      res.json({ ok: true, razones, minutos: x.doc.minutos, pago: pagoDe(x.doc.tipo_sesion, x.doc.minutos, true), servicio: x.doc.servicio });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/sin-cita', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const idLocal = texto(b.idLocal, 60) || null; let doc = null;
      if (idLocal) {
        const ya = await listaERP(DT, ['name', 'estado', 'pago', 'minutos'], [['id_local', '=', idLocal]]);
        if (ya.length && ya[0].estado === 'Realizada') return res.json({ ok: true, id: ya[0].name, pago: Number(ya[0].pago) || 0, minutos: ya[0].minutos, repetida: true });
        if (ya.length) doc = ya[0]; // se quedó a medias (falló la firma)
      }
      const x = await datosSesion(req, b, null);
      if (!firmaValida(b.firma)) throw errorU(400, 'Falta la firma del cliente');
      const razones = await razonesDe(req.tienda, x.doc, hoyMX(), doc && doc.name), g = await autoriza(req, razones);
      const ahora = fechaHoraMX(), nueva = !doc;
      if (nueva) doc = (await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign({}, x.doc, { tienda: req.tienda, fecha: ahora.slice(0, 10), hora: ahora.slice(11, 16), vendedor: x.doc.facialista, estado: 'Agendada', sin_cita: 1, id_local: idLocal })) })).data;
      let r;
      try { r = await cerrarSesion(req, doc.name, x, g, razones, null); }
      catch (e) { await erp(`${URL_DT}/${enc(doc.name)}`, { method: 'DELETE' }).catch(() => {}); throw e; }
      res.json(Object.assign(r, { aviso: await guardarFoto(b.foto, doc.name) }));
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/:id/realizada', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    try {
      const c = await deLaTienda(req, req.params.id);
      if (c.estado === 'Realizada') return res.json({ ok: true, repetida: true, pago: Number(c.pago) || 0, minutos: c.minutos });
      if (c.estado !== 'Agendada') throw errorU(400, 'Esa cita está ' + String(c.estado).toLowerCase() + '. Vuelve a dejarla pendiente primero.');
      const x = await datosSesion(req, req.body || {}, c);
      if (!firmaValida(req.body.firma)) throw errorU(400, 'Falta la firma del cliente');
      const razones = await razonesDe(req.tienda, x.doc, c.fecha, c.name), g = await autoriza(req, razones);
      const r = await cerrarSesion(req, c.name, x, g, razones, c);
      res.json(Object.assign(r, { aviso: await guardarFoto(req.body.foto, c.name) }));
    } catch (e) { falla(res, e); }
  });

  // Corregir o anular: siempre con PIN del gerente y motivo.
  async function sesionConPIN(req) {
    const c = await deLaTienda(req, req.params.id);
    if (c.estado !== 'Realizada') throw errorU(400, 'Esa sesión no está registrada como realizada');
    const motivo = texto(req.body.motivo, 200); if (motivo.length < 3) throw errorU(400, 'Escribe el motivo');
    const g = await d.validarPIN(req.body.pin, req.ip, req.tienda).catch(e => { throw errorU(429, e.message); });
    if (!g) throw errorU(403, 'PIN incorrecto');
    return { c, motivo, g };
  }
  app.post('/api/citas/:id/corregir', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    try {
      const { c, motivo, g } = await sesionConPIN(req), x = await datosSesion(req, req.body, c), n = x.doc, firmada = !!Number(c.firmada), pago = pagoDe(n.tipo_sesion, n.minutos, firmada);
      const gente = Object.fromEntries((await d.personalDeTienda(req.tienda)).map(p => [p.name, nombreDe(p)])), dif = [];
      const ver = (k, t, f) => { const a = c[k] == null ? '' : c[k], z = n[k] == null ? '' : n[k]; if (String(a) !== String(z)) dif.push(`${t}: ${f ? f(a) : a || '—'} → ${f ? f(z) : z || '—'}`); };
      ver('facialista', 'quién', v => gente[v] || v || '—'); ver('tipo_sesion', 'tipo'); ver('servicio', 'servicio'); ver('minutos', 'minutos'); ver('dcto', 'Dcto'); ver('facial_num', 'sesión'); ver('facial_total', 'de'); ver('lugar', 'lugar'); ver('cliente', 'cliente');
      if (!dif.length) throw errorU(400, 'No cambiaste nada');
      if ((Number(c.pago) || 0) !== pago) dif.push(`pago: $${Number(c.pago) || 0} → $${pago}`);
      await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify(Object.assign({}, n, { pago, historial_sesion: [c.historial_sesion, linea(g, dif.join(', ') + '. Motivo: ' + motivo)].filter(Boolean).join('\n') })) });
      res.json({ ok: true, pago, aviso: n.tipo_sesion === 'Pagada' && !firmada ? 'No se paga porque no tiene firma del cliente' : null });
    } catch (e) { falla(res, e); }
  });
  app.post('/api/citas/:id/anular', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    try {
      const { c, motivo, g } = await sesionConPIN(req);
      await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify({ estado: 'Cancelada', pago: 0, historial_sesion: [c.historial_sesion, linea(g, `anuló la sesión (pago $${Number(c.pago) || 0} → $0). Motivo: ${motivo}`)].filter(Boolean).join('\n') }) });
      res.json({ ok: true });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/:id/estado', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const estado = String((req.body || {}).estado || '');
    try {
      if (!['Agendada', 'No asistió', 'Cancelada'].includes(estado)) throw errorU(400, 'Estado inválido');
      const c = await deLaTienda(req, req.params.id);
      if (c.estado === 'Realizada') throw errorU(400, 'Esa cita ya se realizó');
      if (estado === 'Agendada' && c.estado !== 'Agendada' && !req.body.aceptarEncimada) await revisarEncimadas(req.tienda, c, c.name);
      await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify({ estado }) });
      res.json({ ok: true });
    } catch (e) { falla(res, e); }
  });
};
