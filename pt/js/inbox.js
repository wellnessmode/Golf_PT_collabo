/* 내셔널짐 PT 수업일지 — 지점 인바디 PC에서 측정값 받기
   지점 공용 PC의 인바디 자동 업로드 프로그램(agent/inbody)이 측정값을 저장 서버의 pti/<id>.json 에 암호화해 올린다.
   이 앱은 연결 코드(NGIB1.<id>.<열쇠>)로 그 파일을 읽어 풀고, 이 기기 회원과 맞춘다.
   - 로그인한 폰은 지점 연결 코드를 저장 서버(/pt-ib, 로그인 토큰이 있어야 읽고 씀)와 맞춘다.
     한 폰에서 코드를 한 번 넣으면 로그인한 다른 폰은 앱을 열 때 저절로 받아 연결된다.
   - 번호가 같은 회원이 1명이면 그 회원 인바디 기록에 바로 넣는다.
   - 번호(없으면 이름)가 맞는 회원이 없으면 회원으로 새로 등록하고 넣는다(표시: 인바디로 등록).
   - 같은 번호 회원이 여러 명이거나, 이 기기에서 지운 회원이거나, 이름·번호가 모두 없으면 오늘 화면의 인바디 대기함에 남긴다.
   - 연결 코드·숨긴 목록은 이 기기에 두고 백업 파일에 담지 않는다(DB DEVICE_KV).
   - 지운 회원은 번호와 이름을 그대로 두지 않고 표식으로 바꾸어 남긴다(대조하는 데에만 쓴다. 번호를 하나씩 넣어 보면 맞출 수 있으므로 암호는 아니다). 인바디를 쓰지 않는 기기에는 그것도 남기지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, S = NG.S;
  var CODE_RE = /^NGIB1\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;
  var GAP = 2 * 60000, MAX_CODES = 3, SHOW_DAYS = 30;
  var conf = { codes: [] }, hide = {}, gone = {}, items = [], loaded = null, busy = null, last = 0, syncing = null;

  // 저장해 둔 목록을 읽은 뒤에 적는다(읽기 전에 적으면 앞서 넣거나 숨긴 것을 덮어쓴다). 읽지 못했으면 적지 않고 두었다가 다시 해 본다.
  var putT = {};
  function put1(key, get) {
    load().then(function () { return DB.kvSet(key, get()).catch(function () { }); }, function () {
      if (!putT[key] && !DB.frozen) putT[key] = setTimeout(function () { delete putT[key]; put1(key, get); }, 10000);
    });
  }
  function save() { put1('ib', function () { return conf; }); }
  function saveHide() { put1('ibHide', function () { return hide; }); }
  // fresh = 방금 더한 표식. 인바디를 연결하지 않은 기기면(읽어 봐야 안다) 도로 뺀다
  function saveGone(fresh) { put1('ibGone', function () { if (fresh && !conf.codes.length) fresh.forEach(function (k) { delete gone[k]; }); return gone; }); }
  // 지운 사람의 번호·이름을 눈으로는 알아볼 수 없게 바꾼 표식. 같은 사람이면 늘 같다
  function mark(t) {
    var a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return '#' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function wasGone(t) { return !!gone[mark(t)]; }
  // 적어 둔 것을 더한다. 2.1.0 까지는 번호와 이름을 그대로 적었다: 표식으로 바꾸고, 바꾼 것이 있으면 참
  function takeGone(v) {
    var old = false;
    if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { var x = k.charAt(0) === '#' ? k : mark(k); if (x !== k) old = true; gone[x] = Math.max(gone[x] || 0, Number(v[k]) || 1); });
    return old;
  }
  // 읽지 못하면 '없음'으로 보지 않고 실패로 돌려준다(다음에 부르면 다시 읽는다)
  function load() {
    if (!loaded) {
      var p = loaded = Promise.all([DB.kvGet('ib'), DB.kvGet('ibHide'), DB.kvGet('ibGone')]).then(function (v) {
        if (v[0] && Array.isArray(v[0].codes)) conf = { codes: v[0].codes.filter(function (c) { return c && CODE_RE.test(c.code); }).slice(0, MAX_CODES) };
        if (v[1] && typeof v[1] === 'object') hide = Object.assign({}, v[1], hide);
        if (takeGone(v[2])) saveGone();
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  function digits(s) { var d = String(s == null ? '' : s).replace(/\D/g, ''); if (d.indexOf('82') === 0 && d.length >= 11) d = '0' + d.slice(2); return d; }
  function nameOf(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 30); }
  function nkey(s) { return nameOf(s).replace(/\s/g, '').toLowerCase(); }
  function fmtPhone(p) { return p.length === 11 ? p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7) : p.length === 10 ? p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6) : p; }
  function u8b64u(u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function parse(code) { var m = CODE_RE.exec(String(code || '').trim()); return m ? { id: m[1], key: m[2] } : null; }
  function base() { var c = g.APP_CONFIG || {}; return String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); }
  function subtle() { return g.crypto && g.crypto.subtle; }

  // 받은편지함 한 파일을 읽어 푼다. AES-256-GCM, 추가 인증 자료 'NGIB1:'+id (agent/inbody 와 같은 약속)
  async function open(pc, box) {
    if (!box || box.v !== 1 || !box.iv || !box.ct) throw new Error('받은편지함 형식이 다릅니다');
    var sb = subtle(); if (!sb) throw new Error('이 브라우저는 암호 풀기를 지원하지 않습니다');
    var key = await sb.importKey('raw', b64u(pc.key), { name: 'AES-GCM' }, false, ['decrypt']);
    var pt;
    try { pt = await sb.decrypt({ name: 'AES-GCM', iv: b64u(box.iv), additionalData: new TextEncoder().encode('NGIB1:' + pc.id), tagLength: 128 }, key, b64u(box.ct)); }
    catch (e) { throw new Error('연결 코드가 맞지 않습니다'); }
    var o = JSON.parse(new TextDecoder().decode(pt));
    if (!o || !Array.isArray(o.items)) throw new Error('받은편지함 내용이 이상합니다');
    return o;
  }
  async function readOne(c) {
    var pc = parse(c.code), b = base();
    if (!pc || !/^https:\/\//.test(b)) throw new Error('연결 코드나 서버 주소가 맞지 않습니다');
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    try {
      var r = await fetch(b + '/pti/' + pc.id + '.json', { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined });
      if (r.status === 404) return { branch: '', items: [], at: '' };
      if (!r.ok) throw new Error('서버 오류(' + r.status + ')');
      return await open(pc, await r.json());
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('응답 시간 초과'); if (e && e.name === 'TypeError') throw new Error('인터넷 연결을 확인하세요'); throw e; }
    finally { if (tm) clearTimeout(tm); }
  }

  // ---- 회원 맞추기 ----
  function imported(k) { return S.inbody.some(function (r) { return r.k === k || r.id === 'ib' + k; }); }
  function toRec(it, mid) {
    var r = it.rec || {};
    return { id: 'ib' + it.k, memberId: mid, date: r.date, time: r.time || '', weight: num(r.w), smm: num(r.smm), fatMass: num(r.bfm), fatPct: num(r.pbf), bmi: num(r.bmi), bmr: num(r.bmr), visceral: num(r.vfl), score: num(r.score), memo: '인바디 PC' + (it.branch ? ' · ' + it.branch : ''), src: 'auto', k: it.k };
  }
  function num(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : null; }
  function live() { return S.members.filter(function (m) { return !m.sample && !m.archived; }); }
  function phoneOf(it) { var p = digits(it.who && it.who.phone); return /^01\d{8,9}$/.test(p) ? p : ''; }
  function matches(it) {
    var p = phoneOf(it);
    if (!p) return [];
    return live().filter(function (m) { return digits(m.phone) === p; });
  }
  // 이 측정을 어디에 넣을지: {mid} 회원에게 / {make} 새로 등록 / {why} 대기함(many·gone·none)
  function target(it) {
    var p = phoneOf(it), nm = nameOf(it.who && it.who.name);
    if (p) {
      var ms = matches(it);
      if (ms.length === 1) return { mid: ms[0].id };
      if (ms.length > 1) return { why: 'many' };
      return wasGone('p:' + p) ? { why: 'gone' } : { make: true };
    }
    if (!nm) return { why: 'none' };
    // 번호 없이 이름만 있으면: 이름이 같은 회원이 1명이고 그 회원에게 번호가 없을 때만 넣는다
    var ns = live().filter(function (m) { return nkey(m.name) === nkey(nm); });
    if (ns.length === 1) return digits(ns[0].phone) ? { why: 'many' } : { mid: ns[0].id };
    if (ns.length > 1) return { why: 'many' };
    return wasGone('n:' + nkey(nm)) ? { why: 'gone' } : { make: true };
  }
  function make(it) {
    var p = phoneOf(it), nm = nameOf(it.who && it.who.name);
    var m = NG.M.addMember({ name: nm || ('이름 없음 ' + p.slice(-4)), phone: p ? fmtPhone(p) : '', memo: '' }, 0);
    m.src = 'inbody'; m.ibAt = Date.now(); if (it.branch) m.ibBranch = String(it.branch).slice(0, 20);
    NG.M.putMember(m);
    return m;
  }
  function put(it, mid) {
    var rec = toRec(it, mid);
    S.inbody.push(rec);
    try { DB.put('inbody', rec).catch(function () { }); } catch (e) { }
    return rec;
  }
  var made = 0;
  // 받은 측정을 이 기기 회원에게 넣고, 없는 사람은 회원으로 등록한다. 넣은 건수를 돌려준다(새로 등록한 수는 made).
  function apply() {
    var n = 0; made = 0;
    items.slice().sort(function (a, b) { var p = a.rec.date + (a.rec.time || ''), q = b.rec.date + (b.rec.time || ''); return p < q ? -1 : p > q ? 1 : 0; }).forEach(function (it) {
      if (hide[it.k] || imported(it.k) || !it.rec) return;
      var t = target(it);
      if (t.make) { t.mid = make(it).id; made++; }
      if (t.mid) { put(it, t.mid); n++; }
    });
    return n;
  }
  function cutDay() { return new Date(Date.now() - SHOW_DAYS * 86400000 + 9 * 3600000).toISOString().slice(0, 10); }
  // 대기함: 같은 번호(이름) 회원 여러 명 / 이 기기에서 지운 회원 / 이름·번호 없음
  function pending() {
    var cut = cutDay(), mine = [], none = [];
    items.forEach(function (it) {
      if (hide[it.k] || imported(it.k) || !it.rec || it.rec.date < cut) return;
      var t = target(it), p = digits(it.who && it.who.phone);
      if (!t.why) return;
      var row = { k: it.k, name: (it.who && it.who.name) || '', tail: p.length >= 4 ? p.slice(-4) : '', date: it.rec.date, time: it.rec.time || '', branch: it.branch || '', reason: t.why };
      (t.why === 'none' ? none : mine).push(row);
    });
    var by = function (a, b) { var p = a.date + a.time, q = b.date + b.time; return p < q ? 1 : p > q ? -1 : 0; };
    return { mine: mine.sort(by), none: none.sort(by) };
  }

  async function fetchAll(force) {
    await load();
    // 회원을 아직 읽지 않았거나(읽지 못했거나) 다른 창이 이어받았다: 지금 맞추면 있는 회원을 새 회원으로 또 등록한다
    if (!conf.codes.length || S.ready === false || DB.frozen) return { ok: true, added: 0, skipped: true };
    if (busy) return busy;
    if (!force && Date.now() - last < GAP) return { ok: true, added: 0, skipped: true };
    busy = (async function () {
      last = Date.now();
      var all = [], seen = {}, bad = 0;
      for (var i = 0; i < conf.codes.length; i++) {
        var c = conf.codes[i];
        try {
          var o = await readOne(c);
          c.branch = String(o.branch || c.branch || '').slice(0, 20); c.at = Date.now(); c.n = o.items.length; c.err = ''; c.boxAt = o.at || '';
          o.items.forEach(function (it) { if (it && it.k && /^[0-9a-f]{8,40}$/.test(it.k) && it.rec && /^\d{4}-\d{2}-\d{2}$/.test(it.rec.date) && !seen[it.k]) { seen[it.k] = 1; it.branch = c.branch; all.push(it); } });
        } catch (e) { c.err = (e && e.message) || '받지 못함'; c.at = Date.now(); bad++; }
      }
      // 읽지 못한 지점의 지난 측정은 그대로 둔다
      items.forEach(function (it) { if (!seen[it.k] && conf.codes.some(function (c) { return c.err && c.branch === it.branch; })) { seen[it.k] = 1; all.push(it); } });
      items = all; save();
      var added = apply();
      return { ok: !bad, added: added, made: made };
    })();
    try { var r = await busy; busy = null; if (IB.onChange) try { IB.onChange(r); } catch (e) { } return r; }
    finally { busy = null; }
  }

  // ---- 저장 서버와 연결 코드 맞추기(로그인한 폰끼리) ----
  async function req(url, opt) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    try { opt.signal = ctl ? ctl.signal : undefined; opt.credentials = 'omit'; opt.cache = 'no-store'; return await fetch(url, opt); }
    catch (e) { if (e && e.name === 'AbortError') throw new Error('응답 시간 초과'); throw new Error('인터넷 연결을 확인하세요'); }
    finally { if (tm) clearTimeout(tm); }
  }
  function tok() { return NG.Auth && NG.Auth.token ? NG.Auth.token() : ''; }
  async function pushCodes(codes) {
    var t = tok(), b = base(); if (!t || !codes.length || !/^https:\/\//.test(b)) return false;
    try { var r = await req(b + '/pt-ib', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-PT-Token': t }, body: JSON.stringify({ codes: codes }) }); return r.ok; }
    catch (e) { return false; }
  }
  async function dropCode(id) {
    var t = tok(), b = base(); if (!t || !/^https:\/\//.test(b)) return false;
    try { var r = await req(b + '/pt-ib?id=' + encodeURIComponent(id), { method: 'DELETE', headers: { 'X-PT-Token': t } }); return r.ok; }
    catch (e) { return false; }
  }
  // 서버에 있는 코드는 이 폰에 넣고, 이 폰에만 있는 코드는 서버에 올린다. 돌려주는 값: {ok, got(새로 받은 수), sent}
  async function sync() {
    if (syncing) return syncing;
    syncing = (async function () {
      if (S.ready === false || DB.frozen) return { ok: false, got: 0, sent: 0 };
      await load();
      var t = tok(), b = base();
      if (!t || !/^https:\/\//.test(b)) return { ok: false, got: 0, sent: 0 };
      var r;
      try { r = await req(b + '/pt-ib', { method: 'GET', headers: { 'X-PT-Token': t } }); } catch (e) { return { ok: false, got: 0, sent: 0 }; }
      if (!r.ok) return { ok: false, got: 0, sent: 0, status: r.status };
      var j = null; try { j = await r.json(); } catch (e) { j = null; }
      var srv = (j && Array.isArray(j.codes) ? j.codes : []).filter(function (c) { return parse(c); });
      var srvIds = srv.map(function (c) { return parse(c).id; }), got = 0;
      srv.forEach(function (c) {
        var p = parse(c);
        if (!conf.codes.some(function (x) { var q = parse(x.code); return q && q.id === p.id; }) && conf.codes.length < MAX_CODES) { conf.codes.push({ code: c }); got++; }
      });
      var mine = conf.codes.map(function (c) { return c.code; }).filter(function (c) { var p = parse(c); return p && srvIds.indexOf(p.id) < 0; });
      var sent = mine.length && await pushCodes(mine) ? mine.length : 0;
      if (got) { save(); await fetchAll(true); }
      return { ok: true, got: got, sent: sent };
    })();
    try { return await syncing; } finally { syncing = null; }
  }

  var IB = NG.IB = {
    onChange: null,
    load: load,
    on: function () { return conf.codes.length > 0; },
    codes: function () { return conf.codes.map(function (c) { var p = parse(c.code); return { id: p ? p.id : '', branch: c.branch || '', at: c.at || 0, n: c.n || 0, err: c.err || '' }; }); },
    valid: function (code) { return !!parse(code); },
    add: async function (code) {
      await load();
      code = String(code || '').trim();
      var p = parse(code); if (!p) return { ok: false, why: 'NGIB1. 로 시작하는 연결 코드 한 줄을 그대로 붙여 넣으세요.' };
      if (conf.codes.some(function (c) { var q = parse(c.code); return q && q.id === p.id; })) return { ok: false, why: '이미 넣은 연결 코드입니다.' };
      if (conf.codes.length >= MAX_CODES) return { ok: false, why: '연결 코드는 ' + MAX_CODES + '개까지 넣을 수 있습니다.' };
      conf.codes.push({ code: code }); save();
      var shared = await pushCodes([code]);
      var r = await fetchAll(true);
      return { ok: true, read: r.ok, added: r.added, shared: shared };
    },
    remove: async function (id) {
      await load();
      conf.codes = conf.codes.filter(function (c) { var p = parse(c.code); return !p || p.id !== id; });
      save(); items = []; last = 0;
      await dropCode(id);
      if (conf.codes.length) await fetchAll(true);
    },
    fetch: fetchAll,
    pending: pending,
    count: function () { var p = pending(); return p.mine.length + p.none.length; },
    item: function (k) { for (var i = 0; i < items.length; i++) if (items[i].k === k) return items[i]; return null; },
    // 트레이너가 고른 회원에게 넣는다
    assign: function (k, mid) {
      var it = IB.item(k), m = NG.M.member(mid);
      if (!it || !m) return { ok: false, why: '측정이나 회원을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      return { ok: true, rec: put(it, mid) };
    },
    // 대기함의 측정으로 회원을 새로 등록하고 넣는다(지운 회원을 다시 등록할 때)
    register: function (k) {
      var it = IB.item(k); if (!it) return { ok: false, why: '측정을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      var p = phoneOf(it), nm = nameOf(it.who && it.who.name);
      if (p) delete gone[mark('p:' + p)]; if (nm) delete gone[mark('n:' + nkey(nm))]; saveGone();
      var m = make(it); put(it, m.id); apply();
      return { ok: true, member: m };
    },
    // 회원을 지울 때: 자동으로 넣은 측정은 다시 들어오지 않게, 그 사람은 다시 자동 등록하지 않게 기억한다
    dropMember: function (m) {
      if (!m) return;
      S.inbody.forEach(function (r) { if (r.memberId === m.id && r.k) hide[r.k] = Date.now(); });
      var p = digits(m.phone), l = [];
      if (/^01\d{8,9}$/.test(p)) l.push(mark('p:' + p));
      if (m.name) l.push(mark('n:' + nkey(m.name)));
      l = l.filter(function (k) { return !gone[k]; });
      l.forEach(function (k) { gone[k] = Date.now(); });
      saveHide(); saveGone(l);
    },
    // 백업 파일로 바꾼 뒤: 파일에 있던 표식과 이 기기의 표식을 합친다(지운 회원을 다시 자동 등록하지 않게)
    moved: function () { return DB.kvGet('ibGone').then(function (v) { takeGone(v); saveGone(); }, function () { }); },
    made: function () { return made; },
    // 로그인한 폰끼리 연결 코드 맞추기
    sync: sync,
    dismiss: function (k) { hide[k] = Date.now(); saveHide(); },
    // 자동으로 들어온 기록을 지우면 다시 들어오지 않게 숨긴다
    forget: function (rec) { if (rec && rec.k) { hide[rec.k] = Date.now(); saveHide(); } },
    apply: apply,
    _t: { open: open, parse: parse, digits: digits, target: target, mark: mark, set: function (x) { items = x; }, reset: function () { conf = { codes: [] }; hide = {}; gone = {}; items = []; loaded = null; last = 0; made = 0; } }
  };
  if (g.addEventListener) g.addEventListener('online', function () { sync().then(function (r) { if (!(r && r.got) && conf.codes.length) fetchAll(true); }, function () { }); });
  NG.F = NG.F || {}; NG.F.inbox = '2.2.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
