// 운동 이름 목록(/pt-words)과 일지 확인 기록(/pt-look) 테스트 — node tests/pt/look.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장소의 진짜 워커 코드를 가짜 R2 와 가짜 외부 호출로 돌린다. 계정 이름은 워커 소스에서 읽고 화면에 적지 않는다. 수업 내용은 모두 지어낸 것이다.
import assert from 'node:assert/strict';
import { loadNew, newSource, fakeBucket, call, ptAccounts, mintPtToken, mockFetch, jsonRes } from './_worker_harness.mjs';

const SRC = newSource(), ACC = ptAccounts(SRC), DIR = '__meta/ptlook/', DAY = 86400000;
let fails = 0, count = 0;
const say = console.log;
const hide = (s) => [ACC.admin].concat(ACC.staff).reduce((a, n, i) => a.split(n).join('계정' + i), String(s));
async function t(name, fn) {
  count++;
  try { await fn(); console.log = say; console.log('ok ' + name); }
  catch (e) { console.log = say; fails++; console.log('NOT OK ' + name + '\n   ' + hide((e && e.stack) || e).split('\n').join('\n   ')); }
}
// 읽는 쪽의 열쇠 한 쌍(시험용)
const PAIR = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const PUB = Buffer.from(await crypto.subtle.exportKey('raw', PAIR.publicKey)).toString('base64url');
async function signed(p, at, key) {
  const x = String(at || Date.now()), sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key || PAIR.privateKey, new TextEncoder().encode('pt-look\n' + x + '\n' + p));
  return { 'X-Look-At': x, 'X-Look-Sig': Buffer.from(sig).toString('base64url') };
}
async function setup(more) {
  const worker = await loadNew(), env = Object.assign({ APP_API_KEY: 'test-app-key', BUCKET: fakeBucket(), PT_LOOK_PUB: PUB }, more), tok = {};
  for (const [k, u] of [['admin', ACC.admin], ['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) tok[k] = await mintPtToken(worker, env, u);
  const pt = (who, method, p, body, h) => call(s.worker, env, method, p, { headers: Object.assign(who ? { 'X-PT-Token': tok[who] || who } : {}, h), body });
  const s = {   // s.worker 를 새로 불러온 것으로 바꾸면 새 인스턴스가 받는 셈이다
    worker, env, tok, pt,
    put: (who, id, at, rec) => pt(who, 'PUT', '/pt-look?id=' + id + '&at=' + at, typeof rec === 'string' ? rec : JSON.stringify(rec || { v: 1 })),
    del: (who, ids) => pt(who, 'DELETE', '/pt-look?ids=' + ids),
    look: async (q, at, key) => { const p = '/pt-look' + (q || ''); return call(s.worker, env, 'GET', p, { headers: await signed(p, at, key) }); },
    keys: () => env.BUCKET.keys(DIR + '20').map((k) => k.slice(DIR.length)),
  };
  return s;
}
const kst = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '');
const old = (s, key, days) => { const r = s.env.BUCKET._store.get(key); s.env.BUCKET._store.delete(key); s.env.BUCKET._store.set(key.replace(/\/20\d{6}\//, '/' + kst(Date.now() - days * DAY) + '/'), r); };

await t('/__ver 가 두 길이 있다고 알린다', async () => {
  const s = await setup(), r = await call(s.worker, s.env, 'GET', '/__ver');
  assert.deepEqual([r.json.look, r.json.stt.words], [{ v: 1 }, { v: 1 }]); assert.ok(r.json.rev >= 2026122902);
});

await t('이름을 견주는 법과 부위·단위의 값이 앱과 서버에서 같다', async () => {
  const src = newSource(), at = src.indexOf('const PTW_PARTS'), cut = src.slice(at, src.indexOf('\n}', src.indexOf('function ptwKey', at)) + 2).split('\n').filter((x) => /^(const PTW_PARTS|function ptwKey)/.test(x)).join('\n');
  const srv = new Function(cut + '\nreturn { parts: PTW_PARTS, units: PTW_UNITS, key: ptwKey };')(), { createRequire } = await import('node:module'), req = createRequire(import.meta.url);
  ['exdata', 'util', 'logic'].forEach((f) => req('../../pt/js/' + f + '.js')); const { L, U } = globalThis.NG;
  assert.deepEqual([srv.parts, srv.units], [L.PARTS, ['rep', 'sec', 'min']]);
  for (const x of ['골반 내회전 (밴드)', 'BOX 흉추-신전', '스텝 업/다운', '한 발 · 두 발', '런지_워킹', '1.5 스쿼트, 앉아서', '', null]) assert.equal(srv.key(x), U.norm(x), String(x));
});

// ── 일지 확인 기록 ──
await t('확인 기록: 로그인한 앱만 올리고, 같은 수업을 다시 올리면 바뀐다', async () => {
  const s = await setup(), at = Date.now() - 3600000, i = JSON.parse((await s.pt('kim', 'PUT', '/pt-words', '{"words":[]}')).text).ok;
  assert.equal(i, true);
  for (const who of ['', 'ptk1.x.y']) assert.equal((await s.put(who, 's_1', at)).status, 401);
  assert.equal((await s.pt('', 'PUT', '/pt-look?id=s_1&at=' + at, '{}', { 'X-API-Key': 'test-app-key' })).status, 401, '공용 열쇠로는 올리지 못한다');
  assert.deepEqual(s.keys(), []);
  assert.deepEqual((await s.put('kim', 's_1', at, { a: 1 })).json, { ok: true }); await s.put('kim', 's_1', at, { a: 2 });
  assert.equal(s.keys().length, 1); assert.match(s.keys()[0], new RegExp('^' + kst(at) + '/\\d-s_1\\.json$')); assert.deepEqual(s.env.BUCKET.first(DIR + '20'), { a: 2 });
  await s.put('lee', 's_1', at, { a: 3 }); assert.equal(s.keys().length, 2, '선생님마다 따로 둔다');
});
await t('확인 기록: 관리자의 파일 목록에 나오지 않는다. 다 훑지 못했으면 지웠다고 답하지 않는다', async () => {
  const s = await setup({ ADMIN_KEY: 'adm' }); await s.put('kim', 's_1', Date.now()); await s.env.BUCKET.put('swings/a.mp4', 'x');
  const l = await call(s.worker, s.env, 'GET', '/__list', { headers: { 'X-Admin-Key': 'adm' } }); assert.equal(l.status, 200); assert.ok(l.json.objects.some((o) => o.key === 'swings/a.mp4')); assert.equal(l.json.objects.filter((o) => o.key.indexOf(DIR) === 0).length, 0);
  assert.equal((await s.look()).json.cut, undefined); const B = s.env.BUCKET, list = B.list.bind(B); let n = 0; B.list = async (o) => { n++; return Object.assign({}, await list(Object.assign({}, o, { cursor: undefined })), { truncated: true, cursor: 'c' + n }); };
  assert.equal((await s.look()).json.cut, true); n = 0; const d = await s.del('kim', 's_1,s_2'); assert.deepEqual([d.status, d.json.ok, n, s.keys()], [503, undefined, 20, []], '찾은 것은 지운다'); B.list = list; assert.deepEqual((await s.del('kim', 's_1,s_2')).json, { ok: true, n: 0 });
});
await t('확인 기록: 이상한 표식·시각·본문은 받지 않고, 30일이 지난 수업은 두지 않는다', async () => {
  const s = await setup(), now = Date.now();
  for (const [id, at] of [['', now], ['a/b', now], ['../x', now], ['a b', now], ['s_1', 'x'], ['s_1', 0], ['s_1', -1e18], ['s_1', now + 2 * DAY]]) assert.equal((await s.put('kim', encodeURIComponent(id), at)).status, 400, id + ' ' + at);
  for (const b of ['', '[]', 'x', '{"v":1,', '{"v":1}}']) assert.equal((await s.put('kim', 's_1', now, b)).status, 400, '잘린 기록은 받지 않는다: ' + b);
  assert.equal((await s.put('kim', 's_1', now, '{"x":"' + 'a'.repeat(400 * 1024) + '"}')).status, 413);
  assert.deepEqual((await s.put('kim', 's_1', now - 31 * DAY)).json, { ok: true, old: true }, '폰이 자꾸 다시 보내지 않게 성공으로 답한다');
  assert.deepEqual(s.keys(), []);
  assert.deepEqual((await s.put('kim', 's_1', now - 29 * DAY)).json, { ok: true }); assert.equal(s.keys().length, 1);
  for (const m of ['POST', 'PATCH']) assert.equal((await s.pt('kim', m, '/pt-look?id=s_1&at=' + now, '{}')).status, 405);
});
await t('확인 기록: 읽기는 서명한 요청만. 로그인·공용 열쇠·다른 열쇠·지난 서명·바꾼 주소로는 열리지 않는다', async () => {
  const s = await setup(), at = Date.now(); await s.put('kim', 's_1', at, { t: '회원님 스쿼트' });
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const l = await s.look(); assert.equal(l.status, 200); assert.equal(l.headers['cache-control'], 'no-store'); assert.deepEqual([l.json.list.length, l.json.no, l.json.list[0].size > 5, Math.abs(l.json.list[0].up - at) < 60000], [1, null, true, true]);
  const k = l.json.list[0].k, one = await s.look('?k=' + encodeURIComponent(k)); assert.deepEqual([one.status, one.json, one.headers['cache-control']], [200, { t: '회원님 스쿼트' }, 'no-store']);
  const no = [
    () => s.pt('', 'GET', '/pt-look'), () => s.pt('admin', 'GET', '/pt-look'), () => s.pt('admin', 'GET', '/pt-look?k=' + k), () => s.pt('', 'GET', '/pt-look', undefined, { 'X-API-Key': 'test-app-key' }),
    () => s.look('', at, other.privateKey), () => s.look('', Date.now() - 6 * 60000), () => s.look('', Date.now() + 6 * 60000),
    async () => call(s.worker, s.env, 'GET', '/pt-look?k=' + encodeURIComponent(k), { headers: await signed('/pt-look') }),
    async () => { const h = await signed('/pt-look'); return call(s.worker, s.env, 'GET', '/pt-look', { headers: { ...h, 'X-Look-At': String(Number(h['X-Look-At']) + 1) } }); },
    async () => { const h = await signed('/pt-look'); return call(s.worker, s.env, 'GET', '/pt-look', { headers: { 'X-Look-At': h['X-Look-At'] } }); },
    async () => { const h = await signed('/pt-look'); return call(s.worker, s.env, 'GET', '/pt-look', { headers: { ...h, 'X-Look-Sig': 'AAAA' } }); },
  ];
  for (let i = 0; i < no.length; i++) { const r = await no[i](); assert.deepEqual([r.status, r.json], [401, { error: 'unauthorized' }], '거절 ' + i); assert.ok(r.text.indexOf('스쿼트') < 0); }
  for (const q of ['?k=x', '?k=' + kst(at) + '/9-none', '?k=../ptkey', '?k=20261229/../../ptkey', '?k=']) assert.equal((await s.look(q)).status, 404, q);
});
await t('확인 기록: 바깥에서 파일로는 읽거나 지울 수 없고, 공용 열쇠의 목록에도 없다', async () => {
  const s = await setup(); await s.put('kim', 's_1', Date.now(), { t: 'x' }); await s.pt('kim', 'PUT', '/pt-words', JSON.stringify({ words: ['버드독'] }));
  const H = { 'X-API-Key': 'test-app-key' };
  for (const k of s.env.BUCKET.keys(DIR).concat(s.env.BUCKET.keys('__meta/ptwords/'))) {
    for (const p of ['/' + encodeURIComponent(k), '/' + k]) {
      assert.equal((await call(s.worker, s.env, 'GET', p)).status, 404); assert.notEqual((await call(s.worker, s.env, 'DELETE', p, { headers: H })).status, 200);
      assert.notEqual((await call(s.worker, s.env, 'PUT', p, { headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    }
  }
  assert.equal(s.keys().length, 1); assert.deepEqual((await call(s.worker, s.env, 'GET', '/__list', { headers: H })).json.objects, []);
});
await t('확인 기록 지우기: 그 수업의 것은 어느 계정으로 올렸든, 올린 뒤 날짜를 고쳤어도 모두 지운다', async () => {
  const s = await setup(), at = Date.now();
  await s.put('kim', 's_1', at); await s.put('kim', 's_1', at - 2 * DAY); await s.put('kim', 's_2', at); await s.put('lee', 's_1', at); await s.put('lee', 's_3', at);
  assert.equal((await s.del('', 's_1')).status, 401); assert.equal((await s.del('kim', '')).status, 400); assert.equal((await s.del('kim', '..%2Fx')).status, 400);
  assert.deepEqual((await s.del('kim', 's_1,s_9')).json, { ok: true, n: 3 }, '폰의 계정을 바꾼 뒤에 지워도 남지 않는다');
  assert.deepEqual(s.keys().map((k) => k.replace(/^.*\/\d-/, '')).sort(), ['s_2.json', 's_3.json'], '묻지 않은 수업은 그대로');
  assert.deepEqual((await s.del('admin', 's_2,s_3')).json, { ok: true, n: 2 }); assert.deepEqual(s.keys(), []);
});
await t('확인 기록 지우기: 지운 수업은 다른 폰이나 옛 백업에서 다시 올라와도 받지 않는다. 그 표식은 35일 뒤에 버린다', async () => {
  const s = await setup(), at = Date.now(), gone = '__meta/ptlook/gone.json', g = () => Object.keys(s.env.BUCKET.json(gone).ids).sort(); await s.put('kim', 's_1', at); await s.del('kim', 's_1,s_never');
  for (const who of ['kim', 'lee']) { const r = await s.put(who, 's_1', at); assert.deepEqual([r.status, r.json], [400, { error: 'deleted' }]); } assert.equal((await s.put('lee', 's_never', at)).status, 400, '올린 적이 없는 것도'); assert.equal((await s.put('kim', 's_2', at)).status, 200); assert.equal(s.keys().length, 1); assert.deepEqual(g(), ['s_1', 's_never']);
  assert.equal((await s.put('kim', 'constructor', at)).status, 200, '자료의 바탕에 있는 말을 표식으로 써도');
  const j = s.env.BUCKET.json(gone); j.ids.s_1 -= 36 * DAY; await s.env.BUCKET.put(gone, JSON.stringify(j)); await s.del('lee', 's_7'); assert.deepEqual(g(), ['s_7', 's_never']);
  assert.ok((await call(s.worker, s.env, 'GET', '/pt-look', { headers: await signed('/pt-look') })).json.list.every((x) => /\/\d-(?:s_2|constructor)$/.test(x.k)), '표식 파일은 목록에 나오지 않는다');
  const B = s.env.BUCKET, put = B.put.bind(B); B.put = async (k, ...a) => (k === gone ? null : put(k, ...a)); const r = await s.del('kim', 's_2'); B.put = put; assert.deepEqual([r.status, s.keys().length], [503, 2], '적어 두지 못했으면 지웠다고 답하지 않는다');
  // 올리는 사이에 다른 폰이나 다른 화면이 지웠다: 어느 쪽이 먼저 끝나든 남지 않는다
  for (const late of [false, true]) {
    const q = await setup(), Q = q.env.BUCKET, w = Q.put.bind(Q); let n = 0;
    Q.put = async (k, ...a) => { if (k.indexOf('__meta/ptlook/20') !== 0) return w(k, ...a); n++; if (late) await w(k, ...a); assert.equal((await q.del('lee', 's_9')).status, 200); return late ? null : w(k, ...a); };
    const x = await q.put('kim', 's_9', at); Q.put = w; assert.deepEqual([x.status, x.json, n, q.keys().length], [400, { error: 'deleted' }, 1, 0], '지운 때: ' + (late ? '쓴 뒤' : '쓰기 전'));
  }
});
await t('30일이 지난 기록은 읽히지 않고, 앱을 열거나(/__ver) 올리거나 읽을 때 지워진다. 여섯 시간에 한 번만 훑는다', async () => {
  for (const poke of [(s) => call(s.worker, s.env, 'GET', '/__ver'), (s) => s.put('kim', 's_9', Date.now()), (s) => s.look(), (s) => s.worker.scheduled({}, s.env)]) {
    const s = await setup(); for (const id of ['s_a', 's_b', 's_c']) await s.pt('kim', 'PUT', '/pt-look?id=' + id + '&at=' + Date.now(), '{}');
    const [a, b] = s.env.BUCKET.keys(DIR + '20'); old(s, a, 31); old(s, b, 30); s.env.BUCKET._store.delete(DIR + 'clean.json');
    s.worker = await loadNew();   // 새 인스턴스
    if (poke.toString().indexOf('look()') > 0) { const l = (await s.look()).json.list; assert.deepEqual(l.map((x) => x.k.slice(-3)), ['s_b', 's_c'], '지난 것은 목록에 없다'); } else await poke(s);
    assert.deepEqual(s.keys().filter((k) => !/s_9/.test(k)).map((k) => k.slice(-8, -5)), ['s_b', 's_c'], poke.toString());
    const n = s.env.BUCKET.ops.a; s.worker = await loadNew(); await call(s.worker, s.env, 'GET', '/__ver'); await call(s.worker, s.env, 'GET', '/__ver'); assert.equal(s.env.BUCKET.ops.a, n, '방금 훑었으면 다시 훑지 않는다');
  }
  const s = await setup(); await s.put('kim', 's_1', Date.now()); const [k] = s.env.BUCKET.keys(DIR + '20'); old(s, k, 31);
  const one = s.keys()[0].slice(0, -5); assert.equal((await s.look('?k=' + encodeURIComponent(one))).status, 404, '아직 지우지 못했어도 내주지 않는다');
  s.env.BUCKET._store.delete(DIR + 'clean.json'); s.worker = await loadNew(); s.env.BUCKET.fail = (w) => (w === 'delete' ? 'down' : ''); await call(s.worker, s.env, 'GET', '/__ver'); assert.equal(s.keys().length, 1);
  s.env.BUCKET.fail = null; await call(s.worker, s.env, 'GET', '/__ver'); assert.deepEqual(s.keys(), [], '지우지 못했으면 다음에 다시 한다');
});

// ── 운동 이름 목록 ──
const M4A = () => { const b = new Uint8Array(3000); b.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70], 0); return b; };
const OR = 'https://openrouter.ai/', GROQ = 'https://api.groq.com/', MAI = 'microsoft/mai-transcribe-2.5';
const okMai = () => jsonRes({ text: '브릿지 열 개', usage: { seconds: 60, cost: 0.0017 } });
const no = (st, message) => () => jsonRes({ error: { code: st, message } }, st);
async function stt(s, q, or, h) {
  const f = mockFetch([{ match: OR, reply: (rec, i) => (typeof or === 'function' ? or : or[Math.min(i, or.length - 1)])(rec, i) }, { match: GROQ, reply: () => jsonRes({ text: '예비 글', duration: 60, segments: [{ start: 0, end: 5, text: '예비 글', no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }] }) }]);
  try { const r = await s.pt(s.who || 'kim', 'POST', '/stt?app=pt&v=2' + q, M4A(), Object.assign({ 'X-API-Key': 'test-app-key', 'Content-Type': 'audio/mp4' }, h)); return { r, calls: f.calls, mai: f.calls.filter((c) => c.url.indexOf(OR) === 0 && (c.form || c.json).model !== 'elevenlabs/scribe-v3') }; } finally { f.restore(); }
}
const ENV = { OPENROUTER_API_KEY: 'sk-or-v1-FAKE_0123456789', GROQ_API_KEY: 'gsk_FAKE_0123456789' };
const terms = (c) => c.all('keyterms[]');

await t('이름 목록: 로그인한 앱이 올린다. 겹치는 것·짧은 것·긴 것을 다듬고 600개까지 둔다', async () => {
  const s = await setup(), up = (who, b) => s.pt(who, 'PUT', '/pt-words', typeof b === 'string' ? b : JSON.stringify({ words: b }));
  for (const who of ['', 'ptk1.x.y']) assert.equal((await up(who, ['버드독'])).status, 401);
  for (const b of ['{x', '[]', '{}', '{"words":"버드독"}']) assert.equal((await up('kim', b)).status, 400);
  assert.equal((await s.pt('kim', 'POST', '/pt-words', '{"words":[]}')).status, 405);
  const one = (await up('kim', ['버드독', ' 버드독 ', 'Bird Dog', 'bird dog', '컬', '', 7, null, '브\n릿지', '가'.repeat(90)])).json; assert.deepEqual([one.ok, one.n, one.ex, one.fix, one.no], [true, 4, [], [], []]);
  const k = s.env.BUCKET.keys('__meta/ptwords/'); assert.equal(k.length, 1); assert.deepEqual(s.env.BUCKET.json(k[0]).w, ['버드독', 'Bird Dog', '브 릿지', '가'.repeat(40)]);
  assert.equal((await up('kim', Array.from({ length: 900 }, (_, i) => '운동 ' + i))).json.n, 600);
  assert.equal((await up('kim', ['가'.repeat(140000)])).status, 400, '본문이 너무 크면 받지 않는다');
});

// ── 선생님들이 새로 쓴 운동 이름을 센터 전체가 함께 쓴다 ──
const WD = '__meta/ptwords/', CENTER = WD + 'center.json';
const ex = (n, c, h, x, o) => { o = o || {}; return [n, o.p || '하체', o.u || 'rep', c, h || 0, x || 0, o.m || '202612', o.near || '']; };
const put = (s, who, b) => s.pt(who, 'PUT', '/pt-words', JSON.stringify(Object.assign({ words: [] }, b)));
const get = async (s, who, v) => (await s.pt(who || 'lee', 'GET', '/pt-words' + (v ? '?v=' + v : ''))).json;
const names = (l) => l.map((r) => r[0]);
async function fresh(s) { s.worker = await loadNew(); return s; }   // 새 인스턴스: 기억해 둔 것이 없다
const FX = { method: (m) => 'pt-look\n' + m };
async function mine(s, body, key, at) {   // 손으로 다듬는 요청에 서명한다
  const p = '/pt-words', x = String(at || Date.now()), raw = new TextEncoder().encode(JSON.stringify(body)), h = Buffer.from(await crypto.subtle.digest('SHA-256', raw)).toString('hex');
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key || PAIR.privateKey, new TextEncoder().encode(FX.method(x) + '\n' + p + '\nPUT\n' + h));
  return { path: p, raw, headers: { 'X-Look-At': x, 'X-Look-Sig': Buffer.from(sig).toString('base64url') } };
}
const putMine = async (s, body, key, at) => { const q = await mine(s, body, key, at); return call(s.worker, s.env, 'PUT', q.path, { headers: q.headers, body: q.raw }); };
const seeAll = async (s) => (await call(s.worker, s.env, 'GET', '/pt-words?all=1', { headers: await signed('/pt-words?all=1') })).json;

await t('배운 이름: 한 선생님이 올린 이름을 다른 선생님의 폰이 받는다. 같은 판이면 본문 없이 답한다', async () => {
  const s = await setup();
  for (const who of ['', 'ptk1.x.y']) for (const m of ['GET', 'PUT']) assert.equal((await s.pt(who, m, '/pt-words', m === 'PUT' ? '{"words":[]}' : undefined)).status, 401);
  assert.equal((await s.pt('', 'GET', '/pt-words', undefined, { 'X-API-Key': 'test-app-key' })).status, 401, '공용 열쇠로는 읽지 못한다');
  const none = await get(s); assert.deepEqual([none.ok, none.ex, none.fix, none.no], [true, [], [], []]); assert.ok(none.v);
  const a = (await put(s, 'kim', { ex: [ex('내셔널 힙 스페셜', 1, 1, 0, { p: '기타' }), ex('빅토리 스텝', 2, 0)], fix: [['막대기 비틀기', '스틱 스탠딩 골반 회전', 2, '202612', 0], ['레버 파인드 스쿼트', '메디신볼 와이드 스쿼트', 1, '202612', 1]] })).json;
  const b = await get(s); assert.deepEqual(b, { ok: true, v: a.v, ex: [['빅토리 스텝', '하체', 'rep'], ['내셔널 힙 스페셜', '기타', 'rep']], fix: [['막대기 비틀기', '스틱 스탠딩 골반 회전'], ['레버 파인드 스쿼트', '메디신볼 와이드 스쿼트']], no: [] });
  assert.notEqual(b.v, none.v); assert.deepEqual(await get(s, 'lee', b.v), { ok: true, v: b.v, same: true }); assert.equal((await get(s, 'lee', 'zz')).ex.length, 2);
  assert.deepEqual(await get(await fresh(s), 'lee', b.v), { ok: true, v: b.v, same: true }, '판은 내용에서 셈하므로 다른 인스턴스에서도 같다');
});
await t('배운 이름: 한 번 확정한 AI의 이름은 아직 쓰지 않고, 두 번이면 쓴다. 수는 선생님들의 것을 더한다. 자주 바꾸거나 빼면 저절로 빠진다', async () => {
  const s = await setup(), now = async () => names((await get(await fresh(s))).ex);
  await put(s, 'kim', { ex: [ex('레버 특이한 스쿼트', 1)], fix: [['다른 말', '스쿼트', 1, '202612', 0]] }); assert.deepEqual([await now(), (await get(s)).fix], [[], []]);
  await put(s, 'lee', { ex: [ex('레버 특이한스쿼트', 1)], fix: [['다른말', '스쿼트', 1, '202612', 0]] }); assert.deepEqual([(await now()).length, (await get(s)).fix.length], [1, 1], '띄어쓰기가 달라도 같은 이름이고, 두 선생님의 한 번씩이면 두 번이다');
  await put(s, 'admin', { ex: [ex('레버 특이한 스쿼트', 0, 0, 1)] }); assert.equal((await now()).length, 1, '한 번 뺀 것은 두 번 확정한 것을 이기지 못한다');
  await put(s, 'lee', { ex: [ex('레버 특이한 스쿼트', 1, 0, 1)] }); assert.deepEqual(await now(), [], '두 번 확정에 두 번 뺐으면 쓰지 않는다');
  await put(s, 'kim', { ex: [ex('레버 특이한 스쿼트', 3)] }); assert.equal((await now()).length, 1, '더 확정하면 다시 쓴다');
});
await t('들린 말: 그 이름으로 읽은 것을 바꾸거나 뺀 일이 절반을 넘으면 쓰지 않는다. 다른 선생님이 뺀 것도 센다. 다시 확정하면 돌아온다', async () => {
  const s = await setup(), H = '레버 파인드 스쿼트', N = '메디신볼 와이드 스쿼트', f = (c, x, near) => [H, N, c, '202612', near, x], now = async () => (await get(await fresh(s))).fix.length;
  await put(s, 'kim', { fix: [f(1, 0, 1)] }); assert.equal(await now(), 1, '소리가 비슷하면 한 번부터'); await put(s, 'lee', { fix: [f(0, 1, 1)] }); assert.equal(await now(), 0, '한 번 확정하고 한 번 뺐다');
  await put(s, 'kim', { fix: [f(2, 0, 1)] }); assert.equal(await now(), 1, '두 번 확정하고 한 번 뺐다'); await put(s, 'admin', { fix: [f(0, 1, 0)] }); assert.equal(await now(), 0); await put(s, 'lee', { fix: [f(2, 1, 1)] }); assert.equal(await now(), 1);
  const q = await setup(); await put(q, 'kim', { fix: [f(0, 3, 1), ['다른 말', N, 0, '202612', 1]] }); assert.deepEqual((await get(q)).fix, [], '확정한 적이 없는 것은 소리가 비슷해도 쓰지 않는다');
  await put(q, 'lee', { fix: Array.from({ length: 300 }, (_, i) => ['들린 말 ' + i.toString(36) + '자', N, i < 299 ? 0 : 1, i < 299 ? '202612' : '202601', 1, 1]).concat([['맨 끝의 말', N, 3, '202601', 0, 0]]) }); const l = (await seeAll(q)).acc.filter((a) => a.fix.length === 300)[0].fix; assert.deepEqual(l.slice(0, 2).map((r) => r[2]), [3, 1], '자리가 모자라면 빼기만 한 것부터 버린다');
});
await t('배운 이름: 한 번 고친 일로 늘 쓰던 이름이 사라지지 않는다. 그 이름으로 확정한 것보다 고친 일이 많아지면 고친 이름으로 모은다', async () => {
  const s = await setup(), N = '밴드 옆걸음', M = '밴드 사이드 옆걸음', now = async () => { const l = await get(await fresh(s)); return [names(l.ex).sort(), l.fix]; };
  await put(s, 'kim', { ex: [ex(N, 3)] }); await put(s, 'lee', { ex: [ex(M, 1, 1)], fix: [[N, M, 1, '202612', 1]] }); assert.deepEqual(await now(), [[M, N], []]);
  await put(s, 'lee', { ex: [], fix: [[N, M, 3, '202612', 1]] }); assert.deepEqual(await now(), [[M, N], []], '같으면 이름으로 둔다');
  await put(s, 'lee', { ex: [], fix: [[N, M, 4, '202612', 1]] }); assert.deepEqual(await now(), [[M], [[N, M]]]);
  await putMine(s, { ex: [[N, '하체', 'rep']] }); assert.deepEqual(await now(), [[M, N], []], '손으로 넣은 이름은 고친 일이 많아도 그대로 둔다');
});
await t('배운 이름: 고친 이름이 또 다른 이름으로 고쳐졌으면 끝의 이름으로 잇고, 서로 가리키면 둘 다 사라지지 않게 한쪽만 따른다. 쓰지 않는 이름으로는 모으지 않는다', async () => {
  const A = '빅토리 스텝', B = '승리의 스텝', C = '비토리 스탭', f = (a, b, n) => [a, b, n, '202612', 1], see = async (exs, fix, mineOf) => { const s = await setup(); await put(s, 'kim', { ex: exs, fix: fix.slice(0, 1) }); await put(s, 'lee', { ex: [], fix: fix.slice(1) }); if (mineOf) await putMine(s, mineOf); const l = await get(await fresh(s)); return [names(l.ex).sort(), l.fix.sort()]; };
  assert.deepEqual(await see([ex(A, 2), ex(B, 2)], [f(C, B, 5), f(B, A, 3)]), [[A], [[C, A], [B, A]]]); assert.deepEqual(await see([ex(A, 2), ex(B, 2)], [f(C, B, 3), f(B, A, 5)]), [[A], [[C, A], [B, A]]]);
  assert.deepEqual(await see([ex(A, 2), ex(B, 2)], [f(A, B, 3), f(B, A, 3)]), [[B], [[A, B]]]);
  assert.deepEqual(await see([ex(A, 2), ex(B, 3, 0, 2)], [f(A, B, 3)]), [[A], []], '자주 빼는 이름으로는 모으지 않는다');
  assert.deepEqual(await see([ex(A, 2), ex(B, 3)], [f(A, B, 3)], { no: [B] }), [[A], []], '손으로 쓰지 않기로 한 이름도 그렇다');
  assert.deepEqual(await see([ex(A, 1, 0, 1)], [f(A, '글루트 브릿지', 2)]), [[], [[A, '글루트 브릿지']]], '이름으로 쓰지 않는 말도 맞는 이름으로는 읽는다');
  assert.deepEqual(await see([ex(A, 3)], [f(A, '글루트 브릿지', 9)], { no: [A] }), [[], []], '손으로 뺀 말은 이름으로도 들린 말로도 쓰지 않는다');
  { const s = await setup(); await put(s, 'kim', { ex: [ex(B, 3)], fix: [f(C, B, 5)] }); assert.equal((await get(await fresh(s))).off, undefined); await putMine(s, { no: [C, '창가 기구'] }); const l = await get(await fresh(s)); assert.deepEqual([names(l.ex), l.fix, l.no.sort(), l.off.sort()], [[B], [], [C, '창가 기구'].sort(), [C, '창가 기구'].sort()], '폰도 그 말을 버리게 따로 알린다'); await putMine(s, { del: [C, '창가 기구'] }); assert.deepEqual([(await get(await fresh(s))).fix, (await get(s)).off], [[[C, B]], undefined]); }
});
await t('배운 이름: 시계가 앞선 폰의 이름이 맨 위를 차지하지 않는다. 같은 계정의 두 폰이 같은 때 올려도 서로를 지우지 않는다', async () => {
  const s = await setup(); const now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 7).replace('-', ''); await put(s, 'kim', { ex: [ex('진짜 운동 하나', 9, 2, 0, { m: now })] }); await put(s, 'lee', { ex: Array.from({ length: 400 }, (_, i) => ex('앞선 이름 ' + i.toString(36) + '자', 2, 0, 0, { m: '209912' })) });
  assert.ok(names((await get(await fresh(s))).ex).includes('진짜 운동 하나')); assert.ok((await seeAll(s)).acc.every((a) => a.ex.every((r) => r[6] < '2099')));
  const q = await setup(), B = q.env.BUCKET, read = B.get.bind(B), wait = []; let n = 0;   // 두 요청이 모두 읽은 뒤에 쓴다
  B.get = async (k, ...a) => { const r = await read(k, ...a); if (!/ptwords\/\d/.test(k) || ++n > 2) return r; if (wait.length) wait.pop()(); else await new Promise((go) => wait.push(go)); return r; };
  const rs = await Promise.all([put(q, 'kim', { ex: [ex('첫 폰의 운동', 2)] }), put(q, 'kim', { ex: [ex('둘째 폰의 운동', 2)] })]); B.get = read;
  assert.deepEqual([rs.map((r) => r.status), names((await get(await fresh(q))).ex).sort()], [[200, 200], ['둘째 폰의 운동', '첫 폰의 운동']]);
});
await t('배운 이름: 폰을 바꾸거나 수업을 지워 수가 줄어도 잊지 않고, 같은 것을 다시 올려도 수가 불어나지 않는다', async () => {
  const s = await setup(), b = { ex: [ex('빅토리 스텝', 2, 0, 0, { p: '코어' })], fix: [['뿌리찌', '글루트 브릿지', 1, '202612', 1]] };
  for (let i = 0; i < 3; i++) await put(s, 'kim', b);
  const all = await seeAll(s), k = all.acc.filter((a) => a.ex.length)[0]; assert.deepEqual([k.ex, k.fix], [[ex('빅토리 스텝', 2, 0, 0, { p: '코어' })], [['뿌리찌', '글루트 브릿지', 1, '202612', 1, 0]]]);
  await put(s, 'kim', { ex: [], fix: [] }); await put(s, 'kim', { ex: [ex('빅토리 스텝', 1, 0, 0, { p: '기타', m: '202701' })] });
  assert.deepEqual((await get(await fresh(s))).ex, [['빅토리 스텝', '코어', 'rep']], '모르는 부위(기타)로 덮지 않는다'); assert.equal((await get(s)).fix.length, 1);
});
await t('배운 이름: 이상한 값은 버리고, 너무 많으면 나중 것부터 둔다', async () => {
  const s = await setup(), many = Array.from({ length: 700 }, (_, i) => ex('새 운동 ' + 'ABCDEFGHIJ'[i % 10] + i, 2, 1, 0, { m: i < 350 ? '202611' : '202612' }));
  await put(s, 'kim', { ex: [['x'], 7, null, ['가나다라', '없는 부위', 'kg', -5, 'x', 1e9, '엉터리', 5], ex('두\n줄 이름', 1, 1), ex('가'.repeat(90), 2)], fix: [[], ['가', '나'], ['같은 말', '같은말', 3, '202612', 1], ['들린 말', '맞는 이름', 2]] });
  const a = (await seeAll(s)).acc.filter((x) => x.ex.length)[0]; assert.deepEqual(a.ex.find((r) => r[0] === '가나다라'), ['가나다라', '기타', 'rep', 0, 0, 9999, '', '']); assert.deepEqual([names(a.ex).sort(), a.fix], [['가'.repeat(40), '가나다라', '두 줄 이름'], [['들린 말', '맞는 이름', 2, '', 0, 0]]]);
  assert.equal((await s.pt('kim', 'PUT', '/pt-words', JSON.stringify({ words: [], ex: 'x', fix: { a: 1 } }))).status, 200);
  await put(s, 'lee', { ex: many }); const l = await get(await fresh(s)); assert.equal(l.ex.length, 300); assert.ok(l.ex.filter((r) => r[0].indexOf('새 운동') === 0).every((r) => Number(r[0].slice(6)) >= 350), '최근 것이 먼저다');
});
await t('손으로 다듬기: 서명한 요청만. 다듬은 것이 모은 것보다 앞서고, del 로 되돌린다', async () => {
  const s = await setup(); await put(s, 'kim', { ex: [ex('빅토리 스텝', 2), ex('이상한 말씀', 1, 1)], fix: [['프레시', '숄더 프레스', 2, '202612', 0]] });
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), b = { ex: [['하이 플로우 스쿼트', '하체', 'rep']], fix: [['프레시', '브릿지'], ['빅토리 스텝', '스텝업']], no: ['이상한 말씀'] };
  for (const r of [await putMine(s, b, other.privateKey), await putMine(s, b, null, Date.now() - 6 * 60000), await call(s.worker, s.env, 'GET', '/pt-words?all=1', { headers: { 'X-Look-At': String(Date.now()), 'X-Look-Sig': 'AAAA' } })]) assert.deepEqual([r.status, r.json], [401, { error: 'unauthorized' }]);
  { const q = await mine(s, b); const r = await call(s.worker, s.env, 'PUT', q.path, { headers: q.headers, body: JSON.stringify({ no: ['빅토리 스텝'] }) }); assert.equal(r.status, 401, '본문을 바꾸면 서명이 맞지 않는다'); }
  { const h = await signed('/pt-words'), r = await call(s.worker, s.env, 'PUT', '/pt-words', { headers: h, body: JSON.stringify(b) }); assert.equal(r.status, 401, '읽기의 서명으로는 고칠 수 없다'); }
  { const q = await mine(s, b), r = await call(s.worker, s.env, 'GET', '/pt-words', { headers: q.headers }); assert.equal(r.status, 401, '고치기의 서명으로는 읽을 수 없다'); }
  assert.equal(s.env.BUCKET.keys(CENTER).length, 0);
  assert.equal((await putMine(s, b)).status, 200); let l = await get(await fresh(s));
  assert.deepEqual([l.ex, l.fix, l.no], [[['하이 플로우 스쿼트', '하체', 'rep']], [['프레시', '브릿지'], ['빅토리 스텝', '스텝업']], ['이상한 말씀']]);
  await putMine(s, { no: ['하이 플로우 스쿼트'], del: ['프레시', '이상한 말씀', '빅토리 스텝'] }); l = await get(await fresh(s));
  assert.deepEqual([names(l.ex).sort(), l.fix, l.no], [['빅토리 스텝', '이상한 말씀'], [['프레시', '숄더 프레스']], ['하이 플로우 스쿼트']]);
  assert.equal((await s.pt('admin', 'GET', '/pt-words?all=1')).json.acc, undefined, '로그인만으로는 선생님별 기록이 보이지 않는다');
});

// ── 새 이름을 AI에 한 번 묻는다 ──
const AI = 'https://api.anthropic.com/';
const answer = (l, o) => jsonRes(Object.assign({ model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ names: l }) }], usage: { input_tokens: 900, output_tokens: 80 } }, o));
const V = (i, v, same_as, part, unit) => ({ i, v, same_as: same_as || '', part: part || '하체', unit: unit || 'rep' });
async function judge(s, who, b, reply) {   // 올리고, 뒤에서 AI에 묻는 일까지 마친 뒤의 호출들
  const f = mockFetch([{ match: AI, reply }]);
  try { const r = await put(s, who, b); return { r, calls: f.calls.filter((c) => c.url.indexOf(AI) === 0) }; } finally { f.restore(); }
}
await t('AI에 묻기: 같은 운동의 다른 이름은 하나로 모으고, 운동이 아닌 말은 빼고, 부위를 채운다. 한 번 물은 이름은 다시 묻지 않는다', async () => {
  const s = await setup({ ANTHROPIC_API_KEY: 'sk-ant-FAKE' });
  const b = { ex: [ex('스틱 골반 비틀기', 2, 0, 0, { near: '스틱 스탠딩 골반 회전' }), ex('빅토리 스텝', 2, 0, 0, { p: '기타' }), ex('아이고 허리야', 2), ex('식단 이야기', 3, 1)] };
  const a = await judge(s, 'kim', b, (c) => { const q = JSON.parse(c.json.messages[0].content).names, i = (n) => q.find((x) => x.name === n).i; return answer([V(i('스틱 골반 비틀기'), 'same', '스틱 스탠딩 골반 회전'), V(i('빅토리 스텝'), 'ok', '', '코어', 'sec'), V(i('아이고 허리야'), 'bad'), V(i('식단 이야기'), 'bad')]); });
  assert.equal(a.calls.length, 1); const c = a.calls[0], q = JSON.parse(c.json.messages[0].content);
  assert.deepEqual([c.json.model, c.json.output_config.effort, c.json.output_config.format.type, c.json.fallbacks, c.headers['x-api-key'], q.names.length, q.known], ['claude-opus-5-6', 'low', 'json_schema', 'default', 'sk-ant-FAKE', 4, []]);
  assert.deepEqual(q.names.find((x) => x.name === '스틱 골반 비틀기'), { i: q.names.find((x) => x.name === '스틱 골반 비틀기').i, name: '스틱 골반 비틀기', near: '스틱 스탠딩 골반 회전', hand: false });
  const l = await get(await fresh(s)); assert.deepEqual([l.ex, l.fix, l.no.sort()], [[['빅토리 스텝', '코어', 'sec']], [['스틱 골반 비틀기', '스틱 스탠딩 골반 회전']], ['식단 이야기', '아이고 허리야']], '직접 적은 것이어도 운동이 아니라고 한 말은 뺀다');
  assert.deepEqual(q.names.map((x) => [x.name, x.hand]).filter((x) => x[1]), [['식단 이야기', true]]); assert.match(c.json.system, /hand 가 true 이면 선생님이 직접 적은 이름이므로, 사람 이름이 들었거나 운동이 아닌 것이 분명할 때만/);
  const again = await judge(await fresh(s), 'kim', b, () => { throw new Error('묻지 않아야 한다'); }); assert.equal(again.calls.length, 0);
  assert.deepEqual(names((await put(s, 'lee', { ex: [ex('아이고 허리야', 2), ex('식단 이야기', 1, 1)] })).json.ex).sort(), ['빅토리 스텝', '식단 이야기', '아이고 허리야'], '네 번 확정하면 AI의 답보다 선생님들을 믿는다');
  const day = s.env.BUCKET.keys('__meta/aiuse/'); assert.equal(day.length, 1); assert.ok(JSON.stringify(s.env.BUCKET.json(day[0])).indexOf('pt-words') > 0, '사용량에 따로 적는다');
});
await t('AI에 묻기: 여섯 시간에 한 번만, 새 이름이 있을 때만. 끄거나 열쇠가 없으면 셈만으로 쓴다', async () => {
  const ok = (c) => answer(JSON.parse(c.json.messages[0].content).names.map((x) => V(x.i, 'ok')));
  const s = await setup({ ANTHROPIC_API_KEY: 'k' });
  assert.equal((await judge(s, 'kim', { ex: [ex('한 번뿐인 이름', 1)] }, ok)).calls.length, 0, '아직 쓰지 않는 이름은 묻지 않는다');
  assert.equal((await judge(s, 'kim', { ex: [ex('빅토리 스텝', 2)] }, ok)).calls.length, 1); assert.equal((await judge(await fresh(s), 'lee', { ex: [ex('다른 새 운동', 2)] }, ok)).calls.length, 0, '방금 물었다');
  assert.equal((await get(s)).ex.length, 2, '묻기 전에도 쓴다');
  const c = s.env.BUCKET.json(CENTER); c.tried -= 6 * 3600000 + 1000; await s.env.BUCKET.put(CENTER, JSON.stringify(c)); const z = await judge(await fresh(s), 'lee', {}, ok); assert.deepEqual([z.calls.length, JSON.parse(z.calls[0].json.messages[0].content).names.map((x) => x.name), JSON.parse(z.calls[0].json.messages[0].content).known], [1, ['다른 새 운동'], ['빅토리 스텝']]);
  // 두 선생님의 폰이 같은 때 올려도 한 번만 묻는다. 둘이 서로를 모른 채 읽게, 앞의 네 번은 짝이 올 때까지 기다린다
  { const two = await setup({ ANTHROPIC_API_KEY: 'k' }), B = two.env.BUCKET, read = B.get.bind(B), wait = []; let n = 0;
    B.get = async (k, ...a) => { const r = await read(k, ...a); if (k !== CENTER || ++n > 4) return r; if (wait.length) wait.pop()(); else await new Promise((go) => wait.push(go)); return r; };
    const f = mockFetch([{ match: AI, reply: ok }]); try { await Promise.all(['kim', 'lee'].map((w) => put(two, w, { ex: [ex('빅토리 스텝', 2)] }))); assert.equal(f.calls.filter((x) => x.url.indexOf(AI) === 0).length, 1); } finally { f.restore(); } }
  for (const e of [{}, { ANTHROPIC_API_KEY: 'k', PT_WORDS_AI: '0' }]) { const q = await setup(e), r = await judge(q, 'kim', { ex: [ex('빅토리 스텝', 2)] }, ok); assert.deepEqual([r.calls.length, r.r.json.ex.length], [0, 1]); }
  const over = await setup({ ANTHROPIC_API_KEY: 'k', PT_AI_DAILY_CAP: '0' }), r = await judge(over, 'kim', { ex: [ex('빅토리 스텝', 2)] }, ok); assert.deepEqual([r.calls.length, r.r.json.ex.length], [0, 1], '하루 상한을 넘기지 않는다');
});
await t('손으로 다듬기: 같은 말을 이름, 바꿔 읽기, 쓰지 않기 사이에서 옮기면 나중에 적은 한 곳에만 남는다', async () => {
  const s = await setup(), A = '빅토리 스텝', now = async (b) => { await putMine(s, b); const m = (await seeAll(s)).center.mine, l = await get(await fresh(s)); return [names(m.ex), m.fix, m.no, names(l.ex), l.fix, l.no]; }, P = [A, '글루트 브릿지'], I = [[A, '하체', 'rep']];
  assert.deepEqual([await now({ ex: I }), await now({ fix: [P] }), await now({ ex: I }), await now({ no: [A] }), await now({ fix: [P] })], [[[A], [], [], [A], [], []], [[], [P], [], [], [P], []], [[A], [], [], [A], [], []], [[], [], [A], [], [], [A]], [[], [P], [], [], [P], []]]);
});
await t('AI에 묻기: 새 이름이 많으면 열다섯씩 나누어 묻고, 남았으면 10분 뒤에 이어서 묻는다. 목록을 받아 가는 요청으로도 이어진다', async () => {
  const s = await setup({ ANTHROPIC_API_KEY: 'k' }), ok = (c) => answer(JSON.parse(c.json.messages[0].content).names.map((x) => V(x.i, 'ok'))), n = (l) => l.map((c) => JSON.parse(c.json.messages[0].content).names.length);
  const later = async (ms) => { const c = s.env.BUCKET.json(CENTER); c.tried -= ms; await s.env.BUCKET.put(CENTER, JSON.stringify(c)); await fresh(s); }, read = async () => { const f = mockFetch([{ match: AI, reply: ok }]); try { await get(s); return n(f.calls); } finally { f.restore(); } };
  assert.deepEqual(n((await judge(s, 'kim', { ex: Array.from({ length: 20 }, (_, i) => ex('새 운동 ' + 'ABCDEFGHIJKLMNOPQRST'[i] + '자', 2)) }, ok)).calls), [15]);
  await later(9 * 60000); assert.deepEqual(await read(), []); await later(61000); assert.deepEqual(await read(), [5]); assert.equal((await seeAll(s)).ask, 0);
  const q = await setup({ ANTHROPIC_API_KEY: 'k' }), L20 = { ex: Array.from({ length: 20 }, (_, i) => ex('새 운동 ' + 'ABCDEFGHIJKLMNOPQRST'[i] + '자', 2)) }, wait = async (ms) => { const c = q.env.BUCKET.json(CENTER); c.tried -= ms; await q.env.BUCKET.put(CENTER, JSON.stringify(c)); await fresh(q); }, bad = () => ({ status: 529, body: '{}' });
  await judge(q, 'kim', L20, ok); await wait(11 * 60000); assert.deepEqual(n((await judge(q, 'kim', L20, bad)).calls).slice(0, 1), [5]); await wait(11 * 60000); assert.deepEqual(n((await judge(q, 'kim', L20, ok)).calls), [], '이어서 묻다가 실패했으면 10분마다 되풀이하지 않고 여섯 시간을 기다린다'); await wait(6 * 3600000); assert.deepEqual(n((await judge(q, 'kim', L20, ok)).calls), [5]);
  await put(s, 'lee', { ex: [ex('나중의 새 운동', 2)] }); await later(11 * 60000); assert.deepEqual(await read(), [], '다 물었으면 다시 여섯 시간을 기다린다'); await later(6 * 3600000); assert.deepEqual(await read(), [1]);
});
await t('AI에 묻기: 실패·거절·잘린 답·엉뚱한 답이면 아무것도 바꾸지 않는다. 서로 가리키는 답도 이름을 잃지 않는다', async () => {
  const b = { ex: [ex('빅토리 스텝', 2), ex('승리의 스텝', 2)] }, both = async (s) => names((await get(await fresh(s))).ex).sort();
  const bad = [() => jsonRes({ error: 'x' }, 500), () => jsonRes({ error: 'x' }, 529), () => { throw new Error('down'); }, () => answer([V(0, 'bad'), V(1, 'bad')], { stop_reason: 'refusal' }), () => answer([V(0, 'bad'), V(1, 'bad')], { stop_reason: 'max_tokens' }),
    () => jsonRes({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"names":[' }] }), () => answer('x'), () => answer([]), () => answer([null, 7, V(9, 'bad'), V(-1, 'bad')]),
    () => answer([V(0, 'same', '없는 이름'), V(1, 'same', '승리의 스텝')]), () => answer([V(0, 'same', '빅토리 스텝'), V(1, 'same', '승리의 스텝')]), () => answer([V(0, 'same', '승리의 스텝'), V(1, 'same', '빅토리 스텝')]), () => answer([V(0, 'dunno'), V(1, '')])];
  for (let i = 0; i < bad.length; i++) { const s = await setup({ ANTHROPIC_API_KEY: 'k' }), a = await judge(s, 'kim', b, bad[i]); assert.equal(a.r.status, 200); assert.ok(a.calls.length >= 1); assert.deepEqual(await both(s), ['빅토리 스텝', '승리의 스텝'], '답 ' + i); }
  const s = await setup({ ANTHROPIC_API_KEY: 'k' }), a = await judge(s, 'kim', b, (c) => (c.json.fallbacks ? jsonRes({ error: { message: 'fallbacks: not allowed' } }, 400) : answer([V(0, 'ok'), V(1, 'same', JSON.parse(c.json.messages[0].content).names[0].name)])));
  assert.deepEqual([a.calls.length, 'fallbacks' in a.calls[1].json, (await both(s)).length], [2, false, 1]);
});
await t('받아쓰기: 그 선생님의 목록을 MAI 에 함께 보내고, 몇 개를 보냈는지 답에 적는다. 다른 엔진에는 보내지 않는다', async () => {
  const s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', JSON.stringify({ words: ['버드독', '글루트 브릿지'] }));
  const a = await stt(s, '&eng=v5', okMai); assert.deepEqual([a.r.status, a.r.json.engine, a.r.json.text, a.r.json.words, a.mai.length], [200, MAI, '브릿지 열 개', 2, 1]);
  assert.deepEqual(terms(a.mai[0]), ['버드독', '글루트 브릿지']); const { file, 'keyterms[]': _k, ...rest } = a.mai[0].form;
  assert.deepEqual([file.type, rest], ['audio/mp4', { model: MAI, language: 'ko', response_format: 'json', provider: '{"data_collection":"deny","zdr":true}' }], '나머지 칸은 예전 그대로');
  s.who = 'lee'; const b = await stt(s, '&eng=v5', okMai); assert.deepEqual([b.r.json.words, terms(b.mai[0])], [undefined, []], '목록을 올리지 않은 선생님'); s.who = 'kim';
  const c = await stt(s, '&eng=v5&words=0', okMai); assert.deepEqual([c.r.json.words, terms(c.mai[0])], [undefined, []]);
  const d = await stt(s, '&cmp=mai', okMai), e = await stt(s, '&cmp=mai&words=0', okMai), g = await stt(s, '&cmp=gpt', okMai);
  assert.deepEqual([d.r.json.words, terms(d.mai[0]).length, e.r.json.words, terms(e.mai[0]).length, g.r.json.words, terms(g.mai[0]).length], [2, 2, undefined, 0, undefined, 0]);
  const v4 = await stt(s, '', okMai); assert.deepEqual([v4.mai.length, 'words' in v4.r.json], [0, false], '예전 동의서의 길은 답의 모양까지 그대로');
  { const q = await stt(s, '&eng=v5', (c) => ((c.form || c.json).model === MAI ? no(500, 'oops')() : okMai())), last = q.calls.filter((c) => c.url.indexOf(OR) === 0).pop();
    assert.deepEqual([q.r.json.engine, (last.form || last.json).model, last.form ? terms(last).length : 'keyterms' in last.json, q.r.json.words], ['elevenlabs/scribe-v3', 'elevenlabs/scribe-v3', last.form ? 0 : false, undefined], '다음 엔진으로 넘어가면 목록을 빼고 보낸다'); }
  s.env.PT_STT_WORDS = '0'; const off = await stt(s, '&eng=v5', okMai); assert.deepEqual([off.r.json.words, terms(off.mai[0])], [undefined, []], '설정으로 끌 수 있다');
});
await t('받아쓰기: 이 수업에서 알아들은 말(hint=1)은 목록 맨 앞에 넣고, 몇 개인지 답에 적는다. 없던 때와 옛 앱의 머리말은 예전 그대로다', async () => {
  const s = await setup(ENV), H = (l) => ({ 'X-STT-Prompt': encodeURIComponent(l.join('|')) }); await s.pt('kim', 'PUT', '/pt-words', JSON.stringify({ words: ['버드독', '글루트 브릿지'] }));
  const a = await stt(s, '&eng=v5&hint=1', okMai, H(['누워서 골반 내회전', '글루트 브릿지', '열 개', 'x', '', '가'.repeat(60)]));
  assert.deepEqual([a.r.status, terms(a.mai[0]), a.r.json.words, a.r.json.hint], [200, ['누워서 골반 내회전', '글루트 브릿지', '열 개', '가'.repeat(40), '버드독'], 5, 4], '한 글자는 빼고 긴 것은 자르고 겹치는 것은 한 번만');
  const plain = await stt(s, '&eng=v5', okMai, H(['누워서 골반 내회전'])); assert.deepEqual([terms(plain.mai[0]), 'hint' in plain.r.json], [['버드독', '글루트 브릿지'], false], '예전 앱은 이 머리말에 안내 문장을 적는다: hint=1 이 있을 때만 본다');
  for (const h of [{}, { 'X-STT-Prompt': '%E0%A4%A' }, { 'X-STT-Prompt': '|||' }]) { const b = await stt(s, '&eng=v5&hint=1', okMai, h); assert.deepEqual([b.r.status, terms(b.mai[0]), b.r.json.words, 'hint' in b.r.json], [200, ['버드독', '글루트 브릿지'], 2, false]); }
  s.who = 'lee'; const l = await stt(s, '&eng=v5&hint=1', okMai, H(['누워서 골반 내회전'])); assert.deepEqual([terms(l.mai[0]), l.r.json.words, l.r.json.hint], [['누워서 골반 내회전'], 1, 1], '목록을 올리지 않은 선생님도'); s.who = 'kim';
  const many = await stt(s, '&eng=v5&hint=1', okMai, H(Array.from({ length: 300 }, (_, i) => '말 ' + i))); assert.deepEqual([many.r.json.hint, many.r.json.words], [80, 82], '많아야 여든 개');
  const g = await stt(s, '&eng=v5&hint=1', (c) => ((c.form || c.json).model === MAI ? no(500, 'oops')() : okMai()), H(['내회전'])); assert.deepEqual([g.r.json.engine, 'hint' in g.r.json], ['elevenlabs/scribe-v3', false], '다른 엔진에는 보내지 않는다');
  s.env.PT_STT_WORDS = '0'; const off = await stt(s, '&eng=v5&hint=1', okMai, H(['내회전'])); assert.deepEqual([terms(off.mai[0]), 'hint' in off.r.json], [[], false], '목록을 끄면 이것도 보내지 않는다'); delete s.env.PT_STT_WORDS;
  const r = await stt(s, '&eng=v5&hint=1', [no(400, 'keyterms'), okMai], H(['내회전'])); assert.deepEqual([r.mai.map((c) => terms(c).length), 'hint' in r.r.json], [[3, 0], false], '엔진이 거절하면 목록 없이 다시');
  const rest = await stt(s, '&eng=v5&hint=1', okMai, H(['내회전'])); assert.deepEqual([terms(rest.mai[0]), 'hint' in rest.r.json], [[], false], '그 뒤 한 시간은 보내지 않는다');
});
await t('받아쓰기: 목록 때문에 거절당하면 목록 없이 한 번 더 받아쓰고, 까닭을 적어 두고, 한 시간은 보내지 않는다', async () => {
  for (const [st, msg] of [[400, 'keyterms are not supported by this model'], [404, 'No endpoints found that support the requested parameters'], [422, 'invalid media: keyterms'], [413, 'too many keyterms']]) {
    const s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}');
    const a = await stt(s, '&eng=v5', [no(st, msg), okMai]); assert.deepEqual([a.r.status, a.r.json.engine, a.r.json.words, a.mai.map((c) => terms(c).length), a.r.json.tried.map((x) => [x.st, x.kt, x.bad])], [200, MAI, undefined, [1, 0], [[st, 1, undefined], [200, undefined, undefined]]], msg);
    assert.deepEqual(a.mai.map((c) => !!c.form), [true, true], '파일로 보내는 모양은 그대로 두고 목록만 뺀다'); assert.equal(a.r.json.miss.length, 0);
    const l = (await s.look()).json.no; assert.deepEqual([l.st, l.e, l.d.indexOf(msg) > 0], [st, MAI, true]);
    const b = await stt(s, '&eng=v5', okMai); assert.deepEqual([b.mai.length, terms(b.mai[0]).length], [1, 0]);
  }
});
await t('받아쓰기: 목록 없이도 거절당한 파일은 목록 탓이 아니다. 다른 선생님의 목록을 끄지 않는다. 정말 목록 탓이면 새 인스턴스도 안다', async () => {
  const s = await setup(ENV), W = '{"words":["버드독"]}'; await s.pt('kim', 'PUT', '/pt-words', W); await s.pt('lee', 'PUT', '/pt-words', W); const sent = async (who, or) => { s.who = who; return (await stt(s, '&eng=v5', or)).mai.map((c) => terms(c).length); };
  assert.deepEqual(await sent('kim', no(400, 'Unsupported audio format')), [1, 0]); assert.deepEqual([(await s.look()).json.no, await sent('lee', okMai), await sent('kim', okMai)], [null, [1], [1]]);
  assert.deepEqual(await sent('kim', [no(400, 'keyterms'), okMai]), [1, 0]); assert.ok((await s.look()).json.no); await fresh(s); assert.deepEqual(await sent('lee', okMai), [0], '인스턴스가 바뀔 때마다 또 거절당하고 두 번 보내지 않는다');
  const c = s.env.BUCKET.json(WD + 'no.json'); c.at -= 3600000 + 1000; await s.env.BUCKET.put(WD + 'no.json', JSON.stringify(c)); await fresh(s); assert.deepEqual(await sent('lee', okMai), [1], '한 시간이 지나면 다시 보내 본다');
  await fresh(s); s.env.BUCKET.fail = (w, k) => (/no\.json/.test(k) ? 'down' : ''); assert.deepEqual(await sent('lee', okMai), [1], '그 기록을 읽지 못해도 받아쓴다'); s.env.BUCKET.fail = null;
});
await t('받아쓰기: 목록과 함께 거절당한 일을 "파일이 잘못됐다"는 증거로 쓰지 않는다. 정말 읽지 못하는 파일이면 그렇다고 답한다', async () => {
  const s = await setup(ENV), broken = no(400, 'could not process file - is it a valid media file?'); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}');
  const a = await stt(s, '&eng=v5', broken); assert.deepEqual([a.r.status, a.r.json.engine, a.mai.length, a.r.json.miss[0].fmt], [200, 'whisper-large-v3', 2, 1], '예비 엔진이 받아쓰고, 형식을 거절한 것으로 알린다(앱이 WAV 로 바꿔 보낸다)');
  const f = mockFetch([{ match: OR, reply: broken }, { match: GROQ, reply: no(400, 'could not process file - is it a valid media file?') }]);
  try { const w2 = await loadNew(); const r = await call(w2, s.env, 'POST', '/stt?app=pt&v=2&eng=v5', { headers: { 'X-PT-Token': s.tok.kim, 'X-API-Key': 'test-app-key', 'Content-Type': 'audio/mp4' }, body: M4A() }); assert.deepEqual([r.status, r.json.error], [422, 'stt-bad-audio']); } finally { f.restore(); }
});
await t('받아쓰기: 소리를 남기지 않는 곳이 목록을 받지 않으면, 그 조건을 풀기 전에 목록부터 뺀다', async () => {
  const data = no(404, 'No endpoints found matching your data policy (Zero data retention)'), prov = (c) => JSON.parse(c.form.provider).zdr === true;
  let s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}');
  const a = await stt(s, '&eng=v5', [data, okMai]); assert.deepEqual([a.r.json.words, a.mai.map((c) => [prov(c), terms(c).length])], [undefined, [[true, 1], [true, 0]]]);
  s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}');
  const b = await stt(s, '&eng=v5', [data, data, okMai]); assert.deepEqual([b.r.json.words, b.mai.map((c) => [prov(c), terms(c).length])], [1, [[true, 1], [true, 0], [false, 1]]], '그런 곳이 아예 없으면 예전처럼 넓히고 목록도 다시 보낸다');
  assert.equal((await s.look()).json.no, null, '목록이 쓰였으면 거절로 적지 않는다'); assert.equal(terms((await stt(s, '&eng=v5', okMai)).mai[0]).length, 1);
});
await t('받아쓰기: 잔액이 없거나 열쇠가 틀리면 목록을 빼고 또 묻지 않는다. 목록을 읽지 못해도 받아쓴다', async () => {
  for (const f of [no(402, 'Insufficient credits'), no(401, 'No auth credentials found'), no(429, 'Rate limited'), no(500, 'oops')]) { const s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}'); assert.equal((await stt(s, '&eng=v5', f)).mai.length, 1); }
  const s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}'); s.worker = await loadNew(); s.env.BUCKET.fail = (w, k) => (/ptwords/.test(k) ? 'down' : '');
  const p = mockFetch([{ match: OR, reply: okMai }]); let r; try { r = await call(s.worker, s.env, 'POST', '/stt?app=pt&v=2&eng=v5', { headers: { 'X-PT-Token': s.tok.kim, 'X-API-Key': 'test-app-key', 'Content-Type': 'audio/mp4' }, body: M4A() }); } finally { p.restore(); }
  assert.deepEqual([r.status, r.json.engine, r.json.words], [200, MAI, undefined]);
});
await t('JSON 으로 다시 보낼 때는 목록이 이미 빠져 있다', async () => {
  const s = await setup(ENV); await s.pt('kim', 'PUT', '/pt-words', '{"words":["버드독"]}');
  const a = await stt(s, '&eng=v5', [no(400, 'x'), no(400, 'x'), okMai]); assert.deepEqual([a.r.json.engine, a.mai.map((c) => (c.form ? 'form' + terms(c).length : 'json')), 'keyterms' in a.mai[2].json], [MAI, ['form1', 'form0', 'json'], false]);
});

say(fails ? '\n' + fails + '개 실패 (모두 ' + count + '개)' : '\n모두 통과: ' + count + '개');
process.exit(fails ? 1 : 0);
