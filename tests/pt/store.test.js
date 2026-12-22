/* PT 수업일지 — store.js 검사(node tests/pt/store.test.js). 실패하면 종료 코드 1.
   이름은 모두 지어낸 것이다(김회원, 박트레이너). */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const PT = path.join(__dirname, '../../pt/'), P = PT + 'js/';
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store'].forEach((f) => require(P + f + '.js'));   // 저마다 globalThis.NG 에 붙는다
const NG = globalThis.NG, U = NG.U, L = NG.L, M = NG.M, S = NG.S, DB = NG.DB;

let n = 0;
function ok(name) { n++; console.log('ok ' + n + ' ' + name); }

// logic.js 의 새 도우미(30-ai-logic.md C6)가 아직 없을 때만, 이 파일 안에서 계약대로 채운다.
const stubbed = [];
function ensure(name, fn) { if (typeof L[name] !== 'function') { L[name] = fn; stubbed.push('L.' + name); } }
ensure('performed', (e) => !!e && !e.need && (e.did === true || L.filledSets(e).some((x) => x.done === true)));
ensure('entryFb', (e) => {
  const fb = (e && e.fb) || {};
  return { w: typeof fb.w === 'string' ? fb.w : '', f: typeof fb.f === 'string' ? fb.f : '', c: Array.isArray(fb.c) ? fb.c.filter((x) => typeof x === 'string' && x) : [] };
});
ensure('prevSets', (sessions, s, e) => {
  const k = U.norm(e.name);
  const list = (sessions || []).filter((x) => x && x.id !== s.id && x.status === 'done' && x.startAt < s.startAt).sort((a, b) => b.startAt - a.startAt);
  for (const x of list) {
    for (const en of x.entries || []) {
      if (U.norm(en.name) === k && L.performed(en)) { const t = L.setsSummary(en, true); if (t) return { text: t, at: x.startAt }; }
    }
  }
  return null;
});

// ---- 1.7.3 의 리포트 내용 만들기(pt/js/store.js)와 리포트 그리기(pt/js/report.js)를 그대로 옮겨 둔 것. 예전 것과 견주는 기준이다. ----
const g = globalThis;
  function oldReportPayload(s) {
    var m = M.member(s.memberId) || { name: '' }, all = M.sessionsOf(s.memberId);
    return {
      t: 's', v: 1, br: s.branch || S.set.branch || '', tr: s.trainer || S.set.trainer || '', n: m.name,
      d: s.startAt, e: s.endAt, no: s.no || null, tot: s.tot || null,
      // 종목 한 줄 = [이름, 부위, 세트 요약, 메모, 최고 기록이면 이전 최고(아니면 ''), 볼륨, 무게를 썼는지 1·0, 사진·영상]
      ex: (s.entries || []).map(function (en) {
        var pr = L.prOf(all, s, en), wt = NG.XI ? NG.XI.weightedOf(en) : null;
        // 8번째 칸: 올린 사진·영상 [키, 'p'|'v'] (올리기 끝난 것만, 종목당 6개)
        var md = (en.media || []).filter(function (x) { return x && x.k && x.up && !x.bad; }).slice(0, 6).map(function (x) { return [x.k, x.t === 'v' ? 'v' : 'p']; });
        var row = [en.name, en.part || '', L.setsSummary(en, true), en.note || '', pr ? pr.prevLabel : '', L.entryVolume(en), wt === true ? 1 : wt === false ? 0 : null];
        if (md.length) row.push(md);
        return row;
      }).filter(function (r) { return r[2]; }),
      vo: L.sessionVolume(s), imp: s.imp ? 1 : 0,
      cp: U.lines(s.coaching), cd: s.cond || '', hw: U.lines(s.homework), sm: s.summary || '',
      np: s.next && s.next.items && s.next.items.length ? { f: s.next.focus || '', it: s.next.items.map(function (it) { return [it.name, L.planItemText(it), it.note || '']; }) } : null
    };
  };
  // 회원 운동일지 주소에 올리는 내용: 확정한 수업 최근 L.LOG_MAX 개(새것부터)
  function oldLivePayload(mid) {
    var m = M.member(mid) || { name: '' };
    var done = M.sessionsOf(mid).filter(function (s) { return s.status === 'done'; }).slice(0, L.LOG_MAX), last = done[0];
    var ss = done.map(function (s) { var p = oldReportPayload(s); delete p.t; delete p.v; delete p.br; delete p.tr; delete p.n; return p; });
    return { t: 'm', v: 1, n: m.name, br: (last && last.branch) || S.set.branch || '', tr: (last && last.trainer) || S.set.trainer || '', up: Date.now(), ss: ss };
  };
const oldRender = (function () {
  var esc = U.esc;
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
  return sessionHtml;
})();

const DAY = 86400000, T0 = Date.UTC(2026, 11, 1, 1, 0, 0);   // 2026-12-01 10:00 KST
function set(w, r, done) { return { w: w, r: r, done: done !== false }; }
function entry(name, part, sets, extra) { return Object.assign({ id: U.uid('e'), name: name, part: part, unit: 'rep', sets: sets, note: '', src: 'manual' }, extra || {}); }
// 1.7 이 저장하던 모양 그대로의 수업(새 칸 없음)
function oldSession(id, mid, at, entries, more) {
  return Object.assign({
    id: id, memberId: mid, status: 'done', startAt: at, endAt: at + 50 * 60000, planMin: 50, extraMin: 0, no: 1, tot: 20,
    trainer: '박트레이너', branch: '시험점', tx: [], memos: [], feel: '', pain: '', rec: false, entries: entries,
    coaching: '무릎과 발끝 방향 맞추기\n- 호흡은 내려갈 때 들이마시기', cond: '컨디션 보통.', homework: '하루 20분 걷기', summary: '하체 위주로 진행했습니다.',
    tnote: '', next: { focus: '하체', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번 전 세트 완료 → +5kg' }] },
    uncertain: [], edited: {}, aiState: 'ok', confirm: { m: 'trainer', at: at + 50 * 60000, by: '박트레이너', consentAt: null, sig: null }, createdAt: at, updatedAt: at
  }, more || {});
}
function reset() { S.members = []; S.sessions = []; S.ledger = []; S.inbody = []; }
function noJunk(html) { assert(!/undefined|NaN|\[object Object\]/.test(html), '그린 글에 undefined/NaN/[object Object] 가 있다'); }

(async function () {
  await M.load();
  assert.strictEqual(DB.memOnly, true);

  // ---------- 버전·서비스 워커 목록 ----------
  (function () {
    const ver = NG.VER;
    assert.strictEqual(ver, '2.0.0');
    const sw = fs.readFileSync(PT + 'sw.js', 'utf8');
    assert(sw.indexOf("var VER = '" + ver + "';") >= 0, 'sw.js VER');
    const core = eval('(function(){ var VER = ' + JSON.stringify(ver) + '; return ' + /var CORE = (\[[\s\S]*?\]);/.exec(sw)[1] + '; })()');
    ['index.html', 'report.html', 'log.html'].forEach((f) => {
      const html = fs.readFileSync(PT + f, 'utf8');
      const refs = []; html.replace(/(?:src|href)="((?:js|css)\/[^"]+)"/g, (m, u) => { refs.push(u); return m; });
      assert(refs.length >= 3, f + ' 에서 파일을 찾지 못했다');
      refs.forEach((u) => {
        assert.strictEqual(u.split('?v=')[1], ver, f + ' ' + u + ' 의 버전');
        assert(core.indexOf(u) >= 0, 'sw.js CORE 에 ' + u + ' 가 없다');
      });
      assert(!/\?v=(?!2\.0\.0)/.test(html), f + ' 에 다른 버전이 남아 있다');
    });
    core.filter((u) => /^(js|css)\//.test(u)).forEach((u) => assert(fs.existsSync(PT + u.split('?')[0]), 'CORE 의 ' + u + ' 파일이 없다'));
    ok('버전 2.0.0 이 util.js·sw.js·html 세 곳에 같고, sw.js 목록이 화면이 읽는 파일을 모두 담는다');
  })();

  // ---------- 설정 기본값 ----------
  assert.strictEqual(S.set.micProc, false);
  assert(!('micRaw' in S.set));
  ok('설정 기본값 micProc=false, micRaw 는 기본값에 없다');

  // ---------- sttNewOk ----------
  assert.strictEqual(M.sttNewOk(null), false);
  assert.strictEqual(M.sttNewOk({ consent: null }), false);
  assert.strictEqual(M.sttNewOk({ consent: { rec: true, at: 1 } }), false);          // 판 표시가 없으면 1판
  assert.strictEqual(M.sttNewOk({ consent: { v: 3, rec: true } }), false);
  assert.strictEqual(M.sttNewOk({ consent: { v: 4, rec: true } }), true);
  assert.strictEqual(M.sttNewOk({ consent: { v: 5, rec: true } }), true);
  assert.strictEqual(M.consentVer({ consent: { v: 4 } }), 4);
  assert.strictEqual(M.liveLogOk({ consent: { v: 3, rec: true } }), true);           // 운동일지 주소 기준(3판)은 그대로
  assert.strictEqual(M.consentTimeRule({ consent: { v: 1 } }), true);
  ok('sttNewOk: 4판 이상 동의만 새 받아쓰기 업체로 보낸다');

  // ---------- addTx ----------
  reset();
  await M.putMember({ id: 'm1', name: '김회원', consent: { v: 4, rec: true, auto: true, at: T0 }, nextPlan: null });
  (function () {
    const s = M.startLesson('m1');
    assert.strictEqual(s.high, '');
    assert.strictEqual(M.addTx(s.id, 1, ''), undefined);
    assert.strictEqual(M.addTx('없는수업', 1, '글'), undefined);
    assert.deepStrictEqual(s.tx, []);
    M.addTx(s.id, 1, '스쿼트 스무 킬로 열두 개 갑니다');
    assert.deepStrictEqual(s.tx[0], { q: 1, t: '스쿼트 스무 킬로 열두 개 갑니다' });            // meta 없이 부르면 1.7 과 같은 모양
    const turns = [{ s: 0, e: 3.2, sp: 0, t: '하나 둘 셋' }, { s: 3.4, e: 4, sp: 1, t: '네' }];
    const row = M.addTx(s.id, 2, 'A: 하나 둘 셋 B: 네', { at: 181000, dur: 179.6, eng: 'scribe_v3', turns: turns });
    assert.deepStrictEqual(s.tx[1], { q: 2, t: 'A: 하나 둘 셋 B: 네', at: 181000, dur: 179.6, eng: 'scribe_v3', turns: turns });
    assert.strictEqual(row, s.tx[1]);
    M.addTx(s.id, 3, '글', { at: 'x', dur: NaN, eng: '', turns: [] });
    assert.deepStrictEqual(s.tx[2], { q: 3, t: '글' });                                          // 쓸 수 없는 값은 붙이지 않는다
    M.addTx(s.id, 4, '글 둘', { at: 0, eng: 'whisper-large-v3', turns: undefined });
    assert.deepStrictEqual(s.tx[3], { q: 4, t: '글 둘', at: 0, eng: 'whisper-large-v3' });
    assert.strictEqual(M.transcript(s), '스쿼트 스무 킬로 열두 개 갑니다 A: 하나 둘 셋 B: 네 글 글 둘');
    ok('addTx: meta 없이 예전 모양, meta 가 있으면 at·dur·eng·turns 를 붙인다');

    // 자동 확인의 근거(구간 수·글자 수): 말한 사람 표시는 글자로 세지 않는다
    const a = { tx: [{ q: 1, t: 'A: 네 B: 네 A: 좋아요 B: 네 A: 하나 B: 둘' }] };
    assert.deepStrictEqual(M.textRecord(a), { n: 1, ch: 9 });
    assert.deepStrictEqual(M.textRecord({ tx: [{ q: 1, t: '스쿼트 20 킬로' }, { q: 2, t: '   ' }, { q: 3, t: 'B: ' }] }), { n: 1, ch: 7 });
    const d = { memberId: 'm1', tx: [{ q: 1, t: 'A: 네 B: 네 A: 좋아요 B: 네 A: 하나 B: 둘 A: 셋 B: 넷 A: 다섯' }] };   // 표시까지 세면 30자가 넘는다
    assert(d.tx[0].t.replace(/\s+/g, '').length >= M.TEXT_MIN);
    assert.strictEqual(M.autoState(d), 'notext');
    assert.strictEqual(M.autoState({ memberId: 'm1', tx: [{ q: 1, t: 'A: 스쿼트 이십 킬로 열두 개 세 세트 갑니다 B: 네 알겠습니다 A: 무릎이 안으로 모이지 않게 하세요' }] }), 'ok');
    assert.strictEqual(M.autoState({ memberId: 'm1', imp: 1, tx: d.tx }), 'off');
    ok('textRecord/autoState: 받아쓴 글자만 세고, 30자 기준은 그대로다');
    M.deleteSession(s.id);
  })();

  // ---------- reportPayload: 1.7 수업 ----------
  reset();
  await M.putMember({ id: 'm1', name: '김회원', consent: null, nextPlan: null });
  (function () {
    const s1 = oldSession('s1', 'm1', T0, [
      entry('스쿼트', '하체', [set(20, 12), set(20, 12), set(20, 12)], { note: '깊이 좋음' }),
      entry('플랭크', '코어', [set(null, 40), set(null, 40)], { unit: 'sec' }),
      entry('런지', '하체', [set(null, 10, false), set(null, 10, false)], { src: 'plan' }),          // 하지 않은 계획
      entry('레그 컬', '하체', [{ w: null, r: null, done: false }])                                    // 숫자 없는 빈 줄
    ]);
    S.sessions.push(s1);
    const now = M.reportPayload(s1), was = oldReportPayload(s1);
    assert.strictEqual(now.v, 2);
    assert.deepStrictEqual(now.hl, []);
    assert(!('emp' in now));
    const strip = (p) => { const o = Object.assign({}, p); delete o.v; delete o.hl; return o; };
    assert.deepStrictEqual(strip(now), strip(was));                                                 // 나머지 칸은 1.7.3 과 글자 하나 다르지 않다
    assert.deepStrictEqual(Object.keys(now).filter((k) => !(k in was)), ['hl']);
    assert.deepStrictEqual(now.ex.map((r) => r.length), [7, 7]);
    assert.deepStrictEqual(now.ex[0], ['스쿼트', '하체', '20kg × 12회 × 3세트', '깊이 좋음', '', 720, 1]);
    ok('1.7 수업(새 칸 없음): v 만 2 로 바뀌고 hl 빈 배열이 붙을 뿐 나머지는 1.7.3 과 같다');

    // 두 번째 1.7 수업: 앞선 수업이 있으면 지난번 칸이 붙지만 앞의 칸은 1.7.3 과 같은 자리·같은 값
    const s2 = oldSession('s2', 'm1', T0 + 3 * DAY, [
      entry('스쿼트', '하체', [set(25, 12), set(25, 12), set(25, 10)], { media: [{ k: 'ptm/abcdefgh12345678/s2/e1.jpg', t: 'p', up: 1 }, { k: 'x', t: 'v' }] }),
      entry('랫풀다운', '등', [set(30, 12), set(30, 12)])
    ], { no: 2 });
    S.sessions.push(s2);
    const now2 = M.reportPayload(s2), was2 = oldReportPayload(s2);
    assert.strictEqual(was2.ex[0].length, 8);
    now2.ex.forEach((r, i) => { assert.deepStrictEqual(r.slice(0, was2.ex[i].length), was2.ex[i]); });
    assert.deepStrictEqual(now2.ex[0][7], [['ptm/abcdefgh12345678/s2/e1.jpg', 'p']]);
    assert.strictEqual(now2.ex[0][4], '20kg');                                                      // 최고 기록 표시는 그대로
    assert.strictEqual(now2.ex[0][8], 0);
    assert.deepStrictEqual(now2.ex[0][9], ['20kg × 12회 × 3세트', T0]);
    assert.strictEqual(now2.ex[1].length, 7);                                                       // 처음 한 운동: 붙는 칸 없음
    ['d', 'e', 'no', 'tot', 'vo', 'imp', 'cp', 'cd', 'hw', 'sm', 'np', 'br', 'tr', 'n', 't'].forEach((k) => assert.deepStrictEqual(now2[k], was2[k], k));
    ok('1.7 수업 두 개: 앞의 7·8칸은 1.7.3 과 같고, 지난번 기록은 10번째 칸에만 붙는다');

    // 예전(캐시에 남은 1.7.3) 화면이 새 내용을 그대로 그린다
    const h = oldRender(now2), hWas = oldRender(was2);
    noJunk(h);
    assert.strictEqual(h, hWas);                                                                    // 새 칸은 예전 화면에 보이지 않을 뿐, 나머지는 같다
    ok('1.7.3 리포트 화면이 새 내용(v2)을 예전과 똑같이 그린다');

    // 1.7 수업의 운동일지 내용도 st 가 없으면 예전과 같다
    const keepStats = L.memberStats; L.memberStats = function () { return null; };
    const lv = M.livePayload('m1'), lvWas = oldLivePayload('m1');
    L.memberStats = keepStats; if (!keepStats) delete L.memberStats;
    assert.deepStrictEqual(Object.keys(lv), Object.keys(lvWas));
    assert.strictEqual(lv.v, 1);
    assert.deepStrictEqual(lv.ss.map((x) => x.d), [s2.startAt, s1.startAt]);
    lv.ss.forEach((x) => ['t', 'v', 'br', 'tr', 'n'].forEach((k) => assert(!(k in x), k)));
    assert.deepStrictEqual(Object.assign({}, lv.ss[1], { hl: undefined }), Object.assign({}, lvWas.ss[1], { hl: undefined }));
    ok('livePayload: 1.7 수업만 있을 때 예전 모양 그대로(수업 줄에 hl 만 늘어난다)');
  })();

  // ---------- reportPayload: 2.0 수업 ----------
  (function () {
    const s3 = oldSession('s3', 'm1', T0 + 7 * DAY, [
      entry('스쿼트', '하체', [set(30, 10), set(30, 10)], { fb: { w: '깊이가 좋아졌습니다.', f: '무릎이 안으로 모이지 않게 봅니다.', c: ['발끝과 무릎 같은 방향', '', '시선은 정면'] }, src: 'ai', ai: { q: '스쿼트 삼십 킬로 열 개', seg: 2, conf: 'high', said: '스쿼트' } }),
      entry('런지', '하체', [], { did: true }),                                                      // 숫자 없이 "했다"만 확인한 운동
      entry('데드리프트', '하체', [{ w: null, r: null, done: false }], { did: true, fb: { w: '', f: '허리를 편 채로 내려갑니다.', c: [] } }),
      entry('랫풀다운', '등', [set(35, 12), set(35, 12)], { need: true, src: 'ai', ai: { q: '랫풀다운', seg: 1, conf: 'medium', said: '랫풀다운' } }),   // 확인 전 제안(세트에 완료 표시가 있어도 뺀다)
      entry('레그 프레스', '하체', [set(80, 12, false), set(80, 12, false)], { src: 'plan' }),         // 하지 않은 계획
      entry('  ', '기타', [set(10, 10)]),                                                           // 이름 없는 줄
      entry('시티드 로우', '등', [set(25, 12)], { did: true, need: true }),                           // need 가 남아 있으면 did 여도 뺀다
      entry('사이드 플랭크', '코어', [set(null, 45)], { unit: 'sec', media: [{ k: 'ptm/abcdefgh12345678/s3/e9.mp4', t: 'v', up: 1 }] })
    ], { no: 3, high: '스쿼트 무게를 올렸습니다\n\n- 런지 균형이 좋아졌습니다', emptyOk: false, recap: { t: '스쿼트 삼십 킬로 열 개 두 세트', at: T0 } });
    S.sessions.push(s3);
    const p = M.reportPayload(s3);
    assert.strictEqual(p.v, 2);
    assert.deepStrictEqual(p.ex.map((r) => r[0]), ['스쿼트', '런지', '데드리프트', '사이드 플랭크']);
    // 스쿼트: 사진 없음(0) + 피드백 + 지난번
    assert.deepStrictEqual(p.ex[0], ['스쿼트', '하체', '30kg × 10회 × 2세트', '', '25kg', 600, 1, 0,
      ['깊이가 좋아졌습니다.', '무릎이 안으로 모이지 않게 봅니다.', ['발끝과 무릎 같은 방향', '시선은 정면']], ['25kg × 12회, 25kg × 12회, 25kg × 10회', T0 + 3 * DAY]]);
    // 런지: 이름만 있는 줄(세트 요약 '') — 7칸, 끝의 0 은 잘린다
    assert.strictEqual(p.ex[1].length, 7);
    assert.deepStrictEqual(p.ex[1].slice(0, 6), ['런지', '하체', '', '', '', 0]);
    // 데드리프트: 피드백만 → 9칸(8번째는 0)
    assert.strictEqual(p.ex[2].length, 9);
    assert.strictEqual(p.ex[2][2], '');
    assert.strictEqual(p.ex[2][7], 0);
    assert.deepStrictEqual(p.ex[2][8], ['', '허리를 편 채로 내려갑니다.', []]);
    // 사이드 플랭크: 사진·영상만 → 8칸
    assert.deepStrictEqual(p.ex[3], ['사이드 플랭크', '코어', '45초 × 1세트', '', '', 0, 0, [['ptm/abcdefgh12345678/s3/e9.mp4', 'v']]]);
    p.ex.forEach((r) => { assert(r.length >= 7 && r.length <= 10); if (r.length > 7) assert.notStrictEqual(r[r.length - 1], 0); });
    assert.strictEqual(p.vo, 600);                                                                  // 확인 전 제안(랫풀다운 840)·이름 없는 줄은 볼륨에도 들지 않는다
    assert.deepStrictEqual(p.hl, ['스쿼트 무게를 올렸습니다', '런지 균형이 좋아졌습니다']);
    assert(!('emp' in p));
    const json = JSON.stringify(p);
    ['랫풀다운', '레그 프레스', '시티드 로우', '삼십 킬로'].forEach((w) => assert(json.indexOf(w) < 0, w + ' 가 회원 리포트에 들어갔다'));   // 확인 전 제안·근거 원문·말로 정리한 글은 나가지 않는다
    ok('v2: 한 운동만(이름만 확인한 운동 포함), 확인 전 제안·안 한 계획 제외, 피드백·지난번 칸, 끝의 0 자르기');

    // 예전 화면도 새 줄(세트 요약 '', 8번째 칸 0)을 탈 없이 그린다
    const h = oldRender(p);
    noJunk(h);
    ['스쿼트', '런지', '데드리프트', '사이드 플랭크'].forEach((w) => assert(h.indexOf(w) >= 0, w));
    assert(h.indexOf('랫풀다운') < 0);
    ok('1.7.3 리포트 화면이 v2 의 새 줄 모양을 탈 없이 그린다');

    // 내용 없이 확정한 수업
    const s4 = oldSession('s4', 'm1', T0 + 8 * DAY, [entry('스쿼트', '하체', [set(30, 10, false)], { need: true })], { no: 4, emptyOk: true, coaching: '', cond: '', homework: '', summary: '', next: null });
    S.sessions.push(s4);
    const e = M.reportPayload(s4);
    assert.strictEqual(e.emp, 1);
    assert.deepStrictEqual([e.ex, e.cp, e.hw, e.hl, e.sm, e.cd, e.np, e.vo], [[], [], [], [], '', '', null, 0]);
    noJunk(oldRender(e));
    ok('emp: 내용 없이 확정한 수업은 emp=1, 나머지는 빈 값');

    // 이상한 값이 들어 있어도 던지지 않는다
    const s5 = oldSession('s5', 'm1', T0 + 9 * DAY, [
      entry('스쿼트', '하체', [set(30, 10)], { fb: 'x' }), entry('런지', '하체', [set(null, 10)], { fb: { w: 5, f: null, c: 'no' } }),
      entry('플랭크', '코어', [set(null, 30)], { unit: 'sec', fb: { w: '  ', f: '', c: [' ', 7, null, { a: 1 }] } }), null
    ], { no: 5, high: null, entries2: 1 });
    S.sessions.push(s5);
    const w = M.reportPayload(s5);
    assert.deepStrictEqual(w.ex.map((r) => r[0]), ['스쿼트', '런지', '플랭크']);
    w.ex.forEach((r) => { if (r[8]) { assert(Array.isArray(r[8]) && r[8].length === 3 && typeof r[8][0] === 'string' && typeof r[8][1] === 'string' && Array.isArray(r[8][2])); r[8][2].forEach((c) => assert.strictEqual(typeof c, 'string')); } });
    assert.deepStrictEqual(w.hl, []);
    noJunk(oldRender(w));
    S.sessions = S.sessions.filter((x) => x.id !== 's5');
    ok('피드백 칸에 이상한 값이 있어도 [글, 글, [글…]] 또는 0 으로만 나간다');
  })();

  // ---------- livePayload: 다시 고치는 수업 · 누적 기록 ----------
  (function () {
    // 지금 자료: s1, s2, s3, s4(모두 확정). s3 을 다시 고치는 중으로 바꾼다.
    const s3 = M.session('s3');
    const keep = M.reportPayload(s3);                       // 앱은 t·v·br·tr·n 을 빼고 넣지만, 그대로 넣어도 된다
    s3.pubKeep = keep; s3.status = 'draft'; s3.reopened = true;
    s3.summary = '고치는 중인 글'; s3.entries.push(entry('벤치프레스', '가슴', [set(40, 10)]));
    S.sessions.push(oldSession('s6', 'm1', T0 + 10 * DAY, [entry('풀업', '등', [set(null, 5)])], { status: 'draft', no: 5, confirm: null }));     // 아직 확정한 적 없는 검토 중 수업
    S.sessions.push(oldSession('s7', 'm1', T0 + 11 * DAY, [entry('풀업', '등', [set(null, 5)])], { status: 'live', endAt: null, no: 6, confirm: null }));
    S.sessions.push(oldSession('sx', 'm2', T0 + 5 * DAY, [entry('풀업', '등', [set(null, 5)])]));     // 다른 회원

    const seen = [];
    const real = L.memberStats;
    const fake = { done: 4, tot: 20, m4: 3, since: T0, parts: [['하체', 9]], lifts: [['스쿼트', 'kg', '20kg', '25kg', 2, [20, 25]]] };
    L.memberStats = function (list) { seen.push(list.map((x) => x.id)); return fake; };
    const before = JSON.stringify(s3.pubKeep), t = Date.now();
    const lv = M.livePayload('m1');
    assert.strictEqual(lv.t, 'm'); assert.strictEqual(lv.n, '김회원');
    assert.strictEqual(lv.br, '시험점'); assert.strictEqual(lv.tr, '박트레이너');
    assert(lv.up >= t && lv.up <= Date.now());
    assert.deepStrictEqual(lv.ss.map((x) => x.d), [T0 + 8 * DAY, T0 + 7 * DAY, T0 + 3 * DAY, T0]);    // s4, s3(고치기 전 내용), s2, s1 — 검토 중·진행 중·다른 회원은 없다
    const row = lv.ss[1];
    assert.strictEqual(row.sm, '하체 위주로 진행했습니다.');                                          // 고치는 중인 글이 아니라 확정했던 글
    assert.deepStrictEqual(row.ex.map((r) => r[0]), ['스쿼트', '런지', '데드리프트', '사이드 플랭크']);        // 새로 넣은 벤치프레스는 아직 나가지 않는다
    lv.ss.forEach((x) => ['t', 'v', 'br', 'tr', 'n'].forEach((k) => assert(!(k in x), k)));
    assert.strictEqual(JSON.stringify(s3.pubKeep), before);                                           // 보관해 둔 내용은 건드리지 않는다
    assert.strictEqual(s3.pubKeep.t, 's');
    row.sm = '바꿈'; assert.strictEqual(s3.pubKeep.sm, '하체 위주로 진행했습니다.');                   // 사본을 내보낸다
    assert.deepStrictEqual(seen, [['s4', 's2', 's1']]);                                               // 누적 기록은 확정한 수업만으로
    assert.strictEqual(lv.st, fake);
    ok('livePayload: 다시 고치는 수업은 pubKeep 을 그대로, 검토 중·진행 중 수업은 빼고, st 를 붙인다');

    L.memberStats = function () { return null; };
    assert(!('st' in M.livePayload('m1')));
    L.memberStats = undefined;
    assert(!('st' in M.livePayload('m1')));
    if (real) L.memberStats = real; else delete L.memberStats;
    ok('livePayload: 누적 기록이 없으면(null) st 칸을 넣지 않는다');

    if (real) {
      const st = M.livePayload('m1').st;
      if (st) {
        assert.strictEqual(typeof st, 'object');
        ['done', 'm4'].forEach((k) => assert(st[k] == null || typeof st[k] === 'number', 'st.' + k));
        assert(st.parts == null || Array.isArray(st.parts)); assert(st.lifts == null || Array.isArray(st.lifts));
        assert(JSON.stringify(st).indexOf('벤치프레스') < 0);                                         // 고치는 중인 수업의 새 운동은 누적 기록에도 없다
      }
      ok('livePayload: logic.js 의 L.memberStats 결과가 그대로 실린다' + (st ? '' : '(이 자료에서는 null)'));
    }

    // pubKeep 이 없는(또는 깨진) 다시 고치는 수업 → 지금 내용에서 한 운동만 계산해 싣는다(수업이 운동일지에서 사라지지 않게)
    delete s3.pubKeep;
    let lv2 = M.livePayload('m1');
    assert.strictEqual(lv2.ss.length, 4);
    assert.strictEqual(lv2.ss[1].sm, '고치는 중인 글');
    assert(lv2.ss[1].ex.map((r) => r[0]).indexOf('랫풀다운') < 0);
    s3.pubKeep = 'x'; assert.strictEqual(M.livePayload('m1').ss[1].sm, '고치는 중인 글');
    s3.pubKeep = [1]; assert.strictEqual(M.livePayload('m1').ss[1].sm, '고치는 중인 글');
    ok('livePayload: pubKeep 이 없으면 지금 내용에서 한 운동만 계산해 싣는다');

    // 다시 확정하면 지금 내용이 나간다
    s3.pubKeep = keep; s3.status = 'done'; delete s3.reopened;
    lv2 = M.livePayload('m1');
    assert.strictEqual(lv2.ss[1].sm, '고치는 중인 글');
    assert(lv2.ss[1].ex.map((r) => r[0]).indexOf('벤치프레스') >= 0);
    delete s3.pubKeep;
    ok('livePayload: 다시 확정한 수업은 pubKeep 이 남아 있어도 지금 내용이 나간다');

    // 최근 L.LOG_MAX 개만
    for (let i = 0; i < L.LOG_MAX + 5; i++) S.sessions.push(oldSession('b' + i, 'm3', T0 + i * DAY, [entry('스쿼트', '하체', [set(20 + i, 10)])], { no: i + 1 }));
    const many = M.livePayload('m3');
    assert.strictEqual(many.ss.length, L.LOG_MAX);
    assert.strictEqual(many.ss[0].d, T0 + (L.LOG_MAX + 4) * DAY);
    assert.strictEqual(many.n, '');
    ok('livePayload: 새것부터 L.LOG_MAX(' + L.LOG_MAX + ')개');
  })();

  // ---------- 운동일지 다시 올리기 표시 ----------
  (function () {
    const marks = [];
    NG.Live = { mark: function (mid) { marks.push(mid); } };
    const s = oldSession('r1', 'm1', T0 + 12 * DAY, [entry('스쿼트', '하체', [set(20, 10)])], { no: 7 });
    M.putSession(s); assert.deepStrictEqual(marks, ['m1']);                 // 확정한 수업을 저장하면 올린다
    s.status = 'draft'; s.reopened = true; s.pubKeep = M.reportPayload(s);
    M.putSession(s); assert.deepStrictEqual(marks, ['m1']);                 // 다시 고치는 동안에는 올리지 않는다(회원 화면에 '새 기록' 표시가 잘못 뜨지 않게)
    M.deleteSession('r1'); assert.deepStrictEqual(marks, ['m1', 'm1']);     // 그 수업을 지우면 운동일지에서도 빠져야 하므로 올린다
    const d = oldSession('r2', 'm1', T0 + 13 * DAY, [], { status: 'draft', confirm: null });
    M.putSession(d); M.deleteSession('r2'); assert.deepStrictEqual(marks, ['m1', 'm1']);   // 확정한 적 없는 수업은 상관없다
    delete NG.Live;
    ok('다시 고치는 수업: 저장할 때는 올리지 않고, 지울 때는 운동일지를 새로 올린다');
  })();

  // ---------- startLesson: 계획 → 종목, prevRecord ----------
  (function () {
    reset();
    const plan = { focus: '하체', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번과 동일', carry: 1 }, { name: '플랭크', part: '코어', unit: 'sec', sets: 2, reps: 40, w: null, note: '' }] };
    S.members.push({ id: 'm1', name: '김회원', consent: null, nextPlan: plan });
    S.sessions.push(oldSession('p1', 'm1', T0, [entry('스쿼트', '하체', [set(20, 12)]), entry('런지', '하체', [set(null, 10)], { need: true })]));
    const s = M.startLesson('m1');
    assert.deepStrictEqual(s.entries.map((e) => [e.name, e.src, e.sets.length, e.sets[0].done]), [['스쿼트', 'plan', 3, false], ['플랭크', 'plan', 2, false]]);
    assert.strictEqual(s.planFocus, '하체');
    assert.strictEqual(s.entries[0].carry, L.planToEntries(plan)[0].carry);
    assert.deepStrictEqual(M.reportPayload(s).ex, []);                                               // 계획만 있는 수업은 회원에게 보일 운동이 없다
    assert.deepStrictEqual(M.prevRecord('m1', '스쿼트', s.id), { text: '20kg × 12회 × 1세트', at: T0 });
    assert.strictEqual(M.prevRecord('m1', '런지', s.id), null);                                       // 확인 전 제안은 지난 기록이 아니다
    ok('startLesson: 계획이 종목으로 들어오고(완료 표시 없음), 회원 리포트에는 한 운동만 나간다');
  })();

  // ---------- 1.7 이 만든 검토 중 일지: 확인 안 한 AI 운동이 회원에게 나가지 않는다 ----------
  await (async function () {
    reset();
    const ids = ['o-draft', 'o-done', 'o-live', 'o-re', 'o-imp', 'o-v2'];
    const ai = (id, name, more) => entry(name, '등', [set(30, 10), set(30, 10)], Object.assign({ id: id, src: 'ai', aiNew: true }, more || {}));
    const two = (k) => [ai(k + '-a', '랫풀다운'), entry('플랭크', '코어', [set(null, 40)], { id: k + '-m', unit: 'sec' })];
    await DB.put('members', { id: 'm17', name: '김회원', regs: [], createdAt: T0, updatedAt: T0 });
    await DB.put('sessions', oldSession('o-draft', 'm17', T0, [
      ai('e-ai', '랫풀다운'),
      ai('e-plan', '레그 프레스', { aiNew: undefined, planNote: '지난번 전 세트 완료' }),            // 계획 줄을 1.7 이 AI 세트로 완료 처리한 것
      ai('e-touch', '시티드 로우', { touched: true }),                                               // 트레이너가 손댄 것
      entry('스쿼트', '하체', [set(40, 10)], { id: 'e-man' }),
      entry('런지', '하체', [set(null, 12)], { id: 'e-voice', src: 'voice' }),
      entry('플랭크', '코어', [set(null, 40, false)], { id: 'e-left', src: 'plan', unit: 'sec' })
    ], { status: 'draft' }));
    await DB.put('sessions', oldSession('o-done', 'm17', T0 - DAY, two('d')));
    await DB.put('sessions', oldSession('o-live', 'm17', T0 + DAY, two('l'), { status: 'live', endAt: null }));
    await DB.put('sessions', oldSession('o-re', 'm17', T0 - 2 * DAY, two('r'), { status: 'draft', reopened: true }));
    await DB.put('sessions', oldSession('o-imp', 'm17', T0 - 3 * DAY, two('i'), { status: 'draft', imp: true }));
    await DB.put('sessions', oldSession('o-v2', 'm17', T0 - 4 * DAY, two('v'), { status: 'draft', ai2: { at: T0 } }));
    await M.load();
    const s = M.session('o-draft'), e = (id) => s.entries.filter((x) => x.id === id)[0];
    ['e-ai', 'e-plan'].forEach((id) => {
      assert.strictEqual(e(id).need, true, id);
      assert.deepStrictEqual(e(id).sets.map((x) => [x.w, x.r, x.done]), [[30, 10, false], [30, 10, false]], id);   // 적힌 숫자는 그대로, 완료만 지운다
      assert.deepStrictEqual(e(id).ai, { q: '', seg: -1, conf: '', said: '' });
    });
    ['e-touch', 'e-man', 'e-voice', 'e-left'].forEach((id) => { assert(!e(id).need && !e(id).ai, id); });
    assert.strictEqual(e('e-touch').sets[0].done, true);
    ids.slice(1).forEach((id) => { M.session(id).entries.forEach((x) => { assert(!x.need && x.sets[0].done === true, id + ' ' + x.name); }); });
    const once = JSON.stringify(s);
    await DB.put('sessions', JSON.parse(once));                                                      // 저장한 뒤 다시 읽어도 같다
    await M.load();
    assert.strictEqual(JSON.stringify(M.session('o-draft')), once);
    const names = () => M.reportPayload(M.session('o-draft')).ex.map((r) => r[0]);
    assert.deepStrictEqual(names(), ['시티드 로우', '스쿼트', '런지']);
    const c = M.session('o-draft').entries[0];                                                       // 맞음을 누른 뒤의 모양
    delete c.need; c.did = true; c.touched = true; c.sets.forEach((x) => { x.done = true; });
    await DB.put('sessions', JSON.parse(JSON.stringify(M.session('o-draft'))));
    await M.load();
    assert.deepStrictEqual(names(), ['랫풀다운', '시티드 로우', '스쿼트', '런지']);
    for (const id of ids) await DB.del('sessions', id);
    await DB.del('members', 'm17'); reset();
    ok('1.7 검토 중 일지: 손대지 않은 AI 운동은 확인 전으로 돌아가고, 확정·진행 중·다시 고치는 일지는 그대로다');
  })();

  // ---------- 차감은 한 수업에 한 번 ----------
  await (async function () {
    reset();
    const m = await M.addMember({ name: '김회원' }, 10, 0), s = { id: 's-one', memberId: m.id, status: 'draft', startAt: Date.now() - 3600000, endAt: Date.now(), entries: [], tx: [], photos: [] };
    S.sessions.push(s);
    const uses = () => S.ledger.filter((l) => l.sessionId === 's-one' && l.type === 'use').length;
    assert.strictEqual(M.confirm(s, 'trainer'), true); assert.deepStrictEqual([uses(), M.pack(m.id).remain, s.no], [1, 9, 1]);
    assert.strictEqual(M.confirm(s, 'auto'), false); assert.deepStrictEqual([uses(), s.confirm.m], [1, 'trainer']);      // 이미 확인한 수업
    s.confirm = null; M.confirm(s, 'sign', 'x'); assert.deepStrictEqual([uses(), M.pack(m.id).remain], [1, 9]);          // 차감 줄만 남은 수업(저장이 어긋난 뒤)
    M.unconfirm(s); assert.deepStrictEqual([uses(), M.pack(m.id).remain], [0, 10]);
    M.confirm(s, 'paper'); assert.strictEqual(uses(), 1);
    reset();
    ok('수업 확인을 몇 번 해도 차감은 한 번이고, 취소하면 돌아온다');
  })();

  // ---------- 샘플 ----------
  await (async function () {
    reset();
    await M.loadSample();
    const done = M.session('sample-as3'), p = M.reportPayload(done);
    assert(p.hl.length >= 1);
    assert(p.ex.some((r) => Array.isArray(r[8])), '샘플 수업에 피드백이 있는 종목이 없다');
    assert(p.ex.some((r) => Array.isArray(r[9])), '샘플 수업에 지난번 기록이 붙지 않았다');
    assert.strictEqual(p.ex.length, 5);
    const lv = M.livePayload('sample-a');
    assert.strictEqual(lv.ss.length, 4);
    if (stubbed.indexOf('L.memberStats') < 0 && typeof L.memberStats === 'function') {                // logic.js 의 누적 기록: 4회차 / 20회
      assert(lv.st && lv.st.done === 4 && lv.st.tot === 20 && lv.st.m4 === 4, 'st ' + JSON.stringify(lv.st));
      assert(Array.isArray(lv.st.lifts) && lv.st.lifts.length >= 1 && Array.isArray(lv.st.parts) && lv.st.parts.length >= 1);
    }
    assert.strictEqual(M.livePayload('sample-b').ss.length, 0);                                      // 검토 중 수업은 올리지 않는다
    noJunk(oldRender(p));
    const names = JSON.stringify(NG.sample(Date.now(), '', '').members.map((m) => m.name));
    assert.strictEqual(names, JSON.stringify(['김하늘', '박도윤']));                                    // 지어낸 이름 그대로
    await M.removeSample();
    assert.strictEqual(S.members.length, 0);
    ok('샘플: 잘한 점·종목 피드백·지난번 기록이 리포트 내용에 실린다');
  })();

  console.log('\n' + n + '개 통과' + (stubbed.length ? ' (logic.js 에 아직 없어 이 파일 안에서 계약대로 채운 것: ' + stubbed.join(', ') + ')' : ''));
})().catch(function (e) { console.error('실패', e); process.exit(1); });
