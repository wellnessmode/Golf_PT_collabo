/* 내셔널짐 PT 수업일지 — 서비스 워커
   범위는 이 폴더(./) 안으로만 잡는다. 같은 주소 아래 다른 앱의 캐시·자료는 건드리지 않는다. */
var VER = '2.1.0';
var CACHE = 'ngpt-v' + VER;
var CORE = [
  './', 'report.html', 'log.html', 'manifest.webmanifest', 'log.webmanifest',
  'css/app.css?v=' + VER, 'css/report.css?v=' + VER,
  'js/exdata.js?v=' + VER, 'js/util.js?v=' + VER, 'js/db.js?v=' + VER, 'js/auth.js?v=' + VER, 'js/logic.js?v=' + VER, 'js/icons.js?v=' + VER, 'js/ai.js?v=' + VER,
  'js/rec.js?v=' + VER, 'js/recnative.js?v=' + VER, 'js/sample.js?v=' + VER, 'js/store.js?v=' + VER, 'js/live.js?v=' + VER, 'js/crm.js?v=' + VER, 'js/inbox.js?v=' + VER, 'js/media.js?v=' + VER, 'js/views.js?v=' + VER, 'js/app.js?v=' + VER, 'js/report.js?v=' + VER, 'js/log.js?v=' + VER,
  'icons/icon-192.png', 'icons/apple-touch-icon.png', '../config.js'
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
  if (/[.](png|webmanifest)$/.test(u)) return c.put(u, res);
  return res.clone().text().then(function (t) { if (!fits(u, t)) throw new Error(u); return c.put(u, res); });
}
function fill(c, u) { return fetch(new Request(u, { cache: 'no-cache' })).then(function (res) { return keep(c, u, res); }); }

self.addEventListener('install', function (e) {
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
      return res;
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
