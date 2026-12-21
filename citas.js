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
const CAMPOS = ['name', 'fecha', 'hora', 'estado', 'sin_cita', 'cliente', 'telefono', 'servicio', 'dcto', 'facial_num', 'facial_total', 'facialista', 'lugar', 'hora_realizado', 'agendado_por', 'notas'];

module.exports = function montarCitas(app, d) {
  const { erp, listaERP, fechaHoraMX, subirFoto } = d;
  const enc = encodeURIComponent;
  const errorU = (estado, msg) => Object.assign(new Error(msg), { estado, usuario: true });
  function falla(res, e) {
    if (e.usuario) return res.status(e.estado).json({ error: e.message });
    console.error('[citas]', e.message);
    res.status(502).json({ error: 'No se pudo guardar en ERPNext: ' + e.message });
  }
  const sinConfig = (res) => res.status(400).json({ error: 'ERPNext no está configurado' });
  const fechaValida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ''));
  const horaValida = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''));
  const texto = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
  const entero = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) && n > 0 && n < 100 ? n : null; };
  const aCita = (f) => ({
    id: f.name, fecha: f.fecha, hora: f.hora, estado: f.estado, sinCita: !!Number(f.sin_cita), cliente: f.cliente, telefono: f.telefono || '',
    servicio: f.servicio || '', dcto: f.dcto || '', facialNum: f.facial_num || null, facialTotal: f.facial_total || null,
    realizado: f.estado === 'Realizada' ? { facialistaId: f.facialista || null, lugar: f.lugar || '', hora: f.hora_realizado || '' } : null,
    notas: f.notas || '',
  });
  async function deLaTienda(req, id) {
    let c;
    try { c = (await erp(`${URL_DT}/${enc(id)}`)).data; } catch (e) { if (e.estado === 404) throw errorU(404, 'No existe esa cita'); throw e; }
    if (c.tienda !== req.tienda) throw errorU(403, 'Esa cita es de otra tienda');
    return c;
  }
  function datosCita(b) {
    const cliente = texto(b.cliente, 120);
    if (!cliente) throw errorU(400, 'Falta el nombre del cliente');
    if (!fechaValida(b.fecha)) throw errorU(400, 'Fecha inválida');
    if (!horaValida(b.hora)) throw errorU(400, 'Hora inválida');
    return {
      fecha: b.fecha, hora: b.hora, cliente, telefono: texto(b.telefono, 20).replace(/[^\d+ ]/g, ''), servicio: texto(b.servicio, 140),
      dcto: texto(b.dcto, 30), facial_num: entero(b.facialNum), facial_total: entero(b.facialTotal), notas: texto(b.notas, 500),
    };
  }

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
      const datos = datosCita(b);
      if (b.id) { // cambio (reprogramar o corregir)
        const c = await deLaTienda(req, b.id);
        if (c.estado === 'Realizada') throw errorU(400, 'Esa cita ya se realizó; no se puede cambiar');
        await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify(Object.assign(datos, { estado: 'Agendada' })) });
        return res.json({ ok: true, id: c.name });
      }
      if (b.idLocal) { // idempotente: si la tablet reintenta, no se duplica
        const ya = await listaERP(DT, ['name'], [['id_local', '=', texto(b.idLocal, 60)]]);
        if (ya.length) return res.json({ ok: true, id: ya[0].name, repetida: true });
      }
      const doc = (await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign(datos, { tienda: req.tienda, estado: 'Agendada', agendado_por: texto(b.agendadoPor, 30) || null, id_local: texto(b.idLocal, 60) || null })) })).data;
      res.json({ ok: true, id: doc.name });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/citas/sin-cita', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return sinConfig(res);
    const b = req.body || {};
    try {
      const ahora = fechaHoraMX();
      const datos = datosCita(Object.assign({}, b, { fecha: ahora.slice(0, 10), hora: ahora.slice(11, 16) }));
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
      await erp(`${URL_DT}/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify({ estado }) });
      res.json({ ok: true });
    } catch (e) { falla(res, e); }
  });
};
