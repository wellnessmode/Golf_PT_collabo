/* 내셔널짐 PT 수업일지 — 일지 확인 기록(/pt-look)과 센터가 함께 쓰는 운동 이름(/pt-words)
   저장 서버가 그 길을 알릴 때만(/__ver 의 look, stt.words) 주고받는다. 수업 중에는 아무것도 하지 않는다.
   1) 일지 확인 기록: 받아쓴 글과 일지가 맞게 적혔는지 보고 앱을 고치기 위한 것. AI 정리가 끝났을 때와 일지를 확정했을 때 올린다.
      - 6판 동의서에 서명한 뒤에 시작한 수업만 글과 일지를 올린다(회원 이름은 '회원'으로 바꾼다). 그 앞의 수업은 녹음 상태를 나타내는 숫자만, 녹음 동의가 없는 회원의 수업은 아무것도 올리지 않는다.
      - 서버는 수업한 날부터 30일 뒤에 지운다. 동의를 철회하거나 수업이나 회원을 지우면 바로 지운다(인터넷이 없으면 적어 두었다가 지운다).
   2) 운동 이름: 확정한 일지에서 선생님들이 새로 쓴 이름과 잘못 들린 말을 모아 보내고(L.learnNames), 센터의 것을 받아 목록에 더한다(L.setLearned).
      받아쓰기 엔진에 미리 알려 줄 말(L.sttWords)도 함께 보낸다. 어느 회원의 어느 수업에서 나왔는지는 보내지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, M = NG.M, S = NG.S, U = NG.U, L = NG.L;
  var DAY = 86400000, KEEP = 14 * DAY, WORDS_MS = 3 * 3600000, AGAIN = 600000;
  var RETRY = [60000, 300000, 1800000];   // 실패했을 때 다시 해 보는 간격
  // sent = { 수업 id: [올린 판, 올린 때] } · del = 서버에서 지울 수업 id · dic = 센터에서 받은 이름 { v, ex, fix, no } · sig = 마지막으로 올린 이름 목록의 표 · at = 이름을 마지막으로 주고받은 때
  var st = { sent: {}, del: [], dic: null, sig: '', at: 0 };
  var loaded = null, run = null, again = false, force = false, asked = 0, fails = 0, own = null;

  function load() {
    if (!loaded) {
      var p = loaded = DB.kvGet('look').then(function (v) {
        if (!v || typeof v !== 'object') return;
        var d = st.del, s = st.sent;   // 읽기 전에 생긴 것
        st = { sent: Object.assign(v.sent && typeof v.sent === 'object' ? v.sent : {}, s), del: (Array.isArray(v.del) ? v.del : []).concat(d), dic: v.dic && typeof v.dic === 'object' ? v.dic : null, sig: String(v.sig || ''), at: Number(v.at) || 0 };
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  function save() { return load().then(function () { return DB.kvSet('look', st); }).catch(function () { }); }
  function base() { var c = g.APP_CONFIG || {}; return String(c.R2_WORKER_URL || '').replace(/\/+$/, ''); }
  function token() { return (NG.Auth && NG.Auth.token && NG.Auth.token()) || ''; }
  function who() { return (NG.Auth && NG.Auth.user && NG.Auth.user()) || ''; }
  function can(k) { return !!(NG.AI && NG.AI[k] && NG.AI[k]()); }
  function off() { return !S.ready || !!M.live() || DB.frozen || !base() || (g.navigator && navigator.onLine === false); }

  async function req(method, path, body, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, ms || 20000) : null;
    try {
      var r = await fetch(base() + path, {
        method: method, cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined,
        headers: Object.assign({ 'X-PT-Token': token() }, body ? { 'Content-Type': 'application/json' } : {}), body: body || undefined
      });
      var j = null; try { j = await r.json(); } catch (e) { }
      return { status: r.status, ok: r.ok && !!j && j.ok === true, j: j || {} };
    } catch (e) { return { status: 0, ok: false, j: {} }; }
    finally { if (tm) clearTimeout(tm); }
  }
  // 이 길이 없는 서버로 되돌려졌다: 서버가 할 수 있는 일을 다시 묻게 한다
  function gone(r) { if ((r.status === 404 || r.status === 405) && NG.AI && NG.AI.capsLoad) NG.AI.capsLoad(true).catch(function () { }); }

  // ---------- 일지 확인 기록 ----------
  // 마이크의 이름에는 사람 이름이 들어 있을 수 있다("아무개의 AirPods"). 종류만 적는다
  function micKind(l) {
    l = String(l || ''); var t = (NG.Rec && NG.Rec._t) || {};
    if (!l || /^이름 없음/.test(l)) return 'unknown';
    if (/air\s?pods|에어팟/i.test(l)) return 'airpods';
    if (/buds|버즈|bluetooth|블루투스|headset|hands-?free|헤드셋/i.test(l)) return 'bluetooth';
    if (t.isExtName && t.isExtName(l)) return 'external';
    return t.isBuiltin && t.isBuiltin(l) ? 'phone' : 'other';
  }
  function dev() {
    var a = (g.navigator && navigator.userAgent) || '', os = /iPhone|iPad|iPod/.test(a) || (/Macintosh/.test(a) && g.navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(a) ? 'android' : 'pc', app = false;
    try { app = !!(navigator.standalone || (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches)); } catch (e) { }
    return os + ((NG.Rec && NG.Rec.native) ? '-app' : app ? '-home' : '-tab') + ' ' + ((/(?:OS |Android |Version\/|Chrome\/)(\d+)/.exec(a) || [])[1] || '');
  }
  function num(v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 1000) / 1000 : v === true ? 1 : undefined; }
  var NUMS = ['startAt', 'endAt', 'planMin', 'doneAt', 'sttOk', 'sttEmpty', 'emptyRun', 'sttBad', 'sttLost', 'sttCut', 'sttDead', 'gapMs', 'recIssue', 'recCut', 'recMore', 'autoExt', 'micFell', 'aiTry', 'aiAt', 'aiTx', 'aiLate', 'txLate'];
  // 녹음 중에 생긴 일 [수업 시작부터 몇 초, 종류, 값]. 값은 숫자이거나 정해 둔 말뿐이다: 마이크의 이름 같은 글은 올리지 않는다. 녹음이 끊긴 까닭을 찾는 데 쓴다
  var EVS = ['start', 'hidden', 'visible', 'mute', 'unmute', 'ended', 'reacq-ok', 'reacq-fail', 'needtap', 'dead', 'extmic', 'seek', 'wd', 'stop', 'gone', 'cam', 'camoff'];
  function evs(s) {
    return (Array.isArray(s.recLog) ? s.recLog : []).filter(function (x) { return x && EVS.indexOf(x.k) >= 0 && x.t > 0; }).slice(-80).map(function (x) {
      var v = String(x.v || ''), o = [Math.round((x.t - s.startAt) / 1000), x.k];
      if (x.k === 'visible' || x.k === 'dead' || x.k === 'seek') v = parseInt(v, 10); else if (x.k === 'stop') v = parseInt(v.slice(4), 10); else if (x.k !== 'gone' && x.k !== 'reacq-fail') v = '';
      else v = v.replace(/[^A-Za-z_ -]/g, '').slice(0, 40);
      if (v === 0 || v) o.push(v); return o;
    });
  }
  // 건강 내용 기록에 동의하지 않은 회원의 것이면, 받아쓴 글이든 일지든 건강 내용이 든 문장을 뺀다. 문장 부호 없이 길게 적힌 글에서는 그 말의 앞뒤만 뺀다
  var ILL = new RegExp(L.HEALTH_RE.source + '|' + L.SICK_RE.source, 'i'), SICK = new RegExp('[^\n]{0,60}(?:' + ILL.source + ')[^\n]{0,60}', 'gi'), CUT = '(건강 내용은 뺌)';
  function well(v) {
    if (typeof v === 'string') return !ILL.test(v) ? v : v.split('\n').map(function (l) {
      return l.replace(/([.!?。])\s+/g, '$1\n').split('\n').map(function (x) { return !ILL.test(x) ? x : x.length > 160 ? x.replace(SICK, ' ' + CUT + ' ') : CUT; }).join(' ');
    }).join('\n');
    if (Array.isArray(v)) return v.map(well);
    if (!v || typeof v !== 'object') return v;
    var o = {}; Object.keys(v).forEach(function (k) { o[k] = well(v[k]); }); return o;
  }
  // 연결한 인바디 PC 의 상태: 지점, 지난 기록의 수, 읽지 못한 까닭과 그 자료 표의 모양(표와 칸의 이름. 사람의 이름·번호·값은 들어 있지 않다: agent/inbody 의 dbShape)
  function ibs() {
    var l = NG.IB ? NG.IB.codes() : []; if (!l.length) return undefined;
    return l.slice(0, 3).map(function (c) { var p = c.past || {}; return { b: c.branch, n: p.n, why: c.err ? 'err' : c.old ? 'prog' : p.why || undefined, t: p.why === 'shape' ? String(p.t || '').slice(0, 6000) : undefined }; });
  }
  // 수업 하나 → 올릴 내용. full = 글과 일지까지(6판 동의서에 서명한 뒤의 수업)
  function record(s, slim) {
    var m = M.member(s.memberId), full = !slim && M.lookOk(m, s), a = s.ai2 || null, tx = s.tx || [], n = {}, o;
    NUMS.forEach(function (k) { var v = num(s[k]); if (v !== undefined) n[k] = v; });
    o = {
      v: 1, app: NG.VER, full: full ? 1 : 0, cs: M.consentVer(m), dev: dev(), up: Date.now(), st: s.status, n: n,
      mic: (s.mics || []).map(micKind), want: s.micWant ? micKind(s.micWant) : undefined, ins: Array.isArray(s.micIns) ? s.micIns.slice(0, 3).map(function (x) { return num(Number(x)); }) : undefined, rec: s.recInfo ? { raw: s.recInfo.raw === false ? 0 : 1, rate: num(Number(s.recInfo.rate)) } : undefined,
      ev: s.recLog ? evs(s) : undefined, holes: s.holes ? s.holes.map(function (x) { return [Math.round((x[0] - s.startAt) / 1000), Math.round((x[1] - s.startAt) / 1000)]; }) : undefined, sig: s.recSig,   // sig: 꺼진 화면에서 서버에 보낸 신호 [닿은 수, 닿지 않은 수]
      snd: (s.snd || []).slice(0, 200),
      tx: tx.map(function (x) { return { q: x.q, at: num(x.at), dur: num(x.dur), eng: x.eng || '', len: String(x.t || '').length }; }),
      ai: { st: s.aiState || '', err: s.aiErr ? String(s.aiErr).slice(0, 200) : undefined, model: a ? a.model : undefined, mode: a ? a.mode : undefined, q: a ? a.q : undefined, at: a ? num(a.at) : undefined, ex: (s.entries || []).filter(function (e) { return e && e.src === 'ai'; }).length, sus: a ? (a.suspects || []).length : undefined },
      recap: s.recap ? { len: String(s.recap.t || '').length } : undefined,
      mid: NG.Mid ? NG.Mid.count(s) : undefined,   // 수업 중간 정리: 물은 횟수, 받지 못한 횟수, 쓴 토큰
      ib: ibs()
    };
    if (!full) return M.hideAll(m, U.clone(o));
    // 건강 내용 기록에 동의하지 않은 회원이면 손으로 적은 건강 메모는 뺀다(AI에 보낼 때와 같다). 나머지 글은 끝에서 문장마다 본다
    var ho = !!(m.consent && m.consent.health), sick = function (t) { return !ho && ILL.test(String(t || '')); };
    o.no = s.no; o.tot = s.tot;
    o.txt = tx.map(function (x) { return String(x.t || ''); });
    if (s.recap) o.recap = { t: s.recap.t, h: (s.recap.h || []).map(function (x) { return x && x.t; }) };
    o.memos = (s.memos || []).map(function (x) { return x && x.text; }).filter(function (t) { return t && !sick(t); });
    o.entries = (s.entries || []).map(function (e) {
      return { name: e.name, part: e.part, unit: e.unit, src: e.src, need: e.need ? 1 : 0, did: L.performed(e) ? 1 : 0, sets: (e.sets || []).map(function (x) { return [x.w == null ? null : x.w, x.r == null ? null : x.r, x.done ? 1 : 0]; }), fb: e.fb, fbEd: e.fbEd ? 1 : undefined, touched: e.touched ? 1 : undefined, ren: e.ren, note: e.note && !sick(e.note) ? e.note : undefined, ai: e.ai };
    });
    if (a) o.ai2 = a;
    if (s.mid) o.mid = Object.assign({ ex: s.mid.ex, fix: s.mid.fix, w: s.mid.w }, o.mid);
    // 운동 이름을 열쇠로 둔 것은 [이름, 값]으로 푼다: 사람 이름을 빼는 일은 글에만 한다
    o.rej = Object.keys(s.aiNo || {}).filter(function (k) { return s.aiNo[k] !== 2; }).map(function (k) { var h = s.aiNo[k]; return [k, typeof h === 'string' ? h : (h && h.g) || '']; });   // 2 = 이름을 고친 것. 그 카드에 ren 으로 적혀 있다
    o.ask = Object.keys(s.susAsk || {}).map(function (k) { return [k, s.susAsk[k]]; });
    ['summary', 'coaching', 'homework', 'high', 'cond'].forEach(function (k) { if (typeof s[k] === 'string' && s[k]) (o.shown = o.shown || {})[k] = s[k]; });   // 회원이 보는 글
    return M.hideAll(m, ho ? U.clone(o) : well(U.clone(o)));
  }
  // 올릴 때가 된 수업. 새 수업과 방금 정리를 마쳤거나 확정한 수업(force)은 바로, 그 뒤에 조금씩 고친 것은 10분에 한 번
  function stamp(s) { return s.status + ':' + (s.updatedAt || 0); }
  function pend(all) {
    var now = Date.now();
    return S.sessions.filter(function (s) {
      if (s.status === 'live' || s.imp || !(now - s.startAt < KEEP) || st.del.indexOf(s.id) >= 0) return false;
      var m = M.member(s.memberId), was = st.sent[s.id];
      return m && !m.sample && M.recOk(m) && (!was || (was[0] !== stamp(s) && (all || now - was[1] > AGAIN)));
    }).sort(function (a, b) { return b.startAt - a.startAt; });
  }
  // 서버에서 지울 것. 답을 받지 못했으면 다음에 다시 한다
  async function wipe() {
    while (st.del.length && !off()) {
      var ids = st.del.slice(0, 50), r = await req('DELETE', '/pt-look?ids=' + ids.map(encodeURIComponent).join(','));
      if (!r.ok && r.status !== 400) { gone(r); return false; }
      st.del = st.del.filter(function (x) { return ids.indexOf(x) < 0; });
      await save();
    }
    return !st.del.length;
  }
  async function put(s, slim) {
    var b; try { b = JSON.stringify(record(s, slim)); } catch (e) { return null; }
    return req('PUT', '/pt-look?id=' + encodeURIComponent(s.id) + '&at=' + s.startAt, b, 40000);
  }
  async function ups(all) {
    var l = pend(all).slice(0, 30), i, s, r, was;
    for (i = 0; i < l.length; i++) {
      if (off()) return true;   // 수업을 시작했다: 남은 것은 끝난 뒤에
      s = M.session(l[i].id); if (!s) continue;
      was = stamp(s); r = await put(s) || await put(s, true) || { ok: true };   // 기록을 만들지 못한 수업(자료가 상한 것) 하나 때문에 다른 수업이 멈추지 않게 건너뛴다
      if (r.status === 413) r = await put(s, true) || { ok: true };
      if (!r.ok && r.status !== 400) { gone(r); return false; }   // 400: 폰의 시계가 틀렸거나 받을 수 없는 내용이다. 되풀이해 보내지 않는다
      if (st.del.indexOf(s.id) >= 0) { await wipe(); continue; }   // 올리는 사이에 지웠거나 동의를 철회했다
      st.sent[s.id] = [was, Date.now()]; await save();
    }
    return true;
  }
  function tidy() { var now = Date.now(); Object.keys(st.sent).forEach(function (id) { var s = M.session(id); if (!s || now - s.startAt > 31 * DAY) delete st.sent[id]; }); }

  // ---------- 운동 이름 ----------
  // 이름 목록에서 빼야 할 사람 이름: 이 폰의 회원과 선생님들
  function people() { return S.members.filter(function (m) { return !m.sample; }).map(function (m) { return m.name; }).concat((NG.Auth && NG.Auth.USERS) || [], S.set.trainer || []); }
  // 이 폰에서 배운 것과 센터에서 받은 것을 목록에 넣는다. 저장해 둔 것이 있으면 인터넷이 없어도 쓴다
  function apply() { L.setLearned(L.learnMix(own, st.dic)); }
  // 배우는 것은 최근 반년의 수업에서만: 그 앞의 것은 서버가 기억하고 있다
  function learn() {
    var from = Date.now() - 183 * DAY;
    own = L.learnNames(S.sessions.filter(function (s) { var m = s.startAt > from && M.member(s.memberId); return m && !m.sample; }).map(function (s) {
      if (M.recOk(M.member(s.memberId))) return s;
      // 녹음 동의가 없거나 거둔 회원의 수업에서는 들린 말을 쓰지 않는다. 선생님이 확정한 운동 이름만 센다
      var no = {}; Object.keys(s.aiNo || {}).forEach(function (k) { no[k] = 1; });
      return Object.assign({}, s, { aiNo: no, entries: (s.entries || []).map(function (e) { return e && Object.assign({}, e, { ai: null }); }) });
    }), people()); apply();
  }
  async function words() {   // 가장 가까운 이름(ex 의 마지막 칸)만 달라졌으면 다시 올리지 않는다: 이름이 센터 목록에 들어가면 비워지는 칸이다
    for (var i = 0; i < 2; i++) {   // 받은 이름이 엔진에 알려 줄 말에도 들어가므로 한 번 더 볼 수 있다
      var b = { words: L.sttWords(people()), ex: own.ex, fix: own.fix }, sig = who() + ':' + U.hash(JSON.stringify([b.words, b.ex.map(function (r) { return r.slice(0, 7); }), b.fix])), v = st.dic && st.dic.v ? '?v=' + encodeURIComponent(st.dic.v) : '';
      var put = sig !== st.sig, r = put ? await req('PUT', '/pt-words' + v, JSON.stringify(b)) : i ? null : await req('GET', '/pt-words' + v);
      if (!r) break;
      if (!r.ok) { gone(r); return false; }
      if (put) st.sig = sig;
      if (!r.j.same && r.j.v) { st.dic = { v: String(r.j.v), ex: r.j.ex, fix: r.j.fix, no: r.j.no }; if (r.j.off) st.dic.off = r.j.off; }
      st.at = Date.now(); await save(); apply();
    }
    return true;
  }

  // 할 일을 모두 한다. 한 번에 하나만 돈다. all = 방금 정리하거나 확정한 것이 있다. 끝까지 했으면 true, 지금은 할 수 없으면(수업 중, 로그인 전, 인터넷 없음) null
  function sync(all) {
    if (all) force = true;
    if (run) { again = true; return run; }
    run = go().catch(function () { return false; }).then(function (ok) { run = null; if (ok !== null) fails = ok ? 0 : fails + 1; return ok; });
    return run;
  }
  async function go() {
    var ok = true, all;
    await load();
    do {
      again = false; all = force; asked = Date.now();
      try { if (all || !own) learn(); } catch (e) { }   // 인터넷이 없어도 이 폰에서 배운 것은 바로 쓴다. 배우지 못해도 아래의 지우기는 한다
      if (off() || !token()) return null;
      if (NG.AI && NG.AI.capsLoad) await NG.AI.capsLoad(false);
      force = false; ok = true; tidy();
      var clean = can('lookV') && await wipe();   // 지워 달라는 것부터
      if (own && can('wordsV') && (all || Date.now() - st.at > WORDS_MS)) ok = await words();
      if (can('lookV')) ok = clean && (await ups(all)) && ok;
    } while (again);
    return ok;
  }

  var Look = NG.Look = {
    sync: sync, record: record, people: people,
    // 앱을 열 때: 저장해 둔 이름부터 넣고(인터넷이 없어도 쓴다), 이어서 주고받는다
    boot: function () { return load().catch(function () { }).then(function () { apply(); return sync(); }); },
    // 앱이 5초마다, 그리고 앱으로 돌아올 때(back) 부른다. 할 일이 있을 때만 움직인다
    look: function (back) {
      if (run || off() || !token() || (g.document && document.visibilityState === 'hidden')) return;
      var t = Date.now() - asked;
      if (!force && t < (fails ? RETRY[Math.min(fails, 3) - 1] : back ? 20000 : 60000)) return;
      if (force || (can('wordsV') && Date.now() - st.at > WORDS_MS) || (can('lookV') && (st.del.length || pend(false).length))) sync(); else asked = Date.now();
    },
    // 이 수업들의 확인 기록을 서버에서 지운다: 동의를 철회했거나 수업이나 회원을 지웠다
    drop: function (ids) {
      ids = ids.filter(function (id) { return id && st.del.indexOf(id) < 0; }); if (!ids.length) return;
      st.del = st.del.concat(ids); ids.forEach(function (id) { delete st.sent[id]; }); save();
      if (can('lookV')) sync();
    },
    // 받아쓴 구간 하나의 소리와 받아쓰기를 나타내는 숫자(글이 비었거나 버린 구간도 적는다)
    piece: function (s, it, r) {
      var i = (it && it.info) || {}, t = String((r && r.text) || ''), o = { q: it.seq, eng: r ? String(r.engine || '') : 'bad', chars: t.replace(/\s/g, '').length };
      ['ms', 'peak', 'rms95', 'rms50', 'floor', 'clip', 'act', 'mutedMs', 'hiddenMs'].forEach(function (k) { var v = num(i[k]); if (v !== undefined) o[k] = v; });
      if (i.label) o.mic = micKind(i.label);
      if (r && r.words) o.words = r.words;
      if (r && r.hint) o.hint = r.hint;
      if (i.raw === false) o.raw = 0;
      s.snd = (s.snd || []).filter(function (x) { return x.q !== o.q; }).concat([o]).slice(-200);
    },
    // 설정의 "연결 상태"에 보일 것
    info: function () { return { more: L.learned().length, heard: L.learnedFix().length, all: L.exList().length, at: st.at, words: can('wordsV'), look: can('lookV'), wait: st.del.length + (can('lookV') ? pend(true).length : 0) }; },
    _t: { st: function () { return st; }, micKind: micKind, pend: pend, words: words }
  };
  try { g.addEventListener('online', function () { if (S.ready && !M.live() && (st.del.length || fails)) sync(); }); } catch (e) { }
  NG.F = NG.F || {}; NG.F.look = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
