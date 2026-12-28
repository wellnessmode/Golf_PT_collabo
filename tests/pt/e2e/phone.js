/* 알림을 받는 안드로이드 폰. flow-zi(흉내 서버)와 flow-hc(진짜 서버 코드)가 함께 쓴다.
 * 서비스 워커와 뜨는 알림은 진짜다: 서버가 보낼 것을 브라우저에 바로 넣어(CDP ServiceWorker.deliverPushMessage) 뜨고 치워지는 것을 본다.
 * 흉내인 것: 폰의 알림 연결(PushManager. 시험 브라우저는 바깥의 푸시 서버에 붙지 못한다), 허용을 묻는 창, 화면이 꺼짐(visibilityState), 전화(마이크의 muted),
 * 알림을 누름(누른 신호를 서비스 워커에 만들어 넣는다. 그래서 창을 앞으로 가져오는 일은 폰에서만 볼 수 있다). */
'use strict';
const UA = 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
// 기본 헤드리스 셸은 알림을 띄우지 못한다 → 새 헤드리스(chromium)
const opt = (o) => Object.assign({ mode: 'scribe', channel: 'chromium', ctx: { serviceWorkers: 'allow', userAgent: UA, permissions: ['microphone', 'camera', 'notifications'] } }, o);

// 앱을 열기 전에 부른다. keys = 이 폰의 알림 열쇠 { p256dh, auth }(base64url)
async function install(t, keys) {
  // 시험에서는 흉내 서버가 앱과 같은 주소라 서비스 워커가 GET 요청을 머리말 없이 다시 보낸다(진짜 저장 서버는 주소가 달라 그대로 지나간다)
  t.okNet.push(['/pt-ib', 401], ['/pt-count', 401]);
  await t.ctx.addInitScript((a) => {
    window.__did = []; const did = (x) => window.__did.push(x);
    // 맡겨 보내는 것(sendBeacon)도 흉내 서버로 돌린다
    const bc = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (u, b) => { const x = new URL(u, location.href); did('beacon ' + JSON.parse(b).op); return bc(a.hosts.indexOf(x.host) < 0 ? u : location.origin + '/__w' + x.pathname, b); };
    const tx = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (s, m) { if (m === 'readwrite') did('save'); return tx.apply(this, arguments); };
    const cut = MediaRecorder.prototype.stop; MediaRecorder.prototype.stop = function () { did('cut'); return cut.apply(this, arguments); };
    // 아직 고르지 않은 폰: 물으면 “허용”을 누른다
    const real = Object.getOwnPropertyDescriptor(Notification, 'permission');
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => (localStorage.getItem('e2e_allowed') ? real.get.call(Notification) : 'default') });
    Notification.requestPermission = () => { did('ask ' + navigator.userActivation.isActive); return new Promise((r) => setTimeout(() => { localStorage.setItem('e2e_allowed', '1'); r('granted'); }, 250)); };
    // 알림 연결: 만들 때마다 주소가 새것이고, 어느 서버 열쇠로 만들었는지 기억한다
    const sub = () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-' + localStorage.getItem('e2e_made'), options: { userVisibleOnly: true, applicationServerKey: Uint8Array.from(JSON.parse(localStorage.getItem('e2e_sub'))).buffer },
      unsubscribe: async () => { localStorage.removeItem('e2e_sub'); return true; }, toJSON() { return { endpoint: this.endpoint, expirationTime: null, keys: a.keys }; } });
    PushManager.prototype.getSubscription = async () => (localStorage.getItem('e2e_sub') ? sub() : null);
    PushManager.prototype.subscribe = async (o) => { if (!o.userVisibleOnly || Notification.permission !== 'granted') throw new DOMException('x', 'NotAllowedError'); localStorage.setItem('e2e_made', Number(localStorage.getItem('e2e_made') || 0) + 1); localStorage.setItem('e2e_sub', JSON.stringify(Array.from(new Uint8Array(o.applicationServerKey)))); return sub(); };
    // 화면이 꺼진 폰, 전화가 와서 입력이 꺼진 폰
    window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); };
    if (navigator.mediaDevices) {
      const m = navigator.mediaDevices, gum = m.getUserMedia.bind(m), all = []; let off = false;
      const set = (x) => { Object.defineProperty(x, 'muted', { configurable: true, get: () => off }); };
      m.getUserMedia = async (c) => { const s = await gum(c); s.getAudioTracks().forEach((x) => { all.push(x); set(x); }); return s; };
      window.__call = (v) => { off = v; all.forEach((x) => { if (x.readyState === 'live') x.dispatchEvent(new Event(v ? 'mute' : 'unmute')); }); };
    }
  }, { hosts: Object.values(t.hosts).filter(Boolean), keys });
}

// 앱의 진짜 서비스 워커에 알림을 넣고(deliver), 떠 있는 것을 보고(notes), 누른다(tap)
async function connect(t) {
  const cdp = await t.ctx.newCDPSession(t.page), regs = {};
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => e.registrations.forEach((r) => { regs[r.scopeURL] = r.registrationId; })); await cdp.send('ServiceWorker.enable');
  await t.until(() => regs[t.app], 5000, '서비스 워커 번호');
  const w = () => t.ctx.serviceWorkers().filter((x) => x.url().indexOf(t.app) === 0)[0];
  // 띄운 차례대로 [제목, 소리 없음, 다시 울림]. post = 서비스 워커를 거쳐 간 보내기(POST)의 수
  await w().evaluate(() => { const P = ServiceWorkerRegistration.prototype, o = P.showNotification; self.__shown = []; P.showNotification = function (x, y) { self.__shown.push([x, !!y.silent, !!y.renotify]); return o.apply(this, arguments); }; self.__post = 0; self.addEventListener('fetch', (e) => { if (e.request.method !== 'GET') self.__post++; }); });
  const P = {
    scopes: () => Object.keys(regs), sw: w,
    shown: () => w().evaluate(() => self.__shown),
    notes: () => w().evaluate(async () => (await self.registration.getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag, lang: n.lang, data: n.data }))),
    deliver: async (text) => { const k = (await P.shown()).length; await cdp.send('ServiceWorker.deliverPushMessage', { origin: t.base, registrationId: regs[t.app], data: text }); await t.until(async () => (await P.shown()).length > k, 5000, '서비스 워커가 알림을 띄움'); await t.sleep(150); },
    tap: (tag) => w().evaluate(async (g) => { const n = (await self.registration.getNotifications({ tag: g }))[0], e = new NotificationEvent('notificationclick', { notification: n }); let p; Object.defineProperty(e, 'waitUntil', { value: (x) => { p = x; } }); self.dispatchEvent(e); try { await p; } catch (x) { } }, tag)
  };
  return P;
}
module.exports = { opt, install, connect };
