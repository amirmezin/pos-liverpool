// Página de reportes: facturas contra tickets, citas por ticket e historial del bot.
(function () {
  const { $, esc, dinero, cifra, acceso, ver, fd, corta } = window.Reportes;
  const vacia = (n, t) => `<tr><td colspan="${n}" class="nota">${t}</td></tr>`;
  const MAX = 300;

  async function api(ruta, cuerpo) {
    const a = acceso(), h = { 'Content-Type': 'application/json' };
    if (a.llave) h['X-Reportes-Llave'] = a.llave; else h['X-POS-Sesion'] = a.sesion;
    const r = await fetch(ruta, { method: cuerpo ? 'POST' : 'GET', headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || (r.status === 413 ? 'El archivo es demasiado grande' : 'Error ' + r.status));
    return j;
  }
  const leer = (f) => new Promise((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(',')[1]); r.onerror = () => no(new Error('No se pudo leer el archivo')); r.readAsDataURL(f); });
  function zona(z, entrada, fn) {
    z.addEventListener('click', () => entrada.click());
    z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } });
    entrada.addEventListener('change', () => { if (entrada.files[0]) fn(entrada.files[0]); entrada.value = ''; });
    ['dragover', 'dragleave', 'drop'].forEach((n) => z.addEventListener(n, (e) => { e.preventDefault(); z.classList.toggle('encima', n === 'dragover'); if (n === 'drop' && e.dataTransfer.files[0]) fn(e.dataTransfer.files[0]); }));
  }
  function ventana(html) {
    const f = document.createElement('div'); f.className = 'fondo'; f.innerHTML = `<div class="caja" role="dialog" aria-modal="true">${html}</div>`; document.body.appendChild(f);
    const cerrar = () => { f.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', tecla); f.addEventListener('click', (e) => { if (e.target === f || e.target.closest('[data-cerrar]')) cerrar(); });
    return { el: f, cerrar };
  }

  // ── Facturas ──────────────────────────────────────────────────────────
  let F = null, filtro = 'revisar';
  const COLOR = (f) => f.estado === 'Ignorada' ? 'gris' : f.cuadra ? 'verde' : f.estado === 'Sin ticket' ? 'rojo' : '';
  function facturas(j) {
    F = j; const s = j.resumen;
    if (!s.revisar.n && filtro === 'revisar') filtro = 'todas';
    const c = (id, t, x, av) => `<button class="cifra${av && x.n ? ' aviso' : ''}${filtro === id ? ' elegida' : ''}" data-f="${id}"><span>${t}</span><b>${x.n}</b><small>${dinero(x.monto)}</small></button>`;
    $('#f-cifras').innerHTML = c('todas', 'Facturas', s.facturas) + c('cuadran', 'Cuadran', s.cuadran) + c('revisar', 'Por revisar', s.revisar, 1) + c('sinTicket', 'Facturas sin ticket', s.sinTicket, 1) + c('sinFactura', 'Tickets sin factura', s.sinFactura, 1);
    document.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { filtro = b.dataset.f; facturas(F); $('#f-partes [data-parte=lista]').click(); }));
    $('#f-nota').textContent = !s.facturas.n ? 'Todavía no hay facturas cargadas en estas fechas.' : (s.diferencia ? `Diferencia neta por revisar: ${dinero(s.diferencia)}. ` : '') + (s.noCubiertas.n ? `${s.noCubiertas.n} tickets (${dinero(s.noCubiertas.monto)}) son de tiendas o días sin facturas cargadas: no se cuentan como faltantes.` : '');
    const m = (x) => `<td class="num">${x.n}</td><td class="num">${dinero(x.monto)}</td>`;
    $('#t-ftipo').innerHTML = '<tr><th>Tipo</th><th class="num">Tickets</th><th class="num">Monto</th><th class="num">Con factura</th><th class="num">Monto</th><th class="num">Sin factura</th><th class="num">Monto</th></tr>' + s.porTipo.map((x) => `<tr><td><b>${x.tipo === 'Servicio' ? 'Servicios' : 'Productos'}</b></td>${m(x.tickets)}${m(x.conFactura)}${m(x.sinFactura)}</tr>`).join('');
    lista();
  }
  function lista() {
    if (!F) return;
    const q = $('#f-q').value.trim().toLowerCase(), ok = (...x) => !q || x.join(' ').toLowerCase().includes(q);
    $('#f-titulo').textContent = { todas: 'Todas las facturas', cuadran: 'Facturas que cuadran', revisar: 'Facturas por revisar', sinTicket: 'Facturas sin ticket', sinFactura: 'Tickets sin factura' }[filtro];
    let n;
    if (filtro === 'sinFactura') {
      const l = F.sinFactura.filter((v) => ok(v.dcto, v.productos, v.monto, v.vendedor, v.id)); n = l.length;
      $('#t-fac').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th>Docto</th><th class="num">Monto</th><th>Tipo</th><th>Productos</th><th>Vendedor</th></tr>' + (l.slice(0, MAX).map((v) => `<tr><td style="white-space:nowrap">${fd(v.fecha)}</td><td>${esc(corta(v.tienda))}</td><td>${esc(v.dcto || '—')}</td><td class="num">${dinero(v.monto)}</td><td>${v.tipo === 'Mercancía' ? 'Producto' : esc(v.tipo)}</td><td>${esc(v.productos.split(' · Códigos')[0].slice(0, 90))}</td><td>${esc(v.vendedor)}</td></tr>`).join('') || vacia(7, 'Todos los tickets tienen factura.'));
    } else {
      const l = F.facturas.filter((f) => ({ todas: true, cuadran: f.cuadra && f.estado !== 'Ignorada', revisar: !f.cuadra && !['Sin ticket', 'Ignorada'].includes(f.estado), sinTicket: !f.cuadra && f.estado === 'Sin ticket' })[filtro] && ok(f.dcto, f.folio, f.monto, f.estado, ...f.tickets.map((t) => t.productos + ' ' + t.id))); n = l.length;
      $('#t-fac').innerHTML = '<tr><th>Resultado</th><th>Fecha</th><th>Tienda</th><th>Docto</th><th>Folio</th><th class="num">Factura</th><th class="num">Tickets</th><th class="num">Diferencia</th><th>Qué se vendió</th></tr>' + (l.slice(0, MAX).map((f) => `<tr class="toca" tabindex="0" data-fac="${esc(f.id)}"><td><span class="chip ${COLOR(f)}">${esc(f.decision === 'Aceptada' ? 'Aceptada' : f.estado)}</span>${f.nota ? `<br><span class="nota">${esc(f.nota)}</span>` : ''}</td><td style="white-space:nowrap">${fd(f.fecha)}</td><td>${esc(corta(f.tienda))}</td><td>${esc(f.dcto || '—')}</td><td>${esc(f.folio)}</td><td class="num">${dinero(f.monto)}</td><td class="num">${f.montoTickets == null ? '—' : dinero(f.montoTickets)}</td><td class="num">${f.diferencia ? dinero(f.diferencia) : '—'}</td><td>${esc(f.tickets.map((t) => t.productos).join(' + ').slice(0, 90))}</td></tr>`).join('') || vacia(9, filtro === 'revisar' ? 'Nada por revisar.' : 'Sin facturas en esta lista.'));
      document.querySelectorAll('[data-fac]').forEach((r) => { const ir = () => detalle(F.facturas.find((f) => f.id === r.dataset.fac)); r.addEventListener('click', ir); r.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); }); });
    }
    $('#f-cuantas').textContent = n > MAX ? `Se muestran ${MAX} de ${n}. El Excel las trae todas.` : n + (filtro === 'sinFactura' ? ' tickets' : n === 1 ? ' factura' : ' facturas');
  }
  function detalle(f) {
    const cerca = F.sinFactura.filter((v) => v.tienda === f.tienda).map((v) => ({ v, d: Math.abs(Date.parse(v.fecha) - Date.parse(f.fecha)) / 864e5 * 50 + Math.abs(v.monto - f.monto) })).sort((a, b) => a.d - b.d).slice(0, 40);
    const w = ventana(`<h2>Factura ${esc(f.folio || 'Docto ' + (f.dcto || '—'))}</h2><p>${fd(f.fecha)} · ${esc(f.tienda)} · Docto ${esc(f.dcto || '—')} · <b>${dinero(f.monto)}</b></p>
      <p><span class="chip ${COLOR(f)}">${esc(f.estado)}</span> ${esc(f.nota)}</p>
      ${f.tickets.length ? '<table><tr><th>Ticket</th><th>Fecha</th><th>Docto</th><th>Productos</th><th class="num">Monto</th></tr>' + f.tickets.map((t) => `<tr><td><button type="button" class="secundario" style="padding:4px 10px;font-size:13px" data-ticket="${esc(t.id)}">Ver ${esc(t.id)}</button></td><td>${fd(t.fecha)}</td><td>${esc(t.dcto)}</td><td>${esc(t.productos)}</td><td class="num">${dinero(t.monto)}</td></tr>`).join('') + '</table>' : ''}
      ${F.admin ? `<div class="filtros" style="margin-top:16px"><label style="flex:1">Ligar a un ticket sin factura<select id="d-venta"><option value="">No ligar</option>${f.venta ? `<option value="${esc(f.venta)}" selected>${esc(f.venta)} (ligado)</option>` : ''}${cerca.map(({ v }) => `<option value="${esc(v.id)}">${fd(v.fecha)} · Docto ${esc(v.dcto || '—')} · ${dinero(v.monto)} · ${esc(v.productos.slice(0, 40))}</option>`).join('')}</select></label></div>
      <div class="filtros" style="margin-top:12px"><label style="flex:1">Comentario<input id="d-com" maxlength="300" value="${esc(f.comentario)}" placeholder="Por qué se acepta o se ignora"></label></div>
      <p class="error" id="d-err"></p><div class="botones"><button class="primario" data-dec="">${f.decision ? 'Guardar y quitar decisión' : 'Guardar'}</button><button class="secundario" data-dec="Aceptada">Dar por buena</button><button class="secundario" data-dec="Ignorar">Ignorar factura</button><button class="secundario" data-cerrar>Cerrar</button></div>` : '<div class="botones"><button class="secundario" data-cerrar>Cerrar</button></div>'}`);
    w.el.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', async () => {
      const com = w.el.querySelector('#d-com').value.trim(), err = w.el.querySelector('#d-err');
      if (b.dataset.dec && !com) { err.textContent = 'Escribe el motivo en el comentario'; return; }
      b.disabled = true;
      try { await api('/api/conciliacion/facturas/' + encodeURIComponent(f.id), { decision: b.dataset.dec, comentario: com, venta: w.el.querySelector('#d-venta').value }); w.cerrar(); ver(); } catch (e) { err.textContent = e.message; b.disabled = false; }
    }));
  }
  $('#f-q').addEventListener('input', lista);

  // Subir la lista: columnas propuestas → se confirman → se guardan de 100 en 100.
  const CAMPOS = [['fecha', 'Fecha *'], ['monto', 'Monto *'], ['tienda', 'Tienda'], ['dcto', 'Docto'], ['folio', 'Folio de factura'], ['tipo', 'Tipo']];
  async function archivo(arch) {
    $('#e-sub').textContent = ''; $('#f-mapa').innerHTML = '<p class="nota">Leyendo el archivo…</p>';
    let L; try { L = await api('/api/conciliacion/leer-archivo', { nombre: arch.name, archivo: await leer(arch) }); } catch (e) { $('#f-mapa').innerHTML = ''; $('#e-sub').textContent = e.message; return; }
    const tiendas = [...$('#tienda').options].map((o) => o.value).filter(Boolean);
    const pintar = (i) => {
      const h = L.hojas[i];
      $('#f-mapa').innerHTML = `<div class="filtros" style="margin-top:16px">${L.hojas.length > 1 ? `<label>Hoja<select id="x-hoja">${L.hojas.map((x, k) => `<option value="${k}"${k === i ? ' selected' : ''}>${esc(x.hoja)}</option>`).join('')}</select></label>` : ''}
        ${CAMPOS.map(([k, t]) => `<label>${t}<select data-col="${k}"><option value="-1">No viene</option>${h.columnas.map((c, n) => `<option value="${n}"${h.mapa[k] === n ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`).join('')}
        <label>Si no dice la tienda<select id="x-tienda"><option value="">Elige…</option>${tiendas.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
        <label>El monto viene<select id="x-iva"><option value="">Con IVA</option><option value="1">Sin IVA (sumar 16%)</option></select></label></div>
        <p class="nota">${h.filas.length} filas. Así se leen las primeras:</p><div style="overflow-x:auto"><table><tr>${h.columnas.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${h.filas.slice(0, 4).map((f) => `<tr>${h.columnas.map((c, n) => `<td>${esc(f[n])}</td>`).join('')}</tr>`).join('')}</table></div>
        <div class="botones"><button class="primario" id="x-guardar">Guardar ${h.filas.length} facturas</button><button class="secundario" id="x-no">Cancelar</button></div><div id="x-av"></div>`;
      if ($('#x-hoja')) $('#x-hoja').addEventListener('change', (e) => pintar(Number(e.target.value)));
      $('#x-no').addEventListener('click', () => { $('#f-mapa').innerHTML = ''; });
      $('#x-guardar').addEventListener('click', async () => {
        const col = {}; document.querySelectorAll('[data-col]').forEach((s) => { col[s.dataset.col] = Number(s.value); });
        if (col.fecha < 0 || col.monto < 0) { $('#e-sub').textContent = 'Elige la columna de fecha y la de monto'; return; }
        if (col.tienda < 0 && !$('#x-tienda').value) { $('#e-sub').textContent = 'Elige la columna de tienda, o una tienda para todo el archivo'; return; }
        $('#e-sub').textContent = ''; $('#x-guardar').disabled = true;
        const g = (f, k) => col[k] < 0 ? '' : f[col[k]];
        // Se saltan renglones vacíos y el de totales; las filas idénticas se numeran para no perderlas.
        const vistas = {}, filas = h.filas.map((f, k) => ({ fila: k + 1, fecha: g(f, 'fecha'), monto: g(f, 'monto'), tienda: g(f, 'tienda'), dcto: g(f, 'dcto'), folio: g(f, 'folio'), tipo: g(f, 'tipo') })).filter((x) => String(x.fecha ?? '').trim() || String(x.dcto ?? '').trim() || String(x.folio ?? '').trim());
        filas.forEach((x) => { const k = [x.fecha, x.monto, x.tienda, x.dcto, x.folio].join('|'); x.n = vistas[k] = (vistas[k] || 0) + 1; });
        const T = { c: 0, r: 0, e: [] }, extra = { lote: arch.name, tiendaDefecto: $('#x-tienda').value, sinIVA: !!$('#x-iva').value };
        $('#x-av').innerHTML = '<div class="avance"><i></i></div>';
        try {
          for (let k = 0; k < filas.length; k += 100) { const r = await api('/api/conciliacion/facturas', { ...extra, filas: filas.slice(k, k + 100) }); T.c += r.creadas; T.r += r.repetidas; T.e.push(...r.errores); $('#x-av i').style.width = Math.min(100, (k + 100) / filas.length * 100) + '%'; }
          $('#f-mapa').innerHTML = `<p><b>${T.c} facturas guardadas.</b>${T.r ? ` ${T.r} ya estaban.` : ''}${T.e.length ? ` ${T.e.length} no se pudieron guardar:` : ''}</p>${T.e.length ? `<ul class="nota">${T.e.slice(0, 15).map((e) => `<li>Fila ${e.fila}: ${esc(e.error)}</li>`).join('')}</ul>` : ''}`;
          lotes(); ver();
        } catch (e) { $('#e-sub').textContent = `${e.message}. Se guardaron ${T.c}; vuelve a subir el mismo archivo para continuar.`; $('#x-guardar').disabled = false; }
      });
    };
    pintar(0);
  }
  zona($('#f-zona'), $('#f-archivo'), archivo);
  async function lotes() {
    try {
      const { lotes: l } = await api('/api/conciliacion/lotes');
      $('#f-lotes').innerHTML = l.length ? '<h2 style="margin-top:18px">Archivos cargados</h2><table>' + l.map((x, i) => `<tr><td><b>${esc(x.lote)}</b></td><td>${fd(x.desde)} a ${fd(x.hasta)}</td><td class="num">${x.n} facturas</td><td class="num">${dinero(x.monto)}</td><td><button class="secundario" data-lote="${i}">Quitar</button></td></tr>`).join('') + '</table>' : '';
      document.querySelectorAll('[data-lote]').forEach((b) => b.addEventListener('click', () => {
        const x = l[Number(b.dataset.lote)], w = ventana(`<h2>¿Quitar "${esc(x.lote)}"?</h2><p>Se borran sus ${x.n} facturas y lo que hayas ligado o aceptado en ellas. Los tickets no se tocan.</p><p class="error"></p><div class="botones"><button class="primario" data-si>Sí, quitar</button><button class="secundario" data-cerrar>Cancelar</button></div>`);
        w.el.querySelector('[data-si]').addEventListener('click', async (e) => { e.target.disabled = true; try { while ((await api('/api/conciliacion/borrar-lote', { lote: x.lote })).faltan); w.cerrar(); lotes(); ver(); } catch (er) { w.el.querySelector('.error').textContent = er.message; e.target.disabled = false; } });
      }));
    } catch (e) { $('#f-lotes').innerHTML = ''; }
  }
  document.addEventListener('vista', (e) => { if (e.detail === 'facturas' && !$('#f-partes [data-admin]').classList.contains('oculto')) lotes(); });
  // Lista, por tipo y subir: una cosa a la vez, sin bajar por la página.
  function partes(cont, mapa, extra) {
    cont.addEventListener('click', (e) => { const b = e.target.closest('[data-parte]'); if (!b) return; cont.querySelectorAll('[data-parte]').forEach((x) => { x.classList.toggle('activa', x === b); x.setAttribute('aria-pressed', x === b); }); Object.entries(mapa).forEach(([k, id]) => $(id).classList.toggle('oculto', k !== b.dataset.parte)); extra(b.dataset.parte); });
  }
  const verF = (p) => ['#f-q', '#f-cuantas'].forEach((x) => $(x).classList.toggle('oculto', p !== 'lista'));
  partes($('#f-partes'), { lista: '#f-lista', tipo: '#f-tipo', subir: '#f-subir' }, verF);
  partes($('#k-partes'), { tickets: '#k-tickets', servicios: '#k-servicios', sin: '#k-sinticket' }, (p) => ['#k-q', '#k-estado', '#k-cuantas'].forEach((x) => $(x).classList.toggle('oculto', p !== 'tickets')));

  // ── Citas por ticket ──────────────────────────────────────────────────
  let C = null;
  const COLC = { 'Completo': 'verde', 'En curso': 'gris', 'Sin usar': '', 'De más': 'rojo', 'Sesiones sin definir': '', 'No incluye': 'gris' };
  function citas(j) {
    C = j; const s = j.resumen;
    $('#k-cifras').innerHTML = cifra('Tickets de servicio', s.tickets) + cifra('Sesiones incluidas', s.incluidas) + cifra('Aplicadas', s.aplicadas) + cifra('Pendientes', s.pendientes) + cifra('Ya agendadas', s.agendadas) + cifra('No asistió o canceló', s.noAplicadas, s.noAplicadas > 0) + cifra('Tickets sin usar', s.sinUsar, s.sinUsar > 0) + cifra('Tickets completos', s.completos) + cifra('Con sesiones de más', s.deMas, s.deMas > 0) + cifra('Sesiones sin definir', s.sinDefinir, s.sinDefinir > 0);
    const n = {}; j.tickets.forEach((t) => { n[t.estado] = (n[t.estado] || 0) + 1; }); const antes = $('#k-estado').value;
    $('#k-estado').innerHTML = '<option value="">Todos</option>' + Object.keys(COLC).filter((e) => n[e]).map((e) => `<option value="${e}"${e === antes ? ' selected' : ''}>${e} (${n[e]})</option>`).join('');
    listaC(); $('#k-ns').textContent = j.servicios.filter((x) => !x.confirmado).length || ''; $('#k-nt').textContent = j.sinTicket.length || '';
    $('#t-ser').innerHTML = '<tr><th>Código</th><th>Servicio</th><th class="num">Tickets</th><th>Sesiones</th><th>Estado</th></tr>' + j.servicios.map((x) => `<tr><td>${esc(x.codigo)}</td><td>${esc(x.nombre)}</td><td class="num">${x.tickets}</td><td>${j.admin ? `<span class="filtros" style="gap:6px;flex-wrap:nowrap"><input type="number" min="0" max="60" style="min-width:0;width:74px" aria-label="Sesiones de ${esc(x.nombre)}" data-ses="${esc(x.codigo)}" value="${x.sesiones ?? ''}"><button class="secundario" data-gs="${esc(x.codigo)}">${x.confirmado ? 'Guardar' : 'Confirmar'}</button></span>` : (x.sesiones ?? '—')}</td><td>${x.confirmado ? '<span class="chip verde">Confirmado</span>' : `<span class="chip">${x.sesiones == null ? 'Falta definir' : 'Por confirmar'}</span>`}<span class="error" data-es="${esc(x.codigo)}"></span></td></tr>`).join('');
    document.querySelectorAll('[data-gs]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.gs; b.disabled = true;
      try { await api('/api/conciliacion/servicios', { codigo: k, nombre: j.servicios.find((x) => x.codigo === k).nombre, sesiones: $(`[data-ses="${k}"]`).value }); ver(); } catch (e) { $(`[data-es="${k}"]`).textContent = ' ' + e.message; b.disabled = false; }
    }));
    $('#t-sin').innerHTML = '<tr><th>Última sesión</th><th>Tienda</th><th>Docto</th><th>Cliente</th><th>Servicio en la hoja</th><th>Compra</th><th class="num">Aplicadas</th><th>Ticket</th></tr>' + (j.sinTicket.slice(0, 100).map((x, i) => `<tr><td style="white-space:nowrap">${fd(x.fechas[x.fechas.length - 1])}</td><td>${esc(corta(x.tienda))}</td><td>${esc(x.dcto || '—')}</td><td>${esc(x.cliente)}</td><td>${esc(x.servicio)}</td><td style="white-space:nowrap">${fd(x.compra) || '—'}</td><td class="num">${x.aplicadas}</td><td>${j.admin && x.ids.length ? `<button class="secundario" data-ligar="${i}">${x.sugeridos.length ? 'Ver parecidos' : 'Buscar'}</button>` : ''}</td></tr>`).join('') || vacia(8, 'Todas las sesiones tienen su ticket.'));
    document.querySelectorAll('[data-ligar]').forEach((b) => b.addEventListener('click', () => ligar(j.sinTicket[Number(b.dataset.ligar)])));
    $('#k-sin').textContent = j.sinTicket.length > 100 ? `Se muestran 100 de ${j.sinTicket.length}. El Excel las trae todas.` : '';
  }
  const linea = (t) => `${fd(t.fecha)} · Docto ${esc(t.dcto || '—')} · ${dinero(t.monto)} · ${esc(t.servicios.map((s) => s.nombre).join(' + ').slice(0, 60) || 'Servicio')} · ${esc(t.estado)}`;
  function ligar(x) {
    const w = ventana(`<h2>¿De qué ticket es esta hoja?</h2><p>${esc(x.cliente || 'Sin cliente')} · Docto ${esc(x.dcto || '—')} · compra ${fd(x.compra) || '—'} · ${dinero(x.monto)}<br>Sesiones: ${x.fechas.map((y) => fd(y)).join(', ')}</p>
      <label>Buscar por Docto, fecha o monto<input id="l-q" placeholder="${x.sugeridos.length ? 'Abajo están los más parecidos' : 'Escribe para buscar'}"></label><div id="l-lista" class="botones" style="flex-direction:column"></div><p class="error" id="l-err"></p><div class="botones"><button class="secundario" data-cerrar>Cerrar</button></div>`);
    const pinta = () => {
      const q = w.el.querySelector('#l-q').value.trim().toLowerCase();
      const l = (q ? C.tickets.filter((t) => t.tienda === x.tienda && [t.dcto, t.fecha, t.monto, t.cliente].join(' ').toLowerCase().includes(q)) : x.sugeridos.map((id) => C.tickets.find((t) => t.id === id)).filter(Boolean)).slice(0, 12);
      w.el.querySelector('#l-lista').innerHTML = l.map((t) => `<button class="secundario" style="text-align:left" data-t="${esc(t.id)}">${linea(t)}</button>`).join('') || (q ? '<p class="nota">Ningún ticket en las fechas del reporte.</p>' : '');
    };
    w.el.querySelector('#l-q').addEventListener('input', pinta); pinta();
    w.el.querySelector('#l-lista').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return; b.disabled = true;
      try { await api('/api/conciliacion/ligar-sesiones', { ids: x.ids, venta: b.dataset.t }); w.cerrar(); ver(); } catch (er) { w.el.querySelector('#l-err').textContent = er.message; b.disabled = false; }
    });
  }
  function puntos(t) {
    const n = t.aplicadas.length, tot = t.incluidas == null ? n : Math.max(t.incluidas, n), h = [];
    for (let i = 0; i < Math.min(tot, 24); i++) h.push(`<i class="${i < n ? (t.incluidas != null && i >= t.incluidas ? 'mas' : 'si') : i < n + t.agendadas.length ? 'ag' : ''}"></i>`);
    return `<span class="puntos" aria-hidden="true">${h.join('')}</span>`;
  }
  function listaC() {
    if (!C) return;
    const q = $('#k-q').value.trim().toLowerCase(), e = $('#k-estado').value;
    const l = C.tickets.filter((t) => (!e || t.estado === e) && (!q || [t.dcto, t.cliente, t.vendedor, ...t.servicios.map((s) => s.nombre), ...t.folios].join(' ').toLowerCase().includes(q)));
    $('#t-cit').innerHTML = '<tr><th>Compra</th><th>Docto</th><th>Cliente</th><th>Servicio</th><th>Sesiones</th><th class="num">Aplicadas</th><th class="num">Pendientes</th><th>Agendadas</th><th>No aplicadas</th><th>Estado</th></tr>' + (l.slice(0, MAX).map((t) => `<tr class="toca" tabindex="0" data-cit="${esc(t.id)}"><td style="white-space:nowrap">${fd(t.fecha)}<br><span class="nota">${esc(corta(t.tienda))}</span></td><td>${esc(t.dcto || '—')}</td><td>${esc(t.cliente || '—')}</td><td>${esc(t.servicios.map((s) => s.nombre + (s.piezas ? ' x' + s.piezas : '')).join(' + ') || 'Servicio sin código')}</td><td>${puntos(t)}</td><td class="num">${t.aplicadas.length}${t.incluidas == null ? '' : ' de ' + t.incluidas}</td><td class="num">${t.pendientes ?? '—'}</td><td>${t.agendadas.map((a) => fd(a.fecha)).join('<br>') || '—'}</td><td>${t.noAplicadas.length || '—'}</td><td><span class="chip ${COLC[t.estado]}">${esc(t.estado)}</span></td></tr>`).join('') || vacia(10, 'Sin tickets de servicio con estos filtros.'));
    document.querySelectorAll('[data-cit]').forEach((r) => { const ir = () => detalleC(C.tickets.find((t) => t.id === r.dataset.cit)); r.addEventListener('click', ir); r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ir(); }); });
    $('#k-cuantas').textContent = l.length > MAX ? `Se muestran ${MAX} de ${l.length}. El Excel los trae todos.` : l.length + (l.length === 1 ? ' ticket' : ' tickets');
  }
  function detalleC(t) {
    const w = C.admin && t.folios.length === 1;
    const f = [...t.aplicadas.map((a) => [a.fecha, 'Aplicada', 'verde', [a.facialista, a.lugar, a.de].filter(Boolean).join(' · ')]), ...t.agendadas.map((a) => [a.fecha, 'Agendada', 'gris', String(a.hora || '').slice(0, 5)]), ...t.noAplicadas.map((a) => [a.fecha, 'No aplicada', 'rojo', a.motivo])].sort((a, b) => a[0].localeCompare(b[0]));
    const v = ventana(`<h2>Docto ${esc(t.dcto || '—')} · ${dinero(t.monto)}</h2><p>${fd(t.fecha)} · ${esc(t.tienda)}<br>${esc(t.cliente || 'Sin cliente')} · Vendió: ${esc(t.vendedor || '—')}<br>${t.folios.map((f) => `<button type="button" class="secundario" style="padding:4px 10px;font-size:13px;margin-top:6px" data-ticket="${esc(f)}">Ver ${esc(f)}</button>`).join(' ')}</p>
      <p>${t.servicios.map((s) => `${esc(s.nombre)}${s.piezas ? ' x' + s.piezas : ''}: <b>${s.sesiones == null ? 'sesiones sin definir' : s.sesiones * (s.piezas || 1) + (s.sesiones * (s.piezas || 1) === 1 ? ' sesión' : ' sesiones')}</b>`).join('<br>') || 'El ticket no trae el código del servicio.'}${t.segunHoja && t.segunHoja !== t.incluidas ? `<br><span class="nota">La hoja de servicio dice ${t.segunHoja}.</span>` : ''}</p>
      <table><tr><th>Fecha</th><th>Sesión</th><th>Detalle</th></tr>${f.map((x) => `<tr><td>${fd(x[0])}</td><td><span class="chip ${x[2]}">${x[1]}</span></td><td>${esc(x[3])}</td></tr>`).join('') || vacia(3, 'Todavía no hay sesiones.')}</table>
      ${t.porAgendar ? `<p><b>Faltan por agendar: ${t.porAgendar}</b></p>` : ''}${w ? `<div class="filtros" style="margin-top:14px"><label>Sesiones de este ticket<input id="s-n" style="min-width:230px" type="number" min="0" max="60" value="${t.aMano ? t.incluidas : ''}" placeholder="${t.incluidas == null ? 'Sin definir' : 'Las del servicio: ' + t.incluidas}"></label><button class="primario" id="s-g">Guardar</button></div><p class="error" id="s-e"></p>` : ''}<div class="botones"><button class="secundario" data-cerrar>Cerrar</button></div>`);
    if (w) v.el.querySelector('#s-g').addEventListener('click', async (e) => { e.target.disabled = true; try { await api('/api/conciliacion/ticket/' + encodeURIComponent(t.id), { sesiones: v.el.querySelector('#s-n').value }); v.cerrar(); ver(); } catch (er) { v.el.querySelector('#s-e').textContent = er.message; e.target.disabled = false; } });
  }
  $('#k-q').addEventListener('input', listaC); $('#k-estado').addEventListener('change', listaC);

  // ── Historial del bot ─────────────────────────────────────────────────
  zona($('#h-zona'), $('#h-archivo'), async (arch) => {
    $('#e-his').textContent = ''; $('#h-previa').innerHTML = '<p class="nota">Leyendo y comparando con lo que ya está…</p>';
    let H; try { H = await api('/api/conciliacion/historial/leer', { archivo: await leer(arch) }); } catch (e) { $('#h-previa').innerHTML = ''; $('#e-his').textContent = e.message; return; }
    const r = H.resumen, fuera = Object.entries(H.fuera).sort((a, b) => b[1] - a[1]);
    $('#h-previa').innerHTML = `<div class="cifras" style="margin-top:16px">${cifra('Tickets nuevos', r.ventasNuevas)}${cifra('Monto', dinero(r.montoNuevas))}${cifra('Tickets que ya están', r.ventasYa)}${cifra('Sesiones nuevas', r.sesionesNuevas)}${cifra('Sesiones que ya están', r.sesionesYa)}</div>
      ${fuera.length ? `<h2 style="margin-top:18px">No entran</h2><table>${fuera.map(([m, n]) => `<tr><td>${esc(m)}</td><td class="num">${n}</td></tr>`).join('')}</table>` : ''}
      ${r.ventasNuevas + r.sesionesNuevas ? `<p>Al cargarlos, el reporte de Ventas de esos meses va a incluir estos tickets.</p><div class="botones"><button class="primario" id="h-ir">Cargar ${r.ventasNuevas} tickets y ${r.sesionesNuevas} sesiones</button></div>` : '<p><b>Todo lo de este archivo ya está cargado.</b></p>'}<div id="h-av"></div>`;
    if ($('#h-ir')) $('#h-ir').addEventListener('click', async () => {
      $('#h-ir').disabled = true; const tot = H.ventas.length + H.sesiones.length, T = { ventas: 0, sesiones: 0 }, errs = []; let van = 0;
      $('#h-av').innerHTML = '<div class="avance"><i></i></div><p class="nota">Cargando. No cierres esta página.</p>';
      try {
        for (const tipo of ['ventas', 'sesiones']) for (let k = 0; k < H[tipo].length; k += 25) { const p = H[tipo].slice(k, k + 25), x = await api('/api/conciliacion/historial/guardar', { tipo, filas: p }); T[tipo] += x.creadas; errs.push(...x.errores); van += p.length; $('#h-av i').style.width = van / tot * 100 + '%'; $('#h-av p').textContent = `Cargando ${van} de ${tot}. No cierres esta página.`; }
        $('#h-previa').innerHTML = `<p><b>Listo: ${T.ventas} tickets y ${T.sesiones} sesiones.</b></p>${errs.length ? `<p>${errs.length} no se pudieron guardar:</p><ul class="nota">${errs.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`;
      } catch (e) { $('#e-his').textContent = `${e.message}. Van ${T.ventas} tickets y ${T.sesiones} sesiones; vuelve a subir el mismo archivo para continuar.`; $('#h-av').innerHTML = ''; }
    });
  });

  window.Cuadre = { facturas, citas };
})();
