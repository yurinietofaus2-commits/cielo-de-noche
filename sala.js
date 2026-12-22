// Conexión en directo sin cuentas. Los mensajes pasan por servidores MQTT públicos, cifrados
// (AES-GCM) con una clave que sale del código de sala. El código va en el enlace, detrás de «#»,
// así que nunca se envía a ningún servidor.
const SERVIDORES = window.CIELO_SERVIDORES || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];

function codigoSala() {
  const m = location.hash.match(/^#sala-([a-z0-9]{20,40})$/); let c = m && m[1];
  if (!c) try { c = localStorage.getItem('cielo.sala'); } catch {}
  if (!/^[a-z0-9]{20,40}$/.test(c || '')) c = [...crypto.getRandomValues(new Uint8Array(24))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
  try { localStorage.setItem('cielo.sala', c); } catch {}
  history.replaceState(null, '', '#sala-' + c); addEventListener('hashchange', () => location.reload());
  return c;
}

async function abreSala(alCambiarConexion) {
  const cod = codigoSala(), te = new TextEncoder(), hash = s => crypto.subtle.digest('SHA-256', te.encode(s + ':' + cod));
  const tema = 'cielo-de-noche/' + [...new Uint8Array(await hash('tema'))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
  const clave = await crypto.subtle.importKey('raw', await hash('clave'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  if (!window.mqtt) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/mqtt.min.js'; s.onload = ok; s.onerror = mal; document.head.append(s); });
  const yo = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''), otros = new Map(), oyentes = [];
  let mio = {}, n = Date.now(), pend = 0;
  const peers = () => [{ peer: yo, isMe: true, sameTab: true, kind: 'viewer', presence: mio }, ...[...otros].filter(([, o]) => o.s).map(([peer, o]) => ({ peer, isMe: false, sameTab: false, kind: 'viewer', presence: o.s }))];
  const avisa = () => oyentes.forEach(f => f({ peers: peers() }));
  const C = SERVIDORES.map(u => mqtt.connect(u, { clientId: 'cielo_' + yo + Math.random().toString(36).slice(2, 6), clean: true, keepalive: 30, reconnectPeriod: 4000, connectTimeout: 10000 }));
  const hay = () => C.some(c => c.connected);
  async function envia(x) { // cada mensaje lleva el estado completo y un número creciente
    const iv = crypto.getRandomValues(new Uint8Array(12)), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, te.encode(JSON.stringify({ p: yo, n: ++n, s: mio, ...x })))), m = new Uint8Array(12 + d.length);
    m.set(iv); m.set(d, 12); for (const c of C) if (c.connected) c.publish(tema, m, { qos: 0 });
  }
  async function recibe(_, m) {
    if (m.length > 8000 || m.length < 29) return; let x;
    try { m = new Uint8Array(m); x = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: m.slice(0, 12) }, clave, m.slice(12)))); } catch { return; }
    if (!x || typeof x.p !== 'string' || x.p === yo || !Number.isFinite(x.n)) return;
    const a = otros.get(x.p); if (a && x.n <= a.n) return; // repetido por otro servidor
    if (!a && otros.size > 20) return;
    const s = x.fin ? null : x.s && typeof x.s === 'object' ? x.s : {}, igual = a && JSON.stringify(a.s) === JSON.stringify(s);
    otros.set(x.p, { n: x.n, s, v: Date.now() });
    if ((!a || x.hola) && !x.fin) { clearTimeout(pend); pend = setTimeout(() => envia({}), 60 + Math.random() * 120); }
    if (!igual) avisa();
  }
  for (const c of C) {
    c.on('connect', () => { c.subscribe(tema, () => envia({ hola: 1 })); alCambiarConexion(true); });
    c.on('message', recibe); c.on('close', () => alCambiarConexion(hay())); c.on('error', () => {});
  }
  alCambiarConexion(false); // si nada responde en unos segundos, se avisa
  setInterval(() => { envia({}); let q = false; for (const [k, o] of otros) if (o.s && Date.now() - o.v > 75000) { otros.delete(k); q = true; } if (q) avisa(); }, 12000);
  addEventListener('pagehide', () => envia({ fin: 1 }));
  addEventListener('pageshow', e => { if (e.persisted) envia({ hola: 1 }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { C.forEach(c => c.connected || c.reconnect()); envia({ hola: 1 }); } });
  return { presence: async x => { mio = { ...mio, ...x }; await envia({}); }, peers, onPeers: f => { oyentes.push(f); setTimeout(avisa, 0); }, enlace: () => location.href.split('#')[0] + '#sala-' + cod };
}
