#!/usr/bin/env node
/* HB) 진짜 워커 코드(worker/golf-pt-storage-worker.js)에 새 받아쓰기 차례(eng=v5)를 붙여 본다. 가짜인 것은 워커 바깥(OpenRouter · Groq · Anthropic · R2)뿐이다.
 * OpenRouter 가 폰의 녹음 형식을 거절하면 앱이 WAV 로 바꿔 다시 보내 그 글을 저장하는지, 잔액이 비면 Groq 의 글이 들어오고 알림이 보이는지를 앱과 워커의 실제 약속대로 확인한다. */
'use strict';
const fs = require('fs');
const path = require('path');
const D = require('./data');
if (!/'v5'/.test(fs.readFileSync(path.join(__dirname, '../../../worker/golf-pt-storage-worker.js'), 'utf8'))) { console.log('SKIP hb-real5: 이 저장소의 서버 파일이 아직 eng=v5 를 모릅니다.'); process.exit(0); }
const up = []; let H = null, worker = null, env = null, mode = 'fmt';
const HEARD = '오늘은 하체 먼저 하겠습니다. 스쿼트 20kg으로 10회씩 4세트 진행합니다.', SAID = '오늘은 하체부터 할게요 스쿼트 이십 킬로로 열 번씩 네 세트 갑니다';
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const url = typeof input === 'string' ? input : input.url, h = new URL(url).host, c = { host: h }; up.push(c);
  if (h === 'openrouter.ai') {
    let model, bytes;
    if (typeof init.body === 'string') { const j = JSON.parse(init.body); model = j.model; const a = JSON.stringify(j).match(/"data":"([^"]{8})/); bytes = a ? Buffer.from(a[1], 'base64') : Buffer.alloc(0); }
    else { model = init.body.get('model'); const f = init.body.get('file'); bytes = Buffer.from(await f.arrayBuffer()); c.type = f.type; c.name = f.name; c.size = f.size; }
    c.model = model; c.wav = bytes.slice(0, 4).toString('latin1') === 'RIFF';
    if (mode === 'q') return J({ error: { message: 'Insufficient credits. Add more using https://openrouter.ai/settings/credits', code: 402 } }, 402);
    if (/mai/.test(model)) return c.wav ? J({ text: HEARD, usage: { seconds: 3, cost: 0.000125 } }) : J({ error: { message: 'Provider returned error', code: 400 } }, 400);
    return J({ text: SAID, usage: { seconds: 3, cost: 0.0003 } });
  }
  if (h === 'api.groq.com') { c.model = init.body.get('model'); return J({ text: SAID, duration: 3, segments: [{ start: 0, end: 3, text: SAID, no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }] }); }
  if (h === 'api.anthropic.com') return J({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 529);
  throw new Error('시험에서 정하지 않은 바깥 주소: ' + h);
};
async function real(req, res, u, body, r, storage) {
  if (!storage) { r.note = 'down'; return res.destroy(); }
  const h = new Headers(); Object.keys(req.headers).forEach((k) => { if (!/^(x-mock-host|host|connection|content-length|transfer-encoding)$/.test(k)) h.set(k, req.headers[k]); });
  if (r.route === 'stt') { r.head = body.slice(0, 4).toString('latin1'); r.eng = new URL('http://x' + r.path + r.search).searchParams.get('eng') || ''; }
  const init = { method: req.method, headers: h }; if (body.length || /^(POST|PUT)$/.test(req.method)) init.body = body;
  const jobs = [], a = await worker.fetch(new Request('https://' + r.host + r.path + r.search, init), env, { waitUntil: (p) => jobs.push(Promise.resolve(p).catch(() => { })), passThroughOnException() { } });
  r.status = a.status; const buf = Buffer.from(await a.arrayBuffer()), out = {}; a.headers.forEach((v, k) => { if (k !== 'content-length') out[k] = v; });
  if (r.route === 'stt') { try { r.ans = JSON.parse(buf.toString('utf8')); } catch (e) { } }
  res.writeHead(a.status, out); res.end(buf); await Promise.all(jobs);
}
const print = console.log;
console.log = (...a) => { const s = a.join(' '); if (/^\s*[\[{]/.test(s) && !/^\[\d/.test(s)) return; print(...a); };

require('./lib').flow('hb-real5', '진짜 워커 코드와 새 받아쓰기 차례', { real }, async (t) => {
  const { page, ok, eq, step } = t;
  H = await import('../_worker_harness.mjs'); worker = await H.loadNew();
  env = { APP_API_KEY: String(t.cfg.R2_API_KEY || 'test-key'), OPENROUTER_API_KEY: 'test-or', GROQ_API_KEY: 'test-groq', ANTHROPIC_API_KEY: 'test-ant', BUCKET: H.fakeBucket() };
  t.secrets.texts = [HEARD, SAID]; t.secrets.priv.push('test-or', 'test-groq', 'test-ant'); t.okNet.push(['/claude', 529], ['/claude', 'net'], ['/claude', 502], ['/claude', 503]);
  await t.go(); await t.loginUI(); await t.onboard();
  const caps = await page.evaluate(async () => (await window.NG.AI.capsLoad(true)).stt); eq([caps.order, caps.engines], [['mai', 'scribe', 'large', 'turbo'], ['groq']], '진짜 /__ver 의 차례를 앱이 읽는다');
  const mid = await t.addMember({ name: '김회원', phone: '010-0000-0000', pack: 10 }); await t.consent(mid); await t.fastSegments();
  const sent = () => t.requests('stt').filter((r) => r.size);
  const lesson = async () => {
    const n = sent().length, m = up.length, sid = await t.startLesson(mid); await t.segAge(3000); await t.endLesson(); await t.until(() => sent().length > n, 15000, '보내기'); await t.wait((id) => !window.NG.pendingOf(id), sid, 20000, '받아쓰기 끝');
    return { req: sent().slice(n).map((r) => [r.eng, r.head === 'RIFF', r.status]), up: up.slice(m).filter((x) => /openrouter|groq/.test(x.host)).map((x) => [x.model, !!x.wav]), tx: (await t.s(sid)).tx.map((x) => [x.t, x.eng]), ans: sent().slice(n).map((r) => r.ans) };
  };
  step('형식 거절 → WAV'); let r = await lesson();
  eq([r.req, r.tx], [[['v5', false, 200], ['v5', true, 200]], [[HEARD, 'microsoft/mai-transcribe-2.5']]], '진짜 워커의 miss.fmt 를 보고 WAV 로 다시 보내 MAI 의 글을 저장한다');
  eq([r.ans[0].miss, r.ans[0].engine, r.ans[1].miss, r.ans[1].usd], [[{ k: 'mai', st: 400, fmt: 1 }], 'elevenlabs/scribe-v3', [], 0.000125], '워커의 답');
  r = await lesson(); eq(r.req, [['v5', true, 200]], '다음 구간은 처음부터 WAV');
  step('잔액 없음'); mode = 'q'; r = await lesson(); eq([r.req, r.tx, r.ans[0].miss], [[['v5', true, 200]], [[SAID, 'whisper-large-v3']], [{ k: 'mai', st: 402, q: 1 }]], 'Groq 의 글이 들어온다');
  await t.go('#/settings'); await page.waitForSelector('#conn-card .conn'); ok(/받아쓰기 잔액이 없어 예비 엔진\(Groq\)으로 받아쓰고 있습니다\. OpenRouter 를 충전하세요\./.test(await t.text('#conn-card')), '연결 상태에 한 줄');
});
