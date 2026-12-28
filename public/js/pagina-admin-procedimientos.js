// Página admin: procedimientos (nombre, precio, tiempo, foto y tiendas).
{
  const { $, esc, api, post, corta, token } = window.Admin;
  let P = null, tiendas = [], actual = null, foto = '', quitar = false;
  const pesos = (n) => (n ? '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : 'Sin precio');
  const plano = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // Las fotos piden la sesión, así que se bajan y se muestran como blob.
  const fotos = new Map();
  function blob(ruta) {
    if (!fotos.has(ruta)) fotos.set(ruta, fetch('/api/admin/procedimientos/foto?ruta=' + encodeURIComponent(ruta), { headers: { 'X-POS-Sesion': token() } }).then((r) => { if (!r.ok) throw new Error('foto'); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch(() => { fotos.delete(ruta); return ''; }));
    return fotos.get(ruta);
  }
  const vista = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { vista.unobserve(e.target); poner(e.target, e.target.dataset.ruta); } }), { rootMargin: '300px' });
  async function poner(el, ruta) { const u = await blob(ruta); if (el.dataset.ruta !== ruta) return; el.innerHTML = u ? `<img src="${u}" alt="">` : 'Sin foto'; }

  async function abrir() {
    $('#x-error').textContent = '';
    try {
      if (!tiendas.length) { tiendas = ((await (await fetch('/api/tiendas')).json()).tiendas || []).map((x) => x.nombre || x).sort(); $('#x-tienda').innerHTML = '<option value="">Todas las tiendas</option>' + tiendas.map((t) => `<option value="${esc(t)}">${esc(corta(t))}</option>`).join(''); }
      if (!P) $('#x-lista').innerHTML = '<p class="nota">Cargando…</p>';
      P = (await api('/api/admin/procedimientos')).procedimientos; pintar();
    } catch (e) { $('#x-error').textContent = e.message; if (!P) $('#x-lista').innerHTML = ''; }
  }
  function pintar() {
    const q = plano($('#x-q').value.trim()), t = $('#x-tienda').value, ver = $('#x-ver').value;
    const l = P.filter((p) => (ver === 'ocultos' ? !p.activo : p.activo) && (ver !== 'sinfoto' || !p.imagen) && (!t || p.todas || p.tiendas.includes(t)) && (!q || plano(p.nombre).includes(q)));
    $('#x-n').textContent = l.length + (l.length === 1 ? ' procedimiento' : ' procedimientos');
    $('#x-lista').innerHTML = l.map((p) => `<button type="button" class="proc" data-cod="${esc(p.codigo)}"><span class="cuadro"${p.imagen ? ` data-ruta="${esc(p.imagen)}"` : ''}>${p.imagen ? '' : 'Sin foto'}</span><span class="txt"><b>${esc(p.nombre)}</b><span class="pre">${pesos(p.precio)}</span><small>${p.minutos ? p.minutos + ' min' : 'Sin tiempo'} · ${p.todas ? 'Todas las tiendas' : p.tiendas.length === 1 ? 'Solo ' + esc(corta(p.tiendas[0])) : p.tiendas.length + ' tiendas'}</small></span></button>`).join('') || '<p class="nota">No hay procedimientos con ese filtro.</p>';
    document.querySelectorAll('#x-lista [data-ruta]').forEach((e) => vista.observe(e));
  }
  ['#x-q', '#x-tienda', '#x-ver'].forEach((s) => $(s).addEventListener('input', () => P && pintar()));
  $('#x-lista').addEventListener('click', (ev) => { const b = ev.target.closest('[data-cod]'); if (b) dialogo(P.find((p) => p.codigo === b.dataset.cod)); });
  $('#x-nuevo').addEventListener('click', () => dialogo(null));

  function dialogo(p) {
    actual = p; foto = ''; quitar = false;
    $('#y-titulo').textContent = p ? 'Editar procedimiento' : 'Agregar procedimiento'; $('#y-ok').textContent = p ? 'Guardar cambios' : 'Agregar'; $('#y-ok').disabled = false; $('#y-error').textContent = ''; $('#y-archivo').value = '';
    $('#y-nombre').value = p ? p.nombre : ''; $('#y-precio').value = p && p.precio ? p.precio : ''; $('#y-min').value = p && p.minutos ? p.minutos : ''; $('#y-cod').value = p ? p.codigoLiverpool : ''; $('#y-activo').checked = p ? p.activo : true;
    $('#y-donde').value = !p || p.todas ? 'todas' : 'algunas';
    $('#y-tiendas').innerHTML = tiendas.map((t) => `<label class="check"><input type="checkbox" value="${esc(t)}"${p && p.tiendas.includes(t) ? ' checked' : ''}> ${esc(corta(t))}</label>`).join('');
    donde(); verFoto(); $('#dlg-proc').showModal(); if (!p) $('#y-nombre').focus();
  }
  const donde = () => $('#y-tiendas').classList.toggle('oculto', $('#y-donde').value === 'todas');
  $('#y-donde').addEventListener('change', donde);
  function verFoto() {
    const c = $('#y-foto'), ruta = !quitar && actual ? actual.imagen : ''; delete c.dataset.ruta;
    c.innerHTML = foto ? `<img src="${foto}" alt="Foto elegida">` : 'Sin foto'; if (!foto && ruta) { c.dataset.ruta = ruta; poner(c, ruta); }
    $('#y-quitar').classList.toggle('oculto', !foto && !ruta); $('#y-elegir').textContent = foto || ruta ? 'Cambiar foto' : 'Elegir foto';
  }
  $('#y-elegir').addEventListener('click', () => $('#y-archivo').click());
  $('#y-quitar').addEventListener('click', () => { foto = ''; quitar = true; $('#y-archivo').value = ''; verFoto(); });
  $('#y-archivo').addEventListener('change', () => {
    const a = $('#y-archivo').files[0]; if (!a) return; $('#y-error').textContent = '';
    const i = new Image(), u = URL.createObjectURL(a);
    i.onload = () => { const k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); foto = c.toDataURL('image/jpeg', 0.85); verFoto(); };
    i.onerror = () => { URL.revokeObjectURL(u); $('#y-error').textContent = 'No se pudo abrir esa imagen. Usa una foto JPG o PNG.'; };
    i.src = u;
  });
  $('#y-no').addEventListener('click', () => $('#dlg-proc').close());
  $('#f-proc').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#y-error').textContent = ''; $('#y-ok').disabled = true;
    try {
      const todas = $('#y-donde').value === 'todas', nombre = $('#y-nombre').value.trim();
      const r = await post('/api/admin/procedimientos', { codigo: actual ? actual.codigo : undefined, nombre, precio: Number($('#y-precio').value), minutos: Number($('#y-min').value), todas, tiendas: todas ? [] : [...document.querySelectorAll('#y-tiendas input:checked')].map((x) => x.value), codigoLiverpool: $('#y-cod').value.trim(), activo: $('#y-activo').checked, foto: foto || undefined, quitarFoto: quitar });
      $('#dlg-proc').close(); $('#x-aviso').textContent = r.aviso || (actual ? `${nombre} quedó actualizado en ERPNext.` : `${nombre} quedó agregado en ERPNext.`); await abrir();
    } catch (e) { $('#y-error').textContent = e.message; } finally { $('#y-ok').disabled = false; }
  });
  window.AdminProcedimientos = { abrir };
}
