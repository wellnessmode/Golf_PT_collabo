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
      np: null   // 1.7.3 은 다음 수업 계획도 보냈다. 2.2.4 부터는 보내지 않는다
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
    assert.strictEqual(ver, '2.3.0');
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
      assert((html.match(/\?v=[\w.]+/g) || []).every((x) => x === '?v=' + ver), f + ' 에 다른 버전이 남아 있다');
    });
    core.filter((u) => /^(js|css)\//.test(u)).forEach((u) => assert(fs.existsSync(PT + u.split('?')[0]), 'CORE 의 ' + u + ' 파일이 없다'));
    ok('버전 2.3.0 이 util.js·sw.js·html 세 곳에 같고, sw.js 목록이 화면이 읽는 파일을 모두 담는다');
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

  // ---------- 5판(Microsoft·OpenRouter) ----------
  (function () {
    const cs = (v, o) => ({ consent: Object.assign({ rec: true, auto: true, at: T0 }, v ? { v: v } : {}, o) }), vs = [0, 2, 3, 4, 5, 6];
    assert.strictEqual(L.CONSENT_VER, 6);
    assert.deepStrictEqual([null, undefined, {}, { consent: null }].map(M.sttMaiOk), [false, false, false, false]);
    assert.deepStrictEqual(vs.map((v) => M.sttMaiOk(cs(v))), [false, false, false, false, true, true]);
    // 녹음 구간에 적어 두는 값: 그 회원이 서명한 문구에 적힌 업체까지만
    assert.deepStrictEqual(vs.map((v) => M.sttEng(cs(v))), ['groq', 'groq', 'groq', '', 'v5', 'v5']);
    assert.deepStrictEqual([M.sttEng(null), M.sttEng({ consent: null })], ['groq', 'groq']);
    // 서명하기 전에 녹음을 시작한 소리는, 앱을 다시 연 뒤에 넘어와도 그때의 판(was)을 따른다. 앞선 판을 적어 두지 않은 예전 동의는 지금 판
    const re = (v, was) => cs(v, { was: was }), old = T0 - 1;
    assert.deepStrictEqual([[re(5, 4), old], [re(5, 3), old], [re(5, 0), old], [re(5, 5), old], [re(5, 4), T0], [re(5, 4)], [cs(4), old], [re(3, 5), old]].map((x) => M.sttEng(x[0], x[1])), ['', 'groq', 'groq', 'v5', 'v5', 'v5', '', 'groq']);
    // 4판으로 하던 것은 5판이 나와도 하나도 멈추지 않는다
    assert.deepStrictEqual([M.sttNewOk(cs(4)), M.liveLogOk(cs(4)), M.recOk(cs(4)), M.consentTimeRule(cs(4)), M.consentOld(cs(4)), M.consentOld(cs(5)), M.consentOld(cs(6))], [true, true, true, false, true, true, false]);
    ok('sttMaiOk·sttEng: 5판 동의만 새 차례(v5)로, 4판은 지금 엔진(빈 값), 그 앞은 Groq 로만');

    // 새 문구로 서명하면 받아쓰기가 나아지는 회원인가: 서버에 그 엔진이 정말 있을 때만 그렇다
    const gain = (st) => vs.map((v) => (M.sttGain(cs(v), st) ? 1 : 0)).join(''), E = ['scribe', 'groq'], N = ['groq'];
    assert.strictEqual(gain(null), '000000'); assert.strictEqual(gain({}), '000000');
    assert.strictEqual(gain({ engines: N, order: ['large', 'turbo'] }), '000000');                       // Groq 뿐인 서버
    assert.strictEqual(gain({ engines: E }), '111000');                                                   // 차례를 모르는 2.x 서버: 지금처럼 3판까지만
    assert.strictEqual(gain({ engines: E, order: ['scribe', 'large', 'turbo'] }), '111000');              // MAI 가 없으면 4판 회원에게 묻지 않는다
    assert.strictEqual(gain({ engines: E, order: ['mai', 'scribe', 'large', 'turbo'] }), '111100');
    assert.strictEqual(gain({ engines: N, order: ['mai', 'large'] }), '111100');
    assert.strictEqual(gain({ engines: N, order: ['scribe', 'large'] }), '111100');                       // ElevenLabs 를 OpenRouter 로만 부르는 서버: 4판 회원은 Groq 로만 받아쓰고 있다
    // 대표가 Groq 를 맨 앞에 두었으면 서명해도 달라지는 것이 없다(MAI·ElevenLabs 가 뒤에 있거나 열쇠만 있어도)
    [['large', 'mai', 'scribe'], ['large', 'turbo'], ['turbo', 'mai']].forEach((order) => assert.deepStrictEqual([gain({ engines: N, order }), gain({ engines: E, order })], ['000000', '000000'], order.join()));
    assert.deepStrictEqual([gain({ engines: E, order: ['scribe', 'mai'] }), gain({ engines: N, order: ['scribe', 'mai'] })], ['111000', '111100']);
    assert.deepStrictEqual([null, { consent: null }, cs(3, { rec: false })].map((m) => M.sttGain(m, { engines: E, order: ['mai'] })), [false, false, false]);
    ok('sttGain: 새 문구가 실제로 쓸모 있는 회원에게만 다시 서명을 권한다');
  })();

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
    const row = M.addTx(s.id, 2, 'A: 하나 둘 셋 B: 네', { at: 181000, dur: 179600, eng: 'scribe_v3', turns: turns });
    assert.deepStrictEqual(s.tx[1], { q: 2, t: 'A: 하나 둘 셋 B: 네', at: 181000, dur: 179600, eng: 'scribe_v3', turns: turns });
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
    ['d', 'e', 'no', 'tot', 'vo', 'imp', 'cp', 'cd', 'hw', 'sm', 'br', 'tr', 'n', 't'].forEach((k) => assert.deepStrictEqual(now2[k], was2[k], k));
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
    assert.deepStrictEqual(seen, [['s4', 's3', 's2', 's1']]);                                         // 누적 기록은 확정한 수업으로. 다시 고치는 s3 은 고치기 전 내용으로 센다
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
    // 앱이 스스로 적는 표시: 고친 때를 바꾸지 않고(백업을 합칠 때 열기만 한 폰이 이기지 않게), 운동일지도 올리지 않는다
    { const n = oldSession('r3', 'm1', T0 + 14 * DAY, [], { no: 8 }); n.updatedAt = 777; S.sessions.push(n); marks.length = 0; n.sttLost = 2; M.noteSession(n); assert.deepStrictEqual([n.updatedAt, marks], [777, []]); M.putSession(n); assert(n.updatedAt > 777 && marks.length === 1); M.deleteSession('r3'); marks.length = 0; marks.push('m1', 'm1'); }
    const d = oldSession('r2', 'm1', T0 + 13 * DAY, [], { status: 'draft', confirm: null });
    M.putSession(d); M.deleteSession('r2'); assert.deepStrictEqual(marks, ['m1', 'm1']);   // 확정한 적 없는 수업은 상관없다
    delete NG.Live;
    ok('다시 고치는 수업: 저장할 때는 올리지 않고, 지울 때는 운동일지를 새로 올린다');
  })();

  // ---------- 유효회원과 만료회원 ----------
  {
    const was = [S.members, S.sessions, S.ledger], at = Date.now() - 9 * 86400000, row = (id, mid, type, qty) => ({ id, memberId: mid, type, qty, note: '', at }), dir = (id) => M.dirOf(M.member(id));
    S.members = ['d_on', 'd_end', 'd_ib', 'd_new'].map((id) => ({ id, name: '김회원', createdAt: at })); S.members[2].src = 'inbody'; S.sessions = []; S.ledger = [row('l1', 'd_on', 'add', 10), row('l2', 'd_end', 'add', 10), row('l3', 'd_end', 'prior', -10)];
    assert.deepStrictEqual(M.dirs(), { d_on: 'on', d_end: 'done', d_ib: 'ib', d_new: 'on' }); S.members.forEach((m) => assert.strictEqual(M.dirOf(m), M.dirs()[m.id], m.id));
    S.sessions.push({ id: 's_ib', memberId: 'd_ib', startAt: at, status: 'draft', entries: [] }); assert.deepStrictEqual([M.dirs().d_ib, dir('d_ib')], ['on', 'on'], '인바디로 들어온 회원도 수업을 시작했으면 유효회원이다'); S.sessions = [];
    const led = JSON.stringify(S.ledger); await M.setOut(M.member('d_on'), true); assert.deepStrictEqual([dir('d_on'), M.member('d_on').out > at, JSON.stringify(S.ledger) === led, S.members.length], ['done', true, true, 4], '옮겨도 횟수와 기록은 그대로다');
    await M.setOut(M.member('d_on'), false); assert.deepStrictEqual([dir('d_on'), 'out' in M.member('d_on')], ['on', false], '도로 꺼낸다');
    await M.setOut(M.member('d_on'), true); M.addLedger('d_on', 'add', -2, ''); M.addLedger('d_on', 'use', -1, ''); assert.strictEqual(dir('d_on'), 'done', '등록 추가가 아니면 폴더에 그대로 있다'); M.addLedger('d_on', 'add', 10, ''); assert.deepStrictEqual([dir('d_on'), M.member('d_on').out], ['on', undefined], '등록을 추가하면 저절로 나온다');
    await M.setOut(M.member('d_new'), true); M.startLesson('d_new'); assert.deepStrictEqual([dir('d_new'), M.member('d_new').out], ['on', undefined], '수업을 시작하면 저절로 나온다');
    M.addLedger('d_end', 'add', 10, ''); assert.strictEqual(dir('d_end'), 'on'); M.addLedger('d_ib', 'add', 10, ''); assert.strictEqual(dir('d_ib'), 'on');
    [S.members, S.sessions, S.ledger] = was;
  }
  ok('유효회원과 만료회원: 모두 진행했거나 옮겨 두면 만료회원, 등록을 추가하거나 수업을 시작하면 저절로 돌아온다. 횟수와 기록은 바뀌지 않는다');

  // ---------- startLesson: 빈 목록으로 시작, 지난 계획은 참고로만, prevRecord ----------
  (function () {
    reset();
    const plan = { focus: '하체', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번과 동일' }, { name: '랫풀다운', part: '등', unit: 'rep', sets: 3, reps: 12, w: 30, note: '지난 수업에서 하지 못함 → 다시 계획', carry: 1 }, { name: '플랭크', part: '코어', unit: 'sec', sets: 2, reps: 40, w: null, note: '' }], from: 'p1' };
    S.members.push({ id: 'm1', name: '김회원', consent: null, nextPlan: plan });
    const p1 = oldSession('p1', 'm1', T0, [entry('스쿼트', '하체', [set(20, 12)]), entry('런지', '하체', [set(null, 10)], { need: true })]); S.sessions.push(p1);
    const s = M.startLesson('m1');
    assert.deepStrictEqual([s.entries, 'planFocus' in s], [[], false]);                              // 하지 않은 운동이 새 수업에 미리 들어가지 않는다
    assert.deepStrictEqual(M.planFor(s), { focus: '하체', items: [plan.items[0], plan.items[2]] });    // 참고로 보는 계획. "하지 못해 넘어온 운동"은 뺀다
    // 계획이 나온 그 수업, 그보다 앞선 수업, 옮긴 기록에서는 보이지 않는다. 나온 수업을 지웠거나 모르면 보인다
    const later = oldSession('p2', 'm1', T0 + 3 * DAY, []), first = oldSession('p0', 'm1', T0 - 3 * DAY, [], { status: 'draft' });
    S.sessions.push(later, first);
    assert.deepStrictEqual([M.planFor(p1), M.planFor(first), M.planFor(Object.assign({}, s, { imp: true })), M.planFor(null)], [null, null, null, null]);
    delete plan.from; assert.strictEqual(M.planFor(first).items.length, 2); plan.from = '없는 수업'; assert.strictEqual(M.planFor(s).items.length, 2);
    S.members[0].nextPlan = null; assert.strictEqual(M.planFor(s), null);
    assert.deepStrictEqual(M.reportPayload(s).ex, []);
    assert.deepStrictEqual(M.prevRecord('m1', '스쿼트', s.id), { text: '20kg × 12회 × 1세트', at: T0 });
    assert.strictEqual(M.prevRecord('m1', '런지', s.id), null);                                       // 확인 전 제안은 지난 기록이 아니다
    ok('startLesson: 운동 없이 시작하고, 지난번에 세운 계획은 참고로만 보여 준다');
  })();

  // ---------- 수업 길이: 50·70·25·35분. 고르지 않았거나 모르는 값이면 50분 ----------
  (function () {
    reset(); S.members.push({ id: 'm1', name: '김회원', consent: null, nextPlan: null });
    assert.deepStrictEqual(M.LENS, [50, 70, 25, 35]);
    S.set.lessonMin = 1;   // 예전 설정에 남은 값은 읽지 않는다
    const len = (v) => { const s = M.startLesson('m1', v); assert.strictEqual(M.plannedEnd(s) - s.startAt, s.planMin * 60000); return s.planMin; };
    assert.deepStrictEqual([undefined, null, 0, 1, 40, 60, 180, '70', NaN].map(len), [50, 50, 50, 50, 50, 50, 50, 50, 50]);
    assert.deepStrictEqual([50, 70, 25, 35].map(len), [50, 70, 25, 35]); assert.strictEqual(len(), 50);   // 다음 수업은 다시 50분부터
    const old = { startAt: T0, planMin: 60, extraMin: 5 }; assert.strictEqual(M.plannedEnd(old), T0 + 65 * 60000);   // 예전에 시작한 수업은 그 길이대로
    delete S.set.lessonMin; ok('수업 길이: 고르지 않으면 50분이고, 고른 길이는 그 수업에만 적힌다');
  })();

  // ---------- 지운 회원과 수업은 뒤늦게 온 답이 저장해도 되살아나지 않는다 ----------
  await (async function () {
    reset(); await M.putMember({ id: 'm1', name: '김회원', rid: 'r'.repeat(22), consent: null }); const m = M.member('m1'), s = M.startLesson('m1'); await M.flush();
    await M.deleteMember('m1'); m.period = { text: '늦은 총평', at: 1 }; await M.putMember(m); await M.putSession(s); await M.noteSession(s); M.touchSession(s); M.flush();
    assert.deepStrictEqual([S.members.length, S.sessions.length, (await NG.DB.fresh('members')).filter((x) => x.id === 'm1').length, (await NG.DB.fresh('sessions')).filter((x) => x.id === s.id).length], [0, 0, 0, 0]);
    await M.putMember({ id: 'm2', name: '이회원', consent: null }); const s2 = M.startLesson('m2'); await M.deleteSession(s2.id); await M.putSession(s2); assert.deepStrictEqual([S.sessions.length, S.members.length], [0, 1]);
    await NG.DB.put('members', m); await M.load(); M.member('m1').memo = '되살린 회원'; await M.putMember(M.member('m1')); assert.strictEqual((await NG.DB.fresh('members')).filter((x) => x.id === 'm1')[0].memo, '되살린 회원');   // 백업에서 되살린 회원은 막지 않는다
    reset(); ok('지운 회원과 수업은 뒤늦게 온 답이 저장해도 되살아나지 않는다');
  })();

  // ---------- 2.2.0 까지가 새 수업에 미리 넣어 둔 계획 줄 ----------
  await (async function () {
    reset();
    const FAIL = '지난 수업에서 하지 못함 → 다시 계획', off = (id, name, o) => entry(name, '하체', [set(20, 12, false), set(20, 12, false)], Object.assign({ id, src: 'plan', planNote: '지난번과 동일' }, o || {}));
    const rows = () => [
      off('p-carry', '랫풀다운', { carry: 1, planNote: FAIL }), off('p-plain', '런지'), off('p-empty', '레그 컬', { sets: [] }),
      off('k-done', '스쿼트', { sets: [set(20, 12), set(20, 12, false)] }), off('k-did', '힙 브릿지', { did: true, sets: [] }), off('k-touch', '레그 프레스', { touched: true }),
      off('k-note', '카프 레이즈', { note: '발목 확인' }), off('k-shot', '플랭크', { media: [{ k: 'ptm/a/b.jpg', t: 'p' }] }), off('k-say', '크런치', { say: { q: '스무 개' } }), off('k-again', '레그 레이즈', { again: { from: [] } }),
      entry('바벨 로우', '등', [set(30, 10, false)], { id: 'k-hand', src: 'manual' }),
      off('k-need', '데드리프트', { src: 'ai', need: true, ai: { q: '데드리프트 갈게요', seg: 1, conf: 'high' }, was: { sets: [set(40, 5, false)], unit: 'rep', src: 'plan' } }),
      off('k-was', '벤치프레스', { src: 'ai', need: true, ai: { q: '벤치 갈게요', seg: 1, conf: 'high' }, was: { sets: [set(40, 5, false)], unit: 'rep', src: 'plan', touched: true } })
    ];
    const plan = () => ({ focus: '하체', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 20, note: '지난번과 동일' }, { name: '랫풀다운', part: '등', unit: 'rep', sets: 3, reps: 12, w: 30, note: FAIL, carry: 1 }] });
    await DB.put('members', { id: 'm18', name: '김회원', createdAt: T0, updatedAt: T0 });
    await DB.put('sessions', oldSession('q-live', 'm18', T0 + DAY, rows(), { status: 'live', endAt: null, ai2: { at: T0 } }));
    await DB.put('sessions', oldSession('q-draft', 'm18', T0, rows(), { status: 'draft', next: plan(), ai2: { at: T0 } }));
    await DB.put('sessions', oldSession('q-own', 'm18', T0 - DAY, [], { status: 'draft', next: plan(), edited: { next: true }, ai2: { at: T0 } }));
    await DB.put('sessions', oldSession('q-done', 'm18', T0 - 2 * DAY, rows(), { next: plan() }));
    const put = DB.put; let wrote = 0; DB.put = function () { wrote++; return put.apply(DB, arguments); };
    await M.load(); DB.put = put;
    assert.strictEqual(wrote, 0);                                                                    // 여는 것만으로 저장하지 않는다(두 폰의 고친 때가 바뀌지 않게)
    const KEEP = ['k-done', 'k-did', 'k-touch', 'k-note', 'k-shot', 'k-say', 'k-again', 'k-hand', 'k-need', 'k-was'], idsOf = (id) => M.session(id).entries.map((e) => e.id);
    ['q-live', 'q-draft', 'q-done'].forEach((id) => assert.deepStrictEqual(idsOf(id), KEEP, id));       // 하지도 않고 손대지도 않은 계획 줄만 빠진다
    const of = (id) => M.session('q-draft').entries.filter((e) => e.id === id)[0];
    assert.deepStrictEqual(['was' in of('k-need'), of('k-was').was.src], [false, 'plan']);             // 제안이 빠질 때 되돌아갈 계획 줄이 없다. 손댄 것은 되돌린다
    assert.deepStrictEqual([M.session('q-draft').next.items.map((x) => x.name), M.session('q-own').next.items.map((x) => [x.name, x.note, 'carry' in x])], [['스쿼트'], [['스쿼트', '지난번과 동일', false], ['랫풀다운', '', false]]]);
    assert.deepStrictEqual(M.session('q-done').next, plan());                                          // 확정한 일지의 계획은 회원이 본 그대로
    const once = JSON.stringify(M.session('q-draft')); await DB.put('sessions', JSON.parse(once)); await M.load(); assert.strictEqual(JSON.stringify(M.session('q-draft')), once);
    [null, {}, { status: 'draft', entries: null, next: { items: null } }, { entries: [null, { src: 'plan', media: 3 }], next: null }].forEach((x) => M.dropPlan(x));   // 모양이 어긋난 자료에도 멈추지 않는다
    for (const id of ['q-live', 'q-draft', 'q-own', 'q-done']) await DB.del('sessions', id);
    await DB.del('members', 'm18'); reset();
    ok('지난 계획에서 미리 들어와 있던 운동: 하지 않은 것은 빼고, 했거나 손댄 것은 그대로 둔다');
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
    ['e-touch', 'e-man', 'e-voice'].forEach((id) => { assert(!e(id).need && !e(id).ai, id); });
    assert.strictEqual(e('e-left'), undefined);                                                      // 하지 않은 계획 줄은 뺀다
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
    const t0 = Date.now(); M.unconfirm(s); assert.deepStrictEqual([uses(), M.pack(m.id).remain, s.unAt >= t0], [0, 10, true]);   // 취소한 때를 적는다: 백업을 합칠 때 확인과 취소 가운데 나중 것을 가린다
    M.confirm(s, 'paper'); assert.strictEqual(uses(), 1); assert.strictEqual(M.startLesson(m.id).unAt, 0);   // 취소한 적이 없는 수업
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

  // ---------- 회차: 앱과 회원 주소가 같은 수를 쓴다(횟수 내역이 유일한 근거) ----------
  await (async function () {
    const D = (k) => T0 + k * DAY;
    // 앱의 회원 화면(M.pack) = 회원 주소의 큰 숫자, 마지막으로 차감된 수업의 회차 = 그 수
    const same = (mid, used, tot, why) => {
      const p = M.pack(mid), st = M.livePayload(mid).st;
      assert.deepStrictEqual([p.used, p.total, st.done, st.tot], [used, tot, used, tot], why);
    };
    const nos = (mid) => M.livePayload(mid).ss.map((x) => x.no).reverse();                            // 오래된 수업부터
    const lesson = (id, mid, day, more) => { const s = oldSession(id, mid, D(day), [entry('스쿼트', '하체', [set(20 + day, 10)])], Object.assign({ confirm: null, no: null, tot: null }, more || {})); S.sessions.push(s); return s; };
    reset(); S.members.push({ id: 'n1', name: '김회원' });
    M.addLedger('n1', 'add', 20, '');
    const a = lesson('na', 'n1', 0), b = lesson('nb', 'n1', 3);
    M.confirm(b, 'trainer'); same('n1', 1, 20, '둘째만 확인'); assert.deepStrictEqual(nos('n1'), [null, 1]);  // 차감 없이 확정한 수업은 회차가 없다
    M.confirm(a, 'sign', 'x'); same('n1', 2, 20, '첫째를 나중에 서명'); assert.deepStrictEqual(nos('n1'), [1, 2]);
    M.unconfirm(a); same('n1', 1, 20, '취소'); M.confirm(a, 'sign', 'x'); same('n1', 2, 20, '취소하고 다시'); assert.deepStrictEqual(nos('n1'), [1, 2]);
    M.addLedger('n1', 'prior', -12, ''); same('n1', 14, 20, '이전 진행 12'); assert.deepStrictEqual(nos('n1'), [13, 14]);
    M.addLedger('n1', 'add', 10, ''); same('n1', 14, 30, '재등록 10'); assert.deepStrictEqual(M.livePayload('n1').ss.map((x) => x.tot), [30, 30]);
    const c = lesson('nc', 'n1', 5, { status: 'draft' }); assert.deepStrictEqual(M.lessonNo(c), { no: 15, tot: 30 });
    M.confirm(c, 'trainer'); c.status = 'done'; same('n1', 15, 30, '셋째'); assert.deepStrictEqual(nos('n1'), [13, 14, 15]);
    await M.deleteSession('na'); same('n1', 14, 30, '첫째 삭제'); assert.deepStrictEqual(nos('n1'), [13, 14]);
    assert.strictEqual(M.reportPayload(b).no, 13);                                                    // 수업 리포트도 같은 수
    // 다시 고치는 수업에 나가 있는 내용도 지금 회차로
    const keep = M.reportPayload(b); b.pubKeep = Object.assign({}, keep, { no: 99, tot: 1 }); b.status = 'draft'; b.reopened = true;
    assert.deepStrictEqual(nos('n1'), [13, 14]);
    // 횟수 고치기: 전체와 진행을 바꾸면 앱·수업·회원 주소가 함께 바뀌고, 고치기 앞뒤의 수·이유·고친 사람이 한 줄로 남는다
    b.status = 'done'; delete b.pubKeep; delete b.reopened; S.set.trainer = '박트레이너';
    { const led0 = S.ledger.length, live = NG.Live, put = DB.put, marks = [], wrote = [];
      NG.Live = Object.assign({}, live, { mark: (id) => marks.push(id) }); DB.put = function (n, r) { wrote.push([n, r.id]); return put.apply(DB, arguments); };
      let x; try { x = M.fixCount('n1', 40, 21, ' 종이 일지와 맞춤 '); } finally { NG.Live = live; DB.put = put; }
      same('n1', 21, 40, '전체 40, 진행 21'); assert.deepStrictEqual([nos('n1'), M.reportPayload(b).no, M.pack('n1').remain], [[20, 21], 20, 19]);
      assert.deepStrictEqual([S.ledger.length, x.type, x.note, x.by, x.was, x.to, marks, wrote], [led0 + 1, 'fix', '종이 일지와 맞춤', '박트레이너', { t: 30, u: 14, r: 16 }, { t: 40, u: 21, r: 19 }, ['n1'], [['ledger', x.id]]]);
      const now = Date.now; try { Date.now = () => x.at - 3 * DAY; const y = M.fixCount('n1', 40, 20, '다시 셈'); assert.ok(y.at > x.at, '폰의 시계가 뒤로 가 있어도 나중에 고친 것이 쓰인다'); } finally { Date.now = now; }
      same('n1', 20, 40, '다시 고침'); assert.deepStrictEqual(nos('n1'), [19, 20]);
      M.unconfirm(c); same('n1', 19, 40, '고친 뒤 취소'); M.confirm(c, 'trainer'); same('n1', 20, 40, '취소하고 다시'); assert.deepStrictEqual(nos('n1'), [19, 20]);
      try { Date.now = () => x.at - 3 * DAY; M.addLedger('n1', 'add', 10, ''); } finally { Date.now = now; } same('n1', 20, 50, '고친 뒤 재등록: 폰의 시계가 뒤로 가 있어도 고친 뒤에 적은 줄이다'); }
    // 고칠 때 아직 차감하지 않은 수업: 검토 중인 것과 확인 없이 확정한 것(옮긴 기록은 아니다). 빼고 적었으므로, 고치기 전에 끝난 수업이라도 확인하면 그때 더한다
    { const w1 = lesson('w1', 'n1', 7, { status: 'draft' }), w2 = lesson('w2', 'n1', 8), w0 = lesson('w0', 'n1', 6, { imp: 1 }); assert.deepStrictEqual(M.waitUse('n1').map((s) => s.id), ['w2', 'w1']); assert.ok(w0.imp);
      const x = M.fixCount('n1', 50, 22, '종이 일지와 맞춤'); assert.deepStrictEqual([x.w, x.k], [['w2', 'w1'], []]); same('n1', 22, 50, '빼고 적은 수'); assert.ok(w1.endAt < x.at);
      M.confirm(w1, 'trainer'); same('n1', 23, 50, '알린 수업을 확인'); M.unconfirm(w1); same('n1', 22, 50, '그 확인을 취소'); assert.strictEqual(M.ledgerOf('n1').filter((l) => l.type === 'undo').length, 1, '앞에서 취소한 c 의 줄뿐이다'); M.confirm(w1, 'sign', 'x'); M.confirm(w2, 'trainer'); same('n1', 24, 50, '둘 다 확인'); assert.deepStrictEqual([b, c, w1, w2].map((s) => M.lessonNo(s).no), [21, 22, 23, 24]);
      // 고친 수에 들어 있던 수업의 취소·삭제: 취소했다는 줄을 먼저 저장하고 차감 줄을 지운다. 다시 확인하면 되돌아온다
      const put = DB.put, del = DB.del, log = []; DB.put = function (n, r) { log.push('put ' + n + ' ' + (r.type || '')); return put.apply(DB, arguments); }; DB.del = function (n, id) { log.push('del ' + n); return del.apply(DB, arguments); };
      try { M.unconfirm(c); } finally { DB.put = put; DB.del = del; } same('n1', 23, 50, '들어 있던 수업을 취소'); assert.deepStrictEqual(log.slice(0, 2), ['put ledger undo', 'del ledger']);
      const u = M.ledgerOf('n1').find((l) => l.type === 'undo' && l.fx === x.id); assert.deepStrictEqual([u.sessionId, u.qty, u.note], ['nc', 0, U.mdw(c.endAt) + ' 수업']); M.confirm(c, 'trainer'); same('n1', 24, 50, '다시 확인'); M.unconfirm(c); same('n1', 23, 50, '또 취소'); assert.strictEqual(M.ledgerOf('n1').filter((l) => l.type === 'undo' && l.fx === x.id).length, 1);
      // 다른 폰의 자료로 그 차감 줄이 되돌아왔다가 다시 취소되어도, 취소했다는 줄은 하나다
      S.ledger.push({ id: 'use_nc', memberId: 'n1', type: 'use', qty: -1, note: '', at: c.endAt, sessionId: 'nc' }); same('n1', 24, 50, '차감 줄이 되돌아왔다'); M.unconfirm(c); same('n1', 23, 50, '또 취소'); assert.strictEqual(M.ledgerOf('n1').filter((l) => l.type === 'undo' && l.fx === x.id).length, 1);
      // 취소한 채로 다시 고치면 그 수업은 이제 빼고 적은 수업이다: 앞의 취소를 두 번 빼지 않고, 확인하면 더하고, 또 취소해도 줄을 남길 것이 없다
      { const y = M.fixCount('n1', 50, 23, '다시 맞춤'); assert.deepStrictEqual(y.w, ['nc']); same('n1', 23, 50, '취소한 뒤 다시 고침'); M.confirm(c, 'trainer'); same('n1', 24, 50, '그 수업을 확인'); M.unconfirm(c); same('n1', 23, 50, '그 확인을 취소'); assert.ok(!M.ledgerOf('n1').some((l) => l.type === 'undo' && l.fx === y.id)); }
      await M.deleteSession('nc'); same('n1', 23, 50, '취소한 수업을 삭제'); await M.deleteSession('nb'); same('n1', 22, 50, '들어 있던 수업을 삭제'); await M.deleteSession('w2'); same('n1', 21, 50, '고친 뒤에 확인한 수업을 삭제'); assert.deepStrictEqual(S.ledger.filter((l) => l.type === 'use').map((l) => l.sessionId), ['w1']);
      // 저장하지 못해 빠진 차감 줄을 되살릴 때: 고친 뒤에 확인한 수업만 더한다(w1 은 끝난 때가 고친 때보다 앞이라 시각만으로는 알 수 없다)
      const l0 = S.ledger.slice(), f = M.fixCount('n1', 50, 21, '다시 셈'); S.ledger = S.ledger.filter((l) => l.id !== 'use_w1'); w1.confirm.at = f.at - 5; M.ledAgain(); same('n1', 21, 50, '고치기 전에 확인한 수업'); S.ledger = S.ledger.filter((l) => l.id !== 'use_w1'); w1.confirm.at = f.at + 5; M.ledAgain(); same('n1', 22, 50, '고친 뒤에 확인한 수업'); S.ledger = l0; }
    // 등록한 것보다 더 진행한 회원으로도 고칠 수 있다
    S.members.push({ id: 'n5', name: '김회원' }); M.addPack('n5', 10, 12); assert.deepStrictEqual(M.pack('n5'), { total: 10, remain: -2, used: 12 }); M.fixCount('n5', 10, 13, '재등록 전'); assert.deepStrictEqual(M.pack('n5'), { total: 10, remain: -3, used: 13 });
    // 횟수를 처음 적을 때
    S.members.push({ id: 'n3', name: '김회원' }); M.addPack('n3', 30, 12); assert.deepStrictEqual([M.pack('n3'), S.ledger.reverse() && M.ledgerOf('n3').map((l) => l.type)], [{ total: 30, remain: 18, used: 12 }, ['add', 'prior']]);
    M.addPack('n4', 0, 5); assert.strictEqual(M.ledgerOf('n4').length, 0);
    // 옮긴 기록은 적혀 있던 회차, 횟수를 등록하지 않은 회원은 등록 횟수 없이
    lesson('ni', 'n1', -9, { imp: 1, no: 7, tot: 10 }); assert.deepStrictEqual(M.lessonNo(M.session('ni')), { no: 7, tot: 10 });
    S.members.push({ id: 'n2', name: '김회원' }); const z = lesson('nz', 'n2', 0); M.confirm(z, 'trainer');
    assert.deepStrictEqual([M.lessonNo(z), M.livePayload('n2').st.done, M.livePayload('n2').st.tot], [{ no: 1, tot: null }, 1, null]);
    reset();
    ok('회차: 늦은 서명·취소·이전 진행·재등록·삭제 뒤에도 앱과 회원 주소와 수업의 수가 같다');
  })();

  // ---------- 다시 고치는 수업도 누적 기록에 고치기 전 내용으로 센다 ----------
  (function () {
    reset(); S.members.push({ id: 'k1', name: '김회원' }); M.addLedger('k1', 'add', 20, '');
    const now = Date.now(), mk = (id, ago, es) => { const s = oldSession(id, 'k1', now - ago * DAY, es, { confirm: null }); S.sessions.push(s); M.confirm(s, 'trainer'); return s; };
    mk('k-a', 6, [entry('스쿼트', '하체', [set(20, 12), set(20, 12)])]);
    const s = mk('k-b', 2, [entry('스쿼트', '하체', [set(22.5, 12), set(25, 10), set(25, null)]), entry('플랭크', '코어', [set(null, 40), set(null, 40)], { unit: 'sec' }), entry('사이클', '유산소', [set(null, 15)], { unit: 'min' }),
      entry('푸시업', '가슴', [set(null, 12), set(null, 12), set(null, 12)]), entry('런지', '하체', [], { did: true }), entry('랫풀다운', '등', [set(30, 10, false)])]);
    const strip = (x) => { const c = U.clone(x.st); return c; }, was = strip(M.livePayload('k1'));
    assert.deepStrictEqual([was.done, was.m4, was.parts], [2, 2, [['하체', 5], ['가슴', 3], ['코어', 2], ['유산소', 1]]]); assert.strictEqual(was.lifts.length, 1);
    s.pubKeep = M.reportPayload(s); s.status = 'draft'; s.reopened = true; s.entries = [entry('벤치프레스', '가슴', [set(90, 10)])];
    assert.deepStrictEqual(strip(M.livePayload('k1')), was);
    reset();
    ok('다시 고치는 수업: 누적 기록이 고치기 전과 똑같다');
  })();

  // ---------- live.js · media.js: 올리기와 지우기 ----------
  await (async function () {
    reset();
    const keepLive = NG.Live, keepAi = NG.AI, keepMedia = NG.Media, keepFetch = g.fetch, keepSt = g.setTimeout, keepCfg = g.APP_CONFIG;
    const MTOK = 'ptm/abcdefgh12345678/', RID = 'testRid0123456789abcdefg', wait = (f) => new Promise((r, no) => { const t = Date.now(); (function go() { if (f()) return r(); if (Date.now() - t > 3000) return no(new Error('기다려도 오지 않음: ' + f)); setImmediate(go); })(); });
    let puts = [], dels = [], gate = null, net = true, code = 200;
    NG.AI = {
      putLog: async (rid, o) => { const x = { rid, sm: o.ss.map((y) => y.sm), n: o.ss.length }; puts.push(x); if (gate) await gate; x.end = true; return net ? { ok: true, status: 200 } : { ok: false, status: 0, why: '인터넷 연결 확인' }; },
      delLog: async (rid) => { dels.push('ptr/' + rid + (puts.some((x) => !x.end) ? ' (올리는 중)' : '')); return net ? { ok: code < 300 || code === 404, status: code } : { ok: false, status: 0 }; },
      probe: async () => false
    };
    g.APP_CONFIG = { R2_WORKER_URL: 'https://storage.example.test', R2_API_KEY: 'test-key' };
    let onPut = null;
    g.fetch = async (u, init) => { const k = String(u).replace('https://storage.example.test/', ''); if (init.method === 'PUT') { if (onPut) await onPut(k); return { ok: true, status: 200 }; } dels.push(k); if (!net) throw new TypeError('x'); return { ok: code < 300, status: code }; };
    g.setTimeout = (f, ms) => keepSt(f, ms === 3000 ? 5 : ms);                                         // 3초 모으기를 짧게
    // 앱을 껐다 켠 것처럼 새로 부른다(메모리의 목록은 사라지고 저장해 둔 것만 남는다)
    const boot = () => { ['live', 'media'].forEach((f) => { delete require.cache[require.resolve(P + f + '.js')]; require(P + f + '.js'); }); return NG.Live; };
    const shot = (sid, n) => ({ k: MTOK + sid + '/' + n + '.jpg', t: 'p', up: 1 }), key = (sid, n) => MTOK + sid + '/' + n + '.jpg';
    const seed = () => {
      reset(); puts = []; dels = [];
      S.members.push({ id: 'v1', name: '김회원', rid: RID, consent: { v: 3, rec: true, media: true } }, { id: 'v2', name: '이회원', consent: { v: 3, rec: true } });
      S.sessions.push(oldSession('v-a', 'v1', T0, [entry('스쿼트', '하체', [set(20, 10)], { media: [shot('v-a', 'e1'), shot('v-a', 'e2')] })], { summary: '하나' }), oldSession('v-b', 'v1', T0 + DAY, [entry('런지', '하체', [set(null, 10)], { media: [shot('v-b', 'e1')] })]), oldSession('v-c', 'v2', T0, [entry('런지', '하체', [set(null, 10)], { media: [shot('v-c', 'e1')] })]));
    };
    try {
      let Live = boot(); seed();
      // ledger-1: 올리는 사이에 바뀐 것은 다시 올린다
      let open; gate = new Promise((r) => { open = r; });
      Live.mark('v1'); await wait(() => puts.length === 1);
      M.session('v-a').summary = '둘'; Live.mark('v1');                                                // 첫 올리기가 아직 끝나지 않았다
      open(); gate = null;
      await wait(() => puts.length === 2 && !Live.isPending('v1'));
      assert.deepStrictEqual(puts.map((x) => x.sm[1]), ['하나', '둘']);
      // 처음 보내기(publish)와 자동 올리기(flush)도 한 줄로: 앞의 것이 끝나야 뒤의 것이 나간다
      puts = []; gate = new Promise((r) => { open = r; });
      Live.mark('v1'); await wait(() => puts.length === 1); M.session('v-a').summary = '셋';
      const pb = Live.publish(M.member('v1')); await new Promise((r) => keepSt(r, 20)); assert.strictEqual(puts.length, 1);
      open(); gate = null; assert.strictEqual((await pb).ok, true); assert.strictEqual(puts[1].sm[1], '셋'); assert.strictEqual(puts.length, 2);
      // 못 올린 것은 남고, 앱을 다시 켜면 이어서 올린다
      net = false; Live.mark('v1'); await wait(() => M.member('v1').ridErr); assert.strictEqual(Live.isPending('v1'), true);
      net = true; puts = []; Live = boot(); await Live.resume(); assert.strictEqual(puts.length, 1); assert.strictEqual(Live.isPending('v1'), false); assert(!M.member('v1').ridErr);
      ok('운동일지 올리기: 올리는 사이에 바뀐 것을 빠뜨리지 않고, 늘 만든 차례대로 보낸다');

      // member-3: 주소 끄기 — 인터넷이 없으면 적어 두었다가, 앱을 다시 켜면 지운다
      seed(); net = false;
      const ob = M.session('v-b'); ob.pubKeep = M.reportPayload(ob); ob.status = 'draft'; ob.reopened = true;
      const r0 = await Live.off(M.member('v1'));
      assert.strictEqual(r0.ok, false); assert(!M.member('v1').rid);
      assert.deepStrictEqual(await DB.kvGet('delQ'), ['ptr/' + RID, key('v-a', 'e1'), key('v-a', 'e2'), key('v-b', 'e1')]);
      assert.deepStrictEqual([M.session('v-a').entries[0].media, ob.entries[0].media, ob.pubKeep.ex[0][7]], [[], [], undefined]);
      assert.strictEqual(M.session('v-c').entries[0].media.length, 1);                                // 다른 회원의 사진은 그대로
      Live = boot(); dels = []; code = 503; net = true; await Live.sweep(); assert.strictEqual((await DB.kvGet('delQ')).length, 4);           // 서버 오류면 남는다
      Live = boot(); dels = []; code = 404; await Live.sweep(); await wait(() => !Live.trashLeft()); await new Promise((r) => keepSt(r, 5));
      assert.deepStrictEqual(dels, ['ptr/' + RID, key('v-a', 'e1'), key('v-a', 'e2'), key('v-b', 'e1')]); assert.deepStrictEqual(await DB.kvGet('delQ'), []);
      code = 200;
      // 주소를 끄는 순간 올리던 것이 있으면, 다 올라간 뒤에 지운다(지운 주소가 되살아나지 않게)
      seed(); gate = new Promise((r) => { open = r; }); Live.mark('v1'); await wait(() => puts.length === 1);
      const po = Live.off(M.member('v1')); await new Promise((r) => keepSt(r, 20)); assert.deepStrictEqual(dels, []); open(); gate = null;
      assert.strictEqual((await po).ok, true); assert.strictEqual(dels[0], 'ptr/' + RID); assert(!M.member('v1').rid && !M.member('v1').ridUp); await wait(() => !Live.trashLeft());
      ok('주소 끄기: 운동일지와 이 회원의 사진·영상을 지우고, 못 지운 것은 다시 켰을 때 지운다');

      // 회원 삭제·수업 삭제
      seed(); await M.deleteMember('v1'); await wait(() => !Live.trashLeft());
      assert.deepStrictEqual(dels, ['ptr/' + RID, key('v-a', 'e1'), key('v-a', 'e2'), key('v-b', 'e1')]);
      seed(); M.session('v-b').entries[0].media.push(shot('v-a', 'e1'));                               // 다른 수업에도 있는 사진
      await M.deleteSession('v-a'); await wait(() => dels.length); await new Promise((r) => keepSt(r, 20));
      assert.deepStrictEqual(dels, [key('v-a', 'e2')]); assert.strictEqual(Live.trashLeft(), 1);
      Live.cutMedia(M.session('v-b'), key('v-a', 'e1')); await Live.sweep(); assert.deepStrictEqual(dels, [key('v-a', 'e2'), key('v-a', 'e1')]);
      // 백업에서 되살린 회원의 주소는 지우지 않는다
      seed(); Live.drop(RID); await new Promise((r) => keepSt(r, 20)); assert.deepStrictEqual(dels, []); M.member('v1').rid = ''; await Live.sweep(); assert.deepStrictEqual(dels, ['ptr/' + RID]);
      ok('회원·수업 삭제: 올려 둔 것을 함께 지우고, 다른 수업이 쓰는 사진은 남긴다');
      { const jobs = [], two = () => { seed(); M.session('v-a').job = 'h1'; M.session('v-b').job = 'h2'; jobs.length = 0; }; NG.AI.jobDrop = (id) => { jobs.push(id); };
        two(); await M.deleteSession('v-a'); assert.deepStrictEqual(jobs, ['v-a-h1'], '맡긴 일의 이름에는 내용의 표식이 들어 있다');
        two(); M.withdraw(M.member('v1')); assert.deepStrictEqual([jobs.sort(), M.session('v-a').job], [['v-a-h1', 'v-b-h2'], undefined]);
        two(); delete M.session('v-b').job; await M.deleteMember('v1'); assert.deepStrictEqual(jobs, ['v-a-h1'], '맡긴 적이 없는 수업은 부르지 않는다'); delete NG.AI.jobDrop; await wait(() => !Live.trashLeft()); }
      ok('수업·회원 삭제와 동의 철회: 저장 서버에 맡겨 둔 정리도 지운다');

      // 동의 철회: 주소가 없는 회원의 사진·영상도 셀 수 있고, 한 번에 지울 수 있다(아직 못 올린 것은 세지 않는다)
      seed(); M.member('v1').rid = ''; M.session('v-b').entries[0].media.push({ k: key('v-b', 'n1'), t: 'p' }); assert.deepStrictEqual([Live.shots('v1'), Live.shots('v2'), Live.shots('none')], [3, 1, 0]);
      await Live.cutShots('v1'); await wait(() => !Live.trashLeft());
      assert.deepStrictEqual([dels.slice().sort(), Live.shots('v1'), Live.shots('v2')], [[key('v-a', 'e1'), key('v-a', 'e2'), key('v-b', 'e1'), key('v-b', 'n1')].sort(), 0, 1]);
      // 이 앱이 모르는 주소: 회원이 받은 글에서 찾아 끈다. 이 앱의 회원이 쓰는 사진은 남긴다
      seed(); const OLD = 'oldRid0123456789abcdefgh'; let seen = [], back = { ok: true, status: 200, page: { t: 'm', v: 1, n: '최회원', ss: [{ e: [['스쿼트', 0, 0, 0, 0, 0, 0, [[key('o', 'p1'), 'p'], [key('v-c', 'e1'), 'p']]]] }, {}] } };
      NG.AI.getLog = async (r) => { seen.push(r); return back; };
      const urls = ['https://pt.nationalgym.kr/log/' + OLD, 'https://x.test/app/l/?' + OLD, 'https://x.test/app/pt/log.html?i=' + OLD, '[내셔널짐] 최회원 회원님, 운동일지 주소입니다.\nhttps://x.test/app/l/?' + OLD + '\n감사합니다', OLD, '  ' + OLD + ' '];
      for (const u of urls) assert.strictEqual((await Live.look(u) || {}).rid, OLD, u);
      for (const u of ['', '안녕하세요', 'https://x.test/app/l/?short', 'https://x.test/' + OLD, 'https://x.test/app/l/?' + 'a'.repeat(70)]) assert.strictEqual(await Live.look(u), null, u);
      seen = []; assert.deepStrictEqual([await Live.look('https://x.test/l/?' + RID), seen.length], [{ rid: RID, mid: 'v1' }, 0], '이 앱의 회원이 쓰는 주소');
      const o1 = await Live.look(urls[1]); assert.deepStrictEqual(o1, { rid: OLD, name: '최회원', n: 2, keys: [key('o', 'p1'), key('v-c', 'e1')] });
      net = false; assert.strictEqual((await Live.shut(o1)).ok, false); assert.strictEqual(Live.trashLeft(), 3); net = true; dels = []; await Live.sweep();
      assert.deepStrictEqual([dels, Live.trashLeft()], [['ptr/' + OLD, key('o', 'p1')], 1], '인터넷이 없었으면 다음에 지우고, 다른 회원이 쓰는 사진은 남긴다');
      Live.cutMedia(M.session('v-c'), key('v-c', 'e1')); await Live.sweep(); assert.strictEqual(Live.trashLeft(), 0);
      back = { ok: false, status: 404 }; assert.deepStrictEqual(await Live.look(OLD), { rid: OLD, none: true }); back = { ok: false, status: 0 }; assert.deepStrictEqual(await Live.look(OLD), { rid: OLD, bad: true });
      ok('받은 주소로 끄기 · 주소 없는 회원의 사진·영상 지우기');

      // 백업 파일로 바꿀 때: 그 뒤에 철회한 동의, 끈 주소, 새로 보낸 주소, 찍지 않겠다는 뜻은 되돌아가지 않는다
      reset(); const at = T0, cs = (t) => ({ v: 5, rec: true, media: true, at: t }), offd = (t, page) => ({ consent: null, consentWas: Object.assign({ v: 5, at: 1, offAt: t }, page ? { page } : {}) });
      const carry = (now, file) => { S.members.length = 0; if (now) S.members.push(Object.assign({ id: 'c1', name: '김회원' }, now)); const r = Object.assign({ id: 'c1', name: '김회원' }, file); M.carryOver([r, null, { id: 'c2' }], at); return r; }, pick = (r) => [r.consent ? 1 : 0, r.consentWas ? r.consentWas.offAt : 0, r.rid || '', r.ridSharedAt || 0];
      assert.deepStrictEqual(pick(carry(offd(at + 5, 'P'), { consent: cs(at - 9), mediaOk: 1, rid: 'A' })), [0, at + 5, 'A', 0]); assert.strictEqual(carry(offd(at + 5, 'P'), { consent: cs(at - 9) }).consentWas.page, 'P');
      assert.deepStrictEqual(pick(carry(offd(at - 5), { consent: cs(at - 2) })), [1, 0, '', 0], '철회한 뒤 다시 서명한 것은 그대로');
      assert.deepStrictEqual(pick(carry({ ridOffAt: at + 5 }, { rid: 'A', ridSharedAt: 3 })), [0, 0, '', 0], '끈 주소는 되살아나지 않는다');
      assert.deepStrictEqual(pick(carry({ ridOffAt: at + 5, rid: 'B', ridSharedAt: at + 6 }, { rid: 'A', ridSharedAt: 3 })), [0, 0, 'B', at + 6], '끄고 새로 보낸 주소');
      assert.deepStrictEqual(pick(carry({ rid: 'B', ridSharedAt: at + 6 }, {})), [0, 0, 'B', at + 6], '파일을 만든 뒤에 처음 보낸 주소');
      assert.deepStrictEqual([carry({ ridOffAt: at - 5 }, { rid: 'A', ridSharedAt: at - 1 }).rid, carry({ rid: 'A', ridSharedAt: at - 9 }, { ridOffAt: at - 3 }).rid, carry({}, { rid: 'A' }).rid, carry(null, { rid: 'A' }).rid], ['A', undefined, 'A', 'A'], '파일이 더 새것이면 파일대로');
      assert.deepStrictEqual([carry({ noMedia: { at: at + 1 } }, {}).noMedia, carry({ noMedia: { at: at - 1 } }, {}).noMedia], [{ at: at + 1 }, undefined]);
      const cr = (t, st) => ({ id: 'c_' + t, st: st || 'wait', row: { at: t } }), crOf = (a, b) => (carry({ cr: a }, b ? { cr: b } : {}).cr || {}).id; assert.deepStrictEqual([crOf(cr(at + 1)), crOf(cr(at - 1)), crOf(cr(at + 1, 'no')), crOf(cr(at + 1), cr(7)), crOf(cr(at + 1), cr(at + 2))], ['c_' + (at + 1), undefined, undefined, 'c_' + (at + 1), 'c_' + (at + 2)], '파일을 만든 뒤에 보낸 횟수 요청은 답을 마저 받는다. 파일에도 요청이 있으면 나중 것');
      reset(); ok('백업 가져오기: 철회한 동의와 끈 주소는 되살아나지 않는다');

      // 올리는 사이에 지운 사진은 서버에 남지 않는다. 올리는 사이에 찍은 사진은 이어서 올린다.
      seed(); const k1 = key('v-a', 'x1'), k2 = key('v-a', 'x2'), up = []; let hold; onPut = async (k) => { up.push(k); if (k === k1) await new Promise((r) => { hold = r; }); };
      const f1 = NG.Media.enqueue(k1, new Blob(['abc'], { type: 'image/jpeg' })); await wait(() => hold); NG.Media.enqueue(k2, new Blob(['abc'], { type: 'image/jpeg' }));
      await Live.trash([k1]); hold(); const got = await f1; await wait(() => !Live.trashLeft());
      assert.deepStrictEqual(up, [k1, k2]); assert.deepStrictEqual(got, [k2]); assert(dels.indexOf(k1) >= 0 && dels.indexOf(k2) < 0); assert.deepStrictEqual(await NG.Media.pendingKeys(), []);
      ok('사진 올리기와 지우기가 겹쳐도 지운 사진은 서버에 남지 않고, 나중에 찍은 사진은 올라간다');

      // 폰이 꽉 차 저장하지 못한 사진도 이 창이 들고 있는 것을 올린다. 대기열을 읽지 못하면 '없다'고 하지 않는다(올리지 못한 사진을 모두 잃은 것으로 보게 된다)
      {
        const was = { fresh: DB.fresh, kvSet: DB.kvSet, kvGet: DB.kvGet, del: DB.del }, held = new Map(), k3 = key('v-a', 'x3'), k4 = key('v-a', 'x4'), P = () => NG.Media.pendingKeys(); up.length = 0; seed(); onPut = async (k) => { if (!net) throw new TypeError('x'); up.push(k); };
        DB.kvSet = async (k, v) => { if (!/^mq:/.test(k)) return was.kvSet.call(DB, k, v); held.set(k, { key: k, val: v }); throw new Error('QuotaExceededError'); }; DB.kvGet = async (k) => (held.has(k) ? held.get(k).val : was.kvGet.call(DB, k)); DB.del = async (s, k) => { if (!(s === 'kv' && held.delete(k))) return was.del.call(DB, s, k); }; DB.fresh = async (s) => (await was.fresh.call(DB, s)).concat(s === 'kv' ? Array.from(held.values()) : []);
        try {
          net = false; await NG.Media.enqueue(k3, new Blob(['abc'], { type: 'image/jpeg' })); assert.deepStrictEqual([await P(), NG.Media.waiting()], [[k3], 1]); up.length = 0; net = true; assert.deepStrictEqual([await NG.Media.flush(), up, await P()], [[k3], [k3], []]);
          assert.deepStrictEqual([await NG.Media.enqueue(k4, new Blob(['abc'], { type: 'image/jpeg' })), await P()], [[k4], []]);
          // 브라우저: 사진의 이름이 든 수업이 아직 저장되지 않았으면 올리지 않고 기다린다(그대로 닫히면 서버의 사진을 지울 길이 없다). 수업이 저장되면, 사진은 아직 저장하지 못했어도 올린다. 뒤에 줄을 선 사진은 막지 않는다
          const k5 = key('v-a', 'x5'), k6 = key('v-b', 'x6'), blob = () => new Blob(['abc'], { type: 'image/jpeg' }), add = (sid, k) => { const s = M.session(sid); s.entries[0].media.push({ k, t: 'p', at: 1 }); return s; }, get = DB.get;
          const a5 = add('v-a', k5); await DB.put('sessions', Object.assign({}, a5, { entries: [Object.assign({}, a5.entries[0], { media: a5.entries[0].media.slice(0, 2) })] })); await DB.put('sessions', add('v-b', k6)); up.length = 0;   // v-a 는 이 사진을 찍기 전의 것만 저장돼 있다
          assert.deepStrictEqual([await NG.Media.enqueue(k5, blob()), await NG.Media.enqueue(k6, blob()), up, await P(), NG.Media.waiting()], [[], [k6], [k6], [k5], 1], '이름이 저장되지 않은 사진');
          DB.get = async (s, id) => { if (s === 'sessions') throw new Error('저장소가 답하지 않습니다'); return get.call(DB, s, id); }; assert.deepStrictEqual([await NG.Media.flush(), up.length], [[], 1], '저장됐는지 모를 때'); DB.get = get;
          await DB.put('sessions', a5); assert.deepStrictEqual([await NG.Media.flush(), up, await P()], [[k5], [k6, k5], []], '수업이 저장된 뒤'); await DB.del('sessions', 'v-a');
          const k7 = key('v-a', 'x7'); add('v-a', k7); DB.onData = () => { }; assert.deepStrictEqual(await NG.Media.enqueue(k7, blob()), [k7], '설치형 앱'); DB.onData = null; await DB.del('sessions', 'v-b');
          DB.fresh = async () => { throw new Error('저장소가 답하지 않습니다'); }; assert.deepStrictEqual([await P(), await NG.Media.flush(), NG.Media.waiting()], [null, [], 1]);
        } finally { Object.assign(DB, was, { onData: null }); } await NG.Media.flush();
      }
      onPut = null; ok('폰이 꽉 차 저장하지 못한 사진도 바로 올라간다. 브라우저에서는 그 사진의 이름이 든 수업이 저장된 뒤에');

      // ledger-8: 다시 고치는 수업에서 지운 사진은 회원에게 보이는 내용에서도 빠진다
      seed(); const sa = M.session('v-a'); sa.pubKeep = M.reportPayload(sa); sa.status = 'draft'; sa.reopened = true;
      Live.cutMedia(sa, key('v-a', 'e1')); assert.deepStrictEqual(M.livePayload('v1').ss[1].ex[0][7], [[key('v-a', 'e2'), 'p']]);
      Live.cutMedia(sa, key('v-a', 'e2')); assert(!M.livePayload('v1').ss[1].ex[0][7]); assert.strictEqual(sa.pubKeep.ex[0].length, 7);
      ok('다시 고치는 수업에서 지운 사진은 회원 주소에서도 빠진다');

      // 수업 사진(s.pic): 올린 것만 회원에게 나가고, 지우면 어디에서나 빠진다
      seed(); const sp = M.session('v-a'), pics = (x) => ((x || {}).sh || []).map((y) => y.join(' ')), pk = (n) => key('v-a', n); delete NG.Live; Live = boot();
      sp.pic = { media: [shot('v-a', 'p1'), Object.assign(shot('v-a', 'p2'), { t: 'v' }), Object.assign(shot('v-a', 'p3'), { up: 0 }), Object.assign(shot('v-a', 'p4'), { bad: 1 }), null] };
      assert.deepStrictEqual(pics(M.reportPayload(sp)), [pk('p1') + ' p', pk('p2') + ' v']); assert.deepStrictEqual(Live.mediaKeys(sp), ['e1', 'e2', 'p1', 'p2', 'p3', 'p4'].map(pk)); assert.strictEqual(NG.Media.countSession(sp), 7);
      assert.deepStrictEqual(Live.unsent('v1'), [pk('p3')]); assert.strictEqual('sh' in M.reportPayload(M.session('v-b')), false);
      sp.pubKeep = M.reportPayload(sp); sp.status = 'draft'; sp.reopened = true; Live.cutMedia(sp, pk('p1')); assert.deepStrictEqual([pics(sp.pubKeep), sp.pic.media.filter(Boolean).length, pics(M.livePayload('v1').ss[1])], [[pk('p2') + ' v'], 3, [pk('p2') + ' v']]);
      ['p2', 'p3', 'p4'].forEach((n) => Live.cutMedia(sp, pk(n))); assert.deepStrictEqual(['sh' in sp.pubKeep, pics(M.livePayload('v1').ss[1])], [false, []]); assert(sp.pic === undefined || sp.pic.media.every((x) => !x));
      assert.strictEqual(M.reportPayload(Object.assign({}, sp, { pic: { media: Array.from({ length: 40 }, (_, i) => shot('v-a', 'q' + i)) } })).sh.length, 30);
      ok('수업 사진은 올린 것만 회원에게 나가고, 지우면 회원 주소에서도 빠진다');
    } finally { g.setTimeout = keepSt; g.fetch = keepFetch; g.APP_CONFIG = keepCfg; NG.AI = keepAi; NG.Live = keepLive; NG.Media = keepMedia; }
    reset();
  })();

  // ---------- 자동 확인을 서명·종이·트레이너 확인으로 바꾸기 ----------
  await (async function () {
    reset();
    const m = await M.addMember({ name: '김회원' }, 10, 0), mk = (id) => { const s = { id, memberId: m.id, status: 'draft', startAt: Date.now() - 3600000, endAt: Date.now(), entries: [], tx: [], autoWait: true }; S.sessions.push(s); return s; };
    for (const how of ['sign', 'paper', 'trainer']) {
      const s = mk('s-up-' + how), row = () => S.ledger.filter((l) => l.sessionId === s.id && l.type === 'use');
      assert.strictEqual(M.confirm(s, 'auto'), true);
      const r0 = row(), no = s.no, used = M.pack(m.id).used;
      assert.strictEqual(M.confirm(s, 'auto'), false);                                               // 자동을 자동으로 다시 바꾸지 않는다
      assert.strictEqual(M.confirm(s, how, how === 'sign' ? 'data:image/png;base64,AA==' : ''), true);
      assert.deepStrictEqual([s.confirm.m, s.confirm.sig, s.no, M.pack(m.id).used], [how, how === 'sign' ? 'data:image/png;base64,AA==' : null, no, used]);
      assert(row().length === 1 && row()[0] === r0[0], '차감 줄이 바뀌었다');
      assert(!s.confirm.ev && s.confirm.consentAt === null && !s.autoWait);
      ['auto', 'sign', 'paper', 'trainer'].forEach((x) => assert.strictEqual(M.confirm(s, x, 'y'), false, how + ' 뒤의 ' + x));   // 사람이 남긴 확인은 덮지 않는다
      assert.strictEqual(s.confirm.m, how);
    }
    assert.strictEqual(M.pack(m.id).remain, 7);
    reset();
    ok('자동 확인은 서명·종이·트레이너 확인으로 바꿀 수 있고, 차감 줄과 회차는 그대로다');
  })();

  // ---------- 일지 고치기: 운동 이름 수정 · 1.7 확정본의 AI 운동 · 지난번 기록 ----------
  await (async function () {
    reset();
    const LAT = '랫풀다운', D1 = 86400000, T1 = 1766000000000;
    const text = () => ({ summary: '랫풀다운은 30kg으로 했습니다. 스쿼트도 했습니다.', coaching: '랫 풀다운은 팔꿈치를 내립니다.\n리어 랫풀다운은 다음에 합니다.', high: '랫풀다운이 좋아졌습니다.', cond: '랫풀다운 뒤 피로', homework: '랫풀다운 뒤로 스트레칭', tnote: '랫풀다운으로 시작', next: { focus: '랫풀다운 무게', by: 'ai', items: [{ name: LAT, part: '등', unit: 'rep', sets: 3, reps: 12, w: 35, note: '랫풀다운과 같은 무게' }, { name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '' }] } });
    const mk = (id, at, o) => { const s = Object.assign({ id, memberId: 'mr', status: 'done', startAt: at, endAt: at + 3000000, tx: [{ q: 1, t: '랫풀다운 할게요' }], entries: [entry('스쿼트', '하체', [set(20, 12)]), entry(LAT, '등', [set(30, 12)], { src: 'ai', fb: { w: '랫풀다운에서 잘 당기셨습니다.', f: '', c: ['랫풀다운 팔꿈치'] }, ai: { q: '랫풀다운 할게요', seg: 1, conf: 'high', said: LAT } })] }, text(), o || {}); S.sessions.push(s); return s; };
    S.members.push({ id: 'mr', name: '김회원', nextPlan: null });
    const m = M.member('mr'), ren = (s, scope, to, o) => M.renameExercise('mr', Object.assign({ from: LAT, name: to, part: '등', scope, sid: s.id, eid: s.entries[1].id }, o));
    const seen = (s) => JSON.stringify([M.reportPayload(s), s.tnote]);
    // 이 수업만
    const ai2 = () => ({ sum: [{ t: '랫풀다운은 했습니다.', about: [LAT] }], coach: [{ t: '랫풀다운은 팔꿈치', about: LAT }], hl: [], hw: [{ t: '랫풀다운을 연습' }], seen: ['스쿼트', LAT], said: [], uncertain: [] });
    let a = mk('ra', T1, { ai2: ai2() }), b = mk('rb', T1 - D1); m.nextPlan = Object.assign({ from: 'ra' }, text().next);
    const b0 = JSON.stringify(b);
    a.edited = { summary: true };
    assert.strictEqual(ren(a, 'one', '시티드 로우'), 1);
    assert.strictEqual(a.summary, '시티드 로우는 30kg으로 했습니다. 스쿼트도 했습니다.');                    // 직접 고친 글이어도 이름은 바뀐다
    assert.strictEqual(a.coaching, '시티드 로우는 팔꿈치를 내립니다.\n리어 랫풀다운은 다음에 합니다.');          // 더 긴 다른 운동 이름은 그대로
    assert.deepStrictEqual([a.high, a.cond, a.homework, a.tnote], ['시티드 로우가 좋아졌습니다.', '시티드 로우 뒤 피로', '시티드 로우 뒤로 스트레칭', '시티드 로우로 시작']);
    assert.deepStrictEqual([a.next.focus, a.next.items.map((i) => i.name), a.next.items[0].note], ['시티드 로우 무게', ['시티드 로우', '스쿼트'], '시티드 로우와 같은 무게']);
    assert.deepStrictEqual([a.entries[1].fb.w, a.entries[1].fb.c, a.entries[1].ai.q, a.tx[0].t], ['시티드 로우에서 잘 당기셨습니다.', ['시티드 로우 팔꿈치'], '랫풀다운 할게요', '랫풀다운 할게요']);   // 실제로 한 말은 그대로
    assert.deepStrictEqual([a.ai2.sum[0].about, a.ai2.coach[0], a.ai2.hw[0].t, a.ai2.seen, a.aiNo], [['시티드 로우'], { t: '시티드 로우는 팔꿈치', about: '시티드 로우' }, '시티드 로우를 연습', ['스쿼트', '시티드 로우'], { [LAT]: 2 }]);   // 2 = 이름을 고친 카드의 자리만 랫풀다운이 아니다. '아님'(1)과 다르다
    assert.deepStrictEqual(m.nextPlan.items.map((i) => i.name), ['시티드 로우', '스쿼트']);
    assert.strictEqual(JSON.stringify(b), b0, '다른 수업은 그대로');
    // 지난 기록까지: 모든 수업과 다음 계획. 옮긴 기록은 운동 이름만
    reset(); S.members.push(m); a = mk('ra', T1); b = mk('rb', T1 - D1); const c = mk('rc', T1 - 2 * D1, { imp: true }), d = mk('rd', T1 - 3 * D1, { status: 'live', entries: [entry('스쿼트', '하체', [set(20, 12)]), entry(LAT, '등', [set(30, 12)], { src: 'plan' })] });
    m.nextPlan = Object.assign({ from: 'ra' }, text().next);
    assert.strictEqual(ren(a, 'all', '숄더 프레스'), 4);
    [a, b].forEach((s) => { s.coaching = s.coaching.split('\n')[0]; assert(!/랫\s*풀/.test(seen(s)), seen(s)); assert(/숄더 프레스는/.test(s.summary)); });
    assert(!/랫\s*풀/.test(JSON.stringify(m.nextPlan)));
    assert.deepStrictEqual([c.entries[1].name, c.cond, c.aiNo, d.aiNo], ['숄더 프레스', '랫풀다운 뒤 피로', undefined, undefined]);   // 진행 중 수업의 계획 줄은 AI가 잘못 알아들은 이름이 아니다
    // 다음에 하자고 말한 운동은 '이 수업만'에서 계획에 남는다. 계획에 이미 있는 이름으로 바꾸면 한 줄로 합친다
    reset(); S.members.push(m); a = mk('ra', T1, { ai2: Object.assign(ai2(), { said: [{ name: LAT, detail: '' }] }) }); ren(a, 'one', '시티드 로우');
    assert.deepStrictEqual(a.next.items.map((i) => i.name), [LAT, '스쿼트']);
    a = mk('rx', T1 + 1); ren(a, 'one', '스쿼트'); assert.deepStrictEqual(a.next.items.map((i) => i.name), ['스쿼트']);
    // 이름을 고친 제안은 손댄 것이 된다(다시 정리해도 남는다)
    a = mk('ry', T1 + 2); a.entries[1].need = true; ren(a, 'one', '로우 [T바]'); assert.deepStrictEqual([a.entries[1].touched, a.high], [true, '로우 [T바]이 좋아졌습니다.']);
    // 같은 이름의 다른 줄이 남으면 글은 그대로
    a = mk('rz', T1 + 3); a.entries.push(Object.assign(entry(LAT, '등', [set(35, 10)]), { id: 'twin' })); ren(a, 'one', '시티드 로우'); assert(/^랫풀다운은/.test(a.summary) && !a.aiNo);
    reset();
    ok('운동 이름을 고치면 글·피드백·계획의 이름도 조사까지 바뀌고, 실제로 한 말과 더 긴 다른 이름은 그대로다');

    // 1.7 확정본을 다시 고칠 때: 손대지 않은 AI 운동만 확인 전으로
    const o = { id: 'q', status: 'done', entries: [entry(LAT, '등', [set(30, 12)], { id: '1', src: 'ai', aiNew: true, note: 'AI 메모' }), entry('스쿼트', '하체', [set(20, 12)], { id: '2', src: 'ai', touched: true }), entry('런지', '하체', [set(null, 10)], { id: '3' }), entry('플랭크', '코어', [set(null, 40)], { id: '4', src: 'ai', media: [{ k: 'x', t: 'p' }] })] };
    M.askOld(o);
    assert.deepStrictEqual(o.entries.map((e) => !!e.need), [true, false, false, false]);
    assert.deepStrictEqual([o.entries[0].sets[0].done, o.entries[0].ai.note], [false, 'AI 메모']);
    const o2 = { ai2: {}, entries: [entry(LAT, '등', [set(30, 12)], { src: 'ai' })] }; M.askOld(o2); assert(!o2.entries[0].need); M.askOld(null);
    ok('1.7 확정본 다시 고치기: 트레이너가 손대지 않은 AI 운동만 맞음/아님을 다시 묻는다');

    // 부위를 몰라 '기타'로 남은 운동이 목록에 들어오면 목록의 부위로 본다. 정해 둔 부위와 목록에 없는 이름은 그대로 둔다
    const pt = { id: 'pp', status: 'done', updatedAt: 7, entries: [entry('벤치 딥스', '기타', [set(null, 15)]), entry('벤치딥스', '', [set(null, 14)]), entry('벤치 딥스', '가슴', [set(null, 12)]), entry('벤치', '기타', [set(40, 10)]), entry('짐스틱 크로스 워크', '기타', [set(null, 12)]), null, { part: '기타' }],
      next: { items: [{ name: '벤치 딥스', part: '기타' }, { name: '스쿼트', part: '하체' }] }, ai2: { suspects: [{ name: '덩키 킥', part: '기타' }] } };
    for (let i = 0; i < 2; i++) M.listPart(pt);
    assert.deepStrictEqual([pt.entries.map((e) => e && e.part), pt.next.items.map((x) => x.part), pt.ai2.suspects[0].part, pt.updatedAt, pt.entries[1].name], [['팔', '팔', '가슴', '기타', '기타', null, '기타'], ['팔', '하체'], '하체', 7, '벤치딥스']);
    [null, {}, { entries: 'x', next: 3, ai2: null }, { entries: [1, 'x', [], { name: 5 }] }].forEach((x) => M.listPart(x));
    ok("부위가 '기타'로 남은 운동은 목록에 들어온 이름이면 목록의 부위로 보인다(정한 부위·수정 시각은 바꾸지 않는다)");

    // 지난번 기록: 지난 수업을 나중에 채울 때 그 뒤의 수업을 지난번으로 보이지 않는다
    [['p1', 1, 20], ['p2', 5, 25], ['p3', 9, 30]].forEach((x) => S.sessions.push({ id: x[0], memberId: 'mr', status: 'done', startAt: T1 + x[1] * D1, entries: [entry('스쿼트', '하체', [set(x[2], 12)])] }));
    assert.deepStrictEqual(['p1', 'p2', 'p3', undefined].map((id) => (M.prevRecord('mr', '스쿼트', id) || {}).at), [undefined, T1 + D1, T1 + 5 * D1, T1 + 9 * D1]);
    reset();
    ok('지난번 기록은 그 수업보다 먼저 한 수업에서만 찾는다');
  })();

  // ---------- 차감 줄 되살리기 · 회차 ----------
  await (async function () {
    reset(); const m = await M.addMember({ name: '김회원' }, 10, 0), mk = (id, more) => { const s = Object.assign({ id, memberId: m.id, status: 'done', startAt: T0, endAt: T0 + 3600000, entries: [], tx: [] }, more); S.sessions.push(s); return s; };
    const a = mk('w-a'), b = mk('w-b', { confirm: { m: 'sign', at: T0, by: '박트레이너', sig: null } }), c = mk('w-c', { imp: true, confirm: { m: 'paper', at: T0, led: 1 } }); M.confirm(a, 'paper');
    assert.strictEqual(a.confirm.led, 1); const row = U.clone(S.ledger.find((l) => l.id === 'use_w-a'));
    await Promise.all([a, b, c].map((s) => DB.put('sessions', s))); await DB.del('ledger', 'use_w-a');                 // 수업은 저장됐는데 차감 줄을 쓰지 못한 채 꺼졌다
    await M.load(); const use = () => S.ledger.filter((l) => l.type === 'use' && /^use_w-/.test(l.id));
    assert.deepStrictEqual(use().map((l) => [l.id, l.sessionId, l.qty, l.memberId, l.at]), [[row.id, 'w-a', -1, m.id, row.at]]);        // 표시가 없는 예전 수업(w-b)과 옮긴 기록은 그대로
    assert.ok((await DB.all('ledger')).some((l) => l.id === 'use_w-a')); await M.load(); assert.strictEqual(use().length, 1);
    // 설치형 앱이 켜지는 도중(part): 사본을 얹기 전이라 읽기만 한다. 그 줄은 다 얹은 뒤에 만든다
    await DB.del('ledger', 'use_w-a'); S.ready = false; await M.load(true); assert.deepStrictEqual([use().length, S.ready, (await DB.all('ledger')).filter((l) => l.id === 'use_w-a').length], [0, false, 0]); M.ledAgain(); assert.deepStrictEqual([use().length, (await DB.all('ledger')).filter((l) => l.id === 'use_w-a').length], [1, 1]); await M.load(); assert.deepStrictEqual([use().length, S.ready], [1, true]);
    M.unconfirm(M.session('w-a')); await M.load(); assert.deepStrictEqual([use().length, M.session('w-a').confirm], [0, null]);           // 취소한 것은 되살리지 않는다
    for (const id of ['w-a', 'w-b', 'w-c']) await DB.del('sessions', id); await DB.del('members', m.id); for (const l of await DB.all('ledger')) await DB.del('ledger', l.id);
    reset(); ok('차감했다는 표시가 있는데 차감 줄이 없으면 앱을 열 때 그 줄을 되살리고, 예전 수업은 건드리지 않는다');

    const m2 = await M.addMember({ name: '김회원' }, 10, 0), at = Date.now() - 5 * DAY, one = (id, i, more) => { const s = oldSession(id, m2.id, at + i * DAY, [entry('스쿼트', '하체', [set(20, 10)])], Object.assign({ confirm: null, no: null, tot: null }, more)); S.sessions.push(s); return s; };
    const s1 = one('x1', 0), s2 = one('x2', 1), s3 = one('x3', 2), s4 = one('x4', 3, { status: 'draft' }), s5 = one('x5', 4, { status: 'live' }); M.confirm(s1, 'trainer'); M.confirm(s3, 'trainer');
    assert.deepStrictEqual([s1, s2, s3, s4, s5].map((s) => M.lessonNo(s).no), [1, null, 2, 3, 3]);
    assert.deepStrictEqual([M.reportPayload(s2).no, M.livePayload(m2.id).ss.map((x) => x.no), M.livePayload(m2.id).st.done], [null, [2, null, 1], 2]);
    s2.pubKeep = M.reportPayload(s2); s2.status = 'draft'; s2.reopened = true;                                        // 다시 고치는 사이: 앱은 다음 회차, 회원 주소는 그대로 없음
    assert.deepStrictEqual([M.lessonNo(s2).no, M.livePayload(m2.id).ss.map((x) => x.no)], [3, [2, null, 1]]);
    reset(); ok('차감 없이 확정한 수업은 앱·리포트·회원 주소 어디에도 회차가 없고, 진행 횟수는 그대로다');

    // 다음 수업 계획은 회원에게 가지 않는다(2.2.4). 다시 고치는 사이에 그대로 보이는 예전 내용에서도 뺀다
    const m3 = await M.addMember({ name: '김회원' }, 10, 0), f = oldSession('f1', m3.id, at, [entry('스쿼트', '하체', [set(20, 10)])], { next: { focus: '어깨 풀고 등 운동', by: 'rule', items: [] } }); S.sessions.push(f);
    const np = (x) => { f.next = x; return [M.reportPayload(f).np, M.livePayload(m3.id).ss[0].np]; }, IT = [{ name: '시티드 로우', part: '등', unit: 'rep', sets: 3, reps: 12, w: 25, note: '등을 덜 했습니다' }];
    assert.deepStrictEqual([np({ focus: '어깨 풀고 등 운동', by: 'rule', items: [] }), np({ focus: '', by: 'ai', items: IT }), np(null)], [[null, null], [null, null], [null, null]]);
    f.next = { focus: '어깨 풀고 등 운동', by: 'ai', items: IT }; f.pubKeep = Object.assign(M.reportPayload(f), { np: { f: '어깨 풀고 등 운동', it: [['시티드 로우', '25kg × 12회 × 3세트', '']] } }); f.status = 'draft'; f.reopened = true;
    const lp = M.livePayload(m3.id); assert.deepStrictEqual([lp.ss.length, lp.ss[0].np, /시티드 로우|어깨 풀고/.test(JSON.stringify(lp)), f.next.items.length], [1, null, false, 1]);
    reset(); ok('다음 수업 계획은 리포트에도 운동일지에도 들어가지 않고, 앱 안에는 그대로 있다');
  })();

  // ---------- 동의만 철회하고 주소는 남긴 회원 ----------
  await (async function () {
    const keep = NG.Live; let marks = 0, cut = 0;
    NG.Live = { mark: (id) => { const m = M.member(id); if (m && (M.liveLogOk(m) || (M.logShut(m) && M.logTrim(m)))) marks++; }, mediaKeys: () => [], trash: () => Promise.resolve(), drop: () => 0, cutUnsent: () => { cut++; } };
    try {
      reset(); const now = Date.now(), K = (n) => 'ptm/abcdefgh12345678/' + n + '.jpg';
      const m = await M.addMember({ name: '김회원' }, 20, 0); m.rid = 'testRid0123456789abcdefg'; m.consent = { v: 3, rec: true, media: true, at: now - 30 * DAY };
      const mk = (id, ago, es, more) => { const s = oldSession(id, m.id, now - ago * DAY, es, Object.assign({ confirm: null, no: null, tot: null }, more)); S.sessions.push(s); M.confirm(s, 'trainer'); return s; };
      const a = mk('y-a', 9, [entry('스쿼트', '하체', [set(20, 10)]), entry('런지', '하체', [set(10, 10)])], { summary: '첫 문장입니다. 둘째 문장입니다.' });
      const b = mk('y-b', 6, [entry('스쿼트', '하체', [set(30, 10)], { media: [{ k: K('b1'), t: 'p', up: 1 }, { k: K('b2'), t: 'p', up: 1 }] })]), c = mk('y-c', 3, [entry('벤치프레스', '가슴', [set(40, 10)])]);
      const was = M.livePayload(m.id); M.withdraw(m); assert.strictEqual(cut, 1); const p0 = M.livePayload(m.id);
      assert.deepStrictEqual([p0.ss, p0.st, p0.n], [was.ss, was.st, was.n]); assert.strictEqual(M.liveLogOk(m), false);
      // 철회 뒤의 수업·글·세트·재등록·계획은 올라가지 않는다
      mk('y-d', 0, [entry('스쿼트', '하체', [set(99, 10)])], { startAt: now + 1000, endAt: now + 2000, doneAt: now + 3000 }); M.addLedger(m.id, 'add', 10, '');
      a.summary = '첫 문장입니다. 둘째 문장입니다. 새로 쓴 문장입니다.'; a.entries[0].sets.push(set(20, 9)); a.next.items.push({ name: '데드리프트', part: '등', unit: 'rep', sets: 3, reps: 5, w: 60, note: '' }); a.homework += '\n새 과제';
      M.setNextPlan && (m.nextPlan = { focus: '새 계획', items: [] }); marks = 0; NG.Live.mark(m.id);
      assert.strictEqual(marks, 0, '빠질 것이 없으면 올리지 않는다'); assert.deepStrictEqual(M.livePayload(m.id), p0);
      // 철회 뒤에 횟수를 고쳐도(잘못 적었다가 바로잡아도) 나가 있는 회차는 그대로다
      M.fixCount(m.id, 30, 40, '잘못 적음'); M.fixCount(m.id, 30, 4, '바로잡음'); NG.Live.mark(m.id); assert.deepStrictEqual([marks, M.livePayload(m.id)], [0, p0]); assert.deepStrictEqual(p0.ss.map((x) => x.no), [3, 2, 1]);
      M.fixCount(m.id, 30, 14, '다시'); NG.Live.mark(m.id); assert.deepStrictEqual([marks, M.livePayload(m.id)], [0, p0]);
      // 차감을 취소한 수업은 회차가 없어지고 그 뒤에 한 수업만 하나씩 당겨진다. 다시 확인해도 늘지 않는다(나머지를 그대로 볼 수 있게 되돌려 놓는다)
      { const w0 = JSON.stringify(m.consentWas); M.unconfirm(b); let q = M.livePayload(m.id); assert.deepStrictEqual([q.ss.map((x) => x.no), q.st.done], [[2, null, 1], 2]); M.confirm(b, 'trainer'); q = M.livePayload(m.id); assert.deepStrictEqual([q.ss.map((x) => x.no), q.st.done], [[2, null, 1], 2]); m.consentWas = JSON.parse(w0); marks = 0; }
      // 이 앱을 쓰기 전에 진행한 것이 있는 회원: 철회 뒤에 진행을 더 작은 수로 고쳐도 나가 있는 회차는 따라 줄지 않는다
      { const m2 = await M.addMember({ name: '이회원' }, 30, 10); m2.rid = 'testRid0123456789abcdefh'; m2.consent = { v: 3, rec: true, media: true, at: now - 30 * DAY };
        const z = oldSession('z-a', m2.id, now - 4 * DAY, [entry('스쿼트', '하체', [set(20, 10)])], { confirm: null, no: null, tot: null }); S.sessions.push(z); M.confirm(z, 'trainer'); M.withdraw(m2); const z0 = M.livePayload(m2.id);
        M.fixCount(m2.id, 30, 3, '적게'); marks = 0; NG.Live.mark(m2.id); assert.deepStrictEqual([z0.ss[0].no, M.lessonNo(z).no, marks, M.livePayload(m2.id)], [11, 3, 0, z0]); marks = 0; cut = 1; }
      // 지운 운동·글·사진·수업은 빠진다
      a.entries.splice(1, 1); a.summary = '첫 문장입니다.'; NG.Live.mark(m.id); let p = M.livePayload(m.id);
      assert.deepStrictEqual([marks, p.ss.length, p.ss[2].ex.map((x) => x[0]), p.ss[2].sm, p.ss[2].ex[0][2]], [1, 3, ['스쿼트'], '첫 문장입니다.', p0.ss[2].ex[0][2]]);
      b.entries[0].media = b.entries[0].media.slice(1); NG.Live.mark(m.id); p = M.livePayload(m.id); assert.deepStrictEqual(p.ss[1].ex[0][7], [[K('b2'), 'p']]);
      await M.deleteSession('y-c'); p = M.livePayload(m.id); assert.deepStrictEqual([marks, p.ss.length, p.st.done, p.ss.map((x) => x.no)], [3, 2, 2, [2, 1]]);
      assert(!/벤치프레스|새로 쓴|새 과제|데드리프트|99kg|새 계획/.test(JSON.stringify(p)), JSON.stringify(p)); assert.strictEqual(p.up, p0.up);
      // 계획을 고쳐도 다시 올릴 것이 없다. 예전에 올려 둔 내용에 계획이 들어 있으면 뺀다
      { const w0 = JSON.stringify(m.consentWas), n0 = U.clone(b.next), k0 = marks, np = () => M.livePayload(m.id).ss[0].np; assert.strictEqual(np(), null);
        b.next.items = []; NG.Live.mark(m.id); assert.deepStrictEqual([np(), marks], [null, k0]);
        m.consentWas.page.ss.forEach((x) => { x.r.np = { f: '하체', it: [['스쿼트', '20kg × 12회 × 3세트', '']] }; }); NG.Live.mark(m.id); assert.deepStrictEqual([M.livePayload(m.id).ss.map((x) => x.np), marks], [[null, null], k0 + 1]);
        b.next = n0; m.consentWas = JSON.parse(w0); marks = k0; }
      // 다시 고치다가 새로 확정해도 늘지 않는다
      b.pubKeep = M.reportPayload(b); b.status = 'draft'; b.reopened = true; b.entries.push(entry('플랭크', '코어', [set(null, 40)])); const q = M.livePayload(m.id); assert.deepStrictEqual(q.ss, p.ss);
      delete b.pubKeep; delete b.reopened; b.status = 'done'; b.doneAt = Date.now() + 5; assert.deepStrictEqual(M.livePayload(m.id).ss, p.ss);
      // 이 판보다 먼저 철회해 남긴 내용이 없는 회원: 철회 전에 끝난 수업만
      delete m.consentWas.page; b.doneAt = 0; b.entries.pop(); marks = 0; NG.Live.mark(m.id); assert.strictEqual(marks, 1); assert.deepStrictEqual(M.livePayload(m.id).ss.map((x) => x.ex.map((e) => e[0])), [['스쿼트'], ['스쿼트']]);
      // 다시 동의하면 예전처럼 모두
      m.consent = { v: 3, rec: true, media: true, at: now }; assert.strictEqual(M.logShut(m), false); assert.strictEqual(M.livePayload(m.id).ss.length, 3);
      reset(); ok('동의만 철회한 회원의 주소: 지운 수업·운동·사진·글만 빠지고, 철회 뒤의 것은 아무것도 더해지지 않는다');
    } finally { NG.Live = keep; }

    // CRM 목록과 인바디 목록: 저장해 둔 것을 읽기 전에 생긴 것도 함께 남는다
    const kAll = DB.kvGet; let go; const gate = new Promise((r) => { go = r; });
    await DB.kvSet('crmOut', { s_old: { body: { event_id: 's_old:1', session_id: 's_old', used: true } } }); await DB.kvSet('crm', { url: '', key: '' });
    DB.kvGet = async (k) => { const v = await kAll.call(DB, k); await gate; return v; };
    try {
      delete require.cache[require.resolve(P + 'crm.js')]; require(P + 'crm.js'); const CRM = NG.CRM; reset();
      S.members.push({ id: 'c1', name: '김회원', crmId: 'C-1' }); const s = { id: 's_new', memberId: 'c1', status: 'done', startAt: T0, endAt: T0 + 1, no: 4, entries: [] }; S.sessions.push(s);
      CRM.lesson(s, true); go(); await CRM.load(); await new Promise((r) => setTimeout(r, 30));
      const o = await kAll.call(DB, 'crmOut'); assert.deepStrictEqual([Object.keys(o).sort(), o.s_new.body.used, o.s_new.body.lesson_no, CRM.pendingCount()], [['s_new', 's_old'], true, 4, 2]);
    } finally { DB.kvGet = kAll; delete NG.CRM; reset(); }
    ok('CRM: 저장해 둔 목록을 읽기 전에 생긴 차감도 함께 남는다');

    // CRM 의 등록 횟수에 맞추면 그 일을 기록으로 보낸다(대표가 본다). 이미 같으면 보내지 않는다
    const f0 = globalThis.fetch, c0 = NG.Cnt, logs = []; let total = 35; await DB.kvSet('crmOut', {}); await DB.kvSet('crm', { url: 'https://crm.test', key: 'k' });
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ total, used: 3, remaining: total - 3 }) }); NG.Cnt = { log: (k, m, o) => { logs.push([k, m.id, o]); }, now: (id) => { const p = M.pack(id); return { t: p.total, u: p.used }; } };
    try {
      delete require.cache[require.resolve(P + 'crm.js')]; require(P + 'crm.js'); const CRM = NG.CRM; S.ready = true; S.members.push({ id: 'c1', name: '김회원', crmId: 'C-1' }); M.addPack('c1', 30, 3);
      await CRM.pull('c1', true); await CRM.pull('c1', true); assert.deepStrictEqual([logs, M.pack('c1').total], [[['crm', 'c1', { was: { t: 30, u: 3 }, to: { t: 35, u: 3 } }]], 35]);
      delete NG.Cnt; total = 20; await CRM.pull('c1', true); assert.strictEqual(M.pack('c1').total, 20, '기록하는 파일이 없어도 맞춘다');
    } finally { globalThis.fetch = f0; if (c0) NG.Cnt = c0; else delete NG.Cnt; delete NG.CRM; await DB.kvSet('crm', { url: '', key: '' }); reset(); }
    ok('CRM: 등록 횟수를 맞추면 한 번만 기록한다');

    // 저장소 하나를 읽지 못하면 던지고, 들고 있던 자료는 하나도 바꾸지 않는다(빈 목록으로 보거나 새것과 옛것을 섞지 않는다)
    reset(); const all0 = DB.all; S.members.push({ id: 'keep', name: '김회원' }); S.ready = true;
    for (const bad of ['settings', 'members', 'sessions', 'inbody', 'ledger']) {
      const set0 = S.set; DB.all = async (s) => { if (s === bad) throw new Error('저장소가 답하지 않습니다'); return all0.call(DB, s); }; DB.kvGet = async (k) => { if (k === bad) throw new Error('저장소가 답하지 않습니다'); return kAll.call(DB, k); };
      try { await assert.rejects(M.load()); } finally { DB.all = all0; DB.kvGet = kAll; }
      assert.deepStrictEqual([S.members.map((m) => m.id), S.set === set0], [['keep'], true], bad);
    }
    reset(); ok('자료를 읽다가 하나라도 실패하면 아무것도 바꾸지 않는다');

    // 합치기는 저장됐는데 다시 읽지 못하면, 이 창의 옛 자료로 덮어쓰지 않게 앱을 다시 연다
    { const mg = DB.merge, ld = M.load, had = 'location' in globalThis, loc = globalThis.location; let n = 0;
      Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: { reload: () => { n++; } } });
      const res = { put: { members: [], sessions: [], inbody: [], ledger: [] }, del: { ledger: [] } };
      try {
        DB.merge = async () => true; M.load = async () => { throw new Error('저장소가 답하지 않습니다'); }; assert.deepStrictEqual([await M.applyMerge(res), n], [true, 1]);
        M.load = async () => { }; assert.deepStrictEqual([await M.applyMerge(res), n], [true, 1]);
        DB.merge = async () => { throw new Error('저장이 끝나지 않습니다'); }; assert.deepStrictEqual([await M.applyMerge(res), n], [false, 1]);
      } finally { DB.merge = mg; M.load = ld; if (had) globalThis.location = loc; else delete globalThis.location; } }
    ok('백업 합치기: 저장한 뒤 다시 읽지 못하면 앱을 다시 연다');
  })();

  // ---- 운동 이름을 고치면 고치기 전의 이름이 남는다(e.ren): 다시 정리해도 같은 운동인 줄 알고, 그렇게 들린 말을 배운다 ----
  {
    const mem = S.members, was = S.sessions, ai = (id, name, o) => Object.assign({ id, name, part: '하체', unit: 'rep', sets: [{ w: null, r: 10, done: true }], src: 'ai', ai: { q: name + ' 갈게요', said: name, seg: 1 } }, o);
    const les = (id, entries, o) => Object.assign({ id, memberId: 'rn', status: 'draft', startAt: T0, endAt: T0 + 3e6, entries, updatedAt: 1 }, o);
    S.members = [{ id: 'rn', name: '김회원' }]; S.sessions = [les('rn1', [ai('a', '승리의 스탭'), ai('b', '스쿼트', { src: 'manual', ai: null })]), les('rn2', [ai('c', '승리의 스탭'), ai('d', '승리의 스탭')], { status: 'done' })];
    const e = (id) => S.sessions.reduce((l, x) => l.concat(x.entries), []).filter((x) => x.id === id)[0];
    assert.strictEqual(M.renameExercise('rn', { from: '승리의 스탭', name: '승리 스텝업', scope: 'one', sid: 'rn1', eid: 'a' }), 1);
    M.renameExercise('rn', { from: '승리 스텝업', name: '빅토리 스텝업', scope: 'one', sid: 'rn1', eid: 'a' }); assert.deepStrictEqual([e('a').name, e('a').ren, S.sessions[0].aiNo], ['빅토리 스텝업', '승리의 스탭', { 승리의스탭: 2 }]);   // 두 번 고쳐도 처음 이름. 가운데 이름은 AI가 들은 이름이 아니므로 막지 않는다
    { const s = S.sessions[0]; s.aiNo[U.norm('빅토리 스텝업')] = 1; M.renameExercise('rn', { from: '빅토리 스텝업', name: '빅토리 스텝', scope: 'one', sid: 'rn1', eid: 'a' }); assert.strictEqual(s.aiNo[U.norm('빅토리 스텝업')], 1); s.aiNo = { 승리의스탭: 2 }; e('a').name = '빅토리 스텝업'; }   // 아님이라고 한 이름(1)은 이름을 고쳐도 약해지지 않는다
    ['레버 파인드 스쿼트', { g: '레버 파인드 스쿼트' }, 1].forEach((v) => {   // 들은 말과 함께 뺀 것도 그대로 남는다. 처음 고칠 때도 같다
      const keep = S.sessions; S.sessions = [les('rn9', [ai('z', '레그 프레스')], { aiNo: { 레그프레스: v } })]; M.renameExercise('rn', { from: '레그 프레스', name: '핵 스쿼트', scope: 'one', sid: 'rn9', eid: 'z' });
      assert.deepStrictEqual([S.sessions[0].entries[0].ren, S.sessions[0].aiNo], ['레그 프레스', { 레그프레스: v }]); S.sessions = keep;
    });
    M.renameExercise('rn', { from: '스쿼트', name: '박스 스쿼트', scope: 'one', sid: 'rn1', eid: 'b' }); assert.deepStrictEqual([e('b').name, e('b').ren], ['박스 스쿼트', undefined]);   // 손으로 적은 이름은 잘못 들린 말이 아니다
    M.renameExercise('rn', { from: '승리의 스탭', name: '빅토리 스텝업', scope: 'one', sid: 'rn2', eid: 'c' }); assert.deepStrictEqual([e('c').ren, e('d').name, e('d').ren], ['승리의 스탭', '승리의 스탭', undefined]);   // 같은 이름의 다른 줄은 그대로
    M.renameExercise('rn', { from: '승리의 스탭', name: '승리의  스탭', scope: 'all' }); assert.strictEqual(e('d').ren, undefined);   // 띄어쓰기만 고친 것
    assert.strictEqual(M.renameExercise('rn', { from: '승리의 스탭', name: '빅토리 스텝업', scope: 'all' }), 1); assert.strictEqual(U.norm(e('d').ren), '승리의스탭');
    // AI가 짐작한 이름(ai.guess)을 고치면 더는 짐작이 아니다. 같은 이름의 운동이 이미 있어 합칠 때도 같다
    S.sessions = [les('rn3', [ai('g', '메디신볼 와이드 스쿼트', { need: true, ai: { q: '레버 파인드 스쿼트 갈게요', said: '레버 파인드 스쿼트', seg: 1, guess: 1 } }), ai('h', '런지')])];
    M.renameExercise('rn', { from: '메디신볼 와이드 스쿼트', name: '메디신볼 스모 스쿼트', scope: 'one', sid: 'rn3', eid: 'g' }); assert.deepStrictEqual([e('g').name, e('g').ren, e('g').ai.guess, e('g').ai.said, e('g').need], ['메디신볼 스모 스쿼트', '메디신볼 와이드 스쿼트', undefined, '레버 파인드 스쿼트', true]);
    S.members = mem; S.sessions = was; ok('운동 이름 고치기: AI가 적은 첫 이름을 남긴다');
  }
  // ---- 받아쓴 글과 일지를 확인 기록으로 올려도 되는 수업 ----
  {
    const cs = (v, o) => ({ id: 'x', name: '김회원', consent: Object.assign({ v, rec: true, at: 1000 }, o) }), les = (startAt) => ({ startAt });
    assert.deepStrictEqual([[cs(6), 1000], [cs(6), 999], [cs(5), 5000], [cs(6, { rec: false }), 5000], [{ id: 'x', name: '김회원' }, 5000], [cs(7), 5000]].map(([m, at]) => !!M.lookOk(m, les(at))), [true, false, false, false, false, true]);
    assert.deepStrictEqual([cs(4), cs(5), cs(6), cs(5, { rec: false }), { id: 'x' }].map((m) => !!M.lookAsk(m)), [false, true, false, false, false]);   // 4판 회원에게는 받아쓰기 업체까지 함께 묻는 창이 따로 있다
    ok('일지 확인: 그 내용이 적힌 문구로 서명한 뒤의 수업만, 다시 서명을 권하는 것은 5판 회원에게만');
  }

  // ---- 밖으로 나가는 글에서 이름 가리기 ----
  {
    const h = (name, l, all) => l.map((x) => M.hideName(name, x, '', all));
    // 이름 칸에 무엇을 더 적어 두었어도 그 사람의 이름을 찾는다. 성을 띄어 적거나, 이름만 적어 두었거나, 부르는 말이 달라도 가린다
    ['오나래', '오나래 회원님', '오 나래', '★오나래(오전반)', '오나래 010-0000-0000', '나래님'].forEach((name) => assert.deepStrictEqual(
      h(name, ['오나래 회원님 오셨어요', '나래님 스쿼트 갈게요', '나래 언니', '나래야 천천히', '나래한테 물어봐', '나래 쌤']), ['회원 회원님 오셨어요', '회원님 스쿼트 갈게요', '회원 언니', '회원야 천천히', '회원한테 물어봐', '회원 쌤'], name));
    assert.deepStrictEqual(h('오나래/정다솜', ['오나래 정다솜', '다솜님, 나래님']), ['회원 회원', '회원님, 회원님']);
    assert.deepStrictEqual(h('Emma Stone', ['emma stone 회원님', 'Emma, 하나 더', 'stones']), ['회원 회원님', '회원, 하나 더', 'stones']);
    // AI에 보내는 글에서는 다른 말의 일부일 수 있는 자리를 건드리지 않고, 저장 서버에 두는 글(all)에서는 이름으로 시작하는 낱말을 모두 바꾼다
    assert.deepStrictEqual([h('오나래', ['나래가 했어요', '날개나래']), h('오나래', ['나래가 했어요', '날개나래'], true)], [['나래가 했어요', '날개나래'], ['회원가 했어요', '날개나래']]);
    // 수업에서 흔히 하는 말이기도 한 이름: 사람을 부른 것만 가린다
    assert.deepStrictEqual(h('정하나', ['하나 둘 셋. 하나 더요', '하나님 오셨어요', '정하나 회원님'], true), ['하나 둘 셋. 하나 더요', '회원님 오셨어요', '회원 회원님']);
    assert.deepStrictEqual(h('이대로', ['이대로 유지하세요', '이대로 님 좋아요', '대로 가면'], true), ['이대로 유지하세요', '회원 님 좋아요', '대로 가면']);
    assert.deepStrictEqual(h('고정하', ['무릎 고정하고 버티세요', '고정하 회원님', '정하님'], true), ['무릎 고정하고 버티세요', '회원 회원님', '회원님']);
    assert.deepStrictEqual(h('한구름', ['하늘의 구름은 높다', '구름이 예쁘네', '구름이는 스쿼트', '구름아 천천히', '한구름이 왔어요']), ['하늘의 구름은 높다', '구름이 예쁘네', '회원는 스쿼트', '회원아 천천히', '회원이 왔어요']);
    assert.deepStrictEqual([h('정하나', ['하나야 천천히', '하나한테 줘']), h('정하나', ['하나야 천천히', '하나한테 줘'], true)], [['하나야 천천히', '하나한테 줘'], ['회원야 천천히', '회원한테 줘']]);   // "이제 하나야"일 수도 있다
    assert.deepStrictEqual(h('김로우', ['시티드 로우 열 개', '로우 님 오셨어요', '김로우 회원님'], true), ['시티드 로우 열 개', '회원 님 오셨어요', '회원 회원님']);   // 운동 이름에 쓰는 말이기도 하다
    assert.deepStrictEqual(M.hideName('오나래', { a: ['나래님', 3, null], b: { c: '오나래입니다' } }), { a: ['회원님', 3, null], b: { c: '회원입니다' } });
    // 이름 칸의 메모("왼쪽 무릎", "통증")는 이름이 아니다: 글에서 지우지 않는다. 이름인지 모르는 말은 부르는 말이 붙은 것만 가린다
    const say = '왼쪽 무릎 통증 있으세요? 유산소 이십 분, squat 열 개'; ['오나래 (왼쪽 무릎)', '오나래(통증)', '오나래 유산소', '오나래 squat', '오나래 필라'].forEach((name) => assert.deepStrictEqual(h(name, [say, '필라 가시죠'], true), [say, '필라 가시죠'], name));
    assert.deepStrictEqual(h('오나래 뽀로로', ['로로랑 같이 했어요', '뽀로로님']), ['로로랑 같이 했어요', '회원님']);
    assert.deepStrictEqual([h('오나래 뽀미', ['뽀미님, 나래님', '뽀미 하네']), h('나래/다솜', ['다솜님 다솜 씨 다솜이는', '다솜 하네'])], [['회원님, 회원님', '뽀미 하네'], ['회원님 회원 씨 회원이는', '회원 하네']]); assert.deepStrictEqual(h('박상권/정다솜', ['상권이 좋네요', '상권님, 박상권님', '다솜이가']), ['회원이 좋네요', '회원님, 회원님', '회원이가']);
    ['오나래 (이두근)', '오나래 유연성', '오나래 (고중량)', '오나래/주삼회'].forEach((name) => assert.deepStrictEqual(h(name, ['이두근 스트레칭, 유연성 운동, 고중량 스쿼트, 주삼회 오세요', '나래님'], true), ['이두근 스트레칭, 유연성 운동, 고중량 스쿼트, 주삼회 오세요', '회원님'], name)); assert.deepStrictEqual(h('나래 (남천동)', ['나래가 오늘 잘하네. 나래 좋아'], true), ['회원가 오늘 잘하네. 회원 좋아']);
    ['오나래화목', '오나래맘', '오나래남', '오나래재활', '여 오나래', '오나래정다솜'].forEach((name) => assert.deepStrictEqual(h(name, ['오나래 회원님', '나래님'], true), ['회원 회원님', '회원님'], name)); assert.deepStrictEqual(h('오나래', ['\uC624\uB098\u1105\u1162 회원님']), ['회원 회원님'], '낱자로 풀어 적힌 글자');
    // 이름을 알 수 없는 칸은 그대로 둔다
    assert.deepStrictEqual([M.hideName('', '나래님'), M.hideName('회원', '회원님 안녕하세요')], ['나래님', '회원님 안녕하세요']);
    // 다른 회원과 선생님의 이름까지: 저장 서버에 두는 글
    const mem = S.members, tr = S.set.trainer; S.members = [{ id: 'a', name: '오나래' }, { id: 'b', name: '정다솜 어머님' }, { id: 'c', name: '한구름' }, { id: 'd', name: '샘플솔잎', sample: 1 }]; S.set.trainer = '박트레이너';
    assert.deepStrictEqual(M.hideAll(S.members[0], { t: '나래님, 어제 다솜님이랑 박트레이너 선생님이 그러셨어요', u: ['구름이는 안 왔어요', '샘플솔잎'] }), { t: '회원님, 어제 다른 회원님이랑 선생님 선생님이 그러셨어요', u: ['다른 회원는 안 왔어요', '샘플솔잎'] });
    // 이 폰이 모르는 사람이거나 이름을 잘못 받아쓴 것: 부르는 말이 붙었으면 뺀다. 이름이 아닌 부름말과 보통 말은 그대로다
    assert.deepStrictEqual(M.hideAll(S.members[0], ['나레님 스쿼트 갈게요', '오나레 회원님', '오나레회원님', '문가온 씨도', '문가온쌤이', '정하나님', '의사선생님이', '박선생님, 선생님', '어머님 모시고 오세요', '손님이 많네요', '여기서 회원님 앉으세요', '지금은 회원님 차례', '오늘 회원님 컨디션', '하나님', '아저씨', '날씨 좋네요', '우리형님 오셨어요', '오늘손님 많네요']),
      ['회원님 스쿼트 갈게요', '회원 회원님', '회원님', '회원 씨도', '회원쌤이', '회원님', '회원선생님이', '박선생님, 선생님', '어머님 모시고 오세요', '손님이 많네요', '여기서 회원님 앉으세요', '지금은 회원님 차례', '오늘 회원님 컨디션', '하나님', '아저씨', '날씨 좋네요', '우리형님 오셨어요', '오늘손님 많네요']);
    // 성 없이 이름만 부른 것, 끝 글자가 조사처럼 보이는 이름도
    assert.deepStrictEqual(M.hideAll(S.members[0], ['지우 회원님', '민서 쌤이', '예은 님', '하늘 씨는', '문가은 회원님', '이도한 쌤', '뽀미쌤 저기요', '지우 언니가', '지은이 엄마가', '도윤 선생님']), ['회원 회원님', '회원 쌤이', '회원 님', '회원 씨는', '회원 회원님', '회원 쌤', '회원쌤 저기요', '회원 언니가', '회원 엄마가', '회원 선생님']);
    { const same = ['이제 회원님 시작할게요', '근데 쌤 저요', '아니 쌤 이거요', '우리 언니가요', '오신 회원님들', '기존 회원 분들', '여성 회원님', '헬스쌤이', '의사 선생님이', '친구 어머님이', '마음씨가 고와요', '아가씨 같아요', '스쿼트 회원님 열 개', '하나 둘 셋 회원님', '고정해요 회원님']; assert.deepStrictEqual(M.hideAll(S.members[0], same), same); }
    S.members = mem; S.set.trainer = tr;
    // 이름을 가린 글에서 옮겨 적은 근거 문장을 원래 문장으로 되돌린다: 검토 화면에서 그 말을 찾을 수 있게
    const src = { segs: [{ i: 1, t: '나래님 스쿼트 열두 개 갈게요. 오 나래 회원님 무릎 조심하세요. 오나래 회원님 다음은 런지요.' }], recap: '', memos: [] }, back = (q) => M.realQuote('오나래 회원님', q, src);
    assert.deepStrictEqual([back('회원님 스쿼트 열두 개 갈게요'), back('회원 회원님 다음은 런지요'), back('회원님 플랭크 할게요')], ['나래님 스쿼트 열두 개 갈게요', '오나래 회원님 다음은 런지요', '회원님 플랭크 할게요']);
    // 가린 자리가 여럿이거나, 글에 정말 "회원"이라고 한 말이 섞였거나, 두 구간에 걸쳤거나, 메모에 있거나, 말한 사람 표시가 끼어 있어도 되돌린다
    const s2 = { segs: [{ i: 1, t: 'A: 나래님 어깨 내리시고 다솜님 팔 드세요. 회원님 좋아요. 다음은 나래' }, { i: 2, t: '님 플랭크 삼십 초. B: 네' }, { i: 4, t: '회원님 런지' }], recap: '오늘 나래님은 스쿼트를 했어요', memos: ['오 나래 허리 조심'] }, b2 = (q) => M.realQuote('오나래/정다솜', q, s2);
    assert.deepStrictEqual(['회원님 어깨 내리시고 회원님 팔 드세요. 회원님 좋아요', 'A: 회원님 어깨 내리시고', '회원님 좋아요. 다음은', '삼십 초. B: 네. 회원님 런지', '오늘 회원님은 스쿼트를', '회원 허리 조심', '님 플랭크 삼십 초', '없는 말 회원님 갑니다', '회원', ''].map(b2),
      ['나래님 어깨 내리시고 다솜님 팔 드세요. 회원님 좋아요', 'A: 나래님 어깨 내리시고', '회원님 좋아요. 다음은', '삼십 초. B: 네. 회원님 런지', '오늘 나래님은 스쿼트를', '오 나래 허리 조심', '님 플랭크 삼십 초', '없는 말 회원님 갑니다', '회원', '']);
    assert.strictEqual(b2('회원님 팔 드세요. 회원님 좋아요. 다음은 나래님 플랭크 삼십 초'), '다솜님 팔 드세요. 회원님 좋아요. 다음은 나래님 플랭크 삼십 초', '이어진 두 구간에 걸친 문장');
    { let n = 0; const seen = { get segs() { n++; return s2.segs; }, recap: '', memos: [] }; for (let i = 0; i < 9; i++) M.realQuote('오나래/정다솜', '회원님 어깨 내리시고', seen); assert.strictEqual(n, 1, '글은 한 번만 가린다'); }
    // 긴 수업(3만 자)에 회원을 여러 번 부른 문장이 스무 개 있어도 화면이 멈추지 않는다
    { const seg = '나래님 다리 드시고 왼쪽 무릎 굽히세요. 다솜님 어깨 내리시고 숨 쉬세요. 하나 둘 셋 넷 다섯. ', big = { segs: Array.from({ length: 30 }, (_, i) => ({ i: i + 1, t: seg.repeat(20) + i })), recap: '', memos: [] }, a = Date.now();
      for (let i = 0; i < 20; i++) assert.strictEqual(M.realQuote('오나래/정다솜', '회원님 다리 드시고 회원님 팔 내리시고 회원님 숨 쉬고 회원 ' + i, big).indexOf('회원님'), 0); assert.strictEqual(M.realQuote('오나래/정다솜', '회원님 어깨 내리시고 숨', big), '다솜님 어깨 내리시고 숨'); const ms = Date.now() - a; assert.ok(ms < 1000, ms + 'ms'); }
    ok('이름 가리기: 여러 가지로 적은 이름과 부르는 말, 흔한 말이기도 한 이름, 다른 회원과 선생님');
  }
  // ---- 달리 적은 같은 운동의 지난 기록 ----
  {
    const D1 = DAY, mem = S.members, was = S.sessions, les = (id, day, name, w) => ({ id, memberId: 'nk', status: 'done', startAt: T0 + day * D1, endAt: T0 + day * D1 + 3e6, updatedAt: 1, entries: [{ id: 'e' + id, name, part: '하체', unit: 'rep', src: 'manual', sets: [{ w, r: 10, done: true }] }] });
    S.members = [{ id: 'nk', name: '김회원' }]; S.sessions = [les('k1', 1, '브릿지', 10), les('k2', 2, '글루트 브릿지', 15), les('k3', 3, '와이드 스쿼트', 20)];
    assert.strictEqual((M.prevRecord('nk', '힙 브릿지', 'k3') || {}).at, T0 + 2 * D1);   // 부르는 말이 달라도 같은 운동
    assert.deepStrictEqual([L.exHistory(S.sessions, '글루트 브릿지').map((r) => [r.sid, r.v, r.pr]), L.prOf(S.sessions, S.sessions[1], S.sessions[1].entries[0]).prev], [[['k1', 10, false], ['k2', 15, true]], 10]);
    assert.deepStrictEqual(L.memberExercises(S.sessions).map((x) => [x.name, x.n]), [['와이드 스쿼트', 1], ['글루트 브릿지', 2]]);   // 마지막에 쓴 이름으로 한 줄
    S.members = mem; S.sessions = was; ok('달리 적은 같은 운동(브릿지 · 글루트 브릿지)의 지난 기록과 최고 기록을 잇는다');
  }

  console.log('\n' + n + '개 통과' + (stubbed.length ? ' (logic.js 에 아직 없어 이 파일 안에서 계약대로 채운 것: ' + stubbed.join(', ') + ')' : '')); process.exit(process.exitCode || 0);
})().catch(function (e) { console.error('실패', e); process.exit(1); });
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
