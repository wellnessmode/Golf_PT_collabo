#!/usr/bin/env node
/* H) 흉내가 아니라 저장소의 진짜 워커 코드(worker/golf-pt-storage-worker.js)를 이 컴퓨터에서 돌리고 앱을 붙인다.
 * 앱과 워커가 서로 다른 약속을 하고 있지 않은지 본다. 가짜인 것은 워커 바깥(ElevenLabs · Anthropic · R2)뿐이다. */
'use strict';
const { Readable } = require('stream');
const D = require('./data');
const { sseBytes, pieces, kindOf } = require('./server');

const up = [], logs = [], answers = { organize: D.LESSON_AI, plan: D.PLAN };
let H = null, worker = null, env = null;

// 말차례 → ElevenLabs 의 낱말 목록. 말하지 않은 소리(소리 사건)도 섞는다.
function scribe(seg) {
  const words = []; let at = 0.2;
  seg.turns.forEach((x) => x.t.split(' ').forEach((w) => {
    words.push({ text: w, start: at, end: at + 0.1, type: 'word', speaker_id: 'speaker_' + x.sp, logprob: -0.05 }, { text: ' ', start: at + 0.1, end: at + 0.12, type: 'spacing', speaker_id: 'speaker_' + x.sp }); at += 0.12;
  }));
  words.push({ text: '(음악)', start: at, end: at + 0.5, type: 'audio_event', speaker_id: null });
  return { language_code: 'kor', language_probability: 0.99, text: words.map((w) => w.text).join(''), words, audio_duration_secs: 10 };
}
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const url = typeof input === 'string' ? input : input.url, h = new URL(url).host, c = { host: h };
  up.push(c);
  if (h === 'api.elevenlabs.io') { const f = init.body; c.form = {}; for (const [k, v] of f.entries()) c.form[k] = typeof v === 'string' ? v : v.size; return J(scribe(up.filter((x) => x.host === h).length === 1 ? D.SEG1 : D.SEG3)); }
  if (h === 'api.anthropic.com') {
    const b = c.json = JSON.parse(init.body), text = JSON.stringify(answers[kindOf(b.system)]), usage = { input_tokens: 2000, output_tokens: 1500 };
    if (!b.stream) return J({ id: 'msg_1', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'thinking', thinking: '', signature: 'c2ln' }, { type: 'text', text }], stop_reason: 'end_turn', usage });
    return new Response(Readable.toWeb(Readable.from(pieces(sseBytes(b.model, text, 'end_turn', usage, -1), 5))), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  throw new Error('시험에서 정하지 않은 바깥 주소: ' + h);
};
async function real(req, res, u, body, r, storage) {
  if (!storage) { r.note = 'down'; return res.destroy(); }   // AI 전용 서버는 이 시험에 없다
  const h = new Headers(); Object.keys(req.headers).forEach((k) => { if (!/^(x-mock-host|host|connection|content-length|transfer-encoding)$/.test(k)) h.set(k, req.headers[k]); });
  const init = { method: req.method, headers: h }; if (body.length || /^(POST|PUT)$/.test(req.method)) init.body = body;
  const jobs = [], a = await worker.fetch(new Request('https://' + r.host + r.path + r.search, init), env, { waitUntil: (p) => jobs.push(Promise.resolve(p).catch(() => { })), passThroughOnException() { } });
  r.status = a.status;
  const out = {}; a.headers.forEach((v, k) => { if (k !== 'content-length') out[k] = v; });
  res.writeHead(a.status, out);
  if (a.body) for await (const x of a.body) { r.chunks = (r.chunks || 0) + 1; res.write(x); }
  res.end(); await Promise.all(jobs);
}
const print = console.log;
console.log = (...a) => { const s = a.join(' '); if (/^\s*[\[{]/.test(s) && !/^\[\d/.test(s)) logs.push(s); else print(...a); };   // 워커가 남기는 기록은 따로 모은다

require('./lib').flow('h-worker', '진짜 워커 코드에 붙여 보기', { real }, async (t) => {
  const { page, ok, eq, step } = t;
  H = await import('../_worker_harness.mjs');
  worker = await H.loadNew();
  env = { APP_API_KEY: String(t.cfg.R2_API_KEY || 'test-key'), ELEVENLABS_API_KEY: 'test-el', GROQ_API_KEY: 'test-groq', ANTHROPIC_API_KEY: 'test-ant', BUCKET: H.fakeBucket() };
  t.secrets.texts = D.words(D.SEG1).concat(D.words(D.SEG3)); t.secrets.priv.push('test-el', 'test-groq', 'test-ant');
  answers.organize = Object.assign({}, D.LESSON_AI, { exercises: [D.SQUAT, D.GHOST], homework: [], coaching: [D.LESSON_AI.coaching[0]] });

  step('로그인(비밀번호 처음 정하기) · 회원 · 동의');
  await t.go(); await t.loginUI(); await t.onboard();
  const caps = await page.evaluate(async () => { await window.NG.AI.capsLoad(); return window.NG.AI.caps(); });
  ok(caps.stt.v === 2 && caps.stt.engines.indexOf('scribe') >= 0 && caps.claude.v === 2 && caps.claude.stream === true, '진짜 /__ver 를 앱이 알아본다', caps);
  const mid = await t.addMember({ name: '김회원', phone: '010-0000-0000', pack: 10 });
  await t.consent(mid);
  step('수업 · 종료 · 정리');
  await t.fastSegments();
  const sid = await t.startLesson(mid); await t.segAge(5000);
  await t.endLesson();
  const s = await t.waitAi(sid, 'ok', 30000);
  ok(s.tx.length === 1 && s.tx[0].turns && s.tx[0].turns.length === 3 && /^A: .* B: 아 다리가 후들거려요\. A: /.test(s.tx[0].t) && s.tx[0].t.indexOf('(음악)') < 0, 'Scribe 낱말 → 말차례 → 앱의 글(소리 사건은 빠짐)', s.tx);
  const el = up.filter((x) => x.host === 'api.elevenlabs.io')[0];
  ok(el && el.form.file > 2000 && el.form.language_code === 'ko', '워커가 녹음을 ElevenLabs 로 보냄', el && el.form);
  const an = up.filter((x) => x.host === 'api.anthropic.com')[0].json, call = t.aiCalls('organize')[0];
  eq([an.model, an.stream, an.max_tokens, an.output_config.format.type, s.ai2.mode], ['claude-opus-5-6', true, 32000, 'json_schema', 'v2'], '정리 요청이 워커를 지나 그대로 전달됨');
  ok(call.status === 200 && call.chunks > 3, '답이 워커를 지나 흘러옴(' + call.chunks + '조각)');
  eq((await t.cards()).map((c) => [c.name, c.need]), [['스쿼트', true]], '근거 있는 운동만 제안');
  await t.waitPlan(sid);
  eq((await t.s(sid)).planState, 'ok', '다음 수업 계획도 됨');

  step('확정 · 회원 주소 올리기');
  await t.answer('스쿼트', 'aiOk'); await t.act('finalize').click();
  await t.sheet(/확신하지 못한 운동 1개.*랫풀다운.*원문에서 근거를 찾지 못함.*받아쓴 글에 없는 문장/); await page.locator('#sheet-root [data-act="finSusSkip"]').click();   // 지어낸 운동은 까닭과 함께 한 번 묻는다
  await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 6000, '확정');
  const pub = await page.evaluate((id) => window.NG.Live.publish(window.NG.M.member(id)), mid);
  ok(pub.ok, '운동일지를 진짜 PUT /ptr/<주소>.json 으로 올림', pub);
  const rid = await page.evaluate((id) => window.NG.M.member(id).rid, mid);
  const p = await t.openPage(t.app + 'log.html?i=' + rid), lt = await t.text('#rp', p);
  ok(/스쿼트/.test(lt) && /20kg/.test(lt) && !/랫풀다운/.test(lt), '회원이 여는 주소에서 읽힌다', lt);
  await t.shot('1-log', p); await p.close();
  await t.sleep(200);
  const all = logs.join('\n');
  ok(!/김회원|후들거려요|스쿼트 20킬로/.test(all) && all.indexOf(env.APP_API_KEY) < 0 && all.indexOf('test-ant') < 0, '워커가 남기는 기록에 이름·글·열쇠가 없다(' + logs.length + '줄)');
});
