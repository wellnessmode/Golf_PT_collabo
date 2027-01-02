/* 내셔널짐 PT 수업일지 — 회원이 보는 리포트 화면
   내용은 주소의 # 뒤에 담겨 오며 서버로 보내지 않는다. 주소에서 온 값은 모두 글자로만 다룬다.
   어느 칸이든 없을 수 있다: 예전에 보낸 링크(칸이 4~8개인 줄, hl·fb·prev 없음)도 늘 이 코드로 열린다.
   차례: 표지(이름 · 날짜 · 회차) → 요약 → 잘한 점 → 숙제 → 운동 → 코칭 포인트 → 몸 상태. 볼륨은 회원이 뜻을 모르는 숫자라 그리지 않는다.
   제목에 "오늘"을 쓰지 않는다: 며칠 뒤에도 열고, 운동일지에서는 지난 수업도 같은 모양으로 펼쳐 본다. */
(function (g) {
  'use strict';
  var U = g.NG.U, esc = U.esc;
  function str(v, n) { return (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, n || 600) : ''; }
  function arr(v, n) { return Array.isArray(v) ? v.slice(0, n || 40) : []; }
  function num(v) { if (v == null || v === '') return null; v = Number(v); return isFinite(v) ? v : null; }
  function ts(v) { v = num(v); return v && v > 946684800000 && v < 4102444800000 ? v : null; }
  // 회차·횟수처럼 세는 값: 1 이상의 정수만
  function cnt(v) { v = num(v); return v && v >= 1 && v < 100000 ? Math.floor(v) : null; }
  function lines(v, n, len) { return arr(v, n || 20).map(function (x) { return str(x, len || 300).trim(); }).filter(Boolean); }
  function card(title, inner, cls) { return inner ? '<section class="card' + (cls ? ' ' + cls : '') + '"><h2>' + title + '</h2>' + inner + '</section>' : ''; }
  // 잘한 점의 첫 줄은 큰 글씨로 보인다. 그 줄이 길면 벽처럼 보이므로 다른 줄과 같은 크기(lo)로 둔다
  function list(items, cls) { items = lines(items, 20, 300); return items.length ? '<ul class="list' + (cls ? ' ' + cls : '') + '">' + items.map(function (x, i) { return '<li' + (cls === 'good' && !i && x.length > 60 ? ' class="lo"' : '') + '>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  // 날짜 앞에 적을 해. 기준 때(ref)와 같은 해이거나 열 달 안이면 적지 않는다: 1월에 연 일지의 12월 수업은 해가 없어도 안다
  function yr(v, ref) { var y = new Date(v).getFullYear(); return ref && (new Date(ref).getFullYear() === y || Math.abs(ref - v) < 300 * 86400000) ? '' : y + '년 '; }
  // 'M월 D일'
  function md(v, ref) { var d = new Date(v); return yr(v, ref) + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  // 가운데서 갈라지면 안 되는 글(날짜, 시각, 숫자와 단위) 한 덩이
  function nb(x) { return '<span class="nb">' + x + '</span>'; }
  // 줄이 모자라면 문장 사이에서 나뉘게
  function ln(l) { return l.map(function (x) { return '<span class="ln">' + x + '</span>'; }).join(' '); }
  // '12월 21일 월요일'과 '19:00–19:50'. 표지는 기준 때가 없으므로 늘 해부터 적는다
  function day(v, ref) { return nb(yr(v, ref) + U.dayk(v)); }
  function when(st, en, ref) { return st ? day(st, ref) + ' ' + nb(U.hm(st) + (en > st && U.hm(en) !== U.hm(st) ? '–' + U.hm(en) : '')) : ''; }
  // 이어진 막대(0~1)
  function bar(ratio) { ratio = num(ratio); var p = Math.max(0, Math.min(100, Math.round((ratio || 0) * 100))); return '<span class="bar"><i style="width:' + p + '%"></i></span>'; }
  // 표지의 큰 숫자 하나와 그 옆의 글. 넘치면 U.fit 이 숫자만 줄인다. two: 옆의 글을 두 줄로 쌓는다. kern: 1·7 로 끝나면 숫자 오른쪽이 비어 보여 그만큼 당긴다
  function big(n, unit, more, two) {
    return '<p class="st-no fit' + (two ? ' two' : '') + '"><b class="fit-n' + (/[17]$/.test(n) ? ' kern' : '') + '">' + n + '</b><span class="st-of"><em>' + unit + '</em>' + (more ? '<small>' + more + '</small>' : '') + '</span></p>';
  }
  // 진행한 회차: 리포트와 운동일지에서 가장 먼저 보일 것. 60회까지는 수업 한 번에 선 하나, 그보다 많으면 이어진 막대
  function round(no, tot) {
    if (!no) return '';
    var h = big(no, '회차', tot ? (no > 99 ? nb : String)('/ ' + tot + '회') : '', no > 99), i, s = '';
    if (!tot || no > tot) return h;
    if (tot > 60) return h + bar(no / tot);
    for (i = 1; i <= tot; i++) s += i <= no ? '<i class="on"></i>' : '<i></i>';
    return h + '<div class="ticks' + (tot > 30 ? ' dense' : '') + '" role="img" aria-label="' + tot + '회 중 ' + no + '회">' + s + '</div>';
  }
  // 표지: 이름 → 그 밑의 글 몇 줄(subs) → 큰 숫자(more)
  function cover(name, subs, more) {
    name = str(name, 30).trim();
    return '<section class="hero"><h1>' + (name ? esc(name) + ' ' : '') + '회원님</h1>' + subs.filter(Boolean).map(function (x) { return '<p class="meta">' + x + '</p>'; }).join('') + more + '</section>';
  }
  function notice(t, b) { return '<section class="hero"><h1>' + esc(t) + '</h1><p class="meta">' + ln(esc(b).replace(/\. /g, '.\n').split('\n')) + '</p></section>'; }
  // 세트 글("40kg × 12회 × 3세트", "8kg × 12회, 8kg × 10회")을 읽기 좋게 나눈다. 글자는 그대로다.
  // 숫자와 단위는 갈라지지 않고, 줄이 모자라면 × 가 다음 줄 앞으로 간다. lg: 숫자만 크게, 세트마다 한 줄
  function sets(t, lg) {
    var f = lg ? function (x) { return x.split(/(\d+(?:[.,]\d+)*)/).map(function (y, i) { return i % 2 ? '<b>' + y + '</b>' : esc(y).replace(/^×/, '<i>×</i>').replace(/([^\s>])\s+$/, '$1\u2002'); }).join(''); } : esc;
    return t.split(/,\s+/).map(function (s, i, a) {
      var c = i < a.length - 1 ? (lg ? '<i class="cm">,</i>' : ',') : '', w = s.split(/\s+(?=×)/);
      s = w.map(function (x, k) { x = f(x) + (k === w.length - 1 ? c : ''); return w[k].length > 16 ? x : nb(x); }).join(' ');
      return lg ? '<span class="ds">' + s + '</span>' : s;
    }).join(' ');
  }
  // 이름 … 달라진 만큼 / 처음 → 최근. 기간 리포트의 두 목록이 함께 쓴다
  function change(name, a, b, unit) {
    var d = Math.round((b - a) * 10) / 10;
    return '<li><span class="lf-n">' + esc(name) + '</span><span class="lf-c">' + (d ? (d > 0 ? '+' : '−') + Math.abs(d) + unit : '그대로') + '</span><span class="lf-v">' + (d ? '<i>' + a + unit + '</i><u>→</u>' : '') + '<b>' + b + unit + '</b></span></li>';
  }

  // 사진·영상: 키 모양이 맞는 것만, 저장 서버 주소(설정 파일)에 붙여 보여 준다
  var MKEY = /^ptm\/[A-Za-z0-9_-]{8,64}\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9_-]{1,80}\.(jpg|mp4|webm)$/;
  function mediaBase() { var b = String(((g.APP_CONFIG || {}).R2_WORKER_URL) || '').replace(/\/+$/, ''); return /^https:\/\/[A-Za-z0-9.-]+$/.test(b) ? b : ''; }
  function mediaHtml(list, n) {
    var b = mediaBase(); if (!b) return '';
    var out = arr(list, n || 6).filter(function (x) { return Array.isArray(x) && MKEY.test(String(x[0])); }).map(function (x) {
      var u = esc(b + '/' + x[0]);
      return x[1] === 'v' ? '<video class="mm" src="' + u + '#t=0.1" controls playsinline preload="metadata"></video>' : '<a class="mm" href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt="운동 사진" loading="lazy"></a>';
    });
    return out.length ? '<span class="ex-mm">' + out.join('') + '</span>' : '';
  }

  // 종목 줄 = [이름, 부위, 세트 요약, 메모, 이전 최고, 볼륨, 무게 1·0, 사진·영상, 피드백, 지난번]. 이름이 있는 줄만 쓴다
  function exRows(d) { return arr(d && d.ex, 30).filter(function (r) { return Array.isArray(r) && str(r[0]).trim(); }); }
  // 피드백 칸 [잘된 점, 다음에 신경 쓸 점, [자세 포인트…]]. 셋 다 비면 null
  function fbOf(v) {
    if (!Array.isArray(v)) return null;
    var w = str(v[0], 400).trim(), f = str(v[1], 400).trim(), c = lines(v[2], 8, 200);
    return w || f || c.length ? { w: w, f: f, c: c } : null;
  }
  // 지난번 칸 [세트 요약, 그 수업 시각]. 오늘과 같은 내용이면 보여 주지 않는다. 시각은 그리지 않는다: 날짜까지 쓰면 좁은 폰에서 두 줄이 된다
  function prevOf(v, cur) { var t = Array.isArray(v) ? str(v[0], 200).trim() : ''; return t && t !== cur ? t : ''; }
  function exHtml(r) {
    var name = str(r[0], 60).trim(), part = str(r[1], 12).trim(), pr = str(r[4], 40).trim();
    var s = str(r[2], 200).trim(), note = str(r[3], 300).trim(), fb = fbOf(r[8]), pv = prevOf(r[9], s);
    var h = '<li><span class="ex-h"><span class="ex-n">' + esc(name) + '</span>' + (part ? '<span class="tag">' + esc(part) + '</span>' : '') + '</span>';
    // 숫자 없이 "했다"만 확인한 종목은 세트 줄을 그리지 않는다
    if (s) h += '<span class="ex-s">' + sets(s, true) + '</span>';
    if (pr) h += '<span class="ex-b">최고 기록 · 이전 ' + nb(esc(pr)) + '</span>';
    if (pv) h += '<span class="ex-p">지난번 ' + sets(pv) + '</span>';
    if (fb) {
      h += '<span class="fb">' +
        (fb.w ? '<span class="fb-r"><span class="fb-l">잘된 점</span><span class="fb-t">' + esc(fb.w) + '</span></span>' : '') +
        (fb.f ? '<span class="fb-r"><span class="fb-l">다음에 신경 쓸 점</span><span class="fb-t">' + esc(fb.f) + '</span></span>' : '') +
        (fb.c.length ? '<span class="fb-r"><span class="fb-l">자세 포인트</span><span class="fb-t cues">' + fb.c.map(function (x) { return '<span class="cue">' + esc(x) + '</span>'; }).join('') + '</span></span>' : '') +
        '</span>';
    }
    if (note) h += '<span class="ex-m">' + esc(note) + '</span>';
    return h + mediaHtml(r[7]) + '</li>';
  }
  // 수업 확인과 시간만 남은 수업인지(가져온 지난 기록은 빼고 본다)
  function isEmpty(d) {
    if (!d || typeof d !== 'object') return true;
    if (num(d.imp) === 1) return false;
    return !str(d.sm).trim() && !mediaHtml(d.sh, 30) && !lines(d.hl).length && !exRows(d).length && !lines(d.cp).length && !lines(d.hw).length && !str(d.cd).trim();
  }
  var EMPTY_CARD = '<section class="card quiet"><p class="sum">수업 시간만 기록된 수업입니다.</p></section>';

  // opt.noHero: 표지 없이(운동일지 안에서 쓸 때. 회차는 운동일지의 표지에 있다)
  function sessionHtml(d, opt) {
    if (!d || typeof d !== 'object') d = {};
    var ex = exRows(d), sm = str(d.sm, 1200).trim(), cd = str(d.cd, 600).trim();
    var h = opt && opt.noHero ? '' : cover(d.n, [when(ts(d.d), ts(d.e))], round(cnt(d.no), cnt(d.tot)));
    if (sm) h += card('수업 요약', '<p class="sum">' + esc(sm) + '</p>');
    h += card('잘한 점', list(d.hl, 'good'), 'hl') + card('숙제', list(d.hw, 'todo'), 'hw');
    if (ex.length) h += card('운동 ' + ex.length + '개', '<ul class="ex">' + ex.map(exHtml).join('') + '</ul>', 'exs');
    // 어느 운동인지 정하지 않고 찍은 것
    h += card('수업 사진' + (arr(d.sh, 30).some(function (x) { return x && x[1] === 'v'; }) ? '·영상' : ''), mediaHtml(d.sh, 30), 'shots');
    h += card('코칭 포인트', list(d.cp));
    if (cd) h += card('몸 상태', '<p class="sum">' + esc(cd) + '</p>');
    if (isEmpty(d)) h += EMPTY_CARD;
    // 다음 수업 계획(np)은 회원에게 보이지 않는다(2.2.4). 예전에 보낸 리포트에 들어 있어도 그리지 않는다
    return h;
  }

  function periodHtml(d) {
    var from = ts(d.from), to = ts(d.to), wk = cnt(d.wk), m = Math.max(0, Math.round(num(d.min) || 0)), h, rows;
    var hm = m ? '모두 ' + [m >= 60 ? Math.floor(m / 60) + '시간' : '', m % 60 ? m % 60 + '분' : ''].filter(Boolean).join(' ') : '';
    h = cover(d.n, ['최근 ' + (wk ? wk + '주 ' : '') + '운동 리포트', from && to ? nb(md(from)) + ' ~ ' + nb(md(to, new Date(to).getFullYear() === new Date(from).getFullYear() ? to : 0)) : ''], big(cnt(d.cnt) || 0, '회 수업', hm, true));
    if (str(d.txt).trim()) h += card('트레이너 총평', '<p class="sum">' + esc(str(d.txt, 2000).trim()) + '</p>');
    if (d.ib && typeof d.ib === 'object' && d.ib.a && d.ib.b) {
      rows = [['체중', 'w', 'kg'], ['골격근량', 's', 'kg'], ['체지방률', 'f', '%'], ['인바디 점수', 'sc', '점']].map(function (f) {
        var a = num(d.ib.a[f[1]]), b = num(d.ib.b[f[1]]); return a == null || b == null ? '' : change(f[0], a, b, f[2]);
      }).join('');
      var day = [d.ib.a.d, d.ib.b.d].map(function (x) { x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str(x, 10)); return x ? new Date(+x[1], x[2] - 1, +x[3]).getTime() : 0; });
      if (rows) h += card('인바디 변화', (day[0] && day[1] ? '<p class="hint">' + nb(md(day[0], to || day[1])) + ' → ' + nb(md(day[1], to || day[1])) + '</p>' : '') + '<ul class="lifts">' + rows + '</ul>');
    }
    // 처음과 최근 무게가 둘 다 있는 운동만: 맨몸·시간 운동은 견줄 무게가 없다
    rows = arr(d.ex, 12).map(function (r) {
      var a = Array.isArray(r) ? num(r[1]) : 0, b = a ? num(r[2]) : 0; return a && b && str(r[0]).trim() ? change(str(r[0], 60).trim(), a, b, 'kg') : '';
    }).join('');
    if (rows) h += card('주요 운동 무게 변화', '<ul class="lifts">' + rows + '</ul>');
    return h + card('부위별 세트 수', parts(d.parts, 12));
  }
  // 부위마다 세트 수와 막대
  function parts(list, n) {
    list = arr(list, n).filter(function (r) { return Array.isArray(r) && str(r[0]).trim() && cnt(r[1]); });
    var mx = list.reduce(function (a, r) { return Math.max(a, cnt(r[1])); }, 1);
    return list.map(function (r) { return '<div class="hbar w"><span class="l">' + esc(str(r[0], 12).trim()) + '</span><span class="t"><i style="width:' + Math.round(cnt(r[1]) / mx * 100) + '%"></i></span><span class="v">' + cnt(r[1]) + '<small>세트</small></span></div>'; }).join('');
  }

  // 표지 맨 윗줄: 지점과 담당 트레이너
  function head(d) {
    var br = document.getElementById('rp-br'), tr = document.getElementById('rp-tr'), t = str(d && d.tr, 20).trim();
    if (br) br.textContent = str(d && d.br, 24).trim();
    if (tr) tr.textContent = t ? '담당 ' + t : '';
  }
  // 표지의 큰 숫자가 넘치면 줄인다: 그린 바로 뒤, 글꼴이 실린 뒤, 폭이 바뀐 뒤
  function fit() {
    if (!document.querySelectorAll) return;
    U.fit(document);
    if (document.fonts && document.fonts.status === 'loading') document.fonts.ready.then(function () { U.fit(document); });
  }

  async function main() {
    var root = document.getElementById('rp'), foot = document.getElementById('rp-foot');
    var h = location.hash.replace(/^#/, '');
    foot.innerHTML = ''; head(null);
    if (!h) { root.innerHTML = notice('리포트 내용이 없습니다', '받은 링크를 처음부터 끝까지 복사해 다시 열어 주세요.'); return; }
    var d;
    try { d = await U.unpackReport(h); }
    catch (e) {
      root.innerHTML = notice('리포트를 열지 못했습니다', typeof DecompressionStream === 'undefined' ? '이 브라우저에서는 열 수 없습니다. 크롬이나 사파리 최신 버전으로 열어 주세요.' : '링크가 잘렸을 수 있습니다. 담당 트레이너에게 다시 받으세요.');
      return;
    }
    if (!d || typeof d !== 'object' || (d.t !== 's' && d.t !== 'p')) { root.innerHTML = notice('리포트를 열지 못했습니다', '알 수 없는 형식입니다. 담당 트레이너에게 다시 받으세요.'); return; }
    try { root.innerHTML = d.t === 's' ? sessionHtml(d) : periodHtml(d); }
    catch (e) { root.innerHTML = notice('리포트를 열지 못했습니다', '내용을 읽지 못했습니다. 담당 트레이너에게 다시 받으세요.'); return; }
    head(d); fit();
    foot.innerHTML = '<p>' + ln(['링크를 가진 사람은 누구나 볼 수 있습니다.', '다른 사람에게 보내지 마세요.']) + '</p>';
    try { document.title = str(d.n, 30) + ' 회원님 ' + (d.t === 's' ? '수업 리포트' : '운동 리포트') + ' · 내셔널짐'; } catch (e) { }
  }
  g.NG.RP = { sessionHtml: sessionHtml, periodHtml: periodHtml, cover: cover, round: round, parts: parts, nb: nb, ln: ln, day: day, when: when, head: head, fit: fit, notice: notice, str: str, arr: arr, num: num, ts: ts, cnt: cnt, md: md, exRows: exRows, isEmpty: isEmpty, main: main };
  // 운동일지 화면(log.html)은 이 파일의 그리기만 빌려 쓴다. 화면이 없는 곳(검사)에서는 그리기 함수만 내놓는다
  if (typeof document !== 'undefined') {
    g.addEventListener('resize', fit);
    if (!g.NG_LOG_PAGE) { g.addEventListener('hashchange', main); main(); }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = g.NG;
})(typeof window !== 'undefined' ? window : globalThis);
