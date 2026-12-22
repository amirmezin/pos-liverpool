// ─────────────────────────────────────────────────────────────────────────
// RECONOCIMIENTO FACIAL (en la tablet, con @vladmandic/face-api · red dlib)
//
// Todo el análisis corre en el navegador: la foto nunca sale para ser
// "reconocida" en otro lado. Al servidor solo llega la plantilla numérica
// (al registrar) y la foto de evidencia del check in.
//
// Corre en el procesador (WASM), NO en el chip gráfico. Con el motor
// anterior (human + WebGL) la tablet daba la misma plantilla para cualquier
// cara y todos salían como la misma persona. WASM da el mismo resultado en
// cualquier equipo.
//
// OJO: no hay prueba de vida. Una foto de la persona registrada puede pasar;
// para eso queda la foto de evidencia en cada intento.
// ─────────────────────────────────────────────────────────────────────────
(function () {
  const MODELO = 'dlib-128'; // el servidor solo entrega plantillas de este modelo
  const LARGO = 128;
  const AJUSTES = {
    // Parecido = 1 − distancia entre plantillas. Medido con 40 fotos de 8
    // personas: la misma persona da 0.45–0.70 (fotos de días distintos) y
    // dos personas distintas nunca pasaron de 0.37 (0.39 en la prueba dentro de la app).
    umbral: 0.50,        // parecido mínimo para aceptar a alguien
    zonaDuda: 0.44,      // entre esto y el umbral: "no estoy seguro" (sin sugerir nombre)
    margen: 0.06,        // ventaja mínima sobre el segundo más parecido
    cuadros: 5,          // cuadros buenos para decidir
    caraMinima: 0.16,    // cara mínima = 16% del lado corto del video
    caraMaxima: 0.85,    // más grande: demasiado cerca, sale cortada
    detMinima: 0.6       // confianza mínima de detección
  };
  let faceapi = null, cargando = null, opciones = null;

  async function cargar() {
    if (faceapi) return faceapi;
    if (cargando) return cargando;
    cargando = (async () => {
      const f = await import('/vendor/rostro/dist/face-api.esm.js');
      f.tf.setWasmPaths('/vendor/rostro/wasm/');
      if (!await f.tf.setBackend('wasm')) throw new Error('No se pudo iniciar el reconocimiento (WASM)');
      await f.tf.ready();
      await Promise.all(['tinyFaceDetector', 'faceLandmark68Net', 'faceRecognitionNet'].map(n => f.nets[n].loadFromUri('/vendor/rostro/model')));
      opciones = new f.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 });
      faceapi = f;
      return f;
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

  // Congela un cuadro del video: detección y plantilla salen de la misma imagen.
  const lienzo = document.createElement('canvas');
  function congelar(video) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    const k = Math.min(1, 1280 / Math.max(vw, vh));
    lienzo.width = Math.round(vw * k); lienzo.height = Math.round(vh * k);
    lienzo.getContext('2d').drawImage(video, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
  }

  // Analiza un cuadro y dice si sirve para comparar.
  async function analizar(video) {
    const f = await cargar();
    const cuadro = congelar(video);
    if (!cuadro) return { ok: false, motivo: 'Preparando cámara…' };
    const caras = await f.detectAllFaces(cuadro, opciones).withFaceLandmarks().withFaceDescriptors();
    if (!caras.length) return { ok: false, motivo: 'Acércate y mira a la cámara' };
    // Si hay gente atrás, cuenta la cara más grande (la más cercana).
    const c = caras.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
    const tam = Math.min(c.detection.box.width, c.detection.box.height) / Math.min(cuadro.width, cuadro.height);
    if (tam < AJUSTES.caraMinima) return { ok: false, motivo: 'Acércate un poco más' };
    if (tam > AJUSTES.caraMaxima) return { ok: false, motivo: 'Aléjate un poco de la tablet' };
    if (c.detection.score < AJUSTES.detMinima) return { ok: false, motivo: 'No te veo bien: mejora la luz o mira de frente' };
    const embedding = Array.from(c.descriptor);
    if (embedding.length !== LARGO || !embedding.every(Number.isFinite)) return { ok: false, motivo: 'Mira de frente a la cámara' };
    return { ok: true, embedding, tam };
  }

  function similitud(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) * (a[i] - b[i]);
    return Math.max(0, 1 - Math.sqrt(s));
  }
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
    base = base.filter(p => p.plantilla.length && p.plantilla.every(m => m.length === LARGO));
    const votos = [];
    let intentos = 0;
    while (votos.length < AJUSTES.cuadros && intentos < 60) {
      if (cancelado()) return { estado: 'cancelado' };
      intentos++;
      const a = await analizar(video);
      if (!a.ok) { alAvanzar(a.motivo); await espera(120); continue; }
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
      // Todas las muestras deben ser de la misma persona.
      if (muestras.length && puntaje(a.embedding, muestras) < AJUSTES.umbral - 0.05) { alAvanzar('Que solo salga una persona, mirando de frente', muestras.length); continue; }
      // Evita guardar dos muestras casi idénticas (salvo que ya se insistió).
      if (!flexible && repetidas < 6 && muestras.some(m => similitud(m, a.embedding) > 0.9)) { repetidas++; continue; }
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

  window.Rostro = { AJUSTES, cargar, abrirCamara, identificar, capturarMuestras, foto, modelo: MODELO };
})();
