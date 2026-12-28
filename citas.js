// ─────────────────────────────────────────────────────────────────────────
//  Agenda propia de faciales (mientras no hay conexión con Flowww).
//  Cada cita es un "Cita Liverpool" en ERPNext, siempre de la tienda de la
//  tablet que la registra (req.tienda, ver operacion.js).
//
//    GET  /api/citas?fecha=AAAA-MM-DD     citas del día (y sin cita)
//    POST /api/citas                      nueva cita o cambio (con id)
//    POST /api/citas/:id/realizada        { facialista, lugar, firma }
//    POST /api/citas/:id/estado           { estado: Agendada|No asistió|Cancelada }
//    POST /api/citas/sin-cita             facial de cliente que llegó sin cita
// ─────────────────────────────────────────────────────────────────────────
const DT = 'Cita Liverpool';
const URL_DT = '/api/resource/' + encodeURIComponent(DT);
const CAMPOS = ['name', 'fecha', 'hora', 'estado', 'sin_cita', 'cliente', 'servicio', 'servicio_codigo', 'precio', 'vendedor', 'dcto', 'facial_num', 'facial_total', 'facialista', 'lugar', 'hora_realizado', 'agendado_por', 'notas'];

module.exports = function montarCitas(app, d) {
  const { erp, listaERP, fechaHoraMX, subirFoto } = d; // d.conCache para el catálogo de servicios
  const enc = encodeURIComponent;
  const errorU = (estado, msg) => Object.assign(new Error(msg), { estado, usuario: true });
  function falla(res, e) {
    if (e.usuario) return res.status(e.estado).json(Object.assign({ error: e.message }, e.extra || {}));
    console.error('[citas]', e.message);
    res.status(502).json({ error: 'No se pudo guardar en ERPNext: ' + e.message });
  }
  const sinConfig = (res) => res.status(400).json({ error: 'ERPNext no está configurado' });
  const fechaValida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ''));
  const horaValida = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''));
  const texto = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
  const entero = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) && n > 0 && n < 100 ? n : null; };
  // Cuánto dura: lo dice el nombre del servicio ("… 30 min" o, como en
  // el catálogo, "LIV Contour Glow 30"); si no, 50.
  const DURA = 50;
  function duracion(servicio) { const n = [...String(servicio || '').matchAll(/(\d{2,3})\s*(?:min|m\b|$)/gi)].map(m => Number(m[1])).filter(x => x >= 10 && x <= 240); return n.length ? Math.max(...n) : DURA; }
  const aMin = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  const aHora = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  // Citas del mismo día que se enciman con la misma persona o el mismo lugar.
  async function revisarEncimadas(tienda, c, propia) {
    if (!c.vendedor && !c.lugar) return;
    const ini = aMin(c.hora), fin = ini + duracion(c.servicio);
    const filas = await listaERP(DT, CAMPOS, [['tienda', '=', tienda], ['fecha', '=', c.fecha], ['estado', 'in', ['Agendada', 'Realizada']]], { order_by: 'hora asc', limit_page_length: '300' });
    const choques = filas.filter(f => f.name !== propia).map(f => {
      const i = aMin(f.hora), t = i + duracion(f.servicio), quien = f.facialista || f.vendedor;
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
    lugar: f.lugar || '', fin: aHora(aMin(f.hora) + duracion(f.servicio)), notas: f.notas || '',
  });
  async function deLaTienda(req, id) {
    let c;
    try { c = (await erp(`${URL_DT}/${enc(id)}`)).data; } catch (e) { if (e.estado === 404) throw errorU(404, 'No existe esa cita'); throw e; }
    if (c.tienda !== req.tienda) throw errorU(403, 'Esa cita es de otra tienda');
    return c;
  }
  // Nombres de ERPNext que llegaron con acentos mal codificados ("Ã³" → "ó").
  const arreglar = (s) => { s = String(s || ''); if (!/[ÃÂ]/.test(s)) return s; try { const t = Buffer.from(s, 'latin1').toString('utf8'); return t.includes('\uFFFD') ? s : t; } catch (e) { return s; } };
  // Servicios Liverpool (faciales y paquetes) con su precio de lista.
  async function servicios() {
    return d.conCache('citas:servicios', 10 * 60 * 1000, async () => {
      const filas = await listaERP('Item', ['name', 'item_name', 'item_group', 'standard_rate'], [['disabled', '=', 0], ['is_stock_item', '=', 0], ['is_sales_item', '=', 1], ['item_name', 'like', 'LIV %']], { order_by: 'item_name asc', limit_page_length: '300' });
      return filas.map(f => ({ codigo: f.name, nombre: arreglar(f.item_name), grupo: arreglar(String(f.item_group || '').replace(/^Olié · /, '')), precio: Number(f.standard_rate) || null }));
    });
  }
  // La cita guarda el nombre y el precio del servicio tal como estaban al agendar.
  async function datosCita(b) {
    const cliente = texto(b.cliente, 120);
    if (!cliente) throw errorU(400, 'Falta el nombre del cliente');
    if (!fechaValida(b.fecha)) throw errorU(400, 'Fecha inválida');
    if (!horaValida(b.hora)) throw errorU(400, 'Hora inválida');
    let servicio = texto(b.servicio, 140), codigo = texto(b.servicioCodigo, 40) || null, precio = null;
    if (codigo) {
      const s = (await servicios()).find(x => x.codigo === codigo);
      if (!s) throw errorU(400, 'Ese servicio ya no está en el catálogo');
      servicio = s.nombre; precio = s.precio;
    }
    return {
      fecha: b.fecha, hora: b.hora, cliente, servicio, servicio_codigo: codigo, precio, vendedor: texto(b.vendedor, 30) || null,
      dcto: texto(b.dcto, 30), facial_num: entero(b.facialNum), facial_total: entero(b.facialTotal), lugar: texto(b.lugar, 40), notas: texto(b.notas, 500),
    };
  }

  app.get('/api/citas/servicios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.json({ servicios: [] });
    try { res.json({ servicios: await servicios() }); } catch (e) { falla(res, e); }
  });

  app.get('/api/citas', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const fecha = fechaValida(req.query.fecha) ? req.query.fecha : fechaHoraMX().slice(0, 10);
    try {
      const filas = await listaERP(DT, CAMPOS, [['tienda', '=', req.tienda], ['fecha', '=', fecha]], { order_by: 'hora asc', limit_page_length: '300' });
      const todas = filas.map(aCita);
      res.json({ fecha, citas: todas.filter(c => !c.sinCita), sinCita: todas.filter(c => c.sinCita) });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const datos = await datosCita(b);
      if (b.id) { // cambio (reprogramar o corregir)
        const c = await deLaTienda(req, b.id);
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

  app.post('/api/citas/sin-cita', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const ahora = fechaHoraMX();
      const datos = await datosCita(Object.assign({}, b, { fecha: ahora.slice(0, 10), hora: ahora.slice(11, 16), vendedor: b.facialista }));
      if (!datos.dcto) throw errorU(400, 'Falta el número de documento (Dcto) del ticket');
      if (!texto(b.facialista, 30)) throw errorU(400, 'Falta la facialista');
      if (b.idLocal) {
        const ya = await listaERP(DT, ['name'], [['id_local', '=', texto(b.idLocal, 60)]]);
        if (ya.length) return res.json({ ok: true, id: ya[0].name, repetida: true });
      }
      const doc = (await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign(datos, {
        tienda: req.tienda, estado: 'Realizada', sin_cita: 1, facialista: texto(b.facialista, 30), lugar: texto(b.lugar, 40),
        hora_realizado: datos.hora, id_local: texto(b.idLocal, 60) || null,
      })) })).data;
      let aviso = null;
      if (b.foto) { const ok = await subirFoto(b.foto, DT, doc.name, `ticket-${doc.name}.jpg`).catch(() => false); if (!ok) aviso = 'No se pudo guardar la foto del ticket'; }
      res.json({ ok: true, id: doc.name, aviso });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/:id/realizada', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const c = await deLaTienda(req, req.params.id);
      if (c.estado === 'Realizada') return res.json({ ok: true, repetida: true });
      if (!texto(b.facialista, 30)) throw errorU(400, 'Falta la facialista');
      if (!texto(b.lugar, 40)) throw errorU(400, 'Falta la cabina o silla');
      await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify({ estado: 'Realizada', facialista: texto(b.facialista, 30), lugar: texto(b.lugar, 40), hora_realizado: fechaHoraMX().slice(11, 16) }) });
      let aviso = null;
      if (b.firma) { const ok = await subirFoto(b.firma, DT, c.name, `firma-${c.name}.png`).catch(() => false); if (!ok) aviso = 'No se pudo guardar la firma'; }
      res.json({ ok: true, aviso });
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
