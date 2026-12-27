/* 녹음 끊김 알림(pt/js/alert.js)과 서비스 워커의 알림 부분(pt/sw.js) 검사. 시계·화면·녹음기·서버를 흉내 낸다(브라우저 없이, 기다리지 않고).
   node tests/pt/alert_app.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const PT = path.join(__dirname, '../../pt/');
const SRC = fs.readFileSync(PT + 'js/alert.js', 'utf8'), UTIL = fs.readFileSync(PT + 'js/util.js', 'utf8'), SW = fs.readFileSync(PT + 'sw.js', 'utf8');
let n = 0;
const ok = (name) => { n++; console.log('ok   ' + name); };
const turn = () => new Promise((r) => setImmediate(r));
const plain = (o) => JSON.parse(JSON.stringify(o));

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/31.0 Chrome/142.0.0.0 Mobile Safari/537.36',
  tablet: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1',
  safari163: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36'
};
const KEY = 'BNc-_w', KEYB = [4, 215, 62, 255];   // 서버의 공개 열쇠(시험용 토막)와 그 바이트
const BASE = 'https://app.example/x/pt/';

/* 한 폰. o: ua, touch, alone(홈 화면 아이콘), perm, push(서버의 판, -1 이면 아직 모름), store(저장해 둔 설정), token, native, inapp, noPush */
function phone(o) {
  o = Object.assign({ ua: UA.android, touch: 5, alone: false, perm: 'granted', push: 1, token: 'tok-1' }, o);
  const S = { now: 1766600000000, timers: [], sent: [], log: [], els: {}, shown: [], closed: [], net: 'ok', beacon: true, replies: {}, store: {}, asked: 0, subs: [], unsubs: 0, live: null, made: 0 };
  if (o.store) S.store.ngpt_alert = JSON.stringify(o.store);
  // 녹음기: 끊긴 동안 공백이 실제 시간만큼 는다(rec.js 의 gapMs 와 같다)
  const rec = { on: false, tap: false, gap: 0, since: 0 };
  S.mute = () => { if (!rec.since) rec.since = S.now; }; S.unmute = () => { if (rec.since) rec.gap += S.now - rec.since; rec.since = 0; }; S.rec = rec;
  let tid = 0;
  const FakeDate = class extends Date { constructor(...a) { if (a.length) super(...a); else super(S.now); } static now() { return S.now; } };
  const win = [], doc = [];
  const add = (l) => (t, f, cap) => { l.push({ t, f, cap: cap === true || !!(cap && cap.capture) }); };
  const note = (x) => ({ title: x[0], tag: x[1].tag || '', data: x[1].data, o: x[1], close() { S.closed.push(this.tag || this.title); S.shown = S.shown.filter((y) => y !== this); } });
  const reg = S.reg = {
    scope: BASE, active: {}, showNotification: async (t, x) => { const one = note([t, x]); S.shown = S.shown.filter((y) => !one.tag || y.tag !== one.tag).concat(one); S.log.push('show ' + t); },
    getNotifications: async () => S.shown.slice(),
    pushManager: {
      getSubscription: async () => S.sub || null,
      subscribe: async (x) => { if (S.subFail) { const e = new Error('x'); e.name = 'AbortError'; throw e; } S.subs.push(Array.from(x.applicationServerKey)); S.sub = mkSub(x.applicationServerKey); return S.sub; }
    }
  };
  const mkSub = S.mkSub = (key) => { const id = ++S.made; return { options: { applicationServerKey: Uint8Array.from(key).buffer }, unsubscribe: async () => { S.unsubs++; S.sub = null; return true; }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + id, expirationTime: null, keys: { p256dh: 'P', auth: 'A' } }) }; };
  const heard = [];
  S.swSay = (d, port) => heard.forEach((f) => f({ data: d, ports: port ? [port] : [] }));
  const take = (via, u, body) => { const b = JSON.parse(body); S.sent.push(Object.assign({ via, at: S.now }, b)); S.log.push(b.op + (b.why ? ':' + b.why : '')); assert.strictEqual(u, 'https://store.example/pt-push'); return b; };
  const reply = (b) => { const r = S.replies[b.op]; return typeof r === 'function' ? r(b) : r || { status: 200, j: b.op === 'key' ? { ok: 1, key: KEY } : b.op === 'sub' ? { ok: 1, last: null } : b.op === 'beat' ? { ok: 1, sub: true } : { ok: 1 } }; };
  const nav = {
    userAgent: o.ua, maxTouchPoints: o.touch, standalone: o.alone,
    sendBeacon: (u, b) => { if (!S.beacon) return false; assert.strictEqual(typeof b, 'string'); take('beacon', u, b); return true; },
    serviceWorker: { addEventListener: (t, f) => { heard.push(f); }, getRegistration: async () => reg, register: async () => reg }
  };
  const box = {
    console, Promise, JSON, Math, Object, Array, String, Number, RegExp, Error, Uint8Array, URL, TextEncoder, TextDecoder, AbortController, Date: FakeDate, atob: (s) => Buffer.from(s, 'base64').toString('latin1'),
    crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } },
    setTimeout: (f, ms) => { S.timers.push({ id: ++tid, at: S.now + (ms || 0), f }); return tid; }, clearTimeout: (id) => { S.timers = S.timers.filter((t) => t.id !== id); },
    localStorage: { getItem: (k) => (k in S.store ? S.store[k] : null), setItem: (k, v) => { S.store[k] = String(v); } },
    navigator: nav, location: { href: BASE + '#/', origin: 'https://app.example', pathname: '/x/pt/', hash: '#/' },
    addEventListener: add(win), matchMedia: () => ({ matches: o.alone }), APP_CONFIG: { R2_WORKER_URL: 'https://store.example/' },
    document: { visibilityState: 'visible', addEventListener: add(doc), getElementById: (id) => S.els[id] || null, querySelectorAll: () => [] },
    Notification: { permission: o.perm, requestPermission: () => { S.asked++; S.log.push('ask-permission'); return new Promise((r) => { S.answer = (v) => { box.Notification.permission = v; r(v); }; }); } },
    PushManager: function () { },
    fetch: (u, i) => {
      const b = take(i.keepalive ? 'keep' : 'fetch', u, i.body);
      assert(!i.headers, '머리말을 붙이면 미리 묻는 요청(preflight)이 생긴다'); assert.strictEqual(i.credentials, 'omit');
      if (S.net === 'down') return Promise.reject(new TypeError('Failed to fetch'));
      if (S.net === 'hang') return new Promise((_, no) => { if (i.signal) i.signal.addEventListener('abort', () => no(new Error('abort'))); });
      const r = reply(b); return Promise.resolve({ status: r.status, json: async () => r.j });
    }
  };
  if (o.noPush) { delete box.PushManager; }
  box.window = box; vm.createContext(box);
  vm.runInContext(UTIL, box);
  Object.assign(box.NG, {
    Auth: { token: () => S.token }, M: { live: () => S.live }, ui: { swReg: reg, inapp: !!o.inapp, recSid: null },
    AI: { pushV: () => (o.push > 0 ? o.push : 0), caps: () => ({ at: o.push < 0 ? 0 : 1 }), capsLoad: async () => { S.asks = (S.asks || 0) + 1; if (S.old) o.push = 0; return {}; } },
    darkOk: o.dark == null ? undefined : () => o.dark,
    Rec: { native: !!o.native, isOn: () => rec.on, needTap: () => rec.tap, gapMs: () => rec.gap + (rec.since ? S.now - rec.since : 0) }
  });
  S.token = o.token; S.box = box; S.o = o;
  vm.runInContext(SRC, box);
  S.A = box.NG.Alert;
  // 문서에서 듣는 녹음(rec.js)과 저장(app.js)의 자리
  doc.push({ t: 'visibilitychange', f: () => S.log.push('rec.js·app.js') }); win.push({ t: 'pagehide', f: () => S.log.push('app.js pagehide') });
  S.fire = (t, onWin) => { win.filter((l) => l.t === t && l.cap).concat(onWin ? [] : doc.filter((l) => l.t === t), win.filter((l) => l.t === t && !l.cap)).forEach((l) => l.f({ type: t })); };
  S.adv = async (ms) => {   // 시계를 ms 만큼 돌린다
    const end = S.now + ms; await turn();
    for (;;) { const t = S.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!t) break; S.now = Math.max(S.now, t.at); S.timers = S.timers.filter((x) => x !== t); t.f(); await turn(); }
    S.now = end; await turn();
  };
  S.hide = () => { box.document.visibilityState = 'hidden'; S.fire('visibilitychange'); };
  S.show = () => { box.document.visibilityState = 'visible'; S.fire('visibilitychange'); };
  // 폰이 앱을 재운 동안: 타이머도 돌지 않고 시계만 간다
  S.freeze = async (ms) => { S.now += ms; await turn(); };
  S.lesson = async () => { rec.on = true; box.NG.ui.recSid = 's1'; S.live = { id: 's1', rec: true }; S.A.begin(); await turn(); };
  S.stop = async () => { S.A.end(); rec.on = false; box.NG.ui.recSid = null; await turn(); };
  S.ops = (op) => S.sent.filter((x) => !op || x.op === op);
  S.st = () => JSON.parse(S.store.ngpt_alert || '{}');
  return S;
}
const ON = { on: 1, no: 1, dev: 'd'.repeat(32) };
// 알림을 켠 폰에서 앱을 열고(서버에 적고) 수업 녹음을 시작한 상태. 여기까지 나간 것은 비운다
async function lesson(o) {
  const S = phone(Object.assign({ store: ON }, o));
  S.A.boot(); await S.adv(10); await S.lesson(); await S.adv(0);
  S.boot = S.sent; S.sent = []; S.log = [];
  return S;
}

(async function () {
  // ---------- 꺼져 있으면 아무것도 하지 않는다 ----------
  for (const [name, o] of [['켜지 않은 폰', { store: {} }], ['설치형 앱', { store: ON, native: true }], ['폰이 알림을 막아 둠', { store: ON, perm: 'denied' }], ['이 기능이 없는 서버', { store: ON, push: 0 }]]) {
    const S = phone(o); S.shown = [];
    S.A.boot(); await S.adv(100);
    const boot = S.sent.length; S.sent = [];
    await S.lesson(); await S.adv(30000); S.hide(); S.fire('pagehide', true); await S.adv(30000); S.show(); await S.adv(12000); S.mute(); await S.adv(20000); S.A.end(); await S.adv(40000);
    assert.strictEqual(boot, 0, name + ': 앱을 열 때'); assert.deepStrictEqual(plain(S.sent), [], name); assert.strictEqual(S.timers.length, 0, name + ': 타이머'); assert.strictEqual(S.shown.length, 0); assert.strictEqual(S.asked, 0);
    assert.strictEqual(S.A._t.run(), null);
  }
  ok('켜지 않은 폰·설치형 앱·알림이 막힌 폰·이 기능이 없는 서버에서는 요청도 타이머도 알림도 없다');

  // ---------- 살아 있다는 신호 ----------
  {
    const S = await lesson(), first = S.boot;
    assert.deepStrictEqual(first.map((x) => x.op), ['key', 'sub', 'beat']);
    const b = first[2];
    assert.deepStrictEqual([b.via, b.t, b.dev, b.q, b.n, b.st], ['fetch', 'tok-1', ON.dev, 1, 0, 'rec']); assert(/^[A-Za-z0-9_-]{8,32}$/.test(b.run));
    assert.strictEqual(S.st().run, b.run, '앱이 꺼졌다 켜질 때를 위해 적어 둔다');
    await S.adv(35000);
    const l = S.ops('beat'); assert.strictEqual(l.length, 3); assert.deepStrictEqual(l.map((x) => x.q), [2, 3, 4]); assert(l.every((x) => x.run === b.run && x.st === 'rec'));
    assert(l.every((x, i) => i === 0 || Math.abs(x.at - l[i - 1].at - 10000) <= 1000), '10초 간격'); assert.strictEqual(S.sent.length, 3, '그 밖에는 나가지 않는다');
    ok('녹음하는 동안 화면이 보이면 10초마다 신호가 한 번 간다(녹음을 켜면 바로 첫 신호)');
  }
  {
    const S = await lesson(); S.net = 'hang';
    let open = 0, max = 0; const f = S.box.fetch; S.box.fetch = (u, i) => { open++; max = Math.max(max, open); return f(u, i).finally(() => { open--; }); };
    await S.adv(65000);
    assert.strictEqual(max, 1); assert(S.ops('beat').length >= 5);
    S.net = 'down'; S.sent = []; await S.adv(30000); assert.strictEqual(S.ops('beat').length, 3); assert.strictEqual(S.sent.length, 3, '실패해도 조용히 다음 차례를 기다린다');
    // 기다리는 한도를 둘 수 없는 옛 폰: 답이 25초 만에 와도 겹치지 않고, 온 뒤에는 이어서 보낸다
    const T = await lesson(); delete T.box.AbortController; open = max = 0; T.box.fetch = (u, i) => { open++; max = Math.max(max, open); T.sent.push(JSON.parse(i.body)); return new Promise((_, no) => { T.box.setTimeout(() => { open--; no(new Error('늦은 실패')); }, 25000); }); };
    await T.adv(90000); assert.strictEqual(max, 1); assert(T.ops('beat').length >= 3 && T.ops('beat').length <= 4, String(T.ops('beat').length));
    ok('답이 오지 않아도 신호는 겹치지 않고, 실패는 조용히 넘긴다');
  }

  // ---------- 화면이 사라짐 ----------
  {
    const S = await lesson(); await S.adv(3000);
    S.hide(); S.fire('freeze'); S.fire('pagehide', true);
    assert.deepStrictEqual(S.log, ['hid:hide', 'rec.js·app.js', 'app.js pagehide'], '녹음·저장보다 먼저, 한 번만 나간다');
    const h = S.sent[0]; assert.strictEqual(S.sent.length, 1);
    assert.deepStrictEqual([h.via, h.op, h.t, h.dev, h.n, h.why, h.run], ['beacon', 'hid', 'tok-1', ON.dev, 1, 'hide', S.boot[2].run]);
    await S.adv(60000); assert.strictEqual(S.sent.length, 1, '숨은 동안에는 신호를 보내지 않는다');
    ok('화면이 사라지면 녹음을 끊고 저장하는 일보다 먼저 hid 가 한 번 나간다(visibilitychange·freeze·pagehide 가 다 와도 한 번)');

    S.sent = []; S.show(); await S.adv(1500);
    const r = S.ops('back'); assert.strictEqual(r.length, 1); assert.deepStrictEqual([r[0].via, r[0].run, r[0].n], ['fetch', h.run, 1]); assert(r[0].at - (S.now - 1500) >= 500 && r[0].at - (S.now - 1500) <= 1000);
    assert(S.ops('beat').every((x) => x.st === 'mute' || x.at >= r[0].at), 'back 을 보내기 전의 신호는 녹음 중이라고 하지 않는다');
    await S.adv(20000); assert.strictEqual(S.ops('back').length, 1); assert(S.ops('beat').slice(-1)[0].st === 'rec' && S.ops('beat').slice(-1)[0].n === 1);
    S.sent = []; S.hide(); assert.deepStrictEqual([S.sent[0].op, S.sent[0].n], ['hid', 2]); S.show(); await S.adv(200); S.hide(); assert.deepStrictEqual(S.ops('hid').map((x) => x.n), [2, 3]); assert.strictEqual(S.ops('back').length, 0, '잠깐 보인 것만으로는 이어졌다고 하지 않는다');
    ok('돌아와서 소리가 다시 들어오면 back 이 한 번, 다음에 끊기면 번호가 하나씩 는다');
  }
  {
    const S = await lesson(); S.beacon = false; S.hide();
    assert.deepStrictEqual([S.sent.length, S.sent[0].via, S.sent[0].op], [1, 'keep', 'hid']);
    ok('sendBeacon 이 거절하면 keepalive 요청으로 보낸다');
  }
  {
    // 화면 상태가 바뀐 것을 알려 주지 않은 때: 1초마다 살피다가 알아챈다
    const S = await lesson(); S.box.document.visibilityState = 'hidden'; await S.adv(1100); assert.deepStrictEqual(S.sent.map((x) => x.op), ['hid']);
    S.box.document.visibilityState = 'visible'; await S.adv(2500); assert.strictEqual(S.ops('back').length, 1);
    ok('화면 상태가 바뀐 것을 알림 없이 놓쳐도 1초 안에 알아챈다');
  }

  // ---------- 아이폰: 돌아와도 마이크가 바로 살아나지 않는 때 ----------
  {
    const S = await lesson({ ua: UA.iphone, alone: true });
    S.hide(); S.mute(); await S.adv(1000); await S.freeze(60000);
    S.sent = []; S.show(); await S.adv(5000);
    assert.strictEqual(S.ops('back').length, 0, '화면이 보이는 것만으로는 이어졌다고 하지 않는다'); assert(S.ops('beat').every((x) => x.st === 'mute')); assert.strictEqual(S.ops('hid').length, 0);
    await S.adv(5000); const h = S.ops('hid'); assert.deepStrictEqual(h.map((x) => [x.n, x.why]), [[2, 'mute']], '8초가 지나도 멈춰 있으면 다음 번호로 다시 알린다');
    await S.adv(30000); assert.strictEqual(S.ops('hid').length, 1, '멈춰 있는 동안 되풀이하지 않는다'); assert.strictEqual(S.ops('back').length, 0);
    const t = S.now; S.unmute(); await S.adv(2000); const b = S.ops('back'); assert.deepStrictEqual(b.map((x) => x.n), [2]); assert(b[0].at - t <= 1200);
    assert.strictEqual(S.shown.length, 0, '아이폰에서는 앱이 스스로 알림을 띄우지 않는다');
    ok('아이폰: 화면이 돌아와도 소리가 들어오기 전에는 back 을 보내지 않고, 8초가 지나면 why:mute 로 다시 알린다');
  }
  {
    const S = await lesson({ ua: UA.iphone, alone: true });
    S.hide(); S.mute(); await S.adv(500); await S.freeze(20000); S.sent = []; S.show(); await S.adv(400); S.unmute(); await S.adv(1500);
    assert.deepStrictEqual(S.ops('back').map((x) => x.n), [1]); assert.strictEqual(S.ops('hid').length, 0);
    ok('아이폰: 입력이 스스로 살아나면 바로 back');
  }

  {
    // 돌아오는 순간 visibilitychange·pageshow·focus·resume 이 같은 때에 온다
    const S = await lesson({ ua: UA.iphone, alone: true }); S.hide(); S.mute(); await S.adv(1000); await S.freeze(30000); S.sent = []; const t = S.now;
    S.show(); ['pageshow', 'focus', 'resume'].forEach((x) => S.fire(x, true)); assert.strictEqual(S.A._t.run().ok, false); await S.adv(1000); S.fire('focus', true); S.fire('focus', true); await S.adv(9000);
    const h = S.ops('hid'); assert.strictEqual(h.length, 1); assert(h[0].at - t >= 8000 && h[0].at - t <= 8500, '신호가 겹쳐도 멈춘 시간을 처음부터 다시 세지 않는다: ' + (h[0].at - t)); assert.strictEqual(S.ops('back').length, 0);
    ok('돌아오는 순간 신호가 한꺼번에 와도 녹음 중이라고 잘못 보지 않는다');
  }

  // ---------- 화면은 보이는데 멈춤 ----------
  {
    const S = await lesson(); S.mute(); await S.adv(6000); S.unmute(); await S.adv(6000); assert.strictEqual(S.ops('hid').length, 0, '6초 끊긴 것은 알리지 않는다');
    S.rec.gap += 25000; await S.adv(6000); assert.strictEqual(S.ops('hid').length, 0, '빈 구간이 나와 공백이 한꺼번에 는 것은 지금 멈춘 것이 아니다');
    for (const [name, go, undo] of [['입력이 꺼짐(전화)', S.mute, S.unmute], ['화면을 눌러야 이어짐', () => { S.rec.tap = true; }, () => { S.rec.tap = false; }], ['녹음기가 스스로 멈춤', () => { S.rec.on = false; }, () => { S.rec.on = true; }]]) {
      S.sent = []; const t = S.now, m = S.A._t.run().n; go(); await S.adv(25000);
      const h = S.ops('hid'); assert.deepStrictEqual(h.map((x) => [x.n, x.why, x.via]), [[m + 1, 'mute', 'beacon']], name); assert(h[0].at - t >= 8000 && h[0].at - t <= 10000, name + ' ' + (h[0].at - t)); assert(S.ops('beat').slice(-1)[0].st === 'mute', name);
      undo(); await S.adv(2000); assert.deepStrictEqual(S.ops('back').map((x) => x.n), [m + 1], name);
    }
    ok('화면이 보이는 채 8초 넘게 멈추면(전화·누르기 필요·녹음기 멈춤) 한 번 알리고, 이어지면 back');
  }
  {
    const S = await lesson(); S.hide(); await S.adv(2000); S.net = 'down'; S.sent = []; S.show(); await S.adv(8000);
    const t = S.ops('back'); assert(t.length >= 2 && t.length <= 3 && t.every((x) => x.n === 1), String(t.length));
    S.net = 'ok'; await S.adv(15000); const k = S.ops('back').length; S.sent = []; await S.adv(20000); assert(k <= 5); assert.strictEqual(S.ops('back').length, 0); assert.strictEqual(S.ops('beat').length, 2);
    S.replies.back = { status: 401, j: {} }; S.hide(); S.sent = []; S.show(); await S.adv(9000); assert.strictEqual(S.ops('back').length, 1, '서버가 거절한 것은 다시 보내지 않는다');
    ok('막 돌아온 폰에 인터넷이 없으면 back 을 몇 번 더 보내고 그친다');
  }

  // ---------- 끝 ----------
  {
    const S = await lesson(); await S.adv(5000); S.sent = []; await S.stop();
    assert.deepStrictEqual(S.sent.map((x) => [x.via, x.op, x.run]), [['beacon', 'end', S.boot[2].run]]); assert.strictEqual(S.st().run, '');
    assert.strictEqual(S.st().fin, S.boot[2].run); await S.adv(4000); assert.deepStrictEqual([S.sent.slice(1).map((x) => [x.via, x.op, x.run]), S.st().fin], [[['fetch', 'end', S.boot[2].run]], ''], '맡겨 둔 말은 답을 볼 수 없으니 한 번 더 물어 확인한다');
    await S.adv(60000); S.hide(); await S.adv(10000); S.show(); await S.adv(10000); S.fire('online', true); S.A.end(); assert.strictEqual(S.sent.length, 2); assert.strictEqual(S.timers.length, 0);
    await S.lesson(); await S.adv(0); assert.notStrictEqual(S.ops('beat')[0].run, S.boot[2].run, '녹음을 다시 켜면 새 번호로'); assert.strictEqual(S.ops('beat')[0].n, 0);
    ok('녹음을 끄거나 수업을 끝내면 end 를 보내고, 서버가 들었는지 확인한 뒤 조용해진다. 다시 켜면 새 녹음으로 센다');
  }
  {
    // 인터넷이 없을 때 끝낸 수업: 서버가 듣기 전까지, 인터넷이 돌아왔을 때 · 화면이 보일 때 · 앱을 다시 열었을 때 또 말한다
    for (const [name, again] of [['인터넷이 돌아옴', (S) => S.fire('online', true)], ['화면이 보임', (S) => S.fire('visibilitychange')], ['앱을 다시 엶', null]]) {
      let S = await lesson(); const id = S.boot[2].run; S.net = 'down'; S.beacon = false; await S.stop(); await S.adv(40000);
      assert.deepStrictEqual([S.st().fin, S.st().run, S.timers.length], [id, '', 0], name + ': 몇 번 더 말하고 그친다'); assert.deepStrictEqual(S.ops('end').filter((x) => x.via === 'fetch').map((x) => (x.at - S.sent.filter((y) => y.op === 'end' && y.via === 'fetch')[0].at) / 1000), [0, 3, 6, 9, 12, 15, 18, 21, 24]); S.fire('online', true); await S.adv(10); assert.strictEqual(S.st().fin, id);
      if (again) { S.net = 'ok'; S.sent = []; again(S); again(S); } else { S = phone({ store: S.st() }); S.A.boot(); }
      await S.adv(10); assert.deepStrictEqual([S.ops('end').map((x) => [x.via, x.run]), S.st().fin], [[['fetch', id]], ''], name); S.sent = []; S.fire('online', true); await S.adv(5000); assert.strictEqual(S.ops('end').length, 0, name);
    }
    // 와이파이는 잡혀 있어 폰이 '인터넷이 돌아왔다'고 말해 주지 않는 곳
    const V = await lesson(); V.net = 'down'; V.beacon = false; await V.stop(); await V.adv(9000); V.net = 'ok'; V.sent = []; await V.adv(3000); assert.deepStrictEqual([V.ops('end').length, V.st().fin], [1, ''], '스스로 다시 말한다'); await V.adv(60000); assert.deepStrictEqual([V.ops('end').length, V.timers.length], [1, 0]);
    const T = await lesson(); T.replies.end = { status: 404, j: {} }; await T.stop(); await T.adv(5000); assert.strictEqual(T.st().fin, '', '서버가 모르는 말이라고 하면 되풀이하지 않는다');
    const U = await lesson(); U.net = 'down'; await U.stop(); U.sent = []; await U.A.off(); await U.adv(100); U.net = 'ok'; U.sent = []; U.fire('online', true); await U.adv(5000); assert.strictEqual(U.sent.length, 0, '끈 뒤에는 말하지 않는다');
    ok('인터넷이 없을 때 끝낸 수업은 서버가 들을 때까지 다시 알린다(끊겼다는 헛알림을 막는다)');
  }
  {
    // 숨은 채 앱이 꺼졌다가 다시 열림
    const S = phone({ store: Object.assign({ run: 'old-run-1' }, ON) }); S.shown = [{ title: '녹음이 멈췄습니다', tag: 'rec-old-run-1', close() { S.closed.push(this.tag); } }];
    S.A.boot(); await S.adv(10); assert.deepStrictEqual(S.ops('end').map((x) => x.run), ['old-run-1']); assert.deepStrictEqual(S.closed, ['rec-old-run-1']); assert.strictEqual(S.st().run, '');
    const T = phone({ store: Object.assign({ run: 'old-run-1' }, ON) }); T.live = { id: 's1', rec: true }; T.A.boot(); await T.adv(3000); assert.strictEqual(T.ops('end').length, 0, '수업을 이어 갈 참이면 녹음이 다시 켜질 때까지 알림을 끄지 않는다');
    await T.lesson(); assert.deepStrictEqual(T.sent.filter((x) => /end|beat/.test(x.op)).map((x) => [x.op, x.run === 'old-run-1']), [['end', true], ['beat', false]]);
    const U = phone({ store: Object.assign({ run: 'old-run-1' }, ON) }); U.live = { id: 's1', rec: true }; U.A.boot(); await U.adv(100); U.A.end(); assert.deepStrictEqual(U.ops('end').map((x) => x.run), ['old-run-1'], '녹음 없이 진행을 고르거나 수업을 끝낸 때');
    ok('앱이 꺼졌다 다시 열리면: 이어 갈 수업이 없을 때, 녹음이 다시 켜질 때, 녹음을 그만둘 때 앞의 녹음을 끝낸다');
  }
  {
    // 다른 창이 녹음을 이어받은 뒤 옛 창이 끝낼 때: 새 창이 적어 둔 것을 지우지 않는다
    const S = await lesson(); S.store.ngpt_alert = JSON.stringify(Object.assign({}, S.st(), { run: 'new-window' })); await S.stop(); assert.strictEqual(S.st().run, 'new-window'); assert.strictEqual(S.ops('end').length, 1);
    ok('창을 바꿔 이어 쓸 때 옛 창은 제 녹음만 끝낸다');
  }

  // ---------- 안드로이드가 스스로 띄우는 알림, 치우기 ----------
  {
    const S = await lesson(), tag = 'rec-' + S.boot[2].run; S.hide(); await S.adv(4500); assert.strictEqual(S.shown.length, 0); await S.adv(1000); assert.strictEqual(S.shown.length, 1);
    const x = S.shown[0]; assert.deepStrictEqual([x.title, x.o.body, x.tag, x.o.renotify, x.o.requireInteraction, x.o.lang, x.data.kind, x.data.local], ['녹음이 멈췄습니다', '앱을 열고 “녹음 중” 표시를 확인하세요. 마이크 허용을 물으면 허용을 누르세요.', tag, true, true, 'ko', 'cut', true]);
    [x.o.icon, x.o.badge].forEach((f) => assert(fs.existsSync(PT + f), f));
    const other = { title: '시험 알림입니다', tag: 'test', close() { S.closed.push('test'); } }, golf = { title: '리포트', tag: 'golfpt', close() { S.closed.push('golf'); } }; S.shown.push(other, golf);
    S.show(); await S.adv(2000); assert.deepStrictEqual(S.closed, [tag]);
    S.shown.push({ title: '녹음이 멈췄습니다', tag, close() { S.closed.push('늦게 온 것'); S.shown = S.shown.filter((y) => y !== this); } }); await S.adv(20000); assert.strictEqual(S.closed.length, 1); await S.adv(11000); assert.deepStrictEqual(S.closed, [tag, '늦게 온 것'], '약 30초 뒤 한 번 더 치운다'); assert.strictEqual(S.shown.length, 2);
    ok('안드로이드: 5초 뒤에도 숨어 있으면 서버와 같은 글·꼬리표로 앱이 띄우고, 돌아오면 이 녹음의 알림만 지금과 30초 뒤에 치운다');

    S.closed = []; S.hide(); await S.adv(3000); S.show(); await S.adv(6000); assert.strictEqual(S.shown.length, 2, '5초 안에 돌아오면 띄우지 않는다');
    S.hide(); await S.adv(6000); assert.strictEqual(S.shown.length, 3); S.show(); await S.adv(2000); S.hide(); await S.adv(6000); assert.strictEqual(S.shown.length, 3); await S.adv(26000); assert.strictEqual(S.shown.length, 3, '다시 끊긴 동안에는 앞서 약속한 치우기가 지금의 알림을 치우지 않는다');
    await S.stop(); await S.adv(10); assert.strictEqual(S.shown.length, 2);
    ok('5초 안에 돌아오면 띄우지 않고, 다시 끊긴 동안에는 알림을 치우지 않는다');
  }
  {
    const S = await lesson(); S.hide(); S.rec.on = false; await S.adv(8000); assert.strictEqual(S.shown.length, 0);
    const T = await lesson(); T.hide(); await T.adv(2000); await T.stop(); await T.adv(20000); assert.strictEqual(T.shown.length, 0);
    // 아이폰의 알림에는 꼬리표가 남지 않을 수 있다: 제목으로 알아본다
    const P = await lesson({ ua: UA.iphone, alone: true }); P.hide(); P.mute(); await P.adv(8000); assert.strictEqual(P.shown.length, 0); ['녹음이 멈췄습니다', '녹음 신호가 끊겼습니다', '시험 알림입니다'].forEach((t) => P.shown.push({ title: t, tag: '', close() { P.closed.push(t); } }));
    P.unmute(); P.show(); await P.adv(2000); assert.deepStrictEqual(P.closed, ['녹음이 멈췄습니다', '녹음 신호가 끊겼습니다']);
    ok('숨은 사이 수업이 끝났으면 띄우지 않는다. 아이폰에서는 띄우지 않고, 꼬리표 없는 알림은 제목으로 알아보고 치운다');
  }

  // ---------- 켤 수 있는가 ----------
  {
    const T = [
      ['안드로이드 크롬', {}, 'ok'], ['아직 묻지 않음', { perm: 'default' }, 'ok'], ['막아 둠', { perm: 'denied' }, 'denied'], ['컴퓨터라고 말하는 안드로이드 태블릿', { ua: UA.tablet }, 'ok'],
      ['아이폰 홈 화면 앱', { ua: UA.iphone, alone: true, perm: 'default' }, 'ok'], ['아이폰 사파리', { ua: UA.safari, noPush: true }, 'install'], ['iOS 16.3 사파리', { ua: UA.safari163, noPush: true }, 'old'], ['아이패드 사파리', { ua: UA.ipad, noPush: true }, 'install'],
      ['알림이 없는 옛 iOS 의 홈 화면 앱', { ua: UA.iphone, alone: true, noPush: true }, 'old'], ['맥', { ua: UA.mac, touch: 0 }, 'no'], ['윈도', { ua: UA.win, touch: 10 }, 'no'], ['옛 서버', { push: 0 }, 'no'], ['서버의 답을 아직 듣지 못함', { push: -1 }, 'no'],
      ['카카오톡 안', { inapp: true }, 'no'], ['알림을 모르는 브라우저', { noPush: true }, 'no'], ['설치형 앱', { native: true }, 'no']
    ];
    T.forEach(([name, o, want]) => assert.strictEqual(phone(o).A.can(), want, name));
    ok('켤 수 있는지 가린다(' + T.length + '가지: 아이폰 사파리는 홈 화면에 추가부터, 컴퓨터·옛 서버·다른 앱 안은 안 됨)');
  }

  // ---------- 켜기·끄기 ----------
  {
    const S = phone({ perm: 'default' }); const p = S.A.on();
    assert.strictEqual(S.log[0], 'ask-permission', '누른 그 자리에서 폰에 먼저 묻는다'); assert.strictEqual(S.A.on(), p, '두 번 눌러도 한 번만'); assert.strictEqual(S.asked, 1);
    await S.adv(5000); S.answer('granted'); const r = await p; assert.deepStrictEqual(plain(r), { ok: true, msg: '녹음 끊김 알림을 켰습니다. 설정에서 시험 알림을 보내 보세요.' });
    assert.deepStrictEqual(S.sent.map((x) => x.op), ['key', 'sub']); assert.deepStrictEqual(S.subs, [KEYB], '서버의 열쇠로 연결한다');
    const b = S.sent[1]; assert.deepStrictEqual([b.sub, b.app, b.os, b.t], [{ endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'P', auth: 'A' } }, BASE, 'android', 'tok-1']);
    assert(/^[A-Za-z0-9_-]{16,64}$/.test(b.dev)); assert(b.dev === S.sent[0].dev && S.st().dev === b.dev && S.st().on === 1);
    assert(JSON.stringify(S.st()).indexOf('tok-1') < 0, '로그인 토큰은 저장하지 않는다'); assert(S.sent.every((x) => JSON.stringify(x).length < 6000));
    ok('켜기: 폰에 먼저 묻고, 열쇠를 받아 연결하고, 서버에 적는다');

    S.sent = []; await S.lesson(); assert.deepStrictEqual(S.sent.map((x) => x.op), ['beat'], '이미 적은 폰은 다시 적지 않는다'); S.sent = [];
    await S.A.off(); assert.deepStrictEqual(S.sent.map((x) => x.op), ['end', 'unsub']); assert.strictEqual(S.unsubs, 1); assert.strictEqual(S.st().on, 0); await S.adv(40000); S.hide(); await S.adv(9000); assert.strictEqual(S.sent.length, 2); assert.strictEqual(S.timers.length, 0);
    ok('끄기: 알리던 녹음을 끝내고 연결을 지운다. 그 뒤로는 아무것도 보내지 않는다');
    const T = phone({ store: ON }); T.sub = T.mkSub(KEYB); T.A.boot(); await T.adv(10); await T.lesson(); T.sent = [];
    T.A.leave(); assert.deepStrictEqual([T.sent.map((x) => x.op), T.sent[1].t, T.st().on, T.unsubs], [['end', 'unsub'], 'tok-1', 1, 0]); T.sent = []; T.A.boot(); await T.adv(10); assert.deepStrictEqual([T.ops('sub').length, T.subs.length], [1, 0]);
    const F = phone({ store: {} }); F.A.leave(); assert.strictEqual(F.sent.length, 0);
    // 알림을 모르는 옛 서버로 되돌렸다: 그 서버도 401 로 답한다. 서버에 다시 물어 로그인 탓을 하지 않는다
    const B = phone({ store: ON }); B.sub = B.mkSub(KEYB); B.A.boot(); await B.adv(10); await B.lesson(); B.replies.beat = { status: 401, j: {} }; B.old = true; await B.adv(25000);
    assert(/저장 서버가 지금은 알림을 보낼 수 없습니다/.test(B.A.setCard()) && !/로그인이 풀렸습니다/.test(B.A.setCard())); assert.strictEqual(B.asks, 2, '앱을 열 때와 거절당했을 때 한 번씩');
    const W = phone({ store: ON }); W.sub = W.mkSub(KEYB); W.A.boot(); await W.adv(10); await W.lesson(); W.replies.beat = { status: 401, j: {} }; await W.adv(25000); assert(/로그인이 풀렸습니다/.test(W.A.setCard()), '새 서버면 정말 풀린 것이다');
    ok('서버가 로그인을 거절하면 서버가 무엇을 할 수 있는지 다시 묻는다');
    ok('로그아웃: 서버의 등록만 지우고, 다시 로그인하면 같은 연결로 저절로 다시 적는다');
  }
  {
    const no = async (o, ans, set) => { const S = phone(Object.assign({ perm: 'default' }, o)); if (set) set(S); const p = S.A.on(); if (S.answer) S.answer(ans); await turn(); return [(await p).msg, S]; };
    let r = await no({}, 'denied'); assert(/막고 있습니다/.test(r[0])); assert.strictEqual(r[1].ops('sub').length, 0); assert(!r[1].st().on);
    r = await no({}, 'default'); assert(/한 번 더 묻습니다/.test(r[0])); assert.strictEqual(r[1].A.can(), 'ok');
    r = await no({}, 'granted', (S) => { S.net = 'down'; }); assert(/연결하지 못했습니다/.test(r[0])); assert(!r[1].st().on);
    r = await no({}, 'granted', (S) => { S.subFail = true; }); assert(/연결을 만들지 못했습니다/.test(r[0]));
    r = await no({}, 'granted', (S) => { S.replies.sub = { status: 501, j: {} }; }); assert(/저장 서버가 지금은/.test(r[0]));
    r = await no({ token: '' }, 'granted'); assert(/로그인/.test(r[0])); assert.strictEqual(r[1].asked, 0);
    r = await no({ push: 0 }, 'granted'); assert(r[0]); assert.strictEqual(r[1].asked, 0); assert.strictEqual(r[1].sent.length, 0);
    ok('켜지 못한 까닭마다 다른 글로 알린다(막음·안 고름·인터넷·연결 실패·서버·로그인)');
  }
  {
    const S = phone({ perm: 'granted', store: { dev: ON.dev } }); S.rec.on = true; S.box.NG.ui.recSid = 's1'; S.live = { id: 's1', rec: true };
    const p = S.A.on(); S.answer('granted'); await p; await turn(); assert.deepStrictEqual(S.sent.map((x) => x.op), ['key', 'sub', 'beat']); assert.strictEqual((await p).msg, '녹음 끊김 알림을 켰습니다.', '수업 중에는 시험하라고 하지 않는다');
    ok('수업 중에 켜면 그 자리에서 지키기 시작한다');
  }

  // ---------- 앱을 열 때 ----------
  {
    const S = phone({ store: ON }); S.sub = S.mkSub(KEYB); S.replies.sub = { status: 200, j: { ok: 1, last: { st: 503, at: Date.UTC(2026, 11, 25, 5, 3), kind: 'cut' } } }; S.A.boot(); await S.adv(10);
    assert.deepStrictEqual(S.sent.map((x) => x.op), ['key', 'sub']); assert.strictEqual(S.subs.length, 0, '열쇠가 같으면 있던 연결을 그대로 쓴다'); assert(/마지막 알림을 보내지 못했습니다\(12\/25\([월화수목금토일]\) \d\d:\d\d\)/.test(S.A.setCard()));
    S.replies.sub = { status: 200, j: { ok: 1, last: { st: 201, at: 5, kind: 'cut' } } }; await S.A.sync(); assert(!/보내지 못했습니다/.test(S.A.setCard()));
    const T = phone({ store: ON }); T.sub = T.mkSub([1, 2, 3, 4]); T.A.boot(); await T.adv(10); assert.strictEqual(T.unsubs, 1); assert.deepStrictEqual(T.subs, [KEYB], '서버의 열쇠가 바뀌었으면 새로 연결한다');
    const U = phone({ store: ON, token: '' }); U.A.boot(); await U.adv(10); assert.strictEqual(U.sent.length, 0); U.token = 'tok-2'; await U.lesson(); await U.adv(10); assert.deepStrictEqual(U.sent.map((x) => x.op).sort(), ['beat', 'key', 'sub'], '나중에 로그인했으면 수업을 시작할 때 적는다'); assert(U.sent.every((x) => x.t === 'tok-2'));
    ok('앱을 열 때 연결을 견주어 다시 적고, 마지막 알림이 실패했으면 설정 화면에 적는다');
  }
  {
    // 폰 회사의 알림 서버가 거절한 연결(끝났거나 다른 열쇠의 것)을 다시 적으면 다음 알림도 오지 않는다
    const to = (S) => S.ops('sub').map((x) => x.sub.endpoint.slice(-1)), at = 1766600001000;
    for (const st of [401, 403, 404, 410]) {
      const S = phone({ store: ON }); S.sub = S.mkSub(KEYB); S.replies.sub = { status: 200, j: { ok: 1, last: { st, at, kind: 'cut' } } }; S.A.boot(); await S.adv(10);
      assert.deepStrictEqual([to(S), S.unsubs, S.subs], [['1', '2'], 1, [KEYB]], '새로 만들어 적는다 ' + st); assert(/마지막 알림을 보내지 못했습니다/.test(S.A.setCard()));
      S.sent = []; await S.A.sync(); assert.deepStrictEqual([to(S), S.unsubs], [['2'], 1], '같은 거절로 또 만들지 않는다'); S.sent = []; const T = phone({ store: S.st() }); T.made = 1; T.sub = T.mkSub(KEYB); T.replies.sub = S.replies.sub; T.A.boot(); await T.adv(10); assert.deepStrictEqual([to(T), T.unsubs], [['2'], 0], '앱을 다시 열어도');
      S.replies.sub = { status: 200, j: { ok: 1, last: { st, at: at + 9, kind: 'cut' } } }; await S.A.sync(); assert.deepStrictEqual([to(S), S.unsubs], [['2', '3'], 2], '그 뒤에 또 거절당했으면 다시 만든다');
    }
    const N = phone({ store: ON }); N.replies.sub = { status: 200, j: { ok: 1, last: { st: 410, at, kind: 'cut' } } }; N.A.boot(); await N.adv(10); assert.deepStrictEqual([to(N), N.unsubs], [['1'], 0], '브라우저가 이미 지워 방금 새로 만든 것은 그대로 쓴다');
    for (const st of [201, 0, 429, 500]) { const S = phone({ store: ON }); S.sub = S.mkSub(KEYB); S.replies.sub = { status: 200, j: { ok: 1, last: { st, at, kind: 'cut' } } }; S.A.boot(); await S.adv(10); assert.deepStrictEqual([to(S), S.unsubs], [['1'], 0], '잠깐의 실패로는 바꾸지 않는다 ' + st); }
    const F = phone({ store: ON }); F.sub = F.mkSub(KEYB); F.subFail = true; F.replies.sub = { status: 200, j: { ok: 1, last: { st: 410, at, kind: 'cut' } } }; F.A.boot(); await F.adv(10); assert(/알림 연결이 끊어졌습니다/.test(F.A.setCard()) && /확인 필요/.test(F.A.barLine()), '새로 만들지 못했으면 켜짐이라고 하지 않는다'); F.subFail = false; F.sent = []; await F.A.sync(); assert.deepStrictEqual(to(F), ['2']); assert(/켜짐/.test(F.A.barLine()));
    ok('알림 서버가 거절한 연결은 새로 만들어 적는다(거절 한 번에 한 번). 잠깐의 실패로는 바꾸지 않는다');
  }
  {
    const S = await lesson(); S.replies.beat = { status: 200, j: { ok: 1, sub: false } }; await S.adv(65000); const k = S.ops('sub').length; assert(k === 1 || k === 2, String(k)); S.replies.beat = null; S.sent = []; await S.adv(30000); assert.strictEqual(S.ops('sub').length, 0);
    S.swSay({ ngpt: 'sub' }); await S.adv(0); assert.strictEqual(S.ops('sub').length, 1);
    ok('서버가 이 폰을 잊었거나 브라우저가 연결을 바꾸면 조용히 다시 적는다(1분에 한 번까지)');
  }

  // ---------- 시험 알림 ----------
  {
    const S = phone({ store: ON }); S.A.boot(); await S.adv(10); S.sent = [];
    const r = await S.A.test(); assert.deepStrictEqual([r.ok, r.msg], [true, '']); assert.deepStrictEqual(S.sent.map((x) => [x.op, x.wait]), [['test', 10]]); assert(/지금 화면을 끄세요/.test(S.A.setCard()));
    await S.A.test(); assert.strictEqual(S.ops('test').length, 1, '기다리는 동안 또 보내지 않는다');
    S.replies.sub = { status: 200, j: { ok: 1, last: { st: 201, at: 99, kind: 'test' } } }; await S.adv(15000); assert(/시험 알림을 보냈습니다/.test(S.A.setCard()));
    S.replies.sub = { status: 200, j: { ok: 1, last: { st: 0, at: 100, kind: 'test' } } }; await S.A.test(); await S.adv(15000); assert(/마지막 알림을 보내지 못했습니다/.test(S.A.setCard()) && !/시험 알림을 보냈습니다/.test(S.A.setCard()));
    S.net = 'down'; const f = await S.A.test(); assert(!f.ok && /연결하지 못했습니다/.test(f.msg)); assert(!/지금 화면을 끄세요/.test(S.A.setCard())); S.net = 'ok';
    // 앞의 알림이 거절되어 서버가 이 폰을 잊은 때: 진짜 서버는 {ok:0, st:0, sub:false} 로 답한다
    await S.adv(15000); let miss = 1; S.sent = []; S.replies.test = () => ({ status: 200, j: miss-- > 0 ? { ok: 0, st: 0, sub: false } : { ok: 1 } }); let seen = []; const f0 = S.box.fetch; S.box.fetch = (u, i) => { seen.push(/지금 화면을 끄세요/.test(S.A.setCard())); return f0(u, i); };
    const again = await S.A.test(); assert(again.ok); assert.deepStrictEqual(S.sent.map((x) => x.op), ['test', 'key', 'sub', 'test'], '다시 적고 한 번 더 부탁한다'); assert(seen.every((x) => !x), '서버가 맡기 전에는 화면을 끄라고 하지 않는다'); assert(/지금 화면을 끄세요/.test(S.A.setCard()));
    await S.adv(15000); miss = 9; S.sent = []; let z = await S.A.test(); assert(!z.ok && /저장 서버가 지금은/.test(z.msg)); assert.strictEqual(S.ops('test').length, 2, '두 번까지만'); assert(!/지금 화면을 끄세요|준비하고/.test(S.A.setCard()));
    S.subFail = true; S.sub = null; S.sent = []; z = await S.A.test(); assert(!z.ok && /연결을 만들지 못했습니다/.test(z.msg)); assert.strictEqual(S.ops('test').length, 1); S.subFail = false; S.replies.test = null; await S.A.sync();
    S.live = { id: 's1', rec: true }; S.sent = []; const g = await S.A.test(); assert(!g.ok && /수업 중에는/.test(g.msg)); assert.strictEqual(S.sent.length, 0);
    ok('시험 알림: 10초 뒤로 부탁하고, 돌아와서 결과를 적는다. 수업 중에는 하지 않는다');
  }

  // ---------- 화면을 꺼도 녹음이 이어지는 것을 앞선 수업에서 본 폰 ----------
  for (const o of [{}, { ua: UA.iphone, alone: true }]) {
    const S = await lesson(Object.assign({ dark: 1766500000000 }, o)), first = S.st().run, ops = () => S.sent.map((x) => x.op + (x.why ? ':' + x.why : '')), droid = !o.ua;
    S.hide(); await S.adv(120000); assert.deepStrictEqual([ops(), S.sent[0].run === first, S.shown.length], [['end'], true, 0], '화면이 꺼졌다고 멈췄다고 하지 않는다. 서버는 쉬게 한다'); assert.notStrictEqual(S.st().run, first, '그 뒤의 일은 새 이름으로 알린다');
    S.sent = []; S.mute(); await S.adv(7000); assert.deepStrictEqual(ops(), []); await S.adv(60000); assert.deepStrictEqual([ops(), S.sent[0].run === S.st().run, S.shown.length], [['hid:mute'], true, droid ? 1 : 0], '소리가 정말 끊기면 한 번 알린다');
    S.sent = []; S.unmute(); await S.adv(5000); assert.deepStrictEqual([ops(), S.shown.length], [['end'], 0], '소리가 돌아오면 그 알림을 치우고 다시 지켜본다');
    S.sent = []; S.show(); await S.adv(21000); assert(S.ops('beat').length >= 2 && S.ops('beat').every((x) => x.st === 'rec' && x.run === S.st().run), '화면이 돌아오면 다시 10초마다 신호를 보낸다'); assert.strictEqual(S.ops('hid').length, 0);
    S.sent = []; S.hide(); S.fire('pagehide', true); assert.deepStrictEqual(ops(), ['end', 'hid:hide'], '앱이 닫히거나 폰이 앱을 재우면 알린다');
  }
  { const C = (dark) => phone({ ua: UA.safari, noPush: true, store: {}, dark }).A.homeCard(); assert(/홈 화면에 추가/.test(C(0))); assert.strictEqual(C(1766500000000), '<div id="alert-home"></div>', '사파리에서 이어지는 것을 본 아이폰에는 홈 화면 앱을 권하지 않는다'); }
  { const see = (dark) => { const A = phone({ store: ON, dark }).A; return [/끊기면 알림: 켜짐/.test(A.barLine()), /알림이 오지 않을 수 있습니다/.test(A.barLine()), /화면을 끈 동안 폰이 앱을 멈추거나 닫으면/.test(A.setCard())]; }; assert.deepStrictEqual([see(0), see(1766500000000)], [[true, false, false], [true, true, true]], '화면이 꺼진 동안은 서버가 지켜보지 않으므로 알림이 오지 않을 수 있다고 말한다'); }
  ok('화면을 꺼도 녹음이 이어지는 것을 본 폰: 화면이 꺼질 때는 알리지 않고, 소리가 끊기거나 앱이 닫힐 때 알린다');

  // ---------- 화면 ----------
  {
    const all = [], see = (S) => { const h = [S.A.homeCard(), S.A.barLine(), S.A.setCard()]; all.push(...h); return h; };
    let S = phone({ perm: 'default', store: {} }), h = see(S); assert(/녹음이 끊기면 알려 드립니다/.test(h[0]) && /data-act="alertOn">알림 켜기</.test(h[0]) && /data-act="alertLater">나중에</.test(h[0])); assert(/data-act="alertOn">끊기면 알림 받기</.test(h[1])); assert(/꺼짐/.test(h[2]) && /data-act="alertOn">켜기</.test(h[2]) && !/alertTest/.test(h[2]));
    assert(h[2].indexOf('갤럭시와 갤럭시워치') < h[2].indexOf('아이폰과 애플워치'));
    S.live = { id: 's1' }; assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>', '수업 중에는 권하지 않는다'); S.live = null; S.A.later(); assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>'); assert.strictEqual(phone({ perm: 'default', store: S.st() }).A.homeCard(), '<div id="alert-home"></div>', '한 번 닫으면 다시 보이지 않는다');
    S = phone({ store: ON }); h = see(S); assert.strictEqual(h[0], '<div id="alert-home"></div>'); assert(/끊기면 알림: 켜짐/.test(h[1]) && !/button|href/.test(h[1])); assert(/켜짐/.test(h[2]) && /data-act="alertOff"/.test(h[2]) && /data-act="alertTest"/.test(h[2]) && /누른 뒤 10초 안에 화면을 끄세요. 워치를 차고 있으면 워치로도 올 수 있습니다\./.test(h[2]));
    S = phone({ ua: UA.safari, noPush: true, store: {} }); h = see(S); assert(/홈 화면에 추가/.test(h[0]) && /백업 파일/.test(h[0])); assert.strictEqual(h[1], '<div id="alert-bar"></div>'); assert(!/alertOn/.test(h[2]) && h[2].indexOf('아이폰과 애플워치') < h[2].indexOf('갤럭시와 갤럭시워치')); S.A.later(); assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>');
    S = phone({ store: ON, perm: 'denied' }); h = see(S); assert(/확인 필요/.test(h[1]) && /#\/settings/.test(h[1])); assert(/폰이 막고 있음/.test(h[2]) && /data-act="alertOff"/.test(h[2]) && !/alertTest/.test(h[2]));
    S = phone({ store: ON, perm: 'default' }); h = see(S); assert(/끊기면 알림 받기/.test(h[1])); assert(/data-act="alertOn">켜기</.test(h[2]), '폰의 허용이 처음으로 돌아갔으면 다시 켜게 한다');
    [{ push: 0 }, { push: -1 }, { ua: UA.win, touch: 0 }, { inapp: true }, { noPush: true }, { ua: UA.safari163, noPush: true }, { perm: 'denied' }, { store: ON, push: 0 }].forEach((o) => { h = see(phone(Object.assign({ store: {} }, o))); assert.strictEqual(h[0], '<div id="alert-home"></div>'); assert(!/alertOn/.test(h[1] + h[2])); });
    S = phone({ ua: UA.samsung, store: {} }); h = see(S); assert(/삼성 인터넷에서는 알림이 오지 않을 수 있습니다/.test(h[0]) && /삼성 인터넷에서는 알림이 오지 않을 수 있습니다/.test(h[2])); assert(!/삼성 인터넷에서는/.test(see(phone({ store: {} })).join('')));
    S = phone({ native: true, store: ON }); assert.deepStrictEqual([S.A.homeCard(), S.A.barLine(), S.A.setCard()], ['<div id="alert-home"></div>', '<div id="alert-bar"></div>', '']);
    all.forEach((x) => { const t = x.replace(/<[^>]*>/g, ' '); assert(!/[!！]|undefined|NaN|\[object|null/.test(t), t); assert(!/\d+초 (안에|뒤에) (알려|울립|옵니다)/.test(t)); assert(!/저절로/.test(t)); });
    ok('화면: 권유 한 칸, 수업 화면 한 줄, 설정 칸이 상태마다 맞는 글과 버튼을 보인다. 설치형 앱에서는 모두 숨는다');
  }
  {
    // 떠 있는 칸만 다시 그린다
    const S = phone({ store: ON }); S.els['alert-card'] = { outerHTML: '' }; S.els['alert-bar'] = { outerHTML: '' }; S.A.draw(); assert(/id="alert-card"/.test(S.els['alert-card'].outerHTML) && /id="alert-bar"/.test(S.els['alert-bar'].outerHTML));
    const ask = () => new Promise((r) => S.swSay({ ngpt: 'ask' }, { postMessage: r }));
    assert.deepStrictEqual(plain(await ask()), { run: false, fine: true }); await S.lesson(); await S.adv(1500); assert.deepStrictEqual(plain(await ask()), { run: true, fine: true }); S.mute(); await S.adv(3000); assert.strictEqual((await ask()).fine, false); S.unmute(); await S.adv(3000); assert.strictEqual((await ask()).fine, true);
    S.hide(); assert.strictEqual((await ask()).fine, false); S.show(); assert.strictEqual((await ask()).fine, false, '돌아온 바로 그 순간에는 아직 모른다'); await S.adv(1500); assert.strictEqual((await ask()).fine, true);
    S.box.location.hash = '#/lesson/s1'; S.swSay({ ngpt: 'rec' }); assert.strictEqual(S.box.location.hash, '#/lesson/s1', '이미 그 수업 화면이면 그대로 둔다');
    S.box.location.hash = '#/settings'; S.swSay({ ngpt: 'rec' }); assert.strictEqual(S.box.location.hash, '#rec'); S.live = null; S.box.location.hash = '#/log'; S.swSay({ ngpt: 'rec' }); assert.strictEqual(S.box.location.hash, '#rec');
    // 같은 폰의 다른 창이 녹음하다 끊겼다: 녹음이 없는 이 창이 "잘 되고 있다"고 답하면 알림이 바로 치워진다
    const O = phone({ store: ON }); let say; O.store.ngpt_alert = JSON.stringify(Object.assign({ run: 'other-window' }, ON)); O.swSay({ ngpt: 'ask' }, { postMessage: (x) => { say = x; } }); assert.deepStrictEqual(plain(say), { run: false, fine: false });
    const T = phone({ store: Object.assign({ run: 'old' }, ON) }); T.live = { id: 's1', rec: true }; T.A.boot(); await T.adv(10); let a; T.swSay({ ngpt: 'ask' }, { postMessage: (x) => { a = x; } }); assert.strictEqual(a.fine, false, '끊긴 녹음을 아직 잇지 못했다');
    ok('서비스 워커가 물으면 지금 녹음이 잘 되고 있는지 사실대로 답하고, 알림을 누르면 #rec 로 간다');
  }

  // ==================== 서비스 워커 ====================
  // wins: [{url, vis, answer(ask 에 대한 답, 없으면 재워 둔 창), focusFail}]
  function worker(o) {
    o = o || {}; const h = {}, W = { shown: [], opened: [], notes: o.notes || [], subs: [], calls: [] };
    const cl = (o.wins || []).map((w) => ({ url: w.url, visibilityState: w.vis || 'hidden', got: [], focused: 0, async focus() { this.focused++; if (w.focusFail) throw new Error('no'); return this; }, postMessage(d, tr) { this.got.push(d.ngpt); if (d.ngpt === 'ask' && w.answer) tr[0].postMessage(w.answer); if (d.ngpt === 'ask') setTimeout(() => tr[0].close(), 900).unref(); } }));
    const self = {
      addEventListener: (t, f) => { h[t] = f; }, location: { origin: 'https://app.example' }, skipWaiting() { }, navigator: { userAgent: o.ua || UA.android },
      clients: { matchAll: async (q) => { assert.strictEqual(q.includeUncontrolled, true); return cl.slice(); }, openWindow: async (u) => { W.opened.push(u); } },
      registration: { scope: BASE, showNotification: async (t, x) => { const one = { title: t, o: x, tag: x.tag, data: x.data, closed: false, close() { this.closed = true; } }; W.shown.push(one); W.notes = W.notes.filter((y) => y.tag !== x.tag).concat(one); }, getNotifications: async (q) => W.notes.filter((y) => !q || !q.tag || y.tag === q.tag), pushManager: { subscribe: async (x) => { W.subs.push(x); if (o.subFail) throw new Error('no'); return {}; } } }
    };
    new Function('self', 'caches', 'fetch', 'Response', 'URL', 'Request', SW)(self, { open: async () => { throw new Error('저장소 없음'); } }, () => { throw new Error('요청'); }, Response, URL, Request);
    W.h = h; W.cl = cl; W.fire = async (t, e) => { let p; h[t](Object.assign({ waitUntil: (x) => { p = x; } }, e)); assert(p, t + ' 이 끝날 때까지 붙들지 않았다'); await p; };
    W.push = (d) => W.fire('push', { data: { json: () => (typeof d === 'string' ? JSON.parse(d) : d) } });
    return W;
  }
  const cut = { web_push: 8030, notification: { title: '녹음이 멈췄습니다', body: '앱을 열고 확인하세요.', navigate: BASE + '#rec', tag: 'rec-r1', lang: 'ko' }, kind: 'cut' };
  {
    let W = worker(); await W.push(cut); const x = W.shown[0]; assert.strictEqual(W.shown.length, 1);
    assert.deepStrictEqual([x.title, x.o.body, x.tag, x.o.lang, x.o.renotify, x.o.requireInteraction, !!x.o.silent, x.data], ['녹음이 멈췄습니다', '앱을 열고 확인하세요.', 'rec-r1', 'ko', true, true, false, { kind: 'cut', url: BASE + '#rec' }]); assert(fs.existsSync(PT + x.o.icon) && fs.existsSync(PT + x.o.badge)); assert(!x.closed);
    W = worker(); await W.push(Object.assign({}, cut, { kind: 'lost', notification: Object.assign({}, cut.notification, { title: '녹음 신호가 끊겼습니다' }) })); assert(!W.shown[0].o.requireInteraction);
    W = worker(); await W.push({ web_push: 8030, notification: Object.assign({ data: { kind: 'cut' } }, cut.notification) }); assert.strictEqual(W.shown[0].data.kind, 'cut', '종류가 notification.data 안에 있어도 읽는다');
    W = worker({ ua: UA.iphone }); await W.push(cut); assert(!W.shown[0].o.icon && !W.shown[0].o.badge, '아이폰에는 그림을 넣지 않는다');
    for (const bad of ['깨진 글', 'null', '{}', '{"notification":5}', '[]']) { W = worker(); await W.push(bad); assert.strictEqual(W.shown.length, 1, bad); assert(W.shown[0].title && W.shown[0].o.body); assert(!('renotify' in W.shown[0].o) || W.shown[0].o.tag); }
    W = worker(); await W.fire('push', { data: null }); assert.strictEqual(W.shown.length, 1);
    ok('서비스 워커: 서버가 보낸 알림을 그대로 띄운다. 읽을 수 없는 것이 와도 반드시 하나 띄운다');
  }
  {
    const app = (o) => Object.assign({ url: BASE + '#/lesson/s1' }, o);
    let W = worker({ wins: [app({ vis: 'visible', answer: { run: true, fine: true } })] }); await W.push(cut); assert.strictEqual(W.shown.length, 1); assert(W.shown[0].o.silent && !W.shown[0].o.renotify && W.shown[0].closed, '소리 없이 띄웠다가 바로 치운다');
    W = worker({ wins: [app({ vis: 'visible', answer: { run: true, fine: false } })] }); await W.push(cut); assert(!W.shown[0].o.silent && !W.shown[0].closed, '화면은 보이지만 녹음이 멈춰 있다');
    W = worker({ wins: [app({ vis: 'hidden', answer: { run: true, fine: true } })] }); await W.push(cut); assert(!W.shown[0].closed, '보이지 않는 창의 말은 믿지 않는다');
    let t = Date.now(); W = worker({ wins: [app({ vis: 'hidden' })] }); await W.push(cut); assert(!W.shown[0].closed && !W.cl[0].got.length && Date.now() - t < 300, '보이지 않는 창에는 묻지 않고 바로 띄운다');
    t = Date.now(); W = worker({ wins: [app({ vis: 'visible' })] }); await W.push(cut); assert(!W.shown[0].closed && Date.now() - t >= 600 && Date.now() - t < 2000, '보이는데 답이 없는 창은 0.7초만 기다린다');
    W = worker({ wins: [app({ vis: 'visible', answer: { run: false, fine: true } })] }); await W.push(Object.assign({}, cut, { kind: 'test' })); assert(!W.shown[0].closed && !W.cl[0].got.length, '시험 알림은 묻지 않고 띄운다');
    W = worker({ wins: [{ url: 'https://app.example/x/index.html', vis: 'visible', answer: { fine: true } }, { url: BASE + 'report.html', vis: 'visible', answer: { fine: true } }] }); await W.push(cut); assert(!W.shown[0].closed); assert(W.cl.every((c) => !c.got.length), '피티앤골프 앱과 회원 화면에는 묻지 않는다');
    ok('화면을 보고 있고 녹음이 잘 되고 있을 때만 늦게 온 알림을 바로 치운다');

    const loc = (ago) => [{ title: '녹음이 멈췄습니다', tag: 'rec-r1', data: { local: true, at: Date.now() - ago }, close() { } }];
    W = worker({ notes: loc(1000) }); await W.push(cut); assert.strictEqual(W.shown[0].o.renotify, false, '앱이 방금 띄운 것은 소리 없이 바꾼다'); assert(!W.shown[0].o.silent && !W.shown[0].closed);
    await W.push(cut); assert.strictEqual(W.shown[1].o.renotify, true, '두 번째 알림은 다시 울린다'); W = worker({ notes: loc(22000) }); await W.push(cut); assert.strictEqual(W.shown[0].o.renotify, true);
    ok('안드로이드에서 앱이 먼저 띄운 알림과 겹쳐 두 번 울리지 않고, 두 번째 알림은 다시 울린다');
  }
  {
    const click = async (o, d) => { const W = worker(o); let closed = 0; await W.fire('notificationclick', { notification: { data: d, close() { closed++; } } }); assert.strictEqual(closed, 1); return W; };
    let W = await click({}, { url: BASE + '#rec', kind: 'cut' }); assert.deepStrictEqual(W.opened, [BASE + '#rec']);
    for (const u of ['https://evil.example/x/pt/#rec', 'https://app.example/x/index.html', 'javascript:alert(1)', '//evil.example', '../index.html', undefined, null]) { W = await click({}, { url: u }); assert.deepStrictEqual(W.opened, [BASE + '#rec'], String(u)); }
    W = await click({}, undefined); assert.deepStrictEqual(W.opened, [BASE + '#rec']); W = await click({}, { url: '#rec' }); assert.deepStrictEqual(W.opened, [BASE + '#rec']);
    const wins = [{ url: 'https://app.example/x/index.html', vis: 'visible', answer: { run: true } }, { url: BASE + '#/', vis: 'visible', answer: { run: false } }, { url: BASE + '#/lesson/s1', vis: 'hidden', answer: { run: true } }];
    W = await click({ wins }, { url: BASE + '#rec', kind: 'cut' }); assert.deepStrictEqual(W.cl.map((c) => c.focused), [0, 0, 1], '녹음하던 창으로 간다'); assert.deepStrictEqual(W.cl[2].got, ['ask', 'rec']); assert.deepStrictEqual(W.opened, []);
    W = await click({ wins: [{ url: BASE + 'index.html#/', vis: 'hidden' }] }, { url: BASE + '#rec', kind: 'cut' }); assert.deepStrictEqual([W.cl[0].focused, W.cl[0].got], [1, ['rec']], '재워 둔 창도 연다. 창이 하나뿐이면 묻느라 기다리지 않는다');
    W = await click({ wins: [{ url: BASE, vis: 'hidden', focusFail: true }] }, { url: BASE + '#rec', kind: 'cut' }); assert.deepStrictEqual(W.opened, [BASE + '#rec']);
    W = await click({ wins: [{ url: BASE + '#/settings', vis: 'visible', answer: { run: false } }] }, { url: BASE + '#rec', kind: 'test' }); assert.deepStrictEqual([W.cl[0].focused, W.cl[0].got], [1, []], '시험 알림을 누르면 보던 설정 화면에 그대로 있다');
    ok('알림을 누르면 녹음하던 창으로 가고, 없으면 이 앱 안의 주소만 새로 연다');
  }
  {
    const key = new Uint8Array(KEYB).buffer; let W = worker({ wins: [{ url: BASE, vis: 'visible' }] });
    await W.fire('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: key } } }); assert.strictEqual(W.subs.length, 1); assert(W.subs[0].userVisibleOnly && W.subs[0].applicationServerKey === key); assert.deepStrictEqual(W.cl[0].got, ['sub']);
    W = worker({ wins: [{ url: BASE }], subFail: true }); await W.fire('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: key } } }); assert.deepStrictEqual(W.cl[0].got, ['sub']); W = worker(); await W.fire('pushsubscriptionchange', {}); assert.strictEqual(W.subs.length, 0);
    ok('브라우저가 알림 연결을 바꾸면 새로 만들고 열린 창에 알린다');
  }
  {
    // 화면이 닫히는 순간에 보낸 것이 사라지지 않게: 서버로 보내는 것은 서비스 워커에 묻지 않고 나가게 적어 둔다. 적지 못해도 설치는 그대로 끝난다
    const inst = async (add) => { const W = worker(), l = [], got = []; W.h.install({ waitUntil: (p) => l.push(p), addRoutes: add && ((r) => { got.push(plain(r)); return add(); }) }); const r = await Promise.allSettled(l); return [got, r.map((x) => x.status)]; };
    const base = await inst(null); let r = await inst(async () => { }); assert.deepStrictEqual(r[0], [{ condition: { requestMethod: 'POST' }, source: 'network' }]); assert.deepStrictEqual(r[1], ['fulfilled'].concat(base[1]));
    for (const f of [async () => { throw new TypeError('모르는 조건'); }, () => { throw new TypeError('모르는 조건'); }, () => undefined]) { r = await inst(f); assert.deepStrictEqual(r[1].slice(-1), base[1], '설치의 결과가 달라지지 않는다'); assert(r[1].slice(0, -1).every((x) => x === 'fulfilled')); }
    ok('서버로 보내는 것은 서비스 워커를 거치지 않고 바로 나가게 적어 둔다');
  }
  {
    // 알림을 더한 뒤에도 서버로 가는 요청에는 손대지 않는다
    const W = worker(); let hit = 0; W.h.fetch({ request: { method: 'POST', url: 'https://store.example/pt-push' }, respondWith() { hit++; }, waitUntil() { hit++; } }); W.h.fetch({ request: { method: 'GET', url: 'https://store.example/__ver' }, respondWith() { hit++; }, waitUntil() { hit++; } }); assert.strictEqual(hit, 0);
    ok('서버로 가는 요청은 서비스 워커를 그대로 지나간다');
  }
  console.log('\nalert.js·sw.js 알림 검사 ' + n + '개 통과'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
