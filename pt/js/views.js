/* 내셔널짐 PT 수업일지 — 화면 그리기(HTML 문자열을 만든다. 동작은 app.js)
   예외 둘: 녹음 줄의 소리 상태 글(#rec-lvl)은 낡은 글이 남지 않게 이 파일이 1초마다 스스로 고친다(V.recLevelTick).
   확인 전 운동 카드의 세트 요약 줄은 그 카드 안의 숫자를 고치면 이 파일이 따라 고친다(V.needSumTick). */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, L = NG.L, S = NG.S, M = NG.M;
  var esc = U.esc;
  var ui = NG.ui = { q: '', dq: '', ibf: 'weight', exq: '', expart: '', logf: 'all', weeks: 4, obBranch: '피티샵', consent: null, conn: { stt: null, ai: null, stt2: null, ai2: null, busy: false }, voice: null, exTarget: 'session', lastTx: null, recWarn: null, needOpen: {}, jobOn: {} };
  var V = NG.V = {};

  // ---------- 다른 모듈을 부를 때 쓰는 안전 장치 ----------
  // 로직·녹음·AI 모듈의 함수가 아직 없거나 오류를 내도 화면 전체가 깨지지 않게, 없으면 기본값으로 그린다.
  function has(o, k) { return !!o && typeof o[k] === 'function'; }
  function tryFn(f, d) { try { var r = f(); return r == null ? d : r; } catch (e) { return d; } }
  function rc(k, d) { var R = NG.Rec; return has(R, k) ? tryFn(function () { return R[k](); }, d) : d; }
  // 설치형 앱 안이면 폰의 녹음(recnative.js), 웹이면 null. cutText: 지금 왜 멈춰 있는지(멈춰 있지 않으면 빈 글)
  function nat() { return NG.Rec && NG.Rec.native ? NG.Rec : null; }
  function cutText() { var n = nat(); return n ? tryFn(function () { return n.cutText(); }, '') : ''; }
  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }
  function filled(e) { return tryFn(function () { return L.filledSets(e); }, []); }
  function al(k) { return has(NG.Alert, k) ? tryFn(function () { return NG.Alert[k](); }, '') : ''; }   // 녹음 끊김 알림(alert.js)의 칸
  // 실제로 한 운동인가. 확인 전(need)인 AI 제안은 한 운동이 아니다.
  function performed(e) {
    if (!e || e.need) return false;
    if (has(L, 'performed')) return tryFn(function () { return !!L.performed(e); }, false);
    return e.did === true || filled(e).some(function (x) { return x.done; });
  }
  function entryFb(e) {
    var f = has(L, 'entryFb') ? tryFn(function () { return L.entryFb(e); }, null) : null;
    if (!f) f = (e && e.fb) || {};
    return { w: str(f.w), f: str(f.f), c: (Array.isArray(f.c) ? f.c : []).map(str).filter(Boolean) };
  }
  function needList(s) { return (s.entries || []).filter(function (e) { return e && e.need; }); }
  function mmss(ms) { ms = Math.max(0, Math.round((Number(ms) || 0) / 1000)); var m = Math.floor(ms / 60), x = ms % 60; return (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  // 받아쓰기 엔진·AI 모델 이름을 화면에 쓸 짧은 말로
  function engName(id) {
    id = str(id); if (!id) return '';
    if (/mai-transcribe/i.test(id)) return 'Microsoft MAI';
    if (/scribe/i.test(id)) return 'ElevenLabs';
    if (/turbo/i.test(id)) return 'Groq turbo' + (/구/.test(id) ? '(기존 서버)' : '');
    if (/whisper-large-v3/i.test(id)) return 'Groq large-v3';
    return id.slice(0, 30);
  }
  V.engName = engName;
  function modelName(id) {
    id = str(id); var m = /claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(id);
    if (!m) return id.slice(0, 30);
    return m[1].charAt(0).toUpperCase() + m[1].slice(1) + ' ' + m[2] + (m[3] && m[3].length < 3 ? '.' + m[3] : '');
  }
  // 받아쓴 글 구간을 순서대로(빈 글 제외)
  function txSegs(s) { return (s.tx || []).filter(function (x) { return x && str(x.t).trim(); }).slice().sort(function (a, b) { return (a.q || 0) - (b.q || 0); }); }
  function txQuality(s) {
    var r = has(L, 'txQuality') ? tryFn(function () { return L.txQuality(s); }, null) : null;
    if (r && typeof r === 'object') return r;
    var segs = txSegs(s), chars = 0; segs.forEach(function (x) { chars += str(x.t).replace(/\s/g, '').length; });
    return { segs: segs.length, chars: chars, cpm: 0, empty: s.sttEmpty || 0, lost: s.sttLost || 0 };
  }
  // 저장 서버가 알려 준 받아쓰기 상태(마지막으로 확인한 값. 모르면 빈 목록들)
  function sttSt() { var c = has(NG.AI, 'caps') ? tryFn(function () { return NG.AI.caps(); }, null) : null; return (c && c.stt) || {}; }
  function inL(l, k) { return Array.isArray(l) && l.indexOf(k) >= 0; }
  // 이 회원이 새 동의서에 서명하면 더 정확한 받아쓰기를 쓰게 되는가(서버에 그 엔진이 정말 있을 때만).
  // 새 동의를 받아도 달라지는 것이 없을 때 수업 중에 동의 이야기를 꺼내지 않기 위해 본다.
  function sttGain(m) { return has(M, 'sttGain') && tryFn(function () { return M.sttGain(m, sttSt()) && !(has(NG.AI, 'sttDown') && NG.AI.sttDown()); }, false); }
  // 동의서에 업체가 적혀 있어야 쓰는 엔진(ElevenLabs, Microsoft MAI)을 서버가 가장 먼저 부르는가
  function newSttOn() { var c = sttSt(), o = c.order || []; return o.length ? o[0] === 'mai' || o[0] === 'scribe' : inL(c.engines, 'scribe'); }

  function svg(d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var IC = V.IC = {
    today: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    members: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.6.2 4.2 1.9 4.6 4.5"/>'),
    log: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    moon: svg('<path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/>'),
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
  function badge(m) { return m && m.sample ? '<span class="tag sample">샘플</span>' : m && m.src === 'inbody' && M.dirOf(m) === 'ib' ? '<span class="tag byib">인바디 등록</span>' : ''; }
  function tabs(active) {
    var items = [['home', '#/', '오늘', IC.today], ['members', '#/members', '회원', IC.members], ['log', '#/log', '기록', IC.log], ['settings', '#/settings', '설정', IC.settings]];
    return '<nav class="tabs" aria-label="주 메뉴">' + items.map(function (t) {
      return '<a href="' + t[1] + '" class="tab' + (active === t[0] ? ' on' : '') + '"' + (active === t[0] ? ' aria-current="page"' : '') + '>' + t[3] + '<span>' + t[2] + '</span></a>';
    }).join('') + '</nav>';
  }
  // 아래 메뉴의 네 화면: 화면 이름 · 그 옆의 작은 글 · 오른쪽 끝에 둘 것
  function topMain(title, right, sub) {
    return '<header class="top"><div class="top-title"><h1 class="tt-main">' + title + '</h1>' + (sub ? '<span class="tt-sub">' + sub + '</span>' : '') + '</div>' + (right || '') + '</header>';
  }
  function topSub(title, backHref, right, sub) {
    return '<header class="top top-sub"><a class="icon-btn" href="' + backHref + '" aria-label="뒤로">' + IC.back + '</a><div class="top-title"><span class="tt-main">' + title + '</span>' + (sub ? '<span class="tt-sub">' + sub + '</span>' : '') + '</div>' + (right || '') + '</header>';
  }
  // 접어 두는 줄: k 기억할 이름 · t 제목 · st 오른쪽에 보일 지금 상태 · body 펴면 나오는 것 · open 처음부터 펴 둘 때(문제가 있어 보여야 할 때) · id 그 칸만 다시 그릴 때 찾는 이름.
  // 펴고 접은 것은 화면을 다시 그려도 그대로다(app.js 가 ui.fold 에 적는다). 여러 줄이 이어지면 <div class="folds"> 로 묶는다
  function fold(k, t, st, body, open, id) {
    var f = (ui.fold || {})[k], o = f === undefined ? !!open : f;
    return '<details class="fold"' + (id ? ' id="' + id + '"' : '') + ' data-f="' + esc(k) + '"' + (o ? ' open' : '') + '><summary><span class="fold-t">' + t + '</span>' + (st ? '<span class="fold-s">' + st + '</span>' : '') + '</summary><div class="fold-b">' + body + '</div></details>';
  }
  V.fold = fold;
  // 기록 한 줄("40kg × 12회 × 3세트")에서 숫자만 크게 보인다. 글은 그대로다
  function dose(t) { return '<span class="dose">' + str(t).split(/(\d+(?:[.,]\d+)*)/).map(function (x, i) { return i % 2 ? '<b>' + x + '</b>' : esc(x); }).join('') + '</span>'; }
  V.dose = dose;
  function durMin(s) { return s.endAt ? Math.max(0, Math.round((s.endAt - s.startAt) / 60000)) : 0; }
  function countText(s) {
    var c = M.lessonNo(s);
    if (c.tot && c.no) return c.tot + '회 중 ' + c.no + '회차';
    if (c.no) return c.no + '회차';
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
  // 오늘 · 어제 · 12/29(화)
  function dayOf(at) {
    var d = new Date(), t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return at >= t && at < t + 86400000 ? '오늘' : at < t && at >= t - 86400000 ? '어제' : dOf(at);
  }
  // 가운뎃점으로 잇는 보조 한 줄: 좁으면 말과 말 사이에서만 줄이 바뀌고, 점은 줄 끝에도 줄 앞에도 혼자 남지 않는다
  function facts(l, c) { l = l.filter(Boolean); return l.length ? '<span class="row-s facts' + (c ? ' ' + c : '') + '"><span>' + l.map(function (x, i) { return '<i>' + (i ? '<s>· </s>' : '') + x + '</i>'; }).join(' ') + '</span></span>' : ''; }
  // 따옴표로 묶은 이름 뒤의 조사(“알림 켜기”를)가 다음 줄에 혼자 떨어지지 않게 이름의 끝 낱말과 묶는다. 태그 안은 건드리지 않는다
  function tie(h) { return h.replace(/<[^>]*>|[^\s“<>]+”[가-힣]+/g, function (m) { return m.charAt(0) === '<' ? m : '<span class="tie">' + m + '</span>'; }); }
  V.tie = tie;
  // 검토하면서 답할 것이 무엇인지
  function sesTodo(s) { var n = needList(s).length; return [n ? '확인할 운동 ' + n + '개' : '', s.confirm || s.imp || s.status === 'live' ? '' : '수업 확인 전']; }
  // 수업 한 줄. as: 없음 = 이름과 때(오늘 화면) · 'log' = 이름과 시각(날짜로 묶은 기록 화면) · 'todo' = 이름과 때와 답할 것(검토할 일지) · true = 때만(회원 화면).
  // 끝난 수업은 오른쪽에 회차만 크게 둔다: 줄마다 "확정"이라고 적으면 손볼 수업이 눈에 띄지 않는다
  function sesRow(s, as) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)' }, st = V.statusOf(s), no = M.lessonNo(s).no, ok = st[0] === 'ok', big = ok && no, hm = s.imp ? '' : U.hm(s.startAt), own = as === true;
    var ex = (s.entries || []).filter(function (e) { return !e.need && (performed(e) || filled(e).length); });
    var sub = [own ? '' : as === 'log' ? hm : dayOf(s.startAt) + (hm ? ' ' + hm : '')].concat(as === 'todo' ? '' : [no && !big ? no + '회차' : '', !s.imp && s.planMin && s.planMin !== M.LENS[0] ? s.planMin + '분' : '', !own && ex.length && (ok || s.imp) ? '운동 ' + ex.length + '개' : '']);
    return '<a class="row les' + (as === 'todo' || (ok && !big) ? ' nx' : '') + '" href="#/' + (s.status === 'live' ? 'lesson' : 'review') + '/' + s.id + '"><span class="row-main"><span class="row-t">' + (own ? dOf(s.startAt) + (hm ? ' ' + hm : '') : esc(m.name) + badge(m)) + '</span>' +
      facts(sub.concat(ok ? '' : sesTodo(s))) + (ok ? facts(sesTodo(s), 'late') : '') +
      (s.txLate && s.status === 'done' ? '<span class="row-s late">늦게 도착한 녹음 있음</span>' : '') + '</span>' +
      (big ? '<span class="row-r"><span class="row-s"><b>' + no + '</b>회차</span></span>' : as === 'todo' || ok ? '' : '<span class="row-r ' + st[0] + '">' + st[1] + '</span>') + '</a>';
  }
  // 회원 한 줄. 줄 밑의 밝은 선(--p)이 진행한 만큼이고, 3회 이하로 남으면 굵은 주황이다.
  // dir = 'done' 이면 만료회원 폴더의 줄 · brief 면 이름과 횟수만(오늘 화면의 "남은 횟수 3회 이하")
  function memberRow(m, act, dir, brief) {
    var p = M.pack(m.id), last = M.lastDone(m.id), end = dir === 'done', low = !end && p.total > 0 && p.remain <= 3, nm = U.norm(m.name), tel = str(m.phone).replace(/\D/g, '').slice(-4);
    // 이름이 같은 회원이 또 있으면 번호 끝자리로 가른다. 인바디로 등록만 된 사람도 그렇다: 이미 있는 회원인지 견주어 볼 것이 번호뿐이다
    var twin = tel && (dir === 'ib' || S.members.some(function (x) { return x !== m && !x.archived && U.norm(x.name) === nm; }));
    var sub = brief ? '' : [twin ? '번호 끝자리 ' + tel : '', end && p.total && p.remain > 0 ? '남은 ' + p.remain + '회' : '', m.goal ? esc(m.goal) : ''].filter(Boolean).join(' · ');
    var at = brief ? '' : last ? (end ? '마지막 ' : '최근 ') + dOf(last.startAt) : end ? '수업 기록 없음' : p.total && !p.used ? '첫 수업 전' : '';
    var inner = '<span class="row-main"><span class="row-t">' + esc(m.name) + (dir === 'ib' ? '' : badge(m)) + (low ? '<span class="low">남은 ' + p.remain + '회</span>' : '') + '</span>' + (sub ? '<span class="row-s one">' + sub + '</span>' : '') + '</span>' +
      (dir === 'ib' ? '' : '<span class="row-r"><span class="of">' + (p.total ? '<b>' + p.used + '</b> / ' + p.total + '회' : '횟수 미등록') + '</span>' + (at ? '<span class="row-d">' + at + '</span>' : '') + '</span>');
    var c = dir === 'ib' ? ' class="row nx"' : ' class="row mem' + (low ? ' warn' : '') + (brief ? ' brief' : '') + '" style="--p:' + (p.total ? Math.min(100, Math.round(p.used / p.total * 1000) / 10) : 0) + '%"';
    return act ? '<button' + c + ' data-act="' + act + '" data-id="' + m.id + '">' + inner + '</button>' : '<a' + c + ' href="#/member/' + m.id + '">' + inner + '</a>';
  }
  // ---- 회원 묶음(L.dirOf): 유효회원은 늘어놓고, 만료회원과 인바디로 등록만 된 사람은 폴더에 둔다 ----
  var DIRS = V.DIRS = { on: '유효회원', done: '만료회원', ib: '인바디 등록' };
  // 이름이 찾는 글(U.norm 을 거친 것)에 맞는 회원을 묶음마다. 만료회원은 마지막에 수업한 사람부터다(재등록을 권할 사람이 위에 온다)
  function dirLists(k) {
    var d = M.dirs(), l = { on: [], done: [], ib: [] }, cho = U.isCho(k), at = {};
    M.activeMembers().forEach(function (m) { if (!k || (cho ? U.chosung(m.name) : U.norm(m.name)).indexOf(k) >= 0) l[d[m.id]].push(m); });
    if (l.done.length > 1) {
      S.sessions.forEach(function (s) { if (s.status !== 'live' && !(at[s.memberId] >= s.startAt)) at[s.memberId] = s.startAt; });
      l.done.sort(function (a, b) { return (at[b.id] || 0) - (at[a.id] || 0); });
    }
    return l;
  }
  function dirHead(x, n) { return '<div class="card-h"><h2>' + DIRS[x] + '</h2><span class="count" data-u="명">' + n + '</span></div>'; }
  // q 찾는 글 · act 줄을 누르면 할 일(없으면 그 회원 화면으로 간다) · dir 연 폴더.
  // 폴더를 열지 않았으면 유효회원과 폴더들이 나오고, 이름을 적으면 폴더 안까지 모두 찾는다. 회원 화면의 폴더(only)에서는 그 안에서만 찾는다
  V.memberListHtml = function (q, act, dir, only) {
    var k = U.norm(q), l = dirLists(k), no = act && ui.pk && ui.pk.no, start = act === 'startFor', none = function (t) { return '<p class="empty">' + t + '</p>'; };
    var add = function (c, t) { return '<button class="btn ' + c + '" data-act="memberForm">' + t + '</button>'; };
    if (no) Object.keys(l).forEach(function (x) { l[x] = l[x].filter(function (m) { return m.id !== no; }); });
    var rows = function (x) { return '<div class="rows">' + l[x].map(function (m) { return memberRow(m, act, x); }).join('') + '</div>'; };
    if (only) return l[dir].length ? rows(dir) : none(k ? '이 폴더에 찾는 회원이 없습니다.' : dir === 'done' ? '아직 만료회원이 없습니다.' : '인바디로 등록만 된 사람이 없습니다.');
    if (k) {
      var got = ['on', 'done', 'ib'].filter(function (x) { return l[x].length; });
      return got.length ? got.map(function (x) { return dirHead(x, l[x].length) + rows(x); }).join('') : none('찾는 회원이 없습니다.') + (start ? add('wide', '새 회원 추가') : '');
    }
    if (!S.members.length) return none('아직 회원이 없습니다.') + (!act ? add('primary big wide', '회원 추가') : start ? add('primary big wide', '새 회원 추가') : '');
    var x = dir || 'on', tile = function (v) {
      var t = '<span class="fd-t">' + DIRS[v] + '</span><span class="fd-n" data-u="명">' + l[v].length + '</span>';
      return act ? '<button class="fd' + (dir === v ? ' on' : '') + '" data-act="pdir" data-v="' + v + '" aria-pressed="' + (dir === v) + '">' + t + '</button>' : '<a class="fd" href="#/members/' + v + '">' + t + '</a>';
    };
    return '<div class="folders">' + tile('done') + (l.ib.length || dir === 'ib' ? tile('ib') : '') + (start ? add('fd-add', IC.plus + '새 회원 추가') : '') + '</div>' + dirHead(x, l[x].length) +
      (l[x].length ? rows(x) : none(dir === 'done' ? '아직 만료회원이 없습니다.' : dir === 'ib' ? '인바디로 등록만 된 사람이 없습니다.' : '유효회원이 없습니다.'));
  };
  // 수업의 글 칸. data-s = 이 칸을 그린 수업(app.js 의 onInp 가 다른 수업의 입력을 거른다)
  function ta(s, field, ph, rows) {
    var val = s[field], n = Math.max(rows || 2, String(val || '').split('\n').length + 1);
    return '<textarea data-inp="sfield" data-s="' + esc(s.id) + '" data-f="' + field + '" rows="' + n + '" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>';
  }

  // ---------- 로그인 ----------
  V.login = function () {
    var Au = NG.Auth, lg = ui.lg || (ui.lg = { u: '', must: false, busy: false, err: '' }), err = lg.err ? '<p class="ob-err" role="alert">' + esc(lg.err) + '</p>' : '';
    var head = function (t, s) { return '<main class="page onboard"><div class="ob-brand"><span class="brand-en">NATIONAL GYM</span><h1>' + t + '</h1>' + (s ? '<p class="sub">' + s + '</p>' : '') + '</div><section class="card">'; };
    if (lg.must) {
      return head(esc(lg.u) + ' 선생님', tie('본인 이름이 아니면 “처음으로”를 누르세요.')) + '<h2>비밀번호 정하기</h2>' +
        '<label class="fld"><span>비밀번호(6자 이상)</span><input id="lg-n1" type="password" autocomplete="new-password" maxlength="64"></label>' +
        '<label class="fld"><span>한 번 더</span><input id="lg-n2" type="password" autocomplete="new-password" maxlength="64"></label>' + err +
        '<div class="btn-col"><button class="btn primary big" data-act="lgSet"' + (lg.busy ? ' disabled' : '') + '>' + (lg.busy ? '저장 중' : '저장하고 시작') + '</button>' +
        '<button class="btn ghost" data-act="lgBack">처음으로</button></div></section></main>';
    }
    // 비밀번호 칸은 이름을 누른 뒤에 나온다: 잠긴 칸을 먼저 보이면 눌러 보고 고장으로 안다
    return head('PT 수업일지') + '<h2>이름을 누르세요</h2><div class="ob-pick">' + Au.USERS.map(function (u) { return '<button class="chip' + (lg.u === u ? ' on' : '') + '" data-act="lgPick" data-v="' + esc(u) + '">' + esc(u) + '</button>'; }).join('') + '</div>' +
      (lg.u ? '<label class="fld"><span>비밀번호</span><input id="lg-pw" type="password" autocomplete="current-password" maxlength="64"></label>' + err +
        '<button class="btn primary big wide" data-act="lgGo"' + (lg.busy ? ' disabled' : '') + '>' + (lg.busy ? '확인 중' : '로그인') + '</button>' +
        '<p class="hint">비밀번호를 잊었으면 대표님에게 말씀하세요.</p>' : '') + '</section></main>';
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
    return '<main class="page onboard"><div class="ob-brand"><span class="brand-en">NATIONAL GYM</span><h1>처음 설정</h1></div><section class="card">' +
      (NG.Auth && NG.Auth.user() ? '' : '<label class="fld"><span>트레이너 이름</span><input id="ob-name" type="text" placeholder="예: 홍길동" autocomplete="off" maxlength="20"></label>') +
      '<h2>지점을 고르세요</h2><div class="fld"><div class="ob-pick one">' + br.map(function (b) { return '<button class="chip' + (ui.obBranch === b ? ' on' : '') + '" data-act="obBranch" data-v="' + b + '">' + b + '</button>'; }).join('') +
      '<button class="chip' + (br.indexOf(ui.obBranch) < 0 ? ' on' : '') + '" data-act="obBranch" data-v="">직접 입력</button></div>' +
      (br.indexOf(ui.obBranch) < 0 ? '<input id="ob-branch" type="text" placeholder="지점 이름" value="' + esc(ui.obBranch) + '" maxlength="20">' : '') + '</div>' +
      '<label class="check"><input type="checkbox" id="ob-sample"><span>샘플 회원 2명으로 먼저 둘러보기<small>가상의 인물입니다. 설정에서 지웁니다.</small></span></label>' +
      '<button class="btn primary big wide" data-act="obStart">시작하기</button>' +
      '<p class="hint">회원과 수업 자료는 이 폰에만 저장됩니다.</p></section></main>';
  };

  // ---------- 오늘 ----------
  // 내셔널짐 주소(pt.nationalgym.kr)가 열린 뒤, 옛 주소에서 연 앱에만 보이는 이사 안내
  function moveCard() {
    var here = ''; try { here = g.location.origin; } catch (e) { }
    if (nat() || !NG.Live || here === L.PUBLIC_BASE || !NG.Live.pubOk()) return '';
    return '<section class="card warn-card"><h2>앱 주소가 바뀌었습니다</h2><p>자료는 저절로 옮겨지지 않습니다. 한&nbsp;번만 옮기세요.</p>' +
      '<ol class="steps">' + tie('<li>“백업 파일 내보내기”를 누릅니다.</li><li>“새 주소 열기”를 누릅니다. 안드로이드는 홈 화면에 추가해 그 아이콘으로 엽니다.</li><li>새 앱의 설정에서 “백업 파일 가져오기”로 그 파일을 넣습니다.</li><li>회원과 수업이 보이면 이 옛 아이콘은 지웁니다.</li>') + '</ol>' +
      '<p class="hint">회원에게 보낸 주소는 그대로 열립니다.</p>' +
      '<div class="btn-row"><button class="btn tonal" data-act="exportData">백업 파일 내보내기</button><a class="btn tonal" href="' + esc(L.PUBLIC_BASE) + '/" target="_blank" rel="noopener">새 주소 열기</a></div></section>';
  }
  V.moveCard = moveCard;
  // 설치형 앱을 처음 열었고 아직 아무 자료가 없을 때만: 쓰던 앱의 자료를 옮기는 법
  function bringCard() {
    if (!nat() || S.members.some(function (m) { return !m.sample; }) || S.sessions.some(function (s) { return !s.sample; })) return '';
    return '<section class="card" id="nat-bring"><h2>쓰던 자료 가져오기</h2><p>쓰던 회원과 수업은 저절로 넘어오지 않습니다.</p>' +
      '<ol class="help"><li>쓰던 앱의 설정에서 “백업 파일 내보내기”</li><li>이 앱의 설정에서 “백업 파일 가져오기”</li></ol>' +
      '<p class="hint">처음 쓰면 넘어가세요.</p><div class="btn-row"><a class="btn tonal" href="#/settings">설정 열기</a></div></section>';
  }
  function gb(n) { return (Math.round(n / 1e8) / 10).toFixed(1) + 'GB'; }
  // 폰의 빈 공간이 모자란가. 안드로이드는 2GB 쯤 아래로 내려가면 이 앱의 웹 저장소를 지울 수 있다
  function lowOf(x) { return !!(x && x.free != null && Number(x.free) >= 0 && Number(x.free) < (nat().os === 'ios' ? 1e9 : 3e9)); }
  // 첫 화면 맨 위(#nat-home): 폰이 지웠거나 저장하지 못한 자료를 되살렸다 · 사본을 두지 못하고 있다 · 빈 공간이 모자라다 · 알림이 꺼져 있다 · 배터리 사용이 제한돼 있다
  V.natHome = function () {
    if (!nat()) return '';
    var kept = NG.kept ? NG.kept() : {}, w = kept.was, x = ui.nat, h = '', n;
    function cnt(m, l) { return [m ? '회원 ' + m + '명' : '', l ? '수업 ' + l + '건' : ''].filter(Boolean).join('과 '); }
    if (w && w.late) h += '<section class="card warn-card" id="nat-late"><h2>' + (w.late.n === 0 ? '저장하지 못한 사진·영상이 있습니다' : '저장하지 못했던 내용을 되살렸습니다') + '</h2>' +
      (w.late.n === 0 ? '' : '<p>' + U.mdw(w.late.at) + ' ' + U.hm(w.late.at) + '에 따로 둔 사본으로 ' + (cnt(w.late.m, w.late.s) ? cnt(w.late.m, w.late.s) + '의 내용을' : '횟수와 인바디 기록을') + ' 되살렸습니다. 최근 수업을 확인해 주세요.</p>') +
      (w.late.ph ? '<p>올리지 못한 사진·영상 ' + w.late.ph + '개는 되살리지 못했습니다. 다시 찍어 주세요.</p>' : '') +
      '<div class="btn-row"><button class="btn tonal" data-act="keptOk" data-v="late">확인</button></div></section>';
    if (w && w.at != null) {
      n = cnt(w.lm, w.ls);
      var lost = [w.seg ? '받아쓰기를 기다리던 녹음 ' + w.seg + '구간' : '', w.ph ? '올리지 못한 사진·영상 ' + w.ph + '개' : ''].filter(Boolean).join('과 ');   // 사본에 담지 않는 것
      h += '<section class="card warn-card" id="nat-kept"><h2>' + (w.at ? '폰이 지운 자료를 되살렸습니다' : w.open ? '폰이 녹음 일부를 지웠습니다' : '폰이 이 앱의 자료를 지웠습니다') + '</h2>' +
        (w.at ? '<p>' + U.mdw(w.at) + ' ' + U.hm(w.at) + '에 따로 둔 사본으로 ' + (cnt(w.m, w.s) ? cnt(w.m, w.s) + '을' : '자료를') + ' 되살렸습니다. 최근 수업을 확인해 주세요.</p>' +
            (w.bad ? '<p>마지막에 바뀐 것만 따로 둔 사본은 읽지 못했습니다. 최근에 고친 내용이 예전 것으로 돌아갔을 수 있습니다.</p>' : '') +
            (n ? '<p>사본에도 없던 ' + n + '은 되살리지 못했습니다. 내보내 둔 백업 파일이 있으면 설정의 “백업 파일 합치기”로 더하세요.</p>' : '')
          : w.open ? '<p>폰이 저장 공간을 비우면서 자료를 지웠습니다. 회원과 수업은 다시 저장했습니다.</p>'
            : '<p>' + (n ? n + '이' : '자료가') + ' 없어졌고, 따로 둔 사본이 없어 되살리지 못했습니다. 내보내 둔 백업 파일이 있으면 설정에서 “백업 파일 가져오기”로 넣으세요.</p>') +
        (lost ? '<p>' + lost + (w.ph ? '는' : '은') + ' 되살리지 못했습니다.' + (w.seg ? ' 그 수업은 “말로 정리하기”로 채워 주세요.' : '') + (w.ph ? ' 사진·영상은 다시 찍어 주세요.' : '') + '</p>' : '') +
        '<div class="btn-row"><button class="btn tonal" data-act="keptOk">확인</button></div></section>';
    }
    if (kept.stale) h += '<section class="card warn-card" id="nat-stale"><h2>자료의 사본을 두지 못하고 있습니다</h2><p>이대로 폰이 자료를 지우면 되살릴 수 없습니다. ' + (lowOf(x) ? '' : '폰의 빈 공간을 ' + (nat().os === 'ios' ? '1' : '3') + 'GB 넘게 비우고, ') + '백업 파일을 저장해 두세요.</p>' +
      '<div class="btn-row"><button class="btn tonal" data-act="exportData">백업 파일 저장</button></div></section>';
    if (lowOf(x)) h += '<section class="card warn-card" id="nat-low"><h2>폰의 빈 공간이 모자랍니다</h2><p>' + gb(x.free) + ' 남았습니다. ' + (nat().os === 'ios' ? '다 차면 녹음이 멈춥니다. 사진을 지우고 “최근 삭제된 항목”까지 비워 1GB 넘게 남기세요.' : '모자라면 폰이 자료를 지우거나 녹음을 멈출 수 있습니다. 사진을 지우고 휴지통까지 비워 3GB 넘게 남기세요.') + '</p></section>';
    if (x && x.notif === 'no') h += '<section class="card warn-card" id="nat-notif"><h2>알림이 꺼져 있습니다</h2><p>녹음이 멈춰도 폰과 워치로 알리지 못합니다.</p><div class="btn-row"><button class="btn tonal" data-act="natSet" data-v="notif">알림 켜기</button></div></section>';
    if (nat().limited()) h += '<section class="card warn-card" id="nat-bat"><h2>화면을 끄면 녹음이 멈춥니다</h2><p>배터리 사용을 “제한 없음”으로 바꾸세요.</p><div class="btn-row"><button class="btn tonal" data-act="natSet" data-v="bat">배터리 설정 열기</button></div></section>';
    return '<div id="nat-home">' + tie(h) + '</div>';
  };
  // 설정: 설치형 앱 한 줄. x = 폰이 알려 준 것(없으면 아직 묻는 중). 꺼진 것이 있으면 무엇이 안 되는지와 폰 설정으로 가는 단추를 함께 보인다
  V.natCard = function (x) {
    if (!nat()) return '';
    var w = x && x.watch, off = [];
    if (x && x.mic === 'no') off.push(['app', '마이크 켜기', '마이크 사용이 꺼져 있어 녹음할 수 없습니다.']);
    if (x && x.notif !== 'ok') off.push([x.notif === 'ask' ? 'ask' : 'notif', '알림 켜기', '알림이 꺼져 있으면 녹음이 멈췄을 때 폰과 워치로 알리지 못합니다.']);
    if (x && x.bat === 'limited') off.push(['bat', '배터리 설정 열기', '폰이 이 앱의 배터리 사용을 제한하고 있어 화면이 꺼진 동안 녹음이 멈출 수 있습니다. 배터리 사용을 “제한 없음”으로 바꾸세요.']);
    return '<div id="nat-card"><div class="conn"><span class="conn-l">설치형 앱' + (x && x.ver ? ' ' + esc(x.ver) : '') + '</span><span class="conn-v">' +
      (x ? '알림 ' + (x.notif === 'ok' ? '허용됨' : '꺼짐') + ' · 워치 ' + (w && w.pair ? (w.app ? '연결됨' : '연결됨(워치에 앱 없음)') : w === undefined ? '확인 중' : '없음') : '확인 중') + '</span></div>' +
      '<div class="conn"><span class="conn-l">자료의 사본</span><span class="conn-v">' + (NG.kept && NG.kept().at ? U.mdw(NG.kept().at) + ' ' + U.hm(NG.kept().at) : '아직 없음') + '</span></div>' +
      (x && x.free != null ? '<div class="conn"><span class="conn-l">폰의 빈 공간</span><span class="conn-v">' + (lowOf(x) ? '<b class="warn-t">' + gb(x.free) + ' · 모자람</b>' : gb(x.free)) + '</span></div>' : '') +
      off.map(function (o) { return '<div class="btn-col"><p class="hint warn-t">' + o[2] + '</p><button class="btn tonal" data-act="natSet" data-v="' + o[0] + '">' + o[1] + '</button></div>'; }).join('') + '</div>';
  };
  // 받아쓰기가 밀린 수업: 까닭, 언제까지 두는지, 기다리기 어려울 때 할 일. 받아쓰기가 이어지면 저절로 사라진다
  V.queueCard = function () {
    var w = NG.queueSum ? tryFn(NG.queueSum, null) : null; if (!w || (!w.les && !w.lost)) return '';
    return '<section class="card warn-card" id="q-card"><h2>' + (w.les ? '받아쓰기를 기다리는 수업 ' + w.les + '개' : '녹음 일부가 지워진 수업 ' + w.lost + '개') + '</h2>' +
      (w.les ? '<p>' + (S.sttErr ? esc(S.sttErr) + ' ' : '') + '남은 녹음 ' + w.n + '구간은 이 폰에 3일까지 두고, 앱을 열어 두면 이어서 받아씁니다.</p>' : '') +
      (w.les && w.lost ? '<p>녹음 일부가 지워진 수업도 ' + w.lost + '개 있습니다.</p>' : '') +
      (S.sessions.some(function (s) { return s.status === 'draft'; }) ? tie('<p>' + (w.les ? '기다리기 어려운 수업은' : '그 수업은') + ' 아래 “검토할 일지”에서 열고 “말로 정리하기”에 글로 적어 주세요.</p>') : '') + '</section>';
  };
  // 저장 서버가 2.0 판인지(PT 앱의 하루 횟수를 골프 앱과 따로 센다)
  function newServer() { var c = has(NG.AI, 'caps') ? tryFn(function () { return NG.AI.caps(); }, null) : null; return !!(c && c.stt && Number(c.stt.v) >= 2); }
  // 업데이트한 폰에 한 번만 보이는 안내. 처음 쓰는 폰에는 나오지 않는다(처음 설정을 마칠 때 본 것으로 적는다).
  // 2.0·2.1 의 안내를 이미 본 폰에는 그 뒤에 더해진 것(MAI 받아쓰기, 받아쓰기 비교)만, 그것이 되는 서버가 올라온 뒤에 보인다.
  function cmpReady() { var c = has(NG.AI, 'caps') ? tryFn(function () { return NG.AI.caps(); }, null) : null; return !!(c && c.stt && Array.isArray(c.stt.cmp) && c.stt.cmp.length); }
  function maiOn() { return (sttSt().order || [])[0] === 'mai'; }
  // 본 줄까지만 본 것으로 적는다: MAI 줄은 그 서버가 올라온 뒤에 따로 나온다. 이미 본 것보다 앞으로 되돌리지 않는다(서버의 답이 오기 전에 확인을 누를 수 있다)
  V.newsVer = function () { var v = maiOn() ? NEWS : cmpReady() ? '2.1' : '2.0', l = ['2.0', '2.1', NEWS]; return l.indexOf(S.set.news) > l.indexOf(v) ? S.set.news : v; };
  function newsCard() {
    var seen = S.set.news === NEWS, old = !seen && !inL(['2.0', '2.1'], S.set.news), cmp = !seen && cmpReady() && S.set.news !== '2.1', mai = !seen && maiOn();   // 비교 화면은 2.1 의 안내에 이미 있었다
    var app = !inL(['2.2.1', '2.2.1+', '2.2.2', NEWS_APP], S.set.newsApp);   // 앱만 바뀐 것은 서버와 상관없이 보인다. 본 판을 따로 적는다
    var auto = !inL(['2.2.2', NEWS_APP], S.set.newsApp) && lookOn();    // 일지 확인과 운동 이름 모으기: 그것을 받는 서버가 올라온 뒤에
    var now = !inL(['2.2.1+', NEWS_APP], S.set.newsApp), dark = now && !nat();   // 말로 고치기 · 화면 어둡게, 비어 있던 시각, 사파리 수업의 알림
    if ((!old && !cmp && !mai && !app && !auto && !now) || !S.members.some(function (m) { return !m.sample; })) return '';
    // 가장 최근 것만 펴 두고, 그 앞의 것은 접는다
    var late = (now ? '<li>AI가 찾은 운동의 이름이나 숫자가 다르면 카드의 “고치기”를 누르고 말로 고치세요. 맞을 만한 이름도 아래에 나와서 눌러도 됩니다.</li>' +
        '<li>수업을 마친 뒤에는 화면을 끄거나 다른 앱을 써도 AI 정리가 끝까지 됩니다. AI 정리 칸에 나가도 된다고 적혀 있을 때 나가세요.</li>' +
        (midOn() ? '<li>수업 중에도 AI가 받아쓴 글을 읽고, 지금까지 알아들은 운동을 녹음 칸에 보여 줍니다. 이름을 알아듣지 못했다고 나오면 운동 이름을 한 번 더 또렷이 말해 주세요.</li>' : '') : '') +
      (dark ? '<li>수업 중에 화면을 끄면 녹음이 끊길 수 있습니다. 화면을 끄는 대신 녹음 칸의 “화면 어둡게”를 누르세요. 화면이 까맣게 되고 앱의 버튼이 눌리지 않으며, 녹음은 그대로 이어집니다.</li>' +
        '<li>녹음이 비어 있던 시간이 있으면 검토 화면 맨 위에 몇 시부터 몇 시까지인지 나옵니다.</li>' +
        (ui.saf && farOn() ? '<li>사파리에서 하는 수업의 녹음이 멈추면 아이폰과 애플워치로 알립니다. 홈 화면에 추가한 앱에서 알림을 켜 두었으면 따로 할 일이 없습니다. 켜져 있는지는 설정의 “녹음 끊김 알림”에서 보세요.</li>' : '') : '');
    var past = (!old ? '' :
      '<li>수업이 끝나면 AI가 찾은 운동이 나옵니다. 오늘 한 운동이면 “맞음”, 아니면 “아님”을 누르세요. 맞음을 누른 운동만 회원에게 보입니다.</li>' +
      '<li>받아쓴 글이 부족하면 “말로 정리하기”를 누르고 오늘 한 운동을 30초쯤 말하세요. 그 말로 일지를 채웁니다.</li>' +
      '<li>내용이 비었거나 틀리게 나간 지난 일지는 그 수업을 열고 “일지 다시 고치기”를 누르면 고칠 수 있습니다. 회원에게 보낸 주소는 그대로입니다.</li>' +
      '<li>무선 마이크는 수업 전에 설정의 “고르기·시험”에서 8초 동안 점검할 수 있습니다.</li>' +
      (newSttOn() && !mai ? '<li>더 정확한 받아쓰기는 새 동의서에 서명한 회원부터 씁니다. 회원 화면의 동의 상태에서 다시 받을 수 있습니다.</li>' : '')) +
      (app ? '<li>수업은 운동 목록이 빈 채로 시작합니다. 지난번에 세운 계획은 수업 화면의 “지난번에 세운 계획 보기”에 따로 있고, “넣기”를 누른 운동만 들어갑니다.</li>' +
        '<li>AI가 찾은 운동은 수업에서 한 순서대로 나옵니다. 횟수와 세트 수는 운동을 시작하면서 말한 대로 적습니다.</li>' +
        '<li>적어 둔 횟수가 틀린 회원은 회원 화면 위쪽의 “횟수 고치기”에서 바로잡으세요.' + (!NG.Cnt.ready() ? '' : NG.Cnt.admin() ? ' 다른 선생님이 고치면 대표님에게 승인 요청이 옵니다. 이 화면이나 설정의 “횟수 관리”에서 승인하세요. 횟수 관리에서 “요청 알림”을 켜 두면 앱을 닫아 두어도 알림이 옵니다.' : ' 이유를 적어 보내면 대표님이 승인한 뒤에 바뀝니다.') + '</li>' +
        '<li>회원 목록에는 유효회원만 나옵니다. 등록한 횟수를 모두 진행한 회원은 “만료회원” 폴더로 들어가고, 재등록하면 돌아옵니다. 그만둔 회원은 회원 화면 맨 아래의 “만료회원으로 옮기기”로 치워 두세요.</li>' : '') +
      (auto ? '<li>운동 목록에 없는 이름도 앱이 기억합니다. 운동을 “직접 추가”하거나 “고치기”로 이름을 고친 뒤 일지를 확정하면, 다음 수업부터 모든 선생님 폰에서 받아쓰기와 AI 정리가 그 이름을 알아듣습니다. 따로 등록할 것은 없습니다.</li>' +
        '<li>동의 문구가 ' + L.CONSENT_VER + '판으로 바뀌었습니다. 새로 서명한 회원의 수업은 이름을 뺀 받아쓴 글과 일지를 30일 동안 저장 서버에 두고, 맞게 적혔는지 대표님과 AI가 확인합니다. 수업을 시작할 때 서명을 한 번 더 받아 주세요.</li>' : '') +
      (mai ? '<li>받아쓰기를 더 정확한 엔진(Microsoft MAI)으로 바꿨습니다. 새 동의서에 서명한 회원부터 씁니다. 수업을 시작할 때 서명을 한 번 더 받아 주세요.</li>' : '') +
      (cmp ? '<li>어떤 받아쓰기 엔진이 나은지 직접 비교할 수 있습니다. 설정 → 마이크 → “받아쓰기 비교”에서 화면의 글을 읽으면 같은 녹음을 여러 엔진이 받아쓴 결과가 나란히 나옵니다.</li>' : '');
    var ol = function (x) { return '<ol class="help">' + tie(x) + '</ol>'; };
    return '<section class="card news" id="news"><h2>이번 업데이트에서 달라진 점</h2>' + ol(late || past) + (late && past ? '<div class="folds">' + fold('news', '그 전에 달라진 점', past.split('<li>').length - 1 + '가지', ol(past)) + '</div>' : '') +
      '<div class="btn-row"><button class="btn tonal" data-act="newsOk">확인했습니다</button><a class="btn ghost" href="#/help">사용법 보기</a></div></section>';
  }
  V.newsCard = newsCard;
  function midOn() { return tryFn(function () { return NG.AI.midV() > 0; }, false); }   // 수업 중간 정리를 받는 서버인가
  function jobOn() { return tryFn(function () { return NG.AI.jobV() > 0; }, false); }   // 앱을 나가도 정리를 이어받는 서버인가
  var NEWS = V.NEWS = '2.2', NEWS_APP = V.NEWS_APP = '2.2.3';
  function farOn() { return tryFn(function () { return NG.AI.pushV() > 1; }, false); }   // 사파리에서 하는 수업을 지켜보다 다른 앱으로 알릴 줄 아는 서버인가
  V.newsAppVer = function () { return lookOn() || inL(['2.2.2', NEWS_APP], S.set.newsApp) ? NEWS_APP : '2.2.1+'; };   // 본 데까지만 본 것으로 적는다(위의 newsVer 와 같은 까닭). 2.2.1+ 는 2.2.3 의 것은 보았고 서버가 있어야 하는 2.2.2 의 것은 아직 보지 못한 폰
  // 숫자 넷: 오늘 · 이번 주(월요일부터) · 이번 달에 끝낸 수업, 유효회원. 아직 검토하지 않은 수업도 한 수업이므로 센다
  function statStrip() {
    var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var wk = d0 - ((now.getDay() + 6) % 7) * 86400000, mo = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    var did = S.sessions.filter(function (s) { return s.status !== 'live' && !s.imp; });
    var c = function (t) { return did.filter(function (s) { return s.startAt >= t; }).length; };
    var d = M.dirs(), mem = M.activeMembers().filter(function (m) { return !m.sample && d[m.id] === 'on'; }).length;
    return '<section class="stats">' + [[c(d0), '오늘'], [c(wk), '이번 주'], [c(mo), '이번 달'], [mem, '유효회원']].map(function (x) { return '<div class="st"><span class="st-n">' + x[0] + '</span><span class="st-l">' + x[1] + '</span></div>'; }).join('') + '</section>';
  }
  // 진행 중인 수업: 칸 전체를 누르면 수업 화면으로 간다(app.js 가 녹음 상태가 바뀔 때마다 다시 그리고, 시계만 1초마다 고친다).
  // 녹음이 멈췄으면 시계보다 그 말이 크다. 처음부터 녹음하지 않는 수업은 경고가 아니므로 조용히 적는다: 늘 켜져 있는 경고는 진짜 경고를 가린다
  V.lessonCard = function (live) {
    var m = M.member(live.memberId) || { name: '' }, on = rc('isOn', false) === true && ui.recSid === live.id, tap = on && rc('needTap', false) === true, cut = on ? cutText() : '', code = cut ? nat().cutCode() : '';
    var sec = Math.max(0, (Date.now() - live.startAt) / 1000), tot = (M.plannedEnd(live) - live.startAt) / 1000, why = cut && code !== 'err' ? cut.match(/^([^.]*)\.?\s*([\s\S]*)$/) : ['', '녹음이 멈췄습니다', ''];
    if (why[1].length > 30) why = ['', '녹음이 멈췄습니다', cut];   // 까닭이 길면 큰 글은 짧게 두고 까닭은 그 밑에 적는다
    var clock = '<b id="live-el">' + U.clock(sec) + '</b>', of = '/ ' + U.clock(tot), head = function (r) { return '<span class="lc-h"><b class="lc-n">' + esc(m.name) + '</b><span class="lc-s">' + r + '</span></span>'; };
    var bad = !on ? (live.rec ? ['녹음이 꺼졌습니다', '', '눌러서 이어가기'] : null) : tap || cut ? [why[1], why[2], !tap ? '수업 화면으로' : inL(['perm', 'bat'], code) ? '눌러서 폰 설정 열기' : '눌러서 이어가기'] : null;
    return '<a class="card live-card' + (bad ? ' off' : '') + '" id="lesson-now" href="#/lesson/' + esc(live.id) + '"' + (tap ? ' data-act="recHeal"' : '') + '>' +
      (bad ? head(clock + ' ' + of) + '<span class="lc-w">' + esc(bad[0]) + '</span>' + (bad[1] ? '<span class="lc-p">' + tie(esc(bad[1])) + '</span>' : '') + '<span class="lc-go">' + bad[2] + '</span></a>'
        : head('<i class="dot' + (on ? ' live pulse' : '') + '"></i>' + (on ? '녹음 중' : M.recOk(m) ? '녹음 꺼짐' : '녹음 안 함')) + '<span class="lc-t fit">' + clock.replace('<b', '<b class="fit-n"') + '<span class="lc-of"><small>경과</small>' + of + '</span></span><span class="bar" style="--p:' + Math.min(1, sec / tot).toFixed(4) + ';--d:' + Math.max(0, Math.round(tot - sec)) + 's"><i></i></span></a>');
  };
  // 수업 시작 단추: 큰 것은 50분, 아래는 나머지 길이(M.LENS). id 회원(오늘 화면에서는 다음 창에서 고른다)
  function startBtns(act, id, live) {
    var at = function (v) { return ' data-act="' + act + '"' + (id ? ' data-id="' + id + '"' : '') + ' data-v="' + v + '"'; }, l = M.LENS, who;
    // 수업 중에는 새 수업을 시작할 수 없다: 그 수업으로 가는 길을 둔다
    if (live) { who = M.member(live.memberId) || { name: '' }; return '<a class="btn tonal big wide" href="#/lesson/' + esc(live.id) + '">' + (live.memberId === id ? '' : esc(who.name) + ' ') + '수업 화면으로</a>'; }
    return '<div class="start-btns"><button class="go"' + at(l[0]) + '><span><b>' + l[0] + '</b>분</span> <span>수업 시작</span></button><div class="go-row">' +
      l.slice(1).map(function (v) { return '<button class="btn"' + at(v) + ' aria-label="' + v + '분 수업 시작"><b>' + v + '</b>분</button>'; }).join('') + '</div></div>';
  }
  // 검토할 일지: 한 건이면 그 줄이 곧 제목이다. 여러 건이면 세 줄까지 보이고 나머지는 기록 화면에서 본다
  function draftCard() {
    var l = S.sessions.filter(function (s) { return s.status === 'draft'; }).sort(function (a, b) { return b.startAt - a.startAt; }), s = l[0], m;
    if (!s) return '';
    if (l.length === 1) {
      m = M.member(s.memberId) || { name: '(삭제된 회원)' };
      return '<section class="card"><a class="todo nx" href="#/review/' + s.id + '"><b>1</b><span class="row-main"><span class="row-t">검토할 일지</span>' + facts([esc(m.name) + badge(m), dayOf(s.startAt) + ' ' + U.hm(s.startAt)].concat(sesTodo(s))) + '</span></a></section>';
    }
    return '<section class="card"><div class="card-h"><h2>검토할 일지</h2><span class="count warn">' + l.length + '</span></div><div class="rows">' + l.slice(0, 3).map(function (x) { return sesRow(x, 'todo'); }).join('') + '</div>' +
      (l.length > 3 ? '<a class="more" href="#/log" data-act="logGo" data-v="draft">나머지 ' + (l.length - 3) + '개 보기</a>' : '') + '</section>';
  }
  // 세 수업만 보인다. 확정한 뒤에 글이 더 온 수업은 그 밖이어도 두 주 동안 보인다: 회원이 받은 일지에 빠진 글이 있다
  function recentCard() {
    var late = Date.now() - 14 * 86400000, l = S.sessions.filter(function (s) { return s.status === 'done' && !s.imp; }).sort(function (a, b) { return b.startAt - a.startAt; }).filter(function (s, i) { return i < 3 || (s.txLate && s.startAt > late); });
    return l.length ? '<section class="card"><div class="card-h"><h2>최근 확정한 수업</h2></div><div class="rows">' + l.map(function (s) { return sesRow(s); }).join('') + '</div><a class="more" href="#/log" data-act="logGo" data-v="all">기록 전체 보기</a></section>' : '';
  }
  // 적게 남은 회원부터. 다 쓴 회원은 만료회원 폴더에 있다
  function lowCard() {
    var d = M.dirs(), l = M.activeMembers().filter(function (m) { var p = d[m.id] === 'on' && M.pack(m.id); return p && p.total > 0 && p.remain <= 3; }).sort(function (a, b) { return M.pack(a.id).remain - M.pack(b.id).remain; });
    var rows = function (x) { return '<div class="rows">' + x.map(function (m) { return memberRow(m, '', 'on', true); }).join('') + '</div>'; };
    return l.length ? '<section class="card"><div class="card-h"><h2>남은 횟수 3회 이하</h2><span class="count" data-u="명">' + l.length + '</span></div>' + rows(l.slice(0, 5)) + (l.length > 5 ? fold('low', '나머지 ' + (l.length - 5) + '명', '', rows(l.slice(5))) : '') + '</section>' : '';
  }
  // 차례: 진행 중인 수업 → 꼭 알아야 할 것 → 지금 누를 것 → 답할 것과 한 번만 할 일 → 밀린 것 → 숫자와 지난 것 → 달라진 점. 비어 있는 칸은 그리지 않는다
  V.home = function () {
    var live = M.live(), any = S.members.length > 0, html = topMain('오늘', '<span class="who">' + esc(S.set.trainer || '') + '</span>', U.dayk(Date.now())) + '<main class="page">';
    var warn = function (t, p) { return '<section class="card warn-card"><h2>' + t + '</h2><p>' + tie(p) + '</p></section>'; };
    if (live) html += V.lessonCard(live);
    if (ui.inapp) html += warn('카카오톡 안에서 열렸습니다', '녹음이 되지 않을 수 있습니다. 오른쪽 위 메뉴의 “다른 브라우저로 열기”를 누르세요.');
    if (NG.DB.memOnly) html += nat() ? warn('자료를 저장하지 못하고 있습니다', '앱을 닫으면 방금 넣은 자료가 사라집니다. 폰의 빈 공간을 먼저 비우고 앱을 다시 여세요.')
      : warn('저장이 안 되는 브라우저입니다', '이 화면을 닫으면 자료가 사라집니다. 크롬이나 사파리의 일반 창에서 여세요.');
    html += V.natHome();
    if (!live) html += '<section class="card">' + (any ? startBtns('pickMember', '') : '<h2>먼저 회원을 추가하세요.</h2><button class="btn primary big wide" data-act="memberForm">새 회원 추가</button>') + '</section>' +
      reqCard() + moveCard() + bringCard() + al('ownHome');   // 수업 중에는 가리지 않는다
    html += al('homeCard') + '<div id="q-wait">' + V.queueCard() + '</div>' + draftCard() + crCard() + ibInbox() + lowCard() + (any ? statStrip() : '') + recentCard();
    return html + (live ? '' : newsCard()) + '</main>' + tabs('home');
  };

  // ---------- 회원 목록 ----------
  // dir = 연 폴더('done' 만료회원 · 'ib' 인바디 등록), 없으면 유효회원과 폴더들
  V.members = function (dir) {
    var q = dir ? ui.dq : ui.q, find = S.members.length ? '<label class="fld find"><span>' + (dir ? '이 폴더에서 찾기' : '회원 검색') + '</span><input type="search" data-inp="q" value="' + esc(q) + '" placeholder="이름 또는 초성" autocomplete="off"></label>' : '';
    return (dir ? topSub(DIRS[dir], '#/members', '<span class="count" data-u="명">' + dirLists('')[dir].length + '</span>') : topMain('회원', '<button class="btn sm" data-act="memberForm">' + IC.plus + '회원 추가</button>')) +
      '<main class="page"><section class="card">' + find + (dir === 'ib' ? '<p class="hint dir-note">이미 있는 회원이면 열어서 옮기세요.</p>' : '') + '<div id="mlist">' + V.memberListHtml(q, '', dir, !!dir) + '</div></section></main>' + tabs('members');
  };

  // ---------- 회원 상세 ----------
  function consentRows(m) {
    var c = m.consent, was = m.consentWas, shots = !c && !m.rid && has(NG.Live, 'shots') ? NG.Live.shots(m.id) : 0;
    var left = shots ? '<p class="hint warn-t">이 회원의 사진·영상 ' + shots + '개가 저장 서버에 남아 있습니다.</p><button class="link danger" data-act="shotsDel" data-id="' + esc(m.id) + '">사진·영상 지우기</button>' : '';
    if (!c && was) {
      return '<p class="empty">회원이 동의를 철회했습니다(' + U.ymd(was.offAt) + ' ' + U.hm(was.offAt) + '). 다시 동의를 받기 전에는 녹음과 AI 정리를 하지 않고, 사진·영상을 찍지 않습니다. 수업 확인은 회원 서명, 종이 서명, 트레이너 확인 가운데 하나로 남깁니다.</p>' +
        '<dl class="kv"><div><dt>예전 동의</dt><dd>' + U.ymd(was.at) + (was.sig ? ' · 서명 보관' : '') + '</dd></div></dl>' +
        (m.rid ? '<p class="hint warn-t">예전에 만든 운동일지 주소가 아직 열려 있습니다.</p><button class="link danger" data-act="liveOff" data-id="' + esc(m.id) + '">주소 끄기</button>' : '') + left;
    }
    if (!c) return '<p class="empty">아직 동의를 받지 않았습니다. 동의 전에는 녹음과 AI 정리를 하지 않고, 사진·영상을 찍지 않습니다. 수업 확인은 회원 서명, 종이 서명, 트레이너 확인 가운데 하나로 남깁니다.</p>' + left;
    var yn = function (v) { return v ? '<b class="ok">동의</b>' : '<b class="off">미동의</b>'; };
    return '<dl class="kv"><div><dt>수업 녹음과 글 기록</dt><dd>' + yn(c.rec) + '</dd></div><div><dt>건강 관련 내용 기록</dt><dd>' + yn(c.health) + '</dd></div><div><dt>수업 자동 확인</dt><dd>' + yn(c.auto) + '</dd></div>' +
      '<div><dt>동의 일자</dt><dd>' + U.ymd(c.at) + (c.sample ? ' (샘플)' : c.sig ? ' · 서명 보관' : '') + '</dd></div></dl>' +
      '<div class="tog"><span>사진·영상 찍지 않음<small>동의서에 서명했지만 촬영은 원하지 않는 회원이면 켭니다. 이 회원의 수업에서 카메라가 열리지 않습니다.</small></span><button class="switch' + (m.noMedia ? ' on' : '') + '" data-act="noMedia" data-id="' + esc(m.id) + '" role="switch" aria-checked="' + !!m.noMedia + '"><i></i></button></div>' +
      csOldHint(m) +
      '<button class="link danger" data-act="csOff" data-id="' + esc(m.id) + '">동의 철회</button>';
  }
  // 녹음 동의가 없어 AI로 정리하지 않는 일지인가(동의 전, 또는 철회한 뒤)
  function noCs(s) {
    var m = M.member(s.memberId);
    return !s.imp && !(m && m.consent && m.consent.rec) && (s.status !== 'done' || s.aiState === 'nocs');
  }
  V.OLD_CONSENT = '동의 문구가 바뀌었습니다(회원 전용 운동일지 주소, 받아쓰기 업체 추가). 이 회원은 예전 문구로 서명했으니 새 문구로 다시 받아 주세요. 다시 받기 전까지는 예전 문구대로 동작하고, 운동일지는 수업마다 따로 링크로 보내며, 녹음은 기존 받아쓰기로 기록합니다.';
  // 저장 서버가 일지 확인 기록(look.js)을 받는가
  function lookOn() { return has(NG.AI, 'lookV') && !!tryFn(function () { return NG.AI.lookV(); }, 0); }
  function wordsOn() { return has(NG.AI, 'wordsV') && !!tryFn(function () { return NG.AI.wordsV(); }, 0); }
  // 앞선 판으로 서명한 회원에게 새 문구로 다시 받으라는 안내. 4판과 5판 회원은 새 받아쓰기와 일지 확인 말고는 달라지는 것이 없으니, 서버가 그것을 할 수 있을 때만 말한다
  function csOldHint(m) {
    var gain = sttGain(m), t = M.sttNewOk(m) ? (gain ? V.OLD_CONSENT4 : M.lookAsk(m) && lookOn() ? V.OLD_CONSENT5 : '') : !M.consentOld(m) ? '' : !M.liveLogOk(m) ? V.OLD_CONSENT : gain ? V.OLD_CONSENT4 : V.OLD_CONSENT4B;
    return t ? '<p class="hint' + (t === V.OLD_CONSENT ? ' warn-t' : '') + '">' + t + '</p>' : '';
  }
  var CS_NEW = '동의 문구가 ' + L.CONSENT_VER + '판으로 바뀌었습니다';
  V.OLD_CONSENT4 = CS_NEW + '(받아쓰기 업체와 일지 확인 추가). 새 문구로 다시 받으면 정확도가 높은 새 받아쓰기로 기록합니다. 다시 받기 전까지는 기존 받아쓰기로 기록합니다.';
  V.OLD_CONSENT4B = CS_NEW + '(받아쓰기 업체와 일지 확인 추가). 편할 때 새 문구로 다시 받아 주세요. 그 전에도 수업과 녹음은 지금처럼 합니다.';
  V.OLD_CONSENT5 = CS_NEW + '(일지 확인 추가). 새 문구로 다시 받으면 이 회원의 일지가 맞게 적혔는지 자동으로 확인합니다. 그 전에도 수업과 녹음은 지금처럼 합니다.';
  // 올해 날짜는 월/일(요일), 다른 해는 연-월-일
  // 날짜: 열 달 안이면 "12/29(화)", 그보다 오래됐으면 해까지 적는다(해가 바뀌어도 지난주 수업이 길게 적히지 않게)
  function near(at) { return Math.abs(Date.now() - at) < 300 * 86400000; }
  function dOf(at) { return near(at) ? U.mdw(at) : U.ymd(at); }
  // 좁은 숫자 칸용: 요일을 뺀 월/일(다른 해는 두 자리 연도까지)
  function dShort(at) { var d = new Date(at); return (near(at) ? '' : String(d.getFullYear()).slice(2) + '/') + (d.getMonth() + 1) + '/' + d.getDate(); }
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
    plan = L.planShow(plan); var items = plan ? plan.items : [];
    if (!plan) return '<p class="empty">수업 일지를 확정하면 다음 수업 계획이 여기에 저장됩니다. 다음 수업 화면에서 참고로 볼 수 있습니다.</p>';
    return (plan.focus ? '<p class="focus">초점: ' + esc(plan.focus) + '</p>' : '') + (items.length ? '<ol class="plan">' + items.map(function (it) {
      return '<li><span class="p-n">' + esc(it.name) + '</span><span class="p-v">' + esc(L.planItemText(it)) + '</span>' + (it.note ? '<span class="p-s">' + esc(it.note) + '</span>' : '') + '</li>';
    }).join('') + '</ol>' : '');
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
  // 번호와 이름이 다 맞아서 넣은 것이 아닌 인바디: 무엇을 보고 넣었는지(x = IB.links 의 한 줄)
  function ibHow(x) {
    var nms = [x.nm].concat(x.more).filter(Boolean);
    var how = x.by === 't' ? '골라서 넣은 인바디입니다. ' : x.by === 'p' ? '연락처가 같아 넣은 인바디입니다. ' : x.by === 'o' ? '지금 연락처에 없는 번호로 잰 인바디입니다. ' : x.other ? '' : '이름이 같아 넣은 인바디입니다. ';
    if (x.other || nms.length > 1) return how + '인바디에 적힌 이름은 ' + nms.join(', ') + (x.by === 'p' ? '입니다.' : x.tail ? ', 번호는 끝자리가 ' + x.tail + '입니다.' : '이고 번호는 없습니다.');
    return how + (x.tail ? '인바디에 넣은 번호는 끝자리가 ' + x.tail + '입니다.' : x.nm ? '인바디에 넣은 번호는 없습니다.' : '인바디에 이름과 번호가 없습니다.');
  }
  // 그 줄과, 다른 사람의 것일 때 옮길 길
  function ibLine(m, x) { return '<p class="hint ib-who">' + esc(ibHow(x)) + ' <button class="link" data-act="ibNo" data-id="' + esc(m.id) + '" data-v="' + esc(x.v) + '">다른 사람 것이면 옮기기</button></p>'; }
  V.ibLine = ibLine;
  // 인바디 칸 맨 위: 그런 줄들. 그 아래에 이름이나 번호가 같은데 따로 등록돼 있는 사람들: 이 회원의 것인지 여기서 고른다
  function ibWho(m) {
    var I = NG.IB; if (!I) return '';
    var l = I.twins(m.id).slice(0, 5);
    return I.links(m).map(function (x) { return ibLine(m, x); }).join('') + (l.length ? '<div class="rows ib-twins">' + l.map(function (x) {
      return '<div class="row ib-row"><span class="row-main"><span class="row-t">' + (x.nm ? esc(x.nm) + ' 인바디가 따로 있습니다' : '같은 이름의 인바디가 따로 있습니다') + '</span><span class="row-s">' + (x.tail ? '번호 끝자리 ' + esc(x.tail) : '번호 없음') + ' · 측정 ' + x.n + '건 · 최근 ' + esc(x.last) + '</span></span>' +
        '<span class="row-r ib-act"><button class="btn tonal sm" data-act="ibTwin" data-id="' + esc(m.id) + '" data-v="' + esc(x.id) + '">이 회원에게 넣기</button><button class="link" data-act="ibApart" data-id="' + esc(m.id) + '" data-v="' + esc(x.id) + '">다른 사람</button></span></div>';
    }).join('') + '</div>' : '');
  }
  function inbodyHtml(m) {
    var list = M.inbodyOf(m.id), html = ibWho(m);
    if (!list.length) return html + '<p class="empty">인바디 기록이 없습니다.</p>';
    var cur = list[list.length - 1], prev = list.length > 1 ? list[list.length - 2] : null, first = list[0];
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
  function ledgerLabel(l) { return l.type === 'add' ? '등록' : l.type === 'use' ? '수업 차감' : l.type === 'prior' ? '이전 진행' : l.type === 'fix' ? '고침' : l.type === 'undo' ? '차감 취소' : '정정'; }
  // 횟수 칸: 남은 횟수가 바뀐 만큼. 고친 줄은 고치기 앞뒤의 남은 횟수로, 고친 수에 들어 있던 수업의 취소는 +1 로 보인다
  function ledgerQty(l) { var n = l.type === 'fix' && l.was && l.to ? l.to.r - l.was.r : l.type === 'undo' ? 1 : l.qty; return n > 0 ? '+' + n : l.type === 'fix' && !n ? '-' : n; }
  // 횟수를 고친 줄은 고치기 앞뒤의 수, 이유, 고친 사람을 함께 보인다
  function ledgerNote(l) {
    if (l.type !== 'fix' || !l.was || !l.to) return l.note || '';
    var o = [['t', '전체'], ['u', '진행']].filter(function (k) { return l.was[k[0]] !== l.to[k[0]]; });
    if (!o.length) o = [['r', '남은']];
    return o.map(function (k) { return k[1] + ' ' + l.was[k[0]] + '→' + l.to[k[0]] + '회'; }).join(', ') + (l.note ? ' · ' + l.note : '') + (l.by ? ' · ' + l.by : '') + (l.ok ? ' · 대표님 승인' : '');
  }
  // 고치기 앞뒤의 횟수(글자). 앞뒤가 같은 칸은 빼고, 둘 다 같으면 ''
  function cntDiff(was, to) {
    return [['t', '전체'], ['u', '진행']].filter(function (k) { return was && to && was[k[0]] !== to[k[0]]; }).map(function (k) { return k[1] + ' ' + was[k[0]] + '회 → ' + to[k[0]] + '회'; });
  }
  function when(at) { return U.mdw(at) + ' ' + U.hm(at); }
  // ---- 횟수 승인(count.js) ----
  // 대표에게 보낸 요청 하나(m.cr)의 지금 상태. 승인되기 전에는 고치기 전 횟수가 그대로 쓰인다
  function crState(c) {
    return c.st === 'no' ? ['warn', '거절됨'] : c.st === 'bad' ? ['warn', '보내지 못함'] : NG.Cnt.queued(c.id) ? ['warn', '보내기 전'] : ['', '승인 대기'];
  }
  function crBox(m) {
    var c = m.cr; if (!c) return '';
    var off = c.st !== 'wait', wait = !off && NG.Cnt.queued(c.id);
    return '<div class="cr"><p class="cr-t">' + (c.st === 'no' ? '대표님이 횟수 변경을 거절했습니다' : c.st === 'bad' ? '횟수 변경 요청을 보내지 못했습니다' : '횟수 변경 · 대표님 승인 대기') + '</p>' +
      '<p class="cr-n">' + (cntDiff(c.row.was, c.row.to).join('<br>') || '남은 횟수 ' + c.row.was.r + '회 → ' + c.row.to.r + '회') + '</p>' +
      '<p class="hint">' + (c.st === 'no' ? '거절한 이유: ' + (c.re ? esc(c.re) : '적혀 있지 않습니다.') : c.st === 'bad' ? '저장 서버가 이 요청을 받지 않았습니다. 횟수와 이유를 확인하고 다시 보내세요.' :
        wait ? '아직 보내지 못했습니다. 인터넷이 이어지면 앱이 저절로 보냅니다.' : when(c.row.at) + '에 보냈습니다. 승인되면 이 화면의 횟수가 저절로 바뀝니다. 그 전에도 수업은 평소대로 하세요.') + '</p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="crOff" data-id="' + m.id + '">' + (off ? '확인' : '요청 거두기') + '</button>' + (off ? '<button class="btn tonal" data-act="countForm" data-id="' + m.id + '">다시 요청</button>' : '') + '</div></div>';
  }
  // 첫 화면(트레이너): 답을 기다리거나 거절된 요청이 있는 회원
  function crCard() {
    var l = S.members.filter(function (m) { return m.cr; }); if (!l.length) return '';
    return '<section class="card"><div class="card-h"><h2>보낸 횟수 변경 요청</h2><span class="count">' + l.length + '</span></div><div class="rows">' + l.map(function (m) {
      var x = crState(m.cr);
      return '<a class="row" href="#/member/' + m.id + '"><span class="row-main"><span class="row-t">' + esc(m.name) + '</span><span class="row-s">' + (cntDiff(m.cr.row.was, m.cr.row.to).join(', ') || '남은 횟수') + '</span></span><span class="row-r ' + x[0] + '">' + x[1] + '</span></a>';
    }).join('') + '</div></section>';
  }
  // 대표: 답할 요청들. 이 화면에서 답한 것(ui.cntAns)은 화면을 떠날 때까지 제자리에 둔다: 줄이 올라오면 다음 줄의 단추를 잘못 누른다
  function reqList() { return NG.Cnt.all().filter(function (x) { return x.st === 'wait' || (ui.cntAns || {})[x.id]; }); }
  function reqRow(x) {
    var a = (ui.cntAns || {})[x.id], id = esc(x.id);
    return '<div class="cq"><p class="cq-h"><b>' + esc(x.n) + '</b><span>' + esc(x.u) + ' · ' + when(x.rv) + '</span></p><p class="cr-n">' + (cntDiff(x.was, x.to).join('<br>') || '남은 횟수만 바로잡음') + '</p><p class="hint">이유: ' + esc(x.why) + '</p>' +
      '<div class="btn-row">' + (a && x.st !== 'wait' ? '<p class="cq-a">' + (x.st === 'no' ? '거절했습니다.' : '승인했습니다.') + '</p>' :
        '<button class="btn ghost" data-act="cntNo" data-id="' + id + '"' + (a ? ' disabled' : '') + '>거절</button><button class="btn primary" data-act="cntYes" data-id="' + id + '"' + (a ? ' disabled' : '') + '>' + (a ? '보내는 중' : '승인') + '</button>') + '</div></div>';
  }
  function reqCard() {
    var l = NG.Cnt.admin() ? reqList() : [], n = l.filter(function (x) { return x.st === 'wait'; }).length; if (!l.length) return '';
    return '<section class="card" id="cnt-req"><div class="card-h"><h2>횟수 승인 요청</h2><span class="count' + (n ? ' warn' : '') + '">' + n + '</span></div>' + l.slice(0, 3).map(reqRow).join('') + '<a class="more" href="#/counts">' + (l.length > 3 ? '모두 보기 (' + n + '건)' : '횟수 관리') + '</a></section>';
  }
  var CNT_K = { fix: '횟수 고침', add: '등록 추가', undo: '차감 취소', conf: '서명도 녹음도 없이 확인', reg: '횟수 처음 적음', del: '회원 삭제', imp: '백업 파일로 바뀜', crm: 'CRM에 맞춤' };
  // 달라진 횟수 한 줄의 내용
  function cntWhat(x) {
    var now = function (p) { return p ? '전체 ' + p.t + '회, 진행 ' + p.u + '회' : ''; };
    return (x.k === 'add' ? ['+' + (x.q || 0) + '회', now(x.to)] : x.k === 'reg' ? [now(x.to)] : x.k === 'del' ? [x.was && x.was.t + x.was.u ? now(x.was) + '이던 회원' : '적은 횟수 없던 회원'] : x.k === 'undo' || x.k === 'conf' ? [x.why, now(x.to)] :
      [cntDiff(x.was, x.to).join(', ') || '남은 횟수만 바로잡음']).filter(Boolean).join(' · ');
  }
  V.cntWhat = cntWhat; V.cntKind = function (x) { return CNT_K[x.k] || ''; }; V.cntDiff = cntDiff; V.cntWhen = when;
  function monthName(back) { return Number(NG.Cnt.ym(back).slice(4)) + '월'; }
  V.counts = function () {
    var C = NG.Cnt, h = topSub('횟수 관리', '#/settings') + '<main class="page">';
    if (!C.admin()) return h + '<section class="card"><p class="empty">대표님 계정에서만 볼 수 있는 화면입니다.</p></section></main>';
    if (!C.heard()) return h + '<section class="card"><p class="empty">' + (ui.cntSt === 'fail' ? '저장 서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.</p><button class="btn tonal" data-act="cntAgain">다시 시도</button>' : '불러오는 중입니다.</p>') + '</section></main>';
    var l = reqList(), n = l.filter(function (x) { return x.st === 'wait'; }).length, late = C.all().filter(function (x) { return x.st === 'ok' && !x.done; }), on = C.locked();
    h += '<section class="card"><h2>횟수 잠그기</h2><div class="tog"><span>대표님 승인을 받아야 고침<small>켜면 다른 선생님이 회원의 횟수를 고칠 때 이유를 적어 요청하고, 여기서 승인해야 바뀝니다. 끄면 이유만 적고 바로 고칩니다. 어느 쪽이든 고친 것은 아래에 남습니다.</small></span><button class="switch' + (on ? ' on' : '') + '" data-act="cntLock" role="switch" aria-checked="' + on + '" aria-label="횟수 잠그기"><i></i></button></div></section>';
    h += '<section class="card" id="cnt-req"><div class="card-h"><h2>승인을 기다리는 요청</h2><span class="count' + (n ? ' warn' : '') + '">' + n + '</span></div>' + (l.length ? l.map(reqRow).join('') : '<p class="empty">기다리는 요청이 없습니다.</p>') +
      (n > 1 ? '<div class="btn-col"><button class="btn tonal" data-act="cntAll">모두 승인 (' + n + '건)</button></div>' : '') +
      (late.length ? '<p class="hint">승인했고 아직 선생님 폰에서 바뀌지 않은 것 ' + late.length + '건: ' + late.slice(0, 5).map(function (x) { return esc(x.n) + '(' + esc(x.u) + ')'; }).join(', ') + (late.length > 5 ? ' 등' : '') + '. 그 선생님이 앱을 열면 바뀝니다.</p>' : '') + '</section>' + al('ownCard');
    var months = ui.cntLog || [], rows = [];
    months.forEach(function (l) { rows = rows.concat(l.slice().sort(function (a, b) { return b.rv - a.rv; })); });
    h += '<section class="card"><div class="card-h"><h2>최근 횟수 변경</h2></div><p class="sub">고친 것 말고도 등록 추가, 차감 취소, 회원 삭제처럼 횟수가 달라지는 일을 모두 적습니다. 누르면 자세히 봅니다.</p>' +
      (rows.length ? '<div class="rows">' + rows.map(function (x) {
        return '<button class="row" data-act="cntRow" data-id="' + esc(x.id) + '"><span class="row-main"><span class="row-t">' + esc(x.n || '이름 없음') + '</span><span class="row-s">' + (CNT_K[x.k] || '') + ' · ' + esc(cntWhat(x)) + '</span><span class="row-s">' + esc(x.u) + ' · ' + when(x.at) + '</span></span></button>';
      }).join('') + '</div>' : '<p class="empty">' + (months.length ? (months.length > 1 ? monthName(months.length - 1) + '부터 ' : '이번 달에 ') + '달라진 횟수가 없습니다.' : ui.cntSt === 'fail' ? '불러오지 못했습니다. 아래를 눌러 다시 시도하세요.' : '불러오는 중입니다.') + '</p>') +
      (months.length < 13 && (months.length || ui.cntSt === 'fail') ? '<div class="btn-col"><button class="btn ghost" data-act="cntMore">' + (months.length ? monthName(months.length) + ' 기록 보기' : '다시 시도') + '</button></div>' : '') + '</section>';
    return h + '</main>';
  };
  // 설정 화면의 칸(대표 계정에만). 이 칸만 다시 그릴 수 있게 늘 자리를 둔다
  V.cntCard = function () {
    var C = NG.Cnt; if (!C.admin() || !C.ready()) return '<div id="cnt-card" hidden></div>';
    var n = C.all().filter(function (x) { return x.st === 'wait'; }).length;
    return '<section class="card" id="cnt-card"><div class="card-h"><h2>횟수 관리</h2>' + (n ? '<span class="count warn">' + n + '</span>' : '') + '</div><p class="sub">' + (C.locked() ? '다른 선생님이 회원의 횟수를 고치려면 대표님 승인을 받아야 합니다.' : '횟수 잠그기가 꺼져 있습니다. 선생님들이 이유만 적고 바로 고칩니다.') + (n ? ' 기다리는 요청이 ' + n + '건 있습니다.' : '') + '</p>' + al('ownLine') + '<div class="btn-col"><a class="btn tonal" href="#/counts">횟수 관리 열기</a></div></section>';
  };
  // 횟수를 한 번도 적지 않은 회원에게는 고칠 것이 없다
  V.countWord = function (mid) { return S.ledger.some(function (l) { return l.memberId === mid; }) ? '횟수 고치기' : '횟수 적기'; };
  // 회원 전용 운동일지 주소: 한 번 보내면 확정한 수업이 같은 주소에 계속 올라간다
  function liveCard(m) {
    var h = '<section class="card"><div class="card-h"><h2>회원 운동일지 주소</h2></div>';
    if (m.sample) return h + '<p class="empty">보기 예시 회원은 주소를 만들지 않습니다.</p></section>';
    if (!M.liveLogOk(m)) return h + '<p class="sub">새 동의서(3판 이상)를 받은 회원만 씁니다. 그 전에는 수업마다 따로 링크를 보냅니다.</p><a class="btn tonal" href="#/consent/' + m.id + '">새 동의서 받기</a></section>';
    var done = M.sessionsOf(m.id).filter(function (s) { return s.status === 'done'; }).length;
    if (!m.rid || !m.ridSharedAt) {
      return h + '<p class="sub">주소를 한 번 보내 두면, 이후 일지를 확정할 때마다 같은 주소에 새 기록이 올라갑니다. 회원에게 알림은 가지 않습니다.</p>' +
        '<div class="btn-row"><button class="btn tonal" data-act="livePreview" data-id="' + m.id + '"' + (done ? '' : ' disabled') + '>미리보기</button><button class="btn primary" data-act="liveSend" data-id="' + m.id + '"' + (done ? '' : ' disabled') + '>주소 보내기</button></div>' +
        (done ? '' : '<p class="hint">확정한 수업이 하나 이상 있어야 보낼 수 있습니다.</p>') +
        (m.rid ? '<p class="hint">만들어 둔 주소가 있습니다. 공유 창에서 “복사”를 눌러 이미 보냈으면 다시 보내지 않아도 됩니다.</p><button class="link danger" data-act="liveOff" data-id="' + m.id + '">주소 끄기(회원이 그만 받길 원할 때)</button>' : '') + '</section>';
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
    return '<div class="mstats">' + cell(done.length, '확정 수업') + cell(first ? dShort(first) : '-', '첫 수업') + cell(last ? dShort(last) : '-', '최근 수업') + cell(vol ? (vol >= 10000 ? U.fnum(Math.round(vol / 100) / 10) + '톤' : vol.toLocaleString() + 'kg') : '-', '누적 볼륨') + '</div>' +
      (m.src === 'inbody' ? '<p class="hint">' + (m.ibAt ? U.ymd(m.ibAt) + ' ' : '') + (m.ibBranch ? esc(m.ibBranch) + ' ' : '') + '인바디 측정으로 자동 등록한 회원입니다.</p>' : '');
  }
  V.member = function (m) {
    var p = M.pack(m.id), ses = M.sessionsOf(m.id), led = M.ledgerOf(m.id), live = M.live(), dir = M.dirOf(m), over = p.total > 0 && p.remain <= 0;
    var from = ui.mfrom && ui.mfrom.id === m.id ? ui.mfrom.dir : dir === 'on' ? '' : dir;   // 뒤로: 열었던 목록이나 폴더로. 다른 화면에서 왔으면 이 회원이 들어 있는 곳으로
    var html = topSub(esc(m.name) + badge(m) + (dir === 'done' ? '<span class="tag">만료회원</span>' : ''), '#/members' + (from ? '/' + from : ''), '<button class="btn ghost sm" data-act="memberForm" data-id="' + m.id + '">수정</button>');
    html += '<main class="page">';
    var pct = p.total ? Math.max(0, Math.min(100, Math.round(p.used / p.total * 100))) : 0;
    html += '<section class="card remain-card"><div class="card-h"><h2 class="eyebrow">진행한 회차</h2><button class="btn ghost sm" data-act="countForm" data-id="' + m.id + '">' + V.countWord(m.id) + '</button></div><div class="remain-row fit"><span class="remain-n fit-n">' + (p.total || p.used ? p.used : '-') + '</span><span class="remain-of">' + (p.total ? '/ ' + p.total + '회' : '횟수 미등록') + '</span>' +
      (p.total ? '<span class="remain-note' + (p.remain <= 3 ? ' warn' : '') + '">남은 ' + p.remain + '회</span>' : '') + '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div><div class="timer-meta"><span>' + (p.total && p.remain > 0 ? '다음 수업 ' + (p.used + 1) + '회차' : p.total ? '등록 횟수를 다 썼습니다' : '') + '</span><span>등록 ' + p.total + '회</span></div>' + crBox(m) +
      (over ? '<p class="hint end-note">재등록했으면 “등록 추가”를 누르고 결제한 횟수를 더하세요.' + (m.out ? '' : ' 유효회원으로 돌아갑니다.') + '</p><button class="btn tonal wide" data-act="ledgerForm" data-id="' + m.id + '">등록 추가</button>' : '') +
      startBtns('startFor', m.id, live) +
      '<div class="btn-row"><button class="btn tonal" data-act="inbodyForm" data-id="' + m.id + '">인바디 입력</button><a class="btn tonal" href="#/period/' + m.id + '">기간 리포트</a></div>' +
      crmRow(m, p) +
      memberStats(m, ses) +
      '<dl class="kv"><div><dt>목표</dt><dd>' + (m.goal ? esc(m.goal) : '미입력') + '</dd></div>' +
      (m.phone ? '<div><dt>연락처</dt><dd>' + esc(m.phone) + '</dd></div>' : '') + (m.memo ? '<div><dt>메모</dt><dd>' + esc(m.memo) + '</dd></div>' : '') + '</dl></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    if (NG.IB && NG.IB.bare(m)) html += '<section class="card"><p class="sub">인바디 측정으로 저절로 등록된 사람입니다. 이미 있는 회원이면 그 회원에게 옮기세요.</p><button class="btn tonal wide" data-act="ibJoin" data-id="' + esc(m.id) + '">기존 회원에게 옮기기</button></section>';
    html += '<section class="card"><div class="card-h"><h2>동의 상태</h2><a class="btn ghost sm" href="#/consent/' + m.id + '">' + (m.consent ? '다시 받기' : '동의 받기') + '</a></div>' + consentRows(m) + '</section>';
    html += liveCard(m);
    html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2></div>' + planHtml(m.nextPlan) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>수업 기록</h2><span class="count">' + ses.length + '</span></div>' + (ses.length ? '<div class="rows">' + ses.slice(0, 30).map(function (s) { return sesRow(s, true); }).join('') + '</div>' : '<p class="empty">수업 기록이 없습니다.</p>') + '</section>';
    html += exListCard(m, ses);
    html += '<section class="card"><div class="card-h"><h2>인바디</h2><button class="btn ghost sm" data-act="inbodyForm" data-id="' + m.id + '">입력</button></div>' + inbodyHtml(m) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>횟수 내역</h2><button class="btn ghost sm" data-act="ledgerForm" data-id="' + m.id + '">등록 추가</button></div>' +
      (led.length ? '<div class="tbl-wrap"><table class="tbl led"><thead><tr><th>일자</th><th>구분</th><th>횟수</th><th>내용</th></tr></thead><tbody>' + led.filter(function (l, i) { return i < 40 || l.type === 'fix'; }).map(function (l) {   // 고친 줄은 오래되어도 보인다
        return '<tr><td>' + U.ymd(l.at) + '</td><td>' + ledgerLabel(l) + '</td><td>' + ledgerQty(l) + '</td><td>' + esc(ledgerNote(l)) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="empty">적은 횟수가 없습니다. 이 화면 위쪽의 “횟수 적기”에서 전체 등록 횟수와 이미 진행한 횟수를 적으세요.</p>') + '</section>';
    // 회원은 지우지 않고 폴더로 치운다. 횟수를 다 써서 들어간 회원은 재등록하면 저절로 나오므로 단추가 없다
    if (!m.sample && (m.out || dir === 'on')) html += '<section class="card"><p class="sub">' + (m.out ? U.ymd(m.out) + '에 만료회원 폴더로 옮겨 둔 회원입니다. 다시 수업하거나 재등록하면 저절로 유효회원으로 돌아갑니다.' : '그만둔 회원이나 잘못 등록한 회원은 만료회원 폴더로 옮겨 두세요. 수업 기록과 횟수는 그대로 남습니다.') + '</p>' +
      (m.out && over ? '' : '<button class="btn ghost wide" data-act="' + (m.out ? 'memberIn' : 'memberOut') + '" data-id="' + m.id + '">' + (m.out ? '유효회원으로 옮기기' : '만료회원으로 옮기기') + '</button>') + '</section>';
    // 회원을 지우는 하나뿐인 길. 대표 계정에만 있고, 선생님 계정에는 지우는 단추가 어디에도 없다
    if (NG.Auth.isAdmin()) html += '<button class="btn ghost danger wide" data-act="delMember" data-id="' + m.id + '">회원 삭제</button>';
    html += '</main>';
    return html;
  };

  // ---------- 운동 카드(수업 진행·검토 공용) ----------
  function setRow(s, e, st, i) {
    return '<div class="set' + (st.done ? ' done' : '') + '" data-i="' + i + '"><span class="set-n">' + (i + 1) + '</span>' +
      '<input type="text" inputmode="decimal" data-inp="setw" data-s="' + esc(s.id) + '" data-e="' + e.id + '" data-i="' + i + '" value="' + U.fnum(st.w) + '" placeholder="-" aria-label="' + (i + 1) + '세트 무게">' +
      '<input type="text" inputmode="decimal" data-inp="setr" data-s="' + esc(s.id) + '" data-e="' + e.id + '" data-i="' + i + '" value="' + U.fnum(st.r) + '" placeholder="-" aria-label="' + (i + 1) + '세트 횟수">' +
      '<button class="chk' + (st.done ? ' on' : '') + '" data-act="setDone" data-e="' + e.id + '" data-i="' + i + '" aria-label="' + (i + 1) + '세트 완료" aria-pressed="' + (st.done ? 'true' : 'false') + '">' + IC.check + '</button></div>';
  }
  // 최고 기록 꼬리표. 이 회원의 앞선 수업 기록을 넘었을 때만 나온다.
  V.prHtml = function (s, e) {
    if (e.need) return '';   // 확인 전인 AI 제안에는 최고 기록 표시를 붙이지 않는다
    var p = tryFn(function () { return L.prOf(M.sessionsOf(s.memberId), s, e); }, null);
    return p ? '<span class="tag pr">최고 기록 · 이전 ' + esc(p.prevLabel) + '</span>' : '';
  };
  V.volText = function (e) { var v = L.entryVolume(e); return v ? '볼륨 ' + v.toLocaleString() + 'kg' : ''; };
  V.volTotalHtml = function (s) {
    var v = L.sessionVolume(s);
    return v ? '<b>총 볼륨(참고용) ' + v.toLocaleString() + 'kg</b><small>완료한 세트의 무게 × 횟수를 더한 값입니다. 맨몸·시간 운동은 빠집니다.</small>' : '';
  };
  // 근거 문장이 없는 운동: 1.7 이 넣은 것(store.js 의 askOld 가 conf 를 비워 둔다)과 2.0 의 정리가 근거를 대지 못한 것
  V.noQuote = function (e) { return e && e.ai && e.ai.conf ? '받아쓴 글에서 근거 문장을 찾지 못한 운동입니다.' : '근거 문장 없음 — 이전 버전에서 AI가 넣은 운동입니다.'; };
  // AI가 음성에서 찾은 운동의 근거 줄: 받아쓴 글에서 그대로 옮긴 말과 그 말이 나온 구간
  function evHtml(e, small) {
    var a = e.ai, q = a ? str(a.q).trim() : '';
    if (!q) return small ? '' : '<p class="ev">' + V.noQuote(e) + '</p>';
    var seg = a.seg == null ? NaN : Number(a.seg), l = (Array.isArray(a.more) ? a.more : []).filter(function (x) { return x && str(x.q).trim(); });
    // 여러 대목에서 모은 운동은 나머지 대목도 보인다: 세트가 어디에서 왔는지 견주어 볼 수 있게
    var more = l.slice(0, 3).map(function (x) { return '<span class="q">“' + esc(str(x.q).trim()) + '”</span>' + (x.seg > 0 ? ' · ' + Number(x.seg) + '번째 구간' : ''); }).join(', ') + (l.length > 3 ? ' 외 ' + (l.length - 3) + '곳' : '');
    return '<p class="ev' + (small ? ' sm' : '') + '">' + (seg < 0 ? '받아쓴 글에 없는 문장: ' : '근거: ') + '<span class="q">“' + esc(q) + '”</span>' + (seg > 0 ? ' · ' + seg + '번째 구간' : seg === 0 ? ' · 말로 정리' : '') + (!small && a.conf === 'medium' ? ' · AI가 조금 덜 확신함' : '') + (more ? '<br>그 밖의 근거: ' + more : '') + '</p>';
  }
  // 운동별 피드백(회원 운동일지의 그 운동 아래에 나간다). 적은 것이 있으면 펼쳐 둔다.
  function fbHtml(s, e) {
    var f = entryFb(e), any = !!(f.w || f.f || f.c.length);
    var box = function (k, label, val, ph) {
      return '<label class="fb-f"><span>' + label + '</span><textarea rows="' + (val.length > 28 ? 3 : 2) + '" data-inp="efb" data-s="' + esc(s.id) + '" data-e="' + e.id + '" data-k="' + k + '" placeholder="' + esc(ph) + '">' + esc(val) + '</textarea></label>';
    };
    return '<details class="fb"' + (any ? ' open' : '') + '><summary>' + (any ? '피드백' : '피드백 적기') + '</summary>' +
      box('w', '잘된 점', f.w, '예: 내려가는 깊이가 좋아졌습니다') + box('f', '다음에 신경 쓸 점', f.f, '예: 무릎이 안쪽으로 모이지 않게 합니다') +
      (f.c.length ? '<div class="fb-c"><span>자세 포인트</span><div class="chips sm">' + f.c.map(function (c, i) { return '<button class="chip" data-act="cueDel" data-e="' + e.id + '" data-i="' + i + '" aria-label="' + esc(c) + ' 빼기">' + esc(c) + ' ×</button>'; }).join('') + '</div></div>' : '') +
      '<p class="hint">회원 운동일지의 이 운동 아래에 나갑니다.</p></details>';
  }
  // 확인 전 운동의 세트 요약 한 줄(카드를 펼치지 않고도 AI가 무엇을 들었는지 보이게)
  function needSum(e) {
    var t = filled(e).length ? tryFn(function () { return L.setsSummary(e, false); }, '') : '';
    return t ? '<b>' + esc(t) + '</b>' + missHtml(e, '맞는지 보고, 다르면 고친 뒤 맞음을 눌러 주세요.') : '무게·횟수는 비어 있습니다.';
  }
  // AI가 적었지만 받아쓴 글에는 없는 숫자. 고치면 사라진다.
  function missHtml(e, tell) {
    var l = has(L, 'numMiss') ? tryFn(function () { return L.numMiss(e); }, []) : [];
    return l.length ? '<span class="need-miss">받아쓴 글에서 찾지 못한 숫자: ' + esc(l.join(', ')) + (tell ? '. ' + tell : '') + '</span>' : '';
  }
  // 카드에서 고르게 하는 것: 말로 정리한 숫자가 기록과 다를 때(숫자를 손으로 고치면 사라진다. L.sayDiff) · 녹음의 다른 부분에서 한 번 더 나온 세트를 더할지(L.againDiff)
  function sayBox(d, title, word, btns) {
    return '<div class="say"><p class="say-t">' + title + '</p><p class="say-n"><span><i>기록</i> <b>' + esc(d.rec || '숫자 없음') + '</b></span><span><i>' + word + '</i> <b>' + esc(d.said) + '</b></span></p>' +
      (d.q ? '<p class="q">“' + esc(d.q) + '”</p>' : '') + '<div class="btn-row">' + btns + '</div></div>';
  }
  function sayInner(s, e) {
    var ask = function (f) { return s && s.status === 'draft' && has(L, f) ? tryFn(function () { return L[f](e); }, null) : null; }, d = ask('sayDiff'), a = ask('againDiff'), id = ' data-e="' + e.id + '">';
    return (d ? sayBox(d, '말로 정리한 숫자와 다릅니다', '말한 숫자', '<button class="btn primary" data-act="sayUse"' + id + '말한 대로 바꾸기</button><button class="btn tonal" data-act="sayKeep"' + id + '기록 그대로 두기</button>') : '') +
      (a ? sayBox(a, '녹음의 다른 부분에서 한 번 더 나왔습니다', '더하면', '<button class="btn primary" data-act="againUse"' + id + '세트 더하기</button><button class="btn tonal" data-act="againKeep"' + id + '기록 그대로 두기</button>') : '');
  }
  function sayHtml(s, e) { var h = sayInner(s, e); return h ? '<div id="say-' + e.id + '">' + h + '</div>' : ''; }
  function needFb(e) {
    var f = entryFb(e), li = function (k, v) { return v ? '<span><i>' + k + '</i> ' + esc(v) + '</span>' : ''; };
    var c = f.c.join(' · '), n = e.src === 'ai' ? str(e.note) : '';
    return f.w || f.f || c || n ? '<p class="need-fb">' + li('잘된 점', f.w) + li('다음에', f.f) + li('자세', c) + li('메모', n) + '</p>' : '';
  }
  // 확인 전 카드에서 숫자나 피드백을 고치면 요약 줄도 바꾼다. 펼친 카드는 목록을 다시 그려도 펼친 채로 둔다.
  V.needSumTick = function (id) {
    var d = g.document, a = d && d.getElementById('nsum-' + id), b = d && d.getElementById('nfb-' + id), c = d && d.getElementById('say-' + id), e = null, es = null; if (!a && !c) return;
    S.sessions.forEach(function (s) { (s.entries || []).forEach(function (x) { if (x && x.id === id) { e = x; es = s; } }); });
    if (e && c) {
      // 묻는 것이 그대로면 숫자만 바꾼다: 단추를 다시 그려 누르던 손가락을 놓치지 않게
      var h = sayInner(es, e), t = d.createElement('div'), was = c.querySelectorAll('.say-n'), now; t.innerHTML = h; now = t.querySelectorAll('.say-n');
      if (was.length !== now.length) c.innerHTML = h; else for (var i = 0; i < now.length; i++) if (was[i].innerHTML !== now[i].innerHTML) was[i].innerHTML = now[i].innerHTML;
    }
    if (e && a) { a.innerHTML = e.need ? needSum(e) : okSum(e); if (b) b.innerHTML = needFb(e); }
  };
  try {
    if (g.document && g.document.addEventListener) {
      g.document.addEventListener('toggle', function (ev) {
        var x = ev.target, id = x && x.getAttribute && x.getAttribute('data-ned'); if (!id) return;
        if (x.open) ui.needOpen[id] = 1; else delete ui.needOpen[id];
      }, true);
      // 단추를 누르고 있으면 누름이 끝난 뒤에: 요약이 두 줄에서 한 줄로 줄면 그 아래 단추가 손가락 밑에서 올라가 누름이 빗나간다
      var sumLate = function (id) { try { if (!(NG.calm && NG.calm('own:' + id, function () { sumLate(id); }))) V.needSumTick(id); } catch (x) { } };
      var onEdit = function (ev) {
        var c = ev.target && ev.target.closest ? ev.target.closest('.ex.need, .ex.okd, .ex.asks') : null; if (!c) return;
        if (ev.type === 'click' && !ev.target.closest('[data-act="setDone"]')) return;
        setTimeout(function () { sumLate(c.getAttribute('data-e')); }, 0);   // app.js 가 값을 넣은 뒤에
      };
      g.document.addEventListener('input', onEdit);
      g.document.addEventListener('change', onEdit);   // 첫 세트를 고치고 칸을 떠나면 나머지 세트도 따라 바뀐다
      g.document.addEventListener('click', onEdit);    // 접힌 확인 카드에서 세트 완료를 켜고 끌 때
    }
  } catch (e) { }
  // 이름을 AI가 짐작한 운동이면 그 까닭 한 문장(HTML), 아니면 ''. 확인하고 나면 보이지 않는다
  V.guess = function (e) {
    if (!e || !e.need || !e.ai || !e.ai.guess) return '';
    var h = str(e.ai.said).trim();
    return h && has(L, 'heardOk') && L.heardOk(h) ? '“' + esc(h) + '”' + L.josa(h, '이라고', '라고') + ' 들려 이름은 AI가 동작을 보고 짐작했습니다.' : '이름을 부른 말이 들리지 않아 AI가 동작을 보고 짐작했습니다.';
  };
  // 확인이 필요한 항목이나 확인 전 카드(x)가 다른 이름의 카드와 겹칠 수 있을 때의 말: twin = 같은 대목이 그 카드에도 있다 · one, dup = 같은 운동일 수 있다. 그 카드를 뺐거나 이름을 바꿨으면 말하지 않는다
  V.twinHint = function (s, x) {
    var on = function (n) { var k = n ? L.nameKey(n) : ''; return !!k && (s.entries || []).some(function (e) { return e && e !== x && e.name && L.nameKey(e.name) === k && (e.need || L.performed(e)); }); }, n = x && (x.one || x.dup);
    if (x && on(x.twin)) return '같은 대목이 ' + x.twin + ' 카드에도 있습니다. 한 번 한 것이면 맞는 쪽만 남겨 주세요.';
    return on(n) && !/같은 운동일 수 있음/.test(str(x.why)) ? n + L.josa(n, '과', '와') + ' 같은 운동일 수 있습니다. 한 번 한 것이면 맞는 쪽만 남겨 주세요.' : '';
  };
  // 이름이 틀렸을 수 있는 카드에만 맞는 이름을 바로 고르게 한다(app.js 의 recNames · A.fixPick). 이름이 목록에 있고 AI도 의심하지 않았으면 “고치기”만 알려 준다
  function fixChips(s, e) {
    var l = has(NG, 'recNames') && (V.guess(e) || (e.ai && e.ai.alts && e.ai.alts.length) || !L.known(e.name)) ? tryFn(function () { return NG.recNames(s, e, 0.55).slice(0, 3); }, []) : [];
    if (!l.length) return '<p class="need-ren">이름이나 숫자가 다르면 “고치기”를 누르고 말로 고칩니다.</p>';
    return '<div class="need-rec"><p>이름이 다르면 맞는 운동을 누르세요. 바로 고치고 맞음으로 확인합니다.</p><div class="chips">' + l.map(function (x) {
      return '<button class="chip" data-act="fixPick" data-e="' + e.id + '" data-n="' + esc(x.n) + '" data-p="' + esc(x.p) + '" aria-label="' + esc(x.n) + L.josa(x.n, '으로', '로') + ' 고치고 맞음">' + esc(x.n) + '</button>';
    }).join('') + '</div></div>';
  }
  // 확인 전 운동 카드: 이름 · 세트 요약 · 근거 · 맞음/고치기/아님만 보이고, 직접 적는 칸은 접어 둔다(여러 개를 빨리 확인할 수 있게)
  function needCard(s, e) {
    var X = NG.XI, p = parts(s, e), dup = e.dup ? V.twinHint(s, e) : '';
    return '<div class="ex need" data-e="' + e.id + '"><p class="need-tag"><span class="tag ai">음성에서 찾음 · ' + (V.guess(e) ? '이름 ' : '') + '확인 필요</span></p>' +
      '<div class="ex-h"><div class="ex-t">' + X.badge(e.part || '기타', 26) + '<span class="ex-n">' + esc(e.name) + '</span><span class="tag">' + esc(e.part || '기타') + '</span>' + X.eqTag(e.name, e.part, X.weightedOf(e)) + '<span id="pr-' + e.id + '"></span></div></div>' +
      (V.guess(e) ? '<p class="need-heard">' + V.guess(e) + '</p>' : '') + (dup ? '<p class="need-heard">' + esc(dup) + '</p>' : '') +
      '<p class="need-sum" id="nsum-' + e.id + '">' + needSum(e) + '</p>' + sayHtml(s, e) + p.prev + evHtml(e, false) + '<div id="nfb-' + e.id + '">' + needFb(e) + '</div>' +
      '<div class="need-act"><p class="need-q">오늘 실제로 한 운동이 맞습니까?</p><div class="need-btns">' +
      '<button class="btn primary big" data-act="aiOk" data-e="' + e.id + '" aria-label="' + esc(e.name) + ' 맞음">맞음</button>' +
      '<button class="btn tonal big" data-act="fixEx" data-e="' + e.id + '" aria-label="' + esc(e.name) + ' 고치기">고치기</button>' +
      '<button class="btn ghost big" data-act="aiNo" data-e="' + e.id + '" aria-label="' + esc(e.name) + ' 아님">아님</button></div>' + fixChips(s, e) + '</div>' +
      '<details class="need-ed" data-ned="' + e.id + '"' + (ui.needOpen[e.id] ? ' open' : '') + '><summary>무게·횟수·피드백 직접 적기</summary>' +
      p.sets + p.links + p.note + (s.imp ? '' : fbHtml(s, e)) + '</details></div>';
  }
  // 확인한 AI 운동의 한 줄: 회원에게 나가는 세트(완료한 것)만
  function okSum(e) {
    var t = filled(e).length ? tryFn(function () { return L.setsSummary(e, true); }, '') : '';
    return t ? '<b>' + esc(t) + '</b>' : performed(e) ? '무게·횟수 없이 “한 운동”으로 회원 운동일지에 나갑니다.' : '완료 표시한 세트가 없어 회원 운동일지에 나가지 않습니다.';
  }
  // 맞음을 누른 AI 운동(검토 중): 바로 다음 카드의 맞음이 화면에 남도록 접어 둔다. 고치는 칸은 확인 전 카드와 같은 자리에 있다.
  function okCard(s, e, p, tag) {
    var X = NG.XI, id = 'ok:' + e.id, media = V.mediaHtml(s, e), shot = !!(e.media && e.media.length);
    return '<div class="ex okd" data-e="' + e.id + '"><div class="ex-h"><div class="ex-t">' + X.badge(e.part || '기타', 26) + '<span class="ex-n">' + esc(e.name) + '</span><span class="tag">' + esc(e.part || '기타') + '</span>' + X.eqTag(e.name, e.part, X.weightedOf(e)) +
      tag + '<span id="pr-' + e.id + '">' + V.prHtml(s, e) + '</span></div><button class="link" data-act="fixEx" data-e="' + e.id + '" aria-label="' + esc(e.name) + ' 고치기">고치기</button><button class="link danger" data-act="delEntry" data-e="' + e.id + '">삭제</button></div>' +
      '<p class="need-sum" id="nsum-' + e.id + '">' + okSum(e) + '</p>' + sayHtml(s, e) + '<div id="nfb-' + e.id + '">' + needFb(e) + '</div>' + (shot ? media : '') +
      '<details class="need-ed" data-ned="' + id + '"' + (ui.needOpen[id] ? ' open' : '') + '><summary>무게·횟수·피드백 직접 적기</summary>' +
      evHtml(e, true) + p.prev + p.sets + p.links + p.note + fbHtml(s, e) + (shot ? '' : media) + '</details></div>';
  }
  // 두 가지 운동 카드가 함께 쓰는 조각
  function parts(s, e) {
    var prev = tryFn(function () { return M.prevRecord(s.memberId, e.name, s.id); }, null), ul = L.unitLabel(e.unit), sets = e.sets || [];
    return {
      prev: prev ? '<div class="ex-prev">지난번(' + U.mdw(prev.at) + ') ' + esc(prev.text) + '</div>' : '',
      sets: (sets.length ? '<div class="sets-h"><span>세트</span><span>무게 kg</span><span>' + (ul === '회' ? '횟수' : '시간 ' + ul) + '</span><span>완료</span></div>' : '') +
        sets.map(function (st, i) { return setRow(s, e, st, i); }).join('') +
        '<div class="ex-f"><button class="link" data-act="addSet" data-e="' + e.id + '">+ 세트 추가</button>' + (sets.length > 1 ? '<button class="link" data-act="delSet" data-e="' + e.id + '">마지막 세트 삭제</button>' : '') + '<span class="ex-vol" id="vol-' + e.id + '">' + V.volText(e) + '</span></div>',
      links: '<div class="ex-links"><a class="link" href="#/ex/' + s.memberId + '/' + encodeURIComponent(e.name) + '">지난 기록·그래프</a><button class="link" data-act="renameEx" data-e="' + e.id + '">이름 수정</button>' +
        (s.status === 'draft' && s.entries && s.entries[0] !== e ? '<button class="link" data-act="exUp" data-e="' + e.id + '">위로 옮기기</button>' : '') + '</div>',
      note: '<input class="ex-note" type="text" data-inp="enote" data-s="' + esc(s.id) + '" data-e="' + e.id + '" value="' + esc(e.note || '') + '" placeholder="이 운동 메모 (예: 무릎이 안쪽으로 모임)" aria-label="운동 메모">'
    };
  }
  V.entryCard = function (s, e) {
    if (e.need) return needCard(s, e);
    var X = NG.XI, p = parts(s, e), isAi = e.src === 'ai', okAi = isAi && (e.did === true || !!e.ai);
    var tag = okAi ? '<span class="tag">음성에서 찾음 · 확인함</span>' : isAi ? '<span class="tag">음성에서 찾음</span>' : '';
    if (okAi && s.status === 'draft' && !s.imp) return okCard(s, e, p, tag);
    var noNum = e.did === true && !filled(e).length, ask = sayHtml(s, e);
    return '<div class="ex' + (ask ? ' asks' : '') + '" data-e="' + e.id + '"><div class="ex-h"><div class="ex-t">' + X.badge(e.part || '기타', 26) + '<span class="ex-n">' + esc(e.name) + '</span><span class="tag">' + esc(e.part || '기타') + '</span>' + X.eqTag(e.name, e.part, X.weightedOf(e)) +
      tag + '<span id="pr-' + e.id + '">' + V.prHtml(s, e) + '</span></div>' + (s.imp ? '' : '<button class="link" data-act="fixEx" data-e="' + e.id + '" aria-label="' + esc(e.name) + ' 고치기">고치기</button>') + '<button class="link danger" data-act="delEntry" data-e="' + e.id + '">삭제</button></div>' +
      ask + (okAi ? evHtml(e, true) : '') + p.prev + p.sets +
      (noNum ? '<p class="hint">무게·횟수 없이 “한 운동”으로 회원 운동일지에 나갑니다. 숫자를 알면 “세트 추가”로 적어 주세요.</p>' : '') +
      p.links + p.note + (s.imp ? '' : fbHtml(s, e)) + V.mediaHtml(s, e) + '</div>';
  };
  // 동작별 사진·영상: 찍기 단추와 찍은 것 목록
  V.mediaHtml = function (s, e) {
    var Md = NG.Media; if (!Md || s.imp) return '';
    var items = (e.media || []).map(function (x) {
      var src = Md.local(x.k) || Md.url(x.k), st = x.bad ? '<i class="mst bad">실패</i>' : x.up ? '' : '<i class="mst">' + (x.far ? '다른 폰' : '올리는 중') + '</i>';   // far: 파일로 들어온 수업의 사진. 그것을 찍은 폰에 있다
      var th = x.t === 'v' ? '<video src="' + esc(src) + '#t=0.1" muted playsinline preload="metadata"></video><b class="mv">▶</b>' : '<img src="' + esc(src) + '" alt="" loading="lazy">';
      return '<span class="mth"><button class="mth-b" data-act="mediaView" data-k="' + esc(x.k) + '" data-t="' + x.t + '" aria-label="' + (x.t === 'v' ? '영상 보기' : '사진 보기') + '">' + th + st + '</button><button class="mth-x" data-act="mediaDel" data-e="' + e.id + '" data-k="' + esc(x.k) + '" aria-label="지우기">×</button></span>';
    }).join('');
    return '<div class="ex-media">' + items +
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="p">사진</button>' +
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="v">영상 10초</button></div>';
  };
  // 검토 화면 운동 목록 위 알림 두 가지.
  // (1) AI가 음성에서 찾았고 아직 맞음/아님을 누르지 않은 운동 (2) 무게·횟수는 적혀 있는데 완료 표시가 없는 운동. 둘 다 회원 리포트에 나가지 않는다.
  V.undoneHtml = function (s) {
    if (s.imp) return '';
    var html = '', nd = needList(s).length;
    var ng = needList(s).filter(function (e) { return !!V.guess(e); }).length;   // 이름을 짐작한 운동은 한꺼번에 넘기지 않는다(app.js 의 A.aiOkAll)
    if (nd) html += '<div class="undone need"><span><b>확인이 필요한 운동 ' + nd + '개</b> — 회원 리포트에는 맞음으로 확인한 운동만 나갑니다.' + (ng ? ' 이름을 AI가 짐작한 ' + (ng < nd ? ng + '개는' : '운동이니') + ' 카드에서 이름을 보고 하나씩 눌러 주세요.' : '') + '</span>' + (ng < nd ? '<button class="btn tonal" data-act="aiOkAll">모두 맞음</button>' : '') + '</div>';
    // 같은 이름의 운동이 이미 들어 있거나 확인을 기다리는 줄은 세지 않는다(완료로 바꾸면 회원에게 두 번 나간다. app.js 의 A.allDone 도 바꾸지 않는다)
    var n = (s.entries || []).filter(function (e) { return !e.need && !performed(e) && filled(e).length && !s.entries.some(function (x) { return x !== e && U.norm(x.name) === U.norm(e.name) && (x.need || performed(x)); }); }).length;
    if (n) html += '<div class="undone"><span>완료 표시가 없는 운동 ' + n + '개는 리포트의 “오늘 한 운동”에 나오지 않습니다. 한 세트는 오른쪽 완료 단추를 눌러 완료로 바꿉니다.</span><button class="btn tonal sm" data-act="allDone">적힌 무게·횟수대로 모두 완료</button></div>';
    // (3) 일부 세트만 완료한 운동. 수업 중에 그 세트를 하지 않은 것일 수도 있어 따로 묻는다
    var part = (s.entries || []).filter(function (e) { return !e.need && filled(e).some(function (x) { return x.done; }) && filled(e).some(function (x) { return !x.done; }); });
    if (part.length) html += '<div class="undone"><span>일부 세트만 완료로 표시한 운동: ' + part.map(function (e) { return esc(e.name) + ' ' + filled(e).filter(function (x) { return x.done; }).length + '/' + filled(e).length + '세트'; }).join(', ') + '. 완료한 세트만 리포트에 나갑니다.</span><button class="btn tonal sm" data-act="allDone" data-v="part">적힌 세트 모두 완료</button></div>';
    return html;
  };
  V.entriesHtml = function (s) {
    if (!s.entries || !s.entries.length) {
      var m = M.member(s.memberId);
      return '<p class="empty">' + (s.status === 'live' ? (m && m.consent && m.consent.rec ? '손으로 적지 않아도 됩니다. 녹음된 수업이면 끝난 뒤 AI가 찾은 운동이 한 순서대로 들어오고, 맞음·고치기·아님으로 확인합니다. 따로 적어 둘 운동만 “운동 추가”나 “말로 기록”으로 넣으세요.' : '아직 운동이 없습니다. “운동 추가”로 고르거나 “말로 기록”으로 입력하세요.')
        : s.imp ? '기록된 운동이 없습니다.' : '아직 운동이 없습니다. “운동 추가”로 넣거나, AI 정리 칸의 “말로 정리하기”로 말해서 넣습니다.') + '</p>';
    }
    return s.entries.map(function (e) { return V.entryCard(s, e); }).join('');
  };

  // 지난번에 세운 계획(참고). 일지에 저절로 들어가지 않는다. 수업 화면에 접어 두고, 검토 화면에서는 받아쓴 글도 말로 정리한 글도 없어 손으로 적는 일지에만 보인다
  V.planRefHtml = function (s, open) {
    if (s.imp || !(s.status === 'live' || (s.status === 'draft' && !(s.recap && s.recap.t) && !tryFn(function () { return M.transcript(s).trim(); }, '')))) return '';
    var np = tryFn(function () { return M.planFor(s); }, null), have = {}; if (!np) return '';
    (s.entries || []).forEach(function (e) { have[U.norm(e.name)] = 1; });
    return '<details class="plan-ref"' + (open ? ' open' : '') + '><summary>지난번에 세운 계획 보기' + (np.items.length ? ' (' + np.items.length + '개)' : '') + '</summary>' +
      '<p class="hint">참고용입니다. 일지에 저절로 들어가지 않습니다.' + (np.items.length ? ' 오늘 하는 운동이면 “넣기”를 누르세요.' : '') + '</p>' + (np.focus ? '<p class="focus">초점: ' + esc(np.focus) + '</p>' : '') +
      '<div class="rows">' + np.items.map(function (it) {
        return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(it.name) + '</span><span class="row-s">' + esc(L.planItemText(it)) + '</span></span>' +
          (have[U.norm(it.name)] ? '<span class="row-r ok">넣음</span>' : '<button class="btn tonal sm" data-act="planPut" data-n="' + esc(it.name) + '" aria-label="' + esc(it.name) + ' 넣기">넣기</button>') + '</div>';
      }).join('') + '</div></details>';
  };

  // ---------- 수업 진행 ----------
  // 녹음 줄. 수업 중에 한눈에 "지금 정말 녹음되고 있고 글로 바뀌고 있는가"를 보여 준다:
  // 경고(있을 때만 맨 위) → “녹음 중”과 시계 → 소리 막대와 상태 → 입력 → 숫자 → 방금 받아쓴 말. 녹음 끊김 알림이 “녹음 중” 표시를 확인하라고 하므로 그 말을 그대로 둔다.
  var REC_WARN = {
    dead: '마이크에서 소리가 전혀 들어오지 않습니다. 송신기 전원·음소거·수신기 연결을 확인하세요.',
    needtap: '녹음이 멈췄습니다. 이 줄을 눌러 녹음을 이어가세요.',
    nospeech: '2분 넘게 말소리가 잡히지 않습니다.',
    clip: '소리가 너무 커서 깨집니다. 마이크를 입에서 조금 떼세요.'
  };
  // 멈추거나 깨지는 일이 없으면, 소리가 작게 들어올 까닭이 있는지 알린다: 고른 마이크가 아니다 → 방금 받아쓴 구간의 말소리가 작다
  function recWarnHtml(s) {
    var w = ui.recWarn, kind = w && w.kind, cut = cutText();
    if (rc('needTap', false) === true) kind = 'needtap';
    else if (cut) return '<div class="rec-warn soft" role="alert"><i class="rw-i">!</i><span class="rw-t">' + esc(cut) + '</span></div>';   // 설치형 앱: 사람이 할 일이 없는 끊김(통화 중 등)
    if (!kind && tryFn(function () { return NG.micOff(); }, false)) {
      var fell = '<i class="rw-i">!</i><span class="rw-t">고른 마이크' + (S.set.micLabel ? '(' + esc(S.set.micLabel) + ')' : '') + '를 찾지 못해 폰 마이크로 녹음하고 있습니다. 폰이 멀면 말을 많이 놓칩니다. 수신기가 꽂혀 있는지 확인하세요.</span>';
      return nat() ? '<div class="rec-warn soft" role="alert">' + fell + '</div>' : '<button class="rec-warn tap soft" data-act="recHeal" role="alert">' + fell + '<span class="rw-go">눌러서 고른 마이크 다시 찾기</span></button>';   // 설치형 앱은 수신기를 꽂으면 폰이 저절로 옮겨 간다
    }
    if (!kind && L.quietVoice((s.snd || []).slice(-1)[0])) return '<div class="rec-warn soft" role="alert"><i class="rw-i">!</i><span class="rw-t">말소리가 작게 들어옵니다. 마이크를 더 가까이 두면 더 정확히 받아씁니다.</span></div>';
    if (!kind || !REC_WARN[kind]) return '';
    var msg = esc(kind === 'needtap' && cut ? cut : w && w.kind === kind && w.msg ? w.msg : REC_WARN[kind]);
    if (kind === 'needtap' || kind === 'dead') {
      return '<button class="rec-warn tap" data-act="recHeal" role="alert"><i class="rw-i">!</i><span class="rw-t">' + msg + '</span><span class="rw-go">' + (kind === 'needtap' ? (cut && inL(['perm', 'bat'], nat().cutCode()) ? '눌러서 폰 설정 열기' : '눌러서 녹음 이어가기') : '눌러서 마이크 다시 잡기') + '</span></button>';
    }
    return '<div class="rec-warn soft" role="alert"><i class="rw-i">!</i><span class="rw-t">' + msg + '</span></div>';
  }
  // 소리 막대 아래 한 줄: 지금 들어오는 소리의 상태. key 가 바뀔 때만 다시 그린다.
  function levelLine() {
    var li = rc('levelInfo', null), lv = rc('level', null), t0 = rc('startedAt', 0);
    if (!li || typeof li !== 'object') return { key: '', cls: '', html: '' };
    if (lv == null) {
      // 녹음을 막 켠 몇 초는 소리 크기가 아직 안 나오는 것이 정상이다
      if (!t0 || Date.now() - t0 < 5000) return { key: 'start', cls: '', html: '' };
      return { key: 'nometer', cls: '', html: '<span class="lv-st">' + (nat() ? '소리 크기를 확인하는 중입니다.' : '소리 크기를 잴 수 없는 상태입니다. 화면을 한 번 눌러 주세요.') + '</span>' };
    }
    if (li.clip) return { key: 'clip', cls: ' clip', html: '<span class="lv-st bad"><i class="dot bad"></i>소리가 깨지고 있습니다</span>' };
    if (li.dead) return { key: 'dead', cls: '', html: '<span class="lv-st bad"><i class="dot bad"></i>소리가 들어오지 않습니다</span>' };
    if (li.speech) return { key: 'speech', cls: '', html: '<span class="lv-st good"><i class="dot good"></i>말소리가 들어오고 있습니다</span>' };
    return { key: 'quiet', cls: '', html: '<span class="lv-st"><i class="dot"></i>조용합니다. 말하면 막대가 움직입니다.</span>' };
  }
  // 이 줄은 지금 상태를 말하는 글이라, 녹음 줄 전체가 다시 그려지지 않는 동안에도 낡은 글이 남으면 안 된다.
  // 화면에 그 줄(#rec-lvl)이 있을 때만 1초마다 상태를 다시 읽어 바뀐 경우에 고친다. 그리는 일만 하고 다른 상태는 건드리지 않는다.
  V.recLevelTick = function () {
    var d = g.document, el = d && d.getElementById ? d.getElementById('rec-lvl') : null; if (!el) return;
    var ll = levelLine();
    if (el.getAttribute('data-k') !== ll.key) { el.setAttribute('data-k', ll.key); el.innerHTML = ll.html; }
    var bar = d.getElementById('rec-lv'), box = bar && bar.parentNode;
    if (box && box.classList) { if (ll.cls) box.classList.add('clip'); else box.classList.remove('clip'); }
  };
  try {
    if (g.document && g.setInterval) g.setInterval(function () { try { V.recLevelTick(); } catch (e) { } }, 1000);
  } catch (e) { }
  // 방금 받아쓴 말(마지막 80자쯤). 누르면 받아쓴 글 전체가 열린다.
  function lastTxHtml(s, sg, okN, pend) {
    var lt = ui.lastTx && ui.lastTx.sid === s.id ? ui.lastTx : null, t = '', eng = '';
    if (lt) { t = str(lt.t).trim(); eng = lt.eng; }
    else { var segs = txSegs(s), last = segs[segs.length - 1]; if (last) { t = str(last.t).trim(); eng = last.eng; } }
    t = t.replace(/(^|\s)[A-Z]:\s+/g, '$1');   // 여기서는 말한 사람 표시(A: B:)를 뺀다. 전체 보기에는 그대로 나온다
    var ago = '<span id="rec-last">' + (s.sttAt ? mmss(Date.now() - s.sttAt) + ' 전' : '') + '</span>';
    if (t) {
      return '<button class="lasttx" data-act="txSheet"><span class="lt-h"><b>방금 받아쓴 말</b><small>' + (eng ? esc(engName(eng)) + ' · ' : '') + ago + '</small></span>' +
        '<span class="lt-t">' + (t.length > 80 ? '…' : '') + esc(t.slice(-80)) + '</span><span class="lt-more">받아쓴 글 전체 보기</span></button>';
    }
    if (lt) return '<div class="lasttx none"><span class="lt-h"><b>방금 받아쓴 말</b><small>' + ago + '</small></span><span class="lt-t">방금 구간에서는 알아들은 말이 없었습니다.</span></div>';
    return '<div class="lasttx none"><span class="lt-h"><b>방금 받아쓴 말</b><small>' + ago + '</small></span><span class="lt-t">' +
      (!okN && !pend && sg && sg.n === 1 ? '아직 없습니다. 첫 받아쓰기는 녹음을 켜고 30초 뒤에 나옵니다. 그 뒤로는 3분마다 나옵니다.' : pend ? '받아쓰는 중입니다.' : '아직 없습니다.') + '</span></div>';
  }
  // 수업 중간 정리(mid.js)가 지금까지 알아들은 운동. 빠진 것이 있으면 수업 중에 이름을 한 번 더 말할 수 있게 보여 준다. 일지에 넣을지는 수업 뒤에 정한다
  function midHtml(s) {
    var l = NG.Mid ? tryFn(function () { return NG.Mid.line(s); }, null) : null; if (!l) return '';
    return (l.n.length ? '<p class="rec-note rec-mid">지금까지 알아들은 운동 ' + l.n.length + '개: <b>' + l.n.map(function (x) { return esc(x.n) + (x.sure ? '' : '(확실하지 않음)'); }).join(', ') + '</b></p>' : '') +
      (l.ask ? '<p class="rec-err rec-mid">방금 한 운동의 이름을 알아듣지 못했습니다. 운동 이름을 한 번 더 또렷이 말해 주세요.</p>' : '');
  }
  // 녹음이 비어 있던 때: “10:05부터 10:40까지는”. 적어 둔 때가 없으면(옛 수업, 잠깐씩 빈 것) none
  function holeText(s, none) {
    var l = (Array.isArray(s.holes) ? s.holes : []).filter(function (x) { return x && x[1] > x[0]; });
    return !l.length ? none : l.slice(0, 5).map(function (x) { return U.hm(x[0]) + '부터 ' + U.hm(x[1]) + '까지'; }).join(', ') + (l.length > 5 ? ' 외 ' + (l.length - 5) + '번은' : '는');
  }
  // 검토 화면 맨 위: 녹음이 2분 넘게 비었으면, 일지에 빠진 운동이 있을 수 있다고 말한다(받아쓴 글이 조금이라도 있으면 AI 정리는 여느 때처럼 끝난 것으로 보인다)
  function holeCard(s) {
    if (s.imp || !(s.gapMs > 120000) || (s.recap && s.recap.t)) return '';
    return '<section class="card warn-card" id="hole-card"><h2>녹음이 ' + Math.round(s.gapMs / 60000) + '분 비어 있습니다</h2><p>' + holeText(s, '그 시간에는') + ' 녹음되지 않아, 그때 한 운동은 저절로 적히지 않았습니다. “말로 정리하기”를 눌러 말하거나 “운동 추가”로 적어 주세요.</p></section>';
  }
  V.recBar = function (s) {
    var AI = NG.AI, m = M.member(s.memberId) || {}, on = rc('isOn', false) === true && ui.recSid === s.id, pend = NG.pendingOf ? tryFn(function () { return NG.pendingOf(s.id); }, 0) : 0;
    var chars = tryFn(function () { return M.transcript(s).length; }, 0), err = rc('error', ''), old = sttGain(m);
    if (!m.consent || !m.consent.rec) {
      return '<div class="rec off"><span class="rec-l"><i class="dot off"></i>녹음 안 함</span><span class="rec-s">' + (m.consent ? '회원이 녹음에 동의하지 않았습니다.' : '녹음 동의를 아직 받지 않았습니다.') + '</span><a class="btn ghost sm" href="#/consent/' + (m.id || '') + '">동의 받기</a></div>';
    }
    var html, info = rc('inputInfo', null), label = rc('label', '') || (info && info.label) || '';
    var sttLeft = has(AI, 'left') ? tryFn(function () { return AI.left('stt'); }, 1) : 1;
    var capMsg = function () { return has(AI, 'capMsg') ? tryFn(function () { return AI.capMsg('stt'); }, '') : ''; };
    if (on) {
      var sg = rc('segment', null), now = Date.now(), t0 = rc('startedAt', 0), ll = levelLine(), gap = (Number(rc('gapMs', 0)) || 0) + (Number(s.gapMs) || 0);
      var okN = s.sttOk || 0, lost = s.sttLost || 0, sent = okN + lost;
      var raw = info ? (info.raw !== false ? '소리 그대로' : '폰 처리') : '';
      var halt = rc('needTap', false) === true || !!(ui.recWarn && ui.recWarn.kind === 'needtap') || !!cutText();   // 멈춘 동안에는 REC 로 보이지 않게
      html = '<div class="rec on rec-live">' + recWarnHtml(s) +
        '<div class="rec-top">' + (halt ? '<span class="rec-badge halt">녹음 멈춤</span>' : '<span class="rec-badge"><i class="dot rec pulse"></i>녹음 중</span>') + '<b class="rec-clock' + (halt ? ' halt' : '') + '" id="rec-clock">' + (t0 ? mmss(now - t0) : '00:00') + '</b>' +
        '<button class="btn ghost sm" data-act="recToggle" data-v="off">녹음 끄기</button></div>' +
        '<span class="lv big' + ll.cls + '" title="들어오는 소리 크기"><i id="rec-lv"></i></span>' +
        '<p class="rec-lvl" id="rec-lvl" data-k="' + ll.key + '">' + ll.html + '</p>' + (halt ? '' : !nat() ? '<button class="btn tonal wide sm rec-dim" data-act="dimOn">' + IC.moon + '<span>화면 어둡게</span></button><p class="rec-note">화면을 끄면 녹음이 끊길 수 있습니다. 끄는 대신 이 버튼을 누르세요.</p>' : nat().limited() ? '<button class="rec-warn tap" data-act="natSet" data-v="bat"><i class="rw-i">!</i><span class="rw-t">폰이 이 앱의 배터리 사용을 제한하고 있어, 화면을 끄면 녹음이 멈춥니다.</span><span class="rw-go">눌러서 “제한 없음”으로 바꾸기</span></button>' : '<p class="rec-note">화면을 꺼도 녹음이 이어집니다.</p>') +
        '<p class="rec-in live"><span class="rec-in-t">입력: <b>' + esc(label || '기본 마이크') + '</b>' + (raw ? ' · ' + raw : '') + (rc('fellBack', false) ? ' (고른 마이크를 찾지 못해 폰 마이크로 녹음 중)' : rc('missed', false) ? ' (고른 마이크를 찾지 못해 다른 마이크로 녹음 중)' : '') + '</span>' +
        '<button class="link" data-act="micSheet">마이크 바꾸기</button></p>' +
        '<div class="rec-grid three">' +
        '<div><span>받아쓴 구간</span><b>' + okN + (pend ? '<small> · 대기 ' + pend + '</small>' : '') + '</b></div>' +
        '<div><span>받아쓴 글</span><b>' + chars.toLocaleString() + '<small>자</small></b></div>' +
        '<div><span>다음 받아쓰기</span><b id="rec-next">' + (sg ? mmss(sg.at + sg.len - now) : '-') + '</b></div>' +
        '</div>' +
        lastTxHtml(s, sg, okN, pend) + midHtml(s) +
        (gap > 5000 ? '<p class="rec-err">녹음 공백 ' + mmss(gap) + ' · ' + holeText(s, '이 시간만큼은') + ' 녹음되지 않았습니다.</p>' : '') +
        (lost ? '<p class="rec-err">받아쓰지 못하고 버린 구간 ' + lost + '개' + (sent ? ' (' + sent + '구간 중)' : '') + '</p>' : '') +
        (s.sttBad ? '<p class="rec-err">소리를 읽을 수 없어 받아쓰지 못한 구간 ' + s.sttBad + '개</p>' : '') +
        (s.sttEmpty && okN && s.sttEmpty === okN ? '<p class="rec-err">보낸 구간이 모두 빈 글로 돌아왔습니다. 마이크 소리가 들어가는지 확인하세요.</p>' : '') +
        (rc('silent', false) && !(ui.recWarn && (ui.recWarn.kind === 'dead' || ui.recWarn.kind === 'needtap')) ? '<p class="rec-err">3분 넘게 소리가 들어오지 않습니다. 마이크 전원과 음소거를 확인하세요.</p>' : '') +
        (sttLeft <= 0 ? '<p class="rec-err">오늘 받아쓰기 횟수를 다 썼습니다. 녹음은 이 폰에 보관하고 내일 이어서 받아씁니다(3일까지).</p>' : '') +
        (s.sttDead ? '<p class="rec-note">받아쓰지 않은 무음 구간 ' + s.sttDead + '개</p>' : '') +
        '</div>';
    } else {
      var lo = s.status === 'live';   // 수업 중인데 녹음이 꺼져 있다: 눈에 띄게 알린다
      html = '<div class="rec off' + (lo ? ' warn' : '') + '"><span class="rec-l"><i class="dot ' + (lo ? 'bad' : 'off') + '"></i>녹음 꺼짐</span><span class="rec-s">' + (lo ? '지금은 수업이 녹음되지 않습니다.' + (chars ? ' 지금까지 받아쓴 글 ' + chars.toLocaleString() + '자' : '') : chars ? '받아쓴 글 ' + chars.toLocaleString() + '자' : '녹음을 켜면 수업 내용을 받아씁니다.') + (pend ? ' · 전송 대기 ' + pend + '구간' : '') + '</span><button class="btn primary sm" data-act="recToggle" data-v="on">녹음 켜기</button></div>' +
        '<p class="rec-in"><span class="rec-in-t">입력: ' + (S.set.micId || S.set.micLabel ? esc(S.set.micLabel || '고른 마이크') : '자동(무선 마이크를 찾으면 그쪽으로)') + '</span><button class="link" data-act="micSheet">마이크 고르기·시험</button></p>' +
        (chars ? '<p class="rec-in"><span class="rec-in-t">' + (s.sttDead ? '받아쓰지 않은 무음 구간 ' + s.sttDead + '개' : '') + '</span><button class="link" data-act="txSheet">받아쓴 글 보기</button></p>' : '');
      if (sttLeft <= 0) html += '<p class="rec-err">' + esc(capMsg()) + '</p>';
      else if (err) html += '<p class="rec-err">' + esc(err) + '</p>';
    }
    if (old) html += '<p class="rec-note">예전 동의 문구라 기존 받아쓰기로 기록' + (on ? ' 중입니다.' : '합니다.') + ' <a class="link" href="#/consent/' + (m.id || '') + '">동의 받기</a></p>';
    if (!on && s.gapMs > 5000) html += '<p class="rec-err">녹음 공백 ' + mmss(s.gapMs) + ' · ' + holeText(s, '이 시간만큼은') + ' 녹음되지 않았습니다.</p>';
    if (on) html += al('barLine');
    var sbad = tryFn(function () { return NG.storeBad() === true; }, false);
    if (S.sttErr && pend) html += '<p class="rec-err">받아쓰기 대기 중: ' + esc(S.sttErr) + (sbad ? '' : ' 녹음은 이 폰에 보관하고 있다가 다시 보냅니다.') + '</p>';
    if (sbad) html = '<div class="rec-warn soft" role="alert" id="rec-store"><i class="rw-i">!</i><span class="rw-t">폰에 저장하지 못하고 있습니다. 앱을 닫지 마세요.</span></div>' + html;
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
    html += '<section class="card timer-card" id="timer-card"><div class="timer-top"><span class="live-l"><i class="dot live pulse"></i>수업 중</span><span class="timer-left" id="tm-left"></span></div><div class="timer-row"><span class="timer fit" id="tm-el">00:00</span><span class="timer-of">/ ' + total + ':00</span></div><div class="bar"><i id="tm-bar"></i></div>' +
      '<div class="timer-meta"><span>시작 ' + U.hm(s.startAt) + '</span><span>종료 예정 ' + U.hm(M.plannedEnd(s)) + '</span></div>' +
      '<p class="hint">' + (s.autoEnd === false ? '자동 종료가 꺼져 있습니다. 끝나면 직접 종료하세요.'
        : !(m.consent && m.consent.auto) ? '시간이 끝나면 자동으로 종료합니다. 수업 확인은 검토 화면에서 남깁니다.'
        : M.consentTimeRule(m) ? '시간이 끝나면 자동으로 종료하고 수업 확인을 기록합니다.'
        : '시간이 끝나면 자동으로 종료합니다. 받아쓴 기록이 남아 있으면 수업 확인도 자동으로 기록합니다.') + '</p>' +
      (nat() ? '' : '<p class="hint warn-t" id="wake-hint"' + (ui.noWake ? '' : ' hidden') + '>이 폰에서는 화면 꺼짐 방지가 동작하지 않습니다. 수업 중 화면이 꺼지면 녹음이 멈출 수 있으니, 폰 설정에서 자동 잠금 시간을 길게 해 두세요.</p>') + '</section>';
    html += '<section class="card rec-card" id="recbar">' + V.recBar(s) + '</section>';
    html += '<section class="quick"><button class="btn tonal" data-act="voice">' + IC.mic + '<span>말로 기록</span></button><button class="btn tonal" data-act="memo"><span>메모 남기기</span></button></section>';
    if (m.caution) html += '<section class="card caution-card"><h2>주의사항</h2><p>' + esc(m.caution) + '</p></section>';
    html += '<section class="card"><div class="card-h"><h2>오늘 운동</h2><span class="count" id="ex-count">' + (s.entries || []).length + '</span></div>' +
      '<div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total">' + V.volTotalHtml(s) + '</p><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button><div id="plan-ref">' + V.planRefHtml(s) + '</div>' +
      (m.consent && m.consent.rec && (s.entries || []).length ? '<p class="hint">손으로 넣지 않은 운동은 수업이 끝나면 AI가 받아쓴 글에서 찾아 보여 주고, 맞음·고치기·아님으로 확인을 받습니다.</p>' : '') + '</section>';
    html += '<section class="card"><h2>컨디션</h2><div class="chips">' + feel.map(function (f) { return '<button class="chip' + (s.feel === f[0] ? ' on' : '') + '" data-act="feel" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (m.consent && m.consent.health
        ? '<label class="fld"><span>통증·특이사항</span><input type="text" data-inp="sfield" data-s="' + esc(s.id) + '" data-f="pain" value="' + esc(s.pain || '') + '" placeholder="예: 오른쪽 어깨 뻐근함"></label>'
        : '<p class="hint">통증·특이사항 칸은 “건강 관련 내용 기록”에 동의한 회원에게만 열립니다. ' + (m.id ? '<a class="link" href="#/consent/' + m.id + '">동의 받기</a>' : '') + '</p>') +
      '<div id="memos">' + V.memosHtml(s) + '</div></section>';
    html += '</main><footer class="foot"><button class="btn solid big wide" data-act="endLesson">수업 종료</button></footer>';
    return html;
  };

  // ---------- 일지 검토 ----------
  // AI 정리 뒤에 받아쓴 글이 더 도착했는가(늦게 끝난 구간). app.js 가 표시해 둔 값이 있으면 그것도 본다.
  function lateTx(s) { return !!(s.aiLate || s.txLate || (s.aiTx != null && (s.tx || []).length > s.aiTx)); }
  // AI 가 답하지 못한 까닭 가운데 지금 바로 눌러도 같은 것: 한도, 사용료, 로그인·서버 설정. 먼저 할 일을 말한다(그 밖의 까닭이면 빈 글)
  function aiTodo(why, press) {
    var p = ' 뒤에 “' + press + '”를 눌러 주세요.';
    return /에 풀립니다$/.test(why) ? '한도가 풀린' + p : /^AI 사용료의/.test(why) ? '사용료 문제가 풀린' + p
      : /PT_AI_MODELS|인증 실패/.test(why) ? '앱에서 로그아웃했다가 다시 로그인한' + p + ' 그래도 같으면 서버 설정을 확인해야 합니다.' : '';
  }
  function aiStateHtml(s) {
    if (noCs(s)) return '<div class="ai-st fail"><span>동의 전이라 AI로 정리하지 않습니다. 동의를 받으면 AI가 정리합니다.</span><a class="btn primary sm" href="#/consent/' + esc(encodeURIComponent(s.memberId || '')) + '">동의 받기</a></div>';
    var st = s.aiState, pend = NG.pendingOf ? tryFn(function () { return NG.pendingOf(s.id); }, 0) : 0;
    var done = s.status === 'done', a2 = s.ai2 || null;
    // 아직 글로 바뀌지 않은 구간. 트레이너가 이미 확인하거나 고쳤으면 저절로 정리하지 않으므로 그렇게 적는다
    var left = '아직 글로 바뀌지 않은 녹음 ' + pend + '구간이 있습니다. ' + (S.sttErr ? esc(S.sttErr) + ' ' : ''), more = st === 'empty' || (NG.lateAuto && tryFn(function () { return NG.lateAuto(s); }, false));
    if (done && (s.txLate || pend)) {
      return '<div class="ai-st' + (s.txLate ? ' fail' : '') + '"><span>' + (s.txLate ? '확정한 뒤에 받아쓴 글이 더 도착했습니다.<small>이 글은 일지와 회원 리포트에 들어가 있지 않습니다. 일지를 다시 고치기로 연 뒤 “다시 정리”를 누르면 넣을 수 있습니다.</small>' : left + '바뀌면 알려 드립니다.') +
        (s.txLate && pend ? '<small>' + left + '</small>' : '') + '</span>' + (s.txLate ? '<button class="btn primary sm" data-act="reopen">일지 다시 고치기</button>' : '') + '</div>';
    }
    var late = !done && pend ? '<small class="warn-t">' + left + (more ? '바뀌면 이어서 정리합니다.' : '바뀌면 “다시 정리”로 넣을 수 있습니다.') + '</small>' : !done && lateTx(s) ? '<small class="warn-t">받아쓴 글이 더 도착했습니다. “다시 정리”를 누르면 새 글까지 넣어 정리합니다.</small>' : '';
    var held = !nat() && rc('held', false) === true;   // 정리가 끝날 때까지 마이크를 열어 두고 있다(app.js 의 holdMs)
    var stay = !held && ui.jobOn[s.id] ? '앱을 나가도 됩니다. 저장 서버가 이어서 정리해 두고, 다시 열면 바로 보입니다.' : nat() ? '끝날 때까지 이 화면을 열어 두세요.' : held ? '화면을 끄거나 다른 앱을 써도 됩니다. 그동안 멈추지 않게 마이크만 켜 두고(소리는 담지 않습니다), 끝나면 끕니다.' : '이 화면을 켜 두세요.';   // 설치형 앱에서도 이 일은 화면이 한다(그동안 화면이 저절로 꺼지지 않게 해 둔다)
    var again = function (label, strong) { return done ? '' : '<button class="btn ' + (strong ? 'primary' : 'ghost') + ' sm" data-act="reorganize">' + label + '</button>'; };
    if (st === 'wait') {
      if (!pend && s.aiTry) return '<div class="ai-st run"><i class="spin"></i><span>' + (s.aiBusy ? 'AI 서버가 붐벼 정리를 마치지 못했습니다. 잠시 뒤 자동으로 다시 시도합니다.' : '인터넷 연결이 끊겨 AI 정리를 마치지 못했습니다. 연결되면 자동으로 다시 시도합니다.') +
        '<small>' + stay + '</small>' + (s.aiBusy && s.aiErr ? '<small>이유: ' + esc(s.aiErr) + '</small>' : '') + '</span>' + again('지금 다시 시도') + '</div>';
      return '<div class="ai-st run"><i class="spin"></i><span>받아쓰기를 마무리하는 중' + (pend ? ' (남은 ' + pend + '구간)' : '') + '<small>끝나면 바로 AI 정리를 시작합니다. ' + (nat() ? '남은 구간이 많으면 몇 분 걸립니다. ' + stay : '길면 1분쯤 걸립니다. ' + stay) + '</small></span></div>';
    }
    if (st === 'run') return '<div class="ai-st run"><i class="spin"></i><span>AI가 일지를 정리하는 중입니다. 보통 30초~2분 걸립니다.<small>' + stay + ' 끝나면 찾은 운동을 맞음·고치기·아님으로 확인합니다.</small></span></div>';
    if (st === 'ok') {
      var md = a2 ? (a2.mode === 'legacy' ? '기존 모델' + (a2.model ? ' · ' + modelName(a2.model) : '') : modelName(a2.model)) : '';
      // 2.2.0 까지는 새 모델이 답하지 못하면 기존 모델이 대신 정리했다. 그 초안에는 하지 않은 운동이 들어 있을 수 있어 까닭과 함께 다시 정리하기를 권한다
      var fell = !done && a2 && a2.mode === 'legacy' ? str(a2.fell) : '', td = fell ? aiTodo(fell, '다시 정리') : '';
      if (fell) fell = '<small class="warn-t">새 AI 모델이 답하지 못해 기존 모델로 정리했습니다. 하지 않은 운동이 들어 있을 수 있습니다. ' + (td || '“다시 정리”를 누르면 새 모델이 다시 정리합니다.') + '</small><small>이유: ' + esc(fell) + '</small>';
      return '<div class="ai-st ok"><span>AI 정리 완료 ' + (s.aiAt ? U.hm(s.aiAt) : '') + (md ? '<small>' + esc(md) + '</small>' : '') + fell + late + '</span>' + again('다시 정리', !!late || (!!fell && !td)) + '</div>';
    }
    if (st === 'fail') {
      var why = str(s.aiErr), todo = aiTodo(why, '다시 시도');
      if (!todo && /연결이 끊겼습니다|연결하지 못했습니다|답하지 않습니다/.test(why)) todo = '인터넷이 되는 곳에서 이 화면을 켜 둔 채 “다시 시도”를 눌러 주세요.';
      return '<div class="ai-st fail"><span>AI 정리 실패' + (why ? ': ' + esc(why) : '') + (todo ? '<small class="warn-t">' + todo + '</small>' : '') + '<small>' + (a2 ? '앞서 AI가 정리한 내용은 그대로 두었습니다.' : '손으로 넣은 기록만으로 초안을 채웠습니다.') + '</small>' + late + '</span>' + again('다시 시도', true) + '</div>';
    }
    if (st === 'sample') return '<div class="ai-st ok"><span>샘플 일지입니다. ' + (done ? '아래 “일지 다시 고치기”를 누른 뒤 “AI로 정리”로 실제 AI 정리를 시험할 수 있습니다.' : '“AI로 정리”를 누르면 실제 AI 정리를 시험할 수 있습니다.') + '</span>' + again('AI로 정리') + '</div>';
    if (st === 'empty') return '<div class="ai-st fail"><span>받아쓴 내용이 없어 정리하지 못했습니다.' + late + '</span>' + again('다시 정리', !!late) + '</div>';
    return '<div class="ai-st"><span>손 입력 기준 초안입니다.' + late + '</span>' + again('AI로 정리') + '</div>';
  }
  // "AI 정리" 카드 안쪽 전체(#ai-card). 상태 줄 → 받아쓴 글 상태 알림 → 확인할 운동 수 → 확인이 필요한 항목 → 말로 정리하기.
  V.aiCardHtml = function (s) {
    if (s.imp) return '';
    if (noCs(s) && !s.ai2 && !s.recap && !needList(s).length) return '<div class="card-h"><h2>AI 정리</h2></div><div id="ai-st">' + aiStateHtml(s) + '</div>';   // 동의 전: 까닭과 동의 받기만
    var st = s.aiState, a2 = s.ai2 || {}, done = s.status === 'done', nd = needList(s).length;
    var susAll = Array.isArray(a2.suspects) ? a2.suspects : [], may = '', not = '', nMay = 0, nNot = 0;
    var asks = function (f) { return done || !has(L, f) ? 0 : (s.entries || []).filter(function (e) { return tryFn(function () { return !!L[f](e); }, false); }).length; }, nSay = asks('sayDiff'), nAdd = asks('againDiff');   // 말로 정리한 숫자와 기록이 다른 운동 · 녹음에서 한 번 더 나온 운동
    var unc = (Array.isArray(s.uncertain) ? s.uncertain : []).map(str).filter(Boolean);
    var rcp = s.recap && str(s.recap.t).trim(), big = false, busy = !done && (st === 'run' || st === 'wait');
    var recapBtn = '<button class="btn primary wide" data-act="recap">' + IC.mic + '<span>말로 정리하기</span></button>';
    // AI가 했다고 확신하지 못한 운동은 펼쳐 두고, 오늘 한 운동이 아니라고 읽은 이름(다음에 하겠다는 말·스치듯 나온 이름)은 접어 둔다
    susAll.forEach(function (x, i) {   // data-i 는 s.ai2.suspects 안의 자리 그대로
      if (!x || typeof x !== 'object' || !x.name) return;
      var sets = tryFn(function () { return L.setsSummary({ unit: x.unit, sets: x.sets || [] }, false); }, ''), twin = V.twinHint(s, x);
      var h = '<div class="sus"><div class="sus-h"><span class="sus-n">' + esc(x.name) + '</span>' + (x.why ? '<span class="tag">' + esc(x.why) + '</span>' : '') + '</div>' + (twin ? '<p class="need-heard">' + esc(twin) + '</p>' : '') +
        (str(x.q).trim() ? '<p class="q">' + (x.seg < 0 ? '받아쓴 글에 없는 문장: ' : '') + '“' + esc(str(x.q).trim()) + '”</p>' : '') + (sets ? '<p class="q">' + esc(sets) + '</p>' + missHtml({ unit: x.unit, sets: x.sets, ai: { miss: x.miss } }) : '') +
        (done ? '' : '<div class="btn-row"><button class="btn tonal sm" data-act="susAdd" data-i="' + i + '">오늘 한 운동에 추가</button><button class="btn ghost sm" data-act="susFix" data-i="' + i + '">고쳐서 추가</button><button class="btn ghost sm" data-act="susDrop" data-i="' + i + '">지우기</button></div>') + '</div>';
      if (/^(다음에 하겠다고|이름만 나온)/.test(str(x.why))) { not += h; nNot++; } else { may += h; nMay++; }
    });
    var html = '<div class="card-h"><h2>AI 정리</h2>' + (nd + nMay + nSay + nAdd && !busy ? '<span class="count warn" title="확인할 것">' + (nd + nMay + nSay + nAdd) + '</span>' : '') + '</div><div id="ai-st">' + aiStateHtml(s) + '</div>';
    if (st === 'empty') {
      var q = txQuality(s), bits = ['받아쓴 구간 ' + (q.segs || 0) + '개', '글자 ' + Number(q.chars || 0).toLocaleString() + '자'];
      if (q.empty) bits.push('빈 구간 ' + q.empty + '개');
      if (s.sttDead) bits.push('무음 구간 ' + s.sttDead + '개');
      if (q.lost) bits.push('받아쓰지 못한 구간 ' + q.lost + '개');
      if (s.gapMs > 5000) bits.push('녹음 공백 ' + mmss(s.gapMs));
      html += '<div class="banner warn"><p class="bn-s">' + bits.join(' · ') + '</p><p>수업에서 한 운동과 무게·횟수, 잘된 점, 다음에 신경 쓸 점을 30초쯤 말하면 그 내용으로 일지를 만듭니다.</p>' + recapBtn + '</div>';
      big = true;
    } else if (st === 'ok' && rcp && (a2.q === 'partial' || a2.q === 'unusable')) {
      // 이미 말로 정리했으면 다시 말하라고 하지 않는다
      html += '<div class="banner"><p>받아쓴 글이 부족해 말로 정리한 내용을 기준으로 정리했습니다.</p></div>';
    } else if (st === 'ok' && (a2.q === 'partial' || a2.q === 'unusable')) {
      html += '<div class="banner warn"><p class="bn-t">받아쓴 글 상태가 좋지 않아 확인된 내용만 정리했습니다.</p>' + (a2.why ? '<p class="bn-s">' + esc(a2.why) + '</p>' : '') +
        '<p>빠진 내용은 30초쯤 말로 정리하면 채워집니다.</p>' + recapBtn + '</div>';
      big = true;
    }
    if (nd && !busy) html += '<div class="banner"><p><b>음성에서 찾은 운동 ' + nd + '개</b>가 확인을 기다립니다. 아래 “오늘 한 운동”에서 맞음 또는 아님을 눌러 주세요.' + (s.ai2 ? ''
      : ' 요약과 코칭 포인트는 이전 버전에서 쓴 글이라, 하지 않은 운동 이야기가 있으면 직접 지우거나 “다시 정리”를 눌러 주세요.') + '</p></div>';
    if (nSay && !busy) html += '<div class="banner"><p><b>말로 정리한 숫자와 기록이 다른 운동 ' + nSay + '개</b>가 있습니다. 아래 “오늘 한 운동”에서 어느 쪽이 맞는지 골라 주세요.</p></div>';
    if (nAdd && !busy) html += '<div class="banner"><p><b>녹음에서 한 번 더 나온 운동 ' + nAdd + '개</b>가 있습니다. 아래 “오늘 한 운동”에서 세트를 더할지 골라 주세요.</p></div>';
    if ((nMay || unc.length) && !busy) {
      html += '<div class="uncertain"><b>확인이 필요한 항목</b>' + (nMay ? '<p class="bn-s">AI가 오늘 한 운동이라고 확신하지 못한 것입니다. 실제로 했으면 추가를 눌러 주세요. 추가하지 않으면 회원 리포트에 나가지 않습니다.</p>' + may : '') +
        (unc.length ? '<ul>' + unc.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }
    if (nNot && !busy) html += '<details class="sus-not" data-ned="sus:' + s.id + '"' + (ui.needOpen['sus:' + s.id] ? ' open' : '') + '><summary>오늘 한 운동이 아닌 것으로 본 이름 ' + nNot + '개</summary>' + not + '</details>';
    if (rcp) html += '<div class="recap-pv"><span class="rp-h">말로 정리한 내용' + (s.recap.at ? ' · ' + U.hm(s.recap.at) : '') + '</span><p class="q">' + esc(rcp.length > 140 ? rcp.slice(0, 140) + '…' : rcp) + '</p></div>';
    if (!big) html += '<p class="recap-ln"><button class="link" data-act="recap">' + (rcp ? '말로 정리 더 하기·고치기' : '말로 정리하기') + '</button><small>' + (rcp ? '' : '수업 뒤 30초쯤 말로 정리하면 AI가 그 내용을 가장 먼저 믿고 정리합니다.') + '</small></p>';
    return html;
  };
  function planEditHtml(s) {
    var pl = s.next || { focus: '', items: [] }, items = pl.items || [], ps = s.planState, done = s.status === 'done', ds = ' data-s="' + esc(s.id) + '"';
    var by = '<span class="tag">' + (pl.by === 'ai' ? 'AI 초안' : '규칙 초안') + '</span>';
    var html = ps === 'run' ? '<div class="plan-st run">' + by + '<i class="spin"></i><span>AI가 다음 수업 계획을 짜는 중입니다</span></div>'
      : ps === 'fail' ? '<div class="plan-st fail">' + by + '<span>' + (pl.by === 'ai' ? 'AI 계획을 새로 만들지 못해 앞서 만든 계획을 그대로 둡니다' : 'AI 계획을 만들지 못해 규칙 초안을 보여 줍니다') + (s.planErr ? '<small>' + esc(s.planErr) + '</small>' : '') + '</span>' + (done ? '' : '<button class="btn ghost sm" data-act="planAi">AI로 다시</button>') + '</div>'
      : '<div class="plan-st">' + by + '<span>' + (pl.by === 'ai' ? '오늘 확인한 운동과 지난 기록으로 AI가 짠 계획입니다.' : '오늘 기록에서 규칙으로 만든 계획입니다.') + '</span></div>';
    html += '<label class="fld"><span>다음 수업 초점</span><input type="text" data-inp="pfocus"' + ds + ' value="' + esc(pl.focus || '') + '" placeholder="예: 하체 근력, 무릎 부담 없는 범위"></label>';
    if (items.length) {
      html += items.map(function (it, i) {
        return '<div class="plan-row"><input class="pr-name" type="text" data-inp="pitem"' + ds + ' data-k="name" data-i="' + i + '" value="' + esc(it.name) + '" aria-label="운동 이름">' +
          '<button class="link danger" data-act="pdel" data-i="' + i + '" aria-label="' + esc(it.name) + ' 삭제">삭제</button>' +
          '<label class="pr-f"><span>세트</span><input type="text" inputmode="numeric" data-inp="pitem"' + ds + ' data-k="sets" data-i="' + i + '" value="' + U.fnum(it.sets) + '"></label>' +
          '<label class="pr-f"><span>' + (it.unit === 'sec' ? '초' : it.unit === 'min' ? '분' : '횟수') + '</span><input type="text" inputmode="decimal" data-inp="pitem"' + ds + ' data-k="reps" data-i="' + i + '" value="' + U.fnum(it.reps) + '"></label>' +
          '<label class="pr-f"><span>kg</span><input type="text" inputmode="decimal" data-inp="pitem"' + ds + ' data-k="w" data-i="' + i + '" value="' + U.fnum(it.w) + '" placeholder="-"></label>' +
          (it.note ? '<span class="plan-note">' + esc(it.note) + '</span>' : '') + '</div>';
      }).join('');
    } else html += '<p class="empty">' + (s.status === 'draft' && !(s.edited && s.edited.next) && ps !== 'run' ? '오늘 한 운동을 확인하면 그 운동으로 계획을 만듭니다.' : '계획이 비어 있습니다.') + '</p>';
    html += '<div class="btn-row"><button class="btn ghost sm" data-act="padd">+ 운동 추가</button><button class="btn ghost sm" data-act="prule">오늘 기록으로 다시 만들기</button>' +
      (!done && ps !== 'run' && ps !== 'fail' ? '<button class="btn ghost sm" data-act="planAi">AI로 다시 짜기</button>' : '') + '</div>';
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
      '<p class="hint">' + (m.consent && m.consent.auto ? (M.sttNewOk(m) ? '' : '동의 문구가 바뀌었습니다. 새 문구로 다시 받아 주세요. ') : '회원에게 “수업 자동 확인” 동의를 한 번 받아 두면, 다음부터는 녹음하며 진행한 수업이 끝날 때 자동으로 기록됩니다. ') + '<a href="#/consent/' + m.id + '">동의 받기</a></p>';
    return html;
  };
  // 녹음·받아쓰기 카드 안쪽(#tx-card): 어떤 입력·엔진으로 얼마나 받아썼는지 한 줄 + 구간별 받아쓴 원문
  V.txCardHtml = function (s) {
    if (s.imp) return '';
    var segs = txSegs(s), chars = tryFn(function () { return M.transcript(s).length; }, 0), ri = s.recInfo && typeof s.recInfo === 'object' ? s.recInfo : null;
    var rcp = s.recap && str(s.recap.t).trim(), bits = [];
    if (s.mics && s.mics.length) {
      bits.push('녹음 입력: ' + esc(s.mics.join(' → ')) + (s.micFell ? ' · 고른 마이크' + (s.micWant ? '(' + esc(s.micWant) + ')' : '') + '를 찾지 못해 폰 마이크로 녹음한 구간이 있습니다.' : ''));
    } else if (s.rec) bits.push('녹음 입력: 이 수업은 기록이 없습니다(1.7.3 이전 수업).');
    if (ri) bits.push((ri.raw !== false ? '소리 그대로' : '폰 처리') + (ri.rate ? ' ' + Math.round(Number(ri.rate) / 100) / 10 + 'kHz' : ''));
    var engs = []; segs.forEach(function (x) { var n = engName(x.eng); if (n && engs.indexOf(n) < 0) engs.push(n); });
    if (engs.length) bits.push('받아쓰기: ' + esc(engs.join(', ')));
    if (segs.length || s.sttOk) bits.push('받아쓴 구간 ' + segs.length + '개');
    if (s.sttEmpty) bits.push('빈 구간 ' + s.sttEmpty + '개');
    if (s.sttDead) bits.push('무음 구간 ' + s.sttDead + '개');
    if ((s.sttLost || 0) + (s.sttBad || 0)) bits.push('받아쓰지 못한 구간 ' + ((s.sttLost || 0) + (s.sttBad || 0)) + '개');
    var ht = holeText(s, '').replace(/[는은]$/, ''); if (s.gapMs > 5000) bits.push('녹음 공백 ' + mmss(s.gapMs) + (ht ? '(' + ht + ')' : ''));
    if (s.autoExt) bits.push('말소리가 이어져 수업 시간을 ' + s.autoExt + '분 자동 연장');
    if (s.recMore) bits.push('종료 시각 뒤에 다시 들린 말소리는 담지 않음');
    if (s.recCut) bits.push((s.recCut > 1 ? U.hm(s.recCut) : '종료 시각') + '에 폰의 녹음이 꺼져 그 뒤의 말소리는 없음');
    if (s.recIssue) bits.push('녹음 중 소리가 안 들어온다는 알림 ' + s.recIssue + '번');
    var low = (s.snd || []).filter(L.quietVoice).length; if (low) bits.push('말소리가 작게 들어온 구간 ' + low + '개(마이크가 멀어 잘못 받아쓴 말이 많을 수 있습니다)');
    var body = segs.length ? segs.map(function (x, i) {
      var min = x.at != null && isFinite(x.at) ? Math.max(0, Math.round(Number(x.at) / 60000)) : null;
      return '<div class="tx-seg"><span class="tx-h">' + (x.q || i + 1) + '번째 구간' + (min != null ? ' · ' + (min ? '수업 ' + min + '분부터' : '수업 시작부터') : '') + '</span><p>' + esc(str(x.t).trim()) + '</p></div>';
    }).join('') : '<p class="empty">받아쓴 내용이 없습니다.</p>';
    return '<div class="card-h"><h2>녹음·받아쓰기</h2></div>' +
      (bits.length ? '<p class="hint tx-meta">' + bits.join(' · ') + '</p>' : '') +
      '<details><summary>받아쓴 원문 (' + chars.toLocaleString() + '자' + (s.sttLost ? ' · 받아쓰지 못한 구간 ' + s.sttLost + '개' : '') + ')</summary><div class="tx">' + body + '</div></details>' +
      (rcp ? '<details><summary>말로 정리한 내용 (' + rcp.length.toLocaleString() + '자)</summary><p class="tx">' + esc(rcp) + '</p></details>' : '');
  };
  V.review = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, st = V.statusOf(s), done = s.status === 'done';
    var html = topSub('일지 검토', '#/', '<span class="st-pill ' + st[0] + '">' + st[1] + '</span>', esc(m.name) + ' · ' + U.mdw(s.startAt) + ' ' + U.hm(s.startAt));
    html += '<main class="page review">';
    if (s.reopened && !done) html += '<section class="card warn-card"><p>확정했던 일지를 고치는 중입니다. 다시 확정하면 회원 운동일지에 반영됩니다.</p></section>';
    if (!done) html += holeCard(s);
    // 수업 확인
    html += '<section class="card" id="cf-card">' + V.confirmCardHtml(s) + '</section>';
    if (!s.imp) html += '<section class="card" id="ai-card">' + V.aiCardHtml(s) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>' + (s.imp ? '그날 한 운동' : '오늘 한 운동') + '</h2>' + '<span class="count" id="ex-count">' + (s.entries || []).length + '</span></div><div id="undone">' + V.undoneHtml(s) + '</div><div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total">' + V.volTotalHtml(s) + '</p><button class="btn ghost wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button><div id="plan-ref">' + V.planRefHtml(s) + '</div></section>';
    html += '<section class="card"><h2>회원에게 보이는 내용</h2><p class="sub">아래 다섯 칸은 회원 리포트에 그대로 들어갑니다. ' + (s.ai2 ? 'AI가 채운 글은 근거가 확인된 것만이지만, 보내기 전에 한 번 읽어 주세요.' : '보내기 전에 한 번 읽어 주세요.') + '</p>' +
      '<label class="fld"><span>회원에게 보내는 요약</span>' + ta(s, 'summary', '오늘 한 것, 잘된 점, 다음에 신경 쓸 점', 3) + '</label>' +
      '<label class="fld"><span>오늘 잘한 점 (한 줄에 하나)</span>' + ta(s, 'high', '예: 스쿼트 깊이가 지난번보다 좋아졌습니다') + '</label>' +
      '<label class="fld"><span>코칭 포인트 (한 줄에 하나)</span>' + ta(s, 'coaching', '예: 스쿼트 내려갈 때 무릎이 안쪽으로 모이지 않게') + '</label>' +
      '<label class="fld"><span>회원 상태</span>' + ta(s, 'cond', '예: 컨디션 보통. 어깨 뻐근함 있음.') + '</label>' +
      '<label class="fld"><span>숙제 (한 줄에 하나)</span>' + ta(s, 'homework', '예: 하루 20분 걷기') + '</label></section>';
    html += '<section class="card private"><h2>트레이너 메모</h2><p class="sub">회원 리포트에 들어가지 않습니다.</p>' + ta(s, 'tnote', '다음 수업에서 확인할 점') +
      (s.memos && s.memos.length ? '<p class="sub">수업 중 메모</p>' + V.memosHtml(s) : '') + '</section>';
    if (!s.imp) html += '<section class="card"><div class="card-h"><h2>다음 수업 계획</h2></div><div id="plan-edit">' + planEditHtml(s) + '</div>' +
      '<p class="hint">선생님만 봅니다. 회원 리포트에는 들어가지 않습니다. 확정하면 저장되고, 다음 수업에서는 참고로만 보입니다.</p></section>';
    if (!s.imp) html += '<section class="card" id="tx-card">' + V.txCardHtml(s) + '</section>';
    html += '<section class="card"><button class="link danger" data-act="delSession">이 수업 기록 삭제</button></section>';
    var lm = M.member(s.memberId), live = done && lm && !lm.sample && M.liveLogOk(lm) && lm.rid && lm.ridSharedAt;
    if (live) html += '<p class="hint" style="padding:0 4px 8px">이 회원에게는 운동일지 주소를 ' + U.ymd(lm.ridSharedAt) + '에 보냈습니다. 이 수업도 같은 주소에 자동으로 올라가니 다시 보내지 않아도 됩니다.' + (lm.ridErr ? ' 지금은 올리지 못한 상태입니다(' + esc(lm.ridErr) + '). 회원 화면에서 다시 올릴 수 있습니다.' : '') + '</p>';
    if (done && !s.imp) html += '<p class="reopen-ln"><button class="link" data-act="reopen">일지 다시 고치기</button><small>확정한 내용을 고치거나 말로 정리한 내용을 더할 때 누릅니다. 수업 확인과 차감은 그대로입니다.</small></p>';
    html += '</main><footer class="foot two">' + (done
      ? '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="share">' + (live ? '주소 다시 보내기' : '회원에게 보내기') + '</button>'
      : '<button class="btn tonal big" data-act="preview">리포트 미리보기</button><button class="btn primary big" data-act="finalize">일지 확정</button>') + '</footer>';
    return html;
  };
  V.lateTx = lateTx; V.aiStateHtml = aiStateHtml; V.planEditHtml = planEditHtml;

  // ---------- 기록 ----------
  // 날짜로 묶는다: 줄마다 날짜를 읽지 않아도 되고, 하루에 몇 번 수업했는지 보인다
  V.log = function () {
    if (!S.sessions.length) return topMain('기록') + '<main class="page"><p class="empty">아직 수업 기록이 없습니다.</p></main>' + tabs('log');
    var of = function (k) { return S.sessions.filter(function (s) { return k === 'all' || (k === 'imp' ? !!s.imp : s.status === k && !s.imp); }); }, hasImp = S.sessions.some(function (s) { return s.imp; }), n = of('draft').length;
    var f = ui.logf === 'imp' && !hasImp ? 'all' : ui.logf, list = of(f).sort(function (a, b) { return b.startAt - a.startAt; }), max = ui.logn || 200, day = '', html = '';
    var chips = [['all', '전체'], ['draft', '검토 필요' + (n ? ' ' + n : '')], ['done', '확정']].concat(hasImp ? [['imp', '옮긴 기록']] : []);
    list.slice(0, max).forEach(function (s) {
      var k = U.ymd(s.startAt);
      if (k !== day) html += (day ? '</div>' : '') + '<h2 class="log-d">' + (near(s.startAt) ? '' : new Date(s.startAt).getFullYear() + '년 ') + U.dayk(s.startAt) + '</h2><div class="rows">';
      day = k; html += sesRow(s, 'log');
    });
    return topMain('기록') + '<main class="page"><section class="card"><div class="chips' + (hasImp ? ' log-f' : '') + '">' + chips.map(function (c) { return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-act="logf" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (list.length ? html + '</div>' + (list.length > max ? '<button class="btn wide" data-act="logMore">더 보기</button>' : '') : '<p class="empty">해당하는 수업이 없습니다.</p>') + '</section></main>' + tabs('log');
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
      var how = NG.IB ? [st.inbodyFirst, st.inbodyLast].map(function (r) { return NG.IB.from(m, r); }).filter(function (x, i, a) { return x && !/[to]/.test(x.by) && !(i && a[0] && a[0].v === x.v); }) : [];   // 선생님만 본다: 리포트에는 나가지 않는다
      how = how.length ? '<p class="hint">' + how.map(function (x) { return esc(ibHow(x)); }).join(' ') + ' 보내기 전에 이 회원의 것이 맞는지 보세요.</p>' : '';
      html += '<section class="card"><h2>인바디 변화</h2><p class="sub">' + esc(st.inbodyFirst.date) + ' → ' + esc(st.inbodyLast.date) + '</p>' + how + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>항목</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' +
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
      sec('1. 수업 녹음과 글 기록', '<ul><li>수업 중 음성을 녹음해 글로 변환하고, AI가 수업일지 초안을 정리합니다.</li><li>녹음과 받아쓴 글은 미국 회사(Microsoft, OpenRouter, ElevenLabs, Groq, Anthropic, Cloudflare)로 보내 글로 바꾸고 정리합니다. 회사마다 하는 일과 보내는 항목은 아래 “국외 처리 업체 안내”를 누르면 나옵니다.</li><li>정리된 기록은 회원님의 정확한 운동 빈도·강도 설정, 운동 목적에 맞춘 프로그램 구성, 부상 방지, 체력과 신체 능력 향상, 그리고 아래의 기록 확인에만 사용합니다.</li><li>녹음 파일은 글로 변환되는 즉시 파기하며, 정리된 수업 기록과 받아쓴 글만 남깁니다. 인터넷이 끊겨 변환하지 못한 녹음은 3일이 지나면 보내지 않고, 앱을 여는 때에 파기합니다.</li><li>받아쓴 글과 수업 시각은 담당 트레이너의 업무용 기기에 보관합니다.</li><li>기록 확인: 일지가 맞게 적혔는지 확인하고 앱을 고치기 위해, 회원님 이름을 뺀 받아쓴 글과 수업일지를 저장 서버(Cloudflare)에도 둡니다. 센터 대표와 AI(Anthropic의 Claude)가 보고, 수업한 날부터 30일이 지나면 지웁니다.</li></ul>') +
      sec('2. 건강 관련 내용 기록', '<ul><li>수업 중 말씀하신 통증·부상 관련 내용을 수업일지에 기록합니다.</li><li>안전을 위해 몸 상태는 트레이너에게 직접 말씀해 주세요.</li></ul>') +
      sec('3. 수업 자동 확인', '<ul><li>녹음하며 진행한 레슨은 수업 진행으로 간주하는 데 동의합니다.</li><li>수업 시간이 끝나면 매번 서명하지 않아도 수업 1회가 확인되고 횟수에서 차감됩니다.</li><li>근거로 수업 시작·종료 시각, 회차, 받아쓴 기록을 보관합니다.</li><li>받아쓴 기록이 남지 않은 수업은 자동으로 확인하지 않고 서명으로 확인합니다.</li><li>기록이 사실과 다르면 담당 트레이너나 데스크에 알려 정정할 수 있습니다.</li></ul>') +
      sec('4. 회원 전용 운동일지 주소', '<ul><li>운동일지를 회원님 전용 주소 하나로 한 번 보내 드립니다. 수업이 끝날 때마다 같은 주소의 내용이 새 기록으로 바뀌며, 따로 알림은 가지 않습니다.</li><li>이 주소에는 회원님 이름, 운동 기록, 수업 요약, 다음 수업 계획이 들어가고, 2번 항목의 건강 관련 내용도 들어갈 수 있습니다.</li><li>주소를 아는 사람은 누구나 볼 수 있으니 다른 사람에게 전달하지 마세요. 그만 받으시려면 말씀해 주시면 주소와 내용을 지웁니다.</li><li>기간 리포트와 수업 하나짜리 링크는 내용이 링크 안에 들어 있어, 보낸 뒤에는 지울 수 없습니다. 받은 대화에서 지워 주세요.</li></ul>') +
      sec('5. 운동 자세 사진·영상', '<ul><li>수업 중 자세 확인을 위해 운동 동작 사진과 10초 이내의 짧은 영상을 찍어 4번 운동일지에 올립니다. 얼굴이 함께 찍힐 수 있습니다.</li><li>사진·영상은 운동일지 주소를 아는 사람이 볼 수 있습니다. 찍지 않기를 원하시면 찍지 않고, 지워 달라고 하시면 지웁니다.</li></ul>') +
      '<details class="cs-more"><summary>국외 처리 업체 안내 (개인정보 보호법 제28조의8)</summary><dl class="kv">' +
      row('이전받는 자와 국가', 'Microsoft Corporation(미국), OpenRouter, Inc.(미국), ElevenLabs, Inc.(미국), Groq, Inc.(미국): 녹음을 글로 바꿉니다. OpenRouter는 녹음을 Microsoft나 ElevenLabs로 전달합니다.<br>Anthropic, PBC(미국): 받아쓴 글로 수업일지 초안을 정리하고, 다음 수업 계획과 기간 리포트의 총평을 만듭니다. 이름을 뺀 받아쓴 글과 수업일지가 맞게 적혔는지 확인합니다.<br>Cloudflare, Inc.(미국): 위 업체들로 가는 전송을 중계하고, 기록 확인에 쓰는 받아쓴 글과 수업일지, 4번 운동일지 내용과 5번 사진·영상을 보관합니다.') +
      row('이전되는 항목', '수업 음성, 받아쓴 글, 수업일지와 운동 기록, 수업 중 메모, 회원 목표·주의사항, 인바디 측정값, 운동 자세 사진·영상. 음성과 글을 정리하는 업체에는 앱이 회원 이름과 연락처를 따로 붙여 보내지 않습니다. 수업 중에 말한 이름은 녹음과 받아쓴 글에 들어갈 수 있습니다. 기록 확인에 쓰는 글에서는 회원 이름을 “회원”으로 바꾸지만, 잘못 받아쓴 이름은 남을 수 있습니다. 4번 운동일지에는 회원 이름이 함께 보관됩니다.') +
      row('이전 시기와 방법', '수업 중 녹음 구간(30초~5분)이 끝날 때마다, 사진·영상은 찍은 직후, 수업이 끝나 일지를 정리할 때, 일지를 고치거나 확정할 때, 운동일지를 보낼 때, 기간 리포트의 총평을 만들 때 암호화된 인터넷 통신(HTTPS)으로 보냅니다. 연결이 끊겨 보내지 못한 녹음은 3일 안에 다시 보냅니다.') +
      row('이용 목적과 보유 기간', '받아쓰기, 수업일지 정리와 기록 확인, 다음 수업 계획과 총평에만 쓰며, 처리한 뒤 각 업체의 정책에 따라 지웁니다. 기록 확인에 쓰는 받아쓴 글과 수업일지는 수업한 날부터 30일이 지나면 저장 서버에서 지웁니다. 4번 운동일지 내용과 5번 사진·영상은 회원님이 지워 달라고 하시거나 주소를 끌 때까지 보관합니다.') +
      row('거부 방법과 결과', '“동의하고 시작”을 누르지 않으면 보내지 않습니다. 그때는 녹음하지 않고 트레이너가 손으로 기록하며, 수업 확인은 종이 수업일지 서명으로 합니다. 동의한 뒤에도 담당 트레이너나 데스크에 말씀하시면 언제든 철회할 수 있습니다.') +
      '</dl></details>' +
      sec('보관과 권리', '<ul><li>기록은 담당 트레이너의 업무용 기기에 저장됩니다. 저장 서버에는 1번의 기록 확인에 쓰는 글과 4번, 5번의 내용을 둡니다.</li><li>언제든 열람·정정·삭제를 요청하거나 동의를 철회할 수 있습니다. 철회하시면 기록 확인에 쓰는 글은 바로 지웁니다.</li></ul>') +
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
      '<p class="sub">지점 공용 PC에서 인바디를 재면 측정값이 이 앱으로 들어옵니다. 인바디에 넣은 휴대폰 번호로 회원을 찾고, 연락처가 비어 있는 회원은 이름으로 찾아 넣습니다. 없는 사람은 “인바디 등록” 폴더에 자동 등록합니다.</p>' +
      (rows || '<p class="empty">연결한 지점이 없습니다.</p>') +
      (cs.length < 3 ? '<label class="fld"><span>' + (cs.length ? '지점 더 연결' : '지점 연결 코드') + '</span><input type="text" id="ib-code" placeholder="NGIB1. 로 시작하는 코드" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="btn-row"><button class="btn primary" data-act="ibAdd">연결</button></div>' : '') +
      '<p class="hint">' + (NG.Auth && NG.Auth.token() ? '로그인한 폰 한 대에서 지점마다 한 번만 넣으면, 다른 선생님 폰은 앱을 열 때 저절로 연결됩니다.' : '저장 서버 업데이트 뒤 로그인하면, 한 폰에서 넣은 코드가 다른 선생님 폰에도 저절로 연결됩니다. 그 전에는 폰마다 넣어야 합니다.') + ' 코드는 공용 PC 인바디 프로그램 폴더의 연결 코드 파일에 있습니다.</p></section>';
  }
  V.ibCard = ibCard;
  // 오늘 화면: 누구인지 정하지 못한 인바디. 이름이 같은 회원이 여럿이거나 번호가 여럿인 사람(id: 저장은 해 두었다)과, 넣지 않은 측정(k: 지운 회원, 이름·번호 없음)
  function ibRow(p) {
    var why = p.id ? '이름이나 번호가 같은 회원이 있음' : p.reason === 'gone' ? '이 폰에서 지운 회원' : '이름·번호 없음';
    return '<div class="row ib-row"><span class="row-main"><span class="row-t">' + esc(p.name || '이름 없음') + (p.tail ? ' · ' + esc(p.tail) : '') + '</span><span class="row-s">' + esc(p.date.slice(5).replace('-', '/')) + (p.time ? ' ' + esc(p.time.slice(0, 5)) : '') + (p.branch ? ' · ' + esc(p.branch) : '') + (p.n > 1 ? ' · 측정 ' + p.n + '건' : '') + ' · ' + why + '</span></span>' +
      '<span class="row-r ib-act">' + (p.id ? '<button class="btn tonal sm" data-act="ibJoin" data-id="' + esc(p.id) + '">회원 고르기</button><button class="link" data-act="ibApart" data-v="' + esc(p.id) + '">다른 사람</button>'
        : '<button class="btn tonal sm" data-act="ibPick" data-v="' + esc(p.k) + '">회원 고르기</button><button class="link" data-act="ibHide" data-v="' + esc(p.k) + '">숨기기</button>') + '</span></div>';
  }
  function ibInbox() {
    var I = NG.IB; if (!I || !I.on()) return '';
    var p = I.pending(), n = p.mine.length + p.none.length;
    if (!n) return '';
    return '<section class="card"><div class="card-h"><h2>인바디 대기함</h2><span class="count warn">' + n + '</span></div>' +
      '<p class="sub">누구의 인바디인지 정하지 못했습니다. “회원 고르기”를 누르고 그 회원을 고르세요.</p>' +
      '<div class="rows">' + p.mine.concat(p.none).map(ibRow).join('') + '</div>' +
      '</section>';
  }
  V.ibInbox = ibInbox;
  // 설정: 지금 어떤 받아쓰기 엔진을 쓰는가(서버가 알려 준 값). 한 번도 확인하지 않았으면 "확인 전", "연결 확인"에서 답을 듣지 못했으면 그 뒤에 새 답을 들을 때까지 "확인하지 못했습니다".
  function sttEngineRow() {
    var r = ui.conn.stt2, no = r && r.no, c = no ? null : r, caps = !c && has(NG.AI, 'caps') ? tryFn(function () { return NG.AI.caps(); }, null) : null;
    if (!c && caps && caps.at > (no || 0) && caps.stt) c = caps.stt;
    var eng = c && Array.isArray(c.engines) ? c.engines : [], cls = c || !no ? 'off' : 'bad', t = no ? '확인하지 못했습니다' : '확인 전';
    var ord = c && Array.isArray(c.order) ? c.order : [], tr = c ? sttBad() : null;
    if (c) {
      if (tr) { cls = 'bad'; t = tr.by ? sttCo(tr.by) + ' (예비 엔진)' : '받아쓰지 못함'; }
      else if (inL(ord, 'mai') || inL(ord, 'scribe')) { cls = 'good'; t = sttOrd(ord).join(' → '); }
      else if (ord.length) t = inL(c.cmp, 'mai') || inL(c.cmp, 'scribe') ? 'Groq (서버에 정해 둔 차례)' : 'Groq large-v3 (새 키를 넣으면 Microsoft MAI)';
      else if (c.v >= 2 && eng.indexOf('scribe') >= 0) { cls = 'good'; t = '새 엔진(ElevenLabs) 준비됨'; }
      else if (c.v >= 2) t = 'Groq large-v3 (새 키를 넣으면 ElevenLabs)';
      else t = '서버를 아직 올리지 않아 기존 엔진을 씁니다';
    }
    return '<div class="conn"><span class="conn-l">받아쓰기 엔진</span><span class="conn-v"><i class="dot ' + cls + '"></i>' + t + '</span></div>' + (c ? sttNotes(c, ord, tr) : '');
  }
  // 받아쓰는 차례를 회사 이름으로(large 와 turbo 는 같은 Groq). sttCo 는 받아쓴 엔진의 이름에서 회사만
  function sttOrd(ord) { return ord.map(function (k) { return k === 'mai' ? 'Microsoft MAI' : k === 'scribe' ? 'ElevenLabs' : 'Groq'; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  function sttCo(id) { return /mai-transcribe/i.test(id) ? 'Microsoft MAI' : /scribe/i.test(id) ? 'ElevenLabs' : 'Groq'; }
  function sttBad() { return has(NG.AI, 'sttTrouble') ? tryFn(function () { return NG.AI.sttTrouble(); }, null) : null; }
  // 앞 엔진을 쓰지 못할 때의 말(연결 상태 카드와 알림 줄). t = AI.sttTrouble(). 돈과 열쇠는 대표만 고칠 수 있다: 다른 선생님에게는 대표에게 알리라고만 한다
  function fixBy(x) { return NG.Auth && NG.Auth.isAdmin && tryFn(function () { return NG.Auth.isAdmin(); }, false) ? x : '대표에게 알려 주세요.'; }
  V.sttTroubleMsg = function (t) {
    var use = t.by ? ' 예비 엔진(' + sttCo(t.by) + ')으로 받아쓰고 있습니다. ' : ' 받아쓰지 못하고 있습니다. ', co = t.or ? 'OpenRouter' : 'ElevenLabs';
    var who = t.k === 'scribe' ? 'ElevenLabs' : 'Microsoft MAI';
    if (t.w === 'login') return '로그인이 풀려' + use + '로그아웃했다가 다시 로그인하세요.';
    if (t.w === 'no') return who + '가 받아쓰지 못해' + use + '설정의 받아쓰기 비교에서 까닭을 볼 수 있습니다.';
    if (t.w === 'cap') return 'OpenRouter 열쇠에 걸어 둔 한도를 다 써' + use + fixBy('openrouter.ai 의 API Keys 에서 한도를 올리세요. 충전만으로는 풀리지 않습니다.');
    if (t.w === 'big') return who + '에 보낼 큰 파일이 저장 서버를 지나지 못해' + use + '앱이 때를 두고 다시 해 봅니다.';
    return t.w === 'key' ? co + ' 열쇠가 맞지 않아' + use + fixBy('서버의 ' + (t.or ? 'OPENROUTER_API_KEY' : 'ELEVENLABS_API_KEY') + ' 값을 확인하세요.') : '받아쓰기 잔액이 없어' + use + fixBy(co + ' 를 충전하세요.');
  };
  // 예비 엔진까지 받아쓰지 못한 구간: 앞 엔진이 돈이나 열쇠 때문에 거절했으면 그 까닭과 할 일. 아니면 ''. miss = 서버가 알려 준 목록
  V.sttMissWhy = function (miss) {
    var x = (Array.isArray(miss) ? miss : []).filter(function (m) { return m && (m.k === 'mai' || m.k === 'scribe') && (m.q || m.w === 'key'); })[0];
    if (!x) return '';
    var co = x.k === 'scribe' && inL(sttSt().engines, 'scribe') ? 'ElevenLabs' : 'OpenRouter';
    return x.cap ? 'OpenRouter 열쇠에 걸어 둔 한도를 다 썼습니다. ' + fixBy('openrouter.ai 의 API Keys 에서 한도를 올리세요.') : x.q ? '받아쓰기 잔액이 없습니다. ' + fixBy(co + ' 를 충전하세요.') : '받아쓰기 열쇠가 맞지 않습니다. ' + fixBy('서버의 ' + (co === 'OpenRouter' ? 'OPENROUTER_API_KEY' : 'ELEVENLABS_API_KEY') + ' 값을 확인하세요.');
  };
  // 받아쓰기 엔진 줄 아래: 문제가 있으면 그 말, 어느 엔진에 새 동의서가 있어야 하는지, 서버의 차례를 쓰지 않는 까닭
  function sttNotes(c, ord, tr) {
    var mai = inL(ord, 'mai'), el = inL(ord, 'scribe') || inL(c.engines, 'scribe'), four = inL(c.engines, 'scribe'), odd = Array.isArray(c.odd) ? c.odd : [];   // four = ElevenLabs 를 직접 부르는 서버: 4판 회원도 쓴다
    var five = (mai ? ['Microsoft MAI'] : []).concat(el && !four && ord.length ? ['ElevenLabs'] : []);
    return (tr ? '<p class="hint warn-t">' + esc(V.sttTroubleMsg(tr)) + ' (' + U.mdw(tr.at) + ' ' + U.hm(tr.at) + ' 확인)</p>' : '') +
      (odd.length ? '<p class="hint warn-t">서버의 받아쓰기 차례(PT_STT_ORDER)에 동의서에 없는 업체(' + esc(odd.map(function (k) { return engOf(k).co || k; }).join(', ')) + ')가 들어 있어 그 차례를 쓰지 않습니다. 서버의 값을 고쳐 주세요.</p>' : '') +
      (ord.length && (five.length || el) ? '<p class="hint">' + (five.length ? five.join('와 ') + '는 새 동의서(5판부터)에 서명한 회원의 수업에 씁니다. ' : '') + (el && four ? 'ElevenLabs는 4판부터 서명한 회원의 수업에 씁니다. ' : '') + '그보다 앞선 동의서에 서명한 회원의 수업은 Groq 엔진으로 받아씁니다.</p>' : '');
  }
  // 설정: 마지막 AI 정리를 실제로 해낸 모델과 방식. 앱을 다시 열어도 보이게, 없으면 가장 최근에 정리한 수업에서 읽는다.
  function lastAiRow() {
    var md = str(NG.AI && NG.AI.lastModel), mode = str(NG.AI && NG.AI.lastMode), at = 0, a = null;
    S.sessions.forEach(function (s) { var x = s && s.ai2; if (x && x.model && (!a || (x.at || 0) > (a.at || 0))) a = x; });
    if (a && (!md || md === a.model)) { if (!md) mode = str(a.mode); md = a.model; at = Number(a.at) || 0; }
    if (!md) return '';
    return '<div class="conn"><span class="conn-l">마지막 AI 정리</span><span class="conn-v">' + esc(modelName(md)) + ' · ' + (mode === 'legacy' ? '기존 방식' : '새 방식') + (at ? ' · ' + U.mdw(at) + ' ' + U.hm(at) : '') + '</span></div>';
  }
  // 설정: AI 정리 모델 고르기. 켜진 칸은 지금 실제로 보내는 모델이고, 저장 서버가 허용하지 않는 모델(서버 변수 PT_AI_MODELS)은 고를 수 없게 둔다.
  function aiModelFld() {
    var AI = NG.AI, list = AI && Array.isArray(AI.MODELS) ? AI.MODELS : [];
    if (!list.length) return '';
    var cur = has(AI, 'modelUse') ? tryFn(function () { return AI.modelUse().k; }, '') : has(AI, 'modelKey') ? tryFn(function () { return AI.modelKey(); }, '') : '';
    var ok = function (k) { return !has(AI, 'modelOk') || tryFn(function () { return AI.modelOk(k); }, true); };
    var fixed = list.some(function (x) { return !ok(x.k); });
    return '<div class="fld model-fld"><span>AI 정리 모델</span><div class="chips">' + list.map(function (x) {
      return '<button class="chip' + (cur === x.k ? ' on' : '') + '" data-act="aiModel" data-v="' + esc(x.k) + '" aria-pressed="' + (cur === x.k ? 'true' : 'false') + '"' + (ok(x.k) ? '' : ' disabled') + '>' + esc(x.label || x.k) + '</button>';
    }).join('') + '</div></div><p class="hint">' + (fixed ? '저장 서버에서 허용한 모델만 고를 수 있습니다. ' : '') + 'Opus는 정리한 글이 가장 자세하고 정확합니다. Sonnet은 정리 비용이 절반 이하이고, 글이 조금 짧으며 “확인이 필요한 항목”이 한두 개 더 나올 수 있습니다. 고른 모델을 서버에서 쓸 수 없으면 다른 모델로 넘어가 정리합니다. 어느 모델로 정리했는지는 검토 화면의 AI 정리 칸에 나옵니다.</p>';
  }
  // 설정: 마지막 녹음 품질 점검 결과(있을 때만). 저장 모양이 달라도 깨지지 않게 아는 값만 읽는다.
  function micCheckRow(mc) {
    if (!mc || typeof mc !== 'object') return '';
    var v = str(mc.verdict || mc.msg || (mc.ok === true ? '좋음' : mc.ok === false ? '확인 필요' : '')).slice(0, 80), at = Number(mc.at) || 0;
    if (!v && !at) return '';
    return '<div class="conn"><span class="conn-l">최근 품질 점검</span><span class="conn-v">' + (at ? U.mdw(at) + ' ' + U.hm(at) : '') + (v ? (at ? ' · ' : '') + esc(v) : '') + '</span></div>';
  }
  // 설정: "연결 상태" 카드. 입력 칸이 없는 카드라, 연결 확인이 끝나거나 서버가 알려 준 값이 새로 오면 이 카드만 바꿔 그린다(app.js connDraw)
  function connCard() {
    var use = has(NG.AI, 'usage') ? tryFn(function () { return NG.AI.usage(); }, null) : null;
    if (!use) use = { stt: 0, sttCap: '-', ai: 0, aiCap: '-' };
    return '<section class="card" id="conn-card"><div class="card-h"><h2>연결 상태</h2><button class="btn ghost sm" data-act="connCheck"' + (ui.conn.busy ? ' disabled' : '') + '>' + (ui.conn.busy ? '확인 중' : '연결 확인') + '</button></div>' + connRow('받아쓰기 서버', ui.conn.stt) + connRow('AI 정리 서버', ui.conn.ai) + sttEngineRow() + (ui.conn.ai2 ? connRow('새 AI 모델', ui.conn.ai2) : '') + lastAiRow() + selfRows() +
      '<div class="legend"><span><i class="dot good"></i>준비됨</span><span><i class="dot bad"></i>문제 있음</span><span><i class="dot off"></i>확인 전</span></div><div class="conn"><span class="conn-l">오늘 이 기기 사용량</span><span class="conn-v">받아쓰기 ' + use.stt + ' / ' + use.sttCap + '회 · AI 정리 ' + use.ai + ' / ' + use.aiCap + '회</span></div>' +
      '<p class="hint">' + (newServer() ? '하루 사용 횟수는 이 기기마다 위 숫자까지입니다. 저장 서버의 하루 한도는 피티앤골프 앱과 따로 셉니다.' : '피티앤골프 앱과 같은 서버를 쓰고, 서버의 하루 한도도 함께 씁니다. 그 한도를 이 앱이 다 쓰지 않도록 기기마다 하루 사용 횟수를 위 숫자까지로 막아 두었습니다.') + ' AI 확인은 짧은 호출을 1~3회 사용합니다.</p>' + aiModelFld() + '</section>';
  }
  V.connCard = connCard;
  // 설정: 앱이 스스로 하는 두 가지(일지 확인 기록, 운동 이름 모으기)가 돌고 있는지. 그것을 받는 서버일 때만 보인다
  function selfRows() {
    if (!NG.Look || !(lookOn() || wordsOn())) return '';
    var i = tryFn(function () { return NG.Look.info(); }, null); if (!i) return '';
    var line = function (l, ok, t) { return '<div class="conn"><span class="conn-l">' + l + '</span><span class="conn-v"><i class="dot ' + (ok ? 'good' : 'off') + '"></i>' + t + '</span></div>'; };
    return (wordsOn() ? line('운동 이름', !!i.at, i.all.toLocaleString() + '개' + (i.more ? ' (센터에서 배운 ' + i.more + '개)' : '') + (i.at ? '' : ' · 아직 받지 않음')) : '') +
      (lookOn() ? line('일지 확인 기록', !i.wait, i.wait ? '올릴 것 ' + i.wait + '개' : '모두 올림') : '');
  }

  // ---------- 받아쓰기 비교 창 (app.js 의 A.cmpSheet) ----------
  function engOf(id) { return L.STT_ENG.filter(function (x) { return x.id === id; })[0] || { id: id, n: id }; }
  function usd50(e) { return e.usd == null ? '' : '$' + (e.usd * 50 / 60).toFixed(2); }   // 50분 수업 하나의 값
  function cmpRuns() { return Array.isArray(S.set.sttCmp) ? S.set.sttCmp : []; }
  V.cmpRuns = cmpRuns;
  // 엔진 이름 옆의 꼬리표와 값: 무료로 쓸 수 있는 만큼, 50분 수업 하나의 값, 한 달에 수업 500개일 때의 값
  function engTag(e) { return e.usd == null ? '' : '<span class="tag' + (e.day ? ' free' : '') + '">' + (e.day ? '무료 하루 ' + e.day + '수업' : e.free ? '시험은 무료' : '유료') + '</span>'; }
  function engCost(e) { return usd50(e) ? '50분 수업 ' + usd50(e) + (e.mo ? ' · 한 달 500수업이면 약 $' + e.mo : '') + (e.till ? ' (행사 값)' : '') : ''; }
  // 값이 언제까지인지 정해져 있는 엔진이 표에 있으면 표 아래에 적는다
  function tillNote(l) { return l.filter(function (x) { return x.e.till && x.e.mo; }).map(function (x) { return '* ' + x.e.n + '의 값은 ' + x.e.till + '.'; }).join(' '); }
  function engRows(on) {
    return '<div class="rows">' + L.STT_ENG.map(function (e) {
      var ok = on.indexOf(e.id) >= 0;
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(e.n) + ' ' + engTag(e) + '</span><span class="row-s">' + esc([e.d, e.free, engCost(e).replace(' (행사 값)', ''), e.till && '이 값은 ' + e.till].filter(Boolean).join('. ')) + (ok ? '' : '<br>켜는 데 필요한 것: ' + esc(e.on)) + '</span></span><span class="row-r' + (ok ? ' live' : '') + '">' + (ok ? '비교함' : on.length ? '꺼짐' : '') + '</span></div>';
    }).join('') + '</div><p class="hint">값은 2026년 12월에 확인한 공개 가격입니다. 무료 한도는 회사가 바꿀 수 있습니다. 켜는 방법은 저장소의 서버 올리기 안내에 있습니다.</p>';
  }
  // 서버가 알려 준 Groq 의 하루 요청 한도로 요금제를 말한다(2026년 12월 14일부터 무료는 하루 100번이다)
  function groqPlan() {
    var n = Number(S.set.groqRd) || 0;
    return !n ? '' : '<p class="hint' + (n <= 100 ? ' warn-t' : '') + '">지금 서버의 Groq 열쇠는 ' + (n <= 100 ? '무료 요금제입니다(엔진마다 하루 ' + n + '번까지). 소리로는 하루 2시간쯤이라 수업 두세 개면 다 씁니다.' : '엔진마다 하루 ' + n.toLocaleString() + '번까지 쓸 수 있습니다. 위의 무료 한도보다 넉넉한 요금제입니다.') + '</p>';
  }
  function cmpCtl(c, on) {
    if (c.phase === 'wait') return '<div class="ai-st run"><i class="spin"></i><span>서버에 어떤 엔진이 있는지 묻는 중</span></div>';
    if (!on.length) return '<p class="verdict warn">' + (c.no ? '저장 서버의 답을 받지 못했습니다. 인터넷 연결을 확인하고 창을 닫았다가 다시 열어 주세요.' : '저장 서버에 새 파일을 올린 뒤에 쓸 수 있습니다.') + '</p>' +
      '<p class="hint">같은 녹음 하나를 아래 엔진들에 보내 받아쓴 글과 정확도를 나란히 보여 줍니다. 엔진마다 필요한 것을 서버에 넣어야 나옵니다.</p>' + engRows(on);
    var rec = c.phase === 'rec', run = c.phase === 'run', w = L.CMP_TEXTS.filter(function (x) { return x.k === c.k; })[0], off = L.STT_ENG.filter(function (e) { return on.indexOf(e.id) < 0; }).length;
    // 녹음하는 동안에는 읽을 글만 남긴다. 멈추는 단추는 창 아래에 붙어 있다(cmpFoot): 긴 글을 굴려 읽어도 늘 보인다
    return (rec ? '' : '<p class="sub">같은 녹음 하나를 여러 엔진에 보내 받아쓴 글을 나란히 보여 줍니다. 수업 때처럼 마이크를 차고, 음악이 나오는 곳에서 해 보세요.</p>' +
      '<div class="chips">' + L.CMP_TEXTS.map(function (x) { return '<button class="chip' + (x.k === c.k ? ' on' : '') + '" data-act="cmpPick" data-v="' + x.k + '" aria-pressed="' + (x.k === c.k ? 'true' : 'false') + '"' + (run ? ' disabled' : '') + '>' + esc(x.n) + '</button>'; }).join('') + '</div>') +
      (w.t ? '<p class="hint">아래 글을 수업할 때 목소리로 읽어 주세요.</p><p class="cmp-say">' + esc(w.t) + '</p>' : '<p class="cmp-say">' + esc(w.d) + '</p>') +
      (rec ? '' : run ? '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중</span></div>'
        : '<button class="recap-btn" data-act="cmpMic">' + ((V.IC && V.IC.mic) || '') + '<span>눌러서 녹음</span></button>') +
      (c.err ? '<p class="rec-err">' + esc(c.err) + '</p>' : '') +
      (rec || run ? '' : '<p class="hint">' + esc(cmpTo(on)) + ' 회원 목소리가 들어가지 않게 해 주세요. 한 번에 오늘 받아쓰기 횟수를 ' + on.length + '회 씁니다.</p>' +
        '<details class="cmp-eng"' + (on.length < 3 ? ' open' : '') + '><summary>엔진과 값' + (off ? ' · 아직 켜지 않은 엔진 ' + off + '개' : '') + '</summary>' + engRows(on) + '</details>');
  }
  function cos(on) { return on.map(function (id) { return engOf(id).co || engOf(id).n; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  // 녹음이 어디로 가는지. MAI 가 켜져 있으면 OpenRouter 열쇠가 있는 서버다(그 엔진들은 OpenRouter 를 거쳐 간다)
  function cmpTo(on) { return '녹음을 받는 회사: ' + cos(on).concat(on.indexOf('mai') >= 0 ? ['OpenRouter(중계)'] : []).join(', ') + '.' + (on.indexOf('gemini') >= 0 ? ' 구글은 무료로 쓰는 동안 받은 소리를 제품 개선에 쓸 수 있습니다.' : ''); }
  function cmpBest(c, ids) {   // 가장 잘 받아쓴 엔진들(같은 점수면 모두)
    var ok = ids.filter(function (id) { return c.res[id].sc; }); if (ok.length < 2) return [];
    var key = function (id) { var s = c.res[id].sc; return s.hit * 1000 - s.extra.length * 1000 + s.acc; }, top = Math.max.apply(null, ok.map(key));
    return ok.filter(function (id) { return key(id) === top && c.res[id].sc.hit > 0; });
  }
  function nears(s) { return s.items.filter(function (i) { return i.as; }).map(function (i) { return i.t + ' → ' + i.as; }).join(', '); }
  function cmpPlay(c) { return c && c.url ? '<h3 class="cmp-t">받아쓴 결과</h3><p class="hint">엔진에 보낸 소리(' + c.sec + '초)</p><audio controls src="' + c.url + '"></audio>' : ''; }
  function cmpOut(c) {
    if (!c.ids.length) return '';
    var done = !c.ids.some(function (id) { return c.res[id].st === 'run'; }), quiet = c.ran === 'quiet';
    var ids = c.ids.slice(), pt = function (id) { var x = c.res[id]; return x.st !== 'ok' ? -1e9 : x.sc ? x.sc.hit * 1000 - x.sc.extra.length * 1000 + x.sc.acc : -x.t.length; };
    if (done && c.ran !== 'free') ids.sort(function (a, b) { return pt(b) - pt(a) || c.ids.indexOf(a) - c.ids.indexOf(b); });   // 다 온 뒤에만 차례를 바꾼다(읽는 동안 줄이 움직이지 않게)
    var best = done ? cmpBest(c, ids) : [], errs = ids.filter(function (id) { return c.res[id].st === 'err'; }).length;
    return ids.map(function (id) {
      var e = engOf(id), x = c.res[id], s = x.sc, miss = s ? s.items.filter(function (i) { return !i.ok; }).map(function (i) { return i.t; }) : [];
      return '<section class="cmp-r"><div class="cmp-h"><b>' + esc(e.n) + '</b>' + engTag(e) + (best.indexOf(id) >= 0 ? '<span class="tag pr best">가장 정확</span>' : '') + '</div>' +
        (x.st === 'run' ? '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중</span></div>'
          : x.st === 'err' ? '<p class="rec-err">' + esc(x.msg) + '</p><button class="btn ghost sm" data-act="cmpAgain" data-v="' + esc(id) + '"' + (done ? '' : ' disabled') + '>다시 보내기</button>'
          : (s ? '<p class="cmp-s"><b>' + s.total + '개 중 ' + s.hit + '개</b> 맞음 · 글자 ' + s.acc + '%</p>' : quiet ? '<p class="cmp-s"><b>' + (x.t ? '하지 않은 말을 적음' : '아무것도 적지 않음(맞음)') + '</b></p>' : '') +
            (miss.length ? '<p class="hint">놓친 말: ' + esc(miss.join(', ')) + '</p>' : '') + (s && nears(s) ? '<p class="hint">비슷하게 적은 말(앱이 알아듣습니다): ' + esc(nears(s)) + '</p>' : '') + (s && s.extra.length ? '<p class="hint warn-t">읽지 않은 말: ' + esc(s.extra.join(', ')) + '</p>' : '') +
            (x.t ? '<p class="tx">' + esc(x.t) + '</p>' : quiet ? '' : '<p class="hint warn-t">받아쓴 글이 없습니다.</p>')) +
        '<p class="cmp-c">' + esc([engCost(e), x.usd && c.sec ? '이 녹음에 실제로 든 값 $' + x.usd.toFixed(4) + '(50분이면 $' + (x.usd / c.sec * 3000).toFixed(2) + ')' : '', x.ms ? '답한 시간 ' + (x.ms / 1000).toFixed(1) + '초' : ''].filter(Boolean).join(' · ')) + '</p></section>';
    }).join('') + (done ? groqPlan() + '<div class="btn-col cmp-btns">' + (errs > 1 ? '<button class="btn tonal wide" data-act="cmpAgain" data-v="">답하지 못한 엔진 ' + errs + '개 모두 다시 보내기</button>' : '') +
      (c.saved ? '<button class="btn ghost wide" data-act="cmpSkip">글을 잘못 읽었으면 이 녹음을 점수에서 빼기</button>' : c.skip ? '<p class="hint">이 녹음은 점수에서 뺐습니다.</p>' : '') +
      '<button class="btn tonal wide" data-act="cmpCopy">결과 복사</button></div><div id="cmp-copy"></div>' : '');
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) + '%' : '-'; }
  // → { l: 점수가 높은 차례로 엔진마다 한 줄, n: 함께 들은 횟수, out: 함께 들은 것이 모자라 뺀 엔진을 말하는 글 }
  function cmpSumRows() {
    var s = L.cmpSum(cmpRuns()), m = s.rows;
    return {
      l: Object.keys(m).sort(function (a, b) { var x = m[a], y = m[b]; return (y.total ? (y.hit - y.extra) / y.total : -9) - (x.total ? (x.hit - x.extra) / x.total : -9) || y.acc - x.acc; }).map(function (id) { return Object.assign({ e: engOf(id) }, m[id]); }), n: s.n,
      out: Object.keys(s.out).length ? '다른 엔진과 함께 들은 녹음이 모자라 표에서 뺀 엔진: ' + Object.keys(s.out).map(function (id) { return engOf(id).n + '(' + s.out[id] + '번)'; }).join(', ') : ''
    };
  }
  // 모은 점수를 말로: 가장 잘 받아쓴 엔진, 그중 가장 싼 것, 무료로 쓸 수 있는 것 가운데 가장 나은 것. 우연으로도 벌어질 만한 차이는 같다고 본다(L.cmpTop)
  // 말없이 녹음한 것에서 말을 지어낸 엔진(lie)은 따로 말하고, 가장 싼 것은 지어내지 않은 엔진에서 고른다. 세 번을 채우기 전에는 어느 것이 낫다고 권하지 않는다
  function cmpSay(r) {
    var ok = r.l.filter(function (x) { return x.n && x.total; }), nm = function (x) { return x.e.n; };
    if (ok.length < 2) return '';
    var top = L.cmpTop(ok), good = top.filter(function (x) { return !x.qBad; }), lie = ok.filter(function (x) { return x.qBad; }), mix = good.length > 0 && good.length < top.length;
    var cheap = (mix ? good : top).slice().sort(function (a, b) { return (a.e.mo || 1e9) - (b.e.mo || 1e9); })[0], free = ok.filter(function (x) { return x.e.day; })[0];
    var clean = good.length ? null : ok.filter(function (x) { return !x.qBad; })[0];   // 점수가 높은 엔진이 모두 말없이 한 녹음에서 글을 지어냈을 때, 그러지 않은 엔진 중 으뜸
    var few = ok[0].total < 30, best = ok.filter(function (x) { return x.hit - x.extra === ok[0].hit - ok[0].extra; });
    var s = [top.length === ok.length ? '엔진끼리 점수 차이가 아직 뚜렷하지 않습니다' : top.map(nm).join(', ') + ' 점수가 ' + (top.length > 1 ? '비슷하게 ' : '') + '가장 높습니다'], made = lie.length ? ['말이 없을 때 하지 않은 말을 적은 엔진이 있습니다: ' + lie.map(nm).join(', ')] : [];
    var pick = mix && good.length < 2 ? ['점수가 높으면서 지어내지 않은 엔진은 ' + nm(good[0]) + ' 하나입니다'] : clean ? ['지어내지 않은 엔진 중에서는 ' + nm(clean) + (clean === free ? '(무료 한도 있음)' : '') + ' 점수가 가장 높습니다(맞힌 말 ' + pct(clean.hit, clean.total) + ')'] : top.length > 1 && cheap.e.mo ? [(mix ? '점수가 높으면서 지어내지 않은 엔진 중에서는 ' : '그중 ') + nm(cheap) + ' 쪽이 가장 쌉니다'] : [];
    s = few ? ['지금까지는 ' + (best.length === ok.length ? '모든 엔진의 점수가 같습니다' : best.map(nm).join(', ') + ' 점수가 가장 높습니다'), '아직 ' + r.n + '번 들은 점수라 고르기에는 이릅니다'].concat(made) : s.concat(mix || clean ? made.concat(pick) : pick.concat(made));
    if (ok[0].hit / ok[0].total < 0.7) s.push('가장 잘 받아쓴 엔진도 열에 셋 넘게 놓쳤습니다. 엔진보다 마이크 위치와 음악 소리를 먼저 바꿔 보세요');
    if (!few && free && free !== clean && top.indexOf(free) < 0) s.push('무료로 쓸 수 있는 것 중에서는 ' + nm(free) + ' 점수가 가장 높습니다(맞힌 말 ' + pct(free.hit, free.total) + ')');
    if (ok[0].total < 60) s.push('글을 바꿔 가며 ' + Math.ceil((60 - ok[0].total) / 11) + '번쯤 더 읽으면 믿을 수 있는 결과가 됩니다');   // 맞힐 말 60개쯤이면 뚜렷한 차이(100개에 15개)를 열에 아홉은 가려낸다
    return s.join('. ') + '.';
  }
  function cmpQ(x) { return x.q ? '말없이 ' + x.q + '번 중 ' + (x.qBad ? x.qBad + '번 지어냄' : '지어낸 적 없음') : ''; }
  function cmpSum(c) {
    var r = cmpSumRows(), l = r.l, say = cmpSay(r); if (!l.length) return '';
    return '<h3 class="cmp-t">지금까지 비교한 점수</h3>' + (say ? '<p class="cmp-say2">' + esc(say) + '</p>' : '') + (r.n ? '<p class="hint">' + (l.length > 1 ? '아래 엔진이 모두 들은 녹음 ' : '읽은 녹음 ') + r.n + '번으로 셉니다. 한 달 값은 수업 500개일 때입니다.</p>' : '') +
      '<table class="tbl cmp-tbl"><thead><tr><th>엔진</th><th>맞힌 말</th><th>없던 말</th><th>한 달</th></tr></thead><tbody>' + l.map(function (x) {
      return '<tr><td>' + esc(x.e.n) + '<small>' + esc(x.n ? '글자 ' + x.acc + '%' : '') + (x.q ? (x.n ? ' · ' : '') + '<span' + (x.qBad ? ' class="warn-t"' : '') + '>' + esc(cmpQ(x)) + '</span>' : '') + '</small></td><td>' + pct(x.hit, x.total) + '</td><td>' + (x.n ? x.extra + '개' : '-') + '</td><td>' + (x.e.mo ? '$' + x.e.mo + (x.e.till ? '*' : '') : '-') + '</td></tr>';
    }).join('') + '</tbody></table>' + (r.out ? '<p class="hint">' + esc(r.out) + '</p>' : '') + (tillNote(l) ? '<p class="hint">' + esc(tillNote(l)) + '</p>' : '') + '<p class="hint">음악이 나올 때, 다른 선생님이 옆에서 말해 줄 때, 아무 말도 하지 않을 때도 해 보세요. 점수만 이 폰에 남고, 소리와 받아쓴 글은 창을 닫으면 사라집니다.</p>' +
      '<button class="btn ghost sm" data-act="cmpClear">' + (c && c.clr ? '한 번 더 누르면 지웁니다' : '점수 지우기') + '</button>';
  }
  V.cmpParts = function (c, on) { return { ctl: cmpCtl(c, on), play: cmpPlay(c), out: cmpOut(c), sum: cmpSum(c) }; };
  // 창 아래에 붙은 줄: 평소에는 닫기, 녹음하는 동안에는 시간·소리 크기와 멈춤·버리기
  V.cmpFoot = function (rec) {
    return rec ? '<div class="cmp-rec"><p class="rec-in"><span class="rec-in-t"><i class="dot rec pulse"></i>녹음 중 <b id="cmp-el">00:00</b></span><span class="lv big" title="들어오는 소리 크기"><i id="cmp-lv"></i></span></p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="cmpDrop">버리기</button><button class="btn primary" data-act="cmpMic">멈추고 보내기</button></div></div>'
      : '<button class="btn tonal" data-act="sheetClose">닫기</button>';
  };
  // 대화창에 붙여 넣을 수 있는 글
  V.cmpCopy = function (c) {
    var w = c && L.CMP_TEXTS.filter(function (x) { return x.k === c.ran; })[0], out = ['받아쓰기 비교 ' + U.ymd(Date.now()) + (w ? ' · ' + w.n : '') + (c && c.sec ? ' · ' + c.sec + '초' : '') + (c && c.mic ? ' · 마이크 ' + c.mic : '')];
    if (c) c.ids.forEach(function (id) {
      var x = c.res[id], s = x.sc, miss = s ? s.items.filter(function (i) { return !i.ok; }).map(function (i) { return i.t; }) : [];
      out.push('', '[' + engOf(id).n + '] ' + (engOf(id).day ? '무료 한도 있음 · ' : engOf(id).free ? '시험은 무료 · ' : engOf(id).usd ? '유료 · ' : '') + (x.st !== 'ok' ? x.msg || '받아쓰는 중' : (s ? s.hit + '/' + s.total + ' · 글자 ' + s.acc + '%' + (miss.length ? ' · 놓침 ' + miss.join(', ') : '') + (nears(s) ? ' · 비슷하게 적음 ' + nears(s) : '') + (s.extra.length ? ' · 읽지 않은 말 ' + s.extra.join(', ') : '') : '') + (x.ms ? ' · ' + (x.ms / 1000).toFixed(1) + '초' : '')));
      if (x.st === 'ok') out.push(x.t || '(받아쓴 글 없음)');
    });
    var r = cmpSumRows(), l = r.l;
    if (l.length) { out.push('', '지금까지' + (cmpSay(r) ? ': ' + cmpSay(r) : '')); l.forEach(function (x) { out.push(x.e.n + ': ' + x.n + '번 · 맞힌 말 ' + pct(x.hit, x.total) + ' · 읽지 않은 말 ' + x.extra + '개 · 글자 ' + x.acc + '%' + (x.q ? ' · ' + cmpQ(x) : '') + (x.e.mo ? ' · 한 달 500수업이면 약 $' + x.e.mo + (x.e.till ? '*' : '') : '')); }); if (r.out) out.push(r.out); if (tillNote(l)) out.push(tillNote(l)); }
    return out.join('\n');
  };
  V.settings = function () {
    var st = S.set, hasSample = S.members.some(function (m) { return m.sample; });
    var seg = [180, 300];
    return topMain('설정') + '<main class="page">' + moveCard() + acctCard() +
      '<section class="card"><h2>트레이너</h2><label class="fld"><span>이름</span><input type="text" data-inp="set" data-k="trainer" value="' + esc(st.trainer || '') + '" maxlength="20"></label><label class="fld"><span>지점</span><input type="text" data-inp="set" data-k="branch" value="' + esc(st.branch || '') + '" maxlength="20"></label></section>' +
      '<section class="card"><h2>수업</h2>' +
      '<div class="tog"><span>시간이 끝나면 자동 종료</span><button class="switch' + (st.autoEnd !== false ? ' on' : '') + '" data-act="setToggle" data-k="autoEnd" role="switch" aria-checked="' + (st.autoEnd !== false) + '"><i></i></button></div>' +
      '<div class="tog"><span>수업 시작 때 녹음 자동 시작<small>녹음에 동의한 회원만</small></span><button class="switch' + (st.recOn !== false ? ' on' : '') + '" data-act="setToggle" data-k="recOn" role="switch" aria-checked="' + (st.recOn !== false) + '"><i></i></button></div>' +
      '<div class="fld"><span>녹음 구간 길이</span><div class="chips">' + seg.map(function (v) { return '<button class="chip' + (Number(st.segSec) === v ? ' on' : '') + '" data-act="segSec" data-v="' + v + '">' + (v / 60) + '분</button>'; }).join('') + '</div></div><p class="hint">구간이 끝날 때마다 받아쓰기로 보냅니다. 3분은 글이 더 빨리 올라오고, 5분은 서버 호출 수가 줄어듭니다.</p></section>' +
      '<section class="card"><div class="card-h"><h2>마이크</h2><button class="btn ghost sm" data-act="micSheet">고르기·시험</button></div>' +
      '<div class="conn"><span class="conn-l">녹음 입력</span><span class="conn-v">' + (st.micId || st.micLabel ? esc(st.micLabel || '고른 마이크') : '자동(무선 마이크를 찾으면 그쪽으로)') + '</span></div>' +
      '<div class="conn"><span class="conn-l">소리 처리</span><span class="conn-v">' + (st.micProc === true && !nat() ? '폰 소음 제거 켬' : '소리 그대로(무선 마이크에 맞음)') + '</span></div>' +
      micCheckRow(st.micCheck) +
      '<div class="btn-col"><button class="btn tonal" data-act="cmpSheet">받아쓰기 비교 (무료·유료 엔진)</button></div>' +
      '<div class="tog"><span>녹음이 끊기거나 소리가 안 들어오면 알림<small>' + (nat() ? '이 앱을 열어 두었을 때의 소리와 진동입니다. 화면을 껐을 때의 알림은 폰의 알림 설정에서 바꿉니다.' : '소리와 진동으로 알립니다. 진동은 안드로이드만 됩니다.') + '</small></span><button class="switch' + (st.beep !== false ? ' on' : '') + '" data-act="setToggle" data-k="beep" role="switch" aria-checked="' + (st.beep !== false) + '"><i></i></button></div>' +
      '<p class="hint">무선 마이크를 쓸 때: 수신기를 폰에 꽂고 “고르기·시험”에서 “녹음 품질 점검(8초)”으로 소리 크기와 받아쓴 결과를 확인하세요. ' + (nat() ? '화면을 꺼도 녹음이 이어집니다.' : '“폰 소음 제거 쓰기”는 꺼 둡니다. 수업 중에는 폰을 한 곳에 두고 이 앱 화면을 켜 둡니다.') + ' 수업 화면의 “입력”에 지금 녹음 중인 마이크 이름이 나옵니다.</p></section>' +
      connCard() +
      al('setCard') +
      V.cntCard() + crmCard() + ibCard() +
      '<section class="card"><h2>자료</h2><p class="sub">회원 ' + S.members.length + '명 · 수업 ' + S.sessions.length + '건 · 이 기기에 저장됨' + (ui.persisted === true ? ' · 저장소 보호 켜짐' : ui.persisted === false ? ' · 저장소 보호 꺼짐' : '') + '</p>' +
      '<div class="btn-col"><button class="btn tonal" data-act="exportData">백업 파일 내보내기</button><button class="btn tonal" data-act="importData">백업 파일 가져오기</button><button class="btn tonal" data-act="mergeData">백업 파일 합치기</button><button class="btn tonal" data-act="tableSheet">표로 지난 기록 가져오기</button><button class="btn tonal" data-act="oldAddr">받은 주소로 운동일지 끄기</button>' +
      (hasSample ? '<button class="btn ghost" data-act="sampleRemove">샘플 회원 지우기</button>' : '<button class="btn ghost" data-act="sampleLoad">샘플 회원 불러오기</button>') + '</div>' +
      '<input type="file" id="imp-file" accept="application/json,.json" hidden><input type="file" id="mrg-file" accept="application/json,.json" hidden>' +
      '<p class="hint">가져오기는 이 기기의 자료를 백업 파일 내용으로 바꿉니다. 합치기는 이 기기의 자료를 그대로 두고 백업 파일의 회원과 수업을 더합니다. 표로 가져오기는 스프레드시트의 지난 운동 기록을 옮긴 기록으로 넣습니다.</p><p class="hint">' + (nat() ? '이 앱은 자료의 사본을 폰 안에 따로 두고, 폰이 자료를 지우면 그것으로 되살립니다. 폰을 바꾸거나 이 앱을 지우면 사본까지 사라지니 주 1회 백업 파일을 내보내 두세요. 브라우저나 홈 화면 앱에서 쓰던 자료는 저절로 넘어오지 않습니다. 쓰던 앱에서 백업 파일을 내보낸 뒤 여기서 가져오세요.'
        : '폰을 바꾸거나 브라우저 자료를 지우면 기록이 사라집니다. 주 1회 백업 파일을 내보내 두세요. 아이폰은 사파리와 홈 화면 앱의 자료가 따로 저장되니, ' + (ui.saf || NG.darkOk() ? '수업은 지금 연 이 화면에서만 하세요.' : '수업은 한쪽에서만 하세요. 화면이 꺼지면 홈 화면 앱은 녹음이 끊기므로 사파리가 낫습니다.') + (ui.saf ? ' 사파리는 7일 동안 열지 않은 앱의 자료를 지울 수 있습니다.' : '')) + '</p></section>' +
      '<section class="card"><h2>앱</h2><p class="sub">내셔널짐 PT 수업일지 v' + NG.VER + '</p>' + V.natCard(ui.nat) + '<div class="btn-col"><a class="btn tonal" href="#/help">사용법</a><button class="btn ghost" data-act="updateCheck">새 버전 확인</button></div></section>' +
      '</main>' + tabs('settings');
  };

  // ---------- 사용법 ----------
  V.help = function () {
    function sec(t, items) { return '<section class="card"><h2>' + t + '</h2><ol class="help">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></section>'; }
    var use = has(NG.AI, 'usage') ? tryFn(function () { return NG.AI.usage(); }, {}) : {};
    return topSub('사용법', '#/settings') + '<main class="page">' +
      sec('수업 한 번의 흐름', ['오늘 화면에서 “50분 수업 시작”을 누르고 회원을 고릅니다. 다른 시간이면 그 아래의 70분, 25분, 35분을 누릅니다. 잘못 골랐으면 수업 화면의 “더보기”에서 바꿉니다.', '타이머가 돌고, 녹음에 동의한 회원이면 녹음이 시작됩니다. 무선 마이크를 차고 평소처럼 수업합니다. ' + (nat() ? '화면을 꺼도 녹음이 이어집니다.' : '폰은 화면을 켠 채 한 곳에 둡니다. 어둡게 두려면 녹음 칸의 “화면 어둡게”를 누릅니다.'), '수업 화면의 녹음 칸에서 소리 막대가 움직이는지, “방금 받아쓴 말”이 올라오는지 가끔 봅니다. 주황색 경고 줄이 뜨면 적힌 대로 확인합니다.' + (midOn() ? ' “지금까지 알아들은 운동”에 방금 한 운동이 없으면 이름을 한 번 더 또렷이 말합니다.' : ''), '운동을 손으로 넣지 않아도 됩니다. 수업이 끝나면 AI가 받아쓴 글에서 오늘 한 운동을 찾아, 한 순서대로 근거가 된 말과 함께 보여 줍니다. 지난번에 세운 계획은 일지에 저절로 들어가지 않습니다. 수업 화면의 “지난번에 세운 계획 보기”에서 참고하고, 오늘 하는 운동이면 “넣기”를 누릅니다.', '“수업 종료”를 누르거나 시간이 끝나면 AI가 일지를 정리합니다. 보통 30초~2분 걸립니다. AI 정리 칸에 나가도 된다고 적혀 있으면 화면을 끄거나 다른 앱을 써도 끝까지 됩니다.' + (nat() ? '' : ' 그동안 폰에 마이크 표시가 켜져 있는 것은 앱이 멈추지 않게 열어 둔 것이고, 소리는 담지 않습니다.'), '검토 화면에서 AI가 찾은 운동마다 “맞음”이나 “아님”을 누르고, 이름이나 숫자가 다르면 “고치기”를 눌러 말로 고칩니다. 맞음으로 확인한 운동만 회원 운동일지에 나갑니다.', '요약, 잘한 점, 코칭 포인트를 읽고 필요하면 고친 뒤 “일지 확정”을 누릅니다.', '확정한 일지는 회원 운동일지 주소에 올라갑니다. 주소를 아직 보내지 않은 회원은 “회원에게 보내기”로 카카오톡에 한 번 보냅니다.']) +
      sec('AI가 찾은 운동 확인', ['주황 점선 테두리 카드가 AI가 음성에서 찾은 운동입니다. 무게·횟수와 “근거”에 적힌 말이 수업 내용과 맞는지 봅니다.', '오늘 한 운동이면 “맞음”, 하지 않은 운동이면 “아님”을 누릅니다. 아님으로 지운 운동은 다시 정리해도 나오지 않습니다.', '이름이나 숫자가 다르면 “고치기”를 누르고 맞는 운동을 말합니다. “누워서 하는 밴드 골반 내회전, 15개 2세트”처럼 한 번에 말해도 되고, 아래에 나오는 추천 이름과 숫자를 눌러도 됩니다. 바뀔 내용을 보고 “고치고 맞음”을 누르면 들어갑니다. 누르기 전에는 바뀌지 않습니다. 잘못 말했으면 “12개, 아니 15개”처럼 이어서 고쳐 말하면 됩니다. 선생님이 지은 이름은 말한 그대로 들어갑니다. 앱이 잘 모르겠으면 추천 이름의 맨 끝에 말한 그대로가 나오니 그것을 누르세요.', '이름이 심하게 잘못 들렸어도 횟수나 시간까지 말한 운동은 카드로 올라오고, “이름 확인 필요”와 들린 말이 함께 적힙니다. 이름이 맞으면 “맞음”을, 한 운동은 맞는데 이름만 다르면 카드에 나온 추천 이름이나 “고치기”를 누릅니다. 이런 카드는 “모두 맞음”이나 “모두 맞음으로 확정”으로 넘어가지 않으니 하나씩 눌러 주세요.', '횟수와 세트 수는 운동을 시작하면서 말한 대로 적습니다. “벤치 딥스 15개씩 3세트 하겠습니다”라고 했으면, 세다가 14에서 “오케이”로 끝내도 15개 3세트입니다. 수업 중에 바꿨으면 “이번에는 12개만 할게요”처럼 말합니다.', '무게와 횟수를 손으로 고치려면 카드의 “무게·횟수·피드백 직접 적기”를 펼칩니다. 숫자를 말하지 않은 운동은 숫자 없이 “한 운동”으로 나갑니다.', '운동의 순서가 실제와 다르면 카드의 “무게·횟수·피드백 직접 적기”를 펼쳐 “위로 옮기기”를 누릅니다. 옮긴 순서는 다시 정리해도 그대로입니다.', '전부 맞으면 목록 위의 “모두 맞음”을 누릅니다.', '“확인이 필요한 항목”은 AI가 근거를 찾지 못했거나 이름만 나온 운동입니다. 실제로 했으면 “오늘 한 운동에 추가”, 했는데 이름이나 숫자가 다르면 “고쳐서 추가”, 하지 않았으면 “지우기”를 누릅니다.', '운동마다 “잘된 점”과 “다음에 신경 쓸 점”을 적으면 회원 운동일지의 그 운동 아래에 나갑니다.', '확인하지 않은 운동이 남아 있으면 “일지 확정” 때 한 번 더 묻습니다.']) +
      sec('말로 정리하기', ['수업이 끝난 뒤 검토 화면의 AI 정리 칸에서 “말로 정리하기”를 누르고, 오늘 한 운동과 무게·횟수, 잘된 점, 다음에 신경 쓸 점을 30초쯤 말합니다.', '예: “스쿼트 20킬로 12개 3세트, 런지 맨몸 10개 2세트. 스쿼트 깊이가 좋아졌고 무릎이 안으로 모이는 건 다음에 더 봅니다.”', 'AI는 이 정리를 수업 중 받아쓴 글보다 먼저 믿습니다. 받아쓴 글이 비었거나 상태가 좋지 않을 때 이것만으로 일지를 만들 수 있습니다.', '말 대신 같은 내용을 글자로 쳐도 됩니다.', '이미 확정한 일지에 내용이 비어 있으면 검토 화면 아래의 “일지 다시 고치기”로 연 뒤 말로 정리해 채웁니다. 수업 확인과 차감은 그대로입니다.']) +
      sec('말로 기록(수업 중)', ['수업 화면의 “말로 기록”은 운동을 바로 넣는 기능입니다. “벤치프레스 60킬로 10회 3세트”처럼 운동 이름, 무게, 횟수, 세트 순서로 말합니다.', '여러 운동을 이어 말해도 되고(한 번에 90초까지), 종이에 적은 목록을 그대로 읽어도 됩니다. 이름만 말한 운동은 무게·횟수 없이 남습니다.', '읽은 결과를 확인한 뒤 “추가”를 누릅니다. 이미 오늘 운동에 있는 운동이면 그 세트가 완료로 채워집니다.', '말 대신 같은 형식으로 글자를 쳐도 됩니다.']) +
      sec('수업 확인 방식', ['자동 확인: 회원이 처음 한 번 동의서에 서명하면, 이후 녹음하며 진행한 수업이 끝날 때 앱이 자동으로 기록합니다. 받아쓴 기록이 남지 않은 수업은 자동으로 확인하지 않습니다.', '회원 직접 서명: 수업이 끝난 뒤 검토 화면에서 회원이 화면에 서명합니다.', '종이 서명: 종이 수업일지에 서명을 받고, 검토 화면에서 “종이 서명으로 기록”을 누릅니다. 동의하지 않은 회원은 이 방식으로 합니다.', '트레이너 확인: 서명 없이 트레이너가 확인 처리합니다.', '네 방식은 기록과 리포트에 서로 다른 이름으로 남습니다.']) +
      sec('유효회원과 만료회원', ['회원 화면에는 유효회원이 나옵니다. 등록한 횟수를 모두 진행한 회원은 저절로 “만료회원” 폴더로 들어갑니다. 횟수를 적지 않은 회원은 유효회원에 둡니다.', '만료회원이 재등록하면 그 회원을 열고 “등록 추가”에 결제한 횟수를 적습니다. 유효회원으로 돌아옵니다.', '그만둔 회원은 회원 화면 맨 아래의 “만료회원으로 옮기기”로 치워 둡니다. 수업 기록과 횟수는 그대로 남고, 다시 수업을 시작하면 유효회원으로 돌아옵니다.', '이름으로 찾으면 폴더 안의 회원까지 나옵니다. 수업을 시작할 때 회원을 고르는 창도 같습니다.'].concat(NG.Auth.isAdmin() ? ['회원을 지우려면 그 회원을 열고 맨 아래의 “회원 삭제”를 누릅니다. 이 단추는 대표님 계정에만 있습니다. 회원 자료는 담당 선생님 폰에 있으므로, 다른 선생님의 회원은 그 폰에서 대표님 계정으로 로그인해 지웁니다.'] : ['회원 삭제는 대표님 계정에서만 됩니다. 잘못 등록했거나 회원이 지워 달라고 하면 대표님에게 알려 주세요.'])) +
      sec('수업 횟수', ['회원을 추가할 때 전체 등록 횟수와 이미 진행한 횟수를 적습니다. 재등록하면 회원 화면의 횟수 내역에서 “등록 추가”를 누르고 결제한 횟수를 더합니다.', '적어 둔 횟수가 틀렸으면 회원 화면 위쪽의 “횟수 고치기”에서 전체 등록 횟수와 지금까지 진행한 회차를 맞는 수로 바꿉니다. 저장하기 전에 남은 횟수와 다음 수업의 회차가 보입니다.', '고치기 전과 뒤의 수, 이유, 고친 사람은 횟수 내역에 남습니다. 그날 수업을 잘못 차감한 것이면 그 수업을 열고 “확인 취소(차감 되돌리기)”를 누릅니다.'].concat(!NG.Cnt.ready() ? [] : NG.Cnt.admin() ?
        ['다른 선생님이 횟수를 고치려면 이유를 적어 승인 요청을 보냅니다. 요청은 대표님의 첫 화면과 설정 → 횟수 관리에 나옵니다.', '횟수 관리에서 “요청 알림”을 켜 두면 앱을 닫아 두어도 그 기기로 알림이 오고, 누르면 승인 화면이 열립니다. 받아쓰기나 AI의 잔액이 떨어졌을 때도 옵니다. 아이폰은 홈 화면에 추가한 앱에서만 켤 수 있고, 켜는 순서는 그 칸에 있습니다.', '승인하면 그 선생님이 앱을 열 때 그 폰에서 바뀝니다. 그 사이에 한 수업은 고친 횟수에 더해집니다.', '처음에 여러 회원의 횟수를 한꺼번에 맞출 때는 횟수 관리에서 “모두 승인”을 누르거나 “횟수 잠그기”를 잠시 꺼 두면 됩니다. 등록 추가와 차감 취소는 막지 않고 횟수 관리에 적어 둡니다.', '대표님 계정에서 고치는 것은 바로 바뀝니다.'] :
        ['횟수를 고치려면 대표님 승인이 필요합니다. 맞는 횟수와 이유를 적고 “승인 요청”을 누르면 대표님에게 갑니다. 승인되면 앱을 열어 둔 이 폰에서 저절로 바뀌고, 그 사이에 한 수업은 거기에 더해집니다.', '요청이 어떻게 됐는지는 첫 화면과 그 회원 화면에 나옵니다. 잘못 보냈으면 회원 화면에서 “요청 거두기”를 누릅니다.'])) +
      sec('무선 마이크', ['수신기를 폰에 꽂고 수업을 시작합니다. 마이크를 “자동”으로 두면 꽂힌 무선 마이크를 찾아 그쪽으로 녹음합니다. 수업 화면의 “입력”에 그 마이크 이름이 나오는지 확인합니다.', '다른 이름이 나오면 설정 → 마이크 → “고르기·시험”에서 목록에 나온 무선 마이크를 직접 고릅니다. 목록에 없으면 그 폰이 수신기를 받지 못하는 것이고, 이때는 폰 마이크로 녹음됩니다.' + (nat() ? '' : ' 고른 마이크를 찾지 못하는 동안에는 녹음 칸에 주황색 줄이 계속 떠 있습니다. 수신기를 다시 꽂고 그 줄을 누르면 다시 찾습니다.'), '처음 쓰는 마이크이거나 자리를 바꿨으면 “녹음 품질 점검(8초)”을 누르고 화면의 문장을 읽습니다. 소리 크기, 깨짐, 실제로 받아쓴 글을 보여 줍니다.', '받아쓰기 엔진이 어떤 것이 나은지 보려면 설정 → 마이크 → “받아쓰기 비교”에서 화면의 글을 읽습니다. 같은 녹음을 무료·유료 엔진들이 받아쓴 결과와 점수가 나란히 나옵니다(저장 서버를 새로 올린 뒤).', nat() ? '무선 마이크의 소리는 폰이 고치지 않고 그대로 녹음합니다.' : '“폰 소음 제거 쓰기”는 꺼 둡니다. 무선 마이크는 소리를 그대로 받는 것이 정확합니다. 폰 마이크로 멀리서 녹음할 때만 켭니다.', '수업 중 “소리가 너무 커서 깨집니다”가 뜨면 마이크를 입에서 조금 떼어 답니다.', '송신기 전원이 꺼지거나 음소거가 되면 “마이크에서 소리가 전혀 들어오지 않습니다”가 소리와 함께 뜹니다. 송신기 전원·음소거·수신기 연결을 확인합니다.', nat() ? '전화가 오면 녹음이 멈췄다가 통화가 끝나면 이어집니다. “눌러서 녹음 이어가기” 줄이 보이면 그 줄을 누릅니다.' : '전화가 오거나 다른 앱을 쓴 뒤 “녹음이 멈췄습니다” 줄이 보이면 그 줄을 눌러 녹음을 이어갑니다.', '폰에서 멀리 있으면 알림을 못 들을 수 있으니, 운동 사이에 화면을 한 번 확인하세요.']) +
      sec('운동 이름이 저절로 늘어납니다', ['목록에 없는 운동은 “운동 추가”에서 이름을 적고 “직접 추가”를 누릅니다. AI가 잘못 적은 이름은 “고치기”로 고칩니다. 그 일지를 확정하면 앱이 그 이름을 기억합니다.', '다음 수업부터 받아쓰기와 AI 정리가 그 이름을 알아듣고, “운동 추가”의 목록에도 나옵니다.' + (wordsOn() ? ' 로그인한 다른 선생님 폰에도 저절로 들어갑니다.' : ''), 'AI가 찾은 낯선 이름은 두 수업에서 확정해야 들어갑니다. “아님”을 누르거나 이름을 바꾸는 일이 잦으면 저절로 빠집니다.', '사람 이름이 든 말은 넣지 않습니다.' + (wordsOn() ? ' 이름을 고치면 잘못 들린 말도 함께 기억하고, 어느 회원의 수업에서 나온 것인지는 보내지 않습니다.' : '')]) +
      sec('종목 기록 보기', ['운동 카드나 회원 화면의 “종목별 기록”에서 종목을 누르면 날짜별 그래프와 최고 기록이 나옵니다.', '앞선 기록을 넘은 날에는 “최고 기록” 표시가 붙습니다. 완료 표시한 세트만 셉니다.', '총 볼륨은 완료한 세트의 무게 × 횟수를 더한 참고용 값입니다.', '직접 추가한 운동의 이름이 틀렸으면 “이름 수정”으로 고칩니다. 지난 기록까지 함께 바꿀 수 있습니다.']) +
      sec('녹음이 잘 되게 하려면', (nat() ? ['이 앱의 마이크와 알림을 허용합니다. 설정 화면 맨 아래의 “설치형 앱” 줄에 꺼진 것이 있으면 적힌 단추를 눌러 켭니다.', '수업을 시작한 뒤에는 화면을 꺼도 녹음이 이어집니다. 통화 중이거나 다른 앱이 마이크를 쓰는 동안에는 멈추고, 멈춘 시간은 수업 화면에 “녹음 공백”으로 나옵니다.']
        : ['크롬(안드로이드)이나 사파리(아이폰)에서 열고 마이크를 허용합니다. 카카오톡 안에서 연 화면은 녹음이 안 될 수 있습니다.', '수업 중에는 이 화면을 켜 둡니다. 어둡게 두려면 녹음 칸의 “화면 어둡게”를 누릅니다. 화면이 까맣게 되고 앱의 버튼이 눌리지 않으며, 한 번 눌러 나오는 “화면 켜기”를 누르면 돌아옵니다.', '화면을 끄거나 다른 앱으로 넘어가면 녹음이 이어질 때도 있지만 끊길 수 있습니다. 전화나 보이스톡이 오면 그동안 멈추고, 화면이 꺼져 있었으면 앱을 다시 볼 때까지 비어 있을 수 있습니다. 아이폰은 수업 전에 방해금지 모드를 켜 두면 줄일 수 있습니다. 비어 있던 시간은 수업 화면에 “녹음 공백”으로, 검토 화면 맨 위에 몇 시부터 몇 시까지인지 나옵니다.']).concat(['녹음이 시작되지 않으면 이유와 함께 “다시 시도”, “녹음 없이 진행”을 묻는 창이 뜹니다.', '인터넷이 끊기거나 서버가 바쁘면 녹음을 이 폰에 보관했다가 다시 보냅니다. 3일 안에 보내지 못한 녹음' + (nat() ? '과 수업이 끝난 뒤의 소리는' : '은') + ' 지워집니다.', '녹음이 안 된 수업도 “말로 정리하기”나 손 입력만으로 일지를 만들 수 있습니다.', '받아쓰기와 AI 정리는 피티앤골프 앱과 같은 서버를 쓰기 때문에, 이 기기에서 하루에 받아쓰기 ' + esc(use.sttCap != null ? use.sttCap : '-') + '회, AI 정리 ' + esc(use.aiCap != null ? use.aiCap : '-') + '회까지만 씁니다. 받아쓰기 횟수를 다 쓰면 녹음은 폰에 보관했다가 다음 날 이어서 받아씁니다. 오늘 쓴 횟수는 설정의 “연결 상태”에 보입니다.'])) +
      sec('로그인', ['이름을 고르고 비밀번호를 넣습니다. 처음에는 이름을 누르면 바로 비밀번호를 정하는 화면이 나옵니다.', '비밀번호를 잊으면 대표님 계정의 설정 → 로그인 → 선생님 비밀번호 초기화로 풀고, 다음 로그인 때 새로 정합니다.', '한 번 로그인하면 30일 동안 다시 묻지 않습니다. 앱을 열 때마다 기간이 다시 늘어납니다.', '비밀번호를 10번 틀리면 10분 동안 그 이름으로 로그인할 수 없습니다.', '비밀번호는 설정 → 로그인 → 비밀번호 바꾸기에서 바꿉니다. 바꾸면 다른 폰에 로그인해 둔 것은 풀립니다.', '로그아웃해도 이 폰의 자료는 지워지지 않습니다.']) +
      sec('인바디 자동 받기', ['지점 공용 PC의 인바디 결과를 이 앱으로 받습니다. 로그인한 폰 한 대에서 설정 → 인바디 자동 받기에 지점 연결 코드(NGIB1. 로 시작)를 한 번 넣으면, 로그인한 다른 선생님 폰은 앱을 열 때 저절로 연결됩니다.', '인바디를 잴 때 ID나 휴대폰 칸에 회원 휴대폰 번호를 넣습니다. 회원 정보의 연락처와 번호가 같은 회원에게 바로 들어갑니다.', '연락처가 비어 있는 회원은 이름으로 찾아 넣습니다. 같은 이름이 둘이면 횟수를 적고 지금 수업하는 회원에게 들어갑니다. 다른 사람 것이 들어갔으면 회원 화면의 인바디 칸에서 “다른 사람 것이면 옮기기”를 누르세요.', '연락처에 적은 번호와 다른 번호로 쟀으면 그 회원 화면의 인바디 칸에 따로 보입니다. 그 회원의 것이면 “이 회원에게 넣기”를 누르세요.', '맞는 회원이 없으면 자동으로 등록해 회원 화면의 “인바디 등록” 폴더에 넣습니다. 수업을 하거나 횟수를 적으면 유효회원으로 옮겨집니다. 이미 있는 회원이면 그 사람을 열고 “기존 회원에게 옮기기”를 누르세요.', '이름이 같은 사람이 여러 명이라 정할 수 없으면 “인바디 등록” 폴더에 저장해 두고 오늘 화면의 인바디 대기함에서 묻습니다. “회원 고르기”로 그 회원을 고르고, 이 앱에 없는 사람이면 “다른 사람”을 누르세요.', '이 폰에서 지운 회원의 것과 이름·번호가 모두 없는 것도 대기함에 모입니다. “회원 고르기”로 넣거나 새로 등록하고, “숨기기”로 치웁니다.', '앱을 열 때, 오늘·회원 화면을 열 때 받아 옵니다. 바로 받으려면 설정의 “지금 받기”를 누릅니다.', '자동으로 들어온 인바디 기록을 지우면 다시 들어오지 않습니다.']) +
      (nat() ? sec('쓰던 앱의 자료 옮기기', ['브라우저나 홈 화면 앱에서 쓰던 자료는 이 앱으로 저절로 넘어오지 않습니다.', '쓰던 앱의 설정에서 “백업 파일 내보내기”를 눌러 파일을 저장합니다.', '이 앱의 설정에서 “백업 파일 가져오기”를 누르고 그 파일을 고릅니다.', '회원과 수업이 보이면 그 뒤로는 이 앱에서만 씁니다.', '며칠 써 보고 빠진 것이 없으면 홈 화면에 있던 예전 아이콘과 폰의 “다운로드”에 남은 백업 파일을 지웁니다. 백업 파일에는 서명과 회원 자료가 들어 있습니다.']) : sec('홈 화면에 추가', ['안드로이드 크롬: 오른쪽 위 메뉴 → “홈 화면에 추가”. 그 아이콘으로 열면 주소창 없이 앱처럼 열리고 자료가 더 안전하게 유지됩니다.', '아이폰: 수업은 사파리에서 합니다. 홈 화면 아이콘으로 연 앱은 화면이 꺼지면 녹음이 끊기므로 알림을 받는 데만 씁니다. 추가하려면 사파리에서 공유 버튼 → “홈 화면에 추가”를 누릅니다.', '아이폰은 사파리와 홈 화면 앱의 자료가 따로 저장됩니다. 홈 화면 앱에 회원을 이미 입력했다면, 그 앱의 설정에서 백업 파일을 내보낸 뒤 사파리에서 가져오면 됩니다.', '같은 폰에서 창 두 개로 동시에 열면 한쪽은 멈춥니다. 한 창에서만 쓰세요.'])) +
      sec('자료 보관', ['회원과 수업 자료는 이 기기 안에 저장됩니다. 다른 폰에서는 보이지 않습니다.', '저장 서버에 올라가는 것: ' + ['운동일지 주소를 보낸 회원의 확정한 수업 최근 ' + L.LOG_MAX + '개', '수업 중에 찍은 사진·영상(주소를 아는 사람만 열람)'].concat(NG.Cnt.ready() ? '횟수를 고치거나 되돌린 기록(회원 이름, 바뀐 횟수, 이유. 대표님만 보고 열두 달 뒤 지워짐)' : [], lookOn() ? '일지 확인 기록(' + L.CONSENT_VER + '판 동의서에 서명한 회원은 이름을 뺀 받아쓴 글과 일지, 그 밖의 회원은 녹음 상태를 나타내는 숫자. 대표님과 AI가 보고 30일 뒤 지워짐)' : [], jobOn() ? '앱을 나가도 이어서 정리하려고 잠시 맡기는, 이름을 뺀 받아쓴 글(' + L.CONSENT_VER + '판 동의서에 서명한 회원만. 정리가 끝나면 바로, 늦어도 이틀 안에 지워짐)' : [], wordsOn() ? '선생님들이 새로 쓴 운동 이름과 잘못 들린 운동 이름(어느 회원의 수업인지는 적지 않음)' : []).join(', ') + '.', '인바디 자동 받기를 켜면 측정한 사람의 이름, 휴대폰 번호, 측정값이 로그인한 모든 선생님 폰에 들어갑니다. 저장 서버의 잠근 상자에도 최근 60일 치가 있습니다. 한 폰에서 회원을 지워도 다른 폰과 상자에는 남습니다.', '폰을 잃어버렸거나 회원을 지워서 앱에 주소가 없으면, 설정 → “받은 주소로 운동일지 끄기”에 회원이 받은 주소를 붙여 넣어 끕니다.', '설정 → “백업 파일 내보내기”로 주 1회 파일을 받아 두세요.', '폰을 바꿀 때는 새 폰에서 “백업 파일 가져오기”를 하면 됩니다.', '“백업 파일 합치기”는 이 기기의 자료를 지우지 않고 다른 기기의 백업을 더합니다.', '“표로 지난 기록 가져오기”는 스프레드시트의 지난 운동 기록을 옮긴 기록으로 넣습니다. 옮긴 기록은 수업 확인과 횟수 차감을 하지 않습니다.']) +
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
  NG.F = NG.F || {}; NG.F.views = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
