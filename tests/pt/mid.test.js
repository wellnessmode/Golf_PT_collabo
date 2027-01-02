/* 수업 중간 정리(pt/js/mid.js) 검사: 언제 묻고, 무엇을 보내고, 받은 메모를 어디에 쓰는가. AI와 녹음 줄은 흉내이고 저장소는 앱의 것이다.
   node tests/pt/mid.test.js      실패하면 종료 코드 1. 회원 이름과 수업 내용은 모두 지어낸 것이다 */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/'), g = globalThis;
Object.defineProperty(g, 'navigator', { value: undefined, configurable: true, writable: true });
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store'].forEach((f) => require(P + f + '.js'));
const NG = g.NG, L = NG.L, M = NG.M, S = NG.S, DB = NG.DB, MIN = 60000;
DB.put = () => Promise.resolve(); DB.del = () => Promise.resolve(); DB.kvGet = () => Promise.resolve(undefined); DB.kvSet = () => Promise.resolve();
const plain = (o) => JSON.parse(JSON.stringify(o)), eq = (a, b, w) => assert.deepStrictEqual(plain(a === undefined ? null : a), plain(b === undefined ? null : b), w);

let clock = 1798400000000, sent, ans, pend, ver, left, seen; const realNow = Date.now;
Date.now = () => clock;
const errs = []; console.error = (e) => errs.push(String((e && e.message) || e));
const cs = (v) => ({ v, rec: true, health: true, auto: true, at: clock - 90 * 86400000, sig: 'x' });
// 말 = 글자 수를 채운 지어낸 수업 말. 구간마다 달라야 받은 말이 그 구간의 것인지 볼 수 있다
const TALK = { 1: 'A: 자 오늘은 하체 할게요. 폼롤러부터 천천히 풀어 볼까요. 숨 내쉬면서 허벅지 앞쪽 쭉 밀어 주세요. 네 좋아요 반대쪽도 똑같이 갑니다. 아프면 바로 말씀해 주시고요 열 번만 더 할게요.', 2: 'A: 룩 익스테이션 이십 킬로로 열다섯 개 할게요. 하나 둘 셋 넷 다섯 무릎 끝까지 펴 주시고요. 네 천천히 내려 주세요. 아주 좋습니다 조금 쉬었다가 한 세트 더 갑니다.',
  3: 'A: 이제 스커트 갈게요. 사십 킬로 열두 개씩 세 세트. 가슴 들고 엉덩이 뒤로 빼면서 앉습니다. 뒤꿈치에 체중 실으시고요 네 좋아요. 허리는 곧게 펴고 천천히 한 번 더 갑니다.', 4: 'A: 물 한 모금 드시고 다시 할게요. 이번에는 렉컬 할 거예요. 엎드리시고 패드에 발목 걸어 주세요. 열다섯 개 갑니다. 엉덩이 들리지 않게 배에 힘 주시고요.',
  5: 'A: 이거 올렸다가 천천히 내려 주세요. 하나 둘 셋 넷 다섯 여섯. 어깨 힘 빼시고요. 네 한 세트 더 할게요. 열두 개 마저 하겠습니다. 네 조금만 더 버텨 볼게요 좋습니다.', 6: 'A: 네 수고하셨어요. 마지막으로 다리 한 번 쭉 늘려 볼게요. 숨 크게 들이마시고 내쉬면서 천천히 내려가세요. 다음에는 상체 하겠습니다. 물 많이 드시고 푹 쉬세요.' };
const more = (s) => { seen.push(s.id); return { known_names: ['바벨 스쿼트', '레그 컬'], misheard: [{ heard: '스커트', name: '스쿼트' }] }; };
function setup(o) {
  o = o || {}; clock += 86400000; sent = []; ans = []; pend = 0; ver = 1; left = 300; seen = []; errs.length = 0; g.navigator = undefined;
  S.ready = true; S.ledger = []; S.inbody = []; S.set.trainer = '박트레이너'; L.setLearned(null);
  S.members = [{ id: 'm_6', name: '김하늘', consent: cs(6) }, { id: 'm_5', name: '이바다', consent: cs(5) }, { id: 'm_4', name: '박구름', consent: cs(4) }, { id: 'm_n', name: '최노을', consent: Object.assign(cs(6), { rec: false }) }];
  S.sessions = [{ id: 's1', memberId: o.m || 'm_6', startAt: clock - 30 * MIN, status: o.st || 'live', entries: [], tx: [], updatedAt: clock }];
  NG.pendingOf = () => pend; NG.Look = { people: () => S.members.map((m) => m.name).concat('박트레이너') };
  NG.AI = { midV: () => ver, left: () => left, mid: async (input) => { sent.push(plain(input)); const a = ans.length ? ans.shift() : A(); return typeof a === 'function' ? a(input) : a; } };
  delete require.cache[require.resolve(P + 'mid.js')]; require(P + 'mid.js'); NG.Mid.on = () => { on++; }; on = 0;
  return S.sessions[0];
}
let on = 0;
const put = (s, ...q) => { q.forEach((k) => s.tx.push({ q: k, t: TALK[k] || k, at: k * 3 * MIN, dur: 180000 })); return s; };
const A = (exercises, fixes, words) => ({ raw: { exercises: exercises || [], fixes: fixes || [], words: words || [] }, use: { input_tokens: 6000, output_tokens: 900 } });
const e = (i, name, heard, sure, why) => ({ i, name, heard: heard || '', sure: sure || 'high', why: why || '' });
const look = async (s) => { await NG.Mid.look(s, more); for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); }, is = () => sent.map((x) => [x.segments.map((y) => y.i), x.new_from]);

const T = []; const test = (name, fn) => T.push([name, fn]);
test('구간이 올 때마다 앞의 두 구간과 함께 보내고, 받은 메모를 모은다', async () => {
  const s = put(setup(), 1); ans = [A([e(1, '폼롤러 허벅지 풀기', '폼롤러', 'medium')], [], ['레그 익스텐션'])]; await look(s);
  eq(is(), [[[1], 1]]); eq([Object.keys(sent[0]).sort(), sent[0].so_far, sent[0].known_names, sent[0].misheard, seen], [['known_names', 'misheard', 'new_from', 'segments', 'so_far'], { exercises: [], fixes: [] }, ['바벨 스쿼트', '레그 컬'], [{ heard: '스커트', name: '스쿼트' }], ['s1']]);
  await look(put(s, 2)); await look(put(s, 3)); await look(put(s, 4)); eq(is().slice(1), [[[1, 2], 2], [[1, 2, 3], 3], [[2, 3, 4], 4]]); eq(sent[1].so_far.exercises, [{ i: 1, name: '폼롤러 허벅지 풀기', heard: '폼롤러', sure: 'medium', why: '' }], '앞에서 적은 메모를 함께 보낸다');
  eq([s.mid.did, s.mid.n, s.mid.no, s.mid.in, s.mid.out, on], [[1, 2, 3, 4], 4, 0, 24000, 3600, 4]); eq(NG.Mid.count(s), { n: 4, no: 0, in: 24000, out: 3600 });
  await look(s); eq(sent.length, 4, '새로 온 것이 없으면 묻지 않는다');
});
test('여러 구간이 한꺼번에 오면 셋까지 묶고 나머지는 이어서 묻는다. 말이 거의 없던 구간은 다음 것과 함께 본다', async () => {
  let s = put(setup(), 1, 2, 3, 4, 5, 6); await look(s); eq(is(), [[[1, 2, 3], 1], [[2, 3, 4, 5, 6], 4]]); eq(s.mid.did, [1, 2, 3, 4, 5, 6]);
  s = put(setup(), '네 좋아요.'); s.tx[0].q = 1; await look(s); eq(sent.length, 0, '글이 적으면 기다린다'); [2, 3, 4, 5].forEach((q) => s.tx.push({ q, t: '네 천천히요.', at: q * MIN })); await look(s); eq(sent.length, 0); put(s, 6); await look(s); eq(is(), [[[1, 2, 3, 4, 5, 6], 1]], '적은 구간이 이어져도 막히지 않는다');
  s = put(setup(), 1, 3); await look(s); put(s, 2); s.tx.sort((a, b) => a.q - b.q); await look(s); eq(is(), [[[1, 3], 1], [[1, 2, 3], 2]], '늦게 온 앞 구간도 본다');
});
test('수업 중이고, 받아쓸 것이 남지 않았고, 5판부터 서명한 회원의 수업에서만 묻는다', async () => {
  for (const [o, n, f] of [[{}, 1], [{ m: 'm_5' }, 1], [{ m: 'm_4' }, 0], [{ m: 'm_n' }, 0], [{ st: 'draft' }, 0], [{ st: 'done' }, 0], [{}, 0, () => { pend = 1; }], [{}, 0, () => { ver = 0; }], [{}, 0, () => { left = 0; }], [{}, 0, () => { S.ready = false; }], [{}, 0, () => { g.navigator = { onLine: false }; }], [{}, 0, () => { S.members = []; }], [{}, 0, () => { delete NG.AI; }]]) {
    const s = put(setup(o), 1, 2); if (f) f(); await look(s); eq([sent.length, !!s.mid], [n, !!n], JSON.stringify(o) + ' ' + f);
  }
  setup(); await look(null); await look(undefined); eq(sent.length, 0);
});
test('보내는 글에서 회원 이름을 가린다', async () => {
  const s = setup(); s.tx = [{ q: 1, t: TALK[1] + ' 하늘님 아주 좋아요. 김하늘 회원님 조금만 더요.', at: 0 }]; s.mid = { did: [], ex: [], fix: [['하늘님', '스쿼트']], w: [], n: 0, no: 0, in: 0, out: 0 }; await look(s);
  assert.ok(sent.length === 1 && !/하늘/.test(JSON.stringify(sent[0])) && /회원님/.test(sent[0].segments[0].t), JSON.stringify(sent[0]));
});
test('답을 받지 못하면 다음 구간과 함께 다시 묻고, 잇달아 두 번이면 10분 쉰다', async () => {
  const s = put(setup(), 1); ans = [null, () => { throw new Error('안 됨'); }]; await look(s); eq([s.mid.did, s.mid.n, s.mid.no, sent.length], [[], 1, 1, 1], '바로 되풀이하지 않는다'); await look(put(s, 2)); eq([is()[1], s.mid.no, errs], [[[1, 2], 1], 2, ['안 됨']]);
  clock += 5 * MIN; await look(put(s, 3)); eq(sent.length, 2, '쉬는 동안'); clock += 6 * MIN; ans = [A([e(3, '바벨 스쿼트', '스커트')])]; await look(put(s, 4)); eq([is()[2], s.mid.did, s.mid.ex.length], [[[1, 2, 3], 1], [1, 2, 3, 4], 1]);
  const q = put(setup(), 1); ans = [{ raw: 'x', use: null }, { raw: { exercises: 'x' }, use: {} }]; await look(q); eq([q.mid.no, q.mid.did], [1, []], '모양이 아닌 답은 받지 못한 것과 같다'); await look(put(q, 2)); eq([q.mid.did, q.mid.ex], [[1, 2], []]);
});
test('묻는 동안 또 부르면 겹쳐 묻지 않고, 그 사이에 온 구간은 답을 받은 뒤에 이어서 묻는다', async () => {
  const s = put(setup(), 1); let go; ans = [() => new Promise((r) => { go = () => r(A()); })]; const p = look(s); await look(put(s, 2)); eq(sent.length, 1); go(); await p; eq(is(), [[[1], 1], [[1, 2], 2]]);
});
test('답이 오는 사이에 바뀐 수업: 지웠거나 동의를 거두었거나 정리가 시작됐으면 버리고, 마지막 받아쓰기를 기다리는 중이면 적는다', async () => {
  for (const [f, keep] of [[() => { S.sessions = []; }, 0], [() => { S.members[0].consent.rec = false; }, 0], [(s) => { s.status = 'draft'; s.aiState = 'run'; }, 0], [(s) => { s.status = 'draft'; s.aiState = 'ok'; }, 0], [(s) => { s.status = 'done'; }, 0], [(s) => { s.status = 'draft'; s.aiState = 'wait'; }, 1], [() => { }, 1]]) {
    const s = put(setup(), 1); ans = [async () => { f(s); return A([e(1, '폼롤러 허벅지 풀기', '폼롤러')]); }]; await look(s); eq(!!s.mid, !!keep, String(f)); eq(sent.length, 1);
  }
});
test('메모를 쓰는 곳: 다음 받아쓰기에 알려 줄 말, 수업 뒤 정리의 자료, 수업 화면의 줄', async () => {
  let s = put(setup(), 1, 2, 3); eq([NG.Mid.words(s), NG.Mid.notes(s), NG.Mid.line(s), NG.Mid.count(s)], [[], null, null, null]); eq([NG.Mid.words(null), NG.Mid.notes(null), NG.Mid.line(null), NG.Mid.count(null)], [[], null, null, null]);
  ans = [A([e(2, '레그 익스텐션', '룩 익스테이션'), e(3, '바벨 스쿼트', '스커트', 'medium')], [{ heard: '스커트', meant: '스쿼트' }], ['레그 컬', '랫풀다운'])]; await look(s);
  eq(NG.Mid.words(s), ['바벨 스쿼트', '레그 익스텐션', '스쿼트'], '이 수업에서 부르지 않은 운동은 알려 주지 않는다'); eq(NG.Mid.notes(s).exercises.map((x) => [x.i, x.name, x.sure]), [[2, '레그 익스텐션', 'high'], [3, '바벨 스쿼트', 'medium']]);
  eq(NG.Mid.line(s), { n: [{ n: '레그 익스텐션', sure: true }, { n: '바벨 스쿼트', sure: true }], ask: false });
  ans = [A([e(5, '', '', 'low', '올렸다가 내리는 동작')])]; await look(put(s, 4, 5)); eq([NG.Mid.line(s).ask, NG.Mid.line(s).n.length], [true, 2], '가장 새로 본 구간에 이름을 모르는 운동이 있다'); await look(put(s, 6)); eq(NG.Mid.line(s).ask, false, '다음 구간으로 넘어가면 묻지 않는다');
  const q = put(setup(), 1); ans = [A([e(1, '플랭크', '', 'low')])]; await look(q); eq([NG.Mid.line(q), NG.Mid.words(q)], [{ n: [{ n: '플랭크', sure: false }], ask: false }, []], '짐작만 한 이름은 확실하지 않다고 보이고 받아쓰기에는 알려 주지 않는다');
  // 동의를 거두면 알려 주지 않는다
  s = put(setup(), 3); ans = [A([e(3, '바벨 스쿼트', '스커트')])]; await look(s); eq(NG.Mid.words(s), ['바벨 스쿼트']); S.members[0].consent.rec = false; eq(NG.Mid.words(s), []);
});

(async () => {
  let bad = 0, n = 0;
  for (const [name, fn] of T) { try { await fn(); console.log('ok ' + (++n) + ' ' + name); } catch (x) { bad++; console.log('FAIL ' + name + '\n' + ((x && x.stack) || x)); } }
  Date.now = realNow; console.log(bad ? bad + '건 실패' : '모두 통과 (' + n + ')'); process.exit(bad ? 1 : 0);
})();
