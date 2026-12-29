// ─────────────────────────────────────────────────────────────────────────
//  Subir el inventario de las tiendas en Excel, desde Reportes. Entran el
//  administrador (todas las tiendas) y el gerente (solo las suyas), siempre
//  con su usuario: la clave compartida de reportes no sirve aquí.
//
//    GET  /api/admin/inventario/tiendas
//    GET  /api/admin/inventario/plantilla?tiendas=a|b   Excel, una hoja por tienda
//    POST /api/admin/inventario/revisar   { archivo }   no guarda nada
//    POST /api/admin/inventario/guardar   { tienda, filas }
//
//  Se guarda como un conteo: lo que dice el Excel es lo que hay. Lo vacío no
//  cambia y el inventario de la tienda queda bloqueado.
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');

module.exports = function montarInventarioExcel(app, d) {
  const { listaERP, usuarios, operacion, fechaHoraMX } = d;
  const errorU = (estado, t) => Object.assign(new Error(t), { estado, usuario: true });
  const sesion = usuarios.conSesion(false);
  const TIPOS = { Producto: 'tienda', Insumo: 'tienda', Regalo: 'tienda', 'Tester nuevo': 'testernuevo', 'Tester en uso': 'tester', Merma: 'merma' };
  const GRUPO = { 'Insumos Liverpool': 'Insumo', 'Regalos Liverpool': 'Regalo', 'Tester Liverpool': 'Tester' };
  const ORDEN = Object.keys(TIPOS);
  const DECIMALES = /^(gram|kg|kilogram|millilitre|litre|meter)/i; // lo demás se cuenta por pieza
  const plano = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const corta = (t) => t.replace(/^Liverpool /, '');
  const falla = (res, e) => { if (!e.usuario) console.error('[inventario-excel]', e.message); res.status(e.usuario ? e.estado : 502).json({ error: e.usuario ? e.message : 'ERPNext no aceptó el inventario: ' + e.message }); };

  async function tiendasDe(u) {
    const suyas = usuarios.tiendasDe(u); if (suyas) return suyas.slice().sort();
    return (await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).map(x => x.name).sort();
  }
  // Todo lo que se puede contar: productos activos, insumos, regalos y tester.
  async function catalogo() {
    const [prods, items] = await Promise.all([
      listaERP('Producto Liverpool', ['nombre', 'articulo'], [['activo', '=', 1]], { limit_page_length: '1000' }),
      listaERP('Item', ['name', 'item_name', 'item_group', 'stock_uom'], [['item_group', 'in', Object.keys(GRUPO)], ['disabled', '=', 0]], { limit_page_length: '2000' }),
    ]);
    const m = new Map();
    const unidades = prods.length ? Object.fromEntries((await listaERP('Item', ['name', 'stock_uom'], [['name', 'in', prods.map(p => p.articulo)]], { limit_page_length: '1000' })).map(i => [i.name, i.stock_uom])) : {};
    prods.forEach(p => m.set(p.articulo, { codigo: p.articulo, nombre: p.nombre, clase: 'Producto', unidad: unidades[p.articulo] || '' }));
    items.forEach(i => m.set(i.name, { codigo: i.name, nombre: i.item_name || i.name, clase: GRUPO[i.item_group], unidad: i.stock_uom || '' }));
    return m;
  }
  const tiposDe = (a) => (a.clase === 'Tester' ? ['Tester nuevo', 'Tester en uso'] : a.clase === 'Producto' ? ['Producto', 'Tester en uso', 'Tester nuevo', 'Merma'] : [a.clase, 'Merma']);

  app.get('/api/admin/inventario/tiendas', sesion, async (req, res) => {
    try {
      const tiendas = await tiendasDe(req.usuarioPOS), conteos = {};
      if (tiendas.length) (await listaERP('Inventario Liverpool', ['tienda', 'ultimo_conteo'], [['tienda', 'in', tiendas]]).catch(() => [])).forEach(x => { conteos[x.tienda] = String(x.ultimo_conteo || '').slice(0, 10); });
      res.json({ tiendas, conteos });
    } catch (e) { falla(res, e); }
  });

  // ── Plantilla ──────────────────────────────────────────────────────────
  app.get('/api/admin/inventario/plantilla', sesion, async (req, res) => {
    try {
      const mias = await tiendasDe(req.usuarioPOS), pide = String(req.query.tiendas || '').split('|').filter(Boolean), tiendas = pide.length ? pide : mias;
      if (tiendas.some(t => !mias.includes(t))) throw errorU(403, 'No tienes asignada esa tienda');
      const cat = await catalogo(), wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
      for (const t of tiendas) {
        const hay = await operacion.existenciasPorZona(t), filas = [];
        cat.forEach(a => tiposDe(a).forEach((tipo, i) => {
          const n = hay[TIPOS[tipo]][a.codigo] || 0;
          if (a.clase === 'Tester' || i === 0 || n) filas.push([a.codigo, a.nombre, tipo, a.unidad === 'Nos' ? 'Pieza' : { Gram: 'Gramo', Millilitre: 'Mililitro' }[a.unidad] || a.unidad, n]);
        }));
        const pos = (f) => (/^Tester/.test(f[2]) ? 3 : ORDEN.indexOf(f[2]));
        filas.sort((x, y) => pos(x) - pos(y) || x[1].localeCompare(y[1], 'es') || y[0].localeCompare(x[0]) || ORDEN.indexOf(x[2]) - ORDEN.indexOf(y[2]));
        const ws = wb.addWorksheet(corta(t).slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        ws.columns = [22, 52, 16, 12, 12, 14].map(width => ({ width }));
        ws.addRow(['Inventario de ' + t]).font = { bold: true, size: 14 };
        ws.addRow(['Escribe lo que contaste en la columna amarilla. Lo que dejes vacío no cambia; si no hay, escribe 0.']);
        ws.addRow(['Descargado el ' + fechaHoraMX().slice(0, 16)]).font = { color: { argb: 'FF6B5562' } };
        const cab = ws.addRow(['Clave', 'Artículo', 'Tipo', 'Unidad', 'En sistema', 'Contado']);
        cab.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE10098' } }; });
        filas.forEach(f => {
          const r = ws.addRow([...f, null]), c = r.getCell(6);
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF9DB' } }; c.border = { bottom: { style: 'hair' }, top: { style: 'hair' }, left: { style: 'hair' }, right: { style: 'hair' } };
          c.dataValidation = { type: 'decimal', operator: 'greaterThanOrEqual', formulae: [0], allowBlank: true, showErrorMessage: true, errorTitle: 'Cantidad', error: 'Escribe un número de 0 en adelante' };
        });
        ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 6 } };
      }
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.set('Cache-Control', 'no-store');
      res.end(Buffer.from(await wb.xlsx.writeBuffer()));
    } catch (e) { falla(res, e); }
  });

  // ── Revisar: compara el Excel con el sistema, sin guardar ──────────────
  const valor = (v) => (v && typeof v === 'object' && !(v instanceof Date) ? (v.richText ? v.richText.map(x => x.text).join('') : 'result' in v ? v.result : 'text' in v ? v.text : null) : v);
  function numero(v, unidad) {
    if (typeof v === 'string') { v = v.trim().replace(/,(?=\d{3}\b)/g, ''); if (!/^\d+(\.\d+)?$/.test(v)) return { error: 'no es un número' }; v = Number(v); }
    if (typeof v !== 'number' || !isFinite(v)) return { error: 'no es un número' };
    if (v < 0) return { error: 'no puede ser negativa' };
    if (v > 100000) return { error: 'es demasiado grande; revísalo' };
    if (!Number.isInteger(v) && !DECIMALES.test(unidad)) return { error: 'se cuenta por pieza, sin decimales' };
    return { n: v };
  }
  // Una fila contada → { codigo, zona, contado… } o un error que se entiende.
  function revisarFila(cat, f) {
    const codigo = String(f.codigo == null ? '' : f.codigo).trim(), a = cat.get(codigo);
    if (!a) return { error: codigo ? `la clave ${codigo.slice(0, 40)} no existe` : 'falta la clave' };
    const tipo = ORDEN.find(t => plano(t) === plano(f.tipo));
    if (!tipo || !tiposDe(a).includes(tipo)) return { error: `${a.nombre}: el tipo debe ser ${tiposDe(a).join(', ')}` };
    const x = numero(f.contado, a.unidad); if (x.error) return { error: `${a.nombre} (${tipo}): la cantidad ${x.error}` };
    return { codigo, nombre: a.nombre, tipo, zona: TIPOS[tipo], contado: x.n };
  }

  app.post('/api/admin/inventario/revisar', sesion, async (req, res) => {
    try {
      const buf = Buffer.from(String((req.body || {}).archivo || '').replace(/^data:[^,]*,/, ''), 'base64');
      if (!(buf[0] === 0x50 && buf[1] === 0x4b)) throw errorU(400, 'Sube el Excel (.xlsx) que descargaste de aquí');
      const wb = new ExcelJS.Workbook(); try { await wb.xlsx.load(buf); } catch (e) { throw errorU(400, 'No se pudo abrir el Excel'); }
      const mias = await tiendasDe(req.usuarioPOS), todas = (await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).map(x => x.name), cat = await catalogo(), salida = [];
      for (const ws of wb.worksheets) {
        // La tienda sale del título de la hoja; si lo borraron, del nombre de la pestaña.
        const t1 = plano(String(valor(ws.getCell('A1').value) || '').replace(/^\s*inventario de/i, '')), tienda = todas.find(t => plano(t) === t1) || todas.find(t => plano(corta(t)) === plano(ws.name) || plano(t) === plano(ws.name));
        let cab = 0, col = {};
        for (let i = 1; i <= Math.min(12, ws.rowCount) && !cab; i++) { const c = {}; ws.getRow(i).eachCell((x, n) => { const k = plano(valor(x.value)); if (['clave', 'tipo', 'contado', 'en sistema'].includes(k)) c[k] = n; }); if (c.clave && c.tipo && c.contado) { cab = i; col = c; } }
        if (!cab) { if (tienda) salida.push({ tienda, filas: [], errores: ['No se encontraron las columnas Clave, Tipo y Contado. Usa el Excel que se descarga aquí.'], vacias: 0 }); continue; }
        if (!tienda) { salida.push({ tienda: ws.name, filas: [], errores: ['No se reconoce la tienda de esta hoja. No cambies su título.'], vacias: 0 }); continue; }
        if (!mias.includes(tienda)) { salida.push({ tienda, filas: [], errores: ['No tienes asignada esa tienda'], vacias: 0 }); continue; }
        if (salida.some(s => s.tienda === tienda)) { salida.push({ tienda, filas: [], errores: ['Esa tienda viene en dos hojas; deja solo una'], vacias: 0 }); continue; }
        const hay = await operacion.existenciasPorZona(tienda), filas = [], errores = [], vistos = new Map(); let vacias = 0;
        for (let i = cab + 1; i <= ws.rowCount; i++) {
          const r = ws.getRow(i), v = (k) => (col[k] ? valor(r.getCell(col[k]).value) : null), contado = v('contado');
          if (contado == null || String(contado).trim() === '') { if (v('clave')) vacias++; continue; }
          const f = revisarFila(cat, { codigo: v('clave'), tipo: v('tipo'), contado });
          if (f.error) { errores.push(`Fila ${i}: ${f.error}`); continue; }
          const k = f.codigo + '|' + f.zona; if (vistos.has(k)) { errores.push(`Fila ${i}: ${f.nombre} (${f.tipo}) ya venía en la fila ${vistos.get(k)}`); continue; } vistos.set(k, i);
          const n = hay[f.zona][f.codigo] || 0, antes = v('en sistema');
          filas.push(Object.assign(f, { hay: n, dif: Math.round((f.contado - n) * 1000) / 1000, movio: typeof antes === 'number' && antes !== n ? antes : null }));
        }
        if (filas.length || errores.length) salida.push({ tienda, filas, errores, vacias });
      }
      if (!salida.length) throw errorU(400, 'El Excel no trae cantidades en la columna Contado');
      res.json({ tiendas: salida });
    } catch (e) { falla(res, e); }
  });

  // ── Guardar una tienda ─────────────────────────────────────────────────
  app.post('/api/admin/inventario/guardar', sesion, async (req, res) => {
    const b = req.body || {}, u = req.usuarioPOS;
    try {
      const tienda = String(b.tienda || ''), lista = Array.isArray(b.filas) ? b.filas.slice(0, 5000) : [];
      if (!(await tiendasDe(u)).includes(tienda)) throw errorU(403, 'No tienes asignada esa tienda');
      if (!lista.length) throw errorU(400, 'No hay cantidades que guardar');
      const cat = await catalogo(), hay = await operacion.existenciasPorZona(tienda), vistos = new Set();
      const filas = lista.map(x => { const f = revisarFila(cat, x || {}); if (f.error) throw errorU(400, 'No se guardó: ' + f.error); const k = f.codigo + '|' + f.zona; if (vistos.has(k)) throw errorU(400, 'No se guardó: ' + f.nombre + ' viene repetido'); vistos.add(k); f.antes = Number(x.hay) || 0; return f; });
      // Si se vendió o recibió algo entre la revisión y el botón, se revisa otra vez.
      const movidos = filas.filter(f => (hay[f.zona][f.codigo] || 0) !== f.antes);
      if (movidos.length) throw errorU(409, `Mientras revisabas cambió ${movidos.length === 1 ? movidos[0].nombre : movidos.length + ' artículos'}. Vuelve a subir el Excel para ver las cantidades de ahora.`);
      const r = await operacion.ajustarConteo(tienda, filas.map(f => ({ codigo: f.codigo, contado: f.contado, zona: f.zona })), { tipo: 'Excel', quien: { nombre: u.nombre } });
      console.log(`[inventario-excel] ${u.usuario} · ${tienda}: ${filas.length} contados, ${r.ajustes} ajustes`);
      res.json(Object.assign({ ok: true, contados: filas.length }, r));
    } catch (e) { falla(res, e); }
  });
};
