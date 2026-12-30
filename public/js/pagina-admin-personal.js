// Página admin: altas y bajas del personal en el POS.
{
  const { $, esc, api, post, corta, token, usuarioDe, fh } = window.Admin;
  let P = null, modo = '', quien = null, tiendas = [], espera = null, ultimoAviso = '';
  const COLOR = { Activo: 'verde', Baja: 'gris', 'Baja en RH': 'ambar' }, TIPO = { Alta: 'verde', Reingreso: 'verde', Baja: 'gris', 'Cambio de tienda': '', Función: '' };
  async function abrir() {
    $('#a-error').textContent = '';
    try {
      if (!tiendas.length) { tiendas = ((await (await fetch('/api/tiendas')).json()).tiendas || []).map((x) => x.nombre || x).sort(); const o = tiendas.map((t) => `<option value="${esc(t)}">${esc(corta(t))}</option>`).join(''); $('#a-tienda').innerHTML = '<option value="">Todas las tiendas</option>' + o; $('#q-tienda').innerHTML = '<option value="">Elige…</option>' + o; }
      if (!P) $('#t-per').innerHTML = '<tr><td class="nota">Cargando…</td></tr>';
      P = await api('/api/admin/personal'); $('#q-motivo').innerHTML = '<option value="">Elige…</option>' + P.motivos.map((m) => `<option>${esc(m)}</option>`).join('');
      pintar();
    } catch (e) { $('#a-error').textContent = e.message; if (!P) $('#t-per').innerHTML = ''; }
  }
  function pintar() {
    $('#a-avisos').innerHTML = (ultimoAviso ? `<div class="temporal" style="margin-bottom:10px;background:var(--verde-bg)">${esc(ultimoAviso)}</div>` : '') + (P.avisos.length ? `<div class="temporal"><b>Por revisar</b>${P.avisos.map((a) => `<div class="fila" style="justify-content:space-between;margin-top:8px"><span>${esc(a.texto)}</span><button type="button" class="suave" data-acc="${a.accion}" data-id="${esc(a.id)}">${{ baja: 'Dar de baja', alta: 'Asignar tienda', usuario: 'Asignar tienda', ligar: 'Ligar empleado' }[a.accion]}</button></div>`).join('')}</div>` : '');
    const q = $('#a-q').value.trim().toLowerCase(), t = $('#a-tienda').value, e = $('#a-estado').value;
    const l = P.personas.filter((p) => (!e || (e === 'Activo' ? p.estado === 'Activo' : p.estado !== 'Activo')) && (!t || p.tiendas.includes(t) || p.tiendas[0] === '*') && (!q || p.nombre.toLowerCase().includes(q)));
    $('#a-n').textContent = l.length + (l.length === 1 ? ' persona' : ' personas');
    $('#t-per').innerHTML = '<tr><th>Persona</th><th>Tienda</th><th>Estado</th><th>Acceso</th><th>Última entrada o salida</th><th></th></tr>' + (l.map((p) => `<tr><td><b>${esc(p.nombre)}</b><br>${p.puesto === 'Vendedor' && p.estado === 'Activo' ? `<select class="funcion" data-fun="${esc(p.id)}" aria-label="Función de ${esc(p.nombre)}"><option>Vendedor</option><option${p.facialista ? ' selected' : ''}>Facialista</option></select>` : `<span class="nota">${esc(p.puesto)}${p.facialista ? ', facialista' : ''}</span>`}</td>
      <td>${p.tiendas.map((x) => `<span class="chip${x === '*' ? ' gris' : ''}">${x === '*' ? 'Todas' : esc(corta(x))}</span>`).join('') || '<span class="chip ambar">Sin tienda</span>'}</td>
      <td><span class="chip ${COLOR[p.estado]}">${esc(p.estado)}</span>${p.motivo ? `<br><span class="nota">${esc(p.motivo)}</span>` : ''}</td>
      <td>${p.usuario ? `<span class="chip ${p.usuario.activo ? 'verde' : 'gris'}">${p.usuario.activo ? 'Usuario' : 'Usuario cerrado'}</span>` : ''}${p.rostro ? '<span class="chip verde">Rostro</span>' : p.estado === 'Activo' && p.puesto === 'Vendedor' ? '<span class="chip ambar">Sin rostro</span>' : ''}</td>
      <td>${p.ultimo ? fh(p.ultimo) : '—'}</td><td style="white-space:nowrap;text-align:right">${p.estado === 'Activo' ? `<button type="button" class="suave" data-acc="${p.puesto === 'Vendedor' ? 'mover' : 'usuario'}" data-id="${esc(p.id)}">${p.puesto === 'Administrador' ? 'Ver usuario' : 'Cambiar tienda'}</button> <button type="button" class="suave" data-acc="baja" data-id="${esc(p.id)}">Dar de baja</button>` : p.estado === 'Baja' ? `<button type="button" class="suave" data-acc="alta" data-id="${esc(p.id)}">Reactivar</button>` : '<span class="nota">Lo reactiva RH</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="nota">Nadie con estos filtros.</td></tr>');
    $('#t-mov').innerHTML = P.historial.length ? '<tr><th>Fecha</th><th>Persona</th><th>Movimiento</th><th>Tienda</th><th>Motivo</th><th>Registró</th></tr>' + P.historial.slice(0, 100).map((h) => `<tr><td style="white-space:nowrap">${fh(h.fecha)}</td><td><b>${esc(h.nombre)}</b></td><td><span class="chip ${TIPO[h.tipo]}">${esc(h.tipo)}</span></td><td>${h.antes ? esc(corta(h.antes)) + ' → ' : ''}${esc(corta(h.tienda) || '—')}</td><td>${esc(h.motivo || '—')}</td><td>${esc(h.por)}</td></tr>`).join('') : '<tr><td class="nota">Todavía no hay movimientos.</td></tr>';
  }
  ['#a-q', '#a-tienda', '#a-estado'].forEach((s) => $(s).addEventListener('input', () => P && pintar()));
  $('#p-personal').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-acc]'); if (!b) return;
    const p = P.personas.find((x) => x.id === b.dataset.id);
    if (b.dataset.acc === 'usuario' || b.dataset.acc === 'ligar') usuarioDe({ id: p.id, nombre: p.nombre }); else dialogo(b.dataset.acc, p);
  });
  // Facialista o vendedor: en las ventas de la tablet salen primero los facialistas.
  $('#t-per').addEventListener('change', async (ev) => {
    const s = ev.target.closest('[data-fun]'); if (!s) return; const p = P.personas.find((x) => x.id === s.dataset.fun); s.disabled = true; $('#a-error').textContent = '';
    try { await post('/api/admin/personal/funcion', { empleado: p.id, funcion: s.value }); ultimoAviso = `${p.nombre} quedó como ${s.value.toLowerCase()}. En la tablet se ve en un minuto.`; await abrir(); ultimoAviso = ''; }
    catch (e) { $('#a-error').textContent = e.message; s.value = p.facialista ? 'Facialista' : 'Vendedor'; s.disabled = false; }
  });
  function dialogo(m, p) {
    modo = m; quien = p; const baja = m === 'baja';
    $('#q-titulo').textContent = baja ? `Dar de baja a ${p.nombre}` : m === 'mover' ? `Cambiar de tienda a ${p.nombre}` : p ? (p.estado === 'Baja' ? `Reactivar a ${p.nombre}` : `Asignar tienda a ${p.nombre}`) : 'Dar de alta';
    $('#q-sub').textContent = baja ? `Deja de aparecer en las tablets y no podrá registrar entradas ni ventas nuevas.${p.usuario && p.usuario.activo ? ' También se cierran su usuario y su PIN.' : ''} Sus ventas y su historial se conservan.` : m === 'mover' ? 'Desde ahora aparece en la tienda nueva y ya no en la anterior.' : p && p.sinLigar ? 'Podrá volver a entrar con su usuario, en las tiendas que ya tenía.' : p ? 'Volverá a aparecer en la tablet de la tienda que elijas.' : 'Busca a alguien que ya esté dado de alta en ERPNext y elige su tienda. Si no aparece, RH debe registrarlo primero.';
    $('#q-busca').classList.toggle('oculto', !!p); $('#q-tienda-l').classList.toggle('oculto', baja || !!(p && p.sinLigar)); $('#q-motivo-l').classList.toggle('oculto', !baja); $('#q-rostro-l').classList.toggle('oculto', !baja || !p.rostro);
    $('#q-emp').value = ''; $('#q-res').classList.add('oculto'); $('#q-com').value = ''; $('#q-motivo').value = ''; $('#q-rostro').checked = true; $('#q-op').textContent = '(opcional)'; $('#q-error').textContent = '';
    $('#q-tienda').value = p && m !== 'mover' && p.tiendas[0] && p.tiendas[0] !== '*' ? p.tiendas[0] : '';
    $('#q-ok').textContent = baja ? 'Dar de baja' : m === 'mover' ? 'Cambiar de tienda' : p ? 'Guardar' : 'Dar de alta'; $('#q-ok').className = baja ? 'peligro' : 'primario'; $('#q-ok').disabled = false;
    $('#dlg-per').showModal();
  }
  $('#a-alta').addEventListener('click', () => dialogo('alta', null)); $('#q-no').addEventListener('click', () => $('#dlg-per').close());
  $('#q-motivo').addEventListener('change', () => { $('#q-op').textContent = $('#q-motivo').value === 'Otro' ? '(obligatorio)' : '(opcional)'; });
  $('#q-emp').addEventListener('input', () => {
    clearTimeout(espera); quien = null; const q = $('#q-emp').value.trim(); if (q.length < 3) { $('#q-res').classList.add('oculto'); return; }
    espera = setTimeout(async () => {
      try {
        const { empleados: l } = await api('/api/admin/empleados?q=' + encodeURIComponent(q));
        $('#q-res').innerHTML = l.map((e, i) => `<button type="button" data-i="${i}">${esc(e.nombre)} <small>· ${esc(e.puesto || 'sin puesto')}${e.tienda ? ' · ' + esc(corta(e.tienda)) : ''}</small></button>`).join('') || '<p class="nota" style="padding:10px 12px;margin:0">No está en ERPNext. RH debe registrarlo primero.</p>'; $('#q-res').classList.remove('oculto');
        $('#q-res').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const e = l[Number(b.dataset.i)]; quien = { id: e.id, nombre: e.nombre }; $('#q-emp').value = e.nombre; if (tiendas.includes(e.tienda)) $('#q-tienda').value = e.tienda; $('#q-res').classList.add('oculto'); }));
      } catch (e) { $('#q-error').textContent = e.message; }
    }, 300);
  });
  $('#f-per').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#q-error').textContent = '';
    if (!quien) { $('#q-error').textContent = 'Elige a la persona de la lista'; return; }
    $('#q-ok').disabled = true;
    try {
      if (modo === 'baja') { const r = await post('/api/admin/personal/baja', { empleado: quien.id, motivo: $('#q-motivo').value, comentario: $('#q-com').value, borrarRostro: $('#q-rostro').checked }); ultimoAviso = `${quien.nombre} quedó de baja.${r.usuarioCerrado ? ' Su usuario y su PIN ya no funcionan.' : ''}${r.aviso ? ' ' + r.aviso : ''}`; }
      else { const r = await post('/api/admin/personal/alta', { empleado: quien.id, tienda: $('#q-tienda').value, comentario: $('#q-com').value }); ultimoAviso = `${quien.nombre}: ${r.tipo.toLowerCase()}${$('#q-tienda').value && !quien.sinLigar ? ` en ${corta($('#q-tienda').value)}. Aparece en la tablet en menos de un minuto.` : '.'}${r.aviso ? ' ' + r.aviso : ''}`; }
      $('#dlg-per').close(); await abrir(); ultimoAviso = '';
    } catch (e) { $('#q-error').textContent = e.message; $('#q-ok').disabled = false; }
  });
  $('#a-excel').addEventListener('click', async () => {
    try { const r = await fetch('/api/admin/personal/excel', { headers: { 'X-POS-Sesion': token() } }); if (!r.ok) throw new Error((await r.json()).error); const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'Personal POS Liverpool.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (e) { $('#a-error').textContent = e.message; }
  });
  window.AdminPersonal = { abrir };
}
