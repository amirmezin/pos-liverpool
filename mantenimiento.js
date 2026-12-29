// ─────────────────────────────────────────────────────────────────────────
// Mantenimiento de tiendas, solo admin (página /admin → Tiendas):
//
//  GET  /api/admin/tienda?tienda=              qué hay guardado y si opera
//  GET  /api/admin/tienda/respaldo?tienda=     Excel con todo (sin fotos ni rostros)
//  POST /api/admin/tienda/autorizar            { tienda, clave, confirmacion, que, rostros }
//  POST /api/admin/tienda/paso                 { permiso, saltar } borra por tandas
//  POST /api/admin/tienda/operacion            { tienda, activa, clave }
//  GET  /api/admin/dispositivos                tablets autorizadas
//  POST /api/admin/dispositivos/baja           { ids }
//
// Un reinicio nunca toca usuarios, empleados, catálogo, precios ni tablets.
// Solo borra lo creado antes de autorizarlo y no corre en una tienda marcada
// "En operación". El inventario se cancela en ERPNext, no se borra.
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');
const TANDA = 20;

module.exports = function montarMantenimiento(app, d) {
  const { erp, listaERP, cache, fechaHoraMX, usuarios } = d;
  const enc = encodeURIComponent, url = (dt, n) => '/api/resource/' + enc(dt) + (n ? '/' + enc(n) : '');
  const errorU = (estado, m) => Object.assign(new Error(m), { estado, usuario: true });
  const LIM = { limit_page_length: '100000' };
  const DEL_BOT = ['WhatsApp', 'Historial Sheet', 'Carga manual'];
  function motivo(e) {
    try { const m = JSON.parse(e.cuerpo._server_messages).map(x => JSON.parse(x).message).join(' '); if (m) return m.replace(/<[^>]+>/g, '').slice(0, 200); } catch (x) { /* sin detalle */ }
    return String((e.cuerpo && e.cuerpo.exception) || e.message).replace(/<[^>]+>/g, '').slice(0, 200);
  }
  function ruta(metodo, r, fn) {
    app[metodo](r, usuarios.conSesion(true), async (req, res) => {
      try { await fn(req, res, req.usuarioPOS); } catch (e) {
        if (e.usuario) return res.status(e.estado).json({ error: e.message });
        console.error('[mantenimiento]', r, e.message); res.status(502).json({ error: 'ERPNext no respondió bien: ' + motivo(e) });
      }
    });
  }
  async function tiendaValida(t) {
    t = String(t || '').trim();
    if (!(await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).some(x => x.name === t)) throw errorU(400, 'Elige una tienda');
    return t;
  }
  async function estado(tienda) { try { return (await erp(url('Inventario Liverpool', tienda))).data; } catch (e) { if (e.estado === 404) return null; throw e; } }
  async function marcar(tienda, datos) {
    if (await estado(tienda)) await erp(url('Inventario Liverpool', tienda), { method: 'PUT', body: JSON.stringify(datos) });
    else await erp(url('Inventario Liverpool'), { method: 'POST', body: JSON.stringify(Object.assign({ tienda }, datos)) });
  }
  const almacenes = (t) => [`${t} - HYS`, `Merma ${t} - HYS`, `Tester ${t} - HYS`, `Tester nuevo ${t} - HYS`];

  // ── Qué se puede limpiar. El orden importa: primero lo que apunta a otros. ──
  const porTienda = (dt, campo) => (t, corte) => listaERP(dt, ['name'], [[campo || 'tienda', '=', t]].concat(corte ? [['creation', '<=', corte]] : []), LIM);
  const ventas = (delBot) => async (t, corte) => (await listaERP('Venta Liverpool', ['name', 'origen', 'entrada_inventario'], [['tienda', '=', t]].concat(corte ? [['creation', '<=', corte]] : []), LIM)).filter(v => DEL_BOT.includes(v.origen || '') === delBot);
  // Los de captura del POS; lo hecho directo en ERPNext no se toca.
  const DEL_POS = /^(Venta |Cortesía |Conteo de inventario|Recepción|Baja desde el POS|Tester abierto)/;
  async function movimientos(t, corte) {
    const pedir = (lado) => listaERP('Stock Entry', ['name', 'posting_date', 'posting_time', 'creation', 'remarks'], [['Stock Entry', 'docstatus', '=', 1], ['Stock Entry Detail', lado, 'in', almacenes(t)]].concat(corte ? [['Stock Entry', 'creation', '<=', corte]] : []), LIM);
    const m = new Map(); (await Promise.all([pedir('s_warehouse'), pedir('t_warehouse')])).flat().forEach(x => m.set(x.name, x));
    const sello = (x) => String(x.posting_date) + ' ' + String(x.posting_time || '').padStart(15, '0') + String(x.creation || '');
    return [...m.values()].filter(x => DEL_POS.test(String(x.remarks || '').replace(/<[^>]+>/g, '').trim())).sort((a, b) => sello(b).localeCompare(sello(a)) || b.name.localeCompare(a.name, 'es', { numeric: true }));
  }
  const cancelar = (n) => erp('/api/method/frappe.client.cancel', { method: 'POST', body: JSON.stringify({ doctype: 'Stock Entry', name: n }) });
  const borrar = (dt) => (x) => erp(url(dt, x.name), { method: 'DELETE' });
  // Al borrar una venta o cortesía, su salida de inventario también se cancela.
  const borrarConSalida = (dt) => async (x) => {
    if (x.entrada_inventario) {
      const s = await listaERP('Stock Entry', ['name'], [['Stock Entry', 'name', '=', x.entrada_inventario], ['Stock Entry', 'docstatus', '=', 1]]);
      if (s.length) await cancelar(x.entrada_inventario);
    }
    await borrar(dt)(x);
  };
  const QUE = [
    { id: 'facturas', dt: 'Factura Liverpool', nombre: 'Facturas cargadas', real: true, leer: porTienda('Factura Liverpool'), quitar: borrar('Factura Liverpool') },
    { id: 'sesiones', dt: 'Sesion Liverpool', nombre: 'Sesiones del historial del bot', real: true, leer: porTienda('Sesion Liverpool'), quitar: borrar('Sesion Liverpool') },
    { id: 'citas', dt: 'Cita Liverpool', nombre: 'Citas de la agenda', leer: porTienda('Cita Liverpool'), quitar: borrar('Cita Liverpool') },
    { id: 'inventario', dt: 'Stock Entry', nombre: 'Movimientos de inventario (queda en cero y sin conteo)', leer: movimientos, quitar: (x) => cancelar(x.name) },
    { id: 'cortesias', dt: 'Cortesia Liverpool', nombre: 'Cortesías', leer: (t, c) => listaERP('Cortesia Liverpool', ['name', 'entrada_inventario'], [['tienda', '=', t]].concat(c ? [['creation', '<=', c]] : []), LIM), quitar: borrarConSalida('Cortesia Liverpool') },
    { id: 'ventas', dt: 'Venta Liverpool', nombre: 'Ventas registradas en la tablet', leer: ventas(false), quitar: borrarConSalida('Venta Liverpool') },
    { id: 'ventas_bot', dt: 'Venta Liverpool', nombre: 'Tickets de WhatsApp, historial o subidos por foto', real: true, leer: ventas(true), quitar: borrarConSalida('Venta Liverpool') },
    { id: 'checkins', dt: 'Employee Checkin', nombre: 'Entradas y salidas del personal', leer: porTienda('Employee Checkin', 'custom_tienda'), quitar: borrar('Employee Checkin') },
    { id: 'intentos', dt: 'Intento Check in Liverpool', nombre: 'Intentos de check in con foto', leer: porTienda('Intento Check in Liverpool'), quitar: borrar('Intento Check in Liverpool') },
    { id: 'horarios', dt: 'Horario Liverpool', nombre: 'Horarios', leer: porTienda('Horario Liverpool'), quitar: borrar('Horario Liverpool') },
  ];
  async function rostrosDe(tienda) {
    const gente = await d.personalDeTienda(tienda), nom = Object.fromEntries(gente.map(p => [p.name, [p.first_name, p.last_name].filter(Boolean).join(' ') || p.employee_name]));
    const C = ['name', 'empleado', 'activo', 'muestras', 'fecha_registro', 'tienda'];
    const [a, b] = await Promise.all([listaERP('Rostro Liverpool', C, [['tienda', '=', tienda]], LIM), gente.length ? listaERP('Rostro Liverpool', C, [['empleado', 'in', Object.keys(nom)]], LIM) : []]);
    const m = new Map(); a.concat(b).forEach(r => m.set(r.name, r));
    const l = [...m.values()], faltan = l.map(r => r.empleado).filter(e => !nom[e]);
    if (faltan.length) (await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', faltan]])).forEach(e => { nom[e.name] = [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name; });
    return l.map(r => ({ id: r.name, nombre: nom[r.empleado] || r.empleado, fecha: String(r.fecha_registro || '').slice(0, 16), activo: !!Number(r.activo) && Number(r.muestras) > 0 }));
  }

  ruta('get', '/api/admin/tienda', async (req, res) => {
    const tienda = await tiendaValida(req.query.tienda);
    const [e, rostros, bins, ...listas] = await Promise.all([estado(tienda), rostrosDe(tienda), listaERP('Bin', ['item_code', 'actual_qty'], [['warehouse', 'in', almacenes(tienda)], ['actual_qty', '!=', 0]], LIM), ...QUE.map(q => q.leer(tienda))]);
    res.json({ tienda, enOperacion: !!(e && Number(e.en_operacion)), operacionDesde: e ? e.en_operacion_desde || '' : '', reiniciada: e && e.reiniciada_en ? { en: e.reiniciada_en, por: e.reiniciada_por || '' } : null,
      piezas: bins.reduce((s, b) => s + (Number(b.actual_qty) || 0), 0), que: QUE.map((q, i) => ({ id: q.id, nombre: q.nombre, real: !!q.real, n: listas[i].length })), rostros });
  });

  // ── Respaldo ────────────────────────────────────────────────────────────
  const respaldos = new Map(); // usuario|tienda → cuándo lo descargó
  const OCULTAR = /^(plantilla|firma_consentimiento|firma|_user_tags|_comments|_assign|_liked_by|_seen|idx|docstatus|owner|modified_by|parent.*|doctype)$/;
  ruta('get', '/api/admin/tienda/respaldo', async (req, res, u) => {
    const tienda = await tiendaValida(req.query.tienda), wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
    const hoja = (nombre, filas) => {
      const ws = wb.addWorksheet(nombre.slice(0, 31)), cols = [...new Set(filas.flatMap(f => Object.keys(f)))].filter(c => !OCULTAR.test(c));
      if (!cols.length) { ws.addRow(['Sin registros']); return; }
      ws.columns = cols.map(c => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) })); ws.getRow(1).font = { bold: true };
      filas.forEach(f => { const x = {}; cols.forEach(c => { const v = f[c]; x[c] = typeof v === 'string' ? v.slice(0, 32000) : v; }); ws.addRow(x); });
    };
    const f = [['tienda', '=', tienda]], todo = (dt, filtros) => listaERP(dt, ['*'], filtros || f, LIM);
    const hijo = (dt, tabla, campos) => listaERP(dt, ['name'].concat(campos.map(c => `${tabla}.${c} as ${c}`)), f, LIM).then(l => l.filter(x => campos.some(c => x[c] != null)));
    const se = async () => { const C = ['name', 'posting_date', 'posting_time', 'docstatus as estado', 'stock_entry_type', 'remarks', 'items.item_code as articulo', 'items.qty as cantidad', 'items.s_warehouse as sale_de', 'items.t_warehouse as entra_a', 'items.name as renglon']; const p = (lado) => listaERP('Stock Entry', C, [['Stock Entry Detail', lado, 'in', almacenes(tienda)]], LIM); const m = new Map(); (await Promise.all([p('s_warehouse'), p('t_warehouse')])).flat().forEach(x => m.set(x.renglon || x.name + x.articulo, x)); return [...m.values()]; };
    const partes = await Promise.all([
      todo('Venta Liverpool'), hijo('Venta Liverpool', 'vendedores', ['empleado', 'porcentaje']), hijo('Venta Liverpool', 'articulos', ['articulo', 'cantidad']), todo('Cortesia Liverpool'), hijo('Cortesia Liverpool', 'insumos', ['articulo', 'cantidad']), todo('Cita Liverpool'),
      todo('Employee Checkin', [['custom_tienda', '=', tienda]]), todo('Intento Check in Liverpool'), todo('Horario Liverpool'), hijo('Horario Liverpool', 'turnos', ['empleado', 'dia', 'entrada', 'salida', 'descanso']),
      se(), listaERP('Bin', ['item_code', 'warehouse', 'actual_qty'], [['warehouse', 'in', almacenes(tienda)]], LIM), todo('Factura Liverpool'), todo('Sesion Liverpool'),
    ]);
    ['Ventas', 'Ventas · vendedores', 'Ventas · artículos', 'Cortesías', 'Cortesías · insumos', 'Citas', 'Entradas y salidas', 'Intentos de check in', 'Horarios', 'Horarios · turnos', 'Movimientos inventario', 'Existencias', 'Facturas', 'Sesiones'].forEach((n, i) => hoja(n, partes[i]));
    const n = wb.addWorksheet('Notas'); n.columns = [{ width: 100 }];
    [`Respaldo de ${tienda} · ${fechaHoraMX()} · ${u.nombre}`, 'No incluye fotos, firmas ni rostros.', 'En Movimientos inventario: estado 1 = vigente, 2 = cancelado.'].forEach(t => n.addRow([t]));
    const b = await wb.xlsx.writeBuffer();
    respaldos.set(u.name + '|' + tienda, Date.now());
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.send(Buffer.from(b));
  });

  // ── Reinicio ────────────────────────────────────────────────────────────
  const sinEspacios = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  async function libre(tienda) { const e = await estado(tienda); if (e && Number(e.en_operacion)) throw errorU(423, `${tienda} está en operación. Quítale esa marca antes de reiniciarla.`); }
  ruta('post', '/api/admin/tienda/autorizar', async (req, res, u) => {
    const b = req.body || {}, tienda = await tiendaValida(b.tienda);
    await libre(tienda);
    const que = QUE.filter(q => Array.isArray(b.que) && b.que.includes(q.id)).map(q => q.id), suyos = new Set((await rostrosDe(tienda)).map(r => r.id));
    const rostros = (Array.isArray(b.rostros) ? b.rostros : []).map(String).filter(x => suyos.has(x));
    if (!que.length && !rostros.length) throw errorU(400, 'Marca al menos una cosa para borrar');
    if (Date.now() - (respaldos.get(u.name + '|' + tienda) || 0) > 60 * 60 * 1000) throw errorU(400, 'Descarga primero el respaldo de esta tienda');
    if (sinEspacios(b.confirmacion) !== sinEspacios(tienda)) throw errorU(400, `Escribe "${tienda}" para confirmar`);
    await usuarios.confirmarClave(u, b.clave, req.ip);
    console.log(`[reinicio] ${tienda} autorizado por ${u.usuario}: ${que.join(', ')} · rostros ${rostros.length}`);
    res.json({ ok: true, permiso: usuarios.permisoReinicio(u, { tienda, que, rostros, corte: fechaHoraMX() }) });
  });
  ruta('post', '/api/admin/tienda/paso', async (req, res, u) => {
    const p = usuarios.leerPermisoReinicio(u, (req.body || {}).permiso);
    if (!p) throw errorU(401, 'El permiso venció. Vuelve a confirmar.');
    await libre(p.tienda);
    const saltar = new Set((Array.isArray(req.body.saltar) ? req.body.saltar : []).map(String)), errores = [];
    for (const q of QUE.filter(x => p.que.includes(x.id))) {
      const lista = (await q.leer(p.tienda, p.corte)).filter(x => !saltar.has(q.id + ':' + x.name));
      if (!lista.length) continue;
      let hechos = 0;
      // Uno por uno: el inventario debe cancelarse del más nuevo al más viejo.
      for (const x of lista.slice(0, TANDA)) {
        try { await q.quitar(x); hechos++; } catch (e) { if (e.estado === 404) { hechos++; continue; } errores.push({ id: q.id + ':' + x.name, error: `${x.name}: ${motivo(e)}` }); }
      }
      return res.json({ ok: true, fin: false, id: q.id, nombre: q.nombre, hechos, faltan: lista.length - Math.min(TANDA, lista.length), errores });
    }
    let hechos = 0;
    for (const r of p.rostros.filter(x => !saltar.has('rostros:' + x))) { try { await erp(url('Rostro Liverpool', r), { method: 'DELETE' }); hechos++; } catch (e) { if (e.estado !== 404) errores.push({ id: 'rostros:' + r, error: `Rostro de ${r}: ${motivo(e)}` }); } }
    const datos = { reiniciada_en: p.corte, reiniciada_por: u.nombre };
    if (p.que.includes('inventario')) Object.assign(datos, { bloqueado: 0, ultimo_conteo: null, confirmado_por: '', desbloqueado_por: '', resumen: '' });
    await marcar(p.tienda, datos);
    cache.clear();
    const quedan = (await listaERP('Bin', ['item_code', 'warehouse', 'actual_qty'], [['warehouse', 'in', almacenes(p.tienda)], ['actual_qty', '!=', 0]], LIM)).reduce((s, b) => s + Math.abs(Number(b.actual_qty) || 0), 0);
    console.log(`[reinicio] ${p.tienda} terminado por ${u.usuario} · quedan ${quedan} piezas`);
    res.json({ ok: true, fin: true, id: 'rostros', nombre: 'Rostros', hechos, errores, piezas: p.que.includes('inventario') ? quedan : null });
  });
  ruta('post', '/api/admin/tienda/operacion', async (req, res, u) => {
    const b = req.body || {}, tienda = await tiendaValida(b.tienda);
    if (!b.activa) await usuarios.confirmarClave(u, b.clave, req.ip); // quitar el seguro pide contraseña
    await marcar(tienda, { en_operacion: b.activa ? 1 : 0, en_operacion_desde: `${fechaHoraMX().slice(0, 16)} · ${u.nombre}` });
    res.json({ ok: true });
  });

  // ── Tablets autorizadas ─────────────────────────────────────────────────
  ruta('get', '/api/admin/dispositivos', async (req, res) => {
    const l = await listaERP('Dispositivo POS Liverpool', ['name', 'tienda', 'fecha_alta', 'ultimo_uso', 'descripcion', 'autorizado_por'], [['activo', '=', 1]], LIM);
    const ids = [...new Set(l.map(x => x.autorizado_por).filter(Boolean))], nom = {};
    if (ids.length) (await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', ids]])).forEach(e => { nom[e.name] = [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name; });
    const s = (x) => String(x || '').slice(0, 16);
    res.json({ dispositivos: l.map(x => ({ id: x.name, tienda: x.tienda, alta: s(x.fecha_alta), uso: s(x.ultimo_uso), descripcion: x.descripcion || '', autorizo: nom[x.autorizado_por] || '' })).sort((a, b) => a.tienda.localeCompare(b.tienda) || (b.uso || b.alta).localeCompare(a.uso || a.alta)) });
  });
  ruta('post', '/api/admin/dispositivos/baja', async (req, res) => {
    const ids = (Array.isArray((req.body || {}).ids) ? req.body.ids : []).map(String).slice(0, 100);
    if (!ids.length) throw errorU(400, 'Marca al menos una tablet');
    for (const id of ids) { await erp(url('Dispositivo POS Liverpool', id), { method: 'PUT', body: JSON.stringify({ activo: 0 }) }); cache.delete('disp:' + id); }
    res.json({ ok: true, bajas: ids.length });
  });
};
