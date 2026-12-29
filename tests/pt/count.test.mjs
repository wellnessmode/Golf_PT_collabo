// 횟수 승인 길(/pt-count) 테스트 — node tests/pt/count.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장소의 진짜 워커 코드를 가짜 R2 로 돌린다. 계정 이름은 워커 소스에서 읽고 화면에 적지 않는다. 회원 이름은 모두 지어낸 것이다.
import assert from 'node:assert/strict';
import { loadNew, newSource, fakeBucket, call, ptAccounts, mintPtToken, fakeClock } from './_worker_harness.mjs';

const SRC = newSource(), ACC = ptAccounts(SRC), OPEN = '__meta/ptcount/open.json';
let fails = 0, count = 0;
const say = console.log;
const hide = (s) => [ACC.admin].concat(ACC.staff).reduce((a, n, i) => a.split(n).join('계정' + i), String(s));
async function t(name, fn) {
  count++;
  try { await fn(); console.log = say; console.log('ok ' + name); }
  catch (e) { console.log = say; fails++; console.log('NOT OK ' + name + '\n   ' + hide((e && e.stack) || e).split('\n').join('\n   ')); }
}
// 폰 셋: 대표, 선생님 둘
async function setup(opt) {
  const worker = await loadNew(), env = { APP_API_KEY: 'test-app-key', BUCKET: fakeBucket(opt) }, tok = {};
  for (const [k, u] of [['admin', ACC.admin], ['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) tok[k] = await mintPtToken(worker, env, u);
  const req = (who, method, q, body, headers) => call(worker, env, method, '/pt-count' + (q || ''), { headers: Object.assign(who ? { 'X-PT-Token': tok[who] || who } : {}, body === undefined ? {} : { 'Content-Type': 'application/json' }, headers), body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  return {
    worker, env, tok, req,
    get: (who, q) => req(who, 'GET', q), post: (who, b) => req(who, 'POST', '', b),
    open: () => env.BUCKET.json(OPEN), logs: () => env.BUCKET.keys('__meta/ptcount/log/').map((k) => [k.slice(-11, -5), env.BUCKET.json(k).log]),
  };
}
const NOW = () => Date.now();
const ask = (id, o) => Object.assign({ op: 'ask', id, mkey: 'm_1', name: '김회원', was: { t: 30, u: 14 }, to: { t: 40, u: 21 }, why: '종이 일지와 맞춤', at: NOW() - 1000 }, o);
const item = (id, k, o) => Object.assign({ id, k, mkey: 'm_1', name: '김회원', at: NOW() - 1000 }, o);
const month = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 7).replace('-', '');

await t('로그인하지 않았으면 401, 저장소를 읽지 못하면 로그인이 풀린 것으로 답하지 않는다', async () => {
  const s = await setup();
  for (const who of ['', 'ptk1.x.y', s.tok.kim.slice(0, -3) + 'abc']) { assert.equal((await s.get(who)).status, 401); assert.equal((await s.post(who, ask('l_1'))).status, 401); }
  assert.equal((await s.req('', 'GET', '', undefined, { 'X-API-Key': 'test-app-key' })).status, 401, '공용 열쇠로는 열리지 않는다');
  assert.equal(s.open(), null);
  s.env.BUCKET.fail = (what, key) => (key === OPEN ? 'down' : ''); assert.equal((await s.get('kim')).status, 500); s.env.BUCKET.fail = null;
  for (const m of ['PUT', 'DELETE']) assert.equal((await s.req('admin', m, '', '{}')).status, 405);
  for (const b of ['{x', '[]', '{}', '{"op":"nope"}']) assert.equal((await s.post('kim', b)).status, 400);
});
await t('/__ver 가 이 길이 있다고 알린다', async () => {
  const s = await setup(), r = await call(s.worker, s.env, 'GET', '/__ver');
  assert.deepEqual(r.json.count, { v: 1 }); assert.ok(r.json.rev >= 2026122901);
});
await t('처음부터 잠겨 있다. 요청은 대표에게만 이름과 횟수가 보이고, 선생님은 물어본 요청의 상태만 안다', async () => {
  const s = await setup(), g0 = await s.get('kim');
  assert.deepEqual([g0.status, g0.json, g0.headers['cache-control']], [200, { ok: true, v: 1, admin: false, lock: { on: true, at: 0 }, req: [] }, 'no-store']);
  const a = await s.post('kim', ask('l_1')); assert.equal(a.status, 200); assert.deepEqual(a.json.req.map((x) => [x.id, x.st]), [['l_1', 'wait']]);
  await s.post('lee', ask('l_2', { mkey: 'm_2', name: '이회원', why: '재등록을 빠뜨림' }));
  assert.deepEqual((await s.get('kim')).json.req, []);
  assert.deepEqual((await s.get('kim', '?ids=l_1,l_9')).json.req.map((x) => [x.id, x.st]), [['l_1', 'wait']], '모르는 id 는 빠진다');
  for (const r of [a, await s.get('kim', '?ids=l_1'), await s.get('lee', '?ids=l_1')]) assert.ok(!/김회원|종이 일지|"was"|"u"/.test(r.text), '선생님 폰에는 이름·횟수를 돌려주지 않는다');
  const d = (await s.get('admin')).json; assert.equal(d.admin, true);
  assert.deepEqual(d.req.map((x) => [x.id, x.u === ACC.staff[0] ? 'kim' : x.u === ACC.staff[1] ? 'lee' : '?', x.n, x.was, x.to, x.why, x.st]), [['l_1', 'kim', '김회원', { t: 30, u: 14 }, { t: 40, u: 21 }, '종이 일지와 맞춤', 'wait'], ['l_2', 'lee', '이회원', { t: 30, u: 14 }, { t: 40, u: 21 }, '재등록을 빠뜨림', 'wait']]);
});
await t('같은 요청을 다시 보내면(답을 못 받은 폰) 하나만 남고 지금 상태를 답한다', async () => {
  const s = await setup(); await s.post('kim', ask('l_1')); await s.post('admin', { op: 'decide', ids: ['l_1'], yes: true });
  const r = await s.post('kim', ask('l_1', { to: { t: 99, u: 0 } })); assert.deepEqual(r.json.req.map((x) => x.st), ['ok']); assert.equal(s.open().req.length, 1); assert.deepEqual(s.open().req[0].to, { t: 40, u: 21 }, '승인받은 값을 바꿔 치지 못한다');
});
await t('이유나 이름이 없거나 횟수가 이상한 요청은 받지 않는다', async () => {
  const s = await setup();
  for (const o of [{ why: '' }, { why: '  \n ' }, { why: 7 }, { name: '' }, { id: '' }, { id: 'a b' }, { id: null }, { mkey: '../x' }, { was: null }, { to: { t: 40 } }, { to: { t: -1, u: 0 } }, { to: { t: 1.5, u: 0 } }, { to: { t: '40', u: 1 } }, { to: { t: 10000, u: 1 } }]) assert.equal((await s.post('kim', ask('l_1', o))).status, 400, JSON.stringify(o));
  assert.equal(s.open(), null);
  await s.post('kim', ask('l_2', { why: '가'.repeat(500), name: '나'.repeat(90), at: 5 })); const q = s.open().req[0]; assert.deepEqual([q.why.length, q.n.length, q.at === q.rv], [200, 30, true], '긴 글은 자르고, 크게 틀린 시각은 받은 때로');
});
await t('승인·거절은 대표만 한다. 이미 답한 요청은 바뀌지 않는다', async () => {
  const s = await setup(); for (const i of [1, 2, 3, 4]) await s.post(i % 2 ? 'kim' : 'lee', ask('l_' + i));
  for (const b of [{ op: 'decide', ids: ['l_1'], yes: true }, { op: 'lock', on: false }, { op: 'wipe', mkey: 'm_1' }]) assert.equal((await s.post('kim', b)).status, 403);
  assert.deepEqual(s.open().req.map((x) => x.st), ['wait', 'wait', 'wait', 'wait']);
  for (const b of [{ op: 'decide', ids: [], yes: true }, { op: 'decide', ids: ['l_1'] }, { op: 'decide', yes: true }, { op: 'lock' }, { op: 'wipe' }]) assert.equal((await s.post('admin', b)).status, 400);
  const r = await s.post('admin', { op: 'decide', ids: ['l_1', 'l_3', 'l_9'], yes: true }); assert.deepEqual(r.json.req.map((x) => [x.id, x.st, x.by === ACC.admin]), [['l_1', 'ok', true], ['l_2', 'wait', false], ['l_3', 'ok', true], ['l_4', 'wait', false]]);
  await s.post('admin', { op: 'decide', ids: ['l_1', 'l_2'], yes: false, why: '회원에게 먼저 확인해 주세요' });
  assert.deepEqual((await s.get('kim', '?ids=l_1,l_2')).json.req.map((x) => [x.id, x.st, x.re]), [['l_1', 'ok', undefined], ['l_2', 'no', '회원에게 먼저 확인해 주세요']]);
});
await t('폰이 고쳤다고 알리면, 요청에 적힌 값으로 그 달의 기록에 한 번만 남는다', async () => {
  const s = await setup(); await s.post('kim', ask('l_1')); await s.post('kim', { op: 'done', id: 'l_1' }); assert.deepEqual(s.logs(), [], '승인하기 전에는 기록하지 않는다');
  await s.post('admin', { op: 'decide', ids: ['l_1'], yes: true }); for (let i = 0; i < 2; i++) assert.equal((await s.post('kim', { op: 'done', id: 'l_1', to: { t: 1, u: 1 } })).status, 200);
  const l = s.logs(); assert.equal(l.length, 1); assert.equal(l[0][0], month(NOW())); assert.equal(l[0][1].length, 1);
  const e = l[0][1][0]; assert.deepEqual([e.id, e.k, e.n, e.was, e.to, e.why, e.u === ACC.staff[0], e.by === ACC.admin], ['l_1', 'fix', '김회원', { t: 30, u: 14 }, { t: 40, u: 21 }, '종이 일지와 맞춤', true, true]); assert.ok(s.open().req[0].done > 0);
  assert.equal((await s.post('kim', { op: 'done', id: 'l_none' })).status, 200, '없는 요청이면 할 일이 없다');
  await s.post('kim', ask('l_2')); await s.post('admin', { op: 'decide', ids: ['l_2'], yes: false }); for (const id of ['l_1', 'l_2']) await s.post('kim', { op: 'cancel', id }); assert.deepEqual(s.open().req.map((x) => [x.st, x.n]), [['ok', '김회원'], ['no', '김회원']], '이미 고쳤거나 거절된 요청은 거둘 것이 없다');
});
await t('기록을 남기지 못했으면 고쳤다는 표시도 남기지 않고, 다시 알리면 된다', async () => {
  const s = await setup(), C = fakeClock(); try {
    const p = (who, b) => { const r = s.post(who, b); return C.run(8000).then(() => r); };
    await p('kim', ask('l_1')); await p('admin', { op: 'decide', ids: ['l_1'], yes: true });
    s.env.BUCKET.fail = (what, key) => (what === 'put' && /\/log\//.test(key) ? 'down' : ''); const r = await p('kim', { op: 'done', id: 'l_1' }); assert.deepEqual([r.status, r.json.error, r.headers['retry-after']], [503, 'busy', '3']); assert.ok(!s.open().req[0].done);
    s.env.BUCKET.fail = null; assert.equal((await p('kim', { op: 'done', id: 'l_1' })).status, 200); assert.ok(s.open().req[0].done > 0); assert.equal(s.logs()[0][1].length, 1);
  } finally { C.restore(); }
});
await t('거둔 요청은 이름·횟수·이유를 지우고 거두었다는 표시만 남긴다: 같은 자료를 가진 다른 폰이 다시 보내도 살아나지 않는다. 승인한 뒤에 거두면 고치지 않은 것으로 남는다', async () => {
  const s = await setup(); await s.post('kim', ask('l_1')); await s.post('kim', ask('l_2'));
  assert.deepEqual((await s.post('kim', { op: 'cancel', id: 'l_1' })).json.req.map((x) => [x.id, x.st]), [['l_1', 'cx']]); assert.equal((await s.post('kim', { op: 'cancel', id: 'l_1' })).status, 200, '두 번 거두어도 괜찮다');
  assert.deepEqual(Object.keys(s.open().req[0]).sort(), ['dAt', 'id', 'mk', 'st', 'u']); assert.deepEqual((await s.post('kim', ask('l_1'))).json.req.map((x) => x.st), ['cx']);
  assert.equal((await s.post('admin', { op: 'decide', ids: ['l_1', 'l_2'], yes: true })).json.req[0].st, 'cx', '거둔 요청은 승인되지 않는다');
  assert.deepEqual((await s.post('kim', { op: 'cancel', id: 'l_2' })).json.req.map((x) => x.st), ['cx']);
  await s.post('kim', { op: 'done', id: 'l_2' }); assert.deepEqual(s.logs(), []); assert.deepEqual(s.open().req.map((x) => [x.id, x.st, x.n]), [['l_1', 'cx', undefined], ['l_2', 'cx', undefined]]);
  assert.deepEqual((await s.post('kim', { op: 'cancel', id: 'nope' })).json.req, []);
});
await t('잠금을 풀면 요청이 바로 승인된 것이 되고, 앞서 온 요청은 대표의 답을 기다린다. 대표 폰의 요청도 바로 승인이다', async () => {
  const s = await setup(); await s.post('kim', ask('l_1')); const r = await s.post('admin', { op: 'lock', on: false }); assert.equal(r.json.lock.on, false); assert.equal((await s.get('kim')).json.lock.on, false);
  assert.deepEqual((await s.post('kim', ask('l_2'))).json.req.map((x) => [x.id, x.st, x.auto]), [['l_2', 'ok', 1]]); assert.equal(s.open().req[0].st, 'wait');
  assert.equal((await s.post('admin', { op: 'lock', on: true })).json.lock.on, true); assert.deepEqual((await s.post('lee', ask('l_3'))).json.req.map((x) => x.st), ['wait']); assert.deepEqual((await s.post('admin', ask('l_4'))).json.req.map((x) => x.st), ['wait', 'ok', 'wait', 'ok']);
});
await t('횟수가 달라진 다른 일을 모아 적고, 대표만 달마다 읽는다', async () => {
  const s = await setup(), m = month(NOW());
  const r = await s.post('kim', { op: 'log', items: [item('l_1', 'add', { q: 10, why: 'PT 10회 등록' }), item('un_1', 'undo', { q: 1 }), item('d_1', 'del', { was: { t: 30, u: 14 } }), item('x', 'nope'), { k: 'add' }, null, item('l_1', 'add', { q: 99 })] }); assert.deepEqual([r.status, r.json], [200, { ok: true, n: 4 }]);
  await s.post('kim', { op: 'log', items: [item('l_1', 'add', { q: 77 }), item('r_1', 'reg', { to: { t: 20, u: 3 }, q: 1.5 })] });
  const g = await s.get('admin', '?log=' + m); assert.equal(g.json.m, m); assert.deepEqual(g.json.log.map((x) => [x.id, x.k, x.n, x.q, x.was, x.to, x.why]).slice(0, 3), [['l_1', 'add', '김회원', 10, undefined, undefined, 'PT 10회 등록'], ['un_1', 'undo', '김회원', 1, undefined, undefined, undefined], ['d_1', 'del', '김회원', undefined, { t: 30, u: 14 }, undefined, undefined]]);
  assert.deepEqual(g.json.log.map((x) => x.id), ['l_1', 'un_1', 'd_1', 'r_1'], '같은 id 는 한 번만'); assert.deepEqual([g.json.log[3].to, g.json.log[3].q], [{ t: 20, u: 3 }, undefined]);
  assert.equal((await s.get('kim', '?log=' + m)).status, 403); for (const x of ['2026', '202613', '../x', '']) assert.equal((await s.get('admin', '?log=' + encodeURIComponent(x))).status, 400); assert.deepEqual((await s.get('admin', '?log=202001')).json.log, []);
  assert.equal((await s.post('kim', { op: 'log', items: [] })).status, 400);
  const kinds = ['add', 'undo', 'conf', 'reg', 'del', 'imp', 'crm', 'fix']; await s.post('lee', { op: 'log', items: kinds.map((k) => item('k_' + k, k, { to: { t: 20, u: 3 } })) }); assert.deepEqual((await s.get('admin', '?log=' + m)).json.log.slice(4).map((x) => [x.id, x.k]), kinds.map((k) => ['k_' + k, k]), '앱이 보내는 갈래를 모두 받는다');
});
await t('답한 요청은 60일, 기록은 12달이 지나면 지운다. 답을 기다리는 요청은 지우지 않는다', async () => {
  const s = await setup(), real = Date.now, DAY = 86400000, t0 = Date.UTC(2026, 11, 28, 3); let now = t0; Date.now = () => now;
  try {
    // 로그인 토큰의 기한에 걸리지 않게, 시간이 흐를 때마다 새로 로그인한 것으로 한다
    const again = async () => { for (const [k, u] of [['admin', ACC.admin], ['kim', ACC.staff[0]]]) { s.env.BUCKET._store.delete('__meta/ptacct/' + [...SRC.matchAll(/const PT_USERS = \[([^\]]*)\]/g)][0][1].split(',').map((x) => x.trim().slice(1, -1)).indexOf(u) + '.json'); s.worker = await loadNew(); s.tok[k] = await mintPtToken(s.worker, s.env, u); } };
    const post = (who, b) => call(s.worker, s.env, 'POST', '/pt-count', { headers: { 'X-PT-Token': s.tok[who], 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    await again(); await post('kim', ask('l_1')); await post('kim', ask('l_2')); await post('admin', { op: 'decide', ids: ['l_1'], yes: false }); await post('kim', { op: 'log', items: [item('a_0', 'add', { q: 1 })] });
    now = t0 + 59 * DAY; await again(); await post('kim', ask('l_3')); assert.deepEqual(s.open().req.map((x) => x.id), ['l_1', 'l_2', 'l_3']);
    now = t0 + 61 * DAY; await again(); await post('kim', ask('l_4')); assert.deepEqual(s.open().req.map((x) => x.id), ['l_2', 'l_3', 'l_4']);
    for (let i = 1; i <= 13; i++) { now = Date.UTC(2026, 11 + i, 5, 3); await again(); await post('kim', { op: 'log', items: [item('a_' + i, 'add', { q: 1 })] }); if (i === 12) assert.equal(s.logs()[0][0], '202612', '12달 앞까지는 남는다'); }
    assert.deepEqual([s.logs()[0][0], s.logs().length, s.logs().pop()[0]], ['202701', 13, '202801']);
    now = Date.UTC(2028, 0, 31, 16); await again(); await post('kim', { op: 'log', items: [item('a_k', 'add', { q: 1 })] }); assert.deepEqual(s.logs().pop().map((x) => x[0].id || x), ['202802', 'a_k'], '달은 한국시간으로 나눈다');
    s.env.BUCKET._store.get('__meta/ptcount/log/202802.json').buf = Buffer.from(JSON.stringify({ log: Array.from({ length: 4000 }, (x, i) => ({ id: 'o_' + i })) })); await post('kim', { op: 'log', items: [item('a_n', 'add', { q: 1 })] }); const l = s.logs().pop()[1]; assert.deepEqual([l.length, l[0].id, l[3999].id], [4000, 'o_1', 'a_n'], '한 달에 4,000줄까지. 넘으면 오래된 것부터 지운다');
  } finally { Date.now = real; }
});
await t('두 폰이 함께 보내도 하나도 잃지 않는다(같은 키는 1초에 한 번만 쓸 수 있다)', async () => {
  const C = fakeClock(); console.log = () => { }; try {   // 함께 온 요청의 서버 기록은 섞여서 가로채지 못한다: 화면에 찍지 않는다
    const S = setup({ strict: true }); await C.run(60000); const s = await S;
    const l = [s.post('kim', ask('l_1')), s.post('lee', ask('l_2')), s.post('kim', ask('l_3')), s.post('lee', { op: 'log', items: [item('a_1', 'add', { q: 1 })] }), s.post('kim', { op: 'log', items: [item('a_2', 'add', { q: 1 })] })]; await C.run(30000);
    assert.deepEqual((await Promise.all(l)).map((r) => r.status), [200, 200, 200, 200, 200]); assert.deepEqual(s.open().req.map((x) => x.id).sort(), ['l_1', 'l_2', 'l_3']); assert.deepEqual(s.logs()[0][1].map((x) => x.id).sort(), ['a_1', 'a_2']);
    s.env.BUCKET.fail = (what, key) => (what === 'put' && key === OPEN ? 'down' : ''); const p = s.post('kim', ask('l_4')); await C.run(30000); assert.equal((await p).status, 503); assert.equal(s.open().req.length, 3);
    // 1초 제한이 없어도, 같은 내용을 읽고 저마다 고쳐 쓴 것 가운데 늦은 쪽은 다시 읽고 쓴다
    const S2 = setup(); await C.run(60000); const s2 = await S2, B = s2.env.BUCKET, get = B.get; let n = 0, go; const all = new Promise((r) => { go = r; });
    B.get = async function (k) { const x = await get.apply(B, arguments); if (k === OPEN && n < 3) { if (++n === 3) go(); await all; } return x; };   // 셋이 모두 읽은 다음에야 쓰기가 시작된다
    const l2 = ['b_1', 'b_2', 'b_3'].map((id, i) => s2.post(i ? 'kim' : 'lee', ask(id))); await C.run(30000); assert.deepEqual((await Promise.all(l2)).map((r) => r.status), [200, 200, 200]); assert.deepEqual(s2.open().req.map((x) => x.id).sort(), ['b_1', 'b_2', 'b_3']);
  } finally { C.restore(); }
});
await t('기다리는 요청이 너무 많으면 더 받지 않는다', async () => {
  const s = await setup(); await s.post('kim', ask('l_0')); const o = s.open(); for (let i = 1; i < 300; i++) o.req.push(Object.assign({}, o.req[0], { id: 'l_' + i }));
  await s.env.BUCKET.put(OPEN, JSON.stringify(o)); const r = await s.post('kim', ask('l_x')); assert.deepEqual([r.status, s.open().req.length], [429, 300]); assert.equal((await s.post('kim', ask('l_5'))).status, 200, '이미 보낸 요청의 상태는 답한다');
});
await t('회원이 지워 달라고 하면: 그 회원의 끝난 요청과 모든 달의 기록을 지우고, 아직 끝나지 않은 요청은 남긴다', async () => {
  const s = await setup(); await s.env.BUCKET.put('__meta/ptcount/log/' + month(NOW() - 40 * 86400000) + '.json', JSON.stringify({ log: [Object.assign(item('o_1', 'add'), { mk: 'm_1' }), Object.assign(item('o_2', 'add'), { mk: 'm_2' })] }));
  for (const i of [1, 2, 3, 4]) await s.post('kim', ask('l_' + i, i === 4 ? { mkey: 'm_2' } : {})); await s.post('admin', { op: 'decide', ids: ['l_1', 'l_4'], yes: false }); await s.post('admin', { op: 'decide', ids: ['l_2'], yes: true });
  await s.post('kim', { op: 'log', items: [item('a_1', 'add'), item('a_2', 'add', { mkey: 'm_2' })] }); const r = await s.post('admin', { op: 'wipe', mkey: 'm_1' });
  assert.deepEqual(r.json.req.map((x) => [x.id, x.st]), [['l_2', 'ok'], ['l_3', 'wait'], ['l_4', 'no']]); assert.deepEqual(s.logs().map((x) => x[1].map((y) => y.id)), [['o_2'], ['a_2']]);
});
await t('저장한 것은 이 길 말고는 읽거나 고치거나 지울 수 없고, 서버의 기록에 회원 이름과 이유가 남지 않는다', async () => {
  const s = await setup(), r = await s.post('kim', ask('l_1')), H = { 'X-API-Key': 'test-app-key', 'X-PT-Token': s.tok.kim };
  for (const m of ['GET', 'HEAD', 'PUT', 'DELETE']) { const x = await call(s.worker, s.env, m, '/' + OPEN, { headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: m === 'PUT' ? '{}' : undefined }); assert.ok(x.status >= 400, m + ' ' + x.status); assert.ok(!/김회원/.test(x.text)); }
  assert.equal(s.open().req.length, 1); const l = await call(s.worker, s.env, 'GET', '/__list', { headers: H }); assert.ok(!/ptcount/.test(l.text));
  const lines = r.logs.concat((await s.get('admin')).logs); assert.equal(lines.length, 2); assert.equal(lines[0].route, 'pt-count'); assert.ok(!/김회원|종이 일지|m_1/.test(JSON.stringify(lines)));
});
say(fails ? fails + ' of ' + count + ' FAILED' : 'all ' + count + ' passed'); process.exit(fails ? 1 : 0);
