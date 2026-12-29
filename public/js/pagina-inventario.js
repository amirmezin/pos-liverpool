// Página de reportes → Subir inventario: Excel por tienda. Solo con usuario de
// administrador o gerente; la clave compartida de reportes no abre esta pestaña.
(function () {
  const { $, $$, esc, acceso, ic, fd, corta, conClave } = window.Reportes;
  const num = (n) => (Math.round(n * 1000) / 1000).toLocaleString('es-MX');
  let listas = null, soloDif = true, puesto = false;
  const cab = () => ({ 'X-POS-Sesion': acceso().sesion || '' });
  async function pedir(ruta, cuerpo) {
    const r = await fetch('/api/admin/inventario/' + ruta, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...cab() }, body: JSON.stringify(cuerpo) } : { headers: cab() });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'No se pudo completar'); return j;
  }
  async function abrir() {
    if (puesto) return; puesto = true;
    try {
      const { tiendas, conteos = {} } = await pedir('tiendas');
      $('#n-tiendas').innerHTML = tiendas.map((t) => `<label class="check"><input type="checkbox" value="${esc(t)}"${tiendas.length === 1 ? ' checked' : ''}>${esc(corta(t))}<small${conteos[t] ? '' : ' class="falta"'}>${conteos[t] ? 'Último conteo: ' + fd(conteos[t]) : 'Sin conteo'}</small></label>`).join('') || '<span class="nota">No tienes tiendas asignadas.</span>';
      boton();
    } catch (e) { puesto = false; $('#e-inv').textContent = e.message; }
  }
  const elegidas = () => [...document.querySelectorAll('#n-tiendas input:checked')].map((x) => x.value);
  const texto = () => { const t = elegidas(); return t.length === 1 ? 'Descargar Excel de ' + corta(t[0]) : t.length ? `Descargar Excel de ${t.length} tiendas` : 'Descargar Excel'; };
  function boton() { $('#n-bajar').disabled = !elegidas().length; $('#n-bajar span').textContent = texto(); }
  // Un paso a la vez; se puede regresar tocando el paso.
  function paso(n) {
    [1, 2, 3].forEach((i) => $('#n-p' + i).classList.toggle('oculto', i !== n));
    $$('#n-pasos button').forEach((b, i) => { b.classList.toggle('hecho', i < n); b.classList.toggle('hoy', i === n - 1); b.disabled = i === 2 && !listas; if (i === n - 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  }
  $('#n-pasos').addEventListener('click', (e) => { const b = e.target.closest('[data-paso]'); if (b) paso(Number(b.dataset.paso)); });
  $('#n-lleno').addEventListener('click', () => paso(2)); $('#n-otro').addEventListener('click', () => paso(2)); paso(1);
  $('#n-tiendas').addEventListener('change', boton);
  $('#n-bajar').addEventListener('click', async () => {
    const b = $('#n-bajar'), t = elegidas(); b.disabled = true; b.querySelector('span').textContent = 'Preparando…'; $('#e-inv').textContent = '';
    try {
      const r = await fetch('/api/admin/inventario/plantilla?tiendas=' + encodeURIComponent(t.join('|')), { headers: cab() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo descargar');
      const a = document.createElement('a'), u = URL.createObjectURL(await r.blob()); a.href = u; a.download = `Inventario ${t.length === 1 ? t[0] : 'Liverpool'}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); paso(2);
    } catch (e) { $('#e-inv').textContent = e.message; }
    boton();
  });

  async function subir(f) {
    if (!f) return; $('#e-sinv').textContent = ''; $('#n-previa').innerHTML = '<p class="nota">Revisando el archivo…</p>'; listas = null; paso(3);
    try {
      const archivo = await new Promise((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(',')[1]); r.onerror = () => no(new Error('No se pudo leer el archivo')); r.readAsDataURL(f); });
      listas = (await pedir('revisar', { archivo })).tiendas; soloDif = true; pintar(); paso(3);
    } catch (e) { $('#n-previa').innerHTML = ''; $('#e-sinv').textContent = e.message; paso(2); }
  }
  function pintar() {
    $('#n-previa').innerHTML = listas.map((t, i) => {
      const dif = t.filas.filter((f) => f.dif), ver = soloDif ? dif : t.filas;
      return `<section class="tarjeta"><div class="barra"><h2>${esc(t.tienda)}</h2><span class="nota">${t.filas.length} contados · <b>${dif.length} con diferencia</b> · ${t.vacias} vacíos que no cambian</span></div>` +
        (t.errores.length ? `<div class="temporal"><b>Corrige esto en el Excel y vuelve a subirlo</b><ul style="margin:6px 0 0;padding-left:20px">${t.errores.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}${t.errores.length > 20 ? `<li>y ${t.errores.length - 20} más</li>` : ''}</ul></div>` : '') +
        (t.listo ? `<div class="temporal guardado" role="status">${ic('ok', 40)}<span><b>Inventario guardado.</b> ${esc(t.listo)}</span></div>` :
          t.filas.length ? `<div style="overflow-x:auto"><table><tr><th>Artículo</th><th>Tipo</th><th class="num">Hay en sistema</th><th class="num">Contado</th><th class="num">Diferencia</th></tr>${ver.map((f) => `<tr><td><b>${esc(f.nombre)}</b>${f.movio != null ? `<br><span class="nota">Al descargar el Excel había ${num(f.movio)}: se movió después</span>` : ''}</td><td>${esc(f.tipo)}</td><td class="num">${num(f.hay)}</td><td class="num"><b>${num(f.contado)}</b></td><td class="num" style="font-weight:700;color:${f.dif < 0 ? 'var(--rojo,#b42318)' : f.dif ? 'var(--verde,#17663a)' : 'inherit'}">${f.dif > 0 ? '+' : ''}${f.dif ? num(f.dif) : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="nota">Todo coincide con el sistema.</td></tr>'}</table></div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;align-items:center"><button type="button" class="secundario" data-todas>${soloDif ? 'Ver todo lo contado' : 'Ver solo diferencias'}</button><button type="button" class="primario" data-guardar="${i}" style="margin-left:auto"${t.errores.length || t.guardando ? ' disabled' : ''}>${t.guardando ? 'Guardando…' : 'Guardar inventario de ' + esc(t.tienda.replace(/^Liverpool /, ''))}</button></div><p class="error">${esc(t.falla || '')}</p>` : '') + '</section>';
    }).join('');
  }
  $('#n-previa').addEventListener('click', async (e) => {
    if (e.target.closest('[data-todas]')) { soloDif = !soloDif; return pintar(); }
    const b = e.target.closest('[data-guardar]'); if (!b) return; const t = listas[Number(b.dataset.guardar)];
    if (!t.confirma) { t.confirma = true; b.textContent = '¿Seguro? Toca otra vez para guardar'; setTimeout(() => { if (t.confirma && !t.guardando && !t.listo) { t.confirma = false; pintar(); } }, 6000); return; }
    t.guardando = true; t.falla = ''; pintar();
    try { const r = await pedir('guardar', { tienda: t.tienda, filas: t.filas.map(({ codigo, tipo, contado, hay }) => ({ codigo, tipo, contado, hay })) }); t.listo = `${r.contados} artículos contados, ${r.ajustes} ajustados. Quedó bloqueado; en la tablet pedirá contraseña para volver a contar.${r.aviso ? ' ' + r.aviso : ''}`; }
    catch (er) { t.falla = er.message; }
    t.guardando = false; t.confirma = false; pintar(); if (t.listo) puesto = false;
  });
  const z = $('#n-zona'), a = $('#n-archivo');
  z.addEventListener('click', () => a.click()); z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } });
  a.addEventListener('change', () => { const f = a.files[0]; a.value = ''; subir(f); });
  ['dragover', 'dragleave', 'drop'].forEach((ev) => z.addEventListener(ev, (e) => { e.preventDefault(); z.classList.toggle('encima', ev === 'dragover'); if (ev === 'drop') subir(e.dataTransfer.files[0]); }));
  // La clave compartida no sube inventario: se explica en lugar de esconderlo.
  document.addEventListener('vista', (e) => {
    if (e.detail !== 'inventario') return; const sin = conClave();
    $('#n-usuario').classList.toggle('oculto', !sin); if (sin) return ['#n-pasos', '#n-p1', '#n-p2', '#n-p3'].forEach((x) => $(x).classList.add('oculto'));
    if (!puesto && listas) paso(1); abrir();
  });
})();
