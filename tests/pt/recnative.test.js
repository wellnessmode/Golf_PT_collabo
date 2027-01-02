/* PT 수업일지 — recnative.js(설치형 앱 안의 녹음) 검사(node tests/pt/recnative.test.js). 실패하면 종료 코드 1.
   진짜 폰은 쓰지 않는다: 가짜 시계 위에서 진짜 rec.js · 진짜 다리(native/shared/bridge.js) · 가짜 폰(e2e/native-mock.js)을 함께 돌린다.
   app.js 자리에는 대기열과 저장소를 흉내 낸 작은 물건(app)이 선다. 진짜 app.js 와 함께 도는 것은 e2e/flow-zj-native.js 가 본다. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { fakePhone } = require('./e2e/native-mock.js');
const REC = path.join(__dirname, '../../pt/js/rec.js'), NAT = path.join(__dirname, '../../pt/js/recnative.js'), BRIDGE = fs.readFileSync(path.join(__dirname, '../../native/shared/bridge.js'), 'utf8');
const realImmediate = setImmediate, G = globalThis;
G.window = G; G.top = G;

// ---------- 가짜 시계 ----------
const clock = { now: 0, seq: 0, map: new Map() }, T0 = 1800000000000;
G.Date.now = () => clock.now;
G.setTimeout = (f, ms) => { const id = ++clock.seq; clock.map.set(id, { at: clock.now + Math.max(0, ms || 0), f, id }); return id; };
G.setInterval = (f, ms) => { const id = ++clock.seq; clock.map.set(id, { at: clock.now + ms, f, id, every: ms }); return id; };
G.clearTimeout = G.clearInterval = (id) => { clock.map.delete(id); };
const flush = () => new Promise((r) => realImmediate(r));
async function adv(ms) {
  const end = clock.now + ms; await flush();
  for (;;) {
    let n = null;
    for (const t of clock.map.values()) if (t.at <= end && (!n || t.at < n.at || (t.at === n.at && t.id < n.id))) n = t;
    if (!n) break;
    clock.now = Math.max(clock.now, n.at);
    if (n.every) n.at += n.every; else clock.map.delete(n.id);
    n.f(); await flush();
  }
  clock.now = end; await flush();
}
async function run(p) { let v, e, d = false; p.then((r) => { v = r; d = true; }, (r) => { e = r; d = true; }); for (let i = 0; i < 4000 && !d; i++) await adv(50); if (!d) throw new Error('끝나지 않음'); if (e) throw e; return v; }

// ---------- 장면: 페이지 하나 + 폰 하나 ----------
let P, X;   // 지금 장면의 폰과 페이지
const listeners = {}, store = {};
G.FileReader = class { readAsDataURL(b) { b.arrayBuffer().then((a) => { this.result = 'data:;base64,' + Buffer.from(a).toString('base64'); this.onload(); }); } };
G.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const on = (ev, f) => { (listeners[ev] = listeners[ev] || []).push(f); }, fire = (ev) => { (listeners[ev] || []).slice().forEach((f) => f({ type: ev })); };
let hid = false, gum = 0, webTrack = null;
G.document = { get hidden() { return hid; }, get visibilityState() { return hid ? 'hidden' : 'visible'; }, addEventListener: on };
G.addEventListener = on;
function track(label) { const t = { label, readyState: 'live', muted: false, stop() { t.readyState = 'ended'; }, getSettings: () => ({}) }; webTrack = t; return t; }
Object.defineProperty(G, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5, mediaDevices: { addEventListener: on, enumerateDevices: async () => [], getUserMedia: async () => { gum++; const t = track('웹 마이크'); return { getTracks: () => [t], getAudioTracks: () => [t] }; } } } });
G.MediaRecorder = class { static isTypeSupported(m) { return m === 'audio/mp4'; } constructor(s) { this.stream = s; this.state = 'inactive'; this.mimeType = 'audio/mp4'; } start() { this.state = 'recording'; this.at = clock.now; } stop() { this.state = 'inactive'; const n = Math.round((clock.now - this.at) * 6); setTimeout(() => { if (this.ondataavailable) this.ondataavailable({ data: new Blob([new Uint8Array(n)]) }); if (this.onstop) this.onstop(); }, 20); } };
let sound = null;   // rec.js 가 듣는 소리: (끝나는 때, 길이) → Float32Array
G.AudioContext = class { constructor() { this.state = 'running'; this.sampleRate = 16000; this.t0 = clock.now; } get currentTime() { return (clock.now - this.t0) / 1000; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } createMediaStreamSource() { return { connect() { }, disconnect() { } }; } createAnalyser() { return { fftSize: 0, getFloatTimeDomainData: (b) => { if (sound) b.set(sound(clock.now, b.length)); else b.fill(0.3); } }; } };

// 페이지를 연다(다시 열면 같은 폰 · 같은 저장소에 새 페이지). 잠든 페이지의 시계(타이머)는 남지 않는다
function open(o) {
  o = o || {};
  for (const k in listeners) delete listeners[k];
  clock.map.clear(); hid = !!o.hidden; gum = 0;
  delete require.cache[require.resolve(REC)]; delete require.cache[require.resolve(NAT)];
  G.NG = {}; delete G.NGNative; delete G.NGNativeHost;
  if (o.native !== false) {
    P = fakePhone(G, Object.assign({ clock: false }, o.phone));
    G.NGNativeHost = { postMessage: (s) => P.handle(JSON.parse(s)), onmessage: null };
    P.reply = (m) => { const h = G.NGNativeHost; if (h && h.onmessage) h.onmessage({ data: JSON.stringify(m) }); };
    (0, eval)(BRIDGE.replace(/__OS__/g, P.d.os));
    G.setInterval(() => P.tick(), 200);
  }
  require(REC); const web = G.NG.Rec; require(NAT);
  X = { Rec: G.NG.Rec, web, alerts: [], states: 0 };
  return X;
}
// app.js 흉내: 수업(ss), 저장소에 들어간 구간(rows), 잃었다고 센 것(lost), 켠 뒤 첫 소리까지 비어 있던 시간(gaps), 다 받아 지운 수업(dones). save 로 저장이 되고 안 되고를 정한다
const mkApp = () => ({ ss: {}, rows: [], lost: [], gaps: [], dones: [], calls: 0, save: 'ok', room: true, wait: [],
  add(id, p) { return (this.ss[id] = Object.assign({ id, status: 'live', startAt: clock.now, planMin: 50, ok: true, rec: true }, p)); },
  end(s) { return s.startAt + (s.planMin + (s.softMin || 0)) * 60000; },   // softMin · softAt: 앱이 저절로 늘린 분과 늘린 때
  job(rid) { const s = this.ss[rid]; if (this.blind) return undefined; if (!s || !s.ok) return null; const live = s.status === 'live' && !s.endAt; return { live, want: s.rec !== false, pos: s.recN || null, plan: live && s.autoEnd !== false ? this.end(s) : 0, base: s.startAt + s.planMin * 60000, soft: s.softAt || 0, end: (live ? (s.autoEnd === false ? 0 : this.end(s)) : s.endAt) + (live && s.autoEnd === false ? 0 : 60000), segSec: 180, firstSec: 30, room: this.room }; },
  put(rid, blob, info) {
    this.calls++; const row = { rid, blob, i: info, at: clock.now }, s = this.ss[rid];
    const done = () => { if (!this.ss[rid]) return false; this.rows.push(row); s.recN = G.NG.RecN.note(s.recN, info); return true; };
    if (this.save === 'ok') return Promise.resolve(done()); if (this.save === 'no') return Promise.resolve(false);
    return new Promise((r) => { this.wait.push(() => r(done())); });   // 'hang': 저장이 될 때까지 기다린다
  },
  host() { return { job: (r) => this.job(r), put: (r, b, i) => this.put(r, b, i), gap: (r, ms) => { this.gaps.push(ms); }, done: (r) => { this.dones.push(r); }, seen: (l) => { this.seen = l; }, lose: (r, x) => { this.lost.push(x); const s = this.ss[r]; if (s) s.recN = { off: x.o + x.len, end: x.at + x.ms, t0: x.t0, from: x.from }; } }; } });
const startOpt = (app, id, p) => { const s = app.ss[id], x = X; return Object.assign({ rid: id, segSec: 180, firstSec: 30, startAt: s.startAt, endAt: app.end(s), until: app.end(s) + 1200000, cont: false, over: false, onBlob: (b, i) => app.put(id, b, i), onState: () => { x.states++; }, onAlert: (k) => { x.alerts.push(k); } }, p); };
function fresh(o) { for (const k in store) delete store[k]; clock.now = T0; sound = null; const app = mkApp(); open(o); return app; }
async function begin(o, p) { const app = fresh(o); app.add('a1', p); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), true); return app; }
// 페이지가 잠든 동안: 타이머는 돌지 않고 시각만 간다. 깨어나면 밀린 타이머가 한 번씩 돈다
async function asleep(ms) { hid = true; fire('visibilitychange'); await flush(); clock.now += ms; hid = false; P.tick(); fire('visibilitychange'); await flush(); }
// 화면이 꺼진 채 타이머가 1분에 한 번만 도는 페이지(폰이 아끼느라 늦춘다): 그때 밀린 타이머가 한 번씩 돌고, 폰의 답은 바로 온다
async function drowsy(min, until) {
  if (!hid) { hid = true; fire('visibilitychange'); await flush(); }
  for (let i = 0; i < min && !(until && until()); i++) {
    clock.now += 59000; P.tick(); for (const t of [...clock.map.values()].filter((x) => x.at <= clock.now)) { if (t.every) t.at = clock.now + 59500; else clock.map.delete(t.id); t.f(); await flush(); }
    await adv(1000);
  }
}
const secs = (app) => app.rows.map((r) => Math.round(r.i.ms / 1000)), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' ≉ ' + b);
// 보낸 구간들이 겹치지도 비지도 않는가: from 부터 to 까지
function joined(app, rid, from, to) { let at = from; app.rows.filter((r) => r.rid === rid).forEach((r) => { assert.strictEqual(r.i.o, at, '구간이 이어지지 않는다'); at = r.i.o + r.i.len; }); if (to != null) assert.strictEqual(at, to, '끝까지 받지 않았다'); return at; }

const tests = [], test = (name, f) => tests.push([name, f]);
const NT = () => G.NG.RecN._t;

// ---------- 계산 ----------
test('NGNative 가 없으면 rec.js 를 그대로 둔다', () => {
  open({ native: false });
  assert.strictEqual(X.Rec, X.web); assert.strictEqual(X.Rec.native, undefined); assert.strictEqual(G.NG.F.recnative, G.NG.F.rec);
});
test('표시(marks) ↔ 시각: 끊긴 자리의 앞뒤, 폰이 맞춘 표시, 시계가 앞뒤로 뛴 자리', () => {
  open({ native: false }); const t = NT(), m = t.marksOf([{ o: 160000, t: 50000, k: 'back' }, { o: 0, t: 1000, k: 'start' }, { o: 160000, t: 40000, k: 'sync' }, { o: 320000, t: 60010, k: 'sync' }, null, { o: -1, t: 5 }]);
  assert.deepStrictEqual(m, [{ o: 0, t: 1000, k: 'start' }, { o: 160000, t: 50000, k: 'back' }, { o: 320000, t: 60010, k: 'sync' }]);
  assert.strictEqual(t.tOf(m, 0), 1000); assert.strictEqual(t.tOf(m, 16000), 2000); near(t.tOf(m, 159999), 11000, 0.1); assert.strictEqual(t.tOf(m, 160000), 50000); assert.strictEqual(t.tOf(m, 320000), 60010); assert.strictEqual(t.tOf(m, 336000), 61010);
  near(t.tEnd(m, 160000), 11000, 1e-6, '끊기기 직전의 끝'); near(t.tEnd(m, 176000), 51000, 1e-6);
  assert.strictEqual(t.oOf(m, 0), 0); assert.strictEqual(t.oOf(m, 2000), 16000); assert.strictEqual(t.oOf(m, 30000), 160000, '끊겨 있던 때 → 다시 이어진 첫 샘플'); assert.strictEqual(t.oOf(m, 51000), 176000); assert.strictEqual(t.oOf(m, 61010), 336000); assert.strictEqual(t.oOf([], 5), 0);
  for (const o of [0, 1, 777, 159999, 160000, 200001, 320000, 999999]) assert.strictEqual(t.oOf(m, t.tOf(m, o)), o);
  assert.deepStrictEqual(t.gapsOf(m, 0).map((x) => [x.o, Math.round(x.ms), Math.round(x.t)]), [[160000, 39000, 11000]]); near(t.gapSum(m, 160000), 39000, 1, '이어진 자리에서 켠 것이 아니면 그 앞의 공백도 센다'); assert.strictEqual(t.gapSum(m, 160001), 0);
  const s = t.marksOf([{ o: 0, t: 1000, k: 'start' }, { o: 16000, t: 60000, k: 'start' }]);
  assert.strictEqual(t.gapSum(s, 16000), 0, '일부러 껐다 켠 자리는 공백이 아니다'); near(t.gapSum(s, 0), 58000, 1, '켜 둔 채 죽었다 살아난 것은 공백이다'); near(t.gapSum(s, 0, 22000), 20000, 1, '수업이 끝난 때까지만'); assert.strictEqual(t.gapSum(s, 0, 1500), 0);
  assert.deepStrictEqual(t.spanOf(m, 144000, 176000), { at: 10000, ms: 41000, mutedMs: 39000 });
});
test('자르기: 첫 구간 30초, 그 뒤 3분, 다 차기 전에는 넘기지 않는다', () => {
  open({ native: false }); const t = NT(), q = (p) => Object.assign({ marks: [{ o: 0, t: 1e6, k: 'start' }], total: 0, off: 0, from: 0, firstMs: 30000, segMs: 180000, limit: 0, hard: false, done: false, broke: false }, p), S = 16000;
  assert.strictEqual(t.nextPiece(q({ total: 30 * S - 1 })), null);
  assert.deepStrictEqual(t.nextPiece(q({ total: 30 * S })), { o: 0, end: 30 * S, first: true, why: 'seg', skip: false });
  assert.deepStrictEqual(t.nextPiece(q({ total: 400 * S, off: 30 * S })), { o: 30 * S, end: 210 * S, first: false, why: 'seg', skip: false });
  assert.strictEqual(t.nextPiece(q({ total: 400 * S, off: 390 * S })), null);
  assert.deepStrictEqual([t.nextPiece(q({ total: 400 * S, off: 390 * S, done: true })).end, t.nextPiece(q({ total: 400 * S, off: 390 * S, done: true })).why], [400 * S, 'end']);
  assert.strictEqual(t.nextPiece(q({ total: 390 * S + 7000, off: 390 * S, done: true })).skip, true, '0.5초가 안 되는 끝토막은 넘기지 않는다');
  assert.strictEqual(t.nextPiece(q({ total: 30 * S, firstMs: 0 })), null, 'firstSec 0 이면 첫 구간도 3분이다');
  assert.deepStrictEqual(t.pieces(q({ total: 1000 * S })), { n: 6, at: 930 * S });
  assert.strictEqual(t.nextPiece(q({ marks: [], total: 5 * S })), null, '첫 소리의 시각을 모르면 자르지 않는다');
});
test('자르기: 3초 넘게 끊긴 자리에서 나누고, 짧게 끊긴 것은 mutedMs 로 말한다', () => {
  open({ native: false }); const t = NT(), S = 16000, q = (marks, p) => Object.assign({ marks, total: 0, off: 0, from: 0, firstMs: 0, segMs: 180000, limit: 0, hard: false, done: false, broke: false }, p);
  const long = [{ o: 0, t: 1e6, k: 'start' }, { o: 100 * S, t: 1e6 + 140000, k: 'back' }], short = [{ o: 0, t: 1e6, k: 'start' }, { o: 100 * S, t: 1e6 + 102000, k: 'back' }];
  assert.deepStrictEqual(t.nextPiece(q(long, { total: 300 * S })), { o: 0, end: 100 * S, first: false, why: 'cut', skip: false }); assert.deepStrictEqual(t.spanOf(long, 0, 100 * S), { at: 1e6, ms: 100000, mutedMs: 0 });
  const p = t.nextPiece(q(short, { total: 300 * S })); assert.strictEqual(p.end, 178 * S, '벽시계로 3분'); assert.deepStrictEqual(t.spanOf(short, 0, p.end), { at: 1e6, ms: 180000, mutedMs: 2000 });
  assert.strictEqual(t.nextPiece(q([{ o: 0, t: 1e6, k: 'start' }, { o: S, t: 1e6 + 90000, k: 'back' }], { total: 300 * S })).skip, true, '끊기기 전의 1초짜리 토막은 넘기지 않는다(rec.js 와 같다)');
  assert.strictEqual(t.nextPiece(q(long.slice(0, 1), { total: 100 * S })), null); assert.deepStrictEqual(t.nextPiece(q(long.slice(0, 1), { total: 100 * S, broke: true })).why, 'cut', '지금 끊겨 있으면 거기까지 먼저 넘긴다');
  // 죽었다 살아난 자리(켬): 다시 첫 구간 30초로 시작한다
  const back = [{ o: 0, t: 1e6, k: 'start' }, { o: 100 * S, t: 1e6 + 140000, k: 'start' }]; assert.deepStrictEqual(t.nextPiece(q(back, { total: 300 * S, off: 100 * S, firstMs: 30000 })), { o: 100 * S, end: 130 * S, first: true, why: 'seg', skip: false });
  // 폰 시계가 앞뒤로 크게 바뀌어도 구간이 끝없이 길거나 0 이 되지 않는다
  for (const d of [-86400000, 86400000]) { const w = [{ o: 0, t: 1e6, k: 'start' }, { o: 50 * S, t: 1e6 + 50000 + d, k: 'sync' }]; let off = 0; for (let i = 0; i < 5; i++) { const x = t.nextPiece(q(w, { total: 2000 * S, off })); assert.ok(x && x.end > off && x.end - off <= 180 * S && x.end - off >= 1.5 * S, d + ' ' + JSON.stringify(x)); off = x.end; } }
});
test('자르기: 예정 종료 1분 뒤의 소리는 정해질 때까지 두고, 끝난 수업이면 거기서 자른다', () => {
  open({ native: false }); const t = NT(), S = 16000, q = (p) => Object.assign({ marks: [{ o: 0, t: 1e6, k: 'start' }], total: 1000 * S, off: 390 * S, from: 0, firstMs: 30000, segMs: 180000, limit: 1e6 + 500000, hard: false, done: false, broke: false }, p);
  assert.strictEqual(t.nextPiece(q()), null); assert.strictEqual(t.nextPiece(q({ limit: 0 })).end, 570 * S); assert.strictEqual(t.nextPiece(q({ limit: 1e6 + 800000 })).end, 570 * S, '연장됐다');
  assert.deepStrictEqual(t.nextPiece(q({ hard: true })), { o: 390 * S, end: 500 * S, first: false, why: 'end', skip: false }); assert.strictEqual(t.nextPiece(q({ hard: true, off: 500 * S })), null, '그 뒤의 소리는 버린다');
});
test('WAV 머리말: 16비트 · 16,000Hz · 한 채널', () => {
  open({ native: false }); const v = new DataView(NT().wavHead(1000)), s = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  assert.deepStrictEqual([v.byteLength, s(0), s(8), s(36), v.getUint32(4, true), v.getUint32(24, true), v.getUint16(22, true), v.getUint16(34, true), v.getUint32(40, true)], [44, 'RIFF', 'WAVE', 'data', 2036, 16000, 1, 16, 2000]);
});

// ---------- 통계: 같은 소리를 rec.js 가 들은 것과 견준다 ----------
test('구간 통계가 rec.js 와 같은 뜻이다(같은 소리 · 같은 구간)', async () => {
  for (const kind of ['talk', 'quiet', 'noise', 'clip', 'dead']) {
    // (1) 설치형: 폰이 녹음하고 페이지가 구간으로 받는다
    const app = await begin({ phone: { scene: kind, warm: 0 } }); await adv(215000);
    assert.deepStrictEqual(secs(app), [30, 180], kind); const a = app.rows[1].i;
    // (2) 웹: 진짜 rec.js 가 같은 시각의 같은 소리를 듣는다. 폰의 소리는 시각마다 정해져 있다
    //     토막(0.25초)의 경계가 다르면 같은 소리도 값이 조금 다르다. 한 번 돌려 rec.js 가 재는 때를 알아낸 뒤 경계를 맞춰 다시 돌린다
    const src = P, t1 = a.at - a.o / 16; let at0 = 0, b = null;
    const web = async (from) => {
      clock.map.clear(); at0 = 0; const rows = [];
      sound = (t, n) => { at0 = at0 || t; const end = Math.round((t - t1) * 16), w = src.pcm('a1', Math.max(0, end - n), Math.max(0, Math.min(n, end))), f = new Float32Array(n); for (let i = 0; i < w.length; i++) f[n - w.length + i] = w[i] / 32768; return f; };
      delete require.cache[require.resolve(REC)]; G.NG = {}; delete G.NGNative; require(REC); clock.now = from;
      await run(G.NG.Rec.start({ segSec: 180, firstSec: 30, onBlob: (x, i) => { rows.push(i); } })); await adv(214000); sound = null; return rows[1];
    };
    await web(t1); b = await web(t1 + 250 - (at0 - t1) % 250); assert.ok(b, 'rec.js 의 두 번째 구간'); assert.strictEqual((at0 - t1) % 250, 0);
    near(a.ms, b.ms, 60, 'ms'); near(a.n, b.n, 2, kind + ' n'); near(a.peak, b.peak, 1e-4, kind + ' peak');
    for (const k of ['rms95', 'rms50', 'floor', 'act', 'clip']) near(a[k], b[k], 0.01 * b[k] + 1e-6, kind + ' ' + k);
    assert.strictEqual(a.metered, true); assert.strictEqual(b.metered, true); assert.strictEqual(a.hiddenMs, 0); assert.strictEqual(a.mutedMs, 0); assert.strictEqual(a.raw, true); assert.strictEqual(a.label, '폰 마이크');
    assert.deepStrictEqual(Object.keys(b).filter((k) => !(k in a)), [], 'rec.js 가 주는 값은 모두 있다');
  }
});
test('통계는 여러 번에 나눠 넣어도 같다', () => {
  open({ native: false }); const T = X.Rec._t, n = 40000, w = new Int16Array(n); for (let i = 0; i < n; i++) w[i] = Math.round(20000 * Math.sin(i * 0.05) * Math.sin(i / 9000));
  const out = (cuts) => { const m = NT().gauge(T); let a = 0; cuts.concat([n]).forEach((c) => { m.add(w.subarray(a, c)); a = c; }); return JSON.stringify(T.segOut(m.end(), 2500)); };
  assert.strictEqual(out([]), out([1, 3999, 4000, 4001, 17777])); const e = NT().gauge(T); e.add(w.subarray(0, 100)); assert.strictEqual(e.end().n, 1, '그것뿐인 짧은 토막은 잰다'); const f = NT().gauge(T); f.add(w.subarray(0, 4100)); assert.strictEqual(f.end().n, 1, '끝에 남은 짧은 토막은 재지 않는다');
});

// ---------- 흐름 ----------
test('켜기 → 구간 → 끄기: 겹치지도 비지도 않고, 시각은 진짜 시각, 저장된 뒤에만 폰에서 지운다', async () => {
  const app = await begin({ phone: { drift: 40 } }), R = X.Rec, s = app.ss.a1; assert.strictEqual(R.native, true); assert.strictEqual(gum, 0, '웹은 마이크를 열지 않는다');
  await adv(1500); assert.strictEqual(R.isOn(), true); assert.strictEqual(R.label(), '폰 마이크'); near(R.startedAt(), P.rec('a1').marks[0].t, 1); assert.deepStrictEqual([R.segment().n, R.segment().len], [1, 30000]);
  await adv(400000);
  assert.deepStrictEqual(secs(app), [30, 180, 180]); assert.deepStrictEqual([R.segment().n, R.segment().len], [4, 180000]); near(app.rows[1].i.at, R.startedAt() + 30000, 5);
  assert.ok(app.rows.every((r) => r.blob.type === 'audio/mp4' && r.blob.size > 2000));
  P.calls('free').forEach((f) => { const saved = app.rows.filter((r) => r.at <= f.t).reduce((a, r) => Math.max(a, r.i.o + r.i.len), 0); assert.ok(f.a.off <= saved, '저장하지 않은 소리를 지우라고 했다'); });
  const p = R.stop(s); assert.strictEqual(R.isOn(), false, '바로 꺼진 것으로 보인다'); s.endAt = clock.now; s.status = 'draft'; await run(p); await adv(3000);
  const end = joined(app, 'a1', 0); near(end / 16000, 401.4, 0.5); assert.strictEqual(P.rec('a1'), null, '다 받은 수업의 소리는 폰에서 지운다'); assert.strictEqual(R.gapMs(), 0); assert.strictEqual(R.left('a1'), 0);
  assert.ok(P.calls('read').every((c) => c.a.len <= 480000)); assert.strictEqual(P.bug, undefined, P.bug);
});
test('끊김: 이유를 말하고, 그 앞까지 먼저 넘기고, 공백을 센다. 사람 손이 필요할 때만 누르라고 한다', async () => {
  const app = await begin(), R = X.Rec; await adv(60000);
  P.cut('call'); await adv(1000); assert.strictEqual(R.cutText(), '', '막 끊긴 참'); await adv(3500);
  assert.strictEqual(R.cutText(), '통화 중이라 녹음이 멈췄습니다. 통화가 끝나면 이어집니다.'); assert.deepStrictEqual(X.alerts.filter((k) => k !== 'speech'), ['lost']); assert.strictEqual(R.needTap(), false);
  assert.deepStrictEqual(secs(app), [30, 30], '끊긴 데까지 먼저 받아쓴다'); assert.strictEqual(R.level(), 0); assert.strictEqual(R.levelInfo().dead, true); near(R.gapMs(), 4500, 1200);
  await adv(35000); assert.strictEqual(R.needTap(), false); P.back(); await adv(1500); assert.strictEqual(R.cutText(), ''); assert.ok(X.alerts.includes('back')); near(R.gapMs(), 39500, 1300);
  await adv(200000); assert.deepStrictEqual(secs(app), [30, 30, 180]); joined(app, 'a1', 0); assert.strictEqual(app.rows[2].i.mutedMs, 0); near(app.rows[2].i.at, T0 + 99500, 1500, '끊긴 뒤의 구간은 이어진 때부터');
  P.cut('busy'); await adv(5000); assert.strictEqual(R.needTap(), false); await adv(13000); assert.strictEqual(R.needTap(), true); assert.ok(X.alerts.includes('needtap')); assert.ok(/다른 앱/.test(R.cutText()));
  P.back(); await adv(1500); assert.strictEqual(R.needTap(), false);
  P.set('perm', 'no'); P.cut('perm'); await adv(5000); assert.strictEqual(R.needTap(), true); assert.strictEqual(R.cutCode(), 'perm'); assert.ok(/마이크 사용이 꺼져/.test(R.cutText()));
});
test('끊김: 이 앱의 허용은 켜져 있는데 막혔으면 폰 전체의 마이크 스위치나 배터리 제한이고, 저장 공간이 모자란 것은 누르라고 하지 않는다', async () => {
  let app = await begin(), R = X.Rec; await adv(20000); P.cut('perm'); await adv(5000); assert.strictEqual(R.cutCode(), 'sw'); assert.ok(/폰 전체의 마이크/.test(R.cutText())); await adv(30000); assert.strictEqual(R.needTap(), false); assert.ok(!X.alerts.includes('needtap')); assert.strictEqual(R.limited(), false);
  P.back(); await adv(1500); assert.strictEqual(R.cutCode(), ''); P.set('bat', 'limited'); P.cut('perm'); await adv(5000); assert.strictEqual(R.cutCode(), 'bat'); assert.ok(/배터리 사용을 제한/.test(R.cutText())); assert.strictEqual(R.needTap(), true); assert.strictEqual(R.limited(), true);
  P.set('bat', 'ok'); P.back(); await adv(1500); const n = P.calls('start').length; P.cut('disk'); await adv(40000); assert.strictEqual(R.cutCode(), 'disk'); assert.ok(/저장 공간이 모자라/.test(R.cutText())); assert.strictEqual(R.needTap(), false); assert.strictEqual(P.calls('start').length, n, '저장 공간은 다시 잡아서 될 일이 아니다'); assert.ok(app);
  app = fresh(); P.set('room', false); app.add('a1'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), false); assert.strictEqual(X.Rec.errCode(), 'disk'); assert.ok(/저장 공간이 모자라/.test(X.Rec.error()));
});
test('끊기지 않았는데 빈 소리만 들어온다: 줄을 누르면 폰에 마이크를 닫았다가 다시 열게 한다', async () => {
  await begin({ phone: { scene: 'dead' } }); const R = X.Rec; await adv(14000); assert.strictEqual(R.levelInfo().dead, true); assert.strictEqual(R.cutCode(), ''); P.set('dud', 'talk'); const n = P.calls('start').length; R.heal(false); await adv(2500); assert.strictEqual(P.calls('start').length, n, '누르기 전에는 그대로 둔다');
  R.heal(true); await adv(4000); const c = P.calls('start').slice(n); assert.strictEqual(c.length, 1); assert.strictEqual(c[0].a.again, true); assert.strictEqual(R.levelInfo().dead, false); assert.strictEqual(R.levelInfo().speech, true); assert.ok(X.alerts.includes('sound'));
  P.cut('busy'); await adv(20000); const k = P.calls('start').pop(); assert.strictEqual(k.a.again, undefined, '끊겨 있을 때는 그냥 다시 켠다');
});
test('다 받아 지운 녹음의 번호를 폰이 계속 말해도 새 녹음으로 보지 않는다', async () => {
  const app = await begin({ phone: { os: 'ios' } }); P.set('holdRid', true); await adv(40000); const s = app.ss.a1; s.endAt = clock.now; const p = X.Rec.stop(s); s.status = 'draft'; await run(p); await adv(3000); assert.strictEqual(P.rec('a1'), null); assert.deepStrictEqual(app.dones, ['a1']); assert.strictEqual(P.state().rid, 'a1');
  const n = P.calls('drop').length; await adv(700000); await run(X.Rec.sweep()); assert.strictEqual(P.calls('drop').length, n, '없는 녹음을 또 지우지 않는다'); assert.deepStrictEqual(app.dones, ['a1']); assert.strictEqual(X.Rec.has('a1'), false);
  open(); await run(X.Rec.host(app.host())); await adv(5000); assert.strictEqual(P.calls('drop').length, 0); assert.deepStrictEqual(app.dones, ['a1']);
});
test('잠든 사이에 만든 소식이 깨어난 뒤에 와도 지금 난 소리로 보지 않는다. 녹음이 꺼진 폰은 끈 때의 시각을 그대로 답해도 되묻기를 되풀이하지 않는다', async () => {
  const app = await begin(), R = X.Rec; await adv(35000); const old = P.state(), last = R._n.st.spAt; assert.ok(old.rms > 0.0178 || last > 0); P.scene('quiet', 1000); await asleep(20 * 60000); const n = P.calls('state').length;
  for (let i = 0; i < 5; i++) P.reply({ ev: 'state', d: old }); await adv(3000); assert.ok(R._n.st.spAt < clock.now - 19 * 60000, '말소리가 방금 있었던 것으로 보지 않는다 ' + (clock.now - R._n.st.spAt)); assert.strictEqual(R._n.st.S.total > old.total, true); assert.ok(P.calls('state').length - n < 12);
  // 녹음이 꺼진 뒤의 답: now 가 끈 때에 머물러 있다
  const s = app.ss.a1; s.endAt = clock.now; await run(R.stop(s)); const real = P.state; await adv(60000); const still = Object.assign({}, real(), { on: false, rid: '', now: clock.now - 50000 }), h = P.handle; let asks = 0;
  P.handle = (m) => { if (m.m !== 'state') return h(m); asks++; G.setTimeout(() => P.reply({ id: m.id, r: still }), 5); }; await run(R._n.state()); await adv(5000); assert.ok(asks <= 2, '묻기 ' + asks); P.reply({ ev: 'state', d: still }); await adv(5000); assert.ok(asks <= 4, '묻기 ' + asks);
});
test('화면이 보이는데 이어지지 않으면 스스로 다시 잡게 한다', async () => {
  await begin(); await adv(20000); P.cut('err', 0, 0, true); await adv(4000); assert.strictEqual(X.Rec.cutCode(), 'err'); await adv(6000); assert.strictEqual(X.Rec.cutCode(), ''); assert.strictEqual(P.calls('start').length, 2); assert.strictEqual(P.rec('a1').marks.length, 2, '새 녹음이 되지 않고 이어 붙었다');
});
test('저장하지 못하면 지우지 않는다. 저장이 되면 이어서 받는다', async () => {
  const app = await begin(), R = X.Rec; app.save = 'no'; await adv(240000);
  assert.strictEqual(app.rows.length, 0); assert.strictEqual(P.calls('free').length, 0); assert.ok(app.calls > 2, '다시 해 본다'); assert.strictEqual(R.left('a1'), 2, '화면에는 기다리는 구간으로 보인다'); assert.strictEqual(P.rec('a1').kept, 0);
  app.save = 'ok'; await adv(45000); assert.deepStrictEqual(secs(app), [30, 180]); joined(app, 'a1', 0); assert.ok(P.calls('free').length >= 1);
});
test('저장이 멈춰 있는 동안에는 다음 구간을 받지 않는다(한 번에 하나)', async () => {
  const app = await begin(); app.save = 'hang'; await adv(500000); assert.strictEqual(app.calls, 1); assert.strictEqual(P.calls('free').length, 0); assert.strictEqual(P.calls('pack').length, 1);
  app.save = 'ok'; app.wait.splice(0).forEach((f) => f()); await adv(4000); assert.deepStrictEqual(secs(app), [30, 180, 180]); joined(app, 'a1', 0);
});
test('저장한 뒤 지우라고 하기 전에 페이지가 죽어도 같은 구간을 두 번 받지 않는다', async () => {
  const app = await begin(); P.fail('free', 'err'); await adv(215000); assert.deepStrictEqual(secs(app), [30, 180]); assert.strictEqual(P.rec('a1').kept, 0, '폰에는 아직 다 있다');
  await adv(5000); P.fail('free', ''); const t = clock.now; open(); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1', { cont: true }))), true);
  assert.strictEqual(P.calls('start').length, 0, '돌고 있는 녹음에 이어 붙는다'); await adv(200000); assert.deepStrictEqual(secs(app), [30, 180, 180]); joined(app, 'a1', 0); near(X.Rec.startedAt(), P.rec('a1').marks[0].t, 1, '녹음 시계는 처음 켠 때부터'); assert.ok(clock.now > t); assert.strictEqual(X.Rec.gapMs(), 0);
});
test('폰의 녹음이 새로 만들어졌으면(앱을 다시 깔았다) 적어 둔 시각 뒤부터 받는다', async () => {
  const app = await begin(); await adv(100000); assert.strictEqual(app.rows.length, 1); delete P.d.recs.a1; P.d.cur = ''; P.save(); await adv(2000);
  assert.strictEqual(X.Rec.isOn(), false); assert.ok(X.Rec.error(), '녹음기가 사라진 것을 알린다'); const n = app.rows.length; assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1', { cont: true }))), true);
  open(); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true }))); await adv(40000); assert.ok(app.rows.length > n); assert.strictEqual(app.rows[n].i.o, 0); assert.ok(app.rows[n].i.at > T0 + 100000);
});
test('40분 잠들었다 깨어나기: 밀린 구간을 차례대로 다 받고 나서야 수업 시계가 정한다', async () => {
  const app = await begin(), R = X.Rec; await adv(35000); assert.deepStrictEqual([R.syncing('a1'), R.syncing()], [false, false]); await asleep(40 * 60000);
  assert.strictEqual(R.syncing('a1'), true, '낡은 상태로 정하지 않는다'); assert.strictEqual(R.syncing(), true, '수업 번호를 주지 않으면 지금 수업이다'); assert.strictEqual(gum, 0); await adv(300); assert.strictEqual(R.syncing('a1'), true); assert.ok(R.left('a1') >= 4, '남은 구간 수가 보인다 ' + R.left('a1'));
  await adv(20000); assert.strictEqual(R.syncing('a1'), false); assert.strictEqual(R.left('a1'), 0); assert.deepStrictEqual(secs(app), [30].concat(Array(13).fill(180))); joined(app, 'a1', 0); app.rows.reduce((a, r) => { assert.ok(r.i.at > a); return r.i.at; }, 0);
  near(clock.now - R.heard(), 5000, 5000, '방금까지 말소리가 있었다'); assert.strictEqual(R.gapMs(), 0);
});
test('깨어났을 때 조용하면(음악만 있어도) 말소리가 이어지는 것으로 보지 않는다', async () => {
  for (const kind of ['quiet', 'noise']) {
    const app = await begin(), R = X.Rec; await adv(35000); P.scene(kind, 45 * 60000); await asleep(60 * 60000); await adv(30000); assert.strictEqual(R.syncing('a1'), false, kind);
    assert.ok(R.heard() > 0 && clock.now - R.heard() > 120000, kind + ' ' + (clock.now - R.heard()));
    // 예정 종료 1분 뒤(51분)를 넘는 소리는 넘기지 않고, 끝내면 거기서 자른다
    const s = app.ss.a1, top = app.rows.reduce((a, r) => Math.max(a, r.i.at + r.i.ms), 0); assert.ok(top <= s.startAt + 51 * 60000 + 200); s.endAt = app.end(s); await run(R.stop(s)); s.status = 'draft'; await adv(5000);
    const end = app.rows.reduce((a, r) => Math.max(a, r.i.at + r.i.ms), 0); near(end, s.endAt + 60000, 200); joined(app, 'a1', 0); assert.strictEqual(P.rec('a1'), null);
  }
});
// 끝난 때 찾기: 0.25초 토막들의 소리 크기에서 말소리를 고르고, 예정 종료 뒤로 3분 넘게 끊긴 첫 자리를 찾는다
test('말소리 고르기: 한두 번 난 큰 소리는 말이 아니고, 작게 녹음되는 말과 음악 위의 말도 가린다', () => {
  open({ native: false }); const t = NT(), pct = X.Rec._t.pct, talk = (x, lv) => t.talkOf(x, t.loudTh(x, lv, pct), 0.8 * lv), w = (n, f) => Array.from({ length: n }, (_, i) => f(i)), first = (l) => (l.length ? [l[0], l[l.length - 1]] : null);
  const say = (i, a, b, v, bg) => (i >= a && i < b ? (i % 7 === 6 ? v * 0.2 : v * (0.8 + 0.2 * Math.sin(i * 2))) : bg);   // 말: 1.5초쯤마다 작아지는 때가 있다
  assert.deepStrictEqual(talk(w(400, (i) => (i % 60 === 0 ? 0.6 : 0.002)), 0.1), [], '15초마다 역기 떨어지는 소리'); assert.deepStrictEqual(talk(w(400, (i) => (i === 100 || i === 101 ? 0.8 : 0.002)), 0.1), []);
  assert.deepStrictEqual(first(talk(w(400, (i) => say(i, 100, 140, 0.09, 0.002)), 0.1)), [108, 138], '2초 넘게 말한 자리부터 말이 끝난 자리까지');
  assert.deepStrictEqual(talk(w(400, (i) => say(i, 100, 140, 0.009, 0.001)), 0.1), [], '크게 녹음되던 수업에서 멀리서 들리는 작은 소리'); assert.deepStrictEqual(first(talk(w(400, (i) => say(i, 100, 140, 0.009, 0.001)), 0.009)), [108, 138], '늘 작게 녹음되던 수업의 말');
  const music = (i) => 0.025 + 0.006 * Math.sin(i); assert.deepStrictEqual(talk(w(4000, music), 0.1), [], '음악만'); const on = first(talk(w(4000, (i) => Math.max(music(i), say(i, 2000, 2100, 0.09, 0))), 0.1)); near(on[0], 2009, 3, '음악 위의 말'); near(on[1], 2098, 2);
  // 절 30초 · 후렴 30초 · 쉬는 대목 10초인 노래. 후렴이 절보다 몇 dB 커도 말로 세지 않는다
  for (const db of [0, 4, 6, 9]) assert.deepStrictEqual(talk(w(4800, (i) => { const u = (i / 4) % 70; return 0.02 * (u < 30 ? 1 : u < 60 ? Math.pow(10, db / 20) : 0.5) * (0.92 + 0.08 * Math.sin(i * 1.7)); }), 0.1), [], '후렴 +' + db + 'dB');
  // 박자가 있는 음악: 1초마다 작아지는 틈이 있어 틈만 보면 말 같지만, 늘 깔린 소리의 두 배가 되지 않는다. 그 위의 말은 센다
  const beat = (i) => (i % 4 === 3 ? 0.0145 : 0.026); assert.deepStrictEqual(talk(w(4000, beat), 0.1), [], '박자마다 작아지는 음악'); const ov = first(talk(w(4000, (i) => Math.hypot(beat(i), say(i, 2000, 2100, 0.06, 0))), 0.1)); assert.ok(ov, '박자 있는 음악 위의 말'); near(ov[0], 2009, 12); near(ov[1], 2098, 8);
  // 음악이 말소리보다 2dB 작을 뿐이라 말 사이의 틈이 음악에 묻힌다. 그래도 말은 센다(세지 않으면 이어지는 수업을 끝낸다). 음악만 남으면 세지 않는다
  const loud = (i) => 0.08 * (0.92 + 0.08 * Math.sin(i * 1.7)), over = first(talk(w(4000, (i) => Math.hypot(loud(i), say(i, 2000, 2100, 0.1, 0))), 0.128)); assert.ok(over, '큰 음악 위의 말'); near(over[0], 2009, 12); near(over[1], 2098, 8);
  assert.deepStrictEqual(first(talk(w(400, (i) => (i < 14 || i > 385 ? 0.07 : 0.002)), 0.1)), [7, 399], '들은 소리의 처음 앞과 끝 뒤는 모른다: 거기 붙은 말을 버리지 않는다');
  const l = []; t.loudOf(new Int16Array(9000).fill(3277), l); assert.strictEqual(l.length, 2); near(l[0], 0.1, 1e-4);
});
test('두 크기로 듣기: 큰 말이 이어지면 이어진 것, 작은 말까지 같은 데서 끝나면 끝난 것, 둘이 다르면 묻는다', () => {
  open({ native: false }); const t = NT(), pct = X.Rec._t.pct, M = 240, say = (i, v) => (i % 40 > 27 || i % 7 === 6 ? v * 0.05 : v * (0.75 + 0.25 * Math.sin(i * 2))), lv = 0.1;   // 말: 7초 말하고 3초 쉰다
  // 47분부터 65분까지. f(분) 말의 크기. 예정 종료는 50분. 답: 끝난 때 · 다시 들렸나 · 작은 말인가 · 끊기기 전의 마지막 말 · 다시 들린 때 · 마지막 말소리(분. 적은 것만 견준다)
  const j = (f, l, s, top) => { const w = Array.from({ length: 18 * M }, (_, i) => Math.max(0.0008, (s || say)(i, f(47 + i / M)))), o = t.overOf(w, l || lv, pct(w.slice(0, 3 * M), 0.95), pct, (i) => 47 * 60000 + (i + 1) * 250, 47 * 60000, 50 * 60000, 65 * 60000, false, top), m = (x) => (x ? x / 60000 : 0); return [m(o.over), !!o.more, !!o.low, m(o.said), m(o.next), m(o.last)]; };
  const is = (a, b, why) => { assert.deepStrictEqual([a[1], a[2]], [b[1], b[2]], why + ' ' + a); [0, 3, 4, 5].forEach((k) => { if (k in b) near(a[k], b[k], 0.25, why + ' ' + a); }); };
  is(j(() => 0.1), [0, false, false, 0, 0], '늘 같은 크기로 이어진다'); is(j(() => 0.07), [0, false, false, 0, 0], '3dB 작아졌어도 이어진 것이다'); is(j((m) => (m < 53 ? 0.1 : 0)), [53, false, false, 0, 0], '53분에 끝났다');
  is(j((m) => (m < 53 ? 0.1 : 0.012)), [53, false, false, 0, 0], '그 뒤는 18dB 작은 옆 사람의 말이다: 묻지 않는다'); is(j((m) => (m < 53 ? 0.1 : m < 58 ? 0 : 0.1)), [53, true, false, 53, 58], '5분 쉬었다가 같은 크기로 다시 들린다');
  is(j((m) => (m < 53 ? 0.1 : 0.033)), [53, true, true, 53, 53], '53분부터 10dB 작다: 멀어진 것인지 옆 사람인지 모른다'); is(j(() => 0.03), [50, true, true, 0, 50], '예정 종료 앞에서부터 10dB 작다'); is(j((m) => (m < 53 ? 0.1 : m < 53.7 ? 0.035 : 0)), [53.7, false, false, 0, 0], '작은 말이 1분 안에 끝났으면 묻지 않고 거기까지 담는다');
  // 거의 쉬지 않고 고르게 말하는 수업: 그 말을 늘 깔린 소리로 보아 작아진 말을 놓치지 않는다
  is(j((m) => (m < 53 ? 0.1 : 0.033), lv, (i, v) => (i % 20 > 16 ? 0 : v * (0.7 + 0.3 * Math.sin(i * 2)))), [53, true, true, 53, 53], '쉬지 않고 말하다가 53분부터 작다');
  // 53분에 끝나고, 말소리만큼 큰 음악이 쉼 없이 이어진다. 이 수업에서 더 크게 말한 구간이 있었으면 그 음악을 수업의 말로 보지 않고 묻는다
  const song = (i, v) => (v > 0.09 ? say(i, v) : v * (0.94 + 0.06 * Math.sin(i * 1.7))); is(j((m) => (m < 53 ? 0.1 : 0.086), lv, song), [0, false, false, 0, 0], '더 큰 구간을 모르면 이어진 것으로 본다'); is(j((m) => (m < 53 ? 0.1 : 0.086), lv, song, 0.15), [53, true, true, 53, 53], '묻는다');
  is(j(() => 0.1, lv, null, 0.3), [0, false, false, 0, 0], '더 큰 구간이 있어도 쉬어 가며 이어지는 말은 이어진 것이다');
  is(j((m) => (m < 64 ? 0.1 : 0.035)), [0, false, false, 0, 0, 65], '1분 전부터 작아진 말도 방금 들린 말이다');
  // 수업 내내 음악이 깔려 있다(박자마다 말소리의 4분의 1에서 절반 남짓을 오르내린다). 수업이 끝난 뒤에 남은 그 음악은 큰 말로도 작은 말로도 듣지 않는다
  is(j((m) => (m < 53 ? 0.1 : 0), lv, (i, v) => Math.max(i % 4 === 0 ? 0.055 : i % 4 === 2 ? 0.04 : 0.028, say(i, v))), [53, false, false, 0, 0], '늘 깔린 음악');
  // 마이크를 옷에 단 수업은 말소리가 아주 크다. 14dB 작아진 말이면 여느 수업의 말만큼 크다: 묻는다
  is(j((m) => (m < 53 ? 0.4 : 0.08), 0.4), [53, true, true, 53, 53], '크게 녹음되는 수업');
  // 예정 종료 앞에서부터 작게 말했으면 그 크기에 견주어 듣고, 그때 이미 조용했으면 그 조용함에 견주지 않는다(먼 데서 나는 소리까지 말로 듣게 된다)
  is(j((m) => (m < 50 ? 0.04 : 0.018)), [50, true, true, 0, 50], '작게 말하던 수업의 말이 더 작아졌다'); is(j((m) => (m < 50 ? 0 : 0.005)), [50, false, false, 0, 0], '끝 무렵에 이미 조용했다');
  // 아주 작게 녹음되는 수업(말소리가 0.005 안팎)도 그 크기로 듣는다
  is(j(() => 0.005, 0.005), [0, false, false, 0, 0], '작게 이어진다'); is(j((m) => (m < 53 ? 0.005 : 0), 0.005), [53, false, false, 0, 0], '작게 말하다 끝났다');
  // 구간을 받을 때마다 적는 것: 첫 30초와 짧은 토막은 빼고, 자리가 바뀌어도 이어지고, 40개까지만 둔다
  const note = G.NG.RecN.note, i = (o, len, v) => ({ o, len, at: 1000 + o / 16, ms: len / 16, t0: 9, from: 0, rms95: v }); let n = note(null, i(0, 480000, 0.3)); assert.deepStrictEqual(n, { off: 480000, end: 31000, t0: 9, from: 0 });
  n = note(n, i(480000, 2880000, 0.04321)); assert.deepStrictEqual(n.lvs, [0.0432]); n = note(n, i(3360000, 40000, 0.5)); assert.deepStrictEqual(n.lvs, [0.0432]); n = note(n, i(3400000, 2880000)); assert.deepStrictEqual([n.lvs, n.off], [[0.0432], 6280000]);
  for (let k = 0; k < 60; k++) n = note(n, i(6280000 + k * 2880000, 2880000, 0.01 + k / 1000)); assert.deepStrictEqual([n.lvs.length, n.lvs[0], n.lvs[39]], [40, 0.03, 0.069]);
});
test('끝난 때 고르기: 예정 종료 뒤로 3분 넘게 말이 끊긴 첫 자리', () => {
  open({ native: false }); const e = NT().endOf, M = 60000, P0 = 100 * M, F = P0 - 3 * M, talk = (a, b) => { const l = []; for (let x = a; x <= b; x += 5000) l.push(x); return l; };
  assert.deepStrictEqual(e(talk(F, P0 - 1), F, P0, P0 - 1), { last: F + 175000, over: 0, more: false }, '아직 예정 시각 전'); assert.deepStrictEqual(e(talk(F, P0 + M), F, P0, P0 + 2 * M), { last: P0 + M, over: 0, more: false }, '아직 이어진다');
  assert.deepStrictEqual(e(talk(F, P0 + 12 * M), F, P0, P0 + 40 * M), { last: P0 + 12 * M, over: P0 + 12 * M, more: false }, '12분 더 했다'); assert.strictEqual(e(talk(F, P0 + 7 * M), F, P0, P0 + 9.5 * M).over, P0 + 7 * M, '말소리가 끊긴 지 2분이 넘었다(그동안 앱의 다른 규칙도 끝난 것으로 본다)'); assert.deepStrictEqual(e(talk(F, P0 - 2 * M), F, P0, P0 + 5 * M), { last: P0 - 2 * M, over: P0, more: false }, '일찍 끝났어도 끝은 예정 시각이다');
  assert.deepStrictEqual(e(talk(F, P0 - M).concat(talk(P0 + 20 * M, P0 + 30 * M)), F, P0, P0 + 30 * M), { last: P0 + 30 * M, over: P0, more: true, said: F + 120000, next: P0 + 20 * M }, '20분 뒤의 말은 다른 사람의 것이다'); assert.deepStrictEqual(e(talk(F, P0 + 2 * M).concat(talk(P0 + 4 * M, P0 + 6 * M)), F, P0, P0 + 7 * M), { last: P0 + 6 * M, over: 0, more: false }, '2분 쉰 것은 이어진 것이다');
  assert.deepStrictEqual(e(talk(P0 + 2 * M, P0 + 3 * M), F, P0, P0 + 3 * M), { last: P0 + 3 * M, over: P0, more: true, said: 0, next: P0 + 2 * M }, '예정 종료 앞뒤로 3분 넘게 조용했다'); assert.deepStrictEqual(e([], F, P0, P0 + 10 * M), { last: 0, over: P0, more: false }); assert.deepStrictEqual(e([], F, P0, P0 + 10 * M, true).over, P0);
  assert.deepStrictEqual(e(talk(F, P0 + 19 * M), F, P0, P0 + 20 * M, true), { last: P0 + 19 * M, over: P0 + 19 * M, more: false }, '말하는 중에 폰이 녹음을 껐다'); assert.deepStrictEqual(e(talk(F, P0), F, 0, P0 + 9 * M).over, 0, '자동 종료를 끈 수업');
});
test('끝난 때 고르기: 예정 종료 앞의 긴 끊김, 녹음이 끊겨 있던 동안, 더 들어 보고 정할 때', () => {
  open({ native: false }); const t = NT(), M = 60000, P0 = 100 * M, F = P0 - 8 * M, L = P0 - 5 * M, talk = (a, b) => { const l = []; for (let x = a; x <= b; x += 5000) l.push(x); return l; };
  // 예정 종료를 0 으로 본 분들. 답: [끝난 때(이어지고 있으면 null), 그 뒤에도 말소리가 있다, 예정 종료 앞이다, 이때까지 더 듣는다]
  const q = (a, b, c, d) => talk(P0 + a * M, P0 + b * M).concat(c == null ? [] : talk(P0 + c * M, P0 + d * M)), hole = (a, n) => [{ o: 1, t: P0 + a * M, ms: n * M }], GO = [null, false, false, 0];
  const is = (l, now, x, want, why) => { const o = t.endOf(l, F, P0, P0 + now * M, !!x.off, { line: P0 + (x.line == null ? -5 : x.line) * M, holes: x.holes || [] }); assert.deepStrictEqual([o.over ? (o.over - P0) / M : null, o.more, !!o.early, o.wait ? (o.wait - P0) / M : 0], want, why); };
  // 이 뒤로 끊긴 것을 가린다: 선생님이 정한 예정 종료 5분 전부터. 앱이 저절로 늘렸으면 늘린 그때부터
  assert.deepStrictEqual([t.whenOf({ plan: P0, base: P0 }), t.whenOf({ plan: P0 + 10 * M, base: P0, soft: P0 + 5 * M }), t.whenOf({ plan: P0 }).base, t.whenOf({ plan: 0, base: P0 }).base], [{ plan: P0, base: P0, mark: P0, line: L }, { plan: P0 + 10 * M, base: P0, mark: P0 + 5 * M, line: P0 + 5 * M }, P0, 0]);
  // 예정 종료 5.5분 전에 끝나고 1.5분 전부터 다음 회원의 말이 들린다. 그 말이 예정 시각을 1분 넘겨서까지 이어지면 묻는다
  is(q(-8, -5.5, -1.5, 2), 2, {}, [-5.5, true, true, 0]); is(q(-8, -5.5, -1.5, 0.5), 0.6, {}, [null, false, false, 1.5], '넘겨서까지 이어지는지 아직 모른다: 기다린다'); is(q(-8, -5.5, -1.5, 0.5), 3, {}, [0.5, false, false, 0], '제때 끝났다: 물을 것이 없다'); is(q(-8, -5.5, -1.5, 0.5), 0.6, { off: true }, [0.5, false, false, 0], '녹음이 꺼졌으면 더 들을 것이 없다');
  is(q(-8, -2.9, -0.1, 2), 2, {}, GO, '3분이 안 된다'); is(q(-8, -8, -4.9, 2), 2, {}, [-8, true, true, 0]); is(q(-8, -8, -5.1, 2), 2, {}, GO, '예정 종료 5분 전보다 앞에서 다시 들린 말은 이 수업의 말이다');
  // 통화 중에는 조용했던 것이 아니라 모르는 것이다
  is(q(-8, -4, 0.5, 2), 2, { holes: hole(-4, 4.5) }, [0, true, false, 0], '예정 종료를 걸친 통화 뒤의 말은 누구의 것인지 묻는다'); is(q(-8, -4, -0.5, 2), 2, { holes: hole(-4, 3.5) }, GO, '예정 종료 앞에서 끝난 통화');
  is(q(-8, 1), 6, { holes: hole(1, 5) }, [null, false, false, 8], '아직 통화 중이다: 끊은 뒤 2분을 듣고 정한다'); is(q(-8, 1), 10.1, { holes: hole(1, 9.1) }, [1, false, false, 0], '예정 종료 10분 뒤까지만 기다린다'); is(q(-8, 1), 6, { holes: hole(1, 5), off: true }, [1, false, false, 0]); is(q(-8, 1), 6, { holes: hole(1, 2.5) }, [1, false, false, 0], '끊은 뒤로 2분 넘게 조용했다');
  is(q(-8, -3), 0.02, {}, [0, false, false, 0], '예정 종료 앞에서부터 2분 넘게 조용했다'); is(q(-8, -3), 0.02, { holes: hole(-1.5, 1.5) }, [null, false, false, 1.5], '그 가운데 1분 반은 통화였다');
  // 저절로 늘린 수업: 늘린 때 뒤로 끊긴 것만 본다
  is(q(-8, 6, 10, 12), 12, { line: 5 }, [6, true, false, 0]); is(q(-8, 1, 4.5, 12), 12, { line: 5 }, GO, '늘릴 때 들어 보고 이어진 것으로 본 자리');
});
test('두 크기로 듣기: 예정 시각에 작은 말이 들리면 2분 더 들어 보고, 큰 말만 끊긴 자리는 끊긴 것이 아니다', () => {
  open({ native: false }); const t = NT(), pct = X.Rec._t.pct, M = 240, say = (i, v) => (i % 40 > 27 || i % 7 === 6 ? v * 0.05 : v * (0.75 + 0.25 * Math.sin(i * 2)));
  // 42분부터 now 까지. 예정 종료는 50분. 답(분): [끝난 때, 다시 들렸나, 작은 말인가, 예정 종료 앞인가, 이때까지 더 듣는다]
  const j = (now, f) => { const w = Array.from({ length: Math.floor((now - 42) * M) }, (_, i) => Math.max(0.0008, say(i, f(42 + i / M)))), o = t.overOf(w, 0.1, pct(w.slice(5 * M, 8 * M), 0.95), pct, (i) => 42 * 60000 + (i + 1) * 250, 42 * 60000, 50 * 60000, now * 60000, false, 0, { line: 45 * 60000, holes: [] }); return [o.over ? Math.round(o.over / 6000) / 10 : null, !!o.more, !!o.low, !!o.early, o.wait ? o.wait / 60000 : 0]; };
  const low = (m) => (m < 47 ? 0.1 : 0.033); assert.deepStrictEqual(j(50.05, low), [null, false, false, false, 52], '47분부터 작다: 잠깐 작아진 것일 수 있다'); assert.deepStrictEqual(j(52.05, low), [50, true, true, false, 0], '2분을 더 들어도 작다: 묻는다'); assert.deepStrictEqual(j(52.05, (m) => (m < 51 ? low(m) : 0.1)), [50, true, false, false, 0], '4분 만에 다시 커졌다: 같은 수업인지 다음 회원인지 모른다');
  const dip = (m) => (m < 47.5 || m > 50.3 ? 0.1 : 0.033); assert.deepStrictEqual([j(50.05, dip), j(51, dip)], [[null, false, false, false, 52], [null, false, false, false, 0]], '3분 안에 다시 커졌다: 이어진 것이다');
  assert.deepStrictEqual(j(51, (m) => (m < 47 ? 0.1 : m < 48.5 ? 0.033 : 0)), [50, false, false, false, 0], '작은 말도 2분 넘게 끊겼다: 끝났다');
  assert.deepStrictEqual(j(52, (m) => (m < 43 || m > 47 ? 0.1 : 0.033)), [null, false, false, false, 0], '43분부터 47분까지는 작은 말이 이어졌다'); assert.deepStrictEqual(j(52, (m) => (m < 43 || m > 47 ? 0.1 : 0)), [43, true, false, true, 0], '그사이 아무 말도 없었다');
});
// 예정 50분 수업을 켜 둔 채 m 분에 화면을 끄고 n 분에 다시 연다. f 로 그 사이의 소리를 정한다
async function late(m, n, f, o, p) { const app = await begin(o, p); await adv(m * 60000); if (f) f(app); await asleep((n - m) * 60000); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000); return app; }
const M1 = 60000, scenes = (...l) => { l.forEach((x, i) => { P.d.scenes = P.d.scenes.concat([{ t: T0 + x[0] * M1, k: x[1] }]); }); P.save(); };
test('화면이 꺼진 채 예정 시각을 넘긴 수업: 쌓인 소리에서 끝난 때를 찾는다', async () => {
  // 62분까지 말하고 조용해졌다 → 62분
  let app = await late(10, 80, () => scenes([62, 'quiet'])); let v = X.Rec.over('a1'); assert.ok(v); near(v.at, T0 + 62 * M1, 1500); assert.strictEqual(v.more, false); joined(app, 'a1', 0);
  // 57분까지 했고, 2분 30초 뒤에 연다 → 57분(예정 시각으로 자르지 않는다)
  app = await late(10, 59.6, () => scenes([57, 'quiet'])); v = X.Rec.over('a1'); assert.ok(v, '3분을 채우지 않아도 끝난 것이다'); near(v.at, T0 + 57 * M1, 1500);
  // 끝난 것으로 보고 10초를 세는 사이에 말소리가 다시 들린다 → 다시 들어 본다: 3분 넘게 끊겼으면 묻고, 잠깐이었으면 이어지는 것이다
  app = await late(10, 56, () => scenes([53.4, 'quiet'], [57.3, 'talk'])); v = X.Rec.over('a1'); assert.ok(v && !v.more); near(v.at, T0 + 53.4 * M1, 1500); await adv(1.5 * M1); assert.strictEqual(X.Rec.syncing('a1'), true, '다시 듣는다'); await decided(); v = X.Rec.over('a1'); assert.strictEqual(v.more, true); near(v.next, T0 + 57.3 * M1, 8000);
  app = await late(10, 56, () => scenes([53.8, 'quiet'], [56.6, 'talk'])); assert.ok(X.Rec.over('a1')); await adv(M1); assert.strictEqual(X.Rec.syncing('a1'), true); await decided(); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1')], [null, true]);
  // 열 때는 말하고 있었고, 앱을 켜 둔 채 조용해졌다 → 마지막 말소리에서 2분 뒤에 끝난 것으로 본다
  app = await late(10, 58, () => scenes([59, 'quiet'])); assert.strictEqual(X.Rec.over('a1'), null, '아직 말하고 있다'); await adv(2 * M1); assert.strictEqual(X.Rec.over('a1'), null); await adv(1.5 * M1); v = X.Rec.over('a1'); assert.ok(v); near(v.at, T0 + 59 * M1, 2500);
  // 50분에 끝났고 60분부터 다음 회원과 말하고 있다 → 50분, 뒤의 말은 담지 않는다
  app = await late(10, 65, () => scenes([49, 'quiet'], [60, 'talk'])); v = X.Rec.over('a1'); assert.strictEqual(v.at, app.end(app.ss.a1)); assert.strictEqual(v.more, true); near(v.next, T0 + 60 * M1, 3000, '다시 들린 때');
  // 48분까지 깨어 있었다: 받아서 지우는 일이 듣는 일을 앞지르지 않는다(아직 듣지 않은 소리를 지우면 끝난 때를 찾지 못한다)
  app = await late(48, 80, () => scenes([62, 'quiet'])); v = X.Rec.over('a1'); assert.ok(v, '듣는 중인 소리를 먼저 지웠다'); near(v.at, T0 + 62 * M1, 1500); joined(app, 'a1', 0);
  // 말없이 큰 소리만 한 번 났다 → 예정 시각에 끝난 것이다
  app = await begin(); await adv(10 * M1); scenes([49, 'quiet'], [64, 'clip'], [64 + 0.3 / 60, 'quiet']); await asleep(55 * M1); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000); v = X.Rec.over('a1'); assert.strictEqual(v.at, app.end(app.ss.a1)); assert.strictEqual(v.more, false);
  // 지금도 말하고 있다 → 끝나지 않았다
  app = await late(10, 65); assert.strictEqual(X.Rec.over('a1'), null); near(clock.now - X.Rec.heard(), 5000, 5000);
  // 끝난 때를 알면 밀린 소리를 다 받기를 기다리지 않고 정한다
  app = await begin(); await adv(2 * M1); scenes([62, 'quiet']); P.delay = 300; await asleep(78 * M1); { const n = await decided(); assert.ok(X.Rec.over('a1')); assert.ok(X.Rec.left('a1') > 5, '아직 받을 것이 많다 ' + X.Rec.left('a1')); assert.ok(n < 40, n + '초'); }
  // 수업 시간을 늘리면 앞서 찾은 끝은 쓰지 않는다
  app = await late(10, 80, () => scenes([62, 'quiet'])); assert.ok(X.Rec.over('a1')); app.ss.a1.planMin = 85; assert.strictEqual(X.Rec.over('a1'), null);
  // 예정 시각 전이거나 자동 종료를 끈 수업은 정하지 않는다
  app = await late(10, 47, () => scenes([30, 'quiet'])); assert.strictEqual(X.Rec.over('a1'), null); app = await late(10, 80, () => scenes([49, 'quiet']), null, { autoEnd: false }); assert.strictEqual(X.Rec.over('a1'), null);
});
test('자는 사이에 폰이 녹음을 껐어도(70분), 앱이 꺼졌다 열렸어도 끝난 때를 찾는다', async () => {
  let app = await late(10, 90, () => scenes([62, 'quiet'])); assert.strictEqual(X.Rec.isOn(), false, '폰이 스스로 껐다'); let v = X.Rec.over('a1'); near(v.at, T0 + 62 * M1, 1500);
  app = await late(10, 90); v = X.Rec.over('a1'); near(v.at, T0 + 70 * M1, 1500, '끌 때까지 말하고 있었다'); assert.strictEqual(v.more, false);
  app = await late(10, 71); v = X.Rec.over('a1'); assert.ok(v, '꺼진 지 1분밖에 안 됐어도 녹음이 끝난 때가 수업의 끝이다'); near(v.at, T0 + 70 * M1, 1500);
  // 앱이 꺼졌다가 열렸다: 폰의 녹음은 이미 꺼져 있다
  app = await begin(); await adv(10 * M1); scenes([58, 'quiet']); clock.now += 85 * M1; P.tick(); open(); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1', { cont: true, over: true }))), true); assert.strictEqual(X.Rec.isOn(), false); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000);
  assert.strictEqual(P.calls('start').length, 0); v = X.Rec.over('a1'); near(v.at, T0 + 58 * M1, 1500);
  // 폰의 녹음이 돌고 있는 채로 열렸다
  app = await begin(); await adv(10 * M1); scenes([58, 'quiet']); clock.now += 52 * M1; P.tick(); open(); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true, over: true }))); assert.strictEqual(X.Rec.isOn(), true); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000); v = X.Rec.over('a1'); near(v.at, T0 + 58 * M1, 1500);
});
test('앞의 소리를 이미 받아 지운 뒤에 앱이 다시 열렸다: 모르는 시간을 조용했던 것으로 보지 않는다', async () => {
  // 자동 종료를 꺼 둔 동안 48.5분까지 받아 지웠고, 그 뒤에 다시 켰다. 새 페이지는 47~48.5분이 어땠는지 모르고, 그 뒤 2분쯤 조용하다가 50.4분부터 말소리가 들린다(예정 종료 3분 전부터 재면 3분이 넘어 보인다)
  const app = await begin({ phone: { os: 'ios' } }, { autoEnd: false }); await adv(48.2 * M1); scenes([48.4, 'quiet'], [50.4, 'talk']); await adv(0.6 * M1); near(P.rec('a1').kept / 960000, 48.5, 0.05); app.ss.a1.autoEnd = true; clock.now += 3 * M1; P.tick();
  open(); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true }))); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000); assert.strictEqual(X.Rec.over('a1'), null, '이어지고 있는 수업을 끝난 것으로 보지 않는다'); assert.ok(clock.now - X.Rec.heard() < 15000);
});
test('끊긴 자리를 찾아 묻던 중에 화면이 꺼지거나 앱이 다시 열려도 다시 돌아보면 같은 자리를 찾는다', async () => {
  // 46.5분까지 말하고 조용하다가 50.2분부터 다음 회원의 말이 들린다. 50.6분에 몇 초만 보고(그사이 48분까지의 소리는 받았다) 폰을 다시 넣었다
  for (const again of [false, true]) {
    const app = await begin(); await adv(10 * M1); scenes([46.5, 'quiet'], [50.2, 'talk']); await asleep(40.6 * M1); await adv(20000);
    const seen = X.Rec.over('a1'), end = app.end(app.ss.a1); assert.deepStrictEqual([seen.at, seen.more], [end, true]); assert.ok(app.ss.a1.recN.off >= 48 * 960000, '받은 자리는 끊긴 때보다 뒤다'); assert.ok(P.rec('a1').kept <= 47 * 960000, '끝난 때를 찾을 때 듣는 소리는 폰에 둔다');
    if (again) { clock.now += 18 * M1; P.tick(); open(); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true }))); } else await asleep(18 * M1);
    await decided(); const v = X.Rec.over('a1'); assert.ok(v, (again ? '다시 연 앱' : '다시 켠 화면') + '이 끊긴 자리를 잊었다'); assert.deepStrictEqual([v.at, v.more], [end, true]); joined(app, 'a1', 0);
    // 수업을 마치면 받은 데까지 모두 지운다
    app.ss.a1.endAt = end; app.ss.a1.status = 'draft'; await run(X.Rec.stop(app.ss.a1)); await adv(60000); assert.strictEqual(P.rec('a1'), null);
  }
  // 연장하면 새 예정 종료 8분 전까지는 지운다. 자동 종료를 끈 수업은 받는 대로 지운다
  let app = await begin(); await adv(49.9 * M1); near(P.rec('a1').kept / 960000, 42, 1.1); app.ss.a1.planMin = 60; await adv(5 * M1); near(P.rec('a1').kept / 960000, 52, 1.1); app = await begin({}, { autoEnd: false }); await adv(52 * M1); assert.ok(P.rec('a1').kept > 48 * 960000);
});
test('“수업 종료”를 누르자마자 폰을 넣었다: 잠들기 전에 물은 낡은 답이 아니라 다시 물은 답으로 듣는다', async () => {
  // 화면을 켜자마자 눌렀고, 폰의 첫 답이 오기 전에 다시 잠들었다. 깨어나면 그 낡은 답이 먼저 온다: 거기까지만 녹음된 줄 알고 그 뒤를 조용했던 것으로 보면 안 된다
  // 10분에 껐으면 이 수업의 말소리 크기를 폰에서 들어 보는 동안 새 답이 오지만, 20분에 껐으면(받은 구간이 넉넉하다) 들어 볼 것도 없이 곧장 정하게 된다
  const press = async (a, m, n, ...l) => { await begin(); await adv(a * M1); scenes(...l); P.delay = 300; await asleep((m - a) * M1); const p = X.Rec.look('a1'); await adv(100); await asleep((n - m) * M1); P.delay = 5; await run(p); return [X.Rec.over('a1'), X.Rec.held('a1')]; };
  for (const a of [10, 20]) {
    assert.deepStrictEqual(await press(a, 61, 69), [null, true], a + '분에 끔: 쉬지 않고 말했다'); assert.ok(clock.now - X.Rec.heard() < 15000);
    const v = (await press(a, 53, 68, [52, 'quiet'], [58, 'talk']))[0]; assert.ok(v, a + '분에 끔'); near(v.at, T0 + 52 * M1, 2500); near(v.next, T0 + 58 * M1, 3000);
  }
});
test('돌아볼 소리가 하나도 없어도(통화 중에 켠 뒤 소리가 없다) 수업 시계를 붙잡지 않는다', async () => {
  const app = fresh(), R = X.Rec; app.add('a1'); await run(R.host(app.host())); P.cut('call'); await run(R.start(startOpt(app, 'a1'))); await adv(60000); await asleep(55 * M1); for (let i = 0; i < 40 && X.Rec.syncing('a1'); i++) await adv(1000);
  assert.strictEqual(X.Rec.syncing('a1'), false); assert.strictEqual(X.Rec.over('a1').at, app.end(app.ss.a1)); assert.strictEqual(X.Rec._n.st.lookP, null);
  // 읽기가 되지 않으면 모르는 것으로 두고 붙잡지 않는다
  const b = await begin(); await adv(10 * M1); P.fail('read', 'err'); await asleep(55 * M1); for (let i = 0; i < 40 && X.Rec.syncing('a1'); i++) await adv(1000); assert.strictEqual(X.Rec.over('a1'), null); assert.strictEqual(X.Rec._n.st.lookP, null); assert.ok(b);
  // 앞 수업의 소리를 듣는 중이어도 다음 수업의 시계는 붙잡지 않는다
  await begin(); await adv(5000); const st = X.Rec._n.st; st.lookR = 'zz'; st.lookP = new Promise(() => { }); assert.strictEqual(X.Rec.syncing('a1'), false); st.lookR = 'a1'; assert.strictEqual(X.Rec.syncing('a1'), true); st.lookP = null;
  // 듣고 있는 자리 뒤의 소리는 다 들을 때까지 지우게 하지 않는다
  st.lookO = 16000 * 60 * 5; await adv(20 * M1); const far = () => Math.max(0, ...P.calls('free').map((c) => c.a.off)); assert.strictEqual(far(), st.lookO); st.lookO = null; await adv(4 * M1); assert.ok(far() > 16000 * 60 * 20);
});
test('작게 녹음되는 수업도 끝난 때를 찾는다: 이 수업의 말소리 크기를 기준으로 삼는다', async () => {
  // 말소리가 문턱(0.0178)에 못 미치는 수업. 구간마다의 크기를 수업에 적어 둔다
  const app = await begin({ phone: { scene: 'soft' } }); await adv(10 * M1); { const l = app.ss.a1.recN.lvs; assert.strictEqual(l.length, 3, '첫 30초는 세지 않는다'); assert.ok(l.every((x) => x > 0.008 && x < 0.0178), String(l)); } scenes([61, 'quiet']); await asleep(65 * M1); for (let i = 0; i < 60 && X.Rec.syncing('a1'); i++) await adv(1000); near(X.Rec.over('a1').at, T0 + 61 * M1, 2500);
});
// 다 듣고 정할 때까지 기다린다. 걸린 초를 돌려준다
async function decided(max) { let i = 0; for (; i < (max || 90) && X.Rec.syncing('a1'); i++) await adv(1000); return i; }
test('시작할 때만 큰 수업: 손에 들고 한 처음 몇 초의 말 때문에 이어지는 수업을 끝났다고 하지 않는다', async () => {
  // 처음 6초는 폰 가까이서, 그 뒤로는 10dB 작다. 쉬지 않고 말한다. 화면을 켜 둔 채 10분을 보내고 껐거나(구간의 크기를 안다), 켜자마자 껐다(폰에 남은 앞의 소리를 여덟 곳 들어 본다)
  for (const m of [10, 0.3]) {
    await begin({ phone: { scene: 'talk' } }); scenes([0.1, 'talk:0.3']); await adv(m * M1); await asleep((57 - m) * M1); await decided();
    assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1')], [null, true], m + '분에 껐다: 말하고 있는 수업이다');
    // 그 크기로 62분까지 말하고 조용해졌다
    scenes([62, 'quiet']); await asleep(18 * M1); await decided(); const v = X.Rec.over('a1'); assert.ok(v); near(v.at, T0 + 62 * M1, 2500); assert.strictEqual(v.more, false);
  }
});
test('예정 시각 뒤로 말소리가 작아졌다: 끝난 때를 혼자 정하지 않고, 켜 둔 화면에서도 다시 들어 보고 묻게 한다', async () => {
  let v; await late(10, 65, () => scenes([53, 'talk:0.33'])); v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.more, v.low, v.hole], [true, true, null]); near(v.at, T0 + 53 * M1, 2500); near(v.said, T0 + 53 * M1, 2500); near(v.next, T0 + 53 * M1, 8000);
  // 58분에 켰을 때는 말하고 있었고, 켜 둔 채 58.2분부터 작아졌다
  await late(10, 58, () => scenes([53, 'quiet'], [55, 'talk'], [58.2, 'talk:0.33'])); assert.strictEqual(X.Rec.held('a1'), true); await adv(1.7 * M1); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.over('a1')], [false, null], '아직 2분이 지나지 않았다'); await adv(0.8 * M1); assert.strictEqual(X.Rec.syncing('a1'), true, '다시 듣는다'); await decided();
  v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.more, v.low], [true, true]); near(v.at, T0 + 58.2 * M1, 2500);
  // 켜 둔 채 59분에 말이 끊겼다가 62.3분부터 다시 들린다: 지금 들리는 말만 보고 이어진다고 하지 않는다(돌아본 지 3분이 지났으면 다시 듣는다)
  await late(10, 58, () => scenes([59, 'quiet'], [62.3, 'talk'])); await adv(4.6 * M1); assert.ok(clock.now - X.Rec.heard() < 30000, '지금은 말소리가 들린다'); assert.strictEqual(X.Rec.syncing('a1'), true); await decided();
  v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.more, v.low], [true, false]); near(v.at, T0 + 59 * M1, 2500); near(v.next, T0 + 62.3 * M1, 8000);
  // 다시 듣지 못해도 앞서 들은 데까지는 안다
  await late(10, 58, () => scenes([60, 'quiet'])); await adv(3.5 * M1); P.fail('read', 'err'); await adv(M1); assert.strictEqual(X.Rec.syncing('a1'), true); await decided(); v = X.Rec.over('a1'); assert.ok(v, '말이 이어지던 때까지는 안다'); near(v.at, T0 + 60 * M1, 2500); assert.strictEqual(X.Rec.unsure('a1'), false);
  await late(10, 58, () => scenes([60, 'quiet'])); assert.strictEqual(X.Rec.held('a1'), true); P.fail('read', 'err'); await asleep(8 * M1); await decided(); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1'), X.Rec.unsure('a1')], [null, false, true], '8분 전에 들은 것으로 정하지 않는다');
});
test('말소리를 하나도 가리지 못할 만큼 작게 녹음됐으면 조용했다고 하지 않고 모른다고 한다', async () => {
  await late(10, 57, null, { phone: { scene: 'talk:0.012' } }); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1'), X.Rec.unsure('a1')], [null, false, true]);
  await late(10, 57, null, { phone: { scene: 'talk:0.04' } }); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1'), X.Rec.unsure('a1')], [null, true, false], '이만큼이면 듣는다');
  // 10분에 녹음을 끈 작은 수업: 끝 무렵의 소리가 아예 없으니 물을 것도 없다
  const app = await begin({ phone: { scene: 'talk:0.012' } }); await adv(10 * M1); await run(X.Rec.stop(app.ss.a1)); app.ss.a1.rec = false; await asleep(47 * M1); await run(X.Rec.look('a1')); assert.strictEqual(X.Rec.unsure('a1'), false); const v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, false]);
});
// 화면이 꺼진 채 예정 종료를 지난다. 아이폰은 녹음하는 동안 페이지가 살아 있어 10초마다 상태를 듣는다
async function dark(to) { hid = true; fire('visibilitychange'); await flush(); await adv(T0 + to * M1 - clock.now); }
async function ticks(n) { for (; n > 0; n--) { await adv(1000); X.Rec.syncing('a1'); } }   // 앱의 수업 시계처럼 1초마다 묻는다
async function lit() { hid = false; P.tick(); fire('visibilitychange'); await flush(); }
test('예정 종료를 걸친 통화: 끊은 뒤 2분을 듣기 전에는 끝났다고 하지 않는다. “수업 종료”를 눌렀으면 들은 데까지로 정한다', async () => {
  // 49분에 걸려 온 전화를 53분에 끊었다. 52분에 켜 보면 아직 통화 중이다
  let app = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); P.cut('call', 39 * M1, 4 * M1); await dark(52); await lit(); await adv(15000); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.over('a1'), X.Rec.unsure('a1')], [true, null, false], '기다린다');
  { const v = X.Rec.over('a1', true); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, false]); near(v.last, T0 + 49 * M1, 2500); }
  await adv(M1); assert.strictEqual(X.Rec.over('a1'), null, '통화가 끝났고 바로 이어서 말한다'); await decided(); assert.deepStrictEqual([X.Rec.over('a1') && X.Rec.over('a1').more, X.Rec.held('a1')], [true, false], '4분 끊긴 뒤의 말은 누구의 것인지 묻는다'); assert.ok(X.Rec.over('a1').hole);
  // 통화를 끊은 뒤로 조용하다: 2분을 더 듣고 끝났다고 한다
  app = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); scenes([49, 'quiet']); P.cut('call', 39 * M1, 3 * M1); await dark(52.2); await lit(); await adv(M1); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.over('a1')], [true, null]); await adv(M1); await decided(); { const v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.at, v.more, v.slow], [T0 + 50 * M1, false, true], '켜 둔 화면에서 기다렸다가 정한 것이다(10초를 세며 알린다)'); } assert.ok(clock.now < T0 + 55.5 * M1);
  // 43분에 끝났고, 44분에 2분 통화하고, 49분부터 다음 회원과 말한다: 통화를 빼고도 3분 넘게 말이 없었으니 까닭은 녹음이 끊긴 것이 아니다
  await begin({ phone: { os: 'ios' } }); await adv(10 * M1); scenes([43, 'quiet'], [49, 'talk']); P.cut('call', 34 * M1, 2 * M1); await asleep(45 * M1); await decided(); { const v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.early, v.hole], [true, null]); near(v.at, T0 + 43 * M1, 2500); }
  // 51분에 켰을 때 통화 중이었고, 51분 반에 끊자마자 다시 말한다: 2분을 기다리지 않고 바로 다시 들어 이어 간다
  app = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); P.cut('call', 39 * M1, 2.5 * M1); await dark(51); await lit(); await adv(15000); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.held('a1')], [true, false]); for (let i = 0; i < 120 && !X.Rec.held('a1'); i++) await ticks(1); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.held('a1'), X.Rec.over('a1')], [false, true, null]); assert.ok(clock.now < T0 + 52.7 * M1, '2분을 다 기다리지 않는다 ' + (clock.now - T0) / M1);
  // 제때 끝낸 뒤 53~56분에 통화했다. 58분에 켠다: 통화 전에 3분 가까이 조용했으니 묻지 않고 끝낸다
  await begin({ phone: { os: 'ios' } }); await adv(10 * M1); scenes([49.9, 'quiet']); P.cut('call', 43 * M1, 3 * M1); await asleep(48 * M1); await decided(); { const v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.at, v.more, v.hole, X.Rec.syncing('a1')], [T0 + 50 * M1, false, null, false]); }
  // 전화를 끊지 않는다: 예정 종료 10분 뒤까지만 기다린다
  app = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); P.cut('call', 39 * M1); await dark(52); await lit(); await adv(15000); const n = P.calls('read').length; await ticks(435); assert.strictEqual(X.Rec.over('a1'), null); assert.strictEqual(P.calls('read').length, n, '통화 중에는 새로 들을 것이 없다'); await adv(M1); await decided(); { const v = X.Rec.over('a1'); assert.ok(v, '10분 뒤에는 정한다'); assert.strictEqual(v.more, false); }
});
test('끄지 않은 녹음이 꺼져 있다: 그 앞의 소리로 끝났다고 하지 않고 묻는다. 손으로 끝냈거나 예정 종료 10분 뒤면 묻지 않는다', async () => {
  // 48분에 폰이 앱을 껐고, 52분에 앱을 다시 열었다
  const died = async (at, to, p) => { const app = await begin(); await adv(10 * M1); if (p) p(app); clock.now = T0 + at * M1; P.kill(); clock.now = T0 + to * M1; open(); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true, over: true }))); await decided(); return app; };
  await died(48, 52); let v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.at, v.more, v.dead, v.early], [T0 + 50 * M1, true, true, false]); near(v.off, T0 + 48 * M1, 1500); near(v.said, T0 + 48 * M1, 8000); assert.strictEqual(X.Rec.isOn(), false);
  v = X.Rec.over('a1', true); assert.deepStrictEqual([v.at, v.more, v.dead], [T0 + 50 * M1, false, true], '“수업 종료”를 눌렀다');
  await died(53, 56); v = X.Rec.over('a1'); assert.deepStrictEqual([v.more, v.dead], [true, true]); near(v.at, T0 + 53 * M1, 8000, '예정 종료 뒤에 꺼졌으면 마지막 말까지다');
  await died(48, 61); v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more, v.dead], [T0 + 50 * M1, false, false], '10분이 지났다'); await died(48, 52, (a) => { a.ss.a1.rec = false; }); v = X.Rec.over('a1'); assert.deepStrictEqual([v.more, v.dead], [false, false], '선생님이 끈 녹음');
  // 꺼지기 앞에서 벌써 끝나 있었다(46분부터 조용하다). 모르는 시간이 있으니 그래도 묻는다
  await died(49, 52, () => scenes([46, 'quiet'])); v = X.Rec.over('a1'); assert.deepStrictEqual([v.more, v.dead], [true, true]);
});
test('켜 둔 화면에서 조용해 보이면 끝내기 전에 폰의 소리를 들어 본다. 벌써 알거나 듣지 못한다고 정한 뒤에는 되풀이하지 않는다', async () => {
  const app = await begin(); await adv(49 * M1); assert.strictEqual(X.Rec.check('a1'), false, '예정 종료 전'); scenes([49.2, 'quiet']); await adv(3 * M1);
  assert.strictEqual(X.Rec.over('a1'), null, '깨어 있던 화면은 돌아보지 않았다'); assert.strictEqual(X.Rec.check('a1'), true); assert.strictEqual(X.Rec.syncing('a1'), true); await decided(); const v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.at, v.more, v.brief], [T0 + 50 * M1, false, true]); assert.strictEqual(X.Rec.check('a1'), false);
  assert.strictEqual(X.Rec.check('zz'), false); app.ss.a1.planMin = 55; assert.strictEqual(X.Rec.check('a1'), false, '연장했다: 새 예정 종료 전이다');
  // 읽지 못한다: 모른다고 하고 되풀이해 듣지 않는다
  await begin(); await adv(49 * M1); scenes([49.2, 'quiet']); await adv(3 * M1); P.fail('read', 'err'); assert.strictEqual(X.Rec.check('a1'), true); await decided(); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.unsure('a1'), X.Rec.check('a1')], [null, true, false]);
  // 마지막 말에서 3분이 안 됐으면 잠깐 조용한 것일 수 있다
  await late(10, 53, () => scenes([50.5, 'quiet'])); { const o = X.Rec.over('a1'); assert.ok(o); assert.deepStrictEqual([o.more, o.brief], [false, true]); } await late(10, 54, () => scenes([50.5, 'quiet'])); { const o = X.Rec.over('a1'); assert.deepStrictEqual([o.brief, o.slow], [false, false], '열자마자 알았다'); }
});
test('앱을 다시 열었을 때 폰이 첫 물음에 답하지 않아도 돌고 있는 녹음에 붙는다', async () => {
  for (const how of ['fail', 'mute']) for (const m of [20, 55]) {
    const app = await begin(); await adv(10 * M1); clock.now = T0 + m * M1; P.tick(); open(); if (how === 'fail') P.fail('state', 'err', 1); else P.silence('state', 1);
    await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1', { cont: true, over: m > 50 }))); await decided(); assert.strictEqual(X.Rec.isOn(), true, how + ' ' + m); assert.strictEqual(P.calls('start').length, 0, '새로 켜지 않는다'); await adv(20000); joined(app, 'a1', 0); if (m > 50) assert.strictEqual(X.Rec.held('a1'), true);
  }
  // 끝내 답하지 않는 폰은 한 번만 기다려 본다: 묻는 창이 그만큼 늦어진다
  const app = await begin(); await adv(10 * M1); clock.now = T0 + 55 * M1; P.tick(); open(); P.silence('state'); P.silence('list'); await run(X.Rec.host(app.host())); const t = clock.now; await run(X.Rec.start(startOpt(app, 'a1', { cont: true, over: true })));
  assert.ok(clock.now - t < 20000, '기다린 시간 ' + (clock.now - t)); assert.deepStrictEqual([X.Rec.isOn(), X.Rec.has('a1'), X.Rec.over('a1')], [false, false, null], '모른다고 한다');
});
test('예정 종료 전에 잠깐 켰을 때 폰의 소리를 읽지 못한 것은 나중의 답을 막지 않는다', async () => {
  const app = await begin(); await adv(10 * M1); P.fail('read', 'err'); await asleep(36 * M1); for (let i = 0; i < 60; i++) await adv(1000); assert.strictEqual(X.Rec.unsure('a1'), false, '예정 종료 전에는 정할 것이 없다'); P.fail('read', '');
  scenes([48, 'quiet']); await asleep(8 * M1); await decided(); const v = X.Rec.over('a1'); assert.ok(v, '다시 듣는다'); assert.deepStrictEqual([v.at, v.more], [app.end(app.ss.a1), false]); assert.strictEqual(X.Rec.unsure('a1'), false);
});
test('앱이 저절로 늘린 시간은 수업의 끝을 미루지 않는다: 늘린 뒤에 끊긴 말은 선생님이 정한 예정 종료를 기준으로 본다', async () => {
  // 51분에 켜 보니 말하고 있어 5분을 늘렸다. 52분에 끝나고 55.5분부터 다음 회원의 말이 들린다. 57분에 다시 켠다
  const app = await begin(); await adv(10 * M1); scenes([52, 'quiet'], [55.5, 'talk']); await asleep(41 * M1); await decided(); assert.strictEqual(X.Rec.held('a1'), true); Object.assign(app.ss.a1, { softMin: 5, softAt: clock.now }); await adv(2000); await asleep(6 * M1); await decided();
  let v = X.Rec.over('a1'); assert.ok(v, '끊긴 자리를 찾는다'); assert.strictEqual(v.more, true); near(v.at, T0 + 52 * M1, 2500); near(v.next, T0 + 55.5 * M1, 8000); assert.ok(v.at < app.end(app.ss.a1), '늘린 시각(55분)이 끝이 되지 않는다');
  // 선생님이 스스로 늘렸으면 그 시각이 끝이다
  Object.assign(app.ss.a1, { softMin: 0, softAt: 0, planMin: 55 }); await run(X.Rec.look('a1')); v = X.Rec.over('a1'); assert.ok(v); assert.strictEqual(v.at, T0 + 55 * M1);
});
test('묻는 데 쓰는 것들: 끊기기 전의 마지막 말, 그사이 녹음이 끊겨 있었는지, 녹음이 꺼진 때', async () => {
  // 47.3분에 말이 끊겼다가 50.6분부터 다시 들린다
  await late(10, 52, () => scenes([47.3, 'quiet'], [50.6, 'talk'])); let v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more, v.low, v.hole, v.off], [T0 + 50 * M1, true, false, null, 0]); near(v.said, T0 + 47.3 * M1, 3000); near(v.next, T0 + 50.6 * M1, 3000);
  // 47분부터 51분까지 통화가 마이크를 가져갔다
  await late(10, 55, () => P.cut('call', 37 * M1, 4 * M1)); v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, true]); near(v.hole.t, T0 + 47 * M1, 1500); near(v.hole.ms, 4 * M1, 2000); near(v.next, T0 + 51 * M1, 8000);
  // 말이 없던 사이에 20초 끊긴 것은 까닭이 되지 않는다
  await late(10, 55, () => { scenes([47, 'quiet'], [51, 'talk']); P.cut('busy', 38 * M1, 20000); }); v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more, v.hole], [T0 + 50 * M1, true, null]); assert.ok(X.Rec.gapMs() >= 19000, '끊긴 것은 공백으로 센다');
  // 폰의 녹음이 70분에 스스로 꺼졌다
  await late(10, 90, () => scenes([50, 'quiet'], [58, 'talk'])); v = X.Rec.over('a1'); assert.strictEqual(v.more, true); near(v.off, T0 + 70 * M1, 1500);
});
test('끝난 때를 듣는 사이에 다시 잠들었다 깨어났거나 녹음이 꺼졌다: 듣던 것은 낡은 답이라 지금까지를 다시 듣는다', async () => {
  // 폰의 답이 느리다. 48분이나 58분에 1초만 보고 다시 껐다. 62분까지 말했고 80분에 연다
  for (const m of [48, 58]) {
    const app = await begin(); await adv(10 * M1); scenes([62, 'quiet']); P.delay = 300; await asleep((m - 10) * M1); await adv(1000); assert.strictEqual(X.Rec.syncing('a1'), true); assert.ok(X.Rec._n.st.lookP, m + '분에 듣기 시작했다'); assert.strictEqual(X.Rec.unsure('a1'), true, '다 듣기 전에는 모르는 것이다');
    await asleep((80 - m) * M1 - 1000); await decided(); assert.strictEqual(X.Rec.unsure('a1'), false); const v = X.Rec.over('a1'); assert.ok(v, m + '분에 잠깐 본 수업'); near(v.at, T0 + 62 * M1, 1500); assert.strictEqual(v.more, false); joined(app, 'a1', 0);
  }
  // 아직 말하고 있다. 69분 56초에 열어 듣는 사이에 폰이 스스로 녹음을 껐다(70분)
  await begin(); await adv(10 * M1); P.delay = 300; await asleep(60 * M1 - 4000); await adv(1000); assert.strictEqual(X.Rec.isOn(), true); await decided(); assert.strictEqual(X.Rec.isOn(), false); const v = X.Rec.over('a1'); assert.ok(v); near(v.at, T0 + 70 * M1, 1500); assert.strictEqual(v.cut, true);
});
test('끝난 때를 듣다가 읽지 못하면 쉬었다 다시 읽는다. 끝내 듣지 못하면 모른다고 답한다', async () => {
  await begin(); await adv(10 * M1); scenes([62, 'quiet']); P.fail('read', 'err', 4); await asleep(70 * M1); await decided(); near(X.Rec.over('a1').at, T0 + 62 * M1, 1500); assert.strictEqual(X.Rec.unsure('a1'), false);
  const app = await begin(); await adv(10 * M1); P.fail('read', 'err'); await asleep(55 * M1); await decided(); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1'), X.Rec.unsure('a1')], [null, false, true]);
  app.ss.a1.planMin = 85; assert.strictEqual(X.Rec.unsure('a1'), false, '수업 시간을 늘렸으면 그 일은 지난 일이다');
  // 폰이 아예 답하지 않는다: 1분까지 기다린다. 그 안에 답하면 듣고 정하고, 아니면 모른다고 답한다
  const mute = (n) => { P.d.mute = { state: n }; P.save(); };
  await begin(); await adv(10 * M1); scenes([62, 'quiet']); mute(3); await asleep(70 * M1); await decided(); near(X.Rec.over('a1').at, T0 + 62 * M1, 1500); assert.strictEqual(X.Rec.unsure('a1'), false);
  await begin(); await adv(10 * M1); mute(-1); await asleep(70 * M1); const s = await decided(); near(s, 60, 3); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.unsure('a1')], [null, true]);
  // 앱을 다시 열었더니 폰의 녹음은 이미 꺼져 있고, 무엇이 남았는지 다시 묻는 말에 폰이 답하지 않는다: 몇 번 더 물어 답하면 듣고 정하고, 끝내 답하지 않으면 모른다고 한다. “수업 종료”를 눌렀을 때도 같다
  for (const n of [2, -1]) for (const hand of [false, true]) {
    const b = await begin(); await adv(10 * M1); scenes([62, 'quiet']); clock.now += 75 * M1; P.tick(); open(); await run(X.Rec.host(b.host())); assert.ok(X.Rec.has('a1'));
    if (n < 0) P.fail('list', 'err'); else P.fail('list', 'err', n);
    await run(hand ? X.Rec.look('a1') : X.Rec.start(startOpt(b, 'a1', { cont: true, over: true }))); await decided(); const o = X.Rec.over('a1'), w = (hand ? '손으로 ' : '저절로 ') + n;
    if (n < 0) assert.deepStrictEqual([o, X.Rec.held('a1'), X.Rec.unsure('a1')], [null, false, true], w); else { assert.ok(o, w); near(o.at, T0 + 62 * M1, 2500); assert.strictEqual(X.Rec.unsure('a1'), false, w); }
    // 앞서 들어 둔 것이 있으면 그것을 쓴다
    if (n > 0) { P.fail('list', 'err'); await run(X.Rec.look('a1')); assert.ok(X.Rec.over('a1'), w); assert.strictEqual(X.Rec.unsure('a1'), false, w); }
  }
});
test('말소리가 지금까지 이어지고 있는가(held): 이어지면 참, 2분 넘게 조용해졌거나 수업 시간이 바뀌었으면 거짓', async () => {
  let app = await late(10, 65); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1')], [null, true]); app.ss.a1.planMin = 75; assert.strictEqual(X.Rec.held('a1'), false);
  await late(10, 58, () => scenes([59, 'quiet'])); assert.strictEqual(X.Rec.held('a1'), true); await adv(4 * M1); assert.strictEqual(X.Rec.held('a1'), false); assert.ok(X.Rec.over('a1'));
  await late(10, 65, () => scenes([49, 'quiet'])); assert.strictEqual(X.Rec.held('a1'), false); await late(10, 45); assert.strictEqual(X.Rec.held('a1'), false, '아직 예정 시각 전이다'); await begin(); await adv(51 * M1); assert.strictEqual(X.Rec.held('a1'), false, '깨어 있던 화면은 돌아보지 않았다');
});
test('녹음이 꺼질 때까지 말하고 있었는지(cut) 가린다', async () => {
  await late(10, 90); assert.strictEqual(X.Rec.over('a1').cut, true, '70분에 폰이 끌 때까지 말했다'); await late(10, 90, () => scenes([62, 'quiet'])); assert.strictEqual(X.Rec.over('a1').cut, false); await late(10, 90, () => scenes([45, 'quiet'])); assert.strictEqual(X.Rec.over('a1').cut, false);
  await late(10, 68, () => scenes([57, 'quiet'])); assert.strictEqual(X.Rec.over('a1').cut, false, '녹음은 아직 돌고 있다');
});
test('작게 녹음되는 수업: 이어지는 말소리를 그 크기로 듣고, 처음부터 화면을 꺼 두었어도 크기를 안다', async () => {
  // 47분에 깨워 둔 채 50분을 넘긴다
  await begin({ phone: { scene: 'soft' } }); await adv(10 * M1); await asleep(37 * M1); await adv(4 * M1); near(clock.now - X.Rec.heard(), 5000, 5000, '방금도 말했다');
  // 켜고 18초 만에 화면을 껐다: 가장 작은 말소리의 크기는 돌아보는 사이에 받은 구간에서 처음 나온다
  await begin({ phone: { scene: 'far' } }); await adv(18000); scenes([62, 'quiet']); await asleep(80 * M1 - 18000); await decided(); const v = X.Rec.over('a1'); near(v.at, T0 + 62 * M1, 3000);
  // 45분에 끝났고 그 뒤로는 옆 사람의 말만 훨씬 작게 들린다. 받아쓰기가 밀려 받은 구간이 하나도 없다. 예정 종료 무렵의 소리만으로 크기를 어림하면 그 말이 이 수업의 말이 되어 묻지도 않고 이어 간다
  const q = await begin({ phone: { scene: 'talk' } }); q.room = false; await adv(10000); scenes([45, 'talk:0.2']); await asleep(65 * M1 - 10000); await decided(); const o = X.Rec.over('a1'); assert.ok(o, '옆 사람의 말로 수업이 이어진 것으로 보았다'); assert.deepStrictEqual([o.at, o.more, o.low], [T0 + 50 * M1, true, true]);
});
test('노래의 후렴은 다음 회원의 말이 아니다: 수업이 끝난 뒤의 음악을 말로 듣지 않는다', async () => {
  const song = []; for (let m = 50; m < 60; m += 1) song.push([m, 'verse'], [m + 0.5, 'chorus']);
  await late(10, 66, () => scenes(...song, [60, 'talk'])); const v = X.Rec.over('a1'); assert.ok(v, '음악 때문에 수업이 이어진 것으로 보았다'); assert.strictEqual(v.at, T0 + 50 * M1); assert.strictEqual(v.more, true);
  // 4분부터 말이 작아졌고, 끝난 뒤에 그 말만큼 큰 후렴이 쉼 없이 이어진다. 앞에서 더 크게 말한 구간이 있었으니 수업의 말이라고 정하지 않고 묻는다. 받은 구간이 많아도(27분까지 깨어 있었다), 몇 없어 폰에서 들어 보아도(10분) 같다
  for (const m of [10, 27]) { await begin(); scenes([4, 'talk:0.6'], [50, 'chorus']); await adv(m * M1); await asleep((62 - m) * M1); await decided(); const o = X.Rec.over('a1'); assert.ok(o, m + '분: 음악 때문에 이어진 것으로 보았다'); assert.deepStrictEqual([o.at, o.more, o.low], [T0 + 50 * M1, true, true], m + '분'); }
});
test('예정 시각 뒤에 다른 사람의 말일 수 있는 소리가 있으면, 정리하기 전에는 예정 시각을 넘는 구간도 넘기지 않는다', async () => {
  // 48분 수업이 44.5분에 끝났고, 48.1분부터 다음 회원과 말한다. 구간의 경계(45.5~48.5분)가 예정 시각을 걸친다
  const app = await begin(null, { planMin: 48 }); await adv(10 * M1); scenes([44.5, 'quiet'], [48.1, 'talk']); await asleep(50 * M1); await decided(); const v = X.Rec.over('a1'); assert.strictEqual(v.more, true); assert.strictEqual(v.at, T0 + 48 * M1);
  await adv(60000); near(Math.max(...app.rows.map((r) => r.i.o + r.i.len)) / 960000, 45.5, 0.01, '정하기 전에 넘긴 구간의 끝(분)');
  // 아직 듣는 중이어도 넘기지 않는다: 47.6분까지 깨어 있었고(구간 하나만 받으면 예정 시각을 넘는다) 폰의 답이 느리다
  const c = await begin(null, { planMin: 48 }); scenes([44.5, 'quiet'], [48.1, 'talk']); await adv(47.6 * M1); P.delay = 300; await asleep(12.4 * M1); await decided(); assert.strictEqual(X.Rec.over('a1').more, true); near(Math.max(...c.rows.map((r) => r.i.o + r.i.len)) / 960000, 45.5, 0.01, '듣는 사이에 넘긴 구간의 끝(분)');
  // 43분에 끝났고 48.5분부터 다음 회원과 말한다. 50.2분에 켜면 51.5분까지는 정하지 않고 기다린다: 그사이에도 가려 보지 않은 45분 뒤의 것은 넘기지 않는다
  const w = await begin(); await adv(10 * M1); scenes([43, 'quiet'], [48.5, 'talk']); await asleep(40.2 * M1); await adv(70000); assert.deepStrictEqual([X.Rec.syncing('a1'), X.Rec.over('a1')], [true, null], '기다린다'); assert.ok(Math.max(...w.rows.map((r) => r.i.o + r.i.len)) / 960000 <= 45.01, '기다리는 사이에 넘긴 구간의 끝(분)');
  await adv(60000); await decided(); { const v = X.Rec.over('a1'); assert.ok(v); assert.deepStrictEqual([v.more, v.early, v.hole], [true, true, null]); near(v.at, T0 + 43 * M1, 2500); } assert.ok(Math.max(...w.rows.map((r) => r.i.o + r.i.len)) / 960000 <= 43.1);
  // 이어지는 수업이면 그 구간도 넘긴다
  const b = await begin(null, { planMin: 48 }); await adv(10 * M1); await asleep(50 * M1); await decided(); assert.strictEqual(X.Rec.held('a1'), true); near(Math.max(...b.rows.map((r) => r.i.o + r.i.len)) / 960000, 48.5, 0.01);
});
test('화면이 꺼져 있거나 막 켠 때에도, 가려 보지 않은 소리는 정할 때까지 넘기지 않는다', async () => {
  // 43분에 끝났고 48.5분부터 다음 회원과 말한다. 화면 뒤에서 앱이 살아 있어(아이폰) 그동안에도 구간을 받는다
  const top = (app) => Math.max(...app.rows.map((r) => r.i.o + r.i.len)) / 960000, talk = () => scenes([43, 'quiet'], [48.5, 'talk']);
  const a = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); talk(); await dark(52); near(top(a), 42.5, 0.01, '꺼진 화면에서 넘긴 구간의 끝(분)'); await lit(); await adv(5000); await decided(); assert.strictEqual(X.Rec.over('a1').more, true); assert.ok(top(a) <= 43.1, String(top(a)));
  // 이어지는 수업이면 켠 뒤에 넘긴다
  const b = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); await dark(52); near(top(b), 42.5, 0.01); for (const k = P.calls('state').length; P.calls('state').length === k;) await adv(500); P.silence('state', 1); await lit(); assert.strictEqual(X.Rec.syncing('a1'), true, '켠 뒤 폰의 답을 듣기 전에는 정하지 않는다'); await adv(30000); assert.strictEqual(X.Rec.held('a1'), true); assert.ok(top(b) >= 48.4, String(top(b)));
  // 대기열이 차서 못 받던 것을, 막 켠 뒤 폰의 상태를 아직 듣지 못한 채 이어 받는다
  const c = await begin({ phone: { os: 'ios' } }); await adv(10 * M1); talk(); c.room = false; await dark(52); const n = c.rows.length; c.room = true; P.silence('state', 3); await lit(); await adv(16000); assert.ok(c.rows.length > n + 5, '밀린 것을 받는다 ' + n + ' ' + c.rows.length); near(top(c), 42.5, 0.01, '폰의 답을 듣기 전에 넘긴 구간의 끝(분)');
});
test('손으로 끝낼 때 부탁하면(look) 지금까지의 소리를 듣는다. 폰이 답하지 않아도 끝난다', async () => {
  // 깨어나자마자 부탁한다: 이미 듣는 중이면 그것을 기다린다
  const gap = () => scenes([50, 'quiet'], [58, 'talk']); await begin(); await adv(10 * M1); gap(); await asleep(51 * M1); await run(X.Rec.look('a1')); let v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, true]); assert.strictEqual(X.Rec._n.st.lookP, null);
  // 앱이 다시 열린 직후
  const app = await begin(); await adv(10 * M1); gap(); clock.now += 51 * M1; P.tick(); open(); X.Rec.host(app.host()); X.Rec.start(startOpt(app, 'a1', { cont: true, over: true })); await run(X.Rec.look('a1')); v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, true]);
  // 지난 수업의 녹음이 이미 꺼져 있고 아무도 이어 붙이지 않았다
  const b = await begin(); await adv(10 * M1); gap(); clock.now += 80 * M1; P.tick(); open(); await run(X.Rec.host(b.host())); await run(X.Rec.look('a1')); v = X.Rec.over('a1'); assert.deepStrictEqual([v.at, v.more], [T0 + 50 * M1, true]);
  await begin(); await adv(10 * M1); P.d.mute = { state: -1, read: -1, list: -1 }; P.save(); await asleep(51 * M1); { const t = clock.now; await run(X.Rec.look('a1')); near(clock.now - t, 8000, 1500, '답하지 않는 폰은 오래 붙잡고 묻지 않는다'); } assert.strictEqual(X.Rec.over('a1'), null);
  // 돌아보며 듣는 사이에 눌렀고, 그때 묻는 말에 폰이 답하지 않았다: 듣던 것이 끝나면 그 답을 쓴다
  await begin(); await adv(10 * M1); P.delay = 900; await asleep(55 * M1); await adv(1000); assert.ok(X.Rec._n.st.lookP); P.fail('state', 'err'); await adv(2000); await run(X.Rec.look('a1')); assert.ok(X.Rec._n.st.lookP, '아직 듣는 중이다'); P.d.fail = {}; P.save(); await decided(); assert.deepStrictEqual([X.Rec.over('a1'), X.Rec.held('a1'), X.Rec.unsure('a1')], [null, true, false]);
  await begin(); await adv(5 * M1); const n = P.calls('read').length; await run(X.Rec.look('a1')); assert.strictEqual(P.calls('read').length, n, '끝날 때가 멀었으면 듣지 않는다'); await run(X.Rec.look('zz'));
});
test('자료의 사본: 나눠 두고 나눠 읽어도 그대로다. 없으면 null, 되지 않으면 오류다', async () => {
  await begin(); const R = X.Rec, n = 786432 * 2 + 777, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + (i >> 8)) & 255;
  assert.strictEqual(await run(R.kept('data')), null); await run(R.keep('data', new Blob([u]))); assert.deepStrictEqual(P.calls('keep').map((c) => [c.a.off, c.a.end]), [[0, false], [786432, false], [1572864, true]]); const t = clock.now;
  await adv(5000); const k = await run(R.kept('data')); near(k.at, t, 3000); const v = new Uint8Array(await k.blob.arrayBuffer()); assert.strictEqual(v.length, n); assert.ok(Buffer.from(v).equals(Buffer.from(u)));
  await run(R.keep('data', new Blob(['짧은 글']))); assert.strictEqual(Buffer.from(await (await run(R.kept('data'))).blob.arrayBuffer()).toString('utf8'), '짧은 글', '앞의 것을 통째로 바꾼다');
  P.set('room', false); await assert.rejects(() => run(R.keep('data', new Blob(['새 글']))), (e) => e.code === 'disk'); assert.strictEqual(Buffer.from(await (await run(R.kept('data'))).blob.arrayBuffer()).toString('utf8'), '짧은 글', '다 두지 못했으면 앞의 것이 남는다');
  P.set('room', true); assert.strictEqual(await run(R.isKept('data')), true); assert.strictEqual(await run(R.isKept('more')), false);
  // 폰이 웹 엔진의 저장 프로세스를 끄면 파일은 오류 없이 빈 것이 된다: 빈 것도, 길이가 모자란 토막도 건네지 않는다(폰은 0바이트를 지우라는 말로 듣는다)
  await assert.rejects(() => run(R.keep('data', new Blob([])))); const m = P.calls('keep').length; await assert.rejects(() => run(R.keep('data', { size: 9, slice: () => new Blob([]) }))); await assert.rejects(() => run(R.keep('data', { size: 9, slice: () => new Blob(['1234']) }))); assert.strictEqual(P.calls('keep').length, m);
  await assert.rejects(() => run(R.save('a.json', { size: 9, type: '', slice: () => new Blob([]) })), '빈 백업 파일을 저장했다고 하지 않는다'); assert.strictEqual(P.calls('save').length, 0); assert.strictEqual(await run(R.isKept('data')), true);
  await run(R.keep('data', null)); assert.strictEqual(await run(R.kept('data')), null, 'null 은 지우라는 말이다'); assert.strictEqual(await run(R.isKept('data')), false); P.fail('kept', 'err'); await assert.rejects(() => run(R.isKept('data')), '모르는 것을 없다고 하지 않는다'); P.fail('kept', 'err'); await assert.rejects(() => run(R.kept('data')), '읽지 못한 것을 없는 것으로 말하지 않는다');
});
test('화면이 꺼진 동안 고른 마이크가 빠졌다: 켜면 다시 말한다. 그 사이에 다시 꽂았거나 이미 본 것이면 말하지 않는다', async () => {
  const phone = { id: 'in', label: '폰 마이크', ext: false }, usb = { id: 'u1', label: 'USB 마이크', ext: true }, veil = async () => { hid = true; fire('visibilitychange'); await flush(); }, n = (k) => X.alerts.filter((a) => a === k).length;
  const app = fresh({ phone: { mics: [phone, usb] } }); app.add('a1'); await X.Rec.setPref({ id: 'n:u1', label: usb.label }); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1'))); await adv(5000); assert.strictEqual(X.Rec.label(), usb.label);
  await veil(); P.plug([phone]); await adv(40000); assert.strictEqual(n('fell'), 1, '꺼진 화면에서도 수업에 적는다'); await adv(60000); assert.strictEqual(n('fell'), 1); await lit(); await adv(3000); assert.strictEqual(n('fell'), 2, '이제 볼 수 있다'); await veil(); await adv(20000); await lit(); await adv(5000); assert.strictEqual(n('fell'), 2, '한 번이면 된다');
  P.plug([phone, usb]); await adv(15000); assert.strictEqual(X.Rec.label(), usb.label); await veil(); P.plug([phone]); await adv(40000); assert.strictEqual(n('fell'), 3); P.plug([phone, usb]); await adv(60000); if (X.Rec.label() !== usb.label) await run(X.Rec.setPref({ id: 'n:u1', label: usb.label })); await adv(3000); await lit(); await adv(5000); assert.strictEqual(n('fell'), 3, '다시 꽂았다');
});
test('파일: 나누어 넘기고 끝 토막에서 창이 뜬다. 그만두면 false, 도중에 실패하면 실패라고 알린다', async () => {
  open(); const R = X.Rec, u = new Uint8Array(2 * 786432 + 1001); for (let i = 0; i < u.length; i++) u[i] = (i * 7 + (i >> 9)) & 255;
  assert.strictEqual(await run(R.save('백업.json', new Blob([u], { type: 'application/json' }))), true);
  assert.deepStrictEqual(P.calls('save').map((c) => [c.a.name, c.a.type, c.a.off, c.a.end]), [0, 786432, 1572864].map((o, i) => ['백업.json', 'application/json', o, i === 2]));
  assert.ok(P.out.length === 1 && Buffer.compare(Buffer.from(P.out[0].b64, 'base64'), Buffer.from(u)) === 0, '한 파일로 이어졌다');
  assert.strictEqual(await run(R.save('a.txt', new Blob(['짧은 글']))), true); assert.deepStrictEqual([P.calls('save').length, P.calls('save')[3].a.off, P.calls('save')[3].a.end, P.out[1].type], [4, 0, true, 'application/octet-stream'], '작은 파일은 한 번에 넘긴다');
  assert.strictEqual(await run(R.save('b.txt', new Blob([]))), true); assert.strictEqual(P.out[2].b64, '');
  P.set('cancel', true); assert.strictEqual(await run(R.save('백업.json', new Blob([u]))), false, '사람이 그만두었다'); P.set('cancel', false);
  P.set('room', false); await assert.rejects(() => run(R.save('백업.json', new Blob([u]))), (e) => e.code === 'disk'); P.set('room', true); assert.strictEqual(P.out.length, 3);
  // 창이 떠 있는 동안은 얼마나 걸려도 기다린다. 앞 토막에 답이 없으면 끝없이 기다리지 않는다
  P.silence('save', 1); let done = false; R.save('c.txt', new Blob(['글'])).then(() => { done = true; }, () => { done = true; }); await adv(30 * 60000); assert.strictEqual(done, false);
  P.silence('save', 1); await assert.rejects(() => run(R.save('백업.json', new Blob([u]))), (e) => e.code === 'wait');
});
test('화면이 꺼져 타이머가 1분에 한 번만 돌아도 수업 시계가 정할 수 있고, 그 전에는 소리를 되풀이해 듣지 않는다', async () => {
  for (const kind of ['talk', 'quiet']) {
    const app = fresh(), end = T0 + 50 * 60000, h = app.host(); app.add('a1'); let at = 0;
    const tick = h.tick = () => { if (at || clock.now < end + 60000 || X.Rec.syncing('a1')) return; at = clock.now; }; G.setInterval(tick, 1000);
    await run(X.Rec.host(h)); await run(X.Rec.start(startOpt(app, 'a1'))); if (kind === 'quiet') P.scene('quiet', 45 * 60000);
    await adv(20000); await drowsy(40); const n = P.calls('read').length; assert.strictEqual(n, app.rows.reduce((a, r) => a + Math.ceil(r.i.len / 480000), 0), '구간을 받을 때만 읽는다');
    await drowsy(20, () => at); near(at, end + 120000, 65000, '예정 종료 1분 뒤부터 두 번 안에 정한다'); assert.ok(kind === 'quiet' ? at - X.Rec.heard() > 120000 : at - X.Rec.heard() < 120000, kind + ' ' + (at - X.Rec.heard()));
    joined(app, 'a1', 0); near(app.rows.reduce((a, r) => a + r.i.ms, 0) / M1, 45, 3.1, '화면이 꺼져 있으면 예정 종료 5분 전부터의 소리는 폰에 두고 넘기지 않는다');
  }
});
test('새로 고침: 돌고 있는 녹음에 빈틈 없이 이어 붙고, 지난 수업의 남은 소리도 받고, 모르는 녹음은 지운다', async () => {
  const app = await begin(); await adv(100000); app.ss.a1.endAt = clock.now; app.ss.a1.status = 'draft'; app.save = 'hang'; const p = X.Rec.stop(app.ss.a1); await adv(3000); await p;   // 끝낸 수업의 마지막 구간을 저장하지 못한 채
  P.handle({ id: 9e9, m: 'start', a: { rid: 'who', startAt: clock.now, endAt: 0, until: clock.now + 3600000, mic: '' } }); await adv(5000); P.handle({ id: 9e9 + 1, m: 'stop', a: { rid: 'who' } });
  app.wait = []; app.save = 'ok'; app.add('b2'); open(); app.blind = true; await run(X.Rec.host(app.host())); await adv(3000); assert.ok(P.rec('who'), '수업 자료를 읽기 전에는 아무것도 지우지 않는다'); app.blind = false; await run(X.Rec.sweep()); await adv(3000);
  assert.strictEqual(P.rec('who'), null, '없는 수업의 녹음'); assert.strictEqual(P.rec('a1'), null); joined(app, 'a1', 0); near(app.rows.reduce((a, r) => a + r.i.ms, 0), 100000, 1500); assert.ok(P.calls('drop').length === 2);
});
test('취소 · 동의 철회: 받던 것까지 버리고 폰에서 바로 지운다', async () => {
  const app = await begin(), R = X.Rec; await adv(45000); assert.strictEqual(app.rows.length, 1); await run(R.stop()); assert.strictEqual(app.rows.length, 1, '끄기만 했을 때는 남은 소리를 넘기지 않는다');
  const d = R.drop('a1'); delete app.ss.a1; await run(d); assert.strictEqual(P.rec('a1'), null); await adv(30000); assert.strictEqual(app.rows.length, 1); assert.strictEqual(R.has('a1'), false);
  app.add('c3'); await run(R.start(startOpt(app, 'c3'))); await adv(20000); app.ss.c3.ok = false; await adv(3000); assert.strictEqual(P.rec('c3'), null, '녹음 중에 동의를 철회했다'); assert.strictEqual(R.isOn(), false);
});
test('폰이 지우기를 못 하면 될 때까지 다시 한다', async () => {
  const app = await begin(), R = X.Rec; await adv(45000); await run(R.stop()); P.fail('drop', 'err', 3); delete app.ss.a1; R.drop('a1'); await adv(1000); assert.ok(P.rec('a1')); await adv(30000); assert.strictEqual(P.rec('a1'), null);
});
test('줄인 파일이 되지 않으면 WAV 로 넘긴다: 소리가 그대로다', async () => {
  const app = await begin(); P.fail('pack', 'err'); await adv(35000); const b = app.rows[0].blob; assert.strictEqual(b.type, 'audio/wav'); assert.strictEqual(b.size, 44 + 480000 * 2);
  const u = Buffer.from(await b.arrayBuffer()); assert.strictEqual(u.toString('latin1', 0, 4), 'RIFF'); const w = P.pcm('a1', 0, 480000); assert.ok(Buffer.from(w.buffer).equals(u.subarray(44)));
  assert.strictEqual(app.rows[0].i.metered, true); assert.ok(P.calls('free').length > 0);
});
test('폰이 답하지 않으면 기다리고 건너뛰지 않는다. 한 구간만 자꾸 안 되면 그 구간만 잃은 것으로 센다', async () => {
  let app = await begin(); P.silence('pack'); P.silence('read'); await adv(900000); assert.strictEqual(app.rows.length + app.lost.length, 0); P.silence('pack', 0); P.silence('read', 0); await adv(60000); assert.ok(app.rows.length >= 4, String(app.rows.length)); joined(app, 'a1', 0); assert.strictEqual(app.lost.length, 0);
  app = await begin(); P.fail('pack', 'err'); P.fail('read', 'err'); await adv(170000); assert.strictEqual(app.lost.length, 1); P.fail('pack', ''); P.fail('read', ''); await adv(60000); assert.deepStrictEqual(secs(app), [180]); assert.strictEqual(app.rows[0].i.o, 480000);
});
test('폰이 먼저 지운 소리(3일)는 잃은 것으로 세고 남은 데부터 받는다', async () => {
  const app = await begin(); app.room = false; await adv(400000); assert.strictEqual(app.rows.length, 0, '대기열이 찼으면 폰에 둔다'); assert.strictEqual(X.Rec.syncing('a1'), false, '그렇다고 수업을 붙잡지는 않는다'); P.d.recs.a1.kept = 1920000; P.save(); app.room = true; await adv(40000);
  assert.deepStrictEqual(app.lost.map((x) => [x.o, x.len]), [[0, 1920000]]); assert.strictEqual(app.rows[0].i.o, 1920000);
  // 앱을 켤 때 폰이 지웠다: 수업에 적어 둔 자리와 남아 있는 첫 소리 사이를 잃은 것으로 센다. 받던 중에 지워진 것을 알았을 때(gone)도 한 번만 센다
  const b = await begin(); await adv(35000); await asleep(20 * 60000); clock.map.clear(); const r = P.d.recs.a1; b.add('b2'); P.handle({ id: 9e9, m: 'stop', a: { rid: 'a1' } }); r.kept = 9600000; P.save(); b.ss.a1.endAt = clock.now; b.ss.a1.status = 'draft';
  open(); await run(X.Rec.host(b.host())); await adv(4000); assert.deepStrictEqual(b.lost.map((x) => [x.o, x.len]), [[480000, 9600000 - 480000]]); assert.strictEqual(b.rows.filter((x) => x.i.o >= 480000)[0].i.o, 9600000); assert.strictEqual(P.rec('a1'), null);
  const c = await begin(); await adv(35000); c.save = 'hang'; await adv(180000); assert.strictEqual(c.calls, 2); P.d.recs.a1.kept = 480000 + 5 * 16000; P.save(); c.save = 'ok'; c.wait.splice(0).forEach((f) => f()); await adv(3000); assert.strictEqual(c.lost.length, 0, '짧은 토막은 세지 않는다');
});
test('폰이 통째로 지운 녹음(3일): 받지 못한 소리가 남아 있었으면 잃은 것으로 한 번만 센다', async () => {
  const app = await begin(), wipe = (r) => { delete P.d.recs[r]; if (P.d.cur === r) P.d.cur = ''; P.save(); }, end = async (r) => { const s = app.ss[r]; s.endAt = clock.now; const p = X.Rec.stop(s); s.status = 'draft'; await run(p); await adv(2000); };
  await adv(35000); app.room = false; await adv(200000); await end('a1'); const top = P.rec('a1').total; assert.deepStrictEqual(secs(app), [30]);
  // 다음 수업을 하는 동안 지난 수업의 것이 지워졌다 → 5분마다 살필 때 안다
  app.add('b2'); await run(X.Rec.start(startOpt(app, 'b2'))); await adv(20000); wipe('a1'); await adv(300000); assert.deepStrictEqual(app.lost.map((x) => [x.o, x.o + x.len]), [[480000, top]]); assert.deepStrictEqual(app.dones, ['a1']); assert.strictEqual(X.Rec.left('a1'), 0);
  // 마지막 수업의 것은 받으려 할 때 안다
  await end('b2'); wipe('b2'); app.room = true; await adv(20000); assert.strictEqual(app.lost.length, 2); assert.strictEqual(app.lost[1].o, 0); assert.deepStrictEqual(app.dones, ['a1', 'b2']); await adv(700000); assert.strictEqual(app.lost.length, 2);
  // 앱을 켜면 폰에 무엇이 남아 있는지 한 번 알려 준다. 동의를 철회한 수업의 것은 세지 않는다
  app.add('c3'); await run(X.Rec.start(startOpt(app, 'c3'))); await adv(20000); open(); app.seen = null; await run(X.Rec.host(app.host())); assert.deepStrictEqual(app.seen, { c3: 1 }); app.seen = null; await adv(301000); assert.strictEqual(app.seen, null);
  app.room = false; await adv(100000); await end('c3'); app.ss.c3.ok = false; app.add('d4'); await run(X.Rec.start(startOpt(app, 'd4'))); wipe('c3'); await run(X.Rec.sweep()); assert.strictEqual(app.lost.length, 2);
});
test('통화 중에 녹음을 켰다: 첫 소리까지 비어 있던 시간을 공백으로 한 번만 센다', async () => {
  let app = fresh(), R = X.Rec; app.add('a1'); await run(R.host(app.host())); P.cut('call'); assert.strictEqual(await run(R.start(startOpt(app, 'a1'))), true);
  await adv(1000); assert.strictEqual(R.gapMs(), 0, '막 켠 참'); await adv(59000); near(R.gapMs(), 60000, 1000); assert.deepStrictEqual(app.gaps, []); assert.ok(/통화 중/.test(R.cutText())); assert.ok(R.startedAt() > 0);
  P.back(); await adv(1500); assert.strictEqual(R.gapMs(), 0); assert.strictEqual(app.gaps.length, 1); near(app.gaps[0], 60000, 1000); await adv(40000); assert.strictEqual(app.gaps.length, 1); assert.deepStrictEqual(secs(app), [30]); assert.strictEqual(app.rows[0].i.o, 0); near(R.startedAt(), T0 + 60000, 1000);
  // 껐다가 통화 중에 다시 켰다: 꺼 둔 동안은 공백이 아니고, 켠 뒤부터 센다
  const s = app.ss.a1; await run(R.stop(s)); await adv(30000); P.cut('call'); assert.strictEqual(await run(R.start(startOpt(app, 'a1'))), true); await adv(20000); near(R.gapMs(), 20000, 1000); P.back(); await adv(1500); assert.strictEqual(R.gapMs(), 0); near(app.gaps[1], 20000, 1000); await adv(35000); joined(app, 'a1', 0);
  // 소리가 한 번도 들어오지 않은 채 끝냈다
  app = fresh(); R = X.Rec; app.add('a1'); await run(R.host(app.host())); P.cut('call'); await run(R.start(startOpt(app, 'a1'))); await adv(90000); app.ss.a1.endAt = clock.now; const p = R.stop(app.ss.a1); app.ss.a1.status = 'draft'; await run(p); near(R.gapMs(), 90000, 1000); await adv(3000); assert.deepStrictEqual([app.gaps.length, app.rows.length, app.lost.length, P.rec('a1')], [0, 0, 0, null]);
});
test('일부러 껐다 켜면 공백이 아니고, 죽었다 살아나면 공백이다', async () => {
  const app = await begin(), R = X.Rec, s = app.ss.a1; await adv(50000); s.rec = false; await run(R.stop(s)); assert.strictEqual(R.gapMs(), 0); await adv(60000); assert.deepStrictEqual(secs(app), [30, 20]);
  s.rec = true; assert.strictEqual(await run(R.start(startOpt(app, 'a1'))), true); await adv(40000); assert.strictEqual(R.gapMs(), 0); assert.deepStrictEqual(secs(app), [30, 20, 30], '다시 켜면 첫 구간은 30초다'); near(R.startedAt(), clock.now - 40000, 400); joined(app, 'a1', 0);
  P.kill(); clock.now += 30000; await adv(1200); assert.strictEqual(R.isOn(), false); assert.ok(R.error()); assert.strictEqual(R.errCode(), 'err'); near(R.gapMs(), 31000, 1500);
  assert.strictEqual(await run(R.start(startOpt(app, 'a1', { cont: true }))), true); await adv(35000); near(R.gapMs(), 31300, 1500); joined(app, 'a1', 0);
});
test('정한 시각이 되면 폰이 스스로 끈다. 연장하면 폰에 알린다', async () => {
  const app = await begin(), R = X.Rec, s = app.ss.a1; const n = P.calls('plan').length; R.plan({ startAt: s.startAt, endAt: app.end(s), until: app.end(s) + 1200000 }); await adv(100); assert.strictEqual(P.calls('plan').length, n, '그대로면 묻지 않는다');
  s.planMin = 55; R.plan({ startAt: s.startAt, endAt: app.end(s), until: app.end(s) + 1200000 }); await adv(100); assert.strictEqual(P.calls('plan').length, n + 1); assert.strictEqual(P.rec('a1').until, s.startAt + 75 * 60000);
  await adv(35000); await asleep(90 * 60000); await adv(20000); assert.strictEqual(R.isOn(), false); assert.strictEqual(R.error(), '', '끝날 때가 지난 수업이면 조용히 둔다'); near(P.rec('a1').total / 960000, 75, 0.1);
  s.planMin = 200; assert.strictEqual(R.syncing('a1'), true); await adv(30000); assert.ok(app.rows.length >= 25);
});
test('권한이 없으면 까닭을 말하고, 묻기 전이면 먼저 묻는다', async () => {
  let app = fresh({ phone: { perm: 'no' } }); app.add('a1'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), false); assert.strictEqual(X.Rec.errCode(), 'perm'); assert.ok(/마이크 사용이 꺼져/.test(X.Rec.error())); assert.strictEqual(P.calls('ask').length, 0);
  app = fresh({ phone: { perm: 'ask' } }); app.add('a1'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), true); assert.deepStrictEqual(P.calls('ask').map((c) => c.a.what), ['mic']);
  app = fresh({ phone: { perm: 'ask' } }); P.set('say', 'no'); app.add('a1'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), false); assert.strictEqual(X.Rec.errCode(), 'perm'); assert.strictEqual(P.calls('start').length, 0);
  app = fresh(); P.set('busy', true); app.add('a1'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'a1'))), false); assert.ok(/다른 앱이 마이크/.test(X.Rec.error()));
});
test('앱이 화면에 없어 켤 수 없으면(back) 화면에 나올 때 다시 켠다', async () => {
  const app = fresh({ hidden: true }); app.add('a1'); await run(X.Rec.host(app.host())); let v; X.Rec.start(startOpt(app, 'a1')).then((r) => { v = r; }); await adv(60000); assert.strictEqual(v, undefined); assert.strictEqual(P.rec('a1'), null);
  hid = false; fire('visibilitychange'); await adv(500); assert.strictEqual(v, true); assert.strictEqual(X.Rec.isOn(), true);
});
test('수업 시작을 누르고 바로 폰을 잠가도 켜진다: 폰의 사정을 이미 들었으면 다시 묻느라 기다리지 않는다', async () => {
  const app = fresh(); app.add('a1'); await run(X.Rec.host(app.host())); await run(X.Rec.info()); await adv(60000); P.set('late', { info: 1500 }); let v; X.Rec.start(startOpt(app, 'a1')).then((r) => { v = r; }); await adv(100); hid = true; P.set('back', true); fire('visibilitychange'); await adv(60000);
  assert.deepStrictEqual([v, P.rec('a1') && P.rec('a1').on], [true, true]); assert.ok(P.rec('a1').total > 50 * 16000);
});
test('켜는 사이에 끄면 켜지 않은 것으로 끝난다', async () => {
  const app = fresh(); app.add('a1'); await run(X.Rec.host(app.host())); const p = X.Rec.start(startOpt(app, 'a1')); await adv(8); await X.Rec.stop(); assert.strictEqual(await run(p), false); await adv(1000); assert.strictEqual(X.Rec.isOn(), false); const r = P.rec('a1'); assert.ok(!r || !r.on, '폰의 녹음기도 꺼져 있다');
});
test('다른 수업의 녹음이 돌고 있으면 그것을 끄고 새로 켠다. 앞의 소리는 남겨 받는다', async () => {
  const app = await begin(); await adv(50000); app.ss.a1.endAt = clock.now; app.ss.a1.status = 'draft'; open(); app.add('b2'); await run(X.Rec.host(app.host())); assert.strictEqual(await run(X.Rec.start(startOpt(app, 'b2'))), true); await adv(35000);
  assert.strictEqual(P.rec('a1'), null); assert.strictEqual(P.rec('b2').on, true); joined(app, 'a1', 0); assert.deepStrictEqual(app.rows.filter((r) => r.rid === 'b2').map((r) => Math.round(r.i.ms / 1000)), [30]);
});
test('마이크: 바깥 마이크를 먼저 쓰고, 고른 마이크를 넘기고, 없으면 알린다', async () => {
  const phone = { id: 'in', label: '폰 마이크', ext: false }, usb = { id: 'u7', label: 'Wireless Mic RX', ext: true }, bt = { id: 'b1', label: '귀에 거는 마이크', ext: true };
  let app = await begin({ phone: { mics: [phone, usb] } }); assert.strictEqual(P.calls('start')[0].a.mic, '', '고르지 않았으면 폰이 정한다(꽂힌 무선 마이크 먼저)'); await adv(1500); assert.strictEqual(X.Rec.label(), 'Wireless Mic RX'); assert.deepStrictEqual((await run(X.Rec.devices())).map((d) => [d.id, d.label]), [['n:in', '폰 마이크'], ['n:u7', 'Wireless Mic RX']]);
  P.plug([phone]); await adv(2500); assert.ok(X.alerts.includes('changed')); assert.strictEqual(X.Rec.label(), '폰 마이크'); P.plug([phone, usb]); await adv(2500); assert.ok(X.alerts.includes('extmic'));
  await run(X.Rec.setPref({ id: 'n:in', label: '폰 마이크' })); await adv(3000); assert.strictEqual(X.Rec.label(), '폰 마이크'); assert.strictEqual(X.Rec.fellBack(), false); assert.strictEqual(P.calls('start').length, 2); assert.strictEqual(P.rec('a1').marks.filter((m) => m.k === 'back').length, 1); assert.ok(!X.alerts.includes('fell'));
  // 고른 마이크가 빠져 있다 → 폰 마이크로 녹음하고 알린다 → 다시 꽂으면(번호가 바뀌어도 이름으로 찾아) 돌아간다
  app = fresh({ phone: { mics: [phone] } }); app.add('a1'); await X.Rec.setPref({ id: 'n:b1', label: bt.label }); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1'))); await adv(500); assert.strictEqual(X.Rec.fellBack(), true); assert.ok(X.alerts.includes('fell'));
  P.plug([phone, usb, Object.assign({}, bt, { id: 'b9' })]); await adv(15000); assert.strictEqual(X.Rec.fellBack(), false); assert.strictEqual(X.Rec.label(), bt.label); assert.ok(X.alerts.includes('micback')); assert.strictEqual(P.calls('start').pop().a.mic, 'b9');
  // 고른 마이크가 녹음 중에 빠진 채로 끊겨 있으면: 없는 번호를 부탁하지 않고 폰이 정하게 둔다
  P.plug([phone, usb]); P.cut('route', 0, 30000); await adv(20000); assert.strictEqual(P.calls('start').pop().a.mic, ''); await adv(15000); assert.strictEqual(X.Rec.label(), usb.label); assert.strictEqual(X.Rec.fellBack(), false);
  // 블루투스 이어폰은 골랐을 때만 쓴다
  await begin({ phone: { mics: [phone, Object.assign({ bt: true }, bt)] } }); await adv(1500); assert.strictEqual(X.Rec.label(), '폰 마이크'); await run(X.Rec.setPref({ id: 'n:b1', label: bt.label })); await adv(1500); assert.strictEqual(X.Rec.label(), bt.label); assert.strictEqual(P.calls('start').pop().a.mic, 'b1');
  await run(X.Rec.setPref({ id: '', label: '' })); await adv(1500); assert.strictEqual(P.calls('start').pop().a.mic, ''); assert.strictEqual(X.Rec.label(), '폰 마이크');
});
test('끊긴 마이크를 다시 잡으려는 참에 끄면 다시 켜지지 않는다', async () => {
  const app = await begin(); await adv(20000); P.cut('busy', 0, 600000); await adv(4000); P.silence('mics', 1); X.Rec.heal(true); await adv(500); app.ss.a1.endAt = clock.now; const n = P.calls('start').length; await run(X.Rec.stop(app.ss.a1)); app.ss.a1.status = 'draft';
  await adv(20000); assert.strictEqual(P.calls('start').length, n); assert.strictEqual(X.Rec.isOn(), false); const r = P.rec('a1'); assert.ok(!r || !r.on); assert.strictEqual(P.calls('mics').length > 2, true);
});
test('소리 상태 알림: 문턱과 시간이 rec.js 와 같고, 화면이 보일 때만 낸다', async () => {
  let app = await begin({ phone: { scene: 'dead' } }); await adv(9000); assert.strictEqual(X.Rec.levelInfo().dead, false); await adv(4000); assert.strictEqual(X.Rec.levelInfo().dead, true); assert.ok(X.alerts.includes('dead')); await adv(130000); assert.ok(!X.alerts.includes('nospeech')); assert.strictEqual(X.Rec.levelInfo().dead, true); P.scene('talk'); await adv(3000); assert.strictEqual(X.Rec.levelInfo().dead, false); assert.strictEqual(X.Rec.levelInfo().speech, true); assert.ok(X.alerts.includes('sound') && X.alerts.includes('speech'));
  app = await begin({ phone: { scene: 'quiet' } }); await adv(115000); assert.ok(!X.alerts.includes('nospeech')); await adv(10000); assert.ok(X.alerts.includes('nospeech')); await adv(65000); assert.ok(X.alerts.includes('silent')); assert.strictEqual(X.Rec.silent(), true); assert.ok(!X.alerts.includes('dead'));
  app = await begin({ phone: { scene: 'clip' } }); await adv(6000); assert.strictEqual(X.alerts.filter((k) => k === 'clip').length, 1); assert.strictEqual(X.Rec.levelInfo().clip, true);
  app = await begin({ phone: { scene: 'dead' } }); hid = true; fire('visibilitychange'); await adv(200000); assert.deepStrictEqual(X.alerts, []); assert.ok(app);
});
test('무음인 채로 통화를 하거나 마이크가 바뀌었다 이어지면 다시 알리고, 화면을 껐다 켜도 무음이다. 무음이 풀리면 말소리 없음도 처음부터 센다', async () => {
  let app = await begin({ phone: { scene: 'dead' } }); const n = (k) => X.alerts.filter((a) => a === k).length; await adv(13000); assert.strictEqual(n('dead'), 1);
  P.cut('call', 0, 8000); await adv(9500); assert.deepStrictEqual([n('back'), X.Rec.levelInfo().dead], [1, false]); await adv(12000); assert.deepStrictEqual([n('dead'), X.Rec.levelInfo().dead], [2, true], '이어진 뒤에도 소리가 없다');
  hid = true; fire('visibilitychange'); await adv(30000); assert.strictEqual(X.Rec.levelInfo().db, null, '꺼 둔 화면에서는 재지 못한다(화면은 경고를 지우지 않는다)'); hid = false; fire('visibilitychange'); await adv(1500); assert.deepStrictEqual([X.Rec.levelInfo().dead, X.Rec.levelInfo().db != null, n('dead')], [true, true, 2]);
  app = await begin({ phone: { scene: 'quiet' } }); await adv(125000); assert.strictEqual(n('nospeech'), 1); P.scene('dead'); await adv(13000); assert.strictEqual(n('dead'), 1); P.scene('quiet'); await adv(100000); assert.strictEqual(n('nospeech'), 1); await adv(30000); assert.strictEqual(n('nospeech'), 2);
  const ph = { id: 'in', label: '폰 마이크', ext: false }, rx = { id: 'u7', label: 'Wireless Mic RX', ext: true };
  app = fresh({ phone: { mics: [ph], scene: 'dead' } }); app.add('a1'); await X.Rec.setPref({ id: 'n:u7', label: rx.label }); await run(X.Rec.host(app.host())); await run(X.Rec.start(startOpt(app, 'a1'))); await adv(9000); assert.strictEqual(n('dead'), 0); await adv(4000); assert.strictEqual(n('dead'), 1);
  P.plug([ph, rx]); await adv(6000); assert.deepStrictEqual([n('micback'), X.Rec.levelInfo().dead], [1, false]); await adv(14000); assert.strictEqual(n('dead'), 2, '고른 마이크로 돌아왔는데 그래도 소리가 없다');
});
test('상태 묻기: 막대가 보이면 1초에 네 번, 아니면 1초, 숨으면 10초마다', async () => {
  await begin(); const rate = async (ms, f) => { await adv(3000); const n = P.calls('state').length; for (let i = 0; i < ms / 250; i++) { if (f) f(); await adv(250); } return (P.calls('state').length - n) / (ms / 1000); };
  near(await rate(20000), 1, 0.1); near(await rate(20000, () => X.Rec.level()), 4, 0.4); hid = true; fire('visibilitychange'); near(await rate(60000), 0.1, 0.05);
});
test('말로 기록: 수업 녹음 중에는 폰의 그 시간 소리를 쓰고, 마이크를 또 열지 않는다', async () => {
  const app = await begin(), R = X.Rec; await adv(20000); assert.strictEqual(await run(R.clipStart({ maxMs: 120000 })), true); assert.strictEqual(R.clipOn(), true); assert.ok(R.clip); const t = clock.now; await adv(14000); assert.strictEqual(app.rows.length, 1); assert.ok((P.rec('a1').freed || 0) <= 20000 * 16, '말로 기록이 쓰는 소리는 지우지 않는다');
  const b = await run(R.clipStop()); assert.strictEqual(b.type, 'audio/mp4'); assert.strictEqual(R.clipOn(), false); assert.strictEqual(gum, 0); const c = P.calls('pack').filter((x) => x.a.len !== 480000).pop().a; near(c.off / 16, t - 300 - P.rec('a1').marks[0].t, 60); near(c.len / 16, 14500, 700); await adv(3000); assert.strictEqual(P.rec('a1').freed, 480000, '그 뒤에는 지운다');
  assert.strictEqual(await run(R.clipStop()), null);
  // 정한 길이가 되면 저절로 멈추고, 멈춘 녹음을 돌려준다
  let auto = null; await run(R.clipStart({ maxMs: 5000, onStop: (x) => { auto = x; } })); await adv(8000); assert.strictEqual(R.clipOn(), false); assert.ok(auto && auto.size > 2000); assert.strictEqual(await run(R.clipStop()), auto);
  // 끊겨 있으면 까닭을 말하고, 도중에 끊기면 거기까지다
  await run(R.clipStart({})); await adv(4000); P.cut('call'); await adv(1200); assert.strictEqual(R.clipOn(), false, '저절로 멈춘 것으로 보인다'); assert.ok(await run(R.clipStop())); await assert.rejects(() => run(R.clipStart({})), /통화 중/); P.back(); await adv(1500);
  await run(R.stop(app.ss.a1)); await run(R.clipStart({})); assert.strictEqual(gum, 1, '수업 녹음이 꺼져 있으면 지금처럼 웹이 녹음한다'); await adv(3000); assert.ok(await run(R.clipStop()));
});
test('수업을 끝내도 말로 기록에 쓰던 소리는 다 받은 뒤에 지운다', async () => {
  const app = await begin(), R = X.Rec, s = app.ss.a1; await adv(20000); await run(R.clipStart({})); await adv(6000); const c = R.clipStop(); s.endAt = clock.now; const p = R.stop(s); s.status = 'draft'; const b = await run(c); await run(p); assert.ok(b && b.size > 2000); await adv(4000); assert.strictEqual(P.rec('a1'), null);
});
test('마이크 창과 시험 녹음: 폰이 녹음하는 동안 웹 마이크를 열지 않고, 켤 때는 열어 둔 것을 놓는다', async () => {
  const app = fresh(); app.add('a1'); await run(X.Rec.host(app.host())); await run(X.Rec.probeStart()); assert.strictEqual(gum, 1); assert.strictEqual(webTrack.readyState, 'live'); await run(X.Rec.start(startOpt(app, 'a1'))); assert.strictEqual(webTrack.readyState, 'ended');
  await run(X.Rec.probeStart()); assert.strictEqual(gum, 1); await assert.rejects(() => run(X.Rec.test(1000)), /수업 녹음 중/); assert.strictEqual(X.Rec.reset, undefined);
});
test('rec.js 가 내놓는 이름은 모두 있다(reset 만 빼고)', async () => {
  await begin(); Object.keys(X.web).forEach((k) => { if (k !== 'reset') assert.strictEqual(typeof X.Rec[k], k === 'clip' ? 'object' : typeof X.web[k], k); });
});
test('공유 · 저장 · 화면 켜 두기: 그만두면 false, 같은 말은 두 번 하지 않는다', async () => {
  const app = await begin(), R = X.Rec; assert.strictEqual(await run(R.share({ title: 't', text: 'x', url: 'https://example.com' })), true); assert.deepStrictEqual(P.out.map((o) => [o.m, o.url]), [['share', 'https://example.com']]); P.set('cancel', true); assert.strictEqual(await run(R.share({})), false); P.set('cancel', false); P.fail('share', 'err'); await assert.rejects(() => run(R.share({})));
  R.awake(true); R.awake(true); R.awake(false); await adv(50); assert.deepStrictEqual(P.calls('awake').map((c) => c.a.on), [true, false]); assert.ok(app);
});
test('아이폰 폰(다른 길 · 소리 없는 녹음은 목록에 없다)에서도 같다', async () => {
  const app = await begin({ phone: { os: 'ios' } }); assert.strictEqual(X.Rec.os, 'ios'); await adv(250000); assert.deepStrictEqual(secs(app), [30, 180]); assert.strictEqual(P.rec('a1').kept, 210 * 16000); const s = app.ss.a1; s.endAt = clock.now; const p = X.Rec.stop(s); s.status = 'draft'; await run(p); await adv(3000); joined(app, 'a1', 0); assert.strictEqual(P.rec('a1'), null);
});
// 아무 순서로나 끊고 · 재우고 · 다시 열고 · 저장을 막고 · 껐다 켠다. 씨앗이 같으면 같은 순서다(SEEDS=1-300 으로 더 돌려 볼 수 있다)
test('아무 일이 어떤 순서로 겹쳐도: 소리는 빠짐없이 한 번씩만, 맞는 시각으로 넘어가고 공백이 맞다', async () => {
  const [from, to] = (process.env.SEEDS || '1-8').split('-').map(Number), M = 60000;
  for (let seed = from; seed <= to; seed++) {
    let x = seed * 7919 + 13; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }, int = (a, b) => Math.floor(a + rnd() * (b - a)), pick = (l) => l[int(0, l.length)], did = [];
    const app = fresh({ phone: { os: pick(['android', 'ios']) } }), s = app.add('a1', { planMin: pick([20, 30, 50]) }), say = (m) => 'SEEDS=' + seed + '-' + seed + ' (' + did.join(' ') + ') ' + m; let last, again = 0, on = null;   // on: 마지막으로 일부러 켠 때(lost: 첫 소리가 들어오기 전에 페이지가 다시 열려 그때를 잊었다)
    const snap = () => { if (P.d.recs.a1) { P.state(); last = JSON.parse(JSON.stringify(P.d.recs.a1)); } };   // 폰이 정말 녹음한 것
    const rec = async (cont) => { if (!cont) { on = { at: clock.now }; app.gaps = []; } assert.ok(await run(X.Rec.start(startOpt(app, 'a1', { cont, over: cont && clock.now > app.end(s) + M }))), say('켜기')); if (X.Rec.isOn()) { s.recN = X.Rec.pos() || s.recN; s.rec = true; } };
    const heard = () => last && last.segs.find((q) => q.o >= again && q.t >= on.at);   // 그 뒤의 첫 소리
    const reopen = async () => { snap(); if (!heard()) on.lost = true; app.wait = []; open(); await run(X.Rec.host(app.host())); await rec(true); };
    await run(X.Rec.host(app.host())); await rec(false);
    for (let i = int(4, 14); i > 0 && clock.now < app.end(s) + 30 * M; i--) {
      const k = pick(['adv', 'adv', 'adv', 'sleep', 'sleep', 'cut', 'cut', 'reload', 'reload', 'kill', 'save', 'fail', 'off', 'drowsy', 'plan']); did.push(k);
      if (k === 'adv') await adv(int(1000, 4 * M));
      else if (k === 'sleep') await asleep(int(1000, 15 * M));
      else if (k === 'cut') { P.cut(pick(['call', 'busy', 'route']), int(0, 5000), int(200, M)); await adv(int(500, 70000)); }
      else if (k === 'reload') { clock.now += pick([0, int(0, 7 * M)]); P.tick(); await reopen(); }
      else if (k === 'kill') { P.kill(); clock.now += int(1000, 3 * M); await reopen(); }
      else if (k === 'save') { app.save = pick(['no', 'hang']); await adv(int(1000, 3 * M)); app.save = 'ok'; app.wait.splice(0).forEach((f) => f()); }
      else if (k === 'fail') { P.fail(pick(['pack', 'read', 'free', 'state', 'list', 'mics']), 'err', int(1, 5)); await adv(int(1000, M)); }
      else if (k === 'off' && X.Rec.isOn()) { await run(X.Rec.stop(s)); s.rec = false; await adv(int(100, M)); snap(); s.rec = undefined; again = Math.floor(last.total); if (rnd() < 0.4) P.cut('call', 0, int(1000, M)); await rec(false); }
      else if (k === 'drowsy') { await drowsy(int(1, 6)); hid = false; fire('visibilitychange'); await flush(); }
      else if (k === 'plan') s.planMin += 5;
      snap(); if (!X.Rec.isOn()) await rec(true);
    }
    ['pack', 'read', 'free', 'state', 'list', 'mics'].forEach((m) => P.fail(m, ''));
    // 끝낸다: 직접, 또는 예정 종료 1분 뒤에 저절로(밀린 소리를 다 받은 뒤)
    const auto = rnd() < 0.3 || clock.now > app.end(s) + M; if (auto) { await adv(Math.max(0, app.end(s) + 61000 - clock.now)); for (let i = 0; i < 90 && X.Rec.syncing('a1'); i++) await adv(1000); }
    s.endAt = auto ? app.end(s) : clock.now; snap(); await run(X.Rec.stop(s)); snap(); s.status = 'draft'; const gap = X.Rec.gapMs(); await adv(M);
    const marks = NT().marksOf(last.marks), lim = Math.min(last.total, NT().oOf(marks, s.endAt + M)), g = last.segs, end = g[g.length - 1].t + (last.total - g[g.length - 1].o) / 16; let at = 0, real = 0;
    app.rows.forEach((r) => {
      assert.ok(r.i.o >= at && r.i.o - at <= 24000, say('겹치거나 빠진 소리 ' + at + ' → ' + r.i.o)); at = r.i.o + r.i.len; near(r.i.at, NT().tOf(marks, r.i.o), 1100, say('구간의 시각'));
      const l = NT().gapsOf(marks, r.i.o).filter((m) => m.o > r.i.o && m.o < at); assert.ok(l.every((m) => m.ms < 3000), say('길게 끊긴 자리를 넘은 구간')); near(l.reduce((a, m) => a + m.ms, 0), r.i.mutedMs, 2, say('mutedMs'));
    });
    assert.ok(lim - at <= 24000 && at - lim < 32000, say('끝 ' + at + ' / ' + lim)); assert.strictEqual(app.lost.length, 0, say('잃은 구간')); assert.strictEqual(P.rec('a1'), null, say('폰에 남은 녹음'));
    for (let i = 1; i < g.length; i++) if (g[i].o > again) real += Math.max(0, Math.min(s.endAt, g[i].t) - Math.min(s.endAt, g[i - 1].t + (g[i].o - g[i - 1].o) / 16));
    const f = heard(), w = (f ? f.t : s.endAt) - on.at, all = gap + app.gaps.reduce((a, b) => a + b, 0), want = real + (f && s.endAt - end > 2000 ? s.endAt - end : 0);   // w: 켠 뒤 첫 소리까지
    const may = [want + (w >= 3000 ? w : 0)].concat(on.lost ? [want, real + s.endAt - end] : []);   // 켠 때를 잊었으면 그 시간은 빠지거나, 소리가 끝내 없었을 때는 마지막 소리부터 센다
    assert.ok(may.some((v) => Math.abs(all - v) <= 2200), say('공백 ' + all + ' ≉ ' + may));
  }
});
test('물러나기(다른 창이 이어받음): 폰의 녹음은 그대로 둔다', async () => {
  const app = await begin(); await adv(20000); X.Rec.detach(); const n = P.log.length; await adv(60000); assert.strictEqual(X.Rec.isOn(), false); assert.strictEqual(P.log.length, n); assert.strictEqual(P.rec('a1').on, true); assert.strictEqual(app.rows.length, 0);
});

(async () => {
  let bad = 0, n = 0; const only = process.argv[2];
  for (const [name, f] of tests) {
    if (only && name.indexOf(only) < 0) continue;
    try { await f(); console.log('ok ' + (++n) + ' ' + name); }
    catch (e) { bad++; console.log('실패 ' + name + '\n   ' + String((e && e.stack) || e).split('\n').slice(0, 14).join('\n   ')); if (process.env.SHOW && P) console.log(P.log.slice(-40).map((x) => Math.round((x.t - T0) / 100) / 10 + ' ' + x.m + ' ' + JSON.stringify(x.a)).join('\n')); }
  }
  console.log(bad ? '실패 ' + bad + '개 / ' + tests.length : 'recnative.js 검사 ' + n + '개 통과');
  process.exit(bad ? 1 : 0);
})();
process.on('unhandledRejection', (e) => { console.error('처리되지 않은 거절', e); process.exit(1); });
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
