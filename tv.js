// TV 화면: 연결, 소리, 판정, 점수, 화면 전환
import { createStage } from './stage.js';
import { Swing } from './phone.js';
const $ = i => document.getElementById(i), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), now = () => performance.now();
const CFG = window.MAESTRO || {}, SONGS = window.SONGS, COL = ['#ff7a5c', '#4fd0cf'], LV = ['쉬움', '보통', '마에스트로'];
const LVD = ['큰 박에서만 휘두르면 돼요. 처음이라면 여기서 시작하세요.', '모든 박을 지휘해요. 방향까지 맞으면 점수를 더 받아요.', '방향이 틀리면 점수가 깎이고, 박자도 더 정확해야 해요.'];
const ls = k => { try { return localStorage.getItem(k) } catch { return null } }, sl = (k, v) => { try { localStorage.setItem(k, v) } catch { } };
const ANI = { silver: '은발 거장', black: '젊은 지휘자', bun: '올림머리 지휘자', bob: '단발 지휘자' };
// 지휘 도형: 박마다 점의 위치와 그 박으로 들어가는 방향
const PAT = {
  4: [[0, 0, 0, -1], [-.78, .2, -1, 0], [.82, .24, 1, 0], [.06, .95, 0, 1]],
  3: [[0, 0, 0, -1], [.8, .22, 1, 0], [.06, .95, 0, 1]],
  2: [[0, 0, 0, -1], [.16, .95, 0, 1]],
  1: [[0, 0, 0, -1]],
  5: [[0, 0, 0, -1], [-.5, .14, -1, 0], [-.98, .36, -1, 0], [.84, .26, 1, 0], [.06, .98, 0, 1]],
  6: [[0, 0, 0, -1], [-.5, .14, -1, 0], [-.98, .36, -1, 0], [.5, .14, 1, 0], [.98, .36, 1, 0], [.06, .98, 0, 1]]
};
const ARROW = { '0,-1': 0, '-1,0': 90, '0,1': 180, '1,0': 270 };

const P = [0, 1].map(i => ({ i, kind: 'none', name: '', ch: i ? 'bun' : 'black', conn: null, id: '', off: 0, rtt: 1e9, pings: [], calib: +(ls('calib' + i) ?? .11), tip: { x: 0, y: 0 }, trail: [], wins: 0 }));
let stage, mode = 'title', songI = +(ls('song') || 0) % SONGS.length, lvl = +(ls('lvl') || 1), atkOn = ls('atk') !== '0', G = null, C = null, code = '', calibrated = false;

/* ───────── 소리 ───────── */
let ac, master, buf = {}, off = null;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || webkitAudioContext)({ latencyHint: 'interactive' }); master = ac.createDynamicsCompressor(); master.threshold.value = -9; master.ratio.value = 5; master.attack.value = .004; master.release.value = .18;
    const g = ac.createGain(); g.gain.value = 1.15; master.connect(g); g.connect(ac.destination);
  } if (ac.state !== 'running' && mode !== 'pause') ac.resume(); return ac;
}
function load(i) { // mp3 한 개에 [기본 편성][금관·타악기]가 이어 붙어 있다
  const s = SONGS[i]; if (!buf[s.id]) { for (const k in buf) if (Object.keys(buf).length > 2) delete buf[k]; buf[s.id] = fetch(`music-${s.id}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(b => audio().decodeAudioData(b)).catch(e => { delete buf[s.id]; throw e }) }
  return buf[s.id];
}
function songNow() { // 지금 들리는 음악 위치(초). 오디오 시계를 부드럽게 따라간다
  const r = ac.currentTime - (ac.outputLatency || ac.baseLatency || 0) - now() / 1000; if (off == null || Math.abs(r - off) > .06) off = r; else off += (r - off) * .04; return now() / 1000 + off;
}
const at = perf => songNow() - (now() - perf) / 1000;
function tone(f, t, d, v, type = 'sine', dest = master, slide) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0006, t + d); o.connect(g).connect(dest); o.start(t); o.stop(t + d + .02) }
function tick(t, hi) { tone(hi ? 1760 : 1180, t, .07, .5, 'triangle'); tone(hi ? 3520 : 2360, t, .03, .22, 'square') }
function squeak(i) { if (!ac) return; const p = ac.createStereoPanner(); p.pan.value = i ? .8 : -.8; p.connect(master); const f = 500 + Math.random() * 260; tone(f, ac.currentTime, .22, .075, 'sawtooth', p, f * (Math.random() < .5 ? .72 : 1.4)) }
function sparkle(i) { const p = ac.createStereoPanner(); p.pan.value = i ? .7 : -.7; p.connect(master); [2093, 2637, 3136].forEach((f, k) => tone(f, ac.currentTime + k * .05, .3, .05, 'sine', p)) }
function applause(d = 5, v = .32) {
  const n = ac.sampleRate * d, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); for (let k = 0; k < d * 420; k++) { const s = Math.random() ** 1.3 * (n - 900) | 0, g = Math.random() * .5 * (1 - s / n) ** .7, L = 260 + Math.random() * 400; for (let j = 0; j < L; j++) a[s + j] += (Math.random() * 2 - 1) * g * Math.exp(-j / 75) } }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .5; g.gain.value = v; s.connect(f).connect(g).connect(master); s.start();
}
let pv; function preview() {
  stopPreview(); const i = songI, tk = pv = { t: setTimeout(async () => {
    try { const b = await load(i); if (pv !== tk || mode !== 'select') return; const S = SONGS[i], st = S.len * .42, g = ac.createGain(); g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(.55, ac.currentTime + .8); g.connect(master); tk.g = g; tk.s = [0, S.len].map(o => { const s = ac.createBufferSource(); s.buffer = b; s.connect(g); s.start(0, o + st, S.len * .55); return s }) } catch { } }, 500) };
}
function stopPreview() { if (!pv) return; clearTimeout(pv.t); if (pv.g) { pv.g.gain.cancelScheduledValues(0); pv.g.gain.setTargetAtTime(0, ac.currentTime, .12); pv.s.forEach(s => s.stop(ac.currentTime + .6)) } pv = null }

/* ───────── 휴대폰 연결 ───────── */
let peer;
function network() {
  if (CFG.trial || !window.Peer) return trial();
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; if (!code) code = [...crypto.getRandomValues(new Uint8Array(5))].map(x => A[x % A.length]).join('');
  const url = location.href.split('#')[0] + '#' + code, q = qrcode(0, 'M'); q.addData(url); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); $('code').textContent = code;
  if (location.protocol !== 'https:') $('netmsg').textContent = '휴대폰의 움직임 센서는 https 주소에서만 켜져요. 인터넷에 올린 주소로 열어 주세요.';
  const opt = CFG.peer; peer = opt ? new Peer('sup-maestro-' + code, opt) : new Peer('sup-maestro-' + code);
  peer.on('open', () => { if (location.protocol === 'https:') $('netmsg').textContent = 'TV에 연결한 노트북과 휴대폰을 같은 와이파이에 두세요.' });
  peer.on('connection', c => {
    let p = null, n = 0, w = now();
    c.on('data', m => {
      if (!m || typeof m !== 'object') return; if (now() - w > 1000) { w = now(); n = 0 } if (++n > 160) return; // 이상하게 많은 신호는 무시
      if (m.t === 'hi') {
        const id = String(m.id || '').slice(0, 40); p = P.find(q => q.kind === 'phone' && q.id === id) || P.find(q => q.kind !== 'phone'); if (!p || !id) { p = null; c.send({ t: 'full' }); return setTimeout(() => c.close(), 500) }
        if (p.conn && p.conn !== c) { const o = p.conn; p.conn = null; o.close() }
        Object.assign(p, { kind: 'phone', conn: c, id, ch: ANI[m.ch] ? m.ch : 'black', pings: [], ready: false }); p.name = String(m.name || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 8) || ANI[p.ch];
        p.pn = p.name;
        if (P[0].kind === 'phone' && P[1].kind === 'phone' && P[0].ch === P[1].ch) { const o = Object.keys(ANI).find(k => k !== p.ch); p.ch = o }
        c.send({ t: 'ok', slot: p.i }); for (let k = 0; k < 8; k++) setTimeout(() => ping(p), k * 120); stage.cast(p.i, p.ch); lobby(); tellAll(); if (G) hudNames(); return;
      }
      if (!p || p.conn !== c) return;
      if (m.t === 'pong') { const t = now(), rtt = t - m.a; if (!(rtt >= 0 && rtt < 3000) || !Number.isFinite(m.b)) return; p.pings.push([rtt, m.b - (m.a + t) / 2]); if (p.pings.length > 24) p.pings.shift(); p.off = p.pings.reduce((a, b) => b[0] < a[0] ? b : a)[1] }
      else if (m.t === 'o') { if (Number.isFinite(m.x) && Number.isFinite(m.y)) tip(p, clamp(m.x, -1, 1), clamp(m.y, -1, 1)) }
      else if (m.t === 'h') { let t = m.at - p.off; const n0 = now(); if (!Number.isFinite(t) || t > n0 || t < n0 - 700) t = n0 - 40; hit(p, t, clamp(+m.dx || 0, -1, 1), clamp(+m.dy || 0, -1, 1), clamp(+m.pw || 0, 0, 3000)) }
      else if (m.t === 'do') act(String(m.a));
    });
    c.on('close', () => { if (p && p.conn === c) { p.conn = null; lobby(); if (mode === 'play') { pause(true); flash(`${p.name} 휴대폰을 기다려요`) } setTimeout(() => { if (!p.conn && mode === 'title' && p.kind === 'phone') { p.kind = 'none'; lobby() } }, 15000) } });
  });
  peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect() }, 1500));
  peer.on('error', e => { if (e.type === 'unavailable-id') { code = ''; peer.destroy(); network() } else if (e.type !== 'peer-unavailable') $('netmsg').textContent = '휴대폰 연결 준비가 안 됐어요. 인터넷을 확인하고 새로고침해 주세요. 키보드로는 지금도 할 수 있어요.' });
}
const ping = p => p.conn?.open && p.conn.send({ t: 'ping', a: now() });
setInterval(() => P.forEach(ping), 2000);
const tell = (p, m) => { if (p.conn?.open) p.conn.send(m) };
function tellAll() { const s = SONGS[songI], n = P.filter(p => p.conn).length; P.forEach(p => tell(p, { t: 'st', s: mode, n, song: s.t, m: s.m, lv: LV[lvl], atk: atkOn, win: G?.win ?? -1, msg: G?.msg?.[p.i] || '' })) }
function trial() { $('qrbox').hidden = true; $('lead').textContent = '연습 공연장이에요. 휴대폰 지휘봉은 내 주소에 올린 뒤에 쓸 수 있어요'; $('lead').parentNode.style.gridColumn = '1/-1'; $('goduel').hidden = true; $('gosolo').classList.add('main'); $('netmsg').textContent = '혼자 연습: 화면을 박자에 맞춰 휙휙 긋거나 방향키를 눌러요. 둘이: 왼쪽은 W A S D, 오른쪽은 방향키예요.'; if (matchMedia('(pointer:coarse)').matches) $('gokey').hidden = true }

/* ───────── 화면 전환 ───────── */
function show(m) {
  mode = m; for (const k of ['title', 'select', 'pause', 'result']) $(k).hidden = k !== m; $('hud').hidden = !['play', 'pause', 'calib'].includes(m); $('pausebtn').hidden = m !== 'play'; $('big').textContent = ''; if (m !== 'select') stopPreview(); tellAll();
}
function lobby() {
  P.forEach((p, i) => { const e = $('s' + i); e.classList.toggle('empty', !(p.kind === 'phone' && p.conn)); e.querySelector('b').textContent = p.kind === 'phone' ? (p.conn ? p.name : '다시 잇는 중') : '기다리는 중' });
  const n = P.filter(p => p.conn).length; $('goduel').disabled = n < 2; $('gosolo').textContent = n === 1 ? '컴퓨터와 겨루기' : '혼자 연습하기'; if (!CFG.trial) $('lead').textContent = n === 2 ? '두 지휘자가 모두 모였어요!' : n ? '한 분 더! 다른 휴대폰으로 QR을 찍어 주세요' : '휴대폰 두 대로 QR을 찍으면 지휘봉이 돼요'; if (mode === 'title') tellAll();
}
const other = c => c === 'silver' ? 'black' : 'silver';
function begin(kind) { // duel | solo | key
  audio(); if (kind === 'solo') { const h = P.find(p => p.conn) || P[0], o = P[1 - h.i]; if (!h.conn) Object.assign(h, { kind: 'key', name: '나' }); Object.assign(o, { kind: 'ai', name: '라이벌', ch: other(h.ch) }) }
  if (kind === 'key') P.forEach((p, i) => Object.assign(p, { kind: 'key', name: i ? '오른쪽 지휘자' : '왼쪽 지휘자', ch: i ? 'bun' : 'black' }));
  P.forEach(p => { p.wins = 0; stage.cast(p.i, p.ch) }); show('select'); songs(); preview();
}
function songs() {
  const B = $('songs'); if (!B.children.length) SONGS.forEach((s, i) => { const b = document.createElement('button'); b.append(s.t); const m = document.createElement('small'); m.textContent = s.c.split(' · ')[0] + '  ' + s.m.split(/[ ,에와]/)[0] + '박  ' + '★'.repeat(s.lv); b.append(m); b.onclick = () => { songI = i; sl('song', i); songs(); preview(); tellAll() }; B.append(b) });
  [...B.children].forEach((b, i) => b.classList.toggle('on', i === songI)); const s = SONGS[songI]; $('songT').textContent = s.t; $('songC').textContent = s.c + ' · ' + s.m + '박'.repeat(/\d$/.test(s.m)); $('songD').textContent = `${s.d}. ${Math.round(s.end / 5) * 5}초, 난이도 ${'★'.repeat(s.lv)}${'☆'.repeat(5 - s.lv)}`;
  [...$('lvl').children].forEach((b, i) => b.classList.toggle('on', i === lvl)); $('lvlD').textContent = LVD[lvl];[...$('atk').children].forEach(b => b.classList.toggle('on', (b.dataset.a === '1') === atkOn)); $('calib').hidden = !P.some(p => p.kind === 'phone');
}
function home() { stopSong(); G = null; C = null; if (ac) ac.resume(); P.forEach(p => { p.kind = p.conn ? 'phone' : 'none'; if (p.conn) p.name = p.pn; }); stage.calm(); show('title'); lobby() }
function act(a) {
  if (a === 'home' && ['select', 'pause', 'result'].includes(mode)) return home(); if (a === 'pause' && mode === 'play') return pause();
  if (mode === 'title' && a === 'next') { P.filter(p => p.conn).length > 1 ? begin('duel') : begin('solo') }
  else if (mode === 'select') { if (a === 'prev' || a === 'nextsong') { songI = (songI + (a === 'prev' ? -1 : 1) + SONGS.length) % SONGS.length; sl('song', songI); songs(); preview(); tellAll() } if (a === 'lvl') { lvl = (lvl + 1) % 3; sl('lvl', lvl); songs(); tellAll() } if (a === 'atk') { atkOn = !atkOn; sl('atk', atkOn ? '1' : '0'); songs(); tellAll() } if (a === 'calib') calib(); if (a === 'play') play() }
  else if (mode === 'pause') { if (a === 'resume') resume(); if (a === 'quit') quit() }
  else if (mode === 'result') { if (a === 'again') play(); if (a === 'quit') quit() }
}
function quit() { stopSong(); G = null; C = null; ac.resume(); stage.calm(); show('select'); songs(); preview() }
let fl; function flash(t, ms = 1200) { $('big').textContent = t; $('big').style.fontSize = t.length > 4 ? 'clamp(34px,6vw,130px)' : ''; clearTimeout(fl); if (ms) fl = setTimeout(() => $('big').textContent = '', ms) }

/* ───────── 박자 맞추기: TV 소리 지연과 사람마다의 버릇을 재서 뺀다 ───────── */
function calib(then) {
  audio(); show('calib'); hudNames(); off = null; const t0 = ac.currentTime + 1.2, gap = .6, N = 16; for (let k = 0; k < N; k++) tick(t0 + k * gap, k % 4 === 0);
  C = { t0, gap, N, errs: [[], []], then, beats: Array.from({ length: N }, (_, k) => ({ t: t0 + k * gap, i: k % 4 + 1, n: 4, on: true })) }; flash('소리에 맞춰 휘둘러요', 1600);
}
function calibEnd() {
  const c = C; C = null; let bad = []; P.forEach(p => { if (p.kind !== 'phone') return; const e = c.errs[p.i].sort((a, b) => a - b); if (e.length >= 6) { p.calib = clamp(e[e.length >> 1], -.1, .42); sl('calib' + p.i, p.calib) } else bad.push(p.name) }); calibrated = !bad.length;
  flash(bad.length ? '다시 해 볼까요?' : '딱 맞췄어요!', 1400); setTimeout(() => { if (mode !== 'calib') return; if (c.then && !bad.length) c.then(); else { show('select'); songs(); if (bad.length) { $('songD').textContent = `${bad.join(', ')}의 움직임이 잘 안 잡혔어요. 휴대폰을 세게 쥐고 손목으로 휘둘러 주세요.`; calibrated = true } } }, 1500);
}

/* ───────── 특별 동작: 가리키기, 들어 올리기, 흔들기, 여리게 ───────── */
const SEC = { L: { n: '바이올린', d: [-1, 0], a: '왼쪽' }, R: { n: '첼로와 베이스', d: [1, 0], a: '오른쪽' }, B: { n: '금관과 타악기', d: [0, 1], a: '가운데 위' } };
const SPK = ['swell', 'fall', 'circle', 'sweep', 'shake', 'cut'], CALM = ['canon', 'clair', 'jupiter', 'sicil', 'ode'];
const SAY = { swell: '천천히 들어 올려요', fall: '천천히 내려요', circle: '크게 원을 그려요', sweep: '왼쪽에서 오른쪽으로 쓸어요', shake: '마구 흔들어요!', cut: '뚝! 끊고 멈춰요', soft: '작게, 여리게' };
function plan(B, lvl, seed, calm) { // 음악의 세기를 보고 네댓 마디마다 동작을 하나씩 넣는다
  const M = []; B.forEach((b, k) => { if (b.i === 1) M.push(k) }); const out = [], per = B[1].t - B[0].t, need = 1.9, avg = (a, b) => { let s = 0, n = 0; for (let k = a; k < b && k < B.length; k++) { s += B[k].st; n++ } return n ? s / n : 0 };
  let m = Math.max(2, Math.ceil(4 / (per * B[0].n))), turn = seed * 5, lru = ['L', 'B', 'R']; const gapBars = () => Math.max(1, Math.round([5, 3, 2.2][lvl] / ((B[M[m]].t - B[M[m] - 1].t) * B[M[m]].n)));
  while (m < M.length - 3) {
    const a = M[m]; let w = 1; while (m + w < M.length - 2 && B[M[m + w]].t - B[a].t < need) w++; const z = M[m + w]; if (!B[z]) break; const now_ = avg(a, z), next = avg(z, z + 4), prev = avg(Math.max(0, a - 4), a);
    let k = ['point', 'swell', 'circle', 'point', 'shake', 'sweep', 'soft', 'point', 'fall', 'cut', 'point', 'swell', 'sweep', 'shake', 'circle'][turn++ % 15]; const lk = out.at(-1)?.k; const sw = out.slice(-3).some(o => o.k === 'swell'); if (next > now_ + .13 && !sw) k = 'swell'; else if (k === 'swell' && sw) k = 'sweep'; else if (next < now_ - .15 && lk !== 'fall' && lk !== 'cut') k = calm || now_ < .7 ? 'fall' : 'cut'; if (calm) k = { shake: 'circle', cut: 'sweep' }[k] || k; if (k === 'shake' && now_ < .5) k = 'sweep'; if (k === 'soft' && now_ > .78) k = 'circle'; if (k === lk) k = k === 'point' ? 'circle' : 'point'; 
    const q = { k, a, z, t0: B[a].t, t1: B[z].t, res: [null, null] };
    if (k === 'point') { let n = 0; const g = Math.max(1, Math.ceil(.62 / (B[a + 1].t - B[a].t))); for (let j = a; j < z; j++) { const on = (j - a) % g === 0 && n < 4; B[j].on = on; B[j].acc = false; if (on) { const q = lru.find(s => (n || s !== 'B') && s !== lru[2]); lru = [...lru.filter(s => s !== q), q]; B[j].pt = q; n++ } /* 손이 올라가 있는 직후에는 위를 시키지 않는다 */ } if (B[z]) B[z].on = true }
    else if (k === 'soft') for (let j = a; j < z; j++) { B[j].soft = true; B[j].acc = false }
    else { for (let j = a; j < z; j++) { B[j].on = false; B[j].acc = false } B[z].on = B[z].acc = true }
    out.push(q); m += w + gapBars();
  }
  const L = B.findLast(b => b.on); if (L) L.acc = L.last = true; return out;
}
/* ───────── 연주 ───────── */
const WIN = [[.085, .14, .215], [.07, .12, .175], [.055, .095, .145]];
async function play() {
  audio(); stopSong(); const S = SONGS[songI]; if (P.some(p => p.kind === 'phone') && !calibrated) return calib(play);
  show('play'); hudNames(); flash('준비', 0); let b; const tk = play.tk = {}; try { b = await load(songI) } catch { flash('음악을 불러오지 못했어요', 2500); return setTimeout(quit, 2500) } if (play.tk !== tk || mode !== 'play') return;
  const ivs = S.beats.slice(1).map((x, k) => x[0] - S.beats[k][0]).sort((a, b) => a - b), med_ = ivs[ivs.length >> 1], slow = med_ > .8, fast3 = ivs[ivs.length >> 2] < .385; let last = -99, lastAcc = -99; const beats = S.beats.map(([t, i, n, st]) => ({ t, i, n, st, on: lvl === 2 || (lvl === 1 ? !(n === 3 && i === 2 && fast3) : i === 1 || (n >= 4 && i === (n === 4 ? 3 : 4)) || slow) })).filter((x, k, A) => { if (x.on && x.t - last < .36) x.on = false; if (x.on) last = x.t; return true });
  for (const x of beats) if (x.on && x.i === 1 && x.st >= .9 && x.t - lastAcc > 3.2) { x.acc = true; lastAcc = x.t }
  const sp = plan(beats, lvl, songI, CALM.includes(S.id)).filter(q => !S.holds.some(h => q.t0 < h[1] + .6 && q.t1 > h[0] - 1.5) || (beats.slice(q.a, q.z).forEach(b => { b.on = true; b.pt = b.soft = 0 }), false));
  const gap = beats[1].t - beats[0].t > 1.3 ? .6 : beats[1].t - beats[0].t, n0 = beats[0].n === 2 ? (gap > .75 ? 2 : 4) : beats[0].n === 1 ? 2 : beats[0].n, t0 = ac.currentTime + .5 + n0 * gap;
  for (let k = 0; k < n0; k++) tick(t0 + beats[0].t - (n0 - k) * gap, k === 0);
  off = null; G = { S, sp, beats, t0, gap, n0, win: -1, W: WIN[lvl], src: [], count: n0, end: false, max: beats.filter(x => x.on).length };
  P.forEach(p => {
    Object.assign(p, { cur: 0, aik: 0, score: 0, combo: 0, maxc: 0, h: .62, atk: 0, fog: 0, res: beats.map(() => 0), err: [], cnt: [0, 0, 0, 0], extra: 0, adj: 0, fx: [], words: [], pws: [], hold: S.holds.map(() => null), dirok: 0, lo: 9, hi: -9, cnt2: 0, react: {}, spn: 0 });
    const pan = ac.createStereoPanner(); pan.pan.value = p.i ? .62 : -.62; pan.connect(master); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 14000; lp.connect(pan); p.lp = lp; p.g = [ac.createGain(), ac.createGain()];
    p.g.forEach((g, k) => { const s = ac.createBufferSource(); s.buffer = b; s.connect(g).connect(lp); g.gain.value = .7; s.start(t0, k * S.len, S.len - .02); G.src.push(s) });
    if (p.kind === 'ai') p.plan = beats.map(x => ({ e: (Math.random() + Math.random() + Math.random() - 1.5) * [.13, .11, .085][lvl], m: Math.random() < [.1, .07, .05][lvl] }));
  }); stage.calm(); lastN = -9;
}
let lastN;
function stopSong() { if (G) G.src.forEach(s => { try { s.stop() } catch { } }) }
function pause(f) { if (mode !== 'play' || !G) return; ac.suspend(); show('pause'); G.pausedOff = off }
function resume() { if (mode !== 'pause') return; if (P.some(p => p.kind === 'phone' && !p.conn)) { flash('휴대폰이 아직 안 돌아왔어요'); return } show('play'); off = null; ac.resume() }
function tip(p, x, y) { p.path = (p.path || 0) + Math.hypot(x - p.tip.x, y - p.tip.y); p.tip = { x, y }; p.tipT = now(); p.trail.push([x, y, now()]); if (p.trail.length > 26) p.trail.shift() }

function hit(p, perf, dx, dy, pw) {
  p.swing = now(); p.allh = (p.allh || 0) + 1;
  if (mode === 'calib' && C) { const t = at(perf) - C.t0, k = Math.round((t - .1) / C.gap), e = t - k * C.gap; if (k >= 4 && k < C.N) C.errs[p.i].push(e); stage.pulse(p.i, .6); tell(p, { t: 'fx', k: 'g' }); return }
  if (mode !== 'play' || !G || !p.res) return; const t = at(perf) - G.t0 - (p.kind === 'phone' ? p.calib + p.adj : 0), B = G.beats, [a, b, c] = G.W;
  const Q_ = G.sp.find(q => SPK.includes(q.k) && t > q.t0 - (q.k === 'cut' ? .3 : .12) && t < q.t1 - .2);
  if (Q_) { if (Q_.k === 'shake') { p.cnt2++; stage.pulse(p.i, .5) }
    else if (Q_.k === 'cut') { if (!p.cutT) { if (t < Q_.t0 + .4) { p.cutT = t; p.path = 0; stage.pulse(p.i, 1.6); word(p, '뚝!', '#ffd45c', 1.5) } } else if (t > p.cutT + .4) p.cnt2++ }
    else if (p.kind === 'key' && !p.ptr) { const w = { swell: dy > .5, fall: dy < -.5, sweep: dx > .5, circle: (p.ld == null || p.ld !== dx * 2 + dy) }[Q_.k]; p.ld = dx * 2 + dy; if (w) p.cnt2++ }
    return }
  const H = G.S.holds.findIndex(h => t > h[0] + .45 && t < h[1] - .2); if (H >= 0) { if (p.hold[H] !== false) { p.hold[H] = false; word(p, '멈춰 있어야 해요', '#ffd0c8'); p.h = Math.max(0, p.h - .08) } return }
  // 위로 올리는 박은 꼭대기에서 손이 느려져 가장 빠른 순간이 박보다 앞선다. 그만큼 이른 쪽을 너그럽게 본다
  const off_ = i => { const e = t - B[i].t; if (p.kind !== 'phone' || e >= 0) return e; const gap = B[i].t - (B[i - 1]?.t ?? B[i].t - .5), g = PAT[B[i].n][B[i].i - 1]; return Math.min(0, e + (B[i].pt ? (B[i].pt === 'B' ? .24 : .12) : Math.min(.26, gap * (g[3] > 0 ? .36 : g[3] < 0 ? 0 : .08)))) };
  let k = -1, d = 9; for (let i = Math.max(0, (p.cur || 0) - 3); i < B.length && B[i].t < t + .5; i++) { if (!B[i].on) continue; const e = Math.abs(off_(i)); if (e < d) { d = e; k = i } }
  p.pws.push(pw); if (p.pws.length > 24) p.pws.shift();
  if (k < 0 || d > c) { if (++p.extra > 3) { p.extra = 0; p.h = Math.max(0, p.h - .06); p.score = Math.max(0, p.score - 30); word(p, '박자를 들어 보세요', '#ffd0c8') } return }
  const e = off_(k), prev = p.res[k]; if (prev && Math.abs(prev.e) <= Math.abs(e) + .015) { p.extra++; return }
  let q = d <= a ? 3 : d <= b ? 2 : 1; const pt = B[k].pt && SEC[B[k].pt], g = pt ? [0, 0, ...pt.d] : PAT[B[k].n][B[k].i - 1], m_ = p.mid || { x: 0, y: 0 }, aim = pt && (pt.d[0] ? (p.tip.x - m_.x) * pt.d[0] > .13 : p.tip.y - m_.y > .1 && Math.abs(p.tip.x - m_.x) < .3), ok = dx * g[2] + dy * g[3] > .45 || aim, known = Math.hypot(dx, dy) > .3; if ((lvl === 2 || pt) && known && !ok) q = Math.min(q, 1);
  if (prev) { p.score -= prev.s; p.cnt[prev.q]--; p.combo = Math.max(0, p.combo - 1) } p.extra = 0;
  p.combo++; p.maxc = Math.max(p.maxc, p.combo); let s = [0, 40, 70, 100][q] * (1 + Math.min(p.combo, 50) / 50); if (ok) { s += 20; p.dirok++ }
  const med = [...p.pws].sort((x, y) => x - y)[p.pws.length >> 1] || 1, big = B[k].acc && (pw > med * 1.18 || p.kind !== 'phone'); if (big) s *= 2; const sft = B[k].soft && pw < med * .85; if (sft) s *= 1.5; if (pt && ok) { s *= 2; p.react[B[k].pt] = now(); stage.react(p.i, B[k].pt); if (!prev) p.spn++ }
  p.res[k] = { q, e, s }; p.score += s; p.cnt[q]++; p.h = clamp(p.h + [0, .005, .022, .04][q], 0, 1); if (p.kind === 'phone') p.adj = clamp(p.adj + clamp(e, -.1, .1) * .05, -.07, .07);
  if (!prev && atkOn) { p.atk += q === 3 ? .045 : q === 2 ? .02 : 0; if (p.atk >= 1) { p.atk = 0; const o = P[1 - p.i]; o.fog = G.now + 4.2; stage.gust(o.i); word(p, '악보 바람!', '#ffd45c', 1.4); sparkle(p.i) } }
  word(p, pt ? (ok ? pt.n + ' 좋아요!' : pt.a + '을 가리켜요') : B[k].last ? '브라보!' : big ? '웅장해요!' : B[k].soft && p.kind === 'phone' ? (sft ? '부드러워요' : '더 작게, 여리게') : lvl === 2 && known && !ok ? '방향이 달라요' : q === 3 ? '완벽!' : q === 2 ? '좋아요' : e < 0 ? '조금 빨라요' : '조금 늦어요', ['', '#ffe9c4', '#c9f2b0', '#ffd45c'][q], big ? 1.35 : 1);
  p.fx.push({ k, t: now(), q }); stage.pulse(p.i, q / 3 * (big ? 1.6 : 1)); tell(p, { t: 'fx', k: q === 3 ? 'p' : 'g' }); if (p.combo && p.combo % 25 === 0) { sparkle(p.i); word(p, p.combo + '박 연속!', '#ffd45c', 1.3) }
}
function word(p, w, c, z = 1) { p.words = [{ w, c, z, t: now() }] }
function miss(p, k) { p.res[k] = { q: 0, e: 0, s: 0 }; p.cnt[0]++; if (p.combo > 7 || p.h < .35) squeak(p.i); p.combo = 0; p.h = Math.max(0, p.h - .075); word(p, '놓쳤어요', '#ffc2b8'); stage.stumble(p.i); tell(p, { t: 'fx', k: 'x' }) }

function step() { // 매 프레임: 놓친 박, 컴퓨터, 소리 크기, 끝
  const t = songNow() - G.t0; G.now = t; const B = G.beats; const cd = B[0].t - t; if (cd > 0) { const n = Math.ceil(cd / G.gap); if (n !== lastN && n <= G.n0) { lastN = n; flash(n === 1 ? '자!' : String(n), 420) } }
  for (const p of P) {
    const lag = p.kind === 'phone' ? p.calib + p.adj + .1 : .05; while (p.cur == null || p.cur < B.length && t > B[p.cur].t + G.W[2] + lag) { if (p.cur == null) { p.cur = 0; continue } const k = p.cur++; if (B[k].on && !p.res[k]) miss(p, k) }
    if (p.kind === 'ai') { const k = p.aik ||= 0, a = B[k]; if (a) { const pl = p.plan[k], e = pl.e + (t < p.fog ? (pl.e > 0 ? .06 : -.06) : 0); if (t >= a.t + e) { p.aik++; if (a.on && !pl.m) { const g = PAT[a.n][a.i - 1]; hit(p, now() - (t - a.t - e) * 1000, g[2], g[3], 300) } } } }
    for (const q of G.sp) {
      if (!SPK.includes(q.k) || q.res[p.i] != null || t < q.t0 - .3) continue;
      if (q.on !== (q.on |= 1 << p.i)) Object.assign(p, { lo: 9, hi: -9, lx: 9, hx: -9, cnt2: 0, path: 0, ang: 0, la: null, cutT: 0, ld: null, prog: 0 })
      const dur = q.t1 - q.t0, r = clamp((t - q.t0) / dur, 0, 1), { x, y } = p.tip, ph_ = p.kind === 'phone', keyb = p.kind === 'key' && !p.ptr, need = ph_ ? .55 : .5;
      if (p.kind === 'ai') p.prog = r * (.72 + .25 * Math.sin(q.a)); else if (q.k === 'shake') p.prog = clamp(Math.max(p.cnt2, ph_ || p.ptr ? p.path / .4 : 0) / (dur * (ph_ ? 3 : 2.6)), 0, 1);
      else if (q.k === 'cut') p.prog = p.cutT ? .45 + .55 * r * clamp(1 - p.cnt2 * .4 - Math.max(0, (t > p.cutT + .45 ? p.path - (p.cp ??= p.path) : (p.cp = null, 0)) - .25) * 1.2, 0, 1) : 0;
      else if (keyb) p.prog = clamp(p.cnt2 / (q.k === 'circle' ? Math.max(4, dur * 2) : 3), 0, 1);
      else if (q.k === 'circle') { const m = p.mid || { x: 0, y: 0 }; if (p.cx == null || p.la == null) { p.cx = x; p.cy = y } p.cx += (x - p.cx) * .05; p.cy += (y - p.cy) * .05; const d = Math.hypot(x - p.cx, y - p.cy), a = Math.atan2(y - p.cy, x - p.cx); if (p.la != null && d > .05) { let e = a - p.la; e -= Math.round(e / 6.2832) * 6.2832; p.ang += e } p.la = a; p.prog = clamp(Math.abs(p.ang) / (6.2832 * Math.max(1, dur / 1.5)), 0, 1) }
      else if (q.k === 'sweep') { if (r < .6) p.lx = Math.min(p.lx, x); if (r > .1) p.hx = Math.max(p.hx, x); p.prog = clamp((p.hx - p.lx) / (ph_ ? .8 : .6), 0, 1) }
      else if (q.k === 'fall') { if (r < .5) p.hi = Math.max(p.hi, y); p.lo = Math.min(p.lo, r > .05 ? y : 9); p.prog = clamp((p.hi - p.lo) / need, 0, 1) }
      else { if (r < .5) p.lo = Math.min(p.lo, y); p.hi = Math.max(p.hi, y); p.prog = clamp((p.hi - p.lo) / need, 0, 1) }
      if (t > q.t1 - .1 + (ph_ ? p.calib : 0)) { const v = q.res[p.i] = p.prog || 0, s = Math.round(v * 400); p.score += s; p.h = clamp(p.h + (v > .45 ? .1 * v : -.06), 0, 1); if (v > .8) { p.spn++; sparkle(p.i); stage.pulse(p.i, 1.5) } tell(p, { t: 'fx', k: v > .8 ? 'p' : v > .45 ? 'g' : 'x' }); word(p, v > .8 ? { swell: '벅차올라요!', fall: '고요해졌어요!', circle: '우아해요!', sweep: '물결 같아요!', shake: '천둥 같아요!', cut: '칼같아요!' }[q.k] : v > .45 ? '좋아요' : { swell: '더 높이 들어요', fall: '더 낮게 내려요', circle: '더 크게 돌려요', sweep: '더 넓게 쓸어요', shake: '더 세게 흔들어요', cut: '끊고 나서 멈춰요' }[q.k], v > .8 ? '#ffd45c' : v > .45 ? '#c9f2b0' : '#ffd0c8', 1.2); p.prog = 0 }
    }
    G.S.holds.forEach((h, i) => { if (p.hold[i] === null && t > h[1]) { p.hold[i] = true; p.score += 150; p.h = Math.min(1, p.h + .06); word(p, '멋진 멈춤!', '#ffd45c', 1.2) } });
    const T = ac.currentTime, h = p.h, cq = G.sp.find(q => t > q.t0 && t < q.t1), dyn = cq?.k === 'swell' ? .72 + .5 * (p.prog || 0) : cq?.k === 'fall' ? 1.05 - .5 * (p.prog || 0) : cq?.k === 'soft' ? .8 : 1; p.g[0].gain.setTargetAtTime((.3 + .5 * h) * dyn, T, .12); p.g[1].gain.setTargetAtTime(.85 * h ** 1.6 * dyn, T, .15); p.lp.frequency.setTargetAtTime(700 + 15500 * h ** 1.5, T, .12);
  }
  const cu = cue(t); if (cu?.key !== G.ck) { G.ck = cu?.key; const tx = !cu ? '' : cu.k === 'point' ? SEC[cu.sec].a + '! ' + SEC[cu.sec].n : SAY[cu.k]; P.forEach(p => tell(p, { t: 'cue', x: tx })) }
  if (t > G.S.end + 1.4 && !G.over) { G.over = true; finish() }
}
function cue(t) { // 지금(또는 곧) 해야 할 특별 동작
  const q = G?.sp.find(q => t > q.t0 - .75 && t < q.t1 - .05); if (!q) return null; const w = clamp((t - q.t0 + .75) / .4, 0, 1) * clamp((q.t1 - t) / .2, 0, 1), c = { k: q.k, q, w, r: clamp((t - q.t0) / (q.t1 - q.t0), 0, 1), key: q.a + q.k }; if (q.k === 'point') { const b = G.beats.slice(q.a, q.z).find(b => b.pt && b.t > t - .22); if (!b) return null; c.b = b; c.sec = b.pt; c.key += b.t } return c;
}
function finish() {
  const s = P.map(p => Math.round(p.score)); G.win = s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1; if (G.win >= 0) P[G.win].wins++; applause(6); stage.finale(G.win);
  G.msg = P.map(p => `${Math.round(p.score).toLocaleString()}점, 최고 ${p.maxc}박 연속`); setTimeout(() => {
    if (!G || !G.over) return; P.forEach(p => {
      const E = $('r' + p.i); E.replaceChildren(); const n = p.cnt.reduce((a, b) => a + b, 0) || 1, ac_ = Math.round((p.cnt[3] + p.cnt[2] * .7 + p.cnt[1] * .4) / n * 100); const add = (tag, cls, tx) => { const x = document.createElement(tag); if (cls) x.className = cls; x.textContent = tx; E.append(x); return x };
      add('div', '', p.name + (p.wins ? `  ${p.wins}승` : '')); add('div', 'num', Math.round(p.score).toLocaleString()); add('div', 'num', ac_ >= 95 ? '전설의 마에스트로' : ac_ >= 85 ? '상임 지휘자' : ac_ >= 70 ? '떠오르는 지휘자' : ac_ >= 50 ? '견습 지휘자' : '첫 지휘').style.fontSize = '1.6em'; const T = add('table', '', '');
      [['완벽', p.cnt[3]], ['좋아요', p.cnt[2]], ['아쉬워요', p.cnt[1]], ['놓침', p.cnt[0]], ['최고 연속', p.maxc + '박'], ['방향 맞음', p.dirok + '번'], ['특별 동작 성공', p.spn + '번']].forEach(r => { const tr = T.insertRow(); r.forEach(c => tr.insertCell().textContent = c) });
    }); $('winT').textContent = G.win < 0 ? '비겼어요!' : P[G.win].name + ' 승리!'; $('winS').textContent = `${G.S.t}, ${LV[lvl]}`; show('result');
  }, 3600);
}
function hudNames() { P.forEach(p => { const e = $('h' + p.i); e.querySelector('.nm').textContent = p.name || (p.i ? '오른쪽' : '왼쪽'); e.querySelectorAll('.atk').forEach(x => x.hidden = !atkOn || mode === 'calib') }) }

/* ───────── 지휘 도형 그리기 ───────── */
const ov = $('ov'), g2 = ov.getContext('2d');
function views() { const w = innerWidth, h = innerHeight; return w / h < 1 ? [{ x: 0, y: h / 2, w, h: h / 2 }, { x: 0, y: 0, w, h: h / 2 }] : [{ x: 0, y: 0, w: w / 2, h }, { x: w / 2, y: 0, w: w / 2, h }] }
function curve(a, b, u) {
  if (a === b) return [Math.sin(6.2832 * u) * .62, .5 - .5 * Math.cos(6.2832 * u)]; // 박 사이를 잇는 둥근 길. 찍고 나면 살짝 튀어 오른다
  const mx = (a[0] + b[0]) / 2, my = Math.max(a[1], b[1]) + (b[3] === -1 ? .0 : b[3] === 1 ? -.1 : .34), c = b[3] === -1 ? [a[0] * .2 + .02, .62] : b[3] === 1 ? [a[0] * .95 + .1, .55] : [mx, my]; const v = 1 - u; return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]];
}
function draw() {
  const W = innerWidth, H = innerHeight; if (ov.width !== W || ov.height !== H) { ov.width = W; ov.height = H } g2.clearRect(0, 0, W, H); const V = views(), t = mode === 'calib' && C ? songNow() : G ? G.now : 0, B = mode === 'calib' && C ? C.beats : G?.beats; if (!B || !['play', 'pause', 'calib'].includes(mode)) return;
  const wide = V[0].w !== W; 
  V.forEach((v, pi) => {
    const p = P[pi], S = Math.min(v.w * .33, v.h * .235), cx = v.x + v.w / 2, by = v.y + v.h * (wide ? .925 : .9), X = q => cx + q[0] * S, Y = q => by - q[1] * S * 1.05;
    let k = B.findIndex(b => b.t > t); if (k < 0) k = B.length - 1; const b = B[k], n = b.n, Q = PAT[n], pv = B[k - 1], u = pv ? clamp((t - pv.t) / (b.t - pv.t), 0, 1) : clamp(1 - (b.t - t) / .6, 0, 1);
    const extras = () => {
    // 터지는 효과
    if (p.fx) p.fx = p.fx.filter(f => { const a = (now() - f.t) / 420; if (a > 1) return false; const z = B[f.k]; if (!z) return false; const c = PAT[z.n][z.i - 1], o = z.pt && stage.where(pi, z.pt, v), x = o ? o[0] : X(c), y = o ? o[1] : Y(c); g2.strokeStyle = f.q === 3 ? `rgba(255,212,92,${1 - a})` : `rgba(255,255,255,${.8 - a * .8})`; g2.lineWidth = S * .05 * (1 - a) + 1; const m = f.q === 3 ? 10 : 6; for (let i = 0; i < m; i++) { const r = i / m * 6.283 + f.k, d = S * (.2 + a * .32); g2.beginPath(); g2.moveTo(x + Math.cos(r) * d, y + Math.sin(r) * d); g2.lineTo(x + Math.cos(r) * (d + S * .1 * (1 - a)), y + Math.sin(r) * (d + S * .1 * (1 - a))); g2.stroke() } return true });
    if (p.words) p.words = p.words.filter(w => { const a = (now() - w.t) / 760; if (a > 1) return false; g2.globalAlpha = a > .7 ? (1 - a) / .3 : 1; g2.textAlign = 'center'; const z = S * .36 * w.z * (a < .12 ? .7 + a * 2.5 : 1); g2.font = `${z}px Jua,sans-serif`; g2.lineWidth = z * .16; g2.strokeStyle = 'rgba(59,36,23,.9)'; const y = by - S * 1.42 - a * S * .1; g2.strokeText(w.w, cx, y); g2.fillStyle = w.c; g2.fillText(w.w, cx, y); g2.globalAlpha = 1; return true });
    if (p.combo > 4 && mode !== 'calib') { g2.textAlign = 'center'; g2.fillStyle = '#fff6e3'; g2.strokeStyle = 'rgba(59,36,23,.85)'; g2.font = `${S * .25}px Jua,sans-serif`; g2.lineWidth = S * .04; const x = cx + S * (wide ? 1.0 : 1.45), y = by - S * .95; g2.strokeText(p.combo + '박', x, y); g2.fillText(p.combo + '박', x, y) }
    };
    const sh = g2.createRadialGradient(cx, by - S * .5, S * .2, cx, by - S * .5, S * 1.55); sh.addColorStop(0, 'rgba(38,16,10,.5)'); sh.addColorStop(.6, 'rgba(38,16,10,.28)'); sh.addColorStop(1, 'rgba(38,16,10,0)'); g2.fillStyle = sh; g2.fillRect(cx - S * 1.6, by - S * 2.1, S * 3.2, S * 3.2);
    const cu = mode !== 'calib' ? cue(t) : null, big_ = cu && cu.k !== 'soft'; if (big_) { special(p, v, cu, t, S, cx, by, wide); extras(); return }
    g2.lineCap = g2.lineJoin = 'round'; const path = (a, c, f, e) => { g2.beginPath(); for (let i = 0; i <= 20; i++) { const q = curve(a, c, f + (e - f) * i / 20); i ? g2.lineTo(X(q), Y(q)) : g2.moveTo(X(q), Y(q)) } g2.stroke() };
    Q.forEach((c, i) => { g2.strokeStyle = 'rgba(255,246,227,.3)'; g2.lineWidth = S * .035; path(Q[(i + n - 1) % n], c, 0, 1) });
    const fog = G && t < p.fog && mode === 'play';
    // 지나온 길은 밝게, 빛나는 길잡이가 박으로 떨어진다
    const from = Q[(b.i + n - 2) % n], to = Q[b.i - 1], uu = u ** 1.7; g2.strokeStyle = COL[pi]; g2.lineWidth = S * .07; path(from, to, 0, uu);
    // 내 지휘봉이 실제로 그린 궤적
    if (p.trail.length > 2) { const T = now(); let m = p.mid ||= { x: 0, y: 0 }; m.x += (p.tip.x - m.x) * .01; m.y += (p.tip.y - m.y) * .01; for (let i = 1; i < p.trail.length; i++) { const a = p.trail[i - 1], c = p.trail[i], al = 1 - (T - c[2]) / 650; if (al <= 0) continue; g2.strokeStyle = `rgba(255,255,255,${al * .75})`; g2.lineWidth = S * .05 * al + 1; g2.beginPath(); g2.moveTo(cx + clamp((a[0] - m.x) * 1.5, -1.4, 1.4) * S, by - S * .5 - clamp((a[1] - m.y) * 1.3, -1, 1) * S); g2.lineTo(cx + clamp((c[0] - m.x) * 1.5, -1.4, 1.4) * S, by - S * .5 - clamp((c[1] - m.y) * 1.3, -1, 1) * S); g2.stroke() } }
    Q.forEach((c, i) => {
      const nx = B.slice(k, k + n).find(z => z.i === i + 1 && z.n === n), live = nx && nx.on, me = nx === b, r = S * (me ? .17 : .135), x = X(c), y = Y(c); g2.globalAlpha = live ? 1 : .35;
      g2.fillStyle = me && live ? COL[pi] : '#fff6e3'; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.fill(); g2.lineWidth = S * .018; g2.strokeStyle = nx?.acc ? '#ffd45c' : '#3b2417'; if (nx?.acc) g2.lineWidth = S * .045; g2.stroke();
      g2.save(); g2.translate(x, y); g2.rotate(ARROW[c[2] + ',' + c[3]] * Math.PI / 180); g2.fillStyle = me && live ? '#fff' : '#3b2417'; const q = r * .62; g2.beginPath(); g2.moveTo(0, q); g2.lineTo(q * .85, 0); g2.lineTo(q * .32, 0); g2.lineTo(q * .32, -q); g2.lineTo(-q * .32, -q); g2.lineTo(-q * .32, 0); g2.lineTo(-q * .85, 0); g2.closePath(); g2.fill(); g2.restore();
      if (me && live && nx.t - t < .9) { const z = clamp((nx.t - t) / .9, 0, 1); g2.strokeStyle = nx.acc ? '#ffd45c' : '#fff'; g2.lineWidth = S * (nx.acc ? .05 : .03); g2.beginPath(); g2.arc(x, y, r * (1 + z * 2.1), 0, 7); g2.stroke(); if (nx.acc) { g2.fillStyle = '#ffd45c'; g2.font = `${S * .2}px Jua,sans-serif`; g2.textAlign = 'center'; g2.fillText('크게!', x, y + r * 2.1) } } g2.globalAlpha = 1;
    });
    if (n > 4) Q.forEach((c, i) => { g2.fillStyle = '#fff6e3'; g2.textAlign = 'center'; g2.font = `${S * .16}px Jua,sans-serif`; g2.fillText(i + 1, X(c), Y(c) - S * .2) });
    if (p.ln !== n) { p.ln = n; p.lnT = now() } { const k = clamp(1 - (now() - p.lnT) / 900, 0, 1), z = S * (.3 + .22 * k); g2.textAlign = 'center'; g2.font = `${z}px Jua,sans-serif`; g2.lineWidth = z * .16; g2.strokeStyle = 'rgba(59,36,23,.85)'; const x = cx - S * (wide ? 1.3 : 1.45), y = by - S * .95; g2.strokeText(n + '박', x, y); g2.fillStyle = k > 0 ? '#ffd45c' : '#fff6e3'; g2.fillText(n + '박', x, y) }
    const o = curve(from, to, uu), ox = X(o), oy = Y(o), gl = g2.createRadialGradient(ox, oy, 0, ox, oy, S * .2); gl.addColorStop(0, '#fff'); gl.addColorStop(.35, 'rgba(255,236,170,.95)'); gl.addColorStop(1, 'rgba(255,220,120,0)'); g2.fillStyle = gl; g2.beginPath(); g2.arc(ox, oy, S * .2, 0, 7); g2.fill();
    if (cu?.k === 'soft') { g2.fillStyle = '#d6ecff'; g2.textAlign = 'center'; g2.font = `${S * .27}px Jua,sans-serif`; g2.fillText('작게, 여리게', cx, by + S * .3) }
    // 늘임표
    const hd = G?.S.holds.find(h => t > h[0] + .1 && t < h[1] - .25); if (hd && mode === 'play') { g2.fillStyle = '#fff6e3'; g2.textAlign = 'center'; g2.font = `${S * .36}px Jua,sans-serif`; g2.fillText('그대로 멈춰요', cx, by - S * 1.5); g2.strokeStyle = '#ffd45c'; g2.lineWidth = S * .06; g2.beginPath(); g2.arc(cx, by - S * .5, S * .75, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - (t - hd[0]) / (hd[1] - hd[0]))); g2.stroke() }
    extras();
    // 악보 바람 방해: 종이가 도형을 가린다
    if (fog) { const z = Math.min(1, (p.fog - t) * 1.5, (4.2 - (p.fog - t)) * 3); for (let i = 0; i < 9; i++) { const a = now() / 900 + i * 1.7, x = cx + Math.sin(a * 1.1 + i) * S * .95, y = by - S * .5 + Math.cos(a * .9 + i * 2) * S * .62; g2.save(); g2.globalAlpha = .93 * z; g2.translate(x, y); g2.rotate(Math.sin(a) * .8); g2.fillStyle = '#fffaf0'; g2.fillRect(-S * .22, -S * .28, S * .44, S * .56); g2.strokeStyle = '#8b7868'; g2.lineWidth = 1.5; for (let l = 0; l < 10; l++) { const yy = -S * .22 + l * S * .024 + (l > 4 ? S * .12 : 0); g2.beginPath(); g2.moveTo(-S * .18, yy); g2.lineTo(S * .18, yy); g2.stroke() } g2.restore() } }
  });
  // 가운데 금줄과 앞서가는 쪽 표시
  if (wide) { const x = W / 2, d = H; g2.fillStyle = '#7a3f1d'; g2.fillRect(x - 7, 0, 14, H); g2.fillStyle = '#f2b93b'; for (let y = -20 + (0); y < H; y += 26) { g2.beginPath(); g2.ellipse(x, y + 13, 7, 15, .5, 0, 7); g2.fill() } } else { g2.fillStyle = '#f2b93b'; g2.fillRect(0, H / 2 - 4, W, 8) }
  if (G && mode !== 'calib') { const s = P[0].score + P[1].score, r = s ? P[0].score / s : .5; G.lead = (G.lead ?? .5) + (clamp(.5 + (r - .5) * 3, .06, .94) - (G.lead ?? .5)) * .06; const w = wide ? W * .24 : W * .5, x = W / 2 - w / 2, y = wide ? H * .035 : H / 2 - 9, h = Math.max(18, H * .026); const R = (a, b, c) => { g2.fillStyle = c; g2.beginPath(); g2.roundRect(a, y, b, h, h / 2); g2.fill() }; R(x - 5, w + 10, '#3b2417'); g2.fillRect(0, 0, 0, 0); R(x, w, '#187c82'); R(x, w * G.lead, '#d8452f'); g2.fillStyle = '#ffd45c'; g2.beginPath(); g2.arc(x + w * G.lead, y + h / 2, h * .85, 0, 7); g2.fill(); g2.strokeStyle = '#3b2417'; g2.lineWidth = 3; g2.stroke() }
}
function special(p, v, cu, t, S, cx, by, wide) {
  const T = now(), say = (tx, y, z, c = '#fff6e3') => { g2.textAlign = 'center'; g2.font = `${z}px Jua,sans-serif`; g2.lineWidth = z * .16; g2.strokeStyle = 'rgba(59,36,23,.92)'; g2.strokeText(tx, cx, y); g2.fillStyle = c; g2.fillText(tx, cx, y) }; g2.globalAlpha = cu.w; const col = COL[p.i];
  if (cu.k === 'point') {
    const s = SEC[cu.sec], [x, y] = stage.where(p.i, cu.sec, v), R = S * .5, z = clamp((cu.b.t - t) / .9, 0, 1), m = p.mid || { x: 0, y: 0 };
    g2.lineWidth = S * .05; g2.strokeStyle = '#ffd45c'; g2.beginPath(); g2.ellipse(x, y, R, R * .8, 0, 0, 7); g2.stroke(); g2.fillStyle = 'rgba(255,212,92,.16)'; g2.fill(); g2.lineWidth = S * .035; g2.strokeStyle = '#fff'; g2.beginPath(); g2.ellipse(x, y, R * (1 + z * 1.3), R * .8 * (1 + z * 1.3), 0, 0, 7); g2.stroke();
    for (let i = 0; i < 4; i++) { const a = T / 700 + i * Math.PI / 2; g2.beginPath(); g2.ellipse(x, y, R * 1.12, R * .92, 0, a, a + .5); g2.lineWidth = S * .06; g2.strokeStyle = col; g2.stroke() }
    // 지휘대에서 파트로 뻗는 화살표
    const fx = cx, fy = v.y + v.h * .74, a = Math.atan2(y - fy, x - fx), L = Math.hypot(x - fx, y - fy) - R, g = (T / 420) % 1; for (let i = 0; i < 4; i++) { const u = (i + g) / 4, q = L * (.12 + u * .8), ax = fx + Math.cos(a) * q, ay = fy + Math.sin(a) * q; g2.save(); g2.translate(ax, ay); g2.rotate(a); g2.globalAlpha = cu.w * Math.sin(u * Math.PI); g2.fillStyle = '#ffd45c'; g2.beginPath(); g2.moveTo(S * .15, 0); g2.lineTo(-S * .08, -S * .13); g2.lineTo(-S * .03, 0); g2.lineTo(-S * .08, S * .13); g2.fill(); g2.restore() }
    // 내가 지금 가리키는 곳
    const ix = cx + clamp((p.tip.x - m.x) * 1.15, -.47, .47) * v.w, iy = v.y + v.h * clamp(.56 - (p.tip.y - m.y) * .7, .12, .92); g2.globalAlpha = cu.w; g2.strokeStyle = '#fff'; g2.lineWidth = S * .03; g2.beginPath(); g2.arc(ix, iy, S * .11, 0, 7); g2.stroke(); g2.fillStyle = col; g2.beginPath(); g2.arc(ix, iy, S * .055, 0, 7); g2.fill();
    say(s.n, by - S * .42, S * .46, '#ffd45c'); say(s.a + '을 가리켜요', by, S * .28);
  } else if (cu.k === 'swell' || cu.k === 'fall') {
    const dn = cu.k === 'fall';
    const h = S * 1.75, w = S * .34, b0 = by + S * .1, y0 = b0 - h, pr = dn ? 1 - (p.prog || 0) : p.prog || 0; for (const sd of [-1, 1]) { const x = cx + sd * S * 1.15 - w / 2; g2.fillStyle = 'rgba(38,16,10,.6)'; g2.beginPath(); g2.roundRect(x, y0, w, h, w / 2); g2.fill(); const gr = g2.createLinearGradient(0, b0, 0, y0); gr.addColorStop(0, col); gr.addColorStop(1, '#ffd45c'); g2.fillStyle = gr; const f = Math.max(w, h * pr); g2.beginPath(); g2.roundRect(x, b0 - f, w, f, w / 2); g2.fill(); g2.strokeStyle = '#fff6e3'; g2.lineWidth = S * .03; g2.beginPath(); g2.roundRect(x, y0, w, h, w / 2); g2.stroke(); const gy = b0 - w / 2 - (h - w) * (dn ? 1 - cu.r : cu.r), fl = dn ? -1 : 1; g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(x + w / 2, gy, w * .62, 0, 7); g2.fill(); g2.fillStyle = '#3b2417'; g2.beginPath(); g2.moveTo(x + w / 2, gy - w * .36 * fl); g2.lineTo(x + w * .86, gy + w * .2 * fl); g2.lineTo(x + w * .14, gy + w * .2 * fl); g2.fill() }
    say('천천히', by - S * .5, S * .36); say(dn ? '내려요' : '들어 올려요', by - S * .1, S * .36, '#ffd45c');
  } else if (cu.k === 'circle') {
    const R = S * .82, y = by - S * .5, pr = p.prog || 0, a = -Math.PI / 2 + cu.r * 6.2832 * Math.max(1, (cu.q.t1 - cu.q.t0) / 1.5); g2.lineWidth = S * .13; g2.strokeStyle = 'rgba(38,16,10,.55)'; g2.beginPath(); g2.arc(cx, y, R, 0, 7); g2.stroke(); g2.strokeStyle = pr > .8 ? '#ffd45c' : col; g2.beginPath(); g2.arc(cx, y, R, -Math.PI / 2, -Math.PI / 2 + 6.283 * pr); g2.stroke();
    for (let i = 5; i >= 0; i--) { const q = a - i * .16; g2.globalAlpha = cu.w * (1 - i / 7); g2.fillStyle = i ? '#ffe9b0' : '#fff'; g2.beginPath(); g2.arc(cx + Math.cos(q) * R, y + Math.sin(q) * R, S * (.14 - i * .014), 0, 7); g2.fill() } g2.globalAlpha = cu.w; say('크게', y - S * .08, S * .36); say('원을 그려요', y + S * .3, S * .36, '#ffd45c');
  } else if (cu.k === 'sweep') {
    const L = Math.min(v.w * .42, S * 1.6), y = v.y + v.h * .5, gx = cx - L + 2 * L * cu.r, ix = cx - L + 2 * L * (p.prog || 0); g2.lineCap = 'round'; g2.lineWidth = S * .2; g2.strokeStyle = 'rgba(38,16,10,.5)'; const wave = (x1, c, w) => { g2.strokeStyle = c; g2.lineWidth = w; g2.beginPath(); for (let x = cx - L; x <= x1; x += 6) { const yy = y + Math.sin((x - cx) / L * 5 + T / 260) * S * .1; x === cx - L ? g2.moveTo(x, yy) : g2.lineTo(x, yy) } g2.stroke() }; wave(cx + L, 'rgba(38,16,10,.5)', S * .2); wave(Math.max(cx - L + 6, ix), (p.prog || 0) > .8 ? '#ffd45c' : col, S * .15); g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(gx, y + Math.sin((gx - cx) / L * 5 + T / 260) * S * .1, S * .19, 0, 7); g2.fill(); g2.fillStyle = '#3b2417'; g2.beginPath(); g2.moveTo(gx + S * .11, y); g2.lineTo(gx - S * .05, y - S * .09); g2.lineTo(gx - S * .05, y + S * .09); g2.fill(); say('왼쪽에서 오른쪽으로', by - S * .45, S * .32); say('쭉 쓸어요', by - S * .05, S * .42, '#ffd45c');
  } else if (cu.k === 'cut') {
    const y = by - S * .5, before = t < cu.q.t0 + .15 && !p.cutT, z = clamp((cu.q.t0 - t) / .8, 0, 1); if (before) { g2.fillStyle = col; g2.beginPath(); g2.arc(cx, y, S * .5, 0, 7); g2.fill(); g2.strokeStyle = '#ffd45c'; g2.lineWidth = S * .06; g2.beginPath(); g2.arc(cx, y, S * (.5 + z * .8), 0, 7); g2.stroke(); say('뚝!', y + S * .15, S * .5) } else { g2.strokeStyle = 'rgba(38,16,10,.55)'; g2.lineWidth = S * .12; g2.beginPath(); g2.arc(cx, y, S * .75, 0, 7); g2.stroke(); g2.strokeStyle = '#ffd45c'; g2.beginPath(); g2.arc(cx, y, S * .75, -Math.PI / 2, -Math.PI / 2 + 6.283 * cu.r); g2.stroke(); say('그대로', y, S * .36); say('멈춰요', y + S * .36, S * .36, '#ffd45c') }
  } else {
    const pr = p.prog || 0, r = S * .8, y = by - S * .45, j = pr * S * .04, x = cx + (Math.random() - .5) * j; g2.lineWidth = S * .17; g2.strokeStyle = 'rgba(38,16,10,.6)'; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.stroke(); g2.strokeStyle = pr > .8 ? '#ffd45c' : col; g2.beginPath(); g2.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 6.283 * pr); g2.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + T / 300, d = r * (1.2 + .12 * Math.sin(T / 60 + i)); g2.strokeStyle = '#fff6e3'; g2.lineWidth = S * .035; g2.beginPath(); g2.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g2.lineTo(x + Math.cos(a) * d * 1.1, y + Math.sin(a) * d * 1.1); g2.stroke() } say('마구', y - S * .05, S * .4); say('흔들어요!', y + S * .32, S * .4, '#ffd45c');
  } g2.globalAlpha = 1;
}
function hud() {
  P.forEach(p => { const e = $('h' + p.i); if (mode === 'calib') { e.querySelector('.sc').textContent = ''; return } e.querySelector('.sc').textContent = Math.round(p.score || 0).toLocaleString(); const b = e.querySelectorAll('.bar i'); b[0].style.width = (p.h || 0) * 100 + '%'; b[0].style.background = p.h > .75 ? '#ffd45c' : p.h > .35 ? '#a8dc8a' : '#ff8a70'; b[1].style.width = (p.atk || 0) * 100 + '%' });
  const V = views(); P.forEach((p, i) => { const e = $('h' + i), v = V[i], wide = v.w !== innerWidth; e.style.left = v.x + 'px'; e.style.top = v.y + (wide ? 0 : i ? 44 : 14) + 'px'; e.style.width = v.w + 'px' });
}

/* ───────── 키보드·마우스·터치 지휘 ───────── */
const K = { KeyW: [0, 0, 1], KeyS: [0, 0, -1], KeyA: [0, -1, 0], KeyD: [0, 1, 0], ArrowUp: [1, 0, 1], ArrowDown: [1, 0, -1], ArrowLeft: [1, -1, 0], ArrowRight: [1, 1, 0] };
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { mode === 'play' ? pause() : mode === 'pause' && resume(); return }
  const k = K[e.code]; if (!k || e.repeat || mode !== 'play') return; e.preventDefault(); const ks = P.filter(p => p.kind === 'key'), p = ks.length > 1 ? P[k[0]] : ks[0]; if (!p) return; p.ptr = false; const g = [k[1] * .35, k[2] * .35]; tip(p, g[0], g[1] + .1); hit(p, now(), k[1], k[2], 300);
});
{
  let q = null, H = []; const sw = new Swing((t, pw) => { const p = P.find(p => p.kind === 'key'); if (!p || H.length < 2) return; const a = H[Math.max(0, H.length - 6)], b = H.at(-1), n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; hit(p, t, (b[0] - a[0]) / n, (b[1] - a[1]) / n, pw) }, { thr: 120, gap: 150 });
  addEventListener('pointermove', e => { if (mode !== 'play' || P.filter(p => p.kind === 'key').length !== 1) { q = null; return } const t = now(); if (q) { const dt = Math.max(5, t - q[2]); H.push([e.clientX, -e.clientY]); if (H.length > 30) H.shift(); P.forEach(p => p.ptr = p.kind === 'key'); sw.feed(Math.hypot(e.clientX - q[0], e.clientY - q[1]) / dt * 190, t); const p = P.find(p => p.kind === 'key'); tip(p, clamp((e.clientX / innerWidth - .5) * 1.2, -1, 1), clamp((.6 - e.clientY / innerHeight) * 1.2, -1, 1)) } q = [e.clientX, e.clientY, t] });
  addEventListener('pointerup', () => { q = null }); $('gl').style.touchAction = 'none';
}

/* ───────── 시작 ───────── */
function synthTip(p) { // 센서가 없는 지휘자(컴퓨터·키보드)는 길잡이를 따라 움직인다
  if (p.kind === 'phone' || (p.kind === 'key' && p.tipT && now() - p.tipT < 260)) return; const B = G?.beats; if (!B || mode !== 'play') { p.tip = { x: Math.sin(now() / 900 + p.i) * .12, y: .1 + Math.sin(now() / 700) * .06 }; return }
  let k = B.findIndex(b => b.t > G.now); if (k < 0) return; const b = B[k], pv = B[k - 1], u = pv ? clamp((G.now - pv.t) / (b.t - pv.t), 0, 1) : 0, Q = PAT[b.n], c = curve(Q[(b.i + b.n - 2) % b.n], Q[b.i - 1], u ** 1.7); p.tip = { x: c[0] * .5, y: c[1] * .8 - .2 };
}
function loop() {
  requestAnimationFrame(loop); if (document.hidden && mode === 'play') pause(); if (mode === 'play' && G && !G.over) step(); else if (G?.over) G.now = songNow() - G.t0; if (mode === 'calib' && C && songNow() > C.t0 + C.N * C.gap + .35) calibEnd(); P.forEach(synthTip);
  let bp = 0, st = .4; const B = G?.beats; if (B && G.now != null) { const k = B.findIndex(b => b.t > G.now); if (k > 0) { const a = B[k - 1]; bp = (G.now - a.t) / (B[k].t - a.t); st = a.st; G.bi = k } else bp = clamp(G.now, 0, 1) % 1 } else bp = now() / 900 % 1;
  stage.frame(views(), P.map(p => ({ tip: p.tip, h: mode === 'play' || mode === 'pause' ? p.h ?? .6 : .7, bp, bi: G?.bi || 0, st, play: mode === 'play' && !!G && G.now > 0 && !G.over, cue: mode === 'play' && G?.now != null ? cue(G.now) : null, prog: p.prog || 0, style: G?.beats ? Math.floor((G.bi || 0) / 8 + songI) % 5 : 0, n: G?.beats?.[G.bi]?.n || 4, acc: !!G?.beats?.[G.bi]?.acc })), mode, G?.S?.id); draw(); hud();
}
export async function start() {
  const bar = f => $('bootbar').style.width = 4 + f * 96 + '%';
  try { stage = await createStage($('gl'), bar) } catch (e) { console.error(e); $('bootmsg').textContent = '공연장을 그리지 못했어요. 파일이 모두 올라갔는지, 크롬에서 3D(하드웨어 가속)가 켜져 있는지 확인해 주세요.'; return }
  $('boot').hidden = true; $('tv').hidden = false; P.forEach(p => stage.cast(p.i, p.ch)); network(); lobby(); show('title');
  $('goduel').onclick = () => begin('duel'); $('gosolo').onclick = () => begin('solo'); $('gokey').onclick = () => begin('key'); $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => { });
  [...$('lvl').children].forEach((b, i) => b.onclick = () => { lvl = i; sl('lvl', i); songs(); tellAll() });[...$('atk').children].forEach(b => b.onclick = () => { atkOn = b.dataset.a === '1'; sl('atk', b.dataset.a); songs(); tellAll() });
  $('play').onclick = play; $('calib').onclick = () => calib(); $('home').onclick = $('home2').onclick = $('home3').onclick = home; $('pausebtn').onclick = () => pause(); $('resume').onclick = resume; $('restart').onclick = () => { stopSong(); G = null; ac.resume(); play() }; $('quit').onclick = quit; $('again').onclick = play; $('other').onclick = quit;
  loop(); if (location.hostname === '127.0.0.1') window.__t = { P, hit, stage, get C() { return C }, get G() { return G }, get mode() { return mode }, songNow: () => songNow() };
}
