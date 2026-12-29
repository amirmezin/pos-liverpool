// ─────────────────────────────────────────────────────────────────────────
// Reportes de movimientos de inventario y de asistencia.
//
//  GET /api/reportes/movimientos?desde&hasta&tienda&formato=json|xlsx
//  GET /api/reportes/asistencia?desde&hasta&tienda&formato=json|xlsx
//      + llave | token | sesion  (mismo acceso que los reportes de ventas)
//
// Los movimientos salen de las entradas de inventario (Stock Entry) de los
// almacenes de Liverpool: también aparece lo que alguien mueva directamente
// en ERPNext. El tipo se deduce de la nota que escribe el POS al moverlos.
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');
// Desde este día se registran salidas; antes no se marca "Sin salida".
const INICIO_SALIDAS = process.env.INICIO_SALIDAS || '2026-12-22';

module.exports = function montarMovimientos(app, d) {
  const { listaERP, conCache, fechaHoraMX, reportes } = d;
  const hoyMX = () => fechaHoraMX().slice(0, 10);
  const limpio = (x) => String(x || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const enLotes = async (lista, n, fn) => { const r = []; for (let i = 0; i < lista.length; i += n) r.push(...await fn(lista.slice(i, i + n))); return r; };

  async function nombresEmpleados(ids) {
    const filas = await enLotes([...new Set(ids.filter(Boolean))], 100, (l) => listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', l]]));
    return Object.fromEntries(filas.map(e => [e.name, [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name || e.name]));
  }
  async function tiendasPermitidas(p, pedida) {
    if (p.tiendaFija) return [p.tiendaFija];
    if (p.tiendas) {
      if (pedida && !p.tiendas.includes(pedida)) { const e = new Error('No tienes asignada esa tienda'); e.estado = 403; throw e; }
      return pedida ? [pedida] : p.tiendas.slice();
    }
    const todas = (await conCache('tiendas', 5 * 60 * 1000, () => listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']]))).map(x => x.name).sort();
    if (pedida && !todas.includes(pedida)) { const e = new Error('No existe esa tienda'); e.estado = 400; throw e; }
    return pedida ? [pedida] : todas;
  }

  // ── Movimientos ───────────────────────────────────────────────────────
  // Lee la nota del POS: qué fue, quién y por qué.
  function interpretar(nota, m) {
    const dato = (k) => { const x = new RegExp(k + ':\\s*([^·]+)').exec(nota); return x ? x[1].trim() : ''; };
    let x;
    if ((x = /^Venta (\S+)/.exec(nota))) { const dc = /Dcto ([^·]+)/.exec(nota); return { tipo: 'Venta', venta: x[1], detalle: dc && dc[1].trim() !== '—' ? 'Dcto ' + dc[1].trim() : 'Sin Dcto' }; }
    if ((x = /^Cortesía (\S+)/.exec(nota))) return { tipo: 'Cortesía', cortesia: x[1], detalle: 'Insumo usado en cortesía' };
    if (/^Conteo de inventario/.test(nota)) return { tipo: 'Ajuste por conteo', detalle: m.cambio > 0 ? 'Había más de lo registrado' : 'Había menos de lo registrado', quien: dato('Registró') || dato('Autorizó') };
    if (/^Recepción/.test(nota)) return { tipo: 'Recepción', detalle: 'Llegó de almacén' + (m.enTester || m.enTesterNuevo ? ' · como tester' : m.enMerma ? ' · directo a merma' : ''), quien: dato('Registró') };
    if (/^Tester abierto/.test(nota)) return { tipo: 'Abrió tester', detalle: 'De nuevo a en uso', quien: dato('Registró') };
    if (/^Baja desde el POS/.test(nota)) return { tipo: m.destino === 'merma' ? 'Pasó a merma' : m.destino === 'tester' ? 'Pasó a tester' : 'Baja definitiva', detalle: dato('Motivo'), quien: dato('Autorizó') };
    return { tipo: 'Hecho en ERPNext', detalle: nota.slice(0, 160) || 'Movimiento directo en ERPNext' };
  }

  async function leerMovimientos(desde, hasta, tiendas) {
    const de = {}; // almacén → { tienda, zona }
    tiendas.forEach(t => { de[`${t} - HYS`] = { tienda: t, zona: 'enTienda' }; de[`Merma ${t} - HYS`] = { tienda: t, zona: 'enMerma' }; de[`Tester ${t} - HYS`] = { tienda: t, zona: 'enTester' }; de[`Tester nuevo ${t} - HYS`] = { tienda: t, zona: 'enTesterNuevo' }; });
    const almacenes = Object.keys(de);
    const campos = ['name', 'posting_date', 'posting_time', 'docstatus', 'remarks', 'modified', 'owner', 'items.name as renglon', 'items.item_code as articulo', 'items.item_name as nombre', 'items.qty as cantidad', 'items.s_warehouse as sale', 'items.t_warehouse as entra'];
    const pedir = (lado) => listaERP('Stock Entry', campos, [['Stock Entry', 'posting_date', '>=', desde], ['Stock Entry', 'posting_date', '<=', hasta], ['Stock Entry', 'docstatus', 'in', [1, 2]], ['Stock Entry Detail', lado, 'in', almacenes]], { order_by: 'posting_date desc, posting_time desc', limit_page_length: '100000' });
    const reinicios = {};
    (await listaERP('Inventario Liverpool', ['tienda', 'reiniciada_en'], [['tienda', 'in', tiendas]]).catch(() => [])).forEach(x => { if (x.reiniciada_en) reinicios[x.tienda] = String(x.reiniciada_en); });
    const [salen, entran, propios, bins, insumos] = await Promise.all([
      pedir('s_warehouse'), pedir('t_warehouse'),
      listaERP('Producto Liverpool', ['nombre', 'articulo', 'sku_liverpool', 'categoria', 'activo'], [], { limit_page_length: '1000' }),
      listaERP('Bin', ['item_code', 'warehouse', 'actual_qty'], [['warehouse', 'in', almacenes]], { limit_page_length: '100000' }),
      listaERP('Item', ['name', 'item_name', 'item_group'], [['item_group', 'in', ['Insumos Liverpool', 'Regalos Liverpool', 'Tester Liverpool']], ['disabled', '=', 0]], { limit_page_length: '1000' }),
    ]);
    const cat = {};
    insumos.forEach(i => { cat[i.name] = { nombre: i.item_name || i.name, sku: '', grupo: { 'Regalos Liverpool': 'Regalo', 'Tester Liverpool': 'Tester' }[i.item_group] || 'Insumo' }; });
    propios.forEach(p => { cat[p.articulo] = { nombre: p.nombre, sku: p.sku_liverpool, grupo: p.categoria || 'Productos' }; });

    const vistos = new Set(), movs = [];
    for (const f of salen.concat(entran)) {
      if (!f.renglon || vistos.has(f.renglon)) continue; // un traspaso sale en las dos consultas
      vistos.add(f.renglon);
      const s = de[f.sale], t = de[f.entra], q = Number(f.cantidad) || 0;
      if (!s && !t) continue;
      const base = { folio: f.name, fecha: f.posting_date, hora: String(f.posting_time || '').padStart(8, '0').slice(0, 5), articulo: f.articulo, producto: (cat[f.articulo] || {}).nombre || f.nombre || f.articulo, sku: (cat[f.articulo] || {}).sku || '', cancelado: Number(f.docstatus) === 2, canceladoEn: Number(f.docstatus) === 2 ? String(f.modified || '').slice(0, 16) : '' };
      const nota = limpio(f.remarks);
      const agregar = (tienda, cambios) => {
        // Lo que canceló un reinicio de tienda ya no cuenta como historia.
        if (base.cancelado && reinicios[tienda] && `${f.posting_date} ${String(f.posting_time || '').padStart(8, '0').slice(0, 8)}` <= reinicios[tienda]) return;
        const m = Object.assign({}, base, { tienda, enTienda: 0, enMerma: 0, enTester: 0, enTesterNuevo: 0 });
        cambios.forEach(([zona, c]) => { m[zona] += c; });
        m.cambio = m.enTienda || m.enMerma || m.enTester || m.enTesterNuevo; m.destino = t ? { enMerma: 'merma', enTester: 'tester', enTesterNuevo: 'tester' }[t.zona] || '' : '';
        Object.assign(m, interpretar(nota, m)); if (m.tipo === 'Hecho en ERPNext') m.quien = f.owner || ''; movs.push(m);
      };
      if (s && t && s.tienda === t.tienda) agregar(s.tienda, [[s.zona, -q], [t.zona, q]]);
      else { if (s) agregar(s.tienda, [[s.zona, -q]]); if (t) agregar(t.tienda, [[t.zona, q]]); }
    }
    // Ventas y cortesías registradas que no se pudieron descontar (casi siempre
    // porque el sistema no tenía existencia): no mueven inventario, pero hay
    // que verlas para corregir.
    const sinDescontar = (dt, hijo) => listaERP(dt, ['name', 'tienda', 'fecha', 'hora', 'nota_inventario', `${hijo}.articulo as articulo`, `${hijo}.cantidad as cantidad`], [['tienda', 'in', tiendas], ['fecha', '>=', desde], ['fecha', '<=', hasta], ['nota_inventario', 'like', 'No se descont%']].concat(dt === 'Venta Liverpool' ? [['estado', '!=', 'Cancelada']] : []), { limit_page_length: '100000' });
    const [sv, sc] = await Promise.all([sinDescontar('Venta Liverpool', 'articulos'), sinDescontar('Cortesia Liverpool', 'insumos')]);
    [[sv, 'venta'], [sc, 'cortesia']].forEach(([l, k]) => l.filter(x => x.articulo).forEach(x => movs.push({
      folio: x.name, fecha: x.fecha, hora: String(x.hora || '').padStart(8, '0').slice(0, 5), tienda: x.tienda, articulo: x.articulo, producto: (cat[x.articulo] || {}).nombre || x.articulo, sku: (cat[x.articulo] || {}).sku || '',
      enTienda: 0, enMerma: 0, enTester: 0, enTesterNuevo: 0, cambio: 0, cantidad: Number(x.cantidad) || 0, cancelado: false, tipo: 'Sin descontar', [k]: x.name,
      detalle: `${k === 'venta' ? 'Venta' : 'Cortesía'} de ${Number(x.cantidad) || 0} que no se descontó: el sistema no tenía existencia suficiente o ERPNext no la aceptó`,
    })));
    // Quién hizo cada venta o cortesía
    const idsV = [...new Set(movs.map(m => m.venta).filter(Boolean))], idsC = [...new Set(movs.map(m => m.cortesia).filter(Boolean))];
    const [vs, cs] = await Promise.all([
      enLotes(idsV, 100, (l) => listaERP('Venta Liverpool', ['name', 'vendedores.empleado as emp'], [['name', 'in', l]])),
      enLotes(idsC, 100, (l) => listaERP('Cortesia Liverpool', ['name', 'empleado as emp'], [['name', 'in', l]])),
    ]);
    const nom = await nombresEmpleados(vs.concat(cs).map(x => x.emp));
    const quien = {}; vs.concat(cs).forEach(x => { if (x.emp) (quien[x.name] = quien[x.name] || []).push(nom[x.emp] || x.emp); });
    movs.forEach(m => {
      if (m.venta || m.cortesia) m.quien = (quien[m.venta || m.cortesia] || []).join(', ');
      if (m.cancelado) m.detalle = [m.detalle, 'cancelado: el producto regresó'].filter(Boolean).join(' · ');
      delete m.destino;
    });
    movs.sort((a, b) => (b.fecha + b.hora + b.folio).localeCompare(a.fecha + a.hora + a.folio));

    // Resumen por producto: lo cancelado no suma.
    const prod = {};
    const P = (id) => prod[id] || (prod[id] = { articulo: id, producto: (cat[id] || {}).nombre || id, sku: (cat[id] || {}).sku || '', grupo: (cat[id] || {}).grupo || 'Otro', recibido: 0, vendido: 0, cortesia: 0, merma: 0, tester: 0, baja: 0, ajuste: 0, otros: 0, sinDescontar: 0, existencia: 0, enMerma: 0, enTester: 0, enTesterNuevo: 0, movimientos: 0 });
    propios.filter(p => Number(p.activo)).forEach(p => P(p.articulo));
    bins.forEach(b => { const q = Number(b.actual_qty) || 0; if (!q || !de[b.warehouse]) return; P(b.item_code)[de[b.warehouse].zona.replace('enTienda', 'existencia')] += q; });
    movs.forEach(m => {
      const x = P(m.articulo); if (x.producto === m.articulo) x.producto = m.producto;
      x.movimientos++;
      if (m.cancelado) return;
      if (m.tipo === 'Sin descontar') x.sinDescontar += m.cantidad;
      else if (m.tipo === 'Recepción') { x.recibido += m.enTienda; x.merma += m.enMerma; x.tester += m.enTester + m.enTesterNuevo; }
      else if (m.tipo === 'Venta') x.vendido -= m.cambio;
      else if (m.tipo === 'Cortesía') x.cortesia -= m.cambio;
      else if (m.tipo === 'Pasó a merma') x.merma += m.enMerma;
      else if (m.tipo === 'Pasó a tester') x.tester += m.enTester;
      else if (m.tipo === 'Abrió tester') { /* sigue siendo tester */ }
      else if (m.tipo === 'Baja definitiva') x.baja -= m.cambio;
      else if (m.tipo === 'Ajuste por conteo') x.ajuste += m.cambio;
      else x.otros += m.enTienda + m.enMerma + m.enTester + m.enTesterNuevo;
    });
    const productos = Object.values(prod).sort((a, b) => b.movimientos - a.movimientos || a.producto.localeCompare(b.producto, 'es'));
    const suma = (k) => productos.reduce((s, x) => s + x[k], 0);
    const abs = movs.filter(m => m.tipo === 'Ajuste por conteo' && !m.cancelado);
    return { movimientos: movs, productos, resumen: { movimientos: movs.length, recibido: suma('recibido'), vendido: suma('vendido'), cortesia: suma('cortesia'), merma: suma('merma'), tester: suma('tester'), baja: suma('baja'), sobrante: abs.filter(m => m.cambio > 0).reduce((s, m) => s + m.cambio, 0), faltante: abs.filter(m => m.cambio < 0).reduce((s, m) => s - m.cambio, 0), otros: movs.filter(m => m.tipo === 'Hecho en ERPNext' && !m.cancelado).length, sinDescontar: suma('sinDescontar'), existencia: suma('existencia'), enMerma: suma('enMerma'), enTester: suma('enTester'), enTesterNuevo: suma('enTesterNuevo') } };
  }

  async function excelMovimientos(x, f) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
    const a = wb.addWorksheet('Por producto', { properties: { tabColor: { argb: 'FFE10098' } } });
    reportes.encabezado(a, [['Producto', 'producto', 36], ['SKU Liverpool', 'sku', 15], ['Categoría', 'grupo', 22], ['Recibido', 'recibido', 11], ['Vendido', 'vendido', 11], ['Cortesías', 'cortesia', 11], ['A merma', 'merma', 11], ['A tester', 'tester', 11], ['Baja definitiva', 'baja', 11], ['Ajuste por conteo', 'ajuste', 12], ['Hecho en ERPNext', 'otros', 12], ['Vendido o usado sin descontar', 'sinDescontar', 14], ['Hay hoy en tienda', 'existencia', 12], ['Hay hoy en merma', 'enMerma', 12], ['Hay hoy en tester nuevo', 'enTesterNuevo', 12], ['Hay hoy en tester en uso', 'enTester', 12]]);
    x.productos.forEach(p => a.addRow(p));
    const b = wb.addWorksheet('Movimientos');
    reportes.encabezado(b, [['Fecha', 'fecha', 12], ['Hora', 'hora', 8], ['Tienda', 'tienda', 24], ['Producto', 'producto', 36], ['SKU Liverpool', 'sku', 15], ['Qué pasó', 'tipo', 20], ['Cambio en tienda', 'enTienda', 11, '+0.##;-0.##;0'], ['Cambio en merma', 'enMerma', 11, '+0.##;-0.##;0'], ['Cambio en tester nuevo', 'enTesterNuevo', 11, '+0.##;-0.##;0'], ['Cambio en tester en uso', 'enTester', 11, '+0.##;-0.##;0'], ['Quién', 'quien', 28], ['Detalle', 'detalle', 46], ['Cancelado', 'cancelado', 11], ['Folio', 'folio', 20]]);
    x.movimientos.forEach(m => { const r = b.addRow(Object.assign({}, m, { cancelado: m.cancelado ? 'Sí' : '' })); if (m.cancelado) r.font = { strike: true, color: { argb: 'FF888888' } }; });
    if (!x.movimientos.length) b.addRow({ fecha: 'Sin movimientos en este periodo.' });
    const n = wb.addWorksheet('Notas'); n.columns = [{ width: 90 }];
    [`Movimientos de inventario del ${f.desde} al ${f.hasta} · ${f.tienda}`, `Generado: ${fechaHoraMX()} (hora del centro)`, 'Las existencias son las de hoy, no las del final del periodo.', 'Lo cancelado aparece tachado y no suma en la hoja Por producto.', 'Ajuste por conteo: positivo si se contó de más, negativo si faltó.'].forEach(t => n.addRow([t]));
    return wb.xlsx.writeBuffer();
  }

  // ── Asistencia ────────────────────────────────────────────────────────
  async function leerAsistencia(desde, hasta, tiendas) {
    const filas = await listaERP('Employee Checkin', ['name', 'employee', 'time', 'log_type', 'custom_metodo', 'custom_tienda', 'custom_sin_conexion', 'custom_revisar_reloj', 'custom_subido_en'], [['custom_tienda', 'in', tiendas], ['time', '>=', desde + ' 00:00:00'], ['time', '<=', hasta + ' 23:59:59']], { order_by: 'time asc', limit_page_length: '100000' });
    const nom = await nombresEmpleados(filas.map(f => f.employee)), dias = {}, hoy = hoyMX();
    filas.forEach(f => {
      const fecha = String(f.time).slice(0, 10), k = fecha + '|' + f.employee;
      const x = dias[k] || (dias[k] = { fecha, empleado: f.employee, nombre: nom[f.employee] || f.employee, tienda: f.custom_tienda, entrada: '', salida: '' });
      const h = String(f.time).slice(11, 16);
      if (Number(f.custom_sin_conexion)) {
        (x.notas = x.notas || []).push(`${f.log_type === 'OUT' ? 'Salida' : 'Entrada'} sin conexión, subida el ${String(f.custom_subido_en || '').slice(8, 10)}/${String(f.custom_subido_en || '').slice(5, 7)} ${String(f.custom_subido_en || '').slice(11, 16)}`);
        x.sinConexion = true; if (Number(f.custom_revisar_reloj)) x.revisarReloj = true;
      }
      if (f.log_type === 'OUT') { x.salida = h; x.metodoSalida = f.custom_metodo || ''; }
      else if (!x.entrada) { x.entrada = h; x.metodoEntrada = f.custom_metodo || ''; }
    });
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const lista = Object.values(dias).map(x => Object.assign(x, {
      nota: (x.notas || []).concat(x.revisarReloj ? ['Revisar: se movió el reloj de la tablet'] : []).join(' · '),
      minutos: x.entrada && x.salida ? min(x.salida) - min(x.entrada) : null,
      estado: x.salida ? 'Completo' : x.fecha === hoy ? 'En la isla' : x.fecha < INICIO_SALIDAS ? 'Sin dato' : 'Sin salida',
    })).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre, 'es'));
    return { dias: lista, resumen: { dias: lista.length, personas: new Set(lista.map(x => x.empleado)).size, sinSalida: lista.filter(x => x.estado === 'Sin salida').length, enIsla: lista.filter(x => x.estado === 'En la isla').length, minutos: lista.reduce((s, x) => s + (x.minutos || 0), 0) } };
  }
  async function excelAsistencia(x) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
    const a = wb.addWorksheet('Asistencia');
    reportes.encabezado(a, [['Fecha', 'fecha', 12], ['Persona', 'nombre', 32], ['Tienda', 'tienda', 24], ['Entrada', 'entrada', 10], ['Salida', 'salida', 10], ['Horas', 'horas', 10, '0.00'], ['Estado', 'estado', 14], ['Entrada con', 'metodoEntrada', 22], ['Salida con', 'metodoSalida', 22], ['Nota', 'nota', 60]]);
    x.dias.forEach(r => a.addRow(Object.assign({}, r, { horas: r.minutos == null ? null : r.minutos / 60 })));
    return wb.xlsx.writeBuffer();
  }

  // ── Rutas ─────────────────────────────────────────────────────────────
  function ruta(clave, leer, excel, titulo) {
    app.get('/api/reportes/' + clave, async (req, res) => {
      const p = await reportes.permiso(req);
      if (!p) return res.status(401).json({ error: 'Clave o PIN vencido. Vuelve a entrar.' });
      if (!d.ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
      const fecha = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : '';
      const hasta = fecha(req.query.hasta) || hoyMX(), desde = fecha(req.query.desde) || hasta.slice(0, 8) + '01';
      if (desde > hasta) return res.status(400).json({ error: 'La fecha inicial es mayor que la final' });
      try {
        const tiendas = await tiendasPermitidas(p, String(req.query.tienda || '').trim());
        const f = { desde, hasta, tienda: tiendas.length > 1 ? 'Todas' : tiendas[0] || '' };
        const x = tiendas.length ? await leer(desde, hasta, tiendas) : await leer(desde, hasta, ['—']);
        if (req.query.formato === 'xlsx') {
          const nombre = `${titulo} ${f.tienda.replace(/^Liverpool /, '')} ${desde === hasta ? hasta : `${desde} a ${hasta}`}.xlsx`;
          res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          res.set('Content-Disposition', `attachment; filename="${clave}.xlsx"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
          return res.send(Buffer.from(await excel(x, f)));
        }
        res.json(Object.assign({ ok: true, filtros: f }, x));
      } catch (e) { console.error(`[reportes/${clave}]`, e.message); res.status(e.estado && e.estado < 500 && !e.cuerpo ? e.estado : 502).json({ error: e.cuerpo ? 'No se pudo leer ERPNext' : e.message }); }
    });
  }
  ruta('movimientos', leerMovimientos, excelMovimientos, 'Movimientos Liverpool');
  ruta('asistencia', leerAsistencia, excelAsistencia, 'Asistencia Liverpool');
  return { tiendasPermitidas, ruta, nombresEmpleados };
};
module.exports.INICIO_SALIDAS = INICIO_SALIDAS;
