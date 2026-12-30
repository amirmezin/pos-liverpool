// Página de reportes: ver el ticket con su foto, corregirlo o confirmarlo.
(function () {
  const { $, esc, dinero, acceso, ver, lado, cabLado, corta, fd } = window.Reportes;
  let cola = [], pendiente = null, T = null, W = null, fotoN = 0, giro = 0, urls = [], turno = 0, huboCambios = false;
  const cab = () => { const a = acceso(); return a.llave ? { 'X-Reportes-Llave': a.llave } : { 'X-POS-Sesion': a.sesion }; };
  async function api(ruta, cuerpo) {
    const r = await fetch(ruta, { method: cuerpo ? 'POST' : 'GET', headers: { ...cab(), 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Error ' + r.status), j); return j;
  }
  const q = (s) => W.querySelector(s);
  const limpiar = () => { urls.forEach((u) => u && URL.revokeObjectURL(u)); urls = []; };
  const sucio = () => !!(T && W && q('#rv-form') && Object.keys(cambios()).length);
  function cerrar(forzar) {
    if (!W) return;
    if (!forzar && sucio() && W.dataset.avisado !== '1') { W.dataset.avisado = '1'; q('#rv-err').textContent = 'Tienes correcciones sin guardar. Cierra otra vez para descartarlas.'; return; }
    limpiar(); W.remove(); W = null; T = null; turno++; document.removeEventListener('keydown', tecla); document.body.style.overflow = '';
    if (pendiente) { cola = pendiente; pendiente = null; }
    if (huboCambios) { huboCambios = false; lado(null); ver(); }
  }
  function tecla(e) { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } }

  async function abrir(id) {
    if (!W) { W = document.createElement('div'); W.className = 'fondo'; W.style.zIndex = 20; document.body.appendChild(W); document.body.style.overflow = 'hidden'; document.addEventListener('keydown', tecla); W.addEventListener('click', (e) => { if (e.target === W) cerrar(); }); }
    const yo = ++turno; limpiar(); T = null; fotoN = 0; giro = 0; W.dataset.avisado = '';
    W.innerHTML = '<div class="caja" role="dialog" aria-modal="true" style="text-align:center"><p class="nota">Abriendo el ticket…</p></div>';
    try { const t = await api('/api/revision/ticket?id=' + encodeURIComponent(id)); if (yo !== turno || !W) return; T = t; pintar(); }
    catch (e) { if (yo === turno && W) { W.innerHTML = `<div class="caja"><p class="error">${esc(e.message)}</p><button class="secundario" id="rv-x">Cerrar</button></div>`; q('#rv-x').addEventListener('click', () => cerrar(true)); } }
  }
  const pos = () => cola.findIndex((x) => x.id === T.id);
  function pintar() {
    const d = T.datos, i = pos(), motivos = i >= 0 ? cola[i].motivos : [], varios = d.vendedores.length > 1, l = T.leido, fac = d.facialistas || [];
    const nom = (id) => (T.vendedores.find((v) => v.id === id) || {}).nombre || id;
    W.innerHTML = `<div class="caja rev" role="dialog" aria-modal="true" aria-label="Ticket ${esc(T.id)}">
      <div class="rev-foto"><div class="rev-marco" id="rv-marco"></div><div class="rev-bot" id="rv-bot"></div><input type="file" accept="image/*" id="rv-sube" class="oculto"></div>
      <div class="rev-datos"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h2 style="margin:0">${esc(T.id)}</h2><p class="nota" style="margin:2px 0 10px">${esc(T.tienda)} · ${esc(T.origen)} · ${esc(T.registrado)}</p></div><button type="button" class="secundario" id="rv-x" aria-label="Cerrar" style="padding:6px 12px">✕</button></div>
      <div style="margin-bottom:12px">${motivos.map((m) => `<span class="chip">${esc(m)}</span>`).join('')}${T.revisado ? `<span class="chip verde">Revisado por ${esc(T.revisado.por)} · ${esc(T.revisado.en)}</span>` : ''}${T.cancelada ? '<span class="chip rojo">Cancelado</span>' : ''}</div>
      <div id="rv-rep"></div>
      <form id="rv-form"><div class="rev-dos">
        <label>Monto<input name="monto" inputmode="decimal" value="${d.monto || ''}"></label><label>No. de Docto<input name="dcto" value="${esc(d.dcto)}"></label>
        <label>Fecha<input name="fecha" type="date" value="${esc(d.fecha)}"></label><label>Hora<input name="hora" type="time" value="${esc(d.hora)}"></label>
        <label>Tipo<select name="tipo"${T.conInventario ? ' disabled title="Ya descontó inventario"' : ''}><option value="Mercancía"${d.tipo !== 'Servicio' ? ' selected' : ''}>Producto</option><option${d.tipo === 'Servicio' ? ' selected' : ''}>Servicio</option></select></label>
        <label>Vendedor<select name="vendedor">${varios ? `<option value="*" selected>Repartida: ${esc(d.vendedores.map((v) => `${nom(v.id)} ${v.pct}%`).join(', '))}</option>` : ''}<option value="">Sin vendedor</option>${T.vendedores.map((v) => `<option value="${esc(v.id)}"${!varios && d.vendedores[0] && d.vendedores[0].id === v.id ? ' selected' : ''}>${esc(v.nombre)}${v.puesto !== 'Vendedor' ? ` (${esc(v.puesto.toLowerCase())})` : ''}</option>`).join('')}</select></label></div>
        <label>¿Colaboró un facialista? (sin porcentaje)<select name="fac">${fac.length > 1 ? `<option value="*" selected>${esc(fac.map(nom).join(' y '))}</option>` : ''}<option value="">Nadie</option>${[[1, 'Facialistas'], [0, 'Los demás']].map(([k, n]) => { const g = T.vendedores.filter((v) => !!v.facialista === !!k); return g.length ? `<optgroup label="${n}">${g.map((v) => `<option value="${esc(v.id)}"${fac.length === 1 && fac[0] === v.id ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
        ${!d.vendedores.length && (l.vendedorBot || T.sugerido) ? `<p class="nota" style="margin:-4px 0 12px">${l.vendedorBot ? `Lo mandó: <b>${esc(l.vendedorBot)}</b>. ` : ''}${T.sugerido ? `El VEND ${esc(l.vend)} antes fue de ${esc(nom(T.sugerido))}. <button type="button" class="secundario" id="rv-sug" style="padding:3px 10px;font-size:13px">Usarlo</button>` : ''}</p>` : ''}
        <label>Productos o servicios<textarea name="productos" rows="3">${esc(d.productos)}</textarea></label>
        <p class="nota" style="margin:0 0 12px">${[l.term && 'TERM ' + l.term, l.tda && 'TDA ' + l.tda, l.vend && 'VEND ' + l.vend, l.confianza && 'Lectura con confianza ' + l.confianza, l.notas].filter(Boolean).map(esc).join(' · ')}</p>
        <label>Comentario<input name="comentario" maxlength="300" placeholder="Opcional"></label>
        <div class="rev-pie"><p class="error" id="rv-err" style="margin:0 0 6px"></p>
        ${T.cancelada ? '' : '<button class="primario" id="rv-ok" style="width:100%"></button>'}
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${i >= 0 && cola.length > 1 ? `<button type="button" class="secundario" id="rv-ant" ${i ? '' : 'disabled'}>‹ Anterior</button><button type="button" class="secundario" id="rv-sig" ${i < cola.length - 1 ? '' : 'disabled'}>Saltar ›</button><span class="nota" style="align-self:center">${i + 1} de ${cola.length}</span>` : ''}${T.cancelada ? '' : '<button type="button" class="secundario" id="rv-can" style="margin-left:auto">Cancelar ticket</button>'}</div>
        <div id="rv-can-c"></div></div>
      </form>
      ${T.historial || T.nota ? `<details style="margin-top:14px"><summary class="nota" style="cursor:pointer">Notas e historial</summary><p class="nota" style="white-space:pre-line">${esc([T.nota, T.historial].filter(Boolean).join('\n'))}</p></details>` : ''}</div></div>`;
    q('#rv-x').addEventListener('click', () => cerrar());
    const f = q('#rv-form'); f.addEventListener('input', () => { q('#rv-err').textContent = ''; marcar(); }); f.addEventListener('submit', (e) => { e.preventDefault(); guardar(false); });
    if (q('#rv-sug')) q('#rv-sug').addEventListener('click', () => { f.vendedor.value = T.sugerido; marcar(); });
    const ir = (n) => () => { if (sucio() && W.dataset.avisado !== '1') { W.dataset.avisado = '1'; q('#rv-err').textContent = 'Tienes correcciones sin guardar. Toca otra vez para descartarlas.'; return; } abrir(cola[i + n].id); };
    if (q('#rv-ant')) { q('#rv-ant').addEventListener('click', ir(-1)); q('#rv-sig').addEventListener('click', ir(1)); }
    if (q('#rv-can')) q('#rv-can').addEventListener('click', () => {
      q('#rv-can-c').innerHTML = '<div class="rev-rep" style="margin:12px 0 0"><label>¿Por qué se cancela?<input id="rv-mot" maxlength="300" placeholder="Por ejemplo: foto repetida del mismo ticket"></label><p class="nota" style="margin:0 0 8px">Deja de sumar en los reportes. Si descontó inventario, se regresa.</p><button type="button" class="primario" id="rv-can-ok">Sí, cancelar ticket</button></div>';
      q('#rv-mot').focus(); q('#rv-can-ok').addEventListener('click', async (e) => { e.target.disabled = true; try { await api('/api/revision/cancelar', { id: T.id, motivo: q('#rv-mot').value }); siguiente(); } catch (er) { q('#rv-err').textContent = er.message; e.target.disabled = false; } });
    });
    repetidos(T.repetidos); marcar(); fotos();
    q('#rv-sube').addEventListener('change', async (e) => {
      const a = e.target.files[0]; if (!a) return; q('#rv-marco').innerHTML = '<p>Guardando la foto…</p>';
      try { await api('/api/revision/foto', { id: T.id, foto: await achicar(a) }); T.fotos = (await api('/api/revision/ticket?id=' + encodeURIComponent(T.id))).fotos; fotoN = T.fotos.length - 1; } catch (er) { q('#rv-err').textContent = er.message; }
      fotos();
    });
  }
  function repetidos(l) {
    q('#rv-rep').innerHTML = l.length ? `<div class="rev-rep"><b>Mismo Docto y fecha que:</b>${l.map((r) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:6px"><span>${esc(r.id)} · ${dinero(r.monto)} · ${r.tipo === 'Mercancía' ? 'Producto' : esc(r.tipo)} · ${esc(r.productos.split(' · Códigos')[0].slice(0, 60) || 'sin productos')}</span><button type="button" class="secundario" data-otro="${esc(r.id)}" style="padding:4px 10px;font-size:13px">Ver</button></div>`).join('')}<p class="nota" style="margin:8px 0 0">Si es el mismo ticket, cancela uno. Si son compras distintas, confirma este.</p></div>` : '';
    q('#rv-rep').querySelectorAll('[data-otro]').forEach((b) => b.addEventListener('click', () => { if (sucio() && W.dataset.avisado !== '1') { W.dataset.avisado = '1'; q('#rv-err').textContent = 'Tienes correcciones sin guardar. Toca otra vez para descartarlas.'; return; } abrir(b.dataset.otro); }));
  }
  function cambios() {
    const f = q('#rv-form'), d = T.datos, c = {}, v0 = d.vendedores.length > 1 ? '*' : (d.vendedores[0] || {}).id || '';
    if (Number(f.monto.value.replace(/[$,\s]/g, '')) !== d.monto) c.monto = 1; ['dcto', 'fecha', 'hora', 'productos'].forEach((k) => { if (f[k].value.trim() !== String(d[k]).trim()) c[k] = 1; });
    if (f.tipo.value !== d.tipo) c.tipo = 1; if (f.vendedor.value !== v0) c.vendedor = 1; const a = d.facialistas || []; if (f.fac.value !== (a.length > 1 ? '*' : a[0] || '')) c.fac = 1; return c;
  }
  function marcar() {
    const f = q('#rv-form'), c = cambios(), n = Object.keys(c).length; W.dataset.avisado = '';
    ['monto', 'dcto', 'fecha', 'hora', 'tipo', 'vendedor', 'fac', 'productos'].forEach((k) => f[k].closest('label').classList.toggle('cambio', !!c[k]));
    if (q('#rv-ok')) { q('#rv-ok').textContent = n ? `Guardar ${n === 1 ? 'la corrección' : `${n} correcciones`}` : 'Todo está correcto'; q('#rv-ok').dataset.rep = ''; }
  }
  function siguiente() {
    huboCambios = true; const i = pos(); if (i < 0) return cerrar(true);
    cola.splice(i, 1); if (!cola.length) return cerrar(true); abrir(cola[Math.min(i, cola.length - 1)].id);
  }
  async function guardar() {
    const f = q('#rv-form'), b = q('#rv-ok'); if (f.fac.value && f.fac.value === f.vendedor.value) { q('#rv-err').textContent = 'El vendedor y quien colaboró no pueden ser la misma persona'; return; }
    const repe = b.dataset.rep === '1' || (T.repetidos.length > 0 && !cambios().dcto && !cambios().fecha); q('#rv-err').textContent = ''; b.disabled = true;
    try {
      await api('/api/revision/ticket', { id: T.id, version: T.version, comentario: f.comentario.value, aceptarRepetido: repe, datos: { monto: f.monto.value, dcto: f.dcto.value, fecha: f.fecha.value, hora: f.hora.value, tipo: f.tipo.value, vendedor: f.vendedor.value, facialistas: f.fac.value === '*' ? undefined : [f.fac.value].filter(Boolean), productos: f.productos.value } });
      siguiente();
    } catch (e) {
      q('#rv-err').textContent = e.message; b.disabled = false;
      if (e.codigo === 'repetido') { repetidos(e.repetidos); b.dataset.rep = '1'; b.textContent = 'Son distintos, guardar de todos modos'; }
      if (/comentario/.test(e.message)) f.comentario.focus();
    }
  }

  // ── Foto ──
  async function fotos() {
    const m = q('#rv-marco'), n = T.fotos.length, yo = turno;
    q('#rv-bot').innerHTML = (n ? '<button type="button" data-f="zoom">Ampliar</button><button type="button" data-f="giro">Girar</button>' : '') + (n > 1 ? `<button type="button" data-f="otra">Foto ${fotoN + 1} de ${n} ›</button>` : '') + (T.cancelada ? '' : `<button type="button" data-f="sube">${n ? 'Agregar otra foto' : 'Agregar foto'}</button>`);
    if (!n) { m.innerHTML = `<p>Este ticket no tiene foto guardada.${T.origen === 'Historial Sheet' ? '<br>Viene del historial del bot: la foto quedó en el grupo de WhatsApp.' : ''}</p>`; return; }
    m.classList.remove('grande'); m.innerHTML = '<p>Cargando la foto…</p>'; const k = fotoN;
    try {
      if (!urls[k]) { const r = await fetch('/api/revision/foto?' + new URLSearchParams({ id: T.id, archivo: T.fotos[k] }), { headers: cab() }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo abrir la foto'); const u = URL.createObjectURL(await r.blob()); if (yo !== turno) return URL.revokeObjectURL(u); urls[k] = u; }
      if (yo !== turno || k !== fotoN) return; dibujar();
    } catch (e) { if (yo === turno && W) m.innerHTML = `<p>${esc(e.message)}</p>`; }
  }
  // Se gira en un lienzo para que al ampliar se pueda recorrer completa.
  function dibujar() {
    const m = q('#rv-marco'), img = new Image(), yo = turno;
    img.onload = () => {
      if (yo !== turno || !W) return; let el = img; img.alt = 'Foto del ticket ' + T.id;
      if (giro) { const c = document.createElement('canvas'), v = giro % 180; c.width = v ? img.height : img.width; c.height = v ? img.width : img.height; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(giro * Math.PI / 180); x.drawImage(img, -img.width / 2, -img.height / 2); el = new Image(); el.alt = img.alt; el.src = c.toDataURL('image/jpeg', 0.92); }
      const g = m.classList.contains('grande'); m.innerHTML = ''; m.appendChild(el); if (g) tamano(true);
    };
    img.onerror = () => { if (yo === turno && W) m.innerHTML = '<p>No se pudo mostrar la foto.</p>'; }; img.src = urls[fotoN];
  }
  function tamano(g, e) {
    const m = q('#rv-marco'), i = m.querySelector('img'); if (!i) return; const r = i.getBoundingClientRect(), px = e ? (e.clientX - r.left) / r.width : 0.5, py = e ? (e.clientY - r.top) / r.height : 0;
    m.classList.toggle('grande', g); i.style.width = g ? Math.max(i.naturalWidth, r.width * 2) + 'px' : ''; q('[data-f="zoom"]').textContent = g ? 'Ver completa' : 'Ampliar';
    if (g) { m.scrollLeft = i.offsetWidth * px - m.clientWidth / 2; m.scrollTop = i.offsetHeight * py - m.clientHeight / 2; }
  }
  document.addEventListener('click', (e) => {
    if (W && W.contains(e.target)) {
      const f = e.target.closest('[data-f]'), img = e.target.closest('#rv-marco img');
      if (img) return tamano(!q('#rv-marco').classList.contains('grande'), e); if (!f) return;
      if (f.dataset.f === 'zoom') tamano(!q('#rv-marco').classList.contains('grande')); else if (f.dataset.f === 'giro') { giro = (giro + 90) % 360; dibujar(); } else if (f.dataset.f === 'otra') { fotoN = (fotoN + 1) % T.fotos.length; giro = 0; fotos(); } else q('#rv-sube').click();
      return;
    }
    const t = e.target.closest('[data-ticket]'); if (t) abrir(t.dataset.ticket);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !W && e.target.matches && e.target.matches('tr[data-ticket]')) abrir(e.target.dataset.ticket); });
  const achicar = (a) => new Promise((ok, mal) => { const i = new Image(); i.onload = () => { const k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(i.src); ok(c.toDataURL('image/jpeg', 0.85)); }; i.onerror = () => mal(new Error('No se pudo abrir la imagen')); i.src = URL.createObjectURL(a); });

  // ── Vista rápida al lado de la lista: ver la foto y confirmar en un toque ──
  let P = null, uP = '', turnoP = 0;
  const dato = (n, v) => `<div class="dato"><span>${n}</span><b>${v}</b></div>`;
  async function panel(id) {
    const yo = ++turnoP; P = null; if (uP) { URL.revokeObjectURL(uP); uP = ''; }
    lado(cabLado('Ticket') + '<p class="nota">Abriendo el ticket…</p>');
    let t; try { t = await api('/api/revision/ticket?id=' + encodeURIComponent(id)); } catch (e) { if (yo === turnoP && abierto()) lado(cabLado('Ticket') + `<p class="error">${esc(e.message)}</p>`); return; }
    if (yo !== turnoP || !abierto()) return; P = t;
    const d = t.datos, x = cola.find((y) => y.id === id), motivos = x ? x.motivos : [], nom = (v) => (t.vendedores.find((y) => y.id === v) || {}).nombre || v, repe = t.repetidos.length > 0;
    lado(cabLado(d.dcto ? 'Docto ' + esc(d.dcto) : 'Sin Docto', esc(t.id)) +
      (motivos.length || t.revisado || t.cancelada ? `<div>${motivos.map((m) => `<span class="chip">${esc(m)}</span>`).join('')}${t.cancelada ? '<span class="chip rojo">Cancelado</span>' : ''}${t.revisado ? `<span class="chip verde">Revisado por ${esc(t.revisado.por)}</span>` : ''}</div>` : '') +
      `<button type="button" class="foto" id="p-foto" data-ticket="${esc(id)}" aria-label="Abrir el ticket con su foto en grande">${t.fotos.length ? 'Cargando la foto…' : 'Este ticket no tiene foto guardada'}</button>
      <div>${dato('Monto', dinero(d.monto))}${dato('Fecha', fd(d.fecha) + (d.hora ? ', ' + esc(d.hora) : ''))}${dato('Tienda', esc(corta(t.tienda)))}${dato('Vendedor', d.vendedores.map((v) => esc(nom(v.id)) + (d.vendedores.length > 1 ? ` ${v.pct}%` : '')).join('<br>') || 'Sin vendedor')}${(d.facialistas || []).length ? dato('Colaboró', d.facialistas.map((v) => esc(nom(v))).join('<br>')) : ''}${dato(d.tipo === 'Servicio' ? 'Servicio' : 'Producto', esc(d.productos.split(' · Códigos')[0].slice(0, 160)) || '—')}</div>
      ${repe ? `<p class="nota">Hay otro ticket con el mismo Docto y fecha. Compáralos antes de confirmar.</p>` : ''}<p class="error" id="p-err" role="alert"></p>
      <div class="acciones"><button type="button" class="secundario" data-ticket="${esc(id)}">${t.cancelada ? 'Ver completo' : repe ? 'Comparar y corregir' : 'Corregir o cancelar'}</button>${!t.cancelada && !repe && (motivos.length || !t.revisado) ? '<button type="button" class="primario" id="p-ok">Está bien</button>' : ''}</div>`);
    if ($('#p-ok')) $('#p-ok').addEventListener('click', confirmar);
    if (t.fotos.length) try {
      const r = await fetch('/api/revision/foto?' + new URLSearchParams({ id, archivo: t.fotos[0] }), { headers: cab() }); if (!r.ok) throw new Error(); const b = await r.blob(); if (yo !== turnoP || !$('#p-foto')) return;
      uP = URL.createObjectURL(b); const i = new Image(); i.alt = 'Foto del ticket'; i.src = uP; $('#p-foto').replaceChildren(i);
    } catch (e) { if (yo === turnoP && $('#p-foto')) $('#p-foto').textContent = 'No se pudo abrir la foto'; }
  }
  const abierto = () => !$('#lado').classList.contains('oculto');
  // Igual que "Todo está correcto": guarda los mismos datos y lo marca revisado.
  async function confirmar() {
    const t = P, d = t.datos, b = $('#p-ok'); b.disabled = true; b.textContent = 'Guardando…'; $('#p-err').textContent = '';
    try {
      await api('/api/revision/ticket', { id: t.id, version: t.version, comentario: '', aceptarRepetido: false, datos: { monto: d.monto, dcto: d.dcto, fecha: d.fecha, hora: d.hora, tipo: d.tipo, vendedor: d.vendedores.length > 1 ? '*' : (d.vendedores[0] || {}).id || '', productos: d.productos } });
      const i = cola.findIndex((x) => x.id === t.id), sig = i >= 0 ? (cola[i + 1] || cola[i - 1]) : null; await ver(); if (P !== t || !abierto()) return; if (sig) panel(sig.id); else lado(null);
    } catch (e) { if (P !== t || !$('#p-ok')) return; $('#p-err').textContent = e.message + (/comentario/.test(e.message) ? ' Ábrelo en "Corregir o cancelar".' : ''); b.disabled = false; b.textContent = 'Está bien'; }
  }
  window.Revision = { abrir, panel, cola: (l) => { if (!W) cola = l; else pendiente = l; } };
})();
