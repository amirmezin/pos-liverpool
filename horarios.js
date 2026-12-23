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
const ExcelJS = require('exceljs');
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

  const vista = (doc) => ({ existe: !!doc, guardadoPor: doc ? doc.guardado_por || '' : '', guardadoEn: doc ? doc.guardado_en || '' : '', turnos: doc ? aTurnos(doc) : [] });
  // Sin horario esa semana: se ofrece el más reciente anterior para copiarlo.
  async function anteriorA(tienda, semana) {
    const prev = await listaERP(DT, ['name', 'semana'], [['tienda', '=', tienda], ['semana', '<', semana]], { order_by: 'semana desc', limit_page_length: '1' });
    if (!prev.length) return null;
    const a = (await erp(`${URL_DT}/${enc(prev[0].name)}`)).data;
    return { semana: a.semana, turnos: aTurnos(a) };
  }
  // Guarda la semana completa (la tablet y el admin usan lo mismo).
  // version: guardadoEn que vio quien edita; si cambió, alguien más guardó.
  async function guardar(tienda, semana, lista, quien, version) {
    if (!esLunes(semana)) throw errorU(400, 'La semana debe empezar en lunes');
    const personal = new Set((await personalDeTienda(tienda)).map(p => p.name));
    const vistos = new Set(), turnos = [];
    for (const t of Array.isArray(lista) ? lista : []) {
      const dia = Number(t.dia);
      if (!personal.has(t.empleado) || !(dia >= 0 && dia <= 6)) continue;
      const k = t.empleado + ':' + dia; if (vistos.has(k)) continue; vistos.add(k);
      if (t.descanso) { turnos.push({ empleado: t.empleado, dia, descanso: 1, entrada: '', salida: '' }); continue; }
      if (!hora(t.entrada) || !hora(t.salida)) continue;
      if (t.salida <= t.entrada) throw errorU(400, 'La salida debe ser después de la entrada (' + t.entrada + '–' + t.salida + ')');
      turnos.push({ empleado: t.empleado, dia, entrada: t.entrada, salida: t.salida, descanso: 0 });
    }
    const doc = await deSemana(tienda, semana);
    if (version !== undefined && (doc ? doc.guardado_en || '' : '') !== version) throw errorU(409, 'Alguien más guardó este horario mientras lo editabas. Vuelve a abrirlo para no borrar sus cambios.', 'cambio');
    // Quien ya no está en la tienda conserva lo que tenía esa semana.
    if (doc) aTurnos(doc).filter(t => !personal.has(t.empleado)).forEach(t => turnos.push(Object.assign(t, { descanso: t.descanso ? 1 : 0 })));
    const datos = { bloqueado: 1, guardado_por: quien.nombre, guardado_en: fechaHoraMX(), turnos };
    if (doc) await erp(`${URL_DT}/${enc(doc.name)}`, { method: 'PUT', body: JSON.stringify(datos) });
    else await erp(URL_DT, { method: 'POST', body: JSON.stringify(Object.assign({ tienda, semana }, datos)) });
    return { ok: true, turnos: turnos.length, guardadoPor: quien.nombre, guardadoEn: datos.guardado_en };
  }

  app.get('/api/horarios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.json({ existe: false, turnos: [] });
    const semana = String(req.query.semana || '');
    try {
      if (!esLunes(semana)) throw errorU(400, 'La semana debe empezar en lunes');
      const doc = await deSemana(req.tienda, semana);
      if (doc) return res.json(Object.assign({ semana, bloqueado: !!Number(doc.bloqueado) }, vista(doc)));
      res.json({ semana, existe: false, bloqueado: false, turnos: [], anterior: await anteriorA(req.tienda, semana) });
    } catch (e) { falla(res, e); }
  });

  app.post('/api/horarios', async (req, res) => {
    if (!d.ERP_CONFIGURADO) return res.status(400).json({ error: 'ERPNext no está configurado' });
    const b = req.body || {};
    try {
      const quien = d.usuarios ? await d.usuarios.permisoClave(req) : null;
      if (!quien) throw errorU(401, 'Para guardar horarios, un gerente o administrador debe escribir su contraseña', 'clave');
      res.json(await guardar(req.tienda, b.semana, b.turnos, quien));
    } catch (e) { falla(res, e); }
  });

  // ── Desde /admin: el gerente ve y cambia sus tiendas; el admin, todas ──
  const NOMBRE_DIA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const fechaDia = (semana, n) => { const x = new Date(semana + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  function rutaAdmin(metodo, r, fn) {
    app[metodo](r, async (req, res) => {
      try {
        if (!d.ERP_CONFIGURADO) throw errorU(400, 'ERPNext no está configurado');
        const u = await d.usuarios.sesion(req);
        if (!u) throw errorU(401, 'Tu sesión terminó. Vuelve a entrar.', 'sesion');
        const tienda = String((metodo === 'get' ? req.query.tienda : (req.body || {}).tienda) || '').trim();
        const validas = (await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).map(x => x.name);
        if (!validas.includes(tienda)) throw errorU(400, 'Elige una tienda');
        if (u.rol !== 'Admin' && !u.tiendas.includes(tienda)) throw errorU(403, 'No tienes asignada ' + tienda);
        await fn(req, res, tienda, u);
      } catch (e) { falla(res, e); }
    });
  }
  const personas = async (tienda) => (await personalDeTienda(tienda)).map(p => ({ id: p.name, nombre: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.employee_name || p.name, puesto: p.designation || '' })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  rutaAdmin('get', '/api/admin/horarios', async (req, res, tienda) => {
    const semana = String(req.query.semana || '');
    if (!esLunes(semana)) throw errorU(400, 'La semana debe empezar en lunes');
    const [doc, gente, anterior] = await Promise.all([deSemana(tienda, semana), personas(tienda), anteriorA(tienda, semana)]);
    res.json(Object.assign({ tienda, semana, personas: gente, anterior }, vista(doc)));
  });
  rutaAdmin('post', '/api/admin/horarios', async (req, res, tienda, u) => {
    const b = req.body || {};
    res.json(await guardar(tienda, b.semana, b.turnos, { nombre: u.nombre }, String(b.version || '')));
  });

  // Plantilla de Excel: una fila por persona y una columna por día.
  rutaAdmin('get', '/api/admin/horarios/plantilla', async (req, res, tienda) => {
    const semana = String(req.query.semana || '');
    if (!esLunes(semana)) throw errorU(400, 'La semana debe empezar en lunes');
    const [doc, gente] = await Promise.all([deSemana(tienda, semana), personas(tienda)]);
    const de = {}; (doc ? aTurnos(doc) : []).forEach(t => { de[t.empleado + ':' + t.dia] = t.descanso ? 'Descanso' : t.entrada + '-' + t.salida; });
    const wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
    const ws = wb.addWorksheet('Horario');
    ws.columns = [{ width: 18 }, { width: 34 }].concat(NOMBRE_DIA.map(() => ({ width: 16, style: { numFmt: '@' } })));
    ws.addRow(['Tienda', tienda]); ws.addRow(['Semana del', semana]);
    ws.addRow(['Escribe el turno como 11:00-20:00 o la palabra Descanso. Vacío = sin turno. No cambies la columna Clave.']);
    ws.addRow(['Clave', 'Nombre'].concat(NOMBRE_DIA.map((n, i) => `${n} ${fechaDia(semana, i).slice(8)}/${fechaDia(semana, i).slice(5, 7)}`)));
    gente.forEach(p => ws.addRow([p.id, p.nombre].concat(NOMBRE_DIA.map((_, i) => de[p.id + ':' + i] || ''))));
    ['A1', 'A2'].forEach(c => { ws.getCell(c).font = { bold: true }; });
    const cab = ws.getRow(4); cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cab.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE10098' } }; c.alignment = { horizontal: 'center' }; });
    for (let r = 5; r < 5 + gente.length; r++) for (let c = 3; c <= 9; c++) { const x = ws.getRow(r).getCell(c); x.alignment = { horizontal: 'center' }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE6F4' } }; x.border = { bottom: { style: 'thin', color: { argb: 'FFE7E3EA' } }, right: { style: 'thin', color: { argb: 'FFE7E3EA' } } }; }
    ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }];
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  });

  // "11:00-20:00", "11 a 8pm", "9:30 – 18:30"… → { entrada, salida }.
  function leerTurno(x) {
    const s = String(x == null ? '' : x).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!s || s === '-' || s === '—') return null;
    if (/^(d|desc|descanso|libre|off)\.?$/.test(s)) return { descanso: true };
    const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.|hrs?|h)?\s*(?:-|–|—|a|al|\/)\s*(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.|hrs?|h)?$/.exec(s);
    if (!m) return { error: 'No se entiende "' + String(x).slice(0, 30) + '"' };
    const h = (hh, mm, suf) => { let n = Number(hh); const t = String(suf || '').replace(/\./g, ''); if (t === 'pm' && n < 12) n += 12; if (t === 'am' && n === 12) n = 0; return String(n).padStart(2, '0') + ':' + (mm || '00'); };
    const entrada = h(m[1], m[2], m[3]), salida = h(m[4], m[5], m[6]);
    if (!hora(entrada) || !hora(salida)) return { error: 'Hora inválida en "' + String(x).slice(0, 30) + '"' };
    if (salida <= entrada) return { error: `La salida (${salida}) debe ser después de la entrada (${entrada})` };
    return { entrada, salida, descanso: false };
  }
  rutaAdmin('post', '/api/admin/horarios/leer', async (req, res, tienda) => {
    const buf = Buffer.from(String(req.body.archivo || '').replace(/^data:[^,]*,/, ''), 'base64');
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buf); } catch (e) { throw errorU(400, 'No se pudo abrir. Usa la plantilla en formato .xlsx'); }
    const ws = wb.getWorksheet('Horario') || wb.worksheets[0];
    const txt = (c) => { const v = c.value; if (v instanceof Date) return v.toISOString().slice(0, 10); return String(c.text == null ? '' : c.text).trim(); };
    let cab = 0, deTienda = '', semana = '';
    ws.eachRow((r, n) => {
      const a = txt(r.getCell(1)).toLowerCase();
      if (a === 'tienda') deTienda = txt(r.getCell(2)); else if (a.startsWith('semana')) semana = txt(r.getCell(2)).slice(0, 10); else if (a === 'clave' && !cab) cab = n;
    });
    if (!cab) throw errorU(400, 'No encontré la fila con "Clave" y los días. Usa la plantilla.');
    if (deTienda && deTienda !== tienda) throw errorU(400, `Ese archivo es de ${deTienda} y tienes abierta ${tienda}`);
    if (!esLunes(semana)) throw errorU(400, 'La "Semana del" debe ser un lunes con formato AAAA-MM-DD');
    const col = {}; ws.getRow(cab).eachCell((c, n) => { const t = txt(c).toLowerCase(); const i = NOMBRE_DIA.findIndex(x => t.startsWith(x.toLowerCase())); if (i >= 0) col[i] = n; });
    if (Object.keys(col).length < 7) throw errorU(400, 'Faltan columnas de días en el archivo');
    const gente = new Map((await personas(tienda)).map(p => [p.id, p])), turnos = [], errores = [], vistos = new Set();
    for (let r = cab + 1; r <= ws.rowCount; r++) {
      const fila = ws.getRow(r), id = txt(fila.getCell(1)), nombre = txt(fila.getCell(2));
      if (!id && !nombre) continue;
      const p = gente.get(id);
      if (!p) { errores.push(`Fila ${r}: ${nombre || id} no es de ${tienda}`); continue; }
      if (vistos.has(id)) { errores.push(`Fila ${r}: ${p.nombre} está repetido`); continue; } vistos.add(id);
      for (let i = 0; i < 7; i++) { const t = leerTurno(txt(fila.getCell(col[i]))); if (!t) continue; if (t.error) errores.push(`${p.nombre}, ${NOMBRE_DIA[i].toLowerCase()}: ${t.error}`); else turnos.push({ empleado: id, dia: i, entrada: t.entrada || '', salida: t.salida || '', descanso: !!t.descanso }); }
    }
    res.json({ ok: true, semana, turnos, errores, faltan: [...gente.values()].filter(p => !vistos.has(p.id)).map(p => p.nombre) });
  });
};
