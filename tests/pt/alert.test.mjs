// 녹음 끊김 알림 테스트 — node tests/pt/alert.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장 워커의 /pt-push 와 Cron(scheduled)을 가짜 시계로 돌린다(기다리는 시간은 실제 값 그대로, 시계만 빨리 감는다).
// 알림 서버(구글·애플)는 가짜지만 폰이 하는 일은 진짜로 한다: 서버의 서명(VAPID)을 확인하고, 폰의 열쇠로 내용을 풀어(RFC 8291) 적힌 글을 본다.
// 이 확인에는 워커의 코드를 쓰지 않는다(node:crypto). 실제 서버로는 아무것도 나가지 않는다.
import assert from 'node:assert/strict';
import nc from 'node:crypto';
import { loadNew, loadBase, loadInner, newSource, fakeBucket, mockFetch, hang, jsonRes, call, firstPtUser, ptAccounts, mintPtToken, fakeClock } from './_worker_harness.mjs';

const KEY = 'test-app-key', T0 = Date.UTC(2026, 11, 28, 1, 0, 0), DEV = 'phone-0123456789abcdef', RUN = '9f3c2a1b5d7e8f01';
const APP = 'https://wellnessmode.github.io/Golf_PT_collabo/pt/', APP2 = 'https://pt.nationalgym.kr/', VAPID = '__meta/pt-vapid.json';
const CUT = { title: '녹음이 멈췄습니다', body: '앱을 열고 “녹음 중” 표시를 확인하세요. 마이크 허용을 물으면 허용을 누르세요.' };
const LOST = { title: '녹음 신호가 끊겼습니다', body: '앱을 열고 “녹음 중” 표시를 확인하세요.' };
const TEST = { title: '시험 알림입니다', body: '수업 중 녹음이 멈추면 이렇게 알려 드립니다.' };

let fails = 0, count = 0;
const say = console.log;
async function t(name, fn) {
  count++;
  try { await fn(); console.log = say; console.log('ok ' + name); }
  catch (e) { console.log = say; fails++; console.log('NOT OK ' + name + '\n   ' + String((e && e.stack) || e).split('\n').join('\n   ')); }
}

// ---------- 폰 ----------
// 알림을 등록한 폰 하나. sub = 브라우저가 앱에 주는 등록 정보, open = 받은 덩어리를 폰의 열쇠로 푼 글
function phone(host) {
  const me = nc.createECDH('prime256v1'); me.generateKeys();
  const auth = nc.randomBytes(16), pub = me.getPublicKey(), endpoint = 'https://' + (host || 'fcm.googleapis.com') + '/fcm/send/' + nc.randomBytes(30).toString('base64url');
  return {
    endpoint, secrets: [endpoint.split('/').pop(), pub.toString('base64url'), auth.toString('base64url')],
    sub: { endpoint, expirationTime: null, keys: { p256dh: pub.toString('base64url'), auth: auth.toString('base64url') } },
    open(bytes) {
      const b = Buffer.from(bytes), salt = b.subarray(0, 16), rs = b.readUInt32BE(16), as = b.subarray(21, 86), box = b.subarray(86);
      assert.deepEqual([b[20], rs, box.length <= rs], [65, 4096, true], '머리말');
      const hk = (s, ikm, info, n) => Buffer.from(nc.hkdfSync('sha256', ikm, s, info, n));
      const ikm = hk(auth, me.computeSecret(as), Buffer.concat([Buffer.from('WebPush: info\0'), pub, as]), 32);
      const d = nc.createDecipheriv('aes-128-gcm', hk(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hk(salt, ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(box.subarray(-16));
      const out = Buffer.concat([d.update(box.subarray(0, -16)), d.final()]);
      assert.equal(out[out.length - 1], 2, '마지막 덩어리 표시');
      return out.subarray(0, -1).toString('utf8');
    },
  };
}
// 알림 서버가 하는 서명 확인(RFC 8292). 돌려주는 값 { t, k, aud, exp, sub }
function vapid(rec) {
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(rec.headers.authorization), un = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  const pub = Buffer.from(m[4], 'base64url'), key = nc.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(nc.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), '서명');
  assert.deepEqual(un(m[1]), { typ: 'JWT', alg: 'ES256' });
  return { t: m[1] + '.' + m[2] + '.' + m[3], k: m[4], ...un(m[2]) };
}

// ---------- 시험 하나의 세상 ----------
// 저장소 하나(같은 키는 1초에 한 번만 쓸 수 있다)를 함께 쓰는 서버 둘(iso), 등록을 마친 폰 하나, 알림 서버. 시각은 초로 센다.
async function world(o) {
  const clock = fakeClock(T0), B = fakeBucket({ strict: !o.loose }), env = { APP_API_KEY: KEY, BUCKET: B, ...(o.env || {}) };
  const W = { clock, B, env, iso: [await loadNew(), await loadNew()], logs: [], push: [], bad: [], sent: [], phones: [], reply: null, zero: T0 };
  console.log = (...a) => { W.logs.push(a.join(' ')); };
  W.tok = await mintPtToken(W.iso[0], env, firstPtUser(newSource()));
  const net = mockFetch([...(o.net || []), { match: 'https://', reply: async (rec) => {
    const p = W.phones.find((x) => x.endpoint === rec.url), got = { s: W.s(), phone: W.phones.indexOf(p), head: rec.headers };
    try { got.vapid = vapid(rec); Object.assign(got, JSON.parse(p.open(rec.bytes))); assert.equal(rec.method, 'POST'); } catch (e) { W.bad.push(String((e && e.stack) || e)); }
    W.push.push(got);
    return W.reply ? W.reply(rec, W.push.length) : new Response('', { status: 201 });
  } }]);
  W.s = () => Math.round((clock.now() - W.zero) / 100) / 10;
  W.mark = () => { W.zero = clock.now(); W.push.length = 0; };
  W.to = (s) => clock.run(Math.max(0, W.zero + s * 1000 - clock.now()));
  W.got = () => W.push.map((p) => [p.kind, p.s]);
  // 요청 하나를 보내고 답이 올 때까지만 기다린다(맡겨 둔 일은 시계를 감아야 진행된다). k = 어느 서버로
  W.send = async (op, f, k) => {
    const pend = [], x = { op, at: clock.now(), done: false };
    const body = typeof op === 'string' ? JSON.stringify({ op, t: W.tok, dev: DEV, ...(f || {}) }) : op.raw;
    const p = W.iso[k || 0].fetch(new Request('https://worker.example.test/pt-push', { method: 'POST', body }), env, { waitUntil: (j) => { pend.push(j); } });
    x.kept = pend.length;   // 무엇도 기다리기 전에 맡겼는가
    p.then(async (r) => { x.status = r.status; x.headers = Object.fromEntries(r.headers.entries()); x.text = await r.text(); try { x.json = JSON.parse(x.text); } catch (e) { } x.took = clock.now() - x.at; }, (e) => { W.bad.push('fetch: ' + e); });
    Promise.all(pend).then(() => { x.done = true; x.long = clock.now() - x.at; }, (e) => { W.bad.push('job: ' + e); });
    W.sent.push(x);
    await clock.settle();
    return x;
  };
  W.cron = async (k) => { const p = W.iso[k || 0].scheduled({ cron: '* * * * *', scheduledTime: clock.now() }, env, {}); let ok = 0; p.then(() => { ok = 1; }); await clock.settle(); return () => ok; };
  W.join = async (host, f, k) => { const p = phone(host); W.phones.push(p); const r = await W.send('sub', { sub: p.sub, app: APP, os: 'android', ...(f || {}) }, k); return Object.assign(p, { r }); };
  W.dir = () => { const k = B.keys('__live/r/')[0]; return k && k.slice(0, k.lastIndexOf('/') + 1); };
  W.lines = () => W.logs.map((l) => { try { return JSON.parse(l); } catch (e) { return { raw: l }; } }).filter((l) => l.route === 'pt-push').map((l) => { const c = { ...l, u: l.u === firstPtUser(newSource()) ? 'me' : l.u }; delete c.t; delete c.ms; return c; });
  W.close = () => { net.restore(); clock.restore(); console.log = say; };
  return W;
}
// 끝난 뒤 언제나 보는 것: 맡긴 일이 모두 허락된 30초 안에 오류 없이 끝났는가, 폰이 풀지 못한 알림이 없는가, 로그에 토큰·주소·열쇠가 남지 않았는가
async function sim(name, fn, o) {
  await t(name, async () => {
    const W = await world(o || {});
    try {
      if (!(o && o.bare)) { await W.join(); assert.deepEqual(W.phones[0].r.json, { ok: 1, last: null }); W.mark(); W.B.ops = { a: 0, b: 0, d: 0 }; }
      await fn(W);
      await W.clock.run(40000);
      assert.deepEqual([W.bad, W.lines().filter((l) => l.e === 'job').length], [[], (o && o.jobErr) || 0]);
      for (const x of W.sent) assert.ok(x.done && x.long <= 30000 && x.kept === 1, JSON.stringify([x.op, x.done, x.long, x.kept]));
      const seen = W.logs.join('\n') + W.sent.map((x) => x.text).join('\n'), pair = W.B.json(VAPID);
      for (const bad of [W.tok, W.tok.split('.')[2], DEV, KEY, pair && pair.d].concat(...W.phones.map((p) => p.secrets))) assert.ok(!bad || seen.indexOf(bad) === -1, '로그나 답에 새어 나감: ' + String(bad).slice(0, 6) + '…');
    } finally { W.close(); }
  });
}
const get = (w, env, method, p, headers, body) => call(w, env, method, p, { headers: headers || {}, body });

// ───────────────────────── 1. 잠그기와 서명 ─────────────────────────
await t('RFC 8291 의 본보기: 정해진 열쇠와 소금이면 정해진 덩어리가 나온다', async () => {
  // 아래 값은 모두 표준 문서(RFC 8291 5절)에 실린 공개된 본보기다. 실제로 쓰는 열쇠가 아니다
  const { webPushBody } = await loadInner(['webPushBody']), un = (s) => new Uint8Array(Buffer.from(s, 'base64url')), b64 = (u) => Buffer.from(u).toString('base64url');
  const asPub = un('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), EC = { name: 'ECDH', namedCurve: 'P-256' };
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(asPub.slice(1, 33)), y: b64(asPub.slice(33)) };
  const keys = { privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, EC, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('jwk', jwk, EC, true, []) };
  const out = await webPushBody(un('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'), un('BTBZMqHH6r4Tts7J_aSIgg'), 'When I grow up, I want to be a watermelon', { keys, salt: un('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
await t('잠근 것을 폰의 열쇠로 풀면 그대로이고, 같은 글도 잠글 때마다 다르다', async () => {
  const { webPushBody } = await loadInner(['webPushBody']), p = phone(), un = (s) => new Uint8Array(Buffer.from(s, 'base64url')), seen = new Set();
  for (const s of ['', 'a', '녹음이 멈췄습니다 “확인”', '가'.repeat(1200)]) for (let i = 0; i < 3; i++) { const b = await webPushBody(un(p.sub.keys.p256dh), un(p.sub.keys.auth), s); assert.equal(p.open(b), s); seen.add(Buffer.from(b).toString('hex')); }
  assert.equal(seen.size, 12);
  assert.throws(() => phone().open(new Uint8Array(200)));   // 이 시험의 '폰'은 남의 것이나 깨진 것을 풀지 못한다
});
await sim('서명(VAPID): 알림 서버마다 하나를 만들어 몇 시간 동안 다시 쓰고, 거절당하면(403) 새로 만든다', async (W) => {
  const shot = async (dev, k) => { await W.send('test', { wait: 0, dev }, k); return W.push[W.push.length - 1].vapid; }, D2 = 'phone-apple-0123456789', key = (await W.send('key')).json.key;
  const a = await shot(DEV);
  assert.deepEqual([a.k, a.aud, a.sub, a.exp], [key, 'https://fcm.googleapis.com', APP, T0 / 1000 + 12 * 3600], '유효 시간은 24시간을 넘을 수 없다');
  await W.to(3600 * 5); assert.equal((await shot(DEV)).t, a.t, '5시간 뒤에도 같은 서명');
  await W.to(3600 * 7); const b = await shot(DEV); assert.notEqual(b.t, a.t); assert.equal(b.exp, T0 / 1000 + 19 * 3600);
  await W.join('web.push.apple.com', { dev: D2, app: APP2 });
  const c = await shot(D2); assert.deepEqual([c.aud, c.sub, c.k], ['https://web.push.apple.com', APP2, key]);
  W.reply = () => jsonRes({ reason: 'BadJwtToken' }, 403); assert.equal((await shot(D2)).t, c.t); W.reply = null; await W.clock.run(2000);
  await W.join('web.push.apple.com', { dev: D2, app: APP2 }); const n = W.push.length, d = await shot(D2); assert.equal(W.push.length, n + 1); assert.notEqual(d.t, c.t);
  assert.equal((await shot(DEV)).t, b.t, '다른 알림 서버의 서명은 그대로');
});

// ───────────────────────── 2. 열쇠(key) ─────────────────────────
await sim('key: 처음 물을 때 한 쌍을 만들어 두고, 모든 서버가 계속 같은 것을 쓴다', async (W) => {
  const rs = await Promise.all([W.send('key'), W.send('key', {}, 1), W.send('key', {}, 1)]);   // 두 서버가 한꺼번에 처음 묻는다
  await W.to(5);
  const keys = rs.map((r) => r.json.key), pair = W.B.json(VAPID);
  assert.deepEqual([new Set(keys).size, rs.map((r) => r.status), pair.pub, Object.keys(pair)], [1, [200, 200, 200], keys[0], ['pub', 'd', 'at']]);
  assert.deepEqual([Buffer.from(keys[0], 'base64url').length, Buffer.from(keys[0], 'base64url')[0], /^[\w-]{87}$/.test(keys[0]), rs[0].headers['cache-control']], [65, 4, true, 'no-store']);
  const c = await loadNew(), n = W.B.ops.b; W.iso.push(c);
  assert.equal((await W.send('key', {}, 2)).json.key, keys[0]); assert.ok(W.B.ops.b > n);
  const m = W.B.ops.b; await W.send('key', {}, 2); assert.equal(W.B.ops.b, m, '한 번 읽은 뒤에는 저장소를 다시 보지 않는다');
}, { bare: true });
await sim('key: 만들 수 없으면 501. 깨진 열쇠 파일을 새것으로 덮지 않는다(이미 등록한 폰들이 모두 끊어지므로)', async (W) => {
  W.B.fail = (what, key) => (what === 'put' && key === VAPID ? 'down' : ''); const a = await W.send('key'); await W.to(3);
  assert.deepEqual([a.status, a.json], [501, { error: 'pt-push-off' }]);
  W.B.fail = null; W.B._store.set(VAPID, { buf: new TextEncoder().encode('{broken'), etag: 'x', uploaded: new Date(T0) }); const b = await W.send('key', {}, 1); await W.to(9);
  assert.deepEqual([b.status, new TextDecoder().decode(W.B._store.get(VAPID).buf)], [501, '{broken']);
  const none = await (await loadNew()).fetch(new Request('https://worker.example.test/pt-push', { method: 'POST', body: JSON.stringify({ op: 'key', t: W.tok, dev: DEV }) }), { APP_API_KEY: KEY }, { waitUntil() { } });
  assert.equal(none.status, 501, '저장소가 연결되지 않은 서버');
}, { bare: true });

// ───────────────────────── 3. 요청 검사 ─────────────────────────
await sim('이상한 본문은 400, 아무것도 적지 않는다', async (W) => {
  const before = W.B.keys().join(), J = (o) => ({ raw: JSON.stringify({ op: 'hid', t: W.tok, dev: DEV, run: RUN, n: 1, ...o }) });
  const bad = [{ raw: '' }, { raw: '{' }, { raw: 'null' }, { raw: '[]' }, { raw: '"hid"' }, { raw: 'op=hid' }, J({ op: undefined }), J({ op: 'HID' }), J({ op: 'constructor' }), J({ op: ['hid'] }),
    J({ dev: undefined }), J({ dev: 'short' }), J({ dev: 'x'.repeat(65) }), J({ dev: 'phone/../0123456789' }), J({ dev: 1234567890123456 }),
    J({ run: undefined }), J({ run: '' }), J({ run: 'r'.repeat(81) }), J({ run: {} }), J({ n: undefined }), J({ n: -1 }), J({ n: 'x' }), J({ n: 1e9 }), J({ op: 'beat', n: undefined }), J({ op: 'back', n: undefined }), J({ op: 'end', run: null }),
    J({ pad: 'x'.repeat(6200) })];
  for (const b of bad) { const r = await W.send(b); assert.deepEqual([r.status, r.json, r.headers['access-control-allow-origin']], [400, { error: 'bad-request' }, '*'], b.raw.slice(0, 90)); }
  await W.to(60);
  assert.deepEqual([W.B.keys().join(), W.push.length], [before, 0]);
  for (const m of ['GET', 'PUT', 'DELETE']) assert.equal((await call(W.iso[0], W.env, m, '/pt-push', { body: m === 'PUT' ? '{}' : undefined })).status, 405, m);
  assert.deepEqual(W.lines()[1], { m: 'POST', route: 'pt-push', auth: 'none', u: '', st: 400, k: '', e: 'bad-request' });
  const ok = await W.send('hid', { run: 'r'.repeat(80), n: '2', pad: 'x'.repeat(5000) }); assert.equal(ok.status, 200, '6KB 까지는 받는다'); await W.to(100); assert.equal(W.push.length, 2);
});
await sim('로그인: 토큰이 없거나 틀리거나 지났거나 비밀번호를 바꿨으면 401, 아무것도 적지 않는다', async (W) => {
  const before = W.B.keys().join(), part = W.tok.split('.'), who = JSON.parse(Buffer.from(part[1], 'base64url').toString('utf8'));
  const forged = part[0] + '.' + Buffer.from(JSON.stringify({ ...who, exp: who.exp + 1e9 })).toString('base64url') + '.' + part[2];
  const all = ['sub', 'unsub', 'test', 'hid', 'back', 'beat', 'end', 'key'];
  for (const op of all) for (const tok of [undefined, '', 'abc', 5, forged, part[0] + '.' + part[1] + '.' + 'A'.repeat(43)]) {
    const r = await W.send(op, { t: tok, run: RUN, n: 1, sub: W.phones[0].sub }); assert.deepEqual([r.status, r.json], [401, { error: 'unauthorized' }], op + ' ' + String(tok).slice(0, 9));
  }
  await W.to(60); assert.deepEqual([W.B.keys().join(), W.push.length], [before, 0]);
  const old = W.tok; W.clock.run(who.exp - T0); await W.clock.settle(); assert.equal((await W.send('beat', { run: RUN, n: 0 })).status, 401, '유효 기간이 지난 토큰'); W.tok = old;
});
await sim('로그인: 저장소가 잠깐 안 된 것을 틀린 토큰(401)으로 답하지 않는다. 앱이 로그인을 풀어 버리므로', async (W) => {
  W.iso.push(await loadNew(), await loadNew()); let n = 0;
  W.B.fail = (what, key) => (what === 'get' && /ptkey|ptacct/.test(key) && n++ < 2 ? 'down' : '');
  const a = await W.send('beat', { run: RUN, n: 0 }, 2); await W.to(3); assert.deepEqual([a.status, a.json], [200, { ok: 1, sub: true }]);
  W.B.fail = (what, key) => (what === 'get' && /ptkey|ptacct/.test(key) ? 'down' : ''); const b = await W.send('beat', { run: RUN, n: 0 }, 3); await W.to(6);
  assert.deepEqual([b.status, b.json], [500, { error: 'pt-push' }]); W.B.fail = null;
}, { jobErr: 1 });

// ───────────────────────── 4. 등록(sub · unsub · test) ─────────────────────────
await sim('sub: 휴대폰·브라우저 회사의 알림 서버만 받는다', async (W) => {
  const p = phone(), reg = (endpoint, keys) => W.send('sub', { dev: 'phone-check-0123456789', sub: { endpoint, keys: keys || p.sub.keys } }), k = p.sub.keys;
  for (const u of ['https://fcm.googleapis.com/fcm/send/abc:DEF', 'https://web.push.apple.com/QGx', 'https://a.b.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/g', 'https://wns2-par02p.notify.windows.com/w/?token=a%2fb', 'https://FCM.googleapis.com:443/x']) {
    const r = await reg(u); assert.deepEqual([r.status, r.json.ok], [200, 1], u); await W.clock.run(1500);
  }
  for (const u of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com', 'https://evil.example/?https://fcm.googleapis.com', 'https://xpush.apple.com/x', 'https://push.apple.com.evil.example/', 'https://push.apple.com/x', 'https://notify.windows.com/x',
    'https://googleapis.com/x', 'https://storage.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://a:b@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'javascript:alert(1)', 'fcm.googleapis.com/x', '', null, 5, 'https://fcm.googleapis.com/' + 'x'.repeat(2100)]) {
    const r = await reg(u); assert.deepEqual([r.status, r.json], [400, { error: 'bad-request' }], String(u).slice(0, 60));
  }
  const off = Buffer.from(k.p256dh, 'base64url'); off[40] ^= 1;   // 곡선 위에 있지 않은 점
  for (const keys of [{}, { p256dh: k.p256dh }, { auth: k.auth }, { p256dh: k.auth, auth: k.auth }, { p256dh: k.p256dh, auth: k.p256dh }, { p256dh: '!!', auth: k.auth }, { p256dh: off.toString('base64url'), auth: k.auth }, { p256dh: 5, auth: 5 }]) assert.equal((await reg(p.endpoint, keys)).status, 400, JSON.stringify(keys).slice(0, 50));
  for (const sub of [undefined, null, 'x', [], {}, { endpoint: p.endpoint }, { endpoint: p.endpoint, keys: 'x' }]) assert.equal((await W.send('sub', { sub })).status, 400);
  assert.equal((await reg(p.endpoint, { p256dh: Buffer.from(k.p256dh, 'base64url').toString('base64'), auth: Buffer.from(k.auth, 'base64url').toString('base64') })).status, 200, '보통 base64 로 와도 받는다');
});
await sim('sub: 적는 것은 주소·열쇠·앱 주소·폰 종류뿐. last 는 이 폰에 마지막으로 보낸 알림의 결과', async (W) => {
  const key = W.B.keys('__live/sub/')[0], rec = W.B.json(key), p = W.phones[0];
  assert.deepEqual([key.endsWith('-' + DEV), rec], [true, { ep: p.endpoint, p256dh: p.sub.keys.p256dh, auth: p.sub.keys.auth, app: APP, os: 'android', at: new Date(T0).toISOString() }]);
  const again = async () => (await W.send('sub', { sub: p.sub, app: APP, os: 'android<script>' + 'x'.repeat(50) })).json;
  await W.to(2); assert.deepEqual(await again(), { ok: 1, last: null }); assert.equal(W.B.json(key).os, 'androidscriptxxxxxxx');
  await W.to(10); await W.send('test', { wait: 0 }); await W.to(12); assert.deepEqual(await again(), { ok: 1, last: { st: 201, at: T0 + 10000, kind: 'test' } });
  await W.to(20); W.reply = () => new Response('', { status: 500 }); await W.send('test', { wait: 0 }); W.reply = null; await W.to(22); assert.deepEqual((await again()).last, { st: 500, at: T0 + 20000, kind: 'test' });
  assert.equal((await W.send('sub', { sub: p.sub, app: APP, dev: 'phone-other-0123456789' })).json.last, null, '다른 폰의 결과를 말하지 않는다');
});
await sim('알림을 누르면 열 주소: 우리 앱의 두 주소만. 그 밖의 것을 보내면 기본 주소', async (W) => {
  const open = async (app) => { await W.clock.run(1500); await W.join('fcm.googleapis.com', { app }); await W.send('test', { wait: 0 }); return W.push[W.push.length - 1].notification.navigate; };
  for (const [app, want] of [[APP, APP], [APP.slice(0, -1), APP], [APP + 'index.html', APP + 'index.html'], [APP + '?utm=1#/home', APP], [APP2, APP2], [APP2 + 'index.html', APP2 + 'index.html'], ['https://pt.nationalgym.kr', APP2],
    ['https://evil.example/pt/', APP], [APP + 'other.html', APP], ['http://pt.nationalgym.kr/', APP], ['https://pt.nationalgym.kr.evil.example/', APP], ['javascript:alert(1)', APP], ['http://127.0.0.1:8080/pt/', APP], [undefined, APP], [null, APP], [7, APP], [{}, APP]]) assert.equal(await open(app), want + '#rec', String(app));
  W.env.PT_PUSH_APP = 'http://127.0.0.1:8080/pt/'; assert.equal(await open('http://127.0.0.1:8080/pt/'), 'http://127.0.0.1:8080/pt/#rec', '시험할 때만 넣는 주소'); assert.equal(W.push[W.push.length - 1].vapid.sub, APP, '서명에는 언제나 https 주소');
  assert.equal(await open('https://evil.example/pt/'), APP + '#rec');
});
await sim('unsub: 등록과 결과를 지운다. 그 뒤로는 알릴 곳이 없으므로 아무것도 적지도 보내지도 않는다', async (W) => {
  await W.send('test', { wait: 0 }); const r = await W.send('unsub'); assert.deepEqual([r.status, r.json, W.B.keys('__live/sub/'), W.B.keys('__live/last/')], [200, { ok: 1 }, [], []]); W.mark();
  const keys = W.B.keys().join();
  for (const op of ['hid', 'back', 'end']) assert.deepEqual((await W.send(op, { run: RUN, n: 1 })).json, { ok: 1 }, op);
  assert.deepEqual((await W.send('beat', { run: RUN, q: 1, n: 1, st: 'rec' })).json, { ok: 1, sub: false }, '앱은 이 답을 보고 다시 등록한다');
  assert.deepEqual((await W.send('test', { wait: 0 })).json, { ok: 0, st: 0, sub: false }); assert.deepEqual((await W.send('test', { wait: 10 })).json, { ok: 0, st: 0, sub: false });
  await W.to(60); assert.deepEqual([W.B.keys().join(), W.push.length], [keys, 0]); assert.deepEqual((await W.send('unsub')).json, { ok: 1 }, '없는 것을 지워도 된다');
});
await sim('test: 0 이면 바로 보내고 알림 서버의 답을, 아니면 먼저 답하고 그만큼 뒤에', async (W) => {
  const a = await W.send('test', { wait: 0 });
  assert.deepEqual([a.json, W.got(), W.push[0].notification], [{ ok: 1, st: 201 }, [['test', 0]], { ...TEST, navigate: APP + '#rec', tag: 'rec-test', lang: 'ko' }]);
  for (const st of [429, 500, 400]) { W.reply = () => new Response('', { status: st }); await W.clock.run(1500); assert.deepEqual((await W.send('test', { wait: 0 })).json, { ok: 0, st }); }
  W.reply = () => { throw new TypeError('fetch failed'); }; await W.clock.run(1500); assert.deepEqual((await W.send('test', { wait: 0 })).json, { ok: 0, st: 0 });
  W.reply = null; await W.clock.run(2000); W.mark();
  const b = await W.send('test', { wait: 10 }); assert.deepEqual([b.json, b.took, W.push.length], [{ ok: 1 }, 0, 0]); await W.to(9.9); assert.equal(W.push.length, 0); await W.to(11); assert.deepEqual(W.got(), [['test', 10]]);
  W.mark(); await W.send('test', { wait: 999 }); await W.to(40); assert.deepEqual(W.got(), [['test', 15]], '많아야 15초');
  W.mark(); await W.send('test', { wait: 10 }); await W.to(4); await W.send('unsub'); await W.to(30); assert.deepEqual(W.got(), [], '기다리는 사이에 알림을 껐으면 보내지 않는다');
});

// ───────────────────────── 5. 언제 알리는가 ─────────────────────────
await sim('hid: 답은 바로, 알림은 6초 뒤와 27초 뒤. 글과 주소와 꼬리표와 머리말이 정해진 그대로', async (W) => {
  const r = await W.send('hid', { run: RUN, n: 1, why: 'hide' });
  assert.deepEqual([r.status, r.json, r.took, r.headers['access-control-allow-origin'], r.done], [200, { ok: 1 }, 0, '*', false]);
  await W.to(5.9); assert.equal(W.push.length, 0); await W.to(26.9); assert.deepEqual(W.got(), [['cut', 6]]); await W.to(120); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
  for (const p of W.push) {
    const { authorization, ...head } = p.head;
    assert.deepEqual([p.web_push, p.notification, p.kind], [8030, { ...CUT, navigate: APP + '#rec', tag: 'rec-' + RUN, lang: 'ko' }, 'cut']);
    assert.deepEqual(head, { ttl: '60', urgency: 'high', topic: 'rec-' + RUN, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' });
  }
  assert.deepEqual(W.lines().slice(1), [{ m: 'POST', route: 'pt-push', auth: 'pt', u: 'me', st: 200, k: '', op: 'hid', n: 1, why: 'hide' }, ...[0, 1].map(() => ({ route: 'pt-push', op: 'push', u: 'me', kind: 'cut', st: 201, to: 'googleapis', why: '' }))]);
});
await sim('hid 는 마이크가 저절로 멎은 때(mute)도 같다. 녹음 이름이 길거나 이상해도 Topic 은 32자 안', async (W) => {
  await W.send('hid', { run: RUN, n: 3, why: 'mute' }); await W.to(40); assert.deepEqual([W.got(), W.push[0].notification.title], [[['cut', 6], ['cut', 27]], CUT.title]);
  for (const run of ['lesson/../회원A 2026', 'r'.repeat(80), 1766800000000, 'a'.repeat(28), 'a'.repeat(29)]) {
    W.mark(); await W.send('hid', { run, n: 1 }); await W.to(10);
    assert.deepEqual([W.push.length, W.push[0].notification.tag, /^[\w-]{1,32}$/.test(W.push[0].head.topic)], [1, 'rec-' + run, true], String(run)); await W.to(60);
  }
  assert.ok(W.B.keys('__live/').every((k) => /^__live\/[\w\/.-]+$/.test(k)), '키에는 안전한 글자만');
});
await sim('back: 6초 안에 돌아와 녹음이 이어졌으면 알리지 않는다. 그 뒤에 왔으면 둘째 알림을 보내지 않는다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(4); assert.deepEqual((await W.send('back', { run: RUN, n: 1 })).json, { ok: 1 }); await W.to(12); await W.send('end', { run: RUN }); await W.to(60); assert.deepEqual(W.got(), []);
  W.mark(); await W.send('hid', { run: 'second', n: 1 }); await W.to(12); await W.send('back', { run: 'second', n: 1 }); await W.to(20); await W.send('end', { run: 'second' }); await W.to(90); assert.deepEqual(W.got(), [['cut', 6]]);
});
await sim('back: 번호가 맞아야 한다. 늦게 온 앞 번호는 이번 끊김을 없애지 못하고, 끊김보다 먼저 도착해도 통한다', async (W) => {
  await W.send('hid', { run: RUN, n: 2 }); await W.to(1); await W.send('back', { run: RUN, n: 1 }); await W.to(80); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
  W.mark(); await W.send('back', { run: 'early', n: 1 }); await W.to(0.4); await W.send('hid', { run: 'early', n: 1 }); await W.to(9); await W.send('end', { run: 'early' }); await W.to(60); assert.deepEqual(W.got(), []);
  W.mark(); await W.send('hid', { run: 'later', n: 1 }); await W.to(2); await W.send('back', { run: 'later', n: 5 }); await W.to(9); await W.send('end', { run: 'later' }); await W.to(60); assert.deepEqual(W.got(), [], '더 큰 번호까지 이어졌으면 앞의 것도');
});
await sim('end: 녹음을 일부러 끝냈으면 언제 왔든 조용하다. 뒤늦게 도착한 신호와 끊김에도', async (W) => {
  await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' }); await W.to(3); await W.send('hid', { run: RUN, n: 1 }); await W.to(5); assert.deepEqual((await W.send('end', { run: RUN })).json, { ok: 1 });
  await W.to(6); await W.send('beat', { run: RUN, q: 2, n: 1, st: 'rec' }); await W.to(7); await W.send('hid', { run: RUN, n: 2 }); await W.to(90); assert.deepEqual(W.got(), []);
  W.mark(); await W.send('hid', { run: 'b', n: 1 }); await W.to(20); await W.send('end', { run: 'b' }); await W.to(90); assert.deepEqual(W.got(), [['cut', 6]], '첫 알림 뒤에 끝냈으면 둘째는 없다');
});
await sim('beat: 녹음 중이라는 더 새로운 신호가 왔으면 알리지 않는다. 가려지기 직전에 떠난 신호가 늦게 온 것에는 속지 않는다', async (W) => {
  const beat = (n, st, q) => W.send('beat', { run: RUN, q, n, st });
  await W.send('hid', { run: RUN, n: 1 }); await W.to(0.5); await beat(0, 'rec', 7); await W.to(24); assert.deepEqual(W.got(), [['cut', 6]], '늦게 온 앞 신호(n=0)'); await W.to(60); assert.equal(W.push.length, 2);
  W.mark(); await beat(2, 'rec', 8); await W.to(2); await W.send('hid', { run: RUN, n: 2 }); await W.to(9); assert.deepEqual(W.got(), [['cut', 8]], '번호가 같아도 끊김보다 먼저 온 신호'); await W.to(80);
  W.mark(); await W.send('hid', { run: RUN, n: 3 }); await W.to(4); await beat(3, 'rec', 9); await W.to(9); await W.send('end', { run: RUN }); await W.to(80); assert.deepEqual(W.got(), [], '돌아와 녹음 중(back 이 오다가 사라진 때)');
});
await sim('beat: 소리가 안 들어온다는 신호(mute)는 이어진 것이 아니다. 화면은 살아 있으므로 신호가 끊겼다고도 하지 않는다', async (W) => {
  await W.send('hid', { run: RUN, n: 1, why: 'mute' });
  for (let s = 1; s < 120; s += 10) { await W.to(s); assert.deepEqual((await W.send('beat', { run: RUN, q: s, n: 1, st: 'mute' })).json, { ok: 1, sub: true }); }
  assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
});
await sim('beat: 10초마다 오는 동안은 조용하고, 끊기면 25초 뒤에 한 번 — 멈췄다고 적지 않고 신호가 끊겼다고 적는다', async (W) => {
  let q = 0; const beats = async (from, to) => { for (let s = from; s <= to; s += 10) { await W.to(s); await W.send('beat', { run: RUN, q: ++q, n: 0, st: 'rec' }, q % 2); } };   // 신호마다 다른 서버가 받는다
  await beats(0, 300); assert.deepEqual(W.got(), []);
  await W.to(600); assert.deepEqual([W.got(), W.push[0].notification, W.push[0].head.topic], [[['lost', 325]], { ...LOST, navigate: APP + '#rec', tag: 'rec-' + RUN, lang: 'ko' }, 'rec-' + RUN]);
  await W.to(1000); assert.equal(W.push.length, 1, '조용한 동안 한 번뿐');
  W.mark(); await beats(0, 40); await W.send('end', { run: RUN }); await W.to(120); assert.deepEqual(W.got(), []);
  assert.equal(W.lines().filter((l) => l.op === 'beat').length, 0, '10초마다 오는 신호는 로그에 남기지 않는다');
});
await sim('beat: 인터넷이 약해 신호가 자꾸 끊겨도 3분에 한 번까지만', async (W) => {
  let q = 0; for (let s = 0; s <= 600; s += 30) { await W.to(s); await W.send('beat', { run: RUN, q: ++q, n: 0, st: 'rec' }); }   // 30초마다 하나씩만 도착한다
  await W.send('end', { run: RUN }); assert.deepEqual(W.got(), [['lost', 25], ['lost', 205], ['lost', 385], ['lost', 565]]);
});
await sim('beat 와 hid 가 겹치면 끊겼다는 알림만. 신호가 사라졌다는 말은 덧붙이지 않는다', async (W) => {
  await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' }); await W.to(9); await W.send('hid', { run: RUN, n: 1 }); await W.to(200); assert.deepEqual(W.got(), [['cut', 15], ['cut', 36]]);
});
await sim('hid 가 늦게 왔으면(인터넷이 끊겨 있던 폰) 신호가 끊겼다는 알림 바로 뒤에 겹쳐 울리지 않는다', async (W) => {
  await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' }); await W.to(28); await W.send('hid', { run: RUN, n: 1 }); await W.to(200); assert.deepEqual(W.got(), [['lost', 25], ['cut', 55]]);
});
await sim('back 뒤에 폰이 꺼지면(신호가 하나도 오지 않음) 그것도 알아챈다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(3); await W.send('back', { run: RUN, n: 1 }); await W.to(100); assert.deepEqual(W.got(), [['lost', 28]]);
});
await sim('이어지지 않은 채 번호만 오르면(돌아왔는데 마이크가 안 켜짐) 15초 넘게 띄우고, 모두 합쳐 여섯 번까지', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(8); await W.send('hid', { run: RUN, n: 2, why: 'mute' }); await W.to(60); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
  W.mark(); for (let n = 1; n <= 30; n++) { await W.to(n * 10); await W.send('hid', { run: 'many', n, why: 'mute' }); }
  await W.to(400); const at = W.got().map((x) => x[1]); assert.equal(at.length, 6); assert.ok(at.every((s, i) => !i || s - at[i - 1] >= 15), at.join());
});
await sim('다시 이어진 뒤의 새 끊김은 앞 알림과 가까워도 바로(6초 뒤) 알린다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(8); await W.send('back', { run: RUN, n: 1 }); await W.to(10); await W.send('hid', { run: RUN, n: 2 }); await W.to(100); assert.deepEqual(W.got(), [['cut', 6], ['cut', 16], ['cut', 37]]);
  W.mark(); await W.send('hid', { run: 'b', n: 1 }); await W.to(8); await W.send('back', { run: 'b', n: 1 }); await W.to(9.5); await W.send('beat', { run: 'b', q: 1, n: 1, st: 'mute' }); await W.to(10); await W.send('hid', { run: 'b', n: 2, why: 'mute' }); await W.to(100); assert.deepEqual(W.got(), [['cut', 6], ['cut', 16], ['cut', 37]], '이어졌다가 소리가 바로 다시 멎은 때도');
  W.mark(); for (let n = 1; n <= 10; n++) { await W.to(n * 60); await W.send('hid', { run: 'long', n }); await W.to(n * 60 + 10); await W.send('back', { run: 'long', n }); }
  await W.send('end', { run: 'long' }); assert.equal(W.got().filter((x) => x[0] === 'cut').length, 10, '이어질 때마다 셈이 처음으로 돌아간다');
});
await sim('폰과 녹음과 사람이 다르면 서로 건드리지 않는다', async (W) => {
  const D2 = 'phone-second-0123456789', all = [...newSource().match(/const PT_USERS = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  await W.join('web.push.apple.com', { dev: D2 }); W.mark();
  await W.send('hid', { run: RUN, n: 1 }); await W.send('back', { run: RUN, n: 1, dev: D2 }); await W.send('end', { run: 'other' }); await W.send('end', { run: RUN, dev: D2 });
  await W.to(20); assert.deepEqual(W.push.map((p) => [p.phone, p.s]), [[0, 6]]);
  const mine = W.tok; W.tok = await mintPtToken(W.iso[0], W.env, all[1]);   // 같은 폰에 다른 사람이 로그인했다. 앞사람의 등록과 녹음은 그 사람 것이다
  assert.equal((await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' })).json.sub, false); await W.send('back', { run: RUN, n: 1 }); await W.send('end', { run: RUN }); await W.send('unsub');
  W.tok = mine; await W.to(40); assert.deepEqual(W.push.map((p) => [p.phone, p.s]), [[0, 6], [0, 27]]);
});

// ───────────────────────── 6. 잘 안 될 때 ─────────────────────────
// loose = 같은 키를 1초 안에 다시 써도 막지 않는 저장소. 막아 주는 덕분에 한 번만 간 것이 아님을 본다
for (const loose of [false, true]) await sim('같은 끊김을 두 서버가 함께 살펴도 알림은 한 번씩만' + (loose ? ' (저장소가 겹친 쓰기를 막아 주지 않아도)' : ''), async (W) => {
  await Promise.all([W.send('hid', { run: RUN, n: 1 }, 0), W.send('hid', { run: RUN, n: 1 }, 1), W.send('hid', { run: RUN, n: 1 }, 1)]); await W.to(100); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
  await Promise.all([W.cron(0), W.cron(1), W.cron(1)]); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27], ['cut', 100]]);
}, { loose });
for (const [name, bad] of [['5xx', () => new Response('', { status: 503 })], ['429', () => new Response('', { status: 429, headers: { 'retry-after': '3' } })], ['연결 실패', () => { throw new TypeError('fetch failed'); }]]) {
  await sim('알림 서버가 잠깐 안 되면(' + name + ') 표시를 치우고 다시 보낸다', async (W) => {
    W.reply = (rec, n) => (n === 1 ? bad() : new Response('', { status: 201 })); await W.send('hid', { run: RUN, n: 1 }); await W.to(120); assert.deepEqual(W.got(), [['cut', 6], ['cut', 10], ['cut', 27]]);
    assert.deepEqual(W.B.keys(W.dir()).map((k) => k.slice(W.dir().length)), ['a1-1', 'a1-2', 'h1'], '남은 표시 둘 = 정말 간 알림 둘');
    W.mark(); W.reply = bad; await W.send('hid', { run: 'down', n: 1 }); await W.to(120); assert.deepEqual([W.got().map((x) => x[1]), W.B.keys('__live/sub/').length], [[6, 10, 27], 1], '계속 안 돼도 세 번 시도하고 그친다. 등록은 지우지 않는다');
    assert.equal(W.B.keys('__live/r/').filter((k) => /\/down\/a/.test(k)).length, 0);
  });
}
await sim('알림 서버가 답하지 않아도 허락된 30초 안에 일을 마친다', async (W) => {
  W.reply = hang; await W.send('hid', { run: RUN, n: 1 }); await W.send('beat', { run: 'x', q: 1, n: 0, st: 'rec' }); await W.send('test', { wait: 15 }); await W.to(60);
  assert.deepEqual(W.got().filter((x) => x[0] === 'cut'), [['cut', 6], ['cut', 16], ['cut', 27]]); assert.equal(W.B.first('__live/last/').st, 0); assert.ok(W.lines().some((l) => l.why === 'timeout'));
});
for (const st of [404, 410]) await sim('폰이 더는 받지 않으면(' + st + ') 등록을 지우고, 앱이 알 수 있게 결과를 남긴다', async (W) => {
  W.reply = () => new Response('', { status: st }); await W.send('hid', { run: RUN, n: 1 }); await W.to(60); assert.deepEqual([W.got(), W.B.keys('__live/sub/')], [[['cut', 6]], []]); W.reply = null;
  assert.equal((await W.send('beat', { run: RUN, q: 1, n: 1, st: 'rec' })).json.sub, false); assert.deepEqual((await W.send('sub', { sub: W.phones[0].sub, app: APP })).json.last, { st, at: T0 + 6000, kind: 'cut' });
});
for (const st of [401, 403]) await sim('이 서버의 열쇠로 한 등록이 아니면(' + st + ') 지우고, 까닭을 로그에 남긴다', async (W) => {
  W.reply = () => jsonRes({ reason: 'VapidPkHashMismatch', detail: 'https://fcm.googleapis.com/secret' }, st); assert.deepEqual((await W.send('test', { wait: 0 })).json, { ok: 0, st }); assert.deepEqual([W.B.keys('__live/sub/'), W.B.first('__live/last/').st], [[], st]);
  assert.deepEqual(W.lines().filter((l) => l.op === 'push'), [{ route: 'pt-push', op: 'push', u: 'me', kind: 'test', st, to: 'googleapis', why: 'VapidPkHashMismatch' }]);
});
await sim('400·413 은 다시 보내 봐야 같으므로 바로 다시 보내지 않고, 등록은 둔다', async (W) => {
  for (const st of [400, 413]) { W.mark(); W.reply = () => new Response('', { status: st }); await W.send('hid', { run: 'r' + st, n: 1 }); await W.to(60); assert.deepEqual([W.got().map((x) => x[1]), W.B.keys('__live/sub/').length], [[6, 27], 1]); }
});
await sim('알림을 보내는 사이에 앱이 새로 등록했으면 새 등록은 지우지 않는다', async (W) => {
  W.reply = async () => { await new Promise((r) => setTimeout(r, 2000)); return new Response('', { status: 410 }); }; await W.send('hid', { run: RUN, n: 1 }); await W.to(7); W.reply = null; await W.join('web.push.apple.com'); await W.to(20);
  assert.equal(W.B.first('__live/sub/').ep, W.phones[1].endpoint); await W.to(60); assert.deepEqual(W.push.map((p) => [p.phone, p.s]), [[0, 6], [1, 27]], '둘째 알림은 새 등록으로');
});
await sim('서버가 도중에 멎어 첫 알림이 나가지 않았으면, 마지막 신호를 받은 서버가 대신 보낸다', async (W) => {
  await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' }); await W.to(9); await W.B.put(W.dir() + 'h1', '{}');   // hid 를 받은 서버는 적기만 하고 멎었다
  await W.to(100); assert.deepEqual(W.got(), [['cut', 25]]);
  W.mark(); await W.send('beat', { run: 'late', q: 1, n: 0, st: 'rec' }); const dir = W.B.keys('__live/r/').find((k) => /\/late\//.test(k)).replace(/beat$/, ''); await W.to(20); await W.B.put(dir + 'h1', '{}'); await W.to(100); assert.deepEqual(W.got(), [], '이제 막 가려졌으면 그쪽 서버에 맡긴다');
});
await sim('저장소가 말썽이어도: 끊김을 적지 못해도 알림은 가고, 살피다 실패하면 다시 살핀다', async (W) => {
  W.B.fail = (what, key) => (what === 'put' && /\/h1$|\/open\//.test(key) ? 'down' : ''); await W.send('hid', { run: RUN, n: 1 }); await W.to(100); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]]);
  W.mark(); W.B.fail = (what) => (what === 'list' && W.s() >= 6 && W.s() < 7.5 ? 'down' : ''); await W.send('hid', { run: 'b', n: 1 }); await W.to(100); assert.deepEqual(W.got(), [['cut', 11.4], ['cut', 27]]);
  W.mark(); W.B.fail = (what, key) => (what === 'head' && /\/sub\//.test(key) ? 'down' : ''); const r = await W.send('beat', { run: 'c', q: 1, n: 0, st: 'rec' }); await W.to(4); assert.deepEqual(r.json, { ok: 1, sub: true }, '모르겠으면 등록된 것으로 본다'); await W.send('end', { run: 'c' });
  W.B.fail = null; W.mark(); let n = 0; W.B.fail = (what, key) => (what === 'put' && /\/a1-1$/.test(key) && ++n === 1 ? 'down' : ''); await W.send('hid', { run: 'd', n: 1 }); await W.to(100); assert.deepEqual(W.got(), [['cut', 10], ['cut', 27]], '표시를 만들지 못했으면 보내지 않고 다시');
});

// ───────────────────────── 7. Cron(선택) ─────────────────────────
await sim('Cron: 아직 끊긴 채면 40초 넘게 띄워 한 번 더. 한 끊김에 모두 세 번까지', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(3); await W.cron(); assert.deepEqual(W.got(), [], '이제 막 가려진 것은 서두르지 않는다');
  await W.to(50); await W.cron(); assert.deepEqual(W.got(), [['cut', 6], ['cut', 27]], '앞 알림에서 40초가 지나지 않았다'); await W.to(110); await W.cron(1); assert.deepEqual([W.got()[2], W.push[2].notification], [['cut', 110], W.push[0].notification]);
  assert.equal(W.B.keys('__live/open/').length, 1); await W.to(170); await W.cron(1); assert.deepEqual(W.B.keys('__live/open/'), [], '세 번 알렸으면 더 볼 일이 없으므로 목록에서 뺀다');
  for (let s = 230; s <= 900; s += 60) { await W.to(s); await W.cron(); } assert.equal(W.push.length, 3);
});
await sim('Cron: 이어졌거나 끝났으면 보내지 않고 목록에서 뺀다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(8); await W.send('back', { run: RUN, n: 1 }); await W.to(10); await W.send('end', { run: RUN });
  await W.send('hid', { run: 'b', n: 1 }); await W.send('hid', { run: 'e', n: 1 }); await W.send('end', { run: 'e' }); await W.to(40); await W.send('beat', { run: 'b', q: 1, n: 1, st: 'rec' }); assert.equal(W.B.keys('__live/open/').length, 3); W.push.length = 0;
  await W.to(60); await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/')], [[], []]); await W.send('end', { run: 'b' });
  W.mark(); await W.send('hid', { run: 'c', n: 1 }); await W.to(8); await W.send('back', { run: 'c', n: 1 }); await W.to(9); await W.send('hid', { run: 'c', n: 2 }); await W.to(120); await W.cron(); assert.deepEqual(W.got().map((x) => x[1]), [6, 15, 36, 120], '다시 끊긴 것은 새 끊김이다');
});
await sim('Cron: 끊긴 지 10분이 넘었으면 보내지 않는다. 서버가 멎어 하나도 못 보냈던 끊김에는 처음부터 보낸다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(1); const [open] = W.B.keys('__live/open/'), rec = W.B.json(open); await W.to(60); W.B.keys('__live/r/').filter((k) => /\/a1-/.test(k)).forEach((k) => W.B._store.delete(k)); W.push.length = 0;
  for (let s = 60; s <= 480; s += 60) { await W.to(s); await W.cron(); } assert.deepEqual(W.got(), [['cut', 60], ['cut', 120], ['cut', 180]]); assert.deepEqual([Object.keys(rec), rec.run], [['i', 'dev', 'run'], RUN]);
  W.mark(); await W.send('hid', { run: 'old', n: 1 }); await W.to(60); W.push.length = 0; await W.to(630); await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/')], [[], []]);
});
await sim('Cron: 알림 서버가 안 되면 다음 분에 다시', async (W) => {
  await W.send('hid', { run: 'b', n: 1 }); await W.to(100); W.push.length = 0; W.reply = () => new Response('', { status: 500 }); await W.cron(); W.reply = null; await W.to(160); await W.cron(); await W.to(220); await W.cron(); assert.deepEqual(W.got(), [['cut', 100], ['cut', 160]]);
});
await sim('Cron: 볼 것이 없으면 목록 두 번(끊긴 녹음, 맡겨 둔 정리)으로 끝난다. 목록에 깨진 것이 있거나 저장소가 없어도 멈추지 않는다', async (W) => {
  await W.cron(); await W.to(60); W.B.ops = { a: 0, b: 0, d: 0 }; const done = await W.cron(); assert.deepEqual([done(), W.B.ops], [1, { a: 2, b: 0, d: 0 }]);
  await W.B.put('__live/open/bad1', '{broken'); await W.B.put('__live/open/bad2', '{}'); await W.B.put('__live/open/bad3', '{"i":0,"dev":"x","run":5}'); await W.send('hid', { run: RUN, n: 1 }); await W.to(160); W.push.length = 0; await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/').length], [[['cut', 160]], 1]);
  for (const env of [{}, undefined, { BUCKET: { list: async () => { throw new Error('down'); } } }]) await W.iso[0].scheduled({}, env, {});
  assert.deepEqual([Object.keys(W.iso[0]).sort(), W.lines().length > 0], [['fetch', 'scheduled'], true]);
});

// ───────────────────────── 7-1. 알림을 받을 수 없는 화면의 녹음(far): 아이폰의 사파리 ─────────────────────────
// 녹음하는 사파리(TAB)에는 등록이 없다. 알림은 같은 계정으로 알림을 켜 둔 홈 화면 앱(DEV)이 받는다
const TAB = 'safari-tab-0123456789', FCUT = { title: '녹음이 멈췄습니다', body: '사파리를 열고 수업 화면의 “녹음 중” 표시를 확인하세요. 마이크 허용을 물으면 허용을 누르세요.' }, FLOST = { title: '녹음이 멈춘 것 같습니다', body: '사파리를 열고 수업 화면의 “녹음 중” 표시를 확인하세요.' }, FBACK = { title: '녹음이 이어지고 있습니다', body: '조금 전 멈췄다고 알려 드린 녹음이 지금은 잘 되고 있습니다.' };
const far = (name, fn, o) => sim('far: ' + name, async (W) => {
  if (!(o && o.none)) await W.join('web.push.apple.com', { os: 'ios' });
  W.q = 0; W.f = (op, f, k) => W.send(op, { dev: TAB, far: 1, run: RUN, ...f }, k); W.rec = (n, f, k) => W.f('beat', { q: ++W.q, n: n || 0, st: 'rec', ...f }, k);
  W.beats = async (from, to, n) => { for (let s = from; s <= to; s += 10) { await W.to(s); await W.rec(n, {}, W.q % 2); } };   // 신호마다 다른 서버가 받는다
  await W.clock.run(2000); W.mark(); W.B.ops = { a: 0, b: 0, d: 0 }; await fn(W);
}, { bare: true, ...o });
await far('10초마다 신호가 오는 동안은 조용하고, 멎으면 25초 뒤 홈 화면 앱으로 알린다', async (W) => {
  assert.deepEqual((await W.rec()).json, { ok: 1, sub: true }, '사파리에는 등록이 없어도 지켜본다'); await W.beats(10, 300); assert.deepEqual(W.got(), []);
  await W.to(330); assert.deepEqual([W.got(), W.push[0].phone, W.push[0].notification, W.push[0].head.topic, W.push[0].head.urgency], [[['lost', 325]], 0, { ...FLOST, navigate: APP + '#far', tag: 'far-' + RUN, lang: 'ko' }, 'rec-' + RUN, 'high']);
  await W.to(900); assert.equal(W.push.length, 1, '말없이 사라진 채면 한 번뿐(더 알리는 것은 Cron)');
  W.mark(); W.q = 0; for (let s = 0; s <= 40; s += 10) { await W.to(s); await W.rec(0, { run: 'fin' }); } await W.f('end', { run: 'fin' }); await W.to(200); assert.deepEqual(W.got(), [], '수업을 끝냈으면 조용하다');
});
await far('마이크가 끊겼다는 말이 오면 6초 뒤와 27초 뒤. 이어졌다고 하면 그것도 한 번 알린다', async (W) => {
  await W.beats(0, 20); await W.to(25); await W.f('hid', { n: 1, why: 'mute' }); await W.to(30); await W.f('beat', { q: 9, n: 1, st: 'mute' }); await W.to(33); assert.deepEqual([W.got(), W.push[0].notification], [[['cut', 31]], { ...FCUT, navigate: APP + '#far', tag: 'far-' + RUN, lang: 'ko' }]);
  await W.to(40); await W.f('back', { n: 1 }); await W.to(41); assert.deepEqual([W.got()[1], W.push[1].notification], [['again', 40], { ...FBACK, navigate: APP + '#/', tag: 'far-' + RUN, lang: 'ko' }], '이어졌다는 말은 앱의 첫 화면으로');
  await W.beats(42, 82, 1); await W.f('back', { n: 1 }); await W.to(88); assert.equal(W.push.length, 2, '같은 알림에 이어졌다는 말은 한 번만'); await W.f('end'); await W.to(200); assert.equal(W.push.length, 2);
  W.mark(); W.q = 0; await W.rec(0, { run: 'b' }); await W.to(3); await W.f('hid', { run: 'b', n: 1, why: 'mute' }); await W.to(7); await W.f('back', { run: 'b', n: 1 }); await W.to(8); await W.f('end', { run: 'b' }); await W.to(60); assert.deepEqual(W.got(), [], '알리기 전에 이어졌으면 아무 말도 하지 않는다');
  // 화면이 닫힐 때 보낸 말(hide)도 같다. 끝난 녹음에는 이어졌다고 하지 않는다
  W.mark(); W.q = 0; await W.rec(0, { run: 'c' }); await W.to(4); await W.f('hid', { run: 'c', n: 1, why: 'hide' }); await W.to(35); assert.deepEqual(W.got(), [['cut', 10], ['cut', 31]]); await W.f('end', { run: 'c' }); await W.to(37); await W.f('back', { run: 'c', n: 1 }); await W.to(120); assert.equal(W.push.length, 2);
});
await far('인터넷이 잠깐 끊겨 헛알림이 갔으면, 신호가 다시 닿을 때 이어지고 있다고 알린다', async (W) => {
  await W.beats(0, 50); await W.to(100); await W.rec(); await W.f('back', { n: 0 }); await W.beats(110, 150); await W.f('end'); await W.to(300); assert.deepEqual(W.got(), [['lost', 75], ['again', 100]]);
  W.mark(); W.q = 0; for (let s = 0; s <= 700; s += 50) { await W.to(s); await W.rec(0, { run: 'weak' }); if (s) await W.f('back', { run: 'weak', n: 0 }); } await W.f('end', { run: 'weak' }); await W.to(900); assert.deepEqual(W.got(), [25, 75, 125, 175, 225, 275, 475, 675].flatMap((s) => [['lost', s], ['again', s + 25]]), '몹시 약한 인터넷: 여섯 번 뒤로는 3분에 한 번, 이어졌다는 말도 알림마다 한 번');
});
await far('이어지고 있다고 알린 바로 뒤에 정말 멈췄으면 그것도 알린다', async (W) => {
  await W.beats(0, 300); await W.to(340); await W.rec(); await W.f('back', { n: 0 }); await W.beats(350, 380); await W.to(1200); assert.deepEqual(W.got(), [['lost', 325], ['again', 340], ['lost', 405]]);
  W.mark(); W.q = 0; await W.rec(0, { run: 'b' }); await W.to(3); await W.f('hid', { run: 'b', n: 1, why: 'mute' }); await W.to(35); await W.f('back', { run: 'b', n: 1 }); await W.to(40); await W.rec(1, { run: 'b' }); await W.to(900); assert.deepEqual(W.got(), [['cut', 9], ['cut', 30], ['again', 35], ['lost', 65]]);
  // 앞 끊김이 이어졌다는 말이 늦게 왔는데 그사이 다시 끊겼다: 이어지고 있다고 하지 않는다
  W.mark(); W.q = 0; await W.rec(0, { run: 'd' }); await W.to(3); await W.f('hid', { run: 'd', n: 1, why: 'mute' }); await W.to(15); await W.f('hid', { run: 'd', n: 2, why: 'mute' }); await W.f('back', { run: 'd', n: 1 }); await W.to(20); assert.deepEqual(W.got(), [['cut', 9]]); await W.to(25); await W.f('back', { run: 'd', n: 2 }); await W.to(26); assert.deepEqual(W.got().slice(-1), [['again', 25]]); await W.f('end', { run: 'd' }); await W.to(300);
  // 알린 뒤로 녹음이 이어진 적이 없으면(소리가 끊긴 채 신호만 닿음) 또 알리지 않는다
  W.mark(); W.q = 0; await W.rec(0, { run: 'e' }); await W.to(40); await W.rec(0, { run: 'e', st: 'mute' }); await W.to(150); assert.deepEqual(W.got(), [['lost', 25]]);
  // far 가 아닌 녹음은 전과 같이 3분을 띄운다(이어졌다고 알리지 않으므로)
  W.mark(); for (let s = 0; s <= 100; s += 50) { await W.to(s); await W.send('beat', { run: 'c', q: 1, n: 0, st: 'rec' }); } await W.to(400); assert.deepEqual(W.got(), [['lost', 25]]);
});
await far('이어지고 있다고 알리는 데 오래 걸려도, 그사이 온 신호는 제때 지켜본다', async (W) => {
  // 신호 하나가 사라진 것(82)은 기다려 주고, 정말 멎으면(132) 알린다
  await W.beats(0, 20); await W.to(60); W.reply = hang; await W.f('back', { n: 0 }); await W.beats(62, 72); await W.to(80); W.reply = null; await W.beats(92, 132); await W.to(400); assert.deepEqual(W.got().filter((x) => x[0] !== 'again'), [['lost', 45], ['lost', 157]]); assert.ok(W.got().some((x) => x[0] === 'again'));
});
await far('알림 서버가 잠깐 거절하면 한 번 더 해 본다. 시간이 모자라면 하지 않는다', async (W) => {
  W.reply = (rec, n) => new Response('', { status: n === 1 ? 503 : 201 }); await W.rec(); await W.to(300); assert.deepEqual(W.got(), [['lost', 25], ['lost', 26.5]]); await W.f('end');
  await W.to(330); W.mark(); W.q = 0; W.reply = () => new Response('', { status: 503 }); await W.rec(0, { run: 'b' }); await W.to(300); assert.deepEqual(W.got(), [['lost', 25], ['lost', 26.5]], '두 번까지'); await W.f('end', { run: 'b' });
  await W.to(330); W.mark(); W.q = 0; W.reply = () => new Promise((r) => { setTimeout(() => r(new Response('', { status: 503 })), 2000); }); await W.rec(0, { run: 'c' }); await W.to(300); assert.deepEqual(W.got(), [['lost', 25]]); await W.f('end', { run: 'c' });
  await W.to(330); W.mark(); W.q = 0; W.reply = () => new Response('', { status: 400 }); await W.rec(0, { run: 'd' }); await W.to(300); assert.deepEqual(W.got(), [['lost', 25]], '다시 해도 소용없는 답'); await W.f('end', { run: 'd' }); W.reply = null;
  // 다시 보내기 전에 수업이 끝났거나, 신호가 다시 닿았거나, 끊겼다는 말이 왔으면 보내지 않는다(끊겼다는 말은 제 길로 알린다)
  const n = {}; for (const [run, op, f, more] of [['e', 'end', {}, []], ['f', 'beat', { q: 2, n: 0, st: 'rec' }, [['lost', 51]]], ['g', 'hid', { n: 1, why: 'mute' }, [['cut', 32], ['cut', 53]]]]) {
    await W.to(330); W.mark(); W.q = 0; n[run] = 0; W.reply = () => new Response('', { status: ++n[run] === 1 ? 503 : 201 }); await W.rec(0, { run }); await W.to(26); await W.f(op, { run, ...f }); await W.to(300); assert.deepEqual(W.got(), [['lost', 25], ...more], run); await W.f('end', { run });
  }
  // 이어지고 있다는 말도 한 번 더. 그사이 끝났거나 또 끊겼으면 하지 않고, 두 번까지이며, 다시 해도 소용없는 답이면 그만둔다
  for (const [run, st, op, f, want] of [['h', [503, 201], '', 0, 2], ['i', [503, 503, 201], '', 0, 2], ['j', [400, 201], '', 0, 1], ['k', [503, 201], 'end', {}, 1], ['l', [503, 201], 'hid', { n: 2, why: 'mute' }, 1], ['m', [0, 201], '', 0, 2], ['o', [429, 201], '', 0, 2]]) {
    await W.to(330); W.mark(); W.q = 0; W.reply = null; await W.rec(0, { run }); await W.to(3); await W.f('hid', { run, n: 1, why: 'mute' }); await W.to(12); let k = 0; W.reply = (rec, i) => { if (W.push[i - 1].kind !== 'again') return new Response('', { status: 201 }); const s = st[k++]; if (!s) throw new TypeError('down'); return new Response('', { status: s }); };
    await W.f('back', { run, n: 1 }); await W.to(12.6); if (op) await W.f(op, { run, ...f }); await W.to(18); if (op !== 'end') { await W.f('back', { run, n: 2 }); await W.to(19); await W.f('end', { run }); }
    await W.to(300); assert.deepEqual(W.got().filter((x) => x[0] === 'again'), [['again', 12], ['again', 13.5]].slice(0, want), run);
  }
  W.reply = null;
});
await far('끊겼다는 말이 오다가 사라졌으면, 끊긴 채라는 다음 신호를 그 말로 본다', async (W) => {
  const mute = (n, f, k) => W.f('beat', { q: ++W.q, n, st: 'mute', ...f }, k);
  await W.beats(0, 20); for (const s of [30, 40, 50, 60, 70]) { await W.to(s); await mute(1, {}, W.q % 2); } assert.deepEqual([W.got(), W.push[0].notification.title], [[['cut', 36], ['cut', 57]], FCUT.title]); assert.equal(Math.round((W.B._store.get(W.dir() + 'h1').uploaded - W.zero) / 1000), 30, '끊긴 때는 처음 안 때 그대로 둔다'); await W.to(71); await W.f('back', { n: 1 }); await W.to(72); assert.deepEqual(W.got().slice(2), [['again', 71]]); await W.f('end'); await W.to(200);
  // 늦게라도 그 말이 오면 겹쳐 알리지 않는다
  W.mark(); W.q = 0; await W.rec(0, { run: 'b' }); await W.to(10); await mute(1, { run: 'b' }); await W.to(11); await W.f('hid', { run: 'b', n: 1, why: 'mute' }, 1); await W.to(20); await mute(1, { run: 'b' }); await W.to(41); assert.deepEqual(W.got(), [['cut', 16], ['cut', 37]]); await W.f('end', { run: 'b' }); await W.to(120);
  // 번호가 없거나(끊긴 적 없음), 이어졌다고 한 번호거나, 앞 번호거나, 끝난 녹음이면 아니다: 소리가 막 작아졌을 때의 신호다
  W.mark(); W.q = 0; await W.rec(0, { run: 'c' }); await W.to(5); await mute(0, { run: 'c' }); await W.to(20); await W.f('back', { run: 'c', n: 1 }); await W.to(25); await mute(1, { run: 'c' }); await W.to(40); await W.f('hid', { run: 'c', n: 2, why: 'mute' }); await W.to(41); await mute(1, { run: 'c' }); await W.to(47); assert.deepEqual(W.got(), [['cut', 46]]); await W.f('back', { run: 'c', n: 2 }); await W.to(50); await W.f('end', { run: 'c' }); await W.to(51); await mute(3, { run: 'c' }); await W.to(150); assert.deepEqual([W.got(), W.B.keys('__live/r/').filter((k) => /\/c\/h/.test(k)).map((k) => k.slice(-2))], [[['cut', 46], ['again', 47]], ['h2']]);
  W.mark(); W.q = 0; await mute(0, { run: 'h' }); await W.to(10); await W.rec(0, { run: 'h' }); await W.to(20); await W.rec(1, { run: 'h' }); await W.to(30); await W.f('end', { run: 'h' }); await W.to(120); assert.deepEqual(W.got(), [], '끊겼다는 말과 이어졌다는 말이 모두 사라졌어도, 지금 녹음 중이면 조용하다');
  // 6초 안에 이어지면 조용하다. Cron 도 이 녹음을 이어서 본다. 홈 화면 앱과 갤럭시의 녹음도 같다
  W.mark(); W.q = 0; await W.rec(0, { run: 'd' }); await W.to(10); await mute(1, { run: 'd' }); await W.to(14); await W.f('back', { run: 'd', n: 1 }); await W.to(20); await W.f('end', { run: 'd' }); await W.to(100); assert.deepEqual(W.got(), []);
  W.mark(); await W.send('beat', { run: 'e', q: 1, n: 0, st: 'rec' }); await W.to(10); await W.send('beat', { run: 'e', q: 2, n: 1, st: 'mute' }); await W.to(60); await W.cron(); await W.to(90); await W.cron(1); assert.deepEqual([W.got(), W.push[0].notification.title, W.push[0].notification.navigate], [[['cut', 16], ['cut', 37], ['cut', 90]], CUT.title, APP + '#rec']); await W.send('end', { run: 'e' });
  // 저장소의 목록이 잠깐 안 됐으면 다음 신호에서
  W.mark(); W.q = 0; await W.rec(0, { run: 'f' }); await W.to(10); W.B.fail = (what, key) => (what === 'list' && /\/f\/$/.test(String(key && key.prefix || key)) && W.s() < 15 ? 'down' : ''); await mute(1, { run: 'f' }); await W.to(20); W.B.fail = null; await mute(1, { run: 'f' }); await W.to(30); assert.deepEqual(W.got(), [['cut', 26]]); await W.f('end', { run: 'f' });
});
await far('쓰고 있는 등록은 앱을 열지 않아도 지워지지 않게 한 달마다 새로 적는다. 컴퓨터와 요청 알림의 등록은 그대로 둔다', async (W) => {
  await W.join('fcm.googleapis.com', { dev: 'office-pc-0123456789', os: 'pc' }); const keys = W.B.keys('__live/sub/'), age = (d) => { for (const k of keys) W.B._store.get(k).uploaded = new Date(W.clock.now() - d * 86400000); }, days = () => keys.map((k) => Math.floor((W.clock.now() - W.B._store.get(k).uploaded) / 86400000)), was = keys.map((k) => W.B.json(k)); await W.clock.run(1500);
  age(29); await W.f('far', { run: undefined }); assert.deepEqual(days(), [29, 29]); age(31); await W.f('far', { run: undefined }); assert.deepEqual(days(), keys.map((k) => /office-pc/.test(k) ? 31 : 0)); assert.deepEqual(keys.map((k) => W.B.json(k)), was, '내용은 그대로');
  // 읽은 뒤에 앱이 새로 적었으면 옛 것으로 덮지 않는다
  await W.clock.run(1500); age(31); const k0 = keys.find((k) => !/office-pc/.test(k)), get = W.env.BUCKET.get; W.env.BUCKET.get = async function (k) { const o = await get.apply(this, arguments); if (k === k0) { W.B._store.set(k0, { ...W.B._store.get(k0), etag: 'new', buf: new TextEncoder().encode(JSON.stringify({ ...was[keys.indexOf(k0)], app: 'new' })) }); } return o; };
  await W.f('far', { run: undefined }); W.env.BUCKET.get = get; assert.equal(W.B.json(k0).app, 'new');
});
await far('같은 폰에 다른 선생님이 로그인하면 앞사람의 등록은 지운다', async (W) => {
  const all = [...newSource().match(/const PT_USERS = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]), mine = W.tok; await W.join('fcm.googleapis.com', { dev: 'second-phone-01234567' }); await W.clock.run(1500);
  W.tok = await mintPtToken(W.iso[0], W.env, all[1]); await W.send('sub', { sub: W.phones[0].sub, app: APP, os: 'ios' }); await W.clock.run(1500); assert.deepEqual(W.B.keys('__live/sub/').map((k) => /\/(\d+)-(.{6})/.exec(k).slice(1, 3)), [['0', 'second'], ['1', DEV.slice(0, 6)]]);
  assert.equal((await W.f('far', { run: undefined }, 1)).json.n, 1); W.tok = mine; assert.equal((await W.f('far', { run: undefined }, 1)).json.n, 1, '앞사람의 다른 폰은 그대로');
});
await far('알림을 켠 폰이 없으면 아무것도 적지 않고 그렇다고 답한다. 켜면 다음 신호부터 지켜본다', async (W) => {
  const a = await W.f('far', { run: undefined }); assert.deepEqual(a.json, { ok: 1, n: 0, last: null }); assert.deepEqual((await W.rec()).json, { ok: 1, sub: false }); await W.f('hid', { n: 1 }); await W.f('back', { n: 1 }); await W.f('end'); await W.to(40); assert.deepEqual([W.B.keys('__live/'), W.push.length], [[], 0]);
  assert.deepEqual((await W.f('test', { run: undefined, wait: 0 })).json, { ok: 0, st: 0, sub: false });
  assert.equal((await W.rec(1, { run: 'two' }, 1)).json.sub, false); await W.join('web.push.apple.com', { os: 'ios' }, 1); await W.to(48); assert.equal((await W.rec(1, { run: 'two' }, 1)).json.sub, true, '등록을 받은 서버는 바로'); await W.to(110); assert.equal((await W.rec(1, { run: 'two' }, 0)).json.sub, true, '다른 서버도 1분 안에'); await W.f('end', { run: 'two' });
  assert.equal((await W.rec(0, { run: 'four' }, 1)).json.sub, true); await W.f('end', { run: 'four' }, 1); await W.send('unsub', {}, 1); await W.to(115); assert.equal((await W.rec(0, { run: 'three' }, 1)).json.sub, false); await W.to(190); assert.equal((await W.rec(0, { run: 'three' }, 0)).json.sub, false);
}, { none: true });
await far('이 계정의 폰 모두에 보낸다. 컴퓨터와 다른 사람의 폰은 아니다. 한 대라도 받으면 된다', async (W) => {
  const all = [...newSource().match(/const PT_USERS = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  await W.join('fcm.googleapis.com', { dev: 'second-phone-01234567', app: APP2 }); await W.join('fcm.googleapis.com', { dev: 'office-pc-0123456789', os: 'pc' }); const mine = W.tok; await W.clock.run(1500); W.tok = await mintPtToken(W.iso[0], W.env, all[1]); await W.join('web.push.apple.com', { dev: 'other-phone-01234567', os: 'ios' }); W.tok = mine;
  // 번호가 이 계정의 번호로 시작하는 다른 계정(1과 10)의 폰도 아니다
  const k0 = W.B.keys('__live/sub/')[0], i0 = /sub\/(\d+)-/.exec(k0)[1]; await W.env.BUCKET.put('__live/sub/' + i0 + '0-tenth-phone-012345678', JSON.stringify({ ...W.B.json(k0), os: 'ios', ep: 'https://web.push.apple.com/tenth' }));
  // 같은 폰(같은 연결)이 두 번 적혀 있으면 한 번만
  await W.send('sub', { sub: W.phones[0].sub, app: APP, os: 'ios', dev: 'same-phone-old-01234' }); await W.clock.run(1500); W.mark();
  assert.equal((await W.f('far', { run: undefined })).json.n, 2); await W.rec(); await W.to(30); assert.deepEqual(W.push.map((p) => [p.phone, Math.floor(p.s), p.notification.navigate]).sort(), [[0, 25, APP + '#far'], [1, 25, APP2 + '#far']]);
  W.mark(); W.reply = (rec) => new Response('', { status: rec.url === W.phones[0].endpoint ? 410 : 201 }); await W.f('hid', { run: 'x', n: 1 }); await W.to(20); assert.deepEqual(W.got().map((x) => Math.floor(x[1])), [6, 6], '한 대가 받았으면 다시 보내지 않는다'); await W.to(40); assert.equal((await W.f('far', { run: undefined }, 1)).json.n, 1, '사라진 연결은 지운다. 같은 폰의 옛 등록도 다음 알림에서'); await W.f('end', { run: 'x' });
  W.reply = null; await W.to(60); await W.join('web.push.apple.com', { os: 'ios' }); await W.clock.run(2000); W.mark(); W.reply = () => new Response('', { status: 503 }); await W.f('hid', { run: 'y', n: 1 }); await W.to(12); assert.deepEqual(W.got().map((x) => Math.floor(x[1])), [6, 6, 10, 10], '모두 잠깐 실패했으면 다시 보낸다'); await W.f('end', { run: 'y' });
  await W.to(30); W.mark(); const head = W.phones[W.phones.length - 1].endpoint; W.reply = (rec) => new Response('', { status: rec.url === head ? 503 : 201 }); await W.f('hid', { run: 'z', n: 1 }); await W.to(20); assert.equal(W.push.length, 2, '한 대만 잠깐 실패했으면 받은 폰에 또 보내지 않는다'); await W.f('end', { run: 'z' });
  await W.to(40); W.mark(); W.reply = (rec) => new Response('', { status: rec.url === head ? 410 : 503 }); await W.f('hid', { run: 'w', n: 1 }); await W.to(12); assert.deepEqual(W.got().map((x) => Math.floor(x[1])), [6, 6, 10], '사라진 연결은 빼고, 잠깐 실패한 폰에는 다시 보낸다'); await W.f('end', { run: 'w' });
});
await far('시험 알림: 켜 둔 폰으로 간다. 마지막 결과를 far 로 물어 안다', async (W) => {
  assert.deepEqual((await W.f('test', { run: undefined, wait: 0 })).json, { ok: 1, st: 201 }); assert.deepEqual(W.push[0].notification, { title: '시험 알림입니다', body: '사파리에서 하는 수업의 녹음이 멈추면 이렇게 알려 드립니다.', navigate: APP + '#/', tag: 'far-test', lang: 'ko' });
  const at = W.clock.now(); assert.deepEqual((await W.f('far', { run: undefined })).json, { ok: 1, n: 1, last: { st: 201, at, kind: 'test' } });
  await W.join('fcm.googleapis.com', { dev: 'second-phone-01234567', app: APP2 }); const two = W.B.keys('__live/sub/').map((k) => k.replace('/sub/', '/last/')); assert.equal(two.length, 2); for (const [a, b] of [[at + 1, at + 2], [at + 4, at + 3]]) { await W.clock.run(1100); await W.env.BUCKET.put(two[0], JSON.stringify({ st: 201, at: a, kind: 'cut' })); await W.env.BUCKET.put(two[1], JSON.stringify({ st: 201, at: b, kind: 'lost' })); assert.equal((await W.f('far', { run: undefined })).json.last.at, Math.max(a, b), '가장 최근 것'); }
  await W.send('unsub', { dev: 'second-phone-01234567' });
  W.mark(); assert.deepEqual((await W.f('test', { run: undefined, wait: 10 })).json, { ok: 1, n: 1 }); await W.to(9.9); assert.equal(W.push.length, 0); await W.to(11); assert.deepEqual(W.got(), [['test', 10]]);
  W.mark(); await W.f('test', { run: undefined, wait: 10 }); await W.to(5); await W.send('unsub'); await W.to(30); assert.deepEqual(W.got(), [], '그 사이에 껐으면 보내지 않는다');
});
await far('Cron: 끊긴 채면 모두 세 번까지. 이어졌거나 끝났으면 보내지 않는다. 잘 되는 녹음은 건드리지 않는다', async (W) => {
  const cron = async (from, to) => { for (let s = from; s <= to; s += 60) { await W.to(s); await W.cron(s / 60 % 2); } };
  await W.rec(); await W.to(5); const [open] = W.B.keys('__live/open/'); assert.deepEqual(W.B.json(open), { i: W.B.json(open).i, dev: TAB, run: RUN, far: 1 }, '첫 신호부터 적어 둔다');
  await W.beats(10, 170); await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/').length], [[], 1]); await cron(240, 900); assert.deepEqual(W.got(), [['lost', 195], ['lost', 240], ['lost', 300]]); assert.deepEqual(W.B.keys('__live/open/'), []);
  await W.rec(); await W.f('back', { n: 0 }); await W.to(905); assert.equal(W.B.keys('__live/open/').length, 1, '다시 이어지면 다시 지켜본다'); await W.f('end'); await W.to(960); await W.cron();
  W.mark(); W.q = 0; await W.rec(0, { run: 'b' }); await W.to(30); await cron(120, 120); assert.deepEqual(W.got(), [['lost', 25], ['lost', 120]]); await W.to(130); await W.rec(0, { run: 'b' }); await W.f('back', { run: 'b', n: 0 }); await W.to(140); await W.rec(0, { run: 'b' }); await W.to(142); await W.f('end', { run: 'b' }); await cron(180, 400); assert.deepEqual(W.got().slice(2), [['again', 130]]); assert.deepEqual(W.B.keys('__live/open/'), []);
  // 신호를 지켜보던 서버가 도중에 사라졌다: Cron 이 첫 알림을 보낸다
  W.mark(); W.q = 0; await W.rec(0, { run: 'c' }); await W.to(26); W.B.keys('__live/r/').filter((k) => /\/c\/lost-/.test(k)).forEach((k) => W.B._store.delete(k)); W.B._store.get(W.B.keys('__live/open/')[0]).uploaded = new Date(W.zero); W.push.length = 0; await cron(60, 400); assert.deepEqual(W.got(), [['lost', 60], ['lost', 120], ['lost', 180]]);
  // 처음에 적어 두지 못했어도(저장소가 말썽) 알린 뒤에는 이어서 지켜본다
  W.mark(); W.q = 0; await W.rec(0, { run: 'e' }); W.B.keys('__live/open/').forEach((k) => W.B._store.delete(k)); await cron(60, 240); assert.deepEqual(W.got(), [['lost', 25], ['lost', 120], ['lost', 180]]);
  // 자꾸 끊기는 인터넷: 여섯 번을 넘게 알렸고 앞서 알린 지 3분이 안 되었으면 Cron 도 기다린다
  W.mark(); W.q = 0; for (let s = 0; s <= 300; s += 50) { await W.to(s); await W.rec(0, { run: 'f' }); if (s) await W.f('back', { run: 'f', n: 0 }); } W.push.length = 0; await cron(360, 900); assert.deepEqual(W.got(), [['lost', 480], ['lost', 540], ['lost', 600]]);
  // 한참 전에 멎은 채 끝났다는 말이 오지 않은 것(Cron 을 나중에 건 때): 뒤늦게 알리지 않고 지운다
  W.mark(); W.q = 0; await W.rec(0, { run: 'g' }); await W.to(1500); await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/')], [[['lost', 25]], []]);
  // 막 켠 녹음: 여기에만 적히고 상태는 아직 없다
  W.mark(); const mark = '__live/open/' + 'n'.repeat(24); W.B._store.set(mark, { ...W.B._store.values().next().value }); W.B._store.delete(mark); await W.env.BUCKET.put(mark, JSON.stringify({ i: 0, dev: TAB, run: 'new', far: 1 })); await W.cron(); assert.deepEqual([W.got(), W.B.keys('__live/open/')], [[], [mark]]); W.B._store.delete(mark);
  // 끊겼다는 말(hid)이 온 것은 전과 같은 길로
  W.mark(); W.q = 0; await W.rec(0, { run: 'd' }); await W.to(3); await W.f('hid', { run: 'd', n: 1 }); await W.to(40); await cron(60, 400); assert.deepEqual([W.got(), W.push[2].notification.title], [[['cut', 9], ['cut', 30], ['cut', 120]], FCUT.title]);
});
await far('저장소가 말썽이어도 헛되이 멈추지 않는다. 받을 폰을 찾지 못했으면 있는 것으로 보고 지켜본다', async (W) => {
  W.B.fail = (what, key) => (what === 'list' && /__live\/sub/.test(String(key && key.prefix || key)) && W.s() < 5 ? 'down' : ''); const r = await W.rec(); await W.to(6); assert.deepEqual(r.json, { ok: 1, sub: true }); await W.to(40); assert.deepEqual(W.got(), [['lost', 25]]);
  W.B.fail = null; W.mark(); let n = 0; W.reply = () => (++n === 1 ? new Response('', { status: 500 }) : new Response('', { status: 201 })); await W.f('hid', { run: 'b', n: 1 }); await W.to(60); assert.deepEqual(W.got(), [['cut', 6], ['cut', 10], ['cut', 27]]); await W.f('end', { run: 'b' });
});
await sim('far 가 아닌 녹음은 전과 같이 그 폰으로만 알린다', async (W) => {
  await W.join('web.push.apple.com', { dev: 'icon-app-0123456789a', os: 'ios' }); await W.to(3); W.mark(); await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec' }); await W.to(100); assert.deepEqual([W.push.map((p) => [p.phone, p.kind, p.s]), W.B.keys('__live/open/')], [[[0, 'lost', 25]], []]);
  W.mark(); assert.deepEqual((await W.send('beat', { run: RUN, q: 1, n: 0, st: 'rec', dev: TAB })).json, { ok: 1, sub: false }, '옛 앱의 사파리'); await W.send('back', { run: RUN, n: 1 }); await W.to(20); await W.send('end', { run: RUN }); assert.deepEqual(W.got(), [], '이어졌다는 알림은 far 에만');
});

// ───────────────────────── 8. 지난 것 지우기 ─────────────────────────
const DAY = 86400;
await sim('하루 지난 녹음 상태는 등록할 때 지운다(여섯 시간에 한 번까지). 등록과 다른 자료는 그대로', async (W) => {
  await W.send('hid', { run: 'old', n: 1 }); await W.to(DAY * 0.5); await W.send('hid', { run: 'new', n: 1 }); await W.B.put('__meta/x', '{}'); await W.B.put('bay1/tm_bay1_1_scene.mp4', 'v'); await W.B.put('ptr/' + 'a'.repeat(30) + '.json', '{}');
  await W.to(DAY * 1.2); const keep = W.B.keys().filter((k) => !/\/old\/|\.old$/.test(k)); assert.ok(W.B.keys().length > keep.length);
  const lists = async (k) => { W.B.ops = { a: 0, b: 0, d: 0 }; assert.equal((await W.send('sub', { sub: W.phones[0].sub, app: APP }, k)).status, 200); return W.B.ops.a; };
  assert.equal(await lists(0), 6, '쓰기 하나 + 표시 하나 + 목록 넷'); assert.deepEqual(W.B.keys(), keep);
  await W.clock.run(2000); assert.deepEqual([await lists(0), (await W.clock.run(2000), await lists(1))], [1, 1], '여섯 시간 안에는 다른 서버도 다시 하지 않는다');
  await W.to(DAY * 1.5); assert.equal(await lists(1), 6);
});
await sim('Cron 도 지난 것을 지운다. 앱을 넉 달 동안 열지 않은 폰의 등록은 그때 지운다', async (W) => {
  await W.send('test', { wait: 0 }); await W.to(DAY * 119); await W.cron(); assert.equal(W.B.keys('__live/sub/').length + W.B.keys('__live/last/').length, 2);
  await W.to(DAY * 121); await W.cron(); assert.deepEqual(W.B.keys('__live/'), ['__live/clean']);
});
await sim('지울 것이 천 개가 넘어도 나누어 지운다', async (W) => {
  for (let i = 0; i < 2300; i++) W.B._store.set('__live/r/0-x/r' + i + '/h1', { buf: new Uint8Array(2), etag: 'e', uploaded: new Date(T0) }); await W.to(DAY * 2); await W.cron(); assert.equal(W.B.keys('__live/r/').length, 0);
});

// ───────────────────────── 9. 밖에서 볼 수 없는가, 골프 앱은 그대로인가 ─────────────────────────
await sim('__live/ 와 알림 열쇠는 읽기·쓰기·지우기·목록 보기가 되지 않는다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(10); await W.send('key'); const w = W.iso[0], own = W.B.keys('__live/').concat(VAPID), H = { 'X-API-Key': KEY, 'Content-Type': 'application/json' };
  const live = own.filter((k) => /sub|open|\/h1/.test(k)); assert.equal(live.length, 3);
  for (const k of live.concat(VAPID)) {
    const stored = W.B._store.get(k).buf.slice();
    for (const p of [k, encodeURIComponent(k), k.replace('__', '%5F%5F'), k.replace('/', '%2f'), './' + k, 'x/../' + k, '/' + k]) {
      for (const h of [{}, H]) for (const m of ['GET', 'HEAD']) { const r = await get(w, W.env, m, '/' + p, h); assert.equal(r.status, 404, m + ' ' + p); for (const s of W.phones[0].secrets.concat(W.B.json(VAPID).d)) assert.equal(r.text.indexOf(s), -1); }
      assert.ok((await get(w, W.env, 'GET', '/' + p, { ...H, Range: 'bytes=0-9' })).status === 404);
      assert.ok((await get(w, W.env, 'PUT', '/' + p, H, '{}')).status >= 400, 'PUT ' + p); assert.ok((await get(w, W.env, 'DELETE', '/' + p, H)).status >= 400, 'DELETE ' + p);
      assert.ok(W.B._store.has(k) && Buffer.compare(W.B._store.get(k).buf, stored) === 0, p);
    }
  }
  const l = await get(w, W.env, 'GET', '/__list', H); assert.equal(l.status, 200); assert.ok(!l.json.objects.some((o) => /^__/.test(o.key)), '공용 열쇠에는 서버가 쓰는 자리가 보이지 않는다');
  const ad = await get(w, { ...W.env, ADMIN_KEY: 'admin-key-for-test' }, 'GET', '/__list', { 'X-Admin-Key': 'admin-key-for-test' }); assert.ok(ad.json.objects.some((o) => o.key === VAPID) && !ad.json.objects.some((o) => /^__live/.test(o.key)), '관리자에게도 폰의 표식은 보이지 않는다');
  for (const s of W.phones[0].secrets.concat(DEV, W.B.json(VAPID).d)) assert.equal(l.text.indexOf(s), -1, '목록에 비밀이나 폰의 표식이 없다');
});
await sim('골프 앱의 길은 그대로: 목록·올리기·받기·지우기·로그·없는 길의 답이 예전 워커와 같다', async (W) => {
  await W.send('hid', { run: RUN, n: 1 }); await W.to(10);   // 알림이 쓰는 자리가 있어도 골프 앱의 목록은 달라지지 않는다
  const old = await loadBase(), was = { APP_API_KEY: KEY, BUCKET: fakeBucket() }; for (const k of W.B.keys().filter((x) => x.indexOf('__') !== 0)) was.BUCKET._store.set(k, W.B._store.get(k));
  const H = { 'X-API-Key': KEY }, k = 'bay1/tm_bay1_1766800000_scene.mp4', body = new Uint8Array(3000).fill(5), strip = (r) => { const h = { ...r.headers }; delete h.etag; return { ...r, headers: h, text: r.text.replace(/"etag":"[^"]*"/g, ''), json: 0, logs: r.logs.map((x) => { const c = { ...x }; delete c.t; delete c.ms; return c; }) }; };
  for (const [m, p, h, b] of [['GET', '/__list', H], ['PUT', '/' + encodeURIComponent(k), { ...H, 'Content-Type': 'video/mp4' }, body], ['HEAD', '/' + k, {}], ['GET', '/' + k, { Range: 'bytes=0-99' }], ['GET', '/' + k, {}], ['GET', '/__list', H], ['DELETE', '/' + k, H], ['GET', '/' + k, {}],
    ['POST', '/stt', H, ''], ['POST', '/db', H, '{}'], ['GET', '/r/__ping', {}], ['OPTIONS', '/' + k, {}], ['DELETE', '/__meta/x', H], ['PUT', '/nope.txt', { ...H, 'Content-Type': 'text/plain' }, 'x'], ['GET', '/nope', {}]]) assert.deepEqual(strip(await get(W.iso[0], W.env, m, p, h, b)), strip(await get(old, was, m, p, h, b)), m + ' ' + p);
  const v = await get(W.iso[0], W.env, 'GET', '/__ver'); assert.deepEqual(v.json.push, { v: 2 });
});

// ───────────────────────── 10. 대표에게 온 요청 알리기(own) ─────────────────────────
// 대표의 폰 하나가 '요청 알림'을 켜 두었고 선생님은 둘이다. 요청은 진짜 /pt-count 로 보낸다. 회원 이름은 지어낸 것이고, 계정 이름은 워커 소스에서 읽는다
const ACC = ptAccounts(newSource()), B1 = 'boss-phone-0123456789', B2 = 'boss-ipad-0123456789ab', CNT = APP + '#/counts', OWNTOLD = '__meta/own-told.json';
const who = (s) => String(s).split(ACC.staff[0]).join('김').split(ACC.staff[1]).join('이');
const boss = (name, fn, o) => sim(name, async (W) => {
  W.who = {}; for (const [k, u] of [['admin', ACC.admin], ['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) { const p = u === firstPtUser(newSource()) ? W.tok : mintPtToken(W.iso[0], W.env, u); await W.clock.run(2000); W.who[k] = await p; }
  // 아무 길로나 보내고, 맡긴 일이 모두 30초 안에 오류 없이 끝나는지도 본다
  W.hit = async (p, method, path, body, headers, k) => {
    const pend = [], x = { at: W.clock.now(), done: false };
    W.iso[k || 0].fetch(new Request('https://worker.example.test' + path, { method, headers: { 'X-PT-Token': W.who[p] || '', 'Content-Type': 'application/json', ...headers }, body: body && typeof body === 'object' && !(body instanceof Uint8Array) ? JSON.stringify(body) : body }), W.env, { waitUntil: (j) => { pend.push(j); } }).then(async (r) => {
      x.status = r.status; x.text = await r.text(); try { x.json = JSON.parse(x.text); } catch (e) { } x.took = W.clock.now() - x.at;
      await Promise.all(pend); x.done = true; assert.ok(W.clock.now() - x.at <= 30000, '30초를 넘김');
    }).catch((e) => { W.bad.push(path + ': ' + ((e && e.stack) || e)); });
    await W.clock.settle(); return x;
  };
  W.ask = (p, id, more, k) => W.hit(p, 'POST', '/pt-count', { op: 'ask', id, mkey: 'm_' + id, name: '홍길동', was: { t: 30, u: 14 }, to: { t: 40, u: 21 }, why: '종이 일지와 맞춤', at: W.clock.now(), ...more }, {}, k);
  W.poll = (p, ids, k) => W.hit(p, 'GET', '/pt-count?ids=' + ids, undefined, {}, k);
  W.decide = (ids, yes) => W.hit('admin', 'POST', '/pt-count', { op: 'decide', ids, yes });
  W.on = (dev, host, f) => W.join(host || 'web.push.apple.com', { own: 1, t: W.who.admin, dev: dev || B1, os: 'ios', ...f });
  W.rang = () => W.push.map((p) => [p.s, who(p.notification.title), !!p.notification.silent]);   // [몇 초에, 제목, 소리 없이?]
  W.t0 = W.clock.now(); await W.send('key');
  if (!(o && o.none)) { W.boss = await W.on(); assert.deepEqual([W.boss.r.status, W.boss.r.json], [200, { ok: 1, last: null }]); }
  await W.clock.run(5000); W.mark(); await fn(W);
}, { bare: true, ...o });
const ownKeys = (W) => W.B.keys('__live/own/').map((k) => k.slice(11));

await boss('own: 등록과 시험은 대표 계정만 된다. 지우기는 그 기기에 로그인한 누구나. 녹음 알림의 등록과는 따로다', async (W) => {
  const rec = W.B.json('__live/own/' + B1); assert.deepEqual([ownKeys(W), rec], [[B1], { ep: W.boss.endpoint, p256dh: W.boss.sub.keys.p256dh, auth: W.boss.sub.keys.auth, app: APP, os: 'ios', at: new Date(W.t0).toISOString() }]);
  for (const p of ['kim', 'lee']) {
    const a = await W.on('trainer-phone-0123456789', '', { t: W.who[p] }); assert.deepEqual([a.r.status, a.r.json], [403, { error: 'forbidden' }]);
    const b = await W.send('test', { own: 1, t: W.who[p], dev: B1, wait: 0 }); assert.equal(b.status, 403);
  }
  assert.deepEqual([ownKeys(W), W.push.length], [[B1], 0]);
  // 같은 폰이 녹음 알림도 켰다: 하나를 꺼도 다른 하나는 남는다
  await W.join('web.push.apple.com', { t: W.who.admin, dev: B1 }); assert.equal(W.B.keys('__live/sub/').length, 1);
  assert.deepEqual((await W.send('unsub', { t: W.who.admin, dev: B1 })).json, { ok: 1 }); assert.deepEqual([W.B.keys('__live/sub/').length, ownKeys(W)], [0, [B1]]);
  await W.clock.run(1500); await W.join('web.push.apple.com', { t: W.who.admin, dev: B1 }); assert.deepEqual((await W.send('unsub', { own: 1, t: W.who.kim, dev: B1 })).json, { ok: 1 }, '대표가 잠깐 로그인했던 선생님 폰'); assert.deepEqual([W.B.keys('__live/sub/').length, ownKeys(W)], [1, []]);
  for (const own of [true, '1', 2, {}]) { await W.clock.run(1500); await W.join('web.push.apple.com', { t: W.who.kim, own }); } assert.equal(ownKeys(W).length, 0);
  assert.deepEqual(W.lines().filter((l) => /^own/.test(l.op)).map((l) => l.op.slice(4) + l.st).join(), 'sub200,sub403,test403,sub403,test403,unsub200', '로그에 요청 알림의 일이라고 남는다');
});
await boss('대표 계정으로 사파리에서 하는 수업은 요청 알림만 켜 둔 폰으로도 알린다. 다른 선생님의 수업은 아니다', async (W) => {
  const tab = (t, op, f) => W.send(op, { t, dev: TAB, far: 1, ...f }); W.mark();
  assert.deepEqual([(await tab(W.who.admin, 'far')).json.n, (await tab(W.who.kim, 'far')).json.n], [1, 0]);
  for (const t of [W.who.admin, W.who.kim]) await tab(t, 'beat', { run: 'r1', q: 1, n: 0, st: 'rec' }); await W.to(40); assert.deepEqual([W.got(), W.push[0].notification], [[['lost', 25]], { ...FLOST, navigate: APP + '#far', tag: 'far-r1', lang: 'ko' }]);
  await W.join('web.push.apple.com', { t: W.who.admin, dev: B1, os: 'ios' }); await W.clock.run(61000); W.mark(); const n = (await tab(W.who.admin, 'far')).json.n; await tab(W.who.admin, 'test', { wait: 0 }); assert.equal(W.push.length, n, '켜 둔 등록마다 한 번');
  // 요청 알림의 등록은 새로 적지 않는다: 적힌 때로 어느 기기의 것이 오래되었는지 가린다
  const was = new Date(W.clock.now() - 90 * 86400000); W.B._store.get('__live/own/' + B1).uploaded = was; await W.clock.run(61000); assert.equal((await tab(W.who.admin, 'far')).json.n, n); assert.equal(+new Date(W.B._store.get('__live/own/' + B1).uploaded), +was);
});
await boss('own test: 요청이 오면 어떻게 보이는지 그대로. 등록이 없으면 없다고 답한다', async (W) => {
  const a = await W.send('test', { own: 1, t: W.who.admin, dev: B1, wait: 0 });
  assert.deepEqual([a.json, W.push[0].notification, W.push[0].kind, W.push[0].head.topic], [{ ok: 1, st: 201 }, { title: '시험 알림입니다', body: '선생님이 횟수 승인을 요청하면 이렇게 알려 드립니다.', navigate: CNT, tag: 'own-test', lang: 'ko' }, 'test', 'own-test']);
  W.mark(); await W.send('test', { own: 1, t: W.who.admin, dev: B1, wait: 5 }); await W.to(4.9); assert.equal(W.push.length, 0); await W.to(6); assert.deepEqual(W.got(), [['test', 5]]);
  assert.deepEqual((await W.send('test', { own: 1, t: W.who.admin, dev: B2, wait: 0 })).json, { ok: 0, st: 0, sub: false });
  await W.clock.run(2000); assert.deepEqual((await W.on(B1)).r.json.last, { st: 201, at: W.t0 + 10000, kind: 'test' }, '마지막 결과를 알려 준다');
});
await boss('요청이 오면 대표의 모든 기기에 바로 알린다. 선생님의 답은 기다리게 하지 않고, 회원 이름은 넣지 않는다', async (W) => {
  await W.on(B2, 'fcm.googleapis.com', { app: APP2 }); await W.join('fcm.googleapis.com', { t: W.who.lee, dev: 'trainer-phone-0123456789' }); W.mark();
  const r = await W.ask('kim', 'l_1'); assert.deepEqual([r.status, r.took, r.json.req.map((x) => x.st), 'own' in r.json], [200, 0, ['wait'], false]); await W.to(30);
  assert.deepEqual(W.push.map((p) => [p.phone, p.s]).sort(), [[0, 0], [1, 0]], '녹음 알림만 켠 선생님 폰으로는 가지 않는다');
  for (const p of W.push) {
    const { authorization, ...head } = p.head; assert.deepEqual(head, { ttl: '172800', urgency: 'high', topic: 'own-cnt', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' });
    assert.deepEqual([p.web_push, p.kind, { ...p.notification, body: who(p.notification.body) }], [8030, 'cnt', { title: '횟수 승인 요청', body: '김 선생님이 요청했습니다. 누르면 승인 화면이 열립니다.', navigate: (p.phone ? APP2 : APP) + '#/counts', tag: 'own-cnt', lang: 'ko' }]);
    assert.ok(!/홍길동|종이 일지/.test(JSON.stringify(p.notification)));
  }
  assert.ok(!/홍길동|종이 일지/.test(W.logs.join()));
});
await boss('같은 요청을 다시 보내면(답을 못 받은 폰) 다시 알리지 않는다. 바로 승인되는 요청과 받지 않은 요청도 알리지 않는다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(400); await W.ask('kim', 'l_1'); await W.ask('kim', 'l_1', {}, 1); await W.to(800); assert.equal(W.push.length, 1);
  await W.ask('admin', 'l_2'); await W.ask('kim', 'l_3', { why: '' }); await W.hit('kim', 'POST', '/pt-count', { op: 'log', items: [{ id: 'a_1', k: 'add', mkey: 'm_1', name: '홍길동', at: W.clock.now(), q: 10 }] }); await W.to(1200); assert.equal(W.push.length, 1);
  await W.hit('admin', 'POST', '/pt-count', { op: 'lock', on: false }); await W.to(1210); await W.ask('kim', 'l_4'); await W.to(1300); assert.equal(W.push.length, 1, '잠금을 풀어 두었으면 물을 것이 없다');
});
await boss('여럿을 이어서 보내면 첫 것만 소리를 내고, 5분 안에 또 온 것은 소리 없이 몇 건인지만 바꾼다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(60); await W.ask('kim', 'l_2'); await W.to(120); await W.ask('lee', 'l_3', {}, 1); await W.to(290); await W.ask('kim', 'l_4'); await W.to(310); await W.ask('kim', 'l_5'); await W.to(400);
  assert.deepEqual(W.rang(), [[0, '횟수 승인 요청', false], [60, '횟수 승인 요청 2건', true], [120, '횟수 승인 요청 3건', true], [290, '횟수 승인 요청 4건', true], [310, '횟수 승인 요청 5건', false]]);
  assert.deepEqual([W.push.map((p) => p.head.topic), new Set(W.push.map((p) => p.notification.tag)).size, who(W.push[2].notification.body).slice(0, 1)], [['own-cnt', 'own-cnt-q', 'own-cnt-q', 'own-cnt-q', 'own-cnt'], 1, '이'], '꺼져 있던 폰이 켜지면 소리 나는 것도 함께 받는다(Topic 이 다르다). 화면에서는 하나로 바뀐다(tag 가 같다)');
});
await boss('앞의 요청에 답했거나 그 사이에 앱을 열어 보았으면 다음 요청은 다시 소리를 낸다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(20); await W.decide(['l_1'], true); await W.to(40); await W.ask('kim', 'l_2'); await W.to(50);
  await W.send('sub', { own: 1, t: W.who.admin, dev: B1, sub: W.boss.sub, app: APP }); await W.to(60); await W.ask('lee', 'l_3'); await W.to(70); await W.ask('lee', 'l_4'); await W.to(100);
  assert.deepEqual(W.rang(), [[0, '횟수 승인 요청', false], [40, '횟수 승인 요청', false], [60, '횟수 승인 요청 2건', false], [70, '횟수 승인 요청 3건', false]], '앱을 연 뒤로 소리 나는 알림이 다시 갔는지는 5분이 지날 때까지 새로 세지 않는다');
});
await boss('첫 알림이 그 기기에 가지 못했으면 다음 것은 소리를 낸다. 간 기기에는 소리 없이', async (W) => {
  await W.on(B2, 'fcm.googleapis.com'); await W.clock.run(5000); W.mark(); W.reply = (rec) => new Response('', { status: rec.url === W.boss.endpoint ? 500 : 201 });
  await W.ask('kim', 'l_1'); await W.to(30); assert.deepEqual(W.push.map((p) => [p.s, p.phone]).sort((x, y) => x[0] - y[0] || x[1] - y[1]), [[0, 0], [0, 1], [2, 0], [8, 0]], '안 되는 기기만 두 번 더'); W.reply = null;
  await W.ask('kim', 'l_2'); await W.to(60); assert.deepEqual(W.push.slice(4).map((p) => [p.phone, !!p.notification.silent]).sort(), [[0, false], [1, true]]);
});
for (const [name, bad] of [['5xx', () => new Response('', { status: 503 })], ['429', () => new Response('', { status: 429 })], ['연결 실패', () => { throw new TypeError('fetch failed'); }]]) await boss('알림 서버가 잠깐 안 되면(' + name + ') 다시 보낸다', async (W) => {
  W.reply = (rec, n) => (n === 1 ? bad() : new Response('', { status: 201 })); await W.ask('kim', 'l_1'); await W.to(60); assert.deepEqual(W.got(), [['cnt', 0], ['cnt', 2]]);
});
await boss('다른 알림이나 어제의 알림이 간 것을, 방금 못 간 요청 알림이 간 것으로 보지 않는다', async (W) => {
  const down = () => new Response('', { status: 500 }), last = () => { const p = W.push[W.push.length - 1]; return [p.kind, !!p.notification.silent]; };
  W.reply = down; await W.ask('kim', 'l_1'); await W.to(20); W.reply = null; await W.send('test', { own: 1, t: W.who.admin, dev: B1 }); await W.to(60); assert.deepEqual([last(), W.B.json('__live/ol/' + B1).st], [['test', false], 201]); await W.ask('kim', 'l_2'); await W.to(80); assert.deepEqual(last(), ['cnt', false], '그 사이에 시험 알림만 갔다');
  await W.decide(['l_1', 'l_2'], true); await W.to(DAY); W.reply = down; W.B.fail = (what, key) => (what === 'put' && /__live\/ol/.test(String(key)) ? 'down' : ''); await W.ask('kim', 'l_3'); await W.to(DAY + 20); W.reply = W.B.fail = null;
  assert.equal(W.B.json('__live/ol/' + B1).st, 201); await W.ask('kim', 'l_4'); await W.to(DAY + 40); assert.deepEqual(last(), ['cnt', false], '적힌 것은 어제의 결과다');
});
await boss('알림 서버가 답하지 않아도 30초 안에 그치고, 요청은 이미 받아 두었다', async (W) => {
  W.reply = hang; const r = await W.ask('kim', 'l_1'); assert.deepEqual([r.status, r.took], [200, 0]); await W.to(60); assert.ok(W.push.length >= 2 && W.push.length <= 3 && r.done, String(W.push.length)); assert.equal((await W.poll('admin', '')).json.req.length, 1);
});
await boss('폰이 더는 받지 않으면(410) 그 등록만 지운다. 400 은 다시 보내지 않고 등록은 둔다', async (W) => {
  await W.on(B2, 'fcm.googleapis.com'); W.mark(); W.reply = (rec) => new Response('', { status: rec.url === W.boss.endpoint ? 410 : 400 }); await W.ask('kim', 'l_1'); await W.to(60);
  assert.deepEqual([W.push.length, ownKeys(W), W.B.json('__live/ol/' + B1).st], [2, [B2], 410]);
  W.reply = null; await W.to(400); await W.ask('kim', 'l_2'); await W.to(420); assert.deepEqual(W.push.slice(2).map((p) => p.phone), [1]);
});
await boss('저장소가 말썽이어도 선생님의 요청은 그대로 받는다', async (W) => {
  W.B.fail = (what, key) => (/__live\/own/.test(String(key)) ? 'down' : ''); const r = await W.ask('kim', 'l_1'); await W.to(20); assert.deepEqual([r.status, r.json.req[0].st, W.push.length], [200, 'wait', 0]);
  const a = await W.poll('admin', ''); await W.to(30); assert.deepEqual([a.status, a.json.req.length, 'own' in a.json], [200, 1, false], '몇 대인지 모르면 말하지 않는다'); W.B.fail = null;
});
await boss('알림을 켠 기기가 없으면 보낼 곳이 없다. 요청은 예전처럼 앱에서 본다', async (W) => {
  const r = await W.ask('kim', 'l_1'); await W.to(30); assert.deepEqual([r.status, W.push.length, W.B.keys('__live/').length], [200, 0, 0]); assert.equal((await W.poll('admin', '')).json.own, 0);
}, { none: 1 });
await boss('대표에게는 알림을 받는 기기가 몇 대인지 알려 준다. 선생님에게는 말하지 않는다', async (W) => {
  assert.equal((await W.poll('admin', '')).json.own, 1); await W.on(B2, 'fcm.googleapis.com'); assert.equal((await W.poll('admin', '')).json.own, 2); assert.ok(!('own' in (await W.poll('kim', 'l_1')).json));
});
await boss('답하지 않은 요청은 하루가 지나 선생님 폰이 물을 때 한 번 더 알린다. 하루에 한 번까지', async (W) => {
  const H = 3600; await W.ask('kim', 'l_1'); await W.to(5 * H); await W.ask('lee', 'l_2'); await W.to(5 * H + 10); W.push.length = 0;
  await W.to(23 * H); await W.poll('kim', 'l_1'); await W.to(24.5 * H); let read = 0; W.B.fail = (what, key) => { if (key === '__meta/ptcount/open.json') read++; return ''; }; await W.poll('kim', 'l_1'); await W.to(24.6 * H); W.B.fail = null; assert.deepEqual([W.push.length, read], [0, 1], '마지막으로 알린 지 하루가 안 됐다. 답하느라 읽은 것으로 알고, 다시 읽지 않는다');
  await W.to(29.5 * H); await Promise.all([W.poll('kim', 'l_1'), W.poll('lee', 'l_2', 1), W.poll('lee', 'l_2', 1)]); await W.to(29.6 * H);
  assert.deepEqual([W.rang(), W.push[0].notification.body], [[[29.5 * H, '횟수 승인 요청 2건', false]], '하루 넘게 답을 기다리는 요청이 있습니다. 누르면 승인 화면이 열립니다.'], '여러 폰이 함께 물어도 한 번');
  await W.to(53 * H); await W.poll('kim', 'l_1'); await W.to(53.1 * H); assert.equal(W.push.length, 1); await W.poll('admin', ''); await W.to(54 * H); await W.poll('kim', 'l_1'); await W.to(54.1 * H); assert.equal(W.push.length, 2, '다음 날 한 번 더');
  await W.decide(['l_1', 'l_2'], true); await W.to(90 * H); await W.poll('kim', 'l_1'); await W.to(90.1 * H); assert.equal(W.push.length, 2, '답했으면 그친다');
});
await boss('다시 알리는 것은 하루를 넘긴 요청이 있을 때만이다. 먼저 온 요청에 답했으면 남은 요청의 나이로 센다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(240); await W.ask('kim', 'l_2'); await W.to(300); await W.decide(['l_1'], true); assert.equal(W.push.length, 2);
  await W.to(DAY + 60); await W.poll('kim', 'l_2'); await W.to(DAY + 90); assert.equal(W.push.length, 2, '알린 지는 하루가 넘었지만 남은 요청은 아직이다');
  await W.to(DAY + 300); await W.poll('kim', 'l_2'); await W.to(DAY + 330); assert.deepEqual(W.rang().slice(2), [[DAY + 300, '횟수 승인 요청', false]]);
});
await boss('두 폰이 같은 순간에 물어 둘 다 하루가 지난 것을 보아도 한 번만 알린다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(DAY + 60); W.push.length = 0; const get0 = W.B.get, held = [];
  W.B.get = async function (k, o) { const r = await get0.call(this, k, o); if (k === '__meta/ptcount/open.json' && held.length < 3) await new Promise((go) => { held.push(go); if (held.length === 3) held.forEach((f) => f()); }); return r; };   // 셋이 모두 옛것을 읽은 다음에야 이어 간다
  await Promise.all([W.poll('kim', 'l_1'), W.poll('lee', 'x', 1), W.poll('kim', 'l_1', 1)]); await W.to(DAY + 120); assert.deepEqual([held.length, W.rang()], [3, [[DAY + 60, '횟수 승인 요청', false]]]);
});
await boss('요청을 거두면 다시 알리지 않는다. 저절로 지나간 하루만으로는(폰이 묻지 않으면) 알리지 않는다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(10); await W.hit('kim', 'POST', '/pt-count', { op: 'cancel', id: 'l_1' }); await W.to(DAY * 2); await W.poll('kim', 'l_1'); await W.cron(); await W.to(DAY * 2 + 60); assert.equal(W.push.length, 1);
});
await boss('등록은 앱을 오래 열지 않아도 지우지 않고, 열 대가 넘으면 가장 오래된 것부터 지운다', async (W) => {
  await W.to(DAY * 28); await W.ask('kim', 'l_1'); await W.to(DAY * 28 + 30); assert.equal(W.push.length, 1);
  for (let i = 0; i < 11; i++) { await W.on('boss-many-0123456789-' + i, 'fcm.googleapis.com'); await W.clock.run(3000); } assert.deepEqual(ownKeys(W), ['10', ...'123456789'].map((i) => 'boss-many-0123456789-' + i).sort()); assert.equal(W.B.json('__live/ol/' + B1), null);
  await W.to(DAY * 400); await W.cron(); assert.equal(ownKeys(W).length, 10);
});
await boss('등록과 결과는 밖에서 읽거나 지울 수 없고, 목록에도 보이지 않는다', async (W) => {
  await W.ask('kim', 'l_1'); await W.to(10); const H = { 'X-API-Key': KEY, 'Content-Type': 'application/json' }, w = W.iso[0], env = { ...W.env, ADMIN_KEY: 'admin-key-for-test' };
  await W.B.put(OWNTOLD, '{}');
  for (const k of ['__live/own/' + B1, '__live/ol/' + B1, OWNTOLD]) { assert.ok(W.B._store.has(k)); for (const m of ['GET', 'HEAD', 'PUT', 'DELETE']) assert.ok((await get(w, W.env, m, '/' + k, H, m === 'PUT' ? '{}' : undefined)).status >= 400, m + ' ' + k); assert.ok(W.B._store.has(k)); }
  for (const [e, h] of [[W.env, H], [env, { 'X-Admin-Key': 'admin-key-for-test' }]]) { const l = await get(w, e, 'GET', '/__list', h); assert.equal(l.status, 200); assert.ok(l.text.indexOf(B1) === -1 && l.text.indexOf('__live') === -1); }
});

// 돈이나 열쇠 문제: 대표만 고칠 수 있다
const AIURL = 'https://api.anthropic.com/v1/messages', STTURL = 'https://openrouter.ai/', GROQURL = 'https://api.groq.com/';
const bill = { ai: null, stt: null, groq: null }, noAi = (type, message, st) => () => jsonRes({ type: 'error', error: { type, message } }, st);
const EMPTY = noAi('invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.', 400), SPENT = noAi('invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.', 400);
const NET = { env: { ANTHROPIC_API_KEY: 'test-ai-key', OPENROUTER_API_KEY: 'test-or-key', GROQ_API_KEY: 'test-groq-key' }, net: [{ match: AIURL, reply: () => bill.ai() }, { match: STTURL, reply: () => bill.stt() }, { match: GROQURL, reply: () => bill.groq() }] };
const GOOD = { ai: () => jsonRes({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: '{}' }], usage: { input_tokens: 5, output_tokens: 5 } }), stt: () => jsonRes({ text: '스쿼트 열 개', usage: { seconds: 60, cost: 0.002 } }), groq: () => jsonRes({ text: '스쿼트 열 개', duration: 60, segments: [{ start: 0, end: 5, text: '스쿼트 열 개', no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.1 }] }) };
const money = (name, fn, more) => boss(name, async (W) => {
  Object.assign(bill, GOOD); const model = (await get(W.iso[0], W.env, 'GET', '/__ver')).json.claude.models[0], wav = new Uint8Array(4000); wav.set([0x52, 0x49, 0x46, 0x46, 0x10, 0x27, 0, 0, 0x57, 0x41, 0x56, 0x45]);
  W.ai = async (more, k) => { const r = await W.hit('kim', 'POST', '/claude', { model, max_tokens: 100, system: '수업', messages: [{ role: 'user', content: '정리' }], ...more }, { 'X-API-Key': KEY }, k); await W.clock.run(1000); return r; };
  W.stt = async () => { const r = await W.hit('kim', 'POST', '/stt?app=pt&v=2&eng=v5', wav, { 'X-API-Key': KEY, 'Content-Type': 'audio/wav' }); await W.clock.run(1000); return r; };
  W.mark(); await fn(W);
}, more ? { env: { ...NET.env, ...more.env }, net: more.net.concat(NET.net) } : NET);
await money('AI 잔액이 떨어지면 대표에게 알린다. 같은 까닭은 반나절에 한 번. 선생님이 받는 답은 그대로다', async (W) => {
  assert.equal((await W.ai()).status, 200); assert.equal(W.push.length, 0); bill.ai = EMPTY;
  const r = await W.ai(); assert.deepEqual([r.status, /credit balance is too low/.test(r.text), r.took], [400, true, 0]);
  assert.deepEqual([W.push.length, W.push[0].notification, W.push[0].kind], [1, { title: 'AI 사용료 잔액이 부족합니다', body: 'Claude Console 의 Billing 화면에서 충전해 주세요. 그때까지 수업 일지를 AI가 정리하지 못합니다.', navigate: APP + '#/settings', tag: 'own-ai', lang: 'ko' }, 'ai']);
  await W.ai({}, 1); await W.to(3600 * 11); await W.ai(); assert.equal(W.push.length, 1); await W.to(3600 * 12.1); await W.ai(); assert.equal(W.push.length, 2);
  bill.ai = SPENT; await W.ai(); assert.deepEqual([W.push.length, W.push[2].notification.title, W.push[2].notification.body.split('.')[0]], [3, 'AI 사용료 한도를 다 썼습니다', 'Claude Console 에서 이번 달 한도를 올려 주세요'], '다른 까닭이면 바로');
  bill.ai = noAi('authentication_error', 'invalid x-api-key', 401); await W.ai(); assert.deepEqual([W.push.length, W.push[3].notification.title], [4, 'AI 열쇠가 맞지 않습니다']);
});
await money('대표가 고칠 수 없는 AI 오류(붐빔, 형식, 서버 고장, 연결 실패)는 알리지 않는다. 흘려보내는 길의 거절은 알린다', async (W) => {
  for (const [a, b, st] of [['overloaded_error', 'Overloaded', 529], ['rate_limit_error', 'This request would exceed your organization rate limit', 429], ['invalid_request_error', 'messages: at least one message is required', 400], ['api_error', 'Internal server error', 500], ['permission_error', 'no access', 403]]) { bill.ai = noAi(a, b, st); assert.equal((await W.ai()).status, st); }
  bill.ai = () => { throw new TypeError('fetch failed'); }; assert.equal((await W.ai()).status, 502); await W.to(60); assert.deepEqual([W.push.length, W.B.json(OWNTOLD)], [0, null]);
  bill.ai = SPENT; assert.equal((await W.ai({ stream: true })).status, 400); assert.equal(W.push.length, 1);
});
await money('받아쓰기 잔액·한도·열쇠 문제를 대표에게 알린다. 까닭 모를 실패는 알리지 않는다', async (W) => {
  const no = (message, st) => () => jsonRes({ error: { message, code: st } }, st), at = async (m) => { await W.to(60 * m); await W.stt(); }, last = () => { const n = W.push[W.push.length - 1].notification; return [n.title, n.body]; };
  assert.equal((await W.stt()).status, 200); bill.stt = no('Insufficient credits', 402); const r = await W.stt(); assert.deepEqual([r.status, r.json.engine], [200, 'whisper-large-v3']);
  assert.deepEqual([W.push.length, W.push[0].notification, W.push[0].kind], [1, { title: '받아쓰기 잔액이 떨어졌습니다', body: 'OpenRouter 를 충전해 주세요. 그때까지 예비 엔진으로 받아씁니다.', navigate: APP + '#/settings', tag: 'own-stt', lang: 'ko' }, 'stt']);
  await at(20); await at(60); assert.equal(W.push.length, 1, '같은 까닭'); bill.stt = no('Key limit exceeded (monthly limit)', 403); await at(80); assert.deepEqual([W.push.length, last()], [2, ['받아쓰기 한도를 다 썼습니다', 'OpenRouter 의 API Keys 에서 열쇠의 한도를 올려 주세요. 그때까지 예비 엔진으로 받아씁니다.']]);
  bill.stt = no('User not found.', 401); bill.groq = no('down', 500); await at(100); assert.deepEqual([W.push.length, last()], [3, ['받아쓰기 열쇠가 맞지 않습니다', '저장 서버의 OPENROUTER_API_KEY 값을 확인해 주세요. 그때까지 받아쓰지 못합니다.']]);
  Object.assign(bill, GOOD); await at(120); bill.stt = no('down', 500); for (const m of [130, 145, 160, 200]) await at(m); assert.equal(W.push.length, 3); await W.clock.run(20000);
});
let el = null;
await money('앞 엔진이 일레븐랩스면 일레븐랩스를 고치라고 한다', async (W) => {
  const no = (status, message) => () => jsonRes({ detail: { status, message } }, 401), last = () => W.push.map((p) => [p.notification.title, p.notification.body]).pop();
  el = no('quota_exceeded', 'This request exceeds your quota'); const r = await W.stt(); assert.equal(r.status, 200); assert.deepEqual([W.push.length, last()], [1, ['받아쓰기 잔액이 떨어졌습니다', 'ElevenLabs 를 충전해 주세요. 그때까지 예비 엔진으로 받아씁니다.']]);
  await W.to(1200); el = no('invalid_api_key', 'Invalid API key'); await W.stt(); assert.deepEqual([W.push.length, last()], [2, ['받아쓰기 열쇠가 맞지 않습니다', '저장 서버의 ELEVENLABS_API_KEY 값을 확인해 주세요. 그때까지 예비 엔진으로 받아씁니다.']]);
}, { env: { ELEVENLABS_API_KEY: 'test-el-key', PT_STT_ORDER: 'scribe,mai,large' }, net: [{ match: 'https://api.elevenlabs.io/', reply: () => el() }] });
await money('알린 표시는 어느 기기에든 갔을 때만 남는다. 하나도 못 갔으면 다음 실패 때 다시 알린다', async (W) => {
  bill.ai = EMPTY; W.reply = () => new Response('', { status: 500 }); await W.ai(); await W.to(30); assert.deepEqual([W.push.length, W.B.json(OWNTOLD)], [3, {}]); W.reply = null; await W.ai(); await W.to(60); assert.deepEqual([W.push.length, Object.keys(W.B.json(OWNTOLD))], [4, ['own-ai']]);
  await W.send('unsub', { own: 1, t: W.who.admin, dev: B1 }); bill.ai = SPENT; const n = W.B.ops.a; await W.ai(); await W.to(90); assert.deepEqual([W.push.length, W.B.json(OWNTOLD)['own-ai'].why], [4, 'q'], '받을 기기가 없으면 적지 않는다'); assert.ok(W.B.ops.a - n <= 4);
});

// ───────────────────────── 11. 얼마나 드는가 ─────────────────────────
await sim('50분 수업 한 번에 드는 요청과 저장소 횟수: 무료로 쓰는 양의 한참 안쪽', async (W) => {
  let q = 0, n = 0, reqs = 0; const go = async (op, f) => { reqs++; await W.send(op, { run: RUN, ...f }, reqs % 2); };
  for (let s = 0; s < 3000; s += 10) {
    await W.to(s);
    if ([600, 1500, 2400].indexOf(s) !== -1) { await go('hid', { n: ++n, why: 'hide' }); await W.to(s + 32); await go('back', { n }); s += 30; await W.to(s + 5); }   // 세 번 끊겼다가 30초쯤 뒤에 이어짐
    await go('beat', { q: ++q, n, st: 'rec' });
  }
  await go('end'); await W.to(3040);
  const { a, b } = W.B.ops, month = 500; assert.deepEqual(W.got().map((x) => x[1]), [606, 627, 1506, 1527, 2406, 2427]);
  say('   (요청 ' + reqs + ', 쓰기·목록 ' + a + ', 읽기 ' + b + ' → 한 달 수업 500번: 요청 ' + reqs * month + ', 쓰기·목록 ' + a * month + ' / 무료 1,000,000, 읽기 ' + b * month + ' / 무료 10,000,000)');
  assert.ok(reqs <= 310 && a <= 340 && b <= 900, [reqs, a, b].join());   // 읽기: 신호마다 둘(등록 확인, 다시 읽기) + 서버마다 1분에 한 번 계정 확인
});

await far('50분 수업 한 번에 드는 요청과 저장소 횟수', async (W) => {
  const go = async (op, f) => { W.reqs = (W.reqs || 0) + 1; await W.f(op, f, W.reqs % 2); };
  for (let s = 0; s < 3000; s += 10) { await W.to(s); await go('beat', { q: ++W.q, n: 0, st: 'rec' }); } await go('end'); await W.to(3040);
  const { a, b } = W.B.ops, month = 500; assert.deepEqual(W.got(), []);
  say('   (far: 요청 ' + W.reqs + ', 쓰기·목록 ' + a + ', 읽기 ' + b + ' → 한 달 수업 500번: 요청 ' + W.reqs * month + ', 쓰기·목록 ' + a * month + ' / 무료 1,000,000, 읽기 ' + b * month + ' / 무료 10,000,000)');
  assert.ok(W.reqs === 301 && a <= 460 && b <= 900, [W.reqs, a, b].join());
});

console.log('\n' + (fails ? 'FAILED ' + fails + ' / ' + count : 'all ' + count + ' passed'));
process.exit(fails ? 1 : 0);
