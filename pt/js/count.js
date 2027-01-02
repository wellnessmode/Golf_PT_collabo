/* 내셔널짐 PT 수업일지 — 횟수 승인 (저장 서버의 /pt-count)
   회원의 전체 등록 횟수와 진행한 회차는 이 폰 안에만 있다. 고치려면 이유를 적어 대표에게 요청하고, 대표가 승인하면 이 폰이 고친다.
   - 요청은 회원에 적어 두고(m.cr: store.js 의 M.askCount) 보낸다. 인터넷이 없으면 모아 두었다가 차례대로 보낸다. 답은 앱을 열거나 돌아올 때, 켜 둔 동안에는 몇 분마다 묻는다.
   - 대표가 잠금을 풀어 두었으면 서버가 바로 승인으로 답한다. 대표 계정은 요청 없이 바로 고치고 기록만 남긴다.
   - 횟수가 달라지는 다른 일(등록 추가, 차감 취소, 대표 계정에서 회원 자료를 지움 …)은 막지 않고 기록만 보낸다. 대표가 "횟수 관리" 화면에서 한꺼번에 본다.
   - 저장 서버에 이 길이 없으면(/__ver 에 count 가 없다) 아무것도 보내지 않고, 횟수는 이 폰에서 바로 고친다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, M = NG.M, S = NG.S, U = NG.U;
  var st = null;        // 서버에서 들은 잠금 { on, at 들은 때 }. 이 값이 있으면 서버에 이 길이 있다
  var q = [];           // 아직 보내지 못한 것(POST 본문과, 그것을 만든 계정 u), 앞에서부터 차례대로
  var box = null;       // 대표 계정: 서버에 있는 요청 모두
  var own = null;       // 대표 계정: 요청 알림을 받는 기기의 수(alert.js). null = 아직 모른다
  var loaded = null, read = false, run = null, again = false, flying = null, timer = null, fails = 0, asked = 0, syncP = null, told = 0;
  var RETRY = [30000, 120000, 300000];                       // 보내지 못했을 때 다시 해 보는 간격
  var NEAR = 20000, OFTEN = 180000, RARE = 1800000;          // 서버에 묻는 간격: 앱으로 돌아왔을 때 · 기다리는 것이 있거나 대표 계정일 때 · 그 밖

  // 읽지 못하면 '없음'으로 보지 않고 실패로 돌려준다(다음에 부르면 다시 읽는다). 읽기 전에 생긴 것은 앞서 남은 것의 뒤에 붙인다
  function load() {
    if (!loaded) {
      var p = loaded = Promise.all([DB.kvGet('cnt'), DB.kvGet('cntQ')]).then(function (v) {
        if (!st && v[0] && typeof v[0] === 'object') st = v[0];
        if (Array.isArray(v[1])) q = v[1].filter(function (x) { return x && x.op; }).concat(q);
        read = true;
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  function saveQ() { return (read ? DB.kvSet('cntQ', q) : load().then(function () { return DB.kvSet('cntQ', q); })).catch(function () { }); }
  function base() { var c = g.APP_CONFIG || {}; return String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); }
  function token() { return (NG.Auth && NG.Auth.token && NG.Auth.token()) || ''; }
  function admin() { return !!(NG.Auth && NG.Auth.isAdmin && NG.Auth.isAdmin()); }
  function ready() { return !!st || !!(NG.AI && NG.AI.countV && NG.AI.countV()); }   // 저장 서버에 승인 길이 있는가
  function locked() { return ready() && !(st && st.on === false); }
  function waits() { return S.members.filter(function (m) { return m.cr && m.cr.st === 'wait'; }); }
  function queued(id) { return q.some(function (x) { return x.op === 'ask' && x.id === id; }); }
  function who() { return (NG.Auth && NG.Auth.user && NG.Auth.user()) || ''; }
  function mine(x) { return !x.u || x.u === who(); }   // 한 폰에서 계정을 바꿔 로그인해도, 보내지 못한 것은 그것을 만든 계정으로만 보낸다
  function fixed(id) { return S.ledger.some(function (l) { return l.id === 'fix_' + id; }); }   // 이 요청대로 이 폰의 횟수를 고쳤는가
  function pair(p) { var n = function (v) { return Math.max(0, Math.round(Number(v) || 0)); }; return { t: n(p.t), u: n(p.u) }; }

  async function req(method, query, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    try {
      var r = await fetch(base() + '/pt-count' + query, {
        method: method, cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined,
        headers: Object.assign({ 'X-PT-Token': token() }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined
      });
      var j = null; try { j = await r.json(); } catch (e) { }
      return { status: r.status, ok: r.ok && !!j && j.ok === true, j: j || {} };
    } catch (e) { return { status: 0, ok: false, j: {} }; }
    finally { if (tm) clearTimeout(tm); }
  }

  // 서버의 답을 읽는다. 승인된 요청은 이 폰의 횟수에 넣고, 넣었다고 서버에 알린다. all = 이 폰의 모든 요청을 물은 답(거기에 없는 요청은 서버가 받지 못한 것이다)
  function take(j, all) {
    var w = { ok: [], no: [], fresh: 0, lock: false }, by = {}, moved = false;
    if (j.lock) {
      var on = j.lock.on !== false; w.lock = !st || st.on !== on;
      st = { on: on, at: Date.now() }; if (w.lock) DB.kvSet('cnt', st).catch(function () { });
    }
    (Array.isArray(j.req) ? j.req : []).forEach(function (x) { if (x && x.id) by[x.id] = x; });
    if (j.admin === true && all !== undefined) {
      var had = box; box = j.req.filter(function (x) { return x && x.id; });
      moved = JSON.stringify(had) !== JSON.stringify(box);
      if (had) w.fresh = box.filter(function (x) { return x.st === 'wait' && !had.some(function (y) { return y.id === x.id; }); }).length;
      if (typeof j.own === 'number') { moved = moved || own !== j.own; own = j.own; }
    }
    waits().forEach(function (m) {
      var c = m.cr, x = by[c.id];
      if (!x) { if (all && !queued(c.id) && !admin() && (!c.by || c.by === who())) { send(askOf(m)); later(500); } return; }
      if (x.st === 'ok') { if (!x.done) { send({ op: 'done', id: x.id }); later(500); } M.applyCount(m, x.auto ? 0 : x.dAt || Date.now()); w.ok.push(m); }   // 알림을 먼저 적어 둔다: 고치는 사이에 앱이 꺼져도 다음에 알리고 고친다
      else if (x.st === 'no') { c.st = 'no'; c.re = String(x.re || ''); M.putMember(m); w.no.push(m); }
      else if (x.st === 'cx') { delete m.cr; M.putMember(m); moved = true; }
    });
    if ((moved || w.lock || w.ok.length || w.no.length) && Cnt.onChange) { try { Cnt.onChange(w); } catch (e) { } }
  }
  function askOf(m) {
    var c = m.cr, r = c.row;
    return { op: 'ask', id: c.id, mkey: m.id, name: String(m.name || '').slice(0, 30), was: pair(r.was), to: pair(r.to), why: c.why, at: r.at };
  }
  function send(it) { q.push(Object.assign({ u: who() }, it)); saveQ(); }
  // 보낸 요청을 거둔다. 아직 보내지 못한 요청은 보내지 않되 거두었다고는 알린다: 요청은 닿았는데 답만 끊겼을 수 있다
  function drop(id) {
    q = q.filter(function (x) { return x === flying || x.op !== 'ask' || x.id !== id; });
    send({ op: 'cancel', id: id }); later(300);
  }

  // 모아 둔 것을 차례대로 보낸다. 끝까지 보냈거나 더 보낼 수 없으면 끝난다
  function flush() {
    if (run) { again = true; return run; }
    return (run = go());
  }
  async function go() {
    var it, r, skip = [], next = function () { return q.filter(function (x) { return mine(x) && skip.indexOf(x) < 0; })[0]; };
    try {
      await load();   // 여기서 반드시 한 번 쉰다: run 이 정해진 뒤에 끝난다
      do {
        again = false;
        while (token() && ready() && !DB.frozen && (it = next())) {
          flying = it; r = await req('POST', '', Object.assign({}, it, { u: undefined })); flying = null;
          if (r.status === 429) { skip.push(it); later(RETRY[2]); continue; }   // 답을 기다리는 요청이 너무 많다: 나중에 다시 보내고, 뒤에 있는 것(거두기, 고쳤다는 알림)은 지금 보낸다
          if (!r.ok && !(r.status === 400 || r.status === 403 || r.status === 413)) {   // 연결이 안 되거나 서버가 바쁘거나 로그인이 풀렸다: 그대로 두고 나중에
            if (r.status === 404 || r.status === 405) gone(); else if (r.status !== 401) later(RETRY[Math.min(fails++, 2)]);
            return false;
          }
          fails = 0; q.splice(q.indexOf(it), 1); saveQ();
          if (r.ok) take(r.j, it.op === 'ask' ? false : undefined);
          else if (it.op === 'ask') waits().forEach(function (m) { if (m.cr.id === it.id) { m.cr.st = 'bad'; M.putMember(m); } });
        }
      } while (again);
      return !q.some(mine);
    } catch (e) { return false; }
    finally { flying = null; run = null; }
  }
  // 이 길이 없는 서버로 되돌려졌다: 잠금을 잊고, 서버가 할 수 있는 일을 다시 묻게 한다
  function gone() { st = null; box = own = null; DB.kvSet('cnt', null).catch(function () { }); if (NG.AI && NG.AI.capsLoad) NG.AI.capsLoad(true).catch(function () { }); }
  function later(ms) { clearTimeout(timer); timer = setTimeout(function () { if (S.ready && q.length) flush(); }, ms); }

  // 모아 둔 것을 보내고, 이 폰의 요청에 답이 왔는지 묻는다(대표 계정은 들어온 요청을 모두 받는다). 답을 들었으면 true
  function sync() {
    if (syncP) return syncP;
    asked = Date.now();
    syncP = (async function () {
      await load();
      if (!ready() && NG.AI && NG.AI.capsLoad) await NG.AI.capsLoad(false);
      if (!ready() || !token() || DB.frozen || !base()) return false;
      await flush();
      var n = told, ids = waits().map(function (m) { return m.cr.id; }), r = await req('GET', admin() || !ids.length ? '' : '?ids=' + ids.map(encodeURIComponent).join(','));
      if (!r.ok) { if (r.status === 404 || r.status === 405) gone(); return false; }
      if (n === told) take(r.j, true);   // 묻는 사이에 대표가 누른 것의 답이 왔으면, 이 답은 누르기 전의 것이다
      return true;
    })().catch(function () { return false; });
    return syncP.then(function (v) { syncP = null; return v; });
  }

  // 대표 계정이 누른 것: 바로 보내고 되었는지 돌려준다(모아 두지 않는다)
  async function tell(body) { var r = await req('POST', '', body); if (r.ok) { told++; take(r.j, false); } return r.ok; }

  var Cnt = NG.Cnt = {
    onChange: null,   // app.js 가 단다. { ok: 횟수가 바뀐 회원들, no: 거절된 회원들, fresh: 새로 들어온 요청 수(대표), lock: 잠금이 바뀌었는가 }
    load: load, flush: flush, sync: sync, admin: admin, ready: ready, locked: locked, queued: queued,
    // 이 폰에서 이 회원의 횟수를 고치려면 요청을 보내야 하는가
    asks: function (m) { return ready() && !admin() && !(m && m.sample); },
    waiting: function () { return q.length; },
    // 앱이 5초마다, 그리고 앱으로 돌아올 때(back) 부른다. 서버에 물을 때가 되었으면 묻는다. 수업 중에는 묻지 않는다
    look: function (back) {
      if (!S.ready || M.live() || (g.navigator && navigator.onLine === false) || (g.document && document.visibilityState === 'hidden')) return;
      var t = Date.now() - asked;
      if (t > (!ready() ? RARE : back ? NEAR : q.length || waits().length || admin() ? OFTEN : RARE)) sync();   // 승인 길이 없는 서버면 새 서버가 되었는지만 드물게 본다
    },
    // 횟수를 고쳐 달라고 요청한다 → 'ok' 바로 고쳤다(잠금이 풀려 있다) · 'wait' 대표의 답을 기다린다 · 'off' 아직 보내지 못했다 · 'bad' 서버가 받지 않았다 · '' 보내는 사이에 거두었거나 다시 요청했다
    ask: async function (m, total, used, why) {
      Cnt.cancel(m);
      var id = M.askCount(m.id, total, used, why).id;
      send(askOf(m)); await flush();
      return fixed(id) ? 'ok' : !m.cr || m.cr.id !== id ? '' : m.cr.st !== 'wait' ? m.cr.st : queued(id) ? 'off' : 'wait';
    },
    // 기다리는 요청을 거두거나, 거절된 요청을 치운다
    cancel: function (m) {
      var c = m && m.cr; if (!c) return;
      delete m.cr; M.putMember(m);
      if (c.st === 'wait') drop(c.id);
    },
    // 횟수가 달라진 일을 적어 보낸다. k = add 등록 추가 · undo 차감 취소 · conf 서명도 녹음도 없이 확인 · reg 처음 적은 횟수 · del 회원 자료를 지움 · fix 바로 고침 · imp 백업 파일로 바뀜 · crm CRM 의 횟수에 맞춤
    log: function (k, m, o) {
      if (!ready() || !m || m.sample) return;
      var it = Object.assign({ id: U.uid('e'), k: k, mkey: m.id, name: String(m.name || '').slice(0, 30), at: Date.now() }, o), last = q[q.length - 1];
      ['was', 'to'].forEach(function (x) { if (it[x]) it[x] = pair(it[x]); });
      if (it.why) it.why = String(it.why).slice(0, 60);
      if (last && last.op === 'log' && last !== flying && mine(last) && last.items.length < 20 && JSON.stringify(last).length < 2200) { last.items.push(it); saveQ(); } else send({ op: 'log', items: [it] });   // 서버는 한 번에 스무 줄, 8KB 까지 받는다
      later(1500);
    },
    // 자료를 통째로 바꾸거나 합치기 전에 부르고, 끝난 뒤 돌려받은 함수를 부르면 횟수가 달라지거나 없어진 회원을 적고, 바꾼 자료에 없는 요청은 거둔다(승인해도 고칠 회원이 없다)
    watch: function () {
      var l = S.members.map(function (m) { return { m: m, n: Cnt.now(m.id), cr: m.cr }; });
      return function () {
        l.forEach(function (x) {
          var b = Cnt.now(x.m.id), m = M.member(x.m.id), c = x.cr;
          if (c && c.st === 'wait' && !(m && m.cr && m.cr.id === c.id) && !fixed(c.id)) drop(c.id);
          if (!x.n.t && !x.n.u) return;
          if (!m) Cnt.log('del', x.m, { was: x.n }); else if (x.n.t !== b.t || x.n.u !== b.u) Cnt.log('imp', x.m, { was: x.n, to: b });
        });
      };
    },
    now: function (mid) { var p = M.pack(mid); return { t: p.total, u: p.used }; },
    // ---- 대표 계정 ----
    all: function () { return (box || []).filter(function (x) { return x.st !== 'cx'; }).sort(function (a, b) { return a.rv - b.rv; }); },   // 요청 모두(답한 것도 두 달 동안 있다). done 이 없으면 승인했어도 그 폰이 아직 고치지 않은 것이다
    heard: function () { return !!box; },
    owns: function () { return own; },
    decide: function (ids, yes, why) { return tell({ op: 'decide', ids: ids, yes: yes, why: why || '' }); },
    lock: function (on) { return tell({ op: 'lock', on: on }); },
    wipe: function (mk) { return tell({ op: 'wipe', mkey: mk }); },
    ym: function (back) { var d = new Date(Date.now() + 32400000); return U.ymd(new Date(d.getUTCFullYear(), d.getUTCMonth() - (back || 0), 1)).replace('-', '').slice(0, 6); },   // 한국시간의 연월(back 달 앞) '202612'
    month: async function (ym) { var r = await req('GET', '?log=' + ym); return r.ok && Array.isArray(r.j.log) ? r.j.log : null; }   // 그 달에 달라진 횟수. 못 읽으면 null
  };
  try { g.addEventListener('online', function () { if (S.ready && !M.live()) sync().then(function () { if (q.length) flush(); }); }); } catch (e) { }   // 자료를 되살리는 동안(S.ready 전)에는 저장소의 값을 읽지 않는다
  NG.F = NG.F || {}; NG.F.count = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
