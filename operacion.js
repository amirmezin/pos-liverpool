// ─────────────────────────────────────────────────────────────────────────
// Operación diaria del POS Liverpool contra ERPNext:
// tablets autorizadas, ventas, cortesías e inventario.
//
// Documentos en ERPNext (creados para el POS):
//   Dispositivo POS Liverpool · Venta Liverpool · Cortesia Liverpool
//   Tipo Cortesia Liverpool · grupos de artículos "Insumos Liverpool",
//   "Regalos Liverpool" (se dan en cortesías) y "Tester Liverpool" (solo mostrar)
// El inventario se mueve con Stock Entry en el almacén de la tienda
// ("Liverpool Santa Fe - HYS") y en su almacén de merma
// ("Merma Liverpool Santa Fe - HYS").
// ─────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');

module.exports = function montarOperacion(app, d) {
  const { erp, listaERP, conCache, cache, fechaHoraMX, validarPIN, subirFoto, errorERP } = d;
  const configurado = () => d.ERP_CONFIGURADO;
  const SECRETO = process.env.POS_SECRETO || crypto.createHash('sha256').update(String(process.env.ERPNEXT_API_SECRET || 'demo') + '|pos-liverpool').digest('hex');
  const GRUPO_INSUMOS = 'Insumos Liverpool', GRUPO_REGALOS = 'Regalos Liverpool', GRUPO_TESTER = 'Tester Liverpool';
  const almacen = (tienda) => `${tienda} - HYS`;
  const almacenMerma = (tienda) => `Merma ${tienda} - HYS`;
  // Tester en uso (abierto para mostrar) y tester nuevo (cerrado). Ninguno se vende.
  const almacenTester = (tienda) => `Tester ${tienda} - HYS`, almacenTesterNuevo = (tienda) => `Tester nuevo ${tienda} - HYS`;
  const almacenDe = (tienda, zona) => (zona === 'merma' ? almacenMerma : zona === 'tester' ? almacenTester : zona === 'testernuevo' ? almacenTesterNuevo : almacen)(tienda);
  const arreglar = (s) => { s = String(s || ''); if (!/[ÃÂ]/.test(s)) return s; const t = Buffer.from(s, 'latin1').toString('utf8'); return t.includes('\uFFFD') ? s : t; };
  const firmar = (id) => crypto.createHmac('sha256', SECRETO).update(id).digest('hex').slice(0, 32);
  const enc = encodeURIComponent;
  const hoyMX = () => fechaHoraMX().slice(0, 10);
  const horaMX = () => fechaHoraMX().slice(11, 19);
  const borrarCache = (prefijo) => [...cache.keys()].filter(k => k.startsWith(prefijo)).forEach(k => cache.delete(k));
  const fallo = (res, e) => (e.estado && e.estado < 500 && !e.cuerpo) ? res.status(e.estado).json({ error: e.message }) : errorERP(res, e);
  const errorUsuario = (estado, msg) => { const e = new Error(msg); e.estado = estado; return e; };
  function mensajeERP(e) {
    try {
      const m = e.cuerpo && e.cuerpo._server_messages ? JSON.parse(e.cuerpo._server_messages).map(x => JSON.parse(x).message).join(' ') : '';
      return (m || (e.cuerpo && e.cuerpo.exception) || e.message || '').replace(/<[^>]+>/g, '').slice(0, 300);
    } catch (x) { return e.message; }
  }

  // ── Tablets autorizadas ────────────────────────────────────────────────
  app.post('/api/dispositivo', async (req, res) => {
    const b = req.body || {};
    try {
      if (!configurado()) return res.json({ ok: true, token: 'demo', tienda: b.tienda || 'Tienda de prueba' });
      if (!b.tienda) throw errorUsuario(400, 'Falta la tienda');
      // Con sesión de gerente o admin (usuarios.js) no hace falta PIN, pero
      // solo puede autorizar la tablet en una de sus tiendas.
      let g = null;
      const u = (!b.pin && d.usuarios) ? await d.usuarios.sesion(req).catch(() => null) : null;
      if (u) {
        const suyas = d.usuarios.tiendasDe(u);
        if (suyas && !suyas.includes(b.tienda)) throw errorUsuario(403, 'No tienes asignada ' + b.tienda);
        g = { id: u.empleado || null, nombre: u.nombre };
      } else {
        g = await validarPIN(b.pin, req.ip, b.tienda);
        if (!g) throw errorUsuario(401, b.pin ? 'PIN incorrecto' : 'Tu sesión terminó. Vuelve a iniciar sesión.');
      }
      const doc = (await erp('/api/resource/Dispositivo%20POS%20Liverpool', { method: 'POST', body: JSON.stringify({ tienda: b.tienda, activo: 1, autorizado_por: g.id, fecha_alta: fechaHoraMX(), descripcion: String(b.descripcion || '').slice(0, 140) }) })).data;
      res.json({ ok: true, token: doc.name + '.' + firmar(doc.name), tienda: b.tienda, autorizadoPor: g });
    } catch (e) { fallo(res, e); }
  });

  const RUTAS_LIBRES = new Set(['/hora', '/version', '/config', '/erpnext/estado', '/tiendas', '/autorizar', '/dispositivo', '/bot/ventas', '/reportes/ventas', '/reportes/tiendas', '/reportes/movimientos', '/reportes/asistencia', '/reportes/facturas', '/reportes/citas', '/reportes/sesiones', '/reportes/sesiones/firma', '/reportes/existencias', '/carga/vendedores', '/carga/leer', '/carga/registrar']);
  async function verificarDispositivo(req, res, next) {
    // /sesion y /admin/* usan sesión de usuario (usuarios.js), no la tablet.
    if (!configurado() || RUTAS_LIBRES.has(req.path) || req.path === '/sesion' || req.path.startsWith('/sesion/') || req.path.startsWith('/admin/') || req.path.startsWith('/conciliacion/') || req.path.startsWith('/revision/')) return next();
    const token = String(req.get('X-POS-Dispositivo') || req.query.d || '');
    const [id, firma] = token.split('.');
    if (!id || !firma || firmar(id) !== firma) return res.status(401).json({ error: 'Esta tablet no está autorizada', codigo: 'dispositivo' });
    try {
      const disp = await conCache('disp:' + id, 60 * 1000, async () => {
        try { return (await erp(`/api/resource/Dispositivo%20POS%20Liverpool/${enc(id)}`)).data; } catch (e) { if (e.estado === 404) return null; throw e; }
      });
      if (!disp || !disp.activo) return res.status(401).json({ error: 'Esta tablet fue dada de baja', codigo: 'dispositivo' });
      const tiendaPedida = String(req.query.tienda || (req.body && req.body.tienda) || '').trim();
      if (tiendaPedida && tiendaPedida !== disp.tienda) return res.status(403).json({ error: 'Esta tablet está autorizada para ' + disp.tienda });
      req.tienda = disp.tienda; req.dispositivo = id;
      const ahora = Date.now();
      if (!disp._uso || ahora - disp._uso > 10 * 60 * 1000) {
        disp._uso = ahora;
        erp(`/api/resource/Dispositivo%20POS%20Liverpool/${enc(id)}`, { method: 'PUT', body: JSON.stringify({ ultimo_uso: fechaHoraMX() }) }).catch(() => {});
      }
      next();
    } catch (e) { errorERP(res, e); }
  }

  // Quién hizo el movimiento, para la nota (la lee el reporte de movimientos).
  async function quienRegistra(tienda, empleado) {
    if (!empleado) return '';
    const p = (await d.personalDeTienda(tienda)).find(x => x.name === empleado);
    if (!p) throw errorUsuario(400, 'Esa persona no es de ' + tienda);
    return ' · Registró: ' + ([p.first_name, p.last_name].filter(Boolean).join(' ') || p.employee_name || p.name);
  }

  // ── Movimientos de inventario ──────────────────────────────────────────
  // Crea y valida (submit) una entrada de inventario. Devuelve su nombre.
  async function moverInventario(tipo, renglones, nota) {
    const doc = { stock_entry_type: tipo, company: 'Hogar y Spa', remarks: nota, docstatus: 1, items: renglones.map(r => Object.assign({ allow_zero_valuation_rate: 1 }, r)) };
    return (await erp('/api/resource/Stock%20Entry', { method: 'POST', body: JSON.stringify(doc) })).data.name;
  }
  async function existenciasDe(almacenes, codigos) {
    const filtros = [['warehouse', 'in', almacenes]];
    if (codigos) filtros.push(['item_code', 'in', codigos]);
    return listaERP('Bin', ['item_code', 'warehouse', 'actual_qty'], filtros, { limit_page_length: '5000' });
  }
  async function nombresDe(codigos) {
    if (!codigos.length) return {};
    const filas = await listaERP('Item', ['name', 'item_name', 'item_group', 'stock_uom'], [['name', 'in', codigos]], { limit_page_length: '5000' });
    return Object.fromEntries(filas.map(f => [f.name, f]));
  }

  // ── Catálogo y búsqueda de artículos ───────────────────────────────────
  // Mercancía de Liverpool: solo lo que está en "Producto Liverpool" (nombre,
  // precio, SKU e imagen propios), ligado al artículo de ERPNext que mueve el
  // inventario. No se tocan los precios ni las fotos de las otras líneas.
  const sinAcentos = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function catalogoLiverpool() {
    return conCache('catalogoliv', 60 * 1000, () => listaERP('Producto Liverpool',
      ['name', 'sku_liverpool', 'nombre', 'articulo', 'precio', 'categoria', 'codigo_barras', 'imagen', 'descripcion'],
      [['activo', '=', 1]], { order_by: 'orden asc, nombre asc', limit_page_length: '500' }));
  }
  async function buscarMercancia(q) {
    const palabras = sinAcentos(q).split(/\s+/).filter(Boolean);
    return (await catalogoLiverpool())
      .filter(p => { const t = sinAcentos([p.nombre, p.categoria, p.sku_liverpool, p.codigo_barras].join(' ')); return palabras.every(w => t.includes(w)); })
      .map(p => ({ name: p.articulo, item_name: p.nombre, item_group: p.categoria, stock_uom: '', image: p.imagen, standard_rate: p.precio, sku: p.sku_liverpool, descripcion: p.descripcion }));
  }
  // Servicios: los de procedimientos.js que se ofrecen en esta tienda.
  async function buscarServicios(tienda, q) {
    const palabras = sinAcentos(q).split(/\s+/).filter(Boolean);
    return (await d.procedimientos.deTienda(tienda))
      .filter(p => { const t = sinAcentos([p.nombre, p.grupo, p.codigoLiverpool].join(' ')); return palabras.every(w => t.includes(w)); })
      .map(p => ({ name: p.codigo, item_name: p.nombre, item_group: p.grupo, stock_uom: '', image: p.imagen, standard_rate: p.precio, sku: p.codigoLiverpool, minutos: p.minutos }));
  }
  async function buscarArticulos(tipo, q, limite) {
    const filtros = [['disabled', '=', 0]];
    if (tipo === 'insumo') filtros.push(['item_group', 'in', [GRUPO_INSUMOS, GRUPO_REGALOS]]);
    else if (tipo === 'tester') filtros.push(['item_group', '=', GRUPO_TESTER]);
    else return [];
    const extra = { limit_page_length: String(limite || 40), order_by: 'item_name asc' };
    if (q) extra.or_filters = JSON.stringify([['item_name', 'like', `%${q}%`], ['name', 'like', `%${q}%`], ['item_group', 'like', `%${q}%`]]);
    return listaERP('Item', ['name', 'item_name', 'item_group', 'stock_uom', 'image', 'standard_rate'], filtros, extra);
  }
  app.get('/api/articulos', async (req, res) => {
    if (!configurado()) return res.json({ articulos: [] });
    try {
      const tipo = String(req.query.tipo || 'mercancia');
      const q = String(req.query.q || '').trim().slice(0, 60);
      const filas = tipo === 'mercancia' ? await buscarMercancia(q) : tipo === 'servicio' ? await buscarServicios(req.tienda, q) : (await conCache(`art:${tipo}:${q}`, 5 * 60 * 1000, () => buscarArticulos(tipo, q, Number(req.query.limite) || 100)))
        .concat(tipo === 'tester' ? await buscarMercancia(q) : []); // también se abre como tester un producto de venta
      let stock = {};
      if (tipo !== 'servicio' && filas.length) {
        (await existenciasDe([almacenDe(req.tienda, tipo)], filas.map(f => f.name))).forEach(b => { stock[b.item_code] = b.actual_qty; });
      }
      res.json({ articulos: filas.map(f => ({ codigo: f.name, nombre: f.item_name || f.name, minutos: f.minutos || null, grupo: arreglar(f.item_group), unidad: f.stock_uom, imagen: f.image ? '/api/imagen?ruta=' + enc(f.image) : null, precio: Number(f.standard_rate) || null, sku: f.sku || null, descripcion: f.descripcion || null, existencia: tipo === 'servicio' ? null : (stock[f.name] || 0) })) });
    } catch (e) { fallo(res, e); }
  });

  // ── Existencias ────────────────────────────────────────────────────────
  app.get('/api/existencias', async (req, res) => {
    if (!configurado()) return res.json({ existencias: [] });
    try {
      const tipo = String(req.query.tipo || 'mercancia');
      const wh = almacenDe(req.tienda, tipo);
      const bins = (await existenciasDe([wh])).filter(b => Number(b.actual_qty) !== 0);
      const [info, propios] = await Promise.all([nombresDe(bins.map(b => b.item_code)), catalogoLiverpool()]);
      propios.forEach(p => { if (info[p.articulo]) info[p.articulo].item_name = p.nombre; });
      const filas = bins.map(b => ({ sku: b.item_code, nombre: (info[b.item_code] || {}).item_name || b.item_code, grupo: (info[b.item_code] || {}).item_group || '', cantidad: Number(b.actual_qty), minimo: null }))
        .filter(f => tipo === 'merma' || tipo === 'tester' || tipo === 'testernuevo' || (tipo === 'insumos') === [GRUPO_INSUMOS, GRUPO_REGALOS].includes(f.grupo))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      res.json({ existencias: filas, almacen: wh });
    } catch (e) { fallo(res, e); }
  });

  // ── Conteo: ajusta la diferencia contra lo que dice ERPNext ────────────
  // Bloqueo del inventario: después de confirmar un conteo, el siguiente
  // necesita la contraseña de un gerente de la tienda o de un admin.
  const DT_INV = '/api/resource/' + enc('Inventario Liverpool');
  async function estadoInventario(tienda) {
    try { return (await erp(`${DT_INV}/${enc(tienda)}`)).data; } catch (e) { if (e.estado === 404) return null; throw e; }
  }
  app.get('/api/inventario/estado', async (req, res) => {
    if (!configurado()) return res.json({ bloqueado: false });
    try {
      const x = await estadoInventario(req.tienda);
      res.json({ bloqueado: !!(x && Number(x.bloqueado)), ultimoConteo: x ? x.ultimo_conteo : null, confirmadoPor: x ? x.confirmado_por : null });
    } catch (e) { fallo(res, e); }
  });

  async function existenciasPorZona(tienda) {
    const zonas = ['tienda', 'merma', 'tester', 'testernuevo'], r = {}, de = {};
    zonas.forEach(z => { r[z] = {}; de[almacenDe(tienda, z)] = z; });
    (await existenciasDe(Object.keys(de))).forEach(b => { r[de[b.warehouse]][b.item_code] = Number(b.actual_qty) || 0; });
    return r;
  }
  // Deja cada artículo en lo contado y bloquea el inventario de la tienda.
  // Repetirlo no duplica: siempre se compara con lo que hay en ERPNext.
  async function ajustarConteo(tienda, lineas, { tipo, registro, quien, estado }) {
    if (estado === undefined) estado = await estadoInventario(tienda);
    const resultado = { entradas: [], ajustes: 0 }, porPartes = async (que, l, nota) => { for (let i = 0; i < l.length; i += 40) resultado.entradas.push(await moverInventario(que, l.slice(i, i + 40), nota)); };
    const hay = await existenciasPorZona(tienda);
    for (const zona of ['tienda', 'merma', 'tester', 'testernuevo']) {
      const wh = almacenDe(tienda, zona), suben = [], bajan = [];
      lineas.filter(l => (l.zona || 'tienda') === zona).forEach(l => {
        const dif = Math.round((Number(l.contado) - (hay[zona][l.codigo] || 0)) * 1e6) / 1e6;
        if (dif > 0) suben.push({ item_code: l.codigo, qty: dif, t_warehouse: wh });
        if (dif < 0) bajan.push({ item_code: l.codigo, qty: -dif, s_warehouse: wh });
      });
      const nota = `Conteo de inventario (${tipo || zona}) desde el POS · ${tienda}${registro || ''}${quien ? ' · Autorizó: ' + quien.nombre : ''}`;
      await porPartes('Material Receipt', suben, nota); await porPartes('Material Issue', bajan, nota);
      resultado.ajustes += suben.length + bajan.length;
    }
    const marca = { bloqueado: 1, ultimo_conteo: fechaHoraMX(), confirmado_por: quien ? quien.nombre : 'Conteo sin contraseña (inventario abierto)', resumen: `${tipo || 'conteo'}: ${lineas.length} artículos contados, ${resultado.ajustes} ajustes` };
    if (quien) marca.desbloqueado_por = quien.nombre + ' · ' + marca.ultimo_conteo;
    try {
      if (estado) await erp(`${DT_INV}/${enc(tienda)}`, { method: 'PUT', body: JSON.stringify(marca) });
      else await erp(DT_INV, { method: 'POST', body: JSON.stringify(Object.assign({ tienda }, marca)) });
    } catch (e) { console.error('[conteo] no se pudo marcar el bloqueo:', e.message); resultado.aviso = 'No se pudo marcar el bloqueo del inventario'; }
    return resultado;
  }
  app.post('/api/conteo', async (req, res) => {
    const b = req.body || {};
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      const estado = await estadoInventario(req.tienda);
      const quien = d.usuarios ? await d.usuarios.permisoClave(req) : null;
      if (estado && Number(estado.bloqueado) && !quien) return res.status(423).json({ error: 'El inventario está bloqueado. Un gerente o administrador debe escribir su contraseña.', codigo: 'clave' });
      const lineas = (b.conteos || []).filter(c => c && c.codigo && c.contado !== '' && c.contado != null && !isNaN(Number(c.contado)) && Number(c.contado) >= 0);
      if (!lineas.length) throw errorUsuario(400, 'No hay cantidades contadas');
      const registro = await quienRegistra(req.tienda, b.empleado);
      const resultado = await ajustarConteo(req.tienda, lineas, { tipo: b.tipo, registro, quien, estado });
      res.json(Object.assign({ ok: true, bloqueado: true }, resultado));
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó el conteo: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  // Cada renglón entra para venta (o insumo), como tester o directo a merma.
  // ── Recibir mercancía ──────────────────────────────────────────────────
  app.post('/api/recepcion', async (req, res) => {
    const b = req.body || {};
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      const lineas = (b.lineas || []).filter(l => l.codigo && Number(l.cantidad) > 0);
      if (!lineas.length) throw errorUsuario(400, 'Escribe al menos una cantidad');
      const nombre = await moverInventario('Material Receipt', lineas.map(l => ({ item_code: l.codigo, qty: Number(l.cantidad), t_warehouse: almacenDe(req.tienda, l.destino) })), `Recepción de mercancía desde almacén central · ${req.tienda}${await quienRegistra(req.tienda, b.empleado)}${b.nota ? ' · ' + String(b.nota).slice(0, 200) : ''}`);
      res.json({ ok: true, entrada: nombre });
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó la recepción: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  // ── Hoja de tester del día, como la de papel ───────────────────────────
  // Cerrados: había, entró, salió, hay. Abiertos: había, se abrieron, vacíos, hay.
  // Sale de los movimientos: lo de hoy en ERPNext menos lo que pasó después.
  app.get('/api/tester/hoja', async (req, res) => {
    if (!configurado()) return res.json({ filas: [] });
    try {
      const hoy = hoyMX(), f = String(req.query.fecha || hoy), fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) && f <= hoy ? f : hoy;
      const C = almacenTesterNuevo(req.tienda), U = almacenTester(req.tienda), campos = ['name', 'posting_date', 'remarks', 'items.name as renglon', 'items.item_code as articulo', 'items.qty as cantidad', 'items.s_warehouse as sale', 'items.t_warehouse as entra'];
      const pedir = (lado) => listaERP('Stock Entry', campos, [['Stock Entry', 'posting_date', '>=', fecha], ['Stock Entry', 'docstatus', '=', 1], ['Stock Entry Detail', lado, 'in', [C, U]]], { limit_page_length: '20000' });
      const [bins, salen, entran, cat] = await Promise.all([existenciasDe([C, U]), pedir('s_warehouse'), pedir('t_warehouse'), buscarArticulos('tester', '', 500)]);
      const m = new Map(), en = (id) => { if (!m.has(id)) m.set(id, { codigo: id, nombre: id, c: { hay: 0, entro: 0, salio: 0, ajuste: 0 }, u: { hay: 0, entro: 0, salio: 0, ajuste: 0 } }); return m.get(id); };
      cat.forEach(a => { en(a.name).nombre = a.item_name || a.name; });
      bins.forEach(b => { if (Number(b.actual_qty)) en(b.item_code)[b.warehouse === C ? 'c' : 'u'].hay += Number(b.actual_qty); });
      const vistos = new Set();
      salen.concat(entran).forEach(x => {
        if (!x.renglon || vistos.has(x.renglon)) return; vistos.add(x.renglon);
        const q = Number(x.cantidad) || 0, conteo = /Conteo de inventario/.test(x.remarks || ''), dia = String(x.posting_date).slice(0, 10) === fecha;
        [[x.sale, -q], [x.entra, q]].forEach(([wh, d]) => {
          const z = wh === C ? 'c' : wh === U ? 'u' : null; if (!z) return; const t = en(x.articulo)[z];
          if (!dia) t.hay -= d; else if (conteo) t.ajuste += d; else if (d > 0) t.entro += d; else t.salio -= d;
        });
      });
      const filas = [...m.values()], sin = filas.filter(x => x.nombre === x.codigo).map(x => x.codigo);
      if (sin.length) { const [info, propios] = await Promise.all([nombresDe(sin), catalogoLiverpool()]); sin.forEach(id => { const p = propios.find(y => y.articulo === id); en(id).nombre = p ? p.nombre : (info[id] || {}).item_name || id; }); }
      filas.forEach(x => ['c', 'u'].forEach(z => { const t = x[z]; t.habia = t.hay - t.entro + t.salio - t.ajuste; }));
      const reg = new Set(cat.map(a => a.name));
      res.json({ fecha, filas: filas.filter(x => reg.has(x.codigo) || ['c', 'u'].some(z => x[z].hay || x[z].habia || x[z].entro || x[z].salio)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) });
    } catch (e) { fallo(res, e); }
  });

  // ── Abrir un tester: de nuevo (cerrado) a en uso ───────────────────────
  app.post('/api/tester/abrir', async (req, res) => {
    const b = req.body || {}, cantidad = Number(b.cantidad);
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      if (!b.codigo || !(cantidad > 0)) throw errorUsuario(400, 'Elige el tester y cuántos se abren');
      const hay = (await existenciasDe([almacenTesterNuevo(req.tienda)], [String(b.codigo)])).reduce((s, x) => s + Number(x.actual_qty), 0);
      if (hay < cantidad) throw errorUsuario(400, hay > 0 ? `Solo hay ${hay} nuevo${hay === 1 ? '' : 's'}` : 'No hay testers nuevos de ese producto');
      const nota = `Tester abierto desde el POS · ${req.tienda}${await quienRegistra(req.tienda, b.empleado)}`;
      res.json({ ok: true, entrada: await moverInventario('Material Transfer', [{ item_code: String(b.codigo), qty: cantidad, s_warehouse: almacenTesterNuevo(req.tienda), t_warehouse: almacenTester(req.tienda) }], nota) });
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó el movimiento: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  // ── Dar de baja (con PIN de gerente) ───────────────────────────────────
  app.post('/api/baja', async (req, res) => {
    const b = req.body || {};
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      const g = await validarPIN(b.pin, req.ip, req.tienda);
      if (!g) throw errorUsuario(401, 'PIN incorrecto');
      if (!b.codigo || !(Number(b.cantidad) > 0) || !String(b.motivo || '').trim()) throw errorUsuario(400, 'Faltan datos de la baja');
      const nota = `Baja desde el POS · ${req.tienda} · Motivo: ${String(b.motivo).replace(/·/g, '-').slice(0, 200)} · Autorizó: ${g.nombre}`;
      const deSalida = ['merma', 'tester', 'testernuevo'].includes(b.origen); // de aquí ya sale del inventario
      const nombre = deSalida
        ? await moverInventario('Material Issue', [{ item_code: b.codigo, qty: Number(b.cantidad), s_warehouse: almacenDe(req.tienda, b.origen) }], nota)
        : await moverInventario('Material Transfer', [{ item_code: b.codigo, qty: Number(b.cantidad), s_warehouse: almacen(req.tienda), t_warehouse: almacenDe(req.tienda, b.destino === 'tester' ? 'tester' : 'merma') }], nota);
      res.json({ ok: true, entrada: nombre, autorizadoPor: g });
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó la baja: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  // ── Ventas ─────────────────────────────────────────────────────────────
  // Facialistas que ayudaron en la venta: solo se anota, no lleva porcentaje.
  // Se guardan sus claves separadas por coma.
  const idsDe = (x) => String(x || '').split(',').map(y => y.trim()).filter(Boolean);
  async function colaboran(tienda, ids, vendedores) {
    const pedidos = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(x => !vendedores.includes(x)).slice(0, 6);
    if (!pedidos.length) return '';
    const deAqui = new Set((await d.personalDeTienda(tienda)).map(p => p.name));
    return pedidos.filter(x => deAqui.has(x)).join(',');
  }
  function filaVenta(v) {
    return { id: v.name, fecha: v.fecha, hora: String(v.hora || '').slice(0, 5), tipo: v.tipo === 'Servicio' ? 'servicio' : 'mercancia', monto: Number(v.monto) || 0, dcto: v.dcto || '', cancelada: v.estado === 'Cancelada', porVerificar: !!v.por_verificar, notaInventario: v.nota_inventario || '', vendedores: [], facialistas: idsDe(v.facialistas) };
  }
  async function listarVentas(tienda, filtrosExtra, limite) {
    const campos = ['name', 'fecha', 'hora', 'tipo', 'monto', 'dcto', 'estado', 'por_verificar', 'nota_inventario', 'facialistas', 'vendedores.empleado as vend_emp', 'vendedores.porcentaje as vend_pct'];
    const filas = await listaERP('Venta Liverpool', campos, [['tienda', '=', tienda]].concat(filtrosExtra || []), { order_by: 'creation desc', limit_page_length: String(limite || 500) });
    const mapa = new Map();
    filas.forEach(f => {
      if (!mapa.has(f.name)) mapa.set(f.name, filaVenta(f));
      if (f.vend_emp) mapa.get(f.name).vendedores.push({ id: f.vend_emp, pct: Number(f.vend_pct) || 0 });
    });
    return [...mapa.values()];
  }
  app.get('/api/ventas', async (req, res) => {
    if (!configurado()) return res.json({ ventas: [] });
    try {
      const q = String(req.query.q || '').trim();
      const extra = [];
      if (req.query.fecha) extra.push(['fecha', '=', String(req.query.fecha)]);
      if (req.query.pendientes) extra.push(['por_verificar', '=', 1], ['estado', '=', 'Registrada']);
      if (q) extra.push(/^\d{4}-\d{2}-\d{2}$/.test(q) ? ['fecha', '=', q] : ['dcto', 'like', `%${q}%`]);
      res.json({ ventas: await listarVentas(req.tienda, extra, req.query.fecha ? 500 : 60) });
    } catch (e) { fallo(res, e); }
  });

  app.post('/api/ventas', async (req, res) => {
    const b = req.body || {};
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      if (!b.idLocal) throw errorUsuario(400, 'Falta el identificador de la venta');
      const previa = await listaERP('Venta Liverpool', ['name'], [['id_local', '=', String(b.idLocal)]]);
      if (previa.length) return res.json({ ok: true, id: previa[0].name, repetida: true });
      // El mismo ticket pudo llegar antes por el grupo de WhatsApp (bot).
      const dctoNuevo = String(b.dcto || '').trim();
      if (dctoNuevo) {
        const sinCeros = (x) => String(x || '').trim().replace(/^0+(?=\d)/, '');
        const fechaV = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? b.fecha : hoyMX();
        const mismas = await listaERP('Venta Liverpool', ['name', 'dcto', 'id_local'], [['tienda', '=', req.tienda], ['dcto', 'like', '%' + sinCeros(dctoNuevo)], ['estado', '!=', 'Cancelada'], ['fecha', '=', fechaV]], { limit_page_length: '50' });
        const delBot = mismas.find(x => sinCeros(x.dcto) === sinCeros(dctoNuevo));
        if (delBot) throw errorUsuario(409, `Este ticket ya está registrado${/^(wa|hoja)-/.test(delBot.id_local || '') ? ' por el bot de WhatsApp' : ''} (${delBot.name}). Búscalo en el historial.`);
      }
      const vendedores = (b.vendedores || []).filter(v => v && v.id);
      if (!vendedores.length) throw errorUsuario(400, 'Falta el vendedor');
      if (!(Number(b.monto) > 0)) throw errorUsuario(400, 'Falta el monto');
      const esMerc = b.tipo !== 'servicio', colabora = await colaboran(req.tienda, b.facialistas, vendedores.map(v => v.id));
      const articulos = esMerc ? (b.articulos || []).filter(a => a && a.codigo && Number(a.cantidad) > 0) : [];
      // Servicios elegidos del catálogo: quedan con su código de Liverpool.
      let productos = '';
      const pedidos = esMerc ? [] : (b.servicios || []).filter(s => s && s.codigo && Number(s.cantidad) > 0 && Number(s.cantidad) < 21).slice(0, 20);
      if (pedidos.length) {
        const info = Object.fromEntries((await d.procedimientos.lista()).map(p => [p.codigo, p]));
        const val = pedidos.filter(s => info[s.codigo]), cods = val.flatMap(s => Array(Math.floor(Number(s.cantidad))).fill(info[s.codigo].codigoLiverpool).filter(Boolean));
        // Si a alguno le falta código no se manda ninguno: contaría sesiones de menos.
        const completos = val.every(s => info[s.codigo].codigoLiverpool);
        productos = val.map(s => info[s.codigo].nombre + ' x' + Math.floor(Number(s.cantidad))).join(', ') + (completos && cods.length ? ' · Códigos: ' + cods.join(', ') : '');
      }
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? b.fecha : hoyMX();
      const venta = (await erp('/api/resource/Venta%20Liverpool', { method: 'POST', body: JSON.stringify({
        tienda: req.tienda, fecha, hora: /^\d{2}:\d{2}/.test(String(b.hora || '')) ? String(b.hora).slice(0, 5) + ':00' : horaMX(),
        tipo: esMerc ? 'Mercancía' : 'Servicio', monto: Number(b.monto), dcto: String(b.dcto || '').slice(0, 60),
        estado: 'Registrada', metodo: b.manual ? 'Manual sin internet' : 'Foto del voucher', por_verificar: b.manual || !b.foto ? 1 : 0,
        origen: 'Tablet', registrado_en: fechaHoraMX(),
        id_local: String(b.idLocal).slice(0, 80),
        vendedores: vendedores.map(v => ({ empleado: v.id, porcentaje: Number(v.pct) || 0 })),
        articulos: articulos.map(a => ({ articulo: a.codigo, cantidad: Number(a.cantidad) })),
        ticket_productos: productos || undefined, facialistas: colabora || undefined,
      }) })).data;
      let nota = '', salida = null;
      if (articulos.length) {
        try { salida = await moverInventario('Material Issue', articulos.map(a => ({ item_code: a.codigo, qty: Number(a.cantidad), s_warehouse: almacen(req.tienda) })), `Venta ${venta.name} · Dcto ${b.dcto || '—'} · ${req.tienda}`); }
        catch (e) { nota = 'No se descontó del inventario: ' + mensajeERP(e); }
      } else if (esMerc) nota = 'Sin artículos capturados: no se descontó del inventario';
      if (salida || nota) await erp(`/api/resource/Venta%20Liverpool/${enc(venta.name)}`, { method: 'PUT', body: JSON.stringify({ entrada_inventario: salida, nota_inventario: nota }) });
      let foto = false;
      if (b.foto) { try { foto = await subirFoto(b.foto, 'Venta Liverpool', venta.name, `voucher-${venta.name}.jpg`); } catch (e) { console.error('Foto de venta:', e.message); } }
      res.json({ ok: true, id: venta.name, inventario: salida ? 'descontado' : (nota || 'no aplica'), foto });
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó la venta: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  async function ventaDeTienda(id, tienda) {
    let v;
    try { v = (await erp(`/api/resource/Venta%20Liverpool/${enc(id)}`)).data; } catch (e) { if (e.estado === 404) throw errorUsuario(404, 'No se encontró la venta'); throw e; }
    if (v.tienda !== tienda) throw errorUsuario(403, 'La venta es de otra tienda');
    return v;
  }
  app.post('/api/ventas/:id/dividir', async (req, res) => {
    try {
      const v = await ventaDeTienda(req.params.id, req.tienda);
      if (v.estado === 'Cancelada') throw errorUsuario(400, 'La venta está cancelada');
      const reparto = (req.body.vendedores || []).filter(x => x && x.id);
      const suma = reparto.reduce((a, x) => a + (Number(x.pct) || 0), 0);
      if (reparto.length < 2 || Math.round(suma) !== 100) throw errorUsuario(400, 'El reparto debe sumar 100%');
      await erp(`/api/resource/Venta%20Liverpool/${enc(v.name)}`, { method: 'PUT', body: JSON.stringify({ vendedores: reparto.map(x => ({ empleado: x.id, porcentaje: Number(x.pct) })),
        // Quien entra al reparto ya no cuenta aparte como colaborador.
        facialistas: idsDe(v.facialistas).filter(x => !reparto.some(y => y.id === x)).join(',') }) });
      res.json({ ok: true });
    } catch (e) { fallo(res, e); }
  });
  app.post('/api/ventas/:id/colaboracion', async (req, res) => {
    try {
      const v = await ventaDeTienda(req.params.id, req.tienda);
      if (v.estado === 'Cancelada') throw errorUsuario(400, 'La venta está cancelada');
      await erp(`/api/resource/Venta%20Liverpool/${enc(v.name)}`, { method: 'PUT', body: JSON.stringify({ facialistas: await colaboran(req.tienda, req.body.facialistas, (v.vendedores || []).map(x => x.empleado)) }) });
      res.json({ ok: true });
    } catch (e) { fallo(res, e); }
  });
  app.post('/api/ventas/:id/cancelar', async (req, res) => {
    try {
      const g = await validarPIN(req.body.pin, req.ip, req.tienda);
      if (!g) throw errorUsuario(401, 'PIN incorrecto');
      const v = await ventaDeTienda(req.params.id, req.tienda);
      if (v.estado === 'Cancelada') return res.json({ ok: true, yaCancelada: true });
      let nota = v.nota_inventario || '';
      if (v.entrada_inventario) {
        try { await erp('/api/method/frappe.client.cancel', { method: 'POST', body: JSON.stringify({ doctype: 'Stock Entry', name: v.entrada_inventario }) }); nota = 'Inventario regresado al cancelar'; }
        catch (e) { nota = 'No se pudo regresar el inventario: ' + mensajeERP(e); }
      }
      await erp(`/api/resource/Venta%20Liverpool/${enc(v.name)}`, { method: 'PUT', body: JSON.stringify({ estado: 'Cancelada', cancelada_por: g.id === 'demo' ? null : g.id, motivo_cancelacion: String(req.body.motivo || '').slice(0, 500), nota_inventario: nota }) });
      res.json({ ok: true, autorizadoPor: g, inventario: nota });
    } catch (e) { fallo(res, e); }
  });
  app.post('/api/ventas/:id/verificar', async (req, res) => {
    try {
      const v = await ventaDeTienda(req.params.id, req.tienda);
      if (!req.body.foto) throw errorUsuario(400, 'Falta la foto del ticket');
      const ok = await subirFoto(req.body.foto, 'Venta Liverpool', v.name, `ticket-${v.name}.jpg`);
      if (!ok) throw errorUsuario(502, 'No se pudo subir la foto');
      await erp(`/api/resource/Venta%20Liverpool/${enc(v.name)}`, { method: 'PUT', body: JSON.stringify({ por_verificar: 0, verificada_en: fechaHoraMX() }) });
      res.json({ ok: true });
    } catch (e) { fallo(res, e); }
  });

  // ── Cortesías ──────────────────────────────────────────────────────────
  app.get('/api/cortesias/tipos', async (req, res) => {
    if (!configurado()) return res.json({ tipos: [] });
    try { res.json({ tipos: (await conCache('tiposcort', 5 * 60 * 1000, () => listaERP('Tipo Cortesia Liverpool', ['name'], [['activo', '=', 1]], { order_by: 'name asc' }))).map(t => t.name) }); }
    catch (e) { fallo(res, e); }
  });
  app.get('/api/insumos', async (req, res) => {
    if (!configurado()) return res.json({ insumos: [] });
    try { res.json({ insumos: (await conCache('insumos', 5 * 60 * 1000, () => buscarArticulos('insumo', '', 200))).map(f => ({ codigo: f.name, nombre: f.item_name || f.name, regalo: f.item_group === GRUPO_REGALOS })) }); }
    catch (e) { fallo(res, e); }
  });
  app.get('/api/cortesias', async (req, res) => {
    if (!configurado()) return res.json({ cortesias: [] });
    try {
      const filas = await listaERP('Cortesia Liverpool', ['name', 'fecha', 'hora', 'tipo', 'empleado'], [['tienda', '=', req.tienda], ['fecha', '=', String(req.query.fecha || hoyMX())]], { order_by: 'creation desc' });
      res.json({ cortesias: filas.map(f => ({ id: f.name, fecha: f.fecha, hora: String(f.hora || '').slice(0, 5), tipo: f.tipo, vendedorId: f.empleado })) });
    } catch (e) { fallo(res, e); }
  });
  app.post('/api/cortesias', async (req, res) => {
    const b = req.body || {};
    if (!configurado()) return res.status(400).json({ error: 'ERPNext no está configurado' });
    try {
      if (!b.idLocal || !b.empleado) throw errorUsuario(400, 'Faltan datos de la cortesía');
      const previa = await listaERP('Cortesia Liverpool', ['name'], [['id_local', '=', String(b.idLocal)]]);
      if (previa.length) return res.json({ ok: true, id: previa[0].name, repetida: true });
      const insumos = (b.insumos || []).filter(Boolean);
      const c = (await erp('/api/resource/Cortesia%20Liverpool', { method: 'POST', body: JSON.stringify({
        tienda: req.tienda, fecha: /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? b.fecha : hoyMX(), hora: /^\d{2}:\d{2}/.test(String(b.hora || '')) ? String(b.hora).slice(0, 5) + ':00' : horaMX(),
        empleado: b.empleado, id_local: String(b.idLocal).slice(0, 80),
        insumos: insumos.map(codigo => ({ articulo: codigo, cantidad: 1 })),
      }) })).data;
      let salida = null, nota = '';
      if (insumos.length) {
        try { salida = await moverInventario('Material Issue', insumos.map(codigo => ({ item_code: codigo, qty: 1, s_warehouse: almacen(req.tienda) })), `Cortesía ${c.name} · ${req.tienda}`); }
        catch (e) { nota = 'No se descontaron los insumos: ' + mensajeERP(e); }
        await erp(`/api/resource/Cortesia%20Liverpool/${enc(c.name)}`, { method: 'PUT', body: JSON.stringify({ entrada_inventario: salida, nota_inventario: nota }) });
      }
      res.json({ ok: true, id: c.name, inventario: salida ? 'descontado' : (nota || 'sin insumos') });
    } catch (e) { e.cuerpo ? res.status(422).json({ error: 'ERPNext no aceptó la cortesía: ' + mensajeERP(e) }) : fallo(res, e); }
  });

  // ── Imágenes de artículos (ERPNext) ────────────────────────────────────
  // Las <img> de la tablet no pueden mandar encabezados, así que la
  // credencial de la tablet viaja en ?d=. Solo se sirven archivos de ERPNext.
  app.get('/api/imagen', async (req, res) => {
    if (!configurado()) return res.status(404).end();
    const ruta = String(req.query.ruta || '');
    if (!/^\/(private\/)?files\/[^?#]+$/.test(ruta) || ruta.includes('..')) return res.status(400).end();
    try {
      const r = await fetch(d.ERP_URL + encodeURI(ruta).replace(/%25/g, '%'), { headers: { Authorization: d.ERP_AUTH }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return res.status(r.status === 404 ? 404 : 502).end();
      res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.status(502).end(); }
  });

  return { verificarDispositivo, existenciasPorZona, ajustarConteo };
};
