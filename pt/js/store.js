/* 내셔널짐 PT 수업일지 — 상태와 자료 다루기(회원·수업·횟수·인바디) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, DB = NG.DB;

  var S = NG.S = { ready: false, set: {}, members: [], sessions: [], inbody: [], ledger: [], sttErr: '' };
  var DEF = { trainer: '', branch: '', lessonMin: 50, autoEnd: true, segSec: 180, recOn: true, onboarded: false, micId: '', micLabel: '', beep: true, micProc: false };
  // micProc = '폰 소음 제거 쓰기'(기본 꺼짐: 마이크 소리를 그대로 받는다). 예전 micRaw 값은 읽지 않는다.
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
    S.sessions.forEach(oldDraft);
    S.inbody = await DB.all('inbody');
    S.ledger = await DB.all('ledger');
    S.ready = true;
  };
  // 1.7 이 만든 검토 중 일지: 그때 AI가 넣은 운동은 확인도 근거도 없이 '완료'로 들어가 있다. 트레이너가 손대지 않은 것은
  // 확인 전 제안(need)으로 되돌려, 맞음을 눌러야만 회원에게 나가게 한다. 이미 확정한 일지(다시 고치는 중인 것 포함)는 바꾸지 않는다.
  // aiNew 가 없는 src 'ai' 는 1.7 이 '계획' 줄을 AI 세트로 완료 처리한 것이라 똑같이 본다. 여러 번 읽어도 결과가 같다(여기서 저장하지는 않는다).
  function oldDraft(s) {
    if (!s || s.status !== 'draft' || s.ai2 || s.imp || s.reopened) return;
    (Array.isArray(s.entries) ? s.entries : []).forEach(function (e) {
      if (!e || e.src !== 'ai' || e.touched || e.need || e.did) return;
      e.need = true;
      e.sets = (Array.isArray(e.sets) ? e.sets : []).filter(Boolean);
      e.sets.forEach(function (x) { x.done = false; });
      e.ai = { q: '', seg: -1, conf: '', said: '' };
    });
  }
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
  // 확정한 수업이 바뀌면 그 회원의 운동일지 주소를 새로 올린다(주소가 있는 회원만)
  function liveMark(mid) { if (NG.Live) NG.Live.mark(mid); }
  M.putSession = function (s) {
    s.updatedAt = Date.now();
    if (!M.session(s.id)) S.sessions.push(s);
    delete dirty[s.id];
    if (s.status === 'done') liveMark(s.memberId);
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
    ids.forEach(function (id) { var s = M.session(id); if (s) { if (s.status === 'done') liveMark(s.memberId); DB.put('sessions', s).catch(function () { }); } });
  };

  M.addLedger = function (mid, type, qty, note, sessionId, at) {
    var l = { id: (type === 'use' && sessionId) ? 'use_' + sessionId : U.uid('l'), memberId: mid, type: type, qty: qty, note: note || '', at: at || Date.now() };
    if (sessionId) l.sessionId = sessionId;
    S.ledger.push(l);
    DB.put('ledger', l).catch(function () { });
    return l;
  };
  M.addMember = function (d, packQty, doneQty) {
    var m = {
      id: U.uid('m'), name: d.name, phone: d.phone || '', gender: d.gender || '', birthYear: d.birthYear || null,
      goal: d.goal || '', caution: d.caution || '', memo: d.memo || '', createdAt: Date.now(), consent: null, nextPlan: null
    };
    M.putMember(m);
    if (packQty > 0) M.addLedger(m.id, 'add', packQty, 'PT ' + packQty + '회 등록');
    if (packQty > 0 && doneQty > 0) M.addLedger(m.id, 'prior', -Math.min(doneQty, packQty), '이 앱 쓰기 전 ' + Math.min(doneQty, packQty) + '회 진행');
    return m;
  };
  M.deleteMember = function (mid) {
    var gone = M.member(mid);
    if (gone && gone.rid && NG.Live) NG.Live.drop(gone.rid);   // 회원을 지우면 운동일지 주소도 지운다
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
      coaching: '', cond: '', homework: '', summary: '', high: '', tnote: '', next: null, uncertain: [], edited: {},
      aiState: '', confirm: null, createdAt: now, updatedAt: now
    };
    M.putSession(s);
    return s;
  };
  M.deleteSession = function (sid) {
    var was = M.session(sid);
    if (was && NG.CRM && S.ledger.some(function (l) { return l.sessionId === sid && l.type === 'use'; })) NG.CRM.lesson(was, false);
    S.ledger.filter(function (l) { return l.sessionId === sid; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    S.ledger = S.ledger.filter(function (l) { return l.sessionId !== sid; });
    S.sessions = S.sessions.filter(function (s) { return s.id !== sid; });
    delete dirty[sid];
    // 확정한 수업, 그리고 확정했다가 다시 고치던 수업(운동일지에 예전 내용이 올라가 있다)을 지우면 운동일지도 새로 올린다
    if (was && (was.status === 'done' || reopened(was))) liveMark(was.memberId);
    return DB.del('sessions', sid).catch(function () { });
  };
  // 받아쓴 기록이 얼마나 남았는지(구간 수·글자 수). 자동 확인의 근거로 쓴다.
  M.textRecord = function (s) {
    var n = 0, ch = 0;
    // 말한 사람 표시(A:, B:)는 받아쓴 글자가 아니므로 세지 않는다
    ((s && s.tx) || []).forEach(function (x) { var t = String((x && x.t) || '').replace(/(^|\s)[A-Z]:(?=\s|$)/g, '$1').replace(/\s+/g, ''); if (t) { n++; ch += t.length; } });
    return { n: n, ch: ch };
  };
  M.TEXT_MIN = 30;   // 받아쓴 글이 이만큼(글자)은 있어야 '기록이 남았다'고 본다
  M.consentVer = function (m) { return m && m.consent ? (m.consent.v || 1) : 0; };
  // 새 받아쓰기 업체(4판 문구에 적힌 업체)로 녹음을 보내도 되는지. 4판보다 앞선 문구로 서명한 회원의 녹음은 기존 업체로만 보낸다.
  M.sttNewOk = function (m) { return M.consentVer(m) >= 4; };
  M.consentOld = function (m) { return !!(m && m.consent && M.consentVer(m) < L.CONSENT_VER); };
  // 1판 문구(수업 시간 기준 자동 확인)로 서명한 회원
  M.consentTimeRule = function (m) { return !!(m && m.consent && M.consentVer(m) < 2); };
  // 회원 전용 운동일지 주소(서버 보관)를 써도 되는지: 3판 이상 문구로 녹음에 동의한 회원
  M.liveLogOk = function (m) { return !!(m && m.consent && M.consentVer(m) >= 3 && m.consent.rec); };
  // 이 수업을 자동 확인해도 되는지. 'off' 자동 확인 동의 없음 · 'ok' 가능 · 'notext' 받아쓴 기록이 아직 없음
  // 예전 문구로 서명한 회원은 그 문구대로(수업 시간 기준) 확인하고, 새 문구(글 기록 기준)는 받아쓴 기록이 있어야 한다.
  M.autoState = function (s) {
    var m = M.member(s.memberId);
    if (!m || !m.consent || !m.consent.auto || s.imp) return 'off';
    if (M.consentTimeRule(m)) return 'ok';
    var t = M.textRecord(s);
    return t.n && t.ch >= M.TEXT_MIN ? 'ok' : 'notext';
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
    if (method === 'auto') { s.confirm.cv = M.consentVer(m); s.confirm.ev = M.textRecord(s); }
    delete s.autoWait; delete s.autoMiss;
    M.putSession(s);
    if (!already && NG.CRM) NG.CRM.lesson(s, true);   // CRM 회원번호가 있는 회원이면 1회 차감을 알린다
    return true;
  };
  M.unconfirm = function (s) {
    var had = S.ledger.some(function (l) { return l.sessionId === s.id && l.type === 'use'; });
    S.ledger.filter(function (l) { return l.sessionId === s.id && l.type === 'use'; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    S.ledger = S.ledger.filter(function (l) { return !(l.sessionId === s.id && l.type === 'use'); });
    s.confirm = null;
    M.putSession(s);
    if (had && NG.CRM) NG.CRM.lesson(s, false);
  };
  M.transcript = function (s) {
    return (s.tx || []).slice().sort(function (a, b) { return a.q - b.q; }).map(function (x) { return x.t; }).filter(Boolean).join(' ');
  };
  // 받아쓴 글 한 구간을 수업에 붙인다. meta(없어도 된다) = { at: 수업 시작부터 그 구간 시작까지(ms), dur: 구간 길이(초), eng: 받아쓴 엔진, turns: 서버가 나눠 준 말 차례 }
  M.addTx = function (sid, seq, text, meta) {
    var s = M.session(sid); if (!s || !text) return;
    var x = { q: seq, t: text };
    if (meta && typeof meta === 'object') {
      if (meta.at != null && isFinite(meta.at)) x.at = Number(meta.at);
      if (meta.dur != null && isFinite(meta.dur)) x.dur = Number(meta.dur);
      if (meta.eng) x.eng = String(meta.eng).slice(0, 60);
      if (Array.isArray(meta.turns) && meta.turns.length) x.turns = meta.turns;
    }
    s.tx = s.tx || []; s.tx.push(x);
    M.putSession(s);
    return x;
  };
  // 이 회원이 같은 운동을 지난번에 어떻게 했는지
  M.prevRecord = function (mid, name, exceptSid) {
    var k = U.norm(name), list = M.sessionsOf(mid);
    for (var i = 0; i < list.length; i++) {
      var s = list[i]; if (s.id === exceptSid || s.status === 'live') continue;
      for (var j = 0; j < (s.entries || []).length; j++) {
        var e = s.entries[j];
        if (e.need) continue;   // 확인하지 않은 AI 제안은 한 운동이 아니다
        if (U.norm(e.name) === k) { var t = L.setsSummary(e, true); if (t) return { text: t, at: s.startAt }; }
      }
    }
    return null;
  };
  // 운동 이름(과 부위) 고치기. scope 'one' = 이 수업의 그 종목만, 'all' = 이 회원의 지난 기록과 다음 계획까지
  M.renameExercise = function (mid, o) {
    var from = U.norm(o.from), name = String(o.name || '').trim(), n = 0;
    if (!name) return 0;
    function fix(e) { e.name = name; if (o.part) e.part = o.part; n++; }
    if (o.scope !== 'all') {
      var s0 = M.session(o.sid);
      if (!s0) return 0;
      (s0.entries || []).forEach(function (e) { if (e.id === o.eid) fix(e); });
      if (n) M.putSession(s0);
      return n;
    }
    S.sessions.forEach(function (s) {
      if (s.memberId !== mid) return;
      var hit = false;
      (s.entries || []).forEach(function (e) { if (U.norm(e.name) === from) { fix(e); hit = true; } });
      ((s.next && s.next.items) || []).forEach(function (it) { if (U.norm(it.name) === from) { it.name = name; hit = true; } });
      if (hit) M.putSession(s);
    });
    var m = M.member(mid);
    if (m && m.nextPlan && m.nextPlan.items) {
      var hitP = false;
      m.nextPlan.items.forEach(function (it) { if (U.norm(it.name) === from) { it.name = name; hitP = true; } });
      if (hitP) M.putMember(m);
    }
    return n;
  };
  // 합치기 결과(L.mergeDump)를 이 기기에 적는다. 이 기기의 자료는 지우지 않는다.
  M.applyMerge = async function (res) {
    var i, p = res.put;
    for (i = 0; i < p.members.length; i++) await DB.put('members', p.members[i]);
    for (i = 0; i < p.sessions.length; i++) await DB.put('sessions', p.sessions[i]);
    for (i = 0; i < p.inbody.length; i++) await DB.put('inbody', p.inbody[i]);
    for (i = 0; i < p.ledger.length; i++) await DB.put('ledger', p.ledger[i]);
    for (i = 0; i < res.del.ledger.length; i++) await DB.del('ledger', res.del.ledger[i]);
    M.dropDirty();
    await M.load();
  };
  M.current = function () { return { members: S.members, sessions: S.sessions, inbody: S.inbody, ledger: S.ledger }; };
  M.lastDone = function (mid, exceptSid) {
    var list = M.sessionsOf(mid);
    for (var i = 0; i < list.length; i++) if (list[i].id !== exceptSid && list[i].status !== 'live') return list[i];
    return null;
  };

  // ---- 리포트에 담을 내용(회원에게 보이는 것만) ----
  // 회원에게 보이는 운동 = 실제로 한 운동(L.performed). AI 가 찾았지만 트레이너가 아직 확인하지 않은 제안(need)과 하지 않은 계획은 빠진다.
  function performed(e) {
    if (!e) return false;
    if (typeof L.performed === 'function') return !!L.performed(e);
    return !e.need && (e.did === true || L.filledSets(e).some(function (x) { return x.done === true; }));
  }
  function cut(v, n) { return (typeof v === 'string' || typeof v === 'number') ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : ''; }
  // 종목 피드백 칸: [잘된 점, 다음에 신경 쓸 점, [자세 포인트…]]. 셋 다 비면 0
  function fbCell(en) {
    var fb = (typeof L.entryFb === 'function' ? L.entryFb(en) : en.fb) || {};
    var w = cut(fb.w, 300), f = cut(fb.f, 300);
    var c = (Array.isArray(fb.c) ? fb.c : []).map(function (x) { return cut(x, 120); }).filter(Boolean).slice(0, 6);
    return w || f || c.length ? [w, f, c] : 0;
  }
  // 지난번 같은 운동 칸: [세트 요약, 그 수업 시각]. 없으면 0
  function prevCell(all, s, en) {
    var p = typeof L.prevSets === 'function' ? L.prevSets(all, s, en) : null;
    return p && p.text ? [String(p.text), p.at || null] : 0;
  }
  // 리포트 형식 2: 한 줄에 칸이 늘어날 뿐 앞의 칸은 1.x 와 같은 자리다(예전 화면도 그대로 읽는다).
  M.reportPayload = function (s) {
    var m = M.member(s.memberId) || { name: '' }, all = M.sessionsOf(s.memberId);
    var done = (s.entries || []).filter(function (en) { return en && String(en.name || '').trim() && performed(en); });
    var p = {
      t: 's', v: 2, br: s.branch || S.set.branch || '', tr: s.trainer || S.set.trainer || '', n: m.name,
      d: s.startAt, e: s.endAt, no: s.no || null, tot: s.tot || null,
      // 종목 한 줄 = [이름, 부위, 세트 요약(숫자 없이 확인만 한 운동은 ''), 메모, 최고 기록이면 이전 최고(아니면 ''), 볼륨, 무게를 썼는지 1·0,
      //              사진·영상, 피드백 [잘된 점, 다음에 신경 쓸 점, [자세 포인트]], 지난번 [세트 요약, 시각]]
      // 8번째 칸부터는 없으면 0 이고, 줄 끝의 0 은 잘라 낸다(7칸까지는 항상 있다).
      ex: done.map(function (en) {
        var pr = L.prOf(all, s, en), wt = NG.XI ? NG.XI.weightedOf(en) : null;
        // 8번째 칸: 올린 사진·영상 [키, 'p'|'v'] (올리기 끝난 것만, 종목당 6개)
        var md = (en.media || []).filter(function (x) { return x && x.k && x.up && !x.bad; }).slice(0, 6).map(function (x) { return [x.k, x.t === 'v' ? 'v' : 'p']; });
        var row = [en.name, en.part || '', L.setsSummary(en, true), en.note || '', pr ? pr.prevLabel : '', L.entryVolume(en), wt === true ? 1 : wt === false ? 0 : null,
          md.length ? md : 0, fbCell(en), prevCell(all, s, en)];
        while (row.length > 7 && row[row.length - 1] === 0) row.pop();
        return row;
      }),
      vo: L.sessionVolume({ entries: done }), imp: s.imp ? 1 : 0,
      cp: U.lines(s.coaching), cd: s.cond || '', hw: U.lines(s.homework), sm: s.summary || '',
      hl: U.lines(s.high),
      np: s.next && s.next.items && s.next.items.length ? { f: s.next.focus || '', it: s.next.items.map(function (it) { return [it.name, L.planItemText(it), it.note || '']; }) } : null
    };
    if (s.emptyOk) p.emp = 1;   // 내용 없이 확정한 수업
    return p;
  };
  // 운동일지 한 줄 = 수업 리포트에서 회원 공통 칸을 뺀 것
  function logRow(p) { delete p.t; delete p.v; delete p.br; delete p.tr; delete p.n; return p; }
  // 확정했다가 다시 고치는 중인 수업: 다시 확정할 때까지 운동일지에는 고치기 전 내용(pubKeep)을 그대로 둔다
  function reopened(s) { return !!(s && s.reopened && s.status !== 'done' && s.status !== 'live'); }
  // 회원 운동일지 주소에 올리는 내용: 확정한 수업(과 다시 고치는 중인 수업의 고치기 전 내용) 최근 L.LOG_MAX 개(새것부터)
  M.livePayload = function (mid) {
    var m = M.member(mid) || { name: '' }, all = M.sessionsOf(mid);
    var done = all.filter(function (s) { return s.status === 'done'; });
    var shown = all.filter(function (s) { return s.status === 'done' || reopened(s); }).slice(0, L.LOG_MAX), last = shown[0];
    var ss = shown.map(function (s) {
      var keep = reopened(s) && s.pubKeep && typeof s.pubKeep === 'object' && !Array.isArray(s.pubKeep) ? s.pubKeep : null;
      return logRow(keep ? U.clone(keep) : M.reportPayload(s));
    });
    var out = { t: 'm', v: 1, n: m.name, br: (last && last.branch) || S.set.branch || '', tr: (last && last.trainer) || S.set.trainer || '', up: Date.now(), ss: ss };
    // 누적 기록(진행 회차·최근 4주·주요 운동 변화)은 확정한 수업만으로 계산한다
    var st = typeof L.memberStats === 'function' ? L.memberStats(done) : null;
    if (st) out.st = st;
    return out;
  };
  M.periodPayload = function (mid, weeks, text) {
    var m = M.member(mid) || { name: '' }, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(mid), M.inbodyOf(mid), from, to);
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
