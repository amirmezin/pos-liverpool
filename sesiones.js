// ─────────────────────────────────────────────────────────────────────────
//  Reporte de sesiones dadas y lo que se paga por ellas ($1 por minuto a
//  quien la dio; ver citas.js). Sale de "Cita Liverpool" con estado Realizada.
//
//    GET /api/reportes/sesiones           json o ?formato=xlsx
//    GET /api/reportes/sesiones/firma?id= firma del cliente (&que=tarjeta: foto
//        de la tarjeta de papel)
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');

module.exports = function montarSesiones(app, d) {
  const { listaERP, reportes, tiendasPermitidas, ruta, nombresEmpleados } = d;
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const mas = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const lunes = (f) => mas(f, -((new Date(f + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const vacio = () => ({ sesiones: 0, m30: 0, m50: 0, m60: 0, otras: 0, minutos: 0, pago: 0, regalo: 0, cortesia: 0, sinPago: 0 });
  // 30, 50, 60 y minutos cuentan solo lo pagado; regalo y cortesía van aparte.
  function sumar(t, x) {
    t.sesiones++;
    if (x.tipo === 'Regalo') t.regalo++; else if (x.tipo === 'Cortesía') t.cortesia++; else if (!x.pago) t.sinPago++;
    else { t[[30, 50, 60].includes(x.minutos) ? 'm' + x.minutos : 'otras']++; t.minutos += x.minutos; t.pago += x.pago; }
    return t;
  }
  async function leer(desde, hasta, tiendas) {
    const filas = await listaERP('Cita Liverpool', ['name', 'tienda', 'fecha', 'hora', 'hora_realizado', 'cliente', 'servicio', 'dcto', 'facial_num', 'facial_total', 'facialista', 'lugar', 'sin_cita', 'tipo_sesion', 'minutos', 'pago', 'firmada', 'autorizado_por', 'historial_sesion', 'notas'],
      [['tienda', 'in', tiendas], ['estado', '=', 'Realizada'], ['fecha', '>=', desde], ['fecha', '<=', hasta]], { order_by: 'fecha asc, hora asc', limit_page_length: '100000' });
    const nom = await nombresEmpleados(filas.map(f => f.facialista));
    const sesiones = filas.map(f => ({
      id: f.name, tienda: f.tienda, fecha: f.fecha, semana: lunes(f.fecha), hora: String(f.hora_realizado || f.hora || '').slice(0, 5).replace('00:00', ''), empleado: f.facialista || '', persona: nom[f.facialista] || f.facialista || 'Sin persona', cliente: f.cliente || '', servicio: f.servicio || '',
      dcto: f.dcto || '', numero: f.facial_num ? f.facial_num + (f.facial_total ? '/' + f.facial_total : '') : '', lugar: f.lugar || '', tipo: f.tipo_sesion || 'Sin completar', minutos: Number(f.minutos) || 0, pago: Number(f.pago) || 0, firmada: !!Number(f.firmada), enPapel: /firma en papel/i.test(f.historial_sesion || ''), autorizo: f.autorizado_por || '', historial: f.historial_sesion || '', notas: f.notas || '',
    }));
    const resumen = sesiones.reduce(sumar, vacio()), P = new Map(), S = new Map();
    const en = (m, k, base) => { if (!m.has(k)) m.set(k, Object.assign(vacio(), base)); return m.get(k); };
    sesiones.forEach(x => {
      sumar(en(P, x.empleado, { empleado: x.empleado, persona: x.persona, tiendas: new Set() }), x).tiendas.add(x.tienda);
      sumar(en(S, x.semana + '|' + x.empleado, { semana: x.semana, fin: mas(x.semana, 6), persona: x.persona }), x);
    });
    const porPago = (a, b) => b.pago - a.pago || a.persona.localeCompare(b.persona, 'es');
    return { resumen, porPersona: [...P.values()].map(p => Object.assign(p, { tiendas: [...p.tiendas].map(t => t.replace(/^Liverpool /, '')).join(', ') })).sort(porPago), porSemana: [...S.values()].sort((a, b) => b.semana.localeCompare(a.semana) || porPago(a, b)), sesiones: sesiones.reverse() };
  }

  async function excel(x, f) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool'; const MON = '"$"#,##0.00';
    const CUENTAS = [['30 min', 'm30', 9], ['50 min', 'm50', 9], ['60 min', 'm60', 9], ['Otro tiempo', 'otras', 9], ['Minutos pagados', 'minutos', 11], ['Pago', 'pago', 13, MON], ['Regalo', 'regalo', 9], ['Cortesía', 'cortesia', 9], ['Sin pago (revisar)', 'sinPago', 12]];
    const n = x.sesiones.length + 1, col = (c) => `Sesiones!$${c}$2:$${c}$${Math.max(2, n)}`;
    const total = (ws, filas, primera, llaves) => {
      const u = filas + 1, r = {}; r[primera] = 'TOTAL';
      llaves.forEach(k => { const L = ws.getColumn(k).letter; r[k] = { formula: `SUM(${L}2:${L}${u})`, result: x.resumen[k] }; });
      ws.addRow(r).font = { bold: true };
    };
    const todas = ['sesiones', 'm30', 'm50', 'm60', 'otras', 'minutos', 'pago', 'regalo', 'cortesia', 'sinPago'];
    const a = wb.addWorksheet('Por persona', { properties: { tabColor: { argb: 'FFE10098' } } });
    reportes.encabezado(a, [['Persona', 'persona', 34], ['Tienda', 'tiendas', 24], ['Sesiones', 'sesiones', 10], ...CUENTAS]);
    x.porPersona.forEach((p, i) => a.addRow(Object.assign({}, p, { pago: { formula: `SUMIFS(${col('L')},${col('D')},A${i + 2})`, result: p.pago } })));
    if (x.porPersona.length) total(a, x.porPersona.length, 'persona', todas); else a.addRow({ persona: 'Sin sesiones en este periodo.' });
    const b = wb.addWorksheet('Por semana'); reportes.encabezado(b, [['Semana (lunes)', 'semana', 14], ['Al domingo', 'fin', 13], ['Persona', 'persona', 34], ['Sesiones', 'sesiones', 10], ...CUENTAS]);
    // Las fechas van como texto: la semana se suma por su lunes (columna Q).
    x.porSemana.forEach((p, i) => b.addRow(Object.assign({}, p, { pago: { formula: `SUMIFS(${col('L')},${col('D')},C${i + 2},${col('Q')},A${i + 2})`, result: p.pago } })));
    if (x.porSemana.length) total(b, x.porSemana.length, 'semana', todas);
    // Igual que la hoja de papel, una por día y tienda.
    const h = wb.addWorksheet('Hoja del día', { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }); h.columns = [30, 12, 12, 14, 14, 12, 40].map(width => ({ width }));
    const gris = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } }, linea = { style: 'thin', color: { argb: 'FF999999' } }, borde = { top: linea, left: linea, bottom: linea, right: linea };
    const fila = (v, op = {}) => { const r = h.addRow(v); for (let i = 1; i <= v.length; i++) { const c = r.getCell(i); if (op.cab) { c.fill = gris; c.font = { bold: true }; } if (op.negrita) c.font = { bold: true }; if (op.borde !== false) c.border = borde; } return r; };
    const dias = new Map(); [...x.sesiones].reverse().forEach(s => { const k = s.fecha + '|' + s.tienda; if (!dias.has(k)) dias.set(k, []); dias.get(k).push(s); });
    [...dias.entries()].forEach(([k, l], i) => {
      const [fecha, tienda] = k.split('|'); if (i) { h.lastRow.addPageBreak(); h.addRow([]); }
      fila([`${DIAS[new Date(fecha + 'T12:00:00Z').getUTCDay()]} ${fecha}`, '', '', `Plaza: ${tienda.replace(/^Liverpool /, '')}`], { negrita: true, borde: false });
      fila(['Asesor', 'Docto', 'No. sesión', 'Silla o cabina', 'Monto sesión', 'Minutos', 'Comentarios'], { cab: true });
      const i0 = h.rowCount + 1;
      l.forEach(s => { fila([s.persona, s.dcto, s.numero, s.lugar, s.pago, s.minutos || '', [s.tipo === 'Pagada' ? '' : s.tipo, s.cliente, s.notas].filter(Boolean).join(' · ')]).getCell(5).numFmt = MON; });
      const i1 = h.rowCount; h.addRow([]); fila(['Asesor', 'Total sesiones'], { cab: true });
      const t0 = h.rowCount + 1, quien = new Map(); l.forEach(s => quien.set(s.persona, (quien.get(s.persona) || 0) + s.pago));
      quien.forEach((pago, p) => { const r = fila([p, null]); r.getCell(2).value = { formula: `SUMIFS(E${i0}:E${i1},A${i0}:A${i1},A${r.number})`, result: pago }; r.getCell(2).numFmt = MON; });
      const r = fila(['Total', null], { negrita: true }); r.getCell(2).value = { formula: `SUM(B${t0}:B${r.number - 1})`, result: l.reduce((s, y) => s + y.pago, 0) }; r.getCell(2).numFmt = MON;
    });
    if (!dias.size) h.addRow(['Sin sesiones en este periodo.']);
    const c = wb.addWorksheet('Sesiones'); reportes.encabezado(c, [['Folio', 'id', 14], ['Fecha', 'fecha', 12], ['Hora', 'hora', 8], ['Persona', 'persona', 32], ['Tienda', 'tienda', 24], ['Cliente', 'cliente', 28], ['Docto', 'dcto', 10], ['No. sesión', 'numero', 10], ['Servicio', 'servicio', 32], ['Silla o cabina', 'lugar', 13], ['Minutos', 'minutos', 9], ['Pago', 'pago', 12, MON], ['Tipo', 'tipo', 14], ['Firma', 'firma', 8], ['Autorizó', 'autorizo', 22], ['Historial', 'historial', 60], ['Semana (lunes)', 'semana', 13]]);
    x.sesiones.forEach(s => c.addRow(Object.assign({}, s, { firma: s.enPapel ? 'En papel' : s.firmada ? 'Sí' : 'No' })));
    const o = wb.addWorksheet('Notas'); o.columns = [{ width: 95 }];
    [`Sesiones del ${f.desde} al ${f.hasta} · ${f.tienda}`, 'Se paga $1 por minuto a quien dio la sesión, sea facialista o vendedor.', 'Solo se pagan las sesiones realizadas con firma del cliente. Las de regalo y cortesía van en $0.', '"Sin pago (revisar)": sesiones sin firma o registradas antes de que existiera este control.', 'Este pago es aparte de la comisión por venta.'].forEach(t => o.addRow([t]));
    return wb.xlsx.writeBuffer();
  }
  ruta('sesiones', leer, excel, 'Sesiones Liverpool');

  app.get('/api/reportes/sesiones/firma', async (req, res) => {
    if (req.get('X-Reportes-Llave')) req.query.llave = req.get('X-Reportes-Llave'); if (req.get('X-POS-Sesion')) req.query.sesion = req.get('X-POS-Sesion');
    const p = await reportes.permiso(req); if (!p) return res.status(401).end();
    try {
      const id = String(req.query.id || '').slice(0, 40), c = (await listaERP('Cita Liverpool', ['name', 'tienda'], [['name', '=', id]]))[0];
      if (!c || !(await tiendasPermitidas(p, c.tienda)).includes(c.tienda)) return res.status(404).end();
      const a = (await listaERP('File', ['file_name', 'file_url', 'creation'], [['attached_to_doctype', '=', 'Cita Liverpool'], ['attached_to_name', '=', id]], { order_by: 'creation desc' })).find(y => (req.query.que === 'tarjeta' ? /^(tarjeta|ticket)-/ : /^firma-/).test(y.file_name));
      if (!a || !/^\/(private\/)?files\/[^?#]+$/.test(a.file_url) || a.file_url.includes('..')) return res.status(404).end();
      const r = await fetch(d.ERP_URL + encodeURI(a.file_url), { headers: { Authorization: d.ERP_AUTH }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return res.status(502).end();
      res.set('Content-Type', req.query.que === 'tarjeta' ? 'image/jpeg' : 'image/png'); res.set('Cache-Control', 'private, no-store'); res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { console.error('[sesiones] firma:', e.message); res.status(502).end(); }
  });
};
