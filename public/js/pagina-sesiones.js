// Página de reportes → Sesiones: lo que se dio y lo que se paga por minuto.
(function () {
  const { $, esc, dinero, pesos, cifra, acceso, ir, corta, fd, lado, cabLado, alTocar } = window.Reportes;
  const MAX = 300;
  let J = null;
  const CAB = '<th class="num">30 min</th><th class="num">50 min</th><th class="num">60 min</th><th class="num">Otro</th><th class="num">Minutos</th><th class="num">Pago</th><th class="num">Regalo</th><th class="num">Cortesía</th><th class="num">Sin pago</th>';
  const celdas = (x) => ['m30', 'm50', 'm60', 'otras', 'minutos'].map((k) => `<td class="num">${x[k] || '—'}</td>`).join('') + `<td class="num"><b>${dinero(x.pago)}</b></td>` + ['regalo', 'cortesia', 'sinPago'].map((k) => `<td class="num">${x[k] || '—'}</td>`).join('');
  const total = (n) => `<tr class="total"><td colspan="${n}"><b>Total</b></td>${celdas(J.resumen)}</tr>`;
  function pintar(j) {
    J = j; const s = j.resumen;
    $('#z-cifras').innerHTML = cifra('Pago total', dinero(s.pago)) + cifra('Sesiones', s.sesiones) + cifra('De 30 min', s.m30) + cifra('De 50 min', s.m50) + cifra('De 60 min', s.m60) + (s.otras ? cifra('De otro tiempo', s.otras) : '') + cifra('Regalo y cortesía', s.regalo + s.cortesia) + cifra('Sin pago, por revisar', s.sinPago, s.sinPago > 0);
    const nada = (n) => `<tr><td colspan="${n}" class="nota">Sin sesiones en este periodo.</td></tr>`;
    $('#t-zper').innerHTML = '<tr><th>Persona</th><th>Tienda</th>' + CAB + '</tr>' + (j.porPersona.length ? j.porPersona.map((p, i) => `<tr class="toca" tabindex="0" data-per="${i}"><td><b>${esc(p.persona)}</b></td><td>${esc(p.tiendas)}</td>${celdas(p)}</tr>`).join('') + total(2) : nada(11));
    $('#t-zsem').innerHTML = '<tr><th>Semana</th><th>Persona</th>' + CAB + '</tr>' + (j.porSemana.map((p) => `<tr><td style="white-space:nowrap">${fd(p.semana, false)} al ${fd(p.fin)}</td><td><b>${esc(p.persona)}</b></td>${celdas(p)}</tr>`).join('') || nada(11));
    alTocar('[data-per]', (f) => persona(j.porPersona[Number(f.dataset.per)])); lista();
  }
  const cumple = (x, t) => !t || (t === 'gratis' ? ['Regalo', 'Cortesía'].includes(x.tipo) : t === 'sinpago' ? !x.pago && !['Regalo', 'Cortesía'].includes(x.tipo) : t === 'auto' ? !!x.historial : x.pago > 0 && x.minutos === Number(t));
  function lista() {
    if (!J) return;
    const q = $('#z-q').value.trim().toLowerCase(), t = $('#z-tipo').value;
    const l = J.sesiones.filter((x) => cumple(x, t) && (!q || [x.persona, x.cliente, x.dcto, x.servicio].join(' ').toLowerCase().includes(q)));
    $('#t-zses').innerHTML = '<tr><th>Fecha</th><th>Tienda</th><th>Quién la dio</th><th>Docto</th><th>Sesión</th><th>Servicio</th><th>Lugar</th><th class="num">Min</th><th class="num">Pago</th><th>Cliente</th><th>Firma</th></tr>' +
      (l.slice(0, MAX).map((x) => `<tr><td style="white-space:nowrap">${fd(x.fecha)}<br><span class="nota">${esc(x.hora)}</span></td><td>${esc(corta(x.tienda))}</td><td><b>${esc(x.persona)}</b></td><td>${esc(x.dcto || '—')}</td><td>${esc(x.numero || '—')}</td><td>${esc(x.servicio)}</td><td>${esc(x.lugar || '—')}</td><td class="num">${x.minutos || '—'}</td><td class="num">${x.tipo === 'Pagada' ? dinero(x.pago) : `<span class="chip${x.tipo === 'Sin completar' ? '' : ' gris'}">${esc(x.tipo)}</span>`}</td><td>${esc(x.cliente)}${x.historial ? `<br><span class="nota" style="white-space:pre-line">${esc(x.historial)}</span>` : ''}</td><td>${x.enPapel ? '<span class="chip gris">En papel</span>' : x.firmada ? `<button type="button" class="secundario" data-firma="${esc(x.id)}">Ver</button>` : '<span class="chip">Sin firma</span>'}</td></tr>`).join('') || '<tr><td colspan="11" class="nota">Ninguna con ese filtro.</td></tr>');
    $('#z-n').textContent = l.length > MAX ? `Se muestran ${MAX} de ${l.length}. El Excel las trae todas.` : l.length + (l.length === 1 ? ' sesión' : ' sesiones');
  }
  $('#z-q').addEventListener('input', lista); $('#z-tipo').addEventListener('change', lista);
  const cab = () => { const a = acceso(); return a.llave ? { 'X-Reportes-Llave': a.llave } : { 'X-POS-Sesion': a.sesion }; };
  // Al tocar a una persona: sus últimas sesiones con la firma de cada una.
  function persona(p) {
    const suyas = J.sesiones.filter((x) => x.empleado === p.empleado), l = suyas.slice(0, 6);
    const n = lado(cabLado(esc(p.persona), `${esc(p.tiendas)} · ${suyas.length} ${suyas.length === 1 ? 'sesión' : 'sesiones'} · <b>${dinero(p.pago)}</b>`) +
      `<div>${l.map((x) => `<div class="ses"><span><b>${esc(x.cliente || 'Sin cliente')}</b><small>${fd(x.fecha, false)}${x.numero ? ' · sesión ' + esc(x.numero) : ''}${x.minutos ? ` · ${x.minutos} min` : ''}</small></span>${x.enPapel ? '<span class="chip gris">En papel</span>' : x.firmada ? `<button type="button" class="firma" data-firma="${esc(x.id)}" aria-label="Ver la firma de ${esc(x.cliente)}"><span class="nota">Firma</span></button>` : '<span class="chip">Sin firma</span>'}<b>${x.tipo === 'Pagada' ? pesos(x.pago) : `<span class="chip gris">${esc(x.tipo)}</span>`}</b></div>`).join('')}</div>
      <button type="button" class="secundario" id="z-todas">Ver todas en la lista</button>`);
    n.querySelector('#z-todas').addEventListener('click', () => { $('#z-q').value = p.persona; $('#z-tipo').value = ''; lista(); ir('dadas'); });
    n.querySelectorAll('[data-firma]').forEach(async (b) => {
      try { const r = await fetch('/api/reportes/sesiones/firma?id=' + encodeURIComponent(b.dataset.firma), { headers: cab() }); if (!r.ok || !b.isConnected) return; const u = URL.createObjectURL(await r.blob()), i = new Image(); i.alt = ''; i.onload = () => URL.revokeObjectURL(u); i.src = u; b.replaceChildren(i); } catch (e) { /* queda el texto */ }
    });
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-firma]'); if (!b || !J) return; const x = J.sesiones.find((y) => y.id === b.dataset.firma), h = cab();
    const f = document.createElement('div'); f.className = 'fondo'; f.innerHTML = `<div class="caja" role="dialog" aria-modal="true"><h2>Firma de ${esc(x.cliente)}</h2><p class="nota">${fd(x.fecha)} ${esc(x.hora)} · ${esc(x.persona)}${x.dcto ? ' · Docto ' + esc(x.dcto) : ''}${x.numero ? ' · sesión ' + esc(x.numero) : ''}</p><div data-img class="nota">Cargando…</div><div style="margin-top:14px"><button type="button" class="secundario" data-cerrar>Cerrar</button></div></div>`; document.body.appendChild(f);
    let u = '', u2 = ''; const tecla = (ev) => { if (ev.key === 'Escape') cerrar(); }, cerrar = () => { f.remove(); if (u) URL.revokeObjectURL(u); if (u2) URL.revokeObjectURL(u2); document.removeEventListener('keydown', tecla); };
    document.addEventListener('keydown', tecla); f.addEventListener('click', (ev) => { if (ev.target === f || ev.target.closest('[data-cerrar]')) cerrar(); });
    try { const r = await fetch('/api/reportes/sesiones/firma?id=' + encodeURIComponent(x.id), { headers: h }); if (!r.ok) throw new Error(); u = URL.createObjectURL(await r.blob()); f.querySelector('[data-img]').innerHTML = `<img src="${u}" alt="Firma del cliente" style="width:100%;max-height:50vh;object-fit:contain;background:#fcf8fa;border-radius:12px">`; }
    catch (er) { f.querySelector('[data-img]').textContent = 'No se encontró la firma.'; }
    // La foto del voucher de seguimiento, si se tomó.
    try { const r = await fetch('/api/reportes/sesiones/firma?que=tarjeta&id=' + encodeURIComponent(x.id), { headers: h }); if (!r.ok || !f.isConnected) return; u2 = URL.createObjectURL(await r.blob()); f.querySelector('[data-img]').insertAdjacentHTML('afterend', `<p class="nota" style="margin:12px 0 6px">Foto del voucher de seguimiento</p><img src="${u2}" alt="Foto del voucher de seguimiento" style="width:100%;max-height:60vh;object-fit:contain;border-radius:12px">`); } catch (er) { /* sin foto */ }
  });
  window.Sesiones = { pintar, filtrar: (t) => { $('#z-q').value = ''; $('#z-tipo').value = t; if (J) lista(); } };
})();
