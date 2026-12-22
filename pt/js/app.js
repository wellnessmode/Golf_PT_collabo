/* 내셔널짐 PT 수업일지 — 동작(화면 전환·입력 처리·수업 진행·받아쓰기 대기열) */
(function (g) {
  'use strict';
  var NG = g.NG, U = NG.U, L = NG.L, S = NG.S, M = NG.M, V = NG.V, ui = NG.ui, DB = NG.DB, AI = NG.AI, Rec = NG.Rec;
  var esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var cur = { name: '', id: '' };
  var A = NG.A = {}, I = NG.I = {};
  ui.orgBusy = {}; ui.recTried = {}; ui.overToast = {}; ui.longToast = {};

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
    if (sheetOpen === 'mic' && name !== 'mic') micRelease();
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
    if (sheetOpen === 'mic') micRelease();
    if (sheetOpen === 'cam' && NG.Media) { try { NG.Media.stopCam(); } catch (e) { } ui.cam = null; }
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
  function dec(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parse() {
    var p = location.hash.replace(/^#\/?/, '').split('/');
    return { name: p[0] || 'home', id: p[1] ? dec(p[1]) : '', sub: p.length > 2 ? dec(p.slice(2).join('/')) : '' };
  }
  function go(hash) { if (location.hash === hash) render(false); else location.hash = hash; }
  function render(keep) {
    if (!S.ready || lockLost) return;
    var app = $('app'), y = g.scrollY || 0, r = parse(), html, m, s;
    if (!NG.Auth.ok()) { cur = { name: 'login', id: '' }; app.innerHTML = V.login(); document.body.className = 'no-tabs'; return; }
    if (!S.set.onboarded) { cur = { name: 'onboard', id: '' }; app.innerHTML = V.onboard(); document.body.className = 'no-tabs'; return; }
    var same = cur.name === r.name && cur.id === r.id && (cur.sub || '') === (r.sub || '');
    switch (r.name) {
      case 'home': html = V.home(); if (!same && NG.IB.on()) NG.IB.fetch(false); break;
      case 'members': html = V.members(); break;
      case 'member': m = M.member(r.id); html = m ? V.member(m) : V.notFound(); if (m && !same) { crmPull(m.id, false); if (NG.IB.on()) NG.IB.fetch(false); } break;
      case 'lesson': s = M.session(r.id); if (s && s.status !== 'live') { location.replace('#/review/' + s.id); return; } html = s ? V.lesson(s) : V.notFound(); break;
      case 'review': s = M.session(r.id); if (s && s.status === 'live') { location.replace('#/lesson/' + s.id); return; } html = s ? V.review(s) : V.notFound(); break;
      case 'log': html = V.log(); break;
      case 'period': m = M.member(r.id); html = m ? V.period(m) : V.notFound(); break;
      case 'ex':
        // 종목 상세: 어느 화면에서 왔는지 기억해 두고 뒤로 가기에 쓴다
        if (cur.name !== 'ex') ui.exBack = /^(lesson|review|period|member)$/.test(cur.name) && cur.id ? '#/' + cur.name + '/' + encodeURIComponent(cur.id) : '';
        m = M.member(r.id); html = m && r.sub ? V.exDetail(m, r.sub) : V.notFound(); break;
      case 'consent': m = M.member(r.id);
        html = m ? V.consent(m) : V.notFound(); break;
      case 'settings': html = V.settings(); break;
      case 'help': html = V.help(); break;
      default: r = { name: 'home', id: '', sub: '' }; html = V.home();
    }
    cur = r;
    app.innerHTML = html;
    var hasSheet = document.body.classList.contains('has-sheet');
    document.body.className = (app.querySelector('.foot') ? 'has-foot' : app.querySelector('.tabs') ? 'has-tabs' : 'no-tabs') + (hasSheet ? ' has-sheet' : '');
    g.scrollTo(0, same && keep !== false ? y : 0);
    if (r.name === 'lesson' && s) { updateTimer(s); resumeRec(s); }
    if (r.name === 'consent') { ui.csEnd = false; initSign($('sign')); csCheck(); }
    fitAreas(app);
  }
  NG.render = render; NG.go = go;

  // ---------- 동의 화면: 끝까지 내려야 단추가 켜진다 ----------
  function csCheck() {
    var end = $('cs-end'), btn = $('cs-go'); if (!end || !btn) return;
    if (!ui.csEnd) {
      var foot = document.querySelector('.foot'), fh = foot ? foot.getBoundingClientRect().height : 0;
      var r = end.getBoundingClientRect(), vh = g.innerHeight || document.documentElement.clientHeight || 0;
      if (r.bottom > 0 && r.top <= vh - fh + 4) ui.csEnd = true;
    }
    if (ui.csEnd && btn.disabled) { btn.disabled = false; btn.textContent = '동의하고 시작'; }
  }
  g.addEventListener('scroll', function () { if (cur.name === 'consent') csCheck(); }, { passive: true });
  g.addEventListener('resize', function () { if (cur.name === 'consent') csCheck(); });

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

  // ---------- 로그인 ----------
  var lgPw = '';   // 예전 방식 처음 비밀번호 → 새 비밀번호로 바꾸는 동안만 기억(저장 안 함)
  function lgState() { return ui.lg || (ui.lg = { u: '', must: false, busy: false, err: '' }); }
  A.lgPick = async function (el) {
    var lg = lgState(), u = el.getAttribute('data-v') || ''; lg.u = u; lg.err = ''; lg.must = false; lgPw = ''; render(false);
    var p = $('lg-pw'); if (p) p.focus();
    var s = await NG.Auth.state(u);   // 아직 비밀번호를 정하지 않은 계정이면 바로 '비밀번호 정하기'
    if (s.first && lg.u === u && !lg.must) { lg.must = true; lg.first = true; render(false); if ($('lg-n1')) $('lg-n1').focus(); }
  };
  A.lgBack = function () { var lg = lgState(); lgPw = ''; lg.must = false; lg.first = false; lg.u = ''; lg.err = ''; render(false); };
  A.lgGo = async function () {
    var lg = lgState(); if (lg.busy || !lg.u) return;
    var p = $('lg-pw') ? $('lg-pw').value : '';
    if (!p) { lg.err = '비밀번호를 넣으세요.'; render(false); return; }
    lg.busy = true; lg.err = ''; render(false);
    var r; try { r = await NG.Auth.login(lg.u, p); } finally { lg.busy = false; }
    if (!r.ok) { lg.err = r.why; render(false); if ($('lg-pw')) $('lg-pw').focus(); return; }
    if (r.must) { lgPw = r.first ? '' : p; lg.must = true; lg.first = !!r.first; render(false); if ($('lg-n1')) $('lg-n1').focus(); return; }
    await loggedIn(r.pending ? '저장 서버 업데이트 전이라 비밀번호 없이 시작합니다. 업데이트되면 다음에 앱을 열 때 로그인합니다.' : '');
  };
  A.lgSet = async function () {
    var lg = lgState(); if (lg.busy) return;
    var n1 = $('lg-n1') ? $('lg-n1').value : '', n2 = $('lg-n2') ? $('lg-n2').value : '';
    if (n1.length < 6) { lg.err = '비밀번호는 6자 이상으로 정해 주세요.'; render(false); return; }
    if (n1 !== n2) { lg.err = '두 칸의 비밀번호가 다릅니다.'; render(false); return; }
    lg.busy = true; lg.err = ''; render(false);
    var r; try { r = await NG.Auth.change(lg.u, lgPw, n1); } finally { lg.busy = false; }
    if (!r.ok) { lg.err = r.why; render(false); return; }
    lgPw = ''; lg.first = false;
    await loggedIn('비밀번호를 정했습니다. 다음부터 이 비밀번호로 로그인합니다.');
  };
  async function loggedIn(msg) {
    var u = NG.Auth.user(), lg = lgState();
    lg.must = false; lg.err = ''; lg.busy = false;
    ui.obBranch = u === '이상렬' ? '피티앤골프 스튜디오' : '피티샵';
    if (S.set.onboarded && !S.set.trainer && u) { S.set.trainer = u; await M.saveSet(); }
    if (location.hash && location.hash !== '#/' && !S.set.onboarded) location.hash = '#/'; else render(false);
    if (msg) toast(msg, '', 5000);
    ibSync();
  }
  // 로그인한 폰끼리 인바디 지점 연결 코드를 맞춘다
  function ibSync() {
    if (!NG.Auth.token()) return;
    NG.IB.sync().then(function (r) { if (r && r.got) { toast('인바디 지점 ' + r.got + '곳이 저절로 연결됐습니다.', '', 4000); ibRefresh(); } }, function () { });
  }
  A.logout = function () {
    confirmSheet('로그아웃', '이 폰의 회원·수업 자료는 그대로 남습니다. 다시 쓰려면 비밀번호로 로그인합니다.', '로그아웃', function () {
      NG.Auth.logout(); ui.lg = { u: '', must: false, busy: false, err: '' }; render(false);
    });
  };
  A.pwSheet = function () {
    openSheet('pw', '비밀번호 바꾸기',
      '<label class="fld"><span>지금 비밀번호</span><input id="pw-cur" type="password" autocomplete="current-password" maxlength="64"></label>' +
      '<label class="fld"><span>새 비밀번호(6자 이상)</span><input id="pw-n1" type="password" autocomplete="new-password" maxlength="64"></label>' +
      '<label class="fld"><span>한 번 더</span><input id="pw-n2" type="password" autocomplete="new-password" maxlength="64"></label>' +
      '<p class="hint">바꾸면 다른 폰에 이 이름으로 로그인해 둔 것은 풀립니다.</p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="pwSave">바꾸기</button>');
  };
  A.pwSave = async function (el) {
    var c = $('pw-cur') ? $('pw-cur').value : '', n1 = $('pw-n1') ? $('pw-n1').value : '', n2 = $('pw-n2') ? $('pw-n2').value : '';
    if (!c) { toast('지금 비밀번호를 넣으세요.', 'warn'); return; }
    if (n1.length < 6) { toast('새 비밀번호는 6자 이상으로 정해 주세요.', 'warn'); return; }
    if (n1 !== n2) { toast('두 칸의 새 비밀번호가 다릅니다.', 'warn'); return; }
    if (el) el.disabled = true;
    var r; try { r = await NG.Auth.change(NG.Auth.user(), c, n1); } finally { if (el) el.disabled = false; }
    if (!r.ok) { toast(r.why, 'warn', 5000); return; }
    closeSheet(); toast('비밀번호를 바꿨습니다.'); render(true);
  };
  // 대표 계정: 다른 선생님 계정 초기화(비밀번호를 잊었을 때)
  A.resetSheet = function () {
    var others = NG.Auth.USERS.filter(function (u) { return u !== NG.Auth.user(); });
    openSheet('pwreset', '선생님 비밀번호 초기화',
      '<p class="sub">비밀번호를 잊은 선생님을 고르세요. 그 선생님은 다음 로그인 때 비밀번호를 새로 정하고, 다른 폰에 로그인해 둔 것은 풀립니다. 폰에 저장된 회원·수업 자료는 그대로입니다.</p>' +
      '<div class="btn-row">' + others.map(function (u) { return '<button class="btn tonal" data-act="resetOne" data-v="' + esc(u) + '">' + esc(u) + '</button>'; }).join('') + '</div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button>');
  };
  A.resetOne = function (el) {
    var t = el.getAttribute('data-v') || '';
    confirmSheet(t + ' 선생님 초기화', t + ' 선생님은 다음 로그인 때 비밀번호를 새로 정합니다.', '초기화', async function () {
      var r = await NG.Auth.reset(t);
      toast(r.ok ? t + ' 선생님 계정을 초기화했습니다.' : r.why, r.ok ? '' : 'warn', 5000);
    });
  };
  // 대표 계정: AI 정리 토큰 사용량(저장 서버 기록, 최근 31일)
  var APP_LABEL = { golf: '피티앤골프 앱', pt: 'PT 앱 수업 정리', 'pt-fix': 'PT 앱 다시 정리', 'pt-period': 'PT 앱 기간 리포트', check: '연결 확인' };
  function usd(inT, outT) { return (inT / 1e6) * 1 + (outT / 1e6) * 5; }
  function nf(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function usageTable(map, label) {
    var keys = Object.keys(map); if (!keys.length) return '<p class="empty">기록이 없습니다.</p>';
    keys.sort(function (a, b) { return (map[b].in || 0) - (map[a].in || 0); });
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + label + '</th><th>호출</th><th>입력</th><th>출력</th><th>1회 평균</th><th>추정 $</th></tr></thead><tbody>' +
      keys.map(function (k) {
        var v = map[k], n = v.n || 0, i = (v.in || 0) + (v.cr || 0) + (v.cw || 0), o = v.out || 0;
        return '<tr><td>' + esc(APP_LABEL[k] || k) + '</td><td>' + nf(n) + '</td><td>' + nf(i) + '</td><td>' + nf(o) + '</td><td>' + (n ? nf(i / n) + ' / ' + nf(o / n) : '-') + '</td><td>' + usd(i, o).toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  A.usageSheet = async function () {
    openSheet('usage', 'AI 사용량', '<p class="sub">불러오는 중입니다.</p>', '<button class="btn primary" data-act="sheetClose">닫기</button>', { full: true });
    var j;
    try { j = await NG.Auth.usage(); } catch (e) { if (sheetOpen === 'usage') $('sheet-b').innerHTML = '<p class="sub">' + esc((e && e.message) || '불러오지 못했습니다.') + '</p>'; return; }
    if (sheetOpen !== 'usage') return;
    var apps = {}, users = {}, days = (j && j.days) || [];
    function add(dst, src) { Object.keys(src || {}).forEach(function (k) { var a = dst[k] || (dst[k] = { n: 0, in: 0, out: 0, cr: 0, cw: 0 }), b = src[k] || {}; ['n', 'in', 'out', 'cr', 'cw'].forEach(function (f) { a[f] += Number(b[f]) || 0; }); }); }
    days.forEach(function (d) { add(apps, d.apps); add(users, d.users); });
    var first = days.length ? days[days.length - 1].day : '';
    $('sheet-b').innerHTML =
      '<p class="sub">저장 서버가 기록한 실제 값입니다. ' + (first ? esc(first) + '부터 ' : '') + '최근 31일, 한국 날짜 기준. 서버를 업데이트한 날부터 기록됩니다.</p>' +
      '<h3 class="sec-t">앱별</h3>' + usageTable(apps, '앱') +
      '<h3 class="sec-t">PT 앱 선생님별</h3>' + usageTable(users, '이름') +
      '<p class="hint">입력·출력은 토큰 수입니다. 1회 평균은 입력 / 출력. 추정 $는 Haiku 4.5 단가(입력 100만 토큰당 1달러, 출력 5달러)로 계산한 값이며, 실제 청구는 Claude Console 사용량 화면이 기준입니다. 받아쓰기(음성→글)는 이 숫자에 들어가지 않습니다.</p>';
  };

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
    var name = NG.Auth.user() || val('ob-name');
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
  I.q = function (el) { ui.q = el.value; var b = $('mlist'); if (b) b.innerHTML = V.memberListHtml(ui.q, '', ui.mf); };
  A.mf = function (el) { ui.mf = el.getAttribute('data-v') || 'all'; render(true); };
  A.ibf = function (el) { ui.ibf = el.getAttribute('data-v') || 'weight'; render(true); };
  I.ibq = function (el) { var b = $('iblist'); if (b) b.innerHTML = V.memberListHtml(el.value, 'ibAssign'); };
  I.pq = function (el) { var b = $('plist'); if (b) b.innerHTML = V.memberListHtml(el.value, 'startFor'); };
  A.memberForm = function (el) {
    var id = el.getAttribute('data-id'), m = id ? M.member(id) : null;
    var body = fld('이름', '<input id="mf-name" type="text" maxlength="20" autocomplete="off" placeholder="회원 이름" value="' + esc(m ? m.name : '') + '">') +
      (m ? '' : '<div class="fld"><span>등록 횟수</span><input id="mf-pack" type="text" inputmode="numeric" placeholder="예: 20"><div class="chips">' + [10, 20, 30, 50].map(function (n) { return '<button class="chip" data-act="packPreset" data-v="' + n + '">' + n + '회</button>'; }).join('') + '</div></div>' +
        '<div class="fld"><span>이미 진행한 횟수 (이 앱을 쓰기 전, 기존 회원만)</span><input id="mf-done" type="text" inputmode="numeric" placeholder="예: 30회 중 12회 했으면 12"></div>') +
      fld('목표', '<input id="mf-goal" type="text" maxlength="60" placeholder="예: 체지방 감량, 하체 근력" value="' + esc(m ? m.goal : '') + '">') +
      fld('주의사항 (운동할 때 조심할 점)', '<textarea id="mf-caution" rows="2" placeholder="예: 오른쪽 무릎이 깊게 굽힐 때 불편함">' + esc(m ? m.caution : '') + '</textarea>') +
      fld('연락처 (선택)', '<input id="mf-phone" type="tel" maxlength="20" autocomplete="off" value="' + esc(m ? m.phone : '') + '">') +
      fld('메모 (선택)', '<input id="mf-memo" type="text" maxlength="80" value="' + esc(m ? m.memo : '') + '">') +
      (NG.CRM && NG.CRM.on() ? fld('CRM 회원번호 (선택)', '<input id="mf-crm" type="text" maxlength="40" autocomplete="off" placeholder="CRM에 있는 회원번호" value="' + esc(m ? m.crmId || '' : '') + '">') : '') +
      '<p class="hint">주의사항은 수업 화면에 항상 보입니다. 건강 관련 내용 기록에 동의한 회원만 AI가 다음 수업 계획을 만들 때 참고합니다.</p>';
    openSheet('member', m ? '회원 정보 수정' : '회원 추가', body, '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="memberSave"' + (m ? ' data-id="' + m.id + '"' : '') + '>저장</button>');
  };
  A.packPreset = function (el) { var i = $('mf-pack') || $('lf-qty'); if (i) i.value = el.getAttribute('data-v'); };
  A.memberSave = function (el) {
    var id = el.getAttribute('data-id'), name = val('mf-name');
    if (!name) { toast('이름을 입력하세요.', 'warn'); return; }
    var d = { name: name, goal: val('mf-goal'), caution: val('mf-caution'), phone: val('mf-phone'), memo: val('mf-memo') };
    if ($('mf-crm')) {
      var cid = val('mf-crm');
      if (cid && !NG.CRM.ID_RE.test(cid)) { toast('CRM 회원번호는 영문·숫자·-·_ 40자 이내로 넣으세요.', 'warn'); return; }
      d.crmId = cid;
    }
    if (id) {
      var m = M.member(id); if (!m) return;
      var crmChanged = 'crmId' in d && (m.crmId || '') !== d.crmId;
      Object.assign(m, d); if (crmChanged) delete m.crm;
      M.putMember(m); closeSheet(); toast('저장했습니다.'); render(true);
      if (crmChanged && d.crmId) crmPull(m.id, true);
    } else {
      var q = Math.max(0, Math.min(500, parseInt(val('mf-pack'), 10) || 0)), dn = Math.max(0, parseInt(val('mf-done'), 10) || 0);
      if (dn && !q) { toast('이미 진행한 횟수를 넣으려면 등록 횟수도 넣으세요.', 'warn'); return; }
      if (dn > q) { toast('이미 진행한 횟수가 등록 횟수(' + q + '회)보다 많습니다.', 'warn'); return; }
      var nm = M.addMember(d, q, dn);
      closeSheet(); toast(name + ' 회원을 추가했습니다.'); go('#/member/' + nm.id);
    }
  };
  A.delMember = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m) return;
    var live = M.live();
    if (live && live.memberId === id) { toast('이 회원의 수업이 진행 중입니다. 먼저 종료하세요.', 'warn'); return; }
    confirmSheet('회원 삭제', m.name + ' 회원과 수업 기록, 인바디, 횟수 내역을 이 기기에서 모두 지웁니다. 되돌릴 수 없습니다.' + (NG.IB && NG.IB.on() ? ' 이 사람의 인바디가 다시 들어와도 회원으로 자동 등록하지 않고 대기함에 둡니다.' : ''), '삭제', function () {
      if (NG.IB) NG.IB.dropMember(m);
      return M.deleteMember(id).then(function () { toast('삭제했습니다.'); go('#/members'); });
    }, true);
  };

  // 횟수 추가·정정
  A.ledgerForm = function (el) {
    var id = el.getAttribute('data-id');
    ui.ledType = 'add';
    openSheet('ledger', '횟수 추가·정정', '<div class="fld"><span>구분</span><div class="seg four" id="lf-type"><button class="on" data-act="ledType" data-v="add">등록(결제)</button><button data-act="ledType" data-v="prior">이전 진행</button><button data-act="ledType" data-v="plus">정정 +</button><button data-act="ledType" data-v="minus">정정 −</button></div></div>' +
      '<div class="fld"><span>횟수</span><input id="lf-qty" type="text" inputmode="numeric" placeholder="예: 20"><div class="chips">' + [1, 10, 20, 30].map(function (n) { return '<button class="chip" data-act="packPreset" data-v="' + n + '">' + n + '회</button>'; }).join('') + '</div></div>' +
      fld('내용 (선택)', '<input id="lf-note" type="text" maxlength="60" placeholder="예: 재등록, 서비스 1회, 잘못 차감한 것 되돌림">') +
      '<p class="hint">등록은 결제한 횟수를 더합니다. 이전 진행은 이 앱을 쓰기 전에 이미 한 수업 수로, 진행 회차에 더하고 남은 횟수에서 뺍니다(예: 30회 중 12회 진행 → 등록 30, 이전 진행 12, 다음 수업은 13회차). 정정은 남은 횟수만 더하거나 뺍니다.</p>',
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
    else if (ui.ledType === 'prior') {
      var pk = M.pack(id);
      if (q > pk.remain) { toast('남은 횟수(' + pk.remain + '회)보다 많습니다. 등록 횟수를 먼저 넣으세요.', 'warn'); return; }
      M.addLedger(id, 'prior', -q, note || '이 앱 쓰기 전 ' + q + '회 진행');
    }
    else M.addLedger(id, 'adj', ui.ledType === 'minus' ? -q : q, note || '정정');
    closeSheet(); toast('저장했습니다.'); render(true);
  };

  // 인바디
  A.inbodyForm = function (el) {
    var mid = el.getAttribute('data-id'), m = M.member(mid), rid = el.getAttribute('data-rid'), rec = null;
    if (!m) return;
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
    S.inbody.forEach(function (r) { if (r.id === rid && NG.IB) NG.IB.forget(r); });
    S.inbody = S.inbody.filter(function (r) { return r.id !== rid; });
    DB.del('inbody', rid).catch(function () { });
    closeSheet(); toast('삭제했습니다.'); render(true);
  };

  // ---------- 지점 인바디 PC 받기 ----------
  function ibRefresh() { if ((cur.name === 'home' || cur.name === 'settings' || cur.name === 'member' || cur.name === 'members') && !sheetOpen && !typing()) render(true); }
  function ibDoneText(r) {
    return (r.made ? ' 인바디 회원 ' + r.made + '명을 새로 등록했습니다.' : '') + (r.added ? ' 측정 ' + r.added + '건을 회원 기록에 넣었습니다.' : '');
  }
  A.ibAdd = async function (el) {
    var code = val('ib-code'); if (!code) { toast('NGIB1. 로 시작하는 연결 코드를 붙여 넣으세요.', 'warn'); return; }
    if (el) el.disabled = true;
    var r;
    try { r = await NG.IB.add(code); } finally { if (el) el.disabled = false; }
    if (!r.ok) { toast(r.why, 'warn', 5000); return; }
    toast((r.read ? '연결했습니다.' + ibDoneText(r) : '연결했지만 아직 받지 못했습니다. 아래 상태를 확인하세요.') + (r.shared ? ' 로그인한 다른 폰에도 저절로 연결됩니다.' : ''), r.read ? '' : 'warn', 6000);
    render(true);
  };
  A.ibOff = function (el) {
    var id = el.getAttribute('data-v');
    confirmSheet('지점 연결 빼기', '이 지점 연결 코드를 이 폰과 저장 서버에서 지웁니다. 로그인한 다른 폰은 앱을 다시 열어도 이 지점을 새로 받지 않습니다(이미 받은 폰은 그 폰에서 따로 빼야 합니다). 이미 회원 기록에 넣은 인바디는 그대로 남습니다.', '빼기', function () {
      return NG.IB.remove(id).then(function () { toast('연결을 뺐습니다.'); render(true); });
    }, true);
  };
  A.ibFetch = async function () {
    var r = await NG.IB.fetch(true);
    toast(r.ok ? (r.added ? ibDoneText(r).trim() : '새로 넣을 측정이 없습니다.') : '받지 못한 지점이 있습니다. 설정의 상태를 확인하세요.', r.ok ? '' : 'warn', 4000);
    render(true);
  };
  A.ibHide = function (el) { NG.IB.dismiss(el.getAttribute('data-v')); toast('숨겼습니다.'); render(true); };
  A.ibPick = function (el) {
    var k = el.getAttribute('data-v'), it = NG.IB.item(k); if (!it) return;
    ui.ibK = k;
    var who = (it.who && it.who.name) || '이름 없음';
    openSheet('ibpick', who + ' 인바디를 넣을 회원', '<p class="sub">넣을 회원을 고르거나, 회원으로 새로 등록합니다.</p><button class="btn tonal wide" data-act="ibReg" data-v="' + esc(k) + '">' + esc(who) + ' 회원으로 새로 등록</button><label class="fld"><span>회원 검색</span><input type="search" data-inp="ibq" placeholder="이름 또는 초성" autocomplete="off"></label><div class="rows" id="iblist">' + V.memberListHtml('', 'ibAssign') + '</div>', '', { full: true });
  };
  A.ibAssign = function (el) {
    var mid = el.getAttribute('data-id'), m = M.member(mid), k = ui.ibK; if (!m || !k) return;
    ibPut(k, m);
  };
  A.ibReg = function (el) {
    var r = NG.IB.register(el.getAttribute('data-v'));
    closeSheet();
    if (!r.ok) { toast(r.why, 'warn'); return; }
    toast(r.member.name + ' 회원으로 등록하고 인바디를 넣었습니다.'); render(true);
  };
  function ibPut(k, m) {
    var it = NG.IB.item(k), r = NG.IB.assign(k, m.id);
    closeSheet();
    if (!r.ok) { toast(r.why, 'warn'); return; }
    var ph = it && it.who && it.who.phone ? String(it.who.phone).replace(/\D/g, '') : '';
    if (!m.phone && /^01\d{8,9}$/.test(ph)) { m.phone = ph; M.putMember(m); toast(m.name + ' 회원에게 넣었습니다. 회원 번호도 채웠습니다.'); }
    else toast(m.name + ' 회원에게 넣었습니다.');
    render(true);
  }
  // 동의
  A.csSave = function (el) {
    var m = M.member(el.getAttribute('data-id')), c = $('sign'); if (!m) return;
    if (!ui.csEnd) { csCheck(); if (!ui.csEnd) { toast('동의 글을 끝까지 내려 읽어 주세요.', 'warn', 3500); return; } }
    if (!c || !c._ink) { toast('회원 서명이 필요합니다. 서명 칸에 서명해 주세요.', 'warn', 3500); return; }
    var sig = ''; try { sig = c.toDataURL('image/png'); } catch (e) { }
    m.consent = { v: L.CONSENT_VER, rec: true, health: true, auto: true, media: true, at: Date.now(), sig: sig, by: S.set.trainer || '' };
    M.putMember(m); ui.csEnd = false; toast('동의를 저장했습니다.');
    if (NG.IB) NG.IB.apply();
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
    autoSweep();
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
  // 받아쓰기가 무음·잡음에서 같은 말을 되풀이해 지어내는 것을 줄인다: “네. 네. 네. 네.” → “네.”, 같은 문장 3번 이상 → 1번
  function dedupe(t) {
    var prev;
    do {
      prev = t;
      t = t.replace(/(^|\s)(\S{1,8})(?:\s+\2){2,}(?=\s|$)/g, '$1$2');
      t = t.replace(/(\S[^.?!]{3,60}?[.?!])(?:\s*\1){2,}/g, '$1');
    } while (t !== prev);
    return t;
  }
  NG.dedupeTx = dedupe;
  function cleanTx(t) {
    t = String(t || '');
    NOISE.forEach(function (re) { t = t.replace(re, ' '); });
    t = t.replace(/\s{2,}/g, ' ').trim();
    t = dedupe(t);
    return t.length < 2 ? '' : t;
  }
  function enqueue(sid, blob) {
    var s = M.session(sid); if (!s || !blob) return;
    // 수업을 끝낸 뒤에 마지막 구간이 늦게 들어오면 자동 확인을 다시 기다린다
    if (s.status !== 'live' && s.autoMiss && !s.confirm) { delete s.autoMiss; s.autoWait = true; }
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
      var ss = M.session(it.sessionId);
      if (ss) { ss.sttOk = (ss.sttOk || 0) + 1; ss.sttAt = Date.now(); if (text && text.length >= 15) ss.txAt = ss.sttAt; ss.emptyRun = text && text.length >= 15 ? 0 : (ss.emptyRun || 0) + 1; if (ss.emptyRun === 2 && ss.status === 'live' && ui.recSid === ss.id && Rec.isOn()) { Rec.reset(); recAlert('empty'); } if (!text) ss.sttEmpty = (ss.sttEmpty || 0) + 1; M.touchSession(ss); }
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
    autoSweep();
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
    try { await Rec.setPref({ id: S.set.micId || '', label: S.set.micLabel || '', raw: !!S.set.micRaw }); } catch (e) { }
    var ok = await Rec.start({ segSec: Math.max(180, Number(S.set.segSec) || 180), firstSec: 30, onBlob: function (b) { enqueue(sid, b); }, onState: onRecState, onAlert: recAlert });
    if (ok) { ui.recSid = sid; s.rec = true; noteMic(s); M.touchSession(s); }
    onRecState();
    return ok;
  }
  // 이 수업이 실제로 어느 입력으로 녹음됐는지 남긴다(검토 화면에 보인다). 고른 마이크를 못 찾아 폰 마이크로 내려간 적이 있으면 표시한다.
  function noteMic(s) {
    if (!s) return;
    var lab = String(Rec.label() || '').slice(0, 60) || '이름 없음(폰 기본 입력)';
    var l = s.mics || (s.mics = []);
    if (l.indexOf(lab) < 0 && l.length < 5) l.push(lab);
    if (Rec.fellBack()) s.micFell = true;
    if (S.set.micLabel) s.micWant = String(S.set.micLabel).slice(0, 60);
  }
  // 녹음 중 생긴 일을 알린다. 폰을 멀리 두고 무선 마이크로 수업하므로 소리·진동도 같이 낸다.
  function recAlert(kind) {
    var msg = '', alarm = true;
    if (kind === 'fell' || kind === 'changed' || kind === 'micback') { var rs = ui.recSid && M.session(ui.recSid); if (rs) { noteMic(rs); M.touchSession(rs); } if (sheetOpen === 'mic') micList(); }
    if (kind === 'empty' || kind === 'meter') { var es = ui.recSid && M.session(ui.recSid); if (es) { es.recIssue = (es.recIssue || 0) + 1; M.touchSession(es); } }
    if (kind === 'fell') msg = '고른 마이크(' + (S.set.micLabel || '무선 마이크') + ')를 찾지 못해 폰 마이크로 녹음합니다. 수신기가 꽂혀 있는지 확인하세요.';
    else if (kind === 'changed') msg = '녹음 입력이 바뀌었습니다: ' + (Rec.label() || '폰 마이크') + '. 무선 마이크 수신기가 빠지지 않았는지 확인하세요.';
    else if (kind === 'micback') { msg = '고른 마이크로 다시 녹음합니다.'; alarm = false; }
    else if (kind === 'silent') msg = '3분 넘게 소리가 들어오지 않습니다. 마이크 전원과 음소거를 확인하세요.';
    else if (kind === 'empty') msg = '받아쓴 글이 두 구간 연달아 거의 비었습니다. 마이크를 다시 잡았습니다. 말할 때 막대가 움직이지 않으면 녹음 끄기→켜기, 그래도 안 되면 앱을 닫았다 다시 여세요.';
    else if (kind === 'meter') msg = '소리 크기를 잴 수 없는 상태입니다(통화 뒤 등). 화면을 한 번 눌러 주세요. 막대가 계속 비어 있으면 녹음 끄기→켜기를 누르세요.';
    else if (kind !== 'lost') alarm = false;   // 'lost'는 녹음 상태 줄이 알림 글을 띄운다
    if (msg) toast(msg, alarm ? 'warn' : '', alarm ? 9000 : 3500);
    if (alarm && S.set.beep !== false) {
      try { if (g.navigator && navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) { }
      try { Rec.beep(2); } catch (e) { }
    }
    onRecState();
  }
  // 녹음 중 시계: 녹음 시간과 다음 받아쓰기까지 남은 시간을 1초마다 바꾼다(화면 전체를 다시 그리지 않는다)
  function mmss(ms) { ms = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(ms / 60), x = ms % 60; return (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  NG.mmss = mmss;
  function recTick() {
    if (!Rec.isOn()) return;
    var c = $('rec-clock'), n = $('rec-next'), now = Date.now();
    if (c && Rec.startedAt()) c.textContent = mmss(now - Rec.startedAt());
    var sg = Rec.segment && Rec.segment();
    if (n && sg) n.textContent = mmss(sg.at + sg.len - now);
    var la = $('rec-last'), rs = ui.recSid ? M.session(ui.recSid) : null;
    if (la && rs && rs.sttAt) la.textContent = mmss(now - rs.sttAt) + ' 전';
  }
  try { setInterval(recTick, 1000); } catch (e) { }
  // 소리 크기 막대(녹음 줄, 마이크 창)
  function meterTick() {
    var a = $('rec-lv'), b = $('mic-lv'); if (!a && !b) return;
    var v = Rec.level(), w = v == null ? 0 : Math.min(100, Math.round(v * 100));
    if (a) a.style.width = w + '%';
    if (b) b.style.width = w + '%';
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
  // 자동 확인이 어떻게 될지: off(동의 없음) / ok(지금 확인) / wait(받아쓰기가 끝나면 확인) / miss(받아쓴 기록이 없어 확인 안 함)
  function autoPlan(s) {
    var st = M.autoState(s);
    if (st !== 'notext') return st;
    return (s.rec || Rec.isOn() || NG.pendingOf(s.id)) ? 'wait' : 'miss';
  }
  function autoText(p) {
    return p === 'ok' ? '종료하면 수업 확인이 자동으로 기록되고 횟수 1회가 차감됩니다.'
      : p === 'wait' ? '종료하면 받아쓰기가 끝나는 대로 수업 확인이 자동으로 기록되고 횟수 1회가 차감됩니다. 받아쓴 기록이 남지 않으면 서명으로 확인합니다.'
      : p === 'miss' ? '받아쓴 기록이 없어 자동으로 확인하지 않습니다. 종료 후 검토 화면에서 회원 서명이나 종이 서명으로 기록하세요.'
      : '자동 확인 동의가 없는 회원입니다. 종료 후 검토 화면에서 회원 서명이나 종이 서명을 받거나 트레이너 확인으로 기록하세요.';
  }
  // 받아쓰기를 기다리던 수업의 자동 확인을 마무리한다
  function autoLate(sid) {
    var s = M.session(sid);
    if (!s || !s.autoWait || s.status === 'live') return;
    if (s.confirm || s.imp) { delete s.autoWait; M.putSession(s); return; }
    var st = M.autoState(s), msg = '', kind = '';
    if (st === 'ok') { M.confirm(s, 'auto'); msg = '받아쓴 기록이 도착해 수업 확인을 자동으로 기록하고 1회 차감했습니다.'; }
    else if (st === 'off') { delete s.autoWait; M.putSession(s); }
    else if (!NG.pendingOf(sid)) { delete s.autoWait; s.autoMiss = true; M.putSession(s); msg = '받아쓴 기록이 남지 않아 자동으로 확인하지 않았습니다. 검토 화면에서 서명으로 확인해 주세요.'; kind = 'warn'; }
    else return;
    if (msg) toast(msg, kind, 6000);
    if (cur.name === 'review' && cur.id === sid) {
      if (sheetOpen || typing()) { var c = $('cf-card'); if (c) c.innerHTML = V.confirmCardHtml(s); }
      else render(true);
    } else if ((cur.name === 'home' || cur.name === 'log' || (cur.name === 'member' && cur.id === s.memberId)) && !sheetOpen && !typing()) render(true);
  }
  function autoSweep() { S.sessions.slice().forEach(function (s) { if (s.autoWait) autoLate(s.id); }); }
  function checkAuto(s) {
    if (ui.finishing) return;
    var end = M.plannedEnd(s), now = Date.now();
    if (now < end) { if (ui.auto) { ui.auto = null; if (sheetOpen === 'autoend') closeSheet(); } return; }
    if (s.autoEnd === false) {
      if (!ui.overToast[s.id]) { ui.overToast[s.id] = true; toast('수업 시간이 끝났습니다. “수업 종료”를 눌러 주세요.', 'warn', 6000); }
      return;
    }
    // 녹음 중이고 최근 2분 안에 말소리가 들어왔으면 수업이 이어지는 것으로 보고 5분씩 늘린다(수업 전체 최대 120분)
    if (stillTalking(s, now)) {
      autoExtend(s, now);
      if (!ui.longToast[s.id]) { ui.longToast[s.id] = true; toast('수업 시간이 지났지만 말소리가 계속 들려 녹음을 이어갑니다. 끝나면 “수업 종료”를 눌러 주세요.', '', 7000); }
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
      openSheet('autoend', '수업 시간이 끝났습니다', '<p class="count-line"><b id="auto-count">' + left + '</b>초 뒤 자동으로 종료합니다.</p><p class="sub">' +
        autoText(autoPlan(s)) + '</p>',
        '<button class="btn tonal" data-act="extend">5분 연장</button><button class="btn primary" data-act="endNow">지금 종료</button>', { lock: true });
    }
    var c = $('auto-count'); if (c) c.textContent = left;
  }
  var LONG_MAX = 120, TALK_MS = 120000;
  function stillTalking(s, now) {
    if (!Rec.isOn() || ui.recSid !== s.id) return false;
    var h = Rec.heard ? Rec.heard() : 0;
    if (!h || now - h > TALK_MS) return false;
    // 마이크에 소리가 들어오는 것만으로는 음악·잡음일 수 있다: 최근 5분 안에 받아쓴 말이 있거나, 받아쓰기를 기다리는 구간이 있어야 한다
    if (!(s.txAt && now - s.txAt < 300000) && !NG.pendingOf(s.id)) return false;
    return (s.planMin || 50) + (s.extraMin || 0) + 5 <= LONG_MAX;
  }
  function autoExtend(s, now) {
    var need = Math.ceil((now - s.startAt) / 60000) + 5 - (s.planMin || 50);
    var was = s.extraMin || 0;
    s.extraMin = Math.min(LONG_MAX - (s.planMin || 50), Math.max(was + 5, need));
    s.autoExt = (s.autoExt || 0) + (s.extraMin - was);
    ui.auto = null; if (sheetOpen === 'autoend') closeSheet();
    M.putSession(s);
    if (cur.name === 'lesson' && cur.id === s.id && !sheetOpen && !typing()) render(true);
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
    var ap = autoPlan(s), auto = ap === 'ok' || ap === 'wait';
    if (min < Math.min(10, plan / 2)) {
      openSheet('endshort', '수업을 일찍 종료합니다', '<p class="sub">시작한 지 ' + Math.floor(min) + '분 지났습니다. 어떻게 처리할지 고르세요.' + (ap === 'miss' ? ' ' + autoText(ap) : '') + '</p><div class="btn-col">' +
        '<button class="btn primary" data-act="endGo" data-v="deduct">' + (ap === 'ok' ? '종료하고 수업 확인 기록(1회 차감)' : ap === 'wait' ? '종료하고 받아쓰기 뒤 수업 확인(1회 차감)' : '종료하고 검토 화면으로') + '</button>' +
        (auto ? '<button class="btn tonal" data-act="endGo" data-v="nodeduct">차감 없이 종료</button>' : '') +
        '<button class="btn tonal" data-act="cancelLesson">수업 취소(기록 삭제)</button><button class="btn ghost" data-act="sheetClose">계속 수업</button></div>');
      return;
    }
    if (plan - min > 2) {
      openSheet('endearly', '수업 종료', '<p class="sub">예정 시간이 ' + Math.ceil(plan - min) + '분 남았습니다. 지금 종료할까요?' + (ap === 'ok' ? ' 종료하면 수업 확인이 기록되고 1회가 차감됩니다.' : ap === 'wait' || ap === 'miss' ? ' ' + autoText(ap) : '') + '</p>',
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
      // 자동 확인은 받아쓴 기록이 근거로 남아 있을 때만 한다(동의 문구 2판). 아직 받아쓰는 중이면 끝난 뒤에 한다.
      var ast = opt.noDeduct ? 'off' : M.autoState(s);
      if (ast === 'ok') M.confirm(s, 'auto');
      else if (ast === 'notext') { if (NG.pendingOf(sid)) s.autoWait = true; else s.autoMiss = true; }
      fallbackDraft(s);
      s.aiState = 'wait';
      M.putSession(s);
      syncWake(false);
      go('#/review/' + sid);
      if (s.confirm) toast('수업 확인을 자동으로 기록하고 1회 차감했습니다.', '', 4000);
      else if (s.autoWait) toast('수업을 종료했습니다. 받아쓰기가 끝나면 수업 확인을 자동으로 기록합니다.', '', 5000);
      else if (s.autoMiss) toast('수업을 종료했습니다. 받아쓴 기록이 없어 자동으로 확인하지 않았습니다. 서명으로 확인해 주세요.', 'warn', 7000);
      else toast('수업을 종료했습니다. 수업 확인을 남겨 주세요.', '', 4000);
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
        recent_parts: L.recentParts(M.sessionsOf(s.memberId), s.id, 4),
        today_parts: L.partSetCounts([s]),
        known_exercises: L.knownExercises(M.sessionsOf(s.memberId), 40),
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
    refreshMarks(s, null);
  }
  function refreshMarks(s, e) {
    if (e) {
      var p = $('pr-' + e.id); if (p) p.innerHTML = V.prHtml(s, e);
      var v = $('vol-' + e.id); if (v) v.textContent = V.volText(e);
    }
    var t = $('vol-total'); if (t) t.innerHTML = V.volTotalHtml(s);
    var u = $('undone'); if (u) u.innerHTML = V.undoneHtml(s);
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
    refreshMarks(s, e);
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
    refreshMarks(s, e);
  };
  // 완료 표시가 하나도 없는 운동의 적힌 세트를 모두 완료로 바꾼다(검토 화면). 이미 하나라도 완료한 운동은 그대로 둔다.
  A.allDone = function () {
    var s = curSession(); if (!s) return;
    var n = 0;
    (s.entries || []).forEach(function (e) {
      var f = L.filledSets(e);
      if (!f.length || f.some(function (x) { return x.done; })) return;
      f.forEach(function (x) { x.done = true; }); e.touched = true; n++;
    });
    if (!n) return;
    M.putSession(s); refreshEntries(s);
    toast(n + '개 운동을 적힌 무게·횟수대로 완료로 바꿨습니다.', '', 3000);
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
  // ---------- 동작별 사진·영상 ----------
  var Media = NG.Media;
  function mediaOk(m) { return !!(m && ((m.consent && m.consent.media) || m.mediaOk)); }
  A.camOpen = function (el) {
    var s = curSession(), eid = el.getAttribute('data-e'), kind = el.getAttribute('data-kind') === 'v' ? 'v' : 'p', e = s && entryOf(s, eid);
    if (!e) return;
    var m = M.member(s.memberId);
    if (m && m.sample) { toast('보기 예시 회원은 사진·영상을 올리지 않습니다.', 'warn'); return; }
    if (!mediaOk(m)) {
      ui.camAsk = { eid: eid, kind: kind };
      openSheet('camok', '사진·영상 촬영 동의', '<p class="sub">' + esc(m ? m.name : '') + ' 회원은 사진·영상 촬영 항목이 들어간 동의서를 쓰기 전에 서명했습니다. 운동 자세 사진·영상을 찍어 운동일지에 올리는 것을 회원에게 말로 확인했으면 기록을 남기고 찍습니다. 새 동의서로 다시 받아도 됩니다.</p>',
        '<button class="btn ghost" data-act="sheetClose">취소</button><a class="btn tonal" href="#/consent/' + (m ? m.id : '') + '">새 동의서 받기</a><button class="btn primary" data-act="camOkSave">말로 동의받음</button>');
      return;
    }
    if (Media.countSession(s) >= Media.PER_SESSION) { toast('한 수업에 사진·영상은 ' + Media.PER_SESSION + '개까지 올릴 수 있습니다. 필요 없는 것을 지우고 찍어 주세요.', 'warn', 5000); return; }
    if (!Media.supported()) { toast('이 브라우저에서는 카메라를 쓸 수 없습니다. 크롬이나 사파리로 열어 주세요.', 'warn', 5000); return; }
    if (kind === 'v' && !Media.canVideo()) { toast('이 폰 브라우저는 영상 녹화를 지원하지 않습니다. 사진으로 남겨 주세요.', 'warn', 5000); return; }
    ui.cam = { sid: s.id, eid: eid, kind: kind, busy: false };
    openSheet('cam', e.name + (kind === 'v' ? ' · 영상(최대 10초)' : ' · 사진'),
      '<div class="cam"><video id="cam-v" playsinline muted autoplay></video>' + (kind === 'v' ? '<div class="cam-t" id="cam-t">10초</div>' : '') + '</div>' +
      (kind === 'v' ? '<p class="hint">영상은 10초가 되면 저절로 멈춥니다. 동작 한두 번만 짧게 찍어 주세요.</p>' : ''),
      '<button class="btn ghost" data-act="camClose">닫기</button><button class="btn tonal" data-act="camFlip">전환</button><button class="btn primary" id="cam-go" data-act="camShoot">' + (kind === 'v' ? '녹화 시작' : '찍기') + '</button>', { full: true, lock: true });
    Media.startCam($('cam-v')).catch(function (err) {
      closeCam(); toast(err && err.name === 'NotAllowedError' ? '카메라 사용이 막혀 있습니다. 브라우저 설정에서 카메라를 허용해 주세요.' : '카메라를 열지 못했습니다.', 'warn', 6000);
    });
  };
  A.camOkSave = function () {
    var s = curSession(), a = ui.camAsk; if (!s || !a) { closeSheet(); return; }
    var m = M.member(s.memberId); if (!m) { closeSheet(); return; }
    m.mediaOk = { at: Date.now(), by: S.set.trainer || '', how: 'verbal' }; M.putMember(m);
    closeSheet(); ui.camAsk = null;
    A.camOpen({ getAttribute: function (k) { return k === 'data-e' ? a.eid : k === 'data-kind' ? a.kind : null; } });
  };
  function closeCam() { try { Media.stopCam(); } catch (e) { } ui.cam = null; closeSheet(); }
  A.camClose = function () { closeCam(); };
  A.camFlip = function () { if (ui.cam && !ui.cam.busy) Media.flip($('cam-v')).catch(function () { toast('카메라를 바꾸지 못했습니다.', 'warn'); }); };
  A.camShoot = async function () {
    var c = ui.cam; if (!c) return;
    var btn = $('cam-go');
    if (c.kind === 'v' && c.busy) { Media.stopRecord(); return; }
    if (c.busy) return;
    c.busy = true;
    var blob;
    try {
      if (c.kind === 'p') blob = await Media.photo($('cam-v'));
      else {
        if (btn) btn.textContent = '멈추기';
        blob = await Media.record(function (left) { var t = $('cam-t'); if (t) t.textContent = Math.ceil(left / 1000) + '초'; });
      }
    } catch (err) { c.busy = false; if (btn) btn.textContent = c.kind === 'v' ? '녹화 시작' : '찍기'; toast((err && err.message) || '찍지 못했습니다.', 'warn'); return; }
    closeCam();
    if (blob.size > Media.MAX_BYTES) { toast('파일이 너무 커서 올리지 않았습니다. 더 짧게 찍어 주세요.', 'warn', 5000); return; }
    var s = M.session(c.sid), e = s && entryOf(s, c.eid), m = s && M.member(s.memberId); if (!e || !m) return;
    var k = Media.keyFor(m, s.id, e.id, blob.type); M.putMember(m);
    (e.media = e.media || []).push({ k: k, t: c.kind, at: Date.now(), up: 0 });
    M.putSession(s); refreshEntries(s);
    toast(c.kind === 'v' ? '영상을 올리는 중입니다.' : '사진을 올리는 중입니다.');
    await Media.enqueue(k, blob);
  };
  Media.onDone = function (keys) {
    var changed = {};
    keys.forEach(function (k0) {
      var bad = k0.charAt(0) === '!', k = bad ? k0.slice(1) : k0;
      S.sessions.forEach(function (s) {
        (s.entries || []).forEach(function (e) {
          (e.media || []).forEach(function (x) { if (x.k === k) { if (bad) x.bad = 1; else x.up = 1; changed[s.id] = s; } });
        });
      });
    });
    Object.keys(changed).forEach(function (id) { var s = changed[id]; M.putSession(s); if (NG.Live) NG.Live.mark(s.memberId); if (curSession() && curSession().id === id) refreshEntries(s); });
    if (keys.some(function (k) { return k.charAt(0) === '!'; })) toast('저장 서버가 받지 않은 사진·영상이 있습니다. 다시 찍어 주세요.', 'warn', 5000);
  };
  A.mediaDel = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')), k = el.getAttribute('data-k'); if (!e || !k) return;
    confirmSheet('사진·영상 삭제', '이 사진·영상을 지웁니다. 회원 운동일지에서도 빠집니다.', '삭제', function () {
      e.media = (e.media || []).filter(function (x) { return x.k !== k; }); M.putSession(s); refreshEntries(s);
      DB.del('kv', 'mq:' + k).catch(function () { }); Media.del(k);
      if (NG.Live && s.status === 'done') NG.Live.mark(s.memberId);
    }, true);
  };
  A.mediaView = function (el) {
    var k = el.getAttribute('data-k'), t = el.getAttribute('data-t'), src = Media.local(k) || Media.url(k); if (!src) return;
    openSheet('mview', '사진·영상', t === 'v' ? '<video class="mview" src="' + esc(src) + '" controls playsinline autoplay muted></video>' : '<img class="mview" src="' + esc(src) + '" alt="">', '<button class="btn ghost" data-act="sheetClose">닫기</button>', { full: true });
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
  A.confirmPaper = function () {
    var s = curSession(); if (!s || s.confirm || s.imp) return;
    confirmSheet('종이 서명으로 기록', '종이 수업일지에 회원 서명을 받았습니다. 그 사실을 남기고 횟수 1회를 차감합니다.', '기록', function () { M.confirm(s, 'paper'); toast('종이 서명으로 수업 확인을 기록하고 1회 차감했습니다.', '', 3500); render(true); });
  };
  A.confirmTrainer = function () {
    var s = curSession(); if (!s || s.confirm || s.imp) return;
    confirmSheet('트레이너 확인으로 기록', '회원 서명 없이 트레이너 확인으로 남기고 횟수 1회를 차감합니다.', '기록', function () { M.confirm(s, 'trainer'); toast('트레이너 확인으로 기록하고 1회 차감했습니다.'); render(true); });
  };
  A.confirmSign = function () {
    var s = curSession(); if (!s || s.confirm || s.imp) return;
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
    toast('일지를 확정했습니다. 다음 수업 계획을 회원에게 저장했습니다.' + (m && m.rid && NG.Live.usable(m) ? ' 회원 운동일지 주소에도 올립니다.' : ''), '', 3500);
    render(true);
  }
  A.finalize = function () {
    var s = curSession(); if (!s || s.status !== 'draft') return;
    if (!s.confirm) {
      openSheet('needconfirm', '수업 확인이 아직 없습니다', '<p class="sub">' + (s.autoWait ? '받아쓰기를 기다리는 중이라 아직 자동 확인 전입니다. 확인 없이 확정하면 자동 확인도 하지 않고, 횟수도 차감되지 않습니다.' : '수업 확인 없이 확정하면 횟수가 차감되지 않습니다.') + ' 어떻게 할지 고르세요.</p><div class="btn-col"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn tonal" data-act="confirmPaper">종이 서명으로 기록</button><button class="btn tonal" data-act="confirmTrainer">트레이너 확인으로 기록</button><button class="btn ghost" data-act="finalizeGo">확인 없이 확정</button></div>');
      return;
    }
    doFinalize(s);
  };
  A.finalizeGo = function () {
    var s = curSession(); closeSheet();
    if (!s || s.status !== 'draft') return;
    if (s.autoWait || s.autoMiss) { delete s.autoWait; delete s.autoMiss; }   // 확인 없이 확정하기로 했으므로 늦은 자동 확인도 하지 않는다
    doFinalize(s);
  };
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
  async function shareUrl(url, text, title) {
    if (g.navigator && navigator.share) {
      try { await navigator.share({ title: title || '내셔널짐 PT 운동일지', text: text, url: url }); return true; }
      catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    try { await navigator.clipboard.writeText(text + '\n' + url); toast('링크를 복사했습니다. 카카오톡 대화창에 붙여 넣으세요.', '', 4500); return true; } catch (e) { }
    openSheet('link', '운동일지 링크', '<p class="sub">아래 글을 길게 눌러 모두 복사한 뒤 카카오톡에 붙여 넣으세요.</p><textarea readonly rows="6" id="link-ta">' + esc(text + '\n' + url) + '</textarea>');
    var ta = $('link-ta'); if (ta) { try { ta.focus(); ta.select(); } catch (e) { } }
    return true;
  }
  function previewSheet(url, shareAct, id, label) {
    openSheet('preview', '리포트 미리보기', '<p class="sub">회원이 링크를 열면 보는 화면입니다.</p><iframe class="rp-frame" title="리포트 미리보기" src="' + esc(url) + '"></iframe>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button><button class="btn primary" data-act="' + shareAct + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '>' + (label || '회원에게 보내기') + '</button>', { full: true });
  }
  // 회원 전용 운동일지 주소를 쓰는 회원인지(3판 동의, 보기 예시 아님)
  function liveFor(m) { return !!(m && !m.sample && M.liveLogOk(m)); }
  async function logPreviewUrl(mid) {
    var p = await U.packReport(M.livePayload(mid));
    return new URL('log.html', location.href.split('#')[0]).href + '#' + p;
  }
  A.preview = async function () {
    var s = curSession(); if (!s) return; M.flush();
    var m = M.member(s.memberId);
    if (s.status === 'done' && liveFor(m)) { previewSheet(await logPreviewUrl(m.id), 'share', '', m.ridSharedAt ? '주소 다시 보내기' : '회원에게 보내기'); return; }
    previewSheet(await reportUrl(M.reportPayload(s)), 'share');
  };
  // 운동일지 주소를 처음 보내거나 다시 보낸다. 저장 서버가 받지 못하면 이번 수업 링크로 보낸다.
  async function sendLive(m) {
    toast('운동일지 주소를 준비하는 중입니다.');
    await NG.Live.probe(false);
    var r = await NG.Live.publish(m);
    if (!r.ok) return r;
    if (sheetOpen === 'preview') closeSheet();
    var url = NG.Live.url(m);
    var ok = await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님의 PT 운동일지입니다. 수업이 끝날 때마다 이 주소에 새 기록이 올라갑니다.', '내셔널짐 PT 운동일지');
    if (ok) { m.ridSharedAt = Date.now(); M.putMember(m); }
    return { ok: true, sent: ok };
  }
  A.share = async function () {
    var s = curSession(); if (!s) return; M.flush();
    var m = M.member(s.memberId) || { name: '' };
    if (s.status === 'done' && liveFor(m)) {
      var r = await sendLive(m);
      if (r.ok) { if (r.sent) { s.sharedAt = Date.now(); M.putSession(s); } render(true); return; }
      toast('운동일지 주소에 올리지 못해 이번 수업 링크로 보냅니다(' + (r.why || '오류') + ').', 'warn', 6000);
    } else if (s.status === 'done' && m.id && !m.sample && !ui.shareOnce) {
      // 1.7.0: 고정 주소를 못 쓰는 회원(새 동의서·녹음 동의 전)은 말없이 긴 링크로 보내지 않고 먼저 알린다
      openSheet('shareask', '고정 운동일지 주소를 쓰려면', '<p class="sub">' + esc(m.name) + ' 회원은 새 동의서(녹음 동의 포함)를 아직 받지 않아 고정 주소를 만들 수 없습니다. 동의서를 받으면 한 번 보낸 주소가 수업마다 새 기록으로 바뀌고, 회원은 홈 화면에 추가해 두고 볼 수 있습니다. 지금은 이번 수업만 담긴 긴 링크로 보낼 수 있습니다.</p>',
        '<button class="btn ghost" data-act="shareOnce">이번 수업 링크로 보내기</button><a class="btn primary" href="#/consent/' + esc(m.id) + '">동의서 받기</a>');
      return;
    }
    ui.shareOnce = false;
    var url = await reportUrl(M.reportPayload(s));
    if (sheetOpen === 'preview') closeSheet();
    var ok = await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님, ' + U.mdw(s.startAt) + ' PT 운동일지입니다.');
    if (ok) { s.sharedAt = Date.now(); M.putSession(s); }
  };
  A.shareOnce = function () { closeSheet(); ui.shareOnce = true; return A.share(); };
  // ---- 내셔널짐 CRM ----
  function crmPull(mid, force) {
    if (!NG.CRM || !NG.CRM.on()) return;
    NG.CRM.pull(mid, force).then(function (c) { if (c && cur.name === 'member' && cur.id === mid && !sheetOpen && !typing()) render(true); }, function () { });
  }
  A.crmSave = async function () {
    var r = await NG.CRM.setConf(val('crm-url'), val('crm-key'));
    if (!r.ok) { toast(r.why, 'warn'); return; }
    if (!NG.CRM.on()) { toast(val('crm-url') ? '연결 열쇠를 넣으세요.' : 'CRM 연결을 껐습니다.', val('crm-url') ? 'warn' : ''); render(true); return; }
    var p = await NG.CRM.ping();
    toast(p.ok ? 'CRM에 연결했습니다.' : '저장했지만 연결 확인이 안 됩니다(' + p.why + ').', p.ok ? '' : 'warn', 5000);
    if (p.ok) NG.CRM.resume();
    render(true);
  };
  A.crmPing = async function () { var p = await NG.CRM.ping(); toast(p.ok ? 'CRM 연결이 정상입니다.' : 'CRM에 연결하지 못했습니다(' + p.why + ').', p.ok ? '' : 'warn', 5000); };
  A.crmRetry = async function () { await NG.CRM.retry(); var b = NG.CRM.stuck().length; toast(b ? '아직 ' + b + '건을 보내지 못했습니다.' : '모두 보냈습니다.', b ? 'warn' : ''); render(true); };
  A.crmOff = function () {
    confirmSheet('CRM 연결 끊기', '이 기기의 CRM 주소와 열쇠를 지웁니다. 아직 보내지 못한 수업은 다시 연결하면 보냅니다.', '연결 끊기', function () {
      return NG.CRM.setConf('', '').then(function () { toast('CRM 연결을 껐습니다.'); render(true); });
    }, true);
  };
  A.liveSend = async function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!liveFor(m)) return;
    if (!M.sessionsOf(m.id).some(function (s) { return s.status === 'done'; })) { toast('확정한 수업이 하나 이상 있어야 보낼 수 있습니다.', 'warn'); return; }
    var r = await sendLive(m);
    if (!r.ok) toast('운동일지 주소에 올리지 못했습니다(' + (r.why || '오류') + ').', 'warn', 6000);
    render(true);
  };
  A.livePreview = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!liveFor(m)) return; previewSheet(await logPreviewUrl(m.id), 'liveSend', m.id, m.ridSharedAt ? '주소 다시 보내기' : '회원에게 보내기'); };
  A.liveCopy = async function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.rid) return;
    var url = NG.Live.url(m);
    try { await navigator.clipboard.writeText(url); toast('주소를 복사했습니다.'); } catch (e) { openSheet('link', '운동일지 주소', '<textarea readonly rows="3" id="link-ta">' + esc(url) + '</textarea>'); }
  };
  A.liveRetry = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!m) return; NG.Live.mark(m.id); await NG.Live.flush(); toast(m.ridErr ? '아직 올리지 못했습니다(' + m.ridErr + ').' : '운동일지 주소에 올렸습니다.', m.ridErr ? 'warn' : ''); render(true); };
  A.liveOff = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.rid) return;
    confirmSheet('운동일지 주소 끄기', '저장 서버의 운동일지를 지우고 이 주소를 닫습니다. 회원이 받은 주소는 더 열리지 않습니다. 다시 보내면 새 주소가 만들어집니다.', '주소 끄기', function () {
      return NG.Live.off(m).then(function (r) { toast(r.ok ? '운동일지 주소를 껐습니다.' : '지우지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.', r.ok ? '' : 'warn'); render(true); });
    }, true);
  };
  function periodText(m) { var t = $('period-text'); return t ? t.value.trim() : ((m.period && m.period.text) || ''); }
  A.weeks = function (el) { ui.weeks = +el.getAttribute('data-v') || 4; render(true); };
  A.periodAi = async function () {
    var m = M.member(cur.id); if (!m || ui.periodBusy) return;
    var weeks = ui.weeks, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(m.id), M.inbodyOf(m.id), from, to);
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

  // ---------- 운동 이름 수정 ----------
  function rnParts() {
    return L.PARTS.map(function (p) { return '<button class="chip' + (ui.rn && ui.rn.part === p ? ' on' : '') + '" data-act="rnPart" data-v="' + p + '">' + p + '</button>'; }).join('');
  }
  function rnScope() {
    var sc = ui.rn && ui.rn.scope;
    return '<button class="' + (sc === 'one' ? 'on' : '') + '" data-act="rnScope" data-v="one">이 수업만</button><button class="' + (sc !== 'one' ? 'on' : '') + '" data-act="rnScope" data-v="all">지난 기록까지</button>';
  }
  A.renameEx = function (el) {
    var mid = el.getAttribute('data-mid'), name = '', part = '기타', sid = '', eid = '';
    if (mid) { name = el.getAttribute('data-name') || ''; part = el.getAttribute('data-part') || '기타'; }
    else {
      var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) return;
      mid = s.memberId; name = e.name; part = e.part || '기타'; sid = s.id; eid = e.id;
    }
    if (!M.member(mid) || !name) return;
    ui.rn = { mid: mid, from: name, part: L.PARTS.indexOf(part) >= 0 ? part : '기타', scope: 'all', sid: sid, eid: eid };
    openSheet('rename', '운동 이름 수정', fld('새 이름', '<input type="text" id="rn-name" maxlength="40" autocomplete="off" value="' + esc(name) + '">') +
      '<div class="fld"><span>부위</span><div class="chips" id="rn-parts">' + rnParts() + '</div></div>' +
      (eid ? '<div class="seg" id="rn-scope" role="group" aria-label="바꿀 범위">' + rnScope() + '</div>' : '') +
      '<p class="hint">' + (eid ? '‘지난 기록까지’를 고르면 ' : '') + '이 회원의 모든 수업과 다음 계획에서 ‘' + esc(name) + '’을(를) 함께 바꿉니다. 다른 회원의 기록은 바뀌지 않습니다.</p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="renameSave">바꾸기</button>');
  };
  A.rnPart = function (el) { if (!ui.rn) return; ui.rn.part = el.getAttribute('data-v'); var b = $('rn-parts'); if (b) b.innerHTML = rnParts(); };
  A.rnScope = function (el) { if (!ui.rn) return; ui.rn.scope = el.getAttribute('data-v') === 'one' ? 'one' : 'all'; var b = $('rn-scope'); if (b) b.innerHTML = rnScope(); };
  A.renameSave = function () {
    var r = ui.rn; if (!r) return;
    var nm = val('rn-name').replace(/\s+/g, ' ').slice(0, 40);
    if (!nm) { toast('새 이름을 입력하세요.', 'warn'); return; }
    M.flush();
    var cnt = M.renameExercise(r.mid, { from: r.from, name: nm, part: r.part, scope: r.eid ? r.scope : 'all', sid: r.sid, eid: r.eid });
    ui.rn = null; closeSheet();
    toast(cnt ? '운동 이름을 바꿨습니다(' + cnt + '곳).' : '바꿀 기록이 없습니다.', cnt ? '' : 'warn');
    if (cur.name === 'ex') { go('#/ex/' + encodeURIComponent(r.mid) + '/' + encodeURIComponent(nm)); return; }
    var s = curSession(); if (s) refreshEntries(s); else render(true);
  };

  // ---------- 마이크 고르기·시험 ----------
  function micRelease() { try { Rec.onDevices(null); Rec.probeStop(); } catch (e) { } }
  function micRows(list) {
    var pref = S.set.micId || '', html = '', found = !pref;
    html += '<button class="row" data-act="micPick" data-id="" data-label=""><span class="row-main"><span class="row-t">자동(폰이 고름)</span><span class="row-s">폰이 정한 기본 마이크를 씁니다.</span></span><span class="row-r' + (!pref ? ' live' : '') + '">' + (!pref ? '사용 중' : '') + '</span></button>';
    list.forEach(function (d, i) {
      var on = !!pref && d.id === pref; if (on) found = true;
      html += '<button class="row" data-act="micPick" data-id="' + esc(d.id) + '" data-label="' + esc(d.label || '') + '"><span class="row-main"><span class="row-t">' + esc(d.label || ('마이크 ' + (i + 1))) + '</span></span><span class="row-r' + (on ? ' live' : '') + '">' + (on ? '사용 중' : '') + '</span></button>';
    });
    if (!found) html += '<div class="row static"><span class="row-main"><span class="row-t">고른 마이크: ' + esc(S.set.micLabel || '이름 없는 마이크') + '</span><span class="row-s">지금 연결되어 있지 않습니다. 수신기를 꽂으면 목록에 나옵니다. 연결되지 않으면 폰 마이크로 녹음합니다.</span></span><span class="row-r warn">연결 안 됨</span></div>';
    return html;
  }
  function micBody(list, wait) {
    var on = Rec.isOn(), lab = Rec.label();
    return '<p class="sub">무선 마이크 수신기를 폰에 꽂은 뒤 목록에서 고르세요. 고른 마이크는 다음 녹음부터 쓰고, 녹음 중이면 바로 바뀝니다.</p>' +
      (wait ? '<p class="hint">' + esc(wait) + '</p>' : '') +
      (ui.micErr ? '<p class="hint warn-t">' + esc(ui.micErr) + '</p>' : '') +
      '<div class="rows">' + micRows(list) + '</div>' +
      '<p class="rec-in"><span class="rec-in-t">지금 들어오는 입력: ' + esc(lab || '없음') + (Rec.fellBack() ? ' (고른 마이크를 찾지 못해 폰 마이크)' : '') + '</span><span class="lv big" title="들어오는 소리 크기"><i id="mic-lv"></i></span></p>' +
      '<p class="hint">마이크에 대고 말하면 주황 막대가 움직여야 합니다. 막대가 움직이지 않으면 송신기 전원, 음소거, 수신기 연결을 확인하세요.</p>' +
      '<div class="btn-col"><button class="btn tonal" data-act="micTest"' + (on ? ' disabled' : '') + '>3초 녹음해서 듣기</button>' +
      '<button class="btn tonal" data-act="micStt"' + (on ? ' disabled' : '') + '>받아쓰기까지 시험(오늘 받아쓰기 한도 1회 사용)</button></div>' +
      (on ? '<p class="hint">수업 녹음 중에는 시험 녹음을 할 수 없습니다. 위 막대로 소리가 들어오는지만 확인하세요.</p>' : '') +
      '<div id="mic-out">' + (ui.micOut || '') + '</div>' +
      '<div class="tog"><span>마이크 소리 그대로 받기<small>무선 마이크 소리가 끊기거나 작게 들릴 때 켭니다. 폰의 소음 제거와 자동 음량 조절을 끕니다.</small></span><button class="switch' + (S.set.micRaw ? ' on' : '') + '" data-act="micRaw" role="switch" aria-checked="' + (!!S.set.micRaw) + '"><i></i></button></div>';
  }
  async function micList() {
    var list = [];
    try { list = (await Rec.devices()).filter(function (d) { return d.id; }); } catch (e) { }
    if (sheetOpen !== 'mic') return;
    var b = $('sheet-b'); if (b) b.innerHTML = micBody(list);
  }
  A.micSheet = async function () {
    ui.micOut = ''; ui.micErr = '';
    openSheet('mic', '마이크 고르기·시험', micBody([], '마이크를 여는 중입니다.'), '<button class="btn primary" data-act="sheetClose">닫기</button>', { full: true });
    try { await Rec.probeStart(); } catch (e) { ui.micErr = (e && e.message) || '마이크를 열지 못했습니다.'; }
    if (sheetOpen !== 'mic') { if (!Rec.isOn()) Rec.probeStop(); return; }
    Rec.onDevices(function () { if (sheetOpen === 'mic') micList(); });
    await micList();
  };
  A.micPick = async function (el) {
    S.set.micId = el.getAttribute('data-id') || '';
    S.set.micLabel = S.set.micId ? (el.getAttribute('data-label') || '') : '';
    M.saveSet();
    try { await Rec.setPref({ id: S.set.micId, label: S.set.micLabel, raw: !!S.set.micRaw }); } catch (e) { }
    toast(S.set.micId ? '마이크를 골랐습니다: ' + (S.set.micLabel || '이름 없는 마이크') : '폰이 고르는 마이크로 바꿨습니다.');
    await micList(); onRecState();
  };
  A.micRaw = async function () {
    S.set.micRaw = !S.set.micRaw; M.saveSet();
    try { await Rec.setPref({ id: S.set.micId || '', label: S.set.micLabel || '', raw: !!S.set.micRaw }); } catch (e) { }
    await micList();
  };
  function micOut(html) { ui.micOut = html; var o = $('mic-out'); if (o && sheetOpen === 'mic') o.innerHTML = html; }
  A.micTest = async function (el) {
    if (Rec.isOn()) { toast('수업 녹음 중에는 시험 녹음을 할 수 없습니다.', 'warn'); return; }
    el.disabled = true; micOut('<p class="hint">3초 동안 평소 목소리로 말해 보세요.</p>');
    try {
      var blob = await Rec.test(3000);
      if (ui.micUrl) { try { URL.revokeObjectURL(ui.micUrl); } catch (e) { } }
      ui.micUrl = URL.createObjectURL(blob);
      micOut('<p class="hint">녹음된 소리를 들어 보세요. 목소리가 또렷하면 됩니다.</p><audio controls src="' + ui.micUrl + '"></audio>');
    } catch (e) { micOut('<p class="hint warn-t">' + esc((e && e.message) || '시험 녹음을 하지 못했습니다.') + '</p>'); }
    el.disabled = false;
  };
  A.micStt = async function (el) {
    if (Rec.isOn()) { toast('수업 녹음 중에는 시험 녹음을 할 수 없습니다.', 'warn'); return; }
    if (AI.left('stt') <= 0) { toast(AI.capMsg('stt'), 'warn', 5000); return; }
    el.disabled = true; micOut('<p class="hint">4초 동안 평소 목소리로 말해 보세요. 그다음 받아쓰기 서버로 보냅니다.</p>');
    try {
      var blob = await Rec.test(4000);
      micOut('<p class="hint">받아쓰는 중입니다.</p>');
      var t = cleanTx(await AI.stt(blob));
      micOut(t ? '<p class="hint">받아쓴 글</p><p class="tx">' + esc(t) + '</p>' : '<p class="hint warn-t">받아쓴 글이 없습니다. 마이크를 입 가까이에 달고 다시 해 보세요.</p>');
    } catch (e) { micOut('<p class="hint warn-t">' + esc((e && e.message) || '받아쓰기 시험을 하지 못했습니다.') + '</p>'); }
    el.disabled = false;
  };

  // ---------- 지난 기록 합치기 ----------
  function noLive() { if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return false; } return true; }
  function mergeLines(res, history) {
    var t = res.stat, a = [], w = [];
    a.push('회원: 새로 추가 ' + t.mAdd + '명' + (t.mSame ? ', 이미 있는 회원 ' + t.mSame + '명' : ''));
    if (history) a.push('지난 수업: 새로 ' + t.sAdd + '건' + (t.sUpd ? ', 다시 들여와 바꿈 ' + t.sUpd + '건' : ''));
    else a.push('수업: 새로 ' + t.sAdd + '건' + (t.sUpd ? ', 파일 쪽이 최신이라 바꿈 ' + t.sUpd + '건' : '') + (t.sKeep ? ', 이 기기 쪽이 최신이라 그대로 ' + t.sKeep + '건' : ''));
    if (t.iAdd) a.push('인바디: 새로 ' + t.iAdd + '건');
    if (t.lAdd || t.lDel) a.push('횟수 기록: 새로 ' + t.lAdd + '건' + (t.lDel ? ', 되돌림 ' + t.lDel + '건' : ''));
    if (history && res.put.members.length) w.push('이 기기에 같은 이름이 없어 새 회원으로 추가: ' + res.put.members.slice(0, 8).map(function (m) { return m.name; }).join(', ') + (res.put.members.length > 8 ? ' 외 ' + (res.put.members.length - 8) + '명' : '') + '. 이름이 조금 달라서 새로 생긴 것이면 취소하고 표의 이름을 앱과 같게 고쳐 주세요.');
    if (t.mDup) w.push('이름이 같은 다른 회원 ' + t.mDup + '명은 따로 추가됩니다.');
    if (t.amb.length) w.push('같은 이름의 회원이 여럿이라 어느 회원인지 정하지 못해 들여오지 않는 이름: ' + t.amb.slice(0, 5).join(', ') + (t.amb.length > 5 ? ' 외 ' + (t.amb.length - 5) + '명' : '') + '.');
    if (t.sLive) w.push('진행 중이던 수업 ' + t.sLive + '건은 들여오지 않습니다.');
    if (t.sLost) w.push('회원을 정하지 못한 수업 ' + t.sLost + '건은 들여오지 않습니다.');
    return '<div class="kv">' + a.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' + (w.length ? '<p class="hint warn-t">' + w.map(esc).join('<br>') + '</p>' : '');
  }
  function mergeEmpty(res) { return !res.put.members.length && !res.put.sessions.length && !res.put.inbody.length && !res.put.ledger.length && !res.del.ledger.length; }
  A.mergeData = function () {
    if (!noLive()) return;
    var f = $('mrg-file'); if (f) { f.value = ''; f.click(); }
  };
  function readText(file, cb) {
    var rd = new FileReader();
    rd.onload = function () {
      var t = String(rd.result || '');
      // 엑셀에서 저장한 CSV는 한글이 EUC-KR일 때가 많다. 깨진 글자가 보이면 그 방식으로 다시 읽는다.
      if (t.indexOf('\uFFFD') >= 0) {
        var r2 = new FileReader();
        r2.onload = function () { cb(String(r2.result || '')); };
        r2.onerror = function () { cb(t); };
        try { r2.readAsText(file, 'euc-kr'); } catch (e) { cb(t); }
        return;
      }
      cb(t);
    };
    rd.onerror = function () { toast('파일을 읽지 못했습니다.', 'warn'); };
    rd.readAsText(file);
  }
  function mergeFile(el) {
    var file = el.files && el.files[0]; if (!file) return;
    readText(file, function (txt) {
      var dump = null; try { dump = JSON.parse(txt); } catch (e) { }
      if (!dump || dump.app !== 'ngpt' || !dump.data) { toast('이 앱의 백업 파일이 아닙니다.', 'warn', 4000); return; }
      if (!noLive()) return;
      M.flush();
      var hist = dump.kind === 'migrate', res = L.mergeDump(M.current(), dump.data, hist ? { history: true } : {});
      var body = '<p class="sub">' + (hist ? '지난 기록으로 들여옵니다. 옮긴 기록은 수업 확인과 횟수 차감을 하지 않습니다.' : '이 기기의 자료는 지우지 않고, 파일에만 있는 것을 더합니다. 같은 수업이 양쪽에 있으면 더 나중에 고친 쪽을 남깁니다.') + '</p>' + mergeLines(res, hist);
      if (mergeEmpty(res)) { openSheet('merge', '백업 파일 합치기', body + '<p class="hint">더할 것이 없습니다. 이 기기에 이미 같은 자료가 있습니다.</p>'); return; }
      ui.mergeRes = res;
      openSheet('merge', '백업 파일 합치기', body, '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="mergeGo">합치기</button>');
    });
  }
  A.mergeGo = async function () {
    var res = ui.mergeRes; ui.mergeRes = null; closeSheet();
    if (!res || !noLive()) return;
    await M.applyMerge(res);
    toast('합쳤습니다.'); render(false);
  };
  A.tableSheet = function () {
    if (!noLive()) return;
    ui.tbl = null;
    openSheet('table', '표로 지난 기록 가져오기',
      '<p class="sub">스프레드시트에서 표를 통째로 복사해 붙여 넣거나, CSV 파일을 고르세요. 첫 줄은 칸 이름이어야 합니다.</p>' +
      '<p class="hint">읽는 칸: 회원(이름), 날짜, 운동(종목), 무게, 횟수, 세트, 메모, 부위. 날짜와 운동 칸은 꼭 있어야 합니다. 무게·횟수는 세트마다 “60/70/80”처럼 적어도 됩니다. 회원·날짜 칸이 비어 있는 줄은 윗줄 값을 이어 씁니다.</p>' +
      fld('표 붙여 넣기', '<textarea id="tbl-text" rows="6" placeholder="날짜, 운동, 무게, 횟수, 세트"></textarea>') +
      '<div class="btn-col"><button class="btn tonal" data-act="tblFile">CSV 파일 고르기</button></div><input type="file" id="tbl-file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden>' +
      fld('표에 회원 칸이 없을 때 쓸 회원 이름', '<input type="text" id="tbl-member" maxlength="30" autocomplete="off" placeholder="앱에 있는 이름 그대로">') +
      '<div id="tbl-out"></div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button><button class="btn primary" data-act="tblRead">읽어 보기</button>', { full: true });
  };
  A.tblFile = function () { var f = $('tbl-file'); if (f) { f.value = ''; f.click(); } };
  function tblFileRead(el) {
    var file = el.files && el.files[0]; if (!file) return;
    readText(file, function (txt) { var t = $('tbl-text'); if (!t) return; t.value = txt; fitArea(t); A.tblRead(); });
  }
  A.tblRead = function () {
    var t = $('tbl-text'), out = $('tbl-out'); if (!t || !out) return;
    ui.tbl = null;
    var now = Date.now(), p = L.parseTable(t.value, now);
    if (!p.lines && !p.miss.length) { out.innerHTML = '<p class="hint warn-t">읽을 줄이 없습니다. 첫 줄(칸 이름)과 기록 줄을 함께 붙여 넣으세요.</p>'; return; }
    if (p.miss.length) { out.innerHTML = '<p class="hint warn-t">' + esc(p.miss.join(', ')) + ' 칸을 찾지 못했습니다. 첫 줄에 칸 이름(예: 날짜, 운동)이 있어야 합니다.</p>'; return; }
    var dump = L.tableToDump(p.rows, val('tbl-member'), now);
    var res = L.mergeDump(M.current(), dump.data, { history: true });
    var html = '<div class="kv"><p>' + esc('읽은 줄: ' + p.rows.length + '줄 (전체 ' + p.lines + '줄)') + '</p></div>';
    if (dump.skipped) html += '<p class="hint warn-t">' + esc('회원 이름이 없어 뺀 줄: ' + dump.skipped + '줄. 위 칸에 회원 이름을 넣으면 그 회원 기록으로 들여옵니다.') + '</p>';
    if (p.bad.length) html += '<p class="hint warn-t">' + esc('읽지 못한 줄 ' + p.bad.length + '줄') + '<br>' + p.bad.slice(0, 8).map(function (b) { return esc(b.n + '번째 줄: ' + b.why + ' (' + b.text + ')'); }).join('<br>') + (p.bad.length > 8 ? '<br>' + esc('외 ' + (p.bad.length - 8) + '줄') : '') + '</p>';
    html += mergeLines(res, true);
    if (res.put.sessions.length) {
      ui.tbl = res;
      html += '<div class="btn-col"><button class="btn primary" data-act="tblGo">지난 수업 ' + res.put.sessions.length + '건 들여오기</button></div>';
    } else html += '<p class="hint">들여올 수업이 없습니다.</p>';
    out.innerHTML = html;
  };
  A.tblGo = async function () {
    var res = ui.tbl; ui.tbl = null; closeSheet();
    if (!res || !noLive()) return;
    await M.applyMerge(res);
    toast('지난 수업 ' + res.put.sessions.length + '건을 들여왔습니다. ‘옮긴 기록’으로 표시됩니다.', '', 4500); render(false);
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
    else if (el.id === 'mrg-file' && ev.type === 'change') mergeFile(el);
    else if (el.id === 'tbl-file' && ev.type === 'change') tblFileRead(el);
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
  var lockLost = false, tickT = null, lvT = null;
  function lockNotice(taken) {
    lockLost = true;
    try { if (tickT) clearInterval(tickT); if (lvT) clearInterval(lvT); } catch (e) { }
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
    autoSweep();
    NG.Auth.load();
    ui.obBranch = NG.Auth.user() === '이상렬' ? '피티앤골프 스튜디오' : ui.obBranch;
    render(false);
    // 로그인 확인: 토큰을 하루 한 번 새로 받고, 비밀번호가 바뀌었으면 로그인 화면으로, 서버가 준비됐으면 비밀번호 로그인으로
    NG.Auth.check().then(function (st) { if (st === 'out') render(false); else if (st === 'ok') ibSync(); }, function () { });
    recoverAi();
    tickT = setInterval(tick, 1000); tick();
    lvT = setInterval(meterTick, 250);
    registerSW();
    if (S.set.onboarded) persist();
    NG.Live.onChange = function () { if (cur.name === 'member' || cur.name === 'review') render(true); };
    NG.CRM.onChange = function () { if (cur.name === 'settings' && !sheetOpen && !typing()) render(true); };
    NG.IB.onChange = function (r) {
      if (r && r.made && !sheetOpen) toast('인바디 회원 ' + r.made + '명을 새로 등록했습니다.', '', 4000);
      if (r && (r.added || cur.name === 'settings' || cur.name === 'home' || cur.name === 'members')) ibRefresh();
    };
    NG.IB.load().then(function () { if (NG.IB.on()) NG.IB.fetch(true); }, function () { });
    NG.CRM.load().then(function () { if (NG.CRM.on()) { NG.CRM.resume(); if (cur.name === 'settings' || cur.name === 'member') render(true); } }, function () { });
    // 내셔널짐 주소가 열렸는지 확인(12시간에 한 번). 옛 주소에서 연 앱이면 이사 안내를 띄운다.
    NG.Live.probe(false).then(function (ok) { if (ok && location.origin !== L.PUBLIC_BASE && (cur.name === 'home' || cur.name === 'settings') && !sheetOpen && !typing()) render(true); }, function () { });
    if (S.members.some(function (m) { return m.rid; })) NG.Live.resume();
    try { NG.Media.flush(); } catch (e) { }
  }
  NG.boot = boot; NG._flushStale = flushStale;
  NG._t = { Q: Q, pump: pump, enqueue: enqueue, trimQueue: trimQueue, AUDIO_MAX: AUDIO_MAX, SEND_GAP: SEND_GAP, finishLesson: finishLesson, organize: organize, tick: tick, cleanTx: cleanTx, autoSweep: autoSweep, autoPlan: autoPlan, recAlert: recAlert };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
