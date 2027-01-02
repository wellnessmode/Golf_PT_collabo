// 앱을 나가도 이어지는 정리(/pt-job 과 Cron) 테스트 — node tests/pt/job.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장소의 진짜 워커 코드를 가짜 R2·가짜 Anthropic·가짜 시계로 돌린다. 계정 이름은 워커 소스에서 읽고 화면에 적지 않는다. 수업 내용은 모두 지어낸 것이다.
import assert from 'node:assert/strict';
import { loadNew, newSource, fakeBucket, fakeClock, call, ptAccounts, mintPtToken, mockFetch, jsonRes } from './_worker_harness.mjs';

const SRC = newSource(), ACC = ptAccounts(SRC), DIR = '__meta/ptjob/', MIN = 60000;
let fails = 0, count = 0;
const say = console.log, hide = (s) => [ACC.admin].concat(ACC.staff).reduce((a, n, i) => a.split(n).join('계정' + i), String(s));
const SYS = '당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다. 받아쓴 글에 있는 것만 적습니다.';
const SCHEMA = { type: 'object', additionalProperties: false, required: ['exercises'], properties: { exercises: { type: 'array', items: { type: 'string' } } } };
const BODY = (over) => ({ model: 'claude-opus-5-6', max_tokens: 32000, system: SYS, messages: [{ role: 'user', content: '{"segments":[{"i":1,"t":"브릿지 열다섯 개"}]}' }], output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } }, stream: true, ...(over || {}) });
const sse = (end) => ['event: message_start\ndata: {"type":"message_start","message":{"model":"claude-opus-5-6"}}\n\n', 'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"{\\"exercises\\":[\\"브릿지\\"]}"}}\n\n']
  .concat(end === false ? [] : ['event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n', 'event: message_stop\ndata: {"type":"message_stop"}\n\n']).join('');
const answer = (end) => () => new Response(sse(end), { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8' } });

// 기다리는 시간은 실제 값 그대로 두고 시계만 빨리 감는다
async function t(name, fn, more) {
  count++;
  const clock = fakeClock(Date.UTC(2026, 11, 30, 4)), logs = [];
  let ai = answer();
  const net = mockFetch([{ match: 'api.anthropic.com', reply: (rec, i) => ai(rec, i) }]);
  console.log = (...a) => { logs.push(a.join(' ')); };   // 서버의 기록에는 계정 이름이 있다: 화면에 내보내지 않는다
  try {
    const worker = await loadNew(), env = Object.assign({ APP_API_KEY: 'test-app-key', ANTHROPIC_API_KEY: 'sk-ant-FAKE', ADMIN_KEY: 'adm', BUCKET: fakeBucket() }, more), tok = {};
    for (const [k, u] of [['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) tok[k] = await mintPtToken(worker, env, u);
    const s = {
      env, B: env.BUCKET, clock, logs, net: net.calls, worker,
      ai: (f) => { ai = f; },
      go: (m, id, body, who, h) => call(s.worker, env, m, '/pt-job' + (id === null ? '' : '?id=' + id), { headers: Object.assign(who === '' ? {} : { 'X-PT-Token': tok[who || 'kim'] || who }, h), body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }),
      // 1분마다 불리는 일 한 번. 기다리는 일이 있으면 시계를 조금씩 감고, 10초가 지나도 끝나지 않으면 두고 나온다(돌려주는 값.done)
      cron: async () => { const run = { done: false }; s.worker.scheduled({}, env).then(() => { run.done = true; }); await clock.settle(); for (let i = 0; i < 40 && !run.done; i++) await clock.run(250); return run; },
      keys: () => s.B.keys(DIR).map((k) => k.slice(DIR.length)).filter((k) => k !== 'clean' && k !== 'w/on').map((k) => k.replace(/^(\w)\/\d-/, '$1/')),
    };
    await fn(s);
    console.log = say; console.log('ok ' + name);
  } catch (e) { console.log = say; fails++; console.log('NOT OK ' + name + '\n   ' + hide((e && e.stack) || e).split('\n').join('\n   ')); }
  finally { net.restore(); clock.restore(); }
}

await t('맡기기: 로그인한 앱의 수업 일지 정리만 받고, 물을 글을 정해진 칸으로만 다시 조립해 둔다', async (s) => {
  for (const who of ['', 'ptk1.x.y']) for (const m of ['PUT', 'POST', 'GET', 'DELETE']) assert.equal((await s.go(m, 'j1', m === 'PUT' ? BODY() : undefined, who)).status, 401);
  assert.equal((await s.go('PUT', 'j1', BODY(), '', { 'X-API-Key': 'test-app-key' })).status, 401, '공용 열쇠로는 맡기지 못한다');
  for (const id of [null, '', 'a/b', '..%2Fx', 'a'.repeat(81)]) assert.equal((await s.go('PUT', id, BODY())).status, 400);
  for (const b of ['', '[]', '{x', BODY({ model: 'claude-haiku-4-5' }), BODY({ messages: [] }), BODY({ messages: [{ role: 'user', content: [{ type: 'image' }] }] }), BODY({ system: '당신은 다른 일을 하는 보조자입니다.' }), BODY({ system: undefined })]) assert.equal((await s.go('PUT', 'j1', b)).status, 400);
  assert.equal((await s.go('PUT', 'j1', BODY({ x: 'a'.repeat(601 * 1024) }))).status, 413); assert.equal((await s.go('PATCH', 'j1', BODY())).status, 405);
  assert.deepEqual(s.keys(), [], '받지 않은 것은 남기지 않는다');
  const r = await s.go('PUT', 'j1', BODY({ stream: false, temperature: 0.2, tools: [{ name: 'x' }], app: 'pt' })); assert.deepEqual([r.status, r.json], [200, { ok: true, on: false }]);
  const q = s.B.json(s.B.keys(DIR + 'q/')[0]); assert.deepEqual(q, BODY(), '흘려받는 모양으로, 정해진 칸만');
  assert.deepEqual([s.keys(), s.net.length], [['q/j1', 'w/j1'], 0], '맡긴 것만으로는 묻지 않는다');
  assert.ok(!r.logs.some((l) => JSON.stringify(l).includes('브릿지')), '기록에 수업 내용이 남지 않는다');
});
await t('Cron 이 도는지 알려 준다: 돌지 않으면 앱을 나가도 된다고 말하지 않게', async (s) => {
  const on = async () => (await s.go('PUT', 'j' + Date.now(), BODY())).json.on;
  assert.equal(await on(), false); await s.cron(); assert.equal(await on(), true);
  await s.clock.run(19 * MIN); assert.equal(await on(), true); await s.clock.run(2 * MIN); assert.equal(await on(), false, '스무 분 넘게 돌지 않았다');
  const ops = s.B.ops; await s.cron(); await s.clock.run(MIN); const a = ops.a; await s.cron(); assert.ok(ops.a - a <= 6, '표시는 10분에 한 번만 새로 적는다');
});
await t('폰의 소식이 오는 동안에는 대신하지 않는다. 끊기면 대신 묻고, 돌아온 폰이 답을 그대로 받아 간다', async (s) => {
  await s.go('PUT', 'j1', BODY()); await s.cron();
  for (let i = 0; i < 8; i++) { await s.clock.run(45000); const r = await s.go('POST', 'j1'); assert.deepEqual([r.status, r.json], [200, { ok: true, st: 'wait' }]); await s.clock.run(15000); await s.cron(); }
  assert.equal(s.net.length, 0, '8분 동안 소식이 왔다');
  await s.clock.run(45000); await s.cron(); assert.equal(s.net.length, 0, '1분에 한 번만 오는 폰도 있다'); await s.clock.run(20000); await s.cron();
  assert.equal(s.net.length, 1); const c = s.net[0]; assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.deepEqual(c.json, { ...BODY(), fallbacks: 'default' }); assert.deepEqual(c.headers, { 'content-type': 'application/json', 'x-api-key': 'sk-ant-FAKE', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' });
  assert.deepEqual(s.keys(), ['a/j1'], '물을 글은 답을 받자마자 지운다'); assert.equal(s.B.first('__meta/ai-pt/').n, 1, '하루 횟수에 센다');
  await s.clock.run(MIN); await s.cron(); assert.equal(s.net.length, 1, '한 번 답을 받았으면 다시 묻지 않는다');
  const g = await s.go('GET', 'j1'); assert.deepEqual([g.status, g.text, g.headers['content-type'], g.headers['cache-control'], g.headers['access-control-allow-origin']], [200, sse(), 'text/event-stream; charset=utf-8', 'no-store', '*']);
  assert.equal((await s.go('GET', 'j1')).text, sse(), '받다가 끊겨도 다시 받을 수 있게, 앱이 지울 때까지 둔다'); assert.equal((await s.go('DELETE', 'j1')).status, 200); assert.deepEqual([s.keys(), (await s.go('GET', 'j1')).status], [[], 404]);
  assert.ok(!s.logs.some((l) => l.includes('브릿지')), '기록에 수업 내용이 남지 않는다');
});
await t('서버가 묻는 동안: 상태를 알려 주고, 뒤늦은 소식이나 다음 Cron 이 끼어들지 않는다', async (s) => {
  let done; s.ai(() => new Promise((r) => { done = r; }));
  await s.go('PUT', 'j1', BODY()); assert.deepEqual((await s.go('GET', 'j1')).json, { ok: true, st: 'wait' });
  await s.clock.run(80000); const run = await s.cron(); assert.deepEqual([s.net.length, run.done], [1, false]);
  await s.clock.run(55000); assert.deepEqual((await s.go('GET', 'j1')).json, { ok: true, st: 'run', ms: 65000 }); assert.deepEqual((await s.go('POST', 'j1')).json, { ok: true, st: 'run' });
  await s.cron(); await s.clock.run(MIN); await s.cron(); assert.equal(s.net.length, 1, '두 번 묻지 않는다');
  done(answer()()); await s.clock.run(1000); assert.deepEqual([run.done, s.keys(), (await s.go('GET', 'j1')).text], [true, ['a/j1'], sse()]);
});
await t('폰이 먼저 끝내고 지웠으면 서버의 답은 남기지 않는다. 같은 때 소식이 왔으면 물러난다', async (s) => {
  let done; s.ai(() => new Promise((r) => { done = r; }));
  await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); const run = await s.cron(); await s.go('DELETE', 'j1'); done(answer()()); await s.clock.run(1000); assert.deepEqual([run.done, s.keys()], [true, []]);
  await s.go('PUT', 'j2', BODY()); await s.clock.run(80000);
  // Cron 이 읽고 쓰는 사이에 폰의 소식이 들어온다
  const put = s.B.put.bind(s.B); let once = 0; s.B.put = async (k, b, o) => { if (!once && /w\/\d-j2/.test(k) && /"run"/.test(String(b))) { once = 1; await s.go('POST', 'j2'); } return put(k, b, o); };
  const n = s.net.length; await s.cron(); assert.deepEqual([once, s.net.length - n, (await s.go('GET', 'j2')).json.st], [1, 0, 'wait']);
});
await t('묻는 사이에 폰이 돌아와 같은 이름으로 새로 맡겼으면, 앞의 물음이 끝나도 새로 맡긴 것을 지우지도 답을 섞지도 않는다', async (s) => {
  const end = []; s.ai(() => new Promise((r) => { end.push(r); }));
  for (const [i, last] of [[0, () => answer()()], [1, () => jsonRes({ type: 'error', error: { type: 'authentication_error', message: 'x' } }, 401)]]) {
    const id = 'j' + i; await s.go('PUT', id, BODY()); await s.clock.run(80000); const run = await s.cron(); await s.go('PUT', id, BODY({ messages: [{ role: 'user', content: '새로 물을 글' }] }));
    end[end.length - 1](last()); await s.clock.run(1000); assert.deepEqual([run.done, s.keys().filter((k) => k.endsWith(id)), (await s.go('GET', id)).json], [true, ['q/' + id, 'w/' + id], { ok: true, st: 'wait' }]);
    assert.equal((await s.go('POST', id)).status, 200); assert.ok(JSON.stringify(s.B.json(s.B.keys(DIR + 'q/').find((k) => k.endsWith(id)))).includes('새로 물을 글')); await s.go('DELETE', id);
  }
});
await t('뒤늦게 실패한 앞의 물음은, 그사이 다시 맡은 물음을 건드리지 않는다', async (s) => {
  const end = []; s.ai(() => new Promise((r) => { end.push(r); })); await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); await s.clock.run(11 * MIN); await s.cron(); assert.equal(s.net.length, 2);
  end[0](jsonRes({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 529)); await s.clock.run(1000); assert.equal((await s.go('GET', 'j1')).json.st, 'run'); await s.cron(); assert.equal(s.net.length, 2, '세 번째로 묻지 않는다');
  end[1](answer()()); await s.clock.run(1000); assert.deepEqual(s.keys(), ['a/j1']);
});
await t('같은 것을 1초 안에 또 맡겨도(고른 모델이 바로 붐빈다고 답함) 받는다. 저장소가 끝내 받지 않으면 실패로 알린다', async (s) => {
  s.env.BUCKET = s.B = fakeBucket({ strict: true });
  assert.equal((await s.go('PUT', 'j1', BODY())).status, 200); const p = s.go('PUT', 'j1', BODY({ model: 'claude-sonnet-5-6' })); await s.clock.run(4000); const r = await p; assert.deepEqual([r.status, r.json.ok], [200, true]);
  assert.equal(s.B.json(s.B.keys(DIR + 'q/')[0]).model, 'claude-sonnet-5-6'); assert.deepEqual(s.keys(), ['q/j1', 'w/j1']);
  s.B.put = async () => { throw new Error('put: down'); }; const q = s.go('PUT', 'j2', BODY()); await s.clock.run(9000); assert.ok((await q).status >= 500);
});
await t('붐비거나 끊기면 1분마다 세 번까지 묻고, 그래도 안 되면 맡긴 것을 지운다(폰이 스스로 다시 한다)', async (s) => {
  const three = [() => jsonRes({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 529), answer(false), () => { throw new TypeError('fetch failed'); }];
  s.ai((r, i) => three[i](r)); await s.go('PUT', 'j1', BODY()); await s.clock.run(80000);
  for (let i = 1; i <= 3; i++) { await s.cron(); assert.deepEqual([s.net.length, s.keys()], [i, ['q/j1', 'w/j1']], i + '번째'); assert.equal((await s.go('GET', 'j1')).json.st, 'wait'); await s.clock.run(80000); }
  await s.cron(); assert.deepEqual([s.net.length, s.keys(), (await s.go('GET', 'j1')).status, (await s.go('POST', 'j1')).status], [3, [], 404, 404]);
  s.ai((r, i) => (i === 3 ? jsonRes({ error: { message: 'slow' } }, 429) : answer()())); await s.go('PUT', 'j2', BODY()); await s.clock.run(80000); await s.cron(); await s.clock.run(80000); await s.cron(); assert.deepEqual(s.keys(), ['a/j2'], '두 번째에 되면 그 답을 쓴다');
});
await t('다시 물어도 같은 거절이면 바로 그만둔다. 대체 모델 기능을 받지 않으면 그것만 빼고 한 번 더', async (s) => {
  s.ai(() => jsonRes({ type: 'error', error: { type: 'authentication_error', message: 'x' } }, 401)); await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); assert.deepEqual([s.net.length, s.keys()], [1, []]);
  s.ai((r) => (r.json.fallbacks ? jsonRes({ error: { message: 'fallbacks: no' } }, 400) : answer()())); await s.go('PUT', 'j2', BODY()); await s.clock.run(80000); await s.cron();
  assert.deepEqual([s.net.length, 'fallbacks' in s.net[2].json, 'anthropic-beta' in s.net[2].headers, s.keys()], [3, false, false, ['a/j2']]);
});
await t('하루 한도를 다 썼으면 대신 묻지 않는다', async (s) => {
  await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); assert.deepEqual([s.net.length, s.keys()], [0, ['q/j1', 'w/j1']]);
}, { PT_AI_DAILY_CAP: '0' });
await t('하던 서버가 도중에 사라졌으면 10분 뒤에 다시 맡는다. 여섯 시간이 지난 것은 묻지 않고 지운다', async (s) => {
  s.ai(() => new Promise(() => { })); await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); s.ai(answer());
  await s.clock.run(9 * MIN); await s.cron(); assert.equal(s.net.length, 1); await s.clock.run(2 * MIN); await s.cron(); assert.deepEqual([s.net.length, s.keys()], [2, ['a/j1']]);
  await s.go('PUT', 'j2', BODY()); await s.clock.run(6 * 60 * MIN + MIN); await s.cron(); assert.deepEqual([s.net.length, s.keys()], [2, ['a/j1']]);
});
await t('다른 선생님은 보지도 지우지도 못한다. 밖에서 읽거나 고치거나 목록으로 볼 수 없다', async (s) => {
  await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); await s.go('PUT', 'j2', BODY());
  for (const id of ['j1', 'j2']) { assert.equal((await s.go('GET', id, undefined, 'lee')).status, 404); assert.equal((await s.go('POST', id, undefined, 'lee')).status, 404); await s.go('DELETE', id, undefined, 'lee'); }
  assert.deepEqual(s.keys(), ['a/j1', 'q/j2', 'w/j2']);
  for (const k of s.B.keys(DIR)) {
    assert.equal((await call(s.worker, s.env, 'GET', '/' + k)).status, 404); assert.equal((await call(s.worker, s.env, 'GET', '/' + encodeURIComponent(k))).status, 404);
    for (const m of ['PUT', 'DELETE']) assert.ok((await call(s.worker, s.env, m, '/' + k, { headers: { 'X-API-Key': 'test-app-key', 'X-Admin-Key': 'adm', 'Content-Type': 'application/json' }, body: m === 'PUT' ? '{}' : undefined })).status >= 400);
  }
  for (const h of [{ 'X-Admin-Key': 'adm' }, { 'X-API-Key': 'test-app-key' }]) { const l = await call(s.worker, s.env, 'GET', '/__list', { headers: h }); assert.ok(!l.text.includes('ptjob'), l.status + ''); }
  assert.equal(s.keys().length, 3);
});
await t('받아 가지 않은 답은 하루가 지나면 지운다. 같은 표식으로 다시 맡기면 앞의 답을 쓰지 않는다', async (s) => {
  await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); assert.deepEqual(s.keys(), ['a/j1']);
  await s.go('PUT', 'j1', BODY()); assert.deepEqual([s.keys(), (await s.go('GET', 'j1')).json.st], [['q/j1', 'w/j1'], 'wait']); await s.clock.run(80000); await s.cron(); assert.deepEqual(s.keys(), ['a/j1']);
  for (let h = 0; h < 23; h++) { await s.clock.run(60 * MIN); await s.cron(); } assert.deepEqual(s.keys(), ['a/j1']); for (let h = 0; h < 8; h++) { await s.clock.run(60 * MIN); await s.cron(); } assert.deepEqual(s.keys(), []);
  assert.ok(s.B.keys(DIR).includes(DIR + 'w/on'), 'Cron 의 표시는 남는다');
});
await t('저장소가 잠깐 안 되거나 상태가 깨져 있어도 녹음 끊김 알림과 다른 정리를 막지 않는다', async (s) => {
  await s.B.put(DIR + 'w/0-bad', '{broken'); await s.go('PUT', 'j1', BODY()); await s.clock.run(80000); await s.cron(); assert.deepEqual(s.keys(), ['a/j1']);
  s.B.fail = (w, k) => (String(k).indexOf(DIR) === 0 ? 'down' : ''); await s.cron(); assert.ok(s.logs.some((l) => l.includes('"cron-job"'))); assert.ok(s.B.ops.a > 0); s.B.fail = null;
  s.B.fail = (w, k) => (String(k).indexOf('__live/') === 0 ? 'down' : ''); await s.go('PUT', 'j2', BODY()); await s.clock.run(80000); await s.cron(); assert.deepEqual(s.keys(), ['a/j1', 'a/j2'], '알림 쪽이 안 되어도 정리는 한다');
});

console.log(fails ? '\nFAILED ' + fails + ' / ' + count : '\nall ' + count + ' passed');
process.exit(fails ? 1 : 0);
