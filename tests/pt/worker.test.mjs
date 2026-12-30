// 저장 워커 테스트 — node tests/pt/worker.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
//   1) 골프 앱이 지금 보내는 요청: 예전 워커와 새 워커가 '밖으로 내보내는 요청'과 '돌려주는 응답'이 똑같은지 맞대어 본다
//   2) PT 받아쓰기 새 길 (/stt?app=pt), 새 동의서 회원의 차례(eng=v5)   3) /__ver   4) PT 새 AI 모델 길 (/claude + X-PT-Token)
//   (녹음 끊김 알림 /pt-push 는 alert.test.mjs)
// 외부 서버(ElevenLabs·Groq·Anthropic)는 모두 가짜다. 열쇠도 전부 지어낸 값.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  loadNew, loadBase, baseSource, newSource, fakeBucket, mockFetch, hang, jsonRes, call, openCall, firstPtUser, mintPtToken, fakeTimers, fakeClock,
} from './_worker_harness.mjs';

const KEY = 'test-app-key';
const GROQ = 'test-groq-key';
const EL = 'test-el-key';
const ANT = 'test-anthropic-key';
const ADMIN = 'test-admin-key';
const baseEnv = () => ({ APP_API_KEY: KEY, GROQ_API_KEY: GROQ, ANTHROPIC_API_KEY: ANT, BUCKET: fakeBucket() });
const GUIDE = fs.readFileSync(new URL('../../worker/PT-2.0-서버-올리기.md', import.meta.url), 'utf8');   // 서버 안내문: 적힌 확인 방법과 계산이 서버의 실제 동작과 맞는지 본다

let fails = 0, count = 0;
const say = console.log;   // 시험 도중 가로챈 console.log 를 되돌리지 못한 채 실패해도 결과가 보이게
async function t(name, fn) {
  count++;
  try { await fn(); console.log = say; console.log('ok ' + name); }
  catch (e) { console.log = say; fails++; console.log('NOT OK ' + name + '\n   ' + String((e && e.stack) || e).split('\n').join('\n   ')); }
}

const seg = (text, ns, lp, cr, s, e) => ({ text, no_speech_prob: ns, avg_logprob: lp, compression_ratio: cr, start: s || 0, end: e || 1 });
const audio = (n) => new Uint8Array(n || 5000).fill(7);
const withMagic = (bytes, n) => { const b = new Uint8Array(n || 4000).fill(9); b.set(bytes, 0); return b; };
const M4A = () => withMagic([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4D, 0x34, 0x41, 0x20]);
const WEBM = () => withMagic([0x1A, 0x45, 0xDF, 0xA3]);
const antOk = (model, content, extra) => ({
  id: 'msg_test', type: 'message', role: 'assistant', model, content: content || [{ type: 'text', text: '## 요약' }],
  stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 200 }, ...(extra || {}),
});

// ───────────────────────── 1. 골프 요청 맞대어 보기 ─────────────────────────
const stripLog = (logs) => logs.map((l) => { if (!l || typeof l !== 'object') return l; const c = { ...l }; delete c.t; delete c.ms; return c; });
const upstreamView = (calls) => calls.map((c) => ({ url: c.url, method: c.method, headers: c.headers, form: c.form || null, body: c.bodyText == null ? null : c.bodyText }));
function bucketView(b) {
  const out = {};
  for (const k of b.keys()) {
    if (k === '__meta/ptkey.json' || k.startsWith('__meta/ptacct/')) continue;   // 무작위 열쇠·소금
    let j = b.json(k);
    if (j && typeof j === 'object') {
      j = JSON.parse(JSON.stringify(j));
      delete j.at;
      if (k.startsWith('__meta/aiuse/')) {   // 새 워커가 덧붙이는 칸(usd·models)만 빼고 비교
        delete j.models;
        for (const grp of ['apps', 'users']) for (const s of Object.values(j[grp] || {})) delete s.usd;
      }
    }
    out[k] = j === null ? '(binary ' + b._store.get(k).buf.length + ')' : j;
  }
  return out;
}
async function runOne(load, c) {
  const worker = await load();
  const env = { ...baseEnv(), ...(c.env || {}) };
  const extra = c.prep ? (await c.prep(worker, env)) || {} : {};
  const m = mockFetch(c.upstream ? c.upstream() : []);
  let r;
  try { r = await call(worker, env, c.method, c.path, { headers: { ...(c.headers || {}), ...extra }, body: typeof c.body === 'function' ? c.body() : c.body }); }
  finally { m.restore(); }
  return { r, calls: m.calls, env };
}
async function sameAsBefore(name, c) {
  await t('골프 동일: ' + name, async () => {
    const a = await runOne(loadBase, c), b = await runOne(loadNew, c);
    assert.deepEqual(upstreamView(b.calls), upstreamView(a.calls), '밖으로 나가는 요청이 달라졌음');
    assert.equal(b.r.status, a.r.status, '응답 상태 코드');
    assert.equal(b.r.text, a.r.text, '응답 본문');
    const ha = { ...a.r.headers }, hb = { ...b.r.headers };
    if (ha['retry-after'] && hb['retry-after'] && Math.abs(Number(ha['retry-after']) - Number(hb['retry-after'])) <= 2) { delete ha['retry-after']; delete hb['retry-after']; }
    assert.deepEqual(hb, ha, '응답 헤더');
    assert.deepEqual(stripLog(b.r.logs), stripLog(a.r.logs), '로그 줄');
    assert.deepEqual(bucketView(b.env.BUCKET), bucketView(a.env.BUCKET), '저장소(횟수 기록)');
    if (c.expect) c.expect(b, a);
  });
}

const sttReq = (over) => ({ method: 'POST', path: '/stt', headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, body: () => audio(), ...over });
const groq = (body, status) => () => [{ match: 'api.groq.com', reply: () => jsonRes(body, status) }];
const goodGroq = { text: '자 어드레스 다시 잡고 백스윙 천천히', duration: 9.5, segments: [seg(' 자 어드레스 다시 잡고', 0.01, -0.2, 1.2, 0, 4), seg(' 백스윙 천천히', 0.02, -0.3, 1.0, 4, 9)] };
const GOLF_SYS = '당신은 골프 프로의 레슨 녹음(음성인식 원문)을 신뢰도 높은 한국어 세션 일지로 정리하는 전문 AI다.';
const golfBody = (over) => ({ model: 'claude-haiku-4-5', max_tokens: 2600, system: GOLF_SYS, messages: [{ role: 'user', content: '다음은 레슨 녹음 원문이다.\n"""\n원문\n"""' }], ...(over || {}) });
const claudeReq = (b, over) => ({ method: 'POST', path: '/claude', headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' }, body: typeof b === 'string' ? b : JSON.stringify(b), upstream: () => [{ match: 'api.anthropic.com', reply: (rec) => jsonRes(antOk((rec.json && rec.json.model) || 'x')) }], ...(over || {}) });

async function golfDifferential() {
  console.log('# 비교 기준(예전 워커): ' + baseSource().from);
  await t('예전 워커와 새 워커 소스가 실제로 다름(비교가 의미 있음)', async () => { assert.notEqual(baseSource().src, newSource()); });

  // /stt
  await sameAsBefore('/stt 보통 요청', sttReq({
    upstream: groq(goodGroq),
    expect: (b) => {
      const f = b.calls[0].form;
      assert.equal(b.calls.length, 1);
      assert.equal(f.model, 'whisper-large-v3-turbo');
      assert.equal(f.language, 'ko');
      assert.ok(f.prompt.indexOf('골프 레슨입니다.') === 0, '골프 기본 힌트가 그대로 나감');
      assert.deepEqual(b.r.json, { text: '자 어드레스 다시 잡고 백스윙 천천히' });
      assert.equal(b.env.BUCKET.first('__meta/stt/').n, 1);
    },
  }));
  await sameAsBefore('/stt X-STT-Prompt 힌트', sttReq({
    headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4', 'X-STT-Prompt': encodeURIComponent('아이언 7번, 드로우 구질 연습') },
    upstream: groq(goodGroq),
    expect: (b) => { assert.equal(b.calls[0].form.prompt, '아이언 7번, 드로우 구질 연습'); },
  }));
  await sameAsBefore('/stt 깨진 힌트 헤더', sttReq({ headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4', 'X-STT-Prompt': '%E0%A4%A' }, upstream: groq(goodGroq) }));
  await sameAsBefore('/stt 빈 본문 → 400 (준비 확인)', sttReq({
    body: () => new Uint8Array(0),
    expect: (b) => { assert.equal(b.r.status, 400); assert.deepEqual(b.r.json, { error: 'empty audio' }); assert.equal(b.env.BUCKET.keys('__meta/').length, 0); },
  }));
  await sameAsBefore('/stt 조각 전부 걸러짐 → 원문 되돌리기 유지', sttReq({
    upstream: groq({ text: '시청해 주셔서 감사합니다', segments: [seg(' 감사합니다 감사합니다 감사합니다', 0.2, -0.4, 3.1), seg(' 시청해 주셔서 감사합니다', 0.9, -0.9, 1.1)] }),
    expect: (b) => { assert.deepEqual(b.r.json, { text: '시청해 주셔서 감사합니다' }); },
  }));
  await sameAsBefore('/stt 일부 조각만 걸러짐', sttReq({ upstream: groq({ text: 'a b', segments: [seg(' 그립 다시', 0.01, -0.2, 1.1), seg(' 잡음', 0.3, -1.3, 1.2)] }) }));
  await sameAsBefore('/stt segments 없는 응답', sttReq({ upstream: groq({ text: ' 원문 그대로 ' }) }));
  await sameAsBefore('/stt Groq 429 → 502', sttReq({
    upstream: groq({ error: { message: 'Rate limit reached' } }, 429),
    expect: (b) => { assert.equal(b.r.status, 502); assert.equal(b.r.json.error, 'groq 429'); assert.equal(b.calls.length, 1); },
  }));
  await sameAsBefore('/stt Groq 429 + retry-after 도 골프는 예전 그대로 502', sttReq({
    upstream: () => [{ match: 'api.groq.com', reply: () => new Response('{"error":{"message":"Rate limit reached"}}', { status: 429, headers: { 'retry-after': '37' } }) }],
    expect: (b) => { assert.equal(b.r.status, 502); assert.equal(b.r.headers['retry-after'], undefined); },
  }));
  await sameAsBefore('/stt Groq 500', sttReq({ upstream: groq('upstream exploded', 500) }));
  await sameAsBefore('/stt Groq 연결 실패 → 502', sttReq({ upstream: () => [{ match: 'api.groq.com', reply: () => { throw new TypeError('fetch failed'); } }] }));
  await sameAsBefore('/stt Groq 200 인데 JSON 아님', sttReq({ upstream: groq('not json at all') }));
  await sameAsBefore('/stt verbose_json 거부(400) → json 재시도', sttReq({
    upstream: () => [{ match: 'api.groq.com', reply: (rec, i) => (i === 0 ? jsonRes({ error: { message: 'response_format verbose_json is not supported' } }, 400) : jsonRes({ text: '재시도 결과' })) }],
    expect: (b) => { assert.equal(b.calls.length, 2); assert.equal(b.calls[1].form.response_format, 'json'); },
  }));
  await sameAsBefore('/stt 인증 없음 → 401', sttReq({ headers: { 'Content-Type': 'audio/mp4' } }));
  await sameAsBefore('/stt 틀린 열쇠 → 401', sttReq({ headers: { 'X-API-Key': 'wrong-key', 'Content-Type': 'audio/mp4' } }));
  await sameAsBefore('/stt GET → 405', { method: 'GET', path: '/stt' });
  await sameAsBefore('/stt Groq 열쇠 없음 → 501', sttReq({ env: { GROQ_API_KEY: undefined } }));
  await sameAsBefore('/stt Groq 열쇠 없음 + ElevenLabs 열쇠만 있어도 골프는 501', sttReq({ env: { GROQ_API_KEY: undefined, ELEVENLABS_API_KEY: EL } }));
  await sameAsBefore('/stt ElevenLabs 열쇠가 있어도 골프는 Groq turbo 로만', sttReq({
    env: { ELEVENLABS_API_KEY: EL }, upstream: groq(goodGroq),
    expect: (b) => { assert.equal(b.calls.length, 1); assert.ok(b.calls[0].url.indexOf('api.groq.com') !== -1); },
  }));
  await sameAsBefore('/stt 하루 상한 0 → 429', sttReq({ env: { STT_DAILY_CAP: '0' }, expect: (b) => { assert.equal(b.r.status, 429); assert.ok(b.r.headers['retry-after']); } }));
  await sameAsBefore('/stt Content-Type webm', sttReq({ headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/webm;codecs=opus' }, upstream: groq(goodGroq) }));
  await sameAsBefore('/stt Content-Type octet-stream', sttReq({ headers: { 'X-API-Key': KEY, 'Content-Type': 'application/octet-stream' }, upstream: groq(goodGroq) }));
  await sameAsBefore('/stt mp4 내용 + webm 이라고 보냄(골프는 머리글을 보지 않음)', sttReq({
    headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/webm' }, body: M4A, upstream: groq(goodGroq),
    expect: (b) => { assert.equal(b.calls[0].form.file.name, 'rec.webm'); assert.equal(b.calls[0].form.file.type, 'audio/webm'); },
  }));
  await sameAsBefore('/stt 다른 쿼리(?app=golf&v=2&eng=groq)는 기존 길', sttReq({
    path: '/stt?app=golf&v=2&eng=groq', upstream: groq(goodGroq),
    expect: (b) => { assert.equal(b.calls[0].form.model, 'whisper-large-v3-turbo'); assert.deepEqual(Object.keys(b.r.json), ['text']); },
  }));

  // /claude
  await sameAsBefore('/claude 골프 기본 모양', claudeReq(golfBody(), {
    expect: (b) => {
      const c = b.calls[0];
      assert.deepEqual(Object.keys(c.headers).sort(), ['anthropic-version', 'content-type', 'x-api-key']);
      assert.deepEqual(c.json, { model: 'claude-haiku-4-5', max_tokens: 2600, messages: golfBody().messages, system: GOLF_SYS });
      assert.equal(b.r.json.content[0].text, '## 요약');
      assert.equal(b.env.BUCKET.first('__meta/ai/').n, 1);
      assert.equal(b.env.BUCKET.keys('__meta/ai-pt/').length, 0);
    },
  }));
  await sameAsBefore('/claude haiku-4-5 + temperature + 미리 채운 답 + 그 밖의 필드', claudeReq({
    model: 'claude-haiku-4-5', max_tokens: 4096, temperature: 0.2, stop_sequences: ['\n\n끝'],
    system: '당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다.',
    messages: [{ role: 'user', content: '{}' }, { role: 'assistant', content: '{' }],
    output_config: { effort: 'high', format: { type: 'json_schema', schema: { type: 'object' } } },
    thinking: { type: 'adaptive' }, fallbacks: 'default', metadata: { a: 1 }, app: 'pt', stream: true, tools: [],
  }, {
    expect: (b) => {
      const j = b.calls[0].json;
      assert.deepEqual(Object.keys(j).sort(), ['max_tokens', 'messages', 'model', 'stop_sequences', 'system', 'temperature']);
      assert.equal(j.temperature, 0.2);
      assert.equal(j.messages[1].role, 'assistant');
      assert.equal(b.calls[0].headers['anthropic-beta'], undefined);
    },
  }));
  // stream:true 를 넣어 보내도 기존 길은 무시한다: 나가는 본문·돌아오는 응답이 예전과 같음 (골프 요청 / 지금 PT 앱 요청)
  await sameAsBefore('/claude 골프 요청 + stream:true (기존 길은 무시)', claudeReq(golfBody({ stream: true, temperature: 0.3 }), {
    expect: (b) => {
      assert.equal('stream' in b.calls[0].json, false);
      assert.deepEqual(b.calls[0].json, { model: 'claude-haiku-4-5', max_tokens: 2600, messages: golfBody().messages, system: GOLF_SYS, temperature: 0.3 });
      assert.equal(b.r.headers['content-type'], 'application/json');
    },
  }));
  await sameAsBefore('/claude 맞는 PT 토큰 + haiku-4-5 + stream:true (기존 길은 무시)', claudeReq({
    model: 'claude-haiku-4-5', max_tokens: 4096, temperature: 0.2, stream: true, system: '당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다.',
    messages: [{ role: 'user', content: '{}' }, { role: 'assistant', content: '{' }],
  }, {
    prep: async (worker, env) => ({ 'X-PT-Token': await mintPtToken(worker, env, firstPtUser(newSource())) }),
    expect: (b) => {
      assert.deepEqual(Object.keys(b.calls[0].json).sort(), ['max_tokens', 'messages', 'model', 'system', 'temperature']);
      assert.equal(b.calls[0].json.messages.length, 2);
      assert.equal(b.env.BUCKET.first('__meta/ai/').n, 1); assert.equal(b.env.BUCKET.keys('__meta/ai-pt/').length, 0);
    },
  }));
  await sameAsBefore('/claude 모르는 모델 → 400', claudeReq(golfBody({ model: 'claude-sonnet-5-5' }), { expect: (b) => { assert.equal(b.r.status, 400); assert.equal(b.r.json.error, 'model not allowed'); assert.equal(b.calls.length, 0); } }));
  await sameAsBefore('/claude 새 모델 이름인데 PT 토큰 없음 → 예전과 같은 400', claudeReq(golfBody({ model: 'claude-opus-5-6' }), { expect: (b) => { assert.equal(b.r.status, 400); assert.equal(b.r.json.detail, '허용 모델: claude-haiku-4-5'); assert.equal(b.calls.length, 0); } }));
  await sameAsBefore('/claude max_tokens 9000 → 4096', claudeReq(golfBody({ max_tokens: 9000 }), { expect: (b) => { assert.equal(b.calls[0].json.max_tokens, 4096); } }));
  await sameAsBefore('/claude max_tokens 없음', claudeReq(golfBody({ max_tokens: undefined }), { expect: (b) => { assert.equal(b.calls[0].json.max_tokens, 4096); } }));
  await sameAsBefore('/claude max_tokens 0', claudeReq(golfBody({ max_tokens: 0 })));
  await sameAsBefore('/claude system 블록 + cache_control', claudeReq(golfBody({ system: [{ type: 'text', text: GOLF_SYS, cache_control: { type: 'ephemeral' } }] })));
  await sameAsBefore('/claude 글이 아닌 내용 → 400', claudeReq(golfBody({ messages: [{ role: 'user', content: [{ type: 'image', source: {} }] }] })));
  await sameAsBefore('/claude 깨진 JSON → 400', claudeReq('{not json'));
  await sameAsBefore('/claude 본문 300KB → 413', claudeReq(golfBody({ messages: [{ role: 'user', content: 'ㄱ'.repeat(110000) }] }), { expect: (b) => { assert.equal(b.r.status, 413); assert.equal(b.r.json.error, 'body too large (256KB max)'); assert.equal(b.calls.length, 0); } }));
  await sameAsBefore('/claude 본문 250KB 는 통과', claudeReq(golfBody({ messages: [{ role: 'user', content: 'a'.repeat(250 * 1024) }] }), { expect: (b) => { assert.equal(b.r.status, 200); } }));
  await sameAsBefore('/claude AI_MODELS 로 다른 모델 허용', claudeReq(golfBody({ model: 'claude-sonnet-5-5', temperature: 0.5 }), { env: { AI_MODELS: ' claude-sonnet-5-5 , claude-haiku-4-5 ' }, expect: (b) => { assert.equal(b.calls[0].json.temperature, 0.5); } }));
  await sameAsBefore('/claude AI_MODELS 에 새 모델 이름을 넣어도 토큰 없는 요청은 기존 길', claudeReq(golfBody({ model: 'claude-sonnet-5-6', temperature: 0.3 }), {
    env: { AI_MODELS: 'claude-haiku-4-5,claude-sonnet-5-6' },
    expect: (b) => { assert.equal(b.calls[0].json.temperature, 0.3); assert.equal(b.calls[0].json.fallbacks, undefined); assert.equal(b.env.BUCKET.first('__meta/ai/').n, 1); },
  }));
  await sameAsBefore('/claude Anthropic 429 그대로 전달', claudeReq(golfBody(), { upstream: () => [{ match: 'api.anthropic.com', reply: () => jsonRes({ type: 'error', error: { type: 'rate_limit_error', message: 'rate limited' } }, 429) }], expect: (b) => { assert.equal(b.r.status, 429); } }));
  await sameAsBefore('/claude Anthropic 400 그대로 전달(다시 보내지 않음)', claudeReq(golfBody(), { upstream: () => [{ match: 'api.anthropic.com', reply: () => jsonRes({ type: 'error', error: { type: 'invalid_request_error', message: 'bad' } }, 400) }], expect: (b) => { assert.equal(b.calls.length, 1); } }));
  await sameAsBefore('/claude Anthropic 연결 실패 → 502', claudeReq(golfBody(), { upstream: () => [{ match: 'api.anthropic.com', reply: () => { throw new TypeError('fetch failed'); } }] }));
  await sameAsBefore('/claude 생각 블록이 섞인 응답도 손대지 않고 그대로', claudeReq(golfBody(), { upstream: () => [{ match: 'api.anthropic.com', reply: () => jsonRes(antOk('claude-haiku-4-5-20251001', [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: '본문' }])) }], expect: (b) => { assert.equal(b.r.json.content.length, 2); assert.equal(b.r.json.stop_sequence, null); } }));
  await sameAsBefore('/claude 하루 상한 0 → 429', claudeReq(golfBody(), { env: { AI_DAILY_CAP: '0' } }));
  await sameAsBefore('/claude Anthropic 열쇠 없음 → 500', claudeReq(golfBody(), { env: { ANTHROPIC_API_KEY: undefined } }));
  await sameAsBefore('/claude 인증 없음 → 401', claudeReq(golfBody(), { headers: { 'Content-Type': 'application/json' } }));
  await sameAsBefore('/claude 엉터리 X-PT-Token + 기존 모델', claudeReq(golfBody(), { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': 'ptk1.bogus.bogus' } }));
  await sameAsBefore('/claude 엉터리 X-PT-Token + 새 모델 → 예전과 같은 400', claudeReq(golfBody({ model: 'claude-opus-5-6' }), { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': 'ptk1.bogus.bogus' }, expect: (b) => { assert.equal(b.r.status, 400); assert.equal(b.calls.length, 0); } }));
  const user = firstPtUser(newSource());
  await sameAsBefore('/claude 지금 PT 앱(1.7.3) 모양: 맞는 PT 토큰 + haiku-4-5 + 미리 채운 답', claudeReq({
    model: 'claude-haiku-4-5', max_tokens: 4096, temperature: 0.2, system: '당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다.',
    messages: [{ role: 'user', content: '{}' }, { role: 'assistant', content: '{' }],
  }, {
    prep: async (worker, env) => ({ 'X-PT-Token': await mintPtToken(worker, env, user) }),
    expect: (b, a) => {
      assert.equal(b.calls[0].json.messages.length, 2);
      assert.equal(a.env.BUCKET.first('__meta/aiuse/').apps.pt.n, 1);
      const u = b.env.BUCKET.first('__meta/aiuse/');
      assert.equal(u.users[user].n, 1);
      assert.equal(u.apps.pt.usd, 0.002);   // 덧붙은 칸: 1000×$1 + 200×$5 (100만 토큰당)
    },
  }));

  // 그 밖의 길
  for (const p of ['/stt', '/claude', '/__ver', '/rec/x.m4a']) {
    await sameAsBefore('OPTIONS ' + p, { method: 'OPTIONS', path: p, headers: { Origin: 'https://app.example.test', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-api-key,x-stt-prompt' }, expect: (b) => {
      assert.equal(b.r.headers['access-control-allow-origin'], '*');
      assert.equal(b.r.headers['access-control-allow-headers'], 'Content-Type, X-API-Key, X-STT-Prompt, X-Staff-Token, X-Admin-Key, X-PT-Token, Range');
      assert.equal(b.r.headers['access-control-allow-methods'], 'GET, PUT, POST, DELETE, OPTIONS');
    } });
  }
  await sameAsBefore('PUT 녹음 조각 → 200', { method: 'PUT', path: '/rec/bay1_1766400000000_3.m4a', headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, body: () => audio(64) });
  await sameAsBefore('PUT 허용되지 않은 경로', { method: 'PUT', path: '/pta/abc/def.m4a', headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, body: () => audio(64) });
  await sameAsBefore('GET 없는 파일', { method: 'GET', path: '/bay1/tm_bay1_1766400000_scene.mp4' });
  await sameAsBefore('GET __meta 는 막힘', { method: 'GET', path: '/__meta/stt/2026-12-22' });
  await sameAsBefore('POST /db 꺼짐 → 410', { method: 'POST', path: '/db', headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'upsert', table: 'members', rows: [] }) });
  await sameAsBefore('GET /__list', { method: 'GET', path: '/__list', headers: { 'X-API-Key': KEY } });
  await t('골프 앱의 저장소 목록: 공용 열쇠로는 골프 앱의 파일만 보이고, 관리자에게는 모두 보인다', async () => {
    const worker = await loadNew(), env = baseEnv(), B = env.BUCKET, H = { 'X-API-Key': KEY }, put = (k) => B.put(k, 'x'), hidden = /^(?:__|pt[rmi]\/)/;
    const golf = ['bay1/tm_bay1_1766400000000_scene.mp4', 'bay2/a_fo.mp4', 'hb/bay1.json', 'logo.png', 'orig/x.mov', 'ptx.json', 'rec/bay1_1766400000000_3.m4a']; for (const k of golf) await put(k);
    for (let i = 0; i < 2300; i++) await put('ptm/TokTokTok0123456/s_1/e' + i + '.jpg'); for (const k of ['ptr/AbCdEfGhIjKlMnOpQrStUv.json', 'pti/AbCdEfGhIjKlMnOpQrStUv.json', '__meta/ptib.json', '__live/open/x']) await put(k);
    // 골프 앱이 하는 대로 끝까지 읽는다(js/app_handlers.js 의 스토리지 진단)
    const all = async (h, q, e) => { const got = []; let c = null, n = 0; do { const r = await call(worker, e || env, 'GET', '/__list?' + (q || '') + (c ? '&cursor=' + encodeURIComponent(c) : ''), { headers: h }); assert.equal(r.status, 200); if (h === H) assert.ok(!hidden.test(r.json.cursor || ''), '다음 장을 가리키는 값에도 이름이 없다'); r.json.objects.forEach((o) => got.push(o.key)); c = r.json.cursor; n++; } while (c && n < 60); return got; };
    assert.deepEqual(await all(H), golf); assert.deepEqual(await all(H, 'prefix=p'), ['ptx.json']); assert.deepEqual(await all(H, 'prefix=bay'), golf.slice(0, 2));
    for (const p of ['ptr/', 'ptm/', 'ptm/Tok', 'pti/', '__meta/', '__live/']) { const r = await call(worker, env, 'GET', '/__list?prefix=' + encodeURIComponent(p), { headers: H }); assert.equal(r.status, 401, p); assert.equal(r.text.indexOf('AbCd'), -1); }
    const E = { ...env, ADMIN_KEY: 'admin-key-for-test' }, boss = await all({ 'X-Admin-Key': 'admin-key-for-test' }, '', E); assert.equal(boss.length, B.keys().length - 1); assert.ok(boss.includes('ptr/AbCdEfGhIjKlMnOpQrStUv.json') && !boss.some((k) => /^__live/.test(k)));
    assert.equal((await call(worker, E, 'GET', '/__list', { headers: H })).status, 401, '관리자 열쇠를 넣으면 공용 열쇠로는 열리지 않는다(예전 그대로)');
  });
  await sameAsBefore('POST /pt-auth ping', { method: 'POST', path: '/pt-auth', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'ping' }) });
  await sameAsBefore('GET /pt-usage 인증 없음', { method: 'GET', path: '/pt-usage' });
  await sameAsBefore('GET /pt-ib 인증 없음', { method: 'GET', path: '/pt-ib' });
}

// ───────────────────────── 2. PT 받아쓰기 새 길 ─────────────────────────
const W = (text, start, end, speaker) => ({ text, start, end, type: 'word', speaker_id: speaker, logprob: -0.1 });
const SP = (start, speaker) => ({ text: ' ', start, end: start, type: 'spacing', speaker_id: speaker });
const scribeOk = () => ({
  language_code: 'kor', language_probability: 0.99, audio_duration_secs: 12.34,
  text: '자 스쿼트 15개 갑니다 (음악) 네 알겠습니다 좋아요',
  words: [
    W('자', 0.12, 0.3, 'speaker_0'), SP(0.3, 'speaker_0'), W('스쿼트', 0.35, 0.9, 'speaker_0'), SP(0.9, 'speaker_0'),
    W('15개', 1.0, 1.4, 'speaker_0'), SP(1.4, 'speaker_0'), W('갑니다', 1.5, 2.04, 'speaker_0'), SP(2.04, 'speaker_0'),
    { text: '(음악)', start: 2.5, end: 4.0, type: 'audio_event', speaker_id: 'speaker_0' }, SP(4.0, 'speaker_0'),
    W('네', 5.0, 5.2, 'speaker_1'), SP(5.2, 'speaker_1'), W('알겠습니다', 5.3, 6.16, 'speaker_1'), SP(6.16, 'speaker_1'),
    { text: '(음악)', start: 6.5, end: 7.0, type: 'audio_event', speaker_id: 'speaker_1' },
    W('좋아요', 8.0, 8.55, 'speaker_0'),
  ],
});
const groqPtOk = () => ({ text: '런지 열두 개 하겠습니다 천천히 내려가세요', duration: 30.04, segments: [seg(' 런지 열두 개 하겠습니다', 0.01, -0.2, 1.2, 0.0, 3.26), seg(' 천천히 내려가세요', 0.02, -0.3, 1.0, 3.3, 6.0)] });
const elUrl = 'api.elevenlabs.io', groqUrl = 'api.groq.com';
// 가짜 시계로 시간 제한을 볼 때. spin = 밀린 일을 몇 바퀴 돌려 줌, until = 조건이 될 때까지 돌림(진짜 시간으로 20초까지: 로그인 확인 같은 진짜 일이 끼어 있다)
const spin = async (n) => { for (let i = 0; i < (n || 30); i++) await new Promise((r) => setImmediate(r)); };
const until = async (cond, what) => { for (const end = performance.now() + 20000; performance.now() < end;) { if (cond()) return; await new Promise((r) => setImmediate(r)); } throw new Error('기다리다 끝남: ' + what); };
const PT_TOK = new Map();   // 저장소마다 한 번만 로그인한다
// 시계를 속이기 전에 로그인까지 마쳐 둔 서버(로그인에는 진짜 시간이 든다)
const ready = async (more) => { const worker = await loadNew(), envObj = { ...baseEnv(), ...more }; return { worker, envObj, login: await mintPtToken(worker, envObj, firstPtUser(newSource())) }; };
async function ptStt(o) {
  const worker = o.worker || await loadNew();
  const env = o.envObj || { ...baseEnv(), ...(o.env || {}) };
  // 유료 엔진은 로그인한 PT 앱만 쓴다 → 따로 말하지 않으면(login: false, 또는 값) 로그인한 트레이너로 보낸다
  if (o.login === undefined && !PT_TOK.has(env.BUCKET)) PT_TOK.set(env.BUCKET, await mintPtToken(worker, env, firstPtUser(newSource())));
  const tok = o.login === undefined ? PT_TOK.get(env.BUCKET) : o.login || '';
  const m = mockFetch(o.handlers || []);
  let r;
  try {
    r = await call(worker, env, o.method || 'POST', o.path || '/stt?app=pt&v=2', {
      headers: Object.assign({}, o.headers || { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4', 'X-STT-Prompt': encodeURIComponent('퍼스널 트레이닝 수업입니다. 랫풀다운, 스쿼트') }, tok ? { 'X-PT-Token': tok } : {}),
      body: o.body === undefined ? M4A() : o.body, cf: o.cf,
    });
  } finally { m.restore(); }
  return { r, calls: m.calls, env, el: m.calls.filter((c) => c.url.indexOf(elUrl) !== -1), groq: m.calls.filter((c) => c.url.indexOf(groqUrl) !== -1) };
}
const noSecrets = (text) => { for (const s of [KEY, GROQ, EL, ANT, ADMIN]) assert.equal(text.indexOf(s), -1, '응답에 열쇠 값이 들어 있음'); };

async function ptSttTests() {
  await t('PT stt: Scribe 정상 — 말한 사람별 turns, 소리 표시는 글에서 빠짐', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes(scribeOk()) }] });
    assert.equal(x.r.status, 200);
    assert.equal(x.calls.length, 1, 'Scribe 한 번만, Groq 는 부르지 않음');
    const c = x.el[0];
    assert.equal(c.url, 'https://api.elevenlabs.io/v1/speech-to-text');
    assert.equal(c.method, 'POST');
    assert.equal(c.headers['xi-api-key'], EL);
    assert.deepEqual(c.form, { model_id: 'scribe_v3', file: { name: 'rec.m4a', type: 'audio/mp4', size: 4000 }, language_code: 'ko', diarize: 'true', timestamps_granularity: 'word', tag_audio_events: 'true', numbers_format: 'digits' });
    assert.ok(c.signal, '시간 제한(AbortController)이 걸려 있음');
    const j = x.r.json;
    assert.equal(j.v, 2);
    assert.equal(j.engine, 'scribe_v3');
    assert.equal(j.dur, 12.3);
    assert.deepEqual(j.turns, [
      { s: 0.1, e: 2, sp: 0, t: '자 스쿼트 15개 갑니다' },
      { s: 5, e: 6.2, sp: 1, t: '네 알겠습니다' },
      { s: 8, e: 8.6, sp: 0, t: '좋아요' },
    ]);
    assert.equal(j.text, '자 스쿼트 15개 갑니다 네 알겠습니다 좋아요');
    assert.deepEqual(j.ev, ['음악']);
    assert.equal(j.kept, 3); assert.equal(j.dropped, 0);
    assert.equal(j.tried.length, 1); assert.equal(j.tried[0].e, 'scribe_v3'); assert.equal(j.tried[0].st, 200); assert.equal(typeof j.tried[0].ms, 'number');
    assert.equal(x.r.logs[0].eng, 'scribe_v3');
    assert.equal(x.r.headers['access-control-allow-origin'], '*');
    noSecrets(x.r.text);
  });
  await t('PT stt: Scribe words 없음 → text 한 덩어리(sp 없음), 빈 소리는 200 빈 글', async () => {
    const a = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ text: ' 데드리프트  40kg 5회 ', audio_duration_secs: 4 }) }] });
    assert.deepEqual(a.r.json.turns, [{ s: 0, e: 4, t: '데드리프트 40kg 5회' }]);
    assert.equal(a.r.json.text, '데드리프트 40kg 5회');
    const b = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ text: '', words: [], audio_duration_secs: 20 }) }] });
    assert.equal(b.r.status, 200); assert.equal(b.r.json.text, ''); assert.deepEqual(b.r.json.turns, []); assert.equal(b.r.json.engine, 'scribe_v3');
    assert.equal(b.calls.length, 1, '빈 글도 정상 결과 — 다음 엔진으로 넘어가지 않음');
    const c = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ text: '(음악)', words: [{ text: '(음악)', start: 0, end: 9, type: 'audio_event' }] }) }] });
    assert.equal(c.r.json.text, ''); assert.deepEqual(c.r.json.ev, ['음악']); assert.equal(c.r.json.dur, 9);
    const d = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ words: [W('플랭크', 1, 2, null), SP(2, null), W('30초', 2.1, 3, null)] }) }] });
    assert.deepEqual(d.r.json.turns, [{ s: 1, e: 3, t: '플랭크 30초' }], '말한 사람 정보가 없으면 sp 를 넣지 않음');
  });
  await t('PT stt: ElevenLabs 열쇠 없음 → Groq large-v3, prompt 칸 없음', async () => {
    const x = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    assert.equal(x.r.status, 200);
    assert.equal(x.calls.length, 1);
    const c = x.groq[0];
    assert.equal(c.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.equal(c.headers.authorization, 'Bearer ' + GROQ);
    assert.deepEqual(c.form, { file: { name: 'rec.m4a', type: 'audio/mp4', size: 4000 }, model: 'whisper-large-v3', language: 'ko', response_format: 'verbose_json', temperature: '0' });
    assert.equal('prompt' in c.form, false, '힌트 문장을 보내지 않음');
    assert.ok(c.signal);
    const j = x.r.json;
    assert.equal(j.engine, 'whisper-large-v3'); assert.equal(j.v, 2); assert.equal(j.dur, 30);
    assert.deepEqual(j.turns, [{ s: 0, e: 3.3, t: '런지 열두 개 하겠습니다' }, { s: 3.3, e: 6, t: '천천히 내려가세요' }]);
    assert.equal(j.text, '런지 열두 개 하겠습니다 천천히 내려가세요');
    assert.equal(j.kept, 2); assert.equal(j.dropped, 0); assert.deepEqual(j.ev, []);
  });
  await t('PT stt: eng=groq 이면 열쇠가 있어도 Scribe 로 보내지 않음', async () => {
    const x = await ptStt({ path: '/stt?app=pt&v=2&eng=groq', env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    assert.equal(x.r.status, 200); assert.equal(x.el.length, 0); assert.equal(x.groq.length, 1); assert.equal(x.r.json.engine, 'whisper-large-v3');
    const y = await ptStt({ path: '/stt?app=pt&eng=auto', env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes(scribeOk()) }] });
    assert.equal(y.r.json.engine, 'scribe_v3');
    const z = await ptStt({ path: '/stt?app=pt&eng=groq', env: { ELEVENLABS_API_KEY: EL, GROQ_API_KEY: undefined } });
    assert.equal(z.r.status, 501, 'Groq 열쇠가 없고 Scribe 는 쓰면 안 되는 요청 → 501'); assert.equal(z.calls.length, 0);
  });
  await t('PT 받아쓰기 비교(cmp): 고른 엔진 하나만 부르고, 실패해도 다른 엔진으로 넘어가지 않는다', async () => {
    const run = (id, st, env) => ptStt({ path: '/stt?app=pt&v=2&cmp=' + id, env: { ELEVENLABS_API_KEY: EL, ...env }, handlers: [{ match: elUrl, reply: () => (st ? jsonRes({ detail: { status: 'x', message: 'bad ' + EL } }, st) : jsonRes(scribeOk())) }, { match: groqUrl, reply: () => (st ? jsonRes({ error: { message: 'bad ' + GROQ } }, st) : jsonRes(groqPtOk())) }] });
    for (const [id, model] of [['turbo', 'whisper-large-v3-turbo'], ['large', 'whisper-large-v3'], ['scribe', 'scribe_v3']]) {
      const x = await run(id);
      assert.deepEqual([x.r.status, x.r.json.v, x.r.json.cmp, x.r.json.engine, x.calls.length], [200, 2, id, model, 1], id);
      assert.equal(x.calls[0].form.model || x.calls[0].form.model_id, model);
      assert.equal('prompt' in x.calls[0].form, false, '힌트 문장을 보내지 않음');
      assert.ok(x.r.json.text.length > 5 && x.r.json.turns.length && x.r.json.tried.length === 1);
      for (const st of [401, 429, 500]) {
        const y = await run(id, st);
        assert.deepEqual([y.r.status, y.r.json.error, y.r.json.cmp, y.calls.length, y.r.json.tried.map((a) => [a.e, a.st])], [502, 'stt-cmp-failed', id, 1, [[model, st]]], id + ' ' + st);
        noSecrets(y.r.text);
      }
    }
  });
  await t('PT stt: 업체에 남은 사용량이 없다는 답이면 tried 에 q 를 단다(인증 실패 본문은 그대로 싣지 않는다)', async () => {
    const x = await ptStt({ path: '/stt?app=pt&v=2&cmp=scribe', env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'quota_exceeded', message: 'This request exceeds your quota of 10000. You have 3 credits remaining' } }, 401) }] });
    assert.deepEqual([x.r.status, x.r.json.tried[0].st, x.r.json.tried[0].q, 'd' in x.r.json.tried[0]], [502, 401, 1, false]);
    const y = await ptStt({ path: '/stt?app=pt&v=2&cmp=large', handlers: [{ match: groqUrl, reply: () => jsonRes({ error: { message: 'Rate limit reached for model `whisper-large-v3` on seconds of audio per hour (ASPH)' } }, 429) }] });
    assert.deepEqual([y.r.json.tried[0].st, 'q' in y.r.json.tried[0]], [429, false], '잠깐 붐비는 것은 사용량이 없는 것과 다르다');
  });
  await t('PT 받아쓰기 비교(cmp): 모르는 이름·열쇠 없는 엔진은 501(업체를 부르지 않고 횟수도 세지 않는다), 횟수는 수업 받아쓰기와 따로, 엔진마다 센다', async () => {
    for (const [id, env] of [['nope', {}], ['', {}], ['constructor', {}], ['__proto__', {}], ['scribe', {}], ['large', { GROQ_API_KEY: undefined }]]) {
      const x = await ptStt({ path: '/stt?app=pt&v=2&cmp=' + encodeURIComponent(id), env });
      assert.deepEqual([x.r.status, x.r.json.error, x.calls.length, x.env.BUCKET.keys('__meta/stt').length], [501, 'stt-cmp-off', 0, 0], id);
    }
    const env = { ...baseEnv(), PT_STT_DAILY_CAP: '2' }, worker = await loadNew(), one = (p) => ptStt({ worker, envObj: env, path: p, handlers: [{ match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    assert.deepEqual([(await one('/stt?app=pt&v=2&cmp=turbo')).r.status, (await one('/stt?app=pt&v=2')).r.status, (await one('/stt?app=pt&v=2&cmp=large')).r.status, (await one('/stt?app=pt&v=2&cmp=large')).r.status, (await one('/stt?app=pt&v=2')).r.status, (await one('/stt?app=pt&v=2')).r.status], [200, 200, 200, 200, 200, 429], '비교가 수업의 하루 횟수를 줄이지 않는다');
    assert.deepEqual(['stt-cmp-turbo', 'stt-cmp-large', 'stt-pt'].map((k) => env.BUCKET.first('__meta/' + k + '/').n), [1, 2, 2]);
    // 일곱 엔진을 한꺼번에 불러도 서로 밀리지 않는다(R2 는 한 키에 1초 한 번만 쓸 수 있다). 엔진 하나는 하루 300번까지
    const day = env.BUCKET.keys('__meta/stt-cmp-large/')[0], w2 = await loadNew(); await env.BUCKET.put(day, JSON.stringify({ n: 300 }));
    const full = await ptStt({ worker: w2, envObj: env, path: '/stt?app=pt&v=2&cmp=large' }); assert.deepEqual([full.r.status, full.r.json.error, full.calls.length], [429, 'daily-cap', 0]);
    const no = await ptStt({ path: '/stt?app=pt&v=2&cmp=turbo', headers: { 'Content-Type': 'audio/mp4' }, login: '' });
    assert.deepEqual([no.r.status, no.calls.length], [401, 0], '열쇠도 PT 토큰도 없는 요청은 막힌다');
  });
  // ── 비교에 더한 엔진: Cloudflare(AI 바인딩), 구글(열쇠), OpenRouter 를 거치는 유료 셋(열쇠) ──
  const OR = 'test-openrouter-key', GEM = 'test-gemini-key', orUrl = 'openrouter.ai', gemUrl = 'generativelanguage.googleapis.com', B64 = Buffer.from(M4A()).toString('base64');
  const clean = (x) => { noSecrets(x.r.text); noSecrets(JSON.stringify(x.r.logs)); for (const k of [OR, GEM]) assert.equal((x.r.text + JSON.stringify(x.r.logs)).indexOf(k), -1, '열쇠 값이 새어 나감'); };
  const ai = (reply) => { const calls = []; return { calls, run: async (model, input, opt) => { const c = { model, input, opt }; if (input.audio && input.audio.body) c.bytes = new Uint8Array(await new Response(input.audio.body).arrayBuffer()); calls.push(c); return reply(c, calls.length - 1); } }; };
  const cfOk = () => ({ result: { text: '런지 열두 개', transcription_info: { duration: 30.04 }, segments: [seg(' 런지 열두 개', 0.01, -0.2, 1.2, 0, 3.26), seg(' 시청해 주셔서 감사합니다', 0.9, -0.9, 1.1, 4, 6)] }, success: true, errors: [] });
  await t('PT 받아쓰기 비교: Cloudflare — 녹음을 그대로 넘기고, 말소리 구간만 듣게 하고, 지어낸 조각은 거른다', async () => {
    const A = ai(() => jsonRes(cfOk())), x = await ptStt({ path: '/stt?app=pt&v=2&cmp=cf', env: { AI: A } });
    assert.deepEqual([x.r.status, x.r.json.cmp, x.r.json.engine, x.r.json.text, x.r.json.dur, x.r.json.dropped, x.calls.length], [200, 'cf', 'cf-whisper-large-v3-turbo', '런지 열두 개', 30, 1, 0]);
    const c = A.calls[0];
    assert.equal(A.calls.length, 1); assert.equal(c.model, '@cf/openai/whisper-large-v3-turbo');
    assert.deepEqual({ ...c.input, audio: c.input.audio.contentType }, { audio: 'audio/mp4', language: 'ko', vad_filter: true, condition_on_previous_text: false }, '힌트 문장(initial_prompt)을 보내지 않는다');
    assert.deepEqual([...c.bytes], [...M4A()], '받은 녹음 그대로');
    assert.equal(c.opt.returnRawResponse, true); assert.ok(c.opt.signal, '시간 제한이 걸려 있음');
    // 답을 풀어서 주는 런타임도 읽는다
    assert.equal((await ptStt({ path: '/stt?app=pt&v=2&cmp=cf', env: { AI: ai(() => cfOk().result) } })).r.json.text, '런지 열두 개');
    // 말이 없는 소리 → 빈 글(실패가 아니다)
    const e = await ptStt({ path: '/stt?app=pt&v=2&cmp=cf', env: { AI: ai(() => jsonRes({ result: { text: '', segments: [], transcription_info: { duration: 12 } } })) } });
    assert.deepEqual([e.r.status, e.r.json.text, e.r.json.turns], [200, '', []]);
  });
  await t('PT 받아쓰기 비교: Cloudflare 가 파일 모양을 받지 않으면 글자로 바꿔 한 번 더, 하루 무료 몫을 다 썼으면 그 한도를 알린다', async () => {
    const A = ai((c, i) => (i === 0 ? jsonRes({ errors: [{ message: 'AiError: Invalid input', code: 8001 }] }, 400) : jsonRes(cfOk()))), x = await ptStt({ path: '/stt?app=pt&v=2&cmp=cf', env: { AI: A } });
    assert.deepEqual([x.r.status, A.calls.length, A.calls[1].input.audio, x.r.json.tried.map((a) => a.st)], [200, 2, B64, [400, 200]]);
    const day = 'you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare\'s Workers Paid plan';
    const wants = [['429 답', () => jsonRes({ errors: [{ message: day, code: 3036 }] }, 429), { st: 429, lim: 'CFDAY:10000' }], ['오류로 던짐', () => { throw new Error('3036: ' + day); }, { st: 429, lim: 'CFDAY:10000' }],
      ['붐빔', () => { throw new Error('3040: Capacity temporarily exceeded, please try again.'); }, { st: 429, lim: undefined }], ['그 밖의 오류', () => { throw new Error('Internal error'); }, { st: 502, lim: undefined }], ['모양이 다른 답', () => jsonRes({ hello: 1 }), { st: 200, lim: undefined }]];
    for (const [why, reply, want] of wants) {
      const B = ai(reply), y = await ptStt({ path: '/stt?app=pt&v=2&cmp=cf', env: { AI: B } }), k = y.r.json.tried[0];
      assert.deepEqual([y.r.status, y.r.json.error, B.calls.length, { st: k.st, lim: k.lim }], [502, 'stt-cmp-failed', 1, want], why); clean(y);
    }
  });
  await t('PT 받아쓰기 비교: 구글 — 아이폰 녹음의 형식 이름을 바꾸고, 첫 길을 받지 않으면 다른 길로 한 번 더', async () => {
    const run = (reply) => ptStt({ path: '/stt?app=pt&v=2&cmp=gemini', env: { GEMINI_API_KEY: GEM }, handlers: [{ match: gemUrl, reply }] });
    const x = await run(() => jsonRes({ id: 'a', status: 'completed', steps: [{ type: 'user_input', content: [{ type: 'text', text: '보낸 말' }] }, { type: 'model_output', content: [{ type: 'text', text: '스쿼트 오십으로' }, { type: 'text', text: ' 네 세트 ' }] }] }));
    assert.deepEqual([x.r.status, x.r.json.engine, x.r.json.text, x.r.json.dur, x.calls.length], [200, 'gemini-transcribe-1', '스쿼트 오십으로 네 세트', null, 1]);
    assert.equal(x.calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/interactions'); assert.equal(x.calls[0].headers['x-goog-api-key'], GEM);
    assert.deepEqual(x.calls[0].json, { model: 'gemini-transcribe-1', store: false, input: [{ type: 'audio', data: B64, mime_type: 'audio/m4a' }], generation_config: { transcription_config: { language_codes: ['ko-KR'] } } });
    const y = await run((rec, i) => (i === 0 ? jsonRes({ error: { code: 400, message: 'Unknown name "store"', status: 'INVALID_ARGUMENT' } }, 400) : jsonRes({ candidates: [{ content: { parts: [{ text: '두 번째 길' }] } }, { content: { parts: [{ text: '다른 후보' }] } }] })));
    assert.deepEqual([y.r.status, y.r.json.text, y.calls.length], [200, '두 번째 길', 2]);
    assert.equal(y.calls[1].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-transcribe-1:generateContent');
    assert.deepEqual(y.calls[1].json, { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/m4a', data: B64 } }] }], generationConfig: { audioTranscriptionConfig: { languageCodes: ['ko-KR'] } } });
    for (const [body, text] of [[{ output_text: '한 줄 글' }, '한 줄 글'], [{ outputs: [{ type: 'text', text: '가' }, { type: 'text', text: '나' }] }, '가 나'], [{ candidates: [{ content: { parts: [{ audioTranscription: { text: '전사 칸' } }] } }] }, '전사 칸'], [{ steps: [{ type: 'model_output', content: [] }] }, ''], [{ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '다 받아쓴 글' }] } }] }, '다 받아쓴 글']]) {
      const z = await run(() => jsonRes(body)); assert.deepEqual([z.r.status, z.r.json.text], [200, text], JSON.stringify(body));
    }
    // 모르는 모양이나 끝까지 받아쓰지 못한 답이면 빈 글이 아니라 실패로 알린다
    for (const body of [{ hello: 1 }, { status: 'failed', steps: [] }, { status: 'incomplete', steps: [{ type: 'model_output', content: [{ type: 'text', text: '중간까지' }] }] }, { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '중간까지' }] } }] }]) { const w = await run(() => jsonRes(body)); assert.deepEqual([w.r.status, w.r.json.tried[0].err], [502, 'parse'], JSON.stringify(body)); }
  });
  await t('PT 받아쓰기 비교: 거절한 까닭(서버 나라·열쇠·전화번호 확인·학습 조건)을 표시하고, 그럴 때는 다시 부르지 않는다', async () => {
    const g = (body, st) => ptStt({ path: '/stt?app=pt&v=2&cmp=gemini', cf: { colo: 'HKG', country: 'KR' }, env: { GEMINI_API_KEY: GEM }, handlers: [{ match: gemUrl, reply: () => jsonRes(body, st) }] });
    const o = (id, body, st) => ptStt({ path: '/stt?app=pt&v=2&cmp=' + id, env: { OPENROUTER_API_KEY: OR }, handlers: [{ match: orUrl, reply: () => jsonRes(body, st) }] });
    const rows = [
      ['geo', await g({ error: { code: 400, message: 'User location is not supported for the API use.', status: 'FAILED_PRECONDITION' } }, 400)],
      ['key', await g({ error: { code: 400, message: 'API key not valid. Please pass a valid API key. ' + GEM, details: [{ reason: 'API_KEY_INVALID' }] } }, 400)],
      ['geo', await o('gpt', { error: { code: 'unsupported_country_region_territory', message: 'Country, region, or territory not supported' } }, 403)],
      ['phone', await o('gpt', { error: { code: 'verification_required', message: 'Please verify ' + OR } }, 403)],
      ['data', await o('gpt', { error: { message: 'No endpoints found matching your data policy (Paid model training)', code: 404 } }, 404)],
      ['data', await o('mai', { error: { message: 'No endpoints found matching your data policy (Zero data retention)', code: 404 } }, 404), 2],
    ];
    rows.forEach(([w, x, n = 1], i) => { assert.deepEqual([x.r.status, x.r.json.tried.length, x.r.json.tried[0].w, x.calls.length], [502, n, w, n], w + ' ' + i); clean(x); });
    // 열쇠는 맞는데 무료 계정이라 막은 것(401)을 '틀린 열쇠'로 알리지 않는다
    const free = await ptStt({ path: '/stt?app=pt&v=2&cmp=scribe', env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'detected_unusual_activity', message: 'Unusual activity detected. Free Tier usage disabled.' } }, 401) }] });
    assert.deepEqual([free.r.status, free.r.json.tried.length, free.r.json.tried[0].w, free.r.json.tried[0].d], [502, 1, 'free', undefined]);
    assert.equal(rows[0][1].r.json.at, 'HKG', '요청을 처리한 지점을 알려 앱이 까닭을 적는다'); assert.equal(rows[2][1].r.json.at, '');
  });
  await t('PT 받아쓰기 비교: 유료 셋은 OpenRouter 열쇠 하나로 부르고, 학습에 쓰지 않는 곳으로만 보낸다', async () => {
    const run = (id, reply, env) => ptStt({ path: '/stt?app=pt&v=2&cmp=' + id, env: { OPENROUTER_API_KEY: OR, ...env }, handlers: [{ match: orUrl, reply }, { match: elUrl, reply: () => jsonRes(scribeOk()) }] });
    for (const [id, model] of [['mai', 'microsoft/mai-transcribe-2.5'], ['gpt', 'openai/gpt-transcribe'], ['scribe', 'elevenlabs/scribe-v3']]) {
      const x = await run(id, () => jsonRes({ text: ' 스쿼트  오십으로 네 세트 ', usage: { seconds: 12.34, cost: 0.0003 } })), c = x.calls[0];
      assert.deepEqual([x.r.status, x.r.json.cmp, x.r.json.engine, x.r.json.text, x.r.json.dur, x.r.json.usd, x.calls.length], [200, id, model, '스쿼트 오십으로 네 세트', 12.3, 0.0003, 1], id);
      assert.equal(c.url, 'https://openrouter.ai/api/v1/audio/transcriptions'); assert.equal(c.headers.authorization, 'Bearer ' + OR);
      assert.deepEqual(c.form, { model, file: { name: 'rec.m4a', type: 'audio/mp4', size: 4000 }, language: 'ko', response_format: 'json', provider: { gpt: '{"data_collection":"deny"}', mai: '{"data_collection":"deny","zdr":true}', scribe: '{"data_collection":"deny","zdr":true,"options":{"elevenlabs":{"tag_audio_events":false}}}' }[id] }, id + ' 힌트 문장 없음, 소리를 남기지 않는 곳이 있으면 그곳으로만');
      assert.ok(c.signal); clean(x);
    }
    assert.equal((await run('scribe', () => jsonRes({ text: 'x' }), { ELEVENLABS_API_KEY: EL })).r.json.engine, 'scribe_v3', 'ElevenLabs 열쇠가 있으면 거치지 않고 바로');
    const pay = await run('mai', () => jsonRes({ error: { code: 402, message: 'Insufficient credits. Add more using https://openrouter.ai/settings/credits' } }, 402));
    assert.deepEqual([pay.r.status, pay.r.json.tried[0].st, pay.r.json.tried[0].q], [502, 402, 1], '잔액이 없음');
    const bad = await run('mai', () => jsonRes({ error: { code: 400, message: 'Unsupported file format: could not decode audio' } }, 400));
    assert.deepEqual([bad.r.json.tried[0].st, bad.r.json.tried[0].bad], [400, 1], '형식을 못 읽는다는 답은 앱이 다른 형식으로 다시 보낼 수 있게 표시한다');
    assert.equal((await run('gpt', () => jsonRes({ ok: 1 }))).r.json.tried[0].err, 'parse', '200 인데 글이 없으면 실패');
    { let n = 0; const x = await run('mai', () => (++n === 1 ? jsonRes({ error: { code: 400, message: 'Invalid multipart body' } }, 400) : jsonRes({ text: '스쿼트 갈게요', usage: { cost: 0.001 } }))), j = JSON.parse(x.calls[1].bodyText);
      assert.deepEqual([x.r.status, x.r.json.text, x.calls.length, x.calls[1].headers['content-type'], j.input_audio.format, Buffer.from(j.input_audio.data, 'base64').equals(Buffer.from(M4A()))], [200, '스쿼트 갈게요', 2, 'application/json', 'm4a', true], '파일로 보내는 모양을 받지 않으면 소리를 글자로 바꿔 JSON 으로 한 번 더');
      delete j.input_audio; assert.deepEqual(j, { model: 'microsoft/mai-transcribe-2.5', language: 'ko', response_format: 'json', provider: { data_collection: 'deny', zdr: true } }); }
    { const x = await run('gpt', () => jsonRes({ error: { code: 400, message: 'nope' } }, 400)); assert.deepEqual([x.r.status, x.calls.length], [502, 2], '두 모양을 다 거절하면 그만둔다'); }
    { const x = await run('mai', () => jsonRes({ text: '', error: { message: 'Provider returned 524', code: 524 } })); assert.deepEqual([x.r.status, x.r.json.tried.length, x.r.json.tried[0].st, x.r.json.tried[0].d.includes('524')], [502, 1, 524, true], '업체의 실패를 200 으로 전해도 빈 글로 보지 않는다'); }
    { let n = 0; const x = await run('scribe', () => (++n === 1 ? jsonRes({ error: { message: 'No endpoints found matching your data policy (Zero data retention). Configure: https://openrouter.ai/settings/privacy', code: 404 } }, 404) : jsonRes({ text: '스쿼트 갈게요', usage: { seconds: 3 } })));
      assert.deepEqual([x.r.status, x.r.json.text, x.calls.map((c) => JSON.parse(c.form.provider).zdr || false), x.calls.every((c) => JSON.parse(c.form.provider).data_collection === 'deny')], [200, '스쿼트 갈게요', [true, false], true], '남기지 않는 곳이 없다는 답이면 학습에 쓰지 않는 곳까지 넓혀 한 번 더'); }
    assert.equal((await run('gpt', () => { throw new TypeError('fetch failed'); })).r.json.tried[0].err, 'network');
  });
  await t('PT 받아쓰기 비교: 답이 없는 엔진은 45초에 끊는다', async () => {
    let n = 0; const stuck = (rec) => { n++; return hang(rec); };
    for (const [id, env] of [['cf', { AI: { run: () => { n++; return new Promise(() => { }); } } }], ['gemini', { GEMINI_API_KEY: GEM }], ['mai', { OPENROUTER_API_KEY: OR }]]) {
      const on = await ready(env), clock = fakeTimers();
      try {
        let done = null; n = 0;
        ptStt({ ...on, path: '/stt?app=pt&v=2&cmp=' + id, handlers: [{ match: gemUrl, reply: stuck }, { match: orUrl, reply: stuck }] }).then((x) => { done = x; });
        await until(() => n === 1, id + ' 호출');
        clock.tick(44000); await spin(60);
        assert.equal(done, null, id + ' 아직 기다림');
        clock.tick(1500); await until(() => done, id + ' 끝');
        assert.deepEqual([done.r.status, done.r.json.tried.map((a) => [a.st, a.err])], [502, [[0, 'timeout']]], id);
      } finally { clock.restore(); }
    }
  });
  await t('PT stt: eng= 로 엔진을 정해 보내면 적힌 차례대로 그 엔진만 부른다 (동의서에 없는 업체로는 보내지 않는다)', async () => {
    const env = { ELEVENLABS_API_KEY: EL, OPENROUTER_API_KEY: OR, GEMINI_API_KEY: GEM }, okAll = [{ match: elUrl, reply: () => jsonRes(scribeOk()) }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }, { match: orUrl, reply: () => jsonRes({ text: '거쳐 온 글' }) }, { match: gemUrl, reply: () => jsonRes({ output_text: '구글 글' }) }];
    const go = (eng, o) => ptStt({ path: '/stt?app=pt&v=2&eng=' + eng, env: { ...env, ...(o || {}).env }, handlers: (o || {}).handlers || okAll });
    assert.deepEqual([(await go('mai')).r.json.engine, (await go('large')).r.json.engine, (await go('gemini,mai')).r.json.engine, (await go('CF,Turbo')).r.json.engine], ['microsoft/mai-transcribe-2.5', 'whisper-large-v3', 'gemini-transcribe-1', 'whisper-large-v3-turbo'], '없는 엔진(cf)은 건너뛴다');
    // 앞 엔진이 실패하면 적힌 다음 엔진으로, 적히지 않은 엔진으로는 가지 않는다
    const a = await go('mai,large', { handlers: [{ match: orUrl, reply: () => jsonRes({ error: { message: 'Provider returned error' } }, 502) }, ...okAll.filter((h) => h.match !== orUrl)] });
    assert.deepEqual([a.r.status, a.r.json.engine, a.r.json.tried.map((k) => [k.e, k.st])], [200, 'whisper-large-v3', [['microsoft/mai-transcribe-2.5', 502], ['whisper-large-v3', 200]]]);
    const b = await go('mai', { handlers: [{ match: orUrl, reply: () => jsonRes({ error: { message: 'Provider returned error' } }, 502) }, ...okAll.filter((h) => h.match !== orUrl)] });
    assert.deepEqual([b.r.status, b.r.json.error, b.calls.length], [503, 'stt-upstream-busy', 1], '하나만 적었으면 그 하나만');
    // 모르는 이름, 이 서버에 없는 엔진만 적혀 있으면 Groq (Scribe 로는 보내지 않는다)
    for (const eng of ['nope', 'cf', 'constructor', '__proto__', ',,']) { const x = await go(eng); assert.deepEqual([x.r.json.engine, x.el.length], ['whisper-large-v3', 0], eng); }
    assert.deepEqual([(await go('')).r.json.engine, (await go('auto')).r.json.engine], ['scribe_v3', 'scribe_v3'], '비었거나 auto 면 예전 차례 그대로');
    const n = await go('turbo,large,gemini,mai,gpt,scribe', { handlers: ['api', 'generativelanguage', 'openrouter'].map((m) => ({ match: m, reply: () => jsonRes({ error: { message: 'x' } }, 500) })) });
    assert.equal(new Set(n.r.json.tried.map((k) => k.e)).size, 4, '한 요청에 많아야 네 엔진');
    const none = await ptStt({ path: '/stt?app=pt&eng=cf', env: { GROQ_API_KEY: undefined, ELEVENLABS_API_KEY: EL } });
    assert.deepEqual([none.r.status, none.calls.length], [501, 0]);
    // 폰의 녹음 형식을 모르는 엔진 하나가 못 읽는다고 한 것으로는 녹음을 버리게(422) 하지 않는다. 본래 읽는 엔진(Groq·ElevenLabs)도 못 읽는다고 해야 422
    const unread = (m, body) => ({ match: m, reply: () => jsonRes(body, 400) }), mai = unread(orUrl, { error: { message: 'Invalid or unsupported audio format' } }), gq = unread(groqUrl, { error: { message: 'could not process file - is it a valid media file?' } });
    const one = await go('mai', { handlers: [mai] }), two = await go('mai,large', { handlers: [mai, gq] });
    assert.deepEqual([one.r.status, one.r.json.error, one.r.json.tried.every((k) => k.bad === 1), two.r.status, two.r.json.error], [502, 'stt-upstream', true, 422, 'stt-bad-audio']);
  });
  await t('PT stt: 업체가 밝힌 한도(lim)와 하루 요청 한도(rd)를 앱에 알린다', async () => {
    const lim = (name, n, h) => new Response(JSON.stringify({ error: { message: 'Rate limit reached for model `whisper-large-v3` in organization `org_01abc` service tier `on_demand` on seconds of audio per hour (' + name + '): Limit ' + n + ', Used 1790, Requested 20. Please try again in 6m0s.' } }), { status: 429, headers: h || {} });
    for (const [name, n] of [['ASPH', 1800], ['ASPD', 7200], ['RPD', 100], ['RPM', 10]]) {
      const x = await ptStt({ handlers: [{ match: groqUrl, reply: () => lim(name, n, { 'retry-after': '360', 'x-ratelimit-limit-requests': '100' }) }] });
      assert.deepEqual([x.r.status, x.r.json.lim, x.r.json.retry, x.r.json.tried[0].rd], [503, name + ':' + n, 360, 100], name);
    }
    assert.equal((await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes('busy', 503) }] })).r.json.lim, '', '한도 때문이 아니면 비운다');
    const ok = await ptStt({ path: '/stt?app=pt&v=2&cmp=large', handlers: [{ match: groqUrl, reply: () => new Response(JSON.stringify(groqPtOk()), { status: 200, headers: { 'x-ratelimit-limit-requests': '2000' } }) }] });
    assert.deepEqual([ok.r.status, ok.r.json.tried[0].rd], [200, 2000], '성공한 답에도 하루 한도가 실린다');
  });
  await t('PT stt: Scribe 401 → 바로 Groq', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'invalid_api_key', message: 'Invalid API key ' + EL } }, 401) }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    assert.equal(x.r.status, 200); assert.equal(x.el.length, 1); assert.equal(x.groq.length, 1);
    assert.equal(x.r.json.engine, 'whisper-large-v3');
    assert.deepEqual(x.r.json.tried.map((a) => [a.e, a.st]), [['scribe_v3', 401], ['whisper-large-v3', 200]]);
    noSecrets(x.r.text);
  });
  await t('PT stt: Scribe 422 → 최소 요청으로 다시 → 성공', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: (rec, i) => (i === 0 ? jsonRes({ detail: [{ loc: ['body', 'numbers_format'], msg: 'extra fields not permitted' }] }, 422) : jsonRes(scribeOk())) }] });
    assert.equal(x.r.status, 200); assert.equal(x.el.length, 2); assert.equal(x.groq.length, 0);
    assert.deepEqual(x.el[1].form, { model_id: 'scribe_v3', file: { name: 'rec.m4a', type: 'audio/mp4', size: 4000 }, language_code: 'ko' });
    assert.equal(x.r.json.engine, 'scribe_v3');
    assert.deepEqual(x.r.json.tried.map((a) => [a.e, a.st, a.min || 0]), [['scribe_v3', 422, 0], ['scribe_v3', 200, 1]]);
  });
  await t('PT stt: Scribe v3 가 없으면(404) v2 로', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: (rec) => (rec.form.model_id === 'scribe_v2' ? jsonRes(scribeOk()) : jsonRes({ detail: { status: 'model_not_found' } }, 404)) }] });
    assert.equal(x.r.json.engine, 'scribe_v2');
    assert.deepEqual(x.el.map((c) => c.form.model_id), ['scribe_v3', 'scribe_v3', 'scribe_v2']);
    // 비교에서는 옛 모델로 대신 받아쓰지 않는다: 화면의 이름은 v3 다
    const z = await ptStt({ path: '/stt?app=pt&v=2&cmp=scribe', env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: (rec) => (rec.form.model_id === 'scribe_v2' ? jsonRes(scribeOk()) : jsonRes({ detail: { status: 'model_not_found' } }, 404)) }] });
    assert.deepEqual([z.r.status, z.el.map((c) => c.form.model_id)], [502, ['scribe_v3', 'scribe_v3']]);
    assert.deepEqual(Object.keys(x.el[2].form), ['model_id', 'file', 'language_code']);
    const y = await ptStt({ env: { ELEVENLABS_API_KEY: EL, PT_SCRIBE_MODEL: 'scribe_v9' }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: 'no' }, 404) }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    assert.deepEqual(y.el.map((c) => c.form.model_id), ['scribe_v9', 'scribe_v9'], '모델을 직접 정했으면 v2·v1 로 내려가지 않음');
    assert.equal('numbers_format' in y.el[0].form, false);
    assert.equal(y.r.json.engine, 'whisper-large-v3');
  });
  await t('PT stt: Scribe 시간 초과(30초) → Groq', async () => {
    const on = await ready({ ELEVENLABS_API_KEY: EL }), clock = fakeTimers();
    try {
      let done = null, elN = 0;
      const p = ptStt({ ...on, handlers: [{ match: elUrl, reply: (rec) => { elN++; return hang(rec); } }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] }).then((x) => { done = x; });
      await until(() => elN === 1, 'Scribe 호출');
      clock.tick(29000); await spin();
      assert.equal(done, null, '29초에는 아직 기다림');
      clock.tick(1001);
      await p;
      assert.equal(done.r.status, 200);
      assert.equal(done.r.json.engine, 'whisper-large-v3');
      assert.equal(done.el.length, 1, '시간 초과 뒤 Scribe 를 다시 부르지 않음');
      assert.deepEqual(done.r.json.tried.map((a) => [a.e, a.st, a.err || '']), [['scribe_v3', 0, 'timeout'], ['whisper-large-v3', 200, '']]);
    } finally { clock.restore(); }
  });
  await t('PT stt: 모든 엔진이 답하지 않음 → 30초·20초·15초 뒤 차례로 포기 → 503', async () => {
    const on = await ready({ ELEVENLABS_API_KEY: EL }), clock = fakeTimers();
    try {
      let done = null, elN = 0, gN = 0;
      const p = ptStt({ ...on, handlers: [{ match: elUrl, reply: (rec) => { elN++; return hang(rec); } }, { match: groqUrl, reply: (rec) => { gN++; return hang(rec); } }] }).then((x) => { done = x; });
      await until(() => elN === 1, 'Scribe 호출');
      clock.tick(30001);
      await until(() => gN === 1, 'Groq large-v3 호출');
      clock.tick(19000); await spin();
      assert.equal(gN, 1, '19초에는 large-v3 를 아직 기다림');
      clock.tick(1001);
      await until(() => gN === 2, 'Groq turbo 호출');
      clock.tick(14000); await spin();
      assert.equal(done, null, '14초에는 turbo 를 아직 기다림');
      clock.tick(1001);
      await p;
      assert.equal(done.r.status, 503);
      assert.equal(done.r.json.error, 'stt-upstream-busy');
      assert.deepEqual(done.r.json.tried.map((a) => [a.e, a.st, a.err]), [['scribe_v3', 0, 'timeout'], ['whisper-large-v3', 0, 'timeout'], ['whisper-large-v3-turbo', 0, 'timeout']]);
    } finally { clock.restore(); }
  });
  await t('PT stt: 조각 전부 걸러짐 → 200 빈 글 (원문으로 되돌리지 않음)', async () => {
    const x = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ text: '랫풀다운 랫풀다운 랫풀다운 시청해 주셔서 감사합니다', duration: 300, segments: [seg(' 랫풀다운 랫풀다운 랫풀다운', 0.2, -0.4, 3.1), seg(' 시청해 주셔서 감사합니다', 0.9, -0.9, 1.1), seg(' 잡음', 0.3, -1.3, 1.2)] }) }] });
    assert.equal(x.r.status, 200);
    assert.equal(x.r.json.text, ''); assert.deepEqual(x.r.json.turns, []); assert.equal(x.r.json.kept, 0); assert.equal(x.r.json.dropped, 3);
    assert.equal(x.r.json.engine, 'whisper-large-v3'); assert.equal(x.calls.length, 1);
    const y = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ text: '헛소리', segments: [] }) }] });
    assert.equal(y.r.json.text, '', 'segments 가 빈 배열이어도 원문을 쓰지 않음');
    const z = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ text: 'a b', segments: [seg(' 레그프레스 80kg', 0.01, -0.2, 1.1, 2, 5), seg(' 잡음', 0.3, -1.3, 1.2, 5, 6)] }) }] });
    assert.equal(z.r.json.text, '레그프레스 80kg'); assert.equal(z.r.json.kept, 1); assert.equal(z.r.json.dropped, 1);
  });
  await t('PT stt: Groq verbose_json 거부(400) → json 재시도 → 글 한 덩어리', async () => {
    const x = await ptStt({ handlers: [{ match: groqUrl, reply: (rec, i) => (i === 0 ? jsonRes({ error: { message: 'response_format verbose_json is not supported' } }, 400) : jsonRes({ text: ' 힙쓰러스트 20회 ' })) }] });
    assert.equal(x.r.status, 200); assert.equal(x.groq.length, 2);
    assert.equal(x.groq[1].form.response_format, 'json'); assert.equal(x.groq[1].form.model, 'whisper-large-v3'); assert.equal('prompt' in x.groq[1].form, false);
    assert.equal(x.r.json.text, '힙쓰러스트 20회'); assert.deepEqual(x.r.json.turns, [{ s: 0, e: 0, t: '힙쓰러스트 20회' }]); assert.equal(x.r.json.dur, null);
  });
  await t('PT stt: large-v3 실패(500·JSON 아님) → turbo', async () => {
    const x = await ptStt({ handlers: [{ match: groqUrl, reply: (rec) => (rec.form.model === 'whisper-large-v3' ? jsonRes('boom', 500) : jsonRes(groqPtOk())) }] });
    assert.equal(x.r.status, 200); assert.equal(x.r.json.engine, 'whisper-large-v3-turbo');
    assert.deepEqual(x.groq.map((c) => c.form.model), ['whisper-large-v3', 'whisper-large-v3-turbo']);
    assert.equal('prompt' in x.groq[1].form, false);
    const y = await ptStt({ handlers: [{ match: groqUrl, reply: (rec) => (rec.form.model === 'whisper-large-v3' ? jsonRes('<html>not json</html>') : jsonRes(groqPtOk())) }] });
    assert.equal(y.r.json.engine, 'whisper-large-v3-turbo'); assert.equal(y.r.json.tried[0].err, 'parse');
  });
  await t('PT stt: large-v3 가 429 면 골프 몫인 turbo 로 넘기지 않고 503 + retry-after 전달', async () => {
    const full = (ra) => new Response(JSON.stringify({ error: { message: 'Rate limit reached for model `whisper-large-v3` on seconds of audio per hour (ASPH)' } }), { status: 429, headers: ra == null ? {} : { 'retry-after': ra } });
    const run = (ra, o) => ptStt({ handlers: [{ match: groqUrl, reply: (rec) => (rec.form.model === 'whisper-large-v3' ? full(ra) : jsonRes(groqPtOk())) }], ...(o || {}) });
    const x = await run('37');
    assert.equal(x.r.status, 503); assert.equal(x.r.json.error, 'stt-upstream-busy');
    assert.deepEqual(x.groq.map((c) => c.form.model), ['whisper-large-v3'], 'turbo 는 부르지 않음');
    assert.equal(x.r.json.retry, 37); assert.equal(x.r.headers['retry-after'], '37');
    for (const [ra, want] of [['1', 1], ['3600', 3600], ['12.4', 13], [null, 120], ['0', 120], ['3601', 3600], ['79200', 3600], ['-5', 120], ['Wed, 21 Oct 2026 07:28:00 GMT', 120], ['', 120], ['1e2', 120]]) {
      const y = await run(ra);
      assert.equal(y.r.status, 503); assert.equal(y.r.json.retry, want, 'retry-after ' + ra); assert.equal(y.r.headers['retry-after'], String(want)); assert.equal(y.groq.length, 1);
    }
    // json 형식으로 다시 보낸 둘째 시도가 429 여도 마찬가지
    const z = await ptStt({ handlers: [{ match: groqUrl, reply: (rec, i) => (i === 0 ? jsonRes({ error: { message: 'response_format verbose_json is not supported' } }, 400) : full('9')) }] });
    assert.equal(z.r.status, 503); assert.equal(z.groq.length, 2); assert.equal(z.r.json.retry, 9); assert.ok(z.groq.every((c) => c.form.model === 'whisper-large-v3'));
    // Scribe 가 실패한 뒤에도 같은 규칙
    const s = await run('50', { env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: 'x' }, 500) }, { match: groqUrl, reply: () => full('50') }] });
    assert.deepEqual(s.r.json.tried.map((a) => [a.e, a.st]), [['scribe_v3', 500], ['whisper-large-v3', 429]]); assert.equal(s.r.json.retry, 50);
  });
  await t('PT stt: large-v3 가 다른 까닭으로 실패하면 turbo 를 부른다 (503·연결 실패·404·400 모델 없음)', async () => {
    const bad = { 503: () => jsonRes('busy', 503), net: () => { throw new TypeError('fetch failed'); }, 404: () => jsonRes({ error: { message: 'model not found' } }, 404), 400: () => jsonRes({ error: { message: 'model decommissioned' } }, 400) };
    for (const k of Object.keys(bad)) {
      const x = await ptStt({ handlers: [{ match: groqUrl, reply: (rec) => (rec.form.model === 'whisper-large-v3' ? bad[k]() : jsonRes(groqPtOk())) }] });
      assert.equal(x.r.status, 200, k); assert.equal(x.r.json.engine, 'whisper-large-v3-turbo', k);
      assert.deepEqual(x.groq.map((c) => c.form.model), ['whisper-large-v3', 'whisper-large-v3-turbo'], k);
    }
    const y = await ptStt({ handlers: [{ match: groqUrl, reply: (rec) => (rec.form.model === 'whisper-large-v3' ? jsonRes('boom', 500) : new Response('{}', { status: 429, headers: { 'retry-after': '20' } })) }] });
    assert.equal(y.r.status, 503); assert.equal(y.r.json.retry, 20, 'turbo 의 429 가 알려 준 시간도 전달');
    const onlyEl = await ptStt({ env: { ELEVENLABS_API_KEY: EL, GROQ_API_KEY: undefined }, handlers: [{ match: elUrl, reply: () => new Response('{}', { status: 429, headers: { 'retry-after': '15' } }) }] });
    assert.equal(onlyEl.r.status, 503); assert.equal(onlyEl.r.json.retry, 15);
  });
  await t('PT stt: 모든 엔진 429 → 503 stt-upstream-busy (retry 120)', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'too_many_concurrent_requests' } }, 429) }, { match: groqUrl, reply: () => jsonRes({ error: { message: 'Rate limit reached for ' + GROQ } }, 429) }] });
    assert.equal(x.r.status, 503);
    assert.equal(x.r.json.error, 'stt-upstream-busy'); assert.equal(x.r.json.retry, 120); assert.equal(x.r.headers['retry-after'], '120');
    assert.deepEqual(x.r.json.tried.map((a) => [a.e, a.st]), [['scribe_v3', 429], ['whisper-large-v3', 429]]);
    assert.equal(x.r.logs[0].e, 'stt-upstream-busy');
    assert.equal(x.r.logs[0].eng, 'scribe_v3:429,whisper-large-v3:429');
    noSecrets(x.r.text);
    for (const a of x.r.json.tried) assert.ok(!a.d || a.d.length <= 200);
    const org = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ error: { message: 'Rate limit reached in organization `org_01abcXYZ` on requests per minute' } }, 429) }] });
    assert.ok(org.r.json.tried[0].d.indexOf('org_***') !== -1); assert.equal(org.r.text.indexOf('org_01abcXYZ'), -1, '계정 표식도 내보내지 않음');
    const usr = await ptStt({ path: '/stt?app=pt&v=2&cmp=mai', env: { OPENROUTER_API_KEY: 'sk-or-v1-FAKE_0123456789' }, handlers: [{ match: 'https://openrouter.ai/', reply: () => jsonRes({ error: { message: 'Provider returned error', code: 502 }, user_id: 'user_2qXyZaBc' }, 502) }] });
    assert.ok(usr.r.json.tried[0].d.indexOf('"user_id":"user_***"') !== -1, usr.r.json.tried[0].d); assert.equal(usr.r.text.indexOf('2qXyZaBc'), -1, 'OpenRouter 의 계정 번호도');
    const y = await ptStt({ handlers: [{ match: groqUrl, reply: (rec) => { if (rec.form.model === 'whisper-large-v3') throw new TypeError('fetch failed'); return jsonRes({ error: { message: 'could not process file - is it a valid media file?' } }, 400); } }] });
    assert.equal(y.r.status, 503, '연결 실패가 하나라도 있으면 바쁨으로 본다(녹음을 버리지 않게)');
    assert.equal(y.r.json.tried[0].err, 'network');
  });
  await t('PT stt: 모든 엔진 400 → 422 stt-bad-audio', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, body: audio(300), handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'invalid_content', message: 'File upload is corrupted.' } }, 400) }, { match: groqUrl, reply: () => jsonRes({ error: { message: 'could not process file - is it a valid media file?' } }, 400) }] });
    assert.equal(x.r.status, 422); assert.equal(x.r.json.error, 'stt-bad-audio');
    assert.deepEqual(x.r.json.tried.map((a) => [a.e, a.st]), [['scribe_v3', 400], ['scribe_v3', 400], ['scribe_v2', 400], ['scribe_v1', 400], ['whisper-large-v3', 400], ['whisper-large-v3-turbo', 400]]);
    assert.equal(x.r.logs[0].e, 'stt-bad-audio');
    const y = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ error: 'unsupported media' }, 415) }] });
    assert.equal(y.r.status, 422);
  });
  await t('PT stt: 그 밖의 실패 → 502 stt-upstream (녹음을 버리라는 422 로 보내지 않음)', async () => {
    const a = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: 'x' }, 401) }, { match: groqUrl, reply: () => jsonRes({ error: { message: 'Invalid API Key' } }, 401) }] });
    assert.equal(a.r.status, 502); assert.equal(a.r.json.error, 'stt-upstream');
    assert.deepEqual(a.r.json.tried.map((x) => x.st), [401, 401, 401]);
    for (const x of a.r.json.tried) assert.equal(x.d, undefined, '인증 실패 본문은 싣지 않음');
    const b = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes({ error: { message: 'The model `whisper-large-v3` has been decommissioned', code: 'model_decommissioned' } }, 400) }] });
    assert.equal(b.r.status, 502, '모델이 없어졌다는 400 은 소리 파일 문제가 아님');
    assert.equal(b.r.json.tried[0].cfg, 1);
    const c = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: 'no such model' }, 404) }, { match: groqUrl, reply: () => jsonRes({ error: { message: 'could not process file' } }, 400) }] });
    assert.equal(c.r.status, 502, '404 가 섞이면 파일 문제로 단정하지 않음');
  });
  await t('PT stt: 계정·요금·까닭 모를 400 은 422 로 보내지 않음 (앱이 422 를 받으면 녹음을 지우므로)', async () => {
    const pad = 'x'.repeat(300);
    const notAudio = {
      '계정 제한': jsonRes.bind(null, { error: { message: 'Organization has been restricted. Please reach out to support if you believe this was in error.', type: 'invalid_request_error', code: 'organization_restricted' } }, 400),
      '지출 한도': jsonRes.bind(null, { error: { message: 'API access is blocked: spend alert threshold reached.', type: 'invalid_request_error', code: 'blocked_api_access' } }, 400),
      '중간 서버의 HTML 400': () => new Response('<html><head><title>400 Bad Request</title></head><body><center><h1>400 Bad Request</h1></center></body></html>', { status: 400, headers: { 'content-type': 'text/html' } }),
      '빈 본문 400': () => new Response('', { status: 400 }),
      '요청 모양 문제 422': jsonRes.bind(null, { detail: [{ loc: ['body', 'language_code'], msg: 'field required' }] }, 422),
      '본문 형식 문제': jsonRes.bind(null, { error: { message: 'Invalid Content-Type header', type: 'invalid_request_error' } }, 400),
      '파일을 말하지만 계정 문제(160자 뒤)': jsonRes.bind(null, { error: { message: 'could not process file ' + pad + ' organization restricted' } }, 400),
      '계정 문제로 나온 413': jsonRes.bind(null, { error: { message: 'Your account has reached its billing limit' } }, 413),
    };
    for (const [why, reply] of Object.entries(notAudio)) {
      const x = await ptStt({ handlers: [{ match: groqUrl, reply }] });
      assert.equal(x.r.status, 502, why); assert.equal(x.r.json.error, 'stt-upstream', why);
      const y = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes({ detail: { status: 'invalid_content', message: 'File upload is corrupted.' } }, 400) }, { match: groqUrl, reply }] });
      assert.equal(y.r.status, 502, why + ' (Scribe 는 파일 문제라고 했어도 하나라도 까닭이 다르면 버리지 않음)');
    }
  });
  await t('PT stt: 업체가 파일을 못 읽는다고 분명히 말하면 422 (160자 뒤에 적혀 있어도)', async () => {
    const bad = [
      [400, { error: { message: 'could not process file - is it a valid media file?', type: 'invalid_request_error' } }],
      [400, { error: { message: 'x'.repeat(300) + ' could not process file - is it a valid media file?' } }],
      [400, { error: { message: 'Audio file is too short. Minimum audio length is 0.01 seconds.', code: 'audio_too_short' } }],
      [400, { error: { message: 'file must be one of the following types: [flac mp3 mp4 mpeg mpga m4a ogg opus wav webm]' } }],
      [400, { detail: { status: 'invalid_audio', message: 'x' } }],
      [422, { detail: { status: 'unsupported_file_format', message: 'x' } }],
      [413, { error: { message: 'Request Entity Too Large' } }],
      [415, 'nope'],
    ];
    for (const [st, body] of bad) {
      const x = await ptStt({ handlers: [{ match: groqUrl, reply: () => jsonRes(body, st) }] });
      assert.equal(x.r.status, 422, JSON.stringify(body).slice(-90)); assert.equal(x.r.json.error, 'stt-bad-audio');
      assert.ok(x.r.json.tried.every((a) => a.bad === 1));
    }
  });
  await t('PT stt: 실패 메모에 열쇠 값이 새지 않고 200자를 넘지 않음', async () => {
    const x = await ptStt({ env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes('key ' + EL + ' ' + 'x'.repeat(5000), 400) }, { match: groqUrl, reply: () => jsonRes('Bearer ' + GROQ + ' ' + 'y'.repeat(5000), 400) }] });
    assert.equal(x.r.status, 502);
    noSecrets(x.r.text);
    assert.ok(x.r.text.length < 2500);
    for (const a of x.r.json.tried) { assert.ok(a.d.length <= 200); assert.ok(a.d.indexOf('***') !== -1); }
    noSecrets(JSON.stringify(x.r.logs));
  });
  await t('PT stt: 인증·방식·열쇠·빈 본문·크기 확인 순서', async () => {
    assert.equal((await ptStt({ method: 'GET', body: null, headers: {} })).r.status, 405);
    assert.equal((await ptStt({ headers: { 'Content-Type': 'audio/mp4' }, login: '' })).r.status, 401, '열쇠도 PT 토큰도 없음');   // PT 토큰만 있는 경우는 lock_ready.test.mjs
    const none = await ptStt({ env: { GROQ_API_KEY: undefined }, body: new Uint8Array(0) });
    assert.equal(none.r.status, 501); assert.deepEqual(none.r.json, { error: 'stt-not-configured' });
    const empty = await ptStt({ env: { PT_STT_DAILY_CAP: '0' }, body: new Uint8Array(0) });
    assert.equal(empty.r.status, 400, '빈 본문은 하루 상한보다 먼저 400'); assert.deepEqual(empty.r.json, { error: 'empty audio' });
    assert.equal(empty.env.BUCKET.keys('__meta/stt').length, 0);
    const onlyEl = await ptStt({ env: { GROQ_API_KEY: undefined, ELEVENLABS_API_KEY: EL }, body: new Uint8Array(0) });
    assert.equal(onlyEl.r.status, 400, 'ElevenLabs 열쇠만 있어도 준비됨');
    const big = await ptStt({ headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4', 'Content-Length': String(25 * 1024 * 1024) }, body: audio(10) });
    assert.equal(big.r.status, 413);
  });
  await t('PT stt: 길이를 아는 녹음은 한 번에 읽는다(처리 시간). 소리는 한 글자도 달라지지 않고, 골프 앱의 길은 예전처럼 조각마다 읽는다', async () => {
    const snd = audio(300000), was = Request.prototype.arrayBuffer; let n = 0;
    for (let i = 12; i < snd.length; i++) snd[i] = (i * 31 + (i >> 8)) & 255;
    Request.prototype.arrayBuffer = function () { n++; return was.call(this); };
    try {
      const H = (cl) => ({ 'X-API-Key': KEY, 'Content-Type': 'audio/mp4', ...(cl ? { 'Content-Length': String(snd.length) } : {}) });
      const sent = async (cl) => {
        const x = await ptStt({ path: '/stt?app=pt&v=2&cmp=gemini', env: { GEMINI_API_KEY: 'AIza-FAKE' }, headers: H(cl), body: snd, handlers: [{ match: 'https://generativelanguage.googleapis.com/', reply: () => jsonRes({}, 500) }] });
        return x.calls[0].bodyText;
      };
      const want = Buffer.from(snd).toString('base64'), one = await sent(true);
      assert.equal(n, 1, '한 번에 읽음'); assert.ok(one.indexOf(want) > 0, '엔진에 간 소리가 보낸 것과 같다');
      const many = await sent(false);
      assert.equal(n, 1, '길이를 모르면 조각마다'); assert.ok(many.indexOf(want) > 0);
      const golf = await ptStt({ path: '/stt', headers: H(true), body: snd, handlers: [{ match: groqUrl, reply: () => jsonRes({ text: '드라이버', segments: [] }) }] });
      assert.equal(golf.r.status, 200); assert.equal(n, 1, '골프 앱의 길은 그대로'); assert.equal(golf.groq[0].form.file.size, snd.length);
    } finally { Request.prototype.arrayBuffer = was; }
  });
  await t('PT stt: 하루 횟수는 골프와 따로 센다', async () => {
    const worker = await loadNew();
    const env = { ...baseEnv(), PT_STT_DAILY_CAP: '2', STT_DAILY_CAP: '1' };
    const handlers = [{ match: groqUrl, reply: () => jsonRes(groqPtOk()) }];
    assert.equal((await ptStt({ worker, envObj: env, handlers })).r.status, 200);
    assert.equal(env.BUCKET.first('__meta/stt-pt/').n, 1);
    assert.equal(env.BUCKET.keys('__meta/stt/').length, 0, 'PT 요청은 골프 횟수를 건드리지 않음');
    const m = mockFetch(handlers);
    let g1, g2;
    try {
      g1 = await call(worker, env, 'POST', '/stt', { headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, body: audio() });
      g2 = await call(worker, env, 'POST', '/stt', { headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, body: audio() });
    } finally { m.restore(); }
    assert.equal(g1.status, 200); assert.equal(g2.status, 429, '골프 상한 1');
    assert.equal(env.BUCKET.first('__meta/stt/').n, 1);
    assert.equal(env.BUCKET.first('__meta/stt-pt/').n, 1, '골프 요청은 PT 횟수를 건드리지 않음');
    assert.equal((await ptStt({ worker, envObj: env, handlers })).r.status, 200, '골프가 상한에 걸려도 PT 는 됨');
    const over = await ptStt({ worker, envObj: env, handlers });
    assert.equal(over.r.status, 429); assert.equal(over.r.json.error, 'daily-cap'); assert.ok(over.r.json.detail.indexOf('2회') !== -1); assert.ok(Number(over.r.headers['retry-after']) > 0);
    assert.equal(env.BUCKET.first('__meta/stt-pt/').n, 2);
  });
  await t('PT stt: 파일 머리글로 형식 판단 (Content-Type 은 믿지 않음)', async () => {
    const run = async (body, ct) => (await ptStt({ body, headers: { 'X-API-Key': KEY, 'Content-Type': ct }, handlers: [{ match: groqUrl, reply: () => jsonRes(groqPtOk()) }] })).groq[0].form.file;
    assert.deepEqual(await run(M4A(), 'audio/webm;codecs=opus'), { name: 'rec.m4a', type: 'audio/mp4', size: 4000 });
    assert.deepEqual(await run(WEBM(), 'audio/mp4'), { name: 'rec.webm', type: 'audio/webm', size: 4000 });
    assert.deepEqual(await run(withMagic([0x4F, 0x67, 0x67, 0x53]), 'audio/mp4'), { name: 'rec.ogg', type: 'audio/ogg', size: 4000 });
    assert.deepEqual(await run(withMagic([0x52, 0x49, 0x46, 0x46]), 'application/octet-stream'), { name: 'rec.wav', type: 'audio/wav', size: 4000 });
    assert.deepEqual(await run(withMagic([0x49, 0x44, 0x33]), 'audio/mp4'), { name: 'rec.mp3', type: 'audio/mpeg', size: 4000 });
    assert.deepEqual(await run(withMagic([0xFF, 0xFB]), 'audio/mp4'), { name: 'rec.mp3', type: 'audio/mpeg', size: 4000 });
    assert.deepEqual(await run(audio(4000), 'audio/webm;codecs=opus'), { name: 'rec.webm', type: 'audio/webm;codecs=opus', size: 4000 }, '모르는 머리글 → 기존 규칙');
    assert.deepEqual(await run(audio(4000), 'application/octet-stream'), { name: 'rec.audio', type: 'application/octet-stream', size: 4000 });
    const el = await ptStt({ body: WEBM(), headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/mp4' }, env: { ELEVENLABS_API_KEY: EL }, handlers: [{ match: elUrl, reply: () => jsonRes(scribeOk()) }] });
    assert.deepEqual(el.el[0].form.file, { name: 'rec.webm', type: 'audio/webm', size: 4000 });
  });
}

// ───────────────────────── 2-2. 새 동의서(5판)를 받은 회원의 받아쓰기 차례 (eng=v5) ─────────────────────────
async function v5Tests() {
  const OR = 'test-openrouter-key', orUrl = 'openrouter.ai', MAI = 'microsoft/mai-transcribe-2.5', L3 = 'whisper-large-v3', TB = 'whisper-large-v3-turbo';
  const WAV = () => withMagic([0x52, 0x49, 0x46, 0x46, 0x10, 0x27, 0, 0, 0x57, 0x41, 0x56, 0x45]);
  const maiOk = () => jsonRes({ text: ' 스쿼트  오십으로 네 세트 ', usage: { seconds: 180.04, cost: 0.0075 } });
  const err = (message, st) => () => jsonRes({ error: { message, code: st } }, st);
  // or = OpenRouter 가 할 답(MAI, 그리고 ElevenLabs 열쇠가 없을 때의 Scribe), el = ElevenLabs, gq = Groq. 정하지 않은 곳은 받아쓴다
  const go = (o = {}) => ptStt({
    path: '/stt?app=pt&v=2' + (o.cmp ? '&cmp=' + o.cmp : '&eng=' + (o.eng || 'v5')), body: o.body, worker: o.worker, envObj: o.envObj, headers: o.headers, login: o.login,
    env: { OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, ...(o.env || {}) },
    handlers: [{ match: orUrl, reply: o.or || maiOk }, { match: elUrl, reply: o.el || (() => jsonRes(scribeOk())) }, { match: groqUrl, reply: o.gq || (() => jsonRes(groqPtOk())) }],
  });
  const noEl = { ELEVENLABS_API_KEY: undefined };
  const model = (rec) => rec.form ? rec.form.model || rec.form.model_id : rec.json.model;
  const asked = (x) => x.calls.map(model);
  const order = async (env) => (await call(await loadNew(), { BUCKET: fakeBucket(), ...env }, 'GET', '/__ver')).json.stt.order;
  const ALLK = { OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, GROQ_API_KEY: GROQ };

  await t('eng=v5 차례: 기본은 mai,scribe,large,turbo 가운데 쓸 수 있는 것. 설정 PT_STT_ORDER 로 바꾸고, 모르는 이름은 건너뛴다', async () => {
    assert.deepEqual(await order(ALLK), ['mai', 'scribe', 'large', 'turbo']);
    assert.deepEqual([await order({ GROQ_API_KEY: GROQ }), await order({ OPENROUTER_API_KEY: OR }), await order({ ELEVENLABS_API_KEY: EL, GROQ_API_KEY: GROQ }), await order({})], [['large', 'turbo'], ['mai', 'scribe'], ['scribe', 'large', 'turbo'], []], '열쇠가 있는 엔진만');
    const rows = [
      ['scribe,large,turbo', ['scribe', 'large', 'turbo']], [' Large , MAI ', ['large', 'mai']], ['mai,mai,turbo', ['mai', 'turbo']], ['"mai; large"', ['mai', 'large']], ['large-v3, turbo', ['large', 'turbo']],
      ['whisper,mai', ['mai']], ['gemini,gpt,cf,scribe', ['scribe']],                               // 새 동의서에 없는 회사(구글·OpenAI·Cloudflare)로는 설정으로도 보낼 수 없다
      ['', ['mai', 'scribe', 'large', 'turbo']], ['  ', ['mai', 'scribe', 'large', 'turbo']], ['gemini,nope', ['mai', 'scribe', 'large', 'turbo']], [undefined, ['mai', 'scribe', 'large', 'turbo']],
      ['constructor,__proto__,tostring', ['mai', 'scribe', 'large', 'turbo']],
    ];
    for (const [v, want] of rows) {
      assert.deepEqual(await order({ ...ALLK, GEMINI_API_KEY: 'k', AI: { run() { } }, PT_STT_ORDER: v }), want, String(v));
      // /__ver 가 알린 차례와 실제로 부르는 차례가 같다: 모두 실패시켜 끝까지 가게 한다
      const x = await go({ env: { PT_STT_ORDER: v }, or: err('down', 500), el: err('down', 500), gq: err('down', 500) });
      assert.deepEqual([x.r.json.miss.map((m) => m.k), [...new Set(asked(x))]], [want, want.map((k) => ({ mai: MAI, scribe: 'scribe_v3', large: L3, turbo: TB }[k]))], String(v));
    }
  });
  await t('eng=v5: MAI 가 받아쓰면 거기서 끝 — 다른 업체는 부르지 않고, 든 값(usd)과 빈 miss 가 실린다', async () => {
    const x = await go();
    assert.deepEqual(asked(x), [MAI]);
    assert.deepEqual([x.r.status, x.r.json.v, x.r.json.engine, x.r.json.text, x.r.json.dur, x.r.json.usd, x.r.json.miss], [200, 2, MAI, '스쿼트 오십으로 네 세트', 180, 0.0075, []]);
    assert.deepEqual(Object.keys(x.r.json), ['v', 'text', 'engine', 'dur', 'turns', 'ev', 'kept', 'dropped', 'tried', 'miss', 'usd']);
    assert.deepEqual([x.r.logs[0].route, x.r.logs[0].eng, x.env.BUCKET.first('__meta/stt-pt/').n], ['stt', MAI, 1]);
    assert.equal(JSON.parse(x.calls[0].form.provider).data_collection, 'deny');
    noSecrets(x.r.text); assert.equal((x.r.text + JSON.stringify(x.r.logs)).indexOf(OR), -1);
    for (const eng of ['V5', 'v5']) assert.equal((await go({ eng })).r.json.engine, MAI, eng);
    const g = await go({ env: { ...noEl, OPENROUTER_API_KEY: undefined } });   // Groq 열쇠만 있는 서버: 차례는 large, turbo
    assert.deepEqual([g.r.json.engine, g.r.json.miss, 'usd' in g.r.json], [L3, [], false], '값을 알려 주지 않는 엔진이면 usd 칸이 없다');
  });
  await t('eng=v5: MAI 의 빈 글은 받아쓴 것으로 친다(조용한 구간마다 값이 두 배가 되지 않게 다음 엔진에 다시 묻지 않는다)', async () => {
    const x = await go({ or: () => jsonRes({ text: '', usage: { seconds: 180, cost: 0.0075 } }) });
    assert.deepEqual([x.r.status, x.r.json.text, x.r.json.turns, x.r.json.kept, x.r.json.engine, x.r.json.usd, x.r.json.miss, x.calls.length], [200, '', [], 0, MAI, 0.0075, [], 1]);
    // 200 이지만 글 칸이 없는 답은 빈 글이 아니라 실패다
    const y = await go({ or: () => jsonRes({ usage: { cost: 0 } }) });
    assert.deepEqual([y.r.json.engine, y.r.json.miss], ['scribe_v3', [{ k: 'mai', st: 200 }]]);
  });
  await t('eng=v5: 잔액이 비면(402) q:1 을 달고 예비 엔진으로. 같은 열쇠로 부르는 Scribe 는 다시 묻지 않는다', async () => {
    const dry = err('Insufficient credits. Add more using https://openrouter.ai/settings/credits', 402);
    const a = await go({ or: dry, env: noEl });
    assert.deepEqual([a.r.status, a.r.json.engine, a.r.json.miss, asked(a)], [200, L3, [{ k: 'mai', st: 402, q: 1 }], [MAI, L3]]);
    const b = await go({ or: dry });   // ElevenLabs 열쇠가 따로 있으면 그쪽은 바로 부른다
    assert.deepEqual([b.r.json.engine, b.r.json.miss, asked(b)], ['scribe_v3', [{ k: 'mai', st: 402, q: 1 }], [MAI, 'scribe_v3']]);
    const c = await go({ or: err('This request requires more credits. You can only afford 12 seconds.', 402), env: noEl }); assert.deepEqual(c.r.json.miss, [{ k: 'mai', st: 402, q: 1 }], '402 면 글이 달라도 잔액 문제');
    const d = await go({ or: err('Key limit exceeded (monthly limit). Manage it using https://openrouter.ai/settings/keys', 403), env: noEl });
    assert.deepEqual([d.r.json.miss, asked(d)], [[{ k: 'mai', st: 403, q: 1, cap: 1 }], [MAI, L3]], '열쇠에 걸어 둔 금액을 다 쓴 것도. 충전해도 풀리지 않으므로 cap 으로 나눠 알린다');
    const e = await go({ el: err('{"status":"quota_exceeded"}', 401), env: { PT_STT_ORDER: 'scribe,mai,large' } });
    assert.deepEqual([e.r.json.engine, e.r.json.miss], [MAI, [{ k: 'scribe', st: 401, q: 1 }]], 'ElevenLabs 의 잔액은 OpenRouter 와 상관없다');
  });
  await t('OpenRouter 가 limit_source 에 적은 까닭대로 나눈다: 충전한 돈(q) · 걸어 둔 한도(q, cap) · 한꺼번에 보내 잠깐 막힘(429)', async () => {
    const why = (limit_source, st, message = 'Payment required') => () => new Response(JSON.stringify({ error: { message, code: st, metadata: { limit_source } } }), { status: st, headers: { 'retry-after': '7' } });
    for (const [src, st, miss] of [['openrouter_credits', 402, { q: 1 }], ['openrouter_credits', 403, { q: 1 }], ['openrouter_key_limit', 402, { q: 1, cap: 1 }], ['openrouter_key_limit', 403, { q: 1, cap: 1 }], ['openrouter_guardrail_budget', 403, { q: 1, cap: 1 }]]) {
      const x = await go({ or: why(src, st), env: noEl }); assert.deepEqual([x.r.json.engine, x.r.json.miss, asked(x)], [L3, [{ k: 'mai', st, ...miss }], [MAI, L3]], src + ' ' + st);
      const c = await go({ cmp: 'mai', or: why(src, st) }); assert.deepEqual([c.r.status, c.r.json.tried[0].st, c.r.json.tried[0].q, c.r.json.tried[0].cap], [502, st, miss.q, miss.cap], '비교에서도 ' + src);
    }
    // 잔액은 있다: 충전하라고 말하지 않게 q 를 달지 않고, 다른 엔진도 모두 바쁘면 업체가 알려 준 시간 뒤에 다시 보내게 한다
    for (const m of ['Payment required', 'Insufficient credits for in-flight requests']) {
      const f = why('openrouter_in_flight_budget', 402, m), a = await go({ or: f, env: noEl }); assert.deepEqual([a.r.json.engine, a.r.json.miss], [L3, [{ k: 'mai', st: 429 }, { k: 'scribe', st: 429 }]]);
      const b = await go({ or: f, env: { PT_STT_ORDER: 'mai' } }); assert.deepEqual([b.r.status, b.r.json.error, b.r.json.retry], [503, 'stt-upstream-busy', 7]);
      const c = await go({ cmp: 'mai', or: f }); assert.deepEqual([c.r.status, c.r.json.tried[0].st, c.r.json.tried[0].q], [502, 429, undefined]);
    }
    const other = await go({ or: why('openrouter_key_limit', 429, 'Rate limited'), env: noEl }); assert.deepEqual(other.r.json.miss[0], { k: 'mai', st: 429 }, '돈 때문에 거절한 답(402·403)이 아니면 보지 않는다');
  });
  await t('eng=v5: 열쇠가 틀리면 w:key, 그 밖의 거절은 까닭 그대로(w)', async () => {
    for (const m of ['No auth credentials found', 'User not found.', '']) {
      const x = await go({ or: err(m, 401), env: noEl });
      assert.deepEqual([x.r.json.engine, x.r.json.miss, asked(x)], [L3, [{ k: 'mai', st: 401, w: 'key' }], [MAI, L3]], m);
    }
    const g = await go({ or: err('This model is not available in your region', 403), env: noEl });
    assert.deepEqual([g.r.json.engine, g.r.json.miss.map((m) => m.w)], [L3, ['geo', 'geo']], '나라 문제는 모델마다 다르므로 OpenRouter 의 다른 엔진도 물어본다');
    const d = await go({ or: err('No endpoints found matching your data policy (Zero data retention)', 404), env: noEl });
    assert.deepEqual([d.r.json.miss, asked(d)], [[{ k: 'mai', st: 404, w: 'data' }, { k: 'scribe', st: 404, w: 'data' }], [MAI, MAI, 'elevenlabs/scribe-v3', 'elevenlabs/scribe-v3', L3]]);
    const f = await go({ el: err('Unusual activity detected. Free Tier usage disabled.', 401), env: { PT_STT_ORDER: 'scribe,large' } });
    assert.deepEqual(f.r.json.miss, [{ k: 'scribe', st: 401, w: 'free' }]);
  });
  await t('eng=v5: 파일 형식을 거절한 듯하면 fmt:1 (앱이 WAV 로 바꿔 다시 보낸다). 바꿔도 소용없는 까닭에는 달지 않는다', async () => {
    const miss = async (message, st, o = {}) => (await go({ or: err(message, st), ...o })).r.json.miss[0];
    const yes = [['Unsupported file format: could not decode audio', 400], ['Provider returned error', 400], ['nope', 422], ['', 415], ['Invalid multipart body', 400], ["Input should be one of: 'wav', 'mp3', 'flac'", 422],
      ['The audio format of this file is not supported by the model', 400], ['Unsupported content type for model microsoft/mai-transcribe-2.5: audio container webm', 400]];
    for (const [m, st] of yes) for (const body of [undefined, WEBM()]) assert.deepEqual(await miss(m, st, { body }), { k: 'mai', st, fmt: 1 }, m + ' ' + st);
    const no = [['Unsupported file format: could not decode audio', 400, { body: WAV() }], ['nope', 422, { body: WAV() }],   // 이미 WAV
      ['Audio is too short', 400], ['audio_too_short', 422], ['Request Entity Too Large', 413],                                  // 짧은 것은 WAV 도 짧고, 큰 것은 WAV 가 더 크다
      ['microsoft/mai-transcribe-2.5 is not a valid model ID', 400], ["response_format 'json' is not supported for this model", 400], // 모델·설정 문제
      ['down', 500], ['slow down', 429], ['gone', 404]];
    for (const [m, st, o] of no) assert.equal((await miss(m, st, o)).fmt, undefined, m + ' ' + st);
    // 잔액·열쇠·나라 문제는 상태가 400 이어도 형식 문제가 아니다
    assert.deepEqual(await miss('Insufficient credits', 400), { k: 'mai', st: 400, q: 1 });
    assert.deepEqual(await miss('API key not valid', 400), { k: 'mai', st: 400, w: 'key' });
    // 파일로 보내 거절(400) → 글자로 바꿔 보내 다른 오류(500): 형식 문제였을 수 있으므로 앱이 한 번 바꿔 보내게 한다
    let n = 0; const x = await go({ or: () => (++n === 1 ? err('Provider returned error', 400)() : err('down', 500)()) });
    assert.deepEqual([x.r.json.engine, x.r.json.miss], ['scribe_v3', [{ k: 'mai', st: 500, fmt: 1 }]]);
    // 셈에 쓰는 업체의 답 전체(raw)는 앱에도 로그에도 나가지 않는다
    const long = await go({ or: err('SECRET-TAIL '.padStart(400, 'x '), 400) });
    assert.equal((long.r.text + JSON.stringify(long.r.logs)).indexOf('SECRET-TAIL'), -1); assert.equal(long.r.text.indexOf('"raw"'), -1);
  });
  await t('eng=v5: 모두 실패하면 까닭이 실패 답에도 실린다. MAI 의 실패가 녹음을 버리게(422) 만들지 않는다', async () => {
    const lim = () => new Response(JSON.stringify({ error: { message: 'Rate limit reached for model on seconds of audio per hour (ASPH): Limit 7200, Used 7190.' } }), { status: 429, headers: { 'retry-after': '360' } });
    const a = await go({ or: err('Insufficient credits', 402), gq: lim, env: noEl });
    assert.deepEqual([a.r.status, a.r.json.error, a.r.json.retry, a.r.json.lim, a.r.json.miss, a.r.headers['retry-after'], asked(a)],
      [503, 'stt-upstream-busy', 360, 'ASPH:7200', [{ k: 'mai', st: 402, q: 1 }, { k: 'large', st: 429, lim: 'ASPH:7200' }], '360', [MAI, L3]], 'large-v3 한도가 차도 골프 몫인 turbo 는 부르지 않는다');
    const unread = err('could not process file - is it a valid media file?', 400);
    const b = await go({ or: err('Invalid audio format', 400), gq: unread, env: noEl });   // 엔진 넷이 모두 이 파일을 못 읽는다고 분명히 말했을 때만 예전처럼 422
    assert.deepEqual([b.r.status, b.r.json.error, b.r.json.miss.map((m) => [m.k, m.fmt])], [422, 'stt-bad-audio', [['mai', 1], ['scribe', 1], ['large', 1], ['turbo', 1]]]);
    for (const [why, or] of [['잔액', err('Insufficient credits', 402)], ['열쇠', err('User not found.', 401)], ['까닭 모를 400', err('Provider returned error', 400)]]) {
      const x = await go({ or, gq: unread, env: noEl });
      assert.deepEqual([x.r.status, x.r.json.error, x.r.json.miss[0].k], [502, 'stt-upstream', 'mai'], why + ': 하나라도 까닭이 다르면 버리지 않는다');
    }
    const only = await go({ or: err('Invalid audio format', 400), env: { PT_STT_ORDER: 'mai' } });
    assert.deepEqual([only.r.status, only.r.json.miss, only.calls.length], [502, [{ k: 'mai', st: 400, fmt: 1 }], 1], '차례에 MAI 하나뿐이면 그 말만 듣고 버리지 않는다');
  });
  await t('eng=v5: turbo 는 large-v3 의 한도가 찼을 때는 부르지 않고, 대표가 turbo 를 앞에 두었으면 그대로 부른다', async () => {
    const byModel = (o) => (rec) => o[rec.form.model]();
    const full = err('Rate limit reached', 429), fine = () => jsonRes(groqPtOk());
    const run = async (PT_STT_ORDER, gq) => { const x = await go({ or: err('down', 500), gq: byModel(gq), env: { ...noEl, PT_STT_ORDER } }); return [x.r.status, asked(x).filter((m) => m !== MAI)]; };
    assert.deepEqual(await run('mai,large,turbo', { [L3]: full, [TB]: fine }), [503, [L3]]);
    assert.deepEqual(await run('mai,large,turbo', { [L3]: err('x', 500), [TB]: fine }), [200, [L3, TB]], '다른 까닭으로 실패하면 turbo 로');
    assert.deepEqual(await run('turbo,large', { [L3]: fine, [TB]: full }), [200, [TB, L3]]);
    assert.deepEqual(await run('mai,turbo,large', { [L3]: full, [TB]: fine }), [200, [TB]]);
  });
  await t('eng=v5: 쓸 엔진이 하나도 없으면 eng=groq 와 똑같다. 아무 열쇠도 없으면 501', async () => {
    for (const gq of [() => jsonRes(groqPtOk()), err('x', 500), err('Rate limit reached', 429)]) {
      const env = { ...noEl, OPENROUTER_API_KEY: undefined, PT_STT_ORDER: 'mai,scribe' };
      const a = await go({ env, gq }), b = await go({ env, gq, eng: 'groq' }), cut = (x) => ({ ...x.r.json, miss: undefined, tried: x.r.json.tried.map((k) => [k.e, k.st]) });
      assert.deepEqual([a.r.status, cut(a), asked(a)], [b.r.status, cut(b), asked(b)]); assert.deepEqual(a.r.json.miss, []);
    }
    const none = await go({ env: { ...noEl, OPENROUTER_API_KEY: undefined, GROQ_API_KEY: undefined } });
    assert.deepEqual([none.r.status, none.r.json, none.calls.length], [501, { error: 'stt-not-configured' }, 0]);
    const orOnly = await go({ env: { ...noEl, GROQ_API_KEY: undefined } }); assert.deepEqual([orOnly.r.status, orOnly.r.json.engine], [200, MAI], 'OpenRouter 열쇠만 있어도 된다');
  });
  await t('앞 엔진이 돈이나 열쇠 때문에 멈추면 기억해 두고 /__ver 로 알린다(녹음하지 않는 폰도 안다). 다시 받아쓰면 지운다', async () => {
    const real = Date.now; let now = real(); Date.now = () => now;
    try {
      const on = await ready({ OPENROUTER_API_KEY: OR }), KEY1 = '__meta/stt-bad.json', bad = async (more) => (await call(on.worker, { ...on.envObj, ...more }, 'GET', '/__ver')).json.stt.bad, puts = async (o) => { let n = 0; on.envObj.BUCKET.fail = (what, key) => { if (what === 'put' && key === KEY1) n++; return ''; }; await go({ ...on, ...o }); on.envObj.BUCKET.fail = null; return n; };
      const dry = err('Insufficient credits', 402), t0 = now; assert.equal(await bad(), null);
      assert.equal(await puts(), 0, '받아썼으면 적을 것이 없다'); assert.equal(await puts({ or: dry }), 1); assert.deepEqual(await bad(), { k: 'mai', w: 'q', at: t0, by: L3 });
      now += 300000; assert.equal(await puts({ or: dry }), 0, '10분 안에는 다시 적지 않는다'); now += 300000; assert.equal(await puts({ or: dry }), 1); assert.equal((await bad()).at, now, '마지막으로 거절당한 때');
      assert.equal(await puts({ or: err('Key limit exceeded (monthly limit)', 403) }), 1); assert.equal((await bad()).w, 'cap'); await go({ ...on, or: err('User not found.', 401), gq: err('down', 500) }); assert.deepEqual([(await bad()).w, (await bad()).by], ['key', '']);
      assert.equal(await bad({ PT_STT_ORDER: 'large' }), null, '지금 쓰지 않는 엔진의 일은 알리지 않는다');
      for (const o of [{ login: false }, { eng: 'groq' }, { cmp: 'large' }, { cmp: 'mai', or: dry }]) { await go({ ...on, ...o }); assert.equal((await bad()).w, 'key', '그 엔진이 받아쓴 것이 아니면 그대로 ' + JSON.stringify(o)); }
      await go(on); assert.equal(await bad(), null, '다시 받아쓰면 지운다'); assert.equal(on.envObj.BUCKET.keys(KEY1).length, 0);
      await go({ ...on, or: dry }); await go({ ...on, cmp: 'mai' }); assert.equal(await bad(), null, '충전한 뒤 비교를 한 번 해 봐도 지운다');
      await go({ ...on, or: dry, login: false }); assert.equal(await bad(), null, '로그인이 풀린 것은 그 폰만의 일이다');
      // 까닭 모를 실패: 받아쓴 것이 하나도 없이 20분 넘게 이어졌을 때만
      const down = err('down', 500); for (const [min, want] of [[0, null], [9, null], [11, null], [22, 'no']]) { now = t0 + 7200000 + min * 60000; await go({ ...on, or: down }); assert.equal(((await bad()) || {}).w || null, want, min + '분'); }
      await go(on); await go({ ...on, or: down }); assert.equal(await bad(), null, '한 번이라도 받아썼으면 처음부터 다시 센다');
      const el = await ready({ OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, PT_STT_ORDER: 'scribe,mai,large' }), ver = async () => (await call(el.worker, el.envObj, 'GET', '/__ver')).json.stt.bad;
      await go({ ...el, el: err('{"status":"quota_exceeded"}', 401) }); assert.deepEqual([(await ver()).k, (await ver()).by], ['scribe', MAI]); await go({ ...el, el: down }); assert.deepEqual([(await ver()).k, (await ver()).w], ['scribe', 'q'], '뒤 엔진이 받아쓴 것으로는 지우지 않고, 까닭 모를 실패 하나로 아는 까닭을 잊지 않는다');
      for (const m of [61, 72, 84]) { now = t0 + 90000000 + m * 60000; await go({ ...el, el: down }); } assert.equal((await ver()).w, 'no', '그 뒤로 내내 다른 까닭이면 그것으로 바꾼다');
      noSecrets(JSON.stringify(await ver()));
    } finally { Date.now = real; }
  });
  await t('그 기억을 읽거나 쓰지 못해도 받아쓰기와 /__ver 는 그대로다. 읽지 못했으면 모른다고 한다(칸이 없다)', async () => {
    const on = await ready({ OPENROUTER_API_KEY: OR }), dry = err('Insufficient credits', 402), B = on.envObj.BUCKET;
    const ver = async (e) => (await call(on.worker, e || on.envObj, 'GET', '/__ver')); await go({ ...on, or: dry });
    B.fail = (what, key) => (key === '__meta/stt-bad.json' ? 'internal error' : ''); const x = await go({ ...on, or: dry }), y = await go(on); assert.deepEqual([x.r.status, x.r.json.engine, y.r.json.engine], [200, L3, MAI]);
    const a = await ver(); assert.deepEqual([a.status, 'bad' in a.json.stt, a.json.stt.order], [200, false, ['mai', 'scribe', 'large', 'turbo']]); B.fail = null; assert.equal((await ver()).json.stt.bad.w, 'q');
    B._store.get('__meta/stt-bad.json').buf = new TextEncoder().encode('{깨진'); assert.equal((await ver()).json.stt.bad, null);
    const clock = fakeClock(), stuck = { ...on.envObj, BUCKET: { get: () => new Promise(() => { }) } }; let r = null; try { ver(stuck).then((z) => { r = z; }); await clock.run(900); assert.equal(r, null); await clock.run(200); } finally { clock.restore(); }
    assert.deepEqual([r.status, 'bad' in r.json.stt], [200, false], '저장소가 답하지 않으면 1초만 기다린다');
    assert.equal((await call(on.worker, on.envObj, 'GET', '/__meta/stt-bad.json')).status, 404);
  });
  await t('유료 엔진은 로그인한 PT 앱만: 앱 열쇠만으로 온 수업 녹음은 Groq 로 받아쓰고 까닭(login)을 알린다. 비교는 거절한다', async () => {
    const env = { GEMINI_API_KEY: 'test-gemini-key' }, noneOf = (x) => x.calls.every((c) => c.url.indexOf(groqUrl) !== -1);
    const worker = await loadNew(), envObj = { ...baseEnv(), OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, ...env }, tok = await mintPtToken(worker, envObj, firstPtUser(newSource()));
    const cut = tok.slice(0, -3) + (tok.slice(-3) === 'AAA' ? 'BBB' : 'AAA');
    const send = (path, login, more) => ptStt({ worker, envObj: { ...envObj, ...more }, login, path: '/stt?app=pt&v=2' + path, handlers: [{ match: orUrl, reply: maiOk }, { match: elUrl, reply: () => jsonRes(scribeOk()) }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
    for (const login of [false, 'ptk1.x.y', cut]) {
      const four = login ? [{ k: 'scribe', st: 401, w: 'login' }] : undefined;   // 4판 회원의 길: 표를 냈는데 풀렸을 때만 알린다. 표를 내지 않는 옛 앱의 답은 예전 그대로다
      for (const [eng, miss] of [['&eng=v5', [{ k: 'mai', st: 401, w: 'login' }]], ['&eng=mai', undefined], ['&eng=gpt', undefined], ['&eng=gemini,mai,scribe', undefined], ['&eng=scribe,large', undefined], ['', four], ['&eng=auto', four]]) {
        const x = await send(eng, login); assert.deepEqual([x.r.status, x.r.json.engine, x.r.json.miss, noneOf(x)], [200, L3, miss, true], eng + ' ' + String(login).slice(0, 6));
      }
      const own = await send('&eng=v5', login, { PT_STT_ORDER: 'large,mai' }); assert.deepEqual([own.r.json.engine, own.r.json.miss, noneOf(own)], [L3, [], true], 'Groq 가 먼저인 차례면 알릴 것이 없다');
      const none = await send('', login, { ELEVENLABS_API_KEY: undefined }); assert.deepEqual([none.r.json.engine, none.r.json.miss], [L3, undefined], 'ElevenLabs 열쇠가 없으면 건너뛴 것도 없다');
      for (const id of ['mai', 'scribe', 'gpt', 'gemini']) {
        const x = await send('&cmp=' + id, login);
        if (login) assert.deepEqual([x.r.status, x.r.json.error, x.calls.length], [403, 'stt-login', 0], id);
        else assert.deepEqual([x.r.status, x.r.json, x.calls.length], [502, { error: 'stt-cmp-failed', cmp: id, tried: [{ e: id, st: 409, ms: 0, w: 'login', d: '새 앱(2.2)부터 쓸 수 있습니다' }] }, 0], '표를 내지 않는 앱(2.1)의 비교 화면에도 까닭이 글로 보이는 꼴: ' + id);
      }
      const free = await send('&cmp=turbo', login); assert.deepEqual([free.r.status, noneOf(free)], [200, true], 'Groq 는 비교할 수 있다');
    }
    const all = await send('&eng=v5', false, { GROQ_API_KEY: undefined }); assert.deepEqual([all.r.status, all.calls.length], [501, 0], 'Groq 열쇠가 없으면 부를 곳이 없다');
    const yes = await send('&eng=v5', tok); assert.deepEqual([yes.r.json.engine, yes.r.json.miss, yes.r.logs[0].u], [MAI, [], firstPtUser(newSource())], '로그인하면 그대로 쓰고, 누가 썼는지 기록에 남는다');
    const busy = { ...envObj, BUCKET: { ...envObj.BUCKET, get: () => Promise.reject(new Error('r2 down')) } }, w2 = await loadNew();   // 로그인을 확인할 수 없는 때(저장소 장애): 유료 엔진을 부르지 않는다
    const z = await ptStt({ worker: w2, envObj: busy, login: tok, path: '/stt?app=pt&v=2&cmp=mai', handlers: [{ match: orUrl, reply: maiOk }] }); assert.deepEqual([z.r.status >= 400, z.calls.length], [true, 0]);
  });
  await t('서명 열쇠를 한 번 읽지 못한 것을 풀린 로그인으로 답하지 않는다: 수업 녹음 · 비교 · 앱을 열 때의 로그인 갱신 · 알림', async () => {
    const env = { ...baseEnv(), OPENROUTER_API_KEY: OR }, tok = await mintPtToken(await loadNew(), env, firstPtUser(newSource()));
    const once = async (method, path, o) => {   // 새로 뜬 서버(열쇠를 아직 읽지 않았다)에서 열쇠 파일 읽기가 처음 한 번만 실패한다
      let n = 0; const get = env.BUCKET.get.bind(env.BUCKET), B = Object.create(env.BUCKET, { get: { value: (k, ...a) => (k === '__meta/ptkey.json' && !n++ ? Promise.reject(new Error('internal error')) : get(k, ...a)) } });
      const w = await loadNew(), e = { ...env, BUCKET: B }, ask = () => ptStt({ worker: w, envObj: e, login: tok, path, handlers: [{ match: orUrl, reply: maiOk }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
      if (path.indexOf('/stt') === 0) return [await ask(), await ask()];
      const go1 = () => call(w, e, method, path, { headers: { 'X-PT-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return [await go1(), await go1()];
    };
    const [a, b] = await once('POST', '/stt?app=pt&v=2&eng=v5');
    assert.deepEqual([a.r.status, a.r.json.engine, a.r.json.miss, b.r.json.engine, b.r.json.miss], [200, L3, [{ k: 'mai', st: 0 }], MAI, []]);
    const [c, d] = await once('POST', '/stt?app=pt&v=2&cmp=mai'); assert.deepEqual([c.r.status, c.r.json.error, d.r.status], [503, 'cap-busy', 200]);
    const [e, f] = await once('POST', '/pt-auth', { op: 'refresh' }); assert.deepEqual([e.status >= 500, f.status, !!f.json.token], [true, 200, true], '앱은 401 을 받아야만 로그아웃한다');
  });
  await t('eng=v5: 예전 앱이 보내는 요청(eng 없음·auto·groq·쉼표 목록)은 그대로다 — 새 칸(miss·usd)도 없고 PT_STT_ORDER 도 듣지 않는다', async () => {
    for (const [eng, want] of [['', 'scribe_v3'], ['auto', 'scribe_v3'], ['groq', L3], ['mai', MAI], ['large,mai', L3], ['v5,large', L3], ['v6', L3], ['v5,', L3]]) {
      const x = await ptStt({ path: '/stt?app=pt&v=2&eng=' + eng, env: { OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, PT_STT_ORDER: 'turbo' }, handlers: [{ match: orUrl, reply: maiOk }, { match: elUrl, reply: () => jsonRes(scribeOk()) }, { match: groqUrl, reply: () => jsonRes(groqPtOk()) }] });
      assert.deepEqual([x.r.json.engine, Object.keys(x.r.json).join()], [want, 'v,text,engine,dur,turns,ev,kept,dropped,tried'], eng);
    }
    const bad = await go({ eng: 'mai,large', or: err('x', 500), gq: err('x', 500) }); assert.deepEqual(Object.keys(bad.r.json), ['error', 'retry', 'lim', 'tried']);
  });
  // 시간: setTimeout 과 Date.now 를 함께 속여, 답하지 않는 엔진에 실제로 준 시간을 잰다. up = 소리를 올리는 데 걸린 시간(ms)
  const slow = async (o) => {
    const on = await ready({ OPENROUTER_API_KEY: OR, ELEVENLABS_API_KEY: EL, ...(o.env || {}) }), clock = fakeClock(), t0 = clock.now(), at = [];
    const stuck = (rec) => { at.push([model(rec), (clock.now() - t0) / 1000]); return hang(rec); };
    const snd = WAV(), was = Request.prototype.arrayBuffer;
    try {
      if (o.up) Request.prototype.arrayBuffer = function () { return new Promise((r) => setTimeout(r, o.up)).then(() => was.call(this)); };
      let done = null, end = 0;
      go({ ...on, or: stuck, el: stuck, gq: stuck, ...(o.reply ? o.reply(at, clock, t0, model) : {}), body: snd, headers: { 'X-API-Key': KEY, 'Content-Type': 'audio/wav', 'Content-Length': String(snd.length) } }).then((x) => { done = x; end = (clock.now() - t0) / 1000; });
      for (let i = 0; i < 400 && !done; i++) await clock.run(250);
      return { at: at.map(([m, s]) => [m, Math.round(s * 10) / 10]), end: Math.round(end * 10) / 10, x: done };
    } finally { Request.prototype.arrayBuffer = was; clock.restore(); }
  };
  await t('eng=v5 시간: 답하지 않는 엔진이 있어도 마지막 엔진까지 쓸 만한 시간이 남고, 앱이 기다리는 75초 안에 끝난다', async () => {
    const a = await slow({});
    assert.deepEqual([a.at, a.end, a.x.r.status], [[[MAI, 0], ['scribe_v3', 30], [L3, 49], [TB, 59]], 65, 503], '30초 · 19초 · 10초 · 6초');
    assert.deepEqual(a.x.r.json.miss, ['mai', 'scribe', 'large', 'turbo'].map((k) => ({ k, st: 0 })));
    const b = await slow({ env: noEl, reply: (at, clock, t0, model) => ({ gq: (rec) => { at.push([model(rec), (clock.now() - t0) / 1000]); return jsonRes(groqPtOk()); } }) });
    assert.deepEqual([b.x.r.status, b.x.r.json.engine, b.at], [200, L3, [[MAI, 0], ['elevenlabs/scribe-v3', 30], [L3, 49]]], 'MAI 와 Scribe 가 다 멎어도 Groq 가 받아쓴다');
    const c = await slow({ env: { PT_STT_ORDER: 'mai,large' } });
    assert.deepEqual([c.at, c.end], [[[MAI, 0], [L3, 30]], 60], '한 엔진에 많아야 30초');
  });
  await t('eng=v5 시간: 큰 소리가 늦게 올라왔으면 그 시간도 셈에 넣는다(앱이 이미 포기한 뒤에 답하지 않게)', async () => {
    const a = await slow({ up: 20000 });   // 20초에 올라옴 → 남은 45초를 나눔
    assert.deepEqual([a.at, a.end], [[[MAI, 20], ['scribe_v3', 37], [L3, 49], [TB, 59]], 65]);
    const b = await slow({ up: 55000, env: { PT_STT_ORDER: 'mai,large' } });
    assert.deepEqual([b.at, b.end], [[[MAI, 55]], 69], '올리는 데 55초: 한 엔진에 물어볼 만큼(14초)은 준다');
    const late = await slow({ up: 64000 }); assert.deepEqual([late.at, late.end], [[[MAI, 64]], 72], '그래도 72초를 넘기지 않는다');
    const c = await slow({ up: 74000 }); assert.deepEqual([c.at, c.x.r.status, c.x.r.json.miss], [[], 502, []], '앱이 벌써 포기했을 시각이면 값을 치르고 묻지 않는다');
    const old = await slow({ up: 20000, reply: () => ({ eng: 'mai,large' }) }); assert.deepEqual([old.at, old.end], [[[MAI, 20], [L3, 50]], 80], '예전 길의 셈은 그대로(올라온 뒤부터 65초)');
  });
}

// ───────────────────────── 3. /__ver ─────────────────────────
async function verTests() {
  const ALL = ['claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-5-5'];
  await t('/__ver: 모양 · 열쇠 유무에 따른 엔진 목록 · 열쇠 값 없음', async () => {
    const worker = await loadNew();
    const a = await call(worker, { ...baseEnv(), ELEVENLABS_API_KEY: EL, ADMIN_KEY: ADMIN }, 'GET', '/__ver');
    assert.equal(a.status, 200);
    assert.deepEqual(a.json, { build: 'repo', rev: 2026123001, stt: { v: 2, engines: ['scribe', 'groq'], cmp: ['turbo', 'large', 'scribe'], order: ['scribe', 'large', 'turbo'], bad: null, words: { v: 1 } }, claude: { v: 2, models: ALL, stream: true }, push: { v: 2 }, count: { v: 1 }, look: { v: 1 }, mid: { v: 1 }, job: { v: 1 } });
    assert.equal(a.headers['cache-control'], 'no-store');
    assert.equal(a.headers['access-control-allow-origin'], '*');
    assert.equal(a.headers['x-content-type-options'], 'nosniff');
    assert.equal(a.headers['content-type'], 'application/json');
    noSecrets(a.text); noSecrets(JSON.stringify(a.headers));
    const b = await call(worker, baseEnv(), 'GET', '/__ver');
    assert.deepEqual(b.json.stt, { v: 2, engines: ['groq'], cmp: ['turbo', 'large'], order: ['large', 'turbo'], bad: null, words: { v: 1 } });
    const list = async (env) => (await call(worker, env, 'GET', '/__ver')).json.stt.cmp;
    assert.deepEqual(await list({ ...baseEnv(), OPENROUTER_API_KEY: 'k', GEMINI_API_KEY: 'k', AI: { run: () => { } } }), ['turbo', 'large', 'cf', 'gemini', 'mai', 'scribe', 'gpt'], '열쇠와 바인딩을 다 넣으면 일곱');
    assert.deepEqual([await list({ BUCKET: fakeBucket(), AI: { run: () => { } } }), await list({ BUCKET: fakeBucket(), AI: 'x' }), await list({ BUCKET: fakeBucket(), OPENROUTER_API_KEY: 'k' })], [['cf'], [], ['mai', 'scribe', 'gpt']]);
    const env0 = { BUCKET: fakeBucket() };
    const c = await call(worker, env0, 'GET', '/__ver');
    assert.equal(c.status, 200, '인증 없이 열림'); assert.deepEqual([c.json.stt.engines, c.json.stt.cmp, c.json.stt.order], [[], [], []]);
    assert.equal(env0.BUCKET.keys().length, 0, 'R2 를 건드리지 않음(여섯 시간에 한 번, 지난 확인 기록을 지울 때 말고는: look.test.mjs)');
    const d = await call(worker, { ...baseEnv(), GROQ_API_KEY: undefined, ELEVENLABS_API_KEY: EL }, 'GET', '/__ver');
    assert.deepEqual([d.json.stt.engines, d.json.stt.cmp], [['scribe'], ['scribe']]);
    const e = await call(worker, { ...baseEnv(), PT_AI_MODELS: ' claude-sonnet-5-6 , claude-haiku-4-5, nope ,claude-opus-5-6' }, 'GET', '/__ver');
    assert.deepEqual(e.json.claude.models, ['claude-sonnet-5-6', 'claude-opus-5-6'], 'PT_AI_MODELS 는 표에 있는 새 모델만');
    // 안내문의 예시 값을 따옴표째 넣으면 맞는 이름이 하나도 없어 빈 목록이 된다. 앱 화면은 바르게 적었을 때와 똑같아 보이므로, 안내문이 /__ver 의 "models" 를 보라고 알려야 한다
    const q = await call(worker, { ...baseEnv(), PT_AI_MODELS: '"claude-opus-5-6,claude-sonnet-5-6"' }, 'GET', '/__ver');
    assert.deepEqual(q.json.claude.models, [], '이름이 하나도 맞지 않으면 빈 목록');
    assert.match(GUIDE, /`PT_AI_MODELS`[^\n]*__ver[^\n]*`"models"`/, '안내문이 PT_AI_MODELS 를 넣은 뒤 /__ver 의 "models" 를 확인하라고 알린다');
  });
  await t('안내문의 비용 예시가 제 근거(요금·토큰 수)와 맞는다', async () => {
    const m = /16,000 × \$4 \+ 6,200~7,300 × \$20 = \$(\d+\.\d+)~(\d+\.\d+), 계획 \$(\d+\.\d+) 을 더해 \$(\d+\.\d+)~(\d+\.\d+)/.exec(GUIDE), usd = (i, o) => (i * 4 + o * 20) / 1e6, plan = usd(3000, 830);
    assert.deepEqual(m && m.slice(1), [usd(16000, 6200), usd(16000, 7300), plan, usd(16000, 6200) + plan, usd(16000, 7300) + plan].map((x) => x.toFixed(2)));
  });
  await t('/__ver: 예전 워커에는 rev 가 없음 (안내문의 "되돌린 뒤 확인"이 맞는지)', async () => {
    const r = await call(await loadBase(), { ...baseEnv(), ELEVENLABS_API_KEY: EL }, 'GET', '/__ver');
    assert.equal(r.text.indexOf('rev'), -1); assert.notEqual(r.status, 200);
    console.log('   (예전 워커의 /__ver 답: ' + r.status + ' ' + r.text.slice(0, 80) + ')');
  });
  await t('/__ver: GET 이 아니면 405', async () => {
    const worker = await loadNew();
    for (const m of ['POST', 'PUT', 'DELETE']) {
      const env = baseEnv();
      const r = await call(worker, env, m, '/__ver', m === 'DELETE' ? {} : { body: 'x', headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' } });
      assert.equal(r.status, 405, m);
      assert.equal(env.BUCKET.keys().length, 0, m + ' 가 파일로 저장되지 않음');
    }
  });
}

// ───────────────────────── 4. /claude 새 모델 길 ─────────────────────────
const PT_SYS = '당신은 퍼스널 트레이닝 수업 기록을 정리하는 보조자입니다. 받아쓴 글에 있는 것만 적습니다.';
const SCHEMA = { type: 'object', additionalProperties: false, required: ['exercises'], properties: { exercises: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'quote'], properties: { name: { type: 'string' }, quote: { type: 'string' } } } } } };
const v2Body = (over) => ({ model: 'claude-opus-5-6', max_tokens: 16000, system: PT_SYS, messages: [{ role: 'user', content: '{"segments":[{"i":1,"t":"스쿼트 15개 갑니다"}]}' }], output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } }, ...(over || {}) });
async function v2Setup(envPatch) {
  const worker = await loadNew();
  const env = { ...baseEnv(), ...(envPatch || {}) };
  const user = firstPtUser(newSource());
  const token = await mintPtToken(worker, env, user);
  const post = async (body, replies, headers) => {
    const m = mockFetch([{ match: 'api.anthropic.com', reply: (rec, i) => { const r = typeof replies === 'function' ? replies(rec, i) : replies[Math.min(i, replies.length - 1)]; if (r === 'throw') throw new TypeError('fetch failed'); return r.clone(); } }]);
    let r;
    try { r = await call(worker, env, 'POST', '/claude', { headers: headers || { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': token }, body: typeof body === 'string' ? body : JSON.stringify(body) }); }
    finally { m.restore(); }
    return { r, calls: m.calls };
  };
  return { worker, env, user, token, post };
}

async function claudeV2Tests() {
  await t('claude v2: 새 모델인데 PT 토큰 없음·틀림 → 400 model not allowed · PT 토큰만이면 통과', async () => {
    const s = await v2Setup();
    for (const h of [{ 'X-API-Key': KEY, 'Content-Type': 'application/json' }, { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': s.token.slice(0, -3) + 'AAA' }, { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': 'not-a-token' }]) {
      const x = await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6'))], h);
      assert.equal(x.r.status, 400); assert.equal(x.r.json.error, 'model not allowed'); assert.equal(x.r.json.detail, '허용 모델: claude-haiku-4-5'); assert.equal(x.calls.length, 0);
    }
    assert.equal(s.env.BUCKET.keys('__meta/ai').length, 0, '거절된 요청은 횟수에 세지 않음');
    // 공용 열쇠 없이 PT 토큰만: 잠금 마지막 단계(LEGACY_KEY_OFF=1) 뒤에도 PT 앱이 쓰도록 PT 토큰만으로 받는다 (tests/pt/lock_ready.test.mjs)
    const noKey = await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6'))], { 'Content-Type': 'application/json', 'X-PT-Token': s.token });
    assert.equal(noKey.r.status, 200, 'PT 토큰만으로 됨'); assert.equal(noKey.calls.length, 1);
  });
  await t('claude v2: 맞는 PT 토큰 → 새 모양으로 조립 (output_config·fallbacks·beta, temperature 없음, 미리 채운 답 버림)', async () => {
    const s = await v2Setup();
    const x = await s.post(v2Body({
      max_tokens: 50000, temperature: 0.2, top_p: 0.9, top_k: 5, thinking: { type: 'adaptive' }, stop_sequences: ['x'], tools: [{ name: 't' }], stream: 'true', app: 'pt', metadata: { a: 1 },
      messages: [{ role: 'user', content: '{"segments":[]}' }, { role: 'assistant', content: '{' }, { role: 'assistant', content: '"a"' }],
    }), [jsonRes(antOk('claude-opus-5-6', [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: '{"exercises":[]}' }], { stop_details: null, container: { id: 'c' } }))]);
    assert.equal(x.r.status, 200);
    assert.equal(x.calls.length, 1);
    const c = x.calls[0];
    assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
    assert.deepEqual(c.headers, { 'content-type': 'application/json', 'x-api-key': ANT, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' });
    assert.deepEqual(c.json, {
      model: 'claude-opus-5-6', max_tokens: 32000, messages: [{ role: 'user', content: '{"segments":[]}' }], system: PT_SYS,
      output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } }, fallbacks: 'default',
    });
    // 응답: 글 블록만, 정해진 칸만
    assert.deepEqual(x.r.json, { id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text: '{"exercises":[]}' }], stop_reason: 'end_turn', stop_details: null, usage: { input_tokens: 1000, output_tokens: 200 } });
    assert.equal(x.r.headers['access-control-allow-origin'], '*'); assert.equal(x.r.headers['content-type'], 'application/json');
    const log = x.r.logs[0];
    assert.equal(log.model, 'claude-opus-5-6'); assert.equal(log.app, 'pt'); assert.equal(log.ti, 1000); assert.equal(log.to, 200); assert.equal(log.fbk, undefined); assert.equal(log.u, s.user);
    noSecrets(x.r.text); noSecrets(JSON.stringify(x.r.logs));
    // 횟수: PT 전용 칸
    assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1); assert.equal(s.env.BUCKET.keys('__meta/ai/').length, 0);
    // 사용량: usd·models
    const u = s.env.BUCKET.first('__meta/aiuse/');
    assert.deepEqual(u.apps.pt, { n: 1, in: 1000, out: 200, cr: 0, cw: 0, usd: 0.008 });
    assert.deepEqual(u.users[s.user], { n: 1, in: 1000, out: 200, cr: 0, cw: 0, usd: 0.008 });
    assert.deepEqual(u.models, { 'claude-opus-5-6': { n: 1, in: 1000, out: 200, usd: 0.008 } });
  });
  await t('claude v2: max_tokens 기본값·상한, output_config 잘못된 조각은 조용히 버림', async () => {
    const s = await v2Setup();
    const ok = [jsonRes(antOk('claude-sonnet-5-6'))];
    const sent = async (over) => (await s.post(v2Body({ model: 'claude-sonnet-5-6', ...over }), ok)).calls[0].json;
    assert.equal((await sent({ max_tokens: undefined })).max_tokens, 16000);
    assert.equal((await sent({ max_tokens: null })).max_tokens, 16000);
    assert.equal((await sent({ max_tokens: 4000 })).max_tokens, 4000);
    assert.equal((await sent({ max_tokens: 64 })).max_tokens, 64);
    assert.equal((await sent({ max_tokens: 32000 })).max_tokens, 32000);
    assert.equal((await sent({ max_tokens: 999999 })).max_tokens, 32000);
    assert.equal((await sent({ max_tokens: -5 })).max_tokens, 1);
    assert.deepEqual((await sent({ output_config: { effort: 'ultra', format: { type: 'json_schema', schema: SCHEMA }, task_budget: { type: 'tokens', total: 1 } } })).output_config, { format: { type: 'json_schema', schema: SCHEMA } });
    assert.deepEqual((await sent({ output_config: { effort: 'medium', format: { type: 'text' } } })).output_config, { effort: 'medium' });
    assert.deepEqual((await sent({ output_config: { effort: 'low', format: { type: 'json_schema', schema: [1] } } })).output_config, { effort: 'low' });
    assert.deepEqual((await sent({ output_config: { effort: 'xhigh', format: { type: 'json_schema', schema: { type: 'object', description: 'x'.repeat(40001) } } } })).output_config, { effort: 'xhigh' }, '스키마 4만 자 초과 → 버림');
    assert.equal('output_config' in (await sent({ output_config: 'high' })), false);
    assert.equal('output_config' in (await sent({ output_config: { effort: 5 } })), false);
    assert.equal('output_config' in (await sent({ output_config: undefined })), false);
    assert.equal('system' in (await sent({ system: undefined })), false);
    const s2 = await v2Setup({ PT_AI_MAX_TOKENS: '8000' });
    assert.equal((await s2.post(v2Body(), [jsonRes(antOk('claude-opus-5-6'))])).calls[0].json.max_tokens, 8000);
    assert.equal((await s2.post(v2Body({ max_tokens: undefined }), [jsonRes(antOk('claude-opus-5-6'))])).calls[0].json.max_tokens, 8000);
    const s3 = await v2Setup({ PT_AI_MAX_TOKENS: '64000' });
    assert.equal((await s3.post(v2Body({ max_tokens: 50000 }), [jsonRes(antOk('claude-opus-5-6'))])).calls[0].json.max_tokens, 50000);
  });
  await t('claude v2: 내용 검사 — 글만, assistant 만 남으면 400', async () => {
    const s = await v2Setup();
    const ok = [jsonRes(antOk('claude-opus-5-6'))];
    for (const messages of [[{ role: 'assistant', content: '{' }], [], 'x', [{ role: 'user', content: [{ type: 'image', source: {} }] }], [{ role: 'system', content: 'x' }]]) {
      const x = await s.post(v2Body({ messages }), ok);
      assert.equal(x.r.status, 400); assert.equal(x.r.json.error, 'unsupported content'); assert.equal(x.calls.length, 0);
    }
    const sys = await s.post(v2Body({ system: [{ type: 'tool_use' }] }), ok);
    assert.equal(sys.r.status, 400);
    assert.equal(s.env.BUCKET.keys('__meta/ai').length, 0);
    const mid = await s.post(v2Body({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }] }), ok);
    assert.equal(mid.calls[0].json.messages.length, 3, '가운데 assistant 메시지는 그대로');
  });
  await t('claude v2: Anthropic 400 → fallbacks·beta 빼고 한 번만 다시 (횟수는 1번만)', async () => {
    const s = await v2Setup();
    const x = await s.post(v2Body(), [jsonRes({ type: 'error', error: { type: 'invalid_request_error', message: 'fallbacks: Extra inputs are not permitted' } }, 400), jsonRes(antOk('claude-opus-5-6', [{ type: 'text', text: '{"exercises":[]}' }]))]);
    assert.equal(x.r.status, 200); assert.equal(x.calls.length, 2);
    assert.equal(x.calls[0].json.fallbacks, 'default'); assert.equal(x.calls[0].headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
    assert.equal('fallbacks' in x.calls[1].json, false); assert.equal('anthropic-beta' in x.calls[1].headers, false);
    const a = { ...x.calls[0].json }; delete a.fallbacks;
    assert.deepEqual(x.calls[1].json, a, '나머지 본문은 같음');
    assert.equal(x.r.logs[0].fbk, 1);
    assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1);
    const y = await s.post(v2Body(), [jsonRes({ type: 'error', error: { type: 'invalid_request_error', message: 'schema is invalid' } }, 400)]);
    assert.equal(y.calls.length, 2, '두 번 다 400 이면 거기서 끝'); assert.equal(y.r.status, 400); assert.equal(y.r.json.error.message, 'schema is invalid');
    assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 2);
  });
  await t('claude v2: 수업 중간 정리는 일지 정리와 따로 센다. 설정으로 끄면 받지 않고, /__ver 에서도 빠진다', async () => {
    const MID = '당신은 퍼스널 트레이닝 수업을 옆에서 따라 듣는 보조자입니다.', H = 'claude-haiku-5-5', okH = [jsonRes(antOk(H))], mid = (o) => v2Body({ model: H, system: MID, ...(o || {}) });
    const s = await v2Setup({ PT_AI_DAILY_CAP: '1', PT_MID_DAILY_CAP: '2' }), n = (k) => (s.env.BUCKET.first('__meta/' + k + '/') || {}).n;
    for (let i = 0; i < 2; i++) { const x = await s.post(mid(), okH); assert.deepEqual([x.r.status, x.calls.length], [200, 1]); }
    const over = await s.post(mid(), okH); assert.deepEqual([over.r.status, over.r.json.error, over.calls.length], [429, 'daily-cap', 0]);
    assert.deepEqual([n('ai-mid'), n('ai-pt')], [2, undefined], '일지 정리의 횟수는 그대로다');
    assert.equal((await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6'))])).r.status, 200, '중간 정리가 한도를 다 써도 일지는 정리한다');
    assert.equal((await s.post(mid({ model: 'claude-opus-5-6' }), okH)).r.status, 429, '비싼 모델은 중간 정리라고 적어 보내도 일지 정리의 횟수로 센다'); assert.deepEqual([n('ai-mid'), n('ai-pt')], [2, 1]);
    const u = s.env.BUCKET.first('__meta/aiuse/'); assert.deepEqual([u.apps['pt-mid'].n, u.apps['pt-mid'].usd, u.apps.pt.n], [2, 0.0004, 1]);
    const off = await v2Setup({ PT_MID: ' 0 ' }), y = await off.post(mid(), okH); assert.deepEqual([y.r.status, y.r.json.error, y.calls.length, off.env.BUCKET.keys('__meta/ai-').length], [501, 'mid-off', 0, 0]);
    assert.equal((await off.post(v2Body({ model: H }), okH)).r.status, 200, '다른 일에 쓰는 것은 그대로');
    const ver = async (env) => { const j = (await call(s.worker, { ...baseEnv(), ...env }, 'GET', '/__ver')).json; return ['mid' in j, j.job]; };
    assert.deepEqual([await ver({}), await ver({ PT_MID: '0' }), await ver({ PT_AI_MODELS: 'claude-opus-5-6,claude-sonnet-5-6' }), await ver({ PT_MID: '1' })], [[true, { v: 1 }], [false, { v: 1 }], [false, { v: 1 }], [true, { v: 1 }]]);
  });
  await t('claude v2: 말로 고치기는 사용량에 pt-fix 로 적는다', async () => {
    const s = await v2Setup(); await s.post(v2Body({ model: 'claude-haiku-5-5', system: '당신은 퍼스널 트레이닝 운동 카드 한 장을 트레이너의 말대로 고치는 보조자입니다.' }), [jsonRes(antOk('claude-haiku-5-5'))]);
    assert.deepEqual([Object.keys(s.env.BUCKET.first('__meta/aiuse/').apps), s.env.BUCKET.first('__meta/ai-pt/').n], [['pt-fix'], 1]);
  });
  await t('claude v2: haiku-5-5 는 fallbacks 없이, 400 이어도 다시 보내지 않음', async () => {
    const s = await v2Setup();
    const x = await s.post(v2Body({ model: 'claude-haiku-5-5' }), [jsonRes(antOk('claude-haiku-5-5'))]);
    assert.equal('fallbacks' in x.calls[0].json, false); assert.equal('anthropic-beta' in x.calls[0].headers, false);
    assert.equal(x.calls[0].json.output_config.effort, 'high');
    const y = await s.post(v2Body({ model: 'claude-haiku-5-5' }), [jsonRes({ type: 'error', error: { message: 'bad' } }, 400)]);
    assert.equal(y.calls.length, 1); assert.equal(y.r.status, 400);
    assert.deepEqual(s.env.BUCKET.first('__meta/aiuse/').models['claude-haiku-5-5'], { n: 1, in: 1000, out: 200, usd: 0.0002 });
  });
  await t('claude v2: 응답 — 글 블록만 / 글이 없어도 200 + 실제 stop_reason / 오류는 그대로', async () => {
    const s = await v2Setup();
    const a = await s.post(v2Body(), [jsonRes(antOk('claude-opus-4-8', [{ type: 'fallback', from: 'claude-opus-5-6' }, { type: 'thinking', thinking: 'x', signature: 's' }, { type: 'text', text: '첫째' }, { type: 'tool_use', id: 't', name: 'n', input: {} }, { type: 'text', text: '둘째', citations: [] }]))]);
    assert.deepEqual(a.r.json.content, [{ type: 'text', text: '첫째' }, { type: 'text', text: '둘째' }]);
    assert.equal(a.r.json.model, 'claude-opus-4-8');
    assert.equal(a.r.logs[0].model, 'claude-opus-4-8');
    const b = await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6', [], { stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'general_harms', explanation: null } }))]);
    assert.equal(b.r.status, 200); assert.deepEqual(b.r.json.content, []); assert.equal(b.r.json.stop_reason, 'refusal'); assert.deepEqual(b.r.json.stop_details, { type: 'refusal', category: 'general_harms', explanation: null });
    const c = await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6', [{ type: 'thinking', thinking: '', signature: 's' }], { stop_reason: 'max_tokens' }))]);
    assert.deepEqual(c.r.json.content, []); assert.equal(c.r.json.stop_reason, 'max_tokens');
    const d = await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6', [{ type: 'text', text: '{"exer' }], { stop_reason: 'schema_enforcement_failed' }))]);
    assert.equal(d.r.json.stop_reason, 'schema_enforcement_failed');
    const errBody = JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    for (const st of [401, 403, 404, 429, 500, 529]) {
      const e = await s.post(v2Body(), [new Response(errBody, { status: st })]);
      assert.equal(e.r.status, st); assert.equal(e.r.text, errBody); assert.equal(e.calls.length, 1);
    }
    const f = await s.post(v2Body(), [new Response('<html>gateway</html>', { status: 200 })]);
    assert.equal(f.r.status, 200); assert.equal(f.r.text, '<html>gateway</html>', '읽을 수 없는 200 은 손대지 않고 그대로');
    const g = await s.post(v2Body(), ['throw']);
    assert.equal(g.r.status, 502); assert.deepEqual(g.r.json, { error: 'anthropic fetch failed' });
    // 대체 모델(opus-4-8)이 답한 건의 단가는 그 모델 것: 1000×$5 + 200×$25 = $0.01
    assert.deepEqual(s.env.BUCKET.first('__meta/aiuse/').models['claude-opus-4-8'], { n: 1, in: 1000, out: 200, usd: 0.01 });
  });
  await t('claude v2: 본문 크기 — 300KB 통과, 600KB 초과 413', async () => {
    const s = await v2Setup();
    const big = await s.post(v2Body({ messages: [{ role: 'user', content: 'ㄱ'.repeat(110000) }] }), [jsonRes(antOk('claude-opus-5-6'))]);
    assert.equal(big.r.status, 200, '새 모델 요청은 256KB 를 넘어도 됨');
    assert.equal(big.calls[0].json.messages[0].content.length, 110000);
    const over = await s.post(v2Body({ messages: [{ role: 'user', content: 'ㄱ'.repeat(210000) }] }), [jsonRes(antOk('claude-opus-5-6'))]);
    assert.equal(over.r.status, 413); assert.equal(over.r.json.error, 'body too large (600KB max)'); assert.equal(over.calls.length, 0);
    const legacyBig = await s.post({ model: 'claude-haiku-4-5', max_tokens: 100, messages: [{ role: 'user', content: 'ㄱ'.repeat(110000) }] }, [jsonRes(antOk('claude-haiku-4-5'))]);
    assert.equal(legacyBig.r.status, 413, 'PT 토큰이 있어도 기존 모델은 256KB 상한 그대로'); assert.equal(legacyBig.r.json.error, 'body too large (256KB max)');
    const bad = await s.post('{not json', [jsonRes(antOk('x'))]);
    assert.equal(bad.r.status, 400); assert.deepEqual(bad.r.json, { error: 'bad json' });
  });
  await t('claude v2: 하루 횟수는 골프와 따로, PT_AI_MODELS 로 모델 제한', async () => {
    const s = await v2Setup({ PT_AI_DAILY_CAP: '1', AI_DAILY_CAP: '1', PT_AI_MODELS: 'claude-sonnet-5-6' });
    const ok = (rec) => jsonRes(antOk(rec.json.model));
    const denied = await s.post(v2Body(), ok);
    assert.equal(denied.r.status, 400, 'PT_AI_MODELS 에 없는 새 모델'); assert.equal(denied.r.json.error, 'model not allowed');
    assert.equal((await s.post(v2Body({ model: 'claude-sonnet-5-6' }), ok)).r.status, 200);
    const capped = await s.post(v2Body({ model: 'claude-sonnet-5-6' }), ok);
    assert.equal(capped.r.status, 429); assert.equal(capped.r.json.error, 'daily-cap'); assert.ok(capped.r.json.detail.indexOf('1회') !== -1); assert.ok(Number(capped.r.headers['retry-after']) > 0); assert.equal(capped.calls.length, 0);
    const golf = await s.post(golfBody(), ok, { 'X-API-Key': KEY, 'Content-Type': 'application/json' });
    assert.equal(golf.r.status, 200, 'PT 가 상한에 걸려도 골프는 됨');
    assert.equal(s.env.BUCKET.first('__meta/ai/').n, 1); assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1);
    const u = s.env.BUCKET.first('__meta/aiuse/');
    assert.equal(u.apps.golf.n, 1); assert.equal(u.apps.golf.usd, 0.002); assert.equal(u.apps.pt.usd, 0.004);
    assert.deepEqual(Object.keys(u.models).sort(), ['claude-haiku-4-5', 'claude-sonnet-5-6']);
  });
  await t('사용량: 서버를 바꾼 날, 예전 워커가 적어 둔 호출의 금액도 usd 에 들어감', async () => {
    const s = await v2Setup();
    const oldW = await loadBase();
    const haiku = () => jsonRes(antOk('claude-haiku-4-5', null, { usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 1000, cache_creation_input_tokens: 400 } }));   // $0.001 + 0.001 + 0.0001 + 0.0005 = $0.0026
    const ptLegacy = JSON.stringify({ model: 'claude-haiku-4-5', max_tokens: 100, system: PT_SYS, messages: [{ role: 'user', content: '{}' }] });
    const m = mockFetch([{ match: 'api.anthropic.com', reply: haiku }]);
    try {
      for (let i = 0; i < 3; i++) await call(oldW, s.env, 'POST', '/claude', { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(golfBody()) });
      await call(oldW, s.env, 'POST', '/claude', { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': s.token }, body: ptLegacy });
    } finally { m.restore(); }
    const before = s.env.BUCKET.first('__meta/aiuse/');
    assert.equal(before.apps.golf.n, 3); assert.equal(before.apps.golf.usd, undefined); assert.equal(before.users[s.user].n, 1);
    for (let i = 0; i < 2; i++) await s.post(golfBody(), haiku, { 'X-API-Key': KEY, 'Content-Type': 'application/json' });
    await s.post(v2Body(), () => jsonRes(antOk('claude-opus-5-6')));
    const u = s.env.BUCKET.first('__meta/aiuse/');
    assert.equal(u.apps.golf.n, 5); assert.equal(u.apps.golf.usd, 0.013, '예전 3번 + 새 2번, 한 번에 $0.0026 (예전 몫은 한 번만 더함)');
    assert.equal(u.apps.pt.n, 2); assert.equal(u.apps.pt.usd, 0.0106, '예전 haiku 0.0026 + 새 opus 0.008');
    assert.equal(u.users[s.user].n, 2); assert.equal(u.users[s.user].usd, 0.0106);
  });
  await t('claude v2: 다음 수업 계획 요청은 pt-plan 으로 집계, /pt-usage 모양 그대로', async () => {
    const s = await v2Setup({ ADMIN_KEY: ADMIN });
    // 안내문(system) 없는 짧은 확인 요청(앱의 '새 모델 연결 확인') → golf 가 아니라 check 로
    const chk = await s.post({ model: 'claude-opus-5-6', max_tokens: 64, messages: [{ role: 'user', content: '"확인"이라고만 답하세요.' }], output_config: { effort: 'low' } }, [jsonRes(antOk('claude-opus-5-6', [{ type: 'text', text: '확인' }], { usage: { input_tokens: 20, output_tokens: 5 } }))]);
    assert.equal(chk.r.status, 200); assert.equal(chk.r.json.content[0].text, '확인');
    assert.deepEqual(chk.calls[0].json, { model: 'claude-opus-5-6', max_tokens: 64, messages: [{ role: 'user', content: '"확인"이라고만 답하세요.' }], output_config: { effort: 'low' }, fallbacks: 'default' });
    assert.equal(s.env.BUCKET.first('__meta/aiuse/').apps.check.n, 1); assert.equal(s.env.BUCKET.first('__meta/aiuse/').apps.golf, undefined);
    await s.post(v2Body({ system: '당신은 퍼스널 트레이닝 다음 수업 계획을 세우는 보조자입니다.', model: 'claude-sonnet-5-6', max_tokens: 4000 }), [jsonRes(antOk('claude-sonnet-5-6', null, { usage: { input_tokens: 2000, output_tokens: 500, cache_read_input_tokens: 1000, cache_creation_input_tokens: 400 } }))]);
    const u = s.env.BUCKET.first('__meta/aiuse/');
    // 2000×2 + 500×10 + 1000×0.1 + 400×2×1.25 = 4000 + 5000 + 100 + 1000 = 10100 → $0.0101
    assert.deepEqual(u.apps['pt-plan'], { n: 1, in: 2000, out: 500, cr: 1000, cw: 400, usd: 0.0101 });
    const r = await call(s.worker, s.env, 'GET', '/pt-usage', { headers: { 'X-Admin-Key': ADMIN } });
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.json), ['ok', 'since', 'days']);
    assert.deepEqual(Object.keys(r.json.days[0]), ['day', 'apps', 'users']);
    assert.equal(r.json.days[0].apps['pt-plan'].usd, 0.0101);
  });
  await t('claude v2: 같은 워커에서 기존 haiku 요청은 예전 워커와 똑같이 나감', async () => {
    const s = await v2Setup();
    await s.post(v2Body(), [jsonRes(antOk('claude-opus-5-6'))]);
    const legacyReq = { model: 'claude-haiku-4-5', max_tokens: 9000, temperature: 0.2, system: PT_SYS, messages: [{ role: 'user', content: '{}' }, { role: 'assistant', content: '{' }], output_config: { effort: 'high' } };
    const reply = () => [jsonRes(antOk('claude-haiku-4-5-20251001', [{ type: 'text', text: '"a":1}' }]))];
    const now = await s.post(legacyReq, reply());
    const oldW = await loadBase();
    const oldEnv = baseEnv();
    const oldTok = await mintPtToken(oldW, oldEnv, s.user);
    const m = mockFetch([{ match: 'api.anthropic.com', reply: () => reply()[0] }]);
    let before;
    try { before = await call(oldW, oldEnv, 'POST', '/claude', { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': oldTok }, body: JSON.stringify(legacyReq) }); }
    finally { m.restore(); }
    assert.deepEqual(upstreamView(now.calls), upstreamView(m.calls));
    assert.equal(now.r.status, before.status); assert.equal(now.r.text, before.text); assert.deepEqual(now.r.headers, before.headers);
    assert.equal(now.calls[0].json.temperature, 0.2); assert.equal(now.calls[0].json.max_tokens, 4096); assert.equal(now.calls[0].json.messages.length, 2);
    assert.equal(s.env.BUCKET.first('__meta/ai/').n, 1); assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1);
    const u = s.env.BUCKET.first('__meta/aiuse/');
    assert.equal(u.apps.pt.n, 2); assert.equal(u.apps.pt.usd, 0.01, '0.008(opus) + 0.002(haiku)');
    assert.deepEqual(u.models['claude-haiku-4-5'], { n: 1, in: 1000, out: 200, usd: 0.002 }, '응답 모델의 날짜 꼬리표는 떼고 적음');
  });
}

// ───────────────────────── 5. /claude 새 모델 길 — 흘려보내기(stream) ─────────────────────────
const enc = new TextEncoder();
const sse = (type, body) => 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...body }) + '\n\n';
const sseStart = (model, usage) => sse('message_start', { message: { id: 'msg_s', type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: usage || { input_tokens: 1000, cache_creation_input_tokens: 400, cache_read_input_tokens: 2000, output_tokens: 1 } } });
const sseText = (i, texts) => sse('content_block_start', { index: i, content_block: { type: 'text', text: '' } }) + texts.map((x) => sse('content_block_delta', { index: i, delta: { type: 'text_delta', text: x } })).join('') + sse('content_block_stop', { index: i });
const sseEnd = (usage, stop) => sse('message_delta', { delta: { stop_reason: stop || 'end_turn', stop_sequence: null }, usage: usage || { output_tokens: 500 } }) + sse('message_stop', {});
const SSE_FULL = sseStart('claude-opus-5-6')
  + sse('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }) + sse('ping', {}) + sse('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'c2ln' } }) + sse('content_block_stop', { index: 0 })
  + sseText(1, ['{"exercises":[{"name":"스쿼트",', '"quote":"스쿼트 열다섯 개 갑니다"}]}', ' event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":999999}}\n\n'])
  + sseEnd({ output_tokens: 500 });
const cutAt = (bytes, size) => { const out = []; for (let i = 0; i < bytes.length; i += size) out.push(bytes.slice(i, i + size)); return out; };
const sseHead = { 'content-type': 'text/event-stream; charset=utf-8' };
// 조각 목록을 차례로 내보내는 가짜 Anthropic. opt.fail = 다 보낸 뒤 끊김, opt.stall = 다 보낸 뒤 조용히 있음
function sseRes(chunks, opt) {
  const o = opt || {}, st = { sent: 0, cancelled: false };
  const body = new ReadableStream({
    pull(c) {
      if (st.sent < chunks.length) { c.enqueue(chunks[st.sent++]); return undefined; }
      if (o.stall) return new Promise(() => { });
      if (o.fail) c.error(new TypeError('upstream reset')); else c.close();
      return undefined;
    },
    cancel() { st.cancelled = true; },
  }, { highWaterMark: 0 });
  return { st, res: new Response(body, { status: 200, headers: o.headers || sseHead }) };
}
async function streamPost(s, over, replies, signal) {
  const m = mockFetch([{ match: 'api.anthropic.com', reply: (rec, i) => replies[Math.min(i, replies.length - 1)] }]);
  try {
    const o = await openCall(s.worker, s.env, 'POST', '/claude', { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json', 'X-PT-Token': s.token }, body: JSON.stringify(v2Body({ max_tokens: 32000, stream: true, ...(over || {}) })), signal });
    return { ...o, calls: m.calls };
  } finally { m.restore(); }
}
const same = (got, want) => assert.ok(Buffer.compare(Buffer.from(got), Buffer.from(want)) === 0, '받은 바이트가 보낸 것과 다름');

async function claudeStreamTests() {
  const FULL = enc.encode(SSE_FULL);
  const noUsage = (s) => assert.equal(s.env.BUCKET.keys('__meta/aiuse/').length, 0);
  await t('claude 흘려보내기: 나가는 본문에 stream, 바이트 그대로, 머리말·로그, 하루 횟수는 셈', async () => {
    const s = await v2Setup();
    const up = sseRes(cutAt(FULL, 97));
    const x = await streamPost(s, { temperature: 0.2, messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: '{' }] }, [up.res]);
    assert.deepEqual(x.calls[0].json, { model: 'claude-opus-5-6', max_tokens: 32000, messages: [{ role: 'user', content: 'a' }], system: PT_SYS, output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } }, stream: true, fallbacks: 'default' });
    assert.equal(x.res.status, 200);
    assert.equal(x.res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    assert.equal(x.res.headers.get('cache-control'), 'no-store');
    assert.equal(x.res.headers.get('access-control-allow-origin'), '*');
    assert.equal(x.res.headers.get('x-content-type-options'), 'nosniff');
    same(await x.res.arrayBuffer(), FULL);
    const logs = await x.settle();
    assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1); assert.equal(s.env.BUCKET.keys('__meta/ai/').length, 0);
    assert.equal(logs.length, 1); assert.equal(logs[0].route, 'claude'); assert.equal(logs[0].sse, 1); assert.equal(logs[0].model, 'claude-opus-5-6'); assert.equal(logs[0].app, 'pt');
    noUsage(s);   // 토큰 수는 워커가 세지 않는다 — 앱이 POST /pt-usage 로 알려 준다
    noSecrets(JSON.stringify(logs));
  });
  // 가장 중요한 성질: 답의 조각을 워커 코드가 만지지 않는다. 만지면 무료 요금제 CPU 한도(요청당 10ms)를 넘겨 긴 정리가 중간에 끊긴다.
  await t('claude 흘려보내기: Anthropic 이 준 본문을 읽지도 갈라내지도 않고 그대로 응답에 싣는다', async () => {
    const s = await v2Setup();
    const up = sseRes(cutAt(FULL, 50));
    const touched = [];
    for (const k of ['getReader', 'tee', 'pipeTo', 'pipeThrough']) { const f = up.res.body[k]; up.res.body[k] = function (...a) { touched.push(k); return f.apply(this, a); }; }
    const x = await streamPost(s, {}, [up.res]);
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(touched, [], '워커가 본문을 직접 다룸: ' + touched.join());
    assert.ok(up.st.sent <= 2, '앱이 읽지 않는데 ' + up.st.sent + '조각을 끌어옴');
    assert.equal(x.pending.length, 0, '답이 나간 뒤에 남겨 둔 일이 없어야 함');
    same(await x.res.arrayBuffer(), FULL); await x.settle();
  });
  await t('claude 흘려보내기: 첫 조각은 다음 조각이 오기 전에 이미 도착, 앱이 끊으면 Anthropic 쪽도 끊음', async () => {
    const s = await v2Setup();
    const up = sseRes(cutAt(FULL, 50).slice(0, 1), { stall: true });
    const x = await streamPost(s, {}, [up.res]);
    const rd = x.res.body.getReader();
    same((await rd.read()).value, FULL.slice(0, 50));
    await rd.cancel(); await x.settle();
    assert.equal(up.st.cancelled, true);
    // 첫 조각이 오기도 전에 끊어도 같다
    const up2 = sseRes([], { stall: true });
    const y = await streamPost(s, {}, [up2.res]);
    await y.res.body.cancel(); await y.settle();
    assert.equal(up2.st.cancelled, true);
  });
  await t('claude 흘려보내기: Anthropic 쪽이 중간에 끊김 → 앱도 끊김으로 앎(정상 끝 아님)', async () => {
    const s = await v2Setup();
    const x = await streamPost(s, {}, [sseRes([enc.encode(sseStart('claude-opus-5-6'))], { fail: true }).res]);
    await assert.rejects(x.res.arrayBuffer());
    await x.settle(); noUsage(s);
  });
  await t('claude 흘려보내기: 읽을 수 없는 내용·오류 이벤트·글자 아닌 바이트도 그대로 통과', async () => {
    const all = Buffer.concat([enc.encode('data: {깨진 json\n\nevent: message_start\ndata: [1,2\n\n' + 'data: ' + 'x'.repeat(300000) + '\n\n'), new Uint8Array([255, 254, 10, 0, 13, 10, 10]), FULL, enc.encode(sse('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }))]);
    const s = await v2Setup();
    const x = await streamPost(s, {}, [sseRes(cutAt(new Uint8Array(all), 4096)).res]);
    same(await x.res.arrayBuffer(), all); await x.settle();
  });
  await t('claude 흘려보내기: Anthropic 400 → fallbacks 빼고 한 번 더 → 흘려보냄 / 오류는 상태·본문 그대로', async () => {
    const s = await v2Setup();
    const x = await streamPost(s, {}, [jsonRes({ type: 'error', error: { message: 'fallbacks: Extra inputs' } }, 400), sseRes(cutAt(FULL, 200)).res]);
    assert.equal(x.calls.length, 2);
    const a = { ...x.calls[0].json }; delete a.fallbacks;
    assert.deepEqual(x.calls[1].json, a); assert.equal(x.calls[1].json.stream, true); assert.equal('anthropic-beta' in x.calls[1].headers, false);
    same(await x.res.arrayBuffer(), FULL);
    const logs = await x.settle();
    assert.equal(logs[0].fbk, 1); assert.equal(s.env.BUCKET.first('__meta/ai-pt/').n, 1);
    const errBody = JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    for (const st of [400, 401, 429, 529]) {
      const e = await streamPost(await v2Setup(), { model: 'claude-haiku-5-5' }, [new Response(errBody, { status: st })]);
      assert.equal(e.res.status, st); assert.equal(e.res.headers.get('content-type'), 'application/json'); assert.equal(await e.res.text(), errBody); await e.settle(); assert.equal(e.calls.length, 1);
    }
  });
  await t('claude 흘려보내기: stream:true 인데 JSON 으로 온 200 은 기존 방식으로 / stream 이 true 가 아니면 보내지 않음', async () => {
    const s = await v2Setup();
    const x = await streamPost(s, {}, [jsonRes(antOk('claude-opus-5-6', [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: '본문' }]))]);
    assert.equal(x.res.headers.get('content-type'), 'application/json');
    assert.deepEqual((await x.res.json()).content, [{ type: 'text', text: '본문' }]); await x.settle();
    assert.equal(s.env.BUCKET.first('__meta/aiuse/').apps.pt.n, 1);
    for (const v of [false, 1, 'true', null, undefined]) {
      const y = await s.post(v2Body({ stream: v }), [jsonRes(antOk('claude-opus-5-6'))]);
      assert.equal('stream' in y.calls[0].json, false); assert.equal(y.r.headers['content-type'], 'application/json');
    }
  });
  // ── 흘려보낸 정리의 토큰 수를 앱이 알려 주는 길 (POST /pt-usage)
  const report = async (s, body, headers) => {
    const m = mockFetch([]);
    try { const r = await call(s.worker, s.env, 'POST', '/pt-usage', { headers: { 'Content-Type': 'application/json', 'X-API-Key': KEY, 'X-PT-Token': s.token, ...(headers || {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) }); assert.equal(m.calls.length, 0); return r; }
    finally { m.restore(); }
  };
  const USE = { input_tokens: 1000, cache_creation_input_tokens: 400, cache_read_input_tokens: 2000, output_tokens: 500 };
  await t('POST /pt-usage: 앱이 알려 준 토큰 수를 앱·사람·모델별로 더하고 달러로 적음, 다시 보내면 더해짐', async () => {
    const s = await v2Setup();
    // 1000×$4 + 400×$4×1.25 + 2000×$0.2 + 500×$20 = 4000 + 2000 + 400 + 10000 = 16400 → $0.0164
    const r = await report(s, { app: 'pt', model: 'claude-opus-5-6', usage: { ...USE, iterations: [{ a: 1 }], x: 'y' } });
    assert.equal(r.status, 200); assert.deepEqual(r.json, { ok: true });
    let u = s.env.BUCKET.first('__meta/aiuse/');
    const want = { n: 1, in: 1000, out: 500, cr: 2000, cw: 400, usd: 0.0164 };
    assert.deepEqual(u.apps, { pt: want }); assert.deepEqual(u.users, { [s.user]: want }); assert.deepEqual(u.models, { 'claude-opus-5-6': { n: 1, in: 1000, out: 500, usd: 0.0164 } });
    assert.equal(r.logs[0].route, 'pt-usage'); assert.equal(r.logs[0].app, 'pt'); assert.equal(r.logs[0].ti, 1000); assert.equal(r.logs[0].to, 500); assert.equal(r.logs[0].auth, 'pt');
    await report(s, { app: 'pt-plan', model: 'claude-sonnet-5-6-20261101', usage: { input_tokens: 10, output_tokens: 20 } });
    await report(s, { app: 'pt', model: 'claude-opus-5-6', usage: USE });
    u = s.env.BUCKET.first('__meta/aiuse/');
    assert.equal(u.apps.pt.n, 2); assert.equal(u.apps.pt.usd, 0.0328); assert.equal(u.apps['pt-plan'].out, 20); assert.equal(u.users[s.user].n, 3); assert.ok(u.models['claude-sonnet-5-6']);
    assert.equal(s.env.BUCKET.keys('__meta/ai-pt/').length, 0, '하루 횟수는 건드리지 않음');
    noSecrets(JSON.stringify(r.logs));
  });
  await t('POST /pt-usage: 토큰 없음·엉터리 토큰 401, 이상한 본문 400, 이상한 숫자는 합계를 망치지 않음', async () => {
    const s = await v2Setup();
    for (const tok of ['', 'ptk1.x.y', s.token.slice(0, -3) + 'abc']) { const r = await report(s, { app: 'pt', model: 'claude-opus-5-6', usage: USE }, { 'X-PT-Token': tok }); assert.equal(r.status, 401); }
    for (const b of ['', '{', '[]', 'null', '"a"', { usage: USE }, { app: 'golf', usage: USE }, { app: 'pt' }, { app: 'pt', usage: [] }, { app: 'pt', usage: 5 }, { app: 'pt', usage: { input_tokens: 0, output_tokens: 0 } }, { app: 'pt', usage: { input_tokens: 'x', output_tokens: -5 } }, { app: '__proto__', usage: USE }, { app: 'pt', usage: USE, pad: 'x'.repeat(5000) }]) {
      const r = await report(s, b); assert.equal(r.status, 400, JSON.stringify(b).slice(0, 60)); assert.equal(r.json.error, 'bad usage');
    }
    noUsage(s);
    await report(s, { app: 'pt', model: { a: 1 }, usage: { input_tokens: 1e300, output_tokens: 1.9, cache_read_input_tokens: null, cache_creation_input_tokens: NaN } });
    const u = s.env.BUCKET.first('__meta/aiuse/').apps.pt;
    assert.deepEqual(u, { n: 1, in: 5000000, out: 1, cr: 0, cw: 0 });   // 모르는 모델 → 달러는 적지 않음
    assert.equal((await report({ ...s, env: { ...s.env, BUCKET: { ...s.env.BUCKET, get: async () => { throw new Error('R2 down'); }, put: async () => { throw new Error('R2 down'); } } } }, { app: 'pt', model: 'claude-opus-5-6', usage: USE })).status, 503, '저장소가 고장 나면 503 (앱은 무시함)');
  });
}

await golfDifferential();
await ptSttTests();
await v5Tests();
await verTests();
await claudeV2Tests();
await claudeStreamTests();
console.log('\n' + (fails ? 'FAILED ' + fails + ' / ' + count : 'all ' + count + ' passed'));
process.exit(fails ? 1 : 0);
