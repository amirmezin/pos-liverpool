// Página de reportes → Subir inventario: Excel por tienda. Solo con usuario de
// administrador o gerente; la clave compartida de reportes no abre esta pestaña.
(function () {
  const { $, esc, acceso } = window.Reportes;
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
      const { tiendas } = await pedir('tiendas');
      $('#n-tiendas').innerHTML = tiendas.map((t) => `<label class="check"><input type="checkbox" value="${esc(t)}"${tiendas.length === 1 ? ' checked' : ''}> ${esc(t.replace(/^Liverpool /, ''))}</label>`).join('') || '<span class="nota">No tienes tiendas asignadas.</span>';
      boton();
    } catch (e) { puesto = false; $('#e-inv').textContent = e.message; }
  }
  const elegidas = () => [...document.querySelectorAll('#n-tiendas input:checked')].map((x) => x.value);
  function boton() { $('#n-bajar').disabled = !elegidas().length; }
  $('#n-tiendas').addEventListener('change', boton);
  $('#n-bajar').addEventListener('click', async () => {
    const b = $('#n-bajar'), t = elegidas(); b.disabled = true; b.textContent = 'Preparando…'; $('#e-inv').textContent = '';
    try {
      const r = await fetch('/api/admin/inventario/plantilla?tiendas=' + encodeURIComponent(t.join('|')), { headers: cab() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo descargar');
      const a = document.createElement('a'), u = URL.createObjectURL(await r.blob()); a.href = u; a.download = `Inventario ${t.length === 1 ? t[0] : 'Liverpool'}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    } catch (e) { $('#e-inv').textContent = e.message; }
    b.textContent = '⬇ Descargar Excel'; boton();
  });

  async function subir(f) {
    if (!f) return; $('#e-sinv').textContent = ''; $('#n-previa').innerHTML = '<p class="nota">Revisando el archivo…</p>'; listas = null;
    try {
      const archivo = await new Promise((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(',')[1]); r.onerror = () => no(new Error('No se pudo leer el archivo')); r.readAsDataURL(f); });
      listas = (await pedir('revisar', { archivo })).tiendas; soloDif = true; pintar();
    } catch (e) { $('#n-previa').innerHTML = ''; $('#e-sinv').textContent = e.message; }
  }
  function pintar() {
    $('#n-previa').innerHTML = listas.map((t, i) => {
      const dif = t.filas.filter((f) => f.dif), ver = soloDif ? dif : t.filas;
      return `<section class="panel"><div class="barra"><h2 style="margin:0">${esc(t.tienda)}</h2><span class="nota">${t.filas.length} contados · <b>${dif.length} con diferencia</b> · ${t.vacias} vacíos que no cambian</span></div>` +
        (t.errores.length ? `<div class="temporal"><b>Corrige esto en el Excel y vuelve a subirlo</b><ul style="margin:6px 0 0;padding-left:20px">${t.errores.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}${t.errores.length > 20 ? `<li>y ${t.errores.length - 20} más</li>` : ''}</ul></div>` : '') +
        (t.listo ? `<div class="temporal" style="background:var(--verde-bg,#e8f6ee);border-color:#a8dcb6"><b>Inventario guardado.</b> ${esc(t.listo)}</div>` :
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
    t.guardando = false; t.confirma = false; pintar();
  });
  const z = $('#n-zona'), a = $('#n-archivo');
  z.addEventListener('click', () => a.click()); z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } });
  a.addEventListener('change', () => { const f = a.files[0]; a.value = ''; subir(f); });
  ['dragover', 'dragleave', 'drop'].forEach((ev) => z.addEventListener(ev, (e) => { e.preventDefault(); z.classList.toggle('encima', ev === 'dragover'); if (ev === 'drop') subir(e.dataTransfer.files[0]); }));
  document.querySelector('[data-pestana=inventario]').addEventListener('click', abrir);
  if (!document.querySelector('#v-inventario').classList.contains('oculto')) abrir();
})();
