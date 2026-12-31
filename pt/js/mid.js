/* 내셔널짐 PT 수업일지 — 수업 중간 정리
   통역하는 사람이 앞말을 기억하며 듣듯이, 받아쓴 구간이 올 때마다 값싼 AI가 앞 구간과 견주어 지금 하는 운동과 잘못 받아쓴 말을 메모한다(AI.mid).
   메모를 쓰는 곳은 셋이다.
   1) 다음 구간을 받아쓸 때 엔진에 먼저 알려 줄 말(words). 이 수업에서 실제로 나온 말만 알려 준다: 지난 수업의 운동을 알려 주면 하지 않은 운동이 글에 생길 수 있다
   2) 수업 뒤의 AI 정리가 견주어 볼 자료(notes). 근거로는 쓰지 않는다. 일지에 들어가는 것은 받아쓴 글에서 직접 찾은 것뿐이다
   3) 수업 화면의 "지금까지 알아들은 운동"(line). 알아듣지 못한 운동이 있으면 선생님이 그 자리에서 이름을 한 번 더 말할 수 있다
   저장 서버가 이 길을 알릴 때만(/__ver 의 mid), 수업 중에만 묻는다. 녹음과 받아쓰기와 수업 뒤의 정리는 이것을 기다리지 않는다: 답이 늦거나 오지 않아도 예전과 똑같이 움직인다.
   s.mid = { did: [견주어 본 구간 번호], ex, fix, w(모양은 logic.js 의 L.gateMid), n: 물은 횟수, no: 답을 받지 못한 횟수, in, out: 쓴 토큰 } */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var M = NG.M, S = NG.S, L = NG.L;
  var LEAST = 60;               // 새로 받아쓴 글이 이만큼(글자)은 되어야 묻는다. 그보다 적으면 다음 구간과 함께 본다
  var BACK = 2, MOST = 3;       // 함께 보내는 앞 구간의 수, 한 번에 새로 보는 구간의 수
  var REST = 600000;            // 잇달아 두 번 답을 받지 못하면 쉬는 시간
  var busy = false, bad = 0, rest = 0;

  function num(s, k) { return Number(s.mid && s.mid[k]) || 0; }
  function did(s) { return (s.mid && s.mid.did) || []; }
  function size(t) { return L.evNorm(t).length; }
  function off() { return !S.ready || (g.navigator && navigator.onLine === false) || Date.now() < rest || !(NG.AI && NG.AI.midV && NG.AI.midV()) || NG.AI.left('mid') <= 0; }
  // 이 회원의 글을 AI에 보내도 되는가: 수업 중에도 보낸다고 적은 5판부터
  function may(s) { var m = s && M.member(s.memberId); return !!m && M.recOk(m) && M.sttMaiOk(m); }

  // 아직 견주어 보지 않은 가장 앞의 구간부터, 그 앞의 두 구간을 붙여서. 볼 것이 모자라면 null
  function pack(s, more) {
    var all = L.segmentsOf(s), seen = {}, a = 0, i, n = 0, part;
    did(s).forEach(function (q) { seen[q] = 1; });
    while (a < all.length && seen[all[a].i]) a++;
    for (i = a; i < all.length && (i < a + MOST || n < LEAST); i++) if (!seen[all[i].i]) n += size(all[i].t);   // 말이 거의 없던 구간이 이어지면 그만큼 더 묶는다
    if (n < LEAST) return null;
    part = all.slice(Math.max(0, a - BACK), i);
    return M.hideName(M.member(s.memberId).name, Object.assign({ segments: part, new_from: all[a].i, so_far: L.midNotes(s.mid) || { exercises: [], fixes: [] } }, more ? more(s) : {}));
  }

  var Mid = NG.Mid = {
    on: null,   // 메모가 바뀌었을 때 부를 것(app.js)
    // 받아쓴 구간이 들어온 뒤에 부른다. more(s) = 견주어 볼 이름들 { known_names, misheard }
    look: async function (s, more) {
      if (busy || !s || s.status !== 'live' || off() || !may(s) || NG.pendingOf(s.id)) return;   // 받아쓸 것이 남아 있으면 그것까지 온 뒤에 한꺼번에 본다
      var p = pack(s, more), r = null, got = null, sid = s.id; if (!p) return;
      busy = true;
      try { r = await NG.AI.mid(p); got = r && L.gateMid(r.raw, p.segments, NG.Look.people()); } catch (e) { try { console.error(e); } catch (_) { } }
      busy = false;
      s = M.session(sid);
      if (!s || !may(s) || !(s.status === 'live' || (s.status === 'draft' && s.aiState === 'wait'))) return;   // 그 사이에 지웠거나, 동의를 거두었거나, 정리가 이미 시작됐다
      var mid = s.mid = Object.assign({ did: [], ex: [], fix: [], w: [], n: 0, no: 0, in: 0, out: 0 }, s.mid);
      mid.n++;
      if (r && r.use) { mid.in += Number(r.use.input_tokens) || 0; mid.out += Number(r.use.output_tokens) || 0; }
      if (got) {
        bad = 0; mid.did = did(s).concat(p.segments.map(function (x) { return x.i; })).filter(function (q, i, l) { return l.indexOf(q) === i; });
        L.midMerge(mid, got);
      } else { mid.no++; if (++bad >= 2) { bad = 0; rest = Date.now() + REST; } }
      M.touchSession(s);
      if (Mid.on) Mid.on(s);
      if (got) return Mid.look(s, more);   // 그 사이에 더 들어온 구간
    },
    // 이 수업의 다음 소리를 받아쓸 때 엔진에 먼저 알려 줄 말들
    words: function (s) { return s && s.mid && may(s) ? L.midWords(s.mid, L.segmentsOf(s), NG.Look.people(), 40) : []; },
    // 수업 뒤의 AI 정리에 함께 보낼 메모(없으면 null)
    notes: function (s) { return s && s.mid ? L.midNotes(s.mid) : null; },
    // 수업 화면에 보일 것: { n: 알아들은 운동의 이름들(확인이 필요한 것은 sure 가 거짓), ask: 가장 새로 본 구간에 이름을 알아듣지 못한 운동이 있는가 } 또는 null
    line: function (s) {
      var ex = (s && s.mid && s.mid.ex) || [], q = Math.max.apply(null, [0].concat(did(s || {}))), last = ex.filter(function (x) { return x.q === q; });
      return ex.length ? { n: ex.filter(function (x) { return x.n; }).map(function (x) { return { n: x.n, sure: x.s > 0 }; }), ask: !!last.length && !last.some(function (x) { return x.n; }) } : null;
    },
    // 일지 확인 기록에 적을 숫자
    count: function (s) { return s && s.mid ? { n: num(s, 'n'), no: num(s, 'no'), in: num(s, 'in'), out: num(s, 'out') } : undefined; },
    _t: { pack: pack, reset: function () { busy = false; bad = 0; rest = 0; } }
  };
  NG.F = NG.F || {}; NG.F.mid = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
