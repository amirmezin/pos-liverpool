// ─────────────────────────────────────────────────────────────────────────
// Reportes de ventas Liverpool (ERPNext → Excel).
//
//  Desde la compu:   /reportes  (página) con la clave REPORTES_LLAVE
//  Desde la tablet:  botón "Reportes" en Ventas, con PIN de gerente
//                    (solo ve su tienda)
//
//  GET  /api/reportes/ventas?desde&hasta&tienda&formato=json|xlsx
//       + llave=REPORTES_LLAVE  ó  token=<del PIN de gerente>
//  POST /api/reportes/token   { pin }  (tablet autorizada) → token de 30 min
//  GET  /api/reportes/tiendas?llave=…
//
// El Excel trae: Resumen, Por día y tienda, Por vendedor, Detalle, Revisar
// y Canceladas. Los totales de las hojas de resumen son fórmulas sobre la
// hoja Detalle, así que siempre cuadran con los tickets.
// ─────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');
const ExcelJS = require('exceljs');

const CAMPOS_BASE = ['name', 'facialistas', 'tienda', 'fecha', 'hora', 'tipo', 'monto', 'dcto', 'estado', 'metodo', 'por_verificar',
  'id_local', 'nota_inventario', 'motivo_cancelacion', 'cancelada_por', 'creation'];
const CAMPOS_TICKET = ['origen', 'ticket_term', 'ticket_tda', 'ticket_vend', 'ticket_productos', 'lectura_confianza',
  'lectura_notas', 'vendedor_bot', 'registrado_en', 'revisado_en', 'revisado_por'];

module.exports = function montarReportes(app, d) {
  const { erp, listaERP, conCache, fechaHoraMX, validarPIN } = d;
  const hoyMX = () => fechaHoraMX().slice(0, 10);
  const secreto = crypto.createHash('sha256').update(String(process.env.ERPNEXT_API_SECRET || 'pos') + '|reportes').digest();

  // ── Acceso ────────────────────────────────────────────────────────────
  // Se limpian espacios y comillas: al pegar la clave en Railway es fácil que se cuelen.
  const limpiarClave = (x) => String(x || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  function llaveCompu(dada) {
    const esperada = limpiarClave(process.env.REPORTES_LLAVE);
    dada = limpiarClave(dada);
    return esperada.length >= 8 && esperada.length === dada.length && crypto.timingSafeEqual(Buffer.from(esperada), Buffer.from(dada));
  }
  function firmar(datos) {
    const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
    return cuerpo + '.' + crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url').slice(0, 32);
  }
  function leerToken(t) {
    const [cuerpo, firma] = String(t || '').split('.');
    if (!cuerpo || !firma) return null;
    const ok = crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url').slice(0, 32);
    if (ok.length !== firma.length || !crypto.timingSafeEqual(Buffer.from(ok), Buffer.from(firma))) return null;
    try { const x = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()); return x.vence > Date.now() ? x : null; } catch (e) { return null; }
  }
  // Regresa { tiendaFija } (tablet: solo su tienda), { tiendas: [...] }
  // (gerente con sesión: solo las suyas) o { todas: true } (compu o admin);
  // null si no hay permiso.
  async function permiso(req) {
    if (llaveCompu(req.query.llave)) return { todas: true, quien: 'Compu (clave de reportes)' };
    const t = leerToken(req.query.token);
    if (t) return { tiendaFija: t.tienda, quien: t.gerente };
    if (d.usuarios && req.query.sesion) {
      const u = await d.usuarios.sesion(req).catch(() => null);
      if (u) return u.rol === 'Admin' ? { todas: true, quien: u.nombre } : { tiendas: u.tiendas, quien: u.nombre };
    }
    return null;
  }

  app.post('/api/reportes/token', async (req, res) => {
    try {
      if (!req.tienda) return res.status(401).json({ error: 'Esta tablet no está autorizada' });
      const g = await validarPIN(req.body && req.body.pin, req.ip, req.tienda);
      if (!g) return res.status(401).json({ error: 'PIN incorrecto' });
      res.json({ ok: true, token: firmar({ tienda: req.tienda, gerente: g.nombre, vence: Date.now() + 30 * 60 * 1000 }), gerente: g, tienda: req.tienda });
    } catch (e) { res.status(e.estado || 500).json({ error: e.message }); }
  });

  app.get('/api/reportes/tiendas', async (req, res) => {
    const p = await permiso(req);
    if (!p) return res.status(401).json({ error: 'Clave incorrecta' });
    try {
      if (p.tiendaFija) return res.json({ tiendas: [p.tiendaFija] });
      if (p.tiendas) return res.json({ tiendas: p.tiendas.slice().sort() });
      const t = await conCache('tiendas', 5 * 60 * 1000, () => listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']]));
      res.json({ admin: true, tiendas: t.map(x => x.name).sort() });
    } catch (e) { res.status(502).json({ error: e.message }); }
  });

  // ── Datos ─────────────────────────────────────────────────────────────
  let conCamposTicket = null; // se descubre la primera vez
  async function leerVentas(desde, hasta, tienda) {
    const filtros = [['fecha', '>=', desde], ['fecha', '<=', hasta]];
    if (Array.isArray(tienda)) filtros.push(['tienda', 'in', tienda.length ? tienda : ['—']]);
    else if (tienda) filtros.push(['tienda', '=', tienda]);
    const hijos = ['vendedores.empleado as vend_emp', 'vendedores.porcentaje as vend_pct'];
    const pedir = (extra) => listaERP('Venta Liverpool', CAMPOS_BASE.concat(extra, hijos), filtros, { order_by: 'fecha asc, hora asc', limit_page_length: '100000' });
    let filas;
    if (conCamposTicket !== false) {
      try { filas = await pedir(CAMPOS_TICKET); conCamposTicket = true; }
      catch (e) { if (conCamposTicket === true) throw e; conCamposTicket = false; console.warn('[reportes] Venta Liverpool aún no tiene los campos del ticket:', e.message); }
    }
    if (!filas) filas = await pedir([]);
    const mapa = new Map();
    for (const f of filas) {
      if (!mapa.has(f.name)) mapa.set(f.name, Object.assign({}, f, { vendedores: [] }));
      if (f.vend_emp) mapa.get(f.name).vendedores.push({ id: f.vend_emp, pct: Number(f.vend_pct) || 0 });
    }
    const ventas = [...mapa.values()];
    // Nombres de los vendedores
    ventas.forEach(v => { v.colaboraron = String(v.facialistas || '').split(',').map(x => x.trim()).filter(Boolean).map(id => ({ id })); });
    const ids = [...new Set(ventas.flatMap(v => v.vendedores.concat(v.colaboraron).map(x => x.id)))];
    const nombres = {};
    for (let i = 0; i < ids.length; i += 100) {
      const emp = await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', ids.slice(i, i + 100)]]);
      emp.forEach(e => { nombres[e.name] = [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name || e.name; });
    }
    ventas.forEach(v => v.vendedores.concat(v.colaboraron).forEach(x => { x.nombre = nombres[x.id] || x.id; }));
    return ventas;
  }

  const sinCeros = (x) => String(x || '').trim().replace(/^0+(?=\d)/, '');
  const origenDe = (v) => v.origen || (/^wa-/.test(v.id_local || '') ? 'WhatsApp' : /^hoja-/.test(v.id_local || '') ? 'Historial Sheet' : 'Tablet');
  const nombreVend = (v) => v.vendedores.length ? v.vendedores.map(x => x.nombre + (v.vendedores.length > 1 ? ` (${x.pct}%)` : '')).join(', ') : (v.vendedor_bot ? v.vendedor_bot + ' (sin identificar)' : '');

  // Qué revisar en cada venta: lo que puede hacer que el reporte no cuadre.
  function problemas(v, repetidos) {
    const p = [];
    if (!(Number(v.monto) > 0)) p.push('Sin monto');
    // Ya la vio una persona con el ticket enfrente (revision.js).
    if (v.revisado_en && !Number(v.por_verificar)) return p;
    if (!v.dcto) p.push('Sin No. de Docto');
    if (repetidos.has(v.name)) p.push('Docto repetido en la misma tienda y fecha');
    if (!v.vendedores.length) p.push('Sin vendedor identificado');
    else { const s = v.vendedores.reduce((a, x) => a + x.pct, 0); if (Math.abs(s - 100) > 0.5) p.push(`Reparto de vendedores suma ${s}%`); }
    if (v.lectura_confianza && v.lectura_confianza !== 'alta') p.push(`Lectura con confianza ${v.lectura_confianza}`);
    if (/Sin fecha en el ticket/i.test((v.lectura_notas || '') + (v.nota_inventario || ''))) p.push('El ticket no traía fecha');
    if (Number(v.por_verificar)) p.push('Marcada por verificar');
    return p;
  }

  function armar(ventas) {
    const activas = ventas.filter(v => v.estado !== 'Cancelada');
    const canceladas = ventas.filter(v => v.estado === 'Cancelada');
    const grupos = new Map();
    activas.forEach(v => { if (!v.dcto) return; const k = [v.tienda, sinCeros(v.dcto), v.fecha].join('|'); (grupos.get(k) || grupos.set(k, []).get(k)).push(v.name); });
    const repetidos = new Set([...grupos.values()].filter(x => x.length > 1).flat());
    activas.forEach(v => { v.problemas = problemas(v, repetidos); });
    const total = activas.reduce((s, v) => s + (Number(v.monto) || 0), 0);
    const merc = activas.filter(v => v.tipo !== 'Servicio').reduce((s, v) => s + (Number(v.monto) || 0), 0);
    const porDia = {};
    activas.forEach(v => {
      const k = v.fecha + '|' + v.tienda;
      porDia[k] = porDia[k] || { fecha: v.fecha, tienda: v.tienda, tickets: 0, mercancia: 0, servicio: 0, total: 0 };
      const x = porDia[k]; x.tickets++; x.total += Number(v.monto) || 0; v.tipo === 'Servicio' ? (x.servicio += Number(v.monto) || 0) : (x.mercancia += Number(v.monto) || 0);
    });
    const porVend = {};
    activas.forEach(v => {
      const lista = v.vendedores.length ? v.vendedores : [{ id: '', nombre: '(sin vendedor identificado)', pct: 100 }];
      lista.forEach(x => {
        const k = x.id || x.nombre;
        porVend[k] = porVend[k] || { vendedor: x.nombre, tickets: 0, monto: 0 };
        porVend[k].tickets += 1 / lista.length; porVend[k].monto += (Number(v.monto) || 0) * (x.pct / 100);
      });
    });
    // En cuántas ventas colaboró cada facialista. El monto es el de esas ventas
    // completas, solo de referencia: la venta sigue siendo del vendedor.
    const porFac = {};
    activas.forEach(v => v.colaboraron.forEach(x => { const f = porFac[x.id] = porFac[x.id] || { id: x.id, facialista: x.nombre, ventas: 0, productos: 0, servicios: 0, monto: 0 }; f.ventas++; v.tipo === 'Servicio' ? f.servicios++ : f.productos++; f.monto += Number(v.monto) || 0; }));
    return {
      activas, canceladas, porFacialista: Object.values(porFac).sort((a, b) => b.ventas - a.ventas || b.monto - a.monto),
      resumen: {
        tickets: activas.length, total, mercancia: merc, servicio: total - merc,
        promedio: activas.length ? total / activas.length : 0,
        canceladas: canceladas.length, montoCanceladas: canceladas.reduce((s, v) => s + (Number(v.monto) || 0), 0),
        porRevisar: activas.filter(v => v.problemas.length).length,
        repetidos: repetidos.size,
      },
      porDia: Object.values(porDia).sort((a, b) => (a.fecha + a.tienda).localeCompare(b.fecha + b.tienda)),
      porVendedor: Object.values(porVend).sort((a, b) => b.monto - a.monto),
    };
  }

  // ── Excel ─────────────────────────────────────────────────────────────
  const MONEDA = '"$"#,##0.00';
  function encabezado(ws, columnas) {
    ws.columns = columnas.map(c => ({ header: c[0], key: c[1], width: c[2] || 14, style: c[3] ? { numFmt: c[3] } : undefined }));
    const r = ws.getRow(1);
    r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE10098' } };
    r.alignment = { vertical: 'middle', wrapText: true };
    r.height = 30;
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  }

  async function excel(datos, filtros) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'POS Liverpool';
    wb.created = new Date();
    const { activas, canceladas, resumen } = datos;
    const n = activas.length;
    const rango = (col) => `Detalle!$${col}$2:$${col}$${Math.max(n + 1, 2)}`;

    // Resumen
    const r = wb.addWorksheet('Resumen', { properties: { tabColor: { argb: 'FFE10098' } } });
    r.columns = [{ width: 38 }, { width: 20 }];
    const fila = (a, b, fmt) => { const x = r.addRow([a, b]); if (fmt) x.getCell(2).numFmt = fmt; return x; };
    r.addRow(['Reporte de ventas — Liverpool']).font = { bold: true, size: 15 };
    fila('Periodo', `${filtros.desde} a ${filtros.hasta}`);
    fila('Tienda', filtros.tienda || 'Todas');
    fila('Generado', fechaHoraMX() + ' (hora del centro)');
    r.addRow([]);
    fila('Tickets', { formula: `COUNTA(${rango('A')})`, result: n });
    // Totales como fórmulas sobre la hoja Detalle: siempre cuadran con los tickets.
    fila('Venta total', { formula: `SUM(${rango('M')})`, result: resumen.total }, MONEDA).font = { bold: true };
    fila('Productos (SECC 706)', { formula: `SUMIFS(${rango('M')},${rango('J')},"Producto")`, result: resumen.mercancia }, MONEDA);
    fila('Servicio (SECC 708)', { formula: `SUMIFS(${rango('M')},${rango('J')},"Servicio")`, result: resumen.servicio }, MONEDA);
    fila('Ticket promedio', { formula: `IFERROR(B7/B6,0)`, result: resumen.promedio }, MONEDA);
    r.addRow([]);
    fila('Tickets por revisar (ver hoja Revisar)', resumen.porRevisar);
    fila('Tickets con Docto repetido', resumen.repetidos);
    fila('Canceladas (no suman)', resumen.canceladas);
    fila('Monto cancelado', resumen.montoCanceladas, MONEDA);
    r.addRow([]);
    r.addRow(['Las cifras salen de los tickets registrados (tablet y WhatsApp). Las canceladas no suman. Los totales son fórmulas sobre la hoja Detalle.']).font = { italic: true, color: { argb: 'FF666666' } };

    // Por día y tienda (fórmulas SUMIFS sobre Detalle)
    const pd = wb.addWorksheet('Por día y tienda');
    encabezado(pd, [['Fecha', 'fecha', 12], ['Tienda', 'tienda', 24], ['Tickets', 'tickets', 10], ['Productos', 'mercancia', 16, MONEDA], ['Servicio', 'servicio', 16, MONEDA], ['Total', 'total', 16, MONEDA]]);
    datos.porDia.forEach((x, i) => {
      const row = i + 2;
      pd.addRow({
        fecha: x.fecha, tienda: x.tienda,
        tickets: { formula: `COUNTIFS(${rango('B')},A${row},${rango('D')},B${row})`, result: x.tickets },
        mercancia: { formula: `SUMIFS(${rango('M')},${rango('B')},A${row},${rango('D')},B${row},${rango('J')},"Producto")`, result: x.mercancia },
        servicio: { formula: `SUMIFS(${rango('M')},${rango('B')},A${row},${rango('D')},B${row},${rango('J')},"Servicio")`, result: x.servicio },
        total: { formula: `D${row}+E${row}`, result: x.total },
      });
    });
    const ult = datos.porDia.length + 1;
    const tot = pd.addRow({ fecha: 'TOTAL', tickets: { formula: `SUM(C2:C${ult})`, result: n }, mercancia: { formula: `SUM(D2:D${ult})`, result: resumen.mercancia }, servicio: { formula: `SUM(E2:E${ult})`, result: resumen.servicio }, total: { formula: `SUM(F2:F${ult})`, result: resumen.total } });
    tot.font = { bold: true };

    // Por vendedor
    const pv = wb.addWorksheet('Por vendedor');
    encabezado(pv, [['Vendedor', 'vendedor', 34], ['Tickets', 'tickets', 10, '0.##'], ['Monto', 'monto', 16, MONEDA]]);
    datos.porVendedor.forEach(x => pv.addRow(x));
    const uv = datos.porVendedor.length + 1;
    pv.addRow({ vendedor: 'TOTAL', tickets: { formula: `SUM(B2:B${uv})`, result: n }, monto: { formula: `SUM(C2:C${uv})`, result: resumen.total } }).font = { bold: true };
    pv.addRow([]);
    pv.addRow(['Si una venta se dividió entre vendedores, el monto se reparte según su porcentaje.']).font = { italic: true, color: { argb: 'FF666666' } };

    // Colaboraciones de facialistas (solo cantidad, sin porcentaje)
    const cf = wb.addWorksheet('Colaboraciones');
    encabezado(cf, [['Facialista', 'facialista', 34], ['Ventas en que colaboró', 'ventas', 14], ['De producto', 'productos', 12], ['De servicio', 'servicios', 12], ['Monto de esas ventas', 'monto', 18, MONEDA]]);
    datos.porFacialista.forEach(x => cf.addRow(x));
    cf.addRow([]); cf.addRow([datos.porFacialista.length ? 'Solo se anota la colaboración: el monto completo sigue siendo del vendedor.' : 'Sin colaboraciones en este periodo.']).font = { italic: true, color: { argb: 'FF666666' } };
    const cd = wb.addWorksheet('Colaboraciones detalle');
    encabezado(cd, [['Fecha', 'fecha', 12], ['Tienda', 'tienda', 24], ['Docto', 'dcto', 10], ['Folio', 'folio', 16], ['Facialista', 'facialista', 34], ['Vendedor(es)', 'vendedor', 34], ['Tipo', 'tipo', 12], ['Productos / servicios', 'productos', 40], ['Monto de la venta', 'monto', 16, MONEDA]]);
    activas.forEach(v => v.colaboraron.forEach(x => cd.addRow({ fecha: v.fecha, tienda: v.tienda, dcto: v.dcto || '', folio: v.name, facialista: x.nombre, vendedor: nombreVend(v), tipo: v.tipo === 'Mercancía' ? 'Producto' : v.tipo, productos: v.ticket_productos || '', monto: Number(v.monto) || 0 })));

    // Detalle (columnas fijas: las fórmulas de arriba dependen de B, D, F, J y M)
    const det = wb.addWorksheet('Detalle');
    const COLS = [['Folio', 'name', 16], ['Fecha', 'fecha', 12], ['Hora', 'hora', 9], ['Tienda', 'tienda', 22], ['TERM', 'term', 8],
      ['Docto', 'dcto', 10], ['TDA', 'tda', 8], ['VEND Liverpool', 'vend', 14], ['Origen', 'origen', 14], ['Tipo', 'tipo', 12],
      ['Productos / servicios del ticket', 'productos', 40], ['Vendedor(es)', 'vendedor', 30], ['Monto', 'monto', 14, MONEDA],
      ['Confianza de lectura', 'confianza', 12], ['Por verificar', 'verificar', 11], ['A revisar', 'revisar', 40], ['Notas', 'notas', 50], ['Facialista que colaboró', 'colaboro', 34]];
    encabezado(det, COLS);
    activas.forEach(v => {
      const row = det.addRow({
        name: v.name, fecha: v.fecha, hora: String(v.hora || '').slice(0, 5), tienda: v.tienda, term: v.ticket_term || '',
        dcto: v.dcto || '', tda: v.ticket_tda || '', vend: v.ticket_vend || '', origen: origenDe(v), tipo: v.tipo === 'Mercancía' ? 'Producto' : v.tipo,
        productos: v.ticket_productos || '', vendedor: nombreVend(v), monto: Number(v.monto) || 0,
        confianza: v.lectura_confianza || '', verificar: Number(v.por_verificar) ? 'Sí' : '', revisar: v.problemas.join(' · '),
        notas: [v.lectura_notas, v.nota_inventario].filter(Boolean).join(' · '), colaboro: v.colaboraron.map(x => x.nombre).join(', '),
      });
      if (v.problemas.length) row.getCell('revisar').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    });
    det.addRow({ name: 'TOTAL', monto: { formula: `SUM(M2:M${n + 1})`, result: resumen.total } }).font = { bold: true };

    // Revisar
    const rv = wb.addWorksheet('Revisar', { properties: { tabColor: { argb: 'FFF5A623' } } });
    encabezado(rv, [['Folio', 'name', 16], ['Fecha', 'fecha', 12], ['Tienda', 'tienda', 22], ['Docto', 'dcto', 10], ['Monto', 'monto', 14, MONEDA], ['Vendedor(es)', 'vendedor', 30], ['Qué revisar', 'revisar', 60]]);
    activas.filter(v => v.problemas.length).forEach(v => rv.addRow({ name: v.name, fecha: v.fecha, tienda: v.tienda, dcto: v.dcto || '', monto: Number(v.monto) || 0, vendedor: nombreVend(v), revisar: v.problemas.join(' · ') }));
    if (!resumen.porRevisar) rv.addRow({ name: 'Nada que revisar en este periodo.' });

    // Canceladas
    const cn = wb.addWorksheet('Canceladas');
    encabezado(cn, [['Folio', 'name', 16], ['Fecha', 'fecha', 12], ['Tienda', 'tienda', 22], ['Docto', 'dcto', 10], ['Monto', 'monto', 14, MONEDA], ['Autorizó', 'autorizo', 18], ['Motivo', 'motivo', 50]]);
    canceladas.forEach(v => cn.addRow({ name: v.name, fecha: v.fecha, tienda: v.tienda, dcto: v.dcto || '', monto: Number(v.monto) || 0, autorizo: v.cancelada_por || '', motivo: v.motivo_cancelacion || '' }));

    return wb.xlsx.writeBuffer();
  }

  // ── Endpoint ──────────────────────────────────────────────────────────
  app.get('/api/reportes/ventas', async (req, res) => {
    const p = await permiso(req);
    if (!p) return res.status(401).json({ error: 'Clave o PIN vencido. Vuelve a entrar.' });
    if (!d.ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
    const fecha = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : '';
    const hasta = fecha(req.query.hasta) || hoyMX();
    const desde = fecha(req.query.desde) || hasta.slice(0, 8) + '01';
    if (desde > hasta) return res.status(400).json({ error: 'La fecha inicial es mayor que la final' });
    let tienda = p.tiendaFija || String(req.query.tienda || '').trim();
    if (p.tiendas) {
      if (tienda && !p.tiendas.includes(tienda)) return res.status(403).json({ error: 'No tienes asignada esa tienda' });
      if (!tienda) tienda = p.tiendas.length === 1 ? p.tiendas[0] : p.tiendas.slice();
    }
    try {
      const datos = armar(await leerVentas(desde, hasta, tienda));
      const etiqueta = Array.isArray(tienda) ? tienda.join(', ') : tienda;
      const filtros = { desde, hasta, tienda: etiqueta };
      console.log(`[reportes] ${p.quien}: ${desde}..${hasta} ${etiqueta || 'todas'} → ${datos.activas.length} tickets, ${req.query.formato || 'json'}`);
      if (req.query.formato === 'xlsx') {
        const buf = await excel(datos, filtros);
        const nombre = `Ventas Liverpool ${tienda && !Array.isArray(tienda) ? tienda.replace(/^Liverpool /, '') + ' ' : ''}${desde} a ${hasta}.xlsx`;
        res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.set('Content-Disposition', `attachment; filename="ventas.xlsx"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
        return res.send(Buffer.from(buf));
      }
      // Solo el Dashboard pide la lista completa (la tablet no la necesita).
      const extra = {};
      if (req.query.detalle) extra.tickets = datos.activas.concat(datos.canceladas).map(v => ({ folio: v.name, fecha: v.fecha, hora: String(v.hora || '').padStart(8, '0').slice(0, 5), tienda: v.tienda, dcto: v.dcto || '', tipo: v.tipo === 'Mercancía' ? 'Producto' : v.tipo, monto: Number(v.monto) || 0, vendedor: nombreVend(v), colaboraron: v.colaboraron, productos: v.ticket_productos || '', origen: origenDe(v), cancelada: v.estado === 'Cancelada', motivo: v.motivo_cancelacion || '', revisar: v.problemas || [] })).sort((a, b) => (b.fecha + b.hora + b.folio).localeCompare(a.fecha + a.hora + a.folio));
      res.json({
        ok: true, ...extra, filtros, camposTicket: conCamposTicket !== false, resumen: Object.assign({ revisados: datos.activas.filter(v => v.revisado_en).length }, datos.resumen), porDia: datos.porDia, porVendedor: datos.porVendedor, porFacialista: datos.porFacialista,
        revisar: datos.activas.filter(v => v.problemas.length).map(v => ({ folio: v.name, fecha: v.fecha, tienda: v.tienda, dcto: v.dcto, monto: Number(v.monto) || 0, vendedor: nombreVend(v), revisar: v.problemas })),
      });
    } catch (e) {
      console.error('[reportes]', e.message);
      res.status(502).json({ error: 'No se pudo leer ERPNext: ' + e.message });
    }
  });

  return { armar, excel, llaveCompu, permiso, encabezado };
};
