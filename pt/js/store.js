/* 내셔널짐 PT 수업일지 — 상태와 자료 다루기(회원·수업·횟수·인바디) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, DB = NG.DB;

  var S = NG.S = { ready: false, set: {}, members: [], sessions: [], inbody: [], ledger: [], sttErr: '' };
  var DEF = { trainer: '', branch: '', lessonMin: 50, autoEnd: true, segSec: 180, recOn: true, onboarded: false };
  var M = NG.M = {};
  var dirty = {}, saveTimer = null;

  M.load = async function () {
    await DB.open();
    var set = await DB.kvGet('settings');
    S.set = Object.assign({}, DEF, set || {});
    // 녹음 구간은 3분 이상만 쓴다(서버 호출 수를 줄이기 위해). 예전 값이 더 짧으면 3분으로 올린다.
    if (!(Number(S.set.segSec) >= 180)) S.set.segSec = 180;
    S.members = await DB.all('members');
    S.sessions = await DB.all('sessions');
    S.inbody = await DB.all('inbody');
    S.ledger = await DB.all('ledger');
    S.ready = true;
  };
  // 다른 창에서 바뀐 자료를 다시 읽기 전에, 이 창에 남은 저장 예약을 버린다
  M.dropDirty = function () { dirty = {}; clearTimeout(saveTimer); };
  M.saveSet = function () { return DB.kvSet('settings', S.set).catch(function () { }); };

  M.member = function (id) { for (var i = 0; i < S.members.length; i++) if (S.members[i].id === id) return S.members[i]; return null; };
  M.session = function (id) { for (var i = 0; i < S.sessions.length; i++) if (S.sessions[i].id === id) return S.sessions[i]; return null; };
  M.sessionsOf = function (mid) { return S.sessions.filter(function (s) { return s.memberId === mid; }).sort(function (a, b) { return b.startAt - a.startAt; }); };
  M.ledgerOf = function (mid) { return S.ledger.filter(function (l) { return l.memberId === mid; }).sort(function (a, b) { return b.at - a.at; }); };
  M.inbodyOf = function (mid) { return S.inbody.filter(function (r) { return r.memberId === mid; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); };
  M.pack = function (mid) { return L.packInfo(M.ledgerOf(mid)); };
  M.live = function () { for (var i = 0; i < S.sessions.length; i++) if (S.sessions[i].status === 'live') return S.sessions[i]; return null; };
  M.activeMembers = function () { return S.members.filter(function (m) { return !m.archived; }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }); };

  M.putMember = function (m) {
    if (!M.member(m.id)) S.members.push(m);
    return DB.put('members', m).catch(function () { });
  };
  M.putSession = function (s) {
    s.updatedAt = Date.now();
    if (!M.session(s.id)) S.sessions.push(s);
    delete dirty[s.id];
    return DB.put('sessions', s).catch(function () { });
  };
  // 입력 중에는 0.5초 모아서 저장
  M.touchSession = function (s) {
    s.updatedAt = Date.now(); dirty[s.id] = true;
    clearTimeout(saveTimer); saveTimer = setTimeout(M.flush, 500);
  };
  M.flush = function () {
    clearTimeout(saveTimer);
    var ids = Object.keys(dirty); dirty = {};
    ids.forEach(function (id) { var s = M.session(id); if (s) DB.put('sessions', s).catch(function () { }); });
  };

  M.addLedger = function (mid, type, qty, note, sessionId, at) {
    var l = { id: (type === 'use' && sessionId) ? 'use_' + sessionId : U.uid('l'), memberId: mid, type: type, qty: qty, note: note || '', at: at || Date.now() };
    if (sessionId) l.sessionId = sessionId;
    S.ledger.push(l);
    DB.put('ledger', l).catch(function () { });
    return l;
  };
  M.addMember = function (d, packQty) {
    var m = {
      id: U.uid('m'), name: d.name, phone: d.phone || '', gender: d.gender || '', birthYear: d.birthYear || null,
      goal: d.goal || '', caution: d.caution || '', memo: d.memo || '', createdAt: Date.now(), consent: null, nextPlan: null
    };
    M.putMember(m);
    if (packQty > 0) M.addLedger(m.id, 'add', packQty, 'PT ' + packQty + '회 등록');
    return m;
  };
  M.deleteMember = function (mid) {
    S.sessions.filter(function (s) { return s.memberId === mid; }).forEach(function (s) { DB.del('sessions', s.id).catch(function () { }); });
    S.inbody.filter(function (r) { return r.memberId === mid; }).forEach(function (r) { DB.del('inbody', r.id).catch(function () { }); });
    S.ledger.filter(function (l) { return l.memberId === mid; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    S.sessions = S.sessions.filter(function (s) { return s.memberId !== mid; });
    S.inbody = S.inbody.filter(function (r) { return r.memberId !== mid; });
    S.ledger = S.ledger.filter(function (l) { return l.memberId !== mid; });
    S.members = S.members.filter(function (m) { return m.id !== mid; });
    return DB.del('members', mid).catch(function () { });
  };

  // ---- 수업 ----
  M.plannedEnd = function (s) { return s.startAt + ((s.planMin || 50) + (s.extraMin || 0)) * 60000; };
  M.startLesson = function (mid) {
    var m = M.member(mid), p = M.pack(mid), now = Date.now();
    var s = {
      id: U.uid('s'), memberId: mid, status: 'live', startAt: now, endAt: null,
      planMin: Math.max(1, parseInt(S.set.lessonMin, 10) || 50), extraMin: 0, autoEnd: S.set.autoEnd !== false,
      no: p.used + 1, tot: p.total, trainer: S.set.trainer || '', branch: S.set.branch || '',
      entries: L.planToEntries(m && m.nextPlan), planFocus: (m && m.nextPlan && m.nextPlan.focus) || '',
      tx: [], memos: [], feel: '', pain: '', rec: false,
      coaching: '', cond: '', homework: '', summary: '', tnote: '', next: null, uncertain: [], edited: {},
      aiState: '', confirm: null, createdAt: now, updatedAt: now
    };
    M.putSession(s);
    return s;
  };
  M.deleteSession = function (sid) {
    S.ledger.filter(function (l) { return l.sessionId === sid; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    S.ledger = S.ledger.filter(function (l) { return l.sessionId !== sid; });
    S.sessions = S.sessions.filter(function (s) { return s.id !== sid; });
    delete dirty[sid];
    return DB.del('sessions', sid).catch(function () { });
  };
  // 수업 확인 + 횟수 1회 차감(같은 수업은 한 번만)
  M.confirm = function (s, method, sig) {
    if (s.confirm) return false;
    var m = M.member(s.memberId);
    var already = S.ledger.some(function (l) { return l.sessionId === s.id && l.type === 'use'; });
    if (!already) {
      var p = M.pack(s.memberId);
      s.no = p.used + 1; s.tot = p.total;
      M.addLedger(s.memberId, 'use', -1, '', s.id, s.endAt || Date.now());
    }
    s.confirm = { m: method, at: Date.now(), by: S.set.trainer || '', consentAt: (method === 'auto' && m && m.consent && m.consent.at) || null, sig: sig || null };
    M.putSession(s);
    return true;
  };
  M.unconfirm = function (s) {
    S.ledger.filter(function (l) { return l.sessionId === s.id && l.type === 'use'; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    S.ledger = S.ledger.filter(function (l) { return !(l.sessionId === s.id && l.type === 'use'); });
    s.confirm = null;
    M.putSession(s);
  };
  M.transcript = function (s) {
    return (s.tx || []).slice().sort(function (a, b) { return a.q - b.q; }).map(function (x) { return x.t; }).filter(Boolean).join(' ');
  };
  M.addTx = function (sid, seq, text) {
    var s = M.session(sid); if (!s || !text) return;
    s.tx = s.tx || []; s.tx.push({ q: seq, t: text });
    M.putSession(s);
  };
  // 이 회원이 같은 운동을 지난번에 어떻게 했는지
  M.prevRecord = function (mid, name, exceptSid) {
    var k = U.norm(name), list = M.sessionsOf(mid);
    for (var i = 0; i < list.length; i++) {
      var s = list[i]; if (s.id === exceptSid || s.status === 'live') continue;
      for (var j = 0; j < (s.entries || []).length; j++) {
        var e = s.entries[j];
        if (U.norm(e.name) === k) { var t = L.setsSummary(e, true); if (t) return { text: t, at: s.startAt }; }
      }
    }
    return null;
  };
  M.lastDone = function (mid, exceptSid) {
    var list = M.sessionsOf(mid);
    for (var i = 0; i < list.length; i++) if (list[i].id !== exceptSid && list[i].status !== 'live') return list[i];
    return null;
  };

  // ---- 리포트에 담을 내용(회원에게 보이는 것만) ----
  M.reportPayload = function (s) {
    var m = M.member(s.memberId) || { name: '' };
    return {
      t: 's', v: 1, br: s.branch || S.set.branch || '', tr: s.trainer || S.set.trainer || '', n: m.name,
      d: s.startAt, e: s.endAt, no: s.no || null, tot: s.tot || null,
      cf: s.confirm ? { m: s.confirm.m, at: s.confirm.at, ca: s.confirm.consentAt || null } : null,
      ex: (s.entries || []).map(function (en) { return [en.name, en.part || '', L.setsSummary(en, true), en.note || '']; }).filter(function (r) { return r[2]; }),
      cp: U.lines(s.coaching), cd: s.cond || '', hw: U.lines(s.homework), sm: s.summary || '',
      np: s.next && s.next.items && s.next.items.length ? { f: s.next.focus || '', it: s.next.items.map(function (it) { return [it.name, L.planItemText(it)]; }) } : null
    };
  };
  M.periodPayload = function (mid, weeks, text) {
    var m = M.member(mid) || { name: '' }, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(mid), (m.consent && m.consent.health) ? M.inbodyOf(mid) : [], from, to);
    var pick = function (r) { return r ? { d: r.date, w: r.weight, s: r.smm, f: r.fatPct, sc: r.score } : null; };
    return {
      t: 'p', v: 1, br: S.set.branch || '', tr: S.set.trainer || '', n: m.name, from: from, to: to, wk: weeks,
      cnt: st.count, min: st.minutes, vol: st.volume,
      parts: Object.keys(st.partSets).map(function (k) { return [k, st.partSets[k]]; }).sort(function (a, b) { return b[1] - a[1]; }),
      ex: st.exercises.map(function (x) { return [x.name, x.first, x.last, x.n, x.unit]; }),
      ib: st.inbodyFirst && st.inbodyLast ? { a: pick(st.inbodyFirst), b: pick(st.inbodyLast) } : null,
      txt: text || ''
    };
  };

  M.loadSample = async function () {
    var d = NG.sample(Date.now(), S.set.trainer || '', S.set.branch || '');
    var i;
    for (i = 0; i < d.members.length; i++) { if (!M.member(d.members[i].id)) { S.members.push(d.members[i]); await DB.put('members', d.members[i]).catch(function () { }); } }
    for (i = 0; i < d.sessions.length; i++) { if (!M.session(d.sessions[i].id)) { S.sessions.push(d.sessions[i]); await DB.put('sessions', d.sessions[i]).catch(function () { }); } }
    var have = {}; S.inbody.forEach(function (r) { have[r.id] = 1; }); S.ledger.forEach(function (l) { have[l.id] = 1; });
    for (i = 0; i < d.inbody.length; i++) { if (!have[d.inbody[i].id]) { S.inbody.push(d.inbody[i]); await DB.put('inbody', d.inbody[i]).catch(function () { }); } }
    for (i = 0; i < d.ledger.length; i++) { if (!have[d.ledger[i].id]) { S.ledger.push(d.ledger[i]); await DB.put('ledger', d.ledger[i]).catch(function () { }); } }
  };
  M.removeSample = async function () {
    var ids = S.members.filter(function (m) { return m.sample; }).map(function (m) { return m.id; });
    for (var i = 0; i < ids.length; i++) await M.deleteMember(ids[i]);
  };
})(typeof window !== 'undefined' ? window : globalThis);
