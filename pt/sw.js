/* 내셔널짐 PT 수업일지 — 서비스 워커
   범위는 이 폴더(./) 안으로만 잡는다. 같은 주소 아래 다른 앱의 캐시·자료는 건드리지 않는다. */
var VER = '2.0.0';
var CACHE = 'ngpt-v' + VER;
var CORE = [
  './', 'report.html', 'log.html', 'manifest.webmanifest', 'log.webmanifest',
  'css/app.css?v=' + VER, 'css/report.css?v=' + VER,
  'js/exdata.js?v=' + VER, 'js/util.js?v=' + VER, 'js/db.js?v=' + VER, 'js/auth.js?v=' + VER, 'js/logic.js?v=' + VER, 'js/icons.js?v=' + VER, 'js/ai.js?v=' + VER,
  'js/rec.js?v=' + VER, 'js/sample.js?v=' + VER, 'js/store.js?v=' + VER, 'js/live.js?v=' + VER, 'js/crm.js?v=' + VER, 'js/inbox.js?v=' + VER, 'js/media.js?v=' + VER, 'js/views.js?v=' + VER, 'js/app.js?v=' + VER, 'js/report.js?v=' + VER, 'js/log.js?v=' + VER,
  'icons/icon-192.png', 'icons/apple-touch-icon.png', '../config.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // 하나가 실패해도 설치는 끝낸다
    return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: 'no-cache' })).catch(function () { }); }));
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
        return c.add(new Request(u, { cache: 'no-cache' })).catch(function () { });
      });
    }));
  }).catch(function () { });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // 받아쓰기·AI 서버 호출은 그대로 통과
  // 화면이 제 파일을 받아 간 뒤(4초 뒤)에 남은 빈 곳만 채운다
  if (req.mode === 'navigate') e.waitUntil(new Promise(function (r) { setTimeout(r, 4000); }).then(refill));
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { return c.put(req.url, copy); }).catch(function () { });
      }
      return res;
    }).catch(function () {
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
