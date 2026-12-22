/* 내셔널짐 PT 수업일지 — 로그인
   계정은 네 사람(오경석·이하은·최현승·이상렬). 저장 서버(/pt-auth)가 비밀번호를 확인하고 30일짜리 토큰을 준다.
   처음 로그인할 때 각자 비밀번호를 정한다(미리 나눠 주는 비밀번호 없음). 최현승 계정은 다른 선생님 계정을 초기화할 수 있다. 토큰은 이 기기 localStorage 'ngpt_auth' 에만 두고 백업 파일에 담지 않는다.
   저장 서버가 아직 새 버전이 아니거나 처음 비밀번호가 서버에 없으면, 고른 이름으로 비밀번호 없이 들어가고(pending)
   서버가 준비되면 다음에 앱을 열 때 로그인 화면이 나온다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var USERS = ['오경석', '이하은', '최현승', '이상렬'];
  var ADMIN = '최현승';
  var LS = 'ngpt_auth';
  var REFRESH_AFTER = 24 * 3600 * 1000;   // 하루에 한 번까지 토큰을 새로 받음(30일 동안 안 열면 다시 로그인)
  var st = null;

  function read() {
    try { var o = JSON.parse(g.localStorage.getItem(LS) || 'null'); if (o && USERS.indexOf(o.u) >= 0) return o; } catch (e) { }
    return null;
  }
  function write(o) { st = o; try { if (o) g.localStorage.setItem(LS, JSON.stringify(o)); else g.localStorage.removeItem(LS); } catch (e) { } }
  function base() { var c = g.APP_CONFIG || {}; return String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); }
  function valid(o) { return !!(o && o.token && Number(o.exp) > Date.now()); }
  async function req(body, tok) {
    var b = base(); if (!/^https:\/\//.test(b)) throw new Error('저장 서버 설정이 없습니다.');
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    var h = { 'Content-Type': 'application/json' }; if (tok) h['X-PT-Token'] = tok;
    var r;
    try { r = await fetch(b + '/pt-auth', { method: 'POST', headers: h, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', signal: ctl ? ctl.signal : undefined }); }
    catch (e) { var x = new Error(e && e.name === 'AbortError' ? '응답 시간 초과' : '인터넷 연결을 확인하세요.'); x.net = true; throw x; }
    finally { if (tm) clearTimeout(tm); }
    var j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, j: j || {} };
  }
  // 옛 저장 서버: /pt-auth 를 모름(쓰기 경로로 보고 401 unauthorized, 또는 404·405)
  function oldServer(r) { return r.status === 404 || r.status === 405 || (r.status === 401 && r.j.error === 'unauthorized'); }

  var Auth = NG.Auth = {
    USERS: USERS,
    load: function () { st = read(); return st; },
    user: function () { if (!st) st = read(); return st ? st.u : ''; },
    // 들어가도 되는 상태: 토큰이 살아 있거나, 서버 준비 전(pending)
    ok: function () { if (!st) st = read(); return !!(st && (valid(st) || st.pending)); },
    pending: function () { if (!st) st = read(); return !!(st && st.pending); },
    token: function () { if (!st) st = read(); return valid(st) ? st.token : ''; },
    isAdmin: function () { return Auth.user() === ADMIN && !!Auth.token(); },
    // 결과: {ok, must} | {ok:false, why} | {ok:true, pending:true}
    // 이름을 고르면: 아직 비밀번호를 정하지 않은 계정이면 {first:true}. 옛 서버·인터넷 끊김이면 {}
    state: async function (u) {
      if (USERS.indexOf(u) < 0) return {};
      try { var r = await req({ op: 'state', u: u }); if (r.status === 200 && r.j.ok) return { first: !!r.j.first }; } catch (e) { }
      return {};
    },
    // 최현승 계정만: 다른 선생님 계정 초기화(그 선생님은 다음 로그인 때 비밀번호를 새로 정함)
    reset: async function (t) {
      var tok = Auth.token(); if (!tok || Auth.user() !== ADMIN) return { ok: false, why: '최현승 계정으로 로그인해야 합니다.' };
      var r; try { r = await req({ op: 'reset', t: t }, tok); } catch (e) { return { ok: false, why: e.message }; }
      if (r.status === 200 && r.j.ok) return { ok: true };
      return { ok: false, why: r.j.detail || '초기화하지 못했습니다(' + r.status + ').' };
    },
    login: async function (u, p) {
      if (USERS.indexOf(u) < 0) return { ok: false, why: '이름을 고르세요.' };
      if (!p) return { ok: false, why: '비밀번호를 넣으세요.' };
      var r;
      try { r = await req({ op: 'login', u: u, p: p }); }
      catch (e) { return { ok: false, why: e.net ? '처음 로그인은 인터넷이 연결된 상태에서 해야 합니다. ' + e.message : e.message }; }
      if (oldServer(r) || (r.status === 503 && r.j.error === 'not-ready')) {
        write({ u: u, pending: true, at: Date.now() });
        return { ok: true, pending: true };
      }
      if (r.status === 200 && r.j.ok && r.j.must) return { ok: true, must: true, first: !!r.j.first };
      if (r.status === 200 && r.j.ok && r.j.token) { write({ u: u, token: r.j.token, exp: r.j.exp, at: Date.now() }); return { ok: true }; }
      return { ok: false, why: r.j.detail || (r.status === 401 ? '비밀번호가 맞지 않습니다.' : '로그인하지 못했습니다(' + r.status + ').') };
    },
    change: async function (u, p, n) {
      if (USERS.indexOf(u) < 0) return { ok: false, why: '이름이 없습니다.' };
      if (String(n || '').length < 6) return { ok: false, why: '비밀번호는 6자 이상으로 정해 주세요.' };
      var r;
      try { r = await req({ op: 'change', u: u, p: p, n: n }); }
      catch (e) { return { ok: false, why: e.message }; }
      if (r.status === 200 && r.j.ok && r.j.token) { write({ u: u, token: r.j.token, exp: r.j.exp, at: Date.now() }); return { ok: true }; }
      return { ok: false, why: r.j.detail || (r.status === 401 ? '지금 비밀번호가 맞지 않습니다.' : '바꾸지 못했습니다(' + r.status + ').') };
    },
    logout: function () { write(null); },
    // 앱을 열 때: 토큰을 하루 한 번 새로 받고, 비밀번호가 바뀌어 무효가 된 토큰이면 로그인 화면으로. 서버 준비 전이면 준비됐는지 본다.
    // 돌려주는 값: 'out' 이면 로그인 화면으로 가야 함
    check: async function () {
      st = read();
      if (!st) return 'out';
      if (st.pending) {
        try {
          var r0 = await req({ op: 'ping' });
          if (r0.status === 200 && r0.j.ready) { write(null); return 'out'; }
        } catch (e) { }
        return 'pending';
      }
      if (!valid(st)) { write(null); return 'out'; }
      if (Date.now() - (Number(st.at) || 0) < REFRESH_AFTER) return 'ok';
      try {
        var r = await req({ op: 'refresh' }, st.token);
        if (r.status === 200 && r.j.token) { write({ u: st.u, token: r.j.token, exp: r.j.exp, at: Date.now() }); return 'ok'; }
        if (r.status === 401 && r.j.error === 'unauthorized') { write(null); return 'out'; }
      } catch (e) { }
      return 'ok';   // 인터넷이 안 되면 가진 토큰으로 계속
    },
    // 대표 계정만: AI 토큰 사용량(최근 31일)
    usage: async function () {
      var t = Auth.token(); if (!t || Auth.user() !== ADMIN) throw new Error('최현승 계정으로 로그인해야 볼 수 있습니다.');
      var r;
      try { r = await fetch(base() + '/pt-usage', { headers: { 'X-PT-Token': t }, credentials: 'omit', cache: 'no-store' }); }
      catch (e) { throw new Error('인터넷 연결을 확인하세요.'); }
      if (r.status === 404) throw new Error('저장 서버를 새 버전으로 바꾼 뒤부터 볼 수 있습니다.');
      if (!r.ok) throw new Error('불러오지 못했습니다(' + r.status + ').');
      return r.json();
    },
    _t: { oldServer: oldServer, write: write, read: read }
  };
  NG.F = NG.F || {}; NG.F.auth = '2.0.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
