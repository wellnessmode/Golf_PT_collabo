// 시험용: 서비스 워커가 정말 도는지, 저장한 것이 앱을 껐다 켜도 남는지 본다
self.addEventListener('install', function (e) { e.waitUntil(caches.open('t1').then(function (c) { return c.put('/t/kept.txt', new Response('남아 있음')).then(function () { return c.add('/t/page.html'); }); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  if (/\/kept\.txt$/.test(e.request.url)) e.respondWith(caches.match('/t/kept.txt'));
  else if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(function () { return caches.match('/t/page.html'); }));      // 인터넷이 없으면 저장해 둔 화면(진짜 앱의 pt/sw.js 처럼)
});
