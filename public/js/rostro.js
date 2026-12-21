// ─────────────────────────────────────────────────────────────────────────
// RECONOCIMIENTO FACIAL (en la tablet, con @vladmandic/human)
//
// Todo el análisis corre en el navegador: la foto nunca sale para ser
// "reconocida" en otro lado. Al servidor solo llega la plantilla numérica
// (al registrar) y la foto de evidencia del check in.
//
// Precisión: se compara solo contra el personal de la tienda, con umbral +
// margen contra el segundo más parecido, varios cuadros por decisión y
// prueba de vida (anti-foto) en cada cuadro.
// ─────────────────────────────────────────────────────────────────────────
(function () {
  const VERSION_HUMAN = '3.3.6';
  const BASE = '/vendor/human';
  const AJUSTES = {
    // Calibrado con los registros reales: las muestras de una misma persona
    // dan 0.85–1.00 entre sí. Una cara distinta puede llegar a ~0.6.
    umbral: 0.72,        // similitud mínima para aceptar a alguien (0..1)
    zonaDuda: 0.62,      // entre esto y el umbral: "no estoy seguro" (sin sugerir nombre)
    margen: 0.08,        // ventaja mínima sobre el segundo más parecido
    cuadros: 5,          // cuadros buenos para decidir
    caraMinima: 0.16,    // cara mínima = 16% del lado corto del video (~1 m de la tablet)
    caraMaxima: 0.75,    // más grande: demasiado cerca, sale cortada
    detMinima: 0.75,     // confianza mínima de detección
    real: 0.5,           // anti-foto: probabilidad mínima de cara real
    vivo: 0.5            // prueba de vida mínima
  };
  let human = null, cargando = null;

  async function cargar() {
    if (human) return human;
    if (cargando) return cargando;
    cargando = (async () => {
      const mod = await import(BASE + '/dist/human.esm.js');
      const Human = mod.Human || mod.default;
      human = new Human({
        modelBasePath: BASE + '/models/',
        backend: 'webgl',
        cacheSensitivity: 0,
        face: {
          enabled: true,
          detector: { rotation: false, maxDetected: 1, minConfidence: 0.5, return: false },
          mesh: { enabled: true },
          iris: { enabled: false },
          description: { enabled: true },
          emotion: { enabled: false },
          antispoof: { enabled: true },
          liveness: { enabled: true }
        },
        body: { enabled: false }, hand: { enabled: false }, object: { enabled: false },
        gesture: { enabled: false }, segmentation: { enabled: false }
      });
      await human.load();
      await human.warmup();
      return human;
    })();
    try { return await cargando; } finally { cargando = null; }
  }

  // cual: 'user' (frontal) o 'environment' (trasera). La trasera se exige con
  // exact: si la tablet no la tiene, falla en vez de abrir otra sin avisar.
  async function abrirCamara(video, cual) {
    const trasera = cual === 'environment';
    const flujo = await navigator.mediaDevices.getUserMedia({ video: trasera
      ? { facingMode: { exact: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = flujo;
    await new Promise(r => { if (video.readyState >= 2) r(); else video.onloadeddata = () => r(); });
    return flujo;
  }

  // Analiza un cuadro y dice si sirve para comparar.
  async function analizar(video) {
    const h = await cargar();
    const res = await h.detect(video);
    const caras = res.face || [];
    if (!caras.length) return { ok: false, motivo: 'Acércate y mira a la cámara' };
    if (caras.length > 1) return { ok: false, motivo: 'Solo una persona frente a la cámara' };
    const c = caras[0];
    // El tamaño se mide relativo al cuadro: así funciona igual con cámaras
    // de 480p o de 720p (antes eran 150 px fijos y había que acercarse mucho).
    const lado = Math.min(video.videoWidth || 640, video.videoHeight || 480);
    const tam = Math.min(c.box[2], c.box[3]) / lado;
    if (tam < AJUSTES.caraMinima) return { ok: false, motivo: 'Acércate un poco más' };
    if (tam > AJUSTES.caraMaxima) return { ok: false, motivo: 'Aléjate un poco de la tablet' };
    if ((c.boxScore || c.score) < AJUSTES.detMinima) return { ok: false, motivo: 'No te veo bien: mejora la luz o mira de frente' };
    if (!c.embedding || !c.embedding.length) return { ok: false, motivo: 'Mira de frente a la cámara' };
    const real = c.real == null ? 1 : c.real, vivo = c.live == null ? 1 : c.live;
    return { ok: true, embedding: Array.from(c.embedding), real, vivo, tam };
  }

  function similitud(a, b) { return human.match.similarity(a, b); }
  // Persona más parecida y la segunda. El puntaje de cada persona es el
  // promedio de sus 3 muestras más parecidas (no la mejor sola): una cara
  // ajena puede pegarle por casualidad a una muestra, pero no a tres.
  function puntaje(embedding, plantilla) {
    const s = plantilla.map(m => similitud(embedding, m)).sort((x, y) => y - x).slice(0, 3);
    return s.reduce((a, x) => a + x, 0) / s.length;
  }
  function comparar(embedding, base) {
    const puntajes = base.map(p => ({ empleado: p.empleado, sim: puntaje(embedding, p.plantilla) }))
      .sort((x, y) => y.sim - x.sim);
    return { mejor: puntajes[0] || null, segundo: puntajes[1] || null };
  }

  // Identifica a alguien con varios cuadros seguidos. Llama a alAvanzar con
  // mensajes para la pantalla. Devuelve { estado, empleado, similitud }.
  async function identificar(video, base, alAvanzar, cancelado) {
    const votos = [];
    let intentos = 0, sinVida = 0;
    while (votos.length < AJUSTES.cuadros && intentos < 60) {
      if (cancelado()) return { estado: 'cancelado' };
      intentos++;
      const a = await analizar(video);
      if (!a.ok) { alAvanzar(a.motivo); await espera(120); continue; }
      if (a.real < AJUSTES.real || a.vivo < AJUSTES.vivo) { sinVida++; alAvanzar('Mira a la cámara y parpadea'); if (sinVida > 15) return { estado: 'sin_vida' }; await espera(120); continue; }
      if (!base.length) return { estado: 'sin_registros', embedding: a.embedding };
      votos.push(comparar(a.embedding, base));
      alAvanzar('Reconociendo… ' + Math.round(votos.length / AJUSTES.cuadros * 100) + '%');
    }
    if (votos.length < AJUSTES.cuadros) return { estado: 'sin_cara' };
    // Decide por mayoría y promedio de similitud.
    const cuenta = {};
    votos.forEach(v => { if (v.mejor) { const k = v.mejor.empleado; (cuenta[k] = cuenta[k] || []).push(v); } });
    const [empleado, lista] = Object.entries(cuenta).sort((x, y) => y[1].length - x[1].length)[0];
    const prom = (arr) => arr.reduce((s, x) => s + x, 0) / arr.length;
    const sim = prom(lista.map(v => v.mejor.sim));
    const seg = prom(lista.map(v => (v.segundo ? v.segundo.sim : 0)));
    const mayoria = lista.length >= Math.ceil(AJUSTES.cuadros * 0.8);
    if (mayoria && sim >= AJUSTES.umbral && sim - seg >= AJUSTES.margen) return { estado: 'reconocido', empleado, similitud: Number(sim.toFixed(3)) };
    // En la duda no se dice a quién se parece: así nadie confirma un nombre ajeno.
    if (sim >= AJUSTES.zonaDuda) return { estado: 'dudoso', similitud: Number(sim.toFixed(3)) };
    return { estado: 'desconocido', similitud: Number(sim.toFixed(3)) };
  }

  // Captura N muestras buenas para registrar un rostro.
  // Pide giros suaves para que las muestras no sean idénticas, pero no se
  // atora: si una postura no sale en unos segundos, toma la cara como venga.
  // Tope total de 60 s; con al menos 3 muestras buenas el registro sirve.
  async function capturarMuestras(video, n, alAvanzar, cancelado) {
    const indicaciones = ['Mira de frente', 'Gira apenas a tu izquierda', 'Gira apenas a tu derecha', 'Sube un poco la barbilla', 'De frente otra vez'];
    const muestras = [];
    const inicio = Date.now();
    let desdePaso = Date.now(), repetidas = 0;
    while (muestras.length < n && Date.now() - inicio < 60000) {
      if (cancelado()) return null;
      const paso = indicaciones[muestras.length % indicaciones.length];
      const flexible = Date.now() - desdePaso > 8000; // ya esperó 8 s esa postura
      alAvanzar(flexible ? 'Mira a la cámara' : paso, muestras.length);
      await espera(350);
      const a = await analizar(video);
      if (!a.ok) { alAvanzar(a.motivo, muestras.length); continue; }
      if (a.real < AJUSTES.real || a.vivo < AJUSTES.vivo) { alAvanzar('Mira a la cámara y parpadea', muestras.length); continue; }
      // Evita guardar dos muestras casi idénticas (salvo que ya se insistió).
      if (!flexible && repetidas < 6 && muestras.some(m => similitud(m, a.embedding) > 0.985)) { repetidas++; continue; }
      muestras.push(a.embedding.map(x => Math.round(x * 10000) / 10000));
      desdePaso = Date.now(); repetidas = 0;
    }
    alAvanzar(muestras.length >= 3 ? '¡Listo!' : 'No se pudieron tomar suficientes muestras', muestras.length);
    return muestras.length >= Math.min(3, n) ? muestras : null;
  }

  function foto(video, ancho) {
    const w = ancho || 480, k = w / (video.videoWidth || 640);
    const c = document.createElement('canvas'); c.width = w; c.height = Math.round((video.videoHeight || 480) * k);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }
  function espera(ms) { return new Promise(r => setTimeout(r, ms)); }

  window.Rostro = { AJUSTES, cargar, abrirCamara, identificar, capturarMuestras, foto, modelo: 'human-' + VERSION_HUMAN + '/faceres' };
})();
