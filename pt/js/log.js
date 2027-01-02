/* 내셔널짐 PT 수업일지 — 회원 전용 운동일지 화면
   주소 하나에 확정한 수업이 계속 올라간다. 회원에게 알림은 보내지 않고, 다시 열었을 때 바뀐 것이 있으면 작게 알려 준다.
   ?i=<주소 id> 또는 /log/<주소 id> 로 열면 저장 서버에서 읽고, # 뒤에 내용이 담겨 오면(앱의 미리보기) 그것을 그린다.
   서버에서 온 값은 모두 글자로만 다룬다. */
(function (g) {
  'use strict';
  var NG = g.NG, U = NG.U, RP = NG.RP, esc = U.esc;
  var ID_RE = /^[A-Za-z0-9_-]{22,64}$/;
  var lastLoad = 0;

  function rid() {
    var m = /\/log\/([A-Za-z0-9_-]{22,64})\/?$/.exec(location.pathname || '');
    if (m) return m[1];
    var q = ''; try { q = new URLSearchParams(location.search).get('i') || ''; } catch (e) { }
    return ID_RE.test(q) ? q : '';
  }
  function dataUrl(id) {
    var b = String(((g.APP_CONFIG || {}).R2_WORKER_URL) || '').replace(/\/+$/, '');
    return b ? b + '/ptr/' + id + '.json' : '';
  }
  function seenGet(id) { try { return Number(g.localStorage.getItem('ngpt_seen_' + id)) || 0; } catch (e) { return 0; } }
  function seenSet(id, v) { try { g.localStorage.setItem('ngpt_seen_' + id, String(v)); } catch (e) { } }
  function when(d) { var st = RP.ts(d.d); return st ? U.ymdw(st) + ' ' + U.hm(st) : ''; }
  function no(d) { var n = RP.cnt(d.no), t = RP.cnt(d.tot); return n ? n + '회차' + (t ? ' / ' + t + '회' : '') : (RP.num(d.imp) === 1 ? '지난 기록' : ''); }
  function exCount(d) { return RP.exRows(d).length; }

  // 작은 꺾은선(축 없음). 숫자가 2개 이상일 때만 그린다
  function spark(vals) {
    var v = RP.arr(vals, 60).filter(function (x) { return typeof x === 'number' && isFinite(x); }).slice(-8);
    if (v.length < 2) return '';
    var W = 72, H = 26, P = 4, mn = Math.min.apply(null, v), mx = Math.max.apply(null, v), span = mx - mn;
    var pts = v.map(function (x, i) {
      var px = P + (W - 2 * P) * i / (v.length - 1), py = span > 0 ? H - P - (H - 2 * P) * (x - mn) / span : H / 2;
      return [Math.round(px * 10) / 10, Math.round(py * 10) / 10];
    });
    var last = pts[pts.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true" focusable="false">' +
      '<polyline points="' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' ') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.6" fill="currentColor"/></svg>';
  }
  // 대표가 승인해서 고친 횟수(st.fx = [때, 전체·진행 앞, 전체·진행 뒤]). 석 달 동안 보인다
  function fixHtml(fx, now) {
    fx = RP.arr(fx, 5); var at = RP.ts(fx[0]), n = function (i) { return Math.max(0, Math.round(Number(fx[i]) || 0)); };
    if (!at || now - at > 90 * 86400000) return '';
    var l = [['진행', 2, 4], ['전체', 1, 3]].filter(function (k) { return n(k[1]) !== n(k[2]); }).map(function (k) { return k[0] + ' ' + n(k[1]) + '회 → ' + n(k[2]) + '회'; });
    return l.length ? '<p class="st-fx">' + esc(RP.md(at, now)) + '에 횟수를 바로잡았습니다. ' + l.join(', ') + '</p>' : '';
  }
  // 누적 기록 카드. st = { done, tot, m4, since, fx, parts:[[부위, 세트]], lifts:[[이름, 단위, 처음, 최근, 횟수, [값…]]] } — 모두 없어도 된다
  function statsHtml(st, now) {
    if (!st || typeof st !== 'object' || Array.isArray(st)) return '';
    var done = RP.cnt(st.done), tot = RP.cnt(st.tot), m4 = RP.cnt(st.m4), since = RP.ts(st.since);
    var lifts = RP.arr(st.lifts, 5).filter(function (r) { return Array.isArray(r) && RP.str(r[0]).trim() && (RP.str(r[2]).trim() || RP.str(r[3]).trim()); });
    var parts = RP.arr(st.parts, 6).filter(function (r) { return Array.isArray(r) && RP.str(r[0]).trim() && RP.cnt(r[1]); });
    if (!done && !lifts.length && !parts.length) return '';
    var h = '';
    if (done) {
      var meta = [m4 ? '<span>최근 4주 <b>' + m4 + '회</b></span>' : '', since ? '<span>' + esc(RP.md(since, now)) + '부터</span>' : ''].join('');
      h += '<p class="st-no"><b>' + done + '</b><em>회차 진행</em>' + (tot ? '<small>/ ' + tot + '회</small>' : '') + '</p>' +
        (tot && tot >= done ? RP.bar(done / tot) : '') + (meta ? '<p class="st-meta">' + meta + '</p>' : '') + fixHtml(st.fx, now);
    }
    if (lifts.length) {
      h += '<h3>주요 운동 변화</h3><ul class="lifts">' + lifts.map(function (r) {
        var a = RP.str(r[2], 24).trim(), b = RP.str(r[3], 24).trim(), n = RP.cnt(r[4]);
        var chg = a && b && a !== b ? '<i>' + esc(a) + '</i><u>→</u><b>' + esc(b) + '</b>' : '<b>' + esc(b || a) + '</b>';
        return '<li><span class="lf-n">' + esc(RP.str(r[0], 60).trim()) + '</span><span class="lf-v">' + chg + (n && n > 1 ? '<small>' + n + '회 기록</small>' : '') + '</span>' + spark(r[5]) + '</li>';
      }).join('') + '</ul>';
    }
    if (parts.length) {
      var mx = 1; parts.forEach(function (r) { if (RP.cnt(r[1]) > mx) mx = RP.cnt(r[1]); });
      h += '<h3>최근 4주 운동 부위</h3>' + parts.map(function (r) {
        return '<div class="hbar w"><span class="l">' + esc(RP.str(r[0], 12).trim()) + '</span><span class="t"><i style="width:' + Math.round(RP.cnt(r[1]) / mx * 100) + '%"></i></span><span class="v">' + RP.cnt(r[1]) + '<small>세트</small></span></div>';
      }).join('');
    }
    return '<section class="card st"><h2>누적 기록</h2>' + h + '</section>';
  }

  // 화면 본문(글자로 돌려준다). opt: { preview, seen, id, now }
  function html(d, opt) {
    opt = opt || {};
    if (!d || typeof d !== 'object') d = {};
    var ss = RP.arr(d.ss, 40).filter(function (x) { return x && typeof x === 'object' && RP.ts(x.d); });
    var up = RP.ts(d.up), seen = opt.seen || 0;
    var stats = statsHtml(d.st, opt.now || up || Date.now());
    var h = '<section class="hero">' + (opt.preview ? '<p class="pv">미리보기 · 회원은 받은 주소에서 이 화면을 봅니다</p>' : '') +
      '<p class="kind">PT 운동일지</p><h1>' + esc(RP.str(d.n, 30)) + ' 회원님</h1>' +
      '<p class="meta">' + (up ? '마지막 업데이트 ' + esc(U.ymdw(up) + ' ' + U.hm(up)) : '') + '</p>' +
      '</section>' +
      (!opt.preview && seen && up && up > seen ? '<section class="upd-bar"><b>새 레슨 기록이 올라왔습니다</b><span>' + (ss[0] ? esc(when(ss[0])) + ' 수업' : '') + '</span></section>' : '') +
      (opt.preview ? '' : guideHtml(opt.id)) + stats;
    if (!ss.length) h += '<section class="card"><p class="sum">아직 올라온 수업이 없습니다. 수업이 끝나면 이 주소에 기록이 올라갑니다.</p></section>';
    else {
      var isNew = function (x) { return !opt.preview && seen && RP.ts(x.d) > seen; };
      h += '<div class="sec-h"><span>최근 수업' + (isNew(ss[0]) ? '<span class="new">새 기록</span>' : '') + '</span><b>' + esc(when(ss[0])) + '</b></div>';
      // 누적 기록 카드가 회차를 크게 보여 줄 때는 수업 안의 회차 칸을 작게 그린다
      h += RP.sessionHtml(ss[0], { noHero: true, compact: !!stats });
      if (ss.length > 1) {
        h += '<section class="card past"><h2>지난 수업 ' + (ss.length - 1) + '회</h2>' + ss.slice(1).map(function (x) {
          var c = exCount(x), meta = [no(x), c ? '운동 ' + c + '개' : '', RP.isEmpty(x) ? '기록 없음' : ''].filter(Boolean).join(' · ');
          return '<details><summary><b>' + esc(RP.ts(x.d) ? U.ymdw(RP.ts(x.d)) : '') + (isNew(x) ? '<span class="new">새 기록</span>' : '') + '</b><span>' + esc(meta) + '</span></summary><div class="inner">' + RP.sessionHtml(x, { noHero: true, compact: true }) + '</div></details>';
        }).join('') + '</section>';
      }
    }
    return h;
  }
  function footHtml(d) {
    return '<p><b>내셔널짐' + (RP.str(d.br) ? ' ' + esc(RP.str(d.br, 24)) : '') + '</b>' + (RP.str(d.tr) ? ' · 담당 트레이너 ' + esc(RP.str(d.tr, 20)) : '') + '</p>' +
      '<p>수업이 끝나면 이 주소의 내용이 새 기록으로 바뀝니다. 따로 알림은 가지 않습니다.</p>' +
      '<p>이 주소를 가진 사람은 누구나 내용을 볼 수 있습니다. 다른 사람에게 전달하지 마세요.</p>';
  }
  function show(d, opt) {
    var root = document.getElementById('rp'), foot = document.getElementById('rp-foot'), br = document.getElementById('rp-br');
    root.innerHTML = html(d, opt);
    br.textContent = RP.str(d.br, 24);
    foot.innerHTML = footHtml(d);
    try { document.title = RP.str(d.n, 30) + ' 회원님 PT 운동일지 · 내셔널짐'; } catch (e) { }
  }
  // 카카오톡 등 앱 안에서 열렸을 때 바깥 브라우저로 열기, 홈 화면에 추가 안내(홈 화면에서 연 경우에는 보이지 않는다)
  function inApp() { var ua = (g.navigator && navigator.userAgent) || ''; return /KAKAOTALK/i.test(ua) ? 'kakao' : /NAVER\(inapp|Line\/|FBAN|FBAV|Instagram/i.test(ua) ? 'other' : ''; }
  function standalone() { try { return !!(g.navigator.standalone || (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches)); } catch (e) { return false; } }
  function ios() { var ua = (g.navigator && navigator.userAgent) || ''; return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && g.navigator && navigator.maxTouchPoints > 1); }
  function hidden(id) { try { return g.localStorage.getItem('ngpt_a2hs_' + (id || 'x')) === '1'; } catch (e) { return false; } }
  function guideHtml(id) {
    if (standalone() || hidden(id)) return '';
    var ia = inApp();
    var steps = ia === 'kakao'
      ? '<p>카카오톡 안에서는 홈 화면에 둘 수 없습니다. 아래 단추로 ' + (ios() ? '사파리' : '크롬') + '에서 연 뒤 다음 순서로 추가하세요.</p><button class="g-btn" data-g="ext">' + (ios() ? '사파리' : '기본 브라우저') + '로 열기</button>'
      : ia ? '<p>오른쪽 위 메뉴의 “다른 브라우저로 열기”로 연 뒤 다음 순서로 추가하세요.</p>' : '';
    var how = ios()
      ? '<ol><li>사파리 아래쪽 공유 단추(네모에 위쪽 화살표)를 누릅니다.</li><li>“홈 화면에 추가”를 누르고 오른쪽 위 “추가”를 누릅니다.</li></ol>'
      : '<ol><li>크롬은 오른쪽 위 ⋮, 삼성 인터넷은 아래쪽 ≡ 단추를 누릅니다.</li><li>“홈 화면에 추가”(또는 “앱 설치”)를 누릅니다.</li></ol>';
    return '<section class="a2hs" id="a2hs"><b>홈 화면에 추가해 두세요</b><p>한 번 추가해 두면 링크를 다시 찾지 않아도 됩니다. 수업이 끝날 때마다 이 화면이 새 기록으로 바뀝니다.</p>' + steps + how +
      '<button class="g-x" data-g="hide">다음에 보기</button></section>';
  }
  function onGuide(ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-g]') : null; if (!t) return;
    var k = t.getAttribute('data-g');
    if (k === 'ext') { try { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); } catch (e) { } }
    if (k === 'hide') { try { g.localStorage.setItem('ngpt_a2hs_' + (rid() || 'x'), '1'); } catch (e) { } var a = document.getElementById('a2hs'); if (a) a.remove(); }
  }
  function fail(t, b) { document.getElementById('rp').innerHTML = RP.notice(t, b); document.getElementById('rp-foot').innerHTML = ''; }

  async function main() {
    var h = location.hash.replace(/^#/, '');
    if (h) {
      try { var p = await U.unpackReport(h); if (p && p.t === 'm') { show(p, { preview: true }); return; } } catch (e) { }
      fail('미리보기를 열지 못했습니다', '앱에서 미리보기를 다시 열어 주세요.'); return;
    }
    var id = rid(), url = id ? dataUrl(id) : '';
    if (!url) { fail('운동일지 주소가 올바르지 않습니다', '받은 주소를 처음부터 끝까지 복사해 다시 열어 주세요.'); return; }
    var res;
    try { res = await fetch(url, { cache: 'no-store', credentials: 'omit' }); }
    catch (e) { fail('운동일지를 열지 못했습니다', '인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요.'); return; }
    if (res.status === 404) { fail('운동일지가 없습니다', '주소가 꺼졌거나 잘못되었습니다. 담당 트레이너에게 문의해 주세요.'); return; }
    if (!res.ok) { fail('운동일지를 열지 못했습니다', '잠시 뒤 다시 열어 주세요.'); return; }
    var d;
    try { var tx = await res.text(); if (tx.length > 3000000) throw new Error('big'); d = JSON.parse(tx); } catch (e) { d = null; }
    if (!d || typeof d !== 'object' || d.t !== 'm') { fail('운동일지를 열지 못했습니다', '내용을 읽지 못했습니다. 담당 트레이너에게 문의해 주세요.'); return; }
    lastLoad = Date.now();
    try { show(d, { seen: seenGet(id), id: id }); }
    catch (e) { fail('운동일지를 열지 못했습니다', '내용을 읽지 못했습니다. 담당 트레이너에게 문의해 주세요.'); return; }
    var up = RP.ts(d.up); if (up) seenSet(id, up);
  }
  NG.LOG = { main: main, rid: rid, html: html, statsHtml: statsHtml, spark: spark, footHtml: footHtml };
  // 화면이 없는 곳(검사)에서는 그리기 함수만 내놓는다
  if (typeof document !== 'undefined') {
    document.addEventListener('click', onGuide);
    // 열어 둔 화면으로 돌아오면 1분이 지났을 때 다시 읽는다
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !location.hash && lastLoad && Date.now() - lastLoad > 60000) main(); });
    g.addEventListener('hashchange', main);
    main();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
})(typeof window !== 'undefined' ? window : globalThis);
