// Script de la página reportes (separado del HTML para la política de seguridad CSP).
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dinero = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const sumar = (f, dias) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };
  let clave = '', sesion = '', pestana = 'reportes';
  try { clave = sessionStorage.getItem('reportes-clave') || ''; sesion = localStorage.getItem('posLiverpool.sesion') || ''; } catch (e) {}
  // Acceso: la clave de reportes (compu) o la sesión de /admin (gerente o admin).
  const acceso = () => clave ? { llave: clave } : { sesion };

  function rango(tipo) {
    const h = hoy();
    if (tipo === 'hoy') return [h, h];
    if (tipo === 'ayer') return [sumar(h, -1), sumar(h, -1)];
    if (tipo === 'semana') { const dow = (new Date(h + 'T12:00:00').getDay() + 6) % 7; return [sumar(h, -dow), h]; }
    if (tipo === 'mes') return [h.slice(0, 8) + '01', h];
    if (tipo === 'mes-pasado') { const ini = sumar(h.slice(0, 8) + '01', -1).slice(0, 8) + '01'; return [ini, sumar(h.slice(0, 8) + '01', -1)]; }
  }
  function url(formato) {
    const p = new URLSearchParams({ ...acceso(), desde: $('#desde').value, hasta: $('#hasta').value, formato });
    if ($('#tienda').value) p.set('tienda', $('#tienda').value);
    return '/api/reportes/' + (['movimientos', 'asistencia', 'facturas', 'citas', 'sesiones'].includes(pestana) ? pestana : 'ventas') + '?' + p.toString();
  }
  function actualizarExcel() {
    const ok = (clave || sesion) && $('#desde').value && $('#hasta').value;
    $('#b-excel').setAttribute('aria-disabled', ok ? 'false' : 'true');
    $('#b-excel').href = ok ? url('xlsx') : '#';
  }

  async function entrar() {
    $('#e-clave').textContent = '';
    try {
      const r = await fetch('/api/reportes/tiendas?' + new URLSearchParams(acceso()));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'No se pudo entrar');
      $('#tienda').innerHTML = '<option value="">Todas</option>' + j.tiendas.map((t) => `<option>${esc(t)}</option>`).join('');
      if (clave) try { sessionStorage.setItem('reportes-clave', clave); } catch (e) {}
      $('#p-clave').classList.add('oculto');
      // "Subir tickets" usa la clave de reportes; con sesión de usuario solo se ven reportes.
      document.querySelectorAll('[data-pestana="carga"]').forEach((b) => b.classList.toggle('oculto', !clave));
      // Subir inventario es al revés: pide usuario de administrador o gerente.
      document.querySelector('[data-pestana="inventario"]').classList.toggle('oculto', !!clave);
      document.querySelectorAll('[data-admin]').forEach((b) => b.classList.toggle('oculto', !j.admin));
      $('#p-filtros').classList.remove('oculto');
      $('#pestanas').classList.remove('oculto');
      $('#c-tienda').innerHTML = '<option value="">Elige la tienda…</option>' + j.tiendas.map((t) => `<option>${esc(t)}</option>`).join('');
      if (j.tiendas.length === 1) { $('#c-tienda').value = j.tiendas[0]; cambiarTienda(); }
      if (!$('#desde').value) { const [a, b] = rango('mes'); $('#desde').value = a; $('#hasta').value = b; }
      actualizarExcel();
      if (!segunHash()) ver();
    } catch (e) { if (clave) $('#e-clave').textContent = e.message; clave = ''; sesion = ''; }
  }

  let turno = 0;
  async function verOtro() {
    const cual = pestana, yo = ++turno, err = $({ movimientos: '#e-mov', asistencia: '#e-asi', facturas: '#e-fac', citas: '#e-cit', sesiones: '#e-ses' }[cual]);
    err.textContent = ''; $('#b-ver').disabled = true; $('#b-ver').textContent = 'Cargando…';
    try {
      const r = await fetch(url('json')); const j = await r.json();
      if (yo !== turno) return;
      if (!r.ok) throw new Error(j.error || 'No se pudo generar el reporte');
      ({ movimientos: pintarMovs, asistencia: pintarAsistencia, facturas: window.Cuadre.facturas, citas: window.Cuadre.citas, sesiones: window.Sesiones.pintar })[cual](j);
    } catch (e) { if (yo === turno) err.textContent = e.message; }
    finally { if (yo === turno) { $('#b-ver').disabled = false; $('#b-ver').textContent = 'Ver reporte'; } }
  }
  const cifra = (t, v, av) => `<div class="cifra${av ? ' aviso' : ''}"><span>${t}</span><b>${v}</b></div>`;
  const signo = (x) => !x ? '' : `<span class="${x > 0 ? 'mas' : 'menos'}">${x > 0 ? '+' : '−'}${Math.abs(x)}</span>`;

  // ── Movimientos de inventario ──
  let movs = [], soloProd = null;
  function pintarMovs(j) {
    const s = j.resumen; movs = j.movimientos; soloProd = null;
    $('#m-cifras').innerHTML = cifra('Recibido', s.recibido) + cifra('Vendido', s.vendido) + cifra('Usado en cortesías', s.cortesia) + cifra('Pasó a merma', s.merma, s.merma > 0) + cifra('Pasó a tester', s.tester) + cifra('Baja definitiva', s.baja) +
      cifra('Faltante en conteos', s.faltante, s.faltante > 0) + cifra('Sobrante en conteos', s.sobrante) + cifra('Sin descontar', s.sinDescontar, s.sinDescontar > 0) + cifra('Hechos en ERPNext', s.otros, s.otros > 0) + cifra('Hay hoy en tienda', s.existencia) + cifra('Hay hoy en merma', s.enMerma) + cifra('Tester nuevos', s.enTesterNuevo) + cifra('Tester en uso', s.enTester);
    const n = (x) => `<td class="num">${x || '—'}</td>`;
    $('#t-prod').innerHTML = '<tr><th>Producto</th><th>Categoría</th><th class="num">Recibido</th><th class="num">Vendido</th><th class="num">Cortesías</th><th class="num">A merma</th><th class="num">A tester</th><th class="num">Baja</th><th class="num">Ajuste</th><th class="num">ERPNext</th><th class="num">Hay hoy</th><th class="num">En merma</th><th class="num">Tester nuevo</th><th class="num">Tester en uso</th></tr>' +
      (j.productos.map((p) => `<tr class="toca" tabindex="0" data-prod="${esc(p.articulo)}"><td><b>${esc(p.producto)}</b>${p.sku ? `<br><span class="nota">${esc(p.sku)}</span>` : ''}</td><td>${esc(p.grupo)}</td>${n(p.recibido)}${n(p.vendido)}${n(p.cortesia)}${n(p.merma)}${n(p.tester)}${n(p.baja)}<td class="num">${signo(p.ajuste) || '—'}</td><td class="num">${signo(p.otros) || '—'}</td><td class="num"><b>${p.existencia}</b>${p.sinDescontar ? `<br><span class="chip" title="Vendido o usado sin descontar">faltan ${p.sinDescontar}</span>` : ''}</td>${n(p.enMerma)}${n(p.enTesterNuevo)}${n(p.enTester)}</tr>`).join('') || '<tr><td colspan="14" class="nota">No hay productos.</td></tr>');
    document.querySelectorAll('[data-prod]').forEach((f) => { const ir = () => { soloProd = { id: f.dataset.prod, nombre: f.querySelector('b').textContent }; listaMovs(); $('#m-lista').scrollIntoView({ behavior: 'smooth' }); }; f.addEventListener('click', ir); f.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); }); });
    $('#m-tipo').innerHTML = '<option value="">Todo</option>' + [...new Set(movs.map((m) => m.tipo))].sort().map((t) => `<option>${esc(t)}</option>`).join('');
    listaMovs();
  }
  function listaMovs() {
    const q = $('#m-q').value.trim().toLowerCase(), t = $('#m-tipo').value;
    $('#m-quitar').classList.toggle('oculto', !soloProd); $('#m-quitar').textContent = soloProd ? '✕ Solo ' + soloProd.nombre : '';
    const l = movs.filter((m) => (!soloProd || m.articulo === soloProd.id) && (!t || m.tipo === t) && (!q || [m.producto, m.sku, m.quien, m.detalle, m.folio, m.tienda].join(' ').toLowerCase().includes(q)));
    $('#t-mov').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th>Producto</th><th>Qué pasó</th><th class="num">En tienda</th><th class="num">En merma</th><th class="num">Tester nuevo</th><th class="num">Tester en uso</th><th>Quién</th><th>Detalle</th></tr>' +
      (l.slice(0, 500).map((m) => `<tr class="${m.cancelado ? 'cancelado' : ''}"><td style="white-space:nowrap">${esc(m.fecha)}<br><span class="nota">${esc(m.hora)}</span></td><td>${esc(m.tienda.replace(/^Liverpool /, ''))}</td><td>${esc(m.producto)}</td><td>${esc(m.tipo)}</td><td class="num">${signo(m.enTienda) || '—'}</td><td class="num">${signo(m.enMerma) || '—'}</td><td class="num">${signo(m.enTesterNuevo) || '—'}</td><td class="num">${signo(m.enTester) || '—'}</td><td>${esc(m.quien || '—')}</td><td>${esc(m.detalle || '')}</td></tr>`).join('') || '<tr><td colspan="10" class="nota">Sin movimientos en este periodo.</td></tr>');
    $('#m-nota').textContent = l.length > 500 ? 'Se muestran 500 de ' + l.length + '. El Excel los trae todos.' : l.length + (l.length === 1 ? ' movimiento' : ' movimientos');
  }

  // ── Asistencia ──
  const horas = (m) => m == null ? '—' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  function pintarAsistencia(j) {
    const s = j.resumen;
    $('#a-cifras').innerHTML = cifra('Personas', s.personas) + cifra('Días con entrada', s.dias) + cifra('Horas registradas', horas(s.minutos)) + cifra('En la isla ahora', s.enIsla) + cifra('Sin salida', s.sinSalida, s.sinSalida > 0);
    const chip = { 'Completo': 'verde', 'En la isla': 'gris', 'Sin dato': 'gris', 'Sin salida': '' };
    $('#t-asi').innerHTML = '<tr><th>Fecha</th><th>Persona</th><th>Tienda</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th><th>Estado</th></tr>' +
      (j.dias.slice(0, 1000).map((x) => `<tr><td>${esc(x.fecha)}</td><td><b>${esc(x.nombre)}</b></td><td>${esc((x.tienda || '').replace(/^Liverpool /, ''))}</td><td title="${esc(x.metodoEntrada || '')}">${esc(x.entrada || '—')}${/Manual/.test(x.metodoEntrada || '') ? ' <span class="nota">con PIN</span>' : ''}</td><td>${esc(x.salida || '—')}${/Manual/.test(x.metodoSalida || '') ? ' <span class="nota">con PIN</span>' : ''}</td><td class="num">${horas(x.minutos)}</td><td><span class="chip ${chip[x.estado]}">${esc(x.estado)}</span>${x.sinConexion ? ` <span class="chip gris" title="${esc(x.nota)}">Sin conexión</span>` : ''}${x.revisarReloj ? ` <span class="chip" title="${esc(x.nota)}">Revisar reloj</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="nota">Sin entradas en este periodo.</td></tr>');
  }

  async function ver() {
    if (pestana !== 'reportes') return ['carga', 'historial', 'inventario'].includes(pestana) ? undefined : verOtro();
    $('#e-reporte').textContent = '';
    $('#b-ver').disabled = true; $('#b-ver').textContent = 'Cargando…';
    try {
      const r = await fetch(url('json'));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'No se pudo generar el reporte');
      pintar(j);
    } catch (e) { $('#e-reporte').textContent = e.message; $('#resultado').classList.add('oculto'); }
    finally { $('#b-ver').disabled = false; $('#b-ver').textContent = 'Ver reporte'; }
  }

  function pintar(j) {
    const s = j.resumen;
    const c = (t, v, aviso) => `<div class="cifra${aviso ? ' aviso' : ''}"><span>${t}</span><b>${v}</b></div>`;
    $('#cifras').innerHTML = c('Venta total', dinero(s.total)) + c('Tickets', s.tickets) + c('Productos', dinero(s.mercancia)) +
      c('Servicio', dinero(s.servicio)) + c('Ticket promedio', dinero(s.promedio)) +
      c('Por revisar', s.porRevisar, s.porRevisar > 0) + c('Docto repetido', s.repetidos, s.repetidos > 0) +
      c('Canceladas (no suman)', s.canceladas + (s.canceladas ? ' · ' + dinero(s.montoCanceladas) : ''));
    $('#nota-campos').textContent = j.camposTicket ? '' : 'Aviso: Venta Liverpool todavía no tiene los campos del ticket (TERM, VEND, productos, confianza). El reporte funciona, pero sin esas columnas.';
    const tot = j.porDia.reduce((a, x) => ({ t: a.t + x.tickets, m: a.m + x.mercancia, s: a.s + x.servicio, x: a.x + x.total }), { t: 0, m: 0, s: 0, x: 0 });
    $('#t-dia').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th class="num">Tickets</th><th class="num">Productos</th><th class="num">Servicio</th><th class="num">Total</th></tr>' +
      (j.porDia.map((x) => `<tr><td>${esc(x.fecha)}</td><td>${esc(x.tienda)}</td><td class="num">${x.tickets}</td><td class="num">${dinero(x.mercancia)}</td><td class="num">${dinero(x.servicio)}</td><td class="num">${dinero(x.total)}</td></tr>`).join('') ||
        '<tr><td colspan="6" class="nota">Sin ventas en este periodo.</td></tr>') +
      `<tr class="total"><td>Total</td><td></td><td class="num">${tot.t}</td><td class="num">${dinero(tot.m)}</td><td class="num">${dinero(tot.s)}</td><td class="num">${dinero(tot.x)}</td></tr>`;
    $('#t-vend').innerHTML = '<tr><th>Vendedor</th><th class="num">Tickets</th><th class="num">Monto</th></tr>' +
      (j.porVendedor.map((x) => `<tr><td>${esc(x.vendedor)}</td><td class="num">${Math.round(x.tickets * 100) / 100}</td><td class="num">${dinero(x.monto)}</td></tr>`).join('') || '<tr><td colspan="3" class="nota">—</td></tr>');
    $('#t-rev').innerHTML = '<tr><th>Folio</th><th>Fecha</th><th>Tienda</th><th>Docto</th><th class="num">Monto</th><th>Qué revisar</th><th></th></tr>' +
      (j.revisar.slice(0, 200).map((x) => `<tr class="toca" tabindex="0" data-ticket="${esc(x.folio)}"><td>${esc(x.folio)}</td><td>${esc(x.fecha)}</td><td>${esc(x.tienda)}</td><td>${esc(x.dcto)}</td><td class="num">${dinero(x.monto)}</td><td>${x.revisar.map((p) => `<span class="chip">${esc(p)}</span>`).join('')}</td><td><button type="button" class="secundario">Ver ticket</button></td></tr>`).join('') ||
        '<tr><td colspan="7" class="nota">Nada que revisar.</td></tr>');
    $('#rev-n').textContent = (j.revisar.length > 200 ? `Se muestran 200 de ${j.revisar.length}. ` : '') + (s.revisados ? `${s.revisados} ya revisados en este periodo.` : '');
    window.Revision.cola(j.revisar.map((x) => ({ id: x.folio, motivos: x.revisar })));
    $('#resultado').classList.remove('oculto');
  }

  $('#b-entrar').addEventListener('click', () => { clave = $('#clave').value.trim(); if (clave) entrar(); });
  $('#clave').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#b-entrar').click(); });
  $('#b-ver').addEventListener('click', ver);
  $('#b-salir').addEventListener('click', () => { try { sessionStorage.removeItem('reportes-clave'); localStorage.removeItem('posLiverpool.sesion'); } catch (e) {} location.reload(); });
  ['#desde', '#hasta', '#tienda'].forEach((s) => $(s).addEventListener('change', actualizarExcel));
  document.querySelectorAll('[data-rango]').forEach((b) => b.addEventListener('click', () => { const [a, z] = rango(b.dataset.rango); $('#desde').value = a; $('#hasta').value = z; actualizarExcel(); ver(); }));

  $('#m-q').addEventListener('input', listaMovs); $('#m-tipo').addEventListener('change', listaMovs);
  $('#m-quitar').addEventListener('click', () => { soloProd = null; listaMovs(); });

  // Con usuario de /admin: botón para regresar a Horarios, Usuarios, etc.
  $('#b-volver').classList.toggle('oculto', !sesion);

  // ── Pestañas ──────────────────────────────────────────────────────────
  document.querySelectorAll('[data-pestana]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-pestana]').forEach((x) => x.classList.toggle('activa', x === b));
    pestana = b.dataset.pestana; if ((location.hash.slice(1) || 'reportes') !== pestana) history.pushState(null, '', '#' + pestana);
    ['reportes', 'facturas', 'citas', 'sesiones', 'movimientos', 'asistencia', 'inventario', 'carga', 'historial'].forEach((x) => $('#v-' + x).classList.toggle('oculto', pestana !== x));
    $('#p-filtros').classList.toggle('oculto', ['carga', 'historial', 'inventario'].includes(pestana));
    actualizarExcel(); ver();
  }));
  function segunHash() { const p = location.hash.slice(1) || 'reportes', b = [...document.querySelectorAll('[data-pestana]')].find((x) => x.dataset.pestana === p); if (b && p !== pestana && !b.classList.contains('oculto')) { b.click(); return true; } return false; }
  window.addEventListener('popstate', () => { if (!$('#pestanas').classList.contains('oculto')) segunHash(); });

  // Lo que usa la página de facturas y citas (pagina-conciliacion.js).
  window.Reportes = { $, esc, dinero, cifra, acceso, ver };

  // ── Subir tickets ─────────────────────────────────────────────────────
  const filas = []; // { id, archivo, foto, estado, leido, avisos, repetida, incluir, datos, error, folio }
  let vendedores = [];
  let siguienteId = 1;
  const ACTIVOS = 2; // lecturas en paralelo

  async function api(metodo, ruta, cuerpo) {
    const r = await fetch(ruta, { method: metodo, headers: { 'Content-Type': 'application/json', 'X-Reportes-Llave': clave }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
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
  $('#c-archivos').addEventListener('change', (e) => { agregar(e.target.files); e.target.value = ''; });
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('encima'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('encima'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('encima'); agregar(e.dataTransfer.files); });
  window.addEventListener('beforeunload', (e) => { if (filas.some((f) => listo(f) || f.estado === 'leyendo' || f.estado === 'registrando')) { e.preventDefault(); e.returnValue = ''; } });

  if (clave || sesion) entrar();
})();
