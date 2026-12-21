// ─────────────────────────────────────────────────────────────────────────
//  Horario semanal del personal de cada tienda ("Horario Liverpool").
//  Solo un gerente de la tienda o un admin lo define o lo cambia, con su
//  contraseña (permiso de usuarios.js en el encabezado X-POS-Autoriza).
//  Una vez guardado queda bloqueado: para volver a cambiarlo se pide de
//  nuevo la contraseña.
//
//    GET  /api/horarios?semana=AAAA-MM-DD   (lunes de la semana)
//    POST /api/horarios                     { semana, turnos: [...] }
// ─────────────────────────────────────────────────────────────────────────
const DT = 'Horario Liverpool';
const URL_DT = '/api/resource/' + encodeURIComponent(DT);

module.exports = function montarHorarios(app, d) {
  const { erp, listaERP, fechaHoraMX, personalDeTienda } = d;
  const enc = encodeURIComponent;
  const errorU = (estado, msg, codigo) => Object.assign(new Error(msg), { estado, usuario: true, codigo });
  function falla(res, e) {
    if (e.usuario) return res.status(e.estado).json({ error: e.message, codigo: e.codigo });
    console.error('[horarios]', e.message);
    res.status(502).json({ error: 'No se pudo leer ERPNext: ' + e.message });
  }
  const esLunes = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f || '')) && new Date(f + 'T12:00:00Z').getUTCDay() === 1;
  const hora = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''));

  async function deSemana(tienda, semana) {
    const filas = await listaERP(DT, ['name'], [['tienda', '=', tienda], ['semana', '=', semana]], { limit_page_length: '1' });
    if (!filas.length) return null;
    return (await erp(`${URL_DT}/${enc(filas[0].name)}`)).data;
  }
  const aTurnos = (doc) => (doc.turnos || []).map(t => ({ empleado: t.empleado, dia: Number(t.dia), entrada: t.entrada || '', salida: t.salida || '', descanso: !!Number(t.descanso) }));

  app.get('/api/horarios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.json({ existe: false, turnos: [] });
    const semana = String(req.query.semana || '');
    try {
      if (!esLunes(semana)) throw errorU(400, 'La semana debe empezar en lunes');
      const doc = await deSemana(req.tienda, semana);
      if (doc) return res.json({ semana, existe: true, bloqueado: !!Number(doc.bloqueado), guardadoPor: doc.guardado_por || '', guardadoEn: doc.guardado_en || '', turnos: aTurnos(doc) });
      // Sin horario esa semana: se ofrece el más reciente anterior para copiarlo.
      const prev = await listaERP(DT, ['name', 'semana'], [['tienda', '=', req.tienda], ['semana', '<', semana]], { order_by: 'semana desc', limit_page_length: '1' });
      const anterior = prev.length ? (await erp(`${URL_DT}/${enc(prev[0].name)}`)).data : null;
      res.json({ semana, existe: false, bloqueado: false, turnos: [], anterior: anterior ? { semana: anterior.semana, turnos: aTurnos(anterior) } : null });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/horarios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
    const b = req.body || {};
    try {
      const quien = d.usuarios ? await d.usuarios.permisoClave(req) : null;
      if (!quien) throw errorU(401, 'Para guardar horarios, un gerente o administrador debe escribir su contraseña', 'clave');
      if (!esLunes(b.semana)) throw errorU(400, 'La semana debe empezar en lunes');
      const personal = new Set((await personalDeTienda(req.tienda)).map(p => p.name));
      const vistos = new Set();
      const turnos = [];
      for (const t of Array.isArray(b.turnos) ? b.turnos : []) {
        const dia = Number(t.dia);
        if (!personal.has(t.empleado) || !(dia >= 0 && dia <= 6)) continue;
        const k = t.empleado + ':' + dia; if (vistos.has(k)) continue; vistos.add(k);
        if (t.descanso) { turnos.push({ empleado: t.empleado, dia, descanso: 1, entrada: '', salida: '' }); continue; }
        if (!hora(t.entrada) || !hora(t.salida)) continue;
        if (t.salida <= t.entrada) throw errorU(400, 'La salida debe ser después de la entrada (' + t.entrada + '–' + t.salida + ')');
        turnos.push({ empleado: t.empleado, dia, entrada: t.entrada, salida: t.salida, descanso: 0 });
      }
      const datos = { bloqueado: 1, guardado_por: quien.nombre, guardado_en: fechaHoraMX(), turnos };
      const doc = await deSemana(req.tienda, b.semana);
      if (doc) await erp(`${URL_DT}/${enc(doc.name)}`, { method: 'PUT', body: JSON.stringify(datos) });
      else await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign({ tienda: req.tienda, semana: b.semana }, datos)) });
      res.json({ ok: true, turnos: turnos.length, guardadoPor: quien.nombre });
    } catch (e) { falla(res, e); }
  });
};
