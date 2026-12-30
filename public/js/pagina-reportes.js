// Dashboard Liverpool (/reportes): entrada, menú, periodo y las vistas de
// Ventas, Movimientos y Asistencia. Las demás viven en su propio archivo.
(function () {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dinero = (n) => (Number(n) < 0 ? '-$' : '$') + Math.abs(Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pesos = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-MX');
  const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const sumar = (f, dias) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };
  const corta = (t) => String(t || '').replace(/^Liverpool /, '');
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  // 2026-12-29 → "29 dic 2026"
  const fd = (f, anio = true) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(f || '')); return m ? Number(m[3]) + ' ' + MES[m[2] - 1] + (anio ? ' ' + m[1] : '') : esc(f); };
  const D = {
    res: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/>', ven: '<path d="M5 8h14l1 12H4zM9 11V7a3 3 0 0 1 6 0v4"/>', ses: '<path d="M12 3c.8 4.5 3 6.7 7.5 7.5C15 11.3 12.8 13.5 12 18c-.8-4.5-3-6.7-7.5-7.5C9 9.7 11.2 7.5 12 3zM19 16v5M16.5 18.5h5"/>',
    inv: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>', asi: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', aju: '<path d="M15 6l-6 6 6 6"/>', baj: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>', sub: '<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 20h14"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', der: '<path d="M9 6l6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', cam: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    his: '<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5"/>', sal: '<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4M6 12h9"/>', mas: '<path d="M5 7h14M5 12h14M5 17h14"/>', act: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/>',
  };
  const ic = (k, n = 20) => `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${D[k]}</svg>`;
  $$('[data-ic]').forEach((b) => b.insertAdjacentHTML('afterbegin', ic(b.dataset.ic, b.classList.contains('zona') ? 44 : 20)));

  let clave = '', sesion = '', llaveCarga = '', admin = false, tiendas = [], vista = '', rangoHoy = 'mes', salida = null;
  try { clave = sessionStorage.getItem('reportes-clave') || ''; sesion = localStorage.getItem('posLiverpool.sesion') || ''; } catch (e) {}
  // Acceso: la clave de reportes (compu) o la sesión de /admin (gerente o admin).
  const acceso = () => clave ? { llave: clave } : { sesion };

  // ── Vistas ────────────────────────────────────────────────────────────
  // s: sección del menú · f: de qué reporte salen los datos · sin: filtros que no usa
  const SECCIONES = [['resumen', 'Resumen', 'res'], ['ventas', 'Ventas', 'ven'], ['sesiones', 'Sesiones', 'ses'], ['inventario', 'Inventario', 'inv'], ['asistencia', 'Asistencia', 'asi']];
  const VISTAS = {
    resumen: { s: 'resumen', n: 'Resumen', excel: 'ventas' },
    reportes: { s: 'ventas', n: 'Vendedores', f: 'ventas' }, dias: { s: 'ventas', n: 'Por día', f: 'ventas' }, tickets: { s: 'ventas', n: 'Tickets', f: 'ventas' }, colaboraciones: { s: 'ventas', n: 'Colaboraciones', f: 'ventas' }, revisar: { s: 'ventas', n: 'Por revisar', f: 'ventas' }, facturas: { s: 'ventas', n: 'Facturas', f: 'facturas' },
    sesiones: { s: 'sesiones', n: 'Pago por persona', f: 'sesiones' }, semanas: { s: 'sesiones', n: 'Por semana', f: 'sesiones' }, dadas: { s: 'sesiones', n: 'Todas las sesiones', f: 'sesiones' }, citas: { s: 'sesiones', n: 'Citas por ticket', f: 'citas' },
    existencias: { s: 'inventario', n: 'Existencias', f: 'existencias', sin: 'fechas' }, productos: { s: 'inventario', n: 'Por producto', f: 'movimientos' }, movimientos: { s: 'inventario', n: 'Movimientos', f: 'movimientos' }, inventario: { s: 'inventario', n: 'Subir inventario', sin: 'todo' },
    asistencia: { s: 'asistencia', n: 'Asistencia', f: 'asistencia' },
    carga: { s: 'mas', n: 'Subir tickets', sin: 'todo' }, historial: { s: 'mas', n: 'Historial del bot', sin: 'todo' },
  };
  const puede = (v) => !!VISTAS[v] && (v === 'historial' ? admin : v === 'carga' ? !!clave || admin : true);
  $('#menu').innerHTML = SECCIONES.map(([id, n, i]) => `<button data-seccion="${id}" data-pestana="${Object.keys(VISTAS).find((v) => VISTAS[v].s === id)}">${ic(i)}${n}</button>`).join('') + `<button class="solo-cel" id="b-mas" aria-expanded="false">${ic('mas')}Más</button>`;
  const masAbierto = (si) => { document.body.classList.toggle('mas-abierto', si); $('#b-mas').setAttribute('aria-expanded', si); };
  $('#b-mas').addEventListener('click', () => masAbierto(!document.body.classList.contains('mas-abierto'))); $('#velo').addEventListener('click', () => masAbierto(false));

  function ir(v, op = {}) {
    if (!puede(v)) v = 'resumen';
    const x = VISTAS[v], cambia = v !== vista; vista = v; masAbierto(false); fechas(false);
    if (cambia) { lado(null); if (salida) { const fn = salida; salida = null; fn(); } }
    if (!op.atras && (location.hash.slice(1) || 'resumen') !== v) history[op.primera ? 'replaceState' : 'pushState'](null, '', '#' + v);
    $$('.menu [data-seccion]').forEach((b) => marcar(b, b.dataset.seccion === x.s)); $$('#extra [data-pestana]').forEach((b) => marcar(b, b.dataset.pestana === v));
    $('#titulo').textContent = x.s === 'mas' ? x.n : SECCIONES.find((s) => s[0] === x.s)[1];
    const subs = Object.keys(VISTAS).filter((k) => VISTAS[k].s === x.s); $('#pestanas').classList.toggle('oculto', subs.length < 2 || x.s === 'mas');
    $('#pestanas').innerHTML = subs.map((k) => `<button data-pestana="${k}" aria-pressed="${k === v}"${k === v ? ' class="activa"' : ''}>${VISTAS[k].n}${k === 'revisar' ? ' <b id="n-rev"></b>' : ''}</button>`).join(''); cuentaRev();
    const act = $('#pestanas .activa'); if (act) $('#pestanas').scrollLeft = act.offsetLeft - 60;
    $$('#vistas > .grupo').forEach((g) => g.classList.toggle('oculto', g.id !== 'g-' + x.f)); $$('#vistas .vista').forEach((s) => s.classList.toggle('oculto', s.id !== 'v-' + v));
    $('#p-filtros').classList.toggle('oculto', x.sin === 'todo'); $('#periodo').classList.toggle('oculto', x.sin === 'fechas'); $('#e-vista').classList.add('oculto');
    if (v === 'carga') verCarga();
    actualizarExcel(); document.dispatchEvent(new CustomEvent('vista', { detail: v })); return ver(false);
  }
  const marcar = (b, si) => { b.classList.toggle('activa', si); if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-pestana]'); if (b) ir(b.dataset.pestana); });
  window.addEventListener('popstate', () => { if (vista) ir(location.hash.slice(1) || 'resumen', { atras: true }); });
  function verCarga() { const falta = !clave && !llaveCarga; $('#c-clave').classList.toggle('oculto', !falta); $('#c-todo').classList.toggle('oculto', falta); }

  // ── Periodo y tienda ──────────────────────────────────────────────────
  function rango(tipo) {
    const h = hoy(), mes = h.slice(0, 8) + '01';
    if (tipo === 'hoy') return [h, h];
    if (tipo === 'ayer') return [sumar(h, -1), sumar(h, -1)];
    if (tipo === 'semana') return [sumar(h, -((new Date(h + 'T12:00:00Z').getUTCDay() + 6) % 7)), h];
    if (tipo === 'mes') return [mes, h];
    return [sumar(mes, -1).slice(0, 8) + '01', sumar(mes, -1)]; // mes pasado
  }
  function fechas(si) { $('#fechas').classList.toggle('oculto', !si); $('#b-fechas').setAttribute('aria-expanded', si); }
  function poner(tipo) {
    if (tipo) { const [a, z] = rango(tipo); $('#desde').value = a; $('#hasta').value = z; }
    const a = $('#desde').value, z = $('#hasta').value; rangoHoy = tipo || ['hoy', 'semana', 'mes', 'ayer', 'mes-pasado'].find((t) => rango(t).join() === [a, z].join()) || 'otras';
    $$('[data-rango]').forEach((b) => { b.classList.toggle('activa', b.dataset.rango === rangoHoy); b.setAttribute('aria-pressed', b.dataset.rango === rangoHoy); });
    const otras = !['hoy', 'semana', 'mes'].includes(rangoHoy); $('#b-fechas').classList.toggle('activa', otras);
    const mismo = a.slice(0, 4) === z.slice(0, 4) && a.slice(0, 4) === hoy().slice(0, 4);
    $('#b-fechas').textContent = !otras ? 'Otras fechas' : a === z ? fd(a, !mismo) : `${fd(a, !mismo)} al ${fd(z, !mismo)}`; actualizarExcel();
  }
  $$('[data-rango]').forEach((b) => b.addEventListener('click', () => { const igual = b.dataset.rango === rangoHoy; poner(b.dataset.rango); fechas(false); lado(null); ver(igual); }));
  $('#b-fechas').addEventListener('click', () => { const abrir = $('#fechas').classList.contains('oculto'); fechas(abrir); if (abrir) $('#desde').focus(); });
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#fechas, #b-fechas')) fechas(false); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || $('.fondo')) return; if (!$('#fechas').classList.contains('oculto')) { fechas(false); $('#b-fechas').focus(); } else if (document.body.classList.contains('mas-abierto')) masAbierto(false); else lado(null); });
  $('#b-ver').addEventListener('click', () => { if (!$('#desde').value || !$('#hasta').value) return; if ($('#desde').value > $('#hasta').value) { const a = $('#desde').value; $('#desde').value = $('#hasta').value; $('#hasta').value = a; } poner(); fechas(false); lado(null); ver(true); });
  $('#tienda').addEventListener('change', () => { lado(null); actualizarExcel(); ver(false); });
  $('#b-act').addEventListener('click', () => ver(true)); $('#b-reintentar').addEventListener('click', () => { if ($('#b-reintentar').dataset.salir) salir(); else ver(true); });

  function url(f, formato) {
    const p = new URLSearchParams({ ...acceso(), desde: f === 'existencias' ? hoy() : $('#desde').value, hasta: f === 'existencias' ? hoy() : $('#hasta').value, formato });
    if ($('#tienda').value) p.set('tienda', $('#tienda').value);
    if (f === 'ventas' && formato === 'json') p.set('detalle', 1);
    return '/api/reportes/' + f + '?' + p.toString();
  }
  const NOMBRE_EXCEL = { ventas: 'las ventas', facturas: 'las facturas', sesiones: 'las sesiones y su pago', citas: 'las citas por ticket', existencias: 'las existencias', movimientos: 'los movimientos', asistencia: 'la asistencia' };
  function actualizarExcel() {
    const f = vista && (VISTAS[vista].f || VISTAS[vista].excel), ok = (clave || sesion) && f && $('#desde').value && $('#hasta').value;
    $('#b-excel').setAttribute('aria-disabled', ok ? 'false' : 'true'); $('#b-excel').href = ok ? url(f, 'xlsx') : '#'; $('#b-excel').title = ok ? 'Descargar en Excel ' + NOMBRE_EXCEL[f] : '';
  }

  // ── Entrar y salir ────────────────────────────────────────────────────
  async function entrar() {
    $('#e-clave').textContent = '';
    try {
      const r = await fetch('/api/reportes/tiendas?' + new URLSearchParams(acceso())), j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(r.status === 401 && !clave ? 'Tu sesión terminó. Vuelve a entrar.' : j.error || 'No se pudo entrar'), { acceso: r.status === 401 });
      admin = !!j.admin; tiendas = j.tiendas; if (clave) try { sessionStorage.setItem('reportes-clave', clave); } catch (e) {}
      $('#tienda').innerHTML = (tiendas.length === 1 ? '' : '<option value="">Todas las tiendas</option>') + tiendas.map((t) => `<option value="${esc(t)}">${esc(corta(t))}</option>`).join('');
      $('#c-tienda').innerHTML = '<option value="">Elige la tienda…</option>' + tiendas.map((t) => `<option>${esc(t)}</option>`).join('');
      if (tiendas.length === 1 && clave) { $('#c-tienda').value = tiendas[0]; cambiarTienda(); }
      $$('[data-admin]').forEach((b) => b.classList.toggle('oculto', !admin)); $$('#extra [data-pestana]').forEach((b) => b.classList.toggle('oculto', !puede(b.dataset.pestana)));
      $('#b-volver').classList.toggle('oculto', !!clave || !sesion); quien('Con clave', 'Todas las tiendas');
      if (!clave) fetch('/api/sesion', { headers: { 'X-POS-Sesion': sesion } }).then((x) => x.json()).then(({ usuario: u }) => quien(u.nombre, u.rol === 'Admin' ? 'Administrador' : 'Gerente')).catch(() => {});
      $('#p-clave').classList.add('oculto'); $('#app').classList.remove('oculto');
      if (!$('#desde').value) poner('mes');
      ir(location.hash.slice(1) || 'resumen', { primera: true });
    } catch (e) { $('#app').classList.add('oculto'); $('#p-clave').classList.remove('oculto'); $('#e-clave').textContent = e.message; if (clave) { clave = ''; try { sessionStorage.removeItem('reportes-clave'); } catch (x) {} } }
  }
  function quien(n, que) { $('#q-ini').textContent = String(n || '').split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase(); $('#q-nom').innerHTML = `${esc(n)}<small>${esc(que)}</small>`; }
  function salir() { try { sessionStorage.removeItem('reportes-clave'); localStorage.removeItem('posLiverpool.sesion'); } catch (e) {} history.replaceState(null, '', '/reportes'); location.reload(); }
  $('#b-entrar').addEventListener('click', () => { clave = $('#clave').value.trim(); if (clave) entrar(); }); $('#clave').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#b-entrar').click(); });
  $('#b-salir').addEventListener('click', salir);

  // ── Datos ─────────────────────────────────────────────────────────────
  // Lo ya leído se reusa un minuto: cambiar de vista no vuelve a esperar.
  const guardado = new Map(); let turno = 0;
  function cargar(f) {
    const u = url(f, 'json'), g = guardado.get(u); if (g && Date.now() - g.t < 60000) return g.p;
    const p = fetch(u).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'No se pudo generar el reporte'), { acceso: r.status === 401 }); return j; }).catch((e) => { guardado.delete(u); throw e instanceof TypeError ? new Error('Sin conexión. Revisa tu internet.') : e; });
    guardado.set(u, { t: Date.now(), p }); return p;
  }
  async function ver(fresco = true) {
    const v = vista, f = v && VISTAS[v].f, yo = ++turno; if (fresco) guardado.clear();
    if (v !== 'resumen' && !f) return esperar(false);
    $('#e-vista').classList.add('oculto'); esperar(true);
    try {
      if (v === 'resumen') return await window.Resumen.ver(() => yo === turno);
      const j = await cargar(f); if (yo !== turno) return;
      ({ ventas: pintar, movimientos: pintarMovs, asistencia: pintarAsistencia, facturas: window.Cuadre.facturas, citas: window.Cuadre.citas, sesiones: window.Sesiones.pintar, existencias: window.Existencias.pintar })[f](j);
      $('#vistas').classList.remove('viejo');
    } catch (e) { if (yo === turno) fallo(e); } finally { if (yo === turno) esperar(false); }
  }
  function fallo(e) { $('#e-vista span').textContent = e.message; $('#e-vista').classList.remove('oculto'); const b = $('#b-reintentar'); b.textContent = e.acceso ? 'Volver a entrar' : 'Reintentar'; if (e.acceso) b.dataset.salir = 1; else delete b.dataset.salir; $('#vistas').classList.add('viejo'); }
  function esperar(si) { $('#cargando').classList.toggle('si', si); $('#vistas').setAttribute('aria-busy', si); if (si) $('#vistas').classList.add('viejo'); else if ($('#e-vista').classList.contains('oculto')) $('#vistas').classList.remove('viejo'); }

  // ── Panel de detalle ──────────────────────────────────────────────────
  let vuelve = null;
  function lado(html) {
    const l = $('#lado'), estaba = !l.classList.contains('oculto');
    if (html == null) { if (!estaba) return; l.classList.add('oculto'); l.innerHTML = ''; $$('tr.elegida').forEach((t) => t.classList.remove('elegida')); if (vuelve && vuelve.isConnected) vuelve.focus({ preventScroll: true }); vuelve = null; return; }
    if (!estaba) vuelve = document.activeElement; l.innerHTML = html; l.classList.remove('oculto'); l.scrollTop = 0; if (!estaba) l.focus({ preventScroll: true }); return l;
  }
  $('#lado').addEventListener('click', (e) => { if (e.target.closest('[data-cerrar-lado]')) lado(null); });
  const cabLado = (t, sub) => `<header><div><h2>${t}</h2>${sub ? `<p class="nota">${sub}</p>` : ''}</div><button type="button" class="icono" data-cerrar-lado aria-label="Cerrar">${ic('x')}</button></header>`;
  // Filas que se pueden tocar o abrir con Enter.
  function alTocar(sel, fn) { $$(sel).forEach((f) => { const g = (e) => { if (e.target.closest('button')) return; $$('tr.elegida').forEach((t) => t.classList.remove('elegida')); f.classList.add('elegida'); fn(f); }; f.addEventListener('click', g); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === f) g(e); }); }); }

  const cifra = (t, v, av) => `<div class="cifra${av ? ' aviso' : ''}"><span>${t}</span><b>${v}</b></div>`;
  const signo = (x) => !x ? '' : `<span class="${x > 0 ? 'mas' : 'menos'}">${x > 0 ? '+' : '−'}${Math.abs(x)}</span>`;
  const MAX = 500, cuantos = (n, uno, varios) => n > MAX ? `Se muestran ${MAX} de ${n}. El Excel trae todo.` : `${n} ${n === 1 ? uno : varios}`;

  // ── Movimientos de inventario ─────────────────────────────────────────
  let movs = [], soloProd = null;
  function pintarMovs(j) {
    const s = j.resumen; movs = j.movimientos; if (soloProd && !j.productos.some((p) => p.articulo === soloProd.id)) soloProd = null;
    $('#m-cifras').innerHTML = cifra('Hay hoy en tienda', s.existencia) + cifra('Recibido', s.recibido) + cifra('Vendido', s.vendido) + cifra('Usado en cortesías', s.cortesia) + cifra('Pasó a merma', s.merma, s.merma > 0) + cifra('Pasó a tester', s.tester) + cifra('Baja definitiva', s.baja) +
      cifra('Faltante en conteos', s.faltante, s.faltante > 0) + cifra('Sobrante en conteos', s.sobrante) + cifra('Sin descontar', s.sinDescontar, s.sinDescontar > 0) + cifra('Hechos en ERPNext', s.otros, s.otros > 0) + cifra('Hay hoy en merma', s.enMerma) + cifra('Tester nuevos', s.enTesterNuevo) + cifra('Tester en uso', s.enTester);
    const n = (x) => `<td class="num">${x || '—'}</td>`;
    $('#t-prod').innerHTML = '<tr><th>Producto</th><th>Categoría</th><th class="num">Recibido</th><th class="num">Vendido</th><th class="num">Cortesías</th><th class="num">A merma</th><th class="num">A tester</th><th class="num">Baja</th><th class="num">Ajuste</th><th class="num">ERPNext</th><th class="num">Hay hoy</th><th class="num">En merma</th><th class="num">Tester nuevo</th><th class="num">Tester en uso</th></tr>' +
      (j.productos.map((p) => `<tr class="toca" tabindex="0" data-prod="${esc(p.articulo)}"><td><b>${esc(p.producto)}</b>${p.sku ? `<br><span class="nota">${esc(p.sku)}</span>` : ''}</td><td>${esc(p.grupo)}</td>${n(p.recibido)}${n(p.vendido)}${n(p.cortesia)}${n(p.merma)}${n(p.tester)}${n(p.baja)}<td class="num">${signo(p.ajuste) || '—'}</td><td class="num">${signo(p.otros) || '—'}</td><td class="num"><b>${p.existencia}</b>${p.sinDescontar ? `<br><span class="chip" title="Vendido o usado sin descontar">faltan ${p.sinDescontar}</span>` : ''}</td>${n(p.enMerma)}${n(p.enTesterNuevo)}${n(p.enTester)}</tr>`).join('') || '<tr><td colspan="14" class="nota">No hay productos.</td></tr>');
    alTocar('[data-prod]', (f) => { soloProd = { id: f.dataset.prod, nombre: f.querySelector('b').textContent }; $('#m-q').value = ''; $('#m-tipo').value = ''; ir('movimientos'); });
    const antes = $('#m-tipo').value; $('#m-tipo').innerHTML = '<option value="">Todo</option>' + [...new Set(movs.map((m) => m.tipo))].sort().map((t) => `<option${t === antes ? ' selected' : ''}>${esc(t)}</option>`).join('');
    listaMovs();
  }
  function listaMovs() {
    const q = $('#m-q').value.trim().toLowerCase(), t = $('#m-tipo').value;
    $('#m-quitar').classList.toggle('oculto', !soloProd); $('#m-quitar').textContent = soloProd ? 'Quitar filtro: ' + soloProd.nombre : '';
    const l = movs.filter((m) => (!soloProd || m.articulo === soloProd.id) && (!t || m.tipo === t) && (!q || [m.producto, m.sku, m.quien, m.detalle, m.folio, m.tienda].join(' ').toLowerCase().includes(q)));
    $('#t-mov').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th>Producto</th><th>Qué pasó</th><th class="num">En tienda</th><th class="num">En merma</th><th class="num">Tester nuevo</th><th class="num">Tester en uso</th><th>Quién</th><th>Detalle</th></tr>' +
      (l.slice(0, MAX).map((m) => `<tr class="${m.cancelado ? 'cancelado' : ''}"><td style="white-space:nowrap">${fd(m.fecha)}<br><span class="nota">${esc(m.hora)}</span></td><td>${esc(corta(m.tienda))}</td><td><b>${esc(m.producto)}</b></td><td>${esc(m.tipo)}</td><td class="num">${signo(m.enTienda) || '—'}</td><td class="num">${signo(m.enMerma) || '—'}</td><td class="num">${signo(m.enTesterNuevo) || '—'}</td><td class="num">${signo(m.enTester) || '—'}</td><td>${esc(m.quien || '—')}</td><td>${esc(m.detalle || '')}</td></tr>`).join('') || '<tr><td colspan="10" class="nota">Sin movimientos en este periodo.</td></tr>');
    $('#m-nota').textContent = cuantos(l.length, 'movimiento', 'movimientos');
  }
  $('#m-q').addEventListener('input', listaMovs); $('#m-tipo').addEventListener('change', listaMovs); $('#m-quitar').addEventListener('click', () => { soloProd = null; listaMovs(); });

  // ── Asistencia ────────────────────────────────────────────────────────
  let A = null; const horas = (m) => m == null ? '—' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  function pintarAsistencia(j) {
    const s = j.resumen; A = j;
    $('#a-cifras').innerHTML = cifra('Horas registradas', horas(s.minutos)) + cifra('Personas', s.personas) + cifra('Días con entrada', s.dias) + cifra('En la isla ahora', s.enIsla) + cifra('Sin salida', s.sinSalida, s.sinSalida > 0); listaAsi();
  }
  function listaAsi() {
    if (!A) return; const chip = { 'Completo': 'verde', 'En la isla': 'gris', 'Sin dato': 'gris', 'Sin salida': '' }, q = $('#a-q').value.trim().toLowerCase(), e = $('#a-estado').value, pin = (m) => /Manual/.test(m || '') ? ' <span class="nota">con PIN</span>' : '';
    const l = A.dias.filter((x) => (!e || x.estado === e) && (!q || x.nombre.toLowerCase().includes(q)));
    $('#t-asi').innerHTML = '<tr><th>Fecha</th><th>Persona</th><th>Tienda</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th><th>Estado</th></tr>' +
      (l.slice(0, 1000).map((x) => `<tr><td>${fd(x.fecha)}</td><td><b>${esc(x.nombre)}</b></td><td>${esc(corta(x.tienda))}</td><td title="${esc(x.metodoEntrada || '')}">${esc(x.entrada || '—')}${pin(x.metodoEntrada)}</td><td title="${esc(x.metodoSalida || '')}">${esc(x.salida || '—')}${pin(x.metodoSalida)}</td><td class="num">${horas(x.minutos)}</td><td><span class="chip ${chip[x.estado]}">${esc(x.estado)}</span>${x.sinConexion ? `<span class="chip gris" title="${esc(x.nota)}">Sin conexión</span>` : ''}${x.revisarReloj ? `<span class="chip" title="${esc(x.nota)}">Revisar reloj</span>` : ''}</td></tr>`).join('') || `<tr><td colspan="7" class="nota">${A.dias.length ? 'Nadie con ese filtro.' : 'Sin entradas en este periodo.'}</td></tr>`);
  }
  $('#a-q').addEventListener('input', listaAsi); $('#a-estado').addEventListener('change', listaAsi);

  // ── Ventas ────────────────────────────────────────────────────────────
  // Lo que no tiene vendedor va al final: no compite con las personas.
  const sinVend = (x) => /^\(sin vendedor/.test(x.vendedor), ordenVend = (j) => j.porVendedor.filter((x) => !sinVend(x)).concat(j.porVendedor.filter(sinVend));
  let V = null; const cuentaRev = () => { const b = $('#n-rev'); if (b) b.textContent = V && V.resumen.porRevisar ? V.resumen.porRevisar : ''; };
  function pintar(j) {
    const s = j.resumen; V = j; cuentaRev();
    $('#cifras').innerHTML = cifra('Venta total', dinero(s.total)) + cifra('Tickets', s.tickets) + cifra('Productos', dinero(s.mercancia)) + cifra('Servicios', dinero(s.servicio)) + cifra('Ticket promedio', dinero(s.promedio)) + cifra('Por revisar', s.porRevisar, s.porRevisar > 0) + cifra('Docto repetido', s.repetidos, s.repetidos > 0) + cifra('Canceladas, no suman', s.canceladas + (s.canceladas ? ' · ' + dinero(s.montoCanceladas) : ''));
    $('#nota-campos').textContent = j.camposTicket ? '' : 'Venta Liverpool todavía no tiene los campos del ticket (TERM, VEND, productos, confianza). El reporte funciona, pero sin esas columnas.';
    const max = Math.max(1, ...j.porVendedor.map((x) => x.monto));
    $('#t-vend').innerHTML = ordenVend(j).map((x, i) => { const n = Math.round(x.tickets * 100) / 100; return `<div><div class="entre"><span><b>${sinVend(x) ? 'Sin vendedor identificado' : esc(x.vendedor)}</b> <span class="nota">${n} ${n === 1 ? 'ticket' : 'tickets'}</span></span><b>${dinero(x.monto)}</b></div><div class="pista"><i class="${sinVend(x) ? 'g' : i ? '' : 'r'}" style="width:${Math.max(0, x.monto / max * 100)}%;animation-delay:${Math.min(i, 12) * 0.03}s"></i></div></div>`; }).join('') || '<p class="nota">Sin ventas en este periodo.</p>';
    const tot = j.porDia.reduce((a, x) => ({ t: a.t + x.tickets, m: a.m + x.mercancia, s: a.s + x.servicio, x: a.x + x.total }), { t: 0, m: 0, s: 0, x: 0 });
    $('#t-dia').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th class="num">Tickets</th><th class="num">Productos</th><th class="num">Servicios</th><th class="num">Total</th></tr>' +
      (j.porDia.map((x) => `<tr><td>${fd(x.fecha)}</td><td>${esc(corta(x.tienda))}</td><td class="num">${x.tickets}</td><td class="num">${dinero(x.mercancia)}</td><td class="num">${dinero(x.servicio)}</td><td class="num"><b>${dinero(x.total)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="nota">Sin ventas en este periodo.</td></tr>') +
      `<tr class="total"><td>Total</td><td></td><td class="num">${tot.t}</td><td class="num">${dinero(tot.m)}</td><td class="num">${dinero(tot.s)}</td><td class="num">${dinero(tot.x)}</td></tr>`;
    $('#t-rev').innerHTML = '<tr><th>Docto</th><th>Fecha</th><th>Tienda</th><th>Vendedor</th><th>Qué revisar</th><th class="num">Monto</th></tr>' +
      (j.revisar.slice(0, MAX).map((x) => `<tr class="toca" tabindex="0" data-tk="${esc(x.folio)}"><td><b>${esc(x.dcto || 'Sin Docto')}</b><br><span class="nota">${esc(x.folio)}</span></td><td style="white-space:nowrap">${fd(x.fecha)}</td><td>${esc(corta(x.tienda))}</td><td>${esc(x.vendedor || '—')}</td><td>${x.revisar.map((p) => `<span class="chip">${esc(p)}</span>`).join('')}</td><td class="num"><b>${dinero(x.monto)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="nota">Nada que revisar.</td></tr>');
    alTocar('#t-rev [data-tk]', (f) => window.Revision.panel(f.dataset.tk));
    $('#rev-n').textContent = (j.revisar.length > MAX ? `Se muestran ${MAX} de ${j.revisar.length}. ` : '') + (s.revisados ? `${s.revisados} ya revisados en este periodo.` : '');
    window.Revision.cola(j.revisar.map((x) => ({ id: x.folio, motivos: x.revisar }))); listaTic(); listaCol();
  }
  // ── Colaboraciones de facialistas ──
  let soloFac = '';
  function listaCol() {
    if (!V) return; const f = V.porFacialista; if (!f.some((x) => x.id === soloFac)) soloFac = '';
    const l = V.tickets.filter((x) => !x.cancelada && x.colaboraron.some((y) => !soloFac || y.id === soloFac));
    $('#l-per').innerHTML = f.map((x) => `<button type="button" class="cifra${x.id === soloFac ? ' elegida' : ''}" data-fac="${esc(x.id)}" aria-pressed="${x.id === soloFac}"><span>${esc(x.facialista)}</span><b>${x.ventas} ${x.ventas === 1 ? 'venta' : 'ventas'}</b><small>${dinero(x.monto)} vendidos</small></button>`).join('');
    $('#t-col').innerHTML = '<tr><th>Facialista</th><th>Ayudó a</th><th>Docto</th><th>Fecha</th><th>Tienda</th><th>Qué se vendió</th><th class="num">Venta</th></tr>' +
      (l.slice(0, MAX).map((x) => `<tr class="toca" tabindex="0" data-tk="${esc(x.folio)}"><td><b>${x.colaboraron.map((y) => esc(y.nombre)).join('<br>')}</b></td><td>${esc(x.vendedor || 'Sin vendedor')}</td><td>${esc(x.dcto || 'Sin Docto')}</td><td style="white-space:nowrap">${fd(x.fecha)}</td><td>${esc(corta(x.tienda))}</td><td>${esc(x.productos.split(' · Códigos')[0].slice(0, 80) || x.tipo)}</td><td class="num">${dinero(x.monto)}</td></tr>`).join('') || '<tr><td colspan="7" class="nota">Sin colaboraciones en este periodo. Se anotan en la tablet al registrar la venta, o aquí en Tickets, con "Corregir o cancelar".</td></tr>');
    alTocar('#t-col [data-tk]', (r) => window.Revision.panel(r.dataset.tk));
  }
  $('#l-per').addEventListener('click', (e) => { const b = e.target.closest('[data-fac]'); if (b) { soloFac = soloFac === b.dataset.fac ? '' : b.dataset.fac; listaCol(); } });
  function listaTic() {
    if (!V) return; const q = $('#k-tq').value.trim().toLowerCase(), t = $('#k-tt').value;
    const l = V.tickets.filter((x) => (!t || (t === 'rev' ? x.revisar.length : t === 'can' ? x.cancelada : x.tipo === t && !x.cancelada)) && (!q || [x.dcto, x.folio, x.vendedor, ...x.colaboraron.map((y) => y.nombre), x.productos, x.monto, dinero(x.monto), x.tienda].join(' ').toLowerCase().includes(q)));
    $('#t-tic').innerHTML = '<tr><th>Docto</th><th>Fecha</th><th>Tienda</th><th>Vendedor</th><th>Tipo</th><th>Qué se vendió</th><th class="num">Monto</th></tr>' +
      (l.slice(0, MAX).map((x) => `<tr class="toca${x.cancelada ? ' cancelado' : ''}" tabindex="0" data-tk="${esc(x.folio)}"><td><b>${esc(x.dcto || 'Sin Docto')}</b></td><td style="white-space:nowrap">${fd(x.fecha)}<br><span class="nota">${esc(x.hora)}</span></td><td>${esc(corta(x.tienda))}</td><td>${esc(x.vendedor || '—')}${x.colaboraron.length ? `<br><span class="nota">Colaboró: ${esc(x.colaboraron.map((y) => y.nombre).join(', '))}</span>` : ''}</td><td>${esc(x.tipo)}</td><td>${esc(x.productos.split(' · Códigos')[0].slice(0, 80) || '—')}${x.cancelada ? ' <span class="chip rojo">Cancelado</span>' : x.revisar.length ? ' <span class="chip">Por revisar</span>' : ''}</td><td class="num"><b>${dinero(x.monto)}</b></td></tr>`).join('') || '<tr><td colspan="7" class="nota">Ningún ticket con ese filtro.</td></tr>');
    alTocar('#t-tic [data-tk]', (f) => window.Revision.panel(f.dataset.tk)); $('#t-tn').textContent = cuantos(l.length, 'ticket', 'tickets');
  }
  $('#k-tq').addEventListener('input', listaTic); $('#k-tt').addEventListener('change', listaTic);

  window.Reportes = { ordenVend, alSalir: (fn) => { salida = fn; }, $, $$, esc, dinero, pesos, cifra, acceso, ver, ir, cargar, corta, fd, ic, lado, cabLado, alTocar, sumar, fallo, tiendas: () => tiendas, rango: () => ({ tipo: rangoHoy, desde: $('#desde').value, hasta: $('#hasta').value }), vista: () => vista, conClave: () => !!clave };

  // ── Subir tickets ─────────────────────────────────────────────────────
  const filas = []; // { id, archivo, foto, estado, leido, avisos, repetida, incluir, datos, error, folio }
  let vendedores = [];
  let siguienteId = 1;
  const ACTIVOS = 2; // lecturas en paralelo

  async function api(metodo, ruta, cuerpo) {
    const r = await fetch(ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'X-Reportes-Llave': clave || llaveCarga }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }

  async function cambiarTienda() {
    const t = $('#c-tienda').value;
    vendedores = [];
    if (!t) return pintarCarga();
    try { vendedores = (await api('GET', '/api/carga/vendedores?tienda=' + encodeURIComponent(t))).vendedores; }
    catch (e) { $('#e-carga').textContent = e.message; }
    // Si ya había fotos de otra tienda, se vuelven a revisar contra esta.
    filas.filter((f) => f.estado !== 'registrada').forEach((f) => { f.estado = 'cola'; });
    pintarCarga(); procesarCola();
  }

  // Achica la foto antes de subirla (más rápido y suficiente para leer el ticket).
  function achicar(archivo) {
    return new Promise((ok, mal) => {
      const img = new Image();
      img.onload = () => {
        const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        ok(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => mal(new Error('No se pudo abrir la imagen'));
      img.src = URL.createObjectURL(archivo);
    });
  }

  function agregar(archivos) {
    $('#e-carga').textContent = '';
    if (!$('#c-tienda').value) { $('#e-carga').textContent = 'Primero elige la tienda.'; return; }
    [...archivos].filter((a) => /^image\//.test(a.type)).forEach((archivo) => filas.push({ id: siguienteId++, archivo, estado: 'cola', incluir: false, datos: {} }));
    pintarCarga(); procesarCola();
  }

  let enCurso = 0;
  async function procesarCola() {
    while (enCurso < ACTIVOS) {
      const f = filas.find((x) => x.estado === 'cola');
      if (!f || !$('#c-tienda').value) return;
      f.estado = 'leyendo'; enCurso++; pintarCarga();
      leer(f).finally(() => { enCurso--; pintarCarga(); procesarCola(); });
    }
  }

  async function leer(f) {
    try {
      if (!f.foto) f.foto = await achicar(f.archivo);
      const r = await api('POST', '/api/carga/leer', { tienda: $('#c-tienda').value, foto: f.foto });
      const l = r.leido;
      f.leido = l; f.avisos = r.avisos || []; f.repetida = r.repetida;
      f.datos = { fecha: l.fecha || '', hora: l.hora || '', dcto: l.dcto || '', monto: l.monto || '', tipo: l.tipo === 'servicio' ? 'servicio' : 'mercancia', vendedor: r.vendedorSugerido || '' };
      f.incluir = !!(l.esVoucher && !r.repetida && l.dcto && l.monto && l.fecha);
      f.estado = !l.esVoucher ? 'noticket' : r.repetida ? 'repetida' : 'lista';
    } catch (e) { f.estado = 'error'; f.error = e.message; }
  }

  // Un administrador que entró con su usuario escribe aquí la clave de reportes.
  $('#c-form').addEventListener('submit', async (e) => {
    e.preventDefault(); llaveCarga = $('#c-llave').value.trim(); $('#e-cllave').textContent = '';
    try { const r = await fetch('/api/reportes/tiendas?' + new URLSearchParams({ llave: llaveCarga })); if (!llaveCarga || !r.ok) throw new Error('Clave incorrecta'); verCarga(); if ($('#c-tienda').value) cambiarTienda(); }
    catch (er) { llaveCarga = ''; $('#e-cllave').textContent = er.message; }
  });

  const listo = (f) => f.incluir && f.estado === 'lista' && f.datos.dcto && Number(f.datos.monto) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.datos.fecha);

  function pintarCarga() {
    $('#c-panel').classList.toggle('oculto', !filas.length);
    const leyendo = filas.filter((f) => f.estado === 'cola' || f.estado === 'leyendo').length;
    const sel = filas.filter(listo);
    const reg = filas.filter((f) => f.estado === 'registrada');
    $('#c-progreso').textContent = `${filas.length} foto${filas.length === 1 ? '' : 's'}` + (leyendo ? ` · leyendo ${leyendo}…` : '') + (reg.length ? ` · ${reg.length} registrada${reg.length === 1 ? '' : 's'}` : '');
    $('#c-total').textContent = sel.length ? `${sel.length} por registrar · ${dinero(sel.reduce((s, f) => s + Number(f.datos.monto), 0))}` : '';
    $('#c-registrar').disabled = !sel.length || registrando;
    const opVend = (actual) => '<option value="">— Sin vendedor —</option>' + vendedores.map((v) => `<option value="${esc(v.id)}"${v.id === actual ? ' selected' : ''}>${esc(v.nombre)}${v.puesto === 'Gerente' ? ' (gerente)' : ''}</option>`).join('');
    $('#t-carga').innerHTML = '<tr><th></th><th>Foto</th><th>Fecha</th><th>Hora</th><th>Docto</th><th class="num">Monto</th><th>Tipo</th><th>Vendedor</th><th>Ticket</th><th>Estado</th><th></th></tr>' +
      filas.map((f) => {
        const d = f.datos, l = f.leido || {};
        const editable = f.estado === 'lista';
        const dis = editable ? '' : ' disabled';
        let estado = '';
        if (f.estado === 'cola') estado = '<span class="chip gris">En espera</span>';
        else if (f.estado === 'leyendo') estado = '<span class="chip gris">Leyendo…</span>';
        else if (f.estado === 'noticket') estado = '<span class="chip rojo">No es ticket de venta</span>';
        else if (f.estado === 'repetida') estado = `<span class="chip gris">${esc(f.repetida.motivo)} · ${esc(f.repetida.id)}</span>`;
        else if (f.estado === 'registrando') estado = '<span class="chip gris">Registrando…</span>';
        else if (f.estado === 'registrada') estado = `<span class="chip verde">${f.yaEstaba ? 'Ya estaba' : 'Registrada'} · ${esc(f.folio)}</span>`;
        else if (f.estado === 'error') estado = `<span class="chip rojo">${esc(f.error)}</span>` + (f.foto || f.archivo ? ` <button class="secundario" data-reintentar="${f.id}" style="padding:3px 9px;font-size:12px">Reintentar</button>` : '');
        else estado = (f.avisos || []).map((a) => `<span class="chip">${esc(a)}</span>`).join('') || '<span class="chip verde">OK</span>';
        const ticket = [l.term ? 'TERM ' + l.term : '', l.tda ? 'TDA ' + l.tda : '', l.vend ? 'VEND ' + l.vend : ''].filter(Boolean).join(' · ') +
          (l.productos && l.productos.length ? '<br><span class="nota">' + esc(l.productos.map((p) => p.nombre || p.codigo).join(', ')) + '</span>' : '');
        const cls = f.estado === 'registrada' ? 'registrada' : f.estado === 'error' ? 'conerror' : (f.estado === 'noticket' || f.estado === 'repetida') ? 'descartada' : '';
        return `<tr class="${cls}" data-fila="${f.id}">
          <td><input type="checkbox" data-c="incluir"${f.incluir && editable ? ' checked' : ''}${dis}></td>
          <td>${f.foto ? `<img class="mini" src="${f.foto}" data-ver="${f.id}" alt="">` : ''}</td>
          <td><input class="f" type="date" data-c="fecha" value="${esc(d.fecha || '')}"${dis}></td>
          <td><input class="h" type="time" data-c="hora" value="${esc(d.hora || '')}"${dis}></td>
          <td><input class="d" data-c="dcto" value="${esc(d.dcto || '')}"${dis}></td>
          <td><input class="m" inputmode="decimal" data-c="monto" value="${esc(d.monto || '')}"${dis}></td>
          <td><select class="t" data-c="tipo"${dis}><option value="mercancia"${d.tipo !== 'servicio' ? ' selected' : ''}>Producto</option><option value="servicio"${d.tipo === 'servicio' ? ' selected' : ''}>Servicio</option></select></td>
          <td><select class="v" data-c="vendedor"${dis}>${opVend(d.vendedor)}</select></td>
          <td class="nota tk">${ticket}</td>
          <td class="es">${estado}</td>
          <td>${f.estado !== 'registrada' && f.estado !== 'registrando' ? `<button class="secundario" data-quitar="${f.id}" style="padding:3px 9px;font-size:12px" title="Quitar">✕</button>` : ''}</td>
        </tr>`;
      }).join('');
  }

  $('#t-carga').addEventListener('input', (e) => {
    const tr = e.target.closest('[data-fila]'); const c = e.target.dataset.c; if (!tr || !c) return;
    const f = filas.find((x) => x.id === Number(tr.dataset.fila));
    if (c === 'incluir') f.incluir = e.target.checked;
    else { f.datos[c] = e.target.value.trim(); f.corregido = true; if (c === 'monto') f.datos.monto = e.target.value.replace(/[$,\s]/g, ''); }
    // Solo se refrescan los totales para no perder el foco del campo.
    const sel = filas.filter(listo);
    $('#c-total').textContent = sel.length ? `${sel.length} por registrar · ${dinero(sel.reduce((s, x) => s + Number(x.datos.monto), 0))}` : '';
    $('#c-registrar').disabled = !sel.length || registrando;
  });
  $('#t-carga').addEventListener('change', (e) => { if (e.target.dataset.c === 'vendedor' || e.target.dataset.c === 'tipo' || e.target.dataset.c === 'incluir') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('#t-carga').addEventListener('click', (e) => {
    const q = e.target.closest('[data-quitar]'), v = e.target.closest('[data-ver]'), r = e.target.closest('[data-reintentar]');
    if (q) { const i = filas.findIndex((x) => x.id === Number(q.dataset.quitar)); if (i >= 0) filas.splice(i, 1); pintarCarga(); }
    if (r) { const f = filas.find((x) => x.id === Number(r.dataset.reintentar)); if (f) { f.estado = f.leido && f.datos.dcto ? 'lista' : 'cola'; f.error = ''; pintarCarga(); procesarCola(); } }
    if (v) { const f = filas.find((x) => x.id === Number(v.dataset.ver)); const d = document.createElement('div'); d.className = 'lupa'; d.innerHTML = `<img src="${f.foto}" alt="">`; d.onclick = () => d.remove(); document.body.appendChild(d); }
  });

  let registrando = false;
  $('#c-registrar').addEventListener('click', async () => {
    const pendientes = filas.filter(listo);
    if (!pendientes.length) return;
    const total = pendientes.reduce((s, f) => s + Number(f.datos.monto), 0);
    const sinVend = pendientes.filter((f) => !f.datos.vendedor).length;
    if (!confirm(`¿Registrar ${pendientes.length} ticket${pendientes.length === 1 ? '' : 's'} por ${dinero(total)} en ${$('#c-tienda').value}?` + (sinVend ? `\n\n${sinVend} sin vendedor: quedarán "por verificar".` : ''))) return;
    registrando = true;
    for (const f of pendientes) {
      f.estado = 'registrando'; pintarCarga();
      try {
        const l = f.leido || {};
        const r = await api('POST', '/api/carga/registrar', { tienda: $('#c-tienda').value, venta: Object.assign({}, f.datos, {
          foto: f.foto, term: l.term, tda: l.tda, vend: l.vend, confianza: l.confianza, notas: l.notas, regalo: l.regalo, montoAMano: l.montoAMano, corregido: !!f.corregido,
          productos: (l.productos || []).map((p) => [p.nombre, p.codigo ? '(' + p.codigo + ')' : '', p.cantidad > 1 ? 'x' + p.cantidad : ''].filter(Boolean).join(' ')).join(' · '),
        }) });
        f.estado = 'registrada'; f.folio = r.id; f.yaEstaba = !!r.repetida;
      } catch (e) { f.estado = 'error'; f.error = e.message; }
    }
    registrando = false; pintarCarga();
  });

  $('#c-limpiar').addEventListener('click', () => {
    if (filas.some((f) => listo(f)) && !confirm('Hay tickets sin registrar. ¿Quitar todo?')) return;
    filas.length = 0; pintarCarga();
  });
  $('#c-tienda').addEventListener('change', cambiarTienda);
  const zona = $('#c-zona');
  zona.addEventListener('click', () => $('#c-archivos').click());
  zona.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#c-archivos').click(); } });
  $('#c-archivos').addEventListener('change', (e) => { agregar(e.target.files); e.target.value = ''; });
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('encima'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('encima'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('encima'); agregar(e.dataTransfer.files); });
  window.addEventListener('beforeunload', (e) => { if (filas.some((f) => listo(f) || f.estado === 'leyendo' || f.estado === 'registrando')) { e.preventDefault(); e.returnValue = ''; } });

  document.addEventListener('DOMContentLoaded', () => { if (clave || sesion) entrar(); else $('#p-clave').classList.remove('oculto'); });
})();
