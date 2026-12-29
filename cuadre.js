// ─────────────────────────────────────────────────────────────────────────
// Reglas para cuadrar (sin red, para poder probarlas solas):
//   cuadrar(facturas, ventas)                 facturas de Liverpool ↔ tickets
//   citasPorTicket(ventas, sesiones, citas…)  sesiones incluidas ↔ aplicadas
//
// El Docto de Liverpool se repite entre días y tiendas: nunca se cruza solo.
// Un mismo Docto puede traer varios tickets (uno por producto): se suman.
// ─────────────────────────────────────────────────────────────────────────
const TOL = 1;          // pesos
const DIAS = 3;         // días de diferencia para la misma compra
const DIAS_LEJOS = 45;  // fecha mal leída, con el mismo Docto y monto

const sinCeros = (x) => String(x == null ? '' : x).trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '').toUpperCase();
// Una compra pagada en dos tickets se anota "2921/6125".
const doctosDe = (x) => [...new Set(String(x == null ? '' : x).split(/[^0-9A-Za-z.]+/).map(sinCeros).filter(t => /\d/.test(t)))];
const dia = (f) => Math.round(Date.parse(String(f).slice(0, 10) + 'T12:00:00Z') / 864e5);
const lejos = (a, b) => Math.abs(dia(a) - dia(b));
const suma = (l) => Math.round(l.reduce((s, x) => s + (Number(x.monto) || 0), 0) * 100) / 100;
const igual = (a, b) => Math.abs(a - b) <= TOL;
const agrupar = (l, k) => { const m = new Map(); l.forEach(x => { const c = k(x); if (c == null) return; m.has(c) ? m.get(c).push(x) : m.set(c, [x]); }); return m; };

const CUADRA = new Set(['Coincide', 'Suma de varios tickets', 'Varias facturas de un ticket', 'Total del día', 'Ligada a mano']);

function cuadrar(facturas, ventas) {
  const usada = new Map(); // id de venta → factura
  const F = facturas.map(f => Object.assign({}, f, { _d: sinCeros(f.dcto), monto: Number(f.monto) || 0, estado: null, tickets: [] }));
  const V = ventas.map(v => Object.assign({}, v, { _d: sinCeros(v.dcto), monto: Number(v.monto) || 0 }));
  const libres = (l) => l.filter(v => !usada.has(v.id));
  const asignar = (f, estado, vs, nota) => { f.estado = estado; f.tickets = vs; f.nota = nota || ''; vs.forEach(v => { if (!usada.has(v.id)) usada.set(v.id, f); }); };
  const faltan = () => F.filter(f => !f.estado);
  const porDocto = agrupar(V, v => v._d ? v.tienda + '|' + v._d : null);
  const de = (f) => (f._d ? libres(porDocto.get(f.tienda + '|' + f._d) || []) : []);
  const porId = new Map(V.map(v => [v.id, v]));

  F.forEach(f => { if (f.decision === 'Ignorar') { f.estado = 'Ignorada'; return; } if (f.venta && porId.has(f.venta)) asignar(f, 'Ligada a mano', [porId.get(f.venta)]); });
  faltan().forEach(f => { const v = de(f).find(x => x.fecha === f.fecha && igual(x.monto, f.monto)); if (v) asignar(f, 'Coincide', [v]); });
  faltan().forEach(f => { const l = de(f).filter(x => x.fecha === f.fecha); if (l.length > 1 && igual(suma(l), f.monto)) asignar(f, 'Suma de varios tickets', l); });
  agrupar(faltan(), f => f._d ? [f.tienda, f._d, f.fecha].join('|') : null).forEach(fs => {
    if (fs.length < 2) return;
    const l = de(fs[0]).filter(x => x.fecha === fs[0].fecha);
    if (l.length && igual(suma(l), suma(fs))) fs.forEach(f => asignar(f, 'Varias facturas de un ticket', l));
  });
  const cerca = (f, l) => l.sort((a, b) => lejos(a.fecha, f.fecha) - lejos(b.fecha, f.fecha) || Math.abs(a.monto - f.monto) - Math.abs(b.monto - f.monto))[0];
  faltan().forEach(f => { const v = cerca(f, de(f).filter(x => igual(x.monto, f.monto) && lejos(x.fecha, f.fecha) <= DIAS_LEJOS)); if (v) asignar(f, 'Fecha distinta', [v], `El ticket dice ${v.fecha}`); });
  faltan().forEach(f => {
    const l = de(f).filter(x => lejos(x.fecha, f.fecha) <= DIAS); if (!l.length) return;
    const mismo = l.filter(x => x.fecha === f.fecha), v = mismo.length ? mismo : [cerca(f, l)];
    asignar(f, 'Monto distinto', v, v.length > 1 ? `${v.length} tickets con ese Dcto` : '');
  });
  // Facturas sin Docto: puede ser el total del día de la tienda.
  faltan().filter(f => !f._d).forEach(f => {
    const l = libres(V.filter(v => v.tienda === f.tienda && v.fecha === f.fecha));
    for (const [n, g] of [['todas las ventas', l], ['productos', l.filter(v => v.tipo === 'Mercancía')], ['servicios', l.filter(v => v.tipo === 'Servicio')]]) {
      if (g.length > 1 && igual(suma(g), f.monto)) return asignar(f, 'Total del día', g, `Suma de ${n} del día`);
    }
  });
  faltan().forEach(f => { const v = libres(V.filter(x => x.tienda === f.tienda && x.fecha === f.fecha && igual(x.monto, f.monto)))[0]; if (v) asignar(f, 'Posible', [v], v._d ? `El ticket trae el Dcto ${v.dcto}` : 'El ticket no tiene Dcto'); });
  faltan().forEach(f => { f.estado = 'Sin ticket'; });
  F.forEach(f => {
    f.montoTickets = f.tickets.length ? suma(f.tickets) : null;
    f.diferencia = f.tickets.length && f.estado !== 'Varias facturas de un ticket' ? Math.round((f.monto - f.montoTickets) * 100) / 100 : null;
    if (f.estado === 'Varias facturas de un ticket') f.diferencia = 0;
    f.cuadra = CUADRA.has(f.estado) && (f.estado !== 'Ligada a mano' || igual(f.monto, f.montoTickets) || f.decision === 'Aceptada') || f.decision === 'Aceptada';
    delete f._d;
  });
  return { facturas: F, ventaDe: usada };
}

// ── Sesiones ────────────────────────────────────────────────────────────
const codigosDe = (txt) => { const m = /Códigos:\s*([\d.,\s]+)/.exec(String(txt || '')); return m ? m[1].split(',').map(x => x.trim().replace(/\.0$/, '')).filter(x => /^\d{6,}$/.test(x)) : []; };
// Cambios de dígito, faltantes o sobrantes entre dos textos.
function distancia(a, b) {
  let f = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const g = [i]; for (let k = 1; k <= b.length; k++) g[k] = Math.min(f[k] + 1, g[k - 1] + 1, f[k - 1] + (a[i - 1] !== b[k - 1] ? 1 : 0)); f = g; }
  return f[b.length];
}
const piezas = (monto, precio) => { const n = precio ? monto / precio : 0; return n >= 1 && n <= 6 && Math.abs(n - Math.round(n)) < 0.01 ? Math.round(n) : 0; };
// La lectura a veces cambia un dígito: se acepta si solo se parece a un
// servicio, o si además el monto es justo el precio de lista de uno solo.
function buscarCodigo(cod, cat, monto) {
  if (cat[cod]) return cod;
  if (!/^1?17/.test(cod)) return null;
  const d = Object.keys(cat).map(k => [k, distancia(k, cod)]).filter(x => x[1] <= 2), uno = d.filter(x => x[1] === 1);
  const precio = d.filter(x => piezas(monto || 0, cat[x[0]].precio));
  return precio.length === 1 ? precio[0][0] : uno.length === 1 ? uno[0][0] : null;
}
const REGALO = '1172181577'; // acompaña a otra compra; solo cuenta si se le ponen sesiones
function incluidas(v, cat) {
  const cods = codigosDe(v.productos).filter(c => !/^119/.test(c)), l = []; // 119… es mercancía
  let total = 0, falta = false;
  cods.forEach(c => {
    const k = buscarCodigo(c, cat, cods.length === 1 ? v.monto : 0), s = k ? cat[k] : null;
    const regalo = k === REGALO && cods.length > 1 && !(s && s.sesiones);
    const n = regalo ? 0 : s && s.sesiones != null ? s.sesiones : null;
    l.push({ codigo: k || c, nombre: s ? s.nombre : 'Código ' + c, sesiones: n, desconocido: !k });
    if (n == null) falta = true; else total += n;
  });
  // Varias piezas del mismo servicio: el monto es un múltiplo del precio de lista.
  if (l.length === 1 && !falta) { const n = piezas(v.monto, (cat[l[0].codigo] || {}).precio); if (n > 1) { total *= n; l[0].piezas = n; } }
  const aMano = v.sesiones !== '' && v.sesiones != null && Number.isInteger(Number(v.sesiones)) ? Number(v.sesiones) : null;
  return { servicios: l, incluidas: aMano != null ? aMano : l.length && !falta ? total : null, aMano: aMano != null };
}

function citasPorTicket(ventas, sesiones, citas, cat, hoy) {
  const T = [];
  agrupar(ventas, v => v.id && (sinCeros(v.dcto) ? [v.tienda, sinCeros(v.dcto), v.fecha].join('|') : v.id)).forEach(vs => {
    const inc = vs.map(v => incluidas(v, cat));
    if (!inc.some(x => x.servicios.length) && !vs.some(v => v.tipo === 'Servicio')) return; // solo mercancía
    const conS = inc.filter((x, i) => x.servicios.length || vs[i].tipo === 'Servicio');
    T.push({ id: vs[0].id, folios: vs.map(v => v.id), tienda: vs[0].tienda, dcto: vs[0].dcto || '', fecha: vs[0].fecha, monto: suma(vs), vendedor: vs[0].vendedor || '', servicios: conS.flatMap(x => x.servicios), aMano: inc.some(x => x.aMano), incluidas: inc.some(x => x.aMano) ? inc.reduce((s, x) => s + (x.aMano ? x.incluidas : 0), 0) : conS.every(x => x.incluidas != null) ? conS.reduce((s, x) => s + x.incluidas, 0) : null, aplicadas: [], agendadas: [], noAplicadas: [], cliente: '', _hoja: [] });
  });
  const idx = agrupar(T, t => sinCeros(t.dcto) ? t.tienda + '|' + sinCeros(t.dcto) : null);
  function ticketDe(tienda, dcto, fecha, compra) {
    const l = (idx.get(tienda + '|' + sinCeros(dcto)) || []).filter(t => dia(t.fecha) <= dia(fecha) + 1);
    if (!l.length) return null;
    if (compra) {
      const c = l.filter(t => lejos(t.fecha, compra) <= DIAS || lejos(t.fecha, t.fecha.slice(0, 4) + compra.slice(4)) <= DIAS); // el año se lee mal seguido
      return c.sort((a, b) => lejos(a.fecha, compra) - lejos(b.fecha, compra))[0] || null;
    }
    return l.filter(t => dia(fecha) - dia(t.fecha) <= 366).sort((a, b) => b.fecha.localeCompare(a.fecha))[0] || null;
  }
  const porFolio = new Map(); T.forEach(t => t.folios.forEach(f => porFolio.set(f, t)));
  const sueltas = [];
  sesiones.forEach(s => {
    const t = s.venta ? porFolio.get(s.venta) : s.dcto ? ticketDe(s.tienda, s.dcto, s.fecha, s.fecha_compra) : null;
    if (!t) return sueltas.push(s);
    if (!t.aplicadas.some(a => a.fecha === s.fecha)) t.aplicadas.push({ fecha: s.fecha, facialista: s.facialista || '', lugar: s.lugar || '', de: 'Hoja de servicio' });
    if (!t.cliente && s.cliente) t.cliente = s.cliente;
    if (s.sesiones_hoja) t._hoja.push(Number(s.sesiones_hoja));
  });
  citas.forEach(c => {
    if (c.tipo_sesion && c.tipo_sesion !== 'Pagada') return; // regalo o cortesía: no gasta el paquete
    const t = doctosDe(c.dcto).map(n => ticketDe(c.tienda, n, c.fecha, null)).find(Boolean) || null;
    if (!t) { if (c.estado === 'Realizada') sueltas.push({ num: c.facial_num || '', tienda: c.tienda, fecha: c.fecha, dcto: c.dcto || '', cliente: c.cliente, servicio: c.servicio, facialista: c.facialista, origen: 'Agenda' }); return; }
    if (!t.cliente && c.cliente) t.cliente = c.cliente;
    if (c.estado === 'Realizada') { const num = Number(c.facial_num) || null; if (!t.aplicadas.some(a => a.fecha === c.fecha && (a.de !== 'Agenda' || a.num === num))) t.aplicadas.push({ num, fecha: c.fecha, facialista: c.facialista || '', lugar: c.lugar || '', de: 'Agenda' }); }
    else if (c.estado === 'Agendada' && c.fecha >= hoy) t.agendadas.push({ fecha: c.fecha, hora: c.hora });
    else t.noAplicadas.push({ fecha: c.fecha, motivo: c.estado === 'Agendada' ? 'Pasó la fecha y no se cerró' : c.estado });
  });
  T.forEach(t => {
    t.aplicadas.sort((a, b) => a.fecha.localeCompare(b.fecha)); t.agendadas.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const n = t.aplicadas.length, h = t._hoja; delete t._hoja;
    t.segunHoja = h.length ? h.sort((a, b) => h.filter(x => x === b).length - h.filter(x => x === a).length)[0] : null;
    t.pendientes = t.incluidas == null ? null : Math.max(0, t.incluidas - n);
    t.porAgendar = t.incluidas == null ? null : Math.max(0, t.incluidas - n - t.agendadas.length);
    t.ultima = n ? t.aplicadas[n - 1].fecha : null;
    t.estado = t.incluidas == null ? 'Sesiones sin definir' : n > t.incluidas ? 'De más' : t.incluidas === 0 ? 'No incluye' : n === t.incluidas ? 'Completo' : n ? 'En curso' : 'Sin usar';
  });
  T.sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.dcto).localeCompare(String(a.dcto)));
  // Lo aplicado que no tiene ticket registrado (paquetes comprados antes, o Docto mal leído).
  const clave = (s) => [s.tienda, sinCeros(s.dcto) || String(s.cliente || '').toLowerCase(), s.fecha_compra || ''].join('|');
  const sinTicket = [...agrupar(sueltas, clave).values()].map(l => ({ ids: l.map(x => x.id).filter(Boolean), monto: Number((l.find(x => Number(x.monto)) || {}).monto) || 0, tienda: l[0].tienda, dcto: l[0].dcto || '', cliente: (l.find(x => x.cliente) || {}).cliente || '', servicio: (l.find(x => x.servicio) || {}).servicio || '', compra: l[0].fecha_compra || '', aplicadas: new Set(l.map(x => x.fecha + '|' + (x.num || ''))).size, segunHoja: Math.max(...l.map(x => Number(x.sesiones_hoja) || 0)) || null, fechas: [...new Set(l.map(x => x.fecha))].sort() })).sort((a, b) => b.fechas[b.fechas.length - 1].localeCompare(a.fechas[a.fechas.length - 1]));
  // A qué ticket sin sesiones se parece: mismo monto y fecha, o un Docto con un dígito distinto.
  const libres = T.filter(t => !t.aplicadas.length);
  sinTicket.forEach(x => {
    const ref = x.compra || x.fechas[0];
    x.sugeridos = libres.filter(t => t.tienda === x.tienda && lejos(t.fecha, ref) <= DIAS).map(t => {
      const m = x.monto > 0 && Math.abs(t.monto - x.monto) <= TOL, d = sinCeros(x.dcto).length >= 3 && distancia(sinCeros(t.dcto), sinCeros(x.dcto)) <= 1;
      return { id: t.id, p: (m ? 2 : 0) + (d ? 2 : 0) + (t.fecha === ref ? 1 : 0), ok: m || d };
    }).filter(y => y.ok).sort((a, b) => b.p - a.p).slice(0, 5).map(y => y.id);
  });
  return { tickets: T, sinTicket };
}
module.exports = { incluidas, cuadrar, citasPorTicket, sinCeros, doctosDe, codigosDe, buscarCodigo, CUADRA };
