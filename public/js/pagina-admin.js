// Script de la página admin (separado del HTML para la política de seguridad CSP).
{
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CLAVE_SESION = 'posLiverpool.sesion';
  let token = '';
  try { token = localStorage.getItem(CLAVE_SESION) || ''; } catch (e) {}
  let yo = null, usuarios = [], tiendasERP = [];

  function guardarToken(t) { token = t || ''; try { t ? localStorage.setItem(CLAVE_SESION, t) : localStorage.removeItem(CLAVE_SESION); } catch (e) {} }
  async function api(ruta, opciones = {}) {
    const r = await fetch(ruta, Object.assign({}, opciones, { headers: Object.assign({ 'Content-Type': 'application/json', 'X-POS-Sesion': token }, opciones.headers || {}) }));
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && j.codigo === 'sesion') { guardarToken(''); yo = null; arrancar(); throw new Error(j.error); }
    if (!r.ok) throw new Error(j.error || 'Algo salió mal (' + r.status + ')');
    return j;
  }
  const post = (ruta, cuerpo) => api(ruta, { method: 'POST', body: JSON.stringify(cuerpo || {}) });
  function vista(id) {
    ['#v-entrar', '#v-inicial', '#v-falta', '#v-cambiar', '#v-portal'].forEach((v) => $(v).classList.toggle('oculto', v !== id));
    $('#yo').classList.toggle('oculto', !yo);
    if (yo) $('#yo-nombre').textContent = yo.nombre + ' · ' + (yo.rol === 'Admin' ? 'Administrador' : 'Gerente');
  }
  function enviando(form, si) { form.querySelectorAll('button').forEach((b) => { b.disabled = si; }); }
  const corta = (t) => String(t).replace(/^Liverpool /, '');

  // ── Arranque ──
  async function arrancar() {
    if (token) {
      try { yo = (await api('/api/sesion')).usuario; } catch (e) { yo = null; }
      if (yo) return yo.cambiarClave ? vista('#v-cambiar') : portal();
    }
    let st = {};
    try { st = await (await fetch('/api/admin/estado')).json(); } catch (e) {}
    if (!st.erpnext) { $('#falta-msg').textContent = 'El POS no está conectado a ERPNext. Revisa las variables ERPNEXT_* en Railway.'; return vista('#v-falta'); }
    if (st.falta) { $('#falta-msg').textContent = st.falta + '.'; return vista('#v-falta'); }
    if (!st.hayAdmin) return vista('#v-inicial');
    vista('#v-entrar'); $('#e-usuario').focus();
  }

  $('#f-entrar').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#e-error').textContent = ''; enviando(ev.target, true);
    try {
      const j = await post('/api/sesion', { usuario: $('#e-usuario').value, clave: $('#e-clave').value });
      guardarToken(j.token); yo = j.usuario; $('#e-clave').value = '';
      if (yo.cambiarClave) { vista('#v-cambiar'); $('#c-actual').focus(); } else portal();
    } catch (e) { $('#e-error').textContent = e.message; } finally { enviando(ev.target, false); }
  });

  $('#f-inicial').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#i-error').textContent = '';
    if ($('#i-clave').value !== $('#i-clave2').value) { $('#i-error').textContent = 'Las contraseñas no coinciden'; return; }
    enviando(ev.target, true);
    try {
      await post('/api/admin/inicial', { claveInicial: $('#i-clave-ini').value, nombre: $('#i-nombre').value, usuario: $('#i-usuario').value, clave: $('#i-clave').value });
      const j = await post('/api/sesion', { usuario: $('#i-usuario').value, clave: $('#i-clave').value });
      guardarToken(j.token); yo = j.usuario; ev.target.reset(); portal();
    } catch (e) { $('#i-error').textContent = e.message; } finally { enviando(ev.target, false); }
  });

  $('#f-cambiar').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#c-error').textContent = '';
    if ($('#c-nueva').value !== $('#c-nueva2').value) { $('#c-error').textContent = 'Las contraseñas no coinciden'; return; }
    enviando(ev.target, true);
    try {
      const j = await post('/api/sesion/clave', { actual: $('#c-actual').value, nueva: $('#c-nueva').value });
      guardarToken(j.token); ev.target.reset(); yo.cambiarClave = false; portal();
    } catch (e) { $('#c-error').textContent = e.message; } finally { enviando(ev.target, false); }
  });

  $('#b-salir').addEventListener('click', () => { guardarToken(''); yo = null; arrancar(); });

  // ── Portal ──
  let pestana = '';
  function portal() {
    vista('#v-portal');
    document.querySelectorAll('.solo-admin').forEach((b) => b.classList.toggle('oculto', yo.rol !== 'Admin'));
    // Al regresar de Reportes se abre la pestaña en la que estabas.
    abrir([pestana, location.hash.slice(1), guardada()].find(puede) || (yo.rol === 'Admin' ? 'usuarios' : 'cuenta'));
  }
  const guardada = () => { try { return sessionStorage.getItem('pos-admin-pestana') || ''; } catch (e) { return ''; } };
  const puede = (p) => { const b = p && [...document.querySelectorAll('#pestanas button')].find((x) => x.dataset.p === p); return !!b && !b.classList.contains('oculto'); };
  function abrir(p) {
    if (p !== pestana && window.AdminTiendas.hayCambios() && !window.AdminTiendas.descartar()) { if (location.hash.slice(1) !== pestana) history.pushState(null, '', '#' + pestana); return; }
    // Cada pestaña queda en el historial: "atrás" del navegador regresa a la anterior.
    if (location.hash.slice(1) !== p) history[pestana ? 'pushState' : 'replaceState'](null, '', '#' + p);
    pestana = p; try { sessionStorage.setItem('pos-admin-pestana', p); } catch (e) {}
    document.querySelectorAll('#pestanas button').forEach((b) => b.classList.toggle('sel', b.dataset.p === p));
    $('#p-usuarios').classList.toggle('oculto', p !== 'usuarios');
    $('#p-cuenta').classList.toggle('oculto', p !== 'cuenta');
    ['rostros', 'horarios', 'tiendas', 'personal', 'procedimientos'].forEach((x) => $('#p-' + x).classList.toggle('oculto', p !== x));
    if (p === 'procedimientos') window.AdminProcedimientos.abrir(); else if (p === 'personal') window.AdminPersonal.abrir(); else if (p === 'horarios') window.AdminTiendas.horarios(); else if (p === 'tiendas') window.AdminTiendas.tiendas(); else if (p === 'usuarios') cargarUsuarios(); else if (p === 'rostros') abrirRostros(); else pintarCuenta();
  }
  document.querySelectorAll('#pestanas button').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.p)));
  window.addEventListener('popstate', () => { const p = location.hash.slice(1); if (yo && p !== pestana && puede(p)) abrir(p); });
  window.addEventListener('beforeunload', (e) => { if (window.AdminTiendas.hayCambios()) { e.preventDefault(); e.returnValue = ''; } });

  async function cargarUsuarios() {
    $('#u-error').textContent = '';
    try {
      const [u, t] = await Promise.all([api('/api/admin/usuarios'), tiendasERP.length ? { tiendas: tiendasERP } : fetch('/api/tiendas').then((r) => r.json())]);
      usuarios = u.usuarios; tiendasERP = (t.tiendas || []).map((x) => x.nombre || x.name || x).sort();
      pintarUsuarios();
    } catch (e) { $('#u-error').textContent = e.message; }
  }
  function pintarUsuarios() {
    const activos = usuarios.filter((u) => u.activo);
    $('#tiendas').innerHTML = tiendasERP.map((t) => {
      const g = activos.filter((u) => u.rol === 'Gerente' && u.tiendas.includes(t));
      return `<div class="tienda"><b>${esc(corta(t))}</b>${g.length ? g.map((u) => `<span class="chip${u.tienePin ? '' : ' ambar'}" title="${u.tienePin ? 'Tiene PIN' : 'Aún sin PIN'}">${esc(u.nombre.split(' ').slice(0, 2).join(' '))}</span>`).join('') : '<span class="vacia">Sin gerente asignado</span>'}</div>`;
    }).join('') || '<p class="nota">No hay tiendas Liverpool en ERPNext.</p>';
    $('#t-usuarios').innerHTML = '<tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Tiendas</th><th>PIN</th><th>Último acceso</th></tr>' +
      (usuarios.map((u, i) => `<tr class="click${u.activo ? '' : ' inactivo'}" data-i="${i}" tabindex="0"><td><b>${esc(u.nombre)}</b>${u.activo ? '' : ' <span class="chip gris">Baja</span>'}${u.cambiarClave ? ' <span class="chip ambar">Contraseña temporal</span>' : ''}</td>
        <td>${esc(u.usuario)}</td><td>${u.rol === 'Admin' ? 'Administrador' : 'Gerente'}</td>
        <td>${u.rol === 'Admin' ? '<span class="chip gris">Todas</span>' : u.tiendas.map((t) => `<span class="chip">${esc(corta(t))}</span>`).join('')}</td>
        <td>${u.tienePin ? '<span class="chip verde">Sí</span>' : '<span class="chip ambar">No</span>'}</td>
        <td>${esc(u.ultimoAcceso ? String(u.ultimoAcceso).slice(0, 16) : '—')}</td></tr>`).join('') || '<tr><td colspan="6" class="nota">Sin usuarios.</td></tr>');
    document.querySelectorAll('#t-usuarios tr.click').forEach((tr) => {
      const abrirU = () => editar(usuarios[Number(tr.dataset.i)]);
      tr.addEventListener('click', abrirU);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') abrirU(); });
    });
  }

  // ── Diálogo de usuario ──
  let editando = null, empleadoSel = null, buscarT = null;
  function editar(u) {
    editando = u || null; empleadoSel = u && u.empleado ? { id: u.empleado, nombre: u.nombre } : null;
    $('#d-titulo').textContent = u ? u.nombre : 'Nuevo usuario';
    $('#d-sub').textContent = u ? 'Usuario: ' + u.usuario : 'Se le crea una contraseña temporal que cambia al entrar por primera vez.';
    $('#d-nombre').value = u ? u.nombre : ''; $('#d-usuario').value = u ? u.usuario : ''; $('#d-buscar').value = '';
    $('#d-usuario-l').classList.toggle('oculto', !!u); $('#d-usuario').required = !u;
    $('#d-rol').value = u ? u.rol : 'Gerente';
    $('#d-activo-l').classList.toggle('oculto', !u); $('#d-activo').checked = !u || u.activo;
    $('#d-reset').classList.toggle('oculto', !u); $('#d-sinpin').classList.toggle('oculto', !u || !u.tienePin);
    $('#d-temporal').classList.add('oculto'); $('#d-error').textContent = ''; $('#d-resultados').classList.add('oculto');
    $('#d-guardar').classList.remove('oculto');
    $('#d-tiendas').innerHTML = tiendasERP.map((t) => `<label class="check"><input type="checkbox" value="${esc(t)}"${u && u.tiendas.includes(t) ? ' checked' : ''}> ${esc(corta(t))}</label>`).join('');
    pintarEmpleado(); ajustarRol();
    $('#dlg').showModal();
  }
  function pintarEmpleado() { $('#d-empleado').innerHTML = empleadoSel ? `Ligado a <b>${esc(empleadoSel.nombre)}</b> (${esc(empleadoSel.id)}) · <a href="#" id="d-desligar">quitar</a>` : 'Sin empleado ligado (opcional para administradores).'; const a = $('#d-desligar'); if (a) a.addEventListener('click', (e) => { e.preventDefault(); empleadoSel = null; pintarEmpleado(); }); }
  function ajustarRol() { $('#d-tiendas-caja').classList.toggle('oculto', $('#d-rol').value === 'Admin'); }
  $('#d-rol').addEventListener('change', ajustarRol);
  $('#d-buscar').addEventListener('input', () => {
    clearTimeout(buscarT);
    const q = $('#d-buscar').value.trim();
    if (q.length < 3) { $('#d-resultados').classList.add('oculto'); return; }
    buscarT = setTimeout(async () => {
      try {
        const j = await api('/api/admin/empleados?q=' + encodeURIComponent(q));
        $('#d-resultados').innerHTML = j.empleados.map((e, i) => `<button type="button" data-i="${i}">${esc(e.nombre)} <small>· ${esc(e.puesto || 'sin puesto')}${e.tienda ? ' · ' + esc(corta(e.tienda)) : ''} · ${esc(e.id)}</small></button>`).join('') || '<p class="nota" style="padding:10px 12px;margin:0">Sin resultados</p>';
        $('#d-resultados').classList.remove('oculto');
        $('#d-resultados').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
          const e = j.empleados[Number(b.dataset.i)];
          empleadoSel = e; pintarEmpleado();
          if (!$('#d-nombre').value) $('#d-nombre').value = e.nombre;
          if (!editando && !$('#d-usuario').value) $('#d-usuario').value = e.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).slice(0, 2).join('.').replace(/[^a-z0-9.]/g, '');
          if (e.tienda && tiendasERP.includes(e.tienda)) { const c = $('#d-tiendas').querySelector(`input[value="${CSS.escape(e.tienda)}"]`); if (c) c.checked = true; }
          $('#d-resultados').classList.add('oculto'); $('#d-buscar').value = '';
        }));
      } catch (e) { $('#d-error').textContent = e.message; }
    }, 300);
  });
  function mostrarTemporal(nombre, clave) {
    $('#d-temporal').innerHTML = `Contraseña temporal de <b>${esc(nombre)}</b>: <code>${esc(clave)}</code><br><span class="nota">Dásela en persona. Solo se muestra esta vez; al entrar en /admin la cambiará por una suya.</span><div class="fila" style="margin-top:8px"><button type="button" class="suave" id="d-copiar">Copiar</button></div>`;
    $('#d-temporal').classList.remove('oculto');
    $('#d-copiar').addEventListener('click', () => navigator.clipboard.writeText(clave).then(() => { $('#d-copiar').textContent = 'Copiada'; }).catch(() => {}));
  }
  $('#f-usuario').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#d-error').textContent = '';
    const datos = { id: editando ? editando.id : undefined, nombre: $('#d-nombre').value, usuario: $('#d-usuario').value, rol: $('#d-rol').value,
      empleado: empleadoSel ? empleadoSel.id : null, activo: $('#d-activo').checked,
      tiendas: [...$('#d-tiendas').querySelectorAll('input:checked')].map((c) => c.value) };
    enviando(ev.target, true);
    try {
      const j = await post('/api/admin/usuarios', datos);
      await cargarUsuarios();
      if (j.claveTemporal) { editando = usuarios.find((u) => u.id === j.id) || null; mostrarTemporal(datos.nombre, j.claveTemporal); $('#d-guardar').classList.add('oculto'); $('#d-titulo').textContent = 'Usuario creado'; }
      else $('#dlg').close();
    } catch (e) { $('#d-error').textContent = e.message; } finally { enviando(ev.target, false); }
  });
  $('#d-reset').addEventListener('click', async () => {
    if (!editando) return;
    $('#d-error').textContent = '';
    try { const j = await post('/api/admin/usuarios/' + encodeURIComponent(editando.id) + '/clave'); mostrarTemporal(editando.nombre, j.claveTemporal); cargarUsuarios(); } catch (e) { $('#d-error').textContent = e.message; }
  });
  $('#d-sinpin').addEventListener('click', async () => {
    if (!editando) return;
    try { await post('/api/admin/usuarios/' + encodeURIComponent(editando.id) + '/sin-pin'); $('#d-sinpin').classList.add('oculto'); cargarUsuarios(); } catch (e) { $('#d-error').textContent = e.message; }
  });
  $('#d-cerrar').addEventListener('click', () => $('#dlg').close());
  $('#b-nuevo').addEventListener('click', () => editar(null));

  // ── Rostros y check in ──
  async function abrirRostros() {
    const sel = $('#r-tienda');
    if (!sel.options.length) {
      let ts = [];
      try { ts = yo.rol === 'Admin' ? ((await (await fetch('/api/tiendas')).json()).tiendas || []).map((x) => x.nombre || x) : yo.tiendas.slice(); } catch (e) { $('#r-error').textContent = e.message; }
      sel.innerHTML = ts.sort().map((t) => `<option value="${esc(t)}">${esc(corta(t))}</option>`).join('');
      sel.addEventListener('change', cargarRostros);
    }
    cargarRostros();
  }
  async function cargarRostros() {
    const tienda = $('#r-tienda').value;
    $('#r-error').textContent = '';
    if (!tienda) { $('#t-rostros').innerHTML = '<tr><td class="nota">No tienes tiendas asignadas.</td></tr>'; return; }
    $('#t-rostros').innerHTML = '<tr><td class="nota">Cargando…</td></tr>';
    try {
      const j = await api('/api/admin/rostros?tienda=' + encodeURIComponent(tienda));
      $('#t-rostros').innerHTML = '<tr><th>Nombre</th><th>Puesto</th><th>Rostro</th><th>Último check in</th><th></th></tr>' +
        (j.personas.map((p) => `<tr><td><b>${esc(p.nombre)}</b></td><td>${esc(p.puesto)}</td>
          <td>${p.rostro ? `<span class="chip verde">Registrado</span> <span class="nota">${esc(String(p.rostro.fecha).slice(0, 16))}</span>` : '<span class="chip ambar">Sin registrar</span>'}</td>
          <td>${p.ultimoCheckin ? esc(p.ultimoCheckin.fecha) + ' <span class="nota">· ' + esc(p.ultimoCheckin.metodo) + '</span>' : '—'}</td>
          <td>${p.rostro ? `<button type="button" class="suave" data-borrar="${esc(p.id)}" data-nombre="${esc(p.nombre)}">Borrar rostro</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="nota">No hay personal en esta tienda.</td></tr>');
      document.querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', async () => {
        if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = '¿Seguro? Toca otra vez'; b.classList.add('secundario'); return; }
        b.disabled = true;
        try { await post('/api/admin/rostros/borrar', { tienda, empleado: b.dataset.borrar }); cargarRostros(); }
        catch (e) { $('#r-error').textContent = e.message; b.disabled = false; }
      }));
    } catch (e) { $('#r-error').textContent = e.message; $('#t-rostros').innerHTML = ''; }
  }

  // ── Mi cuenta ──
  function pintarCuenta() {
    $('#pin-estado').innerHTML = yo.tienePin ? '<span class="chip verde">Ya tienes PIN</span> Puedes cambiarlo poniendo uno nuevo.' : '<span class="chip ambar">Aún no tienes PIN</span> Lo usas en la tablet para autorizar check-in manual, cancelaciones, bajas y reportes.';
    $('#mis-tiendas').innerHTML = yo.rol === 'Admin' ? 'Tienes acceso a <b>todas las tiendas</b>.' : 'Tus tiendas: ' + (yo.tiendas.map((t) => `<span class="chip">${esc(corta(t))}</span>`).join('') || 'ninguna todavía');
    $('#b-quitar-pin').classList.toggle('oculto', !yo.tienePin);
  }
  async function guardarPin(pin) {
    $('#p-error').textContent = '';
    try {
      const j = await post('/api/sesion/pin', { clave: $('#p-clave').value, pin });
      yo.tienePin = j.tienePin; $('#f-pin').reset(); pintarCuenta();
      $('#p-error').innerHTML = `<span class="ok">${j.tienePin ? 'PIN guardado.' : 'PIN quitado.'}</span>`;
    } catch (e) { $('#p-error').textContent = e.message; }
  }
  $('#f-pin').addEventListener('submit', (ev) => { ev.preventDefault(); const pin = $('#p-pin').value.trim(); if (!/^\d{4}$/.test(pin)) { $('#p-error').textContent = 'El PIN debe tener 4 números'; return; } guardarPin(pin); });
  $('#b-quitar-pin').addEventListener('click', () => { if (!$('#p-clave').value) { $('#p-error').textContent = 'Escribe tu contraseña para quitar el PIN'; return; } guardarPin(''); });
  $('#f-clave').addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('#k-error').textContent = '';
    if ($('#k-nueva').value !== $('#k-nueva2').value) { $('#k-error').textContent = 'Las contraseñas no coinciden'; return; }
    try { const j = await post('/api/sesion/clave', { actual: $('#k-actual').value, nueva: $('#k-nueva').value }); guardarToken(j.token); ev.target.reset(); $('#k-error').innerHTML = '<span class="ok">Contraseña cambiada.</span>'; }
    catch (e) { $('#k-error').textContent = e.message; }
  });

  // Lo que usa pagina-admin-tiendas.js (horarios, reinicio y tablets).
  // Abre el alta de usuario ya ligada a un empleado, o el usuario que ya tiene.
  async function usuarioDe(emp) {
    abrir('usuarios'); await cargarUsuarios();
    const u = usuarios.find((x) => x.empleado === emp.id || 'u:' + x.usuario === emp.id); editar(u || null);
    if (!u) { empleadoSel = emp; pintarEmpleado(); $('#d-nombre').value = emp.nombre; $('#d-usuario').value = emp.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).slice(0, 2).join('.').replace(/[^a-z0-9.]/g, ''); }
  }
  window.Admin = { usuarioDe, $, esc, api, post, corta, yo: () => yo, token: () => token };
  // En la tablet (o en un navegador autorizado) se puede regresar al POS.
  document.addEventListener('DOMContentLoaded', () => { try { $('#b-tablet').classList.toggle('oculto', !localStorage.getItem('posLiverpool.dispositivo.v1')); } catch (e) {} arrancar(); });
}
