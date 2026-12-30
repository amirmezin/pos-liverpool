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
    clearTimeout(temporizadorAviso); temporizadorAviso = setTimeout(() => a.classList.remove('ver'), Math.max(2800, String(msg).length * 65));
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
  function bandaPruebas(seccion) {
    if (Datos.fuentePersonal === 'erpnext') return seccion === 'floww' ? '<div class="banda-pruebas">Citas de ejemplo: la agenda todavía no está conectada.</div>' : '';
    return '<div class="banda-pruebas">Modo prueba: los datos son de ejemplo y se guardan solo en esta tablet.</div>';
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
        (it.avatar ? avatar(it.avatar) : '') + '<span>' + esc(it.texto) + (it.nota ? '<small style="display:block;font-size:12.5px;font-weight:600;color:var(--gris)">' + esc(it.nota) + '</small>' : '') + '</span></button>').join('') + '</div>';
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
      lector.onload = async () => {
        dataUrl = await reducirFoto(lector.result, 1280);
        $('#' + id, cont).innerHTML = '<img alt="Foto tomada" src="' + dataUrl + '"><span class="marco"></span>';
        input.parentElement.querySelector('span').textContent = 'Repetir foto';
        alCambiar && alCambiar(dataUrl);
      };
      lector.readAsDataURL(f);
    });
    return () => dataUrl;
  }

  // Reduce una foto de la cámara (varios MB) a JPEG de ~1280 px para subirla.
  function reducirFoto(dataUrl, maximo) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maximo / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => res(dataUrl);
      img.src = dataUrl;
    });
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

  // ── Sesión del gerente (o admin) en la tablet ─────────────────────────
  // El gerente entra con su usuario de /admin. Si la tablet aún no tiene
  // tienda, se autoriza sola en la suya (o elige entre las suyas).
  const primerNombre = (u) => String(u.nombre || '').split(' ')[0];
  function botonSesion() {
    if (Datos.fuentePersonal !== 'erpnext') return '';
    const u = Datos.sesion();
    return u
      ? '<button type="button" class="pildora" id="b-sesion" style="border:none;cursor:pointer" aria-label="Sesión de ' + esc(u.nombre) + '"><span style="color:var(--acento-osc)">' + ico('usuario', 20) + '</span><span>' + esc(primerNombre(u)) + '</span></button>'
      : '<button type="button" class="pildora" id="b-sesion" style="border:none;cursor:pointer" aria-label="Iniciar sesión de gerente"><span style="color:var(--acento-osc)">' + ico('usuario', 20) + '</span><span>Iniciar sesión</span></button>';
  }
  function activarBotonSesion() {
    const b = $('#b-sesion');
    if (b) b.addEventListener('click', () => Datos.sesion() ? modalSesion() : modalIniciarSesion());
  }
  function modalIniciarSesion() {
    const v = abrirModal(encModal('usuario', 'Iniciar sesión', 'Gerentes y administradores') +
      '<form id="f-ses" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="grupo"><label class="etiqueta" for="s-usuario">Usuario</label><input id="s-usuario" class="campo" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>' +
      '<div class="grupo"><label class="etiqueta" for="s-clave">Contraseña</label><input id="s-clave" class="campo" type="password" autocomplete="current-password" required></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="s-ok">' + ico('usuario', 22) + 'Entrar</button></div></form>', 'chica');
    $('#f-ses', v).addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = $('#s-ok', v); b.disabled = true;
      try { const u = await Datos.iniciarSesion($('#s-usuario', v).value, $('#s-clave', v).value); cerrarModal(); despuesDeEntrar(u); }
      catch (err) { aviso(err.message); b.disabled = false; }
    });
  }
  function modalCambiarClave(alTerminar) {
    const v = abrirModal(encModal('candado', 'Pon tu propia contraseña', 'Entraste con una contraseña temporal') +
      '<form id="f-cc" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="grupo"><label class="etiqueta" for="cc-a">Contraseña temporal</label><input id="cc-a" class="campo" type="password" autocomplete="current-password" required></div>' +
      '<div class="grupo"><label class="etiqueta" for="cc-n">Contraseña nueva <small>mínimo 8</small></label><input id="cc-n" class="campo" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div class="grupo"><label class="etiqueta" for="cc-n2">Repite la contraseña nueva</label><input id="cc-n2" class="campo" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" id="cc-salir">Salir</button><button class="btn pri" id="cc-ok">Guardar</button></div></form>', 'chica');
    $('#cc-salir', v).addEventListener('click', () => { Datos.cerrarSesion(); cerrarModal(); router(); });
    $('#f-cc', v).addEventListener('submit', async (e) => {
      e.preventDefault();
      if ($('#cc-n', v).value !== $('#cc-n2', v).value) return aviso('Las contraseñas no coinciden');
      const b = $('#cc-ok', v); b.disabled = true;
      try { await Datos.cambiarClave($('#cc-a', v).value, $('#cc-n', v).value); cerrarModal(); aviso('Contraseña guardada'); alTerminar(); }
      catch (err) { aviso(err.message); b.disabled = false; }
    });
  }
  function irA(hash) { if (location.hash === hash) router(); else location.hash = hash; }
  async function despuesDeEntrar(u) {
    if (u.cambiarClave) return modalCambiarClave(() => despuesDeEntrar(Datos.sesion()));
    const actual = Datos.tienda();
    const todas = u.tiendas.includes('*');
    if (actual.elegida && (todas || u.tiendas.includes(actual.nombre))) { aviso('Hola, ' + primerNombre(u)); return router(); }
    if (!todas && !u.tiendas.length) { aviso('No tienes tiendas asignadas. Pídeselo al administrador.'); return router(); }
    if (!todas && u.tiendas.length === 1) {
      const t = u.tiendas[0];
      const autorizar = () => enviar(null, () => Datos.altaDispositivo(t), () => { aviso('Hola, ' + primerNombre(u) + ' · tablet en ' + t); irA('#/inicio'); });
      if (!actual.elegida) return autorizar();
      const v = abrirModal(encModal('bolsa', '¿Cambiar la tienda de esta tablet?', 'Esta tablet está en ' + actual.nombre) +
        '<p style="margin:0;font-weight:600;color:var(--tinta-2)">Tu tienda es <b>' + esc(t) + '</b>. Si la cambias, la tablet registrará todo en ' + esc(t) + '.</p>' +
        '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Dejarla así</button><button type="button" class="btn pri" id="ct-ok">Cambiar a ' + esc(t.replace(/^Liverpool /, '')) + '</button></div>', 'chica');
      $('#ct-ok', v).addEventListener('click', () => { cerrarModal(); autorizar(); });
      alCerrarModal = () => router();
      return;
    }
    aviso('Hola, ' + primerNombre(u) + ' · elige la tienda de esta tablet');
    irA('#/tienda');
  }
  function modalSesion() {
    const u = Datos.sesion();
    const todas = u.tiendas.includes('*');
    const v = abrirModal(encModal('usuario', u.nombre, u.rol === 'Admin' ? 'Administrador' : 'Gerente') +
      '<div class="grupo"><span class="etiqueta">' + (todas ? 'Acceso' : 'Tus tiendas') + '</span><p style="margin:0;font-weight:700;color:var(--tinta-2)">' + (todas ? 'Todas las tiendas' : (u.tiendas.map(esc).join(' · ') || 'Ninguna todavía')) + '</p></div>' +
      '<div class="grupo"><span class="etiqueta">Esta tablet</span><p style="margin:0;font-weight:700;color:var(--tinta-2)">' + esc(Datos.tienda().nombre) + '</p></div>' +
      '<div style="display:grid;gap:10px">' +
      ((todas || u.tiendas.length > 1) ? '<a class="btn sec" href="#/tienda" data-cerrar style="text-decoration:none">' + ico('bolsa', 22) + 'Cambiar la tienda de esta tablet</a>' : '') +
      '<a class="btn sec" href="/admin" style="text-decoration:none">' + ico('candado', 22) + (u.rol === 'Admin' ? 'Usuarios, PIN y contraseña' : 'Mi PIN y contraseña') + '</a>' +
      '</div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button><button type="button" class="btn mal" id="ses-salir">' + ico('salir', 22) + 'Cerrar sesión</button></div>', 'chica');
    $('#ses-salir', v).addEventListener('click', () => { Datos.cerrarSesion(); cerrarModal(); aviso('Sesión cerrada'); router(); });
  }

  // ── Desbloquear con contraseña de gerente o admin ──────────────────────
  // Para horarios e inventario. El permiso dura 15 minutos en esta tablet.
  function pedirClave(motivo, alAutorizar) {
    if (Datos.permiso()) return alAutorizar(Datos.permiso());
    const u = Datos.sesion && Datos.sesion();
    const v = abrirModal(encModal('candado', 'Contraseña de gerente', motivo) +
      '<form id="f-clave" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="grupo"><label class="etiqueta" for="k-u">Usuario</label><input id="k-u" class="campo" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>' +
      '<div class="grupo"><label class="etiqueta" for="k-c">Contraseña</label><input id="k-c" class="campo" type="password" autocomplete="current-password" required></div>' +
      '<p style="margin:0;font-size:14px;font-weight:600;color:var(--gris)">' + (Datos.fuentePersonal !== 'erpnext' ? 'Modo prueba: cualquier usuario y contraseña.' : 'Solo un gerente de esta tienda o un administrador.') + '</p>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="k-ok">' + ico('candado', 22) + 'Desbloquear</button></div></form>', 'chica');
    if (u) $('#k-u', v).value = u.usuario;
    $('#f-clave', v).addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = $('#k-ok', v); b.disabled = true;
      try { const p = await Datos.autorizarConClave($('#k-u', v).value, $('#k-c', v).value); cerrarModal(); aviso('Desbloqueado por ' + p.nombre); alAutorizar(p); }
      catch (err) { aviso(err.message); b.disabled = false; }
    });
  }

  // ── PANTALLA: Inicio ───────────────────────────────────────────────────
  function mosaico(o) {
    const tag = o.href ? 'a' : 'button';
    return '<' + tag + (o.href ? ' href="' + o.href + '"' : ' type="button"') + ' class="mosaico ' + (o.clase || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
      '<span class="ico">' + ico(o.icono, 38) + '</span><span><span class="tit">' + esc(o.titulo) + '</span><span class="sub" style="display:block">' + esc(o.sub) + '</span></span></' + tag + '>';
  }
  function pantallaInicio() {
    const u = Datos.sesion();
    app.innerHTML = encabezado(u ? '¡Hola, ' + primerNombre(u) + '!' : '¡Hola!', Datos.tienda().nombre, {
      derecha: '<span class="pildora"><span style="color:var(--acento-osc)">' + ico('reloj', 20) + '</span><span data-reloj>' + esc(relojTexto()) + '</span></span>' + botonSesion()
    }) + bandaPruebas() +
      '<main class="rejilla-inicio">' +
      mosaico({ href: '#/checkin', clase: 'primario alto', icono: 'checkin', titulo: 'Check in', sub: 'Registra tu llegada y tu salida' }) +
      mosaico({ href: '#/ventas', icono: 'bolsa', titulo: 'Ventas', sub: 'Registro de ventas y resumen del día' }) +
      mosaico({ id: 'b-cortesia', icono: 'regalo', titulo: 'Registrar cortesía', sub: 'Producto o servicio sin costo' }) +
      mosaico({ href: '#/floww', icono: 'calendario', titulo: 'Agenda de faciales', sub: 'Citas, faciales realizados y sin cita' }) +
      mosaico({ href: '#/inventario', icono: 'caja', titulo: 'Inventario', sub: 'Existencias, conteos y movimientos' }) +
      mosaico({ href: '#/catalogo/servicios', icono: 'destellos', titulo: 'Servicios', sub: 'Tratamientos, precios y tiempos' }) +
      mosaico({ href: '#/catalogo/productos', icono: 'etiqueta', titulo: 'Catálogo de productos', sub: 'Productos, precios y promociones' }) +
      '</main>' + pie();
    $('#b-cortesia').addEventListener('click', modalCortesia);
    activarBotonSesion();
  }
  const enRed = () => (Datos.enLinea ? Datos.enLinea() : navigator.onLine);
  function pie() {
    return '<footer class="pie"><span>Hogar y Spa · POS Liverpool · v' + esc(window.VERSION_APP || '') + (Datos.fuentePersonal === 'erpnext' ? ' · <a href="#/tienda">Cambiar tienda</a>' : '') + '</span><span><span class="punto ' + (enRed() ? '' : 'off') + '"></span>' + (enRed() ? 'En línea' : 'Sin conexión') + (Datos.pendientesDeSubir && Datos.pendientesDeSubir() ? ' · <a href="#" data-pendientes>' + Datos.pendientesDeSubir() + ' por subir</a>' : '') + '</span></footer>';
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

    const cuenta = {}; vivas.forEach(v => (v.facialistas || []).forEach(id => { cuenta[id] = (cuenta[id] || 0) + 1; }));
    const colabHoy = Object.keys(cuenta).length ? '<br><b>Colaboraciones de facialistas hoy:</b> ' + Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([id, n]) => esc((Datos.vendedor(id) || {}).nombre) + ' ' + n).join(', ') : '';

    app.innerHTML = encabezado('Ventas', Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece">' +
      '<div class="fila-sb"><div><h2>Resumen del día por vendedor</h2><p class="nota">Ventas registradas hoy en esta isla</p></div><div style="display:flex;align-items:center;gap:14px"><button type="button" id="b-reportes" style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:12px;border:1.5px solid var(--acento);background:#fff;color:var(--acento-osc);font:inherit;font-weight:800">' + ico('grafica', 20) + 'Reportes</button><div class="dato-grande"><span>Total del día</span><span>' + dinero(merc + serv) + '</span></div></div></div>' +
      '<div class="cifras"><div class="cifra"><span>Productos</span><span>' + dinero(merc) + '</span></div><div class="cifra"><span>Servicios</span><span>' + dinero(serv) + '</span></div><div class="cifra"><span>Canceladas</span><span>' + ventas.filter(v => v.cancelada).length + '</span></div><div class="cifra"><span>Cortesías</span><span>' + cortesias.length + '</span></div><button type="button" class="cifra ambar" id="b-verificar" style="border:none;text-align:left"><span>Por verificar</span><span>' + ventas.filter(v => v.porVerificar && !v.cancelada).length + '</span></button></div>' +
      '<div class="tabla"><div class="cab" style="' + cols + '"><span>Vendedor</span><span class="der">Productos</span><span class="der">Servicios</span><span class="der">Total</span></div>' + filas + '</div>' +
      '<p class="nota">Las ventas divididas se reparten en la fila de cada vendedor.' + colabHoy + '</p></section>' +
      '<aside class="lado">' +
      '<button type="button" class="mosaico primario" id="b-registrar"><span class="ico">' + ico('camara', 36) + '</span><span><span class="tit" style="font-size:30px">Registrar venta</span><span class="sub" style="display:block">Toma foto del voucher · la IA detecta si es producto o servicio</span></span></button>' +
      accion('b-buscar', 'lupa', 'Buscar ticket', 'Historial de tickets registrados', 'background:var(--fondo);color:var(--acento-osc)') +
      accion('b-dividir', 'personas', 'Dividir venta', 'Repartirla o anotar qué facialista ayudó', 'background:var(--azul-bg);color:var(--azul)') +
      accion('b-manual', 'sinwifi', 'Registro manual', 'Sin internet · luego pedirá foto del ticket', 'background:var(--ambar-bg);color:var(--ambar)') +
      accion('b-cancelar', 'ticketx', 'Cancelar venta', 'Requiere autorización del gerente', 'background:var(--rojo-bg);color:var(--rojo)', 'color:var(--rojo)') +
      '</aside></main>';
    $('#b-registrar').addEventListener('click', () => modalRegistrarVenta(false));
    $('#b-manual').addEventListener('click', () => modalRegistrarVenta(true));
    $('#b-buscar').addEventListener('click', () => modalBuscarTicket('ver'));
    $('#b-dividir').addEventListener('click', () => modalBuscarTicket('dividir'));
    $('#b-verificar').addEventListener('click', () => modalBuscarTicket('verificar'));
    $('#b-cancelar').addEventListener('click', () => pedirPinGerente('Para cancelar una venta', (pin) => modalBuscarTicket('cancelar', pin)));
    $('#b-reportes').addEventListener('click', () => pedirPinGerente('Para ver y descargar reportes de ventas', (pin) => modalReportes(pin)));
  }

  // Reportes de ventas de esta tienda: resumen en pantalla y Excel completo.
  async function modalReportes(pin) {
    let token;
    try { token = await Datos.tokenReportes(pin); } catch (e) { aviso(e.message); return; }
    if (!token) { aviso('Los reportes necesitan conexión con ERPNext'); return; }
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
    const sumar = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const rangos = {
      hoy: [hoy, hoy], ayer: [sumar(hoy, -1), sumar(hoy, -1)],
      semana: [sumar(hoy, -((new Date(hoy + 'T12:00:00').getDay() + 6) % 7)), hoy],
      mes: [hoy.slice(0, 8) + '01', hoy],
      pasado: [sumar(hoy.slice(0, 8) + '01', -1).slice(0, 8) + '01', sumar(hoy.slice(0, 8) + '01', -1)],
    };
    const v = abrirModal(encModal('grafica', 'Reportes de ventas', Datos.tienda().nombre) +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' + [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['pasado', 'Mes pasado']].map(r => '<button type="button" class="op" data-r="' + r[0] + '" style="flex:1 1 auto;justify-content:center">' + r[1] + '</button>').join('') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="grupo"><label class="etiqueta" for="r-desde">Desde</label><input type="date" id="r-desde" class="campo"></div><div class="grupo"><label class="etiqueta" for="r-hasta">Hasta</label><input type="date" id="r-hasta" class="campo"></div></div>' +
      '<div id="r-res" style="min-height:120px"></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button><a class="btn pri" id="r-excel" href="#" download style="text-decoration:none">' + ico('grafica', 22) + 'Descargar Excel</a></div>');
    const url = (formato) => '/api/reportes/ventas?' + new URLSearchParams({ token, desde: $('#r-desde', v).value, hasta: $('#r-hasta', v).value, formato });
    let n = 0;
    async function cargar() {
      $('#r-excel', v).href = url('xlsx');
      const yo = ++n, res = $('#r-res', v);
      res.innerHTML = '<p class="nota">Cargando…</p>';
      try {
        const r = await fetch(url('json')); const j = await r.json();
        if (yo !== n) return;
        if (!r.ok) throw new Error(j.error || 'No se pudo generar el reporte');
        const s = j.resumen;
        const c = (t, x, amb) => '<div class="cifra' + (amb ? ' ambar' : '') + '"><span>' + t + '</span><span>' + x + '</span></div>';
        res.innerHTML = '<div class="cifras">' + c('Venta total', dinero(s.total)) + c('Tickets', s.tickets) + c('Productos', dinero(s.mercancia)) + c('Servicios', dinero(s.servicio)) + c('Por revisar', s.porRevisar, s.porRevisar > 0) + '</div>' +
          (s.canceladas ? '<p class="nota">Canceladas (no suman): ' + s.canceladas + ' · ' + dinero(s.montoCanceladas) + '</p>' : '') +
          '<p class="nota">El Excel trae el detalle de cada ticket, totales por día, por vendedor y lo que hay que revisar.</p>';
      } catch (e) { if (yo === n) res.innerHTML = '<p class="nota" style="color:var(--rojo)">' + esc(e.message) + '</p>'; }
    }
    const poner = (k) => { $('#r-desde', v).value = rangos[k][0]; $('#r-hasta', v).value = rangos[k][1]; $$('[data-r]', v).forEach(b => b.classList.toggle('sel', b.dataset.r === k)); cargar(); };
    $$('[data-r]', v).forEach(b => b.addEventListener('click', () => poner(b.dataset.r)));
    ['#r-desde', '#r-hasta'].forEach(sel => $(sel, v).addEventListener('change', () => { $$('[data-r]', v).forEach(b => b.classList.remove('sel')); cargar(); }));
    poner('hoy');
  }
  function accion(id, icono, tit, sub, estiloIco, estiloTit) {
    return '<button type="button" class="accion" id="' + id + '"><span class="ico" style="' + estiloIco + '">' + ico(icono, 24) + '</span><span><span class="tit" style="' + (estiloTit || '') + '">' + esc(tit) + '</span><span class="sub">' + esc(sub) + '</span></span></button>';
  }

  async function opcionesVendedoresHoy(todos) {
    const conCheckin = await Datos.vendedoresConCheckin(todos);
    return conCheckin;
  }
  function sinCheckinHTML() {
    return '<div class="vacio" style="border:2px dashed var(--borde);border-radius:16px">No hay nadie con check in en este momento.<br><a href="#/checkin" data-cerrar>Ir a Check in</a></div>';
  }

  // ¿Colaboró un facialista? Solo se anota; la venta sigue completa para el
  // vendedor. Salen los marcados como facialistas y, si se pide, los demás.
  function colaboraHTML(todos, previos) {
    const dentro = (x) => x.facialista || previos.includes(x.id), l = todos.filter(dentro).concat(todos.filter(x => !dentro(x))), hay = todos.some(dentro);
    if (!l.length) return '';
    return '<div class="grupo" id="g-colab"><span class="etiqueta">¿Colaboró un facialista? <small>Opcional, no lleva porcentaje</small></span>' + opcionesHTML(l.map(x => ({ valor: x.id, texto: x.nombre, caja: true })), { cols: 2, caja: true }) +
      (l.some(x => !dentro(x)) ? '<button type="button" class="chip" id="b-otros" style="align-self:flex-start">' + (hay ? 'Otra persona' : 'Elegir a quien ayudó') + '</button>' : '') + '</div>';
  }
  function activarColabora(v, todos, previos, alCambiar) {
    const g = $('#g-colab', v); if (!g) return { get: () => [], excluir() {} };
    const get = activarOpciones(g, true, alCambiar), op = (id) => $('.op[data-valor="' + id + '"]', g); let otros = false, fuera = [];
    const pinta = () => todos.forEach(x => { op(x.id).style.display = fuera.includes(x.id) || !(otros || x.facialista || previos.includes(x.id)) ? 'none' : ''; });
    if ($('#b-otros', g)) $('#b-otros', g).addEventListener('click', () => { otros = true; $('#b-otros', g).remove(); pinta(); });
    previos.forEach(id => { if (op(id)) op(id).click(); }); pinta();
    // Quien vendió no puede ser también quien ayudó.
    return { get, excluir(ids) { fuera = ids.filter(Boolean); get().filter(id => fuera.includes(id)).forEach(id => op(id).click()); pinta(); } };
  }

  async function modalRegistrarVenta(manual, cat) {
    // cat: lo elegido en el catálogo; trae tipo, artículos y monto sugerido.
    const delCat = cat && cat.items.size ? { tipo: cat.tipo, items: [...cat.items.values()].map(a => Object.assign({}, a)), total: totalCarrito() } : null;
    const [vendedores, todos] = await Promise.all([opcionesVendedoresHoy(), Datos.vendedores()]);
    const elegidos = new Map(); // codigo -> { codigo, nombre, cantidad, existencia }
    const v = abrirModal(encModal(manual ? 'sinwifi' : 'camara', manual ? 'Registro manual' : 'Registrar venta',
      manual ? 'Sin internet: se sube sola al volver la conexión y luego pedirá la foto del ticket' : 'Toma foto del voucher y confirma los datos', manual ? 'background:var(--ambar-bg);color:var(--ambar)' : '') +
      '<div id="paso1"><div class="v-cols"><div class="col">' +
      (manual ? '<div class="grupo"><span class="etiqueta">Sin foto por ahora</span><p class="nota" style="margin:0;color:var(--gris);font-weight:600">La venta queda como <b>por verificar</b>. Cuando regrese el internet, se pedirá la foto del ticket para confirmarla.</p></div>'
        : '<div class="grupo"><span class="etiqueta">Voucher</span>' + campoFoto('foto-voucher', 'Toma la foto del voucher dentro del marco') + '<p class="nota" id="nota-ia" style="display:none;margin:6px 0 0;font-weight:600"></p></div>') +
      '<div class="grupo"><span class="etiqueta">Tipo de venta <small>' + (manual ? '' : 'La IA lo propondrá; confírmalo') + '</small></span><div id="g-tipo">' + opcionesHTML([{ valor: 'mercancia', texto: 'Producto' }, { valor: 'servicio', texto: 'Servicio' }], { cols: 2, centro: true }) + '</div></div>' +
      (delCat ? '<div class="grupo"><span class="etiqueta">Del catálogo <small>' + dinero(delCat.total) + '</small></span><p class="nota" style="margin:0;font-weight:700">' + delCat.items.map(a => a.cantidad + ' × ' + esc(a.nombre)).join('<br>') + '</p></div>' : '') +
      '</div><div class="sep"></div><div class="col">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="grupo"><label class="etiqueta" for="f-monto">Monto</label><input id="f-monto" class="campo" inputmode="decimal" placeholder="0.00"></div>' +
      '<div class="grupo"><label class="etiqueta" for="f-dcto">No. Dcto</label><input id="f-dcto" class="campo" inputmode="numeric" placeholder="Del ticket"></div></div>' +
      '<div class="grupo"><span class="etiqueta">Vendedor <small>Con check in hoy</small></span>' + (vendedores.length ? '<div id="g-vend">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' + colaboraHTML(todos, []) +
      '</div></div></div>' +
      '<div id="paso2" style="display:none"><div class="v-cols"><div class="col">' +
      '<div class="grupo"><span class="etiqueta">¿Qué se vendió? <small>Busca por nombre o SKU</small></span><input id="f-art" class="campo" placeholder="Buscar producto"><div class="lista-scroll" id="l-art" style="max-height:200px"></div></div>' +
      '</div><div class="sep"></div><div class="col"><div class="grupo"><span class="etiqueta">Artículos de esta venta <span class="contador" id="t-art">0</span></span><div class="lista-scroll" id="l-sel"></div></div></div></div></div>' +
      '<div class="v-pie"><button class="btn sec" id="b-atras">Cancelar</button><button class="btn pri" id="b-guardar" disabled>Registrar venta</button></div>');
    const getFoto = manual ? () => '' : activarFoto(v, 'foto-voucher', leerVoucher);
    const getTipo = activarOpciones($('#g-tipo', v), false, validar);
    // La IA lee el voucher y llena monto, No. Dcto y tipo; la persona confirma.
    let lecturaN = 0;
    async function leerVoucher(foto) {
      validar();
      const n = ++lecturaN;
      const nota = $('#nota-ia', v);
      nota.style.display = ''; nota.style.color = 'var(--gris)'; nota.textContent = 'Leyendo el voucher…';
      const r = await Datos.leerVoucher(foto);
      if (n !== lecturaN) return;
      if (!r) { nota.style.display = 'none'; return; }
      if (!r.ok) { nota.style.color = 'var(--ambar)'; nota.textContent = 'No se pudo leer el voucher (' + (r.error || 'error') + '). Captura los datos a mano.'; return; }
      if (r.esVoucher === false) { nota.style.color = 'var(--ambar)'; nota.textContent = 'La foto no parece un voucher. Revísala o captura los datos a mano.'; return; }
      if (r.monto) $('#f-monto', v).value = r.monto;
      if (r.dcto) $('#f-dcto', v).value = r.dcto;
      if (r.tipo && !delCat) { const op = $('#g-tipo [data-valor="' + r.tipo + '"]', v); if (op && !op.classList.contains('sel')) op.click(); }
      const dudosa = r.confianza === 'baja' || !r.monto;
      nota.style.color = dudosa ? 'var(--ambar)' : 'var(--verde, #1a7f37)';
      nota.textContent = dudosa ? '⚠️ Revisa el monto con cuidado' + (r.notas ? ': ' + r.notas : '.') : 'Datos leídos del voucher. Confírmalos antes de registrar.';
      if (delCat && r.monto && Math.abs(r.monto - delCat.total) > 1) { nota.style.color = 'var(--ambar)'; nota.textContent = 'El ticket dice ' + dinero(r.monto) + ' y el catálogo suma ' + dinero(delCat.total) + '. Revisa si hubo descuento o falta algo.'; }
      validar();
    }
    const colab = activarColabora(v, todos, []);
    const getVend = vendedores.length ? activarOpciones($('#g-vend', v), false, (id) => { colab.excluir([id]); validar(); }) : () => null;
    $('#f-monto', v).addEventListener('input', validar);
    let paso = 1;
    const directo = () => delCat && getTipo() === delCat.tipo; // los artículos ya vienen elegidos
    function validar() {
      const base = getTipo() && getVend() && Number($('#f-monto', v).value) > 0 && (manual || getFoto());
      const b = $('#b-guardar', v);
      if (paso === 1) { b.disabled = !base; b.textContent = getTipo() === 'mercancia' && !directo() ? 'Siguiente: artículos' : 'Registrar venta'; }
      else { b.disabled = !base || !elegidos.size; b.textContent = 'Registrar venta'; }
    }
    function pintarSel() {
      $('#t-art', v).textContent = elegidos.size;
      $('#l-sel', v).innerHTML = [...elegidos.values()].map(a => '<div class="op" style="cursor:default;justify-content:space-between"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">' + esc(a.nombre) + '</span><span style="display:flex;align-items:center;gap:6px;flex-shrink:0"><button type="button" class="chip" data-menos="' + esc(a.codigo) + '" aria-label="Menos">−</button><b style="min-width:26px;text-align:center">' + a.cantidad + '</b><button type="button" class="chip" data-mas="' + esc(a.codigo) + '" aria-label="Más">+</button></span></div>').join('') || '<div class="vacio">Toca un producto de la izquierda para agregarlo.</div>';
      $$('[data-mas]', v).forEach(b => b.addEventListener('click', () => { elegidos.get(b.dataset.mas).cantidad++; pintarSel(); }));
      $$('[data-menos]', v).forEach(b => b.addEventListener('click', () => { const a = elegidos.get(b.dataset.menos); if (--a.cantidad <= 0) elegidos.delete(a.codigo); pintarSel(); }));
      validar();
    }
    let ultimaBusqueda = 0;
    async function buscar() {
      const n = ++ultimaBusqueda;
      let lista = [];
      try { lista = await Datos.buscarArticulos('mercancia', $('#f-art', v).value.trim()); } catch (e) { $('#l-art', v).innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; return; }
      if (n !== ultimaBusqueda) return;
      $('#l-art', v).innerHTML = lista.map(a => '<button type="button" class="op" data-art="' + esc(a.codigo) + '" style="justify-content:space-between"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a.nombre) + '</span><span style="font-size:12px;color:var(--gris);flex-shrink:0">' + (a.existencia == null ? '' : 'Hay ' + a.existencia) + '</span></button>').join('') || '<div class="vacio">Sin resultados.</div>';
      $$('[data-art]', v).forEach(b => b.addEventListener('click', () => {
        const a = lista.find(x => x.codigo === b.dataset.art);
        if (elegidos.has(a.codigo)) elegidos.get(a.codigo).cantidad++; else elegidos.set(a.codigo, Object.assign({ cantidad: 1 }, a));
        pintarSel();
      }));
    }
    let espera;
    $('#f-art', v).addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscar, 300); });
    if (delCat) { if (delCat.total) $('#f-monto', v).value = delCat.total; $('#g-tipo [data-valor="' + delCat.tipo + '"]', v).click(); }
    $('#b-atras', v).addEventListener('click', () => {
      if (paso === 2) { paso = 1; $('#paso2', v).style.display = 'none'; $('#paso1', v).style.display = ''; $('#b-atras', v).textContent = 'Cancelar'; validar(); }
      else cerrarModal();
    });
    $('#b-guardar', v).addEventListener('click', async () => {
      if (paso === 1 && getTipo() === 'mercancia' && !directo()) {
        paso = 2; $('#paso1', v).style.display = 'none'; $('#paso2', v).style.display = ''; $('#b-atras', v).textContent = 'Atrás'; pintarSel(); buscar(); return;
      }
      const datos = { tipo: getTipo(), monto: Number($('#f-monto', v).value), dcto: $('#f-dcto', v).value.trim(), vendedores: [{ id: getVend(), pct: 100 }], facialistas: colab.get(), manual, foto: getFoto(),
        articulos: getTipo() === 'mercancia' ? (directo() ? delCat.items : [...elegidos.values()]).map(a => ({ codigo: a.codigo, cantidad: a.cantidad })) : [],
        servicios: getTipo() === 'servicio' && directo() ? delCat.items.map(a => ({ codigo: a.codigo, cantidad: a.cantidad })) : [] };
      await enviar($('#b-guardar', v), () => Datos.registrarVenta(datos), (r) => {
        if (delCat) vaciarCarrito();
        cerrarModal();
        if (r && r.enCola) aviso('Venta guardada en la tablet · se sube sola al volver el internet');
        else if (r && r.inventario && r.inventario !== 'descontado' && r.inventario !== 'no aplica') aviso('Venta registrada · ' + r.inventario);
        else aviso(manual ? 'Venta manual registrada · queda por verificar' : 'Venta registrada');
        router();
      });
    });
  }

  // Ejecuta una acción con el botón deshabilitado y muestra el error si falla.
  async function enviar(boton, accion, alTerminar) {
    const texto = boton ? boton.innerHTML : '';
    if (boton) { boton.disabled = true; boton.textContent = 'Guardando…'; }
    try { const r = await accion(); alTerminar(r); }
    catch (e) { aviso(e.message || 'No se pudo guardar'); if (boton) { boton.disabled = false; boton.innerHTML = texto; } }
  }

  async function modalBuscarTicket(modo, pin) {
    const titulos = { ver: ['lupa', 'Buscar ticket', 'Historial de tickets registrados'], dividir: ['personas', 'Dividir venta', 'Repártela o anota qué facialista ayudó'], cancelar: ['ticketx', 'Cancelar venta', 'Elige la venta que se cancela'], verificar: ['camara', 'Ventas por verificar', 'Sube la foto del ticket de cada venta manual'] };
    const t = titulos[modo];
    const v = abrirModal(encModal(t[0], t[1], t[2]) +
      '<div class="buscador"><input class="campo" id="f-buscar" placeholder="Busca por Dcto o fecha (aaaa-mm-dd)"></div><div class="lista-scroll" id="l-res"></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cerrar</button></div>');
    let n = 0;
    async function pintar() {
      const yo = ++n;
      let lista;
      try { lista = await Datos.buscarVentas($('#f-buscar', v).value, modo); } catch (e) { $('#l-res', v).innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; return; }
      if (yo !== n) return;
      if (modo === 'verificar') lista = lista.filter(x => x.porVerificar && !x.cancelada && !x.pendiente);
      if (modo === 'dividir' || modo === 'cancelar') lista = lista.filter(x => !x.cancelada && !x.pendiente && x.fecha === Datos.fechaISO());
      $('#l-res', v).innerHTML = lista.map(x => {
        const nombres = (x.vendedores || []).map(p => (Datos.vendedor(p.id) || {}).nombre + (p.pct !== 100 ? ' ' + p.pct + '%' : '')).join(', ');
        const boton = modo === 'dividir' ? 'Abrir' : modo === 'cancelar' ? 'Cancelar' : modo === 'verificar' ? 'Subir foto' : '';
        return '<div class="op" style="justify-content:space-between;cursor:default"><span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span>' + dinero(x.monto) + ' · ' + (x.tipo === 'servicio' ? 'Servicio' : 'Producto') + (x.dcto ? ' · Dcto ' + esc(x.dcto) : '') + '</span><span style="font-size:13px;font-weight:600;color:var(--gris)">' + esc(x.fecha + ' ' + x.hora + ' · ' + nombres + ((x.facialistas || []).length ? ' · Colaboró: ' + x.facialistas.map(i => (Datos.vendedor(i) || {}).nombre).join(', ') : '')) + (x.cancelada ? ' · CANCELADA' : '') + (x.pendiente ? ' · en la tablet, por subir' : (x.porVerificar ? ' · por verificar' : '')) + (x.notaInventario ? ' · ' + esc(x.notaInventario) : '') + '</span></span>' +
          (boton ? '<button type="button" class="chip ' + (modo === 'cancelar' ? '' : 'sel') + '" data-id="' + esc(x.id) + '"' + (modo === 'cancelar' ? ' style="color:var(--rojo);border-color:var(--rojo)"' : '') + '>' + boton + '</button>' : '') + '</div>';
      }).join('') || '<div class="vacio">No hay ventas que coincidan.</div>';
      $$('[data-id]', v).forEach(b => b.addEventListener('click', () => {
        const venta = lista.find(x => x.id === b.dataset.id);
        if (modo === 'dividir') modalDividir(venta);
        if (modo === 'cancelar') confirmarCancelacion(venta, pin);
        if (modo === 'verificar') modalVerificar(venta);
      }));
    }
    let espera;
    $('#f-buscar', v).addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pintar, 300); });
    pintar();
  }

  async function modalDividir(venta) {
    // Todo el personal de la tienda: quien descansa también puede llevar parte.
    const [todos, hoy] = await Promise.all([Datos.vendedores(), opcionesVendedoresHoy(true)]), con = new Set(hoy.map(x => x.id));
    const vendedores = todos.filter(x => con.has(x.id)).concat(todos.filter(x => !con.has(x.id)));
    const v = abrirModal(encModal('personas', 'Dividir venta', dinero(venta.monto) + (venta.dcto ? ' · Dcto ' + venta.dcto : '')) +
      '<div class="grupo"><span class="etiqueta">¿Entre quiénes se reparte? <small>Todo el personal de la tienda</small></span>' + (vendedores.length ? '<div id="g-v" class="lista-scroll" style="max-height:300px">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, nota: con.has(x.id) ? '' : 'Sin check in hoy', avatar: x })), { cols: 2, caja: true }) + '</div>' : '<div class="vacio">No hay personal en esta tienda.</div>') + '</div>' +
      '<div class="grupo" id="g-pct"></div>' + colaboraHTML(vendedores, venta.facialistas || []) +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Guardar</button></div>', 'chica');
    if (!vendedores.length) return;
    const antes = (venta.facialistas || []).slice().sort().join(), quien0 = venta.vendedores.map(p => p.id).sort().join();
    let colab = { get: () => (venta.facialistas || []), excluir() {} };
    const getSel = activarOpciones($('#g-v', v), true, pintarPct);
    venta.vendedores.forEach(p => { const b = $('[data-valor="' + p.id + '"]', v); if (b) b.click(); });
    colab = activarColabora(v, vendedores, venta.facialistas || [], () => revisar()); colab.excluir(getSel()); revisar();
    function pintarPct() {
      const sel = getSel(); colab.excluir(sel);
      const base = sel.length ? Math.floor(100 / sel.length) : 0;
      $('#g-pct', v).innerHTML = sel.length < 2 ? '<p class="nota" style="margin:0;color:var(--gris);font-weight:600">Para repartirla, elige al menos dos vendedores.</p>' :
        '<span class="etiqueta">Porcentaje de cada uno <small id="t-suma"></small></span>' + sel.map((id, i) => '<label class="op" style="justify-content:space-between;cursor:default"><span>' + esc(Datos.vendedor(id).nombre) + '</span><span style="display:flex;align-items:center;gap:8px"><input class="campo" style="width:110px;height:48px;text-align:right" inputmode="numeric" data-pct="' + id + '" value="' + (i === sel.length - 1 ? 100 - base * (sel.length - 1) : base) + '">%</span></label>').join('');
      $$('[data-pct]', v).forEach(i => i.addEventListener('input', revisar));
      revisar();
    }
    function revisar() {
      const ins = $$('[data-pct]', v); const suma = ins.reduce((a, i) => a + (Number(i.value) || 0), 0);
      if ($('#t-suma', v)) $('#t-suma', v).textContent = 'Suma: ' + suma + '%';
      // Se guarda el reparto, la colaboración o las dos cosas.
      $('#b-ok', v).disabled = ins.length >= 2 ? suma !== 100 : !(cambioColab() && getSel().slice().sort().join() === quien0);
    }
    function cambioColab() { return colab.get().slice().sort().join() !== antes; }
    $('#b-ok', v).addEventListener('click', () => enviar($('#b-ok', v), async () => {
      const reparto = $$('[data-pct]', v).map(i => ({ id: i.dataset.pct, pct: Number(i.value) })), partes = reparto.length >= 2 && JSON.stringify(reparto) !== JSON.stringify(venta.vendedores.map(p => ({ id: p.id, pct: p.pct })));
      if (partes) await Datos.dividirVenta(venta.id, reparto);
      if (cambioColab()) await Datos.colaboracionVenta(venta.id, colab.get());
      return partes;
    }, (partes) => { cerrarModal(); aviso(partes ? 'Venta dividida' : 'Colaboración guardada'); router(); }));
  }

  function confirmarCancelacion(venta, pin) {
    const v = abrirModal(encModal('ticketx', 'Cancelar venta', dinero(venta.monto) + (venta.dcto ? ' · Dcto ' + venta.dcto : ''), 'background:var(--rojo-bg);color:var(--rojo)') +
      '<div class="grupo"><label class="etiqueta" for="f-mot">Motivo</label><input id="f-mot" class="campo" placeholder="¿Por qué se cancela?"></div>' +
      '<p style="margin:0;font-size:13px;font-weight:600;color:var(--gris)">Si la venta descontó productos del inventario, se regresan.</p>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>No cancelar</button><button class="btn mal" id="b-ok" disabled>Cancelar venta</button></div>', 'chica');
    $('#f-mot', v).addEventListener('input', e => { $('#b-ok', v).disabled = !e.target.value.trim(); });
    $('#b-ok', v).addEventListener('click', () => enviar($('#b-ok', v), () => Datos.cancelarVenta(venta.id, $('#f-mot', v).value.trim(), pin), () => { cerrarModal(); aviso('Venta cancelada'); router(); }));
  }

  function modalVerificar(venta) {
    const v = abrirModal(encModal('camara', 'Verificar venta manual', dinero(venta.monto) + ' · ' + venta.fecha + ' ' + venta.hora) +
      '<div class="grupo">' + campoFoto('foto-ver', 'Toma la foto del ticket de esta venta') + '</div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Después</button><button class="btn pri" id="b-ok" disabled>Verificar</button></div>', 'chica');
    const getFoto = activarFoto(v, 'foto-ver', () => { $('#b-ok', v).disabled = false; });
    $('#b-ok', v).addEventListener('click', () => enviar($('#b-ok', v), () => Datos.verificarVenta(venta.id, getFoto()), () => { cerrarModal(); aviso('Venta verificada'); router(); }));
  }

  // ── VENTANA: Registrar cortesía ────────────────────────────────────────
  async function modalCortesia() {
    const [insumos, vendedores] = await Promise.all([Datos.insumos(), opcionesVendedoresHoy()]);
    const regalos = insumos.filter(n => n.regalo), usados = insumos.filter(n => !n.regalo);
    const lista = (l) => opcionesHTML(l.map(n => typeof n === 'string' ? { valor: n, texto: n } : { valor: n.codigo, texto: n.nombre }), { cols: 1, caja: true });
    const sub = (t) => '<span style="display:block;font-size:14px;font-weight:800;color:var(--gris);padding:8px 2px 6px">' + t + '</span>';
    const v = abrirModal(encModal('regalo', 'Registrar cortesía', '') +
      '<div class="v-cols"><div class="col">' +
      '<div class="grupo"><span class="etiqueta">A nombre de <small>Vendedores con check in hoy</small></span>' + (vendedores.length ? '<div id="g-vend">' + opcionesHTML(vendedores.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><span class="etiqueta">Lo que se dio <span class="contador" id="t-cont">0 seleccionados</span></span><div class="lista-scroll" id="g-ins">' + (insumos.length ? (regalos.length ? sub('Regalos') + lista(regalos) + sub('Insumos usados') : '') + lista(usados) : '<div class="vacio">No hay insumos. En ERPNext, asigna los insumos al grupo <b>Insumos Liverpool</b>.</div>') + '</div></div>' +
      '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Registrar cortesía</button></div>');
    const getVend = vendedores.length ? activarOpciones($('#g-vend', v), false, validar) : () => null;
    const getIns = activarOpciones($('#g-ins', v), true, (sel) => { $('#t-cont', v).textContent = sel.length + (sel.length === 1 ? ' seleccionado' : ' seleccionados'); validar(); });
    function validar() { $('#b-ok', v).disabled = !getVend(); }
    $('#b-ok', v).addEventListener('click', () => enviar($('#b-ok', v), () => Datos.registrarCortesia({ vendedorId: getVend(), insumos: getIns() }), (res) => {
      cerrarModal();
      aviso(res && res.enCola ? 'Cortesía guardada en la tablet · se sube al volver el internet' : (res && res.inventario && res.inventario !== 'descontado' && res.inventario !== 'sin insumos' ? 'Cortesía registrada · ' + res.inventario : 'Cortesía registrada'));
      if (location.hash.startsWith('#/ventas')) router();
    }));
  }

  // ── PANTALLA: Check in ─────────────────────────────────────────────────
  let semanaVista = null;
  async function pantallaCheckin() {
    const ref = semanaVista || Datos.fechaISO();
    const [h, checkins, faltantes] = await Promise.all([Datos.horarioSemana(ref), Datos.checkinsDe(), Datos.salidasFaltantes().catch(() => [])]);
    const marcas = (c) => '<span class="check"' + (c.pendiente ? ' title="Guardado en la tablet, falta subirlo"' : '') + '>' + (c.pendiente ? '↑ ' : '✓ ') + c.hora + (c.salida ? ' – ' + c.salida : '') + '</span>';
    const salieron = checkins.filter(c => c.salida);
    const hoy = Datos.fechaISO();
    // Los demás días de la semana también muestran a qué hora entró y salió cada quien.
    const semana = await Datos.checkinsSemana(h.dias[0].fecha).catch(() => ({}));
    const registroDe = (id, fecha) => (fecha === hoy ? checkins : semana[fecha] || []).find(c => c.vendedorId === id);
    const idxHoy = h.dias.findIndex(d => d.fecha === hoy);
    const esperados = idxHoy >= 0 ? h.filas.filter(f => f.turnos[idxHoy] && f.vendedor.rol !== 'gerente').length : 0;
    const registrados = checkins.length;
    const rango = h.dias[0].num + ' – ' + h.dias[6].num + ' ' + new Date(h.dias[6].fecha + 'T12:00:00').toLocaleDateString('es-MX', { month: 'short' });
    app.innerHTML = encabezado('Check in', Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece" style="overflow-y:auto">' +
      '<div class="fila-sb" style="align-items:center"><div><h2>Horario de la semana</h2><p class="nota">' + esc(rango) + (Datos.fuentePersonal === 'erpnext' ? (h.existe ? ' · ' + ico('candado', 14) + ' Bloqueado' + (h.guardadoPor ? ' · lo definió ' + esc(h.guardadoPor) : '') : ' · aún sin horario') : '') + '</p></div><div style="display:flex;gap:8px">' + (Datos.fuentePersonal === 'erpnext' ? '<button type="button" class="pildora" id="b-horarios" style="border:none;cursor:pointer;background:var(--fondo)"><span style="color:var(--acento-osc)">' + ico('candado', 18) + '</span><span>' + (h.existe ? 'Cambiar horario' : 'Definir horario') + '</span></button>' : '') + '<button class="btn-icono redondo" style="background:var(--fondo);color:var(--acento-osc)" id="b-ant" aria-label="Semana anterior">' + ico('atras', 22, 2.2) + '</button><button class="btn-icono redondo" style="background:var(--fondo);color:var(--acento-osc)" id="b-sig" aria-label="Semana siguiente">' + ico('adelante', 22, 2.2) + '</button></div></div>' +
      '<div class="horario"><span style="font-size:13px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--gris);align-self:end;padding:0 4px 8px">Vendedor</span>' +
      h.dias.map(d => '<span class="dia-cab ' + (d.fecha === hoy ? 'hoy' : '') + '"><b>' + d.nombre + '</b><span>' + d.num + '</span></span>').join('') +
      h.filas.filter(f => f.vendedor.rol !== 'gerente').map(f => '<span class="persona" style="padding:6px 4px">' + avatar(f.vendedor) + '<span class="nom-horario" title="' + esc(f.vendedor.nombre) + '">' + esc(f.vendedor.corto || f.vendedor.nombre) + '</span></span>' +
        f.turnos.map((t, i) => {
          if (!t) { const d = registroDe(f.vendedor.id, h.dias[i].fecha); return '<span class="celda descanso">Descanso' + (d ? marcas(d) : '') + '</span>'; }
          if (t.sinHorario) { const esHoy0 = h.dias[i].fecha === hoy; const chk0 = registroDe(f.vendedor.id, h.dias[i].fecha); return '<span class="celda ' + (esHoy0 ? 'hoy' : '') + '" style="color:var(--gris);min-height:52px" title="Sin horario cargado">' + (chk0 ? marcas(chk0) : '—') + '</span>'; }
          const esHoy = h.dias[i].fecha === hoy;
          const chk = registroDe(f.vendedor.id, h.dias[i].fecha);
          return '<span class="celda ' + (esHoy ? 'hoy' : '') + '">' + t.entrada + '<small>' + t.salida + '</small>' + (chk ? marcas(chk) : '') + '</span>';
        }).join('')).join('') +
      '</div>' + (function () {
        const ger = h.filas.filter(f => f.vendedor.rol === 'gerente');
        if (!ger.length) return '';
        return '<div class="gerentes-linea"><b>Gerentes rotativos:</b>' + ger.map(f => { const chk = checkins.find(c => c.vendedorId === f.vendedor.id); return '<span>' + esc(f.vendedor.corto || f.vendedor.nombre) + (chk ? ' <em>✓ ' + chk.hora + (chk.salida ? ' – ' + chk.salida : '') + '</em>' : '') + '</span>'; }).join('') + '</div>';
      })() + '</section>' +
      '<aside class="lado"><button type="button" class="mosaico primario" id="b-check"><span class="ico" style="width:64px;height:64px">' + ico('rostro', 34, 1.8) + '</span><span><span class="tit" style="font-size:28px">Check in</span><span class="sub" style="display:block">Registra tu llegada</span></span></button>' +
      '<button type="button" class="mosaico" id="b-checkout"><span class="ico" style="width:64px;height:64px">' + ico('salir', 32) + '</span><span><span class="tit" style="font-size:28px">Check out</span><span class="sub" style="display:block">Registra tu salida</span></span></button>' +
      '<div class="panel" style="padding:20px 22px;border-radius:24px;gap:12px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Hoy en la isla</span><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:32px;font-weight:800;color:var(--acento-osc);line-height:1">' + registrados + '</span><span style="font-size:16px;font-weight:700;color:var(--gris)">de ' + esperados + ' registrados' + (salieron.length ? ' · ' + salieron.length + ' ya ' + (salieron.length === 1 ? 'salió' : 'salieron') : '') + '</span></div><div class="barra"><div style="width:' + (esperados ? Math.min(100, registrados / esperados * 100) : 0) + '%"></div></div>' +
      (salieron.length ? '<button type="button" class="btn sec" id="b-salieron" style="flex:none">Ver quién ya salió</button>' : '') + '</div>' +
      (faltantes.length ? '<button type="button" class="accion" id="b-faltan"><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('alerta', 24) + '</span><span><span class="tit">' + faltantes.length + (faltantes.length === 1 ? ' salida sin registrar' : ' salidas sin registrar') + '</span><span class="sub">De días anteriores · autoriza el gerente</span></span></button>' : '') +
      avisoSinConexion() + '</aside></main>';
    activarPendientes();
    if (salieron.length) $('#b-salieron').addEventListener('click', () => modalSalieron(salieron));
    if (faltantes.length) $('#b-faltan').addEventListener('click', () => modalFaltantes(faltantes));
    const mover = (dias) => { const d = new Date(h.dias[0].fecha + 'T12:00:00'); d.setDate(d.getDate() + dias); semanaVista = Datos.fechaISO(d); pantallaCheckin(); };
    $('#b-ant').addEventListener('click', () => mover(-7));
    $('#b-sig').addEventListener('click', () => mover(7));
    $('#b-check').addEventListener('click', () => modalCheckin(h, idxHoy));
    $('#b-checkout').addEventListener('click', () => modalCheckin(h, idxHoy, true));
    const bh = $('#b-horarios');
    if (bh) bh.addEventListener('click', () => pedirClave(h.existe ? 'El horario de esta semana está bloqueado. Escribe tu contraseña para cambiarlo.' : 'Para definir el horario de la semana', () => { semanaEdicion = h.semana; irA('#/horarios'); }));
  }

  // Sin internet el check in sigue con el rostro y se sube solo después.
  function avisoSinConexion() {
    const n = Datos.colaPendiente ? Datos.colaPendiente().length : 0, fuera = Datos.enLinea && !Datos.enLinea();
    if (!n && !fuera) return '';
    return '<button type="button" class="accion" data-pendientes><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('alerta', 24) + '</span><span><span class="tit">' + (fuera ? 'Sin conexión' : n + ' por subir') + '</span><span class="sub">' + (fuera ? 'El check in con rostro sí funciona' + (n ? ' · ' + n + ' por subir' : '') : 'Toca para ver el detalle') + '</span></span></button>';
  }
  function activarPendientes() { $$('[data-pendientes]').forEach(b => b.addEventListener('click', modalPendientes)); }
  function modalPendientes() {
    const lista = Datos.colaPendiente(), nombre = (id) => (Datos.vendedor(id) || {}).nombre || id;
    const que = ({ tipo, datos: d }) => tipo === 'checkin' ? (d.tipo === 'salida' ? 'Salida de ' : 'Llegada de ') + nombre(d.empleado) : tipo === 'venta' ? 'Venta de ' + dinero(d.monto) + (d.dcto ? ' · Dcto ' + d.dcto : '') : 'Cortesía de ' + nombre(d.empleado);
    const v = abrirModal(encModal('reloj', 'Por subir', 'Guardado en esta tablet. Se sube solo cuando hay internet.') +
      '<div class="lista-scroll" style="max-height:380px">' + (lista.length ? lista.map(x => '<div class="op" style="justify-content:space-between;cursor:default;gap:10px"><span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span>' + esc(que(x)) + '</span><span style="font-size:13px;font-weight:600;color:' + (x.error ? 'var(--rojo, #B00020)' : 'var(--gris)') + '">' + esc(fechaLarga(new Date(x.datos.fecha + 'T12:00:00'))) + ' · ' + esc(String(x.datos.hora).slice(0, 5)) + (x.error ? ' · No se aceptó: ' + esc(x.error) : '') + '</span></span>' + (x.rechazado ? '<button type="button" class="chip" data-quitar="' + esc(x.datos.idLocal) + '">Quitar</button>' : '') + '</div>').join('') : '<div class="vacio">Todo está subido.</div>') + '</div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button>' + (lista.length ? '<button type="button" class="btn pri" id="pe-subir">Subir ahora</button>' : '') + '</div>');
    if (lista.length) $('#pe-subir', v).addEventListener('click', async (e) => { e.target.disabled = true; await Datos.procesarCola(true); const n = Datos.pendientesDeSubir(); aviso(n ? (Datos.enLinea() ? 'Quedan ' + n + ' por subir' : 'Todavía no hay internet') : 'Todo quedó subido'); cerrarModal(); router(); });
    $$('[data-quitar]', v).forEach(b => b.addEventListener('click', () => { const x = lista.find(y => y.datos.idLocal === b.dataset.quitar); pedirPinGerente('Quitar: ' + que(x) + '. Ya no se va a registrar.', () => { Datos.quitarDeCola(b.dataset.quitar); aviso('Se quitó de la tablet'); router(); }); }));
  }

  // Quien ya salió no aparece en ventas ni faciales; el gerente puede
  // volver a incluirlo un rato, por si falta registrar algo suyo.
  function modalSalieron(lista) {
    const v = abrirModal(encModal('reloj', 'Ya salieron', 'No aparecen para registrar ventas, cortesías ni faciales') +
      '<div class="lista-scroll" style="max-height:360px">' + lista.map(c => { const p = Datos.vendedor(c.vendedorId) || {}; const inc = Datos.incluidoTrasSalida(c.vendedorId);
        return '<div class="op" style="justify-content:space-between;cursor:default"><span style="display:flex;flex-direction:column;gap:2px"><span>' + esc(p.nombre || c.vendedorId) + '</span><span style="font-size:13px;font-weight:600;color:var(--gris)">' + c.hora + ' – ' + c.salida + '</span></span>' + (inc ? '<span class="chip sel">Incluido</span>' : '<button type="button" class="chip" data-inc="' + esc(c.vendedorId) + '">Incluir 30 min</button>') + '</div>'; }).join('') + '</div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button></div>', 'chica');
    $$('[data-inc]', v).forEach(b => b.addEventListener('click', () => { const id = b.dataset.inc; pedirPinGerente('Incluir a ' + Datos.vendedor(id).nombre + ' aunque ya salió', () => { Datos.incluirTrasSalida(id); aviso(Datos.vendedor(id).nombre + ' aparece en las listas por 30 minutos'); }); }));
  }
  function modalFaltantes(lista) {
    const v = abrirModal(encModal('alerta', 'Salidas sin registrar', 'Pon la hora real en que se fue. Autoriza el gerente.', 'background:var(--ambar-bg);color:var(--ambar)') +
      '<div class="lista-scroll" style="max-height:380px">' + lista.map((x, i) => '<div class="op" style="justify-content:space-between;cursor:default;gap:10px"><span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span>' + esc(x.nombre) + '</span><span style="font-size:13px;font-weight:600;color:var(--gris)">' + esc(fechaLarga(new Date(x.fecha + 'T12:00:00'))) + ' · entró ' + x.entrada + '</span></span><span style="display:flex;gap:8px;align-items:center;flex-shrink:0"><input type="time" class="campo" style="width:130px;height:46px" data-h="' + i + '" aria-label="Hora de salida de ' + esc(x.nombre) + '"><button type="button" class="chip sel" data-g="' + i + '">Guardar</button></span></div>').join('') + '</div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button></div>');
    $$('[data-g]', v).forEach(b => b.addEventListener('click', () => {
      const x = lista[Number(b.dataset.g)], hora = $('[data-h="' + b.dataset.g + '"]', v).value;
      if (!hora) return aviso('Escribe la hora de salida');
      if (hora <= x.entrada) return aviso('La salida debe ser después de la entrada (' + x.entrada + ')');
      pedirPinGerente('Salida de ' + x.nombre + ' a las ' + hora, (pin) => enviar(null, () => Datos.registrarSalidaFaltante({ empleado: x.empleado, fecha: x.fecha, hora, pin }), () => { aviso('Salida registrada'); router(); }));
    }));
  }

  // ── PANTALLA: Editar horario de la semana (gerente o admin) ────────────
  let semanaEdicion = null;
  async function pantallaHorarios() {
    if (!Datos.permiso() || !semanaEdicion) { aviso('Primero escribe la contraseña de gerente'); return irA('#/checkin'); }
    const semana = semanaEdicion;
    const [h, guardado] = await Promise.all([Datos.horarioSemana(semana), Datos.horariosDe(semana)]);
    const turnos = {}; // 'emp:dia' → { entrada, salida } | { descanso: true }
    (guardado.turnos || []).forEach(t => { turnos[t.empleado + ':' + t.dia] = t.descanso ? { descanso: true } : { entrada: t.entrada, salida: t.salida }; });
    const personas = h.filas.map(f => f.vendedor);
    const rango = h.dias[0].num + ' – ' + h.dias[6].num + ' ' + new Date(h.dias[6].fecha + 'T12:00:00').toLocaleDateString('es-MX', { month: 'short' });
    app.innerHTML = encabezado('Horario de la semana', rango + ' · ' + Datos.tienda().nombre, { atras: '#/checkin', derecha: '<button class="btn pri" id="h-guardar" style="flex:none;height:48px">' + ico('candado', 20) + 'Guardar y bloquear</button>' }) +
      '<main class="cuerpo"><section class="panel crece" style="overflow-y:auto">' +
      '<div class="fila-sb" style="align-items:center"><p class="nota" style="margin:0">Toca un día para poner entrada y salida, o marcar descanso. Desbloqueado por ' + esc(Datos.permiso().nombre) + '.</p>' +
      (!guardado.existe && guardado.anterior && guardado.anterior.turnos.length ? '<button type="button" class="pildora" id="h-copiar" style="border:none;cursor:pointer;background:var(--fondo)">' + ico('calendario', 18) + 'Copiar semana del ' + esc(guardado.anterior.semana.slice(8, 10) + '/' + guardado.anterior.semana.slice(5, 7)) + '</button>' : '') + '</div>' +
      '<div class="horario" id="h-grid"></div></section></main>';
    const celda = (p, i) => {
      const t = turnos[p.id + ':' + i];
      if (!t) return '<button type="button" class="celda h-celda" data-p="' + esc(p.id) + '" data-d="' + i + '" style="color:var(--gris)">+</button>';
      if (t.descanso) return '<button type="button" class="celda h-celda descanso" data-p="' + esc(p.id) + '" data-d="' + i + '">Descanso</button>';
      return '<button type="button" class="celda h-celda" data-p="' + esc(p.id) + '" data-d="' + i + '">' + esc(t.entrada) + '<small>' + esc(t.salida) + '</small></button>';
    };
    function pintar() {
      $('#h-grid').innerHTML = '<span style="font-size:13px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--gris);align-self:end;padding:0 4px 8px">Persona</span>' +
        h.dias.map(d => '<span class="dia-cab"><b>' + d.nombre + '</b><span>' + d.num + '</span></span>').join('') +
        personas.map(p => '<span class="persona" style="padding:6px 4px">' + avatar(p) + '<span class="nom-horario" title="' + esc(p.nombre) + '">' + esc(p.corto || p.nombre) + (p.rol === 'gerente' ? ' <small style="color:var(--gris)">(gerente)</small>' : '') + '</span></span>' + h.dias.map((d, i) => celda(p, i)).join('')).join('');
      $$('.h-celda').forEach(b => b.addEventListener('click', () => editarCelda(personas.find(p => p.id === b.dataset.p), Number(b.dataset.d))));
    }
    function editarCelda(p, dia) {
      const horas = []; for (let m = 7 * 60; m <= 23 * 60; m += 30) horas.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
      const t = turnos[p.id + ':' + dia] || {};
      const prev = Object.keys(turnos).filter(k => k.startsWith(p.id + ':')).map(k => turnos[k]).find(x => x.entrada) || { entrada: '11:00', salida: '20:00' };
      const v = abrirModal(encModal('reloj', p.nombre, 'Turno del ' + h.dias[dia].nombre.toLowerCase() + ' ' + h.dias[dia].num) +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="grupo"><label class="etiqueta" for="t-e">Entrada</label><select id="t-e" class="campo">' + horas.map(x => '<option>' + x + '</option>').join('') + '</select></div>' +
        '<div class="grupo"><label class="etiqueta" for="t-s">Salida</label><select id="t-s" class="campo">' + horas.map(x => '<option>' + x + '</option>').join('') + '</select></div></div>' +
        '<div class="grupo"><span class="etiqueta">Aplicar a <small>Puedes elegir varios días</small></span><div id="t-dias">' + opcionesHTML(h.dias.map((d, i) => ({ valor: String(i), texto: d.nombre })), { cols: 7, centro: true }) + '</div></div>' +
        '<div class="v-pie"><button type="button" class="btn sec" id="t-quitar">Quitar</button><button type="button" class="btn sec" id="t-desc">Descanso</button><button type="button" class="btn pri" id="t-ok">' + ico('palomita', 22, 2.6) + 'Poner turno</button></div>', 'chica');
      $('#t-e', v).value = t.entrada || prev.entrada; $('#t-s', v).value = t.salida || prev.salida;
      const getDias = activarOpciones($('#t-dias', v), true, () => {});
      const b0 = $('#t-dias [data-valor="' + dia + '"]', v); if (b0) b0.click();
      const aplicar = (valor) => {
        const ds = getDias(); if (!ds.length) return aviso('Elige al menos un día');
        if (valor && valor.entrada && valor.salida <= valor.entrada) return aviso('La salida debe ser después de la entrada');
        ds.forEach(x => { const k = p.id + ':' + x; if (valor) turnos[k] = valor; else delete turnos[k]; });
        cerrarModal(); pintar();
      };
      $('#t-ok', v).addEventListener('click', () => aplicar({ entrada: $('#t-e', v).value, salida: $('#t-s', v).value }));
      $('#t-desc', v).addEventListener('click', () => aplicar({ descanso: true }));
      $('#t-quitar', v).addEventListener('click', () => aplicar(null));
    }
    pintar();
    const bc = $('#h-copiar');
    if (bc) bc.addEventListener('click', () => { guardado.anterior.turnos.forEach(t => { turnos[t.empleado + ':' + t.dia] = t.descanso ? { descanso: true } : { entrada: t.entrada, salida: t.salida }; }); bc.remove(); pintar(); aviso('Se copió el horario; revísalo y guarda'); });
    $('#h-guardar').addEventListener('click', () => {
      const lista = Object.keys(turnos).map(k => { const [empleado, d] = k.split(':'); const t = turnos[k]; return Object.assign({ empleado, dia: Number(d) }, t); });
      if (!lista.length) return aviso('Pon al menos un turno');
      if (!Datos.permiso()) { aviso('Pasaron más de 15 minutos: vuelve a escribir la contraseña'); return pedirClave('Para guardar el horario', () => $('#h-guardar').click()); }
      enviar($('#h-guardar'), () => Datos.guardarHorarios(semana, lista), (r) => { aviso('Horario guardado y bloqueado · ' + r.turnos + ' turnos'); semanaVista = semana; irA('#/checkin'); });
    });
  }

  // ── VENTANA: Check in con reconocimiento facial ────────────────────────
  // Reconocido → registra solo. Primera vez → registra rostro (con firma de
  // consentimiento) y autoriza un gerente. No reconoce → autoriza un gerente.
  const AVISO_VERSION = 'borrador-2026-12';
  const AVISO_TEXTO = 'Autorizo a Hogar y Spa a tomar y guardar una plantilla de mi rostro únicamente para registrar mi asistencia en el POS Liverpool. La plantilla se guarda cifrada en los sistemas de la empresa, no se comparte con terceros y se elimina cuando deje de trabajar aquí. Puedo pedir su eliminación en cualquier momento a Recursos Humanos.';

  async function modalCheckin(h, idxHoy, esSalida) {
    const personal = idxHoy >= 0 ? h.filas.filter(f => f.turnos[idxHoy]).map(f => f.vendedor) : await Datos.vendedores();
    let flujo = null, cancelado = false, base = [], listo = false, cerrado = false, vuelta = 0;
    // La cámara elegida se recuerda en esta tablet.
    let camara = 'user';
    try { if (localStorage.getItem('posLiverpool.camara') === 'environment') camara = 'environment'; } catch (e) { /* sin almacenamiento */ }
    const v = abrirModal(encModal(esSalida ? 'salir' : 'rostro', esSalida ? 'Check out' : 'Check in', (esSalida ? 'Tu salida' : 'Tu llegada') + ' · mira a la cámara') +
      '<div class="v-cols"><div class="col"><div class="camara grande vertical" style="height:340px"><video id="vid" autoplay playsinline muted></video><span class="marco"></span><button type="button" class="cambiar-cam" id="b-camara" hidden>' + ico('girar', 20) + '<span></span></button></div>' +
      '<div id="estado" style="text-align:center;font-size:20px;font-weight:800;min-height:28px">Preparando cámara…</div></div>' +
      '<div class="sep"></div><div class="col" id="lado"></div></div>');
    const apagar = () => { if (flujo) flujo.getTracks().forEach(t => t.stop()); flujo = null; };
    alCerrarModal = () => { cancelado = true; cerrado = true; apagar(); };
    const verBotonCamara = (ver) => { const b = $('#b-camara', v); if (b) b.hidden = !ver; };
    // Enciende la cámara elegida. Si no hay trasera, regresa a la frontal.
    async function encender() {
      apagar();
      const vid = $('#vid', v);
      let f;
      try { f = await Rostro.abrirCamara(vid, camara); }
      catch (e) {
        if (camara !== 'environment') throw e;
        console.warn('Cámara trasera:', e.name, e.message);
        camara = 'user'; aviso('No se pudo abrir la cámara trasera; se usa la frontal');
        f = await Rostro.abrirCamara(vid, camara);
      }
      if (cerrado) { f.getTracks().forEach(t => t.stop()); return; }
      flujo = f;
      vid.style.transform = camara === 'user' ? 'scaleX(-1)' : 'none'; // solo la frontal va en espejo
      $('#b-camara span', v).textContent = camara === 'user' ? 'Usar trasera' : 'Usar frontal';
      try { localStorage.setItem('posLiverpool.camara', camara); } catch (e) { /* sin almacenamiento */ }
    }
    $('#b-camara', v).addEventListener('click', async () => {
      cancelado = true; vuelta++; verBotonCamara(false); estado('Cambiando de cámara…');
      camara = camara === 'user' ? 'environment' : 'user';
      try { await encender(); if (!cerrado && listo) reconocer(); }
      catch (e) { console.error(e); estado('No se pudo abrir la cámara: revisa los permisos'); verBotonCamara(true); }
    });
    const estado = (t) => { const e = $('#estado', v); if (e) e.textContent = t; };
    const lado = (html) => { const e = $('#lado', v); if (e) e.innerHTML = html; return e; };
    const opcionesSalida = (titulo) => {
      const el = lado('<div class="grupo"><span class="etiqueta">' + esc(titulo) + '</span>' +
        (esSalida ? '' : '<button type="button" class="accion" id="b-primera" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--fondo);color:var(--acento)">' + ico('rostro', 24) + '</span><span><span class="tit">Es mi primera vez</span><span class="sub">Registrar mi rostro · autoriza el gerente</span></span></button>') +
        '<button type="button" class="accion" id="b-manual" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('candado', 24) + '</span><span><span class="tit">No me reconoce</span><span class="sub">Registrar con autorización del gerente</span></span></button>' +
        '<button type="button" class="btn sec" id="b-reintentar" style="flex:none">Intentar otra vez</button></div>');
      if (!esSalida) $('#b-primera', el).addEventListener('click', pasoRegistro);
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
      try { const r = await promesa; aviso(r.repetido ? (r.tipo === 'salida' ? 'Ya tenías salida hoy a las ' : 'Ya tenías check in hoy a las ') + r.hora + ' (no se registró otro)' : mensajeOk(r) + (r.enCola ? ' · se sube al volver el internet' : '')); }
      catch (e) { aviso(e.message); }
      router();
    }

    function pasoManual(preseleccion) {
      cancelado = true; verBotonCamara(false);
      elegirNombre('¿Quién eres?', personal, preseleccion, (empleado) => {
        const foto = flujo ? Rostro.foto($('#vid', v)) : '';
        const nombre = Datos.vendedor(empleado).nombre;
        const entrada = () => pedirPinGerente('Autorizar check in de ' + nombre, (pin) => terminar(
          Datos.registrarCheckin({ empleado, metodo: 'manual', pin, foto }),
          (r) => 'Llegada de ' + nombre + ' registrada a las ' + r.hora + ' (autorizada)'));
        deHoy(empleado).then(reg => {
          if (noToca(reg)) return;
          if (!reg) return entrada();
          confirmarSalida(nombre, reg, () => pedirPinGerente('Autorizar salida de ' + nombre, (pin) => terminar(
            Datos.registrarCheckin({ empleado, metodo: 'manual', tipo: 'salida', pin, foto }),
            (r) => 'Salida de ' + nombre + ' registrada a las ' + r.hora + ' (autorizada)')));
        });
      });
    }

    // ── Salida: quien ya entró hoy confirma antes de registrarla ──
    async function deHoy(empleado) {
      try { return (await Datos.checkinsDe(null, 5000)).find(c => c.vendedorId === empleado) || null; } catch (e) { return null; }
    }
    function avisarCompleto(reg) { cerrarModal(); aviso('Ya registraste tu entrada (' + reg.hora + ') y tu salida (' + reg.salida + ') de hoy'); }
    // Cada botón hace solo lo suyo: si no corresponde, lo explica y no registra.
    function noToca(reg) {
      if (reg && reg.salida) { avisarCompleto(reg); return true; }
      if (!!reg === !!esSalida) return false;
      cerrarModal();
      aviso(reg ? 'Ya registraste tu llegada hoy a las ' + reg.hora + '. Cuando te vayas, usa Check out' : 'No aparece tu llegada de hoy. Primero usa Check in');
      return true;
    }
    function confirmarSalida(nombre, reg, alConfirmar) {
      verBotonCamara(false);
      const el = lado('<div class="grupo" style="align-items:center;text-align:center;padding-top:24px"><span style="font-size:26px;font-weight:800">' + esc(nombre) + '</span><span style="color:var(--gris);font-weight:700">Entraste hoy a las ' + reg.hora + '</span><span style="font-size:20px;font-weight:800;margin-top:10px">¿Registrar tu salida?</span>' +
        '<button type="button" class="btn pri" id="b-salida" style="flex:none;width:100%">' + ico('salir', 22) + 'Sí, ya me voy</button><button type="button" class="btn sec" id="b-quedo" style="flex:none;width:100%">No, sigo en la isla</button></div>');
      // Si nadie contesta, no se registra nada.
      const t = setTimeout(() => { if (el.isConnected && $('#b-salida', el)) { cerrarModal(); aviso('No se registró la salida'); } }, 25000);
      $('#b-salida', el).addEventListener('click', () => { clearTimeout(t); $('#b-salida', el).disabled = true; alConfirmar(); });
      $('#b-quedo', el).addEventListener('click', () => { clearTimeout(t); cerrarModal(); });
    }

    async function pasoRegistro() {
      cancelado = true; verBotonCamara(false);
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
          cancelado = false; const mia = ++vuelta;
          const muestras = await Rostro.capturarMuestras($('#vid', v), 5, (t, n) => { estado(t); const p = $('#prog', v); if (p) p.style.width = (n / 5 * 100) + '%'; }, () => cancelado || mia !== vuelta);
          if (!muestras) { if (!cancelado && mia === vuelta) { verBotonCamara(true); estado('No se pudieron tomar buenas muestras'); opcionesSalida('Revisa la luz e inténtalo de nuevo'); } return; }
          const foto = Rostro.foto($('#vid', v));
          pedirPinGerente('Autorizar el registro del rostro de ' + nombre, (pin) => terminar((async () => {
            await Datos.guardarRostro({ empleado, plantilla: muestras, modelo: Rostro.modelo, firma: imagenFirma, avisoVersion: AVISO_VERSION, pin });
            return Datos.registrarCheckin({ empleado, metodo: 'manual', pin, foto });
          })(), (r) => 'Rostro de ' + nombre + ' registrado · llegada ' + r.hora));
        });
      });
    }

    async function reconocer() {
      cancelado = false; const mia = ++vuelta; verBotonCamara(true);
      lado('<div class="grupo"><span class="etiqueta">' + (camara === 'user' ? 'Párate frente a la tablet' : 'Cámara trasera: apunta a la persona') + '</span><p style="margin:0;font-size:15px;font-weight:600;color:var(--gris)">' + (camara === 'user' ? 'Mira de frente a la cámara, con buena luz y sin cubrebocas ni lentes oscuros. Te reconoce en un par de segundos.' : 'Otra persona sostiene la tablet y centra la cara en el óvalo, con buena luz y sin cubrebocas ni lentes oscuros.') + '</p>' +
        (esSalida ? '' : '<button type="button" class="accion" id="b-primera" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--fondo);color:var(--acento)">' + ico('rostro', 24) + '</span><span><span class="tit">Es mi primera vez</span><span class="sub">Registrar mi rostro · autoriza el gerente</span></span></button>') +
        '<button type="button" class="accion" id="b-manual" style="box-shadow:none;border:2px solid var(--borde)"><span class="ico" style="background:var(--ambar-bg);color:var(--ambar)">' + ico('candado', 24) + '</span><span><span class="tit">No me reconoce</span><span class="sub">Registrar con autorización del gerente</span></span></button></div>');
      if (!esSalida) $('#b-primera', v).addEventListener('click', pasoRegistro);
      $('#b-manual', v).addEventListener('click', () => pasoManual());
      const r = await Rostro.identificar($('#vid', v), base, (t) => { if (mia === vuelta && !cancelado) estado(t); }, () => cancelado || mia !== vuelta);
      if (cancelado || mia !== vuelta || r.estado === 'cancelado') return;
      // Cada intento queda en la bitácora con su foto (para revisar dudas).
      const fotoIntento = Rostro.foto($('#vid', v));
      if (r.estado !== 'sin_registros') Datos.registrarIntento({ resultado: r.estado, empleado: r.estado === 'reconocido' ? r.empleado : null, similitud: r.similitud, foto: fotoIntento, camara });
      if (r.estado === 'reconocido') {
        cancelado = true; verBotonCamara(false);
        const nombre = Datos.vendedor(r.empleado).nombre;
        estado('¡Hola, ' + nombre.split(' ')[0] + '! · parecido ' + Math.round(r.similitud * 100) + '%');
        const foto = fotoIntento;
        const reg = await deHoy(r.empleado);
        if (cerrado) return;
        if (noToca(reg)) return;
        if (reg) return confirmarSalida(nombre, reg, () => cerrarModalDespues(terminar(Datos.registrarCheckin({ empleado: r.empleado, metodo: 'facial', tipo: 'salida', similitud: r.similitud, foto }), (x) => '¡Hasta luego, ' + nombre.split(' ')[0] + '! Salida registrada a las ' + x.hora)));
        lado('<div class="grupo" style="align-items:center;text-align:center;padding-top:40px"><span class="v-ico" style="width:80px;height:80px;background:var(--verde-bg);color:var(--verde)">' + ico('palomita', 40, 3) + '</span><span style="font-size:26px;font-weight:800">' + esc(nombre) + '</span><span style="color:var(--gris);font-weight:700">Registrando tu llegada…</span></div>');
        cerrarModalDespues(terminar(Datos.registrarCheckin({ empleado: r.empleado, metodo: 'facial', similitud: r.similitud, foto }), (x) => '¡Listo, ' + nombre.split(' ')[0] + '! Llegada registrada a las ' + x.hora + ' · parecido ' + Math.round(r.similitud * 100) + '%'));
        return;
      }
      const textos = { sin_registros: 'Aún no hay rostros registrados en esta tienda', dudoso: 'No estoy seguro de quién eres', desconocido: 'No te reconozco', sin_cara: 'No logro verte bien', sin_vida: 'No pude confirmar que eres tú (prueba de vida)' };
      estado((textos[r.estado] || 'No te reconozco') + (r.similitud != null ? ' · parecido ' + Math.round(r.similitud * 100) + '%' : ''));
      if (r.estado === 'dudoso') { pasoManual(); return; }
      opcionesSalida(r.estado === 'sin_registros' && !esSalida ? 'Registra tu rostro la primera vez' : '¿Qué hacemos?');
    }
    function cerrarModalDespues(promesa) { Promise.resolve(promesa).finally(() => cerrarModal()); }

    try {
      await encender();
      estado('Cargando reconocimiento facial…');
      const [, rostros] = await Promise.all([Rostro.cargar(), Datos.rostros()]);
      base = rostros.filter(x => personal.some(p => p.id === x.empleado));
      listo = true;
      if (!cerrado) reconocer();
    } catch (e) {
      console.error(e);
      estado(flujo ? 'No se pudo cargar el reconocimiento facial' : 'No se pudo abrir la cámara: revisa los permisos');
      opcionesSalida('Puedes registrar tu ' + (esSalida ? 'salida' : 'llegada') + ' con autorización del gerente');
      const b = $('#b-primera', v); if (b && !flujo) b.remove();
    }
  }

  // ── PANTALLA: Agenda de faciales (Floww Liverpool) ────────────────────
  // Mientras no hay conexión con Flowww, las citas se agendan aquí y se
  // guardan en ERPNext ("Cita Liverpool").
  let diaFloww = null;
  const estadoDe = (c) => c.estado || (c.realizado ? 'Realizada' : 'Agendada');
  const ESTADO_TXT = { Agendada: 'Pendiente', Realizada: 'Realizado', 'No asistió': 'No asistió', Cancelada: 'Cancelada' };
  async function pantallaFloww() {
    const hoy = Datos.fechaISO();
    const dia = diaFloww || hoy;
    const [h, citas, sinCita] = await Promise.all([Datos.horarioSemana(hoy), Datos.citasDe(dia), Datos.facialesSinCitaDe(dia)]);
    const cuenta = (e) => citas.filter(c => estadoDe(c) === e).length;
    const textoDia = fechaLarga(new Date(dia + 'T12:00:00'));
    const etqs = (c) => [c.servicio ? c.servicio + (c.precio ? ' · ' + dinero(c.precio) : '') : '', c.vendedorId && !c.realizado ? 'Atiende ' + ((Datos.vendedor(c.vendedorId) || {}).nombre || '') : '', c.lugar && !c.realizado ? c.lugar : '', c.dcto ? 'Dcto ' + c.dcto : '', c.facialNum ? 'Facial ' + c.facialNum + (c.facialTotal ? ' de ' + c.facialTotal : '') : '',
      c.realizado ? ((Datos.vendedor(c.realizado.facialistaId) || {}).nombre || '') + (c.realizado.lugar ? ' · ' + c.realizado.lugar : '') : '', c.sesion ? textoPago(c.sesion) : '']
      .filter(Boolean).map(t => '<span class="etq">' + esc(t) + '</span>').join('');
    app.innerHTML = encabezado('Agenda de faciales', 'Floww Liverpool · ' + Datos.tienda().nombre, {
      atras: true,
      derecha: '<div class="dias">' + h.dias.map(d => '<button type="button" class="dia-btn ' + (d.fecha === dia ? 'sel' : '') + '" data-dia="' + d.fecha + '" aria-label="' + esc(d.nombre + ' ' + d.num) + '"><b>' + d.nombre + '</b><span>' + d.num + '</span></button>').join('') + '</div>'
    }) + (Datos.fuentePersonal === 'erpnext' ? '' : bandaPruebas('floww')) +
      '<main class="cuerpo"><section class="panel crece">' +
      '<div class="fila-sb" style="align-items:baseline"><h2>Citas del ' + esc(textoDia) + '</h2><span class="nota">Toca una cita para registrarla o cambiarla</span></div>' +
      '<div class="citas">' + (citas.map(c => { const e = estadoDe(c); return '<div class="cita"><span class="hora">' + esc(c.hora) + '</span><button type="button" class="cita-tarj ' + (e === 'Realizada' ? 'hecha' : (e === 'Agendada' ? '' : 'apagada')) + '" data-cita="' + esc(c.id) + '"><span class="marca"></span><span style="flex-grow:1;min-width:0"><span class="nom">' + esc(c.cliente) + '</span><span class="etqs">' + etqs(c) + '</span></span><span class="estado">' + (e === 'Realizada' ? ico('palomita', 18, 3) : '') + esc(ESTADO_TXT[e] || e) + '</span></button></div>'; }).join('') || '<div class="vacio">No hay citas para este día. Usa “Nueva cita” para agendar.</div>') + '</div>' +
      '</section><aside class="lado">' +
      '<button type="button" class="mosaico primario" id="b-nueva-cita"><span class="ico" style="width:80px;height:80px">' + ico('calendario', 40) + '</span><span><span class="tit" style="font-size:30px">Nueva cita</span><span class="sub" style="display:block">Agenda un facial a un cliente</span></span></button>' +
      '<button type="button" class="mosaico" id="b-sincita" style="min-height:0;flex-direction:row;align-items:center;gap:14px;justify-content:flex-start"><span class="ico" style="width:56px;height:56px">' + ico('facial', 30) + '</span><span><span class="tit" style="font-size:20px">Registrar sesión</span><span class="sub" style="display:block">Con foto del voucher de seguimiento o a mano</span></span></button>' +
      '<button type="button" class="mosaico" id="b-hoja" style="min-height:0;flex-direction:row;align-items:center;gap:14px;justify-content:flex-start"><span class="ico" style="width:56px;height:56px">' + ico('portapapeles', 30) + '</span><span><span class="tit" style="font-size:20px">Hoja de sesiones</span><span class="sub" style="display:block">Lo del día y el total por persona</span></span></button>' +
      '<div class="panel" style="padding:20px 22px;border-radius:24px;gap:14px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Resumen del día</span><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="cifra" style="background:var(--verde-bg)"><span style="color:var(--verde-txt)">Realizadas</span><span style="color:var(--verde-txt)">' + (cuenta('Realizada') + sinCita.filter(c => estadoDe(c) === 'Realizada').length) + '</span></div><div class="cifra"><span style="color:var(--acento-txt)">Pendientes</span><span style="color:var(--acento-txt)">' + cuenta('Agendada') + '</span></div></div><span style="font-size:14px;font-weight:600;color:var(--gris)">Sin cita: ' + sinCita.filter(c => estadoDe(c) === 'Realizada').length + ' · No asistió: ' + cuenta('No asistió') + ' · Canceladas: ' + cuenta('Cancelada') + '</span></div>' +
      '</aside></main>';
    $$('[data-dia]').forEach(b => b.addEventListener('click', () => { diaFloww = b.dataset.dia; pantallaFloww(); }));
    $$('[data-cita]').forEach(b => b.addEventListener('click', () => {
      const c = Datos.cita(b.dataset.cita); if (!c) return;
      const e = estadoDe(c);
      if (e === 'Realizada') return modalDetalleSesion(c);
      modalAccionesCita(c, e);
    }));
    $('#b-nueva-cita').addEventListener('click', () => modalCita(null, dia));
    $('#b-sincita').addEventListener('click', () => modalSesion(null)); $('#b-hoja').addEventListener('click', () => { diaHoja = dia; location.hash = '#/sesiones'; });
  }

  function modalAccionesCita(c, e) {
    const sub = c.hora + ' · ' + fechaLarga(new Date(c.fecha + 'T12:00:00')) + (c.servicio ? ' · ' + c.servicio : '') + (c.precio ? ' · ' + dinero(c.precio) : '');
    const v = abrirModal(encModal('calendario', c.cliente, sub) +
      (c.notas ? '<p style="margin:0;font-weight:600;color:var(--tinta-2)">' + esc(c.notas) + '</p>' : '') +
      '<div style="display:grid;gap:10px">' +
      (e === 'Agendada'
        ? '<button type="button" class="btn ok" data-acc="realizada">' + ico('palomita', 22, 2.6) + 'Registrar sesión realizada</button>' +
          '<button type="button" class="btn sec" data-acc="editar">' + ico('calendario', 22) + 'Cambiar fecha, hora o datos</button>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button type="button" class="btn sec" data-acc="No asistió">No asistió</button><button type="button" class="btn sec" data-acc="Cancelada">Cancelar cita</button></div>'
        : '<p style="margin:0;font-weight:700;color:var(--tinta-2)">Esta cita está marcada como <b>' + esc(ESTADO_TXT[e] || e) + '</b>.</p><button type="button" class="btn pri" data-acc="Agendada">Volver a dejarla pendiente</button><button type="button" class="btn sec" data-acc="editar">' + ico('calendario', 22) + 'Reprogramar</button>') +
      '</div><div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button></div>', 'chica');
    $$('[data-acc]', v).forEach(b => b.addEventListener('click', () => {
      const acc = b.dataset.acc;
      if (acc === 'realizada') return modalSesion(c);
      if (acc === 'editar') return modalCita(c, c.fecha);
      enviar(b, () => siSeEncima(Datos.cambiarEstadoCita(c.id, acc, b.dataset.igual === '1')), (r) => {
        if (r && r.choques) { b.disabled = false; b.dataset.igual = '1'; b.textContent = 'Dejarla pendiente de todos modos'; if (!$('[role="alert"]', v)) b.insertAdjacentHTML('beforebegin', cajaEncimada(r.choques)); return; }
        cerrarModal(); aviso(acc === 'Agendada' ? 'La cita vuelve a estar pendiente' : 'Cita marcada: ' + (ESTADO_TXT[acc] || acc)); router(); });
    }));
  }

  // Explica con qué citas se encima la que se quiere guardar.
  function textoEncimada(choques) {
    return choques.map(x => {
      const n = x.persona ? (Datos.vendedor(x.persona) || {}).nombre || 'Esa persona' : '';
      return '<li>' + (n ? '<b>' + esc(n) + '</b>' + (x.lugar ? ' y <b>' + esc(x.lugar) + '</b>' : '') : '<b>' + esc(x.lugar) + '</b>') + ': de ' + x.hora + ' a ' + x.fin + ' con ' + esc(x.cliente) + '</li>';
    }).join('');
  }
  const cajaEncimada = (choques) => '<div role="alert" style="background:var(--ambar-bg);color:var(--ambar-txt);border-radius:16px;padding:12px 16px;font-weight:600;font-size:15px"><b>Ya hay una cita a esa hora</b><ul style="margin:4px 0 0;padding-left:20px">' + textoEncimada(choques) + '</ul></div>';
  // Guarda; si se encima regresa { choques } en vez de fallar.
  const siSeEncima = (promesa) => promesa.catch(e => { if (e.codigo === 'encimada') return { choques: e.datos.choques }; throw e; });

  // Alta o cambio de una cita.
  async function modalCita(c, fechaInicial) {
    let servicios = [], personal = [], lugares = [];
    try { [servicios, personal, lugares] = await Promise.all([Datos.serviciosAgenda(), Datos.vendedores(), Datos.lugares()]); } catch (e) { aviso('No se pudo leer el catálogo: ' + e.message); }
    const grupos = {}; servicios.forEach(s => { (grupos[s.grupo || 'Servicios'] = grupos[s.grupo || 'Servicios'] || []).push(s); });
    const horas = []; for (let m = 9 * 60; m <= 21 * 60; m += 15) horas.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
    const horaSel = c ? c.hora : '';
    const v = abrirModal(encModal('calendario', c ? 'Cambiar cita' : 'Nueva cita', c ? c.cliente : 'Agenda un facial en ' + Datos.tienda().nombre) +
      '<form id="f-cita" class="v-cols"><div class="col">' +
      '<div class="grupo"><label class="etiqueta" for="ci-cli">Nombre del cliente</label><input id="ci-cli" class="campo" required maxlength="120" autocomplete="off" placeholder="Nombre completo"></div>' +
      '<div style="display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:10px"><div class="grupo"><label class="etiqueta" for="ci-vend">Quién atiende <small>Opcional</small></label><select id="ci-vend" class="campo"><option value="">Sin asignar</option>' + personal.map(p => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + (p.rol === 'gerente' ? ' (gerente)' : '') + '</option>').join('') + '</select></div>' +
      '<div class="grupo"><label class="etiqueta" for="ci-lug">Cabina o silla</label><select id="ci-lug" class="campo"><option value="">Sin asignar</option>' + lugares.map(l => '<option>' + esc(l) + '</option>').join('') + '</select></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="grupo"><label class="etiqueta" for="ci-fecha">Fecha</label><input id="ci-fecha" class="campo" type="date" required></div>' +
      '<div class="grupo"><label class="etiqueta" for="ci-hora">Hora</label><select id="ci-hora" class="campo" required><option value="">Elige…</option>' + horas.map(x => '<option' + (x === horaSel ? ' selected' : '') + '>' + x + '</option>').join('') + (horaSel && !horas.includes(horaSel) ? '<option selected>' + esc(horaSel) + '</option>' : '') + '</select></div></div>' +
      '<div id="ci-dia" style="font-size:14px;font-weight:600;color:var(--gris)"></div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><label class="etiqueta" for="ci-srv">Servicio o paquete <span class="precio-cita" id="ci-precio"></span></label><select id="ci-srv" class="campo"><option value="">Elige el servicio…</option>' +
        Object.keys(grupos).map(g => '<optgroup label="' + esc(g) + '">' + grupos[g].map(s => '<option value="' + esc(s.codigo) + '">' + esc(s.nombre) + (s.precio ? ' — ' + dinero(s.precio) : '') + '</option>').join('') + '</optgroup>').join('') +
        (c && c.servicio && !servicios.some(s => s.codigo === c.servicioCodigo) ? '<option value="' + esc(c.servicioCodigo || '') + '" selected>' + esc(c.servicio) + '</option>' : '') + '</select></div>' +
      '<div class="grupo"><span class="etiqueta">Paquete <small>Si ya lo compró</small></span><div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px"><input id="ci-dcto" class="campo" inputmode="numeric" maxlength="30" placeholder="Dcto" aria-label="Número de documento de la venta"><input id="ci-num" class="campo" inputmode="numeric" maxlength="2" placeholder="Facial #" aria-label="Número de facial"><input id="ci-tot" class="campo" inputmode="numeric" maxlength="2" placeholder="De" aria-label="Total de faciales"></div></div>' +
      '<div class="grupo"><label class="etiqueta" for="ci-notas">Notas <small>Opcional</small></label><input id="ci-notas" class="campo" maxlength="500" autocomplete="off"></div>' +
      '</div></form><div id="ci-choque"></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button type="submit" form="f-cita" class="btn pri" id="ci-ok">' + ico('palomita', 22, 2.6) + (c ? 'Guardar cambios' : 'Agendar cita') + '</button></div>');
    const val = { 'ci-cli': c && c.cliente, 'ci-vend': c && c.vendedorId, 'ci-lug': c && c.lugar, 'ci-fecha': (c && c.fecha) || fechaInicial || Datos.fechaISO(), 'ci-srv': c && c.servicioCodigo, 'ci-dcto': c && c.dcto, 'ci-num': c && c.facialNum, 'ci-tot': c && c.facialTotal, 'ci-notas': c && c.notas };
    Object.keys(val).forEach(k => { if (val[k] != null) $('#' + k, v).value = val[k]; });
    $('#ci-fecha', v).min = Datos.fechaISO();
    const verPrecio = () => { const s = servicios.find(x => x.codigo === $('#ci-srv', v).value); $('#ci-precio', v).textContent = s && s.precio ? dinero(s.precio) : ''; };
    $('#ci-srv', v).addEventListener('change', verPrecio); verPrecio();
    // Otras citas a esa hora, aunque nadie tenga persona ni cabina asignada.
    let vuelta = 0;
    async function verDia() {
      const mia = ++vuelta, f = $('#ci-fecha', v).value, hr = $('#ci-hora', v).value, el = $('#ci-dia', v); el.textContent = '';
      if (!f || !hr) return;
      let l; try { l = await Datos.citasDe(f); } catch (e) { return; }
      if (mia !== vuelta) return;
      l = l.filter(x => (!c || x.id !== c.id) && ['Agendada', 'Realizada'].includes(estadoDe(x)) && x.hora <= hr && hr < (x.fin || x.hora + ':'));
      if (l.length) el.textContent = 'A las ' + hr + ' ya hay: ' + l.map(x => { const q = x.realizado ? x.realizado.facialistaId : x.vendedorId; return x.cliente + ' (' + [q ? (Datos.vendedor(q) || {}).nombre : 'sin asignar', x.lugar].filter(Boolean).join(', ') + ')'; }).join(' · ');
    }
    $('#ci-fecha', v).addEventListener('change', verDia); $('#ci-hora', v).addEventListener('change', verDia); verDia();
    // Si cambian los datos, se vuelve a revisar si se encima.
    let igual = false; const textoOk = $('#ci-ok', v).innerHTML;
    $('#f-cita', v).addEventListener('change', () => { if (igual) { igual = false; $('#ci-choque', v).innerHTML = ''; $('#ci-ok', v).innerHTML = textoOk; } });
    $('#f-cita', v).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const srv = servicios.find(x => x.codigo === $('#ci-srv', v).value);
      const datos = { id: c ? c.id : undefined, cliente: $('#ci-cli', v).value.trim(), vendedor: $('#ci-vend', v).value || null, lugar: $('#ci-lug', v).value, aceptarEncimada: igual, fecha: $('#ci-fecha', v).value, hora: $('#ci-hora', v).value,
        servicioCodigo: $('#ci-srv', v).value, servicio: srv ? srv.nombre : (c && !c.servicioCodigo ? c.servicio : ''), precio: srv ? srv.precio : null, dcto: $('#ci-dcto', v).value.trim(), facialNum: $('#ci-num', v).value.trim(), facialTotal: $('#ci-tot', v).value.trim(), notas: $('#ci-notas', v).value.trim() };
      if (!datos.cliente || !datos.fecha || !datos.hora) return aviso('Faltan cliente, fecha u hora');
      enviar($('#ci-ok', v), () => siSeEncima(Datos.guardarCita(datos)), (r) => {
        if (r && r.choques) { igual = true; $('#ci-choque', v).innerHTML = cajaEncimada(r.choques); $('#ci-ok', v).disabled = false; $('#ci-ok', v).textContent = c ? 'Guardar de todos modos' : 'Agendar de todos modos'; return; }
        cerrarModal();
        const enSemana = $$('[data-dia]').some(b => b.dataset.dia === datos.fecha);
        if (enSemana) diaFloww = datos.fecha;
        aviso((c ? 'Cita actualizada' : 'Cita agendada') + ' · ' + fechaLarga(new Date(datos.fecha + 'T12:00:00')) + ' ' + datos.hora);
        router();
      });
    });
  }

  // ── Sesiones: registrar, corregir y hoja del día ──────────────────────
  // Se paga $1 por minuto a quien la da; regalo y cortesía van en $0. El
  // cálculo que vale es el del servidor (citas.js).
  const TIPOS_SESION = ['Pagada', 'Regalo', 'Cortesía'];
  const pesos = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX');
  const textoPago = (s) => (!s.tipo ? 'Falta completar' : s.tipo !== 'Pagada' ? s.tipo : (s.minutos ? s.minutos + ' min · ' : '') + pesos(s.pago));
  const cajaAviso = (t) => '<div role="alert" style="background:var(--ambar-bg);color:var(--ambar-txt);border-radius:16px;padding:12px 16px;font-weight:600;font-size:15px">' + t + '</div>';

  async function modalSesion(c, corregir, previa) {
    const otroDia = !!c && c.fecha !== Datos.fechaISO();
    let gente = [], lugares = [], servicios = [];
    try { [gente, lugares, servicios] = await Promise.all([corregir || otroDia ? Datos.vendedores() : opcionesVendedoresHoy(), Datos.lugares(), Datos.serviciosAgenda()]); } catch (e) { aviso('No se pudo leer el catálogo: ' + e.message); }
    const s = (corregir && c.sesion) || {}, r = (corregir && c.realizado) || {};
    const srvs = servicios.slice(); if (c && c.servicio && !srvs.some(x => x.codigo === c.servicioCodigo)) srvs.unshift({ codigo: c.servicioCodigo || '', nombre: c.servicio, minutos: null, suelto: true });
    const v = abrirModal(encModal('facial', corregir ? 'Corregir sesión' : 'Registrar sesión', c ? c.cliente + ' · ' + c.hora + (otroDia ? ' del ' + fechaLarga(new Date(c.fecha + 'T12:00:00')) : '') : 'Con foto del voucher de seguimiento o a mano').replace('<button class="cerrar"', (corregir ? '' : '<label class="btn pri foto-tarjeta">' + ico('camara', 22) + '<span id="s-ftxt">Foto del voucher de seguimiento</span><input type="file" accept="image/*" capture="environment" hidden id="s-foto"></label>') + '<button class="cerrar"') +
      '<div class="v-cols"><div class="col">' +
      (c && !corregir ? '' : '<div class="grupo"><label class="etiqueta" for="s-cli">Cliente</label><input id="s-cli" class="campo" maxlength="120" autocomplete="off" placeholder="Nombre completo"></div>') +
      '<div class="grupo"><span class="etiqueta">Tipo de sesión</span><div id="s-tipo">' + opcionesHTML(TIPOS_SESION.map(t => ({ valor: t, texto: t })), { cols: 3, centro: true }) + '</div></div>' +
      '<div class="grupo"><span class="etiqueta">Ticket <small id="s-opc"></small>' + '</span>' +
      '<div style="display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:10px"><input id="s-dcto" class="campo" inputmode="numeric" maxlength="30" placeholder="Dcto" aria-label="Dcto del ticket"><input id="s-num" class="campo" inputmode="numeric" maxlength="2" placeholder="Sesión" aria-label="Número de sesión"><input id="s-tot" class="campo" inputmode="numeric" maxlength="2" placeholder="De" aria-label="Total de sesiones"></div><span id="s-info" style="font-size:14px;font-weight:600;color:var(--gris)"></span></div>' +
      '<div class="grupo"><label class="etiqueta" for="s-srv">Servicio <span class="precio-cita" id="s-pago"></span></label><select id="s-srv" class="campo"><option value="-">Elige el servicio…</option>' + srvs.map(x => '<option value="' + esc(x.codigo) + '">' + esc(x.nombre) + (x.minutos ? ' · ' + x.minutos + ' min' : '') + '</option>').join('') + '</select></div>' +
      '<div class="grupo" id="s-ming" hidden><span class="etiqueta">¿Cuánto duró?</span><div id="s-min">' + opcionesHTML([30, 50, 60].map(m => ({ valor: String(m), texto: m + ' min' })), { cols: 3, centro: true }) + '</div></div>' +
      '</div><div class="sep"></div><div class="col">' +
      '<div class="grupo"><span class="etiqueta">¿Quién dio la sesión? <small>' + (corregir || otroDia ? 'Personal de la tienda' : 'Con check in hoy') + '</small></span>' + (gente.length ? '<div id="s-quien" class="lista-scroll" style="max-height:290px">' + opcionesHTML(gente.map(x => ({ valor: x.id, texto: x.nombre, avatar: x })), { cols: 2 }) + '</div>' : sinCheckinHTML()) + '</div>' +
      '<div class="grupo"><span class="etiqueta">Cabina o silla</span><div id="s-lug">' + opcionesHTML(lugares.map(l => ({ valor: l, texto: l })), { cols: 2, centro: true }) + '</div></div>' +
      (corregir ? '<div class="grupo"><label class="etiqueta" for="s-mot">Motivo de la corrección</label><input id="s-mot" class="campo" maxlength="200" autocomplete="off" placeholder="¿Qué estaba mal?"></div>' : '') +
      '</div></div><div id="s-aviso"></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button type="button" class="btn pri" id="s-ok" disabled>' + (corregir ? 'Guardar con PIN del gerente' : 'Siguiente: firma del cliente') + '</button></div>');
    const E = (id) => $('#' + id, v), texto = (id) => (E(id) ? E(id).value.trim() : ''), okTxt = E('s-ok').textContent;
    let foto = '', pideMin = false, razones = null, autoNum = '', autoTot = '';
    const getT = activarOpciones(E('s-tipo'), false, () => { tipo(); cambio(); }), getQ = gente.length ? activarOpciones(E('s-quien'), false, cambio) : () => null, getL = activarOpciones(E('s-lug'), false, cambio), getM = activarOpciones(E('s-min'), false, cambio);
    const elegir = (id, x) => { const b = x && E(id) && $$('[data-valor]', E(id)).find(y => y.dataset.valor === String(x)); if (b) b.click(); };
    const srv = () => srvs.find(x => x.codigo === E('s-srv').value && E('s-srv').value !== '-');
    const minutos = () => { const x = srv(); return x ? x.minutos || Number(getM()) || null : null; };
    function tipo() { E('s-opc').textContent = getT() === 'Pagada' ? '' : 'Opcional'; }
    function verMin() { const x = srv(); pideMin = !!x && !x.minutos; E('s-ming').hidden = !pideMin; }
    function cambio() {
      if (razones) { razones = null; E('s-aviso').innerHTML = ''; E('s-ok').textContent = okTxt; }
      const m = minutos(), pagada = getT() === 'Pagada';
      E('s-pago').textContent = m && getT() ? (pagada ? 'Pago: ' + pesos(m) : 'No se paga') : '';
      E('s-ok').disabled = !(getT() && getQ() && getL() && srv() && m && (c && !corregir || texto('s-cli')) && (!pagada || (/\d/.test(texto('s-dcto')) && texto('s-num') && texto('s-tot'))) && (!corregir || texto('s-mot').length > 2));
    }
    // Al poner el Dcto dice qué trae el ticket y propone la sesión que sigue.
    let espera, vuelta = 0;
    function buscar() {
      clearTimeout(espera); const dcto = texto('s-dcto'), yo = ++vuelta; E('s-info').textContent = ''; if (dcto.replace(/\D/g, '').length < 3) return;
      espera = setTimeout(async () => {
        let p; try { p = await Datos.paqueteDe(dcto, c && c.id); } catch (e) { return; } if (yo !== vuelta) return;
        const dadas = [...new Set(p.sesiones.map(x => x.num).filter(Boolean))].sort((a, b) => a - b);
        E('s-info').textContent = (p.ticket ? (p.ticket.incluidas != null ? 'El ticket trae ' + p.ticket.incluidas + (p.ticket.incluidas === 1 ? ' sesión' : ' sesiones') : 'Ticket registrado') : 'Ese Dcto no está registrado en el POS; revisa el número') + (dadas.length ? ' · ya se dieron: ' + dadas.join(', ') : p.ticket ? ' · ninguna dada' : '');
        if (corregir) return;
        if (p.siguiente && (!texto('s-num') || texto('s-num') === autoNum)) E('s-num').value = autoNum = String(p.siguiente);
        if (p.total && (!texto('s-tot') || texto('s-tot') === autoTot)) E('s-tot').value = autoTot = String(p.total);
        cambio();
      }, 400);
    }
    E('s-dcto').addEventListener('input', buscar); E('s-srv').addEventListener('change', () => { verMin(); cambio(); });
    $$('input.campo', v).forEach(i => i.addEventListener('input', cambio));
    // La foto del voucher de seguimiento (o del ticket) llena lo que se pueda leer; la
    // persona revisa y el cliente firma igual en la tablet.
    const decir = (t) => { if (!razones) E('s-aviso').innerHTML = t ? cajaAviso(t) : ''; };
    async function usarFoto(f) {
      decir(''); E('s-ftxt').textContent = 'Leyendo…'; foto = f;
      const x = await Datos.leerTarjeta(f); if (!v.isConnected || foto !== f) return;
      E('s-ftxt').textContent = 'Repetir foto';
      if (!x.ok) return decir('No se pudo leer la foto (' + esc(x.error || 'error') + '). Captura los datos a mano; la foto se guarda de todos modos.');
      if (x.que === 'otro') { foto = ''; return decir('La foto no parece un voucher de seguimiento ni un ticket. Tómala otra vez o captura los datos a mano.'); }
      if (!c && x.dcto) { // si ese cliente tiene cita hoy, se cierra esa cita
        const cita = await Datos.citasDe().then(l => l.find(y => estadoDe(y) === 'Agendada' && mismoDcto(y.dcto, x.dcto)), () => null);
        if (!v.isConnected || foto !== f) return;
        if (cita) { cerrarModal(); return modalSesion(cita, false, { x, foto: f }); }
      }
      llenar(x);
    }
    const mismoDcto = (a, b) => { const n = (t) => String(t || '').split(/\D+/).map(y => y.replace(/^0+/, '')).filter(Boolean), q = n(b); return n(a).some(y => q.includes(y)); };
    function llenar(x) {
      const dudas = [], sin = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (E('s-cli') && x.cliente) E('s-cli').value = x.cliente;
      if (c && c.dcto && x.dcto && !mismoDcto(c.dcto, x.dcto)) dudas.push('La cita dice Dcto ' + esc(c.dcto) + ' y el voucher ' + esc(x.dcto) + '.');
      if (x.dcto) E('s-dcto').value = x.dcto;
      if (x.total) E('s-tot').value = x.total;
      if (x.numero) E('s-num').value = x.numero;
      if (x.servicio && srvs.some(y => y.codigo === x.servicio)) { E('s-srv').value = x.servicio; verMin(); }
      else if (x.servicioLeido && !srv()) dudas.push('Elige el servicio: la foto dice "' + esc(x.servicioLeido) + '".');
      if (pideMin && x.minutos) elegir('s-min', x.minutos);
      const s1 = srv(); if (s1 && s1.minutos && x.minutos && s1.minutos !== x.minutos) dudas.push('El voucher marca ' + x.minutos + ' minutos y el servicio es de ' + s1.minutos + '.');
      const lug = x.lugar ? lugares.filter(l => sin(l).includes(x.lugar)) : []; if (lug.length === 1) elegir('s-lug', lug[0]);
      if (x.facialista) { const w = sin(x.facialista).split(/\s+/).filter(y => y.length > 2), q = gente.filter(g => w.length && w.every(y => sin(g.nombre).split(' ').some(z => z.startsWith(y)))); if (q.length === 1 && !getQ()) elegir('s-quien', q[0].id); }
      if (x.terminada) dudas.push('Según el voucher ya se dieron todas las sesiones del paquete.');
      if (x.dudas) dudas.push(esc(x.dudas.replace(/\.?$/, '.')));
      cambio(); decir('<b>Revisa los datos leídos de la foto.</b> ' + dudas.join(' ')); if (x.dcto) buscar();
    }
    if (E('s-foto')) E('s-foto').addEventListener('change', () => {
      const f = E('s-foto').files[0]; if (!f) return; const l = new FileReader(); E('s-foto').value = '';
      l.onload = async () => { let r; try { r = await reducirFoto(l.result, 1600); } catch (e) { return decir('Esa foto no se pudo abrir. Tómala otra vez.'); } usarFoto(r); };
      l.readAsDataURL(f);
    });
    // Lo que ya se sabe viene puesto.
    elegir('s-tipo', s.tipo || 'Pagada'); elegir('s-quien', r.facialistaId || (c && c.vendedorId)); elegir('s-lug', r.lugar || (c && c.lugar));
    if (c) { if (E('s-cli')) E('s-cli').value = c.cliente; E('s-dcto').value = c.dcto || ''; E('s-num').value = c.facialNum || ''; E('s-tot').value = c.facialTotal || ''; if (c.servicio) E('s-srv').value = c.servicioCodigo || ''; verMin(); if (pideMin) elegir('s-min', s.minutos); if (c.dcto) buscar(); }
    cambio();
    if (previa) { foto = previa.foto; E('s-ftxt').textContent = 'Repetir foto'; llenar(previa.x); }
    const datos = () => ({ cliente: E('s-cli') ? texto('s-cli') : c.cliente, tipo: getT(), facialista: getQ(), lugar: getL(), servicioCodigo: srv().codigo, minutos: minutos(), dcto: texto('s-dcto'), facialNum: texto('s-num'), facialTotal: texto('s-tot') });
    E('s-ok').addEventListener('click', () => {
      const x = datos();
      if (corregir) { const motivo = texto('s-mot'); return pedirPinGerente('Corregir la sesión de ' + x.cliente, (pin) => guardarConPin(() => Datos.corregirSesion(c.id, Object.assign({ pin, motivo }, x)), (q) => 'Sesión corregida' + (q.aviso ? ' · ' + q.aviso : ' · pago ' + pesos(q.pago)))); }
      if (razones) return pedirPinGerente(razones.join(' '), (pin) => modalFirmaSesion(c, x, foto, pin));
      enviar(E('s-ok'), () => Datos.revisarSesion(c && c.id, x), (q) => {
        if (!q.razones.length) return modalFirmaSesion(c, Object.assign(x, { minutos: q.minutos }), foto, null);
        razones = q.razones; E('s-ok').disabled = false; E('s-ok').textContent = 'Autorizar con PIN del gerente';
        E('s-aviso').innerHTML = cajaAviso('<b>Revisa antes de seguir</b><ul style="margin:4px 0 0;padding-left:20px">' + razones.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>');
      });
    });
  }
  async function guardarConPin(fn, msj) { try { const q = await fn(); aviso(msj(q)); } catch (e) { aviso(e.message); } router(); }

  // Segundo paso: el cliente ve qué recibió y firma.
  function modalFirmaSesion(c, x, foto, pin) {
    const srv = (c && c.servicioCodigo === x.servicioCodigo && c.servicio) || '', quien = (Datos.vendedor(x.facialista) || {}).nombre || '', id = Datos.idLocal ? Datos.idLocal('SC') : '';
    const v = abrirModal(encModal('palomita', 'Firma del cliente', x.cliente, 'background:var(--verde-bg);color:var(--verde)') +
      '<p style="margin:0;font-size:18px;font-weight:700;color:var(--tinta-2);line-height:1.45">Recibí mi sesión' + (x.facialNum ? ' <b>' + esc(x.facialNum) + (x.facialTotal ? ' de ' + esc(x.facialTotal) : '') + '</b>' : '') + (srv ? ' de <b>' + esc(srv) + '</b>' : '') + ', de <b>' + x.minutos + ' minutos</b>, con <b>' + esc(quien) + '</b>' + (x.dcto ? '. Ticket ' + esc(x.dcto) : '') + '.</p>' +
      '<div class="grupo"><span class="etiqueta">Firme aquí <button type="button" class="chip" id="b-borrar">Borrar</button></span><div class="firma" style="min-height:260px"><canvas></canvas><span class="guia">Firme aquí con el dedo</span><span class="linea"></span></div></div>' +
      '<div class="grupo"><label class="etiqueta" for="s-com">Comentario <small>Opcional</small></label><input id="s-com" class="campo" maxlength="300" autocomplete="off"></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button type="button" class="btn ok" id="b-ok" disabled>' + ico('palomita', 22, 2.6) + 'Registrar sesión</button></div>');
    const firma = activarFirma($('.firma', v), () => { $('#b-ok', v).disabled = !firma.tieneFirma(); });
    $('#b-borrar', v).addEventListener('click', () => firma.borrar());
    $('#b-ok', v).addEventListener('click', (ev) => enviar(ev.currentTarget, () => Datos.registrarSesion(c && c.id, Object.assign({ idLocal: id, firma: firma.imagen(), comentario: $('#s-com', v).value.trim(), foto: foto || undefined, pin: pin || undefined }, x)),
      (q) => { cerrarModal(); aviso('Sesión registrada' + (q && q.pago ? ' · ' + pesos(q.pago) + ' para ' + quien : x.tipo !== 'Pagada' ? ' como ' + x.tipo.toLowerCase() : '') + (q && q.aviso ? ' · ' + q.aviso : '')); router(); }));
  }

  function modalDetalleSesion(c) {
    const s = c.sesion || {}, r = c.realizado || {}, dato = (t, x) => (x ? '<div class="fila-sb" style="padding:8px 0;border-bottom:1px solid var(--linea)"><span style="color:var(--gris);font-weight:700">' + t + '</span><span style="font-weight:800;text-align:right">' + esc(x) + '</span></div>' : '');
    const puede = Datos.fuentePersonal === 'erpnext';
    const v = abrirModal(encModal('facial', c.cliente, 'Sesión del ' + fechaLarga(new Date(c.fecha + 'T12:00:00')) + (r.hora ? ' · ' + String(r.hora).slice(0, 5) : '')) +
      (puede && !s.tipo ? cajaAviso('Se registró antes de este control. Corrígela para completar tipo y minutos.') : puede && s.tipo === 'Pagada' && !s.firmada ? cajaAviso('No se paga: no tiene la firma del cliente.') : '') +
      '<div>' + dato('La dio', (Datos.vendedor(r.facialistaId) || {}).nombre || r.facialistaId) + dato('Servicio', c.servicio) + dato('Dcto', c.dcto) + dato('Sesión', c.facialNum ? c.facialNum + (c.facialTotal ? ' de ' + c.facialTotal : '') : '') + dato('Lugar', r.lugar) + dato('Tipo', s.tipo) + dato('Minutos', s.minutos) + dato('Pago', s.tipo ? pesos(s.pago) : '') + dato('Firma del cliente', s.tipo ? (s.firmada ? 'Sí' : 'No') : '') + dato('Autorizó', s.autorizo) + dato('Comentario', c.notas) + '</div>' +
      (s.historial ? '<p style="margin:0;font-size:13.5px;font-weight:600;color:var(--gris);white-space:pre-line;max-height:7em;overflow-y:auto">' + esc(s.historial) + '</p>' : '') +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button>' + (puede ? '<button type="button" class="btn sec" id="d-anular">Anular</button><button type="button" class="btn pri" id="d-corregir">Corregir</button>' : '') + '</div>', 'chica');
    if (!puede) return;
    $('#d-corregir', v).addEventListener('click', () => modalSesion(c, true));
    $('#d-anular', v).addEventListener('click', () => {
      const w = abrirModal(encModal('basura', 'Anular sesión', c.cliente + (s.pago ? ' · se quita el pago de ' + pesos(s.pago) : ''), 'background:var(--rojo-bg);color:var(--rojo)') + '<div class="grupo"><label class="etiqueta" for="n-mot">Motivo</label><input id="n-mot" class="campo" maxlength="200" autocomplete="off" placeholder="¿Por qué se anula?"></div><div class="v-pie"><button type="button" class="btn sec" data-cerrar>No anular</button><button type="button" class="btn mal" id="n-ok" disabled>Anular con PIN</button></div>', 'chica');
      $('#n-mot', w).addEventListener('input', (e) => { $('#n-ok', w).disabled = e.target.value.trim().length < 3; });
      $('#n-ok', w).addEventListener('click', () => { const motivo = $('#n-mot', w).value.trim(); pedirPinGerente('Anular la sesión de ' + c.cliente, (pin) => guardarConPin(() => Datos.anularSesion(c.id, { pin, motivo }), () => 'Sesión anulada')); });
    });
  }

  // ── PANTALLA: Hoja de sesiones (como la hoja de papel) ────────────────
  let diaHoja = null;
  async function pantallaSesiones() {
    const hoy = Datos.fechaISO(), dia = diaHoja || hoy, mover = (n) => { const x = new Date(dia + 'T12:00:00'); x.setDate(x.getDate() + n); return Datos.fechaISO(x); };
    const [a, b] = await Promise.all([Datos.citasDe(dia), Datos.facialesSinCitaDe(dia)]);
    const l = a.concat(b).filter(c => estadoDe(c) === 'Realizada').sort((x, y) => String((x.realizado || {}).hora || x.hora).localeCompare(String((y.realizado || {}).hora || y.hora)));
    const quien = (c) => (Datos.vendedor((c.realizado || {}).facialistaId) || {}).nombre || 'Sin persona', S = (c) => c.sesion || {}, tot = new Map(); let total = 0; const cuantas = { 30: 0, 50: 0, 60: 0, otras: 0 }, gratis = l.filter(c => ['Regalo', 'Cortesía'].includes(S(c).tipo)).length;
    l.forEach(c => { const p = Number(S(c).pago) || 0; tot.set(quien(c), (tot.get(quien(c)) || 0) + p); total += p; if (p) cuantas[S(c).minutos in cuantas ? S(c).minutos : 'otras']++; });
    const cols = 'grid-template-columns:minmax(0,1.6fr) .8fr .7fr 1fr .7fr .9fr minmax(0,1.3fr)';
    app.innerHTML = encabezado('Hoja de sesiones', Datos.tienda().nombre, { atras: '#/floww', derecha: '<div style="display:flex;align-items:center;gap:10px"><button type="button" class="btn sec" id="h-menos" style="flex:none;width:52px;height:48px" aria-label="Día anterior">' + ico('atras', 22) + '</button><b style="font-size:17px">' + esc(fechaLarga(new Date(dia + 'T12:00:00'))) + '</b><button type="button" class="btn sec" id="h-mas" style="flex:none;width:52px;height:48px" aria-label="Día siguiente"' + (dia >= hoy ? ' disabled' : '') + '>' + ico('adelante', 22) + '</button></div>' }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece"><div class="fila-sb" style="align-items:baseline"><h2>Sesiones realizadas</h2><span class="nota">Toca una para verla o corregirla</span></div>' +
      '<div class="tabla"><div class="cab" style="' + cols + '"><span>Quién la dio</span><span>Dcto</span><span>Sesión</span><span>Lugar</span><span class="der">Min</span><span class="der">Pago</span><span>Cliente</span></div>' +
      (l.map(c => '<button type="button" class="fila" data-ses="' + esc(c.id) + '" style="' + cols + ';background:none;border-width:0 0 1px;text-align:left;font-family:inherit;color:inherit;cursor:pointer"><span>' + esc(quien(c)) + '</span><span>' + esc(c.dcto || '—') + '</span><span>' + (c.facialNum ? c.facialNum + (c.facialTotal ? '/' + c.facialTotal : '') : '—') + '</span><span>' + esc((c.realizado || {}).lugar || '—') + '</span><span class="der">' + (S(c).minutos || '—') + '</span><span class="der">' + (!S(c).tipo ? 'Completar' : S(c).tipo === 'Pagada' ? pesos(S(c).pago) : esc(S(c).tipo)) + '</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.cliente) + '</span></button>').join('') || '<div class="vacio">No hay sesiones realizadas este día.</div>') + '</div></section>' +
      '<aside class="lado"><div class="panel" style="padding:20px 22px;border-radius:24px;gap:10px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Total por persona</span>' +
      ([...tot.entries()].sort((x, y) => y[1] - x[1]).map(([n, p]) => '<div class="fila-sb" style="font-weight:700;flex-wrap:nowrap;gap:12px"><span style="min-width:0">' + esc(n) + '</span><span style="flex-shrink:0">' + pesos(p) + '</span></div>').join('') || '<span class="nota">Sin sesiones</span>') +
      '<div class="fila-sb" style="border-top:2px solid var(--borde);padding-top:10px;font-size:20px;font-weight:800"><span>Total</span><span>' + pesos(total) + '</span></div></div>' +
      '<div class="panel" style="padding:18px 22px;border-radius:24px;gap:8px;flex-grow:0"><span style="font-size:15px;font-weight:800;color:var(--tinta-2)">Pagadas por tiempo</span><span style="font-weight:700">30 min: ' + cuantas[30] + ' · 50 min: ' + cuantas[50] + ' · 60 min: ' + cuantas[60] + (cuantas.otras ? ' · Otras: ' + cuantas.otras : '') + '</span><span style="font-size:14px;font-weight:600;color:var(--gris)">Regalo y cortesía: ' + gratis + ' · no se pagan</span></div>' +
      '<button type="button" class="accion" id="h-nueva"><span class="ico" style="background:var(--acento-bg, #FDE6F4);color:var(--acento-osc)">' + ico('facial', 24) + '</span><span><span class="tit">Registrar sesión</span><span class="sub">Con foto o a mano</span></span></button></aside></main>';
    $('#h-menos').addEventListener('click', () => { diaHoja = mover(-1); pantallaSesiones(); }); $('#h-mas').addEventListener('click', () => { diaHoja = mover(1); pantallaSesiones(); });
    $('#h-nueva').addEventListener('click', () => { diaHoja = null; modalSesion(null); });
    $$('[data-ses]').forEach(x => x.addEventListener('click', () => modalDetalleSesion(l.find(c => c.id === x.dataset.ses))));
  }

  // ── PANTALLA: Inventario ───────────────────────────────────────────────
  let estadoInv = null;
  async function pantallaInventario() {
    try { estadoInv = await Datos.estadoInventario(); } catch (e) { estadoInv = null; }
    const ult = Datos.fuentePersonal === 'erpnext'
      ? (estadoInv && estadoInv.ultimoConteo ? String(estadoInv.ultimoConteo).slice(0, 16) : null)
      : Datos.ultimoConteo();
    const pill = (estadoInv && estadoInv.bloqueado ? ico('candado', 20) + 'Bloqueado · ' : ico('reloj', 20)) + (ult ? 'Último conteo: ' + esc(ult) : 'Sin conteo todavía');
    app.innerHTML = encabezado('Inventario', Datos.tienda().nombre, { atras: true, derecha: '<span class="pildora"><span style="color:var(--acento-osc);display:flex;align-items:center;gap:6px">' + pill + '</span></span>' }) + bandaPruebas() +
      '<main class="rejilla-inicio">' +
      mosaico({ href: '#/existencias/insumos', icono: 'matraz', titulo: 'Existencias insumos', sub: 'Material de cabina y regalos' }) +
      mosaico({ href: '#/existencias/mercancia', icono: 'caja', titulo: 'Existencias productos', sub: 'Producto para venta en la isla' }) +
      mosaico({ id: 'b-contar', clase: 'primario', icono: 'portapapeles', titulo: 'Contar inventario', sub: 'Insumos, productos, merma, tester o total' }) +
      mosaico({ href: '#/existencias/merma', icono: 'alerta', titulo: 'Existencias merma', sub: 'Producto dañado o no vendible' }) +
      mosaico({ href: '#/existencias/tester', icono: 'etiqueta', titulo: 'Control de tester', sub: 'Cerrados y abiertos, día por día' }) +
      mosaico({ id: 'b-recibir', icono: 'camion', titulo: 'Recibir', sub: 'Productos, insumos, tester o merma' }) +
      mosaico({ id: 'b-baja', clase: 'peligro', icono: 'basura', titulo: 'Tester o baja', sub: 'Pasar a tester, a merma o sacar · PIN de gerente' }) +
      mosaico({ id: 'b-movs', icono: 'grafica', titulo: 'Movimientos', sub: 'Qué entró, qué salió y quién · PIN de gerente' }) +
      '</main>';
    $('#b-contar').addEventListener('click', modalContar);
    $('#b-movs').addEventListener('click', () => pedirPinGerente('Para ver los movimientos de inventario', (pin) => modalMovimientos(pin)));
    $('#b-recibir').addEventListener('click', modalRecibir);
    $('#b-baja').addEventListener('click', modalBaja);
  }
  // Quién hace el movimiento: queda en el reporte de movimientos.
  async function campoQuien(id, etiqueta) {
    let p = []; try { p = await Datos.vendedores(); } catch (e) { /* se avisa al guardar */ }
    return '<div class="grupo"><label class="etiqueta" for="' + id + '">' + etiqueta + '</label><select id="' + id + '" class="campo"><option value="">Elige tu nombre…</option>' + p.map(x => '<option value="' + esc(x.id) + '">' + esc(x.nombre) + '</option>').join('') + '</select></div>';
  }
  // Movimientos de la tienda: qué entró, qué salió, quién y por qué.
  async function modalMovimientos(pin) {
    let token; try { token = await Datos.tokenReportes(pin); } catch (e) { return aviso(e.message); }
    if (!token) return aviso('Los movimientos necesitan conexión con ERPNext');
    const hoy = Datos.fechaISO(), menos = (n) => { const d = new Date(hoy + 'T12:00:00'); d.setDate(d.getDate() - n); return Datos.fechaISO(d); };
    const rangos = { hoy: hoy, semana: menos(6), mes: menos(29) };
    const v = abrirModal(encModal('caja', 'Movimientos de inventario', Datos.tienda().nombre) +
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">' + [['hoy', 'Hoy'], ['semana', 'Últimos 7 días'], ['mes', 'Últimos 30 días']].map(r => '<button type="button" class="op" data-r="' + r[0] + '" style="justify-content:center">' + r[1] + '</button>').join('') + '</div>' +
      '<input class="campo" id="mv-q" placeholder="Buscar producto, persona o motivo"><div class="lista-scroll" id="mv-l" style="max-height:430px;min-height:160px"></div>' +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button><a class="btn pri" id="mv-x" href="#" download style="text-decoration:none">' + ico('grafica', 22) + 'Descargar Excel</a></div>');
    let movs = [], n = 0;
    const num = (x) => (x > 0 ? '+' : '−') + Math.abs(x);
    function pintar() {
      const q = $('#mv-q', v).value.trim().toLowerCase();
      const l = movs.filter(m => !q || [m.producto, m.quien, m.detalle, m.tipo, m.sku].join(' ').toLowerCase().includes(q));
      $('#mv-l', v).innerHTML = l.slice(0, 200).map(m => '<div class="op" style="justify-content:space-between;cursor:default;gap:12px' + (m.cancelado ? ';opacity:.55' : '') + '"><span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span>' + esc(m.producto) + '</span><span style="font-size:13px;font-weight:600;color:var(--gris)">' + esc([m.fecha.slice(8, 10) + '/' + m.fecha.slice(5, 7) + ' ' + m.hora, m.tipo, m.quien, m.detalle].filter(Boolean).join(' · ')) + '</span></span><b style="flex-shrink:0;font-size:18px;color:' + (m.cambio < 0 ? 'var(--rojo)' : 'var(--verde)') + '">' + (m.tipo === 'Sin descontar' ? '0' : num(m.cambio)) + (m.enTienda || m.tipo === 'Sin descontar' ? '' : '<small style="font-size:12px"> ' + (m.enTesterNuevo ? 'tester nuevo' : m.enTester ? 'tester en uso' : 'merma') + '</small>') + '</b></div>').join('') || '<div class="vacio">No hay movimientos.</div>';
    }
    async function cargar(k) {
      $$('[data-r]', v).forEach(b => b.classList.toggle('sel', b.dataset.r === k));
      const yo = ++n; $('#mv-l', v).innerHTML = '<div class="vacio">Cargando…</div>';
      $('#mv-x', v).href = '/api/reportes/movimientos?' + new URLSearchParams({ token, desde: rangos[k], hasta: hoy, formato: 'xlsx' });
      try { const r = await Datos.movimientos(token, rangos[k], hoy); if (yo !== n) return; movs = r.movimientos; pintar(); }
      catch (e) { if (yo === n) $('#mv-l', v).innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; }
    }
    $$('[data-r]', v).forEach(b => b.addEventListener('click', () => cargar(b.dataset.r)));
    $('#mv-q', v).addEventListener('input', pintar);
    cargar('semana');
  }
  const NOMBRE_TIPO = { insumos: 'Insumos', mercancia: 'Productos', merma: 'Merma', tester: 'Tester en uso', testernuevo: 'Tester nuevo', total: 'Inventario total' };

  function modalContar() {
    const ops = [['insumos', 'matraz', 'Material de cabina y regalos'], ['mercancia', 'caja', 'Producto para venta'], ['merma', 'alerta', 'Producto dañado o no vendible'], ['tester', 'etiqueta', 'Nuevos y en uso'], ['total', 'cuadros', 'Todo lo anterior']];
    const v = abrirModal(encModal('portapapeles', 'Contar inventario', '¿Qué quieres contar?') +
      '<div class="opciones" id="g-c" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + ops.map(o => '<button type="button" class="op" style="min-height:84px;gap:14px" data-valor="' + o[0] + '"><span class="v-ico">' + ico(o[1], 28) + '</span><span style="display:flex;flex-direction:column"><span style="font-size:18px;font-weight:800">' + NOMBRE_CONTEO(o[0]) + '</span><span style="font-size:13px;font-weight:600;color:var(--gris)">' + o[2] + '</span></span></button>').join('') + '</div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Empezar conteo</button></div>', 'chica');
    const get = activarOpciones($('#g-c', v), false, (t) => { $('#b-ok', v).disabled = false; $('#b-ok', v).textContent = 'Empezar conteo de ' + NOMBRE_CONTEO(t).toLowerCase(); });
    $('#b-ok', v).addEventListener('click', () => {
      const ir = () => { cerrarModal(); location.hash = '#/conteo/' + get(); };
      if (estadoInv && estadoInv.bloqueado) return pedirClave('El inventario está bloqueado desde el último conteo. Escribe tu contraseña para contar de nuevo.', ir);
      ir();
    });
  }

  // Insumos trae también regalos; tester, los tester y los productos.
  const tipoBusqueda = (zona) => (zona === 'insumos' ? 'insumo' : /^tester/.test(zona) ? 'tester' : 'mercancia');
  const NOMBRE_CONTEO = (t) => (t === 'tester' ? 'Tester' : NOMBRE_TIPO[t]);
  // Buscador de artículos reutilizable: input + resultados; al tocar uno
  // llama a alElegir(articulo).
  function activarBuscador(cont, tipoArticulo, alElegir) {
    const input = $('.buscar-art', cont), lista = $('.res-art', cont);
    let n = 0, espera;
    async function buscar() {
      const yo = ++n; let res = [];
      try { res = await Datos.buscarArticulos(typeof tipoArticulo === 'function' ? tipoArticulo() : tipoArticulo, input.value.trim()); } catch (e) { lista.innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; return; }
      if (yo !== n) return;
      lista.innerHTML = res.map(a => '<button type="button" class="op" data-art="' + esc(a.codigo) + '" style="justify-content:space-between"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a.nombre) + '</span><span style="font-size:12px;color:var(--gris);flex-shrink:0">' + (a.existencia == null ? '' : 'Hay ' + a.existencia) + '</span></button>').join('') || '<div class="vacio">Sin resultados.</div>';
      $$('[data-art]', lista).forEach(b => b.addEventListener('click', () => alElegir(res.find(x => x.codigo === b.dataset.art))));
    }
    input.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscar, 300); });
    buscar();
    return buscar;
  }

  async function pantallaConteo(tipo) {
    const tipos = tipo === 'total' ? ['insumos', 'mercancia', 'merma', 'testernuevo', 'tester'] : tipo === 'tester' ? ['testernuevo', 'tester'] : [tipo];
    let listas;
    try { listas = await Promise.all(tipos.map(t => Datos.existencias(t))); } catch (e) { aviso(e.message); listas = tipos.map(() => []); }
    const filas = []; // { t, codigo, nombre, cantidad }
    tipos.forEach((t, k) => listas[k].forEach(e => filas.push({ t, codigo: e.sku, nombre: e.nombre, cantidad: e.cantidad })));
    // Al contar tester salen todos los registrados, aunque estén en cero.
    if (tipos.includes('testernuevo')) {
      const cat = (await Datos.buscarArticulos('tester', '').catch(() => [])).filter(x => x.grupo === 'Tester Liverpool');
      tipos.filter(t => /^tester/.test(t)).forEach(t => cat.forEach(x => { if (!filas.some(f => f.t === t && f.codigo === x.codigo)) filas.push({ t, codigo: x.codigo, nombre: x.nombre, cantidad: 0 }); }));
      if (tipo === 'tester') filas.sort((x, y) => x.nombre.localeCompare(y.nombre, 'es') || y.t.localeCompare(x.t));
    }
    const cols = 'grid-template-columns:minmax(0,1fr) 110px 110px 130px';
    app.innerHTML = encabezado('Conteo de ' + NOMBRE_CONTEO(tipo).toLowerCase(), Datos.tienda().nombre, { atras: '#/inventario', derecha: '<button class="btn pri" id="b-ok" style="flex:none;height:44px">Guardar conteo</button>' }) + bandaPruebas() +
      '<main class="cuerpo"><section class="panel crece"><p class="nota">Escribe lo que cuentas físicamente. Lo que dejes vacío no se cambia. La diferencia se ajusta en ERPNext.</p>' +
      '<div class="tabla" id="t-conteo" style="flex-grow:1"></div></section>' +
      '<aside class="lado"><div class="panel" style="flex-grow:1"><span class="etiqueta">Agregar artículo <small>Si no aparece en la lista</small></span>' +
      (tipos.length > 1 ? '<div id="g-zona">' + opcionesHTML(tipos.map(t => ({ valor: t, texto: NOMBRE_TIPO[t] })), { cols: 2, centro: true }) + '</div>' : '') +
      '<input class="campo buscar-art" placeholder="Buscar por nombre o clave"><div class="lista-scroll res-art" style="max-height:none;flex-grow:1"></div></div></aside></main>';
    const getZona = tipos.length > 1 ? activarOpciones($('#g-zona'), false, () => { if (rebuscar) rebuscar(); }) : () => tipos[0];
    let rebuscar = null;
    if (tipos.length > 1) $('#g-zona .op').click();
    const valores = {};
    function pintar() {
      $('#t-conteo').innerHTML = '<div class="cab" style="' + cols + '"><span>Artículo</span><span>Tipo</span><span class="der">En sistema</span><span class="der">Contado</span></div>' +
        (filas.map((f, i) => '<div class="fila" style="' + cols + '"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(f.nombre) + '</span><span style="font-size:13px;color:var(--gris)">' + NOMBRE_TIPO[f.t] + '</span><span class="der">' + f.cantidad + '</span><span class="der"><input class="campo" style="height:40px;text-align:right" inputmode="decimal" data-i="' + i + '" value="' + esc(valores[i] == null ? '' : valores[i]) + '" aria-label="Contado de ' + esc(f.nombre) + '"></span></div>').join('') || '<div class="vacio">No hay existencias registradas. Agrega los artículos que cuentes con el buscador.</div>');
      $$('[data-i]').forEach(inp => inp.addEventListener('input', () => { valores[inp.dataset.i] = inp.value; }));
    }
    pintar();
    rebuscar = activarBuscador($('aside'), () => tipoBusqueda(getZona()), (a) => {
      const t = getZona();
      if (filas.some(f => f.codigo === a.codigo && f.t === t)) return aviso('Ya está en la lista');
      filas.unshift({ t, codigo: a.codigo, nombre: a.nombre, cantidad: t === 'merma' || /^tester/.test(t) ? 0 : (a.existencia || 0) });
      Object.keys(valores).sort((x, y) => y - x).forEach(k => { valores[Number(k) + 1] = valores[k]; delete valores[k]; });
      pintar(); const inp = $('[data-i="0"]'); if (inp) inp.focus();
    });
    if (tipo === 'insumos') { const i = $('.buscar-art'); i.placeholder = 'Buscar insumo o regalo'; }
    $('#b-ok').addEventListener('click', async () => {
      const conteos = filas.map((f, i) => ({ codigo: f.codigo, contado: valores[i], zona: f.t === 'merma' || /^tester/.test(f.t) ? f.t : 'tienda', tipoOrigen: f.t })).filter(c => c.contado != null && String(c.contado).trim() !== '').map(c => Object.assign(c, { contado: Number(c.contado) }));
      if (!conteos.length) return aviso('Escribe al menos una cantidad');
      // Confirmación: se muestran las diferencias antes de ajustar y bloquear.
      const difs = filas.map((f, i) => ({ f, c: valores[i] })).filter(x => x.c != null && String(x.c).trim() !== '' && Number(x.c) !== Number(x.f.cantidad));
      const quien = await campoQuien('c-quien', '¿Quién contó?');
      const v = abrirModal(encModal('portapapeles', 'Confirmar conteo', conteos.length + ' artículos contados · ' + difs.length + ' con diferencia') +
        '<div class="lista-scroll" style="max-height:300px">' + (difs.map(x => { const d = Number(x.c) - Number(x.f.cantidad); return '<div class="fila-sb" style="padding:8px 4px;border-bottom:1px solid var(--borde)"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700">' + esc(x.f.nombre) + '</span><span style="flex-shrink:0;font-weight:800;color:' + (d < 0 ? 'var(--rojo)' : 'var(--verde)') + '">' + x.f.cantidad + ' → ' + Number(x.c) + ' (' + (d > 0 ? '+' : '') + d + ')</span></div>'; }).join('') || '<p class="nota">Todo coincide con lo que hay en el sistema.</p>') + '</div>' +
        quien + '<p style="margin:0;font-weight:600;color:var(--tinta-2)">Al confirmar se ajusta el inventario y queda <b>bloqueado</b>: para volver a contar se pedirá la contraseña de un gerente o administrador.</p>' +
        '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Seguir contando</button><button type="button" class="btn pri" id="c-ok" disabled>' + ico('candado', 22) + 'Confirmar y bloquear</button></div>', 'chica');
      const listo = (r) => { cerrarModal(); Datos.olvidarPermiso(); aviso((r && r.ajustes != null ? 'Conteo confirmado · ' + r.ajustes + ' ajustes' : 'Conteo confirmado') + ' · inventario bloqueado'); location.hash = '#/inventario'; };
      let cuenta = '';
      $('#c-quien', v).addEventListener('change', (e) => { cuenta = e.target.value; $('#c-ok', v).disabled = !cuenta; });
      const mandar = () => Datos.registrarConteo(tipo, conteos, cuenta).then(listo).catch((e) => {
        if (e.codigo === 'clave') { cerrarModal(); return pedirClave('El inventario está bloqueado. Escribe tu contraseña para confirmar el conteo.', mandar); }
        aviso(e.message); const b = $('#c-ok'); if (b) b.disabled = false;
      });
      $('#c-ok', v).addEventListener('click', () => { $('#c-ok', v).disabled = true; mandar(); });
    });
  }

  // Control de tester del día, como la hoja de papel. Tocar uno permite
  // abrirlo o marcarlo vacío; los días anteriores son solo de consulta.
  let diaTester = null;
  async function pantallaTester() {
    const hoy = Datos.fechaISO(), dia = diaTester && diaTester < hoy ? diaTester : hoy, esHoy = dia === hoy;
    let lista = []; try { lista = await Datos.hojaTester(dia); } catch (e) { aviso(e.message); }
    const mover = (n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); diaTester = Datos.fechaISO(d); pantallaTester(); };
    app.innerHTML = encabezado('Control de tester', Datos.tienda().nombre, { atras: '#/inventario', derecha: '<div style="display:flex;align-items:center;gap:10px"><button type="button" class="btn-icono redondo" id="t-menos" aria-label="Día anterior">' + ico('atras', 22) + '</button><span class="pildora">' + esc(esHoy ? 'Hoy' : fechaLarga(new Date(dia + 'T12:00:00'))) + '</span><button type="button" class="btn-icono redondo" id="t-mas" aria-label="Día siguiente"' + (esHoy ? ' disabled style="opacity:.4"' : '') + '><span style="display:flex;transform:scaleX(-1)">' + ico('atras', 22) + '</span></button></div>' }) + bandaPruebas() +
      '<main class="panel crece"><div class="fila-sb" style="align-items:center;flex-wrap:nowrap"><input class="campo" id="f-b" placeholder="Buscar tester" style="flex:1"><span class="nota" style="white-space:nowrap">' + (esHoy ? 'Toca un tester para abrirlo o marcarlo vacío' : 'Solo consulta') + '</span></div><div class="tabla hoja-tester" id="t"></div></main>';
    const n = (x) => (x ? String(Math.round(x * 100) / 100) : '<i>·</i>'), aj = (z) => (z.ajuste ? '<small title="Ajuste por conteo">' + (z.ajuste > 0 ? '+' : '') + z.ajuste + '</small>' : '');
    function pintar() {
      const q = $('#f-b').value.trim().toLowerCase(), fil = lista.filter(e => !q || e.nombre.toLowerCase().includes(q));
      $('#t').innerHTML = '<div class="cab grupos"><span></span><span>Cerrados (nuevos)</span><span>Abiertos (en uso)</span></div><div class="cab"><span>Tester</span><span>Había</span><span>Entró</span><span>Salió</span><span>Hay</span><span>Había</span><span>Abrió</span><span>Vacíos</span><span>Hay</span></div>' +
        (fil.map(e => '<button type="button" class="fila" data-tester="' + esc(e.codigo) + '"' + (esHoy ? '' : ' disabled') + '><span>' + esc(e.nombre) + '</span><span>' + n(e.c.habia) + '</span><span class="mas">' + n(e.c.entro) + '</span><span class="menos">' + n(e.c.salio) + '</span><span class="hay">' + (e.c.hay || 0) + aj(e.c) + '</span><span>' + n(e.u.habia) + '</span><span class="mas">' + n(e.u.entro) + '</span><span class="menos">' + n(e.u.salio) + '</span><span class="hay">' + (e.u.hay || 0) + aj(e.u) + '</span></button>').join('') || '<div class="vacio">Sin testers.</div>');
      $$('[data-tester]').forEach(b => b.addEventListener('click', () => modalTester(lista.find(e => e.codigo === b.dataset.tester))));
    }
    $('#t-menos').addEventListener('click', () => mover(-1)); $('#t-mas').addEventListener('click', () => mover(1));
    $('#f-b').addEventListener('input', pintar); pintar();
  }
  async function modalTester(e) {
    const C = e.c.hay, U = e.u.hay;
    if (!(C > 0) && !(U > 0)) return aviso('No hay de este tester. Regístralo en Recibir o en un conteo');
    const quien = await campoQuien('ab-quien', '¿Quién lo registra?');
    const v = abrirModal(encModal('etiqueta', e.nombre, C + (C === 1 ? ' cerrado · ' : ' cerrados · ') + U + ' en uso') +
      '<div class="grupo"><span class="etiqueta">¿Qué pasó?</span><div id="ab-que">' + opcionesHTML([{ valor: 'abrir', texto: 'Se abrió uno nuevo' }, { valor: 'vacio', texto: 'Se terminó uno en uso' }], { cols: 2, centro: true }) + '</div></div>' +
      '<div class="grupo"><label class="etiqueta" for="ab-cant">¿Cuántos?</label><input id="ab-cant" class="campo" inputmode="numeric" value="1"></div>' + quien +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button type="button" class="btn pri" id="b-ok" disabled>Guardar</button></div>', 'chica');
    const get = activarOpciones($('#ab-que', v), false, revisar), cant = () => Number($('#ab-cant', v).value);
    $('[data-valor="abrir"]', v).disabled = !(C > 0); $('[data-valor="vacio"]', v).disabled = !(U > 0); $$('#ab-que .op', v).forEach(b => { if (b.disabled) b.style.opacity = '.4'; });
    function revisar() { const max = get() === 'abrir' ? C : U; $('#b-ok', v).disabled = !(get() && $('#ab-quien', v).value && cant() > 0 && cant() <= max); $('#b-ok', v).textContent = get() === 'vacio' ? 'Continuar con PIN del gerente' : 'Guardar'; }
    $('#ab-cant', v).addEventListener('input', revisar); $('#ab-quien', v).addEventListener('change', revisar);
    const listo = (t) => { cerrarModal(); aviso(t); pantallaTester(); };
    $('#b-ok', v).addEventListener('click', () => {
      const cantidad = cant(), s = $('#ab-quien', v), nombre = s.options[s.selectedIndex].text;
      if (get() === 'abrir') return enviar($('#b-ok', v), () => Datos.abrirTester({ codigo: e.codigo, cantidad, empleado: s.value }), () => listo('Tester en uso'));
      pedirPinGerente('Tester terminado: ' + e.nombre, (pin) => enviar(null, () => Datos.darDeBaja({ origen: 'tester', destino: '', codigo: e.codigo, cantidad, motivo: 'Tester vacío, lo registró ' + nombre }, pin), () => listo('Tester vacío registrado')));
    });
  }

  async function pantallaExistencias(tipo) {
    if (tipo === 'tester') return pantallaTester();
    let lista = [];
    try { lista = await Datos.existencias(tipo); } catch (e) { aviso(e.message); }
    const cols = 'grid-template-columns:150px minmax(0,1fr) 120px';
    app.innerHTML = encabezado('Existencias ' + NOMBRE_CONTEO(tipo).toLowerCase(), Datos.tienda().nombre, { atras: '#/inventario' }) + bandaPruebas() +
      '<main class="panel crece"><input class="campo" id="f-b" placeholder="Buscar por nombre o clave"><div class="tabla" id="t"></div></main>';
    function pintar() {
      const q = $('#f-b').value.trim().toLowerCase();
      const fil = lista.filter(e => !q || e.nombre.toLowerCase().includes(q) || e.sku.toLowerCase().includes(q));
      $('#t').innerHTML = '<div class="cab" style="' + cols + '"><span>Clave</span><span>Artículo</span><span class="der">Cantidad</span></div>' +
        (fil.map(e => '<div class="fila" style="' + cols + '"><span style="color:var(--gris);font-size:13px;overflow:hidden;text-overflow:ellipsis">' + esc(e.sku) + '</span><span>' + esc(e.nombre) + '</span><span class="der ' + (e.minimo != null && e.cantidad <= e.minimo ? 'bajo' : '') + '">' + e.cantidad + '</span></div>').join('') || '<div class="vacio">' + (lista.length ? 'Sin resultados.' : 'No hay existencias registradas todavía. Haz un conteo inicial en Inventario → Contar.') + '</div>');
    }
    $('#f-b').addEventListener('input', pintar); pintar();
  }

  // Cómo entra o a dónde va un artículo.
  const DESTINOS = [{ valor: 'mercancia', texto: 'Para venta' }, { valor: 'insumos', texto: 'Insumo' }, { valor: 'testernuevo', texto: 'Tester nuevo' }, { valor: 'merma', texto: 'Merma' }];
  async function modalRecibir() {
    const elegidos = new Map(); // destino|codigo → renglón
    const quien = await campoQuien('rc-quien', '¿Quién recibe?');
    const v = abrirModal(encModal('camion', 'Recibir', 'Elige cómo entra, busca cada producto y escribe cuántas piezas') +
      '<div class="v-cols"><div class="col"><div class="grupo"><span class="etiqueta">¿Cómo entra?</span><div id="rc-dest">' + opcionesHTML(DESTINOS, { cols: 4, centro: true }) + '</div></div><div class="grupo"><input class="campo buscar-art" placeholder="Buscar producto"><div class="lista-scroll res-art" style="max-height:200px"></div></div></div><div class="sep"></div>' +
      '<div class="col"><div class="grupo"><span class="etiqueta">Lo que llegó <span class="contador" id="t-n">0</span></span><div class="lista-scroll" id="l-rec"></div></div>' + quien + '</div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="b-ok" disabled>Registrar recepción</button></div>');
    let destino = 'mercancia', rebuscar = null;
    activarOpciones($('#rc-dest', v), false, (d) => { destino = d; $('.buscar-art', v).placeholder = d === 'insumos' ? 'Buscar insumo o regalo' : d === 'testernuevo' ? 'Buscar tester' : 'Buscar producto'; if (rebuscar) rebuscar(); });
    $('#rc-dest .op', v).click();
    function pintar() {
      $('#t-n', v).textContent = elegidos.size;
      $('#l-rec', v).innerHTML = [...elegidos.entries()].map(([k, a]) => '<label class="op" style="justify-content:space-between;cursor:default"><span style="min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a.nombre) + '</span><small style="color:var(--gris);font-weight:700">' + DESTINOS.find(d => d.valor === a.destino).texto + '</small></span><input class="campo" style="width:90px;height:40px;text-align:right;flex-shrink:0" inputmode="numeric" data-cod="' + esc(a.codigo) + '" data-k="' + esc(k) + '" value="' + esc(a.cantidad || '') + '" placeholder="0" aria-label="Piezas de ' + esc(a.nombre) + '"></label>').join('') || '<div class="vacio">Toca un producto para agregarlo.</div>';
      $$('[data-k]', $('#l-rec', v)).forEach(i => i.addEventListener('input', () => { elegidos.get(i.dataset.k).cantidad = i.value; revisar(); }));
      revisar();
    }
    function revisar() { $('#b-ok', v).disabled = !$('#rc-quien', v).value || ![...elegidos.values()].some(a => Number(a.cantidad) > 0); }
    $('#rc-quien', v).addEventListener('change', revisar);
    rebuscar = activarBuscador(v, () => tipoBusqueda(destino), (a) => { const k = destino + '|' + a.codigo; if (!elegidos.has(k)) elegidos.set(k, Object.assign({}, a, { cantidad: '', destino })); pintar(); const i = $$('[data-k]', $('#l-rec', v)).find(x => x.dataset.k === k); if (i) i.focus(); });
    pintar();
    $('#b-ok', v).addEventListener('click', () => {
      const lineas = [...elegidos.values()].filter(a => Number(a.cantidad) > 0).map(a => ({ codigo: a.codigo, cantidad: Number(a.cantidad), destino: a.destino }));
      enviar($('#b-ok', v), () => Datos.recibirMercancia(lineas, $('#rc-quien', v).value), () => { cerrarModal(); aviso('Recepción registrada'); });
    });
  }

  async function modalBaja() {
    const v = abrirModal(encModal('basura', 'Tester o baja', 'De productos o insumos pasa a tester o merma; de ahí ya sale del inventario', 'background:var(--rojo-bg);color:var(--rojo)') +
      '<div class="grupo"><span class="etiqueta">¿De dónde sale?</span><div id="g-o">' + opcionesHTML([{ valor: 'mercancia', texto: 'Productos' }, { valor: 'insumos', texto: 'Insumos' }, { valor: 'merma', texto: 'Merma' }, { valor: 'testernuevo', texto: 'Tester nuevo' }, { valor: 'tester', texto: 'Tester en uso' }], { cols: 3, centro: true }) + '</div></div>' +
      '<div class="grupo" id="c-dest" style="display:none"><span class="etiqueta">¿A dónde va?</span><div id="g-dest">' + opcionesHTML([{ valor: 'tester', texto: 'Tester en uso' }, { valor: 'merma', texto: 'Merma' }], { cols: 2, centro: true }) + '</div></div>' +
      '<div class="grupo"><label class="etiqueta" for="f-art">Artículo</label><select id="f-art" class="campo"><option value="">Elige primero de dónde sale</option></select></div>' +
      '<div style="display:grid;grid-template-columns:140px 1fr;gap:12px"><div class="grupo"><label class="etiqueta" for="f-cant">Cantidad</label><input id="f-cant" class="campo" inputmode="numeric" placeholder="0"></div><div class="grupo"><label class="etiqueta" for="f-mot">Motivo</label><input id="f-mot" class="campo" placeholder="¿Por qué?"></div></div>' +
      '<div class="v-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn mal" id="b-ok" disabled>Continuar</button></div>', 'chica');
    const sale = () => ['merma', 'tester', 'testernuevo'].includes(getO());
    const getO = activarOpciones($('#g-o', v), false, async (o) => {
      $('#c-dest', v).style.display = sale() ? 'none' : ''; validar();
      let l = [];
      try { l = await Datos.existencias(o); } catch (e) { aviso(e.message); }
      if (getO() !== o) return;
      $('#f-art', v).innerHTML = '<option value="">' + (l.length ? 'Elige el artículo' : 'No hay existencias aquí') + '</option>' + l.map(e => '<option value="' + esc(e.sku) + '">' + esc(e.nombre) + ' (hay ' + e.cantidad + ')</option>').join('');
      validar();
    });
    const getD = activarOpciones($('#g-dest', v), false, (d) => { const m = $('#f-mot', v); if (d === 'tester' && !m.value) m.value = 'Se abrió como tester'; else if (d === 'merma' && m.value === 'Se abrió como tester') m.value = ''; validar(); });
    ['#f-art', '#f-cant', '#f-mot'].forEach(s => $(s, v).addEventListener('input', validar));
    function validar() {
      $('#b-ok', v).textContent = !getO() ? 'Continuar' : sale() ? 'Dar de baja' : getD() ? 'Pasar a ' + getD() : 'Continuar';
      $('#b-ok', v).disabled = !(getO() && (sale() || getD()) && $('#f-art', v).value && Number($('#f-cant', v).value) > 0 && $('#f-mot', v).value.trim());
    }
    $('#b-ok', v).addEventListener('click', () => {
      const linea = { origen: getO(), destino: sale() ? '' : getD(), codigo: $('#f-art', v).value, cantidad: Number($('#f-cant', v).value), motivo: $('#f-mot', v).value.trim() };
      pedirPinGerente(linea.destino === 'tester' ? 'Autorizar el tester' : 'Autorizar la baja', (pin) => enviar(null, () => Datos.darDeBaja(linea, pin), () => aviso(linea.destino ? 'Pasado a ' + linea.destino : 'Baja registrada')));
    });
  }

  // ── PANTALLA: Catálogos ────────────────────────────────────────────────
  // Ícono ilustrativo según el grupo del artículo (cuando no tiene foto).
  function iconoDeGrupo(grupo, nombre) {
    const t = ((grupo || '') + ' ' + (nombre || '')).toLowerCase();
    if (/facial|aparatolog|servicio/.test(t)) return 'facial';
    if (/vela|vm\b/.test(t)) return 'vela';
    if (/difus/.test(t)) return 'difusor';
    if (/brisa|aromatiz|spray|mist/.test(t)) return 'rociador';
    if (/crema|skin|cosm|mascarilla|ch\b/.test(t)) return 'tarro';
    if (/kit|regalo|caja/.test(t)) return 'regalo';
    if (/\bae\b|aceite|esencia|chakra|ap\b/.test(t)) return 'gota';
    return 'etiqueta';
  }
  function imagenArticulo(a, tam) {
    return a.imagen
      ? '<img src="' + esc(Datos.urlImagen(a.imagen)) + '" alt="' + esc(a.nombre) + '" loading="lazy" data-ico="' + esc(ico(iconoDeGrupo(a.grupo, a.nombre), tam || 56, 1.5)) + '">'
      : '<span class="sin-foto">' + ico(iconoDeGrupo(a.grupo, a.nombre), tam || 56, 1.5) + '</span>';
  }

  // Lo que se va eligiendo en el catálogo para vender. Un ticket de Liverpool es
  // de mercancía o de servicio, así que no se mezclan.
  const carrito = { tipo: null, tienda: null, items: new Map() };
  const totalCarrito = () => [...carrito.items.values()].reduce((s, a) => s + (a.precio || 0) * a.cantidad, 0);
  const piezasCarrito = () => [...carrito.items.values()].reduce((s, a) => s + a.cantidad, 0);
  function vaciarCarrito() { carrito.items.clear(); carrito.tipo = null; }
  function agregarAVenta(a, tipo, n) {
    const t = tipo === 'servicios' ? 'servicio' : 'mercancia';
    if (carrito.items.size && carrito.tipo !== t) { aviso('Ya tienes ' + (carrito.tipo === 'servicio' ? 'servicios' : 'productos') + ' en la venta. Regístrala o vacíala primero.'); return false; }
    carrito.tipo = t; carrito.tienda = Datos.tienda().nombre;
    const x = carrito.items.get(a.codigo) || { codigo: a.codigo, nombre: a.nombre, precio: a.precio || 0, existencia: a.existencia, cantidad: 0 };
    x.cantidad += n; if (x.cantidad > 0) carrito.items.set(a.codigo, x); else carrito.items.delete(a.codigo);
    if (!carrito.items.size) carrito.tipo = null;
    pintarCarrito(); return true;
  }
  function pintarCarrito() {
    const b = $('#carrito'); if (!b) return;
    b.hidden = !carrito.items.size;
    $$('[data-cuenta]').forEach(e => { const x = carrito.items.get(e.dataset.cuenta); e.textContent = x ? x.cantidad : '+'; e.classList.toggle('con', !!x); });
    if (b.hidden) return;
    const n = piezasCarrito(), sin = [...carrito.items.values()].some(a => !a.precio);
    b.innerHTML = '<button type="button" class="btn sec" id="ca-ver" style="flex:none">' + n + (carrito.tipo === 'servicio' ? (n === 1 ? ' servicio' : ' servicios') : (n === 1 ? ' producto' : ' productos')) + '</button><span class="tot">' + dinero(totalCarrito()) + (sin ? ' <small>falta un precio</small>' : '') + '</span><button type="button" class="btn pri" id="ca-ok" style="flex:none">Registrar venta</button>';
    $('#ca-ver', b).addEventListener('click', modalCarrito);
    $('#ca-ok', b).addEventListener('click', () => modalRegistrarVenta(!navigator.onLine, carrito));
  }
  function modalCarrito() {
    const v = abrirModal(encModal('bolsa', 'Esta venta', 'Precios de catálogo') + '<div class="lista-scroll" id="ca-l" style="max-height:380px"></div><div class="v-pie"><button type="button" class="btn sec" id="ca-vaciar">Vaciar</button><button type="button" class="btn sec" data-cerrar>Seguir agregando</button><button type="button" class="btn pri" id="ca-reg">Registrar venta</button></div>', 'chica');
    const pinta = () => {
      if (!carrito.items.size) return cerrarModal();
      $('#ca-l', v).innerHTML = [...carrito.items.values()].map(a => '<div class="op" style="cursor:default;justify-content:space-between"><span style="min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis">' + esc(a.nombre) + '</span><small style="color:var(--gris);font-weight:700">' + (a.precio ? dinero(a.precio * a.cantidad) : 'Sin precio') + (a.existencia != null && a.cantidad > a.existencia ? ' · <span class="agotado">hay ' + a.existencia + '</span>' : '') + '</small></span><span style="display:flex;align-items:center;gap:6px;flex-shrink:0"><button type="button" class="chip" data-q="-1" data-cod="' + esc(a.codigo) + '" aria-label="Quitar uno">−</button><b style="min-width:26px;text-align:center">' + a.cantidad + '</b><button type="button" class="chip" data-q="1" data-cod="' + esc(a.codigo) + '" aria-label="Agregar uno">+</button></span></div>').join('') + '<div class="fila-sb" style="padding:12px 4px;font-size:20px;font-weight:800"><span>Total</span><span>' + dinero(totalCarrito()) + '</span></div>';
      $$('[data-q]', v).forEach(b => b.addEventListener('click', () => { agregarAVenta(carrito.items.get(b.dataset.cod), carrito.tipo === 'servicio' ? 'servicios' : 'productos', Number(b.dataset.q)); pinta(); }));
    };
    pinta();
    $('#ca-vaciar', v).addEventListener('click', () => { vaciarCarrito(); pintarCarrito(); cerrarModal(); });
    $('#ca-reg', v).addEventListener('click', () => { cerrarModal(); modalRegistrarVenta(!navigator.onLine, carrito); });
  }

  async function pantallaCatalogo(tipo) {
    if (carrito.tienda !== Datos.tienda().nombre) vaciarCarrito();
    const titulo = tipo === 'servicios' ? 'Servicios' : 'Catálogo de productos';
    app.innerHTML = encabezado(titulo, Datos.tienda().nombre, { atras: true }) + bandaPruebas() +
      '<main class="panel crece"><input class="campo" id="f-b" placeholder="' + (tipo === 'servicios' ? 'Buscar servicio' : 'Buscar por nombre, SKU o categoría') + '"><div class="catalogo" id="t"></div><div class="carrito" id="carrito" hidden></div></main>';
    let n = 0, espera, lista = [];
    async function pintar() {
      const yo = ++n;
      try { lista = await Datos.buscarArticulos(tipo === 'servicios' ? 'servicio' : 'mercancia', $('#f-b').value.trim()); } catch (e) { $('#t').innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; return; }
      if (yo !== n) return;
      $('#t').innerHTML = lista.map((e, i) => '<div class="tarjeta-caja"><button type="button" class="tarjeta-art" data-i="' + i + '"><span class="foto">' + imagenArticulo(e) + '</span><span class="nom">' + esc(e.nombre) + '</span>' + (e.precio ? '<span class="pre">' + dinero(e.precio) + '</span>' : '') + '<span class="det">' + (tipo === 'servicios' && e.minutos ? e.minutos + ' min' : e.existencia == null ? esc((e.grupo || '').split('·').pop().trim()) : (e.existencia > 0 ? 'Hay ' + e.existencia : '<span class="agotado">Sin existencia</span>')) + '</span></button><button type="button" class="mas-venta" data-mas="' + i + '" data-cuenta="' + esc(e.codigo) + '" aria-label="Agregar ' + esc(e.nombre) + ' a la venta">+</button></div>').join('') || '<div class="vacio">Sin resultados.</div>';
      $$('[data-i]', $('#t')).forEach(b => b.addEventListener('click', () => verArticulo(lista[Number(b.dataset.i)], tipo)));
      $$('[data-mas]', $('#t')).forEach(b => b.addEventListener('click', () => agregarAVenta(lista[Number(b.dataset.mas)], tipo, 1)));
      pintarCarrito();
    }
    $('#f-b').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pintar, 300); });
    pintar();
  }
  // Vista grande para enseñársela al cliente.
  function verArticulo(a, tipo) {
    const v = abrirModal('<div class="v-enc"><div class="izq"><div><h2>' + esc(a.nombre) + '</h2><p>' + (a.minutos ? 'Dura ' + a.minutos + ' minutos' : esc((a.grupo || '').replace(/ · /g, ' › '))) + '</p></div></div><button class="cerrar" data-cerrar aria-label="Cerrar">' + ico('cerrar', 22, 2.2) + '</button></div>' +
      '<div class="foto-grande">' + imagenArticulo(a, 120) + '</div>' +
      (a.precio ? '<div style="font-size:32px;font-weight:800;color:var(--acento-osc);line-height:1">' + dinero(a.precio) + '</div>' : '') +
      (a.descripcion ? '<p style="margin:0;font-size:15px;font-weight:600;color:var(--tinta-2);line-height:1.4;max-height:6em;overflow-y:auto">' + esc(a.descripcion) + '</p>' : '') +
      '<div class="fila-sb" style="align-items:center"><span style="font-size:14px;font-weight:700;color:var(--gris)">' + (a.sku ? (tipo === 'servicios' ? 'Código Liverpool ' : 'SKU Liverpool ') + esc(a.sku) : tipo === 'servicios' ? '' : 'Clave ' + esc(a.codigo)) + '</span>' + (a.existencia == null ? '' : '<span class="contador">' + (a.existencia > 0 ? 'Hay ' + a.existencia + ' en tienda' : 'Sin existencia en tienda') + '</span>') + '</div>' +
      (a.imagen ? '' : '<p style="margin:0;font-size:12.5px;font-weight:600;color:var(--gris);text-align:center">Imagen ilustrativa: ' + (tipo === 'servicios' ? 'este servicio' : 'este producto') + ' todavía no tiene foto.</p>') +
      '<div class="v-pie"><button type="button" class="btn sec" data-cerrar>Cerrar</button><button type="button" class="btn pri" id="va-mas">Agregar a la venta</button></div>', 'chica');
    $('#va-mas', v).addEventListener('click', () => { if (agregarAVenta(a, tipo, 1)) { cerrarModal(); aviso(a.nombre + ' · agregado a la venta'); } });
  }

  // ── PANTALLA: Elegir tienda / dar de alta la tablet ────────────────────
  async function pantallaTienda(primeraVez) {
    const conERP = Datos.fuentePersonal === 'erpnext';
    const u = conERP ? Datos.sesion() : null;
    let tiendas = [];
    try { tiendas = u ? await Datos.tiendasDeSesion() : await Datos.tiendas(); } catch (e) { aviso('No se pudieron leer las tiendas: ' + e.message); }
    const actual = Datos.tienda();
    const sub = !conERP ? 'Se elige una sola vez'
      : u ? 'Sesión de ' + u.nombre + ': toca la tienda donde está esta tablet'
      : 'Inicia sesión de gerente (arriba a la derecha) o elige la tienda y autoriza con PIN';
    app.innerHTML = encabezado(conERP && !actual.elegida ? 'Autorizar esta tablet' : '¿En qué tienda está esta tablet?', sub, { atras: actual.elegida && !primeraVez ? true : false, derecha: botonSesion() }) +
      '<main class="rejilla-3" style="grid-template-rows:none;grid-auto-rows:minmax(84px,130px);align-content:start">' +
      (tiendas.map(t => '<button type="button" class="mosaico ' + (actual.elegida && actual.nombre === t ? 'primario' : '') + '" data-tienda="' + esc(t) + '" style="min-height:0;flex-direction:row;align-items:center;justify-content:flex-start;gap:16px"><span class="ico" style="width:52px;height:52px">' + ico('bolsa', 28) + '</span><span class="tit">' + esc(t) + '</span></button>').join('') || '<div class="vacio">' + (u ? 'No tienes tiendas asignadas. Pídeselo al administrador en /admin.' : 'No hay tiendas Liverpool en ERPNext.') + '</div>') +
      '</main>';
    activarBotonSesion();
    $$('[data-tienda]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.tienda;
      if (!conERP) { const ok = () => { Datos.elegirTienda(t); aviso('Tienda: ' + t); location.hash = '#/inicio'; router(); }; return (primeraVez || !actual.elegida) ? ok() : pedirPinGerente('Para cambiar la tienda de esta tablet', ok); }
      if (u) {
        if (actual.elegida && actual.nombre === t) return irA('#/inicio');
        return enviar(null, () => Datos.altaDispositivo(t), () => { aviso('Tablet autorizada en ' + t); irA('#/inicio'); });
      }
      pedirPinGerente('Autorizar esta tablet en ' + t, (pin) => enviar(null, () => Datos.altaDispositivo(t, pin), () => { aviso('Tablet autorizada en ' + t); location.hash = '#/inicio'; router(); }));
    }));
  }

  // ── Ajuste a la pantalla ───────────────────────────────────────────────
  // Red de seguridad: si después del diseño compacto algo aún no cabe, se
  // reduce un poco la escala (nunca menos de 70%) para que no haya scroll.
  function ajustarPantalla() {
    app.style.zoom = ''; app.style.height = '';
    if (window.innerWidth < 480) return;
    const alto = document.scrollingElement.scrollHeight, vh = window.innerHeight;
    if (alto > vh + 1) {
      const z = Math.max(0.7, vh / alto);
      app.style.zoom = z; app.style.height = (vh / z) + 'px';
    }
  }
  function ajustarVentana() {
    const v = $('.ventana', raizModal); if (!v) return;
    v.style.zoom = ''; v.style.maxHeight = '';
    if (window.innerWidth < 480) return;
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

  // Foto de artículo que no carga → su ícono. (Escucha global en vez de
  // onerror en línea: la política CSP no permite JavaScript dentro del HTML.)
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.dataset.ico) return;
    const s = document.createElement('span'); s.className = 'sin-foto'; s.innerHTML = img.dataset.ico;
    img.replaceWith(s);
  }, true);

  // ── Navegación ─────────────────────────────────────────────────────────
  async function router() {
    const partes = (location.hash || '#/inicio').replace(/^#\/?/, '').split('/');
    const r = partes[0] || 'inicio';
    try {
      if (Datos.fuentePersonal === 'erpnext' && !Datos.tienda().elegida) return await pantallaTienda(true);
      if (r === 'tienda') await pantallaTienda(false);
      else if (r === 'ventas') await pantallaVentas();
      else if (r === 'checkin') await pantallaCheckin();
      else if (r === 'horarios') await pantallaHorarios();
      else if (r === 'floww') await pantallaFloww();
      else if (r === 'sesiones') await pantallaSesiones();
      else if (r === 'inventario') await pantallaInventario();
      else if (r === 'existencias' && NOMBRE_TIPO[partes[1]]) await pantallaExistencias(partes[1]);
      else if (r === 'conteo' && NOMBRE_TIPO[partes[1]]) await pantallaConteo(partes[1]);
      else if (r === 'catalogo' && (partes[1] === 'servicios' || partes[1] === 'productos')) await pantallaCatalogo(partes[1]);
      else pantallaInicio();
    } catch (e) {
      console.error(e);
      app.innerHTML = encabezado('Algo salió mal', e.message || String(e), { atras: true });
    }
  }
  window.addEventListener('hashchange', () => { cerrarModal(); semanaVista = null; diaTester = null; router(); });
  window.addEventListener('online', router); window.addEventListener('offline', router);
  window.addEventListener('cola-cambio', () => { if (!raizModal.innerHTML && /^#\/(ventas|inicio|checkin)?$/.test(location.hash || '#/')) router(); });
  // El enlace del pie se dibuja en varias pantallas: una sola escucha.
  app.addEventListener('click', (e) => { const a = e.target.closest('a[data-pendientes]'); if (a) { e.preventDefault(); modalPendientes(); } });
  Datos.iniciar().then(() => { router(); if (Datos.procesarCola) Datos.procesarCola(); if (Datos.prepararSinConexion) Datos.prepararSinConexion(); }, router);
  // Guarda la app en la tablet para poder abrirla sin internet.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Sin conexión no disponible:', e.message));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
