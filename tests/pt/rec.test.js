/* PT 수업일지 — rec.js 검사(node tests/pt/rec.test.js). 실패하면 종료 코드 1.
   진짜 마이크는 쓰지 않는다: 가짜 시계, 가짜 입력(track), 가짜 녹음기(MediaRecorder), 가짜 AudioContext 로 흐름만 본다. */
'use strict';
const assert = require('assert'), path = require('path');
const REC = path.join(__dirname, '../../pt/js/rec.js');
const realImmediate = setImmediate, G = globalThis;

// ---------- 가짜 시계 ----------
const clock = { now: 0, seq: 0, map: new Map() };
const T0 = 1800000000000;
G.Date.now = () => clock.now;
G.setTimeout = (f, ms) => { const id = ++clock.seq; clock.map.set(id, { at: clock.now + Math.max(0, ms || 0), f, id }); return id; };
G.setInterval = (f, ms) => { const id = ++clock.seq; clock.map.set(id, { at: clock.now + ms, f, id, every: ms }); return id; };
G.clearTimeout = G.clearInterval = (id) => { clock.map.delete(id); };
const flush = () => new Promise((r) => realImmediate(r));
async function adv(ms) {
  const end = clock.now + ms;
  await flush();
  for (;;) {
    let n = null;
    for (const t of clock.map.values()) if (t.at <= end && (!n || t.at < n.at || (t.at === n.at && t.id < n.id))) n = t;
    if (!n) break;
    clock.now = Math.max(clock.now, n.at);
    if (n.every) n.at += n.every; else clock.map.delete(n.id);
    n.f();
    await flush();
  }
  clock.now = end; await flush();
}
const later = (ms, f) => G.setTimeout(f, ms);

// ---------- 가짜 폰 ----------
let W;   // 지금 장면의 상태
function err(name, extra) { return Object.assign(new Error(name), { name }, extra || {}); }
function mkTrack(label) {
  const t = { label, readyState: 'live', muted: false, onended: null, onmute: null, onunmute: null, stopped: 0, recs: new Set(),
    stop() { if (t.readyState !== 'ended') { t.readyState = 'ended'; t.stopped++; t.recs.forEach((r) => r._auto(W.webkit)); } },
    getSettings() { if (W.bad.settings) throw new Error('settings'); return { deviceId: 'secret-id', echoCancellation: W.ec, sampleRate: 48000 }; },
    // 폰 쪽에서 일어나는 일
    end() { t.readyState = 'ended'; t.recs.forEach((r) => r._auto()); if (t.onended) t.onended(); },
    mute() { t.muted = true; if (t.onmute) t.onmute(); },
    unmute() { t.muted = false; if (t.onunmute) t.onunmute(); } };
  W.tracks.push(t);
  return t;
}
function mkStream(label) { const t = mkTrack(label); return { track: t, getTracks: () => [t], getAudioTracks: () => [t] }; }
class FakeMR {
  static isTypeSupported(m) { return m === 'audio/mp4'; }
  constructor(stream) { if (W.bad.recorder) throw err('NotSupportedError'); this.stream = stream; this.state = 'inactive'; this.mimeType = 'audio/mp4;codecs=mp4a'; this.ondataavailable = this.onstop = this.onerror = null; W.recs.push(this); }
  start() {
    if (this.stream.track.readyState === 'ended') throw err('InvalidStateError');
    this.state = 'recording'; this.at = clock.now; this.stream.track.recs.add(this);
    W.maxRec = Math.max(W.maxRec, W.recs.filter((r) => r.state === 'recording').length);
  }
  stop() { if (this.state === 'inactive') throw err('InvalidStateError'); this._auto(); }
  _auto(lost) {   // lost: 마이크가 먼저 꺼져서 멈췄고, 그때까지의 소리를 주지 않는다(사파리 계열)
    if (this.state === 'inactive') return;
    this.state = 'inactive'; this.stream.track.recs.delete(this);
    const size = lost ? 0 : W.empty ? 100 : Math.round((clock.now - this.at) * 6), mode = W.stopMode;
    if (mode === 'never') return;
    later(20, () => { if (this.ondataavailable) this.ondataavailable({ data: new Blob([new Uint8Array(size)]) }); });
    if (mode === 'data-only') return;
    later(mode === 'late' ? 5000 : 30, () => { if (this.onstop) this.onstop(); });
  }
}
class FakeAC {
  constructor() { if (W.bad.ac) throw new Error('ac'); this.state = W.acState; this.sampleRate = 48000; this.t0 = clock.now; this.onstatechange = null; W.acs.push(this); }
  get currentTime() { return (clock.now - this.t0) / 1000; }
  resume() { if (W.acState === 'running') this.state = 'running'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createMediaStreamSource() { if (W.bad.source) throw new Error('source'); W.srcs++; return { connect() { }, disconnect() { W.srcs--; } }; }
  createAnalyser() {
    let fft = 2048;
    return { get fftSize() { return fft; }, set fftSize(v) { fft = v; },
      getFloatTimeDomainData(b) { if (W.bad.analyser) throw new Error('analyser'); const a = W.amp * (1 - (clock.now / 250 % 7) * 0.001); for (let i = 0; i < b.length; i++) b[i] = i % 2 ? a : -a; } };
  }
}
class FakeOC {
  constructor(c, n, rate) { if (W.minRate && rate < W.minRate) throw new Error('rate'); this.sampleRate = rate; W.oc++; }
  decodeAudioData(ab, ok, no) {
    if (W.decode === 'hang') return undefined;
    if (W.decode === 'fail') { no(new Error('decode')); return undefined; }
    const d = W.decode; ok(d.ch ? { duration: 1, sampleRate: this.sampleRate, length: d.ch[0].length, numberOfChannels: d.ch.length, getChannelData: (i) => new Float32Array(d.ch[i]) } : { duration: d.dur, numberOfChannels: 1, getChannelData: () => new Float32Array([0, d.peak, -d.peak / 2]) }); return undefined;
  }
}
const listeners = {};
function on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }
function fire(ev) { (listeners[ev] || []).forEach((f) => f({ type: ev })); }
function scene(o) {
  clock.now = T0; clock.map.clear();
  for (const k in listeners) delete listeners[k];
  W = Object.assign({ tracks: [], recs: [], acs: [], gum: [], srcs: 0, oc: 0, maxRec: 0, amp: 0.3, ec: false, acState: 'running', stopMode: 'ok', empty: false, bad: {}, active: undefined,
    devs: [], defLabel: '폰 마이크', gumMode: 'ok', decode: { dur: 3, peak: 0.3 }, hidden: false, ua: 'Mozilla/5.0 (Linux; Android 14)' }, o || {});
  G.document = { get hidden() { return W.hidden; }, get visibilityState() { return W.hidden ? 'hidden' : 'visible'; }, addEventListener: on };
  G.addEventListener = on;
  Object.defineProperty(G, 'navigator', { configurable: true, value: {
    get userAgent() { return W.ua; }, platform: '', maxTouchPoints: 5,
    get userActivation() { return W.active === undefined ? undefined : { isActive: W.active }; },
    mediaDevices: { addEventListener: on,
      getUserMedia(c) {
        W.gum.push({ at: clock.now - T0, c, hidden: W.hidden });
        const a = c.audio, id = a && a.deviceId && a.deviceId.exact;
        const mode = typeof W.gumMode === 'function' ? W.gumMode(c, id, W.gum.length) : W.gumMode;
        const give = () => { const d = id ? W.devs.find((x) => x.deviceId === id) : null; const s = mkStream(d ? d.label : W.defLabel); if (W.newMuted) s.track.muted = true; return s; };
        return new Promise((res, rej) => {
          if (mode === 'hang') { W.release = () => res(give()); return; }
          if (typeof mode === 'number') { later(mode, () => res(give())); return; }
          if (mode !== 'ok') { rej(typeof mode === 'string' ? err(mode) : mode); return; }
          if (id && !W.devs.some((x) => x.deviceId === id)) { rej(err('OverconstrainedError', { constraint: 'deviceId' })); return; }
          later(50, () => res(give()));
        });
      },
      enumerateDevices() { if (W.bad.devs === 'hang') return new Promise(() => { }); if (W.bad.devs) return Promise.reject(new Error('devs')); return Promise.resolve(W.devs.map((d) => Object.assign({ kind: 'audioinput' }, d))); } } } });
  G.MediaRecorder = FakeMR; G.AudioContext = FakeAC; G.OfflineAudioContext = FakeOC;
  delete require.cache[require.resolve(REC)]; G.NG = {};
  require(REC);
  const Rec = G.NG.Rec, x = { Rec, blobs: [], alerts: [], states: 0 };
  x.opt = (p) => Object.assign({ segSec: 180, firstSec: 30, onBlob: (b, i) => { x.blobs.push({ size: b.size, i, at: clock.now - T0 }); }, onAlert: (k) => { x.alerts.push(k); }, onState: () => { x.states++; } }, p || {});
  x.start = async (p) => { const q = Rec.start(x.opt(p)); await adv(100); return q; };
  x.run = async (p) => { const q = p; let v, e, done = false; q.then((r) => { v = r; done = true; }, (r) => { e = r; done = true; }); for (let i = 0; i < 4000 && !done; i++) await adv(50); if (!done) throw new Error('끝나지 않음'); if (e) throw e; return v; };
  x.stop = () => x.run(Rec.stop());
  x.live = () => W.tracks.filter((t) => t.readyState === 'live').length;
  x.vis = (h) => { W.hidden = h; fire('visibilitychange'); };
  x.count = (k) => x.alerts.filter((a) => a === k).length;
  // 끝난 뒤 남은 것이 없어야 한다: 살아 있는 마이크, 재던 연결, 돌고 있는 타이머
  x.clean = async () => { await adv(20000); assert.strictEqual(x.live(), 0, '마이크가 열린 채 남음'); assert.strictEqual(W.srcs, 0, '소리 재기 연결이 남음'); assert.strictEqual(clock.map.size, 0, '타이머가 남음'); assert.ok(W.acs.length <= 1, 'AudioContext 가 둘 이상'); assert.ok(W.gum.every((g) => !g.hidden), '화면이 안 보일 때 마이크 요청'); };
  return x;
}

const tests = [];
const test = (name, f) => tests.push([name, f]);
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' ≉ ' + b);

// ---------- 계산 ----------
test('계산: dB·막대·백분위·구간 통계', () => {
  const t = scene().Rec._t;
  assert.strictEqual(t.db(1), 0); near(t.db(0.5), -6.02, 0.01); assert.strictEqual(t.db(0), -100); assert.strictEqual(t.db(NaN), -100);
  assert.strictEqual(t.lvl(-60), 0); assert.strictEqual(t.lvl(-30), 0.5); assert.strictEqual(t.lvl(3), 1); assert.strictEqual(t.lvl(-90), 0); assert.strictEqual(t.lvl(NaN), 0);
  assert.strictEqual(t.pct([], 0.5), 0); assert.strictEqual(t.pct([3, 1, 2], 0.5), 2); near(t.pct([0, 10], 0.95), 9.5, 1e-9);
  const p = t.pollOf(new Float32Array([0, 1, -1, 0.5]), 1, false);
  assert.strictEqual(p.n, 3); assert.strictEqual(p.pk, 1); assert.strictEqual(p.clip, 2); near(p.rms, Math.sqrt(2.25 / 3), 1e-6);
  near(t.pollOf(new Uint8Array([128, 192]), 0, true).pk, 0.5, 1e-9);
  const sg = t.segNew(5);
  for (let i = 0; i < 8; i++) t.segAdd(sg, { n: 100, pk: i < 4 ? 0.5 : 0.001, rms: i < 4 ? 0.1 : 0.0005, clip: i === 0 ? 10 : 0 });
  t.segAdd(sg, { n: 0, pk: 9, rms: 9 }); t.segAdd(null, {});
  const o = t.segOut(sg, 2000);
  assert.strictEqual(o.n, 8); assert.strictEqual(o.peak, 0.5); assert.strictEqual(o.act, 0.5); near(o.clip, 10 / 800, 1e-9); assert.strictEqual(o.metered, true);
  assert.strictEqual(t.segOut(sg, 4000).metered, false); assert.strictEqual(t.segOut(null, 1000).metered, false);
});
test('계산: 내장·바깥 마이크 이름, 재시도 간격, 공백 셈', () => {
  const t = scene().Rec._t;
  assert.deepStrictEqual(['iPhone 마이크', 'iPad Microphone', 'Built-in', 'MacBook 내장'].map(t.isBuiltin), [true, true, true, true]);
  assert.strictEqual(t.isBuiltin('Wireless Microphone RX'), false); assert.strictEqual(t.isExtName('Wireless microphone RX'), true); assert.strictEqual(t.isExtName('Speakerphone'), false);
  assert.strictEqual(t.isIOS('Mozilla/5.0 (iPhone; CPU)', '', 5), true); assert.strictEqual(t.isIOS('Mozilla/5.0 (Macintosh; Intel)', 'MacIntel', 5), true); assert.strictEqual(t.isIOS('Mozilla/5.0 (Macintosh; Intel)', 'MacIntel', 0), false);
  const l = [{ deviceId: 'a', label: 'iPhone 마이크' }, { deviceId: 'b', label: 'ABC-1' }];
  assert.strictEqual(t.extCands(l, true).length, 1); assert.strictEqual(t.extCands(l, false).length, 0);
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 9].map(t.backoff), [0, 2000, 5000, 10000, 20000, 30000, 30000]);
  assert.strictEqual(t.gapOf([{ t: 0 }, { t: 1000, muted: true }, { t: 4000 }, { t: 6000 }]), 3000);
  assert.strictEqual(t.gapOf([{ t: 0, hidden: true }, { t: 60000 }]), 0, '재워진 동안 입력이 멀쩡했으면 세지 않는다');
  assert.strictEqual(t.gapOf([{ t: 0, hidden: true }, { t: 60000, muted: true }]), 60000);
  assert.strictEqual(t.gapOf([{ t: 0, down: true }, { t: 200 }]), 200);
  assert.strictEqual(t.gapStep({ t: 5 }, { t: 1 }), 0);
});

// ---------- 기본 흐름 ----------
test('시작 → 구간 → 멈춤: 구간마다 한 번, 마지막 구간까지, 녹음기는 한 번에 하나', async () => {
  const x = scene(); assert.strictEqual(await x.start(), true);
  assert.strictEqual(W.gum.length, 1);
  assert.deepStrictEqual(W.gum[0].c.audio, { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 } });
  await adv(400000); await x.stop();
  assert.strictEqual(x.blobs.length, 4);   // 30초, 180초, 180초, 나머지
  assert.deepStrictEqual(x.blobs.map((b) => Math.round(b.i.ms / 1000)), [30, 180, 180, 10]);
  assert.strictEqual(W.maxRec, 1); assert.strictEqual(W.recs.length, 4);
  const i = x.blobs[1].i;
  assert.strictEqual(i.metered, true); near(i.peak, 0.3, 0.01); near(i.rms95, 0.3, 0.01); assert.strictEqual(i.act, 1); assert.strictEqual(i.clip, 0); assert.strictEqual(i.label, '폰 마이크'); assert.strictEqual(i.raw, true); assert.strictEqual(i.mutedMs, 0);
  assert.strictEqual(i.at, T0 + x.blobs[0].at);
  const n = x.Rec.inputInfo(); assert.deepStrictEqual(n, { label: '폰 마이크', raw: true, ec: false, rate: 48000, mime: 'audio/mp4', fell: false });
  assert.ok(!JSON.stringify([n, x.Rec.log()]).includes('secret-id'));
  assert.deepStrictEqual(x.Rec.log().map((l) => l.k).filter((k) => k !== 'seg'), ['start', 'input', 'stop']);
  assert.ok(x.Rec.gapMs() < 500); assert.deepStrictEqual(x.alerts, ['speech']);
  await x.clean(); assert.strictEqual(x.blobs.length, 4);
});
test('시작이 겹쳐 불려도 한 번만, 시작하는 중에 끄면 마이크를 닫는다', async () => {
  const x = scene(), a = x.Rec.start(x.opt()), b = x.Rec.start(x.opt()); await adv(100);
  assert.deepStrictEqual([await a, await b], [true, true]); assert.strictEqual(W.gum.length, 1); assert.strictEqual(W.recs.length, 1);
  await x.stop(); await x.clean();
  const y = scene(), p = y.Rec.start(y.opt()); y.Rec.stop(); const q = y.Rec.start(y.opt()); await adv(300);
  assert.strictEqual(await p, false); assert.strictEqual(await q, true, '거둔 시작 뒤의 새 시작은 된다'); assert.strictEqual(y.live(), 1);
  await y.stop(); await y.clean();
});
test('허용을 8초 안에 받지 못하면 false, 늦게 온 마이크는 바로 닫는다', async () => {
  const x = scene({ gumMode: 'hang' }), p = x.Rec.start(x.opt()); await adv(8100);
  assert.strictEqual(await p, false); assert.strictEqual(x.Rec.error(), '마이크 허용을 기다리다 시작하지 못했습니다. 화면에 뜬 마이크 허용 창을 확인하세요.');
  W.release(); await adv(10); assert.strictEqual(W.tracks.length, 1); assert.strictEqual(x.live(), 0); assert.strictEqual(x.Rec.isOn(), false);
  W.gumMode = 'ok'; assert.strictEqual(await x.start(), true); await x.stop(); await x.clean();
});
test('권한 거절은 바로 false', async () => {
  const x = scene({ gumMode: 'NotAllowedError' }); assert.strictEqual(await x.start(), false); assert.ok(/권한/.test(x.Rec.error())); assert.strictEqual(W.gum.length, 1); await x.clean();
});
test('원음 조건이 안 되면 폰 처리 → 조건 없이', async () => {
  const x = scene({ gumMode: (c) => (c.audio === true ? 'ok' : 'TypeError') }); assert.strictEqual(await x.start(), true);
  assert.deepStrictEqual(W.gum.map((g) => (g.c.audio === true ? 'bare' : g.c.audio.echoCancellation)), [false, true, 'bare']); assert.strictEqual(x.Rec.inputInfo().raw, false);
  await x.stop(); await x.clean();
});
test('화면이 안 보일 때 시작: 보일 때까지 기다렸다 요청하고, 끝내 안 보이면 false', async () => {
  const x = scene({ hidden: true }), p = x.Rec.start(x.opt()); await adv(3000); assert.strictEqual(W.gum.length, 0);
  x.vis(false); await adv(500); assert.strictEqual(await p, true); await x.stop(); await x.clean();
  const y = scene({ hidden: true }), q = y.Rec.start(y.opt()); await adv(9000); assert.strictEqual(await q, false); assert.ok(y.Rec.error()); await y.clean();
});

// ---------- 끊김과 되살리기 ----------
test('입력 꺼짐(보이는 화면): 3초 뒤 다시 잡고 이어서 녹음', async () => {
  const x = scene(); await x.start(); await adv(10000);
  W.tracks[0].mute(); await adv(2500); assert.strictEqual(W.gum.length, 1); await adv(1500);
  assert.strictEqual(W.gum.length, 2); assert.strictEqual(x.live(), 1); assert.strictEqual(W.tracks[0].readyState, 'ended');
  assert.strictEqual(x.count('micback'), 1); assert.strictEqual(x.blobs.length, 1, '끊기기 전 조각을 넘긴다'); near(x.Rec.gapMs(), 3150, 400);
  assert.strictEqual(x.Rec.needTap(), false); await adv(60000); assert.strictEqual(W.gum.length, 2);
  await x.stop(); assert.strictEqual(W.maxRec, 1); await x.clean();
});
test('잠깐 꺼졌다 스스로 돌아오면 다시 잡지 않는다', async () => {
  const x = scene(); await x.start(); await adv(5000); W.tracks[0].mute(); await adv(2000); W.tracks[0].unmute(); await adv(20000);
  assert.strictEqual(W.gum.length, 1); assert.strictEqual(x.count('micback'), 0); await x.stop(); await x.clean();
});
test('화면이 꺼진 동안에는 마이크를 요청하지 않고, 보이면 1.5초 뒤 다시 잡는다', async () => {
  const x = scene({ active: false }); await x.start(); await adv(40000);
  x.vis(true); W.tracks[0].mute(); await adv(120000); fire('devicechange'); x.Rec.reset(); x.Rec.heal(); await adv(2000);
  assert.strictEqual(W.gum.length, 1);
  x.vis(false); x.Rec.heal(); await adv(1000); assert.strictEqual(W.gum.length, 1, '스스로 돌아올 시간을 준다'); await adv(700); assert.strictEqual(W.gum.length, 2);
  await adv(3000); assert.strictEqual(x.count('micback'), 1); near(x.Rec.gapMs(), 123600, 600);
  await adv(1000); x.vis(true); await adv(5000); x.vis(false); await adv(5000); assert.strictEqual(W.gum.length, 2, '다음에 화면을 켰을 때 괜히 또 잡지 않는다');
  await x.stop(); await x.clean();
});
test('화면이 꺼진 사이 꺼졌다가 켜지며 돌아온 입력은 그대로 쓴다', async () => {
  const x = scene(); await x.start(); x.vis(true); W.tracks[0].mute(); await adv(60000); x.vis(false); await adv(800); W.tracks[0].unmute(); await adv(10000);
  assert.strictEqual(W.gum.length, 1); await x.stop(); await x.clean();
});
test('입력이 끝나고 다시 잡기도 실패: 간격을 늘려 계속, 두 번 실패하면 needtap 한 번, 누르면 바로 이어진다', async () => {
  const x = scene(); await x.start(); await adv(10000);
  W.gumMode = 'NotReadableError'; const t = clock.now - T0; W.tracks[0].end(); await adv(100);
  assert.strictEqual(x.count('needtap'), 0); assert.strictEqual(x.Rec.needTap(), false); await adv(100000);
  const at = W.gum.slice(1).map((g) => Math.round((g.at - t) / 1000)); assert.deepStrictEqual(at, [0, 2, 7, 17, 37, 67, 97]);
  assert.strictEqual(x.count('needtap'), 1); assert.strictEqual(x.Rec.needTap(), true); assert.strictEqual(x.Rec.isOn(), true); assert.strictEqual(x.count('lost'), 0);
  assert.strictEqual(x.blobs.length, 1, '끊기기 전 소리는 넘어갔다');
  W.gumMode = 'ok'; W.active = true; const n = W.gum.length; x.Rec.heal(); assert.strictEqual(W.gum.length, n + 1, '누른 그 순간에 요청한다'); await adv(200);
  assert.strictEqual(x.count('micback'), 1); assert.strictEqual(x.Rec.needTap(), false); near(x.Rec.gapMs(), 100200, 400);
  await adv(60000); assert.strictEqual(W.gum.length, n + 1); await x.stop(); assert.strictEqual(x.blobs.length, 2); assert.strictEqual(W.maxRec, 1);
  const ks = x.Rec.log().map((l) => l.k); ['ended', 'reacq-fail', 'needtap', 'reacq-ok', 'seg', 'stop'].forEach((k) => assert.ok(ks.includes(k), k)); await x.clean();
});
test('다시 잡았는데 계속 꺼져 있는 입력(통화 중)도 실패로 센다', async () => {
  const x = scene(); await x.start(); await adv(5000); W.newMuted = true; W.tracks[0].mute(); await adv(20000);
  assert.strictEqual(x.count('needtap'), 1); assert.strictEqual(x.count('micback'), 0); assert.strictEqual(x.live(), 1);
  W.newMuted = false; await adv(30000); assert.strictEqual(x.count('micback'), 1); await x.stop(); await x.clean();
});
test('전화(앱이 보임): 벨이나 통화가 얼마나 길었든 끝나면 늦어도 30초 안에 이어지고, 전화 전까지의 소리는 남는다', async () => {
  // 통화하는 동안 다시 달라고 하면 폰이 거절하거나, 꺼진 채로 준다. 끊은 뒤 꺼져 있던 입력은 스스로 돌아오지 않는다
  for (const muted of [false, true]) for (const sec of [2, 12, 43, 180]) {
    const x = scene({ active: false }); await x.start(); await adv(60000); const at = clock.now - T0, w = (muted ? '꺼진 채로 줌 ' : '거절 ') + sec + '초'; W.gumMode = muted ? 'ok' : 'NotReadableError'; W.newMuted = muted; W.tracks[0].mute(); await adv(sec * 1000);
    W.gumMode = 'ok'; W.newMuted = false; let n = 0; while (!W.tracks.some((t) => t.readyState === 'live' && !t.muted) && n < 400) { await adv(100); n++; }
    assert.ok(n <= 300, w + ': ' + n / 10 + '초 뒤'); await adv(20000); assert.strictEqual(x.Rec.needTap(), false, w); near(x.Rec.gapMs(), (sec + n / 10) * 1000, 700, w); await x.stop();
    const kept = x.blobs.reduce((s, b) => s + Math.max(0, Math.min(b.at, at) - (b.at - b.i.ms)), 0); assert.ok(kept >= at - 1000, w + ': 전화 전 ' + at + 'ms 가운데 ' + kept); await x.clean();   // 넘어온 구간들이 전화 전의 시각을 얼마나 덮는가
  }
});
test('되살리는 중 8초 무응답: needtap, 늦게 온 마이크는 닫고 새로 잡는다', async () => {
  const x = scene(); await x.start(); await adv(5000); W.gumMode = 'hang'; W.tracks[0].end(); await adv(8200);
  assert.strictEqual(x.Rec.needTap(), true); assert.strictEqual(x.count('needtap'), 1); assert.strictEqual(x.live(), 0); await adv(20000); assert.strictEqual(W.gum.length, 2, '허용 창이 떠 있는 동안 요청을 쌓지 않는다');
  W.gumMode = 'ok'; W.release(); await adv(500); assert.strictEqual(x.live(), 1); assert.strictEqual(x.count('micback'), 1); await x.stop(); await x.clean();
});
test('다시 잡기가 10초 넘게 걸리면 풀고, 버린 결과는 닫는다', async () => {
  const x = scene({ devs: [{ deviceId: 'w', label: 'Wireless RX' }] }); await x.Rec.setPref({ id: 'w', label: 'Wireless RX' }); await x.start(); await adv(5000);
  // 고른 기기는 바로 실패 → 목록 3초 → 기본 마이크 7.9초 → 목록 3초: 모두 더해 10초를 넘긴다
  W.devs = []; W.bad.devs = 'hang'; W.gumMode = (c, id) => (id ? err('NotFoundError') : 7900);
  W.tracks[0].end(); await adv(11500); assert.ok(x.Rec.log().some((l) => l.v === 'StuckError')); await adv(3000); assert.strictEqual(x.live(), 0, '버린 결과는 닫는다');
  W.gumMode = 'ok'; W.bad.devs = false; await adv(60000);
  assert.strictEqual(x.live(), 1); assert.strictEqual(x.Rec.needTap(), false); const n = x.blobs.length; await adv(200000); assert.ok(x.blobs.length > n); await x.stop(); await x.clean();
});
test('다시 잡는 중에 끄면 새로 온 마이크를 닫는다', async () => {
  const x = scene(); await x.start(); await adv(5000); W.gumMode = 3000; W.tracks[0].end(); await adv(100); await x.stop(); assert.strictEqual(x.blobs.length, 1); await x.clean(); assert.strictEqual(W.tracks.length, 2);
});
test('빈 구간이 나오면 한 번 만에 다시 잡고, 알리고, 공백으로 센다', async () => {
  const x = scene({ empty: true }); await x.start({ segSec: 60, firstSec: 30 }); await adv(29000); assert.strictEqual(W.gum.length, 1); await adv(2000);
  assert.strictEqual(W.gum.length, 2); assert.strictEqual(x.count('lostseg'), 1); assert.strictEqual(x.blobs.length, 0); near(x.Rec.gapMs(), 30000, 500);
  W.empty = false; await adv(65000); assert.strictEqual(x.blobs.length, 1); assert.strictEqual(x.count('lostseg'), 1); assert.strictEqual(W.gum.length, 2); near(x.Rec.gapMs(), 30000, 500);
  W.empty = true; await adv(20000); await x.stop(); assert.strictEqual(x.count('lostseg'), 1, '끈 뒤에는 알리지 않는다'); assert.ok(x.Rec.gapMs() > 45000, '마지막 구간이 비어도 공백에 들어간다'); assert.strictEqual(W.maxRec, 1); await x.clean();
});
test('빈 구간: 아주 짧은 것은 두 번 이어질 때만, 통화로 꺼져 있던 동안은 두 번 세지 않는다', async () => {
  const x = scene({ empty: true }); await x.start(); await adv(2000); W.recs[0]._auto(); await adv(200); assert.strictEqual(W.gum.length, 1); assert.strictEqual(x.count('lostseg'), 0); await adv(1500); W.recs[1]._auto(); await adv(200); assert.strictEqual(W.gum.length, 2); await x.stop(); await x.clean();
  const y = scene({ empty: true, active: false }); await y.start(); y.vis(true); W.tracks[0].mute(); await adv(30500); assert.strictEqual(y.count('lostseg'), 0); near(y.Rec.gapMs(), 30500, 600); await y.stop(); await y.clean();
});

test('비어 있던 때를 시각으로도 준다: 더하면 gapMs 와 같고, 지금 비어 있으면 그것까지. 새로 켜면 비운다', async () => {
  const x = scene({ active: false }), sum = () => x.Rec.holes().reduce((a, h) => a + h[1] - h[0], 0); await x.start(); await adv(40000); assert.deepStrictEqual(x.Rec.holes(), []);
  const a = clock.now; x.vis(true); W.tracks[0].mute(); await adv(120000); let h = x.Rec.holes(); assert.strictEqual(h.length, 1, '아직 끊긴 채'); near(h[0][0], a, 400); assert.strictEqual(h[0][1], clock.now); near(sum(), x.Rec.gapMs(), 400);
  x.vis(false); await adv(6000); h = x.Rec.holes(); assert.strictEqual(h.length, 1, '마이크를 다시 잡는 사이까지 하나로'); near(h[0][0], a, 400); near(h[0][1], a + 121700, 600); near(sum(), x.Rec.gapMs(), 400);
  h[0][0] = 0; near(x.Rec.holes()[0][0], a, 400, '준 것을 고쳐도 그대로'); await adv(60000); const b = clock.now; W.gumMode = 'NotReadableError'; W.tracks[1].end(); await adv(30000); W.gumMode = 'ok'; x.Rec.heal(); await adv(3000);
  h = x.Rec.holes(); assert.strictEqual(h.length, 2); near(h[1][0], b, 400); await x.stop(); near(sum(), x.Rec.gapMs(), 600); assert.strictEqual(x.Rec.holes().length, 2, '끈 뒤에도 남는다'); await x.start(); assert.deepStrictEqual(x.Rec.holes(), []); await x.stop(); await x.clean();
  const y = scene({ empty: true }); await y.start({ segSec: 60, firstSec: 30 }); const c = clock.now; await adv(31000); h = y.Rec.holes(); assert.strictEqual(h.length, 1, '소리가 담기지 않은 구간'); near(h[0][0], c - 100, 200); near(h[0][1] - h[0][0], 30000, 400); W.empty = false; await adv(5000); await y.stop(); await y.clean();
});
test('적는 일은 앱에도 그때그때 알려 준다. 앱이 받다가 실패해도 녹음은 그대로다', async () => {
  const x = scene(), got = []; x.Rec.onLog = (k, v) => { got.push([k, v]); throw new Error('저장소가 찼다'); }; await x.start(); await adv(12000); x.vis(true); await adv(3000); x.vis(false); W.tracks[0].end(); await adv(5000); await x.stop();
  assert.deepStrictEqual(got, x.Rec.log().map((l) => [l.k, l.v])); ['start', 'hidden', 'visible', 'ended', 'reacq-ok', 'stop'].forEach((k) => assert.ok(got.some((g) => g[0] === k), k)); assert.strictEqual(x.count('micback'), 1); x.Rec.onLog = null; await x.clean();
});

// ---------- 화면이 꺼질 때: 받은 데까지 바로 넘긴다 ----------
test('화면이 꺼지면 10초 넘은 구간을 바로 끊어 넘기고 녹음은 이어진다(20초에 한 번, 새 마이크 요청 없음)', async () => {
  const x = scene(); await x.start(); await adv(35000); assert.strictEqual(x.blobs.length, 1);
  x.vis(true); await adv(100); assert.strictEqual(x.blobs.length, 1, '10초가 안 된 구간은 그대로'); x.vis(false); await adv(20000);
  x.vis(true); await adv(100); assert.strictEqual(x.blobs.length, 2, '넘어온 구간'); near(x.blobs[1].i.ms, 25100, 300); assert.strictEqual(x.live(), 1); assert.strictEqual(W.recs.filter((r) => r.state === 'recording').length, 1);
  x.vis(false); await adv(12000); x.vis(true); await adv(100); assert.strictEqual(x.blobs.length, 2, '20초 안에는 또 끊지 않는다'); x.vis(false); await adv(9000); x.vis(true); await adv(100); assert.strictEqual(x.blobs.length, 3);
  await adv(200000); assert.strictEqual(x.blobs.length, 4, '화면이 꺼진 채로도 계속 녹음한다'); assert.strictEqual(W.gum.length, 1); assert.strictEqual(W.maxRec, 1); assert.ok(x.Rec.gapMs() < 1000); assert.strictEqual(x.count('lostseg'), 0);
  x.vis(false); await adv(3000); await x.stop(); await x.clean();
});
test('화면이 꺼져도 말로 기록하던 짧은 녹음은 건드리지 않는다', async () => {
  const x = scene(); await x.start(); await adv(12000); await x.Rec.clipStart(); const c = W.recs[W.recs.length - 1]; await adv(3000); x.vis(true); await adv(1000);
  assert.strictEqual(x.blobs.length, 1); assert.strictEqual(c.state, 'recording'); assert.strictEqual(x.Rec.clipOn(), true); x.vis(false); await adv(1000); near((await x.run(x.Rec.clipStop())).size, 30000, 1000); await x.stop(); await x.clean();
});
test('화면이 꺼지는 순간 녹음기를 새로 켜지 못해도, 다시 보이면 이어진다', async () => {
  const x = scene(); await x.start(); await adv(15000); W.bad.recorder = true; x.vis(true); await adv(20000); assert.strictEqual(x.blobs.length, 1); W.bad.recorder = false; x.vis(false); await adv(6000);
  assert.strictEqual(W.recs.filter((r) => r.state === 'recording').length, 1); assert.ok(x.Rec.gapMs() > 0); await adv(200000); assert.ok(x.blobs.length >= 2); await x.stop(); await x.clean();
});
test('마구 섞기: 꺼짐·화면·끝남·늦거나 오지 않는 onstop 이 섞여도, 정상으로 돌아오면 녹음기 하나가 돈다', async () => {
  for (let seed = Number(process.env.PT_SEED) || 1, end = seed + (Number(process.env.PT_SEEDS) || 40); seed < end; seed++) {
    let k = seed * 7919; const rnd = (n) => { k = (Math.imul(k, 1103515245) + 12345) & 0x7fffffff; return (k >> 8) % n; };
    const x = scene({ active: false }), tag = 'seed ' + seed; await x.start({ segSec: 60 }); const did = [];
    for (let i = 0; i < 25; i++) {
      const t = W.tracks[W.tracks.length - 1], op = rnd(11); did.push(op);
      if (op === 0) t.mute(); else if (op === 1) t.unmute(); else if (op === 2) x.vis(true); else if (op === 3) x.vis(false); else if (op === 4) t.end();
      else if (op === 5) W.stopMode = ['ok', 'late', 'never', 'data-only'][rnd(4)]; else if (op === 6) W.gumMode = ['ok', 'NotReadableError', 3000][rnd(3)]; else if (op === 7) { const r = W.recs[W.recs.length - 1]; r._auto(); }
      else if (op === 8) x.Rec.reset(); else if (op === 9) x.Rec.heal(); else W.empty = !W.empty;
      await adv([50, 700, 2500, 12000, 25000][rnd(5)]);
    }
    W.stopMode = 'ok'; W.gumMode = 'ok'; W.empty = false; const tl = W.tracks[W.tracks.length - 1]; if (tl.muted) tl.unmute(); if (W.hidden) x.vis(false);
    await adv(75000); if (!W.recs.some((r) => r.state === 'recording')) await adv(200);   // 마침 구간이 바뀌는 순간이면 다음 녹음기까지만 기다린다
    const m = tag + ' ' + did.join(',');
    assert.strictEqual(W.recs.filter((r) => r.state === 'recording').length, 1, m); assert.strictEqual(x.live(), 1, m); assert.strictEqual(x.Rec.isOn(), true, m); assert.ok(W.gum.every((q) => !q.hidden), m); assert.strictEqual(W.maxRec, 1, m);
    const n = x.blobs.length, gp = x.Rec.gapMs(); await adv(65000); assert.ok(x.blobs.length > n, m + ' 구간이 계속 넘어온다'); assert.ok(x.Rec.gapMs() - gp < 1000, m); await x.stop(); await x.clean();
  }
});

// ---------- 녹음기 이상 ----------
test('onstop 이 오지 않아도 3초 뒤 다음 구간, 받은 소리는 한 번 넘긴다', async () => {
  const x = scene({ stopMode: 'data-only' }); await x.start(); await adv(30000 + 2800); assert.strictEqual(W.recs.length, 1); await adv(400); assert.strictEqual(W.recs.length, 2);
  await adv(11000); assert.strictEqual(x.blobs.length, 1); near(x.blobs[0].i.ms, 30000, 50);
  W.stopMode = 'late'; await adv(180000); W.stopMode = 'ok'; await adv(20000); assert.strictEqual(x.blobs.length, 2, '늦은 onstop 은 한 번만'); await x.stop(); assert.strictEqual(x.blobs.length, 3); assert.strictEqual(W.maxRec, 1); await x.clean();
});
test('끌 때 onstop 이 늦으면 2.5초에 끝나고, 그 구간은 새로 시작한 다른 수업이 아니라 원래 수업으로 간다', async () => {
  const x = scene({ stopMode: 'late' }), b2 = []; await x.start(); await adv(20000); await x.stop(); assert.strictEqual(x.blobs.length, 0); assert.strictEqual(x.live(), 0);
  W.stopMode = 'ok'; await x.start({ onBlob: (b) => b2.push(b) }); await adv(10000); assert.strictEqual(x.blobs.length, 1); assert.strictEqual(b2.length, 0);
  assert.strictEqual(x.Rec.log().filter((l) => l.k === 'seg').length, 0); await x.stop(); assert.strictEqual(b2.length, 1); assert.strictEqual(x.blobs.length, 1); await x.clean();
});
test('녹음기가 저절로 멈춰도(입력은 살아 있음) 이어서 녹음', async () => {
  const x = scene(); await x.start(); await adv(10000); W.recs[0]._auto(); await adv(100); assert.strictEqual(W.recs.length, 2); assert.strictEqual(x.blobs.length, 1);
  W.stopMode = 'data-only'; W.recs[1].at = clock.now - 9000; W.recs[1]._auto(); await adv(2100); assert.strictEqual(W.recs.length, 3); W.stopMode = 'ok'; await adv(14000); assert.strictEqual(x.blobs.length, 2, '신호 없이 멈춘 구간도 넘긴다'); await x.stop(); await x.clean();
});
test('마지막 구간이 마무리되는 중에 꺼도 그 구간을 기다린다', async () => {
  const x = scene(); await x.start({ segSec: 20, firstSec: 20 }); W.recs[0]._auto(); const at = clock.now; await x.stop(); assert.ok(clock.now - at >= 30);
  await adv(100); assert.strictEqual(x.Rec.log().filter((l) => l.k === 'seg').length, 1); await x.clean();
});

// ---------- 덧붙인 기능의 오류는 녹음을 막지 않는다 ----------
for (const [nm, bad] of [['AudioContext', { ac: true }], ['연결', { source: true }], ['재기', { analyser: true }], ['설정 읽기', { settings: true }], ['기기 목록', { devs: true }], ['기기 목록 무응답', { devs: 'hang' }]]) {
  test('오류 견디기: ' + nm, async () => {
    const x = scene({ bad }); assert.strictEqual(await x.start(), true); await adv(220000); await x.stop(); assert.strictEqual(x.blobs.length, 3);
    if (bad.ac || bad.source || bad.analyser) { assert.ok(x.blobs.every((b) => b.i.metered === false)); assert.ok(!x.alerts.includes('dead') && !x.alerts.includes('nospeech')); assert.strictEqual(x.Rec.level(), null); }
    await x.clean();
  });
}
test('오류 견디기: 앱의 콜백이 모두 오류를 내도 녹음은 계속', async () => {
  const x = scene({ amp: 0 }), boom = () => { throw new Error('app'); }; let n = 0;
  await x.start({ onBlob: () => { n++; throw new Error('app'); }, onAlert: boom, onState: boom }); await adv(400000); W.amp = 1; await adv(5000); await x.stop(); assert.strictEqual(n, 4); await x.clean();
});

// ---------- 소리 크기와 알림 ----------
test('무입력: 10초에 한 번 dead, 다시 들어오면 speech, 재기 연결은 하나', async () => {
  const x = scene({ amp: 0 }); await x.start(); await adv(9500); assert.strictEqual(x.count('dead'), 0); await adv(1000); assert.strictEqual(x.count('dead'), 1); assert.strictEqual(x.Rec.levelInfo().dead, true); assert.strictEqual(x.Rec.level(), 0);
  await adv(15000); assert.strictEqual(x.count('dead'), 1); assert.strictEqual(x.count('speech'), 0); assert.strictEqual(W.srcs, 1);
  W.amp = 0.2; await adv(500); assert.strictEqual(x.count('speech'), 1); const li = x.Rec.levelInfo(); assert.strictEqual(li.dead, false); assert.strictEqual(li.speech, true); near(li.db, -14, 0.5);
  await adv(5000); assert.strictEqual(x.blobs[0].i.metered, true); W.amp = 0; await adv(11000); assert.strictEqual(x.count('dead'), 2);
  await adv(200000); assert.deepStrictEqual([x.count('nospeech'), x.Rec.levelInfo().dead], [0, true], '소리가 아예 없는 동안에는 말소리가 없다는 경고로 바꾸지 않는다');
  W.active = true; const n = W.gum.length; x.Rec.heal(); assert.strictEqual(W.gum.length, n + 1, '경고를 누르면 마이크를 새로 잡는다'); await x.stop(); await x.clean();
});
test('화면이 안 보이거나 입력이 꺼졌거나 재기가 멈췄으면 경고하지 않는다', async () => {
  const x = scene({ amp: 0 }); await x.start(); x.vis(true); await adv(170000); assert.strictEqual(x.count('dead') + x.count('nospeech') + x.count('clip'), 0); await x.stop(); await x.clean();
  const y = scene({ amp: 0, acState: 'suspended' }); await y.start(); await adv(200000); assert.strictEqual(y.count('dead') + y.count('nospeech'), 0); assert.strictEqual(y.count('meter'), 1); assert.strictEqual(y.blobs[0].i.metered, false); assert.strictEqual(y.Rec.level(), null); assert.strictEqual(y.Rec.levelInfo().db, null); await y.stop(); await y.clean();
});
test('말소리 없음 120초에 한 번, 깨짐은 60초에 한 번까지', async () => {
  const x = scene({ amp: 0.005 }); await x.start(); await adv(118000); assert.strictEqual(x.count('nospeech'), 0); await adv(60000); assert.strictEqual(x.count('nospeech'), 1); assert.strictEqual(x.count('dead'), 0);
  W.amp = 1; await adv(2000); assert.strictEqual(x.count('clip'), 1); assert.strictEqual(x.Rec.levelInfo().clip, true); await adv(50000); assert.strictEqual(x.count('clip'), 1); await adv(15000); assert.strictEqual(x.count('clip'), 2);
  W.amp = 0.1; await adv(3000); assert.strictEqual(x.Rec.levelInfo().clip, false); await x.stop(); await x.clean();
  const y = scene({ amp: 0 }); await y.start(); await adv(150000); assert.deepStrictEqual([y.count('dead'), y.count('nospeech')], [1, 0]); W.amp = 0.005; await adv(100000); assert.strictEqual(y.count('nospeech'), 0); await adv(30000); assert.strictEqual(y.count('nospeech'), 1, '소리는 들어오는데 말이 없으면 그때부터 센다'); await y.stop(); await y.clean();
  const z = scene({ amp: 0.005 }); await z.start(); await adv(125000); assert.strictEqual(z.count('nospeech'), 1); W.amp = 0; await adv(12000); assert.strictEqual(z.count('dead'), 1); W.amp = 0.005; await adv(100000); assert.strictEqual(z.count('nospeech'), 1); await adv(30000); assert.strictEqual(z.count('nospeech'), 2, '송신기를 껐다 켠 뒤에도 말소리가 없으면 다시 알린다'); await z.stop(); await z.clean();
});
test('무음인 채로 끊겼다 스스로 돌아왔다: 이어졌다고 알린 뒤에도 소리가 없으면 다시 알린다', async () => {
  const x = scene({ amp: 0 }); await x.start(); await adv(12000); assert.strictEqual(x.count('dead'), 1); W.gumMode = 'NotReadableError'; W.tracks[0].mute(); await adv(12000); assert.strictEqual(x.count('needtap'), 1); W.tracks[0].unmute(); await adv(3000);
  assert.deepStrictEqual([x.count('micback'), x.live(), x.count('dead'), x.Rec.levelInfo().dead], [1, 1, 1, false]); await adv(9000); assert.deepStrictEqual([x.count('dead'), x.Rec.levelInfo().dead], [2, true]); await x.stop(); await x.clean();
});

// ---------- 마이크 고르기 ----------
const RX = { deviceId: 'rx1', label: 'Wireless Microphone RX' }, PH = { deviceId: 'ph', label: '폰 마이크' };
test('자동: 바깥 마이크가 하나면 한 번 넘어가고, 짧은 첫 조각은 넘기지 않는다', async () => {
  const x = scene({ devs: [PH, RX] }); await x.start(); await adv(400); assert.strictEqual(x.Rec.label(), RX.label); assert.strictEqual(x.count('extmic'), 1); assert.strictEqual(x.count('changed'), 0); assert.strictEqual(x.live(), 1);
  assert.strictEqual(x.blobs.length, 0); assert.strictEqual(x.Rec.segment().len, 30000); await adv(31000); assert.strictEqual(x.blobs.length, 1); assert.strictEqual(x.blobs[0].i.label, RX.label); assert.strictEqual(W.gum.length, 2);
  // 수신기가 빠지면 폰 마이크로, 다시 꽂으면(식별값이 바뀌어도) 돌아온다
  W.devs = [PH]; W.tracks[1].end(); await adv(300); assert.strictEqual(x.Rec.label(), '폰 마이크'); assert.strictEqual(x.count('changed'), 1); await adv(20000);
  W.devs = [PH, { deviceId: 'rx2', label: RX.label }]; fire('devicechange'); await adv(1200); assert.strictEqual(x.Rec.label(), RX.label); assert.strictEqual(x.count('extmic'), 2); assert.strictEqual(x.live(), 1);
  const n = W.gum.length; fire('devicechange'); await adv(30000); assert.strictEqual(W.gum.length, n); await x.stop(); assert.strictEqual(W.maxRec, 1); await x.clean();
});
test('자동: 넘어가기에 실패하면 지금 마이크로 계속, 후보가 둘이면 바꾸지 않는다', async () => {
  const x = scene({ devs: [PH, RX], gumMode: (c, id) => (id ? 'NotReadableError' : 'ok') }); await x.start(); await adv(35000); assert.strictEqual(x.blobs.length, 1); assert.strictEqual(x.Rec.label(), '폰 마이크'); assert.strictEqual(x.count('extmic'), 0); assert.strictEqual(W.recs.length, 2); assert.strictEqual(x.Rec.needTap(), false); await x.stop(); await x.clean();
  const y = scene({ devs: [RX, { deviceId: 'u', label: 'USB Audio' }] }); await y.start(); await adv(2000); assert.strictEqual(W.gum.length, 1); await y.stop(); await y.clean();
  const z = scene({ devs: [{ deviceId: 'i', label: 'iPhone 마이크' }, { deviceId: 'k', label: 'ABC-1' }], defLabel: 'iPhone 마이크', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' }); await z.start(); await adv(500); assert.strictEqual(z.Rec.label(), 'ABC-1'); await z.stop(); await z.clean();
});
test('고른 마이크: 없으면 폰 마이크(fell), 꽂으면 되찾는다. 녹음 중에 바꾸기', async () => {
  const x = scene({ devs: [PH] }); await x.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await x.start(); assert.strictEqual(x.Rec.fellBack(), true); assert.strictEqual(x.count('fell'), 1);
  await adv(5000); W.devs = [PH, RX]; fire('devicechange'); await adv(1500); assert.strictEqual(x.Rec.fellBack(), false); assert.strictEqual(x.count('micback'), 1); assert.strictEqual(x.Rec.label(), RX.label);
  await adv(5000); const p = x.Rec.setPref({ id: 'ph', label: PH.label, raw: false }); await adv(200); await p; assert.strictEqual(x.Rec.label(), PH.label); assert.strictEqual(W.gum[W.gum.length - 1].c.audio.echoCancellation, true); assert.strictEqual(x.Rec.inputInfo().raw, false); assert.strictEqual(x.live(), 1);
  await x.stop(); assert.strictEqual(W.maxRec, 1); await x.clean();
});
test('고른 마이크가 신호 없이 나타나도 찾아서 돌아간다. 열리지 않는 마이크로는 자꾸 끊지 않는다', async () => {
  const x = scene({ devs: [PH] }); await x.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await x.start(); assert.deepStrictEqual([x.Rec.fellBack(), x.Rec.missed(), x.Rec.seen()], [true, true, [1, 0, 0]]);
  await adv(60000); const n = W.gum.length; assert.strictEqual(x.blobs.length, 1, '없는 동안은 구간을 끊지 않는다');
  W.devs = [PH, { deviceId: 'rx9', label: RX.label }]; await adv(17000);   // devicechange 를 주지 않는 폰
  assert.deepStrictEqual([x.Rec.label(), x.Rec.fellBack(), x.Rec.missed(), x.count('micback'), x.Rec.seen()], [RX.label, false, false, 1, [2, 1, 1]]); assert.ok(W.gum.length > n);
  await adv(60000); const m = W.gum.length; await adv(120000); assert.strictEqual(W.gum.length, m, '되찾은 뒤에는 다시 잡지 않는다'); await x.stop(); assert.strictEqual(W.maxRec, 1); await x.clean();
  // 목록에는 있는데 열리지 않는다: 처음 5분에 다시 잡는 것은 많아야 세 번
  const y = scene({ devs: [PH, RX], gumMode: (c, id) => (id ? 'NotReadableError' : 'ok') }); await y.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await y.start(); assert.strictEqual(y.count('fell'), 1);
  await adv(300000); assert.ok(y.Rec.log().filter((l) => l.k === 'seek').length <= 3, JSON.stringify(y.Rec.log().filter((l) => l.k === 'seek'))); assert.strictEqual(y.count('fell'), 1); await y.stop(); await y.clean();
  // 화면이 꺼진 동안에는 찾지 않는다
  const z = scene({ devs: [PH] }); await z.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await z.start(); z.vis(true); await adv(1000); W.devs = [PH, RX]; const k = W.gum.length; await adv(40000); assert.strictEqual(W.gum.length, k);
  z.vis(false); await adv(6000); assert.strictEqual(z.Rec.label(), RX.label, '화면이 켜지면 바로 찾는다'); await z.stop(); await z.clean();
});
test('고른 마이크가 없으면 하나뿐인 다른 바깥 마이크로, 둘이거나 폰 마이크를 고른 것이면 폰 마이크로', async () => {
  const US = { deviceId: 'u1', label: 'USB Audio' }, two = { deviceId: 'u2', label: 'Lavalier' };
  const x = scene({ devs: [PH, US] }); await x.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await x.start(); await adv(300);
  assert.deepStrictEqual([x.Rec.label(), x.Rec.fellBack(), x.Rec.missed(), x.count('other'), x.count('fell'), x.live()], [US.label, false, true, 1, 0, 1]);
  await adv(40000); assert.strictEqual(x.count('other'), 1); W.devs = [PH, US, RX]; await adv(17000);
  assert.deepStrictEqual([x.Rec.label(), x.Rec.missed(), x.count('micback')], [RX.label, false, 1]); await x.stop(); assert.strictEqual(W.maxRec, 1); await x.clean();
  // 폰이 처음부터 그 마이크를 주면 한 번 더 열지 않는다
  const d = scene({ devs: [PH, US], defLabel: US.label }); await d.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await d.start(); assert.deepStrictEqual([d.Rec.label(), d.count('other'), W.gum.filter((q) => q.c.audio.deviceId && q.c.audio.deviceId.exact === 'u1').length], [US.label, 1, 0]); await d.stop(); await d.clean();
  // 다른 바깥 마이크가 둘이면 고르지 않는다. 폰 마이크로 받다가 하나만 남으면 그것으로
  const y = scene({ devs: [PH, US, two] }); await y.Rec.setPref({ id: 'rx1', label: RX.label, raw: true }); await y.start(); await adv(300); assert.deepStrictEqual([y.Rec.label(), y.Rec.fellBack()], [PH.label, true]);
  W.devs = [PH, US]; await adv(17000); assert.deepStrictEqual([y.Rec.label(), y.Rec.fellBack(), y.count('other'), y.count('micback'), y.Rec.seen()], [US.label, false, 1, 0, [3, 2, 0]], '본 것 가운데 가장 많았던 수를 남긴다'); await y.stop(); await y.clean();
  // 고른 것이 폰 마이크면(이름이 달라져 못 찾아도) 바깥 마이크로 넘기지 않는다
  const z = scene({ devs: [{ deviceId: 'i', label: '내장 마이크' }, US], defLabel: '내장 마이크' }); await z.Rec.setPref({ id: 'old', label: 'iPhone 마이크', raw: true }); await z.start(); await adv(20000); assert.strictEqual(z.Rec.label(), '내장 마이크'); await z.stop(); await z.clean();
});

// ---------- 짧은 녹음·시험 ----------
test('말로 기록: 수업 녹음이 없을 때 직접 열고 닫는다', async () => {
  const x = scene(); assert.strictEqual(x.Rec.clipOn(), false); await x.run(x.Rec.clipStart()); assert.strictEqual(x.Rec.clipOn(), true); await adv(3000); assert.ok(x.Rec.level() > 0);
  const b = await x.run(x.Rec.clipStop()); assert.ok(b.size > 10000); assert.strictEqual(x.Rec.clipOn(), false); assert.strictEqual(x.live(), 0); assert.strictEqual(await x.Rec.clipStop(), null); await x.clean();
});
test('말로 기록: 수업 녹음 중에는 그 마이크를 쓰고 수업 녹음을 건드리지 않는다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.Rec.clipStart(); await adv(3000); assert.ok(await x.run(x.Rec.clipStop())); assert.strictEqual(x.live(), 1); assert.strictEqual(W.gum.length, 1); await adv(30000); assert.strictEqual(x.blobs.length, 1); assert.ok(x.Rec.level() > 0); await x.stop(); await x.clean();
});
test('말로 기록: maxMs 에서 저절로 멈추고 clipStop 이 그 녹음을 돌려준다, 주지 않으면 3분', async () => {
  const x = scene(); let got = null; await x.run(x.Rec.clipStart({ maxMs: 5000, onStop: (b) => { got = b; } })); await adv(6000); assert.strictEqual(x.Rec.clipOn(), false); assert.strictEqual(x.live(), 0); const b = await x.run(x.Rec.clipStop()); near(b.size, 30000, 400); assert.strictEqual(got, b);
  await x.run(x.Rec.clipStart()); await adv(181000); assert.strictEqual(x.live(), 0); await x.clean();
});
test('말로 기록: 마이크가 바뀌면 마이크를 끄기 전에 그 녹음을 먼저 마쳐, 사파리 계열에서도 그때까지의 말이 남는다', async () => {
  const x = scene({ webkit: true }); await x.start(); await adv(5000); await x.Rec.clipStart(); await adv(4000); x.Rec.reset(); await adv(3000);
  assert.strictEqual(x.Rec.clipOn(), false); near((await x.run(x.Rec.clipStop())).size, 24000, 600, '바뀌기 전까지 한 말');
  await adv(5000); await x.stop(); assert.ok(x.blobs.length >= 2, '수업 녹음은 앞뒤 구간이 모두 있다'); await x.clean();
});
test('말로 기록: 마이크가 바뀌어 저절로 끊긴 녹음을 다음 녹음이 이어받지 않는다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.Rec.clipStart(); await adv(4000); x.Rec.reset(); await adv(3000); assert.strictEqual(x.Rec.clipOn(), false); const n = W.recs.length;
  await x.run(x.Rec.clipStart()); assert.strictEqual(x.Rec.clipOn(), true); assert.strictEqual(W.recs.length, n + 1, '새 녹음기를 만든다'); await adv(6000); near((await x.run(x.Rec.clipStop())).size, 36000, 600, '방금 말한 것만');
  await x.stop(); await x.clean();
});
test('말로 기록: 여는 중에 닫거나 겹쳐 눌러도 마이크가 남지 않는다', async () => {
  const x = scene(), p = x.Rec.clipStart(); const r = assert.rejects(p); x.Rec.clipStop(); await adv(200); await r; assert.strictEqual(x.live(), 0);
  const a = x.Rec.clipStart(), b = x.Rec.clipStart(); await adv(200); await a; await b; assert.strictEqual(x.live(), 1); await x.run(x.Rec.clipStop()); await x.clean();
  const y = scene({ gumMode: 'hang' }), q = y.Rec.clipStart(), rj = assert.rejects(q, /허용/); await adv(8100); await rj; W.release(); await adv(10); assert.strictEqual(y.live(), 0); await y.clean();
});
// ---------- 녹음이 끝난 뒤 마이크만 열어 두기 ----------
test('마이크만 열어 두기: 녹음기는 멈추고 마지막 구간까지 넘기며, 놓으면 바로, 놓지 않아도 정한 시간에 닫는다', async () => {
  const x = scene(); await x.start(); await adv(12000); assert.strictEqual(x.Rec.held(), false);
  await x.run(x.Rec.stop(null, 60000)); assert.deepStrictEqual([x.Rec.isOn(), x.Rec.held(), x.live(), x.blobs.length], [false, true, 1, 1]);
  assert.strictEqual(W.recs.filter((r) => r.state === 'recording').length, 0, '열어 둔 동안에는 아무것도 담지 않는다'); assert.strictEqual(x.Rec.segment(), null); assert.strictEqual(x.Rec.label(), '');
  await adv(40000); x.vis(true); await adv(5000); x.vis(false); await adv(1000); assert.deepStrictEqual([x.Rec.held(), W.gum.length, x.blobs.length, x.count('dead') + x.count('needtap')], [true, 1, 1, 0]);
  const n = x.states; x.Rec.release(); assert.deepStrictEqual([x.Rec.held(), x.live(), x.states], [false, 0, n + 1]); x.Rec.release(); assert.strictEqual(x.states, n + 1); await x.clean();
  const y = scene(); await y.start(); await adv(3000); await y.run(y.Rec.stop(null, 60000)); await adv(59000); assert.strictEqual(y.live(), 1); await adv(3000); assert.deepStrictEqual([y.live(), y.Rec.held()], [0, false]); await y.clean();
  const z = scene(); await z.start(); await adv(3000); await z.stop(); assert.deepStrictEqual([z.live(), z.Rec.held()], [0, false]); await z.run(z.Rec.stop(null, 60000)); assert.strictEqual(z.live(), 0, '돌고 있지 않던 녹음은 마이크를 열지 않는다'); await z.clean();
});
test('마이크만 열어 두기: 다음 수업·마이크 창·시험 녹음이 마이크를 쓰면 먼저 닫는다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 900000)); assert.strictEqual(x.live(), 1);
  await x.start(); assert.deepStrictEqual([x.Rec.isOn(), x.Rec.held(), x.live(), W.maxRec], [true, false, 1, 1]); await adv(31000); assert.strictEqual(x.blobs.length, 2);
  const p = x.Rec.stop(null, 900000), q = x.Rec.start(x.opt()); await adv(3000); await p; await q; assert.deepStrictEqual([x.Rec.isOn(), x.Rec.held(), x.live()], [true, false, 1], '끝나기를 기다리는 사이에 다시 시작했다');
  await x.run(x.Rec.stop(null, 900000)); await x.run(x.Rec.probeStart()); assert.deepStrictEqual([x.Rec.held(), x.live()], [false, 1]); x.Rec.probeStop(); assert.strictEqual(x.live(), 0);
  await x.start(); await adv(3000); await x.run(x.Rec.stop(null, 900000)); await x.run(x.Rec.test(2000)); assert.deepStrictEqual([x.Rec.held(), x.live()], [false, 0]); await x.clean();
});
test('마이크만 열어 두기: 전화가 마이크를 가져가거나 마이크가 빠지면 열어 둔 것으로 보지 않는다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 900000)); const t = W.tracks[0];
  t.mute(); assert.deepStrictEqual([x.Rec.held(), x.live()], [false, 1]); await adv(20000); assert.deepStrictEqual([W.gum.length, x.live()], [1, 1], '다시 잡으려 하지 않는다'); t.unmute(); assert.strictEqual(x.Rec.held(), true);
  t.end(); await adv(100); assert.deepStrictEqual([x.Rec.held(), x.live(), W.gum.length], [false, 0, 1]); await x.clean();
  const y = scene(); await y.start(); await adv(5000); W.hidden = true; W.tracks[0].end(); await y.run(y.Rec.stop(null, 900000)); assert.deepStrictEqual([y.Rec.held(), y.live()], [false, 0]); await y.clean();
});
test('마이크만 열어 두기: 말로 기록은 그 마이크를 이어 쓰고 남은 시간만큼 도로 열어 둔다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 60000));
  await adv(20000); await x.run(x.Rec.clipStart()); assert.deepStrictEqual([x.Rec.clipOn(), x.Rec.held(), x.live(), W.gum.length], [true, false, 1, 1]); await adv(10000);
  near((await x.run(x.Rec.clipStop())).size, 60000, 1000); assert.deepStrictEqual([x.Rec.held(), x.live()], [true, 1]); await adv(25000); assert.strictEqual(x.live(), 1); await adv(10000); assert.strictEqual(x.live(), 0, '처음 정한 때에 닫는다'); await x.clean();
  const y = scene(); await y.run(y.Rec.clipStart()); await adv(3000); assert.ok(await y.run(y.Rec.clipStop(30000))); assert.deepStrictEqual([y.Rec.held(), y.live()], [true, 1]); assert.ok(y.Rec.level() > 0); await adv(31000); assert.deepStrictEqual([y.Rec.held(), y.live()], [false, 0]); await y.clean();
  const z = scene(); await z.start(); await adv(5000); await z.run(z.Rec.clipStart()); await adv(3000); await z.run(z.Rec.clipStop(30000)); assert.deepStrictEqual([z.Rec.held(), z.Rec.isOn(), z.live()], [false, true, 1], '수업 녹음의 마이크는 건드리지 않는다'); await z.stop(); await z.clean();
});
test('마이크만 열어 두기: 전화가 가져가 소리가 없는 마이크로는 말을 담지 않고 새로 연다', async () => {
  const x = scene(); await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 60000)); const t = W.tracks[0];
  t.mute(); assert.deepStrictEqual([x.Rec.held(), x.Rec.held(true)], [false, true], '할 일이 끝나면 그것도 닫을 수 있게 알려 준다'); await adv(10000);
  await x.run(x.Rec.clipStart()); assert.deepStrictEqual([W.gum.length, x.Rec.clip.stream.track === t, t.readyState, x.live()], [2, false, 'ended', 1]); await adv(3000); assert.ok(x.Rec.level() > 0, '새 마이크의 소리 크기를 잰다');
  assert.ok(await x.run(x.Rec.clipStop())); assert.deepStrictEqual([x.Rec.held(), x.live()], [true, 1], '새 마이크를 남은 시간만큼 열어 둔다'); await adv(40000); assert.strictEqual(x.live(), 1); await adv(8000); assert.strictEqual(x.live(), 0, '처음 정한 때에 닫는다'); await x.clean();
});
test('마이크만 열어 두기: 닫으라고 하면 끝나는 중인 녹음도, 돌고 있는 짧은 녹음도 마이크를 열어 두지 않는다', async () => {
  // 다른 창이 이 앱을 이어받은 때다(app.js 의 lockNotice)
  const x = scene(); await x.start(); await adv(5000); const p = x.Rec.stop(null, 900000); x.Rec.stop(); x.Rec.release(); await adv(3000); await p; assert.deepStrictEqual([x.Rec.held(true), x.live(), x.blobs.length], [false, 0, 1], '마지막 구간은 넘긴다');
  await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 900000)); await x.run(x.Rec.clipStart()); await adv(2000); x.Rec.release(); await adv(3000); assert.deepStrictEqual([x.Rec.clipOn(), x.live()], [false, 0]);
  await x.start(); await adv(5000); await x.run(x.Rec.stop(null, 900000)); await x.run(x.Rec.clipStart()); await adv(2000); const q = x.Rec.clipStop(900000); x.Rec.release(); await adv(3000); assert.ok(await q, '말한 것은 돌려준다'); assert.strictEqual(x.live(), 0);
  const c = x.Rec.clipStart(), no = assert.rejects(c, /닫았습니다/); x.Rec.release(); await adv(3000); await no; assert.strictEqual(x.live(), 0, '여는 중이던 것도'); await x.clean();
  // 수업 녹음의 마이크를 함께 쓰는 짧은 녹음은 건드리지 않는다
  const y = scene(); await y.start(); await adv(3000); await y.run(y.Rec.clipStart()); y.Rec.release(); await adv(1000); assert.deepStrictEqual([y.Rec.clipOn(), y.Rec.isOn(), y.live()], [true, true, 1]); await y.run(y.Rec.clipStop()); await y.stop(); await y.clean();
});
test('마이크 창: 여는 중에 닫으면 닫힌다, 빠진 마이크는 새로 연다', async () => {
  const x = scene(), p = x.Rec.probeStart(); x.Rec.probeStop(); await adv(200); await p; assert.strictEqual(x.live(), 0); assert.strictEqual(x.Rec.label(), '');
  await x.run(x.Rec.probeStart()); await adv(1000); assert.ok(x.Rec.level() > 0); W.tracks[1].end(); await x.run(x.Rec.probeStart()); assert.strictEqual(x.live(), 1); x.Rec.probeStop(); await x.clean();
  const y = scene({ gumMode: 500 }), a = y.Rec.probeStart(), s = y.Rec.start(y.opt()); await adv(1200); await a; assert.strictEqual(await s, true); assert.strictEqual(y.live(), 1); y.Rec.probeStop(); assert.strictEqual(y.live(), 1); await y.stop(); await y.clean();
});
test('시험 녹음: 마이크 창 없이도 되고 통계를 남긴다', async () => {
  const x = scene(); assert.strictEqual(x.Rec.testInfo(), null); const b = await x.run(x.Rec.test(8000)), i = x.Rec.testInfo(); near(b.size, 48000, 400);
  assert.strictEqual(i.ms, 8000); near(i.wallMs, 8000, 60); assert.strictEqual(i.bytes, b.size); assert.strictEqual(i.mime, 'audio/mp4'); assert.strictEqual(i.raw, true); assert.strictEqual(i.metered, true); near(i.peakDb, -10.5, 0.3); assert.strictEqual(i.act, 1); assert.strictEqual(x.live(), 0);
  await x.run(x.Rec.probeStart()); await x.run(x.Rec.test(3000)); assert.strictEqual(x.live(), 1); x.Rec.probeStop(); await x.clean();
  await x.start(); await assert.rejects(x.Rec.test(1000)); await x.stop(); await x.clean();
});
test('시험 녹음 중에 수업 녹음을 시작하면 시험을 끝낸다', async () => {
  const x = scene(), p = x.Rec.test(8000); await adv(3000); await x.start(); await p; assert.strictEqual(x.live(), 1); await adv(32000); assert.strictEqual(x.blobs.length, 1); assert.strictEqual(x.blobs[0].i.metered, true); await x.stop(); await x.clean();
});
test('wav: 녹음을 16비트 한 줄 WAV 로 바꾼다. 두 줄이면 합치고, 넘치는 값은 자르고, 낮은 표본 수를 못 쓰는 폰은 되는 값으로 적는다', async () => {
  const x = scene(), b = new Blob([new Uint8Array(500)]), read = async (o) => { const v = new DataView(await o.arrayBuffer()), t = (p) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(p + i))), n = v.getUint32(40, true) / 2; return { type: o.type, tags: [t(0), t(8), t(12), t(36)], size: [v.getUint32(4, true), v.byteLength], fmt: [v.getUint32(16, true), v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true), v.getUint16(34, true)], pcm: Array.from({ length: n }, (_, i) => v.getInt16(44 + i * 2, true)) }; };
  W.decode = { ch: [[0, 1, -1, 0.5, 2], [0, 1, -1, -0.5, 2]] };
  assert.deepStrictEqual(await read(await x.run(x.Rec.wav(b))), { type: 'audio/wav', tags: ['RIFF', 'WAVE', 'fmt ', 'data'], size: [46, 54], fmt: [16, 1, 1, 16000, 32000, 2, 16], pcm: [0, 32767, -32768, 0, 32767] });
  W.minRate = 44100; W.decode = { ch: [[0.5]] };
  const r = await read(await x.run(x.Rec.wav(b))); assert.deepStrictEqual([r.fmt[3], r.fmt[4], r.pcm], [44100, 88200, [16384]]);
  W.decode = 'fail'; await assert.rejects(x.run(x.Rec.wav(b)), /소리 형식을 바꾸지 못했습니다/);
});
test('파일 확인(check): 정상·짧음·무음·못 풀음·무응답·빈 파일', async () => {
  const x = scene(), b = new Blob([new Uint8Array(5000)]), c = (d, ms, bl) => { W.decode = d; return x.run(x.Rec.check(bl === undefined ? b : bl, ms)); };
  let r = await c({ dur: 3, peak: 0.5 }, 3000); assert.strictEqual(r.ok, true); assert.strictEqual(r.dur, 3); near(r.peakDb, -6, 0.1);
  r = await c({ dur: 1, peak: 0.5 }, 3000); assert.strictEqual(r.ok, false); assert.ok(r.why);
  r = await c({ dur: 1, peak: 0.5 }); assert.strictEqual(r.ok, true);
  r = await c({ dur: 3, peak: 0.0001 }, 3000); assert.strictEqual(r.ok, false); assert.ok(r.peakDb < -70);
  for (const d of ['fail', 'hang']) { r = await c(d, 3000); assert.strictEqual(r.ok, null); assert.strictEqual(r.peakDb, null); }
  r = await c('fail', 3000, null); assert.strictEqual(r.ok, null); assert.strictEqual(W.acs.length, 0); await x.clean();
});
test('기록은 200개까지', async () => {
  const x = scene(); await x.start(); for (let i = 0; i < 150; i++) { x.vis(true); x.vis(false); } assert.strictEqual(x.Rec.log().length, 200); await x.stop(); await x.clean();
});

// ---------- 기기 저장소(db.js): 연결이 끊겨도 다시 맺고, 저장하지 못하면 알 수 있다 ----------
const DBJS = path.join(__dirname, '../../pt/js/db.js');
function idb() {
  const F = { data: {}, conns: [], openFail: false, putFail: '', abort: '', hang: false, opens: 0 };
  const req = (f) => { const r = {}; later(1, () => f(r)); return r; };
  F.indexedDB = { open() {
    F.opens++;
    return req((r) => {
      if (F.openFail) { if (F.openFail > 0 && F.openFail !== true) F.openFail--; r.error = err('UnknownError'); r.onerror(); return; }
      const c = { closed: false, close() { c.closed = true; }, transaction(st) {
        if (c.closed) throw err('InvalidStateError');
        const t = { error: null }, todo = []; let bad = '';
        t.objectStore = (n) => { const m = F.data[n] = F.data[n] || new Map(); return { getAllKeys: () => { const q = {}; todo.push(() => { q.result = Array.from(m.keys()); q.onsuccess(); }); return q; }, get: (k) => { const q = {}; todo.push(() => { q.result = m.get(k); }); return q; }, getAll: () => { const q = {}; todo.push(() => { q.result = Array.from(m.values()); }); return q; },
          put: (o) => { if (F.never) throw err('DataCloneError'); if (F.putFail || (F.deny && F.deny(o))) bad = F.putFail || 'QuotaExceededError'; todo.push(() => m.set(o.id || o.key, o)); return {}; }, delete: (k) => { todo.push(() => m.delete(k)); return {}; }, clear: () => { todo.push(() => m.clear()); return {}; } }; };
        if (F.hang === true || (F.hang === 'first' && c === F.conns[0]) || (F.hang && F.hang === st)) return t;
        later(1, () => { const e = bad || F.abort || (c.closed ? 'AbortError' : ''); if (F.abort) F.abort = ''; if (e) { t.error = err(e); t.onabort(); return; } for (let i = 0; i < todo.length; i++) todo[i](); t.oncomplete(); });
        return t;
      } };
      F.conns.push(c); r.result = c; r.onsuccess();
    });
  } };
  clock.now = T0; clock.map.clear(); G.indexedDB = F.indexedDB; G.NG = {}; delete require.cache[require.resolve(DBJS)]; require(DBJS); F.DB = G.NG.DB;
  F.run = async (p) => { let v, e, d = 0; p.then((r) => { v = r; d = 1; }, (r) => { e = r; d = 2; }); for (let i = 0; i < 400 && !d; i++) await adv(100); if (!d) throw new Error('끝나지 않음'); if (d === 2) throw e; return v; };
  return F;
}
test('저장소: 폰이 연결을 닫으면 다시 맺어 이어서 저장한다', async () => {
  const F = idb(); await F.run(F.DB.put('audio', { id: 'a1' })); assert.strictEqual(F.opens, 1);
  F.conns[0].closed = true; F.conns[0].onclose(); await F.run(F.DB.put('audio', { id: 'a2' })); assert.strictEqual(F.opens, 2);
  F.conns[1].closed = true;   // 알림도 없이 닫힌 경우
  await F.run(Promise.all([F.DB.put('audio', { id: 'a3' }), F.DB.put('sessions', { id: 's1' })])); assert.deepStrictEqual((await F.run(F.DB.all('audio'))).map((x) => x.id), ['a1', 'a2', 'a3']); assert.strictEqual(F.opens, 3, '여럿이 불러도 연결은 하나만 새로 맺는다');
  F.abort = 'UnknownError'; await F.run(F.DB.put('audio', { id: 'a4' })); assert.ok(F.data.audio.has('a4'), '쓰는 도중 끊겨도 한 번 더'); assert.strictEqual(F.DB.failing, false); assert.strictEqual(F.DB.memOnly, false);
});
test('저장소: 설치형 앱에서만 줄마다 커지는 번호(u)를 적고, 아직 저장하지 못한 줄을 알려 준다(자료의 사본이 쓴다)', async () => {
  const F = idb(), m = { id: 'm1' }, seen = [], no = (p) => assert.rejects(F.run(p)); await F.run(F.DB.put('members', m)); assert.strictEqual('u' in m, false, '웹에서 쓰는 앱의 줄은 그대로다');
  F.DB.onData = (l) => l.forEach((x) => seen.push([x[0], x[1], x[2], x[3] && x[3].u])); await F.run(F.DB.put('members', m)); const a = m.u; assert.ok(a >= T0); assert.deepStrictEqual([F.data.members.get('m1').u, seen], [a, [['members', 'm1', false, a]]], '알리기 전에 적는다');
  await F.run(F.DB.kvSet('k', 1)); const k = F.data.kv.get('k').u; clock.now -= 3600000; await F.run(F.DB.put('members', m)); await F.run(F.DB.kvSet('k', 2)); assert.ok(k >= T0); assert.deepStrictEqual([m.u, F.data.kv.get('k').u], [a + 1, k + 1], '폰의 시계를 되돌려도 커진다'); clock.now += 3600000;
  const x = { id: 'm2', u: 5 }; await F.run(F.DB.merge({ members: [x] })); assert.ok(x.u >= T0 && F.data.members.get('m2').u === x.u, '합친 줄은 방금 고친 것이다'); const y = { id: 'm3', u: 5 }; await F.run(F.DB.fill('members', [y])); assert.strictEqual(F.data.members.get('m3').u, 5, '사본으로 다시 채울 때는 그대로 넣는다');
  F.putFail = 'QuotaExceededError'; await no(F.DB.put('sessions', { id: 's1' })); await no(F.DB.kvSet('k', 3)); await no(F.DB.put('audio', { id: 'a1' })); await no(F.DB.kvSet('mq:p', 1)); await no(F.DB.kvSet('kpQ', 1)); assert.deepStrictEqual(F.DB.unsaved(), [['sessions', 's1', false], ['kv', 'k', false]], '녹음·사진과 사본이 스스로 적는 것은 빼고'); F.putFail = ''; await adv(6000); assert.deepStrictEqual(F.DB.unsaved(), []);
  const p = F.DB.put('members', { id: 'm9' }), d = F.DB.del('members', 'm3'); assert.deepStrictEqual(F.DB.unsaved().map((x) => x[1]), ['m9', 'm3'], '쓰고 있는 것도 아직 들어간 것이 아니다'); await F.run(Promise.all([p, d])); assert.deepStrictEqual(F.DB.unsaved(), []);
});
test('저장소: 저장하지 못한 설정·연결 값은 읽을 때 그것이 나온다(옛 값으로 돌아가 다시 덮지 않게)', async () => {
  const F = idb(), get = (k) => F.run(F.DB.kvGet(k)), no = (p) => assert.rejects(F.run(p)); await F.run(F.DB.kvSet('delQ', ['a'])); await F.run(F.DB.kvSet('x', 1)); F.putFail = 'QuotaExceededError'; await no(F.DB.kvSet('delQ', ['a', 'b'])); await no(F.DB.kvSet('new', 0));
  assert.deepStrictEqual([await get('delQ'), await get('new'), await get('x'), await get('none')], [['a', 'b'], 0, 1, undefined]); assert.deepStrictEqual((await F.run(F.DB.get('kv', 'delQ'))).val, ['a'], '저장소에 정말 있는 것'); F.putFail = ''; await adv(6000); assert.deepStrictEqual([(await F.run(F.DB.get('kv', 'delQ'))).val, await get('delQ')], [['a', 'b'], ['a', 'b']]);
  const q = F.DB.kvGet('x'); F.putFail = 'QuotaExceededError'; const w = no(F.DB.kvSet('x', 2)); await w; assert.ok([1, 2].includes(await F.run(q))); assert.strictEqual(await get('x'), 2);
  // 설치형 앱: 앞의 창이 적은 번호(u)보다 작은 번호를 적지 않는다(폰의 시계를 되돌린 뒤 다시 켰다)
  const G = idb(), u0 = clock.now + 9e6; G.DB.onData = () => { }; G.data.kv = new Map([['settings', { key: 'settings', val: 1, u: u0 }]]); await G.run(G.DB.kvGet('settings')); await G.run(G.DB.kvSet('settings', 2)); assert.strictEqual(G.data.kv.get('settings').u, u0 + 1);
});
test('저장소: 다시 맺지 못해도 임시 저장으로 넘어가지 않고, 실패를 알리고, 되살아나면 그대로 이어 쓴다', async () => {
  const F = idb(), seen = []; F.DB.onWrite = (b) => seen.push(b); await F.run(F.DB.put('audio', { id: 'a1' }));
  F.conns[0].closed = true; F.openFail = true; await assert.rejects(F.run(F.DB.put('audio', { id: 'a2' }))); assert.strictEqual(F.DB.failing, true); await assert.rejects(F.run(F.DB.all('audio')));
  assert.strictEqual(await F.run(F.DB.open()), false); assert.strictEqual(F.DB.memOnly, false, '한 번 쓰던 저장소를 버리지 않는다');
  F.openFail = false; await F.run(F.DB.put('audio', { id: 'a2' })); assert.strictEqual(F.DB.failing, false); assert.deepStrictEqual(seen, [true, false]); assert.strictEqual((await F.run(F.DB.all('audio'))).length, 2);
  F.putFail = 'QuotaExceededError'; const n = F.opens; await assert.rejects(F.run(F.DB.put('audio', { id: 'a3' })), /Quota/); assert.strictEqual(F.opens, n, '공간이 없을 때는 다시 맺지 않는다'); F.putFail = '';
  F.hang = true; await assert.rejects(F.run(F.DB.put('audio', { id: 'a4' }))); assert.strictEqual(F.DB.failing, true); F.hang = false; await F.run(F.DB.put('audio', { id: 'a4' })); assert.strictEqual(F.DB.failing, true, 'a3 은 아직 저장되지 않았다'); await F.run(F.DB.put('audio', { id: 'a3' })); assert.strictEqual(F.DB.failing, false);
});
test('저장소: 백업을 되돌려도 이 기기의 값과, 이 폰에서 아직 올라가기를 기다리는 사진은 남는다', async () => {
  const dump = () => ({ app: 'ngpt', data: { members: [{ id: 'm_new' }], kv: [{ key: 'settings', val: 2 }, { key: 'budget', val: 99 }, { key: 'cntQ', val: 99 }, { key: 'mq:here', val: '파일의 것' }, null] } }), stay = (k) => k === 'mq:here' || k === 'mq:full';
  const left = async (F) => [(await F.run(F.DB.all('kv'))).map((x) => [x.key, x.val]).sort(), (await F.run(F.DB.all('members'))).map((x) => x.id)], set = async (F) => { await F.run(F.DB.put('members', { id: 'm_old' })); for (const k of ['settings', 'budget', 'cnt', 'cntQ', 'mq:here', 'mq:none', 'x']) await F.run(F.DB.kvSet(k, 1)); };
  const want = [[['budget', 1], ['cnt', 1], ['cntQ', 1], ['mq:here', 1], ['settings', 2]], ['m_new']];
  const F = idb(); await set(F); await F.run(F.DB.importAll(dump(), stay)); assert.deepStrictEqual(await left(F), want); await set(F); await F.run(F.DB.importAll(dump())); assert.deepStrictEqual(await left(F), [[['budget', 1], ['cnt', 1], ['cntQ', 1], ['settings', 2]], ['m_new']], '남기라고 하지 않은 사진은 지운다');
  // 폰이 꽉 차 저장하지 못한 사진도 남아, 자리가 나면 들어간다. 되돌리기 전 자료의 못 쓴 줄은 되살아나지 않는다
  const G2 = idb(), no = (p) => assert.rejects(G2.run(p)); await set(G2); G2.putFail = 'QuotaExceededError'; await no(G2.DB.kvSet('mq:full', 7)); await no(G2.DB.kvSet('mq:gone', 7)); await no(G2.DB.put('members', { id: 'm_late' })); G2.putFail = '';
  await G2.run(G2.DB.importAll(dump(), stay)); await adv(6000); assert.deepStrictEqual(await left(G2), [[['budget', 1], ['cnt', 1], ['cntQ', 1], ['mq:full', 7], ['mq:here', 1], ['settings', 2]], ['m_new']]);
  await G2.run(G2.DB.wipe()); assert.deepStrictEqual(await left(G2), [[['budget', 1], ['cnt', 1], ['cntQ', 1]], []], '모두 지우면 사진도 지운다');
  const M = idb(); M.openFail = true; await set(M); assert.strictEqual(M.DB.memOnly, true); await M.run(M.DB.importAll(dump(), stay)); assert.deepStrictEqual(await left(M), want, '저장소를 열지 못해 임시로 쓰는 중에도 같다');
});
test('저장소: 못 쓴 것은 모두 저장될 때까지 5초마다 다시 쓰고, 그동안 failing 이 켜져 있다', async () => {
  const F = idb(), seen = [], s1 = { id: 's1', v: 1 }, no = (p) => assert.rejects(F.run(p)); F.DB.onWrite = (b) => seen.push([b, F.DB.full]);
  await F.run(F.DB.put('ledger', { id: 'old' })); await F.run(F.DB.put('kv', { key: 'k', val: 1 }));
  F.putFail = 'QuotaExceededError'; await no(F.DB.put('sessions', s1)); await no(F.DB.put('ledger', { id: 'use_s1' })); await no(F.DB.put('kv', { key: 'mq:x', val: 9 }));
  F.putFail = 'UnknownError'; await no(F.DB.put('members', { id: 'm1', a: 1 }));
  assert.deepStrictEqual([F.DB.failing, F.DB.full, seen], [true, true, [[true, true]]]);
  s1.v = 2; F.putFail = ''; await F.run(F.DB.put('kv', { key: 'k', val: 2 }));                       // 다른 쓰기가 되면 바로 뒤따라 쓴다
  assert.strictEqual(F.DB.failing, true, '하나가 써졌다고 다 된 것이 아니다'); await adv(1500); await adv(5000);
  assert.deepStrictEqual([F.DB.failing, F.DB.full, seen.length, seen[seen.length - 1], F.data.sessions.get('s1').v, F.data.ledger.has('use_s1'), F.data.kv.get('mq:x').val, F.data.members.has('m1')], [false, false, seen.length, [false, false], 2, true, 9, true]);
  // 지우기도 다시 한다. 새로 쓰면 그것으로 바뀐다
  F.conns.forEach((c) => { c.closed = true; }); F.openFail = true; await no(F.DB.del('ledger', 'old')); await no(F.DB.del('kv', 'k')); await no(F.DB.put('members', { id: 'm1', a: 2 })); await no(F.DB.put('members', { id: 'm1', a: 3 })); await no(F.DB.del('kv', 'mq:x'));
  await adv(20000); assert.strictEqual(F.DB.failing, true); F.openFail = false; await F.run(F.DB.put('kv', { key: 'k', val: 3 })); await adv(6000);
  assert.deepStrictEqual([F.DB.failing, F.data.ledger.has('old'), F.data.kv.get('k').val, F.data.members.get('m1').a, F.data.kv.has('mq:x')], [false, false, 3, 3, false]);
});
test('저장소: 다시 쓰기가 막힌 큰 것 하나가 다른 것을 막지 않고, 백업 파일에는 못 쓴 것까지 담긴다', async () => {
  const F = idb(), bad = (f) => assert.rejects(F.run(f)); await F.run(F.DB.put('kv', { key: 'a', val: 1 })); await F.run(F.DB.put('ledger', { id: 'gone' }));
  F.putFail = 'QuotaExceededError'; for (let i = 0; i < 6; i++) await bad(F.DB.put('sessions', { id: 's' + i })); await bad(F.DB.put('audio', { id: 'a1', blob: 1 }));
  const d = await F.run(F.DB.exportAll()); assert.deepStrictEqual([d.data.sessions.length, d.data.ledger.length, d.data.audio], [6, 1, undefined]);
  F.deny = (o) => o.id === 's0' || o.id === 's1'; F.putFail = ''; await adv(40000); assert.deepStrictEqual([F.DB.failing, Array.from(F.data.sessions.keys()).sort()], [true, ['s2', 's3', 's4', 's5']]);
  F.deny = null; await adv(12000); assert.deepStrictEqual([F.data.sessions.size, F.DB.failing], [6, true], '녹음 구간은 app.js 가 다시 넣는다');
  await F.run(F.DB.del('audio', 'a1')); assert.strictEqual(F.DB.failing, false);
  // 저장할 수 없는 모양(앱의 잘못)은 기다려도 소용없다: 계속 못 쓴다고 하지 않는다
  F.never = true; await bad(F.DB.put('kv', { key: 'z' })); F.never = false; assert.strictEqual(F.DB.failing, false);
});
test('저장소: 다른 창이 이어받으면 다시 쓰기도 멈춘다', async () => {
  const F = idb(); await F.run(F.DB.put('kv', { key: 'a', val: 1 })); F.putFail = 'UnknownError'; await assert.rejects(F.run(F.DB.put('sessions', { id: 's1' }))); assert.strictEqual(F.DB.failing, true);
  F.DB.freeze(); F.putFail = ''; assert.strictEqual(F.DB.failing, false); await adv(20000); assert.ok(!F.data.sessions || !F.data.sessions.has('s1')); await F.run(F.DB.put('audio', { id: 'a1' })); await adv(6000); assert.ok(F.data.audio.has('a1') && !F.data.sessions.has('s1'));
});
test('저장소: 처음부터 못 쓰는 브라우저는 예전처럼 임시 저장', async () => {
  const F = idb(); F.openFail = true; assert.strictEqual(await F.run(F.DB.open()), false); assert.strictEqual(F.DB.memOnly, true); await F.run(F.DB.put('kv', { key: 'k', val: 1 })); assert.strictEqual(await F.run(F.DB.kvGet('k')), 1);
});

// ---------- 서비스 워커(sw.js): 연결이 없을 때 정확한 주소부터 찾는다 ----------
test('서비스 워커: 두 판이 함께 있으면 부른 판을, 없을 때만 다른 판을 준다', async () => {
  const h = {}, store = [], strip = (u) => u.split('?')[0], src = require('fs').readFileSync(path.join(__dirname, '../../pt/sw.js'), 'utf8');
  const cache = { match: async (u, o) => { const l = store.filter((x) => (o && o.ignoreSearch ? strip(x[0]) === strip(u) : x[0] === u)); return l.length ? l[0][1] : undefined; }, put: async () => { } };
  const self = { addEventListener: (n, f) => { h[n] = f; }, location: { origin: 'https://x' } };
  new Function('self', 'caches', 'fetch', 'Response', 'URL', 'Request', src)(self, { open: async () => cache }, async () => { throw new TypeError('off'); }, { error: () => 'none' }, URL, class { });
  const get = async (u, mode) => { let p; h.fetch({ request: { method: 'GET', url: u, mode: mode || 'no-cors' }, waitUntil() { }, respondWith(x) { p = x; } }); return p; };
  store.push(['https://x/pt/js/a.js?v=1', 'old'], ['https://x/pt/js/a.js?v=2', 'new'], ['https://x/pt/js/b.js?v=1', 'b1'], ['./', 'home']);
  assert.deepStrictEqual([await get('https://x/pt/js/a.js?v=2'), await get('https://x/pt/js/a.js?v=1'), await get('https://x/pt/js/b.js?v=2'), await get('https://x/pt/js/c.js?v=2'), await get('https://x/pt/?x=1', 'navigate')], ['new', 'old', 'b1', 'none', 'home']);
});

// ---------- 읽기의 시간 한도와 처음 열기 ----------
test('저장소: 읽기도 끝없이 기다리지 않는다(한 건 8초, 통째로 40초, 새로 맺어 한 번 더)', async () => {
  const F = idb(), took = async (p) => { const t = clock.now; let r; p.then((v) => { r = ['ok', v]; }, (e) => { r = ['no', e.message]; }); while (!r && clock.now - t < 300000) await adv(500); return [Math.round((clock.now - t) / 1000), r]; };
  await F.run(F.DB.put('kv', { key: 'k', val: 7 })); await F.run(F.DB.put('sessions', { id: 's1' }));
  F.hang = 'first'; let r = await took(F.DB.kvGet('k')); assert.deepStrictEqual([r[1], r[0] >= 8 && r[0] <= 10, F.opens], [['ok', 7], true, 2], '죽은 연결을 버리고 새 연결에서 읽는다'); assert.ok(F.conns[0].closed);
  F.hang = true; r = await took(F.DB.get('sessions', 's1')); assert.deepStrictEqual([r[1][0], r[0] >= 16 && r[0] <= 18], ['no', true]);
  r = await took(F.DB.all('sessions')); assert.deepStrictEqual([r[1][0], r[0] >= 80 && r[0] <= 83], ['no', true]);
  F.hang = false; assert.deepStrictEqual((await F.run(F.DB.all('sessions'))).map((x) => x.id), ['s1']); assert.strictEqual(F.DB.memOnly, false);
});
test('저장소: 앱을 열 때 한 번 안 열려도 다시 열고, 쓰던 폰이면 끝내 안 열려도 임시 저장으로 시작하지 않는다', async () => {
  const had = Object.getOwnPropertyDescriptor(G, 'localStorage'), box = {};
  Object.defineProperty(G, 'localStorage', { configurable: true, value: { getItem: (k) => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); }, removeItem: (k) => { delete box[k]; } } });
  try {
    let F = idb(); F.openFail = 3; assert.strictEqual(await F.run(F.DB.open()), true); assert.deepStrictEqual([F.opens, F.DB.memOnly, box.ngpt_used], [4, false, '1']);
    // 쓰던 폰: 임시 저장이 없고, 읽기도 쓰기도 실패로 알린다. 되살아나면 그대로 열린다
    for (const k of ['ngpt_used', 'ngpt_auth']) {
      Object.keys(box).forEach((x) => delete box[x]); box[k] = '1'; F = idb(); F.openFail = true;
      assert.strictEqual(await F.run(F.DB.open()), false); assert.deepStrictEqual([F.opens, F.DB.memOnly], [4, false]); await assert.rejects(F.run(F.DB.kvGet('settings'))); await assert.rejects(F.run(F.DB.all('members'))); assert.strictEqual(F.DB.memOnly, false);
      F.openFail = false; assert.strictEqual(await F.run(F.DB.open()), true);
    }
    // 답이 아예 없어도 멈추지 않는다
    F = idb(); const o = F.indexedDB.open; G.indexedDB = { open: () => ({}) }; assert.strictEqual(await F.run(F.DB.open()), false); assert.strictEqual(F.DB.memOnly, false); G.indexedDB = { open: o };
    // 저장소를 못 쓰는 창(사생활 보호): 예전처럼 임시 저장. 그 창에서 로그인하고 다시 열어도 그대로다
    Object.keys(box).forEach((x) => delete box[x]); F = idb(); F.openFail = true; assert.strictEqual(await F.run(F.DB.open()), false); assert.strictEqual(F.DB.memOnly, true);
    box.ngpt_auth = '1'; F = idb(); F.openFail = true; await F.run(F.DB.open()); assert.strictEqual(F.DB.memOnly, true);
    F = idb(); await F.run(F.DB.open()); assert.deepStrictEqual([box.ngpt_used, box.ngpt_mem], ['1', undefined]);
  } finally { if (had) Object.defineProperty(G, 'localStorage', had); else delete G.localStorage; }
});
test('목록(운동일지·지울 것·CRM·인바디)을 읽지 못하면 없는 것으로 보고 덮어쓰지 않는다', async () => {
  const JS = path.join(__dirname, '../../pt/js/'), F = idb(), kv = async (k) => (F.data.kv.get(k) || {}).val;
  for (const [k, v] of [['livePending', ['m1']], ['delQ', ['ptr/old']], ['crm', { url: 'https://crm.example', key: 'k' }], ['crmOut', { s1: { body: { event_id: 's1:1' }, stop: true } }], ['ib', { codes: [{ code: 'NGIB1.' + 'a'.repeat(24) + '.' + 'b'.repeat(43) }] }], ['ibHide', { h1: 1 }], ['ibGone', { 'n:x': 1 }]]) await F.run(F.DB.kvSet(k, v));
  const mem = { m2: { id: 'm2', name: '김회원', rid: 'r2', crmId: 'C2' } }, sent = [];
  Object.assign(G.NG, { S: { ready: true, set: {}, members: [], sessions: [], inbody: [], ledger: [] }, L: {}, AI: { putLog: async () => ({ ok: false, status: 503 }), delLog: async (r) => { sent.push(r); return { ok: false, status: 503 }; } },
    M: { member: (id) => mem[id] || null, liveLogOk: () => true, logShut: () => false, livePayload: () => ({}), putMember() { }, lessonNo: () => ({ no: 1 }) } });
  ['live', 'crm', 'inbox'].forEach((f) => { delete require.cache[require.resolve(JS + f + '.js')]; require(JS + f + '.js'); });
  const N = G.NG; F.hang = 'kv';
  N.Live.mark('m2'); N.Live.trash(['ptr/new']); N.CRM.lesson({ id: 's2', memberId: 'm2' }, true); N.IB.dropMember({ id: 'm9', name: '이회원', phone: '' });
  assert.deepStrictEqual([N.Live.waiting() > 0, N.CRM.waiting()], [true, 1], '아직 모르면 기다리는 것이 있다고 본다');
  await adv(30000); assert.strictEqual(F.data.kv.size, 7); F.hang = false; await adv(60000);
  assert.deepStrictEqual([(await kv('livePending')).sort(), (await kv('delQ')).sort(), Object.keys(await kv('crmOut')).sort(), Object.keys(await kv('ibGone')).sort(), (await kv('ibHide')).h1, (await kv('ib')).codes.length, (await kv('crm')).key], [['m1', 'm2'], ['ptr/new', 'ptr/old'], ['s1', 's2'], ['n:x', 'n:이회원'].map(N.IB._t.mark).sort(), 1, 1, 'k'], '되살아나면 앞서 남은 것과 새것이 함께 남는다');
});
test('인바디: 지운 회원은 번호와 이름 대신 표식만 남고, 인바디를 쓰지 않는 기기에는 그것도 남지 않는다', async () => {
  const P = path.join(__dirname, '../../pt/js/inbox.js'), code = [{ code: 'NGIB1.' + 'a'.repeat(24) + '.' + 'b'.repeat(43) }], who = { id: 'm9', name: '이 회원', phone: '010-0000-1111' };
  const it = (name, phone) => ({ k: 'k1', who: { name, phone }, rec: { date: '2026-12-25', weight: 80 } });
  const world = async (rows) => {
    const F = idb(); for (const [k, v] of rows) await F.run(F.DB.kvSet(k, v));
    Object.assign(G.NG, { S: { ready: true, set: {}, members: [], sessions: [], inbody: [{ id: 'r1', memberId: 'm9', k: 'k0' }], ledger: [] }, M: { member: () => null } }); delete require.cache[require.resolve(P)]; require(P);
    return [G.NG.IB, async (k) => (F.data.kv.get(k) || {}).val, F];
  };
  let [IB, kv, F] = await world([['ib', { codes: code }]]); IB.dropMember(who); await F.run(IB.load()); await adv(50);
  assert.deepStrictEqual([Object.keys(await kv('ibGone')).length, /[pnd]:|0000|1111|회원/.test(Object.keys(await kv('ibGone')).join()), Object.keys(await kv('ibHide'))], [3, false, ['k0']], '표식만 남는다(번호, 이름, 수업한 회원을 지웠다는 것)');
  assert.deepStrictEqual([IB._t.target(it('이회원', '')), IB._t.target(it('다른 이름', '01000001111')), IB._t.target(it('다른 이름', '01000002222')), IB._t.target(it('박회원', ''))], [{ why: 'gone' }, { why: 'gone' }, { make: true, ask: false }, { make: true, ask: false }], '그 사람만 대기함에 둔다');
  [IB, kv, F] = await world([]); IB.dropMember(who); await F.run(IB.load()); await adv(50); assert.deepStrictEqual(await kv('ibGone'), {}, '인바디를 연결하지 않은 기기');
  // 2.1.0 까지 그대로 적어 둔 것: 앱을 열면 표식으로 바뀌고, 뜻은 그대로다
  for (const c of [code, []]) { [IB, kv, F] = await world([['ib', { codes: c }], ['ibGone', { 'p:01000001111': 5, 'n:이회원': 6 }]]); await F.run(IB.load()); await adv(50); const v = await kv('ibGone'); assert.deepStrictEqual([Object.keys(v).length, /[pn]:|0000|회원/.test(Object.keys(v).join()), IB._t.target(it('이회원', '')).why], [2, false, 'gone']); }
  // 백업을 가져온 뒤: 파일의 표식과 이 기기의 표식이 함께 남는다
  await F.run(F.DB.kvSet('ibGone', { 'n:최회원': 7 })); await F.run(IB.moved()); await adv(50);
  assert.deepStrictEqual([Object.keys(await kv('ibGone')).sort(), IB._t.target(it('최회원', '')).why, IB._t.target(it('이회원', '')).why], [['p:01000001111', 'n:이회원', 'n:최회원'].map(IB._t.mark).sort(), 'gone', 'gone']);
});
test('서비스 워커: 4초 동안 답이 없으면 똑같은 주소의 저장본, 다른 판의 화면·파일은 저장하지 않는다', async () => {
  const src = require('fs').readFileSync(path.join(__dirname, '../../pt/sw.js'), 'utf8'), V = /VER = '([^']+)'/.exec(src)[1], O = 'https://x/pt/', abs = (u) => new URL(u, O).href;
  const world = () => {
    const W = { h: {}, map: new Map(), net: {}, asked: [] }, cache = { match: async (u, o) => { u = abs(u); for (const [k, v] of W.map) if (o && o.ignoreSearch ? k.split('?')[0] === u.split('?')[0] : k === u) return v; }, put: async (u, r) => { W.map.set(abs(u), r.body); } };
    const Rs = (b) => ({ ok: true, type: 'basic', body: b, clone() { return Rs(b); }, text: async () => b });
    const ft = (r) => { const u = abs(r.url || r); W.asked.push(u); const a = W.net[u] !== undefined ? W.net[u] : W.all; return a === undefined ? Promise.reject(new TypeError('off')) : a === 'hang' ? new Promise(() => { }) : a && a.status ? Promise.resolve(Object.assign(Rs('오류 ' + a.status), { ok: false, status: a.status })) : Array.isArray(a) ? new Promise((ok) => later(a[0], () => ok(Rs(a[1])))) : Promise.resolve(Rs(a)); };
    new Function('self', 'caches', 'fetch', 'Response', 'URL', 'Request', src)({ addEventListener: (n, f) => { W.h[n] = f; }, location: { origin: 'https://x' }, skipWaiting: async () => { W.skip = 1; } }, { open: async () => cache }, ft, { error: () => 'none' }, URL, class { constructor(u) { this.url = u; } });
    W.get = async (u, nav) => { let p, r, t = clock.now; W.h.fetch({ request: { method: 'GET', url: abs(u), mode: nav ? 'navigate' : 'no-cors' }, waitUntil(x) { x.catch(() => { }); }, respondWith(x) { p = x; } }); p.then((x) => { r = x.body || x; }); while (r === undefined && clock.now - t < 60000) await adv(100); return [r, Math.round((clock.now - t) / 1000)]; };
    W.install = async () => { let r = ''; W.h.install({ waitUntil(p) { p.then(() => { r = 'ok'; }, () => { r = 'no'; }); } }); await adv(100); return [r, !!W.skip]; };
    return W;
  };
  const page = (v) => '<script src="js/app.js?v=' + v + '"></script>', js = (v) => "NG.F.app = '" + v + "';", A = 'js/app.js?v=' + V;
  let W = world(); W.map.set(O, page(V)); W.map.set(abs(A), js(V)); W.map.set(abs('../config.js'), 'c'); W.all = 'hang';
  assert.deepStrictEqual([await W.get('./', 1), await W.get(A), await W.get('../config.js'), (await W.get('js/none.js'))[0]], [[page(V), 4], [js(V), 0], ['c', 4], undefined], '화면은 4초, 이 판의 파일은 바로, 저장한 것이 없으면 기다린다');
  W = world(); W.map.set(O, page(V)); W.map.set(abs(A), js(V)); W.net[O] = [5000, page('9.9.9')]; W.net[abs(A)] = js('9.9.9'); W.net[abs('js/app.js?v=9.9.9')] = js('9.9.9'); W.net[abs('../config.js')] = [5000, 'new'];
  assert.strictEqual((await W.get(A))[0], js('9.9.9'), '평소에는 인터넷이 먼저다'); await W.get('./', 1); await adv(12000); assert.deepStrictEqual([W.map.get(O), W.map.get(abs(A))], [page(V), js(V)], '새 판의 화면과 내용이 저장해 둔 이 판을 바꾸지 않는다');
  W.map.set(abs('../config.js'), 'old'); assert.deepStrictEqual(await W.get('../config.js'), ['old', 4]); await adv(2000); assert.strictEqual(W.map.get(abs('../config.js')), 'new', '늦은 답도 저장한다'); await W.get('js/app.js?v=9.9.9'); assert.strictEqual(W.map.get(abs('js/app.js?v=9.9.9')), js('9.9.9'));
  // 앱을 두는 곳이 오류를 준다: 저장해 둔 것으로 열고, 오류 화면을 저장하지 않는다. 저장해 둔 것이 없으면 화면은 연결이 없을 때처럼, 파일은 받은 답 그대로다
  for (const status of [503, 502, 500, 429, 404, 403]) {
    W = world(); W.map.set(O, page(V)); W.map.set(abs(A), js(V)); W.map.set(abs('report.html'), 'r'); W.all = { status };
    assert.deepStrictEqual([await W.get('./', 1), await W.get(A), await W.get('report.html#x', 1), (await W.get('js/none.js'))[0]], [[page(V), 0], [js(V), 0], ['r', 0], '오류 ' + status], String(status));
    assert.deepStrictEqual([(await W.get('./?a=1', 1))[0], W.map.size, W.map.get(O)], [status >= 500 || status === 429 ? page(V) : '오류 ' + status, 3, page(V)], String(status));
    W.map.clear(); assert.strictEqual((await W.get('./', 1))[0], status >= 500 || status === 429 ? 'none' : '오류 ' + status);
  }
  // 설치: 여는 데 드는 파일이 빠지면 끝내지 않는다(예전 판이 계속 맡는다). 그림은 빠져도 된다
  W = world(); W.all = 'x'; W.net[O] = page(V); W.net[abs('icons/icon-192.png')] = undefined; assert.deepStrictEqual(await W.install(), ['ok', true]);
  for (const [u, v] of [[A, js('9.9.9')], [O, page('9.9.9')], [abs('js/rec.js?v=' + V), 'cut']]) { W = world(); W.all = 'x'; W.net[O] = page(V); W.net[abs(u)] = v; if (v === 'cut') { const n = W.net; W.net = new Proxy(n, { get: (o, k) => { if (k === u) throw new TypeError('off'); return o[k]; } }); } let r; try { r = await W.install(); } catch (e) { r = ['no', false]; } assert.deepStrictEqual(r, ['no', false], u); }
});

(async () => {
  let bad = 0, n = 0;
  for (const [name, f] of tests) {
    try { await f(); console.log('ok ' + (++n) + ' ' + name); }
    catch (e) { bad++; console.log('실패 ' + name + '\n   ' + String((e && e.stack) || e).split('\n').slice(0, 12).join('\n   ')); }
  }
  console.log(bad ? '실패 ' + bad + '개 / ' + tests.length : 'rec.js 검사 ' + n + '개 통과');
  process.exit(bad ? 1 : 0);
})();
process.on('unhandledRejection', (e) => { console.error('처리되지 않은 거절', e); process.exit(1); });
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
