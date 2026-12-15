/* 내셔널짐 PT 수업일지 — 화면 그리기(HTML 문자열을 만든다. 동작은 app.js) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, S = NG.S, M = NG.M;
  var esc = U.esc;
  var ui = NG.ui = { q: '', exq: '', expart: '', logf: 'all', weeks: 4, obBranch: '피티샵', consent: null, conn: { stt: null, ai: null, busy: false }, voice: null, exTarget: 'session' };
  var V = NG.V = {};

  function svg(d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var IC = V.IC = {
    today: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    members: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.6.2 4.2 1.9 4.6 4.5"/>'),
    log: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>')
  };

  // ---------- 공통 조각 ----------
  V.statusOf = function (s) {
    if (s.status === 'live') return ['live', '진행 중'];
    if (s.status === 'draft') return ['warn', '검토 필요'];
    return ['ok', '확정'];
  };
  function legend(items) {
    return '<div class="legend" aria-label="표시 범례">' + items.map(function (it) { return '<span><i class="dot ' + it[0] + '"></i>' + it[1] + '</span>'; }).join('') + '</div>';
  }
  function badge(m) { return m && m.sample ? '<span class="tag sample">샘플</span>' : ''; }
  function tabs(active) {
    var items = [['home', '#/', '오늘', IC.today], ['members', '#/members', '회원', IC.members], ['log', '#/log', '기록', IC.log], ['settings', '#/settings', '설정', IC.settings]];
    return '<nav class="tabs" aria-label="주 메뉴">' + items.map(function (t) {
      return '<a href="' + t[1] + '" class="tab' + (active === t[0] ? ' on' : '') + '"' + (active === t[0] ? ' aria-current="page"' : '') + '>' + t[3] + '<span>' + t[2] + '</span></a>';
    }).join('') + '</nav>';
  }
  function topMain(right) {
    return '<header class="top"><div class="brand"><span class="brand-en">NATIONAL GYM</span><span class="brand-ko">PT 수업일지</span></div>' + (right || '') + '</header>';
  }
  function topSub(title, backHref, right, sub) {
    return '<header class="top top-sub"><a class="icon-btn" href="' + backHref + '" aria-label="뒤로">' + IC.back + '</a><div class="top-title"><span class="tt-main">' + title + '</span>' + (sub ? '<span class="tt-sub">' + sub + '</span>' : '') + '</div>' + (right || '') + '</header>';
  }
  function durMin(s) { return s.endAt ? Math.max(0, Math.round((s.endAt - s.startAt) / 60000)) : 0; }
  function countText(s) {
    if (s.tot && s.no) return s.tot + '회 중 ' + s.no + '회차';
    if (s.no) return s.no + '회차';
    return '';
  }
  function confirmDetail(s) {
    var c = s.confirm; if (!c) return '';
    var t = U.mdw(s.startAt) + ' ' + U.hm(s.startAt) + '–' + U.hm(s.endAt || s.startAt) + ' (' + durMin(s) + '분)';
    var ct = countText(s); if (ct) t += ' · ' + ct;
    if (c.m === 'auto' && c.consentAt) t += ' · 사전 동의 ' + U.ymd(c.consentAt) + ' 기준';
    return t;
  }
  V.confirmText = function (s) { return s.confirm ? L.confirmLabel(s.confirm.m) + ' · ' + confirmDetail(s) : ''; };
  function sesRow(s, hideName) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)' }, st = V.statusOf(s);
    var n = (s.entries || []).filter(function (e) { return L.filledSets(e).length; }).length;
    var href = '#/' + (s.status === 'live' ? 'lesson' : 'review') + '/' + s.id;
    return '<a class="row" href="' + href + '"><i class="dot ' + st[0] + '"></i><span class="row-main"><span class="row-t">' +
      (hideName ? U.mdw(s.startAt) + ' ' + U.hm(s.startAt) : esc(m.name) + badge(m)) + '</span><span class="row-s">' +
      (hideName ? '' : U.mdw(s.startAt) + ' ' + U.hm(s.startAt) + ' · ') + (s.no ? s.no + '회차 · ' : '') + '운동 ' + n + '개' + (s.confirm ? ' · ' + L.confirmLabel(s.confirm.m) : ' · 수업 확인 전') +
      '</span></span><span class="row-r ' + st[0] + '">' + st[1] + '</span></a>';
  }
  function memberRow(m, act) {
    var p = M.pack(m.id), last = M.lastDone(m.id);
    var inner = '<span class="row-main"><span class="row-t">' + esc(m.name) + badge(m) + '</span><span class="row-s">' +
      (m.goal ? esc(m.goal) : '목표 미입력') + (last ? ' · 최근 ' + U.mdw(last.startAt) : '') + '</span></span>' +
      '<span class="row-r' + (p.total && p.remain <= 3 ? ' warn' : '') + '">' + (p.total ? '남은 ' + p.remain + '회' : '횟수 미등록') + '</span>';
    if (act) return '<button class="row" data-act="' + act + '" data-id="' + m.id + '">' + inner + '</button>';
    return '<a class="row" href="#/member/' + m.id + '">' + inner + '</a>';
  }
  V.memberListHtml = function (q, act) {
    var k = U.norm(q), cho = U.isCho(k);
    var list = M.activeMembers().filter(function (m) {
      if (!k) return true;
      return cho ? U.chosung(m.name).indexOf(k) >= 0 : U.norm(m.name).indexOf(k) >= 0;
    });
    if (!list.length) return '<p class="empty">' + (k ? '찾는 회원이 없습니다.' : '등록된 회원이 없습니다. 회원을 먼저 추가하세요.') + '</p>';
    return list.map(function (m) { return memberRow(m, act); }).join('');
  };
  function ta(field, val, ph, rows) {
    var n = Math.max(rows || 2, String(val || '').split('\n').length + 1);
    return '<textarea data-inp="sfield" data-f="' + field + '" rows="' + n + '" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>';
  }

  // ---------- 처음 실행 ----------
  V.onboard = function () {
    var br = ['피티샵', '피티앤골프 스튜디오'];
    return '<main class="page onboard">' +
      '<div class="ob-brand"><span class="brand-en">NATIONAL GYM</span><h1>PT 수업일지</h1>' +
      '<p class="sub">수업 시간을 재고, 수업 중 말한 내용을 받아써 일지로 정리합니다. 수업이 끝나면 수업 확인과 횟수 차감, 다음 수업 계획이 함께 남습니다.</p></div>' +
      '<section class="card"><h2>처음 설정</h2>' +
      '<label class="fld"><span>트레이너 이름</span><input id="ob-name" type="text" placeholder="예: 홍길동" autocomplete="off" maxlength="20"></label>' +
      '<div class="fld"><span>지점</span><div class="chips">' + br.map(function (b) { return '<button class="chip' + (ui.obBranch === b ? ' on' : '') + '" data-act="obBranch" data-v="' + b + '">' + b + '</button>'; }).join('') +
      '<button class="chip' + (br.indexOf(ui.obBranch) < 0 ? ' on' : '') + '" data-act="obBranch" data-v="">직접 입력</button></div>' +
      (br.indexOf(ui.obBranch) < 0 ? '<input id="ob-branch" type="text" placeholder="지점 이름" value="' + esc(ui.obBranch) + '" maxlength="20">' : '') + '</div>' +
      '<label class="check"><input type="checkbox" id="ob-sample" checked><span>샘플 회원 2명으로 먼저 둘러보기<small>가상의 인물입니다. 설정에서 언제든 지울 수 있습니다.</small></span></label>' +
      '<button class="btn primary big wide" data-act="obStart">시작하기</button>' +
      '<p class="hint">비밀번호는 없습니다. 회원과 수업 자료는 이 기기 안에만 저장됩니다.</p></section></main>';
  };

  // ---------- 오늘 ----------
  V.home = function () {
    var live = M.live(), html = topMain('<span class="who">' + esc(S.set.trainer || '') + (S.set.branch ? ' · ' + esc(S.set.branch) : '') + '</span>');
    html += '<main class="page">';
    if (NG.DB.memOnly) html += '<section class="card warn-card"><h2>저장이 안 되는 브라우저입니다</h2><p>사생활 보호 모드이거나 저장소가 막혀 있습니다. 이 화면을 닫으면 자료가 사라집니다. 크롬이나 사파리의 일반 창에서 여세요.</p></section>';
    if (ui.inapp) html += '<section class="card warn-card"><h2>카카오톡 안에서 열렸습니다</h2><p>이 화면에서는 녹음이 되지 않을 수 있습니다. 오른쪽 위 메뉴에서 “다른 브라우저로 열기”를 눌러 크롬이나 사파리로 여세요.</p></section>';
    if (live) {
      var lm = M.member(live.memberId) || { name: '' };
      html += '<a class="card live-card" href="#/lesson/' + live.id + '"><span class="lc-l"><i class="dot live pulse"></i>진행 중인 수업</span><span class="lc-m">' + esc(lm.name) + ' · <b id="live-el">' + U.clock((Date.now() - live.startAt) / 1000) + '</b> 경과</span><span class="lc-r">수업 화면으로</span></a>';
    }
    html += '<section class="card start-card"><h2 class="eyebrow">수업 시작</h2><p class="hero-n">' + (S.set.lessonMin || 50) + ':00<small>타이머</small></p><p class="sub">회원을 고르면 ' + (S.set.lessonMin || 50) + '분 타이머가 시작됩니다. 시간이 끝나면 수업 확인과 일지 초안이 자동으로 만들어집니다.</p>' +
      '<button class="btn primary big wide" data-act="pickMember"' + (live ? ' disabled' : '') + '>수업 시작</button>' + (live ? '<p class="hint">진행 중인 수업을 먼저 종료하세요.</p>' : '') + '</section>';
    var drafts = S.sessions.filter(function (s) { return s.status === 'draft'; }).sort(function (a, b) { return b.startAt - a.startAt; });
    html += '<section class="card"><div class="card-h"><h2>검토할 일지</h2><span class="count' + (drafts.length ? ' warn' : '') + '">' + drafts.length + '</span></div>' +
      (drafts.length ? '<div class="rows">' + drafts.map(function (s) { return sesRow(s); }).join('') + '</div>' : '<p class="empty">검토할 일지가 없습니다.</p>') + '</section>';
    var recent = S.sessions.filter(function (s) { return s.status === 'done'; }).sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, 5);
    html += '<section class="card"><div class="card-h"><h2>최근 확정한 수업</h2>' + legend([['warn', '검토 필요'], ['ok', '확정']]) + '</div>' +
      (recent.length ? '<div class="rows">' + recent.map(function (s) { return sesRow(s); }).join('') + '</div><a class="more" href="#/log">기록 전체 보기</a>' : '<p class="empty">아직 확정한 수업이 없습니다.</p>') + '</section>';
    var low = M.activeMembers().filter(function (m) { var p = M.pack(m.id); return p.total > 0 && p.remain <= 3; });
    if (low.length) html += '<section class="card"><div class="card-h"><h2>남은 횟수 3회 이하</h2><span class="count">' + low.length + '</span></div><div class="rows">' + low.map(function (m) { return memberRow(m); }).join('') + '</div></section>';
    html += '</main>' + tabs('home');
    return html;
  };

  // ---------- 회원 목록 ----------
  V.members = function () {
    return topMain('<button class="btn primary sm" data-act="memberForm">회원 추가</button>') +
      '<main class="page"><section class="card"><label class="fld"><span>회원 검색</span><input type="search" data-inp="q" value="' + esc(ui.q) + '" placeholder="이름 또는 초성 (예: ㄱㅎㄴ)" autocomplete="off"></label>' +
      '<div class="rows" id="mlist">' + V.memberListHtml(ui.q) + '</div></section></main>' + tabs('members');
  };

  // ---------- 회원 상세 ----------
  function consentRows(m) {
    var c = m.consent;
    if (!c) return '<p class="empty">아직 동의를 받지 않았습니다. 동의 전에는 녹음하지 않고, 수업 확인은 회원 서명이나 트레이너 확인으로 남깁니다.</p>';
    var yn = function (v) { return v ? '<b class="ok">동의</b>' : '<b class="off">미동의</b>'; };
    return '<dl class="kv"><div><dt>수업 녹음과 AI 일지 정리</dt><dd>' + yn(c.rec) + '</dd></div><div><dt>건강 관련 내용 기록</dt><dd>' + yn(c.health) + '</dd></div><div><dt>수업 자동 확인</dt><dd>' + yn(c.auto) + '</dd></div>' +
      '<div><dt>동의 일자</dt><dd>' + U.ymd(c.at) + (c.sample ? ' (샘플)' : c.sig ? ' · 서명 보관' : '') + '</dd></div></dl>';
  }
  function planHtml(plan) {
    if (!plan || !plan.items || !plan.items.length) return '<p class="empty">수업 일지를 확정하면 다음 수업 계획이 여기에 저장되고, 다음 수업을 시작할 때 자동으로 들어옵니다.</p>';
    return (plan.focus ? '<p class="focus">초점: ' + esc(plan.focus) + '</p>' : '') + '<ol class="plan">' + plan.items.map(function (it) {
      return '<li><span class="p-n">' + esc(it.name) + '</span><span class="p-v">' + esc(L.planItemText(it)) + '</span>' + (it.note ? '<span class="p-s">' + esc(it.note) + '</span>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function spark(vals, cls) {
    var v = vals.filter(function (x) { return x != null; });
    if (v.length < 2) return '';
    var mn = Math.min.apply(null, v), mx = Math.max.apply(null, v), rg = (mx - mn) || 1, W = 120, H = 34;
    var pts = v.map(function (x, i) { return (4 + i * (W - 8) / (v.length - 1)).toFixed(1) + ',' + (H - 5 - (x - mn) / rg * (H - 10)).toFixed(1); });
    var lastPt = pts[pts.length - 1].split(',');
    return '<svg class="spark' + (cls ? ' ' + cls : '') + '" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle class="sp-end" cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="3.2"/></svg>';
  }
  function arrow(d) { d = String(d || ''); return d.charAt(0) === '+' ? '▲ ' + d.slice(1) : d.charAt(0) === '-' ? '▼ ' + d.slice(1) : d; }
  function inbodyHtml(m) {
    var list = M.inbodyOf(m.id);
    if (!list.length) return '<p class="empty">인바디 기록이 없습니다.</p>';
    var cur = list[list.length - 1], prev = list.length > 1 ? list[list.length - 2] : null;
    var html = '<p class="sub">최근 ' + esc(cur.date) + (prev ? ' · 직전 ' + esc(prev.date) + ' 대비' : '') + '</p><div class="ib-grid">';
    L.INBODY_FIELDS.forEach(function (f) {
      if (cur[f[0]] == null) return;
      var d = prev ? arrow(L.delta(cur[f[0]], prev[f[0]])) : '';
      html += '<div class="ib"><span class="ib-l">' + f[1] + '</span><span class="ib-v">' + U.fnum(cur[f[0]]) + '<small>' + f[2] + '</small></span>' + (d ? '<span class="ib-d">' + d + '</span>' : '') +
        spark(list.map(function (r) { return r[f[0]]; }), '') + '</div>';
    });
    html += '</div>';
    if (list.length > 1) html += '<p class="hint">▲ 늘어남 · ▼ 줄어듦(직전 측정 대비). 주황 선은 첫 측정부터 최근까지의 추이이고, 흰 점이 최근 측정입니다.</p>';
    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>측정일</th><th>체중</th><th>골격근</th><th>체지방률</th><th></th></tr></thead><tbody>' +
      list.slice().reverse().map(function (r) { return '<tr><td>' + esc(r.date) + '</td><td>' + U.fnum(r.weight) + '</td><td>' + U.fnum(r.smm) + '</td><td>' + U.fnum(r.fatPct) + '</td><td><button class="link" data-act="inbodyForm" data-id="' + m.id + '" data-rid="' + r.id + '">수정</button></td></tr>'; }).join('') + '</tbody></table></div>';
    return html;
  }
  function ledgerLabel(l) { return l.type === 'add' ? '등록' : l.type === 'use' ? '수업 차감' : '정정'; }
  V.member = function (m) {
    var p = M.pack(m.id), ses = M.sessionsOf(m.id), led = M.ledgerOf(m.id), live = M.live();
    var html = topSub(esc(m.name) + badge(m), '#/members', '<button class="btn ghost sm" data-act="memberForm" data-id="' + m.id + '">수정</button>');
    html += '<main class="page">';
    var pct = p.total ? Math.max(0, Math.min(100, Math.round(p.used / p.total * 100))) : 0;
    html += '<section class="card remain-card"><h2 class="eyebrow">남은 수업</h2><div class="remain-row"><span class="remain-n' + (p.total && p.remain <= 3 ? ' warn' : '') + '">' + (p.total ? p.remain : '-') + '</span><span class="remain-of">' + (p.total ? '/ ' + p.total + '회' : '횟수 미등록') + '</span>' +
      (p.total && p.remain <= 3 ? '<span class="remain-note">3회 이하</span>' : '') + '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div><div class="timer-meta"><span>' + p.used + '회 사용</span><span>등록 ' + p.total + '회</span></div>' +
      '<button class="btn primary big wide" data-act="startFor" data-id="' + m.id + '"' + (live ? ' disabled' : '') + '>수업 시작</button>' +
      '<div class="btn-row"><button class="btn tonal" data-act="inbodyForm" data-id="' + m.id + '">인바디 입력</button><a class="btn tonal" href="#/period/' + m.id + '">기간 리포트</a></div>' +
      '<dl class="kv"><div><dt>목표</dt><dd>' + (m.goal ? esc(m.goal) : '미입력') + '</dd></div>' +
      (m.phone ? '<div><dt>연락처</dt><dd>' + esc(m.phone) + '</dd></div>' : '') + (m.memo ? '<div><dt>메모</dt><dd>' + esc(m.memo) + '</dd></div>' : '') + '</dl></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    html += '<section class="card"><div class="card-h"><h2>동의 상태</h2><a class="btn ghost sm" href="#/consent/' + m.id + '">' + (m.consent ? '다시 받기' : '동의 받기') + '</a></div>' + consentRows(m) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2></div>' + planHtml(m.nextPlan) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>수업 기록</h2><span class="count">' + ses.length + '</span></div>' + (ses.length ? '<div class="rows">' + ses.slice(0, 30).map(function (s) { return sesRow(s, true); }).join('') + '</div>' : '<p class="empty">수업 기록이 없습니다.</p>') + '</section>';
    html += '<section class="card"><div class="card-h"><h2>인바디</h2><button class="btn ghost sm" data-act="inbodyForm" data-id="' + m.id + '">입력</button></div>' + inbodyHtml(m) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>횟수 내역</h2><button class="btn ghost sm" data-act="ledgerForm" data-id="' + m.id + '">추가·정정</button></div>' +
      (led.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>일자</th><th>구분</th><th>횟수</th><th>내용</th></tr></thead><tbody>' + led.slice(0, 40).map(function (l) {
        return '<tr><td>' + U.ymd(l.at) + '</td><td>' + ledgerLabel(l) + '</td><td>' + (l.qty > 0 ? '+' : '') + l.qty + '</td><td>' + esc(l.note || '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="empty">등록된 횟수가 없습니다. “추가·정정”에서 등록 횟수를 넣으세요.</p>') + '</section>';
    html += '<section class="card"><button class="link danger" data-act="delMember" data-id="' + m.id + '">이 회원과 모든 기록 삭제</button></section>';
    html += '</main>';
    return html;
  };

  // ---------- 운동 카드(수업 진행·검토 공용) ----------
  function setRow(e, st, i) {
    return '<div class="set' + (st.done ? ' done' : '') + '" data-i="' + i + '"><span class="set-n">' + (i + 1) + '</span>' +
      '<input type="text" inputmode="decimal" data-inp="setw" data-e="' + e.id + '" data-i="' + i + '" value="' + U.fnum(st.w) + '" placeholder="-" aria-label="' + (i + 1) + '세트 무게">' +
      '<input type="text" inputmode="decimal" data-inp="setr" data-e="' + e.id + '" data-i="' + i + '" value="' + U.fnum(st.r) + '" placeholder="-" aria-label="' + (i + 1) + '세트 횟수">' +
      '<button class="chk' + (st.done ? ' on' : '') + '" data-act="setDone" data-e="' + e.id + '" data-i="' + i + '" aria-label="' + (i + 1) + '세트 완료" aria-pressed="' + (st.done ? 'true' : 'false') + '">' + IC.check + '</button></div>';
  }
  V.entryCard = function (s, e) {
    var prev = M.prevRecord(s.memberId, e.name, s.id), ul = L.unitLabel(e.unit);
    return '<div class="ex" data-e="' + e.id + '"><div class="ex-h"><div class="ex-t"><span class="ex-n">' + esc(e.name) + '</span><span class="tag">' + esc(e.part || '기타') + '</span>' +
      (e.src === 'ai' ? '<span class="tag ai">음성에서 찾음 · 확인 필요</span>' : '') + '</div><button class="link danger" data-act="delEntry" data-e="' + e.id + '">삭제</button></div>' +
      (prev ? '<div class="ex-prev">지난번(' + U.mdw(prev.at) + ') ' + esc(prev.text) + '</div>' : '') +
      (e.planNote ? '<div class="ex-prev">계획 근거: ' + esc(e.planNote) + '</div>' : '') +
      '<div class="sets-h"><span>세트</span><span>무게 kg</span><span>' + (ul === '회' ? '횟수' : '시간 ' + ul) + '</span><span>완료</span></div>' +
      (e.sets || []).map(function (st, i) { return setRow(e, st, i); }).join('') +
      '<div class="ex-f"><button class="link" data-act="addSet" data-e="' + e.id + '">+ 세트 추가</button>' + ((e.sets || []).length > 1 ? '<button class="link" data-act="delSet" data-e="' + e.id + '">마지막 세트 삭제</button>' : '') + '</div>' +
      '<input class="ex-note" type="text" data-inp="enote" data-e="' + e.id + '" value="' + esc(e.note || '') + '" placeholder="이 운동 메모 (예: 무릎이 안쪽으로 모임)" aria-label="운동 메모"></div>';
  };
  V.entriesHtml = function (s) {
    if (!s.entries || !s.entries.length) return '<p class="empty">아직 운동이 없습니다. “운동 추가”로 고르거나 “말로 기록”으로 입력하세요.</p>';
    return s.entries.map(function (e) { return V.entryCard(s, e); }).join('');
  };

  // ---------- 수업 진행 ----------
  V.recBar = function (s) {
    var m = M.member(s.memberId) || {}, on = NG.Rec.isOn() && ui.recSid === s.id, pend = NG.pendingOf ? NG.pendingOf(s.id) : 0;
    var chars = M.transcript(s).length, err = NG.Rec.error();
    if (!m.consent || !m.consent.rec) {
      return '<div class="rec off"><span class="rec-l"><i class="dot off"></i>녹음 안 함</span><span class="rec-s">' + (m.consent ? '회원이 녹음에 동의하지 않았습니다.' : '녹음 동의를 아직 받지 않았습니다.') + '</span><a class="btn ghost sm" href="#/consent/' + (m.id || '') + '">동의 받기</a></div>';
    }
    var html;
    if (on) html = '<div class="rec on"><span class="rec-l"><i class="dot rec pulse"></i>녹음 중</span><span class="rec-s">받아쓴 글 ' + chars.toLocaleString() + '자' + (pend ? ' · 전송 대기 ' + pend + '구간' : '') + '</span><button class="btn ghost sm" data-act="recToggle">녹음 끄기</button></div>';
    else html = '<div class="rec off"><span class="rec-l"><i class="dot off"></i>녹음 꺼짐</span><span class="rec-s">' + (chars ? '받아쓴 글 ' + chars.toLocaleString() + '자' : '녹음을 켜면 수업 내용을 받아씁니다.') + (pend ? ' · 전송 대기 ' + pend + '구간' : '') + '</span><button class="btn primary sm" data-act="recToggle">녹음 켜기</button></div>';
    if (!on && NG.AI.left('stt') <= 0) html += '<p class="rec-err">' + esc(NG.AI.capMsg('stt')) + '</p>';
    else if (err && !on) html += '<p class="rec-err">' + esc(err) + '</p>';
    if (S.sttErr && pend) html += '<p class="rec-err">받아쓰기 대기 중: ' + esc(S.sttErr) + ' 녹음은 이 폰에 보관하고 있다가 다시 보냅니다.</p>';
    return html;
  };
  V.memosHtml = function (s) {
    if (!s.memos || !s.memos.length) return '';
    return '<ul class="memos">' + s.memos.map(function (mm, i) { return '<li><span class="memo-t">' + U.hm(mm.at) + '</span><span class="memo-x">' + esc(mm.text) + '</span><button class="link danger" data-act="delMemo" data-i="' + i + '">삭제</button></li>'; }).join('') + '</ul>';
  };
  V.lesson = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)' }, total = (s.planMin || 50) + (s.extraMin || 0);
    var feel = [['good', '좋음'], ['ok', '보통'], ['tired', '피곤']];
    var html = '<header class="top top-sub"><a class="icon-btn" href="#/" aria-label="오늘 화면으로">' + IC.back + '</a><div class="top-title"><span class="tt-main">' + esc(m.name) + badge(m) + '</span><span class="tt-sub">' + (countText(s) || '횟수 미등록') + '</span></div><button class="btn ghost sm" data-act="lessonMenu">더보기</button></header>';
    html += '<main class="page lesson">';
    html += '<section class="card timer-card" id="timer-card"><div class="timer-top"><span class="live-l"><i class="dot live pulse"></i>수업 중</span><span class="timer-left" id="tm-left"></span></div><div class="timer-row"><span class="timer" id="tm-el">00:00</span><span class="timer-of">/ ' + total + ':00</span></div><div class="bar"><i id="tm-bar"></i></div>' +
      '<div class="timer-meta"><span>시작 ' + U.hm(s.startAt) + '</span><span>종료 예정 ' + U.hm(M.plannedEnd(s)) + '</span></div>' +
      '<p class="hint">' + (s.autoEnd !== false ? '시간이 끝나면 자동으로 종료하고 수업 확인을 기록합니다.' : '자동 종료가 꺼져 있습니다. 끝나면 직접 종료하세요.') + '</p>' +
      '<p class="hint warn-t" id="wake-hint"' + (ui.noWake ? '' : ' hidden') + '>이 폰에서는 화면 꺼짐 방지가 동작하지 않습니다. 수업 중 화면이 꺼지면 녹음이 멈추니, 폰 설정에서 자동 잠금 시간을 길게 해 두세요.</p></section>';
    html += '<section class="card rec-card" id="recbar">' + V.recBar(s) + '</section>';
    html += '<section class="quick"><button class="btn tonal" data-act="voice">' + IC.mic + '<span>말로 기록</span></button><button class="btn tonal" data-act="memo"><span>메모 남기기</span></button></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    html += '<section class="card"><div class="card-h"><h2>오늘 운동</h2><span class="count" id="ex-count">' + (s.entries || []).length + '</span></div>' +
      (s.planFocus ? '<p class="focus">오늘 초점: ' + esc(s.planFocus) + '</p>' : '') +
      '<div id="entries">' + V.entriesHtml(s) + '</div><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button></section>';
    html += '<section class="card"><h2>컨디션</h2><div class="chips">' + feel.map(function (f) { return '<button class="chip' + (s.feel === f[0] ? ' on' : '') + '" data-act="feel" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (m.consent && m.consent.health
        ? '<label class="fld"><span>통증·특이사항</span><input type="text" data-inp="sfield" data-f="pain" value="' + esc(s.pain || '') + '" placeholder="예: 오른쪽 어깨 뻐근함"></label>'
        : '<p class="hint">통증·특이사항 칸은 “건강 관련 내용 기록”에 동의한 회원에게만 열립니다. ' + (m.id ? '<a class="link" href="#/consent/' + m.id + '">동의 받기</a>' : '') + '</p>') +
      '<div id="memos">' + V.memosHtml(s) + '</div></section>';
    html += '</main><footer class="foot"><button class="btn solid big wide" data-act="endLesson">수업 종료</button></footer>';
    return html;
  };

  // ---------- 일지 검토 ----------
  function aiStateHtml(s) {
    var st = s.aiState, pend = NG.pendingOf ? NG.pendingOf(s.id) : 0;
    var txn = (s.tx || []).length, more = s.aiTx != null && txn > s.aiTx;
    if (st === 'wait') return '<div class="ai-st run"><i class="spin"></i><span>받아쓰기를 마무리하는 중' + (pend ? ' (남은 ' + pend + '구간)' : '') + '</span></div>';
    if (st === 'run') return '<div class="ai-st run"><i class="spin"></i><span>AI가 일지를 정리하는 중입니다. 보통 10~30초 걸립니다.</span></div>';
    if (st === 'ok') return '<div class="ai-st ok"><span>AI 정리 완료 ' + (s.aiAt ? U.hm(s.aiAt) : '') + (more ? ' · 받아쓴 글이 더 도착했습니다.' : '') + '</span><button class="btn ghost sm" data-act="reorganize">다시 정리</button></div>';
    if (st === 'fail') return '<div class="ai-st fail"><span>AI 정리 실패: ' + esc(s.aiErr || '') + ' 손 입력 기준 초안으로 채웠습니다.</span><button class="btn primary sm" data-act="reorganize">다시 시도</button></div>';
    if (st === 'sample') return '<div class="ai-st ok"><span>샘플 일지입니다. “AI로 정리”를 누르면 실제 AI 정리를 시험할 수 있습니다.</span><button class="btn ghost sm" data-act="reorganize">AI로 정리</button></div>';
    return '<div class="ai-st"><span>' + (st === 'empty' ? '정리할 기록이 없어 AI 정리를 건너뛰었습니다.' : '손 입력 기준 초안입니다.') + '</span><button class="btn ghost sm" data-act="reorganize">AI로 정리</button></div>';
  }
  function planEditHtml(s) {
    var pl = s.next || { focus: '', items: [] };
    var html = '<label class="fld"><span>다음 수업 초점</span><input type="text" data-inp="pfocus" value="' + esc(pl.focus || '') + '" placeholder="예: 하체 근력, 무릎 부담 없는 범위"></label>';
    if (pl.items.length) {
      html += pl.items.map(function (it, i) {
        return '<div class="plan-row"><input class="pr-name" type="text" data-inp="pitem" data-k="name" data-i="' + i + '" value="' + esc(it.name) + '" aria-label="운동 이름">' +
          '<button class="link danger" data-act="pdel" data-i="' + i + '" aria-label="' + esc(it.name) + ' 삭제">삭제</button>' +
          '<label class="pr-f"><span>세트</span><input type="text" inputmode="numeric" data-inp="pitem" data-k="sets" data-i="' + i + '" value="' + U.fnum(it.sets) + '"></label>' +
          '<label class="pr-f"><span>' + (it.unit === 'sec' ? '초' : it.unit === 'min' ? '분' : '횟수') + '</span><input type="text" inputmode="decimal" data-inp="pitem" data-k="reps" data-i="' + i + '" value="' + U.fnum(it.reps) + '"></label>' +
          '<label class="pr-f"><span>kg</span><input type="text" inputmode="decimal" data-inp="pitem" data-k="w" data-i="' + i + '" value="' + U.fnum(it.w) + '" placeholder="-"></label>' +
          (it.note ? '<span class="plan-note">' + esc(it.note) + '</span>' : '') + '</div>';
      }).join('');
    } else html += '<p class="empty">계획이 비어 있습니다.</p>';
    html += '<div class="btn-row"><button class="btn ghost sm" data-act="padd">+ 운동 추가</button><button class="btn ghost sm" data-act="prule">오늘 기록으로 다시 만들기</button></div>';
    return html;
  }
  V.review = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, st = V.statusOf(s), txt = M.transcript(s);
    var html = topSub('일지 검토', '#/', '<span class="st-pill ' + st[0] + '">' + st[1] + '</span>', esc(m.name) + ' · ' + U.mdw(s.startAt) + ' ' + U.hm(s.startAt));
    html += '<main class="page review">';
    // 수업 확인
    html += '<section class="card"><div class="card-h"><h2>수업 확인</h2></div>';
    if (s.confirm) {
      html += '<div class="cf-row"><span class="cf-ic on">' + IC.check + '</span><div class="cf-main"><span class="cf-m">' + esc(L.confirmLabel(s.confirm.m)) + '</span><span class="cf-d">' + esc(confirmDetail(s)) + '</span></div></div>' +
        (s.confirm.m === 'sign' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(s.confirm.sig || '')) ? '<img class="sig-img" alt="회원 서명" src="' + esc(s.confirm.sig) + '">' : '') +
        '<p class="hint">' + (s.confirm.m === 'auto' ? '회원이 처음에 서명한 자동 확인 동의를 근거로 앱이 남긴 기록입니다. 그 수업에서 받은 서명은 아닙니다.' : s.confirm.m === 'sign' ? '이 수업이 끝난 뒤 회원이 화면에 직접 서명했습니다.' : '회원 서명 없이 트레이너가 확인한 기록입니다.') + ' 횟수 1회가 차감되었습니다.</p>' +
        '<button class="link danger" data-act="unconfirm">확인 취소(차감 되돌리기)</button>';
    } else {
      html += '<div class="cf-row"><span class="cf-ic off"></span><div class="cf-main"><span class="cf-m off">아직 수업 확인이 없습니다</span><span class="cf-d">횟수도 차감되지 않았습니다.</span></div></div>' +
        '<div class="btn-row"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn tonal" data-act="confirmTrainer">트레이너 확인으로 기록</button></div>' +
        '<p class="hint">' + (m.consent && m.consent.auto ? '' : '회원에게 “수업 자동 확인” 동의를 한 번 받아 두면 다음부터는 수업이 끝날 때 자동으로 기록됩니다. ') + '<a href="#/consent/' + m.id + '">동의 받기</a></p>';
    }
    html += '</section>';
    html += '<section class="card"><div class="card-h"><h2>AI 정리</h2></div><div id="ai-st">' + aiStateHtml(s) + '</div>' +
      (s.uncertain && s.uncertain.length ? '<div class="uncertain"><b>확인이 필요한 항목</b><ul>' + s.uncertain.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + '</section>';
    html += '<section class="card"><div class="card-h"><h2>오늘 한 운동</h2><span class="count" id="ex-count">' + (s.entries || []).length + '</span></div><div id="entries">' + V.entriesHtml(s) + '</div><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button></section>';
    html += '<section class="card"><h2>회원에게 보이는 내용</h2><p class="sub">아래 네 칸은 회원 리포트에 그대로 들어갑니다.</p>' +
      '<label class="fld"><span>코칭 포인트 (한 줄에 하나)</span>' + ta('coaching', s.coaching, '예: 스쿼트 내려갈 때 무릎이 안쪽으로 모이지 않게') + '</label>' +
      '<label class="fld"><span>회원 상태</span>' + ta('cond', s.cond, '예: 컨디션 보통. 어깨 뻐근함 있음.') + '</label>' +
      '<label class="fld"><span>숙제 (한 줄에 하나)</span>' + ta('homework', s.homework, '예: 하루 20분 걷기') + '</label>' +
      '<label class="fld"><span>회원에게 보내는 요약</span>' + ta('summary', s.summary, '오늘 수업 내용을 3~4문장으로', 3) + '</label></section>';
    html += '<section class="card private"><h2>트레이너 메모</h2><p class="sub">회원 리포트에 들어가지 않습니다.</p>' + ta('tnote', s.tnote, '다음 수업에서 확인할 점') +
      (s.memos && s.memos.length ? '<p class="sub">수업 중 메모</p>' + V.memosHtml(s) : '') + '</section>';
    html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2><span class="tag">' + (s.next && s.next.by === 'ai' ? 'AI 초안' : '규칙 초안') + '</span></div><div id="plan-edit">' + planEditHtml(s) + '</div>' +
      '<p class="hint">확정하면 회원에게 저장되고, 다음 수업을 시작할 때 자동으로 들어옵니다.</p></section>';
    html += '<section class="card"><details><summary>받아쓴 원문 (' + txt.length.toLocaleString() + '자' + (s.sttLost ? ' · 받아쓰지 못한 구간 ' + s.sttLost + '개' : '') + ')</summary><p class="tx">' + (txt ? esc(txt) : '받아쓴 내용이 없습니다.') + '</p></details></section>';
    html += '<section class="card"><button class="link danger" data-act="delSession">이 수업 기록 삭제</button></section>';
    html += '</main><footer class="foot two">' + (s.status === 'done'
      ? '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="share">회원에게 보내기</button>'
      : '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="finalize">일지 확정</button>') + '</footer>';
    return html;
  };
  V.aiStateHtml = aiStateHtml; V.planEditHtml = planEditHtml;

  // ---------- 기록 ----------
  V.log = function () {
    var f = ui.logf, list = S.sessions.filter(function (s) { return f === 'all' || s.status === f; }).sort(function (a, b) { return b.startAt - a.startAt; });
    var chips = [['all', '전체'], ['draft', '검토 필요'], ['done', '확정']];
    return topMain() + '<main class="page"><section class="card"><div class="card-h"><h2>수업 기록</h2>' + legend([['live', '진행 중'], ['warn', '검토 필요'], ['ok', '확정']]) + '</div>' +
      '<div class="chips">' + chips.map(function (c) { return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-act="logf" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (list.length ? '<div class="rows">' + list.slice(0, 200).map(function (s) { return sesRow(s); }).join('') + '</div>' : '<p class="empty">해당하는 수업이 없습니다.</p>') + '</section></main>' + tabs('log');
  };

  // ---------- 기간 리포트 ----------
  V.period = function (m) {
    var weeks = ui.weeks, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(m.id), (m.consent && m.consent.health) ? M.inbodyOf(m.id) : [], from, to);
    var maxSets = 1; Object.keys(st.partSets).forEach(function (k) { if (st.partSets[k] > maxSets) maxSets = st.partSets[k]; });
    var html = topSub('기간 리포트', '#/member/' + m.id, '', esc(m.name));
    html += '<main class="page"><section class="card"><h2>기간</h2><div class="chips">' + [4, 8, 12].map(function (w) { return '<button class="chip' + (weeks === w ? ' on' : '') + '" data-act="weeks" data-v="' + w + '">최근 ' + w + '주</button>'; }).join('') + '</div><p class="sub">' + U.ymd(from) + ' ~ ' + U.ymd(to) + '</p></section>';
    html += '<section class="card"><div class="stat-row wide"><div class="stat"><span class="stat-l">수업</span><span class="stat-v">' + st.count + '<small>회</small></span></div><div class="stat"><span class="stat-l">수업 시간</span><span class="stat-v sm">' + st.minutes + '<small>분</small></span></div><div class="stat"><span class="stat-l">들어 올린 무게 합</span><span class="stat-v sm">' + st.volume.toLocaleString() + '<small>kg</small></span></div></div></section>';
    html += '<section class="card"><h2>부위별 세트 수</h2>' + (Object.keys(st.partSets).length ? '<div class="bars">' + Object.keys(st.partSets).sort(function (a, b) { return st.partSets[b] - st.partSets[a]; }).map(function (k) {
      return '<div class="hbar"><span class="hb-l">' + esc(k) + '</span><span class="hb-t"><i style="width:' + Math.round(st.partSets[k] / maxSets * 100) + '%"></i></span><span class="hb-v">' + st.partSets[k] + '</span></div>';
    }).join('') + '</div>' : '<p class="empty">이 기간에 완료한 세트가 없습니다.</p>') + '</section>';
    html += '<section class="card"><h2>주요 운동 무게 변화</h2>' + (st.exercises.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>운동</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' + st.exercises.map(function (x) {
      return '<tr><td>' + esc(x.name) + '</td><td>' + (x.first ? U.fnum(x.first) + 'kg' : '-') + '</td><td>' + (x.last ? U.fnum(x.last) + 'kg' : '-') + '</td><td>' + (x.first && x.last ? L.delta(x.last, x.first) : '-') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="empty">기록이 없습니다.</p>') + '</section>';
    if (st.inbodyFirst && st.inbodyLast) {
      html += '<section class="card"><h2>인바디 변화</h2><p class="sub">' + esc(st.inbodyFirst.date) + ' → ' + esc(st.inbodyLast.date) + '</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' +
        L.INBODY_FIELDS.filter(function (f) { return st.inbodyFirst[f[0]] != null && st.inbodyLast[f[0]] != null; }).map(function (f) {
          return '<tr><td>' + f[1] + '</td><td>' + U.fnum(st.inbodyFirst[f[0]]) + f[2] + '</td><td>' + U.fnum(st.inbodyLast[f[0]]) + f[2] + '</td><td>' + L.delta(st.inbodyLast[f[0]], st.inbodyFirst[f[0]]) + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }
    html += '<section class="card"><div class="card-h"><h2>총평</h2><button class="btn ghost sm" data-act="periodAi"' + (ui.periodBusy ? ' disabled' : '') + '>' + (ui.periodBusy ? '작성 중' : 'AI로 총평 쓰기') + '</button></div>' +
      '<textarea id="period-text" rows="5" placeholder="회원에게 보낼 총평을 적거나, AI로 초안을 받으세요.">' + esc((m.period && m.period.text) || '') + '</textarea></section>';
    html += '</main><footer class="foot two"><button class="btn tonal big" data-act="periodPreview" data-id="' + m.id + '">리포트 미리보기</button><button class="btn primary big" data-act="periodShare" data-id="' + m.id + '">회원에게 보내기</button></footer>';
    return html;
  };

  // ---------- 동의 ----------
  V.consent = function (m) {
    var c = ui.consent || (ui.consent = { rec: true, health: true, auto: true });
    function item(key, title, body) {
      return '<div class="cs"><h3>' + title + '</h3>' + body + '<div class="seg" role="group" aria-label="' + title + '"><button class="' + (c[key] ? 'on' : '') + '" data-act="csSet" data-k="' + key + '" data-v="1">동의함</button><button class="' + (!c[key] ? 'on' : '') + '" data-act="csSet" data-k="' + key + '" data-v="0">동의하지 않음</button></div></div>';
    }
    return topSub('수업 기록 이용 동의', '#/member/' + m.id, '', esc(m.name)) +
      '<main class="page"><section class="card"><p class="sub">회원이 직접 읽고 선택한 뒤 아래에 서명합니다. 세 항목 모두 선택 사항이며, 동의하지 않아도 수업은 그대로 진행합니다.</p>' +
      item('rec', '1. 수업 녹음과 AI 일지 정리', '<ul><li>수업 중 음성을 녹음해 글로 바꾸고, AI가 수업일지 초안을 정리합니다.</li><li>이를 위해 음성과 받아쓴 글이 국외 처리 업체(Groq, Anthropic, Cloudflare · 미국)의 서버로 전송됩니다. 각 업체는 처리 후 자사 정책에 따라 삭제합니다.</li><li>이 앱은 글로 바꾼 뒤 음성 파일을 기기에서 지웁니다.</li><li>동의하지 않으면 녹음하지 않고, 트레이너가 손으로 기록합니다.</li></ul>') +
      item('health', '2. 건강 관련 내용 기록', '<ul><li>수업 중 말씀하신 통증·부상 관련 내용과 인바디 측정값을 수업일지에 기록합니다.</li><li>동의하지 않으면 이 내용은 기록하지 않습니다. 안전을 위해 트레이너에게는 직접 말씀해 주세요.</li></ul>') +
      item('auto', '3. 수업 자동 확인', '<ul><li>수업 시간이 끝나면 매번 서명하지 않아도 수업 1회가 확인되고 횟수에서 차감됩니다.</li><li>수업마다 시작·종료 시각과 회차가 기록되며, 수업 리포트로 안내받습니다.</li><li>기록이 사실과 다르면 담당 트레이너나 데스크에 알려 정정할 수 있습니다.</li><li>동의하지 않으면 수업이 끝날 때마다 화면에 서명합니다.</li></ul>') +
      '<div class="cs"><h3>보관과 권리</h3><ul><li>기록은 담당 트레이너의 업무용 기기에 저장됩니다.</li><li>언제든 열람·정정·삭제를 요청하거나 동의를 철회할 수 있습니다.</li></ul></div>' +
      '<div class="cs"><h3>회원 서명</h3><p class="sub">' + esc(m.name) + ' 회원 본인이 아래 칸에 서명해 주세요.</p><div class="sign-wrap"><canvas id="sign" class="sign" aria-label="서명 칸"></canvas><span class="sign-ph">여기에 서명</span></div><button class="link" data-act="signClear">서명 지우기</button></div>' +
      '</section></main><footer class="foot"><button class="btn primary big wide" data-act="csSave" data-id="' + m.id + '">동의 저장</button></footer>';
  };

  // ---------- 설정 ----------
  function connRow(label, r) {
    var cls = r == null ? 'off' : r.ok ? 'good' : 'bad';
    return '<div class="conn"><span class="conn-l">' + label + '</span><span class="conn-v"><i class="dot ' + cls + '"></i>' + (r == null ? '확인 전' : esc(r.msg)) + '</span></div>';
  }
  V.settings = function () {
    var st = S.set, hasSample = S.members.some(function (m) { return m.sample; });
    var seg = [180, 300], use = NG.AI.usage();
    return topMain() + '<main class="page">' +
      '<section class="card"><h2>트레이너</h2><label class="fld"><span>이름</span><input type="text" data-inp="set" data-k="trainer" value="' + esc(st.trainer || '') + '" maxlength="20"></label><label class="fld"><span>지점</span><input type="text" data-inp="set" data-k="branch" value="' + esc(st.branch || '') + '" maxlength="20"></label></section>' +
      '<section class="card"><h2>수업</h2><label class="fld"><span>수업 시간(분)</span><input type="text" inputmode="numeric" data-inp="set" data-k="lessonMin" value="' + esc(st.lessonMin) + '"></label><p class="hint">자동 확인 흐름을 바로 보려면 1로 바꾸고 수업을 시작하면 1분 뒤 자동 종료됩니다. 확인 후 50으로 되돌리세요.</p>' +
      '<div class="tog"><span>시간이 끝나면 자동 종료</span><button class="switch' + (st.autoEnd !== false ? ' on' : '') + '" data-act="setToggle" data-k="autoEnd" role="switch" aria-checked="' + (st.autoEnd !== false) + '"><i></i></button></div>' +
      '<div class="tog"><span>수업 시작 때 녹음 자동 시작<small>녹음에 동의한 회원만</small></span><button class="switch' + (st.recOn !== false ? ' on' : '') + '" data-act="setToggle" data-k="recOn" role="switch" aria-checked="' + (st.recOn !== false) + '"><i></i></button></div>' +
      '<div class="fld"><span>녹음 구간 길이</span><div class="chips">' + seg.map(function (v) { return '<button class="chip' + (Number(st.segSec) === v ? ' on' : '') + '" data-act="segSec" data-v="' + v + '">' + (v / 60) + '분</button>'; }).join('') + '</div></div><p class="hint">구간이 끝날 때마다 받아쓰기로 보냅니다. 3분은 글이 더 빨리 올라오고, 5분은 서버 호출 수가 줄어듭니다.</p></section>' +
      '<section class="card"><div class="card-h"><h2>연결 상태</h2><button class="btn ghost sm" data-act="connCheck"' + (ui.conn.busy ? ' disabled' : '') + '>' + (ui.conn.busy ? '확인 중' : '연결 확인') + '</button></div>' + connRow('받아쓰기 서버', ui.conn.stt) + connRow('AI 정리 서버', ui.conn.ai) +
      '<div class="legend"><span><i class="dot good"></i>준비됨</span><span><i class="dot bad"></i>문제 있음</span><span><i class="dot off"></i>확인 전</span></div><div class="conn"><span class="conn-l">오늘 이 기기 사용량</span><span class="conn-v">받아쓰기 ' + use.stt + ' / ' + use.sttCap + '회 · AI 정리 ' + use.ai + ' / ' + use.aiCap + '회</span></div>' +
      '<p class="hint">피티앤골프 앱과 같은 서버를 쓰고, 서버의 하루 한도도 함께 씁니다. 그 한도를 이 앱이 다 쓰지 않도록 기기마다 하루 사용 횟수를 위 숫자까지로 막아 두었습니다. AI 확인은 짧은 호출을 1~2회 사용합니다.</p></section>' +
      '<section class="card"><h2>자료</h2><p class="sub">회원 ' + S.members.length + '명 · 수업 ' + S.sessions.length + '건 · 이 기기에만 저장됨' + (ui.persisted === true ? ' · 저장소 보호 켜짐' : ui.persisted === false ? ' · 저장소 보호 꺼짐' : '') + '</p>' +
      '<div class="btn-col"><button class="btn tonal" data-act="exportData">백업 파일 내보내기</button><button class="btn tonal" data-act="importData">백업 파일 가져오기</button>' +
      (hasSample ? '<button class="btn ghost" data-act="sampleRemove">샘플 회원 지우기</button>' : '<button class="btn ghost" data-act="sampleLoad">샘플 회원 불러오기</button>') + '</div>' +
      '<input type="file" id="imp-file" accept="application/json,.json" hidden><p class="hint">폰을 바꾸거나 브라우저 자료를 지우면 기록이 사라집니다. 주 1회 백업 파일을 내보내 두세요. 아이폰은 사파리와 홈 화면 앱의 자료가 따로 저장되니, 홈 화면에 추가한 뒤 그 아이콘으로 연 앱에서만 쓰세요.</p></section>' +
      '<section class="card"><h2>앱</h2><p class="sub">내셔널짐 PT 수업일지 v' + NG.VER + '</p><div class="btn-col"><a class="btn tonal" href="#/help">사용법</a><button class="btn ghost" data-act="updateCheck">새 버전 확인</button></div></section>' +
      '</main>' + tabs('settings');
  };

  // ---------- 사용법 ----------
  V.help = function () {
    function sec(t, items) { return '<section class="card"><h2>' + t + '</h2><ol class="help">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></section>'; }
    return topSub('사용법', '#/settings') + '<main class="page">' +
      sec('수업 한 번의 흐름', ['오늘 화면에서 “수업 시작”을 누르고 회원을 고릅니다.', '타이머가 돌고, 녹음에 동의한 회원이면 녹음이 시작됩니다. 폰은 화면을 켠 채 가까이에 둡니다.', '운동은 “운동 추가”로 고르거나 “말로 기록”으로 말해서 넣습니다. 세트를 마치면 완료 표시를 누릅니다.', '수업 시간이 끝나면 자동으로 종료됩니다. 자동 확인에 동의한 회원은 수업 확인과 횟수 차감이 바로 남습니다.', '검토 화면에서 AI가 정리한 초안을 고치고 “일지 확정”을 누릅니다.', '“회원에게 보내기”로 카카오톡에 리포트 링크를 보냅니다.']) +
      sec('말로 기록', ['“벤치프레스 60킬로 10회 3세트”처럼 운동 이름, 무게, 횟수, 세트 순서로 말합니다.', '여러 운동은 “하고”로 이어 말해도 됩니다.', '읽은 결과를 확인한 뒤 “추가”를 누릅니다. 계획에 있던 운동이면 그 세트가 완료로 채워집니다.', '말 대신 같은 형식으로 글자를 쳐도 됩니다.']) +
      sec('수업 확인 방식', ['자동 확인: 회원이 처음 한 번 동의서에 서명하면, 이후 수업이 끝날 때 앱이 자동으로 기록합니다.', '회원 직접 서명: 수업이 끝난 뒤 검토 화면에서 회원이 화면에 서명합니다.', '트레이너 확인: 서명 없이 트레이너가 확인 처리합니다.', '세 방식은 기록과 리포트에 서로 다른 이름으로 남습니다.']) +
      sec('녹음이 잘 되게 하려면', ['크롬(안드로이드)이나 사파리(아이폰)에서 열고 마이크를 허용합니다. 카카오톡 안에서 연 화면은 녹음이 안 될 수 있습니다.', '수업 중에는 이 화면을 켜 둡니다. 다른 앱으로 넘어가거나 화면이 꺼지면 녹음이 멈출 수 있습니다.', '헬스장 소음이 크면 옷깃에 다는 무선 마이크를 폰에 연결해 쓰면 받아쓰기가 정확해집니다.', '녹음이 안 되는 상황에서도 손 입력과 메모만으로 일지를 만들 수 있습니다.', '받아쓰기와 AI 정리는 피티앤골프 앱과 같은 서버를 쓰기 때문에, 이 기기에서 하루에 받아쓰기 ' + NG.AI.usage().sttCap + '회, AI 정리 ' + NG.AI.usage().aiCap + '회까지만 씁니다. 다 쓰면 그날은 손으로 입력하고 다음 날 다시 쓸 수 있습니다. 오늘 쓴 횟수는 설정의 “연결 상태”에 보입니다.']) +
      sec('홈 화면에 추가', ['안드로이드 크롬: 오른쪽 위 메뉴 → “홈 화면에 추가”.', '아이폰 사파리: 아래 공유 버튼 → “홈 화면에 추가”.', '홈 화면 아이콘으로 열면 주소창 없이 앱처럼 열리고 자료가 더 안전하게 유지됩니다.', '아이폰은 사파리에서 쓰던 자료가 홈 화면 앱으로 넘어오지 않습니다. 처음부터 홈 화면 아이콘으로 열어 시작하세요. 이미 사파리에서 입력했다면 설정 → 백업 파일 내보내기 후, 홈 화면 앱에서 가져오기를 하면 됩니다.', '같은 폰에서 창 두 개로 동시에 열면 한쪽은 멈춥니다. 한 창에서만 쓰세요.']) +
      sec('자료 보관', ['회원과 수업 자료는 이 기기 안에만 저장됩니다. 다른 폰에서는 보이지 않습니다.', '설정 → “백업 파일 내보내기”로 주 1회 파일을 받아 두세요.', '폰을 바꿀 때는 새 폰에서 “백업 파일 가져오기”를 하면 됩니다.']) +
      '</main>';
  };

  V.notFound = function () { return topSub('찾을 수 없음', '#/') + '<main class="page"><section class="card"><p class="empty">이 화면의 자료를 찾지 못했습니다.</p><a class="btn tonal" href="#/">오늘 화면으로</a></section></main>'; };
})(typeof window !== 'undefined' ? window : globalThis);
