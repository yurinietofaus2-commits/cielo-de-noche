// «Apuntar con el móvil»: el mapa sigue la orientación del teléfono. Es opcional: el mapa funciona igual sin esto.
// Ejes del mapa: x norte, y oeste, z cenit. Ejes del móvil: x derecha, y arriba, z hacia quien mira.
const Orienta = (() => {
  const R = Math.PI / 180, mod = a => ((a % 360) + 540) % 360 - 180;
  // ángulos del móvil -> hacia dónde mira la pantalla (f), su derecha (r) y su arriba (u), en ejes del mapa
  function ejes(alfa, beta, gamma, giro = 0) {
    const [ca, sa, cb, sb, cg, sg] = [Math.cos(alfa * R), Math.sin(alfa * R), Math.cos(beta * R), Math.sin(beta * R), Math.cos(gamma * R), Math.sin(gamma * R)];
    const M = [[ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg], [sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg], [-cb * sg, sb, cb * cg]]; // este, norte, arriba
    const v = (x, y, z) => { const e = M.map(m => m[0] * x + m[1] * y + m[2] * z); return [e[1], -e[0], e[2]]; }, c = Math.cos(giro * R), s = Math.sin(giro * R);
    return { f: v(0, 0, -1), r: v(c, -s, 0), u: v(s, c, 0) };
  }
  const giraAz = (v, g) => { const c = Math.cos(g * R), s = Math.sin(g * R); return [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]]; }; // suma g grados al acimut
  function declina(la, lo) { // interpola en la rejilla de 5 grados
    const y = (Math.max(-85, Math.min(85, la)) + 85) / 5, x = (((lo + 180) % 360 + 360) % 360) / 5, i = Math.min(33, Math.floor(y)), j = Math.min(71, Math.floor(x)), a = y - i, b = x - j, D = DECLINACION, q = D[i][j], n = v => q + mod(v - q);
    return q * (1 - a) * (1 - b) + n(D[i + 1][j]) * a * (1 - b) + n(D[i][j + 1]) * (1 - a) * b + n(D[i + 1][j + 1]) * a * b;
  }
  return { ejes, giraAz, declina, mod };
})();

function Apuntar(C) {
  const $ = i => document.getElementById(i), { mod } = Orienta, hay = 'DeviceOrientationEvent' in window && matchMedia('(pointer:coarse)').matches && !window.claude?.use;
  let fijo = false, on = false, meta = null, base = null, desvio = null, ajuste = 0, absoluto = false, ultimo = 0, luz = null, cal = null, reloj = 0, aviso = 0;
  const altaz = v => ({ alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / Math.PI * 180, az: (Math.atan2(-v[1], v[0]) / Math.PI * 180 + 360) % 360 });
  function lee(e) {
    if (!on || e.beta == null || e.gamma == null || e.alpha == null) return;
    const abs = e.type === 'deviceorientationabsolute' || e.absolute === true, ios = Number.isFinite(e.webkitCompassHeading);
    if (abs) absoluto = true; else if (absoluto) return; // si hay lectura absoluta, se ignora la relativa
    if (abs) desvio = 0;
    else if (ios && !fijo && e.beta > 15 && e.beta < 78 && Math.abs(e.gamma) < 40 && !(e.webkitCompassAccuracy < 0)) { // iPhone: la brújula solo es de fiar con el móvil algo inclinado; el resto lo lleva el giroscopio
      const d = mod(e.webkitCompassHeading - (360 - e.alpha)); desvio = desvio == null ? d : desvio + mod(d - desvio) * .06;
    }
    ultimo = performance.now();
    const giro = screen.orientation?.angle ?? window.orientation ?? 0, E = Orienta.ejes(e.alpha, e.beta, e.gamma, giro), l = C.lugar(), g = (desvio ?? 0) + Orienta.declina(l[1], l[2]) + ajuste;
    meta = { f: Orienta.giraAz(E.f, g), r: Orienta.giraAz(E.r, g), u: Orienta.giraAz(E.u, g) };
  }
  const une = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function paso() { // suaviza el temblor de la mano
    if (!on || !meta) return null;
    if (!base) base = meta; else { const k = .16, m = (a, b) => a.map((x, i) => x + (b[i] - x) * k), f = une(m(base.f, meta.f)), r = une(cruz(f, une(m(base.u, meta.u)))); base = { f, r, u: cruz(r, f) }; }
    return { base, ...altaz(base.f) };
  }
  function di(t, ms) { clearTimeout(aviso); const c = $('cal'); c.innerHTML = t; c.classList.toggle('abajo', !!cal); c.hidden = !t; if (t && ms) aviso = setTimeout(() => { if (!cal) c.hidden = true; }, ms); }
  function botones() { $('apunta').setAttribute('aria-pressed', on); $('apunta').textContent = on ? 'Dejar de apuntar' : 'Apuntar con el móvil'; $('calibra').hidden = !on; }
  async function enciende() {
    try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return di('Sin ese permiso no puedo leer la brújula. El resto del mapa funciona igual.', 6000); } catch { return di('No he podido leer la brújula. El resto del mapa funciona igual.', 6000); }
    if (fijo) { fijo = false; ajuste = 0; } // sin norte propio, cada vez se empieza de cero
    on = true; meta = base = desvio = null; absoluto = false; ultimo = 0; addEventListener('deviceorientationabsolute', lee); addEventListener('deviceorientation', lee);
    navigator.wakeLock?.request('screen').then(w => { if (on) luz = w; else w.release(); }).catch(() => {});
    botones(); C.empieza(); di('Levanta el móvil hacia el cielo, como si fueras a hacer una foto.', 5000);
    clearTimeout(reloj); reloj = setTimeout(() => {
      if (!on) return; if (!ultimo) { apaga(); di('Este móvil o este navegador no deja leer la brújula. El resto del mapa funciona igual.', 7000); }
      else if (!absoluto && desvio == null) di('Tu móvil no sabe dónde está el norte. Inclínalo un poco, como para leer, o toca <b>Calibrar</b>.', 8000);
    }, 2500);
  }
  function apaga(texto) { if (!on) return; on = false; meta = base = null; cal = null; removeEventListener('deviceorientationabsolute', lee); removeEventListener('deviceorientation', lee); clearTimeout(reloj); luz?.release().catch(() => {}); luz = null; botones(); C.acaba(); di(texto || '', 3500); }
  // calibrar: se centra un astro conocido y se corrige la diferencia
  function calibra(i = 0) {
    const L = C.referencias(); if (!L.length) { cal = null; return di('Ahora no hay ningún astro brillante a buena altura para calibrar. Prueba a mover el móvil dibujando un ocho.', 7000); }
    cal = L[i % L.length]; const n = C.nombre(cal), art = cal.id === 'Moon' ? 'la Luna' : n;
    di(`<span>Mira ${cal.id === 'Moon' ? 'la Luna' : `<b>${n}</b>`} de verdad en el cielo, apunta el móvil hacia ${art === 'la Luna' ? 'ella' : 'allí'} y, con el círculo encima, toca <b>Ya está</b>.</span><span class="fila"><button class="fuerte" data-ya>Ya está</button>${L.length > 1 ? `<button data-otro="${i + 1}">Usar otro astro</button>` : ''}<button data-no>Cancelar</button></span>`);
  }
  $('cal').addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    if ('otro' in d) calibra(+d.otro); else if ('no' in d) { cal = null; di(''); }
    else if ('ya' in d && cal && meta) { const c = mod(C.azimut(cal) - altaz(meta.f).az); ajuste = mod(ajuste + c); if (!absoluto && desvio == null) { desvio = 0; fijo = true; } base = null; cal = null; di(`Brújula corregida ${Math.round(Math.abs(c))} grados.`, 3500); }
  });
  $('apunta').hidden = !hay; $('apunta').onclick = () => on ? apaga() : enciende(); $('calibra').onclick = () => calibra();
  document.addEventListener('visibilitychange', () => { if (on && !document.hidden) navigator.wakeLock?.request('screen').then(w => luz = w).catch(() => {}); });
  return { hay, on: () => on, paso, apaga, calibrando: () => cal };
}
