/* 내셔널짐 PT 수업일지 — 회원이 보는 리포트 화면
   내용은 주소의 # 뒤에 담겨 오며 서버로 보내지 않는다. 주소에서 온 값은 모두 글자로만 다룬다. */
(function (g) {
  'use strict';
  var U = g.NG.U, esc = U.esc;
  function str(v, n) { return (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, n || 600) : ''; }
  function arr(v, n) { return Array.isArray(v) ? v.slice(0, n || 40) : []; }
  function num(v) { if (v == null || v === '') return null; v = Number(v); return isFinite(v) ? v : null; }
  function ts(v) { v = num(v); return v && v > 946684800000 && v < 4102444800000 ? v : null; }
  function card(title, inner) { return inner ? '<section class="card"><h2>' + title + '</h2>' + inner + '</section>' : ''; }
  function list(items) { items = arr(items, 20).map(function (x) { return str(x, 300); }).filter(Boolean); return items.length ? '<ul class="list">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  var XI = g.NG.XI || null;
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
  function sessionHtml(d, opt) {
    opt = opt || {};
    var st = ts(d.d), en = ts(d.e), no = num(d.no), tot = num(d.tot);
    var mins = st && en && en > st ? Math.round((en - st) / 60000) : 0;
    var meta = st ? U.ymdw(st) + ' ' + U.hm(st) + (en ? '–' + U.hm(en) : '') : '';
    var ex = arr(d.ex, 30).filter(function (r) { return Array.isArray(r) && str(r[0]); });
    var imp = num(d.imp) === 1;
    var h = opt.noHero ? '' : '<section class="hero"><p class="kind">' + (imp ? '지난 수업 기록' : 'PT 수업 리포트') + '</p><h1>' + esc(str(d.n, 30)) + ' 회원님</h1><p class="meta">' + esc(meta) + '</p></section>';
    var tiles = [];
    if (no) tiles.push('<div class="stat"><b>' + no + (tot ? '<small>/ ' + tot + '</small>' : '') + '</b><span>회차</span></div>');
    if (mins) tiles.push('<div class="stat"><b>' + mins + '<small>분</small></b><span>수업 시간</span></div>');
    if (ex.length) tiles.push('<div class="stat"><b>' + ex.length + '<small>개</small></b><span>오늘 한 운동</span></div>');
    if (tiles.length) h += '<section class="tiles n' + tiles.length + '">' + tiles.join('') + '</section>';
    if (str(d.sm)) h += card('오늘 수업 요약', '<p class="sum">' + esc(str(d.sm, 1200)) + '</p>');
    var vo = kg(d.vo);
    if (ex.length) h += card(imp ? '그날 한 운동' : '오늘 한 운동', '<ul class="ex">' + ex.map(function (r) {
      var part = str(r[1], 12), wt = r[6] === 1 ? true : r[6] === 0 ? false : null, pr = str(r[4], 40), v = kg(r[5]);
      return '<li><span class="ex-h">' + (XI ? XI.badge(part || '기타', 24) : '') + '<span class="ex-n">' + esc(str(r[0], 60)) + '</span>' + (part ? '<span class="tag">' + esc(part) + '</span>' : '') + (XI ? XI.eqTag(str(r[0], 60), part, wt) : '') +
        (pr ? '<span class="tag pr">최고 기록 · 이전 ' + esc(pr) + '</span>' : '') + '</span>' +
        '<span class="ex-s">' + esc(str(r[2], 200)) + (v ? '<span class="ex-v">볼륨 ' + esc(v) + '</span>' : '') + '</span>' + (str(r[3]) ? '<span class="ex-m">' + esc(str(r[3], 200)) + '</span>' : '') + mediaHtml(r[7]) + '</li>';
    }).join('') + '</ul>' + (vo ? '<p class="vol"><b>총 볼륨(참고용) ' + esc(vo) + '</b><span>완료한 세트의 무게 × 횟수를 더한 값입니다. 맨몸·시간 운동은 빠집니다.</span></p>' : '') +
      '<p class="hint">종목 앞 그림은 주로 쓰는 부위, 회색 꼬리표는 쓰는 기구입니다. “최고 기록”은 이 앱에 남은 지난 기록보다 무게나 횟수가 늘었다는 뜻입니다.</p>');
    h += card('코칭 포인트', list(d.cp));
    if (str(d.cd)) h += card('회원 상태', '<p class="sum">' + esc(str(d.cd, 600)) + '</p>');
    h += card('숙제', list(d.hw));
    if (d.np && typeof d.np === 'object') {
      var it = arr(d.np.it, 20).filter(function (r) { return Array.isArray(r) && str(r[0]); });
      if (it.length) h += card('다음 수업 계획', (str(d.np.f) ? '<p class="focus">초점: ' + esc(str(d.np.f, 120)) + '</p>' : '') + '<ol class="plan">' + it.map(function (r) { return '<li><b>' + esc(str(r[0], 60)) + '</b><span>' + esc(str(r[1], 80)) + '</span>' + (str(r[2]) ? '<em class="why">' + esc(str(r[2], 120)) + '</em>' : '') + '</li>'; }).join('') + '</ol>');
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
    root.innerHTML = d.t === 's' ? sessionHtml(d) : periodHtml(d);
    foot.innerHTML = '<p><b>내셔널짐' + (str(d.br) ? ' ' + esc(str(d.br, 24)) : '') + '</b>' + (str(d.tr) ? ' · 담당 트레이너 ' + esc(str(d.tr, 20)) : '') + '</p><p>이 링크를 가진 사람은 누구나 내용을 볼 수 있습니다. 다른 사람에게 전달할 때 주의해 주세요.</p>';
    try { document.title = str(d.n, 30) + ' 회원님 ' + (d.t === 's' ? '수업 리포트' : '운동 리포트') + ' · 내셔널짐'; } catch (e) { }
  }
  g.NG.RP = { sessionHtml: sessionHtml, periodHtml: periodHtml, notice: notice, str: str, arr: arr, num: num, ts: ts };
  // 운동일지 화면(log.html)은 이 파일의 그리기만 빌려 쓴다
  if (!g.NG_LOG_PAGE) {
    g.addEventListener('hashchange', main);
    main();
  }
})(typeof window !== 'undefined' ? window : globalThis);
