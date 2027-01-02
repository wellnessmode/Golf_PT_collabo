/* 내셔널짐 PT 수업일지 — 서비스 워커
   범위는 이 폴더(./) 안으로만 잡는다. 같은 주소 아래 다른 앱의 캐시·자료는 건드리지 않는다. */
var VER = '2.3.0';
var CACHE = 'ngpt-v' + VER;
var CORE = [
  './', 'report.html', 'log.html', 'manifest.webmanifest', 'log.webmanifest',
  'css/app.css?v=' + VER, 'css/report.css?v=' + VER,
  'js/alert.js?v=' + VER, 'icons/badge-96.png',
  'js/exdata.js?v=' + VER, 'js/util.js?v=' + VER, 'js/db.js?v=' + VER, 'js/auth.js?v=' + VER, 'js/logic.js?v=' + VER, 'js/icons.js?v=' + VER, 'js/ai.js?v=' + VER,
  'js/rec.js?v=' + VER, 'js/recnative.js?v=' + VER, 'js/keep.js?v=' + VER, 'js/sample.js?v=' + VER, 'js/store.js?v=' + VER, 'js/live.js?v=' + VER, 'js/crm.js?v=' + VER, 'js/count.js?v=' + VER, 'js/look.js?v=' + VER, 'js/mid.js?v=' + VER, 'js/inbox.js?v=' + VER, 'js/media.js?v=' + VER, 'js/views.js?v=' + VER, 'js/app.js?v=' + VER, 'js/report.js?v=' + VER, 'js/log.js?v=' + VER,
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'fonts/ngpt-gothic.woff2', '../config.js'
];

var LATE = 4000;   // 인터넷의 답을 이만큼 기다린다(ms). 그 뒤에는 저장해 둔 것이 있으면 그것으로 연다
var mine = new RegExp('[?]v=' + VER.replace(/[.]/g, '[.]') + '$');

// 저장해도 되는 내용인가. 받는 사이에 서버가 새 판으로 바뀌면 옛 주소에 새 내용이 온다. 그것을 넣으면 온전히 받아 둔 이 판이 깨진다.
// 앱 화면('./')은 이 판의 것(js/app.js?v=VER 를 부른다)만, 화면·글·꾸밈 파일은 거기 적힌 판이 주소의 판과 다르지 않은 것만 넣는다.
function fits(u, t) {
  var v = /[?]v=([\w.]+)$/.exec(u), m;
  if (v) { m = /(?:NG[.]F[.]\w+ ?= ?|--ngpt-ver: ?)['"]([\w.]+)['"]/.exec(t); return !m || m[1] === v[1]; }
  if (/\/$/.test(u)) return t.indexOf('js/app.js?v=' + VER + '"') >= 0;
  m = /js\/\w+[.]js[?]v=([\w.]+)/.exec(t); return !m || m[1] === VER;
}
// 받은 것을 저장한다. 넣지 않았으면 실패로 알린다.
function keep(c, u, res) {
  if (!res || !res.ok || res.type !== 'basic') return Promise.reject(new Error(u));
  if (/[.](png|webmanifest|woff2)$/.test(u)) return c.put(u, res);
  return res.clone().text().then(function (t) { if (!fits(u, t)) throw new Error(u); return c.put(u, res); });
}
function fill(c, u) { return fetch(new Request(u, { cache: 'no-cache' })).then(function (res) { return keep(c, u, res); }); }

self.addEventListener('install', function (e) {
  // 서버로 보내는 것(POST)에는 이 파일이 손대지 않는다. 그런데도 브라우저는 보낼 때마다 먼저 이 파일에 물어보느라,
  // 화면이 닫히는 순간에 보낸 것(녹음 끊김 알림)은 대답을 기다리다 사라진다. 묻지 말고 바로 내보내라고 적어 둔다(이것을 모르는 브라우저는 하던 대로 한다)
  try { if (e.addRoutes) e.waitUntil(Promise.resolve(e.addRoutes({ condition: { requestMethod: 'POST' }, source: 'network' })).catch(function () { })); } catch (x) { }
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // 앱을 여는 데 드는 파일을 다 받아야 설치를 끝낸다. 받다가 끊기면 예전 판이 저장해 둔 것으로 계속 열고, 다음에 열 때 다시 설치한다.
    // 그 밖의 것(그림·회원이 보는 화면)은 못 받아도 된다(refill 이 채운다)
    return Promise.all(CORE.map(function (u) { return fill(c, u).catch(function (x) { if (u === './' || u === '../config.js' || mine.test(u)) throw x; }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    // 이 앱이 만든 예전 캐시만 지운다
    return Promise.all(keys.filter(function (k) { return k.indexOf('ngpt-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// 같은 주소의 다른 앱이 새 버전으로 올라갈 때 이 앱의 캐시까지 지워지는 경우가 있다.
// 그러면 설치 때 넣어 둔 파일이 사라지므로, 화면을 열 때마다 빠진 파일만 다시 채운다(자기 캐시만 읽고 쓴다).
function refill() {
  return caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) {
      return c.match(u).then(function (hit) {
        if (hit) return;
        return fill(c, u).catch(function () { });
      });
    }));
  }).catch(function () { });
}

// 인터넷을 먼저 본다. 답이 없으면(끊김) 저장해 둔 것을, 4초가 지나도록 답이 없으면 똑같은 주소로 저장해 둔 것이 있을 때만 그것을 준다.
var lean = 0;   // 저장해 둔 화면으로 연 시각. 그 화면이 부르는 이 판의 파일은 1분 동안 저장해 둔 것을 바로 준다(파일마다 또 기다리지 않게, 새 판이 섞이지 않게)
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // 받아쓰기·AI 서버 호출은 그대로 통과
  // 화면이 제 파일을 받아 간 뒤(4초 뒤)에 남은 빈 곳만 채운다
  if (req.mode === 'navigate') e.waitUntil(new Promise(function (r) { setTimeout(r, 4000); }).then(refill));
  var page = req.mode === 'navigate', u = req.url.split('#')[0], timer = null;
  function same() { return caches.open(CACHE).then(function (c) { return c.match(u); }).catch(function () { }); }
  function net() {
    var saved = null, p = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        saved = caches.open(CACHE).then(function (c) { return keep(c, u, copy); }).catch(function () { });
      }
      if (!res || res.ok) return res;
      // 인터넷은 되는데 앱을 두는 곳이 오류를 준다(503·404 같은 것): 똑같은 주소로 저장해 둔 것으로 연다. 그것도 없으면 화면은 연결이 없을 때처럼 한다
      return same().then(function (hit) {
        if (hit) { if (page) lean = Date.now(); return hit; }
        if (page && (res.status >= 500 || res.status === 429)) throw new Error(u);
        return res;
      });
    });
    // 늦게 온 답도 저장한다. 다만 30초까지만 붙들고 있는다(답이 없는 연결 때문에 새 판으로 넘어가는 것이 막히지 않게)
    e.waitUntil(Promise.race([p.then(function () { return saved; }, function () { }), new Promise(function (r) { setTimeout(r, 30000); })]));
    return p;
  }
  // 4초가 지났을 때: 똑같은 주소로 저장해 둔 것이 있으면 그것, 없으면 끝까지 기다린다
  function late() {
    return new Promise(function (ok) {
      timer = setTimeout(function () { same().then(function (hit) { if (hit) { if (page) lean = Date.now(); ok(hit); } }); }, LATE);
    });
  }
  if (mine.test(u) && Date.now() - lean < 60000) { e.respondWith(same().then(function (hit) { return hit || net(); })); return; }
  e.respondWith(
    Promise.race([net().then(function (res) { clearTimeout(timer); return res; }), late()]).catch(function () {
      clearTimeout(timer); if (page) lean = Date.now();
      return caches.open(CACHE).then(function (c) {
        // 두 판의 파일이 함께 들어 있을 수 있다: 부른 주소와 똑같은 것을 먼저 찾고, 없을 때만 다른 판을 준다
        return c.match(req.url).then(function (hit) { return hit || c.match(req.url, { ignoreSearch: true }); }).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') return c.match('./').then(function (idx) { return idx || Response.error(); });
          return Response.error();
        });
      });
    })
  );
});

// ---------- 녹음 끊김 알림(js/alert.js) ----------
// 저장 서버가 보낸 것(notification 의 title·body·tag·navigate)을 그대로 띄운다. iOS 18.4 부터는 폰이 이 파일을 거치지 않고 같은 내용을 스스로 띄운다.
// 받은 알림은 반드시 띄운다. 띄우지 않고 넘기면 브라우저가 이 폰의 알림을 끊는다.
// 같은 주소의 피티앤골프 앱은 서비스 워커와 알림 연결이 따로 있어 서로 받지 않는다.

// 누르면 열 주소. 이 앱 안의 것만 연다
function inApp(u) {
  var base = self.registration.scope, x = '';
  try { x = new URL(u || '#rec', base).href; } catch (e) { }
  return x.indexOf(base) === 0 ? x : base + '#rec';
}
function own(tag) { return String(tag || '').indexOf('own-') === 0; }   // 녹음과 상관없는 알림: 대표에게 온 요청
function far(tag) { return String(tag || '').indexOf('far-') === 0; }   // 사파리에서 하는 녹음이 멈췄다는 알림: 그 녹음은 이 앱의 창에 없으므로, 여기가 잘 되고 있다고 치우지 않는다
// 열려 있는 이 앱의 창(회원이 보는 리포트·운동일지 화면과 다른 앱은 뺀다)
function wins() {
  var path = new URL(self.registration.scope).pathname;
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    return l.filter(function (c) { var p = ''; try { p = new URL(c.url).pathname; } catch (e) { } return p === path || p === path + 'index.html'; });
  });
}
// 창마다 지금 녹음 상태를 묻는다: run 수업을 녹음하는 창인가 · fine 화면이 보이고 녹음이 잘 되고 있는가. 폰이 재워 둔 창은 답하지 못하므로 ms 까지만 기다린다
function ask(l, ms) {
  return Promise.all(l.map(function (c) {
    return new Promise(function (ok) {
      var ch = new MessageChannel();
      ch.port1.onmessage = function (m) { ok({ c: c, run: !!(m.data && m.data.run), fine: !!(m.data && m.data.fine) }); };
      setTimeout(function () { ok({ c: c, run: false, fine: false }); }, ms);
      c.postMessage({ ngpt: 'ask' }, [ch.port2]);
    });
  }));
}
function seen(c) { return c.visibilityState === 'visible'; }
function notes(tag) { return tag ? self.registration.getNotifications({ tag: tag }) : Promise.resolve([]); }

self.addEventListener('push', function (e) {
  var d = null, n, kind, title, opt, late = false;
  try { d = e.data.json(); } catch (x) { }
  n = (d && d.notification) || {}; kind = (d && d.kind) || (n.data && n.data.kind) || '';
  title = String(n.title || '녹음을 확인하세요');
  opt = { body: String(n.body || '앱을 열고 “녹음 중” 표시를 확인하세요.'), lang: n.lang || 'ko', data: { kind: kind, url: inApp(n.navigate) } };
  if (n.tag) { opt.tag = String(n.tag); opt.renotify = true; }   // 같은 녹음의 두 번째 알림은 앞의 것을 바꿔 놓으면서 다시 울린다
  if (n.silent === true) { opt.silent = true; opt.renotify = false; }   // 아직 열어 보지 않은 요청 알림에 건수만 더한 것이다
  // 아이폰은 그림을 다 받을 때까지 알림을 띄우지 않으므로 넣지 않는다(앱 아이콘은 저절로 나온다)
  if (!/iPhone|iPad|iPod|Macintosh/.test((self.navigator && self.navigator.userAgent) || '')) { opt.icon = 'icons/icon-192.png'; opt.badge = 'icons/badge-96.png'; if (kind === 'cut') opt.requireInteraction = true; }
  // 보이는 창에만 묻는다. 화면이 꺼졌거나 다른 앱으로 넘어간 때(보통의 경우)는 기다리지 않고 바로 띄운다
  if (kind === 'cnt') e.waitUntil(wins().then(function (l) { l.forEach(function (c) { c.postMessage({ ngpt: 'cnt' }); }); }));   // 대표에게 온 요청: 열어 둔 화면도 바로 새로 그린다
  e.waitUntil(Promise.all([kind === 'test' || own(opt.tag) || far(opt.tag) ? [] : wins().then(function (l) { return ask(l.filter(seen), 700); }), notes(opt.tag)]).then(function (r) {
    // 화면을 보고 있고 녹음도 잘 되고 있으면 늦게 온 알림이다: 소리 없이 띄웠다가 바로 치운다
    late = r[0].some(function (w) { return w.fine; });
    if (late) { opt.silent = true; opt.renotify = opt.requireInteraction = false; }
    // 안드로이드에서 앱이 방금 스스로 띄운 같은 알림이 있으면 소리 없이 바꿔 놓기만 한다(두 번 울리지 않게)
    if (r[1].some(function (o) { return o.data && o.data.local && Date.now() - o.data.at < 15000; })) opt.renotify = false;
  }).catch(function () { }).then(function () { return self.registration.showNotification(title, opt); }).then(function () {
    if (late) return notes(opt.tag).then(function (l) { l.forEach(function (o) { o.close(); }); });
  }));
});

// 누르면 앱으로 간다. 열려 있는 창이 있으면 주소를 다시 열지 않고 화면만 옮기게 한다(다시 열면 녹음이 새로 시작된다). 창이 여럿이면 녹음하던 창, 보이는 창, 그 밖의 창 차례로 고른다
self.addEventListener('notificationclick', function (e) {
  var d = e.notification.data || {}, to = inApp(d.url);
  e.notification.close();
  function rank(w) { return (w.run ? 2 : 0) + (seen(w.c) ? 1 : 0); }
  e.waitUntil(wins().then(function (l) { return l.length > 1 ? ask(l, 500) : l.map(function (c) { return { c: c }; }); }).then(function (l) {
    var c = l.length ? l.sort(function (a, b) { return rank(b) - rank(a); })[0].c : null;
    if (!c) return self.clients.openWindow(to);
    if (own(e.notification.tag) || (far(e.notification.tag) && d.kind !== 'test')) c.postMessage({ ngpt: 'go', to: new URL(to).hash, test: d.kind === 'test' }); else if (d.kind !== 'test') c.postMessage({ ngpt: 'rec' });
    return c.focus().catch(function () { return self.clients.openWindow(to); });
  }));
});

// 브라우저가 알림 연결을 바꾸었다: 새로 만들고, 열려 있는 창이 서버에 다시 적게 한다(열린 창이 없으면 다음에 앱을 열 때 적는다)
self.addEventListener('pushsubscriptionchange', function (e) {
  var o = e.oldSubscription && e.oldSubscription.options, key = o && o.applicationServerKey;
  e.waitUntil((key && !e.newSubscription ? self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }) : Promise.resolve()).catch(function () { }).then(wins).then(function (l) {
    l.forEach(function (c) { c.postMessage({ ngpt: 'sub' }); });
  }));
});
