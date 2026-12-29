/* PT 수업일지 — 회원이 보는 화면(report.js · log.js) 검사
   실행: node tests/pt/report.test.js   (실패하면 exit 1)
   견본 화면 만들기: REPORT_SAMPLES=<폴더> node tests/pt/report.test.js  → lesson.html · log.html · old-lesson.html · empty-lesson.html
   이름과 내용은 모두 지어낸 것이다. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const PT = path.join(__dirname, '../../pt/');

// 화면 없이 불러온다(report.html 의 순서: util → icons → report, log.html 은 뒤에 log)
globalThis.APP_CONFIG = { R2_WORKER_URL: 'https://storage.test' };
['util', 'icons', 'report', 'log'].forEach((f) => require(PT + 'js/' + f + '.js'));
const { U, RP, LOG } = globalThis.NG;

let passed = 0;
const pending = [];
function test(name, fn) {
  pending.push(async () => {
    try { await fn(); passed++; console.log('통과  ' + name); }
    catch (e) { console.error('실패  ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; }
  });
}

// ---------- 지어낸 내용 ----------
const DAY = 86400000;
const T0 = new Date(2026, 11, 21, 19, 0).getTime();         // 2026-12-21(월) 19:00
const HOSTILE = '<img src=x onerror=alert(1)>"\'><script>alert(2)</script>&';
const MEDIA_OK = 'ptm/abcdefgh12345678/s1/photo-1.jpg';

// 오늘(1.7.3)의 M.reportPayload 가 만드는 모양: v:1, 줄은 7칸 또는 8칸, hl·fb·prev 없음
function oldLesson() {
  return {
    t: 's', v: 1, br: '시범점', tr: '박트레이너', n: '김회원', d: T0 - 7 * DAY, e: T0 - 7 * DAY + 50 * 60000, no: 37, tot: 60,
    ex: [
      ['스쿼트', '하체', '37.5kg × 12회 × 3세트', '무릎 방향 확인', '35kg', 1350, 1],
      ['시티드 로우', '등', '25kg × 15회 × 3세트', '', '', 1125, 1, [[MEDIA_OK, 'p']]],
      ['플랭크', '코어', '30초 × 3세트', '', '', 0, 0]
    ],
    vo: 2475, imp: 0,
    cp: ['스쿼트는 앉는 속도를 천천히 가져갑니다.', '로우는 어깨를 내린 채로 당깁니다.'],
    cd: '컨디션 보통. 전날 잠이 부족했다고 함.', hw: ['폼롤러 등 풀기 5분'], sm: '하체와 등 위주로 진행했습니다.',
    np: { f: '하체 근력', it: [['스쿼트', '40kg × 12회 × 3세트', '2.5kg 올려 보기'], ['레그 컬', '20kg × 15회 × 3세트', '']] }
  };
}
// 2.0.0 의 M.reportPayload: v:2, hl, 줄의 9번째(피드백)·10번째(지난번) 칸, 세트 글자가 빈 줄
function fullLesson() {
  return {
    t: 's', v: 2, br: '시범점', tr: '박트레이너', n: '김회원', d: T0, e: T0 + 50 * 60000, no: 38, tot: 60, imp: 0, vo: 2837,
    sm: '오늘은 하체와 등 위주로 진행했습니다. 스쿼트는 지난주보다 2.5kg 올렸는데도 앉는 깊이가 세 세트 내내 일정했습니다. 풀업은 밴드 없이 3회까지 스스로 올라왔습니다.\n루마니안 데드리프트는 무게를 재지 않고 힙힌지 동작만 익혔습니다. 마지막에 허리가 살짝 말리는 모습이 있어 다음 수업은 힙힌지 연습으로 시작하겠습니다.',
    hl: ['스쿼트 깊이가 세 세트 내내 일정했습니다.', '풀업을 밴드 없이 3회 해냈습니다.', '쉬는 시간에 호흡을 스스로 정리했습니다.'],
    ex: [
      ['스쿼트', '하체', '40kg × 12회 × 3세트', '세트 사이에 90초씩 쉼', '37.5kg', 1440, 1, 0,
        ['앉을 때 엉덩이가 뒤로 잘 빠지고 깊이가 일정했습니다.', '올라올 때 무릎이 안쪽으로 모이지 않게 신경 써 주세요.', ['발바닥 전체로 바닥 밀기', '가슴을 연 채로 앉기', '무릎은 둘째 발가락 방향으로']],
        ['37.5kg × 12회 × 3세트', T0 - 7 * DAY]],
      ['풀업', '등', '3회 × 3세트', '', '2회', 0, 0, 0,
        ['턱이 바 위까지 올라왔습니다.', '내려올 때 팔을 끝까지 펴 주세요.', ['어깨를 먼저 내리고 당기기']],
        ['밴드 풀업 6회 × 3세트', T0 - 7 * DAY]],
      ['루마니안 데드리프트', '하체', '', '', '', 0, null, 0,
        ['', '허리가 말리기 전에 멈추고 다시 세팅합니다.', ['엉덩이를 뒤로 보내기', '바는 다리에 붙여서 내리기']],
        ['30kg × 10회 × 3세트', T0 - 14 * DAY]],
      ['시티드 로우', '등', '25kg × 15회 × 3세트', '', '', 1125, 1, [[MEDIA_OK, 'p']], 0, ['25kg × 15회 × 3세트', T0 - 7 * DAY]],
      ['덤벨 숄더 프레스', '어깨', '8kg × 12회, 8kg × 12회, 8kg × 10회', '왼쪽 어깨가 먼저 올라감', '', 272, 1],
      ['플랭크', '코어', '40초 × 3세트', '', '30초', 0, 0, 0, ['40초 동안 엉덩이가 처지지 않았습니다.', '', []], ['30초 × 3세트', T0 - 7 * DAY]]
    ],
    cp: ['스쿼트는 앉는 속도를 천천히, 올라올 때는 한 번에 밀어 올립니다.', '당기는 운동은 어깨를 내리고 시작합니다.', '세트 사이에는 코로 들이쉬고 입으로 길게 내쉽니다.'],
    cd: '컨디션 좋음. 어제 7시간 잤고 식사도 하고 왔다고 함.',
    hw: ['고관절 스트레칭 좌우 1분씩, 매일', '벽 스쿼트 15회 × 2세트, 주 3회'],
    np: { f: '힙힌지와 등 당기기', it: [['루마니안 데드리프트', '30kg × 10회 × 3세트', '허리 중립부터 확인'], ['풀업', '4회 × 3세트', '오늘보다 1회 더'], ['스쿼트', '40kg × 12회 × 3세트', '무릎 방향 유지'], ['플랭크', '45초 × 3세트', '']] }
  };
}
// 수업 확인과 시간만 남은 수업(일부러 내용 없이 확정)
function emptyLesson() { return { t: 's', v: 2, br: '시범점', tr: '박트레이너', n: '김회원', d: T0 - 3 * DAY, e: T0 - 3 * DAY + 48 * 60000, no: 36, tot: 60, imp: 0, emp: 1, vo: 0, ex: [], cp: [], cd: '', hw: [], sm: '', hl: [], np: null }; }
function importedLesson() { return { t: 's', v: 1, br: '시범점', tr: '박트레이너', n: '김회원', d: T0 - 40 * DAY, e: null, no: null, tot: null, imp: 1, vo: 900, ex: [['레그 프레스', '하체', '60kg × 15회 × 1세트', '', '', 900, 1]], cp: [], cd: '', hw: [], sm: '', np: null }; }
function inLog(p) { p = JSON.parse(JSON.stringify(p)); delete p.t; delete p.v; delete p.br; delete p.tr; delete p.n; return p; }
function stats() {
  return {
    done: 38, tot: 60, m4: 9, since: new Date(2026, 5, 8, 10, 0).getTime(),
    parts: [['하체', 34], ['등', 28], ['어깨', 12], ['코어', 9], ['가슴', 6]],
    lifts: [
      ['스쿼트', 'kg', '20kg × 12회', '40kg × 12회', 21, [20, 25, 30, 30, 32.5, 35, 37.5, 40]],
      ['시티드 로우', 'kg', '15kg × 15회', '25kg × 15회', 14, [15, 17.5, 20, 20, 22.5, 25]],
      ['풀업', '회', '1회', '3회', 6, [1, 1, 2, 3]],
      ['플랭크', '초', '20초', '40초', 9, [20, 30, 30, 40]],
      ['덤벨 숄더 프레스', 'kg', '8kg', '8kg', 1, [8]]
    ]
  };
}
function memberLog() {
  return { t: 'm', v: 2, n: '김회원', br: '시범점', tr: '박트레이너', up: T0 + 55 * 60000, ss: [inLog(fullLesson()), inLog(emptyLesson()), inLog(oldLesson()), inLog(importedLesson())], st: stats() };
}
// 오늘(1.7.3)의 M.livePayload 모양: st 없음, 수업은 모두 옛 모양
function oldMemberLog() { return { t: 'm', v: 1, n: '김회원', br: '시범점', tr: '박트레이너', up: T0 - 7 * DAY + 3600000, ss: [inLog(oldLesson()), inLog(importedLesson())] }; }

// ---------- 살피는 도구 ----------
function titles(h) { const out = []; h.replace(/<h2>([^<]*)<\/h2>/g, (m, t) => { out.push(t); return m; }); return out; }
function text(h) { return h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function assertClean(h, what) {
  assert.strictEqual(typeof h, 'string', what + ': 글자가 아님');
  const m = /undefined|NaN|\[object Object\]|\bnull\b|Infinity/.exec(h);
  assert.ok(!m, what + ': 화면에 "' + (m && m[0]) + '" 가 보임 … ' + (m ? h.slice(Math.max(0, m.index - 80), m.index + 40) : ''));
}
const TAGS = new Set(['section', 'div', 'p', 'h1', 'h2', 'h3', 'span', 'b', 'i', 'u', 'em', 'small', 'ul', 'ol', 'li', 'svg', 'path', 'circle', 'rect', 'ellipse', 'polyline', 'details', 'summary', 'button', 'a', 'img', 'video', 'table', 'thead', 'tbody', 'tr', 'th', 'td']);
// 만들어진 HTML 에 허락한 태그·속성만 있는지. 내용에서 온 글자는 모두 &lt; 처럼 바뀌어 있어야 한다
function assertSafe(h, what) {
  let rest = h.replace(/<\/?([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z][A-Za-z0-9-]*(?:="[^"<>]*")?)*)\s*\/?>/g, (m, tag, attrs) => {
    assert.ok(TAGS.has(tag), what + ': 허락하지 않은 태그 <' + tag + '>');
    attrs.replace(/\s+([A-Za-z][A-Za-z0-9-]*)(?:="([^"<>]*)")?/g, (mm, k, v) => {
      assert.ok(!/^on/i.test(k), what + ': 이벤트 속성 ' + k);
      if (k === 'href' || k === 'src') assert.ok(/^https:\/\/storage\.test\/ptm\//.test(v), what + ': 내용에서 온 주소 ' + v);
      if (k === 'style') assert.ok(/^(width:\d{1,3}%|margin:0 0 6px)$/.test(v), what + ': style ' + v);
      return mm;
    });
    return '';
  });
  assert.ok(rest.indexOf('<') < 0 && rest.indexOf('>') < 0, what + ': 풀리지 않은 꺾쇠가 남음 … ' + rest.slice(Math.max(0, rest.search(/[<>]/) - 60), rest.search(/[<>]/) + 60));
  assert.ok(!/javascript:/i.test(h.replace(/&[a-z#0-9]+;/g, ' ')) || what.indexOf('hostile') >= 0, what + ': javascript: 주소');
}
function order(h, parts, what) {
  let at = -1;
  parts.forEach((p) => { const i = h.indexOf(p, at + 1); assert.ok(i > at, (what || '') + ' 순서: "' + p + '" 가 제자리에 없음'); at = i; });
}
function exItems(h) { const m = /<ul class="ex">([\s\S]*?)<\/ul>/.exec(h); return m ? m[1].split('</li>').filter(Boolean) : []; }
// 모든 글자 칸을 나쁜 글자로 바꾼다(t 와 사진 키만 그대로)
function poison(v, key) {
  if (typeof v === 'string') return key === 't' || v === MEDIA_OK || v === 'p' || v === 'v' ? v : HOSTILE + v;
  if (Array.isArray(v)) return v.map((x) => poison(x));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = poison(v[k], k); }); return o; }
  return v;
}

// ---------- 1. 옛 링크 ----------
test('1. 옛 v1 내용(7~8칸 줄, hl·fb·prev 없음)이 예전과 같은 구역으로 그려진다', () => {
  const h = RP.sessionHtml(oldLesson());
  assertClean(h, 'old'); assertSafe(h, 'old');
  assert.deepStrictEqual(titles(h), ['오늘 수업 요약', '오늘 한 운동', '코칭 포인트', '회원 상태', '숙제', '다음 수업 계획']);
  ['PT 수업 리포트', '김회원 회원님', '2026.12.14(월) 19:00–19:50', '37', '/ 60회', '50', '수업 시간', '오늘 한 운동',
    '하체와 등 위주로 진행했습니다.', '스쿼트', '37.5kg × 12회 × 3세트', '볼륨 1,350kg', '무릎 방향 확인', '최고 기록 · 이전 35kg',
    '시티드 로우', '25kg × 15회 × 3세트', '플랭크', '30초 × 3세트', '총 볼륨(참고용) 2,475kg', '회색 꼬리표는 쓰는 기구입니다',
    '스쿼트는 앉는 속도를 천천히 가져갑니다.', '컨디션 보통. 전날 잠이 부족했다고 함.', '폼롤러 등 풀기 5분', '초점: 하체 근력', '2.5kg 올려 보기', '레그 컬'
  ].forEach((s) => assert.ok(text(h).indexOf(s) >= 0, '옛 내용이 빠짐: ' + s));
  assert.strictEqual(exItems(h).length, 3);
  assert.ok(h.indexOf('<img src="https://storage.test/' + MEDIA_OK + '"') > 0, '8번째 칸의 사진');
  ['잘한 점', 'class="fb"', 'class="ex-p"', '지난번', '자세 포인트', '수업 기록', 'card quiet'].forEach((s) => assert.ok(h.indexOf(s) < 0, '옛 내용에 새 구역이 생김: ' + s));
  // 운동일지 안에서 쓰는 모양(noHero)
  const n = RP.sessionHtml(inLog(oldLesson()), { noHero: true });
  assertClean(n, 'old noHero'); assert.ok(n.indexOf('class="hero"') < 0 && n.indexOf('회원님') < 0);
  assert.deepStrictEqual(titles(n), titles(h));
});

test('1-1. 옛 기간 리포트(t:p)도 그대로 열린다', () => {
  const p = { t: 'p', v: 1, br: '시범점', tr: '박트레이너', n: '김회원', from: T0 - 28 * DAY, to: T0, wk: 4, cnt: 9, min: 450, vol: 21500, parts: [['하체', 34], ['등', 28]], ex: [['스쿼트', 30, 40, 5, 'kg'], ['플랭크', null, null, 3, 'sec']], ib: { a: { d: '2026-11-20', w: 70, s: 30, f: 22, sc: 74 }, b: { d: '2026-12-18', w: 69, s: 30.5, f: 20.5, sc: 76 } }, txt: '4주 동안 꾸준히 나오셨습니다.' };
  const h = RP.periodHtml(p);
  assertClean(h, 'period'); assertSafe(h, 'period');
  assert.deepStrictEqual(titles(h), ['트레이너 총평', '부위별 세트 수', '주요 운동 무게 변화', '인바디 변화']);
  ['최근 4주 운동 리포트', '21,500', '+10kg', '-1.5%', '+2점'].forEach((s) => assert.ok(text(h).indexOf(s) >= 0, s));
});

// ---------- 2. 새 내용 ----------
test('2. v2 내용은 새 구역을 모두, 정해진 순서로 그린다', () => {
  const h = RP.sessionHtml(fullLesson());
  assertClean(h, 'full'); assertSafe(h, 'full');
  assert.deepStrictEqual(titles(h), ['오늘 수업 요약', '오늘 잘한 점', '오늘 한 운동', '코칭 포인트', '회원 상태', '숙제', '다음 수업 계획']);
  order(h, ['class="hero"', 'class="tiles', '오늘 수업 요약', '오늘 잘한 점', '<ul class="ex">', '코칭 포인트', '회원 상태', '숙제', '다음 수업 계획'], 'full');
  // 진행 회차를 크게: 38 + 회차, 옆에 작게 / 60회, 이름표는 "진행 회차"
  assert.ok(h.indexOf('<div class="stat no"><span>진행 회차</span><b>38<em>회차</em><small>/ 60회</small></b>') > 0, '진행 회차 칸');
  assert.ok(/class="tiles n3 big"/.test(h));
  assert.ok(h.indexOf('<span class="bar"><i style="width:63%"></i></span>') > 0, '진행 막대');
  order(h, ['진행 회차', '수업 시간', '<b>50<small>분</small></b>', '오늘 한 운동', '<b>6<small>개</small></b>'], 'tiles');
  // 오늘 잘한 점
  assert.ok(h.indexOf('<ul class="list good"><li>스쿼트 깊이가 세 세트 내내 일정했습니다.</li>') > 0);
  // 종목 블록
  const li = exItems(h);
  assert.strictEqual(li.length, 6);
  const sq = li[0];
  order(sq, ['class="ex-h"', '스쿼트', '<span class="tag">하체</span>', '최고 기록 · 이전 37.5kg', '<span class="ex-s">40kg × 12회 × 3세트', '볼륨 1,440kg',
    '<span class="ex-p">지난번(12월 14일) 37.5kg × 12회 × 3세트</span>', '<span class="fb-l">잘된 점</span>', '앉을 때 엉덩이가 뒤로 잘 빠지고', '<span class="fb-l">다음에 신경 쓸 점</span>', '무릎이 안쪽으로 모이지 않게',
    '<span class="fb-l">자세 포인트</span>', '<span class="cue">발바닥 전체로 바닥 밀기</span>', '<span class="cue">무릎은 둘째 발가락 방향으로</span>', '<span class="ex-m">세트 사이에 90초씩 쉼</span>'], '스쿼트');
  assert.ok(li[1].indexOf('지난번(12월 14일) 밴드 풀업 6회 × 3세트') > 0);
  // 지난번이 오늘과 같으면 보여 주지 않는다
  assert.ok(li[3].indexOf('시티드 로우') > 0 && li[3].indexOf('지난번') < 0 && li[3].indexOf('class="fb"') < 0);
  assert.ok(li[3].indexOf('<img src="https://storage.test/' + MEDIA_OK + '"') > 0);
  // 피드백이 일부만 있을 때: 있는 줄만
  assert.ok(li[5].indexOf('잘된 점') > 0 && li[5].indexOf('다음에 신경 쓸 점') < 0 && li[5].indexOf('자세 포인트') < 0);
  // 7칸짜리 줄(피드백·지난번 없음)도 섞여 있다
  assert.ok(li[4].indexOf('덤벨 숄더 프레스') > 0 && li[4].indexOf('class="fb"') < 0 && li[4].indexOf('왼쪽 어깨가 먼저 올라감') > 0);
  assert.ok(text(h).indexOf('총 볼륨(참고용) 2,837kg') > 0 && h.indexOf('<p class="hint">종목 앞 그림은') > 0);
  assert.ok(h.indexOf('<ul class="list todo"><li>고관절 스트레칭 좌우 1분씩, 매일</li>') > 0);
  assert.ok(h.indexOf('card quiet') < 0);
  // 지난번 날짜의 해가 수업한 해와 다르면 해를 붙인다
  const y = fullLesson(); y.ex[0][9] = ['35kg × 12회 × 3세트', new Date(2025, 10, 3, 9, 0).getTime()];
  assert.ok(RP.sessionHtml(y).indexOf('지난번(2025년 11월 3일) 35kg × 12회 × 3세트') > 0);
  // 지난번 시각이 없으면 날짜 없이
  y.ex[0][9] = ['35kg × 12회 × 3세트'];
  assert.ok(RP.sessionHtml(y).indexOf('<span class="ex-p">지난번 35kg × 12회 × 3세트</span>') > 0);
  // compact: 회차 칸을 다른 칸과 같은 크기로
  const c = RP.sessionHtml(fullLesson(), { noHero: true, compact: true });
  assert.ok(c.indexOf('stat no') < 0 && c.indexOf('<div class="stat"><span>진행 회차</span><b>38<small>/ 60회</small></b></div>') > 0 && /class="tiles n3"/.test(c));
  // 전체 횟수가 없을 때
  const t = fullLesson(); t.tot = null;
  assert.ok(RP.sessionHtml(t).indexOf('<b>38<em>회차</em></b></div>') > 0);
});

// ---------- 3. 나쁜 글자 ----------
test('3. 꺾쇠·따옴표가 든 글자는 어디에 와도 글자로만 보인다(fb·prev·hl·st 포함)', () => {
  const bad = poison(fullLesson());
  const h = RP.sessionHtml(bad);
  assertSafe(h, 'hostile lesson');
  assert.ok(h.indexOf('<img src=x') < 0 && h.indexOf('<script') < 0 && h.indexOf('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&gt;&lt;script&gt;') > 0);
  // 칸마다 하나씩: 그 칸의 글자가 바뀐 채로 실제로 그려졌는지
  [['sm'], ['cd'], ['n'], ['hl', 0], ['cp', 0], ['hw', 0], ['np', 'f'], ['np', 'it', 0, 0], ['np', 'it', 0, 1], ['np', 'it', 0, 2],
    ['ex', 0, 0], ['ex', 0, 1], ['ex', 0, 2], ['ex', 0, 3], ['ex', 0, 4], ['ex', 0, 8, 0], ['ex', 0, 8, 1], ['ex', 0, 8, 2, 0], ['ex', 0, 9, 0]
  ].forEach((p) => {
    const d = fullLesson(); let o = d;
    for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = '<b onclick="x()">X\'"</b><svg/onload=alert(3)>';
    const out = RP.sessionHtml(d);
    assertSafe(out, 'hostile ' + p.join('.'));
    assert.ok(out.indexOf('&lt;b onclick=') > 0, p.join('.') + ' 칸이 그려지지 않음(또는 바뀌지 않은 채로 그려짐)');
    assert.ok(out.indexOf('<b onclick') < 0 && out.indexOf('<svg/onload') < 0);
  });
  // 숫자 칸·시각 칸에 글자가 와도 태그가 되지 않는다
  const n = fullLesson(); ['d', 'e', 'no', 'tot', 'vo', 'imp', 'emp'].forEach((k) => { n[k] = HOSTILE; }); n.ex[0][5] = HOSTILE; n.ex[0][6] = HOSTILE; n.ex[0][9][1] = HOSTILE;
  const hn = RP.sessionHtml(n); assertSafe(hn, 'hostile numbers'); assert.ok(hn.indexOf('alert') < 0); assertClean(hn, 'hostile numbers');
  // 사진·영상 칸: 키 모양이 아닌 것은 버린다
  const m = fullLesson(); m.ex[0][7] = [['javascript:alert(1)', 'p'], [MEDIA_OK, HOSTILE], ['ptm/../../etc/passwd.jpg', 'p'], ['https://evil.test/x.jpg', 'v'], ['ptm/abcdefgh12345678/s1/a.jpg" onerror="x', 'p'], HOSTILE];
  const hm = exItems(RP.sessionHtml(m))[0]; assertSafe(hm, 'media');
  assert.strictEqual((hm.match(/<img /g) || []).length, 1); assert.ok(hm.indexOf('<video') < 0 && hm.indexOf('evil.test') < 0);
  // 운동일지: 누적 기록과 목록
  const lg = poison(memberLog());
  const hl = LOG.html(lg, { preview: false, seen: 1, id: 'x' });
  assertSafe(hl, 'hostile log');
  assert.ok(hl.indexOf('<img src=x') < 0 && hl.indexOf('<script') < 0);
  [['st', 'lifts', 0, 0], ['st', 'lifts', 0, 2], ['st', 'lifts', 0, 3], ['st', 'parts', 0, 0], ['n'], ['ss', 1, 'cd'], ['ss', 0, 'hl', 1]].forEach((p) => {
    const d = memberLog(); let o = d;
    for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = '<b onclick="x()">X\'"</b>';
    const out = LOG.html(d, {}); assertSafe(out, 'hostile log ' + p.join('.'));
    assert.ok(out.indexOf('&lt;b onclick=') > 0, 'log ' + p.join('.') + ' 칸이 그려지지 않음');
  });
  const ls = memberLog(); ls.st.done = HOSTILE; ls.st.tot = HOSTILE; ls.st.m4 = HOSTILE; ls.st.since = HOSTILE; ls.st.lifts[0][4] = HOSTILE; ls.st.lifts[0][5] = [HOSTILE, 1, 2, HOSTILE]; ls.st.parts[0][1] = HOSTILE; ls.up = HOSTILE;
  const hs = LOG.html(ls, {}); assertSafe(hs, 'hostile st numbers'); assert.ok(hs.indexOf('alert') < 0); assertClean(hs, 'hostile st numbers');
  assertSafe(LOG.footHtml(poison(memberLog())), 'hostile foot');
});

// ---------- 4. 빈 수업 ----------
test('4. 내용이 없는 수업은 빈 화면이 아니라 조용한 안내 한 장을 보여 준다', () => {
  const card = '<section class="card quiet"><h2>수업 기록</h2><p class="sum">이 수업은 수업 확인과 수업 시간만 기록되었습니다.</p></section>';
  const h = RP.sessionHtml(emptyLesson());
  assertClean(h, 'empty'); assertSafe(h, 'empty');
  assert.ok(h.indexOf(card) > 0);
  assert.deepStrictEqual(titles(h), ['수업 기록']);
  assert.ok(h.indexOf('<b>36<em>회차</em>') > 0 && h.indexOf('<b>48<small>분</small></b>') > 0, '회차와 수업 시간은 그대로');
  assert.ok(/class="tiles n2 big"/.test(h));
  // emp 표시가 없는 옛 빈 내용(오늘 나간 빈 리포트)도 같은 안내
  const o = emptyLesson(); delete o.emp; delete o.hl; o.v = 1;
  assert.ok(RP.sessionHtml(o).indexOf(card) > 0);
  assert.ok(RP.sessionHtml({ t: 's', n: '김회원', d: T0, sm: '   ', cp: ['  '], hw: [''], ex: [['', '하체', '10회']] }).indexOf(card) > 0, '빈칸뿐인 내용');
  assert.strictEqual(RP.sessionHtml({}, { noHero: true }), card);
  assert.strictEqual(RP.sessionHtml(null, { noHero: true }), card);
  // 내용이 하나라도 있으면 안내는 없다
  [['sm', '요약'], ['hl', ['잘함']], ['cp', ['코칭']], ['hw', ['숙제']], ['cd', '상태'], ['ex', [['런지', '하체', '']]]].forEach((kv) => {
    const d = emptyLesson(); d[kv[0]] = kv[1];
    assert.ok(RP.sessionHtml(d).indexOf('card quiet') < 0, kv[0] + ' 가 있는데 안내가 나옴');
    assert.strictEqual(RP.isEmpty(d), false);
  });
  // emp 표시가 있어도 내용이 있으면 내용을 보여 준다
  const e = fullLesson(); e.emp = 1; assert.ok(RP.sessionHtml(e).indexOf('card quiet') < 0);
  // 가져온 지난 기록은 안내를 붙이지 않는다
  const imp = emptyLesson(); imp.imp = 1; assert.ok(RP.sessionHtml(imp).indexOf('card quiet') < 0);
  // 다음 수업 계획만 있는 빈 수업: 안내 다음에 계획
  const p = emptyLesson(); p.np = { f: '하체', it: [['스쿼트', '40kg × 12회 × 3세트', '']] };
  order(RP.sessionHtml(p), ['수업 기록', '다음 수업 계획'], 'empty+plan');
  assert.strictEqual(RP.isEmpty(emptyLesson()), true); assert.strictEqual(RP.isEmpty(fullLesson()), false); assert.strictEqual(RP.isEmpty(oldLesson()), false);
});

// ---------- 5. 숫자 없는 종목 ----------
test('5. 이름만 확인한 종목은 세트 줄 없이 이름·피드백·메모만 그린다', () => {
  const li = exItems(RP.sessionHtml(fullLesson()))[2];
  assert.ok(li.indexOf('루마니안 데드리프트') > 0);
  assert.ok(li.indexOf('class="ex-s"') < 0 && li.indexOf('class="ex-v"') < 0 && li.indexOf('볼륨') < 0, '세트 줄이 남음');
  order(li, ['class="ex-h"', '<span class="ex-p">지난번(12월 7일) 30kg × 10회 × 3세트</span>', '다음에 신경 쓸 점', '허리가 말리기 전에 멈추고', '자세 포인트', '엉덩이를 뒤로 보내기'], 'name-only');
  assert.ok(li.indexOf('잘된 점') < 0);
  // 정말 이름만 있는 줄
  const d = { t: 's', v: 2, n: '김회원', d: T0, e: T0 + 3000000, ex: [['런지', '하체', ''], ['버드독', '코어', '   ', '천천히'], ['스트레칭']] };
  const h = RP.sessionHtml(d); assertClean(h, 'name-only'); assertSafe(h, 'name-only');
  const it = exItems(h);
  assert.strictEqual(it.length, 3);
  assert.ok(/<span class="ex-n">런지<\/span><span class="tag">하체<\/span>(<span class="tag eq">.*?<\/span>)?<\/span>$/.test(it[0]), '런지 줄에 이름 말고 다른 것이 붙음: ' + it[0]);
  assert.ok(it[1].indexOf('class="ex-s"') < 0 && it[1].indexOf('<span class="ex-m">천천히</span>') > 0);
  assert.ok(it[2].indexOf('<span class="ex-n">스트레칭</span>') > 0 && it[2].indexOf('class="tag"') < 0);
  assert.ok(h.indexOf('<b>3<small>개</small></b>') > 0);
});

// ---------- 6. 틀린 모양 ----------
test('6. st·fb·prev 등에 틀린 모양(숫자·객체·아주 긴 배열)이 와도 멈추지 않는다', () => {
  const huge = []; for (let i = 0; i < 50000; i++) huge.push(i % 7 ? 'x' + i : [i, [i, { a: i }]]);
  const deep = []; let cur = deep; for (let i = 0; i < 200; i++) { const nx = []; cur.push(nx, 'd' + i, i); cur = nx; }
  const proto = JSON.parse('{"__proto__":{"x":1},"constructor":"c","length":5,"0":"a"}');
  const weird = [0, 1, -1, 3.7, 1e21, -1e21, 8640000000000001, '', ' ', 'x', '38', true, false, null, {}, [], [[]], [[[]]], [null], [{}], [1, 2, 3], ['a', 'b', ['c']], [[1, 2], [3, 4]],
    { length: 3 }, proto, huge, deep, 'constructor', '__proto__', 'toString', ['constructor', 'toString', '__proto__'], [['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf', 'x']], new Array(5), 'x'.repeat(100000)];
  let n = 0;
  weird.forEach((w, wi) => {
    // 수업 한 건의 칸마다
    ['d', 'e', 'no', 'tot', 'imp', 'emp', 'vo', 'sm', 'hl', 'ex', 'cp', 'cd', 'hw', 'np', 'n', 'br', 'tr'].forEach((k) => {
      const d = fullLesson(); d[k] = w;
      [undefined, { noHero: true }, { noHero: true, compact: true }].forEach((opt) => { const h = RP.sessionHtml(d, opt); assertClean(h, 'weird ' + k + '#' + wi); assertSafe(h, 'weird ' + k + '#' + wi); assert.ok(h.length > 0); n++; });
      RP.isEmpty(d);
    });
    // 종목 줄의 칸마다(이름 0 … 지난번 9, 그리고 줄 자체)
    for (let c = 0; c <= 10; c++) {
      const d = fullLesson(); if (c === 10) d.ex[0] = w; else d.ex[0][c] = w;
      const h = RP.sessionHtml(d); assertClean(h, 'weird ex[' + c + ']#' + wi); assertSafe(h, 'weird ex[' + c + ']#' + wi); n++;
    }
    // 피드백·지난번 안쪽 칸
    [[8, 0], [8, 1], [8, 2], [9, 0], [9, 1]].forEach((p) => {
      const d = fullLesson(); d.ex[0][p[0]][p[1]] = w;
      const h = RP.sessionHtml(d); assertClean(h, 'weird ex.' + p.join('.') + '#' + wi); assertSafe(h, 'weird ex.' + p.join('.') + '#' + wi); n++;
    });
    const dq = fullLesson(); dq.ex[0][8][2] = [w, w, 'ok']; dq.np = { f: w, it: [w, [w, w, w], ['스쿼트', w, w]] };
    assertClean(RP.sessionHtml(dq), 'weird cues#' + wi); assertSafe(RP.sessionHtml(dq), 'weird cues#' + wi); n++;
    // 운동일지: st 와 그 안쪽, 목록
    ['st', 'ss', 'up', 'n', 'br', 'tr'].forEach((k) => {
      const d = memberLog(); d[k] = w;
      [{}, { preview: true }, { seen: 5, id: 'abc' }].forEach((opt) => { const h = LOG.html(d, opt); assertClean(h, 'weird log.' + k + '#' + wi); assertSafe(h, 'weird log.' + k + '#' + wi); n++; });
      assertSafe(LOG.footHtml(d), 'weird foot');
    });
    ['done', 'tot', 'm4', 'since', 'parts', 'lifts'].forEach((k) => {
      const d = memberLog(); d.st[k] = w;
      const h = LOG.html(d, {}); assertClean(h, 'weird st.' + k + '#' + wi); assertSafe(h, 'weird st.' + k + '#' + wi); n++;
    });
    for (let c = 0; c <= 6; c++) {
      const d = memberLog(); if (c === 6) d.st.lifts[0] = w; else d.st.lifts[0][c] = w;
      d.st.parts[0] = c % 2 ? w : [w, w]; d.st.parts[1] = ['등', w]; d.st.lifts[1][5] = [w, 1, w, 2];
      d.ss[1] = w; d.ss[2].ex = w; d.ss[0].ex[1] = w;
      const h = LOG.html(d, {}); assertClean(h, 'weird lifts[' + c + ']#' + wi); assertSafe(h, 'weird lifts[' + c + ']#' + wi); n++;
    }
    assert.strictEqual(typeof LOG.statsHtml(w), 'string'); assert.strictEqual(typeof LOG.spark(w), 'string');
    assert.strictEqual(typeof RP.sessionHtml(w), 'string'); assert.strictEqual(typeof LOG.html(w, {}), 'string'); assert.strictEqual(typeof LOG.html({ t: 'm', ss: [w, w] }), 'string');
  });
  assert.ok(n > 3000, '돌린 경우 수 ' + n);
  // 길이 제한: 아주 긴 배열·글자는 잘라서 그린다
  const d = fullLesson(); d.hl = huge; d.cp = huge; d.ex[0][8][2] = huge; d.ex = d.ex.concat(new Array(500).fill(['스쿼트', '하체', '1회']));
  const h = RP.sessionHtml(d);
  assert.ok(exItems(h).length <= 30 && (h.match(/class="cue"/g) || []).length <= 8 * 30 && h.length < 400000, '길이 ' + h.length);
  const lg = memberLog(); lg.ss = new Array(500).fill(inLog(fullLesson())); lg.st.lifts = new Array(500).fill(['스쿼트', 'kg', '20kg × 12회', '40kg × 12회', 3, huge]); lg.st.parts = new Array(500).fill(['하체', 3]);
  const hl = LOG.html(lg, {});
  assert.ok((hl.match(/<details>/g) || []).length <= 39 && (hl.match(/class="spark"/g) || []).length <= 5 && (hl.match(/class="hbar w"/g) || []).length <= 6);
});

// ---------- 7. 운동일지 ----------
test('7. 운동일지: 누적 기록 카드와 옛·새 수업이 섞인 목록', () => {
  const now = new Date(2026, 11, 21, 20, 0).getTime();
  const h = LOG.html(memberLog(), { preview: true, now: now });
  assertClean(h, 'log'); assertSafe(h, 'log');
  order(h, ['class="hero"', '미리보기', 'PT 운동일지', '김회원 회원님', '마지막 업데이트 2026.12.21(월) 19:55', '<section class="card st"><h2>누적 기록</h2>', '<div class="sec-h"><span>최근 수업</span><b>2026.12.21(월) 19:00</b></div>', '오늘 수업 요약', '<section class="card past"><h2>지난 수업 3회</h2>'], 'log');
  // 누적 기록
  const st = /<section class="card st">[\s\S]*?<\/section>/.exec(h)[0];
  order(st, ['<p class="st-no"><b>38</b><em>회차 진행</em><small>/ 60회</small></p>', '<span class="bar"><i style="width:63%"></i></span>', '<span>최근 4주 <b>9회</b></span>', '<span>6월 8일부터</span>',
    '<h3>주요 운동 변화</h3>', '<span class="lf-n">스쿼트</span>', '<i>20kg × 12회</i><u>→</u><b>40kg × 12회</b>', '<small>21회 기록</small>', '<svg class="spark"', '<span class="lf-n">풀업</span>', '<i>1회</i><u>→</u><b>3회</b>',
    '<h3>최근 4주 운동 부위</h3>', '<span class="l">하체</span>', 'width:100%', '34<small>세트</small>', '<span class="l">등</span>', 'width:82%', '28<small>세트</small>'], 'st');
  assert.strictEqual((st.match(/<svg class="spark"/g) || []).length, 4, '숫자가 2개 이상인 운동만 꺾은선');
  assert.strictEqual((st.match(/class="hbar w"/g) || []).length, 5);
  // 처음과 최근이 같은 운동은 한 번만, 숫자가 하나뿐이면 꺾은선 없이
  assert.ok(st.indexOf('<span class="lf-n">덤벨 숄더 프레스</span><span class="lf-v"><b>8kg</b></span></li>') > 0);
  // 꺾은선: 주황(currentColor)·축 없음·점은 그림 안
  const sp = LOG.spark([20, 25, 30, 30, 32.5, 35, 37.5, 40]);
  assert.ok(/^<svg class="spark" viewBox="0 0 72 26" width="72" height="26" aria-hidden="true" focusable="false"><polyline points="[\d., ]+" fill="none" stroke="currentColor"/.test(sp), sp);
  const pts = /points="([^"]+)"/.exec(sp)[1].split(' ').map((p) => p.split(',').map(Number));
  assert.strictEqual(pts.length, 8);
  pts.forEach((p) => assert.ok(p[0] >= 0 && p[0] <= 72 && p[1] >= 0 && p[1] <= 26));
  assert.ok(pts[0][1] > pts[7][1] && pts[0][0] < pts[7][0], '오른쪽으로 갈수록 위로');
  assert.strictEqual(LOG.spark([5]), ''); assert.strictEqual(LOG.spark([]), ''); assert.strictEqual(LOG.spark(['1', '2', null]), '');
  assert.ok(LOG.spark([7, 7, 7]).indexOf('4,13 36,13 68,13') > 0, '값이 모두 같으면 가운데 가로선');
  assert.strictEqual(/points="([^"]+)"/.exec(LOG.spark([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))[1].split(' ').length, 8, '새 숫자 8개까지만');
  // 누적 기록이 회차를 크게 보여 주므로 최근 수업의 회차 칸은 작게
  const latest = h.slice(h.indexOf('class="sec-h"'), h.indexOf('class="card past"'));
  assert.ok(latest.indexOf('stat no') < 0 && latest.indexOf('<span>진행 회차</span><b>38<small>/ 60회</small></b>') > 0);
  assert.ok(latest.indexOf('class="fb"') > 0 && latest.indexOf('오늘 잘한 점') > 0 && latest.indexOf('class="hero"') < 0);
  // 지난 수업 목록
  const det = h.slice(h.indexOf('class="card past"')).split('<details>').slice(1);
  assert.strictEqual(det.length, 3);
  assert.ok(det[0].indexOf('<summary><b>2026.12.18(금)</b><span>36회차 / 60회 · 기록 없음</span></summary>') === 0, det[0].slice(0, 120));
  assert.ok(det[0].indexOf('<section class="card quiet"><h2>수업 기록</h2><p class="sum">이 수업은 수업 확인과 수업 시간만 기록되었습니다.</p></section>') > 0, '빈 수업을 열면 조용한 안내');
  assert.ok(det[1].indexOf('<summary><b>2026.12.14(월)</b><span>37회차 / 60회 · 운동 3개</span></summary>') === 0, det[1].slice(0, 120));
  assert.ok(det[1].indexOf('37.5kg × 12회 × 3세트') > 0 && det[1].indexOf('card quiet') < 0 && det[1].indexOf('class="fb"') < 0 && det[1].indexOf('stat no') < 0);
  assert.ok(det[2].indexOf('<span>지난 기록 · 운동 1개</span>') > 0 && det[2].indexOf('그날 한 운동') > 0 && det[2].indexOf('기록 없음') < 0);
  // 미리보기에는 홈 화면 안내·새 기록 표시가 없다
  assert.ok(h.indexOf('a2hs') < 0 && h.indexOf('upd-bar') < 0 && h.indexOf('class="new"') < 0);

  // 회원이 여는 화면: 홈 화면 안내, 지난번에 본 뒤 올라온 수업에 표시
  const seen = T0 - 5 * DAY;
  const m = LOG.html(memberLog(), { seen: seen, id: 'abcdefghijklmnopqrstuv' });
  assertClean(m, 'log member'); assertSafe(m, 'log member');
  order(m, ['class="hero"', '<section class="upd-bar"><b>새 레슨 기록이 올라왔습니다</b><span>2026.12.21(월) 19:00 수업</span></section>', '<section class="a2hs" id="a2hs">', '누적 기록', '최근 수업<span class="new">새 기록</span>', '지난 수업 3회'], 'log member');
  assert.strictEqual((m.match(/<span class="new">새 기록<\/span>/g) || []).length, 2, '본 뒤에 올라온 수업 2건');
  assert.ok(m.indexOf('미리보기') < 0);
  const first = LOG.html(memberLog(), { seen: 0, id: 'abcdefghijklmnopqrstuv' });
  assert.ok(first.indexOf('upd-bar') < 0 && first.indexOf('class="new"') < 0 && first.indexOf('a2hs') > 0, '처음 연 화면에는 새 기록 표시가 없다');

  // 옛 내용(st 없음): 누적 기록 없이 예전처럼, 최근 수업의 회차 칸은 크게
  const o = LOG.html(oldMemberLog(), {});
  assertClean(o, 'old log'); assertSafe(o, 'old log');
  assert.ok(o.indexOf('누적 기록') < 0 && o.indexOf('card st') < 0);
  order(o, ['PT 운동일지', '최근 수업', '<div class="stat no"><span>진행 회차</span><b>37<em>회차</em><small>/ 60회</small></b>', '오늘 수업 요약', '오늘 한 운동', '지난 수업 1회', '지난 기록 · 운동 1개'], 'old log');
  // st 가 있어도 쓸 값이 없으면 카드를 그리지 않는다. 일부만 있으면 있는 것만
  [{}, { done: 0 }, { done: 0, parts: [], lifts: [] }, { tot: 60, m4: 3 }].forEach((s) => assert.strictEqual(LOG.statsHtml(s, now), ''));
  const only = LOG.statsHtml({ done: 5 }, now);
  assert.strictEqual(only, '<section class="card st"><h2>누적 기록</h2><p class="st-no"><b>5</b><em>회차 진행</em></p></section>');
  const lf = LOG.statsHtml({ lifts: [['스쿼트', 'kg', '20kg × 12회', '40kg × 12회', 2, [20, 40]]] }, now);
  assert.ok(lf.indexOf('<h2>누적 기록</h2><h3>주요 운동 변화</h3>') > 0 && lf.indexOf('st-no') < 0);
  assert.ok(LOG.statsHtml({ done: 70, tot: 60 }, now).indexOf('class="bar"') < 0, '전체 횟수를 넘으면 막대는 그리지 않는다');
  assert.ok(LOG.statsHtml({ done: 3, since: new Date(2025, 2, 2, 9, 0).getTime() }, now).indexOf('<span>2025년 3월 2일부터</span>') > 0, '해가 다르면 해를 붙인다');
  // 대표가 승인해 고친 횟수: 석 달 동안, 달라진 칸만. 이상한 값이 와도 줄만 없다
  const fx = (l) => { const x = /<p class="st-fx">([^<]*)<\/p>/.exec(LOG.statsHtml({ done: 21, tot: 40, fx: l }, now)); return x && x[1]; }, d1 = now - 86400000, md = (x) => (new Date(x).getMonth() + 1) + '월 ' + new Date(x).getDate() + '일';
  assert.deepStrictEqual([fx([d1, 30, 14, 40, 21]), fx([d1, 30, 14, 30, 21]), fx([d1, 30, 14, 40, 14])], [md(d1) + '에 횟수를 바로잡았습니다. 진행 14회 → 21회, 전체 30회 → 40회', md(d1) + '에 횟수를 바로잡았습니다. 진행 14회 → 21회', md(d1) + '에 횟수를 바로잡았습니다. 전체 30회 → 40회']);
  [undefined, null, [], 'x', {}, [d1], [d1, 30, 14, 30, 14], [now - 91 * 86400000, 30, 14, 40, 21], ['<b>', 30, 14, 40, 21], [d1, '<img>', null, {}, 'x']].forEach((l) => assert.strictEqual(fx(l), null, JSON.stringify(l)));
  assert.ok(LOG.statsHtml({ done: 21, fx: [d1, 0, '9', '<img src=x>', 21.4] }, now).indexOf('<img') < 0);
  // 수업이 하나도 없을 때
  const none = LOG.html({ t: 'm', n: '김회원', up: T0, ss: [] }, { preview: true });
  assert.ok(none.indexOf('아직 올라온 수업이 없습니다') > 0); assertClean(none, 'log none');
});

// ---------- 8. 화면에 붙여서 ----------
test('8. 작은 가짜 화면에서 main() 이 주소의 내용을 풀어 그린다(리포트·운동일지·새 기록 표시)', async () => {
  const el = {}; ['rp', 'rp-foot', 'rp-br'].forEach((id) => { el[id] = { innerHTML: '', textContent: '' }; });
  const store = {};
  const saved = { document: globalThis.document, location: globalThis.location, fetch: globalThis.fetch, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  globalThis.document = { getElementById: (id) => el[id] || null, title: '' };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } });
  try {
    // 수업 리포트
    globalThis.location = { hash: '#' + await U.packReport(fullLesson()), pathname: '/pt/report.html', search: '' };
    await RP.main();
    assert.ok(el.rp.innerHTML.indexOf('<span class="fb-l">자세 포인트</span>') > 0 && el.rp.innerHTML.indexOf('<b>38<em>회차</em>') > 0);
    assert.strictEqual(el['rp-br'].textContent, '시범점');
    assert.ok(el['rp-foot'].innerHTML.indexOf('담당 트레이너 박트레이너') > 0);
    assert.strictEqual(globalThis.document.title, '김회원 회원님 수업 리포트 · 내셔널짐');
    // 옛 링크
    globalThis.location.hash = '#' + await U.packReport(oldLesson());
    await RP.main();
    assert.ok(el.rp.innerHTML.indexOf('37.5kg × 12회 × 3세트') > 0 && el.rp.innerHTML.indexOf('class="fb"') < 0);
    // 잘린 링크·모르는 형식
    globalThis.location.hash = '#zAAAA'; await RP.main(); assert.ok(el.rp.innerHTML.indexOf('리포트를 열지 못했습니다') > 0);
    globalThis.location.hash = '#' + await U.packReport({ t: 'x' }); await RP.main(); assert.ok(el.rp.innerHTML.indexOf('알 수 없는 형식입니다') > 0);
    globalThis.location.hash = ''; await RP.main(); assert.ok(el.rp.innerHTML.indexOf('리포트 내용이 없습니다') > 0);
    // 운동일지 미리보기(주소의 # 뒤)
    globalThis.location = { hash: '#' + await U.packReport(memberLog()), pathname: '/pt/log.html', search: '' };
    await LOG.main();
    assert.ok(el.rp.innerHTML.indexOf('미리보기') > 0 && el.rp.innerHTML.indexOf('누적 기록') > 0 && el.rp.innerHTML.indexOf('a2hs') < 0);
    assert.strictEqual(globalThis.document.title, '김회원 회원님 PT 운동일지 · 내셔널짐');
    assert.ok(el['rp-foot'].innerHTML.indexOf('따로 알림은 가지 않습니다') > 0);
    // 운동일지: 저장 서버에서 읽기 + 지난번에 본 시각
    const id = 'abcdefghijklmnopqrstuv';
    let body = oldMemberLog(), calls = [];
    globalThis.fetch = async (url, opt) => { calls.push([url, opt]); return { status: 200, ok: true, text: async () => JSON.stringify(body) }; };
    globalThis.location = { hash: '', pathname: '/pt/log.html', search: '?i=' + id };
    await LOG.main();
    assert.strictEqual(calls[0][0], 'https://storage.test/ptr/' + id + '.json');
    assert.deepStrictEqual(calls[0][1], { cache: 'no-store', credentials: 'omit' });
    assert.ok(el.rp.innerHTML.indexOf('upd-bar') < 0 && el.rp.innerHTML.indexOf('누적 기록') < 0 && el.rp.innerHTML.indexOf('a2hs') > 0);
    assert.strictEqual(store['ngpt_seen_' + id], String(body.up));
    body = memberLog();                                           // 새 수업이 올라간 뒤 다시 연다
    await LOG.main();
    assert.ok(el.rp.innerHTML.indexOf('새 레슨 기록이 올라왔습니다') > 0 && el.rp.innerHTML.indexOf('최근 수업<span class="new">새 기록</span>') > 0 && el.rp.innerHTML.indexOf('누적 기록') > 0);
    assert.strictEqual(store['ngpt_seen_' + id], String(body.up));
    await LOG.main();                                             // 한 번 본 뒤에는 표시가 사라진다
    assert.ok(el.rp.innerHTML.indexOf('upd-bar') < 0 && el.rp.innerHTML.indexOf('class="new"') < 0);
    // 주소가 틀렸거나 서버가 없다고 할 때
    globalThis.fetch = async () => ({ status: 404, ok: false, text: async () => '' });
    await LOG.main(); assert.ok(el.rp.innerHTML.indexOf('운동일지가 없습니다') > 0);
    globalThis.fetch = async () => ({ status: 200, ok: true, text: async () => '{"t":"s"}' });
    await LOG.main(); assert.ok(el.rp.innerHTML.indexOf('내용을 읽지 못했습니다') > 0);
    globalThis.location = { hash: '', pathname: '/pt/log.html', search: '?i=short' };
    await LOG.main(); assert.ok(el.rp.innerHTML.indexOf('운동일지 주소가 올바르지 않습니다') > 0);
    assert.strictEqual(LOG.rid(), '');
    globalThis.location = { hash: '', pathname: '/log/' + id, search: '' };
    assert.strictEqual(LOG.rid(), id);
  } finally {
    ['document', 'location', 'fetch'].forEach((k) => { if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k]; });
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage); else delete globalThis.localStorage;
  }
});

// ---------- 견본 화면(눈으로 보기) ----------
function page(title, main, foot, br) {
  const css = fs.readFileSync(PT + 'css/report.css', 'utf8');
  return '<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="color-scheme" content="dark">\n<title>' + U.esc(title) + '</title>\n<style>\n' + css + '</style>\n</head>\n<body>\n' +
    '<header class="rp-top"><div class="rp-top-in"><span class="brand-en">NATIONAL GYM</span><span class="rp-br" id="rp-br">' + U.esc(br) + '</span></div></header>\n<main id="rp">' + main + '</main>\n<footer id="rp-foot">' + foot + '</footer>\n</body>\n</html>\n';
}
function lessonFoot(d) { return '<p><b>내셔널짐 ' + U.esc(d.br) + '</b> · 담당 트레이너 ' + U.esc(d.tr) + '</p><p>이 링크를 가진 사람은 누구나 내용을 볼 수 있습니다. 다른 사람에게 전달할 때 주의해 주세요.</p>'; }
function writeSamples(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const noMedia = (d) => { d = JSON.parse(JSON.stringify(d)); (d.ex || []).forEach((r) => { if (Array.isArray(r) && r.length > 7) r[7] = 0; }); (d.ss || []).forEach((s) => (s.ex || []).forEach((r) => { if (Array.isArray(r) && r.length > 7) r[7] = 0; })); return d; };
  const f = noMedia(fullLesson()), o = noMedia(oldLesson()), e = emptyLesson(), m = noMedia(memberLog());
  fs.writeFileSync(path.join(dir, 'lesson.html'), page('김회원 회원님 수업 리포트', RP.sessionHtml(f), lessonFoot(f), f.br));
  fs.writeFileSync(path.join(dir, 'old-lesson.html'), page('김회원 회원님 수업 리포트(옛 링크)', RP.sessionHtml(o), lessonFoot(o), o.br));
  fs.writeFileSync(path.join(dir, 'empty-lesson.html'), page('김회원 회원님 수업 리포트(빈 수업)', RP.sessionHtml(e), lessonFoot(e), e.br));
  fs.writeFileSync(path.join(dir, 'log.html'), page('김회원 회원님 PT 운동일지', LOG.html(m, { seen: T0 - 5 * DAY, id: 'sample', now: T0 + 3600000 }), LOG.footHtml(m), m.br));
  fs.writeFileSync(path.join(dir, 'payloads.json'), JSON.stringify({ lesson: f, old: o, empty: e, log: m, oldLog: noMedia(oldMemberLog()) }));
  console.log('견본 화면: ' + dir);
}

test('9. 차감 없이 확정한 수업(no 없음)은 리포트에 회차 칸이 없고 나머지는 그대로다', () => {
  const d = fullLesson(), was = RP.sessionHtml(d); d.no = null; const h = RP.sessionHtml(d);
  assert.ok(/진행 회차/.test(was) && !/진행 회차|회차<\/em>|null|NaN/.test(h) && /수업 시간/.test(h));
});
test('10. 줄 없이 초점만 있는 다음 수업 계획도 보이고, 둘 다 없으면 칸이 없다', () => {
  const at = (np) => { const h = RP.sessionHtml(Object.assign(fullLesson(), { np })); assertClean(h, 'np'); assertSafe(h, 'np'); return h; };
  const h = at({ f: ' 어깨 풀고 등 운동 ', it: [] }); assert.ok(titles(h).indexOf('다음 수업 계획') >= 0 && text(h).indexOf('초점: 어깨 풀고 등 운동') >= 0 && h.indexOf('<ol class="plan">') < 0);
  const n = RP.sessionHtml(inLog(Object.assign(fullLesson(), { np: { f: '어깨 풀고 등 운동', it: [] } })), { noHero: true }); assert.ok(text(n).indexOf('초점: 어깨 풀고 등 운동') >= 0, '운동일지 안에서도');
  [null, { f: '', it: [] }, { f: '   ', it: [] }, { it: [] }, {}, { f: {}, it: 3 }].forEach((np) => assert.ok(titles(at(np)).indexOf('다음 수업 계획') < 0, JSON.stringify(np)));
});
(async () => {
  for (const run of pending) await run();
  if (process.env.REPORT_SAMPLES) writeSamples(process.env.REPORT_SAMPLES);
  console.log(process.exitCode ? '실패가 있습니다' : '모두 통과 (' + passed + '건)'); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
