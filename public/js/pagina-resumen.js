// Dashboard → Resumen: ventas del periodo y lo que hay que atender.
(function () {
  const { $, $$, esc, dinero, pesos, corta, fd, ic, cargar, ir, sumar, rango, fallo, alSalir } = window.Reportes;
  const DIA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'], MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dias = (a, z) => { const r = []; for (let f = a; f <= z && r.length < 800; f = sumar(f, 1)) r.push(f); return r; };
  const porClave = (l, k) => l.reduce((m, x) => { const c = k(x); m[c] = (m[c] || 0) + (x.total ?? x.monto); return m; }, {});

  // Un día → por hora. Hasta dos meses → por día. Más → por mes.
  function serie(j, { desde, hasta, tipo }) {
    if (desde === hasta) {
      const m = porClave(j.tickets.filter((t) => !t.cancelada && t.hora), (t) => Number(t.hora.slice(0, 2))), h = Object.keys(m).map(Number), a = Math.min(11, ...h), z = Math.max(20, ...h);
      return Array.from({ length: z - a + 1 }, (_, i) => ({ n: `${a + i}:00`, v: m[a + i] || 0 }));
    }
    const m = porClave(j.porDia, (x) => x.fecha), l = dias(desde, tipo === 'semana' ? sumar(desde, 6) : hasta);
    if (l.length <= 62) return l.map((f) => ({ n: tipo === 'semana' ? DIA[new Date(f + 'T12:00:00Z').getUTCDay()] + ' ' + Number(f.slice(8)) : fd(f, false), v: m[f] || 0 }));
    const x = porClave(j.porDia, (d) => d.fecha.slice(0, 7)); return [...new Set(l.map((f) => f.slice(0, 7)))].map((k) => ({ n: MES[k.slice(5) - 1] + ' ' + k.slice(0, 4), v: x[k] || 0 }));
  }
  function barras(s) {
    const max = Math.max(1, ...s.map((x) => x.v)), mejor = s.findIndex((x) => x.v === Math.max(...s.map((y) => y.v))), hay = s.some((x) => x.v);
    $('#r-barras').style.setProperty('--n', s.length); $('#r-barras').innerHTML = s.map((x, i) => `<div data-b="${i}" title="${esc(x.n)}: ${dinero(x.v)}"><i style="height:${Math.max(0, x.v / max * 100)}%;animation-delay:${(i * 0.35 / s.length).toFixed(2)}s"></i></div>`).join('');
    $('#r-barras').setAttribute('aria-label', hay ? `Ventas. La más alta: ${s[mejor].n}, ${dinero(s[mejor].v)}` : 'Sin ventas en este periodo');
    $('#r-ini').textContent = s[0].n; $('#r-fin').textContent = s.length > 1 ? s[s.length - 1].n : '';
    const marca = (i) => { $$('#r-barras div').forEach((d, k) => d.classList.toggle('on', k === i && hay)); $('#r-dia').textContent = hay ? `${s[i].n}: ${dinero(s[i].v)}` : 'Sin ventas en este periodo'; };
    marca(mejor); const b = $('#r-barras'); b.onpointermove = b.onpointerdown = (e) => { const d = e.target.closest('[data-b]'); if (d) marca(Number(d.dataset.b)); }; b.onpointerleave = () => marca(mejor);
  }
  const lineas = (l, tienda) => { const max = Math.max(1, ...l.map((x) => x.v)); return l.map((x, i) => `<${tienda ? `button type="button" data-t="${esc(x.id)}" title="Ver solo ${esc(x.n)}"` : 'div'} class="linea${tienda ? '' : ' larga'}"><span title="${esc(x.n)}">${esc(x.n)}</span><span class="pista"><i${i ? '' : ' class="r"'} style="width:${Math.max(0, x.v / max * 100)}%;animation-delay:${i * 0.04}s"></i></span><span>${pesos(x.v)}</span></${tienda ? 'button' : 'div'}>`).join('') || '<p class="nota">Sin ventas en este periodo.</p>'; };

  function ventas(j) {
    const s = j.resumen, r = rango(), t = $('#tienda').value;
    $('#r-sub').textContent = 'Ventas, ' + ({ hoy: 'hoy', ayer: 'ayer', semana: 'esta semana', mes: MES[r.desde.slice(5, 7) - 1], 'mes-pasado': MES[r.desde.slice(5, 7) - 1] }[r.tipo] || (r.desde === r.hasta ? fd(r.desde) : `${fd(r.desde)} al ${fd(r.hasta)}`)) + (t ? ', ' + corta(t) : '');
    $('#r-total').textContent = pesos(s.total); $('#r-cifras').innerHTML = [['Servicios', pesos(s.servicio)], ['Productos', pesos(s.mercancia)], ['Tickets', s.tickets]].map(([n, v]) => `<div class="cifra"><span>${n}</span><b>${v}</b></div>`).join('');
    barras(serie(j, r));
    const una = !!t || window.Reportes.tiendas().length === 1; $('#r-tt').textContent = una ? 'Por vendedor' : 'Por tienda';
    const T = porClave(j.porDia, (x) => x.tienda);
    $('#r-tiendas').innerHTML = una ? lineas(window.Reportes.ordenVend(j).slice(0, 8).map((x) => ({ n: x.vendedor === '(sin vendedor identificado)' ? 'Sin identificar' : x.vendedor, v: x.monto }))) : lineas(Object.keys(T).map((k) => ({ id: k, n: corta(k), v: T[k] })).sort((a, b) => b.v - a.v), true);
  }
  $('#r-tiendas').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { $('#tienda').value = b.dataset.t; $('#tienda').dispatchEvent(new Event('change')); } });

  // Cada pendiente lleva a donde se resuelve. "…" mientras llega, "?" si falló.
  const P = [
    ['Tickets por revisar', 'Falta confirmar algún dato', () => ir('revisar')],
    ['Sesiones sin pago', 'Sin firma o sin completar', () => { ir('dadas'); window.Sesiones.filtrar('sinpago'); alSalir(() => window.Sesiones.filtrar('')); }],
    ['Salidas sin registrar', 'Entraron y no marcaron salida', () => { $('#a-estado').value = 'Sin salida'; $('#a-q').value = ''; ir('asistencia'); alSalir(() => { $('#a-estado').value = ''; $('#a-estado').dispatchEvent(new Event('change')); }); }],
    ['Tiendas sin conteo', 'No han subido su inventario', () => ir('inventario')],
  ];
  let n = ['…', '…', '…', '…'];
  function pendientes() { $('#r-pend').innerHTML = P.map(([t, s], i) => `<button type="button" data-p="${i}"${n[i] === 0 ? ' class="cero"' : ''}><b>${n[i]}</b><span>${t}<small>${n[i] === 0 ? 'Todo al día' : n[i] === '?' ? 'No se pudo leer' : s}</small></span>${ic('der', 18)}</button>`).join(''); }
  $('#r-pend').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) P[Number(b.dataset.p)][2](); });
  function sesiones(s) {
    $('#r-ses').innerHTML = `<div class="entre" style="align-items:center"><h2>Sesiones</h2><button type="button" id="r-pagos" style="color:var(--rosa-osc);padding:0">Ver pagos</button></div><div class="entre" style="justify-content:flex-start;align-items:baseline;gap:12px"><span class="grande" style="font-size:34px">${s.sesiones}</span><span class="nota">${pesos(s.pago)} por pagar</span></div><div class="tramo">${['m30', 'm50', 'm60'].map((k) => s[k] ? `<i style="flex:${s[k]}"></i>` : '<i></i>').join('')}</div><div class="pie"><span>30 min: <b>${s.m30}</b></span><span>50 min: <b>${s.m50}</b></span><span>60 min: <b>${s.m60}</b></span></div>`;
    $('#r-pagos').addEventListener('click', () => ir('sesiones'));
  }

  async function ver(vigente) {
    n = ['…', '…', '…', '…']; pendientes(); const falla = (i) => () => { if (vigente()) { n[i] = '?'; pendientes(); } };
    await Promise.all([
      cargar('ventas').then((j) => { if (!vigente()) return; ventas(j); n[0] = j.resumen.porRevisar; pendientes(); }, (e) => { if (vigente()) { falla(0)(); fallo(e); } }),
      cargar('sesiones').then((j) => { if (!vigente()) return; sesiones(j.resumen); n[1] = j.resumen.sinPago; pendientes(); }, () => { falla(1)(); if (vigente()) $('#r-ses').innerHTML = '<h2>Sesiones</h2><p class="nota">No se pudieron leer. Toca Actualizar.</p>'; }),
      cargar('asistencia').then((j) => { if (!vigente()) return; n[2] = j.resumen.sinSalida; pendientes(); }, falla(2)),
      cargar('existencias').then((j) => { if (!vigente()) return; n[3] = j.tiendas.filter((t) => !t.conteo).length; pendientes(); }, falla(3)),
    ]);
  }
  window.Resumen = { ver };
})();
