// ─────────────────────────────────────────────────────────────────────────
// Voucher de Liverpool: lectura con IA y entrada de ventas desde el bot.
//
//  POST /api/leer-voucher   (tablet autorizada)
//     La tablet manda la foto del voucher y recibe monto, No. Dcto, tipo y
//     fecha para llenar la pantalla de "Registrar venta". Usa el mismo
//     criterio de lectura que el bot de WhatsApp (oliel-bot).
//
//  POST /api/bot/ventas     (solo el bot, con la llave BOT_LLAVE)
//     El bot registra aquí cada voucher que le mandan al grupo de WhatsApp
//     de la tienda. Si se repite el mismo mensaje (un "cambio" en el grupo),
//     actualiza la venta en lugar de crear otra. Si la tablet ya registró
//     ese No. Dcto en la tienda, no la duplica.
//
// Variables en Railway:
//   ANTHROPIC_API_KEY   llave de la IA (la misma del bot)
//   ANTHROPIC_MODELO    opcional, por defecto claude-sonnet-4-6
//   BOT_LLAVE           llave compartida con el bot (mínimo 16 caracteres)
// ─────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');

const PROMPT_VOUCHER = `Eres un asistente que extrae datos de tickets de venta y vouchers de pago (de tiendas tipo Liverpool u otras) a partir de una foto.

Devuelve EXCLUSIVAMENTE un objeto JSON válido, sin texto adicional, sin explicaciones, sin markdown, con esta forma exacta:

{
  "es_voucher": true/false,
  "monto": numero (sin signos de moneda, usa punto decimal) o null,
  "tipo_venta": "producto" | "servicio" | "mixto" | "desconocido",
  "productos": [ { "nombre": "string o null", "cantidad": numero o null, "codigo": "string o null" } ],
  "fecha_ticket": "fecha tal como aparece en el ticket, formato YYYY-MM-DD si es posible, si no null",
  "confianza": "alta" | "media" | "baja",
  "notas": "cualquier ambigüedad o texto poco legible, breve",
  "docto": "valor del campo DOCTO impreso en el ticket, como texto, o null si no aparece",
  "tda": "valor del campo TDA (número de tienda) impreso en el ticket, como texto, o null si no aparece",
  "term": "valor del campo TERM (terminal) impreso en el ticket, como texto, o null si no aparece",
  "vend": "valor del campo VEND (número de vendedor de Liverpool) impreso en el ticket, como texto, o null",
  "hora_ticket": "hora impresa en el ticket en formato HH:MM de 24 horas, o null",
  "ticket_regalo": true/false (true si el ticket dice "TICKET DE REGALO"),
  "monto_escrito_a_mano": true/false (true si el monto que diste viene escrito a mano y no impreso)
}

Reglas:
- Si la imagen NO es un ticket/voucher de venta al cliente, responde con "es_voucher": false y deja los demás campos en null o valores por defecto razonables. NO son tickets de venta: órdenes de compra o de consignación a proveedor, facturas, remisiones, listas de precios, hojas de servicio, cortes de caja o reportes. Un ticket de venta de Liverpool siempre trae la fila TERM / DOCTO / TDA / VEND.
- Si algún dato no es legible o no aparece, usa null en vez de inventar.
- IMPORTANTE sobre el monto: a veces el monto está escrito A MANO (con pluma/lápiz) en el ticket, no impreso. Esto es muy común en "Tickets de Regalo" de Liverpool: el monto a mano normalmente aparece ARRIBA del logo de Liverpool, en tinta (a veces azul), con números grandes tipo "$3,749". El resto del ticket (TERM, DOCTO, TDA, VEND, fecha, producto) viene impreso normal. Revisa el ticket completo con cuidado, incluyendo la parte de arriba, antes de decidir el monto. NUNCA pongas "monto": 0 a menos que el ticket diga literalmente $0.00 o 0. Si el número escrito a mano es ambiguo o difícil de leer, pon tu mejor estimación en "monto", baja "confianza" a "baja", y explica la ambigüedad en "notas" (por ejemplo: "monto escrito a mano, podría ser 450 o 480").
- El campo "VEND" es el número de vendedor de Liverpool (no su nombre): cópialo tal cual en "vend".
- La fecha y hora vienen al pie, junto a "CLIENTE" (ej. "DOM 15/NOV/2026 19:52" → fecha_ticket "2026-11-15", hora_ticket "19:52").
- Los campos TERM, DOCTO y TDA normalmente aparecen juntos en una fila cerca de la parte superior del ticket, con sus valores justo abajo de cada etiqueta (ej. "TERM 693, DOCTO 2607, TDA 0087"). Extrae TERM, DOCTO y TDA tal cual aparecen, como texto (no los combines ni los modifiques). El campo "DOCTO" (número de documento/transacción) es el que se usa para detectar tickets duplicados, así que es importante leerlo con cuidado.
- "tipo_venta" se determina por el número de SECCIÓN ("SECC") impreso junto al producto/concepto en el ticket:
  - SECC 706 → "producto"
  - SECC 708 → "servicio"
  - Si el ticket no muestra un número de sección reconocible, infierelo razonablemente del nombre del concepto, y si hay duda real, usa "desconocido".
- IMPORTANTE sobre "productos[].nombre": el nombre del producto/concepto va normalmente en 2 o 3 palabras (ej. "Contorno de ojos", "Gel conductor", "Crema facial"). Justo después del nombre suele venir información que NO es parte del nombre — como la palabra "con" seguida del número de SECCIÓN ("con SECC 706 N"), un código de producto, un código de marca entre paréntesis (ej. "(OLI)"), o un número largo de folio interno. NUNCA incluyas esa cola en el campo "nombre": corta el nombre justo donde termina el concepto en español, ANTES de la palabra "con SECC...", antes de cualquier paréntesis, y antes de cualquier código/número. Ejemplos:
  - "Gel conductor con SECC 706 N" → nombre correcto: "Gel conductor"
  - "Jabón facial anti (OLI)" → nombre correcto: "Jabón facial anti"
- IMPORTANTE sobre "productos[].codigo": justo debajo (o a un lado) del nombre del producto, normalmente aparece un número largo (8-12 dígitos, ej. "1190502861") — ese es el código/número de serie del producto. Captúralo por separado en el campo "codigo" (NUNCA pegado al nombre). Si el nombre se ve borroso o difícil de leer pero el código sí es legible, igual extrae el código en "codigo" y pon el nombre como null (no inventes el nombre). Si no encuentras ningún número de este tipo cerca del producto, deja "codigo" en null.
- No agregues ningún texto fuera del JSON.`;

module.exports = function montarVoucher(app, d) {
  const { erp, listaERP, conCache, fechaHoraMX, subirFoto, errorERP } = d;
  const configurado = () => d.ERP_CONFIGURADO;
  const enc = encodeURIComponent;
  const MODELO = process.env.ANTHROPIC_MODELO || 'claude-sonnet-4-6';

  // ── IA ────────────────────────────────────────────────────────────────
  async function leerConIA(dataUrl) {
    // ANTROPIC_API_KEY (sin H) también se acepta: así quedó escrita en Railway.
    const llave = String(process.env.ANTHROPIC_API_KEY || process.env.ANTROPIC_API_KEY || '').trim();
    if (!llave) { const e = new Error('La lectura con IA no está configurada (falta ANTHROPIC_API_KEY en Railway)'); e.estado = 503; throw e; }
    const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(dataUrl || ''));
    if (!m) { const e = new Error('La foto no llegó bien'); e.estado = 400; throw e; }
    let ultimo;
    for (let intento = 1; intento <= 2; intento++) {
      try {
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'x-api-key': llave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({
            model: MODELO, max_tokens: 1024, system: PROMPT_VOUCHER,
            messages: [{ role: 'user', content: [
              { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
              { type: 'text', text: 'Extrae los datos de este ticket/voucher.' },
            ] }],
          }),
          signal: AbortSignal.timeout(45000),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          const e = new Error('La IA respondió ' + r.status + (j.error && j.error.message ? ': ' + j.error.message : ''));
          e.estado = r.status === 401 || r.status === 403 ? 503 : 502;
          if (r.status < 500 && r.status !== 429) throw Object.assign(e, { final: true });
          throw e;
        }
        const texto = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
        const ini = texto.indexOf('{'), fin = texto.lastIndexOf('}');
        if (ini < 0 || fin <= ini) throw new Error('La IA no devolvió datos');
        return JSON.parse(texto.slice(ini, fin + 1));
      } catch (e) {
        ultimo = e;
        if (e.final) break;
        if (intento < 2) await new Promise(r => setTimeout(r, 1500));
      }
    }
    throw ultimo;
  }

  // Normaliza lo que lee la IA a lo que usa la pantalla de venta.
  function aVenta(x) {
    const tipo = x.tipo_venta === 'servicio' ? 'servicio' : x.tipo_venta === 'producto' ? 'mercancia' : null;
    const monto = Number(x.monto);
    return {
      esVoucher: x.es_voucher !== false,
      monto: monto > 0 ? Math.round(monto * 100) / 100 : null,
      dcto: x.docto ? String(x.docto).trim() : '',
      tda: x.tda ? String(x.tda).trim() : '',
      tipo,
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(String(x.fecha_ticket || '')) ? x.fecha_ticket : '',
      confianza: x.confianza || 'desconocida',
      notas: x.notas || '',
      term: x.term ? String(x.term).trim() : '',
      vend: x.vend ? String(x.vend).trim() : '',
      hora: /^\d{1,2}:\d{2}$/.test(String(x.hora_ticket || '')) ? String(x.hora_ticket).padStart(5, '0') : '',
      regalo: !!x.ticket_regalo,
      montoAMano: !!x.monto_escrito_a_mano,
      productos: Array.isArray(x.productos) ? x.productos.filter(p => p && (p.nombre || p.codigo)).map(p => ({ nombre: p.nombre || '', cantidad: Number(p.cantidad) || 1, codigo: p.codigo || '' })) : [],
    };
  }

  app.post('/api/leer-voucher', async (req, res) => {
    try {
      const leido = aVenta(await leerConIA(req.body && req.body.foto));
      console.log(`[voucher] ${req.tienda || 'sin tienda'}: dcto ${leido.dcto || '—'} · $${leido.monto ?? '—'} · ${leido.tipo || '¿?'} · confianza ${leido.confianza}`);
      res.json(Object.assign({ ok: true }, leido));
    } catch (e) {
      console.error('[voucher] lectura:', e.message);
      res.status(e.estado || 502).json({ ok: false, error: e.message });
    }
  });

  // ── Entrada del bot ──────────────────────────────────────────────────
  const quitarAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  const digitos = (s) => String(s || '').replace(/\D/g, '').slice(-10);

  function llaveCorrecta(req) {
    const esperada = String(process.env.BOT_LLAVE || '');
    const dada = String(req.get('X-Bot-Llave') || '');
    if (esperada.length < 16 || esperada.length !== dada.length) return false;
    return crypto.timingSafeEqual(Buffer.from(esperada), Buffer.from(dada));
  }

  // "Tezontle" (como lo nombra el bot) → "Liverpool Tezontle" (Branch de ERPNext).
  async function tiendaERP(sucursal) {
    const tiendas = await conCache('tiendas', 5 * 60 * 1000, () => listaERP('Branch', ['name'], [['name', 'like', 'Liverpool %']]));
    const buscada = quitarAcentos(sucursal).replace(/^liverpool /, '');
    const t = tiendas.find(x => quitarAcentos(x.name).replace(/^liverpool /, '') === buscada);
    return t ? t.name : null;
  }

  // Vendedor del bot (nombre fijo + teléfono de WhatsApp) → empleado de ERPNext.
  async function buscarEmpleado(tienda, nombre, telefono) {
    const campos = ['name', 'employee_name', 'first_name', 'last_name', 'cell_number', 'designation', 'branch'];
    const lista = await conCache('vendbot:' + tienda, 60 * 1000, async () => {
      const [vend, ger] = await Promise.all([
        d.personalPOS.vendedores(tienda, campos, true),
        listaERP('Employee', campos, [['status', '=', 'Active'], ['designation', '=', 'Gerente Liverpool']]),
      ]);
      return vend.concat(ger);
    });
    const tel = digitos(telefono);
    if (tel.length === 10) {
      const porTel = lista.filter(e => digitos(e.cell_number) === tel);
      if (porTel.length === 1) return porTel[0];
    }
    const buscadas = quitarAcentos(nombre).split(' ').filter(p => p.length > 1);
    if (buscadas.length < 2) return null;
    const coinciden = lista.filter(e => {
      const pal = new Set(quitarAcentos([e.first_name, e.last_name, e.employee_name].filter(Boolean).join(' ')).split(' '));
      return buscadas.every(p => pal.has(p));
    });
    return coinciden.length === 1 ? coinciden[0] : null;
  }

  app.post('/api/bot/ventas', async (req, res) => {
    if (!llaveCorrecta(req)) return res.status(401).json({ ok: false, error: 'Llave del bot incorrecta' });
    if (!configurado()) return res.status(400).json({ ok: false, error: 'ERPNext no está configurado' });
    const b = req.body || {};
    try {
      if (!b.idLocal) return res.status(400).json({ ok: false, error: 'Falta el identificador del mensaje' });
      const tienda = await tiendaERP(b.sucursal);
      if (!tienda) return res.status(422).json({ ok: false, error: `No existe la tienda "Liverpool ${b.sucursal}" en ERPNext` });
      const monto = Number(b.monto) > 0 ? Number(b.monto) : 0;
      const dcto = String(b.dcto || '').trim().slice(0, 60);
      const idLocal = String(b.idLocal).slice(0, 80);
      const empleado = await buscarEmpleado(tienda, b.vendedor, b.telefono);
      const origen = b.origen === 'Historial Sheet' ? 'Historial Sheet' : 'WhatsApp';
      const notas = [origen === 'WhatsApp' ? 'Registrada por el bot de WhatsApp' : 'Pasada del historial del Google Sheet del bot'];
      if (b.notas) notas.push(String(b.notas).slice(0, 300));
      if (!empleado) notas.push(`Vendedor sin identificar en ERPNext: ${b.vendedor || '—'} (${b.telefono || 'sin teléfono'})`);
      if (!monto) notas.push('Sin monto legible');
      // La foto del historial quedó en WhatsApp: ahí solo cuentan vendedor y monto.
      const porVerificar = (!empleado || !monto || (origen === 'WhatsApp' && !b.foto)) ? 1 : 0;
      const corto = (v, n) => String(v || '').trim().slice(0, n);
      const productos = corto(b.productos, 400);
      const campos = {
        monto, dcto,
        tipo: b.tipo === 'servicio' ? 'Servicio' : 'Mercancía',
        vendedores: empleado ? [{ empleado: empleado.name, porcentaje: 100 }] : [],
        por_verificar: porVerificar,
        // Campos del ticket (los ignora ERPNext si todavía no existen en Venta Liverpool).
        origen,
        ticket_term: corto(b.term, 20), ticket_tda: corto(b.tda, 20), ticket_vend: corto(b.vend, 30),
        ticket_productos: [productos, corto(b.codigos, 200) ? 'Códigos: ' + corto(b.codigos, 200) : ''].filter(Boolean).join(' · '),
        lectura_confianza: corto(b.confianza, 20),
        lectura_notas: [b.montoAMano ? 'Monto escrito a mano' : '', b.regalo ? 'Ticket de regalo' : '', b.tipoLeido && !/^(producto|servicio)$/i.test(b.tipoLeido) ? 'Tipo leído: ' + b.tipoLeido : '', corto(b.notas, 300)].filter(Boolean).join(' · '),
        vendedor_bot: corto(b.vendedor, 140),
      };
      if (/^\d{1,2}:\d{2}$/.test(String(b.hora || ''))) campos.hora = String(b.hora).padStart(5, '0') + ':00';
      else if (b.fechaRegistro && !isNaN(Date.parse(b.fechaRegistro))) {
        // Historial sin hora del ticket: se usa la hora en que el bot lo registró (hora del centro).
        campos.hora = new Date(b.fechaRegistro).toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false });
      }

      // ¿Ya existe esta venta del bot? (un "cambio" en el grupo) → se actualiza.
      const propia = await listaERP('Venta Liverpool', ['name', 'estado', 'revisado_en', 'nota_inventario'], [['id_local', '=', idLocal]]);
      if (propia.length) {
        if (propia[0].estado === 'Cancelada') return res.json({ ok: true, id: propia[0].name, cancelada: true });
        // Alguien ya corrigió este ticket a mano: el cambio del grupo no lo pisa,
        // vuelve a quedar por revisar con el aviso.
        if (propia[0].revisado_en) {
          const aviso = `Llegó un cambio por WhatsApp después de revisarse: $${monto} · Dcto ${dcto || '—'} · ${b.vendedor || 'sin vendedor'}`;
          if (!String(propia[0].nota_inventario || '').includes(aviso)) await erp(`/api/resource/Venta%20Liverpool/${enc(propia[0].name)}`, { method: 'PUT', body: JSON.stringify({ por_verificar: 1, nota_inventario: [propia[0].nota_inventario, aviso].filter(Boolean).join(' · ') }) });
          return res.json({ ok: true, id: propia[0].name, actualizada: false, revisada: true, porVerificar: true });
        }
        // La foto ya se subió la primera vez: aquí solo cuentan vendedor y monto.
        const porVerificarCambio = (!empleado || !monto) ? 1 : 0;
        notas.push('Sin artículos: no se descontó del inventario');
        await erp(`/api/resource/Venta%20Liverpool/${enc(propia[0].name)}`, { method: 'PUT', body: JSON.stringify(Object.assign({}, campos, { por_verificar: porVerificarCambio, nota_inventario: notas.join(' · ') })) });
        console.log(`[bot] Venta ${propia[0].name} actualizada · $${monto} · ${empleado ? empleado.name : 'sin vendedor'}`);
        return res.json({ ok: true, id: propia[0].name, actualizada: true, vendedor: empleado ? empleado.name : null, porVerificar: !!porVerificarCambio });
      }

      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? b.fecha : fechaHoraMX().slice(0, 10);

      // ¿Ya está este ticket (misma tienda + Docto + fecha)? → no se duplica.
      // Se compara sin ceros a la izquierda ("0535" = "535").
      if (dcto) {
        const sinCeros = (x) => String(x || '').trim().replace(/^0+(?=\d)/, '');
        const mismas = await listaERP('Venta Liverpool', ['name', 'dcto', 'fecha'], [['tienda', '=', tienda], ['dcto', 'like', '%' + sinCeros(dcto)], ['estado', '!=', 'Cancelada'], ['fecha', '=', fecha]], { limit_page_length: '50' });
        const previa = mismas.find(x => sinCeros(x.dcto) === sinCeros(dcto));
        if (previa) return res.json({ ok: true, id: previa.name, repetida: true });
      }

      notas.push('Sin artículos: no se descontó del inventario');
      const venta = (await erp('/api/resource/Venta%20Liverpool', { method: 'POST', body: JSON.stringify(Object.assign({
        tienda, fecha, hora: fechaHoraMX().slice(11, 19), estado: 'Registrada', metodo: 'Foto del voucher', id_local: idLocal,
        registrado_en: fechaHoraMX(),
        articulos: [], nota_inventario: notas.join(' · '),
      }, campos)) })).data;
      let foto = false;
      if (b.foto) { try { foto = await subirFoto(b.foto, 'Venta Liverpool', venta.name, `voucher-${venta.name}.jpg`); } catch (e) { console.error('[bot] foto:', e.message); } }
      console.log(`[bot] Venta ${venta.name} · ${tienda} · dcto ${dcto || '—'} · $${monto} · ${empleado ? empleado.name : 'sin vendedor'}`);
      res.json({ ok: true, id: venta.name, creada: true, vendedor: empleado ? empleado.name : null, porVerificar: !!porVerificar, foto });
    } catch (e) {
      if (e.cuerpo) {
        console.error('[bot] ERPNext:', e.message, JSON.stringify(e.cuerpo).slice(0, 300));
        return res.status(422).json({ ok: false, error: 'ERPNext no aceptó la venta: ' + e.message });
      }
      errorERP(res, e);
    }
  });
  return { leerConIA, aVenta, buscarEmpleado, tiendaERP };
};
