/* 내셔널짐 PT 수업일지 — 지점 인바디 PC에서 측정값 받기
   지점 공용 PC의 인바디 자동 업로드 프로그램(agent/inbody)이 측정값을 저장 서버의 pti/<id>.json 에 암호화해 올린다.
   이 앱은 연결 코드(NGIB1.<id>.<열쇠>)로 그 파일을 읽어 풀고, 이 기기 회원과 맞춘다.
   - 연결은 8자리 '연결 번호' 한 번으로 한다. 코드가 있는 폰에서 번호를 만들면, 번호로 암호화한 코드가
     서버 ptj/ 에 한 번만 저장되고, 다른 폰은 번호를 넣으면 POST /pti-join 으로 받아 풀어 연결된다.
   - 번호가 같은 회원이 1명이면 그 회원 인바디 기록에 바로 넣는다.
   - 번호(없으면 이름)가 맞는 회원이 없으면 회원으로 새로 등록하고 넣는다(표시: 인바디로 등록).
   - 같은 번호 회원이 여러 명이거나, 이 기기에서 지운 회원이거나, 이름·번호가 모두 없으면 오늘 화면의 인바디 대기함에 남긴다.
   - 연결 코드·연결 번호·숨긴 목록은 이 기기에만 두고 백업 파일에 담지 않는다(DB DEVICE_KV). */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, S = NG.S;
  var CODE_RE = /^NGIB1\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;
  var GAP = 2 * 60000, MAX_CODES = 3, SHOW_DAYS = 30;
  var PIN_ITER = 150000;
  var conf = { codes: [] }, hide = {}, gone = {}, pins = {}, items = [], loaded = null, busy = null, last = 0;

  function kv(k) { try { return Promise.resolve(DB.kvGet(k)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }
  function save() { try { DB.kvSet('ib', conf).catch(function () { }); } catch (e) { } }
  function saveHide() { try { DB.kvSet('ibHide', hide).catch(function () { }); } catch (e) { } }
  function saveGone() { try { DB.kvSet('ibGone', gone).catch(function () { }); } catch (e) { } }
  function savePins() { try { DB.kvSet('ibPins', pins).catch(function () { }); } catch (e) { } }
  function load() {
    if (!loaded) loaded = Promise.all([kv('ib'), kv('ibHide'), kv('ibGone'), kv('ibPins')]).then(function (v) {
      if (v[0] && Array.isArray(v[0].codes)) conf = { codes: v[0].codes.filter(function (c) { return c && CODE_RE.test(c.code); }).slice(0, MAX_CODES) };
      if (v[1] && typeof v[1] === 'object') hide = v[1];
      if (v[2] && typeof v[2] === 'object') gone = v[2];
      if (v[3] && typeof v[3] === 'object' && /^\d{8}$/.test(v[3].pin || '')) pins = v[3];
    });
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
      return gone['p:' + p] ? { why: 'gone' } : { make: true };
    }
    if (!nm) return { why: 'none' };
    // 번호 없이 이름만 있으면: 이름이 같은 회원이 1명이고 그 회원에게 번호가 없을 때만 넣는다
    var ns = live().filter(function (m) { return nkey(m.name) === nkey(nm); });
    if (ns.length === 1) return digits(ns[0].phone) ? { why: 'many' } : { mid: ns[0].id };
    if (ns.length > 1) return { why: 'many' };
    return gone['n:' + nkey(nm)] ? { why: 'gone' } : { make: true };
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
    if (!conf.codes.length) return { ok: true, added: 0, skipped: true };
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

  // ---- 연결 번호(8자리) ----
  // 파일 이름 = sha256('NGPJ1:'+번호). 내용 = PBKDF2(번호) 열쇠로 AES-GCM 암호화한 {v:1, codes:[연결 코드…]}
  async function pinHash(pin) {
    var d = await subtle().digest('SHA-256', new TextEncoder().encode('NGPJ1:' + pin));
    return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  async function pinKey(pin, salt, iter) {
    var sb = subtle(), base = await sb.importKey('raw', new TextEncoder().encode('NGPJ1:' + pin), 'PBKDF2', false, ['deriveKey']);
    return sb.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function pinSeal(pin, codes) {
    var salt = g.crypto.getRandomValues(new Uint8Array(16)), iv = g.crypto.getRandomValues(new Uint8Array(12));
    var key = await pinKey(pin, salt, PIN_ITER);
    var ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode('NGPJ1'), tagLength: 128 }, key, new TextEncoder().encode(JSON.stringify({ v: 1, codes: codes, at: new Date().toISOString() })));
    return { v: 1, it: PIN_ITER, salt: u8b64u(salt), iv: u8b64u(iv), ct: u8b64u(new Uint8Array(ct)) };
  }
  async function pinOpen(pin, box) {
    if (!box || box.v !== 1 || !box.salt || !box.iv || !box.ct) throw new Error('연결 번호 파일 형식이 다릅니다');
    var iter = Math.min(Math.max(parseInt(box.it, 10) || PIN_ITER, 10000), 2000000);
    var key = await pinKey(pin, b64u(box.salt), iter), pt;
    try { pt = await subtle().decrypt({ name: 'AES-GCM', iv: b64u(box.iv), additionalData: new TextEncoder().encode('NGPJ1'), tagLength: 128 }, key, b64u(box.ct)); }
    catch (e) { throw new Error('연결 번호가 맞지 않습니다'); }
    var o = JSON.parse(new TextDecoder().decode(pt));
    return (o && Array.isArray(o.codes) ? o.codes : []).filter(function (c) { return CODE_RE.test(String(c)); }).slice(0, MAX_CODES);
  }
  function randPin() {
    for (;;) {   // 0~99,999,999 고르게(나머지 치우침 없이)
      var v = g.crypto.getRandomValues(new Uint32Array(1))[0];
      if (v < 4200000000) return ('0000000' + (v % 100000000)).slice(-8);
    }
  }
  async function req(url, opt) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    try { opt.signal = ctl ? ctl.signal : undefined; opt.credentials = 'omit'; opt.cache = 'no-store'; return await fetch(url, opt); }
    catch (e) { if (e && e.name === 'AbortError') throw new Error('응답 시간 초과'); throw new Error('인터넷 연결을 확인하세요'); }
    finally { if (tm) clearTimeout(tm); }
  }
  // 이 기기에 넣은 지점 코드 전부를 한 번호로 묶어 서버에 올린다. 번호를 돌려준다.
  async function makePin() {
    await load();
    if (!conf.codes.length) throw new Error('먼저 지점을 연결하세요');
    var b = base(), k = (g.APP_CONFIG || {}).R2_API_KEY;
    if (!/^https:\/\//.test(b) || !k) throw new Error('저장 서버 설정이 없습니다');
    var codes = conf.codes.map(function (c) { return c.code; });
    for (var i = 0; i < 3; i++) {
      var pin = randPin(), h = await pinHash(pin), box = await pinSeal(pin, codes);
      var r = await req(b + '/ptj/' + h + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-API-Key': k }, body: JSON.stringify(box) });
      if (r.status === 409) continue;
      if (r.status === 400) throw new Error('저장 서버를 새 버전으로 바꿔야 합니다(사용 안내 9번)');
      if (!r.ok) throw new Error('서버 오류(' + r.status + ')');
      pins = { pin: pin, ids: conf.codes.map(function (c) { return parse(c.code).id; }), at: Date.now() }; savePins();
      return pin;
    }
    throw new Error('번호를 만들지 못했습니다. 다시 눌러 주세요');
  }
  // 연결 번호를 넣어 지점 코드를 받아 연결한다
  async function join(pin) {
    await load();
    pin = String(pin || '').replace(/[\s-]/g, '');
    if (!/^\d{8}$/.test(pin)) return { ok: false, why: '연결 번호 8자리를 넣으세요.' };
    var b = base(); if (!/^https:\/\//.test(b)) return { ok: false, why: '저장 서버 설정이 없습니다.' };
    try {
      var r = await req(b + '/pti-join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ h: await pinHash(pin) }) });
      if (r.status === 404) return { ok: false, why: '연결 번호가 맞지 않습니다. 숫자를 다시 확인하세요.' };
      if (r.status === 429) return { ok: false, why: '오늘 번호 확인 횟수를 다 써서 내일 다시 넣어야 합니다.' };
      if (r.status === 400 || r.status === 405) return { ok: false, why: '저장 서버를 새 버전으로 바꿔야 합니다(사용 안내 9번).' };
      if (!r.ok) return { ok: false, why: '서버 오류(' + r.status + ')' };
      var codes = await pinOpen(pin, await r.json());
      if (!codes.length) return { ok: false, why: '이 번호에 지점이 없습니다.' };
      var n = 0;
      codes.forEach(function (c) {
        var p = parse(c);
        if (!conf.codes.some(function (x) { var q = parse(x.code); return q && q.id === p.id; }) && conf.codes.length < MAX_CODES) { conf.codes.push({ code: c }); n++; }
      });
      pins = { pin: pin, ids: conf.codes.map(function (c) { return parse(c.code).id; }), at: Date.now() };
      save(); savePins();
      var f = await fetchAll(true);
      return { ok: true, joined: n, read: f.ok, added: f.added || 0, made: f.made || 0 };
    } catch (e) { return { ok: false, why: (e && e.message) || '연결하지 못했습니다.' }; }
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
      var r = await fetchAll(true);
      return { ok: true, read: r.ok, added: r.added };
    },
    remove: async function (id) {
      await load();
      conf.codes = conf.codes.filter(function (c) { var p = parse(c.code); return !p || p.id !== id; });
      save(); items = []; last = 0;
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
      if (p) delete gone['p:' + p]; if (nm) delete gone['n:' + nkey(nm)]; saveGone();
      var m = make(it); put(it, m.id); apply();
      return { ok: true, member: m };
    },
    // 회원을 지울 때: 자동으로 넣은 측정은 다시 들어오지 않게, 그 사람은 다시 자동 등록하지 않게 기억한다
    dropMember: function (m) {
      if (!m) return;
      S.inbody.forEach(function (r) { if (r.memberId === m.id && r.k) hide[r.k] = Date.now(); });
      var p = digits(m.phone);
      if (/^01\d{8,9}$/.test(p)) gone['p:' + p] = Date.now();
      if (m.name) gone['n:' + nkey(m.name)] = Date.now();
      saveHide(); saveGone();
    },
    made: function () { return made; },
    // ---- 연결 번호 ----
    pin: function () { return pins.pin && pins.ids && conf.codes.length && conf.codes.every(function (c) { var p = parse(c.code); return p && pins.ids.indexOf(p.id) >= 0; }) ? pins.pin : ''; },
    isPin: function (s) { return /^\d{8}$/.test(String(s || '').replace(/[\s-]/g, '')); },
    makePin: makePin,
    join: join,
    dismiss: function (k) { hide[k] = Date.now(); saveHide(); },
    // 자동으로 들어온 기록을 지우면 다시 들어오지 않게 숨긴다
    forget: function (rec) { if (rec && rec.k) { hide[rec.k] = Date.now(); saveHide(); } },
    apply: apply,
    _t: { open: open, parse: parse, digits: digits, target: target, seal: pinSeal, unseal: pinOpen, hash: pinHash, set: function (x) { items = x; }, reset: function () { conf = { codes: [] }; hide = {}; gone = {}; pins = {}; items = []; loaded = null; last = 0; made = 0; } }
  };
  if (g.addEventListener) g.addEventListener('online', function () { if (conf.codes.length) fetchAll(true); });
})(typeof window !== 'undefined' ? window : globalThis);
