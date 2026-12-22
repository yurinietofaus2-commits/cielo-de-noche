{
const A = Astronomy, $ = i => document.getElementById(i), R = Math.PI / 180, MIN = 6e4, H = 36e5, DIA = 864e5;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = (x, d = 0) => (+x).toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d }).replace('-', '−');
const redondo = x => { const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return num(Math.round(x / p) * p, x < 10 ? 1 : 0); };
const MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const RUMBO = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const rumbo = az => RUMBO[Math.round(az / 45) % 8];
const GRIEGO = { α: 'Alfa', β: 'Beta', γ: 'Gamma', δ: 'Delta', ε: 'Épsilon', ζ: 'Zeta', η: 'Eta', θ: 'Theta', ι: 'Iota', κ: 'Kappa', λ: 'Lambda', μ: 'Mu', ν: 'Nu', ξ: 'Xi', ο: 'Ómicron', π: 'Pi', ρ: 'Rho', σ: 'Sigma', τ: 'Tau', υ: 'Ípsilon', φ: 'Fi', χ: 'Ji', ψ: 'Psi', ω: 'Omega' };
const calma = matchMedia('(prefers-reduced-motion:reduce)').matches;
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem('cielo.' + k)) ?? d; } catch { return d; } };
const graba = (k, v) => { try { localStorage.setItem('cielo.' + k, JSON.stringify(v)); } catch {} };

/* ---------- estado ---------- */
const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
const detecta = () => { const l = LUGARES.find(l => l[3] === zona), z = ZONAS[zona]; return l ? [...l] : z ? [zona.split('/').pop().replace(/_/g, ' '), ...z, zona] : [...LUGARES[0]]; };
let lugar = lee('lugar', null) || detecta();
let obs = new A.Observer(lugar[1], lugar[2], 0);
let capas = { lineas: true, nombres: true, estrellas: true, via: true, profundo: true, sat: true, lluvias: true, suelo: true, facil: true, figuras: true, ecl: false, roja: false, ...lee('capas', {}), facil: true }; // siempre se abre en vista fácil
let aprendidas = new Set(lee('aprendidas', []));
let t = Date.now(), cam = { az: 140, alt: 35, fov: 85 }, sel = null, tab = 'juntos', J = null, paso = 0, juego = null, sobre = null;
let STARS = [], CON = {}, VIA = [], SATS = [], porHip = {}, sucio = true, W = 1, Hh = 1, S = 1, cx = 0, cy = 0, hits = [], M = null, cuerpos = {}, listo = false;

/* ---------- horas en la zona del lugar ---------- */
const partes = (ms, o) => new Intl.DateTimeFormat('es-ES', { timeZone: lugar[3], ...o }).format(ms);
const hora = ms => partes(ms, { hour: '2-digit', minute: '2-digit' });
const dia = ms => partes(ms, { weekday: 'long', day: 'numeric', month: 'long' });
const clave = ms => partes(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });
const cuando = ms => { const k = clave(ms); return (clave(t) !== clave(Date.now()) ? dia(ms) : k === clave(t) ? 'hoy' : k === clave(t + DIA) ? 'mañana' : k === clave(t - DIA) ? 'ayer' : dia(ms)) + ' a las ' + hora(ms); };
function local(ms) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: lugar[3], year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; }
function aUTC(s) { const g = Date.parse(s + 'Z'); let u = g; for (let i = 0; i < 2; i++) u = g - (Date.parse(local(u) + 'Z') - u + u % MIN); return u; }

/* ---------- vectores: x norte, y oeste, z cenit ---------- */
const vec = (lon, lat) => { const c = Math.cos(lat * R); return [c * Math.cos(lon * R), c * Math.sin(lon * R), Math.sin(lat * R)]; };
const dir = (az, alt) => vec(-az, alt);
const gira = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
const vuelve = (m, v) => m.map(f => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]);
const altaz = v => ({ alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / R, az: (Math.atan2(-v[1], v[0]) / R + 360) % 360 });
const matriz = ms => A.Rotation_EQJ_HOR(A.MakeTime(new Date(ms)), obs).rot;
const solAlt = ms => { const T = A.MakeTime(new Date(ms)), e = A.Equator('Sun', T, obs, true, true); return A.Horizon(T, obs, e.ra, e.dec).altitude; };
const eqCuerpo = (b, ms) => { const e = A.Equator(b, A.MakeTime(new Date(ms)), obs, false, true); return { v: vec(e.ra * 15, e.dec), ra: e.ra * 15, dec: e.dec, dist: e.dist }; };

const memoMag = {}; // el brillo de un planeta cambia despacio: basta calcularlo una vez por hora
function magDe(b) { const k = b + Math.floor(t / H); return memoMag[k] ??= A.Illumination(b, A.MakeTime(new Date(t))).mag; }
function calcula() {
  M = matriz(t);
  for (const b in CUERPOS) { const e = eqCuerpo(b, t); cuerpos[b] = { ...e, h: gira(M, e.v), mag: b === 'Sun' ? -27 : magDe(b) }; }
  for (const s of SATS) s.p = posSat(s, t);
  sucio = true;
}

/* ---------- satélites ---------- */
function leeTLE(txt) {
  const L = txt.split(/\r?\n/).map(x => x.trimEnd()).filter(x => x.trim()), out = [];
  const ok = l => l.length >= 69 && [...l.slice(0, 68)].reduce((a, c) => a + (c >= '0' && c <= '9' ? +c : c === '-' ? 1 : 0), 0) % 10 === +l[68];
  for (let i = 0; i < L.length - 1; i++) if (/^1 /.test(L[i]) && /^2 /.test(L[i + 1]) && ok(L[i]) && ok(L[i + 1])) {
    const rec = satellite.twoline2satrec(L[i], L[i + 1]), id = +rec.satnum, n = i && !/^[12] /.test(L[i - 1]) ? L[i - 1].replace(/^0 /, '').trim() : 'Satélite ' + id;
    out.push({ k: 'sat', id, nombre: SAT_TXT[id]?.[0] || n, texto: SAT_TXT[id]?.[1] || 'Satélite añadido por ti.', rec, epoca: (rec.jdsatepoch + (rec.jdsatepochF || 0) - 2440587.5) * DIA });
  }
  return out;
}
function cargaSats() {
  const m = new Map(leeTLE(TLES).map(s => [s.id, s]));
  for (const s of [...leeTLE(lee('tleAuto', '')), ...leeTLE(lee('tle', ''))]) if (!m.has(s.id) || s.epoca > m.get(s.id).epoca) m.set(s.id, s);
  SATS = [...m.values()];
}
const viejo = (s, ms) => Math.abs(ms - s.epoca) / DIA;
function posSat(s, ms) {
  if (viejo(s, ms) > 30) return null;
  const d = new Date(ms), r = satellite.propagate(s.rec, d); if (!r || !r.position) return null;
  const g = satellite.gstime(d), a = satellite.ecfToLookAngles({ latitude: lugar[1] * R, longitude: lugar[2] * R, height: .3 }, satellite.eciToEcf(r.position, g));
  const P = r.position, rr = Math.hypot(P.x, P.y, P.z), sol = A.GeoVector('Sun', A.MakeTime(d), false), n = Math.hypot(sol.x, sol.y, sol.z);
  const pr = (P.x * sol.x + P.y * sol.y + P.z * sol.z) / n;
  return { h: dir(a.azimuth / R, a.elevation / R), alt: a.elevation / R, az: a.azimuth / R, km: a.rangeSat, altura: rr - 6371, luz: pr > 0 || Math.sqrt(rr * rr - pr * pr) > 6371 };
}
const memoPasos = {};
function pasos(s) {
  const k = [s.id, s.epoca, lugar[1], lugar[2], Math.floor(t / H)].join(); if (memoPasos[k]) return memoPasos[k];
  const out = []; let p = null;
  for (let ms = Math.floor(t / H) * H; ms < t + 5 * DIA && out.length < 8; ms += 20e3) {
    if (viejo(s, ms) > 12) break;
    const q = posSat(s, ms);
    if (q && q.alt > 10 && q.luz && (p || solAlt(ms) < -5)) { p ||= { ini: ms, a0: q.az, max: -9 }; if (q.alt > p.max) { p.max = q.alt; p.tm = ms; p.am = q.az; } p.fin = ms; p.a1 = q.az; }
    else { if (p && p.fin - p.ini >= 40e3) out.push(p); p = null; if (q && q.alt < -25) ms += 4 * MIN; }
  }
  return memoPasos[k] = out;
}

/* ---------- objetos ---------- */
const idDe = o => o && o.k + ':' + o.id;
function nombre(o) {
  if (o.k === 'star') { const x = ESTR[o.id]; if (x) return x[0]; if (o.n) return o.n; const g = GRIEGO[o.b[0]]; return g ? `${g}${o.b.slice(1)} ${CON[o.con]?.gen || ''}`.trim() : o.b ? `${o.b} ${CON[o.con]?.gen || ''}`.trim() : 'HIP ' + o.id; }
  if (o.k === 'con') return CONS[o.id][0];
  if (o.k === 'body') return CUERPOS[o.id][0];
  return o.nombre;
}
const tipo = o => o.k === 'star' ? 'Estrella' : o.k === 'con' ? 'Constelación' : o.k === 'body' ? CUERPOS[o.id][1] : o.k === 'sat' ? 'Satélite artificial' : o.k === 'met' ? 'Lluvia de estrellas' : o.tipo;
const horDe = o => o.k === 'sat' ? o.p?.h : o.k === 'body' ? cuerpos[o.id].h : gira(M, o.v);
const eqDe = o => o.k === 'body' ? cuerpos[o.id] : o;
const DSO = PROF.map(([id, nombre, tipo, ra, dec, m, texto]) => ({ k: 'dso', id, nombre, tipo, ra, dec, m, texto, v: vec(ra, dec) }));
const MET = LLUVIAS.map(([id, nombre, ini, max, fin, ra, dec, zhr, origen]) => ({ k: 'met', id, nombre, ini, max, fin, ra, dec, zhr, origen, v: vec(ra, dec) }));
const BODY = Object.keys(CUERPOS).map(id => ({ k: 'body', id }));
const activa = m => { const d = local(t).slice(5, 10); return m.ini <= m.fin ? d >= m.ini && d <= m.fin : d >= m.ini || d <= m.fin; };
const todo = () => [...BODY, ...Object.values(CON), ...SATS, ...STARS.filter(s => s.n || ESTR[s.id] || s.b), ...DSO, ...MET];
const conEn = v => { const e = altaz([v[0], v[1], v[2]]); return CON[A.Constellation((Math.atan2(v[1], v[0]) / R + 360) % 360 / 15, e.alt).symbol]; };

/* ---------- proyección estereográfica ---------- */
let base = {}, TOPE = 0, PIE = 0; // lo que tapan la cabecera y la barra en el móvil
function prepara() {
  const a = cam.az * R, h = cam.alt * R, sa = Math.sin(a), ca = Math.cos(a), sh = Math.sin(h), ch = Math.cos(h);
  base = { f: [ch * ca, -ch * sa, sh], r: [-sa, -ca, 0], u: [-sh * ca, sh * sa, ch] };
  if (AP?.on() && baseMovil) base = baseMovil;
  cx = W / 2; cy = TOPE + (Hh - TOPE - PIE) / 2; S = Math.min(W, Hh - TOPE - PIE) / 2 / (2 * Math.tan(cam.fov * R / 4));
}
function px(v) {
  const { f, r, u } = base, Z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], k = 2 / Math.max(1e-4, 1 + Z);
  return [cx + S * k * (v[0] * r[0] + v[1] * r[1]), cy - S * k * (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]), Z];
}
function dePx(x, y) {
  const X = (x - cx) / S, Y = -(y - cy) / S, q = X * X + Y * Y, Z = (4 - q) / (4 + q), k = (1 + Z) / 2, { f, r, u } = base;
  return [0, 1, 2].map(i => X * k * r[i] + Y * k * u[i] + Z * f[i]);
}
const dentro = (p, m = 40) => p[2] > -.75 && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < Hh + m;

/* ---------- dibujo ---------- */
const cv = $('c'), g = cv.getContext('2d');
const colorBV = b => b < -.05 ? 0 : b < .2 ? 1 : b < .5 ? 2 : b < .8 ? 3 : b < 1.2 ? 4 : 5;
// Tamaño según el brillo real: el área del disco es proporcional a la luz que nos llega (5 magnitudes = 100 veces).
const radio = m => 4.3 * 10 ** (-.2 * m);
const TONOS = ['#b4ceff', '#dbe7ff', '#fbfaff', '#fff4dc', '#ffdcae', '#ffbd8f'];
const brillo = (c, r0 = .12) => { const e = document.createElement('canvas'); e.width = e.height = 64; const x = e.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(r0, c); d.addColorStop(r0 * 2.2, c + '44'); d.addColorStop(1, c + '00'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return e; };
const PUNTOS = TONOS.map(c => brillo(c, .2));
const NUBE = (() => { const e = document.createElement('canvas'); e.width = e.height = 64; const x = e.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#cfe3dfff'); d.addColorStop(.5, '#cfe3df66'); d.addColorStop(1, '#cfe3df00'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return e; })();
const mezcla = (a, b, k) => 'rgb(' + a.map((x, i) => Math.round(x + (b[i] - x) * k)) + ')';
const colina = az => 1.3 + 1.1 * Math.sin(az * R * 3 + 1) + .7 * Math.sin(az * R * 7 + 2) + .35 * Math.sin(az * R * 19) + .2 * Math.sin(az * R * 47);
let cajas = [];
const ATLAS = new Image(); ATLAS.onload = () => sucio = true; ATLAS.src = 'datos/figuras.webp';
const EXTRA = { 102805: vec(312.407, 12.545), 17999: vec(57.718, 23.961), 91589: vec(280.183, -47.027) };
function dibujo(id, alfa) { // encaja la ilustración en sus tres estrellas de referencia
  const D = DIBUJOS[id]; if (!D || !ATLAS.naturalWidth) return;
  const P = []; for (const [h] of D[1]) { const v = gira(M, porHip[h]?.v || EXTRA[h]), p = px(v); if (p[2] < -.2) return; P.push(p); }
  const [[, x0, y0], [, x1, y1], [, x2, y2]] = D[1], q = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), [p0, p1, p2] = P;
  const f = i => { const u = p1[i] - p0[i], w = p2[i] - p0[i], a = (u * (y2 - y0) - w * (y1 - y0)) / q, c = (w * (x1 - x0) - u * (x2 - x0)) / q; return [a, c, p0[i] - a * x0 - c * y0]; }, [a, c, e] = f(0), [b, d, h] = f(1);
  if (Math.max(Math.hypot(a, b), Math.hypot(c, d)) * 300 > 6 * Math.max(W, Hh)) return;
  g.save(); g.globalAlpha = alfa; g.transform(a, b, c, d, e, h); g.drawImage(ATLAS, D[0] % 10 * 300, Math.floor(D[0] / 10) * 300, 300, 300, 0, 0, 300, 300); g.restore();
}
const deHip = id => porHip[id] && gira(M, porHip[id].v);
function texto(s, x, y, { f = '15px "Alegreya Sans",sans-serif', c = '#eef4ee', al = 'left', fijo = false } = {}) {
  g.font = f; const w = g.measureText(s).width, h = parseInt(f.match(/(\d+)px/)[1]), x0 = al === 'center' ? x - w / 2 : x;
  const choca = y => cajas.some(b => x0 < b[2] && x0 + w > b[0] && y - h * .7 < b[3] && y + h * .4 > b[1]);
  if (choca(y)) { if (!fijo) return; const d = [18, -18, 34, -34].find(d => !choca(y + d)); if (d) y += d; }
  cajas.push([x0 - 3, y - h * .7, x0 + w + 3, y + h * .4]);
  g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x0, y);
}
function linea(pts, cerrar) { let ant = null; g.beginPath(); for (const v of pts) { const p = px(v); if (p[2] < -.6 || ant && Math.hypot(p[0] - ant[0], p[1] - ant[1]) > 3 * Math.max(W, Hh)) { ant = null; continue; } ant ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); ant = p; } if (cerrar) g.closePath(); g.stroke(); }

function pinta() {
  prepara(); hits = []; cajas = [];
  const sol = altaz(cuerpos.Sun.h).alt, luz = Math.max(0, Math.min(1, (sol + 16) / 20));
  // fondo: del horizonte hacia arriba
  const h0 = px(dir(cam.az, 0)), h1 = px(dir(cam.az, 65)), g1 = g.createLinearGradient(h0[0], h0[1], h1[0], h1[1]);
  g1.addColorStop(0, mezcla([24, 66, 67], [110, 142, 138], luz)); g1.addColorStop(.35, mezcla([12, 38, 43], [54, 98, 106], luz)); g1.addColorStop(1, mezcla([6, 20, 25], [28, 66, 78], luz));
  g.fillStyle = g1; g.fillRect(0, 0, W, Hh);
  const oculto = v => capas.suelo && v[2] < 0;
  // Vía Láctea
  if (capas.via) { const s = S * .15; g.globalAlpha = 1; for (const n of VIA) { const p = px(gira(M, n.v)); if (!dentro(p, s)) continue; const z = s * 2 / (1 + p[2]); g.globalAlpha = (.022 + .017 * n.d) * (1 - luz * .85); g.drawImage(NUBE, p[0] - z / 2, p[1] - z / 2, z, z); } g.globalAlpha = 1; }
  // eclíptica y ecuador
  if (capas.ecl) {
    const arco = (fn, c, n) => { g.strokeStyle = c; g.lineWidth = 1; g.setLineDash([6, 6]); const P = []; for (let i = 0; i <= 360; i += 3) P.push(gira(M, fn(i))); linea(P); g.setLineDash([]); let m = null; for (const v of P) { const p = px(v); if (dentro(p, -70) && !oculto(v) && (!m || Math.abs(p[0] - W * .7) < Math.abs(m[0] - W * .7))) m = p; } if (m) texto(n, m[0], m[1] - 12, { c, f: '14px "Alegreya Sans",sans-serif' }); };
    arco(l => { const e = 23.4393 * R, v = vec(l, 0); return [v[0], v[1] * Math.cos(e), v[1] * Math.sin(e)]; }, '#ffb39e', 'Eclíptica, el camino del Sol'); arco(l => vec(l, 0), '#8fc7bd', 'Ecuador celeste');
  }
  const facil = capas.facil, FA = FAMOSAS;
  // sector y líneas de constelaciones
  const cs = sel && (sel.k === 'con' ? sel : null), dificil = juego && juego.on && juego.dificil, mudo = juego && juego.on;
  const marca = cs || (!mudo && sobre && sobre.k === 'con' ? sobre : null);
  if (capas.figuras && !(juego && juego.on && juego.dificil)) for (const id in CON) { const c = CON[id]; if (c === cs || (facil && !FA.includes(id)) || oculto(gira(M, c.v))) continue; dibujo(id, (c === marca ? .75 : facil ? .42 : .26) * (1 - luz * .4)); }
  if (cs && capas.figuras) dibujo(cs.id, 1);
  if (marca && !(facil && marca === cs)) for (const b of marca.B) { g.strokeStyle = marca === cs ? '#ff8468aa' : '#a9c3bd66'; g.lineWidth = 1; g.setLineDash([3, 5]); linea(b.map(v => gira(M, v))); g.setLineDash([]); }
  if (capas.lineas && !dificil || cs) for (const id in CON) { const c = CON[id]; if (c !== cs && (!capas.lineas || dificil)) continue; if (facil && c !== cs && !FA.includes(id) || px(gira(M, c.v))[2] < -.7) continue; g.strokeStyle = c === cs ? '#ff8468' : c === marca ? '#d5ebe6' : '#8dbab299'; g.lineWidth = c === cs ? 2 : 1.1; for (const s of c.L) linea(s.map(v => gira(M, v))); }
  if (capas.lineas && !mudo && !facil && cam.fov > 55) for (const [n, hs] of FIGURAS) { const V = hs.map(h => gira(M, porHip[h].v)); if (V.some(oculto)) continue; g.strokeStyle = '#ffb39e66'; g.lineWidth = 1; g.setLineDash([2, 7]); linea(V); g.setLineDash([]); }
  // formas populares, rotuladas
  const rotulos = [];
  if (facil && !mudo) for (const [n, T] of FORMAS) { const V = T.map(l => l.map(deHip)); if (V.flat().some(v => v[2] < .03) || px(V[0][0])[2] < -.3) continue; const tri = /Tri/.test(n); g.strokeStyle = tri ? '#fff4dc66' : '#fff4dc'; g.lineWidth = tri ? 1.2 : 2.4; if (tri) g.setLineDash([4, 8]); V.forEach(l => linea(l)); g.setLineDash([]); const Q = V.flat().map(px), y = Math.max(...Q.map(q => q[1])); rotulos.push([n, Q.reduce((a, q) => a + q[0], 0) / Q.length, tri ? Q.reduce((a, q) => a + q[1], 0) / Q.length : y + 20]); }
  // línea del polo: del punto cardinal al polo celeste
  { const s = lugar[1] >= 0 ? 0 : 180, pa = Math.abs(lugar[1]); if (pa > 8 && !mudo) { const P = []; for (let a = 0; a <= pa; a += 2) P.push(dir(s, a)); P.push(dir(s, pa)); g.strokeStyle = '#ff8468'; g.lineWidth = 1.6; g.setLineDash([2, 6]); linea(P); g.setLineDash([]); const p = px(dir(s, pa)); if (dentro(p)) { g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.stroke(); if (s || cam.fov < 40) rotulos.push([s ? 'Polo sur celeste' : 'Polo norte celeste', p[0], p[1] + 20]); } } }
  // estrellas
  const lim = Math.min(6.6, 7.3 - Math.log2(cam.fov / 18) * .75) - luz * .8 - (facil ? 1.35 : 0), esc0 = Math.min(1.5, Math.max(.8, Math.sqrt(85 / cam.fov)));
  const nombres = [];
  for (const s of STARS) {
    if (s.m > lim) break;
    const v = gira(M, s.v); if (oculto(v)) continue; const p = px(v); if (!dentro(p, 10)) continue;
    const real = radio(s.m) * esc0, r = Math.max(.8, real); // las que no llegan a un punto se atenúan en vez de encoger
    if (s.m < 1.6) { const q = r * 2.1; g.globalAlpha = .22; g.drawImage(PUNTOS[s.c], p[0] - q, p[1] - q, q * 2, q * 2); }
    g.globalAlpha = Math.max(.28, Math.min(1, (real / .8) ** 1.2)); g.fillStyle = TONOS[s.c]; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
    hits.push({ x: p[0], y: p[1], r: s.m < 2.6 ? 16 : s.m < 4 ? 11 : 7, o: s, w: s.m });
    if (capas.estrellas && !mudo && s.id === 11767) nombres.unshift([s, p, r]); // la Polar siempre lleva nombre
    else if (capas.estrellas && !mudo && (s.n || ESTR[s.id]) && s.m < Math.min(5, 1.7 + Math.max(0, Math.log2(85 / cam.fov)) * 1.5)) nombres.push([s, p, r]);
  }
  g.globalAlpha = 1;
  // cielo profundo
  if (capas.profundo) for (const d of DSO) {
    if (d.m > (facil && d !== sel ? 1.7 : 5.2) + Math.log2(100 / cam.fov) * 2) continue; const v = gira(M, d.v); if (oculto(v)) continue; const p = px(v); if (!dentro(p)) continue;
    g.strokeStyle = '#9fe0d0'; g.lineWidth = 1.3; g.beginPath(); /Galaxia/.test(d.tipo) ? g.ellipse(p[0], p[1], 8, 4, -.5, 0, 7) : /Cúmulo/.test(d.tipo) ? (g.setLineDash([2, 3]), g.arc(p[0], p[1], 7, 0, 7)) : g.rect(p[0] - 5, p[1] - 5, 10, 10); g.stroke(); g.setLineDash([]);
    hits.push({ x: p[0], y: p[1], r: 13, o: d, w: 1.5 }); if (!mudo && (cam.fov < 70 || d.m < 3.5)) nombres.push([d, p, 9]);
  }
  // radiantes
  if (capas.lluvias && !mudo) for (const m of MET) { if (!activa(m)) continue; const v = gira(M, m.v); if (oculto(v)) continue; const p = px(v); if (!dentro(p)) continue; g.strokeStyle = '#ffb39e'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(p[0] + 7 * Math.cos(a), p[1] + 7 * Math.sin(a)); g.lineTo(p[0] + 15 * Math.cos(a), p[1] + 15 * Math.sin(a)); } g.stroke(); hits.push({ x: p[0], y: p[1], r: 17, o: m, w: 1 }); nombres.unshift([m, p, 15]); }
  // planetas, Luna y Sol
  for (const o of [...BODY].reverse()) {
    const b = cuerpos[o.id], v = b.h; if (oculto(v)) continue; const p = px(v); if (!dentro(p, 80)) continue;
    const [, , col, km] = CUERPOS[o.id], real = Math.asin(km / (b.dist * 149597870.7)) * S * 2 / (1 + p[2]);
    const r = Math.max(real, o.id === 'Sun' ? 19 : o.id === 'Moon' ? 17 : Math.max(1.6, Math.min(15, radio(b.mag) * esc0))); // planetas, con la misma escala que las estrellas
    if (o.id !== 'Moon') { const q = r * (o.id === 'Sun' ? 3 : 1.9); g.globalAlpha = .3; g.drawImage(PUNTOS[3], p[0] - q, p[1] - q, q * 2, q * 2); g.globalAlpha = 1; }
    if (o.id === 'Moon') luna(p, r); else { g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
    if (o.id === 'Saturn') { g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath(); g.ellipse(p[0], p[1], r * 2.1, r * .6, -.35, 0, 7); g.stroke(); }
    hits.push({ x: p[0], y: p[1], r: Math.max(18, r), o, w: -5 });
    if (!mudo) texto(nombre(o), p[0] + r + 7, p[1], { f: '700 16px "Alegreya Sans",sans-serif', c: '#ffe9d2', fijo: true });
  }
  // satélites
  if (capas.sat) for (const s of SATS) {
    const q = s.p; if (!q || oculto(q.h)) continue; const p = px(q.h); if (!dentro(p)) continue;
    g.fillStyle = q.luz ? '#fff' : '#7f9a95'; g.strokeStyle = q.luz ? '#ff8468' : '#7f9a95'; g.lineWidth = 2; g.fillRect(p[0] - 3, p[1] - 3, 6, 6); g.beginPath(); g.moveTo(p[0] - 11, p[1]); g.lineTo(p[0] - 5, p[1]); g.moveTo(p[0] + 5, p[1]); g.lineTo(p[0] + 11, p[1]); g.stroke();
    hits.push({ x: p[0], y: p[1], r: 18, o: s, w: -9 }); if (!mudo) texto(nombre(s), p[0] + 14, p[1] - 17, { f: '700 15px "Alegreya Sans",sans-serif', c: '#ffb39e', fijo: true });
  }
  if (sel?.k === 'sat' && sel.p) { // trayectoria de ±8 min
    const P = []; for (let i = -16; i <= 16; i++) { const q = posSat(sel, t + i * 30e3); if (q && !oculto(q.h)) P.push(q); }
    g.strokeStyle = '#ff8468'; g.lineWidth = 1.5; linea(P.map(q => q.h));
  }
  // suelo
  if (capas.suelo) {
    const cielo = -cam.alt < colina((cam.az + 180) % 360); g.beginPath(); if (cielo) g.rect(-9, -9, W + 18, Hh + 18);
    for (let a = 0; a <= 720; a++) { const p = px(dir(a / 2, colina(a / 2))); a ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    g.closePath(); g.fillStyle = mezcla([4, 12, 12], [16, 38, 36], luz); g.fill('evenodd');
  } else { g.strokeStyle = '#8fc7bd88'; g.lineWidth = 1; const P = []; for (let a = 0; a <= 360; a += 2) P.push(dir(a, 0)); linea(P); }
  RUMBO.forEach((n, i) => {
    const p = px(dir(i * 45, capas.suelo ? -3.5 : -2)); if (!AP?.on() && !(i % 2) && cam.alt < 70 && p[2] > .1 && p[1] > Hh - PIE - 46) p[1] = Hh - PIE - 46; if (!dentro(p, 20)) return;
    if (i % 2) return texto(n, p[0], p[1], { al: 'center', c: '#8fb0aa', f: '14px "Alegreya Sans",sans-serif', fijo: true });
    const N = !i; g.fillStyle = N ? '#ff8468' : '#dfe9e4'; g.beginPath(); g.arc(p[0], p[1], N ? 17 : 13, 0, 7); g.fill();
    if (N && !AP?.on()) { const h = px(dir(0, colina(0))); g.beginPath(); g.moveTo(p[0] - 8, p[1] - 14); g.lineTo(p[0] + 8, p[1] - 14); g.lineTo(p[0] + (h[0] - p[0]) * 1.1, Math.min(h[1], p[1] - 26)); g.fill(); }
    g.font = `700 ${N ? 22 : 17}px "Alegreya Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b1a1b'; g.fillText('NESO'[i / 2], p[0], p[1] + 1); g.textAlign = 'left';
    texto(n[0].toUpperCase() + n.slice(1), p[0], p[1] + (N ? 30 : 25), { al: 'center', f: '700 16px "Alegreya Sans",sans-serif', c: N ? '#ffb39e' : '#eef4ee', fijo: true });
  });
  $('aguja').style.transform = `rotate(${-cam.az}deg)`; $('rumbo').textContent = rumbo(cam.az);
  // lo marcado bajo el horizonte y lo que marcan los demás
  const aro = (o, r, c, n) => { const v = o && horDe(o); if (!v) return; const p = px(v); if (!dentro(p, 0)) return; const b = v[2] < 0; g.strokeStyle = c; g.lineWidth = 3; g.setLineDash(b ? [5, 5] : []); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke(); g.setLineDash([]); if (n) texto(n, p[0], p[1] - r - 12, { al: 'center', c, f: '700 17px "Alegreya Sans",sans-serif', fijo: true }); if (b && capas.suelo) texto('bajo tu horizonte', p[0], p[1] + r + 13, { al: 'center', c, f: '15px "Alegreya Sans",sans-serif', fijo: true }); };
  if (sel && !mudo && (horDe(sel)?.[2] < 0 || sel.k === 'con' && J?.hay())) aro(sel, 17, '#ff8468', nombre(sel));
  if (!mudo) (J?.gente() || []).forEach((p, i) => aro(p.o, 26 + i * 7, p.col, p.nom));
  if (AP?.on() && baseMovil && !mudo) guiaMovil();
  // un detalle que solo sale al coincidir
  const C1 = J?.junto() && ESCONDIDAS[J.junto()] && CLAVE[J.junto()];
  if (C1 && horDe(C1)[2] > 0) { colgado0 ||= performance.now(); cuelga(px(horDe(C1)), (performance.now() - colgado0) / 1000); if (!calma) sucio = true; } else colgado0 = 0;
  // flecha de la guía
  const G = tab === 'guia' && pasosGuia()[paso]; if (G && G.de && !mudo) flecha(G.de.map(deHip), horDe(G.o));
  // selección y rótulos
  if (sel && sel.k !== 'con') { const v = horDe(sel); if (v && !oculto(v)) { const p = px(v); g.strokeStyle = '#ff8468'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], sel.id === 'Moon' || sel.id === 'Sun' ? 27 : 18, 0, 7); g.stroke(); if (!mudo && sel.k === 'star') texto(nombre(sel), p[0] + 22, p[1], { c: '#ffb39e', f: '700 16px "Alegreya Sans",sans-serif', fijo: true }); } }
  if (capas.nombres && !mudo) for (const id in CON) {
    const c = CON[id]; if (c !== cs && c.rank > (cam.fov > 95 ? 1 : cam.fov > 60 ? 2 : 3) || facil && c !== cs && !FA.includes(id)) continue; const v = gira(M, c.v); if (oculto(v)) continue; const p = px(v); if (!dentro(p, 0)) continue;
    texto(nombre(c), p[0], p[1], { f: `italic 500 ${c === cs ? 23 : 18}px Alegreya,serif`, c: c === cs ? '#ff8468' : '#a9d0c8', al: 'center', fijo: c === cs });
  }
  for (const [n, x, y] of rotulos) texto(n, x, y, { al: 'center', f: '700 16px "Alegreya Sans",sans-serif', c: /Polo/.test(n) ? '#ffb39e' : '#fff4dc' });
  for (const [o, p, r] of nombres) if (o !== sel || o.k !== 'star') texto(o.k === 'met' ? 'Radiante: ' + o.nombre : nombre(o), p[0] + r + 4, p[1], { c: o.k === 'star' ? '#dfe9e4' : o.k === 'met' ? '#ffb39e' : '#9fe0d0', f: '15px "Alegreya Sans",sans-serif' });
}
let colgado0 = 0;
function cuelga([x, y], s) { // martillo colgado de la estrella con una cinta exprés
  g.save(); g.translate(x, y); g.rotate(calma ? 0 : .16 * Math.sin(s * 1.7) * Math.exp(-s / 14) + .035 * Math.sin(s * 1.1)); g.globalAlpha = calma ? 1 : Math.min(1, s / 1.2); g.lineCap = g.lineJoin = 'round';
  const mosq = cy => { g.strokeStyle = '#dfe9e4'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(0, cy, 5, 9, 0, 0, 7); g.stroke(); };
  mosq(12); g.strokeStyle = '#ff8468'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 23); g.lineTo(0, 42); g.stroke(); mosq(52);
  // mango
  g.fillStyle = '#8a6a48'; g.fillRect(-4, 66, 8, 26); g.fillStyle = '#6d5238'; g.fillRect(1, 66, 3, 26); g.strokeStyle = '#c9a676'; g.lineWidth = 1.4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-4, 74 + i * 5); g.lineTo(4, 71 + i * 5); g.stroke(); }
  g.strokeStyle = '#d9cfb4'; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 62, 4.5, 0, 7); g.stroke();
  // cabeza
  const cab = new Path2D('M-20 90H20L26 97V112L20 119H-20L-26 112V97Z'); g.fillStyle = '#d9cfb4'; g.fill(cab); g.save(); g.clip(cab); g.fillStyle = '#a89c80'; g.fillRect(-30, 108, 60, 14); g.fillStyle = '#f5eeda'; g.fillRect(-30, 88, 60, 5); g.restore();
  g.strokeStyle = '#6f6650'; g.lineWidth = 1.5; g.stroke(cab); g.beginPath(); g.moveTo(-15, 92); g.lineTo(-15, 117); g.moveTo(15, 92); g.lineTo(15, 117); g.stroke();
  g.beginPath(); for (const a of [0, 2.094, 4.189]) { g.moveTo(5 * Math.sin(a), 105 - 5 * Math.cos(a)); g.lineTo(5 * Math.sin(a + 2.094), 105 - 5 * Math.cos(a + 2.094)); } g.stroke();
  g.restore();
}
// Con el móvil apuntando: círculo central y flecha hacia lo que se busca
function guiaMovil() {
  const cal = AP.calibrando(), otro = J?.gente().find(p => p.o && idDe(p.o) !== idDe(sel)), o = cal ? null : otro ? otro.o : sel, v = o && horDe(o), col = otro ? otro.col : '#ff8468';
  g.strokeStyle = '#eef4ee'; g.lineWidth = cal ? 3 : 1.5; g.globalAlpha = cal ? 1 : .7; g.beginPath(); g.arc(cx, cy, cal ? 34 : 26, 0, 7); g.moveTo(cx - 5, cy); g.lineTo(cx + 5, cy); g.moveTo(cx, cy - 5); g.lineTo(cx, cy + 5); g.stroke(); g.globalAlpha = 1;
  if (!v) return;
  const { f, r, u } = base, p = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ang = Math.acos(Math.max(-1, Math.min(1, p(v, f)))) / R, h = altaz(v), dz = Orienta.mod(h.az - cam.az), da = h.alt - cam.alt, T = { al: 'center', f: '700 18px "Alegreya Sans",sans-serif', fijo: true };
  if (ang < 7) { g.strokeStyle = '#c5ef8a'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.stroke(); return texto(v[2] < 0 ? `${nombre(o)}, bajo el horizonte` : `Ahí está ${nombre(o)}`, cx, cy + 58, { ...T, c: '#c5ef8a' }); }
  const lejos = Math.abs(dz) > 60, a = lejos ? (dz > 0 ? 0 : Math.PI) : Math.atan2(-p(v, u), p(v, r));
  g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(78, 0); g.lineTo(46, -19); g.lineTo(53, 0); g.lineTo(46, 19); g.fill(); g.restore();
  const t = [Math.abs(dz) > 5 && (lejos ? 'gira a la ' : 'a la ') + (dz > 0 ? 'derecha' : 'izquierda'), !lejos && Math.abs(da) > 5 && (da > 0 ? 'más arriba' : 'más abajo')].filter(Boolean).join(' y ');
  texto(`${nombre(o)}: ${t || 'casi'}`, cx, cy + 104, { ...T, c: col });
}
function flecha([v0, v1], w) {
  const a = px(v0), m = px(v1), b = px(w); if ([a, m, b].some(p => p[2] < -.3)) return;
  g.strokeStyle = g.fillStyle = '#ff8468'; g.lineWidth = 3; g.setLineDash([10, 7]); linea([v0, v1]);
  const P = []; for (let i = 0; i <= 24; i++) { const q = v1.map((x, k) => x + (w[k] - x) * i / 24), n = Math.hypot(...q); P.push(q.map(x => x / n)); }
  linea(P.slice(0, 23)); g.setLineDash([]);
  const c = px(P[22]), h = Math.atan2(b[1] - c[1], b[0] - c[0]); g.save(); g.translate(c[0], c[1]); g.rotate(h); g.beginPath(); g.moveTo(9, 0); g.lineTo(-7, -8); g.lineTo(-7, 8); g.fill(); g.restore();
}
function luna(p, r) {
  const T = A.MakeTime(new Date(t)), f = A.Illumination('Moon', T).phase_fraction, s = px(cuerpos.Sun.h);
  // dirección de la luz: hacia el Sol sobre la esfera
  const m = cuerpos.Moon.h, S1 = cuerpos.Sun.h, d = m[0] * S1[0] + m[1] * S1[1] + m[2] * S1[2], q = px([0, 1, 2].map(i => m[i] + .02 * (S1[i] - d * m[i])).map((x, i, a) => x / Math.hypot(...a)));
  g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
  g.fillStyle = '#40585a'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, r * Math.abs(1 - 2 * f), r, 0, Math.PI / 2, -Math.PI / 2, f < .5); g.fill(); g.restore();
}

/* ---------- movimiento ---------- */
let vuelo = 0, AP = null, baseMovil = null;
function ir(az, alt, fov = cam.fov) {
  if (AP?.on()) { if (fov !== cam.fov && az === cam.az) { cam.fov = Math.max(20, Math.min(110, fov)); sucio = true; } return; } // manda el móvil; solo se cambia el zoom
  const a0 = cam.az, h0 = cam.alt, f0 = cam.fov, da = ((az - a0 + 540) % 360) - 180, id = ++vuelo, ini = performance.now(), dur = calma || document.hidden ? 1 : 750;
  const paso = n => { if (id !== vuelo) return; const k = Math.min(1, Math.max(0, (n - ini) / dur)), e = k * k * (3 - 2 * k); cam.az = (a0 + da * e + 360) % 360; cam.alt = h0 + (alt - h0) * e; cam.fov = f0 + (fov - f0) * e; sucio = true; if (k < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}
const limita = () => { cam.alt = Math.max(capas.suelo ? -25 : -89, Math.min(89.9, cam.alt)); cam.fov = Math.max(4, Math.min(190, cam.fov)); cam.az = (cam.az + 360) % 360; sucio = true; };
function enfoca(o, fov) { const v = horDe(o); if (!v) return; const p = altaz(v); ir(p.az, Math.max(capas.suelo ? p.alt < 0 ? -20 : 3 : -89, Math.min(85, p.alt)), fov ?? Math.min(cam.fov, o.k === 'con' ? 75 : 65)); }
function elige(o, mover) { sel = o; if (o) { tab = J?.hay() ? 'juntos' : 'ficha'; $('app').classList.remove('solo'); if (mover) requestAnimationFrame(() => enfoca(o)); } J?.marca(); panel(); sucio = true; }
function reloj() {
  $('hora').textContent = partes(t, { hour: '2-digit', minute: '2-digit', second: '2-digit' }); $('dia').textContent = dia(t);
  const d = altaz(cuerpos.Sun.h).alt; let n = '';
  if (d > -.8) { const x = A.SearchRiseSet('Sun', obs, -1, new Date(t), 1.2); n = `Ahora es de día en ${lugar[0]}: las estrellas están ahí, pero el Sol las tapa.${x ? ` Se pone a las ${hora(x.date.getTime())}.` : ''}`; }
  else if (d > -9) n = `Está ${altaz(eqH(t + 10 * MIN)).alt > d ? 'amaneciendo' : 'anocheciendo'} en ${lugar[0]}: solo se ven las luces más brillantes.`;
  aviso(juego?.on ? '' : n);
}
const eqH = ms => gira(matriz(ms), eqCuerpo('Sun', ms).v);
function aviso(s) { $('nota').textContent = s; $('nota').hidden = !s; }

function toca(x, y, k = 1) {
  let m = null; for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y); if (d > h.r * k) continue; const q = d + h.w * 1.6; if (!m || q < m.q) m = { q, o: h.o }; }
  if (m) return m.o; const v = dePx(x, y); if (capas.suelo && altaz(v).alt < colina(altaz(v).az)) return null; return conEn(vuelve(M, v));
}
const dedos = new Map(); let movido = 0, pinza = 0;
const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); dedos.set(e.pointerId, pos(e)); if (dedos.size === 1) movido = 0; vuelo++; });
cv.addEventListener('pointermove', e => {
  const p = pos(e), a = dedos.get(e.pointerId); if (!listo) return;
  if (!a) { if (e.pointerType === 'mouse') { const o = toca(...p); if (o !== sobre) { sobre = o; sucio = true; cv.title = o && !juego?.on ? nombre(o) : ''; } } return; }
  if (dedos.size === 2) { dedos.set(e.pointerId, p); const [q, r] = [...dedos.values()], d = Math.hypot(q[0] - r[0], q[1] - r[1]); if (pinza) { cam.fov *= pinza / d; limita(); } pinza = d; movido = 99; return; }
  const dx = p[0] - a[0], dy = p[1] - a[1]; movido += Math.abs(dx) + Math.abs(dy); dedos.set(e.pointerId, p); if (movido < 5) return;
  if (AP?.on()) { if (movido < 60) return; AP.apaga('Has movido el mapa con el dedo: dejo de seguir al móvil.'); }
  cam.az -= dx / S / R / Math.max(.2, Math.cos(cam.alt * R)); cam.alt += dy / S / R; limita();
});
const suelta = e => { if (dedos.delete(e.pointerId) && e.type === 'pointerup' && movido < 6 && listo) { const o = toca(...pos(e), e.pointerType === 'mouse' ? 1 : 1.8); if (juego?.on) responde(o); else if (o) elige(o); } pinza = 0; };
cv.addEventListener('pointerup', suelta); cv.addEventListener('pointercancel', suelta);
cv.addEventListener('wheel', e => { e.preventDefault(); cam.fov *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003); limita(); }, { passive: false });
cv.addEventListener('keydown', e => { const p = cam.fov / 12, k = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, p], ArrowDown: [0, -p] }[e.key]; if (k) { AP?.apaga(); cam.az += k[0]; cam.alt += k[1]; } else if (e.key === '+') cam.fov /= 1.25; else if (e.key === '-') cam.fov *= 1.25; else return; e.preventDefault(); vuelo++; limita(); });
const zoom = k => ir(cam.az, cam.alt, Math.max(4, Math.min(190, cam.fov * k)));
function vista() { $('facil').setAttribute('aria-pressed', capas.facil); $('facil').textContent = capas.facil ? 'Vista fácil' : 'Vista completa'; }
$('facil').onclick = () => { capas.facil = !capas.facil; graba('capas', capas); vista(); sucio = true; if (tab === 'ajustes') panel(true); };
$('brujula').onclick = () => AP?.apaga() || ir(0, 27, Math.min(cam.fov, 85));
$('mas').onclick = () => zoom(.65); $('menos').onclick = () => zoom(1.5);
document.querySelectorAll('[data-az]').forEach(b => b.onclick = () => AP?.apaga() || b.dataset.az === 'z' ? ir(cam.az, 89.9, 170) : ir(+b.dataset.az, 27, Math.min(cam.fov, 85)));

/* ---------- cálculo de visibilidad ---------- */
function salidas(o) {
  const T = new Date(t); let b = o.id; if (o.k !== 'body') { b = 'Star1'; const e = eqDe(o); A.DefineStar(b, ((e.ra % 360) + 360) % 360 / 15, e.dec, 1000); }
  const x = d => { try { const r = A.SearchRiseSet(b, obs, d, T, 1.2); return r && r.date.getTime(); } catch { return null; } };
  let c = null; try { c = A.SearchHourAngle(b, obs, 0, T); } catch {}
  return { sale: x(1), pone: x(-1), culmina: c && c.time.date.getTime(), max: c && c.hor.altitude };
}
function proxima(o) { // próximo momento con el objeto alto y noche cerrada
  if (o.k === 'sat') return pasos(o)[0]?.tm ?? null;
  const top = o.k === 'body' ? 90 : 90 - Math.abs(lugar[1] - o.dec); if (top < 3) return null;
  const min = o.id === 'Mercury' || o.id === 'Venus' ? 7 : Math.min(25, top - 3), ns = o.id === 'Mercury' || o.id === 'Venus' ? -5 : o.id === 'Moon' ? -4 : -12;
  for (let ms = Math.ceil(t / H * 2) * H / 2; ms < t + 400 * DIA; ms += H / 2) { const m = matriz(ms), v = gira(m, o.k === 'body' ? eqCuerpo(o.id, ms).v : o.v); if (altaz(v).alt >= min && solAlt(ms) < ns) return ms; }
  return null;
}
function noche(ms = t) { // atardecer y amanecer de la noche que contiene o sigue a ms
  const T = new Date(ms); let ini, fin;
  if (solAlt(ms) < -.8) { ini = A.SearchRiseSet('Sun', obs, -1, T, -1.5); fin = A.SearchRiseSet('Sun', obs, 1, T, 1.5); }
  else { ini = A.SearchRiseSet('Sun', obs, -1, T, 1.5); fin = ini && A.SearchRiseSet('Sun', obs, 1, ini, 1.5); }
  if (ini && fin && fin.date - ini.date < 30 * H) return [ini.date.getTime(), fin.date.getTime()];
  const d = local(ms).slice(0, 11), k = aUTC(d + '12:00'); // sin orto ni ocaso: noche polar o sol de medianoche
  return solAlt(k) < 0 ? (ms < aUTC(d + '08:00') ? [k - 21 * H, k - 3 * H] : [k + 3 * H, k + 21 * H]) : [k + 11 * H, k + 13 * H];
}
const polar = a => Math.abs(solAlt(a) + .83) > .3;
const memoN = {};
function agenda() {
  const [a, b] = noche(), k = [Math.round(a / H), lugar[1], lugar[2]].join(); if (memoN[k]) return memoN[k];
  const P = {}; for (const o of BODY) if (o.id !== 'Sun') P[o.id] = null;
  for (let ms = a; ms <= b; ms += 10 * MIN) { const s = solAlt(ms), m = matriz(ms); for (const id in P) { const lim = id === 'Moon' ? 0 : id === 'Venus' || id === 'Mercury' ? -4 : id === 'Uranus' || id === 'Neptune' ? -12 : -6; if (s > lim) continue; const h = altaz(gira(m, eqCuerpo(id, ms).v)); if (h.alt < 6) continue; const q = P[id] ||= { ini: ms, max: -1 }; q.fin = ms; if (h.alt > q.max) { q.max = h.alt; q.tm = ms; q.az = h.az; } } }
  return memoN[k] = { a, b, P };
}
const FASES = ['Luna nueva', 'Creciente', 'Cuarto creciente', 'Gibosa creciente', 'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Menguante'];
const fase = () => { const p = A.MoonPhase(new Date(t)), i = p < 7 || p > 353 ? 0 : p < 83 ? 1 : p < 97 ? 2 : p < 173 ? 3 : p < 187 ? 4 : p < 263 ? 5 : p < 277 ? 6 : 7; return FASES[i]; };
const magTxt = m => m < -3 ? 'se ve incluso desde el centro de una ciudad' : m < 1.5 ? 'fácil desde la ciudad' : m < 3.5 ? 'visible desde las afueras' : m < 6 ? 'necesita un cielo oscuro' : m < 9 ? 'necesita prismáticos' : 'necesita telescopio';
const mdia = s => +s.slice(3) + ' de ' + MESES[+s.slice(0, 2) - 1];

/* ---------- móvil: el mapa llena la pantalla y el panel queda debajo ---------- */
const MQ = matchMedia('(max-width:660px),(max-height:480px)'), movil = () => MQ.matches;
const rueda = y => { if (movil()) scrollTo({ top: y, behavior: calma ? 'auto' : 'smooth' }); };
const sube = () => rueda(0), baja = () => rueda($('panel').offsetTop);
function sobreMapa() {
  if (juego?.on) { const e = juego.obj; if (!e) return ''; return `<span>${juego.hecho ? `<b>${esc(nombre(e))}</b>. ${juego.msg}` : `${juego.msg ? juego.msg + ' ' : ''}¿Dónde está <b>${esc(nombre(e))}</b>?`}</span>${juego.hecho ? '<button class="fuerte" data-sig>Siguiente</button>' : ''}<button data-baja>Más</button>`; }
  if (tab === 'guia') { const L = pasosGuia(), G = L[paso]; if (G) return `<span><b>${esc(nombre(G.o))}</b></span>${paso < L.length - 1 ? '<button class="fuerte" data-paso="1">Siguiente</button>' : ''}<button data-baja>Leer</button>`; }
  return sel ? `<span><b>${esc(nombre(sel))}</b></span><button data-baja>Ver ficha</button>` : '';
}

/* ---------- panel ---------- */
const punos = a => a > 75 ? 'casi encima de tu cabeza' : a < 7 ? 'rozando el horizonte' : a < 15 ? 'a un puño sobre el horizonte' : `a unos ${Math.round(a / 10)} puños sobre el horizonte`;
let memoG = [];
function pasosGuia() {
  const k = [Math.floor(t / 3e5), lugar[1], lugar[2]].join(); if (memoG[0] === k) return memoG[1];
  const alto = o => altaz(horDe(o)).alt, L = [];
  for (const [id, de, tit, txt] of GUIA) { const o = CLAVE[id]; if (!o || alto(o) < 12 || de && de.some(h => altaz(deHip(h)).alt < 4)) continue; L.push({ o, de, tit, txt }); }
  const pl = BODY.filter(b => !['Sun', 'Uranus', 'Neptune', 'Mercury'].includes(b.id) && alto(b) > 8).map(o => ({ o, tit: o.id === 'Moon' ? 'La Luna' : 'Un planeta: ' + nombre(o), txt: CUERPOS[o.id][5] }));
  L.push(...pl.filter(p => p.o.id !== 'Moon'), ...pl.filter(p => p.o.id === 'Moon'));
  memoG = [k, L]; return L;
}
function irPaso(i) { const L = pasosGuia(); tab = 'guia'; paso = Math.max(0, Math.min(L.length - 1, i)); const G = L[paso]; sel = G ? G.o : null; J?.marca(); panel(); sucio = true; if (G) { let f = G.o.k === 'con' ? 62 : 70; if (G.de) { const a = deHip(G.de[0]), b = horDe(G.o), an = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / R, m = altaz(a.map((x, j) => (x + b[j]) / 2 / Math.cos(an * R / 2))); ir(m.az, Math.max(3, Math.min(85, m.alt)), Math.max(45, Math.min(110, an * 1.7))); } else enfoca(G.o, f); } }
function vGuia() {
  const L = pasosGuia(), G = L[paso], otros = [['Madrid', 'hemisferio norte'], ['Quito', 'ecuador'], ['Buenos Aires', 'hemisferio sur']].filter(x => x[0] !== lugar[0]);
  const mundo = `<h3>¿Se ve igual en todo el mundo?</h3><p>No. Lo que más cuenta es la latitud: cuanto más al sur viajas, más baja queda la Estrella Polar y más estrellas nuevas asoman por el sur. En el hemisferio sur, Orión aparece cabeza abajo. Mira cómo está ahora mismo en otros sitios:</p><div class="fila">${otros.map(x => `<button data-lugar="${x[0]}">${x[0]}<span class="sub"> · ${x[1]}</span></button>`).join('')}${lee('lugar', null) ? `<button class="fuerte" data-lugar="auto">Volver a ${esc(detecta()[0])}</button>` : ''}</div>`;
  if (!G) return `<h2>Poco que ver ahora</h2><p>A esta hora no hay figuras fáciles bien altas. Prueba más tarde, con el cielo oscuro.</p>${mundo}`;
  const p = altaz(horDe(G.o));
  return `<p class="sub">Desde ${esc(lugar[0])}, paso ${paso + 1} de ${L.length}</p><h2>${G.tit}</h2><p class="caja">Ponte mirando al <b>${rumbo(p.az)}</b>. Está <b>${punos(p.alt)}</b>.</p><p>${G.txt}</p><div class="fila">${paso ? '<button data-paso="-1">Anterior</button>' : ''}${paso < L.length - 1 ? '<button class="fuerte" data-paso="1">Siguiente</button>' : ''}<button data-tab="ficha">Leer más</button></div><p class="sub">Un puño con el brazo estirado mide unos 10° de cielo.</p>${mundo}`;
}
const TABS = [['juntos', 'Juntos'], ['ficha', 'Ficha'], ['noche', 'Esta noche'], ['mas', 'Más']], MAS = ['guia', 'juego', 'luces', 'ajustes'];
const vMas = () => `<h2>Más</h2><div class="lista"><button data-tab="ajustes"><b>Ajustes</b><small>Qué se ve en el mapa, luz roja y órbitas de satélites.</small></button><button data-tab="guia"><b>Guía del cielo</b><small>De una estrella a la siguiente, paso a paso.</small></button><button data-tab="juego"><b>Juego</b><small>Encuentra constelaciones sin los nombres.</small></button><button data-tutorial><b>Cómo se usa</b><small>El tutorial del principio, otra vez.</small></button><button data-tab="luces"><b>¿Qué luz es?</b><small>Aviones, satélites, meteoros y otras luces.</small></button></div>`;
const dl = f => '<dl>' + f.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('') + '</dl>';
const item = (o, der, sub) => `<button data-ir="${esc(idDe(o))}"><b>${esc(nombre(o))}</b><span>${der}</span><small>${sub}</small></button>`;
let CLAVE = {};
function panel(suave) {
  $('tabs').innerHTML = '<button data-sube class="solomovil">Mapa</button>' + TABS.map(([k, n]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${tab === k || k === 'mas' && MAS.includes(tab)}">${n}</button>`).join('');
  const y = $('cuerpo').scrollTop; $('cuerpo').innerHTML = { juntos: () => J.vista(), mas: vMas, guia: vGuia, ficha, noche: vNoche, juego: vJuego, luces: vLuces, ajustes: vAjustes }[tab](); $('cuerpo').scrollTop = suave ? y : 0; J?.banda();
}
function ficha() {
  const o = sel; if (!o) return '<h2>Pulsa el cielo</h2><p>Toca una estrella, un planeta, un satélite o cualquier zona del mapa para ver qué es. Arrastra para mirar alrededor y usa la rueda o dos dedos para acercarte.</p>';
  const v = horDe(o), p = v && altaz(v); let cuerpo = '', sub = tipo(o), datos = [], extra = '';
  const alt = p && (p.alt > 0 ? `<p class="caja">Mira al <b>${rumbo(p.az)}</b>: está <b>${punos(p.alt)}</b> (${num(p.alt)}°).${p.alt < 10 ? ' Hace falta un horizonte despejado.' : ''}</p>` : `<p class="caja">Ahora está bajo el horizonte.</p>`);
  if (o.k === 'star') {
    const e = ESTR[o.id], M0 = o.d && o.m - 5 * Math.log10(o.d / 32.6156), L = o.d && 10 ** (.4 * (4.83 - M0)), T = Math.round(4600 * (1 / (.92 * o.bv + 1.7) + 1 / (.92 * o.bv + .62)) / 100 - 2.73) * 100;
    const desig = GRIEGO[o.b[0]] ? `${o.b} ${CON[o.con]?.gen || ''}` : ''; sub = 'Estrella' + (desig ? ', ' + desig : '');
    const h = historiaPropia(idDe(o)) || e?.[1]; cuerpo = h ? `<p>${h}</p>` : '';
    const año = +local(t).slice(0, 4) - Math.round(o.d);
    datos = [['Brillo', `magnitud ${num(o.m, 2)}`], STARS.indexOf(o) < 100 && ['Puesto', `la ${STARS.indexOf(o) + 1}.ª más brillante`], ['Se ve', magTxt(o.m)], o.d && ['Distancia', `unos ${redondo(o.d)} años luz`], ['Color', ['azul', 'blanco azulado', 'blanco', 'blanco amarillento', 'anaranjado', 'rojizo'][o.c]], ['Temperatura', `unos ${num(T)} °C`], L && ['Luz que emite', L > 1.5 ? `${redondo(L)} veces la del Sol` : L > .67 ? 'similar a la del Sol' : `el ${num(L * 100, L < .1 ? 1 : 0)} % de la del Sol`]];
    if (o.d && o.d < 1500) extra = `<p>La luz que ves salió de ella ${año > 0 ? 'hacia el año ' + año : 'antes de nuestra era'}.</p>`;
    if (CON[o.con]) extra += enlace(CON[o.con], 'Está en ');
  } else if (o.k === 'con') {
    const [, org, txt, enc] = CONS[o.id], br = STARS.filter(s => s.con === o.id).slice(0, 5); sub = `Constelación, en latín ${o.la}`;
    let m = ((o.ra + 360) % 360 / 15 - 10) / 2; const d0 = new Date(Date.UTC(2026, 2, 21) + m * 30.44 * DIA);
    cuerpo = `<p>${historiaPropia(idDe(o)) || txt}</p>${enc ? `<h3>Cómo encontrarla</h3><p>${enc}</p>` : ''}`;
    datos = [['Origen', org === 'clásica' ? 'la Antigüedad' : 'siglos XVI a XVIII'], ['Mejor mes', `${MESES[d0.getUTCMonth()]}, hacia las 22 h`], ['Abreviatura', o.id]];
    extra = `<h3>Sus estrellas más brillantes</h3><div class="lista">${br.map(s => item(s, 'mag. ' + num(s.m, 1), s.d ? `a unos ${redondo(s.d)} años luz` : 'distancia incierta')).join('')}</div>`;
    const ds = DSO.filter(d => conEn(d.v) === o); if (ds.length) extra += `<h3>También aquí</h3><div class="lista">${ds.map(d => item(d, 'mag. ' + num(d.m, 1), d.tipo)).join('')}</div>`;
    const pl = BODY.filter(b => conEn(cuerpos[b.id].v) === o); if (pl.length) extra += `<h3>De paso en esta fecha</h3><div class="lista">${pl.map(b => item(b, '', tipo(b))).join('')}</div>`;
  } else if (o.k === 'body') {
    const c = CUERPOS[o.id], b = cuerpos[o.id], T = new Date(t), il = o.id === 'Sun' ? null : A.Illumination(o.id, T), km = b.dist * 149597870.7, c0 = conEn(b.v);
    cuerpo = `<p>${historiaPropia(idDe(o)) || c[4]}</p><h3>Cómo reconocerlo</h3><p>${c[5]}</p>`; if (o.id === 'Moon') cuerpo = cuerpo.replace('reconocerlo', 'mirarla');
    datos = [o.id === 'Moon' && ['Fase', fase()], il && ['Iluminado', num(il.phase_fraction * 100) + ' %'], il && o.id !== 'Moon' && ['Brillo', `magnitud ${num(il.mag, 1)}`], il && o.id !== 'Moon' && ['Se ve', magTxt(il.mag)], ['Distancia', o.id === 'Moon' ? num(km) + ' km' : num(km / 1e6) + ' millones de km'], o.id !== 'Moon' && ['Su luz tarda', b.dist * 8.3168 > 90 ? num(b.dist * 8.3168 / 60, 1) + ' horas' : num(b.dist * 8.3168) + ' minutos'], ['Diámetro', num(c[3] * 2) + ' km']];
    if (o.id === 'Moon') { const n = A.SearchMoonPhase(180, T, 40); if (n) datos.push(['Próxima llena', dia(n.date.getTime())]); }
    if (c0) extra = enlace(c0, 'Ahora cruza ');
  } else if (o.k === 'dso') { sub = o.tipo + (/^M\d|^NGC/.test(o.id) && o.id !== o.nombre ? ', ' + o.id.replace('NGC', 'NGC ') : ''); cuerpo = `<p>${historiaPropia(idDe(o)) || o.texto}</p>`; datos = [['Brillo', 'magnitud ' + num(o.m, 1)], ['Se ve', magTxt(o.m)]]; const c0 = conEn(o.v); if (c0) extra = enlace(c0, 'Está en '); }
  else if (o.k === 'met') { cuerpo = `<p>Los meteoros parecen salir de este punto, el radiante, pero cruzan todo el cielo. No hace falta mirar justo aquí: túmbate y abarca lo máximo posible. El polvo procede ${('de ' + o.origen).replace('de el ', 'del ').replace('de probablemente el', 'probablemente del')}.</p>`; datos = [['Activa', `del ${mdia(o.ini)} al ${mdia(o.fin)}`], ['Máximo', 'hacia el ' + mdia(o.max)], ['Ritmo ideal', `hasta ${o.zhr} por hora`]]; extra = '<p class="sub">El ritmo ideal supone un cielo muy oscuro con el radiante en lo más alto. Lo normal es ver bastantes menos.</p>'; }
  else {
    cuerpo = `<p>${esc(historiaPropia(idDe(o)) || o.texto)}</p>`; const q = o.p, d = viejo(o, t);
    if (q) datos = [['Vuela a', num(q.altura) + ' km de altura'], ['Está de ti a', num(q.km) + ' km'], ['Ahora mismo', q.luz ? 'le da el Sol' : 'en la sombra de la Tierra']];
    const ps = pasos(o); extra = `<h3>Próximos pasos visibles</h3>` + (ps.length ? `<div class="lista">${ps.map(p => `<p class="caja"><b>${cuando(p.ini).replace(/^./, c => c.toUpperCase())}</b><br>${Math.max(1, Math.round((p.fin - p.ini) / MIN))} min, del ${rumbo(p.a0)} al ${rumbo(p.a1)}, hasta ${num(p.max)}° de altura.</p>`).join('')}</div>` : `<p>${d > 12 ? 'Los datos de su órbita son demasiado antiguos para esta fecha.' : 'Ninguno en los próximos cinco días con noche y luz del Sol sobre el satélite.'}</p>`);
    extra += `<p class="sub">Órbita del ${esc(partes(o.epoca, { day: 'numeric', month: 'long', year: 'numeric' }))}. ${d > 5 ? '<b>Conviene actualizarla</b>: el error ya puede ser de minutos.' : 'Pierde precisión tras una o dos semanas.'} <button data-tab="ajustes">Actualizar órbitas</button></p>`;
  }
  let sp = ''; if (o.k !== 'sat') { const s = salidas(o); sp = dl(s.sale || s.pone ? [s.sale && ['Sale', cuando(s.sale)], s.culmina && ['Más alto', `${hora(s.culmina)}, a ${num(s.max)}°`], s.pone && ['Se pone', cuando(s.pone)]] : [p.alt > 0 ? ['Horario', 'no se pone nunca desde aquí'] : ['Horario', o.k === 'body' ? 'no sale desde aquí en esta fecha' : 'nunca sale desde aquí'], p.alt > 0 && s.culmina && ['Más alto', `${hora(s.culmina)}, a ${num(s.max)}°`]]); }
  const ver = o.k !== 'sat' && (o.k === 'body' || 90 - Math.abs(lugar[1] - o.dec) > 3) && o.id !== 'Sun' && (!p || p.alt < 10 || altaz(cuerpos.Sun.h).alt > -6);
  return `<h2>${esc(nombre(o))}</h2><p class="sub">${esc(sub)}</p>${alt || ''}<div class="fila"><button data-centra>Ver en el mapa</button><span id="fvoz">${J.botonVoz()}</span>${ver ? '<button data-proxima class="fuerte">¿Cuándo se verá bien?</button>' : ''}</div>${cuerpo}${dl(datos)}${o.k === 'sat' ? '' : '<h3>Desde ' + esc(lugar[0]) + '</h3>'}${sp}${extra}`;
}
const enlace = (o, a) => `<p>${a}<button data-ir="${idDe(o)}">${esc(nombre(o))}</button></p>`;
function vNoche() {
  const { a, b, P } = agenda(), T = new Date(t), il = A.Illumination('Moon', T), sp = SATS.flatMap(s => pasos(s).filter(p => p.ini > a && p.ini < b).map(p => ({ s, p }))).sort((x, y) => x.p.ini - y.p.ini);
  const orden = Object.entries(P).filter(x => x[1]).map(([id, q]) => ({ id, q, m: A.Illumination(id, T).mag })).sort((x, y) => x.m - y.m), no = Object.keys(P).filter(k => !P[k]).map(k => CUERPOS[k][0]);
  const ll = MET.filter(activa);
  return `<h2>${dia(a).replace(/^./, c => c.toUpperCase())}</h2><p class="sub">${polar(a) ? (solAlt(a) < 5 && solAlt((a + b) / 2) < -8 ? 'Noche polar en ' + esc(lugar[0]) + ': hoy el Sol no llega a salir.' : 'En ' + esc(lugar[0]) + ' el Sol no se pone en esta fecha.') : `Anochece a las ${hora(a)} y amanece a las ${hora(b)} en ${esc(lugar[0])}.`}</p>
  <p class="caja">${fase()}, iluminada al ${num(il.phase_fraction * 100)} %. ${il.phase_fraction > .6 ? 'Su luz tapa las estrellas débiles y la Vía Láctea mientras esté alta.' : 'Buena noche para buscar objetos débiles cuando la Luna no esté.'}</p>
  <h3>Luna y planetas</h3><div class="lista">${orden.map(({ id, q, m }) => item({ k: 'body', id }, `${hora(q.ini)} a ${hora(q.fin)}`, `Mejor a las ${hora(q.tm)}, hacia el ${rumbo(q.az)}, a ${num(q.max)}°.${m > 5.6 ? ' Con prismáticos.' : ''}`)).join('')}</div>${no.length ? `<p class="sub">Esta noche no se ven bien: ${no.join(', ')}.</p>` : ''}
  <h3>Satélites</h3>${sp.length ? `<div class="lista">${sp.map(({ s, p }) => item(s, hora(p.ini), `Del ${rumbo(p.a0)} al ${rumbo(p.a1)}, hasta ${num(p.max)}° de altura.`)).join('')}</div>` : '<p>Ningún paso visible de los satélites cargados esta noche.</p>'}
  <h3>Lluvias de estrellas</h3>${ll.length ? `<div class="lista">${ll.map(m => item(m, 'máx. ' + mdia(m.max), `Hasta ${m.zhr} por hora en condiciones ideales.`)).join('')}</div>` : '<p>No hay ninguna importante activa en esta fecha.</p>'}`;
}
const vLuces = () => `<h2>¿Qué luz es?</h2><p>Busca la descripción que más se parezca a lo que has visto.</p><div>${LUCES.map(([q, r]) => `<details><summary>${q}</summary><p>${r}</p></details>`).join('')}</div><p class="sub">Si la estás viendo ahora, búscala en el mapa: enseña el cielo de este momento.</p>`;
function vAjustes() {
  const c = [['facil', 'Vista fácil: solo lo más reconocible'], ['figuras', 'Dibujos de las constelaciones'], ['lineas', 'Líneas de constelaciones'], ['nombres', 'Nombres de constelaciones'], ['estrellas', 'Nombres de estrellas'], ['via', 'Vía Láctea'], ['profundo', 'Nebulosas, cúmulos y galaxias'], ['sat', 'Satélites'], ['lluvias', 'Lluvias de estrellas activas'], ['suelo', 'Suelo opaco'], ['ecl', 'Eclíptica y ecuador celeste'], ['roja', 'Luz roja, para no perder la adaptación a la oscuridad']];
  return `<h2>Ajustes</h2><h3>Lugar</h3><p>Ves el cielo desde <b>${esc(lugar[0])}</b>.</p><button data-lugar-abrir>Cambiar de lugar</button>
  <h3>Qué se muestra</h3><div>${c.map(([k, n]) => `<label class="op"><input type="checkbox" id="capa-${k}" data-capa="${k}" ${capas[k] ? 'checked' : ''}>${n}</label>`).join('')}</div>
  <h3>Órbitas de satélites</h3><p>Las órbitas cambian cada día. Abre los datos de <a href="https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle" target="_blank" rel="noopener">estaciones espaciales</a> o de los <a href="https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle" target="_blank" rel="noopener">satélites más brillantes</a> en CelesTrak, copia el texto y pégalo aquí.</p>
  <textarea id="tle" aria-label="Datos de órbitas en formato TLE" placeholder="ISS (ZARYA)&#10;1 25544U …&#10;2 25544 …"></textarea><div class="fila"><button id="ptle">Cargar órbitas</button><button id="btle">Volver a las incluidas</button></div><p id="mtle" role="status">${SATS.length} satélites cargados.</p>
  <p class="sub">Dibujos: Stellarium, Free Art License. Estrellas: catálogos Hipparcos y HYG. Figuras y límites: d3-celestial. Planetas: Astronomy Engine. Satélites: satellite.js y CelesTrak. Ciudades: GeoNames, CC BY 4.0. Voz de las historias: Eva Dorado, con ElevenLabs (elevenlabs.io).</p>`;
}

/* ---------- juego ---------- */
function opciones() {
  const alto = o => altaz(horDe(o)).alt;
  if (juego.que === 'con') return Object.values(CON).filter(c => c.rank <= (juego.dificil ? 2 : 1) && alto(c) > 18);
  return [...STARS.filter(s => s.m < 2.1 && ESTR[s.id] && alto(s) > 12), ...BODY.filter(b => !['Sun', 'Uranus', 'Neptune'].includes(b.id) && alto(b) > 8)];
}
function nueva() { const o = opciones(), l = o.filter(x => !juego.vistos.includes(idDe(x))); const z = l.length ? l : o; if (!z.length) { juego.obj = null; return panel(); } juego.obj = z[Math.floor(Math.random() * z.length)]; juego.vistos = l.length ? [...juego.vistos, idDe(juego.obj)] : [idDe(juego.obj)]; juego.msg = ''; juego.hecho = false; juego.fallo = false; sel = null; panel(); sucio = true; }
function responde(o) {
  if (!juego.obj || juego.hecho || !o) return; const e = juego.obj; let ok = o === e || idDe(o) === idDe(e), c = o.k === 'con' ? o : conEn(o.k === 'body' ? cuerpos[o.id].v : o.v || [1, 0, 0]);
  if (e.k === 'con') ok = c === e;
  if (ok) { if (!juego.fallo) juego.bien++; juego.total++; juego.hecho = true; sel = e; juego.msg = juego.fallo ? '¡Ahora sí!' : '¡Correcto!'; if (e.k === 'con') { aprendidas.add(e.id); graba('aprendidas', [...aprendidas]); } }
  else { juego.fallo = true; juego.msg = `Eso es ${esc(nombre(e.k === 'con' ? c || o : o))}. Prueba otra vez.`; }
  panel(); sucio = true;
}
function vJuego() {
  const pr = `<p>Has localizado ${aprendidas.size} de 88 constelaciones.</p><div class="barra"><i style="width:${aprendidas.size / .88}%"></i></div>`;
  if (!juego?.on) return `<h2>Encuéntralas tú</h2><p>Se ocultan los nombres y tienes que señalar en el mapa lo que se te pide. Solo se preguntan cosas que están ahora en el cielo.</p><div class="lista"><button data-juego="con"><b>Constelaciones</b><small>Las más conocidas, con sus líneas dibujadas.</small></button><button data-juego="con" data-dif="1"><b>Constelaciones sin líneas</b><small>Solo estrellas, como en el cielo real.</small></button><button data-juego="ast"><b>Estrellas y planetas</b><small>Las luces más brillantes de la noche.</small></button></div>${pr}`;
  const e = juego.obj; if (!e) return '<h2>Nada que preguntar</h2><p>Ahora no hay suficientes objetos altos. Vuelve a intentarlo más tarde.</p><button data-fin>Salir del juego</button>';
  const pista = e.k === 'con' ? CONS[e.id][3] || CONS[e.id][2] : e.k === 'star' ? `Está en ${nombre(CON[e.con])}.` : CUERPOS[e.id][5];
  return `<p class="sub">Aciertos a la primera: ${juego.bien} de ${juego.total}</p><p class="reto">${juego.hecho ? esc(nombre(e)) : `¿Dónde está ${esc(nombre(e))}?`}</p>${juego.msg ? `<p class="caja" role="status"><b>${juego.msg}</b></p>` : ''}
  ${juego.hecho ? `<p>${e.k === 'con' ? CONS[e.id][2] : e.k === 'star' ? ESTR[e.id][1] : CUERPOS[e.id][4]}</p><button class="fuerte" data-sig>Siguiente</button>` : `<details><summary>Pista</summary><p>${pista}</p></details><div class="fila"><button data-rend>Enséñamela</button><button data-sig>Saltar</button></div>`}
  <div class="fila"><button data-fin>Salir del juego</button></div>${juego.que === 'con' ? pr : ''}`;
}

/* ---------- eventos del panel ---------- */
function abre(id) { const o = CLAVE[id] || SATS.find(s => idDe(s) === id); if (!o) return; elige(o, true); }
const pulsa = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { if (d.tab === 'guia') return irPaso(paso); tab = d.tab; panel(); sucio = true; }
  else if (d.paso) irPaso(paso + +d.paso);
  else if (d.lugar) { d.lugar === 'auto' ? mudar(detecta(), true) : mudar(LUGARES.find(l => l[0] === d.lugar)); }
  else if (d.ir) abre(d.ir);
  else if ('tutorial' in d) tutorial(true);
  else if ('centra' in d) enfoca(sel);
  else if ('proxima' in d) { b.textContent = 'Calculando…'; setTimeout(() => { const ms = proxima(sel); b.replaceWith(Object.assign(document.createElement('p'), { textContent: ms ? `Se verá bien desde ${cuando(ms)}.` : `No llega a verse bien desde ${lugar[0]} en el próximo año.` })); }, 30); }
  else if (d.juego) { juego = { on: true, que: d.juego, dificil: !!d.dif, bien: 0, total: 0, vistos: [] }; aviso(''); ir(cam.az, 45, 110); nueva(); }
  else if ('sig' in d) nueva();
  else if ('rend' in d) { juego.hecho = true; juego.total++; juego.msg = 'Aquí está.'; sel = juego.obj; enfoca(sel, 80); panel(); }
  else if ('fin' in d) { juego = null; panel(); reloj(); sucio = true; }
  else if (b.id === 'ptle') { const x = $('tle').value, n = leeTLE(x).length; if (n) { graba('tle', x); cargaSats(); calcula(); indexa(); } $('mtle').textContent = n ? `${n} órbitas leídas. Hay ${SATS.length} satélites en el mapa.` : 'No he encontrado ninguna órbita válida. Copia las tres líneas completas de cada satélite.'; }
  else if (b.id === 'btle') { graba('tle', ''); cargaSats(); calcula(); indexa(); $('mtle').textContent = `${SATS.length} satélites cargados.`; }
};
$('panel').addEventListener('click', e => { const d = e.target.closest('button')?.dataset; pulsa(e); if (!d) return; if ('centra' in d || d.paso || d.juego || 'sig' in d || 'rend' in d) sube(); else if (d.ir || d.tab) baja(); });
$('banda').addEventListener('click', pulsa);

$('panel').addEventListener('change', e => { const d = e.target; if (d.dataset.capa) { capas[d.dataset.capa] = d.checked; graba('capas', capas); $('roja').hidden = !capas.roja; vista(); limita(); } });
function mudar(l, auto) {
  lugar = l; graba('lugar', auto ? null : l); obs = new A.Observer(l[1], l[2], 0); t = Date.now();
  selLugar(); paso = 0; calcula(); reloj(); J?.lugar(); if (juego?.on) nueva(); else if (tab === 'guia') irPaso(0); else { panel(true); orienta(); }
}
const selLugar = () => { $('donde').textContent = lugar[0]; };
$('donde').onclick = () => J.pregunta();
function orienta() { const o = sel && horDe(sel) && altaz(horDe(sel)).alt > 5 ? sel : pasosGuia()[0]?.o; if (o) enfoca(o, 85); }

$('bpanel').onclick = () => $('app').classList.toggle('solo');

/* ---------- buscador ---------- */
const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); let IDX = [], foco = 0;
function indexa() { const L = todo(); CLAVE = Object.fromEntries(L.map(o => [idDe(o), o])); IDX = L.map(o => ({ o, s: llano(nombre(o) + ' ' + (o.la || '') + ' ' + (o.n || '') + ' ' + o.id) })); }
$('q').oninput = () => { const q = llano($('q').value.trim()); foco = 0; if (!q) return $('res').hidden = true; const r = IDX.map(x => ({ ...x, i: !q.split(/\s+/).every(w => x.s.includes(w)) ? 9 : (x.s.startsWith(q) ? 0 : x.s.includes(' ' + q) ? 1 : 2) + (x.o.k === 'star' ? .1 + Math.max(0, x.o.m) * .35 : 0) })).filter(x => x.i < 9).sort((a, b) => a.i - b.i).slice(0, 8); $('res').innerHTML = r.length ? r.map((x, i) => `<button data-o="${esc(idDe(x.o))}" class="${i ? '' : 'on'}"><span>${esc(nombre(x.o))}</span><small>${esc(tipo(x.o))}</small></button>`).join('') : '<p style="padding:10px">Nada con ese nombre.</p>'; $('res').hidden = false; };
$('q').onkeydown = e => { const b = [...$('res').querySelectorAll('button')]; if (e.key === 'Escape') $('res').hidden = true; if (!b.length) return; if (e.key === 'Enter') b[foco].click(); const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); b[foco].classList.remove('on'); foco = (foco + d + b.length) % b.length; b[foco].classList.add('on'); } };
$('res').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (juego?.on) juego = null; abre(b.dataset.o); $('res').hidden = true; $('q').value = ''; $('q').blur(); reloj(); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('.busca')) $('res').hidden = true; });

/* ---------- relato hablado y conexión ---------- */
const historia = o => historiaDe(idDe(o), o.k === 'star' ? o.con : null) || { audio: null, texto: o.k === 'star' ? [ESTR[o.id]?.[1], CON[o.con] && `Está en la constelación de ${nombre(CON[o.con])}. ${CONS[o.con][2]}`].filter(Boolean).join(' ') : o.k === 'con' ? CONS[o.id][2] : o.k === 'body' ? CUERPOS[o.id][4] : o.k === 'met' ? 'De este punto parecen salir las estrellas fugaces. No lo miréis fijamente: abarcad todo el cielo que podáis.' : o.texto };
const relato = o => historia(o).texto;
function desde(o, l, ms) { if (!o || o.k === 'sat') return null; const m = A.Rotation_EQJ_HOR(A.MakeTime(new Date(ms)), new A.Observer(l[1], l[2], 0)).rot; return altaz(gira(m, o.k === 'body' ? eqCuerpo(o.id, ms).v : o.v)); }
function conecta() {
  AP = Apuntar({ lugar: () => lugar, nombre, azimut: o => altaz(horDe(o)).az, empieza: () => { vuelo++; baseMovil = null; cam.fov = 62; sucio = true; }, acaba: () => { baseMovil = null; limita(); },
    referencias: () => [CLAVE['body:Moon'], CLAVE['body:Venus'], CLAVE['body:Jupiter'], ...[32349, 91262, 24608, 69673, 24436, 11767].map(h => CLAVE['star:' + h])].filter(o => { const h = altaz(horDe(o)).alt; return h > 8 && h < 68 && (o.id === 'Moon' || altaz(cuerpos.Sun.h).alt < -4); }) });
  J = Juntos({ esc, lee, graba, nombre, relato, historia, desde, rumbo, punos, mudar, panel: () => panel(true), id: idDe, objeto: k => k && CLAVE[k] || null,
    estado: () => ({ sel: idDe(sel) || null, lugar, t }),
    mira: o => { if (juego?.on || dedos.size) return; if (tab === 'ficha') tab = 'juntos'; panel(true); enfoca(o); }, elige: o => { if (juego?.on) juego = null; elige(o, true); }, abre: k => { if (!juego?.on) { tab = k; panel(); } },
    repinta: () => { sucio = true; }, panelJuntos: () => { if (tab === 'juntos') panel(true); }, tutorial, movil, sobreMapa, sube, baja, jugando: () => !!juego?.on, panelVoz: () => { if (tab === 'juntos') panel(true); else if ($('fvoz')) $('fvoz').innerHTML = J.botonVoz(); }, avisa: aviso,
    brillantes: () => [...STARS.filter(s => s.m < 2.1 && ESTR[s.id]), ...BODY.filter(b => !['Sun', 'Uranus', 'Neptune', 'Mercury'].includes(b.id)), DSO.find(d => d.id === 'M45')] });
}

/* ---------- tutorial de entrada ---------- */
function tutorial(forzar) {
  if (!forzar && lee('tutorial2', false)) return; sube();
  const P = [
    [null, 'Este es tu cielo, ahora mismo', 'Arrastra para mirar alrededor. Junta o separa dos dedos para acercarte. La <b>N</b> roja marca el norte.'],
    [null, 'Mirad juntos la misma estrella', 'Toca una estrella y la otra persona verá al momento cuál has marcado. Le saldrá esto:<span class="demo" aria-hidden="true"><i></i><span><b>Ana</b> ha marcado <b>Rigel</b></span><em>Mirar juntos</em></span><strong>Al tocar «Mirar juntos», los dos oís su historia a la vez.</strong> Sube el volumen.', true],
    AP?.hay && ['#apunta', 'Apunta al cielo', `Con este botón, que es opcional, el mapa sigue a tu móvil y una flecha te lleva hasta la estrella.<ul>${typeof DeviceOrientationEvent.requestPermission === 'function' ? '<li>El iPhone pedirá permiso para usar los sensores: acéptalo.</li>' : ''}<li>Aléjate de coches, barandillas y fundas con imán.</li><li>Si no coincide con el cielo, toca <b>Calibrar</b>. En Laponia, hazlo siempre al empezar.</li></ul>`],
    [movil() ? '#tiempo' : '#tabs', 'Y aquí, lo demás', movil() ? 'Desliza hacia arriba desde esta barra para ver quién está, la ficha de cada estrella y qué se ve esta noche.' : 'Quién está conectado, la ficha de cada estrella y qué se ve esta noche.']].filter(Boolean);
  let i = 0; const d = $('dtuto'), foco = $('tfoco');
  const pon = () => {
    const [q, t, x, clave] = P[i], b = q && document.querySelector(q)?.getBoundingClientRect(), c = $('tcarta');
    foco.hidden = !b; if (b) Object.assign(foco.style, { left: b.left - 6 + 'px', top: b.top - 6 + 'px', width: b.width + 12 + 'px', height: b.height + 12 + 'px' }); d.classList.toggle('sinfoco', !b); c.classList.toggle('clave', !!clave);
    $('tnum').textContent = `${i + 1} de ${P.length}`; $('ttit').textContent = t; $('ttxt').innerHTML = x; $('tsig').textContent = i < P.length - 1 ? 'Siguiente' : 'Empezar'; $('tsalta').hidden = i === P.length - 1;
    const bajo = innerHeight < 480; c.classList.toggle('lado', bajo); c.style.maxHeight = 'none'; c.scrollTop = 0; let y = b ? b.bottom + 20 : Math.max(8, (innerHeight - c.offsetHeight) / 2);
    if (b && b.top > innerHeight / 2) { c.style.maxHeight = b.top - 28 + 'px'; y = b.top - 20 - c.offsetHeight; } else { if (bajo && b) y = 8; c.style.maxHeight = innerHeight - y - 8 + 'px'; }
    c.style.top = Math.max(8, y) + 'px';
  };
  $('tsig').onclick = () => { if (++i < P.length) pon(); else d.close(); }; $('tsalta').onclick = () => d.close(); d.onclose = () => graba('tutorial2', true);
  d.showModal(); pon(); $('tsig').focus();
}

/* ---------- bucle y arranque ---------- */
let seg = 0, minuto = Math.floor(Date.now() / MIN);
function bucle(n) {
  if (n - seg > 1000) { seg = n; t = Date.now(); calcula(); reloj(); if (listo && Math.floor(t / MIN) !== minuto) { minuto = Math.floor(t / MIN); if (['juntos', 'ficha', 'noche'].includes(tab) && !$('cuerpo').contains(document.activeElement)) panel(true); } }
  if (AP?.on()) { const q = AP.paso(); if (q) { baseMovil = q.base; cam.az = q.az; cam.alt = q.alt; sucio = true; } }
  if (sucio) { sucio = false; pinta(); } requestAnimationFrame(bucle);
}
const tam = new ResizeObserver(() => { const b = $('cielo').getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!b.width) return; TOPE = movil() ? document.querySelector('header').offsetHeight : 0; PIE = movil() ? $('tiempo').offsetHeight : 0; $('app').style.setProperty('--pie', PIE + 'px'); W = b.width; Hh = b.height; cv.width = W * d; cv.height = Hh * d; g.setTransform(d, 0, 0, d, 0, 0); if (listo) { pinta(); sucio = true; } });
async function orbitas() { // fuera de Claude se piden a CelesTrak, como mucho una vez al día
  if (window.claude?.use || Date.now() - lee('tleHora', 0) < DIA) return;
  try { const T = await Promise.all([25544, 48274, 20580].map(async n => { const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${n}&FORMAT=tle`); if (!r.ok) throw r.status; return r.text(); })); const x = T.join('\n'); if (leeTLE(x).length) { graba('tleAuto', x); graba('tleHora', Date.now()); cargaSats(); indexa(); calcula(); } } catch (e) { console.warn('Órbitas sin actualizar', e); }
}
async function arranca(previo) {
  const d = await (await fetch('datos/cielo.json')).json();
  STARS = d.estrellas.map(([id, ra, dec, m, bv, ly, n, b, con]) => ({ k: 'star', id, ra, dec, m, bv, d: ly, n, b, con, c: colorBV(bv), v: vec(ra, dec) })); STARS.forEach(s => porHip[s.id] = s);
  for (const id in d.constelaciones) { const c = d.constelaciones[id]; CON[id] = { k: 'con', id, la: c.la, gen: c.gen, rank: c.rank, ra: c.c[0], dec: c.c[1], v: vec(...c.c), L: c.l.map(s => s.map(p => vec(...p))), B: c.b.map(s => s.map(p => vec(...p))) }; }
  VIA = d.viaLactea.map(([ra, dec, k]) => ({ v: vec(ra, dec), d: k }));
  cargaSats(); indexa(); listo = true; orbitas();
  if (previo?.cam) { cam = previo.cam; tab = previo.tab; calcula(); sel = CLAVE[previo.sel] || null; }
  else calcula();
  $('carga').remove(); $('roja').hidden = !capas.roja; tam.observe($('cielo')); tam.observe($('tiempo')); selLugar(); vista(); reloj(); conecta(); if (previo?.cam) { panel(); J.empieza(); } else { const L = pasosGuia(); if (L[0]) { const p = altaz(horDe(L[0].o)); cam = { az: p.az, alt: Math.max(20, p.alt), fov: 90 }; } panel(); J.pregunta(); } requestAnimationFrame(bucle);
  document.fonts?.ready.then(() => sucio = true); document.fonts?.load('italic 500 18px Alegreya').then(() => sucio = true).catch(() => {});
}
const falla = e => { console.error(e); const c = $('carga'); if (c) c.textContent = 'No se ha podido cargar el catálogo de estrellas. Recarga la página para intentarlo de nuevo.'; };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ cam, tab: tab === 'juego' ? 'ficha' : tab, sel: idDe(sel) }));
if (hot?.ready) hot.ready(d => arranca(d).catch(falla)); else arranca(hot?.data).catch(falla);
}
