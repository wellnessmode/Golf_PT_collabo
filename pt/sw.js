/* 내셔널짐 PT 수업일지 — 서비스 워커
   범위는 이 폴더(./) 안으로만 잡는다. 같은 주소 아래 다른 앱의 캐시·자료는 건드리지 않는다. */
var VER = '1.0.0';
var CACHE = 'ngpt-v' + VER;
var CORE = [
  './', 'report.html', 'manifest.webmanifest',
  'css/app.css?v=' + VER,
  'js/exdata.js?v=' + VER, 'js/util.js?v=' + VER, 'js/db.js?v=' + VER, 'js/logic.js?v=' + VER, 'js/ai.js?v=' + VER,
  'js/rec.js?v=' + VER, 'js/sample.js?v=' + VER, 'js/store.js?v=' + VER, 'js/views.js?v=' + VER, 'js/app.js?v=' + VER, 'js/report.js?v=' + VER,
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

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // 받아쓰기·AI 서버 호출은 그대로 통과
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { return c.put(req.url, copy); }).catch(function () { });
      }
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) {
        return c.match(req.url, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') return c.match('./').then(function (idx) { return idx || Response.error(); });
          return Response.error();
        });
      });
    })
  );
});
