// Conexión en directo entre quienes tienen la página abierta, voz y pantalla «¿Dónde estás?».
// Recibe de app.js las funciones del mapa en C.
function Juntos(C) {
  const CLAUDE = !!window.claude?.use, $ = i => document.getElementById(i), { esc, lee, graba } = C, R = Math.PI / 180;
  const COL = ['#74dcf5', '#d9b8ff', '#c5ef8a', '#ffd9a0'];
  const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let sala = null, estado = 'conectando', gente = [], vistos = {}, junto = null, nom = lee('nombre', ''), voz = lee('voz', true), tts = null, hablando = false, turno = 0, temp = 0, entrado = false;

  /* ---------- otras personas ---------- */
  const txt = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
  function persona(p, i) {
    const d = p.presence, L = Array.isArray(d.lug) ? d.lug : [], la = +L[1], lo = +L[2]; let tz = txt(L[3], 60);
    try { new Intl.DateTimeFormat('es', { timeZone: tz }); if (!tz) throw 0; } catch { tz = 'UTC'; }
    const ok = Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
    return { peer: p.peer, nom: txt(d.nom, 30) || (p.isMe ? 'Tú, en otra ventana' : 'La otra persona'), lugar: ok ? [txt(L[0], 60) || 'otro lugar', la, lo, tz] : null, o: C.objeto(txt(d.sel, 40)), col: COL[i % COL.length] };
  }
  function publica() { if (!sala || !entrado) return; const e = C.estado(); sala.presence({ v: 1, sel: e.sel || null, nom, lug: e.lugar}).catch(() => {}); }
  function cambia(peers) {
    const antes = gente.map(p => p.peer);
    gente = peers.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence?.v === 1).sort((a, b) => a.peer < b.peer ? -1 : 1).map(persona);
    if (!entrado) return;
    for (const p of gente) { const k = p.o ? C.id(p.o) : ''; if (k && vistos[p.peer] !== k) calienta(p.o); if (k && vistos[p.peer] !== k && k !== C.estado().sel) C.mira(p.o); vistos[p.peer] = k; }
    if (gente.some(p => !antes.includes(p.peer)) && !C.estado().sel) C.abre('juntos');
    revisa();
  }
  function revisa() { // ¿coincidimos?
    const s = C.estado().sel, con = s ? gente.filter(p => p.o && C.id(p.o) === s) : [], k = con.length ? s : null;
    if (k !== junto) { junto = k; clearTimeout(temp); calla(); if (k) temp = setTimeout(() => { if (junto === k) cuenta(C.objeto(k)); }, 700); }
    banda(); C.repinta();
  }
  const nombres = L => L.map(p => p.nom).join(' y ');
  function banda() {
    const b = $('banda'), s = C.estado().sel, con = gente.filter(p => p.o && C.id(p.o) === s), otra = gente.find(p => p.o && C.id(p.o) !== s);
    if (junto && con.length) b.innerHTML = `<span>Miráis a la vez <b>${esc(C.nombre(C.objeto(junto)))}</b></span>` + botonVoz();
    else if (otra) b.innerHTML = `<i style="background:${otra.col}"></i><span><b>${esc(otra.nom)}</b> ha marcado <b>${esc(C.nombre(otra.o))}</b></span><button class="fuerte" data-acompana="${esc(C.id(otra.o))}">Mirar juntos</button>`;
    const x = C.movil() ? C.sobreMapa() : ''; // en el móvil el panel queda debajo: lo esencial va sobre el mapa
    if (x && !(junto && con.length) && (!otra || C.jugando())) b.innerHTML = x;
    else if (C.movil() && junto && con.length) b.innerHTML += '<button data-baja>Leer</button>';
    b.hidden = !(junto && con.length || otra || x);
  }

  /* ---------- voz ---------- */
  // un único reproductor: los móviles solo dejan sonar al que ya se activó con un toque
  const son = new Audio(); son.preload = 'auto';
  const SILENCIO = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA';
  const hist = o => junto === C.id(o) && escondida(junto) || C.historia(o);
  const calienta = o => { for (const h of o ? [C.historia(o), escondida(C.id(o))] : []) if (h?.audio) fetch(h.audio).catch(() => {}); }; // lo deja descargado antes de coincidir
  function cuenta(o, pedido) { const h = hist(o); return di(h.texto, pedido, h.audio); }
  const botonVoz = () => hablando ? '<button data-calla>Parar voz</button>' : '<button data-oye>Escuchar</button>';
  function habla(x) { if (hablando === x) return; hablando = x; banda(); C.panelVoz(); }
  function calla() { turno++; try { tts?.stop(); } catch {} try { speechSynthesis.cancel(); } catch {} son.onended = son.onerror = null; son.pause(); habla(false); }
  async function di(texto, pedido, audio) {
    if (!voz && !pedido) return; calla(); const mio = turno; habla(true); let empezo = false;
    if (audio) {
      const ok = await new Promise(r => { son.onended = () => r(true); son.onerror = () => r(false); son.src = audio; son.play().catch(() => r(false)); });
      if (mio !== turno) return; if (ok) return habla(false);
    }
    if (tts) {
      const fin = tts.onState?.(e => { if (e.state === 'speaking') empezo = true; });
      try { await tts.speak(texto.slice(0, 1990), { language: 'es' }); if (mio === turno) habla(false); return; }
      catch (e) { if (mio !== turno) return; if (empezo || e?.code === 'not_granted' || e?.code === 'viewer_stopped') return habla(false); }
      finally { if (typeof fin === 'function') fin(); }
    }
    try {
      const u = new SpeechSynthesisUtterance(texto); u.lang = 'es-ES'; u.rate = .95; const v = (L => L.find(v => /^es[-_]ES/i.test(v.lang) && /natural|online|google|siri|premium|enhanced|mejorada|m[oó]nica|marisol/i.test(v.name)) || L.find(v => /^es[-_]ES/i.test(v.lang)) || L.find(v => /^es/i.test(v.lang)))(speechSynthesis.getVoices()); if (v) u.voice = v;
      u.onend = u.onerror = () => { if (mio === turno) habla(false); }; speechSynthesis.speak(u);
    } catch { habla(false); }
  }

  /* ---------- panel ---------- */
  const punto = c => `<i class="pto" style="background:${c}"></i>`;
  function donde(o, l, t) { const p = C.desde(o, l, t); return !p ? 'cada lugar lo ve en un punto distinto' : p.alt <= 0 ? '<b>bajo el horizonte</b>, no se ve desde allí ahora' : `hacia el <b>${C.rumbo(p.az)}</b>, ${C.punos(p.alt)}`; }
  function vista() {
    const e = C.estado(), mio = C.objeto(e.sel), otra = gente.find(p => p.o && C.id(p.o) !== e.sel), foco = junto ? C.objeto(junto) : otra ? otra.o : mio;
    let h = '';
    if (junto) h = `<p class="sub">Tú y ${esc(nombres(gente.filter(p => p.o && C.id(p.o) === junto)))} miráis a la vez</p><h2>${esc(C.nombre(foco))}</h2>`;
    else if (otra) h = `<p class="sub">${esc(otra.nom)} ha marcado</p><h2>${esc(C.nombre(foco))}</h2>`;
    else if (mio && gente.length) h = `<p class="sub">Has marcado</p><h2>${esc(C.nombre(foco))}</h2>`;
    else h = `<h2>${gente.length ? 'Marca una estrella' : 'Mirad el mismo cielo'}</h2>`;
    if (foco && gente.length) {
      h += `<div class="caja quien"><p>${punto('#ff8468')}<b>Tú</b>, desde ${esc(e.lugar[0])}: ${donde(foco, e.lugar, e.t).replace('desde allí', 'desde ahí')}.</p>${gente.map(p => p.lugar ? `<p>${punto(p.col)}<b>${esc(p.nom)}</b>, desde ${esc(p.lugar[0])}: ${donde(foco, p.lugar, e.t)}.</p>` : '').join('')}</div>`;
      if (junto) h += `<div class="fila">${botonVoz()}<button data-tab="ficha">Ver ficha</button></div>${hist(foco).texto.split('\n').map(p => `<p>${esc(p)}</p>`).join('')}`;
      else if (otra) h += `<button class="fuerte ancho" data-acompana="${esc(C.id(foco))}">Mirar juntos</button><p>Al coincidir, los dos oiréis su historia.</p>`;
      else h += `<p>Esperando a que ${esc(gente[0].nom)} vaya también. En su mapa ya aparece tu marca.</p>`;
    } else if (gente.length) h += `<p>Pulsa cualquier estrella del mapa. ${esc(gente[0].nom)} la verá marcada al instante.</p>`;
    if (gente.length) h += '<button data-propon>Proponer una que se vea desde los dos sitios</button>';
    h += '<h3>Quién está</h3>';
    const hh = l => new Intl.DateTimeFormat('es-ES', { timeZone: l[3], hour: '2-digit', minute: '2-digit' }).format(e.t);
    h += `<div class="quien"><p>${punto('#ff8468')}<b>${esc(nom || 'Tú')}</b> en ${esc(e.lugar[0])}, ${hh(e.lugar)} <button data-lugar-abrir>Cambiar</button></p>${gente.map(p => `<p>${punto(p.col)}<b>${esc(p.nom)}</b>${p.lugar ? ` en ${esc(p.lugar[0])}, ${hh(p.lugar)}` : ''}</p>`).join('')}</div>`;
    if (gente.length) h += '<p class="sub">Los dos veis el cielo de este mismo instante.</p>';
    else if (sala?.enlace) h += `<p class="caja">${estado === 'si' ? 'Estás conectado. En cuanto la otra persona abra la web, aparecerá aquí.' : estado === 'no' ? 'No hay conexión en directo. Se sigue intentando, pero algunas redes de hoteles o empresas la bloquean: prueba con los datos del móvil.' : 'Conectando…'}</p>`;
    else if (estado === 'no') h += `<p class="caja">Aquí no hay conexión en directo.${CLAUDE ? ' Dentro de Claude solo funciona entre personas invitadas por correo.' : ' Comprueba la conexión a internet y recarga la página.'}</p>`;
    else if (estado === 'conectando') h += '<p class="caja">Conectando…</p>';
    else h += '<p class="caja">Estás conectado. Invita a la otra persona por correo desde el menú <b>Share</b>. Aparecerá aquí cuando abra la página con su cuenta de Claude.</p>';
    if (sala?.enlace) h += `<h3>La dirección</h3><p>Todo el que la abre entra en esta misma sesión.</p><button data-invita>${navigator.share ? 'Enviar dirección' : 'Copiar dirección'}</button><input id="enlace" readonly aria-label="Dirección de la web" value="${esc(sala.enlace())}">`;
    return h + `<label class="op"><input type="checkbox" id="voz" ${voz ? 'checked' : ''}>Contar la historia en voz alta al coincidir</label>`;
  }

  /* ---------- ¿Dónde estás? ---------- */
  let GR = null, PU = null, op = []; const pais = new Intl.DisplayNames('es', { type: 'region' });
  const carga = async f => (await (await fetch('datos/' + f)).json()).map(c => { let q = c[1]; try { q = pais.of(c[1]) || q; } catch {} return { c, pa: q, s: llano(c[0] + (c[4] ? ' ' + c[4] : '') + ' ' + q) }; });
  async function bases() { try { GR ||= await carga('ciudades.json'); busca(); PU ||= await carga('pueblos.json'); busca(); } catch { $('dmsg').textContent = 'No se ha podido cargar la lista de ciudades. Puedes escribir unas coordenadas, como 68.42, 27.41.'; } }
  function lugarDe(x) { const [n, cc, la, lo] = x.c; let z; try { z = cc === 'FI' ? 'Europe/Helsinki' : tzlookup(la, lo); } catch { z = 'UTC'; } return [n, la, lo, z]; }
  function busca() {
    elegida = null;
    const v = $('dciudad').value.trim(), q = llano(v).replace(/,/g, ' ').split(/\s+/).filter(Boolean), m = v.match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/); op = [];
    if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) op = [{ c: [`${m[1]}, ${m[2]}`, '', +m[1], +m[2]], pa: 'Coordenadas' }];
    else if (q.length && q.join('').length > 1) { const A = [], B = []; for (const x of [...(GR || []), ...(PU || [])]) { if (!q.every(w => x.s.startsWith(w) || x.s.includes(' ' + w))) continue; (llano(x.c[0]) === q.join(' ') ? A : B).push(x); if (A.length + B.length > 400) break; } op = [...A, ...B.sort((a, b) => b.s.startsWith(q[0]) - a.s.startsWith(q[0]))].slice(0, 7); }
    $('dres').innerHTML = op.map((x, i) => `<button type="button" data-i="${i}"><b>${esc(x.c[0])}</b><small>${esc(x.pa)}</small></button>`).join('');
    $('dseguir').textContent = !q.length ? 'Entrar desde ' + C.estado().lugar[0] : op[0] ? 'Entrar desde ' + op[0].c[0] + (op[0].c[1] ? ', ' + op[0].pa : '') : 'Entrar';
    $('dmsg').textContent = q.join('').length > 1 && !op.length ? PU ? 'No la encuentro. Prueba con el pueblo más cercano o escribe sus coordenadas.' : 'Buscando…' : '';
  }
  // ubicación del dispositivo, redondeada a unos 10 km: basta para colocar las estrellas
  $('dgps').hidden = CLAUDE || !navigator.geolocation;
  $('dgps').addEventListener('click', () => {
    $('dmsg').textContent = 'Buscando tu ubicación…';
    navigator.geolocation.getCurrentPosition(async p => {
      const la = +p.coords.latitude.toFixed(1), lo = +p.coords.longitude.toFixed(1); await bases(); let m = null, d = 1e9;
      for (const x of [...(GR || []), ...(PU || [])]) { const q = Math.hypot(x.c[2] - p.coords.latitude, (((x.c[3] - p.coords.longitude + 540) % 360) - 180) * Math.cos(la * R)); if (q < d) { d = q; m = x; } }
      const n = m && d < 1 ? m.c[0] : la + ', ' + lo; escoge([n, la, lo, lugarDe({ c: ['', m && d < 1 ? m.c[1] : '', la, lo] })[3]], n); entra(elegida);
    }, () => { $('dmsg').textContent = 'No he podido leer tu ubicación. Escribe tu ciudad.'; }, { timeout: 12000, maximumAge: 6e5 });
  });
  let elegida = null; // lugar ya escogido en la pantalla de entrada
  function entra(l) {
    const n = $('dnombre').value.trim().slice(0, 30);
    if (!n) { $('dnom').textContent = 'Escribe tu nombre para entrar.'; $('dnombre').setAttribute('aria-invalid', 'true'); $('dnombre').focus(); return false; }
    try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch {} // desbloquea la voz en iPhone
    son.src = SILENCIO; son.play().catch(() => {});
    nom = n; graba('nombre', nom); $('dlugar').close(); if (l) C.mudar(l); const nueva = !entrado; entrado = true; publica(); if (sala) cambia(sala.peers()); C.panel(); if (nueva) C.tutorial(); return true;
  }
  function escoge(l, texto) { elegida = l; op = []; $('dres').innerHTML = ''; $('dmsg').textContent = ''; $('dciudad').value = texto; $('dseguir').textContent = 'Entrar desde ' + l[0]; }
  function pregunta() { $('dnombre').value = nom; $('dciudad').value = ''; $('dnom').textContent = ''; $('dnombre').removeAttribute('aria-invalid'); elegida = null; busca(); const a = C.estado().lugar; if (!$('dlugar').open) $('dlugar').showModal(); bases(); }
  $('dciudad').addEventListener('input', busca);
  const sigue = () => { if (elegida) entra(elegida); else if (!$('dciudad').value.trim()) entra(null); else if (op[0]) entra(lugarDe(op[0])); else { $('dmsg').textContent = 'Elige una ciudad de la lista.'; $('dciudad').focus(); } };
  $('dnombre').addEventListener('input', () => { $('dnom').textContent = ''; $('dnombre').removeAttribute('aria-invalid'); });
  $('dform').addEventListener('submit', e => e.preventDefault());
  $('dform').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); sigue(); } });
  $('dres').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { const x = op[b.dataset.i]; escoge(lugarDe(x), x.c[0] + (x.c[1] ? ', ' + x.pa : '')); if (!$('dnombre').value.trim()) $('dnombre').focus(); } });
  $('dseguir').addEventListener('click', sigue); $('dlugar').addEventListener('cancel', e => { if (!entrado) e.preventDefault(); });

  /* ---------- botones ---------- */
  function propon() {
    const e = C.estado(), L = [e.lugar, ...gente.map(p => p.lugar).filter(Boolean)], c = C.brillantes().filter(o => C.id(o) !== e.sel && L.every(l => { const p = C.desde(o, l, e.t); return p && p.alt > 10; }));
    if (c.length) C.elige(c[Math.floor(Math.random() * c.length)]); else C.avisa('Ahora mismo no hay ninguna luz brillante visible desde los dos sitios. Probad más tarde.');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('baja' in d) C.baja(); else if ('sube' in d) C.sube();
    else if (d.acompana) { const o = C.objeto(d.acompana); if (o) { C.elige(o); C.sube(); } }
    else if ('calla' in d) calla(); else if ('oye' in d) { const o = C.objeto(C.estado().sel); if (o) cuenta(o, true); }
    else if ('invita' in d) { const u = sala.enlace(), copia = () => navigator.clipboard.writeText(u).then(() => { b.textContent = 'Copiado'; }, () => { $('enlace')?.select(); }); if (navigator.share) navigator.share({ title: 'Cielo de noche', text: 'Mira las estrellas conmigo', url: u }).catch(x => { if (x.name !== 'AbortError') copia(); }); else copia(); }
    else if ('propon' in d) { propon(); C.sube(); } else if ('lugarAbrir' in d) pregunta();
  });
  document.addEventListener('change', e => { if (e.target.id === 'voz') { voz = e.target.checked; graba('voz', voz); if (!voz) calla(); } });

  /* ---------- conexión ---------- */
  (async () => {
    const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
    use('tts').then(x => tts = x);
    let s, corte = 0; const cae = () => { estado = 'no'; sala = null; gente = []; revisa(); C.panelJuntos(); };
    try { s = CLAUDE ? await use('room') : await abreSala(si => { const pon = x => { if (estado !== x) { estado = x; C.panelJuntos(); } }; if (si) { clearTimeout(corte); corte = 0; pon('si'); } else corte ||= setTimeout(() => pon('no'), 9000); }); } catch (e) { console.error(e); }
    if (!s) return cae();
    sala = s; if (CLAUDE) estado = 'si'; publica(); C.panelJuntos();
    s.onPeers(c => { cambia(c.peers); C.panelJuntos(); }, cae);
  })();
  try { speechSynthesis.getVoices(); } catch {}

  return { vista, pregunta, botonVoz, gente: () => gente, hay: () => gente.length > 0, junto: () => junto, empieza: () => { if (nom) { entrado = true; publica(); } else pregunta(); }, banda,
    marca: () => { publica(); revisa(); if (gente.length) calienta(C.objeto(C.estado().sel)); }, lugar: publica };
}
