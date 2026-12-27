// 잠금 준비 시험 — node tests/pt/lock_ready.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장 워커에 LEGACY_KEY_OFF=1(공용 열쇠 끔)을 넣은 뒤에도
//   PT 앱: 로그인 토큰(X-PT-Token)으로 사진·영상(ptm/)·운동일지(ptr/)·받아쓰기(/stt?app=pt)·AI 정리(/claude)가 되는지
//   지점 인바디 PC: 등록된 연결 코드의 열쇠로 암호화한 받은편지함(pti/<id>.json)만 올라가는지
// 그리고 PT 토큰으로 골프 앱 경로는 여전히 안 되는지 본다. 외부 서버는 부르지 않는다. 열쇠·비밀번호는 모두 지어낸 값.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { loadNew, newSource, fakeBucket, call, firstPtUser, mintPtToken } from './_worker_harness.mjs';

const KEY = 'test-app-key';
let fails = 0, count = 0;
async function t(name, fn) {
  count++;
  try { await fn(); console.log('ok ' + name); }
  catch (e) { fails++; console.log('NOT OK ' + name + '\n   ' + String((e && e.stack) || e).split('\n').join('\n   ')); }
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rid = (n) => b64u(crypto.randomBytes(n)).slice(0, n);
function newCode() { const id = rid(24), key = crypto.randomBytes(32); return { id, key, code: 'NGIB1.' + id + '.' + b64u(key) }; }
function seal(key, aadId, obj) {   // agent/inbody/inbody-agent.js 의 ptSeal 과 같은 모양
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from('NGIB1:' + aadId));
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final(), c.getAuthTag()]);
  return JSON.stringify({ v: 1, iv: b64u(iv), ct: b64u(ct) });
}
async function setup(more) {
  const worker = await loadNew(), env = { APP_API_KEY: KEY, LEGACY_KEY_OFF: '1', GROQ_API_KEY: 'g', ANTHROPIC_API_KEY: 'a', BUCKET: fakeBucket(), ...(more || {}) };
  const tok = await mintPtToken(worker, env, firstPtUser(newSource()));
  return { worker, env, tok };
}
const ptm = () => 'ptm/' + rid(16) + '/s1/e1_x.jpg';
const jpg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

await t('공용 열쇠를 끈 뒤: 열쇠만으로는 ptm/ 올리기 401 (끈 것이 실제로 먹는지)', async () => {
  const s = await setup();
  const r = await call(s.worker, s.env, 'PUT', '/' + ptm(), { headers: { 'X-API-Key': KEY, 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 401);
});
await t('공용 열쇠를 끈 뒤: PT 로그인 토큰으로 ptm/ 올리기·지우기, ptr/ 올리기·지우기 200', async () => {
  const s = await setup(), k = ptm();
  let r = await call(s.worker, s.env, 'PUT', '/' + k, { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 200, r.text); assert.ok(s.env.BUCKET.keys('ptm/').includes(k));
  r = await call(s.worker, s.env, 'DELETE', '/' + k, { headers: { 'X-PT-Token': s.tok } });
  assert.equal(r.status, 200, r.text); assert.ok(!s.env.BUCKET.keys('ptm/').includes(k));
  const p = 'ptr/' + rid(30) + '.json';
  r = await call(s.worker, s.env, 'PUT', '/' + p, { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'application/json' }, body: '{"a":1}' });
  assert.equal(r.status, 200, r.text);
  r = await call(s.worker, s.env, 'DELETE', '/' + p, { headers: { 'X-PT-Token': s.tok } });
  assert.equal(r.status, 200, r.text);
});
await t('PT 토큰: 틀린 토큰 401, 골프 앱 경로(타석 영상·회원 사진)는 PT 토큰으로 안 됨 401', async () => {
  const s = await setup();
  let r = await call(s.worker, s.env, 'PUT', '/' + ptm(), { headers: { 'X-PT-Token': s.tok.slice(0, -3) + 'AAA', 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 401);
  r = await call(s.worker, s.env, 'PUT', '/bay3/' + rid(12) + '_scene.mp4', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'video/mp4' }, body: new Uint8Array(10) });
  assert.equal(r.status, 401);
  r = await call(s.worker, s.env, 'PUT', '/m_1700000000000_abc', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 401);
  r = await call(s.worker, s.env, 'PUT', '/__meta/ptib.json', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 401);
});
await t('인바디 받은편지함: 등록된 연결 코드 열쇠로 암호화한 본문만 pti/<id>.json 에 올라감', async () => {
  const s = await setup(), c = newCode(), other = newCode();
  const reg = await call(s.worker, s.env, 'PUT', '/pt-ib', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ codes: [c.code] }) });
  assert.equal(reg.status, 200, reg.text);
  const put = (id, body) => call(s.worker, s.env, 'PUT', '/pti/' + id + '.json', { headers: { 'Content-Type': 'application/json' }, body });
  let r = await put(c.id, seal(c.key, c.id, { v: 1, items: [] }));
  assert.equal(r.status, 200, r.text); assert.ok(s.env.BUCKET.keys('pti/').includes('pti/' + c.id + '.json'));
  r = await put(c.id, seal(other.key, c.id, { v: 1 })); assert.equal(r.status, 401, '다른 열쇠');
  r = await put(c.id, seal(c.key, other.id, { v: 1 })); assert.equal(r.status, 401, '다른 받은편지함용 암호문');
  r = await put(other.id, seal(other.key, other.id, { v: 1 })); assert.equal(r.status, 401, '등록 안 된 코드');
  r = await put(c.id, '{"v":1,"iv":"x","ct":"y"}'); assert.equal(r.status, 401, '엉터리 본문');
  r = await put(c.id, 'not json'); assert.equal(r.status, 401);
  r = await call(s.worker, s.env, 'DELETE', '/pti/' + c.id + '.json', {}); assert.equal(r.status, 401, '지우기는 안 됨');
});
await t('받아쓰기·AI 정리: PT 토큰만으로 통과(본문 검사까지 감), 토큰 없거나 골프 받아쓰기는 401', async () => {
  const s = await setup();
  let r = await call(s.worker, s.env, 'POST', '/stt?app=pt', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'audio/mp4' }, body: new Uint8Array(0) });
  assert.equal(r.status, 400, r.text); assert.equal(r.json.error, 'empty audio');
  r = await call(s.worker, s.env, 'POST', '/stt', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'audio/mp4' }, body: new Uint8Array(0) });
  assert.equal(r.status, 401, '골프 앱 받아쓰기는 PT 토큰으로 안 됨');
  r = await call(s.worker, s.env, 'POST', '/stt?app=pt', { headers: { 'Content-Type': 'audio/mp4' }, body: new Uint8Array(0) });
  assert.equal(r.status, 401);
  r = await call(s.worker, s.env, 'POST', '/claude', { headers: { 'X-PT-Token': s.tok, 'Content-Type': 'application/json' }, body: 'x' });
  assert.equal(r.status, 400, r.text); assert.equal(r.json.error, 'bad json');
  r = await call(s.worker, s.env, 'POST', '/claude', { headers: { 'Content-Type': 'application/json' }, body: 'x' });
  assert.equal(r.status, 401);
});
await t('공용 열쇠가 켜져 있을 때(지금 운영): 열쇠만으로 ptm/·pti/ 올리기 그대로 200', async () => {
  const s = await setup({ LEGACY_KEY_OFF: '' });
  let r = await call(s.worker, s.env, 'PUT', '/' + ptm(), { headers: { 'X-API-Key': KEY, 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 200, r.text);
  r = await call(s.worker, s.env, 'PUT', '/pti/' + rid(24) + '.json', { headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' }, body: '{"v":1}' });
  assert.equal(r.status, 200, r.text);
  // 새 PT 앱(열쇠 + PT 토큰)은 기록에 'pt' 로 남는다 → 공용 열쇠를 끄기 전 로그에서 'legacy' 줄이 PT 앱 것이 아님을 알 수 있다
  r = await call(s.worker, s.env, 'PUT', '/' + ptm(), { headers: { 'X-API-Key': KEY, 'X-PT-Token': s.tok, 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 200, r.text); assert.equal(r.logs.find((l) => l && l.st === 200).auth, 'pt');
  r = await call(s.worker, s.env, 'PUT', '/' + ptm(), { headers: { 'X-API-Key': KEY, 'X-PT-Token': 'ptk1.bogus.bogus', 'Content-Type': 'image/jpeg' }, body: jpg() });
  assert.equal(r.status, 200, '틀린 PT 토큰이어도 열쇠가 맞으면 예전처럼'); assert.equal(r.logs.find((l) => l && l.st === 200).auth, 'legacy');
});

console.log((fails ? '\nFAILED ' + fails : '\nALL OK') + ' / ' + count);
if (fails) process.exitCode = 1;
