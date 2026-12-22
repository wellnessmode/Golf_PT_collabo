/* 내셔널짐 PT 수업일지 — 화면 그리기(HTML 문자열을 만든다. 동작은 app.js) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, S = NG.S, M = NG.M;
  var esc = U.esc;
  var ui = NG.ui = { q: '', mf: 'all', ibf: 'weight', exq: '', expart: '', logf: 'all', weeks: 4, obBranch: '피티샵', consent: null, conn: { stt: null, ai: null, busy: false }, voice: null, exTarget: 'session' };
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
    if (s.imp) return ['old', '옮긴 기록'];
    if (s.status === 'draft') return ['warn', '검토 필요'];
    return ['ok', '확정'];
  };
  function legend(items) {
    return '<div class="legend" aria-label="표시 범례">' + items.map(function (it) { return '<span><i class="dot ' + it[0] + '"></i>' + it[1] + '</span>'; }).join('') + '</div>';
  }
  function badge(m) { return m && m.sample ? '<span class="tag sample">샘플</span>' : m && m.src === 'inbody' && ibOnly(m) ? '<span class="tag ib">인바디 등록</span>' : ''; }
  // 인바디로 자동 등록됐고 아직 수업·횟수 기록이 없는 회원
  function ibOnly(m) { return m.src === 'inbody' && !S.sessions.some(function (s) { return s.memberId === m.id; }) && !S.ledger.some(function (l) { return l.memberId === m.id; }); }
  V.ibOnly = ibOnly;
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
      (hideName ? '' : U.mdw(s.startAt) + ' ' + U.hm(s.startAt) + ' · ') + (s.no ? s.no + '회차 · ' : '') + '운동 ' + n + '개' + (s.confirm ? ' · ' + L.confirmLabel(s.confirm.m) : s.imp ? '' : ' · 수업 확인 전') +
      '</span></span><span class="row-r ' + st[0] + '">' + st[1] + '</span></a>';
  }
  function memberRow(m, act) {
    var p = M.pack(m.id), last = M.lastDone(m.id);
    var inner = '<span class="row-main"><span class="row-t">' + esc(m.name) + badge(m) + '</span><span class="row-s">' +
      (m.goal ? esc(m.goal) : '목표 미입력') + (last ? ' · 최근 ' + U.mdw(last.startAt) : '') + '</span></span>' +
      '<span class="row-r' + (p.total && p.remain <= 3 ? ' warn' : '') + '">' + (p.total ? p.used + ' / ' + p.total + '회 진행' : '횟수 미등록') + '</span>';
    if (act) return '<button class="row" data-act="' + act + '" data-id="' + m.id + '">' + inner + '</button>';
    return '<a class="row" href="#/member/' + m.id + '">' + inner + '</a>';
  }
  V.memberListHtml = function (q, act, mf) {
    var k = U.norm(q), cho = U.isCho(k);
    var list = M.activeMembers().filter(function (m) {
      if (mf === 'pt' && ibOnly(m)) return false;
      if (mf === 'ib' && !ibOnly(m)) return false;
      if (!k) return true;
      return cho ? U.chosung(m.name).indexOf(k) >= 0 : U.norm(m.name).indexOf(k) >= 0;
    });
    if (!list.length) return '<p class="empty">' + (k ? '찾는 회원이 없습니다.' : mf === 'ib' ? '인바디로 등록된 회원이 없습니다.' : '등록된 회원이 없습니다. 회원을 먼저 추가하세요.') + '</p>';
    return list.map(function (m) { return memberRow(m, act); }).join('');
  };
  function ta(field, val, ph, rows) {
    var n = Math.max(rows || 2, String(val || '').split('\n').length + 1);
    return '<textarea data-inp="sfield" data-f="' + field + '" rows="' + n + '" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>';
  }

  // ---------- 로그인 ----------
  V.login = function () {
    var Au = NG.Auth, lg = ui.lg || (ui.lg = { u: '', must: false, busy: false, err: '' });
    var head = '<div class="ob-brand"><span class="brand-en">NATIONAL GYM</span><h1>PT 수업일지</h1></div>';
    if (lg.must) {
      return '<main class="page onboard">' + head + '<section class="card"><h2>비밀번호 정하기</h2>' +
        '<p class="sub">' + esc(lg.u) + ' 선생님, 처음 로그인입니다. 앞으로 쓸 비밀번호를 정해 주세요. 본인 이름이 맞는지 확인하세요.</p>' +
        '<label class="fld"><span>비밀번호(6자 이상)</span><input id="lg-n1" type="password" autocomplete="new-password" maxlength="64"></label>' +
        '<label class="fld"><span>한 번 더</span><input id="lg-n2" type="password" autocomplete="new-password" maxlength="64"></label>' +
        (lg.err ? '<p class="hint warn-t">' + esc(lg.err) + '</p>' : '') +
        '<button class="btn primary big wide" data-act="lgSet"' + (lg.busy ? ' disabled' : '') + '>' + (lg.busy ? '저장 중' : '저장하고 시작') + '</button>' +
        '<button class="btn ghost wide" data-act="lgBack">처음으로</button></section></main>';
    }
    return '<main class="page onboard">' + head + '<section class="card"><h2>로그인</h2>' +
      '<div class="fld"><span>이름</span><div class="chips">' + Au.USERS.map(function (u) { return '<button class="chip' + (lg.u === u ? ' on' : '') + '" data-act="lgPick" data-v="' + esc(u) + '">' + esc(u) + '</button>'; }).join('') + '</div></div>' +
      '<label class="fld"><span>비밀번호</span><input id="lg-pw" type="password" autocomplete="current-password" maxlength="64"' + (lg.u ? '' : ' disabled') + '></label>' +
      (lg.err ? '<p class="hint warn-t">' + esc(lg.err) + '</p>' : '') +
      '<button class="btn primary big wide" data-act="lgGo"' + (lg.busy || !lg.u ? ' disabled' : '') + '>' + (lg.busy ? '확인 중' : '로그인') + '</button>' +
      '<p class="hint">처음 로그인할 때 본인 이름을 누르면 비밀번호를 정하는 화면이 나옵니다. 비밀번호를 잊으면 대표님 계정에서 초기화합니다. 한 번 로그인하면 30일 동안 다시 묻지 않습니다. 회원과 수업 자료는 이 폰에만 저장됩니다.</p></section></main>';
  };
  // 설정: 로그인 계정
  function acctCard() {
    var Au = NG.Auth, u = Au && Au.user(); if (!u) return '';
    return '<section class="card"><h2>로그인</h2>' +
      '<div class="conn"><span class="conn-l">계정</span><span class="conn-v">' + esc(u) + (Au.pending() ? ' · 저장 서버 업데이트 전이라 비밀번호 없이 쓰는 중' : '') + '</span></div>' +
      '<div class="btn-row">' + (Au.token() ? '<button class="btn tonal" data-act="pwSheet">비밀번호 바꾸기</button>' : '') + (Au.isAdmin() ? '<button class="btn tonal" data-act="usageSheet">AI 사용량</button><button class="btn tonal" data-act="resetSheet">선생님 비밀번호 초기화</button>' : '') + '<button class="btn ghost" data-act="logout">로그아웃</button></div>' +
      '<p class="hint">로그아웃해도 이 폰의 회원·수업 자료는 그대로 남습니다. 한 폰은 한 선생님만 쓰세요.</p></section>';
  }
  V.acctCard = acctCard;

  // ---------- 처음 실행 ----------
  V.onboard = function () {
    var br = ['피티샵', '피티앤골프 스튜디오'];
    return '<main class="page onboard">' +
      '<div class="ob-brand"><span class="brand-en">NATIONAL GYM</span><h1>PT 수업일지</h1>' +
      '<p class="sub">수업 시간을 재고, 수업 중 말한 내용을 받아써 일지로 정리합니다. 수업이 끝나면 수업 확인과 횟수 차감, 다음 수업 계획이 함께 남습니다.</p></div>' +
      '<section class="card"><h2>처음 설정</h2>' +
      (NG.Auth && NG.Auth.user() ? '<div class="conn"><span class="conn-l">트레이너</span><span class="conn-v">' + esc(NG.Auth.user()) + '</span></div>'
        : '<label class="fld"><span>트레이너 이름</span><input id="ob-name" type="text" placeholder="예: 홍길동" autocomplete="off" maxlength="20"></label>') +
      '<div class="fld"><span>지점</span><div class="chips">' + br.map(function (b) { return '<button class="chip' + (ui.obBranch === b ? ' on' : '') + '" data-act="obBranch" data-v="' + b + '">' + b + '</button>'; }).join('') +
      '<button class="chip' + (br.indexOf(ui.obBranch) < 0 ? ' on' : '') + '" data-act="obBranch" data-v="">직접 입력</button></div>' +
      (br.indexOf(ui.obBranch) < 0 ? '<input id="ob-branch" type="text" placeholder="지점 이름" value="' + esc(ui.obBranch) + '" maxlength="20">' : '') + '</div>' +
      '<label class="check"><input type="checkbox" id="ob-sample" checked><span>샘플 회원 2명으로 먼저 둘러보기<small>가상의 인물입니다. 설정에서 언제든 지울 수 있습니다.</small></span></label>' +
      '<button class="btn primary big wide" data-act="obStart">시작하기</button>' +
      '<p class="hint">회원과 수업 자료는 이 폰 안에만 저장됩니다. 이름과 지점은 설정에서 바꿀 수 있습니다.</p></section></main>';
  };

  // ---------- 오늘 ----------
  // 내셔널짐 주소(pt.nationalgym.kr)가 열린 뒤, 옛 주소에서 연 앱에만 보이는 이사 안내
  function moveCard() {
    var here = ''; try { here = g.location.origin; } catch (e) { }
    if (!NG.Live || here === L.PUBLIC_BASE || !NG.Live.pubOk()) return '';
    var host = L.PUBLIC_BASE.replace(/^https:\/\//, '');
    return '<section class="card warn-card"><h2>앱 주소가 ' + esc(host) + ' 로 바뀌었습니다</h2>' +
      '<p>자료는 주소마다 따로 저장되어 새 주소로 저절로 넘어가지 않습니다. 아래 순서대로 한 번만 옮기세요.</p>' +
      '<ol class="steps"><li>여기서 “백업 파일 내보내기”를 누릅니다.</li><li>사파리(아이폰)나 크롬(안드로이드)에서 ' + esc(host) + ' 를 열고 홈 화면에 추가합니다.</li><li>새 홈 화면 앱의 설정에서 “백업 파일 가져오기”로 방금 파일을 넣습니다.</li><li>회원과 수업이 보이면 이 옛 아이콘은 지웁니다.</li></ol>' +
      '<p class="hint">회원에게 이미 보낸 운동일지 주소는 그대로 열리고 계속 업데이트됩니다. 진행 중인 수업이 있으면 끝내고 옮기세요.</p>' +
      '<div class="btn-row"><button class="btn tonal" data-act="exportData">백업 파일 내보내기</button><a class="btn primary" href="' + esc(L.PUBLIC_BASE) + '/" target="_blank" rel="noopener">새 주소 열기</a></div></section>';
  }
  V.moveCard = moveCard;
  // 오늘 화면 맨 위 숫자 4개: 오늘·이번 주(월요일부터)·이번 달 확정 수업, 담당 회원
  function statStrip() {
    var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var wk = d0 - ((now.getDay() + 6) % 7) * 86400000, mo = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    var done = S.sessions.filter(function (s) { return s.status === 'done' && !s.imp; });
    var c = function (t) { return done.filter(function (s) { return s.startAt >= t; }).length; };
    var mem = M.activeMembers().filter(function (m) { return !m.sample && !ibOnly(m); }).length;
    var tile = function (n, l, on) { return '<div class="st' + (on ? ' on' : '') + '"><span class="st-n">' + n + '</span><span class="st-l">' + l + '</span></div>'; };
    return '<section class="stats">' + tile(c(d0), '오늘 수업', true) + tile(c(wk), '이번 주') + tile(c(mo), '이번 달') + tile(mem, '담당 회원') + '</section>';
  }
  V.home = function () {
    var live = M.live(), html = topMain('<span class="who">' + esc(S.set.trainer || '') + (S.set.branch ? ' · ' + esc(S.set.branch) : '') + '</span>');
    html += '<main class="page">';
    if (NG.DB.memOnly) html += '<section class="card warn-card"><h2>저장이 안 되는 브라우저입니다</h2><p>사생활 보호 모드이거나 저장소가 막혀 있습니다. 이 화면을 닫으면 자료가 사라집니다. 크롬이나 사파리의 일반 창에서 여세요.</p></section>';
    html += moveCard();
    html += statStrip();
    if (ui.inapp) html += '<section class="card warn-card"><h2>카카오톡 안에서 열렸습니다</h2><p>이 화면에서는 녹음이 되지 않을 수 있습니다. 오른쪽 위 메뉴에서 “다른 브라우저로 열기”를 눌러 크롬이나 사파리로 여세요.</p></section>';
    if (live) {
      var lm = M.member(live.memberId) || { name: '' };
      html += '<a class="card live-card" href="#/lesson/' + live.id + '"><span class="lc-l"><i class="dot live pulse"></i>진행 중인 수업</span><span class="lc-m">' + esc(lm.name) + ' · <b id="live-el">' + U.clock((Date.now() - live.startAt) / 1000) + '</b> 경과</span><span class="lc-r">수업 화면으로</span></a>';
    }
    html += '<section class="card start-card"><h2 class="eyebrow">수업 시작</h2><p class="hero-n">' + (S.set.lessonMin || 50) + ':00<small>타이머</small></p><p class="sub">회원을 고르면 ' + (S.set.lessonMin || 50) + '분 타이머가 시작됩니다. 시간이 끝나면 수업 확인과 일지 초안이 자동으로 만들어집니다.</p>' +
      '<button class="btn primary big wide" data-act="pickMember"' + (live ? ' disabled' : '') + '>수업 시작</button>' + (live ? '<p class="hint">진행 중인 수업을 먼저 종료하세요.</p>' : '') + '</section>';
    html += ibInbox();
    var drafts = S.sessions.filter(function (s) { return s.status === 'draft'; }).sort(function (a, b) { return b.startAt - a.startAt; });
    html += '<section class="card"><div class="card-h"><h2>검토할 일지</h2><span class="count' + (drafts.length ? ' warn' : '') + '">' + drafts.length + '</span></div>' +
      (drafts.length ? '<div class="rows">' + drafts.map(function (s) { return sesRow(s); }).join('') + '</div>' : '<p class="empty">검토할 일지가 없습니다.</p>') + '</section>';
    var recent = S.sessions.filter(function (s) { return s.status === 'done' && !s.imp; }).sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, 5);
    html += '<section class="card"><div class="card-h"><h2>최근 확정한 수업</h2>' + legend([['warn', '검토 필요'], ['ok', '확정']]) + '</div>' +
      (recent.length ? '<div class="rows">' + recent.map(function (s) { return sesRow(s); }).join('') + '</div><a class="more" href="#/log">기록 전체 보기</a>' : '<p class="empty">아직 확정한 수업이 없습니다.</p>') + '</section>';
    var low = M.activeMembers().filter(function (m) { var p = M.pack(m.id); return p.total > 0 && p.remain <= 3; });
    if (low.length) html += '<section class="card"><div class="card-h"><h2>남은 횟수 3회 이하</h2><span class="count">' + low.length + '</span></div><div class="rows">' + low.map(function (m) { return memberRow(m); }).join('') + '</div></section>';
    html += '</main>' + tabs('home');
    return html;
  };

  // ---------- 회원 목록 ----------
  function mfChips() {
    var all = M.activeMembers(), ib = all.filter(ibOnly).length;
    var chip = function (v, l, n) { return '<button class="chip' + (ui.mf === v ? ' on' : '') + '" data-act="mf" data-v="' + v + '">' + l + ' ' + n + '</button>'; };
    return chip('all', '전체', all.length) + chip('pt', '수업 회원', all.length - ib) + (ib || ui.mf === 'ib' ? chip('ib', '인바디 등록', ib) : '');
  }
  V.mfChips = mfChips;
  V.members = function () {
    return topMain('<button class="btn primary sm" data-act="memberForm">회원 추가</button>') +
      '<main class="page"><section class="card"><label class="fld"><span>회원 검색</span><input type="search" data-inp="q" value="' + esc(ui.q) + '" placeholder="이름 또는 초성 (예: ㄱㅎㄴ)" autocomplete="off"></label>' +
      '<div class="chips" id="mfchips">' + mfChips() + '</div>' +
      (ui.mf === 'ib' ? '<p class="hint">인바디 측정으로 자동 등록된 사람입니다. 수업을 하거나 횟수를 등록하면 수업 회원으로 옮겨집니다.</p>' : '') +
      '<div class="rows" id="mlist">' + V.memberListHtml(ui.q, '', ui.mf) + '</div></section></main>' + tabs('members');
  };

  // ---------- 회원 상세 ----------
  function consentRows(m) {
    var c = m.consent;
    if (!c) return '<p class="empty">아직 동의를 받지 않았습니다. 동의 전에는 녹음하지 않고, 수업 확인은 회원 서명, 종이 서명, 트레이너 확인 가운데 하나로 남깁니다.</p>';
    var yn = function (v) { return v ? '<b class="ok">동의</b>' : '<b class="off">미동의</b>'; };
    return '<dl class="kv"><div><dt>수업 녹음과 글 기록</dt><dd>' + yn(c.rec) + '</dd></div><div><dt>건강 관련 내용 기록</dt><dd>' + yn(c.health) + '</dd></div><div><dt>수업 자동 확인</dt><dd>' + yn(c.auto) + '</dd></div>' +
      '<div><dt>동의 일자</dt><dd>' + U.ymd(c.at) + (c.sample ? ' (샘플)' : c.sig ? ' · 서명 보관' : '') + '</dd></div></dl>' +
      (M.consentOld(m) ? '<p class="hint warn-t">' + V.OLD_CONSENT + '</p>' : '');
  }
  V.OLD_CONSENT = '동의 문구가 바뀌었습니다(회원 전용 운동일지 주소 추가). 이 회원은 예전 문구로 서명했으니 새 문구로 다시 받아 주세요. 다시 받기 전까지는 예전 문구대로 동작하고, 운동일지는 수업마다 따로 링크로 보냅니다.';
  // 올해 날짜는 월/일(요일), 다른 해는 연-월-일
  function dOf(at) { return new Date(at).getFullYear() === new Date().getFullYear() ? U.mdw(at) : U.ymd(at); }
  // 회원이 해 온 종목 목록
  function exRow(m, x) {
    return '<a class="row" href="#/ex/' + m.id + '/' + encodeURIComponent(x.name) + '">' + NG.XI.badge(x.part) + '<span class="row-main"><span class="row-t">' + esc(x.name) + '</span><span class="row-s">수업 ' + x.n + '회 · 최근 ' + dOf(x.lastAt) + ' ' + esc(x.last) + '</span></span><span class="row-r">' + (x.best ? '최고 ' + esc(x.best.label) : '') + '</span></a>';
  }
  function exListCard(m, ses) {
    var list = L.memberExercises(ses);
    if (!list.length) return '';
    var head = list.slice(0, 12), rest = list.slice(12);
    return '<section class="card"><div class="card-h"><h2>종목별 기록</h2><span class="count">' + list.length + '</span></div><p class="sub">종목을 누르면 날짜별 그래프와 최고 기록이 나옵니다.</p><div class="rows">' + head.map(function (x) { return exRow(m, x); }).join('') + '</div>' +
      (rest.length ? '<details><summary>나머지 ' + rest.length + '개 종목</summary><div class="rows">' + rest.map(function (x) { return exRow(m, x); }).join('') + '</div></details>' : '') + '</section>';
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
    var cur = list[list.length - 1], prev = list.length > 1 ? list[list.length - 2] : null, first = list[0];
    var html = '';
    if (list.length > 1) {
      var chg = [['weight', '체중', 'kg'], ['smm', '골격근량', 'kg'], ['fatPct', '체지방률', '%']].filter(function (f) { return first[f[0]] != null && cur[f[0]] != null; });
      if (chg.length) html += '<div class="ib-chg"><p class="ib-chg-h">첫 측정 ' + esc(first.date) + ' → 최근 ' + esc(cur.date) + ' · ' + list.length + '회 측정</p><div class="ib-chg-g">' + chg.map(function (f) {
        var d = Math.round((Number(cur[f[0]]) - Number(first[f[0]])) * 10) / 10;
        return '<div class="ib-c"><span class="ib-l">' + f[1] + '</span><span class="ib-cv">' + (d > 0 ? '+' : '') + U.fnum(d) + '<small>' + f[2] + '</small></span><span class="ib-d">' + U.fnum(first[f[0]]) + ' → ' + U.fnum(cur[f[0]]) + '</span></div>';
      }).join('') + '</div></div>';
      var ff = [['weight', '체중', 'kg'], ['smm', '골격근량', 'kg'], ['fatPct', '체지방률', '%']], sel = ff.filter(function (f) { return f[0] === ui.ibf; })[0] || ff[0];
      var rows = list.filter(function (r) { return r[sel[0]] != null && r.date; }).map(function (r) { return { at: Date.parse(r.date + 'T12:00:00'), v: Number(r[sel[0]]) }; });
      if (rows.length > 1) html += '<div class="chips">' + ff.map(function (f) { return '<button class="chip' + (f === sel ? ' on' : '') + '" data-act="ibf" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' + exChart(rows, sel[2]);
    }
    html += '<p class="sub">최근 ' + esc(cur.date) + (cur.src === 'auto' ? ' (인바디 PC)' : '') + (prev ? ' · 직전 ' + esc(prev.date) + ' 대비' : '') + '</p><div class="ib-grid">';
    L.INBODY_FIELDS.forEach(function (f) {
      if (cur[f[0]] == null) return;
      var d = prev ? arrow(L.delta(cur[f[0]], prev[f[0]])) : '';
      html += '<div class="ib"><span class="ib-l">' + f[1] + '</span><span class="ib-v">' + U.fnum(cur[f[0]]) + '<small>' + f[2] + '</small></span>' + (d ? '<span class="ib-d">' + d + '</span>' : '') +
        spark(list.map(function (r) { return r[f[0]]; }), '') + '</div>';
    });
    html += '</div>';
    if (list.length > 1) html += '<p class="hint">▲ 늘어남 · ▼ 줄어듦(직전 측정 대비). 칸 안의 주황 선은 첫 측정부터 최근까지의 추이이고, 흰 점이 최근 측정입니다.</p>';
    html += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>측정일</th><th>체중</th><th>골격근</th><th>체지방률</th><th></th></tr></thead><tbody>' +
      list.slice().reverse().map(function (r) { return '<tr><td>' + esc(r.date) + '</td><td>' + U.fnum(r.weight) + '</td><td>' + U.fnum(r.smm) + '</td><td>' + U.fnum(r.fatPct) + '</td><td><button class="link" data-act="inbodyForm" data-id="' + m.id + '" data-rid="' + r.id + '">수정</button></td></tr>'; }).join('') + '</tbody></table></div>';
    return html;
  }
  function ledgerLabel(l) { return l.type === 'add' ? '등록' : l.type === 'use' ? '수업 차감' : l.type === 'prior' ? '이전 진행' : '정정'; }
  // 회원 전용 운동일지 주소: 한 번 보내면 확정한 수업이 같은 주소에 계속 올라간다
  function liveCard(m) {
    var h = '<section class="card"><div class="card-h"><h2>회원 운동일지 주소</h2></div>';
    if (m.sample) return h + '<p class="empty">보기 예시 회원은 주소를 만들지 않습니다.</p></section>';
    if (!M.liveLogOk(m)) return h + '<p class="sub">새 동의서(3판)를 받은 회원만 씁니다. 그 전에는 수업마다 따로 링크를 보냅니다.</p><a class="btn tonal" href="#/consent/' + m.id + '">새 동의서 받기</a></section>';
    var done = M.sessionsOf(m.id).filter(function (s) { return s.status === 'done'; }).length;
    if (!m.rid || !m.ridSharedAt) {
      return h + '<p class="sub">주소를 한 번 보내 두면, 이후 일지를 확정할 때마다 같은 주소에 새 기록이 올라갑니다. 회원에게 알림은 가지 않습니다.</p>' +
        '<div class="btn-row"><button class="btn tonal" data-act="livePreview" data-id="' + m.id + '"' + (done ? '' : ' disabled') + '>미리보기</button><button class="btn primary" data-act="liveSend" data-id="' + m.id + '"' + (done ? '' : ' disabled') + '>주소 보내기</button></div>' +
        (done ? '' : '<p class="hint">확정한 수업이 하나 이상 있어야 보낼 수 있습니다.</p>') + '</section>';
    }
    var wait = NG.Live && NG.Live.isPending(m.id);
    var state = m.ridErr ? '<b class="off">올리지 못함</b> · ' + esc(m.ridErr) : wait ? '<b class="off">올리는 중</b>' : '<b class="ok">최신</b>' + (m.ridUp ? ' · ' + U.mdw(m.ridUp) + ' ' + U.hm(m.ridUp) : '');
    return h + '<dl class="kv"><div><dt>보낸 날</dt><dd>' + U.ymd(m.ridSharedAt) + '</dd></div><div><dt>내용</dt><dd>' + state + '</dd></div><div><dt>담는 수업</dt><dd>확정한 수업 최근 ' + Math.min(done, L.LOG_MAX) + '개</dd></div></dl>' +
      '<div class="btn-row"><button class="btn tonal" data-act="livePreview" data-id="' + m.id + '">미리보기</button><button class="btn tonal" data-act="liveCopy" data-id="' + m.id + '">주소 복사</button>' + (m.ridErr ? '<button class="btn tonal" data-act="liveRetry" data-id="' + m.id + '">다시 올리기</button>' : '') + '</div>' +
      '<button class="link danger" data-act="liveOff" data-id="' + m.id + '">주소 끄기(회원이 그만 받길 원할 때)</button></section>';
  }
  V.liveCard = liveCard;
  function crmRow(m, p) {
    if (!NG.CRM || !NG.CRM.on() || m.sample) return '';
    if (!m.crmId) return '<p class="hint">CRM 회원번호가 없어 CRM과 횟수를 맞추지 않습니다. “수정”에서 넣을 수 있습니다.</p>';
    var c = m.crm;
    if (!c) return '<p class="hint">CRM 회원번호 ' + esc(m.crmId) + ' · CRM 횟수를 읽는 중입니다.</p>';
    if (c.err && c.total == null) return '<p class="hint">CRM 회원번호 ' + esc(m.crmId) + ' · 읽지 못함: ' + esc(c.err) + '</p>';
    var diff = c.remain != null && c.remain !== p.remain;
    return '<p class="hint">CRM 회원번호 ' + esc(m.crmId) + ' · CRM 남은 횟수 <b>' + (c.remain != null ? c.remain : '-') + '</b>' + (diff ? ' · 이 앱(' + p.remain + '회)과 다릅니다. 다른 기기에서 차감했거나 아직 보내지 못한 수업이 있을 수 있습니다.' : ' · 이 앱과 같음') + (c.err ? ' · 최근 읽기 실패: ' + esc(c.err) : '') + '</p>';
  }
  function memberStats(m, ses) {
    var done = ses.filter(function (s) { return s.status === 'done'; });
    if (!done.length && m.src !== 'inbody') return '';
    var first = done.length ? done.reduce(function (a, s) { return s.startAt < a ? s.startAt : a; }, Infinity) : 0;
    var last = done.length ? done.reduce(function (a, s) { return s.startAt > a ? s.startAt : a; }, 0) : 0;
    var vol = 0; done.forEach(function (s) { (s.entries || []).forEach(function (e) { vol += L.entryVolume(e) || 0; }); });
    var cell = function (n, l) { return '<div class="ms"><span class="ms-n">' + n + '</span><span class="ms-l">' + l + '</span></div>'; };
    return '<div class="mstats">' + cell(done.length, '확정 수업') + cell(first ? dOf(first) : '-', '첫 수업') + cell(last ? dOf(last) : '-', '최근 수업') + cell(vol ? (vol >= 10000 ? U.fnum(Math.round(vol / 100) / 10) + '톤' : vol.toLocaleString() + 'kg') : '-', '누적 볼륨') + '</div>' +
      (m.src === 'inbody' ? '<p class="hint">' + (m.ibAt ? U.ymd(m.ibAt) + ' ' : '') + (m.ibBranch ? esc(m.ibBranch) + ' ' : '') + '인바디 측정으로 자동 등록한 회원입니다.</p>' : '');
  }
  V.member = function (m) {
    var p = M.pack(m.id), ses = M.sessionsOf(m.id), led = M.ledgerOf(m.id), live = M.live();
    var html = topSub(esc(m.name) + badge(m), '#/members', '<button class="btn ghost sm" data-act="memberForm" data-id="' + m.id + '">수정</button>');
    html += '<main class="page">';
    var pct = p.total ? Math.max(0, Math.min(100, Math.round(p.used / p.total * 100))) : 0;
    html += '<section class="card remain-card"><h2 class="eyebrow">진행한 회차</h2><div class="remain-row"><span class="remain-n">' + (p.total ? p.used : '-') + '</span><span class="remain-of">' + (p.total ? '/ ' + p.total + '회' : '횟수 미등록') + '</span>' +
      (p.total ? '<span class="remain-note' + (p.remain <= 3 ? ' warn' : '') + '">남은 ' + p.remain + '회</span>' : '') + '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div><div class="timer-meta"><span>' + (p.total && p.remain > 0 ? '다음 수업 ' + (p.used + 1) + '회차' : p.total ? '등록 횟수를 다 썼습니다' : '') + '</span><span>등록 ' + p.total + '회</span></div>' +
      '<button class="btn primary big wide" data-act="startFor" data-id="' + m.id + '"' + (live ? ' disabled' : '') + '>수업 시작</button>' +
      '<div class="btn-row"><button class="btn tonal" data-act="inbodyForm" data-id="' + m.id + '">인바디 입력</button><a class="btn tonal" href="#/period/' + m.id + '">기간 리포트</a></div>' +
      crmRow(m, p) +
      memberStats(m, ses) +
      '<dl class="kv"><div><dt>목표</dt><dd>' + (m.goal ? esc(m.goal) : '미입력') + '</dd></div>' +
      (m.phone ? '<div><dt>연락처</dt><dd>' + esc(m.phone) + '</dd></div>' : '') + (m.memo ? '<div><dt>메모</dt><dd>' + esc(m.memo) + '</dd></div>' : '') + '</dl></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    html += '<section class="card"><div class="card-h"><h2>동의 상태</h2><a class="btn ghost sm" href="#/consent/' + m.id + '">' + (m.consent ? '다시 받기' : '동의 받기') + '</a></div>' + consentRows(m) + '</section>';
    html += liveCard(m);
    html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2></div>' + planHtml(m.nextPlan) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>수업 기록</h2><span class="count">' + ses.length + '</span></div>' + (ses.length ? '<div class="rows">' + ses.slice(0, 30).map(function (s) { return sesRow(s, true); }).join('') + '</div>' : '<p class="empty">수업 기록이 없습니다.</p>') + '</section>';
    html += exListCard(m, ses);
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
  // 최고 기록 꼬리표. 이 회원의 앞선 수업 기록을 넘었을 때만 나온다.
  V.prHtml = function (s, e) {
    var p = L.prOf(M.sessionsOf(s.memberId), s, e);
    return p ? '<span class="tag pr">최고 기록 · 이전 ' + esc(p.prevLabel) + '</span>' : '';
  };
  V.volText = function (e) { var v = L.entryVolume(e); return v ? '볼륨 ' + v.toLocaleString() + 'kg' : ''; };
  V.volTotalHtml = function (s) {
    var v = L.sessionVolume(s);
    return v ? '<b>총 볼륨(참고용) ' + v.toLocaleString() + 'kg</b><small>완료한 세트의 무게 × 횟수를 더한 값입니다. 맨몸·시간 운동은 빠집니다.</small>' : '';
  };
  V.entryCard = function (s, e) {
    var prev = M.prevRecord(s.memberId, e.name, s.id), ul = L.unitLabel(e.unit), X = NG.XI;
    return '<div class="ex" data-e="' + e.id + '"><div class="ex-h"><div class="ex-t">' + X.badge(e.part || '기타', 26) + '<span class="ex-n">' + esc(e.name) + '</span><span class="tag">' + esc(e.part || '기타') + '</span>' + X.eqTag(e.name, e.part, X.weightedOf(e)) +
      (e.src === 'ai' ? '<span class="tag ai">음성에서 찾음 · 확인 필요</span>' : '') + '<span id="pr-' + e.id + '">' + V.prHtml(s, e) + '</span></div><button class="link danger" data-act="delEntry" data-e="' + e.id + '">삭제</button></div>' +
      (prev ? '<div class="ex-prev">지난번(' + U.mdw(prev.at) + ') ' + esc(prev.text) + '</div>' : '') +
      (e.planNote ? '<div class="ex-prev">계획 근거: ' + esc(e.planNote) + '</div>' : '') +
      '<div class="sets-h"><span>세트</span><span>무게 kg</span><span>' + (ul === '회' ? '횟수' : '시간 ' + ul) + '</span><span>완료</span></div>' +
      (e.sets || []).map(function (st, i) { return setRow(e, st, i); }).join('') +
      '<div class="ex-f"><button class="link" data-act="addSet" data-e="' + e.id + '">+ 세트 추가</button>' + ((e.sets || []).length > 1 ? '<button class="link" data-act="delSet" data-e="' + e.id + '">마지막 세트 삭제</button>' : '') + '<span class="ex-vol" id="vol-' + e.id + '">' + V.volText(e) + '</span></div>' +
      '<div class="ex-links"><a class="link" href="#/ex/' + s.memberId + '/' + encodeURIComponent(e.name) + '">지난 기록·그래프</a><button class="link" data-act="renameEx" data-e="' + e.id + '">이름 수정</button></div>' +
      '<input class="ex-note" type="text" data-inp="enote" data-e="' + e.id + '" value="' + esc(e.note || '') + '" placeholder="이 운동 메모 (예: 무릎이 안쪽으로 모임)" aria-label="운동 메모">' +
      V.mediaHtml(s, e) + '</div>';
  };
  // 동작별 사진·영상: 찍기 단추와 찍은 것 목록
  V.mediaHtml = function (s, e) {
    var Md = NG.Media; if (!Md || s.imp) return '';
    var items = (e.media || []).map(function (x) {
      var src = Md.local(x.k) || Md.url(x.k), st = x.bad ? '<i class="mst bad">실패</i>' : x.up ? '' : '<i class="mst">올리는 중</i>';
      var th = x.t === 'v' ? '<video src="' + esc(src) + '#t=0.1" muted playsinline preload="metadata"></video><b class="mv">▶</b>' : '<img src="' + esc(src) + '" alt="" loading="lazy">';
      return '<span class="mth"><button class="mth-b" data-act="mediaView" data-k="' + esc(x.k) + '" data-t="' + x.t + '" aria-label="' + (x.t === 'v' ? '영상 보기' : '사진 보기') + '">' + th + st + '</button><button class="mth-x" data-act="mediaDel" data-e="' + e.id + '" data-k="' + esc(x.k) + '" aria-label="지우기">×</button></span>';
    }).join('');
    return '<div class="ex-media">' + items +
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="p">사진</button>' +
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="v">영상 10초</button></div>';
  };
  // 완료 표시가 하나도 없는 운동은 리포트의 '오늘 한 운동'에 나오지 않는다. 검토 화면에서 그 수를 알려 주고 한 번에 완료로 바꿀 수 있게 한다.
  V.undoneHtml = function (s) {
    if (s.imp) return '';
    var n = (s.entries || []).filter(function (e) { return NG.L.filledSets(e).length && !NG.L.filledSets(e).some(function (x) { return x.done; }); }).length;
    if (!n) return '';
    return '<div class="undone"><span>완료 표시가 없는 운동 ' + n + '개는 리포트의 “오늘 한 운동”에 나오지 않습니다. 한 세트는 왼쪽 동그라미를 눌러 완료로 바꿉니다.</span><button class="btn tonal sm" data-act="allDone">적힌 무게·횟수대로 모두 완료</button></div>';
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
    if (on) {
      var R0 = NG.Rec, sg = R0.segment ? R0.segment() : null, now = Date.now(), mm = NG.mmss || function () { return ''; };
      var okN = s.sttOk || 0, lost = s.sttLost || 0, sent = okN + lost;
      html = '<div class="rec on rec-live"><div class="rec-top"><span class="rec-badge"><i class="dot rec pulse"></i>REC</span><b class="rec-clock" id="rec-clock">' + (R0.startedAt() ? mm(now - R0.startedAt()) : '00:00') + '</b>' +
        '<span class="lv big" title="들어오는 소리 크기"><i id="rec-lv"></i></span><button class="btn ghost sm" data-act="recToggle">녹음 끄기</button></div>' +
        '<div class="rec-grid">' +
        '<div><span>다음 받아쓰기까지</span><b id="rec-next">' + (sg ? mm(sg.at + sg.len - now) : '-') + '</b></div>' +
        '<div><span>받아쓴 구간</span><b>' + okN + (pend ? '<small> · 대기 ' + pend + '</small>' : '') + '</b></div>' +
        '<div><span>받아쓴 글</span><b>' + chars.toLocaleString() + '<small>자</small></b></div>' +
        '<div><span>마지막 받아쓰기</span><b id="rec-last">' + (s.sttAt ? mm(now - s.sttAt) + ' 전' : '아직') + '</b></div>' +
        '</div>' +
        (lost ? '<p class="rec-err">받아쓰지 못하고 버린 구간 ' + lost + '개' + (sent ? ' (' + sent + '구간 중)' : '') + '</p>' : '') +
        (s.sttEmpty && okN && s.sttEmpty === okN ? '<p class="rec-err">보낸 구간이 모두 빈 글로 돌아왔습니다. 마이크 소리가 들어가는지 확인하세요.</p>' : '') +
        (!okN && !pend && sg && sg.n === 1 ? '<p class="hint">첫 받아쓰기는 녹음을 켜고 30초 뒤에 나옵니다. 그 뒤로는 3분마다 나옵니다.</p>' : '') +
        '</div>';
    }
    else html = '<div class="rec off"><span class="rec-l"><i class="dot off"></i>녹음 꺼짐</span><span class="rec-s">' + (chars ? '받아쓴 글 ' + chars.toLocaleString() + '자' : '녹음을 켜면 수업 내용을 받아씁니다.') + (pend ? ' · 전송 대기 ' + pend + '구간' : '') + '</span><button class="btn primary sm" data-act="recToggle">녹음 켜기</button></div>';
    var R = NG.Rec;
    if (on) {
      html += '<p class="rec-in"><span class="rec-in-t">입력: ' + esc(R.label() || '기본 마이크') + (R.fellBack() ? ' (고른 마이크를 찾지 못해 폰 마이크로 녹음 중)' : '') + '</span>' +
        '<button class="link" data-act="micSheet">마이크 바꾸기</button></p>';
      if (R.silent()) html += '<p class="rec-err">3분 넘게 소리가 들어오지 않습니다. 마이크 전원과 음소거를 확인하세요.</p>';
    } else {
      html += '<p class="rec-in"><span class="rec-in-t">입력: ' + (S.set.micId || S.set.micLabel ? esc(S.set.micLabel || '고른 마이크') : '자동(폰이 고름)') + '</span><button class="link" data-act="micSheet">마이크 고르기·시험</button></p>';
    }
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
      '<p class="hint">' + (s.autoEnd === false ? '자동 종료가 꺼져 있습니다. 끝나면 직접 종료하세요.'
        : !(m.consent && m.consent.auto) ? '시간이 끝나면 자동으로 종료합니다. 수업 확인은 검토 화면에서 남깁니다.'
        : M.consentTimeRule(m) ? '시간이 끝나면 자동으로 종료하고 수업 확인을 기록합니다.'
        : '시간이 끝나면 자동으로 종료합니다. 받아쓴 기록이 남아 있으면 수업 확인도 자동으로 기록합니다.') + '</p>' +
      '<p class="hint warn-t" id="wake-hint"' + (ui.noWake ? '' : ' hidden') + '>이 폰에서는 화면 꺼짐 방지가 동작하지 않습니다. 수업 중 화면이 꺼지면 녹음이 멈추니, 폰 설정에서 자동 잠금 시간을 길게 해 두세요.</p></section>';
    html += '<section class="card rec-card" id="recbar">' + V.recBar(s) + '</section>';
    html += '<section class="quick"><button class="btn tonal" data-act="voice">' + IC.mic + '<span>말로 기록</span></button><button class="btn tonal" data-act="memo"><span>메모 남기기</span></button></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    html += '<section class="card"><div class="card-h"><h2>오늘 운동</h2><span class="count" id="ex-count">' + (s.entries || []).length + '</span></div>' +
      (s.planFocus ? '<p class="focus">오늘 초점: ' + esc(s.planFocus) + '</p>' : '') +
      '<div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total">' + V.volTotalHtml(s) + '</p><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button></section>';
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
  // 수업 확인 카드 안쪽. 받아쓰기가 늦게 끝나 자동 확인이 뒤에 붙을 때 이 부분만 다시 그린다.
  V.confirmCardHtml = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, c = s.confirm;
    var html = '<div class="card-h"><h2>수업 확인</h2></div>';
    if (s.imp) {
      return html + '<div class="cf-row"><span class="cf-ic off"></span><div class="cf-main"><span class="cf-m off">옮긴 기록</span><span class="cf-d">다른 기록에서 옮겨 온 수업입니다. 수업 확인과 횟수 차감은 하지 않습니다.</span></div></div>';
    }
    if (c) {
      var why = c.m === 'auto' ? (c.cv >= 2 ? '회원이 처음에 서명한 자동 확인 동의(녹음하며 진행한 레슨은 수업 진행으로 간주)를 근거로 앱이 남긴 기록입니다. 그 수업에서 받은 서명은 아닙니다.' : '회원이 처음에 서명한 자동 확인 동의를 근거로 앱이 남긴 기록입니다. 그 수업에서 받은 서명은 아닙니다.')
        : c.m === 'sign' ? '이 수업이 끝난 뒤 회원이 화면에 직접 서명했습니다.'
        : c.m === 'paper' ? '종이 수업일지에 회원 서명을 받았다고 트레이너가 남긴 기록입니다. 서명 원본은 종이에 있습니다.'
        : '회원 서명 없이 트레이너가 확인한 기록입니다.';
      return html + '<div class="cf-row"><span class="cf-ic on">' + IC.check + '</span><div class="cf-main"><span class="cf-m">' + esc(L.confirmLabel(c.m)) + '</span><span class="cf-d">' + esc(confirmDetail(s)) + '</span></div></div>' +
        (c.m === 'sign' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(c.sig || '')) ? '<img class="sig-img" alt="회원 서명" src="' + esc(c.sig) + '">' : '') +
        (c.m === 'auto' && c.ev && c.ev.n ? '<p class="sub">근거로 남긴 받아쓴 기록: ' + c.ev.n + '구간 · ' + Number(c.ev.ch || 0).toLocaleString() + '자</p>' : '') +
        '<p class="hint">' + why + ' 횟수 1회가 차감되었습니다.</p>' +
        '<button class="link danger" data-act="unconfirm">확인 취소(차감 되돌리기)</button>';
    }
    html += '<div class="cf-row"><span class="cf-ic off"></span><div class="cf-main"><span class="cf-m off">아직 수업 확인이 없습니다</span><span class="cf-d">횟수도 차감되지 않았습니다.</span></div></div>';
    if (s.autoWait) html += '<p class="hint warn-t">받아쓰기가 끝나면 자동으로 확인합니다. 받아쓴 기록이 남지 않으면 아래에서 직접 확인해 주세요.</p>';
    else if (s.autoMiss) html += '<p class="hint warn-t">받아쓴 기록이 남지 않아 자동으로 확인하지 않았습니다. 아래에서 서명으로 확인해 주세요.</p>';
    html += '<div class="btn-col"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn tonal" data-act="confirmPaper">종이 서명으로 기록</button><button class="btn tonal" data-act="confirmTrainer">트레이너 확인으로 기록</button></div>' +
      '<p class="hint">' + (m.consent && m.consent.auto ? (M.consentOld(m) ? '동의 문구가 바뀌었습니다. 새 문구로 다시 받아 주세요. ' : '') : '회원에게 “수업 자동 확인” 동의를 한 번 받아 두면, 다음부터는 녹음하며 진행한 수업이 끝날 때 자동으로 기록됩니다. ') + '<a href="#/consent/' + m.id + '">동의 받기</a></p>';
    return html;
  };
  V.review = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, st = V.statusOf(s), txt = M.transcript(s);
    var html = topSub('일지 검토', '#/', '<span class="st-pill ' + st[0] + '">' + st[1] + '</span>', esc(m.name) + ' · ' + U.mdw(s.startAt) + ' ' + U.hm(s.startAt));
    html += '<main class="page review">';
    // 수업 확인
    html += '<section class="card" id="cf-card">' + V.confirmCardHtml(s) + '</section>';
    if (!s.imp) html += '<section class="card"><div class="card-h"><h2>AI 정리</h2></div><div id="ai-st">' + aiStateHtml(s) + '</div>' +
      (s.uncertain && s.uncertain.length ? '<div class="uncertain"><b>확인이 필요한 항목</b><ul>' + s.uncertain.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + '</section>';
    html += '<section class="card"><div class="card-h"><h2>' + (s.imp ? '그날 한 운동' : '오늘 한 운동') + '</h2><span class="count" id="ex-count">' + (s.entries || []).length + '</span></div><div id="undone">' + V.undoneHtml(s) + '</div><div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total">' + V.volTotalHtml(s) + '</p><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button></section>';
    html += '<section class="card"><h2>회원에게 보이는 내용</h2><p class="sub">아래 네 칸은 회원 리포트에 그대로 들어갑니다.</p>' +
      '<label class="fld"><span>코칭 포인트 (한 줄에 하나)</span>' + ta('coaching', s.coaching, '예: 스쿼트 내려갈 때 무릎이 안쪽으로 모이지 않게') + '</label>' +
      '<label class="fld"><span>회원 상태</span>' + ta('cond', s.cond, '예: 컨디션 보통. 어깨 뻐근함 있음.') + '</label>' +
      '<label class="fld"><span>숙제 (한 줄에 하나)</span>' + ta('homework', s.homework, '예: 하루 20분 걷기') + '</label>' +
      '<label class="fld"><span>회원에게 보내는 요약</span>' + ta('summary', s.summary, '오늘 수업 내용을 3~4문장으로', 3) + '</label></section>';
    html += '<section class="card private"><h2>트레이너 메모</h2><p class="sub">회원 리포트에 들어가지 않습니다.</p>' + ta('tnote', s.tnote, '다음 수업에서 확인할 점') +
      (s.memos && s.memos.length ? '<p class="sub">수업 중 메모</p>' + V.memosHtml(s) : '') + '</section>';
    if (!s.imp) html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2><span class="tag">' + (s.next && s.next.by === 'ai' ? 'AI 초안' : '규칙 초안') + '</span></div><div id="plan-edit">' + planEditHtml(s) + '</div>' +
      '<p class="hint">확정하면 회원에게 저장되고, 다음 수업을 시작할 때 자동으로 들어옵니다.</p></section>';
    if (!s.imp) html += '<section class="card">' + (s.mics && s.mics.length ? '<p class="hint">녹음 입력: ' + esc(s.mics.join(' → ')) + (s.micFell ? ' · 고른 마이크' + (s.micWant ? '(' + esc(s.micWant) + ')' : '') + '를 찾지 못해 폰 마이크로 녹음한 구간이 있습니다.' : '') + (s.autoExt ? ' · 말소리가 이어져 수업 시간을 ' + s.autoExt + '분 자동 연장' : '') + (s.recIssue ? ' · 녹음 중 소리가 안 들어온다는 알림 ' + s.recIssue + '번' : '') + '</p>' : (s.rec ? '<p class="hint">녹음 입력: 이 수업은 기록이 없습니다(1.7.3 이전 수업).</p>' : '')) + '<details><summary>받아쓴 원문 (' + txt.length.toLocaleString() + '자' + (s.sttLost ? ' · 받아쓰지 못한 구간 ' + s.sttLost + '개' : '') + ')</summary><p class="tx">' + (txt ? esc(txt) : '받아쓴 내용이 없습니다.') + '</p></details></section>';
    html += '<section class="card"><button class="link danger" data-act="delSession">이 수업 기록 삭제</button></section>';
    var lm = M.member(s.memberId), live = s.status === 'done' && lm && !lm.sample && M.liveLogOk(lm) && lm.rid && lm.ridSharedAt;
    if (live) html += '<p class="hint" style="padding:0 4px 8px">이 회원에게는 운동일지 주소를 ' + U.ymd(lm.ridSharedAt) + '에 보냈습니다. 이 수업도 같은 주소에 자동으로 올라가니 다시 보내지 않아도 됩니다.' + (lm.ridErr ? ' 지금은 올리지 못한 상태입니다(' + esc(lm.ridErr) + '). 회원 화면에서 다시 올릴 수 있습니다.' : '') + '</p>';
    html += '</main><footer class="foot two">' + (s.status === 'done'
      ? '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="share">' + (live ? '주소 다시 보내기' : '회원에게 보내기') + '</button>'
      : '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="finalize">일지 확정</button>') + '</footer>';
    return html;
  };
  V.aiStateHtml = aiStateHtml; V.planEditHtml = planEditHtml;

  // ---------- 기록 ----------
  V.log = function () {
    var hasImp = S.sessions.some(function (s) { return s.imp; });
    var f = ui.logf === 'imp' && !hasImp ? 'all' : ui.logf, list = S.sessions.filter(function (s) { return f === 'all' || (f === 'imp' ? !!s.imp : s.status === f && !s.imp); }).sort(function (a, b) { return b.startAt - a.startAt; });
    var chips = [['all', '전체'], ['draft', '검토 필요'], ['done', '확정']], leg = [['live', '진행 중'], ['warn', '검토 필요'], ['ok', '확정']];
    if (hasImp) { chips.push(['imp', '옮긴 기록']); leg.push(['old', '옮긴 기록']); }
    return topMain() + '<main class="page"><section class="card"><div class="card-h"><h2>수업 기록</h2>' + legend(leg) + '</div>' +
      '<div class="chips">' + chips.map(function (c) { return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-act="logf" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (list.length ? '<div class="rows">' + list.slice(0, 200).map(function (s) { return sesRow(s); }).join('') + '</div>' : '<p class="empty">해당하는 수업이 없습니다.</p>') + '</section></main>' + tabs('log');
  };

  // ---------- 기간 리포트 ----------
  V.period = function (m) {
    var weeks = ui.weeks, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(m.id), M.inbodyOf(m.id), from, to);
    var maxSets = 1; Object.keys(st.partSets).forEach(function (k) { if (st.partSets[k] > maxSets) maxSets = st.partSets[k]; });
    var html = topSub('기간 리포트', '#/member/' + m.id, '', esc(m.name));
    html += '<main class="page"><section class="card"><h2>기간</h2><div class="chips">' + [4, 8, 12].map(function (w) { return '<button class="chip' + (weeks === w ? ' on' : '') + '" data-act="weeks" data-v="' + w + '">최근 ' + w + '주</button>'; }).join('') + '</div><p class="sub">' + U.ymd(from) + ' ~ ' + U.ymd(to) + '</p></section>';
    html += '<section class="card"><div class="stat-row wide"><div class="stat"><span class="stat-l">수업</span><span class="stat-v">' + st.count + '<small>회</small></span></div><div class="stat"><span class="stat-l">수업 시간</span><span class="stat-v sm">' + st.minutes + '<small>분</small></span></div><div class="stat"><span class="stat-l">총 볼륨(참고용)</span><span class="stat-v sm">' + st.volume.toLocaleString() + '<small>kg</small></span></div></div><p class="hint">총 볼륨은 완료한 세트의 무게 × 횟수를 더한 값입니다. 맨몸·시간 운동은 빠집니다.</p></section>';
    html += '<section class="card"><h2>부위별 세트 수</h2>' + (Object.keys(st.partSets).length ? '<div class="bars">' + Object.keys(st.partSets).sort(function (a, b) { return st.partSets[b] - st.partSets[a]; }).map(function (k) {
      return '<div class="hbar"><span class="hb-l">' + esc(k) + '</span><span class="hb-t"><i style="width:' + Math.round(st.partSets[k] / maxSets * 100) + '%"></i></span><span class="hb-v">' + st.partSets[k] + '</span></div>';
    }).join('') + '</div>' : '<p class="empty">이 기간에 완료한 세트가 없습니다.</p>') + '</section>';
    html += '<section class="card"><h2>주요 운동 무게 변화</h2>' + (st.exercises.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>운동</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' + st.exercises.map(function (x) {
      return '<tr><td><a class="link" href="#/ex/' + m.id + '/' + encodeURIComponent(x.name) + '">' + esc(x.name) + '</a></td><td>' + (x.first ? U.fnum(x.first) + 'kg' : '-') + '</td><td>' + (x.last ? U.fnum(x.last) + 'kg' : '-') + '</td><td>' + (x.first && x.last ? L.delta(x.last, x.first) : '-') + '</td></tr>';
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
    function sec(title, body) { return '<div class="cs"><h3>' + title + '</h3>' + body + '</div>'; }
    function row(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
    return topSub('수업 기록 이용 동의', '#/member/' + m.id, '', esc(m.name)) +
      '<main class="page"><section class="card consent">' +
      '<p class="cs-lead">' + esc(L.CONSENT_LEAD) + '</p>' +
      '<p class="sub">회원이 아래 글을 끝까지 읽고 서명하면 맨 아래 “동의하고 시작” 단추가 켜집니다. 동의하지 않으면 단추를 누르지 않고 이 화면을 닫으면 됩니다. 그때는 녹음 없이 트레이너가 손으로 기록하고, 수업이 끝날 때 종이 수업일지에 서명합니다.</p>' +
      (M.consentOld(m) ? '<p class="hint warn-t">예전 문구로 받은 동의가 있습니다(' + U.ymd(m.consent.at) + '). 아래 새 문구로 다시 받으면 새 문구 기준으로 바뀝니다.</p>' : '') +
      sec('1. 수업 녹음과 글 기록', '<ul><li>수업 중 음성을 녹음해 글로 변환하고, AI가 수업일지 초안을 정리합니다.</li><li>정리된 기록은 회원님의 정확한 운동 빈도·강도 설정, 운동 목적에 맞춘 프로그램 구성, 부상 방지, 체력과 신체 능력 향상에만 사용합니다.</li><li>녹음 파일은 글로 변환되는 즉시 파기하며, 정리된 수업 기록만 남깁니다. 인터넷이 끊겨 변환하지 못한 녹음도 3일이 지나면 파기합니다.</li><li>받아쓴 글과 수업 시각은 담당 트레이너의 업무용 기기에 보관합니다.</li></ul>') +
      sec('2. 건강 관련 내용 기록', '<ul><li>수업 중 말씀하신 통증·부상 관련 내용을 수업일지에 기록합니다.</li><li>안전을 위해 몸 상태는 트레이너에게 직접 말씀해 주세요.</li></ul>') +
      sec('3. 수업 자동 확인', '<ul><li>녹음하며 진행한 레슨은 수업 진행으로 간주하는 데 동의합니다.</li><li>수업 시간이 끝나면 매번 서명하지 않아도 수업 1회가 확인되고 횟수에서 차감됩니다.</li><li>근거로 수업 시작·종료 시각, 회차, 받아쓴 기록을 보관합니다.</li><li>받아쓴 기록이 남지 않은 수업은 자동으로 확인하지 않고 서명으로 확인합니다.</li><li>기록이 사실과 다르면 담당 트레이너나 데스크에 알려 정정할 수 있습니다.</li></ul>') +
      sec('4. 회원 전용 운동일지 주소', '<ul><li>운동일지를 회원님 전용 주소 하나로 한 번 보내 드립니다. 수업이 끝날 때마다 같은 주소의 내용이 새 기록으로 바뀌며, 따로 알림은 가지 않습니다.</li><li>이 주소에는 회원님 이름, 운동 기록, 수업 요약, 다음 수업 계획이 들어가고, 2번 항목의 건강 관련 내용도 들어갈 수 있습니다.</li><li>주소를 아는 사람은 누구나 볼 수 있으니 다른 사람에게 전달하지 마세요. 그만 받으시려면 말씀해 주시면 주소와 내용을 지웁니다.</li></ul>') +
      sec('5. 운동 자세 사진·영상', '<ul><li>수업 중 자세 확인을 위해 운동 동작 사진과 10초 이내의 짧은 영상을 찍어 4번 운동일지에 올립니다. 얼굴이 함께 찍힐 수 있습니다.</li><li>사진·영상은 운동일지 주소를 아는 사람이 볼 수 있습니다. 찍지 않기를 원하시거나 지워 달라고 하시면 지웁니다.</li></ul>') +
      '<details class="cs-more"><summary>국외 처리 업체 안내 (개인정보 보호법 제28조의8)</summary><dl class="kv">' +
      row('이전받는 자와 국가', 'Groq, Inc.(미국): 녹음을 글로 바꿉니다.<br>Anthropic, PBC(미국): 받아쓴 글로 수업일지 초안을 정리합니다.<br>Cloudflare, Inc.(미국): 위 두 업체로 가는 전송을 중계하고, 4번 운동일지 내용과 5번 사진·영상을 보관합니다.') +
      row('이전되는 항목', '수업 음성, 받아쓴 글, 운동 기록, 수업 중 메모, 회원 목표·주의사항, 운동 자세 사진·영상. 음성과 글을 정리하는 업체에는 회원 이름과 연락처를 보내지 않습니다. 4번 운동일지에는 회원 이름이 함께 보관됩니다.') +
      row('이전 시기와 방법', '수업 중 3~5분 녹음 구간이 끝날 때마다, 수업이 끝나 일지를 정리할 때, 일지를 확정하거나 운동일지를 보낼 때 암호화된 인터넷 통신(HTTPS)으로 보냅니다.') +
      row('이용 목적과 보유 기간', '받아쓰기와 수업일지 정리에만 쓰며, 처리한 뒤 각 업체의 정책에 따라 지웁니다. 4번 운동일지 내용과 5번 사진·영상은 회원님이 지워 달라고 하시거나 주소를 끌 때까지 보관합니다.') +
      row('거부 방법과 결과', '“동의하고 시작”을 누르지 않으면 보내지 않습니다. 그때는 녹음하지 않고 트레이너가 손으로 기록하며, 수업 확인은 종이 수업일지 서명으로 합니다. 동의한 뒤에도 담당 트레이너나 데스크에 말씀하시면 언제든 철회할 수 있습니다.') +
      '</dl></details>' +
      sec('보관과 권리', '<ul><li>기록은 담당 트레이너의 업무용 기기에 저장됩니다.</li><li>언제든 열람·정정·삭제를 요청하거나 동의를 철회할 수 있습니다.</li></ul>') +
      sec('회원 서명', '<p class="sub">' + esc(m.name) + ' 회원 본인이 아래 칸에 서명해 주세요.</p><div class="sign-wrap"><canvas id="sign" class="sign" aria-label="서명 칸"></canvas><span class="sign-ph">여기에 서명</span></div><button class="link" data-act="signClear">서명 지우기</button>') +
      '<p class="hint" id="cs-end">동의 문구 ' + L.CONSENT_VER + '판 · 끝까지 읽었습니다.</p></section></main>' +
      '<footer class="foot"><button class="btn primary big wide" id="cs-go" data-act="csSave" data-id="' + m.id + '" disabled>끝까지 내려 읽어 주세요</button></footer>';
  };

  // ---------- 설정 ----------
  function connRow(label, r) {
    var cls = r == null ? 'off' : r.ok ? 'good' : 'bad';
    return '<div class="conn"><span class="conn-l">' + label + '</span><span class="conn-v"><i class="dot ' + cls + '"></i>' + (r == null ? '확인 전' : esc(r.msg)) + '</span></div>';
  }
  // 내셔널짐 CRM 연결: 수업 차감·취소를 CRM에 알리고, CRM의 등록 횟수를 받아 온다
  function crmCard() {
    var C = NG.CRM; if (!C) return '';
    var c = C.conf(), n = C.pendingCount(), bad = C.stuck();
    var st = !C.on() ? '<span class="conn-v">연결 안 함</span>' : bad.length ? '<span class="conn-v"><i class="dot bad"></i>보내지 못한 수업 ' + bad.length + '건 · ' + esc(bad[0].err || '') + '</span>' : n ? '<span class="conn-v"><i class="dot off"></i>보낼 수업 ' + n + '건</span>' : '<span class="conn-v"><i class="dot good"></i>모두 보냄</span>';
    return '<section class="card"><div class="card-h"><h2>내셔널짐 CRM 연결</h2>' + (C.on() ? '<button class="btn ghost sm" data-act="crmPing">연결 확인</button>' : '') + '</div>' +
      '<p class="sub">회원 정보에 CRM 회원번호를 넣은 회원만 주고받습니다. 수업을 확정하면 CRM에 1회 차감을, 확정을 되돌리거나 지우면 차감 취소를 보냅니다. 회원 화면을 열면 CRM의 등록 횟수를 받아 이 앱의 등록 횟수를 맞춥니다.</p>' +
      '<label class="fld"><span>CRM 주소</span><input type="url" id="crm-url" placeholder="https://" autocomplete="off" value="' + esc(c.url) + '"></label>' +
      '<label class="fld"><span>연결 열쇠' + (c.hasKey ? ' (넣어 둠 · 바꿀 때만 입력)' : '') + '</span><input type="password" id="crm-key" autocomplete="off" placeholder="' + (c.hasKey ? '••••••••' : 'CRM에서 받은 열쇠') + '"></label>' +
      '<div class="conn"><span class="conn-l">상태</span>' + st + '</div>' +
      '<div class="btn-row"><button class="btn tonal" data-act="crmSave">저장</button>' + (bad.length || n ? '<button class="btn tonal" data-act="crmRetry">다시 보내기</button>' : '') + (c.url ? '<button class="btn ghost" data-act="crmOff">연결 끊기</button>' : '') + '</div>' +
      '<p class="hint">연결 열쇠는 이 기기에만 두고 백업 파일에 담지 않습니다. 폰을 바꾸면 다시 넣으세요.</p></section>';
  }
  V.crmCard = crmCard;
  // 지점 인바디 PC 연결: 공용 PC 프로그램이 올린 측정값을 받아 회원 인바디 기록에 넣는다
  function ibCard() {
    var I = NG.IB; if (!I) return '';
    var cs = I.codes();
    var rows = cs.map(function (c) {
      var st = c.err ? '<i class="dot bad"></i>' + esc(c.err) : c.at ? '<i class="dot good"></i>측정 ' + c.n + '건 · ' + U.hm(c.at) + ' 받음' : '<i class="dot off"></i>아직 받지 않음';
      return '<div class="conn ib-conn"><span class="conn-l">' + esc(c.branch || '지점 이름 받기 전') + '</span><span class="conn-v">' + st + '</span><button class="link danger" data-act="ibOff" data-v="' + esc(c.id) + '">빼기</button></div>';
    }).join('');
    return '<section class="card"><div class="card-h"><h2>인바디 자동 받기</h2>' + (cs.length ? '<button class="btn ghost sm" data-act="ibFetch">지금 받기</button>' : '') + '</div>' +
      '<p class="sub">지점 공용 PC에서 인바디를 재면 측정값이 이 앱으로 들어옵니다. 인바디에 넣은 휴대폰 번호로 회원을 찾아 넣고, 없는 사람은 회원으로 자동 등록합니다.</p>' +
      (rows || '<p class="empty">연결한 지점이 없습니다.</p>') +
      (cs.length < 3 ? '<label class="fld"><span>' + (cs.length ? '지점 더 연결' : '지점 연결 코드') + '</span><input type="text" id="ib-code" placeholder="NGIB1. 로 시작하는 코드" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="btn-row"><button class="btn primary" data-act="ibAdd">연결</button></div>' : '') +
      '<p class="hint">' + (NG.Auth && NG.Auth.token() ? '로그인한 폰 한 대에서 지점마다 한 번만 넣으면, 다른 선생님 폰은 앱을 열 때 저절로 연결됩니다.' : '저장 서버 업데이트 뒤 로그인하면, 한 폰에서 넣은 코드가 다른 선생님 폰에도 저절로 연결됩니다. 그 전에는 폰마다 넣어야 합니다.') + ' 코드는 공용 PC 인바디 프로그램 폴더의 연결 코드 파일에 있습니다.</p></section>';
  }
  V.ibCard = ibCard;
  // 오늘 화면: 회원에게 아직 넣지 못한 인바디 측정
  function ibRow(p) {
    var why = p.reason === 'many' ? '같은 번호·이름 회원 여러 명' : p.reason === 'gone' ? '이 폰에서 지운 회원' : '이름·번호 없음';
    return '<div class="row ib-row"><span class="row-main"><span class="row-t">' + esc(p.name || '이름 없음') + (p.tail ? ' · ' + esc(p.tail) : '') + '</span><span class="row-s">' + esc(p.date.slice(5).replace('-', '/')) + (p.time ? ' ' + esc(p.time.slice(0, 5)) : '') + (p.branch ? ' · ' + esc(p.branch) : '') + ' · ' + why + '</span></span>' +
      '<span class="row-r ib-act"><button class="btn tonal sm" data-act="ibPick" data-v="' + esc(p.k) + '">회원 고르기</button><button class="link" data-act="ibHide" data-v="' + esc(p.k) + '">숨기기</button></span></div>';
  }
  function ibInbox() {
    var I = NG.IB; if (!I || !I.on()) return '';
    var p = I.pending(), n = p.mine.length + p.none.length;
    if (!n) return '';
    return '<section class="card"><div class="card-h"><h2>인바디 대기함</h2><span class="count warn">' + n + '</span></div>' +
      '<p class="sub">누구에게 넣을지 정하지 못한 측정입니다. “회원 고르기”에서 회원을 고르거나 새로 등록합니다.</p>' +
      '<div class="rows">' + p.mine.concat(p.none).map(ibRow).join('') + '</div>' +
      '</section>';
  }
  V.ibInbox = ibInbox;
  V.settings = function () {
    var st = S.set, hasSample = S.members.some(function (m) { return m.sample; });
    var seg = [180, 300], use = NG.AI.usage();
    return topMain() + '<main class="page">' + moveCard() + acctCard() +
      '<section class="card"><h2>트레이너</h2><label class="fld"><span>이름</span><input type="text" data-inp="set" data-k="trainer" value="' + esc(st.trainer || '') + '" maxlength="20"></label><label class="fld"><span>지점</span><input type="text" data-inp="set" data-k="branch" value="' + esc(st.branch || '') + '" maxlength="20"></label></section>' +
      '<section class="card"><h2>수업</h2><label class="fld"><span>수업 시간(분)</span><input type="text" inputmode="numeric" data-inp="set" data-k="lessonMin" value="' + esc(st.lessonMin) + '"></label><p class="hint">자동 확인 흐름을 바로 보려면 1로 바꾸고 수업을 시작하면 1분 뒤 자동 종료됩니다. 확인 후 50으로 되돌리세요.</p>' +
      '<div class="tog"><span>시간이 끝나면 자동 종료</span><button class="switch' + (st.autoEnd !== false ? ' on' : '') + '" data-act="setToggle" data-k="autoEnd" role="switch" aria-checked="' + (st.autoEnd !== false) + '"><i></i></button></div>' +
      '<div class="tog"><span>수업 시작 때 녹음 자동 시작<small>녹음에 동의한 회원만</small></span><button class="switch' + (st.recOn !== false ? ' on' : '') + '" data-act="setToggle" data-k="recOn" role="switch" aria-checked="' + (st.recOn !== false) + '"><i></i></button></div>' +
      '<div class="fld"><span>녹음 구간 길이</span><div class="chips">' + seg.map(function (v) { return '<button class="chip' + (Number(st.segSec) === v ? ' on' : '') + '" data-act="segSec" data-v="' + v + '">' + (v / 60) + '분</button>'; }).join('') + '</div></div><p class="hint">구간이 끝날 때마다 받아쓰기로 보냅니다. 3분은 글이 더 빨리 올라오고, 5분은 서버 호출 수가 줄어듭니다.</p></section>' +
      '<section class="card"><div class="card-h"><h2>마이크</h2><button class="btn ghost sm" data-act="micSheet">고르기·시험</button></div>' +
      '<div class="conn"><span class="conn-l">녹음 입력</span><span class="conn-v">' + (st.micId || st.micLabel ? esc(st.micLabel || '고른 마이크') : '자동(폰이 고름)') + '</span></div>' +
      '<div class="tog"><span>녹음이 끊기거나 소리가 안 들어오면 알림<small>소리와 진동으로 알립니다. 진동은 안드로이드만 됩니다.</small></span><button class="switch' + (st.beep !== false ? ' on' : '') + '" data-act="setToggle" data-k="beep" role="switch" aria-checked="' + (st.beep !== false) + '"><i></i></button></div>' +
      '<p class="hint">무선 마이크를 쓸 때: 수신기를 폰에 꽂고 “고르기·시험”에서 그 마이크를 고른 뒤 3초 녹음으로 소리를 확인하세요. 수업 중에는 폰을 한 곳에 두고 이 앱 화면을 켜 둡니다. 수업 화면의 “입력”에 지금 녹음 중인 마이크 이름이 나옵니다.</p></section>' +
      '<section class="card"><div class="card-h"><h2>연결 상태</h2><button class="btn ghost sm" data-act="connCheck"' + (ui.conn.busy ? ' disabled' : '') + '>' + (ui.conn.busy ? '확인 중' : '연결 확인') + '</button></div>' + connRow('받아쓰기 서버', ui.conn.stt) + connRow('AI 정리 서버', ui.conn.ai) +
      '<div class="legend"><span><i class="dot good"></i>준비됨</span><span><i class="dot bad"></i>문제 있음</span><span><i class="dot off"></i>확인 전</span></div><div class="conn"><span class="conn-l">오늘 이 기기 사용량</span><span class="conn-v">받아쓰기 ' + use.stt + ' / ' + use.sttCap + '회 · AI 정리 ' + use.ai + ' / ' + use.aiCap + '회</span></div>' +
      '<p class="hint">피티앤골프 앱과 같은 서버를 쓰고, 서버의 하루 한도도 함께 씁니다. 그 한도를 이 앱이 다 쓰지 않도록 기기마다 하루 사용 횟수를 위 숫자까지로 막아 두었습니다. AI 확인은 짧은 호출을 1~2회 사용합니다.</p></section>' +
      crmCard() + ibCard() +
      '<section class="card"><h2>자료</h2><p class="sub">회원 ' + S.members.length + '명 · 수업 ' + S.sessions.length + '건 · 이 기기에만 저장됨' + (ui.persisted === true ? ' · 저장소 보호 켜짐' : ui.persisted === false ? ' · 저장소 보호 꺼짐' : '') + '</p>' +
      '<div class="btn-col"><button class="btn tonal" data-act="exportData">백업 파일 내보내기</button><button class="btn tonal" data-act="importData">백업 파일 가져오기</button><button class="btn tonal" data-act="mergeData">백업 파일 합치기</button><button class="btn tonal" data-act="tableSheet">표로 지난 기록 가져오기</button>' +
      (hasSample ? '<button class="btn ghost" data-act="sampleRemove">샘플 회원 지우기</button>' : '<button class="btn ghost" data-act="sampleLoad">샘플 회원 불러오기</button>') + '</div>' +
      '<input type="file" id="imp-file" accept="application/json,.json" hidden><input type="file" id="mrg-file" accept="application/json,.json" hidden>' +
      '<p class="hint">가져오기는 이 기기의 자료를 백업 파일 내용으로 바꿉니다. 합치기는 이 기기의 자료를 그대로 두고 백업 파일의 회원과 수업을 더합니다. 표로 가져오기는 스프레드시트의 지난 운동 기록을 옮긴 기록으로 넣습니다.</p><p class="hint">폰을 바꾸거나 브라우저 자료를 지우면 기록이 사라집니다. 주 1회 백업 파일을 내보내 두세요. 아이폰은 사파리와 홈 화면 앱의 자료가 따로 저장되니, 홈 화면에 추가한 뒤 그 아이콘으로 연 앱에서만 쓰세요.</p></section>' +
      '<section class="card"><h2>앱</h2><p class="sub">내셔널짐 PT 수업일지 v' + NG.VER + '</p><div class="btn-col"><a class="btn tonal" href="#/help">사용법</a><button class="btn ghost" data-act="updateCheck">새 버전 확인</button></div></section>' +
      '</main>' + tabs('settings');
  };

  // ---------- 사용법 ----------
  V.help = function () {
    function sec(t, items) { return '<section class="card"><h2>' + t + '</h2><ol class="help">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></section>'; }
    return topSub('사용법', '#/settings') + '<main class="page">' +
      sec('수업 한 번의 흐름', ['오늘 화면에서 “수업 시작”을 누르고 회원을 고릅니다.', '타이머가 돌고, 녹음에 동의한 회원이면 녹음이 시작됩니다. 폰은 화면을 켠 채 가까이에 둡니다.', '운동은 “운동 추가”로 고르거나 “말로 기록”으로 말해서 넣습니다. 세트를 마치면 완료 표시를 누릅니다.', '수업 시간이 끝나면 자동으로 종료됩니다. 자동 확인에 동의한 회원은 수업 확인과 횟수 차감이 바로 남습니다.', '검토 화면에서 AI가 정리한 초안을 고치고 “일지 확정”을 누릅니다.', '“회원에게 보내기”로 카카오톡에 리포트 링크를 보냅니다.']) +
      sec('말로 기록', ['“벤치프레스 60킬로 10회 3세트”처럼 운동 이름, 무게, 횟수, 세트 순서로 말합니다.', '여러 운동은 “하고”로 이어 말해도 됩니다.', '읽은 결과를 확인한 뒤 “추가”를 누릅니다. 계획에 있던 운동이면 그 세트가 완료로 채워집니다.', '말 대신 같은 형식으로 글자를 쳐도 됩니다.']) +
      sec('수업 확인 방식', ['자동 확인: 회원이 처음 한 번 동의서에 서명하면, 이후 녹음하며 진행한 수업이 끝날 때 앱이 자동으로 기록합니다. 받아쓴 기록이 남지 않은 수업은 자동으로 확인하지 않습니다.', '회원 직접 서명: 수업이 끝난 뒤 검토 화면에서 회원이 화면에 서명합니다.', '종이 서명: 종이 수업일지에 서명을 받고, 검토 화면에서 “종이 서명으로 기록”을 누릅니다. 동의하지 않은 회원은 이 방식으로 합니다.', '트레이너 확인: 서명 없이 트레이너가 확인 처리합니다.', '네 방식은 기록과 리포트에 서로 다른 이름으로 남습니다.']) +
      sec('무선 마이크', ['수신기를 폰에 꽂은 뒤 설정 → 마이크 → “고르기·시험”에서 목록에 나온 그 마이크를 고릅니다.', '“3초 녹음해서 듣기”로 소리가 마이크에서 들어오는지 확인합니다. 마이크를 손으로 톡톡 쳤을 때 크게 들리면 그 마이크로 녹음되는 것입니다.', '목록에 수신기가 나오지 않거나 폰 마이크 소리만 들리면 그 폰의 브라우저가 수신기를 받지 못하는 것입니다. 이때는 폰 마이크로 녹음됩니다.', '수업 중에는 폰을 한 곳에 두고 이 앱 화면을 켜 둡니다. 수업 화면의 “입력”에 지금 녹음 중인 마이크 이름과 소리 크기가 나옵니다.', '수신기가 빠지거나 3분 넘게 소리가 들어오지 않으면 화면과 소리로 알립니다. 폰에서 멀리 있으면 알림을 못 들을 수 있으니, 수업 사이에 화면을 한 번 확인하세요.', '송신기 전원이 꺼지거나 음소거가 되어도 폰은 녹음을 계속합니다. 이때는 받아쓴 글이 늘지 않습니다.']) +
      sec('종목 기록 보기', ['운동 카드나 회원 화면의 “종목별 기록”에서 종목을 누르면 날짜별 그래프와 최고 기록이 나옵니다.', '앞선 기록을 넘은 날에는 “최고 기록” 표시가 붙습니다. 완료 표시한 세트만 셉니다.', '총 볼륨은 완료한 세트의 무게 × 횟수를 더한 참고용 값입니다.', '직접 추가한 운동의 이름이 틀렸으면 “이름 수정”으로 고칩니다. 지난 기록까지 함께 바꿀 수 있습니다.']) +
      sec('녹음이 잘 되게 하려면', ['크롬(안드로이드)이나 사파리(아이폰)에서 열고 마이크를 허용합니다. 카카오톡 안에서 연 화면은 녹음이 안 될 수 있습니다.', '수업 중에는 이 화면을 켜 둡니다. 다른 앱으로 넘어가거나 화면이 꺼지면 녹음이 멈출 수 있습니다.', '옷깃에 다는 무선 마이크를 쓰면 폰을 들고 다니지 않아도 됩니다. 쓰는 방법은 아래 “무선 마이크”에 있습니다.', '녹음이 안 되는 상황에서도 손 입력과 메모만으로 일지를 만들 수 있습니다.', '받아쓰기와 AI 정리는 피티앤골프 앱과 같은 서버를 쓰기 때문에, 이 기기에서 하루에 받아쓰기 ' + NG.AI.usage().sttCap + '회, AI 정리 ' + NG.AI.usage().aiCap + '회까지만 씁니다. 다 쓰면 그날은 손으로 입력하고 다음 날 다시 쓸 수 있습니다. 오늘 쓴 횟수는 설정의 “연결 상태”에 보입니다.']) +
      sec('로그인', ['이름을 고르고 비밀번호를 넣습니다. 처음에는 이름을 누르면 바로 비밀번호를 정하는 화면이 나옵니다.', '비밀번호를 잊으면 대표님(최현승) 계정의 설정 → 로그인 → 선생님 비밀번호 초기화로 풀고, 다음 로그인 때 새로 정합니다.', '한 번 로그인하면 30일 동안 다시 묻지 않습니다. 앱을 열 때마다 기간이 다시 늘어납니다.', '비밀번호를 10번 틀리면 10분 동안 그 이름으로 로그인할 수 없습니다.', '비밀번호는 설정 → 로그인 → 비밀번호 바꾸기에서 바꿉니다. 바꾸면 다른 폰에 로그인해 둔 것은 풀립니다.', '로그아웃해도 이 폰의 자료는 지워지지 않습니다.']) +
      sec('인바디 자동 받기', ['지점 공용 PC의 인바디 결과를 이 앱으로 받습니다. 로그인한 폰 한 대에서 설정 → 인바디 자동 받기에 지점 연결 코드(NGIB1. 로 시작)를 한 번 넣으면, 로그인한 다른 선생님 폰은 앱을 열 때 저절로 연결됩니다.', '인바디를 잴 때 ID나 휴대폰 칸에 회원 휴대폰 번호를 넣습니다. 회원 정보의 휴대폰 번호와 숫자가 같으면 같은 회원으로 봅니다.', '번호가 같은 회원이 있으면 그 회원 인바디 기록에 바로 들어가고, 없으면 그 사람을 회원으로 자동 등록합니다. 자동 등록한 사람은 회원 목록에 “인바디 등록” 표시가 붙고, 수업을 하거나 횟수를 등록하면 수업 회원으로 옮겨집니다.', '같은 번호 회원이 여러 명이거나, 이 폰에서 지운 회원이거나, 이름·번호가 모두 없으면 오늘 화면의 인바디 대기함에 모입니다. “회원 고르기”로 넣거나 새로 등록하고, “숨기기”로 치웁니다.', '앱을 열 때, 오늘·회원 화면을 열 때 받아 옵니다. 바로 받으려면 설정의 “지금 받기”를 누릅니다.', '자동으로 들어온 기록이나 자동 등록한 회원을 지우면 다시 들어오지 않습니다.']) +
      sec('홈 화면에 추가', ['안드로이드 크롬: 오른쪽 위 메뉴 → “홈 화면에 추가”.', '아이폰 사파리: 아래 공유 버튼 → “홈 화면에 추가”.', '홈 화면 아이콘으로 열면 주소창 없이 앱처럼 열리고 자료가 더 안전하게 유지됩니다.', '아이폰은 사파리에서 쓰던 자료가 홈 화면 앱으로 넘어오지 않습니다. 처음부터 홈 화면 아이콘으로 열어 시작하세요. 이미 사파리에서 입력했다면 설정 → 백업 파일 내보내기 후, 홈 화면 앱에서 가져오기를 하면 됩니다.', '같은 폰에서 창 두 개로 동시에 열면 한쪽은 멈춥니다. 한 창에서만 쓰세요.']) +
      sec('자료 보관', ['회원과 수업 자료는 이 기기 안에만 저장됩니다. 다른 폰에서는 보이지 않습니다. 예외: 운동일지 주소를 보낸 회원은 확정한 수업 최근 20개가 저장 서버에 올라갑니다(주소를 아는 사람만 열람).', '설정 → “백업 파일 내보내기”로 주 1회 파일을 받아 두세요.', '폰을 바꿀 때는 새 폰에서 “백업 파일 가져오기”를 하면 됩니다.', '“백업 파일 합치기”는 이 기기의 자료를 지우지 않고 다른 기기의 백업을 더합니다.', '“표로 지난 기록 가져오기”는 스프레드시트의 지난 운동 기록을 옮긴 기록으로 넣습니다. 옮긴 기록은 수업 확인과 횟수 차감을 하지 않습니다.']) +
      '</main>';
  };

  // ---------- 종목 상세 ----------
  function exChart(rows, unit) {
    var W = 320, H = 150, L0 = 52, R0 = 12, T0 = 12, B0 = 24, n = rows.length;
    var vs = rows.map(function (r) { return r.v; }), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), rg = (mx - mn) || 1;
    var px = function (i) { return L0 + (n === 1 ? (W - L0 - R0) / 2 : i * (W - L0 - R0) / (n - 1)); };
    var py = function (v) { return mx === mn ? T0 + (H - T0 - B0) / 2 : T0 + (1 - (v - mn) / rg) * (H - T0 - B0); };
    var pts = rows.map(function (r, i) { return px(i).toFixed(1) + ',' + py(r.v).toFixed(1); });
    return '<svg class="xc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="날짜별 기록 그래프">' +
      '<line class="xc-grid" x1="' + L0 + '" y1="' + T0 + '" x2="' + (W - R0) + '" y2="' + T0 + '"/><line class="xc-grid" x1="' + L0 + '" y1="' + (H - B0) + '" x2="' + (W - R0) + '" y2="' + (H - B0) + '"/>' +
      '<text class="xc-t" x="' + (L0 - 8) + '" y="' + (T0 + 4) + '" text-anchor="end">' + U.fnum(mx) + unit + '</text>' + (mx !== mn ? '<text class="xc-t" x="' + (L0 - 8) + '" y="' + (H - B0 + 4) + '" text-anchor="end">' + U.fnum(mn) + unit + '</text>' : '') +
      '<text class="xc-t" x="' + L0 + '" y="' + (H - 6) + '">' + dOf(rows[0].at) + '</text><text class="xc-t" x="' + (W - R0) + '" y="' + (H - 6) + '" text-anchor="end">' + dOf(rows[n - 1].at) + '</text>' +
      '<polyline class="xc-line" points="' + pts.join(' ') + '"/>' +
      rows.map(function (r, i) { return '<circle class="xc-dot' + (r.pr ? ' pr' : '') + '" cx="' + px(i).toFixed(1) + '" cy="' + py(r.v).toFixed(1) + '" r="' + (r.pr ? 4.2 : 3.4) + '"/>'; }).join('') + '</svg>';
  }
  V.exDetail = function (m, name) {
    var X = NG.XI, all = L.exHistory(M.sessionsOf(m.id), name), back = ui.exBack || '#/member/' + m.id;
    if (!all.length) return topSub(esc(name), back, '', esc(m.name)) + '<main class="page"><section class="card"><p class="empty">이 종목의 완료한 기록이 없습니다. 세트에 완료 표시를 하면 여기에 쌓입니다.</p><a class="btn tonal" href="' + back + '">돌아가기</a></section></main>';
    var last = all[all.length - 1], part = last.part || '기타', nm = last.name || name;
    var cnt = {}, kind = 'w'; all.forEach(function (r) { cnt[r.kind] = (cnt[r.kind] || 0) + 1; });
    if (!cnt.w) kind = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    var rows = all.filter(function (r) { return r.kind === kind; }), unit = L.kindUnit(kind);
    var best = null; rows.forEach(function (r) { if (!best || r.v > best.v) best = r; });
    var lastK = rows[rows.length - 1], shown = rows.slice(-30);
    var html = topSub(esc(nm), back, '<button class="btn ghost sm" data-act="renameEx" data-mid="' + m.id + '" data-name="' + esc(nm) + '" data-part="' + esc(part) + '">이름 수정</button>', esc(m.name));
    html += '<main class="page"><section class="card"><div class="ex-t">' + X.badge(part, 30) + '<span class="ex-n">' + esc(nm) + '</span><span class="tag">' + esc(part) + '</span>' + X.eqTag(nm, part, kind === 'w' ? true : last.unit === 'rep' ? false : null) + '</div>' +
      '<div class="stat-row wide"><div class="stat"><span class="stat-l">최고 기록</span><span class="stat-v sm">' + esc(best.label) + '</span><span class="stat-l">' + dOf(best.at) + '</span></div><div class="stat"><span class="stat-l">최근 기록</span><span class="stat-v sm">' + esc(lastK.label) + '</span><span class="stat-l">' + dOf(lastK.at) + '</span></div><div class="stat"><span class="stat-l">기록한 수업</span><span class="stat-v sm">' + all.length + '<small>회</small></span></div></div></section>';
    html += '<section class="card"><h2>날짜별 ' + (kind === 'w' ? '무게' : kind === 'r' ? '횟수' : '시간') + '</h2>' +
      (rows.length > 1 ? exChart(shown, unit) + '<div class="legend xc-leg"><span><i class="xc-k line"></i>날짜별 기록</span><span><i class="xc-k pr"></i>최고 기록을 새로 세운 날</span><span><i class="xc-k"></i>그 밖의 날</span></div><p class="hint">왼쪽 숫자는 그래프의 가장 높은 값과 가장 낮은 값입니다. 그날 완료한 세트 가운데 가장 ' + (kind === 'w' ? '무거운 무게' : kind === 'r' ? '많은 횟수' : '긴 시간') + '를 찍었습니다.' + (rows.length > shown.length ? ' 최근 30회만 그렸습니다.' : '') + '</p>'
        : '<p class="empty">기록이 한 번뿐이라 그래프는 두 번째 기록부터 그려집니다.</p>') + '</section>';
    html += '<section class="card"><div class="card-h"><h2>기록 전체</h2><span class="count">' + all.length + '</span></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>기록</th><th>볼륨(참고용)</th></tr></thead><tbody>' +
      all.slice().reverse().map(function (r) {
        return '<tr><td><a class="link" href="#/review/' + r.sid + '">' + dOf(r.at) + '</a>' + (r.imp ? '<span class="tag">옮긴 기록</span>' : '') + '</td><td>' + esc(r.text || r.label) + (r.pr ? '<span class="tag pr">최고 기록</span>' : '') + '</td><td>' + (r.vol ? r.vol.toLocaleString() + 'kg' : '-') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="hint">날짜를 누르면 그 수업의 일지가 열립니다. 볼륨은 완료한 세트의 무게 × 횟수를 더한 값입니다.</p></section>';
    html += '</main>';
    return html;
  };

  V.notFound = function () { return topSub('찾을 수 없음', '#/') + '<main class="page"><section class="card"><p class="empty">이 화면의 자료를 찾지 못했습니다.</p><a class="btn tonal" href="#/">오늘 화면으로</a></section></main>'; };
})(typeof window !== 'undefined' ? window : globalThis);
