#!/usr/bin/env node
/* HC) 녹음 끊김 알림이 끝에서 끝까지 가는지 본다: 앱 → 진짜 워커 코드(worker/golf-pt-storage-worker.js) → 잠긴 알림 → 진짜 서비스 워커 → 앱.
 * 가짜인 것은 R2 와 휴대폰 회사의 알림 서버뿐이다(폰에서 흉내인 것은 phone.js). 그 알림 서버 자리에서 이 시험이 서명을 확인하고, 폰의 열쇠로 풀어(서버와 다른 코드로) 나온 글을 그대로 폰에 넣는다.
 * 그 서버는 첫 연결을 거절한다(410: 끝난 연결). 앱이 연결을 새로 만들어 다시 적지 않으면 그 뒤로는 알림이 하나도 오지 않는다. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const phone = require('./phone');
if (!/'\/pt-push'/.test(fs.readFileSync(process.env.PT_WORKER_FILE || path.join(__dirname, '../../../worker/golf-pt-storage-worker.js'), 'utf8'))) { console.log('SKIP hc-alert: 이 저장소의 서버 파일에 아직 알림 길(/pt-push)이 없습니다.'); process.exit(0); }

const ua = crypto.createECDH('prime256v1'), secret = crypto.randomBytes(16); ua.generateKeys();   // 이 폰의 알림 열쇠
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
// 폰이 하듯이 푼다(RFC 8291 · 8188 aes128gcm)
function open(b) {
  const from = b.subarray(21, 21 + b[20]), data = b.subarray(21 + b[20]), hk = (key, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));
  const ikm = hk(ua.computeSecret(from), secret, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), from]), 32), salt = b.subarray(0, 16);
  const d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)); d.setAuthTag(data.subarray(-16));
  const p = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]); let i = p.length - 1; while (i > 0 && p[i] === 0) i--;
  if (p[i] !== 2) throw new Error('마지막 덩어리 표시가 없습니다'); return p.subarray(0, i).toString('utf8');
}
// 알림 서버가 하듯이 서명을 확인한다(RFC 8292). key 는 폰이 연결할 때 받은 서버 열쇠와 같아야 한다(다르면 진짜 알림 서버는 403 으로 거절한다)
function signer(h) {
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), ?k=([\w-]+)$/.exec(h || ''), k = Buffer.from(m[4], 'base64url'), xy = (a, z) => k.subarray(a, z).toString('base64url');
  const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: xy(1, 33), y: xy(33, 65) } });
  return { ok: crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), key: Array.from(k), jwt: JSON.parse(Buffer.from(m[2], 'base64url')) };
}
const sent = [], logs = [], GONE = 'e2e-1'; let worker = null, env = null;
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const u = new URL(typeof input === 'string' ? input : input.url), h = new Headers(init.headers);
  if (u.hostname === 'api.groq.com') return J({ text: '벤치프레스 60킬로 10회 3세트', duration: 3, segments: [{ start: 0, end: 3, text: '벤치프레스 60킬로 10회 3세트', no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }] });
  if (u.hostname !== 'fcm.googleapis.com') throw new Error('시험에서 정하지 않은 바깥 주소: ' + u.hostname);
  sent.push({ at: Date.now(), to: u.pathname.split('/').pop(), ttl: Number(h.get('ttl')), enc: h.get('content-encoding'), topic: h.get('topic') || '', by: signer(h.get('authorization')), text: open(Buffer.from(init.body)) });
  return new Response('', { status: sent[sent.length - 1].to === GONE ? 410 : 201 });
};
async function real(req, res, u, body, r) {
  const h = new Headers(); Object.keys(req.headers).forEach((k) => { if (!/^(x-mock-host|host|connection|content-length|transfer-encoding)$/.test(k)) h.set(k, req.headers[k]); });
  if (r.route === 'pt-push') { const b = JSON.parse(body.toString('utf8')); r.op = b.op; r.push = b; delete b.t; }   // 로그인 토큰은 남기지 않는다
  const init = { method: req.method, headers: h }; if (body.length || /^(POST|PUT)$/.test(req.method)) init.body = body;
  const jobs = [], a = await worker.fetch(new Request('https://' + (r.host || 'store.example') + r.path + r.search, init), env, { waitUntil: (p) => jobs.push(Promise.resolve(p).catch(() => { })), passThroughOnException() { } });
  r.status = a.status; const buf = Buffer.from(await a.arrayBuffer()), out = {}; a.headers.forEach((v, k) => { if (k !== 'content-length') out[k] = v; });
  if (r.route === 'pt-push') r.ans = JSON.parse(buf.toString('utf8'));
  res.writeHead(a.status, out); res.end(buf); await Promise.all(jobs);
}
const print = console.log;
console.log = (...a) => { const s = a.join(' '); if (/^\s*[\[{]/.test(s) && !/^\[\d/.test(s)) logs.push(s); else print(...a); };   // 워커가 남기는 기록은 따로 모은다

require('./lib').flow('hc-alert', '진짜 워커 코드와 녹음 끊김 알림', phone.opt({ real }), async (t) => {
  const { page, ok, eq, step } = t, H = await import('../_worker_harness.mjs'), push = (op) => t.requests('pt-push').filter((r) => !op || r.op === op);
  worker = await H.loadNew(); env = { APP_API_KEY: String(t.cfg.R2_API_KEY || 'test-key'), GROQ_API_KEY: 'test-groq', BUCKET: H.fakeBucket(), PT_PUSH_APP: t.app };
  await phone.install(t, { p256dh: ua.getPublicKey().toString('base64url'), auth: secret.toString('base64url') });

  step('로그인 · 알림 켜기');
  await t.go(); await t.loginUI(); await t.onboard(); await t.wait(() => window.NG.AI.caps().at, null, 8000, '서버가 할 수 있는 일을 들음'); await t.go('#/settings');
  await t.wait(() => document.querySelector('#alert-card [data-act="alertOn"]'), null, 5000, '진짜 /__ver 를 듣고 켜기 버튼이 나옴'); await t.sleep(500); await t.act('alertOn').click();   // 앞의 버튼과 같은 자리라, 사람보다 빨리 누르면 앱이 두 번 톡톡 누른 것으로 본다
  await t.wait(() => /켜짐/.test(document.querySelector('#alert-card .conn-v').textContent), null, 15000, '켜짐');
  eq([push().map((r) => [r.op, r.status]), push('sub')[0].ans, env.BUCKET.keys('__live/sub/').length], [[['key', 200], ['sub', 200]], { ok: 1, last: null }, 1], '서버가 이 폰을 적었다');

  step('시험 알림: 알림 서버가 이 연결은 끝났다고 한다');
  const P = await phone.connect(t), kinds = () => sent.map((x) => JSON.parse(x.text).kind), said = (re, ms, what) => t.wait((x) => new RegExp(x).test(document.querySelector('#alert-card').textContent), re, ms, what);
  const t0 = Date.now(); await t.act('alertTest').click(); await said('지금 화면을 끄세요', 5000, '서버가 맡음');
  const mid = await t.addMember({ name: '김회원', pack: 10 }); await t.consent(mid); await t.go('#/settings');
  await t.until(() => sent.length, 12000, '서버가 시험 알림을 보냄'); ok(sent[0].at - t0 > 9500 && sent[0].at - t0 < 12000, '10초 뒤', sent[0].at - t0);
  await said('마지막 알림을 보내지 못했습니다', 9000, '실패를 설정에 적음'); eq([push('sub').map((r) => r.push.sub.endpoint.split('/').pop()), env.BUCKET.keys('__live/sub/').map((k) => env.BUCKET.json(k).ep.split('/').pop())], [['e2e-1', 'e2e-1', 'e2e-2'], ['e2e-2']], '연결을 새로 만들어 서버에 다시 적었다');

  step('수업 중 화면이 꺼진다');
  const sid = await t.startLesson(mid); await t.until(() => push('beat').length && push('beat')[0].ans, 5000, '첫 신호'); eq(push('beat')[0].ans, { ok: 1, sub: true }, '서버가 이 폰을 안다');
  const run = push('beat')[0].push.run, h0 = Date.now(); await page.evaluate(() => window.__hide(true)); await t.sleep(5600);   // 앱이 5초 뒤에 띄운다. 띄우는 사이에 목록을 자꾸 물으면 크로미움이 그 알림을 목록에서 빠뜨리는 일이 있다
  await t.until(async () => (await P.notes()).length, 4000, '앱이 스스로 띄움'); const mine = (await P.notes())[0];
  await t.until(() => sent.length > 1, 9000, '서버가 알림을 보냄'); ok(sent[1].at - h0 > 5500 && sent[1].at - h0 < 9000, '몇 초 기다렸다가 보냈다', sent[1].at - h0);
  const s = sent[1], key = await page.evaluate(() => JSON.parse(localStorage.getItem('e2e_sub'))); eq([s.to, s.enc, s.ttl > 0 && s.ttl <= 120, s.by.ok, s.by.jwt.aud], ['e2e-2', 'aes128gcm', true, true, 'https://fcm.googleapis.com'], '이 폰의 새 주소로, 서명해서, 잠가서 보냈다');
  eq(s.by.key, key, '폰이 연결할 때 받은 그 열쇠로 서명했다'); ok(s.by.jwt.exp > Date.now() / 1000 && s.by.jwt.exp <= Date.now() / 1000 + 86400 && /^(https:|mailto:)/.test(s.by.jwt.sub), '서명의 기한과 보낸 곳', s.by.jwt);
  await P.deliver(s.text); const got = await P.notes(); eq(got.map((n) => [n.title, n.body, n.tag, n.lang]), [[mine.title, mine.body, mine.tag, 'ko']], '서버와 앱의 글·꼬리표가 같아 하나로 합쳐진다'); eq([mine.tag, got[0].data], ['rec-' + run, { kind: 'cut', url: t.app + '#rec' }], '누르면 갈 곳'); eq((await P.shown()).slice(-1)[0].slice(1), [false, false], '두 번 울리지 않는다');

  step('알림을 누르고 돌아온다 · 잠깐 나갔다 온다');
  await P.tap(mine.tag); await t.wait((id) => location.hash === '#/lesson/' + id, sid, 5000, '수업 화면'); await page.evaluate(() => window.__hide(false)); await t.until(() => push('back').length && push('back')[0].ans, 5000, '이어졌다고 알림');
  await t.sleep(700); await page.evaluate(() => window.__hide(true)); await t.sleep(2000); await page.evaluate(() => window.__hide(false)); await t.until(() => push('back').length > 1, 5000, '두 번째도 이어짐'); eq([push('hid').map((r) => r.push.n), push('back').map((r) => r.push.n)], [[1, 2], [1, 2]], '끊김 번호');
  await t.until(() => push('beat').slice(-1)[0].t > push('back')[1].t && push('beat').slice(-1)[0].ans, 13000, '그 뒤의 신호'); eq(sent.length, 2, '금방 돌아온 것은 알리지 않는다');

  step('수업을 취소하고 다시 시험한다');
  await t.act('lessonMenu').click(); await t.act('cancelLesson').click(); await t.act('confirmOk').click(); await t.until(() => push('end').some((r) => r.push.run === run), 5000, '그만이라고 알림'); const quiet = Math.max(h0 + 30000, Date.now() + 26500);
  await t.wait(() => !window.NG.M.live() && location.hash === '#/', null, 8000, '수업 취소'); await t.go('#/settings'); await t.act('alertTest').click(); await t.until(() => sent.length > 2, 13000, '새 연결로 시험 알림'); await P.deliver(sent[2].text); eq((await P.notes()).map((n) => [n.title, n.data.kind]), [['시험 알림입니다', 'test']], '폰에서 풀어 그대로 뜬다'); await P.tap('rec-test'); await said('시험 알림을 보냈습니다', 9000, '결과를 듣고 설정에 적음');
  await t.sleep(quiet - Date.now()); eq(kinds(), ['test', 'cut', 'test'], '돌아온 뒤와 끝낸 뒤에는 두 번째 알림도, 신호가 끊겼다는 알림도 없다');
  await t.act('alertOff').click(); await t.until(() => push('unsub').some((r) => r.ans), 5000, '끄기'); await t.sleep(200); eq(env.BUCKET.keys('__live/sub/'), [], '서버에서 이 폰을 지웠다');
  const kept = env.BUCKET.keys('__live/').map((k) => k + JSON.stringify(env.BUCKET.json(k))).join('\n'), all = kept + logs.join('\n'); ok(kept.length && !/김회원|벤치프레스/.test(all) && all.indexOf(secret.toString('base64url')) < 0 && push().every((r) => r.status === 200), '서버가 적어 둔 것과 기록에 회원 이름·수업 글·폰의 열쇠가 없다', push().filter((r) => r.status !== 200).map((r) => [r.op, r.status]));
});
