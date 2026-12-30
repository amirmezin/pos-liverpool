// ─────────────────────────────────────────────────────────────────────────
// Revisión de tickets (página /reportes): la foto junto a los datos, para
// corregirlos a mano o confirmar que están bien.
//
//  GET  /api/revision/ticket?id=            datos, fotos, repetidos y vendedores
//  GET  /api/revision/foto?id=&archivo=     una foto del ticket
//  POST /api/revision/ticket                { id, version, datos, comentario, aceptarRepetido }
//  POST /api/revision/foto                  { id, foto }      agrega la foto que falta
//  POST /api/revision/cancelar              { id, motivo }    repetido o que no es venta
//
// Entra la clave de reportes, el admin o el gerente (solo sus tiendas). Cada
// revisión queda en la venta: quién, cuándo y qué cambió.
// ─────────────────────────────────────────────────────────────────────────
module.exports = function montarRevision(app, d) {
  const { erp, listaERP, fechaHoraMX, reportes, subirFoto } = d;
  const enc = encodeURIComponent, url = (n) => '/api/resource/Venta%20Liverpool' + (n ? '/' + enc(n) : '');
  const errorU = (estado, m, extra) => Object.assign(new Error(m), { estado, usuario: true, extra });
  const sinCeros = (x) => String(x || '').trim().replace(/^0+(?=\d)/, '');
  const texto = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const dinero = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const horaDe = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };

  function ruta(metodo, r, fn) {
    app[metodo](r, async (req, res) => {
      try {
        if (req.get('X-Reportes-Llave')) req.query.llave = req.get('X-Reportes-Llave');
        if (req.get('X-POS-Sesion')) req.query.sesion = req.get('X-POS-Sesion');
        const p = await reportes.permiso(req);
        if (!p || p.tiendaFija) throw errorU(401, 'Clave o sesión vencida. Vuelve a entrar.');
        if (!d.ERP_CONFIGURADO) throw errorU(400, 'ERPNext no está configurado');
        const id = texto(metodo === 'get' ? req.query.id : (req.body || {}).id, 60);
        let v; try { v = (await erp(url(id || '-'))).data; } catch (e) { if (e.estado === 404) throw errorU(404, 'No existe ese ticket'); throw e; }
        if (!p.todas && !p.tiendas.includes(v.tienda)) throw errorU(403, 'Ese ticket es de otra tienda');
        await fn(req, res, v, p);
      } catch (e) {
        if (e.usuario) return res.status(e.estado).json(Object.assign({ error: e.message }, e.extra || {}));
        console.error('[revision]', r, e.message); res.status(502).json({ error: 'ERPNext no respondió bien: ' + e.message });
      }
    });
  }
  const archivos = (id) => listaERP('File', ['name', 'file_name', 'file_url', 'creation'], [['attached_to_doctype', '=', 'Venta Liverpool'], ['attached_to_name', '=', id]], { order_by: 'creation asc' })
    .then(l => l.filter(f => /\.(jpe?g|png|webp|gif|heic)(\?|$)/i.test(f.file_url || f.file_name || '')));
  async function repetidosDe(v, dcto, fecha) {
    if (!sinCeros(dcto)) return [];
    const l = await listaERP('Venta Liverpool', ['name', 'dcto', 'fecha', 'hora', 'monto', 'tipo', 'ticket_productos', 'origen'], [['tienda', '=', v.tienda], ['fecha', '=', fecha], ['estado', '!=', 'Cancelada'], ['dcto', 'like', '%' + sinCeros(dcto)]], { limit_page_length: '50' });
    return l.filter(x => x.name !== v.name && sinCeros(x.dcto) === sinCeros(dcto)).map(x => ({ id: x.name, hora: horaDe(x.hora), monto: Number(x.monto) || 0, tipo: x.tipo, productos: x.ticket_productos || '', origen: x.origen || 'Tablet' }));
  }

  ruta('get', '/api/revision/ticket', async (req, res, v) => {
    const [fotos, repetidos, lista, sugerido] = await Promise.all([archivos(v.name), repetidosDe(v, v.dcto, v.fecha), d.carga.vendedoresDe(v.tienda), (v.vendedores || []).length ? null : d.carga.vendedorPorVend(v.tienda, v.ticket_vend)]);
    const deFacial = await d.personalPOS.facialistas(), vendedores = lista.slice(), faltan = (v.vendedores || []).map(x => x.empleado).concat(String(v.facialistas || '').split(',').map(x => x.trim())).filter(id => id && !vendedores.some(x => x.id === id));
    if (faltan.length) (await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name'], [['name', 'in', faltan]])).forEach(e => vendedores.push({ id: e.name, nombre: [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name, puesto: 'Ya no está en la tienda' }));
    res.json({
      id: v.name, tienda: v.tienda, version: String(v.modified || ''), cancelada: v.estado === 'Cancelada',
      datos: { fecha: v.fecha || '', hora: horaDe(v.hora), dcto: v.dcto || '', monto: Number(v.monto) || 0, tipo: v.tipo, productos: v.ticket_productos || '', vendedores: (v.vendedores || []).map(x => ({ id: x.empleado, pct: Number(x.porcentaje) || 0 })), facialistas: String(v.facialistas || '').split(',').map(x => x.trim()).filter(Boolean) },
      leido: { term: v.ticket_term || '', tda: v.ticket_tda || '', vend: v.ticket_vend || '', confianza: v.lectura_confianza || '', notas: v.lectura_notas || '', vendedorBot: v.vendedor_bot || '' },
      origen: v.origen || 'Tablet', registrado: String(v.registrado_en || v.creation || '').slice(0, 16), nota: v.nota_inventario || '', conInventario: !!v.entrada_inventario, revisado: v.revisado_en ? { en: String(v.revisado_en).slice(0, 16), por: v.revisado_por || '' } : null, historial: v.revision || '',
      fotos: fotos.map(f => f.name), repetidos, vendedores: vendedores.map(x => ({ ...x, facialista: deFacial.has(x.id) })), sugerido: vendedores.some(x => x.id === sugerido) ? sugerido : null,
    });
  });

  ruta('get', '/api/revision/foto', async (req, res, v) => {
    const f = (await archivos(v.name)).find(x => x.name === String(req.query.archivo || ''));
    if (!f || !/^\/(private\/)?files\//.test(f.file_url) || f.file_url.includes('..')) throw errorU(404, 'No se encontró la foto');
    const r = await fetch(d.ERP_URL + encodeURI(f.file_url).replace(/%25/g, '%'), { headers: { Authorization: d.ERP_AUTH }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw errorU(r.status === 404 ? 404 : 502, 'No se pudo abrir la foto en ERPNext');
    const tipo = r.headers.get('content-type') || '';
    res.setHeader('Content-Type', /^image\//.test(tipo) && !/svg/.test(tipo) ? tipo : 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(Buffer.from(await r.arrayBuffer()));
  });

  ruta('post', '/api/revision/foto', async (req, res, v) => {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(req.body.foto || ''))) throw errorU(400, 'Elige una foto JPG o PNG');
    if (!await subirFoto(req.body.foto, 'Venta Liverpool', v.name, `ticket-${v.name}.jpg`)) throw errorU(502, 'No se pudo guardar la foto');
    res.json({ ok: true });
  });

  // Corrige y confirma en un solo paso. Sin cambios = "todo está correcto".
  ruta('post', '/api/revision/ticket', async (req, res, v, p) => {
    const b = req.body || {}, x = b.datos || {}, comentario = texto(b.comentario, 300);
    if (v.estado === 'Cancelada') throw errorU(400, 'Ese ticket está cancelado');
    if (String(b.version || '') !== String(v.modified || '')) throw errorU(409, 'Alguien más cambió este ticket mientras lo revisabas. Vuelve a abrirlo.', { codigo: 'cambio' });
    const nomTipo = (t) => (t === 'Mercancía' ? 'Producto' : t); // en ERPNext se guarda "Mercancía"
    const monto = Math.round(Number(String(x.monto == null ? '' : x.monto).replace(/[$,\s]/g, '')) * 100) / 100, dcto = texto(x.dcto, 60), fecha = String(x.fecha || ''), hora = horaDe(x.hora), tipo = x.tipo === 'Servicio' ? 'Servicio' : 'Mercancía';
    if (!(monto > 0)) throw errorU(400, 'Escribe el monto del ticket');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(Date.parse(fecha))) throw errorU(400, 'Escribe la fecha del ticket');
    if (fecha > fechaHoraMX().slice(0, 10)) throw errorU(400, 'La fecha es futura');
    if (tipo !== v.tipo && v.entrada_inventario) throw errorU(400, 'Esta venta ya descontó productos del inventario. Para cambiar el tipo, cancélala y regístrala de nuevo.');
    const antes = (v.vendedores || []).map(y => ({ id: y.empleado, pct: Number(y.porcentaje) || 0 }));
    let vend = antes;
    if (x.vendedor !== undefined && !(antes.length > 1 && x.vendedor === '*')) { // '*' = se deja el reparto que tenía
      vend = x.vendedor ? [{ id: String(x.vendedor), pct: 100 }] : [];
      if (vend.length && !antes.some(y => y.id === vend[0].id) && !(await d.carga.vendedoresDe(v.tienda)).some(y => y.id === vend[0].id)) throw errorU(400, 'Ese vendedor no es de esta tienda');
    }
    const falta = [!dcto && 'sin Dcto', !vend.length && 'sin vendedor'].filter(Boolean);
    if (falta.length && !comentario) throw errorU(400, `El ticket queda ${falta.join(' y ')}. Explica por qué en el comentario.`);
    if (!b.aceptarRepetido) {
      const rep = await repetidosDe(v, dcto, fecha);
      if (rep.length) throw errorU(409, 'Hay otro ticket con el mismo Dcto y fecha.', { codigo: 'repetido', repetidos: rep });
    }
    const productos = x.productos === undefined ? v.ticket_productos || '' : texto(x.productos, 600), c = [], dif = (n, a, z) => { if (String(a) !== String(z)) c.push(`${n}: ${a || '—'} → ${z || '—'}`); };
    dif('fecha', v.fecha || '', fecha); if (hora) dif('hora', horaDe(v.hora), hora); dif('Dcto', v.dcto || '', dcto); if (Math.abs((Number(v.monto) || 0) - monto) > 0.004) c.push(`monto: ${dinero(v.monto)} → ${dinero(monto)}`); dif('tipo', nomTipo(v.tipo), nomTipo(tipo)); dif('productos', v.ticket_productos || '', productos);
    const firma = (l) => l.map(y => y.id + ':' + y.pct).join(','), nombres = Object.fromEntries((await d.carga.vendedoresDe(v.tienda)).map(y => [y.id, y.nombre]));
    if (firma(antes) !== firma(vend)) dif('vendedor', antes.map(y => nombres[y.id] || y.id).join(' y '), vend.map(y => nombres[y.id] || y.id).join(''));
    // Facialistas que ayudaron: se anota, sin porcentaje. Sin el dato no se tocan.
    const facAntes = String(v.facialistas || '').split(',').map(y => y.trim()).filter(Boolean); let fac = facAntes;
    if (Array.isArray(x.facialistas)) {
      fac = [...new Set(x.facialistas.map(String))].slice(0, 6);
      if (fac.some(y => !facAntes.includes(y) && !nombres[y])) throw errorU(400, 'Esa persona no es de esta tienda');
    }
    fac = fac.filter(y => !vend.some(z => z.id === y)); const nomF = (l) => l.map(y => nombres[y] || y).join(' y ');
    if (facAntes.join() !== fac.join()) dif('colaboró', nomF(facAntes), nomF(fac));
    const ahora = fechaHoraMX(), linea = `${ahora.slice(0, 16)} · ${p.quien}: ${c.length ? c.join('; ') : 'todo correcto'}${b.aceptarRepetido ? '; Dcto repetido aceptado' : ''}${comentario ? ' · ' + comentario : ''}`;
    const datos = { fecha, dcto, monto, tipo, ticket_productos: productos, por_verificar: 0, revisado_en: ahora, revisado_por: p.quien, revision: [v.revision, linea].filter(Boolean).join('\n').slice(-6000) };
    if (hora && hora !== horaDe(v.hora)) datos.hora = hora + ':00';
    if (Number(v.por_verificar)) datos.verificada_en = ahora;
    if (firma(antes) !== firma(vend)) datos.vendedores = vend.map(y => ({ empleado: y.id, porcentaje: y.pct }));
    if (facAntes.join() !== fac.join()) datos.facialistas = fac.join(',');
    await erp(url(v.name), { method: 'PUT', body: JSON.stringify(datos) });
    console.log(`[revision] ${v.name} · ${linea}`);
    res.json({ ok: true, cambios: c });
  });

  ruta('post', '/api/revision/cancelar', async (req, res, v, p) => {
    const motivo = texto(req.body.motivo, 300);
    if (!motivo) throw errorU(400, 'Escribe por qué se cancela');
    if (v.estado === 'Cancelada') return res.json({ ok: true });
    let nota = v.nota_inventario || '';
    if (v.entrada_inventario) {
      try { await erp('/api/method/frappe.client.cancel', { method: 'POST', body: JSON.stringify({ doctype: 'Stock Entry', name: v.entrada_inventario }) }); nota = 'Inventario regresado al cancelar'; }
      catch (e) { nota = 'No se pudo regresar el inventario: ' + e.message; }
    }
    const ahora = fechaHoraMX();
    await erp(url(v.name), { method: 'PUT', body: JSON.stringify({ estado: 'Cancelada', motivo_cancelacion: `${motivo} · ${p.quien}`.slice(0, 500), nota_inventario: nota, revisado_en: ahora, revisado_por: p.quien, revision: [v.revision, `${ahora.slice(0, 16)} · ${p.quien}: cancelado · ${motivo}`].filter(Boolean).join('\n').slice(-6000) }) });
    res.json({ ok: true, inventario: nota });
  });
};
