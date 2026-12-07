// POS Liverpool — pantallas y ventanas emergentes.
// Todo dato pasa por window.Datos (ver datos.js).
(function () {
  'use strict';
  const app = document.getElementById('app');
  const raizModal = document.getElementById('modal-raiz');

  // ── Utilidades ─────────────────────────────────────────────────────────
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dinero = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  let temporizadorAviso;
  function aviso(msg) {
    const a = document.getElementById('aviso');
    a.textContent = msg; a.classList.add('ver');
    clearTimeout(temporizadorAviso); temporizadorAviso = setTimeout(() => a.classList.remove('ver'), 2800);
  }
  function fechaLarga(d) {
    return d.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'short' });
  }
  function relojTexto() {
    const d = Datos.ahora();
    const f = fechaLarga(d);
    return f.charAt(0).toUpperCase() + f.slice(1) + ' · ' + Datos.horaTexto(d);
  }
  function avatar(v, extra) { return '<span class="avatar"' + (extra || '') + '>' + esc(v.iniciales) + '</span>'; }

  function encabezado(titulo, sub, opc) {
    opc = opc || {};
    const izq = opc.atras
      ? '<a class="btn-icono" href="' + (opc.atras === true ? '#/inicio' : opc.atras) + '" aria-label="Volver">' + ico('atras', 26, 2.2) + '</a>'
      : '<span class="logo" style="color:#fff">' + ico('bolsa', 28) + '</span>';
    const der = opc.derecha != null ? opc.derecha : '<span class="pildora"><span style="color:var(--acento-osc)">' + ico('reloj', 20) + '</span><span data-reloj>' + esc(relojTexto()) + '</span></span>';
    return '<header class="enc"><div class="enc-izq">' + izq + '<div><h1>' + esc(titulo) + '</h1><p>' + esc(sub) + '</p></div></div><div class="enc-der">' + der + '</div></header>';
  }
  function bandaPruebas() {
    if (Datos.modo !== 'prueba') return '';
    return Datos.fuentePersonal === 'erpnext'
      ? '<div class="banda-pruebas">Modo prueba: el personal ya viene de ERPNext; ventas, citas e inventario todavía son de ejemplo y se guardan solo en esta tablet.</div>'
      : '<div class="banda-pruebas">Modo prueba: los datos son de ejemplo y se guardan solo en esta tablet.</div>';
  }
  setInterval(() => $$('[data-reloj]').forEach(el => { el.textContent = relojTexto(); }), 30000);

  // ── Ventanas emergentes ────────────────────────────────────────────────
  let alCerrarModal = null;
  function abrirModal(html, clase) {
    cerrarModal();
    raizModal.innerHTML = '<div class="velo"><div class="ventana ' + (clase || '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    const v = $('.ventana', raizModal);
    $$('[data-cerrar]', v).forEach(b => b.addEventListener('click', cerrarModal));
    return v;
  }
  function cerrarModal() {
    if (alCerrarModal) { try { alCerrarModal(); } catch (e) {} alCerrarModal = null; }
    raizModal.innerHTML = '';
  }
  function encModal(icono, titulo, sub, colorIco) {
    return '<div class="v-enc"><div class="izq"><span class="v-ico"' + (colorIco ? ' style="' + colorIco + '"' : '') + '>' + ico(icono, 28) + '</span><div><h2>' + esc(titulo) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div></div><button class="cerrar" data-cerrar aria-label="Cerrar">' + ico('cerrar', 22, 2.2) + '</button></div>';
  }
  // Grupo de botones de selección única o múltiple.
  function opcionesHTML(items, opc) {
    return '<div class="opciones" style="grid-template-columns:repeat(' + (opc.cols || 2) + ',minmax(0,1fr))">' +
      items.map(it => '<button type="button" class="op ' + (opc.centro ? 'centro' : '') + '" data-valor="' + esc(it.valor) + '">' +
        (opc.caja ? '<span class="caja">' + ico('palomita', 16, 3) + '</span>' : '') +
        (it.avatar ? avatar(it.avatar) : '') + '<span>' + esc(it.texto) + '</span></button>').join('') + '</div>';
  }
  function activarOpciones(cont, multiple, alCambiar) {
    const sel = new Set();
    $$('.op', cont).forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.valor;
      if (multiple) { sel.has(v) ? sel.delete(v) : sel.add(v); }
      else { sel.clear(); sel.add(v); }
      $$('.op', cont).forEach(x => x.classList.toggle('sel', sel.has(x.dataset.valor)));
      alCambiar && alCambiar(multiple ? Array.from(sel) : v);
    }));
    return () => multiple ? Array.from(sel) : (Array.from(sel)[0] || null);
  }

  // Firma con el dedo sobre un canvas.
  function activarFirma(cont, alCambiar) {
    const canvas = $('canvas', cont);
    const ctx = canvas.getContext('2d');
    let dibujando = false, hayTrazo = false;
    function ajustar() {
      const r = canvas.getBoundingClientRect(); const k = window.devicePixelRatio || 1;
      canvas.width = r.width * k; canvas.height = r.height * k;
      ctx.setTransform(k, 0, 0, k, 0, 0); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2B1D26';
    }
    requestAnimationFrame(ajustar);
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', e => { dibujando = true; canvas.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); });
    canvas.addEventListener('pointermove', e => { if (!dibujando) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); if (!hayTrazo) { hayTrazo = true; $('.guia', cont).style.display = 'none'; alCambiar && alCambiar(true); } });
    const fin = () => { dibujando = false; };
    canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin);
    return {
      borrar() { ctx.clearRect(0, 0, canvas.width, canvas.height); hayTrazo = false; $('.guia', cont).style.display = ''; alCambiar && alCambiar(false); },
      tieneFirma: () => hayTrazo,
      imagen: () => hayTrazo ? canvas.toDataURL('image/png') : ''
    };
  }

  // Foto con la cámara trasera de la tablet (o elegir archivo en computadora).
  function campoFoto(id, texto) {
    return '<div class="camara" id="' + id + '"><div style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:20px;text-align:center">' + ico('camara', 40, 1.8) + '<span>' + esc(texto) + '</span></div><span class="marco"></span></div>' +
      '<label class="btn sec" style="flex:none;cursor:pointer">' + ico('camara', 22) + '<span>Tomar foto</span><input type="file" accept="image/*" capture="environment" hidden data-foto="' + id + '"></label>';
  }
  function activarFoto(cont, id, alCambiar) {
    let dataUrl = '';
    const input = $('[data-foto="' + id + '"]', cont);
    input.addEventListener('change', () => {
      const f = input.files && input.files[0]; if (!f) return;
      const lector = new FileReader();
      lector.onload = () => {
        dataUrl = lector.result;
        $('#' + id, cont).innerHTML = '<img alt="Foto tomada" src="' + dataUrl + '"><span class="marco"></span>';
        input.parentElement.querySelector('span').textContent = 'Repetir foto';
        alCambiar && alCambiar(dataUrl);
      };
      lector.readAsDataURL(f);
    });
    return () => dataUrl;
  }

  // PIN del gerente para acciones que lo requieren.
  function pedirPinGerente(motivo, alAutorizar) {
    let pin = '';
    const v = abrirModal(encModal('candado', 'Autorización del gerente', motivo) +
      '<div class="pin">' + '<span></span>'.repeat(4) + '</div>' +
      '<div class="teclado">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'].map(k => k ? '<button type="button" data-k="' + k + '">' + k + '</button>' : '<span></span>').join('') + '</div>' +
      '<p style="margin:0;text-align:center;color:var(--gris);font-weight:600;font-size:14px">' + (Datos.fuentePersonal !== 'erpnext' ? 'Modo prueba: el PIN es 1234' : 'PIN personal del gerente') + '</p>', 'chica');
    const pintar = () => $$('.pin span', v).forEach((s, i) => { s.textContent = pin[i] ? '•' : ''; });
    $$('[data-k]', v).forEach(b => b.addEventListener('click', async () => {
      const k = b.dataset.k;
      if (k === '←') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
      pintar();
      if (pin.length === 4) {
        let g = null;
        try { g = await Datos.pinGerenteValido(pin); } catch (e) { aviso(e.message); pin = ''; pintar(); return; }
        if (g) { const p = pin; cerrarModal(); alAutorizar(p, g); }
        else { aviso('PIN incorrecto'); pin = ''; pintar(); }
      }
    }));
  }

  // ── PANTALLA: Inicio ───────────────────────────────────────────────────
  function mosaico(o) {
    const tag = o.href ? 'a' : 'button';
    return '<' + tag + (o.href ? ' href="' + o.href + '"' : ' type="button"') + ' class="mosaico ' + (o.clase || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
      '<span class="ico">' + ico(o.icono, 38) + '</span><span><span class="tit">' + esc(o.titulo) + '</span><span class="sub" style="display:block">' + esc(o.sub) + '</span></span></' + tag + '>';
  }
  function pantallaInicio() {
    app.innerHTML = encabezado('¡Hola!', Datos.tienda().nombre, {
      derecha: '<span class="pildora"><span style="color:var(--acento-osc)">' + ico('reloj', 20) + '</span><span data-reloj>' + esc(relojTexto()) + '</span></span><button class="btn-icono redondo" id="b-salir" aria-label="Cerrar sesión">' + ico('salir', 22) + '</button>'
    }) + bandaPruebas() +
      '<main class="rejilla-inicio">' +
      mosaico({ href: '#/checkin', clase: 'primario alto', icono: 'checkin', titulo: 'Check in', sub: 'Registra tu llegada al turno' }) +
      mosaico({ href: '#/ventas', icono: 'bolsa', titulo: 'Ventas', sub: 'Registro de ventas y resumen del día' }) +
      mosaico({ id: 'b-cortesia', icono: 'regalo', titulo: 'Registrar cortesía', sub: 'Producto o servicio sin costo' }) +
      mosaico({ href: '#/floww', icono: 'calendario', titulo: 'Floww Liverpool', sub: 'Citas de faciales y registro sin cita' }) +
      mosaico({ href: '#/inventario', icono: 'caja', titulo: 'Inventario', sub: 'Existencias, conteos y movimientos' }) +
      mosaico({ href: '#/catalogo/servicios', icono: 'destellos', titulo: 'Catálogo de servicios', sub: 'Tratamientos y precios' }) +
      mosaico({ href: '#/catalogo/productos', icono: 'etiqueta', titulo: 'Catálogo de productos', sub: 'Productos, precios y promociones' }) +
      '</main>' + pie();
    $('#b-cortesia').addEventListener('click', modalCortesia);
    $('#b-salir').addEventListener('click', () => aviso('El inicio de sesión se conectará en la siguiente fase'));
  }
  function pie() {
    return '<footer class="pie"><span>Hogar y Spa · POS Liverpool · v' + esc(window.VERSION_APP || '') + (Datos.fuentePersonal === 'erpnext' ? ' · <a href="#/tienda">Cambiar tienda</a>' : '') + '</span><span><span class="punto ' + (navigator.onLine ? '' : 'off') + '"></span>' + (navigator.onLine ? 'En línea' : 'Sin conexión') + '</span></footer>';
  }

  // ── PANTALLA: Ventas ───────────────────────────────────────────────────
  async function pantallaVentas() {
    const [ventas, cortesias, vendedores] = await Promise.all([Datos.ventasDe(), Datos.cortesiasDe(), Datos.vendedores()]);
    const vivas = ventas.filter(v => !v.cancelada);
    const suma = (arr) => arr.reduce((a, v) => a + (Number(v.monto) || 0), 0);
    const merc = suma(vivas.filter(v => v.tipo === 'mercancia'));
    const serv = suma(vivas.filter(v => v.tipo === 'servicio'));
    const porVend = {};
    vivas.forEach(v => (v.vendedores || []).forEach(p => {
      const r = porVend[p.id] || (porVend[p.id] = { merc: 0, serv: 0 });
      r[v.tipo === 'servicio' ? 'serv' : 'merc'] += (Number(v.monto) || 0) * (p.pct / 100);
    }));
    const cols = 'grid-template-columns:minmax(0,1fr) 130px 130px 140px';
    const filas = vendedores.filter(v => porVend[v.id]).map(v => {
      const r = porVend[v.id];
      return '<div class="fila" style="' + cols + '"><span class="persona">' + avatar(v) + '<span>' + esc(v.nombre) + '</span></span><span class="der">' + dinero(r.merc) + '</span><span class="der">' + dinero(r.serv) + '</span><span class="der" style="font-weight:800">' + dinero(r.merc + r.serv) + '</span></div>';
    }).join('') || '<div class="vacio">Aún no hay ventas registradas hoy.</div>';

    app.innerHTML = encabezado('Ventas', Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece">' +
      '<div class="fila-sb"><div><h2>Resumen del día por vendedor</h2><p class="nota">Ventas registradas hoy en esta isla</p></div><div class="dato-grande"><span>Total del día</span><span>' + dinero(merc + serv) + '</span></div></div>' +
      '<div class="cifras"><div class="cifra"><span>Mercancía</span><span>' + dinero(merc) + '</span></div><div class="cifra"><span>Servicios</span><span>' + dinero(serv) + '</span></div><div class="cifra"><span>Canceladas</span><span>' + ventas.filter(v => v.cancelada).length + '</span></div><div class="cifra"><span>Cortesías</span><span>' + cortesias.length + '</span></div><button type="button" class="cifra ambar" id="b-verificar" style="border:none;text-align:left"><span>Por verificar</span><span>' + ventas.filter(v => v.porVerificar && !v.cancelada).length + '</span></button></div>' +
      '<div class="tabla"><div class="cab" style="' + cols + '"><span>Vendedor</span><span class="der">Mercancía</span><span class="der">Servicios</span><span class="der">Total</span></div>' + filas + '</div>' +
      '<p class="nota">Las ventas divididas se reparten en la fila de cada vendedor.</p></section>' +
      '<aside class="lado">' +
      '<button type="button" class="mosaico primario" id="b-registrar"><span class="ico">' + ico('camara', 36) + '</span><span><span class="tit" style="font-size:30px">Registrar venta</span><span class="sub" style="display:block">Toma foto del voucher · la IA detecta si es mercancía o servicio</span></span></button>' +
      accion('b-buscar', 'lupa', 'Buscar ticket', 'Historial de tickets registrados', 'background:var(--fondo);color:var(--acento-osc)') +
      accion('b-dividir', 'personas', 'Dividir venta', 'Repartir una venta entre vendedores', 'background:var(--azul-bg);color:var(--azul)') +
      accion('b-manual', 'sinwifi', 'Registro manual', 'Sin internet · luego pedirá foto del ticket', 'background:var(--ambar-bg);color:var(--ambar)') +
      accion('b-cancelar', 'ticketx', 'Cancelar venta', 'Requiere autorización del gerente', 'background:var(--rojo-bg);color:var(--rojo)', 'color:var(--rojo)') +
      '</aside></main>';
    $('#b-registrar').addEventListener('click', () => modalRegistrarVenta(false));
    $('#b-manual').addEventListener('click', () => modalRegistrarVenta(true));
    $('#b-buscar').addEventListener('click', () => modalBuscarTicket('ver'));
    $('#b-dividir').addEventListener('click', () => modalBuscarTicket('dividir'));
    $('#b-verificar').addEventListener('click', () => modalBuscarTicket('verificar'));
    $('#b-cancelar').addEventListener('click', () => pedirPinGerente('Para cancelar una venta', () => modalBuscarTicket('cancelar')));
  }
  function accion(id, icono, tit, sub, estiloIco, estiloTit) {
    return '<button type="button" class="accion" id="' + id + '"><span class="ico" style="' + estiloIco + '">' + ico(icono, 24) + '</span><span><span class="tit" style="' + (estiloTit || '') + '">' + esc(tit) + '</span><span class="sub">' + esc(sub) + '</span></span></button>';
  }

  async function opcionesVendedoresHoy() {
    const conCheckin = await Datos.vendedoresConCheckin();
    return conCheckin;
  }
  function sinCheckinHTML() {
    return '<div class="vacio" style="border:2px dashed var(--borde);border-radius:16px">Nadie ha hecho check in hoy.<br><a href="#/checkin" data-cerrar>Ir a Check in</a></div>';
  }

  async function modalRegistrarVenta(manual) {
    const vendedores = await opcionesVendedoresHoy();
    const v = abrirModal(encModal(manual ? 'sinwifi' : 'camara', manual ? 'Registro manual' : 'Registrar venta',
      manual ? 'Sin internet: al volver la conexión pedirá foto del ticket' : 'Toma foto del voucher y confirma los datos', manual ? 'background:var(--ambar-bg);color:var(--ambar)' : '') +
      '<div class="v-cols"><div class="col">' +
      (manual ? '<div class="grupo"><span class="etiqueta">Sin foto por ahora</span><p class="nota" style="margin:0;color:var(--gris);font-weight:600">La venta queda como <b>por verificar</b>. Cuando regrese el internet, se pedirá la foto del ticket para confirmarla.</p></div>'
        : '<div class="grupo"><span class="etiqueta">Voucher</span>' + campoFoto('foto-voucher', 'Toma la foto del voucher dentro del marco') + '</div>') +
      '<div class="grupo"><span class="etiqueta">Tipo de venta <small>' + (manual ? '' : 'La IA lo propondrá; confírmalo') + '</small></span>' + opcionesHTML([{ valor: 'mercancia', texto: 'Mercancía' }, { valor: 'servicio', texto: 'Servicio' }], { cols: 2, centro: true }) + '</div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><label class="etiqueta" for="f-monto">Monto</label><input id="f-monto" class="campo" inputmode="decimal" placeholder="0.00"></div>' +
      '<div class="grupo"><label class="etiqueta" for="f-dcto">No. de documento (Dcto)</label><input id="f-dcto" class="campo" inputmode="numeric" placeholder="Número del ticket"></div>' +
      '<div class="grupo"><span class="etiqueta">Vendedor <small>Con check in hoy</small></span>' + (vendedores.length ? '<div id="g-vend">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-guardar" disabled>Registrar venta</button></div>');
    const getFoto = manual ? () => '' : activarFoto(v, 'foto-voucher', validar);
    const getTipo = activarOpciones($('.opciones', v), false, validar);
    const getVend = vendedores.length ? activarOpciones($('#g-vend', v), false, validar) : () => null;
    $('#f-monto', v).addEventListener('input', validar);
    function validar() {
      const ok = getTipo() && getVend() && Number($('#f-monto', v).value) > 0 && (manual || getFoto());
      $('#b-guardar', v).disabled = !ok;
    }
    $('#b-guardar', v).addEventListener('click', async () => {
      await Datos.registrarVenta({ tipo: getTipo(), monto: Number($('#f-monto', v).value), dcto: $('#f-dcto', v).value.trim(), vendedores: [{ id: getVend(), pct: 100 }], manual, foto: getFoto() ? 'tomada' : '' });
      cerrarModal(); aviso(manual ? 'Venta manual registrada · queda por verificar' : 'Venta registrada'); router();
    });
  }

  async function modalBuscarTicket(modo) {
    const titulos = { ver: ['lupa', 'Buscar ticket', 'Historial de tickets registrados'], dividir: ['personas', 'Dividir venta', 'Elige la venta que quieres repartir'], cancelar: ['ticketx', 'Cancelar venta', 'Elige la venta que se cancela'], verificar: ['camara', 'Ventas por verificar', 'Sube la foto del ticket de cada venta manual'] };
    const t = titulos[modo];
    const v = abrirModal(encModal(t[0], t[1], t[2]) +
      '<div class="buscador"><input class="campo" id="f-buscar" placeholder="Busca por Dcto, monto o fecha (aaaa-mm-dd)"></div><div class="lista-scroll" id="l-res"></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cerrar</button></div>');
    async function pintar() {
      let lista = await Datos.buscarVentas($('#f-buscar', v).value);
      if (modo === 'verificar') lista = lista.filter(x => x.porVerificar && !x.cancelada);
      if (modo === 'dividir' || modo === 'cancelar') lista = lista.filter(x => !x.cancelada && x.fecha === Datos.fechaISO());
      $('#l-res', v).innerHTML = lista.map(x => {
        const nombres = (x.vendedores || []).map(p => (Datos.vendedor(p.id) || {}).nombre + (p.pct !== 100 ? ' ' + p.pct + '%' : '')).join(', ');
        const boton = modo === 'dividir' ? 'Dividir' : modo === 'cancelar' ? 'Cancelar' : modo === 'verificar' ? 'Subir foto' : '';
        return '<div class="op" style="justify-content:space-between;cursor:default"><span style="display:flex;flex-direction:column;gap:2px"><span>' + dinero(x.monto) + ' · ' + (x.tipo === 'servicio' ? 'Servicio' : 'Mercancía') + (x.dcto ? ' · Dcto ' + esc(x.dcto) : '') + '</span><span style="font-size:14px;font-weight:600;color:var(--gris)">' + esc(x.fecha + ' ' + x.hora + ' · ' + nombres) + (x.cancelada ? ' · CANCELADA' : '') + (x.porVerificar ? ' · por verificar' : '') + '</span></span>' +
          (boton ? '<button type="button" class="chip ' + (modo === 'cancelar' ? '' : 'sel') + '" data-id="' + x.id + '"' + (modo === 'cancelar' ? ' style="color:var(--rojo);border-color:var(--rojo)"' : '') + '>' + boton + '</button>' : '') + '</div>';
      }).join('') || '<div class="vacio">No hay ventas que coincidan.</div>';
      $$('[data-id]', v).forEach(b => b.addEventListener('click', () => {
        const venta = lista.find(x => x.id === b.dataset.id);
        if (modo === 'dividir') modalDividir(venta);
        if (modo === 'cancelar') confirmarCancelacion(venta);
        if (modo === 'verificar') modalVerificar(venta);
      }));
    }
    $('#f-buscar', v).addEventListener('input', pintar);
    pintar();
  }

  async function modalDividir(venta) {
    const vendedores = await opcionesVendedoresHoy();
    const v = abrirModal(encModal('personas', 'Dividir venta', dinero(venta.monto) + (venta.dcto ? ' · Dcto ' + venta.dcto : '')) +
      '<div class="grupo"><span class="etiqueta">¿Entre quiénes se reparte? <small>Con check in hoy</small></span>' + (vendedores.length ? '<div id="g-v">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2, caja: true }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '<div class="grupo" id="g-pct"></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Guardar reparto</button></div>', 'chica');
    if (!vendedores.length) return;
    const getSel = activarOpciones($('#g-v', v), true, pintarPct);
    venta.vendedores.forEach(p => { const b = $('[data-valor="' + p.id + '"]', v); if (b) b.click(); });
    function pintarPct() {
      const sel = getSel();
      const base = sel.length ? Math.floor(100 / sel.length) : 0;
      $('#g-pct', v).innerHTML = sel.length < 2 ? '<p class="nota" style="margin:0;color:var(--gris);font-weight:600">Elige al menos dos vendedores.</p>' :
        '<span class="etiqueta">Porcentaje de cada uno <small id="t-suma"></small></span>' + sel.map((id, i) => '<label class="op" style="justify-content:space-between;cursor:default"><span>' + esc(Datos.vendedor(id).nombre) + '</span><span style="display:flex;align-items:center;gap:8px"><input class="campo" style="width:110px;height:48px;text-align:right" inputmode="numeric" data-pct="' + id + '" value="' + (i === sel.length - 1 ? 100 - base * (sel.length - 1) : base) + '">%</span></label>').join('');
      $$('[data-pct]', v).forEach(i => i.addEventListener('input', revisar));
      revisar();
    }
    function revisar() {
      const ins = $$('[data-pct]', v); const suma = ins.reduce((a, i) => a + (Number(i.value) || 0), 0);
      if ($('#t-suma', v)) $('#t-suma', v).textContent = 'Suma: ' + suma + '%';
      $('#b-ok', v).disabled = !(ins.length >= 2 && suma === 100);
    }
    $('#b-ok', v).addEventListener('click', async () => {
      await Datos.dividirVenta(venta.id, $$('[data-pct]', v).map(i => ({ id: i.dataset.pct, pct: Number(i.value) })));
      cerrarModal(); aviso('Venta dividida'); router();
    });
  }

  function confirmarCancelacion(venta) {
    const v = abrirModal(encModal('ticketx', 'Cancelar venta', dinero(venta.monto) + (venta.dcto ? ' · Dcto ' + venta.dcto : ''), 'background:var(--rojo-bg);color:var(--rojo)') +
      '<div class="grupo"><label class="etiqueta" for="f-mot">Motivo</label><input id="f-mot" class="campo" placeholder="¿Por qué se cancela?"></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>No cancelar</button><button class="btn mal" id="b-ok" disabled>Cancelar venta</button></div>', 'chica');
    $('#f-mot', v).addEventListener('input', e => { $('#b-ok', v).disabled = !e.target.value.trim(); });
    $('#b-ok', v).addEventListener('click', async () => { await Datos.cancelarVenta(venta.id, $('#f-mot', v).value.trim()); cerrarModal(); aviso('Venta cancelada'); router(); });
  }

  function modalVerificar(venta) {
    const v = abrirModal(encModal('camara', 'Verificar venta manual', dinero(venta.monto) + ' · ' + venta.fecha + ' ' + venta.hora) +
      '<div class="grupo">' + campoFoto('foto-ver', 'Toma la foto del ticket de esta venta') + '</div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Después</button><button class="btn pri" id="b-ok" disabled>Verificar</button></div>', 'chica');
    const getFoto = activarFoto(v, 'foto-ver', () => { $('#b-ok', v).disabled = false; });
    $('#b-ok', v).addEventListener('click', async () => { await Datos.verificarVenta(venta.id, getFoto()); cerrarModal(); aviso('Venta verificada'); router(); });
  }

  // ── VENTANA: Registrar cortesía ────────────────────────────────────────
  async function modalCortesia() {
    const [tipos, insumos, vendedores] = await Promise.all([Datos.tiposCortesia(), Datos.insumos(), opcionesVendedoresHoy()]);
    const v = abrirModal(encModal('regalo', 'Registrar cortesía', '') +
      '<div class="v-cols"><div class="col">' +
      '<div class="grupo"><span class="etiqueta">Tipo de cortesía</span><div id="g-tipo">' + opcionesHTML(tipos.map(t => ({ valor: t, texto: t })), { cols: 3, centro: true }) + '</div></div>' +
      '<div class="grupo"><span class="etiqueta">A nombre de <small>Vendedores con check in hoy</small></span>' + (vendedores.length ? '<div id="g-vend">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><span class="etiqueta">Insumos usados <span class="contador" id="t-cont">0 seleccionados</span></span><div class="lista-scroll" id="g-ins">' + opcionesHTML(insumos.map(n => ({ valor: n, texto: n })), { cols: 1, caja: true }) + '</div></div>' +
      '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Registrar cortesía</button></div>');
    const getTipo = activarOpciones($('#g-tipo', v), false, validar);
    const getVend = vendedores.length ? activarOpciones($('#g-vend', v), false, validar) : () => null;
    const getIns = activarOpciones($('#g-ins', v), true, (sel) => { $('#t-cont', v).textContent = sel.length + (sel.length === 1 ? ' seleccionado' : ' seleccionados'); validar(); });
    function validar() { $('#b-ok', v).disabled = !(getTipo() && getVend()); }
    $('#b-ok', v).addEventListener('click', async () => {
      await Datos.registrarCortesia({ tipo: getTipo(), vendedorId: getVend(), insumos: getIns() });
      cerrarModal(); aviso('Cortesía registrada'); if (location.hash.startsWith('#/ventas')) router();
    });
  }

  // ── PANTALLA: Check in ─────────────────────────────────────────────────
  let semanaVista = null;
  async function pantallaCheckin() {
    const ref = semanaVista || Datos.fechaISO();
    const [h, checkins] = await Promise.all([Datos.horarioSemana(ref), Datos.checkinsDe()]);
    const hoy = Datos.fechaISO();
    const idxHoy = h.dias.findIndex(d => d.fecha === hoy);
    const esperados = idxHoy >= 0 ? h.filas.filter(f => f.turnos[idxHoy] && f.vendedor.rol !== 'gerente').length : 0;
    const registrados = checkins.length;
    const rango = h.dias[0].num + ' – ' + h.dias[6].num + ' ' + new Date(h.dias[6].fecha + 'T12:00:00').toLocaleDateString('es-MX', { month: 'short' });
    app.innerHTML = encabezado('Check in', Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece" style="overflow-y:auto">' +
      '<div class="fila-sb" style="align-items:center"><div><h2>Horario de la semana</h2><p class="nota">' + esc(rango) + (h.filas.some(f => f.turnos.some(t => t && t.sinHorario)) ? ' · los horarios se conectarán con Asistencia' : '') + '</p></div><div style="display:flex;gap:8px"><button class="btn-icono redondo" style="background:var(--fondo);color:var(--acento-osc)" id="b-ant" aria-label="Semana anterior">' + ico('atras', 22, 2.2) + '</button><button class="btn-icono redondo" style="background:var(--fondo);color:var(--acento-osc)" id="b-sig" aria-label="Semana siguiente">' + ico('adelante', 22, 2.2) + '</button></div></div>' +
      '<div class="horario"><span style="font-size:13px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--gris);align-self:end;padding:0 4px 8px">Vendedor</span>' +
      h.dias.map(d => '<span class="dia-cab ' + (d.fecha === hoy ? 'hoy' : '') + '"><b>' + d.nombre + '</b><span>' + d.num + '</span></span>').join('') +
      h.filas.filter(f => f.vendedor.rol !== 'gerente').map(f => '<span class="persona" style="padding:6px 4px">' + avatar(f.vendedor) + '<span class="nom-horario" title="' + esc(f.vendedor.nombre) + '">' + esc(f.vendedor.corto || f.vendedor.nombre) + '</span></span>' +
        f.turnos.map((t, i) => {
          if (!t) return '<span class="celda descanso">Descanso</span>';
          if (t.sinHorario) { const esHoy0 = h.dias[i].fecha === hoy; const chk0 = esHoy0 && checkins.find(c => c.vendedorId === f.vendedor.id); return '<span class="celda ' + (esHoy0 ? 'hoy' : '') + '" style="color:var(--gris);min-height:52px" title="Sin horario cargado">—' + (chk0 ? '<span class="check">✓ ' + chk0.hora + '</span>' : '') + '</span>'; }
          const esHoy = h.dias[i].fecha === hoy;
          const chk = esHoy && checkins.find(c => c.vendedorId === f.vendedor.id);
          return '<span class="celda ' + (esHoy ? 'hoy' : '') + '">' + t.entrada + '<small>' + t.salida + '</small>' + (chk ? '<span class="check">✓ ' + chk.hora + '</span>' : '') + '</span>';
        }).join('')).join('') +
      '</div>' + (function () {
        const ger = h.filas.filter(f => f.vendedor.rol === 'gerente');
        if (!ger.length) return '';
        return '<div class="gerentes-linea"><b>Gerentes rotativos:</b>' + ger.map(f => { const chk = checkins.find(c => c.vendedorId === f.vendedor.id); return '<span>' + esc(f.vendedor.corto || f.vendedor.nombre) + (chk ? ' <em>✓ ' + chk.hora + '</em>' : '') + '</span>'; }).join('') + '</div>';
      })() + '</section>' +
      '<aside class="lado"><button type="button" class="mosaico primario" id="b-check"><span class="ico" style="width:88px;height:88px">' + ico('rostro', 46, 1.8) + '</span><span><span class="tit" style="font-size:34px">Check in</span><span class="sub" style="display:block">Abre la cámara y te reconoce por tu rostro</span></span></button>' +
      '<div class="panel" style="padding:20px 22px;border-radius:24px;gap:12px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Hoy en la isla</span><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:32px;font-weight:800;color:var(--acento-osc);line-height:1">' + registrados + '</span><span style="font-size:16px;font-weight:700;color:var(--gris)">de ' + esperados + ' registrados</span></div><div class="barra"><div style="width:' + (esperados ? Math.min(100, registrados / esperados * 100) : 0) + '%"></div></div></div>' +
      '</aside></main>';
    const mover = (dias) => { const d = new Date(h.dias[0].fecha + 'T12:00:00'); d.setDate(d.getDate() + dias); semanaVista = Datos.fechaISO(d); pantallaCheckin(); };
    $('#b-ant').addEventListener('click', () => mover(-7));
    $('#b-sig').addEventListener('click', () => mover(7));
    $('#b-check').addEventListener('click', () => modalCheckin(h, idxHoy));
  }

  // ── VENTANA: Check in con reconocimiento facial ────────────────────────
  // Reconocido → registra solo. Primera vez → registra rostro (con firma de
  // consentimiento) y autoriza un gerente. No reconoce → autoriza un gerente.
  const AVISO_VERSION = 'borrador-2026-12';
  const AVISO_TEXTO = 'Autorizo a Hogar y Spa a tomar y guardar una plantilla de mi rostro únicamente para registrar mi asistencia en el POS Liverpool. La plantilla se guarda cifrada en los sistemas de la empresa, no se comparte con terceros y se elimina cuando deje de trabajar aquí. Puedo pedir su eliminación en cualquier momento a Recursos Humanos.';

  async function modalCheckin(h, idxHoy) {
    const personal = idxHoy >= 0 ? h.filas.filter(f => f.turnos[idxHoy]).map(f => f.vendedor) : await Datos.vendedores();
    let flujo = null, cancelado = false, base = [];
    const v = abrirModal(encModal('rostro', 'Check in', 'Mira a la cámara') +
      '<div class="v-cols"><div class="col"><div class="camara grande" style="height:340px"><video id="vid" autoplay playsinline muted style="transform:scaleX(-1)"></video><span class="marco" style="inset:34px 110px;border-radius:50%"></span></div>' +
      '<div id="estado" style="text-align:center;font-size:20px;font-weight:800;min-height:28px">Preparando cámara…</div></div>' +
      '<div class="sep"></div><div class="col" id="lado"></div></div>');
    alCerrarModal = () => { cancelado = true; if (flujo) flujo.getTracks().forEach(t => t.stop()); };
    const estado = (t) => { const e = $('#estado', v); if (e) e.textContent = t; };
    const lado = (html) => { const e = $('#lado', v); if (e) e.innerHTML = html; return e; };
    const opcionesSalida = (titulo) => {
      const el = lado('<div class="grupo"><span class="etiqueta">' + esc(titulo) + '</span>' +
        '<button type="button" class="accion" id="b-primera" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--fondo);color:var(--acento)">' + ico('rostro', 24) + '</span><span><span class="tit">Es mi primera vez</span><span class="sub">Registrar mi rostro · autoriza el gerente</span></span></button>' +
        '<button type="button" class="accion" id="b-manual" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('candado', 24) + '</span><span><span class="tit">No me reconoce</span><span class="sub">Registrar con autorización del gerente</span></span></button>' +
        '<button type="button" class="btn sec" id="b-reintentar" style="flex:none">Intentar otra vez</button></div>');
      $('#b-primera', el).addEventListener('click', pasoRegistro);
      $('#b-manual', el).addEventListener('click', () => pasoManual());
      $('#b-reintentar', el).addEventListener('click', reconocer);
    };

    // Elegir nombre de una lista.
    function elegirNombre(titulo, lista, preseleccion, alElegir) {
      const el = lado('<div class="grupo"><span class="etiqueta">' + esc(titulo) + '</span><div id="g-q" class="lista-scroll" style="max-height:330px">' + (lista.length ? opcionesHTML(lista.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 1 }) : '<div class="vacio">No hay nadie pendiente.</div>') + '</div>' +
        '<div class="v-pie"><button type="button" class="btn sec" id="b-volver">Volver</button><button type="button" class="btn pri" id="bm-sig" disabled>Continuar</button></div></div>');
      const get = activarOpciones($('#g-q', el), false, () => { $('#bm-sig', el).disabled = false; });
      if (preseleccion) { const b = $('[data-valor="' + preseleccion + '"]', el); if (b) b.click(); }
      $('#b-volver', el).addEventListener('click', reconocer);
      $('#bm-sig', el).addEventListener('click', () => alElegir(get()));
    }

    async function terminar(promesa, mensajeOk) {
      try { const r = await promesa; aviso(r.repetido ? 'Ya tenías check in hoy a las ' + r.hora : mensajeOk(r)); }
      catch (e) { aviso(e.message); }
      router();
    }

    function pasoManual(preseleccion) {
      cancelado = true;
      elegirNombre('¿Quién eres?', personal, preseleccion, (empleado) => {
        const foto = flujo ? Rostro.foto($('#vid', v)) : '';
        const nombre = Datos.vendedor(empleado).nombre;
        pedirPinGerente('Autorizar check in de ' + nombre, (pin) => terminar(
          Datos.registrarCheckin({ empleado, metodo: 'manual', pin, foto }),
          (r) => 'Llegada de ' + nombre + ' registrada a las ' + r.hora + ' (autorizada)'));
      });
    }

    async function pasoRegistro() {
      cancelado = true;
      const yaTienen = new Set(base.map(b => b.empleado));
      elegirNombre('¿Quién eres? (sin rostro registrado)', personal.filter(p => !yaTienen.has(p.id)), null, (empleado) => {
        const nombre = Datos.vendedor(empleado).nombre;
        const el = lado('<div class="grupo" style="flex-grow:1"><span class="etiqueta">Aviso de privacidad</span><p style="margin:0;font-size:15px;font-weight:600;color:var(--tinta-2);line-height:1.45">' + esc(AVISO_TEXTO) + '</p>' +
          '<span class="etiqueta">Firma de ' + esc(nombre) + ' <button type="button" class="chip" id="b-borrar">Borrar</button></span><div class="firma" style="min-height:150px"><canvas></canvas><span class="guia">Firma aquí con el dedo</span><span class="linea"></span></div>' +
          '<div class="v-pie"><button type="button" class="btn sec" id="b-volver">Volver</button><button type="button" class="btn pri" id="bm-sig" disabled>Acepto y firmo</button></div></div>');
        const firma = activarFirma($('.firma', el), (hay) => { $('#bm-sig', el).disabled = !hay; });
        $('#b-borrar', el).addEventListener('click', () => firma.borrar());
        $('#b-volver', el).addEventListener('click', reconocer);
        $('#bm-sig', el).addEventListener('click', async () => {
          const imagenFirma = firma.imagen();
          lado('<div class="grupo"><span class="etiqueta">Registrando el rostro de ' + esc(nombre) + '</span><p style="margin:0;font-size:15px;font-weight:600;color:var(--gris)">Sigue las indicaciones debajo de la cámara. Se toman 5 muestras.</p><div class="barra" style="height:14px"><div id="prog" style="width:0%"></div></div></div>');
          cancelado = false;
          const muestras = await Rostro.capturarMuestras($('#vid', v), 5, (t, n) => { estado(t); const p = $('#prog', v); if (p) p.style.width = (n / 5 * 100) + '%'; }, () => cancelado);
          if (!muestras) { if (!cancelado) { estado('No se pudieron tomar buenas muestras'); opcionesSalida('Revisa la luz e inténtalo de nuevo'); } return; }
          const foto = Rostro.foto($('#vid', v));
          pedirPinGerente('Autorizar el registro del rostro de ' + nombre, (pin) => terminar((async () => {
            await Datos.guardarRostro({ empleado, plantilla: muestras, modelo: Rostro.modelo, firma: imagenFirma, avisoVersion: AVISO_VERSION, pin });
            return Datos.registrarCheckin({ empleado, metodo: 'manual', pin, foto });
          })(), (r) => 'Rostro de ' + nombre + ' registrado · llegada ' + r.hora));
        });
      });
    }

    async function reconocer() {
      cancelado = false;
      lado('<div class="grupo"><span class="etiqueta">Párate frente a la tablet</span><p style="margin:0;font-size:15px;font-weight:600;color:var(--gris)">Mira de frente a la cámara, con buena luz y sin cubrebocas ni lentes oscuros. Te reconoce en un par de segundos.</p>' +
        '<button type="button" class="accion" id="b-primera" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--fondo);color:var(--acento)">' + ico('rostro', 24) + '</span><span><span class="tit">Es mi primera vez</span><span class="sub">Registrar mi rostro · autoriza el gerente</span></span></button>' +
        '<button type="button" class="accion" id="b-manual" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('candado', 24) + '</span><span><span class="tit">No me reconoce</span><span class="sub">Registrar con autorización del gerente</span></span></button></div>');
      $('#b-primera', v).addEventListener('click', pasoRegistro);
      $('#b-manual', v).addEventListener('click', () => pasoManual());
      const r = await Rostro.identificar($('#vid', v), base, estado, () => cancelado);
      if (cancelado || r.estado === 'cancelado') return;
      if (r.estado === 'reconocido') {
        cancelado = true;
        const nombre = Datos.vendedor(r.empleado).nombre;
        estado('¡Hola, ' + nombre.split(' ')[0] + '!');
        const foto = Rostro.foto($('#vid', v));
        lado('<div class="grupo" style="align-items:center;text-align:center;padding-top:40px"><span class="v-ico" style="width:80px;height:80px;background:var(--verde-bg);color:var(--verde)">' + ico('palomita', 40, 3) + '</span><span style="font-size:26px;font-weight:800">' + esc(nombre) + '</span><span style="color:var(--gris);font-weight:700">Registrando tu llegada…</span></div>');
        cerrarModalDespues(terminar(Datos.registrarCheckin({ empleado: r.empleado, metodo: 'facial', similitud: r.similitud, foto }), (x) => '¡Listo, ' + nombre.split(' ')[0] + '! Llegada registrada a las ' + x.hora));
        return;
      }
      const textos = { sin_registros: 'Aún no hay rostros registrados en esta tienda', dudoso: 'No estoy seguro de quién eres', desconocido: 'No te reconozco', sin_cara: 'No logro verte bien', sin_vida: 'No pude confirmar que eres tú (prueba de vida)' };
      estado(textos[r.estado] || 'No te reconozco');
      if (r.estado === 'dudoso') { pasoManual(r.empleado); return; }
      opcionesSalida(r.estado === 'sin_registros' ? 'Registra tu rostro la primera vez' : '¿Qué hacemos?');
    }
    function cerrarModalDespues(promesa) { Promise.resolve(promesa).finally(() => cerrarModal()); }

    try {
      flujo = await Rostro.abrirCamara($('#vid', v));
      estado('Cargando reconocimiento facial…');
      const [, rostros] = await Promise.all([Rostro.cargar(), Datos.rostros()]);
      base = rostros.filter(x => personal.some(p => p.id === x.empleado));
      if (!cancelado) reconocer();
    } catch (e) {
      console.error(e);
      estado(flujo ? 'No se pudo cargar el reconocimiento facial' : 'No se pudo abrir la cámara: revisa los permisos');
      opcionesSalida('Puedes registrar tu llegada con autorización del gerente');
      const b = $('#b-primera', v); if (b && !flujo) b.remove();
    }
  }

  // ── PANTALLA: Floww Liverpool ──────────────────────────────────────────
  let diaFloww = null;
  async function pantallaFloww() {
    const hoy = Datos.fechaISO();
    const dia = diaFloww || hoy;
    const [h, citas, sinCita] = await Promise.all([Datos.horarioSemana(hoy), Datos.citasDe(dia), Datos.facialesSinCitaDe(dia)]);
    const hechas = citas.filter(c => c.realizado).length;
    const textoDia = fechaLarga(new Date(dia + 'T12:00:00'));
    app.innerHTML = encabezado('Floww Liverpool', 'Citas de faciales · ' + Datos.tienda().nombre, {
      atras: true,
      derecha: '<div class="dias">' + h.dias.map(d => '<button type="button" class="dia-btn ' + (d.fecha === dia ? 'sel' : '') + '" data-dia="' + d.fecha + '" aria-label="' + esc(d.nombre + ' ' + d.num) + '"><b>' + d.nombre + '</b><span>' + d.num + '</span></button>').join('') + '</div>'
    }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece">' +
      '<div class="fila-sb" style="align-items:baseline"><h2>Citas del ' + esc(textoDia) + '</h2><span class="nota">Toca una cita para registrarla como realizada</span></div>' +
      '<div class="citas">' + (citas.map(c => '<div class="cita"><span class="hora">' + esc(c.hora) + '</span><button type="button" class="cita-tarj ' + (c.realizado ? 'hecha' : '') + '" data-cita="' + c.id + '"><span class="marca"></span><span style="flex-grow:1;min-width:0"><span class="nom">' + esc(c.cliente) + '</span><span class="etqs"><span class="etq">Dcto ' + esc(c.dcto) + '</span><span class="etq">Facial ' + c.facialNum + ' de ' + c.facialTotal + '</span>' + (c.realizado ? '<span class="etq">' + esc((Datos.vendedor(c.realizado.facialistaId) || {}).nombre + ' · ' + c.realizado.lugar) + '</span>' : '') + '</span></span><span class="estado">' + (c.realizado ? ico('palomita', 18, 3) + 'Realizado' : 'Pendiente') + '</span></button></div>').join('') || '<div class="vacio">No hay citas para este día.</div>') + '</div>' +
      '</section><aside class="lado">' +
      '<button type="button" class="mosaico primario" id="b-sincita"><span class="ico" style="width:80px;height:80px">' + ico('facial', 40) + '</span><span><span class="tit" style="font-size:30px">Facial sin cita</span><span class="sub" style="display:block">Registra un facial de cliente que llegó sin cita</span></span></button>' +
      '<div class="panel" style="padding:20px 22px;border-radius:24px;gap:14px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Resumen del día</span><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="cifra" style="background:var(--verde-bg)"><span style="color:var(--verde-txt)">Realizadas</span><span style="color:var(--verde-txt)">' + hechas + '</span></div><div class="cifra"><span style="color:var(--acento-txt)">Pendientes</span><span style="color:var(--acento-txt)">' + (citas.length - hechas) + '</span></div></div><span style="font-size:14px;font-weight:600;color:var(--gris)">Sin cita: ' + sinCita.length + '</span></div>' +
      '</aside></main>';
    $$('[data-dia]').forEach(b => b.addEventListener('click', () => { diaFloww = b.dataset.dia; pantallaFloww(); }));
    $$('[data-cita]').forEach(b => b.addEventListener('click', () => {
      const c = Datos.cita(b.dataset.cita);
      if (c.realizado) aviso('Realizado a las ' + c.realizado.hora + ' por ' + (Datos.vendedor(c.realizado.facialistaId) || {}).nombre);
      else modalFacialRealizado(c);
    }));
    $('#b-sincita').addEventListener('click', modalFacialSinCita);
  }

  async function modalFacialRealizado(cita) {
    const [vendedores, lugares] = await Promise.all([opcionesVendedoresHoy(), Datos.lugares()]);
    const v = abrirModal(encModal('palomita', 'Registrar facial realizado', cita.hora + ' · ' + cita.cliente + ' · Dcto ' + cita.dcto + ' · Facial ' + cita.facialNum + ' de ' + cita.facialTotal, 'background:var(--verde-bg);color:var(--verde)') +
      '<div class="v-cols"><div class="col">' +
      '<div class="grupo"><span class="etiqueta">Facialista que lo realizó <small>Con check in hoy</small></span>' + (vendedores.length ? '<div id="g-f">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '<div class="grupo"><span class="etiqueta">Cabina o silla</span><div id="g-l">' + opcionesHTML(lugares.map(l => ({ valor: l, texto: l })), { cols: 4, centro: true }) + '</div></div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo" style="flex-grow:1"><span class="etiqueta">Firma del cliente <button type="button" class="chip" id="b-borrar">Borrar</button></span><div class="firma"><canvas></canvas><span class="guia">Firme aquí con el dedo</span><span class="linea"></span></div><span style="font-size:13px;font-weight:600;color:var(--gris)">Con su firma, el cliente confirma que recibió el facial ' + cita.facialNum + ' de ' + cita.facialTotal + ' de su paquete.</span></div>' +
      '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn ok" id="b-ok" disabled>' + ico('palomita', 22, 2.6) + 'Confirmar facial realizado</button></div>');
    const getF = vendedores.length ? activarOpciones($('#g-f', v), false, validar) : () => null;
    const getL = activarOpciones($('#g-l', v), false, validar);
    const firma = activarFirma($('.firma', v), validar);
    $('#b-borrar', v).addEventListener('click', () => firma.borrar());
    function validar() { $('#b-ok', v).disabled = !(getF() && getL() && firma.tieneFirma()); }
    $('#b-ok', v).addEventListener('click', async () => {
      await Datos.registrarFacialRealizado(cita.id, { facialistaId: getF(), lugar: getL(), firma: firma.imagen() });
      cerrarModal(); aviso('Facial registrado como realizado'); router();
    });
  }

  async function modalFacialSinCita() {
    const vendedores = await opcionesVendedoresHoy();
    const v = abrirModal(encModal('facial', 'Facial sin cita', 'Toma foto del ticket del paquete y confirma los datos') +
      '<div class="v-cols"><div class="col">' +
      '<div class="grupo"><span class="etiqueta">Ticket de venta del paquete</span>' + campoFoto('foto-tk', 'Toma la foto del ticket del paquete') + '</div>' +
      '<div class="grupo"><span class="etiqueta">Datos del ticket <small>La IA los llenará; por ahora captúralos</small></span>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><input class="campo" id="f-dcto" inputmode="numeric" placeholder="No. Dcto" aria-label="Número de documento"><input class="campo" id="f-paq" placeholder="Paquete" aria-label="Paquete"><input class="campo" id="f-num" inputmode="numeric" placeholder="Este facial (núm.)" aria-label="Número de facial"><input class="campo" id="f-tot" inputmode="numeric" placeholder="De cuántos" aria-label="Total de faciales del paquete"></div></div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><label class="etiqueta" for="f-cli">Nombre del cliente</label><input id="f-cli" class="campo" placeholder="Escribe el nombre completo"></div>' +
      '<div class="grupo"><span class="etiqueta">Vendedor <small>Con check in hoy</small></span>' + (vendedores.length ? '<div id="g-v">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Registrar facial sin cita</button></div>');
    const getFoto = activarFoto(v, 'foto-tk', async () => {
      const leido = await Datos.leerTicketPaquete(getFoto());
      if (leido.dcto) $('#f-dcto', v).value = leido.dcto;
      validar();
    });
    const getV = vendedores.length ? activarOpciones($('#g-v', v), false, validar) : () => null;
    $$('input.campo', v).forEach(i => i.addEventListener('input', validar));
    function validar() { $('#b-ok', v).disabled = !(getV() && $('#f-cli', v).value.trim() && $('#f-dcto', v).value.trim()); }
    $('#b-ok', v).addEventListener('click', async () => {
      await Datos.registrarFacialSinCita({ dcto: $('#f-dcto', v).value.trim(), paquete: $('#f-paq', v).value.trim(), facialNum: $('#f-num', v).value.trim(), facialTotal: $('#f-tot', v).value.trim(), cliente: $('#f-cli', v).value.trim(), vendedorId: getV(), foto: getFoto() ? 'tomada' : '' });
      cerrarModal(); aviso('Facial sin cita registrado'); router();
    });
  }

  // ── PANTALLA: Inventario ───────────────────────────────────────────────
  function pantallaInventario() {
    app.innerHTML = encabezado('Inventario', Datos.tienda().nombre, { atras: true, derecha: '<span class="pildora"><span style="color:var(--acento-osc)">' + ico('reloj', 20) + '</span>Último conteo: ' + esc(Datos.ultimoConteo()) + '</span>' }) + bandaPruebas() +
      '<main class="rejilla-3">' +
      mosaico({ href: '#/existencias/insumos', icono: 'matraz', titulo: 'Existencias insumos', sub: 'Lo que hay para cabina y servicios' }) +
      mosaico({ href: '#/existencias/mercancia', icono: 'caja', titulo: 'Existencias mercancía', sub: 'Producto para venta en la isla' }) +
      mosaico({ id: 'b-contar', clase: 'primario', icono: 'portapapeles', titulo: 'Contar inventario', sub: 'Insumos, mercancía, merma o total' }) +
      mosaico({ href: '#/existencias/merma', icono: 'alerta', titulo: 'Existencias merma', sub: 'Producto dañado o no vendible' }) +
      mosaico({ id: 'b-recibir', icono: 'camion', titulo: 'Recibir mercancía', sub: 'Registrar lo que llega del almacén' }) +
      mosaico({ id: 'b-baja', clase: 'peligro', icono: 'basura', titulo: 'Dar de baja', sub: 'Sacar producto del inventario' }) +
      '</main>';
    $('#b-contar').addEventListener('click', modalContar);
    $('#b-recibir').addEventListener('click', modalRecibir);
    $('#b-baja').addEventListener('click', modalBaja);
  }
  const NOMBRE_TIPO = { insumos: 'Insumos', mercancia: 'Mercancía', merma: 'Merma', total: 'Inventario total' };

  function modalContar() {
    const ops = [['insumos', 'matraz', 'Material de cabina y servicios'], ['mercancia', 'caja', 'Producto para venta'], ['merma', 'alerta', 'Producto dañado o no vendible'], ['total', 'cuadros', 'Todo lo anterior']];
    const v = abrirModal(encModal('portapapeles', 'Contar inventario', '¿Qué quieres contar?') +
      '<div class="opciones" id="g-c" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + ops.map(o => '<button type="button" class="op" style="min-height:96px;gap:16px" data-valor="' + o[0] + '"><span class="v-ico">' + ico(o[1], 28) + '</span><span style="display:flex;flex-direction:column"><span style="font-size:20px;font-weight:800">' + NOMBRE_TIPO[o[0]] + '</span><span style="font-size:14px;font-weight:600;color:var(--gris)">' + o[2] + '</span></span></button>').join('') + '</div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Empezar conteo</button></div>', 'chica');
    const get = activarOpciones($('#g-c', v), false, (t) => { $('#b-ok', v).disabled = false; $('#b-ok', v).textContent = 'Empezar conteo de ' + NOMBRE_TIPO[t].toLowerCase(); });
    $('#b-ok', v).addEventListener('click', () => { cerrarModal(); location.hash = '#/conteo/' + get(); });
  }

  async function pantallaConteo(tipo) {
    const tipos = tipo === 'total' ? ['insumos', 'mercancia', 'merma'] : [tipo];
    const listas = await Promise.all(tipos.map(t => Datos.existencias(t)));
    const cols = 'grid-template-columns:120px minmax(0,1fr) 130px 160px';
    app.innerHTML = encabezado('Conteo de ' + NOMBRE_TIPO[tipo].toLowerCase(), Datos.tienda().nombre, { atras: '#/inventario' }) + bandaPruebas() +
      '<main class="panel crece"><p class="nota">Escribe la cantidad que cuentas físicamente. Lo que dejes vacío no se cambia.</p>' +
      tipos.map((t, k) => '<div class="tabla"><div class="cab" style="' + cols + '"><span>' + NOMBRE_TIPO[t] + '</span><span>Artículo</span><span class="der">En sistema</span><span class="der">Contado</span></div>' +
        listas[k].map(e => '<div class="fila" style="' + cols + '"><span style="color:var(--gris);font-size:14px">' + esc(e.sku) + '</span><span>' + esc(e.nombre) + '</span><span class="der">' + e.cantidad + '</span><span class="der"><input class="campo" style="height:48px;text-align:right" inputmode="numeric" data-k="' + t + ':' + esc(e.sku) + '" aria-label="Contado de ' + esc(e.nombre) + '"></span></div>').join('') + '</div>').join('') +
      '<div class="v-pie"><a class="btn sec" href="#/inventario" style="text-decoration:none">Cancelar</a><button class="btn pri" id="b-ok">Guardar conteo</button></div></main>';
    $('#b-ok').addEventListener('click', async () => {
      const conteos = {}; $$('[data-k]').forEach(i => { if (i.value.trim() !== '') conteos[i.dataset.k] = Number(i.value); });
      await Datos.registrarConteo(tipo, conteos); aviso('Conteo guardado'); location.hash = '#/inventario';
    });
  }

  async function pantallaExistencias(tipo) {
    const lista = await Datos.existencias(tipo);
    const cols = 'grid-template-columns:130px minmax(0,1fr) 130px 130px';
    app.innerHTML = encabezado('Existencias ' + NOMBRE_TIPO[tipo].toLowerCase(), Datos.tienda().nombre, { atras: '#/inventario' }) + bandaPruebas() +
      '<main class="panel crece"><input class="campo" id="f-b" placeholder="Buscar por nombre o clave"><div class="tabla" id="t"></div></main>';
    function pintar() {
      const q = $('#f-b').value.trim().toLowerCase();
      const fil = lista.filter(e => !q || e.nombre.toLowerCase().includes(q) || e.sku.toLowerCase().includes(q));
      $('#t').innerHTML = '<div class="cab" style="' + cols + '"><span>Clave</span><span>Artículo</span><span class="der">Cantidad</span><span class="der">Mínimo</span></div>' +
        (fil.map(e => '<div class="fila" style="' + cols + '"><span style="color:var(--gris);font-size:14px">' + esc(e.sku) + '</span><span>' + esc(e.nombre) + '</span><span class="der ' + (tipo !== 'merma' && e.cantidad <= e.minimo ? 'bajo' : '') + '">' + e.cantidad + '</span><span class="der" style="color:var(--gris)">' + (tipo === 'merma' ? '—' : e.minimo) + '</span></div>').join('') || '<div class="vacio">Sin artículos.</div>');
    }
    $('#f-b').addEventListener('input', pintar); pintar();
  }

  async function modalRecibir() {
    const lista = await Datos.existencias('mercancia');
    const v = abrirModal(encModal('camion', 'Recibir mercancía', 'Escribe cuántas piezas llegaron de cada producto') +
      '<div class="lista-scroll">' + lista.map(e => '<label class="op" style="justify-content:space-between;cursor:default"><span>' + esc(e.nombre) + ' <span style="color:var(--gris);font-size:14px">' + esc(e.sku) + '</span></span><input class="campo" style="width:120px;height:48px;text-align:right" inputmode="numeric" data-sku="' + esc(e.sku) + '" placeholder="0"></label>').join('') + '</div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok">Registrar recepción</button></div>', 'chica');
    $('#b-ok', v).addEventListener('click', async () => {
      const lineas = $$('[data-sku]', v).filter(i => Number(i.value) > 0).map(i => ({ sku: i.dataset.sku, cantidad: Number(i.value) }));
      if (!lineas.length) return aviso('Escribe al menos una cantidad');
      await Datos.recibirMercancia(lineas); cerrarModal(); aviso('Recepción registrada');
    });
  }

  async function modalBaja() {
    const v = abrirModal(encModal('basura', 'Dar de baja', 'Sacar producto del inventario', 'background:var(--rojo-bg);color:var(--rojo)') +
      '<div class="grupo"><span class="etiqueta">¿De dónde sale?</span><div id="g-o">' + opcionesHTML([{ valor: 'mercancia', texto: 'Mercancía' }, { valor: 'insumos', texto: 'Insumos' }, { valor: 'merma', texto: 'Merma' }], { cols: 3, centro: true }) + '</div></div>' +
      '<div class="grupo"><label class="etiqueta" for="f-art">Artículo</label><select id="f-art" class="campo"><option value="">Elige primero de dónde sale</option></select></div>' +
      '<div style="display:grid;grid-template-columns:160px 1fr;gap:12px"><div class="grupo"><label class="etiqueta" for="f-cant">Cantidad</label><input id="f-cant" class="campo" inputmode="numeric" placeholder="0"></div><div class="grupo"><label class="etiqueta" for="f-mot">Motivo</label><input id="f-mot" class="campo" placeholder="¿Por qué se da de baja?"></div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn mal" id="b-ok" disabled>Dar de baja</button></div>', 'chica');
    const getO = activarOpciones($('#g-o', v), false, async (o) => {
      const l = await Datos.existencias(o);
      $('#f-art', v).innerHTML = '<option value="">Elige el artículo</option>' + l.map(e => '<option value="' + esc(e.sku) + '">' + esc(e.nombre) + ' (hay ' + e.cantidad + ')</option>').join('');
      validar();
    });
    ['#f-art', '#f-cant', '#f-mot'].forEach(s => $(s, v).addEventListener('input', validar));
    function validar() { $('#b-ok', v).disabled = !(getO() && $('#f-art', v).value && Number($('#f-cant', v).value) > 0 && $('#f-mot', v).value.trim()); }
    $('#b-ok', v).addEventListener('click', async () => {
      await Datos.darDeBaja({ origen: getO(), sku: $('#f-art', v).value, cantidad: Number($('#f-cant', v).value), motivo: $('#f-mot', v).value.trim() });
      cerrarModal(); aviso('Baja registrada');
    });
  }

  // ── PANTALLA: Catálogos ────────────────────────────────────────────────
  async function pantallaCatalogo(tipo) {
    const lista = await Datos.catalogo(tipo);
    const titulo = tipo === 'servicios' ? 'Catálogo de servicios' : 'Catálogo de productos';
    const cols = 'grid-template-columns:130px minmax(0,1fr) 150px';
    app.innerHTML = encabezado(titulo, Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="panel crece"><input class="campo" id="f-b" placeholder="Buscar"><div class="tabla" id="t"></div></main>';
    function pintar() {
      const q = $('#f-b').value.trim().toLowerCase();
      $('#t').innerHTML = '<div class="cab" style="' + cols + '"><span>Clave</span><span>Nombre</span><span class="der">Precio</span></div>' +
        (lista.filter(e => !q || e.nombre.toLowerCase().includes(q) || e.sku.toLowerCase().includes(q)).map(e => '<div class="fila" style="' + cols + '"><span style="color:var(--gris);font-size:14px">' + esc(e.sku) + '</span><span>' + esc(e.nombre) + '</span><span class="der" style="color:var(--gris);font-size:15px">' + (e.precio ? dinero(e.precio) : esc(e.nota || '')) + '</span></div>').join('') || '<div class="vacio">Sin resultados.</div>');
    }
    $('#f-b').addEventListener('input', pintar); pintar();
  }

  // ── PANTALLA: Elegir tienda ────────────────────────────────────────────
  async function pantallaTienda(primeraVez) {
    let tiendas = [];
    try { tiendas = await Datos.tiendas(); } catch (e) { aviso('No se pudieron leer las tiendas: ' + e.message); }
    const actual = Datos.tienda();
    app.innerHTML = encabezado('¿En qué tienda está esta tablet?', 'Se elige una sola vez; los vendedores salen de esta sucursal', { atras: primeraVez ? false : true, derecha: '' }) +
      '<main class="rejilla-3" style="grid-template-rows:none;grid-auto-rows:120px">' +
      (tiendas.map(t => '<button type="button" class="mosaico ' + (actual.elegida && actual.nombre === t ? 'primario' : '') + '" data-tienda="' + esc(t) + '" style="min-height:0;flex-direction:row;align-items:center;justify-content:flex-start;gap:18px"><span class="ico" style="width:60px;height:60px">' + ico('bolsa', 30) + '</span><span class="tit">' + esc(t) + '</span></button>').join('') || '<div class="vacio">No hay tiendas Liverpool en ERPNext.</div>') +
      '</main>';
    $$('[data-tienda]').forEach(b => b.addEventListener('click', () => {
      const elegir = () => { Datos.elegirTienda(b.dataset.tienda); aviso('Tienda: ' + b.dataset.tienda); location.hash = '#/inicio'; router(); };
      if (primeraVez || !actual.elegida) elegir(); else pedirPinGerente('Para cambiar la tienda de esta tablet', elegir);
    }));
  }

  // ── Ajuste a la pantalla ───────────────────────────────────────────────
  // Red de seguridad: si después del diseño compacto algo aún no cabe, se
  // reduce un poco la escala (nunca menos de 70%) para que no haya scroll.
  function ajustarPantalla() {
    app.style.zoom = ''; app.style.height = '';
    if (window.innerWidth < 700) return;
    const alto = document.scrollingElement.scrollHeight, vh = window.innerHeight;
    if (alto > vh + 1) {
      const z = Math.max(0.7, vh / alto);
      app.style.zoom = z; app.style.height = (vh / z) + 'px';
    }
  }
  function ajustarVentana() {
    const v = $('.ventana', raizModal); if (!v) return;
    v.style.zoom = ''; v.style.maxHeight = '';
    if (window.innerWidth < 700) return;
    const disponible = window.innerHeight - 16;
    if (v.scrollHeight > disponible + 1) {
      const z = Math.max(0.7, disponible / v.scrollHeight);
      v.style.zoom = z; v.style.maxHeight = (disponible / z) + 'px';
    }
  }
  let pendienteAjuste = null;
  function programarAjuste() { cancelAnimationFrame(pendienteAjuste); pendienteAjuste = requestAnimationFrame(() => { ajustarPantalla(); ajustarVentana(); }); }
  new MutationObserver(programarAjuste).observe(app, { childList: true });
  new MutationObserver(programarAjuste).observe(raizModal, { childList: true, subtree: true });
  window.addEventListener('resize', programarAjuste);

  // ── Navegación ─────────────────────────────────────────────────────────
  async function router() {
    const partes = (location.hash || '#/inicio').replace(/^#\/?/, '').split('/');
    const r = partes[0] || 'inicio';
    try {
      if (Datos.fuentePersonal === 'erpnext' && !Datos.tienda().elegida) return await pantallaTienda(true);
      if (r === 'tienda') await pantallaTienda(false);
      else if (r === 'ventas') await pantallaVentas();
      else if (r === 'checkin') await pantallaCheckin();
      else if (r === 'floww') await pantallaFloww();
      else if (r === 'inventario') pantallaInventario();
      else if (r === 'existencias' && NOMBRE_TIPO[partes[1]]) await pantallaExistencias(partes[1]);
      else if (r === 'conteo' && NOMBRE_TIPO[partes[1]]) await pantallaConteo(partes[1]);
      else if (r === 'catalogo' && (partes[1] === 'servicios' || partes[1] === 'productos')) await pantallaCatalogo(partes[1]);
      else pantallaInicio();
    } catch (e) {
      console.error(e);
      app.innerHTML = encabezado('Algo salió mal', e.message || String(e), { atras: true });
    }
  }
  window.addEventListener('hashchange', () => { cerrarModal(); semanaVista = null; router(); });
  window.addEventListener('online', router); window.addEventListener('offline', router);
  Datos.iniciar().then(router, router);
})();
