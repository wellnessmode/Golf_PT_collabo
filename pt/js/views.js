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
    cam: svg('<path d="M4 8h3.6L9.2 5.5h5.6L16.4 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.6"/>'),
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
  // 접어 두는 줄: k 기억할 이름 · t 제목 · st 오른쪽에 보일 지금 상태 · body 펴면 나오는 것 · open 처음부터 펴 둘 때(문제가 있어 보여야 할 때) · id 그 칸만 다시 그릴 때 찾는 이름 · c 한마디의 모양(ok 이상 없음, warn 손볼 것).
  // 펴고 접은 것은 화면을 다시 그려도 그대로다(app.js 가 ui.fold 에 적는다). 여러 줄이 이어지면 <div class="folds"> 로 묶는다
  function fold(k, t, st, body, open, id, c) {
    var f = (ui.fold || {})[k], o = f === undefined ? !!open : f;
    return '<details class="fold"' + (id ? ' id="' + id + '"' : '') + ' data-f="' + esc(k) + '"' + (o ? ' open' : '') + '><summary><span class="fold-t">' + t + '</span>' + (st ? '<span class="fold-s' + (c ? ' ' + c : '') + '">' + st + '</span>' : '') + '</summary><div class="fold-b">' + body + '</div></details>';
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
  V.dayW = function (s) { return s.imp || U.ymd(s.startAt) !== U.ymd(Date.now()) ? '그날' : '오늘'; };   // 지난 날 수업을 검토할 때 “오늘”이라고 하지 않는다
  function tie(h) { return h.replace(/<[^>]*>|[^\s“<>]+”[가-힣]+/g, function (m) { return m.charAt(0) === '<' ? m : '<span class="tie">' + m + '</span>'; }); }
  V.tie = tie;
  // 검토하면서 답할 것이 무엇인지
  function sesTodo(s) { var n = needList(s).length; return [n ? '확인할 운동 ' + n + '개' : '', s.confirm || s.imp || s.status === 'live' ? '' : '수업 확인 전']; }
  // 수업 한 줄. as: 없음 = 이름과 때(오늘 화면) · 'log' = 이름과 시각(날짜로 묶은 기록 화면) · 'todo' = 이름과 때와 답할 것(검토할 일지).
  // 끝난 수업은 오른쪽에 회차만 크게 둔다: 줄마다 "확정"이라고 적으면 손볼 수업이 눈에 띄지 않는다
  function sesRow(s, as) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)' }, st = V.statusOf(s), no = M.lessonNo(s).no, ok = st[0] === 'ok', big = ok && no, hm = s.imp ? '' : U.hm(s.startAt);
    var ex = (s.entries || []).filter(function (e) { return !e.need && (performed(e) || filled(e).length); });
    var sub = [as === 'log' ? hm : dayOf(s.startAt) + (hm ? ' ' + hm : '')].concat(as === 'todo' ? '' : [no && !big ? no + '회차' : '', !s.imp && s.planMin && s.planMin !== M.LENS[0] ? s.planMin + '분' : '', ex.length && (ok || s.imp) ? '운동 ' + ex.length + '개' : '']);
    return '<a class="row les' + (as === 'todo' || (ok && !big) ? ' nx' : '') + '" href="#/' + (s.status === 'live' ? 'lesson' : 'review') + '/' + s.id + '"><span class="row-main"><span class="row-t">' + esc(m.name) + badge(m) + '</span>' +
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
    var val = s[field], n = Math.max(rows || 2, String(val || '').split('\n').length);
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
    return '<section class="card"><h2>로그인</h2><div class="rows"><div class="row"><span class="row-main"><span class="row-t">계정</span></span><span class="row-r">' + esc(u) + (Au.pending() ? '<br>비밀번호 없이 쓰는 중' : '') + '</span></div>' +
      (Au.token() ? actRow('pwSheet', '비밀번호 바꾸기') : '') + actRow('logout', '로그아웃') + '</div></section>';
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
      '<p class="hint">회원과 수업 자료는 이 폰에 저장됩니다. 다른 폰에서는 보이지 않습니다.</p></section></main>';
  };

  // ---------- 오늘 ----------
  // 내셔널짐 주소(pt.nationalgym.kr)가 열린 뒤, 옛 주소에서 연 앱에만 보이는 이사 안내
  function moveCard() {
    var here = ''; try { here = g.location.origin; } catch (e) { }
    if (nat() || !NG.Live || here === L.PUBLIC_BASE || !NG.Live.pubOk()) return '';
    return '<section class="card warn-card"><h2>앱 주소가 바뀌었습니다</h2><p>자료는 저절로 옮겨지지 않습니다. 한&nbsp;번만 옮기세요.</p>' +
      '<ol class="steps">' + tie('<li>“백업 파일 내보내기”를 누릅니다.</li><li>“새 주소 열기”를 누릅니다. 아이폰은 사파리에서 열고, 안드로이드는 홈 화면에 추가해 그 아이콘으로 엽니다.</li><li>새 앱의 설정에서 “백업 파일 가져오기”로 그 파일을 넣습니다.</li><li>회원과 수업이 보이면 이 옛 아이콘은 지웁니다.</li>') + '</ol>' +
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
    if (x && x.bat === 'limited') off.push(['bat', '배터리 설정 열기', '폰이 배터리 사용을 제한해 화면을 끄면 녹음이 멈출 수 있습니다. “제한 없음”으로 바꾸세요.']);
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
    // 앱만 바뀐 것은 서버와 상관없이 보인다. 본 판을 따로 적는다(끝의 “+”와 “-”는 아래 newsAppVer 의 것)
    var v = S.set.newsApp, app = !inL(['2.2.1', '2.2.1+', '2.2.2', '2.2.3', NEWS_APP + '-', NEWS_APP], v);
    var auto = !inL(['2.2.2', '2.2.3', NEWS_APP], v) && lookOn();    // 일지 확인과 운동 이름 모으기: 그것을 받는 서버가 올라온 뒤에
    var fix = !inL(['2.2.1+', '2.2.3', NEWS_APP + '-', NEWS_APP], v), dark = fix && !nat();   // 말로 고치기 · 화면 어둡게, 비어 있던 시각, 사파리 수업의 알림
    var now = !inL([NEWS_APP + '-', NEWS_APP], v);   // 큰 글씨, 수업 시간, 회원 삭제
    if ((!old && !cmp && !mai && !app && !auto && !fix && !now) || !S.members.some(function (m) { return !m.sample; })) return '';
    // 가장 최근 것만 펴 두고, 그 앞의 것은 접는다
    var late = now ? '<li>글씨를 키우고 화면을 새로 정리했습니다. 버튼이 하는 일은 그대로입니다.</li>' +
      '<li>자주 쓰지 않는 것은 접어 두었습니다. 줄 끝에 화살표가 있으면 누르세요.</li>' +
      '<li>수업 시간을 고를 수 있습니다. 큰 버튼은 50분, 그 아래는 <span class="nw">70분·25분·35분입니다.</span></li>' +
      '<li>수업 화면 맨 아래에 “사진·영상” 버튼이 생겼습니다. 녹음을 켜 둔 채로 찍고, 녹음 중인지도 그 창에 보입니다. 찍은 것은 수업이 끝나면 그때 하던 운동에 저절로 들어갑니다.</li>' +
      '<li>수업 중에 녹음이 멈추면 화면 전체가 주황색으로 바뀝니다. “눌러서 이어가기”를 누르면 이어집니다.</li>' +
      (NG.Auth.isAdmin() ? '<li>회원 화면 맨 아래에 “회원 삭제”가 있습니다. 대표님 계정에만 보입니다.</li>' : '') : '';
    var past = (fix ? '<li>AI가 찾은 운동의 이름이나 숫자가 다르면 카드의 “고치기”를 누르고 말로 고치세요. 맞을 만한 이름도 아래에 나와서 눌러도 됩니다.</li>' +
        '<li>수업을 마친 뒤에는 화면을 끄거나 다른 앱을 써도 AI 정리가 끝까지 됩니다. AI 정리 칸에 나가도 된다고 적혀 있을 때 나가세요.</li>' +
        (midOn() ? '<li>수업 중에도 AI가 받아쓴 글을 읽고, 지금까지 알아들은 운동을 수업 화면에 보여 줍니다. 이름을 알아듣지 못했다고 나오면 운동 이름을 한 번 더 또렷이 말해 주세요.</li>' : '') : '') +
      (dark ? '<li>수업 중에 화면을 끄면 녹음이 끊길 수 있습니다. 화면을 끄는 대신 “화면 어둡게”를 누르세요. 화면이 까맣게 되고 앱의 버튼이 눌리지 않으며, 녹음은 그대로 이어집니다.</li>' +
        '<li>녹음이 비어 있던 시간이 있으면 검토 화면 맨 위에 몇 시부터 몇 시까지인지 나옵니다.</li>' +
        (ui.saf && farOn() ? '<li>사파리에서 하는 수업의 녹음이 멈추면 아이폰과 애플워치로 알립니다. 홈 화면에 추가한 앱에서 알림을 켜 두었으면 따로 할 일이 없습니다. 켜져 있는지는 설정의 “녹음 끊김 알림”에서 보세요.</li>' : '') : '') +
      (!old ? '' :
      '<li>수업이 끝나면 AI가 찾은 운동이 나옵니다. 오늘 한 운동이면 “맞음”, 아니면 “아님”을 누르세요. 맞음을 누른 운동만 회원에게 보입니다.</li>' +
      '<li>받아쓴 글이 부족하면 “말로 정리하기”를 누르고 오늘 한 운동을 30초쯤 말하세요. 그 말로 일지를 채웁니다.</li>' +
      '<li>내용이 비었거나 틀리게 나간 지난 일지는 그 수업을 열고 “일지 다시 고치기”를 누르면 고칠 수 있습니다. 회원에게 보낸 주소는 그대로입니다.</li>' +
      '<li>무선 마이크는 수업 전에 설정 → 마이크 → “고르기·시험”에서 8초 동안 점검할 수 있습니다.</li>' +
      (newSttOn() && !mai ? '<li>더 정확한 받아쓰기는 새 동의서에 서명한 회원부터 씁니다. 회원 화면 아래의 “동의”를 펴고 “다시 받기”를 누르세요.</li>' : '')) +
      (app ? '<li>수업은 운동 목록이 빈 채로 시작합니다. 지난번에 세운 계획은 수업 화면의 “지난번에 세운 계획 보기”에 따로 있고, “넣기”를 누른 운동만 들어갑니다.</li>' +
        '<li>AI가 찾은 운동은 수업에서 한 순서대로 나옵니다. 횟수와 세트 수는 운동을 시작하면서 말한 대로 적습니다.</li>' +
        '<li>적어 둔 횟수가 틀린 회원은 회원 화면의 “횟수 고치기”에서 바로잡으세요.' + (!NG.Cnt.ready() ? '' : NG.Cnt.admin() ? ' 다른 선생님이 고치면 대표님에게 승인 요청이 옵니다. 이 화면이나 설정의 “횟수 관리 열기”에서 승인하세요. 거기서 “요청 알림”을 켜 두면 앱을 닫아 두어도 알림이 옵니다.' : ' 이유를 적어 보내면 대표님이 승인한 뒤에 바뀝니다.') + '</li>' +
        '<li>회원 목록에는 유효회원만 나옵니다. 등록한 횟수를 모두 진행한 회원은 “만료회원” 폴더로 들어가고, 재등록하면 돌아옵니다. 그만둔 회원은 회원 화면 맨 아래의 “만료회원으로 옮기기”로 치워 두세요.</li>' : '') +
      (auto ? '<li>운동 목록에 없는 이름도 앱이 기억합니다. 운동을 “직접 추가”하거나 “고치기”로 이름을 고친 뒤 일지를 확정하면, 다음 수업부터 모든 선생님 폰에서 받아쓰기와 AI 정리가 그 이름을 알아듣습니다. 따로 등록할 것은 없습니다.</li>' +
        '<li>동의 문구가 ' + L.CONSENT_VER + '판으로 바뀌었습니다. 새로 서명한 회원의 수업은 이름을 뺀 받아쓴 글과 일지를 30일 동안 저장 서버에 두고, 맞게 적혔는지 대표님과 AI가 확인합니다. 수업을 시작할 때 서명을 한 번 더 받아 주세요.</li>' : '') +
      (mai ? '<li>받아쓰기를 더 정확한 엔진(Microsoft MAI)으로 바꿨습니다. 새 동의서에 서명한 회원부터 씁니다. 수업을 시작할 때 서명을 한 번 더 받아 주세요.</li>' : '') +
      (cmp ? '<li>어떤 받아쓰기 엔진이 나은지 직접 비교할 수 있습니다. 설정 → 마이크 → 자세히 → “받아쓰기 비교”에서 화면의 글을 읽으면 같은 녹음을 여러 엔진이 받아쓴 결과가 나란히 나옵니다.</li>' : '');
    var ol = function (x) { return '<ol class="help">' + tie(x) + '</ol>'; };
    return '<section class="card news" id="news"><h2>이번 업데이트에서 달라진 점</h2>' + ol(late || past) + (late && past ? '<div class="folds">' + fold('news', '그 전에 달라진 점', past.split('<li>').length - 1 + '가지', ol(past)) + '</div>' : '') +
      '<div class="btn-row"><button class="btn tonal" data-act="newsOk">확인했습니다</button><a class="btn ghost" href="#/help">사용법 보기</a></div></section>';
  }
  V.newsCard = newsCard;
  function midOn() { return tryFn(function () { return NG.AI.midV() > 0; }, false); }   // 수업 중간 정리를 받는 서버인가
  function jobOn() { return tryFn(function () { return NG.AI.jobV() > 0; }, false); }   // 앱을 나가도 정리를 이어받는 서버인가
  var NEWS = V.NEWS = '2.2', NEWS_APP = V.NEWS_APP = '2.3.0';
  function farOn() { return tryFn(function () { return NG.AI.pushV() > 1; }, false); }   // 사파리에서 하는 수업을 지켜보다 다른 앱으로 알릴 줄 아는 서버인가
  V.newsAppVer = function () { return lookOn() || inL(['2.2.2', '2.2.3', NEWS_APP], S.set.newsApp) ? NEWS_APP : NEWS_APP + '-'; };   // 본 데까지만 본 것으로 적는다(위의 newsVer 와 같은 까닭). 끝의 “-”는 서버가 있어야 하는 2.2.2 의 것만 아직 보지 못한 폰(2.2.3 에서는 2.2.1+ 라고 적었다)
  // 숫자 넷: 오늘 · 이번 주(월요일부터) · 이번 달에 끝낸 수업, 유효회원. 아직 검토하지 않은 수업도 한 수업이므로 센다
  function statStrip() {
    var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var wk = d0 - ((now.getDay() + 6) % 7) * 86400000, mo = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    var did = S.sessions.filter(function (s) { return s.status !== 'live' && !s.imp; });
    var c = function (t) { return did.filter(function (s) { return s.startAt >= t; }).length; };
    var d = M.dirs(), mem = M.activeMembers().filter(function (m) { return !m.sample && d[m.id] === 'on'; }).length;
    return '<section class="stats">' + [[c(d0), '오늘 수업'], [c(wk), '이번 주'], [c(mo), '이번 달'], [mem, '유효회원']].map(function (x) { return '<div class="st"><span class="st-n">' + x[0] + '</span><span class="st-l">' + x[1] + '</span></div>'; }).join('') + '</section>';
  }
  // 진행 중인 수업: 칸 전체를 누르면 수업 화면으로 간다(app.js 가 녹음 상태가 바뀔 때마다 다시 그리고, 시계만 1초마다 고친다).
  // 녹음이 멈췄으면 시계보다 그 말이 크다. 처음부터 녹음하지 않는 수업은 경고가 아니므로 조용히 적는다: 늘 켜져 있는 경고는 진짜 경고를 가린다
  // 녹음은 돌고 있지만 소리가 들어오지 않는다: 그동안은 “녹음 중”이라고 적지 않는다
  function muted() { return !!(ui.recWarn && ui.recWarn.kind === 'dead') || rc('silent', false) === true; }
  V.lessonCard = function (live) {
    var m = M.member(live.memberId) || { name: '' }, on = rc('isOn', false) === true && ui.recSid === live.id, tap = on && rc('needTap', false) === true, cut = on ? cutText() : '', code = cut ? nat().cutCode() : '';
    var mute = on && muted(), sec = Math.max(0, (Date.now() - live.startAt) / 1000), tot = (M.plannedEnd(live) - live.startAt) / 1000, why = cut && code !== 'err' ? cut.match(/^([^.]*)\.?\s*([\s\S]*)$/) : ['', '녹음이 멈췄습니다', ''];
    if (why[1].length > 30) why = ['', '녹음이 멈췄습니다', cut];   // 까닭이 길면 큰 글은 짧게 두고 까닭은 그 밑에 적는다
    var clock = '<b id="live-el">' + U.clock(sec) + '</b>', of = '/ ' + U.clock(tot), head = function (r) { return '<span class="lc-h"><b class="lc-n">' + esc(m.name) + '</b><span class="lc-s">' + r + '</span></span>'; };
    var bad = !on ? (live.rec ? ['녹음이 꺼졌습니다', '', '눌러서 이어가기'] : null) : tap || cut ? [why[1], why[2], !tap ? '수업 화면으로' : inL(['perm', 'bat'], code) ? '눌러서 폰 설정 열기' : '눌러서 이어가기'] : null;
    return '<a class="card live-card' + (bad ? ' off' : '') + '" id="lesson-now" href="#/lesson/' + esc(live.id) + '"' + (tap ? ' data-act="recHeal"' : '') + '>' +
      (bad ? head(clock + ' ' + of) + '<span class="lc-w">' + esc(bad[0]) + '</span>' + (bad[1] ? '<span class="lc-p">' + tie(esc(bad[1])) + '</span>' : '') + '<span class="lc-go">' + bad[2] + '</span></a>'
        : head('<i class="dot' + (on && !mute ? ' live pulse' : '') + '"></i>' + (mute ? '소리 없음' : on ? '녹음 중' : M.recOk(m) ? '녹음 꺼짐' : '녹음 안 함')) + '<span class="lc-t fit">' + clock.replace('<b', '<b class="fit-n"') + '<span class="lc-of"><small>경과</small>' + of + '</span></span><span class="bar" style="--p:' + Math.min(1, sec / tot).toFixed(4) + ';--d:' + Math.max(0, Math.round(tot - sec)) + 's"><i></i></span></a>');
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
    var live = M.live(), any = S.members.length > 0, html = topMain('오늘', '<span class="who">' + (NG.Auth.isAdmin() && NG.Auth.user() !== S.set.trainer ? '대표님 계정' : esc(S.set.trainer || '')) + '</span>', U.dayk(Date.now())) + '<main class="page">';
    var warn = function (t, p) { return '<section class="card warn-card"><h2>' + t + '</h2><p>' + tie(p) + '</p></section>'; };
    if (live) html += V.lessonCard(live);
    if (ui.inapp) html += warn('카카오톡 안에서 열렸습니다', '녹음이 되지 않을 수 있습니다. 오른쪽 위 메뉴의 “다른 브라우저로 열기”를 누르세요.');
    if (NG.DB.memOnly) html += nat() ? warn('자료를 저장하지 못하고 있습니다', '앱을 닫으면 방금 넣은 자료가 사라집니다. 폰의 빈 공간을 먼저 비우고 앱을 다시 여세요.')
      : warn('저장이 안 되는 브라우저입니다', '이 화면을 닫으면 자료가 사라집니다. 크롬이나 사파리의 일반 창에서 여세요.');
    html += V.natHome();
    if (!live) html += '<section class="card">' + (any ? startBtns('pickMember', '') : '<h2>먼저 회원을 추가하세요.</h2><div class="btn-col"><button class="btn primary big wide" data-act="memberForm">새 회원 추가</button><a class="btn wide" href="#/help">사용법 보기</a></div>') + '</section>' +
      reqCard() + moveCard() + bringCard() + al('ownHome');   // 수업 중에는 가리지 않는다
    html += al('homeCard') + '<div id="q-wait">' + V.queueCard() + '</div>' + draftCard() + crCard() + ibInbox() + lowCard() + (any ? statStrip() : '') + recentCard();
    return html + (live ? '' : newsCard()) + '</main>' + tabs('home');
  };

  // ---------- 회원 목록 ----------
  // dir = 연 폴더('done' 만료회원 · 'ib' 인바디 등록), 없으면 유효회원과 폴더들
  V.members = function (dir) {
    var q = dir ? ui.dq : ui.q, find = S.members.length ? '<label class="fld find"><span>' + (dir ? '이 폴더에서 찾기' : '회원 검색') + '</span><input type="search" data-inp="q" value="' + esc(q) + '" placeholder="이름 또는 초성" autocomplete="off"></label>' : '';
    return (dir ? topSub(DIRS[dir], '#/members', '<span class="count" data-u="명">' + dirLists('')[dir].length + '</span>') : topMain('회원', S.members.length ? '<button class="btn sm" data-act="memberForm">' + IC.plus + '회원 추가</button>' : '')) +
      '<main class="page"><section class="card">' + find + (dir === 'ib' ? '<p class="hint dir-note">이미 있는 회원이면 열어서 옮기세요.</p>' : '') + '<div id="mlist">' + V.memberListHtml(q, '', dir, !!dir) + '</div></section></main>' + tabs('members');
  };

  // ---------- 회원 상세 ----------
  // 숫자만 크게 보이는 글("32.5kg × 12회"). 줄의 오른쪽 끝에 둔다
  function bigNum(t) { return str(t).split(/(\d+(?:[.,]\d+)*)/).map(function (x, i) { return i % 2 ? '<b>' + x + '</b>' : esc(x); }).join(''); }
  // 안내 글을 문장마다 한 덩이로 묶는다: 줄이 문장 가운데보다 문장 사이에서 먼저 바뀐다
  var sen = V.sen = function (t) { return t.replace(/(\S.*?\.)( |$)/g, '<span class="sn">$1</span>$2'); };
  // 이름과 값. 값이 없는 줄은 그리지 않는다
  function kvList(l, cls) { return '<dl class="kv' + (cls ? ' ' + cls : '') + '">' + l.filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>'; }
  // 다섯 줄만 보이고 나머지는 접어 둔다(한 줄만 남으면 그냥 보인다). wrap 은 줄들을 담는 틀
  function fewRows(rows, k, t, wrap) {
    var n = rows.length > 6 ? 5 : rows.length, w = wrap || function (l) { return '<div class="rows">' + l.join('') + '</div>'; };
    return w(rows.slice(0, n)) + (rows.length > n ? '<div class="rest">' + fold(k, t + ' ' + (rows.length - n) + '개', '', w(rows.slice(n))) + '</div>' : '');
  }
  // 동의 전이거나 철회한 회원: 시작 단추 바로 아래에 늘 보인다
  function csTop(m) {
    if (m.consent) return '';
    var was = m.consentWas, id = esc(m.id), shots = !m.rid && has(NG.Live, 'shots') ? NG.Live.shots(m.id) : 0;
    return '<div class="cs-top"><p>' + sen((was ? dOf(was.offAt) + '에 회원이 동의를 철회했습니다.' : '동의 전입니다.') + ' <span>녹음·AI 정리·촬영을</span> 하지 않습니다.') + '</p><a class="btn tonal wide" href="#/consent/' + id + '">동의 받기</a>' +
      (was && m.rid ? '<p class="w">예전에 만든 운동일지 주소가 아직 열려 있습니다.</p><button class="btn ghost wide" data-act="liveOff" data-id="' + id + '">주소 끄기</button>' : '') +
      (shots ? '<p class="w">사진·영상 ' + shots + '개가 저장 서버에 남아 있습니다.</p><button class="btn ghost wide" data-act="shotsDel" data-id="' + id + '">사진·영상 지우기</button>' : '') + '</div>';
  }
  // 접는 줄 "동의": 오른쪽에 지금 상태. 동의하지 않은 것이 있거나 다시 받아야 하면 주황으로 적는다
  function csFold(m) {
    var c = m.consent, was = m.consentWas, k = 'cs:' + m.id, sig = function (x) { return x.sig ? ' · 서명 보관' : ''; };
    if (!c) return was ? fold(k, '동의', '철회함', kvList([['예전 동의', U.ymd(was.at) + sig(was)], ['철회', U.ymd(was.offAt) + ' ' + U.hm(was.offAt)]])) : '';
    var old = csOldHint(m), re = M.consentOld(m) && !M.liveLogOk(m), yn = function (v) { return v ? '<b class="ok">동의</b>' : '<b class="w">미동의</b>'; };
    var no = [[c.rec, '녹음'], [c.health, '건강 기록'], [c.auto, '자동 확인']].filter(function (x) { return !x[0]; });
    var st = re ? '<span class="w">다시 받아야 함</span>' : no.length ? '<span class="w">' + no[0][1] + ' 미동의' + (no.length > 1 ? ' 외 ' + (no.length - 1) : '') + '</span>' : m.noMedia ? '촬영 안 함' : old ? '예전 문구에 동의' : '동의함 · ' + U.ymd(c.at);
    return fold(k, '동의', st, old + kvList([['수업 녹음과 글 기록', yn(c.rec)], ['건강 관련 내용 기록', yn(c.health)], ['수업 자동 확인', yn(c.auto)], ['동의 일자', U.ymd(c.at) + (c.sample ? ' (샘플)' : sig(c))]], 'ends') +
      '<div class="tog"><span>사진·영상 찍지 않음<small>켜면 이 회원은 카메라가 열리지 않습니다.</small></span><button class="switch' + (m.noMedia ? ' on' : '') + '" data-act="noMedia" data-id="' + esc(m.id) + '" role="switch" aria-checked="' + !!m.noMedia + '" aria-label="사진·영상 찍지 않음"><i></i></button></div>' +
      '<a class="btn tonal wide" href="#/consent/' + m.id + '">다시 받기</a><button class="link danger" data-act="csOff" data-id="' + esc(m.id) + '">동의 철회</button>');
  }
  // 녹음 동의가 없어 AI로 정리하지 않는 일지인가(동의 전, 또는 철회한 뒤)
  function noCs(s) {
    var m = M.member(s.memberId);
    return !s.imp && !(m && m.consent && m.consent.rec) && (s.status !== 'done' || s.aiState === 'nocs');
  }
  V.OLD_CONSENT = '예전 동의서입니다. 새 문구로 다시 받아 주세요.';
  // 저장 서버가 일지 확인 기록(look.js)을 받는가
  function lookOn() { return has(NG.AI, 'lookV') && !!tryFn(function () { return NG.AI.lookV(); }, 0); }
  function wordsOn() { return has(NG.AI, 'wordsV') && !!tryFn(function () { return NG.AI.wordsV(); }, 0); }
  // 앞선 판으로 서명한 회원에게 새 문구로 다시 받으라는 안내. 4판과 5판 회원은 새 받아쓰기와 일지 확인 말고는 달라지는 것이 없으니, 서버가 그것을 할 수 있을 때만 말한다
  function csOldHint(m) {
    var t = M.sttNewOk(m) ? (sttGain(m) ? V.OLD_CONSENT4 : M.lookAsk(m) && lookOn() ? V.OLD_CONSENT5 : '') : !M.consentOld(m) ? '' : !M.liveLogOk(m) ? V.OLD_CONSENT : V.OLD_CONSENT4;
    return t ? '<p class="hint' + (t === V.OLD_CONSENT ? ' warn-t' : '') + '">' + t + '</p>' : '';
  }
  var CS_NEW = '동의 문구가 ' + L.CONSENT_VER + '판으로 바뀌었습니다';
  V.OLD_CONSENT4 = CS_NEW + '(받아쓰기 업체와 일지 확인 추가).';
  V.OLD_CONSENT5 = CS_NEW + '(일지 확인 추가).';
  // 올해 날짜는 월/일(요일), 다른 해는 연-월-일
  // 날짜: 열 달 안이면 "12/29(화)", 그보다 오래됐으면 해까지 적는다(해가 바뀌어도 지난주 수업이 길게 적히지 않게)
  function near(at) { return Math.abs(Date.now() - at) < 300 * 86400000; }
  function dOf(at) { return near(at) ? U.mdw(at) : U.ymd(at); }
  // 회원이 해 온 종목 한 줄: 오른쪽이 가장 최근 기록. 지난 수업에 하지 않은 종목은 언제 했는지, 더 잘한 날이 있으면 그 기록을 아래에 적는다
  function exRow(m, x, at) {
    var s = [x.lastAt < at ? '최근 ' + dOf(x.lastAt) : '', x.best && x.best.label !== x.last ? '최고 ' + esc(x.best.label) : ''].filter(Boolean).join(' · ');
    return '<a class="row nr" href="#/ex/' + m.id + '/' + encodeURIComponent(x.name) + '"><span class="row-main"><span class="row-t">' + esc(x.name) + '</span>' + (s ? '<span class="row-s">' + s + '</span>' : '') + '</span><span class="row-r">' + bigNum(x.last) + '</span></a>';
  }
  function exListCard(m, ses) {
    var list = L.memberExercises(ses);
    if (!list.length) return '';
    return '<section class="card"><h2>종목별 기록</h2>' + fewRows(list.map(function (x) { return exRow(m, x, list[0].lastAt); }), 'ex:' + m.id, '나머지 종목') + '</section>';
  }
  function planHtml(plan) {
    plan = L.planShow(plan);
    if (!plan) return '';
    return (plan.focus ? '<p class="focus">초점: ' + esc(plan.focus) + '</p>' : '') + (plan.items.length ? '<ol class="plan">' + plan.items.map(function (it) {
      var v = L.planItemText(it);
      return '<li><span class="p-n">' + esc(it.name) + '</span>' + (v ? '<span class="p-v">' + bigNum(v) + '</span>' : '') + (it.note ? '<span class="p-s">' + esc(it.note) + '</span>' : '') + '</li>';
    }).join('') + '</ol>' : '');
  }
  // 수업 한 줄: 날짜와 회차만. 손볼 것이 남은 수업에만 무엇이 남았는지 주황으로 적는다. names 면 그날 한 운동도 보인다(가장 최근 수업)
  function sesLine(s, names) {
    var live = s.status === 'live', no = M.lessonNo(s).no, nd = needList(s).length, seen = {}, w = live ? ['진행 중'] : s.imp ? [] :
      [s.status === 'draft' ? '검토 필요' : '', s.confirm ? '' : '수업 확인 전', nd ? '확인할 운동 ' + nd + '개' : '', s.txLate && s.status === 'done' ? '늦게 도착한 녹음 있음' : ''].filter(Boolean);
    var ex = names && !live ? (s.entries || []).filter(function (e) { return !e.need && (performed(e) || filled(e).length); }).map(function (e) { return str(e.name).trim(); }).filter(function (n) { return n && !seen[n] && (seen[n] = 1); }) : [], cut = ex.length, len = 0;
    ex.some(function (n, i) { len += n.length + 2; if (!i || i === ex.length - 1 || len <= 42) return false; cut = i; return true; });   // 이름이 길면 세 줄쯤에서 그친다
    return '<a class="row ses" href="#/' + (live ? 'lesson' : 'review') + '/' + s.id + '"><span class="row-main"><span class="row-t">' + dOf(s.startAt) + ' <span class="at">' + U.hm(s.startAt) + (!s.imp && s.planMin && s.planMin !== M.LENS[0] ? ' · ' + s.planMin + '분' : '') + '</span></span>' +
      (w.length ? '<span class="nr-w">' + w.join(' · ') + '</span>' : '') + (s.imp ? '<span class="nr-s">옮긴 기록</span>' : '') +
      (ex.length ? '<span class="nr-s">' + ex.slice(0, cut).map(function (n, i) { return '<span>' + esc(n) + (i < cut - 1 ? ',' : '') + '</span>'; }).join(' ') + (cut < ex.length ? ' <span>외 ' + (ex.length - cut) + '개</span>' : '') + '</span>' : '') +
      '</span><span class="row-r row-s">' + (no ? '<b>' + no + '</b>회차' : '') + '</span></a>';
  }
  // 번호와 이름이 다 맞아서 넣은 것이 아닌 인바디: 무엇을 보고 넣었는지(x = IB.links 의 한 줄)
  function ibHow(x) {
    var nms = [x.nm].concat(x.more).filter(Boolean), ib = (x.old ? '지난 ' : '') + '인바디입니다. ';
    var how = x.by === 't' ? '골라서 넣은 ' + ib : x.by === 'p' ? '연락처가 같아 넣은 ' + ib : x.by === 'o' ? '지금 연락처에 없는 번호로 잰 ' + ib : x.other ? '' : '이름이 같아 넣은 ' + ib;
    if (x.other || nms.length > 1) return how + '인바디에 적힌 이름은 ' + nms.join(', ') + (x.by === 'p' ? '입니다.' : x.tail ? ', 번호는 끝자리가 ' + x.tail + '입니다.' : '이고 번호는 없습니다.');
    return how + (x.tail ? '인바디에 넣은 번호는 끝자리가 ' + x.tail + '입니다.' : x.nm ? '인바디에 넣은 번호는 없습니다.' : '인바디에 이름과 번호가 없습니다.');
  }
  // 그 줄과, 다른 사람의 것일 때 옮길 길
  function ibLine(m, x) { return '<p class="hint ib-who">' + sen(esc(ibHow(x))) + ' <button class="link" data-act="ibNo" data-id="' + esc(m.id) + '" data-v="' + esc(x.v) + '">다른 사람 것이면 옮기기</button></p>'; }
  V.ibLine = ibLine;
  // 인바디 칸 맨 위: 그런 줄들. 그 아래에 이름이나 번호가 같은데 따로 등록돼 있는 사람들: 이 회원의 것인지 여기서 고른다
  function ibWho(m) {
    var I = NG.IB; if (!I) return '';
    var l = I.twins(m.id).slice(0, 5);
    return I.links(m).map(function (x) { return ibLine(m, x); }).join('') + (l.length ? '<div class="ib-twins">' + l.map(function (x) {
      return '<div class="ib-row"><span class="row-t">' + (x.nm ? esc(x.nm) : '같은 이름의') + (x.old ? ' 지난 인바디가 있습니다' : ' 인바디가 따로 있습니다') + '</span><span class="row-s">' + (x.tail ? '번호 끝자리 ' + esc(x.tail) : '번호 없음') + ' · 측정 ' + x.n + '건' + (x.last ? ' · <span class="nw">최근 ' + ibDay({ date: x.last }) + '</span>' : '') + '</span>' +
        '<div class="btn-row eq"><button class="btn ghost" data-act="ibApart" data-id="' + esc(m.id) + '" data-v="' + esc(x.id) + '">다른 사람</button><button class="btn tonal" data-act="ibTwin" data-id="' + esc(m.id) + '" data-v="' + esc(x.id) + '">이 회원에게 넣기</button></div></div>';
    }).join('') + '</div>' : '');
  }
  var IB3 = ['weight', 'smm', 'fatPct'];   // 먼저 보이는 세 가지: 체중 · 골격근량 · 체지방률
  function ibDay(r) { return r.date ? dOf(Date.parse(r.date + 'T12:00:00')) : ''; }
  function ibVal(r, f) { return r[f[0]] == null ? '-' : U.fnum(r[f[0]]) + f[2]; }
  function ibDiff(r, was, f) { return L.delta(r[f[0]], was[f[0]]).replace('-', '−'); }   // 첫 측정에 없던 값은 빈 글
  // 지금 값 셋이 곧 아래 그래프를 고르는 단추다. 값 밑의 수는 첫 측정에서 달라진 만큼(그래프의 처음과 끝)
  function inbodyHtml(m) {
    var list = M.inbodyOf(m.id), html = ibWho(m);
    if (!list.length) return html + '<p class="empty">인바디 기록이 없습니다.</p>';
    var cur = list[list.length - 1], first = list[0], many = list.length > 1, F = L.INBODY_FIELDS;
    var top = F.filter(function (f) { return IB3.indexOf(f[0]) >= 0 && cur[f[0]] != null; }).sort(function (a, b) { return IB3.indexOf(a[0]) - IB3.indexOf(b[0]); });
    var more = F.filter(function (f) { return IB3.indexOf(f[0]) < 0 && cur[f[0]] != null; });
    var line = function (f) { return list.filter(function (r) { return r[f[0]] != null && r.date; }).map(function (r) { return { at: Date.parse(r.date + 'T12:00:00'), v: Number(r[f[0]]) }; }); };
    var can = top.filter(function (f) { return line(f).length > 1; }), sel = can.filter(function (f) { return f[0] === ui.ibf; })[0] || can[0];
    html += '<p class="ib-when">' + (many ? '첫 측정 ' + ibDay(first) + ' → ' + ibDay(cur) : '최근 ' + ibDay(cur)) + '</p>';
    if (top.length) html += '<div class="ib-top fit">' + top.map(function (f) {
      var on = can.indexOf(f) >= 0, t = on ? 'button' : 'div';
      return '<' + t + ' class="ib-c' + (f === sel ? ' on' : '') + '"' + (on ? ' data-act="ibf" data-v="' + f[0] + '" aria-pressed="' + (f === sel) + '"' : '') + '><span class="ib-l">' + f[1] + '</span><span class="ib-v">' + U.fnum(cur[f[0]]) + '<small>' + f[2] + '</small></span>' + (many ? '<span class="ib-d">' + ibDiff(cur, first, f) + '</span>' : '') + '</' + t + '>';
    }).join('') + '</div>';
    if (sel) html += exChart(line(sel), sel[2], sel[1]);
    var log = list.slice().reverse(), cap = ui.ibAll === m.id ? log.length : 50;   // 지난 기록까지 들어오면 수백 건일 수 있다
    return html + '<div class="folds ib-f">' + (more.length ? fold('ibm:' + m.id, '나머지 항목', '', kvList(more.map(function (f) { var d = many ? ibDiff(cur, first, f) : ''; return [f[1], (/\d/.test(d) ? '<small>' + d + '</small>' : '') + ibVal(cur, f)]; }), 'ends')) : '') +
      fold('ibl:' + m.id, '측정 기록 ' + list.length + '개', '', '<p class="ib-h"><span class="ib-3"><span>체중</span><span>골격근량</span><span>체지방률</span></span></p><div class="rows ib-log">' + log.slice(0, cap).map(function (r) {
        return '<button class="row" data-act="inbodyForm" data-id="' + m.id + '" data-rid="' + r.id + '"><span class="row-main"><span class="row-t">' + ibDay(r) + '</span><span class="ib-3">' + IB3.map(function (k) { return '<span>' + bigNum(ibVal(r, F.filter(function (f) { return f[0] === k; })[0])) + '</span>'; }).join('') + '</span></span><span class="row-r">수정</span></button>';
      }).join('') + '</div>' + (log.length > cap ? '<button class="btn wide" data-act="ibAll" data-id="' + esc(m.id) + '">더 보기</button>' : '')) + '</div>';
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
      '<p class="hint' + (c.st === 'no' ? ' cr-y' : '') + '">' + (c.st === 'no' ? '거절한 이유: ' + (c.re ? esc(c.re) : '적혀 있지 않습니다.') : c.st === 'bad' ? '횟수와 이유를 확인하고 다시 보내세요.' :
        sen(wait ? '아직 보내지 못했습니다. 인터넷이 이어지면 앱이 저절로 보냅니다.' : when(c.row.at) + '에 보냈습니다. 승인되면 이 화면의 횟수가 저절로 바뀝니다.')) + '</p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="crOff" data-id="' + m.id + '">' + (off ? '확인' : '요청 거두기') + '</button>' + (off ? '<button class="btn tonal" data-act="countForm" data-id="' + m.id + '">다시 요청</button>' : '') + '</div></div>';
  }
  // 첫 화면(트레이너): 답을 기다리거나 거절된 요청이 있는 회원
  function crCard() {
    var l = S.members.filter(function (m) { return m.cr; }); if (!l.length) return '';
    return '<section class="card"><div class="card-h"><h2>보낸 횟수 변경 요청</h2><span class="count">' + l.length + '</span></div><div class="rows">' + l.map(function (m) {
      var x = crState(m.cr);
      return '<a class="row nx" href="#/member/' + m.id + '"><span class="row-main"><span class="row-t">' + esc(m.name) + '</span><span class="row-s">' + (cntDiff(m.cr.row.was, m.cr.row.to).join(', ') || '남은 횟수') + '</span></span><span class="row-r ' + x[0] + '">' + x[1] + '</span></a>';
    }).join('') + '</div></section>';
  }
  // 대표: 답할 요청들. 이 화면에서 답한 것(ui.cntAns)은 화면을 떠날 때까지 제자리에 둔다: 줄이 올라오면 다음 줄의 단추를 잘못 누른다
  function reqList() { return NG.Cnt.all().filter(function (x) { return x.st === 'wait' || (ui.cntAns || {})[x.id]; }); }
  // 요청 하나. go = 화면에서 으뜸 단추로 보일 것(횟수 관리에서 맨 위에 기다리는 하나)
  function reqRow(x, go) {
    var a = (ui.cntAns || {})[x.id], id = esc(x.id), d = cntDiff(x.was, x.to);
    return '<div class="cq"><p class="cq-h"><b>' + esc(x.n) + '</b><span>' + esc(x.u) + ' · ' + when(x.rv) + '</span></p><p class="cq-n">' + (d.map(function (t) { return '<span>' + t.replace(/^(.*?→ )/, '<i>$1</i>') + '</span>'; }).join('') || '남은 횟수만 바로잡음') + '</p><p class="cq-w">이유: ' + esc(x.why) + '</p>' +
      '<div class="btn-row eq">' + (a && x.st !== 'wait' ? '<p class="cq-a">' + (x.st === 'no' ? '거절했습니다.' : '승인했습니다.') + '</p>' :
        '<button class="btn ghost" data-act="cntNo" data-id="' + id + '"' + (a ? ' disabled' : '') + '>거절</button><button class="btn ' + (go ? 'primary' : 'tonal') + '" data-act="cntYes" data-id="' + id + '"' + (a ? ' disabled' : '') + '>' + (a ? '보내는 중' : '승인') + '</button>') + '</div></div>';
  }
  function reqCard() {
    var l = NG.Cnt.admin() ? reqList() : [], n = l.filter(function (x) { return x.st === 'wait'; }).length; if (!l.length) return '';
    return '<section class="card" id="cnt-req"><div class="card-h"><h2>횟수 승인 요청</h2><span class="count' + (n ? ' warn' : '') + '">' + n + '</span></div>' + l.slice(0, 3).map(function (x) { return reqRow(x); }).join('') + '<a class="more" href="#/counts">' + (l.length > 3 ? '모두 보기 (' + n + '건)' : '횟수 관리') + '</a></section>';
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
    if (!C.heard()) return h + '<section class="card"><p class="empty">' + (ui.cntSt === 'fail' ? '저장 서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.</p><div class="btn-row"><button class="btn tonal" data-act="cntAgain">다시 시도</button></div>' : '불러오는 중입니다.</p>') + '</section></main>';
    var l = reqList(), n = l.filter(function (x) { return x.st === 'wait'; }).length, late = C.all().filter(function (x) { return x.st === 'ok' && !x.done; }), on = C.locked();
    var first = l.filter(function (x) { return x.st === 'wait' && !(ui.cntAns || {})[x.id]; })[0];
    h += '<section class="card" id="cnt-req"><div class="card-h"><h2>승인을 기다리는 요청</h2><span class="count' + (n ? ' warn' : '') + '">' + n + '</span></div>' + (l.length ? l.map(function (x) { return reqRow(x, x === first); }).join('') : '<p class="empty">기다리는 요청이 없습니다.</p>') +
      (n > 1 ? '<button class="btn tonal wide" data-act="cntAll">모두 승인 (' + n + '건)</button>' : '') +
      (late.length ? '<p class="hint">승인했고 아직 선생님 폰에서 바뀌지 않은 것 ' + late.length + '건: ' + late.slice(0, 5).map(function (x) { return '<span class="nw">' + esc(x.n) + '(' + esc(x.u) + ')</span>'; }).join(', ') + (late.length > 5 ? ' 등' : '') + '. 그 선생님이 앱을 열면 바뀝니다.</p>' : '') + '</section>';
    var months = ui.cntLog || [], rows = [];
    months.forEach(function (l) { rows = rows.concat(l.slice().sort(function (a, b) { return b.rv - a.rv; })); });
    h += '<section class="card"><h2>최근 횟수 변경</h2>' +
      (rows.length ? '<div class="rows">' + rows.map(function (x) {
        return '<button class="row nx" data-act="cntRow" data-id="' + esc(x.id) + '"><span class="row-main"><span class="row-t">' + esc(x.n || '이름 없음') + '</span><span class="row-s">' + (CNT_K[x.k] || '') + ' · ' + esc(cntWhat(x)).replace(/(?:전체|진행) \d+회(?: → \d+회)?/g, '<span class="nw">$&</span>') + '</span><span class="row-s">' + esc(x.u) + ' · ' + when(x.at) + '</span></span></button>';
      }).join('') + '</div>' : '<p class="empty">' + (months.length ? (months.length > 1 ? monthName(months.length - 1) + '부터 ' : '이번 달에 ') + '달라진 횟수가 없습니다.' : ui.cntSt === 'fail' ? '불러오지 못했습니다. 아래를 눌러 다시 시도하세요.' : '불러오는 중입니다.') + '</p>') +
      (months.length < 13 && (months.length || ui.cntSt === 'fail') ? '<div class="btn-row"><button class="btn ghost" data-act="cntMore">' + (months.length ? monthName(months.length) + ' 기록 보기' : '다시 시도') + '</button></div>' : '') + '</section>';
    h += '<section class="card">' + V.togRow('cntLock', on, '횟수 잠그기', '켜면 대표님이 승인해야 바뀝니다. 끄면 이유만 적고 바로 고칩니다.') + '</section>' + al('ownCard');
    return h + '</main>';
  };
  // 설정 화면의 칸(대표 계정에만). 이 칸만 다시 그릴 수 있게 늘 자리를 둔다
  V.cntCard = function () {
    var C = NG.Cnt; if (!C.admin() || !C.ready()) return '<div id="cnt-card" hidden></div>';
    var n = C.all().filter(function (x) { return x.st === 'wait'; }).length;
    return '<div id="cnt-card"><a class="row nx" href="#/counts"><span class="row-main"><span class="row-t">횟수 관리 열기</span>' + (n ? '<span class="row-s warn-t">기다리는 요청이 <b class="count">' + n + '</b>건 있습니다.</span>' : '') +
      (C.locked() ? '' : '<span class="row-s warn-t">횟수 잠그기가 꺼져 있습니다.</span>') + al('ownLine') + '</span></a></div>';
  };
  // 횟수를 한 번도 적지 않은 회원에게는 고칠 것이 없다
  V.countWord = function (mid) { return S.ledger.some(function (l) { return l.memberId === mid; }) ? '횟수 고치기' : '횟수 적기'; };
  // 회원 전용 운동일지 주소: 한 번 보내면 확정한 수업이 같은 주소에 계속 올라간다
  function liveFold(m) {
    if (m.sample || !m.consent) return '';
    var id = ' data-id="' + m.id + '"', f = function (st, body, open) { return fold('live:' + m.id, '회원 운동일지 주소', st, body, open); };
    if (!M.liveLogOk(m)) return f('새 동의서 필요', '<p class="sub">새 동의서를 받으면 쓸 수 있습니다.</p><a class="btn tonal wide" href="#/consent/' + m.id + '">새 동의서 받기</a>');
    var done = M.sessionsOf(m.id).some(function (s) { return s.status === 'done'; }), no = done ? '' : ' disabled', off = '<button class="link danger" data-act="liveOff"' + id + '>주소 끄기</button>';
    if (!m.rid || !m.ridSharedAt) {
      return f('보내지 않음', '<p class="sub">' + sen((done ? '한 번 보내면 새 일지가 저절로 올라갑니다. 주소를 아는 사람은 누구나 볼 수 있습니다.' : '일지를 하나 확정하면 보낼 수 있습니다.') + (m.rid ? ' 주소를 이미 보냈으면 다시 보내지 않아도 됩니다.' : '')) + '</p>' +
        '<div class="btn-row eq"><button class="btn tonal" data-act="livePreview"' + id + no + '>미리보기</button><button class="btn tonal" data-act="liveSend"' + id + no + '>주소 보내기</button></div>' + (m.rid ? off : ''));
    }
    var wait = NG.Live && NG.Live.isPending(m.id), bad = !!m.ridErr;
    return f(bad ? '<span class="w">올리지 못함</span>' : '보냄', '<p class="sub' + (bad ? ' w' : '') + '">' + (bad ? '올리지 못함 · ' + esc(m.ridErr) : wait ? '올리는 중' : '최신' + (m.ridUp ? ' · ' + when(m.ridUp) : '')) + '</p>' +
      (bad ? '<button class="btn tonal wide" data-act="liveRetry"' + id + '>다시 올리기</button>' : '') +
      '<div class="btn-row eq"><button class="btn tonal" data-act="livePreview"' + id + '>미리보기</button><button class="btn tonal" data-act="liveCopy"' + id + '>주소 복사</button></div>' + off, bad);
  }
  // CRM 과 견준 남은 횟수. 어긋났을 때만 주황
  function crmRow(m, p) {
    if (!NG.CRM || !NG.CRM.on() || m.sample) return '';
    var c = m.crm, say = function (t, w) { return '<p class="hint crm' + (w ? ' warn-t' : '') + '">' + t + '</p>'; };
    if (!m.crmId) return say('CRM 번호가 없어 횟수를 맞추지 않습니다.');
    if (!c) return say('CRM 횟수를 읽는 중입니다.');
    if (c.err && c.total == null) return say('CRM 횟수를 읽지 못했습니다: ' + esc(c.err));
    var no = c.err ? ' · 최근에는 읽지 못했습니다: ' + esc(c.err) : '';
    return c.remain != null && c.remain !== p.remain ? say('남은 횟수가 CRM은 ' + c.remain + '회, 이 앱은 ' + p.remain + '회로 다릅니다. 다른 기기에서 차감했거나 아직 보내지 못했을 수 있습니다.' + no, true)
      : say('CRM 남은 ' + (c.remain != null ? c.remain : '-') + '회 · 이 앱과 같음' + no);
  }
  // 진행한 만큼의 눈금: 수업 한 번에 선 하나. 60회가 넘으면 선끼리 붙어 막대로 그린다
  function ticks(p) {
    if (!p.total) return '';
    var on = Math.max(0, Math.min(p.used, p.total)), say = ' role="img" aria-label="' + p.total + '회 중 ' + p.used + '회"', h = '', i;
    if (p.total > 60) return '<div class="bar"' + say + '><i style="width:' + Math.round(on / p.total * 1000) / 10 + '%"></i></div>';
    for (i = 1; i <= p.total; i++) h += i < on ? '<i class="on"></i>' : i === on ? '<i class="on last"></i>' : '<i></i>';
    return '<div class="ticks' + (p.total > 40 ? ' dense' : '') + '"' + say + '>' + h + '</div>';
  }
  function remainCard(m, p, live, over) {
    var id = m.id, mine = live && live.memberId === id, any = p.total || p.used;
    return '<section class="card remain-card' + (over ? ' over' : '') + '"><div class="card-h"><h2 class="eyebrow">진행한 회차</h2><button class="link" data-act="countForm" data-id="' + id + '">' + V.countWord(id) + '</button></div>' +
      '<div class="remain-row fit' + (any ? p.used > 99 ? ' tall' : '' : ' none') + '"><span class="remain-n fit-n">' + (any ? p.used : '-') + '</span><span class="remain-r"><span class="remain-of">' + (p.total ? '/ ' + p.total + '회' : '횟수 미등록') + '</span>' +
      (p.total ? '<span class="remain-note' + (p.remain <= 3 ? ' warn' : '') + '">남은 ' + p.remain + '회</span>' : '') + '</span></div>' + ticks(p) + crmRow(m, p) + crBox(m) +
      // 다 쓴 회원에게 지금 누를 것은 등록 추가다
      (over ? '<button class="btn ' + (mine ? 'tonal' : 'primary') + ' big wide" data-act="ledgerForm" data-id="' + id + '">등록 추가</button>' : '') +
      startBtns('startFor', id, live).replace('class="go"', 'class="go mid"').replace('btn tonal big wide', 'btn ' + (mine ? 'primary' : 'tonal') + ' big wide') +
      // 곧 재등록할 회원: 내역을 펴지 않아도 바로 더할 수 있게
      (!over && p.total && p.remain <= 3 ? '<button class="btn tonal big wide" data-act="ledgerForm" data-id="' + id + '">등록 추가</button>' : '') + csTop(m) + '</section>';
  }
  // 횟수 내역: 시험과 화면 읽기를 위해 표로 두고, 모양은 두 줄짜리 줄이다(app.css 의 .led)
  function ledFold(m, p) {
    var led = M.ledgerOf(m.id), rows = led.map(function (l) {
      return '<tr><td>' + dOf(l.at) + '</td><td>' + ledgerLabel(l) + '</td><td>' + ledgerQty(l) + '</td><td>' + esc(ledgerNote(l)) + '</td></tr>';
    });
    return fold('led:' + m.id, '횟수 내역', p.total ? '등록 ' + p.total + '회' : '', '<button class="btn tonal wide" data-act="ledgerForm" data-id="' + m.id + '">등록 추가</button>' +
      (rows.length ? fewRows(rows, 'led2:' + m.id, '지난 내역', function (l) { return '<table class="tbl led"><thead><tr><th>일자</th><th>구분</th><th>횟수</th><th>내용</th></tr></thead><tbody>' + l.join('') + '</tbody></table>'; }) : '<p class="empty">적은 횟수가 없습니다.</p>'));
  }
  function infoFold(m, ses) {
    var first = ses.reduce(function (a, s) { return s.status === 'done' && !(a <= s.startAt) ? s.startAt : a; }, 0), ib = m.src === 'inbody';
    // 목표뿐이면 그리지 않는다: 이름 옆에 이미 보인다
    var l = [['목표', esc(m.goal)], ['연락처', esc(m.phone)], ['메모', esc(m.memo)], ['첫 수업', first ? dOf(first) : ''], ['등록', ib ? (m.ibAt ? dOf(m.ibAt) + ' ' : '') + (m.ibBranch ? esc(m.ibBranch) + ' ' : '') + '인바디로 등록' : ''], ['CRM 번호', NG.CRM && NG.CRM.on() ? esc(m.crmId) : '']];
    return str(m.goal).length > 14 || l.slice(1).some(function (x) { return x[1]; }) ? fold('info:' + m.id, '회원 정보', m.memo ? '메모 있음' : esc(m.phone), kvList(l)) : '';
  }
  V.member = function (m) {
    var p = M.pack(m.id), ses = M.sessionsOf(m.id), live = M.live(), dir = M.dirOf(m), over = p.total > 0 && p.remain <= 0, c = m.consent;
    var from = ui.mfrom && ui.mfrom.id === m.id ? ui.mfrom.dir : dir === 'on' ? '' : dir;   // 뒤로: 열었던 목록이나 폴더로. 다른 화면에서 왔으면 이 회원이 들어 있는 곳으로
    var tags = badge(m) + (dir === 'done' ? '<span class="tag">만료회원</span>' : '');
    var html = topSub('<span class="mb-n"><span>' + esc(m.name) + '</span>' + tags + '</span>', '#/members' + (from ? '/' + from : ''), '<button class="btn ghost sm" data-act="memberForm" data-id="' + m.id + '">수정</button>', m.goal ? '<span class="mb-goal">' + esc(m.goal) + '</span>' : '');
    html += '<main class="page mb">';
    if (NG.IB && NG.IB.bare(m)) html += '<section class="card"><p class="sub">이미 있는 회원이면 인바디를 옮기세요.</p><button class="btn tonal wide" data-act="ibJoin" data-id="' + esc(m.id) + '">기존 회원에게 옮기기</button></section>';
    html += remainCard(m, p, live, over);
    // 회원의 몸과 뜻을 어기지 않게 하는 말은 접지 않는다
    var care = [esc(m.caution), m.noMedia ? '사진·영상 찍지 않음' : '', c && !c.health ? '건강 내용 기록 미동의' : ''].filter(Boolean);
    if (care.length) html += '<section class="card caution-card"><h2>주의사항</h2>' + care.map(function (t) { return '<p>' + sen(t) + '</p>'; }).join('') + '</section>';
    var plan = planHtml(m.nextPlan);
    if (plan) html += '<section class="card"><h2>다음 수업 계획</h2>' + plan + '</section>';
    html += '<section class="card"><h2>수업 기록</h2>' + (ses.length ? fewRows(ses.map(function (s, i) { return sesLine(s, !i); }), 'ses:' + m.id, '나머지 수업') : '<p class="empty">수업 기록이 없습니다.</p>') +
      (ses.length || M.inbodyOf(m.id).length ? '<a class="more" href="#/period/' + m.id + '">기간 리포트</a>' : '') + '</section>';
    html += exListCard(m, ses);
    html += '<section class="card"><div class="card-h"><h2>인바디</h2><button class="btn ghost sm" data-act="inbodyForm" data-id="' + m.id + '">입력</button></div>' + inbodyHtml(m) + '</section>';
    html += '<section class="card folds">' + liveFold(m) + csFold(m) + ledFold(m, p) + infoFold(m, ses) + '</section>';
    // 회원은 지우지 않고 폴더로 치운다. 횟수를 다 써서 들어간 회원은 재등록하면 저절로 나오므로 단추가 없다
    if (!m.sample && (m.out || dir === 'on')) html += '<section class="card mb-out">' + (m.out ? '<p class="sub">' + dOf(m.out) + '에 만료회원 폴더로 옮겨 둔 회원입니다.</p>' : '') +
      (m.out && over ? '' : '<button class="btn ghost sm" data-act="' + (m.out ? 'memberIn' : 'memberOut') + '" data-id="' + m.id + '">' + (m.out ? '유효회원으로 옮기기' : '만료회원으로 옮기기') + '</button>') + '</section>';
    // 회원을 지우는 하나뿐인 길. 대표 계정에만 있고, 선생님 계정에는 지우는 단추가 어디에도 없다
    if (NG.Auth.isAdmin()) html += '<button class="mb-del" data-act="delMember" data-id="' + m.id + '">회원 삭제</button>';
    return html + '</main>';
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
  V.volTotalHtml = function (s) { var v = L.sessionVolume(s); return v ? '총 볼륨(참고용) <b>' + v.toLocaleString() + 'kg</b>' : ''; };
  // 세트 글(“20kg × 12회 × 3세트”)에서 숫자만 크게 보인다. 글은 그대로 둔다(app.js 의 needShown 이 자료와 견준다).
  // 숫자와 단위는 갈라지지 않고, 줄이 나뉘면 × 가 다음 줄 앞에 온다
  V.nums = nums;
  function nums(t) {
    var l = str(t).split(', ');
    return '<span class="nums' + (l.length > 1 ? ' many' : '') + '">' + l.map(function (set) {
      return '<span class="nm">' + set.split(' × ').map(function (x, i) { return (i ? ' ' : '') + '<span class="nu">' + (i ? '<i>× </i>' : '') + esc(x).replace(/\d+(?:[.,]\d+)*/, '<b>$&</b>') + '</span>'; }).join('') + '</span>';
    }).join(', ') + '</span>';
  }
  // 근거 문장이 없는 운동: 1.7 이 넣은 것(store.js 의 askOld 가 conf 를 비워 둔다)과 2.0 의 정리가 근거를 대지 못한 것
  V.noQuote = function (e) { return e && e.ai && e.ai.conf ? '받아쓴 글에서 근거 문장을 찾지 못한 운동입니다.' : '근거 문장이 없습니다. 이전 버전에서 AI가 넣은 운동입니다.'; };
  // 들은 말: 받아쓴 글에서 그대로 옮긴 말. how = ask 확인 전 카드의 앞면 · more 그 카드를 편 칸(나온 구간과 나머지 대목) · all 확인한 운동을 편 칸
  function evHtml(e, how) {
    var a = e.ai, q = a ? str(a.q).trim() : '', ask = how === 'ask';
    if (!q) return ask ? '<p class="ev no"><b>' + V.noQuote(e) + '</b></p>' : '';
    var seg = a.seg == null ? NaN : Number(a.seg), l = (Array.isArray(a.more) ? a.more : []).filter(function (x) { return x && str(x.q).trim(); });
    var say = (seg < 0 ? '<b>받아쓴 글에 없는 문장:</b> ' : how === 'all' ? '근거: ' : '') + '<span class="q">“' + esc(q) + '”</span>', at = seg > 0 ? seg + '번째 구간' : seg === 0 ? '말로 정리' : '', sure = a.conf === 'medium' ? 'AI가 조금 덜 확신함' : '';
    if (ask) {
      var side = [l.length ? '외 ' + l.length + '곳' : '', sure].filter(Boolean).join(' · ');
      return '<p class="ev' + (seg < 0 ? ' no' : '') + '">' + say + (side ? ' <span class="ev-n">' + side + '</span>' : '') + '</p>';
    }
    // 여러 대목에서 모은 운동은 나머지 대목도 보인다: 세트가 어디에서 왔는지 견주어 볼 수 있게
    var more = l.slice(0, 3).map(function (x) { return '<span class="q">“' + esc(str(x.q).trim()) + '”</span>' + (x.seg > 0 ? ' · ' + Number(x.seg) + '번째 구간' : ''); }).join(', ') + (l.length > 3 ? ' 외 ' + (l.length - 3) + '곳' : '');
    var t = [how === 'all' ? say + (at ? ' · ' + at : '') : at, more ? '그 밖의 근거: ' + more : ''].filter(Boolean).join('<br>');
    return t ? '<p class="ev sm">' + t + '</p>' : '';
  }
  // 운동별 피드백(회원 운동일지의 그 운동 아래에 나간다). 적은 것이 있으면 펼쳐 둔다.
  function fbHtml(s, e) {
    var f = entryFb(e), any = !!(f.w || f.f || f.c.length);
    var box = function (k, label, val, ph) {
      return '<label class="fld fb-f"><span>' + label + '</span><textarea rows="' + (val.length > 28 ? 2 : 1) + '" data-inp="efb" data-s="' + esc(s.id) + '" data-e="' + e.id + '" data-k="' + k + '" placeholder="' + esc(ph) + '">' + esc(val) + '</textarea></label>';
    };
    return '<details class="fb"' + (any ? ' open' : '') + '><summary><span>피드백 <small>회원에게 보입니다</small></span></summary>' +
      box('w', '잘된 점', f.w, '예: 깊이가 좋아졌습니다') + box('f', '다음에 신경 쓸 점', f.f, '예: 무릎은 발끝 방향') +
      (f.c.length ? '<div class="fb-c"><span>자세 포인트</span><div class="chips sm">' + f.c.map(function (c, i) { return '<button class="chip" data-act="cueDel" data-e="' + e.id + '" data-i="' + i + '" aria-label="' + esc(c) + ' 빼기">' + esc(c) + ' ×</button>'; }).join('') + '</div></div>' : '') + '</details>';
  }
  // 확인 전 운동의 세트 요약 한 줄(카드를 펼치지 않고도 AI가 무엇을 들었는지 보이게)
  function needSum(e) {
    var t = filled(e).length ? tryFn(function () { return L.setsSummary(e, false); }, '') : '';
    return t ? nums(t) + missHtml(e) : '숫자 없음';
  }
  // AI가 적었지만 받아쓴 글에는 없는 숫자. 고치면 사라진다.
  function missHtml(e) {
    var l = has(L, 'numMiss') ? tryFn(function () { return L.numMiss(e); }, []) : [];
    return l.length ? '<span class="need-miss">받아쓴 글에서 찾지 못한 숫자: ' + esc(l.join(', ')) + '</span>' : '';
  }
  // 카드에서 고르게 하는 것: 말로 정리한 숫자가 기록과 다를 때(숫자를 손으로 고치면 사라진다. L.sayDiff) · 녹음의 다른 부분에서 한 번 더 나온 세트를 더할지(L.againDiff)
  function sayBox(d, title, word, btns) {
    return '<div class="say"><p class="say-t">' + title + '</p><p class="say-n"><span><i>기록</i> ' + (d.rec ? nums(d.rec) : '<b>숫자 없음</b>') + '</span><span><i>' + word + '</i> ' + nums(d.said) + '</span></p>' +
      (d.q ? '<p class="q">“' + esc(d.q) + '”</p>' : '') + '<div class="btn-row eq">' + btns + '</div></div>';
  }
  function sayInner(s, e) {
    var ask = function (f) { return s && s.status === 'draft' && has(L, f) ? tryFn(function () { return L[f](e); }, null) : null; }, d = ask('sayDiff'), a = ask('againDiff'), id = ' data-e="' + e.id + '">';
    return (d ? sayBox(d, '말로 정리한 숫자와 다릅니다', '말한 숫자', '<button class="btn" data-act="sayUse"' + id + '말한 대로 바꾸기</button><button class="btn" data-act="sayKeep"' + id + '기록 그대로 두기</button>') : '') +
      (a ? sayBox(a, '녹음의 다른 부분에서 한 번 더 나왔습니다', '더하면', '<button class="btn" data-act="againUse"' + id + '세트 더하기</button><button class="btn" data-act="againKeep"' + id + '기록 그대로 두기</button>') : '');
  }
  function sayHtml(s, e) { var h = sayInner(s, e); return h ? '<div id="say-' + e.id + '">' + h + '</div>' : ''; }
  // 이 운동에 붙어 회원에게 나가는 글
  function needFb(e) {
    var f = entryFb(e), li = function (k, v) { return v ? '<span><i>' + k + '</i> ' + esc(v) + '</span>' : ''; };
    var c = f.c.join(' · '), n = str(e.note).trim();
    return f.w || f.f || c || n ? '<p class="need-fb">' + li('잘된 점', f.w) + li('다음에', f.f) + li('자세', c) + li('메모', n) + '</p>' : '';
  }
  // 확인 전 카드의 나갈 글이 화면에 끝까지 나왔으면 적어 둔다(ui.fbSaw). 위 막대와 아래 단추에 가린 것은 나온 것이 아니다. c = 지금 누른 카드
  function sawNow(c) {
    var d = g.document, l = d.querySelectorAll('#entries .ex.need [id^="nfb-"]'), a, b; if (!l.length) return;
    a = d.querySelector('.top'); b = d.querySelector('.foot'); a = a ? a.getBoundingClientRect().bottom : 0; b = b ? b.getBoundingClientRect().top : g.innerHeight;
    ui.fbSaw = ui.fbSaw || {};
    [].forEach.call(l, function (x) { var y = x.getBoundingClientRect().bottom; if ((y > a && y <= b + 1) || (c && c.contains(x))) ui.fbSaw[x.id.slice(4)] = x.textContent; });
  }
  // 확인하기 전에 카드에서 본 글인가. 본 글은 한 줄로 접을 때 함께 접고, 화면에 나온 적이 없거나(모두 맞음) 그 뒤에 들어온 글은 줄 아래에 그대로 보인다: 보지 않은 글이 회원에게 나가지 않게
  function fbSeen(e) {
    var f = entryFb(e), was = (ui.fbSaw || {})[e.id] || '';
    return [f.w, f.f].concat(f.c, str(e.note)).join('\n').replace(/([.!?])\s+/g, '$1\n').split('\n').every(function (x) { x = x.trim(); return !x || was.indexOf(x) >= 0; });
  }
  // 나갈 글이 아직 화면에 나온 적 없는 운동(app.js 의 needGate 가 “모두 맞음으로 확정”으로 나갈 글을 창에서 보여 준다)
  V.fbUnseen = function (l) { tryFn(sawNow); return l.filter(function (e) { return !fbSeen(e); }); };
  // 확인 전 카드에서 숫자나 피드백을 고치면 요약 줄도 바꾼다. 펼친 카드는 목록을 다시 그려도 펼친 채로 둔다.
  V.needSumTick = function (id) {
    var d = g.document, a = d && d.getElementById('nsum-' + id), b = d && d.getElementById('nfb-' + id), c = d && d.getElementById('say-' + id), e = null, es = null; if (!a && !c) return;
    S.sessions.forEach(function (s) { (s.entries || []).forEach(function (x) { if (x && x.id === id) { e = x; es = s; } }); });
    if (e && c) {
      // 묻는 것이 그대로면 숫자만 바꾼다: 단추를 다시 그려 누르던 손가락을 놓치지 않게
      var h = sayInner(es, e), t = d.createElement('div'), was = c.querySelectorAll('.say-n'), now; t.innerHTML = h; now = t.querySelectorAll('.say-n');
      if (was.length !== now.length) c.innerHTML = h; else for (var i = 0; i < now.length; i++) if (was[i].innerHTML !== now[i].innerHTML) was[i].innerHTML = now[i].innerHTML;
    }
    if (e && a) {
      a.innerHTML = e.need ? needSum(e) : okSum(e, es); if (b) b.innerHTML = needFb(e);
      c = a.closest && a.closest('.okd'); if (c) c.classList.toggle('off', !performed(e));
    }
  };
  // 접힌 칸 안의 글 칸은 높이를 잴 수 없다. 펼 때 적힌 글이 다 보이게 맞춘다
  function fitIn(x) {
    [].forEach.call(x.querySelectorAll('textarea'), function (t) { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; });
  }
  try {
    if (g.document && g.document.addEventListener) {
      g.document.addEventListener('toggle', function (ev) {
        var x = ev.target, id = x && x.getAttribute && x.getAttribute('data-ned');
        if (x && x.open && x.querySelectorAll) fitIn(x);
        if (!id) return;
        ui.needOpen[id] = x.open ? 1 : 0;
      }, true);
      // 화면에 나온 글을 적어 둔다: 굴리다 멈춘 자리와, 맞음으로 확인하는 단추를 누르는 순간(app.js 가 확인하기 전이어야 하므로 내려가는 길에 듣는다)
      var sawT = 0;
      g.document.addEventListener('scroll', function () { clearTimeout(sawT); sawT = setTimeout(function () { try { sawNow(); } catch (x) { } }, 150); });
      g.document.addEventListener('click', function (ev) {
        var b = ev.target.closest && ev.target.closest('[data-act="aiOk"], [data-act="aiOkAll"], [data-act="fixPick"], [data-act="fixSave"], [data-act="finOkAll"]');
        if (b) sawNow(b.closest('.ex.need'));
      }, true);
      // 단추를 누르고 있으면 누름이 끝난 뒤에: 요약이 두 줄에서 한 줄로 줄면 그 아래 단추가 손가락 밑에서 올라가 누름이 빗나간다
      var sumLate = function (id) { try { if (!(NG.calm && NG.calm('own:' + id, function () { sumLate(id); }))) V.needSumTick(id); } catch (x) { } };
      var onEdit = function (ev) {
        var c = ev.target && ev.target.closest ? ev.target.closest('.ex.need, .ex.okd') : null; if (!c) return;
        if (ev.type === 'click' && !ev.target.closest('[data-act="setDone"]')) return;
        var id = c.getAttribute('data-e');
        if (ev.type === 'change' && /^(efb|enote)$/.test(ev.target.getAttribute('data-inp'))) { ui.fbSaw = ui.fbSaw || {}; ui.fbSaw[id] = (ui.fbSaw[id] || '') + '\n' + ev.target.value; }   // 손으로 적은 글은 본 글이다
        setTimeout(function () { sumLate(id); }, 0);   // app.js 가 값을 넣은 뒤에
      };
      g.document.addEventListener('input', onEdit);
      g.document.addEventListener('change', onEdit);   // 첫 세트를 고치고 칸을 떠나면 나머지 세트도 따라 바뀐다
      g.document.addEventListener('click', onEdit);    // 펼친 카드에서 세트 완료를 켜고 끌 때
    }
  } catch (e) { }
  // 이름을 AI가 짐작한 운동이면 그 까닭 한 문장(HTML), 아니면 ''. 확인하고 나면 보이지 않는다
  V.guess = function (e) {
    if (!e || !e.need || !e.ai || !e.ai.guess) return '';
    var h = str(e.ai.said).trim();
    return h && has(L, 'heardOk') && L.heardOk(h) ? '“' + esc(h) + '”' + L.josa(h, '이라고', '라고') + ' 들려 AI가 이름을 짐작했습니다.' : '이름이 들리지 않아 AI가 짐작했습니다.';
  };
  // 확인이 필요한 항목이나 확인 전 카드(x)가 다른 이름의 카드와 겹칠 수 있을 때의 말: twin = 같은 대목이 그 카드에도 있다 · one, dup = 같은 운동일 수 있다. 그 카드를 뺐거나 이름을 바꿨으면 말하지 않는다
  V.twinHint = function (s, x) {
    var on = function (n) { var k = n ? L.nameKey(n) : ''; return !!k && (s.entries || []).some(function (e) { return e && e !== x && e.name && L.nameKey(e.name) === k && (e.need || L.performed(e)); }); }, n = x && (x.one || x.dup);
    if (x && on(x.twin)) return '같은 대목이 ' + x.twin + ' 카드에도 있습니다. 한 번 했으면 하나만 남기세요.';
    return on(n) && !/같은 운동일 수 있음/.test(str(x.why)) ? n + L.josa(n, '과', '와') + ' 같은 운동일 수 있습니다. 한 번 했으면 하나만 남기세요.' : '';
  };
  // 이름이 틀렸을 수 있는 카드에만 맞는 이름을 바로 고르게 한다(app.js 의 recNames · A.fixPick). 이름이 목록에 있고 AI도 의심하지 않았으면 권하지 않는다
  function fixChips(s, e) {
    var l = has(NG, 'recNames') && (V.guess(e) || (e.ai && e.ai.alts && e.ai.alts.length) || !L.known(e.name)) ? tryFn(function () { return NG.recNames(s, e, 0.55).slice(0, 3); }, []) : [];
    return !l.length ? '' : '<div class="need-rec"><p>이름이 다르면 고르세요. 바로 맞음이 됩니다.</p><div class="chips">' + l.map(function (x) {
      return '<button class="chip" data-act="fixPick" data-e="' + e.id + '" data-n="' + esc(x.n) + '" data-p="' + esc(x.p) + '" aria-label="' + esc(x.n) + L.josa(x.n, '으로', '로') + ' 고치고 맞음">' + esc(x.n) + '</button>';
    }).join('') + '</div></div>';
  }
  // 확인 전 운동 카드: 이름 · 숫자 · 경고 · 들은 말 · 나갈 피드백 · 맞음/고치기/아님만 보이고, 직접 적는 칸은 접어 둔다(여러 개를 빨리 확인할 수 있게)
  function needCard(s, e) {
    var p = parts(s, e), dup = e.dup ? V.twinHint(s, e) : '', guess = V.guess(e), id = ' data-e="' + e.id + '" aria-label="' + esc(e.name);
    return '<div class="ex need" data-e="' + e.id + '"><div class="ex-h"><span class="ex-n">' + esc(e.name) + '</span></div><p class="need-sum" id="nsum-' + e.id + '">' + needSum(e) + '</p>' +
      (guess ? '<p class="need-tag">이름 확인 필요</p><p class="need-heard">' + guess + '</p>' : '') + (dup ? '<p class="need-dup">' + esc(dup) + '</p>' : '') +
      sayHtml(s, e) + evHtml(e, 'ask') + p.prev + '<div id="nfb-' + e.id + '">' + needFb(e) + '</div>' + shotsHtml(s, e) +
      '<div class="need-btns"><button class="btn big" data-act="aiOk"' + id + ' 맞음">맞음</button><button class="btn" data-act="fixEx"' + id + ' 고치기">고치기</button><button class="btn" data-act="aiNo"' + id + ' 아님">아님</button></div>' + fixChips(s, e) +
      '<details class="need-ed" data-ned="' + e.id + '"' + (ui.needOpen[e.id] ? ' open' : '') + '><summary>무게·횟수·피드백 직접 적기</summary>' +
      evHtml(e, 'more') + p.sets + (s.imp ? '' : fbHtml(s, e)) + p.note + p.links + '</details></div>';
  }
  // 한 줄 운동의 숫자: 회원에게 나가는 세트(완료한 것)만. 옮긴 기록은 적힌 그대로
  function okSum(e, s) {
    var t = filled(e).length ? tryFn(function () { return L.setsSummary(e, !(s && s.imp)); }, '') : '';
    return t ? nums(t) : performed(e) ? '숫자 없이 “한 운동”으로 나갑니다.' : '완료한 세트가 없어 회원에게 나가지 않습니다.';
  }
  // 한 줄로 접은 운동: 이름과 회원에게 나가는 숫자. 누르면 펴져서 고친다. 맞음을 누르면 바로 다음 카드의 맞음이 화면에 남는다.
  // 검토 중에는 체크를 붙인다. 확정한 일지와 옮긴 기록은 이름과 숫자, 나간 글만 보인다
  function lineCard(s, e, p) {
    var id = 'ok:' + e.id, draft = s.status === 'draft' && !s.imp, fb = needFb(e);
    return '<div class="ex okd' + (performed(e) || s.imp ? '' : ' off') + (draft ? '' : ' fin') + '" data-e="' + e.id + '"><details class="need-ed ln" data-ned="' + id + '"' + (ui.needOpen[id] ? ' open' : '') + '><summary>' + (draft ? '<span class="ln-ok" role="img" aria-label="확인함">' + IC.check + '</span>' : '') +
      '<span class="ln-m"><span class="ex-n">' + esc(e.name) + '</span><span class="need-sum" id="nsum-' + e.id + '">' + okSum(e, s) + '</span><span class="ln-pr" id="pr-' + e.id + '">' + V.prHtml(s, e) + '</span></span></summary>' +
      '<div class="ln-b"><div class="ex-h"><div class="ex-t">' + p.prev + evHtml(e, 'all') + '</div>' + p.fix + '</div>' + p.sets + (s.imp ? '' : fbHtml(s, e)) + p.note + V.mediaHtml(s, e, 'add') + p.links + '</div></details>' +
      '<div id="nfb-' + e.id + '"' + (draft && fb && fbSeen(e) ? ' class="saw"' : '') + '>' + fb + '</div>' + shotsHtml(s, e) + sayHtml(s, e) + '</div>';
  }
  // 운동 카드들이 함께 쓰는 조각
  function parts(s, e) {
    var prev = tryFn(function () { return M.prevRecord(s.memberId, e.name, s.id); }, null), ul = L.unitLabel(e.unit), sets = e.sets || [], id = ' data-e="' + e.id + '"';
    return {
      prev: prev ? '<p class="ex-prev"><span class="nm">지난번 ' + dOf(prev.at) + '</span> ' + nums(prev.text) + '</p>' : '',
      sets: (sets.length ? '<div class="sets-h"><span>세트</span><span>무게 kg</span><span>' + (ul === '회' ? '횟수' : '시간 ' + ul) + '</span><span>완료</span></div>' : '') +
        sets.map(function (st, i) { return setRow(s, e, st, i); }).join('') +
        '<div class="ex-f"><button class="btn sm" data-act="addSet"' + id + '>+ 세트 추가</button>' + (sets.length > 1 ? '<button class="btn sm" data-act="delSet"' + id + '>마지막 세트 삭제</button>' : '') + '</div>',
      note: '<input class="ex-note" type="text" data-inp="enote" data-s="' + esc(s.id) + '"' + id + ' value="' + esc(e.note || '') + '" placeholder="메모(회원에게 보입니다)" aria-label="메모(회원에게 보입니다)">',
      links: '<div class="ex-links"><button class="link" data-act="renameEx"' + id + '>이름 수정</button>' + (s.status === 'draft' && s.entries && s.entries[0] !== e ? '<button class="link" data-act="exUp"' + id + '>위로 옮기기</button>' : '') +
        '<a class="link" href="#/ex/' + s.memberId + '/' + encodeURIComponent(e.name) + '">지난 기록·그래프</a>' + (e.need ? '' : '<button class="link danger" data-act="delEntry"' + id + '>삭제</button>') + '</div>',
      fix: s.imp ? '' : '<button class="btn sm" data-act="fixEx"' + id + ' aria-label="' + esc(e.name) + ' 고치기">고치기</button>'
    };
  }
  V.entryCard = function (s, e) {
    if (e.need) return needCard(s, e);
    var p = parts(s, e), f = filled(e), id = 'ok:' + e.id;
    if (s.status !== 'live') {
      // 손으로 넣고 아직 다 적지 않은 운동은 펴 둔다. 다 적어도 손 밑에서 저절로 접히지 않는다
      if (s.status === 'draft' && !s.imp && !(e.src === 'ai' && (e.did === true || e.ai)) && !(f.length && f.every(function (x) { return x.done; })) && ui.needOpen[id] === undefined) ui.needOpen[id] = 1;
      return lineCard(s, e, p);
    }
    return '<div class="ex" data-e="' + e.id + '"><div class="ex-h"><div class="ex-t"><span class="ex-n">' + esc(e.name) + '</span><span id="pr-' + e.id + '">' + V.prHtml(s, e) + '</span>' + p.prev + '</div>' + p.fix + '</div>' + p.sets + (e.did === true && !f.length ? '<p class="hint">숫자 없이 “한 운동”으로 나갑니다.</p>' : '') + fbHtml(s, e) + p.note + V.mediaHtml(s, e) + p.links + '</div>';
  };
  // 사진·영상: 찍은 것과 찍기 단추. e 는 운동 하나, 또는 수업 사진(s.pic). only = add 단추만 · shots 찍은 것만
  V.mediaHtml = function (s, e, only) {
    var Md = NG.Media; if (!Md || s.imp) return '';
    var items = only === 'add' ? '' : (e.media || []).map(function (x) {
      var src = Md.local(x.k) || Md.url(x.k), st = x.bad ? '<i class="mst bad">실패</i>' : x.up ? '' : '<i class="mst">' + (x.far ? '다른 폰' : '올리는 중') + '</i>';   // far: 파일로 들어온 수업의 사진. 그것을 찍은 폰에 있다
      var th = x.t === 'v' ? '<video src="' + esc(src) + '#t=0.1" muted playsinline preload="metadata"></video><b class="mv">▶</b>' : '<img src="' + esc(src) + '" alt="" loading="lazy">';
      return '<span class="mth"><button class="mth-b" data-act="mediaView" data-k="' + esc(x.k) + '" data-t="' + x.t + '" aria-label="' + (x.t === 'v' ? '영상 보기' : '사진 보기') + '">' + th + st + '</button><button class="mth-x" data-act="mediaDel" data-k="' + esc(x.k) + '" aria-label="지우기">×</button></span>';
    }).join('');
    return '<div class="ex-media">' + items + (only === 'shots' ? '' :
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="p">사진</button>' +
      '<button class="mbtn" data-act="camOpen" data-e="' + e.id + '" data-kind="v">영상 10초</button>') + '</div>';
  };
  // 수업 사진: 어느 운동인지 정하지 않고 찍은 것(s.pic). 수업 중에는 찍은 것만, 검토 화면에서는 제목을 붙인 한 묶음으로 보인다
  V.picHtml = function (s) {
    var l = (s.pic && s.pic.media) || [], h = l.length ? V.mediaHtml(s, s.pic, 'shots') : '';
    return !h || s.status === 'live' ? h : '<div class="card-h"><h2>수업 사진' + (l.some(function (x) { return x.t === 'v'; }) ? '·영상' : '') + '</h2><span class="count" data-u="개">' + l.length + '</span></div>' + (s.status === 'done' || !(s.entries || []).length ? '' : '<p class="hint">누르면 운동을 고를 수 있습니다.</p>') + h;
  };
  // 카메라 창의 녹음 줄이 말할 것. 녹음하는 수업이 아니면 ''
  V.camSt = function (s) {
    var m = M.member(s.memberId), h;
    if (s.status !== 'live' || !m || !m.consent || !m.consent.rec) return '';
    if (V.halted(s)) { h = haltWhy(); return 'halt:' + (h.tap ? h.go : h.why); }
    return !recOn(s) ? 'off' : muted() ? 'mute' : 'on';
  };
  V.camRec = function (s, st) {
    var on = st === 'on', h = st.indexOf('halt:') ? null : haltWhy();
    if (h) return '<div id="cam-rec" class="cut" role="alert">' + (h.tap ? '<button class="rec-warn tap" data-act="recHeal"><b>녹음이 멈췄습니다</b><span class="rw-go">' + h.go + '</span></button>' : '<p class="rec-warn"><b>녹음이 멈췄습니다</b>' + (h.why ? '<span>' + V.sen(esc(h.why)) + '</span>' : '') + '</p>') + '</div>';
    return '<div id="cam-rec"' + (st ? '' : ' hidden') + '><span class="cam-l"><i class="dot' + (on ? ' rec pulse' : '') + '"></i>' + (on ? '녹음 중' : st === 'mute' ? '소리 없음' : '녹음 꺼짐') + '</span><span id="cam-el">' + U.clock((Date.now() - s.startAt) / 1000) + '</span></div>';
  };
  function shotsHtml(s, e) { return e.media && e.media.length ? V.mediaHtml(s, e, 'shots') : ''; }
  // 검토 화면 운동 목록 위의 머리와 알림.
  // (1) AI가 음성에서 찾았고 아직 맞음/아님을 누르지 않은 운동 (2) 숫자를 골라야 하는 운동 (3) 무게·횟수는 적혀 있는데 완료 표시가 없는 운동. 모두 이대로는 회원 리포트에 바르게 나가지 않는다.
  V.undoneHtml = function (s) {
    if (s.imp) return '';
    var html = '', need = needList(s), nd = need.length, ng = need.filter(function (e) { return !!V.guess(e); }).length;   // 이름을 짐작한 운동은 한꺼번에 넘기지 않는다(app.js 의 A.aiOkAll)
    if (nd) html += '<div class="undone need"><div class="card-h"><h2>확인할 운동 <b>' + nd + '</b>개</h2>' + (ng < nd && nd > 1 ? '<button class="btn sm" data-act="aiOkAll">모두 맞음</button>' : '') + '</div>' + (ng ? '<p class="hint">' + (ng < nd ? '이름을 짐작한 ' + ng + '개는 하나씩 보세요.' : '이름을 보고 하나씩 누르세요.') + '</p>' : '') + '</div>';
    var ask = s.status !== 'draft' ? 0 : (s.entries || []).filter(function (e) { return ['sayDiff', 'againDiff'].some(function (f) { return has(L, f) && !!tryFn(function () { return L[f](e); }, null); }); }).length;
    if (ask) html += '<p class="undone warn-t">숫자를 고를 운동 ' + ask + '개</p>';
    // 같은 이름의 운동이 이미 들어 있거나 확인을 기다리는 줄은 세지 않는다(완료로 바꾸면 회원에게 두 번 나간다. app.js 의 A.allDone 도 바꾸지 않는다)
    var n = (s.entries || []).filter(function (e) { return !e.need && !performed(e) && filled(e).length && !s.entries.some(function (x) { return x !== e && U.norm(x.name) === U.norm(e.name) && (x.need || performed(x)); }); }).length;
    if (n) html += '<div class="undone"><span>완료 표시가 없는 운동 ' + n + '개는 회원에게 나가지 않습니다.</span><button class="btn wide" data-act="allDone">적힌 무게·횟수대로 모두 완료</button></div>';
    // 일부 세트만 완료한 운동. 수업 중에 그 세트를 하지 않은 것일 수도 있어 따로 묻는다
    var part = (s.entries || []).filter(function (e) { return !e.need && filled(e).some(function (x) { return x.done; }) && filled(e).some(function (x) { return !x.done; }); });
    if (part.length) html += '<div class="undone"><span>일부만 완료: ' + part.map(function (e) { return esc(e.name) + ' ' + filled(e).filter(function (x) { return x.done; }).length + '/' + filled(e).length + '세트'; }).join(', ') + '. 완료한 세트만 나갑니다.</span><button class="btn wide" data-act="allDone" data-v="part">적힌 세트 모두 완료</button></div>';
    return html;
  };
  V.entriesHtml = function (s) {
    if (!s.entries || !s.entries.length) {
      var m = M.member(s.memberId);
      return '<p class="empty">' + (s.status === 'live' ? (m && m.consent && m.consent.rec ? '녹음한 운동은 수업 뒤에 저절로 들어옵니다.' : '아직 운동이 없습니다. <span class="nw">“운동 추가”로 넣으세요.</span>')
        : s.imp ? '기록된 운동이 없습니다.' : /^(run|wait)$/.test(s.aiState) ? 'AI가 찾는 중입니다.' : '아직 운동이 없습니다.') + '</p>';
    }
    return s.entries.map(function (e) { return V.entryCard(s, e); }).join('');
  };

  // 지난번에 세운 계획(참고). 일지에 저절로 들어가지 않는다. 수업 화면에 접어 두고, 검토 화면에서는 받아쓴 글도 말로 정리한 글도 없어 손으로 적는 일지에만 보인다
  V.planRefHtml = function (s, open) {
    if (s.imp || !(s.status === 'live' || (s.status === 'draft' && !(s.recap && s.recap.t) && !tryFn(function () { return M.transcript(s).trim(); }, '')))) return '';
    var np = tryFn(function () { return M.planFor(s); }, null), have = {}; if (!np) return '';
    (s.entries || []).forEach(function (e) { have[U.norm(e.name)] = 1; });
    return '<details class="plan-ref"' + (open ? ' open' : '') + '><summary>지난번에 세운 계획 보기' + (np.items.length ? ' (' + np.items.length + '개)' : '') + '</summary>' +
      (np.focus ? '<p class="focus">초점: ' + esc(np.focus) + '</p>' : '') + (np.items.length ? '<p class="hint">' + V.dayW(s) + ' 한 운동이면 “넣기”를 누르세요.</p>' : '') +
      '<div class="rows">' + np.items.map(function (it) {
        return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(it.name) + '</span><span class="row-s">' + esc(L.planItemText(it)) + '</span></span>' +
          (have[U.norm(it.name)] ? '<span class="row-r ok">넣음</span>' : '<button class="btn sm" data-act="planPut" data-n="' + esc(it.name) + '" aria-label="' + esc(it.name) + ' 넣기">넣기</button>') + '</div>';
      }).join('') + '</div></details>';
  };

  // ---------- 수업 진행 ----------
  // 폰을 바닥이나 벤치에 두고 1~2미터 떨어져 보는 화면이다. 첫 화면은 시계 → “녹음 중” → 소리 → 화면 어둡게.
  // 그 아래는 다가가서 보고 누르는 것. 녹음 끊김 알림이 “녹음 중” 표시를 확인하라고 하므로 그 말을 그대로 둔다.
  var PEN = svg('<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>');
  var REC_WARN = {
    dead: '소리가 들어오지 않습니다. 송신기 전원, 음소거, 수신기를 확인하세요.',
    nospeech: '2분 넘게 말소리가 잡히지 않습니다.',
    clip: '소리가 너무 커서 깨집니다. 마이크를 조금 떼세요.'
  };
  function recOn(s) { return rc('isOn', false) === true && ui.recSid === s.id; }
  function pendOf(s) { return NG.pendingOf ? tryFn(function () { return NG.pendingOf(s.id); }, 0) : 0; }
  function storeBad() { return tryFn(function () { return NG.storeBad() === true; }, false); }
  // 켜 둔 녹음이 멈춰 있는가(스스로 끈 것은 아니다). 이때는 화면 전체가 주황이 된다(app.js 의 haltShow)
  V.halted = function (s) {
    var m = s && M.member(s.memberId);
    return !!(m && m.consent && m.consent.rec && recOn(s) && (rc('needTap', false) === true || (ui.recWarn && ui.recWarn.kind === 'needtap') || cutText()));
  };
  // 화면이 이미 크게 “녹음이 멈췄습니다”라고 하므로 까닭만 적는다(recnative.js 의 CUT 에서 그 말을 뺀 것)
  var HALT_WHY = {
    call: '통화 중입니다. 통화가 끝나면 이어집니다.',
    busy: '다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫아 주세요.',
    route: '마이크가 빠졌습니다. 마이크 연결을 확인하세요.',
    perm: '이 앱의 마이크가 꺼져 있습니다. 폰 설정에서 켜 주세요.',
    sw: '폰 전체의 마이크가 꺼져 있습니다. 화면 맨 위를 쓸어내려 마이크를 켜 주세요.',
    bat: '배터리 제한 때문입니다. “제한 없음”으로 바꿔 주세요.',
    disk: '폰의 저장 공간이 모자랍니다. 사진이나 동영상을 지우고 휴지통(최근 삭제된 항목)까지 비우면 저절로 이어집니다.',
    err: ''
  };
  // 통화 중처럼 사람이 할 일이 없으면 단추 없이 까닭만 보인다. 아이폰은 손으로 누른 그 순간에만 마이크를 다시 열 수 있다
  function haltWhy() {
    var cut = cutText(), c = cut ? nat().cutCode() : '';
    return { why: HALT_WHY[c] == null ? cut : HALT_WHY[c], tap: !cut || rc('needTap', false) === true, go: inL(['perm', 'bat'], c) ? '눌러서 <span class="nb">폰 설정 열기</span>' : '눌러서 이어가기' };
  }
  function haltHtml() {
    var h = haltWhy(), why = h.why, tap = h.tap;
    return '<div class="rec on halt"><p class="rec-badge halt fit" role="alert">녹음이 <br>멈췄습니다</p>' + (why ? '<p class="halt-s' + (tap ? '' : ' alone') + '"><span class="nb">' + esc(why).split('. ').join('.</span> <span class="nb">') + '</span></p>' : '') +
      (tap ? '<button class="rec-warn tap" data-act="recHeal">' + IC.mic + '<span class="rw-go">' + h.go + '</span></button>' : '') +
      (nat() ? '' : '<p class="rec-note">화면을 끄면 녹음이 끊길 수 있습니다.</p>') + '</div>';
  }
  // 녹음은 이어지고 있지만 알아야 할 것들, 급한 차례로. now: 지금 손봐야 한다 · go: 누르면 하는 일
  function warnList(s, on, gap, pend) {
    var l = [], w = ui.recWarn, kind = on && w ? w.kind : '', n = nat(), off = on && tryFn(function () { return NG.micOff(); }, false);
    var lost = on ? (s.sttLost || 0) + (s.sttBad || 0) : 0, cap = has(NG.AI, 'left') && tryFn(function () { return NG.AI.left('stt'); }, 1) <= 0, ht = holeText(s, '').replace(/[는은]$/, '');
    function add(now, t, attr, go, id) { l.push({ now: now, t: t, attr: attr, go: go, id: id }); }
    if (kind === 'dead') add(1, w.msg || REC_WARN.dead, 'data-act="recHeal"', '눌러서 마이크 다시 잡기');
    else if (on && rc('silent', false)) add(1, '3분 넘게 소리가 없습니다. 마이크 전원과 음소거를 확인하세요.');
    if (off) add(1, '폰 마이크로 녹음하고 있습니다. 수신기를 확인하세요.', n ? '' : 'data-act="recHeal"', '눌러서 고른 마이크 다시 찾기');   // 설치형 앱은 수신기를 꽂으면 폰이 저절로 옮겨 간다
    if (on && n && n.limited()) add(1, '화면을 끄면 녹음이 멈춥니다.', 'data-act="natSet" data-v="bat"', '눌러서 배터리를 <span class="nb">“제한 없음”으로</span> 바꾸기');
    if (on && s.sttEmpty && s.sttEmpty === s.sttOk) add(1, '알아들은 말이 아직 없습니다. 마이크를 확인하세요.');
    if (kind === 'clip' || kind === 'nospeech') add(1, w.msg || REC_WARN[kind]);
    if (on && !n && ui.noWake) add(0, '화면이 저절로 꺼질 수 있습니다. 폰 설정에서 자동 잠금 시간을 늘려 주세요.', '', '', 'wake-hint');
    if (on && !kind && !off && L.quietVoice((s.snd || []).slice(-1)[0])) add(0, '말소리가 작게 들어옵니다. 마이크를 더 가까이 두세요.');
    if (cap) add(0, '오늘 받아쓰기 횟수를 다 썼습니다. 녹음은 보관했다가 내일 받아씁니다.');
    if (gap > 5000) add(0, '녹음 공백 ' + mmss(gap) + (ht ? ' · ' + ht : ''));
    if (lost) add(0, '받아쓰지 못한 구간 ' + lost + '개');
    if (S.sttErr && pend && !cap) add(0, '받아쓰기 대기 중' + (storeBad() ? '' : ' · 녹음은 폰에 보관합니다.'));
    return l;
  }
  // big 은 꽉 찬 주황 면, 아니면 주황 글 한 줄. 무슨 일인지(첫 문장)가 굵다
  function warnHtml(x, big) {
    var i = x.t.indexOf('. ') + 1, c = 'rec-warn soft' + (x.attr ? ' tap' : '') + (big ? ' big' : '');
    var t = '<span class="rw-t"><b>' + esc(i ? x.t.slice(0, i) : x.t) + '</b>' + (i ? ' ' + esc(x.t.slice(i + 1)) : '') + '</span>';
    return x.attr ? '<button class="' + c + '" ' + x.attr + ' role="alert">' + t + ' <span class="rw-go">' + x.go + '</span></button>'
      : '<p class="' + c + '" role="alert"' + (x.id ? ' id="' + x.id + '"' : '') + '>' + t + '</p>';
  }
  // 지금 들어오는 소리의 상태. 말소리 · 조용함은 파형으로 보이므로 화면 읽기에만 들리고, 손볼 것만 글로 보인다(같은 경고가 떠 있으면 그것도 숨긴다). key 가 바뀔 때만 다시 그린다.
  function levelLine() {
    var li = rc('levelInfo', null), lv = rc('level', null), t0 = rc('startedAt', 0), w = ui.recWarn ? ui.recWarn.kind + '-' : '';
    if (!li || typeof li !== 'object') return { key: '', cls: '', html: '' };
    if (lv == null) {
      // 녹음을 막 켠 몇 초는 소리 크기가 아직 안 나오는 것이 정상이다
      if (!t0 || Date.now() - t0 < 5000) return { key: 'start', cls: '', html: '' };
      return nat() ? { key: 'wait', cls: '', html: '소리 크기를 확인하는 중입니다.' } : { key: 'nometer', cls: '', html: '막대가 멈췄습니다. 화면을 한 번 누르세요.' };
    }
    if (li.clip) return { key: w + 'clip', cls: ' clip', html: '소리가 깨지고 있습니다' };
    if (li.dead) return { key: w + 'dead', cls: '', html: '소리가 들어오지 않습니다' };
    if (li.speech) return { key: 'speech', cls: '', html: '말소리가 들어오고 있습니다' };
    return { key: 'quiet', cls: '', html: '조용합니다' };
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
  // 지난 10초의 소리를 선 마흔 개로 세운다. 오른쪽 끝이 지금이다(app.js 의 waveTick 이 0.25초마다 한 칸씩 민다). #rec-lv 의 폭(%)은 지금 크기다
  V.WAVE = 40;
  V.waveCss = function (v) { return 'scaleY(' + (.06 + .94 * (v || 0)).toFixed(2) + ')'; };
  function waveHtml(cls) {
    var w = ui.wave || [], h = '', i;
    for (i = V.WAVE; i > 0; i--) h += '<b style="transform:' + V.waveCss(w[w.length - i]) + '"></b>';
    return '<span class="wave' + cls + '" title="들어오는 소리 크기"><i id="rec-lv"></i>' + h + '</span>';
  }
  // 방금 받아쓴 말: 글의 끝 세 줄쯤을, 낱말 가운데서 자르지 않고. 누르면 받아쓴 글 전체가 열린다.
  function tail(t, n) { var c = t.slice(-n), i = c.indexOf(' '); return t.length <= n ? t : '…' + (i >= 0 && i < 12 ? c.slice(i + 1) : c); }
  function lastTx(s) {
    var lt = ui.lastTx && ui.lastTx.sid === s.id ? ui.lastTx : null, l = txSegs(s), x = lt || l[l.length - 1] || {};
    return { lt: !!lt, n: l.length, eng: x.eng, t: str(x.t).trim().replace(/(^|\s)[A-Z]:\s+/g, '$1') };   // 여기서는 말한 사람 표시(A: B:)를 뺀다. 전체 보기에는 그대로 나온다
  }
  function lastTxHtml(s, on, pend) {
    var x = lastTx(s), sg = rc('segment', null), any = !!(x.t || x.n), h = '<span class="lt-h' + (any ? ' nx' : '') + '"><b>방금 받아쓴 말</b> <small id="rec-last">' + (s.sttAt ? mmss(Date.now() - s.sttAt) + ' 전' : '') + '</small></span>';
    if (any) return '<button class="lasttx" data-act="txSheet">' + h + '<span class="lt-t">' + (x.t ? esc(tail(x.t, 46)) : '알아들은 말이 없었습니다.') + '</span></button>';
    return !on ? '' : '<div class="lasttx none">' + h + '<p class="lt-t">' + (x.lt ? '알아들은 말이 없었습니다.' : pend ? '받아쓰는 중입니다.' : !s.sttOk && sg && sg.n === 1 ? '30초 뒤에 나옵니다.' : '아직 없습니다.') + '</p></div>';
  }
  // 수업 중간 정리(mid.js)가 지금까지 알아들은 운동. 빠진 것이 있으면 수업 중에 이름을 한 번 더 말할 수 있게 보여 준다. 일지에 넣을지는 수업 뒤에 정한다
  function midHtml(s) {
    var l = NG.Mid ? tryFn(function () { return NG.Mid.line(s); }, null) : null, n = l ? l.n.length : 0; if (!l) return '';
    function names(a) { return '<p class="mid-n">' + a.map(function (x, i) { return '<span class="nb">' + esc(x.n) + (x.sure ? '' : '<i>?</i>') + (i < a.length - 1 ? ',' : '') + '</span>'; }).join(' ') + '</p>'; }
    return (n ? '<div class="rec-mid"><p class="k">지금까지 알아들은 운동 ' + n + '개</p>' + names(l.n.slice(-3)) + (n > 3 ? '<div class="folds">' + fold('mid', '앞서 한 운동 ' + (n - 3) + '개', '', names(l.n.slice(0, -3))) + '</div>' : '') + '</div>' : '') +
      (l.ask ? '<p class="rec-err">방금 한 운동의 이름을 알아듣지 못했습니다. 한 번 더 말해 주세요.</p>' : '');
  }
  // 녹음이 비어 있던 때: “10:05부터 10:40까지는”. 적어 둔 때가 없으면(옛 수업, 잠깐씩 빈 것) none
  function holeText(s, none) {
    var l = (Array.isArray(s.holes) ? s.holes : []).filter(function (x) { return x && x[1] > x[0]; });
    return !l.length ? none : l.slice(0, 5).map(function (x) { return U.hm(x[0]) + '부터 ' + U.hm(x[1]) + '까지'; }).join(', ') + (l.length > 5 ? ' 외 ' + (l.length - 5) + '번은' : '는');
  }
  // 검토 화면 맨 위: 녹음이 2분 넘게 비었으면, 일지에 빠진 운동이 있을 수 있다고 말한다(받아쓴 글이 조금이라도 있으면 AI 정리는 여느 때처럼 끝난 것으로 보인다)
  // 가운뎃점으로 잇는 몇 마디. 마디마다 안 갈라지고, 다음 줄로 넘어간 마디 앞의 점은 보이지 않는다
  function dots(l) { return '<span class="dots"><span>' + l.map(function (x, i) { return '<span class="nm">' + (i ? '<i> · </i>' : '') + esc(x) + '</span>'; }).join('') + '</span></span>'; }
  function holeCard(s) {
    if (s.imp || !(s.gapMs > 120000) || (s.recap && s.recap.t)) return '';
    return '<section class="card warn-card" id="hole-card"><h2>녹음이 ' + Math.round(s.gapMs / 60000) + '분 비어 있습니다</h2><p>' + (holeText(s, '').replace(/[는은]$/, '') || '그 시간에') + ' 한 운동은 적히지 않았습니다.</p><button class="btn wide" data-act="recap">' + IC.mic + '<span>말로 정리하기</span></button></section>';
  }
  // 녹음 칸: 크게 보이는 것(.rec) 아래에 주의사항과 접는 줄들(.rec-more). 꽉 찬 주황 면은 가장 급한 것 하나, 그다음은 글 한 줄, 나머지는 접는다.
  // 주의사항은 마이크 줄보다 먼저다: 주소 줄이 있는 사파리의 낮은 첫 화면에도 보이게
  V.recBar = function (s) {
    var m = M.member(s.memberId) || {}, on = recOn(s), halt = V.halted(s), pend = pendOf(s), sign = '#/consent/' + (m.id || ''), n = nat(), care = m.caution ? '<div class="caution-card"><h2>주의사항</h2><p>' + V.sen(esc(m.caution)) + '</p></div>' : '';
    if (!m.consent || !m.consent.rec) {
      return '<div class="rec off"><p class="rec-l">녹음 안 함</p><div class="rec-dim"><p class="rec-note">' + (m.consent ? '회원이 녹음에 동의하지 않았습니다.' : '녹음 동의를 아직 받지 않았습니다.') + '</p><a class="btn" href="' + sign + '">동의 받기</a></div></div>' + care;
    }
    var ws = warnList(s, on, (on ? Number(rc('gapMs', 0)) || 0 : 0) + (Number(s.gapMs) || 0), pend), h, mic, x, bar = on ? al('barLine') : '', err = rc('error', ''), sg = on ? rc('segment', null) : null, eng = engName(lastTx(s).eng);
    var kv = '<dl class="kv"><div><dt>받아쓴 구간</dt><dd>' + (s.sttOk || 0) + '개' + (pend ? ' · 대기 ' + pend : '') + '</dd></div><div><dt>받아쓴 글</dt><dd>' + tryFn(function () { return M.transcript(s).length; }, 0).toLocaleString() + '자' + (eng ? ' · ' + esc(eng) : '') + '</dd></div>' +
      (on ? '<div><dt>다음 받아쓰기</dt><dd id="rec-next">' + (sg ? mmss(sg.at + sg.len - Date.now()) : '-') + '</dd></div>' : '') + '</dl>' + (S.sttErr && pend ? '<p class="rec-note">받아쓰기 대기 중: ' + esc(S.sttErr) + '</p>' : '');
    function next(big) { return ws.length && (!big || ws[0].now) ? warnHtml(ws.shift(), big) : ''; }
    if (on) {
      var ll = levelLine(), info = rc('inputInfo', null), miss = rc('fellBack', false) || rc('missed', false), mute;
      mute = ws.length && ws[0].now && muted();
      h = halt ? haltHtml() : '<div class="rec on rec-live"><div class="rec-top"><span class="rec-badge' + (mute ? ' mute' : '') + '"><i class="dot' + (mute ? '' : ' rec pulse') + '"></i>' + (mute ? '소리 없음' : '녹음 중') + '</span><span class="rec-lvl" id="rec-lvl" data-k="' + ll.key + '">' + ll.html + '</span></div>' +
        next(true) + waveHtml(ll.cls) +
        (!n ? '<div class="rec-dim"><p class="rec-note">화면을 끄면 녹음이 끊길 수 있습니다.</p><button class="btn" data-act="dimOn">' + IC.moon + '<span>화면 어둡게</span></button></div>' : n.limited() ? '' : '<p class="rec-note">화면을 꺼도 녹음이 이어집니다.</p>') +
        next() + (n || ui.noWake ? '' : '<p id="wake-hint" hidden></p>') + '</div>';
      mic = esc(rc('label', '') || (info && info.label) || '기본 마이크') + (miss ? ' <b class="warn-t">고른 마이크 아님</b>' : '');
      x = '<div class="btn-row eq"><button class="btn" data-act="micSheet">마이크 바꾸기</button><button class="btn" data-act="recToggle" data-v="off">녹음 끄기</button></div>' + kv;
    } else {
      h = '<div class="rec off' + (s.rec && err ? ' dead' : '') + '"><p class="rec-l">' + (s.rec && err ? '녹음이 꺼졌습니다' : '녹음 꺼짐') + '</p><p class="rec-note">지금은 수업이 녹음되지 않습니다.</p>' + next() +
        '<button class="btn primary big wide" data-act="recToggle" data-v="on">' + IC.mic + '<span>녹음 켜기</span></button>' + (err ? '<p class="rec-err">' + esc(err) + '</p>' : '') + '</div>';
      mic = S.set.micId || S.set.micLabel ? esc(S.set.micLabel || '고른 마이크') : '자동';
      x = '<button class="btn wide" data-act="micSheet">마이크 고르기·시험</button>' + (s.sttOk || pend ? kv : '');
    }
    if (sttGain(m)) x += '<p class="rec-note">예전 동의 문구라 기존 받아쓰기로 기록' + (on ? ' 중입니다.' : '합니다.') + ' <a class="link" href="' + sign + '">동의 받기</a></p>';
    if (!/class="link"/.test(bar)) { x += bar; bar = ''; }   // 알림이 켜져 있다는 말은 접어 두고, 켜거나 고칠 것이 있을 때만 밖에 둔다
    return (storeBad() ? '<p class="rec-warn soft" role="alert" id="rec-store"><b>폰에 저장하지 못하고 있습니다. 앱을 닫지 마세요.</b></p>' : '') + h + care +
      '<div class="rec-more"><div class="folds">' + (ws.length ? fold('rec-ws', '확인할 것 ' + ws.length + '개', '', ws.map(function (w) { return warnHtml(w); }).join('')) : '') + fold('rec-mic', '마이크', mic, x) + '</div>' + bar + '</div>';
  };
  // 받아쓴 말과 알아들은 운동. 녹음 칸과 함께 다시 그린다(app.js 의 onRecState)
  V.heardHtml = function (s) {
    var m = M.member(s.memberId) || {};
    return m.consent && m.consent.rec ? lastTxHtml(s, recOn(s), pendOf(s)) + midHtml(s) : '';
  };
  V.memosHtml = function (s) {
    if (!s.memos || !s.memos.length) return '';
    return '<ul class="memos">' + s.memos.map(function (mm, i) { return '<li><span class="memo-t">' + U.hm(mm.at) + '</span><span class="memo-x">' + esc(mm.text) + '</span><button class="link danger" data-act="delMemo" data-i="' + i + '">삭제</button></li>'; }).join('') + '</ul>';
  };
  V.lesson = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)' }, total = (s.planMin || 50) + (s.extraMin || 0), c = M.lessonNo(s);
    var feel = [['good', '좋음'], ['ok', '보통'], ['tired', '피곤']];
    var html = '<header class="top top-sub"><a class="icon-btn" href="#/" aria-label="오늘 화면으로">' + IC.back + '</a><div class="top-title"><span class="tt-main">' + esc(m.name) + badge(m) + '</span><span class="tt-sub">' + (c.no ? c.no + '회차' + (c.tot ? ' / ' + c.tot + '회' : '') : '횟수 미등록') + '</span></div><button class="btn ghost sm" data-act="lessonMenu">더보기</button></header>';
    html += '<main class="page lesson"><div class="lesson-top">';
    html += '<section class="card timer-card" id="timer-card"><p class="timer-top"><span>지난 시간</span><span>' + total + '분 수업</span></p><div class="timer fit" id="tm-el">00:00</div><div class="bar"><i id="tm-bar"></i></div>' +
      '<p class="timer-meta"><span class="timer-left"><span id="tm-left-k">남은</span> <b id="tm-left">' + total + ':00</b></span><span class="timer-end"><b>' + U.hm(M.plannedEnd(s)) + '</b>에 끝</span></p>' +
      (s.autoEnd === false ? '<p class="hint warn-t">자동 종료 꺼짐 · 직접 종료하세요</p>' : '') + '</section>';
    html += '<section class="card rec-card" id="recbar">' + V.recBar(s) + '</section></div>';
    html += '<section class="quick"><button class="btn" data-act="voice">' + IC.mic + '<span>말로 기록</span></button><button class="btn" data-act="memo">' + PEN + '<span>메모 남기기</span></button><div id="memos">' + V.memosHtml(s) + '</div><div id="shots">' + V.picHtml(s) + '</div></section>';
    html += '<section class="card heard" id="heard">' + V.heardHtml(s) + '</section>';
    html += '<section class="card"><div class="card-h"><h2>오늘 운동</h2><span class="count" id="ex-count">' + ((s.entries || []).length || '') + '</span></div>' +
      '<div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total" hidden></p><button class="btn wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button><div id="plan-ref">' + V.planRefHtml(s) + '</div></section>';
    html += '<section class="card"><h2>컨디션</h2><div class="seg three">' + feel.map(function (f) { return '<button class="chip' + (s.feel === f[0] ? ' on' : '') + '" data-act="feel" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (m.consent && m.consent.health
        ? '<label class="fld"><span>통증·특이사항</span><input type="text" data-inp="sfield" data-s="' + esc(s.id) + '" data-f="pain" value="' + esc(s.pain || '') + '" placeholder="예: 오른쪽 어깨 뻐근함"></label>'
        : '<p class="hint">통증·특이사항은 건강 기록에 동의해야 적을 수 있습니다.' + (m.id ? ' <a class="link" href="#/consent/' + m.id + '">동의 받기</a>' : '') + '</p>') + '</section>';
    html += '</main><footer class="foot two"><button class="btn big" id="cam-b" data-act="camOpen">' + IC.cam + '<span class="nw">사진·영상 <b id="cam-n">' + (NG.Media.countSession(s) || '') + '</b></span></button><button class="btn big" data-act="endLesson">수업 종료</button></footer>';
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
  // 지금 상태 하나: 큰 글 · 그 아래 작은 글. 정리하는 동안에는 이 화면을 떠나도 되는지를 가장 또렷하게 말한다
  function aiStateHtml(s) {
    if (noCs(s)) return '<div class="ai-st fail"><span>동의 전이라 AI로 정리하지 않습니다. 동의를 받으면 AI가 정리합니다.</span><a class="btn" href="#/consent/' + esc(encodeURIComponent(s.memberId || '')) + '">동의 받기</a></div>';
    var st = s.aiState, pend = NG.pendingOf ? tryFn(function () { return NG.pendingOf(s.id); }, 0) : 0;
    var done = s.status === 'done', a2 = s.ai2 || null;
    // 아직 글로 바뀌지 않은 구간. 트레이너가 이미 확인하거나 고쳤으면 저절로 정리하지 않으므로 그렇게 적는다
    var left = '아직 글로 바뀌지 않은 녹음 ' + pend + '구간이 있습니다. ' + (S.sttErr ? esc(S.sttErr) + ' ' : ''), more = st === 'empty' || (NG.lateAuto && tryFn(function () { return NG.lateAuto(s); }, false));
    if (done && (s.txLate || pend)) {
      return '<div class="ai-st' + (s.txLate ? ' fail' : '') + '"><span>' + (s.txLate ? '확정한 뒤에 받아쓴 글이 더 도착했습니다.<small>일지에는 아직 없습니다.</small>' : left + '바뀌면 알려 드립니다.') +
        (s.txLate && pend ? '<small>' + left + '</small>' : '') + '</span>' + (s.txLate ? '<button class="btn primary" data-act="reopen">일지 다시 고치기</button>' : '') + '</div>';
    }
    var late = !done && pend ? '<small class="warn-t">' + left + (more ? '바뀌면 이어서 정리합니다.' : '바뀌면 “다시 정리”로 넣을 수 있습니다.') + '</small>' : !done && lateTx(s) ? '<small class="warn-t">받아쓴 글이 더 도착했습니다. “다시 정리”를 누르세요.</small>' : '';
    var held = !nat() && rc('held', false) === true;   // 정리가 끝날 때까지 마이크를 열어 두고 있다(app.js 의 holdMs)
    var stay = '<b class="ai-stay">' + (!held && ui.jobOn[s.id] ? '앱을 나가도 됩니다. 다시 열면 보입니다.' : nat() ? '끝날 때까지 이 화면을 열어 두세요.' : held ? '화면을 끄거나 다른 앱을 써도 됩니다. 마이크는 켜져 있지만 소리는 담지 않습니다.' : '이 화면을 켜 두세요.') + '</b>';   // 설치형 앱에서도 이 일은 화면이 한다(그동안 화면이 저절로 꺼지지 않게 해 둔다)
    var again = function (label, strong) { return done ? '' : '<button class="btn' + (strong ? ' primary' : ' sm') + '" data-act="reorganize">' + label + '</button>'; };
    var run = function (t, sub, btn, why) { return '<div class="ai-st run"><i class="spin"></i><span><b class="ai-t">' + t + '</b> ' + (sub ? '<small>' + sub + '</small> ' : '') + (why ? '<small>이유: ' + esc(why) + '</small> ' : '') + stay + '</span>' + (btn || '') + '</div>'; };
    if (st === 'wait') {
      if (!pend && s.aiTry) return run(s.aiBusy ? 'AI 서버가 붐벼 정리를 마치지 못했습니다.' : '인터넷 연결이 끊겨 AI 정리를 마치지 못했습니다.', s.aiBusy ? '잠시 뒤 자동으로 다시 시도합니다.' : '연결되면 자동으로 다시 시도합니다.', again('지금 다시 시도'), s.aiBusy ? s.aiErr : '');
      return run('받아쓰기를 마무리하는 중' + (pend ? ' · 남은 ' + pend + '구간' : ''), '끝나면 바로 AI 정리를 시작합니다.' + (nat() ? ' 남은 구간이 많으면 몇 분 걸립니다.' : ' 길면 1분쯤 걸립니다.'));
    }
    if (st === 'run') return run('AI가 일지를 정리하는 중입니다', '보통 30초~2분');
    if (st === 'ok') {
      // 모델 이름은 샘플 회원(시험해 보는 일지)과 기존 모델이 정리한 일지에서만 여기에 보인다. 여느 일지에서는 받아쓴 글 칸에 적는다
      var md = a2 ? aiModel(a2) : '', smp = (M.member(s.memberId) || {}).sample;
      // 2.2.0 까지는 새 모델이 답하지 못하면 기존 모델이 대신 정리했다. 그 초안에는 하지 않은 운동이 들어 있을 수 있어 까닭과 함께 다시 정리하기를 권한다
      var fell = !done && a2 && a2.mode === 'legacy' ? str(a2.fell) : '', td = fell ? aiTodo(fell, '다시 정리') : '';
      if (fell) fell = '<small class="warn-t">새 AI 모델이 답하지 못해 기존 모델로 정리했습니다. 하지 않은 운동이 들어 있을 수 있습니다. ' + (td || '“다시 정리”를 누르면 새 모델이 다시 정리합니다.') + '</small><small>이유: ' + esc(fell) + '</small>';
      return '<div class="ai-st ok"><span>AI 정리 완료 ' + (s.aiAt ? U.hm(s.aiAt) : '') + (md && (smp || a2.mode === 'legacy') ? '<small>' + esc(md) + '</small>' : '') + fell + late + '</span>' + again('다시 정리', !!late || (!!fell && !td)) + '</div>';
    }
    if (st === 'fail') {
      var why = str(s.aiErr), todo = aiTodo(why, '다시 시도');
      if (!todo && /연결이 끊겼습니다|연결하지 못했습니다|답하지 않습니다/.test(why)) todo = '인터넷이 되는 곳에서 이 화면을 켜 둔 채 “다시 시도”를 눌러 주세요.';
      return '<div class="ai-st fail"><span><b class="ai-t">AI 정리 실패</b>' + (why ? '<span class="ai-why"><i>: </i>' + esc(why) + '</span>' : '') + (todo ? '<small class="warn-t">' + todo + '</small>' : '') + '<small>' + (a2 ? '앞서 AI가 정리한 내용은 그대로 두었습니다.' : '손으로 넣은 기록만으로 초안을 채웠습니다.') + '</small>' + late + '</span>' + again('다시 시도', true) + '</div>';
    }
    if (st === 'sample') return '<div class="ai-st ok"><span>샘플 일지입니다.</span>' + again('AI로 정리') + '</div>';
    if (st === 'empty') return '<div class="ai-st fail"><span><b class="ai-t">받아쓴 내용이 없어 정리하지 못했습니다.</b>' + late + '</span>' + again('다시 정리', !!late) + '</div>';
    return '<div class="ai-st"><span>손으로 적은 일지입니다.' + late + '</span>' + again('AI로 정리') + '</div>';
  }
  function aiModel(a2) { return a2.mode === 'legacy' ? '기존 모델' + (a2.model ? ' · ' + modelName(a2.model) : '') : modelName(a2.model); }
  // 음성에서 찾은 것 가운데 AI가 확신하지 못한 운동(may)과 오늘 한 운동이 아닌 것으로 본 이름(not: 다음에 하겠다는 말·스치듯 나온 이름). i = s.ai2.suspects 안의 자리
  function susOf(s) {
    var o = { may: [], not: [], unc: [] }; if (s.status === 'done') return o;   // 확정한 일지에서는 묻지 않는다
    o.unc = (Array.isArray(s.uncertain) ? s.uncertain : []).map(str).filter(Boolean);
    (Array.isArray((s.ai2 || {}).suspects) ? s.ai2.suspects : []).forEach(function (x, i) { if (x && typeof x === 'object' && x.name) o[/^(다음에 하겠다고|이름만 나온)/.test(str(x.why)) ? 'not' : 'may'].push({ x: x, i: i }); });
    return o;
  }
  // AI 정리 칸을 운동 위에 둘 때: 아직 정리하지 못했거나 다시 정리해야 할 때. 잘 끝났으면 운동이 먼저다
  function aiFirst(s) {
    var st = s.aiState, pend = NG.pendingOf ? tryFn(function () { return NG.pendingOf(s.id); }, 0) : 0;
    if (noCs(s)) return true;
    if (s.status === 'done') return !!(s.txLate || pend);
    return ['run', 'wait', 'fail', 'empty'].indexOf(st) >= 0 || !!pend || lateTx(s) || !!(st === 'ok' && s.ai2 && s.ai2.mode === 'legacy' && s.ai2.fell);
  }
  // “AI 정리” 칸의 안쪽 전체(#ai-card). 상태가 먼저일 때(aiFirst)는 상태 → 항목 → 말로 정리하기, 여느 때는 항목 → 말로 정리하기 → 상태
  V.aiCardHtml = function (s) {
    if (s.imp) return '';
    var state = '<div id="ai-st">' + aiStateHtml(s) + '</div>';
    if (noCs(s) && !s.ai2 && !s.recap && !needList(s).length) return state;   // 동의 전: 까닭과 동의 받기만
    var st = s.aiState, a2 = s.ai2 || {}, done = s.status === 'done', busy = !done && (st === 'run' || st === 'wait'), l = susOf(s), first = aiFirst(s);
    var rcp = s.recap && str(s.recap.t).trim(), bad = st === 'ok' && (a2.q === 'partial' || a2.q === 'unusable'), html = '', note = '';
    var item = function (o) {
      var x = o.x, sets = tryFn(function () { return L.setsSummary({ unit: x.unit, sets: x.sets || [] }, false); }, ''), twin = V.twinHint(s, x), q = str(x.q).trim(), id = ' data-i="' + o.i + '">';
      return '<div class="sus"><p class="sus-n">' + esc(x.name) + '</p>' +
        (sets ? '<p class="need-sum">' + nums(sets) + (x.seg < 0 ? '' : missHtml({ unit: x.unit, sets: x.sets, ai: { miss: x.miss } })) + '</p>' : '') + (x.why ? '<p class="sus-w"><i class="dot warn"></i><span class="tag">' + esc(x.why) + '</span></p>' : '') + (twin ? '<p class="need-dup">' + esc(twin) + '</p>' : '') +
        (q ? '<p class="ev' + (x.seg < 0 ? ' no' : '') + '">' + (x.seg < 0 ? '<b>받아쓴 글에 없는 문장:</b> ' : '') + '<span class="q">“' + esc(q) + '”</span></p>' : '') +
        '<div class="sus-b"><button class="btn" data-act="susAdd"' + id + V.dayW(s) + ' 한 운동에 추가</button><button class="btn" data-act="susFix"' + id + '고쳐서 추가</button><button class="btn" data-act="susDrop"' + id + '지우기</button></div></div>';
    };
    if (!busy && l.may.length + l.unc.length) {
      html += '<div class="uncertain"><div class="card-h"><h2>확인이 필요한 항목' + (l.may.length ? ' <b>' + l.may.length + '</b>개' : '') + '</h2></div>' + (l.may.length ? '<p class="hint">한 운동이면 추가하세요. 추가하지 않으면 회원에게 나가지 않습니다.</p>' + l.may.map(item).join('') : '') +
        (l.unc.length ? '<ul>' + l.unc.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }
    if (!busy && l.not.length) html += '<details class="sus-not" data-ned="sus:' + s.id + '"' + (ui.needOpen['sus:' + s.id] ? ' open' : '') + '><summary>' + V.dayW(s) + ' 한 운동이 아닌 것으로 본 이름 ' + l.not.length + '개</summary>' + l.not.map(item).join('') + '</details>';
    var btn = function (main) { return '<button class="btn wide' + (main ? ' primary' : '') + '" data-act="recap">' + IC.mic + '<span>' + (rcp ? '말로 정리 더 하기·고치기' : '말로 정리하기') + '</span></button>'; };
    if (st === 'empty') {
      var q = txQuality(s), bits = ['받아쓴 구간 ' + (q.segs || 0) + '개', '글자 ' + Number(q.chars || 0).toLocaleString() + '자'];
      if (q.empty) bits.push('빈 구간 ' + q.empty + '개');
      if (s.sttDead) bits.push('무음 구간 ' + s.sttDead + '개');
      if (q.lost) bits.push('받아쓰지 못한 구간 ' + q.lost + '개');
      if (s.gapMs > 5000) bits.push('녹음 공백 ' + mmss(s.gapMs));
      note = (rcp ? '' : '<p>30초쯤 말하면 일지를 만듭니다.</p>') + btn(!rcp) + '<p class="hint">' + bits.join(' · ') + '</p>';
    } else if (bad && rcp) note = '<p>받아쓴 글이 부족해 말로 정리한 내용을 기준으로 정리했습니다.</p>' + btn();   // 이미 말로 정리했으면 다시 말하라고 하지 않는다
    else if (bad) note = '<p class="warn-t">받아쓴 글이 부족합니다. 빠진 운동을 말해 주세요.</p>' + (a2.why ? '<p class="hint">' + esc(a2.why) + '</p>' : '') + btn();
    else note = btn();
    note = '<div class="ai-do">' + note + '</div>';
    return first ? state + html + note : html + note + state;
  };
  function planEditHtml(s) {
    var pl = s.next || { focus: '', items: [] }, items = pl.items || [], ps = s.planState, done = s.status === 'done', ds = ' data-s="' + esc(s.id) + '"';
    var by = '<span class="tag">' + (pl.by === 'ai' ? 'AI 초안' : '앱이 만든 초안') + '</span>';
    var html = ps === 'run' ? '<div class="plan-st run">' + by + '<i class="spin"></i><span>AI가 다음 수업 계획을 짜는 중입니다</span></div>'
      : ps === 'fail' ? '<div class="plan-st fail">' + by + '<span>' + (pl.by === 'ai' ? 'AI 계획을 새로 만들지 못해 앞서 만든 계획을 그대로 둡니다' : 'AI 계획을 만들지 못해 앱이 만든 초안을 보여 줍니다') + (s.planErr ? '<small>' + esc(s.planErr) + '</small>' : '') + '</span>' + (done ? '' : '<button class="btn sm" data-act="planAi">AI로 다시</button>') + '</div>'
      : items.length || pl.focus ? '<div class="plan-st">' + by + '</div>' : '';
    html += '<label class="fld"><span>다음 수업 초점</span><input type="text" data-inp="pfocus"' + ds + ' value="' + esc(pl.focus || '') + '" placeholder="예: 하체 근력"></label>';
    if (items.length) {
      html += items.map(function (it, i) {
        return '<div class="plan-row"><textarea class="pr-name" rows="1" data-inp="pitem"' + ds + ' data-k="name" data-i="' + i + '" aria-label="운동 이름">' + esc(it.name) + '</textarea>' +
          '<button class="link danger" data-act="pdel" data-i="' + i + '" aria-label="' + esc(it.name) + ' 삭제">삭제</button>' +
          '<label class="pr-f"><span>무게 kg</span><input type="text" inputmode="decimal" data-inp="pitem"' + ds + ' data-k="w" data-i="' + i + '" value="' + U.fnum(it.w) + '" placeholder="-"></label>' +
          '<label class="pr-f"><span>' + (it.unit === 'sec' ? '시간 초' : it.unit === 'min' ? '시간 분' : '횟수') + '</span><input type="text" inputmode="decimal" data-inp="pitem"' + ds + ' data-k="reps" data-i="' + i + '" value="' + U.fnum(it.reps) + '"></label>' +
          '<label class="pr-f"><span>세트</span><input type="text" inputmode="numeric" data-inp="pitem"' + ds + ' data-k="sets" data-i="' + i + '" value="' + U.fnum(it.sets) + '"></label>' +
          (it.note ? '<span class="plan-note">' + esc(it.note) + '</span>' : '') + '</div>';
      }).join('');
    } else html += '<p class="empty">' + (s.status === 'draft' && !(s.edited && s.edited.next) && ps !== 'run' ? V.dayW(s) + ' 한 운동을 확인하면 그 운동으로 계획을 만듭니다.' : '계획이 비어 있습니다.') + '</p>';
    html += '<div class="btn-col plan-do"><button class="btn" data-act="padd">+ 계획에 추가</button><button class="btn" data-act="prule">오늘 기록으로 다시 만들기</button>' +
      (!done && ps !== 'run' && ps !== 'fail' ? '<button class="btn" data-act="planAi">AI로 다시 짜기</button>' : '') + '</div>';
    return html;
  }
  // 수업 확인 칸(#cf-card)의 안쪽. 확인됐으면 접는 줄 하나, 아직이면 확인 단추 셋이다. 받아쓰기가 늦게 끝나 자동 확인이 뒤에 붙을 때 이 부분만 다시 그린다.
  V.confirmCardHtml = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, c = s.confirm;
    if (s.imp) return fold('cf:' + s.id, '수업 확인', '옮긴 기록', '<p>다른 기록에서 옮겨 온 수업입니다. 수업 확인과 횟수 차감은 하지 않습니다.</p>');
    if (c) {
      var why = c.m === 'auto' ? (c.cv >= 2 ? '회원이 처음에 서명한 자동 확인 동의(녹음하며 진행한 레슨은 수업 진행으로 간주)를 근거로 앱이 남긴 기록입니다. 그 수업에서 받은 서명은 아닙니다.' : '회원이 처음에 서명한 자동 확인 동의를 근거로 앱이 남긴 기록입니다. 그 수업에서 받은 서명은 아닙니다.')
        : c.m === 'sign' ? '이 수업이 끝난 뒤 회원이 화면에 직접 서명했습니다.'
        : c.m === 'paper' ? '종이 수업일지에 회원 서명을 받았다고 트레이너가 남긴 기록입니다. 서명 원본은 종이에 있습니다.'
        : '회원 서명 없이 트레이너가 확인한 기록입니다.';
      return fold('cf:' + s.id, '수업 확인 됨', esc(L.confirmLabel(c.m)) + ' · 1회 차감',
        '<p class="cf-d">' + dots(confirmDetail(s).split(' · ')) + '</p>' +
        (c.m === 'sign' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(c.sig || '')) ? '<img class="sig-img" alt="회원 서명" src="' + esc(c.sig) + '">' : '') +
        (c.m === 'auto' && c.ev && c.ev.n ? '<p class="cf-d">근거로 남긴 받아쓴 기록: ' + c.ev.n + '구간 · ' + Number(c.ev.ch || 0).toLocaleString() + '자</p>' : '') +
        '<p class="hint">' + why + ' 횟수 1회가 차감되었습니다.</p><button class="link danger" data-act="unconfirm">확인 취소(차감 되돌리기)</button>');
    }
    // 문구가 바뀌었거나 아직 동의하지 않은 회원에게만 동의 이야기를 한다. 녹음 동의도 없는 회원이면 바로 아래 AI 정리 칸이 말한다
    var ask = noCs(s) ? '' : m.consent && m.consent.auto ? (M.sttNewOk(m) ? '' : '동의 문구가 바뀌었습니다. ') : '자동 확인 동의를 받아 두면 다음부터 저절로 확인합니다. ';
    return '<div class="card-h"><h2>아직 수업 확인이 없습니다</h2></div><p class="sub">횟수도 차감되지 않았습니다.</p>' +
      (s.autoWait ? '<p class="hint warn-t">받아쓰기가 끝나면 자동으로 확인합니다.</p>' : s.autoMiss ? '<p class="hint warn-t">받아쓴 기록이 없어 자동으로 확인하지 않았습니다.</p>' : '') +
      '<div class="btn-col"><button class="btn primary" data-act="confirmSign">회원 서명 받기</button><button class="btn" data-act="confirmPaper">종이 서명으로 기록</button><button class="btn" data-act="confirmTrainer">트레이너 확인으로 기록</button></div>' +
      (ask ? '<p class="hint">' + ask + '<a class="link" href="#/consent/' + m.id + '">동의 받기</a></p>' : '');
  };
  // 받아쓴 글 칸(#tx-card)의 안쪽: 알아야 할 것(받아쓰지 못한 구간, 꺼진 녹음)은 밖에, 글과 나머지 사정은 접는 줄 안에 둔다
  V.txCardHtml = function (s) {
    if (s.imp) return '';
    var segs = txSegs(s), chars = tryFn(function () { return M.transcript(s).length; }, 0), ri = s.recInfo && typeof s.recInfo === 'object' ? s.recInfo : null;
    var rcp = s.recap && str(s.recap.t).trim(), bits = [], bad = [], lost = (s.sttLost || 0) + (s.sttBad || 0);
    if (s.mics && s.mics.length) bits.push('녹음 입력: ' + esc(s.mics.join(' → ')));
    if (s.micFell) bad.push('고른 마이크' + (s.micWant ? '(' + esc(s.micWant) + ')' : '') + '를 찾지 못해 폰 마이크로 녹음한 구간이 있습니다.');
    if (ri) bits.push((ri.raw !== false ? '소리 그대로' : '폰 처리') + (ri.rate ? ' ' + Math.round(Number(ri.rate) / 100) / 10 + 'kHz' : ''));
    var engs = []; segs.forEach(function (x) { var n = engName(x.eng); if (n && engs.indexOf(n) < 0) engs.push(n); });
    if (engs.length) bits.push('받아쓰기: ' + esc(engs.join(', ')));
    if (s.ai2 && aiModel(s.ai2)) bits.push('AI 정리: ' + esc(aiModel(s.ai2)));
    if (segs.length || s.sttOk) bits.push('받아쓴 구간 ' + segs.length + '개');
    if (s.sttEmpty) bits.push('빈 구간 ' + s.sttEmpty + '개');
    if (s.sttDead) bits.push('무음 구간 ' + s.sttDead + '개');
    if (lost) bad.push('받아쓰지 못한 구간 ' + lost + '개');
    var ht = holeText(s, '').replace(/[는은]$/, ''); if (s.gapMs > 5000) bits.push('녹음 공백 ' + mmss(s.gapMs) + (ht ? '(' + ht + ')' : ''));
    if (s.autoExt) bits.push('말소리가 이어져 수업 시간을 ' + s.autoExt + '분 자동 연장');
    if (s.recMore) bits.push('종료 시각 뒤에 다시 들린 말소리는 담지 않음');
    if (s.recCut) bad.push((s.recCut > 1 ? U.hm(s.recCut) : '종료 시각') + '에 폰의 녹음이 꺼져 그 뒤의 말소리는 없음');
    if (s.recIssue) bits.push('녹음 중 소리가 안 들어온다는 알림 ' + s.recIssue + '번');
    var low = (s.snd || []).filter(L.quietVoice).length; if (low) bad.push('말소리가 작게 들어온 구간 ' + low + '개(마이크가 멀어 잘못 받아쓴 말이 많을 수 있습니다)');
    var body = segs.length ? segs.map(function (x, i) {
      var min = x.at != null && isFinite(x.at) ? Math.max(0, Math.round(Number(x.at) / 60000)) : null;
      return '<div class="tx-seg"><span class="tx-h">' + (x.q || i + 1) + '번째 구간' + (min != null ? ' · ' + (min ? '수업 ' + min + '분부터' : '수업 시작부터') : '') + '</span><p>' + esc(str(x.t).trim()) + '</p></div>';
    }).join('') : '<p class="empty">받아쓴 내용이 없습니다.</p>';
    return fold('tx:' + s.id, '받아쓴 글 전체', chars ? chars.toLocaleString() + '자' : '없음',
      (bits.length ? '<p class="hint tx-meta">' + bits.join(' · ') + '</p>' : '') +
      (rcp ? '<div class="tx-seg"><span class="tx-h">말로 정리한 내용' + (s.recap.at ? ' · ' + U.hm(s.recap.at) : '') + '</span><p>' + esc(rcp) + '</p></div>' : '') + '<div class="tx">' + body + '</div>') +
      (bad.length ? '<ul class="tx-bad">' + bad.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
  };
  // 차례: 지금 막힌 것(고치는 중 · 녹음 공백 · 수업 확인 · 정리 상태) → 운동 → 확인이 필요한 항목 → 회원에게 보이는 글 → 접는 줄
  V.review = function (s) {
    var m = M.member(s.memberId) || { name: '(삭제된 회원)', id: '' }, st = V.statusOf(s), done = s.status === 'done', no = M.lessonNo(s).no;
    var day = U.ymd(s.startAt) === U.ymd(Date.now()) ? '오늘' : dOf(s.startAt), live = done && !m.sample && m.id && M.liveLogOk(m) && m.rid && m.ridSharedAt, first = !s.imp && aiFirst(s);
    var ai = s.imp ? '' : '<section class="card" id="ai-card">' + V.aiCardHtml(s) + '</section>', cf = V.confirmCardHtml(s), open = !s.confirm && !s.imp;
    var html = topSub('일지 검토', '#/', done ? '<span class="st-pill ' + st[0] + '">' + st[1] + '</span>' : '', dots([m.name + (no ? ' ' + no + '회차' : ''), day + ' ' + U.hm(s.startAt) + (s.endAt && s.endAt > s.startAt ? '–' + U.hm(s.endAt) : '')]));
    html += '<main class="page review' + (done ? ' fin' : '') + '">';
    if (live) html += '<p class="sub' + (m.ridErr ? ' warn-t' : '') + '">' + (m.ridErr ? '아직 회원 주소에 올리지 못했습니다(' + esc(m.ridErr) + '). 회원 화면에서 다시 올리세요.' : '회원 주소에 저절로 올라갑니다.') + '</p>';
    if (s.reopened && !done) html += '<section class="card warn-card"><p>고치는 중입니다. 다시 확정해야 회원에게 바뀌어 보입니다.</p></section>';
    if (!done) html += holeCard(s);
    if (open) html += '<section class="card" id="cf-card">' + cf + '</section>';
    if (first) html += ai;
    html += '<section class="card"><div class="card-h"><h2>' + V.dayW(s) + ' 한 운동' + '</h2><span class="count" data-u="개" id="ex-count">' + (s.entries || []).length + '</span></div><div id="undone">' + V.undoneHtml(s) + '</div><div id="entries">' + V.entriesHtml(s) + '</div><p class="vol-line" id="vol-total">' + V.volTotalHtml(s) + '</p>' + (done ? '<button class="link" data-act="addEx">운동 추가</button>' : '<button class="btn wide" data-act="addEx">' + IC.plus + '<span>운동 추가</span></button>') + '<div id="plan-ref">' + V.planRefHtml(s) + '</div></section><section class="card" id="shots">' + V.picHtml(s) + '</section>';
    if (!first && !done) html += ai;
    // 이전 버전의 AI가 쓴 글(s.ai2 가 없다)에는 하지 않은 운동 이야기가 있을 수 있다
    html += '<section class="card"><h2>회원에게 보이는 글</h2><p class="sub">' + (!s.ai2 && needList(s).length ? '이전 버전이 쓴 글입니다. 하지 않은 운동 이야기가 있으면 지우세요.' : done ? '회원에게 그대로 보입니다.' : '회원에게 그대로 나갑니다. 한 번 읽어 주세요.') + '</p>' +
      '<label class="fld"><span>요약</span>' + ta(s, 'summary', '', 2) + '</label>' +
      '<label class="fld"><span>잘한 점</span>' + ta(s, 'high', '예: 깊이가 좋아졌습니다', 1) + '</label>' +
      '<label class="fld"><span>코칭 포인트</span>' + ta(s, 'coaching', '예: 무릎은 발끝 방향', 1) + '</label>' +
      '<label class="fld"><span>몸 상태</span>' + ta(s, 'cond', '예: 컨디션 보통', 1) + '</label>' +
      '<label class="fld"><span>숙제</span>' + ta(s, 'homework', '예: 하루 20분 걷기', 1) + '</label></section>';
    html += '<div class="folds">' + (open ? '' : '<div id="cf-card">' + cf + '</div>') + (!first && done && !s.imp ? fold('ai:' + s.id, 'AI 정리', s.aiState === 'ok' ? '완료' : '', '<div id="ai-card">' + V.aiCardHtml(s) + '</div>') : '') +
      fold('tn:' + s.id, '트레이너 메모', '회원에게 보이지 않음', ta(s, 'tnote', '다음 수업에서 확인할 점') + (s.memos && s.memos.length ? '<p class="hint">수업 중 메모</p>' + V.memosHtml(s) : '')) +
      (s.imp ? '' : fold('np:' + s.id, '다음 수업 계획', '트레이너만 봄', '<div id="plan-edit">' + planEditHtml(s) + '</div>') + '<div id="tx-card">' + V.txCardHtml(s) + '</div>') + '</div>';
    html += '<div class="rv-end">' + (done && !s.imp ? '<button class="btn wide" data-act="reopen">일지 다시 고치기</button>' : '') + '<button class="link danger" data-act="delSession">이 수업 기록 삭제</button></div>';
    html += '</main><footer class="foot two"><button class="btn big" data-act="preview">리포트 미리보기</button>' + (!done ? '<button class="btn primary big" data-act="finalize">일지 확정</button>'
      : live ? '<button class="btn big" data-act="share">주소 다시 보내기</button>' : '<button class="btn primary big" data-act="share">회원에게 보내기</button>') + '</footer>';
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
    var st = L.periodStats(M.sessionsOf(m.id), M.inbodyOf(m.id), from, to), big = st.volume >= 10000;
    var maxSets = 1; Object.keys(st.partSets).forEach(function (k) { if (st.partSets[k] > maxSets) maxSets = st.partSets[k]; });
    var cell = function (n, u, l) { return '<div class="stat"><span class="stat-v sm">' + n + '<small>' + u + '</small></span><span class="stat-l">' + l + '</span></div>'; };
    // 처음에서 끝까지 달라진 것 한 줄. 줄 전체가 href 로 간다
    var diff = function (name, a, b, u, href) {
      var d = L.delta(b, a).replace('-', '−'), t = href ? 'a' : 'div';
      return '<' + t + ' class="row nr"' + (href ? ' href="' + href + '"' : '') + '><span class="row-main"><span class="row-t">' + esc(name) + '</span><span class="row-s">' + (a === b ? '' : U.fnum(a) + u + ' → ') + U.fnum(b) + u + '</span></span><span class="row-r">' + (/\d/.test(d) ? '<b>' + d + '</b>' + u : d) + '</span></' + t + '>';
    };
    var html = topSub('기간 리포트', '#/member/' + m.id, '', esc(m.name));
    html += '<main class="page pd"><section class="card"><div class="seg three">' + [4, 8, 12].map(function (w) { return '<button' + (weeks === w ? ' class="on"' : '') + ' data-act="weeks" data-v="' + w + '" aria-pressed="' + (weeks === w) + '">' + w + '주</button>'; }).join('') + '</div><p class="pd-when">' + dOf(from) + ' ~ ' + dOf(to) + '</p>' +
      '<div class="stat-row fit">' + cell(st.count, '회', '수업') + cell(st.minutes, '분', '수업 시간') + cell(big ? U.fnum(Math.round(st.volume / 100) / 10) : st.volume.toLocaleString(), big ? '톤' : 'kg', '볼륨') + '</div></section>';
    html += '<section class="card"><div class="card-h"><h2>총평</h2><button class="btn ghost sm" data-act="periodAi"' + (ui.periodBusy ? ' disabled' : '') + '>' + (ui.periodBusy ? '작성 중' : 'AI로 총평 쓰기') + '</button></div>' +
      '<textarea id="period-text" rows="5" placeholder="회원에게 보낼 총평">' + esc((m.period && m.period.text) || '') + '</textarea></section>';
    var lifts = st.exercises.filter(function (x) { return x.first && x.last; }), parts = Object.keys(st.partSets).sort(function (a, b) { return st.partSets[b] - st.partSets[a]; });
    if (lifts.length) html += '<section class="card"><h2>무게 변화</h2><div class="rows">' + lifts.map(function (x) { return diff(x.name, x.first, x.last, 'kg', '#/ex/' + m.id + '/' + encodeURIComponent(x.name)); }).join('') + '</div></section>';
    if (parts.length) html += '<section class="card"><h2>부위별 세트</h2><div class="bars">' + parts.map(function (k) {
      return '<div class="hbar"><span class="hb-l">' + esc(k) + '</span><span class="hb-t"><i style="width:' + Math.round(st.partSets[k] / maxSets * 100) + '%"></i></span><span class="hb-v">' + st.partSets[k] + '</span></div>';
    }).join('') + '</div></section>';
    if (st.inbodyFirst && st.inbodyLast) {
      var how = NG.IB ? [st.inbodyFirst, st.inbodyLast].map(function (r) { return NG.IB.from(m, r); }).filter(function (x, i, a) { return x && !/[to]/.test(x.by) && !(i && a[0] && a[0].v === x.v); }) : [];   // 선생님만 본다: 리포트에는 나가지 않는다
      var fs = L.INBODY_FIELDS.filter(function (f) { return st.inbodyFirst[f[0]] != null && st.inbodyLast[f[0]] != null; });
      var rows = function (top) { return fs.filter(function (f) { return (IB3.indexOf(f[0]) >= 0) === top; }).map(function (f) { return diff(f[1], st.inbodyFirst[f[0]], st.inbodyLast[f[0]], f[2]); }).join(''); }, rest = rows(false);
      html += '<section class="card"><h2>인바디 변화</h2><p class="ib-when">' + ibDay(st.inbodyFirst) + ' → ' + ibDay(st.inbodyLast) + '</p>' + (how.length ? '<p class="hint warn-t">' + sen(how.map(function (x) { return esc(ibHow(x)); }).join(' ') + ' 보내기 전에 이 회원의 것이 맞는지 보세요.') + '</p>' : '') +
        '<div class="rows">' + rows(true) + '</div>' + (rest ? '<div class="rest">' + fold('pib:' + m.id, '나머지 항목', '', '<div class="rows">' + rest + '</div>') + '</div>' : '') + '</section>';
    }
    return html + '</main><footer class="foot two"><button class="btn tonal" data-act="periodPreview" data-id="' + m.id + '">리포트 미리보기</button><button class="btn primary" data-act="periodShare" data-id="' + m.id + '">회원에게 보내기</button></footer>';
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
  // 켜고 끄는 한 줄: 줄 전체가 눌리고, 지금 어느 쪽인지 글자로도 보인다. k = data-k
  function togRow(act, on, t, small, k) {
    return '<button class="tog" data-act="' + act + '"' + (k ? ' data-k="' + k + '"' : '') + ' role="switch" aria-checked="' + !!on + '"><span class="tog-t">' + t + (small ? '<small>' + small + '</small>' : '') + '</span><span class="tog-s" aria-hidden="true">' + (on ? '켬' : '끔') + '</span><span class="switch' + (on ? ' on' : '') + '"><i></i></span></button>';
  }
  V.togRow = togRow;
  // 누르는 한 줄. small = 누르면 무엇이 달라지는지(제목만으로 모를 때)
  function actRow(act, t, small) {
    return '<button class="row nx" data-act="' + act + '"><span class="row-main"><span class="row-t">' + t + '</span>' + (small ? '<span class="row-s">' + small + '</span>' : '') + '</span></button>';
  }
  function connLine(l, v, cls) { return '<div class="conn"><span class="conn-l">' + l + '</span><span class="conn-v">' + (cls ? '<i class="dot ' + cls + '"></i>' : '') + v + '</span></div>'; }
  function connRow(label, r) { return connLine(label, r == null ? '확인 전' : esc(r.msg), r == null ? 'off' : r.ok ? 'good' : 'bad'); }
  // 내셔널짐 CRM 연결: 수업 차감·취소를 CRM에 알리고, CRM의 등록 횟수를 받아 온다
  function crmCard() {
    var C = NG.CRM; if (!C) return '';
    var c = C.conf(), on = C.on(), n = C.pendingCount(), bad = on ? C.stuck() : [];
    return fold('crm', '내셔널짐 CRM 연결', !on ? '연결 안 함' : bad.length ? '보내지 못한 수업 ' + bad.length + '건' : n ? '보낼 수업 ' + n + '건' : '모두 보냄',
      (bad.length && bad[0].err ? '<p class="sub warn-t">' + esc(bad[0].err) + '</p>' : '') + (bad.length || n ? '<button class="btn tonal wide" data-act="crmRetry">다시 보내기</button>' : '') +
      '<p class="sub">CRM 회원번호를 넣은 회원만, 수업을 확정하면 CRM에서도 1회 차감합니다.</p>' +
      '<label class="fld"><span>CRM 주소</span><input type="url" id="crm-url" placeholder="https://" autocomplete="off" value="' + esc(c.url) + '"></label>' +
      '<label class="fld"><span>연결 열쇠' + (c.hasKey ? ' (넣어 둠)' : '') + '</span><input type="password" id="crm-key" autocomplete="off" placeholder="' + (c.hasKey ? '••••••••' : 'CRM에서 받은 열쇠') + '"></label>' +
      '<div class="btn-row"><button class="btn tonal" data-act="crmSave">저장</button>' + (on ? '<button class="btn tonal" data-act="crmPing">연결 확인</button>' : '') + (c.url ? '<button class="btn ghost" data-act="crmOff">연결 끊기</button>' : '') + '</div>' +
      '<p class="hint">폰을 바꾸면 열쇠를 다시 넣으세요. 백업 파일에는 담기지 않습니다.</p>', bad.length > 0, '', bad.length ? 'warn' : on && !n ? 'ok' : '');
  }
  V.crmCard = crmCard;
  // 그 PC 에 있는 지난 기록이 어디까지 왔는지 한 줄. 읽지 못한 까닭은 대표님에게만 보인다: 트레이너가 할 일이 없다
  var PAST_NO = { none: '그 PC에서 인바디 자료 파일을 찾지 못했습니다', busy: '그 PC가 인바디 자료 파일을 아직 읽지 못했습니다', lock: '인바디 자료 파일이 비밀번호로 잠겨 있습니다', old: '인바디 자료 파일이 너무 예전 모양입니다', empty: '인바디 자료 파일에 측정이 없습니다', shape: '인바디 자료 파일의 모양을 알아보지 못했습니다' };
  function ibPast(c) {
    var p = c.past, top = NG.Auth && NG.Auth.isAdmin(), no = p && top && p.why ? PAST_NO[p.why] || p.why : '', ym = function (d) { return String(d || '').slice(0, 7).replace('-', '.'); }, l;
    if (c.err) return '';
    if (!p) return c.old && top ? '지난 기록은 아직 받지 못합니다. 그 PC의 인바디 프로그램을 새 파일로 바꾸세요.' : '';
    if (!p.n) return no ? '지난 기록 없음: ' + no + '.' : '';
    l = ['지난 기록 ' + p.n.toLocaleString() + '건(' + ym(p.from) + '~' + ym(p.to) + ')'].concat(p.wait ? '인바디 PC가 켜져 있으면 1분쯤 뒤에 회원에게 들어옵니다' : p.err ? ['받지 못했습니다(' + p.err + ')', '다음에 다시 받습니다'] : [], no || []);
    return l.length > 1 ? l.join('. ') + '.' : l[0];
  }
  // 지점 인바디 PC 연결: 공용 PC 프로그램이 올린 측정값을 받아 회원 인바디 기록에 넣는다
  function ibCard() {
    var I = NG.IB; if (!I) return '';
    var cs = I.codes(), bad = cs.some(function (c) { return c.err; }), old = I.olds();
    return fold('ib', '인바디 자동 받기', bad ? '확인 필요' : cs.length ? cs.length + '곳 연결됨' : '연결 안 됨',
      '<p class="sub">공용 PC에서 잰 인바디가 저절로 들어옵니다.</p>' +
      (cs.length ? '<div class="rows">' + cs.map(function (c) {
        return '<div class="row"><span class="row-main"><span class="row-t">' + esc(c.branch || '지점 이름 받기 전') + '</span><span class="row-s' + (c.err ? ' warn-t' : '') + '">' + (c.err ? esc(c.err) : c.at ? '측정 ' + c.n + '건 · ' + U.hm(c.at) + ' 받음' : '아직 받지 않음') + '</span>' + (ibPast(c) ? '<span class="row-s ib-old">' + sen(esc(ibPast(c))) + '</span>' : '') + '</span><button class="link danger" data-act="ibOff" data-v="' + esc(c.id) + '">빼기</button></div>';
      }).join('') + '</div>' + (old.n ? '<p class="sub">지난 기록 ' + old.n.toLocaleString() + '건이 회원 ' + old.m + '명에게 들어 있습니다.</p>' : '') + '<button class="btn tonal wide" data-act="ibFetch">지금 받기</button>' : '') +
      (cs.length < 3 ? '<label class="fld"><span>' + (cs.length ? '지점 더 연결' : '지점 연결 코드') + '</span><input type="text" id="ib-code" placeholder="NGIB1. 로 시작하는 코드" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn tonal wide" data-act="ibAdd">연결</button>' : '') +
      '<p class="hint">코드는 공용 PC의 연결 코드 파일에 있습니다. ' + (NG.Auth && NG.Auth.token() ? '한 폰에서 한 번만 넣으면 다른 선생님 폰에도 연결됩니다.' : '저장 서버 업데이트 전에는 폰마다 넣어야 합니다.') + '</p>', bad, '', bad ? 'warn' : cs.length ? 'ok' : '');
  }
  V.ibCard = ibCard;
  // 오늘 화면: 누구인지 정하지 못한 인바디. 이름이 같은 회원이 여럿이거나 번호가 여럿인 사람(id: 저장은 해 두었다)과, 넣지 않은 측정(k: 지운 회원, 이름·번호 없음)
  function ibRow(p) {
    var why = p.id ? '이름이나 번호가 같은 회원이 있음' : p.reason === 'gone' ? '이 폰에서 지운 회원' : '이름·번호 없음';
    return '<div class="ib-row"><span class="row-main"><span class="row-t">' + esc(p.name || '이름 없음') + (p.tail ? ' · ' + esc(p.tail) : '') + '</span><span class="row-s">' + ibDay(p) + (p.time ? ' ' + esc(p.time.slice(0, 5)) : '') + (p.branch ? ' · ' + esc(p.branch) : '') + (p.n > 1 ? ' · 측정 ' + p.n + '건' : '') + '</span><span class="row-s">' + why + '</span></span>' +
      '<div class="btn-row eq">' + (p.id ? '<button class="btn ghost" data-act="ibApart" data-v="' + esc(p.id) + '">다른 사람</button><button class="btn tonal" data-act="ibJoin" data-id="' + esc(p.id) + '">회원 고르기</button>'
        : '<button class="btn ghost" data-act="ibHide" data-v="' + esc(p.k) + '">숨기기</button><button class="btn tonal" data-act="ibPick" data-v="' + esc(p.k) + '">회원 고르기</button>') + '</div></div>';
  }
  function ibInbox() {
    var I = NG.IB; if (!I || !I.on()) return '';
    var p = I.pending(), n = p.mine.length + p.none.length;
    if (!n) return '';
    return '<section class="card"><div class="card-h"><h2>인바디 대기함</h2><span class="count warn">' + n + '</span></div>' +
      '<p class="sub">누구의 것인지 골라 주세요.</p>' +
      p.mine.concat(p.none).map(ibRow).join('') + '</section>';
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
    return connLine('받아쓰기 엔진', t, cls) + (c ? sttNotes(c, ord, tr) : '');
  }
  // 받아쓰는 차례를 회사 이름으로(large 와 turbo 는 같은 Groq). sttCo 는 받아쓴 엔진의 이름에서 회사만
  function sttOrd(ord) { return ord.map(function (k) { return k === 'mai' ? 'Microsoft MAI' : k === 'scribe' ? 'ElevenLabs' : 'Groq'; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  function sttCo(id) { return /mai-transcribe/i.test(id) ? 'Microsoft MAI' : /scribe/i.test(id) ? 'ElevenLabs' : 'Groq'; }
  function sttBad() { return has(NG.AI, 'sttTrouble') ? tryFn(function () { return NG.AI.sttTrouble(); }, null) : null; }
  // 앞 엔진을 쓰지 못할 때의 말(연결 상태 카드와 알림 줄). t = AI.sttTrouble(). 돈과 열쇠는 대표만 고칠 수 있다: 다른 선생님에게는 대표에게 알리라고만 한다
  function fixBy(x) { return NG.Auth && NG.Auth.isAdmin && tryFn(function () { return NG.Auth.isAdmin(); }, false) ? x : '대표님에게 알려 주세요.'; }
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
  // 받아쓰기 엔진 줄 아래: 문제가 있으면 그 말, 서버의 차례를 쓰지 않는 까닭, 앞선 동의서에 서명한 회원은 어느 엔진인지
  function sttNotes(c, ord, tr) {
    var odd = Array.isArray(c.odd) ? c.odd : [];
    return (tr ? '<p class="hint warn-t">' + esc(V.sttTroubleMsg(tr)) + ' (' + U.mdw(tr.at) + ' ' + U.hm(tr.at) + ' 확인)</p>' : '') +
      (odd.length ? '<p class="hint warn-t">서버의 받아쓰기 차례(PT_STT_ORDER)에 동의서에 없는 업체(' + esc(odd.map(function (k) { return engOf(k).co || k; }).join(', ')) + ')가 들어 있어 그 차례를 쓰지 않습니다. 서버의 값을 고쳐 주세요.</p>' : '') +
      (ord.length && (inL(ord, 'mai') || inL(ord, 'scribe') || inL(c.engines, 'scribe')) ? '<p class="hint">예전 동의서에 서명한 회원은 Groq 엔진으로 받아씁니다.</p>' : '');
  }
  // 설정: 마지막 AI 정리를 실제로 해낸 모델과 방식. 앱을 다시 열어도 보이게, 없으면 가장 최근에 정리한 수업에서 읽는다.
  function lastAiRow() {
    var md = str(NG.AI && NG.AI.lastModel), mode = str(NG.AI && NG.AI.lastMode), at = 0, a = null;
    S.sessions.forEach(function (s) { var x = s && s.ai2; if (x && x.model && (!a || (x.at || 0) > (a.at || 0))) a = x; });
    if (a && (!md || md === a.model)) { if (!md) mode = str(a.mode); md = a.model; at = Number(a.at) || 0; }
    if (!md) return '';
    return connLine('마지막 AI 정리', esc(modelName(md)) + (mode === 'legacy' ? ' · 기존 방식' : '') + (at ? ' · ' + U.mdw(at) + ' ' + U.hm(at) : ''));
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
    }).join('') + '</div></div><p class="hint">' + (fixed ? '저장 서버에서 허용한 모델만 고를 수 있습니다. ' : '') + 'Opus는 정리한 글이 가장 자세하고 정확합니다. Sonnet은 정리 비용이 절반 이하입니다.</p>';
  }
  // 설정: 마지막 녹음 품질 점검 결과(있을 때만). 저장 모양이 달라도 깨지지 않게 아는 값만 읽는다.
  function micCheckRow(mc) {
    if (!mc || typeof mc !== 'object') return '';
    var v = str(mc.verdict || mc.msg || (mc.ok === true ? '좋음' : mc.ok === false ? '확인 필요' : '')).slice(0, 80), at = Number(mc.at) || 0;
    if (!v && !at) return '';
    return connLine('최근 품질 점검', (at ? U.mdw(at) + ' ' + U.hm(at) : '') + (v ? (at ? ' · ' : '') + esc(v) : ''), mc.ok === true ? 'good' : mc.ok === false ? 'bad' : '');
  }
  // 설정: "연결 상태". 적는 칸이 없어, 연결 확인이 끝나거나 서버가 알려 준 값이 오면 이 줄만 바꿔 그린다(app.js connDraw). 손볼 것이 하나라도 있으면 펴진 채로 나온다
  function connCard() {
    var c = ui.conn, use = has(NG.AI, 'usage') ? tryFn(function () { return NG.AI.usage(); }, null) : null;
    if (!use) use = { stt: 0, sttCap: '-', ai: 0, aiCap: '-' };
    var rows = connRow('받아쓰기 서버', c.stt) + connRow('AI 정리 서버', c.ai) + sttEngineRow() + (c.ai2 ? connRow('새 AI 모델', c.ai2) : '') + lastAiRow() + selfRows();
    var bad = /class="(dot bad|hint warn-t)"/.test(rows), ok = !!(c.stt && c.stt.ok && c.ai && c.ai.ok);
    return fold('conn', '연결 상태', c.busy ? '확인 중' : bad ? '확인 필요' : ok ? '정상' : '',
      '<button class="btn tonal wide" data-act="connCheck"' + (c.busy ? ' disabled' : '') + '>' + (c.busy ? '확인 중' : '연결 확인') + '</button><div class="conns">' + rows +
      connLine('받아쓰기 사용량', '오늘 ' + use.stt + ' / ' + use.sttCap + '회') + connLine('AI 정리 사용량', '오늘 ' + use.ai + ' / ' + use.aiCap + '회') + '</div>' + aiModelFld(), bad, 'conn-card', c.busy ? '' : bad ? 'warn' : ok ? 'ok' : '');
  }
  V.connCard = connCard;
  // 설정: 앱이 스스로 하는 두 가지(일지 확인 기록, 운동 이름 모으기)가 돌고 있는지. 그것을 받는 서버일 때만 보인다
  function selfRows() {
    if (!NG.Look || !(lookOn() || wordsOn())) return '';
    var i = tryFn(function () { return NG.Look.info(); }, null); if (!i) return '';
    var line = function (l, ok, t) { return connLine(l, t, ok ? 'good' : 'off'); };
    return (wordsOn() ? line('운동 이름', !!i.at, i.all.toLocaleString() + '개' + (i.more ? ' (센터에서 배운 ' + i.more + '개)' : '') + (i.at ? '' : ' · 아직 받지 않음')) : '') +
      (lookOn() ? line('일지 확인 기록', !i.wait, i.wait ? '올릴 것 ' + i.wait + '개' : '모두 올림') : '');
  }

  // ---------- 받아쓰기 비교 창 (app.js 의 A.cmpSheet) ----------
  function engOf(id) { return L.STT_ENG.filter(function (x) { return x.id === id; })[0] || { id: id, n: id }; }
  function usd50(e) { return e.usd == null ? '' : '$' + (e.usd * 50 / 60).toFixed(2); }   // 50분 수업 하나의 값
  function cmpRuns() { return Array.isArray(S.set.sttCmp) ? S.set.sttCmp : []; }
  V.cmpRuns = cmpRuns;
  // 엔진 이름 옆의 꼬리표(무료로 쓸 수 있는 만큼)와 50분 수업 하나의 값
  function engTag(e) { return e.usd == null ? '' : '<span class="tag' + (e.day ? ' free' : '') + '">' + engPay(e) + '</span>'; }
  function engPay(e) { return e.day ? '무료 하루 ' + e.day + '수업' : e.free ? '시험은 무료' : '유료'; }
  function engCost(e) { return usd50(e) ? '50분 수업 ' + usd50(e) : ''; }
  // 값이 언제까지인지 정해져 있는 엔진이 표에 있으면 표 아래에 적는다
  function tillNote(l) { return l.filter(function (x) { return x.e.till && x.e.mo; }).map(function (x) { return '* ' + x.e.n + '의 값은 ' + x.e.till + '.'; }).join(' '); }
  function engRows(on) {
    return '<div class="rows">' + L.STT_ENG.map(function (e) {
      var ok = on.indexOf(e.id) >= 0;
      return '<div class="row static"><span class="row-main"><span class="row-t">' + esc(e.n) + ' ' + engTag(e) + '</span><span class="row-s">' + esc(engCost(e)) + (ok ? '' : '<br>켜는 데 필요한 것: ' + esc(e.on)) + '</span></span><span class="row-r' + (ok ? ' live' : '') + '">' + (ok ? '비교함' : on.length ? '꺼짐' : '') + '</span></div>';
    }).join('') + '</div><p class="hint">2026년 12월 가격입니다. ' + esc(tillNote(L.STT_ENG.map(function (e) { return { e: e }; }))) + '</p>';
  }
  // 서버가 알려 준 Groq 의 하루 요청 한도가 무료 요금제의 것이면 그렇다고 말한다(2026년 12월 14일부터 무료는 하루 100번이다)
  function groqPlan() {
    var n = Number(S.set.groqRd) || 0;
    return n && n <= 100 ? '<p class="hint">지금 서버의 Groq 열쇠는 무료 요금제입니다(엔진마다 하루 ' + n + '번까지).</p>' : '';
  }
  // 엔진이 둘뿐이면 견줄 것이 적다: 켜는 데 필요한 것이 바로 보이게 펴 둔다
  function engFold(on, off) {
    var f = (ui.fold || {}).cmpeng;
    return '<details class="fold cmp-eng" data-f="cmpeng"' + ((f === undefined ? on.length < 3 : f) ? ' open' : '') + '><summary><span class="fold-t">엔진과 값</span>' + (off ? '<span class="fold-s">아직 켜지 않은 엔진 ' + off + '개</span>' : '') + '</summary><div class="fold-b"><p class="hint">한 번에 오늘 받아쓰기 횟수를 ' + on.length + '회 씁니다.</p>' + engRows(on) + '</div></details>';
  }
  function cmpCtl(c, on) {
    if (c.phase === 'wait') return '<div class="ai-st run"><i class="spin"></i><span>서버에 어떤 엔진이 있는지 묻는 중</span></div>';
    if (!on.length) return '<p class="verdict warn">' + (c.no ? '저장 서버의 답을 받지 못했습니다. 인터넷 연결을 확인하고 창을 닫았다가 다시 열어 주세요.' : '저장 서버에 새 파일을 올린 뒤에 쓸 수 있습니다.') + '</p>' +
      '<p class="hint">엔진마다 필요한 것을 서버에 넣어야 나옵니다.</p>' + engRows(on);
    var rec = c.phase === 'rec', run = c.phase === 'run', w = L.CMP_TEXTS.filter(function (x) { return x.k === c.k; })[0], off = L.STT_ENG.filter(function (e) { return on.indexOf(e.id) < 0; }).length;
    // 녹음하는 동안에는 읽을 글만 남긴다. 녹음하고 멈추는 단추는 창 아래에 붙어 있다(cmpFoot): 긴 글을 굴려 읽어도 늘 보인다
    return (rec ? '' : '<div class="chips">' + L.CMP_TEXTS.map(function (x) { return '<button class="chip' + (x.k === c.k ? ' on' : '') + '" data-act="cmpPick" data-v="' + x.k + '" aria-pressed="' + (x.k === c.k ? 'true' : 'false') + '"' + (run ? ' disabled' : '') + '>' + esc(x.n) + '</button>'; }).join('') + '</div>') +
      (w.t ? '<div><p class="hint">수업할 때 목소리로 읽으세요.</p><p class="cmp-say">' + esc(w.t) + '</p></div>' : '<p class="cmp-say">' + esc(w.d) + '</p>') +
      (run ? '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중</span></div>' : '') +
      (c.err ? '<p class="rec-err">' + esc(c.err) + '</p>' : '') +
      (rec || run ? '' : '<p class="hint"><b>회원 목소리가 들어가지 않게 해 주세요.</b> 같은 녹음을 여러 엔진에 보내 비교합니다. ' + esc(cmpTo(on)) + '</p>' + engFold(on, off));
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
  function cmpPlay(c) { return c && c.url ? '<h3 class="cmp-t">받아쓴 결과</h3><p class="hint">보낸 소리 ' + c.sec + '초</p><audio controls src="' + c.url + '"></audio>' : ''; }
  function cmpOut(c) {
    if (!c.ids.length) return '';
    var done = !c.ids.some(function (id) { return c.res[id].st === 'run'; }), quiet = c.ran === 'quiet';
    var ids = c.ids.slice(), pt = function (id) { var x = c.res[id]; return x.st !== 'ok' ? -1e9 : x.sc ? x.sc.hit * 1000 - x.sc.extra.length * 1000 + x.sc.acc : -x.t.length; };
    if (done && c.ran !== 'free') ids.sort(function (a, b) { return pt(b) - pt(a) || c.ids.indexOf(a) - c.ids.indexOf(b); });   // 다 온 뒤에만 차례를 바꾼다(읽는 동안 줄이 움직이지 않게)
    var best = done ? cmpBest(c, ids) : [], errs = ids.filter(function (id) { return c.res[id].st === 'err'; }).length;
    return ids.map(function (id) {
      var e = engOf(id), x = c.res[id], s = x.sc, miss = s ? s.items.filter(function (i) { return !i.ok; }).map(function (i) { return i.t; }) : [];
      return '<section class="cmp-r"><div class="cmp-h"><b>' + esc(e.n) + '</b>' + (best.indexOf(id) >= 0 ? '<span class="tag pr best">가장 정확</span>' : '') + '</div>' +
        (x.st === 'run' ? '<div class="ai-st run"><i class="spin"></i><span>받아쓰는 중</span></div>'
          : x.st === 'err' ? '<p class="rec-err">' + esc(x.msg) + '</p><button class="btn sm" data-act="cmpAgain" data-v="' + esc(id) + '"' + (done ? '' : ' disabled') + '>다시 보내기</button>'
          : (s ? '<p class="cmp-s"><b>' + s.total + '개 중 ' + s.hit + '개</b> 맞음 · 글자 ' + s.acc + '%</p>' : quiet ? '<p class="cmp-s"><b>' + (x.t ? '하지 않은 말을 적음' : '아무것도 적지 않음(맞음)') + '</b></p>' : '') +
            (miss.length ? '<p class="hint">놓친 말: ' + esc(miss.join(', ')) + '</p>' : '') + (s && s.extra.length ? '<p class="hint warn-t">읽지 않은 말: ' + esc(s.extra.join(', ')) + '</p>' : '') +
            (x.t ? '<p class="tx">' + esc(x.t) + '</p>' : quiet ? '' : '<p class="hint warn-t">받아쓴 글이 없습니다.</p>')) +
        (x.st === 'ok' ? fold('cmp-' + id, '자세히', '', '<div class="kv2">' + (s && nears(s) ? '<span>비슷하게 적은 말</span><b>' + esc(nears(s)) + '</b>' : '') + (x.ms ? '<span>답한 시간</span><b>' + (x.ms / 1000).toFixed(1) + '초</b>' : '') +
          (e.usd == null ? '' : '<span>50분 수업</span><b>' + usd50(e) + ' · ' + engPay(e) + '</b>') + (x.usd && c.sec ? '<span>이 녹음</span><b>$' + x.usd.toFixed(4) + '(50분이면 $' + (x.usd / c.sec * 3000).toFixed(2) + ')</b>' : '') + '</div>') : '') + '</section>';
    }).join('') + (done ? groqPlan() + '<div class="btn-col cmp-btns">' + (errs > 1 ? '<button class="btn tonal wide" data-act="cmpAgain" data-v="">안 된 엔진 ' + errs + '개 다시 보내기</button>' : '') +
      (c.saved ? '<button class="btn ghost wide" data-act="cmpSkip">이 녹음은 점수에서 빼기</button>' : c.skip ? '<p class="hint">이 녹음은 점수에서 뺐습니다.</p>' : '') +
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
    var r = cmpSumRows(), l = r.l, say = cmpSay(r), cut = say.indexOf('. ') + 1 || say.length; if (!l.length) return '';
    return '<h3 class="cmp-t">지금까지 비교한 점수</h3>' + (say ? '<p class="cmp-say2"><b>' + esc(say.slice(0, cut)) + '</b>' + esc(say.slice(cut)) + '</p>' : '') + (r.n ? '<p class="hint">' + (l.length > 1 ? '아래 엔진이 모두 들은 녹음 ' : '읽은 녹음 ') + r.n + '번으로 셉니다. 한 달 값은 수업 500개일 때입니다.</p>' : '') +
      '<table class="tbl cmp-tbl"><thead><tr><th>엔진</th><th>맞힌 말</th><th>없던 말</th><th>한 달</th></tr></thead><tbody>' + l.map(function (x) {
      return '<tr><td>' + esc(x.e.n) + '<small>' + esc(x.n ? '글자 ' + x.acc + '%' : '') + (x.q ? (x.n ? '<i> · </i>' : '') + '<span' + (x.qBad ? ' class="warn-t"' : '') + '>' + esc(cmpQ(x)) + '</span>' : '') + '</small></td><td>' + pct(x.hit, x.total) + '</td><td>' + (x.n ? x.extra + '개' : '-') + '</td><td>' + (x.e.mo ? '$' + x.e.mo + (x.e.till ? '*' : '') : '-') + '</td></tr>';
    }).join('') + '</tbody></table>' + (r.out ? '<p class="hint">' + esc(r.out) + '</p>' : '') + (tillNote(l) ? '<p class="hint">' + esc(tillNote(l)) + '</p>' : '') + '<p class="hint">점수만 이 폰에 남습니다.</p>' +
      '<button class="btn sm" data-act="cmpClear">' + (c && c.clr ? '한 번 더 누르면 지웁니다' : '점수 지우기') + '</button>';
  }
  V.cmpParts = function (c, on) { return { ctl: cmpCtl(c, on), play: cmpPlay(c), out: cmpOut(c), sum: cmpSum(c) }; };
  // 창 아래에 붙은 줄. st 가 rec(녹음하는 동안)이면 시간·소리 크기와 버리기·멈춤, go(녹음할 수 있을 때)면 닫기와 녹음, 그 밖에는 닫기
  V.cmpFoot = function (st) {
    return st === 'rec' ? '<div class="cmp-rec"><p class="rec-in"><span class="rec-in-t"><i class="dot rec pulse"></i>녹음 중 <b id="cmp-el">00:00</b></span><span class="lv big" title="들어오는 소리 크기"><i id="cmp-lv"></i></span></p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="cmpDrop">버리기</button><button class="btn primary" data-act="cmpMic">멈추고 보내기</button></div></div>'
      : '<button class="btn ghost" data-act="sheetClose">닫기</button>' + (st ? '<button class="btn primary cmp-go" data-act="cmpMic">' + IC.mic + '눌러서 녹음</button>' : '');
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
  // 대표 계정에만, 맨 위에: 답할 것이 있는 줄이 먼저다. 선생님에게는 숨은 자리(#cnt-card)만 남는다
  function bossCard() {
    var Au = NG.Auth, c = V.cntCard(); if (!Au || !Au.user() || !Au.isAdmin()) return c;
    return '<section class="card"><h2>대표님 메뉴</h2><div class="rows">' + c + actRow('usageSheet', 'AI 사용량') + actRow('resetSheet', '선생님 비밀번호 초기화') + '</div></section>';
  }
  // 마이크: 지금 쓰는 것과 고르는 단추. 한 번 정하면 그만인 것은 접는다
  function micCard() {
    var st = S.set, mc = st.micCheck, seg = Number(st.segSec);
    return '<section class="card"><h2>마이크</h2><div class="rows"><div class="row"><span class="row-main"><span class="row-t">' + (st.micId || st.micLabel ? esc(st.micLabel || '고른 마이크') : '자동') + '</span>' +
      (st.micProc === true && !nat() ? '<span class="row-s">폰 소음 제거 켜짐</span>' : '') + (mc && mc.ok === false ? '<span class="row-s warn-t">최근 품질 점검에서 문제가 있었습니다.</span>' : '') +
      '<span class="row-s">' + (nat() ? '화면을 꺼도 녹음이 이어집니다.' : '수업 중에는 이 앱 화면을 켜 둡니다.') + '</span></span><button class="btn sm" data-act="micSheet">고르기·시험</button></div></div>' +
      '<div class="folds">' + fold('mic', '자세히', '', '<div class="fld"><span>녹음 구간 길이</span><div class="seg">' + [180, 300].map(function (v) { return '<button' + (seg === v ? ' class="on"' : '') + ' data-act="segSec" data-v="' + v + '" aria-pressed="' + (seg === v) + '">' + (v / 60) + '분</button>'; }).join('') + '</div><p class="hint">3분은 글이 빨리 올라오고, 5분은 서버를 덜 씁니다.</p></div>' +
        micCheckRow(mc) + '<div class="rows">' + actRow('cmpSheet', '받아쓰기 비교') + '</div>') + '</div></section>';
  }
  // 자료: 이 폰에만 있다는 말과 백업은 밖에, 어쩌다 쓰는 것은 접는다(회원이 없는 폰은 백업을 가져올 때라 펴 둔다). 파일 고르는 칸은 접는 줄 밖에 둔다: 접힌 칸 안의 것을 코드로 눌러 여는 것이 모든 폰에서 되는지 모른다
  function dataCard() {
    var apple = !nat() && !ui.saf && /iPhone|iPad|iPod/.test(str((g.navigator || {}).userAgent));   // 아이폰의 홈 화면 앱
    return '<section class="card"><div class="card-h"><h2>자료</h2><span class="right">회원 ' + S.members.length + '명 · 수업 ' + S.sessions.length + '건</span></div><div class="rows">' +
      actRow('exportData', '백업 파일 내보내기', '폰을 바꾸거나 ' + (nat() ? '앱을' : '브라우저 자료를') + ' 지우면 사라집니다. 주 1회 백업하세요.') + '</div>' +
      (ui.saf ? '<p class="hint">사파리는 7일 동안 열지 않은 앱의 자료를 지울 수 있습니다. 수업은 지금 연 이 화면에서만 하세요.</p>' : apple ? '<p class="hint">' + (NG.darkOk() ? '수업은 지금 연 이 화면에서만 하세요.' : '화면이 꺼지면 녹음이 끊깁니다. 수업은 사파리에서 하세요.') + '</p>' : '') +
      '<div class="folds">' + fold('data', '가져오기·합치기·그 밖', '', '<div class="rows">' + actRow('importData', '백업 파일 가져오기', '이 폰의 자료를 지우고 파일 내용으로 바꿉니다.') + actRow('mergeData', '백업 파일 합치기', '이 폰의 자료는 두고 파일의 것을 더합니다.') +
        actRow('tableSheet', '표로 지난 기록 가져오기', '스프레드시트의 지난 운동 기록을 넣습니다.') + actRow('oldAddr', '받은 주소로 운동일지 끄기', '앱에 주소가 없는 회원의 운동일지를 끕니다.') +
        (S.members.some(function (m) { return m.sample; }) ? actRow('sampleRemove', '샘플 회원 지우기') : actRow('sampleLoad', '샘플 회원 불러오기')) + '</div>' +
        (ui.persisted == null ? '' : '<p class="hint">저장소 보호 ' + (ui.persisted ? '켜짐' : '꺼짐') + '</p>'), !S.members.some(function (m) { return !m.sample; })) + '</div>' +
      '<input type="file" id="imp-file" accept="application/json,.json" hidden><input type="file" id="mrg-file" accept="application/json,.json" hidden></section>';
  }
  V.settings = function () {
    var st = S.set, buzz = false; try { buzz = typeof g.navigator.vibrate === 'function'; } catch (e) { }
    return topMain('설정', '<a class="btn sm" href="#/help">사용법</a>') + '<main class="page setg">' + moveCard() + bossCard() +
      '<section class="card"><label class="fld"><span>이름</span><input type="text" data-inp="set" data-k="trainer" value="' + esc(st.trainer || '') + '" maxlength="20"></label><label class="fld"><span>지점</span><input type="text" data-inp="set" data-k="branch" value="' + esc(st.branch || '') + '" maxlength="20"></label></section>' +
      '<section class="card">' + togRow('setToggle', st.autoEnd !== false, '시간이 끝나면 자동 종료', '', 'autoEnd') + togRow('setToggle', st.recOn !== false, '수업 시작 때 녹음 자동 시작', '녹음에 동의한 회원만', 'recOn') + '</section>' +
      micCard() +
      '<section class="card"><h2>녹음 끊김 알림</h2>' + togRow('setToggle', st.beep !== false, buzz ? '소리와 진동으로 알림' : '소리로 알림', '앱을 열어 두었을 때', 'beep') + al('setCard') + '</section>' +
      (nat() ? '<section class="card"><h2>이 폰</h2>' + V.natCard(ui.nat) + '</section>' : '') +
      dataCard() +
      '<section class="card folds">' + ibCard() + crmCard() + connCard() + '</section>' +
      acctCard() +
      '<section class="card"><h2>앱</h2><div class="rows">' + actRow('updateCheck', '새 버전 확인') + '</div><p class="hint">내셔널짐 PT 수업일지 v' + NG.VER + '</p></section>' +
      '</main>' + tabs('settings');
  };

  // ---------- 사용법 ----------
  // 따옴표 안의 단추 이름을 굵게. 짧은 이름은 통째로, 긴 이름은 마지막 낱말만 뒤의 토씨와 묶는다(닫는 따옴표와 토씨 사이에서 줄이 바뀐다)
  function quo(t) {
    return t.replace(/“[^”]+”[가-힣]*/g, function (q) { var e = q.indexOf('”') + 1, i = e > 11 ? q.lastIndexOf(' ', e) + 1 : 0; return (i ? '<b>' + q.slice(0, i) + '</b>' : '') + '<span class="nw"><b>' + q.slice(i, e) + '</b>' + q.slice(e) + '</span>'; });
  }
  // 한 칸에 한 가지. ol = 차례가 있는 칸(처음부터 펴 둔다)
  V.help = function () {
    var app = nat(), use = has(NG.AI, 'usage') ? tryFn(function () { return NG.AI.usage(); }, {}) : {}, crm = NG.CRM && NG.CRM.on();
    function sec(k, t, items, ol) { var g = ol ? 'ol' : 'ul'; return fold('h-' + k, t, '', '<' + g + ' class="tips">' + items.filter(Boolean).map(function (x) { return '<li>' + quo(x) + '</li>'; }).join('') + '</' + g + '>', ol); }
    return topSub('사용법', '#/settings') + '<main class="page setg"><section class="card folds">' +
      sec('flow', '수업 한 번의 흐름', ['오늘 화면에서 “50분 수업 시작”을 누르고 회원을 고릅니다. 70분, 25분, 35분은 그 아래에 있습니다. 시간을 잘못 골랐으면 수업 화면의 “더보기”에서 바꿉니다.',
        '무선 마이크를 차고 평소처럼 수업합니다. ' + (app ? '화면을 꺼도 녹음이 이어집니다.' : '폰은 화면을 켠 채 둡니다.'),
        '“녹음 중” 아래의 소리 막대가 움직이는지 가끔 봅니다. 녹음이 멈추면 화면 전체가 주황색으로 바뀝니다. “눌러서 이어가기”를 누르면 이어집니다.',
        midOn() ? '“지금까지 알아들은 운동”에 방금 한 운동이 없으면 이름을 한 번 더 말합니다.' : '',
        '시간이 끝나거나 “수업 종료”를 누르면 AI가 30초~2분 동안 정리합니다. AI 정리 칸에 나가도 된다고 적혀 있으면 화면을 끄거나 다른 앱을 써도 끝까지 됩니다.',
        '“확인할 운동”마다 “맞음”이나 “아님”을 누릅니다. 이름이나 숫자가 다르면 “고치기”를 누릅니다. 맞음으로 확인한 운동만 회원에게 나갑니다.',
        '글을 읽고 필요하면 고친 뒤 “일지 확정”을 누릅니다.',
        '운동일지 주소는 처음 한 번만 “회원에게 보내기”로 보냅니다. 그 뒤로는 확정할 때마다 그 주소에 올라갑니다.'], true) +
      sec('ai', 'AI가 찾은 운동 확인', ['카드의 숫자와, 따옴표 안에 적힌 수업 중의 말을 봅니다. 전부 맞으면 “모두 맞음”을 누릅니다.',
        '다르면 “고치기”를 누르고 맞는 운동을 말합니다. 예: “누워서 하는 밴드 골반 내회전, 15개 2세트”',
        '잘못 말했으면 “12개, 아니 15개”처럼 이어서 말합니다. 바뀔 내용을 보고 “고치고 맞음”을 누릅니다.',
        '“아님”으로 지운 운동은 다시 정리해도 나오지 않습니다.',
        '“이름 확인 필요” 카드는 “모두 맞음”으로 넘어가지 않습니다. 하나씩 눌러 주세요.',
        '횟수는 운동을 시작할 때 말한 대로 적습니다. 바꾸면 “이번에는 12개만 할게요”처럼 말합니다.',
        '숫자, 피드백, 순서는 카드의 “무게·횟수·피드백 직접 적기”에서 고칩니다.',
        '“확인이 필요한 항목”은 근거를 찾지 못한 운동입니다. 했으면 “오늘 한 운동에 추가”, 안 했으면 “지우기”를 누릅니다.']) +
      sec('rec', '녹음이 잘 되게 하려면', (app ? ['이 앱의 마이크와 알림을 허용합니다. 꺼진 것은 설정의 “설치형 앱” 줄에서 켭니다.',
        '수업을 시작한 뒤에는 화면을 꺼도 녹음이 이어집니다.',
        '통화 중이거나 다른 앱이 마이크를 쓰는 동안에는 멈춥니다. 멈춘 시간은 “녹음 공백”으로 나옵니다.'] : ['갤럭시는 크롬, 아이폰은 사파리로 엽니다. 카카오톡 안에서는 녹음이 안 될 수 있습니다.',
        '수업 중에는 화면을 켜 둡니다. 어둡게 하려면 “화면 어둡게”를 누릅니다.',
        '화면을 끄거나 다른 앱으로 넘어가면 녹음이 이어질 때도 있지만 끊길 수 있습니다.',
        '전화가 오면 그동안 멈춥니다. 수업 전에 방해금지 모드를 켜 두면 줄일 수 있습니다.',
        '멈춘 시간은 “녹음 공백”으로 나옵니다.',
        '정리하는 동안 마이크 표시가 켜져 있어도 소리는 담지 않습니다.']).concat(['인터넷이 끊기면 녹음을 폰에 보관했다가 다시 보냅니다. 3일 안에 보내지 못한 녹음' + (app ? '과 수업이 끝난 뒤의 소리는' : '은') + ' 지워집니다.',
        '녹음이 안 된 수업은 “말로 정리하기”로 채웁니다.',
        '하루에 받아쓰기 ' + esc(use.sttCap != null ? use.sttCap : '-') + '회, AI 정리 ' + esc(use.aiCap != null ? use.aiCap : '-') + '회까지 씁니다. 받아쓰기를 다 쓰면 다음 날 이어서 합니다.'])) +
      sec('mic', '무선 마이크', ['수신기를 폰에 꽂고 수업을 시작합니다. 수업 화면의 “마이크” 줄에 그 이름이 나오면 됩니다.',
        '다른 이름이 나오면 그 줄을 펴고 “마이크 바꾸기”를 누릅니다. 오늘만 폰 마이크로 하려면 거기서 폰 마이크를 고릅니다.',
        '수업 전에는 설정 → 마이크 → “고르기·시험”에서 고릅니다. 목록에 없으면 폰 마이크로 녹음됩니다.',
        '처음 쓰는 마이크는 “녹음 품질 점검(8초)”으로 소리와 받아쓴 글을 봅니다.',
        '“소리가 너무 커서 깨집니다”가 뜨면 마이크를 입에서 조금 떼어 답니다.',
        '“소리가 들어오지 않습니다”가 뜨면 송신기 전원, 음소거, 수신기를 봅니다.',
        '“녹음이 멈췄습니다”가 보이면 “눌러서 이어가기”를 누릅니다.',
        app ? '' : '“폰 소음 제거 쓰기”는 폰 마이크로 멀리서 녹음할 때만 켭니다.',
        '받아쓰기 엔진은 설정 → 마이크 → 자세히 → “받아쓰기 비교”에서 견줍니다.']) +
      sec('say', '말로 정리하기·말로 기록', ['수업이 끝난 뒤에는 검토 화면의 “말로 정리하기”를 누르고 운동, 무게·횟수, 잘된 점을 30초쯤 말합니다.',
        'AI는 이 말을 받아쓴 글보다 먼저 믿습니다.',
        '수업 중에는 “말로 기록”을 누르고 “벤치프레스 60킬로 10회 3세트”처럼 말한 뒤 “추가”를 누릅니다.',
        '말 대신 글자로 쳐도 됩니다.',
        '확정한 일지는 “일지 다시 고치기”로 열어 고칩니다. 차감은 그대로입니다.']) +
      sec('cam', '사진·영상', ['수업 화면 맨 아래의 “사진·영상”을 누르고 “사진 찍기”나 “영상 10초”를 누릅니다. 녹음을 켜 둔 채로 찍습니다. 녹음 중인지는 그 두 버튼 바로 위에 보이고, 멈췄으면 그 자리를 눌러 이어 갑니다.',
        '폰의 카메라 앱으로 찍으면 녹음이 끊길 수 있습니다.',
        '찍는 화면에 “녹음이 멈췄습니다”가 보이면 그 자리에서 누릅니다.',
        '수업이 끝나면 그때 하던 운동에 저절로 들어갑니다. 어느 운동인지 모르는 것은 “수업 사진”에 남습니다. 사진을 누르면 운동을 고를 수 있습니다.',
        '찍은 것은 회원 운동일지에도 보입니다. 찍지 않기로 한 회원은 회원 화면 아래의 “동의”를 펴고 “사진·영상 찍지 않음”을 켭니다.']) +
      sec('cnt', '수업 횟수', ['회원을 추가할 때 전체 횟수와 이미 진행한 횟수를 적습니다.', '재등록하면 회원 화면 아래의 “횟수 내역”을 펴고 “등록 추가”를 누릅니다.',
        '틀린 횟수는 “횟수 고치기”, 잘못 차감한 수업은 그 일지의 “수업 확인 됨”을 펴고 “확인 취소(차감 되돌리기)”로 고칩니다. 고친 기록은 회원 화면 아래의 “횟수 내역”에 남습니다.'].concat(!NG.Cnt.ready() ? [] : NG.Cnt.admin() ?
        ['요청은 오늘 화면과 설정 → “횟수 관리 열기”에 나옵니다. 승인하면 그 선생님이 앱을 열 때 바뀝니다.', app ? '' : '“요청 알림”을 켜 두면 앱을 닫아 두어도 알림이 옵니다. 아이폰은 홈 화면에 추가한 앱에서 켭니다.', '여러 건은 “모두 승인”으로 한꺼번에 답합니다.'] :
        ['횟수를 고치려면 대표님 승인이 필요합니다. 승인되면 이 폰에서 저절로 바뀝니다.', '잘못 보낸 요청은 회원 화면의 “요청 거두기”로 거둡니다.'],
        crm ? ['CRM 회원번호를 넣은 회원은 차감과 차감 취소를 CRM에도 보내고, 등록 횟수를 CRM에 맞춥니다.'] : [])) +
      sec('dir', '유효회원과 만료회원', ['등록한 횟수를 다 쓴 회원은 저절로 “만료회원” 폴더로 갑니다.', '재등록하면 “등록 추가”를 누릅니다. 유효회원으로 돌아옵니다.',
        '그만둔 회원은 회원 화면 맨 아래 “만료회원으로 옮기기”로 치웁니다. 기록은 남습니다.'].concat(NG.Auth.isAdmin() ?
        ['회원을 지우려면 그 회원을 열고 맨 아래 “회원 삭제”를 누릅니다. 이 버튼은 대표님 계정에만 있습니다.', '다른 선생님의 회원은 그 선생님 폰에서 대표님 계정으로 로그인해 지웁니다. 지운 뒤에는 로그아웃합니다.'] :
        ['회원 삭제는 대표님 계정에서만 됩니다. 회원이 지워 달라고 하면 대표님에게 알려 주세요.'])) +
      sec('care', '주의사항과 동의', ['회원 화면의 “수정”에서 주의사항을 적습니다. 회원 화면과 수업 화면에 늘 보입니다.', 'AI는 건강 관련 내용 기록에 동의한 회원의 주의사항만, 다음 수업 계획을 만들 때 참고합니다.', '동의를 거두려면 회원 화면 아래의 “동의”를 펴고 “동의 철회”를 누릅니다.']) +
      sec('conf', '수업 확인 방식', [['자동 확인', '동의서에 서명한 회원의 녹음한 수업은 끝나면 저절로 기록합니다. 받아쓴 글이 없으면 하지 않습니다.'], ['회원 직접 서명', '검토 화면에서 회원이 화면에 서명합니다.'],
        ['종이 서명', '종이에 서명을 받고 “종이 서명으로 기록”을 누릅니다. 동의하지 않은 회원은 이 방식으로 합니다.'], ['트레이너 확인', '서명 없이 트레이너가 확인합니다.']].map(function (x) { return '<b>' + x[0] + ':</b> ' + x[1]; })) +
      sec('ib', '인바디 자동 받기', ['지점 공용 PC에서 잰 인바디가 저절로 들어옵니다.', '인바디를 잴 때 ID나 휴대폰 칸에 회원 휴대폰 번호를 넣습니다. 번호가 같은 회원에게 들어갑니다.',
        '연락처가 비어 있는 회원은 이름으로 찾습니다. 틀리면 “다른 사람 것이면 옮기기”를 누릅니다.', '맞는 회원이 없으면 “인바디 등록” 폴더에 넣습니다. 이미 있는 회원이면 “기존 회원에게 옮기기”를 누릅니다.',
        '그 PC에 있는 지난 기록도 들어옵니다. 다른 PC에서 백업해 가져온 것도 같습니다. 이 폰에 있는 회원의 것만 받습니다. 번호를 적지 않은 회원은 이름으로 찾습니다. 한 해 안에 잰 같은 이름이 한 사람뿐이면 넣고, 아니면 회원 화면에서 묻습니다.',
        '정하지 못한 것은 오늘 화면의 인바디 대기함에서 “회원 고르기”로 고릅니다.', '저절로 들어온 기록을 지우면 다시 들어오지 않습니다.', '처음 한 번은 설정 → 인바디 자동 받기에 연결 코드(NGIB1. 로 시작)를 넣습니다. 한 폰에서만 하면 됩니다.']) +
      sec('ex', '운동 이름과 종목 기록', ['목록에 없는 운동은 “운동 추가”에서 이름을 적고 “직접 추가”를 누릅니다. 일지를 확정하면 앱이 기억합니다.',
        wordsOn() ? '그 이름은 다른 선생님 폰에도 들어갑니다. 회원 이름과 어느 회원의 수업인지는 보내지 않습니다.' : '',
        '“종목별 기록”에서 종목을 누르면 그래프와 최고 기록이 나옵니다. 주황색 점이 최고 기록을 새로 세운 날입니다.', '이름이 틀렸으면 “이름 수정”으로 고칩니다. 지난 기록까지 바꿀 수 있습니다.',
        '지난 계획은 일지에 저절로 들어가지 않습니다. “지난번에 세운 계획 보기”에서 “넣기”를 누릅니다.']) +
      (app ? sec('move', '쓰던 앱의 자료 옮기기', ['쓰던 앱의 설정에서 “백업 파일 내보내기”를 누릅니다.', '이 앱의 설정 → 자료의 “가져오기·합치기·그 밖”에서 “백업 파일 가져오기”를 누르고 그 파일을 고릅니다.', '그 뒤로는 이 앱에서만 씁니다.',
        '며칠 뒤 예전 아이콘과 폰의 “다운로드”에 남은 백업 파일을 지웁니다. 서명과 회원 자료가 들어 있습니다.'])
      : sec('home', '홈 화면에 추가', ['갤럭시는 크롬 오른쪽 위 메뉴에서 “홈 화면에 추가”를 누르고, 그 아이콘으로 엽니다.', '아이폰은 수업을 사파리에서 합니다. 홈 화면 앱은 화면이 꺼지면 녹음이 끊겨, 알림을 받는 데만 씁니다.',
        '아이폰은 사파리와 홈 화면 앱의 자료가 따로입니다. 옮기려면 백업 파일을 내보내고 가져옵니다.', '창 두 개로 동시에 열면 한쪽은 멈춥니다. 한 창에서만 쓰세요.'])) +
      sec('data', '자료 보관', ['회원과 수업 자료는 이 폰 안에 저장됩니다. 다른 폰에서는 보이지 않습니다.', '설정 → “백업 파일 내보내기”로 주 1회 파일을 받아 두세요.',
        '폰을 바꾸면 새 폰에서 “백업 파일 가져오기”를 합니다. 두 폰의 자료를 더하려면 “백업 파일 합치기”를 씁니다. 둘 다 설정 → 자료의 “가져오기·합치기·그 밖”에 있습니다.',
        '<b>저장 서버에 올라가는 것:</b> <ul><li>' + ['운동일지 주소를 보낸 회원의 확정한 수업 최근 ' + L.LOG_MAX + '개', '수업 중에 찍은 사진·영상(주소를 아는 사람만 열람)'].concat(NG.Cnt.ready() ? '횟수를 고치거나 되돌린 기록(회원 이름, 바뀐 횟수, 이유. 대표님만 보고 열두 달 뒤 지워짐)' : [], lookOn() ? '일지 확인 기록(' + L.CONSENT_VER + '판 동의서에 서명한 회원은 이름을 뺀 받아쓴 글과 일지, 그 밖의 회원은 녹음 상태를 나타내는 숫자. 인바디 PC의 상태도 함께. 대표님과 AI가 보고 30일 뒤 지워짐)' : [], jobOn() ? '앱을 나가도 이어서 정리하려고 잠시 맡기는, 이름을 뺀 받아쓴 글(' + L.CONSENT_VER + '판 동의서에 서명한 회원만. 정리가 끝나면 바로, 늦어도 이틀 안에 지워짐)' : [], wordsOn() ? '선생님들이 새로 쓴 운동 이름과 잘못 들린 운동 이름(어느 회원의 수업인지는 적지 않음)' : []).join('.</li><li>') + '.</li></ul>',
        '인바디 자동 받기를 켜면 잰 사람의 이름, 휴대폰 번호, 측정값이 로그인한 모든 선생님 폰에 들어가고, 저장 서버에도 잠근 채 60일 동안 있습니다. 지난 기록은 회원과 이름이나 번호가 같은 사람의 것만 올라갑니다. 한 폰에서 지워도 다른 곳에는 남습니다.',
        '폰을 잃어버렸으면 설정 → 자료의 “가져오기·합치기·그 밖”을 펴고 “받은 주소로 운동일지 끄기”에 회원이 받은 주소를 넣습니다.']) +
      sec('login', '로그인', ['처음에는 이름을 누르고 비밀번호를 정합니다.', NG.Auth.isAdmin() ? '비밀번호를 잊은 선생님은 설정 맨 위의 “선생님 비밀번호 초기화”로 풉니다.' : '비밀번호를 잊으면 대표님에게 말하세요. 초기화하면 새로 정합니다.',
        '한 번 로그인하면 30일 동안 다시 묻지 않습니다.', '10번 틀리면 10분 동안 로그인할 수 없습니다.', '바꾸려면 설정 → 로그인 → “비밀번호 바꾸기”를 누릅니다. 다른 폰의 로그인은 풀립니다.', '한 폰은 한 선생님만 쓰세요. 로그아웃해도 이 폰의 자료는 남습니다.']) +
      '</section></main>';
  };

  // ---------- 종목 상세 ----------
  // 날짜별 그래프. 선만 그림이고 점과 글은 자리(%)로 놓는다: 좁은 폰에서도 글씨가 줄지 않는다. 점이 붙을 만큼 많으면 선과 마지막 점(최고 기록)만 그린다
  function exChart(rows, unit, what) {
    var n = rows.length, line = n > 40, vs = rows.map(function (r) { return r.v; }), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), rg = mx - mn;
    var at = rows.map(function (r, i) { return [n === 1 ? 50 : Math.round(i * 1000 / (n - 1)) / 10, rg ? Math.round((mx - r.v) * 1000 / rg) / 10 : 50]; }), d = function (i) { return dOf(rows[i].at); }, v = function (x) { return U.fnum(x) + unit; };
    return '<div class="xc' + (n > 16 ? ' xc-m' : '') + '" role="img" aria-label="' + (what ? what + ' ' : '') + '그래프. ' + d(0) + ' ' + v(vs[0]) + '에서 ' + d(n - 1) + ' ' + v(vs[n - 1]) + '까지">' +
      '<span class="xc-t">' + v(mx) + '</span>' + (rg ? '<span class="xc-t lo">' + v(mn) + '</span>' : '') +
      '<div class="xc-p' + (rg ? '' : ' flat') + '"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="xc-line" points="' + at.map(function (p) { return p.join(','); }).join(' ') + '"/></svg>' +
      at.map(function (p, i) { return line && !rows[i].pr && i < n - 1 ? '' : '<i class="xc-dot' + (rows[i].pr ? ' pr' : '') + (i === n - 1 ? ' last' : '') + '" style="left:' + p[0] + '%;top:' + p[1] + '%"></i>'; }).join('') + '</div>' +
      '<span class="xc-d">' + d(0) + '</span><span class="xc-d end">' + d(n - 1) + '</span></div>';
  }
  V.exDetail = function (m, name) {
    var X = NG.XI, all = L.exHistory(M.sessionsOf(m.id), name), back = ui.exBack || '#/member/' + m.id;
    if (!all.length) return topSub(esc(name), back, '', esc(m.name)) + '<main class="page"><section class="card"><p class="sub">완료한 기록이 없습니다.</p><a class="btn tonal" href="' + back + '">돌아가기</a></section></main>';
    var last = all[all.length - 1], part = last.part || '기타', nm = last.name || name;
    var cnt = {}, kind = 'w'; all.forEach(function (r) { cnt[r.kind] = (cnt[r.kind] || 0) + 1; });
    if (!cnt.w) kind = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    var rows = all.filter(function (r) { return r.kind === kind; }), unit = L.kindUnit(kind);
    var best = null; rows.forEach(function (r) { if (!best || r.v > best.v) best = r; });
    var shown = rows.slice(-30), eq = X.eqTag(nm, part, kind === 'w' ? true : last.unit === 'rep' ? false : null).replace(/<[^>]*>/g, '');
    var cell = function (t, r) { return '<div class="stat"><span class="stat-v">' + U.fnum(r.v) + '<small>' + unit + '</small></span><span class="stat-l"><b>' + t + '</b> ' + r.label.split(' × ').slice(1).concat(dOf(r.at)).join(' · ') + '</span></div>'; };
    var html = topSub(esc(nm), back, '<button class="btn ghost sm" data-act="renameEx" data-mid="' + m.id + '" data-name="' + esc(nm) + '" data-part="' + esc(part) + '">이름 수정</button>', [esc(m.name), esc(part), eq].filter(Boolean).join(' · '));
    html += '<main class="page xd"><section class="card"><div class="stat-row wide">' + (best === rows[rows.length - 1] ? cell('최고 · 최근', best) : cell('최고', best) + cell('최근', rows[rows.length - 1])) + '</div></section>';
    html += '<section class="card"><h2>날짜별 ' + (kind === 'w' ? '무게' : kind === 'r' ? '횟수' : '시간') + '</h2>' +
      (rows.length > 1 ? exChart(shown, unit, '날짜별 기록') + (shown.some(function (r) { return r.pr; }) ? '<p class="xc-k"><i class="xc-dot pr"></i>최고 기록을 새로 세운 날</p>' : '') + (rows.length > shown.length ? '<p class="hint">최근 30회만 그렸습니다.</p>' : '')
        : '<p class="empty">두 번째 기록부터 그래프가 나옵니다.</p>') + '</section>';
    return html + '<section class="card"><h2>기록 전체</h2><div class="rows">' + all.slice().reverse().map(function (r) {
      return '<a class="row nr" href="#/review/' + r.sid + '"><span class="row-main"><span class="row-t">' + dOf(r.at) + '</span>' + (r === best && all.length > 1 ? '<span class="nr-w">최고 기록</span>' : '') + (r.imp ? '<span class="nr-s">옮긴 기록</span>' : '') + '</span><span class="row-r">' + str(r.text || r.label).split(', ').map(function (t) { return '<span>' + bigNum(t) + '</span>'; }).join(' ') + '</span></a>';
    }).join('') + '</div></section></main>';
  };

  V.notFound = function () { return topSub('찾을 수 없음', '#/') + '<main class="page"><section class="card"><p class="empty">이 화면의 자료를 찾지 못했습니다.</p><div class="btn-row"><a class="btn tonal" href="#/">오늘 화면으로</a></div></section></main>'; };
  NG.F = NG.F || {}; NG.F.views = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
