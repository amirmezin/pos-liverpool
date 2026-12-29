// ─────────────────────────────────────────────────────────────────────────
//  Lo que hay hoy en cada tienda, para el Dashboard (Inventario → Existencias).
//
//    GET /api/reportes/existencias?tienda&formato=json|xlsx
//        (mismo acceso que los demás reportes)
//
//  hay[tienda] = [en tienda, merma, tester nuevo, tester en uso]
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');

module.exports = function montarExistencias({ listaERP, reportes, ruta }) {
  const TIPO = { 'Insumos Liverpool': 'Insumo', 'Regalos Liverpool': 'Regalo', 'Tester Liverpool': 'Tester' };
  const PRE = ['', 'Merma ', 'Tester nuevo ', 'Tester '], corta = (t) => t.replace(/^Liverpool /, '');

  async function leer(desde, hasta, tiendas) {
    const de = {}; tiendas.forEach(t => PRE.forEach((p, i) => { de[`${p}${t} - HYS`] = [t, i]; }));
    const [bins, propios, items, inv] = await Promise.all([
      listaERP('Bin', ['item_code', 'warehouse', 'actual_qty'], [['warehouse', 'in', Object.keys(de)]], { limit_page_length: '100000' }),
      listaERP('Producto Liverpool', ['nombre', 'articulo', 'sku_liverpool', 'activo'], [], { limit_page_length: '1000' }),
      listaERP('Item', ['name', 'item_name', 'item_group'], [['item_group', 'in', Object.keys(TIPO)], ['disabled', '=', 0]], { limit_page_length: '2000' }),
      listaERP('Inventario Liverpool', ['tienda', 'ultimo_conteo', 'confirmado_por'], [['tienda', 'in', tiendas]]),
    ]);
    const m = new Map(), poner = (id, x) => { if (!m.has(id)) m.set(id, { articulo: id, nombre: id, sku: '', tipo: 'Otro', hay: {}, ...x }); return m.get(id); };
    const inactivos = {}; propios.forEach(p => { const x = { nombre: p.nombre, sku: p.sku_liverpool || '', tipo: 'Producto' }; if (Number(p.activo)) poner(p.articulo, x); else inactivos[p.articulo] = x; });
    items.forEach(i => poner(i.name, { nombre: i.item_name || i.name, tipo: TIPO[i.item_group] }));
    const faltan = new Set();
    bins.forEach(b => {
      const q = Number(b.actual_qty) || 0, w = de[b.warehouse]; if (!q || !w) return;
      if (!m.has(b.item_code) && !inactivos[b.item_code]) faltan.add(b.item_code);
      const x = poner(b.item_code, inactivos[b.item_code]); (x.hay[w[0]] = x.hay[w[0]] || [0, 0, 0, 0])[w[1]] += q;
    });
    const f = [...faltan]; for (let i = 0; i < f.length; i += 100) (await listaERP('Item', ['name', 'item_name'], [['name', 'in', f.slice(i, i + 100)]])).forEach(i2 => { m.get(i2.name).nombre = i2.item_name || i2.name; });
    const con = Object.fromEntries(inv.map(x => [x.tienda, x])), ORDEN = ['Producto', 'Insumo', 'Regalo', 'Tester', 'Otro'];
    return {
      tiendas: tiendas.filter(t => t !== '—').map(t => ({ tienda: t, conteo: String((con[t] || {}).ultimo_conteo || '').slice(0, 16), confirmo: (con[t] || {}).confirmado_por || '' })),
      articulos: [...m.values()].sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || a.nombre.localeCompare(b.nombre, 'es')),
    };
  }

  async function excel(x) {
    const wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
    ['En tienda', 'Merma', 'Tester nuevo', 'Tester en uso'].forEach((nombre, z) => {
      const ws = wb.addWorksheet(nombre), n = x.tiendas.length;
      reportes.encabezado(ws, [['Clave', 'articulo', 20], ['Artículo', 'nombre', 46], ['SKU Liverpool', 'sku', 15], ['Tipo', 'tipo', 12], ...x.tiendas.map((t, i) => [corta(t.tienda), 't' + i, 13]), ['Total', 'total', 12]]);
      const fin = (i) => ws.getColumn(i).letter;
      x.articulos.filter(a => (z === 0 && a.tipo !== 'Tester') || x.tiendas.some(t => (a.hay[t.tienda] || [])[z])).forEach(a => {
        const fila = { articulo: a.articulo, nombre: a.nombre, sku: a.sku, tipo: a.tipo }; let suma = 0;
        x.tiendas.forEach((t, i) => { const q = (a.hay[t.tienda] || [])[z] || 0; fila['t' + i] = q; suma += q; });
        const r = ws.addRow(fila); if (n) r.getCell(5 + n).value = { formula: `SUM(E${r.number}:${fin(4 + n)}${r.number})`, result: suma };
      });
    });
    const c = wb.addWorksheet('Conteos'); reportes.encabezado(c, [['Tienda', 'tienda', 26], ['Último conteo', 'conteo', 20], ['Confirmó', 'confirmo', 34]]);
    x.tiendas.forEach(t => c.addRow({ ...t, conteo: t.conteo || 'Sin conteo' }));
    return wb.xlsx.writeBuffer();
  }
  ruta('existencias', leer, excel, 'Existencias Liverpool');
};
