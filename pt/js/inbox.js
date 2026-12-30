/* 내셔널짐 PT 수업일지 — 지점 인바디 PC에서 측정값 받기
   지점 공용 PC의 인바디 자동 업로드 프로그램(agent/inbody)이 측정값을 저장 서버의 pti/<id>.json 에 암호화해 올린다.
   이 앱은 연결 코드(NGIB1.<id>.<열쇠>)로 그 파일을 읽어 풀고, 이 기기 회원과 맞춘다.
   - 로그인한 폰은 지점 연결 코드를 저장 서버(/pt-ib, 로그인 토큰이 있어야 읽고 씀)와 맞춘다.
     한 폰에서 코드를 한 번 넣으면 로그인한 다른 폰은 앱을 열 때 저절로 받아 연결된다.
   - 번호가 같은 회원이 1명이면 그 회원 인바디 기록에 바로 넣는다. 한 번호를 여럿이 쓰면 이름까지 같은 쪽이다.
   - 번호로 찾지 못했어도 이름이 같은 회원이 있고 그 회원의 연락처가 비어 있으면 그 회원에게 넣는다(대표님 2026-12-30: 번호를 적지 않아도 일단 들어가게).
     같은 이름이 여럿이면 횟수를 적고 지금 수업하는 회원이다. 그 번호는 m.ibNm 에 적어 두어, 다른 사람의 것이었으면 회원 화면에서 옮긴다(split).
   - 맞는 회원이 없으면 회원으로 새로 등록하고 넣는다(표시: 인바디로 등록). 그 사람이 이미 있는 회원으로 드러나면(연락처를 나중에 적었다, 이름이 같다) 합친다(tidy).
     이름은 같은데 연락처에 다른 번호가 적혀 있으면 합치지 않고, 그 회원 화면에 보여 트레이너가 고른다(twins).
   - 누구인지 정하지 못하거나(같은 번호나 이름이 여럿), 이 기기에서 지운 회원이거나, 이름·번호가 모두 없으면 오늘 화면의 인바디 대기함에 남긴다.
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
  // 견줄 이름 { n 이름, t 같은 이름을 가르려고 끝에 붙인 숫자나 영문 한 글자 }. 괄호 안의 메모와 끝의 '님'·'회원님'은 보지 않는다
  function pure(s) {
    var a = nkey(s), b = a.replace(/[(\[（].*$/, ''), q; if (b.length < 2) return { n: a, t: '' };
    ['회원님', '고객님', '회원', '님'].some(function (x) { var i = b.length - x.length, y = i > 1 && b.slice(i) === x; if (y) b = b.slice(0, i); return y; });
    q = /^(.*[가-힣]{2})[-_.]?(\d{1,2}|[a-z])$/.exec(b);
    return q ? { n: q[1], t: q[2] } : { n: b, t: '' };
  }
  // 같은 이름인가. 가르는 표시는 한쪽에만 있으면 보지 않고, 둘 다 있으면 같아야 한다(김회원2 와 김회원3 은 다른 사람이다)
  function alike(a, b) { a = pure(a); b = pure(b); return !!a.n && a.n === b.n && (!a.t || !b.t || a.t === b.t); }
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
    var r = it.rec || {}, p = phoneOf(it);
    var o = { id: 'ib' + it.k, memberId: mid, date: r.date, time: r.time || '', weight: num(r.w), smm: num(r.smm), fatMass: num(r.bfm), fatPct: num(r.pbf), bmi: num(r.bmi), bmr: num(r.bmr), visceral: num(r.vfl), score: num(r.score), memo: '인바디 PC' + (it.branch ? ' · ' + it.branch : ''), src: 'auto', k: it.k };
    if (p) o.ph = mark('p:' + p);   // 어느 번호로 잰 것인지의 표식: 다른 사람의 것이었으면 이것으로 골라 옮긴다(split)
    return o;
  }
  function num(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : null; }
  function live() { return S.members.filter(function (m) { return !m.sample && !m.archived; }); }
  function phoneOf(it) { var p = digits(it.who && it.who.phone); return /^01\d{8,9}$/.test(p) ? p : ''; }
  // 회원에게 적어 둔 연락처가 가리키는 휴대폰 번호. 앞의 010 이나 0 을 빼고 적은 것도 알아본다. 휴대폰 번호가 아니면 ''
  function full(s) {
    var d = digits(s); if (/^\d{8}$/.test(d)) d = '010' + d; else if (/^1\d{9}$/.test(d)) d = '0' + d;
    return /^01\d{8,9}$/.test(d) ? d : '';
  }
  // 이 회원이 쓰는 번호인가. ibPhone = 연락처와 다른 번호로 재는 회원의 그 번호(회원 정보 창에서 보고 고친다), ibNm = 이름이 같아 이 회원의 것으로 본 번호(link)
  function has(m, p) { return !!p && (full(m.phone) === p || full(m.ibPhone) === p || (!!m.ibNm && m.ibNm.p === p)); }
  // 쓰는 번호를 모르는 회원: 이름으로 찾아도 된다. 뒷자리만 적어 두었으면 p 의 뒷자리와 같아야 한다
  function blank(m, p) { var d = digits(m.phone); return !m.ibNm && !digits(m.ibPhone) && (!d || (!!p && d.length >= 4 && d.length < 8 && p.slice(-d.length) === d)); }
  function same(m, nm) { return alike(m.name, nm); }
  // 인바디로 등록만 된 사람: 수업도 횟수도 동의서도 계획도 없다(어느 폴더에 있든). 이런 사람만 다른 회원과 합친다
  function bare(m) {
    var mine = function (x) { return x.memberId === m.id; };
    return m.src === 'inbody' && !m.consent && !m.consentWas && !m.rid && !m.crmId && !m.cr && !m.nextPlan && !m.period && !S.sessions.some(mine) && !S.ledger.some(mine);
  }
  // 같은 이름으로 잰 다른 번호가 또 있고 그 임자를 모른다(인바디로 등록만 되었거나 아직 넣지 못했다): 이름만으로는 어느 쪽이 그 회원인지 알 수 없다
  // ibSep = 이름이 같아도 다른 사람이라고 트레이너가 따로 둔 사람. 헷갈릴 일이 없다
  // t = 가르는 표시까지 같은 회원을 찾았을 때 그 표시: 그것까지 같은 이름만 본다
  function rival(nm, p, not, t) {
    var l = live(), like = function (s) { return alike(s, nm) && (!t || pure(s).t === t); };
    return l.some(function (m) { var q = full(m.phone); return m !== not && !m.ibSep && q && q !== p && like(m.name) && bare(m); }) || items.some(function (it) {
      var q = phoneOf(it); if (!q || q === p || hide[it.k] || !like(it.who.name) || wasGone('p:' + q)) return false;
      return !l.some(function (m) { return has(m, q); });
    });
  }
  // 이름이 같은 회원이 여럿이면 지금 수업하는 회원으로 본다: 유효회원 가운데 횟수를 적었거나 수업을 한 사람, 그런 사람이 없으면 유효회원
  function busy1(l) {
    if (l.length < 2) return l;
    var on = l.filter(function (m) { return NG.M.dirOf(m) === 'on'; }), w = on.filter(function (m) { var mine = function (x) { return x.memberId === m.id; }; return S.ledger.some(mine) || S.sessions.some(mine); });
    return w.length === 1 ? w : on.length === 1 ? on : l;
  }
  // 이름으로 찾은 회원 { m }. 누구인지 정할 수 없으면 { why }, 없으면 null. p = 잰 번호(쓰는 번호를 모르는 회원만 본다. 없으면 이름만 본다) · not = 견주지 않을 사람
  function byName(nm, p, not) {
    if (!nkey(nm)) return null;
    var l = live().filter(function (m) { return m !== not && same(m, nm); }), t = pure(nm).t, r = t ? l.filter(function (m) { return pure(m.name).t === t && !bare(m); }) : [], x;
    if (r.length) l = r; else t = '';   // 가르는 표시까지 같은 회원이 있으면 그 회원만 본다
    if (p) l = l.filter(function (m) { return blank(m, p); });
    r = l.filter(function (m) { return !bare(m); }); x = !!p && l.length > 0 && rival(nm, p, not, t);
    if (r.length) { r = busy1(r); return r.length > 1 || x ? { why: 'many' } : { m: r[0] }; }
    return l.length === 1 && !x ? { m: l[0] } : l.length && !p ? { why: 'many' } : null;   // 인바디로 등록만 된 사람들뿐이면 트레이너에게 묻지 않고 새로 등록한다
  }
  // 이 측정을 어디에 넣을지: {mid} 회원에게(by = 이름으로 찾았다. 그 회원의 것으로 적어 둘 번호) / {make} 새로 등록 / {why} 대기함(many·gone·none)
  function target(it) {
    var p = phoneOf(it), nm = nameOf(it.who && it.who.name), n;
    if (p) {
      var ms = live().filter(function (m) { return has(m, p); });
      if (ms.length > 1) { n = ms.filter(function (m) { return same(m, nm); }); if (n.length === 1) ms = n; }   // 가족이 한 번호를 쓴다
      if (ms.length === 1) return { mid: ms[0].id };
      if (ms.length > 1) return { why: 'many' };
      n = byName(nm, p);
      if (n) return n.m ? { mid: n.m.id, by: p } : n;
      return wasGone('p:' + p) ? { why: 'gone' } : { make: true };
    }
    if (!nm) return { why: 'none' };
    n = byName(nm, '');
    if (n) return n.m ? { mid: n.m.id } : n;
    return wasGone('n:' + nkey(nm)) ? { why: 'gone' } : { make: true };
  }
  // 앞으로 이 번호로 잰 것이 이 회원에게 들어가게 한다: 연락처가 비어 있으면 채우고, 다른 번호가 있으면 인바디 번호로 따로 적는다
  function setPhone(m, p) { if (!p || has(m, p)) return; if (blank(m, p)) m.phone = fmtPhone(p); else m.ibPhone = fmtPhone(p); }
  // 번호 p 를 이 회원의 것으로 본다. 트레이너가 적은 것이 아니므로 연락처에는 넣지 않고 따로 적어, 회원 화면에 알리고 다른 사람이면 옮길 수 있게 한다
  // ibNm = { p 번호, k 그 번호로 잰 기록의 표식(기록의 ph), nm 인바디에 적힌 이름, at }
  function link(m, p, nm) {
    if (bare(m) || (m.ibNm && m.ibNm.p !== p)) setPhone(m, p);
    else { m.ibNm = { p: p, k: mark('p:' + p), nm: nameOf(nm), at: Date.now() }; if (named.indexOf(m) < 0) named.push(m); }
    NG.M.putMember(m);
  }
  // sep = 이름이 같은 회원이 있어도 다른 사람이다
  function add(nm, p, branch, sep) {
    var m = NG.M.addMember({ name: nm || (NONAME + ' ' + p.slice(-4)), phone: p ? fmtPhone(p) : '', memo: '' }, 0);
    m.src = 'inbody'; m.ibAt = Date.now(); if (branch) m.ibBranch = String(branch).slice(0, 20);
    if (sep) m.ibSep = 1;
    NG.M.putMember(m);
    return m;
  }
  function make(it, sep) { return add(nameOf(it.who && it.who.name), phoneOf(it), it.branch, sep); }
  var NONAME = '이름 없음', wrote = null;   // wrote = 합치는 동안 적은 기록들: 다 적힌 뒤에 합친 사람을 지운다
  function keep(r) { var p = null; try { p = DB.put('inbody', r); p.catch(function () { }); } catch (e) { } if (wrote) wrote.push(p); return r; }
  // 기록 하나를 그 회원에게 넣거나 옮긴다. 결과지를 보고 손으로 먼저 적어 둔 것(같은 날, 같은 체중)이 있으면 하나로 두고, 그 기록의 빈칸만 채운다
  function give(r, mid) {
    var had = S.inbody.indexOf(r) >= 0, t = r.k && r.weight != null && S.inbody.filter(function (x) { return x !== r && x.memberId === mid && !x.k && x.date === r.date && x.weight != null && Math.abs(x.weight - r.weight) < 0.051; })[0];
    if (!t) { r.memberId = mid; if (!had) S.inbody.push(r); return keep(r); }
    Object.keys(r).forEach(function (k) { if (!/^(id|memberId|src|memo)$/.test(k) && (t[k] == null || t[k] === '')) t[k] = r[k]; });
    keep(t);
    if (had) { S.inbody = S.inbody.filter(function (x) { return x !== r; }); DB.del('inbody', r.id).catch(function () { }); }
    return t;
  }
  function put(it, mid) { return give(toRec(it, mid), mid); }
  // 인바디로 등록만 된 x 를 회원 m 에게 합친다: 측정을 옮기고, x 에 적어 둔 것이 있으면 m 의 빈칸을 채운 뒤 x 를 없앤다. auto = 앱이 이름으로 찾은 것이다(트레이너가 고른 것이 아니다)
  // 옮긴 기록이 저장소에 다 적힌 뒤에 x 를 지운다: 사이에 앱이 꺼지면 다음에 이어서 합친다
  function join(x, m, auto) {
    var p = full(x.phone), l = S.inbody.filter(function (r) { return r.memberId === x.id; });
    if (p && auto) link(m, p, x.name); else setPhone(m, p);
    setPhone(m, full(x.ibPhone));
    ['goal', 'gender', 'birthYear'].forEach(function (k) { if (!m[k] && x[k]) m[k] = x[k]; });
    ['caution', 'memo'].forEach(function (k) { if (x[k] && x[k] !== m[k]) m[k] = (m[k] ? m[k] + ' / ' : '') + x[k]; });
    NG.M.putMember(m);
    wrote = [];
    l.forEach(function (r) { if (p && r.k && !r.ph) r.ph = mark('p:' + p); give(r, m.id); });
    Promise.all(wrote).then(function () { return DB.del('members', x.id); }).catch(function () { });
    wrote = null;
    S.members = S.members.filter(function (y) { return y !== x; });
    joined.push({ from: x.id, id: m.id, name: m.name, n: l.length });
  }
  // 인바디로 등록만 된 사람이 이미 있는 회원으로 드러나면 합친다: 그 회원에게 같은 번호가 있거나(나중에 적었다), 이름이 같고 그 회원이 쓰는 번호를 모른다
  function tidy() {
    var all = live(), b = {}, real = all.filter(function (m) { if (!bare(m)) return true; b[m.id] = 1; return false; });
    // 이름으로 찾은 번호를 트레이너가 연락처에 손으로 적었다: 맞는 것이다
    real.forEach(function (m) { var q = m.ibNm; if (q && same(m, q.nm) && (full(m.phone) === q.p || full(m.ibPhone) === q.p)) { delete m.ibNm; NG.M.putMember(m); } });
    all.forEach(function (x) {
      if (!b[x.id] || (IB.hold && IB.hold(x.id))) return;
      var p = full(x.phone), t = p ? real.filter(function (m) { return has(m, p); }) : [], n;
      if (t.length) {
        if (t.length > 1 || x.ibSep) t = t.filter(function (m) { return same(m, x.name); });
        if (t.length === 1) join(x, t[0], !same(t[0], x.name) && x.name.indexOf(NONAME) !== 0);
        return;
      }
      if (x.ibSep || !real.some(function (m) { return same(m, x.name) && (!p || blank(m, p)); })) return;
      n = byName(x.name, p, x);
      if (n && n.m && !b[n.m.id]) join(x, n.m, true);
    });
  }
  var made = 0, named = [], joined = [];   // 이번에 새로 등록한 수 · 이름으로 찾은 회원 · 합친 사람 { from 없어진 사람, id 회원, name, n 측정 수 }
  function said(o) { return Object.assign({ made: made, named: named, joined: joined }, o); }
  // 받은 측정을 이 기기 회원에게 넣고, 없는 사람은 회원으로 등록한다. 넣은 건수를 돌려준다
  function apply() {
    var n = 0, j, k, l; made = 0; named = []; joined = [];
    if (S.ready === false || DB.frozen) return 0;
    l = items.slice().sort(function (a, b) { var p = a.rec.date + (a.rec.time || ''), q = b.rec.date + (b.rec.time || ''); return p < q ? -1 : p > q ? 1 : 0; });
    do {   // 한 건이 들어가거나 한 사람이 합쳐지면 앞에서 정하지 못한 것의 임자가 정해지기도 한다: 더 할 것이 없을 때까지 본다
      j = joined.length; k = 0; tidy();
      l.forEach(function (it) {
        if (hide[it.k] || imported(it.k) || !it.rec) return;
        var t = target(it);
        if (t.make) { t.mid = make(it).id; made++; }
        if (t.by) link(NG.M.member(t.mid), t.by, it.who.name);
        if (t.mid) { put(it, t.mid); k++; }
      });
      n += k;
    } while (k || joined.length > j);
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
      return said({ ok: !bad, added: added });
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
      return Object.assign({}, r, { ok: true, read: r.ok, shared: shared });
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
    // 트레이너가 고른 회원에게 넣는다. 그 번호도 이 회원의 것으로 적어, 다음부터는 저절로 들어간다. tel = 연락처를 채웠다
    assign: function (k, mid) {
      var it = IB.item(k), m = NG.M.member(mid), was = m && m.phone;
      if (!it || !m) return { ok: false, why: '측정이나 회원을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      if (m.ibNm && m.ibNm.p === phoneOf(it)) delete m.ibNm;
      setPhone(m, phoneOf(it)); NG.M.putMember(m);
      var rec = put(it, mid); apply();
      return { ok: true, rec: rec, tel: m.phone !== was };
    },
    // 대기함의 측정으로 회원을 새로 등록하고 넣는다(지운 회원을 다시 등록할 때)
    register: function (k) {
      var it = IB.item(k); if (!it) return { ok: false, why: '측정을 찾지 못했습니다.' };
      if (imported(k)) return { ok: false, why: '이미 넣은 측정입니다.' };
      var p = phoneOf(it), nm = nameOf(it.who && it.who.name);
      if (p) delete gone[mark('p:' + p)]; if (nm) delete gone[mark('n:' + nkey(nm))]; saveGone();
      var m = make(it, true); put(it, m.id); apply();
      return { ok: true, member: m };
    },
    // 회원을 지울 때: 자동으로 넣은 측정은 다시 들어오지 않게, 그 사람은 다시 자동 등록하지 않게 기억한다
    dropMember: function (m) {
      if (!m) return;
      S.inbody.forEach(function (r) { if (r.memberId === m.id && r.k) hide[r.k] = Date.now(); });
      var l = [m.phone, m.ibPhone, m.ibNm && m.ibNm.p].map(full).filter(Boolean).map(function (p) { return mark('p:' + p); });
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
    // 회원의 이름이나 연락처가 바뀌었다: 따로 등록돼 있던 사람을 합치고, 받아 둔 측정을 다시 맞춘다
    again: function () { var n = apply(); return said({ added: n }); },
    bare: bare,
    hold: null,   // (id) → 지금 합치면 안 되는 사람인가(app.js: 그 사람의 동의서나 어떤 창이 열려 있다)
    // 이름이 같아 넣은 것이 다른 사람의 것이었다: 그 번호로 잰 것만 to 에게 옮긴다. to 가 없으면 새 사람으로 따로 둔다. 앞으로 그 번호로 재는 것도 그쪽에 들어간다
    split: function (mid, to) {
      var M = NG.M, a = M.member(mid), b = to ? M.member(to) : null, q = a && a.ibNm, l;
      if (!q || (to && !b)) return { ok: false, why: '회원을 찾지 못했습니다.' };
      if (a === b) return { ok: false, why: '같은 회원입니다. 다른 회원을 고르세요.' };
      l = S.inbody.filter(function (r) { return r.memberId === a.id && r.ph === q.k; });
      delete a.ibNm; M.putMember(a);
      if (b) { setPhone(b, q.p); if (bare(b)) b.ibSep = 1; M.putMember(b); } else b = add(q.nm, q.p, '', true);
      // 손으로 적어 둔 기록에 합쳐 두었던 것은 그 기록을 남기고 떼어 낸다. 떼어 낸 측정은 아래 apply 가 옮길 회원에게 넣는다
      l.forEach(function (r) { if (r.src === 'auto') give(r, b.id); else { delete r.k; delete r.ph; keep(r); } });
      apply();
      return { ok: true, member: b, n: l.length };
    },
    // 인바디로 등록만 된 사람을 트레이너가 고른 회원에게 합친다
    merge: function (from, to) {
      var a = NG.M.member(from), b = NG.M.member(to), n;
      if (!a || !b) return { ok: false, why: '회원을 찾지 못했습니다.' };
      if (a === b) return { ok: false, why: '같은 사람입니다. 다른 회원을 고르세요.' };
      if (!bare(a)) return { ok: false, why: '수업이나 횟수를 적은 회원이라 합치지 않았습니다.' };
      n = S.inbody.filter(function (r) { return r.memberId === a.id; }).length;
      join(a, b); apply();
      return { ok: true, member: b, n: n };
    },
    // 이 회원과 이름이 같은데 따로 등록돼 있는 사람들: 연락처가 다르거나 같은 이름이 또 있어 저절로 합치지 않았다. { id, tail 번호 끝자리, n 측정 수, last 마지막 측정일 }
    twins: function (mid) {
      var m = NG.M.member(mid); if (!m || m.sample || bare(m)) return [];
      return live().filter(function (x) { return x !== m && x.src === 'inbody' && !x.ibSep && same(x, m.name) && bare(x); }).map(function (x) {
        var l = NG.M.inbodyOf(x.id); return { id: x.id, tail: digits(x.phone).slice(-4), n: l.length, last: l.length ? l[l.length - 1].date : '' };
      }).filter(function (x) { return x.n > 0; });
    },
    // 이름이 같아도 다른 사람이다: 다시 권하지 않는다
    apart: function (id) { var x = NG.M.member(id); if (x) { x.ibSep = 1; NG.M.putMember(x); } },
    // 인바디에 적힌 이름과 이 회원의 이름이 다른가(이름 없이 쟀으면 다르다고 보지 않는다)
    other: function (nm, m) { nm = nameOf(nm); return !!nm && nm.indexOf(NONAME) !== 0 && !same(m, nm); },
    // 이름으로 찾은 번호(ibNm)가 이 회원에게 적어 둔 번호이기도 한가: 번호가 같아 넣었는데 인바디에 적힌 이름만 다르다
    tel: function (m) { return !!m.ibNm && (full(m.phone) === m.ibNm.p || full(m.ibPhone) === m.ibNm.p); },
    _t: { open: open, parse: parse, digits: digits, target: target, mark: mark, set: function (x) { items = x; }, reset: function () { conf = { codes: [] }; hide = {}; gone = {}; items = []; loaded = null; last = 0; made = 0; named = []; joined = []; } }
  };
  if (g.addEventListener) g.addEventListener('online', function () { sync().then(function (r) { if (!(r && r.got) && conf.codes.length) fetchAll(true); }, function () { }); });
  NG.F = NG.F || {}; NG.F.inbox = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
