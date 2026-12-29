// Dashboard → Inventario → Existencias: lo que hay hoy en cada tienda.
(function () {
  const { $, esc, corta, fd } = window.Reportes;
  const ZONAS = ['En tienda', 'Merma', 'Tester nuevo', 'Tester en uso'], num = (n) => (Math.round(n * 1000) / 1000).toLocaleString('es-MX');
  let J = null;
  function pintar(j) { J = j; lista(); }
  const celda = (n, fuerte) => `<td class="num">${n ? `<${fuerte ? 'b' : 'span'}${n < 0 ? ' class="menos"' : ''}>${num(n)}</${fuerte ? 'b' : 'span'}>` : '—'}</td>`;
  function lista() {
    if (!J) return;
    const q = $('#x-q').value.trim().toLowerCase(), t = $('#x-tipo').value, hay = $('#x-hay').value, una = J.tiendas.length === 1, z = Number($('#x-zona').value);
    // Con una tienda se ven las cuatro zonas; con varias, una zona por tienda.
    $('#x-zona').classList.toggle('oculto', una);
    const columnas = una ? ZONAS.map((n, i) => ({ n, v: (a) => (a.hay[J.tiendas[0].tienda] || [])[i] || 0 })) : J.tiendas.map((x) => ({ n: corta(x.tienda), sub: x.conteo ? 'Conteo ' + fd(x.conteo, false) : 'Sin conteo', v: (a) => (a.hay[x.tienda] || [])[z] || 0 }));
    const l = J.articulos.map((a) => { const v = columnas.map((c) => c.v(a)); return { a, v, s: v.reduce((x, y) => x + y, 0), algo: v.some(Boolean) }; })
      .filter((x) => (!t || x.a.tipo === t) && (!hay || (hay === 'si') === x.algo) && (una || z !== 0 || x.a.tipo !== 'Tester' || x.algo) && (!q || [x.a.nombre, x.a.articulo, x.a.sku].join(' ').toLowerCase().includes(q)));
    $('#t-exi').innerHTML = `<tr><th>Artículo</th><th>Tipo</th>${columnas.map((c) => `<th class="num">${esc(c.n)}${c.sub ? `<br><span class="nota" style="font-size:12px">${c.sub}</span>` : ''}</th>`).join('')}${una ? '' : '<th class="num">Total</th>'}</tr>` +
      (l.map((x) => `<tr><td><b>${esc(x.a.nombre)}</b>${x.a.sku ? `<br><span class="nota">${esc(x.a.sku)}</span>` : ''}</td><td>${esc(x.a.tipo)}</td>${x.v.map((n, i) => celda(n, una && !i)).join('')}${una ? '' : celda(x.s, true)}</tr>`).join('') || `<tr><td colspan="${columnas.length + 3}" class="nota">Ningún artículo con ese filtro.</td></tr>`);
    $('#x-n').textContent = `${l.length} ${l.length === 1 ? 'artículo' : 'artículos'}` + (una ? '. ' + (J.tiendas[0].conteo ? `Último conteo: ${fd(J.tiendas[0].conteo)}${J.tiendas[0].confirmo ? ', ' + J.tiendas[0].confirmo : ''}` : 'Todavía sin conteo inicial') : '');
  }
  ['#x-tipo', '#x-zona', '#x-hay'].forEach((s) => $(s).addEventListener('change', lista)); $('#x-q').addEventListener('input', lista);
  window.Existencias = { pintar };
})();
