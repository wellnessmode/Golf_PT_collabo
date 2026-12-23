/* 내셔널짐 PT 수업일지 — 회원이 보는 리포트 화면
   내용은 주소의 # 뒤에 담겨 오며 서버로 보내지 않는다. 주소에서 온 값은 모두 글자로만 다룬다.
   2.0.0: 종목마다 피드백(잘된 점·다음에 신경 쓸 점·자세 포인트)과 지난번 기록, 오늘 잘한 점을 보여 준다.
   새 칸은 모두 있어도 되고 없어도 된다. 예전 링크(칸 7~8개짜리 줄, hl·fb·prev 없음)도 그대로 열린다. */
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
  function list(items, cls) { items = lines(items, 20, 300); return items.length ? '<ul class="list' + (cls ? ' ' + cls : '') + '">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  // 'M월 D일'. 기준 날짜(그 수업 날)와 해가 다르면 해를 붙인다
  function md(v, ref) {
    var d = new Date(v), y = d.getFullYear(), ry = new Date(ref || Date.now()).getFullYear();
    return (y !== ry ? y + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  // 얇은 진행 막대(0~1)
  function bar(ratio) { ratio = num(ratio); var p = Math.max(0, Math.min(100, Math.round((ratio || 0) * 100))); return '<span class="bar"><i style="width:' + p + '%"></i></span>'; }
  var XI = g.NG.XI || null;
  // 그림은 정해 둔 부위·이름 규칙으로만 고른다. 이상한 값이 와도 화면이 멈추지 않게 감싼다
  function badge(part) { try { return XI ? XI.badge(part || '기타', 24) : ''; } catch (e) { return ''; } }
  function eqTag(name, part, wt) { try { return XI ? XI.eqTag(name, part, wt) : ''; } catch (e) { return ''; } }
  function kg(v) { v = num(v); return v && v > 0 ? Math.round(v).toLocaleString('ko-KR') + 'kg' : ''; }
  function delta(cur, prev, unit) {
    cur = num(cur); prev = num(prev); if (cur == null || prev == null) return '-';
    var d = Math.round((cur - prev) * 10) / 10;
    return d === 0 ? '변화 없음' : (d > 0 ? '+' : '') + d + (unit || '');
  }
  function notice(t, b) { return '<section class="hero"><p class="kind">내셔널짐 리포트</p><h1>' + esc(t) + '</h1><p class="meta">' + esc(b) + '</p></section>'; }

  // 사진·영상: 키 모양이 맞는 것만, 저장 서버 주소(설정 파일)에 붙여 보여 준다
  var MKEY = /^ptm\/[A-Za-z0-9_-]{8,64}\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9_-]{1,80}\.(jpg|mp4|webm)$/;
  function mediaBase() { var b = String(((g.APP_CONFIG || {}).R2_WORKER_URL) || '').replace(/\/+$/, ''); return /^https:\/\/[A-Za-z0-9.-]+$/.test(b) ? b : ''; }
  function mediaHtml(list) {
    var b = mediaBase(); if (!b) return '';
    var out = arr(list, 6).filter(function (x) { return Array.isArray(x) && MKEY.test(String(x[0])); }).map(function (x) {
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
  // 지난번 칸 [세트 요약, 그 수업 시각]. 오늘과 같은 내용이면 보여 주지 않는다
  function prevOf(v, cur) {
    if (!Array.isArray(v)) return null;
    var t = str(v[0], 200).trim();
    return t && t !== cur ? { t: t, at: ts(v[1]) } : null;
  }
  function exHtml(r, ref) {
    var name = str(r[0], 60).trim(), part = str(r[1], 12).trim(), wt = r[6] === 1 ? true : r[6] === 0 ? false : null, pr = str(r[4], 40).trim(), v = kg(r[5]);
    var sets = str(r[2], 200).trim(), note = str(r[3], 300).trim(), fb = fbOf(r[8]), pv = prevOf(r[9], sets);
    var h = '<li><span class="ex-h">' + badge(part) + '<span class="ex-n">' + esc(name) + '</span>' + (part ? '<span class="tag">' + esc(part) + '</span>' : '') + eqTag(name, part, wt) +
      (pr ? '<span class="tag pr">최고 기록 · 이전 ' + esc(pr) + '</span>' : '') + '</span>';
    // 숫자 없이 "했다"만 확인한 종목은 세트 줄을 그리지 않는다
    if (sets) h += '<span class="ex-s">' + esc(sets) + (v ? '<span class="ex-v">볼륨 ' + esc(v) + '</span>' : '') + '</span>';
    if (pv) h += '<span class="ex-p">지난번' + (pv.at ? '(' + esc(md(pv.at, ref)) + ')' : '') + ' ' + esc(pv.t) + '</span>';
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
    return !str(d.sm).trim() && !lines(d.hl).length && !exRows(d).length && !lines(d.cp).length && !lines(d.hw).length && !str(d.cd).trim();
  }
  var EMPTY_CARD = '<section class="card quiet"><h2>수업 기록</h2><p class="sum">이 수업은 수업 확인과 수업 시간만 기록되었습니다.</p></section>';

  // opt.noHero: 이름 머리 없이(운동일지 안에서 쓸 때) · opt.compact: 회차 칸을 다른 칸과 같은 크기로
  function sessionHtml(d, opt) {
    opt = opt || {};
    if (!d || typeof d !== 'object') d = {};
    var st = ts(d.d), en = ts(d.e), no = cnt(d.no), tot = cnt(d.tot);
    var mins = st && en && en > st ? Math.round((en - st) / 60000) : 0;
    var meta = st ? U.ymdw(st) + ' ' + U.hm(st) + (en ? '–' + U.hm(en) : '') : '';
    var ex = exRows(d);
    var imp = num(d.imp) === 1;
    var h = opt.noHero ? '' : '<section class="hero"><p class="kind">' + (imp ? '지난 수업 기록' : 'PT 수업 리포트') + '</p><h1>' + esc(str(d.n, 30)) + ' 회원님</h1><p class="meta">' + esc(meta) + '</p></section>';
    // 진행한 회차를 가장 크게 보여 준다
    var tiles = [], big = !!no && !opt.compact;
    if (no) tiles.push(big
      ? '<div class="stat no"><span>진행 회차</span><b>' + no + '<em>회차</em>' + (tot ? '<small>/ ' + tot + '회</small>' : '') + '</b>' + (tot && tot >= no ? bar(no / tot) : '') + '</div>'
      : '<div class="stat"><span>진행 회차</span><b>' + no + (tot ? '<small>/ ' + tot + '회</small>' : '<small>회차</small>') + '</b></div>');
    if (mins) tiles.push('<div class="stat"><span>수업 시간</span><b>' + mins + '<small>분</small></b></div>');
    if (ex.length) tiles.push('<div class="stat"><span>' + (imp ? '그날 한 운동' : '오늘 한 운동') + '</span><b>' + ex.length + '<small>개</small></b></div>');
    if (tiles.length) h += '<section class="tiles n' + tiles.length + (big ? ' big' : '') + '">' + tiles.join('') + '</section>';
    if (str(d.sm).trim()) h += card('오늘 수업 요약', '<p class="sum">' + esc(str(d.sm, 1200).trim()) + '</p>');
    h += card(imp ? '그날 잘한 점' : '오늘 잘한 점', list(d.hl, 'good'));
    var vo = kg(d.vo);
    if (ex.length) h += card(imp ? '그날 한 운동' : '오늘 한 운동', '<ul class="ex">' + ex.map(function (r) { return exHtml(r, st); }).join('') + '</ul>' +
      (vo ? '<p class="vol"><b>총 볼륨(참고용) ' + esc(vo) + '</b><span>완료한 세트의 무게 × 횟수를 더한 값입니다. 맨몸·시간 운동은 빠집니다.</span></p>' : '') +
      '<p class="hint">종목 앞 그림은 주로 쓰는 부위, 회색 꼬리표는 쓰는 기구입니다. “최고 기록”은 이 앱에 남은 지난 기록보다 무게나 횟수가 늘었다는 뜻입니다.</p>', 'exs');
    h += card('코칭 포인트', list(d.cp));
    if (str(d.cd).trim()) h += card('회원 상태', '<p class="sum">' + esc(str(d.cd, 600).trim()) + '</p>');
    h += card('숙제', list(d.hw, 'todo'));
    if (isEmpty(d)) h += EMPTY_CARD;
    if (d.np && typeof d.np === 'object') {
      var it = arr(d.np.it, 20).filter(function (r) { return Array.isArray(r) && str(r[0]); }), fo = str(d.np.f, 120).trim();
      if (it.length || fo) h += card('다음 수업 계획', (fo ? '<p class="focus">초점: ' + esc(fo) + '</p>' : '') + (!it.length ? '' : '<ol class="plan">' + it.map(function (r) { return '<li><b>' + esc(str(r[0], 60)) + '</b><span>' + esc(str(r[1], 80)) + '</span>' + (str(r[2]) ? '<em class="why">' + esc(str(r[2], 120)) + '</em>' : '') + '</li>'; }).join('') + '</ol>'));
    }
    return h;
  }

  function periodHtml(d) {
    var from = ts(d.from), to = ts(d.to), wk = num(d.wk);
    var h = '<section class="hero"><p class="kind">최근 ' + (wk || '') + '주 운동 리포트</p><h1>' + esc(str(d.n, 30)) + ' 회원님</h1><p class="meta">' + (from && to ? U.ymdw(from) + ' ~ ' + U.ymdw(to) : '') + '</p></section>';
    h += '<section class="card"><div class="stats"><div class="stat"><span>수업</span><b>' + (num(d.cnt) || 0) + '<small>회</small></b></div><div class="stat"><span>수업 시간</span><b>' + (num(d.min) || 0) + '<small>분</small></b></div><div class="stat"><span>총 볼륨(참고용)</span><b>' + (num(d.vol) || 0).toLocaleString() + '<small>kg</small></b></div></div></section>';
    if (str(d.txt)) h += card('트레이너 총평', '<p class="sum">' + esc(str(d.txt, 2000)) + '</p>');
    var parts = arr(d.parts, 12).filter(function (r) { return Array.isArray(r) && str(r[0]) && num(r[1]) > 0; });
    if (parts.length) {
      var mx = 1; parts.forEach(function (r) { if (num(r[1]) > mx) mx = num(r[1]); });
      h += card('부위별 세트 수', parts.map(function (r) { return '<div class="hbar"><span class="l">' + esc(str(r[0], 12)) + '</span><span class="t"><i style="width:' + Math.round(num(r[1]) / mx * 100) + '%"></i></span><span class="v">' + num(r[1]) + '</span></div>'; }).join(''));
    }
    var ex = arr(d.ex, 12).filter(function (r) { return Array.isArray(r) && str(r[0]); });
    if (ex.length) h += card('주요 운동 무게 변화', '<div class="tbl-wrap"><table><thead><tr><th>운동</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' + ex.map(function (r) {
      var a = num(r[1]), b = num(r[2]);
      return '<tr><td>' + esc(str(r[0], 60)) + '</td><td>' + (a ? a + 'kg' : '-') + '</td><td>' + (b ? b + 'kg' : '-') + '</td><td>' + (a && b ? delta(b, a, 'kg') : '-') + '</td></tr>';
    }).join('') + '</tbody></table></div>');
    if (d.ib && typeof d.ib === 'object' && d.ib.a && d.ib.b) {
      var rows = [['체중', 'w', 'kg'], ['골격근량', 's', 'kg'], ['체지방률', 'f', '%'], ['인바디 점수', 'sc', '점']].filter(function (f) { return num(d.ib.a[f[1]]) != null && num(d.ib.b[f[1]]) != null; });
      if (rows.length) h += card('인바디 변화', '<p class="hint" style="margin:0 0 6px">' + esc(str(d.ib.a.d, 10)) + ' → ' + esc(str(d.ib.b.d, 10)) + '</p><div class="tbl-wrap"><table><thead><tr><th>항목</th><th>처음</th><th>최근</th><th>변화</th></tr></thead><tbody>' + rows.map(function (f) {
        return '<tr><td>' + f[0] + '</td><td>' + num(d.ib.a[f[1]]) + f[2] + '</td><td>' + num(d.ib.b[f[1]]) + f[2] + '</td><td>' + delta(d.ib.b[f[1]], d.ib.a[f[1]], f[2]) + '</td></tr>';
      }).join('') + '</tbody></table></div>');
    }
    return h;
  }

  async function main() {
    var root = document.getElementById('rp'), foot = document.getElementById('rp-foot'), br = document.getElementById('rp-br');
    var h = location.hash.replace(/^#/, '');
    foot.innerHTML = ''; br.textContent = '';
    if (!h) { root.innerHTML = notice('리포트 내용이 없습니다', '받은 링크를 처음부터 끝까지 복사해 다시 열어 주세요.'); return; }
    var d;
    try { d = await U.unpackReport(h); }
    catch (e) {
      root.innerHTML = notice('리포트를 열지 못했습니다', typeof DecompressionStream === 'undefined' ? '이 브라우저에서는 열 수 없습니다. 크롬이나 사파리 최신 버전으로 열어 주세요.' : '링크가 중간에 잘렸을 수 있습니다. 담당 트레이너에게 링크를 다시 받아 주세요.');
      return;
    }
    if (!d || typeof d !== 'object' || (d.t !== 's' && d.t !== 'p')) { root.innerHTML = notice('리포트를 열지 못했습니다', '알 수 없는 형식입니다. 담당 트레이너에게 링크를 다시 받아 주세요.'); return; }
    br.textContent = str(d.br, 24);
    try { root.innerHTML = d.t === 's' ? sessionHtml(d) : periodHtml(d); }
    catch (e) { root.innerHTML = notice('리포트를 열지 못했습니다', '내용을 읽지 못했습니다. 담당 트레이너에게 링크를 다시 받아 주세요.'); return; }
    foot.innerHTML = '<p><b>내셔널짐' + (str(d.br) ? ' ' + esc(str(d.br, 24)) : '') + '</b>' + (str(d.tr) ? ' · 담당 트레이너 ' + esc(str(d.tr, 20)) : '') + '</p><p>이 링크를 가진 사람은 누구나 내용을 볼 수 있습니다. 다른 사람에게 전달할 때 주의해 주세요.</p>';
    try { document.title = str(d.n, 30) + ' 회원님 ' + (d.t === 's' ? '수업 리포트' : '운동 리포트') + ' · 내셔널짐'; } catch (e) { }
  }
  g.NG.RP = { sessionHtml: sessionHtml, periodHtml: periodHtml, notice: notice, str: str, arr: arr, num: num, ts: ts, cnt: cnt, lines: lines, md: md, bar: bar, exRows: exRows, isEmpty: isEmpty, main: main };
  // 운동일지 화면(log.html)은 이 파일의 그리기만 빌려 쓴다. 화면이 없는 곳(검사)에서는 그리기 함수만 내놓는다
  if (!g.NG_LOG_PAGE && typeof document !== 'undefined') {
    g.addEventListener('hashchange', main);
    main();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = g.NG;
})(typeof window !== 'undefined' ? window : globalThis);
