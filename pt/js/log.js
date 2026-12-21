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
  function no(d) { var n = RP.num(d.no), t = RP.num(d.tot); return n ? n + '회차' + (t ? ' / ' + t + '회' : '') : (RP.num(d.imp) === 1 ? '지난 기록' : ''); }
  function exCount(d) { return RP.arr(d.ex, 30).filter(function (r) { return Array.isArray(r) && RP.str(r[0]); }).length; }

  function show(d, opt) {
    var root = document.getElementById('rp'), foot = document.getElementById('rp-foot'), br = document.getElementById('rp-br');
    var ss = RP.arr(d.ss, 40).filter(function (x) { return x && typeof x === 'object' && RP.ts(x.d); });
    var up = RP.ts(d.up), seen = opt.seen || 0;
    var h = '<section class="hero">' + (opt.preview ? '<p class="pv">미리보기 · 회원은 받은 주소에서 이 화면을 봅니다</p>' : '') +
      '<p class="kind">PT 운동일지</p><h1>' + esc(RP.str(d.n, 30)) + ' 회원님</h1>' +
      '<p class="meta">' + (up ? '마지막 업데이트 ' + esc(U.ymdw(up) + ' ' + U.hm(up)) : '') + '</p>' +
      '</section>' +
      (!opt.preview && seen && up && up > seen ? '<section class="upd-bar"><b>새 레슨 기록이 올라왔습니다</b><span>' + (ss[0] ? esc(when(ss[0])) + ' 수업' : '') + '</span></section>' : '') +
      (opt.preview ? '' : guideHtml(opt.id));
    if (!ss.length) h += '<section class="card"><p class="sum">아직 올라온 수업이 없습니다. 수업이 끝나면 이 주소에 기록이 올라갑니다.</p></section>';
    else {
      var isNew = function (x) { return !opt.preview && seen && RP.ts(x.d) > seen; };
      h += '<div class="sec-h"><span>최근 수업' + (isNew(ss[0]) ? '<span class="new">새 기록</span>' : '') + '</span><b>' + esc(when(ss[0])) + '</b></div>';
      h += RP.sessionHtml(ss[0], { noHero: true });
      if (ss.length > 1) {
        h += '<section class="card past"><h2>지난 수업 ' + (ss.length - 1) + '회</h2>' + ss.slice(1).map(function (x) {
          var c = exCount(x), meta = [no(x), c ? '운동 ' + c + '개' : ''].filter(Boolean).join(' · ');
          return '<details><summary><b>' + esc(RP.ts(x.d) ? U.ymdw(RP.ts(x.d)) : '') + (isNew(x) ? '<span class="new">새 기록</span>' : '') + '</b><span>' + esc(meta) + '</span></summary><div class="inner">' + RP.sessionHtml(x, { noHero: true }) + '</div></details>';
        }).join('') + '</section>';
      }
    }
    root.innerHTML = h;
    br.textContent = RP.str(d.br, 24);
    foot.innerHTML = '<p><b>내셔널짐' + (RP.str(d.br) ? ' ' + esc(RP.str(d.br, 24)) : '') + '</b>' + (RP.str(d.tr) ? ' · 담당 트레이너 ' + esc(RP.str(d.tr, 20)) : '') + '</p>' +
      '<p>수업이 끝나면 이 주소의 내용이 새 기록으로 바뀝니다. 따로 알림은 가지 않습니다.</p>' +
      '<p>이 주소를 가진 사람은 누구나 내용을 볼 수 있습니다. 다른 사람에게 전달하지 마세요.</p>';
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
  document.addEventListener('click', onGuide);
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
    show(d, { seen: seenGet(id), id: id });
    var up = RP.ts(d.up); if (up) seenSet(id, up);
  }
  // 열어 둔 화면으로 돌아오면 1분이 지났을 때 다시 읽는다
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !location.hash && lastLoad && Date.now() - lastLoad > 60000) main(); });
  g.addEventListener('hashchange', main);
  NG.LOG = { main: main, rid: rid };
  main();
})(typeof window !== 'undefined' ? window : globalThis);
