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
  end(s) { return s.startAt + s.planMin * 60000; },
  job(rid) { const s = this.ss[rid]; if (this.blind) return undefined; if (!s || !s.ok) return null; const live = s.status === 'live' && !s.endAt; return { live, want: s.rec !== false, pos: s.recN || null, end: (live ? (s.autoEnd === false ? 0 : this.end(s)) : s.endAt) + (live && s.autoEnd === false ? 0 : 60000), segSec: 180, firstSec: 30, room: this.room }; },
  put(rid, blob, info) {
    this.calls++; const row = { rid, blob, i: info, at: clock.now }, s = this.ss[rid];
    const done = () => { if (!this.ss[rid]) return false; this.rows.push(row); s.recN = { off: info.o + info.len, end: info.at + info.ms, t0: info.t0, from: info.from }; return true; };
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
  const out = (cuts) => { const m = NT().gauge(T); let a = 0; cuts.concat([n]).forEach((c) => { m.add(w.subarray(a, c)); a = c; }); return JSON.stringify([T.segOut(m.end(), 2500), m.speech()]); };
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
  P.cut('perm'); await adv(5000); assert.strictEqual(R.needTap(), true); assert.strictEqual(R.cutCode(), 'perm');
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
test('화면이 꺼져 타이머가 1분에 한 번만 돌아도 수업 시계가 정할 수 있고, 그 전에는 소리를 되풀이해 듣지 않는다', async () => {
  for (const kind of ['talk', 'quiet']) {
    const app = fresh(), end = T0 + 50 * 60000, h = app.host(); app.add('a1'); let at = 0;
    const tick = h.tick = () => { if (at || clock.now < end + 60000 || X.Rec.syncing('a1')) return; at = clock.now; }; G.setInterval(tick, 1000);
    await run(X.Rec.host(h)); await run(X.Rec.start(startOpt(app, 'a1'))); if (kind === 'quiet') P.scene('quiet', 45 * 60000);
    await adv(20000); await drowsy(40); const n = P.calls('read').length; assert.strictEqual(n, app.rows.reduce((a, r) => a + Math.ceil(r.i.len / 480000), 0), '구간을 받을 때만 읽는다');
    await drowsy(20, () => at); near(at, end + 120000, 65000, '예정 종료 1분 뒤부터 두 번 안에 정한다'); assert.ok(kind === 'quiet' ? at - X.Rec.heard() > 120000 : at - X.Rec.heard() < 120000, kind + ' ' + (at - X.Rec.heard()));
    joined(app, 'a1', 0); assert.ok(app.rows.length >= 16);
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
  let app = await begin({ phone: { scene: 'dead' } }); await adv(9000); assert.strictEqual(X.Rec.levelInfo().dead, false); await adv(4000); assert.strictEqual(X.Rec.levelInfo().dead, true); assert.ok(X.alerts.includes('dead')); P.scene('talk'); await adv(3000); assert.strictEqual(X.Rec.levelInfo().dead, false); assert.strictEqual(X.Rec.levelInfo().speech, true); assert.ok(X.alerts.includes('sound') && X.alerts.includes('speech'));
  app = await begin({ phone: { scene: 'quiet' } }); await adv(115000); assert.ok(!X.alerts.includes('nospeech')); await adv(10000); assert.ok(X.alerts.includes('nospeech')); await adv(65000); assert.ok(X.alerts.includes('silent')); assert.strictEqual(X.Rec.silent(), true); assert.ok(!X.alerts.includes('dead'));
  app = await begin({ phone: { scene: 'clip' } }); await adv(6000); assert.strictEqual(X.alerts.filter((k) => k === 'clip').length, 1); assert.strictEqual(X.Rec.levelInfo().clip, true);
  app = await begin({ phone: { scene: 'dead' } }); hid = true; fire('visibilitychange'); await adv(200000); assert.deepStrictEqual(X.alerts, []); assert.ok(app);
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
