// CRM 회원 받기(/crm-member) 테스트 — node tests/crm_member.test.mjs   (실패가 하나라도 있으면 종료 코드 1)
// 저장소의 진짜 워커 코드를 가짜 Supabase 로 돌린다. 실제 서버로는 아무것도 나가지 않는다. 이름·번호는 모두 지어낸 것이다.
import assert from 'node:assert/strict';
import { loadNew, fakeBucket, call, mockFetch, jsonRes } from './pt/_worker_harness.mjs';

let fails = 0, count = 0;
async function t(name, fn) {
  count++;
  try { await fn(); console.log('ok ' + name); }
  catch (e) { fails++; console.log('NOT OK ' + name + '\n   ' + String((e && e.stack) || e).split('\n').join('\n   ')); }
}
const KEY = 'crm-test-key-0123456789abcdef';
const SB = 'https://sb.example.test';
// 가짜 Supabase 회원 표: GET 은 select 모양(id, name, phone)으로 쪽을 나눠 주고, POST 는 행을 넣는다
function fakeDb(rows, opt) {
  opt = opt || {};
  const db = { rows: rows.slice(), reads: 0, writes: [] };
  db.net = mockFetch([{ match: SB + '/rest/v1/members', reply: (rec) => {
    assert.equal(rec.headers.apikey, 'service-key'); assert.equal(rec.headers.authorization, 'Bearer service-key');
    if (rec.method === 'GET') {
      db.reads++;
      if (opt.readStatus) return jsonRes({ message: 'x' }, opt.readStatus);
      const u = new URL(rec.url), lim = Number(u.searchParams.get('limit')), off = Number(u.searchParams.get('offset'));
      assert.equal(u.searchParams.get('select'), 'id,name,phone:data->>phone'); assert.equal(u.searchParams.get('order'), 'id.asc');
      return jsonRes(db.rows.slice(off, off + lim).map((r) => ({ id: r.id, name: r.name, phone: (r.data || {}).phone == null ? null : r.data.phone })));
    }
    if (rec.method === 'POST') {
      assert.equal(rec.headers.prefer, 'return=minimal', '덮어쓰는 옵션(merge-duplicates)을 쓰지 않는다');
      if (opt.writeStatus) return jsonRes({ message: 'x' }, opt.writeStatus);
      for (const r of rec.json) { db.writes.push(r); db.rows.push(r); }
      return new Response('', { status: 201 });
    }
    throw new Error('unexpected method ' + rec.method);
  } }]);
  return db;
}
async function setup(rows, opt, envMore) {
  const worker = await loadNew();
  const env = Object.assign({ APP_API_KEY: 'test-app-key', BUCKET: fakeBucket(), SUPABASE_URL: SB, SUPABASE_SERVICE_KEY: 'service-key', CRM_SYNC_KEY: KEY }, envMore || {});
  const db = fakeDb(rows || [], opt);
  const post = (body, headers) => call(worker, env, 'POST', '/crm-member', { headers: Object.assign({ 'X-CRM-Key': KEY, 'Content-Type': 'application/json' }, headers || {}), body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { worker, env, db, post, done: () => db.net.restore() };
}
const M = (id, name, phone) => ({ id, name, color: 'av-green', data: phone === undefined ? {} : { phone } });

await t('열쇠를 넣지 않은 서버에서는 꺼져 있다(501) — 아무것도 읽거나 쓰지 않는다', async () => {
  for (const v of [undefined, '', '   ', 'short-key']) {
    const s = await setup([], null, { CRM_SYNC_KEY: v });
    try {
      const r = await s.post({ name: '가나다', phone: '010-1111-2222' }, { 'X-CRM-Key': v || 'x' });
      assert.equal(r.status, 501); assert.equal(r.json.error, 'crm-not-configured');
      assert.equal((await call(s.worker, s.env, 'GET', '/crm-member', { headers: { 'X-CRM-Key': v || 'x' } })).status, 501);
      assert.equal(s.db.reads, 0); assert.equal(s.db.writes.length, 0);
    } finally { s.done(); }
  }
});
await t('열쇠가 틀리면 401 — 공용 열쇠·직원 토큰 모양으로도 열리지 않는다', async () => {
  const s = await setup([]);
  try {
    for (const h of [{ 'X-CRM-Key': '' }, { 'X-CRM-Key': KEY + 'x' }, { 'X-CRM-Key': KEY.slice(0, -1) }, { 'X-CRM-Key': 'test-app-key' }, { 'X-CRM-Key': '', 'X-API-Key': 'test-app-key' }, { 'X-CRM-Key': '', 'X-Staff-Token': 'gpt1.x.y' }]) {
      assert.equal((await s.post({ name: '가나다', phone: '010-1111-2222' }, h)).status, 401);
    }
    assert.equal(s.db.reads, 0); assert.equal(s.db.writes.length, 0);
  } finally { s.done(); }
});
await t('연결 확인(GET)은 읽거나 쓰지 않고 답한다 · PUT·DELETE 는 405', async () => {
  const s = await setup([M('m1', '가나다', '010-1111-2222')]);
  try {
    const r = await call(s.worker, s.env, 'GET', '/crm-member', { headers: { 'X-CRM-Key': KEY } });
    assert.equal(r.status, 200); assert.deepEqual(r.json, { ok: true, v: 1 });
    for (const m of ['PUT', 'DELETE']) assert.equal((await call(s.worker, s.env, m, '/crm-member', { headers: { 'X-CRM-Key': KEY }, body: '{}' })).status, 405);
    assert.equal(s.db.reads, 0); assert.equal(s.db.writes.length, 0);
  } finally { s.done(); }
});
await t('새 회원을 만든다 — 앱이 쓰는 칸 모양 그대로, 담당은 비움', async () => {
  const s = await setup([M('m1', '가나다', '010-1111-2222'), M('m2', '라마바', '')]);
  try {
    const r = await s.post({ name: '  김  새회원 ', phone: '01033334444', kind: '골프', reg: '2026-12-29' });
    assert.equal(r.status, 200); assert.equal(r.json.result, 'created'); assert.match(r.json.id, /^m\d{13}[0-9a-z]{3}$/);
    assert.equal(s.db.writes.length, 1);
    const w = s.db.writes[0];
    assert.equal(w.id, r.json.id); assert.equal(w.name, '김 새회원'); assert.equal(w.color, 'av-amber', '회원 수(2)에 따른 색');
    assert.deepEqual(Object.keys(w.data).sort(), ['assignedTo', 'avgScore', 'email', 'expiry', 'focusPoints', 'goal', 'golfLessonAmount', 'golfLessonCount', 'golfLessonExpiry', 'golfPTAmount', 'golfPTCount', 'golfPTExpiry', 'handicap', 'memberType', 'ownerWatch', 'phone', 'recConsent', 'recConsentAt', 'recConsentBy', 'recConsentHow', 'recConsentNo', 'registeredDate', 'reportDirty', 'reportDirtyBy', 'reportId'].sort());
    assert.equal(w.data.phone, '010-3333-4444'); assert.equal(w.data.registeredDate, '2026-12-29'); assert.equal(w.data.memberType, 'lesson'); assert.deepEqual(w.data.assignedTo, []);
    // 같은 것을 다시 보내면(답을 못 받아 다시 보낸 경우) 또 만들지 않는다
    const again = await s.post({ name: '김 새회원', phone: '010-3333-4444', kind: '골프' });
    assert.equal(again.json.result, 'exists'); assert.equal(again.json.id, r.json.id); assert.equal(s.db.writes.length, 1);
  } finally { s.done(); }
});
await t('앱의 칸 모양이 cloud.upsertMember 와 같다(앱 소스에서 읽어 견줌)', async () => {
  const fs = await import('node:fs'); const path = await import('node:path'); const { REPO } = await import('./pt/_worker_harness.mjs');
  const src = fs.readFileSync(path.join(REPO, 'js/app_core.js'), 'utf8');
  const i = src.indexOf('var extra={phone:'); assert.ok(i > 0);
  const lit = src.slice(i, src.indexOf("};return await this._w('upsert','members'", i));
  const keys = Array.from(lit.matchAll(/(?:^var extra=\{|,\s*)([A-Za-z]+):/g)).map((m) => m[1]);
  assert.ok(keys.length >= 20);
  const s = await setup([]);
  try {
    await s.post({ name: '가나다', phone: '010-1111-2222' });
    assert.deepEqual(Object.keys(s.db.writes[0].data).sort(), Array.from(new Set(keys)).sort());
    const colors = /const AVATAR_COLORS = (\[[^\]]+\])/.exec(src)[1].replace(/'/g, '"');
    assert.equal(s.db.writes[0].color, JSON.parse(colors)[0]);
  } finally { s.done(); }
});
await t('연락처는 숫자로 견준다(하이픈·빈칸·+82) · 이름은 빈칸을 빼고 견준다', async () => {
  for (const have of ['010-1111-2222', '01011112222', '010 1111 2222', '+82 10-1111-2222']) {
    const s = await setup([M('m9', '가 나다', have)]);
    try {
      for (const phone of ['010-1111-2222', '01011112222', '+821011112222']) {
        const r = await s.post({ name: '가나다', phone });
        assert.equal(r.json.result, 'exists', have + ' / ' + phone); assert.equal(r.json.id, 'm9');
      }
      assert.equal(s.db.writes.length, 0);
    } finally { s.done(); }
  }
});
await t('연락처가 같은데 이름이 다르면 만들지 않고 알린다 — 그 회원의 이름·id 는 돌려주지 않는다', async () => {
  const s = await setup([M('m1', '가나다', '010-1111-2222')]);
  try {
    const r = await s.post({ name: '라마바', phone: '010-1111-2222' });
    assert.equal(r.status, 200); assert.deepEqual(r.json, { ok: true, result: 'name-differs' }); assert.equal(s.db.writes.length, 0);
  } finally { s.done(); }
});
await t('같은 연락처에 이름이 같은 회원과 다른 회원이 함께 있으면 같은 회원을 고른다', async () => {
  const s = await setup([M('m1', '라마바', '010-1111-2222'), M('m2', '가나다', '010-1111-2222')]);
  try { const r = await s.post({ name: '가나다', phone: '010-1111-2222' }); assert.equal(r.json.result, 'exists'); assert.equal(r.json.id, 'm2'); } finally { s.done(); }
});
await t('dry 는 찾아보기만 한다', async () => {
  const s = await setup([M('m1', '가나다', '010-1111-2222')]);
  try {
    assert.equal((await s.post({ name: '새사람', phone: '010-5555-6666', dry: true })).json.result, 'would-create');
    assert.equal((await s.post({ name: '가나다', phone: '010-1111-2222', dry: true })).json.result, 'exists');
    assert.equal(s.db.writes.length, 0);
    assert.equal((await s.post({ name: '새사람', phone: '010-5555-6666', dry: 'true' })).json.result, 'created', 'true 글자는 dry 가 아니다');
  } finally { s.done(); }
});
await t('이름이 없거나 연락처가 휴대폰 번호가 아니면 만들지 않는다(422) · 본문이 이상하면 400·413', async () => {
  const s = await setup([]);
  try {
    for (const b of [{ phone: '010-1111-2222' }, { name: '  ', phone: '010-1111-2222' }, { name: 'x'.repeat(41), phone: '010-1111-2222' }]) { const r = await s.post(b); assert.equal(r.status, 422); assert.equal(r.json.error, 'name'); }
    for (const p of [undefined, '', '1234', '02-123-4567', '010-1111-222', '010-1111-22223', '0101111222a2222']) { const r = await s.post({ name: '가나다', phone: p }); assert.equal(r.status, 422, String(p)); assert.equal(r.json.error, 'phone'); }
    for (const b of ['{x', '[]', '"a"', 'null']) assert.equal((await s.post(b)).status, 400);
    assert.equal((await s.post(JSON.stringify({ name: '가나다', phone: '010-1111-2222', pad: 'x'.repeat(5000) }))).status, 413);
    assert.equal(s.db.reads, 0); assert.equal(s.db.writes.length, 0);
    assert.equal((await s.post({ name: '옛번호', phone: '011-234-5678' })).json.result, 'created', '옛 번호(011, 10자리)는 받는다');
    assert.equal(s.db.writes[0].data.phone, '011-234-5678');
  } finally { s.done(); }
});
await t('종류 → 앱의 탭: 골프만이면 골프, PT 가 들었으면 PT+골프, 비었으면 앱의 기본값', async () => {
  const want = { '골프': 'lesson', ' 골프 ': 'lesson', 'PT': 'pt_lesson', '골프PT': 'pt_lesson', '골프 PT': 'pt_lesson', '골프+PT': 'pt_lesson', '골프+골프PT': 'pt_lesson', 'pt': 'pt_lesson', '': 'pt_lesson', '모르는글': 'pt_lesson' };
  let n = 0;
  for (const kind of Object.keys(want)) {
    const s = await setup([]);
    try { await s.post({ name: '가나다', phone: '010-1111-' + String(2000 + (n++)), kind }); assert.equal(s.db.writes[0].data.memberType, want[kind], JSON.stringify(kind)); } finally { s.done(); }
  }
});
await t('등록일: 날짜 모양이 아니거나 없는 날이면 오늘(한국 날짜)', async () => {
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  let n = 0;
  for (const [reg, want] of [['2026-01-05', '2026-01-05'], ['2026-02-30', today], ['26-1-5', today], [undefined, today], [20260105, today]]) {
    const s = await setup([]);
    try { await s.post({ name: '가나다', phone: '010-1111-' + String(3000 + (n++)), reg }); assert.equal(s.db.writes[0].data.registeredDate, want, String(reg)); } finally { s.done(); }
  }
});
await t('회원이 1000명을 넘어도 끝까지 읽고 견준다', async () => {
  const rows = []; for (let i = 0; i < 2300; i++) rows.push(M('m' + String(i).padStart(5, '0'), '회원' + i, '010-7' + String(i).padStart(3, '0').slice(-3) + '-' + String(1000 + i).slice(-4)));
  rows[2250] = M('m02250', '끝쪽회원', '010-9999-8888');
  const s = await setup(rows);
  try {
    const r = await s.post({ name: '끝쪽회원', phone: '01099998888' });
    assert.equal(r.json.result, 'exists'); assert.equal(r.json.id, 'm02250'); assert.equal(s.db.reads, 3); assert.equal(s.db.writes.length, 0);
  } finally { s.done(); }
});
await t('Supabase 가 읽기·쓰기를 거절하면 502 — 읽기가 실패하면 만들지 않는다', async () => {
  let s = await setup([], { readStatus: 500 });
  try { const r = await s.post({ name: '가나다', phone: '010-1111-2222' }); assert.equal(r.status, 502); assert.equal(s.db.writes.length, 0); } finally { s.done(); }
  s = await setup([], { writeStatus: 409 });
  try { const r = await s.post({ name: '가나다', phone: '010-1111-2222' }); assert.equal(r.status, 502); assert.equal(r.json.error, 'supabase 409'); assert.equal(s.db.writes.length, 0); } finally { s.done(); }
  s = await setup([], null, { SUPABASE_SERVICE_KEY: '' });
  try { assert.equal((await s.post({ name: '가나다', phone: '010-1111-2222' })).status, 501); } finally { s.done(); }
});
await t('로그에는 결과만 남는다 — 이름·연락처·열쇠가 없다', async () => {
  const s = await setup([]);
  try {
    const r = await s.post({ name: '로그확인', phone: '010-4321-8765' });
    assert.equal(r.logs.length, 1); const line = JSON.stringify(r.logs[0]);
    assert.equal(r.logs[0].route, 'crm-member'); assert.equal(r.logs[0].auth, 'crm'); assert.equal(r.logs[0].e, 'crm-created');
    for (const bad of ['로그확인', '4321', '8765', KEY, 'service-key']) assert.equal(line.indexOf(bad), -1, bad);
    const g = await call(s.worker, s.env, 'GET', '/crm-member', { headers: { 'X-CRM-Key': 'wrong' } });
    assert.equal(g.logs.length, 1, '틀린 열쇠로 온 요청은 GET 이어도 로그에 남는다'); assert.equal(g.logs[0].e, 'crm-auth');
  } finally { s.done(); }
});
await t('이 길이 생겨도 /__ver 와 /db 는 그대로다', async () => {
  const s = await setup([]);
  try {
    const v = await call(s.worker, s.env, 'GET', '/__ver', {});
    assert.equal(v.status, 200); assert.equal(Object.prototype.hasOwnProperty.call(v.json, 'crm'), false);
    assert.equal((await call(s.worker, s.env, 'POST', '/db', { headers: { 'X-CRM-Key': KEY, 'Content-Type': 'application/json' }, body: '{}' })).status, 410);
  } finally { s.done(); }
});

console.log(fails ? '\n' + fails + ' / ' + count + ' 실패' : '\n' + count + ' 통과');
process.exit(fails ? 1 : 0);
