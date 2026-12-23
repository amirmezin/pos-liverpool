// Página admin: horarios por semana, reinicio de tienda y tablets autorizadas.
{
  const { $, esc, api, post, corta, yo, token } = window.Admin;
  const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const iso = (d) => d.toISOString().slice(0, 10);
  const mover = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const lunes = () => { const h = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }); return mover(h, -((new Date(h + 'T12:00:00Z').getUTCDay() + 6) % 7)); };
  const larga = (f) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const leer = (f) => new Promise((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(',')[1]); r.onerror = () => no(new Error('No se pudo leer el archivo')); r.readAsDataURL(f); });
  async function bajar(ruta, nombre) {
    const r = await fetch(ruta, { headers: { 'X-POS-Sesion': token() } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo descargar');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function llenarTiendas(sel, alCambiar) {
    if (sel.options.length) return;
    const ts = yo().rol === 'Admin' ? ((await (await fetch('/api/tiendas')).json()).tiendas || []).map((x) => x.nombre || x) : yo().tiendas.slice();
    sel.innerHTML = ts.sort().map((t) => `<option value="${esc(t)}">${esc(corta(t))}</option>`).join('');
    if (ts.includes('Liverpool Insurgentes')) sel.value = 'Liverpool Insurgentes';
    sel.dataset.antes = sel.value; sel.addEventListener('change', alCambiar);
  }

  // ── Horarios ──────────────────────────────────────────────────────────
  let semana = lunes(), H = null, T = {}, cambios = false, turno = 0;
  const hayCambios = () => cambios;
  const descartar = () => { if (!cambios) return true; const b = $('#h-guardar'); if (b.dataset.avisado === '1') { cambios = false; return true; } b.dataset.avisado = '1'; $('#h-error').textContent = 'Tienes cambios sin guardar. Guárdalos, o repite la acción para descartarlos.'; return false; };
  function tocado(si) { cambios = si; $('#h-guardar').disabled = !si; $('#h-guardar').dataset.avisado = ''; $('#h-cambios').textContent = si ? 'Cambios sin guardar' : ''; if (si) $('#h-error').textContent = ''; }
  const aMapa = (l) => Object.fromEntries((l || []).map((t) => [t.empleado + ':' + t.dia, { entrada: t.entrada || '', salida: t.salida || '', descanso: !!t.descanso }]));
  async function horarios() {
    try { await llenarTiendas($('#h-tienda'), () => { if (!descartar()) { $('#h-tienda').value = $('#h-tienda').dataset.antes; return; } $('#h-tienda').dataset.antes = $('#h-tienda').value; cargarH(); }); } catch (e) { $('#h-error').textContent = e.message; return; }
    if (!cambios) cargarH();
  }
  async function cargarH(luego) {
    const tienda = $('#h-tienda').value, yo2 = ++turno;
    $('#h-semana').textContent = `${larga(semana)} – ${larga(mover(semana, 6))}`; $('#h-error').textContent = ''; $('#h-aviso').innerHTML = '';
    if (!tienda) { $('#h-estado').textContent = 'No tienes tiendas asignadas.'; return; }
    $('#h-estado').textContent = 'Cargando…'; tocado(false);
    try {
      const j = await api('/api/admin/horarios?' + new URLSearchParams({ tienda, semana })); if (yo2 !== turno) return;
      H = j; T = aMapa(j.turnos); pintarH();
      $('#h-estado').innerHTML = j.existe ? `<span class="chip verde">Guardado</span> ${esc(j.guardadoPor)}${j.guardadoEn ? ' · ' + esc(j.guardadoEn.slice(0, 16)) : ''}` : '<span class="chip ambar">Sin horario</span> Esta semana todavía no tiene horario.';
      $('#h-copiar').disabled = !j.anterior; $('#h-copiar').textContent = j.anterior ? `Copiar la semana del ${larga(j.anterior.semana)}` : 'Sin semana anterior para copiar';
      if (luego) luego();
    } catch (e) { if (yo2 === turno) { $('#h-error').textContent = e.message; $('#h-estado').textContent = ''; $('#t-hor').innerHTML = ''; } }
  }
  function celda(p, i) {
    const k = p.id + ':' + i, t = T[k] || {}, n = esc(p.nombre) + ', ' + DIAS[i];
    const mal = !t.descanso && (!!t.entrada !== !!t.salida || (t.entrada && t.salida <= t.entrada));
    return `<td><div class="turno${t.descanso ? ' desc' : ''}${mal ? ' mal' : ''}" data-k="${esc(k)}"><input type="time" data-c="entrada" value="${esc(t.entrada || '')}" aria-label="Entrada de ${n}"><input type="time" data-c="salida" value="${esc(t.salida || '')}" aria-label="Salida de ${n}"><button type="button" class="suave" aria-pressed="${!!t.descanso}">Descanso</button></div></td>`;
  }
  function pintarH() {
    $('#t-hor').innerHTML = `<tr><th>Persona</th>${DIAS.map((d, i) => `<th>${d} ${Number(mover(semana, i).slice(8))}</th>`).join('')}</tr>` + (H.personas.map((p) => `<tr><td><b>${esc(p.nombre)}</b><br><span class="nota">${esc(p.puesto.replace(' Liverpool', ''))}</span><br><button type="button" class="suave repetir" data-rep="${esc(p.id)}">Repetir en días vacíos</button></td>${DIAS.map((_, i) => celda(p, i)).join('')}</tr>`).join('') || '<tr><td colspan="8" class="nota">Esta tienda no tiene personal activo en ERPNext.</td></tr>');
  }
  const revisar = (c) => { const t = T[c.dataset.k] || {}; c.classList.toggle('mal', !t.descanso && (!!t.entrada !== !!t.salida || !!(t.entrada && t.salida <= t.entrada))); };
  $('#t-hor').addEventListener('input', (e) => { const c = e.target.closest('.turno'); if (!c || !e.target.dataset.c) return; (T[c.dataset.k] = T[c.dataset.k] || { entrada: '', salida: '' })[e.target.dataset.c] = e.target.value; revisar(c); tocado(true); });
  $('#t-hor').addEventListener('click', (e) => {
    const c = e.target.closest('.turno'), rep = e.target.closest('[data-rep]');
    if (rep) {
      const id = rep.dataset.rep, base = DIAS.map((_, i) => T[id + ':' + i]).find((t) => t && !t.descanso && t.entrada && t.salida);
      if (!base) { $('#h-error').textContent = 'Primero pon la entrada y la salida de un día'; return; }
      DIAS.forEach((_, i) => { const t = T[id + ':' + i]; if (!t || (!t.descanso && !t.entrada && !t.salida)) T[id + ':' + i] = { ...base }; }); pintarH(); tocado(true);
    } else if (c && e.target.tagName === 'BUTTON') { const t = T[c.dataset.k] = T[c.dataset.k] || { entrada: '', salida: '' }; t.descanso = !t.descanso; c.classList.toggle('desc', t.descanso); e.target.setAttribute('aria-pressed', t.descanso); revisar(c); tocado(true); }
  });
  const ir = (n) => () => { if (!descartar()) return; semana = mover(semana, n); cargarH(); };
  $('#h-menos').addEventListener('click', ir(-7)); $('#h-mas').addEventListener('click', ir(7));
  $('#h-copiar').addEventListener('click', () => { if (!H || !H.anterior) return; const ids = new Set(H.personas.map((p) => p.id)); T = aMapa(H.anterior.turnos.filter((t) => ids.has(t.empleado))); pintarH(); tocado(true); });
  $('#h-plantilla').addEventListener('click', async () => { try { await bajar('/api/admin/horarios/plantilla?' + new URLSearchParams({ tienda: $('#h-tienda').value, semana }), `Horario ${corta($('#h-tienda').value)} ${semana}.xlsx`); } catch (e) { $('#h-error').textContent = e.message; } });
  $('#h-subir').addEventListener('click', () => { if (descartar()) $('#h-archivo').click(); });
  $('#h-archivo').addEventListener('change', async () => {
    const f = $('#h-archivo').files[0]; $('#h-archivo').value = ''; if (!f) return;
    $('#h-error').textContent = '';
    try {
      const j = await post('/api/admin/horarios/leer', { tienda: $('#h-tienda').value, archivo: await leer(f) });
      semana = j.semana;
      await cargarH(() => {
        const antes = T, nuevo = aMapa(j.turnos), v = (t) => t ? (t.descanso ? 'D' : t.entrada + t.salida) : '';
        // Quien no viene en el archivo conserva lo que tenía.
        const fuera = new Set(H.personas.filter((p) => j.faltan.includes(p.nombre)).map((p) => p.id)); Object.keys(antes).forEach((k) => { if (fuera.has(k.split(':')[0])) nuevo[k] = antes[k]; });
        const n = [...new Set(Object.keys(antes).concat(Object.keys(nuevo)))].filter((k) => v(antes[k]) !== v(nuevo[k])).length;
        T = nuevo; pintarH(); if (n) tocado(true);
        $('#h-aviso').innerHTML = `<div class="temporal"><b>${esc(f.name)}</b>: semana del ${larga(semana)}, ${n} ${n === 1 ? 'cambio' : 'cambios'}. ${n ? 'Revísalos abajo y toca Guardar horario.' : 'Es igual a lo guardado.'}${j.errores.length ? `<br><b>${j.errores.length} sin leer:</b><ul style="margin:6px 0 0">${j.errores.slice(0, 15).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}${j.faltan.length ? `<br>No vienen en el archivo y quedan igual: ${esc(j.faltan.join(', '))}` : ''}</div>`;
      });
    } catch (e) { $('#h-error').textContent = e.message; }
  });
  $('#h-guardar').addEventListener('click', async () => {
    if (document.querySelector('.turno.mal')) { $('#h-error').textContent = 'Revisa los turnos en rojo: falta una hora o la salida es antes de la entrada'; return; }
    const turnos = Object.entries(T).filter(([, t]) => t.descanso || t.entrada).map(([k, t]) => { const [empleado, dia] = k.split(':'); return { empleado, dia: Number(dia), ...t }; });
    $('#h-guardar').disabled = true; $('#h-error').textContent = '';
    try { await post('/api/admin/horarios', { tienda: $('#h-tienda').value, semana, turnos, version: H.guardadoEn }); await cargarH(); $('#h-cambios').innerHTML = '<span class="ok">Horario guardado. Ya se ve en la tablet.</span>'; }
    catch (e) { $('#h-error').textContent = e.message; $('#h-guardar').disabled = false; }
  });

  // ── Tiendas: operación y reinicio ─────────────────────────────────────
  let M = null, trabajando = false;
  async function tiendas() {
    try { await llenarTiendas($('#m-tienda'), () => { if (trabajando) { $('#m-tienda').value = M.tienda; return; } cargarM(); }); } catch (e) { $('#m-error').textContent = e.message; return; }
    if (!trabajando) cargarM(); cargarDisp();
  }
  async function cargarM() {
    $('#m-error').textContent = ''; $('#m-estado').innerHTML = '<p class="nota">Cargando…</p>'; $('#m-reinicio').classList.add('oculto'); $('#m-confirma').innerHTML = '';
    const t = $('#m-tienda').value;
    try { const j = await api('/api/admin/tienda?tienda=' + encodeURIComponent(t)); if (t !== $('#m-tienda').value) return; M = j; pintarM(); } catch (e) { $('#m-error').textContent = e.message; $('#m-estado').innerHTML = ''; }
  }
  function pintarM() {
    $('#m-estado').innerHTML = `<p>${M.enOperacion ? '<span class="chip verde">En operación</span> El reinicio está bloqueado para no borrar datos reales.' : '<span class="chip ambar">En pruebas</span> Cuando empiece a vender de verdad, márcala en operación para que nadie la reinicie por accidente.'}${M.operacionDesde ? ` <span class="nota">${esc(M.operacionDesde)}</span>` : ''}</p>${M.reiniciada ? `<p class="nota">Último reinicio: ${esc(M.reiniciada.en.slice(0, 16))} · ${esc(M.reiniciada.por)}</p>` : ''}
      ${M.enOperacion ? '<form class="fila" id="m-quitar"><input type="password" id="m-op-clave" placeholder="Tu contraseña" autocomplete="current-password" style="width:220px" required><button class="suave">Quitar la marca</button></form>' : '<button type="button" class="primario" id="m-operar">Marcar en operación</button>'}`;
    const op = async (activa, clave) => { try { await post('/api/admin/tienda/operacion', { tienda: M.tienda, activa, clave }); cargarM(); } catch (e) { $('#m-error').textContent = e.message; } };
    if (M.enOperacion) $('#m-quitar').addEventListener('submit', (e) => { e.preventDefault(); op(false, $('#m-op-clave').value); }); else $('#m-operar').addEventListener('click', () => op(true));
    $('#m-reinicio').classList.toggle('oculto', M.enOperacion);
    if (M.enOperacion) return;
    $('#m-que').innerHTML = M.que.map((q) => `<label class="check${q.n ? '' : ' cero'}"><input type="checkbox" data-que="${q.id}"${q.n && !q.real ? ' checked' : ''}${q.n ? '' : ' disabled'}><span>${esc(q.nombre)}${q.real && q.n ? '<br><small>Parecen datos reales: solo se borran si los marcas</small>' : ''}</span><b>${q.id === 'inventario' && q.n ? `${q.n} · hay ${M.piezas} piezas` : q.n}</b></label>`).join('') +
      (M.rostros.length ? `<h3 style="margin-top:16px">Rostros registrados</h3><p class="nota">Marca solo los de prueba. A quien se lo borres se registra otra vez en la tablet.</p>${M.rostros.map((r) => `<label class="check"><input type="checkbox" data-rostro="${esc(r.id)}"><span>${esc(r.nombre)}</span><b style="font-weight:600;font-size:13px;color:var(--gris)">${esc(r.fecha)}${r.activo ? '' : ' · ya borrado de la tablet'}</b></label>`).join('')}` : '');
    $('#m-confirma').innerHTML = `<div class="fila" style="margin-top:14px"><button type="button" class="secundario" id="m-respaldo">1. Descargar respaldo</button><span class="nota" style="margin:0">Excel con todo lo de la tienda. No incluye fotos, firmas ni rostros: esos no se recuperan.</span></div>
      <form id="m-form" style="margin-top:14px"><div class="dos"><label>2. Escribe el nombre de la tienda: ${esc(M.tienda)}<input id="m-nombre" autocomplete="off" required></label><label>3. Tu contraseña<input id="m-clave" type="password" autocomplete="current-password" required></label></div>
      <p class="error" id="m-c-error"></p><button class="peligro" id="m-ir" disabled>Reiniciar ${esc(corta(M.tienda))}</button></form>`;
    $('#m-respaldo').addEventListener('click', async () => {
      const b = $('#m-respaldo'); b.disabled = true; b.textContent = 'Preparando…'; $('#m-c-error').textContent = '';
      try { await bajar('/api/admin/tienda/respaldo?tienda=' + encodeURIComponent(M.tienda), `Respaldo ${corta(M.tienda)} ${iso(new Date())}.xlsx`); b.textContent = '1. Respaldo descargado ✓'; $('#m-ir').disabled = false; }
      catch (e) { $('#m-c-error').textContent = e.message; b.textContent = '1. Descargar respaldo'; } b.disabled = false;
    });
    $('#m-form').addEventListener('submit', reiniciar);
  }
  async function reiniciar(ev) {
    ev.preventDefault();
    const que = [...document.querySelectorAll('[data-que]:checked')].map((x) => x.dataset.que), rostros = [...document.querySelectorAll('[data-rostro]:checked')].map((x) => x.dataset.rostro);
    $('#m-c-error').textContent = ''; $('#m-ir').disabled = true;
    let permiso; try { permiso = (await post('/api/admin/tienda/autorizar', { tienda: M.tienda, clave: $('#m-clave').value, confirmacion: $('#m-nombre').value, que, rostros })).permiso; } catch (e) { $('#m-c-error').textContent = e.message; $('#m-ir').disabled = false; return; }
    const total = M.que.filter((q) => que.includes(q.id)).reduce((s, q) => s + q.n, 0) + rostros.length, hecho = {}, errores = [], saltar = []; let van = 0, fin = null;
    trabajando = true; document.querySelectorAll('#m-que input').forEach((x) => { x.disabled = true; });
    $('#m-confirma').innerHTML = '<div class="avance"><i></i></div><p class="nota" id="m-paso">Empezando. No cierres esta página.</p>';
    try {
      while (!fin) {
        const r = await post('/api/admin/tienda/paso', { permiso, saltar });
        r.errores.forEach((e) => { errores.push(e.error); saltar.push(e.id); }); if (r.hechos) hecho[r.nombre] = (hecho[r.nombre] || 0) + r.hechos; van += r.hechos + r.errores.length;
        $('#m-confirma .avance i').style.width = Math.min(100, van / Math.max(1, total) * 100) + '%'; $('#m-paso').textContent = `${r.nombre}… ${van} de ${total}. No cierres esta página.`;
        if (r.fin) fin = r;
      }
      $('#m-confirma').innerHTML = `<div class="temporal" style="background:var(--verde-bg);border-color:#a8dcb6"><b>${esc(M.tienda)} quedó reiniciada.</b><br>${Object.entries(hecho).map(([n, c]) => `${esc(n)}: ${c}`).join('<br>') || 'No había nada por borrar.'}</div>${fin.piezas ? `<p class="error">Quedan ${fin.piezas} piezas de movimientos hechos directo en ERPNext. Se corrigen con un conteo.</p>` : ''}${errores.length ? `<p class="error">${errores.length} no se pudieron borrar:</p><ul class="nota">${errores.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}<button type="button" class="suave" id="m-otra">Ver cómo quedó</button>`;
      $('#m-otra').addEventListener('click', cargarM);
    } catch (e) { $('#m-confirma').innerHTML = `<p class="error">${esc(e.message)}. Van ${van} de ${total}. Lo borrado ya no vuelve; puedes continuar repitiendo el proceso.</p><button type="button" class="suave" id="m-otra">Volver a revisar</button>`; $('#m-otra').addEventListener('click', cargarM); }
    trabajando = false;
  }

  // ── Tablets ───────────────────────────────────────────────────────────
  const equipo = (ua) => /SM-X|Android(?!.*Mobile)/.test(ua) ? 'Tablet Android' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Celular Android' : /iPhone/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Computadora Windows' : /Macintosh/.test(ua) ? 'Mac o iPad' : 'Otro equipo';
  async function cargarDisp() {
    $('#d-disp-error').textContent = '';
    try {
      const { dispositivos: l } = await api('/api/admin/dispositivos'), visto = new Set();
      $('#t-disp').innerHTML = '<tr><th></th><th>Tienda</th><th>Equipo</th><th>Último uso</th><th>Autorizada</th></tr>' + (l.map((x) => { const u = !visto.has(x.tienda); visto.add(x.tienda); return `<tr><td><input type="checkbox" style="width:20px;height:20px" data-disp="${esc(x.id)}" aria-label="Marcar ${esc(x.id)}"></td><td><b>${esc(corta(x.tienda))}</b>${u ? '<br><span class="chip verde">La más reciente</span>' : ''}</td><td title="${esc(x.descripcion)}">${equipo(x.descripcion)}</td><td>${esc(x.uso || 'Nunca')}</td><td>${esc(x.alta)}<br><span class="nota">${esc(x.autorizo)}</span></td></tr>`; }).join('') || '<tr><td class="nota">No hay tablets autorizadas.</td></tr>');
      const m = () => document.querySelectorAll('[data-disp]:checked'), b = $('#b-baja-disp');
      const pinta = () => { b.disabled = !m().length; b.dataset.si = ''; b.textContent = m().length ? `Dar de baja ${m().length}` : 'Dar de baja las marcadas'; };
      document.querySelectorAll('[data-disp]').forEach((c) => c.addEventListener('change', pinta)); pinta();
      b.onclick = async () => {
        if (b.dataset.si !== '1') { b.dataset.si = '1'; b.textContent = `¿Seguro? Toca otra vez para dar de baja ${m().length}`; return; }
        b.disabled = true; try { await post('/api/admin/dispositivos/baja', { ids: [...m()].map((c) => c.dataset.disp) }); cargarDisp(); } catch (e) { $('#d-disp-error').textContent = e.message; pinta(); }
      };
    } catch (e) { $('#d-disp-error').textContent = e.message; }
  }

  window.AdminTiendas = { horarios, tiendas, hayCambios, descartar };
}
