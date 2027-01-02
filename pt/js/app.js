/* 내셔널짐 PT 수업일지 — 동작(화면 전환·입력 처리·수업 진행·받아쓰기 대기열) */
(function (g) {
  'use strict';
  var NG = g.NG, U = NG.U, L = NG.L, S = NG.S, M = NG.M, V = NG.V, ui = NG.ui, DB = NG.DB, AI = NG.AI, Rec = NG.Rec;
  var Nat = Rec && Rec.native ? Rec : null;   // 설치형 앱 안의 녹음(recnative.js). 웹에서는 늘 null 이라 Nat 이 붙은 줄은 아무 일도 하지 않는다
  var esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var cur = { name: '', id: '' };
  var A = NG.A = {}, I = NG.I = {};
  ui.orgBusy = {}; ui.recTried = {}; ui.overToast = {}; ui.longToast = {}; ui.planBusy = {}; ui.orgAgain = {};

  function healthOk(m) { return !!(m && m.consent && m.consent.health); }
  // ---------- 다른 파일의 함수가 없을 때(옛 캐시가 섞였을 때 등)에도 앱이 열리도록 하는 얇은 대체 함수 ----------
  function has(o, k) { return !!(o && typeof o[k] === 'function'); }
  // 녹음 끊김 알림(alert.js). 어떤 까닭으로든 되지 않아도 수업과 녹음은 그대로 간다
  function al(k) { try { if (has(NG.Alert, k)) return NG.Alert[k](); } catch (e) { } }
  function setsDone(e) { return L.filledSets(e).some(function (x) { return x.done; }); }
  // 실제로 한 운동인가: 확인을 기다리는 AI 제안이 아니고, 완료한 세트가 있거나 숫자 없이 '함'으로 확인한 운동
  function perf(e) { return has(L, 'performed') ? !!L.performed(e) : !!(e && !e.need && (e.did === true || setsDone(e))); }
  function perfEntries(s) { return (s.entries || []).filter(perf); }
  // 무게·횟수 없이 완료만 눌러 둔 줄(계획에서 왔거나 손으로 넣은 것). 한 운동이지만 숫자는 아직 모른다
  function bareRow(e) { return e.src !== 'ai' && perf(e) && !L.filledSets(e).length; }
  function needEntries(s) { return (s.entries || []).filter(function (e) { return e && e.need; }); }
  function entryFb(e) {
    if (has(L, 'entryFb')) return L.entryFb(e || {});
    var f = (e && e.fb) || {};
    return { w: String(f.w || ''), f: String(f.f || ''), c: Array.isArray(f.c) ? f.c : [] };
  }
  function hasFb(e) { var f = entryFb(e); return !!(f.w || f.f || (f.c && f.c.length)); }
  function reportReady(s) {
    if (has(L, 'reportReady')) return L.reportReady(s);
    var ex = perfEntries(s).filter(function (e) { return e.name; }).length, sum = !!String(s.summary || '').trim(), coach = U.lines(s.coaching).length > 0;
    return { ok: !!s.imp || ex > 0 || sum || coach, ex: ex, sum: sum, coach: coach };
  }
  function segmentsOf(s) {
    if (has(L, 'segmentsOf')) return L.segmentsOf(s);
    return (s.tx || []).slice().sort(function (a, b) { return a.q - b.q; }).filter(function (x) { return x && x.t; }).map(function (x) { return { i: x.q, min: x.at != null ? Math.round(x.at / 60000) : null, t: x.t }; });
  }
  function composeAi(s) { if (has(L, 'composeAi')) { try { L.composeAi(s); } catch (e) { } } }
  // 받아쓴 글 다듬기(지어낸 문장·되풀이 걸러내기)는 logic.js 가 한다
  function cleanStt(t) {
    if (has(L, 'cleanStt')) return L.cleanStt(t);
    t = String(t || '').replace(/\s{2,}/g, ' ').trim();
    return t.length < 2 ? '' : t;
  }
  // AI.stt 결과를 한 모양으로 맞춘다(옛 ai.js 는 글자만 돌려줬다)
  function sttRes(r) {
    if (r && typeof r === 'object') return { text: String(r.text || ''), turns: r.turns || null, engine: String(r.engine || ''), dur: Number(r.dur) || 0, v: r.v || 0, miss: r.miss || [], usd: Number(r.usd) || 0, words: Number(r.words) || 0, hint: Number(r.hint) || 0 };
    return { text: cleanStt(r), turns: null, engine: '', dur: 0, v: 0, miss: [], usd: 0, words: 0 };
  }
  // 혼자 말한 녹음(말로 기록·말로 정리·마이크 점검)에는 말한 사람 표시가 필요 없다
  function plainTx(t) { return String(t || '').replace(/(^|\s)[A-Z]:\s/g, '$1').trim(); }
  // 그 회원의 동의로 쓸 수 있는 받아쓰기 길: 'v5' 서버가 정한 차례(5판) · '' ElevenLabs, Groq(4판) · 'groq' Groq 로만(그보다 앞선 판). at = 녹음을 시작한 때
  function sttEng(m, at) { return has(M, 'sttEng') ? M.sttEng(m, at) : 'groq'; }
  // 새 문구로 서명하면 더 정확한 받아쓰기를 쓰게 되는 회원인가. 저장 서버에 그 엔진이 정말 있을 때만 그렇다(마지막으로 안 값. 모르면 아니라고 본다)
  // 잔액이나 열쇠 때문에 그 엔진이 멈춰 있는 동안에도 아니다: 서명해도 달라지는 것이 없다
  function sttGain(m) { try { return has(M, 'sttGain') && has(AI, 'caps') && M.sttGain(m, AI.caps().stt) && !(has(AI, 'sttDown') && AI.sttDown()); } catch (e) { return false; } }
  // 녹음에 동의한 회원인가. 아니면 이 회원의 것은 받아쓰기·AI 업체로 아무것도 보내지 않는다(트레이너 본인 목소리로 하는 마이크 점검은 빼고).
  function recOk(m) { return has(M, 'recOk') ? !!M.recOk(m) : !!(m && m.consent && m.consent.rec); }
  function hideName(m, v) { return m && m.name && has(M, 'hideName') ? M.hideName(m.name, v) : v; }
  // 동의 전이라 쓸 수 없는 기능을 눌렀을 때
  function csSheet(m, what, instead) {
    openSheet('csneed', '아직 동의를 받지 않았습니다', '<div class="gate"><p class="sub">' + esc(what) + '</p>' + (instead ? '<p class="hint">' + esc(instead) + '</p>' : '') + '<div class="btn-col">' +
      (m && m.id ? '<a class="btn primary" href="#/consent/' + esc(encodeURIComponent(m.id)) + '">동의 받기</a>' : '') + '<button class="btn ghost" data-act="sheetClose">닫기</button></div></div>');
  }
  function clipOn() { return has(Rec, 'clipOn') ? !!Rec.clipOn() : !!Rec.clip; }
  // 저절로 끊긴 녹음도 치운다(남겨 두면 다음 "말로 기록"이 지난번 말을 다시 받아쓴다)
  function clipEnd() { if (Rec.clip || clipOn()) { try { var p = Rec.clipStop(); if (p && p.catch) p.catch(function () { }); } catch (e) { } } }
  function micPref() { return { id: S.set.micId || '', label: S.set.micLabel || '', raw: S.set.micProc !== true }; }
  function buzz() {
    dimOff();   // 소리로 알릴 때는 와서 볼 것이 있다: 어둡게 덮어 둔 것을 걷는다. 소리 없는 경고는 덮은 채로 글만 보인다(dimTick)
    if (S.set.beep === false) return;
    try { if (g.navigator && navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) { }
    try { Rec.beep(2); } catch (e) { }
  }
  function curSession() { return (cur.name === 'lesson' || cur.name === 'review') ? M.session(cur.id) : null; }
  function entryOf(s, eid) { for (var i = 0; i < (s.entries || []).length; i++) if (s.entries[i].id === eid) return s.entries[i]; return null; }
  function fld(label, inner) { return '<label class="fld"><span>' + label + '</span>' + inner + '</label>'; }
  function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }

  // ---------- 알림 줄 ----------
  var toastT = null;
  function toast(msg, kind, ms) {
    var r = $('toast-root'); if (!r) return;
    r.classList.toggle('up', typing());
    r.innerHTML = '<div class="toast' + (kind ? ' ' + kind : '') + '" role="status">' + V.sen(esc(msg)) + '</div>';   // 글자 수에 밀려 문장 가운데에서 꺾이지 않게 문장마다 묶는다
    clearTimeout(toastT); toastT = setTimeout(function () { r.innerHTML = ''; }, ms || 2800);
  }
  function fail(e) { try { console.error(e); } catch (_) { } toast('문제가 생겼습니다: ' + ((e && e.message) || e), 'warn', 5000); }

  // ---------- 아래에서 올라오는 창 ----------
  // winN 창이 바뀐 차례 · downN 손가락을 댄 때의 그것(-1 = 모름) · selfAt 창이나 화면이 저절로 바뀐 때(strayWin)
  var sheetOpen = null, winN = 0, downN = -1, selfAt = 0;
  // opt: full 화면을 거의 채운다 · lock 답을 골라야 닫힌다 · cls 창에 붙일 모양 · x 오른쪽 위의 “닫기”가 할 일
  function openSheet(name, title, body, foot, opt) {
    opt = opt || {}; ui.fix = null; dimOff();
    if (sheetOpen === 'recap') recapKeep();   // clipEnd 보다 먼저: 말하던 녹음을 버리지 않고 받아쓰기로 넘긴다
    clipEnd();
    if (sheetOpen === 'mic' && name !== 'mic') micRelease();
    if (sheetOpen === 'cmp' && name !== 'cmp') cmpLeave();
    if (sheetOpen === 'cam' && name !== 'cam' && !(ui.cam && ui.cam.busy)) camOff();   // 자동 종료 안내가 카메라 창을 대신하면 카메라를 끈다(찍는 중이면 다 찍은 뒤 camShoot 이 끈다)
    sheetOpen = name; winN++;
    $('sheet-root').innerHTML = '<div class="sheet-bg"' + (opt.lock ? '' : ' data-act="sheetClose"') + '></div>' +
      '<div class="sheet' + (opt.full ? ' full' : '') + (opt.cls ? ' ' + opt.cls : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="sheet-h"><h2>' + esc(title) + '</h2>' + (opt.lock && !opt.x ? '' : '<button class="link" data-act="' + (opt.x || 'sheetClose') + '">닫기</button>') + '</div>' +
      '<div class="sheet-b" id="sheet-b">' + body + '</div>' + (foot ? '<div class="sheet-f">' + foot + '</div>' : '') + '</div>';
    document.body.classList.add('has-sheet');
    fitAreas($('sheet-root')); U.fit($('sheet-root'));
  }
  // 글 칸 높이를 내용에 맞춘다(아이폰은 글 칸을 손으로 늘릴 수 없다)
  function fitArea(t) {
    if (!t || t.tagName !== 'TEXTAREA') return;
    t.style.height = 'auto';
    var h = t.scrollHeight;
    if (h) t.style.height = (t.closest('.review') ? h + 2 : Math.min(h + 2, 560)) + 'px';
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
    try { document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px'); document.documentElement.classList.toggle('kb', kb > 80); document.documentElement.style.setProperty('--vt', Math.max(0, Math.round(vv.offsetTop)) + 'px'); } catch (e) { }
  }
  function closeSheet() {
    if (sheetOpen === 'recap') recapKeep();
    clipEnd();
    if (!sheetOpen) return;
    if (sheetOpen === 'mic') micRelease();
    if (sheetOpen === 'cmp') cmpLeave();
    if (sheetOpen === 'cam') camOff();
    sheetOpen = null; winN++; ui.voice = null; ui.fix = null; ui.onOk = null; ui.recapS = null;
    $('sheet-root').innerHTML = '';
    document.body.classList.remove('has-sheet');
    if (ui.staleReview) setTimeout(function () { if (NG._flushStale) NG._flushStale(); }, 50);
    if (ui.cntLate) setTimeout(cntDraw, 50);
    if (ui.ibSaid || ui.ibNew || (NG.IB && NG.IB.late())) setTimeout(ibLater, 50);
    if (ui.finO) { ui.finO = null; setTimeout(autoSweep, 50); }   // 확정을 그만두었으면 미뤄 둔 자동 확인을 다시 본다
  }
  function closeSelf() { if (sheetOpen) { closeSheet(); selfAt = Date.now(); } }   // 사람이 닫은 것이 아니다
  A.sheetClose = function () { closeSheet(); };
  // text 가 목록이면 한 줄에 하나씩 적는다(빈 것은 뺀다). 그때 "!"로 시작하는 줄은 사라지거나 되돌릴 수 없는 일이고, 줄을 바꾼 뒤의 글은 그러지 않게 하는 길이다.
  // no 는 왼쪽 단추의 이름이다: “취소 | 수업 취소”처럼 어느 쪽이 지우는 것인지 헷갈릴 때 적는다
  function confirmSheet(title, text, okLabel, onOk, danger, no) {
    var line = function (c, x) { x = x.split('\n'); return '<p class="' + c + '">' + glue(x[0]) + (x[1] ? ' <span class="how">' + glue(x[1]) + '</span>' : '') + '</p>'; };
    openSheet('confirm', title, [].concat(text).filter(Boolean).map(function (x) { return x.charAt(0) === '!' ? line('no-undo', x.slice(1)) : line('sub', x); }).join(''), '<button class="btn ghost" data-act="sheetClose">' + esc(no || '취소') + '</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="confirmOk">' + esc(okLabel) + '</button>');
    ui.onOk = onOk;
  }
  // 가운뎃점으로 이은 말(사진·영상)과 괄호 속(사진 2장)은 줄 끝에서 갈라지지 않게 묶고, 줄은 문장 사이에서 먼저 바뀌게 한다
  function glue(t) { return V.sen(t.split(/([^\s(]{1,8}·[^\s(]{1,8}|\([^()]{1,16}\))/).map(function (x, i) { return i % 2 ? '<span class="nm">' + esc(x) + '</span>' : esc(x); }).join('')); }
  A.confirmOk = function () { var f = ui.onOk; closeSheet(); if (f) return f(); };

  // ---------- 화면 전환 ----------
  function dec(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parse() {
    var p = location.hash.replace(/^#\/?/, '').split('/');
    return { name: p[0] || 'home', id: p[1] ? dec(p[1]) : '', sub: p.length > 2 ? dec(p.slice(2).join('/')) : '' };
  }
  function go(hash) { if (location.hash === hash) render(false); else location.hash = hash; }
  // 녹음 끊김 알림을 누르면 #rec 로 열린다: 진행 중인 수업으로, 없으면 오늘 화면으로 바꾼다. 이미 그 수업 화면이면 true(열어 둔 창과 치던 글을 그대로 둔다).
  // #far 는 사파리에서 하던 수업의 녹음이 멈췄다는 알림이다. 그 수업은 이 앱(아이폰의 홈 화면 앱)에 없으므로, 어디로 가서 무엇을 볼지 말한다
  function recHash() {
    var f = location.hash === '#far'; if ((!f && location.hash !== '#rec') || !S.ready) return false;
    var lv = M.live();
    try { g.history.replaceState(null, '', lv ? '#/lesson/' + lv.id : '#/'); } catch (e) { return false; }
    if (f && !lv) setTimeout(farSheet, 0);   // 화면을 그린 다음에
    return !!lv && cur.name === 'lesson' && cur.id === lv.id;
  }
  function farSheet() {
    openSheet('far', '사파리에서 확인하세요', '<div class="gate"><p class="sub">수업 녹음은 사파리에서 하고 있습니다. 이 앱을 닫고 사파리를 열어 수업 화면의 “녹음 중” 표시를 확인하세요.</p><p class="hint">“녹음이 멈췄습니다”가 보이면 “눌러서 이어가기”를 누르고, 마이크 허용을 물으면 허용을 누르세요.</p><div class="btn-col"><button class="btn primary" data-act="sheetClose">확인했습니다</button></div></div>');
  }
  // 치던 칸에서 손을 뗀다. 화면을 바꾸면 치던 칸이 사라지면서 뒤늦게 change 가 오는데, 그때 cur 가 이미 다음 수업이면 그 글이 다른 회원의 일지에 들어간다. 그래서 cur 를 바꾸기 전에 부른다
  function blurOut() { var a = document.activeElement; if (a && a !== document.body && a.blur) { try { a.blur(); } catch (e) { } } }
  // 단추를 누르고 있는 사이에 그 자리를 다시 그리면 누르던 단추가 없어진다: 아이폰은 그 누름을 버리고, 안드로이드는 그 자리에 새로 온 단추를 누른다.
  // 그래서 뒤에서 온 변화(AI 답, 받아쓰기, 올리기)를 그리는 일은 누름이 끝난 뒤로 미룬다(calm 이 true). 손가락을 대고만 있어도 1.5초 뒤에는 그린다
  var press = 0, pressIn = false, after = {};   // pressIn = 누르는 것이 단추가 아니라 글을 적는 칸이다
  function calm(k, f) { if (press) after[k] = f; return !!press; }
  function pressOn(ev) {
    downN = winN;
    var el = ev.target, b = el && el.closest && el.closest('button,a,input,select,textarea,summary,label,[data-act]'); if (!b) return;
    pressIn = /^(INPUT|SELECT|TEXTAREA)$/.test(b.tagName); clearTimeout(press); press = setTimeout(pressOff, 1500);
  }
  function pressUp() { if (press) { clearTimeout(press); press = setTimeout(pressOff, 400); } }   // 손을 뗀 뒤 누름(click)이 오기까지
  function pressOff() {
    if (!press) return; clearTimeout(press); press = 0;
    setTimeout(function () { var l = after; after = {}; Object.keys(l).forEach(function (k) { try { l[k](); } catch (e) { } }); }, 0);   // 누른 일을 먼저 한다
  }
  // 누르는 사이에 글을 바꾼 칸의 커서를 글 끝에 다시 놓는다. 사파리 계열은 그 칸을 누르는 중에 글이 바뀌면 커서를 잃어, 자판이 떠도 적는 글이 들어가지 않는다
  function caret(el) {
    if (pressIn) setTimeout(function () { if (document.activeElement === el) { try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { } } }, 0);
  }
  NG.calm = calm;
  // 누르는 중이면 화면을 나중에 그린다(true). 보이는 것과 기록이 달라졌으면 그때까지 못 본 것이 있는 것으로 둔다(ui.unseen): 확정이나 맞음을 누른 것이면 먼저 보여 준다
  function lateAll() {
    if (!calm('all', drawLate)) return false;
    var s = cur.name === 'review' && curSession();
    if (s && !(shown('entries', V.entriesHtml(s)) && shown('plan-edit', V.planEditHtml(s)) && TEXT_F.every(function (f) { var el = fieldEl(f); return !el || el.value === fieldVal(s, f); }))) ui.unseen = true;
    return true;
  }
  // 직접 고친 숫자를 따라 그리려고 미뤄 둔 것(own)은 누름이 끝났으니 바로 그린다. 그래야 누른 줄이 그 사이에 바뀌었는지(moved) 견줄 때 직접 고친 것이 걸리지 않는다
  function ownNow() { Object.keys(after).forEach(function (k) { if (k.indexOf('own') !== 0) return; var f = after[k]; delete after[k]; try { f(); } catch (e) { } }); }
  // 미뤄 둔 화면을 그린다. 그사이 창이 열렸거나 글을 치기 시작했으면 그에 맞게
  function drawLate() {
    var s = cur.name === 'review' && curSession();
    if (s) { ui.unseen = false; refreshReview(s); } else if (!typing()) render(true); else if (cur.name === 'lesson' && !inside('entries') && (s = curSession())) refreshEntries(s);
  }
  // 누르는 사이에 바뀐 것을 아직 그리지 못했다(after): 누른 단추(el)가 든 줄이 새 자료에서 없어졌거나 달라졌는가. 줄 번호로 찾는 단추는 다른 줄에 떨어진다
  // 직접 고친 숫자를 따라가는 것(own)은 바로 앞에서 ownNow 가 그렸다
  function moved(el) {
    var s = cur.name === 'review' && Object.keys(after).length ? curSession() : null, row = s && el.closest('#ai-card .sus, #entries .ex, #plan-edit .plan-row'), t, b;
    if (!row) return false;
    t = document.createElement('div'); t.innerHTML = V.aiCardHtml(s) + V.entriesHtml(s) + V.planEditHtml(s);
    b = [].filter.call(t.querySelectorAll('[data-act]'), function (x) { return ['data-act', 'data-e', 'data-i', 'data-k'].every(function (k) { return x.getAttribute(k) === el.getAttribute(k); }); })[0];
    return !b || see(b.closest('.sus, .ex, .plan-row')) !== see(row);
  }
  function render(keep) {
    if (!S.ready || lockLost) return;
    if (keep && lateAll()) return;
    ui.unseen = ui.ibNew = false;
    var app = $('app'), y = g.scrollY || 0, r = parse(), html, m, s;
    if (r.name !== cur.name || r.id !== cur.id || (r.sub || '') !== (cur.sub || '')) blurOut();
    if (!NG.Auth.ok()) { cur = { name: 'login', id: '' }; app.innerHTML = V.login(); document.body.className = 'no-tabs'; haltShow(); return; }
    if (!S.set.onboarded) { cur = { name: 'onboard', id: '' }; app.innerHTML = V.onboard(); document.body.className = 'no-tabs'; haltShow(); return; }
    if (/^(member|period|consent)$/.test(r.name) && !M.member(r.id) && (m = NG.IB.went(r.id))) {   // 이미 있는 회원과 합쳐진 사람이다: 그 회원을 연다
      m = '#/' + r.name + '/' + m;
      try { history.replaceState(null, '', m); r = parse(); } catch (e) { location.replace(m); return; }
    }
    var same = cur.name === r.name && cur.id === r.id && (cur.sub || '') === (r.sub || '');
    if (!same) ui.cntAns = {};
    if (!same && NG.IB.late()) setTimeout(ibLater, 50);
    switch (r.name) {
      case 'home': html = V.home(); if (!same && NG.IB.on()) NG.IB.fetch(false); break;
      case 'members':
        if (r.id && !(r.id !== 'on' && V.DIRS[r.id])) r = { name: 'members', id: '', sub: '' };
        if (!same && r.id && cur.name === 'members') ui.dq = '';   // 폴더를 새로 열었다
        html = V.members(r.id); break;
      case 'member':
        // 어느 목록이나 폴더에서 열었는지 기억해 두고 뒤로 가기에 쓴다
        if (cur.name === 'members') ui.mfrom = { id: r.id, dir: cur.id };
        else if (/^(home|log|settings)$/.test(cur.name)) ui.mfrom = null;
        m = M.member(r.id); html = m ? V.member(m) : V.notFound(); if (m && !same) { crmPull(m.id, false); if (NG.IB.on()) NG.IB.fetch(false); } break;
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
      case 'settings': html = V.settings(); if (!same) { capsFresh(); natCard(); } break;
      case 'help': html = V.help(); break;
      case 'counts': html = V.counts(); if (!same && NG.Cnt.admin()) cntOpen(); break;
      default: r = { name: 'home', id: '', sub: '' }; html = V.home();
    }
    cur = r;
    if (r.name !== 'consent') ui.csStart = null;
    app.innerHTML = html;
    var hasSheet = document.body.classList.contains('has-sheet');
    document.body.className = (app.querySelector('.foot') ? 'has-foot' : app.querySelector('.tabs') ? 'has-tabs' : 'no-tabs') + (hasSheet ? ' has-sheet' : '');
    g.scrollTo(0, same && keep !== false ? y : 0);
    haltShow(r.name === 'lesson' ? s : null);
    if (r.name === 'lesson' && s) { updateTimer(s); resumeRec(s); }
    if (r.name === 'consent') { ui.csEnd = false; initSign($('sign')); csCheck(); }
    fitAreas(app);
    U.fit(app);
  }
  NG.render = render; NG.go = go;
  // 설정 화면의 "연결 상태" 카드만 다시 그린다(연결 확인 결과, 받아쓰기 엔진, AI 정리 모델 칸). 이 카드에는 입력 칸이 없다.
  // 화면을 통째로 다시 그리면 저장 전인 칸(CRM 주소·연결 열쇠, 인바디 코드)이 지워지고, 열어 둔 파일 고르기(백업 가져오기·합치기)의 칸이 화면에서 떨어져 나가 고른 파일이 버려진다.
  // 카드만 바꾸므로 다른 칸을 치는 중이어도, 창이 열려 있어도 건너뛰지 않는다
  function connDraw() {
    if (calm('conn', connDraw)) return;
    var c = $('conn-card');
    if (cur.name === 'settings' && c && has(V, 'connCard')) c.outerHTML = V.connCard();
  }
  // 그 카드의 "AI 정리 모델" 칸과 받아쓰기 엔진 줄은 저장 서버가 알려 준 값으로 그린다. 설정 화면에 들어올 때와 그 화면인 채 앱으로 돌아올 때
  // 서버에 다시 묻고, 답이 새로 왔으면 카드를 다시 그린다: 서버에서 허용 모델을 바꾼 뒤에도 켜진 칸이 실제로 보내는 모델과 같게.
  // 물은 지 10분이 안 됐으면(답을 받지 못했으면 2분) 다시 묻지 않고 조금 전 값을 쓴다. "연결 확인"은 언제나 바로 다시 묻는다
  function capsFresh() {
    if (!has(AI, 'capsLoad') || !has(AI, 'caps')) return;
    var was = AI.caps().at;
    try { AI.capsLoad(false).then(function () { if (AI.caps().at !== was) { connDraw(); al('draw'); } }, function () { }); } catch (e) { }
  }
  // MAI 를 쓰지 못하고 있다(또는 나았다): 그 카드를 고쳐 그리고 알림 줄로 말한다(열쇠는 한 번, 나머지는 하루 한 번).
  // 이 폰의 녹음이 거절당했으면 누구에게나 말하고(대표가 아니면 “대표에게 알려 주세요”), 다른 폰의 녹음에서 안 것과 까닭을 모르는 실패는 대표 계정에만 말한다
  var trbT = null;
  AI.onTrouble = function (t) {
    connDraw(); clearTimeout(trbT);
    var day = U.ymd(Date.now());
    if (!t || !has(V, 'sttTroubleMsg') || !(t.w === 'login' || (!t.all && /^(?:q|cap|key)$/.test(t.w)) || (NG.Auth && NG.Auth.isAdmin && NG.Auth.isAdmin())) || (t.w === 'key' ? t.told : t.told === day)) return;
    // 알림 줄은 자리가 하나다: 받아쓴 글을 저장하며 뜨는 다른 알림이 사라지고 화면이 켜져 있을 때 말한다(묻히면 그날은 다시 말하지 않으므로)
    trbT = setTimeout(function say() {
      var r = $('toast-root'); if ((r && r.firstChild) || document.visibilityState === 'hidden') { trbT = setTimeout(say, 1000); return; }
      AI.sttTold(day); toast(V.sttTroubleMsg(t), 'warn', 10000);
    }, 1500);
  };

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
  g.addEventListener('resize', function () { if (cur.name === 'consent') csCheck(); U.fit(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { U.fit(); });   // 글꼴이 늦게 오면 폭이 달라진다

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
    function pos(e) { var b = c.getBoundingClientRect(); return { x: (e.clientX - b.left) * c.width / dpr / (b.width || 1), y: (e.clientY - b.top) * c.height / dpr / (b.height || 1) }; }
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
    if (has(AI, 'sttLogged')) AI.sttLogged();   // "로그인이 풀려 예비 엔진으로 받아쓰고 있습니다"는 말을 지운다. 남아 있으면 로그아웃을 되풀이하게 된다
    ibSync();
    NG.Cnt.sync();
    NG.Look.sync();
    al('boot');
  }
  // 로그인한 폰끼리 인바디 지점 연결 코드를 맞춘다
  function ibSync() {
    if (!NG.Auth.token()) return;
    NG.IB.sync().then(function (r) { if (r && r.got) { toast('인바디 지점 ' + r.got + '곳이 저절로 연결됐습니다.', '', 4000); ibRefresh(); } }, function () { });
  }
  A.logout = function () {
    confirmSheet('로그아웃', '이 폰의 회원·수업 자료는 그대로 남습니다. 다시 쓰려면 비밀번호로 로그인합니다.', '로그아웃', function () {
      al('leave');   // 로그인이 살아 있을 때 알린다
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
      '<p class="sub">비밀번호를 잊은 선생님을 고르세요. 회원과 수업 자료는 그대로입니다.</p>' +
      '<div class="rows">' + others.map(function (u) { return '<button class="row nx" data-act="resetOne" data-v="' + esc(u) + '"><span class="row-main"><span class="row-t">' + esc(u) + '</span></span></button>'; }).join('') + '</div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button>');
  };
  A.resetOne = function (el) {
    var t = el.getAttribute('data-v') || '';
    confirmSheet(t + ' 선생님 초기화', '다음 로그인 때 비밀번호를 새로 정합니다. 다른 폰의 로그인은 풀립니다.', '초기화', async function () {
      var r = await NG.Auth.reset(t);
      toast(r.ok ? t + ' 선생님 계정을 초기화했습니다.' : r.why, r.ok ? '' : 'warn', 5000);
    });
  };
  // 대표 계정: AI 정리 토큰 사용량(저장 서버 기록, 최근 31일)
  var APP_LABEL = { golf: '피티앤골프 앱', pt: 'PT 앱 수업 정리', 'pt-mid': 'PT 앱 수업 중간 정리', 'pt-fix': 'PT 앱 말로 고치기', 'pt-plan': 'PT 앱 다음 수업 계획', 'pt-period': 'PT 앱 기간 리포트', 'pt-words': 'PT 앱 운동 이름 고르기', check: '연결 확인' };
  function usd(inT, outT) { return (inT / 1e6) * 1 + (outT / 1e6) * 5; }
  function nf(n) { return Math.round(n).toLocaleString('ko-KR'); }
  // 많이 쓴 것부터 한 줄씩: 이름, 몇 번, 얼마. 토큰 수는 접어 둔다
  function useRows(map, tok) {
    var keys = Object.keys(map).sort(function (a, b) { return map[b].usd - map[a].usd || map[b].in - map[a].in; }); if (!keys.length) return '<p class="empty">기록이 없습니다.</p>';
    return '<div class="rows">' + keys.map(function (k) {
      var v = map[k], n = v.n || 0, i = (v.in || 0) + (v.cr || 0) + (v.cw || 0), o = v.out || 0;
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(APP_LABEL[k] || k) + '</span><span class="row-s">' + (tok ? '입력 ' + nf(i) + ' · 출력 ' + nf(o) + '</span>' + (n ? '<span class="row-s">한 번에 입력 ' + nf(i / n) + ' · 출력 ' + nf(o / n) + '</span>' : '') : nf(n) + '회</span>') + '</span>' +
        (tok ? '' : '<span class="row-r use-n">$' + v.usd.toFixed(2) + (v.est ? '*' : '') + '</span>') + '</div>';
    }).join('') + '</div>';
  }
  A.usageSheet = async function () {
    openSheet('usage', 'AI 사용량', '<p class="sub">불러오는 중입니다.</p>', '<button class="btn ghost" data-act="sheetClose">닫기</button>', { full: true });
    var j;
    try { j = await NG.Auth.usage(); } catch (e) { if (sheetOpen === 'usage') $('sheet-b').innerHTML = '<p class="sub">' + esc((e && e.message) || '불러오지 못했습니다.') + '</p>'; return; }
    if (sheetOpen !== 'usage') return;
    var apps = {}, users = {}, days = (j && j.days) || [];
    // 금액: 서버가 모델별 단가로 계산해 둔 값(usd)이 있는 칸은 그 값을, 없는 칸(서버를 올리기 전 기록)은 예전 추정식을 쓴다
    function add(dst, src) {
      Object.keys(src || {}).forEach(function (k) {
        var a = dst[k] || (dst[k] = { n: 0, in: 0, out: 0, cr: 0, cw: 0, usd: 0, est: false }), b = src[k] || {};
        ['n', 'in', 'out', 'cr', 'cw'].forEach(function (f) { a[f] += Number(b[f]) || 0; });
        if (typeof b.usd === 'number' && isFinite(b.usd)) a.usd += b.usd;
        else { var bi = (Number(b.in) || 0) + (Number(b.cr) || 0) + (Number(b.cw) || 0), bo = Number(b.out) || 0; if (bi || bo) { a.usd += usd(bi, bo); a.est = true; } }
      });
    }
    days.forEach(function (d) { add(apps, d.apps); add(users, d.users); });
    var first = days.length ? days[days.length - 1].day : '';
    var sum = 0, est = false; Object.keys(apps).forEach(function (k) { sum += apps[k].usd; est = est || apps[k].est; });
    $('sheet-b').innerHTML =
      '<p class="use-sum"><b>$' + sum.toFixed(2) + '</b><span>최근 31일' + (Date.parse(first) ? ' · ' + U.mdw(first + 'T00:00:00') + '부터' : '') + '</span></p>' +
      (Object.keys(apps).length + Object.keys(users).length ? '<h3 class="sec-t">앱별</h3>' + useRows(apps) + '<h3 class="sec-t">PT 앱 선생님별</h3>' + useRows(users) : '<p class="empty">아직 기록이 없습니다.</p>') +
      (est ? '<p class="hint">* 일부는 금액이 남기 전의 기록이라 Haiku 4.5 단가로 셈했습니다.</p>' : '') +
      '<p class="hint">실제 청구는 Claude Console 기준입니다. 받아쓰기 요금은 빠져 있습니다.</p>' +
      (sum || Object.keys(apps).length ? '<div class="folds use-tok">' + V.fold('usetok', '토큰 수 보기', '', '<h3 class="sec-t">앱별</h3>' + useRows(apps, 1) + '<h3 class="sec-t">PT 앱 선생님별</h3>' + useRows(users, 1)) + '</div>' : '');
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
    S.set.trainer = name; S.set.branch = br || ''; S.set.onboarded = true; S.set.news = V.NEWS; S.set.newsApp = V.NEWS_APP;   // 처음 쓰는 폰에는 '달라진 점'을 보이지 않는다
    await M.saveSet();
    if (smp) await M.loadSample();
    persist();
    if (location.hash && location.hash !== '#/') location.hash = '#/'; else render(false);
  };

  // ---------- 회원 ----------
  I.q = function (el) { var b = $('mlist'), d = cur.id; ui[d ? 'dq' : 'q'] = el.value; if (b) b.innerHTML = V.memberListHtml(el.value, '', d, !!d); };
  A.ibAll = function (el) { ui.ibAll = el.getAttribute('data-id'); render(true); };   // 측정 기록을 모두 보이기
  A.ibf = function (el) { ui.ibf = el.getAttribute('data-v') || 'weight'; render(true); };
  // 회원을 고르는 창(수업 시작 · 인바디 넣기 · 지우기)의 목록: 처음에는 유효회원이 나오고, 폴더를 누르면 그 자리에서 그 안의 회원으로 바뀐다. 이름을 적으면 모두에서 찾는다
  // q 먼저 찾아 둘 글 · no 목록에서 뺄 사람
  function pickList(act, q, no) {
    ui.pk = { act: act, dir: '', no: no || '' };
    return '<label class="fld find"><span>회원 검색</span><input type="search" id="pq" data-inp="pq" placeholder="이름 또는 초성" autocomplete="off" value="' + esc(q || '') + '"></label><div id="plist">' + V.memberListHtml(q || '', act) + '</div>';
  }
  function pickDraw() { var b = $('plist'); if (b) b.innerHTML = V.memberListHtml(val('pq'), ui.pk.act, ui.pk.dir); }
  I.pq = function () { pickDraw(); };
  A.pdir = function (el) { var v = el.getAttribute('data-v'); ui.pk.dir = ui.pk.dir === v ? '' : v; pickDraw(); };
  A.memberForm = function (el) {
    var id = el.getAttribute('data-id'), m = id ? M.member(id) : null, p = m ? M.pack(id) : null;
    var body = '<div class="mf">' + fld('이름', '<input id="mf-name" type="text" maxlength="20" autocomplete="off" placeholder="회원 이름" value="' + esc(m ? m.name : '') + '">') +
      fld('연락처', '<input id="mf-phone" type="tel" maxlength="20" autocomplete="off" value="' + esc(m ? m.phone : '') + '">') +
      (m ? '<div class="fld"><span>수업 횟수</span><div class="mf-cnt"><b>' + (p.total ? '전체 ' + p.total + '회\u00a0중 ' + p.used + '회 진행' : p.used ? p.used + '회 진행, 등록 횟수 없음' : '적은 횟수 없음') + '</b><button class="btn ghost sm" data-act="countForm" data-from="mf" data-id="' + m.id + '">' + V.countWord(m.id) + '</button></div></div>'
        : '<div class="pick">' + fld('등록 횟수', '<input id="mf-pack" type="text" inputmode="numeric" data-inp="chip" placeholder="예: 20">') + packChips([10, 20, 30, 50]) + '</div>' +
        fld('이미 진행한 횟수 (기존 회원만)', '<input id="mf-done" type="text" inputmode="numeric" placeholder="예: 12">')) +
      fld('주의사항', '<textarea id="mf-caution" rows="2" placeholder="예: 오른쪽 무릎 통증">' + esc(m ? m.caution : '') + '</textarea>') +
      fld('목표', '<input id="mf-goal" type="text" maxlength="60" placeholder="예: 체지방 감량, 하체 근력" value="' + esc(m ? m.goal : '') + '">') +
      (NG.CRM && NG.CRM.on() ? fld('CRM 회원번호', '<input id="mf-crm" type="text" maxlength="40" autocomplete="off" placeholder="CRM에 있는 회원번호" value="' + esc(m ? m.crmId || '' : '') + '">') : '') +
      '<div class="folds">' + V.fold('mfm:' + (id || ''), '메모', '', '<input id="mf-memo" type="text" maxlength="80" aria-label="메모" value="' + esc(m ? m.memo : '') + '">', !!(m && m.memo)) + '</div></div>';
    openSheet('member', m ? '회원 정보 수정' : '회원 추가', body, '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="memberSave"' + (m ? ' data-id="' + m.id + '"' : '') + '>저장</button>');
  };
  // 회원 정보 창에서 저장하지 않은 것이 있는지('횟수 고치기'로 옮겨 가면 이 창의 글이 사라진다)
  function mfDirty(m) {
    return [['mf-name', 'name'], ['mf-goal', 'goal'], ['mf-caution', 'caution'], ['mf-phone', 'phone'], ['mf-memo', 'memo'], ['mf-crm', 'crmId']].some(function (f) { return $(f[0]) && val(f[0]) !== String(m[f[1]] || '').trim(); });
  }
  function packChips(l) { return '<div class="chips four">' + l.map(function (n) { return '<button class="chip" data-act="packPreset" data-v="' + n + '">' + n + '회</button>'; }).join('') + '</div>'; }
  A.packPreset = function (el) { var i = $('mf-pack') || $('lf-qty'); if (i) { i.value = el.getAttribute('data-v'); I.chip(i); } };
  // 칸(el)에 든 글과 같은 고르는 단추를 켜 둔다. 등록 추가 창이면 더한 뒤의 횟수도 보인다
  I.chip = function (el) {
    var l = el.parentNode.parentNode.querySelectorAll('.chip'), v = el.value.trim().replace(/^(\d+)\s*회$/, '$1'), b = el.id === 'lf-qty' && $('lf-view'), i;
    for (i = 0; i < l.length; i++) l[i].className = 'chip' + (l[i].getAttribute('data-v') === v ? ' on' : '');
    if (b) b.innerHTML = lfView(M.pack(b.getAttribute('data-id')), parseInt(v, 10) || 0);
  };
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
      M.putMember(m); closeSheet(); var t = ibLink(m); toast('저장했습니다.' + t, '', t ? 5500 : 0); render(true);
      if (crmChanged && d.crmId) crmPull(m.id, true);
    } else {
      var q = Math.max(0, Math.min(500, parseInt(val('mf-pack'), 10) || 0)), dn = Math.max(0, parseInt(val('mf-done'), 10) || 0);
      if (dn && !q) { toast('이미 진행한 횟수를 넣으려면 등록 횟수도 넣으세요.', 'warn'); return; }
      if (dn > q) { toast('이미 진행한 횟수가 등록 횟수(' + q + '회)보다 많습니다.', 'warn'); return; }
      var nm = M.addMember(d, q, dn);
      if (q) NG.Cnt.log('reg', nm, { to: { t: q, u: dn } });
      closeSheet(); toast(name + ' 회원을 추가했습니다.' + ibLink(nm)); go('#/member/' + nm.id);
    }
  };
  // 지운 뒤 알림. 인터넷이 없어 저장 서버의 것을 나중에 지우게 되면 그대로 말한다. who = 지운 회원의 이름
  function deleted(who) {
    var t = who ? who + ' 회원을 삭제했습니다.' : '삭제했습니다.';
    if (NG.Live.trashLeft() && g.navigator && navigator.onLine === false) toast(t + ' 저장 서버에 있는 것은 인터넷이 연결되면 이어서 지웁니다.', 'warn', 7000);
    else toast(t);
  }
  function inLesson(m) { var lv = M.live(), on = !!lv && lv.memberId === m.id; if (on) toast('이 회원의 수업이 진행 중입니다. 먼저 종료하세요.', 'warn'); return on; }
  // 만료회원 폴더로 옮기기와 도로 꺼내기. 선생님은 회원을 지울 수 없고, 그만둔 회원과 잘못 등록한 회원은 여기로 치운다
  A.memberOut = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || inLesson(m)) return;
    M.setOut(m, true); toast(m.name + ' 회원을 만료회원 폴더로 옮겼습니다. 수업 기록과 횟수는 그대로 있습니다.', '', 4500); render(true);
  };
  A.memberIn = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m) return;
    M.setOut(m, false); toast(m.name + ' 회원을 유효회원으로 옮겼습니다.'); render(true);
  };
  // 방금 한 차감으로 등록한 횟수를 다 썼으면 덧붙일 말
  function endWord(s) { var p = M.pack(s.memberId); return p.total > 0 && p.remain === 0 ? ' 등록한 ' + p.total + '회를 모두 진행해 만료회원 폴더로 옮겼습니다.' : ''; }
  // 회원 삭제: 대표 계정의 회원 화면에서만 된다. 수업이나 횟수, 동의서가 있는 회원은 이름을 적어야 지운다(이 폰에만 있어 되살릴 수 없다)
  function delKept(id) { var m = M.member(id) || {}; return M.sessionsOf(id).length + M.ledgerOf(id).length > 0 || !!(m.consent || m.rid); }
  A.delMember = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m || !NG.Auth.isAdmin() || inLesson(m)) return;
    var ses = M.sessionsOf(id), ib = M.inbodyOf(id).length, kept = delKept(id);
    var what = [ses.length ? '수업 기록\u00a0' + ses.length + '건' : '', ib ? '인바디\u00a0' + ib + '건' : '', M.ledgerOf(id).length ? '횟수 내역' : '',
      ses.some(function (s) { return NG.Live.mediaKeys(s).length; }) ? '사진·영상' : '', m.rid ? '회원 운동일지 주소' : ''].filter(Boolean).join(', ');
    var left = [ses.some(function (s) { return s.status === 'done'; }) ? '이미 보낸 리포트 링크' : '', NG.Cnt.ready() && M.ledgerOf(id).length ? '횟수 관리의 기록' : '', NG.IB && NG.IB.on() && ib ? '인바디 상자에 있는 측정값' : '', what ? '다른 선생님 폰의 자료' : ''].filter(Boolean).join(', ');
    openSheet('delm', m.name + ' 회원 삭제', '<p class="dm-t">' + (what ? '회원 정보와 ' + esc(what) + '까지 모두 지웁니다.' : '회원 정보를 지웁니다.') + '</p><p class="no-undo">되돌릴 수 없습니다.</p>' + (left ? '<p class="hint">' + left + '는 남습니다.</p>' : '') +
      (NG.IB && NG.IB.bare(m) && NG.IB.seek(m.name, id) ? '<p class="hint">이름이 같은 회원이 있습니다. 인바디를 그 회원에게 남기려면 “기존 회원에게 옮기기”를 누르세요.</p>' : '') +
      (kept ? fld('삭제하려면 회원 이름을 적으세요', '<input id="dm-name" type="text" maxlength="40" autocomplete="off">') : ''),
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn danger" data-act="delGo" data-id="' + esc(id) + '">삭제</button>');
  };
  A.delGo = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id), dir; if (!m || !NG.Auth.isAdmin() || inLesson(m)) return;
    if (delKept(id)) {
      if (!$('dm-name')) return A.delMember(el);   // 창을 열어 둔 사이에 횟수가 적혔다(승인한 요청 등): 이름을 묻는 창으로 다시 연다
      if (!sameName(val('dm-name'), m.name)) { toast('적은 이름이 회원 이름과 다릅니다. 지우지 않았습니다.', 'warn', 4000); return; }
      NG.Cnt.log('del', m, { was: NG.Cnt.now(id) });
    }
    dir = ui.mfrom && ui.mfrom.id === id ? ui.mfrom.dir : ''; closeSheet();
    if (M.sessionsOf(id).length) dropVoice(id).catch(function () { });   // 아직 글이 되지 않은 녹음. 수업을 지우기 전에 불러야 어느 녹음인지 안다
    if (NG.IB) NG.IB.dropMember(m);
    NG.Cnt.cancel(m);
    return M.deleteMember(id).then(function () {
      if (Nat) Nat.sweep();
      deleted(m.name);
      if (cur.name !== 'member' || cur.id !== id) { render(true); return; }
      // 열었던 목록으로 돌아간다. 지운 회원의 화면은 뒤로 가기에도 남기지 않는다. 그 폴더가 비었으면 전체 목록으로
      ui.q = ui.dq = '';   // 지운 회원을 찾던 말이 남아 있으면 목록이 비어 보인다
      var d = M.dirs(); location.replace('#/members' + (dir && S.members.some(function (x) { return d[x.id] === dir; }) ? '/' + dir : ''));
      if (!m.rid || (g.navigator && navigator.onLine === false)) return;
      return NG.Live.sweep().then(function () { if (NG.Live.trashLeft(m.rid)) toast(LATER, 'warn', 7000); });   // 인터넷은 되는데 저장 서버가 지우지 못했다: 그때까지는 회원이 받은 주소가 열린다
    });
  };
  // 적은 이름이 같은지: 띄어쓰기와 이름 뒤 괄호 안의 메모는 보지 않는다
  function sameName(t, n) { var k = function (x) { x = String(x).trim(); return U.norm(x) || x; }; return !!k(t) && (k(t) === k(n) || k(t) === k(String(n).replace(/[(\[（].*$/, ''))); }

  // 등록 추가: 결제한 횟수를 전체에 더한다. 적어 둔 수가 틀린 것은 '횟수 고치기'로 바로잡는다
  function lfView(p, n) { return n > 0 ? '전체 <b>' + (p.total + n) + '회</b> · 남은 <b>' + (p.remain + n) + '회</b>가 됩니다.' : p.total ? '지금은 전체 ' + p.total + '회입니다.' : '적은 횟수가 없습니다.'; }
  A.ledgerForm = function (el) {
    var id = el.getAttribute('data-id'), p = M.pack(id), m = M.member(id); if (!m) return;
    if (crmTotal(m)) { toast('이 회원의 전체 등록 횟수는 CRM에서 가져옵니다. CRM에 등록하면 여기에도 바뀝니다.', 'warn', 5000); crmPull(id, true); return; }   // 방금 CRM 에 등록하고 돌아왔을 수 있다: 바로 다시 읽는다
    openSheet('ledger', m.name + ' 등록 추가', '<div class="mf"><div class="pick">' + fld('더할 횟수', '<input id="lf-qty" type="text" inputmode="numeric" data-inp="chip" placeholder="예: 20">') + packChips([1, 10, 20, 30]) + '</div>' +
      '<p class="nf-view" id="lf-view" data-id="' + esc(id) + '" aria-live="polite">' + lfView(p, 0) + '</p>' +
      fld('내용', '<input id="lf-note" type="text" maxlength="60" placeholder="예: 재등록, 서비스 1회">') + '</div>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="ledgerSave" data-id="' + esc(id) + '"' + (el.getAttribute('data-go') ? ' data-go="1"' : '') + '>저장</button>');
  };
  A.ledgerSave = function (el) {
    var id = el.getAttribute('data-id'), q = parseInt(val('lf-qty'), 10) || 0;
    if (q <= 0 || q > 500) { toast('횟수를 1 이상으로 입력하세요.', 'warn'); return; }
    var m = M.member(id), was = m && M.dirOf(m);
    M.addLedger(id, 'add', q, val('lf-note') || 'PT ' + q + '회 등록');
    NG.Cnt.log('add', m, { q: q, why: val('lf-note'), to: NG.Cnt.now(id) });
    var moved = was && was !== 'on' && M.dirOf(m) === 'on';   // 만료회원이 재등록했거나, 인바디로 등록만 된 사람이 PT 를 등록했다
    closeSheet(); toast('저장했습니다.' + (moved ? ' ' + m.name + ' 회원을 유효회원으로 옮겼습니다.' : ''), '', moved ? 4500 : 0);
    if (el.getAttribute('data-go') && location.hash !== '#/member/' + id) go('#/member/' + id); else render(true);
  };

  // 횟수 고치기: 이미 등록된 회원의 전체 등록 횟수와 진행한 회차를 맞는 수로 바꾼다(회원을 지우고 다시 만들지 않아도 된다).
  // 횟수를 한 번도 적지 않은 회원은 고칠 것이 없으므로 새 회원처럼 적기만 한다(이유를 묻지 않는다: V.countWord)
  function crmTotal(m) { return !!(m && m.crmId && !m.sample && NG.CRM && NG.CRM.on() && !(m.crm && m.crm.err && m.crm.total == null) && M.pack(m.id).total > 0); }   // 전체 횟수를 CRM 에 맞추는 회원(아직 받아 오지 못했으면 손으로 적는다)
  function cfNum(id) { var v = val(id).replace(/\s*회$/, ''); return /^\d{1,5}$/.test(v) ? parseInt(v, 10) : NaN; }
  function cfVals(m) { return { t: val('nf-total') === '' ? 0 : cfNum('nf-total'), u: val('nf-used') === '' && !M.ledgerOf(m.id).length ? 0 : cfNum('nf-used') }; }
  function cfView(m) {
    var led = M.ledgerOf(m.id), v = cfVals(m), bad = L.countBad(led, v.t, v.u) || L.countOver(v.t, v.u, crmTotal(m)), last = null;
    if (bad) return '<span class="off">' + esc(bad) + '</span>';
    if (!led.length && !v.t) return '전체 등록 횟수를 적으면 남은 횟수와 다음 수업의 회차를 보여 드립니다.';
    led.forEach(function (l) { var s = l.type === 'use' && M.session(l.sessionId); if (s && (!last || s.startAt > last.startAt)) last = s; });
    return (v.t ? '남은 횟수 <b>' + (v.t - v.u) + '회</b>' + (v.t > v.u ? ' · 다음 수업 <b>' + (v.u + 1) + '회차</b>' : ' · 등록 횟수를 다 쓴 상태입니다.') : '다음 수업 <b>' + (v.u + 1) + '회차</b>') +
      (last ? '<br><span class="nf-s">가장 최근에 차감한 ' + U.mdw(last.startAt) + ' 수업이 <b>' + v.u + '회차</b>가 됩니다.</span>' : '');
  }
  var CF_WHY = ['처음에 어림으로 적음', '종이 일지와 맞춤', '재등록을 빠뜨림', '앱 없이 한 수업이 있음'];
  A.countForm = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m) return;
    if (el.getAttribute('data-from') === 'mf' && mfDirty(m)) { toast('고친 회원 정보를 먼저 저장하세요.', 'warn'); return; }
    openCount(m);
  };
  // 이 창에 보인 것의 바탕: 횟수 내역, 아직 차감하지 않은 수업, 전체를 CRM 에 맞추는지
  function cfBase(m) { return JSON.stringify([M.ledgerOf(m.id).map(function (l) { return l.id; }), M.waitUse(m.id).map(function (s) { return s.id; }), crmTotal(m)]); }
  // keep = 다시 그릴 때 이어서 보일, 적던 값 { t, u, why }
  function openCount(m, keep) {
    var id = m.id, led = M.ledgerOf(id), first = !led.length, p = M.pack(id), c = L.countNow(led), crm = crmTotal(m), w = V.countWord(id), wait = M.waitUse(id);   // wait: 여기에 넣어 적으면 확인할 때 한 번 더 더해진다
    var ask = !first && NG.Cnt.asks(m) && NG.Cnt.locked(), on = m.cr;   // ask: 대표의 승인을 받아야 바뀐다(count.js) · on: 보내 둔 요청
    var x = on && M.crNow(m), more = on && !keep && (x.t !== on.row.to.t || x.u !== on.row.to.u);   // more: 요청한 뒤에 수업이나 등록이 있었다
    if (on && !keep) keep = { t: x.t || '', u: x.u, why: on.why };
    ui.cfBase = cfBase(m);
    openSheet('count', w, '<div class="mf">' + (on && on.st === 'wait' ? '<p class="hint warn-t">' + V.sen('대표님 승인을 기다리는 요청이 있습니다. 다시 보내면 앞의 요청은 거두고 새 요청으로 바뀝니다.') + '</p>' : '') + '<p class="sub">' + (first ? '전체 등록 횟수와 이미 진행한 횟수를 적으세요.' : '지금은 ' + (p.total ? '전체 ' + p.total + '회 중 ' : '') + p.used + '회를 진행한 것으로 적혀 있습니다.') + '</p>' +
      '<div class="grid2">' + fld('전체 등록 횟수', '<input id="nf-total" type="text" inputmode="numeric" data-inp="cfix" placeholder="예: 30" value="' + esc(crm ? p.total : keep ? keep.t : c.total || '') + '"' + (crm ? ' disabled' : '') + '>') +
      fld('진행한 회차', '<input id="nf-used" type="text" inputmode="numeric" data-inp="cfix" placeholder="예: 12" value="' + esc(keep ? keep.u : first ? '' : crm ? p.used : c.used) + '">') + '</div>' +
      '<p class="nf-view" id="nf-view" data-id="' + m.id + '" aria-live="polite"></p>' +
      (more ? '<p class="hint" id="nf-more">앞서 요청한 수에, 그 뒤에 한 수업과 등록까지 더해 두었습니다.</p>' : '') +
      (c.uses ? '<p class="hint">' + V.sen('이 앱에서 차감한 수업 ' + c.uses + '회가 들어 있습니다. 그 전 수업까지 더해 적으세요.') + '</p>' : '') +
      (wait.length ? '<p class="hint" id="nf-wait">아직 차감하지 않은 수업 ' + wait.length + '회(' + wait.slice(0, 3).map(function (s) { return U.mdw(s.startAt); }).join(', ') + (wait.length > 3 ? ' 등' : '') + ')는 빼고 적으세요.</p>' : '') +
      (crm ? '<p class="hint">전체 등록 횟수는 CRM에서 가져옵니다. 틀렸으면 CRM에서 고치세요.</p>' : c.adj ? '<p class="hint">남은 횟수를 따로 정정한 ' + Math.abs(c.adj) + '회를 ' + (c.adj > 0 ? '전체 등록 횟수' : '진행한 회차') + '에 넣어 두었습니다.</p>' : '') +
      (first ? '' : '<div class="pick">' + fld('고치는 이유', '<input id="nf-why" type="text" maxlength="60" data-inp="chip" placeholder="아래에서 고르거나 적으세요" value="' + esc(keep ? keep.why : '') + '">') + '<div class="chips">' +
        (p.total ? CF_WHY : ['등록 횟수를 안 적었음'].concat(CF_WHY.slice(1, 2), CF_WHY.slice(3))).map(function (t) { return '<button class="chip" data-act="cfWhy" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div></div>' +
        '<p class="hint">' + V.sen(ask ? '횟수는 대표님이 승인해야 바뀝니다. 회원의 운동일지에도 보입니다.' : '고친 기록이 횟수 내역에 남습니다. 회원의 운동일지 회차도 바뀝니다.') + '</p>') + '</div>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="countSave" data-id="' + m.id + '">' + (ask ? '승인 요청' : '저장') + '</button>');
    I.cfix(); if (keep && $('nf-why')) I.chip($('nf-why'));
  }
  I.cfix = function () { var b = $('nf-view'), m = b && M.member(b.getAttribute('data-id')); if (m) { b.innerHTML = cfView(m); ui.cfOver = ''; } };
  A.cfWhy = function (el) { var i = $('nf-why'); if (i) { i.value = el.getAttribute('data-v'); I.chip(i); } };
  A.countSave = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id); if (!m) return;
    // 창을 연 사이에 CRM 의 답이 오거나 수업이 확인되었으면, 적은 값은 두고 창을 새로 그려 다시 보게 한다
    if (ui.cfBase !== cfBase(m)) { openCount(m, { t: val('nf-total'), u: val('nf-used'), why: val('nf-why') }); toast('그 사이에 횟수 내역이 바뀌었습니다. 적은 횟수를 확인하고 다시 저장하세요.', 'warn', 6000); return; }
    var led = M.ledgerOf(id), p = M.pack(id), v = cfVals(m), why = val('nf-why'), bad = L.countBad(led, v.t, v.u), over = L.countOver(v.t, v.u, crmTotal(m));
    if (bad) { toast(bad, 'warn', 6000); return; }
    if (!led.length) {
      if (!v.t) { toast('전체 등록 횟수를 적으세요.', 'warn'); return; }
    } else {
      if (v.t === p.total && v.u === p.used && (!v.t || v.t - v.u === p.remain)) { toast('지금 적혀 있는 횟수와 같습니다.', 'warn'); return; }
      if (why.length < 2) { toast('고치는 이유를 고르거나 적으세요.', 'warn'); return; }
    }
    if (over && ui.cfOver !== over) { ui.cfOver = over; toast(over + ' 재등록 전에 더 진행한 것이 맞으면 “' + el.textContent + '”을 한 번 더 누르세요.', 'warn', 8000); return; }
    var said = (v.t ? '전체 ' + v.t + '회 중 ' : '') + v.u + '회 진행으로 저장했습니다.';
    closeSheet();
    if (led.length && NG.Cnt.asks(m)) return askCount(m, v, why, said);
    if (!led.length) { M.addPack(id, v.t, v.u); NG.Cnt.log('reg', m, { to: NG.Cnt.now(id) }); }
    else { NG.Cnt.cancel(m); var f = M.fixCount(id, v.t, v.u, why); NG.Cnt.log('fix', m, { was: f.was, to: f.to, why: why }); }
    toast(said, '', 4000); render(true);
  };
  // 횟수를 고쳐 달라고 요청한다. 잠금이 풀려 있으면 서버가 바로 승인으로 답해 그 자리에서 바뀐다
  async function askCount(m, v, why, said) {
    var C = NG.Cnt, r;
    toast(C.locked() ? '대표님에게 승인 요청을 보내는 중입니다.' : '저장하는 중입니다.', '', 20000);
    ui.cntAsk = m.id; r = await C.ask(m, v.t, v.u, why); ui.cntAsk = '';
    if (!r) return;   // 보내는 사이에 거두었거나 다시 요청했다: 그때 알렸다
    if (r === 'ok') toast(said, '', 4000);
    else if (r === 'wait') toast('대표님에게 승인 요청을 보냈습니다. 승인되면 이 폰에서 저절로 바뀝니다.', '', 6000);
    else if (r === 'off') toast('아직 보내지 못했습니다. 인터넷이 이어지면 앱이 저절로 보냅니다.', 'warn', 6000);
    else toast('요청을 보내지 못했습니다. 회원 화면에서 이유를 확인하세요.', 'warn', 6000);
    cntDraw();
  }
  A.crOff = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.cr) return;
    if (m.cr.st !== 'wait') { NG.Cnt.cancel(m); render(true); return; }
    confirmSheet('요청 거두기', '대표님에게 보낸 횟수 변경 요청을 거둡니다. 횟수는 지금 그대로 둡니다.', '요청 거두기', function () {
      var had = !!(m.cr && m.cr.st === 'wait'); if (had) NG.Cnt.cancel(m);
      toast(had ? '요청을 거두었습니다.' : '그 사이에 대표님이 답했습니다.', had ? '' : 'warn'); render(true);
    });
  };

  // ---------- 횟수 승인: 대표 계정 ----------
  // 요청·답·잠금이 바뀌었다. 설정 화면은 저장 전인 칸이 지워지지 않게 그 칸만 다시 그린다
  function cntDraw() {
    if (cur.name === 'settings') { if (calm('cnt', cntDraw)) return; var c = $('cnt-card'); if (c) c.outerHTML = V.cntCard(); }
    else if (/^(home|member|counts)$/.test(cur.name)) { ui.cntLate = !!(sheetOpen || typing()); if (!ui.cntLate) render(true); }   // 창을 열어 두었으면 닫을 때 그린다(closeSheet)
  }
  function cntOff() { toast('저장 서버에 보내지 못했습니다. 인터넷 연결을 확인하고 다시 누르세요.', 'warn', 6000); }
  async function cntTell(ids, yes, why) {
    ids.forEach(function (id) { ui.cntAns[id] = 1; }); render(true);
    if (!(await NG.Cnt.decide(ids, yes, why))) { ids.forEach(function (id) { delete ui.cntAns[id]; }); cntOff(); }
    cntDraw();
  }
  function cntReq(id) { return NG.Cnt.all().filter(function (x) { return x.id === id; })[0]; }
  A.cntYes = function (el) { return cntTell([el.getAttribute('data-id')], true); };
  A.cntNo = function (el) {
    var x = cntReq(el.getAttribute('data-id')); if (!x) return;
    openSheet('cntno', '횟수 변경 거절', '<p class="sub">' + esc(x.n) + ' 회원 · ' + (V.cntDiff(x.was, x.to).join(', ') || '남은 횟수') + '</p>' + fld('거절하는 이유 (선택)', '<input id="cq-why" type="text" maxlength="100" placeholder="예: 종이 일지와 다릅니다">') +
      '<p class="hint">횟수는 지금 그대로 둡니다. 이유는 그 선생님에게 보입니다.</p>', '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="cntNoGo" data-id="' + esc(x.id) + '">거절</button>');
  };
  A.cntNoGo = function (el) { var why = val('cq-why'); closeSheet(); return cntTell([el.getAttribute('data-id')], false, why); };
  A.cntAll = function () {
    var l = NG.Cnt.all().filter(function (x) { return x.st === 'wait'; }); if (!l.length) return;
    confirmSheet('모두 승인', '기다리는 요청 ' + l.length + '건을 모두 승인합니다: ' + l.slice(0, 12).map(function (x) { return x.n; }).join(', ') + (l.length > 12 ? ' 외 ' + (l.length - 12) + '명' : '') + '. 선생님이 앱을 열면 그 폰에서 바뀝니다.', '모두 승인', function () { return cntTell(l.map(function (x) { return x.id; }), true); });
  };
  A.cntLock = function () {
    var on = !NG.Cnt.locked(), go = async function () {
      if (await NG.Cnt.lock(on)) toast(on ? '횟수를 잠갔습니다. 이제 대표님이 승인해야 바뀝니다.' : '잠금을 풀었습니다. 다시 켜기 전까지는 이유만 적고 바로 고칩니다.', '', 5000); else cntOff();
      cntDraw();
    };
    if (on) return go();
    confirmSheet('횟수 잠금 풀기', '선생님들이 이유만 적고 횟수를 바로 고칠 수 있게 됩니다. 와 있는 요청은 따로 답해 주세요.', '잠금 풀기', go);
  };
  // 횟수 관리 화면에 들어왔다: 요청을 새로 받고 이번 달 기록을 읽는다
  async function cntOpen() {
    ui.cntLog = []; ui.cntSt = '';
    await NG.Cnt.sync();
    if (cur.name !== 'counts') return;
    if (NG.Cnt.heard()) { al('cntSeen'); return A.cntMore(); }
    ui.cntSt = 'fail'; render(true);
  }
  A.cntAgain = function () { var p = cntOpen(); render(true); return p; };
  A.cntMore = async function () {
    var l = ui.cntLog, n = l.length, got = await NG.Cnt.month(NG.Cnt.ym(n));
    if (l !== ui.cntLog || l.length !== n) return;   // 그 사이에 화면을 나갔다 들어왔거나, 두 번 눌러 이미 받았다
    ui.cntSt = got ? '' : 'fail'; if (got) l.push(got); else if (l.length) cntOff();
    if (cur.name === 'counts') render(true);
  };
  A.cntRow = function (el) {
    var id = el.getAttribute('data-id'), x = [].concat.apply([], ui.cntLog).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var row = function (k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>' : ''; };
    openSheet('cntrow', x.n || '이름 없음', '<dl class="kv">' + row('한 일', V.cntKind(x)) + row('내용', V.cntWhat(x)) + row(x.k === 'add' ? '메모' : '이유', x.k === 'undo' || x.k === 'conf' ? '' : x.why) + row('선생님', x.u) + row('한 때', V.cntWhen(x.at)) +
      (x.k === 'fix' ? row('승인', x.by ? V.cntWhen(x.dAt) + '에 승인함' : x.auto ? '잠금이 꺼져 있어 바로 고침' : '대표님 계정에서 바로 고침') : '') + '</dl>' +
      (x.mk ? '<button class="link danger" data-act="cntWipe" data-id="' + esc(x.mk) + '">이 회원의 횟수 기록 지우기</button>' : ''));
  };
  A.cntWipe = function (el) {
    var mk = el.getAttribute('data-id');
    confirmSheet('횟수 기록 지우기', ['!되돌릴 수 없습니다.', '이 회원의 이름과 횟수 기록을 저장 서버에서 모두 지웁니다.', '선생님 폰의 횟수는 그대로입니다.'], '지우기', async function () {
      if (!(await NG.Cnt.wipe(mk))) { cntOff(); return; }
      ui.cntLog = ui.cntLog.map(function (l) { return l.filter(function (x) { return x.mk !== mk; }); });
      toast('지웠습니다.'); cntDraw();
    }, true);
  };

  // 인바디
  A.inbodyForm = function (el) {
    var mid = el.getAttribute('data-id'), m = M.member(mid), rid = el.getAttribute('data-rid'), rec = null;
    if (!m) return;
    if (rid) S.inbody.forEach(function (r) { if (r.id === rid) rec = r; });
    var q = rec && NG.IB && NG.IB.from(m, rec);
    var F = L.INBODY_FIELDS, more = F.slice(4), box = function (l) { return '<div class="grid2">' + l.map(function (f) { return fld(f[1] + (f[2] ? ' (' + f[2] + ')' : ''), '<input id="ib-' + f[0] + '" type="text" inputmode="decimal" placeholder="-" value="' + (rec ? U.fnum(rec[f[0]]) : '') + '">'); }).join('') + '</div>'; };
    var body = '<div class="mf">' + (q ? V.ibLine(m, q) : '') + fld('측정일', '<input id="ib-date" type="date" value="' + esc(rec ? rec.date : U.ymd(Date.now())) + '">') + box(F.slice(0, 4)) + '<p class="hint">모르는 칸은 비워 두세요.</p>' +
      '<div class="folds">' + V.fold('ibf:' + (rid || ''), '나머지 항목과 메모', '', box(more) + fld('메모', '<input id="ib-memo" type="text" maxlength="80" value="' + esc(rec ? rec.memo || '' : '') + '">'), !!rec && (!!rec.memo || more.some(function (f) { return rec[f[0]] != null; }))) + '</div></div>';
    openSheet('inbody', rec ? '인바디 수정' : '인바디 입력', body, (rec ? '<button class="link danger" data-act="inbodyDel" data-rid="' + esc(rec.id) + '">삭제</button>' : '') + '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="inbodySave" data-id="' + esc(mid) + '"' + (rec ? ' data-rid="' + esc(rec.id) + '"' : '') + '>저장</button>');
  };
  A.inbodySave = function (el) {
    var mid = el.getAttribute('data-id'), rid = el.getAttribute('data-rid'), date = val('ib-date'), rec = null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('측정일을 입력하세요.', 'warn'); return; }
    if (rid) S.inbody.forEach(function (r) { if (r.id === rid) rec = r; });
    if (!L.INBODY_FIELDS.some(function (f) { return U.num(val('ib-' + f[0])) != null; })) { toast('측정값을 하나 이상 입력하세요.', 'warn'); return; }
    var is = rec; if (!rec) { rec = { id: U.uid('i'), memberId: mid }; S.inbody.push(rec); }
    // 고친 칸만 적는다: 창을 열어 둔 사이에 인바디 PC 에서 받은 값이 이 기록의 빈칸에 들어왔을 수 있다
    function wrote(id) { var i = $(id); return !is || i.value !== i.defaultValue; }
    if (wrote('ib-date')) rec.date = date; if (wrote('ib-memo')) rec.memo = val('ib-memo');
    L.INBODY_FIELDS.forEach(function (f) { if (!wrote('ib-' + f[0])) return; rec[f[0]] = U.num(val('ib-' + f[0])); if (rec.fill) rec.fill = rec.fill.filter(function (x) { return x !== f[0]; }); });   // 손으로 고친 칸은 받은 값이 아니다(inbox.js 의 fill)
    DB.put('inbody', rec).catch(function () { });
    closeSheet(); toast('인바디를 저장했습니다.'); render(true);
  };
  A.inbodyDel = function (el) {
    var rid = el.getAttribute('data-rid');
    confirmSheet('인바디 기록 삭제', ['!되돌릴 수 없습니다.', '이 측정 기록을 지웁니다.'], '삭제', function () {   // 인바디 PC 에서 저절로 들어온 것은 지우면 다시 들어오지 않는다
      S.inbody.forEach(function (r) { if (r.id === rid && NG.IB) NG.IB.forget(r); });
      S.inbody = S.inbody.filter(function (r) { return r.id !== rid; });
      DB.del('inbody', rid).catch(function () { });
      toast('삭제했습니다.'); render(true);
    }, true);
  };

  // ---------- 지점 인바디 PC 받기 ----------
  // 창이 열려 있으면 닫은 뒤에 다시 그린다(ibNew)
  function ibRefresh() { if (sheetOpen) { ui.ibNew = true; return; } if ((cur.name === 'home' || cur.name === 'settings' || cur.name === 'member' || cur.name === 'members') && !typing()) render(true); }
  // 저절로 한 일 가운데 알릴 것(more = 받은 측정 수까지, no = 따로 알린 회원의 id)
  function ibDoneText(r, more, no) {
    var j = r.joined || [], l = pick(r.named || []), mv = pick(j.filter(function (x) { return !x.from; })), pt = pick(r.parted || []), old = {}, on = 0, oi;
    pick(r.past || []).forEach(function (x) { old[x.id] = x.name; on += x.n; if (x.guess && !l.some(function (m) { return m.id === x.id; })) l.push(x); }); oi = Object.keys(old);   // 지난 기록을 넣은 회원. 이름만 보고 넣었으면 그렇게 말한다
    var jn = pick(j.filter(function (x) { return x.from && !x.ib; })).filter(function (x) { return !l.some(function (m) { return m.id === x.id; }); }).length;
    function pick(a) { return a.filter(function (x) { return x.id !== no; }); }
    function who(t, a) { return a.length ? ' ' + t + ': ' + a.slice(0, 3).map(function (x) { return x.name; }).join(', ') + (a.length > 3 ? ' 외 ' + (a.length - 3) + '명' : '') + '.' : ''; }
    return (more && r.added ? ' 인바디 ' + r.added + '건을 받았습니다.' : '') + (on ? ' 지난 인바디 ' + on.toLocaleString() + '건을 ' + (oi.length > 1 ? '회원 ' + oi.length + '명' : old[oi[0]] + ' 회원') + '에게 넣었습니다.' : '') + (r.made ? ' ' + r.made + '명은 회원에 없어 새로 등록했습니다.' : '') +
      who('이름으로 찾아 넣은 회원', l) + (jn ? ' 따로 등록돼 있던 ' + jn + '명을 기존 회원과 합쳤습니다.' : '') +
      who('맞는 회원을 찾아 옮긴 인바디', mv) + who('연락처와 번호가 달라 따로 둔 인바디', pt) +
      who('다른 사람의 것일 수 있어 뺀 지난 인바디', pick(r.cut || []));
  }
  // 지난 기록은 인바디 PC 가 이 폰의 회원을 읽은 뒤에 올린다
  function ibSoon() { return NG.IB.codes().some(function (c) { return c.past && c.past.wait && !c.err; }) ? ' 지난 기록은 인바디 PC가 켜져 있으면 1분쯤 뒤에 들어옵니다.' : ''; }
  // 알릴 말은 모아 두었다가, 창이 닫혀 있고 앞의 알림이 끝난 뒤에 보인다
  var ibT = null;
  function ibTell() {
    clearTimeout(ibT); if (!ui.ibSaid || sheetOpen) return;
    if (($('toast-root') || {}).innerHTML) { ibT = setTimeout(ibTell, 700); return; }
    toast(ui.ibSaid, '', 5000); ui.ibSaid = '';
  }
  function ibDid(r, no) { var t = ibDoneText(r, false, no).trim(); if (t) ui.ibSaid = ((ui.ibSaid || '') + ' ' + t).trim(); return ibMoved(r) || t; }
  // 창이 열려 있거나 그 사람의 동의서를 받는 중이라 합치기를 미루었으면, 창을 닫거나 그 화면을 떠난 뒤에 한다
  function ibLater() {
    if (sheetOpen) return;
    if ((NG.IB.late() && ibDid(NG.IB.again())) || ui.ibNew) { ui.ibNew = false; ibRefresh(); }
    ibTell();
  }
  // 보고 있던 사람이 이미 있는 회원과 합쳐졌는가(다시 그리면 그 회원의 화면이 열린다: render)
  function ibMoved(r) { return ((r && r.joined) || []).filter(function (x) { return x.from && x.from === cur.id; })[0]; }
  // 이름이나 연락처를 적은 뒤: 따로 등록돼 있던 같은 사람의 인바디를 합치고, 받아 둔 측정을 넣는다. 돌려주는 것 = 알림에 덧붙일 말
  function ibLink(m) {
    if (!NG.IB) return '';
    var n = M.inbodyOf(m.id).length, r = NG.IB.again(), j = ibMoved(r), p = r.parted.filter(function (x) { return x.id === m.id; })[0];
    ibDid(r, j ? j.id : m.id); ibT = setTimeout(ibTell, 1000);   // 다른 회원에게 함께 생긴 일은 이 알림 뒤에
    if (j) return ' ' + j.name + ' 회원이 이미 있어 하나로 합쳤습니다.';
    if (p) {
      var y = M.member(p.to), t = y && NG.IB.twins(m.id).some(function (x) { return x.id === y.id; });   // t = 이 회원 화면에서 고를 수 있다. y 가 없으면 이름이 같은 다른 회원과 바로 합쳐졌다
      return ' 이 연락처와 다른 번호(끝자리 ' + p.tail + ')로 잰 인바디는 ' + (!y ? '이름이 같은 다른 회원에게 넣었습니다.' : '따로 두었습니다. 이 회원의 것이면 ' + (t ? '“이 회원에게 넣기”' : '인바디 등록 폴더의 ' + y.name + ' 화면에서 “기존 회원에게 옮기기”') + '를 누르세요.');
    }
    p = r.cut.filter(function (x) { return x.id === m.id; }).reduce(function (a, x) { return a + x.n; }, 0); n = M.inbodyOf(m.id).length - n + p;
    return (n > 0 ? ' 인바디 ' + n + '건을 이 회원에게 넣었습니다.' : '') + (p ? ' 다른 번호로 잰 지난 인바디 ' + p + '건은 뺐습니다.' : '');
  }
  A.ibAdd = async function (el) {
    var code = val('ib-code'); if (!code) { toast('NGIB1. 로 시작하는 연결 코드를 붙여 넣으세요.', 'warn'); return; }
    if (el) el.disabled = true;
    var r; ui.ibAsk = true;   // 받은 것은 아래에서 알린다(onChange 가 또 알리지 않게)
    try { r = await NG.IB.add(code); } finally { ui.ibAsk = false; if (el) el.disabled = false; }
    if (!r.ok) { toast(r.why, 'warn', 5000); return; }
    toast((r.read ? '연결했습니다.' + ibDoneText(r, true) + ibSoon() : '연결했지만 아직 받지 못했습니다. 아래 상태를 확인하세요.') + (r.shared ? ' 로그인한 다른 폰에도 저절로 연결됩니다.' : ''), r.read ? '' : 'warn', 6000);
    render(true);
  };
  A.ibOff = function (el) {
    var id = el.getAttribute('data-v');
    confirmSheet('지점 연결 빼기', '이 지점 연결 코드를 이 폰과 저장 서버에서 지웁니다. 로그인한 다른 폰은 앱을 다시 열어도 이 지점을 새로 받지 않습니다(이미 받은 폰은 그 폰에서 따로 빼야 합니다). 이미 회원 기록에 넣은 인바디는 그대로 남습니다.', '빼기', function () {
      return NG.IB.remove(id).then(function () { toast('연결을 뺐습니다.'); render(true); });
    }, true);
  };
  A.ibFetch = async function () {
    var r, w; ui.ibAsk = true;
    try { r = await NG.IB.fetch(true); } finally { ui.ibAsk = false; }
    w = NG.IB.count();
    toast(r.ok ? (ibDoneText(r, true) + (w ? ' 오늘 화면의 인바디 대기함에 ' + w + '건이 있습니다.' : '')).trim() || ('새로 넣을 측정이 없습니다.' + ibSoon()) : '받지 못한 지점이 있습니다. 설정의 상태를 확인하세요.', r.ok ? '' : 'warn', 4000);
    render(true);
  };
  A.ibHide = function (el) { NG.IB.dismiss(el.getAttribute('data-v')); toast('숨겼습니다.'); render(true); };
  A.ibPick = function (el) {
    var k = el.getAttribute('data-v'), it = NG.IB.item(k); if (!it) return;
    ui.ibK = k;
    var who = (it.who && it.who.name) || '';
    openSheet('ibpick', (who ? who + ' ' : '') + '인바디를 넣을 회원', '<button class="btn tonal wide" data-act="ibReg" data-v="' + esc(k) + '">' + (who ? esc(who) + ' 회원으로 새로 등록' : '새 회원으로 등록') + '</button>' + pickList('ibAssign', NG.IB.seek(it.who && it.who.name)), '', { full: true });
  };
  A.ibAssign = function (el) {
    var m = M.member(el.getAttribute('data-id')), k = ui.ibK, it = k && NG.IB.item(k); if (!m || !it) return;
    return ibSure(it.who && it.who.name, it.who && it.who.phone, m, function () {
      closeSheet();
      var r = NG.IB.assign(k, m.id);
      if (!r.ok) { toast(r.why, 'warn'); return; }
      toast(m.name + ' 회원에게 넣었습니다.'); render(true);
    });
  };
  A.ibReg = function (el) {
    closeSheet();
    var r = NG.IB.register(el.getAttribute('data-v'));
    if (!r.ok) { toast(r.why, 'warn'); return; }
    toast(r.member.name + ' 회원으로 등록하고 인바디를 넣었습니다.'); render(true);
  };
  // 인바디에 적힌 이름과 다른 회원을 골랐으면 한 번 더 묻는다: 그 번호(없으면 그 이름)로 재는 것이 앞으로도 그 회원에게 들어간다
  function ibNext(tel) { return '앞으로 ' + (tel ? '같은 번호로' : '번호 없이 이 이름으로') + ' 재는 인바디도 '; }
  function ibSure(nm, tel, m, fn) {
    if (!NG.IB.other(nm, m)) return fn();
    confirmSheet('이름이 다릅니다', '인바디에 적힌 이름은 ' + nm + '입니다. ' + m.name + ' 회원에게 넣으면 ' + ibNext(tel) + '이 회원에게 들어갑니다.', '넣기', fn);
  }
  // 번호와 이름이 다 맞아서 넣은 것이 아닌 인바디(IB.links 의 한 줄, 표식 v)가 다른 사람의 것일 때: 그 사람이 잰 것만 옮긴다
  function ibOne() { var m = M.member(ui.ibM); return (m && NG.IB.links(m).filter(function (x) { return x.v === ui.ibV; })[0]) || null; }
  A.ibNo = function (el) {
    var m = M.member(el.getAttribute('data-id')), q; if (!m) return;
    ui.ibM = m.id; ui.ibV = el.getAttribute('data-v'); q = ibOne(); if (!q) return;
    openSheet('ibno', '누구의 인바디입니까', '<p class="sub">' + V.sen(esc((q.nm ? [q.nm].concat(q.more).join(', ') + (q.tail ? '(번호 끝자리 ' + q.tail + ') 이름으로' : ' 이름으로 번호 없이') : q.tail ? '이름 없이(번호 끝자리 ' + q.tail + ')' : '이름과 번호 없이') + ' 잰 인바디 ' + q.n + '건을 옮깁니다.' + (q.tail || q.nm ? ' ' + ibNext(q.tail) + '그쪽에 들어갑니다.' : ''))) + '</p>' +
      '<button class="btn tonal wide" data-act="ibNoNew">' + (q.old ? '이 회원 기록에서 빼기' : '새 사람으로 따로 두기') + '</button>' + pickList('ibNoTo', NG.IB.seek(q.nm, m.id), m.id), '', { full: true });
  };
  A.ibNoNew = function () { return ibSplit(null); };
  A.ibNoTo = function (el) {
    var q = ibOne(), m = M.member(el.getAttribute('data-id')); if (!m || !q) return;
    return ibSure(q.nm, q.tail, m, function () { ibSplit(m); });
  };
  function ibSplit(m) {
    closeSheet();
    var r = NG.IB.split(ui.ibM, ui.ibV, m && m.id);
    if (!r.ok) { toast(r.why, 'warn'); return; }
    toast(m ? m.name + ' 회원에게 옮겼습니다.' : r.member ? '인바디 등록 폴더에 따로 두었습니다.' : '이 회원의 기록에서 뺐습니다.'); render(true);
  }
  // 인바디로 등록만 된 사람을 이미 있는 회원에게: 그 사람 화면의 '기존 회원에게 옮기기', 이름이 같은 회원 화면의 '이 회원에게 넣기'
  A.ibJoin = function (el) {
    var x = M.member(el.getAttribute('data-id')); if (!x) return;
    ui.ibM = x.id;
    openSheet('ibjoin', x.name + ' 인바디를 넣을 회원', '<p class="sub">' + ibNext(x.phone) + '그 회원에게 들어갑니다.</p>' + pickList('ibJoinTo', NG.IB.seek(x.name, x.id), x.id), '', { full: true });
  };
  A.ibJoinTo = function (el) {
    var x = M.member(ui.ibM), m = M.member(el.getAttribute('data-id')); if (!x || !m) return;
    if (x === m) { toast('같은 사람입니다. 다른 회원을 고르세요.', 'warn'); return; }
    return ibSure(x.name, x.phone, m, function () { ibMerge(x, m); });
  };
  A.ibTwin = function (el) { var x = M.member(el.getAttribute('data-v')), m = M.member(el.getAttribute('data-id')), r; if (x && m) return ibMerge(x, m);
    if (!m) return; r = NG.IB.take(el.getAttribute('data-v'), m.id);   // 지난 기록에만 있는 사람
    toast(r.ok ? m.name + ' 회원에게 지난 인바디 ' + r.n + '건을 넣었습니다.' : r.why, r.ok ? '' : 'warn'); render(true);
  };
  // '다른 사람': 회원 화면에서는 그 회원만 아니라는 말이고(남은 회원이 하나면 바로 그 회원에게 들어간다), 오늘 화면의 대기함에서는 모두 아니라는 말이다
  A.ibApart = function (el) {
    var v = el.getAttribute('data-v'), x = M.member(v), r = NG.IB.apart(v, el.getAttribute('data-id') || ''), j = r.joined.filter(function (x) { return x.from === v; })[0];
    toast(j ? '이름이 같은 다른 회원에게 넣었습니다.' : '다른 사람으로 두었습니다.' + (x ? ' 인바디 등록 폴더에 그대로 있습니다.' : '')); render(true);
  };
  function ibMerge(x, m) {
    closeSheet();
    var r = NG.IB.merge(x.id, m.id);
    if (!r.ok) { toast(r.why, 'warn'); return; }
    toast(m.name + ' 회원에게 인바디 ' + r.n + '건을 넣었습니다.'); render(true);
  }
  // 동의
  A.csSave = function (el) {
    var m = M.member(el.getAttribute('data-id')), c = $('sign'); if (!m) return;
    if (!ui.csEnd) { csCheck(); if (!ui.csEnd) { toast('동의 글을 끝까지 내려 읽어 주세요.', 'warn', 3500); return; } }
    if (!c || !c._ink) { toast('회원 서명이 필요합니다. 서명 칸에 서명해 주세요.', 'warn', 3500); return; }
    var sig = ''; try { sig = c.toDataURL('image/png'); } catch (e) { }
    m.consent = { v: L.CONSENT_VER, was: M.consentVer(m), rec: true, health: true, auto: true, media: true, at: Date.now(), sig: sig, by: S.set.trainer || '' };   // was = 앞선 판(없었으면 0): 서명하기 전에 녹음을 시작한 구간은 그 판을 따른다(M.sttEng)
    if (m.consentWas) delete m.consentWas.page;   // 철회할 때 남겨 둔 주소 내용은 이제 쓰지 않는다
    var live = M.live(), mine = !!(live && live.memberId === m.id), start = !live && ui.csStart === m.id;
    M.putMember(m); ui.csEnd = false; ui.csStart = null;
    toast('동의를 저장했습니다.' + (live || start ? '' : ' 수업은 “수업 시작”을 눌러야 시작됩니다.'), '', live || start ? 0 : 4500);
    if (m.rid && NG.Live) NG.Live.mark(m.id);   // 철회한 동안 올리지 않은 수업까지 주소에 올린다
    if (NG.IB) NG.IB.apply();
    if (start) { try { history.replaceState(null, '', '#/member/' + m.id); } catch (e) { } return startLesson(m.id, ui.csLen); }   // 수업 시작을 눌러 동의서로 온 것이면 서명한 뒤 그 수업을 시작한다
    go(mine ? '#/lesson/' + live.id : '#/member/' + m.id);
    // 수업 중에 동의를 받았으면 바로 녹음을 시작한다(설정에서 자동 시작을 끈 경우는 빼고)
    if (mine && S.set.recOn !== false && !Rec.isOn()) {
      ui.recTried[live.id] = true;
      return startRec(live).then(function (ok) { if (ok) recSaid(); else recFailSheet(live); });
    }
  };

  // 동의 철회: 먼저 무엇이 바뀌는지 알리고, 운동일지 주소가 있으면 함께 끌지도 고르게 한다
  A.csOff = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.consent) return;
    var live = M.live(), on = !!(live && live.memberId === m.id && ui.recSid === live.id), id = esc(m.id), left = NG.Live.unsent(m.id).length, shots = NG.Live.shots(m.id);
    openSheet('csoff', '동의 철회', '<div class="gate"><p class="sub">' + esc(m.name) + ' 회원의 동의를 철회합니다.</p><ul class="what">' +
      '<li>지금부터 녹음하지 않고, AI로 정리하지 않으며, 수업 확인과 차감을 자동으로 하지 않습니다.' + (on ? ' 지금 하는 수업의 녹음도 바로 멈춥니다.' : '') + '</li>' +
      '<li>아직 받아쓰지 않은 녹음은 지웁니다.</li>' +
      (left ? '<li>아직 올리지 못한 이 회원의 사진·영상 ' + left + '개는 올리지 않고 지웁니다.</li>' : '') +
      '<li>이미 만든 일지와 받아쓴 글은 이 폰에 그대로 남습니다. 저장 서버의 확인용 기록은 지웁니다.</li>' +
      (m.rid ? '<li>보낸 운동일지 주소는 끄기 전까지 계속 열립니다. 주소도 끄면 저장 서버의 운동일지' + (shots > 0 ? '와 이 회원의 사진·영상 ' + shots + '개를 지우며, 지운 사진·영상은 이 앱에서도 볼 수 없습니다.' : '를 지웁니다.') + '</li>' : shots ? '<li>저장 서버에 올린 이 회원의 사진·영상 ' + shots + '개는 함께 지우지 않으면 그대로 남습니다. 지우면 이 앱에서도 볼 수 없습니다.</li>' : '') + linkLeft(m) + '</ul><div class="btn-col">' +
      (m.rid ? '<button class="btn danger" data-act="csOffGo" data-id="' + id + '" data-v="log">철회하고 운동일지 주소도 끄기</button><button class="btn tonal" data-act="csOffGo" data-id="' + id + '">동의만 철회</button>'
        : shots ? '<button class="btn danger" data-act="csOffGo" data-id="' + id + '" data-v="shots">철회하고 사진·영상도 지우기</button><button class="btn tonal" data-act="csOffGo" data-id="' + id + '">동의만 철회</button>'
        : '<button class="btn danger" data-act="csOffGo" data-id="' + id + '">동의 철회</button>') +
      '<button class="btn ghost" data-act="sheetClose">취소</button></div></div>');
  };
  // 내용이 링크 안에 들어 있는 리포트(기간 리포트, 주소 없이 보낸 수업 리포트)는 보낸 뒤에 지울 길이 없다: 지우는 창마다 알린다
  function linkLeft(m) { return M.sessionsOf(m.id).some(function (s) { return s.status === 'done'; }) ? '<li>따로 보낸 리포트 링크(기간 리포트 등)는 내용이 링크 안에 들어 있어 여기서 지울 수 없습니다. 받은 대화에서 지워야 합니다.</li>' : ''; }
  A.csOffGo = async function (el) {
    var m = M.member(el.getAttribute('data-id')), log = el.getAttribute('data-v') === 'log', shots = el.getAttribute('data-v') === 'shots', off = null;
    closeSheet();
    if (!m || !M.withdraw(m)) return;
    await dropVoice(m.id);
    if (log && m.rid && NG.Live) { try { off = await NG.Live.off(m); } catch (e) { off = { ok: false }; } }
    if (shots && NG.Live) NG.Live.cutShots(m.id);
    if (off && !off.ok) toast('동의를 철회했습니다. ' + LATER, 'warn', 8000);
    else toast(off ? '동의를 철회하고 운동일지 주소를 껐습니다.' : shots ? '동의를 철회하고 사진·영상을 지웠습니다.' : '동의를 철회했습니다.', '', 4000);
    render(true);
  };
  // 철회한 뒤에 남아 있는 사진·영상을 회원이 지워 달라고 할 때
  A.shotsDel = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m) return;
    confirmSheet('사진·영상 지우기', ['!되돌릴 수 없습니다.', m.name + ' 회원의 사진·영상 ' + NG.Live.shots(m.id) + '개를 저장 서버와 이 앱에서 지웁니다.'], '지우기', function () { NG.Live.cutShots(m.id); deleted(); render(true); }, true);
  };
  // 이 회원의 녹음 가운데 아직 글이 되지 않은 것을 모두 지운다. 녹음 중이면 먼저 멈추고, 멈추면서 나오는 마지막 구간도 보내지 않는다.
  async function dropVoice(mid) {
    var ids = {}, live = M.live(), hold = Q.hold;
    S.sessions.forEach(function (s) { if (s.memberId === mid) ids[s.id] = 1; });
    Q.hold = Infinity;   // 정리하는 동안 새로 보내지 않는다
    try {
      if (live && ids[live.id]) {
        await stopRec(ui.recSid === live.id ? live : null);
        ui.recSid = null; ui.recWarn = null; live.rec = false; M.touchSession(live);
      }
      if (ui.recapBlob && ids[ui.recapBlob.sid]) ui.recapBlob = null;
      Object.keys(ids).forEach(dropQueue);
      // 지금 보내고 있는 구간: 수업에서 떼어 내서 돌아온 글도 쓰지 않고, 실패해도 다시 보내지 않는다
      if (Q.cur && ids[Q.cur.sessionId]) { DB.del('audio', Q.cur.id).catch(function () { }); kept(Q.cur, false); Q.cur.sessionId = ''; }
      var rows = []; try { rows = await DB.all('audio'); } catch (e) { }
      rows.forEach(function (r) { if (r && ids[r.sessionId]) DB.del('audio', r.id).catch(function () { }); });
      S.sessions.forEach(function (s) { if (ids[s.id]) countLost(s); });
    } finally { Q.hold = hold; }
    autoSweep(); onRecState(); pump();
  }

  // ---------- 수업 시작 ----------
  // 누른 단추에 적힌 수업 길이(분). 회원을 고르는 창의 줄에는 적혀 있지 않다: 그 창을 연 단추의 것이다
  function lenOf(el) { var v = +(el && el.getAttribute('data-v')) || (sheetOpen === 'pick' ? ui.len : 0); return M.LENS.indexOf(v) > 0 ? v : M.LENS[0]; }
  A.pickMember = function (el) {
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    ui.len = lenOf(el);
    openSheet('pick', ui.len + '분 수업할 회원 선택', pickList('startFor'), '', { full: true });
    var h = document.querySelector('#sheet-root h2'); if (h) h.innerHTML = '<b class="pk-len">' + ui.len + '분</b> 수업할 회원 선택';   // 길이를 잘못 골랐으면 여기서 알아챈다
  };
  A.startFor = function (el) {
    var id = el.getAttribute('data-id'), m = M.member(id), min = lenOf(el); if (!m) return;
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    closeSheet();
    var p = M.pack(id);
    if (p.total > 0 && p.remain <= 0) {
      openSheet('confirm', '남은 횟수가 없습니다', '<p class="sub">' + V.sen(esc(m.name) + ' 회원은 등록한 횟수를 모두 진행했습니다. 재등록했으면 “등록 추가”부터 하세요. 그대로 시작하면 남은 횟수가 ' + (p.remain - 1) + '회가 됩니다.') + '</p>',
        '<button class="btn" data-act="confirmOk">수업 시작</button><button class="btn primary" data-act="ledgerForm" data-go="1" data-id="' + esc(id) + '">등록 추가</button>');
      ui.onOk = function () { return startGate(id, min); }; return;
    }
    return startGate(id, min);
  };
  // 오늘 '기존 받아쓰기로 시작'을 고른 회원들. 지난 날짜의 기록은 버린다.
  function csAsked() {
    var a = S.set.csAsk || {}, day = U.ymd(Date.now()), o = {};
    Object.keys(a).forEach(function (k) { if (a[k] === day) o[k] = day; });
    return o;
  }
  // 예전 동의 문구로 서명한 회원: 새 문구로 다시 받을지, 기존 받아쓰기로 시작할지 먼저 묻는다.
  // 새 문구가 실제로 쓸모 있을 때(새 엔진이 준비됐을 때)만, 한 회원에게 하루 한 번만 묻는다.
  function startGate(id, min) {
    var m = M.member(id), d = ' data-id="' + esc(id) + '" data-v="' + min + '"';
    if (sttGain(m) && !csAsked()[id]) {
      openSheet('csold', '동의 문구가 바뀌었습니다', '<div class="gate"><p class="sub">새 동의서에 서명하면 더 정확한 받아쓰기로 기록합니다. 서명이 끝나면 바로 수업을 시작합니다.</p>' +
        '<div class="btn-col"><a class="btn primary" data-act="csStart"' + d + ' href="#/consent/' + esc(encodeURIComponent(id)) + '">새 문구로 동의 받기</a><button class="btn tonal" data-act="startOld"' + d + '>기존 받아쓰기로 시작</button></div></div>');
      return;
    }
    // 5판으로 서명한 회원은 새 문구로 서명해도 받아쓰기는 그대로이고 일지 확인만 더해진다. 급한 일이 아니므로 한 회원에게 이레에 한 번만 묻는다
    if (M.lookAsk(m) && AI.lookV() && !(((S.set.csLook || {})[id] || 0) > Date.now() - 7 * 86400000)) {
      openSheet('csold', '동의 문구가 바뀌었습니다', '<div class="gate"><p class="sub">받아쓴 글과 일지를 이름을 빼고 30일 동안 저장 서버에 두고, 맞게 적혔는지 확인합니다. 서명이 끝나면 바로 수업을 시작합니다.</p>' +
        '<div class="btn-col"><a class="btn primary" data-act="csStart"' + d + ' href="#/consent/' + esc(encodeURIComponent(id)) + '">새 문구로 동의 받기</a><button class="btn tonal" data-act="startOld"' + d + '>다음에 받고 수업 시작</button></div><p class="hint">받지 않아도 녹음과 받아쓰기는 그대로 됩니다.</p></div>');
      return;
    }
    return startLesson(id, min);
  }
  // 수업 시작을 누르고 동의서로 간다: 서명하면 그 수업을 바로 시작한다(동의서에서 그냥 나가면 render 가 지운다)
  A.csStart = function (el) { ui.csStart = el.getAttribute('data-id'); ui.csLen = lenOf(el); };
  A.startOld = function (el) {
    var id = el.getAttribute('data-id'), min = lenOf(el); closeSheet();
    if (!M.member(id)) return;
    if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return; }
    var ask = csAsked(), lk = S.set.csLook || (S.set.csLook = {}); ask[id] = U.ymd(Date.now()); lk[id] = Date.now(); S.set.csAsk = ask; M.saveSet();
    return startLesson(id, min);
  };
  async function startLesson(id, min) {
    var s = M.startLesson(id, min), m = M.member(id);
    ui.auto = null;
    go('#/lesson/' + s.id);
    if (!m || !m.consent || !m.consent.rec) { recFailSheet(s, 'consent'); return; }
    if (S.set.recOn === false) return;
    ui.recTried[s.id] = true;
    if (!(await startRec(s))) recFailSheet(s);
  }
  // 녹음이 시작되지 않았을 때: 지나가는 알림 줄이 아니라, 고를 때까지 남아 있는 창으로 알린다
  function recFailMsg() { return Rec.error() || (Nat ? '녹음을 시작하지 못했습니다. 다시 시도하세요.' : '녹음을 시작하지 못했습니다. 마이크 연결과 마이크 허용을 확인하세요.'); }
  function recFailSheet(s, why, n) {
    if (!s) return;
    var m = M.member(s.memberId) || {}, cs = why === 'consent', at = parse();
    var msg = cs ? (m.consent ? '회원이 녹음에 동의하지 않아 녹음하지 않습니다.' : '녹음 동의를 아직 받지 않아 녹음하지 않습니다.') : recFailMsg();
    ui.recTried[s.id] = false;
    // 수업 화면으로 넘어가는 중이면(주소는 바뀌었고 화면은 아직) 화면이 그려진 뒤에 띄운다. 화면 전환이 떠 있는 창을 닫기 때문이다.
    if (s.status === 'live' && at.name === 'lesson' && at.id === s.id && (cur.name !== 'lesson' || cur.id !== s.id) && (n || 0) < 40) { setTimeout(function () { recFailSheet(s, why, (n || 0) + 1); }, 50); return; }
    // 그 수업 화면이 아니거나, 닫으면 안 되는 다른 창(자동 종료 안내 등)이 떠 있으면 알림 줄로 대신한다
    if (s.status !== 'live' || cur.name !== 'lesson' || cur.id !== s.id || sheetOpen === 'autoend' || sheetOpen === 'cam' || Rec.isOn()) { if (!Rec.isOn()) toast('녹음이 시작되지 않았습니다: ' + msg, 'warn', 7000); return; }
    if (Nat && !cs && Nat.errCode() === 'perm') { natPerm(); return; }
    openSheet('recfail', cs ? '녹음 동의가 없습니다' : '녹음이 시작되지 않았습니다', '<div class="gate"><p class="sub">' + esc(msg) + '</p>' +
      '<p class="hint">' + (cs ? '녹음 없이 하면 운동을 손으로 적어야 합니다.' : '녹음 없이 하면 받아쓴 글이 남지 않습니다.') + '</p><div class="btn-col">' +
      (cs ? '<a class="btn primary" href="#/consent/' + esc(encodeURIComponent(m.id || '')) + '">동의 받기</a>' : '<button class="btn primary" data-act="recRetry">다시 시도</button>') +
      '<button class="btn ghost" data-act="recSkip">녹음 없이 진행</button></div></div>', '', { lock: true });
    if (!cs) buzz();
  }
  A.recRetry = async function () {
    var s = M.live(); closeSheet();
    if (!s) return;
    ui.recTried[s.id] = true;
    if (await startRec(s)) recSaid(); else recFailSheet(s);
  };
  A.recSkip = function () {
    var s = M.live(); closeSheet();
    if (!s) return;
    ui.recTried[s.id] = true;
    if (s.rec) { s.rec = false; M.touchSession(s); }
    al('end');
    onRecState();
  };

  // ---------- 녹음과 받아쓰기 대기열 ----------
  // 원칙: 서버가 받지 못했다는 이유로는 녹음을 버리지 않는다. 버리는 경우는 둘뿐이다 — 3일이 지났거나(expire), 보관 상한을 넘었거나(trimQueue).
  // txt = 받아쓴 글이 아직 저장소에 들어가지 않은 구간(글이 저장된 것을 확인한 뒤에야 녹음을 지운다)
  var Q = { items: [], chk: [], txt: [], saveT: null, busy: false, cur: null, hold: 0, timer: null, net: 0, srv: false, last: 0, off: false, max: 0, cut: {} };
  // 받아쓰기 요청 사이의 최소 간격. 밀린 구간을 한꺼번에 쏟아 보내면 서버의 하루 횟수 세는 곳(기존 앱과 함께 씀)이 몰려서 거절될 수 있다.
  var SEND_GAP = 3000;
  // 받아쓰기를 기다리는 녹음을 이 기기에 보관하는 상한. 기기 저장 공간은 같은 사이트의 기존 앱(레슨 영상 보관)과 함께 쓰므로,
  // 인터넷이 오래 끊기거나 업체의 하루 한도가 차 있어도 이 앱의 녹음이 그 공간을 밀어내지 않게 한다. 넘으면 오래된 구간부터 버리고 알린다.
  // 기본은 수업 약 3회분. 브라우저가 알려 준 남은 공간이 넉넉하면 그 4분의 1, 많아야 수업 약 13회분(AUDIO_MORE)까지 둔다.
  var AUDIO_MAX = 60 * 1024 * 1024, AUDIO_MORE = 240 * 1024 * 1024;
  var AUDIO_KEEP = 3 * 86400000;
  var OFF_MSG = '오늘 받아쓰기 횟수를 다 썼습니다. 녹음은 이 폰에 보관하고 내일 이어서 받아씁니다(3일까지).';
  function bsize(x) { return (x && x.blob && x.blob.size) || 0; }
  // 받아쓰지 못하고 버리는 구간: 저장소에서 지우고 수업 기록에 개수를 남긴다
  function lose(it) {
    unkeep(it);
    var ls = M.session(it.sessionId);
    if (ls) { ls.sttLost = (ls.sttLost || 0) + 1; M.touchSession(ls); }
  }
  // 3일이 지난 녹음은 파기한다(동의서에 적은 보관 기간). 앱을 며칠씩 닫지 않고 쓰는 동안에도 지킨다. 지금 보내고 있는 구간은 돌아온 뒤에 본다.
  function expire() {
    var now = Date.now(), n = 0;
    [Q.items, Q.chk].forEach(function (l) {
      for (var i = l.length - 1; i >= 0; i--) if (now - l[i].at > AUDIO_KEEP) { lose(l.splice(i, 1)[0]); n++; }
    });
    if (n) { onRecState(); autoSweep(); }
  }
  // ---- 이 폰에 저장하기 ----
  function unkeep(it) { kept(it, true); DB.del('audio', it.id).catch(function () { }); }
  // 설치형 앱: 폰에서 받은 구간이 저장됐거나(ok) 더 볼 일이 없어졌다고 recnative.js 에 알린다. 그 뒤에야 폰의 소리를 지운다. 웹의 구간에는 kept 가 없어 아무 일도 없다
  function kept(it, ok) {
    var f = it.kept; if (!f) return;
    delete it.kept; if (ok) natOff(M.session(it.sessionId), it.info);
    f(ok);
  }
  // 폰의 소리를 어디까지 받았는지 수업에 적는다(o + len 샘플). 앱이 꺼졌다 다시 열려도 같은 소리를 두 번 받아쓰지 않게 한다
  function natOff(s, i) {
    if (!s || !i || i.o == null) return;
    var n = s.recN, off = i.o + i.len, end = i.at + i.ms;
    if (n && (n.t0 === i.t0 ? n.off >= off : n.end >= end)) return;
    s.recN = NG.RecN.note(n, i); M.touchSession(s);
  }
  function queued(it) { return Q.cur === it || Q.items.indexOf(it) >= 0 || Q.chk.indexOf(it) >= 0 || Q.txt.indexOf(it) >= 0; }
  // 녹음 구간을 저장소에 넣는다. sv: 1 저장됨, -1 저장하지 못함(될 때까지 다시 해 본다)
  function keepAudio(it) {
    return DB.put('audio', { id: it.id, sessionId: it.sessionId, seq: it.seq, blob: it.blob, at: it.at, eng: it.eng, info: it.info }).then(function () {
      it.sv = 1; it.raw = null; kept(it, true);
      if (!queued(it)) unkeep(it);   // 저장이 늦어지는 사이에 이미 받아썼거나 지운 구간
      onRecState();
    }, function () {
      it.sv = -1;
      if (it.raw && !it.re && queued(it)) { it.re = 1; putAgain(it); } else saveLater();   // 넣는 사이에 저장 프로세스가 꺼진 것이면 바로 한 번 더 넣는다
      onRecState();
    });
  }
  // 받아쓴 글이 든 수업을 저장하고, 그것이 저장된 뒤에만 녹음 구간을 지운다
  function keepText(it) {
    var ss = M.session(it.sessionId), at = Q.txt.indexOf(it);
    if (!ss) { if (at >= 0) Q.txt.splice(at, 1); unkeep(it); onRecState(); return Promise.resolve(); }
    if (at < 0) Q.txt.push(it);
    return DB.put('sessions', ss).then(function () {
      if (lockLost) return;
      var i = Q.txt.indexOf(it), bad = it.tf; if (i >= 0) Q.txt.splice(i, 1);
      if (!M.session(ss.id)) DB.del('sessions', ss.id).catch(function () { });   // 저장하는 사이에 지운 수업
      unkeep(it);
      if (bad) onRecState();
    }, function () { it.tf = true; saveLater(); onRecState(); });
  }
  async function putAgain(it) {
    var fit = await readable(it); if (lockLost || !queued(it)) return;   // 보는 사이에 글로 바뀌었거나 지웠다: 다시 넣으면 아무도 거두지 않는다
    if (fit) { keepAudio(it); return; }
    var i = Q.items.indexOf(it);
    if (i >= 0 && lostFile(it)) { Q.items.splice(i, 1); vanish(it); } else saveLater();
  }
  // 녹음 구간과 그 글만 여기서 다시 넣는다. 그 밖의 것(수업·차감·회원·사진)은 db.js 가 저장될 때까지 다시 쓴다.
  function saveLater() { if (!Q.saveT) Q.saveT = setTimeout(saveAgain, 10000); }
  function saveAgain() {
    Q.saveT = null; if (lockLost) return;
    Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []).forEach(function (x) { if (x.sv === -1) putAgain(x); });
    Q.txt.slice().forEach(function (x) { if (x.tf) keepText(x); });
  }
  // 지금 녹음이나 수업 기록을 이 폰에 저장하지 못하고 있는가(녹음 줄에 계속 띄운다)
  NG.storeBad = function () {
    if (DB.memOnly || DB.failing) return true;
    return Q.txt.some(function (x) { return x.tf; }) || Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []).some(function (x) { return x.sv === -1; });
  };
  // 저장하지 못하는 동안 어느 화면에서나 맨 위에 한 줄을 띄워 둔다(#app 밖이라 화면을 다시 그려도 그대로 있다)
  function storeLine(bad) {
    var el = $('store-bad');
    if (!bad) { if (el) el.remove(); document.documentElement.classList.remove('store-bad'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'store-bad'; el.setAttribute('role', 'alert'); document.body.insertBefore(el, document.body.firstChild); }
    document.documentElement.classList.add('store-bad');
    el.innerHTML = ['폰에 저장하지 못하고 있습니다.', '앱을 닫지 마세요.'].concat(DB.full ? ['저장 공간을 비워 주세요.'] : []).map(function (x) { return '<span class="nb">' + x + '</span>'; }).join(' ');
    document.documentElement.style.setProperty('--sb', el.offsetHeight + 'px');   // 머리줄이 이 줄 아래에 붙게
  }
  function onStore(bad) {
    storeLine(bad && !lockLost);
    if (lockLost) return;
    if (!bad) {   // 모두 저장됐다: 기다리던 사진과 운동일지 올리기를 잇는다
      if (kp) kp.fine();
      if (Q.saveT) { clearTimeout(Q.saveT); saveAgain(); }
      try { NG.Media.flush(); NG.Live.resume(); NG.Live.sweep().catch(function () { }); } catch (e) { }
    }
    if (bad) {
      if (DB.full) trimQueue();
      saveLater();
      clearTimeout(ui.saveWarnT); ui.saveWarnT = setTimeout(function () {   // 바로 다시 넣어 풀리는 때가 많다: 그래도 남아 있을 때만 알린다
        if (!NG.storeBad() || lockLost || !Rec.isOn() || (ui.saveWarnAt && Date.now() - ui.saveWarnAt < 300000)) return;
        ui.saveWarnAt = Date.now(); toast('폰에 저장하지 못하고 있습니다. 앱을 닫지 마세요.', 'warn', 9000); buzz();
      }, 2000);
    }
    onRecState();
  }
  function wait(ms, v) { return new Promise(function (r) { setTimeout(function () { r(v); }, ms); }); }
  // 올리거나 지우려고 기다리는 것(운동일지 주소·사진·저장 서버에서 지울 것·CRM)을 이어서 한다. 기다리는 것이 없으면 아무것도 하지 않는다.
  // 앱으로 돌아오면(back) 바로, 켜 둔 채면 1분·2분·5분 뒤와 그 뒤로 10분마다. 하나라도 됐거나 앱으로 돌아오면 처음부터 다시 센다.
  var UP_MIN = [1, 2, 5, 10], up = { n: 0, at: 0, left: 0, look: 0 };
  function goOn() {
    try { NG.Live.resume().then(NG.Live.sweep).catch(function () { }); NG.Media.flush(); NG.CRM.resume(); } catch (e) { }
  }
  function upTick(back) {
    var now = Date.now(), n = 0;
    if (lockLost || !S.ready || (!back && now - up.look < 5000)) return;
    up.look = now;
    NG.Cnt.look(back); NG.Look.look(back);
    try { n = NG.Live.waiting() + NG.Media.waiting() + NG.CRM.waiting(); } catch (e) { }
    if (!n) { up.at = 0; return; }
    if (back || !up.at || n < up.left) { up.n = 0; up.at = now + UP_MIN[0] * 60000; }
    up.left = n;
    if (g.navigator && navigator.onLine === false) return;
    if (now >= up.at) { up.n = Math.min(up.n + 1, UP_MIN.length - 1); up.at = now + UP_MIN[up.n] * 60000; goOn(); }
    else if (back) goOn();
  }
  // 녹음 파일을 읽을 수 있는가. 앱이 오래 떠 있으면 들고 있던 파일이 읽히지 않을 때가 있어, 그때는 따로 들고 있던 내용이나 저장소에서 다시 꺼내 본다.
  // gone = 저장소를 읽었는데 거기에도 없던 횟수(잇달아). 줄은 있는데 그 파일이 읽히지 않으면(넣다가 끊긴 줄) 반씩만 센다: 지우면 되돌릴 수 없으니 더 여러 번 본다
  async function readable(it) {
    if (await DB.alive(it.blob)) { it.gone = 0; return true; }
    var b = it.raw && it.raw.again(); if (b) { it.blob = b; it.gone = 0; return true; }
    var row; try { row = (await DB.get('audio', it.id)) || null; } catch (e) { return false; }   // 저장소를 아직 열지 못한다: 거기에 있는지 모른다
    if (row && await DB.alive(row.blob)) { it.blob = row.blob; it.gone = 0; return true; }
    it.gone = (it.gone || 0) + (row ? 0.5 : 1);
    return false;
  }
  // 읽히지 않는 구간을 더 들고 있을 까닭이 없는가: 설치형 앱에서 아직 저장되지 않은 것(소리는 폰에 있다), 세 번 보아도 저장소에 없는 것(줄만 있으면 다섯 번)
  var FILE_MSG = '보관한 녹음 구간 하나를 읽지 못했습니다. 잠시 뒤 다시 해 봅니다.';
  function lostFile(it) { return !!it.kept || it.gone > 2; }
  // 저장하기 전에 파일이 사라진 구간을 놓는다. 폰이 웹 엔진의 저장 프로세스를 끄면 그렇게 된다. 설치형 앱이면 폰에서 다시 받고(sttRe 는 그래서 두 번 센 구간 번호), 웹이면 받아쓰지 못한 구간으로 센다
  function vanish(it) {
    var s = M.session(it.sessionId); if (S.sttErr === FILE_MSG) S.sttErr = '';
    if (!it.kept) lose(it);
    else { if (s) { s.sttRe = (s.sttRe || 0) + 1; M.touchSession(s); } kept(it, false); DB.del('audio', it.id).catch(function () { }); }
    onRecState(); autoSweep();
  }
  // 남은 공간을 물어 상한(Q.max)을 정한다. 알려 주지 않는 브라우저에서는 기본값 그대로
  async function roomCheck() {
    try {
      var e = await Promise.race([navigator.storage.estimate(), wait(1000)]), free = e && e.quota ? e.quota - (e.usage || 0) : 0;
      if (free > 0) Q.max = Math.max(AUDIO_MAX, Math.min(AUDIO_MORE, free / 4));
    } catch (e2) { }
  }
  function trimQueue() {
    var max = DB.full ? AUDIO_MAX : Q.max || AUDIO_MAX, total = bsize(Q.cur), cut = [];   // 폰에 자리가 없으면 기본값까지 줄여 수업 기록이 들어갈 자리를 낸다
    Q.items.forEach(function (x) { total += bsize(x); });
    Q.chk.forEach(function (x) { total += bsize(x); });
    if (total <= max) return;
    var old = Q.items.slice().sort(function (a, b) { return a.at - b.at; });
    while (total > max && old.length > 1) {
      var x = old.shift(); total -= bsize(x);
      Q.items.splice(Q.items.indexOf(x), 1); lose(x);
      if (!Q.cut[x.sessionId]) { Q.cut[x.sessionId] = 1; cut.push(x.sessionId); }
    }
    // 수업마다 한 번만 알린다. 어느 수업인지 말해 직접 적을 수 있게 한다
    cut = cut.map(function (sid) { var s = M.session(sid), m = s && M.member(s.memberId); return m ? U.mdw(s.startAt) + ' ' + m.name : ''; }).filter(Boolean);
    if (cut.length) toast('받아쓰기를 기다리는 녹음이 너무 많아 오래된 것부터 지웠습니다: ' + cut.join(', ') + '. 그 수업은 검토 화면에서 직접 적어 주세요.', 'warn', 12000);
    onRecState(); autoSweep();
  }
  // 끝난 지 10분이 지났는데 받아쓰기를 기다리는 수업 수(les)와 구간 수(n), 녹음 일부가 지워져 직접 적어야 하는 검토할 수업 수(lost). 오늘 화면이 보인다
  NG.queueSum = function () {
    var o = { les: 0, n: 0, lost: S.sessions.filter(function (s) { return s.status === 'draft' && s.sttLost > 0; }).length }, ids = {}, now = Date.now();
    Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []).forEach(function (x) {
      var s = M.session(x.sessionId); if (!s || s.status === 'live' || now - (s.endAt || x.at) < 600000) return;
      o.n++; if (!ids[s.id]) { ids[s.id] = 1; o.les++; }
    });
    if (Nat) S.sessions.forEach(function (s) {   // 아직 폰의 녹음기에서 받지 못한 구간
      var n = s.status === 'live' || now - (s.endAt || now) < 600000 ? 0 : Nat.left(s.id); if (!n) return;
      o.n += n; if (!ids[s.id]) { ids[s.id] = 1; o.les++; }
    });
    return o;
  };
  // 이 기기의 오늘 받아쓰기 횟수를 다 썼을 때: 녹음은 계속하고 보관한 구간도 그대로 둔다. 날짜(한국 시간)가 바뀌어 횟수가 돌아오면 이어서 보낸다.
  function sttOff() {
    Q.off = true;
    S.sttErr = OFF_MSG;
    var day = ''; try { day = AI.usage().day || ''; } catch (e) { }
    if (ui.sttOffDay !== day) { ui.sttOffDay = day; toast(OFF_MSG, 'warn', 9000); }
    autoSweep();
  }
  NG.pendingOf = function (sid) {
    var n = 0; Q.items.forEach(function (x) { if (x.sessionId === sid) n++; });
    Q.chk.forEach(function (x) { if (x.sessionId === sid) n++; });
    if (Q.cur && Q.cur.sessionId === sid) n++;
    if (Nat) { n += Nat.left(sid); if (!n && Nat.booting() && natRest(M.session(sid))) n = 1; }   // 앱을 막 켜서 폰에 무엇이 남았는지 아직 듣지 못했다
    return n;
  };
  // 폰에 이 수업의 녹음이 아직 있다(다 받아서 지웠다는 말을 듣지 못했다)
  function natRest(s) { return !!(Nat && s && s.recN && !s.recN.done && !s.far); }   // far: 그 소리는 다른 폰에 있다
  // 폰이 답하지 않아 예정 시각 뒤에 수업이 이어졌는지 모른다
  function natDim(s) { return !!Nat && (Nat.unsure(s.id) || (natRest(s) && !Nat.has(s.id))); }
  // 선생님이 정한 예정 종료. 설치형 앱이 말소리를 듣고 저절로 늘린 시간(softMin)은 뺀다: 잠깐 열어 본 것만으로 끝을 찾는 기준이 뒤로 밀리지 않게. 웹에서는 plannedEnd 와 같다
  function natBase(s) { return M.plannedEnd(s) - (Nat ? (s.softMin || 0) * 60000 : 0); }
  // 폰의 소리를 듣지 못했을 때 묻는 것(checkAuto). at: 이 수업의 말이라고 아는 마지막 때 · off: 폰은 예정 종료 20분 뒤에 스스로 녹음을 끈다(natPlan). 그 뒤로는 담을 것이 없다
  function dimOv(s) { var p = M.plannedEnd(s); return { at: Math.max(natBase(s), Nat && s.softAt || 0), plan: p, more: true, dim: true, off: p + 20 * 60000 }; }
  NG.dedupeTx = has(L, 'dedupeTx') ? L.dedupeTx : function (t) { return String(t || ''); };
  // 녹음 구간의 소리 통계(rec.js 가 넘겨준다)에서 필요한 것만 남긴다
  function slimInfo(info) {
    if (!info || typeof info !== 'object') return null;
    var o = {};
    ['at', 'ms', 'n', 'peak', 'rms95', 'rms50', 'floor', 'clip', 'act', 'mutedMs', 'hiddenMs', 'label', 'raw', 'metered', 'o', 'len', 't0', 'from'].forEach(function (k) { if (info[k] != null && typeof info[k] !== 'object') o[k] = info[k]; });   // o·len·t0·from: 설치형 앱에서 받은 구간의 자리
    return o;
  }
  // 설치형 앱에서 받은 구간이면(info.o 가 있다) 저장소에 들어간 뒤 true, 지운 수업이면 false 를 돌려준다. 웹에서는 돌려주는 값이 없다
  async function enqueue(sid, blob, info) {
    var s = M.session(sid), nat = !!info && info.o != null, saved; if (!s || !blob) return;
    // 수업을 끝낸 뒤에 마지막 구간이 늦게 들어오면 자동 확인을 다시 기다린다
    if (s.status !== 'live' && s.autoMiss && !s.confirm) { delete s.autoMiss; s.autoWait = true; }
    s.seq = (s.seq || 0) + 1;
    // 앱이 꺼졌다 다시 열렸을 때 녹음이 비어 있던 시간을 알 수 있게, 어디까지 저장했는지 남긴다
    if (info && info.at && !nat && s.status === 'live' && ui.recSid === sid) {
      s.recAt = info.at + (info.ms || 0);
      if (has(Rec, 'gapMs')) s.gapLive = Number(Rec.gapMs()) || 0;
      holes(s);
    }
    M.touchSession(s);
    if (document.visibilityState === 'hidden') M.flush();   // 화면이 꺼지며 넘어온 구간: 0.5초를 기다리지 않고 바로 저장한다
    info = slimInfo(info);
    // 어느 업체로 보낼 수 있는지는 녹음한 때의 동의로 정해 구간에 적어 둔다. 녹음하는 사이에 새 문구로 서명했으면 그 구간은 앞선 동의를 따른다(시작한 때를 모르면 10분 전으로 본다)
    var it = { id: U.uid('a'), sessionId: sid, seq: s.seq, blob: blob, at: nat ? info.at + info.ms : Date.now(), tries: 0, net: 0, eng: sttEng(M.member(s.memberId), (info && info.at) || Date.now() - 600000), info: info };
    if (nat) saved = new Promise(function (r) { it.kept = r; }); else it.raw = DB.hold(blob);
    keepAudio(it);
    // 소리 크기 막대가 '소리가 전혀 없었다'고 한 구간: 녹음된 파일을 직접 풀어 보고 정말 무음일 때만 보내지 않는다.
    // 풀지 못했거나 조금이라도 애매하면 평소처럼 보낸다(막대가 고장 나서 실제 녹음을 버리는 일이 없게).
    if (info && info.metered && info.peak < 0.0005 && has(Rec, 'check')) {
      Q.chk.push(it); onRecState();
      var dead = false;
      try { var c = await Rec.check(blob, info.ms); dead = !!(c && c.peakDb != null && c.peakDb < -70); } catch (e) { dead = false; }
      var ci = Q.chk.indexOf(it);
      if (ci < 0) return saved;   // 확인하는 사이에 그 수업의 대기열을 비웠다(수업 취소·삭제)
      Q.chk.splice(ci, 1);
      if (dead) {
        unkeep(it);
        s = M.session(sid);
        if (s) { s.sttDead = (s.sttDead || 0) + 1; M.touchSession(s); }
        onRecState(); autoSweep();
        return saved;
      }
    }
    Q.items.push(it);
    roomCheck().then(trimQueue);
    pump(); onRecState();
    return saved;
  }
  function later(ms) { clearTimeout(Q.timer); Q.timer = setTimeout(pump, ms); }
  // 받아쓴 글과 함께 남기는 것: 수업 시작부터 그 구간까지의 시간, 구간 길이(ms), 엔진, 말한 사람별 조각(하나뿐이면 글과 같은 것이라 두 번 적지 않는다)
  function txMeta(ss, it, r) {
    var inf = it.info || null, meta = { eng: r.engine || '' };
    if (inf && inf.at && ss.startAt) meta.at = Math.max(0, inf.at - ss.startAt);
    if (inf && inf.ms) meta.dur = inf.ms; else if (r.dur) meta.dur = Math.round(r.dur * 1000);
    if (r.turns && r.turns.length > 1) meta.turns = r.turns;
    return meta;
  }
  // 화면을 꺼도 녹음이 이어지는 폰인가. 폰마다, 또 여는 방식(브라우저 · 홈 화면 앱)마다 다르고 미리 알 길이 없다(아이폰은 사파리로 열면 이어지고 홈 화면 앱에서는 끊긴다).
  // 그래서 수업에서 본 것만 말한다: 화면이 꺼진 채 녹음한 구간에 소리가 제 길이만큼 있고 말이 나왔으면 적어 두고, 화면이 꺼진 사이에 녹음이 비었으면 지운다
  var DARK_MS = 120000, dark = {};
  function darkWay() { return alone() ? 'app' : 'tab'; }
  NG.darkOk = function () { return Nat ? 0 : Number(dark[darkWay()]) || 0; };   // 마지막으로 본 때(없으면 0)
  function darkSet(at) {
    var was = NG.darkOk(); if (at ? at - was < 43200000 : !was) return;   // 반나절에 한 번만 새로 적는다
    dark[darkWay()] = at; DB.kvSet('dark', dark).catch(function () { }); onRecState();
  }
  // 켜져 있던 동안의 말일 수 있다: 그사이에 할 수 있는 말(1초에 10자)보다 길 때만 화면이 꺼진 동안의 말로 본다
  function darkSeen(i, r) {
    if (Nat || !i || !(i.hiddenMs >= DARK_MS)) return;
    if (i.mutedMs > 10000 || (r.dur > 0 && r.dur * 1000 < i.ms * 0.5)) darkSet(0);
    else if (r.dur * 1000 >= i.ms * 0.9 && r.text.length >= 60 + Math.max(0, i.ms - i.hiddenMs) / 100) darkSet(i.at + i.ms);
  }
  // 그 구간에 들어 있어야 할 소리의 길이(ms). 마이크가 꺼져 있던 시간은 뺀다. 앱이 가려져 있던 시간도, 그때 녹음이 이어지는 폰인지 모르면 뺀다
  function sndMs(i) { return i ? Math.max(0, (i.ms || 0) - (i.mutedMs || 0) - (NG.darkOk() ? 0 : i.hiddenMs || 0)) : 0; }
  // 지운 수업의 녹음과, 녹음 동의가 없는(철회한) 회원의 녹음은 보내지 않고 지운다
  function gone(it) { var gs = M.session(it.sessionId); if (gs && recOk(M.member(gs.memberId))) return false; kept(it, false); DB.del('audio', it.id).catch(function () { }); return true; }
  async function pump() {
    if (lockLost) return;
    expire();
    if (Q.busy || !Q.items.length) return;
    Q.items = Q.items.filter(function (x) { return !gone(x); });   // 그 사이 지운 수업의 녹음은 보내지 않는다
    if (!Q.items.length) { onRecState(); return; }
    var now = Date.now();
    // 오늘 횟수를 다 썼으면 보내지 않고 둔다. 날짜가 바뀌면 AI.left 가 다시 채워진다.
    if (AI.left('stt') <= 0) { sttOff(); later(120000); onRecState(); return; }
    if (Q.off) { Q.off = false; if (S.sttErr === OFF_MSG) S.sttErr = ''; }
    if (now < Q.hold) { later(Math.min(30000, Q.hold - now + 200)); return; }
    if (g.navigator && navigator.onLine === false) { S.sttErr = '인터넷 연결이 없습니다.'; later(5000); onRecState(); return; }
    if (now - Q.last < SEND_GAP) { later(SEND_GAP - (now - Q.last) + 20); return; }
    // 거듭 통신에 실패해 뒤로 돌린 구간은 제 차례(next)가 될 때까지 건너뛴다
    var ix = -1, soon = 0;
    Q.items.forEach(function (x, i) { var w = (x.next || 0) - now; if (w <= 0) { if (ix < 0) ix = i; } else if (!soon || w < soon) soon = w; });
    if (ix < 0) { later(Math.min(30000, soon + 200)); return; }
    Q.busy = true; Q.last = now;
    var it = Q.items.splice(ix, 1)[0], got = false; Q.cur = it;
    try {
      if (!(await readable(it)) && !lockLost) {   // 이대로 보내면 빈 것이 간다
        if (lostFile(it)) { Q.cur = null; Q.busy = false; vanish(it); later(50); return; }
        throw Object.assign(new Error(FILE_MSG), { file: true });
      }
      if (lockLost || !M.session(it.sessionId)) throw new Error('보내지 않음');   // 파일을 읽는 사이에 수업을 지웠거나 동의를 철회했다
      var r = sttRes(await AI.stt(it.blob, { eng: it.eng, ms: sndMs(it.info), words: NG.Mid.words(M.session(it.sessionId)), stop: function () { return lockLost || gone(it); } }));
      if (lockLost) { Q.cur = null; Q.busy = false; return; }   // 다른 창이 이어받았다: 조각은 저장소에 남아 그 창이 처리한다
      S.sttErr = ''; Q.net = 0; Q.srv = false; Q.full = 0;
      var text = r.text, ss = M.session(it.sessionId);
      if (ss) {
        natOff(ss, it.info);   // 글과 함께 저장되게
        try { NG.Look.piece(ss, it, r); } catch (e) { }
        try { darkSeen(it.info, r); } catch (e) { }
        var first = !ss.sttOk, lng = text.length >= 15, late = !!(it.info && it.info.o != null);   // late: 설치형 앱에서 받은 구간. 한참 전의 소리일 수 있다
        if (text) {
          var meta = txMeta(ss, it, r);
          M.addTx(it.sessionId, it.seq, text, meta);
          got = true;   // 여기부터는 무엇이 잘못돼도 이 구간을 다시 보내지 않는다(같은 글이 두 번 들어간다)
          // store.js 가 옛 판이어서 덧붙인 정보를 받지 않았으면 여기서 채운다
          (ss.tx || []).forEach(function (x) { if (x && x.q === it.seq && x.t === text) Object.keys(meta).forEach(function (k) { if (x[k] === undefined && meta[k] != null) x[k] = meta[k]; }); });
          ui.lastTx = { sid: it.sessionId, t: text, eng: r.engine || '', at: Date.now() };
        }
        ss.sttOk = (ss.sttOk || 0) + 1; ss.sttAt = Date.now();
        if (lng) ss.txAt = late ? Math.max(ss.txAt || 0, Math.min(ss.sttAt, it.at)) : ss.sttAt;
        ss.emptyRun = lng ? 0 : (ss.emptyRun || 0) + 1;
        if (!text) ss.sttEmpty = (ss.sttEmpty || 0) + 1;
        var liveRec = ss.status === 'live' && ui.recSid === ss.id && Rec.isOn() && !(late && ss.sttAt - it.at > 300000);
        if (ss.emptyRun === 2 && liveRec) { if (has(Rec, 'reset')) Rec.reset(); recAlert('empty'); }
        // 수업의 첫 받아쓰기가 비어 돌아왔는데 그 구간에 소리는 들어와 있었다: 마이크 위치나 음악 소리 문제일 수 있다
        else if (first && !text && liveRec && it.info && it.info.act > 0.2) recAlert('firstempty');
        M.touchSession(ss);
        if (text && ss.status !== 'live') lateTx(ss);
      }
      keepText(it);
      // 방금 보낸 것이 오늘의 마지막 한 번이었으면 바로 알린다(녹음과 남은 구간은 그대로 둔다)
      if (AI.left('stt') <= 0 && (Rec.isOn() || Q.items.length)) sttOff();
    } catch (e) {
      if (lockLost) { Q.cur = null; Q.busy = false; return; }
      S.sttErr = got ? '' : (e && e.message) || '받아쓰기 실패';
      // 앞 엔진이 돈이나 열쇠 때문에 멈춘 것이면 그것부터 말한다: 예비 엔진의 한도만 말하면 기다리면 되는 줄 안다
      var why0 = got || !has(V, 'sttMissWhy') ? '' : V.sttMissWhy(e && e.miss);
      if (why0) S.sttErr = why0 + ' ' + S.sttErr.replace('받아쓰기 업체의 한도', '예비 업체의 한도');
      // 통신 실패는 ai.js 가 표시해 준다(net). 프로그램 오류(TypeError)를 통신 실패로 보고 같은 구간을 되풀이해 보내지 않는다.
      var net = !!(e && e.net), t0 = Date.now();
      if (got) { try { console.error(e); } catch (_) { } keepText(it); }
      else if (gone(it)) S.sttErr = '';   // 보내는 사이에 수업을 지웠다: 다시 줄에 세우지 않는다
      else if (e && e.budget) { Q.items.unshift(it); sttOff(); }
      // 읽지 못한 구간은 뒤로 돌린다(15초 → 30초 → … 10분 뒤 다시). 뒤의 구간은 기다리지 않고 바로 간다
      else if (e && e.file) { it.look = Math.min((it.look || 0) + 1, 7); it.next = t0 + Math.min(600000, 7500 * Math.pow(2, it.look)); Q.items.push(it); }
      // 받아쓰기 업체가 붐빔(한도·과부하): 같은 구간을 맨 앞에 두고 서버가 알려 준 시간만큼 기다린다. 실패 횟수로 세지 않는다.
      // 그 시간이 짧아도 네 번째부터는 점점 길게(10초 → 20초 → … 5분) 기다린다: 한도가 찬 동안 서버를 계속 두드리지 않게.
      else if (e && e.busy) { S.sttErr += e.lim ? ' 한도가 다시 차는 대로 받아씁니다.' : ' 잠시 뒤 이어서 받아씁니다.'; Q.full = (Q.full || 0) + 1; Q.items.unshift(it); Q.srv = true; Q.hold = t0 + Math.min(600, Math.max(5, Number(e.retry) || 120, Q.full > 3 ? Math.min(300, 5 * Math.pow(2, Math.min(Q.full, 9) - 3)) : 0)) * 1000; }
      // 서버가 이 파일은 소리로 풀 수 없다고 한 구간만 버린다
      else if (e && e.bad) { unkeep(it); var bs = M.session(it.sessionId); if (bs) { bs.sttBad = (bs.sttBad || 0) + 1; try { NG.Look.piece(bs, it, null); } catch (x) { } M.touchSession(bs); } }
      else if (e && e.fatal) { Q.items.unshift(it); Q.srv = true; Q.hold = t0 + (e.cap ? 1800000 : 600000); }
      // 통신 실패: 같은 구간을 다시 보낸다. 몇 번을 실패해도 버리지 않는다.
      // 다만 인터넷이 되는데 세 번 넘게 실패한 구간은 뒤로 돌리고(1분 → 2분 → … 최대 10분 뒤 다시) 다음 구간부터 보낸다: 한 구간 때문에 뒤가 모두 막히지 않게.
      else if (net) {
        it.net = (it.net || 0) + 1; Q.srv = false; Q.net = Math.min(Q.net + 1, 6); Q.hold = t0 + Math.min(300000, 15000 * Math.pow(2, Q.net - 1));
        if (it.net >= 3 && !(g.navigator && navigator.onLine === false)) { it.next = t0 + Math.min(600000, 60000 * Math.pow(2, Math.min(it.net, 8) - 3)); Q.items.push(it); }
        else Q.items.unshift(it);
      }
      // 그 밖의 서버 오류: 맨 뒤로 보내고 점점 길게 기다린다(20초 → 40초 → … 최대 10분). 횟수로 버리지 않는다.
      else { it.tries = (it.tries || 0) + 1; Q.items.push(it); Q.srv = true; Q.hold = t0 + Math.min(600000, 20000 * Math.pow(2, Math.min(it.tries, 8) - 1)); }
    }
    Q.cur = null; Q.busy = false;
    onRecState();
    autoSweep();
    if (Q.items.length) later(SEND_GAP);
    NG.Mid.look(M.session(it.sessionId), nameRefs).catch(function (e) { try { console.error(e); } catch (_) { } });   // 수업 중간 정리. 기다리지 않는다
  }
  async function loadQueue(late) {   // late: 앱을 열 때 읽지 못해 뒤늦게 다시 읽는 것
    var rows;
    await roomCheck();
    // 읽지 못했으면 '녹음이 없다'고 보지 않고 30초 뒤에 다시 읽는다
    try { rows = await DB.all('audio'); } catch (e) { setTimeout(function () { if (!lockLost) loadQueue(true); }, 30000); return; }
    var have = {}; Q.items.concat(Q.chk, Q.txt, Q.cur ? [Q.cur] : []).forEach(function (x) { have[x.id] = 1; });
    rows.sort(function (a, b) { return a.at - b.at; });
    rows.forEach(function (r) {
      if (have[r.id]) return;
      var rs = M.session(r.sessionId);
      if (!r.blob || !rs) { DB.del('audio', r.id).catch(function () { }); return; }
      natOff(rs, r.info);   // 구간은 저장됐는데 어디까지 받았는지 적기 전에 꺼졌을 수 있다
      // 글은 저장됐는데 녹음을 지우기 전에 앱이 꺼진 구간: 다시 받아쓰면 같은 글이 두 번 들어간다
      var rat = r.info && r.info.at && rs.startAt ? Math.max(0, r.info.at - rs.startAt) : null;
      if ((rs.tx || []).some(function (x) { return x && x.q === r.seq && rat != null && x.at === rat; })) { DB.del('audio', r.id).catch(function () { }); return; }
      if ((rs.seq || 0) < r.seq) rs.seq = r.seq;   // 구간 번호를 저장하기 전에 꺼졌으면 번호가 겹치지 않게 맞춘다
      // 3일이 지난 녹음은 지운다(동의서에 적은 보관 기간). 받아쓰지 못한 구간으로 센다.
      if (Date.now() - r.at > AUDIO_KEEP) { lose({ id: r.id, sessionId: r.sessionId }); return; }
      Q.items.push({ id: r.id, sessionId: r.sessionId, seq: r.seq, blob: r.blob, at: r.at, tries: 0, net: 0, eng: r.eng === 'v5' || r.eng === '' || r.eng === 'groq' ? r.eng : sttEng(M.member(rs.memberId)) === 'groq' ? 'groq' : '', info: r.info || null, sv: 1 });
      if (late && rs.status !== 'live' && rs.autoMiss && !rs.confirm) { delete rs.autoMiss; rs.autoWait = true; M.touchSession(rs); }
    });
    // 저장소에 들어가기 전에 앱이 꺼진 구간은 글도 파일도 없고 수업에 번호만 남는다: 받아쓰지 못한 구간으로 센다(설치형 앱에서는 폰에 남은 소리를 다시 받는다)
    if (!Nat) { have = {}; Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []).forEach(function (x) { have[x.sessionId] = (have[x.sessionId] || 0) + 1; }); S.sessions.forEach(function (s) { countLost(s, have[s.id]); }); }
    trimQueue();
    if (Q.items.length) pump();
    if (late) onRecState();
  }
  // 번호는 있는데 글로도, 기다리는 녹음(n)으로도, 버린 것으로도 남지 않은 구간을 잃은 것으로 세고, 그 수를 돌려준다. 보관 기간이 지난 수업은 세지 않는다.
  // 녹음 동의가 없는 회원의 것은 일부러 지운 것이다: 따로 적어 두어(sttCut) 다시 동의를 받아도 잃은 것으로 세지 않는다
  function countLost(s, n) {
    if (s.imp || Date.now() - (s.endAt || s.startAt) > AUDIO_KEEP + 86400000) return 0;
    n = L.openSeg(s) - (n || 0); if (!(n > 0)) return 0;
    var ok = recOk(M.member(s.memberId)), k = ok ? 'sttLost' : 'sttCut'; s[k] = (s[k] || 0) + n; M.noteSession(s);
    return ok ? n : 0;
  }
  function dropQueue(sid) {
    Q.items = Q.items.filter(function (x) { if (x.sessionId !== sid) return true; kept(x, false); DB.del('audio', x.id).catch(function () { }); return false; });
    Q.chk = Q.chk.filter(function (x) { if (x.sessionId !== sid) return true; kept(x, false); DB.del('audio', x.id).catch(function () { }); return false; });
    if (Nat) {   // 폰의 녹음기에 남은 소리도 바로 지운다
      var s = M.session(sid); if (s && s.recN && !s.recN.done) { delete s.recN; M.touchSession(s); }
      Nat.drop(sid);
    }
  }
  function waitPending(sid, ms) {
    var until = Date.now() + ms;
    return new Promise(function (res) {
      (function chk() {
        if (!NG.pendingOf(sid) || Date.now() > until || Q.off || Q.hold - Date.now() > 20000) return res();
        setTimeout(chk, 400);
      })();
    });
  }
  // 내용이 있는 글인가. 몇 마디뿐인 글(15글자 미만)이 늦게 온 것은 알리지 않는다.
  function realTx(t) { return (has(L, 'evNorm') ? L.evNorm(plainTx(t)) : plainTx(t).replace(/\s/g, '')).length >= 15; }
  NG.realTx = realTx;
  function onReview(s) { return cur.name === 'review' && cur.id === s.id; }
  // 수업을 끝낸 뒤 늦게 도착한 받아쓰기. 초안이면 표시해 두고 lateWatch 가 마지막 구간까지 온 뒤에 이어서 정리하거나 알린다.
  // 확정한 일지면 내용을 바꾸지 않고 알리기만 한다(s.txLate. 다시 고치기로 열 때까지 남는다).
  function lateTx(s) {
    if (s.imp || ui.orgBusy[s.id]) return;   // 정리하는 중이면 organize 가 끝날 때 표시한다
    if (s.status === 'draft' && s.aiState === 'empty') { organize(s.id); return; }
    var t = ui.lastTx && ui.lastTx.sid === s.id ? ui.lastTx.t : '';
    if (t && !realTx(t)) {
      if (s.aiTx != null) { s.aiTx++; M.touchSession(s); }
      if (onReview(s)) txCard(s);
      lateWatch(s.id); return;
    }
    if (s.status === 'done') {
      var m = M.member(s.memberId);
      if (!s.txLate) toast('확정한 일지' + (m && m.name ? '(' + m.name + ' 회원, ' + U.mdw(s.startAt) + ' 수업)' : '') + '의 녹음이 뒤늦게 글로 바뀌었습니다. 일지를 열고 “일지 다시 고치기”를 누르면 넣을 수 있습니다.', 'warn', 9000);
      s.txLate = (Number(s.txLate) || 0) + 1; M.touchSession(s);
      if (onReview(s)) { aiCard(s); txCard(s); }
      else if ((cur.name === 'home' || cur.name === 'log' || cur.name === 'member') && !sheetOpen && !typing()) render(true);
      lateWatch(s.id); return;
    }
    s.aiLate = true; M.touchSession(s);
    if (onReview(s)) { aiCard(s); txCard(s); }
    lateWatch(s.id);
  }
  // 글로 바뀌기를 기다리는 구간이 남은 수업을 지켜본다: 남은 수가 바뀌면 화면에 보이고, 마지막 구간까지 끝나면 lateDone 을 부른다
  var lateT = {}, lateN = {}, lateRan = {};
  function lateWatch(sid) {
    if (lateT[sid]) return;
    (function chk() {
      delete lateT[sid];
      var s = M.session(sid); if (lockLost || !s || s.imp || s.status === 'live') return;
      var n = NG.pendingOf(sid);
      if (lateN[sid] !== n) { lateN[sid] = n; if (onReview(s)) aiCard(s); }
      if (n) { lateT[sid] = setTimeout(chk, 1000); return; }
      delete lateN[sid]; lateDone(s);
    })();
  }
  // “다시 정리”가 지금 보는 곳의 위에 있는가, 아래에 있는가. 보이고 있으면 빈 글
  function aiSide() { var c = document.querySelector('#ai-st [data-act="reorganize"]') || $('ai-card'), r = c && c.getBoundingClientRect(); return !r ? '' : r.top < 0 ? '위쪽' : r.bottom > window.innerHeight ? '아래쪽' : ''; }
  // 마지막 구간까지 도착했다. 트레이너가 지난 정리 뒤에 손댄 것이 없고, 창도 글 치는 칸도 없으면 한 번만 저절로 다시 정리한다. 아니면 알림과 다시 정리 단추를 둔다.
  function lateDone(s) {
    if (s.status !== 'draft' || !s.aiLate || ui.orgBusy[s.id]) return;
    if (!lateRan[s.id] && lateAuto(s) && !sheetOpen && !typing()) {
      lateRan[s.id] = 1;
      if (onReview(s)) toast('남은 녹음이 모두 글로 바뀌어 이어서 정리합니다.', '', 4000);
      organize(s.id); return;
    }
    if (onReview(s) && !sheetOpen) { var ab = aiSide(); toast('남은 녹음이 모두 글로 바뀌었습니다. ' + (ab ? ab + ' ' : '') + '“다시 정리”를 누르면 새 글까지 넣어 정리합니다.', 'warn', 6000); }
  }
  // 지난 정리 뒤로 트레이너가 확인·아님·고치기를 했는지 견주는 값(s.aiSg). 앱이 스스로 바꾸는 것(규칙 요약·계획)은 넣지 않는다.
  function actSig(s) {
    var ed = s.edited || {}, t = JSON.stringify([(s.entries || []).map(function (e) { return [e.id, e.name, !!e.need, !!e.did, !!e.touched, !!e.fbEd, e.note || '', e.fbEd ? e.fb : 0, (e.sets || []).map(function (x) { return [x.w, x.r, !!x.done]; })]; }),
      Object.keys(s.aiNo || {}).sort(), ((s.ai2 && s.ai2.suspects) || []).length, (s.recap && s.recap.at) || 0, TEXT_F.map(function (f) { return ed[f] ? s[f] || '' : 0; }), ed.next ? s.next : ed.focus ? (s.next || {}).focus : 0]), h = 0;
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
    return h;
  }
  function lateAuto(s) { return !s.reopened && s.aiSg != null && s.aiSg === actSig(s) && recOk(M.member(s.memberId)) && AI.available(); }
  NG.lateAuto = function (s) { return !lateRan[s.id] && lateAuto(s); };
  function onRecState() {
    var b = $('recbar'), s; if (!Rec.isOn()) dimOff();
    camLine();
    if (ui.recSid && !Rec.isOn() && Rec.error() && !ui.finishing) {
      // 끄지 않았는데 녹음이 멈춘 경우(마이크 끊김 등): 알리고, 화면을 다시 열 때 한 번 더 시도하게 둔다
      var ls = M.session(ui.recSid); ui.recSid = null; ui.recWarn = null;
      if (ls && ls.status === 'live') { ui.recTried[ls.id] = false; toast(offNote = Rec.error(), 'warn', 7000); buzz(); offTop = ls.id; }
    }
    if (offNote && Rec.isOn()) { var tr = $('toast-root'); if (tr && tr.textContent === offNote) toast('녹음이 다시 이어집니다.'); offNote = ''; }   // 스스로 다시 켜졌다: “녹음 켜기”를 누르라는 알림을 남기지 않는다
    if (calm('rec', onRecState)) return;
    if (ui.recSid && Rec.isOn()) holes(M.session(ui.recSid));
    if (b && cur.name === 'lesson') { s = M.session(cur.id); if (s) { var ty = typing() ? document.activeElement : null, y0 = ty ? ty.getBoundingClientRect().top : 0; b.innerHTML = V.recBar(s); if ((b = $('heard'))) b.innerHTML = V.heardHtml(s); haltShow(s); if (offTop && (Rec.isOn() || offTop !== s.id)) offTop = ''; if (offTop && topFree()) { offTop = ''; g.scrollTo(0, 0); } if (ty && y0 < g.innerHeight && Math.abs(y0 = ty.getBoundingClientRect().top - y0) > 1) g.scrollBy(0, y0); } }
    if (cur.name === 'home' && (b = $('lesson-now'))) { s = M.live(); if (s) { b.outerHTML = V.lessonCard(s); U.fit($('lesson-now')); } }
    if (cur.name === 'home' && (b = $('q-wait'))) { s = V.queueCard(); if (b.innerHTML !== s) b.innerHTML = s; }
    if (cur.name === 'review') { s = M.session(cur.id); if (s && s.aiState === 'wait') aiCard(s); }
  }
  // 녹음이 멈춰 있으면 수업 화면 전체를 주황으로 바꾼다(app.css 의 .halted). s 가 없으면 끈다. 언제 멈춘 것인지는 V.halted 가 정한다
  var haltOn = false, haltTop = false, haltAt = 0, offTop = '', offNote = '';   // offTop 녹음이 저절로 꺼져 맨 위로 올려야 하는 수업 · offNote 꺼졌다고 띄운 알림
  function haltShow(s) {
    var on = !!s && V.halted(s), m = document.querySelector('meta[name="theme-color"]');
    document.documentElement.classList.toggle('halted', on); document.body.classList.toggle('halted', on);
    if (on !== haltOn) { haltOn = haltTop = on; haltAt = Date.now(); if (m) m.setAttribute('content', on ? '#ff6b00' : '#0a0a0b'); }
    if (haltTop && topFree()) { haltTop = false; g.scrollTo(0, 0); }   // 아래로 내려 운동을 보던 중이어도 멈춘 것이 먼저 보이게
    haltFit();
  }
  // 누를 단추까지 첫 화면에 들게 한다. 머리와 발의 높이는 폰마다 다르므로(글씨 크기, 가려지는 자리) 재어서 알려 주고, 그래도 넘치면 두 걸음으로 줄인다(app.css 의 .tight .tighter)
  function haltFit() {
    var c = document.documentElement.classList, t = document.querySelector('.lesson-top'), f = document.querySelector('.foot'), b = t && t.querySelector('.rec'), fh, y; c.remove('tight', 'tighter');
    if (!b || !f) return;
    if (haltOn) { fh = f.offsetHeight; y = g.pageYOffset || 0; t.style.setProperty('--used', Math.ceil(t.getBoundingClientRect().top + y + fh + 20) + 'px'); }
    U.fit(t);
    ['tight', 'tighter'].forEach(function (k) { if (haltOn && b.getBoundingClientRect().bottom + y > g.innerHeight - fh - 12) { c.add(k); U.fit(t); } });
  }
  g.addEventListener('resize', function () { if (haltOn && !typing()) haltFit(); });
  function topFree() { return !sheetOpen && !typing(); }   // 글을 적는 중이거나 창이 떠 있으면 끝난 뒤에 올린다(updateTimer)
  function haltJust() { return Date.now() - haltAt < 700; }   // 화면이 막 바뀌었다: “이어가기”를 누르려던 손가락이 그 자리에 온 다른 단추를 누르지 않게
  // 녹음하던 앱이 꺼졌다 다시 열렸다: 마지막으로 저장한 구간 뒤부터 at 까지는 녹음이 없다. 공백으로 남겨 검토 화면에도 보이게 한다.
  function foldGap(s, at) {
    if (s.gapLive) s.gapMs = (s.gapMs || 0) + s.gapLive;
    delete s.gapLive;
    if (s.recAt && at > s.recAt) { hole(s, s.recAt, at); s.gapMs = (s.gapMs || 0) + (at - s.recAt); s.recAt = at; }
  }
  // 녹음이 비어 있던 때를 [부터, 까지]로 남긴다: 검토 화면이 몇 시부터 몇 시까지라고 말한다. 잠깐 빈 것은 적지 않고, 겹치거나 이어진 것은 하나로 합친다(같은 것을 여러 번 넣어도 된다)
  function hole(s, from, to) {
    from = Math.round(from); to = Math.round(to);
    var l = (s.holes || []).filter(function (x) { if (x[0] > to + 5000 || x[1] < from - 5000) return true; from = Math.min(from, x[0]); to = Math.max(to, x[1]); return false; });
    if (to - from < 20000) return;
    l.push([from, to]); s.holes = l.sort(function (a, b) { return a[0] - b[0]; }).slice(0, 20);
  }
  function holes(s) { try { if (s && has(Rec, 'holes')) Rec.holes().forEach(function (x) { hole(s, x[0], x[1]); }); } catch (e) { } }
  // 폰이 녹음하던 화면을 통째로 닫으면 녹음기가 적던 일(Rec.log)도 사라져, 왜 끊겼는지 알 길이 없다. 그래서 살아 있던 마지막 때와 그동안 생긴 일을 따로 적어 두었다가(10초마다, 일이 생길 때마다), 다시 열렸을 때 그 수업에 남긴다.
  // 다른 창이 이어받으면 그 창이 읽어 가고, 넘겨준 창은 더 적지 않는다.
  // { s 수업, at 살아 있던 마지막 때, hid 화면이 꺼진 때(켜져 있으면 0), out 화면을 떠난다는 말을 들음, ev 생긴 일, sig 꺼진 화면에서 서버에 보낸 신호 [닿은 수, 닿지 않은 수] }
  var RL = 'ngpt_rl', rl = null, stole = false;
  function rlPut() { if (!rl) return; rl.at = Date.now(); rl.sig = al('dark') || rl.sig; try { g.localStorage.setItem(RL, JSON.stringify(rl)); } catch (e) { } }
  function rlOff() { rl = null; try { g.localStorage.removeItem(RL); } catch (e) { } }
  function rlOn(s) {
    if (rl && rl.s === s.id) return;
    rl = { s: s.id, at: 0, hid: document.visibilityState === 'hidden' ? Date.now() : 0, out: 0, ev: (has(Rec, 'log') && Rec.log()) || [], sig: null }; rlPut();
  }
  if (!Nat && Rec) Rec.onLog = function (k, v) {
    if (!rl) return;
    rl.ev.push({ t: Date.now(), k: k, v: v }); if (rl.ev.length > 120) rl.ev.splice(0, rl.ev.length - 120);
    if (k === 'hidden') rl.hid = Date.now(); else if (k === 'visible') rl.hid = 0;
    rlPut();
  };
  function sigAdd(s, x) { if (x) s.recSig = [0, 1].map(function (i) { return ((s.recSig || [])[i] || 0) + (Number(x[i]) || 0); }); }
  // 앱을 열었을 때: 지난번에 녹음하던 화면이 그대로 사라졌으면 그 수업에 적는다. dark 화면이 보이지 않는 채(꺼졌거나 다른 앱) · out 스스로 떠났다(새로 읽음 등) · took 이 창이 이어받았다. 뒤의 말은 브라우저가 이 화면을 어떻게 열었는지
  function rlBack() {
    var x = null, s, n = ''; try { x = JSON.parse(g.localStorage.getItem(RL) || 'null'); } catch (e) { }
    rlOff(); s = x && x.s ? M.session(x.s) : null; if (!s) return;
    try { n = performance.getEntriesByType('navigation')[0].type; } catch (e) { }
    s.recLog = (s.recLog || []).concat(Array.isArray(x.ev) ? x.ev : [], { t: Number(x.at) || 0, k: 'gone', v: [x.hid ? 'dark' : 'lit', stole ? 'took' : x.out ? 'out' : '', n].filter(Boolean).join(' ') }).slice(-200);
    sigAdd(s, x.sig); if (x.hid && !x.out && !stole) darkSet(0);
    M.touchSession(s);
  }
  async function startRec(s, hand) {
    var m = M.member(s.memberId), sid = s.id;
    if (!m || !m.consent || !m.consent.rec) return false;
    try { await Rec.setPref(micPref()); } catch (e) { }
    var ok = false;
    try {
      ok = !!(await Rec.start(natStart(s, hand, { segSec: Math.max(180, Number(S.set.segSec) || 180), firstSec: 30, onBlob: function (b, info) { return enqueue(sid, b, info).catch(function () { }); }, onState: onRecState, onAlert: recAlert })));
    } catch (e) { ok = false; }
    // 마이크를 여는 사이에 수업을 끝냈거나 취소했으면 녹음하지 않는다
    var now = M.session(sid);
    if (!now || now.status !== 'live') { if (ok) { try { await Rec.stop(); } catch (e2) { } } return false; }
    if (ok) {
      if (Nat && !Rec.isOn()) { onRecState(); return true; }   // 예정 시각이 한참 지난 수업: 새로 켜지 않고 폰에 남은 소리만 받는다(곧 정리된다)
      if (Nat) { s.recN = Object.assign({}, s.recN, Nat.pos()); delete s.recN.done; }   // 폰에 이 수업의 녹음이 있다는 표시이기도 하다(natSeen). 공백은 폰이 적어 둔 시각으로 센다(Rec.gapMs)
      else {
        if (s.rec) foldGap(s, Date.now());   // 켜 둔 채 끊겼던 녹음을 잇는 경우
        s.recAt = Date.now();
      }
      ui.recSid = sid; ui.recWarn = null; s.rec = true; if (Nat) noteMic(s); else { noteRec(s); rlOn(s); }   // 입력 설정도 켤 때 적어 둔다: 끌 때까지 기다리면, 폰이 이 화면을 닫았을 때 남는 것이 없다
      M.touchSession(s);
      if (Nat) M.flush();   // 시작하자마자 화면을 끄기도 한다: 0.5초를 기다리지 않고 바로 저장한다. 저장되지 않으면 다시 열렸을 때 꺼 둔 녹음으로 보고 폰의 녹음을 끈다
      // 오늘 횟수를 이미 다 쓴 날에도 녹음은 한다(이 폰에 두었다가 내일 받아쓴다)
      if (AI.left('stt') <= 0) sttOff();
      al('begin');
    }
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
    if (has(Rec, 'seen') && Rec.seen()) s.micIns = Rec.seen();   // 고른 마이크가 없던 동안 폰이 보여 준 마이크 수: 수신기가 꽂혀 있었는지 나중에 알 수 있다
    if (S.set.micLabel) s.micWant = String(S.set.micLabel).slice(0, 60);
  }
  // 녹음을 끄기 직전에: 어떤 입력을 어떤 설정으로 받았는지 수업에 남긴다(검토 화면의 녹음·받아쓰기 칸에 보인다)
  function noteRec(s) {
    if (!s) return;
    try {
      if (has(Rec, 'inputInfo')) { var ii = Rec.inputInfo(); if (ii) s.recInfo = ii; }
    } catch (e) { }
    noteMic(s);
  }
  // 녹음을 끈다. 아직 켜지는 중이면 켜지 않게 한다(Rec.stop 은 돌고 있지 않을 때 불러도 된다).
  // 입력 설정은 끄기 전에, 공백과 기록은 마지막 구간까지 다 들어간 뒤에 남긴다. s 를 주지 않으면 아무것도 남기지 않는다.
  // keep: 마이크는 닫지 않고 이만큼 더 열어 둔다(아래 holdMs)
  async function stopRec(s, keep) {
    var was = rl; rlPut(); al('end');   // 신호의 수는 알림을 끝내기 전에 읽는다
    var on = Rec.isOn(); if (on) noteRec(s);
    if (Nat && s && s.rec && Nat.has(s.id)) on = true;   // 폰의 녹음기가 먼저 꺼져 있어도 남은 소리와 공백은 이 수업의 것이다
    try { await Rec.stop(s, keep); } catch (e) { }
    ui.held = holding();   // 곧 그릴 카드의 말과 같게 둔다(holdTick)
    if (rl === was) rlOff();
    if (!on || !s) return;
    try {
      if (has(Rec, 'gapMs')) s.gapMs = (s.gapMs || 0) + (Number(Rec.gapMs()) || 0);
      holes(s); delete s.gapLive; delete s.recAt;
      if (has(Rec, 'log')) s.recLog = (s.recLog || []).concat((was && was.ev) || Rec.log() || []).slice(-200);
      if (was) sigAdd(s, was.sig);
    } catch (e) { }
  }
  // 녹음 중 생긴 일을 알린다. 폰을 멀리 두고 무선 마이크로 수업하므로 소리·진동도 같이 낸다.
  // 녹음 줄에 계속 떠 있는 경고(ui.recWarn): dead 소리 없음 · needtap 눌러서 이어가기 · nospeech 말소리 없음 · clip 소리 깨짐
  var REC_WARN = {
    dead: '소리가 들어오지 않습니다. 송신기 전원, 음소거, 수신기를 확인하세요.',
    needtap: '녹음이 멈췄습니다.',
    nospeech: '2분 넘게 말소리가 잡히지 않습니다.',
    clip: '소리가 너무 커서 깨집니다. 마이크를 조금 떼세요.'
  };
  var needT = null;
  function needTapLoop() {
    if (needT) return;
    needT = setInterval(function () {
      var still = !!(ui.recWarn && ui.recWarn.kind === 'needtap' && Rec.isOn() && (!has(Rec, 'needTap') || Rec.needTap()));
      if (!still) { clearInterval(needT); needT = null; if (ui.recWarn && ui.recWarn.kind === 'needtap') { ui.recWarn = null; onRecState(); } return; }
      buzz(); if (!told('needtap') && !cardSeen()) toast(recNote = tapMsg(), 'warn', 9000);   // 오늘 화면에서는 수업 칸이 말한다
    }, 20000);
  }
  function tapMsg() { return '녹음이 멈췄습니다. ' + ($('recbar') && !sheetOpen ? '화면 맨 위에서' : '수업 화면에서') + ' 이어가세요.'; }   // 수업 화면에서 글을 적는 중이면 녹음 칸은 그 화면의 위에 있다
  // 녹음 칸의 머리(“녹음 중”과 그 밑의 경고)가 지금 보이는가. 아래로 내려 보던 중이면 칸이 있어도 보이지 않는다
  function barSeen() { var b = document.querySelector('#recbar .rec'), f = document.querySelector('.foot'), r = b && b.getBoundingClientRect(); return !!r && !sheetOpen && r.top > 0 && r.top < (f ? f.getBoundingClientRect().top : g.innerHeight) - 80; }
  // 지금 보이는 녹음 칸이 이 경고를 스스로 말하는가. 카메라 창의 녹음 줄(#cam-rec)은 멈춘 것만 말한다
  function told(kind) { return sheetOpen === 'cam' ? !!$('cam-rec') && /^(needtap|dead|lost)$/.test(kind) : barSeen(); }
  function cardSeen() { var b = document.querySelector('#lesson-now .lc-w'), r = b && b.getBoundingClientRect(); return !!r && !sheetOpen && r.top > 40 && r.bottom < g.innerHeight - 70; }   // 오늘 화면 수업 칸의 “녹음이 멈췄습니다”가 지금 보이는가
  function recAlert(kind) {
    var msg = '', alarm = true, rs = ui.recSid ? M.session(ui.recSid) : null;
    if (kind === 'fell' || kind === 'other' || kind === 'changed' || kind === 'micback' || kind === 'extmic') { if (rs) { noteMic(rs); M.touchSession(rs); } if (sheetOpen === 'mic') micList(); }
    if (kind === 'empty' || kind === 'meter' || kind === 'dead' || kind === 'needtap' || kind === 'firstempty' || kind === 'lostseg') { if (rs) { rs.recIssue = (rs.recIssue || 0) + 1; M.touchSession(rs); } }
    if (REC_WARN[kind]) {
      ui.recWarn = { kind: kind, at: Date.now(), msg: REC_WARN[kind] };
      alarm = kind === 'dead' || kind === 'needtap';
      // 녹음 줄이 보이지 않는 화면이면 알림 줄로도 띄운다
      if (kind === 'needtap') onRecState();   // 맨 위로 올릴 수 있으면 먼저 올린다(haltShow)
      if (!$('recbar') || ((sheetOpen || alarm) && !told(kind))) msg = kind === 'needtap' ? tapMsg() : REC_WARN[kind];
      if (kind === 'needtap') needTapLoop();
    }
    else if (kind === 'speech' || kind === 'micback' || kind === 'back') {   // back: 설치형 앱에서 끊겼던 녹음이 이어졌다
      alarm = false; if (kind === 'back') msg = '녹음이 다시 이어집니다.';
      if (kind === 'micback') msg = ui.recWarn || !S.set.micLabel ? '녹음이 다시 이어집니다.' : '고른 마이크로 다시 녹음합니다.';
      ui.recWarn = null;
    }
    else if (kind === 'extmic') { msg = '무선 마이크로 바꿨습니다: ' + (Rec.label() || '이름 없는 마이크'); alarm = false; }
    else if (kind === 'lostseg') msg = '녹음이 잠시 끊겨 마이크를 다시 잡았습니다.';
    else if (kind === 'firstempty') msg = '알아들은 말이 없습니다. 마이크 위치를 확인하세요.';
    else if (kind === 'fell') { if (!told(kind)) msg = '폰 마이크로 녹음합니다. 수신기를 확인하세요.'; }   // 녹음 칸이 보이면 그 경고가 같은 말을 한다
    else if (kind === 'other') msg = '고른 마이크(' + (S.set.micLabel || '무선 마이크') + ')를 찾지 못해 꽂혀 있는 다른 마이크(' + (Rec.label() || '이름 없음') + ')로 녹음합니다.';
    else if (kind === 'changed') msg = '녹음 입력이 바뀌었습니다: ' + (Rec.label() || '폰 마이크');
    else if (kind === 'silent') msg = '3분 넘게 소리가 없습니다. 마이크 전원과 음소거를 확인하세요.';
    else if (kind === 'empty') msg = '받아쓴 글이 거의 비었습니다. 막대가 움직이지 않으면 녹음을 껐다 켜세요.';
    else if (kind === 'meter') msg = '화면을 한 번 눌러 주세요. 막대가 움직이지 않으면 녹음을 껐다 켜세요.';
    else if (kind === 'lost' && Nat) { onRecState(); if (!told(kind)) msg = Nat.cutText(); }   // 맨 위로 올릴 수 있으면 먼저 올린다. 수업 화면이면 그 화면이 까닭을 말한다
    else if (kind !== 'lost') alarm = false;   // 'lost'는 녹음 상태 줄이 알림 글을 띄운다
    if (msg) { toast(msg, alarm ? 'warn' : '', alarm ? 9000 : 3500); recNote = ui.recWarn && ui.recWarn.kind === kind ? msg : ''; recKind = kind; }
    if (alarm) buzz();
    onRecState();
  }
  // 알림 줄로 띄운 녹음 경고는 풀리거나, 같은 말을 하는 녹음 칸이 보이면 거둔다: 이어진 뒤에도 “멈췄습니다”가 떠 있지 않게
  var recNote = '', recKind = '';
  function noteTick() {
    var r = $('toast-root'), s = recNote && ui.recSid ? M.session(ui.recSid) : null;
    if (!recNote || (((ui.recWarn && ui.recWarn.kind === recKind) || (s && V.halted(s))) && !told(recKind))) return;   // 다른 경고로 바뀌었으면 옛 알림은 거둔다
    if (r && r.textContent === recNote) r.innerHTML = '';
    recNote = '';
  }
  // 수업 중: 지금까지 받아쓴 글 전체
  A.txSheet = function () {
    var s = curSession() || M.live(); if (!s) return;
    var segs = (s.tx || []).filter(function (x) { return x && String(x.t || '').trim(); }).slice().sort(function (a, b) { return (a.q || 0) - (b.q || 0); });
    var pend = NG.pendingOf(s.id), body = segs.length ? segs.map(function (x, i) {
      var min = x.at != null && isFinite(x.at) ? Math.max(0, Math.round(Number(x.at) / 60000)) : null;
      return '<div class="tx-seg"><span class="tx-h">' + (x.q || i + 1) + '번째 구간' + (min != null ? ' · ' + (min ? '수업 ' + min + '분부터' : '수업 시작부터') : '') + '</span><p>' + esc(String(x.t).trim()) + '</p></div>';
    }).join('') : '<p class="empty">아직 받아쓴 글이 없습니다.</p>';
    openSheet('tx', '받아쓴 글', '<p class="hint">받아쓴 구간 ' + segs.length + '개' + (pend ? ' · 받아쓰기를 기다리는 구간 ' + pend + '개' : '') + '</p><div class="tx">' + body + '</div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button>', { full: true });
  };
  // 녹음은 이어지고 있지만 고른 마이크를 찾지 못해 폰 마이크로 받고 있는가(멈춘 것을 먼저 알려야 할 때는 아니다)
  function micOff() { return Rec.isOn() && Rec.fellBack() && !(ui.recWarn && (ui.recWarn.kind === 'dead' || ui.recWarn.kind === 'needtap')) && !(has(Rec, 'needTap') && Rec.needTap()); }
  NG.micOff = micOff;
  // 녹음 줄의 경고를 눌렀을 때: 누른 그 순간에 마이크를 다시 잡는다(아이폰은 손으로 누른 때에만 마이크를 다시 열 수 있다)
  A.recHeal = function () {
    var c = Nat ? Nat.cutCode() : ''; if (c === 'perm' || c === 'bat') return Nat.settings(c === 'bat' ? 'bat' : 'app');   // 마이크 사용이 꺼졌거나 배터리 사용이 제한됐다: 폰 설정에서만 바꿀 수 있다
    if (micOff()) {   // 녹음은 이어지고 있는데 고른 마이크가 아니다: 처음부터 다시 잡으며 그 마이크를 찾는다
      Rec.reset(); toast('고른 마이크를 다시 찾는 중입니다.');
      setTimeout(function () { if (micOff()) toast('고른 마이크를 찾지 못했습니다. 수신기를 다시 꽂고 눌러 주세요.', 'warn', 7000); onRecState(); }, 3500);
      return;
    }
    try { if (has(Rec, 'heal')) Rec.heal(true); } catch (e) { }
    toast('녹음을 다시 이어가는 중입니다.');
    setTimeout(onRecState, 800);
  };
  // 다음 받아쓰기까지 남은 시간과, 마지막으로 받아쓴 지 얼마나 됐는지를 1초마다 바꾼다(화면 전체를 다시 그리지 않는다)
  function mmss(ms) { ms = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(ms / 60), x = ms % 60; return (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  NG.mmss = mmss;
  // 떠 있는 경고가 풀렸는지 본다(소리가 다시 들어옴, 깨짐이 멈춤, 녹음이 이어짐)
  function warnTick(now) {
    var w = ui.recWarn; if (!w) return;
    var clear = false, age = now - w.at;
    try {
      var li = has(Rec, 'levelInfo') ? Rec.levelInfo() : null;
      if (!Rec.isOn()) clear = true;
      else if (w.kind === 'needtap') clear = has(Rec, 'needTap') && !Rec.needTap() && age > 2000;
      else if (w.kind === 'clip') clear = li ? (!li.clip && age > 8000) : age > 15000;
      else if (w.kind === 'dead') {   // 꺼 둔 화면이나 막 돌아온 때처럼 잴 수 없는 동안은 소리가 돌아온 것이 아니다. 보이는 화면에서 15초 넘게 재지 못하면 모르는 것이니 거둔다
        w.un = li && li.db == null && document.visibilityState !== 'hidden' ? (w.un || 0) + 1 : 0; clear = !!li && !li.dead && age > 3000 && (li.db != null || w.un > 15);
      }
      else if (w.kind === 'nospeech') clear = !!li && !!li.speech;
    } catch (e) { }
    if (clear) { ui.recWarn = null; onRecState(); }
  }
  function recTick() {
    var now = Date.now();
    warnTick(now); noteTick();
    if (!Rec.isOn()) return;
    if (rl && now - rl.at >= 10000) rlPut();
    var n = $('rec-next'), sg = has(Rec, 'segment') ? Rec.segment() : null;
    if (n && sg) n.textContent = mmss(sg.at + sg.len - now);
    var la = $('rec-last'), rs = ui.recSid ? M.session(ui.recSid) : null;
    if (la && rs && rs.sttAt) la.textContent = mmss(now - rs.sttAt) + ' 전';
  }
  try { setInterval(recTick, 1000); } catch (e) { }
  // 소리 크기 막대(녹음 줄, 마이크 창, 말로 정리 창)
  function meterTick() {
    var rp = ui.recapS;
    if (rp && rp.phase === 'rec') {
      var el = $('recap-el'), dt = Date.now() - rp.at;
      if (el) el.textContent = mmss(dt) + ' / 02:00';
      if (dt > 1500 && !clipOn()) recapStop(rp);   // 최대 길이에 닿아 녹음이 저절로 멈췄다
    }
    var cp = ui.cmp;
    if (cp && cp.phase === 'rec') {
      var ce = $('cmp-el'), cd = Date.now() - cp.at;
      if (ce) ce.textContent = mmss(cd) + ' / ' + mmss(cmpMax(cp));
      if (cd > 1500 && !clipOn()) cmpStop(cp, true);
    }
    var a = $('rec-lv'), b = $('mic-lv'), d = $('recap-lv'), f = $('cmp-lv'), k = $('dim-lv'); if (!a && !b && !d && !f && !k) return;
    var v = Rec.level(), w = v == null ? 0 : Math.min(100, Math.round(v * 100));
    if (a) { a.style.width = w + '%'; if (!dimEl) waveTick(a, w / 100); }
    if (b) b.style.width = w + '%';
    if (d) d.style.width = w + '%';
    if (f) f.style.width = w + '%';
    if (k) k.style.width = w + '%';
  }
  // 녹음 칸의 파형(V.recBar): 지금 크기를 오른쪽 끝에 세우고 한 칸씩 왼쪽으로 민다
  var waveAt = 0;
  function waveTick(a, v) {
    var l = a.parentNode.children, n = l.length - 1, now = Date.now(), w = ui.wave = (now - waveAt > 2000 ? [] : ui.wave).concat(v).slice(-V.WAVE), i; waveAt = now;   // 다른 화면에 있던 사이의 소리를 이어 붙이지 않는다
    for (i = 1; i <= n; i++) l[i].style.transform = V.waveCss(w[w.length - 1 - n + i]);
  }
  // 수업 중에 화면을 다시 열었을 때: 켜 두었던 녹음을 한 번 다시 시도
  function resumeRec(s) {
    if (s.status !== 'live' || !s.rec || Rec.isOn() || ui.finishing || ui.recTried[s.id] || sheetOpen === 'recfail') return;
    // 끝내는 것을 잊은 지난 수업을 열었다고 녹음을 켜지 않는다. 폰에 이 수업의 녹음이 있으면 켜지는 않고 이어 붙기만 한다(natStart 의 over): 언제 끝났는지 그 소리로 안다
    if (Date.now() - M.plannedEnd(s) > 3600000 && !(Nat && (Nat.booting() || Nat.has(s.id)))) return;
    ui.recTried[s.id] = true;
    startRec(s).then(function (ok) { if (!ok) { onRecState(); recFailSheet(s); } });
  }
  A.recToggle = async function (el) {
    var s = curSession(), v = el && el.getAttribute ? el.getAttribute('data-v') : '', on = Rec.isOn(); if (!s || s.status !== 'live' || ui.finishing) return;
    if (v === 'on' && on) { onRecState(); return; }   // 누르는 사이에 저절로 이어졌다: “녹음 켜기”를 누른 것이 녹음을 끄지 않게, 뒤집지 않고 단추에 적힌 대로 한다
    if (v === 'off' && haltJust()) return;
    if (v ? v === 'off' : on) { await stopRec(s); ui.recSid = null; ui.recWarn = null; s.rec = false; M.touchSession(s); onRecState(); toast('녹음을 껐습니다.'); }
    else {
      ui.recTried[s.id] = true;
      if (Nat && s.autoEnd !== false && Date.now() > M.plannedEnd(s)) autoExtend(s, Date.now(), true);   // 예정 시각이 지났는데 일부러 켠다: 수업이 아직 이어지는 것이다
      if (await startRec(s, true)) recSaid(); else recFailSheet(s);
    }
  };
  function recSaid() { if (Rec.isOn()) toast('녹음을 시작했습니다.'); }   // 설치형 앱: 예정 시각이 한참 지난 수업이면 새로 켜지 않고 곧 정리한다

  // ---------- 설치형 앱(폰의 녹음기) ----------
  // 폰이 스스로 녹음을 끄는 때: 예정 종료 20분 뒤. 자동 종료를 끈 수업은 시작 125분 뒤까지 둔다(예정이 그보다 길면 예정 종료 20분 뒤). 그때도 지난 수업에서 다시 켰으면 20~30분 더
  function natPlan(s) {
    var end = M.plannedEnd(s), till = end + 20 * 60000, now = Date.now();
    if (s.autoEnd === false) till = Math.max(till, s.startAt + 125 * 60000);
    return { startAt: s.startAt, endAt: end, until: till > now ? till : Math.ceil((now + 20 * 60000) / 600000) * 600000, late: till <= now };
  }
  // 연장했거나 저절로 늘어난 시각을 폰에도 알린다(그대로면 보내지 않는다). 폰이 스스로 끌 때가 됐으면 보고 있는 화면에서만 뒤로 미룬다: 꺼진 화면이나 답이 없는 물음 뒤에서 녹음이 끝없이 이어지지 않게
  function natTell(s) { var p = natPlan(s); if (!p.late || !(document.hidden || (ui.auto && ui.auto.ask))) Nat.plan(p); }
  // 녹음 켜기에 더 넘기는 것. cont: 켜 둔 녹음을 잇는다 · over: 예정 시각이 지나 곧 정리될 수업이거나 끝내는 것을 잊은 수업이다(꺼져 있으면 켜지 않는다) · hand: “녹음 켜기”를 눌렀다
  function natStart(s, hand, o) {
    if (!Nat) return o;
    var p = natPlan(s); o.rid = s.id; o.startAt = p.startAt; o.endAt = p.endAt; o.until = p.until;
    o.cont = !!s.rec; o.over = o.cont && !hand && Date.now() > p.endAt + (s.autoEnd !== false ? 60000 : 3600000);
    return o;
  }
  // 폰에 남아 있는 녹음 하나를 어떻게 할지 알려 준다. undefined 아직 모른다 · null 지운다(없는 수업, 동의를 철회한 회원) · 0 그 수업을 모르지만 지우지 않는다(폰이 자료를 지운 지 얼마 안 됐다)
  // end: 이때까지의 소리만 받아쓴다(예정 종료 1분 뒤. 자동 종료를 끈 수업은 끝이 없다. recMore: 그 뒤에 다른 사람의 말일 수 있는 소리가 있어 거기서 자른다) · room: 보관 상한이 차 가면 소리를 폰에 두고 기다린다
  // plan: 화면에 보이는 예정 종료 · base: 그 가운데 앱이 저절로 늘린 시간을 뺀 것 · soft: 저절로 늘린 때
  function natJob(rid) {
    var s = M.session(rid), live, b = 0; if (!S.ready || lockLost || (!s && DB.memOnly)) return undefined;
    if (!s && kp && kp.unsure(rid)) return 0;
    if (!s || s.imp || !recOk(M.member(s.memberId))) return null;
    live = s.status === 'live' && !s.endAt;
    Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []).forEach(function (x) { b += bsize(x); });
    return { live: live, want: s.rec !== false, pos: s.recN || null, end: live && s.autoEnd === false ? 0 : !live && s.recMore ? s.recMore : (live ? M.plannedEnd(s) : s.endAt || M.plannedEnd(s)) + 60000,
      plan: live && s.autoEnd !== false ? M.plannedEnd(s) : 0, base: natBase(s), soft: s.softMin && s.softAt || 0, segSec: Math.max(180, Number(S.set.segSec) || 180), firstSec: 30, room: b < 0.8 * (DB.full ? AUDIO_MAX : Q.max || AUDIO_MAX), keep: !!DB.memOnly };
  }
  // 웹에서 고른 마이크 번호는 이 앱의 것과 다르다(백업으로 넘어온 설정). '자동'으로 되돌린다: 꽂혀 있는 무선 마이크를 먼저 쓴다
  function natMic() { if (S.set.micId && !/^n:/.test(S.set.micId)) { S.set.micId = S.set.micLabel = ''; M.saveSet(); } }
  function natHost() {
    if (Nat) natMic();
    if (Nat) Nat.host({ job: natJob, put: enqueue, tick: tick,
      lose: function (rid, i) { var s = M.session(rid); if (!s) return; natOff(s, i); s.sttLost = (s.sttLost || 0) + 1; M.touchSession(s); onRecState(); },   // 폰에서 끝내 받지 못한 구간
      gap: function (rid, ms) { var s = M.session(rid); if (!s) return; s.gapMs = (s.gapMs || 0) + ms; M.touchSession(s); onRecState(); },
      seen: natSeen,
      done: function (rid) { var s = M.session(rid); if (natRest(s)) { s.recN.done = 1; M.touchSession(s); } autoSweep(); onRecState(); } }).then(autoSweep);
    if (Nat) { kpRoom(); setInterval(function () { kpTick(); if (Date.now() - kpFree > 300000) kpRoom(); }, 30000); }
  }
  // 앱을 켰을 때 폰에 있는 녹음들(l). 받다 만 녹음이 거기 없으면 폰이 지운 것이다(3일이 지났다): 받아쓰지 못한 구간으로 센다. 어디까지 받았는지는 그대로 둔다
  function natSeen(l) {
    S.sessions.forEach(function (s) {
      var n = s.recN, now = Date.now(), end; if (!n || n.done || s.far || l[s.id]) return;
      end = s.endAt || M.plannedEnd(s); if (!n.end && now < end) return;   // 아직 하는 수업이고 받은 소리도 없다: 막 켜서 폰에도 아직 소리가 없는 것이다
      n.done = 1;
      if (s.rec !== false && Math.min(now, end) - (n.end || s.startAt) > 10000) s.sttLost = (s.sttLost || 0) + 1;
      M.noteSession(s);   // 앱이 센 것이다: 다른 폰이 나중에 고친 내용보다 새것으로 보이지 않게
    });
    autoSweep();
  }
  // 마이크 사용이 꺼져 있다. 폰 설정에서 켜고 돌아오면 저절로 다시 켠다(natBack)
  function natPerm() {
    openSheet('recfail', 'PT 앱의 마이크 사용이 꺼져 있습니다', '<div class="gate"><p class="sub">폰 설정에서 이 앱의 마이크를 켠 뒤 돌아오세요.</p>' +
      '<p class="hint">녹음 없이 하면 받아쓴 글이 남지 않습니다.</p><div class="btn-col"><button class="btn primary" data-act="natSet" data-v="app">폰 설정 열기</button>' +
      '<button class="btn tonal" data-act="recRetry">다시 시도</button><button class="btn ghost" data-act="recSkip">녹음 없이 진행</button></div></div>', '', { lock: true });
    buzz();
  }
  A.natSet = function (el) { var v = el.getAttribute('data-v'); return Nat && (v === 'ask' ? Nat.ask('notif').then(natCard) : Nat.settings(v)); };
  // 설정 화면의 설치형 앱 줄: 화면에 들어올 때와 폰 설정에서 돌아올 때 폰에 다시 묻는다
  function natCard(n) {
    n = n > 0 ? n : 0;
    if (Nat) Nat.info().then(function (x) {
      var c = $('nat-card'); ui.nat = x; if (!c || cur.name !== 'settings') return;
      c.outerHTML = V.natCard(x); clearTimeout(ui.natT);
      if (x.watch === undefined && n < 5) ui.natT = setTimeout(function () { natCard(n + 1); }, 3500);   // 폰이 워치가 있는지 아직 모른다: 몇 번 더 묻는다
    }, function () { });
  }
  // 앱으로 돌아왔다
  function natBack() {
    if (!Nat) return;
    kpRoom();
    if (cur.name === 'settings') natCard();
    if (sheetOpen === 'recfail' && Nat.errCode() === 'perm') Nat.info().then(function (x) { if (x.mic === 'ok' && sheetOpen === 'recfail') return A.recRetry(); }, function () { });
  }

  // ---------- 설치형 앱: 자료의 사본 ----------
  // 폰이 이 앱의 웹 저장소를 지웠을 때 되살릴 사본(keep.js). 여기서는 언제 볼지와 화면만 맡는다. 웹에서는 kp 가 없다
  var kp = null, kpFree = 0;
  async function kpOpen() {
    if (!Nat || !NG.Keep) return;
    kp = NG.Keep.make({ phone: Nat, db: DB, ls: g.localStorage, uid: function () { return U.uid('k'); }, mem: M.current, set: function () { return S.set; }, load: function () { return M.load(true); },
      can: function () { return S.ready && !lockLost && !DB.memOnly && !DB.frozen; }, live: function () { return !!M.live(); }, say: kpSay, lost: kpLost, show: natHome });
    DB.onData = kp.note; await kp.open();
  }
  // 저장소가 지워졌는데 사본을 읽지 못했으면 false(빈 자료로 시작하지 않는다)
  async function kpBoot() { if (kp && DB.memOnly) { kp = DB.onData = null; } return !kp || kp.boot(); }
  function kpTick() { if (!kp) return Promise.resolve(); kp.watch(); return kp.tick(); }
  // 되살리는 동안의 화면. 많으면 오래 걸린다. 도중에 꺼져도 다음에 켤 때 이어서 넣는다
  function kpSay(n, all) {
    var el = $('kp-n'), t = all ? '모두 ' + all.toLocaleString() + '건 가운데 ' + n.toLocaleString() + '건을 넣었습니다.' : '폰 안에 따로 둔 사본을 읽고 있습니다.';
    if (el) { el.textContent = t; return; }
    document.body.className = 'no-tabs';
    $('app').innerHTML = '<main class="page boot"><p class="brand-en">NATIONAL GYM</p><p>자료를 되살리는 중입니다. 앱을 닫지 마세요.</p><p class="sub" id="kp-n">' + t + '</p></main>';
  }
  // 저장소에만 있다가 함께 지워진 것: 받아쓰기를 기다리던 녹음, 올리지 못한 사진. 되돌릴 수 없으면 잃은 것으로 센다. how 는 keep.js 의 lost
  // 'open' 이면 이 창이 들고 있는 녹음은 다시 넣는다. 'late'(저장되지 않은 채 꺼졌다)이면 녹음은 세지 않는다: 저장하지 못한 구간은 폰의 녹음기에 그대로 있어 다시 받는다
  async function kpLost(how) {
    var seg = 0, ph = 0, have = {}, l, i, it, b;
    if (how === 'open') {
      l = Q.items.concat(Q.chk, Q.cur ? [Q.cur] : []);
      for (i = 0; i < l.length; i++) {
        it = l[i];
        // 저장소에서 꺼낸 소리는 저장소와 함께 없어졌을 수 있다: 읽히는 것만 새로 담는다
        try { b = await new Response(it.blob).arrayBuffer(); if (!b.byteLength || b.byteLength !== it.blob.size) throw new Error('빈 파일'); if (queued(it)) { it.blob = new Blob([b], { type: it.blob.type }); keepAudio(it); } }
        catch (e) {
          if (it === Q.cur || !queued(it)) continue;
          [Q.items, Q.chk].forEach(function (q) { var k = q.indexOf(it); if (k >= 0) q.splice(k, 1); }); if (!it.kept) seg++; vanish(it);
        }
      }
    } else if (how === 'gone') {
      (await DB.all('audio')).forEach(function (r) { have[r.sessionId] = (have[r.sessionId] || 0) + 1; });
      S.sessions.forEach(function (s) { seg += countLost(s, have[s.id]); });
    }
    l = has(NG.Media, 'pendingKeys') ? await NG.Media.pendingKeys() : null;
    if (l) S.sessions.forEach(function (s) {
      var n = 0; L.boxes(s).forEach(function (e) { e.media.forEach(function (x) { if (x && x.k && !x.up && !x.bad && !x.far && l.indexOf(x.k) < 0) { x.bad = 1; n++; } }); });
      if (n) { ph += n; M.noteSession(s); }
    });
    if (seg) onRecState();
    return { seg: seg, ph: ph };
  }
  // 폰의 빈 공간: 모자라면 첫 화면에 알린다(V.natHome)
  function kpRoom() {
    kpFree = Date.now();
    if (Nat) Nat.info(true).then(function (x) { var b = ui.nat && ui.nat.bat; ui.nat = x; natHome(); if (x.bat !== b) onRecState(); }, function () { });
  }
  function natHome() { var el = $('nat-home'), h; if (!el || cur.name !== 'home') return; h = V.natHome(); if (h !== el.outerHTML) el.outerHTML = h; }
  NG.kept = function () { return { was: kp ? kp.was() : null, at: kp ? kp.at() : 0, stale: !!kp && kp.stale() }; };
  A.keptOk = function (el) { if (kp) kp.seen(el.getAttribute('data-v') === 'late'); natHome(); };
  // 사본을 읽지 못했는데 그대로 시작한다: 빈 자료가 이 폰의 자료가 되고 사본은 지운다. 그 사이에 읽을 수 있게 됐으면 지우지 않고 되살린다
  A.keptSkip = function () { var late = kp.why() === 'late'; confirmSheet(late ? '마지막 내용 없이 시작' : '사본 없이 시작', late ? '저장되어 있는 회원과 수업으로 시작하고, 폰 안에 따로 둔 사본은 지웁니다. 최근에 적은 내용이 없을 수 있습니다. 지운 사본은 되돌릴 수 없습니다.' : '폰 안에 따로 둔 사본을 지우고 빈 자료로 시작합니다. 지운 사본은 되돌릴 수 없습니다. 내보내 둔 백업 파일이 있으면 시작한 뒤 설정에서 가져오세요.', '사본을 지우고 시작', async function () { try { await kp.skip(); } catch (e) { } location.reload(); }, true); };

  // ---------- 타이머·자동 종료 ----------
  function updateTimer(s) {
    var el = $('tm-el'); if (!el) return;
    var sec = (Date.now() - s.startAt) / 1000, tot = ((s.planMin || 50) + (s.extraMin || 0)) * 60, left = tot - sec;
    var was = el.textContent.length; el.textContent = U.clock(sec);
    if (was !== el.textContent.length) U.fit($('timer-card'));   // 100분부터는 한 자리가 더 있다
    var lf = $('tm-left'), lk = $('tm-left-k'); if (lf) lf.textContent = U.clock(Math.abs(left)); if (lk) lk.textContent = left < 0 ? '초과' : '남은';
    var bar = $('tm-bar'); if (bar) bar.style.width = Math.min(100, sec / tot * 100).toFixed(1) + '%';
    var card = $('timer-card'); if (card) card.classList.toggle('over', left < 0);
    var wh = $('wake-hint');
    if (haltOn !== V.halted(s) || ((haltTop || offTop) && topFree()) || (wh && wh.hidden === !!ui.noWake)) onRecState();   // 녹음이 멈추거나 이어진 것을 따로 알려 오지 않았어도 1초 안에 화면을 맞춘다
  }
  // 화면 어둡게: 폰의 화면을 끄면 녹음이 끊길 수 있어, 끄는 대신 까맣게 덮어 둔다. 화면은 켜져 있으니 녹음이 이어지고, 앱의 단추가 잘못 눌리지도 않는다(사파리의 단추까지 막지는 못한다). 한 번 누르면 단추가 나오고 그 단추를 눌러야 걷힌다.
  // 창이 뜨거나, 녹음이 멈추거나, 폰을 껐다 켜거나, 다른 화면으로 가면 저절로 걷힌다
  var dimEl = null, dimT = null, dimAt = 0;
  function dimOff() { if (!dimEl) return; clearTimeout(dimT); dimEl.remove(); dimEl = null; document.body.classList.remove('dimmed'); }
  function dimTick() {
    if (!dimEl) return;
    var s = ui.recSid ? M.session(ui.recSid) : null; if (!s) { dimOff(); return; }
    var sec = (Date.now() - s.startAt) / 1000, left = ((s.planMin || 50) + (s.extraMin || 0)) * 60 - sec, n = Math.floor(sec / 60);
    var dt = $('dim-t'), was = dt.textContent.length; dt.textContent = U.clock(sec); if (was !== dt.textContent.length) U.fit(dimEl); $('dim-l').textContent = left >= 0 ? '남은 시간 ' + U.clock(left) : '예정 시간 초과 ' + U.clock(-left);
    var w = NG.storeBad() ? { msg: '폰에 저장하지 못하고 있습니다.' } : ui.recWarn, d = $('dim-s'), t = w ? w.msg : '녹음 중'; if (d.textContent !== t) d.innerHTML = (w ? '' : '<i class="dot"></i>') + esc(t);
    d.classList.toggle('bad', !!w);
    $('dim-in').style.transform = 'translate(' + (n * 7 % 25 - 12) + 'px,' + (n * 11 % 41 - 20) + 'px)';   // 글자가 한자리에 오래 머물지 않게
  }
  A.dimOn = function () {
    if (dimEl || !Rec.isOn() || haltJust()) return;
    dimEl = document.createElement('div'); dimEl.id = 'dim';
    dimEl.setAttribute('data-act', 'dimTap'); dimEl.setAttribute('role', 'dialog'); dimEl.setAttribute('aria-modal', 'true'); dimEl.setAttribute('aria-label', '화면 어둡게');
    dimEl.innerHTML = '<div id="dim-in"><b class="fit" id="dim-t"></b><span id="dim-l"></span><span class="dim-s" id="dim-s"></span><span class="lv"><i id="dim-lv"></i></span></div>' +
      '<div id="dim-ask"><p><b>화면을 끄지 말고 이대로 두세요.</b> <span>화면을 누르면 이 버튼이 나옵니다.</span></p><button class="btn ghost" data-act="dimOff">화면 켜기</button></div>';
    dimEl.addEventListener('touchmove', function (ev) { ev.preventDefault(); }, { passive: false });
    document.body.appendChild(dimEl); document.body.classList.add('dimmed'); dimTick(); A.dimTap();
  };
  A.dimTap = function () {
    if (!dimEl) return;
    if (!dimEl.classList.contains('ask')) { dimEl.classList.add('ask'); dimAt = Date.now(); }
    clearTimeout(dimT); dimT = setTimeout(function () { if (dimEl) dimEl.classList.remove('ask'); }, 5000);
  };
  A.dimOff = function () { if (Date.now() - dimAt > 400) dimOff(); };   // 잇따라 두 번 눌린 것은 단추를 보고 누른 것이 아니다
  var wake = null;
  function syncWake(want) {
    if (Nat) { Nat.awake(!!want && document.visibilityState === 'visible'); return; }
    if (!want) { if (wake) { try { wake.release(); } catch (e) { } wake = null; } return; }
    if (wake || ui.wakeBusy || document.visibilityState !== 'visible') return;
    if (ui.wakeBad) ui.noWake = true;   // 아이폰 홈 화면 앱은 iOS 18.4 전까지 화면 꺼짐 방지가 듣지 않는다
    if (!g.navigator || !navigator.wakeLock) { ui.noWake = true; return; }
    if (ui.wakeFail && Date.now() - ui.wakeFail < 30000) return;
    ui.wakeBusy = true;
    navigator.wakeLock.request('screen').then(function (w) {
      wake = w; ui.wakeBusy = false; ui.noWake = !!ui.wakeBad;
      w.addEventListener('release', function () { if (wake === w) wake = null; });
    }, function () { ui.wakeBusy = false; ui.wakeFail = Date.now(); ui.noWake = true; });
  }
  // ---------- 수업을 마친 뒤 앱을 나가도 정리가 끝나게 ----------
  // 아이폰의 사파리는 화면을 끄거나 다른 앱으로 나가면 곧 이 화면을 재워, 하던 받아쓰기와 AI 정리가 끊긴다. 마이크가 열려 있는 동안에는 재우지 않으므로(그래서 화면을 끈 채로도 수업이 녹음된다)
  // 남은 받아쓰기와 정리가 끝날 때까지 마이크를 닫지 않는다. 소리는 담지도 보내지도 않는다(rec.js 의 holdOn). 아이폰의 홈 화면 앱은 나가면 마이크가 바로 끊기므로 하지 않는다.
  var HOLD_MS = 15 * 60000;   // 덜 끝났어도 이때는 닫는다
  function holdMs(s) {
    if (Nat || !has(Rec, 'held') || !s || !recOk(M.member(s.memberId)) || !AI.available()) return 0;
    return alone() && /iPhone|iPad|iPod/.test((g.navigator || {}).userAgent || '') ? 0 : HOLD_MS;
  }
  function holding() { return !Nat && has(Rec, 'held') && Rec.held(); }
  // 아직 할 일이 남았는가: 남은 받아쓰기, 하는 중이거나 저절로 다시 할 정리, 다음 수업 계획, 열어 둔 "말로 정리하기" 창
  function holdNeed() {
    return sheetOpen === 'recap' || S.sessions.some(function (s) {
      return s.status === 'draft' && !!(ui.orgBusy[s.id] || ui.planBusy[s.id] || (s.aiState === 'wait' && (s.aiTry || 0) < AI_TRY && s.endAt > Date.now() - 3600000) || NG.pendingOf(s.id));
    });
  }
  function holdTick() {
    var on = holding(), open = on || (!Nat && has(Rec, 'held') && Rec.held(true));   // open: 전화가 가져가 소리가 없는 것까지. 할 일이 끝나면 그것도 닫는다
    if (!open || holdNeed()) ui.holdN = 0; else if ((ui.holdN = (ui.holdN || 0) + 1) >= 3) { Rec.release(); on = false; ui.holdN = 0; }
    if (!!ui.held !== on) { ui.held = on; if (cur.name === 'review' && M.session(cur.id)) aiCard(M.session(cur.id)); }   // 카드에 적어 둔 "나가도 됩니다"를 지금에 맞춘다
  }
  function tick() {
    if (lockLost) return;
    upTick(false); holdTick(); camTick();
    var live = M.live();
    if (!live) { dimOff(); syncWake(reviewBusy() || clipOn() || !!ui.cam); return; }   // 검토 화면에서 AI 정리를 기다리거나 말로 정리하기·받아쓰기 비교를 녹음하는 동안에도 화면을 켜 둔다(꺼지면 녹음이 멈춘다)
    var le = $('live-el'), ln; if (le) { ln = le.textContent.length; le.textContent = U.clock((Date.now() - live.startAt) / 1000); if (ln !== le.textContent.length) U.fit($('lesson-now')); }
    if (cur.name === 'lesson' && cur.id === live.id) updateTimer(live);
    dimTick();
    syncWake(!Nat || clipOn() || !!ui.cam);   // 설치형 앱은 화면이 꺼져도 폰이 녹음하므로 켜 두지 않는다
    checkAuto(live);
    if (Nat) natTell(live);
  }
  function reviewBusy() {
    if (cur.name !== 'review') return false;
    var s = M.session(cur.id);
    return !!(s && s.status === 'draft' && (s.aiState === 'wait' || s.aiState === 'run'));
  }
  // 홈 화면 아이콘으로 연 앱인가(아니면 브라우저의 한 화면)
  function alone() { try { return (g.navigator || {}).standalone === true || !!(g.matchMedia && g.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; } }
  function iosOldStandalone() {
    try {
      var ua = (g.navigator || {}).userAgent || '';
      if (!alone() || !/iPhone|iPad|iPod/.test(ua)) return false;
      var v = /OS (\d+)[_.](\d+)/.exec(ua); if (!v) return false;
      return +v[1] < 18 || (+v[1] === 18 && +v[2] < 4);
    } catch (e) { return false; }
  }
  // 자동 확인이 어떻게 될지: off(동의 없음) / ok(지금 확인) / wait(받아쓰기가 끝나면 확인) / miss(받아쓴 기록이 없어 확인 안 함)
  function autoPlan(s) {
    var st = M.autoState(s);
    if (st !== 'notext') return st;
    return (s.rec || Rec.isOn() || NG.pendingOf(s.id)) ? 'wait' : 'miss';
  }
  function autoText(p) {
    return p === 'ok' ? '<span class="nb">종료하면 1회\u00a0차감됩니다.</span>'
      : p === 'wait' ? '<span class="nb">받아쓰기가 끝나면 1회\u00a0차감됩니다.</span>'
      : p === 'miss' ? '받아쓴 기록이 없어 차감하지 않습니다. 종료 뒤 서명을 받으세요.'
      : '종료 뒤 검토 화면에서 수업 확인을 남기세요.';
  }
  // 받아쓰기를 기다리던 수업의 자동 확인을 마무리한다
  function autoLate(sid) {
    var s = M.session(sid);
    if (!s || !s.autoWait || s.status === 'live') return;
    // 이 수업의 확인(서명·종이·트레이너)이나 일지 확정을 묻는 창이 떠 있으면 그 뒤에서 차감하지 않는다(그만두면 closeSheet 가 다시 본다)
    if (ui.finO && ui.finO.sid === sid) return;
    if (s.confirm || s.imp) { delete s.autoWait; M.putSession(s); return; }
    var st = M.autoState(s), msg = '', kind = '';
    if (st === 'ok') { M.confirm(s, 'auto'); msg = '받아쓰기가 끝나 1회 차감했습니다.' + endWord(s); }
    else if (st === 'off') { delete s.autoWait; M.putSession(s); }
    else if (!NG.pendingOf(sid) && !natRest(s)) { delete s.autoWait; s.autoMiss = true; M.putSession(s); msg = '받아쓴 기록이 없어 차감하지 않았습니다. 검토 화면에서 서명을 받으세요.'; kind = 'warn'; }
    else return;
    if (msg) toast(msg, kind, 6000);
    if (cur.name === 'review' && cur.id === sid) {
      if (sheetOpen || typing()) cfCard(s); else render(true);
    } else if ((cur.name === 'home' || cur.name === 'log' || (cur.name === 'member' && cur.id === s.memberId)) && !sheetOpen && !typing()) render(true);
  }
  function cfCard(s) { if (hold('cf', s, cfCard)) return; var c = $('cf-card'); if (c) c.innerHTML = V.confirmCardHtml(s); }
  function autoSweep() { S.sessions.slice().forEach(function (s) { if (s.autoWait) autoLate(s.id); }); }
  // 쓰던 메모가 있으면 그 메모를 쓰던 수업에 저장해 두고 종료한다. 말로 기록에 남은 글도 메모로 남긴다(AI 정리가 메모도 읽는다)
  function keepMemo(s) {
    var v = sheetOpen === 'voice', t = v ? val('voice-text') : sheetOpen === 'memo' ? val('memo-text') : ''; if (!t) return;
    s = curSession() || s; s.memos = s.memos || []; s.memos.push({ at: Date.now(), text: t }); M.putSession(s);
    if (v) toast('말로 기록에 적던 글을 메모로 남겼습니다.', '', 6000);
  }
  // 열린 창에 아직 저장하지 않은 것이 있는가: 말로 기록에 말하거나 적은 것, 회원 추가·인바디 입력처럼 값을 넣던 칸. 메모와 말로 정리는 창이 바뀌어도 글이 남으므로 보지 않는다
  function sheetBusy() {
    var v = ui.voice, l, i, x;
    if (!sheetOpen || sheetOpen === 'autoend' || sheetOpen === 'memo' || sheetOpen === 'recap') return false;
    if (sheetOpen === 'voice') return !!v && (v.phase === 'rec' || v.phase === 'stt' || !!v.opening || v.items.length > 0 || !!val('voice-text'));
    if (sheetOpen === 'fix') return !!ui.fix && (ui.fix.phase !== 'idle' || !!ui.fix.opening || fixAny(ui.fix.d) || !!val('fix-text'));
    l = $('sheet-root').querySelectorAll('input,textarea');
    for (i = 0; i < l.length; i++) {
      x = l[i]; if (x.readOnly || /^(search|file|hidden|button)$/.test(x.type)) continue;
      if (/^(checkbox|radio)$/.test(x.type) ? x.checked !== x.defaultChecked : x.value !== x.defaultValue) return true;
    }
    return false;
  }
  // 돌아본 소리에서 찾은 끝난 때를 분 단위로 올린다. 예정 시각에서 1분 안쪽의 마무리 인사는 늘리지 않아도 담긴다(예정 종료 1분 뒤까지 받아쓴다)
  function overEnd(s, ov, now) { var end = natBase(s); return ov.at < end || ov.at - end > 60000 ? Math.min(now, s.startAt + Math.ceil((ov.at - s.startAt) / 60000) * 60000) : end; }
  function checkAuto(s) {
    if (ui.finishing || ui.ending) return;
    var end = M.plannedEnd(s), now = Date.now(), plan = end, ov, dim, ask, len;
    var a = ui.auto, hand = (a && a.hand) || 0, redo = false;   // hand: “수업 종료”를 누른 때. 끝난 때를 찾았고, 어디까지 담을지 묻고 있다(endLate)
    if (now < end && !hand) { ui.signWait = null; if (a) { ui.auto = null; if (sheetOpen === 'autoend') closeSelf(); } return; }
    if (s.autoEnd === false && !hand) {
      if (!ui.overToast[s.id]) { ui.overToast[s.id] = true; toast('수업 시간이 끝났습니다. “수업 종료”를 눌러 주세요.', 'warn', 6000); }
      return;
    }
    // 설치형 앱: 화면이 꺼져 있는 동안에는 수업을 끝내지도, 보이지 않는 창의 남은 때를 세지도 않는다. 폰의 소리를 들어 보고 아직 말하고 있을 때만 시간을 늘린다(폰은 예정 종료 20분 뒤에 스스로 녹음을 끈다)
    if (Nat && document.hidden && (Rec.isOn() || (a && a.ask))) {
      if (a) a.seen = 0; else if (!Nat.syncing(s.id) && !Nat.check(s.id) && Nat.held(s.id) && canExt(s)) autoExtend(s, now);
      return;
    }
    if (Nat && !hand && Nat.syncing(s.id)) return;   // 화면이 꺼져 있던 동안 폰에 쌓인 소리를 받는 중: 다 받고 나서 정한다
    // 안내 창을 띄운 채 폰을 넣어 두었다가 다시 열었다: 그사이 지나간 시간은 읽을 수 있던 시간이 아니다. 창을 새로 그리고 처음부터 다시 센다
    if (Nat && a && !document.hidden) { if (now - a.seen > 15000) { redo = true; a.at = now; a.until = now + a.len; } a.seen = now; }
    // 화면이 꺼진 채 예정 시각을 넘겼다: 그동안 폰에 쌓인 소리에서 말소리가 3분 넘게 끊긴 때가 있으면 수업은 거기서 끝난 것이다(그 뒤에 다시 들린 말소리는 다음 회원이나 다른 사람의 것일 수 있다)
    ov = Nat ? Nat.over(s.id, !!hand) : null; dim = !ov && natDim(s);
    if (a && a.ask && a.ov && a.ov.plan === plan) {
      if (hand && (a.ov.dim ? !dim : ov && !ov.more)) { ui.auto = null; if (sheetOpen === 'autoend') closeSelf(); return endPress(s, hand); }   // 묻는 사이에 폰의 소리를 다 들었다: 그것으로 다시 정한다
      if (!ov && !a.ov.dim) ov = a.ov;   // 묻는 사이에 다시 돌아보는 중이다: 찾아 둔 끝은 그대로다
    }
    if (!ov && dim) ov = dimOv(s);
    // 말소리가 3분 넘게 끊겼다가 다시 들렸거나, 작아진 채로 이어지거나, 폰의 소리를 듣지 못했다. 다음 회원의 말일 수도, 이 수업일 수도 있다: 앱이 혼자 끊지 않고 어디까지 담을지 묻는다
    ask = !!(ov && ov.more);
    if (ui.auto && !!ui.auto.ask !== ask) { ui.auto = null; if (sheetOpen === 'autoend') closeSelf(); }   // 10초를 세던 중에 화면이 꺼졌다가 한참 뒤에 켜졌다 · 묻는 사이에 답을 알았다
    if (ov) end = overEnd(s, ov, hand || now);
    // 녹음 중이고 최근 2분 안에 말소리가 들어왔으면 수업이 이어지는 것으로 보고 5분씩 늘린다(수업 전체 최대 120분)
    else if (stillTalking(s, now)) {
      autoExtend(s, now);
      if (!ui.longToast[s.id]) { ui.longToast[s.id] = true; toast('말소리가 계속 들려 녹음을 이어갑니다. 끝나면 “수업 종료”를 누르세요.', '', 7000); }
      return;
    }
    else if (Nat && !hand && Nat.check(s.id)) return;   // 조용해 보인다: 끝내기 전에 폰에 쌓인 소리를 들어 본다
    else if (Nat && Nat.held(s.id)) end = now;   // 더 늘릴 수 없는데(120분) 돌아본 소리에서는 아직 말하고 있다: 지금까지를 담고, 10초를 세는 동안 연장할 수 있게 묻는다
    // 회원이 서명하는 중(회원 서명 창·동의서 화면)이면 서명이 끝날 때까지 종료 안내를 미룬다(3분까지). 창에 값을 넣던 중이어도 미룬다(마지막으로 누르거나 친 뒤 3분까지).
    // 그 뒤에 10초를 그대로 세고, 종료 시각은 예정 시각이다
    var held = ui.signWait && ui.signWait.sid === s.id, busy = !ui.auto && sheetBusy();
    if (!ui.auto && (busy || sheetOpen === 'sign' || cur.name === 'consent')) {
      if (!held) { ui.signWait = { sid: s.id, at: now }; return; }
      if (now - (busy ? Math.max(ui.signWait.at, ui.inpAt || 0) : ui.signWait.at) < 180000) return;
    }
    // 화면이 꺼져 있다가 한참 뒤에 열린 경우: 예정 종료 시각으로 바로 마무리. 설치형 앱에서 잠깐 조용한 것일 수 있거나(brief) 켜 둔 화면에서 정했으면(slow) 여느 때처럼 10초를 센다
    // 25분·35분 수업은 50분으로 시작하려다 잘못 누른 것일 수 있다: 말없이 끝내지 않고, 더 오래 세며, 50분으로 바꾸는 단추를 둔다
    var short = M.LENS.indexOf(s.planMin) > 0 && s.planMin < M.LENS[0] && now - s.startAt < M.LENS[0] * 60000;
    if (!ui.auto && !held && !ask && !short && now - Math.max(end, plan) > 60000 && !(ov && (ov.slow || ov.brief))) { keepMemo(s); finishLesson(s.id, { auto: true, endAt: end, ov: ov }); return; }
    if (ask && document.hidden) return;   // 녹음이 꺼진 뒤라도 볼 사람이 없으면 묻지 않는다: 다시 열었을 때 묻는다
    // 예정 종료 앞에서 끊겼던 말소리면 세지 않고 답을 기다린다: 이 수업의 끝부분일 수 있어, 답이 없다고 그 앞에서 자르지 않는다
    len = !ask ? (short ? 30000 : 10000) : ov.early ? 0 : hand ? 60000 : 30000;
    if (!ui.auto) { ui.auto = { sid: s.id, at: now, seen: now, len: len, ask: ask }; ui.auto.until = now + len; buzz(); }   // 폰을 멀리 두고 수업하므로 소리·진동으로도 알린다
    a = ui.auto; if (a.len !== len || (ask && a.end && (U.hm(a.end) !== U.hm(end) || !a.ov.dim !== !ov.dim))) { redo = true; a.at = now; a.len = len; a.until = now + len; }   // 다시 들어 보니 끝난 때가 다르다: 창에 적힌 것과 담는 것이 달라지지 않게 창도 새로 그린다
    a.end = end; a.ov = ov;
    var left = a.len ? Math.ceil((a.until - now) / 1000) : 1;
    if (left <= 0) { ui.auto = null; endBy(s, a); return; }
    if (sheetOpen !== 'autoend' || redo) {
      keepMemo(s);
      var am = M.member(s.memberId);   // 다른 회원의 일지를 보는 중일 수 있으므로 누구의 수업인지 적는다
      if (ask) openSheet('autoend', (am && am.name ? am.name + ' 회원 ' : '') + '수업이 끝났습니까?', '<p class="sub">' + askWhy(ov) + '</p>' +
        (a.len ? '<p class="count-line"><b id="auto-count">' + left + '</b>초 뒤 <span class="nb">' + U.hm(end) + (ov.dead ? '에 끝난 것으로 적고 종료합니다.' : '까지만 담고 종료합니다.') + '</span></p>' : '') +
        '<div class="btn-col"><button class="btn primary" data-act="endNow">' + U.hm(end) + (ov.dead ? '에 끝난 것으로 종료' : '까지만 담고 종료') + '</button>' +
        (ov.dead ? '' : '<button class="btn tonal" data-act="endAll">' + (allAt(a).name || '지금') + '까지 모두 담고 종료</button>') + '<button class="btn ghost" data-act="extend">계속 수업</button></div>', '', { lock: true });
      else openSheet('autoend', (am && am.name ? am.name + ' 회원 ' : '') + '수업 시간이 끝났습니다', '<p class="count-line"><b id="auto-count">' + left + '</b>초 뒤 <span class="nb">자동으로 종료합니다.</span></p><p class="sub">' +
        autoText(autoPlan(s)) + '</p>' + (short ? '<button class="btn ghost wide" data-act="lenSet" data-v="' + M.LENS[0] + '">' + M.LENS[0] + '분 수업으로 바꾸기</button>' : ''),
        '<button class="btn tonal" data-act="extend">5분 연장</button><button class="btn primary" data-act="endNow">지금 종료</button>', { lock: true });
    }
    var c = $('auto-count'); if (c) c.textContent = left;
  }
  // 왜 묻는지. dim 폰에 쌓인 소리를 듣지 못했다 · dead 끄지 않은 녹음이 off 에 꺼졌다 · hole 말소리가 없던 사이에 녹음이 끊겨 있었다 · low 큰 말은 끊기고 작은 말이 남았다 · said 그 전의 마지막 말(예정 종료 8분 전부터 듣는다. 없었으면 0) · next 다시 들린 때
  function askWhy(ov) {
    if (ov.dim) return '폰에 쌓인 소리를 듣지 못해 수업이 언제 끝났는지 알 수 없습니다. 예정 시각에 끝났으면 앞의 것만 담으세요.';
    if (ov.dead) return U.hm(ov.off) + '에 폰의 녹음이 꺼져 그 뒤의 소리가 없습니다. 수업을 아직 하고 있으면 “계속 수업”을 누르세요. 녹음을 다시 켭니다.';
    var t = ' 다음 회원이나 다른 사람의 말이면 앞의 것만 담으세요.';
    if (ov.hole) return U.hm(ov.hole.t) + '부터 ' + U.hm(ov.hole.t + ov.hole.ms) + '까지 녹음이 끊겨 있었고, 그 뒤에 말소리가 있습니다.' + t;
    if (ov.low) return (ov.said ? U.hm(ov.said) + '쯤부터' : '예정 종료 무렵부터') + ' 말소리가 작게 들립니다.' + t;
    return (ov.said ? U.hm(ov.said) + '쯤 말소리가 끊겼다가 ' : ov.early ? U.hm(ov.at) + ' 전부터 말소리가 없다가 ' : '예정 종료 무렵에 말소리가 없다가 ') + U.hm(ov.next) + '쯤 다시 들립니다.' + t;
  }
  // “모두 담고 종료”가 담는 끝: 지금, 또는 “수업 종료”를 누른 때, 또는 폰의 녹음이 꺼진 때. 단추를 누를 때까지 1분 넘게 지났으면 그 시각을 이름에 적는다
  var ENDBY = { press: '“수업 종료”를 누른 ', off: '녹음이 꺼진 ', max: '' };   // max: 폰의 소리를 듣지 못했다. 늦어도 이때는 녹음이 꺼졌다
  function allAt(a) {
    var now = Date.now(), at = a.hand || now, o = a.ov || {}, by = a.hand && now - a.hand > 60000 ? 'press' : '';
    if (o.off && at - o.off > 60000) { at = o.off; by = o.dim ? 'max' : 'off'; }
    return { at: at, by: by, name: by ? ENDBY[by] + U.hm(at) : '' };
  }
  // 안내 창에 적힌 대로 끝낸다
  function endBy(s, a, tap) { var o = a.ov, dim = !!(o && o.dim); return finishLesson(s.id, { auto: !a.hand, tap: tap, endAt: a.end, ov: dim ? null : o, dim: dim }); }
  var LONG_MAX = 120, TALK_MS = 120000;
  function stillTalking(s, now) {
    if (!Rec.isOn() || ui.recSid !== s.id) return false;
    var h = Rec.heard ? Rec.heard() : 0;
    // 소리 크기를 잴 수 없으면(통화 뒤 등, 0) 조용한 것이 아니라 모르는 것이다: 녹음이 돌고 있으면 아래의 받아쓴 말로 가린다
    if (h ? now - h > TALK_MS : (has(Rec, 'needTap') && Rec.needTap())) return false;
    // 마이크에 소리가 들어오는 것만으로는 음악·잡음일 수 있다: 최근 5분 안에 받아쓴 말이 있거나, 받아쓰기를 기다리는 구간이 있거나, 폰에 쌓인 소리를 들어 보니 말소리가 이어지고 있어야 한다
    if (!(s.txAt && now - s.txAt < 300000) && !NG.pendingOf(s.id) && !(Nat && Nat.held(s.id))) return false;
    return canExt(s);
  }
  function canExt(s) { return (s.planMin || 50) + (s.extraMin || 0) + 5 <= LONG_MAX; }
  // hand: “녹음 켜기”를 눌러 늘린다(한도를 보지 않고, 저절로 늘린 것으로 적지 않는다). 설치형 앱은 저절로 늘린 시간을 따로 적어 둔다(softMin 늘린 분 · softAt 그때): 수업의 끝은 선생님이 정한 시각을 기준으로 찾는다(natBase)
  function autoExtend(s, now, hand) {
    var need = Math.ceil((now - s.startAt) / 60000) + 5 - (s.planMin || 50);
    var was = s.extraMin || 0, to = Math.max(was + 5, need);
    s.extraMin = hand ? to : Math.max(was, Math.min(LONG_MAX - (s.planMin || 50), to));
    if (!hand) s.autoExt = (s.autoExt || 0) + (s.extraMin - was);
    if (hand) hardEnd(s); else if (Nat) { s.softMin = (s.softMin || 0) + (s.extraMin - was); s.softAt = now; }
    ui.auto = null; if (sheetOpen === 'autoend') closeSelf();
    M.putSession(s);
    if (cur.name === 'lesson' && cur.id === s.id && !sheetOpen && !typing()) render(true);
  }
  function hardEnd(s) { delete s.softMin; delete s.softAt; }   // 선생님이 늘렸다: 지금까지 늘어난 것이 모두 선생님이 정한 시간이다
  A.extend = function () {
    var s = M.live(); if (!s) return;
    // 예정 종료 시각이 이미 지났으면 지금부터 5분이 되도록 늘린다
    var need = Math.ceil((Date.now() - s.startAt) / 60000) + 5 - (s.planMin || 50);
    s.extraMin = Math.max((s.extraMin || 0) + 5, need); hardEnd(s);
    ui.auto = null; delete ui.overToast[s.id];
    M.putSession(s); closeSheet(); toast('5분 연장했습니다.');
    if (cur.name === 'lesson') render(true);
    recBack(s);
  };
  // 수업 시간을 늘렸다. 설치형 앱: 켜 둔 녹음이 폰에서 꺼져 있었으면 다시 켠다
  function recBack(s) { if (Nat && s.rec && !Rec.isOn()) { ui.recTried[s.id] = true; startRec(s, true).then(function (ok) { if (ok) recSaid(); else { onRecState(); recFailSheet(s); } }); } }
  function justUp() { return !!ui.auto && Date.now() - ui.auto.at < 700; }   // 안내가 막 떴다: 그 자리를 누르려던 손가락이 수업을 끝내지 않게
  A.endNow = function () { var s = M.live(); if (s && !justUp()) return ui.auto ? endBy(s, ui.auto, true) : finishLesson(s.id, {}); };
  A.endAll = function () { var s = M.live(), x = ui.auto && allAt(ui.auto); if (s && !justUp()) return finishLesson(s.id, x ? { endAt: x.at, by: x.by } : {}); };
  A.lessonMenu = function () {
    var s = curSession(); if (!s) return;
    openSheet('menu', '수업 메뉴', '<div class="fld"><span>수업 시간' + (s.extraMin ? ' · 지금 ' + ((s.planMin || 50) + s.extraMin) + '분' : '') + '</span><div class="seg four" role="group" aria-label="수업 시간">' + M.LENS.map(function (v) {
      var on = v === s.planMin && !s.extraMin; return '<button data-act="lenSet" data-v="' + v + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : Date.now() >= s.startAt + v * 60000 ? ' disabled' : '') + '>' + v + '분</button>';
    }).join('') + '</div></div><div class="btn-col"><button class="btn" data-act="extend">수업 시간 5분 연장</button>' +
      '<button class="btn" data-act="autoToggle">이 수업 자동 종료 ' + (s.autoEnd !== false ? '끄기' : '켜기') + '</button></div>' +
      '<button class="link apart" data-act="cancelLesson">수업 취소(기록 삭제)</button>');
  };
  // 수업 길이를 잘못 고르고 시작했을 때: 시작한 때부터 다시 센다(늘려 둔 시간은 지운다). 벌써 지난 길이로는 바꾸지 않는다
  A.lenSet = function (el) {
    var s = M.live(), v = lenOf(el); if (!s || justUp()) return;
    if (v === s.planMin && !s.extraMin) { closeSheet(); return; }
    if (Date.now() >= s.startAt + v * 60000) { toast('시작한 지 ' + v + '분이 지나 바꿀 수 없습니다.', 'warn'); return; }   // 그대로 바꾸면 묻지 않고 끝난다(checkAuto)
    s.planMin = v; s.extraMin = 0; delete s.autoExt; hardEnd(s);
    ui.auto = null; delete ui.overToast[s.id]; delete ui.longToast[s.id];
    M.putSession(s); closeSheet(); toast('수업 시간을 ' + v + '분으로 바꿨습니다.');
    if (/^(home|lesson)$/.test(cur.name)) render(true);
    recBack(s);
  };
  A.autoToggle = function () { var s = M.live(); if (!s) return; s.autoEnd = s.autoEnd === false; ui.auto = null; M.putSession(s); closeSheet(); toast(s.autoEnd ? '자동 종료를 켰습니다.' : '자동 종료를 껐습니다.'); render(true); };
  A.cancelLesson = function () {
    var s = M.live(); if (!s) return;
    confirmSheet('수업 취소', ['!되돌릴 수 없습니다.', '이 수업의 기록과 녹음을 지웁니다. 횟수는 차감되지 않습니다.'], '수업 취소', async function () {
      ui.finishing = true;
      await stopRec(null);
      ui.recSid = null; ui.auto = null; dropQueue(s.id);
      await M.deleteSession(s.id);
      ui.finishing = false; syncWake(false);
      toast('수업을 취소했습니다.'); go('#/');
    }, true, '계속 수업');
  };
  A.endLesson = function () {
    var s = M.live(); if (!s) return;
    var min = (Date.now() - s.startAt) / 60000, plan = (s.planMin || 50) + (s.extraMin || 0) - (Nat && s.softMin || 0);   // 앱이 저절로 늘린 시간이 남았다고 일찍 끝내는 것은 아니다
    var ap = autoPlan(s), auto = ap === 'ok' || ap === 'wait';
    if (min < Math.min(10, plan / 2)) {
      openSheet('endshort', '수업을 일찍 종료합니다', '<p class="sub">시작한 지 ' + Math.floor(min) + '분입니다.' + (ap === 'miss' ? ' ' + autoText(ap) : ap === 'wait' ? ' <span class="nb">받아쓰기가 끝나면 차감합니다.</span>' : '') + '</p><div class="btn-col">' +
        '<button class="btn" data-act="endGo" data-v="deduct">' + (auto ? '종료하고 1회 차감' : '종료하고 검토 화면으로') + '</button>' +
        (auto ? '<button class="btn" data-act="endGo" data-v="nodeduct">차감 없이 종료</button>' : '') +
        '<button class="btn" data-act="cancelLesson">수업 취소(기록 삭제)</button></div>', '<button class="btn" data-act="sheetClose">계속 수업</button>');
      return;
    }
    if (plan - min > 2) {
      openSheet('endearly', '수업 종료', '<p class="sub">예정 시간이 ' + Math.ceil(plan - min) + '분 남았습니다. ' + (ap === 'ok' ? '<span class="nb">지금 종료하면 1회\u00a0차감됩니다.</span>' : autoText(ap)) + '</p>',
        '<button class="btn ghost" data-act="sheetClose">계속 수업</button><button class="btn primary" data-act="endGo" data-v="deduct">지금 종료</button>');
      return;
    }
    return natLate(s) ? endLate(s) : finishLesson(s.id, {});
  };
  function natLate(s) { return !!Nat && s.autoEnd !== false && Date.now() > natBase(s) + 60000; }
  // 설치형 앱: 예정 시각을 넘겨 열고 바로 “수업 종료”를 눌렀다. 수업은 벌써 끝났고 그 뒤의 말소리는 다음 회원의 것일 수 있다: 폰에 쌓인 소리부터 듣고 끝난 때를 정한다
  async function endLate(s) {
    if (ui.ending) return;
    var at = Date.now(), off, t = setTimeout(function () {
      if (ui.ending) openSheet('ending', '수업을 종료하는 중', '<p class="sub">화면이 꺼져 있던 동안의 소리를 들어 수업이 끝난 때를 찾고 있습니다.</p>', '<button class="btn tonal" data-act="endSkip">지금 시각으로 종료</button>', { lock: true });
    }, 400);
    keepMemo(s);
    ui.ending = { sid: s.id };
    try { await Promise.race([Nat.look(s.id), new Promise(function (r) { ui.ending.skip = r; }), awake(90)]); } catch (e) { }
    clearTimeout(t); off = ui.ending.off; ui.ending = null; if (sheetOpen === 'ending') closeSheet();
    if (M.live() === s) return endPress(s, at, off);
  }
  // 수업은 늦어도 “수업 종료”를 누른 때(at)에 끝났다. 누른 뒤 폰을 넣어 두어 한참 뒤에 정하게 되어도 그 뒤의 말소리는 이 수업의 것이 아니다. off: “지금 시각으로 종료”를 눌렀다
  function endPress(s, at, off) {
    var ov = off ? null : Nat.over(s.id, true);
    if (ov && ov.at > at) ov = null; else if (ov && ov.more && ov.next > at) ov = { at: Math.max(natBase(s), ov.at), plan: ov.plan };
    if (!ov && !off && natDim(s)) ov = dimOv(s);   // 듣지 못했다: 지금까지에 다른 사람의 말이 섞였을 수 있다
    if (ov && ov.more) { ui.auto = { sid: s.id, at: Date.now(), seen: Date.now(), len: 60000, until: Date.now() + 60000, hand: at, ask: true, ov: ov }; checkAuto(s); return; }   // 어디까지 담을지 묻는다
    return finishLesson(s.id, ov ? { endAt: overEnd(s, ov, at), ov: ov } : { endAt: at, by: Date.now() - at > 60000 ? 'press' : '' });
  }
  // 화면이 깨어 있는 n 초를 기다린다. 1초씩 세므로, 듣는 사이에 폰을 넣어 두어 페이지가 잠든 시간은 기다린 시간이 아니다
  async function awake(n) { while (n-- > 0 && ui.ending) await wait(1000); }
  A.endSkip = function () { var e = ui.ending; if (e) { e.off = true; e.skip(); } };
  // 일찍 끝내는지 묻는 창을 띄운 채 폰을 넣어 두었다가 예정 시각을 넘겨 눌렀을 수도 있다: 그때는 지금 시각이 끝난 때가 아니다
  A.endGo = function (el) {
    var s = M.live(), no = el.getAttribute('data-v') === 'nodeduct', late = !!s && natLate(s); if (!s) return;
    if (late && !no) { closeSheet(); return endLate(s); }
    return finishLesson(s.id, { noDeduct: no, endAt: late ? natBase(s) : 0 });
  };

  function feelLabel(f) { return f === 'good' ? '좋음' : f === 'ok' ? '보통' : f === 'tired' ? '피곤' : ''; }
  function ruleSummary(s) {
    var d = perfEntries(s).filter(function (e) { return e.name; }); if (!d.length) return '';
    var names = d.slice(0, 3).map(function (e) { return e.name; }).join(', ');
    return '오늘은 ' + names + (d.length > 3 ? ' 등 ' + d.length + '가지' : '') + ' 운동을 진행했습니다.';
  }
  // 규칙으로 만드는 다음 계획: 오늘 한 운동만으로 만든다. 오늘 한 운동이 없으면 빈 계획이고, 회원에게 저장돼 있던 계획은 확정해도 그대로 남는다(doFinalize)
  function draftPlan(s, focus) { var np = L.nextPlanFromSession(s); np.focus = focus || ''; return keepFocus(s, np); }
  // 트레이너가 적은(비운 것도) 다음 수업 초점. 적은 적이 없으면 null.
  // 초점만 적은 것(edited.focus)은 운동 줄을 고친 것(edited.next)이 아니다: 줄은 오늘 확인한 운동과 AI 계획을 계속 따르고, 적은 초점만 그대로 둔다
  function ownFocus(s) { return s.edited && s.edited.focus && s.next ? String(s.next.focus || '') : null; }
  function keepFocus(s, np) { var own = ownFocus(s); if (own != null) np.focus = own; return np; }
  // AI 없이도 남는 기본 초안
  function fallbackDraft(s) {
    if (!s.next || (!(s.edited && s.edited.next) && (!s.next.items || !s.next.items.length))) s.next = draftPlan(s, '');   // 줄을 모두 지운 계획은 되살리지 않는다
    ruleCond(s); ruleSum(s);
  }
  // 회원 상태 칸이 비어 있으면 수업 때 적은 컨디션과 통증·특이사항을 넣는다. AI가 쓴 문장이 빠져 빈 칸이 되었을 때도 그 자리에서 채운다: 확정할 때 화면에 없던 글이 나가지 않게
  function ruleCond(s) {
    if (s.status !== 'draft' || s.cond || (s.edited && s.edited.cond)) return;
    var a = []; if (s.feel) a.push('컨디션 ' + feelLabel(s.feel) + '.'); if (s.pain && healthOk(M.member(s.memberId))) a.push(s.pain);
    s.cond = a.join(' ');
  }
  // 요약이 비어 있거나 규칙으로 만든 문장 그대로이면, 지금의 '오늘 한 운동'에 맞춰 다시 만든다(직접 고쳤거나 AI가 쓴 요약은 그대로 둔다)
  function ruleSum(s) {
    if (s.edited && s.edited.summary) return;
    if (s.summary && s.summary !== s.sumRule) return;
    var t = ruleSummary(s);
    s.summary = t;
    if (t) s.sumRule = t; else delete s.sumRule;
  }
  async function finishLesson(sid, opt) {
    opt = opt || {};
    var s = M.session(sid); if (!s || s.status !== 'live' || ui.finishing) return;
    ui.finishing = true;
    try {
      var fresh = null;
      // 저장소가 답하지 않으면 3초만 기다리고 이 창의 내용으로 끝낸다
      try { fresh = await Promise.race([DB.get('sessions', sid), wait(3000, null)]); } catch (e) { }
      if (M.session(sid) !== s || s.status !== 'live') return;   // 기다리는 사이에 취소한 수업
      if (fresh && fresh.status !== 'live') {
        // 다른 창에서 이미 끝낸 수업: 이 창의 옛 내용으로 덮어쓰지 않고 저장된 자료를 다시 읽는다
        ui.auto = null; closeSheet(); M.dropDirty();
        await stopRec(null);
        ui.recSid = null; syncWake(false);
        await M.load(); render(false);
        return;
      }
      if (opt.auto && !opt.tap) closeSelf(); else closeSheet();
      ui.auto = null; M.flush();
      s.endAt = opt.endAt || Date.now(); s.endedBy = opt.auto ? 'auto' : 'manual';
      // 화면이 꺼진 동안 말소리가 예정 시각 뒤로도 이어져 있었다: 화면이 켜져 있었으면 늘렸을 만큼 늘린다
      var ov = opt.ov, base = natBase(s), left = Math.min(s.softMin || 0, Math.max(0, Math.floor((M.plannedEnd(s) - s.endAt) / 60000))), ext, note = '';
      if (left) { s.extraMin -= left; s.autoExt = Math.max(0, (s.autoExt || 0) - left); }   // 저절로 늘려 두고 쓰지 않은 시간은 도로 뺀다
      hardEnd(s);
      ext = opt.auto || ov ? Math.ceil((s.endAt - M.plannedEnd(s)) / 60000) : 0;
      if (ext > 0) { s.extraMin = (s.extraMin || 0) + ext; s.autoExt = (s.autoExt || 0) + ext; }
      if (ext > 0 || (ov && s.endAt > base)) note = '말소리가 이어진 ' + U.hm(s.endAt) + '까지 담았습니다. ';
      else if (ov && s.endAt < base) note = '말소리가 끊긴 ' + U.hm(s.endAt) + '까지 담았습니다. ';
      else if (ov && !opt.auto) note = '예정한 ' + U.hm(s.endAt) + '에 끝난 것으로 적었습니다. ';   // “수업 종료”를 누른 때와 다르다
      if (opt.by) note = ENDBY[opt.by] + U.hm(s.endAt) + '까지 담았습니다. ';
      // more: 그 뒤에도 말소리가 있었다. 담지 않고, 이 수업의 마지막 말에서 자른다(natJob) · cut: 말하는 중에 폰의 녹음이 꺼졌다 · dead: 끄지 않은 녹음이 그 전(off)에 꺼져 있었다 · dim: 폰에 쌓인 소리를 듣지 못했다
      if (ov && ov.dead) { s.recCut = Math.round(ov.off); note += U.hm(ov.off) + '에 폰의 녹음이 꺼져 그 뒤의 말소리는 없습니다. '; }
      else if (ov && ov.more) { s.recMore = ov.at === base ? base : ov.at + 1000; note += U.hm(s.endAt) + ' 뒤에 ' + (ov.low ? '작게' : '다시') + ' 들린 말소리는 담지 않았습니다. '; }
      else if (ov && ov.cut) { s.recCut = 1; note += '그때 폰의 녹음이 꺼져 그 뒤의 말소리는 없습니다. '; }
      if (opt.dim) note = '폰에 쌓인 소리를 확인하지 못해 예정 시각까지만 담았습니다. ';
      await stopRec(ui.recSid === sid || (Nat && s.rec) ? s : null, holdMs(s));
      ui.recSid = null; ui.recWarn = null;
      s.status = 'draft';
      // 자동 확인은 받아쓴 기록이 근거로 남아 있을 때만 한다(동의 문구 2판). 아직 받아쓰는 중이면 끝난 뒤에 한다.
      var ast = opt.noDeduct ? 'off' : M.autoState(s);
      if (ast === 'ok') M.confirm(s, 'auto');
      else if (ast === 'notext') { if (NG.pendingOf(sid) || natRest(s)) s.autoWait = true; else s.autoMiss = true; }
      fallbackDraft(s);
      s.aiState = 'wait'; s.aiTry = 0;
      M.putSession(s);
      syncWake(false);
      go('#/review/' + sid); if (opt.auto && !opt.tap) { winN++; selfAt = Date.now(); }   // 누르지 않았는데 화면이 바뀌었다: 수업 화면을 누르려던 손가락이 새 화면의 버튼을 누르지 않게
      if (s.confirm) { var end = endWord(s); toast(note + (note ? '' : '수업을 종료하고 ') + '1회 차감했습니다.' + end, '', note || end ? 8000 : 4000); }
      else if (s.autoWait) toast('수업을 종료했습니다. ' + note + '받아쓰기가 끝나면 1회 차감합니다.', '', note ? 8000 : 5000);
      else if (s.autoMiss) toast('수업을 종료했습니다. ' + note + '받아쓴 기록이 없어 차감하지 않았습니다. 서명을 받아 주세요.', 'warn', note ? 9000 : 7000);
      else toast('수업을 종료했습니다. ' + note + '수업 확인을 남겨 주세요.', '', note ? 8000 : 4000);
    } finally { ui.finishing = false; }
    organize(sid);
  }

  // ---------- AI 정리 ----------
  // 흐름: 받아쓴 글(구간별) + 말로 정리한 글 + 손 입력 → AI → 근거가 확인된 것만(logic.js 의 gateAi) → 운동은 '제안'으로 들어오고
  // 트레이너가 맞음/아님으로 확인한다. 회원에게는 확인한 운동만 나간다. 다음 수업 계획은 따로 한 번 더 부른다(planAi).
  function hold(k, s, f) { return calm(k, function () { if (curSession() === s) f(s); }); }   // 이 일지의 한 칸을 그리는 일을 누름이 끝난 뒤로 미룬다. 그사이 다른 화면으로 갔으면 그리지 않는다
  function aiCard(s) {
    if (hold('ai', s, aiCard)) return;
    var c = $('ai-card');
    if (c && has(V, 'aiCardHtml')) {
      c.innerHTML = V.aiCardHtml(s);
      var d = c.closest('details'); if (d && c.querySelector('.ai-st.fail')) d.open = true;   // 확정한 뒤 늦게 온 글이 접힌 칸에 묻히지 않게
      return;
    }
    var a = $('ai-st'); if (a && has(V, 'aiStateHtml')) a.innerHTML = V.aiStateHtml(s);
  }
  function txCard(s) {
    var c = $('tx-card'); if (!c || !has(V, 'txCardHtml') || hold('tx', s, txCard)) return;
    var d = c.querySelector('details'), open = !!(d && d.open);
    c.innerHTML = V.txCardHtml(s);
    if (open) { d = c.querySelector('details'); if (d) d.open = true; }
  }
  // 그 칸 안에서 글을 치는 중인가(치는 중인 칸은 다시 그리지 않는다)
  function inside(id) { var el = $(id), a = document.activeElement; return !!(el && a && a !== el && el.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)); }
  function aiSets(sets) {
    var out = (sets || []).slice(0, 12).map(function (x) { return { w: x && x.w != null ? x.w : null, r: x && x.r != null ? x.r : null, done: false }; });
    if (!out.length) out.push({ w: null, r: null, done: false });
    return out;
  }
  // 이름이 같거나 한쪽이 다른 쪽에 들어 있는가(스쿼트 / 바벨 스쿼트)
  function likeName(a, b) { a = U.norm(a); b = U.norm(b); return !!a && !!b && (a === b || (Math.min(a.length, b.length) > 1 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0))); }
  // 같은 이름의 카드 가운데 하나: 한 운동 → 맞음을 기다리는 제안 → 그 밖의 줄 차례로 고른다
  function sameEntry(s, name) {
    var k = U.norm(name), hit = null, rank = function (e) { return perf(e) ? 2 : e.need ? 1 : 0; };
    if (k) (s.entries || []).forEach(function (e) { if (U.norm(e.name) === k && (!hit || rank(e) > rank(hit))) hit = e; });
    return hit;
  }
  // 이 줄(e) 말고 같은 이름의 운동이 이미 들어 있거나(한 운동) 맞음을 기다리는가. 그런 줄을 완료로 바꾸면 회원에게 같은 운동이 두 번 나간다
  function twinOf(s, e) { var t = sameEntry(s, e.name); return t && t !== e && !perf(e) && (perf(t) || t.need) ? t : null; }
  // 완료한 세트가 없는 줄(손으로 넣은 것)을 그 자리에서 제안으로 바꾼다. 사진·메모·직접 쓴 피드백은 그대로 두고, 바꾸기 전 모습은 e.was 에 적어 둔다(unNeed 가 되돌린다).
  // AI가 숫자를 듣지 못했으면 적혀 있던 숫자를 완료 표시 없이 둔다
  function toNeed(e, sets, unit, ev, fb) {
    var w = { sets: U.clone(e.sets || []), unit: e.unit || 'rep', src: e.src || 'manual' };
    if (e.touched) w.touched = true;
    ['fb', 'ai', 'aiNew', 'fbAi'].forEach(function (k) { if (e[k] != null) w[k] = U.clone(e[k]); });
    if (L.filledSets({ sets: sets || [] }).length) { e.sets = aiSets(sets); if (unit) e.unit = unit; }
    else (e.sets || []).forEach(function (x) { x.done = false; delete x.off; });
    e.was = w; e.need = true; e.src = 'ai'; e.aiNew = true; e.ai = ev; delete e.touched; delete e.fbAi; delete e.want; delete e.dup;
    if (!e.fbEd) e.fb = fb;
  }
  function unNeed(e) {
    var w = e.was; e.sets = w.sets || []; e.unit = w.unit || e.unit; e.src = w.src || 'plan';
    ['need', 'was', 'ai', 'aiNew', 'fbAi', 'touched'].forEach(function (k) { delete e[k]; });
    if (!e.fbEd) delete e.fb;
    if (w.touched) e.touched = true;
    ['fb', 'ai', 'aiNew', 'fbAi'].forEach(function (k) { if (w[k] != null && !(k === 'fb' && e.fbEd)) e[k] = w[k]; });
  }
  // 앞선 정리가 제안했는데(또는 다시 고치는 1.7 일지에 있던 운동인데) 답하지 않은 채 이번 결과에서 빠진 운동. 말없이 없애지 않고 '확인이 필요한 항목'에 둔다(lost: 1)
  function lostRow(s, e) {
    var a = e.ai || {}, q = String(a.q || ''), x = { name: e.name, part: e.part || '기타', why: s.reopened && !s.ai2 ? '지난 일지에 있던 운동인데 이번 정리에서는 찾지 못했습니다' : '앞선 정리에는 있었는데 이번 정리에서는 나오지 않은 운동입니다',
      q: q, seg: q && typeof a.seg === 'number' ? a.seg : -1, said: String(a.said || ''), unit: e.unit || 'rep', sets: L.filledSets(e).map(function (t) { return { w: t.w, r: t.r }; }), fb: hasFb(e) ? entryFb(e) : null, lost: 1 };
    if (!s.ai2) x.old = 1;   // 1.7 이 정리한 일지에서 온 것: 근거 문장이 처음부터 없다
    if (a.miss && a.miss.length) x.miss = a.miss;
    if (a.guess) x.guess = 1;   // 이름을 짐작한 것
    if (e.note) x.note = String(e.note);   // 회원이 보던 메모. 다시 넣으면 함께 돌아온다
    if (e.want) x.want = 1;   // 트레이너가 추가를 눌렀던 운동
    return x;
  }
  // 앞에 있던 운동(x)이 이번에 다른 이름(e)으로 나온 것인가. 아니면 빠진 것이므로 묻는다.
  // 근거 문장을 모르면 이름이 비슷한 것으로 본다. 근거가 서로 다른 문장이거나, 한 문장에서 두 운동을 다 불렀으면("벤치 40킬로 하고 플라이 10킬로") 다른 운동이다
  function renamed(e, x) {
    var ev = L.evNorm, v = e.ai || e, y = x.ai || x, a = ev(v.q || ''), b = ev(y.q || '');
    if (a.length < 6 || b.length < 6) return likeName(e.name, x.name);
    if (v.seg > 0 && y.seg > 0 && Math.abs(v.seg - y.seg) > 1) return false;   // 글이 같아도 한참 뒤의 말이면 따로 부른 것이다
    var j = L.joinQ(a, b); if (!j) return false;
    // 그 문장에서 이 운동을 부른 말: 정식 이름이 그대로 있으면 그것, 없으면 AI가 적어 준 말
    var t = j.all, word = function (n, said) { n = ev(n); said = ev(said || ''); return said && (t.indexOf(n) < 0 || said.length > n.length) ? said : n; };
    var p = word(e.name, v.said), q = word(x.name, y.said);
    var lo = p.length > q.length ? p : q, sh = lo === p ? q : p;
    if (j.both && (lo.indexOf(sh) < 0 || j.both.indexOf(sh) < 0)) return false;   // 겹친 자리에서 부른 말이 아니면 따로 부른 것이다
    // 두 이름을 가르는 말을 그 자리에서 다 했으면 다른 운동이다("스쿼트 와이드로 열 개 하고 내로우로 열 개"). 그 말들을 한 번에 이어 불렀으면("시티드 케이블 로우") 하나다
    var only = function (a, b) { b = ev(b); return String(a).split(/\s+/).map(ev).filter(function (w) { return w.length > 1 && b.indexOf(w) < 0 && t.indexOf(w) >= 0; }); };
    var m = only(e.name, x.name), n = only(x.name, e.name), one = m.length && n.length ? oneCall(m, n, [v, y]) : null;
    if (one === false) return false;
    if (p === q) return true;
    if (lo.indexOf(sh) < 0) return !!one || t.indexOf(q) < 0;
    // "고블릿 스쿼트"를 덜어 내고도 "스쿼트"가 남으면 둘 다 부른 것이다
    return t.indexOf(lo) < 0 || t.split(lo).join(' ').indexOf(sh) < 0;
  }
  // 두 운동을 가르는 말들(a, b)을 한 번에 이어 불렀는가: 부른 말 하나에 다 들어 있거나("시티드 케이블 로우"), 문장에서 바로 이어진다("케이블로 시티드 로우"). evs = 두 운동의 근거({ q, said })
  // 같은 종류의 말(와이드 · 내로우)은 이어 불러도 두 가지를 부른 것이다
  var ALT = [/^(?:와이드|내로우|클로즈)/, /^(?:인클라인|디클라인|플랫)/, /^(?:시티드|스탠딩|라잉|닐링|수파인|프론)/, /^(?:오버|언더|뉴트럴|리버스)그립/, /^(?:덤벨|바벨|케틀벨|케이블|밴드|스미스|메디신볼)/, /^(?:프론트|백|사이드|리버스|워킹)$/, /^(?:원암|투암|싱글암|양팔|양손|한팔|한손)/, /^(?:원레그|싱글레그|투레그|양발|한발|한다리)/];
  var CALL_CUT = /하고|그리고|다음|이?랑(?=\s|$)|[와과](?=\s|$)|[,，、.。!?…·\/]|\d+|(?:[가-힣]+\s?)?(?:개|회|번|세트|셋트|킬로|키로|초|분)(?=[씩를을로은는이가\s]|$)/;
  function oneCall(a, b, evs) {
    var some = function (f) { return a.some(function (x) { return b.some(function (y) { return f(x, y); }); }); };
    if (ALT.some(function (re) { return some(function (x, y) { return re.test(x) && re.test(y); }); })) return false;
    return evs.some(function (v) {
      var cut = function (t) { return String(t || '').split(CALL_CUT).map(L.evNorm); }, next = function (t, x, y) { return ['', '으로', '로', '에서', '에'].some(function (m) { return t.indexOf(x + m + y) >= 0; }); };
      return cut(v.said).some(function (t) { return some(function (x, y) { return t.indexOf(x) >= 0 && t.indexOf(y) >= 0; }); }) || cut(v.q).some(function (t) { return some(function (x, y) { return next(t, x, y) || next(t, y, x); }); });
    });
  }
  // 줄(t: { q, seg, said, sets })이 카드 e 의 한 근거와 같은 숫자를 같은 자리에서, 또는 같은 구간에서 같은 말로 부르며 말했는가. 이름이 달라 같은 운동인지 알 수 없을 때 묻는 데 쓴다.
  // 두 이름을 그 자리에서 따로따로 불렀으면("벤치 열 개 하고 플라이 열 개") 두 운동이다. ok(w, near) = 카드의 그 근거를 볼 것인가(near = 자리는 다르고 구간과 부른 말이 같다)
  function atCard(e, t, ok) {
    var ev = L.evNorm;
    return !!t.q && t.seg !== 0 && L.quotesOf(e).some(function (w) {
      var a = ev(w.q), b = ev(t.q), j = L.samePlace(a, b) && (a === b ? { all: a } : L.joinQ(a, b)), x = ev(w.said || ''), y = ev(t.said || ''), lo = x.length > y.length ? x : y, sh = lo === x ? y : x, was = w.sets ? { sets: w.sets } : e;
      if (w.seg === 0 || !(L.hasSets(was, t) || L.hasSets(t, { sets: L.filledSets(was) }))) return false;
      if (!j) return w.seg > 0 && w.seg === t.seg && x.length > 1 && x === y && L.filledSets(t).length > 0 && (!ok || ok(w, true));
      return !(sh.length > 1 && j.all.indexOf(lo) >= 0 && j.all.split(lo).join(' ').indexOf(sh) >= 0) && (!ok || ok(w));
    });
  }
  // 확인이 필요한 항목(x)이, 같은 말로 부른 것인지는 몰라도 겹칠 수 있는 카드: 이름을 고치기 전에 그 이름이던 카드이거나, 같은 자리에서 같은 숫자를 들은 카드
  function oneOf(s, x) {
    var k = L.nameKey(x.name);
    return (s.entries || []).filter(function (e) { return e && e.name && (e.need || perf(e)) && L.nameKey(e.name) !== k && ((e.ren && L.nameKey(e.ren) === k) || atCard(e, x)); })[0] || null;
  }
  // 확인이 필요한 항목(x)의 대목을 다른 이름으로 적은 카드. 둘 다 남기면 한 번 한 것이 두 번이 된다
  function spotOf(s, x) {
    return !x.q || x.seg < 0 ? null : (s.entries || []).filter(function (e) {
      return e && e.name && (e.need || perf(e)) && L.quotesOf(e).concat((L.againDiff(e) || {}).from || []).some(function (w) { return renamed({ name: e.name, ai: w }, x); });
    })[0] || null;
  }
  // 이번 답의 운동(p)을 줄마다 나눈 것. 거르는 문(gateAi)은 같은 이름의 줄을 한 운동으로 모으고 줄마다의 근거를 parts 에 남긴다
  function rowsOf(p) { var a = (p && p.ai) || p || {}; return Array.isArray(p && p.parts) && p.parts.length ? p.parts : [{ q: a.q || '', seg: a.seg, said: a.said || '', sets: (p && p.sets) || [], unit: p && p.unit, ok: p && p.ok != null ? p.ok : 1 }]; }
  function evOf(x) { return { q: x.q, seg: x.seg, said: x.said, sets: L.onlyNums(x.sets) }; }   // 카드에 남기는 근거
  function withRows(p, l) {
    var a = Object.assign({}, p.ai, evOf(l[0])); delete a.more;
    if (l.length > 1) a.more = l.slice(1).map(evOf);
    return Object.assign({}, p, { parts: l, sets: l.reduce(function (o, x) { return o.concat(x.sets || []); }, []).slice(0, 10), ai: a });
  }
  // 이번 답(r)의 줄들이 전부터 있던 카드(l)의 그것인지 가리는 것. 이름이 달라도 카드를 하나 더 만들지 않는다: 달리 부른 같은 운동(고관절 돌리기 · 고관절 회전), 한 자리에서 같은 말로 부른 것.
  // 반대로 그 카드의 것이 아닌 줄은 말없이 없애지 않는다.
  function matcher(l, r) {
    var named = function (p) { return p && p.name; }, key = function (x) { return L.nameKey(x.name); }, ans = {}, got = [];
    var sure = (r.exercises || []).filter(named), weak = (r.suspects || []).filter(named), all = sure.concat(weak), ps = all.concat((r.more || []).filter(named));
    var rs = ps.map(function (p, i) { return i < sure.length || i >= all.length ? rowsOf(p) : rowsOf(p).map(function (t) { return Object.assign({}, t, { ok: p.why === L.MAYBE ? 0 : -1 }); }); });   // 이번 답의 줄들
    all.map(function (p) { return p.name; }).concat(r.mine || []).forEach(function (n) { ans[L.nameKey(n)] = 1; });   // 이번 답에 나온 이름(r.mine = 이미 있는 운동이라 걸러진 것)
    function rows(p) { return rs[ps.indexOf(p)] || rowsOf(p); }
    // 카드 e 의 근거 w 는 이번 답에서 이미 임자가 있는가: 카드와 같은 이름의 줄이 그 자리에 있으면, 같은 자리의 다른 이름은 같은 말로 부른 다른 운동이다.
    // 그 이름이 답에 있는데 어느 자리인지 알 수 없을 때도(받아쓴 글에 없는 문장도 그렇다) 그렇게 본다. 다른 자리에 있으면 이 자리의 임자는 아니다
    function taken(e, w) {
      var l = []; ps.forEach(function (p, i) { if (key(p) === key(e)) l = l.concat(rs[i].filter(function (t) { return !!t.q && !(t.seg < 0); })); });
      return l.length ? l.some(function (t) { return L.sameSpot(t, w); }) : !!ans[key(e)];
    }
    // 이름이 다른 줄(t)이 카드 e 의 한 근거와 같은 자리에서 같은 말로 부른 것인가. 같은 말로 부른 것이 이번 답에 둘이면 어느 쪽이 그 카드인지 알 수 없으므로 둘 다 묻는다
    function called(n, t, e) {
      return L.quotesOf(e).some(function (w) {
        return sameCall({ name: n, ai: t }, { name: e.name, ai: w }) && !taken(e, w) && !all.some(function (q) { return key(q) !== L.nameKey(n) && rows(q).some(function (y) { return sameCall({ name: q.name, ai: y }, { name: e.name, ai: w }); }); });
      });
    }
    function rank(e) { return perf(e) ? 2 : e.need ? 1 : 0; }
    function best(f) { return l.reduce(function (hit, e) { return e && e.name && !(hit && rank(e) <= rank(hit)) && f(e) ? e : hit; }, null); }
    function call(n, t) { return best(function (e) { return called(n, t, e); }); }
    function was(n) { var k = L.nameKey(n); return best(function (e) { return !!e.ren && L.nameKey(e.ren) === k; }); }   // 트레이너가 이름을 바꾸기 전에 이 이름이던 카드
    // 이름을 짐작한 카드를 트레이너가 고쳤는데, 이번 답이 그 말을 또 같은 이름으로 짐작했다: 고친 카드의 줄이다
    function again(p) { var c = p.ai && p.ai.guess ? was(p.name) : null; return c && L.quotesOf(c).some(function (w) { return U.norm(w.said) === U.norm(p.ai.said); }) ? c : null; }
    // 카드 e 의 줄 가운데 카드에 없는 세트를 말한 것(L.extraRows). 같은 자리를 다른 이름으로 적은 줄도 카드의 세트를 쓴다. 같은 말로 부른 다른 카드의 자리이거나, 이름을 고친 다른 카드의 자리(theirs)이면 그 카드의 것이다
    function extra(e) {
      var i = l.indexOf(e), k = key(e), qs = L.quotesOf(e), o = [];
      if (i < 0 || !qs.length) return o;
      if (!got[i]) {
        ps.forEach(function (p, n) {
          var own = key(p) === k || again(p) === e, c = was(p.name), far = c && c !== e && (c.need || perf(c)) ? apart(c, rs[n]) : rs[n], theirs = function (t) { return far.indexOf(t) < 0; };
          rs[n].forEach(function (t) { if (!theirs(t) && (own ? qs.some(function (w) { return L.sameSpot(w, t); }) || !call(p.name, t) : called(p.name, t, e))) o.push(t); });
        });
        got[i] = L.extraRows(e, o);
      }
      return got[i];
    }
    return {
      rows: rows, call: call, was: was, again: again, extra: extra,
      ext: function (e, t) { return extra(e).some(function (y) { return y === t || y.of === t || (L.sameSpot(y, t) && L.sameNums(y.sets, t.sets)); }); },   // 카드에 없는 세트를 말한 줄인가
      name: function (n) { var k = L.nameKey(n); return best(function (e) { return key(e) === k; }); },
      // 이번 답은 그 대목(t)을 다른 운동으로 읽었는가. 다음에 하자는 말이나 이름만 나온 것은 그 대목에서 한 운동이 아니다
      other: function (n, t) { return all.some(function (p) { return !notToday(p) && key(p) !== L.nameKey(n) && rows(p).some(function (y) { return sameCall({ name: p.name, ai: y }, { name: n, ai: t }); }); }); },
      // 새 이름(n)의 줄들(t)과 같은 자리에서(또는 같은 구간에서 같은 말로) 같은 숫자를 들은 카드. 이번 답이 거기에서 그 카드의 운동도 따로 적었으면 두 운동을 한 것이다
      spot: function (n, t) {
        return best(function (e) {
          var there = function (w) { return ps.some(function (p) { return key(p) === key(e) && rows(p).some(function (y) { return y.seg === w.seg; }); }); };
          return key(e) !== L.nameKey(n) && (e.need || perf(e)) && t.some(function (x) { return atCard(e, x, function (w, near) { return !taken(e, w) && !(near && there(w)); }); });
        });
      }
    };
  }
  // 이름을 고친 카드(c)의 예전 이름으로 온 줄들(l) 가운데 그 카드의 것이 아닐 수 있는 것: 다른 자리의 말이다. 같은 구간에서 같은 숫자를 옆 문장으로 옮겨 적은 줄은 카드의 것이다(L.pairRows).
  // 말로 정리한 글에서는 그 카드를 예전 이름으로 부르기도 하므로 숫자까지 다를 때만 그렇게 본다. 카드의 자리를 모르면 가릴 수 없다
  function apart(c, l) {
    var q = L.quotesOf(c), at;
    if (!q.length) return [];
    q = q.map(function (w) { return { q: w.q, seg: w.seg, unit: c.unit || 'rep', sets: w.sets || (q.length === 1 ? L.filledSets(c) : []) }; });
    at = L.pairRows(q, l, 0);
    return l.filter(function (t, i) { return t.seg === 0 ? !L.hasSets(c, t) : at[i] < 0; });
  }
  function sameCall(p, e) {
    var ev = L.evNorm, v = p.ai || p, w = e.ai || {}, a = ev(v.q || ''), b = ev(w.q || ''), x = ev(v.said || ''), z = ev(w.said || ''), j = a.length > 5 && b.length > 5 && x.length > 1 && z.length > 1 && L.joinQ(a, b);
    return !!j && j.all.indexOf(x) >= 0 && j.all.indexOf(z) >= 0 && renamed(p, e);
  }
  // 트레이너가 뺀 이름(s.aiNo)마다 무엇을 뺀 것인가. 1 = 그 운동을 하지 않았다(aiNo 에는 1 이나, 그 운동으로 들은 말) · { said } = 그렇게 들린 말을 그 이름으로 짐작한 것(aiNo 에는 { g: 들은 말 }) · { q, to } = 카드의 이름을 고쳤다(그 카드의 자리만 그 운동이 아니다. aiNo 에는 2)
  function noWhy(s) {
    var o = {};
    Object.keys(s.aiNo || {}).forEach(function (k) {
      var h = s.aiNo[k], c = h === 2 ? (s.entries || []).filter(function (e) { return e && e.ren && U.norm(e.ren) === k; }) : [];
      o[k] = h && typeof h === 'object' ? { said: String(h.g || '') } : c.length ? { to: c[0].name, q: c.reduce(function (l, e) { return l.concat(L.quotesOf(e).map(function (w) { return w.q; })); }, []) } : 1;
    });
    return o;
  }
  // 뺀 이름이라 넣지 않을 것인가. 어떤 말을 그 이름으로 짐작한 것을 뺐으면, 그 이름을 제대로 부른 운동은 받는다. 이름을 불러서 올라온 운동을 뺐으면 다른 대목에서 나와도 받지 않는다
  function isNo(s, p) {
    var k = U.norm(p.name), h = (s.aiNo || {})[k], v = p.ai || p;
    if (h === 2) return !(s.entries || []).some(function (e) { return e && e.ren && U.norm(e.ren) === k; });   // 이름을 고친 카드마저 뺐으면 하지 않은 운동이다
    return !!h && (typeof h !== 'object' || !!v.guess || !v.said || U.norm(v.said) === U.norm(h.g || ''));
  }
  // 빼고 확정한 운동이라도, 그 뒤에 말로 정리하며 새로 말한 문장(recap.add)이 근거이면 다시 묻는다. recap.no = 그 말을 듣고 이미 답한 운동
  function saidAgain(s, k, v) {
    var r = s.recap, q = L.evNorm((v && v.q) || '');
    return !!(v && v.seg === 0 && r && r.add && q.length > 5 && r.add.indexOf(q) >= 0 && !(r.no && r.no[k]));
  }
  function applyAi(s, r) {
    r = r || {};
    var no = s.aiNo || {}, noFb = { w: '', f: '', c: [] }, noEv = { q: '', seg: -1, conf: 'medium', said: '' };
    var had = {}; (s.entries || []).concat((s.ai2 && s.ai2.suspects) || []).forEach(function (e) { if (e && e.name) had[U.norm(e.name)] = 1; });   // 이번 답이 오기 전부터 따로 있던 이름
    var old = {}, outs = [], lost = [], gone = [], act = document.activeElement, onE = (act && act.getAttribute && act.getAttribute('data-e')) || '', ed = s.edited || {};
    var was = (s.entries || []).map(function (e) { if (e) delete e.sq; return e && e.id; });   // 답이 오기 전의 차례(id). sq 는 지난 답에서의 차례라 지운다
    // 앱이 넣어 둔 수업 사진은 확인하지 않은 제안에서 꺼내 두었다가 새 결과에 맞춰 다시 넣는다: 사진 때문에 하지 않은 운동의 카드가 남지 않게
    (s.entries || []).forEach(function (e) { if (e && e.src === 'ai' && e.need && !e.touched) L.freeShots(s, e); });
    // 지난 정리가 제안했고 아직 확인하지 않은 운동은 새 결과로 바꾼다. 손으로 넣은 줄을 바꾼 제안은 그 모습으로 되돌리고, 손댄 제안과 지금 그 카드의 칸에 글을 치고 있는 제안은 그대로 남긴다.
    s.entries = (s.entries || []).filter(function (e) {
      if (!(e.src === 'ai' && e.need)) return true;
      if (e.touched || (e.id && e.id === onE)) return true;
      gone.push(lostRow(s, e));
      if (e.was) { unNeed(e); return true; }
      lost.push(e.name); outs.push(e); if (!old[U.norm(e.name)]) old[U.norm(e.name)] = e;
      return false;
    });
    // 이름 하나에 카드 하나: 한 운동 → 맞음을 기다리는 카드 → 그 밖의 줄 차례로 짝을 찾는다
    var have = {}, held = [], tell = [], find = matcher(s.entries.slice(), r);   // find = 이번 답이 오기 전부터 있던 카드에서 찾는다. held = 카드로 올리지 않고 물을 것, tell = 알릴 말
    s.entries.forEach(function (e) { var k = U.norm(e.name); if (k && !have[k]) have[k] = sameEntry(s, k); });
    (r.exercises || []).concat(r.suspects || []).forEach(function (p) { var k = p && p.name ? U.norm(p.name) : ''; if (k && s.susAsk && s.susAsk[k] && saidAgain(s, k, p.ai || p)) delete s.susAsk[k]; });
    (r.exercises || []).forEach(function (p, sq) {
      if (!p || !p.name) return;
      if (p.sq != null) sq = p.sq;
      var k = U.norm(p.name), on = have[k] || find.name(p.name) || find.again(p), rows = find.rows(p), l = rows, c = null, w, off, one;
      if (!on) {
        // 모은 줄 가운데 이미 있는 카드의 것을 덜어 낸다: 모은 채로 보면 나머지 세트까지 그 카드의 것이 되어 사라지거나, 그 카드의 세트가 새 카드에 또 들어간다
        l = rows.filter(function (t) { var e = find.call(p.name, t); c = c || e; return !e; });
        w = find.was(p.name); if (w && !w.need && !perf(w)) w = null;
        // 이름을 고친 카드(w)의 예전 이름이다. 그 카드의 자리가 아닌 줄은 정말 그 운동일 수도, 그 카드의 다른 대목일 수도 있다
        if (l.length && w) { off = apart(w, rows); l = l.filter(function (t) { return off.indexOf(t) >= 0; }); c = w; }
        if (!l.length) on = c;
        else {
          if (l.length < rows.length) p = withRows(p, l);
          // 이미 있는 카드와 같은 운동일 수 있으면(이름을 고친 카드이거나, 같은 자리에서 같은 숫자를 들은 카드) 카드로 올리지 않고 묻는다
          one = w || find.spot(p.name, l);
          if (one && !isNo(s, p)) {
            held.push({ name: p.name, part: p.part, why: (w ? '이름을 고친 ' : '이미 있는 ') + one.name + L.josa(one.name, '과', '와') + ' 같은 운동일 수 있음', one: one.name, q: l[0].q, seg: l[0].seg, said: l[0].said, unit: p.unit, sets: p.sets, fb: p.fb, sq: sq, miss: p.ai && p.ai.miss, guess: p.ai && p.ai.guess });
            return;
          }
        }
      }
      if (!k || isNo(s, p) || (s.susAsk && s.susAsk[k] === 2 && !(on && (on.need || perf(on))))) return;   // 트레이너가 아님이라고 했거나 빼고 확정한 이름은 다시 제안하지 않는다
      if (no[k] === 2 && !on) delete no[k];   // 이름을 고친 카드와 따로 그 운동을 했다
      var ex = on, fb = p.fb && typeof p.fb === 'object' ? p.fb : noFb, ev = p.ai && typeof p.ai === 'object' ? p.ai : noEv;
      if (ex) {
        if (ex.sq == null) ex.sq = sq;
        // 손댄 채 확인을 기다리던 제안: 근거와, 트레이너가 고치지 않은 피드백만 새것으로. 말로 정리한 숫자가 적어 둔 숫자와 다르면 카드에서 묻는다
        if (ex.need) { if (ev.seg === 0 && ex.touched && has(L, 'saidSets')) askSay(s, ex, Object.assign({ q: ev.q }, L.saidSets(L.filledSets(ex), ex.unit, p, ev.q)));
          // 다른 대목에서 한 번 더 나온 줄은 근거로 삼지 않고 세트를 더할지 묻는다(아래 askMore)
          l = rows.filter(function (x) { return !find.ext(ex, x); });
          if (l.length) ex.ai = l.length < rows.length ? withRows(p, l).ai : ev;
          if (!ex.fbEd && (!hasFb(ex) || hasFb({ fb: fb }))) ex.fb = fb; return; }
        // 이미 한 운동으로 확인된 것: 피드백이 비어 있을 때만 채운다(트레이너가 일부러 지운 피드백은 비워 둔다). 숫자 없이 완료만 눌러 둔 줄인데 무게·횟수를 들었으면 버리지 않고 제안으로 바꿔 묻는다
        if (perf(ex) && !(bareRow(ex) && L.filledSets({ sets: p.sets || [] }).length)) { if (!hasFb(ex) && !ex.fbEd) { ex.fb = fb; if (!ex.ai) ex.fbAi = {}; } return; }
        // 완료한 세트가 없는 줄(손으로 넣은 것): 카드를 하나 더 만들지 않고 그 줄을 제안으로 바꾼다. 처음으로 녹음에서 찾은 것이면 놓여 있던 자리(하기 전에 미리 넣어 둔 자리일 수 있다)가 아니라 한 차례를 따른다
        if (!ex.ai && !ed.order) was[was.indexOf(ex.id)] = null;
        toNeed(ex, p.sets, p.unit, ev, fb); return;
      }
      // 같은 운동을 지난 정리도 제안했으면 그 기록(id)을 이어 쓴다: 화면에 남은 카드의 칸이 없는 운동을 가리키지 않게
      var e = Object.assign(old[k] || { id: p.id || U.uid('e') }, { name: String(p.name).slice(0, 40), part: p.part || '기타', unit: p.unit || 'rep', sets: aiSets(p.sets), note: p.note || '', src: 'ai', aiNew: true, need: true, ai: ev, fb: fb, sq: sq });
      s.entries.push(e); have[k] = e;
    });
    s.entries.forEach(function (e) { if (e.need || perf(e)) askMore(e, find.extra(e), find, tell); });   // 카드에 없는 세트를 말한 대목이 있으면 더할지 묻는다
    // 이번 결과에 없지만 트레이너가 사진·영상을 찍어 둔 제안은 카드째로 남겨 다시 묻는다(찍은 것이 말없이 없어지지 않게)
    Object.keys(old).forEach(function (k) { var e = old[k]; if ((e.media || []).length && !have[k] && !isNo(s, e)) { s.entries.push(e); have[k] = e; } });
    // 그래도 빠진 제안의 사진(그 칸에서 찍었거나 손으로 옮긴 것): 이름이 같은 카드가 따로 있으면 그 카드로 옮기고(여섯 개까지), 없으면 수업 사진으로 돌린다
    outs.forEach(function (e) {
      var l = (e.media || []).filter(Boolean), to = have[U.norm(e.name)]; if (!l.length || s.entries.indexOf(e) >= 0) return;
      e.media = [];
      if (to && s.entries.indexOf(to) >= 0) to.media = (to.media || []).concat(l.splice(0, Math.max(0, L.SHOTS - (to.media || []).length)));
      l.forEach(function (x) { delete x.au; x.own = 1; }); if (l.length) L.picAdd(s, l);
    });
    L.orderEntries(s, was);   // 수업에서 한 차례대로 놓는다(이미 확인한 운동끼리의 차례는 처음 한 번만 정한다)
    L.placeShots(s);
    // 손으로 넣은 운동에 대한 피드백
    (r.fbManual || []).forEach(function (x) { var ex = x && have[U.norm(x.name)]; if (ex && perf(ex) && !hasFb(ex) && !ex.fbEd && x.fb && typeof x.fb === 'object') { ex.fb = x.fb; ex.fbAi = {}; } });   // fbAi: AI가 쓴 피드백이라는 표시(composeAi 가 지운 운동을 말하는 줄을 뺄 수 있게)
    // 이미 확인했거나 손으로 적은 운동의 숫자를 말로 정리하며 다르게 말한 것: 기록은 그대로 두고 카드에서 묻는다
    (r.diff || []).forEach(function (x) { var ex = x && have[U.norm(x.name)]; if (ex && !ex.need && perf(ex)) askSay(s, ex, x); });
    // 답하지 않은 채 이번 결과에서 빠진 운동(gone)과, 앞에서 그렇게 두었는데 아직 답하지 않은 것. 이번 결과에 이름이 같거나 한쪽에 들어 있는 운동이 있으면 빠진 것이 아니다
    var sus = (r.suspects || []).filter(function (x) { var k = x && x.name ? U.norm(x.name) : '', on = have[k] || (k && (find.name(x.name) || find.call(x.name, x))), w = k && !on && find.was(x.name); if (w && !apart(w, find.rows(x)).length) on = w; return k && !isNo(s, x) && !(s.susAsk && s.susAsk[k] === 2) && !(on && (on.need || perf(on))); });   // 이미 카드에 있는 운동을 한 번 더 묻지 않는다
    held.forEach(function (x) { var k = U.norm(x.name); if (have[k] || (s.susAsk && s.susAsk[k] === 2) || sus.some(function (y) { return U.norm(y.name) === k; })) return; delete no[k]; sus.push(x); });
    gone.forEach(function (x) { if (s.susAsk) delete s.susAsk[U.norm(x.name)]; });
    var now = s.entries.filter(function (e) { return e.need || perf(e); }).concat(sus), asked = s.susAsk || {};
    // 앞선 정리가 확신하지 못해 물으려던 운동도 무게·횟수까지 들었으면 같다. 빼기로 한 것(asked 2)과 오늘 한 운동이 아닌 것으로 읽은 이름은 이어 가지 않는다
    var kept = ((s.ai2 && s.ai2.suspects) || []).filter(function (x) {
      if (!x || !x.name || asked[U.norm(x.name)] === 2) return false;
      if (x.q && x.seg < 0 && !x.old && !x.want) return false;   // 근거라던 문장이 받아쓴 글에 없던 것: 새 정리에서도 나오지 않았으니 하지 않은 운동이다
      return x.lost ? x.lost === 1 : L.filledSets(x).length > 0 && !notToday(x);
    }).map(function (x) { x = x.lost ? x : Object.assign({}, x, { lost: 1, why: '앞선 정리에서 확신하지 못한 운동인데 이번 정리에서는 나오지 않았습니다' }); delete x.sq; return x; });
    gone.concat(kept).forEach(function (x) {
      var k = U.norm(x.name);
      // 추가를 눌렀던 운동을 새 답이 오늘 한 것이 아니라고 읽어도 접힌 목록에만 두지 않고 다시 묻는다
      if (x.want) { var keep = function (e) { return !(U.norm(e.name) === k && notToday(e)); }; sus = sus.filter(keep); now = now.filter(keep); }
      if (!k || isNo(s, x) || now.some(function (e) { var n = U.norm(e.name); return n === k || L.nameKey(n) === L.nameKey(k) || (!had[n] && !notToday(e) && renamed(e, x)); }) || sus.some(function (e) { return U.norm(e.name) === k; })) return;
      sus.push(x); lost = lost.filter(function (n) { return U.norm(n) !== k; });
    });
    // 앞에서 일지에 올랐던 이름(seen)과 이번에 빠진 제안, 트레이너가 뺀 운동의 이름을 이어 적는다: 그 운동을 말하는 문장과 계획이 남지 않는다.
    // 이번에 더 긴 이름(바벨 스쿼트)으로 정리된 운동의 짧은 이름(스쿼트)은 빠진 것이 아니다.
    var seen = ((s.ai2 && s.ai2.seen) || []).concat(lost).filter(function (n) { var k = U.norm(n); return k && !s.entries.some(function (e) { return U.norm(e.name).indexOf(k) >= 0; }) && !sus.some(function (x) { return x.lost && U.norm(x.name) === k; }); }).concat(goneOf(s));
    // 다른 이름의 카드와 겹칠 수 있는 항목: twin = 같은 대목이 그 카드에도 있다 · one = 같은 운동일 수 있다. 둘 다 하나씩 보고 고르게 한다
    sus.forEach(function (x) {
      var t = spotOf(s, x), o = t || notToday(x) ? null : oneOf(s, x) || (held.indexOf(x) >= 0 ? { name: x.one } : null);
      if (t) x.twin = t.name; else delete x.twin;
      if (o) x.one = o.name; else delete x.one;
    });
    s.ai2 = {
      v: 2, q: r.quality || '', why: r.why || '', model: r.model || '', mode: r.mode || '', fell: r.fell || '', at: Date.now(),
      sum: r.sum || [], coach: r.coach || [], hw: r.hw || [], hl: r.hl || [], cond: r.cond || '', said: r.said || [], tnote: r.tnote || '', uncertain: tell.concat(r.uncertain || []).slice(0, 8),
      suspects: sus, seen: seen
    };
    s.uncertain = s.ai2.uncertain;
    // 고치지 않은 칸에 남은 글은 지난 정리(1.7 이 쓴 것 포함)의 것이다. 비우고 새 결과로만 채운다(빈 칸은 organize 끝의 fallbackDraft 가 규칙으로 채운다)
    TEXT_F.forEach(function (f) { if (!ed[f]) s[f] = ''; });
    composeAi(s);
    s.aiState = 'ok'; s.aiAt = Date.now(); s.aiTx = (s.tx || []).length; s.aiErr = ''; s.aiTry = 0;
    return s;
  }
  // ---- 말로 정리한 숫자가 기록과 다를 때(e.say): 카드에서 고르게 한다. "기록 그대로 두기"는 그 숫자에 대한 답으로 적어 둔다(e.sayNo)
  // x = { unit, sets, bare, q }. 말로 정리한 뒤에 손으로 적은 숫자는 묻지 않는다: 말로 정리를 반영한 순간의 숫자(recap.rec)와 지금이 다르면 그 뒤에 적은 것이다.
  function askSay(s, e, x) {
    if (!x || x.bad || !x.sets || !x.sets.length || !has(L, 'numSig')) return;
    var sig = L.numSig(e), rec = recapRec(s, x.q);
    if ((rec && rec[e.id] !== sig) || e.sayNo === L.numSig(x)) return;
    e.say = { unit: x.unit, sets: x.sets.map(function (t) { return { w: t.w, r: t.r }; }), q: String(x.q || ''), was: sig };
    if (x.bare) e.say.bare = 1;
  }
  // 이미 있는 운동이 녹음의 다른 대목(rows)에서 한 번 더 나왔다: 숫자를 스스로 바꾸지 않고 카드에서 세트를 더할지 묻는다(e.again). 말로 고친 숫자(e.say)와는 따로 묻는다.
  // 그대로 두기로 답한 대목(e.moreNo)은 옆 문장으로 다시 나와도 묻지 않는다
  function askMore(e, rows, find, tell) {
    var open = (L.againDiff(e) || {}).from || [], u = L.filledSets(e).length ? e.unit || 'rep' : '', kept = L.objs(e.moreNo), no = L.pairRows(kept, rows, 1), more = [], got = {}, at;
    rows = rows.filter(function (x, i) { return no[i] < 0; }); at = L.pairRows(open, rows, 0);
    // 받아쓴 글에서 찾지 못한 문장이라도, 묻고 있거나 답한 대목과 숫자가 같으면 그 대목이다
    var known = function (x) { return x.seg < 0 && open.concat(kept).some(function (y) { return L.sameNums(y.sets, x.sets); }); };
    rows.forEach(function (x, i) {
      var un = x.unit || 'rep';
      if (x.ok === 0) { if (at[i] < 0 && !known(x)) tell.push(L.weakNote(e.name, un, x.sets)); return; }
      u = u || un; if (un !== u) { tell.push(L.unitNote(e.name, un, x.sets)); return; }
      if (at[i] >= 0) got[at[i]] = 1;
      more.push({ q: x.q, seg: x.seg, said: x.said, unit: u, sets: L.onlyNums(x.sets).slice(0, 10) });
    });
    // 앞선 정리에서 물었는데 답하지 않은 대목은 이번 답에 나오지 않아도 이어서 묻는다. 이번 답이 그 대목을 다른 운동으로 읽었으면 그 운동에서 묻는다
    open = open.filter(function (x, i) { return !got[i] && !find.other(e.name, x); }).concat(more);
    if (open.length) e.again = { unit: u || open[0].unit || 'rep', from: open, n: L.filledSets(e).length }; else delete e.again;
  }
  // 그 문장이 처음 들어온 말로 정리 때 적혀 있던 숫자들 { 운동 id: 숫자 }. 모르면 null
  function recapRec(s, q) {
    var r = s.recap, k = has(L, 'evNorm') ? L.evNorm(q) : '', l = r ? (r.h || []).concat([{ t: r.t, rec: r.rec }]) : [];
    for (var i = 0; i < l.length; i++) if (k && L.evNorm(l[i].t).indexOf(k) >= 0) return l[i].rec || null;
    return (r && r.rec) || null;
  }
  function sayList(s) { return has(L, 'sayDiff') ? (s.entries || []).filter(function (e) { return !!L.sayDiff(e); }) : []; }
  function saySet(s, e, use) {
    var a = e.say; if (!a) return;
    sayDone(s, e, a);
    if (use) {
      var done = L.filledSets(e).filter(function (x) { return x.done; }), left = e.need || a.sets.length !== done.length ? [] : L.filledSets(e).filter(function (x) { return !x.done; });
      e.sets = a.sets.map(function (x) { return { w: x.w, r: x.r, done: !e.need }; }).concat(left);
      e.unit = a.unit || e.unit;
      // 녹음에서 찾은 자리도 남긴다: 다시 정리했을 때 그 대목을 한 번 더 한 것으로 묻지 않게
      if (e.ai && a.q) e.ai = Object.assign({}, e.ai, { q: a.q, seg: 0, sets: L.onlyNums(a.sets), more: L.quotesOf(e).filter(function (x) { return x.seg !== 0; }) });
    } else e.sayNo = L.numSig(a);
    delete e.say; e.touched = true;
  }
  function againList(s) { return has(L, 'againDiff') ? (s.entries || []).filter(function (e) { return !!L.againDiff(e); }) : []; }
  // 한 번 더 나온 세트를 더할지에 대한 답. 그대로 두기로 한 대목은 적어 두고(e.moreNo) 다시 묻지 않는다
  function againSet(s, e, use) {
    var d = L.againDiff(e), say = L.sayDiff(e), l;
    if (d) {
      l = d.from.map(function (x) { return Object.assign(evOf(x), { unit: d.unit }); });
      sayDone(s, e, { sets: d.sets });
      if (use) {
        e.sets = L.filledSets(e).concat(d.sets.map(function (x) { return { w: x.w, r: x.r, done: !e.need }; })).slice(0, 20); e.unit = d.unit || e.unit;
        e.ai = Object.assign({}, e.ai, { more: L.objs(e.ai && e.ai.more).concat(l) });
        if (say) e.say.was = L.numSig(e);   // 말로 고친 숫자는 아직 묻는 중이다
      } else e.moreNo = L.objs(e.moreNo).concat(l).slice(-20);
      e.touched = true;
    }
    delete e.again;
  }
  // 어느 숫자가 맞는지 골랐으면, 같은 것을 확인해 달라던 AI의 줄(그 운동의 이름과 기록에 없던 말한 숫자가 함께 든 것)도 끝난 것이다. 다른 운동이나 몸 상태를 말하는 줄은 둔다
  function sayDone(s, e, a) {
    var nums = function (sets) { var o = {}; o[sets.length] = 1; sets.forEach(function (x) { [x.w, x.r].forEach(function (v) { v = U.num(v); if (v != null) o[Math.round(v * 100) / 100] = 1; }); }); return o; };
    var rec = nums(L.filledSets(e)), odd = Object.keys(nums(a.sets)).filter(function (n) { return !rec[n]; }), k = L.evNorm(e.name);
    var said = nums(a.sets), own = Object.keys(rec).filter(function (n) { return !said[n]; }), any = function (l, h) { return l.some(function (v) { return h[v]; }); };
    var rest = (s.entries || []).map(function (x) { return x === e ? '' : L.evNorm(x.name); }).filter(function (n) { return n && n !== k; });
    var left = function (t) {
      var n = L.evNorm(t), has1 = L.numsIn(t);
      return n.indexOf(k) < 0 || rest.some(function (x) { return n.indexOf(x) >= 0; }) || L.HEALTH_RE.test(String(t)) || !((any(odd, has1) && any(own, has1)) || (a.bare && /맨몸/.test(t)));   // 말한 숫자와 기록의 숫자를 함께 적은 줄만 이 물음이다
    };
    [s, s.ai2].forEach(function (x) { if (x && Array.isArray(x.uncertain)) x.uncertain = x.uncertain.filter(left); });
  }
  var sayAt = 0;
  function sayAct(el, use, more) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e || s.status !== 'draft') return;
    if (Date.now() - sayAt < 300) return;   // 두 번 톡톡 누르면 밑에서 올라온 다음 카드까지 바뀌지 않게
    sayAt = Date.now();
    if (!(more ? L.againDiff(e) : L.sayDiff(e))) { refreshEntries(s); return; }
    (more ? againSet : saySet)(s, e, use); afterConfirm(s, use && numPlan(s, e));
    toast(use ? e.name + (more ? ' 기록에 세트를 더했습니다.' : ' 기록을 말한 숫자로 바꿨습니다.') : e.name + ' 기록을 그대로 두었습니다. 같은 ' + (more ? '부분은' : '숫자는') + ' 다시 묻지 않습니다.', '', 3000);
    if (use) tellNum(s, e);   // 직접 쓴 글에 고치기 전 숫자가 남아 있으면 알린다
  }
  A.sayUse = function (el) { sayAct(el, true); };
  A.sayKeep = function (el) { sayAct(el, false); };
  A.againUse = function (el) { sayAct(el, true, true); };
  A.againKeep = function (el) { sayAct(el, false, true); };
  // 이 회원이 이 수업 말고 실제로 한 운동의 이름, 최근 것부터
  function doneNames(s) {
    var seen = {}, out = [];
    M.sessionsOf(s.memberId).slice(0, 40).forEach(function (x) { if (x.id !== s.id) perfEntries(x).forEach(function (e) { var k = U.norm(e.name); if (k && !seen[k]) { seen[k] = 1; out.push(e.name); } }); });
    return out;
  }
  function memoTexts(s) { return (s.memos || []).map(function (x) { return x && x.text; }).filter(Boolean); }
  function organizeInput(s) {
    var m = M.member(s.memberId) || {}, ho = healthOk(m), no = noWhy(s);
    // 건강 내용 기록에 동의하지 않은 회원: 건강 내용이 든 메모와 종목 메모는 보내지 않는다
    var sick = function (t) { return !ho && L.HEALTH_RE.test(String(t || '')); };
    var full = function (k) { var x = L.matchExercise(k); return x && U.norm(x.n) === k ? x.n : k; };   // 뺀 이름은 띄어쓰기 없이 적어 두었으므로 목록의 표기로 보낸다
    var o = {
      lesson: { date: U.ymd(s.startAt), minutes: Math.max(0, Math.round(((s.endAt || Date.now()) - s.startAt) / 60000)), session_no: M.lessonNo(s).no },
      health_consent: ho,
      segments: segmentsOf(s),
      recap: String((s.recap && s.recap.t) || '').trim(),
      manual_entries: perfEntries(s).filter(function (e) { return !bareRow(e); }).map(function (e) { return { name: e.name, unit: e.unit || 'rep', sets: L.filledSets(e).filter(function (x) { return x.done; }).map(function (x) { return { w: x.w, r: x.r }; }), note: sick(e.note) ? '' : e.note || '' }; }),
      memos: memoTexts(s).filter(function (t) { return !sick(t); }),
      rejected: Object.keys(no).map(function (k) { var w = no[k]; return w === 1 ? full(k) : full(k) + (w.to ? '(' + w.to + L.josa(w.to, '으로', '로') + ' 이름을 고친 대목만)' : w.said ? '(“' + w.said + '”' + L.josa(w.said, '이라고', '라고') + ' 들린 대목만)' : '(이름을 부르지 않은 대목만)'); }),
    }, mid = NG.Mid.notes(s);
    if (mid) o.notes = mid;   // 수업 중간 정리의 메모
    return hideName(m, Object.assign(o, nameRefs(s)));
  }
  // 잘못 적힌 운동 이름을 바로잡을 때 견주어 볼 이름들(이 회원이 해 온 운동, 이 센터에서 쓰는 이름)과, 받아쓰기가 전에 잘못 적은 말
  NG.Mid.on = function () { onRecState(); };   // 중간 정리의 답이 오면 녹음 줄을 다시 그린다
  function nameRefs(s) { return { known_names: has(L, 'aiNames') ? L.aiNames(doneNames(s), NG.Look.people()) : [], misheard: heardPairs() }; }
  // 받아쓰기가 전에 잘못 적은 말과 그때의 맞는 이름: 이 폰에서 이름을 고친 카드(최근 것부터), 센터에서 배운 것, 앱에 적어 둔 본보기. 한 번 고친 것도 다음 수업부터 바로 쓴다
  function heardPairs() {
    var seen = {}, out = [], who = NG.Look.people();
    function add(h, n) { var k = U.norm(h); if (!k || !n || seen[k] || k === U.norm(n) || out.length >= 80) return; seen[k] = 1; out.push({ heard: String(h).slice(0, 40), name: n }); }
    S.sessions.filter(function (x) { return x.status === 'done' && !x.imp && (x.entries || []).some(function (e) { return e && e.ren && e.ai && e.ai.said; }); }).sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, 40).forEach(function (x) {
      perfEntries(x).forEach(function (e) { if (e.ren && e.ai && e.ai.said && !L.known(e.ai.said) && L.heardOk(e.ai.said, who) && L.heardOk(e.name, who)) add(e.ai.said, e.name); });   // 목록에 있는 이름으로 또렷이 들렸는데 고친 것은 다른 운동을 한 것이다: 그 짝을 다른 수업에 알려 주지 않는다
    });
    if (has(L, 'learnedFix')) L.learnedFix().slice(0, 60).forEach(function (p) { add(p[0], p[1]); });
    (L.HEARD || []).forEach(function (p) { add(p[0], p[1]); });
    return out;
  }
  // 이름을 가리고 보냈으므로, 돌아온 근거 문장(q)은 받아쓴 글에 있는 그대로 되돌려 둔다
  function realQuotes(s, r) {
    var m = M.member(s.memberId);
    if (!m || !m.name || !has(M, 'realQuote')) return r;
    var src = { segs: segmentsOf(s), recap: String((s.recap && s.recap.t) || ''), memos: memoTexts(s) };
    (function walk(x) {
      if (!x || typeof x !== 'object') return;
      if (typeof x.q === 'string') x.q = M.realQuote(m.name, x.q, src);
      Object.keys(x).forEach(function (k) { walk(x[k]); });
    })(r);
    return r;
  }
  // 동의 전(또는 철회한 뒤)이면 보내지 않고 규칙으로 만든 초안만 쓴다. 전에 AI가 정리한 내용이 있으면 그대로 둔다.
  function noAi(s) {
    if (recOk(M.member(s.memberId))) return false;
    s.aiState = s.ai2 ? 'ok' : 'nocs'; s.aiErr = ''; s.aiTry = 0;
    return true;
  }
  // 연결이 끊기거나 서버가 붐벼 마치지 못한 정리는 저절로 다시 한다. 예전 모델이 대신 정리하지 않으므로(ai.js 의 ladder) 새 모델이 끝낼 때까지 모두 AI_TRY 번 묻는다.
  // 끊긴 것은 곧바로 다시 하면 대개 된다: 다른 앱에 다녀왔거나 와이파이에서 휴대폰 망으로 바뀐 때다. 붐빈 것은 조금 더 기다린다.
  // 웹에서는 보고 있지 않은 화면의 요청이 또 끊기므로 화면을 다시 볼 때까지 기다린다(마이크를 열어 둔 동안에는 끊기지 않는다). 화면을 다시 열 때·인터넷이 돌아올 때·앱을 다시 열 때는 recoverAi 가 이어서 한다.
  var AI_TRY = 5, AI_GAP = { net: [3, 20, 60, 120], busy: [30, 60, 120, 240] };   // 몇 번째 실패 뒤에 몇 초를 기다리는가
  function offScreen() { return !Nat && document.visibilityState === 'hidden' && !holding(); }
  function retryLater(sid, n, busy) {
    setTimeout(function () {
      var s = M.session(sid);
      if (s && s.status === 'draft' && s.aiState === 'wait' && !ui.orgBusy[sid] && (s.aiTry || 0) < AI_TRY && !offScreen()) organize(sid);
    }, 1000 * AI_GAP[busy ? 'busy' : 'net'][Math.max(1, Math.min(4, n)) - 1]);
  }
  // 정리를 저장 서버에도 맡겨 둔다: 앱을 나가 소식이 끊기면 서버가 이어서 묻고, 다시 열면 그 답을 받는다(ai.js 의 jobPost). 보낼 내용이 앞서 맡긴 것과 같으면(old) 그 답부터 찾는다.
  // 맡긴 일의 이름에는 내용의 표식(h)이 들어간다: 인터넷이 끊긴 사이에 말로 정리하기나 메모를 더했으면, 서버가 예전 글로 만든 답이 새 내용의 답으로 들어오지 않는다
  // 받아쓴 글을 잠시 서버에 두는 일이라 일지 확인 기록과 같은 동의(6판)를 받은 수업에서만 한다. cp = 서버가 알린 기능
  function jobOf(s, input, cp, tk) {
    if (!has(AI, 'jobV') || !(cp && cp.at)) return null;   // 어떤 서버인지 모른다: 앞서 맡긴 것은 그대로 둔다
    if (!AI.jobV() || !M.lookOk(M.member(s.memberId), s)) { M.dropJob(s); return null; }
    var sid = s.id, h = U.hash(JSON.stringify([input.segments, input.recap, input.manual_entries, input.memos, input.rejected])), old = s.job === h;
    if (!old) M.dropJob(s);   // 그사이 내용이 달라졌다: 예전 내용으로 맡긴 것의 답은 쓰지 않는다
    s.job = h; M.putSession(s);
    return {
      id: sid + '-' + h, old: old,
      gone: function () { var x = M.session(sid); return !x || x.status !== 'draft' || ui.orgBusy[sid] !== tk || !recOk(M.member(x.memberId)); },
      tell: function (on) { ui.jobOn[sid] = on; var x = M.session(sid); if (x && cur.name === 'review' && cur.id === sid) aiCard(x); }
    };
  }
  async function organize(sid) {
    var s = M.session(sid); if (!s || ui.orgBusy[sid]) return;
    if (s.status !== 'draft') return;   // 확정한 일지는 '다시 고치기'로 연 뒤에만 정리한다
    // 이번 정리의 표. 기다리는 사이에 확정하면 표가 지워지고(doFinalize), 늦게 온 결과는 — 다시 고치기로 열었더라도 — 쓰지 않는다.
    var tk = ui.orgBusy[sid] = { at: Date.now() }, ok = false, nTx = 0, cp = null, later = false;
    delete ui.jobOn[sid];
    try {
      if (noAi(s)) return;
      s.aiState = 'wait'; onRecState();
      await waitPending(sid, Nat ? 300000 : 60000);   // 설치형 앱은 수업 전체가 한꺼번에 밀려 있을 수 있다
      s = M.session(sid); if (!s || s.status !== 'draft' || ui.orgBusy[sid] !== tk) return;
      if (noAi(s)) return;   // 기다리는 사이에 동의를 철회했다
      var input = organizeInput(s);
      nTx = (s.tx || []).length;
      if (!input.segments.length && !input.recap && !input.manual_entries.length && !input.memos.length) { s.aiState = 'empty'; return; }
      if (!AI.available() || !has(AI, 'organize')) { s.aiState = 'fail'; s.aiErr = 'AI 서버 설정을 찾지 못했습니다.'; return; }
      // 인터넷이 없으면 부르지 않고 기다린다(몇 번을 거쳐도 다시 시도한 횟수로 쌓지 않는다. 1 은 화면에 '연결되면 다시 시도'를 보이기 위한 값). 연결되면 online 신호에서 recoverAi 가 이어서 한다.
      if (g.navigator && navigator.onLine === false) { s.aiTry = Math.max(1, s.aiTry || 0); s.aiErr = '인터넷 연결이 없습니다.'; delete s.aiBusy; return; }
      s.aiState = 'run'; s.aiErr = ''; delete s.aiBusy; M.putSession(s); refreshReview(s);
      try { if (has(AI, 'capsLoad')) cp = await AI.capsLoad(); } catch (e0) { }
      if (noAi(s)) return;
      var r = await AI.organize(input, s.startAt, hideName(M.member(s.memberId) || {}, noWhy(s)), jobOf(s, input, cp, tk));
      s = M.session(sid); if (!s || s.status !== 'draft' || ui.orgBusy[sid] !== tk) return;   // 기다리는 사이에 확정했으면 확정한 내용을 바꾸지 않는다
      if (noAi(s)) return;
      applyAi(s, realQuotes(s, r));
      s.aiTx = nTx;
      if ((s.tx || []).slice(nTx).some(function (x) { return x && realTx(x.t); })) s.aiLate = true; else { delete s.aiLate; s.aiTx = (s.tx || []).length; }
      ok = true;
    } catch (e) {
      s = M.session(sid);
      if (s && s.status === 'draft' && ui.orgBusy[sid] === tk && !noAi(s)) {   // 기다리는 사이에 동의를 거두었으면 실패가 아니다
        // 다시 하면 될 일(e.net · e.busy)만 저절로 다시 한다. 답은 받았는데 앱이 넣다가 난 오류까지 되풀이하면 같은 값만 여러 번 든다
        s.aiErr = (e && e.message) || 'AI 호출 실패'; delete s.aiBusy;
        if (e && !e.budget && (e.net || e.busy)) {
          later = true;   // 맡겨 둔 것은 그대로 둔다: 저절로 다시 하거나 "다시 시도"를 누를 때 서버가 이미 끝냈을 수 있다
          s.aiTry = (s.aiTry || 0) + 1; s.aiState = s.aiTry < AI_TRY ? 'wait' : 'fail';
          if (!e.net) s.aiBusy = 1;   // 기다리는 까닭을 화면에 가려 적는다(끊김 · 붐빔)
          if (s.aiState === 'wait') retryLater(sid, s.aiTry, !e.net);
        } else s.aiState = 'fail';
      }
    } finally {
      s = M.session(sid);
      if (ui.orgBusy[sid] === tk) {
        delete ui.orgBusy[sid];
        if (s) {
          if (!later && s.aiState !== 'wait') { delete ui.jobOn[sid]; M.dropJob(s); }
          if (s.status === 'draft') { fallbackDraft(s); prunePlan(s); rulePlan(s); s.aiSg = actSig(s); }
          else if (s.aiState === 'wait' || s.aiState === 'run') s.aiState = s.ai2 ? 'ok' : '';
          syncPlan(s); M.putSession(s); refreshReview(s);
          if (s.aiState !== 'wait' && s.aiState !== 'run') NG.Look.sync(true);
        }
        if (s && ui.orgAgain[sid]) { delete ui.orgAgain[sid]; if (s.status === 'draft') organize(sid); }
        else if (s && s.status === 'draft' && s.aiState !== 'wait' && (s.aiLate || NG.pendingOf(sid))) lateWatch(sid);   // 정리하는 사이에 온 글이 있으면 여기서 바로 이어서 정리하기도 한다
        if (s && ok && !ui.orgBusy[sid]) {
          // 지난 정리로 만들던 계획이 아직이면 그것은 버리고 새 기록으로 만든다
          if (ui.planBusy[sid] && !(s.edited && s.edited.next)) { delete ui.planBusy[sid]; s.planState = ''; }
          planAi(sid);
        }
      }
    }
  }
  // ---- 다음 수업 계획(따로 부른다. 검토 화면을 막지 않고, 그동안은 규칙으로 만든 초안이 보인다)
  function rulePlan(s) {
    // 규칙으로 만든 초안은 오늘 한 운동이 바뀌면 다시 만든다. 직접 고쳤거나 AI가 만든 계획은 그대로 둔다.
    if (s.imp || s.status !== 'draft' || (s.next && s.next.by === 'ai')) return false;
    if (s.edited && s.edited.next) return didNote(s);
    s.next = draftPlan(s, s.next && s.next.focus);
    return true;
  }
  // 직접 고친 계획의 줄은 그대로 두되, 앱이 붙인 "지난 수업에서 하지 못함"은 그 운동을 오늘 한 것으로 확인하면 지운다
  function didNote(s) {
    var ch = false;
    ((s.next && s.next.items) || []).forEach(function (it) {
      if (!it || !it.carry || !perfEntries(s).some(function (e) { return U.norm(e.name) === U.norm(it.name); })) return;
      delete it.carry; it.note = ''; ch = true;
    });
    return ch;
  }
  // AI 계획은 아직 확인하지 않은 제안까지 보고 만든다. 그 운동을 나중에 아님으로 지우거나 빼고 확정하면 계획에서도 뺀다.
  // 트레이너가 다음에 하자고 말한 운동(ai2.said)과 직접 고친 계획은 그대로 둔다. 남는 운동이 없으면 규칙 초안으로 돌아간다.
  // "하체 운동 (이너타이, 레그 컬)"의 괄호 안이나 "하체 운동"에 붙은 설명("레그 컬로 합니다")이 부른 운동도 다음에 하자고 말한 것이다("런지 말고", "런지보다", "런지는 안 합니다"는 아니다: L.agreed)
  // 이 수업에서 나와 회원에게 이미 저장된 계획(확정했던 일지를 고치는 중)에서도 뺀다: 다음 수업에 하지 않은 운동이 미리 들어가지 않게.
  function prunePlan(s) {
    var p = s.next, m = M.member(s.memberId), np = m && m.nextPlan;
    if (s.imp || s.status === 'live' || (s.edited && s.edited.next)) return false;
    var ok = {}, bad = {}, own = ownFocus(s) != null, told = '';
    ((s.ai2 && s.ai2.said) || []).forEach(function (x) { var k = U.norm(x && x.name); if (!k) return; ok[k] = 1; told += ' ' + L.agreed(String(x.name).replace(/^[^(]*/, '') + '. ' + String(x.detail || '')) + ' . '; });
    (s.entries || []).forEach(function (e) { var k = U.norm(e.name); if (k) ok[k] = 1; });
    Object.keys(s.aiNo || {}).concat(goneOf(s), ((s.ai2 && s.ai2.seen) || []).concat(((s.ai2 && s.ai2.suspects) || []).map(function (x) { return x && x.lost ? x.name : ''; })).map(function (n) { return U.norm(n); })).forEach(function (k) { if (k && !ok[k] && !(told && has(L, 'callsEx') && L.callsEx(told, k))) bad[k] = 1; });
    var bl = Object.keys(bad); if (!bl.length) return false;
    var names = teller(Object.keys(ok), bl);
    function cut(q) {
      var n0 = q.items.length, ch = false;
      q.items = q.items.filter(function (it) { return !bad[U.norm(it && it.name)]; });
      if (q.items.length !== n0) ch = true;
      q.items.forEach(function (it) { if (names(it.note)) { it.note = ''; ch = true; } });
      if (!own && names(q.focus)) { q.focus = ''; ch = true; }
      return ch;
    }
    // (미리보기는 수업을 베낀 것으로 만든다. 그때는 회원 자료를 바꾸지 않는다)
    if (np && np.items && np.from === s.id && M.session(s.id) === s && cut(np)) M.putMember(m);
    // 초안의 규칙 계획은 rulePlan 이 지금 기록으로 다시 만든다
    if (!p || !p.items || (p.by !== 'ai' && s.status !== 'done')) return false;
    var ch = cut(p);
    if (!p.items.length && (ch || s.status === 'draft')) { s.next = s.status === 'done' ? keepFocus(s, L.nextPlanFromSession(s)) : draftPlan(s, ''); if (!ui.planBusy[s.id]) s.planState = ''; ch = true; }
    return ch;
  }
  // 커서가 있어 다시 그리지 못한 칸(id)이 자료로 새로 그린 것(html)과 같은 모습인가. 같으면 못 본 것이 없다
  // 글 칸(textarea)에 적은 글은 값으로 견준다: 화면의 textContent 에는 그릴 때의 글이 남아 있다. 피드백 칸의 접는 줄 이름(피드백 적기 → 피드백)은 적으면 바뀌는 꾸밈이라 견주지 않는다
  function see(x) {
    var c = x.cloneNode(true); [].forEach.call(c.querySelectorAll('textarea, details.fb > summary'), function (n) { n.textContent = ''; });
    return c.textContent + [].map.call(x.querySelectorAll('input, textarea, [aria-pressed]'), function (i) { return i.getAttribute('aria-pressed') || String(i.value).trim(); }).join('|');
  }
  function shown(id, html) {
    var b = $(id), t = document.createElement('div'); if (!b) return true;
    t.innerHTML = html; return see(b) === see(t);
  }
  function planCard(s) {
    if (cur.name !== 'review' || cur.id !== s.id) return;
    if (sheetOpen || typing()) { ui.staleReview = true; if (!inside('plan-edit')) refreshPlan(s); else if (!shown('plan-edit', V.planEditHtml(s))) ui.unseen = true; if (sheetOpen) ui.unseen = true; return; }
    render(true);
  }
  // 계획 칸에 커서가 있는 동안에는 계획을 바꾸지 않는다(보이는 줄과 자료의 줄이 어긋나 다른 운동이 고쳐진다). 직접 고쳤으면 어차피 바꾸지 않으므로 기다리지 않는다.
  async function planFree(sid, force) {
    for (;;) {
      var s = M.session(sid);
      if (!s || cur.name !== 'review' || cur.id !== sid || !inside('plan-edit') || (!force && s.edited && s.edited.next)) return;
      await new Promise(function (ok) { setTimeout(ok, 200); });
    }
  }
  // 계획을 받아 온다. 연결이 끊겼으면 3초 뒤 한 번만 더 묻는다(보고 있지 않은 화면이면 돌아온 뒤에). 그사이 이 계획을 그만두었으면(on 이 거짓) 묻지 않는다.
  // 서버가 붐빈 것은 기다리지 않는다: 규칙으로 만든 계획이 이미 있고, 필요하면 “AI로 다시”를 누르면 된다.
  async function askPlan(input, on) {
    try { return await AI.plan(input); }
    catch (e) {
      if (!e || !e.net || e.budget) throw e;
      await wait(3000);
      while (offScreen() && on()) await wait(1000);
      if (!on()) throw e;
    }
    return AI.plan(input);
  }
  async function planAi(sid, force) {
    var s = M.session(sid); if (!s || s.imp || s.status === 'live' || ui.planBusy[sid]) return;
    if (!force && (s.status !== 'draft' || (s.edited && s.edited.next))) return;
    if (!recOk(M.member(s.memberId))) { if (force) csSheet(M.member(s.memberId), '동의 전이라 AI로 계획을 만들지 않습니다. 동의를 받으면 AI가 만듭니다.', '그동안은 오늘 기록에서 규칙으로 만든 계획을 쓰고, 직접 고칠 수 있습니다.'); return; }
    if (!AI.available() || !has(AI, 'plan') || !has(L, 'planInput')) { if (force) toast('AI 계획을 쓸 수 없는 상태입니다.', 'warn'); return; }
    var today = (s.entries || []).filter(function (e) { return perf(e) || e.need; });
    if (!today.length && !((s.ai2 && s.ai2.said) || []).length) { if (force) toast(V.dayW(s) + ' 한 운동이 없어 AI 계획을 만들 수 없습니다.', 'warn'); return; }
    var tk = ui.planBusy[sid] = { at: Date.now() }, rows = function (s) { return JSON.stringify(((s.next && s.next.items) || []).map(function (it) { return [it.name, it.sets, it.reps, it.w]; })); }, was = rows(s);
    var nums = function (s) { return JSON.stringify((s.entries || []).map(function (e) { return [e.name, (e.sets || []).map(function (x) { return [x.w, x.r]; })]; })); }, num;
    var kept = function (s) { return !!(s.edited && s.edited.next) && (!force || rows(s) !== was); };   // 직접 고친 운동 줄: AI 계획으로 바꾸지 않는다(“AI로 다시”를 눌렀으면 누른 뒤에 고친 것만)
    s.planState = 'run'; s.planErr = ''; M.touchSession(s); planCard(s);
    try {
      var plan, own;
      for (var n = 0; n < 2; n++) {
        var m = M.member(s.memberId) || {}; own = ownFocus(s); num = nums(s);
        plan = await askPlan(hideName(m, L.planInput(m, M.sessionsOf(s.memberId), s, healthOk(m), own)), function () { return ui.planBusy[sid] === tk; });
        await planFree(sid, force);
        s = M.session(sid); if (!s || ui.planBusy[sid] !== tk) return;   // 기다리는 사이에 확정했다: 확정한 계획을 바꾸지 않는다
        if (!recOk(M.member(s.memberId))) { s.planState = ''; return; }   // 기다리는 사이에 동의를 철회했다
        if (ownFocus(s) === own || kept(s)) break;   // 만드는 사이에 초점을 적었으면 그 초점에 맞춰 한 번만 다시 만든다
      }
      if (!plan || !plan.items || !plan.items.length) { s.planState = 'fail'; s.planErr = 'AI가 계획을 만들지 못했습니다.'; return; }
      if (kept(s)) { if (force) toast('AI가 계획을 만드는 동안 고친 내용이 있어 그대로 두었습니다. AI 계획을 쓰려면 다시 눌러 주세요.', 'warn', 6000); }
      else {
        plan = L.fillPlanGaps(plan, L.nextPlanFromSession(s)) || plan;
        plan.by = 'ai';
        if (force && s.edited) { delete s.edited.next; if (!ownFocus(s)) delete s.edited.focus; }   // 비워 둔 초점은 “AI로 다시”를 누르면 AI가 채운다
        s.next = keepFocus(s, plan); s.planAt = Date.now();
        if (nums(s) !== num) numPlan(s, { name: '' });   // 만드는 사이에 고친 숫자: 고치기 전 숫자를 말하는 메모는 넣지 않는다
      }
      s.planState = 'ok';
    } catch (e) {
      await planFree(sid, force);
      s = M.session(sid);
      if (s && ui.planBusy[sid] === tk) { s.planState = 'fail'; s.planErr = (e && e.message) || 'AI 호출 실패'; }
    } finally {
      s = M.session(sid);
      if (ui.planBusy[sid] === tk) {
        delete ui.planBusy[sid];
        // 만드는 동안 운동을 확인하거나 지웠을 수 있으므로 지금 기록에 맞춘다
        if (s) { if (s.planState === 'run') s.planState = ''; prunePlan(s); rulePlan(s); syncPlan(s); M.putSession(s); planCard(s); planReady(s); }
      }
    }
  }
  A.planAi = function () {
    var s = curSession(); if (!s || s.status === 'live') return;
    if (ui.planBusy[s.id]) { toast('이미 계획을 만드는 중입니다.'); return; }
    M.flush();
    return planAi(s.id, true);
  };
  function typing() { var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && $('app').contains(a)); }
  // 회원에게 보이는 글 칸을 수업 자료에 맞춘다. 지금 글을 치고 있는 칸은 건드리지 않고, 입력이 끝난 뒤에 그린다.
  var TEXT_F = ['summary', 'high', 'coaching', 'cond', 'homework', 'tnote'];
  function fieldEl(f) { return document.querySelector('#app [data-inp="sfield"][data-f="' + f + '"]'); }
  function fieldVal(s, f) { return s[f] == null ? '' : String(s[f]); }
  function syncFields(s) {
    if (cur.name !== 'review' || cur.id !== s.id) return;
    var act = document.activeElement;
    TEXT_F.forEach(function (f) {
      var el = fieldEl(f), v = fieldVal(s, f); if (!el) return;
      if (el.value === v) return;
      if (el === act) { ui.staleReview = ui.unseen = true; return; }
      el.value = v; fitArea(el); caret(el);
    });
  }
  // 검토 화면을 새로 그린다. 글을 치는 중이거나 창이 떠 있으면 치는 칸이 아닌 부분만 바꾸고 나머지는 입력이 끝난 뒤에 그린다.
  function refreshReview(s) {
    if (cur.name !== 'review' || cur.id !== s.id) return;
    if (sheetOpen || typing()) {
      ui.staleReview = true; aiCard(s); if (sheetOpen) ui.unseen = true;   // unseen = 자료에는 있는데 화면에 그리지 못한 것이 있다
      if (!inside('entries')) refreshEntries(s); else if (!shown('entries', V.entriesHtml(s))) ui.unseen = true;
      if (!inside('plan-edit')) refreshPlan(s); else if (!shown('plan-edit', V.planEditHtml(s))) ui.unseen = true;
      syncFields(s);
      return;
    }
    ui.staleReview = false; render(true);
    // 정리하는 동안에는 AI 칸이 맨 위로 간다: 아래에서 누른 사람에게도 그 칸이 보이게 한다
    if (ui.aiAsk && ui.aiAsk.id === s.id) { if (Date.now() - ui.aiAsk.at < 3000) showAt('#ai-card'); ui.aiAsk = null; }
  }
  function flushStale() {
    if (!ui.staleReview || cur.name !== 'review' || sheetOpen) return;
    if (typing()) {
      // 다른 칸으로 바로 옮겨 가 적는 중: 커서가 떠난 부분에 아직 그리지 못한 것이 있으면 그린다
      var s = ui.unseen ? curSession() : null; if (s) { ui.unseen = false; refreshReview(s); }
      return;
    }
    ui.staleReview = false; render(true);
  }
  A.reorganize = function () {
    var s = curSession(); if (!s || s.status === 'live') return;
    if (s.status === 'done') { toast('확정한 일지는 “일지 다시 고치기”를 누른 뒤 다시 정리할 수 있습니다.', 'warn', 4500); return; }
    if (ui.orgBusy[s.id]) { toast('이미 정리하는 중입니다.'); return; }
    M.flush(); s.aiTry = 0; delete lateRan[s.id];
    toast('고친 것과 확인한 운동은 두고 다시 정리합니다.', '', 3500);
    ui.aiAsk = { id: s.id, at: Date.now() }; organize(s.id);
  };
  // 중간에 끊긴 정리를 이어서: 앱을 다시 열 때, 화면을 다시 볼 때, 인터넷이 돌아올 때
  function recoverAi() {
    S.sessions.forEach(function (s) {
      if (s.status !== 'draft') return;
      var cut = s.planState === 'run' && !ui.planBusy[s.id];   // 계획을 짜던 중에 앱이 닫혔다
      if (cut) { s.planState = ''; M.noteSession(s); if (cur.name === 'review' && cur.id === s.id && !inside('plan-edit')) refreshPlan(s); }
      if (ui.orgBusy[s.id]) return;
      if (s.aiState === 'run' || (s.aiState === 'wait' && (s.aiTry || 0) < AI_TRY)) organize(s.id);   // 계획은 정리가 끝나면 새로 짠다
      else if (s.aiState === 'wait') { s.aiState = 'fail'; M.noteSession(s); }
      else if (cut && s.aiState === 'ok') planAi(s.id);
      if (!ui.orgBusy[s.id] && NG.pendingOf(s.id)) lateWatch(s.id);
    });
  }

  // ---------- 운동 기록 입력 ----------
  function refreshEntries(s) {
    if (lateAll()) return;
    var b = $('entries'); if (b) b.innerHTML = V.entriesHtml(s);
    var c = $('ex-count'); if (c) c.textContent = (s.entries || []).length || (s.status === 'live' ? '' : 0);
    var r = $('plan-ref'), d = r && r.querySelector('details'); if (r) r.innerHTML = V.planRefHtml(s, !!(d && d.open));
    refreshMarks(s, null); shotsDraw(s);
  }
  function refreshMarks(s, e) {
    if (e) {
      var p = $('pr-' + e.id); if (p) p.innerHTML = V.prHtml(s, e);
      var v = $('vol-' + e.id); if (v) v.textContent = V.volText(e);
    }
    var t = $('vol-total'); if (t) t.innerHTML = V.volTotalHtml(s);
    undone(s);
  }
  function undone(s) { if (hold('own', s, undone)) return; var u = $('undone'); if (u) u.innerHTML = V.undoneHtml(s); }   // 숫자를 적던 칸에서 이 안의 “모두 맞음”으로 바로 옮겨 누를 때도 그 단추가 남아 있게
  // 숫자·완료 표시·세트 수를 고친 뒤(수업이 끝난 일지): 고치기 전 숫자를 말하는 문장을 글에서 뺀다(1.7 이 정리한 일지와 확정한 일지도). 확정한 일지는 저장하면 바로 회원에게 올라가므로 저장하기 전에 부른다.
  // end = 다 고쳤을 때(칸을 떠남·단추를 누름). 치는 중에는 되돌릴 수 있는 글만 맞춘다. quiet = 직접 고친 칸 알림을 하지 않는다
  function numSync(s, e, end, quiet) {
    if (s.imp || s.status === 'live') return;
    composeAi(s); ruleCond(s); ruleSum(s);
    if (end && numPlan(s, e)) setTimeout(function () { planLate(s); }, 0);
    syncOwn(s);
    if (end && !quiet) tellNum(s, e);
  }
  // 고친 숫자를 말하던 글이 빠지면 그 칸이 짧아져 아래 단추가 올라간다. 누르는 사이에 그러면 누름이 빗나가므로 누름이 끝난 뒤에 맞춘다.
  // 글 칸을 누르는 중이면 바로 맞춘다: 옛 숫자가 든 글에 이어서 적지 않게
  function syncOwn(s) { if (!pressIn && hold('own:f', s, syncOwn)) return; syncFields(s); syncFb(s); }
  // 숫자를 고친 칸에서 계획 칸으로 바로 옮겨 누를 때, 누르는 사이에 그 칸을 갈아 끼우면 첫 누름이 헛돈다. 누름이 끝난 뒤에 그린다(이미 계획 칸에 들어가 있으면 그 칸을 떠날 때)
  function planLate(s) {
    if (curSession() !== s) return;
    if (inside('plan-edit')) ui.staleReview = ui.unseen = true;
    else if (!calm('all', drawLate)) refreshPlan(s);   // 누르는 중이면 나중에 그린다. 방금 직접 적은 숫자를 따라간 것이라, 새로 들어온 내용(ui.unseen)으로 보고 확정을 막지 않는다
  }
  // 1.7 의 AI가 쓴 메모는 손대지 않은 운동의 것만 알 수 있다. 숫자를 고쳐 손댄 표시가 붙기 전에 그 글을 적어 둔다(logic.js 의 oldNums 가 본다)
  function touch(s, e) {
    if (!e.touched && e.src === 'ai' && e.note && !s.ai2 && !(e.ai && e.ai.note)) e.aiNote = e.note;
    e.touched = true;
  }
  // 운동 카드의 피드백·메모 칸을 자료에 맞춘다(치고 있는 칸은 둔다)
  function syncFb(s) {
    if (cur.name !== 'review' || cur.id !== s.id) return;
    (s.entries || []).forEach(function (e) {
      var f = entryFb(e), ch = false;
      [['[data-inp="efb"][data-k="w"]', f.w], ['[data-inp="efb"][data-k="f"]', f.f], ['[data-inp="enote"]', e.note]].forEach(function (x) {
        var el = document.querySelector('#entries ' + x[0] + '[data-e="' + e.id + '"]'), v = x[1] == null ? '' : String(x[1]);
        if (!el || el === document.activeElement || el.value.trim() === v.trim()) return;
        el.value = v; fitArea(el); caret(el); ch = true;
      });
      if (ch) V.needSumTick(e.id);
    });
  }
  // 숫자가 바뀐 운동의 다음 수업 계획. 확정한 일지의 규칙 계획은 그 줄만 다시 셈하고, AI 계획은 오늘 숫자를 다르게 말하는 메모를 비운다. 직접 고친 계획은 둔다
  function numPlan(s, e) {
    var p = s.next, k = U.norm(e.name), ch = false;
    if (!p || !Array.isArray(p.items)) return false;
    if (s.edited && s.edited.next) { ch = didNote(s); if (ch) syncPlan(s); return ch; }
    if (p.by !== 'ai' && s.status === 'draft') { var o = JSON.stringify(p); return rulePlan(s) && JSON.stringify(s.next) !== o; }
    if (p.by === 'ai') {
      p.items.forEach(function (it) { if (it && it.note && L.numOff(s, it.note, it.name, true)) { it.note = ''; ch = true; } });
      if (p.focus && ownFocus(s) == null && L.numOff(s, p.focus, '', true)) { p.focus = ''; ch = true; }
    } else if (s.status === 'done') {
      var now = L.nextPlanFromSession(s).items.filter(function (it) { return U.norm(it.name) === k; })[0];
      p.items.forEach(function (it) { if (now && it && U.norm(it.name) === k && JSON.stringify(it) !== JSON.stringify(now)) { delete it.carry; Object.assign(it, now); ch = true; } });
    }
    if (ch) syncPlan(s);
    return ch;
  }
  // 직접 쓴 글에 이 운동의 고치기 전 숫자가 남아 있으면 어느 칸인지 알려 준다(그 글은 코드가 바꾸지 않는다). 같은 글은 한 번만 알린다
  function tellNum(s, e) {
    var ed = s.edited || {}, l = [], told = ui.numTold = ui.numTold || {}, fresh = false;
    function see(t, label, name, today) {
      if (!t || !L.numOff(s, t, name, today) || !L.numOff({ entries: [e] }, t, name, today)) return;
      var k = [s.id, e.id, label, t].join('|'); if (!told[k]) { told[k] = 1; fresh = true; }
      if (l.indexOf(label) < 0) l.push(label);
    }
    SEE_F.forEach(function (f) { if (ed[f[0]]) see(String(s[f[0]] || ''), f[1], '', f[0] === 'homework'); });
    (s.entries || []).forEach(function (x) {
      var f = entryFb(x), me = x === e ? e.name : '';
      see(String(x.note || ''), x.name + ' 메모', me);
      if (x.fbEd || x.src !== 'ai') [f.w, f.f].concat(f.c).forEach(function (t) { see(t, x.name + ' 피드백', me); });
    });
    if (ed.next && s.next) (s.next.items || []).forEach(function (it) { if (it) see(String(it.note || ''), '다음 수업 계획', it.name, true); });
    if (fresh) toast('직접 쓴 ' + l.join(', ') + '에 ' + e.name + '의 무게·횟수·세트가 운동 칸과 다르게 적혀 있습니다. 회원에게 그대로 보이니 확인해 주세요.', 'warn', 7000);
  }
  // 수업이 끝난 뒤 숫자를 적은 운동은 한 운동이다: 숫자가 있는 세트를 모두 완료로 바꾼다. 트레이너가 완료를 끈 세트(off)는 두고,
  // 수업 중에 일부 세트만 완료로 남긴 운동(part)은 나머지를 하지 않은 것이므로 지금 적은 세트만 켠다.
  function tickAll(e, part) {
    L.filledSets(e).forEach(function (x) { if (!x.done && !x.off && !part) x.done = true; });
    e.sets.forEach(function (x, j) {
      var c = document.querySelector('#entries [data-act="setDone"][data-e="' + e.id + '"][data-i="' + j + '"]'); if (!c) return;
      c.classList.toggle('on', !!x.done); c.setAttribute('aria-pressed', x.done ? 'true' : 'false');
      if (c.parentNode) c.parentNode.classList.toggle('done', !!x.done);
    });
  }
  // 글을 치는 사이에 자료가 바뀌어 화면과 어긋났을 때: 새로 그리고 알린다
  function redraw(t) { ui.unseen = ui.staleReview = false; blurOut(); render(true); toast(t, 'warn', 5000); }
  // 치고 있는 칸의 운동이나 세트가 새 정리에서 없어졌다. 적은 것을 말없이 버리지 않는다
  function deadBox() { if (ui.unseen) redraw('그 사이에 새로 정리한 내용이 들어와 적던 칸이 없어졌습니다. 확인한 뒤 다시 적어 주세요.'); }
  // 글을 치는 사이에 새 정리가 들어와, 누른 카드의 운동이 이제 그 자리에 없다
  function goneCard() { if (ui.unseen) redraw('그 사이에 새로 정리한 내용이 들어와 이 운동의 자리가 바뀌었습니다. AI 정리 칸을 확인해 주세요.'); }
  function setVal(el, k, ev) {
    var s = curSession(); if (!s) return;
    var e = entryOf(s, el.getAttribute('data-e')), i = +el.getAttribute('data-i'), st = e && e.sets[i]; if (!st) { deadBox(); return; }
    var v = U.num(el.value), after = s.status !== 'live', end = !!(ev && ev.type === 'change'), id = [s.id, e.id, k, i].join('|'), was = ui.setWas;
    if (!was || was.id !== id) {   // 이 칸을 고치기 시작할 때의 값과 완료 표시
      if (end && (el._end === el.value || U.num(st[k]) === v)) return;   // 단추를 누를 때 이미 마무리한 숫자다(numEnd). 칸을 떠날 때 뒤늦게 온 change 가 그 단추로 끈 완료 표시를 다시 켜거나, 그 단추로 이 자리에 온 다른 세트를 이 숫자로 덮어쓰지 않게
      var f = L.filledSets(e), dn = f.filter(function (x) { return x.done; }).length;
      was = ui.setWas = { id: id, v: st[k], part: dn > 0 && dn < f.length && !e.late && e.src !== 'ai' };
    }
    st[k] = v; touch(s, e);
    if (v != null) { st.done = true; delete st.off; }
    if (end) {
      ui.setWas = null; el._end = el.value;
      var old = U.num(was.v);
      if (v != null) {
        // 아래 세트에 같은 값을 이어 채운다. 비어 있거나 고치기 전 이 세트와 같은 값이던 세트만(20·30·40kg 의 첫 무게를 고쳐도 30·40 은 그대로).
        // 수업 중에는 이미 완료한 세트를 건드리지 않고, 횟수는 빈 칸만 채운다
        for (var j = i + 1; j < e.sets.length; j++) {
          var x = e.sets[j], xv = U.num(x[k]);
          if (!after && (x.done || (k === 'r' && xv != null))) continue;
          if (xv != null && xv !== old) continue;
          x[k] = v;
          var inp = document.querySelector('input[data-inp="set' + k + '"][data-e="' + e.id + '"][data-i="' + j + '"]'); if (inp) { inp.value = U.fnum(v); caret(inp); }
        }
        if (e.cut) delete e.cut[k];
      } else if (old != null) { e.cut = e.cut || {}; e.cut[k] = 1; }   // 숫자를 지웠다: 그 숫자를 말하는 글도 맞지 않는다
    }
    if (v != null) tickAll(e, !after || was.part);
    numSync(s, e, end);
    M.touchSession(s);
    refreshMarks(s, e);
    if (end) ui.sumE = e.id;
  }
  // 적던 숫자 칸(el)을 떠났는데 마무리(change: 아래 세트에 이어 채우기 · 계획)가 아직이면 여기서 한다. 커서를 그 칸에 둔 채 단추가 눌리거나, 칸을 떠나도 change 가 오지 않는 폰이 있다
  function numEnd(el) {
    var d = el && el.getAttribute ? el.getAttribute('data-inp') : '', k = d === 'setw' ? 'w' : d === 'setr' ? 'r' : '', w = k && ui.setWas;
    if (w && w.id === [cur.id, el.getAttribute('data-e'), k, +el.getAttribute('data-i')].join('|')) setVal(el, k, { type: 'change' });
  }
  I.setw = function (el, ev) { setVal(el, 'w', ev); };
  I.setr = function (el, ev) { setVal(el, 'r', ev); };
  I.enote = function (el) { var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { deadBox(); return; } e.note = el.value; e.touched = true; M.touchSession(s); };
  // 운동별 피드백: 잘된 점(w) · 다음에 신경 쓸 점(f)
  I.efb = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { deadBox(); return; }
    var fb = entryFb(e); if (!e.fbEd) e.fb0 = fb;   // 고치기 전 AI 피드백: 같은 말을 한 코칭 포인트가 되살아나지 않게 composeAi 가 함께 본다
    e.fb = { w: fb.w || '', f: fb.f || '', c: fb.c || [] };
    e.fb[el.getAttribute('data-k') === 'f' ? 'f' : 'w'] = el.value;
    e.fbEd = 1; e.touched = true; M.touchSession(s);   // fbEd: 직접 고친 피드백은 코드가 바꾸지 않는다(logic.js 의 composeAi 도 본다)
  };
  // 자세 포인트 한 줄을 뺀다
  A.cueDel = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { goneCard(); return; }
    var fb = entryFb(e), i = +el.getAttribute('data-i'); if (!e.fbEd) e.fb0 = fb;
    e.fb = { w: fb.w, f: fb.f, c: fb.c.filter(function (x, j) { return j !== i; }) }; e.fbEd = 1; e.touched = true;
    M.putSession(s); refreshEntries(s);
  };
  I.sfield = function (el) {
    var s = curSession(); if (!s) return;
    var f = el.getAttribute('data-f'); s[f] = el.value; s.edited = s.edited || {}; s.edited[f] = true; M.touchSession(s);
  };
  A.setDone = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')), st = e && e.sets[+el.getAttribute('data-i')]; if (!st) { goneCard(); return; }
    st.done = !st.done; touch(s, e);
    // 무게·횟수 없이 완료를 누른 운동(스트레칭 등)도 한 운동이다. 숫자가 있으면 세트의 완료 표시가 정한다
    if (e.src !== 'ai' && !s.imp) { if (!L.filledSets(e).length && e.sets.some(function (x) { return x.done; })) e.did = true; else delete e.did; }
    if (s.status !== 'live') { if (st.done) delete st.off; else st.off = 1; }   // off: 트레이너가 끈 세트. 다른 칸의 숫자를 고쳐도 저절로 켜지 않는다
    el.classList.toggle('on', st.done); el.setAttribute('aria-pressed', st.done ? 'true' : 'false');
    if (el.parentNode) el.parentNode.classList.toggle('done', st.done);
    numSync(s, e, true, st.done && L.filledSets(e).some(function (x) { return !x.done; }));   // 하나씩 켜는 중에는 세트 수가 아직 다르므로 알리지 않는다
    M.touchSession(s);
    refreshMarks(s, e);
  };
  // 완료 표시가 하나도 없는 운동의 적힌 세트를 모두 완료로 바꾼다(검토 화면). 이미 하나라도 완료한 운동은 그대로 두고, 그런 운동은 따로 둔 단추(part)로만 바꾼다.
  A.allDone = function (el) {
    var s = curSession(); if (!s) return;
    var n = 0, part = !!(el && el.getAttribute && el.getAttribute('data-v') === 'part'), ch = [];
    (s.entries || []).forEach(function (e) {
      if (e.need) return;   // AI가 찾은 운동은 맞음/아님으로 따로 확인한다
      var f = L.filledSets(e);
      if (!f.length || f.some(function (x) { return x.done; }) !== part || f.every(function (x) { return x.done; })) return;
      if (!part && twinOf(s, e)) return;   // 같은 이름의 운동이 이미 들어 있다
      f.forEach(function (x) { x.done = true; delete x.off; }); touch(s, e); n++; ch.push(e);
    });
    if (!n) return;
    var pc = false; if (s.status !== 'live') ch.forEach(function (e) { pc = numPlan(s, e) || pc; });
    if (s.status === 'live') { M.putSession(s); refreshEntries(s); } else afterConfirm(s, pc);
    toast(n + '개 운동을 적힌 무게·횟수대로 완료로 바꿨습니다.', '', 3000);
    if (s.status !== 'live') ch.forEach(function (e) { tellNum(s, e); });
  };
  // ---- AI가 음성에서 찾은 운동 확인: 맞음이라고 한 운동만 회원 리포트에 나간다
  function confirmEntry(e) {
    delete e.need; delete e.was; delete e.want; delete e.dup; e.did = true; e.touched = true;
    L.filledSets(e).forEach(function (x) { x.done = true; });
  }
  // said = AI가 그 운동으로 들은 말. 적어 두면 그 말을 그 이름으로 읽던 버릇도 함께 줄어든다(L.learnNames). guess = AI가 이름을 짐작한 것이었다(그 말을 그 이름으로 짐작한 것만 막는다. noWhy)
  function rejectName(s, name, said, guess) {
    var k = U.norm(name), h = said && U.norm(said) !== k ? String(said).slice(0, 40) : ''; if (!k) return;
    s.aiNo = s.aiNo || {}; s.aiNo[k] = guess ? { g: h } : h || 1; goneAdd(s, name);
  }
  // 이 수업에서 뺀 운동의 이름(s.gone). 글(dropOldText)·계획(prunePlan)·다음 정리(applyAi)가 보고 그 운동의 흔적을 남기지 않는다.
  // 아님(aiNo)과 달리 다시 제안하는 것까지 막지는 않는다. 같은 이름의 운동을 다시 넣거나 맞음으로 확인하면 표시를 지운다(goneOf).
  function goneAdd(s, name) {
    var k = U.norm(name); if (!k || s.imp) return;
    s.gone = s.gone || {}; s.gone[k] = 1;
    if (s.ai2) { s.ai2.seen = s.ai2.seen || []; if (s.ai2.seen.indexOf(name) < 0) s.ai2.seen.push(name); }   // composeAi 가 이 이름이 든 줄을 뺀다
  }
  function goneOf(s) {
    if (!s.gone) return [];
    (s.entries || []).forEach(function (e) { var k = U.norm(e.name); if (k && !e.need) delete s.gone[k]; });
    return Object.keys(s.gone);
  }
  // 글이 뺀 운동(bad)을 말하는지 보는 함수. 남아 있는 더 긴 이름(바벨 스쿼트) 안의 이름(스쿼트)은 뺀 운동으로 보지 않는다.
  // 말로 부르는 다른 표기(렛풀다운)는 logic.js 의 글 조립(composeAi)에 그 줄 하나만 넣어 보고 안다.
  function teller(okn, bad) {
    var ev = function (n) { return has(L, 'evNorm') ? L.evNorm(n) : U.norm(n); }, long = function (k) { return k.length > 1; };
    var okl = okn.map(ev).filter(long).sort(function (a, b) { return b.length - a.length; }), bl = bad.map(ev).filter(function (k) { return long(k) && okl.indexOf(k) < 0; });
    function left(t, no) {
      var x = { entries: okn.map(function (n) { return { name: n, did: true }; }), aiNo: no, ai2: { coach: [{ t: t, about: '' }] } };
      composeAi(x); return !!x.coaching;
    }
    return function (t) {
      var k = ev(t); if (!k || !bl.length) return false;
      okl.forEach(function (n) { k = k.split(n).join(' '); });
      if (bl.some(function (n) { return k.indexOf(n) >= 0; })) return true;
      var no = {}; bl.forEach(function (n) { no[n] = 1; });
      return left(t, {}) && !left(t, no);
    };
  }
  // 1.7 이 정리한 일지에는 어느 문장이 어느 운동 이야기인지 적힌 것(ai2)이 없다. 뺀 운동의 이름이 나오는 문장을 글에서 직접 찾아 지운다. 직접 고친 칸은 둔다.
  // names = 방금 뺀 운동의 이름(s.gone 에 적는다)
  function dropOldText(s, names) {
    (names || []).forEach(function (n) { goneAdd(s, n); });
    if (s.ai2 || s.imp) return;
    var says = teller((s.entries || []).map(function (e) { return e.name; }), goneOf(s));
    function sift(t, one) {
      var l = (one ? t.replace(/([.!?])\s+/g, '$1\n') : t).split('\n'), left = l.filter(function (x) { return !says(x); });
      return left.length === l.length ? t : left.join(one ? ' ' : '\n').trim();
    }
    ['summary', 'coaching', 'high', 'cond', 'homework'].forEach(function (f) {
      var t = String(s[f] || ''); if (t && !(s.edited && s.edited[f])) s[f] = sift(t, f === 'summary' || f === 'cond');
    });
    // 남은 운동의 메모: 1.7 의 AI가 쓴 그대로인 것만
    (s.entries || []).forEach(function (e) { if (e.src === 'ai' && e.note && (!e.touched || (e.ai && e.ai.note === e.note))) e.note = sift(String(e.note), true); });
  }
  // 일지에서 빠진 운동의 칸에서 찍은 사진·영상을 저장 서버에서도 지운다. 다시 고치는 중이라 회원에게 아직 보이는 것(pubKeep)은 다시 확정한 뒤에 지워진다. 미리보기용 사본이면 지우지 않는다.
  // 앱이 그 운동에 넣었던 수업 사진은 지우지 않고 수업 사진으로 돌린다: 그 운동을 하지 않았어도 이 수업에서 찍은 것이다
  function cutShots(s, es) {
    var ks = []; es.forEach(function (e) { L.freeShots(s, e, true); }); if (M.session(s.id) !== s) return;
    es.forEach(function (e) { (e.media || []).forEach(function (x) { if (x && x.k) ks.push(x.k); }); });
    if (ks.length) NG.Live.trash(ks);
  }
  function dropNeeds(s) {
    var out = needEntries(s); if (!out.length) return;
    s.entries = s.entries.filter(function (e) { return !e.need; });
    cutShots(s, out);
    dropOldText(s, out.map(function (e) { return e.name; }));
  }
  // 확인·삭제 뒤: 회원에게 보이는 글에서 빠진 운동 이야기를 걷어 내고(composeAi), 바뀐 부분만 다시 그린다
  // plan = 부르기 전에 이미 계획을 바꿨다(numPlan 이 메모를 지웠다): 그때도 계획 칸을 다시 그린다
  function afterConfirm(s, plan) {
    if (s.imp) { M.putSession(s); refreshEntries(s); return; }   // 옮긴 기록은 적혀 있던 글을 건드리지 않는다
    composeAi(s); ruleCond(s); ruleSum(s);
    var pl = prunePlan(s) || !!plan; pl = rulePlan(s) || pl;
    M.putSession(s);
    refreshEntries(s); aiCard(s); syncFields(s);
    if (pl) { if (inside('plan-edit')) blurOut(); refreshPlan(s); }   // 아이폰은 다른 단추를 눌러도 커서가 치던 칸에 남는다: 바뀐 줄이 보이게 칸을 떠난 것으로 본다
  }
  A.aiOk = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e || !e.need) { goneCard(); return; }   // 새 답이 이 제안을 없앴거나 예전 줄로 되돌렸다
    if (ui.unseen && !needShown(e)) { redraw('그 사이에 새로 정리한 내용이 들어왔습니다. 확인한 뒤 맞음을 다시 눌러 주세요.'); return; }   // 글을 치는 사이에 숫자가 바뀐 카드
    confirmEntry(e); afterConfirm(s);
  };
  A.aiNo = function (el) {
    var s = curSession(), id = el.getAttribute('data-e'), e = s && entryOf(s, id); if (!e || !e.need) { goneCard(); return; }
    function drop() {
      e = entryOf(s, id); if (!e || !e.need) return;   // 묻는 사이에 바뀌었다
      var back = backShots(e); s.entries = s.entries.filter(function (x) { return x !== e; }); cutShots(s, [e]);
      rejectName(s, e.name, e.ai && e.ai.said, e.ai && e.ai.guess); dropOldText(s, [e.name]); afterConfirm(s);
      if (!tellLeft(s, e.name)) toast(e.name + ' 운동을 뺐습니다.' + back, '', back ? 4500 : 3000);
    }
    if (!shotsText(e)) return drop();
    confirmSheet('찍은 사진·영상도 지웁니다', ['!되돌릴 수 없습니다.', e.name + '에 찍은 ' + shotsText(e) + '도 함께 지웁니다.', '다른 운동이면 취소하고 이름을 고치세요.'], '빼고 지우기', function () { drop(); if (el.then) el.then(); }, true);
  };
  var CUT_TOO = ' 빼면 이 운동의 <span class="nm">사진·영상도</span> 지웁니다.';
  // 그 운동을 빼면 수업 사진으로 돌아가는 것이 있을 때의 말
  function backShots(e) { return (e.media || []).some(function (x) { return x && x.au; }) ? ' 수업 중에 찍은 사진은 “수업 사진”에 남습니다.' : ''; }
  // 그 운동을 빼면 함께 지워지는 것: "사진 2장과 영상 1개". 없으면 ''. 앱이 넣은 수업 사진은 지우지 않으므로 세지 않는다
  function shotsText(e) {
    var v = 0, p = 0; (e.media || []).forEach(function (x) { if (x && x.k && !x.au) { if (x.t === 'v') v++; else p++; } });
    return (p ? '사진 ' + p + '장' : '') + (p && v ? '과 ' : '') + (v ? '영상 ' + v + '개' : '');
  }
  A.aiOkAll = function () {
    var s = curSession(); if (!s) return;
    var all = needEntries(s); if (!all.length) return;
    // 화면에 보이던 카드만 확인한다. 글을 치는 사이에 정리가 끝나면 목록은 나중에 다시 그리므로, 아직 보이지 않은 운동이나 숫자가 바뀐 운동이 있을 수 있다.
    var seen = all.filter(needShown), named = seen.filter(function (e) { return !V.guess(e); }), l = named.filter(function (e) { return !askOne(e); }), dup = named.filter(function (e) { return !missNum(e) && dupOn(e); }).length, left = named.length - l.length - dup, ng = seen.length - named.length, fresh = all.length - seen.length, msg = [];
    if (l.length) { l.forEach(confirmEntry); afterConfirm(s); } else if (fresh) refreshEntries(s);
    // 받아쓴 글에서 찾지 못한 숫자가 든 운동은 한꺼번에 넘기지 않는다: 하나씩 보고 맞음을 누르게 한다
    if (l.length) msg.push('운동 ' + l.length + '개를 맞음으로 확인했습니다.' + (V.fbUnseen(l).length ? ' 아래 피드백도 회원에게 나갑니다.' : ''));
    if (left) msg.push(missText(left));
    if (ng) msg.push('이름을 AI가 짐작한 운동 ' + ng + '개는 카드에서 이름을 보고 맞음을 눌러 주세요.');
    if (dup) msg.push(dupText(dup));
    if (fresh) msg.push('새로 찾은 운동 ' + fresh + '개는 보고 나서 맞음을 눌러 주세요.');
    toast(msg.join(' '), '', left || ng || dup || fresh ? 5000 : 3000);
  };
  // 받아쓴 글에서 찾지 못한 숫자나 문장이 든 제안: 한꺼번에 넘기지 않고 하나씩 맞음을 누르게 한다
  function missNum(e) { return (has(L, 'numMiss') && L.numMiss(e).length > 0) || offQ(e); }
  // 카드에서 하나씩 물을 것: 받아쓴 글에서 찾지 못한 숫자가 있거나, 이름을 AI가 짐작했거나, 다른 카드와 겹칠 수 있는 것. 한꺼번에 넘기는 단추로는 넘어가지 않는다
  function askOne(e) { return missNum(e) || !!V.guess(e) || dupOn(e); }
  // 다른 카드(e.dup)와 겹칠 수 있는 것을 알면서 올린 카드. 그 카드가 아직 있을 때만 그렇다
  function dupOn(e) { var s = e.dup ? curSession() : null; return !!s && !!V.twinHint(s, e); }
  function dupText(n) { return '다른 카드와 겹칠 수 있는 운동 ' + n + '개는 카드에서 보고 맞음을 눌러 주세요.'; }
  function offQ(e) { return !!(e && e.need && e.ai && e.ai.q && Number(e.ai.seg) < 0); }
  function missText(n, l) { var s = l ? null : curSession(); return '받아쓴 글에서 찾지 못한 숫자' + ((l || (s ? needEntries(s) : [])).some(offQ) ? '나 문장이' : '가') + ' 있는 운동 ' + n + '개는 따로 확인해 주세요.'; }
  function needSets(e) { try { return L.filledSets(e).length ? L.setsSummary(e, false) : ''; } catch (x) { return ''; } }
  // 창에 보여 준 그대로인지 견주는 값(이름과 세트)
  function needSig(e) { return U.norm(e.name) + '|' + needSets(e); }
  function needShown(e) {
    var b = $('nsum-' + e.id), t = needSets(e), box = $('entries'), sets = e.sets || [];
    if (!b || (t && b.textContent.indexOf(t) < 0)) return false;
    // 펼치면 보이는 세트 줄도 자료와 같아야 한다: 요약 줄은 그 카드에 글을 치면 자료로 다시 쓰이므로, 글을 치는 사이에 숫자가 바뀐 카드도 요약 줄만으로는 같아 보인다
    var rows = box ? [].filter.call(box.querySelectorAll('[data-inp="setw"], [data-inp="setr"]'), function (x) { return x.getAttribute('data-e') === e.id; }) : [];
    return rows.length === sets.length * 2 && rows.every(function (x) { var st = sets[+x.getAttribute('data-i')]; return !!st && U.fnum(U.num(x.value)) === U.fnum(x.getAttribute('data-inp') === 'setw' ? st.w : st.r); });
  }
  // 그 글이 받아쓴 글·말로 정리한 글의 어디에 있는지(없으면 -1)
  function evSeg(s, q) {
    if (!q || !has(L, 'evFind')) return -1;
    try { var r = L.evFind(q, { segs: segmentsOf(s), recap: String((s.recap && s.recap.t) || ''), memos: memoTexts(s) }); return r && typeof r.seg === 'number' ? r.seg : -1; } catch (e) { return -1; }
  }
  // 확인이 필요한 항목(근거가 약해 제안에 올리지 않은 운동)을 트레이너가 '오늘 한 운동'으로 올린다
  A.susAdd = function (el) {
    var s = curSession(), l = s && s.ai2 && s.ai2.suspects, i = +el.getAttribute('data-i'), x = l && l[i]; if (!x || !x.name) return;
    var ex = susPut(s, i);
    afterConfirm(s);
    toast(ex.name + ' 운동을 ' + V.dayW(s) + ' 한 운동에 넣었습니다.', '', 3000);
  };
  // 기록만 바꾼다(화면과 저장은 부른 쪽이 한다). 확정 창이 추가하면 어떻게 나가는지 미리 볼 때는 베낀 수업에 부른다. 넣은 운동을 돌려준다
  function susPut(s, i) {
    var x = s.ai2.suspects.splice(i, 1)[0], k = U.norm(x.name), ex = sameEntry(s, x.name);
    if (s.aiNo && s.aiNo[k]) delete s.aiNo[k];
    var sets = (x.sets || []).slice(0, 12).map(function (st) { var w = st && st.w != null ? st.w : null, r = st && st.r != null ? st.r : null; return { w: w, r: r, done: w != null || r != null }; });
    var fb = x.fb && typeof x.fb === 'object' ? x.fb : null;
    if (ex) {
      if (!perf(ex) || bareRow(ex)) { if (sets.some(function (st) { return st.done; })) ex.sets = sets; delete ex.need; delete ex.was; ex.did = true; ex.touched = true; }
      if (fb && !hasFb(ex) && !ex.fbEd) { ex.fb = fb; if (!ex.ai) ex.fbAi = {}; }
    } else {
      var mx = L.matchExercise(x.name), hit = !!(mx && U.norm(mx.n) === k), seg = evSeg(s, x.q);
      if (!sets.length) sets.push({ w: null, r: null, done: false });
      ex = { id: U.uid('e'), name: hit ? mx.n : String(x.name).slice(0, 40), part: hit ? mx.p : susPart(x), unit: x.unit || (hit ? mx.u : '') || 'rep', sets: sets, note: x.note || '', src: 'ai', did: true, touched: true };
      if (seg >= 0) ex.ai = { q: String(x.q), seg: seg, conf: 'low', said: x.said && L.evNorm(x.q).indexOf(L.evNorm(x.said)) >= 0 ? String(x.said) : '', sets: L.onlyNums(x.sets) };   // 원문에서 찾은 글만 근거로 남긴다. 들린 말은 다음 받아쓰기가 알아듣게 배우는 데 쓴다(L.learnNames)
      if (fb) ex.fb = fb;
      if (x.sq != null) ex.sq = x.sq;
      L.placeEntry(s, ex); L.placeShots(s, ex);
    }
    return ex;
  }
  function susPart(x) { return L.PARTS.indexOf(x.part) >= 0 ? x.part : '기타'; }   // 목록에 없는 운동은 정리할 때 적어 둔 부위를 쓴다
  // 받아쓴 글에서 찾지 못한 숫자나 문장이 든 항목과 이름을 짐작한 항목은 확인 전 카드로만 올린다(맞음을 눌러야 회원에게 나간다)
  // own = 같은 이름의 카드가 있어도 따로 올린다(고치기: 곧 다른 이름이 된다)
  function susCard(s, i, own) {
    var x = s.ai2.suspects.splice(i, 1)[0], k = U.norm(x.name), mx = L.matchExercise(x.name), hit = !!(mx && U.norm(mx.n) === k), ex = own ? null : sameEntry(s, x.name);
    if (ex && (ex.need || perf(ex))) return;
    var ai = { q: String(x.q || ''), seg: typeof x.seg === 'number' ? x.seg : -1, conf: 'low', said: String(x.said || ''), sets: L.onlyNums(x.sets) }, fb = x.fb && typeof x.fb === 'object' ? x.fb : { w: '', f: '', c: [] }, dup = x.twin || x.one;
    if (x.miss && x.miss.length) ai.miss = x.miss;
    if (x.guess) ai.guess = 1;
    if (x.alts && x.alts.length) ai.alts = x.alts;
    if (ex) { toNeed(ex, x.sets, x.unit, ai, fb); ex.want = 1; if (dup) ex.dup = dup; return; }
    ex = { id: U.uid('e'), name: hit ? mx.n : String(x.name).slice(0, 40), part: hit ? mx.p : susPart(x), note: x.note || '', want: 1 };
    ex.unit = x.unit || (hit ? mx.u : '') || 'rep'; ex.sets = aiSets(x.sets); ex.src = 'ai'; ex.aiNew = true; ex.need = true; ex.ai = ai; ex.fb = fb;
    if (dup) ex.dup = dup;   // 다른 카드와 겹칠 수 있다: 맞음을 따로 눌러야 한다(dupOn)
    if (x.sq != null) ex.sq = x.sq;
    L.placeEntry(s, ex); L.placeShots(s, ex);
  }
  A.susDrop = function (el) {
    var s = curSession(), l = s && s.ai2 && s.ai2.suspects, i = +el.getAttribute('data-i'), x = l && l[i]; if (!x) return;
    l.splice(i, 1);
    rejectName(s, x.name, x.said, x.guess); afterConfirm(s); tellLeft(s, x.name);
  };
  // 차례를 직접 옮긴다. 그 뒤로는 다시 정리해도 옮긴 차례를 지킨다(L.orderEntries)
  A.exUp = function (el) {
    var s = curSession(), id = el.getAttribute('data-e'), e = s && entryOf(s, id), i = e ? s.entries.indexOf(e) : -1; if (i < 0) { goneCard(); return; }
    if (!i || s.status !== 'draft') return;
    var y = el.getBoundingClientRect().top, b;
    s.entries.splice(i - 1, 2, e, s.entries[i - 1]);
    s.edited = s.edited || {}; s.edited.order = true;
    afterConfirm(s);
    // 옮긴 카드가 손가락 밑에 그대로 있게 한다: 같은 자리를 이어 누르면 한 칸씩 더 올라간다
    b = document.querySelector('#entries [data-act="exUp"][data-e="' + id + '"]') || document.querySelector('#entries .ex[data-e="' + id + '"] .ex-links');
    if (b) g.scrollBy(0, b.getBoundingClientRect().top - y);
  };
  A.addSet = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { goneCard(); return; }
    var lastSet = e.sets[e.sets.length - 1] || { w: null, r: null };
    // 수업이 끝난 뒤 모두 완료한 운동에 더한 세트는 한 세트다
    var f = L.filledSets(e), on = s.status !== 'live' && !e.need && (lastSet.w != null || lastSet.r != null) && f.length > 0 && f.every(function (x) { return x.done; });
    e.sets.push({ w: lastSet.w, r: lastSet.r, done: on }); touch(s, e);
    numSync(s, e, true); M.putSession(s); refreshEntries(s);
  };
  A.delSet = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { goneCard(); return; } if (e.sets.length < 2) return;
    e.sets.pop(); touch(s, e); numSync(s, e, true); M.putSession(s); refreshEntries(s);
  };
  A.delEntry = function (el) {
    var s = curSession(), id = el.getAttribute('data-e'), e = s && entryOf(s, id); if (!e) { goneCard(); return; }
    confirmSheet('운동 삭제', [shotsText(e) ? '!되돌릴 수 없습니다.' : '', e.name + ' 기록을 이 수업에서 뺍니다.' + (shotsText(e) ? ' 사진·영상도 지웁니다(' + shotsText(e) + ').' : '') + backShots(e)], '삭제', function () {
      s.entries = s.entries.filter(function (x) { return x.id !== id; });
      cutShots(s, [e]);
      if (s.status === 'live') { M.putSession(s); refreshEntries(s); return; }
      // AI가 넣은 운동을 지우면 아님으로 본다(다시 정리해도 제안하지 않는다). 어느 운동이든 글과 계획에서도 뺀다. 같은 이름의 줄이 남아 있으면 그 운동은 한 것이다.
      if (!s.imp && !s.entries.some(function (x) { return U.norm(x.name) === U.norm(e.name); })) { if (e.need || e.src === 'ai') rejectName(s, e.name, !e.ren && e.ai && e.ai.said, !e.ren && e.ai && e.ai.guess); dropOldText(s, [e.name]); }
      afterConfirm(s); syncPlan(s);
      tellLeft(s, e.name);
    }, true);
  };
  // 뺀 운동의 이름이 트레이너가 직접 고친 칸에 남아 있으면 알려 준다(그 글은 코드가 바꾸지 않는다). 알렸으면 true
  // s = 그 운동들(names)을 뺀 뒤의 수업. 그 이야기가 남아 있는 직접 고친 칸의 이름들
  function leftIn(s, names) {
    var says = teller((s.entries || []).map(function (x) { return x.name; }), names), ed = s.edited || {}, p = s.next || {}, l = [];
    SEE_F.forEach(function (f) { if (ed[f[0]] && says(String(s[f[0]] || ''))) l.push(f[1]); });
    if ((s.entries || []).some(function (x) { var f = entryFb(x); return says(String(x.note || '')) || (x.fbEd && [f.w, f.f].concat(f.c).some(says)); })) l.push('다른 운동의 메모·피드백');
    if ((ed.next && (p.items || []).some(function (it) { return says(it.name) || says(it.note); })) || ((ed.next || ed.focus) && says(p.focus))) l.push('다음 수업 계획');
    return l;
  }
  function tellLeft(s, name) {
    if (s.imp) return false;
    var l = leftIn(s, [name]);
    if (l.length) toast('직접 고친 ' + l.join(', ') + '에 ' + name + ' 이야기가 남아 있습니다. 필요 없으면 직접 지워 주세요.', 'warn', 7000);
    return !!l.length;
  }
  // ---------- 사진·영상 ----------
  // 찍는 곳은 둘이다: 수업 화면 맨 아래의 “사진·영상”(어느 운동인지 정하지 않고 찍는다. 수업이 끝나 정리하면 그때 하던 운동에 들어간다: L.placeShots)과 운동 칸의 “사진”·“영상 10초”
  var Media = NG.Media, CAM_MS = 120000;   // 찍지 않고 이만큼 열려 있으면 닫는다
  function mediaOk(m) { return !!(m && ((m.consent && m.consent.media) || m.mediaOk)); }
  A.camOpen = function (el) {
    // eid 없음 = 수업 화면의 버튼: 창 안에서 사진과 영상을 고른다(kind '')
    var s = curSession(), eid = el.getAttribute('data-e') || '', kind = !eid ? '' : el.getAttribute('data-kind') === 'v' ? 'v' : 'p', e = s && eid ? entryOf(s, eid) : null;
    if (!s || (eid && !e)) return;
    var m = M.member(s.memberId), canV = true;
    if (m && m.sample) { toast('보기 예시 회원은 사진·영상을 올리지 않습니다.', 'warn'); return; }
    if (m && m.noMedia) { toast(m.name + ' 회원은 사진·영상을 찍지 않기로 했습니다. 회원 화면 아래의 “동의”를 펴고 바꿉니다.', 'warn', 6000); return; }
    if (!mediaOk(m)) {
      if (!m || !m.consent) { csSheet(m, '동의 전이라 사진·영상을 찍지 않습니다. 찍은 것이 저장 서버에 올라가기 때문입니다.', '자세는 메모로 남겨 주세요.'); return; }
      ui.camAsk = { eid: eid, kind: kind };
      openSheet('camok', '사진·영상 촬영 동의', '<div class="gate"><p class="sub">사진·영상을 운동일지에 올려도 되는지 ' + esc(m ? m.name + ' ' : '') + '회원에게 물어보세요. “말로 동의받음”을 누르면 <span class="nb">그 기록이 남습니다.</span></p><div class="btn-col">' +
        '<button class="btn primary" data-act="camOkSave">말로 동의받음</button><a class="btn" href="#/consent/' + (m ? m.id : '') + '">새 동의서 받기</a><button class="btn" data-act="sheetClose">취소</button></div></div>');
      return;
    }
    if (Media.countSession(s) >= Media.PER_SESSION) { toast('사진·영상은 한 수업에 ' + Media.PER_SESSION + '개까지입니다. 하나를 지우고 찍어 주세요.', 'warn', 5000); return; }
    if (!Media.supported()) { toast('이 브라우저에서는 카메라를 쓸 수 없습니다. 크롬이나 사파리로 열어 주세요.', 'warn', 5000); return; }
    if (kind !== 'p' && !(canV = Media.canVideo()) && kind) { toast('이 폰 브라우저는 영상 녹화를 지원하지 않습니다. 사진으로 남겨 주세요.', 'warn', 5000); return; }
    var c = ui.cam = { sid: s.id, eid: eid, kind: kind, busy: false, at: Date.now(), st: V.camSt(s) };
    openSheet('cam', e ? e.name + (kind === 'v' ? ' · 영상(최대\u00a010초)' : ' · 사진') : '사진·영상',
      '<div class="cam"><video id="cam-v" playsinline muted autoplay></video>' + (kind === 'p' ? '' : '<div class="cam-t" id="cam-t"' + (kind ? '' : ' hidden') + '>10초</div>') + '<button class="btn sm cam-flip" data-act="camFlip">전환</button></div>',
      '<div class="cam-f">' + (c.st ? V.camRec(s, c.st) : '') + '<div class="cam-go">' + (kind ? '<button class="btn primary" id="cam-go" data-act="camShoot">' + (kind === 'v' ? '녹화 시작' : '찍기') + '</button>'
        : '<button class="btn primary" id="cam-go" data-act="camShoot" data-k="p">사진 찍기</button>' + (canV ? '<button class="btn" id="cam-go2" data-act="camShoot" data-k="v">영상 10초</button>' : '')) + '</div></div>', { full: true, lock: true, cls: 'cam-sheet', x: 'camClose' });
    if (has(Rec, 'note')) Rec.note('cam');
    Media.startCam($('cam-v')).catch(function (err) {
      closeCam(); toast(err && err.name === 'NotAllowedError' ? '카메라 사용이 막혀 있습니다. ' + (Nat ? '폰 설정에서 이 앱의 카메라를 켜 주세요.' : '브라우저 설정에서 카메라를 허용해 주세요.') : '카메라를 열지 못했습니다.', 'warn', 6000);
    });
  };
  A.camOkSave = function () {
    var s = curSession(), a = ui.camAsk; if (!s || !a) { closeSheet(); return; }
    var m = M.member(s.memberId); if (!m) { closeSheet(); return; }
    m.mediaOk = { at: Date.now(), by: S.set.trainer || '', how: 'verbal' }; M.putMember(m);
    closeSheet(); ui.camAsk = null;
    A.camOpen({ getAttribute: function (k) { return k === 'data-e' ? a.eid : k === 'data-kind' ? a.kind : null; } });
  };
  // 동의서에 서명했어도 사진·영상은 원하지 않는 회원
  A.noMedia = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m) return;
    if (m.noMedia) delete m.noMedia; else m.noMedia = { at: Date.now(), by: S.set.trainer || '' };
    M.putMember(m); render(true);
  };
  // 카메라를 끈다. 카메라를 켜고 끌 때 폰이 마이크를 멈추는 일이 있으므로, 손으로 누른 바로 그때 녹음을 살펴 멈췄으면 다시 잡는다(멀쩡하면 아무 일도 하지 않는다)
  function camOff() {
    try { NG.Media.stopCam(); } catch (e) { }
    if (!ui.cam) return;
    ui.cam = null;
    if (Rec.isOn()) try { if (has(Rec, 'note')) Rec.note('camoff'); if (!document.hidden) Rec.heal(); } catch (e) { }
  }
  function closeCam() { if (sheetOpen === 'cam') closeSelf(); else camOff(); }   // 찍은 뒤에도 누른 그때가 아니라 조금 뒤에 닫힌다
  // 카메라 창의 녹음 줄: 상태가 바뀔 때만 다시 그리고(누르던 버튼이 없어지지 않게), 시계는 1초마다 고친다
  function camLine() {
    var c = ui.cam, b = sheetOpen === 'cam' && $('cam-rec'), s = b && c && M.session(c.sid), st, t; if (!s) return;
    if ((st = V.camSt(s)) !== c.st) { if (calm('cam', camLine)) return; c.st = st; b.outerHTML = V.camRec(s, st); }
    t = $('cam-el'); if (t) t.textContent = U.clock((Date.now() - s.startAt) / 1000);
  }
  function camTick() {
    var c = ui.cam; if (!c) return;
    camLine();
    if (!c.busy && sheetOpen === 'cam' && Date.now() - c.at > CAM_MS) { closeCam(); toast('찍지 않아 카메라를 닫았습니다.'); }
  }
  // 화면이 가려졌다(잠금, 다른 앱): 카메라를 켜 둔 채로 두지 않는다. 찍던 영상은 거기까지 남긴다. 허용을 묻는 창이 화면을 가린 것이면(아직 켜지지 않았다) 그대로 둔다
  function camAway() { var c = ui.cam; if (!c || !has(Media, 'on') || !Media.on()) return; if (c.busy) { if (c.busy === 'v') Media.stopRecord(); } else closeCam(); }
  A.camClose = function () { closeSheet(); };
  A.camFlip = function () {
    var c = ui.cam; if (!c || c.busy) return; c.at = Date.now();
    Media.flip($('cam-v')).catch(function () { if (ui.cam !== c) return; if (!Media.on()) closeCam(); toast('카메라를 바꾸지 못했습니다.', 'warn'); });
  };
  // 폰이 카메라를 가져갔다(전화, 다른 앱): 멈춘 그림 앞에 두지 않고 창을 닫는다. 찍던 영상은 녹화기가 스스로 끝내 거기까지 남는다
  Media.onCut = function () { var c = ui.cam; if (!c || c.busy) return; closeCam(); toast('폰이 카메라를 껐습니다. “사진·영상”을 다시 눌러 주세요.', 'warn', 5000); };
  A.camShoot = async function (el) {
    var c = ui.cam, kind, btn, box, was, at, blob; if (!c) return;
    if (c.busy) { if (c.busy === 'v' && Date.now() - c.t0 > 700) Media.stopRecord(); return; }   // 시작을 톡톡 두 번 누른 것은 멈추려는 것이 아니다
    kind = c.kind || (el && el.getAttribute && el.getAttribute('data-k') === 'v' ? 'v' : 'p');
    c.busy = kind; at = c.t0 = Date.now();
    btn = $(kind === 'v' && !c.kind ? 'cam-go2' : 'cam-go'); box = btn && btn.closest('.sheet'); was = btn ? btn.textContent : '';
    // 영상을 찍는 동안에는 멈추기만 남긴다
    function film(on) { var t = $('cam-t'); if (btn) btn.textContent = on ? '멈추기' : was; if (box) box.classList.toggle('film', on); if (t) { t.textContent = '10초'; if (!c.kind) t.hidden = !on; } }
    try {
      if (kind === 'p') blob = await Media.photo($('cam-v'));
      else { film(true); blob = await Media.record(function (left) { var t = $('cam-t'); if (t) t.textContent = Math.ceil(left / 1000) + '초'; }); }
    } catch (err) { c.busy = false; c.at = Date.now(); if (kind === 'v') film(false); if (ui.cam === c && sheetOpen !== 'cam') camOff(); toast((err && err.message) || '찍지 못했습니다.', 'warn'); return; }   // 찍는 사이에 자동 종료로 창이 바뀌었으면 카메라만 켜진 채로 두지 않는다
    if (ui.cam === c) closeCam();   // 찍는 사이에 자동 종료로 창이 바뀌었으면 그 창은 닫지 않는다
    if (blob.size > Media.MAX_BYTES) { toast('파일이 너무 커서 올리지 않았습니다. 더 짧게 찍어 주세요.', 'warn', 5000); return; }
    var s = M.session(c.sid), e = s && c.eid ? entryOf(s, c.eid) : null, m = s && M.member(s.memberId), k, x, n; if (!m) return;
    k = Media.keyFor(m, s.id, e ? e.id : 'shot', blob.type); M.putMember(m);
    x = { k: k, t: kind, at: at, up: 0 };
    // 찍는 사이에 그 운동 카드가 없어졌으면 버리지 않고 수업 사진으로 둔다. 수업이 이미 끝나 정리까지 됐으면 바로 그때 하던 운동을 찾아 넣는다
    if (e) (e.media = e.media || []).push(x); else { L.picAdd(s, x); n = s.status !== 'live' && s.ai2 ? L.placeShots(s) : 0; }
    M.putSession(s); if (curSession() === s) { if (e || n) refreshEntries(s); else shotsDraw(s); }
    toast(kind === 'v' ? '영상을 올리는 중입니다.' : '사진을 올리는 중입니다.');
    await Media.enqueue(k, blob);
  };
  // 수업 사진 칸과, 아래 버튼에 적은 찍은 수
  function shotsDraw(s) {
    if (calm('shots', function () { var x = curSession(); if (x) shotsDraw(x); })) return;
    var b = $('shots'), n = $('cam-n'); if (b) b.innerHTML = V.picHtml(s); if (n) n.textContent = Media.countSession(s) || '';
  }
  // 그 사진이 든 곳(운동 또는 수업 사진)
  function shotBox(s, k) { return L.boxes(s).filter(function (b) { return b.media.some(function (x) { return x && x.k === k; }); })[0] || null; }
  Media.onDone = function (keys) {
    var changed = {}, mine = {};
    keys.forEach(function (k0) {
      var bad = k0.charAt(0) === '!', k = bad ? k0.slice(1) : k0;
      S.sessions.forEach(function (s) {
        L.boxes(s).forEach(function (e) {
          e.media.forEach(function (x) { if (x && x.k === k) { if (bad) x.bad = 1; else { x.up = 1; delete x.bad; if (!x.far) mine[s.memberId] = 1; } delete x.far; changed[s.id] = s; } });
        });
      });
    });
    Object.keys(changed).forEach(function (id) { M.noteSession(changed[id]); });
    // 화면에서는 그 사진의 표시만 바꾼다: 운동 목록을 다시 그리면 적던 칸과 누르던 단추가 없어진다
    [].forEach.call(document.querySelectorAll('#app [data-act="mediaView"]'), function (b) {
      var i = b.querySelector('.mst'), k = b.getAttribute('data-k'); if (!i) return;
      if (keys.indexOf(k) >= 0) i.remove(); else if (keys.indexOf('!' + k) >= 0) { i.className = 'mst bad'; i.textContent = '실패'; }
    });
    if (NG.Live) Object.keys(mine).forEach(function (mid) { NG.Live.mark(mid); });   // 다른 폰이 올린 것이면(far) 운동일지도 그 폰이 올린다: 이 폰의 옛 내용으로 덮지 않는다
    if (keys.some(function (k) { return k.charAt(0) === '!'; })) toast('올리지 못한 사진·영상이 있습니다. 다시 찍어 주세요.', 'warn', 5000);
  };
  // 이 폰에 기다리는 것이 없는데 “올리는 중”으로 남은 사진·영상: 저장하기 전에 앱이 꺼졌거나, 올리고 나서 적기 전에 꺼진 것이다. 저장 서버에 있는지 물어 그대로 적는다
  // 파일로 들어온 수업의 것(far)은 그 파일을 만든 폰이 아직 들고 있을 수 있다: 서버에 있을 때만 적고, 한 달이 지나면 더 묻지 않는다. 설치형 앱은 far 만 묻는다(제 사진은 폰에 둔 사본에서 되살린다)
  async function lookMedia() {
    var l = has(Media, 'has') ? await Media.pendingKeys() : null, ks = [], done = [], i, r; if (!l) return;
    S.sessions.forEach(function (s) { L.boxes(s).forEach(function (e) { e.media.forEach(function (x) { if (x && x.k && !x.up && !x.bad && l.indexOf(x.k) < 0 && !Media.local(x.k) && (x.far ? Date.now() - (x.at || 0) < 30 * 86400000 : !Nat)) ks.push(x); }); }); });
    for (i = 0; i < ks.length; i++) { r = await Media.has(ks[i].k); if (r != null && (r || !ks[i].far)) done.push((r ? '' : '!') + ks[i].k); }
    if (done.length && !lockLost) Media.onDone(done);
  }
  // 폰이 웹 엔진의 저장 프로세스를 끄면 이 폰에 있는 사진의 주소(blob:)가 죽는다: 저장 서버의 것으로 바꿔 보인다
  document.addEventListener('error', function (ev) {
    var el = ev.target, b = el && el.closest && /^blob:/.test(el.src || '') ? el.closest('[data-k]') : null, k = b ? b.getAttribute('data-k') : '', u = k && has(Media, 'forget') ? Media.url(k) : '';
    if (u) { Media.forget(k); el.src = u; }
  }, true);
  A.mediaDel = function (el) {
    var s = curSession(), k = el.getAttribute('data-k'); if (!s || !k || !shotBox(s, k)) return;
    confirmSheet('사진·영상 삭제', ['!되돌릴 수 없습니다.', '이 사진·영상을 지웁니다. 회원 운동일지에서도 빠집니다.'], '삭제', function () {
      NG.Live.cutMedia(s, k); M.putSession(s); refreshEntries(s);
      if (s.status === 'done' || s.reopened) NG.Live.mark(s.memberId);   // 다시 고치는 중이어도 회원에게 보이는 내용에서 뺀다
      return NG.Live.trash([k]);
    }, true);
  };
  A.mediaView = function (el) {
    var k = el.getAttribute('data-k'), t = el.getAttribute('data-t'), src = Media.local(k) || Media.url(k), s = curSession(), b = s && s.status !== 'done' ? shotBox(s, k) : null; if (!src) return;
    var to = b && (b !== s.pic || (s.entries || []).length);   // 운동에 넣거나 다른 운동으로 옮길 수 있다. 확정한 일지는 다시 고치기로 연 뒤에 옮긴다
    openSheet('mview', '사진·영상', t === 'v' ? '<video class="mview" data-k="' + esc(k) + '" src="' + esc(src) + '" controls playsinline autoplay muted></video>' : '<img class="mview" data-k="' + esc(k) + '" src="' + esc(src) + '" alt="">', '<button class="btn ghost" data-act="sheetClose">닫기</button>' + (to ? '<button class="btn" data-act="shotMove" data-k="' + esc(k) + '">' + (b === s.pic ? '운동 고르기' : '다른 운동으로') + '</button>' : ''), { full: true });
  };
  A.shotMove = function (el) {
    var s = curSession(), k = el.getAttribute('data-k'), b = s && shotBox(s, k), l; if (!b) { closeSheet(); return; }
    l = (s.entries || []).filter(function (e) { return e !== b && e.name; });
    openSheet('mmove', '어느 운동입니까?', '<div class="rows">' + l.map(function (e) { var t = needSets(e); return '<button class="row" data-act="shotTo" data-k="' + esc(k) + '" data-e="' + e.id + '"><span class="row-main"><span class="row-t">' + esc(e.name) + '</span>' + (t ? '<span class="row-s">' + esc(t) + '</span>' : '') + '</span></button>'; }).join('') +
      (b === s.pic ? '' : '<button class="row" data-act="shotTo" data-k="' + esc(k) + '" data-e=""><span class="row-main"><span class="row-t">운동 없이 수업 사진으로</span></span></button>') + '</div>', '<button class="btn ghost" data-act="sheetClose">취소</button>');
  };
  A.shotTo = function (el) {
    var s = curSession(), k = el.getAttribute('data-k'), id = el.getAttribute('data-e'), e = s && id ? entryOf(s, id) : null, b = s && shotBox(s, k), x; if (!b || (id && !e)) { closeSheet(); if (s) goneCard(); return; }
    if (e && (e.media || []).length >= L.SHOTS) { toast('한 운동에는 사진·영상을 ' + L.SHOTS + '개까지 넣습니다.', 'warn'); return; }
    x = b.media.filter(function (y) { return y && y.k === k; })[0]; b.media = b.media.filter(function (y) { return y !== x; }); delete x.au; delete x.own;
    if (e) (e.media = e.media || []).push(x); else { x.own = 1; L.picAdd(s, x); }   // own: 다시 정리해도 운동에 넣지 않는다
    if (s.pic && !s.pic.media.length) delete s.pic;
    M.putSession(s); closeSheet(); refreshEntries(s);
    toast(e ? e.name + '에 넣었습니다.' : '수업 사진으로 두었습니다.', '', 2500);
  };

  A.feel = function (el) {
    var s = curSession(); if (!s) return;
    var v = el.getAttribute('data-v'); s.feel = s.feel === v ? '' : v; M.touchSession(s);
    var bs = el.parentNode.querySelectorAll('.chip'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-v') === s.feel);
  };
  A.memo = function () {
    openSheet('memo', '메모 남기기', '<textarea id="memo-text" rows="4" aria-label="메모" placeholder="예: 오른쪽 무릎이 안쪽으로 모임"></textarea><p class="hint">AI가 일지를 쓸 때 참고합니다. <span class="nb">회원에게 그대로 나가지 않습니다.</span></p>',
      '<button class="btn" data-act="sheetClose">취소</button><button class="btn primary" data-act="memoSave">저장</button>');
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
    var s = curSession(), x = s && s.memos && s.memos[+el.getAttribute('data-i')]; if (!x) return;
    var t = String(x.text || '').replace(/\s+/g, ' ').trim();
    confirmSheet('메모 삭제', ['!되돌릴 수 없습니다.', '“' + (t.length > 40 ? t.slice(0, 40).replace(/\s\S*$/, '') + '…' : t) + '” 메모를 지웁니다.'], '삭제', function () {
      s.memos = s.memos.filter(function (y) { return y !== x; }); M.putSession(s);
      if (cur.name === 'lesson') { var b = $('memos'); if (b) b.innerHTML = V.memosHtml(s); } else render(true);
    }, true);
  };

  // 운동 고르기
  function lastEntry(mid, name, exceptSid) {
    var k = L.nameKey(name), list = M.sessionsOf(mid), me = exceptSid ? M.session(exceptSid) : null;   // 달리 적은 같은 운동(브릿지 · 글루트 브릿지)도 찾는다. 지난 수업을 채울 때는 그 뒤에 한 수업을 보지 않는다(M.prevRecord 와 같다)
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === exceptSid || list[i].status === 'live' || (me && list[i].startAt > me.startAt)) continue;
      for (var j = 0; j < (list[i].entries || []).length; j++) if (!list[i].entries[j].need && L.nameKey(list[i].entries[j].name) === k && L.filledSets(list[i].entries[j]).some(function (x) { return x.done; })) return list[i].entries[j];
    }
    return null;
  }
  function recentNames(mid, exceptSid) {
    var out = [], seen = {}, list = M.sessionsOf(mid);
    for (var i = 0; i < list.length && out.length < 8; i++) {
      if (list[i].id === exceptSid) continue;
      (list[i].entries || []).forEach(function (e) { if (e.need) return; var k = L.nameKey(e.name); if (!seen[k] && out.length < 8) { seen[k] = 1; out.push(e); } });
    }
    return out;
  }
  function exListHtml() {
    var q = (ui.exq || '').trim(), list = L.searchExercise(q, ui.expart, 50), html = '', s = curSession();
    if (q && !list.some(function (x) { return x.k === U.norm(q); })) html += '<button class="row" data-act="exCustom"><span class="row-t">“' + esc(q) + '” 직접 추가</span></button>';
    function row(attr, n, p) { return '<button class="row" ' + attr + ' data-n="' + esc(n) + '"><span class="row-t">' + esc(n) + '</span><span class="row-r">' + esc(p || '기타') + '</span></button>'; }
    if (!q && !ui.expart && s) {
      var have = {}, seen = {}, rec = recentNames(s.memberId, s.id);
      (s.entries || []).forEach(function (e) { have[U.norm(e.name)] = 1; });
      rec = rec.filter(function (e) { return !(ui.exTarget === 'session' && have[U.norm(e.name)]); });
      rec.forEach(function (e) { seen[U.norm(e.name)] = 1; });
      list = list.filter(function (x) { return !seen[U.norm(x.n)]; });   // 위에 있는 것을 아래에서 또 보이지 않는다
      if (rec.length) html = '<h3>최근에 한 운동</h3><div class="rows">' + rec.map(function (e) { return row('data-act="exRecent"', e.name, e.part); }).join('') + '</div><h3>전체 운동</h3>';
    }
    html += list.length ? '<div class="rows">' + list.map(function (x) { return row('data-act="exPick" data-i="' + x.i + '"', x.n, x.p); }).join('') + '</div>' : '';
    return html || '<p class="empty">찾는 운동이 없습니다. 이름을 입력하면 직접 추가할 수 있습니다.</p>';
  }
  function partChips() {
    return '<button class="chip' + (!ui.expart ? ' on' : '') + '" data-act="expart" data-v="">전체</button>' + L.PARTS.filter(function (p) { return p !== '기타'; }).map(function (p) { return '<button class="chip' + (ui.expart === p ? ' on' : '') + '" data-act="expart" data-v="' + p + '">' + p + '</button>'; }).join('');
  }
  function openEx(target) {
    ui.exTarget = target; ui.exq = ''; ui.expart = '';
    openSheet('ex', target === 'plan' ? '다음 수업 계획에 운동 추가' : '운동 추가', '<label class="fld find ex-find"><span>운동 검색</span><input type="search" data-inp="exq" placeholder="이름 또는 초성 (예: ㅅㅋㅌ)" autocomplete="off"></label><div class="chips scroll" id="exparts">' + partChips() + '</div><div id="exlist">' + exListHtml() + '</div>', '', { full: true });
  }
  A.addEx = function () { if (curSession()) openEx('session'); };
  A.padd = function () { if (curSession()) openEx('plan'); };
  I.exq = function (el) { ui.exq = el.value; var b = $('exlist'); if (b) b.innerHTML = exListHtml(); };
  A.expart = function (el) { ui.expart = el.getAttribute('data-v'); var p = $('exparts'); if (p) p.innerHTML = partChips(); var b = $('exlist'); if (b) b.innerHTML = exListHtml(); };
  A.exPick = function (el) { var x = L.exList()[+el.getAttribute('data-i')], n = el.getAttribute('data-n'); if (!x || x.n !== n) x = L.matchExercise(n); if (x) addExercise(x.n, x.p, x.u, x.ds, x.dr); };
  A.exRecent = function (el) { var n = el.getAttribute('data-n'), x = L.matchExercise(n); if (x && U.norm(x.n) === U.norm(n)) addExercise(x.n, x.p, x.u, x.ds, x.dr); else addExercise(n, '기타', 'rep', 3, 10); };
  A.exCustom = function () { var q = (ui.exq || '').trim(); if (q) addExercise(q.slice(0, 40), '기타', 'rep', 3, 10); };
  // 손으로 넣은 운동 줄 하나를 목록 끝에 놓는다. 수업 중이면 넣은 때(addAt)를 적어 둔다: 정리한 뒤 그때 하던 운동의 자리에 놓인다
  function handPut(s, e) {
    if (s.status === 'live') e.addAt = Date.now(); else e.late = 1;   // late: 수업이 끝난 뒤 넣은 운동. 완료하지 않은 세트가 "하지 않은 세트"라는 뜻이 아니다
    s.entries = s.entries || []; s.entries.push(e);
    M.putSession(s); refreshEntries(s);
  }
  function hasName(s, name) { return (s.entries || []).some(function (e) { return U.norm(e.name) === U.norm(name); }); }
  // 지난번에 세운 계획에서 한 줄을 오늘 운동에 넣는다
  A.planPut = function (el) {
    var s = curSession(), np = s && M.planFor(s), n = el.getAttribute('data-n'), it = np && np.items.filter(function (x) { return x.name === n; })[0]; if (!it) return;
    if (hasName(s, n)) { toast('이미 오늘 운동에 있습니다.', 'warn'); return; }
    handPut(s, L.planRow(it)); toast(n + ' 추가');
  };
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
    if (hasName(s, name)) { closeSheet(); toast('이미 오늘 운동에 있습니다.', 'warn'); return; }
    if (prev) L.filledSets(prev).filter(function (x) { return x.done; }).forEach(function (x) { sets.push({ w: x.w, r: x.r, done: false }); });
    if (!sets.length) for (i = 0; i < (ds || 3); i++) sets.push({ w: null, r: dr || null, done: false });
    var e = { id: U.uid('e'), name: name, part: part, unit: unit || 'rep', sets: sets, note: '', src: 'manual' };
    closeSheet(); handPut(s, e);
    toast(name + ' 추가' + (prev ? ' · 지난번 기록을 불러왔습니다' : ''));
    var node = document.querySelector('.ex[data-e="' + e.id + '"]'); if (node && node.scrollIntoView) { try { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }
  }

  // 말로 기록
  var VOICE_MAX = 90000;   // 종이 일지의 운동 여덟 개를 읽는 데 40초쯤 걸린다
  function voiceHtml() {
    var v = ui.voice, got = v.phase === 'result', n = got ? v.items.length : 0, h = n ? '' : '<p class="sub">“벤치프레스 60킬로 10회 <span class="nb">3세트”처럼 말하세요.</span></p>';
    if (v.phase === 'stt') h += '<div class="ai-st run voice-run"><i class="spin"></i><span>받아쓰는 중입니다.</span></div>';
    else h += '<button class="mic-btn' + (v.phase === 'rec' ? ' on' : n ? ' again' : '') + '" data-act="voiceMic">' + V.IC.mic + '<span>' + (v.phase === 'rec' ? '말하는 중 <small>다 말했으면 누르세요</small>' : '눌러서 말하기') + '</span></button>';
    if (v.err) h += '<p class="rec-err">' + esc(v.err) + '</p>';
    if (n) h += '<h3>읽은 결과</h3><div class="rows voice-got">' + v.items.map(function (it, i) {
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(it.name) + (it.known ? '' : '<span class="tag">목록에 없는 이름</span>') + '</span><span class="row-s">' + '<span class="nb">' + esc(L.setsSummary(it) || '무게·횟수 없음').split(', ').join(',</span> <span class="nb">') + '</span></span></span><button class="link" data-act="voiceDel" data-i="' + i + '">빼기</button></div>';
    }).join('') + '</div>';
    else if (got) h += '<p class="rec-err">운동을 찾지 못했습니다. 다시 말하거나 글을 고쳐 주세요.</p>';
    return h + '<label class="fld"><span' + (got ? '' : ' hidden') + '>받아쓴 글</span><textarea id="voice-text" rows="2" aria-label="' + (got ? '받아쓴 글' : '글로 적기') + '" placeholder="글로 적어도 됩니다">' + esc(v.text) + '</textarea></label>' +
      '<button class="btn wide" data-act="voiceParse">글 읽기</button>';
  }
  // 다 말한 뒤 누를 단추 하나는 창 아래에 붙여 둔다: 운동이 셋만 돼도 글 아래로 밀려 화면 밖이 된다
  function voiceRefresh() {
    if (calm('voice', voiceRefresh)) return;
    var b = $('sheet-b'), v = ui.voice, f, n; if (!b || sheetOpen !== 'voice' || !v) return;
    b.innerHTML = voiceHtml(); fitAreas(b);
    f = b.nextSibling; n = v.phase === 'result' ? v.items.length : 0; if (f) f.remove();
    if (n) b.insertAdjacentHTML('afterend', '<div class="sheet-f"><button class="btn primary" data-act="voiceAdd">운동 ' + n + '개를 기록에 추가</button></div>');
  }
  A.voice = function () {
    var vs = curSession(); if (!vs) return;
    var vm = M.member(vs.memberId);
    if (!recOk(vm)) { csSheet(vm, '동의 전이라 말로 기록을 쓰지 않습니다. 말한 내용이 받아쓰기 업체로 가기 때문입니다.', '“운동 추가”로 넣어 주세요.'); return; }
    openSheet('voice', '말로 기록', '');
    ui.voice = { phase: 'idle', text: '', items: [], err: '' };
    voiceRefresh();
  };
  A.voiceMic = async function () {
    var v = ui.voice; if (!v) return;
    if ($('voice-text')) v.text = $('voice-text').value;
    if (v.phase === 'rec') {
      clearTimeout(ui.clipT);
      var cut = v.cut, end = v.end; v.cut = v.end = false;
      v.phase = 'stt'; voiceRefresh();
      var blob = await Rec.clipStop();
      if (ui.voice !== v) return;
      if (!blob) { v.phase = 'idle'; v.err = (cut ? (Nat ? '' : '마이크가 바뀌면서 ') + '녹음이 끊겼습니다.' : '소리가 녹음되지 않았습니다.') + ' 다시 눌러 말해 주세요.'; voiceRefresh(); return; }
      try {
        var vs = curSession(), t = plainTx(sttRes(await AI.stt(blob, { eng: vs ? sttEng(M.member(vs.memberId)) : 'groq', words: NG.Mid.words(vs) })).text);
        if (ui.voice !== v) return;
        if (!t) { v.phase = 'idle'; v.err = '받아쓴 글이 없습니다. 조금 더 크게, 폰 가까이에서 말해 주세요.'; }
        else { v.text = t; v.items = L.parseVoice(t); v.phase = 'result'; v.err = cut || end ? (cut ? (Nat ? '' : '마이크가 바뀌면서 ') + '녹음이 끊겨' : '한 번에 말할 수 있는 ' + VOICE_MAX / 1000 + '초가 지나') + ' 여기까지만 받아썼습니다. 빠진 운동은 추가한 뒤 다시 말해 주세요.' : ''; }
      } catch (e) { if (ui.voice !== v) return; v.phase = 'idle'; v.err = '받아쓰기 실패: ' + ((e && e.message) || e) + ' 아래 칸에 글로 입력할 수 있습니다.'; }
      voiceRefresh();
      return;
    }
    if (v.phase === 'stt' || v.opening) return;
    v.err = ''; v.opening = true;   // 마이크를 여는 동안 한 번 더 눌러도 두 번 시작하지 않는다
    try {
      await Rec.clipStart();
      if (ui.voice !== v) { clipEnd(); return; }
      v.phase = 'rec';
      clearTimeout(ui.clipT); ui.clipT = setTimeout(function () { if (ui.voice === v && v.phase === 'rec') { v.end = true; A.voiceMic(); } }, VOICE_MAX);
      // 수업 마이크를 다시 잡으면 이 녹음도 끊긴다: '말하는 중'으로 두지 않고 그때까지 말한 것을 받아쓴다
      var at = Date.now(), chk = setInterval(function () {
        if (ui.voice !== v || v.phase !== 'rec') { clearInterval(chk); return; }
        if (Date.now() - at > 1500 && !clipOn()) { clearInterval(chk); v.cut = true; A.voiceMic(); }
      }, 500);
    } catch (e) { v.err = (e && e.message) || '녹음을 시작하지 못했습니다.'; }
    v.opening = false;
    if (ui.voice === v) voiceRefresh();
  };
  A.voiceParse = function () {
    var v = ui.voice; if (!v || after.voice || v.phase === 'rec' || v.phase === 'stt') return;   // after.voice: 누르는 사이에 받아쓴 글이 왔다. 곧 그 글과 읽은 결과를 그린다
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
      if (!ex) {
        ex = { id: U.uid('e'), name: it.name, part: it.part, unit: it.unit, sets: it.sets.map(function (x) { return { w: x.w, r: x.r, done: true }; }), note: '', src: 'voice', touched: true };
        if (!ex.sets.length) { ex.sets.push({ w: null, r: null, done: false }); ex.did = true; }   // 이름만 말했다: 한 운동이지만 숫자는 모른다
        if (s.status === 'live') ex.addAt = Date.now();
        s.entries.push(ex); return;
      }
      if (!it.sets.length && (ex.need || !perf(ex))) { var f = L.filledSets(ex); f.forEach(function (x) { x.done = true; delete x.off; }); if (!f.length) ex.did = true; }
      it.sets.forEach(function (ns) {
        var slot = null;
        for (var i = 0; i < ex.sets.length; i++) if (!ex.sets[i].done) { slot = ex.sets[i]; break; }
        if (slot) { if (ns.w != null) slot.w = ns.w; if (ns.r != null) slot.r = ns.r; slot.done = true; }
        else ex.sets.push({ w: ns.w, r: ns.r, done: true });
      });
      ex.touched = true;
      if (ex.need) { delete ex.need; delete ex.was; ex.did = true; }   // 말로 직접 기록했으니 확인한 것으로 본다
    });
    closeSheet();
    if (s.status === 'live') { M.putSession(s); refreshEntries(s); } else afterConfirm(s);
    toast('운동 ' + n + '개를 기록했습니다.');
  };

  // ---------- 말로 정리하기 ----------
  // 수업이 끝난 뒤 트레이너가 30초쯤 말해서 정리한다. 받아쓴 글이 부실하거나 아예 없는 수업(빈 리포트)을 채우는 길이기도 하다.
  // 트레이너 본인의 목소리지만 회원의 수업을 말한 것이다: 수업 중 녹음과 똑같이, 그 회원이 서명한 동의서에 적힌 업체로만 보낸다(recapSend).
  var RECAP_HELP = '한 운동과 무게·횟수, 잘된 점, 다음에 볼 점을 말하세요.';
  var RECAP_MAX = 120000;
  function recapCtl() {
    var r = ui.recapS; if (!r) return '';
    var h = '', on = r.phase === 'rec', ta = $('recap-t');
    if (r.phase === 'stt') h += '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중입니다.</span></div>';
    else h += '<button class="mic-btn' + (on ? ' on' : '') + '" data-act="recapMic" aria-pressed="' + (on ? 'true' : 'false') + '">' + ((V.IC && V.IC.mic) || '') + '<span>' + (on ? '다 말했으면 누르세요' : ta && ta.value.trim() ? '더 말하기' : '눌러서 말하기') + '</span></button>';
    if (on) h += '<p class="rec-in"><span class="rec-in-t" id="recap-el">00:00 / 02:00</span><span class="lv big" title="들어오는 소리 크기"><i id="recap-lv"></i></span></p>';
    if (r.err) h += '<p class="rec-err">' + esc(r.err) + '</p>';
    if (r.phase === 'idle' && recapHeld(r.sid)) h += '<button class="btn tonal wide" data-act="recapAgain">방금 녹음 다시 받아쓰기</button><p class="hint warn-t">이 녹음은 앱을 닫으면 사라집니다.</p>';
    return h;
  }
  // 받아쓰지 못한 말로 정리 녹음(이 화면에만 들고 있다. 앱을 닫으면 사라진다)
  function recapHeld(sid) { return ui.recapBlob && ui.recapBlob.sid === sid ? ui.recapBlob.blob : null; }
  function recapRefresh() { if (calm('recap', recapRefresh)) return; var b = $('recap-ctl'); if (b && sheetOpen === 'recap') b.innerHTML = recapCtl(); }
  // 창이 닫히거나 다른 창으로 바뀔 때: 적어 둔 글(지운 것도)은 다시 열 때까지 기억하고, 말하던 중이었으면 거기까지 받아써서 이어 붙인다
  function recapKeep() {
    var r = ui.recapS, t = $('recap-t');
    if (r && t) recapSave(r.sid, t.value);
    clearTimeout(ui.clipT);
    if (r && r.phase === 'rec') recapStop(r);
    ui.recapS = null;
  }
  // 아직 '정리에 반영'을 누르지 않은 글. 수업 기록에 같이 두어 앱이 닫혀도 남는다(회원에게 나가는 내용에는 들어가지 않는다)
  function recapSave(sid, t) {
    var s = M.session(sid); if (!s) return;
    t = String(t || '');
    if (t === String((s.recap && s.recap.t) || '')) { if (s.recapD == null) return; delete s.recapD; } else if (s.recapD === t) return; else s.recapD = t;
    M.touchSession(s);
  }
  function recapNow(s) { return s.recapD != null ? s.recapD : String((s.recap && s.recap.t) || ''); }
  function recapJoin(a, b) { a = String(a || '').replace(/\s+$/, ''); return a ? a + ' ' + b : b; }
  // 받아쓴 글을 넣는다: 같은 수업의 창이 열려 있으면 글 칸에, 닫혔으면 다음에 열 때 보이도록 보관한다
  function recapPut(sid, t) {
    var ta = ui.recapS && ui.recapS.sid === sid && sheetOpen === 'recap' ? $('recap-t') : null;
    if (ta) { ta.value = recapJoin(ta.value, t); fitArea(ta); recapSave(sid, ta.value); return; }
    var s = M.session(sid); if (!s) return;
    recapSave(sid, recapJoin(recapNow(s), t));
    toast('말한 내용을 받아써 두었습니다. “말로 정리하기”를 다시 열면 이어서 쓸 수 있습니다.', '', 6000);
  }
  A.recap = function () {
    var s = cur.name === 'review' ? M.session(cur.id) : null; if (!s || s.status === 'live' || s.imp || sheetOpen === 'recap') return;
    var rm = M.member(s.memberId);
    if (!recOk(rm)) { csSheet(rm, '동의 전이라 말로 정리하기를 쓰지 않습니다. 말하거나 적은 내용이 받아쓰기와 AI 업체로 가기 때문입니다.', '운동과 요약은 이 화면에서 직접 적을 수 있습니다.'); return; }
    var keep = recapNow(s);
    openSheet('recap', '말로 정리하기', '<div class="gate recap"><p class="sub">' + esc(RECAP_HELP) + '</p><div id="recap-ctl"></div>' +
      '<label class="fld"><span>말한 내용</span><textarea id="recap-t" class="recap-t" rows="5" maxlength="4000" placeholder="예: 스쿼트 20킬로 12개 3세트. 깊이가 좋아졌습니다.">' + esc(keep) + '</textarea></label>' +
      '<p class="hint">회원에게 그대로 보이지 않습니다.' + (s.status === 'done' ? ' 확정한 일지는 다시 고치는 상태로 바꾼 뒤 정리합니다.' : '') + '</p></div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button><button class="btn primary" data-act="recapApply">정리에 반영</button>', { full: true });
    ui.recapS = { sid: s.id, phase: 'idle', err: '', at: 0 };
    recapRefresh();
  };
  A.recapMic = async function () {
    var r = ui.recapS; if (!r || r.phase === 'stt' || r.opening) return;
    if (r.phase === 'rec') return recapStop(r);
    r.err = ''; r.opening = true;   // 마이크를 여는 동안 한 번 더 눌러도 두 번 시작하지 않는다
    try {
      await Rec.clipStart({ maxMs: RECAP_MAX });
      if (ui.recapS !== r) { clipEnd(); return; }
      r.phase = 'rec'; r.at = Date.now();
      // rec.js 가 최대 길이에서 저절로 멈추지만, 그보다 조금 먼저 여기서 멈춰 받아쓰기로 넘긴다
      clearTimeout(ui.clipT); ui.clipT = setTimeout(function () { if (ui.recapS === r && r.phase === 'rec') recapStop(r); }, RECAP_MAX - 2000);
    } catch (e) { r.err = (e && e.message) || '녹음을 시작하지 못했습니다.'; }
    r.opening = false;
    if (ui.recapS === r) recapRefresh();
  };
  async function recapStop(r) {
    if (!r || r.phase !== 'rec') return;
    clearTimeout(ui.clipT);
    r.phase = 'stt'; recapRefresh();
    var blob = null;
    try { blob = await Rec.clipStop(holdMs(M.session(r.sid))); } catch (e) { blob = null; }   // 말한 것을 받아써 정리할 때까지 마이크를 닫지 않는다
    if (!blob) { r.phase = 'idle'; r.err = '소리가 녹음되지 않았습니다. 다시 눌러 말하거나 아래 칸에 글로 적어 주세요.'; if (ui.recapS === r) recapRefresh(); return; }
    return recapSend(r, blob);
  }
  var RECAP_NO = '말로 정리한 녹음을 받아쓰지 못했습니다. “말로 정리하기”를 다시 열어 확인해 주세요.';
  async function recapSend(r, blob) {
    var was = ui.recapBlob, h = (was && was.blob === blob && was.h) || DB.hold(blob), b = blob;
    r.phase = 'stt'; r.err = ''; ui.recapBlob = { sid: r.sid, blob: blob, h: h };
    if (ui.recapS === r) recapRefresh();
    function drop() { if (ui.recapBlob && ui.recapBlob.h === h) ui.recapBlob = null; }
    if (!(await DB.alive(b))) b = h.again();   // 들고 있던 녹음이 사라졌으면 따로 들고 있던 내용으로 다시 만든다
    if (!b) {   // 그것도 없다: 빈 것을 보내지 않는다
      drop(); r.phase = 'idle'; r.err = '방금 녹음이 폰에서 지워졌습니다. 다시 눌러 말하거나 아래 칸에 글로 적어 주세요.';
      if (ui.recapS === r) recapRefresh(); else toast(RECAP_NO, 'warn', 6000);
      return;
    }
    try {
      var rs = M.session(r.sid), t = plainTx(sttRes(await AI.stt(b, { eng: rs ? sttEng(M.member(rs.memberId)) : 'groq', words: NG.Mid.words(rs) })).text);
      drop();
      if (t) recapPut(r.sid, t); else r.err = '받아쓴 글이 없습니다. 조금 더 크게 말하거나 아래 칸에 글로 적어 주세요.';
    } catch (e) {
      // 다시 보내도 되는 실패면 녹음을 들고 있다가 다시 받아쓸 수 있게 한다
      if (e && e.bad) drop();
      r.err = e && e.budget ? '오늘 받아쓰기 횟수를 다 썼습니다. 아래 칸에 글로 적거나, 앱을 닫지 않고 두었다가 내일 다시 받아쓰세요.' : '받아쓰기 실패: ' + ((e && e.message) || e) + ' 아래 칸에 글로 적을 수 있습니다.';
      if (ui.recapS !== r) toast(RECAP_NO, 'warn', 6000);
    }
    r.phase = 'idle';
    recapRefresh();
  }
  A.recapAgain = function () {
    var r = ui.recapS, b = r && recapHeld(r.sid); if (!b || r.phase !== 'idle' || r.opening) return;
    return recapSend(r, b);
  };
  A.recapApply = function () {
    var r = ui.recapS, s = r && M.session(r.sid); if (!s) { closeSheet(); return; }
    if (r.phase === 'rec' || r.opening) { toast('녹음을 멈춘 뒤 눌러 주세요.', 'warn'); return; }
    if (r.phase === 'stt') { toast('받아쓰기가 끝난 뒤 눌러 주세요.', 'warn'); return; }
    var t = val('recap-t').slice(0, 4000);
    if (!t) { toast('말로 녹음하거나 글로 적은 뒤 눌러 주세요.', 'warn'); return; }
    // rec = 지금 적혀 있는 숫자들(뒤에 손으로 고친 숫자를 가려내는 데 쓴다), h = 앞서 반영한 글과 그때의 숫자들
    var rec = {}, was = s.recap;
    if (has(L, 'numSig')) (s.entries || []).forEach(function (e) { rec[e.id] = L.numSig(e); });
    s.recap = { t: t, at: Date.now(), rec: rec }; delete s.recapD;
    // 고친 글에서 빠진 문장에 대해서는 더 묻지 않는다
    (s.entries || []).forEach(function (e) { if (e.say && (!has(L, 'evNorm') || L.evNorm(t).indexOf(L.evNorm(e.say.q)) < 0)) delete e.say; });
    if (was && was.t && was.rec) s.recap.h = (was.h || []).concat([{ t: was.t, rec: was.rec }]).slice(-6);
    // 트레이너가 직접 말한 운동은 앞에서 아님으로 지웠거나 빼고 확정했더라도 다시 찾게 한다.
    // 앞서 반영한 글에 그대로 있던 문장은 보지 않는다: 그 문장의 운동은 그 뒤에 아님·빼기로 답한 것이다.
    var ot = String((was && was.t) || ''), says = function (x) { return String(x).split(/[.!?\n]+/).filter(U.norm); }, old = says(ot).map(U.norm);
    var raw = ot && t.indexOf(ot) === 0 ? t.slice(ot.length) : says(t).filter(function (x) { return old.indexOf(U.norm(x)) < 0; }).join('. '), add = U.norm(raw);
    // 줄여 부른 이름(벤치)도 알아듣되, 다른 운동의 이름에 든 낱말(숄더 프레스의 프레스)로는 되살리지 않는다(logic.js 의 callsEx)
    var calls = function (k) { return has(L, 'callsEx') ? L.callsEx(raw, k) : add.indexOf(k) >= 0 || teller([], [k])(add); };
    [s.aiNo, s.susAsk].forEach(function (o) { Object.keys(o || {}).forEach(function (k) { if (k && calls(k)) delete o[k]; }); });
    s.recap.add = L.evNorm(raw) || (was && was.add) || ''; if (!L.evNorm(raw) && was && was.no) s.recap.no = was.no;   // 새로 말한 것이 없으면 앞의 답을 이어받는다
    M.putSession(s);
    var run = function () {
      s.aiTry = 0;
      // 받아쓰기를 기다리는 중(wait)이면 아직 AI에 보내기 전이라 이 글도 함께 들어간다. 이미 보냈으면 끝난 뒤 한 번 더 한다.
      if (ui.orgBusy[s.id] && s.aiState !== 'run') toast('받아쓰기가 끝나면 말로 정리한 내용을 함께 넣어 정리합니다.', '', 4000);
      else if (ui.orgBusy[s.id]) { ui.orgAgain[s.id] = true; toast('하던 정리가 끝나면 말로 정리한 내용을 넣어 다시 정리합니다.', '', 4000); }
      else { ui.aiAsk = { id: s.id, at: Date.now() }; organize(s.id); }
    };
    if (s.status === 'done') {
      // 확정한 일지: 다시 고치는 상태로 바꾼 뒤 정리한다
      ui.recapS = null;
      confirmSheet(REOPEN_T, REOPEN_X + ' 말한 내용으로 일지를 다시 정리합니다.', '다시 고치고 정리', function () { if (reopen(s)) run(); });
      return;
    }
    ui.recapS = null; closeSheet();
    run();
  };

  // ---------- 일지 검토 ----------
  function planEdited(s) { s.edited = s.edited || {}; s.edited.next = true; syncPlan(s); M.touchSession(s); }
  // 확정한 최근 일지의 계획을 고치면 회원의 다음 수업 계획도 같이 바뀐다
  function syncPlan(s) {
    var m = s.status === 'done' ? M.member(s.memberId) : null, p = m && m.nextPlan;
    if (p && (p.from === s.id || p.fs === s.id)) planTo(s, m);
  }
  // 이 수업의 다음 계획을 회원에게 저장한다 → 'plan' 저장함 · 'focus' 초점만 바꿈 · 'newer' 더 최근 수업의 계획이 있어 두었음 · '' 저장할 것이 없음
  // 운동 줄이 있으면 통째로 바꾼다. 오늘 한 운동으로 만든 줄을 직접 모두 지웠거나, 이 수업에서 저장했던 계획을 비웠으면 저장된 것도 비운다.
  // 줄 없이 초점만 적었으면 앞 수업에서 저장해 둔 운동은 그대로 두고 초점만 바꾼다(fs = 그 초점을 적은 수업). 줄을 넣었다가 도로 지운 것처럼 달라진 것이 없으면 건드리지 않는다
  function planTo(s, m) {
    var old = m.nextPlan, np = s.next, ed = s.edited || {}, own = ownFocus(s), has1 = hasPlan(s), mine = !!old && old.from === s.id;
    if (!np || !(has1 || ed.next || own != null)) return '';
    if (old && [old.from, old.fs].some(function (id) { var x = id && id !== s.id ? M.session(id) : null; return x && x.startAt > s.startAt; })) return has1 ? 'newer' : '';
    if (!(np.items || []).length && !mine && !(ed.next && L.nextPlanFromSession(s).items.length)) {
      if (own == null) return '';
      if ((L.planShow(old) || { items: [] }).items.length) {
        if (!own.trim() && old.fs !== s.id) return '';
        old.focus = own; old.fs = s.id; M.putMember(m); return own.trim() ? 'focus' : '';
      }
    }
    m.nextPlan = U.clone(np); m.nextPlan.from = s.id; M.putMember(m);
    return has1 ? 'plan' : '';
  }
  function refreshPlan(s) { if (lateAll()) return; var b = $('plan-edit'); if (b) b.innerHTML = V.planEditHtml(s); }
  I.pfocus = function (el) {
    var s = curSession(); if (!s) return;
    s.next = s.next || { focus: '', items: [], by: 'rule' }; s.edited = s.edited || {};
    s.next.focus = el.value; s.edited.focus = true; syncPlan(s); M.touchSession(s);
  };
  // 화면의 줄이 가리키는 계획 항목. 화면을 그린 뒤 계획이 바뀌었으면 줄 번호가 아니라 화면에 보이는 이름으로 찾는다. 없으면 -1
  function planIdx(s, el) {
    var row = el.closest ? el.closest('.plan-row') : null, nm = row && row.querySelector('[data-k="name"]'), i = +el.getAttribute('data-i'), l = s.next.items || [];
    if (!nm) return l[i] ? i : -1;
    var was = nm._was != null ? nm._was : nm.defaultValue, same = function (it) { return !!it && String(it.name || '') === was; };
    if (same(l[i])) return i;
    for (var j = 0; j < l.length; j++) if (same(l[j])) return j;
    refreshPlan(s); toast('계획이 방금 바뀌었습니다. 바뀐 계획에서 다시 고쳐 주세요.', 'warn', 4000);
    return -1;
  }
  // 줄에 붙은 메모(지난번 전 세트 완료 → +5kg)는 앱이나 AI가 정한 운동·숫자의 설명이고, 화면에서 고칠 수 없다. 트레이너가 다른 운동으로 바꾸거나 숫자를 고쳐 맞지 않게 되면 지운다
  function noteOff(it, el) {
    it.note = ''; delete it.carry;
    var r = el.closest ? el.closest('.plan-row') : null, n = r && r.querySelector('.plan-note'); if (n) n.remove();
  }
  I.pitem = function (el, ev) {
    var s = curSession(); if (!s || !s.next) return;
    var it = s.next.items[planIdx(s, el)], k = el.getAttribute('data-k'); if (!it) return;
    var was = k === 'name' ? U.norm(it.name) : it[k];
    if (k === 'name' && /\n/.test(el.value)) el.value = el.value.replace(/\s*\n\s*/g, ' ');   // 긴 이름이 다 보이게 여러 줄 칸을 쓴다. 이름에는 줄바꿈을 넣지 않는다
    if (k === 'name') { it.name = el._was = el.value; var x = L.matchExercise(el.value); if (x && U.norm(x.n) === U.norm(el.value)) { it.part = x.p; it.unit = x.u; } }
    else if (k === 'sets') { it.sets = Math.max(1, Math.min(12, parseInt(el.value, 10) || 1)); if (ev && ev.type === 'change') el.value = it.sets; }
    else it[k] = U.num(el.value);
    if (k === 'name' ? U.norm(it.name) !== was : it[k] !== was && /^지난번/.test(it.note || '')) noteOff(it, el);
    planEdited(s);
  };
  A.pdel = function (el) {
    var s = curSession(); if (!s || !s.next) return;
    var i = planIdx(s, el), r = el.closest('.plan-row'), a = document.activeElement; if (i < 0) return;
    if (a && r && r.contains(a)) a.blur();   // 이 줄에 커서를 둔 채 지웠다: 적던 칸을 먼저 마친다. 줄을 없앤 뒤에 마치면 "계획이 방금 바뀌었습니다"라고 잘못 알린다
    s.next.items.splice(i, 1); planEdited(s); refreshPlan(s);
  };
  A.prule = function () {
    var s = curSession(); if (!s) return;
    M.flush();
    var np = L.nextPlanFromSession(s);
    if (!np.items.length) { toast('오늘 기록한 운동이 없어 계획을 만들 수 없습니다.', 'warn'); return; }
    np.focus = (s.next && s.next.focus) || '';
    s.next = keepFocus(s, np); planEdited(s); refreshPlan(s); toast('오늘 기록 기준으로 다시 만들었습니다.');
  };
  // 수업 확인을 남길 수 있는가: 아직 확인이 없거나, 앱이 자동으로 남긴 확인뿐일 때(서명·종이·트레이너 확인으로 바꾼다)
  function cfCan(s) { return !!(s && !s.imp && (!s.confirm || s.confirm.m === 'auto')); }
  // 확인 창을 여는 동안 늦은 자동 확인을 미룬다(autoLate). 돌려주는 값: 일지 확정에서 넘어온 창이면 true(기록한 뒤 확정을 이어 간다)
  function cfHold(s) { var fin = !!(ui.finO && ui.finO.sid === s.id && ui.finO.ask); ui.finO = { sid: s.id, fin: fin }; return fin; }
  function cfDone(s, method, sig, label, fin) {
    var had = S.ledger.some(function (l) { return l.type === 'use' && l.sessionId === s.id; });
    if (!M.confirm(s, method, sig)) { toast('이미 수업 확인이 있어 새로 기록하지 않았습니다.', 'warn', 4000); render(true); return; }
    if (!had && method === 'trainer' && M.textRecord(s).ch < M.TEXT_MIN) NG.Cnt.log('conf', M.member(s.memberId), { why: U.mdw(s.startAt) + ' 수업', to: NG.Cnt.now(s.memberId) });   // 서명도 받아쓴 글도 없이 차감했다
    var end = had ? '' : endWord(s), msg = label + (had ? ' 기록했습니다. 횟수는 이미 1회 차감되어 있습니다.' : ' 기록하고 1회 차감했습니다.' + end);
    toast(msg, '', end ? 6000 : 3500); render(true);
    if (fin) finalizeNext(s, { msg: msg });
  }
  A.confirmPaper = function () {
    var s = curSession(); if (!cfCan(s)) return;
    var fin = cfHold(s);
    confirmSheet('종이 서명으로 기록', '종이에 회원 서명을 받았습니다. 횟수 1회를 차감합니다.', '기록', function () { cfDone(s, 'paper', '', '종이 서명으로 수업 확인을', fin); });
  };
  A.confirmTrainer = function () {
    var s = curSession(); if (!cfCan(s)) return;
    var fin = cfHold(s);
    confirmSheet('트레이너 확인으로 기록', '회원 서명 없이 기록하고 횟수 1회를 차감합니다.', '기록', function () { cfDone(s, 'trainer', '', '트레이너 확인으로 수업 확인을', fin); });
  };
  A.confirmSign = function () {
    var s = curSession(); if (!cfCan(s)) return;
    cfHold(s);
    var m = M.member(s.memberId) || { name: '' };
    openSheet('sign', '회원 서명', '<p class="sign-who">' + esc(m.name) + ' 회원 본인이 서명해 주세요.</p> <p class="sub">' + U.mdw(s.startAt) + ' <span class="sign-at">' + U.hm(s.startAt) + '–' + U.hm(s.endAt || Date.now()) + '</span> 수업 1회를 확인합니다.</p><div class="sign-wrap"><canvas id="sign2" class="sign" aria-label="서명 칸"></canvas><span class="sign-ph">여기에 서명</span></div>',
      '<button class="btn ghost" data-act="signClear">지우기</button><button class="btn primary" data-act="signSave">서명 저장</button>');
    initSign($('sign2'));
  };
  A.signSave = function () {
    var s = curSession(), c = $('sign2'); if (!s) return;
    if (!c || !c._ink) { toast('서명 칸에 서명해 주세요.', 'warn'); return; }
    var sig = ''; try { sig = c.toDataURL('image/png'); } catch (e) { }
    var fin = !!(ui.finO && ui.finO.sid === s.id && ui.finO.fin);
    closeSheet(); cfDone(s, 'sign', sig, '회원 서명으로 수업 확인을', fin);
  };
  A.unconfirm = function () {
    var s = curSession(); if (!s || !s.confirm) return;
    confirmSheet('확인 취소', '수업 확인 기록을 지우고 차감한 1회를 되돌립니다.', '확인 취소', function () { cntBack(s, '확인 취소', function () { M.unconfirm(s); }); toast('확인을 취소하고 1회를 되돌렸습니다.'); render(true); }, true, '그대로 두기');
  };
  // 차감을 되돌리는 일(go)을 하고, 되돌린 것이 있으면 적는다(횟수 승인: count.js)
  function cntBack(s, what, go) {
    var had = S.ledger.some(function (l) { return l.type === 'use' && l.sessionId === s.id; }), r = go();
    if (had) NG.Cnt.log('undo', M.member(s.memberId), { q: 1, why: U.mdw(s.startAt) + ' 수업 ' + what, to: NG.Cnt.now(s.memberId) });
    return r;
  }
  // ---- 확정한 일지 다시 고치기: 수업 확인과 차감은 그대로 두고, 다시 확정할 때까지 회원 운동일지에는 확정했던 내용(pubKeep)이 그대로 나간다
  var REOPEN_T = '확정한 일지를 다시 고칩니다', REOPEN_X = '차감은 그대로입니다. 다시 확정할 때까지 회원에게는 지금 내용이 보입니다.';
  function reopen(s) {
    if (!s || s.status !== 'done' || s.imp) return false;
    M.flush();
    try {
      var p = M.reportPayload(s);
      ['t', 'v', 'br', 'tr', 'n'].forEach(function (k) { delete p[k]; });
      s.pubKeep = p;
    } catch (e) { }
    delete s.emptyOk;   // '내용 없이 확정'은 그때 한 번만 받은 답이다. 다시 확정할 때 다시 묻는다.
    // 1.7 이 정리한 일지: 그때 AI가 넣은 운동은 확인을 거친 적이 없다. 손대지 않은 것은 맞음/아님을 다시 묻는다(회원 운동일지에는 pubKeep 이 그대로 나간다)
    if (has(M, 'askOld')) M.askOld(s);
    if (s.txLate) { delete s.txLate; s.aiLate = true; }   // 확정한 뒤에 온 글: 이제 다시 정리하면 들어간다
    s.status = 'draft'; s.reopened = true;
    ruleCond(s);   // 확정한 뒤 숫자를 고쳐 회원 상태 칸이 비었으면 여기서 채운다: 다시 확정할 때 화면에 없던 글이 나가지 않게
    M.putSession(s);
    if (cur.name === 'review' && cur.id === s.id) render(true);
    return true;
  }
  A.reopen = function () {
    var s = curSession(); if (!s || s.status !== 'done') return;
    if (s.imp) { toast('옮긴 기록은 이 화면에서 바로 고칠 수 있습니다.'); return; }
    confirmSheet(REOPEN_T, REOPEN_X, '다시 고치기', function () { if (reopen(s)) toast('고친 뒤 “일지 확정”을 누르면 회원 운동일지에 반영됩니다.', '', 4500); });
  };
  // ---- 일지 확정
  // pre: 방금 이 확정에 앞서 한 일(수업 확인·차감). 확정 알림에 함께 적는다.
  // 확정할 때 회원에게 나갈 모습으로 만든다. 확정하기 전에 보여 주는 창(lateRows)도 수업을 베낀 것에 이것을 불러, 보인 것과 나가는 것이 같게 한다
  function finShape(s) {
    // 확인하지 않은 제안은 뺀다. 한 운동은 숫자가 없어도 남기고, 하지 않았더라도 무게·횟수가 적힌 줄은 예전처럼 남긴다(다음 계획에 쓴다).
    dropNeeds(s);
    var kept = function (e) { return perf(e) || L.filledSets(e).length; }, out = (s.entries || []).filter(function (e) { return !kept(e); });
    s.entries = (s.entries || []).filter(kept); cutShots(s, out);
    if (s.planState === 'run') s.planState = '';
    composeAi(s);
    prunePlan(s); rulePlan(s);
    fallbackDraft(s);
    return s;
  }
  function doFinalize(s, pre) {
    M.flush();
    // 아직 도는 정리·계획은 여기서 끊는다(늦게 온 결과는 organize·planAi 가 버린다)
    delete ui.orgBusy[s.id]; delete ui.orgAgain[s.id]; delete ui.planBusy[s.id]; delete ui.jobOn[s.id]; ui.finO = null; M.dropJob(s);
    finShape(s);
    // 앞선 정리에서 나왔다가 빠진 운동은 여기까지 오면서 물었다. 다시 고치기로 열어 다시 정리해도 또 꺼내지 않는다
    ((s.ai2 && s.ai2.suspects) || []).forEach(function (x) { var k = x && x.name ? U.norm(x.name) : ''; if (x && x.lost) x.lost = 2; else if (k && s.susAsk && s.susAsk[k] === 1) s.susAsk[k] = 3; });
    if (reportReady(s).ok) delete s.emptyOk;
    if (!s.confirm) { delete s.autoWait; delete s.autoMiss; }   // 확인 없이 확정했으므로 늦은 자동 확인도 하지 않는다
    // "지금 확정"을 고른 뒤 확정하기 전에 도착한 글도 확정한 뒤에 온 글처럼 표시한다
    if (s.aiLate && finTx && finTx.sid === s.id && (s.tx || []).slice(finTx.n).some(function (x) { return x && realTx(x.t); })) s.txLate = 1;
    finTx = finSnap = null;
    (s.entries || []).forEach(function (e) { delete e.say; delete e.again; });
    delete s.reopened; delete s.pubKeep; delete s.aiLate;
    if (s.aiState === 'wait' || s.aiState === 'run') s.aiState = s.ai2 ? 'ok' : '';
    s.status = 'done'; s.doneAt = Date.now();
    var m = M.member(s.memberId), kept = m ? planTo(s, m) : '';
    M.putSession(s);
    NG.Look.sync(true);   // 이 일지에서 새로 쓴 운동 이름을 배우고, 확정한 내용을 확인 기록에 올린다
    if (NG.pendingOf(s.id)) lateWatch(s.id);
    if (NG.Live.trashLeft() && !NG.Live.isPending(s.memberId)) NG.Live.sweep().catch(function () { });   // 고치는 동안 미뤄 둔 사진 지우기(운동일지를 올리는 회원이면 올린 뒤에)
    toast((pre ? pre + ' ' : '') + '일지를 확정했습니다.' + ({ focus: ' 다음 수업 초점을 저장했습니다. 전에 세운 계획의 운동은 그대로 둡니다.', newer: ' 다음 수업 계획은 더 최근 수업의 것을 그대로 둡니다.' }[kept] || ''), '', pre ? 5000 : 3500);
    render(true);
  }
  // fix = 줄마다 “고치기”를 단다(그 자리에서 고치고 확정을 이어 간다. A.finFix)
  function quoteRows(list, fix) {
    return '<div class="gate-list">' + list.map(function (e) {
      var st = L.filledSets(e).length ? L.setsSummary(e, false) : '', miss = has(L, 'numMiss') ? L.numMiss(e) : [];
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(e.name) + (st ? '<i> · </i>' + V.nums(st) : '') + '</span>' + (fix && !st && !e.why ? '<span class="row-s">무게·횟수가 비어 있습니다</span>' : '') + (miss.length && !(e.off && e.ai && e.ai.q) ? '<span class="need-miss">받아쓴 글에서 찾지 못한 숫자: ' + esc(miss.join(', ')) + '</span>' : '') + (e.why ? '<span class="' + (!e.hot && (e.twin || e.one) ? 'need-dup' : 'row-s') + '">' + esc(e.why) + '</span>' : '') + (e.hot ? '<span class="need-dup">' + esc(e.hot) + '</span>' : '') + (V.guess(e) ? '<span class="need-tag">' + V.guess(e) + '</span>' : '') + (e.ai && e.ai.q ? '<span class="row-s q">' + (e.off || offQ(e) ? '<b>받아쓴 글에 없는 문장:</b> ' : '') + '“' + esc(e.ai.q) + '”</span>' : '') + '</span>' + (fix ? '<button class="btn ghost sm" data-act="finFix" ' + (e.id ? 'data-e="' + e.id + '"' : 'data-k="' + esc(U.norm(e.name)) + '"') + ' aria-label="' + esc(e.name) + ' 고치기">고치기</button>' : '') + '</div>';
    }).join('') + '</div>';
  }
  // 회원에게 보일 내용이 하나도 없을 때. 확정할 때와 보낼 때 같은 창을 쓴다.
  function emptySheet(s) {
    var done = s.status === 'done', c = done ? s : finShape(U.clone(s)), also = SEE_F.filter(function (f) { return String(c[f[0]] || '').trim(); }).map(function (f) { return f[1]; }), what = '수업 시간' + (also.length ? '과 ' + also.join(', ') : '') + '만';
    openSheet('emptygate', '회원에게 보일 내용이 없습니다', '<div class="gate two"><p class="sub">' + (done ? '이대로 보내면 회원에게 ' + what + ' 보입니다.' : '이대로 확정하면 회원에게 ' + what + ' 올라갑니다.') + '</p>' +
      '<div class="btn-col"><button class="btn primary" data-act="recap">말로 정리하기</button><button class="btn tonal" data-act="addEx">운동 직접 추가</button>' +
      '<button class="btn ghost" data-act="finEmpty">' + (done ? '내용 없이 보내기' : '내용 없이 확정') + '</button></div></div>');
  }
  // 확인하지 않은 제안을 보여 주고 묻는다. 여기 보인 그대로인 것만 "모두 맞음으로 확정"·"빼고 확정"의 대상이다(o.seen).
  function needGate(s, o, need) {
    var miss = need.filter(missNum).length, ng = need.filter(function (e) { return !missNum(e) && V.guess(e); }).length, dp = need.filter(function (e) { return !missNum(e) && !V.guess(e) && dupOn(e); }).length, only = miss + ng + dp === need.length, old = !only && (ng + dp > 0 || need.some(function (e) { return !(e.ai && e.ai.q); })),
      hot = need.filter(function (e) { return missNum(e) || V.guess(e) || dupOn(e) || !(e.ai && e.ai.q); }).length;   // 아래 목록에서 주황 글이 붙는 줄
    o.seen = {}; o.list = U.clone(need); o.had = nameSet(s); need.forEach(function (e) { o.seen[e.id] = needSig(e); });
    // 빼면 그 운동을 말하던 회원 상태 문장이 빠지고 수업 때 적은 컨디션·통증이 대신 들어가는 경우: 화면에 없던 글이므로 여기서 보여 준다
    var fc = finShape(U.clone(s)), cd = String(fc.cond || ''), less = newSays(s.cond, cd) ? [['몸 상태', cd]] : [];
    // 카드까지 굴려 보지 않아 화면에 나온 적 없는 피드백: 모두 맞음으로 확정하면 함께 나가므로 여기서 보여 준다
    var hid = only ? [] : V.fbUnseen(need.filter(function (e) { return !askOne(e); })).map(function (e) { return [e.name + ' 피드백', fbText(e)]; });
    openSheet('needgate', '음성에서 찾은 운동 ' + need.length + '개를 아직 확인하지 않았습니다', '<div class="gate two"><p class="sub">' + (o.fresh ? '묻는 사이에 새로 찾은 운동이 있습니다. ' : '') +
      [only ? '' : '맞음을 누른 운동만 회원에게 나갑니다.', hid.length ? '모두 맞음으로 확정하면 아직 안 본 피드백 ' + hid.length + '개도 나갑니다.' : ''].concat(!!miss + !!ng + !!dp > 1 ? '주황 글이 있는 운동 ' + hot + '개는 카드에서 하나씩 보고 맞음을 눌러 주세요.' : [miss ? missText(miss, need) : '', ng ? '이름을 AI가 짐작한 운동 ' + ng + '개는 카드에서 이름을 보고 맞음을 눌러 주세요.' : '', dp ? dupText(dp) : '']).filter(Boolean).join(' ') +
      (need.some(shotsText) ? CUT_TOO : '') + leftText(fc, need) + '</p>' + quoteRows(need.map(function (e) { var w = !(e.ai && e.ai.q) ? V.noQuote(e) : dupOn(e) ? V.twinHint(s, e) : ''; return w ? Object.assign({}, e, { hot: w }) : e; }), true) + moreHtml(hid, '모두 맞음으로 확정하면 아래 글도 회원에게 나갑니다.', 'gate-fb') + moreHtml(less, '빼고 확정하면 몸 상태는 이렇게 나갑니다.', 'gate-less') +
      '<div class="btn-col">' + (old ? '<button class="btn primary" data-act="needBack">돌아가서 확인</button><button class="btn tonal" data-act="finDrop">확인 안 한 운동은 빼고 확정</button><button class="btn ghost" data-act="finOkAll">모두 맞음으로 확정</button>' : only ? '<button class="btn primary" data-act="needBack">돌아가서 확인</button><button class="btn tonal" data-act="finDrop">확인 안 한 운동은 빼고 확정</button>'
        : '<button class="btn primary" data-act="finOkAll">모두 맞음으로 확정</button><button class="btn tonal" data-act="finDrop">확인 안 한 운동은 빼고 확정</button><button class="btn ghost" data-act="needBack">돌아가서 확인</button>') + '</div></div>');
  }
  // 근거가 약해 제안에 올리지 않은 운동 가운데 아직 묻지 않은 것. 다음에 하겠다는 말이나 이름만 나온 것은 묻지 않는다. x.k = 이름, x.sig = 보여 준 내용
  function heldList(s) {
    var asked = s.susAsk || {}, have = {};
    perfEntries(s).forEach(function (e) { have[U.norm(e.name)] = have[L.nameKey(e.name)] = 1; });
    return ((!s.imp && s.ai2 && Array.isArray(s.ai2.suspects) && s.ai2.suspects) || []).filter(function (x) {
      var k = x && x.name ? U.norm(x.name) : '';
      return k && !asked[k] && !isNo(s, x) && !have[k] && !have[L.nameKey(x.name)] && !notToday(x);
    });
  }
  // why = 확신하지 못한 까닭, off = AI가 적은 근거 문장이 받아쓴 글에 없음(실제로 한 말처럼 보이지 않게 한다). 근거 문장이 처음부터 없던 1.7 의 운동(old)은 그렇게 보지 않는다
  function heldRow(x) { return { why: x.why || '', off: x.seg < 0 && !x.old, twin: x.twin || '', one: x.one || '', name: x.name, unit: x.unit || 'rep', sets: Array.isArray(x.sets) ? x.sets : [], need: true, ai: { q: x.q, miss: x.miss, said: x.said, guess: x.guess } }; }
  // 창에서 추가를 골라도 바로 확정하지 않고 카드에서 하나씩 물을 것
  function heldAsk(r) { return r.off || !!r.twin || !!r.one || askOne(r); }
  // 추가를 앞세우는 것은 이번 정리가 근거와 함께 찾은 운동뿐이다. 받아쓴 글에서 찾지 못한 숫자·문장이 있거나 이름을 짐작했거나 다른 카드와 겹칠 수 있거나 이번 정리에서 빠진 운동(lost)이 섞여 있으면 돌아가서 고르는 쪽을,
  // 모두 지난 일지에만 있던 운동(근거 문장 없음)이면 빼는 쪽을 앞세운다: 잘못 나간 일지를 고치러 온 사람이 하지 않은 운동을 한 번에 다시 넣지 않게.
  function heldGate(s, o, held) {
    var rows = held.map(heldRow), n = rows.length, odd = rows.some(function (e) { return e.off || missNum(e); }), ng = rows.some(function (e) { return !!V.guess(e); }), tw = rows.some(function (e) { return !!(e.twin || e.one); }), more = addedText(s, held);
    var past = held.filter(function (x) { return x.old; }).length === n, main = past ? 1 : odd || ng || tw || held.some(function (x) { return x.lost; }) ? 2 : 0;
    var cls = function (i) { return i === main ? 'primary' : i === 2 ? 'ghost' : 'tonal'; };
    var bs = ['<button class="btn ' + cls(0) + '" data-act="finSusAdd">모두 추가하고 확정</button>', '<button class="btn ' + cls(1) + '" data-act="finSusSkip">빼고 확정</button>', '<button class="btn ' + cls(2) + '" data-act="finSusBack">돌아가서 확인</button>'];
    o.had = nameSet(s); o.held = {}; held.forEach(function (x, i) { o.held[U.norm(x.name)] = { sig: needSig(rows[i]), x: U.clone(x) }; });
    openSheet('susgate', (past ? '지난 일지에만 있는 운동 ' : 'AI가 확신하지 못한 운동 ') + n + '개가 있습니다', '<div class="gate two"><p class="sub">' +
      (past ? '하지 않은 운동이면 빼고 확정하세요. 했으면 추가하세요.' : '했으면 추가하세요. 빼면 회원에게 나가지 않습니다.') +
      (odd || ng || tw ? ' 주황 글이 있는 운동은 추가해도 하나씩 다시 묻습니다.' : '') + '</p>' +
      quoteRows(rows.map(function (r, i) { var t = V.twinHint(s, held[i]); return t ? Object.assign({}, r, { hot: t }) : r; }), true) +
      moreHtml(more, '추가하면 아래 내용도 회원에게 나갑니다.') +
      '<div class="btn-col">' + bs.splice(main, 1)[0] + bs.join('') + '</div></div>');
  }
  // 확인이 필요한 항목 가운데 오늘 한 운동이 아닌 것으로 읽은 것(다음에 하겠다는 말, 이름만 나온 것)
  function notToday(x) { return /^(다음에 하겠다고|이름만 나온)/.test(String((x && x.why) || '')); }
  // 그 이름의 항목이 지금 목록의 몇 번째인가. sig = 창에 보여 준 내용(이름과 세트), 주지 않으면 이름만 본다. 없으면 -1
  function susAt(s, k, sig) {
    var l = (s.ai2 && s.ai2.suspects) || [];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].name && U.norm(l[i].name) === k && (sig == null || needSig(heldRow(l[i])) === sig)) return i;
    return -1;
  }
  // 창에서 추가하면 회원에게 새로 나가는 글: 넣지 않고 확정한 모습과 넣고 확정한 모습을 베낀 수업으로 만들어 견준다. 따로 물을 것(받아쓴 글에서 찾지 못한 숫자·문장, 짐작한 이름)은 넣지 않는다
  function addedText(s, held) { return gateText(s, function (b) { held.forEach(function (x) { var i = heldAsk(heldRow(x)) ? -1 : susAt(b, U.norm(x.name)); if (i >= 0) susPut(b, i); }); }); }
  // c = 그 운동들(list)을 뺀 모습의 수업. 직접 고친 글에 그 운동 이야기가 있으면 창에 적을 말(직접 고친 글은 빼고 확정해도 바뀌지 않는다)
  function leftText(c, list) {
    var f = [], n = []; if (c.imp) return '';
    list.forEach(function (e) { var l = n.indexOf(e.name) < 0 ? leftIn(c, [e.name]) : []; if (l.length) n.push(e.name); l.forEach(function (x) { if (f.indexOf(x) < 0) f.push(x); }); });
    return n.length ? ' 직접 고친 ' + f.join(', ') + '에 ' + n.join(', ') + ' 이야기가 있습니다. 빼고 확정해도 그 글은 그대로 나갑니다.' : '';
  }
  function moreHtml(more, lead, id) { return more.length ? '<p class="sub">' + lead + '</p><div class="gate-list" id="' + (id || 'gate-more') + '">' + textRows(more) + '</div>' : ''; }
  function gateText(s, put) {
    var a = finShape(U.clone(s)), b = U.clone(s), out = [], was = {};
    put(b); finShape(b);
    perfEntries(a).forEach(function (e) { was[U.norm(e.name)] = fbText(e); });
    perfEntries(b).forEach(function (e) { var t = fbText(e); if (t && t !== was[U.norm(e.name)]) out.push([e.name + ' 피드백', t]); });
    SEE_F.forEach(function (f) { var t = f[0] === 'summary' && b.summary === b.sumRule ? '' : newSays(a[f[0]], b[f[0]]); if (t) out.push([f[1], t]); });
    return out;
  }
  // b 에만 있는 문장
  function newSays(a, b) {
    var cut = function (t) { return String(t || '').replace(/([.!?])\s+/g, '$1\n').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }, had = cut(a);
    return cut(b).filter(function (x) { return had.indexOf(x) < 0; }).join(' ');
  }
  function hasPlan(s) { return !!(s.next && (s.next.focus || (s.next.items || []).length)); }
  function textRows(l) { return l.map(function (x) { return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(x[0]) + '</span><span class="row-s q">' + esc(x[1]) + '</span></span></div>'; }).join(''); }
  // 일지 확정을 누른 순간의 회원에게 나갈 글(finSnap). 묻는 창 뒤에서 AI 정리가 들어와 바뀌면 확정하기 전에 보여 준다. 다음 수업 계획은 회원에게 나가지 않으므로 바뀌어도 묻지 않는다.
  // finTx = "지금 확정"을 고른 때의 받아쓴 구간 수
  var finSnap = null, finTx = null, planSeen = 0;
  var SEE_F = [['summary', '요약'], ['high', '잘한 점'], ['coaching', '코칭 포인트'], ['cond', '몸 상태'], ['homework', '숙제']];   // 회원 리포트(report.js)의 제목과 같은 말
  function fbText(e) { var f = entryFb(e); return [f.w, f.f].concat(f.c, e.note ? '메모: ' + e.note : '').filter(Boolean).join(' / '); }
  // 지금 확정하면 남을 내용: 회원에게 나갈 한 운동과 세트, 다섯 칸의 글, 그리고 트레이너가 볼 다음 수업 계획
  function outSig(s) {
    var c = finShape(U.clone(s)), nx = c.next || {};
    return JSON.stringify([perfEntries(c).map(function (e) { return [e.name, e.unit, (e.sets || []).map(function (x) { return [x.w, x.r, !!x.done]; }), e.note || '', fbText(e)]; }),
      SEE_F.map(function (f) { return String(c[f[0]] || ''); }), nx.focus || '', (nx.items || []).map(function (it) { return [it.name, it.sets, it.reps, it.w, it.unit, it.note || '']; })]);
  }
  function snapOf(s) {
    var o = { sid: s.id, aiAt: s.aiAt || 0, f: {}, fb: {} };
    SEE_F.forEach(function (f) { o.f[f[0]] = String(s[f[0]] || ''); });
    (s.entries || []).forEach(function (e) { o.fb[e.id] = fbText(e); });
    return o;
  }
  function lateRows(s) {
    var p = finSnap, r = []; if (!p || p.sid !== s.id) return r;
    s = finShape(U.clone(s));
    if ((s.aiAt || 0) !== p.aiAt) {
      SEE_F.forEach(function (f) { var t = String(s[f[0]] || '').trim(); if (t !== p.f[f[0]].trim()) r.push([f[1], t || '(비었습니다)']); });
      perfEntries(s).forEach(function (e) { var t = fbText(e); if (t && t !== (p.fb[e.id] || '')) r.push([e.name + ' 피드백', t]); });
    }
    return r;
  }
  function lateGate(s, r) {
    if (ui.finO) ui.finO.late = JSON.stringify(r);
    openSheet('lategate', '묻는 사이에 AI 정리가 들어왔습니다',
      '<div class="gate two"><p class="sub">그대로 확정하면 아래 내용이 회원에게 나갑니다.</p><div class="gate-list">' +
      textRows(r) +
      '</div><div class="btn-col"><button class="btn primary" data-act="finLateBack">돌아가서 확인</button><button class="btn tonal" data-act="finLateOk">그대로 확정</button></div></div>');
  }
  // 창을 닫고, 창 뒤에서 미뤄 둔 화면을 그린 다음 그 자리로 간다
  function backTo(sel) { closeSheet(); if (ui.staleReview && !typing()) { ui.staleReview = false; render(true); } showAt(sel); }
  A.finLateOk = function () {
    var s = curSession(), was = ui.finO && ui.finO.late, o = finOpt(s), r = s && lateRows(s); if (!s) return;
    // 이 창에 보인 그대로를 본 것으로 적는다(같은 창을 되풀이하지 않는다). 창을 읽는 사이에 또 바뀌었으면 바뀐 것을 다시 보여 준다
    if (!was || was === JSON.stringify(r)) finSnap = snapOf(s);
    finalizeNext(s, o);
  };
  A.finLateBack = function () { backTo('#app [data-inp="sfield"][data-f="summary"]'); };
  // 다음 수업 계획을 아직 만드는 중
  function planGate() {
    openSheet('plangate', '다음 수업 계획을 아직 만드는 중입니다', '<div class="gate two" id="plan-gate"><p class="sub">지금 확정하면 화면에 보이는 계획이 저장됩니다.</p>' +
      '<div class="btn-col"><button class="btn primary" data-act="finPlanWait">기다리기</button><button class="btn tonal" data-act="finNoPlan">지금 확정</button></div></div>');
  }
  A.finPlanWait = function () {
    var b = $('plan-gate'); if (!b) return;
    b.innerHTML = '<div class="ai-st run"><i class="spin"></i><span>계획을 만드는 중입니다.<small>다 되면 계획을 보여 드립니다.</small></span></div><div class="btn-col"><button class="btn ghost" data-act="finNoPlan">지금 확정</button></div>';
  };
  A.finNoPlan = function () {
    var s = curSession(), o = finOpt(s, { noPlan: true });
    if (s && s.status === 'draft' && ui.planBusy[s.id]) { delete ui.planBusy[s.id]; s.planState = ''; prunePlan(s); rulePlan(s); M.putSession(s); refreshPlan(s); }
    finalizeNext(s, o);
  };
  // 계획이 끝났다(planAi 가 부른다): 기다리던 창을 닫고 계획을 보여 준다
  function planReady(s) {
    if (sheetOpen !== 'plangate' || !onReview(s) || hold('ready', s, planReady)) return;
    planSeen = Date.now(); backTo('#plan-edit');
    toast(s.planState === 'ok' ? '다음 수업 계획이 만들어졌습니다. 확인한 뒤 일지 확정을 눌러 주세요.' : 'AI 계획을 만들지 못했습니다. 화면에 있는 계획을 확인한 뒤 일지 확정을 눌러 주세요.', s.planState === 'ok' ? '' : 'warn', 6000);
  }
  // 아직 글로 바뀌지 않은 녹음이 있거나, 글은 왔는데 정리하지 않았을 때
  function txGate(s, o) {
    var pend = NG.pendingOf(s.id), late = has(V, 'lateTx') && V.lateTx(s), fail = s.aiState === 'fail' && (s.tx || []).some(function (x) { return x && realTx(x.t); });
    if (o.noTx || !recOk(M.member(s.memberId)) || !(pend || late || fail)) return false;
    if (pend) openSheet('txgate', '아직 글로 바뀌지 않은 녹음이 ' + pend + '구간 있습니다', '<div class="gate two"><p class="sub">지금 확정하면 그 구간의 운동은 빠집니다. 나중에 “일지 다시 고치기”로 넣을 수 있습니다.' +
      (Q.off ? ' 남은 구간은 내일 글로 바뀝니다.' : '') + (late || fail ? ' 정리하지 않은 글도 있습니다.' : '') + '</p>' +
      '<div class="btn-col"><button class="btn primary" data-act="finTxWait">기다리기</button><button class="btn tonal" data-act="finNoTx">지금 확정</button></div></div>');
    else openSheet('txgate', '아직 정리하지 않은 글이 있습니다', '<div class="gate two"><p class="sub">' + (late ? '' : 'AI 정리가 실패했습니다. ') + '지금 확정하면 그 글의 운동은 일지에서 빠집니다.</p>' +
      '<div class="btn-col"><button class="btn primary" data-act="finReorg">다시 정리하기</button><button class="btn tonal" data-act="finNoTx">지금 확정</button></div></div>');
    return true;
  }
  function noTxAt(s) { finTx = { sid: s.id, n: (s.tx || []).length }; }
  A.finTxWait = function () { closeSheet(); toast('남은 녹음이 글로 바뀌면 AI 정리 칸에 알려 드립니다.', '', 4000); showAt('#ai-card'); };
  A.finNoTx = function () { var s = curSession(), o = finOpt(s, { noTx: true }); if (!s) return; noTxAt(s); finalizeNext(s, o); };
  A.finReorg = function () { closeSheet(); showAt('#ai-card'); return A.reorganize(); };
  // 지금 적힌 숫자와 바뀔 숫자(d = L.sayDiff · L.againDiff 의 답)
  function twoNums(t, d) { return '<span class="gate-n"><i>기록: </i>' + (d.rec ? V.nums(d.rec) : '숫자 없음') + '</span><span class="gate-n on"><i>' + t + ': </i>' + V.nums(d.said) + '</span>'; }
  // 말로 정리한 숫자와 기록이 다른 운동이 남아 있을 때
  function sayGate(s, o, l) {
    o.say = {}; l.forEach(function (e) { o.say[e.id] = L.numSig(e.say) + '|' + L.numSig(e); });
    var more = gateText(s, function (b) { sayList(b).forEach(function (e) { saySet(b, e, true); }); });
    openSheet('saygate', '말로 정리한 숫자와 기록이 다른 운동 ' + l.length + '개가 있습니다', '<div class="gate two"><p class="sub">고른 숫자가 회원에게 나갑니다.</p><div class="gate-list">' + l.map(function (e) {
      var d = L.sayDiff(e);
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(e.name) + '</span>' + twoNums('말한 숫자', d) + (d.q ? '<span class="row-s q">“' + esc(d.q) + '”</span>' : '') + '</span></div>';
    }).join('') + '</div>' + moreHtml(more, '말한 대로 바꾸면 아래 내용도 회원에게 나갑니다.') + '<div class="btn-col"><button class="btn primary" data-act="finSayUse">말한 대로 바꾸고 확정</button><button class="btn tonal" data-act="finSayKeep">기록 그대로 확정</button><button class="btn ghost" data-act="finSayBack">돌아가서 확인</button></div></div>');
  }
  function finSay(use) {
    var s = curSession(), p = ui.finO, m = (s && p && p.sid === s.id && p.say) || {}, o = finOpt(s); if (!s || s.status !== 'draft') return;
    var l = sayList(s).filter(function (e) { return m[e.id] === L.numSig(e.say) + '|' + L.numSig(e); });   // 창에 보인 그대로인 것만
    if (l.length) { var pc = false; l.forEach(function (e) { saySet(s, e, use); if (use) pc = numPlan(s, e) || pc; }); afterConfirm(s, pc); }
    finalizeNext(s, o);
    if (use) l.forEach(function (e) { tellNum(s, e); });
  }
  A.finSayUse = function () { finSay(true); };
  A.finSayKeep = function () { finSay(false); };
  A.finSayBack = function () { backTo('#entries .say'); };
  // 녹음의 다른 부분에서 한 번 더 나온 세트를 더할지 고르지 않은 운동이 남아 있을 때. 더하지 않는 쪽을 앞세운다: 같은 세트를 달리 적은 것일 수 있다
  function againSig(e) { return JSON.stringify(e.again) + '|' + L.numSig(e); }
  function againGate(s, o, l) {
    o.again = {}; l.forEach(function (e) { o.again[e.id] = againSig(e); });
    var more = gateText(s, function (b) { againList(b).forEach(function (e) { againSet(b, e, true); }); });
    openSheet('againgate', '녹음에서 한 번 더 나온 운동 ' + l.length + '개가 있습니다', '<div class="gate two"><p class="sub">세트를 더할지 골라 주세요. 고른 숫자가 회원에게 나갑니다.</p><div class="gate-list">' + l.map(function (e) {
      var d = L.againDiff(e);
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(e.name) + '</span>' + twoNums('더하면', d) + (d.q ? '<span class="row-s q">“' + esc(d.q) + '”</span>' : '') + '</span></div>';
    }).join('') + '</div>' + moreHtml(more, '세트를 더하면 아래 내용도 회원에게 나갑니다.') + '<div class="btn-col"><button class="btn primary" data-act="finAgainKeep">기록 그대로 확정</button><button class="btn tonal" data-act="finAgainUse">세트를 더하고 확정</button><button class="btn ghost" data-act="finAgainBack">돌아가서 확인</button></div></div>');
  }
  function finAgain(use) {
    var s = curSession(), p = ui.finO, m = (s && p && p.sid === s.id && p.again) || {}, o = finOpt(s); if (!s || s.status !== 'draft') return;
    var l = againList(s).filter(function (e) { return m[e.id] === againSig(e); });   // 창에 보인 그대로인 것만
    if (l.length) { var pc = false; l.forEach(function (e) { againSet(s, e, use); if (use) pc = numPlan(s, e) || pc; }); afterConfirm(s, pc); }
    finalizeNext(s, o);
    if (use) l.forEach(function (e) { tellNum(s, e); });
  }
  A.finAgainUse = function () { finAgain(true); };
  A.finAgainKeep = function () { finAgain(false); };
  A.finAgainBack = function () { backTo('#entries .say'); };
  // 손으로 넣어 무게·횟수가 적혀 있거나 사진·영상을 찍어 두었는데 완료한 세트가 하나도 없는 운동. 2.2.0 까지 계획에서 미리 들어온 줄(src 'plan')을 하지 않은 것은 묻지 않는다.
  function handList(s) { return (s.entries || []).filter(function (e) { return e && e.name && !e.need && e.src !== 'plan' && !perf(e); }); }
  // 이미 일지에 든 운동과 이름이 같거나 비슷한 줄은 그 운동을 함께 보여 준다. 적힌 대로 넣으면 같은 운동이 두 번 나가므로 모두 그런 줄이면 빼는 쪽을, 섞여 있으면 돌아가서 고르는 쪽을 앞세운다
  function handGate(o, l) {
    var s = M.session(o.sid); o.hand = {}; l.forEach(function (e) { o.hand[e.id] = needSig(e); });
    var more = gateText(s, function (b) { handList(b).forEach(function (e) { if (twinOf(b, e)) return; var f = L.filledSets(e); f.forEach(function (x) { x.done = true; }); if (!f.length) e.did = true; e.touched = true; }); });
    var like = 0, same = 0, rows = l.map(function (e) {
      var t = twinOf(s, e), in1 = t ? [t] : perfEntries(s).filter(function (p) { return likeName(p.name, e.name); });
      if (t) same++;
      if (!in1.length) return L.filledSets(e).length ? e : Object.assign({}, e, { why: (e.media || []).length ? '숫자 없이 사진·영상만 있습니다' : '무게·횟수가 비어 있습니다' });
      like++; return Object.assign({}, e, { hot: '이미 들어 있는 운동: ' + in1.map(function (p) { return (p.name + ' ' + L.setsSummary(p, true)).trim(); }).join(', ') });
    }), main = !like ? 0 : like === l.length ? 1 : 2, cls = function (i) { return main === i ? 'primary' : i === 2 ? 'ghost' : 'tonal'; };
    // 빼면 그 운동을 말하던 회원 상태 문장이 빠지고 수업 때 적은 컨디션·통증이 대신 들어가는 경우: needGate 처럼 여기서 보여 준다
    var c = U.clone(s), ids = {}, cd, less; l.forEach(function (e) { ids[e.id] = 1; });
    c.entries = (c.entries || []).filter(function (e) { return !ids[e.id]; }); dropOldText(c, l.map(function (e) { return e.name; }));
    cd = String(finShape(c).cond || ''); less = newSays(s.cond, cd) ? [['몸 상태', cd]] : [];
    var bs = [same === l.length ? '' : '<button class="btn ' + cls(0) + '" data-act="finHandOk">적힌 대로 한 것으로 하고 확정</button>', '<button class="btn ' + cls(1) + '" data-act="finHandDrop">빼고 확정</button>', '<button class="btn ' + cls(2) + '" data-act="finHandBack">돌아가서 확인</button>'];
    openSheet('handgate', '완료 표시가 없는 운동 ' + l.length + '개가 있습니다', '<div class="gate two"><p class="sub">완료한 세트가 없어 회원에게 나가지 않습니다. ' + V.dayW(s) + ' 한 운동입니까?' + (like ? ' 이미 들어 있는 운동이면 빼세요.' : '') +
      (l.some(function (e) { return shotsText(e) && !twinOf(s, e); }) ? CUT_TOO : '') + leftText(c, l) + '</p>' + quoteRows(rows) + moreHtml(more, '적힌 대로 확정하면 아래 내용도 회원에게 나갑니다.') + moreHtml(less, '빼고 확정하면 몸 상태는 이렇게 나갑니다.', 'gate-less') +
      '<div class="btn-col">' + bs.splice(main, 1)[0] + bs.join('') + '</div></div>');
  }
  function finHand(drop) {
    var s = curSession(), p = ui.finO, m = (s && p && p.sid === s.id && p.hand) || {}, o = finOpt(s); if (!s || s.status !== 'draft') return;
    var twin = false, pc = false, l = handList(s).filter(function (e) { return m[e.id] === needSig(e); });
    // 같은 이름의 운동이 이미 들어 있는 줄에 찍어 둔 사진은 그 운동으로 옮긴다
    var shots = function (e) { var t = twinOf(s, e); if (t && (e.media || []).length) { t.media = (t.media || []).concat(e.media); e.media = []; } return t; };
    if (l.length && drop) {
      l.forEach(shots);
      s.entries = s.entries.filter(function (e) { return l.indexOf(e) < 0; });
      cutShots(s, l); dropOldText(s, l.map(function (e) { return e.name; }));
    } else l = l.filter(function (e) {
      // 같은 이름의 운동이 이미 들어 있으면 완료로 바꾸지 않는다
      if (shots(e)) { s.entries = s.entries.filter(function (x) { return x !== e; }); twin = true; return false; }
      var f = L.filledSets(e); f.forEach(function (x) { x.done = true; delete x.off; }); if (!f.length) e.did = true;
      touch(s, e); pc = numPlan(s, e) || pc; return true;
    });
    if (l.length || twin) afterConfirm(s, pc);
    finalizeNext(s, o);
    if (!drop) l.forEach(function (e) { tellNum(s, e); });
  }
  A.finHandOk = function () { finHand(false); };
  A.finHandDrop = function () { finHand(true); };
  A.finHandBack = function () { var s = curSession(), l = s ? handList(s) : []; backTo(l.length ? '#entries .ex[data-e="' + l[0].id + '"]' : '#entries'); };
  // 확정 전에 차례로 묻는다: (1) 수업 확인 (2) AI 정리가 아직 도는 중 (3) 글로 바뀌지 않았거나 정리하지 않은 녹음 (4) 확인하지 않은 제안 (5) AI가 확신하지 못한 운동
  // (6) 말로 정리한 숫자와 다른 기록 (7) 녹음에서 한 번 더 나온 세트 (8) 완료 표시가 없는 손 입력 운동 (9) 계획을 아직 만드는 중 (10) 묻는 사이에 들어온 AI 글 (11) 회원에게 보일 내용이 없음
  function finalizeNext(s, o) {
    o = o || {};
    if (!s || s.status !== 'draft') return;
    o.sid = s.id; ui.finO = o;   // 다음 창의 버튼이 앞에서 고른 답을 이어받는다
    if (!o.noAi && (s.aiState === 'wait' || s.aiState === 'run')) {
      openSheet('aigate', 'AI 정리가 아직 끝나지 않았습니다', '<div class="gate two"><p class="sub">지금 확정하면 AI가 찾은 운동과 요약이 빠집니다.' + (NG.pendingOf(s.id) ? ' 글로 안 바뀐 녹음 ' + NG.pendingOf(s.id) + '구간도 빠집니다.' : '') + '</p>' +
        '<div class="btn-col"><button class="btn primary" data-act="sheetClose">정리가 끝날 때까지 기다리기</button><button class="btn ghost" data-act="finNoAi">정리 없이 확정</button></div></div>');
      return;
    }
    if (txGate(s, o)) return;
    var need = needEntries(s), held = need.length ? [] : heldList(s), l;
    if (need.length) { needGate(s, o, need); return; }
    if (held.length) { heldGate(s, o, held); return; }
    if ((l = sayList(s)).length) { sayGate(s, o, l); return; }
    if ((l = againList(s)).length) { againGate(s, o, l); return; }
    if ((l = handList(s)).length) { handGate(o, l); return; }
    if (!o.noPlan && s.planState === 'run' && ui.planBusy[s.id]) { planGate(); return; }
    l = lateRows(s); if (l.length) { lateGate(s, l); return; }
    if (!reportReady(s).ok && !o.emptyOk) { emptySheet(s); return; }
    if (o.emptyOk && !reportReady(s).ok) s.emptyOk = true;
    doFinalize(s, o.msg);
  }
  A.finalize = function () {
    var s = curSession(); if (!s || s.status !== 'draft') return;
    if (Date.now() - planSeen < 700) return;   // 계획을 기다리던 창이 막 닫혔다: 그 창을 누르려던 손가락이 확정을 누르지 않게
    // 글을 치거나 미리보기를 보는 사이에 들어와 아직 그리지 못한 내용이 있으면, 확정하지 않고 먼저 보여 준다
    // 아이폰은 단추를 눌러도 커서가 치던 칸에 남는다: 확정을 눌렀으면 그 칸을 떠난 것으로 본다(초점 칸에 커서가 있는 동안 미뤄 둔 AI 계획이 끝내 들어오지 않아 "기다리기"가 끝나지 않는 일이 없게).
    // 칸을 떠나면서 바뀌는 것(아래 세트에 이어 채우는 숫자, 그 숫자를 따라가는 다음 수업 계획)이 있으면 그것도 먼저 보여 준다
    var un = ui.unseen, sig = !un && typing() ? outSig(s) : '';
    if (sig) { blurOut(); M.flush(); }
    if (un || (sig && outSig(s) !== sig)) { blurOut(); M.flush(); ui.staleReview = false; render(true); toast(un ? '그 사이에 새로 들어온 내용이 있습니다. 확인한 뒤 일지 확정을 다시 눌러 주세요.' : '방금 적은 내용에 맞춰 바뀐 곳이 있습니다. 확인한 뒤 일지 확정을 다시 눌러 주세요.', 'warn', 5000); return; }
    M.flush(); finSnap = snapOf(s); finTx = null;
    if (!s.confirm && !s.imp) {
      ui.finO = { sid: s.id, ask: true };   // 묻는 동안 늦은 자동 확인을 미루고, 여기서 고른 수업 확인은 기록한 뒤 확정까지 이어 간다
      openSheet('needconfirm', '수업 확인이 아직 없습니다', '<div class="gate two"><p class="sub">' + (s.autoWait ? '받아쓰기가 끝나면 자동으로 확인합니다. 확인 없이 확정하면 자동 확인도 차감도 하지 않고, 회원 리포트에 회차가 나오지 않습니다.' : '확인 없이 확정하면 차감되지 않고, 회원 리포트에 회차가 나오지 않습니다.') + '</p><div class="btn-col"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn tonal" data-act="confirmPaper">종이 서명으로 기록</button><button class="btn tonal" data-act="confirmTrainer">트레이너 확인으로 기록</button><button class="btn ghost" data-act="finalizeGo">확인 없이 확정</button></div></div>');
      return;
    }
    finalizeNext(s);
  };
  // 앞 창에서 고른 답(확인 없이 확정·정리 없이 확정)을 이어받아 창을 닫는다
  function finOpt(s, add) { var p = ui.finO && s && ui.finO.sid === s.id ? ui.finO : {}; closeSheet(); return Object.assign({ noCf: !!p.noCf, noAi: !!p.noAi, noTx: !!p.noTx, noPlan: !!p.noPlan, emptyOk: !!p.emptyOk }, add || {}); }
  A.finalizeGo = function () { var s = curSession(), o = finOpt(s, { noCf: true }); finalizeNext(s, o); };
  A.finNoAi = function () { var s = curSession(), o = finOpt(s, { noAi: true, noTx: true }); if (s) noTxAt(s); finalizeNext(s, o); };
  // 떠 있는 "확인하지 않은 운동" 창에 보인 그대로 남아 있는 제안들. 창 뒤에서 새로 들어왔거나 숫자가 바뀐 것은 빠진다.
  function finSeen(s) { var p = ui.finO, m = (s && p && p.sid === s.id && p.seen) || {}; return s ? needEntries(s).filter(function (e) { return m[e.id] === needSig(e); }) : []; }
  function nameSet(s) { var o = {}; (s.entries || []).forEach(function (e) { o[U.norm(e.name)] = 1; }); return o; }
  // 창에 보였던 운동(x)이 지금도 확인을 기다리거나 한 운동으로 들어 있는가. 창이 뜬 뒤에 생긴 비슷한 이름은 이름만 바뀐 것으로 본다(had = 창이 뜰 때 있던 이름)
  function backAs(s, x, had) {
    var k = U.norm(x.name);
    return (s.entries || []).some(function (e) { var n = U.norm(e.name); return (e.need || perf(e)) && (n === k || (!had[n] && renamed(e, x))); });
  }
  A.finOkAll = function () {
    var s = curSession(), seen = finSeen(s), was = (ui.finO && ui.finO.list) || [], had = (ui.finO && ui.finO.had) || {}, o = finOpt(s); if (!s || s.status !== 'draft') return;
    var l = seen.filter(function (e) { return !askOne(e); }), miss = seen.length - l.length;
    // 창 뒤에서 들어온 새 정리가 빠뜨렸거나 계획 줄로 되돌린 운동도 창에 보인 그대로 넣는다. 다시 올라온 것(숫자나 이름만 바뀐 것)은 그것을 다시 묻는다
    was.forEach(function (x) {
      var k = U.norm(x.name), at = -1;
      if (askOne(x) || backAs(s, x, had)) return;
      s.entries.forEach(function (e, i) { if (at < 0 && (e.id === x.id || U.norm(e.name) === k)) at = i; });
      delete x.sq;   // 창을 띄울 때의 답에서 매긴 차례
      // 사진은 지금 그 카드에 있는 것을 따른다. 카드가 없어졌으면 다른 데로 옮겨 간 것은 뺀다(같은 사진이 두 번 나가지 않게)
      x.media = at >= 0 ? s.entries[at].media || [] : (x.media || []).filter(function (y) { return y && !shotBox(s, y.k) && !NG.Live.binned(y.k); });
      if (at >= 0) { if (s.entries[at].sq != null) x.sq = s.entries[at].sq; s.entries[at] = x; } else L.placeEntry(s, x);
      if (s.ai2) s.ai2.suspects = (s.ai2.suspects || []).filter(function (y) { return !(y && y.name && U.norm(y.name) === k); });
      l.push(x);
    });
    o.fresh = needEntries(s).length > l.length + miss;
    if (l.length) { l.forEach(confirmEntry); afterConfirm(s); }
    finalizeNext(s, o);
  };
  A.finDrop = function () {
    var s = curSession(), l = finSeen(s), was = (ui.finO && ui.finO.list) || [], o = finOpt(s), out = {}; if (!s || s.status !== 'draft') return;
    // 창 뒤에서 들어온 새 정리가 확신하지 못한 운동으로 옮긴 것도 방금 고른 대로 뺀다(같은 운동을 이어서 또 묻지 않는다)
    was.forEach(function (x) { var k = U.norm(x.name); if (susAt(s, k) >= 0) out[k] = 1; });
    if (Object.keys(out).length) heldAsked(s, out, 2);
    if (l.length) {
      var rest = needEntries(s).filter(function (e) { return l.indexOf(e) < 0; }), all = s.entries, kept;   // 창에 없던 제안은 빼지 않고 다시 묻는다. 있던 자리도 그대로 둔다
      s.entries = all.filter(function (e) { return rest.indexOf(e) < 0; });
      dropNeeds(s); kept = s.entries; s.entries = all.filter(function (e) { return kept.indexOf(e) >= 0 || rest.indexOf(e) >= 0; }); afterConfirm(s);
    }
    o.fresh = needEntries(s).length > 0;
    finalizeNext(s, o);
  };
  // 확신하지 못한 운동 창의 답. 같은 수업에서 같은 운동을 다시 묻지 않도록 물어본 이름을 적어 둔다(s.susAsk. 1 = 돌아가서 확인, 2 = 빼기로 함, 3 = 돌아가서 확인을 고른 뒤 그대로 확정함: 다시 묻지는 않지만, 다음 정리가 확실하게 찾으면 제안으로 올린다).
  function heldSeen(s) { var p = ui.finO; return (s && p && p.sid === s.id && p.held) || {}; }
  function heldAsked(s, m, v) {
    s.susAsk = s.susAsk || {};
    // recap.no: 말로 정리한 글을 듣고 답한 운동. 돌아가서 확인을 골랐어도 같은 글로는 다시 묻지 않는다(새로 말하면 다시 묻는다)
    Object.keys(m).forEach(function (k) { s.susAsk[k] = v; if (s.recap) { s.recap.no = s.recap.no || {}; s.recap.no[k] = 1; } });
    M.putSession(s);
  }
  A.finSusAdd = function () {
    var s = curSession(), m = heldSeen(s), had = (ui.finO && ui.finO.had) || {}, o = finOpt(s); if (!s || s.status !== 'draft' || !s.ai2) return;
    Object.keys(m).forEach(function (k) {
      var i = susAt(s, k, m[k].sig), x = m[k].x;
      // 창 뒤에서 새 정리가 들어와 목록에서 빠졌는데 새 결과 어디에도 없는 운동이면, 창에 보인 그대로 넣는다(내용이 바뀌어 다시 나왔으면 그것을 다시 묻는다)
      if (i < 0 && (susAt(s, k) < 0 || notToday(s.ai2.suspects[susAt(s, k)])) && !backAs(s, x, had)) { x = U.clone(x); delete x.sq; s.ai2.suspects = (s.ai2.suspects || []).concat(x); i = s.ai2.suspects.length - 1; }
      if (i < 0) return;
      if (heldAsk(heldRow(s.ai2.suspects[i]))) susCard(s, i); else susPut(s, i);
    });
    afterConfirm(s);
    finalizeNext(s, o);
  };
  A.finSusSkip = function () {
    var s = curSession(), m = heldSeen(s), o = finOpt(s); if (!s || s.status !== 'draft') return;
    // 창 뒤에서 들어온 새 정리가 같은 운동을 카드로 올렸어도 방금 고른 대로 뺀다
    var dup = needEntries(s).filter(function (e) { return m[U.norm(e.name)]; });
    if (dup.length) { s.entries = s.entries.filter(function (e) { return dup.indexOf(e) < 0; }); cutShots(s, dup); dropOldText(s, dup.map(function (e) { return e.name; })); afterConfirm(s); }
    heldAsked(s, m, 2); finalizeNext(s, o);
  };
  A.finSusBack = function () {
    var s = curSession(), m = heldSeen(s); if (s) heldAsked(s, m, 1);
    backTo(['#ai-card .uncertain', '#entries .ex.need', '#ai-card']);
  };
  // 돌아가서 확인: 창을 닫고 확인을 기다리는 첫 카드로 간다. 창 뒤에서 들어온 정리가 그 운동을 다른 자리로 옮겼으면 그 자리로 간다
  A.needBack = function () { backTo(['#entries .ex.need', '#ai-card .uncertain', '#ai-card']); };
  function showAt(sel) {
    var el = [].concat(sel).map(function (q) { return document.querySelector(q); }).filter(Boolean)[0], top = document.querySelector('#app .top'); if (!el) return;
    g.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + (g.scrollY || 0) - (top ? top.offsetHeight : 0) - 10));
  }
  // 내용 없이 확정(초안) 또는 내용 없이 보내기(확정한 일지)
  A.finEmpty = function () {
    var s = curSession(), o = finOpt(s, { emptyOk: true }); if (!s) return;
    if (s.status === 'draft') { finalizeNext(s, o); return; }
    if (s.status === 'done') { s.emptyOk = true; M.putSession(s); return A.share(); }
  };
  A.delSession = function () {
    var s = curSession(); if (!s) return;
    confirmSheet('수업 기록 삭제', ['!되돌릴 수 없습니다.', '이 수업의 기록을 지웁니다.' + (NG.Live.mediaKeys(s).length ? ' 사진·영상도 지웁니다.' : '') + (S.ledger.some(function (l) { return l.type === 'use' && l.sessionId === s.id; }) ? ' 차감한 1회는 돌려놓습니다.' : '')], '삭제', function () {
      dropQueue(s.id);
      var m = M.member(s.memberId);
      if (m && m.nextPlan && m.nextPlan.from === s.id) { delete m.nextPlan.from; M.putMember(m); }
      return cntBack(s, '기록 삭제', function () { return M.deleteSession(s.id); }).then(function () {
        deleted(); go('#/log');
      });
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
    if (Nat) { try { return await Nat.share({ title: title || '내셔널짐 PT 운동일지', text: text, url: url }); } catch (e) { } }   // 안드로이드 웹 뷰에는 공유 창이 없다
    try { await navigator.clipboard.writeText(text + '\n' + url); toast('링크를 복사했습니다. 카카오톡 대화창에 붙여 넣으세요.', '', 4500); return true; } catch (e) { }
    openSheet('link', '운동일지 링크', '<p class="sub">아래 글을 길게 눌러 모두 복사한 뒤 카카오톡에 붙여 넣으세요.</p><textarea readonly rows="6" id="link-ta">' + esc(text + '\n' + url) + '</textarea>');
    var ta = $('link-ta'); if (ta) { try { ta.focus(); ta.select(); } catch (e) { } }
    return true;
  }
  // 회원에게 보일 이 수업의 내용. 확인을 기다리는 제안이 남은 초안이면 그 운동과 그 운동을 말하는 문장·계획을 뺀 모습으로 만든다(기록 자체는 그대로 둔다).
  function outPayload(s) { return M.reportPayload(s.status === 'done' ? s : finShape(U.clone(s))); }
  // 회원 폰에서 보이는 너비 그대로 보이도록 창의 남은 곳을 여백 없이 모두 쓴다(pv)
  function previewSheet(url, shareAct, id, label, note) {
    openSheet('preview', '리포트 미리보기', (note ? '<p class="hint warn-t">' + esc(note) + '</p>' : '') + '<iframe class="rp-frame" title="리포트 미리보기" src="' + esc(url) + '"></iframe>',
      '<button class="btn primary" data-act="' + shareAct + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '>' + (label || '회원에게 보내기') + '</button>', { full: true, cls: 'pv' });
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
    if (s.status === 'done' && liveFor(m)) {
      var lu = await logPreviewUrl(m.id); if (curSession() !== s || sheetOpen) return;
      previewSheet(lu, 'share', '', m.ridSharedAt ? '주소 다시 보내기' : '회원에게 보내기'); return;
    }
    // 아직 보낼 수 없는 초안이면(shareGate) 이유를 적고, 누를 수 없는 보내기 대신 할 일을 단추로 둔다
    var n = s.status === 'done' ? 0 : needEntries(s).length, url = await reportUrl(outPayload(s));
    if (curSession() !== s || sheetOpen) return;   // 만드는 사이에 다른 수업으로 넘어갔거나 다른 창이 떴다
    if (s.aiState === 'wait' || s.aiState === 'run') previewSheet(url, 'sheetClose', '', '정리가 끝날 때까지 기다리기', 'AI 정리 중입니다. 지금까지의 내용만 보입니다.');
    else if (n) previewSheet(url, 'needBack', '', '돌아가서 확인', '확인하지 않은 운동 ' + n + '개는 빠져 있습니다.');
    else if (s.status !== 'done') previewSheet(url, 'prevFinal', '', '일지 확정');   // 확정하지 않은 일지는 보내지 않는다
    else previewSheet(url, 'share');
  };
  A.prevFinal = function () { closeSheet(); return A.finalize(); };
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
  // 보내기 전에: 확정하지 않은 일지는 보내지 않고(확정할 때 묻는 것을 건너뛰게 된다), 회원에게 보일 내용이 없으면 먼저 묻는다
  function shareGate(s) {
    if (s.status !== 'done') { toast('일지를 확정한 뒤 보낼 수 있습니다.', 'warn', 4000); return false; }
    if (!reportReady(s).ok && !s.emptyOk) { emptySheet(s); return false; }
    return true;
  }
  // 보내는 준비를 하는 동안(최대 15초) 한 번 더 누른 것은 무시한다
  A.share = async function () {
    if (ui.shareAt && Date.now() - ui.shareAt < 15000) return;
    ui.shareAt = Date.now();
    try { await shareNow(); } finally { ui.shareAt = 0; }
  };
  async function shareNow() {
    var s = curSession(); if (!s) return; M.flush();
    if (!shareGate(s)) { ui.shareOnce = false; return; }
    var m = M.member(s.memberId) || { name: '' };
    if (s.status === 'done' && liveFor(m)) {
      var r = await sendLive(m);
      if (r.ok) { if (r.sent) { s.sharedAt = Date.now(); M.putSession(s); } render(true); return; }
      toast('운동일지 주소에 올리지 못해 이번 수업 링크로 보냅니다(' + (r.why || '오류') + ').', 'warn', 6000);
    } else if (s.status === 'done' && m.id && !m.sample && !ui.shareOnce) {
      // 1.7.0: 고정 주소를 못 쓰는 회원(새 동의서·녹음 동의 전)은 말없이 긴 링크로 보내지 않고 먼저 알린다
      openSheet('shareask', '고정 운동일지 주소를 쓰려면', '<div class="gate"><p class="sub">고정 주소는 새 동의서(녹음 동의 포함)를 받은 뒤에 쓸 수 있습니다. 지금은 이번 수업만 담긴 링크로 보냅니다.</p>' +
        '<div class="btn-col"><a class="btn primary" href="#/consent/' + esc(m.id) + '">동의서 받기</a><button class="btn ghost" data-act="shareOnce">이번 수업 링크로 보내기</button></div></div>');
      return;
    }
    ui.shareOnce = false;
    var url = await reportUrl(outPayload(s));
    if (sheetOpen === 'preview') closeSheet();
    var ok = await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님, ' + U.mdw(s.startAt) + ' PT 운동일지입니다.');
    if (ok) { s.sharedAt = Date.now(); M.putSession(s); }
  }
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
  // 회원이 주소를 열면 맨 위에 보이는 수업(sessionsOf 는 새것부터)
  function liveTop(mid) { return M.sessionsOf(mid).filter(function (s) { return s.status === 'done'; })[0] || null; }
  A.liveSend = async function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!liveFor(m)) return;
    var top = liveTop(m.id);
    if (!top) { toast('확정한 수업이 하나 이상 있어야 보낼 수 있습니다.', 'warn'); return; }
    if (!reportReady(top).ok && !top.emptyOk) {
      openSheet('emptylive', '가장 최근 일지에 보일 내용이 없습니다', '<div class="gate two"><p class="sub">' + U.mdw(top.startAt) + ' ' + U.hm(top.startAt) + ' 수업에 운동과 글이 없습니다. 회원에게는 수업 시간만 보입니다.</p>' +
        '<div class="btn-col"><a class="btn primary" href="#/review/' + esc(top.id) + '">일지 열어 채우기</a><button class="btn ghost" data-act="liveSendGo" data-id="' + esc(m.id) + '">그래도 보내기</button></div></div>');
      return;
    }
    var r = await sendLive(m);
    if (!r.ok) toast('운동일지 주소에 올리지 못했습니다(' + (r.why || '오류') + ').', 'warn', 6000);
    render(true);
  };
  A.liveSendGo = function (el) {
    var m = M.member(el.getAttribute('data-id')), top = m && liveTop(m.id); closeSheet(); if (!top) return;
    top.emptyOk = true; M.putSession(top);
    return A.liveSend(el);
  };
  // 이 앱이 모르는 주소 끄기: 회원이 받은 주소를 붙여 넣어 찾는다
  A.oldAddr = function () {
    openSheet('oldaddr', '받은 주소로 운동일지 끄기', '<p class="sub">앱에 주소가 남아 있지 않을 때 씁니다. 회원이 받은 주소를 붙여 넣으세요.</p>' + fld('운동일지 주소', '<textarea id="oa-url" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>') + '<p class="hint" id="oa-msg" aria-live="polite"></p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="oldAddrFind">찾기</button>');
  };
  A.oldAddrFind = async function (el) {
    var say = function (t) { var x = $('oa-msg'); if (x) x.textContent = t; }, box = $('oa-url'); if (!box) return;
    if (el) el.disabled = true; say('찾는 중입니다.');
    var o = null; try { o = await NG.Live.look(box.value); } catch (e) { o = { bad: true }; }
    if (el) el.disabled = false;
    if ($('oa-url') !== box) return;   // 그사이 창을 닫았다
    if (!o) return say(/report\.html/.test(box.value) ? '내용이 링크 안에 들어 있는 리포트입니다. 앱에서 끌 수 없으니 받은 대화에서 지우세요.' : '운동일지 주소가 아닙니다. 받은 주소를 처음부터 끝까지 붙여 넣으세요.');
    if (o.mid) { closeSheet(); return A.liveOff({ getAttribute: function () { return o.mid; } }); }
    if (o.bad) return say('확인하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    if (o.none) return say('이 주소는 이미 꺼져 있습니다.');
    confirmSheet('운동일지 주소 끄기', ['!되돌릴 수 없습니다.', (o.name ? o.name + ' 회원의 ' : '') + '운동일지(수업 ' + o.n + '건' + (o.keys.length ? ', 사진·영상 ' + o.keys.length + '개' : '') + ')를 저장 서버에서 지우고 이 주소를 닫습니다.',
      o.n >= L.LOG_MAX ? '주소에는 최근 수업 ' + L.LOG_MAX + '건까지만 실려 있습니다. 그보다 오래된 수업의 사진·영상은 저장 서버에 남습니다.' : ''], '주소 끄기', function () {
      return NG.Live.shut(o).then(function (r) { if (r.ok) toast('운동일지 주소를 껐습니다.'); else toast(LATER, 'warn', 7000); });
    }, true);
  };
  A.livePreview = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!liveFor(m)) return; previewSheet(await logPreviewUrl(m.id), 'liveSend', m.id, m.ridSharedAt ? '주소 다시 보내기' : '회원에게 보내기'); };
  A.liveCopy = async function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.rid) return;
    var url = NG.Live.url(m);
    try { await navigator.clipboard.writeText(url); toast('주소를 복사했습니다.'); } catch (e) { openSheet('link', '운동일지 주소', '<textarea readonly rows="3" id="link-ta">' + esc(url) + '</textarea>'); }
  };
  A.liveRetry = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!m) return; NG.Live.mark(m.id); await NG.Live.flush(); toast(m.ridErr ? '아직 올리지 못했습니다(' + m.ridErr + ').' : '운동일지 주소에 올렸습니다.', m.ridErr ? 'warn' : ''); render(true); };
  var LATER = '저장 서버에서 아직 지우지 못했습니다. 그때까지는 회원이 받은 주소가 열릴 수 있습니다. 인터넷이 연결되면 앱이 이어서 지웁니다.';
  A.liveOff = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m || !m.rid) return;
    var n = 0; M.sessionsOf(m.id).forEach(function (s) { n += NG.Live.mediaKeys(s).length; });
    confirmSheet('운동일지 주소 끄기', '저장 서버의 운동일지' + (n ? '와 이 회원의 사진·영상 ' + n + '개' : '') + '를 지우고 이 주소를 닫습니다. 회원이 받은 주소는 더 열리지 않습니다.' + (n ? ' 지운 사진·영상은 이 앱에서도 볼 수 없습니다.' : '') + ' 다시 보내면 새 주소가 만들어집니다.', '주소 끄기', function () {
      return NG.Live.off(m).then(function (r) { if (r.ok) toast('운동일지 주소를 껐습니다.'); else toast(LATER, 'warn', 7000); render(true); });
    }, true);
  };
  function periodText(m) { var t = $('period-text'); return t ? t.value.trim() : ((m.period && m.period.text) || ''); }
  A.weeks = function (el) { ui.weeks = +el.getAttribute('data-v') || 4; render(true); };
  // 건강 내용이 든 문장을 뺀다("30.5kg"의 점에서는 자르지 않는다)
  function noHealth(t) {
    return String(t || '').replace(/([.!?。])\s+/g, '$1\n').split('\n').filter(function (x) { return x.trim() && !L.HEALTH_RE.test(x); }).join(' ').trim();
  }
  A.periodAi = async function () {
    var m = M.member(cur.id); if (!m || ui.periodBusy) return;
    var weeks = ui.weeks, to = Date.now(), from = to - weeks * 7 * 86400000;
    var st = L.periodStats(M.sessionsOf(m.id), M.inbodyOf(m.id), from, to);
    if (!recOk(m)) { csSheet(m, '동의 전이라 AI로 총평을 쓰지 않습니다. 동의를 받으면 AI가 씁니다.', '총평은 아래 칸에 직접 적을 수 있습니다.'); return; }
    if (!st.count) { toast('이 기간에 수업 기록이 없습니다.', 'warn'); return; }
    // 건강 내용에 동의하지 않았으면 건강 내용이 든 목표를 빼고(L.planInput 과 같은 기준), 인바디 측정값은 그 항목이 적힌 4판 문구로 동의한 회원만 보낸다
    var ho = healthOk(m), ibOk = ho && M.consentVer(m) >= 4, goal = String(m.goal || '');
    if (!ho && L.HEALTH_RE.test(goal)) goal = '';
    ui.periodBusy = true; render(true);
    try {
      var pick = function (r) { return r && ibOk ? { date: r.date, weight: r.weight, muscle: r.smm, fat_pct: r.fatPct } : null; };
      var t = await AI.periodSummary(hideName(m, { goal: goal, weeks: weeks, lessons: st.count, minutes: st.minutes, total_volume_kg: st.volume, sets_by_part: st.partSets,
        top_exercises: st.exercises.map(function (x) { return { name: x.name, times: x.n, first_weight: x.first, last_weight: x.last }; }), inbody_first: pick(st.inbodyFirst), inbody_last: pick(st.inbodyLast) }));
      if (!ho) t = noHealth(t);
      if (!M.member(m.id)) { ui.periodBusy = false; return; }   // 그사이 회원을 삭제했다
      if (!recOk(m)) throw new Error('그사이 동의를 철회했습니다.');
      if (!String(t || '').trim()) throw new Error('쓸 수 있는 문장이 없습니다. 직접 적어 주세요.');
      m.period = { text: t, at: Date.now() }; M.putMember(m); toast('총평 초안을 썼습니다. 읽어 보고 고치세요.');
    } catch (e) { toast('총평 작성 실패: ' + ((e && e.message) || e), 'warn', 5000); }
    ui.periodBusy = false;
    if (cur.name === 'period' && cur.id === m.id) render(true);
  };
  A.periodPreview = async function (el) { var m = M.member(el.getAttribute('data-id')); if (!m) return; previewSheet(await reportUrl(M.periodPayload(m.id, ui.weeks, periodText(m))), 'periodShare', m.id); };
  A.periodShare = function (el) {
    var m = M.member(el.getAttribute('data-id')); if (!m) return;
    var p = M.periodPayload(m.id, ui.weeks, periodText(m));
    if (!p.cnt) { toast('이 기간에 수업 기록이 없습니다.', 'warn'); return; }
    if (!(p.ex || []).length && !String(p.txt || '').trim()) {
      openSheet('emptyperiod', '운동 기록과 총평이 없습니다', '<div class="gate"><p class="sub">' + V.sen('수업 횟수와 시간만 보입니다. 총평을 적어 주세요.') + '</p>' +
        '<div class="btn-col"><button class="btn primary" data-act="sheetClose">돌아가서 채우기</button><button class="btn ghost" data-act="periodShareGo" data-id="' + esc(m.id) + '">그래도 보내기</button></div></div>');
      return;
    }
    return periodSend(m, p);
  };
  A.periodShareGo = function (el) {
    var m = M.member(el.getAttribute('data-id')); closeSheet(); if (!m) return;
    return periodSend(m, M.periodPayload(m.id, ui.weeks, periodText(m)));
  };
  async function periodSend(m, p) {
    var url = await reportUrl(p);
    if (sheetOpen === 'preview') closeSheet();
    await shareUrl(url, '[내셔널짐] ' + m.name + ' 회원님, 최근 ' + ui.weeks + '주 운동 리포트입니다.');
  }

  // ---------- 고치기: 운동 카드 하나의 이름과 숫자를 말로 ----------
  // 말하거나 적은 글(L.parseFix)과 누른 추천 문구가 d(고칠 내용)에 모이고, “이대로 고치기”를 눌러야 카드가 바뀐다. 코드가 다 읽지 못한 말만 AI가 한 번 더 풀어 본다(AI.fix)
  // ui.fix = { sid, eid, x: 확인이 필요한 항목을 고치는 것이면 그 항목(e = 카드 모양으로 바꾼 것), gate: 확정 창에서 왔으면 그 창의 선택, phase, text, err, p: 지금 글을 읽기 전까지 고친 것, d: 고칠 내용, r: 읽은 것, n: 바뀔 때마다 하나씩 느는 수, ai: AI가 풀어 보는 중, sig: 창에 보인 카드의 이름과 숫자 }
  // d.sets 의 at = 카드에 적힌 몇째 세트를 고친 것인가(새 세트는 -1), own = 그 세트를 짚어 말했다. d.full = 모두 몇 세트인지 말했다. 하지 않은 세트의 무게를 고쳐도 한 세트가 되지 않는다(fixSets)
  var FIX_MAX = 30000, FIX_NO = '바꿀 이름이나 숫자를 찾지 못했습니다. 다시 말하거나 아래에서 골라 주세요.', FIX_HARD = '숫자를 다 알아듣지 못해 넣지 않았습니다. 숫자만 다시 말해 주세요.', FIX_FEW = '횟수나 무게를 함께 말해 주세요. 예: 15개씩 3세트', FIX_OFF = '맞는 이름을 말하거나 아래에서 골라 주세요.', FIX_NAME = '이름은 알아듣지 못했습니다. 다시 말하거나 아래에서 골라 주세요.';
  // 이 센터에서 해 온 운동일수록 먼저 고르게 하는 값(L.fitNames 의 use): 이 회원이 해 온 운동은 1, 다른 회원과 한 운동은 한 수업의 수에 따라 0.8까지
  function useOf(s) {
    var k = s.id + ':' + S.sessions.length, c = ui.useMap, o = {}, n = {}; if (c && c.k === k) return c.o;
    S.sessions.forEach(function (x) {
      if (x.id === s.id || x.status !== 'done') return;
      perfEntries(x).forEach(function (e) { var q = L.nameKey(e.name); if (q) { if (x.memberId === s.memberId) o[q] = 1; else n[q] = (n[q] || 0) + 1; } });
    });
    Object.keys(n).forEach(function (q) { if (!o[q]) o[q] = Math.min(0.8, 0.4 + 0.1 * n[q]); });
    ui.useMap = { k: k, o: o }; return o;
  }
  // 근거 문장의 앞뒤에서 한 말. 자세와 도구는 이름과 따로 말해 둘 때가 많다("누워 볼게요. 밴드 걸게요")
  function nearOf(s, e) {
    var a = e.ai || {}, q = String(a.q || '').trim(), sg = q ? segmentsOf(s).filter(function (x) { return x.i === a.seg; })[0] : null, t = String((sg && sg.t) || ''), at = t.indexOf(q);
    if (at < 0 && a.said) at = t.indexOf(String(a.said));
    return L.toolsOff(at < 0 ? q : t.slice(Math.max(0, at - 200), at + q.length + 160));
  }
  function fixCtx(s, e, n) { return { near: nearOf(s, e), use: useOf(s), n: n || 6 }; }
  // 이 카드의 맞는 이름일 수 있는 운동, 그럴듯한 것부터 [{ n, p, u, v }]: AI가 함께 적어 준 이름, 그다음 들린 말과 지금 이름에 가까운 이름. 이미 카드가 있는 운동은 뒤로 보낸다
  function recNames(s, e, min) {
    var a = e.ai || {}, said = String(a.said || '').trim(), alts = a.alts || [], c = ui.recC = ui.recC || {}, seen = {}, have = {}, out;
    if (Object.keys(c).length > 60) c = ui.recC = {};
    var k = [s.id, e.name, said, a.seg, a.q, alts.join('/'), (s.entries || []).map(function (x) { return x.name; }).join('/')].join('|');
    if (!(out = c[k])) {
      out = c[k] = []; seen[L.nameKey(e.name)] = 1;
      (s.entries || []).forEach(function (x) { if (x !== e && x.id !== e.id) have[L.nameKey(x.name)] = 1; });
      var o = fixCtx(s, e), put = function (x, v) { var q = L.nameKey(x.n); if (seen[q]) return; seen[q] = 1; out.push({ n: x.n, p: x.p, u: x.u, v: v, has: !!have[q] }); };
      alts.forEach(function (n) { put(L.known(n) || { n: n, p: e.part || '기타', u: e.unit || 'rep' }, 2); });
      (said && U.norm(said) !== U.norm(e.name) ? L.fitNames(said, o) : []).concat(L.fitNames(e.name, o)).sort(function (x, y) { return y.v - x.v; }).forEach(function (x) { put(x.x, x.v); });
      out.sort(function (x, y) { return x.has - y.has; });
    }
    return out.filter(function (x) { return x.v >= min; });
  }
  NG.recNames = recNames;
  function fixS(f) { return f ? M.session(f.sid) : null; }
  function fixE(f) { var s = fixS(f); return !s ? null : f.x ? f.e : entryOf(s, f.eid); }
  function sus2e(x) { return Object.assign(heldRow(x), { id: 'sus', part: susPart(x), src: 'ai', fb: x.fb, note: x.note, ai: { q: x.q, seg: x.seg, said: x.said, guess: x.guess, alts: x.alts, miss: x.miss } }); }
  // 고칠 내용(d)을 얹은 카드의 모습. 이어서 한 말("한 세트 더")은 여기서부터 센다
  function fixOn(e, d) {
    var o = Object.assign({}, e);
    if (d.name) { o.name = d.name; o.part = d.part; if (d.nu && !L.filledSets(e).length) o.unit = d.nu; }
    if (d.sets) { o.unit = d.unit; o.sets = d.sets.map(function (x) { return { w: x.w, r: x.r, done: true }; }); }
    return o;
  }
  // 고친 모습(was)을 보고 읽은 세트의 자리를 카드에 적힌 세트의 자리로 되돌린다. AI의 답에는 자리가 없다: 차례대로 본다
  function fixAt(l, was, e) {
    var n = was ? was.length : L.filledSets(e).length;
    return l.map(function (x, i) { var at = x.at == null ? (i < n ? i : -1) : x.at, o = at >= 0 && was ? was[at] : null; return { w: x.w, r: x.r, at: at < 0 ? -1 : was ? (o ? o.at : -1) : at, own: !!(x.own || (o && o.own)) }; });
  }
  // 카드에 적힐 세트. 이미 있던 세트의 완료 표시는 그대로 둔다. 수업이 끝난 뒤에는 숫자 칸에 적을 때처럼(tickAll) 한 세트로 보되, 트레이너가 끈 세트(off)와 일부만 한 운동(part)의 짚어 말하지 않은 세트는 두고, 모두 몇 세트인지 말했으면 그만큼 한 것이다
  function fixSets(s, e, d) {
    var old = L.filledSets(e), dn = old.filter(function (x) { return x.done; }).length, part = dn > 0 && dn < old.length && !e.late && e.src !== 'ai', live = s.status === 'live';
    return d.sets.map(function (x) {
      var o = x.at >= 0 ? old[x.at] : null, v = x.w != null || x.r != null, n = { w: x.w, r: x.r, done: v };
      if (e.need || (d.full && !live)) return n;
      if (!o) { if (live && old.length) n.done = false; return n; }
      n.done = !!o.done || (v && !live && !o.off && (!part || x.own)); if (o.off && !n.done) n.off = o.off; return n;
    });
  }
  // 창에 보일 기록. 회원 운동일지에는 완료한 세트만 나가므로, 확인한 카드에 완료하지 않은 세트가 있으면 함께 적는다
  function fixSum(s, e) {
    var l = L.filledSets(e), n = l.filter(function (x) { return x.done; }).length, t = needSets(e);
    return !t || e.need || s.status === 'live' || n === l.length ? t : t + (n ? ' (' + n + '세트 완료)' : ' (완료한 세트 없음)');
  }
  // 읽은 것(r)을 고칠 내용(p)에 얹는다. 말하지 않은 것은 그대로 둔다. was = 읽을 때 보고 있던 세트(적지 않으면 p 의 것)
  function fixPut(p, r, e, was) {
    var d = Object.assign({}, p); if (r.no) return { no: true };
    if (r.name || r.sets) delete d.no;
    if (r.name) { d.name = r.name; d.part = r.part; d.nu = r.unit; d.known = r.known; if (L.nameKey(d.name) === L.nameKey(e.name)) { delete d.name; delete d.part; delete d.nu; delete d.known; } }
    if (r.sets) { d.sets = fixAt(r.sets, was || p.sets, e); d.unit = r.unit; if (r.full) d.full = true; }
    return d;
  }
  function fixAny(d) { return !!(d.no || d.name || d.sets); }
  function fixKey(l) { return l ? l.map(function (x) { return x.w + 'x' + x.r; }).join(' ') : ''; }
  // 새로 말한 글(fresh)이나 고쳐 적은 글을 읽는다. 추천 이름이나 숫자를 누른 뒤 글에 다른 것만 더 적었으면 누른 것을 그대로 둔다
  function fixRead(f, t, fresh) {
    var s = fixS(f), e = fixE(f), r = null; if (!s || !e) return;
    if (fresh) { f.p = f.d; f.skip = f.skipN = ''; }
    f.text = t; f.n++; f.ai = false; f.err = f.old = '';
    if (String(t).trim()) {
      try { r = L.parseFix(t, fixOn(e, f.p), Object.assign(fixCtx(s, e), { people: NG.Look.people() })); }
      catch (x) { r = { say: '', name: '', v: 0, names: [], sets: null, hard: true, miss: true }; }   // 코드가 읽다가 멈추어도 창은 그대로 쓸 수 있고, AI가 풀어 본다
      if (f.skip && r.say === f.skip) r.name = '';
      if (f.skipN && fixKey(r.sets) === f.skipN) r.sets = null;
    }
    f.r = r; f.d = r ? fixPut(f.p, r, e) : f.p;
  }
  // 아무것도 읽지 못했다 · 숫자나 이름인 듯한 말을 다 알아듣지 못했다 · 이름을 읽었지만 목록의 이름과 덜 맞는다: 이때만 AI가 풀어 본다
  function fixNone(r) { return !r.no && !r.name && !r.sets && !r.known && !r.off; }
  function fixPart(r) { return !!(r && (r.hard || r.miss || (r.name && !r.known && r.v < 0.35))); }   // 운동에 쓰는 낱말이 하나도 없는 이름("날개뼈 모으기")은 AI가 보기 전에는 넣지 않는다
  function fixHazy(r) { return !r.add && !r.few && (fixNone(r) || fixPart(r) || (!!r.name && !(r.known && r.v >= 0.85))); }
  // 읽고도 넣지 못한 것을 알린다
  function fixTold(f) {
    var r = f.r, e = fixE(f); if (!r || f.ai) return '';
    if (r.add) return r.add + L.josa(r.add, '은', '는') + ' 이 창을 닫고 “운동 추가”로 넣어 주세요.';
    if (r.few && !r.name) return FIX_FEW; if (r.hard) return FIX_HARD; if (fixAny(f.d)) return r.miss && !f.d.name && !f.d.no ? FIX_NAME : '';
    return r.off ? FIX_OFF : r.known && !r.miss && e ? '지금 적힌 그대로입니다. 바꿀 것이 없으면 창을 닫' + (e.need && !f.x ? '고 “맞음”을 눌러' : '아') + ' 주세요.' : FIX_NO;
  }
  async function fixAsk(f) {
    var s = fixS(f), e = fixE(f), r = f.r, n = f.n, m = s && M.member(s.memberId), raw = null, o, c, l, got;
    if (!e || !r || !f.rec || !fixHazy(r) || !has(AI, 'fix') || (f.asked || 0) >= 6 || AI.left('ai') < 5) { if (r) { f.err = fixTold(f); if (f.phase === 'idle') fixTick(); } return; }
    f.asked = (f.asked || 0) + 1; f.ai = true; fixTick();
    o = fixOn(e, f.p); c = fixCtx(s, e, 12); l = L.fitNames(f.text, c).map(function (x) { return x.x.n; });
    try {
      raw = await AI.fix(hideName(m, {
        said: f.text, near: c.near, candidates: r.names.map(function (x) { return x.n; }).concat(l, recNames(s, e, 0.4).map(function (x) { return x.n; })).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 18), known_names: L.aiNames(doneNames(s), NG.Look.people(), 80),
        card: { name: o.name, heard: String((e.ai && e.ai.said) || ''), unit: o.unit || 'rep', sets: L.filledSets(o).map(function (x) { return { w: U.num(x.w), r: U.num(x.r) }; }), quote: String((e.ai && e.ai.q) || '') }
      }));
    } catch (x) { }
    if (ui.fix !== f || f.n !== n) return;   // 그 사이에 다시 말했거나 직접 골랐다
    f.ai = false; e = fixE(f); if (!e) return;
    got = L.gateFix(raw, fixOn(e, f.p));
    if (!got && raw) got = { no: false, off: false, say: '', name: '', known: false, v: 0, names: [], sets: null };   // AI도 이름을 듣지 못했다: 이름이 아닌 말이었다
    if (got) {
      if (!r.hard) { got.sets = r.sets; got.full = r.full; if (r.sets) got.unit = r.unit; }   // 코드가 숫자를 다 알아들었거나 숫자를 말하지 않았으면 코드가 읽은 대로 둔다
      got.hard = r.hard && !got.sets && !got.no; got.names = got.names.concat(r.names); got.lit = r.lit; f.r = got; f.d = fixPut(f.p, got, e);
    }
    f.err = fixTold(f);
    if (f.phase === 'idle' && document.activeElement !== $('fix-text')) fixDraw(); else fixTick();
  }
  function fixLine(k, now, was, num) { return '<p class="fix-l"><i>' + k + '</i><span>' + (was ? '<s>' + esc(was) + '</s>' : '') + '<b' + (was ? ' class="on"' : '') + '>' + (num ? V.nums(now) : esc(now)) + '</b></span></p>'; }
  // 맨 위의 “이렇게 바꿉니다”
  function fixTop(f, s, e) {
    var d = f.d, was = fixSum(s, e), now = d.sets ? fixSum(s, Object.assign(fixOn(e, d), { sets: fixSets(s, e, d) })) : was, said = String((e.ai && e.ai.said) || '').trim(), tw;
    if (d.no) return '<p class="fix-l"><b class="on">' + esc(e.name) + '</b></p><p class="hint">' + V.dayW(s) + ' 하지 않은 운동으로 뺍니다.</p>';
    tw = d.name || f.x ? (s.entries || []).filter(function (x) { return x !== e && x.id !== e.id && L.nameKey(x.name) === L.nameKey(d.name || e.name); })[0] : null;
    return fixLine('이름', d.name || e.name, d.name ? e.name : '') + fixLine('기록', now || '무게·횟수 없음', d.sets && now !== was ? was || '없음' : '', !!now) +
      (f.gate && fbText(e) ? '<p class="fix-l fb"><i>피드백</i><span>' + esc(fbText(e)) + '</span></p>' : '') +
      (d.sets && !d.name && now === was && !f.ai ? '<p class="hint">지금 적힌 그대로입니다.</p>' : '') +
      (f.ai ? '<p class="fix-ai"><i class="spin"></i><span>AI가 말을 풀어 보는 중입니다.</span></p>' : '') +
      (tw ? '<p class="need-heard">' + esc(tw.name) + ' 카드가 이미 있습니다' + (needSets(tw) ? '(' + V.nums(needSets(tw)) + ')' : '') + '. 한 번 했으면 ' + (f.x ? '이 항목을' : '이 카드를') + ' 빼세요.</p>' : '') +
      (d.name && !d.known && !f.ai ? '<p class="hint">목록에는 없는 이름입니다. 맞는 이름이면 그대로 써도 됩니다.</p>' : '') +
      (said && L.heardOk(said) && !d.name && U.norm(said) !== U.norm(e.name) ? '<p class="hint">들린 말: “' + esc(said) + '”</p>' : '');
  }
  // 누르면 바로 들어가는 숫자. 말로는 이렇게 하면 된다는 본보기이기도 하다
  function fixNums(s, e, o) {
    var l = [], seen = {}, now = L.filledSets(o), x = L.known(o.name), prev = lastEntry(s.memberId, o.name, s.id), sec = o.unit === 'sec' || o.unit === 'min', dr = (x && x.dr) || 15, ds = (x && x.ds) || 3;
    function put(t, sets, unit, full) { var k = L.setsSummary({ unit: unit, sets: sets || [] }, false); if (!k || seen[k] || l.length >= 4) return; seen[k] = 1; l.push({ t: t, sets: sets, unit: unit, full: full }); }
    seen[L.setsSummary(o, false) || '-'] = 1;
    if (prev) { var ps = L.filledSets(prev).filter(function (y) { return y.done; }).map(function (y) { return { w: U.num(y.w), r: U.num(y.r) }; }); put('지난번처럼 ' + L.setsSummary({ unit: prev.unit, sets: ps }, false), ps, prev.unit || 'rep', true); }
    (now.length ? ['한 세트 더'] : []).concat(now.some(function (y) { return U.num(y.w) != null; }) ? ['맨몸'] : [], sec ? ['30초 3세트', '1분 3세트'] : [dr + '개씩 ' + ds + '세트', '15개씩 2세트', '15개씩 3세트', '20개씩 3세트'])
      .forEach(function (t) { var r = L.parseFix(t, o); if (r.sets) put(t, r.sets, r.unit, r.full); });
    return l;
  }
  function fixRec(f, s, e) {
    var o = fixOn(e, f.d), seen = {}, l = [], h = ''; seen[L.nameKey(o.name)] = 1;
    var lit = f.r && f.r.lit; if (lit && seen[L.nameKey(lit.n)]) lit = null;
    ((f.r && f.r.names) || []).concat(recNames(s, e, 0.4)).forEach(function (x) { var k = L.nameKey(x.n); if (!seen[k] && l.length < (lit ? 3 : 4)) { seen[k] = 1; l.push(x); } });
    if (lit && !seen[L.nameKey(lit.n)]) l.push(Object.assign({ own: true }, lit));   // 트레이너가 지은 이름일 수 있다: 말한 그대로도 고를 수 있다
    f.nums = f.d.no ? [] : fixNums(s, e, o);
    if (l.length) h += '<p class="fix-h">추천 이름</p><div class="chips">' + l.map(function (x) { return '<button class="chip" data-act="fixName" data-n="' + esc(x.n) + '" data-p="' + esc(x.p) + '" data-u="' + esc(x.u) + '">' + (x.own ? '“' + esc(x.n) + '” 그대로' : esc(x.n)) + '</button>'; }).join('') + '</div>';
    if (f.nums.length) h += '<p class="fix-h">추천 숫자</p><div class="chips">' + f.nums.map(function (x, i) { return '<button class="chip" data-act="fixNum" data-i="' + i + '">' + esc(x.t) + '</button>'; }).join('') + '</div>';
    return h;
  }
  function fixHtml(f, s, e) {
    var on = f.phase === 'rec', stt = f.phase === 'stt';
    return '<div class="fix-now" id="fix-now" aria-live="polite">' + fixTop(f, s, e) + '</div>' +
      (stt ? '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중입니다.</span></div>' : !f.rec ? '' : '<button class="mic-btn' + (on ? ' on' : '') + '" data-act="fixMic">' + V.IC.mic + '<span>' + (on ? '다 말했으면 누르세요' : f.text ? '더 말하기' : '눌러서 말로 고치기') + '</span></button>') +
      '<div id="fix-err" role="status">' + fixErr(f) + '</div>' +
      fld(f.rec ? '말한 내용' : '바꿀 이름이나 숫자', '<textarea id="fix-text" data-inp="fixq" rows="1" maxlength="300" placeholder="예: 15개씩 2세트">' + esc(f.text) + '</textarea>') +
      '<div id="fix-rec">' + fixRec(f, s, e) + '</div>' +
      (f.rec ? '' : '<p class="hint">녹음 동의를 받지 않은 회원이라 글로만 고칩니다.</p>') +
      (e.need ? '<p class="fix-x"><button class="link danger" data-act="fixNo">' + V.dayW(s) + ' 한 운동이 아닙니다</button></p>' : '');
  }
  function fixErr(f) { return [f.old, f.err].map(function (x) { return x ? '<p class="rec-err">' + esc(x) + '</p>' : ''; }).join(''); }
  // 창을 열어 둔 사이에 새 정리가 이 카드의 이름이나 숫자를 바꾸었으면, 보고 고친 것이 아니다: 처음부터 다시 읽고 알린다. 이 알림(f.old)은 다시 말하거나 고를 때까지 남는다
  function fixStale(f, e) {
    var g = needSig(e), was = f.sig; f.sig = g; if (was == null || was === g) return false;
    f.p = {}; f.d = {}; f.r = null; f.skip = f.skipN = ''; f.n++; f.ai = false; f.err = '';
    if (String(f.text).trim()) { fixRead(f, f.text); fixLater(f, 300); }
    f.old = '그 사이에 새로 정리한 내용이 들어와 이 운동이 바뀌었습니다. 위에 적힌 것을 보고 다시 눌러 주세요.'; return true;
  }
  function fixDraw() {
    if (calm('fix', fixDraw)) return;
    var f = ui.fix, b = $('sheet-b'), s = fixS(f), e = fixE(f); if (!f || !b || sheetOpen !== 'fix') return;
    if (!e) { closeSheet(); toast('그 사이에 이 운동이 목록에서 없어졌습니다. AI 정리 칸을 확인해 주세요.', 'warn', 5000); return; }
    fixStale(f, e); b.innerHTML = fixHtml(f, s, e); fitAreas(b); fixBtn(f);
  }
  // 글을 치는 칸은 두고 위의 결과와 아래의 추천만 바꾼다
  function fixTick() {
    if (calm('fixt', fixTick)) return;
    var f = ui.fix, a = $('fix-now'), b = $('fix-rec'), s = fixS(f), e = fixE(f); if (!f || !a || !b || !e || sheetOpen !== 'fix') return;
    fixStale(f, e); a.innerHTML = fixTop(f, s, e); b.innerHTML = fixRec(f, s, e); if ((a = $('fix-err'))) a.innerHTML = fixErr(f); fixBtn(f);
  }
  function fixBtn(f) { var b = document.querySelector('.sheet-f [data-act="fixSave"]'), e = fixE(f); if (b) { b.disabled = !fixAny(f.d) || f.phase === 'rec' || f.phase === 'stt' || (f.ai && fixPart(f.r)); b.textContent = f.d.no ? '빼기' : e && e.need ? '고치고 맞음' : '이대로 고치기'; } }
  function fixOpen(s, e, x, gate) {
    openSheet('fix', '운동 고치기', '', '<button class="btn ghost" data-act="fixStop">' + (gate ? '돌아가기' : '취소') + '</button><button class="btn primary" data-act="fixSave" disabled>이대로 고치기</button>');
    if (gate) ui.finO = Object.assign({ sid: s.id }, gate);   // 확정을 이어 가는 중이다: 늦은 자동 확인을 계속 미룬다
    ui.fix = { sid: s.id, eid: e.id, x: x || null, e: x ? e : null, gate: gate || null, phase: 'idle', text: '', err: '', p: {}, d: {}, r: null, n: 0, ai: false, rec: recOk(M.member(s.memberId)) };
    fixDraw();
  }
  A.fixEx = function (el) { var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { goneCard(); return; } fixOpen(s, e); };
  A.susFix = function (el) { var s = curSession(), l = s && s.ai2 && s.ai2.suspects, x = l && l[+el.getAttribute('data-i')]; if (x && x.name) fixOpen(s, sus2e(x), x); };
  // 확정 창의 줄에서: 고친 뒤 확정을 이어 간다
  A.finFix = function (el) {
    var s = curSession(), id = el.getAttribute('data-e'), k = el.getAttribute('data-k'), m = k ? heldSeen(s)[k] : null, o = finOpt(s), e, i; if (!s || s.status !== 'draft') return;
    if (id) e = entryOf(s, id); else { i = susAt(s, k, m && m.sig); if (i >= 0) { fixOpen(s, sus2e(s.ai2.suspects[i]), s.ai2.suspects[i], o); return; } }
    if (e && e.need) { fixOpen(s, e, null, o); return; }
    o.fresh = true; finalizeNext(s, o);   // 창 뒤에서 들어온 새 정리가 그 운동을 바꿨다
  };
  I.fixq = function (el) {
    var f = ui.fix; if (!f || f.phase === 'rec' || f.phase === 'stt') return;
    clearTimeout(f.t); f.t = setTimeout(function () { fixTyped(f); fixLater(f, 1300); }, 200);
  };
  // 읽은 글에 모르는 것이 있으면 조금 뒤 AI에 묻는다
  function fixLater(f, ms) { clearTimeout(f.t); f.t = setTimeout(function () { if (ui.fix === f && f.r && !f.ai && f.phase === 'idle') fixAsk(f); }, ms); }
  // 친 글을 읽는다. 단추를 누를 때는 기다리지 않고 바로 읽는다
  function fixTyped(f) { var t = $('fix-text'); if (ui.fix !== f || !t || t.value === f.text) return; clearTimeout(f.t); fixRead(f, t.value); fixTick(); }
  A.fixName = function (el) {
    var f = ui.fix, e = fixE(f), n = el.getAttribute('data-n'), x = L.known(n); if (!e) return; fixTyped(f);
    f.n++; f.ai = false; f.old = ''; f.err = f.r && f.r.hard ? FIX_HARD : ''; f.skip = (f.r && f.r.say) || '';
    var r = { name: n, part: el.getAttribute('data-p') || '기타', unit: el.getAttribute('data-u') || 'rep', known: !!x };
    f.p = fixPut(f.p, r, e); f.d = fixPut(f.d, r, e); fixDraw();
  };
  A.fixNum = function (el) {
    var f = ui.fix, e = fixE(f), x = f && f.nums && f.nums[+el.getAttribute('data-i')]; if (!e || !x) return;
    f.n++; f.ai = false; f.err = f.old = ''; f.skipN = f.r ? fixKey(f.r.sets) : '';
    f.p = fixPut(f.p, x, e, f.d.sets); f.d = fixPut(f.d, x, e); fixDraw();
  };
  // 받아쓸 때 엔진에 먼저 알려 줄 말: 화면에 보이는 추천 이름과 이 수업에서 알아낸 말. 지금 말하는 것은 대개 이 가운데 하나다
  function fixWords(f, s) { var e = s && fixE(f); return ((f.r && f.r.names) || []).concat(e ? recNames(s, e, 0.4) : []).map(function (x) { return x.n; }).concat(NG.Mid.words(s)).filter(function (n, i, a) { return a.indexOf(n) === i; }); }
  A.fixMic = async function () {
    var f = ui.fix; if (!f || f.phase === 'stt' || f.opening) return;
    if (f.phase === 'rec') {
      clearTimeout(ui.clipT); f.phase = 'stt'; fixDraw();
      var blob = await Rec.clipStop(), s = fixS(f), t = '';
      if (ui.fix !== f) return;
      f.phase = 'idle';
      if (!blob) f.err = (f.cut ? '녹음이 끊겼습니다.' : '소리가 녹음되지 않았습니다.') + ' 다시 눌러 말해 주세요.';
      else {
        f.phase = 'stt';
        try { t = plainTx(sttRes(await AI.stt(blob, { eng: sttEng(M.member(s && s.memberId)), words: fixWords(f, s) })).text); if (!t) f.err = '받아쓴 글이 없습니다. 조금 더 크게, 폰 가까이에서 말해 주세요.'; }
        catch (x) { f.err = '받아쓰기 실패: ' + ((x && x.message) || x) + ' 아래 칸에 글로 적을 수 있습니다.'; }
        if (ui.fix !== f) return;
        f.phase = 'idle'; if (t) try { fixRead(f, t, true); fixAsk(f); } catch (x) { f.err = FIX_NO; }
      }
      fixDraw(); return;
    }
    fixTyped(f); f.err = f.old = ''; f.cut = false; f.opening = true;   // 마이크를 여는 동안 한 번 더 눌러도 두 번 시작하지 않는다
    try {
      await Rec.clipStart();
      if (ui.fix !== f) { clipEnd(); return; }
      f.phase = 'rec'; clearTimeout(ui.clipT);
      var stop = function (cut) { if (ui.fix === f && f.phase === 'rec') { f.cut = cut; A.fixMic(); } }, at = Date.now(), chk = setInterval(function () {
        if (ui.fix !== f || f.phase !== 'rec') { clearInterval(chk); return; }
        if (Date.now() - at > 1500 && !clipOn()) { clearInterval(chk); stop(true); }   // 수업 마이크를 다시 잡으면 이 녹음도 끊긴다: 그때까지 말한 것을 받아쓴다
      }, 500);
      ui.clipT = setTimeout(function () { stop(false); }, FIX_MAX);
    } catch (x) { f.err = (x && x.message) || '녹음을 시작하지 못했습니다.'; }
    f.opening = false; if (ui.fix === f) fixDraw();
  };
  // 카드를 고친다. 확인을 기다리던 카드는 맞음으로 확인한 것이 된다. 바꾼 것을 알리는 말을 돌려준다
  function fixDo(s, e, d) {
    var was = e.name, need = !!e.need, live = s.status === 'live', sets = d.sets && fixSets(s, e, d), pl = false;
    M.flush();
    if (d.name) M.renameExercise(s.memberId, { from: e.name, name: d.name, part: d.known || (d.part && d.part !== '기타') ? d.part : e.part || d.part, scope: 'one', sid: s.id, eid: e.id });
    if (d.name && d.nu && !d.sets && !L.filledSets(e).length) e.unit = d.nu;
    if (d.sets) {
      touch(s, e); e.unit = d.unit; e.sets = sets; delete e.cut;
    }
    if (need) confirmEntry(e);
    if (live) { M.putSession(s); refreshEntries(s); }
    else { if (d.sets && !s.imp) pl = numPlan(s, e); afterConfirm(s, pl || !!d.name); if (d.sets && !s.imp) tellNum(s, e); }
    return (d.name ? '‘' + was + '’' + L.josa(was, '을', '를') + ' ‘' + d.name + '’' + L.josa(d.name, '으로', '로') : e.name + ' 기록을') + (need ? ' 고치고 맞음으로 확인했습니다.' : ' 고쳤습니다.');
  }
  A.fixSave = function () {
    var f = ui.fix, s, e, d, o, i, was, msg; if (!f || f.phase === 'rec' || f.phase === 'stt') return;
    i = f.n; fixTyped(f); s = fixS(f); e = fixE(f); d = f.d; o = f.gate;
    if (!s || !e) { fixDraw(); return; }
    if (fixStale(f, e)) { fixDraw(); return; }
    if (f.ai && fixPart(f.r)) return;
    if (f.n !== i && f.r && (fixPart(f.r) || f.r.add || (f.r.few && !f.r.name))) { fixAsk(f); fixTick(); toast('적은 말을 다 읽지 못했습니다. 위에 적힌 것을 확인한 뒤 다시 눌러 주세요.', 'warn', 4000); return; }   // 방금 적어 아직 보지 못한 것이다
    if (!fixAny(d)) { toast('바꿀 이름이나 숫자를 말하거나 추천 문구를 눌러 주세요.', 'warn', 4000); return; }
    if (d.no) { A.fixNo(); return; }
    if (f.x) {
      i = ((s.ai2 && s.ai2.suspects) || []).indexOf(f.x);
      if (i < 0) { closeSheet(); redraw('그 사이에 새로 정리한 내용이 들어왔습니다. AI 정리 칸을 확인해 주세요.'); return; }
      was = {}; (s.entries || []).forEach(function (x) { was[x.id] = 1; });
      // 같은 이름의 카드에 기록이 있으면 그 기록을 덮어쓰지 않고 따로 넣는다(창에 이미 있다고 알렸다). 비어 있는 카드면 그 카드에 적는다
      var tw = d.name ? null : sameEntry(s, f.x.name);
      if (tw && !tw.need && (!perf(tw) || bareRow(tw))) e = susPut(s, i); else { susCard(s, i, true); e = s.entries.filter(function (x) { return !was[x.id]; })[0]; }
    } else if (ui.unseen && e.need && !needShown(e)) { closeSheet(); redraw('그 사이에 새로 정리한 내용이 들어왔습니다. 카드를 확인한 뒤 다시 고쳐 주세요.'); return; }
    closeSheet(); msg = fixDo(s, e, d); if (f.x) msg = e.name + ' 운동을 고쳐서 ' + V.dayW(s) + ' 한 운동에 넣었습니다.';
    toast(msg, '', 3500);
    if (o) finalizeNext(s, o);
  };
  // “오늘 한 운동이 아닙니다”, 또는 안 했다고 말한 것
  A.fixNo = function () {
    var f = ui.fix, s = fixS(f), e = fixE(f), o = f && f.gate, i; if (!f || !s || !e) return;
    closeSheet();
    if (f.x) { i = ((s.ai2 && s.ai2.suspects) || []).indexOf(f.x); if (i >= 0) { s.ai2.suspects.splice(i, 1); rejectName(s, f.x.name, f.x.said, f.x.guess); afterConfirm(s); tellLeft(s, f.x.name); } }
    else { var el = { getAttribute: function (k) { return k === 'data-e' ? e.id : null; }, then: function () { if (o && !sheetOpen) finalizeNext(s, o); } }; if (e.need) A.aiNo(el); else A.delEntry(el); }
    if (o && !sheetOpen) finalizeNext(s, o);
  };
  A.fixStop = function () { var f = ui.fix, s = fixS(f), o = f && f.gate; closeSheet(); if (o && s) finalizeNext(s, o); };
  // 카드에 보인 추천 이름을 바로 누른 것: 이름을 고치고 맞음으로 확인한다
  A.fixPick = function (el) {
    var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')), n = el.getAttribute('data-n'), x = L.known(n); if (!e || !e.need) { goneCard(); return; }
    if (ui.unseen && !needShown(e)) { redraw('그 사이에 새로 정리한 내용이 들어왔습니다. 확인한 뒤 다시 눌러 주세요.'); return; }
    toast(fixDo(s, e, { name: n, part: el.getAttribute('data-p') || '기타', nu: (x && x.u) || e.unit, known: !!x }), '', 3500);
  };

  // ---------- 운동 이름 수정 ----------
  function rnParts() {
    return L.PARTS.map(function (p) { return '<button class="chip' + (ui.rn && ui.rn.part === p ? ' on' : '') + '" data-act="rnPart" data-v="' + p + '">' + p + '</button>'; }).join('');
  }
  function rnScope() {
    var sc = ui.rn && ui.rn.scope, n = (ui.rn && ui.rn.cnt) || 0;
    return '<button class="' + (sc === 'one' ? 'on' : '') + '" data-act="rnScope" data-v="one">이 수업만</button><button class="' + (sc !== 'one' ? 'on' : '') + '" data-act="rnScope" data-v="all">지난 기록까지<span class="nm">(수업 ' + n + '개)</span></button>';
  }
  // 이 수업 말고도 바뀌는 것이 있을 때만 알린다
  function rnNote() {
    var r = ui.rn; if (!r) return '';
    return !r.eid ? '이 회원의 모든 수업의 기록과 글이 바뀝니다.' : r.scope !== 'one' && r.cnt ? '이 회원의 다른 수업 ' + r.cnt + '개의 기록과 글도 함께 바뀝니다.' : '';
  }
  // 이름을 고칠 때 고를 이름: 아직 고치지 않았으면 지금 이름과 소리가 비슷한 것, 치기 시작했으면 찾은 것
  function rnList() {
    var r = ui.rn; if (!r) return '';
    var q = r.q == null ? r.from : r.q, k = U.norm(q), s = r.eid ? M.session(r.sid) : null, e = s && entryOf(s, r.eid), l = [];
    if (k === U.norm(r.from) && e) l = recNames(s, e, 0.4).slice(0, 5);
    else if (k) { l = k === U.norm(r.from) ? [] : L.searchExercise(q, '', 5); if (!l.length) l = L.fitNames(q, { n: 5 }).map(function (x) { return x.x; }); }   // "누워서 내회전"처럼 풀어서 적어도 찾는다
    return l.filter(function (x) { return U.norm(x.n) !== k; }).map(function (x) { return '<button class="chip" data-act="rnPick" data-n="' + esc(x.n) + '" data-p="' + esc(x.p) + '">' + esc(x.n) + '</button>'; }).join('');
  }
  I.rnq = function (el) { if (!ui.rn) return; ui.rn.q = el.value; var b = $('rn-list'); if (b) b.innerHTML = rnList(); };
  A.rnPick = function (el) {
    var r = ui.rn, i = $('rn-name'), b = $('rn-parts'), l = $('rn-list'); if (!r || !i) return;
    i.value = r.q = el.getAttribute('data-n'); r.part = el.getAttribute('data-p') || r.part;
    if (b) b.innerHTML = rnParts();
    if (l) l.innerHTML = rnList();
  };
  A.renameEx = function (el) {
    var mid = el.getAttribute('data-mid'), name = '', part = '기타', sid = '', eid = '';
    if (mid) { name = el.getAttribute('data-name') || ''; part = el.getAttribute('data-part') || '기타'; }
    else {
      var s = curSession(), e = s && entryOf(s, el.getAttribute('data-e')); if (!e) { goneCard(); return; }
      mid = s.memberId; name = e.name; part = e.part || '기타'; sid = s.id; eid = e.id;
    }
    if (!M.member(mid) || !name) return;
    ui.rn = { mid: mid, from: name, part: L.PARTS.indexOf(part) >= 0 ? part : '기타', scope: eid ? 'one' : 'all', cnt: eid && has(M, 'renameCount') ? M.renameCount(mid, name, sid) : 0, sid: sid, eid: eid };
    openSheet('rename', '운동 이름 수정', fld('새 이름', '<input type="text" id="rn-name" data-inp="rnq" maxlength="40" autocomplete="off" value="' + esc(name) + '">') +
      '<div class="chips" id="rn-list">' + rnList() + '</div>' +
      '<div class="fld"><span>부위</span><div class="chips" id="rn-parts">' + rnParts() + '</div></div>' +
      (eid ? '<div class="seg" id="rn-scope" role="group" aria-label="바꿀 범위">' + rnScope() + '</div>' : '') +
      '<p class="hint" id="rn-note" aria-live="polite">' + rnNote() + '</p>',
      '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="renameSave">바꾸기</button>');
  };
  A.rnPart = function (el) { if (!ui.rn) return; ui.rn.part = el.getAttribute('data-v'); var b = $('rn-parts'); if (b) b.innerHTML = rnParts(); };
  A.rnScope = function (el) { if (!ui.rn) return; ui.rn.scope = el.getAttribute('data-v') === 'one' ? 'one' : 'all'; var b = $('rn-scope'), n = $('rn-note'); if (b) b.innerHTML = rnScope(); if (n) n.textContent = rnNote(); };
  A.renameSave = function () {
    var r = ui.rn; if (!r) return;
    var nm = val('rn-name').replace(/\s+/g, ' ').slice(0, 40);
    if (!nm) { toast('새 이름을 입력하세요.', 'warn'); return; }
    M.flush();
    var cnt = M.renameExercise(r.mid, { from: r.from, name: nm, part: r.part, scope: r.eid ? r.scope : 'all', sid: r.sid, eid: r.eid });
    ui.rn = null; closeSheet();
    toast(cnt ? '운동 이름을 바꿨습니다(' + cnt + '곳).' : '바꿀 기록이 없습니다.', cnt ? '' : 'warn');
    if (cur.name === 'ex') { go('#/ex/' + encodeURIComponent(r.mid) + '/' + encodeURIComponent(nm)); return; }
    var s = curSession();
    if (!s) render(true);
    else if (s.status === 'live') refreshEntries(s);
    else { afterConfirm(s); refreshPlan(s); }   // 이름은 글과 계획에서도 바뀌었다(M.renameExercise)
  };

  // ---------- 마이크 고르기·시험 ----------
  function micRelease() { try { Rec.onDevices(null); Rec.probeStop(); } catch (e) { } }
  function micRows(list) {
    var pref = S.set.micId || '', html = '', found = !pref;
    html += '<button class="row" data-act="micPick" data-id="" data-label=""><span class="row-main"><span class="row-t">자동</span><span class="row-s">무선 마이크가 있으면 그것, 없으면 폰 마이크</span></span><span class="row-r' + (!pref ? ' live' : '') + '">' + (!pref ? '사용 중' : '') + '</span></button>';
    list.forEach(function (d, i) {
      var on = !!pref && d.id === pref; if (on) found = true;
      html += '<button class="row" data-act="micPick" data-id="' + esc(d.id) + '" data-label="' + esc(d.label || '') + '"><span class="row-main"><span class="row-t">' + esc(d.label || ('마이크 ' + (i + 1))) + '</span></span><span class="row-r' + (on ? ' live' : '') + '">' + (on ? '사용 중' : '') + '</span></button>';
    });
    if (!found) html += '<div class="row static"><span class="row-main"><span class="row-t">' + esc(S.set.micLabel || '이름 없는 마이크') + '</span><span class="row-s">수신기를 꽂으세요. 없으면 폰 마이크로 녹음합니다.</span></span><span class="row-r warn">연결 안 됨</span></div>';
    return html;
  }
  // 지금 들어오는 소리가 맨 위, 그다음 고르기, 시험, 그 결과
  function micBody(list, wait) {
    var lost = Rec.fellBack() ? '고른 마이크를 찾지 못해 폰 마이크로 듣습니다.' : has(Rec, 'missed') && Rec.missed() ? '고른 마이크를 찾지 못해 다른 마이크로 듣습니다.' : '';
    return '<div class="mic-now"><p class="hint">지금 들어오는 마이크</p><p class="mic-n">' + esc(wait || Rec.label() || '없음') + '</p>' + (ui.micErr || lost ? '<p class="hint warn-t">' + esc(ui.micErr || lost) + '</p>' : '') +
      '<span class="lv big" title="들어오는 소리 크기"><i id="mic-lv"></i></span><p class="hint">말하면 막대가 움직여야 합니다. 안 움직이면 송신기 전원, 음소거, 수신기를 확인하세요.</p></div>' +
      '<h3 class="sec-t">수신기를 폰에 꽂고 고르세요</h3><div class="rows">' + micRows(list) + '</div>' +
      (Rec.isOn() ? '<p class="hint">시험 녹음은 수업이 끝난 뒤에 할 수 있습니다.</p>' : '<div class="btn-col"><button class="btn tonal" data-act="micCheck">녹음 품질 점검(8초)</button><button class="btn ghost" data-act="micTest">3초 녹음해서 듣기</button></div>' +
        '<p class="hint">품질 점검은 받아쓰기까지 해 봅니다. 오늘 받아쓰기 1회를 씁니다.</p>') +
      '<div id="mic-out">' + (ui.micOut || '') + '</div>' + (Nat ? '' : V.togRow('micProc', S.set.micProc === true, '폰 소음 제거 쓰기', '폰 마이크로 멀리서 녹음할 때만 켭니다.'));
  }
  async function micList() {
    var list = [];
    try { list = (await Rec.devices()).filter(function (d) { return d.id; }); } catch (e) { }
    if (sheetOpen !== 'mic') return;
    var b = $('sheet-b'); if (b) b.innerHTML = micBody(list);
  }
  A.micSheet = async function () {
    ui.micOut = ''; ui.micErr = '';
    openSheet('mic', '마이크 고르기·시험', micBody([], '마이크를 여는 중입니다.'), '<button class="btn ghost" data-act="sheetClose">닫기</button>', { full: true });
    try { await Rec.probeStart(); } catch (e) { ui.micErr = (e && e.message) || '마이크를 열지 못했습니다.'; }
    if (sheetOpen !== 'mic') { if (!Rec.isOn()) Rec.probeStop(); return; }
    Rec.onDevices(function () { if (sheetOpen === 'mic') micList(); });
    await micList();
  };
  A.micPick = async function (el) {
    S.set.micId = el.getAttribute('data-id') || '';
    S.set.micLabel = S.set.micId ? (el.getAttribute('data-label') || '') : '';
    M.saveSet();
    try { await Rec.setPref(micPref()); } catch (e) { }
    toast(S.set.micId ? '마이크를 골랐습니다: ' + (S.set.micLabel || '이름 없는 마이크') : '자동으로 바꿨습니다. 무선 마이크를 찾으면 그쪽으로 녹음합니다.');
    await micList(); onRecState();
  };
  A.micProc = async function () {
    S.set.micProc = S.set.micProc !== true; M.saveSet();
    try { await Rec.setPref(micPref()); } catch (e) { }
    await micList(); onRecState();
  };
  function micOut(html) { ui.micOut = html; var o = $('mic-out'); if (!o || sheetOpen !== 'mic') return;
    o.innerHTML = html;
    if (html) try { o.scrollIntoView({ block: 'start' }); } catch (e) { }   // 안내와 결과가 화면 아래에 가려져 있지 않게
  }
  function micBlobUrl(blob) {
    if (ui.micUrl) { try { URL.revokeObjectURL(ui.micUrl); } catch (e) { } }
    ui.micUrl = URL.createObjectURL(blob);
    return ui.micUrl;
  }
  // 시험 녹음. 마이크 창이 열어 둔 입력으로 녹음하고, 닫혀 있으면 한 번 열어 다시 해 본다.
  async function micRecord(ms) {
    try { return await Rec.test(ms); }
    catch (e) {
      if (Rec.isOn()) throw e;
      try { await Rec.probeStart(); } catch (e2) { throw e; }
      return await Rec.test(ms);
    }
  }
  // 들어 보기 전에 열어 둔 마이크를 닫는다(아이폰은 마이크가 열려 있으면 재생 소리가 작게 나거나 수화기로 나간다). 다 들으면 다시 연다.
  function micPlayback() {
    try { Rec.probeStop(); } catch (e) { }
    var a = $('mic-au');
    if (a) a.onended = function () { if (sheetOpen === 'mic' && !Rec.isOn()) Rec.probeStart().then(function () { }, function () { }); };
  }
  A.micTest = async function (el) {
    if (Rec.isOn()) { toast('수업 녹음 중에는 시험 녹음을 할 수 없습니다.', 'warn'); return; }
    el.disabled = true; micOut('<p class="hint">3초 동안 평소 목소리로 말해 보세요.</p>');
    try {
      var blob = await micRecord(3000);
      micOut('<p class="hint">녹음된 소리를 들어 보세요. 목소리가 또렷하면 됩니다.</p><audio id="mic-au" controls src="' + micBlobUrl(blob) + '"></audio>');
      micPlayback();
    } catch (e) { micOut('<p class="hint warn-t">' + esc((e && e.message) || '시험 녹음을 하지 못했습니다.') + '</p>'); }
    el.disabled = false;
  };
  A.micStt = async function (el) {
    if (Rec.isOn()) { toast('수업 녹음 중에는 시험 녹음을 할 수 없습니다.', 'warn'); return; }
    if (AI.left('stt') <= 0) { toast(AI.capMsg('stt'), 'warn', 5000); return; }
    el.disabled = true; micOut('<p class="hint">4초 동안 평소 목소리로 말해 보세요. 그다음 받아쓰기 서버로 보냅니다.</p>');
    try {
      var blob = await micRecord(4000);
      micOut('<p class="hint">받아쓰는 중입니다.</p>');
      var t = plainTx(sttRes(await AI.stt(blob, { eng: 'v5' })).text);   // 트레이너의 시험 녹음: 수업에서 실제로 쓰는 엔진으로 본다
      micOut(t ? '<p class="hint">받아쓴 글</p><p class="tx">' + esc(t) + '</p>' : '<p class="hint warn-t">받아쓴 글이 없습니다. 마이크를 입 가까이에 달고 다시 해 보세요.</p>');
    } catch (e) { micOut('<p class="hint warn-t">' + esc((e && e.message) || '받아쓰기 시험을 하지 못했습니다.') + (e && e.busy ? ' 잠시 뒤 다시 해 보세요.' : '') + '</p>'); }
    el.disabled = false;
  };
  // ---- 녹음 품질 점검(8초): 수업 녹음과 같은 방식으로 녹음해서 소리 크기·깨짐·파일 상태·받아쓰기 결과를 한 번에 본다
  var CHECK_SAY = '스쿼트 이십 킬로 열두 개 세 세트, 랫풀다운 삼십 킬로 열 개.';
  var CHECK_ALT = '스쿼트 20킬로 12개 3세트, 랫풀다운 30킬로 10개.';   // 받아쓰기가 숫자로 적어 주는 경우
  function evN(t) { return has(L, 'evNorm') ? L.evNorm(t) : U.norm(t).replace(/[^0-9a-z가-힣]/g, ''); }
  // 읽은 문장의 글자가 받아쓴 글에 순서대로 얼마나 들어 있는지(%)
  function charMatch(want, got) {
    var a = evN(want), b = evN(got); if (!a.length) return 0;
    var prev = [], i, j, row;
    for (j = 0; j <= b.length; j++) prev.push(0);
    for (i = 1; i <= a.length; i++) {
      row = [0];
      for (j = 1; j <= b.length; j++) row.push(a.charAt(i - 1) === b.charAt(j - 1) ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]));
      prev = row;
    }
    return Math.round(prev[b.length] / a.length * 100);
  }
  function dbText(v) { return v == null || !isFinite(v) ? (v === -Infinity ? '소리 없음' : '잴 수 없음') : (Math.round(v * 10) / 10) + ' dB'; }
  function kv2(rows) { return '<div class="kv2">' + rows.map(function (r) { return '<span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b>'; }).join('') + '</div>'; }
  A.micCheck = async function (el) {
    if (Rec.isOn()) { toast('수업 녹음 중에는 점검할 수 없습니다.', 'warn'); return; }
    if (ui.micBusy) return;
    ui.micBusy = true; if (el) el.disabled = true;
    var say = '<p class="hint">8초 동안 수업할 때 목소리로 읽으세요.</p><p class="cmp-say">' + esc(CHECK_SAY) + '</p>';
    micOut(say + '<div class="ai-st run"><i class="spin"></i><span>녹음하는 중입니다.</span></div>');
    try {
      var blob = await micRecord(8000);
      var info = null; try { info = has(Rec, 'testInfo') ? Rec.testInfo() : null; } catch (e1) { info = null; }
      info = info || {};
      micOut(say + '<div class="ai-st run"><i class="spin"></i><span>녹음 파일을 확인하고 받아쓰는 중입니다.</span></div>');
      var chk = null; try { chk = has(Rec, 'check') ? await Rec.check(blob, info.ms || 8000) : null; } catch (e2) { chk = null; }
      chk = chk || {};
      var stt = null, sttErr = '';
      try { stt = sttRes(await AI.stt(blob, { eng: 'v5' })); } catch (e3) { sttErr = ((e3 && e3.message) || '받아쓰기 실패') + (e3 && e3.busy ? ' 잠시 뒤 다시 해 보세요.' : ''); }
      var text = stt ? plainTx(stt.text) : '', match = stt ? Math.max(charMatch(CHECK_SAY, text), charMatch(CHECK_ALT, text)) : null;
      var peak = info.peakDb != null ? info.peakDb : (chk.peakDb != null ? chk.peakDb : null), clip = info.clip != null ? Number(info.clip) * 100 : null;
      var want = (info.ms || 8000) / 1000, got = chk.dur != null ? Number(chk.dur) : null;
      var why = [];
      if (chk.ok === false) why.push(got != null && got < want * 0.5 ? '녹음 파일이 녹음한 시간보다 짧습니다' : '녹음 파일에 소리가 거의 없습니다');
      if (peak != null && peak < -30) why.push('소리가 작습니다(마이크를 입 가까이, 송신기 음량 확인)');
      if (clip != null && clip > 1) why.push('소리가 커서 깨집니다(마이크를 조금 떼기)');
      if (info.raw === false) why.push('폰 처리를 거친 소리입니다(무선 마이크면 “폰 소음 제거 쓰기”를 끄기)');
      if (sttErr) why.push('받아쓰기를 하지 못했습니다');
      else if (!text) why.push('받아쓴 글이 없습니다');
      else if (match != null && match < 70) why.push('받아쓴 글이 읽은 문장과 많이 다릅니다');
      var good = !why.length, rows = [];
      rows.push(['입력', info.label || Rec.label() || '이름 없음(폰 기본 입력)']);
      if (info.raw != null) rows.push(['소리 처리', info.raw ? '소리 그대로' : '폰 처리']);
      rows.push(['최고 크기', dbText(peak)]);
      if (info.rms95Db != null) rows.push(['말소리 크기', dbText(info.rms95Db)]);
      if (clip != null) rows.push(['깨짐', (Math.round(clip * 10) / 10) + '%']);
      rows.push(['녹음 길이', want.toFixed(1) + '초 녹음 · 파일 ' + (got != null ? got.toFixed(1) + '초' : '길이를 잴 수 없음')]);
      rows.push(['받아쓰기 엔진', stt ? (has(V, 'engName') ? V.engName(stt.engine) : stt.engine) || '알 수 없음' : '-']);
      if (match != null) rows.push(['문장과 맞는 글자', match + '%']);
      micOut('<p class="verdict ' + (good ? 'ok' : 'warn') + '">' + (good ? '좋음' : '확인 필요') + '</p>' + (why.length ? '<ul class="tips">' + why.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (sttErr ? '<p class="hint warn-t">' + esc(sttErr) + '</p>' : text ? '<p class="hint">받아쓴 글</p><p class="tx">' + esc(text) + '</p>' : '') +
        '<p class="hint">방금 녹음한 소리</p><audio id="mic-au" controls src="' + micBlobUrl(blob) + '"></audio>' +
        '<div class="folds">' + V.fold('micres', '자세히', '', kv2(rows) + '<p class="hint">읽은 문장</p><p class="tx">' + esc(CHECK_SAY) + '</p>') + '</div>');
      micPlayback();
      S.set.micCheck = { at: Date.now(), ok: good, why: why.join(' · ').slice(0, 200), label: String(info.label || Rec.label() || '').slice(0, 60), raw: info.raw != null ? !!info.raw : null, peakDb: peak != null && isFinite(peak) ? Math.round(peak * 10) / 10 : null,
        rmsDb: info.rms95Db != null && isFinite(info.rms95Db) ? Math.round(info.rms95Db * 10) / 10 : null, clip: clip != null ? Math.round(clip * 10) / 10 : null, dur: got != null ? Math.round(got * 10) / 10 : null, eng: stt ? stt.engine : '', match: match };
      M.saveSet();
    } catch (e) { micOut('<p class="hint warn-t">' + esc((e && e.message) || '점검 녹음을 하지 못했습니다.') + '</p>'); }
    ui.micBusy = false; if (el) el.disabled = false;
  };

  // ---------- 받아쓰기 비교 ----------
  // 선생님이 읽은 녹음 하나를 서버가 부를 수 있는 엔진 모두에 보내 받아쓴 글을 나란히 보인다. 글을 읽었으면 운동 이름과 숫자를 얼마나 맞혔는지도 센다.
  // 녹음은 이 창에만 있고, 남기는 것은 점수뿐이다(S.set.sttCmp, 최근 30번).
  function cmpMax(c) { return c.k === 'free' ? 120000 : c.k === 'quiet' ? 46000 : 90000; }   // 다 차기 1초 앞에 저절로 끝난다
  // 끝까지 읽었다면 아무리 빨라도 이만큼은 걸린다(1초에 열두 글자). 이보다 짧은 녹음은 읽다 만 것으로 보고 보내지 않는다
  function cmpMin(w) { return w.min != null ? w.min : w.t ? L.evNorm(w.t).length / 12 * 1000 : w.k === 'quiet' ? 10000 : 1000; }
  function cmpText(k) { return L.CMP_TEXTS.filter(function (x) { return x.k === k; })[0]; }
  function cmpOn() { var cs = has(AI, 'caps') ? AI.caps() : null; return (cs && cs.stt.cmp) || []; }
  function cmpDraw(part) {
    if (sheetOpen !== 'cmp' || calm('cmp' + (part || ''), function () { cmpDraw(part); })) return;
    var h = V.cmpParts(ui.cmp, cmpOn()), box = $('sheet-b'), out = $('cmp-out'), y = out ? out.getBoundingClientRect().top : 0;
    ['ctl', 'out', 'sum'].forEach(function (k) { var b = $('cmp-' + k); if (b && (!part || part.indexOf(k) >= 0)) b.innerHTML = h[k]; });
    var pl = $('cmp-play'), u = (ui.cmp && ui.cmp.url) || ''; if (pl && pl.getAttribute('data-u') !== u) { pl.setAttribute('data-u', u); pl.innerHTML = h.play; }   // 듣는 중에 다른 엔진의 답이 와도 끊기지 않게, 녹음이 바뀔 때만 다시 그린다
    var ft = document.querySelector('#sheet-root .sheet-f'), ph = ui.cmp && ui.cmp.phase, st = ph === 'rec' ? 'rec' : ph === 'idle' && cmpOn().length ? 'go' : '';
    if (ft && (ft.getAttribute('data-s') || '') !== st) { ft.setAttribute('data-s', st); ft.innerHTML = V.cmpFoot(st); }
    if (box && out && box.scrollTop > 0) box.scrollTop += out.getBoundingClientRect().top - y;   // 위의 녹음 칸이 늘고 줄어도 보던 결과가 제자리에 있게
  }
  function cmpLeave() {
    var c = ui.cmp; ui.cmp = null; clearTimeout(ui.clipT);
    if (c && c.url) { try { URL.revokeObjectURL(c.url); } catch (e) { } }
    connDraw();   // 오늘 쓴 받아쓰기 횟수와, 방금 알게 된 서버의 엔진
  }
  A.cmpSheet = async function () {
    if (M.live()) { toast('진행 중인 수업을 마친 뒤에 비교해 주세요.', 'warn', 4000); return; }
    openSheet('cmp', '받아쓰기 비교', '<div class="gate"><div id="cmp-ctl"></div><div id="cmp-play"></div><div id="cmp-out"></div><div id="cmp-sum"></div></div>', V.cmpFoot(''), { full: true });
    var c = ui.cmp = { k: 'legs', phase: 'wait', err: '', at: 0, res: {}, ids: [] };
    cmpDraw();
    if (has(AI, 'capsLoad')) { try { c.no = !(await AI.capsLoad(true)).now; } catch (e) { c.no = true; } }   // 열 때마다 새로 묻는다: 서버를 막 올렸거나 열쇠를 하나 더 넣었을 때 10분을 기다리지 않게
    if (ui.cmp !== c) return;
    c.phase = 'idle'; cmpDraw();
  };
  A.cmpPick = function (el) {
    var c = ui.cmp; if (!c || c.phase !== 'idle' || c.opening) return;
    c.k = el.getAttribute('data-v'); c.err = ''; cmpDraw(['ctl']);
  };
  A.cmpMic = async function () {
    var c = ui.cmp; if (!c || c.opening || (c.phase !== 'idle' && c.phase !== 'rec')) return;
    if (c.phase === 'rec') return Date.now() - c.at < 500 ? null : cmpStop(c);   // 멈추는 단추가 누른 자리에 나온다: 두 번 톡톡 눌러도 바로 멈추지 않게
    var n = cmpOn().length;
    if (AI.left('stt') < n) { toast('이 폰에서 오늘 쓸 수 있는 받아쓰기 횟수가 ' + n + '회보다 적게 남았습니다. 내일 다시 비교해 주세요.', 'warn', 5000); return; }
    c.err = ''; c.opening = true;
    try {
      await Rec.clipStart({ maxMs: cmpMax(c) });
      if (ui.cmp !== c) { clipEnd(); return; }
      c.phase = 'rec'; c.at = Date.now(); c.mic = Rec.label() || '';
      clearTimeout(ui.clipT); ui.clipT = setTimeout(function () { if (ui.cmp === c && c.phase === 'rec') cmpStop(c); }, cmpMax(c) - 1000);
    } catch (e) { c.err = (e && e.message) || '녹음을 시작하지 못했습니다.'; }
    c.opening = false;
    if (ui.cmp !== c) return;
    cmpDraw(['ctl']);
    if (c.phase === 'rec' && $('sheet-b')) $('sheet-b').scrollTop = 0;   // 읽을 글이 맨 위에 보이게
  };
  // 읽다가 틀렸을 때: 보내지 않고 버린다
  A.cmpDrop = async function () {
    var c = ui.cmp; if (!c || c.phase !== 'rec' || c.opening) return;
    clearTimeout(ui.clipT); c.opening = true; c.phase = 'idle';
    try { await Rec.clipStop(); } catch (e) { }
    c.opening = false; cmpDraw(['ctl']);
  };
  async function cmpStop(c, cut) {   // cut = 마이크가 저절로 멎었다
    if (c.phase !== 'rec') return;
    clearTimeout(ui.clipT);
    var ms = Date.now() - c.at, blob = null, chk = null, w = cmpText(c.k), sec;
    c.phase = 'run'; cmpDraw(['ctl']);
    try { blob = await Rec.clipStop(); } catch (e) { blob = null; }
    if (blob) { try { chk = await Rec.check(blob, ms); } catch (e) { chk = null; } }
    if (ui.cmp !== c) return;
    // 사파리 계열은 마이크가 멎으면 그때까지의 소리도 주지 않는다(blob 이 비어 있다)
    if (cut && !blob) { c.phase = 'idle'; c.err = '녹음이 중간에 끊겨 보내지 않았습니다. 마이크를 확인하고 ' + (w.t ? '처음부터 다시 읽어 주세요.' : '다시 녹음해 주세요.'); cmpDraw(['ctl']); return; }
    if (!blob || (chk && chk.ok === false && c.k !== 'quiet')) { c.phase = 'idle'; c.err = (blob ? chk.why : '소리가 녹음되지 않았습니다') + '. 마이크를 확인하고 다시 읽어 주세요.'; cmpDraw(['ctl']); return; }
    if (cut && w.t) { c.phase = 'idle'; c.err = '녹음이 중간에 끊겨 보내지 않았습니다. 마이크를 확인하고 처음부터 다시 읽어 주세요.'; cmpDraw(['ctl']); return; }   // 읽다 만 글을 끝까지 읽은 것처럼 채점하지 않는다
    sec = (chk && chk.dur) || ms / 1000;   // 마이크가 도중에 끊겼으면 흐른 시간보다 짧다
    if (sec * 1000 < cmpMin(w)) { c.phase = 'idle'; c.err = '녹음이 ' + Math.max(1, Math.round(sec)) + '초뿐이라 보내지 않았습니다. ' + (w.t ? '글을 끝까지 읽어 주세요.' : '조금 더 길게 녹음해 주세요.'); cmpDraw(['ctl']); return; }
    if (c.url) { try { URL.revokeObjectURL(c.url); } catch (e) { } }
    c.blob = blob; c.url = URL.createObjectURL(blob); c.sec = Math.round(sec); c.ran = c.k; c.saved = null; c.skip = false; c.res = {}; c.ids = cmpOn();
    c.ids.forEach(function (id) { c.res[id] = { st: 'run' }; });
    cmpDraw(['ctl', 'out']);
    try { $('cmp-play').scrollIntoView({ block: 'start' }); } catch (e) { }
    await Promise.all(c.ids.map(function (id) { return cmpSend(c, id); }));
  }
  // 폰의 녹음 형식을 받지 않는 엔진에는 같은 녹음을 WAV 로 바꿔 보낸다(한 번 바꾼 것을 함께 쓴다)
  function cmpWav(c) { if (c.wavOf !== c.blob) { c.wavOf = c.blob; c.wav = Rec.wav(c.blob); c.wav.catch(function () { }); } return c.wav; }
  async function cmpSend(c, id) {
    var blob = c.blob, r, w = cmpText(c.ran), e0 = L.STT_ENG.filter(function (x) { return x.id === id; })[0], wav = !!(e0 && e0.wav), o;
    c.res[id] = { st: 'run' };
    try {
      try { o = await AI.sttCmp(wav ? await cmpWav(c) : blob, id); }
      catch (x) { if (wav || !x || !x.bad) throw x; wav = true; o = await AI.sttCmp(await cmpWav(c), id); }
      var t = plainTx(o.text);
      if (o.rd) c.rd = S.set.groqRd = o.rd;   // Groq 가 알려 준 하루 요청 한도: 어느 요금제인지 화면에 말한다
      r = { st: 'ok', t: t, ms: o.ms, usd: o.usd, eng: o.engine, wav: wav, sc: w.t ? L.cmpScore(w.t, t) : null };
    } catch (e) { r = { st: 'err', msg: e && e.budget ? '이 폰에서 오늘 쓸 수 있는 받아쓰기 횟수를 다 썼습니다. 내일 다시 비교해 주세요.' : (e && e.message) || '받아쓰지 못했습니다.' }; }
    if (c.blob !== blob) return;
    c.res[id] = r;
    cmpKeep(c);
    if (ui.cmp === c) { if (!c.ids.some(function (x) { return c.res[x].st === 'run'; })) c.phase = 'idle'; cmpDraw(); }
  }
  // 점수를 남긴다(글과 소리는 남기지 않는다). 한 번 읽은 것은 한 줄이고, 다시 받아쓴 엔진은 그 줄에 더한다
  function cmpKeep(c) {
    var r = {}, l;
    c.ids.forEach(function (id) { var x = c.res[id], s = x.sc; if (s) r[id] = [s.hit, s.total, s.extra.length, s.acc, x.ms]; else if (c.ran === 'quiet' && x.st === 'ok') r[id] = [x.t.length]; });
    if (c.skip || !Object.keys(r).length) return;
    l = V.cmpRuns().filter(function (x) { return x.at !== c.saved; });
    if (!c.saved) c.saved = Date.now();
    S.set.sttCmp = l.concat([{ at: c.saved, k: c.ran, mic: c.mic, r: r }]).slice(-30);
    M.saveSet();
  }
  A.cmpAgain = function (el) {
    var c = ui.cmp, v = el.getAttribute('data-v'), ids = c && c.phase === 'idle' && c.blob ? c.ids.filter(function (id) { return c.res[id].st === 'err' && (!v || id === v); }) : [];   // v 가 비었으면 답하지 못한 엔진 모두
    if (!ids.length) return;
    c.phase = 'run'; ids.forEach(function (id) { c.res[id] = { st: 'run' }; }); cmpDraw(['ctl', 'out']);
    return Promise.all(ids.map(function (id) { return cmpSend(c, id); }));
  };
  // 글을 잘못 읽었을 때: 방금 녹음을 모은 점수에서 뺀다
  A.cmpSkip = function () {
    var c = ui.cmp; if (!c || c.phase !== 'idle' || !c.saved) return;
    S.set.sttCmp = V.cmpRuns().filter(function (x) { return x.at !== c.saved; }); c.saved = null; c.skip = true; M.saveSet(); cmpDraw(['out', 'sum']);
  };
  A.cmpCopy = async function () {
    var t = V.cmpCopy(ui.cmp);
    try { await navigator.clipboard.writeText(t); toast('결과를 복사했습니다.'); }
    catch (e) { var b = $('cmp-copy'); if (b) { b.innerHTML = '<textarea readonly rows="8" id="cmp-copy-t">' + esc(t) + '</textarea>'; $('cmp-copy-t').select(); } toast('저절로 복사하지 못했습니다. 아래 글을 길게 눌러 복사하세요.', 'warn', 4000); }
  };
  A.cmpClear = function () {
    var c = ui.cmp; if (!c) return;
    if (c.clr) { S.set.sttCmp = []; c.saved = null; M.saveSet(); }
    c.clr = !c.clr; cmpDraw(['sum']);
  };

  // ---------- 지난 기록 합치기 ----------
  function noLive() { if (M.live()) { toast('진행 중인 수업을 먼저 종료하세요.', 'warn'); return false; } return true; }
  function mergeLines(res, history) {
    var t = res.stat, a = [], w = [];
    a.push('회원: 새로 추가 ' + t.mAdd + '명' + (t.mSame ? ', 이미 있는 회원 ' + t.mSame + '명' : ''));
    if (history) a.push('지난 수업: 새로 ' + t.sAdd + '건' + (t.sUpd ? ', 다시 들여와 바꿈 ' + t.sUpd + '건' : ''));
    else a.push('수업: 새로 ' + t.sAdd + '건' + (t.sUpd ? ', 파일 쪽이 최신이라 바꿈 ' + t.sUpd + '건' : '') + (t.sKeep ? ', 이 기기 쪽이 최신이라 그대로 ' + t.sKeep + '건' : ''));
    if (t.tAdd) a.push('받아쓴 글: 이 기기에 없던 ' + t.tAdd + '구간 더함');
    if (t.iAdd) a.push('인바디: 새로 ' + t.iAdd + '건');
    if (t.lAdd || t.lDel) a.push('횟수 기록: 새로 ' + t.lAdd + '건' + (t.lDel ? ', 되돌림 ' + t.lDel + '건' : ''));
    if (a.length < 3 && !t.mAdd && !t.sAdd && !t.sUpd && res.put.sessions.length) a.push('수업 확인과 녹음 표시: ' + res.put.sessions.length + '건 맞춤');   // 위의 줄이 모두 0 인데 까닭 없이 합치기만 보이지 않게
    if (history && res.put.members.length) w.push('같은 이름이 없어 새 회원으로 추가: ' + res.put.members.slice(0, 8).map(function (m) { return m.name; }).join(', ') + (res.put.members.length > 8 ? ' 외 ' + (res.put.members.length - 8) + '명' : '') + '. 이름만 다르면 취소하고 표의 이름을 고치세요.');
    if (t.mDup) w.push('이름이 같은 다른 회원 ' + t.mDup + '명은 따로 추가됩니다.');
    if (t.amb.length) w.push('같은 이름의 회원이 여럿이라 어느 회원인지 정하지 못해 들여오지 않는 이름: ' + t.amb.slice(0, 5).join(', ') + (t.amb.length > 5 ? ' 외 ' + (t.amb.length - 5) + '명' : '') + '.');
    var fx = Object.keys(t.fixed || {}).map(function (id) { return (M.member(id) || res.put.members.filter(function (m) { return m.id === id; })[0] || {}).name; }).filter(Boolean);
    if (fx.length) w.push('횟수를 고쳐 적은 회원(' + fx.slice(0, 5).join(', ') + (fx.length > 5 ? ' 외 ' + (fx.length - 5) + '명' : '') + ')은 고친 수를 그대로 둡니다. 맞지 않으면 “횟수 고치기”에서 다시 적으세요.');
    if (t.sLive) w.push('진행 중이던 수업 ' + t.sLive + '건은 들여오지 않습니다.');
    if (t.sLost) w.push('회원을 정하지 못한 수업 ' + t.sLost + '건은 들여오지 않습니다.');
    return '<div class="kv">' + a.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' + w.map(function (x) { return '<p class="hint warn-t">' + esc(x) + '</p>'; }).join('');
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
      mergeShow(dump);
    });
  }
  // 합치기 전에 무엇이 더해지는지 보인다
  function mergeShow(dump) {
    if (!noLive()) return;
    M.flush();
    var hist = dump.kind === 'migrate', opt = hist ? { history: true } : {}, res = L.mergeDump(M.current(), dump.data, opt);
    var body = '<p class="sub">' + (hist ? '지난 기록으로 들여옵니다. 확인과 차감은 하지 않습니다.' : '이 폰의 자료는 지우지 않고 더합니다. 같은 수업은 나중에 고친 쪽을 남깁니다.') + '</p>' + mergeLines(res, hist);
    if (mergeEmpty(res)) { openSheet('merge', '백업 파일 합치기', '<p class="verdict">더할 것이 없습니다.</p>' + mergeLines(res, hist)); return; }
    ui.mergeIn = { data: dump.data, opt: opt };
    openSheet('merge', '백업 파일 합치기', body, '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="mergeGo">합치기</button>');
  }
  // 자료를 통째로 바꾸거나 합치기 전에: 켜 둔 동안 폰이 저장소를 지웠으면 먼저 다시 채우고, 사본 만들기를 멈춘다
  async function kpHold() { if (kp) { await kp.watch(); await kp.hold(); } }
  // 이 폰이 그 수업에 대해 아는 것(L.fromFile): 여기서 녹음했는지, 글이 되지 않은 구간의 수, 올리지 못한 사진, 이미 올렸거나 잃은 사진, 자동 확인을 기다리는지. 파일의 수업에 남아 있어도 이 폰의 것은 다른 폰의 것이 아니다
  async function hereNow() {
    var ph = has(NG.Media, 'pendingKeys') ? await NG.Media.pendingKeys() : null, md = {};
    S.sessions.forEach(function (s) { L.boxes(s).forEach(function (e) { e.media.forEach(function (x) { if (x && x.k && (x.up || x.bad)) md[x.k] = { up: x.up, bad: x.bad }; }); }); });
    return function (id) { var h = M.session(id); return { own: !!h && !h.far, seg: NG.pendingOf(id), ph: ph || [], md: md, wait: !!h && !!h.autoWait, un: (h && h.unAt) || 0 }; };
  }
  // 파일의 수업이 들어왔다: 이 폰의 수업에서 하다 만 정리를 잇고(L.fromFile 이 다른 폰의 것은 멈춰 두었다), 올라갔는지 모르는 사진은 서버에 묻는다
  function fileIn(t) { toast(t); render(false); recoverAi(); lookMedia().catch(function () { }); }
  // 파일의 것을 다 적을 때까지 인바디 맞추기를 멈춘다. 그동안 미룬 것은 끝난 뒤에 한다
  async function ibStill(f) { if (!NG.IB) return f(); NG.IB.pause(true); try { return await f(); } finally { NG.IB.pause(false); setTimeout(ibLater, 50); } }
  async function mergeIn(res) {   // res = 합칠 것, 또는 그것을 만드는 일
    var ok = await ibStill(async function () { if (typeof res === 'function') res = await res(); await kpHold(); var seen = NG.Cnt.watch(), ok = await M.applyMerge(res); if (ok) seen(); if (kp && !(await kp.free(ok))) location.reload(); return ok; });
    if (ok && NG.IB && ibDid(NG.IB.again())) ibT = setTimeout(ibTell, 1000);   // 두 폰에 저마다 인바디로 등록돼 있던 같은 사람을 하나로 모은다
    return ok;
  }
  function notMerged() { toast('저장하지 못해 합치지 않았습니다. 이 기기의 자료는 그대로입니다.', 'warn', 5000); }
  A.mergeGo = async function () {
    var r = ui.mergeIn, ok; ui.mergeIn = null; closeSheet();
    if (!r || !noLive()) return;
    ok = await mergeIn(async function () { var here = await hereNow(); M.flush(); return L.mergeDump(M.current(), r.data, Object.assign({ here: here }, r.opt)); });   // 창을 읽는 사이에 이 폰의 수업에 글이 더 들어왔을 수 있다: 지금 것과 다시 견준다
    if (ok) fileIn('합쳤습니다.'); else notMerged();
  };
  A.tableSheet = function () {
    if (!noLive()) return;
    ui.tbl = null;
    openSheet('table', '표로 지난 기록 가져오기',
      '<p class="sub">스프레드시트 표를 붙여 넣거나 CSV 파일을 고르세요.</p>' +
      '<div class="folds tbl-how">' + V.fold('tblhow', '표는 이렇게 적습니다', '', '<ul class="tips"><li>첫 줄은 칸 이름입니다: 회원, 날짜, 운동, 무게, 횟수, 세트, 메모, 부위.</li><li>날짜와 운동은 꼭 필요합니다.</li><li>무게와 횟수는 60/70/80처럼 적어도 됩니다.</li><li>빈 회원·날짜 칸은 윗줄 값을 씁니다.</li></ul>') + '</div>' +
      fld('표 붙여 넣기', '<textarea id="tbl-text" rows="6" placeholder="날짜, 운동, 무게, 횟수, 세트"></textarea>') +
      '<input type="file" id="tbl-file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden><button class="btn tonal wide" data-act="tblFile">CSV 파일 고르기</button>' +
      fld('회원 이름 (표에 없을 때)', '<input type="text" id="tbl-member" maxlength="30" autocomplete="off" placeholder="앱에 있는 이름 그대로">') +
      '<div id="tbl-out"></div>',
      '<button class="btn ghost" data-act="sheetClose">닫기</button><button class="btn primary" data-act="tblRead">읽어 보기</button>', { full: true });
  };
  A.tblFile = function () { var f = $('tbl-file'); if (f) { f.value = ''; f.click(); } };
  function tblFileRead(el) {
    var file = el.files && el.files[0]; if (!file) return;
    readText(file, function (txt) { var t = $('tbl-text'); if (!t) return; t.value = txt; fitArea(t); A.tblRead(); });
  }
  // 읽은 결과를 보이고 거기로 굴린다. 들여올 것이 있으면 그 단추가 지금 누를 것이다
  A.tblRead = function () {
    var t = $('tbl-text'), out = $('tbl-out'); if (!t || !out) return;
    ui.tbl = null; out.innerHTML = tblOut(t);
    var b = document.querySelector('.sheet-f [data-act="tblRead"]'); if (b) b.className = 'btn ' + (ui.tbl ? 'tonal' : 'primary');
    try { out.scrollIntoView({ block: 'start' }); } catch (e) { }
  };
  function tblOut(t) {
    var now = Date.now(), p = L.parseTable(t.value, now);
    if (!p.lines && !p.miss.length) return '<p class="hint warn-t">읽을 줄이 없습니다. 첫 줄(칸 이름)과 기록 줄을 함께 붙여 넣으세요.</p>';
    if (p.miss.length) return '<p class="hint warn-t">' + esc(p.miss.join(', ')) + ' 칸을 찾지 못했습니다. 첫 줄에 칸 이름(예: 날짜, 운동)이 있어야 합니다.</p>';
    var dump = L.tableToDump(p.rows, val('tbl-member'), now);
    var res = L.mergeDump(M.current(), dump.data, { history: true });
    var html = '<div class="kv"><p>' + esc('읽은 줄: ' + p.rows.length + '줄 (전체 ' + p.lines + '줄)') + '</p></div>';
    if (dump.skipped) html += '<p class="hint warn-t">' + esc('회원 이름이 없어 뺀 줄: ' + dump.skipped + '줄. 위 칸에 회원 이름을 넣으면 그 회원 기록으로 들여옵니다.') + '</p>';
    if (p.bad.length) html += '<p class="hint warn-t">' + esc('읽지 못한 줄 ' + p.bad.length + '줄') + '<br>' + p.bad.slice(0, 8).map(function (b) { return esc(b.n + '번째 줄: ' + b.why + ' (' + b.text + ')'); }).join('<br>') + (p.bad.length > 8 ? '<br>' + esc('외 ' + (p.bad.length - 8) + '줄') : '') + '</p>';
    html += mergeLines(res, true);
    if (res.put.sessions.length) {
      ui.tbl = res;
      html += '<p class="hint">지난 기록으로만 들어갑니다. 확인과 차감은 하지 않습니다.</p><div class="btn-row"><button class="btn primary" data-act="tblGo">지난 수업 ' + res.put.sessions.length + '건 들여오기</button></div>';
    } else html += '<p class="hint">들여올 수업이 없습니다.</p>';
    return html;
  }
  A.tblGo = async function () {
    var res = ui.tbl; ui.tbl = null; closeSheet();
    if (!res || !noLive()) return;
    if (!(await mergeIn(res))) { notMerged(); return; }
    toast('지난 수업 ' + res.put.sessions.length + '건을 들여왔습니다. ‘옮긴 기록’으로 표시됩니다.', '', 4500); render(false);
  };

  // ---------- 녹음 끊김 알림 켜기·끄기 ----------
  // 켜기는 누른 그 자리에서 바로 폰에 허용을 물어야 하므로 앞에 기다리는 일을 두지 않는다
  function alSay(r) { if (r && r.msg) toast(r.msg, r.ok ? '' : 'warn', r.ok ? 3500 : 6000); }
  A.alertOn = function () { return NG.Alert.on().then(alSay); };
  A.alertOff = function () { return NG.Alert.off().then(function () { toast('녹음 끊김 알림을 껐습니다.'); }); };
  A.alertTest = function () { return NG.Alert.test().then(alSay); };
  A.alertLater = function () { NG.Alert.later(); };
  // 대표 계정의 요청 알림(횟수 승인 요청, 받아쓰기·AI 잔액)
  A.ownOn = function () { return NG.Alert.ownOn().then(alSay); };
  A.ownOff = function () { return NG.Alert.ownOff().then(function () { toast('요청 알림을 껐습니다.'); }); };
  A.ownTest = function () { return NG.Alert.ownTest().then(alSay); };
  A.ownLater = function () { NG.Alert.ownLater(); };

  // ---------- 기록·설정 ----------
  A.logf = function (el) { ui.logf = el.getAttribute('data-v'); ui.logn = 0; render(false); };
  A.logGo = function (el) { ui.logf = el.getAttribute('data-v'); ui.logn = 0; };   // 오늘 화면에서 기록 화면으로: 누른 줄이 말한 것만 보이게 하고, 가는 일은 그 링크가 한다
  A.logMore = function () { ui.logn = (ui.logn || 200) + 200; render(true); };
  I.set = function (el) {
    var k = el.getAttribute('data-k');
    S.set[k] = el.value.trim();
    M.saveSet();
  };
  A.newsOk = function () { S.set.news = V.newsVer(); S.set.newsApp = V.newsAppVer(); M.saveSet(); render(true); };
  A.setToggle = function (el) { var k = el.getAttribute('data-k'); S.set[k] = S.set[k] === false; M.saveSet(); render(true); };
  A.segSec = function (el) { S.set.segSec = Math.max(180, +el.getAttribute('data-v') || 180); M.saveSet(); render(true); };
  A.connCheck = async function () {
    if (ui.conn.busy) return;
    ui.conn = { stt: null, ai: null, stt2: null, ai2: null, busy: true }; connDraw();
    var stt = null, ai = null, stt2 = null, ai2 = null;
    try { stt = await AI.checkStt(); } catch (e) { stt = { ok: false, msg: (e && e.message) || '확인하지 못했습니다.' }; }
    try { ai = await AI.checkAi(); } catch (e) { ai = { ok: false, msg: (e && e.message) || '확인하지 못했습니다.' }; }
    // 저장 서버가 새 받아쓰기 엔진·새 AI 모델을 받는 판인지(서버를 올리기 전이면 기존 방식으로 동작한다)
    try { if (has(AI, 'capsLoad')) { var c = await AI.capsLoad(true); stt2 = c.now ? c.stt : { no: Date.now() }; } } catch (e) { stt2 = null; }   // no = 이번에는 답을 듣지 못한 때
    try { if (has(AI, 'checkAi2')) ai2 = await AI.checkAi2(); } catch (e) { ai2 = { ok: false, msg: (e && e.message) || '확인하지 못했습니다.' }; }
    ui.conn = { stt: stt, ai: ai, stt2: stt2, ai2: ai2, busy: false };
    connDraw(); al('draw');   // 녹음 끊김 알림도 서버를 새로 올린 뒤에야 켤 수 있다: 그 카드까지 새로 들은 답으로
  };
  // AI 정리 모델 고르기(opus 가장 정확 · sonnet 빠르고 저렴). 저장 서버가 허용하지 않는 모델은 고르지 않는다(칸도 눌리지 않게 그려진다).
  A.aiModel = function (el) {
    var k = el.getAttribute('data-v') === 'sonnet' ? 'sonnet' : 'opus';
    if (has(AI, 'modelOk') && !AI.modelOk(k)) { connDraw(); return; }   // 화면이 옛 목록으로 그려져 있었으면 지금 값으로 다시 그린다
    // 서버가 정해 줘서 켜져 있던 칸(골라 둔 모델과 다르다)을 누른 것은 새로 고른 것이 아니다: 골라 둔 값을 덮지 않아야 서버가 풀었을 때 그 모델로 돌아온다
    if (el.getAttribute('aria-pressed') === 'true' && has(AI, 'modelKey') && AI.modelKey() !== k) { connDraw(); return; }
    if (has(AI, 'setModelKey')) AI.setModelKey(k);
    if (ui.conn) ui.conn.ai2 = null;
    connDraw();
  };
  A.exportData = async function () {
    M.flush();
    var dump = await DB.exportAll();
    // 그사이 폰이 저장소를 지웠으면 거기서 읽은 것은 비어 있다. 이 창에는 있으니 빠진 줄을 채워 내보낸다
    ['members', 'sessions', 'inbody', 'ledger'].forEach(function (n) { var in_ = {}; dump.data[n].forEach(function (r) { in_[r.id] = 1; }); S[n].forEach(function (r) { if (!in_[r.id]) dump.data[n].push(r); }); });
    if (!dump.data.kv.some(function (r) { return r.key === 'settings'; })) dump.data.kv.push({ key: 'settings', val: S.set });
    var blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
    var name = 'pt-수업일지-백업-' + U.ymd(Date.now()) + '.json';
    if (Nat) {   // 웹 뷰는 파일을 내려받지 못한다: 폰의 저장 창에 넘긴다
      var put = null; try { put = await Nat.save(name, blob); } catch (e) { }
      if (put !== false) toast(put ? '백업 파일을 저장했습니다. 서명과 회원 자료가 들어 있으니 안전한 곳에 보관하세요.' : '백업 파일을 저장하지 못했습니다. 다시 시도하세요.', put ? '' : 'warn', 5000);
      return;
    }
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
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
      var ms = Array.isArray(dump.data.members) ? dump.data.members.filter(Boolean) : [], n = ms.length, k = (dump.data.sessions || []).length;
      var mine = S.members.filter(function (m) { return !m.sample; }), only = mine.filter(function (m) { return !ms.some(function (r) { return r.id === m.id; }); }).length;
      var back = mine.length ? ms.filter(function (r) { return !r.sample && !M.member(r.id); }).length : 0;
      var gone = L.lostBy(S.sessions.filter(function (s) { return !(M.member(s.memberId) || {}).sample; }), dump.data.sessions);
      // 가져오기로 회원이 사라지게 하는 것은 대표 계정에서만 된다. 인바디로 등록만 된 사람은 세지 않는다: 새 폰에서 백업을 가져오기 전에 저절로 들어와 있을 수 있고, 가져온 뒤에 다시 들어온다
      var dirs = M.dirs(), cut = NG.Auth.isAdmin() ? 0 : mine.filter(function (m) { return dirs[m.id] !== 'ib' && !ms.some(function (r) { return r.id === m.id; }); }).length;
      if (cut) {
        ui.impIn = dump;
        openSheet('impno', '백업 가져오기', '<p class="no-undo">이 기기에만 있는 회원 ' + cut + '명이 사라지게 되어 가져오지 않습니다.</p><p class="sub">회원을 그대로 두려면 합치기를 누르세요.</p>',
          '<button class="btn ghost" data-act="sheetClose">취소</button><button class="btn primary" data-act="impMerge">합치기</button>');
        return;
      }
      // 사라지는 것을 먼저, 한 줄에 하나씩
      confirmSheet('백업 가져오기', [only ? '!이 기기에만 있는 회원 ' + only + '명은 사라집니다.' : '', gone ? '!이 기기에만 있거나 파일을 만든 뒤에 바뀐 수업 ' + gone + '건은 받아쓴 글과 수업 확인까지 사라지고 되살릴 수 없습니다.\n남기려면 취소하고 “백업 파일 합치기”를 누르세요.' : '',
        '지금 이 기기의 자료를 모두 지우고 백업 파일(회원 ' + n + '명, 수업 ' + k + '건' + (Date.parse(dump.at) ? ', ' + U.ymd(dump.at) + ' 저장' : '') + ')의 자료로 바꿉니다.',
        back ? '이 기기에 없는 회원 ' + back + '명이 들어옵니다. 파일을 만든 뒤에 지운 회원이면 ' + (NG.Auth.isAdmin() ? '다시 지워 주세요.' : '대표님에게 알려 주세요.') : ''], '가져오기', function () { return ibStill(async function () {
        M.flush(); await kpHold();
        M.carryOver(ms, Date.parse(dump.at) || 0);
        // 파일의 수업에 든 사진이 이 폰에서 아직 올라가기를 기다리면 지우지 않는다: 그 사진은 여기에만 있다
        var here = await hereNow(), ph = {};
        (Array.isArray(dump.data.sessions) ? dump.data.sessions : []).forEach(function (s) { if (!s) return; L.fromFile(s, here(s.id)); NG.Live.mediaKeys(s).forEach(function (k) { ph['mq:' + k] = 1; }); });
        var seen = NG.Cnt.watch(), had = M.lately(S.sessions), jobs = S.sessions.filter(function (s) { return s.job; });
        try { await DB.importAll(dump, function (k) { return !!ph[k]; }); }
        catch (e) { if (kp) kp.free(); toast('저장하지 못해 가져오지 않았습니다. 이 기기의 자료는 그대로입니다.', 'warn', 5000); return; }
        try { await M.load(); } catch (e) { location.reload(); return; }   // 가져온 자료를 읽지 못했다: 이 창의 옛 자료가 덮어쓰지 않게 앱을 다시 연다
        seen(); NG.Look.drop(had.filter(function (id) { return !M.session(id); })); jobs.filter(function (s) { return !M.session(s.id); }).forEach(M.dropJob);   // 파일에 없어 사라진 수업의 확인 기록과 맡겨 둔 정리도 서버에서 지운다
        if (kp && !(await kp.free(true))) { location.reload(); return; }
        if (Nat) { natMic(); Nat.sweep(); }
        if (NG.IB) await NG.IB.moved();
        fileIn('백업을 가져왔습니다.');
      }); }, true);
    };
    rd.readAsText(file);
  }
  A.impMerge = function () { var d = ui.impIn; ui.impIn = null; closeSheet(); if (d) mergeShow(d); };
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
  // 누르면 그 줄이 사라지고 다음 줄이 같은 자리로 올라오는 버튼: 두 번 톡톡 누르면 다음 줄까지 처리되므로 두 번째 누름은 무시한다
  var ONCE = { aiOk: 1, aiNo: 1, susAdd: 1, susDrop: 1, voiceDel: 1, pdel: 1, cueDel: 1, delMemo: 1, finOkAll: 1, finDrop: 1, finSusAdd: 1, sayUse: 1, sayKeep: 1, againUse: 1, againKeep: 1, finSayUse: 1, finSayKeep: 1, finAgainUse: 1, finAgainKeep: 1, finHandOk: 1, finHandDrop: 1, fixPick: 1, fixName: 1, fixNum: 1 }, tap = null;
  // 누르면 창이 뜨거나 아래 단추가 바뀌는 버튼을 두 번 톡톡 누르면, 두 번째 누름이 그 자리에 새로 나타난 다른 버튼(확인 없이 확정·보내기)에 떨어진다.
  // 바로 앞 누름과 같은 자리에서 0.45초 안에 다른 버튼이 눌리면 무시한다. 시각은 처리한 때가 아니라 손가락이 닿은 때(timeStamp)로 잰다.
  var lastTap = null;
  function strayTap(an, ev) {
    if (!(ev.detail > 0)) return false;   // 자판이나 화면 읽기로 누른 것
    var at = ev.timeStamp || Date.now(), p = lastTap;
    var stray = !!p && p.a !== an && Math.abs(at - p.at) < 450 && Math.abs(ev.clientX - p.x) <= 24 && Math.abs(ev.clientY - p.y) <= 24;
    lastTap = { a: stray ? p.a : an, at: at, x: ev.clientX, y: ev.clientY, w: !!ev.target.closest('#sheet-root') };
    return stray;
  }
  // 창이 저절로 닫히거나 바뀌면(10초를 다 찍은 카메라, 시간이 다 된 안내) 그 창을 누르려던 손가락이 뒤에 있던 “수업 종료”에 떨어진다: 손을 댄 뒤에 창이 바뀌었거나, 저절로 바뀐 지 0.7초가 안 되었으면 무시한다
  function strayWin(ev) { return ev.detail > 0 && ((downN >= 0 && downN !== winN) || Date.now() - selfAt < 700); }
  // 저장하면 닫히는 창의 단추를 두 번 톡톡 누르면, 두 번째 누름이 창 뒤에 있던 줄에 떨어져 다른 화면으로 넘어간다
  function strayLink(ev) {
    var p = lastTap, at = ev.timeStamp || Date.now();
    return ev.detail > 0 && !!p && p.w && at - p.at < 450 && Math.abs(ev.clientX - p.x) <= 24 && Math.abs(ev.clientY - p.y) <= 24 && !!(ev.target && ev.target.closest && ev.target.closest('a[href]'));
  }
  document.addEventListener('pointerdown', pressOn, true); document.addEventListener('pointerup', pressUp, true); document.addEventListener('pointercancel', pressOff, true); document.addEventListener('click', pressOff, true);
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null, late = strayWin(ev); downN = -1;
    if (!el && (strayLink(ev) || (late && ev.target && ev.target.closest && ev.target.closest('a[href]')))) { ev.preventDefault(); return; }
    if (!el || el.disabled) return;
    var an = el.getAttribute('data-act'), f = A[an]; if (!f) return;
    if (strayTap(an, ev) || (late && an !== 'camOpen')) { ev.preventDefault(); return; }   // camOpen: 한 장 찍고 바로 또 찍는 것은 받는다(잘못 눌러도 카메라가 열릴 뿐이다)
    selfAt = 0;
    if (an !== 'finalize') numEnd(document.activeElement);   // 확정은 바뀐 숫자를 먼저 보여 준다(A.finalize)
    if (ui.sumE) { if (has(V, 'needSumTick')) V.needSumTick(ui.sumE); ui.sumE = null; }   // 방금 적은 숫자가 요약 줄에도 보인 뒤에 누른 일을 한다: “모두 맞음”은 요약 줄과 견준다
    ownNow();
    if (moved(el)) { ev.preventDefault(); redraw('그 사이에 새로 정리한 내용이 들어왔습니다. 확인한 뒤 다시 눌러 주세요.'); return; }
    ui.inpAt = Date.now();
    if (el.tagName !== 'A') ev.preventDefault();
    if (ONCE[an] && ev.detail > 0) {
      var now = Date.now(), dbl = tap && ONCE[tap.a] && now - tap.at < 300 && Math.abs(ev.clientX - tap.x) < 12 && Math.abs(ev.clientY - tap.y) < 12;
      tap = { a: an, at: now, x: ev.clientX, y: ev.clientY };
      if (dbl) return;
    }
    try { var p = f(el, ev); if (p && p.catch) p.catch(fail); } catch (e) { fail(e); }
  });
  var perT = null;
  function onInp(ev) {
    var el = ev.target; if (!el || !el.getAttribute) return;
    if (el.tagName === 'TEXTAREA' && ev.type === 'input') fitArea(el);
    ui.inpAt = Date.now();
    var k = el.getAttribute('data-inp');
    // 검색 칸: 칸에서 손을 떼면(blur) 값이 그대로여도 change 가 온다. 그때 목록을 다시 그리면 누르려던 줄이 손가락 밑에서 바뀌어 첫 누름이 먹힌다.
    if (k && el.type === 'search') {
      if (ev.type === 'change' && el._seen === el.value) return;
      el._seen = el.value;
    }
    // 다른 수업의 칸에서 온 입력은 받지 않는다(data-s = 그 칸을 그린 수업)
    var ds = el.getAttribute('data-s'); if (ds && ((cur.name !== 'lesson' && cur.name !== 'review') || ds !== cur.id)) return;
    if (k && I[k]) { try { I[k](el, ev); } catch (e) { fail(e); } return; }
    if (el.id === 'period-text') {
      var m = cur.name === 'period' ? M.member(cur.id) : null; if (!m) return;
      m.period = { text: el.value, at: Date.now() };
      clearTimeout(perT); perT = setTimeout(function () { M.putMember(m); }, 600);
    } else if (el.id === 'imp-file' && ev.type === 'change') importFile(el);
    else if (el.id === 'mrg-file' && ev.type === 'change') mergeFile(el);
    else if (el.id === 'tbl-file' && ev.type === 'change') tblFileRead(el);
  }
  // 접는 줄(V.fold)을 펴고 접은 것을 적어 둔다. toggle 은 위로 올라오지 않아서 내려가는 길에 듣는다
  document.addEventListener('toggle', function (ev) { var k = ev.target.getAttribute && ev.target.getAttribute('data-f'); if (k) { ui.fold = ui.fold || {}; ui.fold[k] = ev.target.open; } }, true);
  document.addEventListener('input', onInp);
  document.addEventListener('change', onInp);
  document.addEventListener('focusout', function (ev) { if (document.activeElement !== ev.target) numEnd(ev.target); if (ui.staleReview) setTimeout(flushStale, 200); });
  g.addEventListener('hashchange', function () { dimOff(); if (recHash()) return; blurOut(); M.flush(); closeSheet(); ui.staleReview = false; render(false); });
  // 화면을 떠날 때: 열어 둔 "말로 정리하기" 창에 적던 글까지 담고 저장한다(뒤에 있는 앱은 아무 말 없이 꺼질 수 있다)
  function leaveSave() {
    if (lockLost) return;
    try { var t = ui.recapS && $('recap-t'); if (t) recapSave(ui.recapS.sid, t.value); } catch (e) { }
    M.flush();
  }
  document.addEventListener('visibilitychange', function () {
    if (lockLost || !S.ready) return;   // 자료를 다 읽기 전이다(설치형 앱은 사본을 얹기 전): 다 열리면 boot 가 같은 일을 한다
    var gap = Rec.isOn() && has(Rec, 'gapMs') ? Rec.gapMs() : null;
    if (document.visibilityState === 'visible') {
      dimOff();
      if (gap != null && ui.darkGap != null && gap - ui.darkGap > 10000) {   // 화면이 꺼진 사이에 녹음이 비었다
        darkSet(0); var ds = ui.recSid ? M.session(ui.recSid) : null; if (ds) { holes(ds); M.touchSession(ds); }
      }
      try { Rec.heal(); } catch (e) { }
      tick(); pump(); upTick(true); flushStale();
      var lv = M.live(); if (lv) resumeRec(lv);
      recoverAi();
      if (cur.name === 'settings') capsFresh();
      natBack();
    }
    else { try { camAway(); } catch (e) { } ui.darkGap = gap; leaveSave(); if (!away && kp) kp.tick(true); }
  });
  // 이 문서를 떠나는 참이다(다른 주소로 가거나 새로 읽는다). 이때 저장소를 읽기 시작하면 사파리 계열에서는 읽던 채로 얼어붙어, 다음에 여는 화면이 저장소를 열지 못한다
  var away = false;
  g.addEventListener('pagehide', function () { away = true; if (rl) { rl.out = 1; rlPut(); } leaveSave(); });
  g.addEventListener('pageshow', function () { away = false; if (rl) { rl.out = 0; rlPut(); } });
  // 인터넷이 다시 연결되면 통신 실패로 기다리던 것만 바로 다시 보낸다. 서버가 거절해서 기다리는 중(한도 초과·인증 실패 등)이면 그 대기를 지킨다.
  g.addEventListener('online', function () { if (lockLost || !S.ready) return; if (!Q.srv) Q.hold = Math.min(Q.hold, Date.now()); pump(); recoverAi(); });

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
    lockLost = true; rl = null; dimOff(); if (taken) al('end');   // 처음부터 열리지 못한 창은 다른 창이 녹음하고 있는 것이다: 그 녹음이 끝났다고 말하지 않는다
    try { if (tickT) clearInterval(tickT); if (lvT) clearInterval(lvT); } catch (e) { }
    try { if (Nat) Nat.detach(); else { Rec.stop(); Rec.release(); } } catch (e) { }   // 설치형 앱의 녹음은 이어받은 창이 잇는다
    try { syncWake(false); } catch (e) { }
    try { DB.freeze(); } catch (e) { }
    ui.cam = null; try { NG.Media.stopCam(); } catch (e) { }
    sheetOpen = null; winN++; try { $('sheet-root').innerHTML = ''; } catch (e) { }
    document.body.className = 'no-tabs'; haltShow();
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
    if (steal) { stole = true; return once({ steal: true }); }
    // 새로 고침 직후에는 앞 화면이 잡고 있던 자리가 아직 안 풀렸을 수 있어 몇 번 다시 본다
    return (async function () {
      for (var i = 0; i < 6; i++) {
        if (await once({ ifAvailable: true })) return true;
        await new Promise(function (r) { setTimeout(r, 300); });
      }
      return false;
    })();
  }

  // 읽어 들인 파일들이 한 판인가. 받다가 끊기면 옛 판 파일이 섞일 수 있고, 그러면 받아쓰기를 부를 때마다 결과를 버리게 된다.
  // 먼저 index.html 이 파일마다 맨 끝에 적힌 판(NG.F)을 견준다. 여기서는 index.html 이 옛 판일 때를 위해 같은 것을 한 번 더 본다.
  function filesOk() {
    var tags = document.querySelectorAll('script[src*="js/"][src*="?v="]');
    for (var i = 0; i < tags.length; i++) {
      var x = /js\/(\w+)\.js\?v=([\w.]+)$/.exec(String(tags[i].getAttribute('src') || ''));
      if (x && (x[2] !== NG.F.app || NG.F[x[1]] !== NG.F.app)) return false;
    }
    if (NG.VER !== NG.F.app) return false;
    return !!(DB && 'failing' in DB) && ['gateAi', 'turnsText', 'aiSchema'].every(function (k) { return has(L, k); }) && has(AI, 'caps') && has(AI, 'organize') && has(M, 'sttNewOk') && has(M, 'sttEng') && has(Rec, 'check') && has(V, 'lessonCard');
  }
  // 한 번은 바로 다시 읽고, 그래도 섞여 있으면 알린 뒤 인터넷이 될 때 15초마다 여덟 번까지 다시 읽는다(index.html 과 같은 방식, 같은 칸에 센다).
  function mixed() {
    var KEY = 'ngpt_mixed', n = 0;
    function go() { try { g.sessionStorage.setItem(KEY, String(n + 1)); if (g.sessionStorage.getItem(KEY) !== String(n + 1)) return false; } catch (e) { return false; } location.reload(); return true; }
    try { n = parseInt(g.sessionStorage.getItem(KEY), 10) || 0; } catch (e) { }
    if (!n && go()) return;
    if (n < 9) { var tm = setInterval(function () { if (navigator.onLine !== false) { clearInterval(tm); go(); } }, 15000); }
    registerSW();
    document.body.className = 'no-tabs';
    $('app').innerHTML = '<main class="page"><section class="card warn-card"><h2>새 버전을 다 받지 못했습니다</h2><p>인터넷 연결을 확인하고 다시 여세요. 연결되어 있으면 앱이 스스로 다시 받아 봅니다. 이 폰에 저장된 자료와 녹음은 그대로 있습니다.</p>' +
      '<div class="btn-col" style="margin-top:12px"><button class="btn primary" data-act="bootAgain">다시 열기</button></div></section></main>';
  }
  A.bootAgain = function () { try { g.sessionStorage.setItem('ngpt_mixed', '1'); } catch (e) { } location.reload(); };
  async function boot() {
    if (!filesOk()) { mixed(); return; }
    try { g.sessionStorage.removeItem('ngpt_mixed'); } catch (e) { }
    var mine = await holdLock();
    if (!mine) { lockNotice(false); return; }
    if (g.visualViewport) { try { g.visualViewport.addEventListener('resize', syncKb); g.visualViewport.addEventListener('scroll', syncKb); } catch (e) { } }
    await kpOpen();
    try { await M.load(!!kp); }   // 설치형 앱에서는 되살리기 전이다: 그사이 인터넷이 이어져도, 빈 저장소를 읽은 채로 올리거나 지우지 않게 S.ready 를 아직 켜지 않는다
    catch (e) {
      document.body.className = 'no-tabs';
      $('app').innerHTML = '<main class="page"><section class="card warn-card"><h2>저장소를 열지 못했습니다</h2><p>자료는 이 폰에 그대로 있습니다. 앱을 완전히 닫았다가 다시 여세요.</p>' +
        '<div class="btn-col" style="margin-top:12px"><button class="btn primary" data-act="bootAgain">다시 열기</button></div></section></main>';
      return;
    }
    if (!(await kpBoot())) {
      var why = kp.why(), put = why === 'put';   // put: 사본은 온전하니 사본 없이 시작할 까닭이 없다
      document.body.className = 'no-tabs';
      $('app').innerHTML = '<main class="page"><section class="card warn-card"><h2>' + (put ? '자료를 되살리지 못했습니다' : '자료의 사본을 읽지 못했습니다') + '</h2><p>' +
        (why === 'late' ? '지난번에 폰이 마지막 내용을 저장하지 못한 채 앱이 꺼졌습니다. 그 내용은 폰 안에 따로 둔 사본에 있는데, 지금 읽지 못했습니다.' :
          '폰의 저장소에 이 앱의 자료가 없습니다. ' + (put ? '폰 안에 따로 둔 사본은 그대로 있는데, 저장소에 다시 넣지 못했습니다.' : '폰 안에 따로 둔 사본도 지금 읽지 못했습니다.')) + ' 폰의 빈 공간을 1GB 넘게 비운 뒤, 앱을 완전히 닫았다가 다시 여세요.</p>' +
        '<div class="btn-col" style="margin-top:12px"><button class="btn primary" data-act="bootAgain">다시 열기</button>' + (put ? '' : '<button class="btn tonal" data-act="keptSkip">' + (why === 'late' ? '마지막 내용 없이 시작' : '사본 없이 시작') + '</button>') + '</div></section></main>';
      return;
    }
    if (!S.ready) { M.ledAgain(); S.ready = true; }
    ui.inapp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test((g.navigator && navigator.userAgent) || '');
    ui.wakeBad = iosOldStandalone();
    ui.saf = !Nat && !alone() && /iPhone|iPad|iPod/.test((g.navigator && navigator.userAgent) || '');   // 아이폰의 브라우저로 연 화면
    if (!Nat) { try { dark = (await DB.kvGet('dark')) || {}; } catch (e) { } }
    try { await AI.loadBudget(); } catch (e) { }
    // 저장 서버가 어느 판인지 미리 알아 둔다(새 받아쓰기 엔진·새 AI 모델을 쓸 수 있는지). 기다리지 않는다.
    try { if (has(AI, 'capsLoad')) AI.capsLoad(false).then(function () {
      var n = $('news'); if (n && cur.name === 'home') n.outerHTML = V.newsCard();   // 새 받아쓰기를 쓸 수 있는 서버인지에 따라 한 줄이 더 있다. 설정 화면은 들어갈 때 물은 것(capsFresh)이 연결 상태 카드를 다시 그린다
    }, function () { }); } catch (e) { }
    try { Rec.setPref(micPref()).catch(function () { }); } catch (e) { }
    NG.DB.onWrite = onStore; if (DB.failing) onStore(true);
    await loadQueue();
    natHost();   // 저장된 구간을 다 읽은 뒤에: 폰에 남은 소리를 이어서 받는다
    autoSweep();
    // 수업 중에 앱이 꺼졌다 다시 열렸다: 못 녹음한 시간을 남기고, 아래에서 수업 화면을 열어 녹음을 잇는다
    var lv = M.live(); rlBack();
    if (lv && lv.rec && !Nat) { foldGap(lv, Math.min(Date.now(), M.plannedEnd(lv))); M.touchSession(lv); }
    NG.Auth.load();
    ui.obBranch = NG.Auth.user() === '이상렬' ? '피티앤골프 스튜디오' : ui.obBranch;
    recHash();
    render(false);
    if (lv && !(cur.name === 'lesson' && cur.id === lv.id)) go('#/lesson/' + lv.id);
    // 로그인 확인: 토큰을 하루 한 번 새로 받고, 비밀번호가 바뀌었으면 로그인 화면으로, 서버가 준비됐으면 비밀번호 로그인으로
    NG.Auth.check().then(function (st) { if (st === 'out') render(false); else if (st === 'ok') ibSync(); }, function () { });
    recoverAi();
    tickT = setInterval(tick, 1000); tick();
    lvT = setInterval(meterTick, 250);
    registerSW();
    al('boot');
    if (S.set.onboarded) persist();
    // 올리기가 끝나도 글을 치는 중이면 화면을 다시 그리지 않는다(치던 칸이 사라지고 키보드가 닫힌다). 검토 화면은 입력이 끝난 뒤에 그린다.
    NG.Live.onChange = function () { if (cur.name === 'review' && (sheetOpen || typing())) ui.staleReview = true; else if ((cur.name === 'member' || cur.name === 'review') && !typing()) render(true); };
    NG.Live.sweep().catch(function () { });   // 저장 서버에서 아직 못 지운 운동일지·사진·영상을 이어서 지운다
    NG.CRM.onChange = function () { if (cur.name === 'settings' && !sheetOpen && !typing()) render(true); };
    // 창이 열려 있거나 그 사람의 동의서를 받는 중이면 다른 회원과 합치지 않는다: 쓰던 사람이 사라진다
    NG.IB.hold = function (id) { return !!sheetOpen || (cur.id === id && cur.name !== 'member'); };
    NG.IB.onChange = function (r) {
      if (!r) return;
      var j = ui.ibAsk ? ibMoved(r) : ibDid(r); ibTell();
      if (j || r.added || r.past.length || r.cut.length || cur.name === 'settings' || cur.name === 'home' || cur.name === 'members') ibRefresh();
    };
    // 설정 화면에서 앱을 새로 열면 첫 그림에는 저장해 둔 연결 값이 아직 없다. 읽고 나면 다시 그린다
    // (CRM 주소만 저장해 둔 때도: 빈칸으로 두면 열쇠만 적어 저장할 때 먼저 저장한 주소가 지워진다)
    NG.IB.load().then(function () { if (!NG.IB.on()) return; if (cur.name === 'settings') ibRefresh(); NG.IB.fetch(true); }, function () { });
    NG.CRM.load().then(function () { var on = NG.CRM.on(); if (on) NG.CRM.resume(); if (cur.name === 'settings' ? on || NG.CRM.conf().url : on && cur.name === 'member') render(true); }, function () { });
    // 횟수 승인: 보낸 요청의 답(트레이너), 들어온 요청(대표). 방금 이 폰에서 보낸 것의 답은 그 자리에서 알린다(askCount)
    NG.Cnt.onChange = function (w) {
      var names = function (l) { l = l.filter(function (m) { return m.id !== ui.cntAsk; }); return l.length && l.slice(0, 3).map(function (m) { return m.name; }).join(', ') + (l.length > 3 ? ' 외 ' + (l.length - 3) + '명' : '') + ' 회원의 '; }, ok = names(w.ok), no = names(w.no);
      if (ok) toast('대표님이 승인해 ' + ok + '횟수를 바꿨습니다.', '', 6000);
      else if (no) toast('대표님이 ' + no + '횟수 변경을 거절했습니다. 회원 화면에서 이유를 확인하세요.', 'warn', 8000);
      else if (w.fresh && cur.name !== 'counts') toast('횟수 승인 요청이 ' + w.fresh + '건 들어왔습니다.', '', 5000);
      if (NG.Cnt.heard() && !NG.Cnt.all().some(function (x) { return x.st === 'wait'; })) al('cntSeen');
      if (!ui.cntAsk) cntDraw();
    };
    NG.Cnt.load().then(function () { cntDraw(); return NG.Cnt.sync(); }).catch(function () { });
    NG.Look.boot().catch(function () { });
    // 내셔널짐 주소가 열렸는지 확인(12시간에 한 번). 옛 주소에서 연 앱이면 이사 안내를 띄운다.
    NG.Live.probe(false).then(function (ok) { if (ok && location.origin !== L.PUBLIC_BASE && (cur.name === 'home' || cur.name === 'settings') && !sheetOpen && !typing()) render(true); }, function () { });
    if (S.members.some(function (m) { return m.rid; })) NG.Live.resume();
    try { NG.Media.flush(); lookMedia().catch(function () { }); } catch (e) { }
  }
  NG.boot = boot; NG._flushStale = flushStale;
  NG._t = { Q: Q, pump: pump, enqueue: enqueue, loadQueue: loadQueue, roomCheck: roomCheck, SEND_GAP: SEND_GAP, finishLesson: finishLesson, organize: organize, applyAi: applyAi, planAi: planAi, organizeInput: organizeInput, noWhy: noWhy,
    doFinalize: doFinalize, reopen: reopen, recoverAi: recoverAi, tick: tick, cleanTx: cleanStt, autoSweep: autoSweep, autoPlan: autoPlan, recAlert: recAlert, charMatch: charMatch,
    prunePlan: prunePlan, rulePlan: rulePlan, planCard: planCard, refreshReview: refreshReview, renamed: renamed, lateDone: lateDone, kpTick: kpTick, kp: function () { return kp; } };
  NG.F = NG.F || {}; NG.F.app = '2.3.0';   // 이 파일이 어느 판인지(index.html 과 filesOk 가 견준다). 아래의 시작하는 줄만 이 뒤에 온다
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
