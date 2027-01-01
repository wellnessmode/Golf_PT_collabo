/* 내셔널짐 PT 수업일지 — 녹음 끊김 알림(NG.Alert)
   웹 앱의 마이크는 화면이 보이지 않으면(홈 화면으로 나감, 다른 앱, 화면 꺼짐) 끊긴다. 앱이 막을 수 없으므로 끊긴 것을 폰과 워치가 알리게 한다.
   · 화면이 사라지는 순간 저장 서버에 알린다(hid). 폰이 앱을 곧 재우므로 앱은 기다릴 수 없고, 서버가 잠깐 기다렸다가 그대로면 이 폰으로 알림을 보낸다.
   · 화면이 보이는 동안에는 10초마다 녹음 상태를 보낸다(beat). 이 신호가 끊겨도 서버가 알아챈다.
   · 소리가 실제로 다시 들어온 뒤에만 이어졌다고 알린다(back). 수업을 끝내거나 녹음을 끄면 그만이라고 알린다(end).
   켜지 않은 폰에서는 요청도 타이머도 없다(아래의 사파리만 빼고). 회원 이름이나 수업 내용은 보내지 않는다. 수업 중에 생긴 실패는 조용히 넘기고 설정 화면에만 적는다.
   설치형 앱(NG.Rec.native)은 화면이 꺼져도 녹음이 이어지고 알림도 스스로 하므로 여기서는 아무것도 하지 않는다.
   요청 알림(own): 대표 계정이 켜 두면, 선생님이 횟수 승인을 요청하거나 받아쓰기·AI의 잔액이 떨어졌을 때 서버가 그 기기로 알린다. 녹음과 상관없어 컴퓨터에서도 켤 수 있다.
   폰의 알림 연결은 하나뿐이라 두 알림이 함께 쓰고, 서버에는 따로 적는다.
   사파리로 연 화면(far): 아이폰은 홈 화면에 추가한 앱에만 알림을 준다. 그런데 화면을 꺼도 녹음이 이어지는 것은 사파리 쪽이라 수업은 사파리에서 한다. 그래서 사파리는 신호만 보내고,
   신호가 멎으면 서버가 같은 계정으로 알림을 켜 둔 홈 화면 앱으로 알린다. 화면이 꺼져 있어도 녹음하는 동안에는 폰이 사파리를 대개 재우지 않으므로 신호를 계속 보낸다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {}, KEY = 'ngpt_alert';
  var BEAT = 10000;              // 화면이 보이는 동안 녹음 상태를 보내는 간격
  var TICK = 1000, FAST = 300;   // 살피는 간격. 끊긴 녹음이 다시 이어지는지 볼 때는 더 자주 본다
  var FLOW = 500;                // 소리가 이만큼 이어서 들어와야 다시 녹음된다고 본다
  var BAD = 8000;                // 화면은 보이는데 녹음이 이만큼 멈춰 있으면 알린다(전화, 마이크 빠짐, 화면을 눌러야 이어지는 때)
  var LOCAL = 5000;              // 안드로이드: 화면이 사라지고 이만큼 지나면 앱이 먼저 띄운다(서버의 알림은 그 뒤에 온다)
  var LATE = 31000;              // 돌아온 뒤 알림을 한 번 더 치울 때까지. 늦게 온 알림이 있고, 아이폰은 뜬 지 30초가 안 된 알림을 앱이 치우지 못한다
  var FIN = 4000;                // 녹음이 끝났다고 알린 뒤, 서버가 들었는지 확인할 때까지
  var AGAIN = 3000, TELL = 8;    // 그 답을 듣지 못했으면 이만큼 뒤에 이 횟수까지 다시 말한다(서버는 신호가 25초 없으면 끊긴 것으로 본다)
  var WAIT = 9000;               // 서버의 답을 기다리는 한도(BEAT 보다 짧게: 신호가 겹치지 않는다)
  var REST = 120000;             // 사파리: 알림을 받을 폰이 하나도 없으면 이만큼마다 한 번만 보낸다(그사이에 켰는지 본다)
  var DEAD = 25000;              // 서버는 신호가 이만큼 없으면 녹음이 멈춘 것 같다고 알린다(서버의 LIVE_BEAT_MS)
  var LONG = 60000;              // 사파리: 화면이 꺼지고 이만큼 지나서도 신호가 나가면, 꺼진 화면에서 신호가 나가는 폰이다. 그 뒤에 끊긴 것은 인터넷 탓이다
  var LULL = 22000;              // 사파리: 신호가 이만큼 만에 다시 닿았으면 이어지고 있다고 따로 말한다(back). 그사이 끊겼다고 알렸으면 서버가 그 말을 전한다
  // 서버가 보내는 알림과 같은 글(서버: worker/golf-pt-storage-worker.js). 안드로이드가 스스로 띄울 때와 알림을 치울 때 쓴다
  var CUT = ['녹음이 멈췄습니다', '앱을 열고 “녹음 중” 표시를 확인하세요. 마이크 허용을 물으면 허용을 누르세요.'], LOST = '녹음 신호가 끊겼습니다';

  // ---------- 이 폰의 설정 ----------
  // 요청 알림: own 켬, noc 첫 화면의 권유를 더 보이지 않음, olast·oredo = last·redo 와 같은 뜻.
  // { on 켬, dev 이 폰을 가리키는 무작위 번호, no 오늘 화면의 권유를 더 보이지 않음, nof 사파리에서 그 안내를 더 보이지 않음,
  //   dn·dnAt 사파리에서 녹음은 되는데 꺼진 화면의 신호가 나가지 않아 헛알림이 잇따라 간 수와 마지막 때,
  //   run 알리고 있던 녹음(앱이 꺼졌다 켜졌을 때 그만이라고 알리려고), fin 끝났다고 알렸지만 서버의 답을 아직 듣지 못한 녹음, last 서버가 알려 준 마지막 알림의 결과, redo 그 결과를 보고 연결을 새로 만들었던 때 }
  function read() { try { var o = JSON.parse(g.localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  var st = read();
  // 바꾸는 칸만 고쳐 쓴다(다른 창이 그사이 적어 둔 칸을 덮지 않게)
  function put(o) { st = Object.assign({}, st, read(), o); try { g.localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }
  function rnd(n) {
    var a = new Uint8Array(n), s = '', i;
    try { g.crypto.getRandomValues(a); } catch (e) { for (i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    for (i = 0; i < n; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16);
    return s;
  }
  function dev() { if (!/^[A-Za-z0-9_-]{16,64}$/.test(st.dev || '')) put({ dev: rnd(16) }); return st.dev; }

  // ---------- 이 폰에서 켤 수 있는가 ----------
  function nat() { return !!(NG.Rec && NG.Rec.native); }
  function perm() { try { return g.Notification ? String(g.Notification.permission || '') : ''; } catch (e) { return ''; } }
  function ua() { return String((g.navigator && navigator.userAgent) || ''); }
  function phone() {
    var u = ua(), touch = Number(g.navigator && navigator.maxTouchPoints) || 0;
    if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && touch > 1)) return 'ios';
    return /Android/.test(u) || (/Linux/.test(u) && touch > 0) ? 'android' : '';   // 안드로이드 태블릿의 크롬은 컴퓨터(Linux)라고 말하기도 한다
  }
  // 홈 화면 아이콘으로 연 앱인가(아이폰은 여기서만 알림을 받을 수 있다)
  function alone() { try { return navigator.standalone === true || !!(g.matchMedia && g.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; } }
  function iosOld() { var m = /Version\/(\d+)\.(\d+)/.exec(ua()) || /OS (\d+)[_.](\d+)/.exec(ua()); return !!m && (+m[1] < 16 || (+m[1] === 16 && +m[2] < 4)); }
  // 저장 서버에 알림 길이 있는가(1) 없는가(0) 아직 모르는가(-1)
  function srv() { var AI = NG.AI; try { return AI.pushV() ? 1 : AI.caps().at ? 0 : -1; } catch (e) { return 0; } }
  // 요청 알림을 보낼 줄 아는 서버인가. 횟수 승인 길(/pt-count)과 함께 생겼다
  function osrv() { var AI = NG.AI; try { return !AI.countV() ? AI.caps().at ? 0 : -1 : srv(); } catch (e) { return 0; } }
  function boss() { return !!(NG.Auth && NG.Auth.isAdmin && NG.Auth.isAdmin()); }
  // 이 화면(아이폰의 사파리)의 녹음을 서버가 지켜보다가 다른 앱으로 알릴 수 있는가. 서버의 알림 길이 2판부터 안다. 아직 모르면 된다고 보고 보낸다(모르는 서버는 등록되지 않은 폰의 신호로 보고 흘려듣는다)
  function farSrv() { var AI = NG.AI; try { return (AI.pushV() || (AI.caps().at ? 0 : 2)) > 1; } catch (e) { return false; } }
  function far() { return phone() === 'ios' && !alone() && !nat() && farSrv(); }
  // [상태, 까닭]. 상태: ok | install(아이폰: 홈 화면에 추가한 앱에서만) | old(iOS 16.4 전) | denied(알림을 막아 둠) | no. 까닭은 설정 화면의 글에만 쓴다. own = 요청 알림
  function look(own) {
    var os = phone(), s = own ? osrv() : srv();
    if (nat()) return ['no', 'native'];
    if (!os && !own) return ['no', 'pc'];             // 컴퓨터는 창이 가려져도 마이크가 끊기지 않는다: 켜 두면 녹음이 잘 되고 있는데 멈췄다고 알리게 된다
    if (s < 1) return ['no', s ? 'ask' : 'server'];
    if (NG.ui && NG.ui.inapp) return ['no', 'inapp'];
    if (os === 'ios' && !alone()) return iosOld() ? ['old'] : ['install'];
    if (!(g.navigator && 'serviceWorker' in navigator) || !g.PushManager || !g.Notification) return os === 'ios' ? ['old'] : ['no', 'browser'];
    return perm() === 'denied' ? ['denied'] : ['ok'];
  }
  function can(own) { return look(own)[0]; }
  // 켜 둔 폰인가. 폰의 허용이 처음 상태로 돌아갔으면(앱을 다시 설치한 때 등) 꺼진 것으로 보고 다시 켜게 한다
  function set(own) { return !!(own ? st.own : st.on) && perm() !== 'default'; }
  // 지금 이 폰에서 알림이 돌고 있는가. 폰이 알림을 막았거나 서버에 이 기능이 없으면 켜 두었어도 아무것도 보내지 않는다
  function live(own) { return !!(own ? st.own : st.on) && !nat() && perm() === 'granted' && (own ? osrv() : srv()) !== 0; }

  // ---------- 저장 서버와 주고받기 ----------
  // 본문은 JSON 글이고 머리말을 붙이지 않는다(text/plain). 그래야 화면이 사라지는 순간에도 미리 묻는 일(preflight) 없이 한 번에 나간다
  function url() { var c = g.APP_CONFIG || {}, b = String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); return /^https:\/\//.test(b) ? b + '/pt-push' : ''; }
  function tok() { return NG.Auth && NG.Auth.token ? NG.Auth.token() : ''; }
  function text(op, o) { return JSON.stringify(Object.assign({ op: op, t: tok(), dev: dev(), far: far() ? 1 : undefined }, o)); }
  // 답을 기다리는 것. 언제나 { st: 상태 번호(답이 없으면 0), j: 답 } 을 돌려준다
  async function ask(op, o) {
    var u = url(), ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm, r, j = null;
    if (!u || !tok()) return { st: 0, j: {} };
    tm = setTimeout(function () { if (ctl) ctl.abort(); }, WAIT);
    try {
      r = await g.fetch(u, { method: 'POST', body: text(op, o), credentials: 'omit', cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      try { j = await r.json(); } catch (e) { }
      return { st: r.status, j: j || {} };
    } catch (e) { return { st: 0, j: {} }; }
    finally { clearTimeout(tm); }
  }
  // 맡겨 두고 떠나는 것: 앱이 바로 멈춰도 브라우저가 이어서 보낸다
  function say(op, o) {
    var u = url(), b, sent = false;
    if (!u || !tok()) return;
    b = text(op, o);
    try { sent = navigator.sendBeacon(u, b) === true; } catch (e) { }
    if (!sent) { try { g.fetch(u, { method: 'POST', body: b, keepalive: true, credentials: 'omit', cache: 'no-store' }).catch(function () { }); } catch (e) { } }
  }

  // ---------- 서비스 워커와 알림 연결 ----------
  // 이 앱의 서비스 워커(범위가 이 폴더인 것)만 쓴다. 같은 주소에 피티앤골프 앱의 것이 따로 있어서, 그것이 잡힐 수 있는 navigator.serviceWorker.ready 는 쓰지 않는다
  function here() { return new URL('./', g.location.href.split('#')[0]).href; }
  async function mine() {
    var reg = NG.ui && NG.ui.swReg;
    if (!reg) { try { reg = await navigator.serviceWorker.getRegistration(here()); } catch (e) { reg = null; } }
    return reg && reg.scope === here() ? reg : null;
  }
  // 알림을 연결하려면 서비스 워커가 다 켜져 있어야 한다. 처음 연 폰에서는 아직 받는 중일 수 있어 기다린다
  async function worker() {
    var reg = await mine(), w;
    if (!reg) reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
    if (reg.scope !== here()) return null;
    w = reg.active ? null : reg.installing || reg.waiting;
    if (w) await new Promise(function (ok) {
      function see() { if (w.state === 'activated' || w.state === 'redundant') ok(); }
      w.addEventListener('statechange', see); see(); setTimeout(ok, 20000);
    });
    return reg.active ? reg : null;
  }
  function bytes(k) {
    var b = g.atob(String(k).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function same(a, b) { a = new Uint8Array(a); return a.length === b.length && b.every(function (x, i) { return x === a[i]; }); }
  // 이 폰의 알림 연결을 돌려준다: { sub, made 방금 만들었는가 }. 없으면 만들고, 서버의 열쇠가 바뀌었거나 anew 면 새로 만든다
  async function connect(reg, key, anew) {
    var sub = await reg.pushManager.getSubscription(), old = sub && sub.options && sub.options.applicationServerKey;
    if (sub && !anew && (!old || same(old, key))) return { sub: sub };
    if (sub) { try { await sub.unsubscribe(); } catch (e) { } }
    return { sub: await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), made: true };
  }
  // 서버에 이 폰을 적는다. jobs = 적을 알림들(0 녹음 끊김, 1 요청). 연결을 새로 만들면 앞의 것은 쓸 수 없으므로 켜 둔 것을 늘 함께 적는다.
  // 결과는 알림마다 하나씩 [녹음 끊김, 요청]: ok | perm 폰이 막음 | sw·sub 폰에서 연결을 만들지 못함 | net 인터넷 | login 로그인 풀림 | server 서버가 보낼 수 없음
  function bad(a) { return a.st === 401 ? 'login' : a.st >= 400 && a.st !== 429 && (a.st < 500 || a.st === 501) ? 'server' : 'net'; }
  async function enrol(k, jobs) {
    var me = tok(), reg = null, r = [], c, a, l, i, n, own, again;
    function all(h) { return jobs.reduce(function (o, x) { o[x] = h; return o; }, []); }
    if (perm() !== 'granted') return all('perm');
    k = k ? await k : { st: 0 };
    if (k.st !== 200) k = await ask('key');
    if (k.st !== 200 || !k.j.key) return all(bad(k));
    try { reg = await worker(); } catch (e) { }
    if (!reg) return all('sw');
    for (i = 0; i < 2; i++) {
      try { c = await connect(reg, bytes(k.j.key), i); c.j = c.sub.toJSON(); } catch (e) { return all('sub'); }
      again = false;
      for (n = 0; n < jobs.length; n++) {
        own = jobs[n];
        a = await ask('sub', { own: own || undefined, sub: { endpoint: c.j.endpoint, keys: c.j.keys }, app: g.location.origin + g.location.pathname, os: phone() || 'pc' });
        r[own] = a.st === 200 ? 'ok' : bad(a); if (a.st !== 200) continue;
        l = a.j.last || null; put(own ? { olast: l } : { last: l });
        // 마지막 알림을 폰 회사의 알림 서버가 거절했다(이 연결은 끝났거나 이 서버의 것이 아니다). 같은 연결을 또 적으면 다음 알림도 오지 않으므로 새로 만들어 적는다. 거절 한 번에 한 번만
        if (c.made || !l || [401, 403, 404, 410].indexOf(Number(l.st)) < 0 || (own ? st.oredo : st.redo) === l.at) continue;
        put(own ? { oredo: l.at } : { redo: l.at }); again = true;
      }
      if (!again) break;
    }
    if (r[0] === 'ok') known = me;
    return r;
  }
  // 로그인을 거절당했다: 정말 풀렸을 수도, 서버를 알림을 모르는 옛 것으로 되돌렸을 수도 있다. 서버에 무엇을 할 수 있는지 다시 물어 앞의 말이 맞는지 본다(words 가 고른다)
  function ail(h, own) {
    var was = own ? ohealth : health; if (own) ohealth = h; else health = h; draw();
    if (h === 'login' && was !== h) { try { NG.AI.capsLoad(true).then(draw, function () { }); } catch (e) { } }
  }
  // 앱을 열 때마다, 그리고 서버가 이 폰을 잊었다고 할 때 다시 적는다(브라우저가 알림 연결을 말없이 바꾸거나 지우는 일이 있다)
  var known = '', health = '', ohealth = '', syncP = null, syncAt = 0;   // known = 이 폰을 서버에 적을 때 쓴 로그인
  function sync() {
    if (syncP) return syncP;
    if (nat() || !(st.on || st.own) || !tok() || srv() === 0) return Promise.resolve();
    syncAt = Date.now();
    syncP = (async function () {
      var jobs = st.on ? [0] : [];
      if (st.own && !boss()) await ownGone();   // 대표가 잠깐 로그인해 켜 두었던 다른 선생님의 폰
      else if (st.own) { if (osrv() < 0) { try { await NG.AI.capsLoad(false); } catch (e) { } } if (osrv() === 1) jobs.push(1); }
      return jobs.length ? enrol(null, jobs) : [];
    })().catch(function () { return [st.on ? 'sub' : '', st.own ? 'sub' : '']; }).then(function (r) { syncP = null; if (r[0]) ail(r[0]); if (r[1]) ail(r[1], 1); });
    return syncP;
  }
  // 폰의 알림 연결을 없앤다. 다른 알림이 아직 쓰고 있으면 둔다
  async function cutSub() {
    if (st.on || st.own) return;
    try { var reg = await mine(), sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { }
  }
  async function ownGone() {
    var a = await ask('unsub', { own: 1 }); if (a.st !== 200) return;
    ohealth = ''; put({ own: 0, noc: 0, olast: null }); await cutSub();
  }

  // 사파리: 이 계정으로 알림을 켜 둔 폰이 몇 대인지 묻는다. n null 아직 모름, last 그 폰들에 마지막으로 보낸 알림의 결과, h 묻지 못한 까닭. 1분에 한 번까지(now 면 바로). 켜 둔 폰이 없으면, 켜고 돌아왔을 수 있어 바로 다시 묻는다
  var fars = { n: null, last: null, h: '', at: 0 }, farP = null;
  function farAsk(now) {
    if (farP) return farP;
    if (!far() || !tok() || (!now && Date.now() - fars.at < (fars.n ? 60000 : 3000))) return Promise.resolve();
    fars.at = Date.now();
    farP = ask('far').then(function (a) {
      farP = null; farBad(a.st === 200 ? '' : bad(a));
      if (!fars.h) { fars.n = Number(a.j.n) || 0; fars.last = a.j.last || null; if (run) run.none = !fars.n; }
      draw();
    });
    return farP;
  }

  // 서버가 사파리의 신호를 거절하면(로그인이 풀림, 서버를 옛 것으로 되돌림) 켜져 있다고 말하지 않는다. 인터넷이 잠깐 끊긴 것은 화면을 바꾸지 않는다. 로그인을 거절당했을 때 다시 묻는 까닭은 ail 과 같다
  function farBad(h) {
    if (fars.h === h) return;
    fars.h = h; draw(); if (h === 'login') { try { NG.AI.capsLoad(true).then(draw, function () { }); } catch (e) { } }
  }
  function farNo() { return fars.h === 'login' || fars.h === 'server'; }

  // ---------- 녹음 한 번(run) ----------
  // far 사파리의 녹음, none 알림을 받을 폰이 없음, heard 서버가 신호를 받았다고 답한 마지막 때, dy·dx 꺼진 화면에서 닿은·닿지 않은 신호의 수
  // out 화면이 꺼진 때, got 무엇이든 서버의 답이 온 마지막 때, miss 그 뒤로 꺼진 화면에서 답이 오지 않은 신호의 수, lit 헛알림이 갔을 법한 채로 화면이 켜진 때
  // doubt 이번에 꺼진 동안 답이 끊기면 폰 탓일 수 있음, pr 쉬는 동안 마지막으로 물어본 때, pn 꺼진 화면에서 잇따라 답이 온 수
  // { id, n 몇 번째 끊김, q 서버가 지켜본다고 답한 신호의 수, open 아직 이어지지 않은 끊김, hid 화면이 사라짐, ok 지금 소리가 들어옴, good·bad 그렇게 된 때, told 화면이 보이는 채 멈춘 것을 알림, due 이어졌다고 알릴 끊김(-1 없음, 0 신호만 끊겼던 것), eye 화면을 꺼도 녹음이 이어지는 폰이라 알리지 않고 지켜보는 중 … }
  var run = null;
  function hidden() { return document.visibilityState === 'hidden'; }
  // 지금 정말 녹음되고 있는가: 켜져 있고, 화면을 눌러야 이어지는 상태가 아니고, 방금 사이에 녹음 공백이 늘지 않았다.
  // 공백(Rec.gapMs)은 입력이 꺼지거나 끝났거나 녹음기가 돌지 않는 동안 실제 시간만큼 는다.
  // 화면이 돌아올 때는 여러 신호가 거의 한꺼번에 와서 잴 사이가 없다: 그때는 앞서 본 대로 둔다
  function sound(now) {
    var R = NG.Rec, r = run, on = !!R.isOn(), gap, was = r.ok;
    if (now - r.at >= 100) { gap = on ? Number(R.gapMs()) || 0 : 0; was = gap - r.gap <= (now - r.at) / 2; r.at = now; r.gap = gap; }
    return on && !R.needTap() && was;
  }
  // 끊겼다고 알린다
  function cut(why) {
    var r = run; r.n++; r.open = r.n; r.due = -1; say('hid', { run: r.id, n: r.n, why: why });
    clearTimeout(r.lt); if (hidden() && phone() === 'android') r.lt = setTimeout(function () { local(r); }, LOCAL);
  }
  function lit() { return !!(NG.darkOk && NG.darkOk()); }
  // 서버에 이 녹음을 그만 지켜보라고 한다. 그 뒤의 일은 새 이름으로 알린다
  function hush(r) { var id = r.id; say('end', { run: id }); r.id = rnd(8); r.n = r.q = r.open = 0; r.due = -1; put({ run: r.id }); sweep(id); }
  // 화면이 사라졌다. 무엇보다 먼저 알린다: 아이폰은 잠기는 순간부터 몇 초 안에 앱을 재운다.
  // 화면을 꺼도 녹음이 이어지는 것을 앞선 수업에서 본 폰(NG.darkOk)이면 멈췄다고 하지 않고 앱이 소리를 지켜본다. 숨은 화면의 시계는 느려져 10초마다 신호를 보낼 수 없으므로 서버는 쉬게 한다.
  // 그런 폰도 앱이 닫히거나 폰이 앱을 재우면(ev) 알린다
  // 사파리의 녹음(far)은 화면이 꺼져도 멈췄다고 하지 않고 신호를 이어서 보낸다: 폰이 사파리를 멈추거나 닫으면 신호가 멎어 서버가 알아챈다. 꺼진 화면에서는 신호가 나가지 않는 폰이면(deaf) 서버를 쉬게 한다
  function left(ev) {
    var r = run; if (!r || (r.hid && !(ev && r.eye))) return;
    if (!r.hid) { r.out = Date.now(); r.lit = r.pn = 0; r.doubt = r.out - r.got < LULL; }   // 꺼지기 전부터 답이 없었으면 인터넷 탓이다
    r.hid = true; r.eye = !ev && (r.far || lit());
    if (!r.eye) cut('hide'); else if (!r.open && (!r.far || deaf())) hush(r);
  }
  // 녹음은 이어지는데 꺼진 화면에서 신호가 나가지 않는 폰이다. 그대로 보내면 화면을 끌 때마다 헛알림이 간다: 잇따라 두 번 그랬으면 꺼진 동안 서버를 쉬게 하고 물어만 본다(probe). 이레 뒤에는 잊고 다시 보내 본다
  function dull() { return Date.now() - st.dnAt < 7 * 86400000 ? st.dn : 0; }
  function deaf() { return dull() > 1; }
  function mark(n) { var was = deaf(); put({ dn: n, dnAt: Date.now() }); if (was !== deaf()) draw(); }   // 수업 화면의 줄이 이것을 말한다
  // 소리는 이어지는데 화면이 꺼질 무렵부터 신호마다 답이 없다: 서버는 멈춘 것 같다고 알렸을 것이고, 그것은 헛알림이다
  function falsely(r, now) { return r.doubt && !r.none && r.miss && now - r.got > DEAD && r.good && now - r.good > DEAD; }
  // 신호나 물음의 답이 왔거나(on) 오지 않았다. dark = 꺼진 화면에서 보냈고 아직 꺼져 있다. 서버가 거절했어도 폰의 신호는 나간 것이다
  function reply(r, on, dark) {
    var now = Date.now();
    if (!on) { if (dark) { r.dx++; r.miss++; r.pn = 0; } return; }
    // 화면이 켜지자 바로 답이 왔거나(오지 않으면 인터넷이 끊긴 것이다), 꺼진 채로 다시 왔다(온 알림이 화면을 잠깐 켜면 그사이에 나가기도 한다)
    if (r.lit ? now - r.lit < 15000 : dark && !deaf() && falsely(r, now)) mark(dull() + 1);
    r.lit = r.miss = 0; r.got = now;
    if (!dark) return;
    r.dy++;
    if (++r.pn > 2 && now - r.out >= LONG) { r.doubt = false; if (st.dn) mark(0); }   // 알림이 켠 화면에서는 두 번까지만 나간다
  }
  // 쉬는 동안: 서버가 지켜보기 시작하지 않는 물음을 1분에 한 번 보낸다. 화면이 꺼진 채로 답이 오면 10초마다 더 물어, 세 번 잇따라 오면 다시 지켜보게 한다. 어쩌다 한 번만 나가는 폰은 그대로 쉰다
  function probe(r, now) {
    r.pr = now;
    ask('far').then(function (a) {
      if (run !== r || !r.hid || !hidden()) return;
      if (a.st) r.heard = Date.now();
      reply(r, a.st, true);
    });
  }
  // 안드로이드는 숨은 화면도 한동안 돈다: 인터넷이 없어도 앱이 스스로 띄운다. 뒤에 오는 서버의 알림은 tag 가 같아 이것을 바꿔 놓기만 한다(sw.js)
  function local(r) {
    if (run !== r || !r.open || !hidden() || !NG.Rec.isOn()) return;
    mine().then(function (reg) {
      if (reg && run === r && r.open && hidden()) return reg.showNotification(CUT[0], { body: CUT[1], tag: 'rec-' + r.id, renotify: true, requireInteraction: true, lang: 'ko', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', data: { kind: 'cut', local: true, at: Date.now(), url: '#rec' } });
    }).catch(function () { });
  }
  // 이 녹음의 알림을 치운다: 지금, 그리고 늦게 오는 것까지 한 번 더. 시험 알림과 다른 앱의 알림은 두고, 그사이 다시 끊겼으면 치우지 않는다
  function sweep(id) {
    if (far()) return;   // 알림은 다른 앱에 뜬다
    function go() {
      var open = !!(run && run.open); if (open && run.id === id) return;
      mine().then(function (reg) { return reg ? reg.getNotifications() : []; }).then(function (l) {
        l.forEach(function (x) { if (x.tag === 'rec-' + id || (!x.tag && !open && (x.title === CUT[0] || x.title === LOST))) x.close(); });
      }).catch(function () { });
    }
    go(); setTimeout(go, LATE);
  }
  // 다시 이어졌다고 알린다. 막 돌아온 폰은 인터넷이 아직 붙지 않았을 수 있어 몇 번 더 해 본다(그 뒤로는 10초마다 가는 신호가 같은 것을 알린다. 사파리는 이 말이 닿아야 서버가 이어지고 있다고 알리므로 닿을 때까지 한다)
  function tellBack(r) {
    var n = r.due; r.dueAt = Date.now() + WAIT + 1000; r.tries++;
    ask('back', { run: r.id, n: n }).then(function (a) {
      if (run !== r || r.due !== n) return;
      if (a.st === 200) r.heard = Date.now();
      if (a.st !== 200 && bad(a) === 'net' && (r.far || r.tries < 5)) r.dueAt = Date.now() + (r.tries < 5 ? 3000 : BEAT); else r.due = -1;
      if (r.hid && r.due < 0) step();   // 꺼진 화면에서는 신호가 나가는 사이가 짧을 수 있다: 다음에 할 말을 바로 잇는다
    });
  }
  function beat(r, now) {
    var ok = !r.open, n = r.n, dark = r.hid, id = r.id;   // 막 끊긴 소리는 8초가 지나 끊겼다고 말한 뒤부터 끊긴 채라고 한다: 그 전에 말하면 서버가 끊겼다는 말을 놓친 줄 안다
    if (r.busy) return;
    r.busy = true; r.beatAt = now;
    ask('beat', { run: id, q: r.q + 1, n: n, st: ok ? 'rec' : 'mute' }).then(function (a) {
      var h = a.st === 200 ? 'ok' : bad(a);
      r.busy = false;
      if (run !== r) return;
      reply(r, a.st, dark && r.hid);
      if (h === 'ok') {
        if (r.id === id && a.j.sub !== false) r.q++;   // 서버는 1번 신호에서 이 녹음을 적어 둔다: 지켜본다는 답을 들을 때까지 1번으로 보낸다
        if (r.far && !r.none && Date.now() - r.heard > LULL) { r.due = r.n; r.dueAt = r.tries = 0; }
        if (!r.far && ok && r.due <= n) r.due = -1;
        r.heard = Date.now();
      }
      if (r.far) { if (h === 'ok' && !!a.j.sub === r.none) { r.none = !r.none; farAsk(1); } farBad(h === 'ok' ? '' : h); if (r.hid && r.due >= 0) step(); return; }
      if (h === 'ok' && a.j.sub === false) { if (Date.now() - syncAt > 60000) sync(); }   // 서버가 이 폰을 잊었다
      else if (h !== 'net' && h !== health && !/^(perm|sw|sub)$/.test(health)) ail(h);
    });
  }
  function step() {
    var r = run, now = Date.now(); if (!r) return;
    if (hidden()) { left(); if (!r.eye) return; }   // 화면이 사라진 것을 알림 없이 놓쳤을 때를 위해
    if (now - r.at > DEAD) r.doubt = false;   // 앱의 시계가 서버가 기다려 주는 것보다 오래 서 있었다: 폰이 앱을 재웠으니 그때의 알림은 맞는 알림이다
    r.ok = sound(now);
    if (r.hid && !hidden()) { if (falsely(r, now)) { r.lit = now; r.beatAt = 0; } r.hid = r.eye = r.told = false; r.good = r.bad = 0; clearTimeout(r.lt); }
    if (r.ok) { r.bad = 0; if (!r.good) r.good = now; } else { r.good = 0; if (!r.bad) r.bad = now; }
    if (r.open && r.ok && now - r.good >= FLOW) { r.told = false; if (r.eye && (!r.far || deaf())) hush(r); else { r.due = r.open; r.open = r.dueAt = r.tries = 0; sweep(r.id); } }
    if (!r.ok && !r.told && now - r.bad >= BAD) { r.told = true; cut('mute'); }
    if (r.due >= 0 && r.ok && !r.open && now >= r.dueAt) tellBack(r);
    if (r.eye && (!r.far || deaf())) {
      if (!r.far) return;
      if (r.q && r.due < 0 && !r.open) hush(r);   // 꺼진 채로 그런 폰인 줄 알았다: 이어지고 있다는 말을 마치고 서버를 쉬게 한다
      if (now - r.out >= LONG && now - r.pr >= (r.pn ? BEAT : 60000)) probe(r, now);
      return;
    }
    if (now - r.beatAt >= (r.none ? REST : BEAT) && !(r.open && r.ok)) beat(r, now);   // 막 돌아온 소리는 이어졌다는 말이 먼저 간다
  }
  function tick() { var r = run; if (!r) return; try { step(); } catch (e) { } r.tt = setTimeout(tick, r.open && !r.hid ? FAST : TICK); }
  function begin() {
    if (!live() && !far()) return;
    if (run || st.run) end();
    var now = Date.now();
    run = { far: !live(), none: fars.n === 0, heard: now, got: now, out: 0, miss: 0, lit: 0, doubt: false, pr: 0, pn: 0, dy: 0, dx: 0, id: rnd(8), n: 0, q: 0, open: 0, hid: false, eye: false, ok: true, good: 0, bad: 0, told: false, due: -1, dueAt: 0, tries: 0, beatAt: 0, busy: false, at: now, gap: Number(NG.Rec.gapMs()) || 0 };
    put({ run: run.id });
    if (!run.far && known !== tok()) sync();   // 앱을 연 뒤에 로그인했거나, 열 때 인터넷이 없었다
    tick();
  }
  // 녹음을 끝냈거나 껐다. 앱이 꺼졌다 켜져서 이 창에는 녹음이 없어도, 알리고 있던 녹음이 적혀 있으면 그만이라고 알린다
  function end() {
    var r = run, id = r ? r.id : st.run;
    run = null; if (r) { clearTimeout(r.lt); clearTimeout(r.tt); }
    if (!id) return;
    if (read().run === id) put({ run: '' });
    if (nat() || !(st.on || far())) return;
    tells = TELL; put({ fin: id }); say('end', { run: id }); sweep(id); setTimeout(tellEnd, FIN);
  }
  // 끝났다는 말이 서버에 닿았는지 확인한다: 인터넷이 잠깐 없을 때 마친 수업을 서버가 모르면 “녹음 신호가 끊겼습니다”라고 알린다.
  // 답을 듣지 못했으면 3초마다 몇 번 더, 그래도 안 되면 인터넷이 돌아왔을 때, 화면이 다시 보일 때, 앱을 다시 열었을 때 또 말한다.
  // 와이파이는 잡혔는데 인터넷이 안 되는 곳에서는 폰이 돌아온 때를 알려 주지 않아서 스스로도 다시 말한다
  var telling = false, tells = 0;
  function tellEnd() {
    var id = st.fin; if (!id || telling || !(live() || far())) return;
    telling = true;
    ask('end', { run: id }).then(function (a) {
      telling = false; if (st.fin !== id) return;
      if (a.st === 200 || bad(a) !== 'net') put({ fin: '' });
      else if (tells > 0) { tells--; setTimeout(tellEnd, AGAIN); }
    });
  }

  // ---------- 켜기·끄기·시험 ----------
  var MSG = {
    denied: '폰이 이 앱의 알림을 막고 있습니다. 설정 화면의 “녹음 끊김 알림”에 푸는 방법이 있습니다.', skip: '알림을 허용하지 않아 켜지 않았습니다. 다시 누르면 한 번 더 묻습니다.',
    net: '저장 서버에 연결하지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.', login: '로그인이 풀렸습니다. 앱을 닫았다 다시 열어 로그인한 뒤 켜 주세요.', server: '저장 서버가 지금은 알림을 보낼 수 없습니다.',
    sw: '알림을 켤 준비가 덜 되었습니다. 앱을 닫았다 다시 열고 눌러 주세요.', sub: '이 폰이 알림 연결을 만들지 못했습니다. 앱을 닫았다 다시 열고 눌러 주세요.', cannot: '이 화면에서는 알림을 켤 수 없습니다.',
    lesson: '수업 중에는 시험하지 않습니다. 수업을 마친 뒤 눌러 주세요.', none: '알림을 켜 둔 앱이 없습니다. 아래 순서대로 켠 뒤 다시 눌러 주세요.'
  };
  function no(k, own) { return { ok: false, msg: own && k === 'denied' ? '이 기기가 알림을 막고 있습니다. ' + unblock() : MSG[k] || MSG.cannot }; }
  function askPerm() {
    return new Promise(function (ok) {
      var p = null; try { p = g.Notification.requestPermission(ok); } catch (e) { ok(perm()); }
      if (p && p.then) p.then(ok, function () { ok(perm()); });
    });
  }
  var CAME = '시험 알림이 왔습니다.', busy = null, trial = ['', ''], trying = 0, just = false;   // trial = 시험 알림이 어떻게 되었는지 화면에 적는 글(녹음 끊김, 요청), just = 요청 알림을 첫 화면에서 방금 켰다
  // 버튼을 누른 그 자리에서 바로 부른다. 묻기 전에 기다리는 일이 있으면 아이폰은 허용을 묻지 않는다. 결과: { ok, msg }
  function on(own) {
    var p, k, c = can(own);
    if (busy) return busy;
    if (c !== 'ok') return Promise.resolve(no(c === 'denied' ? 'denied' : 'cannot', own));
    if (!tok() || (own && !boss())) return Promise.resolve(no('login'));
    p = askPerm(); k = ask('key');
    busy = p.then(function (v) {
      return v !== 'granted' ? v === 'denied' ? 'denied' : 'skip' : enrol(k, (own ? st.on : st.own && boss() && osrv() === 1) ? [0, 1] : [own ? 1 : 0]).then(function (r) { return r[own ? 1 : 0]; });
    }).catch(function () { return 'sub'; }).then(function (h) {
      busy = null;
      if (h === 'ok' && own) { ohealth = h; syncAt = Date.now(); just = !!document.getElementById('alert-ohome'); put({ own: 1, noc: 1 }); try { NG.Cnt.sync(); } catch (e) { } }   // 알림을 받는 기기가 몇 대인지 새로 듣는다
      else if (h === 'ok') { health = h; put({ on: 1, no: 1 }); join(); }
      draw();
      return h !== 'ok' ? no(h, own) : { ok: true, msg: own ? '요청 알림을 켰습니다. 시험 알림을 보내 확인하세요.' : '녹음 끊김 알림을 켰습니다.' + (NG.M.live() ? '' : ' 설정에서 시험 알림을 보내 보세요.') };
    });
    return busy;
  }
  async function off(own) {
    if (own) { just = false; trial[1] = ohealth = ''; put({ own: 0, noc: 1, olast: null }); } else { end(); trial[0] = health = known = ''; put({ on: 0, no: 1, last: null, fin: '' }); }
    draw();
    var p = ask('unsub', { own: own ? 1 : undefined });
    await cutSub(); await p;
    if (own) { try { NG.Cnt.sync(); } catch (e) { } }
  }
  // 로그아웃: 로그인이 살아 있을 때 서버의 등록만 지운다. 켠 것은 그대로 두어, 다시 로그인하면 저절로 다시 적힌다
  function leave() { end(); fars.n = fars.last = null; fars.at = 0; if (nat()) return; if (st.on) { known = ''; say('unsub'); } if (st.own) { just = false; say('unsub', { own: 1 }); } }
  // 10초 뒤에 시험 알림을 하나 보내게 한다(그사이 화면을 꺼서 워치로 오는지 본다). 결과는 돌아와서 그 화면에 적는다
  async function test(own) {
    if (!live(own)) return no(perm() === 'denied' ? 'denied' : 'server', own);
    if (NG.M.live()) return no('lesson');   // 화면을 끄라고 하면 수업 녹음이 끊긴다
    if (Date.now() - trying < 14000) return { ok: true, msg: '' };
    var a, h = '', was, x = own ? 1 : 0, o = { wait: 10, own: x || undefined };
    trial = ['', '']; trying = Date.now(); trial[x] = '시험 알림을 준비하고 있습니다. 화면을 그대로 두세요.'; draw();
    a = await ask('test', o);
    if (a.st === 200 && a.j.sub === false) {   // 서버가 이 폰을 잊었다(앞의 알림이 거절된 때): 다시 적고 한 번 더 부탁한다
      await sync(); h = own ? ohealth : health; if (h === 'ok') h = '';
      if (!h) a = await ask('test', o);
      if (!h && a.st === 200 && a.j.sub === false) h = 'server';
    }
    if (a.st !== 200) h = bad(a);
    if (h) { trying = 0; trial[x] = ''; draw(); return no(h, own); }
    // 서버가 맡은 뒤에야 화면을 끄라고 한다: 먼저 끄면 폰이 앱을 재워 부탁이 나가지 못할 수 있다
    was = (last(own) || {}).at; trying = Date.now(); trial[x] = '10초 뒤에 시험 알림을 보냅니다. ' + (own && !phone() ? '그대로 기다리세요.' : '지금 화면을 끄세요.'); draw();
    setTimeout(function () {
      if (!(own ? st.own : st.on)) return;
      sync().then(function () { var l = last(own); if (trial[x] === CAME) return; trial[x] = l && l.at !== was && !lastBad(own) ? '시험 알림을 보냈습니다. ' + (own ? '오지 않았으면 아래 켜는 순서를 확인하세요.' : '폰이나 워치에 오지 않았으면 아래 순서를 확인하세요.') : ''; draw(); });
    }, 14000);
    return { ok: true, msg: '' };
  }
  // 사파리에서 누른 시험: 알림을 켜 둔 홈 화면 앱으로 보낸다
  async function farTest() {
    if (NG.M.live()) return no('lesson');
    if (Date.now() - trying < 14000) return { ok: true, msg: '' };
    var was = (fars.last || {}).at, a, h;
    trying = Date.now(); trial[0] = '시험 알림을 준비하고 있습니다. 화면을 그대로 두세요.'; draw();
    a = await ask('test', { wait: 10 }); h = a.st !== 200 ? bad(a) : a.j.sub === false ? 'none' : '';
    if (h) { trying = 0; trial[0] = ''; if (h === 'none') fars.n = 0; draw(); return no(h); }
    trying = Date.now(); trial[0] = '10초 뒤에 시험 알림을 보냅니다. 지금 화면을 끄세요.'; draw();
    setTimeout(function () {
      farAsk(1).then(function () { var l = fars.last; trial[0] = l && l.at !== was && !lastBad(0, l) ? '시험 알림을 보냈습니다. 폰이나 워치에 오지 않았으면 아래 순서를 확인하세요.' : ''; draw(); });
    }, 14000);
    return { ok: true, msg: '' };
  }
  function last(own) { return own ? st.olast : far() ? fars.last : st.last; }
  function lastBad(own, l) { l = l || last(own); return !!l && !(l.st >= 200 && l.st < 300); }
  // 수업을 녹음하는 중에 알림을 켰거나 다시 로그인했으면 그 자리에서 지키기 시작한다
  function join() { if (!run && NG.ui && NG.ui.recSid && NG.Rec.isOn()) begin(); }
  // 앱을 열었을 때와 로그인했을 때
  function boot() {
    if (nat()) return;
    var lv = NG.M.live();
    if ((st.on || far()) && st.run && !run && !(lv && lv.rec)) end();   // 알리던 녹음이 있는데 이어 갈 수업이 없다
    else tellEnd();
    join(); sync();
    try { NG.AI.capsLoad(false).then(function () { farAsk(1); draw(); }, function () { farAsk(1); }); } catch (e) { farAsk(1); }   // 서버에 이 기능이 있는지는 답이 와야 안다
  }

  // ---------- 화면 ----------
  function esc(s) { return NG.U.esc(s); }
  function tie(h) { return NG.V && NG.V.tie ? NG.V.tie(h) : h; }   // 따옴표 친 이름과 조사를 떼지 않는다(views.js)
  function openAll(id) { var l = document.querySelectorAll('#' + id + ' details'), o = [], i; for (i = 0; i < l.length; i++) o.push(l[i].open); return o; }
  // 떠 있는 화면에서 이 기능의 칸만 다시 그린다(설정 화면을 통째로 그리면 저장 전인 칸이 지워진다). 펼쳐 둔 설명은 그대로 둔다
  function draw() {
    if (NG.calm && NG.calm('alert', draw)) return;   // 단추를 누르고 있다(app.js)
    [['alert-card', setCard], ['alert-home', homeCard], ['alert-bar', barLine], ['alert-own', ownCard], ['alert-ohome', ownHome], ['alert-oline', ownLine]].forEach(function (x) {
      var el = document.getElementById(x[0]), o; if (!el) return;
      o = openAll(x[0]); el.outerHTML = x[1]();
      o.forEach(function (v, i) { var d = document.querySelectorAll('#' + x[0] + ' details')[i]; if (d) d.open = v; });
    });
  }
  // 삼성 인터넷에는 알림이 오지 않는다는 보고가 있다. 크롬으로 그냥 옮기면 자료가 비어 보이므로 옮기는 방법을 적은 곳으로 보낸다
  function sams(where) { return phone() === 'android' && /SamsungBrowser/.test(ua()) ? '<p class="hint warn-t">삼성 인터넷에서는 알림이 오지 않을 수 있습니다. ' + where + ' 크롬으로 옮기는 방법이 있습니다.</p>' : ''; }
  // 사파리에서 하는 수업의 알림을 켜는 순서. 켜는 일은 홈 화면 아이콘으로 연 앱에서 한 번만 한다
  function farSteps() {
    return li(['사파리에서 공유 버튼 → “홈 화면에 추가”를 누릅니다. 이미 만들어 둔 PT 수업일지 아이콘이 있으면 그것을 씁니다.', '홈 화면의 그 아이콘으로 열어 같은 계정으로 로그인하고, “시작하기”가 나오면 누릅니다.', '그 앱의 오늘 화면에서 “알림 켜기”를 누르고, 물으면 “허용”을 누릅니다. 그 버튼이 없으면 설정의 “녹음 끊김 알림”에서 켭니다.']) +
      '<p class="hint">그 앱은 알림을 받는 데만 쓰고, 수업은 지금처럼 사파리에서 하세요. 자료는 옮기지 않아도 되며, 그 앱에 회원이 보이지 않는 것은 정상입니다.</p>';
  }
  function order(h) { return '<details class="fold order"><summary>켜는 순서</summary><div class="fold-b">' + h + '</div></details>'; }   // 오늘 화면의 권유 칸에서는 접어 둔다
  function also() { return phone() === 'ios' && farSrv() ? ' 사파리에서 하는 수업의 녹음이 멈춰도 여기로 알립니다.' : ''; }   // 아이폰의 홈 화면 앱
  // 오늘 화면: 켜거나 닫기 전까지 한 칸. 수업 중에는 보이지 않는다
  function homeCard() {
    var c = nat() || set() || NG.M.live() || ownHome().indexOf('<section') > 0 || (st.own && !NG.S.members.some(function (m) { return !m.sample; })) ? '' : can(), h = '<section class="card"><h2>녹음이 끊기면 알려 드립니다</h2><p class="sub">';
    if (c === 'ok' && !st.no) h += '녹음이 멈추면 이 폰으로 알립니다. 워치에도 뜰 수 있습니다.' + also() + '</p>' + sams('설정의 “녹음 끊김 알림”에') + '<div class="btn-row"><button class="btn tonal" data-act="alertOn">알림 켜기</button><button class="btn ghost" data-act="alertLater">나중에</button></div></section>';
    else if (c === 'install' && !st.nof && far() && fars.n === 0) h += '녹음이 멈추면 아이폰과 애플워치로 알립니다. 한&nbsp;번만 켜 두면 됩니다.</p>' + order(farSteps()) + '<div class="btn-row"><button class="btn ghost" data-act="alertLater">닫기</button></div></section>';
    else h = '';
    return '<div id="alert-home">' + tie(h) + '</div>';
  }
  function later() { put(can() === 'install' ? { nof: 1 } : { no: 1 }); draw(); }
  // 화면을 꺼도 녹음이 이어지는 폰에서는 꺼진 동안 서버가 지켜보지 않는다(left): 그때 폰이 아무 신호 없이 앱을 닫으면 알릴 길이 없다
  var DARK = '화면을 끈 동안 폰이 앱을 멈추거나 닫으면 알림이 오지 않을 수 있습니다.';
  // 수업 화면, 녹음 줄 아래 한 줄
  function barLine() {
    var h = '';
    if (nat()) h = '';
    else if (far()) h = fars.n ? '녹음이 멈추면 알림: ' + (farNo() ? '확인 필요 · <a class="link" href="#/settings">설정 보기</a>' : '켜짐' + (deaf() ? '. ' + DARK : '')) : fars.n === 0 ? '<a class="link" href="#/settings">녹음이 멈추면 알림 받기</a>' : '';
    else if (set()) h = '끊기면 알림: ' + (live() && !/^(perm|sw|sub|login|server)$/.test(health) ? '켜짐' + (lit() ? '. ' + DARK : '') : '확인 필요 · <a class="link" href="#/settings">설정 보기</a>');
    else if (can() === 'ok') h = '<button class="link" data-act="alertOn">끊기면 알림 받기</button>';
    return '<div id="alert-bar">' + (h ? '<p class="rec-note">' + h + '</p>' : '') + '</div>';
  }
  // 막아 둔 알림을 푸는 법. 메뉴 이름은 폰마다 달라 찾을 곳만 적는다
  function unblock() { return (phone() === 'ios' ? '아이폰 설정 → 알림 → PT 수업일지에서 “알림 허용”을 켜고,' : !phone() ? '브라우저의 사이트 설정에서 이 주소의 알림을 허용하고,' : '폰의 알림 설정에서 PT 수업일지 알림을 허용하고(없으면 Chrome),') + ' 앱을 닫았다 다시 여세요.'; }
  var RELOG = '로그인이 풀렸습니다. 다시 로그인하면 이어집니다.';
  // [점, 상태, 덧붙이는 글]. own = 요청 알림
  function words(own) {
    var l = look(own), s = l[0], w = l[1], h = own ? ohealth : health;
    if (set(own)) {
      if (perm() !== 'granted') return ['bad', phone() ? '폰이 막고 있음' : '브라우저가 막고 있음', unblock()];
      if ((own ? osrv() : srv()) === 0 || h === 'server') return ['bad', '확인 필요', MSG.server];
      if (h === 'login') return ['bad', '확인 필요', RELOG];
      if (h === 'sw' || h === 'sub' || h === 'perm') return ['bad', '확인 필요', '이 ' + (phone() ? '폰' : '기기') + '의 알림 연결이 끊어졌습니다. 앱을 닫았다 다시 열고, 그대로면 끄기를 누른 뒤 다시 켜세요.'];
      return ['good', '켜짐', h === 'net' ? '지금은 저장 서버에 연결하지 못해 확인하지 못했습니다.' : lit() && !own ? DARK : ''];
    }
    if (s === 'ok') return ['off', '꺼짐', !own && st.own && live(1) && phone() === 'ios' && farSrv() ? '요청 알림을 켜 두어, 사파리에서 하는 수업의 녹음이 멈추면 이 앱으로 알립니다. 이 앱으로 수업을 녹음할 때만 여기서도 켜세요.' : ''];
    if (s === 'denied') return ['bad', phone() ? '폰이 막고 있음' : '브라우저가 막고 있음', unblock()];
    if (!own && far()) {
      if (fars.n && farNo()) return ['bad', '확인 필요', fars.h === 'login' ? RELOG : MSG.server];
      if (fars.n) return ['good', '켜짐', '알림을 켜 둔 기기 ' + fars.n + '대로 알립니다.' + (fars.h ? ' 지금은 저장 서버에 연결하지 못해 확인하지 못했습니다.' : deaf() ? ' ' + DARK : '')];
      if (fars.n === 0) return ['off', '꺼짐', iosOld() ? 'iOS 16.4 이상에서 켤 수 있습니다. 아이폰을 업데이트한 뒤 아래 순서대로 켜세요.' : '아래 순서대로 한 번만 켜 두세요.'];
      return ['off', '아직 모름', fars.h === 'login' ? '로그인이 풀렸습니다. 다시 로그인하면 알려 드립니다.' : fars.h === 'server' ? MSG.server : '저장 서버에 연결되면 켜져 있는지 알려 드립니다.'];
    }
    if (s === 'install' && own) return ['off', '사파리 화면에서는 켤 수 없음', '아래 “아이폰에서 켜는 순서”대로 한 번만 해 두세요.'];
    if (s === 'install') return ['off', '아직 쓸 수 없음', '저장 서버를 새 버전으로 바꾼 뒤부터 사파리에서 하는 수업도 알릴 수 있습니다.'];
    if (s === 'old') return ['off', '이 아이폰에서는 쓸 수 없음', 'iOS 16.4 이상에서 켤 수 있습니다. 아이폰을 업데이트한 뒤 홈 화면 아이콘으로 여세요.'];
    if (w === 'server') return ['off', '아직 쓸 수 없음', '저장 서버를 새 버전으로 바꾼 뒤부터 켤 수 있습니다.'];
    if (w === 'ask') return ['off', '아직 모름', '저장 서버에 연결되면 켤 수 있는지 알려 드립니다.'];
    if (w === 'pc') return ['off', '이 기기에서는 쓰지 않음', '수업에 쓰는 휴대폰에서 켜세요.'];
    return ['off', '이 화면에서는 켤 수 없음', w === 'inapp' ? '카카오톡 같은 다른 앱 안에서 열렸습니다. 크롬(갤럭시)이나 홈 화면 아이콘(아이폰)으로 여세요.' : '갤럭시는 크롬으로, 아이폰은 홈 화면에 추가한 아이콘으로 여세요.'];
  }
  // 켜는 차례를 접어 둔 줄(views.js 의 V.fold 와 같은 모양). 펴 둔 것은 다시 그려도 펴져 있다
  function fold(k, t, body, open) {
    var f = ((NG.ui || {}).fold || {})[k];
    return '<details class="fold" data-f="' + k + '"' + ((f === undefined ? open : f) ? ' open' : '') + '><summary><span class="fold-t">' + t + '</span></summary><div class="fold-b">' + body + '</div></details>';
  }
  function steps(k, t, l) { return fold(k, t, '<ol class="help">' + l.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'); }
  // 이름과 지금 상태. small = 언제 쓰는 것인지
  function stateRow(t, small, w) { return '<div class="conn two"><span class="conn-l">' + t + (small ? '<small>' + small + '</small>' : '') + '</span><span class="conn-v"><i class="dot ' + w[0] + '"></i>' + esc(w[1]) + '</span></div>' + (w[2] ? '<p class="hint">' + esc(w[2]) + '</p>' : ''); }
  function badLast(l) { return '<p class="hint warn-t">마지막 알림을 보내지 못했습니다' + (l.at ? '(' + esc(NG.U.mdw(l.at) + ' ' + NG.U.hm(l.at)) + ')' : '') + '. 시험 알림을 보내 확인하세요.</p>'; }
  // 설정의 "녹음 끊김 알림" 아래쪽(제목과 소리 스위치는 views.js). 켜는 법은 지금 쓰는 폰의 것만 보인다
  function setCard() {
    if (nat()) return '';
    var w = words(), f = far(), t = f ? !!fars.n : live(), on = f ? t : set(), ip, gx;
    ip = steps('al-ip', '아이폰과 애플워치', ['홈 화면에 추가한 아이콘으로 열어 켭니다.', '아이폰 설정 → 알림 → PT 수업일지에서 “알림 허용”을 켭니다.', 'Watch 앱 → 알림에서 PT 수업일지를 켭니다. 시험 알림을 한 번 받은 뒤에 나옵니다.',
      '아이폰이 잠겨 있을 때만 워치로 옵니다.', '방해금지를 켜고 수업하면 집중 모드 → 방해금지 모드 → 앱에서 PT 수업일지를 허용합니다.']);
    gx = steps('al-gx', '갤럭시와 갤럭시워치', ['크롬 메뉴의 “홈 화면에 추가”로 만든 아이콘으로 엽니다.'].concat(sams('') ? ['삼성 인터넷에서 옮기려면 백업 파일을 내보내고 크롬에서 가져옵니다.'] : [],
      ['Galaxy Wearable 앱 → 워치 설정 → 알림에서 “두 기기에서 함께 알림 받기”를 고릅니다.', '같은 화면의 앱 목록에서 PT 수업일지를 켭니다(없으면 Chrome).', '폰과 워치의 방해 금지를 끕니다.']));
    return '<div id="alert-card">' + stateRow('폰 알림', f ? '사파리의 녹음이 멈추면 홈 화면 앱으로 알립니다.' : '화면이 꺼졌거나 다른 앱을 쓸 때' + (also() ? '. 사파리에서 하는 수업의 녹음이 멈춰도 알립니다.' : ''), w) +
      sams('아래 “갤럭시와 갤럭시워치”에') + (on && lastBad() ? badLast(last()) : '') +
      (f && fars.n === 0 ? farSteps() : '') +
      (on ? '<div class="btn-row">' + (t ? '<button class="btn tonal" data-act="alertTest">시험 알림 보내기</button>' : '') + (f ? '' : '<button class="btn ghost" data-act="alertOff">끄기</button>') + '</div>' +
        (t ? '<p class="hint" id="alert-try">' + (trial[0] || '누른 뒤 10초 안에 화면을 끄세요. 워치를 차고 있으면 워치로도 올 수 있습니다.') + '</p>' : '')
        : look()[0] === 'ok' ? '<div class="btn-row"><button class="btn tonal" data-act="alertOn">켜기</button></div>' : '') +
      '<div class="folds">' + (phone() === 'android' ? gx : phone() === 'ios' ? ip : gx + ip) + '</div>' +
      '<p class="hint">알림은 늦거나 안 올 수 있습니다. 오면 ' + (f ? '사파리를' : '앱을') + ' 열어 <span class="nw">“녹음 중”을</span> 확인하세요.</p></div>';
  }

  // ---------- 요청 알림의 화면(대표 계정에만) ----------
  var OWN_ASK = '선생님이 횟수 승인을 요청하면 앱을 열지 않아도 알림이 오고, 누르면 승인 화면이 열립니다.';
  function ownText() { return OWN_ASK + ' 받아쓰기나 AI의 잔액이 떨어졌을 때' + (phone() === 'ios' && farSrv() ? '와 사파리에서 하는 수업의 녹음이 멈췄을 때도' : '도') + ' 알립니다.'; }
  // last = 켜는 단추가 어디에 있는지. 첫 화면의 칸은 알림을 받는 기기가 하나도 없을 때만 나온다
  function ios(last) { return li(['사파리에서 공유 버튼 → “홈 화면에 추가”를 누릅니다. 이미 만들어 둔 PT 수업일지 아이콘이 있으면 그것을 씁니다.', '홈 화면의 그 아이콘으로 열어 대표님 계정으로 로그인하고, “시작하기”가 나오면 누릅니다.', last + ' 물으면 “허용”을 누릅니다.']); }
  var OWN_APART = '그 아이콘으로 연 앱은 사파리와 자료가 따로라 회원이 없거나 다르게 보입니다. 알림과 승인에만 쓰고, 수업은 지금처럼 사파리에서 하세요.';
  function li(l) { return '<ol class="help">' + l.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'; }
  // 첫 화면: 요청 알림을 받는 기기가 하나도 없을 때만 권한다. 켠 자리에서는 시험해 보게 한다
  function ownHome() {
    var h = '', c, close = '<button class="btn ghost" data-act="ownLater">';
    if (boss() && !nat() && osrv() === 1 && !NG.M.live()) {
      c = can(1);
      if (st.own && perm() === 'denied') h = '<h2>요청 알림이 막혀 있습니다</h2><p class="sub">' + unblock() + '</p>';
      else if (just && set(1)) h = '<h2>요청 알림을 켰습니다</h2><p class="hint">' + (trial[1] || (phone() ? '시험 알림을 누른 뒤 10초 안에 화면을 끄고 기다려 보세요.' : '시험 알림을 눌러 이 기기에 오는지 보세요.')) + '</p><div class="btn-row">' + close + '닫기</button><button class="btn tonal" data-act="ownTest">시험 알림 보내기</button></div>';
      else if (set(1) || st.noc || NG.Cnt.owns() !== 0) h = '';
      else if (c === 'ok') h = '<h2>승인 요청을 알림으로 받기</h2><p class="sub">' + OWN_ASK + '</p><div class="btn-row">' + close + '나중에</button><button class="btn tonal" data-act="ownOn">알림 켜기</button></div>';
      else if (c === 'install') h = '<h2>승인 요청을 알림으로 받기</h2><p class="sub">' + OWN_ASK + '</p>' + order(ios('첫 화면의 “알림 켜기”를 누릅니다.') + '<p class="hint">' + OWN_APART + '</p>') + '<div class="btn-row">' + close + '닫기</button></div>';
    }
    return '<div id="alert-ohome">' + (h ? '<section class="card">' + tie(h) + '</section>' : '') + '</div>';
  }
  function ownLater() { just = false; put({ noc: 1 }); draw(); }
  // 횟수 관리 화면의 칸. 켜져 있으면 상태만, 꺼져 있으면 무엇을 알리는지와 지금 기기에서 켜는 법
  function ownCard() {
    var w, c = can(1), many = NG.Cnt.owns(), on = set(1), ip, gx; if (!boss() || nat()) return '<div id="alert-own" hidden></div>';
    w = words(1);
    ip = fold('al-oip', '아이폰에서 켜는 순서', ios('설정에서 “횟수 관리 열기”를 누르고, 이 칸의 “켜기”를 누릅니다.') + '<p class="hint">' + OWN_APART + '</p>', c === 'install');
    gx = steps('al-ogx', '갤럭시나 컴퓨터에서 켜는 순서', ['크롬으로 이 앱을 열어 대표님 계정으로 로그인합니다.', '이 화면의 “켜기”를 누르고, 물으면 “허용”을 누릅니다.', '컴퓨터에는 크롬이 켜져 있을 때 알림이 옵니다.']);
    return '<section class="card" id="alert-own"><h2>요청 알림</h2>' + stateRow('이 기기', '', w) + (many === null ? '' : '<div class="conn"><span class="conn-l">알림을 받는 기기</span><span class="conn-v">' + (many ? many + '대' : '없음') + '</span></div>') +
      (on ? '' : '<p class="hint">승인 요청이 오면 앱을 열지 않아도 알림이 오고, 잔액이 떨어졌을 때도 알립니다.' + (phone() === 'ios' && farSrv() ? ' 사파리에서 하는 수업의 녹음이 멈췄을 때도 알립니다.' : '') + '</p>') + (on && lastBad(1) ? badLast(st.olast) : '') +
      (on ? '<div class="btn-row">' + (live(1) ? '<button class="btn tonal" data-act="ownTest">시험 알림 보내기</button>' : '') + '<button class="btn ghost" data-act="ownOff">끄기</button></div>' + (live(1) && trial[1] ? '<p class="hint">' + trial[1] + '</p>' : '')
        : c === 'ok' ? '<div class="btn-row"><button class="btn tonal" data-act="ownOn">켜기</button></div>' : '') +
      '<div class="folds">' + (phone() === 'ios' ? ip : gx) + (on || !phone() ? phone() === 'ios' ? gx : ip : '') + '</div><p class="hint">집중 모드에서는 늦게 보일 수 있습니다.</p></section>';
  }
  // 설정 화면의 횟수 관리 칸 안 한 줄
  function ownLine() {
    var many = NG.Cnt.owns(), w = boss() && !nat() ? words(1) : null;
    return '<div id="alert-oline">' + (w ? '<p class="hint' + (w[0] === 'bad' && set(1) ? ' warn-t' : '') + '">요청 알림: ' + (set(1) ? '이 기기에서 ' + (w[0] === 'good' ? '받습니다.' : '확인이 필요합니다. 눌러 보세요.') : many ? '다른 기기 ' + many + '대에서 받습니다.' : many === 0 ? '받는 기기가 없습니다. 눌러서 켜세요.' : '이 기기에서는 꺼져 있습니다.') + '</p>' : '') + '</div>';
  }
  // 승인 화면을 열었거나 기다리는 요청이 없어졌다: 떠 있는 요청 알림을 치운다
  function cntSeen() {
    if (nat() || !st.own) return;
    mine().then(function (reg) { return reg ? reg.getNotifications({ tag: 'own-cnt' }) : []; }).then(function (l) { l.forEach(function (x) { if (x.tag === 'own-cnt') x.close(); }); }).catch(function () { });
  }

  // ---------- 듣는 일 ----------
  // 창(window)에서 먼저 받는다(capture): 녹음(rec.js)과 저장(app.js)이 문서에서 듣는 같은 일보다 앞서, 화면이 사라진 것을 가장 먼저 알린다
  try {
    g.addEventListener('visibilitychange', function () { if (hidden()) left(); else { step(); tellEnd(); farAsk(); if (st.own && !run && Date.now() - syncAt > 21600000) sync(); } }, true);   // 아이폰은 앱을 며칠씩 닫지 않고 재워 둔다: 요청 알림의 등록이 살아 있는지 여섯 시간에 한 번 본다
    g.addEventListener('online', tellEnd);
    g.addEventListener('pagehide', left, true);
    g.addEventListener('freeze', left, true);
    ['pageshow', 'focus', 'resume'].forEach(function (n) { g.addEventListener(n, function () { if (run && !hidden()) step(); }, true); });
  } catch (e) { }
  // 서비스 워커가 묻는 것: 지금 화면이 보이고 녹음이 잘 되고 있는가(그러면 늦게 온 알림을 바로 치운다). 알리는 것: 알림을 눌렀다, 알림 연결이 바뀌었다
  try {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      var d = ev.data || {}, p = ev.ports && ev.ports[0];
      if (d.ngpt === 'ask' && p) p.postMessage({ run: !!run, fine: !hidden() && (run ? !run.open && run.ok : !read().run) });   // 이 창에 없는 녹음은 다른 창의 것일 수 있다
      else if (d.ngpt === 'rec') { d = NG.M.live(); if (!d || g.location.hash !== '#/lesson/' + d.id) g.location.hash = '#rec'; }
      else if (d.ngpt === 'sub') sync();
      else if (d.ngpt === 'cnt') NG.Cnt.sync();   // 요청 알림이 왔다: 열려 있는 화면도 바로 새로 그린다
      else if (d.ngpt === 'go' && d.to === '#far') g.location.hash = d.to;   // 사파리에서 하던 녹음이 멈췄다는 알림(app.js 의 recHash)
      else if (d.ngpt === 'go' && (d.to === '#/counts' || d.to === '#/settings')) {
        if (d.test && trial[1]) { trial[1] = CAME; draw(); }   // 받아서 눌렀는데 "화면을 끄세요"가 남아 있지 않게
        if (g.location.hash === d.to) NG.Cnt.sync(); else g.location.hash = d.to;
      }
    });
  } catch (e) { }

  NG.Alert = {
    can: function () { return can(); }, on: function () { return on(); }, off: function () { return off(); }, test: function () { return far() ? farTest() : test(); },
    // 꺼진 화면에서 보낸 신호: [닿은 수, 닿지 않은 수]. 사파리의 녹음이 아니면 없다
    dark: function () { return run && run.far && !run.none ? [run.dy, run.dx] : null; }, later: later, begin: begin, end: end, leave: leave, boot: boot, sync: sync,
    homeCard: homeCard, barLine: barLine, setCard: setCard, draw: draw,
    own: function () { return !!st.own; }, ownOn: function () { return on(1); }, ownOff: function () { return off(1); }, ownTest: function () { return test(1); }, ownLater: ownLater, ownHome: ownHome, ownCard: ownCard, ownLine: ownLine, cntSeen: cntSeen,
    _t: { look: look, run: function () { return run; }, far: far, fars: function () { return fars; }, step: step, K: { REST: REST, DEAD: DEAD, BEAT: BEAT, TICK: TICK, FAST: FAST, FLOW: FLOW, BAD: BAD, LOCAL: LOCAL, LATE: LATE, FIN: FIN, WAIT: WAIT } }
  };
  NG.F = NG.F || {}; NG.F.alert = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
