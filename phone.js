// 휴대폰 지휘봉: 움직임을 읽어 "박을 찍은 순간"과 방향을 TV로 보낸다
const $ = i => document.getElementById(i), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* 휘두름 감지기: 회전 속도가 봉우리를 찍는 순간을 한 박으로 본다.
   한 번 찍은 뒤에는 속도가 골짜기를 지나 다시 올라와야 다음 박으로 인정한다. */
export class Swing {
  constructor(onHit, { thr = 105, gap = 170 } = {}) { this.on = onHit; this.thr = thr; this.base = thr; this.avg = 0; this.gap = gap; this.v = 0; this.peak = 0; this.peakT = 0; this.valley = 0; this.armed = true; this.last = -1e9 }
  feed(speed, t) {
    this.v += (speed - this.v) * .6; const v = this.v;
    if (!this.armed) {
      this.valley = Math.min(this.valley, v);
      if (v > this.valley * 1.25 + Math.max(11, this.thr * .25) && t - this.last > this.gap * .6) { this.armed = true; this.peak = 0 }
      return;
    }
    if (v > this.peak) { this.peak = v; this.peakT = t }
    else if (this.peak > this.thr && v < this.peak * .84 && this.peakT - this.last > this.gap) {
      this.last = this.peakT; this.armed = false; this.valley = v; this.avg += (this.peak - this.avg) * (this.avg ? .15 : 1); this.thr = clamp(this.avg * .2, this.base * .36, this.base * 1.3); /* 사람마다 다른 휘두르는 세기에 맞춘다 */ this.on(this.peakT, this.peak);
    } else if (v < this.thr * .6) this.peak = v;
  }
}

// 기기 방향(알파·베타·감마) → 휴대폰 위쪽 끝(지휘봉 끝)이 가리키는 방향
const D = Math.PI / 180;
export function axes(a, b, g) {
  a *= D; b *= D; g *= D; const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  return { y: [-sa * cb, ca * cb, sb], z: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg] };
}
export class Tip {
  constructor() { this.h = null; this.hist = [] }
  center() { this.h = null }
  feed(a, b, g, t) {
    const { y, z } = axes(a, b, g), fx = y[0] - z[0] * y[2], fy = y[1] - z[1] * y[2], n = Math.hypot(fx, fy);
    if (n > .25) { const u = [fx / n, fy / n]; if (!this.h) this.h = u; else { const k = .0035; let x = this.h[0] + (u[0] - this.h[0]) * k, w = this.h[1] + (u[1] - this.h[1]) * k, m = Math.hypot(x, w) || 1; this.h = [x / m, w / m] } }
    const h = this.h || [0, 1]; const p = { x: y[0] * h[1] - y[1] * h[0], y: y[2], t };
    this.hist.push(p); while (this.hist.length > 40) this.hist.shift(); this.p = p; return p;
  }
  dir(t) { // 봉우리 앞뒤의 움직임 방향
    const H = this.hist; if (H.length < 3) return [0, 0]; const at = q => H.reduce((m, p) => Math.abs(p.t - q) < Math.abs(m.t - q) ? p : m);
    const a = at(t - 55), b = at(t + 25), dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy); return n < 1e-4 ? [0, 0] : [dx / n, dy / n];
  }
}

const COL = ['#d8452f', '#187c82'];
let conn, peer, slot = -1, st = { s: 'lobby' }, tip = new Tip(), lastO = 0, wake, sensor = 0, tries = 0, code = '';
const ss = k => { try { return sessionStorage.getItem(k) } catch { return null } }, sv = (k, v) => { try { sessionStorage.setItem(k, v) } catch { } };
const id = ss('mid') || [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join(''); sv('mid', id);
const send = o => { if (conn && conn.open) conn.send(o) };
const swing = new Swing((t, pw) => { const [dx, dy] = tip.dir(t); hit(t, dx, dy, pw) });
function hit(t, dx, dy, pw) { send({ t: 'h', at: t, dx: +dx.toFixed(2), dy: +dy.toFixed(2), pw: Math.round(pw) }); const d = $('tipdot'); d.setAttribute('r', 13); setTimeout(() => d.setAttribute('r', 6), 110) }

function evT(e) { const n = performance.now(); return Math.abs(e.timeStamp - n) < 400 ? e.timeStamp : n }
function listen() {
  let hasGyro = false, lp = 0;
  addEventListener('devicemotion', e => {
    const r = e.rotationRate, t = evT(e); let w = r && r.alpha != null ? Math.hypot(r.alpha, r.beta, r.gamma) : null;
    if (w > 0) hasGyro = true;
    if (w == null || !hasGyro) { const a = e.acceleration; if (!a || a.x == null) return; w = Math.hypot(a.x, a.y, a.z) * 22 } // 자이로가 없는 기기
    sensor = performance.now(); swing.feed(w, t);
  });
  addEventListener('deviceorientation', e => {
    if (e.beta == null) return; const t = evT(e), p = tip.feed(e.alpha || 0, e.beta, e.gamma || 0, t); sensor = performance.now();
    $('baton').style.transform = `rotate(${clamp(p.x * 50, -60, 60)}deg) scale(${1 + clamp(p.y, -1, 1) * .12})`;
    if (t - lastO > 30) { lastO = t; send({ t: 'o', x: +p.x.toFixed(3), y: +p.y.toFixed(3) }) }
  });
  // 센서가 없을 때를 위한 손가락 지휘
  const pad = $('pad'); let q = null; const tw = new Swing((t, pw) => { const H = tip.hist, a = H[Math.max(0, H.length - 5)], b = H.at(-1), n = Math.hypot(b.x - a.x, b.y - a.y) || 1; hit(t, (b.x - a.x) / n, (b.y - a.y) / n, pw) }, { thr: 90 });
  pad.onpointerdown = e => { q = { x: e.clientX, y: e.clientY, t: e.timeStamp }; pad.setPointerCapture(e.pointerId) };
  pad.onpointermove = e => { if (!q || performance.now() - sensor < 1500) return; const dt = Math.max(4, e.timeStamp - q.t), dx = e.clientX - q.x, dy = e.clientY - q.y; const p = { x: (e.clientX / innerWidth - .5) * 1.6, y: (.5 - e.clientY / innerHeight) * 1.6, t: e.timeStamp }; tip.hist.push(p); if (tip.hist.length > 40) tip.hist.shift(); tw.feed(Math.hypot(dx, dy) / dt * 260, e.timeStamp); q = { x: e.clientX, y: e.clientY, t: e.timeStamp }; send({ t: 'o', x: +p.x.toFixed(3), y: +p.y.toFixed(3) }) };
  pad.onpointerup = pad.onpointercancel = () => q = null;
}
async function lockScreen() { try { wake = await navigator.wakeLock.request('screen') } catch { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && slot >= 0) { lockScreen(); if (!conn || !conn.open) connect() } });

function connect() {
  const msg = $('jmsg'); msg.textContent = '공연장을 찾는 중이에요…'; if (peer) { try { peer.destroy() } catch { } }
  const P = window.MAESTRO.peer; peer = P ? new Peer(P) : new Peer();
  const my = peer; let ok = false; const fail = m => { if (my !== peer || ok) return; retry(m) };
  peer.on('open', () => {
    conn = peer.connect('sup-maestro-' + code, { serialization: 'json', reliable: true });
    conn.on('open', () => { ok = true; tries = 0; send({ t: 'hi', id, name: myName.slice(0, 8), ch: ch }) });
    conn.on('data', recv); conn.on('close', () => { if (my === peer) { ok = false; fail('연결이 끊겼어요. 다시 잇는 중이에요.') } });
  });
  peer.on('error', e => fail(e.type === 'peer-unavailable' ? '그 방 번호를 찾지 못했어요. TV의 번호를 다시 확인해 주세요.' : '연결이 잘 안 돼요. TV와 같은 와이파이인지 확인해 주세요.'));
  setTimeout(() => fail('연결이 오래 걸려요. TV와 같은 와이파이인지 확인해 주세요.'), 12000);
}
function retry(m) { $('jmsg').textContent = m; if (slot >= 0) { $('pS').textContent = m; if (tries++ < 8) setTimeout(() => { if (!conn || !conn.open) connect() }, 1200 + tries * 400); else back(m) } else $('jgo').disabled = false }
function back(m) { slot = -1; tries = 0; $('p-main').hidden = true; $('p-join').hidden = false; $('jgo').disabled = false; $('jmsg').textContent = m }

function recv(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping') return send({ t: 'pong', a: m.a, b: performance.now() });
  if (m.t === 'full') { const q = peer; peer = null; setTimeout(() => q.destroy(), 50); return back('이미 두 명이 들어와 있어요.') }
  if (m.t === 'ok') { slot = m.slot; $('p-join').hidden = true; $('p-main').hidden = false; $('p-main').style.setProperty('--c', COL[slot]); document.activeElement?.blur(); tip.center() }
  if (m.t === 'st') { st = m; draw() }
  if (m.t === 'cue') { $('pT').textContent = m.x || st.song; $('pT').style.fontSize = m.x ? '44px' : ''; if (m.x && navigator.vibrate) navigator.vibrate(40) }
  if (m.t === 'fx') { const c = { p: '#f2b93b', g: '#5aa469', x: '#3a2a2a' }[m.k]; const e = $('p-main'); e.style.setProperty('--c', c); clearTimeout(e.q); e.q = setTimeout(() => e.style.setProperty('--c', COL[slot]), 130); if (navigator.vibrate) navigator.vibrate(m.k === 'p' ? 28 : m.k === 'x' ? [25, 40, 25] : 14) }
}
const btn = (label, act, cls) => { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.onclick = () => { if (act === 'center') { tip.center(); b.textContent = '정면을 맞췄어요'; setTimeout(() => draw(), 900) } else send({ t: 'do', a: act }) }; return b };
function two(...b) { const d = document.createElement('div'); d.className = 'two'; d.append(...b); return d }
function draw() {
  $('p-main').dataset.s = st.s;
  const B = $('pB'); B.replaceChildren(); $('pT').style.fontSize = ''; const T = (a, b) => { $('pT').textContent = a; $('pS').textContent = b };
  if (st.s === 'title') { T(slot ? '오른쪽 지휘자' : '왼쪽 지휘자', '휴대폰을 꼭 쥐고 위쪽 끝을 TV로 향하세요. 옆 사람, 가구와 팔 하나만큼 떨어져 주세요.'); B.append(btn('정면 맞추기', 'center'), btn(st.n > 1 ? '대결 시작' : '혼자 연습하기', 'next', 'main')) }
  else if (st.s === 'select') { T(st.song, `${st.m}${/\d$/.test(st.m) ? '박' : ''}, ${st.lv}`); B.append(btn('연주 시작', 'play', 'main'), two(btn('이전 곡', 'prev'), btn('다음 곡', 'nextsong')), two(btn('난이도', 'lvl'), btn('박자 맞추기', 'calib')), two(btn(st.atk ? '방해 끄기' : '방해 켜기', 'atk'), btn('처음으로', 'home'))) }
  else if (st.s === 'calib') T('딱, 딱, 소리에 맞춰', '아래, 왼쪽, 오른쪽, 위로 휘둘러 주세요.');
  else if (st.s === 'play') { T(st.song, '한 박에 한 번, 손목으로 부드럽게 휘둘러요.'); const b = document.createElement('button'); b.textContent = '길게 눌러 멈춤'; let h; b.onpointerdown = () => { b.textContent = '계속 누르세요'; h = setTimeout(() => send({ t: 'do', a: 'pause' }), 900) }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => { clearTimeout(h); b.textContent = '길게 눌러 멈춤' }; b.oncontextmenu = e => e.preventDefault(); b.style.opacity = .6; B.append(b) }
  else if (st.s === 'pause') { T('잠깐 쉬는 중', ''); B.append(btn('이어서 하기', 'resume', 'main'), two(btn('곡 고르기', 'quit'), btn('처음으로', 'home'))) }
  else if (st.s === 'result') { T(st.win === slot ? '이겼어요!' : st.win < 0 ? '비겼어요!' : '멋진 연주였어요!', st.msg || ''); B.append(btn('한 번 더', 'again', 'main'), two(btn('다른 곡', 'quit'), btn('처음으로', 'home'))) }
  if (performance.now() - sensor > 2500 && ['calib', 'play'].includes(st.s)) $('pS').textContent = '움직임 센서가 없어요. 화면을 손가락으로 휙휙 그어 지휘하세요.';
}
let ch = 'black', myName = '';
export function start(c) {
  $('boot').hidden = true; $('ph').hidden = false; code = c; myName = ss('mname') || '';
  const show = () => { $('jcode').textContent = code ? '방 번호  ' + code : '방 번호 넣기'; $('jname').textContent = myName ? '이름  ' + myName : '이름 정하기' }; show();
  $('jcode').onclick = () => { const v = prompt('TV에 보이는 방 번호 다섯 글자', code); if (v != null) code = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); show() };
  $('jname').onclick = () => { const v = prompt('지휘자 이름 (여덟 글자까지)', myName); if (v != null) myName = v.trim().slice(0, 8); show() };
  const C = [...$('jch').children]; const pick = k => { ch = k; C.forEach(b => b.classList.toggle('on', b.dataset.c === k)) }; C.forEach(b => b.onclick = () => pick(b.dataset.c)); pick(ss('mch') || C[Math.random() * 4 | 0].dataset.c);
  let on = false;
  $('jgo').onclick = async () => {
    if (code.length !== 5) { $('jmsg').textContent = '방 번호 다섯 글자를 넣어 주세요.'; return }
    sv('mname', myName); sv('mch', ch); $('jgo').disabled = true;
    try { // 아이폰은 버튼을 누른 순간에만 센서 허락을 물을 수 있다
      const rq = []; if (window.DeviceMotionEvent?.requestPermission) rq.push(DeviceMotionEvent.requestPermission()); if (window.DeviceOrientationEvent?.requestPermission) rq.push(DeviceOrientationEvent.requestPermission());
      const r = await Promise.all(rq); if (r.some(x => x !== 'granted')) { $('jmsg').textContent = '움직임 접근을 허용해야 지휘봉이 돼요. 사파리 탭을 닫고 QR을 다시 찍어 허용을 눌러 주세요.'; $('jgo').disabled = false; return }
    } catch { }
    if (!on) { on = true; listen() } lockScreen(); connect();
  };
}
