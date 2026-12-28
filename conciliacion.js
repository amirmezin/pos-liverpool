// ─────────────────────────────────────────────────────────────────────────
// Facturas de Liverpool contra tickets, y sesiones (citas) por ticket.
//
//  GET  /api/reportes/facturas?desde&hasta&tienda&formato     cruce
//  GET  /api/reportes/citas?desde&hasta&tienda&formato        citas por ticket
//  GET  /api/conciliacion/servicios                           sesiones por servicio
//  Solo admin o clave de reportes:
//  POST /api/conciliacion/servicios        { codigo, nombre, sesiones }
//  POST /api/conciliacion/leer-archivo     { nombre, archivo }  (xlsx o csv)
//  POST /api/conciliacion/facturas         { lote, filas }
//  POST /api/conciliacion/facturas/:id     { decision, venta, comentario }
//  POST /api/conciliacion/borrar-lote      { lote }
//  POST /api/conciliacion/historial/leer   { archivo }  Sheet del bot
//  POST /api/conciliacion/historial/guardar{ tipo, filas }
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');
const crypto = require('crypto');
const { cuadrar, citasPorTicket, sinCeros, incluidas } = require('./cuadre');

// Sesiones propuestas: lo que más se repite en las hojas de servicio de
// Tezontle (jun–dic 2026) ligadas a su ticket. null = hay que definirlo.
const SEMILLA = {
  1170199789: ['Peeling ultrasónico 30 min', 1, 499], 1170199797: ['Peeling ultrasónico 50 min', null, 1449], 1170199801: ['Facial hidratación 30 min', 1, 699], 1170200043: ['Facial lift natural 30 min', 1, 399], 1170200051: ['Facial lift natural 50 min', 1, 799],
  1170200027: ['Facial antienvejecimiento 30 min', 1, 699], 1170200108: ['Hidratación Eneo 30 min', 1, 949], 1170200141: ['Perfilado facial láser 30 min', 1, 1099], 1170200175: ['Contorno de ojos 50 min', 1, 1299], 1170200060: ['Detox facial 30 min', 1, 699],
  1170200272: ['Paquete Natural Lift 50 min', 6, 2799], 1179750011: ['Glow Passport 50 min', 4, 3799], 1170200221: ['Paquete Revive Esencial 30 min', 4, 1899], 1170200183: ['Paquete Cuidado Esencial 30 min', 4, 1699], 1170200205: ['Paquete Detox Antiacné 30 min', 4, 1799], 1170200256: ['Paquete Contour Luxe 50 min', 6, 7199],
  1170200248: ['Paquete Contour Glow 30 min', null, 3749], 1170200213: ['Paquete Detox Intensivo 50 min', null, 4499], 1170200191: ['Paquete Cuidado Premium 50 min', null, 4999], 1170200159: ['Perfilado facial láser 50 min', null, 2099], 1170200116: ['Hidratación Eneo 50 min', null, 1899], 1170200035: ['Facial antienvejecimiento 50 min', null, 2299], 1170199819: ['Facial hidratación 50 min', null, 1800], 1171496493: ['Mascarilla hidratante 30 min', null, 1099], 1171496540: ['Paquete Rejuvenecimiento', null, null], 1172181577: ['Servicio de regalo (con otra compra no suma)', null, null],
};
const NUM_TIENDA = { 176: 'Mitikah', 7: 'Santa Fe', 3: 'Polanco', 81: 'Delta', 4: 'Satelite', 87: 'Tezontle', 2: 'Insurgentes' };

module.exports = function montarConciliacion(app, d) {
  const { erp, listaERP, cache, fechaHoraMX, reportes, voucher } = d;
  const enc = encodeURIComponent, url = (dt, n) => '/api/resource/' + enc(dt) + (n ? '/' + enc(n) : '');
  const hoyMX = () => fechaHoraMX().slice(0, 10);
  const corto = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const mover = (f, n) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const errorU = (estado, m) => Object.assign(new Error(m), { estado, usuario: true });
  const LIM = { limit_page_length: '100000' };
  const huella = (x) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 32);
  function ruta(metodo, r, fn, admin) {
    app[metodo](r, async (req, res) => {
      try {
        // La página manda la clave o la sesión por encabezado al guardar.
        if (req.get('X-Reportes-Llave')) req.query.llave = req.get('X-Reportes-Llave');
        if (req.get('X-POS-Sesion')) req.query.sesion = req.get('X-POS-Sesion');
        const p = await reportes.permiso(req);
        if (!p) return res.status(401).json({ error: 'Clave o sesión vencida. Vuelve a entrar.' });
        if (admin && !p.todas) return res.status(403).json({ error: 'Solo el administrador puede hacer esto' });
        if (!d.ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
        await fn(req, res, p);
      } catch (e) {
        if (e.usuario || (e.estado && e.estado < 500 && !e.cuerpo)) return res.status(e.estado).json({ error: e.message });
        console.error('[conciliacion]', r, e.message); res.status(502).json({ error: 'No se pudo completar en ERPNext: ' + e.message });
      }
    });
  }
  // De 5 en 5 para no saturar ERPNext.
  async function porPartes(lista, fn) { const r = new Array(lista.length); let i = 0; await Promise.all(Array.from({ length: 5 }, async () => { while (i < lista.length) { const k = i++; r[k] = await fn(lista[k], k); } })); return r; }

  // ── Lectura de datos ──────────────────────────────────────────────────
  function fechaDe(x) {
    if (x instanceof Date) return isNaN(x) ? '' : x.toISOString().slice(0, 10);
    const s = String(x == null ? '' : x).trim(); let m;
    if (/^\d{5}(\.\d+)?$/.test(s) && Number(s) > 40000 && Number(s) < 60000) return new Date(Math.round((Math.floor(Number(s)) - 25569) * 864e5)).toISOString().slice(0, 10);
    const ok = (a, me, di) => { const f = `${a}-${String(me).padStart(2, '0')}-${String(di).padStart(2, '0')}`; const t = new Date(f + 'T12:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === f ? f : ''; };
    if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s))) return ok(m[1], m[2], m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?!\d)/.exec(s))) return ok(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]);
    if ((m = /^(20\d{2})(\d{2})(\d{2})$/.exec(s))) return ok(m[1], m[2], m[3]);
    return '';
  }
  function montoDe(x) {
    if (typeof x === 'number') return Math.round(x * 100) / 100;
    const s = String(x == null ? '' : x).replace(/[$\s]|MXN/gi, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'); const n = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  async function tiendaDe(x, defecto) {
    const s = String(x == null ? '' : x).trim(); if (!s) return defecto || null;
    const n = /^\d{1,4}(\.0)?$/.test(s) ? NUM_TIENDA[Number(s)] : null;
    return voucher.tiendaERP(n || s.replace(/^\d{1,4}\s*[-–]?\s*(?=[A-Za-z])/, ''));
  }
  const celda = (v) => v == null ? null : v instanceof Date ? v : typeof v === 'object' ? ('result' in v ? celda(v.result) : v.richText ? v.richText.map(t => t.text).join('') : 'text' in v ? celda(v.text) : v.error ? null : String(v)) : v;
  async function abrir(b64, nombre) {
    const buf = Buffer.from(String(b64 || '').replace(/^data:[^,]*,/, ''), 'base64');
    if (!buf.length) throw errorU(400, 'Falta el archivo');
    if (buf[0] === 0x50 && buf[1] === 0x4b) {
      const wb = new ExcelJS.Workbook();
      try { await wb.xlsx.load(buf); } catch (e) { throw errorU(400, 'No se pudo abrir el Excel: ' + e.message); }
      return wb.worksheets.map(ws => { const filas = []; ws.eachRow({ includeEmpty: false }, (r) => { const f = []; for (let i = 1; i <= Math.min(ws.columnCount, 60); i++) f.push(celda(r.getCell(i).value)); filas.push(f); }); return { hoja: ws.name, filas }; });
    }
    if (buf[0] === 0xd0 && buf[1] === 0xcf) throw errorU(400, 'Es un Excel antiguo (.xls). Ábrelo y guárdalo como .xlsx o .csv');
    let t = buf.toString('utf8'); if (t.includes('\uFFFD')) t = buf.toString('latin1'); t = t.replace(/^\uFEFF/, '');
    const l1 = t.split('\n')[0], sep = [',', ';', '\t', '|'].sort((a, b) => l1.split(b).length - l1.split(a).length)[0];
    const filas = []; let f = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === sep) { f.push(c); c = ''; } else if (ch === '\n') { f.push(c.replace(/\r$/, '')); filas.push(f); f = []; c = ''; } else c += ch; }
    if (c || f.length) { f.push(c); filas.push(f); }
    return [{ hoja: nombre || 'CSV', filas: filas.filter(x => x.some(y => y !== '')) }];
  }

  async function catalogo() {
    const cat = {};
    Object.entries(SEMILLA).forEach(([c, [nombre, sesiones, precio]]) => { cat[c] = { codigo: c, nombre, sesiones, precio, confirmado: false }; });
    (await listaERP('Servicio Liverpool', ['codigo', 'nombre', 'sesiones', 'confirmado', 'precio'], [], { limit_page_length: '1000' })).forEach(s => { cat[s.codigo] = { codigo: s.codigo, nombre: s.nombre, sesiones: s.sesiones == null ? null : Number(s.sesiones), precio: Number(s.precio) || (cat[s.codigo] || {}).precio || null, confirmado: !!Number(s.confirmado) }; });
    return cat;
  }
  async function ventasDe(desde, hasta, tiendas) {
    const f = [['tienda', 'in', tiendas], ['fecha', '>=', desde], ['fecha', '<=', hasta], ['estado', '!=', 'Cancelada']];
    const [vs, ven] = await Promise.all([
      listaERP('Venta Liverpool', ['name', 'tienda', 'fecha', 'dcto', 'monto', 'tipo', 'ticket_productos', 'por_verificar', 'vendedor_bot', 'origen', 'sesiones_ticket'], f, Object.assign({ order_by: 'fecha asc, name asc' }, LIM)),
      listaERP('Venta Liverpool', ['name', 'vendedores.empleado as emp'], f, LIM),
    ]);
    const ids = [...new Set(ven.map(x => x.emp).filter(Boolean))], nom = {};
    for (let i = 0; i < ids.length; i += 100) (await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', ids.slice(i, i + 100)]])).forEach(e => { nom[e.name] = [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name; });
    const q = {}; ven.forEach(x => { if (x.emp) (q[x.name] = q[x.name] || []).push(nom[x.emp] || x.emp); });
    return vs.map(v => ({ id: v.name, tienda: v.tienda, fecha: v.fecha, dcto: v.dcto || '', monto: Number(v.monto) || 0, tipo: v.tipo, productos: v.ticket_productos || '', porVerificar: !!Number(v.por_verificar), vendedor: (q[v.name] || []).join(', ') || v.vendedor_bot || '', origen: v.origen || '', sesiones: v.sesiones_ticket == null ? '' : v.sesiones_ticket }));
  }
  function filtros(req) {
    const f = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : '';
    const hasta = f(req.query.hasta) || hoyMX(), desde = f(req.query.desde) || hasta.slice(0, 8) + '01';
    if (desde > hasta) throw errorU(400, 'La fecha inicial es mayor que la final');
    return { desde, hasta };
  }
  function mandarExcel(res, wb, titulo, f) {
    return wb.xlsx.writeBuffer().then(b => { res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.set('Content-Disposition', `attachment; filename="reporte.xlsx"; filename*=UTF-8''${enc(`${titulo} ${f.desde} a ${f.hasta}.xlsx`)}`); res.send(Buffer.from(b)); });
  }
  const MON = '"$"#,##0.00;[Red]-"$"#,##0.00';

  // Sesiones que trae un ticket (lo usa citas.js al registrar cada sesión).
  async function ticketDe(tienda, dcto) {
    const n = sinCeros(dcto), desde = new Date(Date.parse(hoyMX() + 'T12:00:00Z') - 366 * 864e5).toISOString().slice(0, 10);
    const [vs, cat] = await Promise.all([listaERP('Venta Liverpool', ['name', 'fecha', 'dcto', 'monto', 'tipo', 'ticket_productos', 'sesiones_ticket'], [['tienda', '=', tienda], ['dcto', 'like', '%' + n], ['estado', '!=', 'Cancelada'], ['fecha', '>=', desde]], { order_by: 'fecha desc', limit_page_length: '100' }), catalogo()]);
    const l = vs.filter(v => sinCeros(v.dcto) === n && (v.tipo === 'Servicio' || (v.sesiones_ticket != null && v.sesiones_ticket !== '') || /Códigos:.*117/.test(v.ticket_productos || ''))); if (!l.length) return null;
    const x = l.filter(v => v.fecha === l[0].fecha).map(v => incluidas({ productos: v.ticket_productos || '', monto: Number(v.monto) || 0, sesiones: v.sesiones_ticket == null ? '' : v.sesiones_ticket }, cat).incluidas);
    return { id: l[0].name, fecha: l[0].fecha, incluidas: x.every(k => k != null) ? x.reduce((a, k) => a + k, 0) : null };
  }

  // ── Reporte: facturas contra tickets ──────────────────────────────────
  ruta('get', '/api/reportes/facturas', async (req, res, p) => {
    const { desde, hasta } = filtros(req), tiendas = await d.tiendasPermitidas(p, corto(req.query.tienda, 80));
    const L = tiendas.length ? tiendas : ['—'];
    const [fs, vs] = await Promise.all([
      listaERP('Factura Liverpool', ['name', 'tienda', 'fecha', 'dcto', 'monto', 'folio_factura', 'tipo', 'venta', 'decision', 'comentario', 'lote'], [['tienda', 'in', L], ['fecha', '>=', desde], ['fecha', '<=', hasta]], Object.assign({ order_by: 'fecha asc, name asc' }, LIM)),
      ventasDe(mover(desde, -45), mover(hasta, 45), L),
    ]);
    const r = cuadrar(fs.map(f => ({ id: f.name, tienda: f.tienda, fecha: f.fecha, dcto: f.dcto || '', monto: f.monto, folio: f.folio_factura || '', tipo: f.tipo || '', venta: f.venta || '', decision: f.decision || '', comentario: f.comentario || '', lote: f.lote || '' })), vs);
    const facturas = r.facturas.map(f => Object.assign(f, { tickets: f.tickets.map(v => ({ id: v.id, fecha: v.fecha, dcto: v.dcto, monto: v.monto, tipo: v.tipo, productos: v.productos.split(' · Códigos')[0].slice(0, 120), vendedor: v.vendedor })) })).reverse();
    // Solo se reclaman como "sin factura" los días y tiendas que sí tienen facturas cargadas.
    const cub = {}; fs.forEach(f => { const c = cub[f.tienda] || (cub[f.tienda] = [f.fecha, f.fecha]); if (f.fecha < c[0]) c[0] = f.fecha; if (f.fecha > c[1]) c[1] = f.fecha; });
    const enRango = vs.filter(v => v.fecha >= desde && v.fecha <= hasta);
    const sinF = enRango.filter(v => !r.ventaDe.has(v.id));
    const sinFactura = sinF.filter(v => cub[v.tienda] && v.fecha >= cub[v.tienda][0] && v.fecha <= cub[v.tienda][1]).reverse();
    const T = (l) => ({ n: l.length, monto: Math.round(l.reduce((s, x) => s + x.monto, 0) * 100) / 100 });
    const porTipo = ['Mercancía', 'Servicio'].map(t => { const l = enRango.filter(v => v.tipo === t); return { tipo: t, tickets: T(l), conFactura: T(l.filter(v => r.ventaDe.has(v.id))), sinFactura: T(sinFactura.filter(v => v.tipo === t)) }; });
    const act = facturas.filter(f => f.estado !== 'Ignorada');
    const resumen = { facturas: T(act), cuadran: T(act.filter(f => f.cuadra)), revisar: T(act.filter(f => !f.cuadra && f.estado !== 'Sin ticket')), sinTicket: T(act.filter(f => !f.cuadra && f.estado === 'Sin ticket')), sinFactura: T(sinFactura), noCubiertas: T(sinF.filter(v => !sinFactura.includes(v))), diferencia: Math.round(act.filter(f => !f.cuadra).reduce((s, f) => s + (f.diferencia || 0), 0) * 100) / 100, porTipo };
    const f = { desde, hasta };
    if (req.query.formato === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const a = wb.addWorksheet('Facturas'); reportes.encabezado(a, [['Resultado', 'estado', 24], ['¿Cuadra?', 'ok', 10], ['Fecha', 'fecha', 12], ['Tienda', 'tienda', 22], ['Dcto', 'dcto', 10], ['Monto factura', 'monto', 15, MON], ['Folio de factura', 'folio', 22], ['Monto tickets', 'montoTickets', 15, MON], ['Diferencia', 'diferencia', 14, MON], ['Tickets', 'tk', 34], ['Productos', 'prod', 44], ['Nota', 'nota', 34], ['Decisión', 'decision', 12], ['Comentario', 'comentario', 34]]);
      facturas.forEach(x => a.addRow(Object.assign({}, x, { ok: x.cuadra ? 'Sí' : 'No', tk: x.tickets.map(t => t.id).join(', '), prod: x.tickets.map(t => t.productos).join(' | ') })));
      const b = wb.addWorksheet('Tickets sin factura'); reportes.encabezado(b, [['Fecha', 'fecha', 12], ['Tienda', 'tienda', 22], ['Dcto', 'dcto', 10], ['Monto', 'monto', 14, MON], ['Tipo', 'tipo', 12], ['Productos', 'productos', 50], ['Vendedor', 'vendedor', 30], ['Folio', 'id', 16]]); sinFactura.forEach(v => b.addRow(Object.assign({}, v, { tipo: v.tipo === 'Mercancía' ? 'Producto' : v.tipo })));
      return mandarExcel(res, wb, 'Facturas contra tickets Liverpool', f);
    }
    res.json({ ok: true, admin: !!p.todas, filtros: f, resumen, facturas, sinFactura });
  });

  // ── Reporte: citas por ticket ─────────────────────────────────────────
  ruta('get', '/api/reportes/citas', async (req, res, p) => {
    const { desde, hasta } = filtros(req), tiendas = await d.tiendasPermitidas(p, corto(req.query.tienda, 80));
    const L = tiendas.length ? tiendas : ['—'], hoy = hoyMX();
    const [vs, ss, cs, cat] = await Promise.all([
      ventasDe(desde, hoy > hasta ? hoy : hasta, L),
      listaERP('Sesion Liverpool', ['name', 'tienda', 'fecha', 'dcto', 'fecha_compra', 'cliente', 'servicio', 'sesiones_hoja', 'facialista', 'lugar', 'monto', 'venta'], [['tienda', 'in', L], ['fecha', '>=', desde]], LIM),
      listaERP('Cita Liverpool', ['tienda', 'fecha', 'hora', 'dcto', 'estado', 'cliente', 'servicio', 'facialista', 'lugar', 'facial_num', 'tipo_sesion'], [['tienda', 'in', L], ['fecha', '>=', desde]], LIM),
      catalogo(),
    ]);
    const ids = [...new Set(cs.map(c => c.facialista).filter(Boolean))];
    if (ids.length) { const n = Object.fromEntries((await listaERP('Employee', ['name', 'first_name', 'last_name'], [['name', 'in', ids]])).map(e => [e.name, [e.first_name, e.last_name].filter(Boolean).join(' ')])); cs.forEach(c => { c.facialista = n[c.facialista] || c.facialista; }); }
    const r = citasPorTicket(vs, ss.map(s => Object.assign(s, { id: s.name })), cs, cat, hoy);
    const tickets = r.tickets.filter(t => t.fecha <= hasta), sinTicket = r.sinTicket.filter(x => x.fechas.some(f => f <= hasta));
    const S = (fn) => tickets.reduce((s, t) => s + (fn(t) || 0), 0), N = (e) => tickets.filter(t => t.estado === e).length;
    const usados = {}; tickets.forEach(t => t.servicios.forEach(s => { usados[s.codigo] = (usados[s.codigo] || 0) + 1; if (!cat[s.codigo] && usados[s.codigo] > 1 && /^117\d{7}$/.test(s.codigo)) cat[s.codigo] = { codigo: s.codigo, nombre: s.nombre, sesiones: null, precio: null, confirmado: false }; }));
    const servicios = Object.values(cat).map(s => Object.assign({ tickets: usados[s.codigo] || 0 }, s)).sort((a, b) => (a.sesiones == null ? 0 : 1) - (b.sesiones == null ? 0 : 1) || b.tickets - a.tickets);
    const def = tickets.filter(t => t.incluidas != null);
    const resumen = { tickets: tickets.length, incluidas: S(t => t.incluidas), aplicadas: def.reduce((s, t) => s + t.aplicadas.length, 0), agendadas: S(t => t.agendadas.length), pendientes: S(t => t.pendientes), porAgendar: S(t => t.porAgendar), noAplicadas: S(t => t.noAplicadas.length), sinUsar: N('Sin usar'), enCurso: N('En curso'), completos: N('Completo'), deMas: N('De más'), sinDefinir: N('Sesiones sin definir'), sinTicket: sinTicket.length, sesionesSinTicket: sinTicket.reduce((s, x) => s + x.aplicadas, 0) };
    const f = { desde, hasta };
    if (req.query.formato === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const a = wb.addWorksheet('Por ticket'); reportes.encabezado(a, [['Estado', 'estado', 20], ['Fecha de compra', 'fecha', 12], ['Tienda', 'tienda', 22], ['Dcto', 'dcto', 10], ['Cliente', 'cliente', 30], ['Servicio', 'serv', 44], ['Monto', 'monto', 14, MON], ['Incluidas', 'incluidas', 10], ['Aplicadas', 'ap', 10], ['Pendientes', 'pendientes', 11], ['Agendadas', 'ag', 11], ['No asistió o canceló', 'no', 12], ['Última sesión', 'ultima', 12], ['Fechas aplicadas', 'fe', 50], ['Vendedor', 'vendedor', 30]]);
      tickets.forEach(t => a.addRow(Object.assign({}, t, { serv: t.servicios.map(s => s.nombre + (s.piezas ? ' x' + s.piezas : '')).join(' + '), ap: t.aplicadas.length, ag: t.agendadas.length, no: t.noAplicadas.length, fe: t.aplicadas.map(x => x.fecha).join(', ') })));
      const b = wb.addWorksheet('Aplicadas sin ticket'); reportes.encabezado(b, [['Tienda', 'tienda', 22], ['Dcto', 'dcto', 10], ['Cliente', 'cliente', 30], ['Servicio en la hoja', 'servicio', 30], ['Fecha de compra', 'compra', 12], ['Aplicadas', 'aplicadas', 10], ['Sesiones según hoja', 'segunHoja', 12], ['Fechas', 'fe', 50]]); sinTicket.forEach(x => b.addRow(Object.assign({}, x, { fe: x.fechas.join(', ') })));
      return mandarExcel(res, wb, 'Citas por ticket Liverpool', f);
    }
    res.json({ ok: true, admin: !!p.todas, filtros: f, resumen, tickets, sinTicket, servicios });
  });

  ruta('post', '/api/conciliacion/servicios', async (req, res) => {
    const b = req.body || {}, codigo = corto(b.codigo, 20), n = Number(b.sesiones);
    if (!/^\d{6,}$/.test(codigo)) throw errorU(400, 'Código inválido');
    if (!Number.isInteger(n) || n < 0 || n > 60 || b.sesiones === '') throw errorU(400, 'Escribe cuántas sesiones incluye (0 a 60)');
    const s = SEMILLA[codigo], datos = { codigo, nombre: corto(b.nombre, 120) || (s && s[0]) || 'Servicio ' + codigo, sesiones: n, confirmado: 1, precio: s ? s[2] : null };
    const ya = await listaERP('Servicio Liverpool', ['name'], [['codigo', '=', codigo]]);
    await erp(url('Servicio Liverpool', ya.length ? ya[0].name : ''), { method: ya.length ? 'PUT' : 'POST', body: JSON.stringify(datos) });
    res.json({ ok: true });
  }, true);

  // Sesiones de un solo ticket ('' = volver a las del servicio).
  ruta('post', '/api/conciliacion/ticket/:id', async (req, res) => {
    const x = String((req.body || {}).sesiones ?? '').trim();
    if (x && (!/^\d{1,2}$/.test(x) || Number(x) > 60)) throw errorU(400, 'Escribe un número de 0 a 60');
    await erp(url('Venta Liverpool', req.params.id), { method: 'PUT', body: JSON.stringify({ sesiones_ticket: x }) });
    res.json({ ok: true });
  }, true);
  // Hojas de servicio con el Docto mal leído: se ligan a su ticket ('' = desligar).
  ruta('post', '/api/conciliacion/ligar-sesiones', async (req, res) => {
    const b = req.body || {}, ids = Array.isArray(b.ids) ? b.ids.slice(0, 100).map(x => corto(x, 40)) : [], venta = corto(b.venta, 40);
    if (!ids.length || !venta) throw errorU(400, 'Elige el ticket');
    const [v, ss] = await Promise.all([listaERP('Venta Liverpool', ['name', 'tienda'], [['name', '=', venta]]), listaERP('Sesion Liverpool', ['name', 'tienda'], [['name', 'in', ids]])]);
    if (!v.length) throw errorU(400, 'No existe ese ticket');
    if (ss.length !== ids.length || ss.some(s => s.tienda !== v[0].tienda)) throw errorU(400, 'El ticket y la hoja son de tiendas distintas');
    await porPartes(ids, (id) => erp(url('Sesion Liverpool', id), { method: 'PUT', body: JSON.stringify({ venta }) }));
    res.json({ ok: true });
  }, true);

  // ── Carga de facturas ─────────────────────────────────────────────────
  const PISTAS = { fecha: /^(fecha|dia|f\.? ?(venta|docto|factura))/, tienda: /^(tienda|sucursal|tda|almacen|centro|store)/, dcto: /^(dcto|docto|documento|no\.? ?(de )?(dcto|docto|documento|ticket|boleta)|num(ero)?\.? ?(de )?(dcto|docto|documento|ticket|boleta)|ticket|boleta)/, monto: /^(total|monto|importe|venta (bruta|total)|valor)/, folio: /^(folio|factura|uuid|serie|no\.? ?(de )?factura|num(ero)?\.? ?(de )?factura)/, tipo: /^(tipo|departamento|depto|seccion|concepto)/ };
  const plano = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  ruta('post', '/api/conciliacion/leer-archivo', async (req, res) => {
    const hojas = (await abrir(req.body.archivo, corto(req.body.nombre, 80))).filter(h => h.filas.length > 1).map(h => {
      let mejor = 0, pts = -1;
      h.filas.slice(0, 15).forEach((f, i) => { const n = Object.values(PISTAS).filter(re => f.some(c => re.test(plano(c)))).length; if (n > pts) { pts = n; mejor = i; } });
      const cab = h.filas[mejor].map((c, i) => corto(c instanceof Date ? fechaDe(c) : c, 60) || 'Columna ' + (i + 1)), usadas = new Set(), mapa = {};
      ['fecha', 'tienda', 'dcto', 'folio', 'monto', 'tipo'].forEach(k => { let i = cab.findIndex((c, j) => !usadas.has(j) && PISTAS[k].test(plano(c))); if (k === 'monto') { const t = cab.findIndex((c, j) => !usadas.has(j) && /^total|c\/? ?iva|con iva/.test(plano(c))); if (t >= 0) i = t; } mapa[k] = i; if (i >= 0) usadas.add(i); });
      return { hoja: h.hoja, puntos: pts, columnas: cab, mapa, filas: h.filas.slice(mejor + 1, mejor + 5001).map(f => f.map(c => c instanceof Date ? fechaDe(c) : c)) };
    });
    if (!hojas.length) throw errorU(400, 'El archivo no tiene datos');
    res.json({ ok: true, hojas: hojas.sort((a, b) => b.puntos - a.puntos) });
  }, true);
  ruta('post', '/api/conciliacion/facturas', async (req, res, p) => {
    const b = req.body || {}, lote = corto(b.lote, 120), filas = Array.isArray(b.filas) ? b.filas.slice(0, 200) : [];
    if (!lote || !filas.length) throw errorU(400, 'No hay facturas para guardar');
    const errores = [], listas = [];
    for (const f of filas) {
      const tienda = await tiendaDe(f.tienda, b.tiendaDefecto), fecha = fechaDe(f.fecha), m = montoDe(f.monto);
      const e = !tienda ? 'Tienda no reconocida: ' + corto(f.tienda, 40) : !fecha ? 'Fecha no válida: ' + corto(f.fecha, 30) : m == null || m === 0 ? 'Monto no válido: ' + corto(f.monto, 30) : null;
      if (e) { errores.push({ fila: f.fila, error: e }); continue; }
      const monto = b.sinIVA ? Math.round(m * 116) / 100 : m, dcto = sinCeros(f.dcto).slice(0, 40), folio = corto(f.folio, 80);
      listas.push({ fila: f.fila, doc: { tienda, fecha, dcto, monto, folio_factura: folio, tipo: corto(f.tipo, 60), lote, subido_por: corto(p.quien, 100), clave: huella([tienda, fecha, dcto, monto, folio, f.n || 1].join('|')) } });
    }
    const ya = new Set(listas.length ? (await listaERP('Factura Liverpool', ['clave'], [['clave', 'in', listas.map(x => x.doc.clave)]])).map(x => x.clave) : []);
    let creadas = 0, repetidas = 0;
    await porPartes(listas, async (x) => {
      if (ya.has(x.doc.clave)) { repetidas++; return; }
      try { await erp(url('Factura Liverpool'), { method: 'POST', body: JSON.stringify(x.doc) }); creadas++; } catch (e) { errores.push({ fila: x.fila, error: e.message }); }
    });
    res.json({ ok: true, creadas, repetidas, errores });
  }, true);
  ruta('post', '/api/conciliacion/facturas/:id', async (req, res) => {
    const b = req.body || {}, c = {};
    if ('decision' in b) { if (!['', 'Aceptada', 'Ignorar'].includes(b.decision)) throw errorU(400, 'Decisión inválida'); c.decision = b.decision; }
    if ('comentario' in b) c.comentario = corto(b.comentario, 300);
    if ('venta' in b) { if (b.venta) { const v = await listaERP('Venta Liverpool', ['name'], [['name', '=', corto(b.venta, 40)]]); if (!v.length) throw errorU(400, 'No existe ese ticket'); } c.venta = b.venta || null; }
    await erp(url('Factura Liverpool', req.params.id), { method: 'PUT', body: JSON.stringify(c) });
    res.json({ ok: true });
  }, true);
  ruta('get', '/api/conciliacion/lotes', async (req, res) => {
    const m = {}; (await listaERP('Factura Liverpool', ['lote', 'fecha', 'monto', 'creation'], [], LIM)).forEach(f => { const x = m[f.lote] || (m[f.lote] = { lote: f.lote, n: 0, monto: 0, desde: f.fecha, hasta: f.fecha, subido: f.creation }); x.n++; x.monto += Number(f.monto) || 0; if (f.fecha < x.desde) x.desde = f.fecha; if (f.fecha > x.hasta) x.hasta = f.fecha; });
    res.json({ ok: true, lotes: Object.values(m).sort((a, b) => String(b.subido).localeCompare(String(a.subido))) });
  }, true);
  ruta('post', '/api/conciliacion/borrar-lote', async (req, res) => {
    const lote = corto((req.body || {}).lote, 120); if (!lote) throw errorU(400, 'Falta el archivo');
    const l = await listaERP('Factura Liverpool', ['name'], [['lote', '=', lote]], { limit_page_length: '200' });
    await porPartes(l, (x) => erp(url('Factura Liverpool', x.name), { method: 'DELETE' }));
    res.json({ ok: true, borradas: l.length, faltan: l.length === 200 });
  }, true);

  // ── Historial del Google Sheet del bot ────────────────────────────────
  const MAX_MONTO = 25000; // el servicio más caro cuesta $22,399: arriba de esto es mala lectura
  const parecidos = (a, b) => { const x = new Set(plano(a).split(/[^a-z0-9]+/).filter(Boolean)), y = new Set(plano(b).split(/[^a-z0-9]+/).filter(Boolean)); const c = [...x].filter(w => y.has(w)).length; return c / Math.max(1, Math.max(x.size, y.size)) >= 0.6; };
  ruta('post', '/api/conciliacion/historial/leer', async (req, res) => {
    const hojas = await abrir(req.body.archivo), H = (n) => hojas.find(h => plano(h.hoja) === n);
    const hv = H('ventas'), hs = H('servicios');
    if (!hv && !hs) throw errorU(400, 'No es el Google Sheet del bot: faltan las hojas "Ventas" y "servicios"');
    const fuera = {}, no = (m) => { fuera[m] = (fuera[m] || 0) + 1; }, hoy = hoyMX();
    const reg = (x) => { const t = Date.parse(x instanceof Date ? x.toISOString() : String(x)); return isNaN(t) ? '' : new Date(t - 6 * 3600e3).toISOString(); };
    const ventas = [], grupos = new Map(), sesiones = [], claves = new Set();
    for (const f of (hv ? hv.filas.slice(1) : [])) {
      if (plano(f[1]) === 'prueba') { no('Tickets de prueba'); continue; }
      const tienda = await tiendaDe(f[1]), fecha = fechaDe(f[9]), monto = montoDe(f[3]), r = reg(f[0]), rf = r.slice(0, 10);
      if (!tienda) { no('Tickets con tienda no reconocida'); continue; }
      if (!monto || monto < 0) { no('Tickets sin monto'); continue; }
      if (monto > MAX_MONTO) { no('Tickets con monto imposible (más de $25,000)'); continue; }
      if (!fecha) { no('Tickets sin fecha'); continue; }
      if (fecha > hoy || (rf && Math.abs(Date.parse(rf) - Date.parse(fecha)) > 20 * 864e5)) { no('Tickets con fecha dudosa'); continue; }
      const dcto = sinCeros(f[5]).slice(0, 60), cods = String(f[8] == null ? '' : f[8]).replace(/\.0$/, ''), prod = corto(f[6], 400), k = [tienda, dcto, fecha, monto].join('|');
      const g = grupos.get(k) || []; grupos.set(k, g);
      if (dcto && g.some(x => (x.cods && x.cods === cods) || parecidos(x.prod, prod))) { no('Tickets repetidos'); continue; }
      let v = corto(f[2], 400); if (v.length > 38 && !/^[\p{L} .]+$/u.test(v) || /[@\d]/.test(v)) v = '';
      const reg1 = { k, tienda, fecha, dcto, monto, tipo: /servicio/.test(plano(f[4])) || /11[67]\d{7}/.test(cods) ? 'Servicio' : 'Mercancía', prod, cods, vendedor: v, confianza: corto(f[10], 20), hora: r.slice(11, 19), registro: r.slice(0, 19).replace('T', ' '), idLocal: 'hist-' + huella([r, tienda, dcto, monto, prod].join('|')).slice(0, 24) };
      g.push(reg1); ventas.push(reg1);
    }
    // Lo que ya está en ERPNext (del bot, tablet o carga por foto) no se vuelve a cargar.
    let yaV = 0;
    if (ventas.length) {
      const fs = ventas.map(v => v.fecha).sort(), ex = await listaERP('Venta Liverpool', ['tienda', 'dcto', 'fecha', 'monto', 'id_local'], [['fecha', '>=', fs[0]], ['fecha', '<=', fs[fs.length - 1]]], LIM);
      const ids = new Set(ex.map(x => x.id_local)), n = {}; ex.filter(x => !/^hist-/.test(x.id_local || '')).forEach(x => { const k = [x.tienda, sinCeros(x.dcto), x.fecha, Math.round(x.monto * 100) / 100].join('|'); n[k] = (n[k] || 0) + 1; });
      ventas.forEach(v => { if (ids.has(v.idLocal)) v.ya = true; else if (n[v.k] > 0) { n[v.k]--; v.ya = true; } if (v.ya) yaV++; });
    }
    for (const f of (hs ? hs.filas.slice(1) : [])) {
      if (plano(f[17]) === 'prueba') { no('Hojas de prueba'); continue; }
      const tienda = await tiendaDe(f[17]), r = reg(f[0]).slice(0, 10);
      if (!tienda) { no('Hojas con tienda no reconocida'); continue; }
      const dcto = sinCeros(f[4]).slice(0, 40), cliente = corto(f[1], 120), nota = plano(cliente).split(' ')[0] || '';
      if (!dcto && !cliente) { no('Hojas sin Dcto ni cliente'); continue; }
      let fechas = (f[16] instanceof Date ? [f[16]] : String(f[16] == null ? '' : f[16]).split(',')).map(fechaDe).filter(x => x && x >= '2026-01-01' && x <= hoy);
      if (!fechas.length && r) fechas = [r]; // la foto se manda el día de la sesión
      let compra = fechaDe(f[3]); if (compra > hoy || compra < '2022-01-01') compra = '';
      new Set(fechas).forEach(fecha => {
        const clave = huella([tienda, dcto || plano(cliente), fecha, dcto ? '' : nota].join('|')); if (claves.has(clave)) { no('Sesiones repetidas (misma hoja y día)'); return; } claves.add(clave);
        const ses = Number(f[9]); sesiones.push({ tienda, fecha, dcto, fecha_compra: compra || null, cliente, servicio: corto(f[5], 120), sesiones_hoja: ses > 0 && ses < 100 ? ses : 0, monto: montoDe(f[6]) || 0, vendedor: corto(f[12], 80), facialista: corto(f[15], 80), lugar: corto(f[13], 40), confianza: corto(f[18], 20), clave });
      });
    }
    const yaS = new Set(sesiones.length ? (await listaERP('Sesion Liverpool', ['clave'], [], LIM)).map(x => x.clave) : []);
    sesiones.forEach(s => { s.ya = yaS.has(s.clave); });
    const nv = ventas.filter(v => !v.ya), ns = sesiones.filter(s => !s.ya);
    res.json({ ok: true, ventas: nv.map(({ k, ya, ...v }) => v), sesiones: ns.map(({ ya, ...s }) => s), fuera, resumen: { ventasNuevas: nv.length, montoNuevas: nv.reduce((s, v) => s + v.monto, 0), ventasYa: yaV, sesionesNuevas: ns.length, sesionesYa: sesiones.length - ns.length } });
  }, true);
  ruta('post', '/api/conciliacion/historial/guardar', async (req, res) => {
    const b = req.body || {}, filas = Array.isArray(b.filas) ? b.filas.slice(0, 50) : [], errores = []; let creadas = 0, repetidas = 0;
    if (b.tipo === 'ventas') {
      const ya = new Set(filas.length ? (await listaERP('Venta Liverpool', ['id_local'], [['id_local', 'in', filas.map(v => corto(v.idLocal, 60))]])).map(x => x.id_local) : []);
      await porPartes(filas, async (v) => {
        if (ya.has(v.idLocal)) { repetidas++; return; }
        try {
          if (!/^hist-/.test(v.idLocal || '') || !(Number(v.monto) > 0) || !fechaDe(v.fecha)) throw new Error('Datos incompletos');
          const emp = v.vendedor ? await voucher.buscarEmpleado(v.tienda, v.vendedor, '') : null;
          await erp(url('Venta Liverpool'), { method: 'POST', body: JSON.stringify({ tienda: v.tienda, fecha: v.fecha, hora: /^\d\d:\d\d:\d\d$/.test(v.hora || '') ? v.hora : '00:00:00', estado: 'Registrada', metodo: 'Foto del voucher', id_local: v.idLocal, monto: Number(v.monto), dcto: corto(v.dcto, 60), tipo: v.tipo === 'Servicio' ? 'Servicio' : 'Mercancía', vendedores: emp ? [{ empleado: emp.name, porcentaje: 100 }] : [], articulos: [], por_verificar: emp && v.dcto ? 0 : 1, nota_inventario: ['Pasada del historial del Google Sheet del bot', emp ? '' : 'Vendedor sin identificar: ' + (corto(v.vendedor, 80) || '—'), 'Sin artículos: no se descontó del inventario'].filter(Boolean).join(' · '), origen: 'Historial Sheet', registrado_en: corto(v.registro, 19) || fechaHoraMX(), ticket_productos: [corto(v.prod, 400), v.cods ? 'Códigos: ' + corto(v.cods, 200) : ''].filter(Boolean).join(' · '), lectura_confianza: corto(v.confianza, 20), vendedor_bot: corto(v.vendedor, 140) }) });
          creadas++;
        } catch (e) { errores.push(`${v.fecha} Dcto ${v.dcto}: ${e.message}`); }
      });
    } else if (b.tipo === 'sesiones') {
      const ya = new Set(filas.length ? (await listaERP('Sesion Liverpool', ['clave'], [['clave', 'in', filas.map(s => corto(s.clave, 40))]])).map(x => x.clave) : []);
      await porPartes(filas, async (s) => {
        if (ya.has(s.clave)) { repetidas++; return; }
        try { const c = {}; ['tienda', 'fecha', 'dcto', 'fecha_compra', 'cliente', 'servicio', 'sesiones_hoja', 'monto', 'vendedor', 'facialista', 'lugar', 'confianza', 'clave'].forEach(k => { c[k] = s[k]; }); await erp(url('Sesion Liverpool'), { method: 'POST', body: JSON.stringify(Object.assign(c, { origen: 'Hoja de servicio (bot)' })) }); creadas++; } catch (e) { errores.push(`${s.fecha} Dcto ${s.dcto}: ${e.message}`); }
      });
    } else throw errorU(400, 'Tipo inválido');
    res.json({ ok: true, creadas, repetidas, errores });
  }, true);
  return { ticketDe };
};
