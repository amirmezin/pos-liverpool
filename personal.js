// ─────────────────────────────────────────────────────────────────────────
// Altas y bajas del personal en el POS (página /admin → Altas y bajas).
//
// El expediente laboral vive en ERPNext y lo lleva RH: aquí NO se cambia. Lo
// que se controla es quién puede usar el POS y en qué tienda. Cada movimiento
// queda en "Movimiento Personal Liverpool"; el último de cada persona manda:
//   Baja                             no aparece ni registra nada en el POS
//   Alta, Reingreso, Cambio de tienda  aparece en esa tienda
// Sin movimientos vale lo de ERPNext (puesto Vendedor Liverpool y sucursal).
//
//  GET  /api/admin/personal          personas, avisos e historial
//  GET  /api/admin/personal/excel    lo mismo en Excel
//  POST /api/admin/personal/alta     { empleado, tienda, comentario }
//  POST /api/admin/personal/funcion  { empleado, funcion: Facialista | Vendedor }
//  POST /api/admin/personal/baja     { empleado, motivo, comentario, borrarRostro }
// ─────────────────────────────────────────────────────────────────────────
const ExcelJS = require('exceljs');
const DT = 'Movimiento Personal Liverpool';
const MOTIVOS = ['Renuncia', 'Término de contrato', 'Abandono de trabajo', 'Cambio de área', 'Incapacidad o permiso', 'Era de prueba', 'Otro'];

module.exports = function crearPersonal(d) {
  const { erp, listaERP, cache, fechaHoraMX } = d;
  const enc = encodeURIComponent, url = (dt, n) => '/api/resource/' + enc(dt) + (n ? '/' + enc(n) : '');
  const errorU = (estado, m) => Object.assign(new Error(m), { estado, usuario: true });
  const LIM = { limit_page_length: '100000' };
  const nombreDe = (e) => [e.first_name, e.last_name].filter(Boolean).join(' ') || e.employee_name || e.name;

  // Último movimiento de cada persona. Si ERPNext falla se usa lo último
  // leído: una baja no debe revivir por un error de conexión.
  let ultimo = { t: 0, v: null };
  async function movimientos() {
    if (ultimo.v && Date.now() - ultimo.t < 30 * 1000) return ultimo.v;
    try {
      const l = await listaERP(DT, ['name', 'empleado', 'usuario', 'nombre', 'tipo', 'tienda', 'tienda_anterior', 'motivo', 'comentario', 'registrado_por', 'registrado_en', 'creation'], [], Object.assign({ order_by: 'creation desc' }, LIM));
      const de = new Map(), funcion = new Map(); // usuarios sin empleado ligado: u:usuario
      // "Función" solo dice si es facialista: no cambia su tienda ni su estado.
      l.forEach(m => { const k = m.empleado || 'u:' + m.usuario, x = m.tipo === 'Función' ? funcion : de; if (!x.has(k)) x.set(k, m); });
      ultimo = { t: Date.now(), v: { lista: l, de, funcion } };
    } catch (e) {
      if (!ultimo.v) { if (e.estado !== 404 && e.estado !== 403) throw e; ultimo = { t: Date.now(), v: { lista: [], de: new Map(), funcion: new Map() } }; }
      else console.error('[personal] se usa lo último leído:', e.message);
    }
    return ultimo.v;
  }
  function olvidar() {
    ultimo.t = 0;
    [...cache.keys()].filter(k => /^(vend:|vendids:|rostros:|carga-vend:|vendbot:|usuarios)/.test(k)).forEach(k => cache.delete(k));
  }
  const facialistas = async () => new Set([...(await movimientos()).funcion.values()].filter(m => m.motivo === 'Facialista').map(m => m.empleado));
  const deBaja = async (empleado) => { const m = (await movimientos()).de.get(empleado); return !!m && m.tipo === 'Baja'; };

  // Vendedores de una tienda: los de ERPNext con esa sucursal, menos bajas y
  // quienes se movieron, más quienes se asignaron aquí. conBajas: para leer
  // tickets viejos, donde sí puede aparecer alguien que ya no está.
  async function vendedores(tienda, campos, conBajas) {
    const [base, { de }] = await Promise.all([listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Vendedor Liverpool'], ['branch', '=', tienda]]), movimientos()]);
    const quedan = base.filter(e => { const m = de.get(e.name); return !m || (m.tipo === 'Baja' ? conBajas : m.tienda === tienda); });
    const ya = new Set(base.map(e => e.name)), extra = [...de.values()].filter(m => m.empleado && m.tipo !== 'Baja' && m.tienda === tienda && !ya.has(m.empleado)).map(m => m.empleado);
    if (!extra.length) return quedan;
    return quedan.concat(await listaERP('Employee', campos, [['status', '=', 'Active'], ['name', 'in', extra]]));
  }
  const sinBajas = async (lista) => { const { de } = await movimientos(); return lista.filter(e => { const m = de.get(e.name); return !m || m.tipo !== 'Baja'; }); };
  // Une vendedores y gerentes sin repetir a quien esté en las dos listas.
  const unir = (v, g) => { const ya = new Set(g.map(x => x.name)); return v.filter(x => !ya.has(x.name)).concat(g); };

  function montar(app, usuarios) {
    function ruta(metodo, r, fn) {
      app[metodo](r, usuarios.conSesion(true), async (req, res) => {
        try { await fn(req, res, req.usuarioPOS); } catch (e) {
          if (e.usuario) return res.status(e.estado).json({ error: e.message });
          console.error('[personal]', r, e.message); res.status(502).json({ error: 'ERPNext no respondió bien: ' + e.message });
        }
      });
    }
    async function leer() {
      const C = ['name', 'employee_name', 'first_name', 'last_name', 'designation', 'branch', 'status'];
      const [base, { lista, de, funcion }, us] = await Promise.all([listaERP('Employee', C, [['designation', 'in', ['Vendedor Liverpool', 'Gerente Liverpool']], ['status', '=', 'Active']], LIM), movimientos(), usuarios.lista()]);
      const m = new Map(base.map(e => [e.name, e])), uDe = new Map(us.filter(u => u.empleado).map(u => [u.empleado, u]));
      const faltan = [...new Set([...de.keys(), ...uDe.keys()])].filter(id => !m.has(id) && !id.startsWith('u:'));
      if (faltan.length) (await listaERP('Employee', C, [['name', 'in', faltan]], LIM)).forEach(e => m.set(e.name, e));
      const ids = [...m.keys()], hace = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
      const [rostros, checks] = ids.length ? await Promise.all([
        listaERP('Rostro Liverpool', ['empleado', 'muestras'], [['activo', '=', 1], ['empleado', 'in', ids]], LIM),
        listaERP('Employee Checkin', ['employee', 'time'], [['employee', 'in', ids], ['time', '>=', hace + ' 00:00:00']], Object.assign({ order_by: 'time desc' }, LIM)),
      ]) : [[], []];
      const cara = new Set(rostros.filter(r => Number(r.muestras) > 0).map(r => r.empleado)), ult = {}; checks.forEach(c => { if (!ult[c.employee]) ult[c.employee] = String(c.time).slice(0, 16); });
      const personas = [...m.values()].map(e => {
        const mov = de.get(e.name), u = uDe.get(e.name), activoRH = e.status === 'Active', ger = u && u.rol === 'Gerente';
        const tiendas = u && u.rol === 'Admin' ? ['*'] : ger ? u.tiendas : mov ? [mov.tienda].filter(Boolean) : e.designation === 'Vendedor Liverpool' && e.branch ? [e.branch] : [];
        const baja = mov && mov.tipo === 'Baja';
        return { id: e.name, nombre: nombreDe(e), puesto: u ? (u.rol === 'Admin' ? 'Administrador' : 'Gerente') : /Gerente/.test(e.designation || '') ? 'Gerente' : 'Vendedor', facialista: (funcion.get(e.name) || {}).motivo === 'Facialista', puestoRH: e.designation || '', sucursalRH: e.branch || '',
          estado: baja ? 'Baja' : activoRH ? 'Activo' : 'Baja en RH', tiendas: baja ? [mov.tienda].filter(Boolean) : tiendas,
          usuario: u ? { id: u.id, usuario: u.usuario, activo: u.activo, tienePin: u.tienePin } : null, rostro: cara.has(e.name), ultimo: ult[e.name] || '', desde: mov ? String(mov.registrado_en || '').slice(0, 16) : '', motivo: baja ? [mov.motivo, mov.comentario].filter(Boolean).join(': ') : '' };
      });
      us.filter(u => !u.empleado).forEach(u => { const mov = de.get('u:' + u.usuario); personas.push({ id: 'u:' + u.usuario, nombre: u.nombre, puesto: u.rol === 'Admin' ? 'Administrador' : 'Gerente', puestoRH: '', sucursalRH: '', sinLigar: true, estado: u.activo ? 'Activo' : 'Baja', tiendas: u.tiendas, usuario: { id: u.id, usuario: u.usuario, activo: u.activo, tienePin: u.tienePin }, rostro: false, ultimo: '', desde: mov ? String(mov.registrado_en || '').slice(0, 16) : '', motivo: !u.activo && mov && mov.tipo === 'Baja' ? [mov.motivo, mov.comentario].filter(Boolean).join(': ') : '' }); });
      personas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      const avisos = [], sueltos = personas.some(p => p.sinLigar && p.estado === 'Activo' && p.puesto === 'Gerente');
      personas.forEach(p => {
        if (p.estado !== 'Activo' && p.usuario && p.usuario.activo) avisos.push({ id: p.id, texto: `${p.nombre} ya no está activo${p.estado === 'Baja en RH' ? ' en RH' : ''}, pero su usuario todavía puede entrar.`, accion: 'baja' });
        else if (p.sinLigar && p.estado === 'Activo' && p.puesto === 'Gerente') avisos.push({ id: p.id, texto: `${p.nombre} no está ligado a su empleado de ERPNext. Lígalo para que su check in y sus ventas queden a su nombre.`, accion: 'ligar' });
        else if (p.estado === 'Activo' && !p.tiendas.length && !(sueltos && p.puesto === 'Gerente')) avisos.push({ id: p.id, texto: `${p.nombre} (${p.puesto.toLowerCase()}) no tiene tienda: no aparece en ninguna tablet.`, accion: p.puesto === 'Vendedor' ? 'alta' : 'usuario' });
      });
      return { personas, avisos, historial: lista.slice(0, 300).map(x => ({ fecha: String(x.registrado_en || '').slice(0, 16), nombre: x.nombre || x.empleado, tipo: x.tipo, tienda: x.tienda || '', antes: x.tienda_anterior || '', motivo: [x.motivo, x.comentario].filter(Boolean).join(': '), por: x.registrado_por || '' })) };
    }
    ruta('get', '/api/admin/personal', async (req, res) => res.json(Object.assign({ motivos: MOTIVOS }, await leer())));
    ruta('get', '/api/admin/personal/excel', async (req, res) => {
      const x = await leer(), wb = new ExcelJS.Workbook(); wb.creator = 'POS Liverpool';
      const hoja = (n, cols, filas) => { const ws = wb.addWorksheet(n); ws.columns = cols.map(c => ({ header: c[0], key: c[1], width: c[2] })); const r = ws.getRow(1); r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE10098' } }; ws.views = [{ state: 'frozen', ySplit: 1 }]; filas.forEach(f => ws.addRow(f)); };
      hoja('Personal', [['Nombre', 'nombre', 36], ['Puesto', 'puesto', 16], ['Función', 'fun', 14], ['Tienda', 't', 30], ['Estado', 'estado', 14], ['Usuario', 'u', 22], ['Rostro', 'r', 10], ['Última entrada o salida', 'ultimo', 22], ['Motivo de baja', 'motivo', 36], ['Clave', 'id', 16]], x.personas.map(p => Object.assign({}, p, { t: p.tiendas.join(', ').replace('*', 'Todas'), u: p.usuario ? p.usuario.usuario : '', r: p.rostro ? 'Sí' : 'No', fun: p.facialista ? 'Facialista' : '' })));
      hoja('Historial', [['Fecha', 'fecha', 18], ['Nombre', 'nombre', 36], ['Movimiento', 'tipo', 18], ['Tienda', 'tienda', 24], ['Tienda anterior', 'antes', 24], ['Motivo', 'motivo', 40], ['Registró', 'por', 28]], x.historial);
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.send(Buffer.from(await wb.xlsx.writeBuffer()));
    });
    async function empleado(id) {
      const l = await listaERP('Employee', ['name', 'employee_name', 'first_name', 'last_name', 'designation', 'branch', 'status'], [['name', 'in', [String(id || '')]]]);
      if (!l.length) throw errorU(404, 'No existe ese empleado en ERPNext');
      return l[0];
    }
    const anotar = (x) => erp(url(DT), { method: 'POST', body: JSON.stringify(Object.assign({ registrado_en: fechaHoraMX() }, x)) });
    const texto = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);

    ruta('post', '/api/admin/personal/alta', async (req, res, u) => {
      const b = req.body || {};
      if (/^u:/.test(b.empleado || '')) { // usuario sin empleado: solo se le devuelve el acceso
        const s = (await usuarios.lista()).find(x => !x.empleado && 'u:' + x.usuario === b.empleado);
        if (!s) throw errorU(404, 'No existe ese usuario');
        if (s.activo) throw errorU(409, s.nombre + ' ya está activo');
        await usuarios.activar(s.id);
        await anotar({ usuario: s.usuario, nombre: s.nombre, tipo: 'Reingreso', tienda: s.rol === 'Gerente' ? s.tiendas[0] || null : null, comentario: texto(b.comentario, 300), registrado_por: u.nombre });
        olvidar();
        return res.json({ ok: true, tipo: 'Reingreso', aviso: 'Entra con la contraseña que ya tenía y debe poner un PIN nuevo.' });
      }
      const e = await empleado(b.empleado), tienda = texto(b.tienda, 80);
      if (e.status !== 'Active') throw errorU(400, 'RH lo tiene dado de baja en ERPNext. Primero deben reactivarlo ahí.');
      if (!(await listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']])).some(x => x.name === tienda)) throw errorU(400, 'Elige la tienda');
      ultimo.t = 0;
      const m = (await movimientos()).de.get(e.name), antes = m ? m.tienda : e.designation === 'Vendedor Liverpool' ? e.branch : null;
      const tipo = m && m.tipo === 'Baja' ? 'Reingreso' : antes && antes !== tienda ? 'Cambio de tienda' : 'Alta';
      if (tipo === 'Alta' && antes === tienda) throw errorU(409, `${nombreDe(e)} ya está activo en ${tienda}`);
      await anotar({ empleado: e.name, nombre: nombreDe(e), tipo, tienda, tienda_anterior: antes && antes !== tienda ? antes : null, comentario: texto(b.comentario, 300), registrado_por: u.nombre });
      olvidar();
      const suyo = (await usuarios.lista()).find(x => x.empleado === e.name);
      res.json({ ok: true, tipo, aviso: suyo && !suyo.activo ? 'Su usuario sigue desactivado. Si va a entrar al sistema, actívalo en la pestaña Usuarios.' : null });
    });
    ruta('post', '/api/admin/personal/funcion', async (req, res, u) => {
      const b = req.body || {}; if (!['Facialista', 'Vendedor'].includes(b.funcion)) throw errorU(400, 'Elige la función');
      const e = await empleado(b.empleado); ultimo.t = 0;
      const m = await movimientos(), mov = m.de.get(e.name), antes = (m.funcion.get(e.name) || {}).motivo || 'Vendedor';
      if (antes !== b.funcion) { await anotar({ empleado: e.name, nombre: nombreDe(e), tipo: 'Función', tienda: mov ? mov.tienda : e.branch || null, motivo: b.funcion, registrado_por: u.nombre }); olvidar(); }
      res.json({ ok: true });
    });
    ruta('post', '/api/admin/personal/baja', async (req, res, u) => {
      const b = req.body || {}, motivo = MOTIVOS.includes(b.motivo) ? b.motivo : null;
      if (!motivo) throw errorU(400, 'Elige el motivo');
      if (motivo === 'Otro' && !texto(b.comentario, 300)) throw errorU(400, 'Escribe el motivo en el comentario');
      if (/^u:/.test(b.empleado || '')) {
        const s = (await usuarios.lista()).find(x => !x.empleado && 'u:' + x.usuario === b.empleado);
        if (!s) throw errorU(404, 'No existe ese usuario');
        const cerrado = s.activo ? await usuarios.desactivar(s.id, u) : false;
        if (cerrado) await anotar({ usuario: s.usuario, nombre: s.nombre, tipo: 'Baja', tienda: s.rol === 'Gerente' ? s.tiendas[0] || null : null, motivo, comentario: texto(b.comentario, 300), registrado_por: u.nombre });
        olvidar();
        return res.json({ ok: true, usuarioCerrado: !!cerrado, rostroBorrado: false, aviso: null });
      }
      const e = await empleado(b.empleado);
      ultimo.t = 0;
      const m = (await movimientos()).de.get(e.name), suyo = (await usuarios.lista()).find(x => x.empleado === e.name);
      const tienda = m ? m.tienda : e.designation === 'Vendedor Liverpool' && e.branch ? e.branch : suyo && suyo.rol === 'Gerente' ? suyo.tiendas[0] : null;
      // Primero el acceso: si algo falla después, la persona ya no puede entrar.
      const cerrado = suyo && suyo.activo ? await usuarios.desactivar(suyo.id, u) : false;
      if (!m || m.tipo !== 'Baja') await anotar({ empleado: e.name, nombre: nombreDe(e), tipo: 'Baja', tienda: tienda || null, motivo, comentario: texto(b.comentario, 300), registrado_por: u.nombre });
      let rostro = false, aviso = null;
      if (b.borrarRostro !== false) { try { await erp(url('Rostro Liverpool', e.name), { method: 'PUT', body: JSON.stringify({ activo: 0, plantilla: '[]', muestras: 0 }) }); rostro = true; } catch (x) { if (x.estado !== 404) aviso = 'No se pudo borrar su rostro. Bórralo en Rostros y check in.'; } }
      olvidar();
      res.json({ ok: true, usuarioCerrado: !!cerrado, rostroBorrado: rostro, aviso });
    });
  }
  return { vendedores, sinBajas, unir, deBaja, facialistas, montar };
};
