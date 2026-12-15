/* 내셔널짐 PT 수업일지 — 동작(화면 전환·입력 처리·수업 진행·받아쓰기 대기열) */
(function (g) {
  'use strict';
  var NG = g.NG, U = NG.U, L = NG.L, S = NG.S, M = NG.M, V = NG.V, ui = NG.ui, DB = NG.DB, AI = NG.AI, Rec = NG.Rec;
  var esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var cur = { name: '', id: '' };
  var A = NG.A = {}, I = NG.I = {};
  ui.orgBusy = {}; ui.recTried = {}; ui.overToast = {};

  function healthOk(m) { return !!(m && m.consent && m.consent.health); }
  function curSession() { return (cur.name === 'lesson' || cur.name === 'review') ? M.session(cur.id) : null; }
  function entryOf(s, eid) { for (var i = 0; i < (s.entries || []).length; i++) if (s.entries[i].id === eid) return s.entries[i]; return null; }
  function fld(label, inner) { return '<label class="fld"><span>' + label + '</span>' + inner + '</label>'; }
  function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }

  // ---------- 알림 줄 ----------
  var toastT = null;
  function toast(msg, kind, ms) {
    var r = $('toast-root'); if (!r) return;
    r.innerHTML = '<div class="toast' + (kind ? ' ' + kind : '') + '" role="status">' + esc(msg) + '</div>';
    clearTimeout(toastT); toastT = setTimeout(function () { r.innerHTML = ''; }, ms || 2800);
  }
  function fail(e) { try { console.error(e); } catch (_) { } toast('문제가 생겼습니다: ' + ((e && e.message) || e), 'warn', 5000); }

  // ---------- 아래에서 올라오는 창 ----------
  var sheetOpen = null;
  function openSheet(name, title, body, foot, opt) {
    opt = opt || {};
    if (Rec.clip) { Rec.clipStop(); }
    sheetOpen = name;
    $('sheet-root').innerHTML = '<div class="sheet-bg"' + (opt.lock ? '' : ' data-act="sheetClose"') + '></div>' +
      '<div class="sheet' + (opt.full ? ' full' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="sheet-h"><h2>' + esc(title) + '</h2>' + (opt.lock ? '' : '<button class="link" data-act="sheetClose">닫기</button>') + '</div>' +
      '<div class="sheet-b" id="sheet-b">' + body + '</div>' + (foot ? '<div class="sheet-f">' + foot + '</div>' : '') + '</div>';
    document.body.classList.add('has-sheet');
    fitAreas($('sheet-root'));
  }
  // 글 칸 높이를 내용에 맞춘다(아이폰은 글 칸을 손으로 늘릴 수 없다)
  function fitArea(t) {
    if (!t || t.tagName !== 'TEXTAREA') return;
    t.style.height = 'auto';
    var h = t.scrollHeight;
    if (h) t.style.height = Math.min(h + 2, 560) + 'px';
  }
  function fitAreas(root) {
    if (!root || !root.querySelectorAll) return;
    var l = root.querySelectorAll('textarea');
    for (var i = 0; i < l.length; i++) fitArea(l[i]);
  }
  // 키보드가 올라오면 아래에서 올라오는 창을 키보드 위로 올린다
  function syncKb() {
    var vv = g.visualViewport; if (!vv) return;
    var kb = Math.max(0, Math.round((g.innerHeight || 0) - vv.height - vv.offsetTop));
    try { document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px'); } catch (e) { }
  }
  function closeSheet() {
    if (Rec.clip) { Rec.clipStop(); }
    if (!sheetOpen) return;
    sheetOpen = null; ui.voice = null; ui.onOk = null;
    $('sheet-root').innerHTML = '';
    document.body.classList.remove('has-sheet');
    if (ui.staleReview) setTimeout(function () { if (NG._flushStale) NG._flushStale(); }, 50);
  }
  A.sheetClose = function () { closeSheet(); };
  function confirmSheet(title, text, okLabel, onOk, danger) {
    openSheet('confirm', title, '<p class="sub">' + esc(text) + '</p>', '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="confirmOk">' + esc(okLabel) + '</button>');
    ui.onOk = onOk;
  }
  A.confirmOk = function () { var f = ui.onOk; closeSheet(); if (f) return f(); };

  // ---------- 화면 전환 ----------
  function parse() {
    var p = location.hash.replace(/^#\/?/, '').split('/');
    return { name: p[0] || 'home', id: p[1] ? decodeURIComponent(p[1]) : '' };
  }
  function go(hash) { if (location.hash === hash) render(false); else location.hash = hash; }
  function render(keep) {
    if (!S.ready || lockLost) return;
    var app = $('app'), y = g.scrollY || 0, r = parse(), html, m, s;
    if (!S.set.onboarded) { cur = { name: 'onboard', id: '' }; app.innerHTML = V.onboard(); document.body.className = 'no-tabs'; return; }
    var same = cur.name === r.name && cur.id === r.id;
    switch (r.name) {
      case 'home': html = V.home(); break;
      case 'members': html = V.members(); break;
      case 'member': m = M.member(r.id); html = m ? V.member(m) : V.notFound(); break;
      case 'lesson': s = M.session(r.id); if (s && s.status !== 'live') { location.replace('#/review/' + s.id); return; } html = s ? V.lesson(s) : V.notFound(); break;
      case 'review': s = M.session(r.id); if (s && s.status === 'live') { location.replace('#/lesson/' + s.id); return; } html = s ? V.review(s) : V.notFound(); break;
      case 'log': html = V.log(); break;
      case 'period': m = M.member(r.id); html = m ? V.period(m) : V.notFound(); break;
      case 'consent': m = M.member(r.id);
        if (m && (!same || !ui.consent)) ui.consent = m.consent ? { rec: !!m.consent.rec, health: !!m.consent.health, auto: !!m.consent.auto } : { rec: true, health: true, auto: true };
        html = m ? V.consent(m) : V.notFound(); break;
      case 'settings': html = V.settings(); break;
      case 'help': html = V.help(); break;
      default: r = { name: 'home', id: '' }; html = V.home();
    }
    cur = r;
    app.innerHTML = html;
    var hasSheet = document.body.classList.contains('has-sheet');
    document.body.className = (app.querySelector('.foot') ? 'has-foot' : app.querySelector('.tabs') ? 'has-tabs' : 'no-tabs') + (hasSheet ? ' has-sheet' : '');
    g.scrollTo(0, same && keep !== false ? y : 0);
    if (r.name === 'lesson' && s) { updateTimer(s); resumeRec(s); }
    if (r.name === 'consent') initSign($('sign'));
    fitAreas(app);
  }
  NG.render = render; NG.go = go;

  // ---------- 서명 칸 ----------
  function initSign(c) {
    if (!c) return;
    var r = c.getBoundingClientRect(), dpr = Math.min(2, g.devicePixelRatio || 1);
    c.width = Math.max(240, Math.round((r.width || 300) * dpr)); c.height = Math.max(120, Math.round((r.height || 150) * dpr));
    var x = null; try { x = c.getContext('2d'); } catch (e) { }
    c._ink = false;
    if (!x) return;
    x.scale(dpr, dpr); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b0e14'; x.fillStyle = '#0b0e14';
    var down = false, last = null;
    function pos(e) { var b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
    c.onpointerdown = function (e) {
      e.preventDefault(); down = true; last = pos(e);
      try { c.setPointerCapture(e.pointerId); } catch (_) { }
      x.beginPath(); x.arc(last.x, last.y, 1.2, 0, 6.3); x.fill();
      if (!c._ink) { c._ink = true; if (c.parentNode) c.parentNode.classList.add('inked'); }
    };
    c.onpointermove = function (e) { if (!down) return; e.preventDefault(); var p = pos(e); x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); last = p; };
    c.onpointerup = c.onpointercancel = function () { down = false; };
    c._clear = function () { x.clearRect(0, 0, c.width, c.height); c._ink = false; if (c.parentNode) c.parentNode.classList.remove('inked'); };
  }
  A.signClear = function () { var c = $('sign2') || $('sign'); if (c && c._clear) c._clear(); else if (c) c._ink = false; };

  // ---------- 처음 설정 ----------
  A.obBranch = function (el) {
    var name = val('ob-name'), smp = $('ob-sample') ? $('ob-sample').checked : true;
    ui.obBranch = el.getAttribute('data-v');
    render(true);
    if ($('ob-name')) $('ob-name').value = name;
    if ($('ob-sample')) $('ob-sample').checked = smp;
    if ($('ob-branch')) $('ob-branch').focus();
  };
  A.obStart = async function () {
    var name = val('ob-name');
    if (!name) { toast('트레이너 이름을 입력하세요.', 'warn'); if ($('ob-name')) $('ob-name').focus(); return; }
    var br = $('ob-branch') ? val('ob-branch') : ui.obBranch;
    var smp = $('ob-sample') && $('ob-sample').checked;
    S.set.trainer = name; S.set.branch = br || ''; S.set.onboarded = true;
    await M.saveSet();
    if (smp) await M.loadSample();
    persist();
    if (location.hash && location.hash !== '#/') location.hash = '#/'; else render(false);
  };

  // ---------- 회원 ----------
  I.q = function (el) { ui.q = el.value; var b = $('mlist'); if (b) b.innerHTML = V.memberListHtml(ui.q); };
  I.pq = function (el) { var b = $('plist'); if (b) b.innerHTML = V.memberListHtml(el.value, 'startFor'); };
  A.memberForm = function (el) {
    var id = el.getAttribute('data-id'), m = id ? M.member(id) : null;
    var body = fld('이름', '<input id="mf-name" type="text" maxlength="20" autocomplete="off" placeholder="회원 이름" value="' + esc(m ? m.name : '') + '">') +
      (m ? '' : '<div class="fld"><span>등록 횟수</span><input id="mf-pack" type="text" inputmode="numeric" placeholder="예: 20"><div class="chips">' + [10, 20, 30, 50].map(function (n) { return '<button class="chip" data-act="packPreset" data-v="' + n + '">' + n + '회</button>'; }).join('') + '</div></div>') +
      fld('목표', '<input id="mf-goal" type="text" maxlength="60" placeholder="예: 체지방 감량, 하체 근력" value="' + esc(m ? m.goal : '') + '">') +
      fld('주의사항 (운동할 때 조심할 점)', '<textarea id="mf-caution" rows="2" placeholder="예: 오른쪽 무릎이 깊게 굽힐 때 불편함">' + esc(m ? m.caution : '') + '</textarea>') +
      fld('연락처 (선택)', '<input id="mf-phone" type="tel" maxlength="20" autocomplete="off" value="' + esc(m ? m.phone : '') + '">') +
      fld('메모 (선택)', '<input id="mf-memo" type="text" maxlength="80" value="' + esc(m ? m.memo : '') + '">') +
      '<p class="hint">주의사항은 수업 화면에 항상 보입니다. 건강 관련 내용 기록에 동의한 회원만 AI가 다음 수업 계획을 만들 때 참고합니다.</p>';
    openSheet('member', m ? '회원 정보 수정' : '회원 추가', body, '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="memberSave"' + (m ? ' data-id="' + m.id + '"' : '') + '>저장</button>');
  };
  A.packPreset = function (el) { var i = $('mf-pack') || $('lf-qty'); if (i) i.value = el.getAttribute('data-v'); };
  A.memberSave = function (el) {
    var id = el.getAttribute('data-id'), name = val('mf-name');
    if (!name) { toast('이름을 입력하세요.', 'warn'); return; }
    var d = { name: name, goal: val('mf-goal'), caution: val('mf-caution'), phone: val('mf-phone'), memo: val('mf-memo') };
    if (id) {
      var m = M.member(id); if (!m) return;
      Object.assign(m, d); M.putMember(m); closeSheet(); toast('저장했습니다.'); render(true);
    } else {
      var q = parseInt(val('mf-pack'), 10) || 0;
      var nm = M.addMember(d, Math.max(0, Math.min(500, q)));
      closeSheet(); toast(name + ' 회원을 추가했습니다.'); go('#/member/' + nm.id);
    }
  };
  A.delMember = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m) return;
    var live = M.live();
    if (live && live.memberId === id) { toast('이 회원의 수업이 진행 중입니다. 먼저 종료하세요.', 'warn'); return; }
    confirmSheet('회원 삭제', m.name + ' 회원과 수업 기록, 인바디, 횟수 내역을 이 기기에서 모두 지웁니다. 되돌릴 수 없습니다.', '삭제', function () {
      return M.deleteMember(id).then(function () { toast('삭제했습니다.'); go('#/members'); });
    }, true);
  };

  // 횟수 추가·정정
  A.ledgerForm = function (el) {
    var id = el.getAttribute('data-id');
    ui.ledType = 'add';
    openSheet('ledger', '횟수 추가·정정', '<div class="fld"><span>구분</span><div class="seg three" id="lf-type"><button class="on" data-act="ledType" data-v="add">등록(결제)</button><button data-act="ledType" data-v="plus">정정 +</button><button data-act="ledType" data-v="minus">정정 −</button></div></div>' +
      '<div class="fld"><span>횟수</span><input id="lf-qty" type="text" inputmode="numeric" placeholder="예: 20"><div class="chips">' + [1, 10, 20, 30].map(function (n) { return '<button class="chip" data-act="packPreset" data-v="' + n + '">' + n + '회</button>'; }).join('') + '</div></div>' +
      fld('내용 (선택)', '<input id="lf-note" type="text" maxlength="60" placeholder="예: 재등록, 서비스 1회, 잘못 차감한 것 되돌림">') +
      '<p class="hint">등록은 결제한 횟수를 더합니다. 정정은 등록 횟수와 별개로 남은 횟수만 더하거나 뺍니다.</p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="ledgerSave" data-id="' + esc(id) + '">저장</button>');
  };
  A.ledType = function (el) {
    ui.ledType = el.getAttribute('data-v');
    var bs = el.parentNode.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i] === el);
  };
  A.ledgerSave = function (el) {
    var id = el.getAttribute('data-id'), q = parseInt(val('lf-qty'), 10) || 0, note = val('lf-note');
    if (q <= 0 || q > 500) { toast('횟수를 1 이상으로 입력하세요.', 'warn'); return; }
    if (ui.ledType === 'add') M.addLedger(id, 'add', q, note || 'PT ' + q + '회 등록');
    else M.addLedger(id, 'adj', ui.ledType === 'minus' ? -q : q, note || '정정');
    closeSheet(); toast('저장했습니다.'); render(true);
  };

  // 인바디
  A.inbodyForm = function (el) {
    var mid = el.getAttribute('data-id'), m = M.member(mid), rid = el.getAttribute('data-rid'), rec = null;
    if (!m) return;
    if (!healthOk(m)) {
      openSheet('needhealth', '동의가 필요합니다', '<p class="sub">인바디 측정값은 “건강 관련 내용 기록”에 동의한 회원만 저장합니다. 동의 화면에서 회원 서명을 받은 뒤 입력하세요.</p>', '<button class="btn ghost" data-act="sheetClose">닫기</button><a class="btn primary" href="#/consent/' + esc(mid) + '">동의 받기</a>');
      return;
    }
    if (rid) S.inbody.forEach(function (r) { if (r.id === rid) rec = r; });
    var body = fld('측정일', '<input id="ib-date" type="date" value="' + esc(rec ? rec.date : U.ymd(Date.now())) + '">') + '<div class="grid2">' +
      L.INBODY_FIELDS.map(function (f) { return fld(f[1] + (f[2] ? ' (' + f[2] + ')' : ''), '<input id="ib-' + f[0] + '" type="text" inputmode="decimal" placeholder="-" value="' + (rec ? U.fnum(rec[f[0]]) : '') + '">'); }).join('') + '</div>' +
      fld('메모 (선택)', '<input id="ib-memo" type="text" maxlength="80" value="' + esc(rec ? rec.memo || '' : '') + '">') +
      '<p class="hint">인바디 결과지의 숫자를 그대로 옮겨 적습니다. 모르는 칸은 비워 두세요.</p>';
    openSheet('inbody', rec ? '인바디 수정' : '인바디 입력', body, (rec ? '<button class="link danger" data-act="inbodyDel" data-rid="' + esc(rec.id) + '">삭제</button>' : '') + '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="inbodySave" data-id="' + esc(mid) + '"' + (rec ? ' data-rid="' + esc(rec.id) + '"' : '') + '>저장</button>');
  };
  A.inbodySave = function (el) {
    var mid = el.getAttribute('data-id'), rid = el.getAttribute('data-rid'), date = val('ib-date'), rec = null, any = false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('측정일을 입력하세요.', 'warn'); return; }
    if (rid) S.inbody.forEach(function (r) { if (r.id === rid) rec = r; });
    if (!rec) { rec = { id: U.uid('i'), memberId: mid }; S.inbody.push(rec); }
    rec.date = date; rec.memo = val('ib-memo');
    L.INBODY_FIELDS.forEach(function (f) { var v = U.num(val('ib-' + f[0])); rec[f[0]] = v; if (v != null) any = true; });
    if (!any) { if (!rid) S.inbody.pop(); toast('측정값을 하나 이상 입력하세요.', 'warn'); return; }
    DB.put('inbody', rec).catch(function () { });
    closeSheet(); toast('인바디를 저장했습니다.'); render(true);
  };
  A.inbodyDel = function (el) {
    var rid = el.getAttribute('data-rid');
    S.inbody = S.inbody.filter(function (r) { return r.id !== rid; });
    DB.del('inbody', rid).catch(function () { });
    closeSheet(); toast('삭제했습니다.'); render(true);
  };

  // 동의
  A.csSet = function (el) {
    if (!ui.consent) return;
    ui.consent[el.getAttribute('data-k')] = el.getAttribute('data-v') === '1';
    var bs = el.parentNode.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i] === el);
  };
  A.csSave = function (el) {
    var m = M.member(el.getAttribute('data-id')), c = $('sign'); if (!m || !ui.consent) return;
    if (!c || !c._ink) { toast('회원 서명이 필요합니다. 서명 칸에 서명해 주세요.', 'warn', 3500); return; }
    var sig = ''; try { sig = c.toDataURL('image/png'); } catch (e) { }
    m.consent = { rec: !!ui.consent.rec, health: !!ui.consent.health, auto: !!ui.consent.auto, at: Date.now(), sig: sig, by: S.set.trainer || '' };
    M.putMember(m); ui.consent = null; toast('동의를 저장했습니다.');
    var live = M.live();
    go(live && live.memberId === m.id ? '#/lesson/' + live.id : '#/member/' + m.id);
  };

  // ---------- 수업 시작 ----------
  A.pickMember = function () {
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    openSheet('pick', '수업할 회원 선택', '<label class="fld"><span>회원 검색</span><input type="search" data-inp="pq" placeholder="이름 또는 초성" autocomplete="off"></label><div class="rows" id="plist">' + V.memberListHtml('', 'startFor') + '</div><button class="btn ghost wide" data-act="memberForm">새 회원 추가</button>', '', { full: true });
  };
  A.startFor = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m) return;
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    closeSheet();
    var p = M.pack(id);
    if (p.total > 0 && p.remain <= 0) { confirmSheet('남은 횟수가 없습니다', m.name + ' 회원의 남은 횟수가 0회입니다. 그래도 수업을 시작할까요? 차감하면 남은 횟수가 음수로 표시됩니다.', '수업 시작', function () { return startLesson(id); }); return; }
    return startLesson(id);
  };
  async function startLesson(id) {
    var s = M.startLesson(id), m = M.member(id);
    ui.auto = null;
    go('#/lesson/' + s.id);
    if (m && m.consent && m.consent.rec) {
      if (S.set.recOn !== false) { ui.recTried[s.id] = true; var ok = await startRec(s); if (!ok) toast(recFailMsg(), 'warn', 5000); }
    } else toast(m && m.consent ? '녹음에 동의하지 않은 회원이라 녹음하지 않습니다.' : '녹음 동의 전이라 녹음하지 않습니다.', '', 3500);
  }

  // ---------- 녹음과 받아쓰기 대기열 ----------
  var Q = { items: [], busy: false, cur: null, hold: 0, timer: null, net: 0, srv: false, last: 0 };
  // 받아쓰기 요청 사이의 최소 간격. 밀린 구간을 한꺼번에 쏟아 보내면 서버의 하루 횟수 세는 곳(기존 앱과 함께 씀)이 몰려서 거절될 수 있다.
  var SEND_GAP = 3000;
  // 받아쓰기를 기다리는 녹음을 이 기기에 보관하는 상한. 기기 저장 공간은 같은 사이트의 기존 앱(레슨 영상 보관)과 함께 쓰므로,
  // 인터넷이 오래 끊겨도 이 앱의 녹음이 그 공간을 밀어내지 않게 한다. 넘으면 오래된 구간부터 버린다(수업 약 3회분).
  var AUDIO_MAX = 60 * 1024 * 1024;
  function bsize(x) { return (x && x.blob && x.blob.size) || 0; }
  // 받아쓰지 못하고 버리는 구간: 저장소에서 지우고 수업 기록에 개수를 남긴다
  function lose(it) {
    DB.del('audio', it.id).catch(function () { });
    var ls = M.session(it.sessionId);
    if (ls) { ls.sttLost = (ls.sttLost || 0) + 1; M.touchSession(ls); }
  }
  function trimQueue() {
    var total = bsize(Q.cur);
    Q.items.forEach(function (x) { total += bsize(x); });
    if (total <= AUDIO_MAX) return;
    var old = Q.items.slice().sort(function (a, b) { return a.at - b.at; });
    while (total > AUDIO_MAX && old.length > 1) {
      var x = old.shift(); total -= bsize(x);
      Q.items.splice(Q.items.indexOf(x), 1); lose(x);
    }
  }
  // 이 기기의 오늘 받아쓰기 한도를 다 썼을 때: 보관 중인 녹음을 비우고 녹음을 끈다
  function sttOff() {
    Q.items.slice().forEach(lose); Q.items = [];
    var rs = ui.recSid ? M.session(ui.recSid) : null;
    ui.recSid = null;
    if (rs) { rs.rec = false; M.touchSession(rs); }
    if (Rec.isOn()) { try { Rec.stop(); } catch (e) { } }
    S.sttErr = AI.capMsg('stt');
    toast(S.sttErr, 'warn', 8000);
  }
  function recFailMsg() { return AI.left('stt') <= 0 ? AI.capMsg('stt') : (Rec.error() || '녹음을 시작하지 못했습니다.'); }
  NG.pendingOf = function (sid) {
    var n = 0; Q.items.forEach(function (x) { if (x.sessionId === sid) n++; });
    if (Q.cur && Q.cur.sessionId === sid) n++;
    return n;
  };
  // 무음 구간에서 받아쓰기 모델이 지어내는 문장을 걸러낸다
  var NOISE = [/자막\s*(제공|제작|정보)[^.]*\.?/g, /광고\s*(문의|포함|는)[^.]*\.?/g, /구독[과와]?\s*좋아요[^.]*\.?/g, /구독\s*부탁[^.]*\.?/g, /좋아요[와과]?\s*구독[^.]*\.?/g, /알림\s*설정[^.]*\.?/g,
    /시청해\s*주?셔서\s*감사[^.]*\.?/g, /시청\s*감사[^.]*\.?/g, /다음\s*(영상|시간)에서?\s*만나[^.]*\.?/g, /(MBC|KBS|SBS|JTBC|YTN)\s*뉴스[^.]*\.?/g, /이\s*영상은\s*유료\s*광고[^.]*\.?/g, /한글\s*자막\s*by[^.]*\.?/gi, /www\.[a-z0-9.\-]+/gi];
  function cleanTx(t) {
    t = String(t || '');
    NOISE.forEach(function (re) { t = t.replace(re, ' '); });
    t = t.replace(/\s{2,}/g, ' ').trim();
    return t.length < 2 ? '' : t;
  }
  function enqueue(sid, blob) {
    var s = M.session(sid); if (!s || !blob) return;
    s.seq = (s.seq || 0) + 1; M.touchSession(s);
    // 오늘 한도를 다 쓴 뒤에 들어온 구간은 보관하지 않는다
    if (AI.left('stt') <= 0) {
      s.sttLost = (s.sttLost || 0) + 1; M.touchSession(s);
      if (Rec.isOn() || ui.recSid) sttOff(); else onRecState();
      return;
    }
    var it = { id: U.uid('a'), sessionId: sid, seq: s.seq, blob: blob, at: Date.now(), tries: 0, net: 0 };
    Q.items.push(it);
    DB.put('audio', { id: it.id, sessionId: sid, seq: it.seq, blob: blob, at: it.at }).catch(function () { });
    trimQueue();
    pump(); onRecState();
  }
  function later(ms) { clearTimeout(Q.timer); Q.timer = setTimeout(pump, ms); }
  async function pump() {
    if (lockLost || Q.busy || !Q.items.length) return;
    var now = Date.now();
    if (now < Q.hold) { later(Math.min(30000, Q.hold - now + 200)); return; }
    if (g.navigator && navigator.onLine === false) { S.sttErr = '인터넷 연결이 없습니다.'; later(5000); onRecState(); return; }
    if (now - Q.last < SEND_GAP) { later(SEND_GAP - (now - Q.last) + 20); return; }
    Q.busy = true; Q.last = now;
    var it = Q.items.shift(); Q.cur = it;
    try {
      var text = cleanTx(await AI.stt(it.blob));
      if (lockLost) { Q.cur = null; Q.busy = false; return; }   // 다른 창이 이어받았다: 조각은 저장소에 남아 그 창이 처리한다
      DB.del('audio', it.id).catch(function () { });
      S.sttErr = ''; Q.net = 0; Q.srv = false;
      if (text) M.addTx(it.sessionId, it.seq, text);
      // 방금 보낸 것이 오늘의 마지막 한 번이었으면, 뒤 구간이 조용히 버려지지 않게 바로 녹음을 끄고 알린다
      if (AI.left('stt') <= 0 && (Rec.isOn() || ui.recSid || Q.items.length)) sttOff();
    } catch (e) {
      if (lockLost) { Q.cur = null; Q.busy = false; return; }
      S.sttErr = (e && e.message) || '받아쓰기 실패';
      var net = (e instanceof TypeError) || /시간 초과/.test(S.sttErr);
      // 서버에 보내는 횟수를 줄이는 쪽으로 다시 시도한다(서버의 하루 한도를 기존 앱과 함께 쓰기 때문)
      if (e && e.budget) { Q.items.unshift(it); sttOff(); }
      else if (e && e.fatal) { Q.items.unshift(it); Q.srv = true; Q.hold = Date.now() + (e.cap ? 1800000 : 600000); }
      else if (net) {
        it.net = (it.net || 0) + 1;
        if (it.net >= 40) lose(it);
        else { Q.items.unshift(it); Q.srv = false; Q.net = Math.min(Q.net + 1, 6); Q.hold = Date.now() + Math.min(300000, 15000 * Math.pow(2, Q.net - 1)); }
      }
      else {
        it.tries++;
        if (it.tries >= 3) lose(it);
        else { Q.items.push(it); Q.srv = true; Q.hold = Date.now() + Math.min(120000, 20000 * it.tries); }
      }
    }
    Q.cur = null; Q.busy = false;
    onRecState();
    if (Q.items.length) later(SEND_GAP);
  }
  async function loadQueue() {
    var rows = [];
    try { rows = await DB.all('audio'); } catch (e) { }
    rows.sort(function (a, b) { return a.at - b.at; });
    rows.forEach(function (r) {
      if (!r.blob || !M.session(r.sessionId) || Date.now() - r.at > 3 * 86400000) { DB.del('audio', r.id).catch(function () { }); return; }
      Q.items.push({ id: r.id, sessionId: r.sessionId, seq: r.seq, blob: r.blob, at: r.at, tries: 0, net: 0 });
    });
    trimQueue();
    if (Q.items.length) pump();
  }
  function dropQueue(sid) {
    Q.items = Q.items.filter(function (x) { if (x.sessionId !== sid) return true; DB.del('audio', x.id).catch(function () { }); return false; });
  }
  function waitPending(sid, ms) {
    var until = Date.now() + ms;
    return new Promise(function (res) {
      (function chk() {
        if (!NG.pendingOf(sid) || Date.now() > until || Q.hold - Date.now() > 20000) return res();
        setTimeout(chk, 400);
      })();
    });
  }
  function onRecState() {
    var b = $('recbar'), s;
    if (ui.recSid && !Rec.isOn() && Rec.error() && !ui.finishing) {
      // 끄지 않았는데 녹음이 멈춘 경우(마이크 끊김 등): 알리고, 화면을 다시 열 때 한 번 더 시도하게 둔다
      var ls = M.session(ui.recSid); ui.recSid = null;
      if (ls && ls.status === 'live') { ui.recTried[ls.id] = false; toast(Rec.error(), 'warn', 7000); }
    }
    if (b && cur.name === 'lesson') { s = M.session(cur.id); if (s) b.innerHTML = V.recBar(s); }
    var a = $('ai-st');
    if (a && cur.name === 'review') { s = M.session(cur.id); if (s && s.aiState === 'wait') a.innerHTML = V.aiStateHtml(s); }
  }
  async function startRec(s) {
    var m = M.member(s.memberId), sid = s.id;
    if (!m || !m.consent || !m.consent.rec) return false;
    if (AI.left('stt') <= 0) { onRecState(); return false; }
    var ok = await Rec.start({ segSec: Math.max(180, Number(S.set.segSec) || 180), onBlob: function (b) { enqueue(sid, b); }, onState: onRecState });
    if (ok) { ui.recSid = sid; s.rec = true; M.touchSession(s); }
    onRecState();
    return ok;
  }
  // 수업 중에 화면을 다시 열었을 때: 켜 두었던 녹음을 한 번 다시 시도
  function resumeRec(s) {
    if (s.status !== 'live' || !s.rec || Rec.isOn() || ui.recTried[s.id]) return;
    ui.recTried[s.id] = true;
    startRec(s).then(function (ok) { if (!ok) onRecState(); });
  }
  A.recToggle = async function () {
    var s = curSession(); if (!s || s.status !== 'live') return;
    if (Rec.isOn()) { await Rec.stop(); ui.recSid = null; s.rec = false; M.touchSession(s); onRecState(); toast('녹음을 껐습니다.'); }
    else { ui.recTried[s.id] = true; var ok = await startRec(s); if (ok) toast('녹음을 시작했습니다.'); else toast(recFailMsg(), 'warn', 5000); }
  };

  // ---------- 타이머·자동 종료 ----------
  function updateTimer(s) {
    var el = $('tm-el'); if (!el) return;
    var sec = (Date.now() - s.startAt) / 1000, tot = ((s.planMin || 50) + (s.extraMin || 0)) * 60, left = tot - sec;
    el.textContent = U.clock(sec);
    var lf = $('tm-left'); if (lf) lf.textContent = left >= 0 ? '남은 시간 ' + U.clock(left) : '예정 시간 초과 ' + U.clock(-left);
    var bar = $('tm-bar'); if (bar) bar.style.width = Math.min(100, sec / tot * 100).toFixed(1) + '%';
    var card = $('timer-card'); if (card) card.classList.toggle('over', left < 0);
    var wh = $('wake-hint'); if (wh) wh.hidden = !ui.noWake;
  }
  var wake = null;
  function syncWake(want) {
    if (!want) { if (wake) { try { wake.release(); } catch (e) { } wake = null; } return; }
    if (wake || ui.wakeBusy || document.visibilityState !== 'visible') return;
    if (!g.navigator || !navigator.wakeLock) { ui.noWake = true; return; }
    if (ui.wakeFail && Date.now() - ui.wakeFail < 30000) return;
    ui.wakeBusy = true;
    navigator.wakeLock.request('screen').then(function (w) {
      wake = w; ui.wakeBusy = false; ui.noWake = false;
      w.addEventListener('release', function () { if (wake === w) wake = null; });
    }, function () { ui.wakeBusy = false; ui.wakeFail = Date.now(); ui.noWake = true; });
  }
  function tick() {
    if (lockLost) return;
    var live = M.live();
    if (!live) { syncWake(false); return; }
    var le = $('live-el'); if (le) le.textContent = U.clock((Date.now() - live.startAt) / 1000);
    if (cur.name === 'lesson' && cur.id === live.id) updateTimer(live);
    syncWake(true);
    checkAuto(live);
  }
  function checkAuto(s) {
    if (ui.finishing) return;
    var end = M.plannedEnd(s), now = Date.now();
    if (now < end) { if (ui.auto) { ui.auto = null; if (sheetOpen === 'autoend') closeSheet(); } return; }
    if (s.autoEnd === false) {
      if (!ui.overToast[s.id]) { ui.overToast[s.id] = true; toast('수업 시간이 끝났습니다. “수업 종료”를 눌러 주세요.', 'warn', 6000); }
      return;
    }
    // 화면이 꺼져 있다가 한참 뒤에 열린 경우: 예정 종료 시각으로 바로 마무리
    if (!ui.auto && now - end > 60000) { finishLesson(s.id, { auto: true, endAt: end }); return; }
    if (!ui.auto) ui.auto = { sid: s.id, until: now + 10000 };
    var left = Math.ceil((ui.auto.until - now) / 1000);
    if (left <= 0) { ui.auto = null; finishLesson(s.id, { auto: true, endAt: end }); return; }
    if (sheetOpen !== 'autoend') {
      if (sheetOpen === 'memo') {   // 쓰던 메모가 있으면 저장해 두고 종료 안내를 띄운다
        var mt = val('memo-text');
        if (mt) { s.memos = s.memos || []; s.memos.push({ at: Date.now(), text: mt }); M.putSession(s); }
      }
      var m = M.member(s.memberId) || {}, auto = m.consent && m.consent.auto;
      openSheet('autoend', '수업 시간이 끝났습니다', '<p class="count-line"><b id="auto-count">' + left + '</b>초 뒤 자동으로 종료합니다.</p><p class="sub">' +
        (auto ? '종료하면 수업 확인이 자동으로 기록되고 횟수 1회가 차감됩니다.' : '자동 확인 동의가 없는 회원입니다. 종료 후 검토 화면에서 회원 서명을 받거나 트레이너 확인으로 기록하세요.') + '</p>',
        '<button class="btn tonal" data-act="extend">5분 연장</button><button class="btn primary" data-act="endNow">지금 종료</button>', { lock: true });
    }
    var c = $('auto-count'); if (c) c.textContent = left;
  }
  A.extend = function () {
    var s = M.live(); if (!s) return;
    // 예정 종료 시각이 이미 지났으면 지금부터 5분이 되도록 늘린다
    var need = Math.ceil((Date.now() - s.startAt) / 60000) + 5 - (s.planMin || 50);
    s.extraMin = Math.max((s.extraMin || 0) + 5, need);
    ui.auto = null; delete ui.overToast[s.id];
    M.putSession(s); closeSheet(); toast('5분 연장했습니다.');
    if (cur.name === 'lesson') render(true);
  };
  A.endNow = function () { var s = M.live(); if (s) return finishLesson(s.id, { auto: !!ui.auto, endAt: ui.auto ? M.plannedEnd(s) : null }); };
  A.lessonMenu = function () {
    var s = curSession(); if (!s) return;
    openSheet('menu', '수업 메뉴', '<div class="btn-col"><button class="btn tonal" data-act="extend">수업 시간 5분 연장</button>' +
      '<button class="btn tonal" data-act="autoToggle">' + (s.autoEnd !== false ? '이 수업은 자동 종료 끄기' : '이 수업 자동 종료 켜기') + '</button>' +
      '<button class="btn ghost danger" data-act="cancelLesson">수업 취소(기록 삭제)</button></div><p class="hint">수업 취소는 잘못 시작했을 때만 사용하세요. 횟수는 차감되지 않습니다.</p>');
  };
  A.autoToggle = function () { var s = M.live(); if (!s) return; s.autoEnd = s.autoEnd === false; ui.auto = null; M.putSession(s); closeSheet(); toast(s.autoEnd ? '자동 종료를 켰습니다.' : '자동 종료를 껐습니다.'); render(true); };
  A.cancelLesson = function () {
    var s = M.live(); if (!s) return;
    confirmSheet('수업 취소', '이 수업의 기록과 녹음을 지웁니다. 횟수는 차감되지 않습니다.', '수업 취소', async function () {
      ui.finishing = true;
      try { if (Rec.isOn()) await Rec.stop(); } catch (e) { }
      ui.recSid = null; ui.auto = null; dropQueue(s.id);
      await M.deleteSession(s.id);
      ui.finishing = false; syncWake(false);
      toast('수업을 취소했습니다.'); go('#/');
    }, true);
  };
  A.endLesson = function () {
    var s = M.live(); if (!s) return;
    var min = (Date.now() - s.startAt) / 60000, plan = (s.planMin || 50) + (s.extraMin || 0);
    var m = M.member(s.memberId) || {}, auto = !!(m.consent && m.consent.auto);
    if (min < Math.min(10, plan / 2)) {
      openSheet('endshort', '수업을 일찍 종료합니다', '<p class="sub">시작한 지 ' + Math.floor(min) + '분 지났습니다. 어떻게 처리할지 고르세요.</p><div class="btn-col">' +
        '<button class="btn primary" data-act="endGo" data-v="deduct">' + (auto ? '종료하고 수업 확인 기록(1회 차감)' : '종료하고 검토 화면으로') + '</button>' +
        (auto ? '<button class="btn tonal" data-act="endGo" data-v="nodeduct">차감 없이 종료</button>' : '') +
        '<button class="btn tonal" data-act="cancelLesson">수업 취소(기록 삭제)</button><button class="btn ghost" data-act="sheetClose">계속 수업</button></div>');
      return;
    }
    if (plan - min > 2) {
      openSheet('endearly', '수업 종료', '<p class="sub">예정 시간이 ' + Math.ceil(plan - min) + '분 남았습니다. 지금 종료할까요?' + (auto ? ' 종료하면 수업 확인이 기록되고 1회가 차감됩니다.' : '') + '</p>',
        '<button class="btn ghost" data-act="sheetClose">계속 수업</button><button class="btn primary" data-act="endGo" data-v="deduct">지금 종료</button>');
      return;
    }
    return finishLesson(s.id, {});
  };
  A.endGo = function (el) { var s = M.live(); if (s) return finishLesson(s.id, { noDeduct: el.getAttribute('data-v') === 'nodeduct' }); };

  function feelLabel(f) { return f === 'good' ? '좋음' : f === 'ok' ? '보통' : f === 'tired' ? '피곤' : ''; }
  function doneEntries(s) { return (s.entries || []).filter(function (e) { return L.filledSets(e).some(function (x) { return x.done; }); }); }
  function ruleSummary(s) {
    var d = doneEntries(s); if (!d.length) return '';
    var names = d.slice(0, 3).map(function (e) { return e.name; }).join(', ');
    return '오늘은 ' + names + (d.length > 3 ? ' 등 ' + d.length + '가지' : '') + ' 운동을 진행했습니다.';
  }
  // AI 없이도 남는 기본 초안
  function fallbackDraft(s) {
    var m = M.member(s.memberId);
    if (!s.next || !s.next.items || !s.next.items.length) {
      var np = L.nextPlanFromSession(s);
      if (!np.items.length && m && m.nextPlan && m.nextPlan.items && m.nextPlan.items.length) { np = U.clone(m.nextPlan); np.by = 'rule'; }
      np.focus = np.focus || s.planFocus || '';
      s.next = np;
    }
    if (!s.cond) { var a = []; if (s.feel) a.push('컨디션 ' + feelLabel(s.feel) + '.'); if (s.pain && healthOk(m)) a.push(s.pain); s.cond = a.join(' '); }
    if (!s.summary) s.summary = ruleSummary(s);
  }
  async function finishLesson(sid, opt) {
    opt = opt || {};
    var s = M.session(sid); if (!s || s.status !== 'live' || ui.finishing) return;
    ui.finishing = true;
    try {
      var fresh = null;
      try { fresh = await DB.get('sessions', sid); } catch (e) { }
      if (fresh && fresh.status !== 'live') {
        // 다른 창에서 이미 끝낸 수업: 이 창의 옛 내용으로 덮어쓰지 않고 저장된 자료를 다시 읽는다
        ui.auto = null; closeSheet(); M.dropDirty();
        if (Rec.isOn()) { try { await Rec.stop(); } catch (e) { } }
        ui.recSid = null; syncWake(false);
        await M.load(); render(false);
        return;
      }
      closeSheet(); ui.auto = null; M.flush();
      s.endAt = opt.endAt || Date.now(); s.endedBy = opt.auto ? 'auto' : 'manual';
      if (Rec.isOn()) { try { await Rec.stop(); } catch (e) { } }
      ui.recSid = null;
      s.status = 'draft';
      var m = M.member(s.memberId), auto = !opt.noDeduct && m && m.consent && m.consent.auto;
      if (auto) M.confirm(s, 'auto');
      fallbackDraft(s);
      s.aiState = 'wait';
      M.putSession(s);
      syncWake(false);
      go('#/review/' + sid);
      toast(auto ? '수업 확인을 자동으로 기록하고 1회 차감했습니다.' : '수업을 종료했습니다. 수업 확인을 남겨 주세요.', '', 4000);
    } finally { ui.finishing = false; }
    organize(sid);
  }

  // ---------- AI 정리 ----------
  function applyAi(s, r) {
    var ed = s.edited || {};
    // 지난 AI 정리가 넣었고 손대지 않은 운동은 새 결과로 바꾼다
    s.entries = (s.entries || []).filter(function (e) { return !(e.src === 'ai' && !e.touched && e.aiNew); });
    var have = {}; s.entries.forEach(function (e) { have[U.norm(e.name)] = e; });
    r.exercises.forEach(function (e) {
      var k = U.norm(e.name), ex = have[k];
      if (ex) {
        if (!ex.touched && e.sets.length && !L.filledSets(ex).some(function (x) { return x.done; })) { ex.sets = e.sets; ex.src = 'ai'; if (!ex.note && e.note) ex.note = e.note; }
        return;
      }
      if (!e.sets.length) e.sets = [{ w: null, r: null, done: false }];
      e.aiNew = true; s.entries.push(e); have[k] = e;
    });
    ['coaching', 'cond', 'homework', 'summary', 'tnote'].forEach(function (f) { if (r[f] && !(ed[f] && s[f])) s[f] = r[f]; });
    if (r.next && r.next.items.length && !(ed.next && s.next && s.next.items && s.next.items.length)) s.next = L.fillPlanGaps(r.next, L.nextPlanFromSession(s));
    s.uncertain = r.uncertain || [];
  }
  async function organize(sid) {
    var s = M.session(sid); if (!s || ui.orgBusy[sid]) return;
    ui.orgBusy[sid] = true;
    try {
      s.aiState = 'wait'; onRecState();
      await waitPending(sid, 45000);
      s = M.session(sid); if (!s) return;
      var m = M.member(s.memberId) || {}, txt = M.transcript(s), done = doneEntries(s), ho = healthOk(m);
      if (!txt && !done.length && !(s.memos || []).length) { s.aiState = 'empty'; return; }
      if (!AI.available()) { s.aiState = 'fail'; s.aiErr = 'AI 서버 설정을 찾지 못했습니다.'; return; }
      s.aiState = 'run'; M.putSession(s); refreshReview(s);
      var last = M.lastDone(s.memberId, s.id);
      var input = {
        member: { goal: m.goal || '', caution: ho ? (m.caution || '') : '' },
        health_consent: ho,
        lesson: { date: U.ymd(s.startAt), minutes: Math.max(0, Math.round(((s.endAt || Date.now()) - s.startAt) / 60000)), session_no: s.no || null },
        manual_entries: done.map(function (e) { return { name: e.name, unit: e.unit, sets: L.filledSets(e).filter(function (x) { return x.done; }).map(function (x) { return { w: x.w, r: x.r }; }), note: e.note || '' }; }),
        planned_not_done: (s.entries || []).filter(function (e) { return done.indexOf(e) < 0; }).map(function (e) { return e.name; }),
        memos: (s.memos || []).map(function (x) { return x.text; }),
        condition_input: { feel: feelLabel(s.feel), pain: ho ? (s.pain || '') : '' },
        previous_lesson: last ? { date: U.ymd(last.startAt), entries: doneEntries(last).map(function (e) { return e.name + ' ' + L.setsSummary(e, true); }) } : null,
        transcript: txt
      };
      var r = await AI.organize(input);
      s = M.session(sid); if (!s) return;
      applyAi(s, r);
      s.aiState = 'ok'; s.aiAt = Date.now(); s.aiTx = (s.tx || []).length; s.aiErr = '';
    } catch (e) {
      s = M.session(sid); if (s) { s.aiState = 'fail'; s.aiErr = (e && e.message) || 'AI 호출 실패'; }
    } finally {
      delete ui.orgBusy[sid];
      s = M.session(sid);
      if (s) { fallbackDraft(s); syncPlan(s); M.putSession(s); refreshReview(s); }
    }
  }
  function typing() { var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && $('app').contains(a)); }
  // 검토 화면을 새로 그린다. 글을 치는 중이거나 창이 떠 있으면 상태 줄만 바꾸고 나머지는 입력이 끝난 뒤에 그린다.
  function refreshReview(s) {
    if (cur.name !== 'review' || cur.id !== s.id) return;
    if (sheetOpen || typing()) { ui.staleReview = true; var a = $('ai-st'); if (a) a.innerHTML = V.aiStateHtml(s); return; }
    ui.staleReview = false; render(true);
  }
  function flushStale() {
    if (!ui.staleReview || cur.name !== 'review' || sheetOpen || typing()) return;
    ui.staleReview = false; render(true);
  }
  A.reorganize = function () {
    var s = curSession(); if (!s) return;
    if (ui.orgBusy[s.id]) { toast('이미 정리하는 중입니다.'); return; }
    M.flush();
    toast('직접 고친 칸은 그대로 두고, 나머지를 다시 정리합니다.', '', 3500);
    organize(s.id);
  };
  // 중간에 끊긴 정리를 앱을 다시 열 때 이어서
  function recoverAi() {
    S.sessions.forEach(function (s) { if (s.status === 'draft' && (s.aiState === 'wait' || s.aiState === 'run')) organize(s.id); });
  }

  // ---------- 운동 기록 입력 ----------
  function refreshEntries(s) {
    var b = $('entries'); if (b) b.innerHTML = V.entriesHtml(s);
    var c = $('ex-count'); if (c) c.textContent = (s.entries || []).length;
  }
  function setVal(el, k, ev) {
    var s = curSession(); if (!s) return;
    var e = entryOf(s, el.getAttribute('data-e')); if (!e) return;
    var i = +el.getAttribute('data-i'), st = e.sets[i]; if (!st) return;
    var v = U.num(el.value);
    st[k] = v; e.touched = true;
    var row = el.parentNode;
    if (v != null && !st.done) {
      st.done = true;
      if (row) { row.classList.add('done'); var c = row.querySelector('.chk'); if (c) { c.classList.add('on'); c.setAttribute('aria-pressed', 'true'); } }
    }
    if (ev && ev.type === 'change' && v != null) {
      // 아직 하지 않은 아래 세트에 같은 값을 이어 채운다
      for (var j = i + 1; j < e.sets.length; j++) {
        if (e.sets[j].done) continue;
        if (k === 'w' || e.sets[j][k] == null) {
          e.sets[j][k] = v;
          var inp = document.querySelector('input[data-inp="set' + k + '"][data-e="' + e.id + '"][data-i="' + j + '"]'); if (inp) inp.value = U.fnum(v);
        }
      }
    }
    M.touchSession(s);
  }
  I.setw = function (el, ev) { setVal(el, 'w', ev); };
  I.setr = function (el, ev) { setVal(el, 'r', ev); };
  I.enote = function (el) { var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) return; e.note = el.value; e.touched = true; M.touchSession(s); };
  I.sfield = function (el) {
    var s = curSession(); if (!s) return;
    var f = el.getAttribute('data-f'); s[f] = el.value; s.edited = s.edited || {}; s.edited[f] = true; M.touchSession(s);
  };
  A.setDone = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) return;
    var st = e.sets[+el.getAttribute('data-i')]; if (!st) return;
    st.done = !st.done; e.touched = true;
    el.classList.toggle('on', st.done); el.setAttribute('aria-pressed', st.done ? 'true' : 'false');
    if (el.parentNode) el.parentNode.classList.toggle('done', st.done);
    M.touchSession(s);
  };
  A.addSet = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) return;
    var lastSet = e.sets[e.sets.length - 1] || { w: null, r: null };
    e.sets.push({ w: lastSet.w, r: lastSet.r, done: false }); e.touched = true;
    M.putSession(s); refreshEntries(s);
  };
  A.delSet = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e || e.sets.length < 2) return;
    e.sets.pop(); e.touched = true; M.putSession(s); refreshEntries(s);
  };
  A.delEntry = function (el) {
    var s = curSession(), id = el.getAttribute('data-e'), e = s && entryOf(s, id); if (!e) return;
    confirmSheet('운동 삭제', e.name + ' 기록을 이 수업에서 뺍니다.', '삭제', function () {
      s.entries = s.entries.filter(function (x) { return x.id !== id; }); M.putSession(s); refreshEntries(s);
    }, true);
  };
  A.feel = function (el) {
    var s = curSession(); if (!s) return;
    var v = el.getAttribute('data-v'); s.feel = s.feel === v ? '' : v; M.touchSession(s);
    var bs = el.parentNode.querySelectorAll('.chip'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-v') === s.feel);
  };
  A.memo = function () {
    openSheet('memo', '메모 남기기', '<label class="fld"><span>메모</span><textarea id="memo-text" rows="3" placeholder="예: 스쿼트 때 오른쪽 무릎이 안쪽으로 모임. 다음엔 밴드 걸고 진행."></textarea></label><p class="hint">시각과 함께 저장되고, AI가 일지를 정리할 때 참고합니다. 회원 리포트에는 그대로 나가지 않습니다.</p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="memoSave">저장</button>');
    var t = $('memo-text'); if (t) t.focus();
  };
  A.memoSave = function () {
    var s = curSession(), t = val('memo-text'); if (!s) return;
    if (!t) { toast('메모 내용을 입력하세요.', 'warn'); return; }
    s.memos = s.memos || []; s.memos.push({ at: Date.now(), text: t }); M.putSession(s);
    closeSheet(); var b = $('memos'); if (b) b.innerHTML = V.memosHtml(s); else render(true);
    toast('메모를 저장했습니다.');
  };
  A.delMemo = function (el) {
    var s = curSession(); if (!s || !s.memos) return;
    s.memos.splice(+el.getAttribute('data-i'), 1); M.putSession(s);
    if (cur.name === 'lesson') { var b = $('memos'); if (b) b.innerHTML = V.memosHtml(s); } else render(true);
  };

  // 운동 고르기
  function lastEntry(mid, name, exceptSid) {
    var k = U.norm(name), list = M.sessionsOf(mid);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === exceptSid || list[i].status === 'live') continue;
      for (var j = 0; j < (list[i].entries || []).length; j++) if (U.norm(list[i].entries[j].name) === k && L.filledSets(list[i].entries[j]).some(function (x) { return x.done; })) return list[i].entries[j];
    }
    return null;
  }
  function recentNames(mid, exceptSid) {
    var out = [], seen = {}, list = M.sessionsOf(mid);
    for (var i = 0; i < list.length && out.length < 8; i++) {
      if (list[i].id === exceptSid) continue;
      (list[i].entries || []).forEach(function (e) { var k = U.norm(e.name); if (!seen[k] && out.length < 8) { seen[k] = 1; out.push(e); } });
    }
    return out;
  }
  function exListHtml() {
    var q = (ui.exq || '').trim(), list = L.searchExercise(q, ui.expart, 50), html = '', s = curSession();
    if (q && !list.some(function (x) { return x.k === U.norm(q); })) html += '<button class="row" data-act="exCustom"><span class="row-main"><span class="row-t">“' + esc(q) + '” 직접 추가</span><span class="row-s">목록에 없는 운동을 이 이름으로 추가합니다.</span></span></button>';
    if (!q && !ui.expart && s) {
      var have = {}; (s.entries || []).forEach(function (e) { have[U.norm(e.name)] = 1; });
      recentNames(s.memberId, s.id).forEach(function (e) {
        if (ui.exTarget === 'session' && have[U.norm(e.name)]) return;
        html += '<button class="row" data-act="exRecent" data-n="' + esc(e.name) + '"><span class="row-main"><span class="row-t">' + esc(e.name) + '<span class="tag">최근에 한 운동</span></span></span><span class="row-r">' + esc(e.part || '기타') + '</span></button>';
      });
    }
    html += list.map(function (x) { return '<button class="row" data-act="exPick" data-i="' + x.i + '"><span class="row-main"><span class="row-t">' + esc(x.n) + '</span></span><span class="row-r">' + esc(x.p) + '</span></button>'; }).join('');
    return html || '<p class="empty">찾는 운동이 없습니다. 이름을 입력하면 직접 추가할 수 있습니다.</p>';
  }
  function partChips() {
    return '<button class="chip' + (!ui.expart ? ' on' : '') + '" data-act="expart" data-v="">전체</button>' + L.PARTS.filter(function (p) { return p !== '기타'; }).map(function (p) { return '<button class="chip' + (ui.expart === p ? ' on' : '') + '" data-act="expart" data-v="' + p + '">' + p + '</button>'; }).join('');
  }
  function openEx(target) {
    ui.exTarget = target; ui.exq = ''; ui.expart = '';
    openSheet('ex', target === 'plan' ? '다음 수업 계획에 운동 추가' : '운동 추가', '<label class="fld"><span>운동 검색</span><input type="search" data-inp="exq" placeholder="이름 또는 초성 (예: ㅅㅋㅌ)" autocomplete="off"></label><div class="chips scroll" id="exparts">' + partChips() + '</div><div class="rows" id="exlist">' + exListHtml() + '</div>', '', { full: true });
  }
  A.addEx = function () { if (curSession()) openEx('session'); };
  A.padd = function () { if (curSession()) openEx('plan'); };
  I.exq = function (el) { ui.exq = el.value; var b = $('exlist'); if (b) b.innerHTML = exListHtml(); };
  A.expart = function (el) { ui.expart = el.getAttribute('data-v'); var p = $('exparts'); if (p) p.innerHTML = partChips(); var b = $('exlist'); if (b) b.innerHTML = exListHtml(); };
  A.exPick = function (el) { var x = L.exList()[+el.getAttribute('data-i')]; if (x) addExercise(x.n, x.p, x.u, x.ds, x.dr); };
  A.exRecent = function (el) { var n = el.getAttribute('data-n'), x = L.matchExercise(n); if (x && U.norm(x.n) === U.norm(n)) addExercise(x.n, x.p, x.u, x.ds, x.dr); else addExercise(n, '기타', 'rep', 3, 10); };
  A.exCustom = function () { var q = (ui.exq || '').trim(); if (q) addExercise(q.slice(0, 40), '기타', 'rep', 3, 10); };
  function addExercise(name, part, unit, ds, dr) {
    var s = curSession(); if (!s) return;
    var prev = lastEntry(s.memberId, name, s.id), sets = [], i;
    if (prev) { part = prev.part || part; unit = prev.unit || unit; }
    if (ui.exTarget === 'plan') {
      s.next = s.next || { focus: '', items: [], by: 'rule' };
      var pw = null, pr = dr, pn = ds;
      if (prev) { var fs = L.filledSets(prev).filter(function (x) { return x.done; }); pn = fs.length || ds; pr = fs.length ? fs[fs.length - 1].r : dr; fs.forEach(function (x) { if (x.w != null && (pw == null || x.w > pw)) pw = x.w; }); }
      s.next.items.push({ name: name, part: part, unit: unit, sets: pn, reps: pr, w: pw, note: prev ? '지난번 기록 기준' : '' });
      planEdited(s); closeSheet(); refreshPlan(s); toast(name + ' 추가');
      return;
    }
    if ((s.entries || []).some(function (e) { return U.norm(e.name) === U.norm(name); })) { closeSheet(); toast('이미 오늘 운동에 있습니다.', 'warn'); return; }
    if (prev) L.filledSets(prev).filter(function (x) { return x.done; }).forEach(function (x) { sets.push({ w: x.w, r: x.r, done: false }); });
    if (!sets.length) for (i = 0; i < (ds || 3); i++) sets.push({ w: null, r: dr || null, done: false });
    var e = { id: U.uid('e'), name: name, part: part, unit: unit || 'rep', sets: sets, note: '', src: 'manual' };
    s.entries = s.entries || []; s.entries.push(e);
    M.putSession(s); closeSheet(); refreshEntries(s);
    toast(name + ' 추가' + (prev ? ' · 지난번 기록을 불러왔습니다' : ''));
    var node = document.querySelector('.ex[data-e="' + e.id + '"]'); if (node && node.scrollIntoView) { try { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }
  }

  // 말로 기록
  function voiceHtml() {
    var v = ui.voice, h = '<p class="sub">운동 이름, 무게, 횟수, 세트 순서로 말합니다. 예: “벤치프레스 60킬로 10회 3세트”</p>';
    if (v.phase === 'stt') h += '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중입니다.</span></div>';
    else h += '<button class="mic-btn' + (v.phase === 'rec' ? ' on' : '') + '" data-act="voiceMic">' + V.IC.mic + '<span>' + (v.phase === 'rec' ? '말하는 중 · 다 말했으면 누르세요' : '눌러서 말하기') + '</span></button>';
    if (v.err) h += '<p class="rec-err">' + esc(v.err) + '</p>';
    h += '<label class="fld"><span>' + (v.phase === 'result' ? '받아쓴 글 (고친 뒤 다시 읽을 수 있습니다)' : '말 대신 글로 입력') + '</span><textarea id="voice-text" rows="2" placeholder="예: 스쿼트 60킬로 10회 3세트 하고 플랭크 40초 3세트">' + esc(v.text) + '</textarea></label>' +
      '<button class="btn tonal wide" data-act="voiceParse">글 읽기</button>';
    if (v.phase === 'result') {
      h += '<h3 class="sheet-sub">읽은 결과</h3>';
      if (!v.items.length) h += '<p class="empty">운동 기록을 찾지 못했습니다. “운동 이름 + 무게 + 횟수 + 세트” 순서로 다시 말하거나 글을 고쳐 주세요.</p>';
      else h += '<div class="rows">' + v.items.map(function (it, i) {
        return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(it.name) + (it.known ? '' : '<span class="tag ai">목록에 없는 이름</span>') + '</span><span class="row-s">' + esc(L.setsSummary(it)) + '</span></span><button class="link danger" data-act="voiceDel" data-i="' + i + '">빼기</button></div>';
      }).join('') + '</div><button class="btn primary big wide" data-act="voiceAdd">운동 ' + v.items.length + '개를 기록에 추가</button>';
    }
    return h;
  }
  function voiceRefresh() { var b = $('sheet-b'); if (b && sheetOpen === 'voice' && ui.voice) b.innerHTML = voiceHtml(); }
  A.voice = function () {
    if (!curSession()) return;
    openSheet('voice', '말로 기록', '');
    ui.voice = { phase: 'idle', text: '', items: [], err: '' };
    voiceRefresh();
  };
  A.voiceMic = async function () {
    var v = ui.voice; if (!v) return;
    if ($('voice-text')) v.text = $('voice-text').value;
    if (v.phase === 'rec') {
      clearTimeout(ui.clipT);
      v.phase = 'stt'; voiceRefresh();
      var blob = await Rec.clipStop();
      if (ui.voice !== v) return;
      if (!blob) { v.phase = 'idle'; v.err = '소리가 녹음되지 않았습니다. 다시 눌러 말해 주세요.'; voiceRefresh(); return; }
      try {
        var t = cleanTx(await AI.stt(blob));
        if (ui.voice !== v) return;
        if (!t) { v.phase = 'idle'; v.err = '받아쓴 글이 없습니다. 조금 더 크게, 폰 가까이에서 말해 주세요.'; }
        else { v.text = t; v.items = L.parseVoice(t); v.phase = 'result'; v.err = ''; }
      } catch (e) { if (ui.voice !== v) return; v.phase = 'idle'; v.err = '받아쓰기 실패: ' + ((e && e.message) || e) + ' 아래 칸에 글로 입력할 수 있습니다.'; }
      voiceRefresh();
      return;
    }
    if (v.phase === 'stt') return;
    v.err = '';
    try {
      await Rec.clipStart(); v.phase = 'rec';
      clearTimeout(ui.clipT); ui.clipT = setTimeout(function () { if (ui.voice === v && v.phase === 'rec') A.voiceMic(); }, 30000);
    } catch (e) { v.err = (e && e.message) || '녹음을 시작하지 못했습니다.'; }
    voiceRefresh();
  };
  A.voiceParse = function () {
    var v = ui.voice; if (!v || v.phase === 'rec' || v.phase === 'stt') return;
    v.text = $('voice-text') ? $('voice-text').value : v.text;
    if (!v.text.trim()) { toast('글을 입력하세요.', 'warn'); return; }
    v.items = L.parseVoice(v.text); v.phase = 'result'; v.err = ''; voiceRefresh();
  };
  A.voiceDel = function (el) { var v = ui.voice; if (!v) return; if ($('voice-text')) v.text = $('voice-text').value; v.items.splice(+el.getAttribute('data-i'), 1); voiceRefresh(); };
  A.voiceAdd = function () {
    var v = ui.voice, s = curSession(); if (!v || !s || !v.items.length) return;
    var n = v.items.length;
    v.items.forEach(function (it) {
      var k = U.norm(it.name), ex = null;
      (s.entries || []).forEach(function (e) { if (!ex && U.norm(e.name) === k) ex = e; });
      if (!ex) { s.entries.push({ id: U.uid('e'), name: it.name, part: it.part, unit: it.unit, sets: it.sets.map(function (x) { return { w: x.w, r: x.r, done: true }; }), note: '', src: 'voice', touched: true }); return; }
      it.sets.forEach(function (ns) {
        var slot = null;
        for (var i = 0; i < ex.sets.length; i++) if (!ex.sets[i].done) { slot = ex.sets[i]; break; }
        if (slot) { if (ns.w != null) slot.w = ns.w; if (ns.r != null) slot.r = ns.r; slot.done = true; }
        else ex.sets.push({ w: ns.w, r: ns.r, done: true });
      });
      ex.touched = true;
    });
    M.putSession(s); closeSheet(); refreshEntries(s);
    toast('운동 ' + n + '개를 기록했습니다.');
  };

  // ---------- 일지 검토 ----------
  function planEdited(s) { s.edited = s.edited || {}; s.edited.next = true; syncPlan(s); M.touchSession(s); }
  // 확정한 최근 일지의 계획을 고치면 회원의 다음 수업 계획도 같이 바뀐다
  function syncPlan(s) {
    if (s.status !== 'done') return;
    var m = M.member(s.memberId);
    if (m && m.nextPlan && m.nextPlan.from === s.id) { m.nextPlan = U.clone(s.next) || null; if (m.nextPlan) m.nextPlan.from = s.id; M.putMember(m); }
  }
  function refreshPlan(s) { var b = $('plan-edit'); if (b) b.innerHTML = V.planEditHtml(s); }
  I.pfocus = function (el) { var s = curSession(); if (!s) return; s.next = s.next || { focus: '', items: [], by: 'rule' }; s.next.focus = el.value; planEdited(s); };
  I.pitem = function (el) {
    var s = curSession(); if (!s || !s.next) return;
    var it = s.next.items[+el.getAttribute('data-i')], k = el.getAttribute('data-k'); if (!it) return;
    if (k === 'name') { it.name = el.value; var x = L.matchExercise(el.value); if (x && U.norm(x.n) === U.norm(el.value)) { it.part = x.p; it.unit = x.u; } }
    else if (k === 'sets') it.sets = Math.max(1, Math.min(12, parseInt(el.value, 10) || 1));
    else it[k] = U.num(el.value);
    planEdited(s);
  };
  A.pdel = function (el) { var s = curSession(); if (!s || !s.next) return; s.next.items.splice(+el.getAttribute('data-i'), 1); planEdited(s); refreshPlan(s); };
  A.prule = function () {
    var s = curSession(); if (!s) return;
    M.flush();
    var np = L.nextPlanFromSession(s);
    if (!np.items.length) { toast('오늘 기록한 운동이 없어 계획을 만들 수 없습니다.', 'warn'); return; }
    np.focus = (s.next && s.next.focus) || s.planFocus || '';
    s.next = np; planEdited(s); refreshPlan(s); toast('오늘 기록 기준으로 다시 만들었습니다.');
  };
  A.confirmTrainer = function () {
    var s = curSession(); if (!s || s.confirm) return;
    confirmSheet('트레이너 확인으로 기록', '회원 서명 없이 트레이너 확인으로 남기고 횟수 1회를 차감합니다.', '기록', function () { M.confirm(s, 'trainer'); toast('트레이너 확인으로 기록하고 1회 차감했습니다.'); render(true); });
  };
  A.confirmSign = function () {
    var s = curSession(); if (!s || s.confirm) return;
    var m = M.member(s.memberId) || { name: '' };
    openSheet('sign', '회원 서명', '<p class="sub">' + esc(m.name) + ' 회원 본인이 서명해 주세요. ' + U.mdw(s.startAt) + ' ' + U.hm(s.startAt) + '–' + U.hm(s.endAt || Date.now()) + ' 수업 1회를 확인합니다.</p><div class="sign-wrap"><canvas id="sign2" class="sign" aria-label="서명 칸"></canvas><span class="sign-ph">여기에 서명</span></div>',
      '<button class="btn ghost" data-act="signClear">지우기</button><button class="btn primary" data-act="signSave">서명 저장</button>');
    initSign($('sign2'));
  };
  A.signSave = function () {
    var s = curSession(), c = $('sign2'); if (!s) return;
    if (!c || !c._ink) { toast('서명 칸에 서명해 주세요.', 'warn'); return; }
    var sig = ''; try { sig = c.toDataURL('image/png'); } catch (e) { }
    M.confirm(s, 'sign', sig); closeSheet(); toast('회원 서명으로 수업 확인을 기록하고 1회 차감했습니다.', '', 3500); render(true);
  };
  A.unconfirm = function () {
    var s = curSession(); if (!s || !s.confirm) return;
    confirmSheet('확인 취소', '수업 확인 기록을 지우고 차감한 1회를 되돌립니다.', '확인 취소', function () { M.unconfirm(s); toast('확인을 취소하고 1회를 되돌렸습니다.'); render(true); }, true);
  };
  function doFinalize(s) {
    M.flush();
    s.entries = (s.entries || []).filter(function (e) { return L.filledSets(e).length; });
    fallbackDraft(s);
    s.status = 'done'; s.doneAt = Date.now();
    var m = M.member(s.memberId);
    if (m && s.next && s.next.items && s.next.items.length) { m.nextPlan = U.clone(s.next); m.nextPlan.from = s.id; M.putMember(m); }
    M.putSession(s);
    toast('일지를 확정했습니다. 다음 수업 계획을 회원에게 저장했습니다.', '', 3500);
    render(true);
  }
  A.finalize = function () {
    var s = curSession(); if (!s || s.status !== 'draft') return;
    if (!s.confirm) {
      openSheet('needconfirm', '수업 확인이 아직 없습니다', '<p class="sub">수업 확인 없이 확정하면 횟수가 차감되지 않습니다. 어떻게 할지 고르세요.</p><div class="btn-col"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn tonal" data-act="confirmTrainer">트레이너 확인으로 기록</button><button class="btn ghost" data-act="finalizeGo">확인 없이 확정</button></div>');
      return;
    }
    doFinalize(s);
  };
  A.finalizeGo = function () { var s = curSession(); closeSheet(); if (s && s.status === 'draft') doFinalize(s); };
  A.delSession = function () {
    var s = curSession(); if (!s) return;
    confirmSheet('수업 기록 삭제', '이 수업의 일지를 지웁니다. 이 수업으로 차감한 횟수도 되돌립니다. 되돌릴 수 없습니다.', '삭제', function () {
      dropQueue(s.id);
      var m = M.member(s.memberId);
      if (m && m.nextPlan && m.nextPlan.from === s.id) { delete m.nextPlan.from; M.putMember(m); }
      return M.deleteSession(s.id).then(function () { toast('삭제했습니다.'); go('#/log'); });
    }, true);
  };

  // ---------- 리포트 ----------
  async function reportUrl(payload) {
    var p = await U.packReport(payload);
    return new URL('report.html', location.href.split('#')[0]).href + '#' + p;
  }
  async function shareUrl(url, text) {
    if (g.navigator && navigator.share) {
      try { await navigator.share({ title: '내셔널짐 수업 리포트', text: text, url: url }); return true; }
      catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    try { await navigator.clipboard.writeText(text + '\n' + url); toast('링크를 복사했습니다. 카카오톡 대화창에 붙여 넣으세요.', '', 4500); return true; } catch (e) { }
    openSheet('link', '리포트 링크', '<p class="sub">아래 글을 길게 눌러 모두 복사한 뒤 카카오톡에 붙여 넣으세요.</p><textarea readonly rows="6" id="link-ta">' + esc(text + '\n' + url) + '</textarea>');
    var ta = $('link-ta'); if (ta) { try { ta.focus(); ta.select(); } catch (e) { } }
    return true;
  }
  function previewSheet(url, shareAct, id) {
    openSheet('preview', '리포트 미리보기', '<p class="sub">회원이 링크를 열면 보는 화면입니다.</p><iframe class="rp-frame" title="리포트 미리보기" src="' + esc(url) + '"></iframe>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button><button class="btn primary" data-act="' + shareAct + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '>회원에게 보내기</button>', { full: true });
  }
  A.preview = async function () { var s = curSession(); if (!s) return; M.flush(); previewSheet(await reportUrl(M.reportPayload(s)), 'share'); };
  A.share = async function () {
    var s = curSession(); if (!s) return; M.flush();
    var m = M.member(s.memberId) || { name: '' };
    var url = await reportUrl(M.reportPayload(s));
    if (sheetOpen === 'preview') closeSheet();
    var ok = await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님, ' + U.mdw(s.startAt) + ' 수업 리포트입니다.');
    if (ok) { s.sharedAt = Date.now(); M.putSession(s); }
  };
  function periodText(m) { var t = $('period-text'); return t ? t.value.trim() : ((m.period && m.period.text) || ''); }
  A.weeks = function (el) { ui.weeks = +el.getAttribute('data-v') || 4; render(true); };
  A.periodAi = async function () {
    var m = M.member(cur.id); if (!m || ui.periodBusy) return;
    var weeks = ui.weeks, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(m.id), healthOk(m) ? M.inbodyOf(m.id) : [], from, to);
    if (!st.count) { toast('이 기간에 수업 기록이 없습니다.', 'warn'); return; }
    ui.periodBusy = true; render(true);
    try {
      var pick = function (r) { return r ? { date: r.date, weight: r.weight, muscle: r.smm, fat_pct: r.fatPct } : null; };
      var t = await AI.periodSummary({ goal: m.goal || '', weeks: weeks, lessons: st.count, minutes: st.minutes, total_volume_kg: st.volume, sets_by_part: st.partSets,
        top_exercises: st.exercises.map(function (x) { return { name: x.name, times: x.n, first_weight: x.first, last_weight: x.last }; }), inbody_first: pick(st.inbodyFirst), inbody_last: pick(st.inbodyLast) });
      m.period = { text: t, at: Date.now() }; M.putMember(m); toast('총평 초안을 썼습니다. 읽어 보고 고치세요.');
    } catch (e) { toast('총평 작성 실패: ' + ((e && e.message) || e), 'warn', 5000); }
    ui.periodBusy = false;
    if (cur.name === 'period' && cur.id === m.id) render(true);
  };
  A.periodPreview = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!m) return; previewSheet(await reportUrl(M.periodPayload(m.id, ui.weeks, periodText(m))), 'periodShare', m.id); };
  A.periodShare = async function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m) return;
    var url = await reportUrl(M.periodPayload(m.id, ui.weeks, periodText(m)));
    if (sheetOpen === 'preview') closeSheet();
    await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님, 최근 ' + ui.weeks + '주 운동 리포트입니다.');
  };

  // ---------- 기록·설정 ----------
  A.logf = function (el) { ui.logf = el.getAttribute('data-v'); render(false); };
  I.set = function (el) {
    var k = el.getAttribute('data-k');
    S.set[k] = k === 'lessonMin' ? Math.max(1, Math.min(180, parseInt(el.value, 10) || 50)) : el.value.trim();
    M.saveSet();
  };
  A.setToggle = function (el) { var k = el.getAttribute('data-k'); S.set[k] = S.set[k] === false; M.saveSet(); render(true); };
  A.segSec = function (el) { S.set.segSec = Math.max(180, +el.getAttribute('data-v') || 180); M.saveSet(); render(true); };
  A.connCheck = async function () {
    if (ui.conn.busy) return;
    ui.conn = { stt: null, ai: null, busy: true }; if (cur.name === 'settings') render(true);
    var stt = await AI.checkStt(), ai = await AI.checkAi();
    ui.conn = { stt: stt, ai: ai, busy: false };
    if (cur.name === 'settings') render(true);
  };
  A.exportData = async function () {
    M.flush();
    var dump = await DB.exportAll();
    var blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = 'pt-수업일지-백업-' + U.ymd(Date.now()) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    toast('백업 파일을 내려받았습니다. 서명과 회원 자료가 들어 있으니 안전한 곳에 보관하세요.', '', 5000);
  };
  A.importData = function () {
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    var f = $('imp-file'); if (f) { f.value = ''; f.click(); }
  };
  function importFile(el) {
    var file = el.files && el.files[0]; if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      var dump = null; try { dump = JSON.parse(String(rd.result)); } catch (e) { }
      if (!dump || dump.app !== 'ngpt' || !dump.data) { toast('이 앱의 백업 파일이 아닙니다.', 'warn', 4000); return; }
      var n = (dump.data.members || []).length, k = (dump.data.sessions || []).length;
      confirmSheet('백업 가져오기', '지금 이 기기의 자료를 모두 지우고 백업 파일(회원 ' + n + '명, 수업 ' + k + '건, ' + String(dump.at || '').slice(0, 10) + ' 저장)의 자료로 바꿉니다.', '가져오기', async function () {
        await DB.importAll(dump); await M.load(); toast('백업을 가져왔습니다.'); render(false);
      }, true);
    };
    rd.readAsText(file);
  }
  A.sampleRemove = function () { confirmSheet('샘플 회원 지우기', '샘플 회원 2명과 그 수업 기록을 지웁니다. 직접 추가한 회원은 그대로 둡니다.', '지우기', async function () {
    var live = M.live(); if (live && (M.member(live.memberId) || {}).sample) { toast('샘플 회원의 수업이 진행 중입니다. 먼저 종료하세요.', 'warn'); return; }
    await M.removeSample(); toast('샘플을 지웠습니다.'); render(true);
  }, true); };
  A.sampleLoad = async function () { await M.loadSample(); toast('샘플 회원을 불러왔습니다.'); render(true); };
  A.updateCheck = async function () {
    if (M.live()) { toast('수업 중에는 새 버전을 받지 않습니다. 수업을 마친 뒤 눌러 주세요.', 'warn', 4000); return; }
    toast('새 버전을 확인합니다.');
    try { if (ui.swReg) await ui.swReg.update(); } catch (e) { }
    setTimeout(function () { location.reload(); }, 800);
  };

  // ---------- 입력·누름 연결 ----------
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    var f = A[el.getAttribute('data-act')]; if (!f) return;
    if (el.tagName !== 'A') ev.preventDefault();
    try { var p = f(el, ev); if (p && p.catch) p.catch(fail); } catch (e) { fail(e); }
  });
  var perT = null;
  function onInp(ev) {
    var el = ev.target; if (!el || !el.getAttribute) return;
    if (el.tagName === 'TEXTAREA' && ev.type === 'input') fitArea(el);
    var k = el.getAttribute('data-inp');
    if (k && I[k]) { try { I[k](el, ev); } catch (e) { fail(e); } return; }
    if (el.id === 'period-text') {
      var m = M.member(cur.id); if (!m) return;
      m.period = { text: el.value, at: Date.now() };
      clearTimeout(perT); perT = setTimeout(function () { M.putMember(m); }, 600);
    } else if (el.id === 'imp-file' && ev.type === 'change') importFile(el);
  }
  document.addEventListener('input', onInp);
  document.addEventListener('change', onInp);
  document.addEventListener('focusout', function () { if (ui.staleReview) setTimeout(flushStale, 200); });
  g.addEventListener('hashchange', function () { M.flush(); closeSheet(); ui.staleReview = false; render(false); });
  document.addEventListener('visibilitychange', function () {
    if (lockLost) return;
    if (document.visibilityState === 'visible') {
      Rec.heal(); tick(); pump(); flushStale();
      var lv = M.live(); if (lv) resumeRec(lv);
    }
    else M.flush();
  });
  g.addEventListener('pagehide', function () { M.flush(); });
  // 인터넷이 다시 연결되면 통신 실패로 기다리던 것만 바로 다시 보낸다. 서버가 거절해서 기다리는 중(한도 초과·인증 실패 등)이면 그 대기를 지킨다.
  g.addEventListener('online', function () { if (!Q.srv) Q.hold = Math.min(Q.hold, Date.now()); pump(); });

  function persist() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (v) { ui.persisted = !!v; }, function () { }); } catch (e) { }
  }
  function registerSW() {
    try {
      if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
      navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) { ui.swReg = reg; }, function () { });
    } catch (e) { }
  }

  // ---------- 한 창에서만 쓰기 ----------
  // 같은 기기에서 창 두 개(브라우저 탭 + 홈 화면 앱)가 같은 자료를 동시에 고치면 차감이 두 번 되거나 기록이 덮일 수 있다.
  var lockLost = false, tickT = null;
  function lockNotice(taken) {
    lockLost = true;
    try { if (tickT) clearInterval(tickT); } catch (e) { }
    try { if (Rec.isOn()) Rec.stop(); } catch (e) { }
    try { syncWake(false); } catch (e) { }
    try { DB.freeze(); } catch (e) { }
    sheetOpen = null; try { $('sheet-root').innerHTML = ''; } catch (e) { }
    document.body.className = 'no-tabs';
    $('app').innerHTML = '<main class="page"><section class="card warn-card"><h2>' + (taken ? '다른 창에서 이어서 쓰고 있습니다' : '다른 창에서 이미 열려 있습니다') + '</h2>' +
      '<p>기록이 겹치지 않도록 PT 수업일지는 한 창에서만 쓸 수 있습니다. 이 창에서 쓰려면 아래 버튼을 누르세요. 다른 창은 자동으로 멈춥니다.</p>' +
      '<div class="btn-col" style="margin-top:12px"><button class="btn primary" data-act="takeOver">이 창에서 쓰기</button></div></section></main>';
  }
  A.takeOver = function () { try { g.sessionStorage.setItem('ngpt_steal', '1'); } catch (e) { } location.reload(); };
  function holdLock() {
    var nav = g.navigator;
    if (!nav || !nav.locks || !nav.locks.request) return Promise.resolve(true);
    var steal = false;
    try { steal = g.sessionStorage.getItem('ngpt_steal') === '1'; g.sessionStorage.removeItem('ngpt_steal'); } catch (e) { }
    function once(opt) {
      return new Promise(function (res) {
        var held = false, done = false;
        function fin(v) { if (!done) { done = true; res(v); } }
        try {
          nav.locks.request('ngpt-main', opt, function (lock) {
            if (!lock) { fin(false); return; }
            held = true; fin(true);
            return new Promise(function () { });   // 창을 닫을 때까지 잡고 있는다
          }).catch(function () { if (held) { try { M.flush(); } catch (e) { } lockNotice(true); } else fin(true); });
        } catch (e) { fin(true); }
        setTimeout(function () { fin(true); }, 3000);
      });
    }
    if (steal) return once({ steal: true });
    // 새로 고침 직후에는 앞 화면이 잡고 있던 자리가 아직 안 풀렸을 수 있어 몇 번 다시 본다
    return (async function () {
      for (var i = 0; i < 6; i++) {
        if (await once({ ifAvailable: true })) return true;
        await new Promise(function (r) { setTimeout(r, 300); });
      }
      return false;
    })();
  }

  async function boot() {
    var mine = await holdLock();
    if (!mine) { lockNotice(false); return; }
    if (g.visualViewport) { try { g.visualViewport.addEventListener('resize', syncKb); g.visualViewport.addEventListener('scroll', syncKb); } catch (e) { } }
    try { await M.load(); }
    catch (e) { $('app').innerHTML = '<main class="page"><section class="card warn-card"><h2>앱을 열지 못했습니다</h2><p>저장소를 읽지 못했습니다. 브라우저를 완전히 닫았다가 다시 열어 주세요.</p></section></main>'; return; }
    ui.inapp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test((g.navigator && navigator.userAgent) || '');
    try { await AI.loadBudget(); } catch (e) { }
    await loadQueue();
    render(false);
    recoverAi();
    tickT = setInterval(tick, 1000); tick();
    registerSW();
    if (S.set.onboarded) persist();
  }
  NG.boot = boot; NG._flushStale = flushStale;
  NG._t = { Q: Q, pump: pump, enqueue: enqueue, trimQueue: trimQueue, AUDIO_MAX: AUDIO_MAX, SEND_GAP: SEND_GAP, finishLesson: finishLesson, organize: organize, tick: tick, cleanTx: cleanTx };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
