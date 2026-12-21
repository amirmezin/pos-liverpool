// ─────────────────────────────────────────────────────────────────────────
// Carga manual de tickets por foto (página /reportes → "Subir tickets").
//
// Se sube una foto a la vez: la IA la lee, se revisa en pantalla y luego se
// registra como Venta Liverpool con la foto adjunta y origen "Carga manual".
// Mismas reglas contra duplicados que el bot y la tablet: tienda + Docto
// (sin ceros a la izquierda) + fecha. La misma foto subida dos veces tampoco
// se duplica (id_local = huella de la foto).
//
//  GET  /api/carga/vendedores?tienda=…        → vendedores y gerentes
//  POST /api/carga/leer      { tienda, foto }  → datos leídos + avisos
//  POST /api/carga/registrar { tienda, venta } → folio de ERPNext
//  (todas con la clave de reportes en el encabezado X-Reportes-Llave)
// ─────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');

module.exports = function montarCarga(app, d) {
  const { erp, listaERP, conCache, fechaHoraMX, subirFoto, llaveCompu, leerConIA, aVenta } = d;
  const enc = encodeURIComponent;
  const sinCeros = (x) => String(x || '').trim().replace(/^0+(?=\d)/, '');
  const fechaOk = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ''));
  const huella = (foto) => crypto.createHash('sha256').update(String(foto || '').replace(/^data:[^,]+,/, '')).digest('hex').slice(0, 24);

  function permitido(req, res) {
    if (llaveCompu(req.get('X-Reportes-Llave') || req.query.llave)) return true;
    res.status(401).json({ ok: false, error: 'Clave incorrecta. Vuelve a entrar.' });
    return false;
  }
  async function tiendaValida(nombre) {
    const t = await conCache('tiendas', 5 * 60 * 1000, () => listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']]));
    return t.some(x => x.name === nombre) ? nombre : null;
  }
  async function vendedoresDe(tienda) {
    return conCache('carga-vend:' + tienda, 60 * 1000, async () => {
      const campos = ['name', 'employee_name', 'first_name', 'last_name', 'designation'];
      const [v, g] = await Promise.all([
        listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Vendedor Liverpool'], ['branch', '=', tienda]]),
        listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Gerente Liverpool']]),
      ]);
      const nombre = (e) => [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name || e.name;
      return v.map(e => ({ id: e.name, nombre: nombre(e), puesto: 'Vendedor' }))
        .concat(g.map(e => ({ id: e.name, nombre: nombre(e), puesto: 'Gerente' })))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
    });
  }
  // ¿Ya existe este ticket? Por la misma foto o por tienda + Docto + fecha.
  async function buscarRepetida(tienda, dcto, fecha, idLocal) {
    if (idLocal) {
      const misma = await listaERP('Venta Liverpool', ['name', 'estado'], [['id_local', '=', idLocal]]);
      if (misma.length) return { id: misma[0].name, motivo: 'Esta misma foto ya se subió' };
    }
    if (!dcto || !fechaOk(fecha)) return null;
    const mismas = await listaERP('Venta Liverpool', ['name', 'dcto', 'origen', 'id_local'], [['tienda', '=', tienda], ['dcto', 'like', '%' + sinCeros(dcto)], ['estado', '!=', 'Cancelada'], ['fecha', '=', fecha]], { limit_page_length: '50' });
    const p = mismas.find(x => sinCeros(x.dcto) === sinCeros(dcto));
    if (!p) return null;
    const origen = p.origen || (/^wa-/.test(p.id_local || '') ? 'WhatsApp' : 'Tablet');
    return { id: p.name, motivo: `Ya está registrado (${origen})` };
  }
  // El VEND de Liverpool que ya se asignó antes a alguien en esta tienda.
  async function vendedorPorVend(tienda, vend) {
    if (!vend) return null;
    try {
      const filas = await listaERP('Venta Liverpool', ['name', 'vendedores.empleado as emp'], [['tienda', '=', tienda], ['ticket_vend', '=', vend]], { order_by: 'creation desc', limit_page_length: '20' });
      const f = filas.find(x => x.emp);
      return f ? f.emp : null;
    } catch (e) { return null; }
  }

  app.get('/api/carga/vendedores', async (req, res) => {
    if (!permitido(req, res)) return;
    try {
      const tienda = await tiendaValida(String(req.query.tienda || ''));
      if (!tienda) return res.status(400).json({ ok: false, error: 'Elige una tienda' });
      res.json({ ok: true, vendedores: await vendedoresDe(tienda) });
    } catch (e) { res.status(502).json({ ok: false, error: 'No se pudo leer ERPNext: ' + e.message }); }
  });

  app.post('/api/carga/leer', async (req, res) => {
    if (!permitido(req, res)) return;
    const b = req.body || {};
    try {
      const tienda = await tiendaValida(String(b.tienda || ''));
      if (!tienda) return res.status(400).json({ ok: false, error: 'Elige una tienda' });
      const leido = aVenta(await leerConIA(b.foto));
      const idLocal = 'carga-' + huella(b.foto);
      const avisos = [];
      if (!leido.esVoucher) avisos.push('No parece un ticket de venta');
      if (leido.esVoucher && !leido.dcto) avisos.push('No se leyó el Docto');
      if (leido.esVoucher && !leido.monto) avisos.push('No se leyó el monto');
      if (leido.esVoucher && !leido.fecha) avisos.push('No se leyó la fecha');
      if (leido.confianza && leido.confianza !== 'alta') avisos.push('Lectura con confianza ' + leido.confianza);
      if (leido.montoAMano) avisos.push('Monto escrito a mano');
      const repetida = await buscarRepetida(tienda, leido.dcto, leido.fecha, idLocal);
      const sugerido = await vendedorPorVend(tienda, leido.vend);
      console.log(`[carga] ${tienda}: dcto ${leido.dcto || '—'} · $${leido.monto ?? '—'} · ${leido.fecha || 'sin fecha'}${repetida ? ' · repetida ' + repetida.id : ''}`);
      res.json({ ok: true, leido, idLocal, avisos, repetida, vendedorSugerido: sugerido });
    } catch (e) {
      console.error('[carga] lectura:', e.message);
      res.status(e.estado || 502).json({ ok: false, error: e.message });
    }
  });

  app.post('/api/carga/registrar', async (req, res) => {
    if (!permitido(req, res)) return;
    const b = req.body || {};
    const v = b.venta || {};
    try {
      const tienda = await tiendaValida(String(b.tienda || ''));
      if (!tienda) return res.status(400).json({ ok: false, error: 'Elige una tienda' });
      const monto = Math.round(Number(v.monto) * 100) / 100;
      const dcto = String(v.dcto || '').trim().slice(0, 60);
      if (!(monto > 0)) return res.status(400).json({ ok: false, error: 'Falta el monto' });
      if (!dcto) return res.status(400).json({ ok: false, error: 'Falta el Docto' });
      if (!fechaOk(v.fecha)) return res.status(400).json({ ok: false, error: 'Falta la fecha del ticket' });
      if (v.fecha > fechaHoraMX().slice(0, 10)) return res.status(400).json({ ok: false, error: 'La fecha es futura' });
      const idLocal = v.foto ? 'carga-' + huella(v.foto) : 'carga-' + crypto.randomBytes(8).toString('hex');
      const repetida = await buscarRepetida(tienda, dcto, v.fecha, idLocal);
      if (repetida) return res.json({ ok: true, repetida: true, id: repetida.id, motivo: repetida.motivo });

      let vendedores = [];
      if (v.vendedor) {
        const lista = await vendedoresDe(tienda);
        if (!lista.some(x => x.id === v.vendedor)) return res.status(400).json({ ok: false, error: 'Ese vendedor no es de esta tienda' });
        vendedores = [{ empleado: v.vendedor, porcentaje: 100 }];
      }
      const corto = (x, n) => String(x || '').trim().slice(0, n);
      const hora = /^\d{1,2}:\d{2}$/.test(String(v.hora || '')) ? String(v.hora).padStart(5, '0') + ':00' : '00:00:00';
      const notas = ['Carga manual desde /reportes'];
      if (!vendedores.length) notas.push('Sin vendedor asignado');
      if (v.corregido) notas.push('Datos corregidos a mano al subir');
      const venta = (await erp('/api/resource/Venta%20Liverpool', { method: 'POST', body: JSON.stringify({
        tienda, fecha: v.fecha, hora, estado: 'Registrada', metodo: 'Foto del voucher', id_local: idLocal,
        monto, dcto, tipo: v.tipo === 'servicio' ? 'Servicio' : 'Mercancía', vendedores, articulos: [],
        por_verificar: vendedores.length ? 0 : 1,
        nota_inventario: notas.concat('Sin artículos: no se descontó del inventario').join(' · '),
        origen: 'Carga manual', registrado_en: fechaHoraMX(),
        ticket_term: corto(v.term, 20), ticket_tda: corto(v.tda, 20), ticket_vend: corto(v.vend, 30),
        ticket_productos: corto(v.productos, 600), lectura_confianza: corto(v.confianza, 20),
        lectura_notas: [v.montoAMano ? 'Monto escrito a mano' : '', v.regalo ? 'Ticket de regalo' : '', corto(v.notas, 300)].filter(Boolean).join(' · '),
      }) })).data;
      let foto = false;
      if (v.foto) { try { foto = await subirFoto(v.foto, 'Venta Liverpool', venta.name, `voucher-${venta.name}.jpg`); } catch (e) { console.error('[carga] foto:', e.message); } }
      console.log(`[carga] Venta ${venta.name} · ${tienda} · dcto ${dcto} · $${monto}`);
      res.json({ ok: true, creada: true, id: venta.name, foto });
    } catch (e) {
      console.error('[carga] registrar:', e.message, e.cuerpo ? JSON.stringify(e.cuerpo).slice(0, 300) : '');
      res.status(e.cuerpo ? 422 : 502).json({ ok: false, error: (e.cuerpo ? 'ERPNext no aceptó la venta: ' : 'No se pudo registrar: ') + e.message });
    }
  });
};
