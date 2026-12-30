/* PT 수업일지 — ai.js 검사(node tests/pt/ai.test.js). 실패하면 종료 코드 1.
   네트워크는 쓰지 않는다: fetch 를 흉내 내어 앱이 보내는 요청과, 서버 답을 읽는 방식을 본다. 이름과 열쇠는 모두 지어낸 것이다. */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/');
const ST = 'https://storage.example.test', PASS = 'https://ai.example.test';
const G = globalThis;
function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; }
['exdata', 'util', 'logic', 'db'].forEach((f) => require(P + f + '.js'));
const NG = G.NG, L = NG.L;

// 검사마다 ai.js 를 새로 불러 앞 검사의 기억(하루 횟수·막힌 서버·서버 기능)이 남지 않게 한다
let calls = [], uses = [], AI = null, kv = {};
function fresh(o) {
  o = o || {};
  calls = []; uses = []; kv = {};
  Object.defineProperty(G, 'localStorage', { value: store(), configurable: true, writable: true });
  Object.defineProperty(G, 'sessionStorage', { value: store(), configurable: true, writable: true });
  G.APP_CONFIG = Object.assign({ R2_WORKER_URL: ST + '/', AI_WORKER_URL: PASS, R2_API_KEY: 'test-key', AI_WORKER_KEY: '', ANTHROPIC_MODEL: 'claude-haiku-4-5' }, o.cfg);
  NG.DB = { kvGet: async (k) => kv[k] || null, kvSet: async (k, v) => { kv[k] = v; } };
  NG.Auth = { token: () => (o.token === undefined ? 'pt-test-token' : o.token) };
  if (o.session) for (const k in o.session) G.sessionStorage.setItem(k, o.session[k]);
  if (o.local) for (const k in o.local) G.localStorage.setItem(k, o.local[k]);
  if (o.rec) NG.Rec = o.rec; else delete NG.Rec;
  delete require.cache[require.resolve(P + 'ai.js')];
  require(P + 'ai.js');
  AI = NG.AI;
  const ver = o.ver === undefined ? { stt: { v: 2, engines: ['scribe', 'groq'] }, claude: { v: 2, models: ['claude-opus-5-6', 'claude-sonnet-5-6'] } } : o.ver;
  G.fetch = async (u, init) => {
    init = init || {};
    const c = { u: String(u), method: init.method || 'GET', h: init.headers || {}, raw: init.body, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body, signal: init.signal };
    if (/\/__ver$/.test(c.u)) { fresh.ver++; if (typeof ver === 'function') return ver(c); return ver ? js(ver) : js({ error: 'not found' }, 404); }
    if (/\/pt-usage$/.test(c.u)) { uses.push(c); return o.use ? o.use(c) : js({ ok: true }); }   // 토큰 수 알림은 따로 모은다
    calls.push(c);
    return o.on(c, calls.length);
  };
  fresh.ver = 0;
}
const js = (o, st, h) => new Response(JSON.stringify(o), { status: st || 200, headers: Object.assign({ 'content-type': 'application/json' }, h) });
const msg = (o, x) => js(Object.assign({ model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }] }, x));
const hai = (text, stop) => js({ model: 'claude-haiku-4-5', stop_reason: stop || 'end_turn', content: [{ type: 'text', text }] });
const where = () => calls.map((c) => (c.u.indexOf(ST) === 0 ? 'store' : 'pass') + ':' + String(c.body.model).replace('claude-', ''));
async function thrown(p) { try { await p; } catch (e) { return e; } assert.fail('오류가 나야 한다'); }

// ---- 표본 ----
const INPUT = {
  lesson: { date: '2026-12-22', minutes: 50, session_no: 3 }, health_consent: false,
  segments: [{ i: 1, min: 0, t: '자 스쿼트 시작할게요 하나 둘 셋 넷 다섯 무릎 조금만 더 벌려 주세요' }, { i: 2, min: 3, t: '이십 킬로로 열두 개 갑니다 아주 잘하셨어요 오늘 자세가 많이 좋아졌네요' }],
  recap: '', manual_entries: [{ name: '플랭크', unit: 'sec', sets: [{ w: null, r: 30 }], note: '' }], memos: [], rejected: ['랫풀다운']
};
const ex = (o) => Object.assign({ name: '스쿼트', said_as: '스쿼트', status: 'done', quote: '자 스쿼트 시작할게요 하나 둘 셋', seg: 1, confidence: 'high', unit: 'rep', sets: [{ w: 20, r: 12 }], well: '', fix: '무릎을 조금 더 벌립니다.', cues: [] }, o);
const RAW = {
  transcript_quality: 'good', quality_note: '', exercises: [ex(), ex({ name: '레그프레스', said_as: '레그프레스', quote: '레그프레스 사십 킬로로 해 볼게요' }), ex({ name: '랫풀다운', said_as: '랫풀다운' })],
  feedback_manual: [], coaching: [], homework: [], condition: { text: '', quote: '' }, highlights: [], summary: [{ text: '오늘 스쿼트를 했습니다.', about: ['스쿼트'] }], next_said: [], trainer_note: '', uncertain: []
};
const PLAN_IN = { member: { goal: '체력', caution: '' }, health_consent: false, today: [], next_said: [], recent_parts: {}, today_parts: {}, previous_lessons: [], known_exercises: ['스쿼트'] };
const PLAN = { focus: '상체 위주', items: [{ name: '스쿼트', sets: 3, reps: 12, weight: 20, unit: 'rep', note: '허리 통증 때문에 가볍게' }] };
const blob = () => new Blob([new Uint8Array(3000)], { type: 'audio/mp4' });

// ---- SSE 만들기 ----
const ev = (o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n';
const start = (m) => ev({ type: 'message_start', message: { model: m || 'claude-opus-5-6', content: [], usage: { input_tokens: 10 } } });
const block = (i, b, ds) => ev({ type: 'content_block_start', index: i, content_block: b }) + ds.map((d) => ev({ type: 'content_block_delta', index: i, delta: d })).join('') + ev({ type: 'content_block_stop', index: i });
const textBlock = (i, t) => { const n = Math.ceil(t.length / 3); return block(i, { type: 'text', text: '' }, [t.slice(0, n), t.slice(n, 2 * n), t.slice(2 * n)].map((x) => ({ type: 'text_delta', text: x }))); };
const think = (i) => block(i, { type: 'thinking', thinking: '' }, [{ type: 'thinking_delta', thinking: '음' }, { type: 'signature_delta', signature: 'x' }]);
const fin = (stop, x) => ev({ type: 'message_delta', delta: Object.assign({ stop_reason: stop }, x), usage: { output_tokens: 5 } }) + ev({ type: 'message_stop' });
const PING = 'event: ping\ndata: {"type": "ping"}\n\n';
function sse(text, size, opt) {
  opt = opt || {};
  const b = Buffer.from(text, 'utf8'); let i = 0;
  return new Response(new ReadableStream({
    pull(c) {
      if (i < b.length) { c.enqueue(new Uint8Array(b.subarray(i, i += size || b.length))); return; }
      if (opt.hang) return new Promise(() => { });
      if (opt.err) c.error(new TypeError('network error')); else c.close();
    }
  }), { status: 200, headers: { 'content-type': opt.ct || 'text/event-stream; charset=utf-8' } });
}
const VER_S = { stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models: ['claude-opus-5-6'], stream: true } };

const T = [];
const test = (name, fn) => T.push([name, fn]);

// ================= 받아쓰기 =================
test('stt: 새 서버 — 주소·머리말·말차례', async () => {
  fresh({ on: () => js({ v: 2, text: '무시', engine: 'scribe_v3', dur: 180.2, turns: [{ s: 0, e: 3, sp: 0, t: '스쿼트 시작할게요' }, { s: 3, e: 5, sp: 1, t: '네 알겠습니다' }] }) });
  const r = await AI.stt(blob(), { eng: '' });
  assert.deepStrictEqual([calls.length, calls[0].u, calls[0].method], [1, ST + '/stt?app=pt&v=2', 'POST']);
  assert.strictEqual(decodeURIComponent(calls[0].h['X-STT-Prompt']), L.STT_NEUTRAL);
  assert.strictEqual(calls[0].h['Content-Type'], 'audio/mp4'); assert.strictEqual(calls[0].h['X-API-Key'], 'test-key');
  assert.strictEqual(r.text, 'A: 스쿼트 시작할게요 B: 네 알겠습니다');
  assert.deepStrictEqual([r.engine, r.dur, r.v, r.turns.length], ['scribe_v3', 180.2, 2, 2]);
  await AI.stt(blob(), { eng: 'groq' });
  assert.strictEqual(calls[1].u, ST + '/stt?app=pt&v=2&eng=groq');
  assert.strictEqual(AI.usage().stt, 2);
});
test('sttCmp: 엔진 하나만 골라 보내고, 수업 녹음과 똑같이 다듬은 글을 돌려준다. 안내말은 보내지 않는다', async () => {
  fresh({ on: (c) => js({ v: 2, cmp: 'scribe', text: '무시', engine: 'scribe_v3', dur: 20, turns: [{ s: 0, e: 3, sp: 0, t: '스쿼트 시작할게요' }, { s: 3, e: 5, sp: 1, t: '네 알겠습니다' }], tried: [{ e: 'scribe_v3', st: 200, ms: 2100 }] }) });
  const r = await AI.sttCmp(blob(), 'scribe');
  assert.deepStrictEqual([calls.length, calls[0].u, calls[0].h['Content-Type'], calls[0].h['X-API-Key'], 'X-STT-Prompt' in calls[0].h, AI.usage().stt], [1, ST + '/stt?app=pt&v=2&cmp=scribe', 'audio/mp4', 'test-key', false, 1]);
  assert.deepStrictEqual([r.text, r.engine, r.ms, r.dur], ['A: 스쿼트 시작할게요 B: 네 알겠습니다', 'scribe_v3', 2100, 20]);
  fresh({ on: () => js({ v: 2, cmp: 'large', text: '', turns: [], tried: [] }) });
  assert.deepStrictEqual([(await AI.sttCmp(blob(), 'large')).text, (await AI.sttCmp(blob(), 'large')).ms], ['', 0], '빈 답은 정상');
});
test('sttCmp: 답하지 못한 까닭과 할 일을 우리말로 말한다. 다른 엔진의 답이나 비교를 모르는 서버의 답은 쓰지 않는다', async () => {
  const why = async (st, body) => { fresh({ on: () => js(body, st) }); return (await thrown(AI.sttCmp(blob(), 'scribe'))).message; }, tr = (o) => ({ error: 'stt-cmp-failed', cmp: 'scribe', tried: [{ e: 'scribe_v3', st: 400, ms: 1 }, Object.assign({ e: 'scribe_v3', ms: 9 }, o)] });
  const say = async (st, body, id, want) => { fresh({ on: () => js(body, st) }); assert.strictEqual((await thrown(AI.sttCmp(blob(), id || 'scribe'))).message, want); }, or = (o) => tr(Object.assign({ e: 'microsoft/mai-transcribe-2.5' }, o));
  await say(501, { error: 'stt-cmp-off' }, '', '이 엔진이 서버에 켜져 있지 않습니다. 창을 닫았다가 다시 열어 보세요.');
  assert.match(await why(200, { v: 2, text: '글', engine: 'whisper-large-v3', turns: [] }), /비교 기능을 모르는/);
  assert.match(await why(200, { v: 2, cmp: 'large', text: '글', turns: [] }), /비교 기능을 모르는/);
  await say(429, { error: 'daily-cap' }, '', '오늘 이 엔진을 비교할 수 있는 횟수를 다 썼습니다. 내일 다시 보내 보세요.');
  await say(503, { error: 'cap-busy' }, '', '저장 서버가 잠시 바쁩니다. 조금 뒤 다시 보내 보세요.');
  assert.match(await why(500, { error: 'x' }), /저장 서버 오류 500/);
  assert.match(await why(401, { error: 'unauthorized' }), /인증 실패\(401\)/);
  // 무료 한도: 언제 다시 보내면 되는지 한도마다 다르다
  assert.match(await why(502, tr({ st: 429, lim: 'ASPH:1800' })), /무료 한도\(한 시간에 소리 30분까지\)를 다 썼습니다\. 한 시간쯤 뒤에/);
  assert.match(await why(502, tr({ st: 429, lim: 'RPM:10' })), /무료 한도\(1분에 10번까지\)를 다 썼습니다\. 1분쯤 뒤에/);
  assert.match(await why(502, tr({ st: 429, lim: 'RPD:100' })), /하루에 100번까지\)를 다 썼습니다\. 내일 다시/);
  assert.match(await why(502, tr({ st: 429, lim: 'CFDAY:10000' })), /무료 한도\(하루에 소리 3시간 반쯤까지\)를 다 썼습니다\. 내일 다시/);
  for (const o of [{ st: 429 }, { st: 429, lim: 'XYZ:1' }]) assert.match(await why(502, tr(o)), /업체의 사용 한도를 넘었습니다\. 1분쯤 뒤에/);
  await say(502, tr({ st: 429, q: 1 }), 'gemini', '구글의 무료 한도(1분에 30번, 하루에 300번)를 넘었습니다. 1분쯤 뒤에 다시 보내 보고, 그래도 안 되면 내일 해 보세요.');   // 구글은 잠깐의 한도도 “사용량이 없다”고 답한다
  // 충전과 열쇠: 어디서 고쳐야 하는지 이름을 말한다
  for (const o of [{ st: 401, q: 1 }, { st: 402 }]) await say(502, tr(o), '', '이 업체에 남은 사용량이 없습니다. 충전하거나 다음 달에 다시 해 보세요.');
  for (const o of [{ st: 402, q: 1 }, { st: 402 }]) await say(502, or(o), '', 'OpenRouter 에 충전한 금액이 없습니다. openrouter.ai 에서 충전해 주세요.');
  await say(502, or({ st: 429, q: 1 }), '', '업체의 사용 한도를 넘었습니다. 1분쯤 뒤에 다시 보내 보세요.');   // OpenRouter 뒤의 회사가 잠깐 붐빈 것을 충전 이야기로 바꾸지 않는다
  for (const o of [{ st: 401 }, { st: 403 }, { st: 400, w: 'key' }]) { assert.match(await why(502, tr(o)), /^업체가 열쇠를 받지 않았습니다\./); assert.match(await why(502, or(o)), /OPENROUTER_API_KEY 값을 확인/); }
  assert.match(await why(502, tr({ st: 400, w: 'geo', d: 'User location is not supported' })), /서버가 있는 나라에서 온 요청을 받지 않습니다/);
  assert.match(await why(502, tr({ st: 403, w: 'phone' })), /본인 확인/);
  assert.match(await why(502, tr({ st: 404, w: 'data' })), /학습에 쓰지 않는 조건/);
  assert.match(await why(502, tr({ st: 401, w: 'free' })), /^이 회사가 무료 계정에서 온 요청을 막았습니다\. 열쇠는 맞습니다/);
  // 그 밖의 실패: 영어 원문이나 JSON 을 그대로 보이지 않는다
  assert.match(await why(502, tr({ st: 0, err: 'timeout' })), /시간 안에 답하지/);
  assert.match(await why(502, tr({ st: 0, err: 'network' })), /이 업체에 연결하지 못했습니다/);
  assert.match(await why(502, tr({ st: 200, err: 'parse' })), /답을 읽지 못했습니다/);
  assert.match(await why(502, tr({ st: 503, d: '{ "error": { "code": 503, "message": "The model is overloaded.' })), /^이 업체가 지금 답하지 못합니다\(503\)\. 조금 뒤 다시 보내 보세요\.$/);
  assert.match(await why(502, tr({ st: 400, bad: 1, d: 'x' })), /녹음 형식을 받지 않았습니다/);
  assert.match(await why(502, tr({ st: 400, d: 'bad model' })), /^업체 오류 400: bad model$/);
  assert.match(await why(502, tr({ st: 404, d: '{"error":{"message":"No such model"}}' })), /^업체 오류 404: No such model$/);
  assert.match(await why(502, tr({ st: 404, d: '{"detail":1}' })), /^업체 오류 404$/);
  fresh({ on: () => { throw new TypeError('Failed to fetch'); } }); assert.strictEqual((await thrown(AI.sttCmp(blob(), 'cf'))).message, '저장 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 보내 보세요.');
  // 형식을 받지 않은 것만 표시한다(app.js 가 WAV 로 바꿔 다시 보낸다)
  // 까닭을 밝히지 않은 400·415·422 도 형식 때문일 수 있다
  const bad = async (o) => { fresh({ on: () => js(tr(o), 502) }); return (await thrown(AI.sttCmp(blob(), 'scribe'))).bad; };
  assert.deepStrictEqual([await bad({ st: 400, bad: 1 }), await bad({ st: 400 }), await bad({ st: 415 }), await bad({ st: 400, w: 'key' }), await bad({ st: 400, q: 1 }), await bad({ st: 404 }), await bad({ st: 0, err: 'timeout' })], [true, true, true, false, false, false, false]);
  fresh({ on: () => js({ v: 2, cmp: 'turbo', text: '가', turns: [], tried: [{ e: 'whisper-large-v3-turbo', st: 200, ms: 5, rd: 100 }] }) });
  assert.strictEqual((await AI.sttCmp(blob(), 'turbo')).rd, 100, 'Groq 의 하루 요청 한도');
  fresh({ on: () => js({ v: 2, cmp: 'mai', text: '가', turns: [], usd: 0.0012, tried: [] }) }); assert.strictEqual((await AI.sttCmp(blob(), 'mai')).usd, 0.0012, '이 녹음에 실제로 든 값');
});
test('stt: 업체의 한도에 걸리면 어떤 한도인지 말하고 그만큼 기다린다. 받아쓰지 못한 요청은 오늘 횟수에서 뺀다', async () => {
  const run = async (st, body) => { fresh({ on: () => js(body, st) }); const e = await thrown(AI.stt(blob(), {})); return [e.busy, e.retry, e.message, AI.usage().stt]; };
  assert.deepStrictEqual(await run(503, { error: 'stt-upstream-busy', retry: 341, lim: 'ASPH:1800' }), [true, 341, '받아쓰기 업체의 한도(한 시간에 소리 30분까지)를 다 썼습니다.', 0]);
  assert.deepStrictEqual(await run(503, { error: 'stt-upstream-busy', retry: 30, lim: '' }), [true, 30, '받아쓰기 서버가 붐빕니다.', 0]);
  // 옛 서버는 업체의 답을 글 그대로 준다
  const old = (t) => ({ error: 'groq 429', detail: JSON.stringify({ error: { message: 'Rate limit reached for model `whisper-large-v3-turbo` in organization `org_x` service tier `on_demand` on ' + t, type: 'seconds' } }).slice(0, 300) });
  assert.deepStrictEqual(await run(502, old('seconds of audio per day (ASPD): Limit 7200, Used 7100, Requested 180. Please try again in 16m40.5s. Need more?')), [true, 1001, '받아쓰기 업체의 한도(하루에 소리 2시간까지)를 다 썼습니다.', 0]);
  assert.deepStrictEqual((await run(502, old('requests per day (RPD): Limit 100, Used 100, Requested 1. Please try again in 1h2m3s.'))).slice(0, 2), [true, 3723]);
  fresh({ on: () => js({ error: 'groq 500' }, 502) }); await thrown(AI.stt(blob(), {})); assert.strictEqual(AI.usage().stt, 1, '다른 오류는 그대로 센다');
});
test('stt: 1.7.3 의 app.js 처럼 옵션 없이 부르면 아무것도 보내지 않고 fatal 로 멈춘다', async () => {
  fresh({ on: () => js({ v: 2, text: 'A: 가', turns: [{ s: 0, e: 1, sp: 0, t: '가' }] }) });
  for (const x of [undefined, null, 'scribe']) { const e = await thrown(AI.stt(blob(), x)); assert.strictEqual(e.fatal, true); }
  assert.deepStrictEqual([calls.length, AI.usage().stt], [0, 0]);
});
test('stt: 새 서버의 빈 답(소리 없음)은 정상', async () => {
  fresh({ on: () => js({ v: 2, text: '', engine: 'whisper-large-v3', dur: 30, turns: [] }) });
  const r = await AI.stt(blob(), {}); assert.deepStrictEqual([r.text, r.turns, r.v], ['', [], 2]);
});
test('stt: 옛 서버({text}만) — 다듬은 글, turns 없음', async () => {
  fresh({ ver: null, on: () => js({ text: ' ' + L.STT_NEUTRAL + ' 스쿼트 스무 킬로로 갈게요 ' }) });
  assert.deepStrictEqual(await AI.stt(blob(), { eng: 'groq' }), { text: '스쿼트 스무 킬로로 갈게요', turns: null, engine: 'whisper-large-v3-turbo(구)', dur: 0, v: 0 });
});
test('stt: 오류 표시', async () => {
  const run = async (st, body) => { fresh({ on: () => js(body, st) }); const e = await thrown(AI.stt(blob(), {})); return [!!e.busy, e.retry, !!e.bad, !!e.fatal, !!e.cap, !!e.budget]; };
  assert.deepStrictEqual(await run(503, { error: 'stt-upstream-busy', retry: 45 }), [true, 45, false, false, false, false]);
  assert.deepStrictEqual(await run(503, { error: 'stt-upstream-busy' }), [true, 120, false, false, false, false]);
  assert.deepStrictEqual(await run(502, { error: 'groq 429', detail: 'rate limit' }), [true, 120, false, false, false, false]);
  assert.deepStrictEqual(await run(422, { error: 'stt-bad-audio' }), [false, undefined, true, false, false, false]);
  assert.deepStrictEqual(await run(429, { error: 'daily-cap' }), [false, undefined, false, true, true, false]);
  for (const st of [401, 404, 501]) assert.deepStrictEqual(await run(st, {}), [false, undefined, false, true, false, false]);
  for (const [st, b] of [[503, { error: 'cap-busy' }], [502, { error: 'groq 500' }], [502, { error: 'stt-upstream' }], [413, {}]]) assert.deepStrictEqual(await run(st, b), [false, undefined, false, false, false, false]);
});
test('stt: 통신 실패는 TypeError 그대로, 안에서 다시 보내도 하루 횟수는 1회', async () => {
  fresh({ on: () => { throw new TypeError('Failed to fetch'); } });
  const e = await thrown(AI.stt(blob(), {}));
  assert.ok(e instanceof TypeError); assert.deepStrictEqual([e.message, e.net], ['저장 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.', true]);   // 수업 화면에 그대로 보인다
  assert.strictEqual(calls.length, 2); assert.strictEqual(calls[1].h['X-STT-Prompt'], undefined); assert.strictEqual(AI.usage().stt, 1);
  // 힌트를 붙인 요청이 답을 받은 뒤에는 통신이 끊겨도 힌트 없이 다시 보내지 않는다
  let cut = false; fresh({ on: () => { if (cut) throw new TypeError('x'); return js({ text: '안녕하세요 반갑습니다' }); } });
  await AI.stt(blob(), {}); cut = true; await thrown(AI.stt(blob(), {})); assert.strictEqual(calls.length, 2);
});
test('stt: 이 기기 한도를 다 쓰면 보내지 않는다', async () => {
  fresh({ on: () => js({ text: '가나다' }) });
  kv.budget = { d: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), stt: 300, ai: 80 };
  assert.strictEqual((await thrown(AI.stt(blob(), {}))).budget, true);
  assert.strictEqual((await thrown(AI.organize(INPUT))).budget, true);
  assert.strictEqual((await thrown(AI.plan(PLAN_IN))).budget, true);
  assert.strictEqual(calls.length, 0);
});

test('이 기기 한도: 쓴 횟수를 읽지 못하면 0부터 세어 덮어쓰지 않고, 다음 요청 때 다시 읽는다', async () => {
  fresh({ on: () => js({ text: '가나다' }) });
  const d = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), get = NG.DB.kvGet; kv.budget = { d, stt: 120, ai: 30 };
  NG.DB.kvGet = async () => { throw new Error('저장소가 답하지 않습니다'); };
  await AI.stt(blob(), {}); assert.deepStrictEqual([kv.budget.stt, kv.budget.ai], [120, 30]);
  NG.DB.kvGet = get; await AI.stt(blob(), {}); assert.deepStrictEqual([kv.budget.stt, kv.budget.ai], [121, 30]);
});

// ================= 새 차례(eng=v5): Microsoft MAI → ElevenLabs → Groq =================
const V5 = (order, engines) => ({ stt: { v: 2, engines: engines || ['groq'], order: order || ['mai', 'scribe', 'large', 'turbo'] }, claude: { v: 2, models: [] } });
const MAI = (text, x) => js(Object.assign({ v: 2, text, engine: 'microsoft/mai-transcribe-2.5', dur: 60, turns: text ? [{ s: 0, e: 60, t: text }] : [], usd: 0.0018, miss: [] }, x));
const GROQ = (text, miss) => js({ v: 2, text, engine: 'whisper-large-v3', dur: 60, turns: text ? [{ s: 0, e: 60, t: text }] : [], miss: miss || [] });
const isWavBody = (c) => c.raw.type === 'audio/wav', sent = () => calls.map((c) => (/&eng=([^&]*)/.exec(c.u) || ['', ''])[1] + (isWavBody(c) ? ':wav' : ':raw'));
const mem = () => JSON.parse(G.localStorage.getItem('ngpt_stt') || '{}');
// sec 초짜리 WAV(초당 1,000 표본으로 줄여 만든다)
const wavOf = (sec) => { const n = Math.round(sec * 1000), v = new DataView(new ArrayBuffer(44 + n * 2)); v.setUint32(24, 1000, true); v.setUint32(28, 2000, true); v.setUint32(40, n * 2, true); return new Blob([v.buffer], { type: 'audio/wav' }); };
const recOf = (sec, o) => Object.assign({ n: 0, on: 0, top: 0, wav: async function () { this.n++; this.on++; this.top = Math.max(this.top, this.on); await new Promise((r) => setTimeout(r, 2)); this.on--; return wavOf(sec); } }, o);
const FMT = [{ k: 'mai', st: 400, fmt: 1 }];

test('v5: 서버가 그 차례를 알 때만 eng=v5 로 보낸다. 모르는 서버에는 지금까지의 길로 보내고, 보낼 때마다 지금 값을 본다', async () => {
  fresh({ ver: V5(), on: () => MAI('스쿼트 시작할게요') });
  const r = await AI.stt(blob(), { eng: 'v5' });
  assert.deepStrictEqual([sent(), fresh.ver, r.text, r.engine, r.usd, r.miss, r.v], [['v5:raw'], 1, '스쿼트 시작할게요', 'microsoft/mai-transcribe-2.5', 0.0018, [], 2]);
  assert.strictEqual(decodeURIComponent(calls[0].h['X-STT-Prompt']), L.STT_NEUTRAL);
  assert.deepStrictEqual(AI.caps().stt.order, ['mai', 'scribe', 'large', 'turbo']);
  await AI.stt(blob(), { eng: 'v5' }); assert.strictEqual(fresh.ver, 1, '10분 안에는 서버에 다시 묻지 않는다');
  // 4판까지의 회원은 서버가 새 차례를 알아도 지금까지의 길이다
  await AI.stt(blob(), { eng: '' }); await AI.stt(blob(), { eng: 'groq' }); await AI.stt(blob(), { eng: 'v6' }); assert.deepStrictEqual(sent().slice(2), [':raw', 'groq:raw', ':raw']);
  // 그 차례를 모르는 2.x 서버, 옛 서버, 답하지 않는 서버
  for (const ver of [{ stt: { v: 2, engines: ['scribe', 'groq'] }, claude: { v: 2, models: [] } }, null, () => { throw new TypeError('x'); }]) {
    fresh({ ver, on: () => GROQ('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sent(), [':raw']);
  }
  // 앱을 켤 때 잠깐 끊겨 서버의 답을 한 번도 듣지 못했으면, 2분을 기다리지 않고 보내기 전에 다시 묻는다. 묻는 중이면 그 답을 기다린다
  let down = true; fresh({ ver: () => { if (down) throw new TypeError('x'); return js(V5()); }, on: () => MAI('가나다라') });
  await AI.capsLoad(); down = false; await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent(), fresh.ver], [['v5:raw'], 2]);
  fresh({ ver: V5(), on: () => MAI('가나다라') }); const first = AI.capsLoad(); await AI.stt(blob(), { eng: 'v5' }); await first; assert.deepStrictEqual([sent(), fresh.ver], [['v5:raw'], 1]);
  // 몇 시간을 기다린 구간: 그 사이 서버를 올렸으면 새 차례로, 되돌렸으면 지금까지의 길로
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  try {
    let now = null; fresh({ ver: () => (now ? js(now) : js({ error: 'x' }, 404)), on: () => GROQ('가나다라') });
    await AI.stt(blob(), { eng: 'v5' }); now = V5(); shift = 3 * 60000; await AI.stt(blob(), { eng: 'v5' }); now = null; shift = 20 * 60000; await AI.stt(blob(), { eng: 'v5' });
    assert.deepStrictEqual(sent(), [':raw', 'v5:raw', ':raw']);
  } finally { Date.now = real; }
});
test('v5: 동의서(5판)에 없는 업체로 가는 엔진이 서버의 차례에 들어 있으면 그 차례를 쓰지 않는다', async () => {
  for (const [order, odd] of [[['mai', 'gemini', 'large'], ['gemini']], [['cf', 'large'], ['cf']], [['gpt'], ['gpt']]]) {
    fresh({ ver: V5(order), on: () => GROQ('가나다라') }); await AI.stt(blob(), { eng: 'v5' });
    assert.deepStrictEqual([sent(), AI.caps().stt.order, AI.caps().stt.odd], [[':raw'], [], odd]);
    const kept = JSON.parse(G.sessionStorage.getItem('ngpt_caps')); fresh({ session: { ngpt_caps: JSON.stringify(kept) }, on: () => js({}) });
    assert.deepStrictEqual([AI.caps().stt.order, AI.caps().stt.odd], [[], odd], '화면을 새로 고쳐도 같다');
  }
  fresh({ ver: V5(['scribe', 'large', 'turbo']), on: () => GROQ('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent(), AI.caps().stt.odd], [['v5:raw'], []]);
});
test('v5: MAI 가 녹음 형식을 받지 않으면 같은 구간을 WAV 로 한 번 더 보내 그 글을 쓰고, 그다음 구간은 처음부터 WAV 로 보낸다', async () => {
  const rec = recOf(60);
  fresh({ ver: V5(), rec, on: (c) => (isWavBody(c) ? MAI('스쿼트 이십 킬로 열두 개') : GROQ('스쿼트 이집 킬로 열두 게', FMT)) });
  const r = await AI.stt(blob(), { eng: 'v5', ms: 60000 });
  assert.deepStrictEqual([sent(), r.text, r.engine, AI.usage().stt, rec.n], [['v5:raw', 'v5:wav'], '스쿼트 이십 킬로 열두 개', 'microsoft/mai-transcribe-2.5', 2, 1]);
  assert.ok(Math.abs(Date.now() - mem().wav) < 5000, '이 기기에 적어 둔다');
  await AI.stt(blob(), { eng: 'v5', ms: 60000 }); assert.deepStrictEqual(sent().slice(2), ['v5:wav'], '다음 구간은 한 번만, WAV 로');
  // 4판 회원의 구간은 바꾸지 않는다. MAI 가 차례에 없으면 바꾸지 않는다
  await AI.stt(blob(), { eng: '' }); assert.deepStrictEqual([sent().slice(3), rec.n], [[':raw'], 2]);
  const kept = JSON.stringify(mem()), rec2 = recOf(60);
  fresh({ local: { ngpt_stt: kept }, ver: V5(['scribe', 'large']), rec: rec2, on: () => GROQ('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent(), rec2.n], [['v5:raw'], 0]);
  // 앱을 다시 열어도 7일 동안 기억하고, 그 뒤에는 녹음 그대로 다시 보내 본다
  const day = (n) => JSON.stringify({ wav: Date.now() - n * 86400000 });
  fresh({ local: { ngpt_stt: day(6.9) }, ver: V5(), rec: recOf(60), on: () => MAI('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sent(), ['v5:wav']);
  fresh({ local: { ngpt_stt: day(7.1) }, ver: V5(), rec: recOf(60), on: () => MAI('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sent(), ['v5:raw']);
  // 이미 WAV 인 소리는 바꾸지 않는다
  const rec3 = recOf(60); fresh({ local: { ngpt_stt: day(1) }, ver: V5(), rec: rec3, on: () => GROQ('가나다라', FMT) }); await AI.stt(wavOf(3), { eng: 'v5' }); assert.deepStrictEqual([sent(), rec3.n], [['v5:wav'], 0]);
});
test('v5: MAI 가 거절하지 않고 긴 구간을 거의 못 읽었으면 WAV 로 하루에 한 번 견주어 본다', async () => {
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  const LONG = '스쿼트 이십 킬로 열두 개 네 세트 하겠습니다', SHORT = '한 세트 더요', opt = { eng: 'v5', ms: 180000 }, mai = (t, dur) => MAI(t, { dur });
  try {
    // 녹음 그대로는 빈 글, WAV 는 제대로: 그 글을 쓰고 다음 구간은 처음부터 WAV
    fresh({ ver: V5(), rec: recOf(180), on: (c) => (isWavBody(c) ? mai(LONG, 180) : mai('', 180)) });
    assert.deepStrictEqual([(await AI.stt(blob(), opt)).text, (await AI.stt(blob(), opt)).text, sent()], [LONG, LONG, ['v5:raw', 'v5:wav', 'v5:wav']]);
    // 앞부분 40초만 읽었다: 그럴듯한 글이 있어도 견주어 본다
    fresh({ ver: V5(), rec: recOf(180), on: (c) => (isWavBody(c) ? mai(LONG + ' ' + LONG, 180) : mai(LONG, 40)) });
    assert.deepStrictEqual([(await AI.stt(blob(), opt)).text, sent()], [LONG + ' ' + LONG, ['v5:raw', 'v5:wav']]);
    // 그냥 조용한 구간: WAV 도 같다 → 먼저 받은 답을 쓰고, 오늘은 더 견주지 않는다. 내일 한 번 더
    let quiet = true; const rec = recOf(180); fresh({ ver: V5(), rec, on: () => mai(quiet ? SHORT : LONG, 180) });
    for (let i = 0; i < 3; i++) assert.strictEqual((await AI.stt(blob(), opt)).text, SHORT); assert.deepStrictEqual(sent(), ['v5:raw', 'v5:wav', 'v5:raw', 'v5:raw']); assert.strictEqual(mem().wav, undefined);
    shift = 25 * 3600000; await AI.stt(blob(), opt); assert.deepStrictEqual(sent().slice(4), ['v5:raw', 'v5:wav']);
    // 녹음 그대로도 잘 읽는 것을 보았으면 조용한 구간을 의심하지 않는다. 앞부분만 읽은 것은 그래도 견준다
    quiet = false; await AI.stt(blob(), opt); quiet = true; shift = 72 * 3600000; await AI.stt(blob(), opt); assert.deepStrictEqual(sent().slice(6), ['v5:raw', 'v5:raw']);
    G.fetch = ((f) => async (u, i) => { calls.push({ u: String(u), raw: i.body }); return mai(SHORT, 30); })(G.fetch); await AI.stt(blob(), opt); assert.deepStrictEqual(sent().slice(8), ['v5:raw', 'v5:wav']);
    // 견주다 실패해도 먼저 받은 답은 그대로다
    fresh({ ver: V5(), rec: recOf(180), on: (c) => { if (isWavBody(c)) throw new TypeError('x'); return mai(SHORT, 180); } }); assert.deepStrictEqual([(await AI.stt(blob(), opt)).text, mem().wav], [SHORT, undefined]);
    // 음성 메모와 점검 녹음(길이를 넘기지 않거나 짧다), MAI 가 아닌 엔진의 짧은 글은 견주지 않는다
    for (const [o, a] of [[{ eng: 'v5' }, () => mai(SHORT, 3)], [{ eng: 'v5', ms: 20000 }, () => mai('', 20)], [opt, () => GROQ(SHORT, [{ k: 'mai', st: 500 }])]]) { fresh({ ver: V5(), rec: recOf(180), on: a }); await AI.stt(blob(), o); assert.deepStrictEqual(sent(), ['v5:raw']); }
  } finally { Date.now = real; }
});
test('v5: WAV 로 다시 보낸 것이 잘못돼도 먼저 받은 글을 잃지 않는다', async () => {
  const first = '스쿼트 이십 킬로 열두 개', two = async (second, rec) => {
    fresh({ ver: V5(), rec: rec || recOf(60), on: (c) => (isWavBody(c) ? second(c) : GROQ(first, FMT)) });
    const r = await AI.stt(blob(), { eng: 'v5', ms: 60000 }); return [r.text, r.engine, calls.length];
  };
  assert.deepStrictEqual(await two(() => GROQ('다른 글', [{ k: 'mai', st: 500 }])), [first, 'whisper-large-v3', 2], '두 번째도 MAI 가 아니면 먼저 받은 글');
  assert.deepStrictEqual(await two(() => MAI('')), [first, 'whisper-large-v3', 2], 'MAI 가 빈 글을 주면 먼저 받은 글을 버리지 않는다');
  assert.deepStrictEqual(await two(() => { throw new TypeError('Failed to fetch'); }), [first, 'whisper-large-v3', 2]);
  assert.deepStrictEqual(await two(() => js({ error: 'stt-upstream' }, 502)), [first, 'whisper-large-v3', 2]);
  assert.deepStrictEqual(await two(() => js({ error: 'daily-cap' }, 429)), [first, 'whisper-large-v3', 2]);
  assert.deepStrictEqual(await two(null, { wav: async () => { throw new Error('이 폰에서 소리 형식을 바꾸지 못했습니다.'); } }), [first, 'whisper-large-v3', 1], '바꾸지 못하면 보내지 않는다');
  assert.deepStrictEqual(await two(null, { wav: async () => wavOf(12) }), [first, 'whisper-large-v3', 1], '60초 녹음이 12초로 풀렸다: 뒤가 잘린 파일을 보내지 않는다');
  assert.deepStrictEqual(await two(null, { wav: async () => ({ size: 21 * 1024 * 1024, type: 'audio/wav' }) }), [first, 'whisper-large-v3', 1], '너무 큰 파일');
  fresh({ ver: V5(), on: () => GROQ(first, FMT) }); assert.strictEqual((await AI.stt(blob(), { eng: 'v5' })).text, first, '바꾸는 기능이 없는 폰');
  // 오늘 횟수가 한 번 남았으면 두 번째는 보내지 않는다
  fresh({ ver: V5(), rec: recOf(60), on: () => GROQ(first, FMT) }); kv.budget = { d: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), stt: 299, ai: 0 };
  assert.deepStrictEqual([(await AI.stt(blob(), { eng: 'v5' })).text, calls.length], [first, 1]);
});
test('v5: 바꾸는 길이 잘못돼도 녹음을 버리지 않는다', async () => {
  const day = JSON.stringify({ wav: Date.now() });
  // 처음부터 WAV 로 보냈는데 서버가 소리로 풀지 못했다(422): 바꾼 파일이 잘못된 것일 수 있으니 녹음 그대로 보내 보고, 하루 동안 바꾸지 않는다
  let rec = recOf(60); fresh({ local: { ngpt_stt: day }, ver: V5(), rec, on: (c) => (isWavBody(c) ? js({ error: 'stt-bad-audio' }, 422) : GROQ('가나다라', FMT)) });
  assert.deepStrictEqual([(await AI.stt(blob(), { eng: 'v5' })).text, sent()], ['가나다라', ['v5:wav', 'v5:raw']]);
  await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent().slice(2), rec.n], [['v5:raw'], 1]);
  // 녹음 그대로 보내도 422 면 그때는 못 쓰는 구간이다
  fresh({ local: { ngpt_stt: day }, ver: V5(), rec: recOf(60), on: () => js({ error: 'stt-bad-audio' }, 422) }); assert.strictEqual((await thrown(AI.stt(blob(), { eng: 'v5' }))).bad, true); assert.strictEqual(calls.length, 2);
  // 형식을 거절한 답이 오류로 왔다(뒤의 엔진도 못 받아썼다): WAV 로 바로 한 번 더
  fresh({ ver: V5(), rec: recOf(60), on: (c) => (isWavBody(c) ? MAI('가나다라') : js({ error: 'stt-upstream-busy', retry: 300, lim: 'ASPH:1800', miss: FMT }, 503)) });
  assert.deepStrictEqual([(await AI.stt(blob(), { eng: 'v5' })).engine, sent(), AI.usage().stt], ['microsoft/mai-transcribe-2.5', ['v5:raw', 'v5:wav'], 1], '붐벼서 못 받아쓴 것은 오늘 횟수에서 뺀다');
  // 둘 다 못 받아썼다: 버려도 되는 것은 둘 다 못 쓰는 파일이라고 한 때뿐이다
  const both = async (a, b) => { fresh({ ver: V5(), rec: recOf(60), on: (c) => (isWavBody(c) ? b() : a()) }); const e = await thrown(AI.stt(blob(), { eng: 'v5' })); return [!!e.bad, !!e.busy, !!e.net, calls.length]; };
  const BUSY = () => js({ error: 'stt-upstream-busy', retry: 30, miss: FMT }, 503), BAD = () => js({ error: 'stt-bad-audio', miss: FMT }, 422), CUT = () => { throw new TypeError('x'); };
  assert.deepStrictEqual(await both(BUSY, BAD), [false, true, false, 2]); assert.deepStrictEqual(await both(BAD, BUSY), [false, true, false, 2]);
  assert.deepStrictEqual(await both(BAD, CUT), [false, false, true, 2]); assert.deepStrictEqual(await both(BAD, BAD), [true, false, false, 2]);
});
test('v5: MAI 가 WAV 도 잇달아 세 번 거절하면 형식 때문이 아니다: 하루 동안 바꾸지도 두 번 보내지도 않는다', async () => {
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  try {
    const rec = recOf(60); let ok = false; fresh({ ver: V5(), rec, on: (c) => (ok && isWavBody(c) ? MAI('가나다라') : GROQ('가나다라', [Object.assign({ k: 'mai', st: 400 }, isWavBody(c) ? {} : { fmt: 1 })])) });
    for (let i = 0; i < 3; i++) await AI.stt(blob(), { eng: 'v5' });
    assert.deepStrictEqual([sent(), AI.sttTrouble()], [['v5:raw', 'v5:wav', 'v5:wav', 'v5:wav'], null]);
    await AI.stt(blob(), { eng: 'v5' }); shift = 11 * 60000; await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent().slice(4), rec.n, AI.sttTrouble().w], [['v5:raw', 'v5:raw'], 3, 'no'], '이제 녹음 그대로 한 번씩만');
    shift = 25 * 3600000; ok = true; await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([sent().slice(6), AI.sttTrouble()], [['v5:raw', 'v5:wav'], null], '하루가 지나면 다시 해 본다');
    // 잇달아가 아니면 세지 않는다. 다른 까닭(붐빔·잔액·열쇠)도 세지 않는다
    const off = mem().off;
    for (const m of [{ st: 400 }, { st: 400 }, null, { st: 415 }, { st: 422 }, null, { st: 500 }, { st: 429, lim: 'RPM:10' }, { st: 402, q: 1 }, null, { st: 401, w: 'key' }, null, { st: 400, w: 'geo' }]) { ok = !m; G.fetch = ((f) => async (u, i) => { calls.push({ u: String(u), raw: i.body }); return m ? GROQ('가', [Object.assign({ k: 'mai' }, m)]) : MAI('가나다라'); })(G.fetch); await AI.stt(blob(), { eng: 'v5' }); }
    assert.deepStrictEqual([mem().bad, mem().off, sent().slice(8).map((x) => x.slice(3)).join(' ')], [0, off, 'wav wav wav wav wav wav wav wav wav raw wav raw wav'], '세는 것은 까닭을 밝히지 않은 거절뿐이다');
  } finally { Date.now = real; }
});
test('v5: 바꾼 큰 파일만 자꾸 가지 못하면 녹음 그대로 보내고, 두 번 그러면 WAV 를 30분, 또 그러면 하루 쉰다', async () => {
  const real = Date.now, st = G.setTimeout; let shift = 0; Date.now = () => real() + shift;
  G.setTimeout = (f, ms, ...a) => st(f, ms === 75000 ? 5 : ms, ...a);   // 75초 한도를 바로 넘긴다
  const wav = () => JSON.stringify({ wav: real() }), one = () => AI.stt(blob(), { eng: 'v5' });
  try {
    // 느린 인터넷 · 처리 시간을 넘긴 서버(Cloudflare 의 1102 는 답을 읽을 수 없는 실패로 보인다) · 까닭 모를 서버 오류
    const how = { slow: () => new Promise(() => { }), cut: () => { throw new TypeError('Failed to fetch'); }, e500: () => js({ error: 'internal' }, 500), e503: () => new Response('<html>', { status: 503 }), e413: () => js({ error: 'audio too large' }, 413) };
    for (const k in how) {
      shift = 0; let bad = true; const rec = recOf(180);
      fresh({ local: { ngpt_stt: wav() }, session: { ngpt_nohint: '1' }, ver: V5(), rec, on: (c) => (isWavBody(c) ? (bad ? how[k]() : MAI('가나다라')) : GROQ('마바사아', FMT)) });
      await thrown(one()); assert.strictEqual((await one()).text, '마바사아', k); assert.deepStrictEqual([sent(), rec.n], [['v5:wav', 'v5:wav', 'v5:raw'], 2], k);
      assert.strictEqual((await one()).text, '마바사아'); assert.deepStrictEqual(sent().slice(3), ['v5:wav', 'v5:raw'], k + ': 다음 구간은 그 자리에서 녹음 그대로까지 보낸다');
      const said = []; AI.onTrouble = (t) => said.push(t && t.w); await one(); await one(); assert.strictEqual(AI.sttTrouble(), null, k); shift = 11 * 60000; await one();
      assert.deepStrictEqual([sent().slice(5), rec.n, AI.sttTrouble().w], [['v5:raw', 'v5:raw', 'v5:raw'], 3, 'big'], k + ': 쉬는 동안에는 바꾸지도 않는다');
      shift = 31 * 60000; assert.strictEqual((await one()).text, '마바사아'); assert.deepStrictEqual(sent().slice(8), ['v5:raw', 'v5:wav'], k + ': 30분 뒤 한 번 해 본다. 글은 이미 받아 두었다');
      shift = 23 * 3600000; await one(); assert.deepStrictEqual([sent().slice(10), said.every((x) => x === 'big')], [['v5:raw'], true], k + ': 이번에는 하루를 쉰다. 그동안 까닭은 한 가지로만 말한다');
      shift = 25 * 3600000; bad = false; assert.strictEqual((await one()).text, '가나다라'); assert.deepStrictEqual([sent().slice(11), mem().wf, mem().wo, AI.sttTrouble()], [['v5:raw', 'v5:wav'], 0, 0, null], k + ': 되면 처음으로 돌아간다');
      bad = true; await thrown(one()); assert.deepStrictEqual(sent().slice(13), ['v5:wav'], k);
    }
    // 앞서 두 번 그런 것은 쉼이 끝나고 6시간이 지나면 잊는다: 어제 일로 오늘의 첫 번이 하루짜리 쉼이 되지 않게
    const h = 3600000, slow = (c) => { if (isWavBody(c)) throw new TypeError('x'); return GROQ('마바사아', FMT); };
    for (const [ago, wo, off] of [[7, 1, false], [5, 3, true]]) {
      shift = 0; fresh({ local: { ngpt_stt: JSON.stringify({ wav: real(), wf: 1, wo: 2, wt: real() - (ago + 0.5) * h, off: real() - ago * h }) }, session: { ngpt_nohint: '1' }, ver: V5(), rec: recOf(60), on: slow });
      await one(); assert.deepStrictEqual([sent(), mem().wo, mem().off > real() + 23 * h], [['v5:wav', 'v5:raw'], wo, off], ago + '시간 전');
    }
    // 끊겼던 인터넷이 마침 그때 돌아온 것이면(한 번) 쉬지 않는다
    let n = 0; shift = 0; fresh({ local: { ngpt_stt: wav() }, session: { ngpt_nohint: '1' }, ver: V5(), rec: recOf(60), on: (c) => { if (++n <= 2) throw new TypeError('x'); return isWavBody(c) ? MAI('가나다라') : GROQ('마바사아', FMT); } });
    await AI.capsLoad(); await thrown(one()); await one(); await one(); assert.deepStrictEqual([sent(), mem().off, mem().wo], [['v5:wav', 'v5:wav', 'v5:raw', 'v5:wav'], undefined, 0]);
    // 녹음 그대로도 가지 않으면 크기 탓이 아니다(인터넷이 없음): 쉬지 않고, 인터넷이 돌아오면 WAV 로 간다
    let down = true; shift = 0; fresh({ local: { ngpt_stt: wav() }, session: { ngpt_nohint: '1' }, ver: V5(), rec: recOf(60), on: () => { if (down) throw new TypeError('x'); return MAI('가나다라'); } });
    await AI.capsLoad(); for (let i = 0; i < 3; i++) await thrown(one()); down = false; await one(); assert.deepStrictEqual([sent().pop(), mem().off], ['v5:wav', undefined]);
    // 엔진이 모두 붐비거나, 오늘 한도를 다 썼거나, 그만 보내기로 한 것은 세지 않는다
    for (const r of [() => js({ error: 'stt-upstream-busy', retry: 120 }, 503), () => js({ error: 'daily-cap' }, 429), () => js({ error: 'unauthorized' }, 401)]) {
      fresh({ local: { ngpt_stt: wav() }, token: '', ver: V5(), rec: recOf(60), on: r }); for (let i = 0; i < 4; i++) await thrown(one()); assert.deepStrictEqual([sent().every((x) => x === 'v5:wav'), mem().wf], [true, undefined]);
    }
  } finally { Date.now = real; G.setTimeout = st; }
});
test('v5: 잔액이 없는 동안에는 큰 WAV 를 올리지 않는다. 충전하면 저절로 WAV 와 MAI 로 돌아온다', async () => {
  let q = true; fresh({ local: { ngpt_stt: JSON.stringify({ wav: Date.now() }) }, ver: V5(), rec: recOf(60), on: (c) => (q ? GROQ('마바사아', [{ k: 'mai', st: 402, q: 1 }]) : isWavBody(c) ? MAI('가나다라') : GROQ('마바사아', FMT)) });
  const one = async () => (await AI.stt(blob(), { eng: 'v5' })).text;
  assert.deepStrictEqual([await one(), await one(), await one(), sent()], ['마바사아', '마바사아', '마바사아', ['v5:wav', 'v5:raw', 'v5:raw']]); assert.strictEqual(AI.sttTrouble().w, 'q');
  q = false; assert.deepStrictEqual([await one(), await one(), sent().slice(3), AI.sttTrouble()], ['가나다라', '가나다라', ['v5:raw', 'v5:wav', 'v5:wav'], null]);
});
test('WAV 로 바꿔 보내는 것은 서버가 MAI 를 가장 먼저 부를 때만이다', async () => {
  for (const [order, want] of [[['mai', 'large'], ['v5:wav']], [['large', 'mai'], ['v5:raw']], [['scribe', 'mai', 'large'], ['v5:raw']]]) {
    const rec = recOf(60); fresh({ local: { ngpt_stt: JSON.stringify({ wav: Date.now() }) }, ver: V5(order), rec, on: () => GROQ('가나다라') });
    await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sent(), want, order.join());
  }
});
test('돈이 드는 엔진에 필요한 로그인 표는 그 표를 아는 새 서버로만 간다', async () => {
  const tok = () => calls.map((c) => c.h['X-PT-Token'] || '');
  fresh({ ver: V5(), on: () => MAI('가나다라') }); await AI.stt(blob(), { eng: 'v5' }); await AI.stt(blob(), { eng: '' }); assert.deepStrictEqual(tok(), ['pt-test-token', 'pt-test-token']);
  fresh({ on: () => GROQ('가나다라') }); await AI.stt(blob(), { eng: '' }); assert.deepStrictEqual([tok(), fresh.ver], [['pt-test-token'], 1], '서버의 답을 아직 듣지 못했으면 먼저 묻는다');
  fresh({ ver: null, on: () => js({ text: '가나다라' }) }); await AI.stt(blob(), { eng: 'v5' }); await AI.stt(blob(), { eng: '' }); await AI.stt(blob(), { eng: 'groq' }); assert.deepStrictEqual(tok(), ['', '', ''], '옛 서버(모르는 머리말이 붙으면 브라우저가 막는다)');
  fresh({ token: '', ver: V5(), on: () => GROQ('가나다라', [{ k: 'mai', st: 401, w: 'login' }]) }); await AI.stt(blob(), { eng: 'v5' }); const t = AI.sttTrouble(); assert.deepStrictEqual([tok(), t.k, t.w, t.by], [[''], 'mai', 'login', 'whisper-large-v3']);
  fresh({ ver: V5(), on: () => js({ v: 2, cmp: 'mai', text: '가나다라', tried: [] }) }); await AI.capsLoad(); await AI.sttCmp(blob(), 'mai'); assert.deepStrictEqual(tok(), ['pt-test-token'], '비교');
  fresh({ ver: V5(), on: () => js({ error: 'stt-login' }, 403) }); await AI.capsLoad(); assert.ok(/로그인이 풀려/.test((await thrown(AI.sttCmp(blob(), 'mai'))).message));
});
test('앞 엔진이 까닭 모르게 10분 넘게 잇달아 받아쓰지 못하면 알린다: 거절은 세 번, 답이 없는 것은 여섯 번. 한 번 받아쓰면 처음부터 다시 센다', async () => {
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  let ans; const go = async (m, min) => { shift += (min == null ? 3 : min) * 60000; ans = m ? GROQ('가나다라', [Object.assign({ k: 'mai' }, m)]) : MAI('가나다라'); await AI.stt(blob(), { eng: 'v5' }); const t = AI.sttTrouble(); return t && t.w; };
  const all = async (list) => { const out = []; for (const m of list) out.push(await go(m)); return out; }, DATA = { st: 404, w: 'data' };
  try {
    fresh({ ver: V5(), on: () => ans });   // 구간은 3분마다 하나씩 간다
    assert.deepStrictEqual(await all([DATA, DATA, DATA, DATA, DATA]), [null, null, null, null, 'no']); assert.strictEqual(await go(), null, '나으면 지운다');
    assert.deepStrictEqual(await all([{ st: 0 }, { st: 502 }, { st: 429, lim: 'RPM:10' }, { st: 0 }, { st: 0 }, { st: 0 }]), [null, null, null, null, null, 'no']); await go();
    for (let i = 0; i < 12; i++) assert.strictEqual(await go(i % 5 === 4 ? null : { st: 500 }), null, '드문드문한 실패는 말하지 않는다');
    // 밀린 구간 여덟을 1분 안에 보내는 동안 MAI 가 잠깐 답하지 않았다: 문제로 적지 않는다. 그 뒤로도 이어지면 적는다
    await go(); for (let i = 0; i < 8; i++) assert.strictEqual(await go({ st: 502 }, 0.1), null); assert.strictEqual(await go({ st: 502 }, 12), 'no');
    await go(); assert.strictEqual(await go({ st: 402, q: 1 }), 'q'); assert.strictEqual(await go({ st: 500 }), 'q', '아는 까닭을 모르는 까닭으로 덮지 않는다');
    // 큰 파일로 바꿔 보내야 하는데 그것이 가지 않아 쉬는 동안이면 그렇게 말한다
    shift = 0; fresh({ local: { ngpt_stt: JSON.stringify({ wav: Date.now(), wo: 2, wt: Date.now(), off: Date.now() + 1500000 }) }, ver: V5(), rec: recOf(60), on: () => GROQ('가나다라', FMT) });
    for (let i = 0; i < 5; i++) { shift = i * 180000; await AI.stt(blob(), { eng: 'v5' }); } assert.deepStrictEqual([sent().join(), AI.sttTrouble().w], ['v5:raw,v5:raw,v5:raw,v5:raw,v5:raw', 'big']);
  } finally { Date.now = real; }
});
test('쓰는 동안 서버를 옛 파일로 되돌리면(로그인 표를 붙인 요청을 브라우저가 막는다) 다음 것을 보내기 전에 서버에 다시 묻고 표 없이 보낸다', async () => {
  for (const eng of ['v5', '', 'groq']) {
    let old = false; fresh({ ver: () => (old ? js({ error: 'not found' }, 404) : js(V5())), session: { ngpt_nohint: '1' }, on: (c) => { if (old && c.h['X-PT-Token']) throw new TypeError('Failed to fetch'); return old ? js({ text: '가나다라' }) : GROQ('가나다라'); } });
    const go = () => AI.stt(blob(), { eng }); await go(); assert.deepStrictEqual([calls[0].h['X-PT-Token'], fresh.ver], ['pt-test-token', 1], eng);
    old = true; assert.strictEqual((await thrown(go())).net, true); assert.strictEqual((await go()).text, '가나다라', eng); assert.deepStrictEqual(calls.map((c) => c.h['X-PT-Token'] || ''), ['pt-test-token', 'pt-test-token', ''], eng);
    old = false; await go(); assert.strictEqual(calls[3].h['X-PT-Token'], undefined, eng + ': 10분 안에는 다시 묻지 않는다');
  }
  // 열두 시간 켜 둔 앱도 10분이 지난 답은 다시 묻는다(어느 길이든)
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  try { for (const eng of ['', 'groq']) { shift = 0; fresh({ ver: V5(), on: () => GROQ('가') }); await AI.stt(blob(), { eng }); shift = 11 * 60000; await AI.stt(blob(), { eng }); assert.strictEqual(fresh.ver, 2, eng); } } finally { Date.now = real; }
});
test('4판 회원의 길에서도 풀린 로그인을 알린다. 다시 로그인하면 바로 지운다', async () => {
  let ans = null; const seen = [], SCR = () => js({ v: 2, text: '가나다라', engine: 'scribe_v3', turns: [] }), LOST = [{ k: 'scribe', st: 401, w: 'login' }], go = async (eng) => { try { await AI.stt(blob(), { eng }); } catch (e) { } const t = AI.sttTrouble(); return t && [t.k, t.w, t.by, t.or]; };
  for (const order of [undefined, ['mai', 'large']]) {   // 차례(PT_STT_ORDER)에서 ElevenLabs 를 뺐어도 4판 회원의 수업에는 쓴다
    fresh({ ver: V5(order, ['scribe', 'groq']), on: () => ans() }); AI.onTrouble = (t) => seen.push(t && t.w); seen.length = 0;
    ans = SCR; assert.deepStrictEqual([await go(''), seen], [null, []]);
    ans = () => GROQ('가나다라', LOST); assert.deepStrictEqual(await go(''), ['scribe', 'login', 'whisper-large-v3', false]);
    ans = () => js({ error: 'stt-upstream', miss: LOST }, 502); assert.deepStrictEqual(await go(''), ['scribe', 'login', '', false]);
    ans = () => GROQ('가나다라'); assert.deepStrictEqual(await go('groq'), ['scribe', 'login', '', false], '그보다 앞선 동의의 구간은 아무것도 말해 주지 않는다');
    ans = SCR; assert.strictEqual(await go(''), null); assert.deepStrictEqual(seen, ['login', 'login', null]);
  }
  const LOGIN = () => GROQ('가나다라', [{ k: 'mai', st: 401, w: 'login' }]);
  fresh({ ver: V5(), on: LOGIN }); await AI.stt(blob(), { eng: 'v5' }); assert.strictEqual(AI.sttTrouble().w, 'login'); AI.sttLogged(); assert.deepStrictEqual([AI.sttTrouble(), mem().tr], [null, null]);
  fresh({ ver: V5(), on: () => GROQ('가나다라', [{ k: 'mai', st: 402, q: 1 }]) }); await AI.stt(blob(), { eng: 'v5' }); AI.sttLogged(); assert.strictEqual(AI.sttTrouble().w, 'q', '다른 문제는 로그인으로 풀리지 않는다');
});
test('열쇠에 걸어 둔 한도를 다 쓴 것은 잔액과 나눠 말한다. 비교에서 그 엔진이 답하면 적어 둔 문제를 지운다', async () => {
  let ans = null; const v5 = async () => { await AI.stt(blob(), { eng: 'v5' }); const t = AI.sttTrouble(); return t && t.w; }, cmp = async (id) => { ans = () => js({ v: 2, cmp: id, text: '가나다라', engine: id, tried: [{ e: id, st: 200, ms: 10 }] }); await AI.sttCmp(blob(), id); const t = AI.sttTrouble(); return t && t.w; };
  const start = (o) => fresh(Object.assign({ ver: V5(), on: () => ans() }, o)), miss = (o) => { ans = () => GROQ('가나다라', [Object.assign({ k: 'mai' }, o)]); };
  start(); miss({ st: 403, q: 1, cap: 1 }); assert.strictEqual(await v5(), 'cap'); miss({ st: 402, q: 1 }); assert.strictEqual(await v5(), 'q');
  assert.deepStrictEqual([await cmp('scribe'), await cmp('mai')], ['q', null], '다른 엔진이 답한 것은 상관없다'); assert.strictEqual(mem().no, 0);
  start({ local: { ngpt_stt: JSON.stringify({ tr: { k: 'mai', w: 'big', by: 'x', at: 1 } }) } }); await AI.capsLoad(); assert.strictEqual(await cmp('mai'), 'big', '짧은 녹음이 간 것으로 큰 파일까지 간다고 보지는 않는다');
  const say = async (t) => { ans = () => js({ error: 'stt-cmp-failed', cmp: 'mai', tried: [Object.assign({ e: 'microsoft/mai-transcribe-2.5', ms: 5 }, t)] }, 502); return (await thrown(AI.sttCmp(blob(), 'mai'))).message; };
  for (const st of [402, 403]) assert.ok(/걸어 둔 한도.*API Keys/.test(await say({ st, q: 1, cap: 1 })), String(st)); assert.ok(/충전한 금액이 없습니다/.test(await say({ st: 402, q: 1 })));
  assert.ok(/다시 로그인/.test(await say({ st: 409, w: 'login', d: '새 앱(2.2)부터 쓸 수 있습니다' })), '이 앱에서는 로그인 표가 없을 때만 온다'); assert.ok(/1분쯤 뒤/.test(await say({ st: 429 })), '잠깐 막힌 것');
});
test('v5: 바꾸는 데 20초가 넘으면 녹음 그대로 보낸다. 폰이 앱을 재운 시간은 세지 않고, 한 번에 하나만 바꾼다', async () => {
  const real = Date.now, si = G.setInterval; let shift = 0, step = 1000; Date.now = () => real() + shift;
  G.setInterval = (f) => si(() => { shift += step; f(); }, 1);   // 한 번 돌 때마다 step 만큼 시간이 간 것으로 본다
  try {
    const day = JSON.stringify({ wav: Date.now() }); let go = null; const rec = { n: 0, wav: function () { this.n++; return new Promise((r) => { go = r; }); } };
    fresh({ local: { ngpt_stt: day }, ver: V5(), rec, on: (c) => (isWavBody(c) ? MAI('가나다라') : GROQ('마바사아')) });
    const t0 = Date.now(); assert.strictEqual((await AI.stt(blob(), { eng: 'v5' })).text, '마바사아'); assert.ok(Date.now() - t0 >= 20000 && Date.now() - t0 < 24000, String(Date.now() - t0));
    // 매달린 것이 끝나기 전에는 새로 풀지 않고 바로 보낸다. 끝나면 다시 바꾼다
    const t1 = Date.now(); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([rec.n, Date.now() - t1 < 3000, sent()], [1, true, ['v5:raw', 'v5:raw']]);
    // 끝내 끝나지 않으면 10분 뒤에 다시 해 본다
    const g1 = go; shift += 600000; go = null; await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([rec.n, sent().length], [2, 3]); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([rec.n, sent().length], [2, 4]);
    g1(wavOf(60)); await new Promise((r) => setTimeout(r, 5)); rec.wav = async function () { this.n++; return wavOf(60); }; await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual([rec.n, sent()[4]], [3, 'v5:wav']);
    // 바꾸는 사이에 앱이 10분 동안 잠들었다 깼다: 그 시간은 5초까지만 센다
    step = 600000; let n = 0; rec.wav = () => new Promise((r) => { const t = si(() => { step = 1000; if (++n > 6) { clearInterval(t); r(wavOf(60)); } }, 1); });
    await AI.stt(blob(), { eng: 'v5' }); assert.strictEqual(sent()[5], 'v5:wav');
  } finally { Date.now = real; G.setInterval = si; }
  // 겹쳐 불러도 차례로 바꾼다
  const rec = recOf(60); fresh({ local: { ngpt_stt: JSON.stringify({ wav: Date.now() }) }, ver: V5(), rec, on: () => MAI('가나다라') });
  await Promise.all([1, 2, 3].map(() => AI.stt(blob(), { eng: 'v5' }))); assert.deepStrictEqual([rec.n, rec.top, sent()], [3, 1, ['v5:wav', 'v5:wav', 'v5:wav']]);
});
test('v5: WAV 로 바꾸는 사이에 수업을 지웠거나 동의를 철회했으면 더 보내지 않는다', async () => {
  let gone = false, left; const rec = { wav: async () => { gone = true; return wavOf(60); } }, opt = { eng: 'v5', stop: () => gone };
  fresh({ ver: V5(), rec, on: () => GROQ('가나다라', FMT) });
  assert.strictEqual((await AI.stt(blob(), opt)).text, '가나다라', '이미 받은 글은 돌려준다(남길지는 부르는 쪽이 정한다)'); assert.deepStrictEqual(sent(), ['v5:raw']);
  gone = false; left = AI.left('stt'); const e = await thrown(AI.stt(blob(), opt)); assert.deepStrictEqual([e.net, e.bad, e.fatal, e.busy, sent().length, left - AI.left('stt')], [undefined, undefined, undefined, undefined, 1, 0], '아는 뒤로는 처음부터 바꾸므로 아무것도 보내지 않고, 오늘 횟수도 쓰지 않는다');
});
test('v5: 다른 폰의 녹음에서 앞 엔진이 멈춘 것을 서버가 알려 주면 이 폰도 안다. 다시 받아쓴 것도 서버에서 듣고 지운다', async () => {
  const real = Date.now; let shift = 0, bad = null, ans = () => MAI('가나다라'); Date.now = () => real() + shift;
  const ver = () => { const o = V5(); o.stt.bad = bad; return js(o); }, sees = () => { const t = AI.sttTrouble(); return t && [t.k, t.w, t.by, t.all, t.told, AI.sttDown()]; }, ask = async () => { await AI.capsLoad(true); return sees(); }, L3 = 'whisper-large-v3', seen = [];
  const cap = (more) => ({ k: 'mai', w: 'q', at: Date.now(), by: L3, ...more });
  try {
    fresh({ ver, on: () => ans() }); AI.onTrouble = (t) => seen.push(t && [t.w, t.all]); assert.strictEqual(await ask(), null); assert.deepStrictEqual(seen, []);
    bad = cap(); assert.deepStrictEqual([await ask(), seen], [['mai', 'q', L3, true, '', true], [['q', true]]], '이 폰은 녹음한 적이 없다'); AI.sttTold('2026-12-25'); assert.strictEqual((await ask())[4], '2026-12-25', '언제 말했는지 이 폰에 남는다');
    bad = cap({ w: 'cap' }); assert.deepStrictEqual((await ask()).slice(1, 5), ['cap', L3, true, ''], '까닭이 바뀌면 다시 말한다'); bad = cap({ w: 'no' }); assert.strictEqual((await ask())[5], false); bad = cap({ at: Date.now() - 90000000 }); assert.strictEqual((await ask())[5], false, '하루가 지난 일로는 새 동의를 미루지 않는다');
    bad = cap({ k: 'gemini' }); assert.strictEqual(await ask(), null); bad = 'x'; assert.strictEqual(await ask(), null); bad = undefined; assert.strictEqual(await ask(), null);
    // 이 폰에서 MAI 가 받아썼으면 서버에 다시 묻기 전에도 지운다. 화면을 새로 고쳐도 되살아나지 않는다
    bad = cap(); await ask(); await AI.stt(blob(), { eng: 'v5' }); assert.strictEqual(sees(), null); const kept = { ngpt_caps: G.sessionStorage.getItem('ngpt_caps') }; fresh({ session: kept, ver, on: () => ans() }); AI.onTrouble = (t) => seen.push(t && [t.w, t.all]); assert.strictEqual(sees(), null);
    assert.ok(JSON.parse(kept.ngpt_caps).until > Date.now() + 500000, '다시 묻는 때는 그대로');
    bad = cap(); await ask(); ans = () => js({ v: 2, cmp: 'mai', text: '가', engine: 'mai', tried: [{ e: 'mai', st: 200, ms: 1 }] }); await AI.sttCmp(blob(), 'mai'); assert.strictEqual(sees(), null, '비교에서 답한 것도');
    // 이 폰의 녹음이 거절당했다 → 충전한 뒤 다른 폰이 먼저 받아썼다
    const dry = () => GROQ('가나다라', [{ k: 'mai', st: 402, q: 1 }]); ans = dry; bad = null; await ask(); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sees().slice(0, 4), ['mai', 'q', L3, false]);
    assert.ok(await ask(), '서버가 적는 데 걸리는 때(1분)에는 믿지 않는다'); shift = 61000; bad = undefined; assert.ok(await ask(), '서버가 모른다고 하면 그대로 둔다'); bad = null; seen.length = 0; assert.strictEqual(await ask(), null); assert.deepStrictEqual([seen, mem().tr], [[null], null]);
    for (const [m, w] of [[{ st: 401, w: 'login' }, 'login']]) { ans = () => GROQ('가', [Object.assign({ k: 'mai' }, m)]); await AI.stt(blob(), { eng: 'v5' }); shift += 120000; assert.strictEqual((await ask())[1], w, '이 폰만의 문제는 서버의 말로 지우지 않는다'); }
    // 서버에서 듣고 오늘 말했는데 이 폰의 녹음도 거절당했다: 하루에 두 번 말하지 않는다
    fresh({ ver, on: () => ans() }); ans = dry; bad = cap(); await ask(); AI.sttTold('2026-12-26'); await AI.stt(blob(), { eng: 'v5' }); assert.deepStrictEqual(sees().slice(3, 5), [false, '2026-12-26']);
  } finally { Date.now = real; }
});
test('v5: 잔액이 비었거나 열쇠가 맞지 않으면 적어 두고 알린다. MAI 가 다시 받아쓰면 지운다', async () => {
  let ans = null; const seen = []; fresh({ ver: V5(), on: () => ans() });
  AI.onTrouble = (t) => seen.push(t && [t.k, t.w, t.by, t.or]);
  const go = async (a) => { ans = a; try { await AI.stt(blob(), { eng: 'v5' }); } catch (e) { } const t = AI.sttTrouble(); return t && [t.k, t.w, t.by, t.or]; };
  assert.strictEqual(AI.sttTrouble(), null);
  assert.strictEqual(await go(() => MAI('가나다라')), null); assert.deepStrictEqual(seen, [], '문제가 없으면 부르지 않는다');
  assert.deepStrictEqual(await go(() => GROQ('가나다라', [{ k: 'mai', st: 402, q: 1 }, { k: 'scribe', st: 402, q: 1 }])), ['mai', 'q', 'whisper-large-v3', true]);
  AI.sttTold('2026-12-25'); assert.strictEqual(AI.sttTrouble().told, '2026-12-25');
  assert.deepStrictEqual(await go(() => GROQ('가나다라', [{ k: 'mai', st: 402, q: 1 }])), ['mai', 'q', 'whisper-large-v3', true]); assert.strictEqual(AI.sttTrouble().told, '2026-12-25', '같은 문제가 이어지면 언제 말했는지 남는다');
  assert.deepStrictEqual(await go(() => GROQ('가나다라', [{ k: 'mai', st: 500 }])), ['mai', 'q', 'whisper-large-v3', true], '잠깐의 오류로는 지우지 않는다');
  await AI.stt(blob(), { eng: '' }); assert.ok(AI.sttTrouble(), '4판 회원의 구간은 MAI 를 부르지 않으니 아무것도 말해 주지 않는다');
  assert.deepStrictEqual(await go(() => js({ error: 'stt-upstream', miss: [{ k: 'mai', st: 401, w: 'key' }] }, 502)), ['mai', 'key', '', true], '오류로 온 답에서도 읽는다'); assert.strictEqual(AI.sttTrouble().told, '', '다른 문제로 바뀌면 다시 말한다');
  const kept = G.localStorage.getItem('ngpt_stt'); assert.strictEqual(await go(() => MAI('')), null, 'MAI 가 다시 답했다(말이 없는 구간이어도)');
  assert.deepStrictEqual([seen[0], seen[seen.length - 1], seen.filter((x) => !x).length], [['mai', 'q', 'whisper-large-v3', true], null, 1]);
  // 앱을 다시 열어도 남는다. 차례에서 빠진 엔진의 문제는 말하지 않는다
  fresh({ local: { ngpt_stt: kept }, ver: V5(), on: () => MAI('가') }); assert.strictEqual(AI.sttTrouble(), null, '서버에 묻기 전에는 모른다'); await AI.capsLoad(); assert.strictEqual(AI.sttTrouble().w, 'key');
  fresh({ local: { ngpt_stt: kept }, ver: V5(['scribe', 'large']), on: () => GROQ('가') }); await AI.capsLoad(); assert.strictEqual(AI.sttTrouble(), null);
  // 대표가 차례를 바꿔 ElevenLabs 가 맨 앞일 때: 열쇠가 따로 있으면 ElevenLabs 에, 없으면 OpenRouter 에 충전한다. 뒤의 엔진이 받아쓴 것은 다 나은 것이 아니다
  for (const [eng, or] of [[['scribe', 'groq'], false], [['groq'], true]]) {
    fresh({ ver: V5(['scribe', 'mai', 'large'], eng), on: () => ans() });
    assert.deepStrictEqual(await go(() => MAI('가나다라', { miss: [{ k: 'scribe', st: 401, q: 1 }] })), ['scribe', 'q', 'microsoft/mai-transcribe-2.5', or]);
    assert.deepStrictEqual(await go(() => MAI('가나다라')), ['scribe', 'q', 'microsoft/mai-transcribe-2.5', or]);
    assert.strictEqual(await go(() => js({ v: 2, text: '가나다라', engine: 'elevenlabs/scribe-v3', turns: [], miss: [] })), null);
  }
  // 앞의 MAI 가 받아쓰고 있으면 뒤의 ElevenLabs 잔액은 지금 알릴 일이 아니다
  fresh({ ver: V5(), on: () => ans() }); await go(() => GROQ('가나다라', [{ k: 'mai', st: 500 }, { k: 'scribe', st: 402, q: 1 }])); assert.strictEqual(AI.sttTrouble().k, 'scribe'); assert.strictEqual(await go(() => MAI('가나다라')), null);
  // 저장소에 엉뚱한 값이 있어도 열린다
  for (const x of ['', '[]', '3', '{"tr":5,"wav":"x"}', '{bad']) { fresh({ local: { ngpt_stt: x }, ver: V5(), on: () => MAI('가나다라') }); assert.strictEqual((await AI.stt(blob(), { eng: 'v5' })).text, '가나다라'); assert.deepStrictEqual([sent(), AI.sttTrouble()], [['v5:raw'], null]); }
});

// ================= 서버 기능·모델 =================
test('caps: 기본값·캐시·강제·옛 서버·잠깐 끊김', async () => {
  fresh({ ver: VER_S, on: () => js({}) });
  assert.deepStrictEqual(AI.caps(), { at: 0, stt: { v: 0, engines: [], cmp: [], order: [], odd: [] }, claude: { v: 0, models: [], stream: false } });
  const c = await AI.capsLoad(); assert.ok(c.at > 0); assert.strictEqual(c.claude.v, 2); assert.strictEqual(c.claude.stream, true); assert.deepStrictEqual(c.stt.engines, ['groq']);
  await AI.capsLoad(); assert.strictEqual(fresh.ver, 1); await AI.capsLoad(true); assert.strictEqual(fresh.ver, 2);
  const saved = JSON.parse(G.sessionStorage.getItem('ngpt_caps')); assert.strictEqual(saved.claude.v, 2);
  fresh({ session: { ngpt_caps: JSON.stringify(saved) }, on: () => js({}) }); assert.strictEqual(AI.caps().claude.v, 2);
  // 앞 판의 앱이 적어 둔 값은 믿지 않고 바로 다시 묻는다(그 판이 모르던 기능은 적혀 있지 않다)
  fresh({ session: { ngpt_caps: JSON.stringify(Object.assign({}, saved, { ver: '2.1.0', until: Date.now() + 600000 })) }, ver: Object.assign({}, VER_S, { push: { v: 1 } }), on: () => js({}) });
  assert.deepStrictEqual([AI.caps().at, AI.pushV()], [0, 0]); await AI.capsLoad(); assert.deepStrictEqual([fresh.ver, AI.pushV()], [1, 1]);
  // 오래된 값 + 인터넷 끊김 → 알던 값을 유지
  fresh({ session: { ngpt_caps: JSON.stringify(Object.assign({}, saved, { until: 1 })) }, ver: () => { throw new TypeError('x'); }, on: () => js({}) });
  assert.strictEqual((await AI.capsLoad()).claude.v, 2); assert.strictEqual(fresh.ver, 1);
  // 오래된 값 + 서버가 404 → 0
  fresh({ session: { ngpt_caps: JSON.stringify(Object.assign({}, saved, { until: 1 })) }, ver: null, on: () => js({}) });
  assert.strictEqual((await AI.capsLoad()).claude.v, 0); await AI.capsLoad(); assert.strictEqual(fresh.ver, 1);
});
test('caps: 물은 지 10분(답을 못 받았으면 2분)이 지나야 다시 묻고, 겹친 물음에서는 나중에 물은 것의 답이 남고, 실패는 아는 답을 지우지 않는다', async () => {
  const real = Date.now; let shift = 0; Date.now = () => real() + shift;
  const min = (m) => { shift = m * 60000; };
  try {
    // 새 서버의 답을 받았다: 10분
    fresh({ ver: VER_S, on: () => js({}) }); await AI.capsLoad(); assert.strictEqual(fresh.ver, 1);
    min(9); await AI.capsLoad(); assert.strictEqual(fresh.ver, 1, '9분 뒤에는 묻지 않는다');
    min(11); assert.strictEqual((await AI.capsLoad()).claude.v, 2); assert.strictEqual(fresh.ver, 2, '11분 뒤에는 다시 묻는다');
    min(12); await AI.capsLoad(true); assert.strictEqual(fresh.ver, 3, '강제로 물으면("연결 확인") 언제나 바로 묻는다');
    // 옛 서버(404)이거나 인터넷이 끊겨 답을 받지 못했다: 2분
    for (const ver of [null, () => { throw new TypeError('x'); }]) {
      min(0); fresh({ ver, on: () => js({}) }); await AI.capsLoad(); assert.strictEqual(fresh.ver, 1);
      min(1); await AI.capsLoad(); assert.strictEqual(fresh.ver, 1, '1분 뒤에는 묻지 않는다');
      min(3); await AI.capsLoad(); assert.strictEqual(fresh.ver, 2, '3분 뒤에는 다시 묻는다');
    }
    // 서버에 물었는데 답을 받지 못했다(끊김, 서버 오류, 뜻 모를 답): 아는 답이 있으면 "연결 확인"이 실패했어도 그대로 쓰고(now = 이번에 답을 들었는가), 2분 뒤에 다시 묻는다
    const ONE = { stt: { v: 2, engines: ['scribe'] }, claude: { v: 2, models: ['claude-sonnet-5-6'] } }, use = () => [AI.caps().claude.v, AI.caps().claude.models.length, AI.modelUse().id];
    for (const bad of [() => { throw new TypeError('x'); }, () => js({ error: 'busy' }, 503), () => new Response('<html>로그인</html>', { status: 200 })]) {
      min(0); let down = false; fresh({ ver: () => (down ? bad() : js(ONE)), on: () => js({}) });
      assert.strictEqual((await AI.capsLoad()).now, true); const at = AI.caps().at; down = true; min(1);
      assert.strictEqual((await AI.capsLoad(true)).now, false); assert.deepStrictEqual([use(), AI.caps().at], [[2, 1, 'claude-sonnet-5-6'], at], '아는 답을 그대로 쓴다');
      min(2.5); await AI.capsLoad(); assert.strictEqual(fresh.ver, 2, '2분이 지나기 전에는 묻지 않는다'); min(3.5); await AI.capsLoad(); assert.strictEqual(fresh.ver, 3, '2분이 지나면 다시 묻는다');
      fresh({ ver: bad, on: () => js({}) }); assert.deepStrictEqual([(await AI.capsLoad()).now, AI.caps().at, AI.caps().claude.v], [false, 0, 0], '아는 답이 없으면 아직 모르는 것이다');
    }
    // 옛 서버(404)의 답은 답이다: 서버를 되돌렸으면 새 길을 쓰지 않는다
    min(0); let old = false; fresh({ ver: () => (old ? js({ error: 'not found' }, 404) : js(ONE)), on: () => js({}) }); await AI.capsLoad(); old = true;
    assert.strictEqual((await AI.capsLoad(true)).now, true); assert.deepStrictEqual([AI.caps().claude.v, AI.caps().at > 0], [0, true]);
    // 설정 화면에 들어오며 보낸 물음이 매달려 있는 사이 "연결 확인"이 새 답을 받았다 → 매달린 물음이 늦게 어떻게 끝나든(실패, 서버 오류, 옛 서버의 답, 바꾸기 전의 목록) 새 답이 남는다
    for (const late of [() => { throw new TypeError('timeout'); }, () => js({ error: 'busy' }, 503), () => js({ error: 'not found' }, 404), () => js(VER_S)]) {
      min(0); let n = 0, go = null;
      fresh({ ver: () => (++n === 1 ? new Promise((res) => { go = res; }).then(late) : js(ONE)), on: () => js({}) });
      const slow = AI.capsLoad(), c = await AI.capsLoad(true); assert.deepStrictEqual([c.now, use()], [true, [2, 1, 'claude-sonnet-5-6']]);
      go(); assert.strictEqual((await slow).now, true, '그 사이 들은 답이 있으니 들은 것이다'); assert.deepStrictEqual(use(), [2, 1, 'claude-sonnet-5-6'], '새 답이 남는다'); assert.ok(AI.caps().at > 0);
      min(9); await AI.capsLoad(); assert.strictEqual(fresh.ver, 2, '그 답을 10분 동안 쓴다(늦게 끝난 물음의 2분으로 줄지 않는다)');
    }
    // 나중에 물은 것이 실패했으면 먼저 물은 것의 늦은 답을 쓴다. 둘 다 실패하면 전에 알던 답을 쓴다
    for (const both of [false, true]) {
      min(0); let n = 0, go = null;
      fresh({ ver: () => (++n === 1 ? js(ONE) : n === 2 ? new Promise((res) => { go = res; }).then(() => { if (both) throw new TypeError('timeout'); return js(VER_S); }) : Promise.reject(new TypeError('x'))), on: () => js({}) });
      await AI.capsLoad(); min(11); const slow = AI.capsLoad(); assert.strictEqual((await AI.capsLoad(true)).now, false); assert.deepStrictEqual(use(), [2, 1, 'claude-sonnet-5-6']);
      go(); assert.strictEqual((await slow).now, !both); assert.strictEqual(AI.caps().claude.models.length, both ? 1 : VER_S.claude.models.length);
    }
  } finally { Date.now = real; }
});
test('모델 고르기', async () => {
  fresh({ on: () => js({}) }); assert.strictEqual(AI.modelKey(), 'opus');
  AI.setModelKey('sonnet'); assert.strictEqual(AI.modelKey(), 'sonnet'); AI.setModelKey('없는것'); assert.strictEqual(AI.modelKey(), 'sonnet');
  fresh({ cfg: { PT_ANTHROPIC_MODEL: 'claude-sonnet-5-6' }, on: () => js({}) }); assert.strictEqual(AI.modelKey(), 'sonnet');
  assert.deepStrictEqual(AI.MODELS.map((m) => m.id), ['claude-opus-5-6', 'claude-sonnet-5-6']);
});
test('모델별 생각 깊이: Sonnet 은 medium 까지만(정리 high → medium), Opus 는 그대로', async () => {
  const sent = () => calls.map((c) => [c.body.model.replace('claude-', ''), c.body.max_tokens, c.body.output_config.effort]);
  fresh({ on: () => msg(RAW, { model: 'claude-sonnet-5-6' }) }); AI.setModelKey('sonnet');
  await AI.organize(INPUT); assert.deepStrictEqual(sent(), [['sonnet-5-6', 16000, 'medium']]);
  fresh({ on: () => msg(RAW) }); await AI.organize(INPUT); assert.deepStrictEqual(sent(), [['opus-5-6', 16000, 'high']]);
  // 길이 한도에 걸리면 거기서 한 단계 더 낮춘다
  fresh({ on: (c, n) => (n === 1 ? msg('{"exer', { stop_reason: 'max_tokens' }) : msg(RAW)) }); AI.setModelKey('sonnet');
  await AI.organize(INPUT); assert.deepStrictEqual(sent().map((x) => x[2]), ['medium', 'low']);
  // Opus 가 400 이라 Sonnet 으로 넘어갈 때도 Sonnet 의 한도를 따른다
  fresh({ on: (c) => (/sonnet/.test(c.body.model) ? msg(RAW, { model: 'claude-sonnet-5-6' }) : js({ error: 'x' }, 400)) });
  await AI.organize(INPUT); assert.deepStrictEqual(sent().map((x) => [x[0], x[2]]), [['opus-5-6', 'high'], ['opus-5-6', 'high'], ['sonnet-5-6', 'medium']]);
  // 계획(medium)은 한도 그대로, 연결 확인은 수업 정리와 같은 깊이로 묻는다
  fresh({ on: () => msg(PLAN, { model: 'claude-sonnet-5-6' }) }); AI.setModelKey('sonnet'); await AI.plan(PLAN_IN); assert.deepStrictEqual(sent(), [['sonnet-5-6', 8000, 'medium']]);
  fresh({ on: () => msg('확인', { model: 'claude-sonnet-5-6' }) }); AI.setModelKey('sonnet');
  assert.deepStrictEqual(await AI.checkAi2(), { ok: true, msg: '준비됨 · Sonnet 5.6' }); assert.deepStrictEqual(sent(), [['sonnet-5-6', 64, 'medium']]);
});
test('서버가 허용한 모델 안에서만 쓴다(PT_AI_MODELS): 고른 모델이 없으면 있는 모델로, 목록을 모르면 고른 그대로', async () => {
  const ver = (models) => ({ stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models } }), SON = 'claude-sonnet-5-6', OPU = 'claude-opus-5-6';
  const state = () => [AI.modelKey(), AI.modelUse().id, AI.modelOk('opus'), AI.modelOk('sonnet')];
  // 서버가 Sonnet 만 허용: Opus 를 골라 둔 기기도 처음부터 Sonnet 으로 보낸다(Opus 로 먼저 부딪히지 않는다). 고른 값은 지우지 않는다.
  fresh({ ver: ver([SON, 'claude-haiku-5-5']), on: () => msg(RAW, { model: SON }) }); AI.setModelKey('opus');
  assert.deepStrictEqual(state(), ['opus', OPU, true, true]);   // 아직 서버에 묻기 전
  const r = await AI.organize(INPUT);
  assert.deepStrictEqual(where(), ['store:sonnet-5-6']); assert.strictEqual(calls[0].body.output_config.effort, 'medium'); assert.strictEqual(r.model, SON);
  assert.deepStrictEqual(state(), ['opus', SON, false, true]); assert.deepStrictEqual(AI.modelUse(), { k: 'sonnet', id: SON });
  // 서버가 Opus 만 허용: Sonnet 을 골랐어도 Opus 로
  fresh({ ver: ver([OPU]), on: () => msg(RAW) }); AI.setModelKey('sonnet');
  await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6']); assert.strictEqual(calls[0].body.output_config.effort, 'high'); assert.deepStrictEqual(state(), ['sonnet', OPU, true, false]);
  // 둘 다 허용: 고른 대로
  fresh({ on: () => msg(RAW, { model: SON }) }); AI.setModelKey('sonnet'); await AI.capsLoad(); assert.deepStrictEqual(state(), ['sonnet', SON, true, true]);
  // 앱이 쓰는 모델이 목록에 하나도 없거나, 옛 서버라 목록이 없으면 고른 그대로 보내고(안 되면 다음 길로 넘어간다) 둘 다 고를 수 있다
  fresh({ ver: ver(['claude-opus-5-5']), on: () => msg(RAW) }); await AI.capsLoad(); assert.deepStrictEqual(state(), ['opus', OPU, true, true]);
  fresh({ ver: ver(['claude-opus-5-5']), on: () => msg(RAW, { model: SON }) }); AI.setModelKey('sonnet'); await AI.capsLoad(); assert.deepStrictEqual(state(), ['sonnet', SON, true, true]);
  fresh({ ver: null, on: () => msg(RAW) }); AI.setModelKey('sonnet'); await AI.capsLoad(); assert.deepStrictEqual(state(), ['sonnet', SON, true, true]);
  assert.strictEqual(AI.modelOk('없는것'), false);
});

// ================= 수업 정리 =================
test('organize: 저장 서버 v2 — 요청 모양, 근거 관문, 모델 표시', async () => {
  fresh({ on: () => msg(RAW) });
  const r = await AI.organize(INPUT), b = calls[0].body;
  assert.deepStrictEqual(where(), ['store:opus-5-6']); assert.strictEqual(calls[0].u, ST + '/claude');
  assert.deepStrictEqual(Object.keys(b).sort(), ['max_tokens', 'messages', 'model', 'output_config', 'system']);
  assert.strictEqual(b.max_tokens, 16000); assert.strictEqual(b.output_config.effort, 'high'); assert.deepStrictEqual(b.output_config.format, { type: 'json_schema', schema: L.aiSchema() });
  assert.deepStrictEqual(b.messages, [{ role: 'user', content: JSON.stringify(INPUT) }]);
  assert.ok(b.system.indexOf('당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다.\n') === 0); assert.ok(/\n24\. 채워야 하는 최소 개수는 없습니다\./.test(b.system));
  assert.strictEqual(calls[0].h['X-PT-Token'], 'pt-test-token'); assert.strictEqual(calls[0].h['X-API-Key'], 'test-key');
  assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.need, e.sets[0].done]), [['스쿼트', true, false]]);
  assert.deepStrictEqual(r.suspects.map((x) => x.name), ['레그 프레스']);   // 원문에 없는 근거
  assert.deepStrictEqual([r.model, r.mode, AI.lastModel, AI.lastMode], ['claude-opus-5-6', 'v2', 'claude-opus-5-6', 'v2']);
  assert.strictEqual(AI.usage().ai, 1);
});
test('organize: 횟수와 세트 수는 시작하면서 말한 것이 기준이고, 세는 소리로 바꾸지 않는다고 시킨다', async () => {
  fresh({ on: () => msg(RAW) });
  await AI.organize(INPUT); const s = calls[0].body.system, r = /\n11\. ([^\n]+)\n12\. /.exec(s)[1];
  assert.ok(r.indexOf('횟수와 세트 수는 트레이너가 그 운동을 시작하면서 말한 것이 기준입니다.') > 0);
  assert.ok(r.indexOf('하나, 둘 하고 세는 소리로 이 숫자를 바꾸지 않습니다.') > 0);
  assert.ok(r.indexOf('트레이너가 말로 바꿨을 때만 그 말대로 바꿉니다') > 0); assert.ok(r.indexOf('"하나만 더", "두 개 더"는 바꾼 말이 아닙니다.') > 0);
  // 세는 소리는 말하지 않은 숫자를 채울 때만 쓴다(예전에는 "횟수를 세는 소리가 있으면 마지막으로 센 수가 횟수"여서 15개가 14개로 바뀌었다)
  assert.ok(r.indexOf('시작하면서 말하지 않은 숫자만 세는 소리로 적습니다.') > r.indexOf('트레이너가 말로 바꿨을 때만')); assert.ok(s.indexOf('횟수를 세는 소리가 있으면') < 0);
  assert.ok(/\n9\. [^\n]*그 숫자까지 한 토막에 담습니다\./.test(s)); assert.ok(/\n10\. [^\n]*part 에는 그 운동을 주로 하는 부위를 적습니다\./.test(s));
});
test('organize: 잡담과 남의 이야기는 어느 칸에도 적지 않고, 잘못 들린 이름은 앞뒤 말이 분명할 때만 바로잡고, 이어서 한 운동을 다음 수업으로 보지 않는다고 시킨다', async () => {
  fresh({ on: () => msg(RAW) });
  await AI.organize(INPUT); const s = calls[0].body.system, rule = (n) => new RegExp('\\n' + n + '\\. ([^\\n]+)').exec(s)[1], has = (n, ...t) => t.forEach((x) => assert.ok(rule(n).indexOf(x) >= 0, n + ': ' + x));
  has(4, '운동과 상관없는 잡담', '트레이너 자신이나 다른 사람의 이야기', '어느 칸에도 적지 않습니다.');
  has(17, '회원이 자기 몸을 두고 말한', '분명하지 않으면 비워 둡니다'); has(15, '병, 약, 주사, 치료에 대한 의견'); has(21, '한두 문장으로'); has(22, '한 문장으로 묶고', '여섯 개까지만', '잡담에 대한 것은 적지 않습니다.');
  has(2, '분명히 가리킬 때만 바로잡아 읽습니다.'); has(10, 'said_as 는 원문 그대로', '원문에서 알 수 없는 기구나 손잡이를 지어 붙이지 않습니다.');
  has(8, '바로 이어서 하겠다는 뜻일 때가 많습니다.', '오늘 한 운동("done")입니다.', '"mentioned" 입니다. 오늘 한 운동이 아닙니다.'); has(9, '이름이 가장 온전하게 들리는 토막을 고릅니다.');
  has(11, '원문 표현과 함께 uncertain 에 적습니다.', '앞 무게를 알 때만 더해서 적습니다.', '합쳐서 한 세트이고');
});
test('organize: 뺀 이름마다 무엇을 뺀 것인지 넘기면, 짐작을 뺀 말만 막고 제 이름으로 부른 대목은 돌려준다. AI에게도 그렇게 시킨다', async () => {
  const LV = '레버 파인드 스쿼트 열다섯 개 갈게요', MB = '메디신볼 와이드 스쿼트 열두 개 할게요', N = '메디신볼 와이드 스쿼트', one = (said, quote, seg, r) => ex({ name: N, said_as: said, quote, seg, sets: [{ w: null, r }], fix: '' });
  const inp = Object.assign({}, INPUT, { health_consent: true, segments: [{ i: 1, min: 0, t: LV + '. 공은 가슴 앞에 두세요. 하나 둘 셋.' }, { i: 2, min: 3, t: MB + '. 하나 둘 셋.' }], rejected: [N + '(“레버 파인드 스쿼트”라고 들린 대목만)'], recap: '말로 정리', memos: ['메모'] });
  const no = { 메디신볼와이드스쿼트: { said: '레버 파인드 스쿼트' } }, c = AI.gateCtx(inp, 77, no);
  assert.deepStrictEqual([c.segs, c.recap, c.memos, c.manual, c.record, c.rejected, c.soft, c.healthOk, c.at], [inp.segments, '말로 정리', ['메모'], ['플랭크'], inp.manual_entries, ['메디신볼와이드스쿼트'], no, true, 77]);
  assert.deepStrictEqual([AI.gateCtx(INPUT).rejected, AI.gateCtx(INPUT).soft, AI.gateCtx(INPUT).healthOk, AI.gateCtx(INPUT).at], [['랫풀다운'], {}, false, 0], '넘기지 않으면 보낸 목록 그대로');
  const run = async (w) => { fresh({ on: () => msg(Object.assign({}, RAW, { exercises: [one('레버 파인드 스쿼트', LV, 1, 15), one(N, MB, 2, 12)] })) }); const r = await AI.organize(inp, 77, w); return r.exercises.map((x) => x.name + ' ' + x.sets.map((y) => y.r).join()); };
  assert.deepStrictEqual([await run(no), await run({ 메디신볼와이드스쿼트: 1 })], [[N + ' 12'], []]);
  const s = calls[0].body.system; assert.ok(/\n13\. rejected 에 있는 운동은 exercises 에 넣지 않습니다\. 이름 뒤 괄호에 "대목만"이라고 적혀 있으면 [^\n]*그 이름을 분명히 부르고 한 다른 대목이 있으면 넣습니다\./.test(s)); assert.ok(JSON.stringify(calls[0].body.messages).indexOf('라고 들린 대목만)') > 0);
});
test('organize: 옛 저장 서버면 AI 전용 서버로(허용된 두 머리말만, stream 없음)', async () => {
  fresh({ ver: null, on: () => msg(RAW) });
  const r = await AI.organize(INPUT);
  assert.deepStrictEqual(where(), ['pass:opus-5-6']); assert.deepStrictEqual(Object.keys(calls[0].h).sort(), ['Content-Type', 'X-API-Key']);
  assert.deepStrictEqual(Object.keys(calls[0].body).sort(), ['max_tokens', 'messages', 'model', 'output_config', 'system']); assert.strictEqual(r.mode, 'v2');
});
test('organize: 400 → 전용 서버 → Sonnet. 그래도 안 되면 예전 모델로 내려가지 않고 까닭을 말한다(하루 횟수는 1회)', async () => {
  fresh({ on: () => js({ error: 'model not allowed' }, 400) });
  const e = await thrown(AI.organize(INPUT));
  assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6', 'store:sonnet-5-6', 'pass:sonnet-5-6']);
  assert.deepStrictEqual([e.message, e.net, e.busy], ['저장 서버가 이 모델을 받지 않습니다(400). 서버 설정 PT_AI_MODELS 에 없는 모델이거나 앱 로그인이 풀린 것입니다', undefined, undefined]);
  assert.deepStrictEqual([AI.usage().ai, AI.lastError, AI.lastModel], [1, e.message, '']);
});
test('organize(옛 서버): 새 AI 길이 없는 저장 서버면 AI 전용 서버의 새 모델 → 예전 모델. 예전 모델의 답도 같은 검사를 거친다', async () => {
  fresh({ ver: null, on: (c) => (/haiku/.test(c.body.model) ? hai(JSON.stringify(RAW).slice(1)) : js({ error: 'model not allowed' }, 400)) });
  const r = await AI.organize(INPUT);
  assert.deepStrictEqual(where(), ['pass:opus-5-6', 'pass:sonnet-5-6', 'pass:haiku-4-5']);
  const b = calls[2].body;
  assert.strictEqual(b.max_tokens, 8000); assert.strictEqual(b.temperature, 0.2); assert.deepStrictEqual(b.messages[1], { role: 'assistant', content: '{' }); assert.strictEqual(b.output_config, undefined);
  assert.ok(b.system.indexOf('"transcript_quality":""') > 0); assert.ok(b.system.indexOf('출력은 아래 JSON 형식 하나만.') > 0);
  assert.deepStrictEqual([r.mode, r.model, AI.usage().ai, r.exercises.length, r.suspects.length], ['legacy', 'claude-haiku-4-5', 1, 1, 1]);
});
test('organize: 400 뒤 Sonnet 이 되면 거기서 끝', async () => {
  fresh({ on: (c) => (/sonnet/.test(c.body.model) ? msg(RAW, { model: 'claude-sonnet-5-6' }) : js({ error: 'x' }, 400)) });
  assert.strictEqual((await AI.organize(INPUT)).model, 'claude-sonnet-5-6'); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6', 'store:sonnet-5-6']);
  fresh({ on: () => js({ error: 'x' }, 400) }); AI.setModelKey('sonnet');
  await thrown(AI.organize(INPUT)); assert.deepStrictEqual(where(), ['store:sonnet-5-6', 'pass:sonnet-5-6']);   // Sonnet 을 골랐으면 같은 것을 두 번 묻지 않는다
});
test('organize: 저장 서버가 답하지 못하면 같은 모델로 AI 전용 서버에 묻는다', async () => {
  for (const bad of [() => js({}, 500), () => js({}, 429), () => js({}, 403), () => { throw new TypeError('x'); }, () => msg('형식 아님'), () => msg(''), () => msg({}), () => msg('', { stop_reason: 'refusal' })]) {
    fresh({ on: (c) => (c.u.indexOf(ST) === 0 ? bad() : msg(RAW)) });
    await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6']);
  }
});
test('organize: schema_enforcement_failed 는 같은 서버로 한 번만 더', async () => {
  fresh({ on: (c, n) => (n === 1 ? msg('{"exer', { stop_reason: 'schema_enforcement_failed' }) : msg(RAW)) });
  await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:opus-5-6']); assert.strictEqual(AI.usage().ai, 1);
  fresh({ on: (c) => (c.u.indexOf(ST) === 0 ? msg('', { stop_reason: 'schema_enforcement_failed' }) : msg(RAW)) });
  await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:opus-5-6', 'pass:opus-5-6']);
});
test('organize: max_tokens 는 effort medium 으로 한 번 더', async () => {
  fresh({ on: (c, n) => (n === 1 ? msg('{"exer', { stop_reason: 'max_tokens' }) : msg(RAW)) });
  await AI.organize(INPUT); assert.deepStrictEqual(calls.map((c) => c.body.output_config.effort), ['high', 'medium']);
});
test('organize: 글 칸이 여럿이면 마지막 것을 쓴다', async () => {
  fresh({ on: () => js({ model: 'claude-opus-4-8', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"exercises":[' }, { type: 'fallback' }, { type: 'text', text: JSON.stringify(RAW) }] }) });
  const r = await AI.organize(INPUT); assert.strictEqual(r.exercises.length, 1); assert.strictEqual(AI.lastModel, 'claude-opus-4-8');
});
test('organize: 연결이 끊기면 err.net 으로 끝난다. 예전 모델에도 Sonnet 에도 묻지 않고, 다시 하면 저장 서버의 고른 모델부터 묻는다', async () => {
  const CUT = 'AI 서버와 연결이 끊겼습니다', what = (e) => [e.net, e.busy, e.message];
  const good = start() + textBlock(0, JSON.stringify(RAW)) + fin('end_turn');
  // 머리말도 못 받음 · 답이 오다가 끊김(끊긴 소리가 나거나, 끝맺는 알림 없이 닫힘). 브라우저의 영어 글은 옮기지 않는다
  for (const bad of [() => { throw new TypeError('Load failed'); }, () => sse(good.slice(0, 900), 200, { err: true }), () => sse(good.slice(0, 900), 200)]) {
    fresh({ ver: VER_2S, on: () => bad() });
    const e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual(what(e), [true, undefined, CUT]); assert.deepStrictEqual([where(), AI.usage().ai, AI.lastModel, AI.lastError], [['store:opus-5-6', 'pass:opus-5-6'], 1, '', CUT]);
    // 곧바로 다시: 조금 전에 끊긴 저장 서버를 건너뛰지 않는다
    G.fetch = async (u, i) => { calls.push({ u: String(u), body: JSON.parse(i.body) }); return /pt-usage/.test(u) ? js({}) : sse(good, 500); }; calls = [];
    const r = await AI.organize(INPUT); assert.deepStrictEqual([r.mode, r.model, r.exercises.length, where()[0]], ['v2', 'claude-opus-5-6', 1, 'store:opus-5-6']);
  }
  // 저장 서버만 끊겼고 AI 전용 서버가 살아 있으면 그 자리에서 이어 한다. 거기서 안 된 것(붐빔·거절)은 까닭으로 삼지 않는다: 저장 서버에 다시 물으면 될 일이다
  const cut = (pass) => (c) => { if (c.u.indexOf(ST) === 0) throw new TypeError('x'); return pass(); };
  fresh({ on: cut(() => msg(RAW)) }); assert.strictEqual((await AI.organize(INPUT)).mode, 'v2');
  for (const pass of [() => js({}, 529), () => js({}, 400), () => msg('', { stop_reason: 'refusal' }), () => new Response('Hello World!')]) { fresh({ on: cut(pass) }); assert.deepStrictEqual(what(await thrown(AI.organize(INPUT))), [true, undefined, CUT]); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6']); }
  // 어떤 서버인지 한 번도 듣지 못했다(인터넷이 안 됨): 옛 서버로 여겨 예전 모델에 묻지 않는다. 보내지 않았으니 하루 횟수에도 세지 않는다
  for (const ver of [() => { throw new TypeError('x'); }, () => js({ error: 'busy' }, 503), () => new Response('<html>로그인</html>', { status: 200 })]) {
    fresh({ ver, on: () => hai(JSON.stringify(RAW).slice(1)) }); assert.deepStrictEqual(what(await thrown(AI.organize(INPUT))), [true, undefined, '저장 서버에 연결하지 못했습니다']); assert.deepStrictEqual([calls.length, AI.usage().ai], [0, 0]);
    assert.strictEqual((await thrown(AI.plan(PLAN_IN))).net, true); assert.strictEqual(calls.length, 0);
  }
  fresh({ cfg: { R2_WORKER_URL: '', AI_WORKER_URL: '' }, on: () => js({}) }); assert.ok(/설정이 없습니다/.test((await thrown(AI.organize(INPUT))).message));
});
test('organize: 401 이면 로그인 토큰을 붙여 저장 서버에 한 번 더(횟수는 그대로 1회)', async () => {
  fresh({ on: (c) => (c.h['X-Staff-Token'] ? msg(RAW) : js({}, 401)) }); G.localStorage.setItem('golf_pt_tok', JSON.stringify({ t: 'staff-test' }));
  await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:opus-5-6']); assert.strictEqual(AI.usage().ai, 1);
});
test('organize: 큰 입력은 가운데 구간부터 통째로 뺀다(받은 입력은 그대로)', async () => {
  const segs = []; for (let i = 1; i <= 60; i++) segs.push({ i, min: i, t: '구간' + i + ' ' + '가나다라마'.repeat(1000) });
  const big = Object.assign({}, INPUT, { segments: segs });
  // 새 모델(저장 서버 · AI 전용 서버 · Sonnet)은 520KB 까지, 옛 서버의 예전 모델은 200KB 까지
  const lim = [520 * 1024, 520 * 1024, 520 * 1024, 200 * 1024];
  fresh({ on: (c) => (/sonnet/.test(c.body.model) ? msg(RAW) : js({}, 500)) }); await AI.organize(big); const v2 = calls;
  fresh({ ver: null, cfg: { AI_WORKER_URL: '' }, on: () => hai(JSON.stringify(RAW).slice(1)) }); await AI.organize(big);
  assert.deepStrictEqual([v2.length, calls.length], [3, 1]);
  v2.concat(calls).forEach((c, n) => {
    const u = c.body.messages[0].content, o = JSON.parse(u), size = Buffer.byteLength(u), ids = o.segments.map((x) => x.i);
    assert.ok(size <= lim[n] && size > lim[n] - 16000, 'size ' + size); assert.strictEqual(o.truncated, true);
    assert.strictEqual(ids[0], 1); assert.strictEqual(ids[ids.length - 1], 60); assert.ok(o.segments.every((x) => x.t === segs[x.i - 1].t));
  });
  assert.strictEqual(segs.length, 60); assert.strictEqual(big.truncated, undefined);
});
test('organize(옛 모델): 잘린 답 — 살릴 수 있으면 살리고, 아니면 줄여 달라고 한 번 더', async () => {
  const only = { cfg: { AI_WORKER_URL: '' }, ver: null }, full = JSON.stringify(RAW);
  fresh(Object.assign({}, only, { on: () => hai(full.slice(1, full.indexOf('레그프레스')), 'max_tokens') }));
  let r = await AI.organize(INPUT); assert.strictEqual(calls.length, 1); assert.deepStrictEqual(r.exercises.map((e) => e.name), ['스쿼트']);
  fresh(Object.assign({}, only, { on: (c, n) => (n === 1 ? hai('"transcript_quality":"go', 'max_tokens') : hai(full.slice(1))) }));
  r = await AI.organize(INPUT); assert.strictEqual(calls.length, 2); assert.strictEqual(r.exercises.length, 1);
  assert.ok(!/출력이 길어 잘렸습니다/.test(calls[0].body.system)); assert.ok(/출력이 길어 잘렸습니다\. exercises 는 최대 8개/.test(calls[1].body.system)); assert.strictEqual(AI.usage().ai, 1);
  fresh(Object.assign({}, only, { on: () => hai('') })); assert.ok(/형식이 깨져/.test((await thrown(AI.organize(INPUT))).message)); assert.strictEqual(calls.length, 2);
});

// ================= 흘려 보내는 응답 =================
test('_sse: 토막 경계가 어디든 같은 결과, 생각 칸·모르는 알림은 무시', async () => {
  const s = start() + PING + think(0) + ev({ type: 'something_new', index: 0, delta: { type: 'text_delta', text: '무시' } }) + textBlock(1, '{"가":"나다라"}') + fin('end_turn');
  for (const n of [1, 2, 7, s.length]) {
    const parts = []; for (let i = 0; i < s.length; i += n) parts.push(s.slice(i, i + n));
    const r = AI._sse(parts); assert.deepStrictEqual([r.text, r.stop_reason, r.model, r.done, r.error], ['{"가":"나다라"}', 'end_turn', 'claude-opus-5-6', true, '']);
  }
  assert.strictEqual(AI._sse(s.replace(/\n/g, '\r\n')).text, '{"가":"나다라"}');
  const cut = AI._sse(start() + textBlock(0, '미완성')); assert.deepStrictEqual([cut.stop_reason, cut.done], ['', false]);
  const ref = AI._sse(start() + fin('refusal', { stop_details: { type: 'refusal', category: null } })); assert.deepStrictEqual([ref.stop_reason, ref.stop_details.type], ['refusal', 'refusal']);
  assert.strictEqual(AI._sse([start(), ev({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })]).error, 'Overloaded');
});
test('organize(흘려 받기): 요청에 stream, 바이트가 한글 가운데서 잘려도 읽는다', async () => {
  const body = start() + think(0) + textBlock(1, JSON.stringify(RAW)) + fin('end_turn');
  for (const size of [1, 5, 1000]) {
    fresh({ ver: VER_S, on: () => sse(body, size) });
    const r = await AI.organize(INPUT); assert.deepStrictEqual([r.exercises.length, r.mode, calls.length], [1, 'v2', 1]);
    assert.strictEqual(calls[0].body.stream, true); assert.strictEqual(calls[0].body.max_tokens, 32000);
  }
  // 마지막 알림 뒤에 연결이 닫히지 않아도 기다리지 않는다
  fresh({ ver: VER_S, on: () => sse(body, 4000, { hang: true }) }); assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1);
  // content-type 이 JSON 이어도 본문이 SSE 면 읽는다 · stream 을 청했는데 JSON 이 와도 읽는다 · body 가 없는 브라우저
  fresh({ ver: VER_S, on: () => sse(body, 100, { ct: 'application/json' }) }); assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1);
  fresh({ ver: VER_S, on: () => msg(RAW) }); assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1);
  fresh({ ver: VER_S, on: () => ({ status: 200, ok: true, headers: { get: () => 'text/event-stream' }, body: null, text: async () => body }) }); assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1);
});
test('organize(흘려 받기): 앞 모델이 거절하고 넘어간 답은 뒤의 글만', async () => {
  const s = start() + textBlock(0, '{"exercises":[{"name":"지어낸') + block(1, { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' } }, []) + textBlock(2, JSON.stringify(RAW)) + fin('end_turn');
  fresh({ ver: VER_S, on: () => sse(s, 333) });
  const r = await AI.organize(INPUT); assert.deepStrictEqual([r.exercises.length, r.model, calls.length], [1, 'claude-opus-4-8', 1]);
});
test('organize(흘려 받기): 넘어간 모델이 앞의 글에 이어 쓴 답은 이어서 읽는다', async () => {
  const full = JSON.stringify(RAW), n = 40;
  const s = start() + textBlock(0, full.slice(0, n)) + block(1, { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' } }, []) + textBlock(2, full.slice(n)) + fin('end_turn');
  fresh({ ver: VER_S, on: () => sse(s, 100) });
  const r = await AI.organize(INPUT); assert.deepStrictEqual([r.exercises.length, r.model, calls.length], [1, 'claude-opus-4-8', 1]);
  const j = AI._sse(s); assert.deepStrictEqual([j.text, j.all], [full.slice(n), full]);
});
test('흘려 받은 답의 토큰 수를 서버에 알린다 — 결과·한도에는 영향 없음', async () => {
  const st = (u) => ev({ type: 'message_start', message: { model: 'claude-opus-5-6', content: [], usage: u } });
  const U = { input_tokens: 9000, cache_creation_input_tokens: 5, cache_read_input_tokens: 7, output_tokens: 1, service_tier: 'standard' };
  const good = st(U) + textBlock(0, JSON.stringify(RAW)) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 4200 } }) + ev({ type: 'message_stop' });
  fresh({ ver: VER_S, on: () => sse(good, 700) });
  await AI.organize(INPUT);
  assert.strictEqual(uses.length, 1); assert.deepStrictEqual([uses[0].u, uses[0].method, uses[0].h['X-PT-Token'], uses[0].h['X-API-Key']], [ST + '/pt-usage', 'POST', 'pt-test-token', 'test-key']);
  assert.deepStrictEqual(uses[0].body, { app: 'pt', model: 'claude-opus-5-6', usage: { input_tokens: 9000, output_tokens: 4200, cache_read_input_tokens: 7, cache_creation_input_tokens: 5 } });
  assert.strictEqual(AI.usage().ai, 1);
  // 서버가 거절하거나(옛 서버 405) 답이 없거나 통신이 안 돼도 정리는 그대로
  for (const use of [() => js({ error: 'use GET' }, 405), () => { throw new TypeError('x'); }, () => new Promise(() => { })]) { fresh({ ver: VER_S, use, on: () => sse(good, 700) }); assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1); assert.strictEqual(uses.length, 1); }
  // 거절당한 답, 길어서 잘린 답도 토큰은 썼다 · 계획은 pt-plan
  fresh({ ver: VER_S, on: (c, n) => (c.u.indexOf(PASS) === 0 ? msg(RAW) : n === 1 ? sse(st(U) + textBlock(0, '{"ex') + fin('max_tokens'), 90) : sse(st(U) + fin('refusal'), 90)) }); await AI.organize(INPUT); assert.deepStrictEqual(uses.map((x) => x.body.usage.output_tokens), [5, 5]);
  fresh({ ver: VER_S, on: () => sse(st(U) + textBlock(0, JSON.stringify(PLAN)) + fin('end_turn'), 90) }); await AI.plan(PLAN_IN); assert.strictEqual(uses[0].body.app, 'pt-plan');
  // 알리지 않는 때: 흘려 받지 않은 답(서버가 이미 셈), 로그인 토큰 없음, 토큰 수를 모름, 도중에 끊긴 답
  fresh({ ver: VER_S, on: () => msg(RAW) }); await AI.organize(INPUT); assert.strictEqual(uses.length, 0);
  fresh({ ver: VER_S, token: '', on: () => sse(good, 700) }); await AI.organize(INPUT); assert.strictEqual(uses.length, 0);
  fresh({ ver: VER_S, on: () => sse(good.replace(/"usage"/g, '"u"'), 700) }); await AI.organize(INPUT); assert.strictEqual(uses.length, 0);
  fresh({ ver: VER_S, on: (c) => (c.u.indexOf(PASS) === 0 ? msg(RAW) : sse(good.slice(0, 600), 90, { err: true })) }); await AI.organize(INPUT); assert.strictEqual(uses.length, 0);
});
test('organize(흘려 받기): 오류 알림·끊긴 응답은 답으로 쓰지 않고 다음 서버로(거기는 stream 없음)', async () => {
  const full = start() + textBlock(0, JSON.stringify(RAW));
  for (const r1 of [() => sse(start() + ev({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }), 50), () => sse(full, 500), () => sse(full, 500, { err: true }), () => sse(start() + fin('refusal'), 50)]) {
    fresh({ ver: VER_S, on: (c) => (c.u.indexOf(ST) === 0 ? r1() : msg(RAW)) });
    await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6']); assert.strictEqual(calls[1].body.stream, undefined); assert.strictEqual(calls[1].body.max_tokens, 16000);
  }
  // 두 번 다 길이 한도에 걸리면 한도가 더 작은 AI 전용 서버에 같은 모델로 또 묻지 않고, 저장 서버의 Sonnet 에 묻는다
  fresh({ ver: VER_2S, on: (c) => (/sonnet/.test(c.body.model) ? sse(start('claude-sonnet-5-6') + full.slice(start().length) + fin('end_turn'), 500) : sse(start() + textBlock(0, '{"ex') + fin('max_tokens'), 50)) });
  const lr = await AI.organize(INPUT); assert.deepStrictEqual([where(), lr.mode, lr.model, lr.exercises.length], [['store:opus-5-6', 'store:opus-5-6', 'store:sonnet-5-6'], 'v2', 'claude-sonnet-5-6', 1]);
  // 흘려 받기에서도 max_tokens·형식 실패는 같은 서버로 한 번 더
  fresh({ ver: VER_S, on: (c, n) => (n === 1 ? sse(start() + textBlock(0, '{"ex') + fin('max_tokens'), 50) : sse(full + fin('end_turn'), 500)) });
  await AI.organize(INPUT); assert.deepStrictEqual(calls.map((c) => c.body.output_config.effort), ['high', 'medium']);
});
test('시간 초과: 75초 무응답 · 전체 420초 · 흘려 받지 않을 때 240초 · 정리 전체 10분 · 받아쓰기 75초', async () => {
  const st = G.setTimeout, cl = G.clearTimeout, dn = Date.now, T = Date.now(); let now = 0, q = [], id = 1;
  const real = () => new Promise((r) => setImmediate(r));
  G.setTimeout = (f, ms) => { q.push({ id: ++id, at: now + (ms || 0), f }); return id; }; G.clearTimeout = (i) => { q = q.filter((x) => x.id !== i); };
  const settle = async () => { for (let i = 0; i < 40; i++) await real(); };
  const adv = async (ms) => { const end = now + ms; for (;;) { await settle(); const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!n) break; now = n.at; q = q.filter((x) => x !== n); n.f(); } now = end; await settle(); };
  const NONE = { cfg: { AI_WORKER_URL: '' } };
  const never = (c) => new Promise(() => { });
  const tick = (every) => () => new Response(new ReadableStream({ pull: (c) => new Promise((r) => G.setTimeout(() => { c.enqueue(Buffer.from(PING)); r(); }, every)) }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const cutOff = (c) => new Promise((_, rej) => c.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));   // 진짜 fetch 처럼, 끊으면 실패한다
  const isH = (c) => /haiku/.test(c.body.model), isS = (c) => /sonnet/.test(c.body.model), done = (m) => start(m) + textBlock(0, JSON.stringify(RAW)) + fin('end_turn');
  const MUTE = 'AI 서버가 답하지 않습니다(응답 시간 초과)', SLOW = 'AI 서버가 시간 안에 답을 끝내지 못했습니다(응답 시간 초과)';
  try {
    // 아무 글자도 오지 않는 것은 끊긴 연결이고(곧 다시), 신호는 오는데 끝나지 않는 것은 붐비는 서버다(조금 더 뒤에 다시). 예전 모델에는 묻지 않는다
    const when = async (ver, on, ms, want) => { fresh(Object.assign({}, NONE, { ver, on })); let e = null; AI.organize(INPUT).catch((x) => { e = x; }); await adv(ms - 1000); const before = [calls.length, calls[0].signal.aborted, e]; await adv(2000); assert.deepStrictEqual([before, calls.length, calls[0].signal.aborted, e.net, e.busy, e.message], [[1, false, null], 1, true].concat(want)); };
    await when(VER_S, never, 75000, [true, undefined, MUTE]);           // 머리말도 오지 않음
    await when(VER_S, tick(1000000), 75000, [true, undefined, MUTE]);   // 머리말만 오고 글자가 없음
    await when(VER_S, tick(30000), 420000, [undefined, true, SLOW]);    // 살아 있다는 신호만 계속 옴
    await when(undefined, never, 240000, [undefined, true, SLOW]);
    // 받아쓰기와, 끝까지 시간 초과면 err.net
    fresh({ on: never }); let e = null; AI.stt(blob(), {}).catch((x) => { e = x; }); await adv(74000); assert.strictEqual(e, null); await adv(2000); assert.strictEqual(e.message, '응답 시간 초과'); assert.strictEqual(calls.length, 1);
    fresh(Object.assign({ ver: null }, NONE, { on: (c) => new Promise((_, rej) => c.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))) }));
    e = null; AI.organize(INPUT).catch((x) => { e = x; }); await adv(151000); assert.strictEqual(e.net, true); assert.ok(/시간 초과/.test(e.message));
    // 모든 서버가 답 없이 매달려도 정리 한 번은 10분을 넘기지 않는다. 420초 동안 끝나지 않은 모델을 다른 서버에 다시 묻지 않고, 남은 시간은 Sonnet 이 쓴다
    Date.now = () => T + now;
    fresh({ ver: VER_2S, on: (c) => (c.u.indexOf(ST) === 0 ? tick(30000)() : cutOff(c)) });
    e = null; AI.organize(INPUT).catch((x) => { e = x; }); await adv(421000); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:sonnet-5-6']);
    await adv(178000); assert.deepStrictEqual([calls.length, calls[1].signal.aborted, e], [2, false, null]); await adv(2000); assert.deepStrictEqual([calls.length, calls[1].signal.aborted, e.net, e.busy, e.message], [2, true, undefined, true, SLOW]);
    // 420초를 넘긴 답: Sonnet 이 이번 정리를 끝낸다. 이어지는 계획은 다시 고른 모델로
    fresh({ ver: VER_2S, on: (c, n) => (n === 1 ? tick(1000)() : isS(c) ? sse(done('claude-sonnet-5-6'), 500) : msg(PLAN)) });
    let got = null; AI.organize(INPUT).then((x) => { got = x; }); await adv(425000); assert.ok(got && got.model === 'claude-sonnet-5-6' && got.exercises.length === 1); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:sonnet-5-6']);
    AI.plan(PLAN_IN); await settle(); assert.strictEqual(where()[2], 'store:opus-5-6');
    // 끝에 오는 답을 천천히 흘려 보내는 서버: n 번째 신호 뒤에 글을 보낸다
    const slow = (n, every, all) => { let k = 0; return new Response(new ReadableStream({ pull: (c) => new Promise((res) => G.setTimeout(() => { if (k++ < n) c.enqueue(Buffer.from(PING)); else { c.enqueue(Buffer.from(all)); c.close(); } res(); }, every)) }), { status: 200, headers: { 'content-type': 'text/event-stream' } }); };
    // 400초 넘게 걸리는 답도 이제 끝까지 받는다
    fresh({ ver: VER_S, on: () => slow(40, 10000, start() + textBlock(0, JSON.stringify(RAW)) + fin('end_turn')) });
    got = null; AI.organize(INPUT).then((x) => { got = x; }); await adv(415000); assert.ok(got && got.mode === 'v2'); assert.strictEqual(calls.length, 1);
    // 두 번째 시도도 Sonnet 몫 2분은 남긴다: 첫 답이 300초 만에 잘리면 다음 시도는 180초까지
    fresh({ ver: VER_2S, on: (c, n) => (n > 1 ? tick(30000)() : slow(9, 30000, start() + textBlock(0, '{"ex') + fin('max_tokens'))) });
    AI.organize(INPUT).catch(() => { }); await adv(301000); assert.deepStrictEqual(calls.map((c) => c.body.output_config && c.body.output_config.effort), ['high', 'medium']); await adv(178000); assert.strictEqual(calls.length, 2); await adv(2000); assert.strictEqual(where()[2], 'store:sonnet-5-6');
    // 옛 서버에서는 그 2분을 예전 모델이 쓴다
    fresh({ ver: null, on: (c) => (isH(c) ? hai(JSON.stringify(RAW).slice(1)) : cutOff(c)) }); got = null; AI.organize(INPUT).then((x) => { got = x; }); await adv(241000); assert.deepStrictEqual([where(), got && got.mode], [['pass:opus-5-6', 'pass:haiku-4-5'], 'legacy']);
  } finally { G.setTimeout = st; G.clearTimeout = cl; Date.now = dn; }
});

// ================= 다음 수업 계획·점검·옛 함수 =================
test('plan: 요청 모양과 정돈(건강 동의 없으면 건강 메모를 비운다)', async () => {
  fresh({ on: () => msg(PLAN) });
  const p = await AI.plan(PLAN_IN), b = calls[0].body;
  assert.ok(b.system.indexOf('당신은 퍼스널 트레이닝 다음 수업 계획을 짜는 보조자입니다.') === 0); assert.deepStrictEqual([b.max_tokens, b.output_config.effort], [8000, 'medium']); assert.deepStrictEqual(b.output_config.format.schema, L.planSchema());
  assert.deepStrictEqual([p.by, p.focus, p.items[0].name, p.items[0].reps, p.items[0].w, p.items[0].note], ['ai', '상체 위주', '스쿼트', 12, 20, '']);
  assert.deepStrictEqual([AI.usage().ai, AI.lastModel], [1, '']);   // lastModel 은 수업 정리만 바꾼다
  // 트레이너가 다음 운동에 붙인 말(detail)을 보내고, 안내문이 그 말을 따르게 한다. "등 운동" 같은 부위는 종목으로 받지 않는다(이 회원이 해 온 이름이면 받는다)
  const SAID = [{ name: '데드리프트', detail: '빈 봉으로 동작부터 합니다.' }, { name: '등 운동', detail: '' }], PART = { focus: '', items: ['데드리프트', '등 운동'].map((name) => Object.assign({}, PLAN.items[0], { name, note: '' })) };
  fresh({ on: () => msg(PART) }); const q = await AI.plan(Object.assign({}, PLAN_IN, { next_said: SAID }));
  assert.deepStrictEqual(JSON.parse(calls[0].body.messages[0].content).next_said, SAID); assert.ok(/detail 은 트레이너가 그 운동에 붙인 말이므로 그대로 따릅니다/.test(calls[0].body.system)); assert.deepStrictEqual(q.items.map((x) => x.name), ['데드리프트']);
  fresh({ on: () => msg(PART) }); assert.deepStrictEqual((await AI.plan(Object.assign({}, PLAN_IN, { known_exercises: ['등 운동'] }))).items.map((x) => x.name), ['데드리프트', '등 운동']);
  fresh({ ver: VER_S, on: () => sse(start() + textBlock(0, JSON.stringify(PLAN)) + fin('end_turn'), 9) }); assert.strictEqual((await AI.plan(PLAN_IN)).items.length, 1); assert.deepStrictEqual([calls[0].body.stream, calls[0].body.max_tokens], [true, 8000]);
  fresh({ ver: null, cfg: { AI_WORKER_URL: '' }, on: () => hai(JSON.stringify(PLAN).slice(1)) }); assert.strictEqual((await AI.plan(PLAN_IN)).items.length, 1); assert.deepStrictEqual(where(), ['store:haiku-4-5']);
});
test('fix(말로 고치기): 값싼 모델에 얕게 묻고, 서버가 그 모델을 받지 않으면 고른 모델로 묻는다. 답이 깨졌거나 옛 서버면 null', async () => {
  const IN = { card: { name: '내외반 운동', heard: '내외반 운동', unit: 'rep', sets: [{ w: null, r: 15 }], quote: '' }, near: '', said: '누워서 하는 거요', candidates: ['수파인 골반 내회전'], known_names: [] };
  const A1 = { name: '수파인 골반 내회전', alts: ['밴드 골반 내회전'], change_sets: false, unit: 'rep', sets: [], not_done: false }, all = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], ver = { stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models: all } };
  fresh({ ver, on: (c) => msg(A1, { model: c.body.model }) }); const r = await AI.fix(IN), b = calls[0].body;
  assert.deepStrictEqual([r, where(), b.output_config.effort, b.max_tokens], [A1, ['store:haiku-5-5'], 'low', 4000]); assert.deepStrictEqual(b.output_config.format.schema, L.fixSchema()); assert.deepStrictEqual(JSON.parse(b.messages[0].content), IN);
  assert.ok(b.system.indexOf('당신은 퍼스널 트레이닝 운동 카드 한 장을') === 0); assert.deepStrictEqual([AI.usage().ai, AI.lastModel], [1, '']);   // lastModel 은 수업 정리만 바꾼다
  fresh({ on: (c) => msg(A1, { model: c.body.model }) }); assert.deepStrictEqual([(await AI.fix(IN)).name, where()], ['수파인 골반 내회전', ['store:opus-5-6']]);   // 목록에 없는 모델은 부르지 않는다
  fresh({ ver, cfg: { AI_WORKER_URL: '' }, on: (c) => (/haiku/.test(c.body.model) ? msg('', { stop_reason: 'refusal' }) : msg(A1, { model: c.body.model })) }); assert.deepStrictEqual([(await AI.fix(IN)).name, where()], ['수파인 골반 내회전', ['store:haiku-5-5', 'store:sonnet-5-6']]);
  fresh({ ver, cfg: { AI_WORKER_URL: '' }, on: () => msg('{"name": "수파') }); assert.strictEqual(await AI.fix(IN), null);
  fresh({ ver, cfg: { AI_WORKER_URL: '' }, on: () => { throw new TypeError('x'); } }); assert.strictEqual(await AI.fix(IN), null);
  fresh({ ver: null, on: () => msg(A1) }); assert.deepStrictEqual([await AI.fix(IN), calls.length], [null, 0]);
});
// ---- 말로 고쳐 말한 숫자(이미 적은 운동): 기록은 바꾸지 않고 diff 로만 알린다 ----
const S3 = (w, r, n) => Array.from({ length: n || 3 }, () => ({ w, r }));
const fixIn = (recap, rec) => Object.assign({}, INPUT, { recap, manual_entries: rec || [{ name: '스쿼트', unit: 'rep', sets: S3(20, 12), note: '' }], rejected: [] });
async function diffOf(recap, exs, rec) {
  fresh({ on: () => msg(Object.assign({}, RAW, { exercises: [].concat(exs).map((o) => ex(Object.assign({ seg: 0, fix: '' }, o))), summary: [] })) });
  const r = await AI.organize(fixIn(recap, rec));
  return { d: r.diff.map((x) => x.name + ' ' + L.setsSummary(x) + (x.bare ? ' 맨몸' : '')), ex: r.exercises.map((e) => e.name), unc: r.uncertain.length };
}
test('말로 고친 숫자: 말한 것만 바꾸고 말하지 않은 것은 기록에서 가져온다', async () => {
  const one = async (recap, quote, sets, rec, o) => (await diffOf(recap, Object.assign({ quote, sets }, o), rec)).d;
  assert.deepStrictEqual(await one('스쿼트는 25킬로였습니다. 깊이가 좋았습니다.', '스쿼트는 25킬로였습니다', S3(25, null, 1)), ['스쿼트 25kg × 12회 × 3세트']);
  assert.deepStrictEqual(await one('스쿼트는 25킬로였습니다.', '스쿼트는 25킬로였습니다', S3(25, 12)), ['스쿼트 25kg × 12회 × 3세트']);   // 모델이 기록의 횟수를 옮겨 적어도 같다
  assert.deepStrictEqual(await one('스쿼트는 네 세트 했습니다', '스쿼트는 네 세트 했습니다', S3(null, null, 4)), ['스쿼트 20kg × 12회 × 4세트']);
  assert.deepStrictEqual(await one('스쿼트 20킬로로 12개씩 세 세트 했습니다', '스쿼트 20킬로로 12개씩 세 세트', S3(20, 12)), []);
  assert.deepStrictEqual(await one('런지는 맨몸으로 했습니다', '런지는 맨몸으로 했습니다', S3(0, null, 1), [{ name: '런지', unit: 'rep', sets: S3(10, 10, 2) }], { name: '런지', said_as: '런지' }), ['런지 10회 × 2세트 맨몸']);
  assert.deepStrictEqual(await one('플랭크는 1분씩 했습니다', '플랭크는 1분씩 했습니다', S3(null, 1, 1), [{ name: '플랭크', unit: 'sec', sets: S3(null, 60) }], { name: '플랭크', said_as: '플랭크', unit: 'min' }), []);
});
test('말로 고친 숫자: 근거가 recap 에 없거나 다른 운동의 숫자면 받지 않고, 다른 운동을 더하는 것은 막지 않는다', async () => {
  assert.deepStrictEqual(await diffOf('런지를 했습니다', { quote: '스쿼트는 25킬로였습니다', sets: S3(25, null, 1) }), { d: [], ex: [], unc: 1 });   // 문장이 없다
  assert.deepStrictEqual(await diffOf('스쿼트는 25킬로였습니다', { quote: '스쿼트는 25킬로였습니다', sets: S3(30, null, 1) }), { d: [], ex: [], unc: 1 });   // 그 숫자를 말하지 않았다
  assert.deepStrictEqual(await diffOf('스쿼트는 좋았고 런지는 30킬로였습니다.', { quote: '스쿼트는 좋았고', sets: S3(30, null, 1) }), { d: [], ex: [], unc: 1 });   // 런지의 숫자다
  assert.deepStrictEqual(await diffOf('오늘 좋았습니다', { seg: 1, quote: '자 스쿼트 시작할게요 하나 둘 셋', sets: S3(30, null, 1) }), { d: [], ex: [], unc: 0 });   // 수업 녹음의 숫자는 기록을 이기지 못한다
  assert.deepStrictEqual(await diffOf('스쿼트는 25킬로였고 레그프레스 60킬로 15개 세 세트도 했습니다', [{ quote: '스쿼트는 25킬로였고', sets: S3(25, null, 1) }, { name: '레그프레스', said_as: '레그프레스', quote: '레그프레스 60킬로 15개 세 세트도 했습니다', sets: S3(60, 15) }]), { d: ['스쿼트 25kg × 12회 × 3세트'], ex: ['레그 프레스'], unc: 0 });
});
// 진짜 모델(claude-opus-5-6)이 지어낸 수업 하나에 준 답 셋: 무게만 고쳐 말함 · 하나를 고치고 하나를 더함 · 적은 그대로 다시 말함. 운동 칸만 옮겨 적었다
test('말로 고친 숫자: 진짜 모델의 답 세 가지', async () => {
  const rec = [{ name: '스쿼트', unit: 'rep', sets: S3(20, 12), note: '' }, { name: '런지', unit: 'rep', sets: S3(null, 10, 2), note: '' }];
  const one = '스쿼트는 25킬로로 했습니다', two = '스쿼트 마지막 두 세트가 아니라 세 세트 모두 25킬로로 10개씩 했습니다', leg = '레그프레스도 60킬로로 15개씩 세 세트 했습니다';
  assert.deepStrictEqual(await diffOf(one + '. 깊이가 지난번보다 좋았고 다음에는 무릎 방향을 더 보겠습니다.', { quote: one, sets: S3(25, null, 1) }, rec), { d: ['스쿼트 25kg × 12회 × 3세트'], ex: [], unc: 0 });
  assert.deepStrictEqual(await diffOf(two + '. 그리고 ' + leg + '. 끝까지 힘을 일정하게 준 점이 좋았습니다.', [{ quote: two, sets: S3(25, 10) }, { name: '레그프레스', said_as: '레그프레스', quote: leg, sets: S3(60, 15) }], rec), { d: ['스쿼트 25kg × 10회 × 3세트'], ex: ['레그 프레스'], unc: 0 });
  assert.deepStrictEqual(await diffOf('오늘 스쿼트 20킬로로 12개씩 세 세트, 런지는 맨몸으로 10개씩 두 세트 했습니다. 스쿼트는 앉는 깊이가 좋았고 런지는 상체를 더 세워야 합니다.', [], rec), { d: [], ex: [], unc: 0 });
});
test('sayDiff: 물어본 뒤에 손으로 고친 숫자는 묻지 않고, 완료 표시만 바꾼 것은 그대로 묻는다', async () => {
  const e = { name: '스쿼트', unit: 'rep', sets: S3(20, 12).map((x) => Object.assign(x, { done: true })) };
  assert.strictEqual(L.sayDiff(e), null);
  e.say = { unit: 'rep', sets: S3(25, 12), q: '스쿼트는 25킬로', was: L.numSig(e) };
  assert.deepStrictEqual(L.sayDiff(e), { rec: '20kg × 12회 × 3세트', said: '25kg × 12회 × 3세트', q: '스쿼트는 25킬로' });
  e.sets[2].done = false; assert.ok(L.sayDiff(e)); e.sets[0].w = 22; assert.strictEqual(L.sayDiff(e), null);
});
test('checkAi2: 새 모델 길만, 수업 정리와 같은 모양(답 형식·깊이·흘려받기)으로 묻는다', async () => {
  fresh({ on: () => js({ model: 'claude-opus-5-6', stop_reason: 'max_tokens', content: [] }) });
  assert.deepStrictEqual(await AI.checkAi2(), { ok: true, msg: '준비됨 · Opus 5.6' }); assert.strictEqual(calls.length, 1);   // 짧은 한도라 잘린 답이어도 받아 준 것이다: 다시 묻지 않는다
  assert.deepStrictEqual(calls[0].body, { model: 'claude-opus-5-6', max_tokens: 64, messages: [{ role: 'user', content: '"확인"이라고만 답하세요.' }], output_config: { effort: 'high', format: { type: 'json_schema', schema: L.aiSchema() } } });
  // 흘려보내는 서버면 수업 정리처럼 흘려받고, 토큰 수는 "점검"으로 알린다. 수업 정리가 보낸 것과 모양(깊이·답 형식·흘려받기)이 같다
  fresh({ ver: VER_S, on: () => sse(start() + textBlock(0, '{"tr') + fin('max_tokens')) }); assert.strictEqual((await AI.checkAi2()).ok, true); const k = calls[0].body; assert.deepStrictEqual([k.stream, k.max_tokens, uses.map((u) => u.body.app)], [true, 64, ['check']]);
  fresh({ ver: VER_S, on: () => sse(start() + textBlock(0, JSON.stringify(RAW)) + fin('end_turn')) }); await AI.organize(INPUT); assert.deepStrictEqual([calls[0].body.output_config, calls[0].body.stream], [k.output_config, k.stream]);
  // 새 서버인데 답하지 못했으면 저장 서버가 준 이유를 보인다(뒤이어 물은 AI 전용 서버의 오류가 아니라). 예전 모델로는 묻지 않는다
  fresh({ on: (c) => { if (c.u.indexOf(PASS) === 0) throw new TypeError('x'); return js({ type: 'error', error: { type: 'invalid_request_error', message: '답 형식을 받지 않음 ' + '가'.repeat(200) + '끝' } }, 400); } });
  assert.deepStrictEqual(await AI.checkAi2(), { ok: false, msg: '새 모델이 답하지 못했습니다(AI 서버 오류 400: 답 형식을 받지 않음 ' + '가'.repeat(200) + '끝)' }); assert.ok(where().every((x) => !/haiku/.test(x)));
  // 서버를 올리기 전: AI 전용 서버가 비어 있어도, 새 모델을 거절해도 같은 말
  const NO = { ok: false, msg: '새 모델을 쓸 수 없습니다(서버를 올리기 전이거나 허용되지 않음). 기존 모델로 정리합니다.' };
  fresh({ ver: null, on: () => { throw new TypeError('x'); } }); assert.deepStrictEqual(await AI.checkAi2(), NO);
  fresh({ ver: null, on: () => js({ error: 'model not allowed' }, 400) }); assert.deepStrictEqual(await AI.checkAi2(), NO); assert.ok(where().every((x) => !/haiku/.test(x)));
  // 어느 서버에도 닿지 않으면 확인하지 못한 것이다
  fresh({ ver: () => { throw new TypeError('x'); }, on: () => { throw new TypeError('x'); } }); assert.deepStrictEqual([await AI.checkAi2(), calls.length, AI.usage().ai], [{ ok: false, msg: '확인하지 못했습니다(저장 서버에 연결하지 못했습니다)' }, 0, 0]);
});
test('organize: 새 모델이 모두 답하지 못하면 예전 모델로 대신하지 않고, 저장 서버의 첫 이유로 끝난다', async () => {
  const er = (st, m) => js({ type: 'error', error: { message: m } }, st), st = (c) => c.u.indexOf(ST) === 0;
  const run = async (o) => { fresh(o); const e = await thrown(AI.organize(INPUT)); assert.ok(where().every((x) => !/haiku/.test(x)), String(where())); return [e.message, !!e.net, !!e.busy]; };
  assert.deepStrictEqual(await run({ on: (c) => (st(c) ? er(529, '붐빔') : er(500, '다른 서버')) }), ['AI 서버 오류 529: 붐빔', false, true]);
  assert.deepStrictEqual(await run({ on: (c) => er(400, c.body.model) }), ['AI 서버 오류 400: claude-opus-5-6', false, false]);   // Sonnet 으로 한 번 더 물은 답이 덮지 않는다
  assert.deepStrictEqual(await run({ on: () => msg('', { stop_reason: 'refusal' }) }), ['AI 가 이 내용의 정리를 거절했습니다', false, false]);
  // 고른 모델은 거절했고 Sonnet 은 끊기거나 붐볐다: 보이는 까닭은 처음 것이지만, 다시 물으면 될 수 있으므로 저절로 다시 한다
  const two = (s2) => ({ cfg: { AI_WORKER_URL: '' }, on: (c) => (/opus/.test(c.body.model) ? msg('', { stop_reason: 'refusal' }) : s2()) });
  assert.deepStrictEqual(await run(two(() => { throw new TypeError('x'); })), ['AI 가 이 내용의 정리를 거절했습니다', true, false]);
  assert.deepStrictEqual(await run(two(() => er(529, 'x'))), ['AI 가 이 내용의 정리를 거절했습니다', false, true]);
  // 다른 서버의 새 모델이 정리했으면 된 것이다. 옛 서버에서 예전 모델로 정리하는 것은 정해진 일이다
  fresh({ on: (c) => (st(c) ? er(403, '막힘') : msg(RAW)) }); assert.strictEqual((await AI.organize(INPUT)).mode, 'v2');
  fresh({ ver: null, on: (c) => { if (/haiku/.test(c.body.model)) return hai(JSON.stringify(RAW).slice(1)); throw new TypeError('x'); } }); assert.strictEqual((await AI.organize(INPUT)).mode, 'legacy');
  // 저장 서버는 조금 전에 안 됐어도 건너뛰지 않는다. AI 전용 서버는 잠시 건너뛴다. 앞 판(2.2.0)이 적어 둔 건너뛰기 표시도 따르지 않는다
  for (const code of [529, 500, 429, 401]) {
    fresh({ on: (c) => er(code, st(c) ? '저장' : '전용') }); await thrown(AI.organize(INPUT)); const n = calls.length; await thrown(AI.organize(INPUT)); const l = where().slice(n); assert.deepStrictEqual([l[0], l.some((x) => /^pass/.test(x))], ['store:opus-5-6', false], code);
  }
  const mark = {}; mark['v2|' + ST] = Date.now() + 100000; fresh({ on: () => msg(RAW), session: { ngpt_aidown: JSON.stringify(mark) } }); await AI.organize(INPUT); assert.deepStrictEqual(where(), ['store:opus-5-6']);
  // 연결 확인은 아무것도 건너뛰지 않고 지금 되는지 묻는다
  fresh({ on: (c) => er(400, st(c) ? 'x' : 'y') }); assert.strictEqual((await AI.checkAi2()).msg, '새 모델이 답하지 못했습니다(AI 서버 오류 400: x)');
});
test('서버가 거절한 까닭: 하루 한도 · 잠깐 붐빔 · 서버 설정을 갈라 말한다(할 일이 다르다). 저절로 다시 하는 것은 붐빔과 고장뿐이다', async () => {
  const run = async (body, st) => { fresh({ on: (c) => { if (c.u.indexOf(ST) !== 0) throw new TypeError('x'); return js(body, st); } }); const e = await thrown(AI.organize(INPUT)); assert.strictEqual(e.net, undefined); return [e.message, !!e.busy]; };
  assert.deepStrictEqual(await run({ error: 'daily-cap', detail: '오늘 AI 정리 한도(600회)를 다 썼습니다.' }, 429), ['오늘 AI 서버 한도를 넘었습니다(429). 한국시간 자정에 풀립니다', false]);
  assert.deepStrictEqual(await run({ type: 'error', error: { type: 'rate_limit_error', message: '분당 한도' } }, 429), ['AI 서버가 지금은 요청을 더 받지 않습니다(429). 1~2분 뒤에 다시 해 보세요: 분당 한도', true]);
  // 조직 번호와 안내 주소는 화면에 보이지 않는다
  assert.deepStrictEqual(await run({ type: 'error', error: { type: 'rate_limit_error', message: "This request would exceed your organization's rate limit of 30,000 input tokens per minute (org: 0000-1111, model: claude-opus-5-6). For details, refer to: https://docs.example.com/limits." } }, 429), ["AI 서버가 지금은 요청을 더 받지 않습니다(429). 1~2분 뒤에 다시 해 보세요: This request would exceed your organization's rate limit of 30,000 input tokens per minute", true]);
  assert.deepStrictEqual(await run({ error: 'model not allowed', detail: '허용 모델: claude-haiku-4-5' }, 400), ['저장 서버가 이 모델을 받지 않습니다(400). 서버 설정 PT_AI_MODELS 에 없는 모델이거나 앱 로그인이 풀린 것입니다', false]);
  assert.deepStrictEqual(await run({}, 401), ['AI 서버 인증 실패(401)', false]); assert.deepStrictEqual(await run(null, 502), ['AI 서버 오류 502: null', true]);
  assert.deepStrictEqual(await run({ error: 'cap-busy', detail: '잠시 후 다시' }, 503), ['AI 서버 오류 503: 잠시 후 다시', true]);   // 저장 서버가 횟수를 세지 못한 때: 조금 뒤에 다시 하면 된다
  // 예전 모델 길의 실패도 같은 말로 알린다
  fresh({ cfg: { AI_WORKER_URL: '' }, on: () => js({ error: 'daily-cap' }, 429) }); assert.strictEqual((await thrown(AI.claude('s', 'u', 9))).message, '오늘 AI 서버 한도를 넘었습니다(429). 한국시간 자정에 풀립니다');
  fresh({ cfg: { AI_WORKER_URL: '' }, on: () => { throw new TypeError('Failed to fetch'); } }); assert.strictEqual((await thrown(AI.claude('s', 'u', 9))).message, 'AI 서버와 연결이 끊겼습니다');
});
test('organize: 고른 모델이 붐비면(429·529) Sonnet 으로 한 번 더 묻는다. 저장 서버가 스스로 거절한 하루 한도는 모델을 바꿔도 같으므로 묻지 않는다', async () => {
  const er = (s, type, m) => js({ type: 'error', error: { type, message: m } }, s);
  for (const bad of [() => er(529, 'overloaded_error', '붐빔'), () => er(429, 'rate_limit_error', '분당 한도'), () => new Response('error code: 1015', { status: 429 })]) {
    fresh({ on: (c) => (/opus/.test(c.body.model) ? bad() : msg(RAW, { model: c.body.model })) });
    const r = await AI.organize(INPUT); assert.deepStrictEqual([r.mode, r.model, AI.usage().ai], ['v2', 'claude-sonnet-5-6', 1]); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6', 'store:sonnet-5-6']);
  }
  // 두 모델이 다 붐비면 err.busy 로 끝나고(부르는 쪽이 조금 뒤 다시 한다), 보이는 이유는 처음 것이다
  fresh({ cfg: { AI_WORKER_URL: '' }, on: (c) => er(529, 'overloaded_error', c.body.model) });
  let e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.busy, e.net, e.message], [true, undefined, 'AI 서버 오류 529: claude-opus-5-6']); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:sonnet-5-6']);
  // Sonnet 을 고른 매장이면 같은 것을 두 번 묻지 않는다
  fresh({ cfg: { AI_WORKER_URL: '' }, on: () => er(529, 'overloaded_error', '붐빔') }); AI.setModelKey('sonnet'); e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.busy, where()], [true, ['store:sonnet-5-6']]);
  // 하루 한도, Cloudflare 의 하루 요청 한도: 조금 뒤에 다시 해도 같으므로 저절로 다시 하지 않는다
  for (const [bad, say] of [[() => js({ error: 'daily-cap', detail: '한도' }, 429), '오늘 AI 서버 한도를 넘었습니다(429). 한국시간 자정에 풀립니다'], [() => new Response('error code: 1027', { status: 429 }), '서버의 하루 요청 한도를 넘었습니다(429). 한국시간 아침 9시에 풀립니다']]) {
    fresh({ cfg: { AI_WORKER_URL: '' }, on: bad }); e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.busy, e.net, e.message, where()], [undefined, undefined, say, ['store:opus-5-6']]);
  }
});
test('organize: 모델을 바꿔도 같은 실패(인증·통신)로는 Sonnet 에 묻지 않는다. 고장·거절·깨진 답이면 한 번 더 묻는다', async () => {
  const er = (s, type) => js({ type: 'error', error: { type, message: 'x' } }, s);
  for (const pass of ['', PASS]) {
    for (const [k, bad] of [['401', () => er(401, 'authentication_error')], ['403', () => er(403, 'permission_error')], ['통신', () => { throw new TypeError('x'); }]]) {
      fresh({ cfg: { AI_WORKER_URL: pass }, on: () => bad() });
      await thrown(AI.organize(INPUT)); assert.ok(where().every((x) => /opus/.test(x)), k + ' ' + where());
    }
    for (const [k, bad] of [['500', () => er(500, 'api_error')], ['502', () => new Response('<html></html>', { status: 502 })], ['503', () => er(503, 'api_error')], ['거절', () => msg('', { stop_reason: 'refusal' })], ['깨진 답', () => msg('형식 아님')], ['빈 답', () => msg({})]]) {
      fresh({ cfg: { AI_WORKER_URL: pass }, on: (c) => (/sonnet/.test(c.body.model) ? msg(RAW, { model: c.body.model }) : bad()) });
      const r = await AI.organize(INPUT); assert.deepStrictEqual([r.model, where().filter((x) => /sonnet/.test(x))], ['claude-sonnet-5-6', ['store:sonnet-5-6']], k);
    }
  }
});
const VER_2S = { stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models: ['claude-opus-5-6', 'claude-sonnet-5-6'], stream: true } };
test('organize(흘려 받기): 답이 시작된 뒤에 오류를 알려 와도 Sonnet 으로 한 번 더 묻는다. 그것도 안 되면 붐빔과 고장만 저절로 다시 한다', async () => {
  const cut = (type) => () => sse(start() + textBlock(0, '{"ex') + ev({ type: 'error', error: { type, message: 'x' } }), 50);
  for (const [type, busy] of [['overloaded_error', true], ['rate_limit_error', true], ['api_error', true], ['invalid_request_error', undefined]]) {
    fresh({ ver: VER_2S, cfg: { AI_WORKER_URL: '' }, on: (c) => (/opus/.test(c.body.model) ? cut(type)() : sse(start('claude-sonnet-5-6') + textBlock(0, JSON.stringify(RAW)) + fin('end_turn'), 500)) });
    const r = await AI.organize(INPUT); assert.deepStrictEqual([type, where(), r.model, r.exercises.length], [type, ['store:opus-5-6', 'store:sonnet-5-6'], 'claude-sonnet-5-6', 1]);
    fresh({ ver: VER_2S, cfg: { AI_WORKER_URL: '' }, on: cut(type) }); const e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([type, e.busy, e.net, e.message], [type, busy, undefined, 'AI 서버 오류: x']);
  }
  // Sonnet 의 답이 두 번 다 길이 한도에 걸리면 다른 서버에 또 묻지 않는다
  fresh({ ver: VER_2S, on: (c) => (/opus/.test(c.body.model) ? js({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 529) : sse(start('claude-sonnet-5-6') + textBlock(0, '{"ex') + fin('max_tokens'), 50)) });
  assert.strictEqual((await thrown(AI.organize(INPUT))).busy, true); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6', 'store:sonnet-5-6', 'store:sonnet-5-6']);
});
test('저장 서버가 Opus 만 허용하면(PT_AI_MODELS) 붐벼도 Sonnet 에 묻지 않는다. 고른 모델을 받지 않으면(서버의 목록이 막 바뀐 때) Sonnet 에 묻는다', async () => {
  for (const st of [529, 429]) for (const pass of ['', PASS]) {
    fresh({ ver: { stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models: ['claude-opus-5-6'] } }, cfg: { AI_WORKER_URL: pass }, on: () => js({ type: 'error', error: { type: 'x', message: 'x' } }, st) });
    assert.strictEqual((await thrown(AI.organize(INPUT))).busy, true); assert.ok(where().every((x) => /opus/.test(x)), st + ' ' + where());
  }
  fresh({ ver: { stt: { v: 2, engines: ['groq'] }, claude: { v: 2, models: ['claude-opus-5-6'] } }, cfg: { AI_WORKER_URL: '' }, on: (c) => (/opus/.test(c.body.model) ? js({ error: '허용되지 않은 모델입니다' }, 400) : msg(RAW, { model: c.body.model })) });
  assert.strictEqual((await AI.organize(INPUT)).mode, 'v2'); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:sonnet-5-6']);
});
test('계정의 달 한도를 다 썼거나 잔액이 없으면: 할 일을 우리말로 알리고, 모델을 바꿔 묻지 않는다', async () => {
  const er = (type, m, code) => ({ type: 'error', error: Object.assign({ type, message: m }, code ? { details: { error_code: code } } : {}) });
  const CAP = (n) => 'AI 사용료의 이번 달 한도를 다 썼습니다(' + n + '). 대표가 Claude Console 에서 한도를 올리거나, 한도가 풀리는 날까지 기다려야 합니다', PAY = (n) => 'AI 사용료의 잔액이 부족하거나 결제가 되지 않았습니다(' + n + '). 대표가 Claude Console 의 Billing 화면에서 확인해야 합니다';
  for (const [st, body, want] of [[429, er('rate_limit_error', 'x', 'enforced_spend_limit_reached'), CAP(429)], [400, er('invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.'), CAP(400)],
    [400, er('invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'), PAY(400)], [402, er('billing_error', 'x'), PAY(402)]]) {
    fresh({ cfg: { AI_WORKER_URL: '' }, on: () => js(body, st) });
    const e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.message, e.busy, e.net, where()], [want, undefined, undefined, ['store:opus-5-6']]);   // 같은 계정이라 모델을 바꿔도, 조금 뒤에 다시 해도 같다
    assert.strictEqual((await AI.checkAi2()).msg, '새 모델이 답하지 못했습니다(' + want + ')');
    // AI 전용 서버가 다른 계정이면 거기서 정리한다
    fresh({ on: (c) => (c.u.indexOf(ST) === 0 ? js(body, st) : msg(RAW)) }); assert.strictEqual((await AI.organize(INPUT)).mode, 'v2'); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6']);
  }
});
test('checkAi2: Opus 만 붐비면 연결 확인도 수업 정리처럼 Sonnet 으로 한 번 더 묻고, 답한 모델의 이름을 보인다', async () => {
  fresh({ cfg: { AI_WORKER_URL: '' }, on: (c) => (/opus/.test(c.body.model) ? js({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 529) : js({ model: c.body.model, stop_reason: 'max_tokens', content: [] })) });
  assert.deepStrictEqual(await AI.checkAi2(), { ok: true, msg: '준비됨 · Sonnet 5.6' }); assert.deepStrictEqual(where(), ['store:opus-5-6', 'store:sonnet-5-6']);
});
test('organize(옛 모델): 답이 오다가 끊기거나 멈추면 빈 답이 아니라 통신 오류다(err.net: 연결되면 저절로 다시 한다). 그 서버를 막힌 서버로 적지 않는다', async () => {
  const half = (opt) => sse('{"model":"claude-haiku-4-5","content":[{"type":"text","te', 20, Object.assign({ ct: 'application/json' }, opt));
  fresh({ ver: null, cfg: { AI_WORKER_URL: '' }, on: () => half({ err: true }) });
  const e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.net, e.message], [true, 'AI 서버와 연결이 끊겼습니다']);
  let n = 0; const hk = () => where().filter((x) => /haiku/.test(x));
  fresh({ ver: null, on: (c) => (!/haiku/.test(c.body.model) ? js({}, 500) : ++n === 1 ? half({ err: true }) : hai(JSON.stringify(RAW).slice(1))) }); const r = await AI.organize(INPUT); assert.deepStrictEqual([r.exercises.length, hk()], [1, ['pass:haiku-4-5', 'store:haiku-4-5']]);   // 다음 서버가 있으면 거기서 이어 한다
  await AI.organize(INPUT); assert.deepStrictEqual(hk().slice(2), ['pass:haiku-4-5']);   // 방금 끊긴 서버에도 다시 묻는다
  // 오류 답의 본문을 못 읽은 것은 통신 오류가 아니다
  fresh({ ver: null, cfg: { AI_WORKER_URL: '' }, on: () => new Response(half({ err: true }).body, { status: 500 }) }); assert.ok(!(await thrown(AI.organize(INPUT))).net);
});
test('organize: 수업 시각(at)은 "다음 달"이 다음 수업일 수 있는지 볼 때만 쓰고 AI 에는 보내지 않는다', async () => {
  const q = '데드리프트는 다음 달부터 들어갈게요', IN = Object.assign({}, INPUT, { segments: INPUT.segments.concat([{ i: 3, min: 40, t: q + ' 수고하셨습니다' }]) }), A = Object.assign({}, RAW, { next_said: [{ name: '데드리프트', detail: '', quote: q }] });
  const run = async (at) => { fresh({ on: () => msg(A) }); const r = await AI.organize(IN, at); return [r.said.map((x) => x.name), calls[0].raw]; };
  const end = await run(new Date(2026, 11, 29, 18).getTime()), mid = await run(new Date(2026, 11, 5, 18).getTime()), none = await run();
  assert.deepStrictEqual([end[0], mid[0], none[0]], [['데드리프트'], [], []]); assert.strictEqual(end[1], none[1]); assert.strictEqual(mid[1], none[1]);
});
test('서버의 안내 화면(HTML)과 빈 답은 이유에 옮기지 않고, 할 일만 말한다', async () => {
  const run = async (body, s) => { fresh({ on: (c) => { if (c.u.indexOf(ST) !== 0) throw new TypeError('x'); return new Response(body, { status: s }); } }); return (await thrown(AI.organize(INPUT))).message; }, W = 'AI 서버가 지금은 요청을 더 받지 않습니다(429). 1~2분 뒤에 다시 해 보세요', H = '<!DOCTYPE html><html><head><title>x</title></head></html>';
  assert.strictEqual(await run('', 429), W); assert.strictEqual(await run(H, 429), W); assert.strictEqual(await run('error code: 1015', 429), W);
  assert.strictEqual(await run('error code: 1027', 429), '서버의 하루 요청 한도를 넘었습니다(429). 한국시간 아침 9시에 풀립니다');
  assert.strictEqual(await run(H, 502), 'AI 서버 오류 502'); assert.strictEqual(await run('\n ' + H, 520), 'AI 서버 오류 520'); assert.strictEqual(await run('', 503), 'AI 서버 오류 503'); assert.strictEqual(await run('error code: 1101', 500), 'AI 서버 오류 500: error code: 1101');
});
test('organize(옛 모델): 만들다 만 AI 전용 서버의 기본 화면은 답이 아니다: 저장 서버로 넘어가고, 갈 곳이 없으면 그렇게 말한다', async () => {
  const hello = () => new Response('Hello World!', { status: 200 });
  fresh({ ver: null, on: (c) => (c.u.indexOf(ST) === 0 ? hai(JSON.stringify(RAW).slice(1)) : hello()) }); const r = await AI.organize(INPUT); assert.deepStrictEqual([r.mode, r.exercises.length, where().pop()], ['legacy', 1, 'store:haiku-4-5']);
  const n = calls.length; await AI.organize(INPUT); assert.ok(calls.slice(n).filter((c) => /haiku/.test(c.body.model)).every((c) => c.u.indexOf(ST) === 0));   // 잠시 그 서버를 건너뛴다
  fresh({ ver: null, on: hello }); assert.ok((await thrown(AI.organize(INPUT))).message.indexOf('AI 서버가 AI 답이 아닌 글을 보냈습니다') === 0);
  fresh({ ver: null, on: () => js({ content: [] }) }); assert.ok(!/답이 아닌 글/.test((await thrown(AI.organize(INPUT))).message));   // AI 의 빈 답은 다르다
  // AI 의 답 꼴이 아닌 JSON 도 답이 아니다. 이런 서버는 건너뛰지 않고 다음에 또 묻는다
  fresh({ ver: null, on: () => js({ ok: true }) }); assert.ok((await thrown(AI.organize(INPUT))).message.indexOf('AI 응답이 비어 있습니다') === 0);
  fresh({ ver: null, on: (c) => (c.u.indexOf(ST) === 0 ? hai(JSON.stringify(RAW).slice(1)) : js({ ok: true })) });
  for (let i = 0; i < 2; i++) { const k = calls.length; assert.strictEqual((await AI.organize(INPUT)).exercises.length, 1); assert.ok(calls.slice(k).some((c) => /haiku/.test(c.body.model) && c.u.indexOf(ST) !== 0)); }
});
test('저장 서버의 404 는 이 계정이 그 모델을 쓸 수 없다는 답이다: Sonnet 으로 한 번 더 묻고, 다음 수업에도 다시 묻는다', async () => {
  const no = (m) => js({ type: 'error', error: { type: 'not_found_error', message: 'model: ' + m } }, 404), st = (c) => c.u.indexOf(ST) === 0;
  let bad = /opus/; fresh({ on: (c) => { if (!st(c)) throw new TypeError('x'); return bad.test(c.body.model) ? no(c.body.model) : msg(RAW, { model: c.body.model }); } });
  const r = await AI.organize(INPUT); assert.deepStrictEqual([r.mode, r.model], ['v2', 'claude-sonnet-5-6']); assert.deepStrictEqual(where(), ['store:opus-5-6', 'pass:opus-5-6', 'store:sonnet-5-6']);
  bad = /./; for (let i = 0; i < 2; i++) { const e = await thrown(AI.organize(INPUT)); assert.deepStrictEqual([e.message, e.net, e.busy], ['AI 서버 오류 404: model: claude-opus-5-6', undefined, undefined]); }
  for (let i = 0; i < 2; i++) assert.strictEqual((await AI.checkAi2()).msg, '새 모델이 답하지 못했습니다(AI 서버 오류 404: model: claude-opus-5-6)');
  bad = /^$/; assert.strictEqual((await AI.checkAi2()).msg, '준비됨 · Opus 5.6'); assert.strictEqual((await AI.organize(INPUT)).model, 'claude-opus-5-6');   // 쓸 수 있게 되면 곧바로
  // AI 전용 서버의 404 는 빈 주소라는 뜻이다: 한 시간 건너뛴다
  fresh({ on: (c) => (st(c) ? js({ error: { message: 'x' } }, 400) : js({}, 404)) }); await thrown(AI.organize(INPUT)); const n = calls.length; await thrown(AI.organize(INPUT));
  const to = (l) => l.filter((c) => !st(c)).map((c) => c.body.model); assert.deepStrictEqual([to(calls.slice(0, n)), to(calls.slice(n))], [['claude-opus-5-6'], []]);   // 모델을 바꿔 다시 치지도 않는다
});
test('옛 함수: claude·periodSummary·checkAi·checkStt·putLog·delLog·probe', async () => {
  fresh({ on: (c) => (c.u.indexOf(PASS) === 0 ? js({}, 500) : hai('안녕하세요')) });
  assert.strictEqual(await AI.claude('s', 'u', 100), '안녕하세요');
  assert.deepStrictEqual(where(), ['pass:haiku-4-5', 'store:haiku-4-5']); assert.deepStrictEqual(calls[1].body, { model: 'claude-haiku-4-5', max_tokens: 100, temperature: 0.2, system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.strictEqual(AI.usage().ai, 2);   // 옛 함수는 서버 요청마다 1회
  assert.strictEqual(await AI.periodSummary({}), '안녕하세요'); assert.strictEqual((await AI.checkAi()).ok, true);
  assert.strictEqual(await AI.claude('s', 'u', 100, { prefill: '{' }), '{안녕하세요');
  G.fetch = async (u, i) => { calls.push({ u: String(u), method: i.method }); return /\/stt$/.test(u) ? js({}, 400) : /__ok$/.test(u) ? new Response('ok') : js({}); }; calls = [];
  assert.strictEqual((await AI.checkStt()).ok, true); assert.strictEqual((await AI.putLog('a1', {})).ok, true); assert.strictEqual((await AI.delLog('a1')).ok, true); assert.strictEqual(await AI.probe('https://x.example.test'), true);
  assert.deepStrictEqual(calls.slice(1, 3).map((c) => c.method + ' ' + c.u), ['PUT ' + ST + '/ptr/a1.json', 'DELETE ' + ST + '/ptr/a1.json']);
});

// ================= 수업 중간 정리 =================
const VER_M = { stt: { v: 2, engines: ['groq'], order: ['mai', 'scribe', 'large', 'turbo'] }, claude: { v: 2, models: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], stream: true }, mid: { v: 1 } };
const MID_A = { exercises: [{ i: 2, name: '스쿼트', heard: '스커트', sure: 'high', why: '' }], fixes: [], words: ['스쿼트'] }, MID_IN = { segments: [{ i: 1, t: '가' }, { i: 2, t: '나' }], new_from: 2, so_far: { exercises: [], fixes: [] }, known_names: ['스쿼트'], misheard: [] };
test('mid: 저장 서버의 값싼 모델에 한 번만 묻고, 안 되면 그만둔다', async () => {
  fresh({ ver: VER_M, on: (c) => msg(MID_A, { model: c.body.model, usage: { input_tokens: 5000, output_tokens: 700 } }) }); const r = await AI.mid(MID_IN), b = calls[0].body;
  assert.deepStrictEqual(r, { raw: MID_A, use: { input_tokens: 5000, output_tokens: 700 } });
  assert.deepStrictEqual([where(), b.stream, b.output_config.effort, b.max_tokens, b.messages, uses.length], [['store:haiku-5-5'], undefined, 'medium', 6000, [{ role: 'user', content: JSON.stringify(MID_IN) }], 0]);
  assert.ok(b.system.indexOf('당신은 퍼스널 트레이닝 수업을 옆에서') === 0, '저장 서버가 이 첫 문장으로 알아보고 따로 센다'); assert.deepStrictEqual(b.output_config.format.schema, L.midSchema());
  assert.deepStrictEqual([AI.midV(), AI.usage().mid, AI.usage().midCap, AI.usage().ai, AI.left('mid')], [1, 1, 300, 0, 299], '수업 뒤의 정리와 따로 센다');
  // 어떤 실패에도 다른 모델이나 AI 전용 서버로 가지 않는다
  for (const on of [() => { throw new TypeError('x'); }, () => js({ error: 'mid-off' }, 501), () => js({ error: 'overloaded' }, 529), () => js({ error: 'daily-cap' }, 429), () => msg('', { stop_reason: 'refusal' }), () => msg('{"exercises": [{"i"', { stop_reason: 'max_tokens' }), () => msg('{"words":[]}'), () => js({ error: 'model not allowed' }, 400)]) {
    fresh({ ver: VER_M, on }); assert.strictEqual(await AI.mid(MID_IN), null, String(on)); assert.ok(calls.length && where().every((x) => x === 'store:haiku-5-5'), String(on) + ' ' + where());
  }
});
test('mid: 그 길이나 모델이 없는 서버, 다 쓴 횟수에는 묻지 않는다', async () => {
  for (const ver of [Object.assign({}, VER_M, { mid: undefined }), Object.assign({}, VER_M, { claude: { v: 2, models: ['claude-opus-5-6'] } }), Object.assign({}, VER_M, { claude: { v: 1, models: [] } }), null]) { fresh({ ver, on: () => msg(MID_A) }); assert.deepStrictEqual([await AI.mid(MID_IN), AI.midV(), calls.length, AI.usage().mid], [null, 0, 0, 0]); }
  fresh({ ver: VER_M, on: () => msg(MID_A) }); kv.budget = { d: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), stt: 1, ai: 2, mid: 300 };
  assert.deepStrictEqual([await AI.mid(MID_IN), calls.length, AI.left('mid'), AI.left('ai')], [null, 0, 0, 78]);
  fresh({ ver: VER_M, on: () => msg(MID_A) }); kv.budget = { d: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), stt: 5, ai: 7 };   // 앞 판이 적어 둔 것에는 그 칸이 없다
  await AI.mid(MID_IN); assert.deepStrictEqual([kv.budget.stt, kv.budget.ai, kv.budget.mid], [5, 7, 1]);
});
test('stt: 이 수업에서 알아낸 말은 낱말 목록을 받는 차례(v5)에만 싣는다', async () => {
  const ans = () => js({ v: 2, text: '바벨 스쿼트 갈게요', engine: 'microsoft/mai-transcribe-2.5', dur: 30, turns: [{ s: 0, e: 3, t: '바벨 스쿼트 갈게요' }], words: 310, hint: 2 }), W = ['바벨 스쿼트', '레그 컬'], head = () => decodeURIComponent(calls[0].h['X-STT-Prompt']);
  fresh({ ver: VER_M, on: ans }); const r = await AI.stt(blob(), { eng: 'v5', words: W }); assert.deepStrictEqual([calls[0].u, head(), r.words, r.hint], [ST + '/stt?app=pt&v=2&eng=v5&hint=1', '바벨 스쿼트|레그 컬', 310, 2]);
  for (const o of [{ eng: 'v5' }, { eng: 'v5', words: [] }, { eng: '', words: W }, { eng: 'groq', words: W }]) { fresh({ ver: VER_M, on: ans }); await AI.stt(blob(), o); assert.deepStrictEqual([/hint/.test(calls[0].u), head()], [false, L.STT_NEUTRAL], JSON.stringify(o)); }
  // 많으면 앞의 것부터 서버가 받는 만큼만. 낱말 안의 나눔표는 지운다
  fresh({ ver: VER_M, on: ans }); await AI.stt(blob(), { eng: 'v5', words: ['가|나'].concat(Array.from({ length: 200 }, (_, i) => '스탠딩 케이블 숄더 내회전 ' + i)) }); const h = calls[0].h['X-STT-Prompt'], l = decodeURIComponent(h).split('|');
  assert.ok(h.length <= 6000 && l.length <= 40 && l.length > 20 && l[0] === '가 나' && l[1] === '스탠딩 케이블 숄더 내회전 0', h.length + ' ' + l.length);
  // 머리말 때문에 연결이 막히면 안내말 없이 한 번 더 보낸다: 그때는 주소에도 표시를 붙이지 않는다
  fresh({ ver: VER_M, on: (c, n) => { if (n === 1) throw new TypeError('cors'); return ans(); } }); await AI.stt(blob(), { eng: 'v5', words: W }); assert.deepStrictEqual([calls.length, calls[1].u, calls[1].h['X-STT-Prompt']], [2, ST + '/stt?app=pt&v=2&eng=v5', undefined]);
});

// ================= 앱을 나가도 이어지는 정리 =================
const VER_J = Object.assign({}, VER_S, { claude: { v: 2, models: ['claude-opus-5-6', 'claude-sonnet-5-6'], stream: true }, job: { v: 1 } }), ORG = start() + textBlock(0, JSON.stringify(RAW)) + fin('end_turn');
// 시계를 손으로 감는다. nap = 폰이 잠들어 시계만 갔다: 그사이에 할 일은 깨어난 뒤에 몰려서 한다
async function clocked(fn) {
  const was = [G.setTimeout, G.clearTimeout, G.setInterval, G.clearInterval, Date.now], T = Date.now(); let now = 0, q = [], id = 1;
  const settle = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };
  const adv = async (ms) => { const end = now + ms; for (;;) { await settle(); const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!n) break; now = Math.max(now, n.at); q = q.filter((x) => x !== n); n.f(); } now = end; await settle(); };
  G.setTimeout = (f, ms) => { q.push({ id: ++id, at: now + (ms || 0), f }); return id; }; G.clearTimeout = G.clearInterval = (i) => { q = q.filter((x) => x.id !== i); };
  G.setInterval = (f, ms) => { const me = ++id, go = () => { q.push({ id: me, at: now + ms, f: () => { go(); f(); } }); }; go(); return me; };
  Date.now = () => T + now;
  try { await fn({ adv, nap: async (ms) => { await settle(); now += ms; await adv(0); }, at: () => now, left: () => q.length }); } finally { [G.setTimeout, G.clearTimeout, G.setInterval, G.clearInterval, Date.now] = was; }
}
// 저장 서버: /pt-job 에는 o.put·o.post·o.get·o.del, 물음에는 o.ai. 말하지 않은 것은 진짜 서버의 보통 답
function jobSrv(o) {
  fresh({ ver: o.ver || VER_J, cfg: { AI_WORKER_URL: '' }, on: (c) => {
    c.at = Date.now(); const m = /\/pt-job\?id=(.*)$/.exec(c.u); if (!m) { c.k = 'ai'; return o.ai ? o.ai(c, calls.filter((x) => x.k === 'ai').length) : sse(ORG); }
    c.k = c.method; c.id = m[1]; const f = o[{ PUT: 'put', POST: 'post', GET: 'get', DELETE: 'del' }[c.method]], k = calls.filter((x) => x.k === c.k).length;
    return f ? f(c, k) : c.method === 'PUT' ? js({ ok: true, on: true }) : c.method === 'POST' ? js({ ok: true, st: 'wait' }) : c.method === 'GET' ? js({ error: 'not found' }, 404) : js({ ok: true });
  } });
}
const kinds = () => calls.map((c) => c.k), JOB = (o) => Object.assign({ id: 's1', old: false, told: [], tell(on) { this.told.push(on); } }, o);
const run = (job, input) => { const r = { v: null, e: null }; AI.organize(input || INPUT, 0, {}, job).then((x) => { r.v = x; }, (x) => { r.e = x; }); return r; };
const slowly = (every, n, all) => (c) => { let k = 0; return new Response(new ReadableStream({ pull: (s) => new Promise((go) => G.setTimeout(() => { if (k++ < n) s.enqueue(Buffer.from(PING)); else { s.enqueue(Buffer.from(all)); s.close(); } go(); }, every)) }), { status: 200, headers: { 'content-type': 'text/event-stream' } }); };
const dead = (c) => new Promise((_, no) => c.signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
const run1 = (ms) => js({ ok: true, st: 'run', ms: ms || 9000 });

test('job: 물으면서 같은 물음을 맡기고, 묻는 동안 15초마다 소식을 보낸다. 다 받으면 지운다', () => clocked(async (k) => {
  jobSrv({ ai: slowly(10000, 6, ORG) }); const j = JOB(), r = run(j); await k.adv(65000); assert.deepStrictEqual([r.v, r.e, j.told], [null, null, [true]]);
  assert.deepStrictEqual([kinds(), calls.map((c) => c.id)], [['PUT', 'ai', 'POST', 'POST', 'POST', 'POST'], ['s1', undefined, 's1', 's1', 's1', 's1']]); assert.ok(calls.slice(2).every((c, i) => Math.abs(c.at - calls[0].at - 15000 * (i + 1)) <= 3000), calls.map((c) => c.at - calls[0].at).join());
  assert.strictEqual(calls[0].raw, calls[1].raw, '폰이 묻는 것과 똑같은 물음'); assert.deepStrictEqual([calls[0].h['X-PT-Token'], calls[0].h['X-API-Key'], calls[0].h['Content-Type']], ['pt-test-token', undefined, 'application/json']);
  await k.adv(10000); assert.strictEqual(r.v.mode, 'v2'); assert.deepStrictEqual([r.v.exercises.length, uses.length], [1, 1]);
  await k.adv(60000); assert.strictEqual(kinds().filter((x) => x === 'POST').length, 4, '다 받은 뒤에는 소식을 보내지 않는다'); assert.strictEqual(k.left(), 0, '남은 시계가 없다');
  await AI.jobDrop('s1'); assert.deepStrictEqual(kinds().slice(-1).concat(calls.slice(-1)[0].id), ['DELETE', 's1']);
}));
test('job: 앞서 맡긴 것이 있으면 그 답부터 받는다. 서버가 묻고 있으면 기다린다', () => clocked(async (k) => {
  jobSrv({ get: () => sse(ORG) }); let r = run(JOB({ old: true })); await k.adv(0); assert.deepStrictEqual([kinds(), r.v.model, r.v.exercises.length, uses.length], [['GET'], 'claude-opus-5-6', 1, 1], '다시 묻지 않고, 쓴 토큰은 알린다');
  jobSrv({ get: (c, n) => (n < 4 ? run1(n * 5000) : sse(ORG)) }); r = run(JOB({ old: true })); await k.adv(14000); assert.deepStrictEqual([kinds(), r.v], [['GET', 'GET', 'GET'], null]); await k.adv(2000); assert.deepStrictEqual([kinds().length, r.v.mode], [4, 'v2']);
  // 서버에 답이 없거나, 하던 서버가 사라졌거나, 알 수 없으면 스스로 묻고 다시 맡긴다
  for (const get of [() => js({ error: 'not found' }, 404), () => js({ ok: true, st: 'wait' }), () => run1(560000), () => { throw new TypeError('x'); }, () => js({ error: 'x' }, 500)]) { jobSrv({ get }); r = run(JOB({ old: true })); await k.adv(0); assert.deepStrictEqual([kinds(), !!r.v], [['GET', 'PUT', 'ai'], true], String(get)); }
  // 받은 답이 잘렸거나 깨졌으면 스스로 묻는다. 같은 답을 두 번 읽지 않는다
  for (const [t, e] of [[start() + textBlock(0, '{"ex') + fin('max_tokens'), 'medium'], [start() + fin('schema_enforcement_failed'), 'high']]) { jobSrv({ get: () => sse(t) }); r = run(JOB({ old: true })); await k.adv(0); assert.deepStrictEqual([kinds(), !!r.v, calls[2].body.output_config.effort], [['GET', 'PUT', 'ai'], true, e]); }
}));
test('job: 폰이 잠든 사이에 서버가 끝냈으면, 깨어나 바로 그 답을 쓴다', () => clocked(async (k) => {
  // 하던 요청이 깨어난 뒤에도 조용하다
  let ready = false; const get = () => (ready ? sse(ORG) : js({ ok: true, st: 'wait' }));
  jobSrv({ ai: dead, get }); let r = run(JOB()); await k.adv(20000); assert.deepStrictEqual(kinds(), ['PUT', 'ai', 'POST']); ready = true; await k.nap(50000); assert.ok(r.v && r.v.mode === 'v2', JSON.stringify([kinds(), r.e && r.e.message])); assert.strictEqual(calls[1].signal.aborted, true, '하던 요청은 끊는다'); await k.adv(100000); assert.strictEqual(k.left(), 0);
  // 하던 요청이 깨어나자마자 끊긴다. 서버는 아직 묻는 중이다
  let cut; jobSrv({ ai: () => new Promise((_, no) => { cut = () => no(new TypeError('Load failed')); }), get: (c, n) => (n < 3 ? run1() : sse(ORG)) }); r = run(JOB()); await k.adv(1000); cut(); await k.adv(4000); assert.deepStrictEqual([r.v, r.e, kinds()], [null, null, ['PUT', 'ai', 'GET']]); await k.adv(7000); assert.deepStrictEqual([!!r.v, kinds().length], [true, 5]);
  // 서버도 아직 맡지 않았으면 끊긴 것으로 끝난다: 앱이 곧 다시 한다
  jobSrv({ ai: () => new Promise((_, no) => { cut = () => no(new TypeError('Load failed')); }), get: () => js({ ok: true, st: 'wait' }) }); r = run(JOB()); await k.adv(1000); cut(); await k.adv(100); assert.deepStrictEqual([r.v, r.e.net, kinds()], [null, true, ['PUT', 'ai', 'GET']]);
  // 답이 오다가 시간 한도를 넘긴 것은 끊긴 것이 아니다: 소식을 보내고 있었으니 서버에는 답이 없다. 찾지 않는다
  jobSrv({ ai: slowly(10000, 99, ORG) }); r = run(JOB()); await k.adv(425000); assert.deepStrictEqual([kinds().indexOf('GET'), calls[1].signal.aborted], [-1, true], kinds().join());
}));
test('job: 맡기는 일이 안 되어도 정리는 예전과 같다. 서버가 버린 것에는 소식을 보내지 않는다', () => clocked(async (k) => {
  for (const [put, told] of [[() => { throw new TypeError('x'); }, []], [() => js({ error: 'unauthorized' }, 401), [false]], [() => js({ error: 'x' }, 500), [false]], [() => js({ ok: true, on: false }), [false]], [() => new Promise(() => { }), []]]) {
    const j = JOB(); jobSrv({ put, ai: slowly(10000, 5, ORG) }); const r = run(j); await k.adv(61000); assert.deepStrictEqual([!!r.v, j.told], [true, told], String(put)); assert.strictEqual(kinds().filter((x) => x === 'POST').length, /on: false/.test(String(put)) ? 4 : 0, String(put));
  }
  const j = JOB(); jobSrv({ post: () => js({ error: 'not found' }, 404), ai: slowly(10000, 9, ORG) }); const r = run(j); await k.adv(101000); assert.deepStrictEqual([!!r.v, j.told, kinds().filter((x) => x === 'POST').length], [true, [true, false], 1]);
  // 지우는 것은 맡기는 일이 끝난 뒤에 간다. 안 되면 한 번 더
  let go; jobSrv({ put: () => new Promise((y) => { go = () => y(js({ ok: true, on: true })); }), del: (c, n) => { if (n === 1) throw new TypeError('x'); return js({ ok: true }); } }); const q = run(JOB()); await k.adv(0); assert.ok(q.v); AI.jobDrop('s1'); await k.adv(1000); assert.deepStrictEqual(kinds(), ['PUT', 'ai']); go(); await k.adv(0); assert.deepStrictEqual(kinds(), ['PUT', 'ai', 'DELETE']); await k.adv(16000); assert.deepStrictEqual(kinds().slice(2), ['DELETE', 'DELETE']); await k.adv(60000); assert.strictEqual(calls.length, 4);
}));
test('job: 그 길이 없거나 흘려 받지 않는 서버에는 맡기지 않고, 기다리는 사이에 정리할 것이 없어지면 묻지 않는다', () => clocked(async (k) => {
  for (const ver of [VER_S, Object.assign({}, VER_J, { claude: { v: 2, models: ['claude-opus-5-6'] } })]) { jobSrv({ ver, ai: () => (ver === VER_S ? sse(ORG) : msg(RAW)) }); const r = run(JOB({ old: true })); await k.adv(0); assert.deepStrictEqual([kinds(), !!r.v, AI.jobV()], [['ai'], true, 0]); await AI.jobDrop('s1'); assert.strictEqual(calls.length, 1); }
  jobSrv({}); let r = run(null); await k.adv(0); assert.deepStrictEqual([kinds(), !!r.v, AI.jobV()], [['ai'], true, 1], '맡기지 말라는 수업');
  let gone = false; jobSrv({ get: () => run1() }); r = run(JOB({ old: true, gone: () => gone })); await k.adv(6000); gone = true; await k.adv(6000); assert.deepStrictEqual([r.v, !!r.e, r.e.net, kinds().indexOf('ai')], [null, true, undefined, -1]);
  // 고른 모델이 답하지 못해 다른 모델에 물을 때도 그 물음을 맡긴다
  jobSrv({ ai: (c, n) => (n === 1 ? js({ error: { type: 'overloaded_error', message: 'x' } }, 529) : sse(start('claude-sonnet-5-6') + textBlock(0, JSON.stringify(RAW)) + fin('end_turn'))) }); r = run(JOB()); await k.adv(0); assert.deepStrictEqual([kinds(), calls.filter((c) => c.k === 'PUT').map((c) => c.body.model), r.v.model], [['PUT', 'ai', 'PUT', 'ai'], ['claude-opus-5-6', 'claude-sonnet-5-6'], 'claude-sonnet-5-6']);
}));
test('job: 정리를 그만둔 뒤에는 다른 모델에 묻지도, 지운 글을 다시 맡기지도 않는다', () => clocked(async (k) => {
  // 첫 모델을 기다리는 사이에 확정했거나, 수업을 지웠거나, 동의를 거두었다
  let gone = false; const busy = () => js({ error: { type: 'overloaded_error', message: 'x' } }, 529);
  jobSrv({ ai: (c, n) => new Promise((y) => G.setTimeout(() => y(n === 1 ? busy() : sse(ORG)), 20000)) }); let r = run(JOB({ gone: () => gone })); await k.adv(10000); gone = true; await AI.jobDrop('s1'); await k.adv(120000);
  assert.deepStrictEqual([kinds().filter((x) => x !== 'POST'), r.v, !!r.e, r.e.net, r.e.busy], [['PUT', 'ai', 'DELETE'], null, true, undefined, undefined]);
  // 물음을 고쳐 다시 물을 때도 같다
  gone = false; jobSrv({ ai: () => { gone = true; return sse(start() + textBlock(0, '{"ex') + fin('max_tokens')); } }); r = run(JOB({ gone: () => gone })); await k.adv(0); assert.deepStrictEqual([kinds(), r.v, !!r.e], [['PUT', 'ai'], null, true]);
}));
test('job: 다른 모델로 다시 맡기는 것이 안 되었어도 앞서 맡긴 것에 소식을 보낸다. 서버에 없으면 그만둔다', () => clocked(async (k) => {
  const two = (put, post) => jobSrv({ put, post, ai: (c, n) => (n === 1 ? js({ error: { type: 'overloaded_error', message: 'x' } }, 529) : slowly(10000, 9, start('claude-sonnet-5-6') + textBlock(0, JSON.stringify(RAW)) + fin('end_turn'))(c)) }), posts = () => kinds().filter((x) => x === 'POST').length;
  for (const no of [() => js({ error: 'x' }, 503), () => { throw new TypeError('x'); }]) { two((c, n) => (n === 1 ? js({ ok: true, on: true }) : no())); const j = JOB(), r = run(j); await k.adv(70000); assert.deepStrictEqual([kinds().slice(0, 4), posts(), j.told[j.told.length - 1]], [['PUT', 'ai', 'PUT', 'ai'], 4, true], String(no)); await k.adv(60000); assert.ok(r.v); }
  two((c, n) => (n === 1 ? js({ ok: true, on: true }) : js({ error: 'x' }, 503)), () => js({ error: 'not found' }, 404)); let j = JOB(); run(j); await k.adv(120000); assert.deepStrictEqual([posts(), j.told[j.told.length - 1]], [1, false], '서버가 버렸다');
  two(() => js({ error: 'x' }, 503)); j = JOB(); run(j); await k.adv(120000); assert.deepStrictEqual([posts(), j.told.indexOf(true)], [0, -1], '한 번도 맡기지 못했다');
  // 첫 모델을 기다리는 사이에 서버가 버렸다고 답했으면, 다시 맡기지 못한 뒤에 나가도 된다고 하지 않는다
  jobSrv({ put: (c, n) => (n === 1 ? js({ ok: true, on: true }) : js({ error: 'x' }, 503)), post: () => js({ error: 'not found' }, 404), ai: (c, n) => (n === 1 ? new Promise((y) => G.setTimeout(() => y(js({ error: { type: 'overloaded_error', message: 'x' } }, 529)), 20000)) : slowly(10000, 9, ORG)(c)) });
  j = JOB(); run(j); await k.adv(90000); assert.deepStrictEqual([kinds(), j.told.lastIndexOf(true), j.told[j.told.length - 1]], [['PUT', 'ai', 'POST', 'PUT', 'ai'], 0, false], j.told.join());
}));
test('job: 지우기가 안 되면 조금 뒤에 다시 한다. 그사이 같은 내용을 새로 맡겼으면 지우지 않는다', () => clocked(async (k) => {
  jobSrv({ del: () => js({ error: 'x' }, 500) }); await AI.capsLoad(); calls.length = 0; AI.jobDrop('s1'); await k.adv(0); assert.strictEqual(calls.length, 1); await k.adv(16000); assert.strictEqual(calls.length, 2); await k.adv(61000); assert.strictEqual(calls.length, 3); await k.adv(241000); assert.strictEqual(calls.length, 4); await k.adv(3600000); assert.strictEqual(calls.length, 4, '끝없이 하지 않는다. 하루 뒤에는 서버가 지운다');
  jobSrv({ del: (c, n) => js(n === 1 ? { error: 'x' } : { ok: true }, n === 1 ? 500 : 200), ai: slowly(10000, 9, ORG) }); await AI.capsLoad(); calls.length = 0; AI.jobDrop('s1'); await k.adv(5000); const r = run(JOB()); await k.adv(60000); assert.deepStrictEqual(kinds().filter((x) => x !== 'POST'), ['DELETE', 'PUT', 'ai'], '새로 맡긴 것은 그대로 둔다'); await k.adv(60000); assert.ok(r.v);
}));

(async () => {
  let bad = 0, n = 0;
  for (const [name, fn] of T) {
    try { await fn(); console.log('ok ' + (++n) + ' ' + name); } catch (e) { bad++; console.error('FAIL ' + name + '\n' + ((e && e.stack) || e)); }
  }
  console.log(bad ? bad + '건 실패' : '모두 통과 (' + n + ')');
  process.exit(bad ? 1 : 0);
})();
process.on('beforeExit', () => { console.error('끝나지 않은 검사가 있다: 기다리던 답이 오지 않은 채 할 일이 없어졌다'); process.exit(1); });
