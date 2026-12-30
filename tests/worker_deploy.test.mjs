// 서버 올리기 도구(worker/deploy/server.mjs) 시험 — node tests/worker_deploy.test.mjs
// 가짜 클라우드플레어(_fake_cloudflare.mjs)를 이 컴퓨터 안에 띄워 놓고 한다. 밖으로 나가는 요청은 없다.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createECDH } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fake, ACC } from './_fake_cloudflare.mjs';
import { main, runTests, tryLocal, backupRoot, stamp, facts, history, TESTS } from '../worker/deploy/server.mjs';
import { makeAsk, differ } from '../worker/deploy/ask.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), REL = 'worker/golf-pt-storage-worker.js', CLI = path.join(ROOT, 'worker/deploy/server.mjs');
const NEW = fs.readFileSync(path.join(ROOT, REL), 'utf8');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 });
const commits = git('log', '--format=%h', '--', REL).trim().split('\n');
// 앞 버전: 지금 파일과 내용이 다른 가장 가까운 커밋
const OLD = commits.map((c) => git('show', c + ':' + REL)).find((s) => s !== NEW);
assert.ok(OLD, '서버 파일의 예전 커밋이 있어야 한다');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-test-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const TOKEN = 'MARK-TOKEN-abcdefghijklmnop';
const binds = () => [{ name: 'BUCKET', type: 'r2_bucket', bucket_name: 'MARK-BUCKET' }, { name: 'GROQ_KEY', type: 'secret_text', text: 'MARK-SECRET-1' }, { name: 'API_KEY', type: 'secret_text', text: 'MARK-SECRET-2' }, { name: 'SOME_KEY', type: 'plain_text', text: 'MARK-PLAIN' }];

let n = 0, count = 0;
async function setup(o) {
  o = o || {};
  const F = await fake({ code: o.code || OLD, bindings: o.bindings || binds() }), dir = path.join(TMP, 'b' + (++n)), lines = [], state = {};
  const go = async (argv, more) => {
    lines.length = 0;
    const code = await main(argv, { state, print: (s) => lines.push(s), sleep: () => new Promise((r) => setTimeout(r, 0)), runTests: () => true, home: TMP, preview: (id) => F.base + '/pre-' + id.slice(0, 8),
      env: { CF_ACCOUNT: ACC, CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_API_BASE_URL: F.base + '/client/v4', GOLF_PT_BACKUP: dir }, ...more });
    F.out = lines.join('\n'); leak(F.out, dir); return code;
  };
  const cmd = (c, ...a) => go([c, ...a, '--url', F.base + '/pub']);
  return { F, dir, go, cmd, state };
}
// 화면과 백업 목록에 값·이름·코드가 새지 않는가. 직원 이름은 시험에 적지 않고 서버 파일의 그 줄에서 꺼내 견준다
const PEOPLE = [...new Set(NEW.split('\n').filter((l) => /PT_USERS|PT_ADMIN_USER/.test(l)).join('\n').match(/[가-힣]{3}/g) || [])].slice(0, 40);
function leak(out, dir) {
  let all = out;
  if (fs.existsSync(dir)) for (const d of fs.readdirSync(dir)) all += fs.readFileSync(path.join(dir, d, 'info.json'), 'utf8');
  assert.ok(!/MARK-/.test(all), '표시해 둔 값이 새어 나감: ' + (/.{0,40}MARK-\w*/.exec(all) || [''])[0]);
  assert.ok(!all.includes(ACC), '계정 id 가 나감');
  assert.ok(!/export default|function /.test(all), '코드가 나감');
  assert.ok(!all.includes('!'), '느낌표');
  PEOPLE.filter((w) => NAMES.has(w)).forEach((w) => assert.ok(!all.includes(w), '이름이 나감'));
}
const NAMES = new Set((NEW.match(/['"][가-힣]{3}['"]/g) || []).map((x) => x.slice(1, -1)));
const ONLY = process.env.ONLY;   // 몇 가지만 돌려 볼 때: ONLY='되돌' node tests/…
async function t(name, f) { if (ONLY && !new RegExp(ONLY).test(name)) return; let c; const at = Date.now(); try { await f((o) => setup(o).then((x) => { c = x.F; return x; })); count++; console.log('ok ' + name + (Date.now() - at > 3000 ? ' (' + Math.round((Date.now() - at) / 1000) + '초)' : '')); } catch (e) { process.exitCode = 1; console.log('NOT OK ' + name + '\n' + (e.stack || e) + (c ? '\n--- 나온 글\n' + c.out : '')); } finally { if (c) c.close(); } }
const served = (F) => { const v = F.deployments[0].versions; assert.equal(v.length, 1); assert.equal(v[0].percentage, 100); return F.get(v[0].version_id); };

await t('보통의 길: 올리고, 견주고, 서비스하고, 확인한다. 설정과 키는 그대로다', async (set) => {
  const { F, cmd, dir } = await set();
  assert.equal(await cmd('up'), 0);
  const v = served(F); assert.equal(v.n, 2); assert.deepEqual(v.bindings, binds());
  assert.deepEqual([v.date, v.flags, v.limits, v.placement, v.usage], ['2025-01-01', ['nodejs_compat'], { cpu_ms: 50 }, { mode: 'smart' }, 'standard']);
  assert.match(v.code, /^const BUILD = '[0-9a-f]{7,} \d{4}-\d\d-\d\dT\d\d:\d\dZ';/m); assert.equal(stamp(v.code, 'repo'), NEW);
  assert.ok(F.lastMeta.bindings.every((b) => b.type === 'inherit' && !b.version_id)); assert.match(F.log.find((x) => x.key === 'POST /workers/scripts/versions').query, /bindings_inherit=strict/);
  assert.equal(F.log[0].auth, 'Bearer ' + TOKEN); assert.match(F.out, /미리보기 주소에서 새 버전의 답을 확인함/);
  const b = path.join(dir, fs.readdirSync(dir)[0]); assert.equal(fs.readFileSync(path.join(b, 'server.js'), 'utf8'), OLD);
  assert.equal(fs.statSync(b).mode & 0o777, 0o700); assert.equal(fs.statSync(path.join(b, 'server.js')).mode & 0o777, 0o600);
  // 다시 실행하면 두 번 올리지 않는다
  assert.equal(await cmd('up'), 0); assert.equal(F.uploads, 1); assert.equal(F.deploys, 1); assert.match(F.out, /이미 서비스 중/);
  assert.equal(await cmd('look'), 0); assert.match(F.out, /저장소의 지금 파일/); assert.match(F.out, /API_KEY \[secret_text\], BUCKET \[r2_bucket\]/); assert.match(F.out, /cron\): \* \* \* \* \*/);
});
await t('시험이 실패하면 클라우드플레어에 아무것도 보내지 않는다', async (set) => { const { F, go } = await set(); assert.equal(await go(['up', '--url', F.base + '/pub'], { runTests: () => false }), 1); assert.ok(!F.log.some((x) => /^POST/.test(x.key))); assert.equal(served(F).n, 1); });
const stays = (name, twist, want) => t(name, async (set) => { const { F, cmd } = await set(); twist(F); assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 0); assert.match(F.out, want); assert.match(F.out, /서비스 중인 서버는 바뀌지 않았습니다/); });
await stays('키가 하나 빠지면 서비스하지 않는다', (F) => { F.twist = { bindings: binds().slice(0, 2) }; }, /API_KEY 이\(가\) 빠짐.*SOME_KEY 이\(가\) 빠짐/);
await stays('종류가 바뀐 설정', (F) => { F.twist = { bindings: binds().map((b) => (b.name === 'API_KEY' ? { name: 'API_KEY', type: 'plain_text', text: 'MARK-X' } : b)) }; }, /API_KEY 의 종류가 달라짐/);
await stays('저장소(R2)가 다른 곳을 가리킴', (F) => { F.twist = { bindings: binds().map((b) => (b.name === 'BUCKET' ? { ...b, bucket_name: 'MARK-OTHER' } : b)) }; }, /BUCKET 의 값이 달라짐/);
await stays('호환 날짜가 바뀜', (F) => { F.twist = { date: '2026-12-01' }; }, /호환 날짜가 달라짐/);
await stays('플래그·한도·실행 위치·받는 일이 바뀜', (F) => { F.twist = { flags: [], limits: undefined, placement: undefined, handlers: ['fetch'] }; }, /플래그.*한도.*scheduled.*placement/);
await stays('올라간 코드가 다름', (F) => { F.twist = { code: OLD }; }, /보낸 것과 다름/);
await stays('이어받을 수 없는 설정(10057)', (F) => { F.hook = (k) => { if (k === 'POST /workers/scripts/versions') F.versions[0].bindings = binds().slice(0, 3); }; }, /이어받지 못하는 설정.*: SOME_KEY/);
await stays('코드 오류(10021)는 자리만 알린다', (F) => { F.hook = (k) => (k === 'POST /workers/scripts/versions' ? [400, 10021, 'Uncaught SyntaxError: MARK-SOURCE at worker.js:12:34'] : null); }, /코드에 오류.*12줄 34칸/);
await stays('틀린 키(401)', (F) => { F.hook = () => [401, 10000, 'Authentication error']; }, /이 키를 받지 않습니다/);
await stays('틀린 키(403, 9109)', (F) => { F.hook = () => [403, 9109, 'Invalid access token']; }, /이 키를 받지 않습니다/);
await stays('권한이 없는 키(403, 10000)', (F) => { F.hook = (k) => (/^POST/.test(k) ? [403, 10000, 'Authentication error'] : null); }, /이 일을 할 수 없습니다.*Editor/);
await stays('배포만 거절됨', (F) => { F.hook = (k) => (/^POST.*deployments/.test(k) ? [403, 10000, 'Authentication error'] : null); }, /이 일을 할 수 없습니다/);
await stays('올리는 사이 대시보드에서 버전이 생김', (F) => { F.hook = (k) => { if (k === 'POST /workers/scripts/versions') F.addVersion({ code: OLD, bindings: binds().map((b) => (b.name === 'API_KEY' ? { ...b, text: 'MARK-NEWER' } : b)) }); }; }, /다른 버전이 생김/);
await stays('올리기가 끝내 안 되면 멈춘다(5xx)', (F) => { F.hook = (k) => (k === 'POST /workers/scripts/versions' ? [502, 0, ''] : null); }, /새 버전도 아직 보이지 않습니다/);
await stays('배포가 끝내 안 되면 멈춘다(5xx)', (F) => { F.hook = (k) => (/^POST.*deployments/.test(k) ? [503, 0, ''] : null); }, /배포 요청이 처리되지 않았습니다/);
await stays('미리보기의 답이 틀리면 서비스하지 않는다', (F) => { F.answer = ({ v, path }) => (v.n > 1 && path === '/__ver' ? { status: 500, json: { error: 'x' } } : null); }, /미리보기에서.*__ver/);

await t('다른 배포가 끼어들면 덮어쓰지 않는다', async (set) => {
  const { F, cmd } = await set();
  F.hook = (k) => { if (k === 'POST /workers/scripts/versions') F.deploy([[F.versions[0].id, 100]]); };
  assert.equal(await cmd('up'), 1); assert.equal(F.deploys, 0); assert.match(F.out, /다른 배포가 생겼습니다/);
});
await t('429·5xx·끊김이 섞여도 한 번씩만 배포한다. 올리기는 429 일 때만 다시 보낸다', async (set) => {
  const { F, cmd } = await set(); let i = 0;
  F.hook = (k, c) => (/^POST/.test(k) ? (c === 1 ? [429, 971, 'rate', { 'retry-after': '1' }] : c === 2 && /deployments/.test(k) ? 'cut' : null) : ++i % 4 === 1 ? [503, 0, ''] : i % 7 === 0 ? 'cut' : null);
  assert.equal(await cmd('up'), 0); assert.deepEqual([F.uploads, F.deploys, served(F).n], [1, 1, 2]);
});
await t('올린 뒤 끊김: 다시 올리지 않고 찾아 쓴다(늦게 보여도)', async (set) => { const { F, cmd } = await set(); F.hook = (k, c) => { if (k === 'POST /workers/scripts/versions') { F.lag = 4; return 'cut-after'; } return /GET \/workers\/scripts\/versions\/0+2/.test(k) && c < 4 ? [404, 100146, 'not found yet'] : null; }; assert.equal(await cmd('up'), 0); assert.deepEqual([F.uploads, F.deploys, served(F).n], [1, 1, 2]); });
await t('배포한 뒤 끊김: 다시 배포하지 않는다', async (set) => { const { F, cmd } = await set(); F.hook = (k) => (/^POST.*deployments/.test(k) ? 'cut-after' : null); assert.equal(await cmd('up'), 0); assert.deepEqual([F.uploads, F.deploys, served(F).n], [1, 1, 2]); });
await t('어디서 끊겨도 한 버전이 온전히 서비스하고, 다음 실행이 된다', async (set) => {
  const probe = await setup(); await probe.cmd('up'); const total = probe.F.log.length; probe.F.close();
  for (let at = 1; at <= total; at++) for (const how of ['cut', 'cut-after']) {
    const { F, cmd } = await setup(); let seen = 0, dead = false;
    F.hook = (k) => { seen++; if (dead) return 'cut'; if (seen === at) { dead = true; return how; } return null; };
    const code = await cmd('up'); served(F); assert.equal(code, 1, at + how); assert.match(F.out, /바뀌지 않았습니다|하나가 온전히|되돌리려면: back|서비스 중/);
    F.hook = null; assert.equal(await cmd('up'), 0, at + how + '\n' + F.out); assert.equal(stamp(served(F).code, 'repo'), NEW); assert.deepEqual(served(F).bindings, binds()); F.close();
  }
});
const reverts = (name, ans, want) => t(name, async (set) => { const { F, cmd } = await set(); F.answer = (q) => (q.v.n > 1 && !q.preview ? ans(q) : null); assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 2); assert.match(F.out, want); assert.match(F.out, /되돌림: 앞의 버전/); });
await reverts('/__ver 가 틀리면 되돌린다', ({ path }) => (path === '/__ver' ? { status: 200, json: { rev: 1, build: 'x' } } : null), /__ver 가 이 버전을 말하지 않음/);
await reverts('골프 요청의 답이 달라지면 되돌린다', ({ path, method }) => (path === '/claude' && method === 'GET' ? { status: 500, json: { error: 'x' } } : null), /골프 앱 GET \/claude/);
await reverts('CORS 머리글이 사라지면 되돌린다', ({ path, method }) => (path === '/db' && method === 'OPTIONS' ? { status: 200, json: {} } : null), /골프 앱 OPTIONS \/db/);
await reverts('공개 주소가 답을 멈추면 되돌린다', () => 'cut', /답하지 않음/);
await t('되돌리기가 처음에 실패해도 다시 해서 되돌린다. 키가 바뀌었다는 이유로 막히지 않는다', async (set) => {
  const { F, cmd } = await set(); F.answer = ({ v, preview, path }) => (v.n > 1 && !preview && path === '/__ver' ? { status: 500, json: {} } : null);
  F.hook = (k, c) => { if (/^POST.*deployments/.test(k)) { if (c > 1) F.get(F.live()).bindings = binds().map((b) => ({ ...b, text: b.text && b.text + 'z' })); return c === 2 ? [500, 0, ''] : c === 3 ? 'cut' : null; } return null; };
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /되돌림/);
});
await t('확인하는 사이 다른 사람이 배포했으면, 되돌리면서 그것을 덮지 않는다', async (set) => {
  const { F, cmd } = await set(); F.answer = ({ v, preview, path }) => { if (v.n !== 2 || preview || path !== '/__ver') return null; F.addVersion({ code: NEW, bindings: binds() }); F.deploy([[F.versions[2].id, 100]]); return { status: 500, json: {} }; };
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 3); assert.equal(F.deploys, 1); assert.match(F.out, /덮어쓰지 않고/); assert.match(F.out, /look 으로 확인/);
});
await t('되돌리기가 끝내 안 되면 할 일을 알린다', async (set) => { const { F, cmd } = await set(); F.answer = ({ v, preview, path }) => (v.n > 1 && !preview && path === '/__ver' ? { status: 500, json: {} } : null); F.hook = (k, c) => (/^POST.*deployments/.test(k) && c > 1 ? [500, 0, ''] : null); assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 2); assert.match(F.out, /되돌리지 못했습니다. 이상한 새 버전이 아직 서비스 중입니다. 바로 실행하세요: back 00000001-/); assert.ok(!/앞의 버전 그대로|바뀌지 않았습니다|되돌림:/.test(F.out)); });

// ---------- 남은 버전을 덮기 ----------
// 대시보드에서 키를 저장하는 것을 흉내 낸다: 가장 나중에 올라온 버전을 바탕으로 새 버전을 만들어 바로 서비스한다
const saveKey = (F) => { const top = F.versions.at(-1), v = F.addVersion({ code: top.code, bindings: top.bindings.concat({ name: 'LATER', type: 'secret_text', text: 'MARK-L' }) }); F.deploy([[v.id, 100]]); return v; };
const wrong = ({ v, preview, path }) => (v.code !== OLD && !preview && path === '/__ver' ? { status: 500, json: {} } : null);
await t('멈추거나 되돌린 뒤 대시보드에서 키를 저장해도, 거절한 코드가 서비스되지 않는다', async (set) => {
  for (const [name, twist, argv] of [['미리보기에서 멈춤', (F) => { F.answer = ({ v, path }) => (v.n === 2 && path === '/__ver' ? { status: 500, json: {} } : null); }], ['되돌림', (F) => { F.answer = wrong; }],
    ['견줌에서 멈춤', (F) => { F.hook = (k) => { if (k === 'POST /workers/scripts/versions') F.twist = { bindings: binds().slice(0, 2) }; if (k === 'POST /workers/workers/versions') F.twist = null; return null; }; }], ['코드를 되읽을 수 없는 키', (F) => { F.answer = wrong; F.noExact = true; F.hook = (k) => (k === 'POST /workers/workers/versions' ? [403, 10000, 'no'] : null); }]]) {
    const { F, cmd } = await setup(); twist(F); assert.equal(await cmd('up'), 1, name); assert.equal(served(F).n, 1); assert.ok(!/주의: 서비스에 쓰지 않는/.test(F.out), name + F.out);
    assert.equal(await cmd('look'), 0); assert.match(F.out, /같은 내용이라 괜찮습니다/); if (name === '코드를 되읽을 수 없는 키') assert.match(F.out, /코드: REV \d/);
    saveKey(F); assert.equal(served(F).code, OLD, name); assert.deepEqual(served(F).bindings.slice(0, 4), binds(), name); F.close();
  }
  // back 뒤에도 같다. 그다음 up 도 된다
  const { F, cmd } = await set(); assert.equal(await cmd('up'), 0); assert.equal(await cmd('back'), 0); assert.equal(served(F).n, 1); assert.equal(await cmd('up'), 0); assert.equal(stamp(served(F).code, 'repo'), NEW); assert.equal(await cmd('back'), 0); saveKey(F); assert.equal(served(F).code, OLD);
});
await t('덮어 둔 버전이라는 표시가 있어도 설정이 다르면 믿지 않는다', async (set) => {
  const { F, cmd } = await set(); F.addVersion({ code: OLD, bindings: binds().slice(0, 2), tag: 'golf-pt-auto-same-00000001-abcdefabcdef', message: 'x' });
  assert.equal(await cmd('look'), 0); assert.match(F.out, /그 버전이 서비스될 수 있습니다/); assert.equal(await cmd('up'), 0); assert.equal(served(F).n, 3); assert.deepEqual(served(F).bindings, binds());
});
await t('남은 버전을 덮지 못하면 키를 저장하지 말라고 알린다', async (set) => {
  const { F, cmd } = await set(); F.answer = wrong; F.hook = (k, c) => (/^POST.*\/versions$/.test(k) && (c > 1 || /workers\/workers/.test(k)) ? [403, 10000, 'no'] : null);
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /되돌림[\s\S]*대시보드에서 키를 저장하거나 코드를 고치지 마세요/); assert.equal(await cmd('look'), 0); assert.match(F.out, /그 버전이 서비스될 수 있습니다/);
});

// ---------- 확인이 넓어짐 ----------
await reverts('로그인·올리기·받아쓰기 길(POST·PUT)이 고장 나면 되돌린다', ({ method }) => (['POST', 'PUT', 'DELETE'].includes(method) ? { status: 500, json: { error: 'x' } } : null), /골프 앱 POST \/stt.*PUT.*DELETE.*PT 앱 POST \/pt-auth ping/);
await t('받아쓰기 엔진이 목록에서 빠지면 되돌린다. 늘어난 것은 괜찮다', async (set) => {
  const ver = (F, engines) => { F.answer = ({ v, preview, path }) => { if (path !== '/__ver') return null; const f = facts(Buffer.from(v.code)); return { status: 200, json: { rev: f.rev, build: f.build, stt: { engines: v.n > 1 && (!preview || engines.length > 1) ? engines : ['groq', 'mai'] } } }; }; };
  const { F, cmd } = await set(); ver(F, ['groq']); assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /GET \/__ver \(200 -> 200, 내용이 다름\)/);
  const b = await setup(); ver(b.F, ['groq', 'mai', 'x']); assert.equal(await b.cmd('up'), 0, b.F.out); assert.match(b.F.out, /로그인해서 쓰는 일과 영상 재생은 여기서 확인하지 않았습니다/); b.F.close();
});
await t('확인하는 요청은 로그인을 시도하지 않고, 저장소에 아무것도 쓰지 않는다', async () => {
  const dir = fs.mkdtempSync(path.join(TMP, 'w-')), f = path.join(dir, 'x.mjs'), sent = [];
  await makeAsk({ fetch: async (u, o) => { sent.push([o.method, o.body || '', o.headers]); return new Response('{}'); }, sleep: async () => { } }).measure('https://x.example');
  assert.ok(!sent.some(([, b, h]) => /login|change|reset/.test(b) || Object.keys(h).some((k) => /^x-(api-key|admin-key|staff-token|pt-token)$/i.test(k)))); assert.ok(sent.filter(([m, b]) => m !== 'OPTIONS' && b).length === 2);
  // 저장소의 모든 버전에서, 저장·지우기를 부르면 답이 500 이 되는 가짜 저장소로 잰다
  const keys = ['APP_API_KEY', 'ADMIN_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY'].map((name) => ({ name, type: 'secret_text' }));
  for (const c of commits.slice(0, 30)) { fs.writeFileSync(f, git('show', c + ':' + REL)); const m = tryLocal(f, [{ name: 'BUCKET', type: 'r2_bucket' }, ...keys]); assert.ok(m, c); for (const [k, r] of Object.entries(m)) { assert.ok(r.status < 500 || r.status === 501, c + ' ' + k); if (/^(PUT|DELETE)|^POST \/(stt|claude)/.test(k)) assert.equal(r.status, 401, c + ' ' + k); } }
});

// ---------- 고치는 버전, 일부러 바꾼 답 ----------
await t('고장 난 서버를 고치는 버전은 되돌리지 않는다', async (set) => { const { F, cmd } = await set(); F.answer = ({ v, path, method }) => (v.n === 1 && path === '/pt-ib' && method === 'GET' ? { status: 500, json: { error: 'x' } } : null); assert.equal(await cmd('up'), 0); assert.equal(served(F).n, 2); assert.equal(F.deploys, 1); });
await t('일부러 바꾼 답: 서비스를 바꾸기 전에 이 컴퓨터에서 찾아 멈추고, --accept 로 넘어간다', async (set) => {
  const { F, cmd, go } = await set(), file = path.join(TMP, 'changed.js'); assert.ok(NEW.includes("'use POST'")); fs.writeFileSync(file, NEW.replace("if (request.method !== 'POST') return json({ error: 'use POST' }, 405);", "if (request.method !== 'POST') return json({ error: 'use POST' }, 418);"));
  assert.equal(await cmd('up', '--file', file), 1); assert.equal(F.uploads, 0); assert.match(F.out, /GET \/claude \(405 -> 418\)[\s\S]*--accept/);
  assert.equal(await cmd('up', '--file', file, '--accept', 'GET /claude'), 0); assert.equal(served(F).n, 2);
  assert.equal(await cmd('up', '--accept', 'GET /nope'), 1); assert.match(F.out, /모르는 요청/);
  // 여기서 불러올 수 없으면 올린 뒤에 견준다
  const b = await setup(); assert.equal(await b.go(['up', '--url', b.F.base + '/pub'], { tryLocal: () => null }), 0); assert.match(b.F.out, /미리 견주지는 못했습니다/); b.F.close();
});

// ---------- 배포 목록이 늦거나, 앞의 요청이 늦게 처리될 때 ----------
await t('되돌리기 바로 앞에 배포 목록이 옛것을 보여 줘도 정말로 되돌린다', async (set) => {
  const { F, cmd } = await set(), first = F.deployments.slice(); F.answer = wrong; let asked = false, n = 0; const w0 = F.answer; F.answer = (q) => { const r = w0(q); if (r) asked = true; return r; };
  F.hook = (k) => (k === 'GET /workers/scripts/deployments' && asked && n++ < 1 ? { result: { deployments: first } } : null);
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 2); assert.match(F.out, /되돌림/);
});
await t('배포는 됐는데 목록이 끝내 옛것이면: 공개 주소로 확인하고, 이상하면 되돌린다', async (set) => {
  for (const [bad, code, n] of [[true, 1, 1], [false, 0, 2]]) { const { F, cmd } = await setup(), first = F.deployments.slice(); if (bad) F.answer = wrong; F.hook = (k) => (k === 'GET /workers/scripts/deployments' && F.deploys === 1 ? { result: { deployments: first } } : null); assert.equal(await cmd('up'), code, F.out); assert.equal(served(F).n, n); assert.match(F.out, /배포 목록에는 아직 보이지 않음/); F.close(); }
  await set();
});
await t('배포 요청의 답도 목록도 못 받았지만 공개 주소가 새 판을 말하면, 확인을 이어 가고 이상하면 되돌린다', async (set) => {
  const { F, cmd } = await set(); let dead = 0; F.answer = ({ v, preview, path, method }) => (v.code !== OLD && !preview && path === '/claude' && method === 'GET' ? { status: 500, json: { error: 'x' } } : null);
  F.hook = (k, c) => { if (/^POST.*deployments/.test(k) && c === 1) { dead = 1; return 'cut-after'; } return dead && dead++ < 8 && k === 'GET /workers/scripts/deployments' ? [503, 0, ''] : null; };
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /공개 주소가 새 버전으로 답합니다[\s\S]*되돌림/);
});
await t('배포 요청에 "그런 버전 없음"(100146)이 오면 기다렸다 다시 보낸다. 끝내 안 되면 그 까닭을 말한다', async (set) => {
  const { F, cmd } = await set(); F.hook = (k, c) => (/^POST.*deployments/.test(k) && c === 1 ? [404, 100146, 'nf'] : null); assert.equal(await cmd('up'), 0); assert.equal(F.deploys, 1);
  const b = await setup(); b.F.hook = (k) => (/^POST.*deployments/.test(k) ? [404, 100146, 'nf'] : null); assert.equal(await b.cmd('up'), 1); assert.match(b.F.out, /아직 보이지 않아/); assert.ok(!/계정 id 와 키의 대상/.test(b.F.out)); b.F.close();
});
await t('우리 요청이 늦게 한 번 더 처리되어 배포 id 가 달라도 되돌린다', async (set) => {
  const { F, cmd } = await set(); let once = 0; F.answer = (q) => { const r = wrong(q); if (r && !once++) F.deploy([[F.versions[1].id, 100]]); return r; };
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /되돌림/);
});
await t('되돌린 뒤에 앞의 배포 요청이 늦게 처리되어 새 버전이 다시 올라오면, 한 번 더 되돌린다', async (set) => {
  const { F, cmd } = await set(); let late = 0; F.answer = (q) => { if (F.deploys === 2 && !q.preview && !late++) F.deploy([[F.versions[1].id, 100]]); return q.v === F.get(F.live()) || q.preview ? wrong(q) : { status: 500, json: {} }; };
  assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 3); assert.match(F.out, /다시 보냅니다[\s\S]*되돌림/);
});
await t('올리기의 답이 끊기고 새 버전이 아주 늦게 보여도 두 번 올리지 않는다', async (set) => {
  const { F, cmd } = await set(); F.hook = (k) => { if (k === 'POST /workers/scripts/versions') { F.lag = 40; return 'cut-after'; } return null; };
  assert.equal(await cmd('up'), 1); assert.equal(F.uploads, 1); assert.equal(served(F).n, 1); F.hook = null; F.lag = 0; assert.equal(await cmd('up'), 0); assert.equal(stamp(served(F).code, 'repo'), NEW); assert.deepEqual(served(F).bindings, binds());
});
await t('끊긴 실행 뒤의 up: 서비스 중인 우리 버전이 이상하면 앞 버전으로 되돌린다', async (set) => {
  const { F, cmd } = await set(); let dead = false; F.hook = (k) => { if (dead) return 'cut'; if (/^POST.*deployments/.test(k)) { dead = true; return 'cut-after'; } return null; }; const down = (u, o) => (String(u).includes('/pub/') && dead ? Promise.reject(new TypeError('x')) : fetch(u, o));
  assert.equal(await main(['up', '--url', F.base + '/pub'], { print: () => { }, sleep: async () => { }, runTests: () => true, fetch: down, home: TMP, env: { CF_ACCOUNT: ACC, CLOUDFLARE_API_BASE_URL: F.base + '/client/v4' } }), 1);
  assert.equal(served(F).n, 2); F.hook = null; F.answer = wrong; assert.equal(await cmd('up'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /되돌림: 앞의 버전 00000001/);
  // 대시보드에서 올린 버전이면 스스로 되돌리지 않고 명령을 알린다
  const b = await setup({ code: NEW }); b.F.answer = ({ path }) => (path === '/__ver' ? { status: 500, json: {} } : null); assert.equal(await b.cmd('up'), 1); assert.equal(b.F.deploys, 0); assert.match(b.F.out, /답이 이상합니다. 앞의 버전으로 되돌리려면: back/); b.F.close();
});
await t('back: 코드를 읽을 수 없어도 틀린 기대를 말하지 않는다. 이 도구가 올린 버전이면 적어 둔 판 번호로 확인한다', async (set) => {
  const { F, cmd } = await set({ code: NEW }); F.addVersion({ code: OLD, bindings: binds() }); F.deploy([[F.versions[1].id, 100]]); F.noExact = true;
  assert.equal(await cmd('back'), 2); assert.equal(served(F).n, 1); assert.ok(!/보이지 않는지/.test(F.out), F.out); assert.match(F.out, /요청들의 답은 정상이지만/);
  const b = await setup(); assert.equal(await b.cmd('up'), 0); b.F.addVersion({ code: OLD, bindings: binds() }); b.F.deploy([[b.F.versions[2].id, 100]]); b.F.noExact = true; assert.equal(await b.cmd('back', '00000002'), 0, b.F.out); assert.match(b.F.out, /확인 끝: REV \d{10}/); b.F.close();
});

// ---------- 1분마다 살피는 예약 ----------
await t('cron: 예약만 바꾼다. 다른 예약과 서비스 중인 버전은 그대로다', async (set) => {
  const { F, cmd, go } = await set({ code: NEW }), puts = () => F.log.filter((x) => /^PUT/.test(x.key)).length; F.crons = ['0 3 * * *'];
  assert.equal(await cmd('cron', 'on'), 0, F.out); assert.deepEqual(F.crons.slice().sort(), ['* * * * *', '0 3 * * *']); assert.match(F.out, /예약을 걸었습니다.*다른 예약 1개는 그대로/); assert.deepEqual([F.uploads, F.deploys, puts()], [0, 0, 1]);
  assert.equal(await cmd('cron', 'on'), 0); assert.match(F.out, /이미 걸려 있습니다/); assert.equal(puts(), 1);
  assert.equal(await cmd('cron', 'off'), 0); assert.deepEqual(F.crons, ['0 3 * * *']); assert.match(F.out, /예약을 지웠습니다/); assert.equal(await cmd('cron', 'off'), 0); assert.match(F.out, /걸려 있지 않습니다/); assert.equal(puts(), 2);
  F.log.length = 0; for (const bad of [[], ['ON'], ['on', 'off'], ['on', '--file', 'x.js']]) assert.equal(await cmd('cron', ...bad), 1); assert.equal(await go(['cron']), 1); assert.equal(F.log.length, 0, '클라우드플레어에 가기 전에 멈춘다');
});
await t('cron: 답을 못 받으면 다시 보내고, 읽지 못하거나 거절되거나 그 서버가 예약을 받지 못하면 바꾸지 않는다', async (set) => {
  const { F, cmd } = await set({ code: NEW }); F.crons = []; F.hook = (k, c) => (/^PUT/.test(k) ? (c === 1 ? [503, 0, ''] : c === 2 ? 'cut-after' : null) : null); assert.equal(await cmd('cron', 'on'), 0, F.out); assert.deepEqual(F.crons, ['* * * * *']);
  F.crons = []; F.hook = (k) => (/^PUT/.test(k) ? [403, 10000, 'Authentication error'] : null); assert.equal(await cmd('cron', 'on'), 1); assert.match(F.out, /이 일을 할 수 없습니다.*Editor/s); assert.deepEqual(F.crons, []);
  F.hook = (k) => (k === 'GET /workers/scripts/schedules' ? [403, 10000, 'Authentication error'] : null); assert.equal(await cmd('cron', 'on'), 1); assert.match(F.out, /읽지 못했습니다/); assert.deepEqual(F.crons, []);
  F.hook = (k) => (/^PUT/.test(k) ? { result: {} } : null); assert.equal(await cmd('cron', 'on'), 1); assert.match(F.out, /뜻한 것과 다릅니다/);
  F.hook = null; F.versions[0].handlers = ['fetch']; assert.equal(await cmd('cron', 'on'), 1); assert.match(F.out, /예약을 받는지 확인하지 못했습니다/); assert.deepEqual(F.crons, []);
});

// ---------- 읽는 공개 열쇠만 바꾸기 ----------
const pair = () => createECDH('prime256v1').generateKeys().toString('base64url'), K1 = pair(), K2 = pair(), withPub = (b) => binds().concat({ name: 'PT_LOOK_PUB', ...b });
await t('pub: 공개 열쇠 하나만 바뀐다. 코드(BUILD 까지)와 다른 설정과 키는 서비스 중인 것 그대로다', async (set) => {
  const LIVE = stamp(NEW, 'abc1234 2026-12-29T00:00Z') + '\n// MARK-HAND\n', { F, cmd, dir } = await set({ code: LIVE });   // 저장소의 파일과 다른 서버라도 그 코드를 그대로 둔다
  assert.equal(await cmd('pub', K1), 0, F.out); let v = served(F); assert.equal(v.n, 2); assert.equal(v.code, LIVE); assert.deepEqual(v.bindings, withPub({ type: 'plain_text', text: K1 }));
  assert.deepEqual(F.lastMeta.bindings.map((b) => b.name + ' ' + b.type), ['BUCKET inherit', 'GROQ_KEY inherit', 'API_KEY inherit', 'SOME_KEY inherit', 'PT_LOOK_PUB plain_text']); assert.deepEqual([v.date, v.flags, v.limits, v.placement], ['2025-01-01', ['nodejs_compat'], { cpu_ms: 50 }, { mode: 'smart' }]);
  assert.ok(!F.out.includes(K1), '값은 화면에 내지 않는다'); assert.match(F.out, /하나만 바꿉니다/); assert.equal(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0], 'server.js'), 'utf8'), LIVE);
  assert.equal(await cmd('pub', K1), 0); assert.equal(F.uploads, 1); assert.match(F.out, /이미 이 공개 열쇠를/);
  assert.equal(await cmd('pub', K2), 0); v = served(F); assert.equal(v.n, 3); assert.deepEqual(v.bindings, withPub({ type: 'plain_text', text: K2 }));
  // 코드를 새로 올려도 이어진다
  assert.equal(await cmd('up', '--yes'), 0); v = served(F); assert.equal(v.n, 4); assert.equal(stamp(v.code, 'repo'), NEW); assert.deepEqual(v.bindings, withPub({ type: 'plain_text', text: K2 }));
});
await t('pub: 서비스 중인 버전이 가장 새 버전이 아니어도, 서비스 중인 코드와 설정에 열쇠만 더한다', async (set) => {
  const { F, cmd } = await set({ code: NEW }); F.addVersion({ code: OLD, bindings: binds().map((b) => (b.name === 'API_KEY' ? { ...b, text: 'MARK-WRONG' } : b)) });
  assert.equal(await cmd('pub', K1), 0, F.out); assert.equal(served(F).n, 3); assert.equal(served(F).code, NEW); assert.deepEqual(served(F).bindings, withPub({ type: 'plain_text', text: K1 }));
});
await t('pub: 공개 열쇠가 아닌 글자, 이 설정을 모르는 서버, 이미 서버 파일에 든 열쇠에는 아무것도 올리지 않는다', async (set) => {
  const { F, cmd, go } = await set({ code: NEW }), priv = createECDH('prime256v1'); do priv.generateKeys(); while (priv.getPrivateKey('base64url')[0] === '-');   // 줄표로 시작하면 선택 사항으로 읽혀 다른 말로 멈춘다
  for (const bad of ['abc', priv.getPrivateKey('base64url'), 'A' + K1.slice(1), K1 + 'A', '']) { assert.equal(await cmd('pub', bad), 1); assert.match(F.out, /모양이 아닙니다/); if (bad) assert.ok(!F.out.includes(bad) || bad === 'abc'); }
  assert.equal(await go(['pub']), 1); assert.equal(await cmd('pub', K1, K2), 1); assert.equal(await cmd('pub', K1, '--file', 'x.js'), 1); assert.equal(F.log.length, 0, '클라우드플레어에 가기 전에 멈춘다');
  assert.equal(await cmd('pub', /^const LOOK_PUB = '([\w-]+)';/m.exec(NEW)[1]), 0); assert.match(F.out, /이미 이 공개 열쇠를/); assert.equal(F.uploads, 0);
  const b = await setup({ code: NEW.split('env.PT_LOOK_PUB').join('env.PT_OTHER') }); assert.equal(await b.cmd('pub', K1), 1); assert.match(b.F.out, /모르는 판입니다/); assert.equal(b.F.uploads, 0); b.F.close();
});
await t('pub: 읽기를 막으려고 넣어 둔 값은 --yes 없이 덮지 않는다', async () => {
  for (const b of [{ type: 'plain_text', text: 'MARK-OFF' }, { type: 'secret_text', text: 'MARK-S' }]) {
    const { F, cmd } = await setup({ code: NEW, bindings: withPub(b) }); assert.equal(await cmd('pub', K1), 1); assert.equal(F.uploads, 0); assert.match(F.out, /일부러 막아 둔 것일 수 있어/);
    assert.equal(await cmd('pub', K1, '--yes'), 0, F.out); assert.deepEqual(served(F).bindings, withPub({ type: 'plain_text', text: K1 })); F.close();
  }
});
await t('pub: 다른 설정이 함께 달라지면 서비스하지 않고, 서비스한 뒤 답이 이상하면 되돌린다', async (set) => {
  const { F, cmd } = await set({ code: NEW }); F.twist = { bindings: binds().map((b) => (b.name === 'BUCKET' ? { ...b, bucket_name: 'MARK-OTHER' } : b)) };
  assert.equal(await cmd('pub', K1), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 0); assert.match(F.out, /BUCKET 의 값이 달라짐, 설정 PT_LOOK_PUB 이\(가\) 빠짐/);
  const b = await setup({ code: NEW }); b.F.answer = ({ v, preview, path: p }) => (v.n > 1 && !preview && p === '/claude' ? { status: 500, json: { error: 'x' } } : null);
  assert.equal(await b.cmd('pub', K1), 1); assert.equal(served(b.F).n, 1); assert.deepEqual(served(b.F).bindings, binds()); assert.match(b.F.out, /되돌림: 앞의 버전/); b.F.close();
});

await t('pub: 배포가 되지 않았으면 바뀌었다고 말하지 않는다. 두 버전이 같은 판 번호를 말하므로 공개 주소가 정상으로 답하는 것은 증거가 아니다', async () => {
  for (const how of [[503, 0, ''], 'cut']) {
    const { F, cmd } = await setup({ code: NEW }); F.hook = (k) => (/^POST.*deployments/.test(k) ? how : null);
    assert.equal(await cmd('pub', K1), 1, F.out); assert.equal(served(F).n, 1); assert.equal(F.deploys, 0); assert.ok(!/확인 끝|트래픽 100% 를 줌/.test(F.out), F.out); assert.match(F.out, /배포 요청이 처리되지 않았습니다/); assert.match(F.out, /서비스 중인 서버는 바뀌지 않았습니다/);
    F.hook = null; assert.equal(await cmd('pub', K1), 0, F.out); assert.deepEqual(served(F).bindings, withPub({ type: 'plain_text', text: K1 })); F.close();   // 다시 실행하면 된다
  }
  // 배포는 됐는데 답만 끊겼으면 배포 목록에서 보고 이어 간다
  const c = await setup({ code: NEW }); c.F.hook = (k) => (/^POST.*deployments/.test(k) ? 'cut-after' : null); assert.equal(await c.cmd('pub', K1), 0, c.F.out); assert.equal(c.F.deploys, 1); assert.match(c.F.out, /배포 목록에서 확인함/); c.F.close();
});
await t('pub: 배포 목록이 잠깐 옛것을 보여 주면 기다리고, 끝내 옛것이면 모른다고 말한다', async () => {
  for (const [lag, rc] of [[12, 0], [9999, 1]]) {
    const { F, cmd } = await setup({ code: NEW }), was = F.deployments.slice(); let n = 0; F.hook = (k) => (k === 'GET /workers/scripts/deployments' && F.deploys && n++ < lag ? { result: { deployments: was } } : null);
    assert.equal(await cmd('pub', K1), rc, F.out); assert.equal(served(F).n, 2); assert.equal(F.deploys, 1, '받아들여진 요청은 다시 보내지 않는다'); if (rc) { assert.ok(!/확인 끝/.test(F.out)); assert.match(F.out, /배포 목록에는 앞의 버전이 보입니다[\s\S]*같은 명령을 다시 실행하세요/); } F.close();
  }
});
await t('pub: 서비스한 뒤 답이 이상해서 되돌렸는데 답이 여전히 이상해도, 되돌리기를 되풀이하지 않는다', async (set) => {
  const { F, cmd } = await set({ code: NEW }); F.answer = ({ preview, path: p }) => (F.deploys && !preview && p === '/claude' ? { status: 500, json: { error: 'x' } } : null);   // 새 버전 때문이 아니라 그 무렵 서버가 이상해진 경우
  assert.equal(await cmd('pub', K1), 1); assert.equal(served(F).n, 1); assert.equal(F.deploys, 2, F.out); assert.ok(!/다시 보냅니다/.test(F.out), F.out); assert.match(F.out, /되돌렸지만 답이 아직 앞과 다릅니다/);
});

await t('손으로 고친 서버는 --yes 없이 덮지 않는다', async (set) => { const { F, cmd } = await set({ code: OLD + '\n// MARK-HAND\n' }); assert.equal(await cmd('up'), 1); assert.equal(F.uploads, 0); assert.match(F.out, /어느 파일과도 다릅니다/); assert.equal(await cmd('up', '--yes'), 0); assert.equal(served(F).n, 2); });
await t('줄바꿈만 다르게 붙여 넣은 서버는 저장소의 것으로 본다', async (set) => { const { F, cmd } = await set({ code: OLD.trimEnd().replace(/\n/g, '\r\n') }); assert.equal(await cmd('look'), 0); assert.match(F.out, /줄바꿈만 다름/); assert.equal(await cmd('up'), 0); });
await t('서버의 REV 가 더 높으면 --yes 없이 덮지 않는다', async (set) => { const { F, cmd } = await set({ code: NEW.replace(/^const REV = \d+;/m, 'const REV = 2999010101;') }); assert.equal(await cmd('up'), 1); assert.equal(F.uploads, 0); assert.match(F.out, /REV\(2999010101\)가 올릴 것/); });
await t('두 버전이 나누어 맡고 있으면 올리지 않는다. back 으로 모은다', async (set) => { const { F, cmd } = await set(); F.addVersion({ code: NEW, bindings: binds() }); F.deploy([[F.versions[1].id, 10], [F.versions[0].id, 90]]); assert.equal(await cmd('up'), 1); assert.match(F.out, /나누어/); assert.equal(await cmd('look'), 0); assert.match(F.out, /10%[\s\S]*90%/); assert.equal(await cmd('back'), 1); assert.equal(F.uploads, 0); assert.equal(await cmd('back', '00000001'), 0); assert.equal(served(F).n, 1); });
await t('공개 주소가 막혀 있으면 올리되, 사람이 열 주소를 알리고 2 로 끝낸다', async (set) => {
  const { F, go } = await set(); F.blockedPreview = true;
  const argv = ['--url', 'https://blocked.example.dev'], f = (u, o) => (String(u).startsWith('https://blocked') ? Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: new Error('Proxy response (403) !== 200 when HTTP Tunneling') })) : fetch(u, o));
  assert.equal(await go(['up', ...argv], { fetch: f }), 2); assert.equal(served(F).n, 2); assert.match(F.out, /배포 기록까지만/); assert.match(F.out, /https:\/\/blocked\.example\.dev\/__ver/);
});
await t('대시보드에서 되돌린 뒤: 설정은 서비스 중인 버전에서 콕 집어 잇는다', async (set) => {
  const { F, cmd } = await set(); F.addVersion({ code: OLD, bindings: binds().map((b) => (b.name === 'API_KEY' ? { ...b, text: 'MARK-WRONG' } : b)) });
  assert.equal(await cmd('up'), 0); assert.equal(served(F).n, 3); assert.deepEqual(served(F).bindings, binds()); assert.match(F.out, /콕 집어/);
});
await t('버전별 코드를 읽을 권한이 없으면 content/v2 로 읽는다(여러 부분 답, 글 답)', async (set) => { for (const plain of [false, true]) { const { F, cmd } = await setup(); F.noExact = true; F.plainContent = plain; assert.equal(await cmd('up'), 0, F.out); assert.equal(served(F).n, 2); assert.deepEqual(served(F).placement, { mode: 'smart' }); assert.match(F.out, /되읽을 수 없었음/); F.close(); } await set(); });
await t('back: 키만 바뀐 버전은 건너뛰고 코드가 다른 앞 버전으로 간다. 두 번 해도 나쁜 버전으로 돌아가지 않는다', async (set) => {
  const { F, cmd } = await set(); assert.equal(await cmd('up'), 0);
  F.addVersion({ code: served(F).code, bindings: binds().concat({ name: 'NEW_KEY', type: 'secret_text', text: 'MARK-N' }) }); F.deploy([[F.versions[2].id, 100]]);
  assert.equal(await cmd('back'), 0); assert.equal(served(F).n, 1); assert.match(F.out, /없는 설정이 있습니다: NEW_KEY/);
  assert.equal(await cmd('back'), 1); assert.equal(served(F).n, 1); assert.match(F.out, /찾지 못했습니다/);
});
await t('back: 그 사이 키가 바뀌었으면 이름을 알리고 --yes 를 받는다', async (set) => {
  const { F, cmd } = await set(); F.addVersion({ code: NEW, bindings: binds().map((b) => (b.name === 'API_KEY' ? { ...b, text: 'MARK-ROT' } : b)) }); F.deploy([[F.versions[1].id, 100]]);
  assert.equal(await cmd('back'), 1); assert.equal(served(F).n, 2); assert.match(F.out, /키가 바뀌었습니다: API_KEY/); assert.equal(await cmd('back', '--yes'), 0); assert.equal(served(F).n, 1);
  assert.equal(await cmd('back', 'ffffffff'), 1);
});
await t('계정 id: 스스로 찾거나, 못 찾으면 어디에 있는지 알린다. 잘못된 쓰임은 거절한다', async (set) => {
  const { F, go } = await set(), env = { CLOUDFLARE_API_BASE_URL: F.base + '/client/v4' }, u = ['--url', F.base + '/pub'];
  assert.equal(await go(['look', ...u], { env }), 0); assert.ok(!/^Bearer $/.test(F.log[0].auth));
  F.hook = (k) => (k === 'GET /accounts' ? [403, 10000, 'no'] : null); assert.equal(await go(['look', ...u], { env }), 1); assert.match(F.out, /주소창/);
  assert.equal(await go(['look', ...u, '--account', 'zz'], { env }), 1);
  for (const a of [[], ['delete'], ['up', '--file'], ['look', 'x'], ['up', '--force']]) assert.equal(await go(a), 1);
  assert.equal(await go(['look'], { env: { CLOUDFLARE_API_BASE_URL: 'https://evil.example' } }), 1); assert.match(F.out, /시험용/);
});
await t('백업은 저장소 안에 두지 않는다', async (set) => { const { F, cmd } = await set(); assert.equal(await cmd('up', '--backup', path.join(ROOT, 'worker/x/y')), 1); assert.match(F.out, /저장소 안/); assert.equal(F.uploads, 0); assert.ok(!backupRoot('', TMP).startsWith(ROOT)); });

await t('저장소에 있는 예전 서버 모두에서 올라올 때, 답 견주기가 잘못 막지 않는다. 고장은 잡는다', async (set) => {
  const { F } = await set(), ask = makeAsk({ fetch, sleep: async () => { } });
  const at = async (code) => { F.addVersion({ code, bindings: binds() }); F.deploy([[F.versions.at(-1).id, 100]]); return ask.measure(F.base + '/pub'); };
  const now = await at(NEW);
  // 9월의 서버는 /db 를 늘 열어 두었고 지금은 스위치가 있어야 연다(410). 그 서버에서 올라오면 정말로 달라지는 것이므로 걸려야 한다
  for (const c of commits.slice(0, 22)) { const was = await at(git('show', c + ':' + REL)); assert.deepEqual(differ(was, now), was['GET /db'].status !== now['GET /db'].status ? ['골프 앱 GET /db (' + was['GET /db'].status + ' -> 410)'] : [], c); }
  for (const [a, b] of [["if (p === '/db')", "if (p === '/dbx')"], ["'use POST'", "'POST only'"], ["X-STT-Prompt", "X-STT-Promp"]]) { assert.ok(NEW.includes(a)); assert.ok(differ(now, await at(NEW.split(a).join(b))).length, a); }
});
await t('서버 시험을 정말로 돌린다: 온전한 파일은 통과, 고장 난 파일은 멈춤. 열쇠는 건네지 않는다', async () => {
  const one = [{ f: 'tests/pt/golf_v3.test.mjs' }], good = path.join(TMP, 'good.js'), bad = path.join(TMP, 'bad.js'), said = []; fs.writeFileSync(good, NEW); fs.writeFileSync(bad, NEW.split('whisper-large-v3').join('nope'));
  assert.equal(runTests(ROOT, good, one, (s) => said.push(s), process.env), true); assert.equal(runTests(ROOT, bad, one, (s) => said.push(s), process.env), false); assert.match(said[0], /golf_v3/);
  const spy = path.join(TMP, 'spy.mjs'); fs.writeFileSync(spy, 'process.exit(process.env.CLOUDFLARE_API_TOKEN || process.env.CF_ACCOUNT ? 1 : 0)');
  assert.equal(runTests(TMP, good, [{ f: 'spy.mjs' }], () => { }, { ...process.env, CLOUDFLARE_API_TOKEN: TOKEN, CF_ACCOUNT: ACC }), true);
});
await t('서버 파일을 보는 시험이 올리기 전 목록에서 빠지지 않았다', async () => {
  const found = ['tests', 'tests/pt'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.test\.m?js$/.test(f)).map((f) => d + '/' + f)).filter((f) => f !== 'tests/worker_deploy.test.mjs' && /_worker_harness|golf-pt-storage-worker\.js/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert.deepEqual(found.filter((f) => !TESTS.some((x) => x.f === f)), []);
  assert.ok(facts(Buffer.from(NEW)).stampable); assert.ok(history(ROOT).seen.length > 1);
});

const cli = (args, env, on) => new Promise((done) => { const c = spawn(process.execPath, [CLI, ...args], { env: { ...process.env, CLOUDFLARE_API_TOKEN: TOKEN, CF_ACCOUNT: ACC, HTTPS_PROXY: '', https_proxy: '', ...env } }); let out = ''; if (on) on(c); c.stdout.on('data', (x) => { out += x; }); c.stderr.on('data', (x) => { out += x; }); c.on('exit', (code) => done({ code, out })); });
await t('명령으로 실행: look, 그리고 중계 서버가 막은 곳은 한 번만 두드린다', async (set) => {
  const { F } = await set();
  const a = await cli(['look', '--url', F.base + '/pub'], { CLOUDFLARE_API_BASE_URL: F.base + '/client/v4' }); assert.equal(a.code, 0, a.out); leak(a.out, '/none');
  const asked = []; const px = http.createServer(); px.on('connect', (q, s) => { asked.push(q.url); s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }); await new Promise((r) => px.listen(0, '127.0.0.1', r));
  const b = await cli(['look'], { HTTPS_PROXY: 'http://127.0.0.1:' + px.address().port, https_proxy: 'http://127.0.0.1:' + px.address().port, NODE_USE_ENV_PROXY: '', CLOUDFLARE_API_BASE_URL: '' }); px.closeAllConnections(); px.close();
  assert.equal(b.code, 1, b.out); assert.match(b.out, /갈 수 없습니다/); assert.deepEqual(asked, ['api.cloudflare.com:443']); leak(b.out, '/none');
});
await t('NODE_DEBUG 가 켜져 있으면 멈춘다(키와 계정 id 가 찍힌다)', async () => { for (const px of ['', 'http://127.0.0.1:9']) { const a = await cli(['look'], { NODE_DEBUG: '*', HTTPS_PROXY: px, NODE_USE_ENV_PROXY: '' }); const own = a.out.split('\n').filter((l) => !/^[A-Z_0-9]+ \d+:/.test(l)).join('\n'); assert.equal(a.code, 1); assert.match(own, /NODE_DEBUG/); assert.ok(!/MARK-/.test(a.out)); assert.ok(!a.out.includes(ACC)); } });
await t('명령이 SIGKILL 로 죽으면, 아직 배포하지 않은 일은 거기서 그만둔다', async (set) => {
  const { F } = await set(); F.addVersion({ code: NEW, bindings: binds() }); F.deploy([[F.versions[1].id, 100]]); let child, seen = 0;
  // 두 번째 요청에서 죽인다. 둘째 프로세스는 배포 요청까지 아직 여러 걸음이 남아 있다
  F.hook = async () => { if (++seen === 2) { child.kill('SIGKILL'); await new Promise((r) => setTimeout(r, 700)); } return null; };
  await cli(['back', '00000001', '--url', F.base + '/pub'], { HTTPS_PROXY: 'http://127.0.0.1:9', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1', NODE_USE_ENV_PROXY: '', CLOUDFLARE_API_BASE_URL: F.base + '/client/v4' }, (c) => { child = c; });
  await new Promise((r) => setTimeout(r, 2500)); assert.ok(seen >= 2); assert.equal(F.deploys, 0); assert.equal(served(F).n, 2);
});
process.exitCode = process.exitCode || 0;
console.log(process.exitCode ? '\n실패가 있음 (통과 ' + count + ')' : '\nall ' + count + ' passed');
process.exit();   // 실패한 시험이 닫지 못한 서버가 있어도 여기서 끝난다
