// 시험용: 서비스 워커가 정말 도는지, 저장한 것이 앱을 껐다 켜도 남는지 본다
self.addEventListener('install', function (e) { e.waitUntil(caches.open('t1').then(function (c) { return c.put('/t/kept.txt', new Response('남아 있음')); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) { if (/\/kept\.txt$/.test(e.request.url)) e.respondWith(caches.match('/t/kept.txt')); });
