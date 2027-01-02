/* 내셔널짐 PT 수업일지 — 설치형 앱 안의 녹음.
   설치형 PT 앱(갤럭시·아이폰)이 넣어 준 window.NGNative 가 있을 때만 rec.js 위에 덧씌운다. 없으면 이 파일은 아무것도 바꾸지 않는다.
   - 수업 전체 녹음은 폰의 녹음기가 한다. 화면이 꺼져도, 다른 앱을 써도, 이 페이지가 잠들어도 소리는 폰에 계속 쌓인다.
   - 이 페이지는 깨어 있을 때마다 쌓인 소리를 구간으로 잘라 받아, 지금까지와 같은 길(대기열 → 저장소 → 서버)로 넘긴다.
   - 구간이 이 폰의 저장소에 정말 들어간 뒤에만 폰의 소리를 지우게 한다(free). 저장하지 못하면 지우지 않고 나중에 다시 받는다.
   - 시험 녹음·마이크 창·점검·알림음, 수업 녹음이 꺼져 있을 때의 말로 기록은 지금처럼 rec.js 가 한다.
   약속은 native/README.md 에 있다. 소리는 16비트 · 16,000Hz · 한 채널이고 자리(off)와 길이(len)는 모두 샘플 수다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};

  var RATE = 16;              // 1ms 에 샘플 16개
  var WIN = 4000;             // 소리 크기를 재는 토막 0.25초(rec.js 가 소리를 재는 간격과 같다)
  var READ = 480000;          // 한 번에 읽을 수 있는 소리 30초(약속의 한도)
  var BORDER_MS = 3000;       // 이만큼 넘게 끊긴 곳에서는 구간을 나눈다. 더 짧게 끊긴 것은 한 구간으로 두고 mutedMs 에 적는다
  var CUT_MIN_MS = 1500;      // 끊기면서 남은 토막이 이보다 짧으면 받아쓰기로 넘기지 않는다(rec.js 와 같은 값)
  var END_MIN_MS = 500;       // 녹음을 끈 자리의 마지막 토막이 이보다 짧으면 넘기지 않는다
  var QUIET_MS = 180000;      // 예정 시각이 지난 뒤 말소리가 이만큼 끊겼다가 다시 들리면, 수업은 끊긴 자리에서 끝난 것으로 본다
  var STILL_MS = 120000;      // 예정 시각이 지났고 마지막 말소리가 이보다 오래됐으면 수업은 그때 끝난 것이다(app.js 의 TALK_MS 와 같은 값)
  var EARLY_MS = 300000;      // 예정 종료를 이만큼 앞둔 때부터는 말소리가 길게 끊겼다가 다시 들리면 다음 회원의 말일 수 있다
  var LAG_MS = 90000;         // 예정 종료 앞에서 길게 끊겼다가 다시 들린 말소리가 예정 시각을 넘겨 이어지는지는 이만큼 지나서 본다
  var HOLD_MS = 600000;       // 예정 시각 무렵의 소리를 듣지 못했을 때(통화 · 꺼진 녹음기) 끝내지 않고 기다리거나 묻는 한도: 예정 종료 뒤 이만큼까지
  var FAINT = 0.0015;         // 이보다 작은 소리는 말로 보지 않는다. 폰을 1미터쯤 떨어뜨려 두면 말소리가 0.004 안팎으로 녹음된다
  var PART = 786432;          // 파일과 자료의 사본을 한 번에 이만큼씩 주고받는다(바이트)

  // ---- 계산만 하는 함수들(시험할 수 있게 NG.RecN._t 로 내놓는다) ----
  function num(x) { x = Number(x); return isFinite(x) && x > 0 ? x : 0; }
  // 폰이 준 표시(몇 번째 샘플이 몇 시에 들어왔는지)를 차례대로 세운다. 같은 자리에 둘이 있으면 뒤의 시각을 쓰고, 켬 · 이어짐 표시를 남긴다
  function marksOf(list) {
    var out = [], i, p, m, l = (Array.isArray(list) ? list : []).filter(function (x) { return x && Number(x.o) >= 0 && Number(x.t) > 0; }).map(function (x) { return { o: Math.floor(Number(x.o)), t: Number(x.t), k: x.k === 'start' || x.k === 'back' ? x.k : 'sync' }; });
    l.sort(function (a, b) { return a.o - b.o || a.t - b.t; });
    for (i = 0; i < l.length; i++) {
      m = l[i]; p = out[out.length - 1];
      if (!p || p.o !== m.o) { out.push(m); continue; }
      p.t = m.t;
      if (m.k === 'start' || (m.k === 'back' && p.k === 'sync')) p.k = m.k;
    }
    return out;
  }
  // o번째 샘플이 들어온 때(ms). 표시가 없으면 0
  function tOf(marks, o) {
    var m = null, i;
    for (i = 0; i < marks.length; i++) { if (marks[i].o <= o || !m) m = marks[i]; else break; }
    return m ? m.t + (o - m.o) / RATE : 0;
  }
  // o번째 샘플 바로 앞에서 끝나는 소리가 끝난 때. 끊긴 자리에서는 tOf 와 끊긴 시간만큼 다르다
  function tEnd(marks, o) { return o > 0 ? tOf(marks, o - 1) + 1 / RATE : tOf(marks, 0); }
  // t(ms)에 들어온 샘플의 자리. 끊겨 있던 때를 주면 다시 이어진 첫 샘플
  function oOf(marks, t) {
    var i, m, n, o;
    if (!marks.length) return 0;
    if (t <= marks[0].t) return marks[0].o;
    for (i = 0; i < marks.length; i++) {
      m = marks[i]; n = marks[i + 1]; o = m.o + Math.round((t - m.t) * RATE);
      if (!n) return Math.max(m.o, o);
      if (t < n.t) return Math.min(Math.max(m.o, o), n.o);
    }
    return 0;
  }
  // from 뒤로 소리가 비어 있던 곳들. from 은 이번에 녹음을 켠 자리다: 그 자리의 '켬'은 일부러 켠 것이라 공백이 아니고, 그 뒤의 '켬'은 녹음기가 죽었다 살아난 것이다
  function gapsOf(marks, from) {
    var l = [], i, m, p, ms;
    for (i = 1; i < marks.length; i++) {
      m = marks[i]; p = marks[i - 1];
      if (m.k === 'sync' || m.o < from || (m.o === from && m.k === 'start')) continue;
      ms = m.t - (p.t + (m.o - p.o) / RATE);
      if (ms > 0) l.push({ o: m.o, t: m.t - ms, ms: ms });
    }
    return l;
  }
  // 그 합. at 을 주면 그때까지만 센다
  function gapSum(marks, from, at) { return gapsOf(marks, from).reduce(function (a, x) { return a + Math.max(0, (at ? Math.min(at, x.t + x.ms) : x.t + x.ms) - x.t); }, 0); }
  function firstAt(q, a) { return q.firstMs > 0 && (a === q.from || q.marks.some(function (m) { return m.k === 'start' && m.o === a; })); }
  // 다음에 넘길 구간. 아직 다 차지 않았으면 null.
  // q: marks · total 지금까지 쌓인 샘플 · off 여기부터 · from 이번에 켠 자리 · firstMs 첫 구간 길이 · segMs 구간 길이
  //    limit 이때까지의 소리만 쓴다(0 이면 끝까지) · hard 그 때가 정해졌다(수업이 끝났다) · done 녹음이 끝났다 · broke 지금 3초 넘게 끊겨 있다
  // → { o, end, first, why:'seg' 다 참 · 'cut' 끊긴 자리 · 'end' 녹음의 끝, skip 너무 짧아 넘기지 않는다 }
  function nextPiece(q) {
    var a = q.off, top = q.total, lim = q.limit ? Math.min(top, oOf(q.marks, q.limit)) : top, first, want, end, why = 'seg', stop, l, i, ms;
    if (!q.marks.length || !(a < lim)) return null;
    first = firstAt(q, a);
    want = first ? Math.min(q.firstMs, q.segMs) : q.segMs;
    end = Math.min(oOf(q.marks, tOf(q.marks, a) + want), a + want * RATE);
    if (end - a < CUT_MIN_MS * RATE) end = a + want * RATE;   // 폰의 시계가 바뀐 자리: 시각 대신 소리 길이로 자른다
    l = gapsOf(q.marks, a);
    for (i = 0; i < l.length; i++) if (l[i].o > a && l[i].o <= end && l[i].ms >= BORDER_MS) { end = l[i].o; why = 'cut'; break; }
    stop = q.hard ? lim : top;
    if (end > stop) {
      if (!(q.done || q.broke || (q.hard && lim < top))) return null;
      end = stop; why = q.broke && !q.done && stop === top ? 'cut' : 'end';
    }
    if (!q.hard && end > lim) return null;   // 예정 종료 1분 뒤를 넘는 구간: 수업이 이어지는지 정해질 때까지 폰에 둔다
    ms = (end - a) / RATE;
    return { o: a, end: end, first: first, why: why, skip: ms < (why === 'cut' ? CUT_MIN_MS : why === 'end' ? END_MIN_MS : 0) };
  }
  // 넘길 수 있는 구간이 몇 개 남았는가(화면의 '대기' 수). at: 다 차지 않은 구간이 시작하는 자리
  function pieces(q) {
    var c = {}, k, p, n = 0, i;
    for (k in q) c[k] = q[k];
    for (i = 0; i < 300 && (p = nextPiece(c)); i++) { if (!p.skip) n++; c.off = p.end; }
    return { n: n, at: c.off };
  }
  // 구간 하나의 시각: 시작한 때, 길이(끊긴 시간까지), 그 안에서 끊겨 있던 시간
  function spanOf(marks, a, b) {
    var at = tOf(marks, a), muted = 0;
    gapsOf(marks, a).forEach(function (x) { if (x.o > a && x.o < b) muted += x.ms; });
    return { at: Math.round(at), ms: Math.max(Math.round((b - a) / RATE), Math.round(tEnd(marks, b) - at)), mutedMs: Math.round(muted) };
  }
  function bytesOf(b64) {
    var s = g.atob(String(b64 || '')), n = s.length, u = new Uint8Array(n), i;
    for (i = 0; i < n; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function pcmOf(b64) { var u = bytesOf(b64); return new Int16Array(u.buffer, 0, u.length >> 1); }
  // 샘플 n개짜리 WAV 의 머리말(16비트 · 16,000Hz · 한 채널)
  function wavHead(n) {
    var v = new DataView(new ArrayBuffer(44));
    function tag(o, t) { for (var q = 0; q < 4; q++) v.setUint8(o + q, t.charCodeAt(q)); }
    tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, n * 2, true);
    return v.buffer;
  }
  // 소리 크기 재기: rec.js 와 같은 0.25초 토막으로 나눠 같은 식(T = NG.Rec._t)으로 센다. 여러 번에 나눠 넣어도 토막은 이어진다
  function gauge(T) {
    var sg = T.segNew(0), buf = new Float32Array(WIN), n = 0;
    function close(k) { T.segAdd(sg, T.pollOf(k === WIN ? buf : buf.subarray(0, k), 0, false)); n = 0; }
    return {
      add: function (pcm) { for (var i = 0; i < pcm.length; i++) { buf[n++] = pcm[i] / 32768; if (n === WIN) close(WIN); } },
      // 끝에 남은 0.25초가 안 되는 토막은 rec.js 도 재지 않는다. 그것뿐일 때만 잰다
      end: function () { if (n && !sg.n) close(n); return sg; }
    };
  }

  // 0.25초 토막마다의 소리 크기
  function loudOf(pcm, out) {
    for (var i = 0, k, x, sq; i + WIN <= pcm.length; i += WIN) { sq = 0; for (k = i; k < i + WIN; k++) { x = pcm[k] / 32768; sq += x * x; } out.push(Math.sqrt(sq / WIN)); }
  }
  // 구간 하나를 받은 뒤 수업에 적어 둘 것(n 앞서 적은 것 · i 구간의 자리와 통계). lvs: 구간마다의 말소리 크기(rms95). 시작하자마자의 첫 구간(30초)과 짧은 토막은 뺀다: 폰을 손에 들고 한 말은 수업의 말보다 크다
  function noteOf(n, i) {
    var l = (n && n.lvs) || [];
    if (i.len > READ && i.rms95 > 0) l = l.concat([Math.round(i.rms95 * 1e4) / 1e4]).slice(-40);
    n = { off: i.o + i.len, end: i.at + i.ms, t0: i.t0, from: i.from }; if (l.length) n.lvs = l;
    return n;
  }
  // 말소리로 보는 크기. 큰 말은 이 수업의 말소리 크기(lv)의 절반부터, 작은 말은 4분의 1부터다. 음악처럼 늘 깔린 소리가 크면 그보다 두세 배 큰 것부터 센다
  function loudTh(w, lv, pct) { return Math.max(FAINT, lv / 2, Math.min(2 * pct(w, 0.2), 0.7 * lv)); }
  function softTh(w, lv, pct) { return Math.max(FAINT, Math.min(0.05, lv / 4), Math.min(2.5 * pct(w, 0.1), 0.7 * lv)); }
  // 말소리가 있던 토막들(th 부터 말로 본다). 15초(60토막) 안에 말소리 크기인 토막이 8개(2초)는 있어야 말로 본다: 역기 떨어지는 소리 한두 번은 말이 아니다.
  // 말은 앞뒤 4초(16토막) 안에 쉬거나 작아지는 때가 있다. 그런 때 없이 이어지는 소리(음악의 후렴)는 세지 않는다. 다만 이 수업의 말소리만큼 크면(hi) 센다: 음악이 크면 말 사이의 틈이 음악에 묻힌다
  function talkOf(w, th, hi) {
    var out = [], q = [], i;
    function dip(i, d) { for (var n = 1, k; n <= 16; n++) { k = i + d * n; if (k < 0 || k >= w.length || w[k] <= w[i] * 0.6) return true; } return false; }
    for (i = 0; i < w.length; i++) {
      if (w[i] < th || (w[i] < hi && !(dip(i, -1) && dip(i, 1)))) continue;
      q.push(i); if (q.length > 8) q.shift();
      if (q.length === 8 && i - q[0] < 60) out.push(i);
    }
    return out;
  }
  // 수업의 끝을 가리는 데 쓰는 때들(h: app.js 의 natJob). plan 화면에 보이는 예정 종료 · base 선생님이 정한 예정 종료(앱이 저절로 늘린 시간은 뺀다) · mark 이때까지는 이 수업의 말이었다 ·
  // line 이 뒤로 말소리가 길게 끊겼다가 다시 들리면 다른 사람의 말일 수 있다. 저절로 늘린 때(h.soft)가 있으면 그때까지는 들어 보고 늘린 것이다
  function whenOf(h) { var p = num(h && h.plan), b = p && num(h.base) || p, s = p && num(h.soft); return { plan: p, base: b, mark: s || b, line: s || b - EARLY_MS }; }
  // a 부터 b 까지에서 정말로 들은 시간: 녹음이 끊겨 있던 동안(holes)은 조용한 것이 아니라 모르는 것이다
  function heardIn(holes, a, b) { return holes.reduce(function (n, h) { return n - Math.max(0, Math.min(b, h.t + h.ms) - Math.max(a, h.t)); }, b - a); }
  // 말소리가 있던 때들(t, 차례대로)에서 수업이 끝난 때를 찾는다. from 여기부터 들었다(그 전은 모른다) · plan 예정 종료 · now 지금까지 들었다(off: 녹음이 그때 꺼졌다)
  // x: line 이 뒤로 끊겼다가 다시 들린 말소리를 가린다(없으면 예정 종료 뒤만) · holes 녹음이 끊겨 있던 곳들 [{ t 부터, ms 동안 }]
  // → { last 마지막 말소리(없으면 0), over 수업이 끝난 때(아직 이어지고 있으면 0), more 그 뒤에도 말소리가 있었다(다음 회원 등 다른 사람의 말일 수 있다), said 끊기기 전의 마지막 말소리(없었으면 0), next 그 말소리가 다시 들린 때,
  //     early 다시 들린 때가 예정 종료 앞이다(over 도 예정 종료보다 이르다), wait 아직 모른다: 이때까지 더 들어 보고 정한다(녹음이 끊겨 있던 탓에 조용한지 모르거나, 작은 말만 들린다) }
  function endOf(t, from, plan, now, off, x) {
    var prev = from, line = (x && x.line) || plan, holes = (x && x.holes) || [], last = t.length ? t[t.length - 1] : 0, i, late, q;
    if (!plan || now < plan) return { last: last, over: 0, more: false };
    for (i = 0; i < t.length; i++) {
      late = t[i] > plan;
      if (t[i] > line && (late ? t[i] - prev : heardIn(holes, prev, t[i])) > QUIET_MS) {
        // 예정 종료 앞에서 다시 들린 말은, 예정 시각을 1분 넘겨서까지 말소리가 이어질 때만 묻는다: 조용한 운동을 하고 제때 끝낸 수업은 물을 것이 없다. 아직 그때가 되지 않았으면 기다린다
        if (!late && last <= plan + 60000 && !off && now < plan + LAG_MS && now - last <= STILL_MS) return { last: last, over: 0, more: false, wait: plan + LAG_MS };
        if (late || last > plan + 60000) { q = { last: last, over: late ? Math.max(plan, prev) : prev, more: true, said: i ? t[i - 1] : 0, next: t[i] }; if (!late) q.early = true; return q; }
      }
      prev = Math.max(prev, t[i]);
    }
    last = t.length ? prev : 0; q = heardIn(holes, Math.max(prev, plan - STILL_MS), now);   // 예정 종료 2분 전보다 앞의 조용함은 수업이 끝났다는 뜻이 아니다
    if (!off && now - prev > STILL_MS && q < STILL_MS && now < plan + HOLD_MS) return { last: last, over: 0, more: false, wait: now + STILL_MS - q };
    return { last: last, over: off || now - prev > STILL_MS ? Math.max(plan, prev) : 0, more: false };
  }
  // 토막들(w, at(i) 는 i 번째 토막이 끝난 때)에서 수업의 끝을 가린다. lv 이 수업의 말소리 크기 · e 예정 종료 앞 3분의 크기 · top 가장 크던 구간의 크기. 크기를 둘로 나눠 듣는다.
  // 큰 말이 이어지면 수업도 이어진 것이다. 끝 무렵에 작아진 말까지 들어도(작은 말은 lv 와 e 가운데 작은 쪽으로 센다) 같은 데서 끝났으면 거기서 끝난 것이다.
  // 큰 말은 끊겼는데 작은 말이 남아 있으면 이 수업의 말이 작아진 것인지 옆 사람의 말인지 알 수 없다: 정하지 않고 묻게 한다(more, low).
  // 큰 말로 들을 때 쉼 없이 이어지는 소리는 가장 크던 구간만큼 커야 말로 센다: 수업이 끝난 뒤에 남은 큰 음악을 말로 보아 수업을 이어 가지 않게(작은 말로 들을 때는 세어서, 음악에 묻힌 말일 수 있으면 묻는다)
  function overOf(w, lv, e, pct, at, from, plan, now, off, top, x) {
    var lo = Math.max(lv / 4, Math.min(lv, e || lv)), a, b, s, i, l;
    function say(th, hi) { return talkOf(w, th, 0.8 * hi).map(at); }
    l = say(loudTh(w, lv, pct), Math.max(lv, top || 0)); a = endOf(l, from, plan, now, off, x); s = say(softTh(w, lo, pct), lv); b = endOf(s, from, plan, now, off, x);
    if (a.early && !b.early) a = endOf(l, from, plan, now, off, { holes: x.holes });   // 예정 종료 앞에서 큰 말만 끊겼고 작은 말은 이어졌다: 이 수업이 이어진 것이다
    if (!a.over || a.more) { a.last = Math.max(a.last, b.last); return a; }
    if (x && !off && !b.over && now < plan + STILL_MS) return { last: b.last, over: 0, more: false, wait: plan + STILL_MS };   // 예정 시각인데 작은 말이 방금까지 들린다: 잠깐 작아진 것일 수 있다. 2분 더 들어 보고, 다시 커지지 않으면 그때 묻는다
    if (b.over && !b.more && b.over - a.over <= 60000) return b;
    for (i = 0; i < s.length && s[i] <= a.over; i++) { }
    return i < s.length ? { last: b.last, over: a.over, more: true, low: true, said: a.last, next: s[i] } : a;
  }

  NG.RecN = { note: noteOf, _t: { loudOf: loudOf, loudTh: loudTh, softTh: softTh, talkOf: talkOf, whenOf: whenOf, endOf: endOf, overOf: overOf, FAINT: FAINT, RATE: RATE, WIN: WIN, READ: READ, marksOf: marksOf, tOf: tOf, tEnd: tEnd, oOf: oOf, gapsOf: gapsOf, gapSum: gapSum, nextPiece: nextPiece, pieces: pieces, spanOf: spanOf, bytesOf: bytesOf, pcmOf: pcmOf, wavHead: wavHead, gauge: gauge } };

  // ---- 설치형 앱 안에서만 ----
  var SHORT = 8000, READ_WAIT = 15000, PACK_WAIT = 60000, START_WAIT = 20000;   // 폰의 답을 기다리는 한도
  var AGAIN = [1000, 2000, 4000, 8000, 15000], MUTE_MS = 60000;   // 끝난 때를 찾다가 읽지 못하면 이만큼씩 쉬었다 다시 읽는다 · 폰이 답하지 않을 때 수업을 끝낼지 정하기를 미루는 한도
  var WAKE_MS = 30000;        // 상태를 이만큼 못 들었으면 페이지가 잠들어 있던 것이다(숨은 화면에서도 10초마다 묻는다)
  var ROOM_MS = 15000;        // 대기열에 자리가 없을 때 다시 보는 간격
  var SOUND = 0.003;          // 소리가 있다고 보는 가장 큰 값(rec.js 와 같다)
  var SILENT_MS = 180000, CLIP_GAP_MS = 60000, CLIP_MAX_MS = 180000, LOG_MAX = 200;   // rec.js 와 같은 값
  var TAP_MS = 15000;         // 마이크를 빼앗긴 채 이만큼 지나면 사람이 봐 주어야 하는 것으로 본다
  var CUT = {
    call: '통화 중이라 녹음이 멈췄습니다. 통화가 끝나면 이어집니다.',
    busy: '다른 앱이 마이크를 쓰고 있어 녹음이 멈췄습니다. 그 앱을 닫아 주세요.',
    route: '마이크가 빠져 녹음이 멈췄습니다. 마이크 연결을 확인하세요.',
    perm: 'PT 앱의 마이크 사용이 꺼져 녹음이 멈췄습니다. 폰 설정에서 켜 주세요.',
    sw: '폰 전체의 마이크가 꺼져 있어 녹음이 멈췄습니다. 화면 맨 위를 쓸어내려 빠른 설정에서 마이크를 켜 주세요.',   // sw·bat: 이 앱의 허용은 켜져 있다(code)
    bat: '폰이 이 앱의 배터리 사용을 제한하고 있어 화면이 꺼진 동안 녹음이 멈췄습니다. 배터리 사용을 “제한 없음”으로 바꿔 주세요.',
    disk: '폰의 저장 공간이 모자라 녹음이 멈췄습니다. 사진이나 동영상을 지우고 휴지통(최근 삭제된 항목)까지 비우면 저절로 이어집니다.',   // 휴지통에 있는 동안에는 자리가 나지 않는다
    err: '녹음이 멈췄습니다. 수업 화면에서 “눌러서 이어가기”를 누르세요.'
  };
  var FAIL = {
    perm: 'PT 앱의 마이크 사용이 꺼져 있습니다. 폰 설정에서 켠 뒤 다시 시도하세요.',
    busy: '다른 앱이 마이크를 쓰고 있습니다. 통화·녹음 앱을 닫고 다시 켜세요.',
    back: '앱이 화면에 보일 때만 녹음을 켤 수 있습니다. 이 화면에서 다시 시도하세요.',
    wait: '폰의 녹음기가 답하지 않습니다. 앱을 완전히 닫았다가 다시 여세요.',
    disk: '폰의 저장 공간이 모자라 녹음을 시작하지 못했습니다. 사진이나 동영상을 지우고 휴지통(최근 삭제된 항목)까지 비운 뒤 다시 시도하세요.',
    err: '녹음을 시작하지 못했습니다. 마이크 연결과 폰의 남은 저장 공간을 확인하세요.'
  };
  var ENDED = {
    perm: 'PT 앱의 마이크 사용이 꺼져 녹음이 꺼졌습니다. 폰 설정에서 켠 뒤 다시 켜 주세요.',
    until: '정해 둔 시각이 지나 녹음을 껐습니다. 이어서 녹음하려면 “녹음 켜기”를 누르세요.',
    err: '폰의 녹음기가 꺼졌습니다. “녹음 켜기”를 눌러 이어가세요.'
  };

  function make(N, W) {
    var T = W._t, K = T.K, R = {}, k;
    var host = {};      // app.js 가 알려 주는 것: job(rid) 이 녹음을 어떻게 할지 · put(rid, 소리, 통계) 대기열에 넣기 · tick() 수업 시계 · done(rid) 다 받아 지운 수업
    //                     seen({rid: 1}) 앱을 켰을 때 폰에 있는 녹음들 · lose(rid, 자리) 받지 못해 건너뛴 구간 · gap(rid, ms) 켠 뒤 첫 소리까지 비어 있던 시간
    var jobs = {};      // rid(수업 id) → 폰에 남아 있는 녹음. 지금 수업의 것과, 아직 다 받지 못한 지난 수업의 것
    var clip = null, clipLeft = null, packing = null;   // 수업 녹음 중의 말로 기록
    var st = { on: false, rid: '', o: null, S: null, at: 0, lateAt: 0, sAt: 0, err: '', errC: '', startP: null, stopReq: false, bootP: null, askP: null, pt: null, log: [], gapLast: 0,
      pref: { id: '', label: '', raw: true }, mic: '', miss: false, fell: false, lab: '', ext: false, micAt: 0, swapAt: 0, late: '',   // miss: 고른 마이크가 아니다 · fell: 그래서 폰 마이크로 녹음한다 · late: 화면이 꺼진 동안 폰 마이크로 바뀌었다. 화면이 켜지면 다시 할 말
      cut: '', why: '', cutAt: 0, told: false, tap: false, healAt: 0, visAt: Date.now(), hidAt: 0, woke: false, backAt: 0,   // hidAt: 화면이 꺼진 때 · woke: 한참 꺼져 있다가 막 다시 켜졌다. 폰의 상태를 듣고 돌아볼 때까지
      lvAt: 0, fastTill: 0, judgeAt: 0, pk: 0, rms: 0, sndAt: 0, spAt: 0, tkAt: 0, th: 0, noSp: 0, noSpOn: false, spWant: false, silent: false, deadFrom: 0, deadOn: false, clipQ: [], clipAt: 0,
      look: 0, lookAt: 0, lookP: null, lookM: false, lookR: '', lookO: null, want: false, wBusy: false, wMore: false, wT: null, wAt: 0, devF: null, front: [], aw: null, plan: '', info: null, infoAt: 0, seen: false };

    function now() { return Date.now(); }
    // 웹의 녹음(시험 녹음 · 수업 밖의 말로 기록)이 낸 오류에서 브라우저 이야기를 이 앱의 말로 바꾼다
    function ours(p) { return p.catch(function (e) { throw /마이크 권한이|마이크 허용을/.test(String((e && e.message) || '')) ? new Error(FAIL.perm) : e; }); }
    function hidden() { try { return !!(g.document && (g.document.hidden === true || g.document.visibilityState === 'hidden')); } catch (e) { return false; } }
    // ms 를 주지 않으면 화면이 그려질 틈만 준다. 숨은 화면에서는 그럴 까닭이 없고, 그 틈이 1분씩 걸릴 수 있어 쉬지 않는다
    function pause(ms) { return new Promise(function (r) { if (!ms && hidden()) r(); else setTimeout(r, ms || 0); }); }
    function logAdd(k1, v) { st.log.push({ t: now(), k: k1, v: String(v == null ? '' : v).slice(0, 80) }); if (st.log.length > LOG_MAX) st.log.splice(0, st.log.length - LOG_MAX); }
    function emit() { var f = st.o && st.o.onState; if (f) { try { f(); } catch (e) { } } }
    function alertApp(kind) { var f = st.o && st.o.onAlert; if (f) { try { f(kind); } catch (e) { } } }
    // 폰에 부탁한다. ms 안에 답이 없으면 오류(wait). 페이지가 얼어 있다 깨어난 것이면 답이 막 들어오는 참이라 한 번 더 기다린다
    function call(name, args, ms) {
      return new Promise(function (ok, no) {
        var fin = false, t0 = now(), t = null, more = false;
        function end(f, v) { if (fin) return; fin = true; clearTimeout(t); f(v); }
        function ring() {
          if (!more && now() - t0 > ms + 2000) { more = true; t = setTimeout(ring, 1500); return; }
          var e = new Error('폰이 답하지 않습니다: ' + name); e.code = 'wait'; end(no, e);
        }
        if (ms) t = setTimeout(ring, ms);
        try { N.call(name, args || {}).then(function (r) { end(ok, r); }, function (e) { end(no, e || new Error(name)); }); } catch (e) { end(no, e); }
      });
    }
    // 이 녹음을 어떻게 할지 app.js 에 묻는다. undefined: 아직 모른다(아무것도 하지 않는다) · null: 필요 없는 녹음(지운다)
    function job(rid) { if (!host.job) return undefined; try { return host.job(rid); } catch (e) { return undefined; } }
    function jobOf(rid) { return jobs[rid] || (jobs[rid] = { rid: rid, marks: [], total: 0, kept: 0, on: false, off: null, sent: 0, from: 0, t0: 0, n: 0, fails: 0, slow: 0, next: 0, freed: 0, dead: false, hold: 0, fresh: 0, waitAt: 0 }); }
    function mine() { return st.rid ? jobs[st.rid] || null : null; }

    // ---- 폰이 알려 준 것 받기 ----
    function fill(j, x) {
      j.total = num(x.total); j.kept = num(x.kept); j.on = x.on === true;
      if (Array.isArray(x.marks)) { var had = j.marks.length; j.marks = marksOf(x.marks); if (had && j.marks.length > had && j.marks[j.marks.length - 1].k !== 'sync') j.gapNew = true; }   // 끊겼다 이어진 자리가 생겼다: 녹음 줄의 공백을 다시 그린다
      if (j.fresh) fresh1(j);
      seat(j);
    }
    // 새로 켠 자리를 찾는다: 첫 소리가 들어와야 '켬' 표시가 생긴다. 통화 중에 켠 것처럼 첫 소리까지 3초 넘게 걸렸으면 그 시간도 공백으로 남긴다
    function fresh1(j) {
      var i, m, ms;
      for (i = 0; i < j.marks.length; i++) { m = j.marks[i]; if (m.t >= j.fresh - 1500 && (m.k === 'start' || m.o >= j.from)) break; }
      if (i === j.marks.length) { if (j.total > j.from) j.fresh = 0; return; }   // 표시 없이 소리가 는다: 켜 달라고 했을 때 이미 녹음하고 있었다
      ms = Math.round(m.t - j.fresh); j.from = m.o; j.fresh = 0;
      if (ms >= BORDER_MS && host.gap) { try { host.gap(j.rid, ms); } catch (e) { } }
    }
    // 이 녹음에서 어디까지 받았는지 정한다. 수업에 적어 둔 자리(pos)가 이 녹음의 것이면(첫 소리가 들어온 때가 같으면) 그 자리부터 받고,
    // 폰의 녹음이 새로 만들어진 것이면(앱을 지웠다 다시 깔았을 때 등) 적어 둔 시각 뒤의 소리부터 받는다
    function seat(j) {
      if (j.off != null) { if (j.off < j.kept) { aged(j, j.off); j.off = j.kept; } if (j.sent < j.off) j.sent = j.off; return; }
      if (!j.marks.length) return;
      var h = job(j.rid), p = h && h.pos, t0 = j.marks[0].t, off = j.marks[0].o, from = off;
      if (!h) return;
      if (p && Math.abs(num(p.t0) - t0) < 1000) { off = Math.min(num(p.off), j.total); from = num(p.from); }
      else if (p && num(p.end)) off = Math.min(oOf(j.marks, num(p.end)), j.total);
      j.t0 = t0; j.off = j.sent = Math.max(j.kept, off);
      if (!j.from) j.from = from;
      aged(j, off);
    }
    // 받기 전에 폰이 먼저 지운 소리(3일이 지났다)는 잃은 구간으로 센다. 넘기지 않은 짧은 토막도 적어 둔 자리보다 앞서 지워지므로 10초까지는 보지 않는다
    function aged(j, off) { if (j.kept - off > 10000 * RATE) lost(j, { o: off, end: j.kept }); }
    // 이때까지의 소리만 넘긴다. 다른 사람의 말일 수 있는 소리가 있었으면 정할 때까지 그 앞의 것만 넘긴다.
    // 돌아보는 중이거나, 조용한지 몰라 기다리는 중이거나, 화면이 꺼져 있으면 아직 가려 보지 않은 때(line)부터는 폰에 둔다
    function limOf(j, h) {
      var o = j.over, q = whenOf(h), end = num(h.end); if (!h.live || !q.plan) return end;
      if (o && o.plan === q.plan && o.more) return Math.min(q.plan, o.at);
      return (st.lookP && st.lookR === j.rid) || waiting(j, q.plan) || (st.rid === j.rid && st.woke) || (j.on && hidden() && now() > q.line) ? Math.min(end, q.line) : end;
    }
    // 이 녹음에서 다음 구간을 고를 때 쓰는 값
    function ask4(j, h) {
      var own = st.o && st.rid === j.rid ? st.o : null, seg = Math.max(10000, Math.min(300000, (Number((own && own.segSec) || h.segSec) || 180) * 1000)), fs = own && own.firstSec != null ? own.firstSec : h.firstSec;
      return { marks: j.marks, total: j.total, off: Math.max(j.off || 0, j.sent), from: j.from, segMs: seg, firstMs: fs === 0 ? 0 : Math.max(10000, Math.min(seg, (Number(fs) || 30) * 1000)),
        limit: limOf(j, h), hard: !h.live, done: !j.on, broke: !!(st.S && st.S.rid === j.rid && st.S.cut && now() - (num(st.S.cutAt) || now()) >= BORDER_MS) };
    }
    // asked: 이 때 물어서 받은 답이다. 낡아서 버렸으면 다시 물은 답(약속)을 돌려준다
    function onS(S, asked) {
      if (!S || typeof S !== 'object') return;
      var n = now(), gap = st.at ? n - st.at : 0, j = null, o = st.S;
      // 페이지가 잠든 사이에 만든 소식이 이제야 왔다: 그때의 소리를 지금 난 소리로 보지 않게 버리고 다시 묻는다. 방금 물어서 받은 답은 늘 지금 것이다(녹음이 꺼져 있으면 폰은 끈 때의 시각을 그대로 답한다)
      if (num(S.now) && n - S.now > 5000 && !(asked && n - asked < 5000)) return state();
      if (o && S.now && o.now && S.now < o.now && o.now - S.now < 60000) return;   // 먼저 만든 답이 늦게 온 것
      st.S = S; st.at = n; st.lateAt = 0;
      // 꺼져 있고 소리도 표시도 없는 녹음은 이미 받아서 지운 것이다: 새 녹음으로 보지 않는다(다시 지우고, 끝난 수업을 또 올리게 된다)
      if (S.rid && (jobs[S.rid] || S.on === true || num(S.total) || (Array.isArray(S.marks) && S.marks.length))) { j = jobOf(String(S.rid)); fill(j, S); }
      if (st.on) watch(S, j, n, gap);
      kick(); nudge();
    }
    // 수업 시계(app.js 의 tick)가 syncing 때문에 정하지 못하고 있었으면 지금 다시 보게 한다. 화면이 꺼진 동안에는 1초짜리 시계가 1분에 한 번만 돌 수 있어, 기다리면 그때마다 상태가 또 낡아 있다
    function nudge() { if (st.want && host.tick) { st.want = false; Promise.resolve().then(host.tick); } }
    function state() {
      if (st.askP) return st.askP;
      var t = now();
      return (st.askP = call('state', {}, SHORT).then(function (S) { st.askP = null; return onS(S, t) || S; }, function () { st.askP = null; return null; }));
    }
    function pace() { var n = now(); return hidden() ? 10000 : n - st.lvAt < 700 || n < st.fastTill ? K.POLL_MS : 1000; }
    // 녹음 중에는 폰의 상태를 계속 듣는다: 소리 막대가 보이면 1초에 네 번, 화면이 보이면 1초, 숨어 있으면 10초마다
    function loop() {
      clearTimeout(st.pt); st.pt = null;
      if (st.on) st.pt = setTimeout(function () { state().then(loop, loop); }, pace());
    }

    // ---- 상태가 바뀌었을 때 ----
    function watch(S, j, n, gap) {
      if (S.rid !== st.rid || S.on !== true) { ended(S); return; }
      var cut = S.cut || '', ch = false, vis = !hidden(), lab = String(S.label || ''), tap, was, wasExt;
      if ((gap > WAKE_MS || st.woke) && j && due(j)) lookBack(j);   // 자다 깨어났거나 꺼 둔 화면을 다시 켰는데 끝날 때가 됐다: 쌓인 소리에서 수업이 언제 끝났는지, 아직 이어지는지 찾는다
      st.woke = false;
      if (gap > 12000) { st.sndAt = Math.max(st.sndAt, n); st.judgeAt = 0; st.deadFrom = 0; }   // 듣지 못한 동안은 무음으로 세지 않는다
      if (cut !== st.cut) {
        if (cut) { if (!st.cut) st.cutAt = num(S.cutAt) || n; logAdd('cut', cut); if (clip && !clip.endT) clip.endT = st.cutAt; }
        else { logAdd('back', Math.round((n - st.cutAt) / 1000) + 's'); st.backAt = n; st.deadFrom = 0; if (st.told || st.tap) st.deadOn = false; if (st.told) { st.told = false; alertApp('back'); } }   // 끊긴 동안 화면의 무음 경고는 다른 말로 바뀌었다: 이어져도 소리가 없으면 다시 알리게 처음부터 잰다
        st.cut = cut; ch = true; st.why = '';
        // 이 앱의 허용은 켜져 있는데 마이크를 쓰지 못한다: 배터리 사용이 제한돼 화면이 꺼지자 폰이 막았거나, 폰 전체의 마이크를 끈 것이다
        if (cut === 'perm') { st.infoAt = 0; R.info().then(function (x) { if (st.cut !== 'perm' || x.mic !== 'ok') return; st.why = x.bat === 'limited' ? 'bat' : 'sw'; st.tap = tapNow(now()); emit(); }, function () { }); }
      }
      if (cut && vis && !st.told && n - st.cutAt >= BORDER_MS) { st.told = true; alertApp('lost'); ch = true; }
      tap = tapNow(n); if (tap !== st.tap) { st.tap = tap; if (tap) { logAdd('needtap', cut); alertApp('needtap'); } ch = true; }
      // 화면이 보이는데 폰이 스스로 잇지 못하고 있으면 15초마다 한 번씩 다시 잡아 보게 한다
      if (cut && vis && cut !== 'perm' && cut !== 'disk' && n - Math.max(st.cutAt, st.visAt) > 5000 && n - st.healAt > 15000) again();
      if (!cut && lab && lab !== st.lab) {
        was = st.lab; wasExt = st.ext; st.lab = lab; st.ext = S.ext === true;
        if (was) { logAdd('input', lab); checkMic(n - st.swapAt > 8000, wasExt); if (st.devF) { try { st.devF(); } catch (e) { } } }
        ch = true;
      }
      if (vis && st.late) { was = st.late; st.late = ''; if (!st.ext) alertApp(was); }   // 꺼진 화면에 띄운 말은 아무도 보지 못했다: 아직 폰 마이크로 듣고 있으면 다시 말한다
      if (st.miss && vis && n - st.micAt > 10000) micAgain();
      if (!cut) judge(S, n, vis);
      if (j && j.gapNew) { j.gapNew = false; ch = true; }
      if (ch) emit();
    }
    // 'sw' 폰 전체의 마이크 스위치가 꺼져 있다(이 앱의 설정 화면에서는 켤 수 없다) · 'bat' 배터리 사용이 제한돼 있다
    function code() { return st.cut === 'perm' && st.why || st.cut; }
    // 이 줄을 누르면 되는 끊김인가. 통화 · 저장 공간 · 폰 전체의 마이크 스위치는 눌러서 될 일이 아니다: 풀리면 폰이 스스로 잇는다
    function tapNow(n) { var c = code(); return !!(st.on && c && c !== 'call' && c !== 'disk' && c !== 'sw' && n - st.cutAt >= (c === 'perm' || c === 'bat' || c === 'err' ? BORDER_MS : TAP_MS)); }
    // 소리 상태 가리기. 문턱과 시간은 rec.js 와 같다. 알림은 화면이 보일 때만 낸다
    function judge(S, n, vis) {
      var pk = num(S.pk), rms = num(S.rms), dt, i, lastReal, at = num(S.now) || n;
      st.pk = pk; st.rms = rms;
      if (pk >= SOUND) { st.sndAt = n; if (st.silent) { st.silent = false; alertApp('sound'); emit(); } }
      else if (!st.silent && st.sndAt && n - st.sndAt > SILENT_MS) { st.silent = true; if (vis) alertApp('silent'); emit(); }
      if (rms >= K.SPEECH_RMS) st.spAt = n;
      if (rms >= (st.th || K.SPEECH_RMS)) st.tkAt = n;   // 작게 녹음되는 수업은 돌아볼 때 쓴 크기로 듣는다
      if (pk >= K.CLIP_X) { st.clipQ.push(n); st.fastTill = n + 2500; }
      for (i = 0; i < st.clipQ.length && n - st.clipQ[i] > 2000; i++) { }
      if (i) st.clipQ.splice(0, i);
      if (!vis) { st.judgeAt = 0; st.deadFrom = 0; return; }
      dt = st.judgeAt ? Math.min(2000, n - st.judgeAt) : K.POLL_MS; st.judgeAt = n;
      if (T.db(pk) < K.DEAD_DB) { if (!st.deadFrom) st.deadFrom = n; }
      else { st.deadFrom = 0; if (st.deadOn) { st.deadOn = false; st.noSp = 0; st.noSpOn = false; alertApp('sound'); emit(); } }
      // 폰은 쉬지 않고 듣는다(real: 진짜 소리가 마지막으로 들어온 때). 둘 다 10초 동안 조용해야 소리가 끊긴 것이다
      lastReal = Math.max(num(S.real), st.backAt, st.sAt);
      if (st.deadFrom && n - st.deadFrom >= K.DEAD_MS && at - lastReal >= K.DEAD_MS && !st.deadOn) { st.deadOn = true; st.spWant = true; logAdd('dead', Math.round(T.db(pk)) + 'dB'); alertApp('dead'); emit(); }
      if (rms >= K.SPEECH_RMS) { st.noSp = 0; st.noSpOn = false; if (st.spWant) { st.spWant = false; alertApp('speech'); emit(); } }
      else { if (!st.deadOn) st.noSp += dt; if (st.noSp >= K.NOSPEECH_MS && !st.noSpOn) { st.noSpOn = true; st.spWant = true; logAdd('nospeech', ''); alertApp('nospeech'); emit(); } }
      if (st.clipQ.length >= 3 && (!st.clipAt || n - st.clipAt >= CLIP_GAP_MS)) { st.clipAt = n; logAdd('clip', ''); alertApp('clip'); emit(); }
    }
    // 끄지 않았는데 폰의 녹음이 끝나 있다. 수업이 아직 이어지고 있을 때만 알린다(예정 시각을 넘겨 잠들어 있던 수업은 곧 정리된다)
    function ended(S) {
      var j = mine(), h = job(st.rid), why = S.rid === st.rid ? S.end || 'err' : 'err', n = now();
      if (S.rid !== st.rid && j) j.on = false;
      st.on = false; st.cut = ''; st.tap = false; clearTimeout(st.pt);
      st.gapLast = gapNow(j, n, true);
      logAdd('end', why);
      if (j && due(j)) lookBack(j);   // 예정 시각을 넘겨 자는 사이에 녹음이 스스로 꺼졌다
      if (h && h.live && !(num(h.end) && n > h.end)) { st.err = ENDED[why] || ENDED.err; st.errC = why; }
      emit();
    }
    // 이번 녹음에서 at 까지 소리가 비어 있던 시간. tail: 마지막 소리 뒤로 at 까지도 비어 있던 것으로 센다
    function gapNow(j, at, tail) {
      if (j && j.fresh) return at - j.fresh >= BORDER_MS ? Math.round(at - j.fresh) : 0;   // 켠 뒤로 아직 소리가 들어오지 않았다
      if (!j || !j.marks.length) return 0;
      var ms = gapSum(j.marks, j.from, at), t = tail && j.total ? at - tEnd(j.marks, j.total) : 0;
      return Math.round(ms + (t > 2000 ? t : 0));
    }

    // ---- 마이크 ----
    async function micList() { var l = null; try { l = await call('mics', {}, SHORT); } catch (e) { } return (Array.isArray(l) ? l : []).filter(function (x) { return x && x.id != null; }).map(function (x) { return { id: String(x.id), label: String(x.label || ''), ext: x.ext === true, cur: x.cur === true }; }); }
    // 고른 마이크: 번호가 같은 것, 없으면 이름이 같은 것(다시 꽂으면 번호가 바뀔 수 있다)
    function wanted(l) {
      var p = st.pref, id = /^n:/.test(p.id) ? p.id.slice(2) : '';
      return l.filter(function (x) { return id && x.id === id; })[0] || l.filter(function (x) { return p.label && x.label === p.label; })[0] || null;
    }
    // 이 앱에서 마이크를 골라 두었는가. 웹에서 고른 것(백업으로 넘어온 번호)은 이름이 같은 마이크가 있을 때만 쓰고, 없으면 고르지 않은 것으로 본다
    function chosen(w) { return !!w || /^n:/.test(st.pref.id); }
    // 어느 마이크로 켤지: 고른 것. 고르지 않았거나 지금 없으면 빈 글로 두어 폰이 정하게 한다(꽂혀 있는 무선·유선 마이크가 먼저다. 블루투스 이어폰은 골랐을 때만 쓰는데, 어느 것이 이어폰인지는 폰만 안다)
    async function pick() { var w = wanted(await micList()); return w ? w.id : ''; }
    // 마이크가 바뀌었다: 고른 마이크가 맞는지 다시 보고 알린다
    async function checkMic(tell, wasExt) {
      var l = await micList(), c = l.filter(function (x) { return x.cur; })[0], w = wanted(l), was = st.fell, missed = st.miss, k;
      if (!st.on) return;
      st.miss = chosen(w) && !(w && c ? w.id === c.id : w ? w.label === st.lab : st.pref.label && st.pref.label === st.lab);
      st.fell = st.miss && !(c ? c.ext : st.ext);
      if (tell) {
        k = st.fell && !was ? 'fell' : missed && !st.miss ? 'micback' : st.ext && !wasExt ? 'extmic' : 'changed'; if (k === 'micback') { st.deadOn = false; st.deadFrom = 0; }
        st.late = hidden() && !st.ext && (k === 'fell' || k === 'changed') ? k : ''; alertApp(k);
      }
      emit();
    }
    // 고른 마이크가 다시 꽂혔으면 그쪽으로 돌아간다
    async function micAgain() {
      st.micAt = now();
      var w = wanted(await micList()); if (w && !w.cur && st.miss) await again();
    }

    // ---- 켜고 끄기 ----
    function startArgs(o) { return { rid: st.rid, startAt: o.startAt || now(), endAt: o.endAt || 0, until: o.until || now() + 3600000, mic: st.mic }; }
    // 같은 수업으로 다시 start: 새 녹음이 되지 않고, 폰이 마이크를 다시 잡아 뒤에 이어 붙인다. 마이크는 그때마다 다시 고른다(그사이 빠졌거나 번호가 바뀌었을 수 있다)
    // hard: 끊기지 않았는데 빈 소리만 들어온다. 그래도 마이크를 닫았다가 다시 열게 한다
    async function again(hard) {
      if (st.agP || !st.on) return st.agP;
      var rid = st.rid; st.healAt = now();
      st.agP = pick().then(function (m) { if (!st.on || st.rid !== rid) return null; st.mic = m; var a = startArgs(st.o); if (hard) a.again = true; return call('start', a, START_WAIT); }).then(function (S) { st.agP = null; onS(S); }, function (e) { st.agP = null; if (e && e.code === 'perm') st.errC = 'perm'; emit(); });
      return st.agP;
    }
    function shown(ms) {   // 앱이 화면에 다시 나타나기를 기다린다. 이미 보이면 ms 만큼만
      return new Promise(function (res) { if (!hidden()) { setTimeout(res, ms); return; } st.front.push(res); });
    }
    async function start1(o) {
      var rid = String(o.rid || ''), S, j, e1, tries = 0, inf, a, fresh = 0, knew = null;
      st.err = ''; st.errC = '';
      function fail(code) { st.errC = code; st.err = FAIL[code] || FAIL.err; emit(); return false; }
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(rid)) return fail('err');
      // 웹이 열어 둔 마이크(마이크 창·짧은 녹음)를 먼저 놓는다: 폰의 녹음기와 다투지 않게
      try { W.probeStop(); if (W.clipOn()) await W.clipStop(); } catch (e) { }
      S = await state();
      if (st.stopReq) return false;
      if (S && S.on && S.rid !== rid) {   // 다른 수업의 녹음이 아직 돌고 있다: 끄고 새로 켠다. 그 소리는 남아 있어 이어서 받는다
        try { onS(await call('stop', { rid: S.rid }, SHORT)); } catch (e) { }
      }
      if (!S && o.over) {   // 한 번 답하지 않았다고 폰의 녹음이 꺼진 것으로 보지 않는다: 돌고 있는 녹음을 두고 수업을 끝내게 된다
        st.rid = rid; st.o = o; knew = await sure(rid);
        if (st.stopReq) return false;
        S = knew ? st.S : null;
      }
      if (S && S.on && S.rid === rid) { logAdd('attach', ''); st.mic = await pick(); }
      else if (o.over) {
        // 예정 시각이 한참 지났고 폰의 녹음도 이미 꺼져 있다: 새로 켜지 않고 쌓인 소리만 받는다
        st.rid = rid; st.o = o;
        if ((knew == null ? await sure(rid) : knew) && jobs[rid] && due(jobs[rid])) lookBack(jobs[rid]);   // 위에서 벌써 물었으면 다시 묻지 않는다
        return true;
      } else {
        st.log = []; st.gapLast = 0;
        try { inf = st.info || await R.info(); } catch (e) { inf = null; }   // 앞서 들은 답이 있으면 다시 묻지 않는다: 답이 늦는 사이에 폰을 잠그면 녹음을 켤 수 없다
        if (inf && inf.mic === 'ask') { try { a = await call('ask', { what: 'mic' }); } catch (e) { a = null; } if (a && a.state === 'no') return fail('perm'); }
        st.rid = rid; fresh = now();
        for (;;) {
          st.mic = await pick();
          if (st.stopReq) return false;
          e1 = null;
          try { S = await call('start', startArgs(o), START_WAIT); break; } catch (e) { e1 = e || {}; }
          if (e1.code !== 'back' || (!hidden() && ++tries > 10)) return fail(e1.code);
          await shown(400);   // 앱이 화면에 나타나는 참이거나 뒤에 있다: 보이면 다시 켠다
        }
      }
      j = jobOf(rid); j.dead = false; j.hold = 0; j.next = 0;
      if (st.stopReq) { fill(j, S); await halt(j); emit(); return false; }   // 켜는 사이에 녹음 끄기가 불렸다
      st.rid = rid; st.o = o; st.on = true; st.sAt = now(); st.at = 0; st.S = null;
      if (fresh && !o.cont) { j.from = num(S && S.total); j.fresh = fresh; }   // 일부러 새로 켰다: 여기부터가 이번 녹음이다
      st.cut = ''; st.why = ''; st.cutAt = 0; st.told = false; st.tap = false; st.lab = ''; st.silent = false; st.deadOn = false; st.deadFrom = 0; st.noSp = 0; st.noSpOn = false; st.spWant = true; st.clipQ = []; st.clipAt = 0; st.judgeAt = 0;
      st.miss = false; st.fell = false; st.sndAt = st.sAt; st.spAt = 0; st.tkAt = 0; st.th = 0; st.backAt = 0; st.look = 0; st.lookAt = 0; st.plan = ''; st.woke = false;
      logAdd('start', 'mic ' + (st.mic || '-'));
      onS(S);
      if (!st.S) await state();   // 켜는 사이에 잠들어 낡은 답이었다
      if (!st.on) return false;
      if (!fresh && due(j)) lookBack(j);   // 돌고 있던 녹음에 이어 붙었는데 끝날 때가 됐다
      R.plan(o); loop(); emit();
      if (fresh) checkMic(false).then(function () { if (st.on && st.fell) alertApp('fell'); });
      else checkMic(false);
      return true;
    }
    async function halt(j) {
      try { var S = await call('stop', { rid: j.rid }, SHORT); if (S && S.rid === j.rid) { fill(j, S); if (st.S) st.S = S; } j.on = !!(S && S.on && S.rid === j.rid); return !j.on; }
      catch (e) { if (e && e.code === 'gone') { j.on = false; return true; } return false; }
    }

    // ---- 소리 받아 넘기기(한 번에 하나씩) ----
    function kick(ms) {
      if (!host.job) return;
      var at = now() + (ms || 0);
      if (st.wT && st.wAt <= at && st.wAt > now() - 1000) return;   // 폰이 자는 동안 멈춰 있던 타이머는 때가 지나도 울리지 않는다: 다시 건다
      clearTimeout(st.wT); st.wAt = at;
      st.wT = setTimeout(function () { st.wT = null; work(); }, ms || 0);
    }
    async function work() {
      if (st.wBusy) { st.wMore = true; return; }
      st.wBusy = true;
      var l, i, j, did, any = false, soon = 0, n;
      try {
        do {
          st.wMore = false; did = false; soon = 0;
          l = Object.keys(jobs).sort(function (a, b) { return (b === st.rid) - (a === st.rid) || jobs[a].t0 - jobs[b].t0; });   // 지금 수업이 먼저
          for (i = 0; i < l.length && !did; i++) {
            j = jobs[l[i]]; n = now(); if (!j) continue;
            if (j.next > n) { if (!soon || j.next < soon) soon = j.next; continue; }
            did = await step(j); any = any || did;
            if (!did && j.next > n && (!soon || j.next < soon)) soon = j.next;
          }
        } while (did || st.wMore);
      } catch (e) { soon = now() + 5000; try { g.console.error(e); } catch (e2) { } }
      st.wBusy = false;
      if (any) nudge();
      if (soon) kick(Math.max(200, soon - now()));
    }
    // 녹음 하나를 한 걸음 옮긴다. 무엇인가 했으면 true
    async function step(j) {
      var h = job(j.rid), p, ok, n = now();
      if (h === undefined) return false;                     // 수업 자료를 아직 읽지 못했다: 아무것도 지우지 않는다
      if (j.dead || h === null) return kill(j);
      if (!h) { if (j.on && !st.startP && !(st.on && st.rid === j.rid)) await halt(j); j.next = n + ROOM_MS; return false; }   // 폰이 지운 자료에 있던 수업인 듯하다: 녹음은 멈추되 소리는 지우지 않는다(3일이 지나면 폰이 지운다)
      // 끝났거나 녹음을 끈 수업인데 폰이 아직 녹음하고 있다(끄라는 말이 닿지 않았다)
      if (j.on && (!h.live || !h.want) && !st.startP && !(st.on && st.rid === j.rid) && !(await halt(j))) { later(j); return false; }
      if (j.hold > n) { j.next = j.hold; return false; }
      seat(j);
      p = j.off == null ? null : nextPiece(ask4(j, h));
      if (!p) {
        j.waitAt = 0; if (j.on || h.live || h.keep) return false;
        ok = await kill(j); if (ok && host.done) { try { host.done(j.rid); } catch (e) { } }   // 끝난 수업의 소리를 다 받았다: 폰에서 지우고 알린다
        return ok;
      }
      if (p.skip) { move(j, p.end); return true; }
      if (!j.waitAt) j.waitAt = n;
      if (h.room === false) { j.next = n + ROOM_MS; return false; }          // 대기열이 찼다: 소리는 폰에 두고 기다린다
      try { ok = await bring(j, p, h); }
      catch (e) {
        if (j.dead) return true;
        if (e && e.code === 'gone') {   // 폰에 그 소리가 없다(3일이 지나 폰이 지웠다). 남아 있는 데부터 받는다
          var was = j.off; await look1(j); if (jobs[j.rid] !== j || j.off > was) return true;
        }
        // 폰이 아예 답하지 않는 것(wait)은 이 구간 탓이 아니다: 몇 번이 되어도 건너뛰지 않는다
        if (!hidden() && !(e && e.code === 'wait')) j.fails++;
        logAdd('take', (e && (e.code || e.message)) || 'err');
        if (j.fails >= 8) {   // 이 구간만 여덟 번 넘게 받지 못했다: 뒤의 소리까지 막히지 않게 건너뛰고, 잃은 구간으로 센다
          lost(j, p); move(j, p.end); return true;
        }
        later(j); return false;
      }
      if (j.dead) return true;
      if (ok !== true) { j.sent = j.off; later(j); return false; }
      j.n++; move(j, p.end);
      return true;
    }
    function later(j) { j.slow++; j.next = now() + T.backoff(j.slow); }
    function lost(j, p) { try { if (host.lose) host.lose(j.rid, posOf(j, p)); } catch (e) { } }
    function posOf(j, p) { var sp = spanOf(j.marks, p.o, p.end); return { o: p.o, len: p.end - p.o, t0: j.t0, from: j.from, at: sp.at, ms: sp.ms }; }
    // 폰에 이 녹음이 없다(3일이 지나 폰이 통째로 지웠다). 아직 받지 못한 소리가 있었으면 잃은 구간으로 센다
    function vanish(j) {
      var h = j.dead ? null : job(j.rid);
      delete jobs[j.rid]; if (!h) return;
      if (j.off != null && j.total - j.off > 10000 * RATE) lost(j, { o: j.off, end: j.total });
      if (!h.live && host.done) { try { host.done(j.rid); } catch (e) { } }
    }
    // 여기까지 받았다. 폰에는 이 앞을 지워도 된다고 알린다. 돌아보는 중이거나 말로 기록이 쓰는 소리는 그대로 두고, 진행 중인 수업에서 끝난 때를 찾을 때 듣는 소리(예정 종료 8분 전부터)도
    // 수업이 끝날 때까지 둔다: 찾은 끝을 묻던 중에 화면이 꺼지거나 앱이 다시 열려 또 돌아봐도 같은 소리를 듣고 같은 답을 낸다
    function move(j, to) { j.off = Math.max(j.off, to); j.sent = j.off; j.fails = 0; j.slow = 0; j.next = 0; j.waitAt = now(); freeTo(j); }
    function freeTo(j) {
      var o = j.off, h = job(j.rid) || {}, q = whenOf(h);
      [clip, packing].forEach(function (c) { if (c && c.rid === j.rid) o = Math.min(o, c.o); });
      if (st.lookO != null && st.lookR === j.rid) o = Math.min(o, st.lookO);
      if (h.live && q.plan) o = Math.min(o, oOf(j.marks, q.line - QUIET_MS));
      if (!(o > j.freed) || j.dead || h.keep) return;   // keep: 이 창의 자료가 폰에 남지 않는다. 소리는 폰에 그대로 둔다
      j.freed = o;
      call('free', { rid: j.rid, off: o }, SHORT).then(function (r) { if (r && num(r.kept) > j.kept) j.kept = num(r.kept); }, function () { j.freed = 0; });   // 닿지 않았으면 다음 구간 때 다시 알린다
    }
    // 폰에서 이 녹음을 지운다
    async function kill(j) {
      if (!j.dead && [clip, packing].some(function (c) { return c && c.rid === j.rid; })) { j.next = now() + 1000; return false; }
      if (j.on || (st.S && st.S.on && st.S.rid === j.rid)) await halt(j);
      try { await call('drop', { rid: j.rid }, SHORT); }
      catch (e) { if (!e || e.code !== 'gone') { later(j); return false; } }
      if (st.S && st.S.rid === j.rid) st.S = null;
      if (jobs[j.rid] === j) delete jobs[j.rid];
      return true;
    }
    // 폰에 남아 있는 녹음 하나의 지금 상태를 다시 읽는다
    async function look1(j) {
      var l = null; try { l = await call('list', {}, SHORT); } catch (e) { return; }
      var x = (Array.isArray(l) ? l : []).filter(function (r) { return r && r.rid === j.rid; })[0];
      if (x) fill(j, x); else if (Array.isArray(l) && jobs[j.rid] === j && !(st.on && st.rid === j.rid)) vanish(j);
    }
    async function read(rid, a, n) {
      var x = await call('read', { rid: rid, off: a, len: n }, READ_WAIT), pcm = pcmOf(x && x.b64);
      if (Number(x.off) !== a || pcm.length !== n) { var e = new Error('읽은 소리의 길이가 다릅니다'); e.code = 'short'; throw e; }
      return pcm;
    }
    function fileOf(x, a, n) {
      var u = x && Number(x.off) === a && Number(x.len) === n && x.b64 ? bytesOf(x.b64) : null;
      return u && u.length > 2000 ? new Blob([u], { type: String(x.type || 'audio/mp4').split(';')[0] }) : null;
    }
    // 폰에서 구간 하나를 받아 통계를 내고 대기열로 넘긴다. 저장소에 들어간 것이 확인되면 true
    async function bring(j, p, h) {
      var len = p.end - p.o, sp = spanOf(j.marks, p.o, p.end), blob = null, wav = null, m = gauge(T), a, n, pcm, sg, info, put, i, x;
      // 줄인 파일이 되지 않으면 소리를 그대로 읽어 WAV 로 보낸다
      try { blob = fileOf(await call('pack', { rid: j.rid, off: p.o, len: len }, PACK_WAIT), p.o, len); } catch (e) { if (e && e.code === 'gone') throw e; logAdd('pack', (e && e.code) || 'err'); }
      if (j.dead) return false;
      if (!blob) wav = [wavHead(len)];
      for (a = p.o; a < p.end; a += n) {
        n = Math.min(READ, p.end - a);
        try { pcm = await read(j.rid, a, n); }
        catch (e) { if (!blob || (e && e.code === 'gone')) throw e; m = null; break; }   // 통계만 내지 못한다: 파일은 그대로 넘긴다
        if (j.dead) return false;
        m.add(pcm); if (wav) wav.push(pcm);
        pcm = null; await pause();
      }
      sg = m ? m.end() : T.segNew(0);
      sg.at = sp.at; sg.mutedMs = sp.mutedMs; sg.hiddenMs = 0; sg.raw = true; sg.label = labOf(j);
      info = T.segOut(sg, sp.ms); x = posOf(j, p);
      for (i in x) if (info[i] === undefined) info[i] = x[i];
      if (wav) { blob = new Blob(wav, { type: 'audio/wav' }); wav = null; }
      j.sent = p.end;   // 넘기는 동안에는 대기열이 센다(화면의 '대기'가 두 번 세지 않게)
      put = st.rid === j.rid && st.o && st.o.onBlob && h.live ? st.o.onBlob : function (b, i2) { return host.put(j.rid, b, i2); };
      return (await put(blob, info)) === true;
    }
    // 예정 종료 5분 전부터: 이때 깨어났으면 수업이 이어지는지 소리로 정해야 한다(돌아본 답은 5분 동안 쓴다)
    function due(j) { var h = job(j.rid), q = whenOf(h); return !!(h && h.live && q.plan && now() > q.base - EARLY_MS); }
    function labOf(j) { return st.S && st.S.rid === j.rid && st.S.label ? String(st.S.label) : st.rid === j.rid ? st.lab : ''; }
    // 끝날 때가 됐거나 지난 뒤에 깨어났다(또는 돌고 있던 녹음에 막 이어 붙었다): 폰에 쌓인 소리를 가려 볼 때(whenOf 의 line)의 3분 앞부터(아직 예정 종료 전이면 마지막 3분을) 듣는다.
    // st.look 말소리가 있던 마지막 때(1 은 없었다는 뜻) · j.over 수업이 끝난 때(endOf). 그 뒤의 소리는 이 수업의 것이 아니라 받아쓰기로 넘기지 않는다
    function lookBack(j) {
      if (st.lookP && st.lookR !== j.rid) return st.lookP.then(function () { return lookBack(j); });
      if (st.lookP) { st.lookM = true; return st.lookP; }   // 듣는 사이에 또 잠들었다 깨어났거나 녹음이 꺼졌다: 듣던 것은 낡은 답이다. 마치는 대로 지금까지를 다시 듣는다
      st.lookR = j.rid;
      return (st.lookP = (async function () {
        do { st.lookM = false; await listen(j); } while (st.lookM && !j.dead);
        st.lookP = null; st.lookO = null; if (j.off != null) freeTo(j);
        nudge();
      })());
    }
    // 한 번 읽지 못했다고 모르는 채로 정하지 않는다
    async function readOn(j, a, n) {
      for (var i = 0; ; i++) {
        try { return await read(j.rid, a, n); }
        catch (e) { if (i === AGAIN.length || st.lookM || j.dead || (e && e.code === 'gone')) throw e; logAdd('look', (e && e.code) || 'err'); await pause(AGAIN[i]); }
      }
    }
    // 이 수업의 말소리 크기들: 받은 구간마다의 것. 수업 내내 화면이 꺼져 있어 받은 구간이 몇 없으면, 아직 폰에 있는 앞의 소리(to 까지)를 고르게 여덟 곳에서 30초씩 들어 본다
    async function levelsOf(j, to) {
      var h = job(j.rid), l = ((h && h.pos && h.pos.lvs) || []).slice(), a = Math.max(j.kept, j.from + READ), n = l.length < 4 ? Math.min(8, Math.floor((to - a) / READ)) : 0, i, w;
      for (i = 0; i < n && !st.lookM; i++) {
        try { loudOf(await read(j.rid, Math.floor(a + (i + 0.5) * (to - a) / n - READ / 2), READ), w = []); l.push(T.pct(w, 0.95)); } catch (e) { if (e && e.code === 'gone') break; }   // 그사이 받아서 지운 소리다
        await pause();
      }
      return l;
    }
    async function listen(j) {
      var h = job(j.rid), q = whenOf(h), plan = q.plan, n0 = now(), past = !!plan && q.base < n0, from = (past ? q.line : n0) - QUIET_MS, to = j.total, at = oOf(j.marks, from), a0 = Math.max(j.kept, Math.min(to, at));
      // seen: 여기까지는 말소리가 있었다고 본다. 이미 받아서 지운 소리는 다시 들을 수 없어, 그때 깨어 있던 이 페이지가 들은 것(tkAt)이나 앞서 돌아본 것(sp)을 쓰고, 그것도 없으면 있었던 것으로 둔다
      var gone = a0 > at, sp = Math.max(st.rid === j.rid ? st.tkAt : 0, num(j.sp)), seen = gone ? Math.max(from, Math.min(sp || n0, tOf(j.marks, a0))) : from;
      var w = [], a, n, e, l, o, on = j.on, lv, z = tEnd(j.marks, to), was = still(j, plan), slow = !!waiting(j, plan), holes = gapsOf(j.marks, 0);
      // dead: 선생님이 끄지 않았는데 폰의 녹음이 꺼져 있다(폰이 앱을 끈 때 등. 폰이 스스로 끄는 것은 예정 종료 20분 뒤다)
      var dead = !on && !!(h && h.want) && n0 < q.base + HOLD_MS;
      if (j.marks.length && (on || dead) && n0 - z > BORDER_MS) holes.push({ t: z, ms: n0 - z });   // 지금도 끊겨 있다
      st.lookO = a0; st.look = 0; j.over = j.wait = null; j.dim = 0;   // 다 들을 때까지 이 소리는 지우지 않는다
      try { for (a = a0; a < to && !st.lookM; a += n) { n = Math.min(READ, to - a); loudOf(await readOn(j, a, n), w); await pause(); } }
      catch (x) {   // was: 앞서 들었을 때 수업이 이어지고 있던 마지막 때. 예정 종료 전이면 아직 정할 것이 없다: 그때 가서 다시 듣는다
        if (st.lookM) return;
        if (was && n0 - was < QUIET_MS) j.over = { at: Math.max(q.base, was), plan: plan, more: false, last: was, n: n0 }; else if (past) j.dim = plan;
        return;
      }
      if (st.lookM) return;
      l = await levelsOf(j, a0); if (st.lookM) return;
      n = Math.max(0, Math.floor((oOf(j.marks, Math.min(q.mark || n0, n0) - QUIET_MS) - a0) / WIN));
      e = T.pct(w.slice(n, n + 4 * QUIET_MS / 1000), 0.95) || 0; lv = T.pct(l, 0.5) || e || 2 * K.SPEECH_RMS;   // e: 예정 종료(저절로 늘렸으면 그때) 앞 3분의 크기 · lv: 구간들의 가운데 값
      o = overOf(w, lv, e, T.pct, function (i) { return tOf(j.marks, a0 + (i + 1) * WIN - 1); }, seen, q.base, on || dead ? n0 : Math.min(n0, Math.max(q.base, z)), !on && !dead, Math.max.apply(null, l.concat(e)), { line: q.line, holes: holes });
      // 너무 작게 녹음돼 말소리를 하나도 가리지 못했다: 조용했다고 하지 않고 모른다고 한다. 그 무렵의 소리가 아예 없으면(일찍 끈 녹음) 물을 것도 없다
      if (!o.last && w.length && lv < 2 * FAINT && past) { j.dim = plan; return; }
      if (dead && past && !o.over) o = { last: o.last, over: Math.max(q.base, o.last), more: true, dead: true, said: o.last };   // 꺼지기 앞의 소리로는 수업이 끝났다고 할 수 없다: 묻는다
      o.look = o.last || (seen > from ? seen : 1); j.sp = Math.max(num(j.sp), o.look);
      if (st.rid === j.rid) { st.look = o.look; st.lookAt = now(); st.th = loudTh(w, lv, T.pct); }   // look 0 은 모른다는 뜻. 그사이 다음 수업을 켰으면 그 수업의 것이 아니다
      if (o.wait) { j.wait = { plan: plan, at: o.wait, last: o.last, n: n0 }; return; }
      // still 아직 말하고 있다(at 은 마지막 말소리) · last 마지막 말소리 · n 이때 들었다 · slow 켜 둔 화면에서 더 들어 보다가 정했다 · cut 말소리가 이어지는데 녹음이 꺼졌다(예정 종료 20분 뒤에 폰이 스스로 끈다). 그 뒤는 녹음되지 않았다 ·
      // off 녹음이 꺼진 때(돌고 있으면 0) · hole 말소리가 없던 사이에 녹음이 끊겨 있던 곳
      // brief 녹음이 도는데 마지막 말소리 뒤로 3분을 다 듣지 못했다: 잠깐 조용한 것일 수 있다
      if (past) j.over = { at: o.over || o.last || seen, plan: plan, more: o.more, low: !!o.low, early: !!o.early, dead: !!o.dead, said: o.said || 0, next: o.next || 0, still: !o.over, last: o.last, n: n0, slow: slow,
        brief: on && heardIn(holes, Math.max(o.last, seen), n0) < QUIET_MS,
        off: on ? 0 : z, cut: !on && !o.more && o.over > q.base && z - o.over <= 60000,
        hole: o.next && !o.early && gapsOf(j.marks, 0).filter(function (x) { return x.ms > 60000 && x.t < o.next && x.t + x.ms > (o.said || from); })[0] || null };
      if (o.over) logAdd('over', Math.round((o.over - q.base) / 1000) + 's' + (o.dead ? '!' : o.low ? '-' : o.more ? '+' : ''));
    }

    // ---- 처음 훑기와 되짚기 ----
    // 폰에 남아 있는 녹음을 모두 살핀다: 있는 수업의 것은 이어서 받고, 없는 수업의 것은 지운다(step 이 한다)
    async function scan() {
      var l, seen = {};
      try { l = await call('list', {}, SHORT); } catch (e) { l = null; }
      if (Array.isArray(l)) {
        l.forEach(function (x) { if (x && x.rid) { seen[x.rid] = 1; fill(jobOf(String(x.rid)), x); } });
        Object.keys(jobs).forEach(function (r) { if (!seen[r] && r !== st.rid) vanish(jobs[r]); });
        if (!st.seen && host.seen) { st.seen = true; if (st.rid) seen[st.rid] = 1; try { host.seen(seen); } catch (e) { } }
      }
      await state();
      kick();
      return !!l;
    }
    // 돌아보기 전에: 폰의 지금 상태를 듣는다. 한 번 답하지 않았다고 모르는 채로 정하지 않는다. 끝내 듣지 못했으면 false: 어디까지 쌓였는지 모르는 것이라, 앞서 돌아본 것이 없으면 그 뒤를 조용했다고 하지 않고 모른다고 한다
    async function sure(rid) {
      for (var i = 0, t = now(), j, p; ; i++) {
        if (await (st.on && st.rid === rid ? state() : scan())) return true;
        if (i === AGAIN.length || now() - t >= SHORT) break;
        await pause(AGAIN[i]);
      }
      j = jobs[rid]; p = num((job(rid) || {}).plan);
      if (j && !(j.over && j.over.plan === p) && !(st.lookP && st.lookR === rid)) j.dim = p;
      return false;
    }
    function left(rid) { var j = jobs[rid], h; if (!j || j.dead || j.off == null) return 0; h = job(rid); return h ? pieces(ask4(j, h)).n : 0; }

    // ---- 말로 기록: 수업 녹음 중에는 마이크를 또 열지 않고, 폰이 녹음하고 있는 소리에서 그 시간만큼을 쓴다 ----
    function clipEnd(c) {
      if (clip === c) clip = null;
      clearTimeout(c.t); packing = c;
      if (!c.endT) c.endT = now() + 200;
      c.p = c.p || (async function () {
        var j = jobs[c.rid], i, end = 0, n, x, blob = null, a, wav;
        try {
          for (i = 0; i < 13 && j; i++) {   // 방금 한 말의 끝까지 폰에 저장되기를 잠깐 기다린다
            await state(); end = Math.min(j.total, oOf(j.marks, c.endT));
            if (j.total >= oOf(j.marks, c.endT) || !j.on || st.cut) break;
            await pause(200);
          }
          n = end - c.o;
          if (n >= 300 * RATE) {
            try { x = await call('pack', { rid: c.rid, off: c.o, len: n }, PACK_WAIT); blob = fileOf(x, c.o, n); } catch (e) { }
            if (!blob) { wav = [wavHead(n)]; for (a = c.o; a < end; a += READ) wav.push(await read(c.rid, a, Math.min(READ, end - a))); blob = new Blob(wav, { type: 'audio/wav' }); }
          }
        } catch (e) { blob = null; }
        if (packing === c) packing = null;
        if (j && j.off != null) freeTo(j);
        return blob;
      })();
      return c.p;
    }

    // ---- rec.js 와 같은 이름의 함수들 ----
    for (k in W) if (k !== 'clip' && k !== 'reset') R[k] = W[k];   // reset(마이크 다시 잡기)은 폰의 녹음기가 스스로 한다
    Object.defineProperty(R, 'clip', { enumerable: true, get: function () { return clip || W.clip; } });
    R.native = true; R.os = String(N.os || '');
    R.supported = function () { return true; };
    R.isOn = function () { return st.on; };
    R.error = function () { return st.err; };
    R.startedAt = function () { var j = mine(); return j && j.marks.length && !j.fresh ? tOf(j.marks, j.from) : st.sAt; };
    R.segment = function () {
      var j = mine(), h = j && job(j.rid), q, a, f;
      if (!st.on || !j) return null;
      if (!h || j.off == null || j.fresh) return { at: st.sAt, len: 30000, n: 1 };
      q = ask4(j, h); q.limit = 0; q.broke = false; a = pieces(q).at; f = firstAt(q, a);
      return { at: Math.round(tOf(j.marks, a)), len: f ? q.firstMs : q.segMs, n: f ? 1 : Math.max(2, j.n + 1) };
    };
    // o: rec.js 의 것(segSec·firstSec·onBlob·onState·onAlert)에 더해 rid 수업 id · startAt · endAt 끝날 시각 · until 이때 폰이 스스로 끈다
    //    cont 켜 둔 녹음이 끊겼다 이어지는 것 · over 예정 시각이 한참 지났다(꺼져 있으면 새로 켜지 않는다). onBlob 은 저장소에 들어간 뒤 true 가 되는 약속을 돌려준다
    R.start = function (o) {
      if (st.on) return st.rid === String((o || {}).rid) ? Promise.resolve(true) : R.stop().then(function () { return R.start(o); });
      if (st.startP) return st.stopReq ? st.startP.then(function () { return R.start(o); }) : st.startP;
      st.stopReq = false;
      return (st.startP = start1(o || {}).then(function (v) { st.startP = null; st.stopReq = false; return v; }, function (e) { st.startP = null; st.stopReq = false; st.on = false; st.errC = 'err'; st.err = FAIL.err; try { g.console.error(e); } catch (e2) { } emit(); return false; }));
    };
    // 녹음을 끈다. s(수업)를 주면 남은 소리를 이어서 받고, 주지 않으면 끄기만 한다
    R.stop = function (s) {
      var rid = st.on ? st.rid : '', j, at;
      if (!st.on) {
        if (st.startP) { st.stopReq = true; return Promise.resolve(); }
        if (!(s && jobs[s.id])) return Promise.resolve();
        rid = s.id;
      }
      st.on = false; st.cut = ''; st.tap = false; clearTimeout(st.pt);
      if (clip && clip.rid === rid && !clip.endT) clip.endT = now();
      return (async function () {
        j = jobOf(rid); if (!s) j.hold = now() + 20000;   // 취소한 수업일 수 있다: 지울지 정해질 때까지 받지 않는다
        await halt(j);
        at = s && s.endAt ? Math.min(s.endAt, now()) : now();
        st.gapLast = gapNow(j, at, true); logAdd('stop', 'gap ' + Math.round(st.gapLast / 1000) + 's');
        if (s) { j.hold = 0; kick(); }   // 남은 소리는 뒤에서 이어 받는다(그동안 left 가 센다)
        emit();
      })();
    };
    // 화면이 다시 보일 때, 그리고 녹음 줄의 경고를 눌렀을 때(tap): 끊겼거나 소리가 전혀 없으면 폰에 마이크를 다시 잡게 한다
    R.heal = function (tap) {
      if (!st.on) return W.heal();
      state().then(function () { if (st.on && !hidden() && (st.cut ? tap || st.cut !== 'call' : tap && st.deadOn) && now() - st.healAt > 2000) again(!st.cut); });
    };
    R.needTap = function () { return st.tap && tapNow(now()); };
    R.label = function () { return st.on ? st.lab || (st.S && st.S.label) || '' : W.label(); };
    R.fellBack = function () { return st.on ? st.fell : W.fellBack(); };
    R.silent = function () { return st.on && st.silent; };
    R.meterStopped = function () { return st.on ? false : W.meterStopped(); };
    // 마지막으로 소리가 들어온 때. 자다 깨어난 뒤 5분 동안은 말소리만 센다(밀린 소리를 아직 글로 바꾸지 않아, 음악 소리만으로 수업이 이어진다고 보지 않게)
    R.heard = function () {
      if (!st.on) return 0;
      if (st.look && now() - st.lookAt < 300000) return Math.max(st.look, st.tkAt);
      return st.cut ? Math.min(st.sndAt, st.cutAt) : st.sndAt;
    };
    R.level = function () {
      if (!st.on) return W.level();
      st.lvAt = now();
      return !st.at || now() - st.at > 2500 ? null : st.cut ? 0 : T.lvl(T.db(st.pk));
    };
    R.levelInfo = function () {
      if (!st.on) return W.levelInfo();
      var n = now(), ok = !!st.at && n - st.at < 2500;
      return { db: ok && !st.cut ? Math.round(T.db(st.pk) * 10) / 10 : null, clip: ok && !st.cut && st.clipQ.filter(function (t) { return n - t <= 2000; }).length >= 3, dead: ok && (!!st.cut || st.deadOn), speech: !st.cut && !!st.spAt && n - st.spAt < 15000 };
    };
    R.inputInfo = function () { return st.on ? { label: R.label(), raw: true, ec: false, rate: 16000, mime: 'audio/mp4', fell: st.fell } : W.inputInfo(); };
    R.note = function (k1, v) { if (st.on) logAdd(k1, v); else W.note(k1, v); };
    R.log = function () { return st.log.map(function (x) { return { t: x.t, k: x.k, v: x.v }; }); };
    R.gapMs = function () { return st.on ? gapNow(mine(), now(), !!st.cut) : st.gapLast; };
    R.pref = function () { return { id: st.pref.id, label: st.pref.label, raw: true }; };
    R.devices = async function () { return (await micList()).map(function (x) { return { id: 'n:' + x.id, label: x.label || (x.ext ? '무선·유선 마이크' : '폰 마이크'), ext: x.ext }; }); };
    R.setPref = async function (p) {
      p = p || {};
      var id = String(p.id || ''), lab = String(p.label || ''), same = st.pref.id === id && st.pref.label === lab;
      st.pref = { id: id, label: lab, raw: true };
      try { await W.setPref({ id: '', label: '', raw: p.raw !== false }); } catch (e) { }   // 웹의 시험 녹음은 폰이 고른 입력으로 한다(웹과 앱의 마이크 번호는 서로 다르다)
      if (same || !st.on) return;
      st.swapAt = now(); if (st.agP) await st.agP; await again(); await checkMic(false);
    };
    R.onDevices = function (f) { st.devF = f || null; W.onDevices(f); };
    R.probeStart = async function () { return st.on || st.startP ? true : ours(W.probeStart()); };
    R.test = function (ms) { return st.on ? Promise.reject(new Error('수업 녹음 중에는 시험 녹음을 하지 않습니다')) : ours(W.test(ms)); };
    R.clipOn = function () { return clip ? !clip.endT : W.clipOn(); };
    R.clipStart = async function (o) {
      o = o || {};
      if (clip && clip.endT) await clipEnd(clip);   // 끊긴 채 남아 있던 앞 녹음은 치운다
      if (clip) return true;
      if (!st.on) return ours(W.clipStart(o));
      clipLeft = null; await state();
      var j = mine(); if (!st.on || !j) throw new Error(FAIL.err);
      if (st.cut) throw new Error(CUT[code()] || CUT.err);
      if (clip) return true;
      var c = clip = { rid: st.rid, o: Math.max(j.kept, Math.min(j.total, oOf(j.marks, now() - 300))), endT: 0, t: null, p: null };
      c.t = setTimeout(function () { if (clip !== c) return; clipLeft = clipEnd(c); if (typeof o.onStop === 'function') clipLeft.then(function (b) { try { o.onStop(b); } catch (e) { } }); }, Math.max(1000, Number(o.maxMs) > 0 ? Number(o.maxMs) : CLIP_MAX_MS));
      return true;
    };
    R.clipStop = function () { if (clip) return clipEnd(clip); var p = clipLeft; clipLeft = null; return p || W.clipStop(); };

    // ---- 설치형 앱에만 있는 것(app.js · views.js 가 Nat 으로 부른다) ----
    // app.js 가 자료를 다 읽은 뒤 한 번 부른다. 그때부터 폰에 남은 소리를 받는다
    R.host = function (h) {
      host = h || {};
      Object.keys(jobs).forEach(function (r) { seat(jobs[r]); });
      st.bootP = Promise.race([scan(), pause(15000)]).then(function () { st.bootP = null; kick(); }, function () { st.bootP = null; });
      if (g.setInterval) g.setInterval(function () { if (host.job && !hidden()) scan(); }, 300000);   // 놓친 것이 있어도 5분 안에 다시 살핀다
      return st.bootP;
    };
    R.sweep = function () { return scan(); };
    R.rid = function () { return st.on ? st.rid : ''; };
    R.has = function (rid) { return !!jobs[rid] && !jobs[rid].dead; };
    R.left = left;
    // 지우기: 동의를 철회했거나 취소·삭제한 수업. 받던 것도 버리고 폰에서 바로 지운다
    R.drop = function (rid) {
      var j = jobs[rid]; if (!j) return Promise.resolve(true);
      j.dead = true; j.hold = 0;
      if (st.on && st.rid === rid) { st.on = false; clearTimeout(st.pt); }
      if (clip && clip.rid === rid) { clearTimeout(clip.t); clip = null; }
      return kill(j).then(function (ok) { if (!ok) kick(j.next - now()); return ok; });
    };
    // 아직 폰의 소리를 따라잡는 중인가. 그동안에는 수업을 끝낼지 정하지 않는다
    R.syncing = function (rid) { return (st.want = syncing(rid || st.rid)); };
    function stale(rid) { return st.on && st.rid === rid && now() - st.at > (hidden() ? 12000 : 5000); }
    function syncing(rid) {
      var j = jobs[rid], n = now(), q;
      if (st.bootP || st.startP) return true;
      if (stale(rid)) {   // 낡은 상태로 정하지 않는다. 폰이 1분 넘게 답하지 않으면 기다리지 않는다
        if (!st.lateAt) st.lateAt = n;
        state().then(loop);
        return n - st.lateAt < MUTE_MS;
      }
      if ((st.woke && st.on && st.rid === rid) || (st.lookP && st.lookR === rid)) return true;
      if (!j) return false;
      q = whenOf(job(rid));
      if (older(j, q, n)) { lookBack(j); return true; }
      if (waiting(j, q.plan)) return true;
      if (q.plan && j.over && j.over.plan === q.plan) return false;   // 끝난 때를, 또는 아직 이어지는 것을 벌써 안다: 남은 소리를 다 받지 않아도 정할 수 있다
      return !!(j.off != null && left(rid) && (kick(), !j.waitAt || n - j.waitAt < 30000));
    }
    // 끝났는지 조용한지 아직 모른다: 더 들어 보고 정한다(endOf 의 wait). 아니면 null
    function waiting(j, plan) { return plan && j.wait && j.wait.plan === plan ? j.wait : null; }
    // 앞서 들은 답이 낡아 다시 들어 봐야 하는가
    function older(j, q, n) {
      var w = waiting(j, q.plan), o = q.plan && j.over && j.over.plan === q.plan ? j.over : null, spoke = st.on && st.rid === j.rid && n - st.lookAt > 5000 ? st.tkAt : 0;
      if (w) return n >= q.base + HOLD_MS || (!st.cut && (n >= w.at || spoke > w.n));
      if (!o) return false;
      // 돌아볼 때는 말하고 있었는데 2분 넘게 조용하다(끝났는지 말이 작아진 것인지 본다), 또는 돌아본 지 오래다(이 화면이 드문드문 들은 것으로는 그사이 3분 넘게 끊겼다가 다시 들린 말인지 모른다)
      if (o.still) return n - still(j, q.plan) > STILL_MS || n - o.at > QUIET_MS;
      return !o.more && spoke > o.n;                         // 끝난 것으로 보고 10초를 세는 사이에 다시 말소리가 들린다
    }
    // 돌아볼 때 말하고 있었으면(j.over.still) 그 말소리가 마지막으로 들린 때. 그 뒤로 이 화면이 들은 것(tkAt)까지 센다. 아니면 0
    function still(j, plan) { var o = j.over; return o && o.still && o.plan === plan ? Math.max(o.at, st.rid === j.rid ? st.tkAt : 0) : 0; }
    // 예정 시각을 넘겨 화면이 꺼져 있던 수업이 언제 끝났는가: { at 끝난 때, more 그 뒤에도 말소리가 있었다(said 끊기기 전의 마지막 말, next 다시 들린 때, low 작은 말이다, hole 그사이 녹음이 끊겨 있던 곳 { t 부터, ms 동안 }), off 녹음이 꺼진 때,
    // cut 그때 녹음이 꺼져 그 뒤는 모른다 · early 말소리가 예정 종료 앞에서 다시 들렸다(at 도 예정 종료보다 이르다) · dead 끄지 않은 녹음이 꺼져 있다 }. 아직 이어지고 있거나 깨어 있던 수업이면 null
    // hand: “수업 종료”를 눌렀다. 끝난 것은 아는 일이라 더 들어 보거나 녹음이 왜 꺼졌는지 묻지 않는다
    R.over = function (rid, hand) {
      var j = jobs[rid], q = j ? whenOf(job(rid)) : {}, o = j && j.over, w = q.plan ? waiting(j, q.plan) : null, at, k;
      if (w) return hand ? { at: Math.max(q.base, w.last), plan: q.plan, more: false, last: w.last } : null;
      if (!o || !q.plan || q.plan !== o.plan) return null;
      if (!o.still) { if (!hand || !o.dead) return o; at = {}; for (k in o) at[k] = o[k]; at.more = false; return at; }
      at = still(j, o.plan); return now() - at > STILL_MS ? { at: Math.max(q.base, at), plan: o.plan, more: false, last: at, brief: true } : null;   // syncing 이 다시 들어 보게 하지만, 폰이 답하지 않으면 여기까지 안다
    };
    // 이 화면이 듣기에는 조용하다. 그것만으로 끝내지 않고 폰에 쌓인 소리를 들어 본다(이 화면은 드문드문 듣고, 화면이 꺼져 있거나 말이 작으면 놓친다). 듣기 시작했으면 true, 벌써 알거나 들을 것이 없으면 false
    R.check = function (rid) {
      var j = jobs[rid], h = j ? job(rid) : null, q = whenOf(h);
      if (!h || j.dead || !h.want || !q.plan || now() <= q.base || j.dim === q.plan || waiting(j, q.plan) || (j.over && j.over.plan === q.plan)) return false;
      lookBack(j); return (st.want = true);
    };
    // 돌아본 소리에서 말소리가 지금까지 이어지고 있다. 아직 글로 바꾸지 않았어도 수업이 이어진다는 근거가 된다
    R.held = function (rid) { var j = jobs[rid], h = j && j.over ? job(rid) : null; return !!h && !!still(j, num(h.plan)) && !R.over(rid); };
    // 폰이 답하지 않아 예정 시각 뒤의 소리를 듣지 못했다. 아직 듣는 중이어도 모르는 것이다
    R.unsure = function (rid) { var j = jobs[rid], h = job(rid); return !!(h && h.plan) && (stale(rid) || !!(st.lookP && st.lookR === rid) || !!j && j.dim === num(h.plan)); };
    // 손으로 끝낼 때: 폰에 쌓인 소리를 지금까지 들어 본다. 다 들으면 over 가 답한다
    R.look = async function (rid) {
      if (st.bootP) await st.bootP;
      if (st.startP) await st.startP;
      if (!(await sure(rid))) return;
      var j = jobs[rid]; if (!j || j.dead || !due(j)) return;
      await (st.lookP && st.lookR === rid ? st.lookP : lookBack(j));
    };
    // 폰에 어떤 녹음이 남아 있는지 아직 듣지 못했다(앱을 막 켰다)
    R.booting = function () { return !host.job || !!st.bootP; };
    // 폰이 이 앱의 배터리 사용을 제한하고 있다(안드로이드): 화면을 끄면 몇 초 만에 마이크를 막는다
    R.limited = function () { return !!(st.info && st.info.bat === 'limited'); };
    // 수업 시간이 바뀌었으면 폰에 알린다. 그대로면 아무것도 하지 않는다
    R.plan = function (o) {
      if (!st.on || !o) return;
      var key = [o.startAt, o.endAt, o.until].join(); if (st.plan === key) return;
      st.plan = key; st.o.startAt = o.startAt; st.o.endAt = o.endAt; st.o.until = o.until;
      call('plan', { rid: st.rid, startAt: o.startAt, endAt: o.endAt, until: o.until }, SHORT).then(null, function () { if (st.plan === key) st.plan = ''; });
    };
    // 어디까지 받았는지(수업에 적어 둔다). 아직 모르면 null
    R.pos = function () { var j = mine(); return j && j.off != null ? { off: j.off, end: j.off ? Math.round(tEnd(j.marks, j.off)) : 0, t0: j.t0, from: j.from } : null; };
    // 지금 왜 멈춰 있는지. 멈춰 있지 않거나 막 끊긴 참이면 ''
    R.cutText = function () { return st.on && st.cut && now() - st.cutAt >= CUT_MIN_MS ? CUT[code()] || CUT.err : ''; };
    R.cutCode = function () { return st.on ? code() : ''; };
    R.errCode = function () { return st.err ? st.errC : ''; };
    R.detach = function () { host = {}; st.on = false; st.o = null; clearTimeout(st.pt); clearTimeout(st.wT); };   // 이 화면만 물러난다. 폰의 녹음은 그대로 둔다
    R.info = function (fresh) { if (fresh) st.infoAt = 0; if (st.info && now() - st.infoAt < 3000) return Promise.resolve(st.info); return call('info', {}, SHORT).then(function (x) { st.info = x || {}; st.infoAt = now(); return st.info; }); };
    R.settings = function (what) { st.infoAt = 0; return call('settings', { what: what || 'app' }, SHORT); };
    R.ask = function (what) { st.infoAt = 0; return call('ask', { what: what }); };
    R.awake = function (on) { on = !!on; if (st.aw === on) return; st.aw = on; call('awake', { on: on }, SHORT).then(null, function () { st.aw = null; }); };
    // 공유 창과 파일 저장 창. 사용자가 그만두면 false
    R.share = function (d) { return call('share', { title: d.title || '', text: d.text || '', url: d.url || '' }).then(function () { return true; }, function (e) { if (e && e.code === 'cancel') return false; throw e; }); };
    // 파일은 나누어 넘긴다: 백업은 수십 MB 가 될 수 있어 한 번에 넘기면 폰의 앱이 꺼진다. 창은 끝 토막을 받은 뒤에 뜨므로 그 답은 끝없이 기다린다
    R.save = async function (name, blob) {
      var o = 0, n, end;
      try {
        for (; !end; o += n) {
          n = Math.min(PART, blob.size - o); end = o + n >= blob.size;
          await call('save', { name: name, type: blob.type || 'application/octet-stream', off: o, b64: await b64Of(blob, o, n), end: end }, end ? 0 : READ_WAIT); if (!end) await pause();
        }
        return true;
      } catch (e) { if (e && e.code === 'cancel') return false; throw e; }
    };

    // 자료의 사본을 웹 저장소 밖(앱의 자기 파일)에 두고 읽는다. 언제 두고 언제 되살리는지는 app.js 가 정한다
    // 폰이 웹 엔진의 저장 프로세스를 끄면 들고 있던 파일은 오류 없이 빈 것이 된다: 읽은 길이까지 맞아야 넘긴다
    async function b64Of(blob, o, n) {
      var x = !n ? '' : await new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(String(f.result).replace(/^[^,]*,/, '')); }; f.onerror = function () { no(f.error || new Error('read')); }; f.readAsDataURL(blob.slice(o, o + n)); });
      if (x.length !== 4 * Math.ceil(n / 3)) throw new Error('파일을 읽지 못했습니다'); return x;
    }
    // blob 이 null 이면 그 사본을 지운다. 빈 파일은 받지 않는다(폰은 0바이트를 지우라는 말로 듣는다)
    R.keep = async function (name, blob) {
      var o = 0, all = blob ? blob.size : 0, n, end; if (blob && !all) throw new Error('빈 사본입니다');
      for (; !end; o += n) {
        n = Math.min(PART, all - o); end = o + n >= all;
        await call('keep', { name: name, off: o, b64: await b64Of(blob, o, n), end: end }, READ_WAIT); await pause();
      }
    };
    // 둔 사본이 정말 있는가. 첫 한 바이트만 물어본다
    R.isKept = async function (name) { try { await call('kept', { name: name, off: 0, len: 1 }, SHORT); return true; } catch (e) { if (e && e.code === 'gone') return false; throw e; } };
    // { at 둔 때, blob }. 둔 것이 없으면 null
    R.kept = async function (name) {
      var a = [], o = 0, x, b;
      do {
        try { x = await call('kept', { name: name, off: o, len: PART }, READ_WAIT); } catch (e) { if (!o && e && e.code === 'gone') return null; throw e; }
        b = bytesOf(x.b64 || ''); if (Number(x.off) !== o || !b.length) throw new Error('사본을 끝까지 읽지 못했습니다');
        a.push(b); o += b.length;
      } while (o < num(x.size));
      return { at: num(x.at), blob: new Blob(a) };
    };

    // 앱이 화면에 다시 나타났다: 기다리던 켜기를 다시 하고, 폰의 상태를 바로 묻는다
    function front() {
      if (st.on && st.hidAt && now() - st.hidAt >= WAKE_MS) st.woke = true;
      st.hidAt = 0; st.visAt = now(); st.aw = null;
      st.front.splice(0).forEach(function (f) { f(); });
      if (st.on) state().then(loop); else kick();
    }
    function away() { if (!st.hidAt) st.hidAt = now(); }
    if (hidden()) away();
    try { N.on(function (name, d) { if (name === 'state') onS(d); else if (name === 'front' && d) { if (!d.on) away(); else if (!hidden()) front(); } }); } catch (e) { }
    try { g.document.addEventListener('visibilitychange', function () { if (hidden()) away(); else front(); }); } catch (e) { }
    R._n = { st: st, jobs: jobs, work: work, scan: scan, state: state };
    return R;
  }
  try { if (g.NGNative && Number(g.NGNative.v) >= 1 && typeof g.NGNative.call === 'function' && NG.Rec && !NG.Rec.native) NG.Rec = make(g.NGNative, NG.Rec); } catch (e) { try { g.console.error(e); } catch (e2) { } }
  NG.F = NG.F || {}; NG.F.recnative = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
