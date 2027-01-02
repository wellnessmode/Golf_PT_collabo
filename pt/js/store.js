/* 내셔널짐 PT 수업일지 — 상태와 자료 다루기(회원·수업·횟수·인바디) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, DB = NG.DB;

  var S = NG.S = { ready: false, set: {}, members: [], sessions: [], inbody: [], ledger: [], sttErr: '' };
  var DEF = { trainer: '', branch: '', autoEnd: true, segSec: 180, recOn: true, onboarded: false, micId: '', micLabel: '', beep: true, micProc: false };
  // micProc = '폰 소음 제거 쓰기'(기본 꺼짐: 마이크 소리를 그대로 받는다). 예전 micRaw 값은 읽지 않는다.
  var M = NG.M = {};
  var dirty = {}, saveTimer = null;

  // part: 설치형 앱이 켜지는 도중이다. 사본(keep.js)을 저장소에 얹기 전이라, 읽기만 하고 아직 쓰지 않는다(app.js 의 boot 가 마저 한다)
  // 이 창에서 지운 회원과 수업의 id. 지우기 전에 부탁해 둔 답(AI 총평, 주소 보내기 …)이 뒤늦게 와서 저장하면 되살아나고, 그 회원의 주소는 '쓰는 것'이 되어 저장 서버에서도 지워지지 않는다. 백업에서 되살린 것은 막지 않는다: 자료를 다시 읽으면 비운다
  var gone = {};
  M.load = async function (part) {
    await DB.open();
    // 모두 읽은 뒤에 한꺼번에 바꾼다: 하나라도 읽지 못하면 던진다(못 읽은 것을 '없음'으로 보고 덮어쓰거나, 새것과 옛것이 섞이면 안 된다)
    var set = await DB.kvGet('settings'), ms = await DB.fresh('members'), ss = await DB.fresh('sessions'), ib = await DB.fresh('inbody'), led = await DB.fresh('ledger');
    S.set = Object.assign({}, DEF, set || {});
    // 녹음 구간은 3분 이상만 쓴다(서버 호출 수를 줄이기 위해). 예전 값이 더 짧으면 3분으로 올린다.
    if (!(Number(S.set.segSec) >= 180)) S.set.segSec = 180;
    S.members = ms;
    S.sessions = ss;
    gone = {};
    S.sessions.forEach(oldDraft);
    S.sessions.forEach(M.listPart);
    S.sessions.forEach(M.dropPlan);
    S.inbody = ib;
    S.ledger = led;
    if (part) return;
    M.ledAgain();
    S.ready = true;
  };
  // 이 앱이 '차감함'(confirm.led)이라고 적은 수업인데 차감 줄이 없으면(줄을 저장하지 못한 채 앱이 꺼졌다) 그 줄을 다시 만든다. 이 표시가 없는 예전 수업은 건드리지 않는다.
  M.ledAgain = function () {
    var has = {}; S.ledger.forEach(function (l) { if (l && l.type === 'use' && l.sessionId) has[l.sessionId] = 1; });
    S.sessions.forEach(function (s) {
      if (!s || s.imp || !s.confirm || s.confirm.led !== 1 || has[s.id]) return;
      var l = { id: 'use_' + s.id, memberId: s.memberId, type: 'use', qty: -1, note: '', at: s.endAt || s.confirm.at || s.startAt, sessionId: s.id }, f = L.lastFix(M.ledgerOf(s.memberId));
      if (f && s.confirm.at > f.at) l.fx = f.id;
      S.ledger.push(l); DB.put('ledger', l).catch(function () { });
    });
    // 승인된 횟수를 내역에 넣은 뒤 요청을 치우기 전에 앱이 꺼졌거나, 합친 백업에 그 줄이 있었다
    S.members.forEach(function (m) { if (m.cr && S.ledger.some(function (l) { return l.id === 'fix_' + m.cr.id; })) M.applyCount(m); });
  };
  // 1.7 이 만든 검토 중 일지: 그때 AI가 넣은 운동은 확인도 근거도 없이 '완료'로 들어가 있다. 트레이너가 손대지 않은 것은
  // 확인 전 제안(need)으로 되돌려, 맞음을 눌러야만 회원에게 나가게 한다. 이미 확정한 일지(다시 고치는 중인 것 포함)는 바꾸지 않는다.
  // aiNew 가 없는 src 'ai' 는 1.7 이 '계획' 줄을 AI 세트로 완료 처리한 것이라 똑같이 본다. 여러 번 읽어도 결과가 같다(여기서 저장하지는 않는다).
  function oldDraft(s) { if (s && s.status === 'draft' && !s.reopened) M.askOld(s); }
  // 1.7 이 정리한 일지(ai2 가 없다)에서 트레이너가 손대지 않은 AI 운동을 확인 전으로 되돌린다. 확정한 1.7 일지를 다시 고칠 때도 쓴다(app.js 의 reopen).
  // 사진·영상을 붙인 운동은 손댄 것으로 본다. 그때 AI가 쓴 메모는 ai.note 에 적어 두어, 뺀 운동 이야기를 지울 때 직접 쓴 메모와 구분한다.
  M.askOld = function (s) {
    if (!s || s.ai2 || s.imp) return;
    (Array.isArray(s.entries) ? s.entries : []).forEach(function (e) {
      if (!e || e.src !== 'ai' || e.touched || e.need || e.did || (Array.isArray(e.media) && e.media.length)) return;
      e.need = true;
      e.sets = (Array.isArray(e.sets) ? e.sets : []).filter(Boolean);
      e.sets.forEach(function (x) { x.done = false; });
      e.ai = { q: '', seg: -1, conf: '', said: '' };
      if (e.note) e.ai.note = e.note;
    });
  };
  // 2.2.0 까지는 지난번에 세운 계획이 새 수업의 운동 줄(src 'plan')로 미리 들어와 있었다. 일지에는 실제로 한 운동만 적으므로, 하지도 않고 손대지도 않은 그 줄은 뺀다.
  // 완료했거나, 숫자·메모·피드백을 고쳤거나, 사진·영상을 붙인 줄은 그대로 둔다. AI가 음성에서 찾아 제안으로 바꿔 둔 줄은 그 제안이 빠질 때 계획 줄로 되돌아가지 않게 한다.
  // 검토 중인 일지의 다음 계획에서도 "지난 수업에서 하지 못함"으로 넘긴 운동(carry)을 뺀다(직접 고친 계획이면 줄은 두고 그 메모만). 확정한 일지의 계획은 회원이 이미 보았으므로 두고, 보여 줄 때만 뺀다(L.planShow).
  // 여러 번 읽어도 결과가 같다(여기서 저장하지는 않는다).
  M.dropPlan = function (s) {
    if (!s) return;
    if (Array.isArray(s.entries)) s.entries = s.entries.filter(function (e) {
      if (e && e.need && e.was && e.was.src === 'plan' && !e.was.touched) delete e.was;
      return !(e && e.src === 'plan' && !e.need && !e.touched && !e.say && !e.again && !L.performed(e) && !(Array.isArray(e.media) && e.media.length) && !String(e.note || '').trim());
    });
    if (s.status === 'done' || !s.next || !Array.isArray(s.next.items)) return;
    if (s.edited && s.edited.next) s.next.items.forEach(function (it) { if (it && it.carry) { delete it.carry; it.note = ''; } });
    else s.next.items = s.next.items.filter(function (it) { return !(it && it.carry); });
  };
  // 부위를 몰라 '기타'로 적힌 운동이 그 뒤 운동 목록에 들어왔으면(벤치 딥스) 목록의 부위로 본다. 지난 기록에서 가져오는 새 운동과 다음 계획도 그 부위가 된다.
  // 이름이 목록과 같을 때만이고, 여러 번 읽어도 결과가 같다(여기서 저장하지는 않는다).
  M.listPart = function (s) {
    [s && s.entries, s && s.next && s.next.items, s && s.ai2 && s.ai2.suspects].forEach(function (l) {
      (Array.isArray(l) ? l : []).forEach(function (e) {
        if (!e || typeof e !== 'object' || !e.name || (e.part && e.part !== '기타')) return;
        var x = L.matchExercise(e.name); if (x && U.norm(x.n) === U.norm(e.name)) e.part = x.p;
      });
    });
  };
  // 다른 창에서 바뀐 자료를 다시 읽기 전에, 이 창에 남은 저장 예약을 버린다
  M.dropDirty = function () { dirty = {}; clearTimeout(saveTimer); };
  M.saveSet = function () { return DB.kvSet('settings', S.set).catch(function () { }); };

  M.member = function (id) { for (var i = 0; i < S.members.length; i++) if (S.members[i].id === id) return S.members[i]; return null; };
  M.session = function (id) { for (var i = 0; i < S.sessions.length; i++) if (S.sessions[i].id === id) return S.sessions[i]; return null; };
  M.sessionsOf = function (mid) { return S.sessions.filter(function (s) { return s.memberId === mid; }).sort(function (a, b) { return b.startAt - a.startAt; }); };
  M.ledgerOf = function (mid) { return S.ledger.filter(function (l) { return l.memberId === mid; }).sort(function (a, b) { return b.at - a.at; }); };
  M.inbodyOf = function (mid) { return S.inbody.filter(function (r) { return r.memberId === mid; }).sort(function (a, b) { var p = a.date + (a.time || ''), q = b.date + (b.time || ''); return p < q ? -1 : p > q ? 1 : 0; }); };
  M.pack = function (mid) { return L.packInfo(M.ledgerOf(mid)); };
  // 수업 하나의 회차 { no, tot }. 앱·리포트·운동일지가 모두 이것을 쓴다. 저장해 둔 번호가 아니라 횟수 내역에서 그때그때 센다:
  // 이 앱을 쓰기 전에 한 수업 수 + 차감된 수업들 가운데 시작 시각 순서. 그래서 마지막으로 차감된 수업의 회차 = 회원 화면의 '진행한 회차'다.
  // 아직 확정하지 않은 수업은 다음 회차, 차감 없이 확정한 수업은 회차가 없고(null), 옮긴 기록은 적혀 있던 회차 그대로.
  M.lessonNo = function (s) {
    var n0 = Number(s && s.no) > 0 ? Number(s.no) : null, t0 = Number(s && s.tot) > 0 ? Number(s.tot) : null;
    if (!s || s.imp) return { no: n0, tot: t0 };
    var p = M.pack(s.memberId), at = {}, own = 0, uses = [];
    var tot = p.total > 0 ? p.total : t0;
    S.sessions.forEach(function (x) { if (x.memberId === s.memberId) at[x.id] = x.startAt; });
    S.ledger.forEach(function (l) { if (l.memberId !== s.memberId || l.type !== 'use') return; if (l.sessionId === s.id) own++; else uses.push(l); });
    // 확인은 있는데 차감 줄이 없는 수업(저장이 어긋난 옛 자료)은 그때 적힌 회차를 쓴다
    if (!own) return { no: s.confirm && n0 ? n0 : s.status === 'done' ? null : p.used + 1, tot: tot };
    var before = uses.filter(function (l) {
      var t = at[l.sessionId] != null ? at[l.sessionId] : l.at;
      return t < s.startAt || (t === s.startAt && String(l.sessionId || l.id) < String(s.id));
    }).length;
    return { no: p.used - uses.length + before, tot: tot };
  };
  M.live = function () { for (var i = 0; i < S.sessions.length; i++) if (S.sessions[i].status === 'live') return S.sessions[i]; return null; };
  // 회원마다 들어 있는 곳(L.dirOf) { 회원 id: 'on' 유효회원 · 'done' 만료회원 · 'ib' 인바디로 등록만 됨 }
  M.dirs = function () {
    var led = {}, ses = {}, o = {};
    S.ledger.forEach(function (l) { if (l) (led[l.memberId] = led[l.memberId] || []).push(l); });
    S.sessions.forEach(function (s) { if (s) ses[s.memberId] = 1; });
    S.members.forEach(function (m) { o[m.id] = L.dirOf(m, led[m.id] || [], ses[m.id]); });
    return o;
  };
  M.dirOf = function (m) { return L.dirOf(m, M.ledgerOf(m.id), S.sessions.some(function (s) { return s.memberId === m.id; })); };
  // 만료회원 폴더로 옮기거나(on) 도로 꺼낸다. 그만둔 회원이나 잘못 등록한 회원을 지우지 않고 치워 두는 길이다: 기록과 횟수는 그대로다
  M.setOut = function (m, on) { if (on) m.out = Date.now(); else delete m.out; return M.putMember(m); };
  M.activeMembers = function () { return S.members.filter(function (m) { return !m.archived; }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }); };

  M.putMember = function (m) {
    if (!M.member(m.id)) { if (gone[m.id]) return Promise.resolve(); S.members.push(m); }
    return DB.put('members', m).catch(function () { });
  };
  // 확정한 수업이 바뀌면 그 회원의 운동일지 주소를 새로 올린다(주소가 있는 회원만)
  function liveMark(mid) { if (NG.Live) NG.Live.mark(mid); }
  M.putSession = function (s) {
    s.updatedAt = Date.now();
    if (!M.session(s.id)) { if (gone[s.id]) return Promise.resolve(); S.sessions.push(s); }
    delete dirty[s.id];
    if (s.status === 'done') liveMark(s.memberId);
    return DB.put('sessions', s).catch(function () { });
  };
  // 앱이 스스로 적는 표시(잃은 구간 수, 사진·영상이 올라갔는지 …): 고친 때(updatedAt)는 그대로 둔다. 백업을 합치면 더 나중에 고친 쪽이 남는데, 열기만 한 다른 폰의 옛 사본이 이기지 않게
  M.noteSession = function (s) { return gone[s.id] ? Promise.resolve() : DB.put('sessions', s).catch(function () { }); };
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
    var l = { id: (type === 'use' && sessionId) ? 'use_' + sessionId : U.uid('l'), memberId: mid, type: type, qty: qty, note: note || '', at: at || Date.now() }, f = L.lastFix(M.ledgerOf(mid)), c = (M.member(mid) || {}).cr;
    if (sessionId) l.sessionId = sessionId;
    if (f) l.fx = f.id;   // 횟수를 고친 뒤에 적은 줄이다: 차감 줄의 시각은 수업이 끝난 때라서 고친 때보다 앞설 수 있다
    if (c) l.cq = 'fix_' + c.id;   // 승인을 기다리는 사이에 적은 줄이다: 승인되면 적은 수에 더해진다
    S.ledger.push(l);
    DB.put('ledger', l).catch(function () { });
    if (type === 'add' && qty > 0) back(mid);
    liveMark(mid);
    return l;
  };
  // 만료회원 폴더로 옮겨 둔 회원이 새 수업을 하거나 다시 등록했다: 저절로 꺼낸다
  function back(mid) { var m = M.member(mid); if (m && m.out) M.setOut(m, false); }
  // 고친 수에 들어 있던 수업의 차감(l)이 없어졌다: 취소했다는 줄을 남긴다
  function undo(l) {
    var u = L.undoRow(M.ledgerOf(l.memberId), l, Date.now());
    if (u && !S.ledger.some(function (x) { return x.id === u.id; })) { S.ledger.push(u); DB.put('ledger', u).catch(function () { }); }
  }
  // 수업의 차감 줄을 지운다(취소·삭제). 횟수를 고칠 때 적은 수에 들어 있던 수업이면 취소했다는 줄을 먼저 남긴다 → 차감 줄이 있었는지
  function dropUse(sid) {
    var cut = S.ledger.filter(function (l) { return l.sessionId === sid && l.type !== 'undo'; });
    cut.forEach(function (l) {
      var m = M.member(l.memberId), c = m && m.cr;
      undo(l);
      if (c) { c.un.push(l); M.putMember(m); }   // 승인을 기다리는 수에도 들어 있던 수업이면 승인될 때 하나 뺀다(M.applyCount)
      DB.del('ledger', l.id).catch(function () { });
    });
    S.ledger = S.ledger.filter(function (l) { return cut.indexOf(l) < 0; });
    return cut.some(function (l) { return l.type === 'use'; });
  }
  // 아직 차감하지 않은 수업(진행 중·검토 중인 것과, 확인 없이 확정한 것). 횟수를 고칠 때 빼고 적게 하고, 확인하면 그때 더한다
  M.waitUse = function (mid) {
    var got = {}; S.ledger.forEach(function (l) { if (l.type === 'use' && l.sessionId) got[l.sessionId] = 1; });
    return M.sessionsOf(mid).filter(function (s) { return !s.imp && !s.confirm && !got[s.id]; });
  };
  // 횟수 고치기: 전체 등록 횟수와 진행한 회차를 맞는 수로 바꾼다. 앞의 줄은 지우지 않고, 고치기 앞뒤의 수·이유·고친 사람을 한 줄로 남긴다.
  // 마지막에 고친 줄이 쓰이므로(L.packInfo), 폰의 시계가 뒤로 간 때에도 앞서 고친 줄보다 나중 시각으로 적는다
  M.fixCount = function (mid, total, used, why) { return putFix(U.uid('l'), mid, why, me(), fixRow(mid, total, used)); };
  function me() { return (NG.Auth && NG.Auth.user && NG.Auth.user()) || S.set.trainer || ''; }
  function fixRow(mid, total, used) {
    var led = M.ledgerOf(mid), at = Date.now();
    led.forEach(function (l) { if (l.type === 'fix' && l.at >= at) at = l.at + 1; });
    return L.countFix(led, total, used, at, M.waitUse(mid).map(function (s) { return s.id; }));
  }
  function putFix(id, mid, why, by, row, ok) {
    var l = Object.assign({ id: id, memberId: mid, note: String(why || '').trim(), by: by }, row);
    if (ok) l.ok = ok;   // 대표가 승인한 때
    S.ledger.push(l);
    DB.put('ledger', l).catch(function () { });
    liveMark(mid);
    return l;
  }
  // 횟수 승인(count.js): 바로 고치지 않고 회원에 적어 둔다. 대표가 승인하면 M.applyCount 가 요청한 때의 맞는 수로 넣고, 요청한 뒤에 한 수업과 등록은 거기에 더해진다
  // m.cr = { id, why, by: 요청한 사람, row: 고치는 줄의 내용(at = 요청한 때), un: 요청한 뒤에 취소한 수업의 차감 줄, st: 'wait' 기다림 · 'no' 거절됨 · 'bad' 서버가 받지 않음, re: 거절한 이유 }
  M.askCount = function (mid, total, used, why) {
    var m = M.member(mid);
    m.cr = { id: U.uid('c'), why: String(why || '').trim(), by: me(), row: fixRow(mid, total, used), un: [], st: 'wait' };
    M.putMember(m);
    return m.cr;
  };
  // 이 요청이 지금 승인되면 될 횟수 { t, u }: 요청한 뒤에 한 수업·등록·취소까지 셈한 수. 다시 요청할 때 이 수를 먼저 적어 둔다
  M.crNow = function (m) {
    var c = m.cr, led = M.ledgerOf(m.id).concat(Object.assign({ id: 'fix_' + c.id, memberId: m.id }, c.row));
    var p = L.packInfo(led.concat(c.un.map(function (l) { return L.undoRow(led, l, 0); }).filter(Boolean)));
    return { t: p.total, u: p.used };
  };
  M.applyCount = function (m, ok) {
    var c = m.cr, id = 'fix_' + c.id;
    if (!S.ledger.some(function (l) { return l.id === id; })) putFix(id, m.id, c.why, c.by, c.row, ok);
    if (L.lastFix(M.ledgerOf(m.id)).id === id) c.un.forEach(undo);   // 취소한 뒤에 다시 확인한 수업은 새 차감 줄이 도로 하나를 더한다
    delete m.cr; M.putMember(m);
  };
  M.addMember = function (d, packQty, doneQty) {
    var m = {
      id: U.uid('m'), name: d.name, phone: d.phone || '', gender: d.gender || '', birthYear: d.birthYear || null,
      goal: d.goal || '', caution: d.caution || '', memo: d.memo || '', createdAt: Date.now(), consent: null, nextPlan: null
    };
    M.putMember(m);
    M.addPack(m.id, packQty, doneQty);
    return m;
  };
  // 횟수를 처음 적는다: 등록한 횟수와, 이 앱을 쓰기 전에 이미 진행한 횟수
  M.addPack = function (mid, packQty, doneQty) {
    if (!(packQty > 0)) return;
    var done = doneQty || 0, at = Date.now();
    M.addLedger(mid, 'add', packQty, 'PT ' + packQty + '회 등록', '', at);
    if (done > 0) M.addLedger(mid, 'prior', -done, '이 앱 쓰기 전 ' + done + '회 진행', '', at - 1);   // 함께 적은 두 줄의 차례가 볼 때마다 바뀌지 않게: 내역에서 늘 등록 아래에 온다
  };
  // 확인 기록(look.js)이 저장 서버에 남아 있을 수 있는 수업들의 id: 서버는 수업한 날부터 30일만 둔다
  function lately(l) { return l.filter(function (s) { return s.startAt > Date.now() - 32 * 86400000; }).map(function (s) { return s.id; }); }
  M.lately = lately;
  // 이 수업의 정리를 저장 서버에 맡겨 두었으면(ai.js 의 jobPost) 지운다. s.job = 맡긴 내용의 표식. 맡긴 일의 이름은 수업 id 와 그 표식이다(app.js 의 jobOf)
  M.dropJob = function (s) { var h = s && s.job; if (!h) return; delete s.job; if (NG.AI && NG.AI.jobDrop) NG.AI.jobDrop(s.id + '-' + h); };
  M.deleteMember = function (mid) {
    // 회원을 지우면 저장 서버의 운동일지와 사진·영상도 지운다(지금 못 지우면 적어 두었다가 지운다)
    var was = M.member(mid), out = was && was.rid ? ['ptr/' + was.rid] : [], put = null;
    gone[mid] = 1;
    if (NG.Live && NG.Live.trash) S.sessions.forEach(function (s) { if (s.memberId === mid) out = out.concat(NG.Live.mediaKeys(s)); });
    S.sessions.filter(function (s) { return s.memberId === mid; }).forEach(function (s) { gone[s.id] = 1; delete dirty[s.id]; DB.del('sessions', s.id).catch(function () { }); });
    S.inbody.filter(function (r) { return r.memberId === mid; }).forEach(function (r) { DB.del('inbody', r.id).catch(function () { }); });
    S.ledger.filter(function (l) { return l.memberId === mid; }).forEach(function (l) { DB.del('ledger', l.id).catch(function () { }); });
    if (NG.Look) NG.Look.drop(lately(S.sessions.filter(function (s) { return s.memberId === mid; })));
    M.sessionsOf(mid).forEach(M.dropJob);
    S.sessions = S.sessions.filter(function (s) { return s.memberId !== mid; });
    S.inbody = S.inbody.filter(function (r) { return r.memberId !== mid; });
    S.ledger = S.ledger.filter(function (l) { return l.memberId !== mid; });
    S.members = S.members.filter(function (m) { return m.id !== mid; });
    if (NG.Live && NG.Live.trash && out.length) put = NG.Live.trash(out);
    return Promise.all([DB.del('members', mid).catch(function () { }), put]);
  };

  // ---- 수업 ----
  M.LENS = [50, 70, 25, 35];   // 수업 길이(분). 맨 앞이 처음 값이다: 따로 고르지 않으면 50분
  M.plannedEnd = function (s) { return s.startAt + ((s.planMin || 50) + (s.extraMin || 0)) * 60000; };
  M.startLesson = function (mid, min) {
    var p = M.pack(mid), now = Date.now();
    var s = {
      id: U.uid('s'), memberId: mid, status: 'live', startAt: now, endAt: null,
      planMin: M.LENS.indexOf(min) > 0 ? min : M.LENS[0], extraMin: 0, autoEnd: S.set.autoEnd !== false,
      no: p.used + 1, tot: p.total, trainer: S.set.trainer || '', branch: S.set.branch || '',
      entries: [],   // 빈 목록으로 시작한다. 지난번에 세운 계획은 참고로만 보여 준다(M.planFor): 일지에는 녹음에서 찾은 운동과 트레이너가 넣은 운동만 들어간다
      tx: [], memos: [], feel: '', pain: '', rec: false,
      coaching: '', cond: '', homework: '', summary: '', high: '', tnote: '', next: null, uncertain: [], edited: {},
      aiState: '', confirm: null, unAt: 0, createdAt: now, updatedAt: now
    };
    M.putSession(s);
    back(mid);
    return s;
  };
  // 이 수업을 하며 참고로 볼 계획(지난번에 세운 것) → { focus, items }. 이 수업이나 더 늦은 수업에서 나온 계획이면 null
  M.planFor = function (s) {
    var m = s && !s.imp ? M.member(s.memberId) : null, np = m && m.nextPlan, f = np && np.from ? M.session(np.from) : null;
    return !np || np.from === s.id || (f && f.startAt > s.startAt) ? null : L.planShow(np);
  };
  M.deleteSession = function (sid) {
    var was = M.session(sid), used = S.ledger.some(function (l) { return l.sessionId === sid && l.type === 'use'; }), put = null;
    if (was && NG.CRM && used) NG.CRM.lesson(was, false);
    dropUse(sid);
    S.sessions = S.sessions.filter(function (s) { return s.id !== sid; });
    gone[sid] = 1; delete dirty[sid];
    if (NG.Look) NG.Look.drop([sid]);
    M.dropJob(was);
    // 확정한 수업, 그리고 확정했다가 다시 고치던 수업(운동일지에 예전 내용이 올라가 있다)을 지우면 운동일지도 새로 올린다. 차감된 수업이면 회차가 바뀐다.
    if (was && (was.status === 'done' || reopened(was) || used)) liveMark(was.memberId);
    if (was && NG.Live && NG.Live.trash) put = NG.Live.trash(NG.Live.mediaKeys(was));   // 이 수업의 사진·영상도 저장 서버에서 지운다
    return Promise.all([DB.del('sessions', sid).catch(function () { }), put]);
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
  // Microsoft MAI(OpenRouter 를 거쳐 감)로 보내도 되는지: 그 업체들이 적힌 5판 문구로 서명한 회원만
  M.sttMaiOk = function (m) { return M.consentVer(m) >= 5; };
  // 녹음 구간에 적어 두는 받아쓰기 길. 녹음할 때의 동의로 정하고 나중에 바꾸지 않는다: 'v5' 서버가 정한 차례(MAI 부터) · '' 4판까지의 길(ElevenLabs, Groq) · 'groq' Groq 로만
  // at = 녹음을 시작한 때. 지금 동의서에 서명하기 전에 시작한 녹음은 그때의 판(consent.was)을 따른다: 앱이 다시 열린 뒤에야 앞선 녹음이 넘어올 수도 있어서 동의에 함께 적어 둔다
  M.sttEng = function (m, at) {
    var c = m && m.consent, v = M.consentVer(m);
    if (c && at < c.at && c.was >= 0) v = Math.min(v, c.was);
    return v >= 5 ? 'v5' : v >= 4 ? '' : 'groq';
  };
  // 새 문구로 다시 서명하면 더 정확한 받아쓰기를 쓰게 되는 회원인가. st = 저장 서버가 알려 준 받아쓰기 상태(AI.caps().stt): 그 엔진이 서버에 정말 있을 때만 다시 서명을 권한다
  M.sttGain = function (m, st) {
    if (!st || !M.recOk(m) || M.sttMaiOk(m)) return false;
    // 서버가 가장 먼저 부르는 엔진으로 본다: 대표가 Groq 를 맨 앞에 두었으면 서명해도 달라지는 것이 없다. 차례를 알리지 않는 서버에서는 ElevenLabs 열쇠가 있는지만 본다
    var o = Array.isArray(st.order) ? st.order : [], el = Array.isArray(st.engines) && st.engines.indexOf('scribe') >= 0;   // el = ElevenLabs 를 직접 부르는 서버(4판 회원도 이미 쓴다)
    return o.length ? o[0] === 'mai' || (o[0] === 'scribe' && !(el && M.sttNewOk(m))) : el && !M.sttNewOk(m);
  };
  // 받아쓴 글과 일지를 확인 기록으로 저장 서버에 올려도 되는 수업인가(look.js): 그 내용이 적힌 6판 문구로 서명한 뒤에 시작한 수업만
  M.lookOk = function (m, s) { return M.recOk(m) && M.consentVer(m) >= 6 && s.startAt >= m.consent.at; };
  M.lookAsk = function (m) { return M.recOk(m) && M.sttMaiOk(m) && M.consentVer(m) < 6; };   // 다시 서명하면 일지 확인만 더해지는 회원(5판)
  M.consentOld = function (m) { return !!(m && m.consent && M.consentVer(m) < L.CONSENT_VER); };
  // 녹음에 동의한 회원인가(판은 상관없다). 아니면 이 회원에 관한 것은 받아쓰기·AI 업체로 아무것도 보내지 않는다.
  M.recOk = function (m) { return !!(m && m.consent && m.consent.rec); };
  // 동의 철회: 예전 동의는 철회한 때(offAt)와 함께 consentWas 에 남긴다. 말로 받은 사진 동의도 함께 거둔다.
  // 주소가 있으면 지금 거기 보이는 내용(page)도 함께 남겨, 그 뒤로는 거기서 지운 것만 뺀다. 아직 못 올린 사진·영상은 올리지 않고 버린다.
  M.withdraw = function (m) {
    if (!m || !m.consent) return false;
    var at = Date.now(), page = m.rid && M.liveLogOk(m) ? pageOf(m, at) : null;
    m.consentWas = Object.assign({}, m.consent, { offAt: at });
    if (page) m.consentWas.page = page;
    m.consent = null; delete m.mediaOk;
    if (NG.Live && NG.Live.cutUnsent) NG.Live.cutUnsent(m.id);
    if (NG.Look) NG.Look.drop(lately(M.sessionsOf(m.id)));   // 올려 둔 확인 기록도 지운다
    M.sessionsOf(m.id).forEach(M.dropJob);
    M.putMember(m);
    return true;
  };
  // 백업 파일의 자료로 바꾸기 전에: 파일을 만든(at) 뒤 이 기기에서 바뀐 것 가운데 되돌아가면 안 되는 것을 파일의 회원 줄(rows)에 옮긴다.
  // 철회한 동의(되살아나면 안 된다) · 끈 주소(다시 올라가면 안 된다) · 새로 보낸 주소(잃으면 끌 수 없다) · 사진·영상을 찍지 않겠다는 뜻
  M.carryOver = function (rows, at) {
    (rows || []).forEach(function (r) {
      var c = r && M.member(r.id), was = c && !c.consent && c.consentWas; if (!c) return;
      if (was && r.consent && !(r.consent.at > was.offAt)) {
        r.consentWas = Object.assign({}, r.consent, { offAt: was.offAt }); if (was.page) r.consentWas.page = was.page;
        r.consent = null; delete r.mediaOk;
      }
      if (c.rid !== r.rid && (c.ridOffAt > at || (c.rid && !r.rid && !(r.ridOffAt > (c.ridSharedAt || 0))))) {
        ['rid', 'ridSharedAt', 'ridUp', 'ridErr', 'ridOffAt'].forEach(function (k) { if (c[k] === undefined) delete r[k]; else r[k] = c[k]; });
      }
      if (c.noMedia && !r.noMedia && c.noMedia.at > at) r.noMedia = c.noMedia;
      if (c.cr && c.cr.st === 'wait' && c.cr.row.at > at && !(r.cr && r.cr.row.at >= c.cr.row.at)) r.cr = c.cr;   // 파일을 만든 뒤에 보낸 횟수 요청: 대표의 답을 마저 받는다
    });
  };
  // ---- AI에 보내는 글에서 회원 이름 가리기 ----
  // 이름 칸에는 이름 말고도 적는다("김지우 어머님", "김지우/이하늘"). 그 안의 사람 이름(L.personOf)을 하나씩 가린다.
  // 성을 붙인 이름은 어디에 있든, 이름만 있을 때는 사람을 부르는 말이 이어질 때만('지우님', '지우 언니', '지우야', '지우한테') 바꾼다.
  // 수업에서 흔히 하는 말이기도 한 이름(하나, 이대로)은 뒤에 님·씨·회원처럼 부르는 말이 붙을 때만 바꾼다: "하나 둘 셋"이 "회원 둘 셋"이 되면 안 된다.
  // 이름인지 메모인지 모르는 말(weak)도 그렇게 본다: "오나래 필라"의 필라.
  // all = 저장 서버의 일지 확인 기록처럼 밖에 두는 글. 이름으로 시작하는 낱말은 모두 바꾼다
  var TITLE = '(?:님|씨|회원|고객|쌤|샘|선생|코치|트레이너|팀장|점장|실장|원장|관장|대표|매니저|사장|사모|누나|언니|오빠|어머|아버|엄마|아빠|할머니|할아버지|(?:군|양|형)(?=(?:은|는|이|가|을|를|도|의|과|와|한테|이랑|님|들)?(?![가-힣])))';
  var CALLED = '(?:이(?:가|는|를|도|랑|한테|에게|네|만|야|하고|라고|의)?|아|야|랑|네|한테|에게)(?![가-힣])', ROLE = '(?:이?(?:가|는|를|도|랑|한테|에게|네|만|야|하고|라고|의)|은|을|이|아|과|와|께)(?![가-힣])';
  function reEsc(t) { return t.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&'); }
  function nameRes(p, all) {
    var res = [], f = p.full, B = '(^|[^가-힣])';
    function add(src, flag) { res.push(new RegExp(src, flag || 'g')); }
    if (p.en) { [f].concat(p.en).forEach(function (x) { add('(^|[^A-Za-z])' + x.split(' ').map(reEsc).join('\\s*') + (p.weak ? '(?=\\s?' + TITLE + ')' : '(?![A-Za-z])'), 'gi'); }); return res; }
    // 흔한 말이기도 한 이름을 부른 것: 받침이 있으면 "구름이는"·"구름아"(하늘의 구름은 "구름은"이다). 받침이 없는 "하나야"·"하나한테"는 하나뿐이라는 말일 수도 있어 밖에 두는 글에서만
    function calledWord(x) {
      if ((x.charCodeAt(x.length - 1) - 0xAC00) % 28 > 0) add(B + x + '(?:이(?=(?:가|는|를|도|랑|한테|에게|네)(?![가-힣]))|(?=아(?![가-힣])))');
      else if (all) add(B + x + '(?=(?:야|한테|에게)(?![가-힣]))');
    }
    if (f.length === 2 && !p.weak) add(B + '[가-힣]' + f + '(?=\\s?' + TITLE + ')');   // 이름만 적어 둔 회원("나래님")을 성까지 붙여 부른 것
    if (p.weak || L.wordy(f)) { add(B + f + '(?=\\s?' + TITLE + ')'); calledWord(f); }
    else if (f.length > 2) add('()' + f);
    else add(B + f + (all ? '' : '(?=$|[^가-힣]|\\s?' + TITLE + '|' + ROLE + '|입니다|이에요|부터|까지)'));   // 두 글자 이름은 다른 말의 일부와 겹치기 쉬워 낱말의 첫머리에 있을 때만
    p.given.forEach(function (x) {
      if (p.weak && x.length < 2) return;
      var plain = !p.weak && !L.wordy(x), gap = x.split('').join('\\s?'), sur = f.slice(0, f.length - x.length);
      add(B + sur + '\\s' + gap + '(?=\\s?' + TITLE + (plain && x.length > 1 ? '|$|[^가-힣]|' + ROLE : '') + ')');   // 띄어 적은 이름("김 지우", "김 지 우")
      if (x.length < 2) { add(B + x + '(?=\\s?(?:님|씨|회원)' + (all ? '|\\s?' + TITLE + '|이(?:가|는|랑|한테|네)(?![가-힣])' : '') + ')'); return; }
      add((plain ? '()' : B) + gap + '(?=\\s?' + TITLE + ')');
      if (plain) add(B + x + (all ? '' : '(?=' + CALLED + ')'));
      else calledWord(x);
    });
    return res;
  }
  function resOf(name, all) { var res = []; L.personOf(name).forEach(function (p) { res = res.concat(nameRes(p, all)); }); return res; }
  function nfc(t) { try { return t.normalize('NFC'); } catch (e) { return t; } }
  function eachText(v, fix) {
    if (typeof v === 'string') return fix(nfc(v));
    if (Array.isArray(v)) return v.map(function (x) { return eachText(x, fix); });
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = eachText(v[k], fix); }); return o; }
    return v;
  }
  M.hideName = function (name, v, as, all) {
    var res = resOf(name, all); if (!res.length) return v;
    as = '$1' + (as || '회원');
    return eachText(v, function (x) { res.forEach(function (r) { x = x.replace(r, as); }); return x; });
  };
  // 이 폰이 모르는 사람이거나 이름을 잘못 받아쓴 것("나레님", "오나레 회원님", "다솜 언니"): 부르는 말이 붙었으면 누구인지 몰라도 뺀다. "선생님", "어머님"은 이름이 아니다
  var NOT_WHO = new RegExp('(?:선생님?|회원님?|고객|트레이너|코치|대표|원장|관장|실장|팀장|점장|센터장|매니저|사장|사모|어머|아버|부모|학부모|할머|할아버|아주머|도련|서방|형|누|손|스|따|아드|며느|장모|장인|하느|신부|목사|집사|권사|장로|교수|강사|의사|기사|약사|간호사|치료사|상담사|변호사|박사|작가|감독|프로|회장|이사|상무|전무|부장|차장|과장|대리|주임|반장|소장|국장|여사|이모|고모|삼촌|선배|주인|임금)$');
  function strangers(t) {
    return t.replace(/(^|[^가-힣])([가-힣]{2,7})님/g, function (all, pre, w) {
      var c = w.replace(NOT_WHO, ''), role = w.slice(c.length);
      return c.length < 2 || c === '하나' || (role.length === 1 && !L.realName(c)) ? all : pre + '회원' + (/^(?:회원|고객)$/.test(role) ? '' : role) + '님';
    }).replace(/(^|[^가-힣])([가-힣]{2,4})(?=(?:씨|쌤|샘)(?:이?(?:가|는|를|도|랑|한테|에게|네|만)|은|을|이|의|과|와)?(?![가-힣]))/g, function (all, pre, w) { return L.someone(w, true) ? pre + '회원' : all; })
      .replace(/(^|[^가-힣])([가-힣]{2,4})(?=\s님|\s(?:씨|쌤|샘)(?:이?(?:가|는|를|도|랑|한테|에게|네|만)|은|을|이|의|과|와)?(?![가-힣])|\s?(?:회원|고객|선생|코치|트레이너|팀장|점장|실장|원장|관장|대표|매니저|사장|사모|누나|언니|오빠|어머|아버|엄마|아빠|할머니|할아버지|이모|삼촌))/g, function (all, pre, w) { return L.someone(w) ? pre + '회원' : all; });
  }
  // 저장 서버의 일지 확인 기록으로 나가는 글: 이 회원뿐 아니라 이 폰이 아는 다른 회원과 선생님의 이름도 뺀다
  M.hideAll = function (m, v) {
    v = M.hideName(m.name, eachText(v, String), '', true);
    var t = JSON.stringify(v).replace(/\s+/g, '').toLowerCase(), hide = function (n, as) {   // 회원이 수백 명이다: 글에 그 글자가 있는 이름만 찾는다
      if (n !== m.name && L.personOf(n).some(function (p) { return (p.en || p.given).concat(p.full.replace(/\s/g, '')).some(function (x) { return t.indexOf(x.toLowerCase()) >= 0; }); })) v = M.hideName(n, v, as, true);
    };
    S.members.forEach(function (x) { if (!x.sample) hide(x.name, '다른 회원'); });
    ((NG.Auth && NG.Auth.USERS) || []).concat(S.set.trainer || []).forEach(function (n) { hide(n, '선생님'); });
    return eachText(v, strangers);
  };
  // 이름을 가린 글에서 AI가 옮겨 적은 근거 문장을 원래 받아쓴 글의 문장으로 되돌린다(검토 화면에서 찾을 수 있게). src = L.evFind 가 받는 원문
  // 보낼 때와 똑같이 가리면서 가린 자리를 적어 두고, 가린 글에서 근거 문장을 찾아 그 자리에 원래 글자를 넣는다. 글이 길어 한 번 만든 것을 이어 쓴다
  var veiled = { src: null };
  function veil(t, res) {   // → { n: 가린 글(L.evNorm), at: [[n에서의 자리, 원래 글자], …] }
    var at = [], n = '', end = 0; t = nfc(String(t || ''));
    res.forEach(function (re) {
      var was = t, now = [], k = 0, d = 0;
      function keep(to) { for (; k < at.length && at[k][0] < to; k++) now.push([at[k][0] + d, at[k][1]]); }
      t = t.replace(re, function (all, pre, i) { var len = all.length - pre.length; i += pre.length; keep(i); now.push([i + d, was.substr(i, len)]); d += 2 - len; return pre + '회원'; });
      keep(Infinity); at = now;
    });
    at = at.map(function (x) { n += L.evNorm(t.slice(end, x[0])); end = x[0]; return [n.length, x[1]]; });
    return { n: n + L.evNorm(t.slice(end)), at: at };
  }
  M.realQuote = function (name, q, src) {
    q = String(q || ''); var ps = q.split('회원'), k = L.evNorm(L.noSpk(q)), l, i, p, out;
    if (ps.length < 2 || k.length < 4) return q;
    if (veiled.src !== src || veiled.name !== name) {
      var res = resOf(name); veiled = { src: src, name: name, l: [] };
      if (res.length) {
        l = (src.segs || []).map(function (x) { var v = veil(L.noSpk(x.t), res); v.i = x.i; return v; });
        // 두 구간에 걸친 문장도 있다
        veiled.l = l.concat(l.slice(1).map(function (b, j) { var a = l[j]; return { n: b.i === a.i + 1 ? a.n + b.n : '', at: a.at.concat(b.at.map(function (x) { return [x[0] + a.n.length, x[1]]; })) }; }), [src.recap].concat(src.memos || []).map(function (t) { return veil(t, res); }));
      }
    }
    for (i = 0, l = veiled.l; i < l.length; i++) {
      p = l[i].n.indexOf(k); if (p < 0) continue;
      out = ps[0];
      for (var j = 1; j < ps.length; j++) {
        var o = p + L.evNorm(L.noSpk(ps.slice(0, j).join('회원'))).length, hit = l[i].at.filter(function (x) { return x[0] === o; })[0];
        out += (hit ? hit[1] : '회원') + ps[j];
      }
      return out;
    }
    return q;
  };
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
  // 앱이 자동으로 남긴 확인은 서명·종이·트레이너 확인으로 바꿀 수 있다. 차감 줄과 회차는 그대로 두고 방식과 서명만 바뀐다.
  M.confirm = function (s, method, sig) {
    if (s.confirm && !(s.confirm.m === 'auto' && method !== 'auto')) return false;
    var m = M.member(s.memberId);
    var already = S.ledger.some(function (l) { return l.sessionId === s.id && l.type === 'use'; });
    if (!already) {
      var p = M.pack(s.memberId);
      s.no = p.used + 1; s.tot = p.total;
      M.addLedger(s.memberId, 'use', -1, '', s.id, s.endAt || Date.now());
    }
    s.confirm = { m: method, at: Date.now(), by: S.set.trainer || '', consentAt: (method === 'auto' && m && m.consent && m.consent.at) || null, sig: sig || null, led: 1 };   // led = 횟수 1회를 차감했다
    if (method === 'auto') { s.confirm.cv = M.consentVer(m); s.confirm.ev = M.textRecord(s); }
    delete s.autoWait; delete s.autoMiss;
    M.putSession(s);
    if (!already && NG.CRM) NG.CRM.lesson(s, true);   // CRM 회원번호가 있는 회원이면 1회 차감을 알린다
    return true;
  };
  M.unconfirm = function (s) {
    var had = dropUse(s.id);
    s.confirm = null; s.unAt = Date.now();   // 취소한 때: 다른 폰의 백업을 합칠 때 확인과 취소 가운데 나중 것을 따른다(logic.js 의 cfFrom)
    M.putSession(s);
    if (had) liveMark(s.memberId);
    if (had && NG.CRM) NG.CRM.lesson(s, false);
  };
  M.transcript = function (s) {
    return (s.tx || []).slice().sort(function (a, b) { return a.q - b.q; }).map(function (x) { return x.t; }).filter(Boolean).join(' ');
  };
  // 받아쓴 글 한 구간을 수업에 붙인다. meta(없어도 된다) = { at: 수업 시작부터 그 구간 시작까지(ms), dur: 구간 길이(ms), eng: 받아쓴 엔진, turns: 서버가 나눠 준 말 차례 }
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
  // 이 회원이 같은 운동을 지난번에 어떻게 했는지. 지난 수업을 나중에 채울 때는 그 수업보다 뒤에 한 수업을 보지 않는다.
  M.prevRecord = function (mid, name, exceptSid) {
    var k = L.nameKey(name), list = M.sessionsOf(mid), me = exceptSid ? M.session(exceptSid) : null;   // 달리 적은 같은 운동(브릿지 · 글루트 브릿지)의 기록도 찾는다
    for (var i = 0; i < list.length; i++) {
      var s = list[i]; if (s.id === exceptSid || s.status === 'live' || (me && s.startAt > me.startAt)) continue;
      for (var j = 0; j < (s.entries || []).length; j++) {
        var e = s.entries[j];
        if (e.need) continue;   // 확인하지 않은 AI 제안은 한 운동이 아니다
        if (L.nameKey(e.name) === k) { var t = L.setsSummary(e, true); if (t) return { text: t, at: s.startAt }; }
      }
    }
    return null;
  };
  var renamer = L.renamer;   // 글 속의 운동 이름을 새 이름으로 바꾸는 함수를 만든다
  function renamePlan(p, from, o, name, sw) {
    if (!p || !Array.isArray(p.items)) return;
    var had = p.items.some(function (it) { return it && U.norm(it.name) === U.norm(name); });
    p.items = p.items.filter(function (it) {
      if (!it || U.norm(it.name) !== from) return true;
      if (had && from !== U.norm(name)) return false;   // 새 이름의 운동이 계획에 이미 있으면 두 줄로 만들지 않는다
      it.name = name; if (o.part) it.part = o.part;
      return true;
    });
    p.items.forEach(function (it) { if (it && it.note) it.note = sw(it.note); });
    if (p.focus) p.focus = sw(p.focus);
  }
  // 한 수업에서 이름을 바꾼다. 카드만이 아니라 요약·코칭·피드백·계획의 글에 나온 이름도 함께 바꾼다(직접 고친 글도: 트레이너가 이 이름을 바꾸겠다고 한 것이다).
  // 받아쓴 글·말로 정리한 글·메모·근거 문장은 실제로 한 말이므로 그대로 둔다. 다른 앱에서 옮긴 기록은 적혀 있던 글을 건드리지 않는다.
  function renameIn(s, from, o, name, plan) {
    var to = U.norm(name), a = s.ai2, sw = s.imp ? function (t) { return t; } : renamer(from, name, (s.entries || []).map(function (e) { return e && e.name; }));
    function ab(v) { return Array.isArray(v) ? v.map(ab) : typeof v === 'string' && U.norm(v) === from ? name : v; }
    function fb(f) { if (!f || typeof f !== 'object') return; f.w = sw(f.w); f.f = sw(f.f); if (Array.isArray(f.c)) f.c = f.c.map(sw); }
    ['summary', 'sumRule', 'high', 'coaching', 'cond', 'homework', 'tnote', 'planFocus'].forEach(function (f) { if (s[f]) s[f] = sw(s[f]); });
    (s.entries || []).forEach(function (e) {
      if (!e) return;
      if (e.note) e.note = sw(e.note);
      if (e.planNote) e.planNote = sw(e.planNote);
      fb(e.fb);
      if (e.ai) { fb(e.ai.fb); if (e.ai.note) e.ai.note = sw(e.ai.note); }
      if (e.fbAi) fb(e.fbAi.fb);   // logic.js 의 composeAi 가 잠시 빼 둔 피드백
      if (e.aiNote) e.aiNote = sw(e.aiNote);
    });
    if (s.old17 && typeof s.old17 === 'object') Object.keys(s.old17).forEach(function (f) { var x = s.old17[f]; if (x && typeof x === 'object') { x.from = sw(x.from); x.out = sw(x.out); } });   // 숫자가 달라 잠시 빼 둔 1.7 의 문장
    if (a && typeof a === 'object') {
      ['sum', 'coach', 'hl', 'hw'].forEach(function (f) { if (Array.isArray(a[f])) a[f].forEach(function (x) { if (x && typeof x === 'object') { x.t = sw(x.t); if (x.about) x.about = ab(x.about); } }); });
      ['cond', 'tnote'].forEach(function (f) { if (a[f]) a[f] = sw(a[f]); });
      if (Array.isArray(a.uncertain)) a.uncertain = a.uncertain.map(sw);
      if (Array.isArray(a.seen)) a.seen = a.seen.map(ab);
      if (plan) [a.said, a.saidOff].forEach(function (l) { if (Array.isArray(l)) l.forEach(function (x) { if (x && U.norm(x.name) === from) x.name = name; }); });
    }
    if (plan) renamePlan(s.next, from, o, name, sw);
    if (from !== to) [s.aiNo, s.gone].forEach(function (l) { if (l) delete l[to]; });
  }
  // '지난 기록까지'로 바꾸면 이 수업(sid) 말고 바뀔 수업이 몇 개인지. 실제로 바꿔 보는 것과 같은 길로 센다(기록에는 없고 글에만 나오는 수업도 든다)
  M.renameCount = function (mid, name, sid) {
    var from = U.norm(name);
    return S.sessions.filter(function (s) {
      if (s.memberId !== mid || s.id === sid) return false;
      if ((s.entries || []).some(function (e) { return e && U.norm(e.name) === from; })) return true;
      var c = U.clone(Object.assign({}, s, { tx: [], pubKeep: null, confirm: null })), was = JSON.stringify(c);
      renameIn(c, from, {}, '새 이름', true);
      return JSON.stringify(c) !== was;
    }).length;
  };
  // 운동 이름(과 부위) 고치기. scope 'one' = 이 수업의 그 종목만, 'all' = 이 회원의 지난 기록과 다음 계획까지
  M.renameExercise = function (mid, o) {
    var from = U.norm(o.from), name = String(o.name || '').trim(), n = 0, m = M.member(mid);
    if (!name) return 0;
    // 고치기 전의 이름(AI가 적은 첫 이름)을 적어 둔다: 다시 정리했을 때 같은 운동인 줄 알고, 다음부터 그렇게 들린 말을 이 이름으로 알아듣는다(L.learnNames)
    function first(e) { if (e.src === 'ai' && !e.ren && U.norm(e.name) !== U.norm(name)) e.ren = e.name; }
    function fix(s, e) {
      var again = !!e.ren;   // 이미 한 번 고친 카드의 지금 이름은 AI가 아니라 선생님이 적은 것이다
      first(e); e.name = name; if (o.part) e.part = o.part; n++;
      if (e.ai) delete e.ai.guess;   // 선생님이 이름을 정해 주었다: 더는 짐작이 아니다
      if (e.need || e.id === o.eid) e.touched = true;   // 직접 고친 제안이므로 다시 정리해도 없애지 않는다
      // AI가 잘못 알아들은 이름이다. 다시 정리해도 옛 이름으로 또 제안하지 않게 한다(2 = 이 카드의 자리만. 다른 대목에서 정말 그 운동을 했으면 받는다)
      if (!again && e.src === 'ai' && s.status !== 'live' && !s.imp && from !== U.norm(name)) { s.aiNo = s.aiNo || {}; if (!s.aiNo[from]) s.aiNo[from] = 2; }
    }
    function planOf(p) {
      var was = JSON.stringify(p);
      renamePlan(p, from, o, name, renamer(from, name, (p.items || []).map(function (it) { return it && it.name; })));
      if (JSON.stringify(p) !== was) M.putMember(m);
    }
    if (o.scope !== 'all') {
      var s0 = M.session(o.sid), e0 = s0 && (s0.entries || []).filter(function (e) { return e.id === o.eid; })[0];
      if (!e0) return 0;
      from = U.norm(e0.name);
      var twin = s0.entries.some(function (e) { return e !== e0 && U.norm(e.name) === from; });   // 같은 이름의 다른 줄이 남으면 글은 그 운동 이야기일 수 있다
      // 다음 시간에 하자고 말한 운동이면 계획의 그 이름은 오늘 카드의 이름과 상관없이 둔다
      var said = ((s0.ai2 && s0.ai2.said) || []).some(function (x) { return x && U.norm(x.name) === from; });
      if (twin) { first(e0); e0.name = name; if (o.part) e0.part = o.part; e0.touched = true; if (e0.ai) delete e0.ai.guess; n++; }
      else {
        fix(s0, e0); renameIn(s0, from, o, name, !said);
        if (!said && !s0.imp && m && m.nextPlan && m.nextPlan.from === s0.id) planOf(m.nextPlan);
      }
      M.putSession(s0);
      return n;
    }
    S.sessions.forEach(function (s) {
      if (s.memberId !== mid) return;
      var was = JSON.stringify(s);
      (s.entries || []).forEach(function (e) { if (U.norm(e.name) === from) fix(s, e); });
      renameIn(s, from, o, name, true);
      if (JSON.stringify(s) !== was) M.putSession(s);
    });
    if (m && m.nextPlan) planOf(m.nextPlan);
    return n;
  };
  // 합치기 결과(L.mergeDump)를 이 기기에 적는다. 이 기기의 자료는 지우지 않는다. 모두 저장되거나 하나도 저장되지 않으며, 저장하지 못했으면 false
  M.applyMerge = async function (res) {
    var p = res.put;
    try { await DB.merge({ members: p.members, sessions: p.sessions, inbody: p.inbody, ledger: p.ledger }, { ledger: res.del.ledger }); } catch (e) { return false; }
    M.dropDirty();
    // 합친 자료를 읽지 못했다: 이 창의 옛 자료가 덮어쓰지 않게 앱을 다시 연다
    try { await M.load(); } catch (e) { g.location.reload(); }
    return true;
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
    var m = M.member(s.memberId) || { name: '' }, all = M.sessionsOf(s.memberId), cnt = M.lessonNo(s);
    var done = (s.entries || []).filter(function (en) { return en && String(en.name || '').trim() && performed(en); });
    // 올리기가 끝난 사진·영상만 [키, 'p'|'v'] 로
    var shots = function (l, n) { return (l || []).filter(function (x) { return x && x.k && x.up && !x.bad; }).slice(0, n).map(function (x) { return [x.k, x.t === 'v' ? 'v' : 'p']; }); }, sh = shots(s.pic && s.pic.media, 30);
    var p = {
      t: 's', v: 2, br: s.branch || S.set.branch || '', tr: s.trainer || S.set.trainer || '', n: m.name,
      d: s.startAt, e: s.endAt, no: cnt.no, tot: cnt.tot,
      // 종목 한 줄 = [이름, 부위, 세트 요약(숫자 없이 확인만 한 운동은 ''), 메모, 최고 기록이면 이전 최고(아니면 ''), 볼륨, 무게를 썼는지 1·0,
      //              사진·영상, 피드백 [잘된 점, 다음에 신경 쓸 점, [자세 포인트]], 지난번 [세트 요약, 시각]]
      // 8번째 칸부터는 없으면 0 이고, 줄 끝의 0 은 잘라 낸다(7칸까지는 항상 있다).
      ex: done.map(function (en) {
        var pr = L.prOf(all, s, en), wt = NG.XI ? NG.XI.weightedOf(en) : null;
        var md = shots(en.media, L.SHOTS);   // 8번째 칸: 종목당 6개
        var row = [en.name, en.part || '', L.setsSummary(en, true), en.note || '', pr ? pr.prevLabel : '', L.entryVolume(en), wt === true ? 1 : wt === false ? 0 : null,
          md.length ? md : 0, fbCell(en), prevCell(all, s, en)];
        while (row.length > 7 && row[row.length - 1] === 0) row.pop();
        return row;
      }),
      vo: L.sessionVolume({ entries: done }), imp: s.imp ? 1 : 0,
      cp: U.lines(s.coaching), cd: s.cond || '', hw: U.lines(s.homework), sm: s.summary || '',
      hl: U.lines(s.high),
      np: null   // 다음 수업 계획은 회원에게 보내지 않는다(2.2.4). 앱 안에서 트레이너만 본다
    };
    if (sh.length) p.sh = sh;   // 어느 운동인지 정하지 않은 수업 사진
    if (s.emptyOk) p.emp = 1;   // 내용 없이 확정한 수업
    return p;
  };
  // 운동일지 한 줄 = 수업 리포트에서 회원 공통 칸을 뺀 것
  function logRow(p) { p.np = null; delete p.t; delete p.v; delete p.br; delete p.tr; delete p.n; return p; }
  // 확정했다가 다시 고치는 중인 수업: 다시 확정할 때까지 운동일지에는 고치기 전 내용(pubKeep)을 그대로 둔다
  function reopened(s) { return !!(s && s.reopened && s.status !== 'done' && s.status !== 'live'); }
  // 누적 기록을 셀 때 다시 고치는 수업을 대신하는 것: 운동일지에 나가 있는 내용(row)의 종목 줄을 확정한 수업 모양으로 되돌린다.
  function statSession(s, row) {
    var es = (Array.isArray(row.ex) ? row.ex : []).filter(Array.isArray).map(function (r) {
      var m = /^(.*?)(?: × (\d+)세트)?$/.exec(String(r[2] || '')), e = { name: String(r[0] || ''), part: r[1] || '', unit: 'rep', sets: [], did: true };
      m[1].split(', ').forEach(function (t) {
        var x = /^(?:([\d.]+)kg)?(?: × )?(?:([\d.]+)(회|초|분))?$/.exec(t); if (!x || (!x[1] && !x[2])) return;
        if (x[3]) e.unit = x[3] === '초' ? 'sec' : x[3] === '분' ? 'min' : 'rep';
        for (var i = 0; i < (Number(m[2]) || 1); i++) e.sets.push({ w: x[1] ? Number(x[1]) : null, r: x[2] ? Number(x[2]) : null, done: true });
      });
      return e;
    });
    return { id: s.id, memberId: s.memberId, status: 'done', startAt: s.startAt, endAt: s.endAt, entries: es };
  }
  // 회원 운동일지 주소에 올리는 내용: 확정한 수업(과 다시 고치는 중인 수업의 고치기 전 내용) 최근 L.LOG_MAX 개(새것부터)
  function onPage(s) { return s.status === 'done' || reopened(s); }
  function deducted(s) { return S.ledger.some(function (l) { return l.sessionId === s.id && l.type === 'use'; }); }
  function keepOf(s) { return reopened(s) && s.pubKeep && typeof s.pubKeep === 'object' && !Array.isArray(s.pubKeep) ? s.pubKeep : null; }
  function rowOf(s) {
    var keep = keepOf(s) && U.clone(s.pubKeep);
    if (keep) { var c = M.lessonNo(s); keep.no = s.confirm || deducted(s) ? c.no : null; keep.tot = c.tot; }   // 회차는 고치는 사이에도 횟수 내역을 따른다
    return logRow(keep || M.reportPayload(s));
  }
  M.livePayload = function (mid) {
    var m = M.member(mid) || { name: '' }, all = M.sessionsOf(mid);
    if (M.logShut(m)) { M.logTrim(m); return pageOut(m.consentWas.page); }
    var shown = all.filter(onPage), last = shown[0];
    var ss = shown.slice(0, L.LOG_MAX).map(rowOf);
    var out = { t: 'm', v: 1, n: m.name, br: (last && last.branch) || S.set.branch || '', tr: (last && last.trainer) || S.set.trainer || '', up: Date.now(), ss: ss };
    // 누적 기록: 진행 회차·등록 횟수는 앱의 회원 화면과 같이 횟수 내역에서, 나머지는 확정한 수업(다시 고치는 수업은 고치기 전 내용)에서
    var st = typeof L.memberStats === 'function' ? L.memberStats(shown.map(function (s) { return reopened(s) ? statSession(s, rowOf(s)) : s; }), 0, M.pack(mid)) : null;
    if (st) {
      out.st = st;
      var fx = M.ledgerOf(mid).filter(function (l) { return l.type === 'fix' && l.ok; })[0];   // 대표가 승인해서 고친 횟수는 회원에게도 한동안 한 줄로 보인다(log.js)
      if (fx) st.fx = [fx.ok, fx.was.t, fx.was.u, fx.to.t, fx.to.u];
    }
    return out;
  };
  // ---- 동의만 철회하고 주소는 끄지 않은 회원의 운동일지 ----
  // 철회할 때(offAt) 보이던 내용을 page 로 남겨 두고, 그 뒤로는 거기서 빼기만 한다: 지운 수업·운동·사진과 고쳐서 없어진 글은 빠지고, 새 수업·새 글·새 계획·새 숫자는 더해지지 않는다.
  // page = { h: 회원 공통 칸(st 포함), ss: [{ s: 수업, u: 차감했는지, r: 나가 있는 줄(최근 L.LOG_MAX 개만), e: 그 줄의 종목마다 카드 번호 }…] }
  M.logShut = function (m) { return !!(m && m.rid && !m.sample && !M.liveLogOk(m) && m.consentWas && m.consentWas.offAt); };
  function exIds(s, r) {   // 운동일지 줄의 종목마다 그 카드의 번호('' = 모름)
    var es = (s.entries || []).filter(function (e) { return e && String(e.name || '').trim(); });
    if (!keepOf(s)) return es.filter(performed).map(function (e) { return e.id || ''; });
    return (r.ex || []).map(function (x) { var k = U.norm(x[0]), e = es.filter(function (y) { return U.norm(y.name) === k; })[0]; return (e && e.id) || ''; });
  }
  function pageOf(m, offAt) {
    var ss = M.sessionsOf(m.id).filter(function (s) { return onPage(s) && (s.doneAt || s.endAt || s.startAt) <= offAt; }), last = ss[0];
    var p = L.packInfo(M.ledgerOf(m.id).filter(function (l) { return !(l.at > offAt); }));
    var pg = { h: { t: 'm', v: 1, n: m.name, br: (last && last.branch) || S.set.branch || '', tr: (last && last.trainer) || S.set.trainer || '', up: offAt, used: p.used, tot: p.total },
      ss: ss.map(function (s, i) { var x = { s: s.id, u: deducted(s) ? 1 : 0 }; if (i < L.LOG_MAX) { x.r = rowOf(s); x.e = exIds(s, x.r); } return x; }) };
    pageStat(pg);
    return pg;
  }
  function pageStat(pg) {
    var st = typeof L.memberStats === 'function' ? L.memberStats(pg.ss.map(function (x) { var s = M.session(x.s); return x.r ? Object.assign(statSession(s, x.r), { imp: s.imp }) : s; }).filter(Boolean), pg.h.up, { used: pg.h.used, total: pg.h.tot }) : null;
    if (st) pg.h.st = st; else delete pg.h.st;
  }
  function pageOut(pg) { var o = U.clone(pg.h); delete o.used; delete o.tot; o.ss = pg.ss.filter(function (x) { return x.r; }).map(function (x) { return U.clone(x.r); }); return o; }
  function stay(a, b) { b = (Array.isArray(b) ? b : []).map(function (x) { return JSON.stringify(x); }); return (Array.isArray(a) ? a : []).filter(function (x) { return b.indexOf(JSON.stringify(x)) >= 0; }); }
  // 나가 있던 글에서, 지금 글에도 그대로 있는 문장만
  function stayText(a, b) {
    a = String(a || ''); b = String(b || ''); if (a === b) return a;
    return (a.match(/[^.!?\n]+[.!?]*\s*/g) || []).filter(function (t) { return t.trim() && b.indexOf(t.trim()) >= 0; }).join('').trim();
  }
  function trimRow(x, s) {
    var r = x.r, f = rowOf(s), ids = exIds(s, f), e2 = [], cut = false, all = M.sessionsOf(s.memberId), open = all.some(reopened);   // open = 다시 고치는 수업이 있어 최고 기록을 아직 견줄 수 없다
    r.ex = (r.ex || []).filter(function (row, i) {
      var at = -1; ids.forEach(function (id, j) { if (at < 0 && id && id === x.e[i]) at = j; });
      if (at < 0) f.ex.forEach(function (y, j) { if (at < 0 && U.norm(y[0]) === U.norm(row[0])) at = j; });
      if (at < 0) { cut = true; return false; }
      var y = f.ex[at]; e2.push(x.e[i]);
      row[3] = stayText(row[3], y[3]); if (row[4] !== y[4] && !open) row[4] = '';
      if (Array.isArray(row[7])) { var ks = (Array.isArray(y[7]) ? y[7] : []).map(function (k) { return k[0]; }); row[7] = row[7].filter(function (k) { return ks.indexOf(k[0]) >= 0; }); if (!row[7].length) row[7] = 0; }
      if (Array.isArray(row[8])) { var g8 = Array.isArray(y[8]) ? y[8] : ['', '', []]; row[8] = [stayText(row[8][0], g8[0]), stayText(row[8][1], g8[1]), stay(row[8][2], g8[2])]; if (!row[8][0] && !row[8][1] && !row[8][2].length) row[8] = 0; }
      // 지난번 기록은 그 수업에 그 운동이 아직 있을 때만
      if (row[9] && !all.some(function (o) { return o.startAt === row[9][1] && onPage(o) && (reopened(o) || (o.entries || []).some(function (en) { return en && U.norm(en.name) === U.norm(row[0]) && performed(en); })); })) row[9] = 0;
      while (row.length > 7 && row[row.length - 1] === 0) row.pop();
      return true;
    });
    x.e = e2; if (cut) r.vo = r.ex.reduce(function (n, row) { return n + (Number(row[5]) || 0); }, 0);
    if (r.sh) { var sk = (f.sh || []).map(function (k) { return k[0]; }); r.sh = r.sh.filter(function (k) { return sk.indexOf(k[0]) >= 0; }); if (!r.sh.length) delete r.sh; }
    r.sm = stayText(r.sm, f.sm); r.cd = stayText(r.cd, f.cd);
    ['cp', 'hw', 'hl'].forEach(function (k) { if (r[k]) r[k] = stay(r[k], f[k]); });
    r.np = null;   // 예전에 올린 것에 들어 있던 다음 수업 계획
  }
  // 지운 것을 page 에서 뺀다. 바뀌었으면(다시 올려야 하면) true
  M.logTrim = function (m) {
    var w = m.consentWas, made = !w.page, pg = w.page = w.page || pageOf(m, w.offAt), was = JSON.stringify(pg);
    pg.ss = pg.ss.filter(function (x, i) {
      var s = M.session(x.s), on = !!s && onPage(s);
      // 차감이 취소된 수업은 회차가 없어지고, 그 뒤에 한 수업들의 회차가 하나씩 당겨진다(ss 는 새것부터다). 그 뒤에 횟수를 고친 것은 여기에 옮기지 않는다
      if (x.u && !(s && deducted(s))) {
        x.u = 0; pg.h.used = Math.max(0, pg.h.used - 1); if (x.r) x.r.no = null;
        pg.ss.slice(0, i).forEach(function (y) { if (y.u && y.r && y.r.no > 1) y.r.no -= 1; });
      }
      if (on && x.r) trimRow(x, s);
      return on;
    });
    if (!made && JSON.stringify(pg) === was) return false;
    pageStat(pg); M.putMember(m);
    return true;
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
  NG.F = NG.F || {}; NG.F.store = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
