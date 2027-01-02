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
  const S = { now: 1766600000000, timers: [], sent: [], log: [], els: {}, shown: [], closed: [], net: 'ok', held: [], beacon: true, replies: {}, store: {}, asked: 0, subs: [], unsubs: 0, live: null, made: 0, admin: !!o.admin, owns: o.owns === undefined ? 0 : o.owns, cnt: 0, members: [{ id: 'm1' }] };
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
      const good = () => { const r = reply(b); return { status: r.status, json: async () => r.j }; };
      if (S.net === 'wait') return new Promise((yes, no) => { const x = { b, go: () => yes(good()) }; S.held.push(x); if (i.signal) i.signal.addEventListener('abort', () => { S.held = S.held.filter((y) => y !== x); no(new Error('abort')); }); });   // 폰이 쥐고 있다가 내보낸다
      return Promise.resolve(good());
    }
  };
  if (o.noPush) { delete box.PushManager; }
  box.window = box; vm.createContext(box);
  vm.runInContext(UTIL, box);
  Object.assign(box.NG, {
    Auth: { token: () => S.token, isAdmin: () => S.admin && !!S.token }, M: { live: () => S.live }, S: { get members() { return S.members; } }, Cnt: { owns: () => S.owns, sync: async () => { S.cnt++; } }, ui: { swReg: reg, inapp: !!o.inapp, recSid: null },
    AI: { pushV: () => (o.push > 0 ? o.push : 0), countV: () => (o.push > 0 && o.count !== 0 ? 1 : 0), caps: () => ({ at: o.push < 0 ? 0 : 1 }), capsLoad: async () => { S.asks = (S.asks || 0) + 1; if (S.old) o.push = 0; return {}; } },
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
  { const see = (dark) => { const A = phone({ store: ON, dark }).A; return [/끊기면 알림: 켜짐/.test(A.barLine()), /알림이 오지 않을 수 있습니다/.test(A.barLine()), /화면을 끈 동안 폰이 앱을 멈추거나 닫으면/.test(A.setCard())]; }; assert.deepStrictEqual([see(0), see(1766500000000)], [[true, false, false], [true, true, true]], '화면이 꺼진 동안은 서버가 지켜보지 않으므로 알림이 오지 않을 수 있다고 말한다'); }
  ok('화면을 꺼도 녹음이 이어지는 것을 본 폰: 화면이 꺼질 때는 알리지 않고, 소리가 끊기거나 앱이 닫힐 때 알린다');

  // ---------- 사파리에서 하는 수업(far): 알림은 홈 화면에 추가한 앱으로 간다 ----------
  const FAR = { ua: UA.safari, noPush: true, perm: 'default', push: 2, store: { dev: ON.dev } }, opw = (S) => S.sent.map((x) => x.op + (x.why ? ':' + x.why : ''));
  const saf = async (n, o) => { const S = phone(Object.assign({}, FAR, o)); S.replies.far = { status: 200, j: { ok: 1, n, last: null } }; S.replies.beat = () => ({ status: 200, j: { ok: 1, sub: S.replies.far.j.n > 0 } }); S.A.boot(); await S.adv(10); await S.lesson(); await S.adv(0); S.boot = S.sent; S.sent = []; S.log = []; return S; };
  {
    const S = await saf(2), id = S.A._t.run().id; assert.deepStrictEqual(S.boot.map((x) => [x.op, x.far, x.t, x.dev]), [['far', 1, 'tok-1', ON.dev], ['beat', 1, 'tok-1', ON.dev]], '앱을 열 때 받을 기기를 묻고, 녹음을 켜면 바로 첫 신호');
    assert.deepStrictEqual([S.asked, S.subs.length, S.st().on], [0, 0, undefined], '사파리에서는 알림을 켜지 않아도 된다');
    await S.adv(31000); assert.deepStrictEqual(S.sent.map((x) => [x.op, x.st, x.far, x.run]), [2, 3, 4].map(() => ['beat', 'rec', 1, id]));
    S.sent = []; S.hide(); assert.deepStrictEqual(S.sent, [], '화면이 꺼졌다고 멈췄다고 하지 않는다'); await S.adv(120000);
    assert(S.sent.length >= 11 && S.sent.every((x) => x.op === 'beat' && x.st === 'rec' && x.run === id), '꺼진 동안에도 10초마다 신호를 보낸다: ' + S.sent.length); assert.deepStrictEqual(plain(S.A.dark()), [S.sent.length, 0], '꺼진 화면에서 닿은 신호를 센다');
    S.sent = []; S.show(); await S.adv(5000); assert.strictEqual(S.ops('hid').length + S.ops('back').length + S.ops('end').length, 0); assert.strictEqual(S.st().dn, undefined); assert.strictEqual(S.shown.length, 0);
    ok('사파리의 수업: 알림을 켜지 않아도 신호가 가고, 화면이 꺼져도 멈췄다고 하지 않고 10초마다 이어서 보낸다');

    S.sent = []; S.hide(); await S.adv(20000); S.mute(); S.sent = []; await S.adv(25000); assert.deepStrictEqual(S.ops('hid').map((x) => [x.n, x.why, x.far]), [[1, 'mute', 1]], '꺼진 동안 소리가 8초 넘게 끊기면 한 번 알린다'); assert(S.ops('beat').slice(-1)[0].st === 'mute');
    S.sent = []; S.unmute(); await S.adv(3000); assert.deepStrictEqual(S.ops('back').map((x) => [x.n, x.run]), [[1, id]], '소리가 돌아오면 같은 녹음으로 이어졌다고 알린다'); assert.strictEqual(S.ops('end').length, 0);
    S.sent = []; await S.stop(); assert.deepStrictEqual(S.sent.map((x) => [x.via, x.op, x.far, x.run]), [['beacon', 'end', 1, id]]); await S.adv(5000); assert.deepStrictEqual([S.sent.slice(1).map((x) => [x.via, x.op]), S.st().fin], [[['fetch', 'end']], '']); assert.strictEqual(S.A.dark(), null);
    ok('꺼진 화면에서 소리가 끊기면 알리고, 돌아오면 알리고, 수업을 끝내면 그만이라고 알린다');
  }
  {
    // 폰이 화면을 닫거나 재움: 말없이 사라지면 신호가 멎어 서버가 알아챈다. 말해 주면 바로 알린다
    const S = await saf(1); S.hide(); S.sent = []; await S.freeze(300000); assert.deepStrictEqual(S.sent, []);
    const T = await saf(1); T.hide(); await T.adv(15000); T.sent = []; T.fire('pagehide', true); assert.deepStrictEqual(T.sent.map((x) => [x.via, x.op, x.why, x.far]), [['beacon', 'hid', 'hide', 1]]);
    // 다시 열림: 이어 갈 수업이 없으면 앞의 녹음을 끝낸다
    const U = phone(Object.assign({}, FAR, { store: { dev: ON.dev, run: 'gone-run-1' } })); U.A.boot(); await U.adv(10); assert.deepStrictEqual(U.ops('end').map((x) => [x.run, x.far]), [['gone-run-1', 1]]);
    ok('폰이 화면을 닫으면: 말해 주면 바로 알리고, 다시 열리면 앞의 녹음을 정리한다');
  }
  {
    // 인터넷이 한참 끊겼다 돌아왔다: 그사이 서버가 “멈춘 것 같습니다”라고 알렸을 것이므로, 녹음이 잘 되고 있을 때만 이어지고 있다고 말한다
    const S = await saf(1), id = S.A._t.run().id; await S.adv(15000); S.net = 'down'; await S.adv(40000); S.net = 'ok'; S.sent = []; await S.adv(11000); assert.deepStrictEqual(S.ops('back').map((x) => [x.n, x.run, x.far]), [[0, id, 1]]);
    S.sent = []; await S.adv(60000); assert.strictEqual(S.ops('back').length, 0, '한 번만'); S.net = 'down'; await S.adv(12000); S.net = 'ok'; await S.adv(20000); assert.strictEqual(S.ops('back').length, 0, '잠깐 끊긴 것은 서버도 기다려 준다');
    S.net = 'down'; S.mute(); await S.adv(40000); S.net = 'ok'; S.sent = []; await S.adv(15000); assert(S.ops('beat').length && !S.ops('back').length, '소리가 끊긴 동안에는 말하지 않는다: ' + opw(S));
    // 인터넷이 끊긴 채 화면을 껐다: 꺼진 때가 아니라 마지막으로 닿은 때부터 센다
    const T = await saf(1); await T.adv(15000); T.net = 'down'; await T.adv(20000); T.hide(); await T.adv(15000); T.net = 'ok'; T.sent = []; await T.adv(12000); assert.strictEqual(T.ops('back').length, 1, '화면을 꺼도 잊지 않는다: ' + opw(T));
    // 이어졌다는 말이 가다가 끊겼다: 신호가 먼저 닿아도 그 말은 닿을 때까지 다시 한다(그 말이 닿아야 서버가 이어지고 있다고 알린다)
    const W = await saf(1); W.mute(); await W.adv(30000); let n = 0; W.replies.back = () => ({ status: ++n < 8 ? 503 : 200, j: { ok: 1 } }); W.sent = []; W.unmute(); await W.adv(90000); const b = W.ops('back'); assert.deepStrictEqual([b.map((x) => x.n), b.slice(1).map((x, i) => Math.round((x.at - b[i].at) / 1000)), W.ops('beat').some((x) => x.st === 'rec')], [[1, 1, 1, 1, 1, 1, 1, 1], [3, 3, 3, 3, 10, 10, 10], true]); assert.strictEqual(W.A._t.run().due, -1);
    const X = await saf(1); X.mute(); await X.adv(30000); X.net = 'down'; X.unmute(); await X.adv(90000); X.net = 'ok'; X.sent = []; await X.adv(12000); assert.deepStrictEqual(X.ops('back').map((x) => x.n), [1], '인터넷이 한참 뒤에 돌아와도 한 번은 말한다'); X.sent = []; await X.adv(60000); assert.strictEqual(X.ops('back').length, 0);
    // 그 말이 신호보다 먼저 닿았으면, 뒤이어 닿은 신호를 보고 또 말하지 않는다
    const Y = await saf(1), good = Y.replies.beat; Y.mute(); await Y.adv(30000); Y.net = 'down'; Y.unmute(); await Y.adv(60000); Y.replies.beat = () => ({ status: 503, j: {} }); Y.net = 'ok'; Y.sent = []; await Y.adv(12000); Y.replies.beat = good; await Y.adv(30000); assert.deepStrictEqual([Y.ops('back').length, Y.ops('beat').length > 2], [1, true]);
    // 인터넷이 돌아왔을 때 마침 소리가 끊겨 있었다(아직 8초가 안 됨): 소리가 돌아온 뒤에 말한다
    const Z = await saf(1); await Z.adv(15000); Z.net = 'down'; await Z.adv(40000); Z.sent = []; while (!Z.ops('beat').length) await Z.adv(500); await Z.adv(5000); Z.mute(); Z.net = 'ok'; Z.sent = []; await Z.adv(6500); assert.deepStrictEqual([Z.ops('beat').map((x) => x.st), Z.ops('back').length], [['rec'], 0]); Z.unmute(); await Z.adv(2000); assert.deepStrictEqual([Z.ops('back').map((x) => x.n), Z.ops('hid').length], [[0], 0]);
    // 사파리가 아닌 녹음은 신호가 닿으면 그것으로 된다
    const Q = phone({ store: ON }); Q.A.boot(); await Q.adv(10); await Q.lesson(); await Q.adv(15000); Q.hide(); await Q.adv(3000); Q.replies.back = () => ({ status: 503, j: {} }); Q.sent = []; Q.show(); await Q.adv(40000); assert(Q.ops('back').length <= 3 && Q.ops('beat').length >= 3, opw(Q));
    ok('인터넷이 한참 끊겼다 돌아오면, 녹음이 되고 있을 때 이어지고 있다고 한 번 말한다');
    // 끊긴 채라는 신호는 끊겼다고 말한 뒤부터 소리가 돌아올 때까지만 보낸다. 그 앞뒤에 보내면 서버가 그 말을 놓친 줄 알고 알린다. 사파리가 아니어도 같다
    for (const o of [null, { store: ON }]) {
      const V = o ? phone(o) : await saf(1), due = async () => { while (V.now - V.ops('beat').slice(-1)[0].at < 9900) await V.adv(50); V.sent = []; }; if (o) { V.A.boot(); await V.adv(10); await V.lesson(); }
      await V.adv(11000); await due(); V.mute(); await V.adv(7900); assert.deepStrictEqual(V.sent.map((x) => [x.op, x.st]), [['beat', 'rec']], '8초가 되기 전에는 끊긴 채라고 하지 않는다. 앱이 살아 있다는 신호는 거르지 않는다'); V.sent = []; await V.adv(13000); assert.deepStrictEqual(V.sent.slice(0, 2).map((x) => [x.op, x.n, x.st]), [['hid', 1, undefined], ['beat', 1, 'mute']]);
      await due(); V.unmute(); await V.adv(400); assert.deepStrictEqual(opw(V), []); await V.adv(1200); assert.deepStrictEqual(V.sent.map((x) => [x.op, x.n, x.st]).sort(), [['back', 1, undefined], ['beat', 1, 'rec']]);
    }
    ok('끊긴 채라는 신호는 끊겼다고 말한 뒤부터 소리가 돌아올 때까지만 보낸다');
  }
  {
    // 알림을 받을 기기가 하나도 없다: 2분에 한 번만 보내고, 그사이에 켜면 알아챈다
    const S = await saf(0); assert.strictEqual(S.A._t.run().none, true); await S.adv(125000); assert.deepStrictEqual([S.ops('beat').length, S.ops('back').length], [1, 0]); assert.strictEqual(S.A.dark(), null, '받을 기기가 없을 때의 신호는 세지 않는다');
    S.hide(); await S.adv(90000); S.show(); await S.adv(100); assert.strictEqual(S.st().dn, undefined, '2분에 한 번만 보낸 것을 신호가 나가지 않는 폰으로 보지 않는다'); await S.adv(4000);
    S.replies.far = { status: 200, j: { ok: 1, n: 1, last: null } }; S.sent = []; await S.adv(125000); assert(S.ops('far').length === 1 && S.A._t.run().none === false && S.ops('beat').length >= 2, '켠 것을 다음 신호의 답으로 안다: ' + opw(S)); S.sent = []; await S.adv(30000); assert.strictEqual(S.ops('beat').length, 3);
    S.replies.far = { status: 200, j: { ok: 1, n: 0, last: null } }; await S.adv(11000); assert.strictEqual(S.A._t.run().none, true, '모두 꺼도 안다');
    S.replies.far = { status: 200, j: { ok: 1, n: 1, last: null } }; await S.adv(4000); S.hide(); S.show(); await S.adv(10); assert.strictEqual(S.A._t.run().none, false, '수업 중에 켜고 돌아오면 다음 신호를 기다리지 않는다');
    // 서버는 1번 신호에서 이 녹음을 적어 둔다: 첫 신호가 사라졌거나 받을 기기가 없었으면, 지켜본다고 답할 때까지 1번으로 보낸다
    const Q = await saf(0); assert.deepStrictEqual(Q.boot.filter((x) => x.op === 'beat').map((x) => x.q), [1]); Q.sent = []; await Q.adv(121000); Q.replies.far = { status: 200, j: { ok: 1, n: 1, last: null } }; Q.net = 'down'; await Q.adv(120000); Q.net = 'ok'; await Q.adv(150000); assert.deepStrictEqual(Q.ops('beat').map((x) => x.q).filter((x, i, l) => x !== l[i - 1]).slice(0, 3), [1, 2, 3]); assert(Q.ops('beat').filter((x) => x.q === 1).length >= 3);
    // 신호의 답을 기다리는 사이에 새 번호의 녹음이 되었다(서버를 쉬게 함): 그 답으로 세지 않는다
    const P = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 } }), good = P.replies.beat; let go = null; P.replies.beat = () => ({ status: 200, j: new Promise((r) => { go = () => r({ ok: 1, sub: true }); }) }); while (!go) await P.adv(500); P.hide(); go(); await P.adv(10); P.replies.beat = good; P.sent = []; P.show(); await P.adv(25000); assert.deepStrictEqual(P.ops('beat').map((x) => x.q).slice(0, 2), [1, 2]);
    // 앱을 켜고 돌아오면 바로 다시 묻는다
    const T = phone(FAR); T.replies.far = { status: 200, j: { ok: 1, n: 0 } }; T.A.boot(); await T.adv(5000); T.replies.far = { status: 200, j: { ok: 1, n: 1 } }; T.sent = []; T.hide(); T.show(); await T.adv(10); assert.strictEqual(T.ops('far').length, 1); assert.strictEqual(T.A._t.fars().n, 1); T.sent = []; T.hide(); T.show(); await T.adv(10); assert.strictEqual(T.ops('far').length, 0, '켜 둔 것을 안 뒤에는 1분에 한 번');
    ok('알림을 받을 기기가 없으면 2분에 한 번만 보내고, 켜면 바로 10초마다 보낸다');
  }
  {
    // 꺼진 화면에서 신호가 나가지 않는 폰(소리는 이어진다): 헛알림이 잇따라 두 번 갔으면 꺼진 동안은 서버를 쉬게 한다. 짧게 끄고 켜도 센다
    const one = { store: { dev: ON.dev, dn: 1, dnAt: 1766600000000 } }, dull = async (S, ms, net) => { S.net = net || 'down'; S.hide(); await S.adv(ms || 45000); S.net = 'ok'; S.show(); await S.adv(net === 'hang' ? 12000 : 1500); };
    for (const net of ['down', 'hang']) { const H = await saf(1); await dull(H, 0, net); await H.adv(10000); assert.strictEqual(H.st().dn, 1, net + ': 한 번 꺼진 것은 한 번으로 센다'); if (net === 'hang') assert.deepStrictEqual(plain(H.A.dark()), [0, 3], '꺼진 채로 답이 없던 것만 센다'); await H.adv(9000); await dull(H, 0, net); assert.strictEqual(H.st().dn, 2, net); }
    const S = await saf(1), bar = S.els['alert-bar'] = { outerHTML: '' }; await dull(S); await S.adv(5000); assert(!/멈추거나 닫으면/.test(bar.outerHTML)); await dull(S, 35000); assert(/멈추거나 닫으면/.test(bar.outerHTML), '떠 있는 줄도 바로 바뀐다'); S.sent = []; S.hide(); assert.deepStrictEqual(opw(S), ['end'], '서버를 쉬게 한다'); await S.adv(35000); assert.strictEqual(S.sent.length, 1); S.mute(); await S.adv(15000); assert.deepStrictEqual(opw(S), ['end', 'hid:mute'], '소리가 끊긴 것은 그래도 알려 본다'); S.unmute(); await S.adv(5000);
    S.show(); await S.adv(12000); assert(/켜짐\. 화면을 끈 동안 폰이 앱을 멈추거나 닫으면 알림이 오지 않을 수 있습니다/.test(S.A.barLine()), S.A.barLine()); S.sent = []; await S.adv(21000); assert.strictEqual(S.ops('beat').length, 2, '화면이 보이는 동안은 지켜본다');
    // 쉬는 동안에도 1분마다 물어만 본다. 꺼진 채로 세 번 잇따라 답이 오면 잘못 본 것이다: 다시 지켜보게 한다. 어쩌다 온 답으로는 바꾸지 않는다
    const x0 = S.A.dark()[1]; S.net = 'down'; S.sent = []; S.hide(); await S.adv(58000); assert.deepStrictEqual(opw(S), ['end']); await S.adv(3000); assert.deepStrictEqual(opw(S), ['end', 'far']); await S.adv(120000); assert.deepStrictEqual([opw(S), S.st().dn, S.A.dark()[1] - x0], [['end', 'far', 'far', 'far'], 2, 3]);
    for (const k of [1, 2]) { S.net = 'ok'; S.sent = []; while (S.ops('far').length < k) await S.adv(500); S.net = 'down'; await S.adv(50000); assert.deepStrictEqual([opw(S), S.st().dn], [Array(k + 1).fill('far'), 2], '어쩌다 온 답 ' + k); }
    S.net = 'ok'; S.sent = []; await S.adv(82000); assert.deepStrictEqual([opw(S).slice(0, 4), S.ops('beat')[0].q, S.ops('beat')[0].run === S.st().run, S.st().dn], [['far', 'far', 'far', 'beat'], 1, true, 0]); assert(/켜짐/.test(bar.outerHTML) && !/멈추거나 닫으면/.test(bar.outerHTML)); assert(S.ops('far')[2].at - S.ops('far')[0].at <= 22000); S.show(); await S.adv(12000); assert.deepStrictEqual([S.st().dn, S.ops('back').length], [0, 0]);
    // 어쩌다 온 답 두 번 뒤에 화면을 켰다: 잊지 않고, 다음에 꺼지면 처음부터 다시 센다
    { const L = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 } }); L.hide(); while (L.ops('far').length < 2) await L.adv(500); L.show(); await L.adv(12000); assert.strictEqual(L.st().dn, 2); L.sent = []; L.hide(); while (L.ops('far').length < 1) await L.adv(500); L.net = 'down'; await L.adv(30000); assert.strictEqual(L.st().dn, 2); }
    // 끊긴 채로 화면을 껐으면 쉬게 하지 않는다: 쉬게 하면 막 보낸 끊겼다는 말까지 거두어들인다. 소리가 돌아오면 그때 쉬게 한다
    { const L = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 } }); await L.adv(12000); L.mute(); await L.adv(9500); assert.strictEqual(L.ops('hid').length, 1); L.sent = []; L.hide(); await L.adv(30000); assert.deepStrictEqual(opw(L), []); L.unmute(); await L.adv(3000); assert.deepStrictEqual(opw(L), ['end']); }
    // 물음의 답이 화면을 켠 뒤에 왔으면 꺼진 화면에서 신호가 나간 것이 아니다
    { const P = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 } }); let go = null; P.hide(); await P.adv(75000); assert.strictEqual(P.ops('far').length, 2); P.replies.far = () => ({ status: 200, j: new Promise((r) => { go = go || (() => r({ ok: 1, n: 1, last: null })); }) }); while (!go) await P.adv(500); P.show(); go(); await P.adv(10); assert.strictEqual(P.st().dn, 2); }
    const T = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 - 8 * 86400000 } }); T.hide(); await T.adv(130000); assert(T.ops('beat').length >= 12, '이레 뒤에는 다시 보내 본다'); T.show(); await T.adv(1500); assert.strictEqual(T.st().dn, 0, '잘 닿으면 잊는다');
    const K = await saf(1, one); K.hide(); await K.adv(55000); K.show(); await K.adv(1500); assert.strictEqual(K.st().dn, 1, '잠깐 껐다 켠 것으로는 잊지 않는다: 처음 얼마만 신호가 나가는 폰일 수 있다'); K.hide(); await K.adv(75000); assert.strictEqual(K.st().dn, 0, '1분이 지나서도 잇따라 닿으면 켜지 않아도 잊는다');
    { const V = await saf(1, { store: { dev: ON.dev, dn: 1, dnAt: 1766600000000 - 8 * 86400000 } }); await dull(V); assert.strictEqual(V.st().dn, 1, '한 번뿐이던 것도 이레가 지나면 잊는다'); }
    // 꺼진 화면에서 신호가 나가지 않는 것이 이어지면 쉬는 기한도 늘어난다: 이레마다 헛알림을 다시 보내지 않는다
    { const V = await saf(1, { store: { dev: ON.dev, dn: 2, dnAt: 1766600000000 - 6 * 86400000 } }), was = V.st().dnAt; await dull(V, 130000); assert(V.st().dn >= 2 && V.st().dnAt > was); V.sent = []; V.hide(); assert.deepStrictEqual(opw(V), ['end']); }
    // 소리가 멈춰 있었거나 방금 돌아왔으면 그때의 알림은 헛알림이 아니다
    for (const back of [0, 1, 2]) { const U = await saf(1, one); U.net = 'down'; U.hide(); U.mute(); await U.adv(150000); if (back) U.unmute(); if (back === 1) await U.freeze(900); if (back === 2) await U.adv(10000); U.net = 'ok'; U.show(); await U.adv(1500); assert.strictEqual(U.st().dn, 1, '그대로 둔다 ' + back); }
    { const U = await saf(1, one); U.net = 'down'; U.hide(); await U.adv(45000); U.mute(); await U.freeze(60000); U.net = 'ok'; U.show(); await U.adv(1500); assert.strictEqual(U.st().dn, 1, '폰이 앱을 재운 사이에 소리가 멈췄다'); }
    // 폰이 앱을 재웠다가 열 때 깨웠다(그 순간에는 소리가 이어진 것처럼 보인다): 재우기 직전에 보낸 신호 하나가 사라졌어도 신호가 나가지 않는 폰으로 보지 않는다
    for (const net of ['ok', 'hang', 'down']) { const N = await saf(1); N.hide(); await N.adv(65000); N.net = 'down'; await N.adv(40000); N.net = 'ok'; await N.adv(15000); N.show(); await N.adv(5000); for (let i = 0; i < 3; i++) { N.hide(); await N.adv(12000); N.net = net; await N.adv(9000); await N.freeze(180000); N.net = 'ok'; N.show(); await N.adv(20000); } assert.strictEqual(N.st().dn, undefined, net); }
    // 신호 두 개가 사라진 뒤에 재웠거나, 깨어나서 두 개가 사라졌어도 같다: 그때 멈췄다고 알린 것은 맞는 알림이다
    for (const wake of [0, 1]) { const N = await saf(1); for (let i = 0; i < 2; i++) { N.net = wake ? 'ok' : 'down'; N.hide(); await N.adv(wake ? 5000 : 24000); await N.freeze(300000); if (wake) { N.net = 'down'; await N.adv(40000); } N.net = 'ok'; N.show(); await N.adv(20000); } assert.strictEqual(N.st().dn, undefined, '깨어난 뒤 ' + wake); }
    // 인터넷이 끊겼던 것: 화면을 켠 뒤에도 신호가 바로 닿지 않는다
    { const W = await saf(1); for (let i = 0; i < 3; i++) { W.net = 'down'; W.hide(); await W.adv(60000); W.show(); await W.adv(16000); W.net = 'ok'; await W.adv(20000); } assert.strictEqual(W.st().dn, undefined); }
    // 신호 하나만 사라졌다가 곧 다시 닿은 것은 세지 않는다(서버는 그만큼 기다려 준다). 꺼지기 전부터 끊겨 있다가 꺼진 사이에는 보낸 신호가 없는 것, 켠 뒤에도 신호가 사라진 것도 세지 않는다
    { const X = await saf(1), one1 = async (up) => { while (X.now - X.A._t.run().beatAt < 9500) await X.adv(100); X.net = 'down'; await X.adv(1000); if (up) X.net = 'ok'; };
      await X.adv(20000); X.hide(); await one1(1); await X.adv(12000); assert.deepStrictEqual([X.st().dn, plain(X.A.dark())[1]], [undefined, 1]); X.show(); await X.adv(12000);
      await one1(); await X.adv(9700); X.hide(); await X.adv(5500); assert.strictEqual(plain(X.A.dark())[1], 1); X.net = 'ok'; X.show(); await X.adv(12000); assert.strictEqual(X.st().dn, undefined, '꺼진 사이에 보낸 신호가 없었다');
      X.hide(); await one1(); await X.adv(1000); X.show(); await X.adv(28000); X.net = 'ok'; await X.adv(12000); assert.deepStrictEqual([X.st().dn, plain(X.A.dark())[1]], [undefined, 2], '켠 뒤에도 신호가 사라졌다'); }
    // 꺼진 화면에서도 1분 넘게 잘 닿다가 끊긴 것, 화면을 끄기 한참 전부터 끊겨 있던 것도 인터넷 탓이다. 인터넷이 돌아오자마자 화면을 켰어도(밀려 있던 알림이 그때 온다) 그렇다
    for (const look of [0, 15000]) { const X = await saf(1); for (let i = 0; i < 3; i++) { X.hide(); await X.adv(75000); X.net = 'down'; await X.adv(50000); X.net = 'ok'; await X.adv(look); X.show(); await X.adv(20000); } assert.strictEqual(X.st().dn, undefined, '켠 때 ' + look); }
    { const X = await saf(1); for (let i = 0; i < 3; i++) { await X.adv(12000); X.net = 'down'; await X.adv(33000); X.hide(); await X.adv(45000); X.net = 'ok'; X.show(); await X.adv(20000); } assert.strictEqual(X.st().dn, undefined); }
    // 화면이 꺼질 무렵에 끊겼다가 꺼진 채로 이어졌다: 한 번으로 세지만, 그 뒤로 잘 닿으면 그 자리에서 잊는다
    { const X = await saf(1); X.net = 'down'; X.hide(); await X.adv(45000); X.net = 'ok'; await X.adv(11000); assert.strictEqual(X.st().dn, 1); await X.adv(35000); assert.strictEqual(X.st().dn, 0); }
    // 두 번째로 센 것이 꺼진 사이였다: 이어지고 있다는 말이 닿은 뒤에, 기다리지 않고 바로 서버를 쉬게 한다(그 말보다 먼저 닿으면 서버는 끝난 녹음으로 보고 말하지 않는다)
    { const X = await saf(1, one); let go = null; await X.adv(20000); X.hide(); X.net = 'down'; await X.adv(30000); X.replies.back = () => ({ status: 200, j: new Promise((r) => { go = () => r({ ok: 1 }); }) }); X.net = 'ok'; X.sent = []; while (!go) await X.adv(100); await X.adv(3000); assert.deepStrictEqual([opw(X), X.st().dn], [['beat', 'back'], 2]); go(); await X.adv(10); assert.deepStrictEqual(opw(X), ['beat', 'back', 'end']); }
    // 알림이 와서 화면이 켜진 몇 초 동안만 신호가 나가는 폰: 꺼진 채로 답이 온 것도 센다. 헛알림은 첫 수업에서 두 번까지만 가고, 이어지고 있다고 알린 뒤에 서버를 쉬게 한다
    // net 막힌 신호가 바로 실패하거나(down) 화면이 켜질 때 나간다(wait), ms 알림이 화면을 켜 두는 시간, look 알림을 보고 수업 화면을 여는 데 걸린 시간(없으면 열지 않음)
    for (const net of ['down', 'wait']) for (const ms of net === 'wait' ? [1500, 9000] : [6000, 9000]) for (const look of [0, 10000, 30000]) {
      const D = await saf(1), many = []; let last = D.now, lit = 0, out = 0, bad = 0, on = true, told = 0;
      const got = (x) => { if (x.op !== 'far') last = x.op === 'end' ? Infinity : D.now; if (x.op === 'back' && out) { out = 0; lit = D.now + ms; } }, heard = () => { D.sent.splice(0).forEach(got); };
      const go = async (t) => { for (const e = D.now + t; D.now < e && !(look && told && D.now - told > look);) { D.net = on || D.now < lit ? 'ok' : net; if (D.net === 'ok') D.held.splice(0).forEach((x) => { x.go(); got(x.b); }); await D.adv(200); if (D.net === 'ok') heard(); D.sent = []; if (!out && D.now - last > 25000) { out = 1; bad++; lit = D.now + ms; told = told || D.now; } } };
      for (let i = 0; i < 3; i++) { bad = 0; for (let j = 0; j < 6; j++) { on = true; told = 0; D.net = 'ok'; D.sent = []; D.show(); heard(); await go(20000 + j * 3700); D.hide(); heard(); on = false; await go(400000); if (!look) assert.strictEqual(out, 0, '마지막 말은 이어지고 있다는 것이다'); } many.push(bad); }
      assert.deepStrictEqual(many, [2, 0, 0], [net, ms, look].join(' '));
    }
    // 켠 화면에서 보낸 신호의 답이, 화면이 또 꺼진 뒤에 왔다: 세지 않는다
    { const Q = await saf(1); let go = null; Q.net = 'down'; Q.hide(); await Q.adv(45000); Q.net = 'ok'; Q.replies.beat = () => ({ status: 200, j: new Promise((r) => { go = () => r({ ok: 1, sub: true }); }) }); Q.show(); while (!go) await Q.adv(100); Q.hide(); go(); await Q.adv(10); assert.strictEqual(Q.st().dn, undefined); }
    // 서버가 거절한 것(로그인이 풀림, 잠깐 안 됨)도 폰 탓이 아니다
    for (const st of [401, 503]) { const R = await saf(1); R.replies.beat = () => ({ status: st, j: {} }); for (let i = 0; i < 2; i++) { R.hide(); await R.adv(300000); R.show(); await R.adv(12000); } assert.deepStrictEqual([R.A.dark()[0] >= 58, R.A.dark()[1], R.st().dn], [true, 0, undefined]); }
    // 받을 기기가 없어 드물게 보낸 것도, 그러다 꺼진 사이에 기기가 생긴 것도 폰 탓이 아니다
    for (const more of [0, 1]) { const N = await saf(0); N.hide(); await N.adv(600000); if (more) { N.replies.far = { status: 200, j: { ok: 1, n: 1, last: null } }; await N.adv(300000); } N.show(); await N.adv(1500); assert.deepStrictEqual([N.st().dn, N.A._t.run().none], [undefined, !more]); }
    { const N = await saf(0); N.net = 'down'; N.hide(); await N.adv(400000); N.net = 'ok'; N.show(); await N.adv(1500); assert.strictEqual(N.st().dn, undefined, '알림을 받을 기기가 없으면 헛알림도 없다'); }
    ok('꺼진 화면의 신호가 나가지 않는 폰이면 헛알림이 두 번 간 뒤부터 꺼진 동안은 쉬고, 그렇다고 말하고, 물어보다가 답이 오면 다시 지켜본다');
  }
  {
    // 소리가 끊긴 사이에 인터넷도 끊겼다가 붙었다. 소리가 잠깐(0.4초) 들어온 것으로는 이어졌다고 하지 않는다: 그 뒤로 멈췄다는 알림이 다시 가지 않기 때문이다
    for (let k = 0; k < 6; k++) {
      const S = await saf(1); S.mute(); await S.adv(9000 + k * 50); assert.deepStrictEqual(S.ops('hid').map((x) => x.n), [1]); S.net = 'down'; await S.adv(25000); S.net = 'ok'; await S.adv(11000); assert.strictEqual(S.A._t.run().due, 1);
      S.unmute(); await S.adv(400); S.mute(); await S.adv(12000); assert.deepStrictEqual([S.ops('back').length, S.A._t.run().open], [0, 1], String(k)); S.unmute(); await S.adv(3000); assert.deepStrictEqual(S.ops('back').map((x) => x.n), [1], String(k));
    }
    ok('사파리: 끊긴 것이 그대로인데 이어졌다고 하지 않는다');
  }
  {
    // 서버가 신호를 거절하면 켜져 있다고 말하지 않는다. 인터넷이 잠깐 끊긴 것으로는 바꾸지 않는다
    const S = await saf(1), bar = () => /켜짐/.test(S.A.barLine()) ? '켜짐' : /확인 필요 · <a class="link" href="#\/settings">설정 보기</.test(S.A.barLine()) ? '확인' : S.A.barLine(), good = S.replies.beat, got = [];
    for (const [st, re] of [[401, /로그인이 풀렸습니다\. 다시 로그인하면 이어집니다/], [501, /저장 서버가 지금은 알림을 보낼 수 없습니다/], [400, /저장 서버가 지금은/], [500, /기기 1대로 알립니다\. 지금은 저장 서버에 연결하지 못해/], [429, /지금은 저장 서버에 연결하지 못해/]]) { S.replies.beat = () => ({ status: st, j: {} }); await S.adv(12000); got.push([st, bar(), /dot bad/.test(S.A.setCard())]); assert(re.test(S.A.setCard()), st + S.A.setCard()); S.replies.beat = good; await S.adv(12000); assert.strictEqual(bar(), '켜짐'); }
    assert.deepStrictEqual(got, [[401, '확인', true], [501, '확인', true], [400, '확인', true], [500, '켜짐', false], [429, '켜짐', false]]);
    S.els['alert-bar'] = { outerHTML: '' }; S.replies.beat = () => ({ status: 501, j: {} }); await S.adv(12000); assert(/확인 필요/.test(S.els['alert-bar'].outerHTML), '떠 있는 줄도 바로 바뀐다');
    const T = phone(FAR); T.replies.far = { status: 501, j: {} }; T.A.boot(); await T.adv(10); assert(/아직 모름/.test(T.A.setCard()) && /저장 서버가 지금은/.test(T.A.setCard()));
    ok('서버가 사파리의 신호를 거절하면 확인이 필요하다고 말하고, 받아 주면 돌아온다');
  }
  {
    // 옛 서버와 아직 모르는 서버, 로그아웃, 홈 화면 앱
    let S = await saf(1, { push: 1 }); assert.deepStrictEqual([S.boot.length, S.sent.length, S.A._t.run()], [0, 0, null], '사파리의 녹음을 모르는 서버에는 보내지 않는다'); S = await saf(1, { push: 0 }); assert.strictEqual(S.boot.length, 0);
    S = await saf(1, { push: -1 }); assert.deepStrictEqual(S.boot.map((x) => x.op), ['far', 'beat'], '아직 답을 듣지 못했으면 보내 본다'); S = await saf(1, { native: true }); assert.strictEqual(S.boot.length, 0); S = await saf(1, { ua: UA.mac, touch: 0 }); assert.strictEqual(S.boot.length, 0, '컴퓨터');
    S = await saf(1, { token: '' }); assert.deepStrictEqual([S.boot.length, S.A._t.fars().n], [0, null], '로그인하지 않았다'); S = await saf(1); S.sent = []; S.A.leave(); assert.deepStrictEqual([opw(S), S.A._t.fars().n], [['end'], null], '로그아웃하면 끝내고, 다음 사람에게는 처음부터 묻는다');
    S = await lesson({ ua: UA.iphone, alone: true, push: 2 }); assert(S.boot.every((x) => x.far === undefined), '홈 화면 앱의 녹음은 전처럼 이 폰으로'); S.hide(); assert.deepStrictEqual(opw(S), ['hid:hide']);
    ok('사파리 수업의 신호는 그것을 아는 서버에만, 로그인했을 때만 간다. 홈 화면 앱과 컴퓨터는 전과 같다');
  }
  {
    const t0 = '<div id="alert-home"></div>', b0 = '<div id="alert-bar"></div>', all = [];
    let S = phone(FAR); const see = () => { const h = [S.A.homeCard(), S.A.barLine(), S.A.setCard()]; all.push(...h); return h; };
    let h = see(); assert.deepStrictEqual([h[0], h[1]], [t0, b0], '답을 듣기 전에는 권하지 않는다'); assert(/아직 모름/.test(h[2]) && !/data-act/.test(h[2]));
    S.replies.far = { status: 200, j: { ok: 1, n: 0, last: null } }; S.A.boot(); await S.adv(10); h = see();
    assert(/녹음이 끊기면 알려 드립니다/.test(h[0]) && /공유 버튼 → “홈 화면에 추가”/.test(h[0]) && /같은 계정으로 로그인/.test(h[0]) && /수업은 지금처럼 사파리에서/.test(h[0]) && /data-act="alertLater">닫기</.test(h[0]) && !/alertOn/.test(h[0])); assert(/href="#\/settings">녹음이 멈추면 알림 받기</.test(h[1]));
    assert(/꺼짐/.test(h[2]) && /아래 순서대로 한 번만 켜 두세요/.test(h[2]) && /공유 버튼/.test(h[2]) && !/alertOn|alertOff|alertTest/.test(h[2]));
    S.live = { id: 's1' }; assert.strictEqual(S.A.homeCard(), t0); S.live = null; S.A.later(); assert.deepStrictEqual([S.A.homeCard(), S.st().nof, S.st().no], [t0, 1, undefined], '닫으면 다시 권하지 않는다. 홈 화면 앱의 권유와는 따로 적는다');
    S.replies.far = { status: 200, j: { ok: 1, n: 2, last: { st: 201, at: 5, kind: 'lost' } } }; await S.adv(4000); S.show(); await S.adv(10); h = see(); assert.deepStrictEqual([h[0], h[1]], [t0, '<div id="alert-bar"><p class="rec-note">녹음이 멈추면 알림: 켜짐</p></div>']); assert(/켜짐/.test(h[2]) && /기기 2대로 알립니다/.test(h[2]) && /data-act="alertTest"/.test(h[2]) && !/alertOff|공유 버튼 →|마지막 알림을 보내지 못했습니다/.test(h[2]));
    S.replies.far = { status: 200, j: { ok: 1, n: 1, last: { st: 0, at: 6, kind: 'cut' } } }; await S.adv(61000); S.show(); await S.adv(10); assert(/마지막 알림을 보내지 못했습니다/.test(see()[2]));
    S = phone(Object.assign({}, FAR, { ua: UA.safari163 })); S.replies.far = { status: 200, j: { ok: 1, n: 0 } }; S.A.boot(); await S.adv(10); h = see(); assert.strictEqual(h[0], t0); assert(/iOS 16\.4 이상/.test(h[2]));
    S = phone({ ua: UA.iphone, alone: true, perm: 'default', push: 2, store: {} }); h = see(); assert(/사파리에서 하는 수업의 녹음이 멈춰도 여기로 알립니다/.test(h[0]) && /alertOn/.test(h[0])); assert(/사파리에서 하는 수업의 녹음이 멈춰도/.test(h[2]));
    S = phone({ push: 2, store: {}, perm: 'default' }); assert(!/사파리에서 하는/.test(S.A.homeCard()), '안드로이드에는 사파리 이야기를 하지 않는다');
    all.forEach((x) => { const t = x.replace(/<[^>]*>/g, ' '); assert(!/[!！]|undefined|NaN|\[object|null/.test(t), t); });
    ok('사파리의 화면: 받을 기기가 없을 때만 켜는 순서를 보이고, 켜져 있으면 켜짐과 시험 단추를 보인다');
  }
  {
    // 사파리에서 누르는 시험
    const S = phone(FAR); S.replies.far = { status: 200, j: { ok: 1, n: 1, last: null } }; S.A.boot(); await S.adv(10); S.sent = [];
    let r = await S.A.test(); assert.deepStrictEqual([r.ok, r.msg, S.sent.map((x) => [x.op, x.far, x.wait])], [true, '', [['test', 1, 10]]]); assert(/지금 화면을 끄세요/.test(S.A.setCard())); await S.A.test(); assert.strictEqual(S.ops('test').length, 1);
    S.replies.far = { status: 200, j: { ok: 1, n: 1, last: { st: 201, at: 77, kind: 'test' } } }; await S.adv(15000); assert(/시험 알림을 보냈습니다/.test(S.A.setCard())); S.replies.far = { status: 200, j: { ok: 1, n: 1, last: { st: 410, at: 78, kind: 'test' } } }; await S.A.test(); await S.adv(15000); assert(/마지막 알림을 보내지 못했습니다/.test(S.A.setCard()) && !/시험 알림을 보냈습니다/.test(S.A.setCard()));
    S.replies.test = { status: 200, j: { ok: 0, st: 0, sub: false } }; r = await S.A.test(); assert(!r.ok && /알림을 켜 둔 앱이 없습니다/.test(r.msg)); assert.strictEqual(S.A._t.fars().n, 0); S.net = 'down'; r = await S.A.test(); assert(!r.ok && /연결하지 못했습니다/.test(r.msg)); assert(!/준비하고/.test(S.A.setCard()));
    S.net = 'ok'; S.live = { id: 's1', rec: true }; S.sent = []; r = await S.A.test(); assert(!r.ok && /수업 중에는/.test(r.msg)); assert.strictEqual(S.sent.length, 0);
    // 홈 화면 앱에서 그 알림을 누르면 #far 로 간다
    const P = phone({ ua: UA.iphone, alone: true, push: 2, store: ON }); P.swSay({ ngpt: 'go', to: '#far' }); assert.strictEqual(P.box.location.hash, '#far');
    ok('사파리에서 누른 시험 알림은 켜 둔 앱으로 가고, 받을 앱이 없으면 그렇다고 말한다');
  }

  // ---------- 화면 ----------
  {
    const all = [], see = (S) => { const h = [S.A.homeCard(), S.A.barLine(), S.A.setCard()]; all.push(...h); return h; };
    let S = phone({ perm: 'default', store: {} }), h = see(S); assert(/녹음이 끊기면 알려 드립니다/.test(h[0]) && /data-act="alertOn">알림 켜기</.test(h[0]) && /data-act="alertLater">나중에</.test(h[0])); assert(/data-act="alertOn">끊기면 알림 받기</.test(h[1])); assert(/꺼짐/.test(h[2]) && /data-act="alertOn">켜기</.test(h[2]) && !/alertTest/.test(h[2]));
    assert(/갤럭시와 갤럭시워치/.test(h[2]) && !/아이폰과 애플워치/.test(h[2]), '켜는 차례는 지금 쓰는 폰의 것만'); h = see(phone({ perm: 'default', store: {}, ua: UA.mac, touch: 0 })); assert(h[2].indexOf('갤럭시와 갤럭시워치') > 0 && h[2].indexOf('아이폰과 애플워치') > 0, '어느 폰인지 모르면 둘 다');
    S.live = { id: 's1' }; assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>', '수업 중에는 권하지 않는다'); S.live = null; S.A.later(); assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>'); assert.strictEqual(phone({ perm: 'default', store: S.st() }).A.homeCard(), '<div id="alert-home"></div>', '한 번 닫으면 다시 보이지 않는다');
    S = phone({ store: ON }); h = see(S); assert.strictEqual(h[0], '<div id="alert-home"></div>'); assert(/끊기면 알림: 켜짐/.test(h[1]) && !/button|href/.test(h[1])); assert(/켜짐/.test(h[2]) && /data-act="alertOff"/.test(h[2]) && /data-act="alertTest"/.test(h[2]) && /누른 뒤 10초 안에 화면을 끄세요. 워치를 차고 있으면 워치로도 올 수 있습니다\./.test(h[2]));
    S = phone({ ua: UA.safari, noPush: true, store: {} }); h = see(S); assert.deepStrictEqual([h[0], h[1]], ['<div id="alert-home"></div>', '<div id="alert-bar"></div>'], '사파리의 녹음을 지켜볼 줄 모르는 서버에서는 권하지 않는다'); assert(/아직 쓸 수 없음/.test(h[2]) && !/alertOn|alertTest|data-act/.test(h[2]) && /아이폰과 애플워치/.test(h[2]) && !/갤럭시와 갤럭시워치/.test(h[2]), '아이폰에는 아이폰의 차례만');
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

  // ---------- 대표에게 온 요청 알림(own) ----------
  const BOSS = { admin: true, store: { dev: ON.dev } }, OWN = { own: 1, noc: 1, dev: ON.dev }, none = '<div id="alert-ohome"></div>';
  const boss = (o) => phone(Object.assign({}, BOSS, o)), jobs = (S) => S.sent.map((x) => x.op + (x.own ? ':own' : '')), open = async (S) => { S.A.boot(); await S.adv(10); return S; };
  {
    // 누구에게, 어떤 기기에서 권하는가
    const is = (o, re, why) => { const S = boss(o), h = S.A.ownHome(); assert(re ? re.test(h) : h === none, why + ': ' + h); return S; };
    is({ perm: 'default' }, /data-act="ownOn">알림 켜기</, '대표 계정, 알림을 받는 기기가 하나도 없다');
    is({ perm: 'default', admin: false }, null, '트레이너 계정'); is({ perm: 'default', token: '' }, null, '로그인이 풀림'); is({ perm: 'default', owns: 1 }, null, '다른 기기에서 이미 받는다'); is({ perm: 'default', owns: null }, null, '몇 대인지 아직 듣지 못했다');
    is({ perm: 'default', count: 0 }, null, '승인 길이 없는 서버'); is({ ua: UA.safari, noPush: true, count: 0 }, null, '그런 서버면 켜는 순서도 보이지 않는다'); is({ store: OWN, perm: 'denied', count: 0 }, null, '막혀 있다는 말도'); is({ perm: 'default', push: -1 }, null, '서버의 답을 아직 듣지 못했다'); is({ native: true }, null, '설치형 앱'); is({ perm: 'default', store: { noc: 1 } }, null, '닫아 두었다'); is({ perm: 'denied' }, null, '알림을 막아 둔 기기에는 권하지 않는다'); is({ inapp: true }, null, '카카오톡 안');
    is({ ua: UA.win, touch: 0, perm: 'default' }, /ownOn/, '컴퓨터에서도 켤 수 있다'); is({ ua: UA.mac, touch: 0, perm: 'default' }, /ownOn/, '맥에서도'); is({ ua: UA.iphone, alone: true, perm: 'default' }, /ownOn/, '아이폰 홈 화면 앱');
    let S = is({ ua: UA.safari, noPush: true }, /홈 화면에 추가[^]*대표님 계정으로 로그인[^]*첫 화면의 “알림 켜기”[^]*수업은 지금처럼 사파리에서[^]*data-act="ownLater">닫기</, '아이폰 사파리에는 홈 화면에 추가하는 순서'); assert(!/ownOn/.test(S.A.ownHome()));
    is({ ua: UA.safari163, noPush: true }, null, 'iOS 16.3'); S = boss({ perm: 'default' }); S.live = { id: 's1' }; assert.strictEqual(S.A.ownHome(), none, '수업 중에는 권하지 않는다'); S.live = null;
    assert.strictEqual(S.A.homeCard(), '<div id="alert-home"></div>', '녹음 끊김 알림의 권유는 겹쳐 내지 않는다'); S.A.ownLater(); assert.deepStrictEqual([S.A.ownHome(), S.st().noc, S.st().own], [none, 1, undefined]); assert(/녹음이 끊기면/.test(S.A.homeCard()));
    assert(/녹음이 끊기면/.test(phone({ perm: 'default', store: {} }).A.homeCard()), '트레이너에게는 전과 같다');
    ok('요청 알림: 대표 계정에만, 알림을 받는 기기가 하나도 없을 때 첫 화면에서 권한다. 아이폰 사파리에는 켜는 순서를 보인다');
  }
  {
    const S = boss({ perm: 'default' }); S.els['alert-ohome'] = { outerHTML: '' }; const p = S.A.ownOn();
    assert.strictEqual(S.log[0], 'ask-permission', '누른 그 자리에서 폰에 먼저 묻는다'); S.answer('granted'); const r = await p;
    assert.deepStrictEqual([r.ok, r.msg, jobs(S)], [true, '요청 알림을 켰습니다. 시험 알림을 보내 확인하세요.', ['key', 'sub:own']], '녹음 끊김 알림은 켜지 않는다');
    assert.deepStrictEqual([S.sent[1].own, S.sent[1].os, S.sent[1].app, S.sent[1].sub.endpoint.slice(-1)], [1, 'android', BASE, '1']); assert.deepStrictEqual([S.st().own, S.st().on, S.A.own(), S.cnt], [1, undefined, true, 1], '받는 기기가 몇 대인지 새로 듣는다');
    assert(/요청 알림을 켰습니다[^]*data-act="ownTest"/.test(S.els['alert-ohome'].outerHTML), '켠 자리에서 시험해 보게 한다'); S.A.ownLater(); assert.strictEqual(S.A.ownHome(), none);
    S.sent = []; await S.lesson(); await S.adv(30000); S.hide(); await S.adv(9000); S.show(); await S.stop(); assert.deepStrictEqual(S.sent, [], '녹음을 지키는 신호는 나가지 않는다'); assert.strictEqual(S.timers.length, 0);
    for (const o of [{ admin: false }, { count: 0 }]) { const X = boss(Object.assign({ store: OWN, perm: 'default' }, o)), q = X.A.on(); X.answer('granted'); assert((await q).ok); assert.deepStrictEqual(jobs(X), ['key', 'sub'], '대표가 로그인하지 않았거나 승인 길이 없는 서버면, 녹음 끊김 알림을 켤 때 요청 알림은 적지 않는다'); }
    const W = boss({ perm: 'default', ua: UA.win, touch: 0 }); const q = W.A.ownOn(); W.answer('granted'); assert((await q).ok); assert.strictEqual(W.sent[1].os, 'pc'); assert.strictEqual(W.A.ownHome(), none, '횟수 관리에서 켰으면 첫 화면에는 아무것도 나오지 않는다');
    ok('요청 알림 켜기: 서버에 이 기기를 따로 적고, 녹음 끊김 알림은 건드리지 않는다');
  }
  {
    // 폰의 연결은 하나뿐이다: 함께 켠 두 알림은 늘 같은 연결로 적히고, 하나를 꺼도 다른 것은 산다
    const S = boss({ store: ON }); S.sub = S.mkSub(KEYB); await open(S); S.sent = []; const p = S.A.ownOn(); S.answer('granted'); await p; assert.deepStrictEqual(jobs(S), ['key', 'sub', 'sub:own']); assert.strictEqual(new Set(S.ops('sub').map((x) => x.sub.endpoint)).size, 1);
    S.sent = []; await S.A.off(); assert.deepStrictEqual([jobs(S), S.unsubs, S.st().on, S.st().own], [['unsub'], 0, 0, 1], '요청 알림이 쓰는 연결은 두고, 녹음 끊김 알림의 등록만 지운다');
    S.sent = []; await S.A.ownOff(); assert.deepStrictEqual([jobs(S), S.unsubs, S.st().own, S.st().noc], [['unsub:own'], 1, 0, 1], '둘 다 껐으면 연결까지 지운다');
    const T = boss({ store: Object.assign({}, ON, OWN) }); T.sub = T.mkSub(KEYB); await open(T); assert.deepStrictEqual(jobs(T), ['key', 'sub', 'sub:own'], '앱을 열 때 둘 다 다시 적는다'); T.sent = []; await T.A.ownOff(); assert.deepStrictEqual([jobs(T), T.unsubs, T.st().on], [['unsub:own'], 0, 1]);
    // 녹음 끊김 알림을 나중에 켜도 요청 알림이 함께 적힌다. 그때 연결을 새로 만들었으면 요청 알림의 옛 등록은 쓸 수 없기 때문이다
    const U = boss({ store: OWN }); U.sub = U.mkSub([9, 9, 9, 9]); const q = U.A.on(); U.answer('granted'); await q; assert.deepStrictEqual([jobs(U), U.unsubs, new Set(U.ops('sub').map((x) => x.sub.endpoint)).size], [['key', 'sub', 'sub:own'], 1, 1]);
    ok('두 알림은 폰의 연결 하나를 함께 쓴다: 연결이 바뀌면 둘 다 다시 적고, 하나를 꺼도 다른 것은 그대로다');
  }
  {
    // 한쪽 알림이 거절당한 연결이면 새로 만들어 둘 다 다시 적는다. 같은 거절로 또 만들지 않는다
    const at = 1766600001000, bad = (own) => (b) => ({ status: 200, j: { ok: 1, last: (b.own === 1) === own ? { st: 410, at, kind: own ? 'cnt' : 'cut' } : { st: 201, at: 5, kind: 'test' } } });
    for (const own of [true, false]) {
      const S = boss({ store: Object.assign({}, ON, OWN) }); S.sub = S.mkSub(KEYB); S.replies.sub = bad(own); await open(S);
      assert.deepStrictEqual([jobs(S), S.ops('sub').map((x) => x.sub.endpoint.slice(-1)).join(''), S.unsubs], [['key', 'sub', 'sub:own', 'sub', 'sub:own'], '1122', 1], own ? '요청' : '녹음 끊김');
      S.sent = []; await S.A.sync(); assert.deepStrictEqual([S.ops('sub').length, S.unsubs], [2, 1]); assert.strictEqual(/마지막 알림을 보내지 못했습니다\(/.test(S.A.ownCard()), own); assert.strictEqual(/마지막 알림을 보내지 못했습니다\(/.test(S.A.setCard()), !own);
    }
    // 한쪽만 서버가 받지 않아도 다른 쪽은 산다
    const S = boss({ store: Object.assign({}, ON, OWN) }); S.replies.sub = (b) => (b.own ? { status: 501, j: {} } : { status: 200, j: { ok: 1, last: null } }); await open(S); assert(/확인 필요/.test(S.A.ownCard()) && /켜짐/.test(S.A.setCard()) && /켜짐/.test(S.A.barLine())); assert(/warn-t[^]*확인이 필요합니다/.test(S.A.ownLine()));
    S.replies.sub = (b) => (b.own ? { status: 200, j: { ok: 1, last: null } } : { status: 501, j: {} }); await S.A.sync(); assert(/이 기기에서 받습니다/.test(S.A.ownLine()) && /확인 필요/.test(S.A.setCard()));
    ok('거절당한 연결은 새로 만들어 두 알림을 다시 적고, 한쪽의 실패가 다른 쪽을 막지 않는다');
  }
  {
    // 계정: 로그아웃하면 등록을 지우되 켠 것은 기억하고, 다른 선생님이 로그인하면 완전히 끈다
    const S = boss({ store: OWN }); S.sub = S.mkSub(KEYB); await open(S); assert.deepStrictEqual(jobs(S), ['key', 'sub:own']); S.sent = []; S.A.leave(); assert.deepStrictEqual([jobs(S), S.sent[0].via, S.sent[0].t, S.st().own], [['unsub:own'], 'beacon', 'tok-1', 1]);
    S.sent = []; await open(S); assert.deepStrictEqual([jobs(S), S.unsubs], [['key', 'sub:own'], 0], '대표가 다시 로그인하면 저절로 다시 적힌다');
    S.sent = []; S.admin = false; await open(S); assert.deepStrictEqual([jobs(S), S.st().own, S.unsubs], [['unsub:own'], 0, 1], '다른 선생님의 폰에는 남기지 않는다'); assert.strictEqual(S.A.ownCard(), '<div id="alert-own" hidden></div>'); assert.strictEqual(S.A.ownLine(), '<div id="alert-oline"></div>'); S.sent = []; await open(S); assert.deepStrictEqual(S.sent, []);
    const T = boss({ store: Object.assign({}, ON, OWN), admin: false }); T.sub = T.mkSub(KEYB); T.net = 'down'; await open(T); assert.strictEqual(T.st().own, 1, '지우지 못했으면 다음에 다시 한다'); T.net = 'ok'; T.sent = []; await open(T); assert.deepStrictEqual([jobs(T), T.st().own, T.unsubs], [['unsub:own', 'key', 'sub'], 0, 0], '그 선생님의 녹음 끊김 알림은 그대로');
    const U = boss({ store: OWN, token: '' }); await open(U); assert.deepStrictEqual([U.sent.length, U.st().own], [0, 1], '로그인이 풀렸을 뿐이면 그대로 둔다');
    const V = boss({ store: { dev: ON.dev }, admin: false, perm: 'default' }); assert(!(await V.A.ownOn()).ok); assert.deepStrictEqual([V.asked, V.sent.length], [0, 0], '트레이너 계정에서는 켤 수 없다');
    ok('로그아웃하면 이 기기의 등록을 지우고, 대표가 다시 로그인하면 이어지며, 다른 선생님이 로그인하면 끈다');
  }
  {
    // 서버를 옛 판으로 되돌린 동안에는 적지 않고, 다시 올라오면 적는다. 오래 재워 둔 앱도 여섯 시간에 한 번 다시 적는다
    const S = boss({ store: Object.assign({}, ON, OWN), count: 0 }); await open(S); assert.deepStrictEqual(jobs(S), ['key', 'sub']); assert(/확인 필요[^]*저장 서버가 지금은 알림을 보낼 수 없습니다/.test(S.A.ownCard())); S.o.count = 1; S.sent = []; await S.A.sync(); assert.deepStrictEqual(jobs(S), ['key', 'sub', 'sub:own']);
    const T = boss({ store: OWN }); await open(T); T.sent = []; T.hide(); await T.freeze(5 * 3600000); T.show(); await T.adv(10); assert.strictEqual(T.sent.length, 0); T.hide(); await T.freeze(2 * 3600000); T.show(); await T.adv(10); assert.deepStrictEqual(jobs(T), ['key', 'sub:own']);
    ok('서버가 다시 할 수 있게 되면 저절로 적고, 오래 재워 둔 앱은 돌아올 때 다시 적는다');
  }
  {
    const S = boss({ store: OWN, ua: UA.iphone, alone: true }); await open(S); S.sent = []; const r = await S.A.ownTest(); assert.deepStrictEqual([r.ok, S.sent.map((x) => [x.op, x.own, x.wait])], [true, [['test', 1, 10]]]); assert(/지금 화면을 끄세요/.test(S.A.ownCard()) && !/지금 화면을 끄세요/.test(S.A.setCard()));
    S.replies.sub = { status: 200, j: { ok: 1, last: { st: 201, at: 99, kind: 'test' } } }; await S.adv(15000); assert(/시험 알림을 보냈습니다/.test(S.A.ownCard()));
    await S.A.ownTest(); S.swSay({ ngpt: 'go', to: '#/counts', test: true }); assert(/시험 알림이 왔습니다\./.test(S.A.ownCard())); S.replies.sub = { status: 200, j: { ok: 1, last: { st: 201, at: 120, kind: 'test' } } }; await S.adv(15000); assert(/시험 알림이 왔습니다\./.test(S.A.ownCard()), '받아서 눌렀으면, 뒤늦게 들은 결과로 바꾸지 않는다');
    let miss = 1; S.sent = []; S.replies.test = () => ({ status: 200, j: miss-- > 0 ? { ok: 0, st: 0, sub: false } : { ok: 1 } }); assert((await S.A.ownTest()).ok); assert.deepStrictEqual(jobs(S), ['test:own', 'key', 'sub:own', 'test:own'], '서버가 이 기기를 잊었으면 다시 적고 한 번 더');
    await S.adv(15000); S.net = 'down'; const f = await S.A.ownTest(); assert(!f.ok && /연결하지 못했습니다/.test(f.msg)); S.net = 'ok'; await S.adv(15000); S.live = { id: 's1' }; assert(/수업 중에는/.test((await S.A.ownTest()).msg));
    const P = boss({ store: OWN, ua: UA.win, touch: 0 }); await open(P); await P.A.ownTest(); assert(/그대로 기다리세요/.test(P.A.ownCard()) && !/화면을 끄세요/.test(P.A.ownCard()));
    ok('요청 알림의 시험: 10초 뒤로 부탁하고 결과를 그 칸에 적는다');
  }
  {
    const all = [], see = (o) => { const S = boss(o), h = [S.A.ownHome(), S.A.ownCard(), S.A.ownLine()]; all.push(...h); return h; };
    let h = see({ perm: 'default' }); assert(/이 기기[^]*꺼짐[^]*알림을 받는 기기[^]*없음[^]*data-act="ownOn">켜기</.test(h[1])); assert(/받는 기기가 없습니다/.test(h[2])); h = see({ perm: 'default', owns: 2 }); assert(/>2대</.test(h[1]) && /다른 기기 2대에서 받습니다/.test(h[2])); h = see({ perm: 'default', owns: null }); assert(!/알림을 받는 기기/.test(h[1]) && /꺼져 있습니다/.test(h[2]));
    h = see({ store: OWN, owns: 1 }); assert(/켜짐[^]*data-act="ownTest"[^]*data-act="ownOff">끄기</.test(h[1]) && !/ownOn/.test(h[1]) && /이 기기에서 받습니다/.test(h[2])); h = see({ store: OWN, perm: 'denied' }); assert(/요청 알림이 막혀 있습니다/.test(h[0]) && /폰이 막고 있음[^]*data-act="ownOff"/.test(h[1]) && !/ownTest/.test(h[1])); h = see({ store: OWN, perm: 'denied', ua: UA.win, touch: 0 }); assert(/브라우저가 막고 있음/.test(h[1]) && !/폰의 알림/.test(h[1]));
    h = see({ store: OWN, perm: 'default' }); assert(/data-act="ownOn">켜기</.test(h[1]), '폰의 허용이 처음으로 돌아갔으면 다시 켜게 한다'); h = see({ ua: UA.safari, noPush: true }); assert(/사파리 화면에서는 켤 수 없음/.test(h[1]) && /<details[^>]* open><summary><span class="fold-t">아이폰에서 켜는 순서/.test(h[1]) && !/ownOn/.test(h[1])); h = see({ push: 0 }); assert(/아직 쓸 수 없음/.test(h[1]));
    const N = boss({ native: true, store: OWN }); assert.deepStrictEqual([N.A.ownHome(), N.A.ownCard(), N.A.ownLine()], [none, '<div id="alert-own" hidden></div>', '<div id="alert-oline"></div>']);
    all.forEach((x) => { const t = x.replace(/<[^>]*>/g, ' '); assert(!/[!！]|undefined|NaN|\[object|null/.test(t), t); });
    // 알림에만 쓰는 홈 화면 앱(회원이 없다)에는 녹음 끊김 알림을 또 권하지 않는다
    const H = boss({ store: OWN, ua: UA.iphone, alone: true }); H.members = [{ id: 'x', sample: true }]; assert.strictEqual(H.A.homeCard(), '<div id="alert-home"></div>'); H.members.push({ id: 'm1' }); assert(/녹음이 끊기면/.test(H.A.homeCard()));
    ok('요청 알림의 칸: 이 기기의 상태, 받는 기기 수, 켜는 순서가 상태마다 맞게 나온다');
  }
  {
    // 서비스 워커의 말: 요청이 왔으면 화면을 새로 그리고, 누르면 승인 화면으로 간다. 아무 주소로나 가지는 않는다
    const S = boss({ store: OWN }); S.swSay({ ngpt: 'cnt' }); assert.strictEqual(S.cnt, 1); S.box.location.hash = '#/log'; S.swSay({ ngpt: 'go', to: '#/counts' }); assert.deepStrictEqual([S.box.location.hash, S.cnt], ['#/counts', 1]); S.swSay({ ngpt: 'go', to: '#/counts' }); assert.strictEqual(S.cnt, 2, '이미 그 화면이면 새로 받기만 한다');
    S.swSay({ ngpt: 'go', to: '#/settings' }); assert.strictEqual(S.box.location.hash, '#/settings'); for (const to of ['#/member/m1', 'https://evil.example/', '', undefined, '#/counts/x']) S.swSay({ ngpt: 'go', to }); assert.strictEqual(S.box.location.hash, '#/settings');
    const note = (tag) => ({ tag, close() { S.closed.push(tag); } }); S.shown = [note('own-cnt'), note('own-ai'), note('rec-r1')]; S.A.cntSeen(); await S.adv(0); assert.deepStrictEqual(S.closed, ['own-cnt'], '승인 화면을 열면 떠 있는 요청 알림만 치운다');
    const T = phone({ store: ON }); T.shown = [note('own-cnt')]; S.closed = []; T.A.cntSeen(); await T.adv(0); assert.deepStrictEqual(S.closed, []);
    ok('알림을 누르면 승인 화면이 열리고, 그 화면을 보면 떠 있던 요청 알림은 치워진다');
  }

  // ==================== 서비스 워커 ====================
  // wins: [{url, vis, answer(ask 에 대한 답, 없으면 재워 둔 창), focusFail}]
  function worker(o) {
    o = o || {}; const h = {}, W = { shown: [], opened: [], notes: o.notes || [], subs: [], calls: [] };
    const cl = (o.wins || []).map((w) => ({ url: w.url, visibilityState: w.vis || 'hidden', got: [], focused: 0, async focus() { this.focused++; if (w.focusFail) throw new Error('no'); return this; }, postMessage(d, tr) { this.got.push(d.to ? d.ngpt + ' ' + d.to : d.ngpt); if (d.ngpt === 'ask' && w.answer) tr[0].postMessage(w.answer); if (d.ngpt === 'ask') setTimeout(() => tr[0].close(), 900).unref(); } }));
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
    // 대표에게 온 요청: 화면을 보고 있어도 치우지 않고, 열려 있는 창을 새로 그리게 하고, 누르면 그 화면으로 간다
    const own = (o, kind) => ({ web_push: 8030, notification: Object.assign({ title: '횟수 승인 요청', body: '누르면 승인 화면이 열립니다.', navigate: BASE + '#/counts', tag: 'own-cnt', lang: 'ko' }, o), kind: kind || 'cnt' }), app = (o) => Object.assign({ url: BASE + '#/' }, o);
    let W = worker({ wins: [app({ vis: 'visible', answer: { run: true, fine: true } }), app({ vis: 'hidden' })] }); await W.push(own()); let x = W.shown[0]; assert.deepStrictEqual([x.title, x.tag, x.o.renotify, !!x.o.silent, !!x.o.requireInteraction, x.closed, x.data], ['횟수 승인 요청', 'own-cnt', true, false, false, false, { kind: 'cnt', url: BASE + '#/counts' }]); assert.deepStrictEqual(W.cl.map((c) => c.got), [['cnt'], ['cnt']]);
    W = worker(); await W.push(own({ silent: true, title: '횟수 승인 요청 2건' })); x = W.shown[0]; assert.deepStrictEqual([x.title, x.o.silent, x.o.renotify], ['횟수 승인 요청 2건', true, false], '아직 열어 보지 않은 알림에 건수만 더한 것은 소리 없이 바꾼다');
    W = worker({ wins: [app({ vis: 'visible', answer: { fine: true } })] }); await W.push(own({ tag: 'own-ai', navigate: BASE + '#/settings' }, 'ai')); assert.deepStrictEqual([W.shown[0].closed, W.cl[0].got], [false, []]);
    const click = async (o, tag, url, kind) => { const V = worker(o); await V.fire('notificationclick', { notification: { tag, data: { url, kind }, close() { } } }); return V; };
    W = await click({}, 'own-cnt', BASE + '#/counts', 'cnt'); assert.deepStrictEqual(W.opened, [BASE + '#/counts'], '열린 창이 없으면 승인 화면으로 연다'); W = await click({ wins: [app({ vis: 'hidden' })] }, 'own-cnt', BASE + '#/counts', 'cnt'); assert.deepStrictEqual([W.opened, W.cl[0].focused, W.cl[0].got], [[], 1, ['go #/counts']]);
    W = await click({ wins: [app({ vis: 'hidden' })] }, 'own-test', BASE + '#/counts', 'test'); assert.deepStrictEqual(W.cl[0].got, ['go #/counts'], '시험 알림도 진짜처럼'); W = await click({}, 'own-cnt', 'https://evil.example/#/counts', 'cnt'); assert.deepStrictEqual(W.opened, [BASE + '#rec']);
    ok('서비스 워커: 요청 알림은 화면을 보고 있어도 띄우고, 누르면 승인 화면으로 간다');
  }
  {
    // 사파리에서 하는 녹음이 멈췄다는 알림: 이 앱의 창이 잘 되고 있다고 해도 치우지 않고, 누르면 어디로 갈지 말하는 화면(#far)으로
    const far = (kind, url) => ({ web_push: 8030, notification: { title: '녹음이 멈춘 것 같습니다', body: '사파리를 열고 확인하세요.', navigate: BASE + (url || '#far'), tag: 'far-r1', lang: 'ko' }, kind }), app = (o) => Object.assign({ url: BASE + '#/' }, o);
    for (const k of ['lost', 'cut', 'test']) { const W = worker({ ua: UA.iphone, wins: [app({ vis: 'visible', answer: { run: false, fine: true } })] }); await W.push(far(k)); assert.deepStrictEqual([W.shown.length, W.shown[0].closed, !!W.shown[0].o.silent, W.cl[0].got], [1, false, false, []], k); }
    const click = async (o, d) => { const V = worker(o); await V.fire('notificationclick', { notification: { tag: 'far-r1', data: d, close() { } } }); return V; };
    let W = await click({}, { url: BASE + '#far', kind: 'lost' }); assert.deepStrictEqual(W.opened, [BASE + '#far']); W = await click({ wins: [app({ vis: 'hidden' })] }, { url: BASE + '#far', kind: 'cut' }); assert.deepStrictEqual([W.opened, W.cl[0].focused, W.cl[0].got], [[], 1, ['go #far']]);
    W = await click({ wins: [app({ vis: 'hidden' })] }, { url: BASE + '#/', kind: 'test' }); assert.deepStrictEqual([W.cl[0].focused, W.cl[0].got], [1, []], '시험 알림을 누르면 앱만 열린다');
    ok('서비스 워커: 사파리의 녹음이 멈췄다는 알림은 늘 띄우고, 누르면 사파리로 가라는 화면을 연다');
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
