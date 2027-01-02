/* 내셔널짐 PT 수업일지 — 지점 인바디 PC에서 측정값 받기
   지점 공용 PC의 인바디 자동 업로드 프로그램(agent/inbody)이 측정값을 저장 서버의 pti/<id>.json 에 암호화해 올린다.
   이 앱은 연결 코드(NGIB1.<id>.<열쇠>)로 그 파일을 읽어 풀고, 이 기기 회원과 맞춘다.
   - 로그인한 폰은 지점 연결 코드를 저장 서버(/pt-ib, 로그인 토큰이 있어야 읽고 씀)와 맞춘다.
     한 폰에서 코드를 한 번 넣으면 로그인한 다른 폰은 앱을 열 때 저절로 받아 연결된다.
   - 번호가 같은 회원에게 넣는다. 번호로 찾지 못했어도 이름이 같으면 넣는다(대표님 2026-12-30: 번호를 적지 않아도 일단 들어가게). 같은 이름이 여럿이면 횟수를 적고 지금 수업하는 회원이다.
     연락처에 다른 번호가 적혀 있으면 다른 사람으로 보고, 그 회원 화면에 보여 트레이너가 고른다(twins).
   - 맞는 회원이 없거나 누구인지 정하지 못하면 새로 등록해 저장한다(표시: 인바디로 등록). 나중에 이미 있는 회원으로 드러나면 합친다(tidy).
   - 이 기기에서 지운 회원의 것과 이름·번호가 모두 없는 것은 넣지 않고 오늘 화면의 인바디 대기함에 남긴다. 누구인지 정하지 못한 사람도 거기서 묻는다.
   - 지난 기록: 그 PC 에 있는 예전 측정(다른 PC 에서 백업해 가져온 것까지)도 받는다. 이 폰이 회원의 표식을 pti/<id>-w.json 에 적어 두면 PC 가 그 사람들의 것만 pti/<id>-h.json 에 올린다.
     이미 회원인 사람의 것만 넣고, 누구인지 모르는 것으로 사람을 만들지 않는다. 이름만 같은 사람이 여럿이거나 잰 지 오래되었으면 회원 화면에서 고른다(twins).
   - 연결 코드·숨긴 목록·지난 기록은 이 기기에 두고 백업 파일에 담지 않는다(DB DEVICE_KV). 회원에게 넣은 측정은 담는다.
   - 지운 회원은 번호와 이름을 그대로 두지 않고 표식으로 바꾸어 남긴다(대조하는 데에만 쓴다. 번호를 하나씩 넣어 보면 맞출 수 있으므로 암호는 아니다). 인바디를 쓰지 않는 기기에는 그것도 남기지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, S = NG.S;
  var CODE_RE = /^NGIB1\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;
  var GAP = 2 * 60000, MAX_CODES = 3, SHOW_DAYS = 30;
  // 지난 기록: 표식을 적은 뒤 다시 읽어 볼 때까지 · 그것을 몇 번까지 · 적어 둔 표식을 다시 볼 때까지(PC 가 아직 읽지 않았을 때, 읽었을 때)
  var ASK_MS = 75000, ASK_MAX = 6, LOOK_MS = 10 * 60000, WEEK = 7 * 86400000;
  // past = { 연결 번호: { h 그 파일의 표식, s 받을 때의 회원 표식, people: [{ n 이름, p 번호, r: [[날짜, 시각, 체중 …]…] }] } }
  var conf = { codes: [] }, hide = {}, gone = {}, items = [], past = {}, loaded = null, busy = null, last = 0, syncing = null;

  // 저장해 둔 목록을 읽은 뒤에 적는다(읽기 전에 적으면 앞서 넣거나 숨긴 것을 덮어쓴다). 읽지 못했으면 적지 않고 두었다가 다시 해 본다.
  var putT = {};
  function put1(key, get) {
    load().then(function () { return DB.kvSet(key, get()).catch(function () { }); }, function () {
      if (!putT[key] && !DB.frozen) putT[key] = setTimeout(function () { delete putT[key]; put1(key, get); }, 10000);
    });
  }
  function save() { put1('ib', function () { return conf; }); }
  function saveHide() { put1('ibHide', function () { return hide; }); }
  function savePast() { oldL = null; put1('ibPast', function () { return past; }); }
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
      var p = loaded = Promise.all([DB.kvGet('ib'), DB.kvGet('ibHide'), DB.kvGet('ibGone'), DB.kvGet('ibPast')]).then(function (v) {
        if (v[0] && Array.isArray(v[0].codes)) conf = { codes: v[0].codes.filter(function (c) { return c && CODE_RE.test(c.code); }).slice(0, MAX_CODES), dev: v[0].dev };
        if (v[1] && typeof v[1] === 'object') hide = Object.assign({}, v[1], hide);
        if (takeGone(v[2])) saveGone();
        if (v[3] && typeof v[3] === 'object') { past = Object.assign({}, v[3], past); oldL = null; }
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  function digits(s) { var d = String(s == null ? '' : s).replace(/\D/g, ''); if (d.indexOf('82') === 0 && d.length >= 11) d = '0' + d.slice(2); return d; }
  function nameOf(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 30); }
  function nkey(s) { return nameOf(s).replace(/\s/g, '').toLowerCase(); }
  // 같은 글을 여러 번 견주므로(회원 수 × 측정 수) 한 번 푼 것은 기억해 둔다
  function memo(f) { var c = new Map(); return function (s) { var v = c.get(s); if (v === undefined) { if (c.size > 3000) c.clear(); c.set(s, v = f(s)); } return v; }; }
  // 견줄 이름 { n 이름, t 같은 이름을 가르려고 끝에 붙인 숫자나 영문 한 글자, q 끝이나 괄호 안에 적은 휴대폰 뒷자리 네 자리 }. 괄호 안의 다른 메모와 끝의 '님'·'회원님'은 보지 않는다
  var pure = memo(function (s) {
    var a = nkey(s), b = a.replace(/[(\[（].*$/, ''), h = /[(\[（](\d{4})[)\]）]/.exec(a), q; h = h ? h[1] : ''; if (b.length < 2) return { n: a, t: '', q: '' };
    ['회원님', '고객님', '회원', '님'].some(function (x) { var i = b.length - x.length, y = i > 1 && b.slice(i) === x; if (y) b = b.slice(0, i); return y; });
    q = /^(.*[가-힣]{2})[-_.]?(\d{4}|\d{1,2}|[a-z])$/.exec(b);
    return !q ? { n: b, t: '', q: h } : q[2].length === 4 ? { n: q[1], t: '', q: q[2] } : { n: q[1], t: q[2], q: h };
  });
  // 같은 이름인가. 가르는 표시와 뒷자리는 한쪽에만 있으면 보지 않고, 둘 다 있으면 같아야 한다(김회원2 와 김회원3 은 다른 사람이다)
  function alike(a, b) { a = pure(a); b = pure(b); return !!a.n && a.n === b.n && (!a.t || !b.t || a.t === b.t) && (!a.q || !b.q || a.q === b.q); }
  // 회원에게 적어 둔 연락처가 가리키는 휴대폰 번호. 앞의 010 이나 0 을 빼고 적은 것도 알아본다. 휴대폰 번호가 아니면 ''
  var full = memo(function (s) {
    var d = digits(s); if (/^\d{8}$/.test(d)) d = '010' + d; else if (/^1\d{9}$/.test(d)) d = '0' + d;
    return /^01\d{8,9}$/.test(d) ? d : '';
  });
  function fmtPhone(p) { return p.length === 11 ? p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7) : p.length === 10 ? p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6) : p; }
  function u8b64u(u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function parse(code) { var m = CODE_RE.exec(String(code || '').trim()); return m ? { id: m[1], key: m[2] } : null; }
  function base() { var c = g.APP_CONFIG || {}; return String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); }
  function subtle() { return g.crypto && g.crypto.subtle; }

  // 파일 하나를 풀고 잠근다. AES-256-GCM, 추가 인증 자료 'NGIB1:' + id + 꼬리표 sub (agent/inbody 와 같은 약속. 받은편지함은 꼬리표가 없고, 지난 기록은 -w · -h)
  function aad(pc, sub) { return new TextEncoder().encode('NGIB1:' + pc.id + (sub || '')); }
  async function unseal(pc, box, sub) {
    if (!box || box.v !== 1 || !box.iv || !box.ct) throw new Error('받은편지함 형식이 다릅니다');
    var sb = subtle(); if (!sb) throw new Error('이 브라우저는 암호 풀기를 지원하지 않습니다');
    var key = await sb.importKey('raw', b64u(pc.key), { name: 'AES-GCM' }, false, ['decrypt']);
    var pt;
    try { pt = await sb.decrypt({ name: 'AES-GCM', iv: b64u(box.iv), additionalData: aad(pc, sub), tagLength: 128 }, key, b64u(box.ct)); }
    catch (e) { throw new Error('연결 코드가 맞지 않습니다'); }
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function open(pc, box) {
    var o = await unseal(pc, box);
    if (!o || !Array.isArray(o.items)) throw new Error('받은편지함 내용이 이상합니다');
    return o;
  }
  async function seal(pc, obj, sub) {
    var iv = g.crypto.getRandomValues(new Uint8Array(12)), key = await subtle().importKey('raw', b64u(pc.key), { name: 'AES-GCM' }, false, ['encrypt']);
    return { v: 1, iv: u8b64u(iv), ct: u8b64u(new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad(pc, sub), tagLength: 128 }, key, new TextEncoder().encode(JSON.stringify(obj))))) };
  }
  // 그 연결의 파일 하나를 읽는다(없으면 null). put 을 주면 쓴다
  async function file(pc, sub, put) {
    var b = base(), c = g.APP_CONFIG || {}; if (!pc || !/^https:\/\//.test(b)) throw new Error('연결 코드나 서버 주소가 맞지 않습니다');
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null, o = { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined };
    if (put) { o.method = 'PUT'; o.headers = { 'Content-Type': 'application/json' }; if (c.R2_API_KEY) o.headers['X-API-Key'] = c.R2_API_KEY; o.body = JSON.stringify(put); }
    try {
      var r = await fetch(b + '/pti/' + pc.id + (sub || '') + '.json', o);
      if (r.status === 404 && !put) return null;
      if (!r.ok) throw new Error('서버 오류(' + r.status + ')');
      return put ? true : await r.json();
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('응답 시간 초과'); if (e && e.name === 'TypeError') throw new Error('인터넷 연결을 확인하세요'); throw e; }
    finally { if (tm) clearTimeout(tm); }
  }
  async function readOne(c) { var pc = parse(c.code), x = await file(pc); return x ? open(pc, x) : { branch: '', items: [], at: '' }; }

  // ---- 지난 기록 받기 ----
  // 이 폰이 기다리는 사람들 { o: {표식: 1}, m: [표식…], s: 그것을 한마디로 }: 회원(만료회원까지)의 번호와 이름. 인바디로 등록만 된 사람과 체험 회원은 뺀다. but = 지우는 중인 회원
  function wants(but) {
    var o = {}, l;
    once(function () {
      live().forEach(function (m) {
        if (m === but || bare(m)) return;
        var n = pure(m.name).n, q = (m.ibs || []).filter(function (x) { return !x.old; });
        [full(m.phone)].concat(q.map(function (x) { return x.p; })).forEach(function (p) { if (p) o[mark('p:' + p)] = 1; });
        [n, n.slice(0, 3)].concat(word(m).split(' ').map(function (x) { return pure(x).n; }), q.map(function (x) { return pure(x.nm).n; })).forEach(function (x) { if (x.length > 1) o[mark('n:' + x)] = 1; });   // 이름에 다른 말을 붙여 적은 회원(김회원 저녁)은 그 이름만으로도 찾는다
      });
    });
    l = Object.keys(o).sort(); return { o: o, m: l, s: mark('w:' + l.join('')).slice(1) };
  }
  function wanted(x, w) { return (!!x.p && !!w.o[mark('p:' + x.p)]) || (!!x.n && !!w.o[mark('n:' + pure(x.n).n)]); }
  async function wishes(pc) { var x = await file(pc, '-w'); x = x ? await unseal(pc, x, '-w').catch(function () { return null; }) : null; return x && x.dev && typeof x.dev === 'object' ? x : { v: 1, dev: {} }; }
  // 받은편지함 o 를 읽은 뒤에: 기다리는 사람이 바뀌었으면 적어 두고, PC 가 새로 올린 것이 있으면 받는다(받아 둔 것이 바뀌면 참). 이 폰의 회원이 아닌 사람의 것은 받아도 두지 않는다
  async function readPast(c, o) {
    var pc = parse(c.code), hs = o.hs && typeof o.hs === 'object' ? o.hs : null, now = Date.now(), w, x, p, ok;
    c.hs = hs ? { n: num(hs.n) || 0, from: String(hs.from || ''), to: String(hs.to || ''), why: String(hs.why || ''), t: String(hs.t || '') } : null; c.wait = false; c.pErr = '';
    if (!hs) return false;   // 그 PC 의 프로그램이 지난 기록을 모르는 판이다
    if (!conf.dev) conf.dev = NG.U.uid('d');
    w = wants(); ok = (o.hw || {})[conf.dev] === w.s;
    if (c.wS !== w.s || !(now - c.wAt < (ok ? WEEK : LOOK_MS))) {
      x = await wishes(pc); p = x.dev[conf.dev];
      if (p ? p.s !== w.s || !(now - p.at < WEEK) : w.m.length) {
        Object.keys(x.dev).forEach(function (d) { if (!x.dev[d] || !(now - x.dev[d].at < 45 * 86400000)) delete x.dev[d]; });
        x.dev[conf.dev] = { at: now, s: w.s, m: w.m }; await file(pc, '-w', await seal(pc, x, '-w')); askN = 0;
      }
      c.wS = w.s; c.wAt = now;
    }
    c.wait = !ok && w.m.length > 0;   // PC 가 아직 읽지 않았다
    p = past[pc.id];
    if (!o.h) { if (p) { delete past[pc.id]; savePast(); } return !!p; }
    if (p && p.h === o.h && p.s === w.s) return false;
    x = await file(pc, '-h'); x = x ? await unseal(pc, x, '-h') : null; if (!x || !Array.isArray(x.people)) return false;
    past[pc.id] = { h: o.h, s: w.s, people: x.people.filter(function (y) { return y && Array.isArray(y.r) && wanted(y, w); }).map(function (y) { return { n: nameOf(y.n), p: full(y.p), u: full(y.p) ? '' : String(y.u || '').slice(0, 20), r: y.r.filter(function (r) { return Array.isArray(r) && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && num(r[2]) != null; }) }; }) };
    savePast(); return true;
  }
  // 연결을 뺄 때: 적어 둔 표식도 지운다. 그래야 PC 가 이 폰 회원의 지난 기록을 더 올려 두지 않는다
  async function unwant(pc) {
    try { var x = await wishes(pc); if (!conf.dev || !x.dev[conf.dev]) return; delete x.dev[conf.dev]; await file(pc, '-w', await seal(pc, x, '-w')); } catch (e) { }
  }
  // 받아 둔 지난 기록을 사람마다 모은 것 [{ id 표식, p, nm, q 이름에 적은 뒷자리, u 번호 없이 등록한 사람이면 그 등록, last 마지막 측정일, r: [측정…] }]. 측정 하나는 받은편지함의 것과 같은 모양이고, 표식 k 는 h 로 시작한다(받은편지함의 것은 숫자와 a~f). 두 지점에 같은 측정이 있으면 하나로 본다
  // mix = 표식은 같은데 이름에 적은 뒷자리가 서로 다르거나 한 PC 에 따로 등록된 사람들이다: 한번 넣으면 가를 수 없어 넣지도 권하지도 않고, 그런 사람이 있다는 것만 본다(clash). two = 번호 없이 두 지점에서 쟀는데 함께 있는 측정이 없다: 한 사람인지 알 수 없어 저절로 넣지 않는다
  // oldL = mix 가 아닌 사람들 · oldL.by 이름으로 찾는 표(mix 까지) · oldL.at 표식으로 찾는 표
  var oldL = null, pastOn = null, FV = ['w', 'smm', 'bfm', 'pbf', 'bmi', 'bmr', 'vfl', 'score'];
  function olds() {
    if (oldL) return oldL;
    var by = {}, l = [], has1 = {}, tl = {}, ul = {}, all = [];
    conf.codes.forEach(function (c) {
      var pc = parse(c.code), p = pc && past[pc.id]; if (!p) return;
      p.people.forEach(function (y) {
        if (!y.p && !y.n) return;
        var z = { y: y, id: idOf(y.p, y.n), q: pure(y.n).q, u: y.p ? '' : y.u || '', pc: pc.id, branch: c.branch || '' }, t = tl[z.id] = tl[z.id] || [], u = z.id + pc.id; if (z.q && t.indexOf(z.q) < 0) t.push(z.q); all.push(z);
        if (z.u) { if (ul[u] && ul[u] !== z.u) ul[z.id] = true; ul[u] = z.u; }
      });
    });
    all.forEach(function (z) {
      var y = z.y, mix = tl[z.id].length > 1 || ul[z.id] === true, key = mix ? z.id + '/' + z.q : z.id, o = by[key], in1 = false, d = '';
      if (!o) { l.push(o = by[key] = { id: z.id, p: y.p, nm: y.n, q: z.q, u: '', nl: '', last: '', r: [], pc: z.pc }); if (mix) o.mix = true; }
      o.u = o.u || z.u;
      y.r.forEach(function (r) {
        var rec = { date: r[0], time: String(r[1] || '') }, k = 'h' + mark(z.id + '/' + r[0] + ' ' + rec.time + '/' + r[2]).slice(1); if (rec.date > d) d = rec.date; if (has1[k]) { in1 = true; return; } has1[k] = 1;
        FV.forEach(function (f, i) { if (r[i + 2] != null) rec[f] = r[i + 2]; });
        o.r.push({ k: k, who: { name: y.n, phone: y.p }, rec: rec, branch: z.branch });
      });
      if (d > o.last) o.last = d;
      if (o.q === z.q ? d > o.nl || (d === o.nl && y.n > o.nm) : !o.q) { o.nm = y.n; o.q = z.q; o.nl = d; }   // 이름을 조금 달리 적은 것이 섞여 있으면 뒷자리까지 적은 것, 그 가운데 마지막에 적은 것
      if (!y.p && o.pc !== z.pc && !in1 && y.r.length) o.two = true;
    });
    l = l.filter(function (o) { return o.r.length > 0; }); oldL = l.filter(function (o) { return !o.mix; }); oldL.by = new Map(); oldL.at = {};
    l.forEach(function (o) { into(oldL.by, pure(o.nm).n, o); oldL.at[o.id] = o; });
    return oldL;
  }
  // 지난 기록의 임자를 찾는 동안 pastOn = { by 이름으로 찾는 표, m 앞서 넣어 둔 것을 다시 정해 보는 회원(tidy), o 지금 임자를 찾는 사람(oldWho) }
  function inPast(f, m) { pastOn = { by: olds().by, m: m || null, o: null }; try { return f(); } finally { pastOn = null; } }
  function isOld(k) { return String(k || '').charAt(0) === 'h'; }
  // 표식이 달라도 같은 측정인가(받은편지함과 지난 기록에 함께 있다): 같은 날 같은 시각이거나, 같은 체중이고 10분 안이다. 시각을 모르면 체중만 본다
  function min1(t) { var m = /^(\d\d?):(\d\d)/.exec(t || ''); return m ? m[1] * 60 + Number(m[2]) : null; }
  function near1(a, b) { return a.weight != null && b.weight != null && Math.abs(a.weight - b.weight) < 0.051; }
  function same1(a, b) { var p = min1(a.time), q = min1(b.time); return a.date === b.date && ((p != null && p === q) || (near1(a, b) && (p == null || q == null || Math.abs(p - q) <= 10))); }
  // 지운 측정은 표식과 함께 그 날짜·시각·체중으로도 적어 둔다: 다른 길로 다시 들어오지 않게
  function when1(r) { var w = num(r.w == null ? r.weight : r.w); return '=' + r.date + ' ' + (r.time || '') + ' ' + (w == null ? '' : Math.round(w * 10) / 10); }
  function hid(it) { return !!(hide[it.k] || (it.rec && hide[when1(it.rec)])); }
  // 지난 기록은 자료 파일과 측정 파일의 시각이나 값이 조금 다를 수 있다: 지운 것과 같은 측정으로 보이면 넣지 않는다. 새로 잰 것에는 쓰지 않는다(지우고 곧바로 다시 쟀을 수 있다)
  function hidDays() { var o = {}; Object.keys(hide).forEach(function (k) { var m = /^=(\d{4}-\d\d-\d\d) (\S*) ([\d.]*)$/.exec(k); if (m) (o[m[1]] = o[m[1]] || []).push({ date: m[1], time: m[2], weight: num(m[3]) }); }); return o; }

  // ---- 회원 맞추기 ----
  // 인바디를 잰 사람은 번호 p 와 인바디에 적힌 이름 nm 으로 안다. 둘 가운데 하나는 없을 수 있다. 지키는 것 세 가지:
  //   1. 잰 것은 늘 저장한다. 누구인지 정하지 못해도 따로 등록해 두고 묻는다(상자에는 최근 것만 있어 기다리는 사이에 없어진다). 지운 회원의 것, 번호도 이름도 없는 것만 대기함에서 기다린다
  //   2. 트레이너가 적거나 고른 것이 앱이 이름으로 찾은 것보다 앞선다
  //   3. 번호와 이름이 다 맞아서 넣은 것이 아니면 회원 화면에 보이고, 다른 사람의 것이면 그 사람이 잰 것만 도로 옮길 수 있다
  // 회원에게 적어 두는 것(연락처는 트레이너가 적는 칸이라 앱이 건드리지 않는다)
  //   m.ibs  = 이 회원에게 들어온 인바디를 잰 사람들. 번호와 이름마다 하나 [{ p, nm, by, was, k, weak }]
  //            by: '' 번호와 이름이 다 맞았다 · n 앱이 이름으로 찾았다 · p 번호는 같은데 이름이 다르다 · t 트레이너가 골랐다. was = 합친 사람에게 적혀 있던 글, k = 번호도 이름도 없이 잰 측정
  //            weak = 이름으로 찾을 때 지금 수업하는 회원이 아니었다(만료회원이거나 횟수를 적지 않았다): 그 이름으로 수업하는 회원을 나중에 적으면 그 회원의 것이다
  //            old = 지난 기록을 넣으면서 적었다(이름으로 찾았거나, 이 회원의 것으로 본 번호를 따라왔다): 다른 것을 정할 때 보지 않고(links), 늘 처음부터 다시 정한다(tidy)
  //            h = 지난 기록을 넣으면서 적었지만 연락처의 번호가 맞아 짐작이 아니다
  //   m.ibNo = 이 회원이 아니라고 트레이너가 말한 사람들의 표식
  // 기록에 적어 두는 것: ph 번호의 표식, nk 이름의 표식(2.2.3 까지 들어온 기록에는 없다: relabel)
  function stored() { var o = {}; S.inbody.forEach(function (r) { o[r.id] = 1; if (r.k) o['ib' + r.k] = 1; }); return o; }   // 이미 넣은 측정: { 'ib' + k: 1 }
  function imported(k) { return !!stored()['ib' + k]; }
  function toRec(it, mid) {
    var r = it.rec || {}, p = phoneOf(it), n = nmark(whoOf(it)) || (p ? '' : mark('k:' + it.k));
    var o = { id: 'ib' + it.k, memberId: mid, date: r.date, time: r.time || '', weight: num(r.w), smm: num(r.smm), fatMass: num(r.bfm), fatPct: num(r.pbf), bmi: num(r.bmi), bmr: num(r.bmr), visceral: num(r.vfl), score: num(r.score), memo: '인바디 PC' + (it.branch ? ' · ' + it.branch : ''), src: 'auto', k: it.k };
    if (p) o.ph = mark('p:' + p);
    if (n) o.nk = n;
    return o;
  }
  function num(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : null; }
  function live() { return S.members.filter(function (m) { return !m.sample && !m.archived; }); }
  function phoneOf(it) { var p = digits(it.who && it.who.phone); return /^01\d{8,9}$/.test(p) ? p : ''; }
  function whoOf(it) { return nameOf(it.who && it.who.name); }
  function nmark(nm) { var a = pure(nm); return a.n ? mark('w:' + a.n + '/' + a.t) : ''; }
  function idOf(p, nm, k) { return mark('s:' + p + '/' + (k ? mark('k:' + k) : nmark(nm))); }   // 그 번호와 이름으로 잰 사람의 표식
  function own(m, p) { return !!p && full(m.phone) === p; }
  function ibsOf(m, p) { return (m.ibs || []).filter(function (q) { return q.p === p; }); }
  function links(m, p) { return ibsOf(m, p).filter(function (q) { return !q.old; }); }   // 지난 기록을 넣으면서 적은 것은 임자를 정할 때 보지 않는다: 짐작이 새로 잰 것이 갈 곳까지 정하지 않게
  function has(m, p) { return own(m, p) || (!!p && links(m, p).length > 0); }
  function sure(m, p) { return own(m, p) || links(m, p).some(function (q) { return q.by === 't'; }); }
  function same(m, nm) { return alike(m.name, nm); }
  // 회원 이름에 그 이름 말고 다른 말이 더 붙어 있다(김회원 저녁). 저절로 그 회원으로 보지는 않고 회원 화면에서 권한다(twins). 두 글자 이름은 띄어 적은 것만 본다
  function word(m) { return nameOf(m.name).toLowerCase().replace(/[(\[（].*$/, ''); }
  function holds(m, nm) { var n = pure(nm).n, w = word(m); return n.length > 2 ? nkey(w).indexOf(n) >= 0 : n.length === 2 && w.split(' ').indexOf(n) >= 0; }
  // 그 번호까지 이 회원의 연락처에 적혀 있으면 이 회원의 이름이다. 가족을 이르는 말이 붙었으면(김회원 어머니) 번호를 함께 쓰는 다른 사람이다
  var KIN = /어머|엄마|맘$|모친|아버|아빠|부친|부모|^[모부처]$|남편|신랑|아내|부인|신부|와이프|배우자|사모|딸|따님|아들|아드님|자녀|자식|첫째|둘째|셋째|막내|동생|언니|누나|누님|오빠|형$|형님|형부|형수|자매|형제|남매|할머|할아|손녀|손자|손주|이모|고모|숙모|숙부|삼촌|조카|며느|사위|장모|장인|시모|시부|시누|올케|처제|처남|처형|매형|매제|매부|자형|제부|제수|모녀|모자|부녀|부자|부부|가족|보호자|친구|지인/;
  function near(m, p, nm) { return own(m, p) && holds(m, nm) && !KIN.test(nkey(word(m)).replace(pure(nm).n, '')); }
  function saidAs(q, nm) { return alike(q.nm, nm) || is(q, nm); }   // 그 이름으로 잰 사람을 적어 둔 것인가
  function is(q, nm) { return !q.k && nmark(q.nm) === nmark(nm); }   // 가르는 표시까지 꼭 그 이름인가
  function known(m, p, nm) { return links(m, p).some(function (q) { return is(q, nm); }); }
  // 그 번호(번호 없이 쟀으면 그 이름)로 잰 사람을 이 회원으로 적어 두었는가
  function tied(m, p, nm) { return own(m, p) || links(m, p).some(function (q) { return !!p || is(q, nm); }); }
  function users(p, nm) { return find('p' + p).filter(function (m) { return tied(m, p, nm); }); }
  function exact(m, p, nm) { return (p ? own(m, p) : !digits(m.phone) && bare(m)) && (!nm || same(m, nm)); }   // 번호와 이름이 다 맞다
  function former(m, p) { return !!p && !own(m, p) && links(m, p).some(function (q) { return !q.by; }); }   // 전에 이 회원의 연락처였던 번호: 이름까지 같아야 이 회원의 것으로 본다
  // 트레이너가 이 회원이 아니라고 했다. 이 회원도 쓰는 번호면 그 이름으로 잰 것만, 아니면 그 번호로 잰 것 모두
  function no(m, p, nm) { var l = m.ibNo; return !!l && (!!l[idOf(p, nm)] || (!!p && !!l[mark('p:' + p)] && !has(m, p))); }
  function reject(m, p, nm) { var l = m.ibNo = m.ibNo || {}; l[idOf(p, nm)] = own(m, p) ? 2 : 1; if (p && !has(m, p)) l[mark('p:' + p)] = 1; }   // 2 = 연락처가 그 번호인데도 아니라고 했다
  function accept(m, p, nm) { var l = m.ibNo; if (l) { delete l[idOf(p, nm)]; if (p) delete l[mark('p:' + p)]; if (!Object.keys(l).length) delete m.ibNo; } }
  // 아니라고 한 뒤에 그 번호를 이 회원의 연락처에 적었으면 나중에 적은 것을 따른다: 지울 표식의 이름들
  function undone(m, p) {
    var l = m.ibNo; if (!l || !p) return [];
    return [m.name, pure(m.name).n].concat(find('p' + p).filter(function (x) { return near(m, p, nmOf(x)) && bare(x); }).map(nmOf)).filter(function (nm) { return l[idOf(p, nm)] === 1; });
  }
  // 연락처에 번호의 끝부분만 적어 두었으면 그것(1111, 010-****-1111). 휴대폰 번호가 아닌 글은 보지 않는다
  function stub(m) { var d = digits(m.phone); return full(m.phone) || d.length < 4 || d.length > 7 ? '' : /^01\d{5}$/.test(d) ? d.slice(3) : d; }
  // 연락처나 이름 끝에 적어 둔 번호가 p 와 어긋나지 않는가
  function fits(m, p) {
    var d = stub(m), f = full(m.phone), q = pure(m.name).q;
    return (f ? f === p : !d || p.slice(-d.length) === d) && (!q || p.slice(-4) === q);
  }
  // 쓰는 번호를 모르는 회원: 이름으로 찾아도 된다
  function blank(m, p) { return !(m.ibs || []).some(function (q) { return q.p && !q.old; }) && fits(m, p); }
  // 이 회원의 번호 뒷자리로 아는 것들
  function tails(m) {
    return [full(m.phone) || stub(m), pure(m.name).q].concat((m.ibs || []).map(function (q) { return q.old ? '' : q.p; })).filter(Boolean).map(function (x) { return x.slice(-4); });
  }
  // 여러 사람을 한꺼번에 볼 때(once)는 한 번만 모아 둔다: ids 수업이나 횟수가 있는 사람 · by 이름과 번호로 찾는 표 · its 이름이 같은 측정
  var cx = null;
  function idsOf() { var o = {}; S.sessions.concat(S.ledger).forEach(function (x) { o[x.memberId] = 1; }); return o; }
  function once(f) {
    if (cx) return f();
    cx = { ids: idsOf(), by: new Map(), its: new Map() };
    try { live().forEach(enter); items.forEach(function (it) { into(cx.its, pure(whoOf(it)).n, it); }); return f(); } finally { cx = null; }
  }
  function into(map, k, x) { var l = map.get(k); if (l) l.push(x); else map.set(k, [x]); }
  // 'n' + 이름, 'p' + 번호(연락처에 적었거나 이 회원의 것으로 본 것), 'p' 번호 없이 잰 사람을 이 회원으로 본 것
  function keysOf(m) { var f = full(m.phone), l = ['n' + pure(m.name).n]; if (f) l.push('p' + f); (m.ibs || []).forEach(function (q) { if (l.indexOf('p' + q.p) < 0) l.push('p' + q.p); }); return l; }
  function enter(m) { if (cx) keysOf(m).forEach(function (k) { into(cx.by, k, m); }); }
  function leave(m) { if (cx) keysOf(m).forEach(function (k) { cx.by.set(k, (cx.by.get(k) || []).filter(function (x) { return x !== m; })); }); }
  function find(k) { return cx ? cx.by.get(k) || [] : live().filter(function (m) { return keysOf(m).indexOf(k) >= 0; }); }
  function named1(nm) { return find('n' + pure(nm).n).filter(function (m) { return same(m, nm); }); }
  function works(m) { return !!(cx ? cx.ids : idsOf())[m.id]; }
  // 인바디로 등록만 된 사람: 수업도 횟수도 동의서도 계획도 없다(어느 폴더에 있든). 이런 사람만 다른 회원과 합친다
  function bare(m) { return m.src === 'inbody' && !m.consent && !m.consentWas && !m.rid && !m.crmId && !m.cr && !m.nextPlan && !m.period && !works(m); }
  function real(m) { return !bare(m); }
  // 그런 사람에게 트레이너가 무엇을 적어 두었거나, 연락처를 고쳤거나, 다른 사람의 측정을 옮겨 두었다. 따로 챙기는 사람일 수 있어 이름만 보고는 합치지 않는다(회원 화면에서 고른다)
  function kept(x) { return touched(x) || S.inbody.some(function (r) { return r.memberId === x.id && !r.k; }); }
  function touched(x) { var p = full(x.phone); return !!(x.goal || x.caution || x.memo || x.gender || x.birthYear) || (x.ibs || []).some(function (q) { return q.p && q.p !== p; }); }
  // 이름이 같은 회원이 여럿이면 지금 수업하는 회원으로 본다: 유효회원 가운데 횟수를 적었거나 수업을 한 사람, 그런 사람이 없으면 유효회원
  function rank(m) { return NG.M.dirOf(m) !== 'on' ? 0 : works(m) ? 2 : 1; }   // 2 지금 수업하는 회원 · 1 유효회원 · 0 만료회원
  function busy1(l) {
    if (l.length < 2) return l;
    var on = l.filter(function (m) { return rank(m) > 0; }), w = on.filter(works);
    return w.length === 1 ? w : on.length === 1 ? on : l;
  }
  // 회원 m 의 것일 수 있는 다른 번호가 같은 이름으로 또 있고 그 임자를 모른다(인바디로 등록만 되었거나 아직 넣지 못했다): 이름만으로는 어느 쪽이 m 인지 알 수 없다
  // t = 가르는 표시까지 같은 회원을 찾았을 때 그 표시: 그것까지 같은 이름만 본다. self = 지금 임자를 찾는 사람
  function rival(nm, p, self, t, m) {
    var like = function (q, s) { return !!q && q !== p && alike(s, nm) && (!t || pure(s).t === t) && blank(m, q) && !no(m, q, s); };
    return named1(nm).some(function (x) { return x !== self && x !== m && x.src === 'inbody' && like(full(x.phone), x.name) && bare(x); }) || (cx ? cx.its.get(pure(nm).n) || [] : items).some(function (it) {
      var q = phoneOf(it); return !hid(it) && like(q, whoOf(it)) && !wasGone('p:' + q) && !users(q).length;
    });
  }
  // ---- 지난 기록은 이름만 보고 누구의 것으로 정할 수 있는가 ----
  // 지난 기록은 그 PC 에서 잰 모든 사람 가운데서 찾으므로 이름만 같은 남이 많다: 그 이름으로 요즘(한 해 안) 잰 사람들 가운데 이 회원일 수 있는 사람이 모두 한 사람으로 보일 때만 정한다
  // 앞서 짐작해 넣은 것(old)은 보지 않는다. 회원에게 적힌 것, 새로 잰 것, 트레이너가 고른 것만 보므로 무엇이 먼저 들어왔는지에 따라 달라지지 않는다
  function tail1(a) { return pure(a.nm).q || a.p.slice(-4); }
  // 잰 사람 둘 { p, nm, u } 이 한 사람일 수 있는가: 번호가 둘 다 있으면 번호로(이름이 어긋나면 번호를 함께 쓰는 두 사람이다), 아니면 이름의 가르는 표시와 뒷자리로 본다. 번호 없이 따로 등록한 사람(u)은 번호가 있는 사람과 다른 사람으로 본다
  function one(a, b) { return a.p && b.p ? a.p === b.p && alike(a.nm, b.nm) : !((a.u && b.p) || (b.u && a.p)) && like1(a, b); }
  function like1(a, b) { var x = tail1(a), y = tail1(b); return nmark(a.nm) === nmark(b.nm) && (!x || !y || x === y); }   // 이름의 가르는 표시와 뒷자리가 어긋나지 않는가
  // 회원 m 이 인바디에서 누구인지 이미 정해진 것들: 새로 잰 것이 들어온 사람, 트레이너가 고른 사람
  // 앞서 넣어 둔 것을 다시 정할 때는(pastOn.m), 트레이너가 고른 사람이면 이 회원의 이름으로 새로 잰 것이 있을 때만 본다: 지난 기록을 둘 다 고를 수도 있고(번호를 바꾼 회원), 가족의 번호로 잰 것을 옮겨 둘 수도 있다
  function sides(m) {
    return (m.ibs || []).filter(function (x) { return !x.old && !x.k && (x.by !== 't' ? same(m, x.nm) : pastOn.m !== m || (same(m, x.nm) && rowsOf(m, x).some(function (r) { return !isOld(r.k); }))); });
  }
  // 그 사람 x 가 m 말고 다른 회원인 것이 분명하다: 그 번호를 그 회원이 쓰거나, 이름의 가르는 표시나 뒷자리까지 그 회원과 맞는다
  function taken(x, m) {
    var t = pure(x.nm).t, q = tail1(x);
    return named1(x.nm).concat(find('p' + x.p)).some(function (y) { return y !== m && real(y) && !no(y, x.p, x.nm) && (tied(y, x.p, x.nm) || (same(y, x.nm) && ((!!t && pure(y.name).t === t) || (!!q && tails(y).indexOf(q) >= 0)))); });
  }
  function could(m, x) { return (!x.p || (fits(m, x.p) && !wasGone('p:' + x.p))) && !no(m, x.p, x.nm) && !taken(x, m); }   // x 가 회원 m 일 수 있는가
  // 지난 기록의 사람 o 를 m 의 것으로 정할 수 없는가. t = o 와 m 의 가르는 표시가 꼭 같으면 그 표시: 표시까지 같은 사람들만 본다
  function clash(o, m, t) {
    var year = dayBack(365), s = sides(m), l = [o], bad = !!(o.mix || o.two);
    (pastOn.by.get(pure(o.nm).n) || []).forEach(function (x) {
      var me = !!o.p && x.p === o.p; if (bad || x === o || !same(m, x.nm) || (t && pure(x.nm).t !== t) || (x.last < year && !me && !own(m, x.p))) return;   // 이 회원의 번호로 잰 사람은 오래되었어도 본다
      if (me || could(m, x)) l.push(x); else if (!o.p && like1(o, x)) bad = true;   // 번호 없이 잰 것은 이 회원이 아닌 그 사람의 것일 수도 있다(그 사람이 두 번 등록되었다)
    });
    return bad || l.some(function (a, i) { return s.some(function (b) { return !one(a, b); }) || l.some(function (b, j) { return j > i && !one(a, b); }); });
  }
  // 그 번호(번호가 없으면 그 이름)로 요즘에 잰 적이 있는가. 수업을 시작한 지 얼마 안 된 회원(횟수를 적었고 10회를 넘지 않았다)이면 석 달 안이어야 한다. 앞서 넣어 둔 것을 다시 볼 때는, 날이 지나 요즘이 아니게 되었다고 빼지 않는다
  function fresh(o, m) {
    var c = NG.M.pack(m.id), d = dayBack(c.total > 0 && c.used < 10 ? 90 : 365);
    return pastOn.m === m || o.last >= d || (!!o.p && (pastOn.by.get(pure(o.nm).n) || []).some(function (x) { return x.p === o.p && same(m, x.nm) && x.last >= d; }));
  }
  // 그 사람으로 등록만 된 사람이 따로 남아 있다: 합치지 않은 까닭이 있다. 번호 없이 잰 것은 그 이름으로 등록만 된 누구의 것일 수도 있다
  function lone(o) { var x = mate(o.p, o.nm, true); return (!!x && !x.by) || (!o.p && named1(o.nm).some(function (y) { return y.src === 'inbody' && bare(y) && one(o, { p: full(y.phone), nm: nmOf(y) }); })); }
  // 지난 기록의 사람 o 가 어느 회원인가 { m, by }. 회원이 아니거나 정할 수 없으면 null. 번호만 같고 이름이 다른 사람(가족)은 정하지 않는다
  function oldWho(o) {
    var w, m, h, t; if (o.mix) return null;
    pastOn.o = o; w = whose(o.p, o.nm); pastOn.o = null; m = w && !w.far && w.m; if (!m) return null;
    if (w.by === 'n') return lone(o) ? null : w;   // byName 에서 다 보았다
    if (o.p && o.nm && !same(m, o.nm) && !near(m, o.p, o.nm) && !links(m, o.p).some(function (q) { return q.by === 't' && saidAs(q, o.nm); })) return null;   // 그 번호로 그 이름의 사람이 새로 재서 이 회원에게 들어와 있어도, 트레이너가 고른 것이 아니면 가족일 수 있다
    if (o.p || links(m, '').some(function (q) { return q.by === 't' && is(q, o.nm); })) return w;
    // 번호 없이 잰 사람을 이름으로 이 회원의 것으로 보아 두었다: 그 이름의 지난 기록까지 모두 이 회원의 것인지는 따로 본다
    h = tails(m); t = pure(m.name).t; return (o.q && h.length && h.indexOf(o.q) < 0) || lone(o) || clash(o, m, t && t === pure(o.nm).t ? t : '') ? null : w;
  }
  // 이름이 같은 회원. 번호가 있으면 쓰는 번호를 모르는 회원만 본다. 답은 whose 와 같다
  function byName(nm, p, self) {
    if (!nkey(nm)) return null;
    var a = pure(nm), t = a.t, o = pastOn && pastOn.o, l = named1(nm).filter(function (m) { return m !== self && !no(m, p, nm) && real(m); }), r = t ? l.filter(function (m) { return pure(m.name).t === t; }) : [];
    if (r.length) l = r; else t = '';   // 가르는 표시까지 같은 회원이 있으면 그 회원만 본다
    l = l.filter(function (m) { var h = tails(m); return (p ? (o ? fits : blank)(m, p) : !a.q || !h.length || h.indexOf(a.q) >= 0) && (!o || sides(m).every(function (x) { return one(o, x); })); });
    if (l.length > 1 && (p || a.q)) { r = l.filter(function (m) { return tails(m).length > 0; }); if (r.length) l = r; }   // 뒷자리까지 맞는 회원이 먼저다
    l = busy1(l);
    return !l.length ? null : l.length > 1 || (p && rival(nm, p, self, t, l[0])) || (o && (!fresh(o, l[0]) || clash(o, l[0], t))) ? { why: 'many' } : { m: l[0], by: 'n' };
  }
  // 번호 p, 이름 nm 으로 잰 사람이 어느 회원인가. { m, by } · 여럿이라 정할 수 없으면 { why: 'many' } · 이 기기에서 지운 회원이면 { why: 'gone' } · 그런 회원이 없으면 null
  // by = '' 번호와 이름이 다 맞거나 앞서 정해 둔 회원 · n · p (위의 m.ibs). far = 번호만 같고 이름은 다르다. 인바디로 등록만 된 사람은 여기서 보지 않는다(mate). self = 그 가운데 지금 임자를 찾는 사람
  function whose(p, nm, self) {
    var l = users(p, nm).filter(function (m) { return !no(m, p, nm) && real(m); }), n, b, m;
    function cut(f) { var r = l.filter(f); if (r.length) l = r; return r.length > 0; }
    // 이름이 맞는 회원, 연락처에 적었거나 트레이너가 고른 회원, 지금 수업하는 회원의 차례로 좁힌다
    n = l.length > 0 && (!nm || cut(function (m) { return same(m, nm) || links(m, p).some(function (q) { return !q.h && saidAs(q, nm); }); }) || cut(function (m) { return near(m, p, nm); }));
    if (!n) l = l.filter(function (m) { return sure(m, p) && !former(m, p); });   // 이름으로 찾은 번호는 짐작이다: 그 번호를 함께 쓰는 다른 사람까지 따라 들어가지 않는다
    cut(function (m) { return sure(m, p); });
    cut(function (m) { return links(m, p).some(function (q) { return q.by === 't' && saidAs(q, nm); }); });
    if (n) {
      m = busy1(l); if (m.length > 1) return { why: 'many' }; m = m[0];
      if (!rank(m) && !sure(m, p) && !former(m, p)) { b = byName(nm, p, self); if (b && b.m && rank(b.m)) return b; }   // 이름으로 찾아 두었던 회원은 만료되었고, 같은 이름의 유효회원이 있다
      return { m: m, by: exact(m, p, nm) || former(m, p) || known(m, p, nm) ? '' : 'p' };
    }
    if (!l.length && p && wasGone('d:' + p)) return { why: 'gone' };
    b = byName(nm, p, self);   // 번호를 쓰는 회원의 이름이 다르면(가족이 한 번호를 쓴다) 이름이 같은 회원이 따로 있는지 먼저 본다
    return b || (!l.length ? null : l.length > 1 ? { why: 'many' } : { m: l[0], by: 'p', far: true });
  }
  // 인바디로 등록만 된 사람 가운데 그 번호와 이름으로 잰 사람. by = n 이면 비어 있던 번호나 이름을 채운다. some = 그 이름의 회원이 있다: 번호 없이 잰 것은 번호 없이 등록된 사람의 것으로만 본다
  function mate(p, nm, some) {
    var l = (p ? find('p' + p) : named1(nm)).filter(function (x) { return x.src === 'inbody' && !no(x, p, nm) && bare(x); }), r;
    if (!p) { r = l.filter(function (x) { return !digits(x.phone); }); return r.length ? { m: r[0], by: '' } : l.length === 1 && !some ? { m: l[0], by: 'n' } : null; }
    r = l.filter(function (x) { return nm ? same(x, nm) || links(x, p).some(function (q) { return saidAs(q, nm); }) : !nmOf(x); });
    if (r.length) return { m: r[0], by: '' };
    if (!nm) return l.length === 1 ? { m: l[0], by: '' } : null;
    r = l.filter(function (x) { return !nmOf(x); });
    if (!r.length) r = named1(nm).filter(function (x) { return x.src === 'inbody' && !digits(x.phone) && !no(x, p, nm) && blank(x, p) && bare(x) && !rival(nm, p, null, '', x); });
    return r.length === 1 ? { m: r[0], by: 'n' } : null;
  }
  // 이 측정을 어디에 넣을지: { mid } 그 사람에게(by 가 있으면 link) · { make } 새로 등록(ask = 누구인지 정하지 못했다. 오늘 화면의 대기함이나 그 이름의 회원 화면에서 고른다) · { why } 대기함(gone 지운 회원 · none 번호도 이름도 없다)
  function target(it) {
    var p = phoneOf(it), nm = whoOf(it), w, x;
    if (!p && !nm) return { why: 'none' };
    w = whose(p, nm) || {}; x = mate(p, nm, !!(w.m || w.why));
    if (w.m && !(w.by === 'n' && x && !x.by)) return { mid: w.m.id, by: w.by };   // 그 번호로 등록된 사람이 따로 남아 있으면(합치지 않은 까닭이 있다: tidy) 이름으로 찾은 회원보다 그 사람이다
    if (x) return { mid: x.m.id, by: x.by };
    if (w.why ? w.why === 'gone' : wasGone(p ? 'p:' + p : 'n:' + nkey(nm))) return { why: 'gone' };
    return { make: true, ask: !!w.why };
  }
  // 번호 p, 이름 nm 으로 잰 사람을 m 의 것으로 적는다. was = 합친 사람에게 적혀 있던 글(join)
  function link(m, p, nm, by, was, k) {
    var b = bare(m), id = idOf(p, nm = nameOf(nm), k), q = ibsOf(m, p).filter(function (x) { return idOf(p, x.nm, x.k) === id; })[0];
    if (q && q.old && !pastOn) { unlink(m, q); q = null; }   // 지난 기록으로 찾은 사람이 새로 쟀거나 트레이너가 골랐다: 이제 짐작이 아니다. 지난 기록이 없던 것처럼 새로 적는다
    if (q && q.h && !pastOn) { q.nm = nm; delete q.h; NG.M.putMember(m); }   // 이름을 달리 적었으면 새로 잰 쪽의 이름을 쓴다
    if (q && !was && !b && !no(m, p, nm) && (by !== 't' || q.by === 't')) return;   // 이미 적혀 있다
    accept(m, p, nm); leave(m);
    if (b) {   // 인바디로 등록만 된 사람의 연락처와 이름은 인바디에 넣은 것이다
      if (nm && !nmOf(m)) m.name = nm;
      if (p && !digits(m.phone)) m.phone = fmtPhone(p);
    }
    if ((b || by !== 't') && exact(m, p, nm)) by = '';
    if (!q) { q = { p: p, nm: nm, by: by }; if (k) q.k = k; if (by === 'n' && !b && rank(m) < 2) q.weak = 1; if (pastOn) q[guessed(m, p, by) ? 'old' : 'h'] = 1; m.ibs = (m.ibs || []).concat(q); if (by === 'n' && !b && !pastOn && named.indexOf(m) < 0) named.push(m); }
    else if (by === 't') { q.by = by; delete q.weak; }
    Object.keys(was || {}).forEach(function (f) { var o = (q.was = q.was || {})[f]; q.was[f] = o ? [plus(o[0], was[f][0]), plus(o[1], was[f][1])] : was[f]; });
    enter(m); NG.M.putMember(m); return q;
  }
  function guessed(m, p, by) { return by === 'n' || (!!by && !own(m, p)); }   // 지난 기록만 보고 그렇게 적었으면 짐작인가
  function unlink(m, q) { leave(m); m.ibs = (m.ibs || []).filter(function (x) { return x !== q; }); if (!m.ibs.length) delete m.ibs; enter(m); }
  // q 와 함께 움직이는 것들. 연락처와 같은 번호는 이름마다 다른 사람이고(가족이 한 번호를 쓴다), 전에 연락처였던 번호는 이 회원의 이름으로 잰 것끼리, 그 밖의 번호는 이름을 달리 적었어도 한 사람이다
  function group(m, q) {
    if (!q.p || own(m, q.p)) return [q];
    var l = ibsOf(m, q.p), z = l.filter(function (x) { return !x.by; });
    return !z.length ? l : q.by ? [q] : z;
  }
  // 그 가운데 앞에 세우는 하나씩: 트레이너가 고른 것, 이름으로 찾은 것, 나머지, 지난 기록을 넣으면서 적은 것의 차례
  function leads(m) { return (m.ibs || []).filter(function (q) { var g = group(m, q), f = function (x) { return x.by === 't' ? 0 : x.old ? 3 : x.by === 'n' ? 1 : 2; }; return q === g.reduce(function (a, x) { return f(x) < f(a) ? x : a; }); }); }
  // 번호와 이름이 다 맞은 것이 아니라 회원 화면에 보이고 옮길 수 있는 것
  function open1(m, q) { return q.by === 't' || !exact(m, q.p, q.nm); }
  // 회원 m 에게 있는 것 가운데 q(와 함께 움직이는 것들)가 잰 기록
  function rowsOf(m, q) {
    var g = group(m, q), any = q.p && !own(m, q.p) && g.length === ibsOf(m, q.p).length, ph = q.p ? mark('p:' + q.p) : '', nk = {};
    g.forEach(function (x) { nk[x.k ? mark('k:' + x.k) : nmark(x.nm)] = 1; });
    return S.inbody.filter(function (r) { return r.memberId === m.id && (r.ph || '') === ph && (any || (!!(r.ph || r.nk) && !!nk[r.nk || ''])); });
  }
  var NONAME = '이름 없음';
  function nmOf(x) { return x.name.indexOf(NONAME) === 0 ? '' : x.name; }   // 등록만 된 사람이 인바디에 적은 이름
  function add(nm, p, branch) {
    var m = NG.M.addMember({ name: nm || (NONAME + ' ' + p.slice(-4)).trim(), phone: p ? fmtPhone(p) : '', memo: '' }, 0);
    m.src = 'inbody'; m.ibAt = Date.now(); if (branch) m.ibBranch = String(branch).slice(0, 20);
    enter(m); NG.M.putMember(m);
    return m;
  }
  // by 는 위와 같고, o 는 지금 연락처와 다른 번호다(전에 적어 두었던 번호)
  function line(m, q) {
    var more = []; group(m, q).forEach(function (x) { if (x.nm && !alike(x.nm, q.nm) && !more.some(function (s) { return alike(s, x.nm); })) more.push(x.nm); });   // 함께 움직이는 것 가운데 이름을 달리 적은 것
    var l = rowsOf(m, q); return { v: idOf(q.p, q.nm, q.k), by: q.by || (own(m, q.p) ? 'p' : q.p ? 'o' : 'n'), nm: q.nm, more: more, other: IB.other(q.nm, m), tail: q.p.slice(-4), n: l.length, old: l.every(function (r) { return isOld(r.k); }) };   // old = 모두 지난 기록이다
  }
  // 이름이나 번호가 같은 회원들(but 은 빼고)이 아니라고 트레이너가 말했다
  function away(p, nm, but) { live().forEach(function (m) { if (m !== but && (has(m, p) || (!!nm && same(m, nm))) && real(m)) { reject(m, p, nm); NG.M.putMember(m); } }); }

  // ---- 옮기기와 합치기. 중간에 앱이 꺼져도 다음에 이어서 할 수 있는 차례로 적는다: 받는 쪽과 기록을 먼저, 떠나는 쪽은 그것이 다 적힌 뒤에 ----
  var wrote = null, went = {};   // wrote = 옮기는 동안 적은 기록들 · went = 합쳐서 없어진 사람 → 그 회원
  function moving(f, fin) { wrote = []; f(); Promise.all(wrote).then(fin).catch(function () { }); wrote = null; }
  function keep(r) { var p = DB.put('inbody', r); p.catch(function () { }); if (wrote) wrote.push(p); return r; }
  function drop(r) { S.inbody = S.inbody.filter(function (x) { return x !== r; }); DB.del('inbody', r.id).catch(function () { }); }
  // 기록 하나를 그 회원에게 넣거나 옮긴다. 결과지를 보고 손으로 먼저 적어 둔 것(같은 날, 같은 체중)이 있으면 하나로 두고, 그 기록의 빈칸만 채운다(fill = 채운 칸)
  function give(r, mid) {
    var had = S.inbody.indexOf(r) >= 0, t = r.k && S.inbody.filter(function (x) { return x !== r && x.k === r.k; })[0];
    if (t) {   // 같은 측정이 이미 있다(백업 파일을 합쳤다): 하나만 남긴다. 손으로 적어 둔 것이면 그 글은 남긴다
      if (had && r.src === 'auto') { drop(r); keep(noted(t, r)); }
      else if (had && t.src === 'auto' && t.memberId === mid) { drop(t); r.memberId = mid; return keep(noted(r, t)); }
      else if (had) { r.memberId = mid; keep(unfill(r)); }
      return t;
    }
    // 같은 측정이 받은편지함으로도 지난 기록으로도 왔다: 하나만 남기고, 받은편지함의 표식을 쓴다
    t = r.k && S.inbody.filter(function (x) { return x !== r && x.memberId === mid && x.k && isOld(x.k) !== isOld(r.k) && same1(x, r); })[0];
    if (t) { if (isOld(t.k)) ['k', 'ph', 'nk'].forEach(function (f) { if (r[f]) t[f] = r[f]; }); noted(t, r); if (had) drop(r); return keep(t); }
    t = r.src === 'auto' && S.inbody.filter(function (x) { return x !== r && x.memberId === mid && byHand(x, r); })[0];
    if (!t) { r.memberId = mid; if (!had) S.inbody.push(r); return keep(r); }
    fill(t, r);
    keep(had ? noted(t, r) : t); if (had) drop(r);
    return t;
  }
  function byHand(x, r) { return !x.k && (!x.ph || x.ph === r.ph) && (!x.nk || x.nk === r.nk) && x.date === r.date && near1(x, r); }
  function fill(t, r) { t.fill = Object.keys(r).filter(function (f) { return !/^(id|memberId|src|memo|mv)$/.test(f) && r[f] != null && (t[f] == null || t[f] === ''); }); t.fill.forEach(function (f) { t[f] = r[f]; }); }
  // 저절로 들어온 기록 r 을 버리고 t 를 남길 때, r 에 트레이너가 적어 둔 메모는 t 에 잇는다(들어올 때부터 있던 글 '인바디 PC · 지점'은 빼고)
  function noted(t, r) { var s = extra(r); if (r.src === 'auto' && s) t.memo = plus(t.memo, s); return t; }
  function extra(r) {
    var s = String(r.memo || ''), l = conf.codes.map(function (c) { return c.branch; }).concat(S.members.map(function (m) { return m.ibBranch; })).filter(Boolean).map(function (b) { return '인바디 PC · ' + b; }).concat('인바디 PC');
    l = l.filter(function (x) { return s.indexOf(x) === 0 && !/^[^\s·,.\/(]/.test(s.slice(x.length)); }).sort(function (a, b) { return b.length - a.length; });
    if (l[0]) s = s.slice(l[0].length).replace(/^[\s·,\/]+/, '');
    return s;
  }
  // 손으로 적어 둔 기록에서 받은 값을 도로 뺀다
  function unfill(r) { (r.fill || ['k', 'ph', 'nk']).forEach(function (f) { if (/^(k|ph|nk)$/.test(f)) delete r[f]; else r[f] = null; }); delete r.fill; return r; }
  function put(it, mid) { return give(toRec(it, mid), mid); }
  // 목표·주의사항·메모: 합칠 때는 잃는 글 없이 잇고, 도로 나눌 때는 이은 글만 뺀다. was = { 칸: [합친 사람에게 적혀 있던 글, 그 가운데 새로 이은 글] }
  function bits(s) { return String(s || '').split(' / ').filter(Boolean); }
  function plus(a, b) { var l = bits(a); bits(b).forEach(function (s) { if (l.indexOf(s) < 0) l.push(s); }); return l.join(' / '); }
  function mixText(m, x) {
    var was = null;
    ['goal', 'caution', 'memo'].forEach(function (f) {
      if (!x[f]) return;
      var h = bits(m[f]); (was = was || {})[f] = [x[f], bits(x[f]).filter(function (s) { return h.indexOf(s) < 0; }).join(' / ')]; m[f] = m[f] ? plus(m[f], x[f]) : x[f];
    });
    return was;
  }
  function cutText(m, was) { Object.keys(was).forEach(function (f) { var n = bits(was[f][1]); if (n.length) m[f] = bits(m[f]).filter(function (s) { return n.indexOf(s) < 0; }).join(' / '); }); }
  // 인바디로 등록만 된 x 를 m 에게 합친다: 측정과 적어 둔 글을 옮기고 x 를 없앤다
  function join(x, m, by) {
    var p = full(x.phone), nm = nmOf(x), ph = p && mark('p:' + p), nk = nmark(nm), l = S.inbody.filter(function (r) { return r.memberId === x.id; }), was = mixText(m, x);
    ['gender', 'birthYear'].forEach(function (f) { if (!m[f] && x[f]) m[f] = x[f]; });
    link(m, p, nm, by, was);
    (x.ibs || []).forEach(function (q) { link(m, q.p, q.nm, q.by === 't' ? 't' : by || q.by, q.was, q.k); });
    NG.M.putMember(m);
    moving(function () {
      l.forEach(function (r) {   // 표식이 없는 것(2.2.3 까지 들어온 것, 손으로 적은 것)은 이 사람의 번호와 이름으로 적어 나중에 가릴 수 있게 한다. 손으로 적은 것도 함께 옮긴다(mv)
        if (!r.ph && !r.nk) { if (p) r.ph = ph; if (nk) r.nk = nk; } if (r.src !== 'auto') r.mv = 1; give(r, m.id);
      });
    }, function () { return DB.del('members', x.id); });
    leave(x); S.members = S.members.filter(function (y) { return y !== x; }); went[x.id] = m.id;
    joined.push(Object.assign({ from: x.id, id: m.id, name: m.name, n: l.length }, bare(m) ? { ib: true } : null));
  }
  // 회원 a 의 것으로 본 사람 q 를 b 에게 넘긴다(by = 왜 b 인가). 손으로 적어 둔 기록에 합쳐 두었던 측정이면 손으로 적은 것은 남기고 잰 값만 보낸다
  function hand(a, q, b, by) {
    var l = rowsOf(a, q);
    group(a, q).forEach(function (y) {
      var x = {}, was = null; unlink(a, y);
      if (y.was) { Object.keys(y.was).forEach(function (f) { x[f] = y.was[f][0]; }); cutText(a, y.was); was = mixText(b, x); }
      was = link(b, y.p, y.nm, y === q ? by : 'p', was, y.k); if (was && y.old && was.by !== 't') was.old = 1;
    });
    moving(function () {
      l.forEach(function (r) {
        if (r.src === 'auto' || r.mv) return give(r, b.id);
        var c = Object.assign({}, r, { id: 'ib' + r.k, src: 'auto', memo: '인바디 PC' }); delete c.fill;
        keep(unfill(r)); give(c, b.id);
      });
    }, function () { var m = NG.M.member(a.id); if (m) NG.M.putMember(m); });   // 적는 사이에 a 가 다른 회원과 합쳐져 없어졌으면 되살리지 않는다
    return l.length;
  }
  // a 에게서 뺀 q 를 따로 둔다: 그 번호와 이름으로 등록만 된 사람이 있으면 그 사람, 없으면 새로 등록한다
  function alone(q, a) { var x = q.k ? null : mate(q.p, q.nm, true); return x && x.m !== a ? x.m : add(q.nm, q.p, ''); }

  function back(r) { if (r.src === 'auto') drop(r); else keep(unfill(r)); }   // 넣었던 지난 기록 하나를 도로 뺀다. 손으로 적은 것에 채웠으면 채운 칸만
  // m 에게 넣었던 q 의 지난 기록을 도로 뺀다. 그것뿐이었으면 q 를 이 회원의 것으로 보던 것도 그만둔다. 뺀 수를 돌려준다
  function pull(m, q) {
    var l = rowsOf(m, q).filter(function (r) { return isOld(r.k); });
    l.forEach(back);
    if (!rowsOf(m, q).length) { group(m, q).forEach(function (x) { unlink(m, x); }); NG.M.putMember(m); }
    return l.length;
  }
  // 앞서 정한 것을 다시 본다: 트레이너가 번호나 이름을 적어 임자가 드러났으면 그 회원에게 모으고, 어긋났으면 따로 둔다
  function tidy() {
    var held = function (m) { var h = !!IB.hold && IB.hold(m.id); if (h) late = true; return h; }, at1 = {};   // at1 = 넣어 둔 지난 기록 { '회원,번호의 표식,이름의 표식': [기록…] }
    S.inbody.forEach(function (r) { if (isOld(r.k)) { var k = [r.memberId, r.ph || '', r.nk || ''].join(); (at1[k] = at1[k] || []).push(r); } });
    live().forEach(function (m) {
      if ((!m.ibs && !m.ibNo) || bare(m)) return;
      var p = full(m.phone), l = !p || find('p' + p).some(function (z) { return z !== m && real(z); }) ? [] : ibsOf(m, p).filter(function (q) { return q.by && (!q.nm || same(m, q.nm)); });
      if ((l.length || undone(m, p).length) && !held(m)) { l.forEach(function (q) { q.by = ''; delete q.weak; delete q.old; }); undone(m, p).forEach(function (nm) { accept(m, p, nm); }); NG.M.putMember(m); }   // 이름으로 찾은 번호를 이 회원의 연락처에 적었다: 맞는 것이다
      // 지난 기록이 있을 곳은 늘 처음부터 다시 정한다: 그사이 달라졌으면 도로 빼고, 다른 회원의 것이면 그 회원에게 다시 들어간다(putOld). 누구의 것인지 알 수 없게 된 것은 회원 화면에서 고를 수 있다(twins)
      (m.ibs || []).forEach(function (q) {
        var id = idOf(q.p, q.nm), l = at1[[m.id, q.p && mark('p:' + q.p), nmark(q.nm)].join()] || [], w; if (q.by === 't' || q.k || (!q.old && !l.length)) return;
        w = inPast(function () { return oldWho(olds().at[id] || { id: id, p: q.p, nm: q.nm, q: pure(q.nm).q, last: '', r: [] }); }, m);
        if ((w && w.m === m) || l.some(function (r) { return r.src === 'auto' && extra(r); }) || held(m)) return;   // 그 기록에 트레이너가 메모를 적었으면 이 회원의 것으로 본 것이다
        l.forEach(back); if (q.old) unlink(m, q); NG.M.putMember(m); if (l.length) cutOld.push({ id: m.id, name: m.name, tail: q.p.slice(-4), n: l.length });
      });
      leads(m).forEach(function (q) {
        if (q.weak && rank(m) > 1) { delete q.weak; NG.M.putMember(m); }   // 이제 수업하는 회원이다
        if (q.old || q.h || q.by === 't' || (!q.by && (!q.p || own(m, q.p))) || (!q.p && !q.weak)) return;
        var w = null, z = !q.p ? [] : find('p' + q.p).filter(function (y) { return y !== m && sure(y, q.p) && (same(y, q.nm) || (near(y, q.p, q.nm) && !near(m, q.p, q.nm))) && !no(y, q.p, q.nm) && real(y); });
        if (z.length === 1) w = z[0];   // 그 이름의 다른 회원에게 그 번호를 적었다
        else if (q.by === 'p' ? !near(m, q.p, q.nm) : q.weak) { z = byName(q.nm, q.p, m); if (z && z.m && (q.by === 'p' || rank(z.m) > rank(m))) w = z.m; }   // 번호만 같아 넣었는데 그 이름의 회원을 새로 적었다 · 그 이름으로 수업하는 회원을 새로 적었다(weak)
        if ((!w && (!q.by || !q.p || (q.by === 'n' ? fits(m, q.p) : own(m, q.p)))) || held(m)) return;
        if (!rowsOf(m, q).length) { group(m, q).forEach(function (x) { unlink(m, x); }); NG.M.putMember(m); return; }   // 그렇게 잰 것이 하나도 없다: 빈 사람을 만들지 않는다
        if (w) return joined.push({ from: '', id: w.id, name: w.name, n: hand(m, q, w, own(w, q.p) ? 'p' : 'n') });
        z = alone(q, m); parted.push({ id: m.id, name: m.name, to: z.id, tail: q.p.slice(-4), n: hand(m, q, z, 'p') });   // 이 회원의 연락처에 다른 번호를 적었다
      });
    });
    var all = live().filter(function (x) { return x.src === 'inbody' && bare(x); }), at = {}, raw = {}; all.forEach(function (x, i) { at[x.id] = i; });
    if (!seen1 && conf.codes.length) S.inbody.forEach(function (r) { if (r.k && !r.ph && !r.nk) raw[r.memberId] = 1; });   // 누가 쟀는지 아직 적지 못했다(relabel): 합치면 섞여 있던 다른 사람의 것까지 이 사람의 것으로 적힌다
    all.forEach(function (x) {
      if (raw[x.id] || held(x)) return;
      var p = full(x.phone), nm = nmOf(x), w = p || nm ? whose(p, nm, x) : null, y;
      if (w && w.m && !held(w.m) && (!(w.by || w.far) || !kept(x))) return join(x, w.m, w.by);
      // 같은 번호와 이름으로 등록만 된 사람이 또 있다(백업 파일을 합쳤다): 먼저 있던 쪽에 모은다. 이름 없이 잰 것은 이름을 아는 쪽에 모은다
      if (p ? find('p' + p).length < 2 : !nm || digits(x.phone) || kept(x)) return;
      y = (p ? find('p' + p) : named1(nm)).filter(function (z) { return z !== x && z.id in at && (p ? full(z.phone) === p : !digits(z.phone)) && (!nm || same(z, nm)) && (at[z.id] < at[x.id] || (!nm && !!nmOf(z))) && !held(z); });
      if (y.length && (nm || y.length === 1)) join(x, y[0], 'n');
    });
  }
  // 2.2.3 까지 들어온 기록에는 누가 쟀는지가 없고, 번호만 보고 넣어서 다른 이름의 것이 섞여 있다. 상자에 아직 있는 측정이면 번호와 이름을 적어 지금 규칙으로 다시 본다
  function relabel(l) {
    var raw = {}, as = {}; S.inbody.forEach(function (r) { if (r.k && !r.ph && !r.nk) raw[r.k] = r; });
    l.forEach(function (it) { var r = raw[it.k], nm = whoOf(it); if (r && nm && !as[r.memberId]) as[r.memberId] = nm; });   // 그 사람이 등록될 때 인바디에 적혀 있던 이름
    // 연락처에 없는 번호이고 이름도 다른데 대기함에서 골라 넣은 것인가: 그 번호의 회원이 여럿이거나, 지운 번호이거나, 번호 없이 잰 것만 대기함에서 기다렸다. 아니면 연락처에 잘못 적었다가 고친 번호를 보고 들어온 것이다
    function chosen(m, p) { return !p || m.src === 'inbody' || wasGone('p:' + p) || find('p' + p).filter(function (x) { return x !== m && own(x, p); }).length > 1; }
    l.forEach(function (it) {
      var r = raw[it.k], m = r && NG.M.member(r.memberId), p = phoneOf(it), nm = whoOf(it); if (!m || m.sample || (!p && !nm)) return;
      if (p) r.ph = mark('p:' + p); if (nmark(nm)) r.nk = nmark(nm);
      if (bare(m) && nm && nmOf(m) && !same(m, nm) && !alike(as[m.id], nm)) m = alone({ p: p, nm: nm }, m);   // 번호를 함께 쓰는 다른 사람의 것이 섞여 있었다. 트레이너가 이름을 고친 사람이면(as) 그대로 둔다
      link(m, p, nm, own(m, p) ? 'p' : bare(m) || same(m, nm) ? '' : chosen(m, p) ? 't' : 'p');
      if (r.memberId === m.id) keep(r); else give(r, m.id);
    });
  }
  var late = false, still = false, seen1 = false;   // late = 미룬 것이 있다(창이 열려 있다: hold, 백업 파일을 적는 중이다: still) · seen1 = 앱을 연 뒤로 연결한 지점을 모두 읽어 보았다
  var pastIn = [], cutOld = [], pastBad = 0;   // 이번에 지난 기록을 넣은 회원 { id, name, n, guess 이름만 보고 넣었다 } · 도로 뺀 회원 { id, name, tail, n } · 지난 기록을 저장하지 못한 때
  var made = 0, named = [], joined = [], parted = [];   // 이번에 새로 등록한 수 · 이름으로 찾은 회원 · 합친 사람 { from 없어진 사람, id 회원, name, n 측정 수, ib 그 회원도 인바디로 등록만 되었다 } · 연락처와 번호가 달라 따로 둔 것 { id 회원, name, to, tail, n }
  function said(o) { return Object.assign({ made: made, named: named, joined: joined, parted: parted, past: pastIn, cut: cutOld }, o); }
  // 받아 둔 지난 기록 가운데 아직 없는 것을 그 회원에게 넣는다. 수천 건일 수 있어 찾는 표를 만들어 두고 한꺼번에 저장한다
  function putOld() {
    var l = olds(), at = {}, got = {}, out = new Set(), add = new Set(), cut = hidDays(), n = 0; if (!l.length || Date.now() - pastBad < LOOK_MS) return 0;
    S.inbody.forEach(function (r) { var d = r.memberId + '|' + r.date; (at[d] = at[d] || []).push(r); if (r.k) got[r.k] = 1; });
    inPast(function () {
      l.forEach(function (o) {
        var w = oldWho(o), c = 0; if (!w) return;
        o.r.forEach(function (it) {
          if (got[it.k] || hid(it)) return;
          var r = toRec(it, w.m.id), d = r.memberId + '|' + r.date, day = at[d] = at[d] || [], t;
          if (day.some(function (x) { return x.k && same1(x, r); }) || (cut[r.date] || []).some(function (x) { return same1(x, r); })) return;
          if (!c++) link(w.m, o.p, o.nm, w.by || '');
          t = day.filter(function (x) { return byHand(x, r); })[0];   // 손으로 적어 둔 것이 있으면 그 기록의 빈칸만 채운다
          if (t) fill(t, r); else { S.inbody.push(r); day.push(r); add.add(r); }
          out.add(t || r); got[it.k] = 1;
        });
        if (c) { n += c; pastIn.push({ id: w.m.id, name: w.m.name, n: c, guess: w.by === 'n' }); }
      });
    });
    // 저장하지 못했으면(폰 공간이 모자라다) 도로 뺀다: 언제든 다시 받을 수 있는 것이라, 다시 쓰려고 쌓아 두어 수업 저장을 막지 않는다
    if (n) DB.merge({ inbody: Array.from(out) }, {}).catch(function () { pastBad = Date.now(); S.inbody = S.inbody.filter(function (r) { return !add.has(r); }); });
    return n;
  }
  // 받은 측정을 이 기기 회원에게 넣고, 없는 사람은 회원으로 등록한다. 넣은 건수를 돌려준다
  function apply() {
    var n = 0, i = 0, j, k, l; made = 0; named = []; joined = []; parted = []; pastIn = []; cutOld = []; late = still;
    if (still || S.ready === false || DB.frozen) return 0;
    l = items.slice().sort(function (a, b) { var p = a.rec.date + (a.rec.time || ''), q = b.rec.date + (b.rec.time || ''); return p < q ? -1 : p > q ? 1 : 0; });
    k = l.filter(function (it) { return hide[it.k] && !hide[when1(it.rec)]; }); if (k.length) { k.forEach(function (it) { hide[when1(it.rec)] = hide[it.k]; }); saveHide(); }   // 지난 기록을 모르던 판에서 지운 것도 다시 들어오지 않게
    once(function () {
      relabel(l);
      do {   // 한 건이 들어가거나 한 사람이 합쳐지면 앞에서 정하지 못한 것의 임자가 정해지기도 한다: 더 할 것이 없을 때까지 본다(i = 끝나지 않을 때를 막는다)
        j = joined.length + parted.length; k = 0; tidy(); var got = stored();
        l.forEach(function (it) {
          if (!it.rec || hid(it) || got['ib' + it.k]) return;
          var t = target(it), m; if (t.why) return;
          if (t.make) { m = add(whoOf(it), phoneOf(it), it.branch); if (!t.ask) made++; } else m = NG.M.member(t.mid);
          link(m, phoneOf(it), whoOf(it), t.by || ''); put(it, m.id); k++;
        });
        n += k; if (!k && joined.length + parted.length === j) k = putOld();   // 지난 기록은 새로 잰 것이 모두 자리를 잡은 뒤에
      } while ((k || joined.length + parted.length > j) && ++i < 50);
    });
    return n;
  }
  function dayBack(n) { return new Date(Date.now() - n * 86400000 + 9 * 3600000).toISOString().slice(0, 10); }
  function cutDay() { return dayBack(SHOW_DAYS); }
  // 대기함: 이 기기에서 지운 회원 · 이름과 번호가 없는 측정, 그리고 저장은 해 두었지만 이름이나 번호가 같은 회원이 여럿이라 누구인지 정하지 못한 사람(id)
  function pending() {
    var cut = cutDay(), mine = [], none = [], got = stored(), own1 = {};   // own1 = 사람마다 { r 마지막 측정, n 건수, hand 손으로 적은 것이 있다 }
    S.inbody.forEach(function (r) { var o = own1[r.memberId] = own1[r.memberId] || { n: 0 }; o.n++; if (!r.k) o.hand = true; if (!o.r || o.r.date + (o.r.time || '') < r.date + (r.time || '')) o.r = r; });
    once(function () {
      items.forEach(function (it) {
        if (!it.rec || hid(it) || got['ib' + it.k] || it.rec.date < cut) return;
        var t = target(it), p = digits(it.who && it.who.phone);
        if (t.why) (t.why === 'none' ? none : mine).push({ k: it.k, name: whoOf(it), tail: p.length >= 4 ? p.slice(-4) : '', date: it.rec.date, time: it.rec.time || '', branch: it.branch || '', reason: t.why });
      });
      live().forEach(function (x) {
        var o = x.src === 'inbody' && own1[x.id], p, w; if (!o || o.hand || o.r.date < cut || touched(x) || !bare(x)) return;
        p = full(x.phone); w = p || nmOf(x) ? whose(p, nmOf(x), x) : null;
        if (w && w.why === 'many') mine.push({ id: x.id, name: x.name, tail: p.slice(-4), date: o.r.date, time: o.r.time || '', branch: x.ibBranch || '', reason: 'many', n: o.n });
      });
    });
    var by = function (a, b) { var p = a.date + a.time, q = b.date + b.time; return p < q ? 1 : p > q ? -1 : 0; };
    return { mine: mine.sort(by), none: none.sort(by) };
  }

  // PC 가 표식을 읽고 지난 기록을 올리는 데 1분쯤 걸린다: 그 뒤에 다시 읽어 본다. PC 가 꺼져 있을 수 있어 몇 번만 한다
  var askT = null, askN = 0;
  function askMore() {
    clearTimeout(askT); askT = null;
    if (!conf.codes.some(function (c) { return c.wait; }) || askN++ >= ASK_MAX) return;
    askT = setTimeout(function () { fetchAll(true).catch(function () { }); }, ASK_MS); if (askT.unref) askT.unref();
  }
  async function fetchAll(force) {
    await load();
    // 회원을 아직 읽지 않았거나(읽지 못했거나) 다른 창이 이어받았다: 지금 맞추면 있는 회원을 새 회원으로 또 등록한다
    if (!conf.codes.length || S.ready === false || DB.frozen) return { ok: true, added: 0, skipped: true };
    if (busy) return busy;
    if (!force && Date.now() - last < GAP) return { ok: true, added: 0, skipped: true };
    var end = null;   // 새로 잰 것을 먼저 알렸으면, 그 뒤에 지난 기록으로 한 일
    busy = (async function () {
      last = Date.now();
      var all = [], seen = {}, bad = 0, old = [], r, h = false;
      for (var i = 0; i < conf.codes.length; i++) {
        var c = conf.codes[i];
        try {
          var o = await readOne(c);
          c.branch = String(o.branch || c.branch || '').slice(0, 20); c.at = Date.now(); c.n = o.items.length; c.err = ''; c.boxAt = o.at || '';
          old.push([c, o]);
          o.items.forEach(function (it) { if (it && it.k && /^[0-9a-f]{8,40}$/.test(it.k) && it.rec && /^\d{4}-\d{2}-\d{2}$/.test(it.rec.date) && !seen[it.k]) { seen[it.k] = 1; it.branch = c.branch; all.push(it); } });
        } catch (e) { c.err = (e && e.message) || '받지 못함'; c.at = Date.now(); bad++; }
      }
      // 읽지 못한 지점의 지난 측정은 그대로 둔다
      items.forEach(function (it) { if (!seen[it.k] && conf.codes.some(function (c) { return c.err && c.branch === it.branch; })) { seen[it.k] = 1; all.push(it); } });
      items = all; seen1 = seen1 || !bad; save();
      r = said({ ok: !bad, added: apply() });
      // 지난 기록은 새로 잰 것을 넣은 뒤에 따로 받는다: 그것이 느리거나 받지 못해도 방금 잰 것은 바로 보인다. 받지 못한 것은 다음에 다시 한다
      if (old.some(function (x) { return x[1].hs; }) && Object.keys(r).some(function (k) { return k !== 'ok' && (Array.isArray(r[k]) ? r[k].length : r[k]); })) { tell(r); end = { ok: !bad, added: 0, made: 0, named: [], joined: [], parted: [], past: [], cut: [] }; }
      for (i = 0; i < old.length; i++) try { h = (await readPast(old[i][0], old[i][1])) || h; } catch (e) { old[i][0].pErr = (e && e.message) || '받지 못함'; }
      save(); if (!h) return r;
      h = said({ ok: !bad, added: apply() }); if (end) end = h;
      return Object.keys(h).reduce(function (a, k) { a[k] = k === 'ok' ? h[k] : Array.isArray(h[k]) ? r[k].concat(h[k]) : r[k] + h[k]; return a; }, {});
    })();
    try { var r = await busy; busy = null; askMore(); tell(end || r); return r; }
    finally { busy = null; }
  }
  function tell(r) { if (IB.onChange) try { IB.onChange(r); } catch (e) { } }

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
    // old = 그 PC 의 프로그램이 지난 기록을 보내지 못하는 판이다 · past = 지난 기록의 상태 { n, from, to 그 PC 에 있는 것, why 읽지 못한 까닭, t 알아보지 못한 표의 모양, wait PC 가 아직 읽지 않았다, err }
    codes: function () {
      return conf.codes.map(function (c) {
        var p = parse(c.code), o = { id: p ? p.id : '', branch: c.branch || '', at: c.at || 0, n: c.n || 0, err: c.err || '' };
        if (c.boxAt && !c.err && !c.hs) o.old = true;
        if (c.hs) o.past = Object.assign({}, c.hs, { wait: !!c.wait, err: c.pErr || '' });
        return o;
      });
    },
    // 이 폰의 회원에게 들어 있는 지난 기록 { m 회원 수, n 건수 }
    olds: function () { var l = {}, n = 0; S.inbody.forEach(function (r) { if (isOld(r.k)) { n++; l[r.memberId] = 1; } }); return { m: Object.keys(l).length, n: n }; },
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
      return Object.assign({}, r, { ok: true, read: r.ok, shared: shared });
    },
    remove: async function (id) {
      await load();
      var was = conf.codes.map(function (c) { return parse(c.code); }).filter(function (p) { return p && p.id === id; })[0];
      conf.codes = conf.codes.filter(function (c) { var p = parse(c.code); return !p || p.id !== id; });
      save(); items = []; last = 0; if (past[id]) { delete past[id]; savePast(); }
      await dropCode(id); if (was) await unwant(was);
      if (conf.codes.length) await fetchAll(true);
    },
    fetch: fetchAll,
    pending: pending,
    count: function () { var p = pending(); return p.mine.length + p.none.length; },
    item: function (k) { for (var i = 0; i < items.length; i++) if (items[i].k === k) return items[i]; return null; },
    // 대기함의 측정을 트레이너가 고른 회원에게 넣는다. 다음부터는 그 사람이 잰 것이 저절로 들어간다
    assign: function (k, mid) {
      var it = IB.item(k), m = NG.M.member(mid), p, nm, rec;
      if (!it || !m) return { ok: false, why: '측정이나 회원을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      p = phoneOf(it); nm = whoOf(it); link(m, p, nm, 't', null, p || nm ? '' : k);
      rec = put(it, mid); apply();
      return { ok: true, rec: rec };
    },
    // 대기함의 측정으로 회원을 새로 등록하고 넣는다(지운 회원을 다시 등록할 때)
    register: function (k) {
      var it = IB.item(k), p, nm, m; if (!it) return { ok: false, why: '측정을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      p = phoneOf(it); nm = whoOf(it);
      (p ? ['p:' + p, 'd:' + p] : []).concat(nm ? ['n:' + nkey(nm)] : []).forEach(function (t) { delete gone[mark(t)]; }); saveGone();
      m = add(nm, p, it.branch); away(p, nm); link(m, p, nm, '', null, p || nm ? '' : k); put(it, m.id); apply();
      return { ok: true, member: m };
    },
    // 회원을 지울 때: 자동으로 넣은 측정은 다시 들어오지 않게, 그 사람은 다시 자동 등록하지 않게 기억한다.
    // 인바디로 등록만 된 사람을 지운 것이면(d 가 없다) 이름이 같은 회원에게는 들어간다: 따로 생긴 것을 치운 것이다
    dropMember: function (m) {
      if (!m) return;
      S.inbody.forEach(function (r) { if (r.memberId === m.id && r.k && !isOld(r.k)) hide[r.k] = Date.now(); });   // 지난 기록은 숨기지 않는다: 회원이 아니면 어차피 들어오지 않고, 다시 등록하면 다시 들어온다
      var w = wants(m), ids = Object.keys(past); ids.forEach(function (id) { past[id].people = past[id].people.filter(function (x) { return wanted(x, w); }); past[id].s = ''; }); if (ids.length) savePast();
      var l = [], b = bare(m); [m.phone].concat((m.ibs || []).map(function (q) { return q.old ? '' : q.p; })).map(full).filter(Boolean).forEach(function (p) { l.push(mark('p:' + p)); if (!b) l.push(mark('d:' + p)); });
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
    // 자동으로 들어온 기록을 지울 때(지우기 전에 부른다): 다시 들어오지 않게 숨기고, 그 사람이 잰 것이 더 남지 않으면 이 회원의 것으로 보던 것도 그만둔다
    // 새로 잰 것은 이것뿐이고 지난 기록만 남으면, 그 지난 기록은 새로 잰 것이 없던 때처럼 다시 정한다(tidy)
    forget: function (rec) {
      var m = rec && NG.M.member(rec.memberId), q = m && leads(m).filter(function (x) { return rowsOf(m, x).indexOf(rec) >= 0; })[0], l = q ? rowsOf(m, q).filter(function (r) { return r !== rec; }) : [], g = q ? group(m, q) : [];
      if (rec && rec.k) { hide[rec.k] = hide[when1(rec)] = Date.now(); saveHide(); }
      if (!q) return;
      if (!l.length) g.forEach(function (x) { unlink(m, x); });
      else if (rec.k && !isOld(rec.k) && l.every(function (r) { return isOld(r.k); })) g.forEach(function (x) { if (x.by !== 't' && !x.old && !x.h) x[guessed(m, x.p, x.by) ? 'old' : 'h'] = 1; });
      else return;
      NG.M.putMember(m);
    },
    apply: apply,
    // 회원의 이름이나 연락처가 바뀌었다: 따로 등록돼 있던 사람을 합치고, 받아 둔 측정을 다시 맞춘다
    again: function () { var n = apply(); return said({ added: n }); },
    bare: bare,
    hold: null,   // (id) → 지금 합치면 안 되는 사람인가(app.js: 그 사람의 동의서나 어떤 창이 열려 있다)
    late: function () { return late; },   // 그래서 미룬 것이 있는가: 창이 닫히면 again 을 부른다
    pause: function (on) { still = !!on; },   // 백업 파일을 적는 동안 멈춘다: 그 사이에 합치거나 옮기면, 파일에서 온 것이 이미 없어진 사람에게 들어간다
    went: function (id) { var n = 0; while (went[id] && n++ < 20) id = went[id]; return n ? id : ''; },   // 합쳐서 없어진 사람이면 그 회원
    // 번호와 이름이 다 맞아서 넣은 것이 아닌 인바디: 회원 화면에 한 줄씩 보인다. { v 표식, by, nm 인바디에 적힌 이름, other 회원 이름과 다른가, tail 번호 끝자리, n 측정 수 }
    links: function (m) { return leads(m).filter(function (q) { return open1(m, q); }).map(function (q) { return line(m, q); }).filter(function (x) { return x.n > 0; }); },
    // 이 기록이 그렇게 넣은 것이면 그 줄
    from: function (m, r) { var q = r && leads(m).filter(function (x) { return open1(m, x) && rowsOf(m, x).some(function (y) { return y.id === r.id; }); })[0]; return q ? line(m, q) : null; },
    // 회원 목록에서 먼저 찾아 둘 글: 인바디에 적힌 이름과 같은 회원(but 은 빼고)이 있으면 그 이름
    seek: function (nm, but) { nm = nameOf(nm); return nm && live().some(function (m) { return m.id !== but && same(m, nm) && real(m); }) ? pure(nm).n : ''; },
    // 그렇게 넣은 것(v)이 다른 사람의 것이었다: 그 사람이 잰 것만 to 에게 옮긴다. to 가 없으면 따로 둔다. 앞으로 그 사람이 재는 것도 그쪽에 들어간다
    split: function (mid, v, to) {
      var a = NG.M.member(mid), b = to ? NG.M.member(to) : null, q = a && leads(a).filter(function (x) { return idOf(x.p, x.nm, x.k) === v; })[0], n;
      if (!q || (to && !b)) return { ok: false, why: '회원을 찾지 못했습니다.' };
      if (a === b) return { ok: false, why: '같은 회원입니다. 다른 회원을 고르세요.' };
      if (!b) {   // 지난 기록은 따로 둘 사람을 만들지 않고 뺀다: 그 PC 에 그대로 있다
        n = pull(a, q); if (a.ibs && a.ibs.indexOf(q) >= 0) { b = alone(q, a); away(q.p, q.nm, a); } else { if (!q.k) reject(a, q.p, q.nm); NG.M.putMember(a); apply(); return { ok: true, member: null, n: n }; }
      }
      n = hand(a, q, b, to ? 't' : 'p'); if (!q.k) reject(a, q.p, q.nm); if (to && bare(b)) reject(a, full(b.phone), nmOf(b));   // 등록만 된 사람에게 옮겼으면 그 사람도 이 회원이 아니다. a 는 기록이 다 옮겨진 뒤에 저장된다(hand)
      apply();
      return { ok: true, member: b, n: n };
    },
    // 인바디로 등록만 된 사람을 트레이너가 고른 회원에게 합친다
    merge: function (from, to) {
      var a = NG.M.member(from), b = NG.M.member(to), n;
      if (!a || !b) return { ok: false, why: '회원을 찾지 못했습니다.' };
      if (a === b) return { ok: false, why: '같은 사람입니다. 다른 회원을 고르세요.' };
      if (!bare(a)) return { ok: false, why: '수업이나 횟수를 적은 회원이라 합치지 않았습니다.' };
      n = S.inbody.filter(function (r) { return r.memberId === a.id; }).length;
      join(a, b, 't'); apply();
      return { ok: true, member: b, n: n };
    },
    // 이 회원과 이름이나 번호가 같은데 따로 등록돼 있는 사람들: 저절로 합치지 않은 까닭이 있어 회원 화면에서 고른다. { id, nm 이름이 다르면 그 이름, tail 번호 끝자리, n 측정 수, last 마지막 측정일 }
    // 회원 이름에 다른 말이 붙어 있어도(김회원 저녁) 보여 준다. 그런 이름은 저절로 넣지 않는다(김회원 어머니)
    // 그 뒤에 지난 기록에만 있는 사람들(old, 셋까지): 번호가 같고 이름이 다르거나, 이름이 같은데 정하지 못했다. 이 회원의 번호로 잰 것이 있으면 다른 번호는 보여 주지 않고, 그 번호를 알면 한 해 안에 잰 사람만 보여 준다
    twins: function (mid) {
      var m = NG.M.member(mid), year = dayBack(365), l; if (!m || m.sample || bare(m)) return [];
      l = inPast(function () {
        var mine1 = function (p) { return own(m, p) || (!!p && ibsOf(m, p).length > 0); }, any = olds().some(function (o) { return mine1(o.p); });
        return olds().filter(function (o) {
          var mine = mine1(o.p); if (!mine && !same(m, o.nm) && !holds(m, o.nm)) return false;
          if (no(m, o.p, o.nm) || ibsOf(m, o.p).some(function (q) { return is(q, o.nm); }) || oldWho(o)) return false;
          if (mine) return true;
          if (o.p && (any || find('p' + o.p).some(function (x) { return x !== m; }))) return false;
          return o.last >= year || (fits(m, o.p) && !tails(m).length);
        });
      }).map(function (o) { var a = pure(o.nm), b = pure(m.name); return { id: o.id, old: true, nm: a.n === b.n && a.t === b.t && (!a.q || a.q === b.q || a.q === o.p.slice(-4)) ? '' : o.nm, tail: o.p.slice(-4), n: o.r.length, last: o.last }; }).sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : a.id < b.id ? 1 : -1; }).slice(0, 3);
      return live().filter(function (x) { var p = full(x.phone); return x !== m && x.src === 'inbody' && (same(x, m.name) || holds(m, nmOf(x)) || has(m, p)) && !no(m, p, nmOf(x)) && bare(x); }).map(function (x) {
        var l = NG.M.inbodyOf(x.id); return { id: x.id, nm: same(x, m.name) ? '' : x.name, tail: full(x.phone).slice(-4), n: l.length, last: l.length ? l[l.length - 1].date : '' };
      }).filter(function (x) { return x.n > 0; }).concat(l);
    },
    // 지난 기록에만 있는 사람(twins 의 old)이 이 회원이라고 트레이너가 골랐다
    take: function (id, mid) {
      var m = NG.M.member(mid), o = olds().filter(function (x) { return x.id === id; })[0], n; if (!m || !o) return { ok: false, why: '그사이 기록이 바뀌었습니다. 화면을 다시 열어 주세요.' };
      n = NG.M.inbodyOf(mid).length; link(m, o.p, o.nm, 't'); apply(); return { ok: true, member: m, n: NG.M.inbodyOf(mid).length - n };
    },
    // 이 회원(mid 가 없으면 이름이나 번호가 같은 모든 회원)과 다른 사람이다: 다시 권하지 않는다. 그래서 남은 쪽이 정해지면 바로 넣는다
    apart: function (id, mid) {
      var x = NG.M.member(id), m = mid && NG.M.member(mid), o = m && !x && olds().filter(function (y) { return y.id === id; })[0];
      if (o) { reject(m, o.p, o.nm); NG.M.putMember(m); return IB.again(); }   // 지난 기록에만 있는 사람
      if (!x) return said({ added: 0 });
      if (m) { reject(m, full(x.phone), nmOf(x)); NG.M.putMember(m); } else away(full(x.phone), nmOf(x));
      return IB.again();
    },
    // 인바디에 적힌 이름과 이 회원의 이름이 다른가(이름 없이 쟀으면 다르다고 보지 않는다)
    other: function (nm, m) { nm = nameOf(nm); return !!nm && nm.indexOf(NONAME) !== 0 && !same(m, nm); },
    _t: { open: open, seal: seal, unseal: unseal, wants: wants, olds: olds, pure: pure, alike: alike, same1: same1, past: function (x) { if (x) { past = x; oldL = null; pastBad = 0; } return past; }, conf: function () { return conf; }, parse: parse, digits: digits, target: target, mark: mark, nmark: nmark, set: function (x) { items = x; seen1 = true; }, reset: function (c) { conf = { codes: c || [] }; hide = {}; gone = {}; items = []; past = {}; oldL = null; pastIn = []; cutOld = []; pastBad = 0; askN = 0; clearTimeout(askT); askT = null; loaded = null; last = 0; made = 0; named = []; joined = []; parted = []; late = still = seen1 = false; went = {}; } }
  };
  if (g.addEventListener) g.addEventListener('online', function () { sync().then(function (r) { if (!(r && r.got) && conf.codes.length) fetchAll(true); }, function () { }); });
  NG.F = NG.F || {}; NG.F.inbox = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
