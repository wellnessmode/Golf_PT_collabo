/* 내셔널짐 PT 수업일지 — 설치형 앱: 자료의 사본. 웹 브라우저에서는 쓰지 않는다(app.js 가 만들지 않는다).
   안드로이드는 폰의 빈 공간이 2GB 쯤 아래로 내려가면 이 앱의 웹 저장소(IndexedDB)를 묻지 않고 통째로 지울 수 있다. 웹 쪽에서 막을 길이 없다.
   그래서 사본을 그 밖(앱의 자기 파일)에 두고, 저장소가 지워졌으면 사본으로 다시 채운다.
   - 사본은 둘이다: data 모든 자료 · more 그 뒤에 바뀌고 지워진 줄. more 는 작아서 자주 쓴다. 되살릴 때는 data 위에 more 를 얹는다.
   - 사본은 저장소가 아니라 이 창에 있는 자료로 만든다. 저장소가 지워진 것을 모르고 빈 자료로 사본을 덮지 않게.
   - 지워졌는지는 저장소에 적어 둔 표식(kv 의 kpT · kpId)이 없어진 것으로 안다. 줄 수로 짐작하지 않는다: 막 지운 회원을 되살리면 안 된다.
     kpT 는 채우기를 시작할 때, kpId 는 다 채운 뒤에 적고 둘 다 있어야 온전한 것으로 본다. 채우는 사이에 또 지워졌으면 kpT 가 없다.
   - data 뒤에 무엇이 바뀌었는지(q)는 바뀌는 그때 적는다. 폰이 꽉 차 사본을 새로 두지 못했어도, 지운 줄·거둔 동의·끈 주소가 되살아나지 않는다.
   - 저장소가 지워지지는 않았는데 쓰기만 되지 않다가 앱이 꺼지는 때도 있다. 사본이 저장소가 다 받은 것(f)보다 나중 것이면 거기 든 줄을 저장소에 얹는다(over).
   - 녹음과 아직 올리지 못한 사진은 담지 않는다. 함께 지워졌으면 잃은 것으로 센다(o.lost). */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var KEY = 'ngpt_keep', TABLES = ['inbody', 'members', 'sessions', 'ledger'], STEP = 100, LATELY = 3 * 86400000;   // 차감 줄은 맨 끝에 넣는다: 넣다가 꺼져 차감 줄이 빠진 수업은 앱이 켜질 때 채우지만(M.ledAgain), 확인이 빠진 차감 줄은 그대로 남는다
  var DAY = 86400000;
  var DEL = 2, NOCON = 4, NOPAGE = 8;                      // q 의 값: 1 적었다 · 2 지웠다 · 회원이면 4 동의가 없다, 8 운동일지 주소가 없다
  var OWN = { kpT: 1, kpId: 1, kpQ: 1, ibPast: 1 }, QUIET = { budget: 1, pubOk: 1, kpT: 1, kpId: 1, kpQ: 1, ibPast: 1 };   // 사본에 담지 않는 값: 이 파일이 적는 것과 인바디의 지난 기록(크고, 지워져도 다시 받는다) · 이것만 바뀐 때에는 사본을 새로 두지 않는 값(새로 둘 때는 담는다)
  // SOON 새 줄·지운 줄은 이만큼 뒤에 · SLOW 같은 수업이 거듭 바뀔 때 · FULL 모든 자료를 다시 뜨는 간격 · PURGE 지운 것이 있을 때 · FAIL 되지 않았을 때 다시 해 보는 간격(점점 길게)
  var TM = { SOON: 3000, SLOW: 20000, FULL: 600000, PURGE: 60000, FAIL: 30000, FAIL_MAX: 600000 };

  // o = { phone: { keep(이름, blob 또는 null 지우기), kept(이름), isKept(이름) }, db, ls, mem() 이 창의 자료, set() 설정, load() 저장소에서 다시 읽기, can() 지금 사본을 만들어도 되는가, live() 수업 중인가,
  //       say(넣은 줄 수, 모두) 되살리는 중, lost(how) 저장소에만 있던 것 챙기기 → { seg 잃은 녹음 구간, ph 잃은 사진 }. how: 'open' 켜 둔 동안 지워졌다 · 'gone' 꺼진 사이에 지워졌다 · 'late' 저장되지 않은 채 꺼졌다,
  //       show() 안내가 바뀌었다, uid(), now(), tm }
  function make(o) {
    var tm = Object.assign({}, TM, o.tm || {}), now = o.now || function () { return Date.now(); };
    // KP = { id 표식, v 적은 횟수, n 마지막 사본의 번호(늘 커진다. num), dn data 의 번호, dAt 그때, b 그 크기, mb more 의 크기, at 마지막 사본의 때, q data 뒤에 바뀐 줄, purge 지운 줄이 data 에 남아 있다,
    //        full 모두 다시 뜬다(1 뜨는 것이 좋다, 2 떠야 한다: q 를 믿을 수 없다), from 이 번호까지의 사본은 못 쓴다, h 자료를 통째로 바꾸는 중, m·s 회원·수업 수, wipe 지워진 때, was 안내할 것,
    //        no 적어 둔 data 가 폰에 없다(폰을 바꿨다), f 이 번호까지의 사본에 든 것은 저장소도 모두 받았다, w 아직 어느 사본에도 들지 못한 변화가 처음 생긴 때(없으면 0) }
    var KP = { q: {} }, kv = {}, kvOk = false, on = false, ready = false, hold = false, dirty = false, q1 = null, epoch = 0, line = Promise.resolve();
    var timer = null, dueAt = 0, lastAt = 0, bad = 0, next = 0, badAll = 0, nextAll = 0, seenAt = 0, noMore = 0, base = null, told = false, why = '';   // base = 저장소가 스스로 적어 둔 f(모르면 null) · why = boot 가 false 인 까닭

    // 두 곳에 적는다: 저장소(자료와 같은 차례로 바로 남는다) · localStorage(저장소가 지워져도 남는다. 폰이 앱을 끄면 마지막 얼마 동안의 것은 빠질 수 있다)
    // f: 저장소가 다 받은 사본의 번호. 쓰고 있거나 쓰지 못한 줄이 하나도 없을 때만 올린다(그 줄들보다 뒤에 적히므로, 저장소에 이 번호가 있으면 그 사본에 든 것도 모두 있다)
    function save() {
      KP.v = (KP.v || 0) + 1; if (on && !o.db.unsaved().length) KP.f = KP.n || 0;
      try { o.ls.setItem(KEY, JSON.stringify(KP)); } catch (e) { }
      var p = o.db.kvSet('kpQ', KP); p.catch(function () { }); return p;
    }
    function counts() {
      if (!ready || hold) return;
      var c = o.mem(), m = c.members.length, s = c.sessions.length;
      if (KP.m !== m || KP.s !== s) { KP.m = m; KP.s = s; save(); }
    }
    // 사본의 번호: 앱을 켤 때마다 백만씩 건너뛰고(jump), 켜 둔 동안에는 하나씩 는다. 앱이 꺼져 적지 못한 번호가 있어도, 폰의 시계를 되돌려도 나중 것이 크다
    function send(name, b, n) { KP.n = n; save(); return o.phone.keep(name, b); }
    function jump() { KP.n = Math.max((KP.n || 0) + 1e6, now()); }
    function clock() { var t = now(); if (t < seenAt - 1000) dueAt = lastAt = next = nextAll = 0; seenAt = t; return t; }   // 폰의 시계를 되돌렸다: 정해 둔 때를 버린다
    function pause() { return g.document && g.document.visibilityState === 'hidden' ? Promise.resolve() : new Promise(function (r) { setTimeout(r, 0); }); }   // 뒤에 있는 화면의 타이머는 1초에 한 번뿐이라 기다리지 않는다
    function inLine(f) { line = line.then(f).then(null, function () { }); return line; }   // 사본을 만들고 되살리는 일은 한 번에 하나씩
    // 표식 적기. kvSet 으로 적으면 되지 않았을 때 db.js 가 나중에 다시 적는다: 그 사이에 또 지워졌으면 다 채우지 않은 저장소에 표식만 남는다
    function mark(k, v) { return o.db.fill('kv', [{ key: k, val: v }]); }
    // 앱을 막 켠 폰은 바빠서 한두 번 답하지 못할 수 있다: 사본을 읽는 일은 네 번까지 해 본다
    async function tries(f) {
      for (var i = 1; ; i++) { try { return await f(); } catch (e) { if (i > 3) throw e; } o.say(0, 0); await new Promise(function (r) { setTimeout(r, i * 1000); }); }
    }
    function must() { return !KP.dn || KP.full === 2; }
    function flags(m) { return (m && m.consent ? 0 : NOCON) | (m && m.rid ? 0 : NOPAGE); }

    // ---------- 바뀐 것 적기 ----------
    // db.js 가 쓰기 직전에 부른다. l = [[저장소, 번호, 지웠나, 줄]…] · null 은 자료를 통째로 바꿨다(백업 가져오기): 지금까지의 사본은 못 쓴다
    function note(l) {
      if (!on) return;
      if (!l) { epoch++; KP.from = KP.n || 0; KP.q = {}; KP.full = 2; KP.purge = false; q1 = null; kv = {}; kvOk = false; dirty = true; KP.w = KP.w || now(); save(); plan(true); return; }
      var ch = false, soon = false, slow = false, cnt = false;
      l.forEach(function (x) {
        var s = x[0], id = x[1], k, v;
        if (s === 'audio' || id == null) return;
        if (s === 'kv') {
          if (/^mq:/.test(String(id))) return;   // 아직 올리지 못한 사진·영상
          if (x[2]) delete kv[id]; else kv[id] = x[3];
          if (!QUIET[id]) slow = true;
          return;
        }
        k = s + ' ' + id; v = x[2] ? DEL : 1 | (s === 'members' ? flags(x[3]) : 0);
        if (q1) q1[k] = v;
        if (KP.q[k] !== v) { KP.q[k] = v; ch = soon = true; }
        if (s !== 'sessions') soon = true; else slow = true;   // 수업은 받아쓴 글이 들어올 때마다 바뀐다
        if (v === DEL && s !== 'ledger' && !KP.purge) KP.purge = ch = true;   // 지운 것은 data 에서도 곧 없앤다
        if (s === 'members' || s === 'sessions') cnt = true;
      });
      if (l.length > 50 && !KP.full) { KP.full = 1; ch = true; }
      if (!soon && !slow) return;
      if (!KP.w) { KP.w = now(); ch = true; }
      dirty = true; if (ch) save();
      if (cnt) setTimeout(counts, 0);   // 지울 때는 저장소에 먼저 알리고 목록에서 뺀다
      plan(soon);
    }

    // ---------- 사본 두기 ----------
    // 다음에 언제 볼지 정한다. more 가 크면 덜 자주
    function plan(soon) {
      if (!ready || hold) return;
      var t = clock(), at = Math.max(t + tm.SOON, must() ? nextAll : Math.max(next, soon ? 0 : lastAt + tm.SLOW * Math.max(1, (KP.mb || 0) / 1e6)));
      if (timer && dueAt <= at) return;
      clearTimeout(timer); dueAt = at; timer = setTimeout(function () { timer = null; tick(); }, at - t);
    }
    // out: 앱에서 나가는 참이다. 바뀐 것은 때를 기다리지 않고 바로 둔다
    function tick(out) { return inLine(function () { return step(!!out); }); }
    function any() { var c = o.mem(); return c.members.length > 0 || c.sessions.length > 0 || !!(o.set() || {}).onboarded; }
    // 모두 다시 뜰 때가 됐나: more 가 커졌거나, 지운 줄이 data 에 남아 있다. 수업 중에는 아주 커졌을 때만. data 가 폰에 없으면 바로(되지 않는 동안에도 more 는 이어서 둔다)
    function big(t) {
      if (KP.no) return true;
      var live = o.live(), n = Object.keys(KP.q).length;
      if (Math.abs(t - (KP.dAt || 0)) < (KP.purge && !live ? tm.PURGE : Math.max(tm.FULL, (KP.b || 0) * 0.06))) return false;
      return live ? (KP.mb || 0) > 4e6 : !!KP.purge || !!KP.full || (KP.mb || 0) > 3e5 || n > 150;
    }
    function later(n) { return now() + Math.min(tm.FAIL_MAX, tm.FAIL * Math.pow(2, n - 1)); }
    async function step(out) {
      if (!ready || hold || !o.can() || (!KP.dn && !any())) return;
      var t = clock(), go = out || t >= dueAt;
      try {
        if (!kvOk) { if (out) return; if (!(await readKv())) await refill(); }   // 나가는 참에는 저장소를 읽지 않는다
        // 폰이 꽉 찼거나 답하지 않아 모두 뜨지 못했으면 앞의 사본이 그대로 있다: 그 위에 얹을 more 는 이어서 둔다
        if (t >= nextAll && (must() || (!out && big(t)))) { try { await full(); badAll = 0; go = true; } catch (e) { nextAll = Math.max(later(++badAll), must() ? 0 : t + (KP.b || 0) * 0.06); } }   // 큰 것을 되지 않을 때마다 다시 보내지 않는다
        if (!must() && dirty && go && (out || t >= next)) { await more(out); bad = next = 0; }
      } catch (e) { next = later(++bad); }
      if (dirty || must()) plan();
      if (stale() !== told) { told = !told; if (o.show) o.show(); }
    }
    // 바뀐 것이 있는데 하루 넘게 사본을 두지 못하고 있다(까닭은 가리지 않는다. 이번에 켠 뒤로도 거듭 되지 않았을 때만)
    function stale() { return !!KP.w && now() - KP.w > DAY && Math.max(bad, badAll) > 1; }
    function kvRows() { return Object.keys(kv).filter(function (k) { return !OWN[k]; }).map(function (k) { return kv[k]; }); }
    // 저장소의 kv 를 이 창에도 들고 있는다. 저장소가 지워졌으면 false
    async function readKv() {
      var l = await o.db.all('kv'), x = {};
      l.forEach(function (r) { if (r && !/^mq:/.test(String(r.key))) x[r.key] = r; });
      if (!x.kpT || !x.kpId || x.kpId.val !== KP.id) return false;
      Object.keys(kv).forEach(function (k) { x[k] = kv[k]; }); kv = x; kvOk = true;   // 읽는 사이에 쓴 것이 더 새것이다
      return true;
    }
    // data 뒤에 바뀐 줄만
    async function more(out) {
      var n = (KP.n || 0) + 1, t = now(), ep = epoch, put = {}, del = {}, at = {}, ks = Object.keys(KP.q), left = false, i, j, s, id, r, b;
      dirty = false;
      TABLES.forEach(function (x) { put[x] = []; del[x] = []; at[x] = null; });
      try {
        for (i = 0; i < ks.length; i++) {
          j = ks[i].indexOf(' '); s = ks[i].slice(0, j); id = ks[i].slice(j + 1); if (!put[s]) continue;
          if (!at[s]) { at[s] = {}; o.mem()[s].forEach(function (x) { at[s][x.id] = x; }); }
          r = at[s][id];
          if (!r && KP.q[ks[i]] !== DEL) { if (out) { left = true; continue; } r = await o.db.get(s, id); }   // 이 창의 목록에 아직 없으면 저장소의 것
          if (r) put[s].push(r); else del[s].push(id);
        }
        // 저장소에서 읽는 사이에 지운 줄: 사본의 번호가 적어 둔 것(q)보다 나중이면 되살릴 때 사본에 든 줄을 믿는다. 지운 회원이 남은 채로 두면 안 된다
        TABLES.forEach(function (x) { put[x] = put[x].filter(function (y) { if (KP.q[x + ' ' + y.id] !== DEL) return true; del[x].push(y.id); return false; }); });
        b = new Blob([JSON.stringify({ app: 'ngpt', ver: 2, n: n, at: t, kv: kvRows(), put: put, del: del })]);
        if (ep !== epoch) return;   // 만드는 사이에 자료를 통째로 바꿨다
        await send('more', b, n);
      } catch (e) { dirty = true; throw e; }
      if (left) dirty = true;
      if (ep !== epoch) return;
      KP.mb = b.size; KP.at = lastAt = t; KP.w = dirty ? t : 0; save();
    }
    // 지운 줄의 번호들: 폰이 아직 지우지 못한 것까지(저장소가 되살린 줄을 다시 켰을 때 지운다)
    function dels() {
      var d = {}; TABLES.forEach(function (s) { d[s] = []; });
      Object.keys(KP.q).forEach(function (k) { var i = k.indexOf(' '), s = k.slice(0, i); if (KP.q[k] === DEL && d[s]) d[s].push(k.slice(i + 1)); });
      o.db.unsaved().forEach(function (x) { if (x[2] && d[x[0]] && d[x[0]].indexOf(x[1]) < 0) d[x[0]].push(x[1]); });
      return d;
    }
    // 모든 자료. 화면이 멈추지 않게 나누어 글로 바꾼다. 그 사이에 바뀐 줄은 q1 에 모여 이어서 두는 more 에 든다
    async function full() {
      var n = (KP.n || 0) + 1, t = now(), ep = epoch, a = ['{"app":"ngpt","ver":2,"n":' + n + ',"at":' + t + ',"kv":' + JSON.stringify(kvRows()) + ',"from":' + (KP.from || 0) + ',"del":' + JSON.stringify(dels()) + ',"put":{'], i, j, l, b, z = new Blob(a).size;
      function add(x) { x = new Blob([x]); z += x.size; a.push(x); }   // 크기는 만든 그때 적어 둔다. 글을 이 창이 다 들고 있지 않게 바로 맡긴다
      q1 = {};
      try {
        for (i = 0; i < TABLES.length; i++) {
          l = o.mem()[TABLES[i]].slice(); add((i ? ',' : '') + '"' + TABLES[i] + '":[');
          for (j = 0; j < l.length; j += STEP) { add((j ? ',' : '') + JSON.stringify(l.slice(j, j + STEP)).slice(1, -1)); await pause(); }
          add(']');
        }
        add('}}'); b = new Blob(a); a = l = null;
        if (b.size !== z) throw new Error('사본을 만들지 못했습니다');   // 만드는 사이에 폰이 웹 엔진의 저장 프로세스를 꺼 토막이 사라졌다: 멀쩡한 앞의 사본과 바꾸지 않는다
        if (ep !== epoch) return;
        if (Object.keys(q1).some(function (x) { return q1[x] === DEL; })) { q1 = null; return; }   // 만드는 사이에 지운 줄이 든 것은 두지 않는다: 지운 것은 이어서 두는 more 가 말하고, 모두는 다시 뜬다
        await send('data', b, n);
      } catch (e) { q1 = null; throw e; }
      if (ep !== epoch) return;
      KP.dn = n; KP.dAt = KP.at = t; KP.b = b.size; KP.q = q1; q1 = null; KP.full = KP.no = 0; dirty = true;   // 앞의 more 도 바로 갈아 끼운다: 지운 회원의 글이 거기 남지 않게
      KP.purge = Object.keys(KP.q).some(function (k) { return KP.q[k] === DEL && !/^ledger /.test(k); }); save();
    }

    // ---------- 되살리기 ----------
    async function marked() { return (await o.db.kvGet('kpId')) === KP.id && !!KP.id && !!(await o.db.kvGet('kpT')); }
    async function read(name) {
      var x = await o.phone.kept(name), d; if (!x) return null;
      d = JSON.parse(await x.blob.text()); if (!d || d.app !== 'ngpt' || !d.put || !(d.n > 0)) throw new Error('사본이 아닙니다');
      return d.n > (KP.from || 0) ? d : null;
    }
    function strip(r, v) {   // 사본이 옛것이라도, 거둔 동의와 끈 주소는 되살리지 않는다
      if (r && v & NOCON && r.consent) { r.consentWas = Object.assign({}, r.consent, { offAt: now() }); r.consent = null; delete r.mediaOk; }
      if (r && v & NOPAGE) { delete r.rid; delete r.ridUp; delete r.ridErr; delete r.ridSharedAt; }
    }
    // 두 사본을 합친 것 { at, n, dn data 의 번호, kv, put, q more 에 든 줄, bad more 를 읽지 못했다 }. 둔 사본이 없으면 null, 읽지 못했으면 던진다
    // over 가 볼 것: all data 도 저장소가 다 받은 것(base)보다 나중 것이다, whole 그사이에 자료를 통째로 바꿨다(백업 가져오기), mq more 에 든 줄, rm 지웠다고 적힌 줄
    async function copies() {
      var d = await read('data'), m = null, no = false, put = {}, q = {}, rm = {}, kn = KP.n || 0, was = KP.q, late;
      try { m = await read('more'); } catch (e) { try { m = await read('more'); } catch (e2) { no = true; } }   // 작은 것 하나가 깨졌다고 멀쩡한 data 까지 못 쓰면 안 된다
      if (d && m && m.n < d.n) m = null;   // 그 뒤에 모든 자료를 다시 떴다
      if (!d && !m) { if (no) throw new Error('사본을 읽지 못했습니다'); return null; }
      if (d && d.n > kn) was = {};         // 적어 둔 q 보다 나중에 뜬 data 다: 그때까지 바뀐 것은 모두 그 안에 있다
      late = !!m && m.n > kn;              // more 가 q 보다 나중 것이다: more 에 든 줄은 그것을 믿는다
      TABLES.forEach(function (s) {
        var l = new Map();
        [d, m].forEach(function (x) {
          if (!x) return;
          ((x.del && x.del[s]) || []).forEach(function (id) { l.delete(String(id)); if (x === m) q[s + ' ' + id] = DEL; if (x.n > (base || 0)) rm[s + ' ' + id] = 1; });
          (x.put[s] || []).forEach(function (r) { if (!r || r.id == null) return; l.set(String(r.id), r); if (x === m) q[s + ' ' + r.id] = 1 | (s === 'members' ? flags(r) : 0); });
        });
        Object.keys(was).forEach(function (k) {
          if (k.indexOf(s + ' ') !== 0 || (late && q[k])) return;
          var id = k.slice(s.length + 1); if (was[k] === DEL) { l.delete(id); rm[k] = 1; } else { delete rm[k]; if (s === 'members') strip(l.get(id), was[k]); }
        });
        put[s] = Array.from(l.values());
      });
      return { at: (m || d).at, n: Math.max(d ? d.n : 0, m ? m.n : 0), dn: d ? d.n : 0, kv: ((m || d).kv || []).filter(function (r) { return r && r.key != null && !OWN[r.key]; }), put: put, all: !!d && d.n > (base || 0), whole: !!d && d.from > (base || 0), mq: Object.assign({}, q), rm: rm, q: late ? Object.assign({}, was, q) : Object.assign(q, was), bad: no };
    }
    // 사본(r)의 줄을 저장소의 것(이 창이 막 읽었다)과 견준다 → { put 저장소에 없거나 더 새것인 줄, win 그 가운데 저장소의 것을 덮을 것, del 지웠는데 남아 있는 것 }. gone: 저장소가 지워졌었다(그 뒤에 적은 줄만 있다)
    // 두 쪽에 다 있으면 적을 때마다 커지는 번호(u, db.js)가 큰 것이 새것이다. 저장소에 없으면, 저장소가 다 받은 것(base)보다 나중 사본에 든 줄만 저장소가 받지 못한 것으로 본다
    // 지우는 것은 지웠다고 적힌 줄뿐이다(사본에 없다고 지우지 않는다. 다만 그사이에 자료를 통째로 바꿨으면 사본에 든 것만 남긴다)
    function diff(r, s, gone) {
      var cur = {}, have = {}, win = {}, put, whole = r.whole && !gone;
      o.mem()[s].forEach(function (y) { cur[y.id] = y; });
      put = r.put[s].filter(function (x) {
        var y = cur[x.id]; have[x.id] = 1;
        if (!y) return gone || (r.n > base && (r.all || !!r.mq[s + ' ' + x.id]));
        if (whole ? JSON.stringify(x) === JSON.stringify(y) : !((x.u || 0) > (y.u || 0))) return false;
        win[x.id] = 1; return true;
      });
      return { put: put, win: win, del: Object.keys(cur).filter(function (id) { return (r.rm[s + ' ' + id] || whole) && !have[id]; }) };
    }
    // 저장소에 없는 줄만 넣는다: 그 뒤에 적은 줄이 사본보다 새것이다(win 에 든 것은 덮는다). mine: 이 창의 자료다(넣는 사이에 지웠거나 바뀐 것은 뺀다)
    async function fill(s, rows, mine, did, win) {
      var have = {}, i, l, k = s === 'kv' ? 'key' : 'id';
      (await o.db.keys(s)).forEach(function (x) { have[x] = 1; });
      for (i = 0; i < rows.length; i += STEP) {
        l = rows.slice(i, i + STEP).filter(function (r) { return r && r[k] != null && (!have[r[k]] || (win && win[r[k]])) && (!mine || (s === 'kv' ? kv[r.key] === r : o.mem()[s].indexOf(r) >= 0)); });
        if (l.length) await o.db.fill(s, l);
        if (did) did(Math.min(STEP, rows.length - i));
      }
    }
    async function kvNow() { var x = {}; (await o.db.all('kv')).forEach(function (r) { if (r) x[r.key] = r; }); return x; }
    // 사본의 kv 가운데 저장소(kv0)에 없거나 더 새것인 것 { 이름: 1 }
    function newer(r, kv0) { var l = {}; r.kv.forEach(function (x) { var y = kv0[x.key]; if (!y || (x.u || 0) > (y.u || 0)) l[x.key] = 1; }); return l; }
    // 바뀐 것만 둔 사본(more)까지 읽혀야 한다: 거기에만 있는 것이 있다
    async function both() { var r = await copies(); if (r && r.bad) throw new Error('사본을 읽지 못했습니다'); return r; }
    // 나누어 넣고 표식은 맨 끝에 적는다(boot): 도중에 앱이 꺼지면 다음에 켤 때 남은 줄부터 이어서 넣는다
    async function restore(r) {
      var all = r.kv.length, n = 0, i, d;
      TABLES.forEach(function (s) { all += r.put[s].length; });
      function did(k) { n += k; o.say(n, all); }
      o.say(0, all);
      await fill('kv', r.kv, false, did, newer(r, await kvNow()));
      for (i = 0; i < TABLES.length; i++) {
        d = diff(r, TABLES[i], true); await fill(TABLES[i], r.put[TABLES[i]], false, did, d.win);
        if (d.del.length) { all = {}; all[TABLES[i]] = d.del; await o.db.merge({}, all); }
      }
    }
    // 저장소가 받지 못한 채 앱이 꺼졌다(쓰기가 되지 않았거나 폰이 갑자기 꺼졌다): 저장소가 다 받은 것보다 나중 사본에 든 줄을 저장소에 얹는다. 한 번에 모두 넣고, 아직도 받지 않으면 db.js 가 들고 있다가 다시 쓴다(화면에는 보인다)
    // → { m, s 회원·수업 수, n 모두 } · 다른 것이 없으면 null
    async function over(r) {
      var put = {}, del = {}, l = [], n = 0, any = newer(r, await kvNow());
      put.kv = r.kv.filter(function (x) { return r.whole || any[x.key]; }); any = put.kv.length;
      TABLES.forEach(function (s) { var d = diff(r, s); put[s] = d.put; del[s] = d.del; n += d.put.length + d.del.length; });
      if (!n && !any) return null;
      put.kv.forEach(function (x) { kv[x.key] = x; });   // 이번에도 저장되지 않으면 이 창에만 있다: 다음 사본에 이것을 담는다
      on = false;
      try { await o.db.merge(put, del); }
      catch (e) {
        Object.keys(put).forEach(function (s) { put[s].forEach(function (x) { l.push(o.db.put(s, x)); }); (del[s] || []).forEach(function (id) { l.push(o.db.del(s, id)); }); });
        await Promise.all(l.map(function (p) { return p.catch(function () { }); }));
      }
      on = true;
      return { m: put.members.length + del.members.length, s: put.sessions.length + del.sessions.length, n: n };
    }
    // 앱을 켜 둔 동안 저장소가 지워졌다: 이 창에 있는 것으로 다시 채운다. 사본은 보지 않는다(방금 지운 회원이 되살아나지 않게)
    async function refill() {
      var k, i, x, w;
      if (!kvOk) {   // 연결 값을 아직 읽지 못했을 때만 사본에서 가져온다. 읽지 못하면 표식을 적지 않고 다음에 다시 한다. more 만 거듭 못 읽으면 data 의 것을 쓴다
        x = await copies(); if (x && x.bad && ++noMore < 3) throw new Error('사본을 읽지 못했습니다');
        (x ? x.kv : []).forEach(function (r) { if (!kv[r.key]) kv[r.key] = r; }); kvOk = true;   // 이제 저장이 되지 않아도 사본은 이어서 둔다
      }
      kv.settings = Object.assign({}, kv.settings, { key: 'settings', val: o.set() }); k = kvRows();
      await mark('kpT', 1); await save();   // 채우다 꺼져도 무엇을 지웠는지(q)는 남게. 이 뒤에 바뀌는 것은 그때그때 적힌다
      for (i = 0; i < TABLES.length; i++) await fill(TABLES[i], o.mem()[TABLES[i]].slice(), true);
      await fill('kv', k, true); await mark('kpId', KP.id);
      if (!(await marked())) throw new Error('채우는 사이에 또 지워졌습니다');   // 다음에 다시 한다
      KP.wipe = now(); dirty = true;
      x = await lost('open');
      if (x.seg || x.ph) { w = KP.was && KP.was.at != null ? KP.was : Object.assign({ at: 0, open: 1 }, KP.was); KP.was = Object.assign({}, w, { seg: (w.seg || 0) + (x.seg || 0), ph: (w.ph || 0) + (x.ph || 0) }); }
      save(); plan(true); if (o.show) o.show();
    }
    async function lost(how) { try { return (await o.lost(how)) || {}; } catch (e) { return {}; } }

    var K = {
      note: note, tick: tick,
      // 앱을 켤 때, 자료를 읽기 전에: 적어 둔 것을 읽고, 바뀌는 것을 적기 시작한다
      open: async function () {
        var a = null, b = null;
        try { a = JSON.parse(o.ls.getItem(KEY)); } catch (e) { }
        try { b = await o.db.kvGet('kpQ'); } catch (e) { b = null; bad = -1; }
        KP = (a && b ? ((b.v || 0) >= (a.v || 0) ? b : a) : a || b) || {}; if (!KP.q) KP.q = {}; on = true;
        if (b) base = b.f || 0;
        if (bad) { bad = 0; KP.full = 2; KP.v = (KP.v || 0) + 1000; }   // 저장소에 적어 둔 것이 더 새것일 수 있는데 읽지 못했다: 모두 다시 뜬다
      },
      // 자료를 읽은 바로 뒤(읽는 사이에 지워졌으면 반쪽만 읽혔다: 표식은 꼭 그 뒤에 본다). 저장소가 지워졌으면 되살린다. 지워졌는데 사본을 읽지 못했으면 false(빈 자료로 시작하지 않는다)
      boot: async function () {
        var had = KP.id, m = KP.m || 0, s = KP.s || 0, h = KP.h, r = null, i, id, x, y, c, w, gone = false, no = false;
        // 표식을 읽지 못했으면 이번에는 사본을 만들지 않고 다음에 켤 때 다시 본다(그동안 바뀐 것도 적어는 둔다)
        try { id = await o.db.kvGet('kpId'); gone = !id || !(await o.db.kvGet('kpT')); } catch (e) { KP.full = 2; KP.v = (KP.v || 0) + 1000; save(); return !had || any(); }
        if (KP.h) { KP.h = 0; if (!gone) KP.full = 2; }   // 자료를 통째로 바꾸다 꺼졌다
        if (gone) {
          if (had) o.say(0, 0);
          try {
            KP.id = had || o.uid();
            for (i = 0; ; i++) {
              no = true; try { r = await tries(both); } catch (e) { r = await copies(); } no = false;   // more 를 끝내 못 읽으면 data 만으로
              await mark('kpT', 1);
              if (r) { await restore(r); KP.dn = r.dn; KP.n = Math.max(KP.n || 0, r.n); KP.q = r.q; KP.full = KP.full || 1; r = { at: r.at, m: r.put.members.length, s: r.put.sessions.length, bad: r.bad }; }   // 다시 읽기 전에 사본의 줄들을 놓아준다
              await save(); await mark('kpId', KP.id);   // 무엇을 넣었는지(q)를 표식보다 먼저 적는다. 여기서 꺼져도 다음에 켤 때 안다
              if (r) await o.load();
              if (await marked()) break;
              if (i > 1) throw new Error('채우는 사이에 거듭 지워졌습니다');
            }
          } catch (e) { if (r || no) { KP.id = had; why = r ? 'put' : 'read'; return !had && !r; } }   // 사본을 읽지 못했다(no). 처음 켠 앱(사본을 모르는 폰의 앱도)이면 사본 없이 쓴다
          // 여기까지 왔는데 표식을 적지 못했으면: 폰이 처음부터 꽉 차 있고 둔 사본도 없다. 이대로 시작해 사본부터 둔다. 자리가 나면 watch 가 저장소에 넣고 표식을 적는다
        } else if (id !== had) { KP = { id: id, v: KP.v, n: KP.n, q: KP.q, full: 2 }; m = s = 0; }   // 적어 둔 것을 잃었다: 무엇이 바뀌었는지 모르니 모두 다시 뜬다
        else if (base != null && !h) {   // 자료를 통째로 바꾸다 꺼졌으면(h) 그 앞의 사본은 보지 않는다
          x = null; y = KP.n || 0;   // y 는 사본의 가장 나중 번호(아는 만큼)
          try { r = await tries(function () { return read('more'); }); if (r) y = Math.max(y, r.n); if (y > base && (r = await tries(both))) x = await over(r); }
          catch (e) {
            x = null; if (y > Math.max(base, KP.from || 0)) { why = 'late'; return false; }   // 저장소에 없는 것이 사본에만 있다: 이대로 시작하면 그 사본을 덮어 아주 잃는다
            KP.full = KP.full || 1;   // 저장소에 다 있다: 그것으로 다시 뜬다
          }
          if (x) {
            w = (KP.was || {}).late || {}; w = { at: r.at, m: Math.max(w.m || 0, x.m), s: Math.max(w.s || 0, x.s), n: Math.max(w.n || 0, x.n), ph: w.ph || 0 };   // 아직 보지 않은 앞의 안내가 있으면 큰 쪽: 폰이 계속 꽉 차 있으면 켤 때마다 같은 것을 다시 얹는다
            KP.wipe = now(); KP.dn = r.dn; KP.n = Math.max(KP.n || 0, r.n); KP.q = r.q; KP.full = KP.full || 1;
            r = null; try { await o.load(); } catch (e) { why = 'late'; return false; }   // 이 창에는 얹기 전의 것이 있다: 그대로 쓰면 다시 덮는다
            x = await lost('late'); w.ph += x.ph || 0; if (w.n || w.ph) KP.was = Object.assign({}, KP.was, { late: w });
          }
          r = null;
        }
        c = o.mem(); w = KP.was || {};   // w: 아직 보지 않은 앞의 안내. 거기 센 것도 더한다
        if (r) { x = await lost('gone'); KP.was = { at: r.at, m: r.m, s: r.s, lm: (w.lm || 0) + Math.max(0, m - c.members.length), ls: (w.ls || 0) + Math.max(0, s - c.sessions.length), seg: (w.seg || 0) + (x.seg || 0), ph: (w.ph || 0) + (x.ph || 0), bad: r.bad || w.bad ? 1 : 0 }; }
        else if (gone && (m > c.members.length || s > c.sessions.length)) KP.was = { at: 0, m: 0, s: 0, lm: (w.lm || 0) + m - c.members.length, ls: (w.ls || 0) + s - c.sessions.length, seg: w.seg || 0, ph: w.ph || 0 };
        if (w.late && KP.was !== w) KP.was.late = w.late;
        if (r || (gone && had)) KP.wipe = now();
        // 이제 화면에 있는 것이 맞다. 저장하지 못하고 꺼진 것까지 적혀 있을 수 있다(동의를 다시 받았는데 저장되지 않았다)
        x = {}; TABLES.forEach(function (t) { c[t].forEach(function (y) { var k = t + ' ' + y.id; x[k] = 1; if (KP.q[k]) KP.q[k] = 1 | (t === 'members' ? flags(y) : 0); }); });
        // 적혀 있는데 화면에 없는 줄은 어디에도 남지 못한 것이다(취소했다가 다시 한 차감이 저장되지 않고 꺼졌다): 없다고 적어, 앞의 data 에 든 옛 줄이 나중에 되살아나지 않게 한다. 수업은 그대로 둔다: 폰에 남은 그 녹음을 지우면 안 된다(unsure)
        Object.keys(KP.q).forEach(function (k) { if (!x[k] && !/^sessions /.test(k)) KP.q[k] = DEL; });
        // 적어 둔 대로 data 가 정말 있는가: 폰을 새것으로 바꾸면 웹 자료(이 표식까지)만 백업으로 넘어오고 사본 파일은 넘어오지 않는다
        if (KP.dn && KP.full !== 2) { try { KP.no = (await o.phone.isKept('data')) ? 0 : 1; } catch (e) { } }
        jump();
        ready = true; KP.m = c.members.length; KP.s = c.sessions.length; save();
        dirty = true; plan(true);   // 지난번에 두지 못하고 꺼진 것이 있을 수 있다
        return true;
      },
      // 30초마다: 앱을 켜 둔 동안 저장소가 지워졌는지 본다
      watch: function () { return inLine(async function () { if (!ready || hold || !o.can()) return; if (!(await marked()) && !hold) await refill(); else K.fine(); }); },
      // 자료를 통째로 바꾸거나 합치는 동안에는 사본을 만들지 않는다. 만들던 것이 있으면 끝날 때까지 기다린다
      hold: function () { hold = true; KP.h = 1; save(); return line; },
      // read: 자료를 바꾸고 저장소에서 다시 읽었다. 그 사이에 저장소가 지워졌으면 반쪽만 읽혔을 수 있다 → false: 앱을 다시 열어야 한다(되살린다)
      free: async function (read) {
        var ok = true; if (read && ready) { try { ok = await marked(); } catch (e) { } }
        if (!ok) return false;
        hold = false; KP.h = 0; counts(); dirty = true; save(); plan(true); return true;
      },
      // boot 가 false 인 까닭: read 저장소가 비었는데 사본도 읽지 못했다 · put 사본은 온전한데 저장소에 다시 넣지 못했다(폰이 꽉 찼다) · late 저장소는 그대로 있고, 거기 저장되지 못한 마지막 내용이 든 사본을 읽지 못했다
      why: function () { return why; },
      // 사본을 읽지 못했는데 그대로 시작한다. 그 사이에 읽을 수 있게 됐으면 false(다시 열면 되살아난다)
      skip: async function () {
        var ok = false; try { ok = !!(await (why === 'late' ? both() : copies())); } catch (e) { } if (ok) return false;
        KP = { id: o.uid(), v: KP.v, n: KP.n, q: {}, full: 2, wipe: now() }; jump(); KP.from = KP.n; save();
        try { await mark('kpT', 1); await mark('kpId', KP.id); } catch (e) { }   // 폰이 꽉 차 적지 못했어도, 사본을 비웠으면 다음에 열린다
        try { await o.phone.keep('data', null); await o.phone.keep('more', null); } catch (e) { }
        return true;
      },
      // 안내를 보았다. late: 저장하지 못했던 것을 얹었다는 안내만
      seen: function (late) { var w = KP.was || {}; if (late) { delete w.late; KP.was = w.at != null ? w : null; } else KP.was = w.late ? { late: w.late } : null; save(); },
      was: function () { return KP.was || null; }, at: function () { return KP.at || 0; }, stale: function () { return told; },
      // 저장소가 밀린 것까지 모두 받았다(db.js 의 onWrite). 그때 부르지 못했어도 watch 가 부른다
      fine: function () { if (ready && KP.f !== KP.n) save(); },
      // 저장소가 지워진 지 얼마 안 됐는데 이 수업을 모른다(지운 수업도 아니다): 폰에 남은 그 녹음을 지우면 안 된다
      unsure: function (sid) { return !!KP.wipe && Math.abs(now() - KP.wipe) < LATELY && KP.q['sessions ' + sid] !== DEL; },
      _kp: function () { return KP; }
    };
    return K;
  }

  NG.Keep = { make: make };
  NG.F = NG.F || {}; NG.F.keep = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
