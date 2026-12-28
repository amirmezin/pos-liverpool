// ─────────────────────────────────────────────────────────────────────────
//  Procedimientos (faciales y paquetes que se venden y se agendan).
//
//  Se guardan en ERPNext en "Procedimiento Liverpool": nombre, precio, tiempo,
//  foto y en qué tiendas se ofrece. Los servicios "LIV …" que ya existían como
//  artículo de ERPNext aparecen solos; al editarlos aquí se crea su
//  procedimiento (campo articulo) y desde entonces manda lo de aquí. El
//  artículo original no se modifica.
//
//    GET  /api/admin/procedimientos          lista completa (solo admin)
//    POST /api/admin/procedimientos          alta o cambio
//    GET  /api/admin/procedimientos/foto     foto (?ruta=)
// ─────────────────────────────────────────────────────────────────────────
const DT = 'Procedimiento Liverpool';
const CODIGO_LIV = require('./servicios-liv');

module.exports = function montarProcedimientos(app, d) {
  const { erp, listaERP, cache, usuarios } = d;
  const enc = encodeURIComponent, url = (n) => '/api/resource/' + enc(DT) + (n ? '/' + enc(n) : '');
  const errorU = (estado, m) => Object.assign(new Error(m), { estado, usuario: true });
  const falla = (res, e) => { if (e.usuario) return res.status(e.estado).json({ error: e.message }); console.error('[procedimientos]', e.message); res.status(502).json({ error: 'No se pudo guardar en ERPNext: ' + e.message }); };
  const texto = (x, n) => String(x == null ? '' : x).trim().replace(/\s+/g, ' ').slice(0, n);
  const plano = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // Nombres de ERPNext que llegaron con acentos mal codificados ("Ã³" → "ó").
  const arreglar = (s) => { s = String(s || ''); if (!/[ÃÂ]/.test(s)) return s; const t = Buffer.from(s, 'latin1').toString('utf8'); return t.includes('\uFFFD') ? s : t; };
  // "LIV Contour Glow 30" → 30
  const minutosDe = (nombre) => { const m = /(\d{2,3})\s*(?:min|m)?\.?\s*$/i.exec(nombre || '') || /(\d{2,3})\s*(?:min|m)\b/i.exec(nombre || ''); const n = m ? Number(m[1]) : 0; return n >= 10 && n <= 240 ? n : null; };
  const grupoDe = (grupo, min) => { const g = arreglar(String(grupo || '')).replace(/^Olié · /, ''); return g && !/min/i.test(g) ? g : 'Faciales' + (min ? ' · ' + min + ' min' : ''); };

  // Si ERPNext falla se usa lo último leído.
  let ultimo = { t: 0, v: null };
  async function lista() {
    if (ultimo.v && Date.now() - ultimo.t < 60 * 1000) return ultimo.v;
    try {
      const [items, propios] = await Promise.all([
        listaERP('Item', ['name', 'item_name', 'item_group', 'standard_rate', 'image'], [['disabled', '=', 0], ['is_stock_item', '=', 0], ['is_sales_item', '=', 1], ['item_name', 'like', 'LIV %']], { order_by: 'item_name asc', limit_page_length: '500' }),
        listaERP(DT, ['name', 'articulo', 'nombre', 'precio', 'minutos', 'categoria', 'imagen', 'todas_tiendas', 'tiendas', 'activo', 'codigo_liverpool'], [], { limit_page_length: '1000' }).catch(e => { if (e.estado === 404) return []; throw e; }),
      ]);
      const de = new Map(propios.filter(p => p.articulo).map(p => [p.articulo, p]));
      const aProc = (p, it) => {
        const nombre = p ? p.nombre : arreglar(it.item_name).replace(/^LIV\s+/, ''), minutos = p ? Number(p.minutos) || null : minutosDe(nombre), todas = p ? !!Number(p.todas_tiendas) : true;
        return {
          codigo: it ? it.name : p.articulo || p.name, id: p ? p.name : null, nombre, minutos, precio: Number(p ? p.precio : it.standard_rate) || null, grupo: grupoDe(p && p.categoria || (it && it.item_group), minutos),
          imagen: p ? p.imagen || '' : it.image || '', todas, tiendas: todas ? [] : String(p.tiendas || '').split('\n').map(x => x.trim()).filter(Boolean), activo: p ? !!Number(p.activo) : true,
          codigoLiverpool: p && p.codigo_liverpool || CODIGO_LIV[it ? it.name : p.articulo] || '',
        };
      };
      const conItem = new Set(items.map(i => i.name));
      const v = items.map(i => aProc(de.get(i.name), i)).concat(propios.filter(p => !p.articulo || !conItem.has(p.articulo)).map(p => aProc(p, null)));
      v.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      ultimo = { t: Date.now(), v };
    } catch (e) { if (!ultimo.v) throw e; console.error('[procedimientos] se usa lo último leído:', e.message); }
    return ultimo.v;
  }
  // Los que se ofrecen en una tienda.
  const deTienda = async (tienda) => (await lista()).filter(p => p.activo && (p.todas || p.tiendas.includes(tienda)));

  const admin = usuarios.conSesion(true);
  app.get('/api/admin/procedimientos', admin, async (req, res) => { try { res.json({ procedimientos: await lista() }); } catch (e) { falla(res, e); } });

  app.get('/api/admin/procedimientos/foto', admin, async (req, res) => {
    const ruta = String(req.query.ruta || '');
    if (!/^\/(private\/)?files\/[^?#]+$/.test(ruta) || ruta.includes('..')) return res.status(400).end();
    try {
      const r = await fetch(d.ERP_URL + encodeURI(ruta).replace(/%25/g, '%'), { headers: { Authorization: d.ERP_AUTH }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return res.status(r.status === 404 ? 404 : 502).end();
      const tipo = r.headers.get('content-type') || ''; if (!/^image\/(jpeg|png|webp|gif)/.test(tipo)) return res.status(415).end();
      res.set('Content-Type', tipo); res.set('Cache-Control', 'private, max-age=86400'); res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.status(502).end(); }
  });

  async function subir(dataUrl, docname) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl || '')); if (!m) throw new Error('la foto no es una imagen válida');
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from(m[2], 'base64')], { type: m[1] }), `procedimiento-${docname}-${Date.now()}.${m[1].split('/')[1].replace('jpeg', 'jpg')}`);
    fd.append('is_private', '1'); fd.append('doctype', DT); fd.append('docname', docname);
    const r = await fetch(d.ERP_URL + '/api/method/upload_file', { method: 'POST', headers: { Authorization: d.ERP_AUTH }, body: fd, signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.message || !j.message.file_url) throw new Error('ERPNext respondió ' + r.status);
    return j.message.file_url;
  }

  app.post('/api/admin/procedimientos', admin, async (req, res) => {
    const b = req.body || {};
    try {
      ultimo.t = 0; const todos = await lista();
      const antes = b.codigo ? todos.find(p => p.codigo === String(b.codigo)) : null;
      if (b.codigo && !antes) throw errorU(404, 'Ese procedimiento ya no existe. Recarga la página.');
      const nombre = texto(b.nombre, 120), precio = Number(b.precio), minutos = Number(b.minutos), codLiv = texto(b.codigoLiverpool, 20), todas = b.todas !== false, activo = b.activo !== false;
      if (nombre.length < 3) throw errorU(400, 'Escribe el nombre');
      if (!(precio > 0) || precio > 1e6) throw errorU(400, 'Escribe el precio');
      if (!Number.isInteger(minutos) || minutos < 5 || minutos > 480) throw errorU(400, 'El tiempo debe ser de 5 a 480 minutos');
      if (codLiv && !/^\d{6,14}$/.test(codLiv)) throw errorU(400, 'El código de Liverpool son solo números, como en el ticket');
      const validas = (await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']], { limit_page_length: '200' })).map(x => x.name);
      const tiendas = todas ? [] : [...new Set((Array.isArray(b.tiendas) ? b.tiendas : []).map(String))].filter(t => validas.includes(t));
      if (!todas && !tiendas.length) throw errorU(400, 'Elige al menos una tienda');
      if (todos.some(p => p !== antes && p.activo && activo && plano(p.nombre) === plano(nombre))) throw errorU(409, 'Ya hay un procedimiento con ese nombre');
      const quien = req.usuarioPOS.nombre || req.usuarioPOS.usuario;
      const doc = { nombre, precio, minutos, todas_tiendas: todas ? 1 : 0, tiendas: tiendas.join('\n'), activo: activo ? 1 : 0, codigo_liverpool: codLiv, modificado_por: quien };
      if (b.quitarFoto && !b.foto) doc.imagen = '';
      let id = antes && antes.id;
      if (id) await erp(url(id), { method: 'PUT', body: JSON.stringify(doc) });
      else id = (await erp(url(), { method: 'POST', body: JSON.stringify(Object.assign({ articulo: antes ? antes.codigo : '', categoria: antes ? antes.grupo : '', imagen: antes ? antes.imagen : '', creado_por: quien }, doc)) })).data.name;
      let aviso = null;
      if (b.foto) try { await erp(url(id), { method: 'PUT', body: JSON.stringify({ imagen: await subir(b.foto, id) }) }); } catch (e) { console.error('[procedimientos] foto:', e.message); aviso = 'Se guardó, pero la foto no: ' + e.message; }
      ultimo.t = 0;
      res.json({ ok: true, id, codigo: antes ? antes.codigo : id, aviso });
    } catch (e) { falla(res, e); }
  });

  return { lista, deTienda };
};
