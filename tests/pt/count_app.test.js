/* 횟수 승인(pt/js/count.js 와 store.js 의 M.askCount·applyCount) 검사. 서버는 저장소의 진짜 워커 코드이고, 저장소·시계·연결만 흉내 낸다. 기다리지 않는다.
   node tests/pt/count_app.test.js      실패하면 종료 코드 1. 회원 이름은 모두 지어낸 것이고, 계정 이름은 화면에 적지 않는다 */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/'), g = globalThis, say = console.log.bind(console);
console.log = () => { };   // 워커가 남기는 기록에는 계정 이름이 들어 있다. 이 시험의 말은 say 로만 한다
g.APP_CONFIG = { R2_WORKER_URL: 'https://store.test/' };
Object.defineProperty(g, 'navigator', { value: undefined, configurable: true, writable: true });   // 새 node 에는 navigator 가 있다
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store'].forEach((f) => require(P + f + '.js'));
const NG = g.NG, L = NG.L, M = NG.M, S = NG.S, DB = NG.DB, DAY = 86400000;
const plain = (o) => JSON.parse(JSON.stringify(o)), eq = (a, b, w) => assert.deepStrictEqual(plain(a === undefined ? null : a), plain(b === undefined ? null : b), w);

// ---------- 흉내: 시계, 저장소, 연결 ----------
const realNow = Date.now, realSet = g.setTimeout, realClear = g.clearTimeout;
let clock = 1798400000000, timers = [], tid = 0, fakeTime = false;
Date.now = () => (fakeTime ? clock : realNow());
g.setTimeout = (f, ms, ...a) => { if (!fakeTime) return realSet(f, ms, ...a); timers.push({ id: ++tid, at: clock + (ms || 0), f }); return tid; };
g.clearTimeout = (id) => { if (typeof id !== 'number') return realClear(id); timers = timers.filter((x) => x.id !== id); };
let busy = 0;   // 서버에 가 있는 요청
const turn = async (n) => { for (let i = 0; i < (n || 12) || (!n && busy); i++) await new Promise((r) => setImmediate(r)); };
// 시계를 ms 만큼 돌린다. 그 사이에 때가 된 일을 차례대로 한다
async function pass(ms) {
  const end = clock + ms; await turn();
  for (;;) { const x = timers.filter((y) => y.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!x) break; timers = timers.filter((y) => y !== x); clock = Math.max(clock, x.at); x.f(); await turn(); }
  clock = end; await turn();
}
let mem, kv, kvBad = false;
DB.put = (s, r) => { (mem[s] = mem[s] || {})[r.id] = plain(r); return Promise.resolve(); };
DB.del = (s, id) => { if (mem[s]) delete mem[s][id]; return Promise.resolve(); };
DB.kvGet = (k) => (kvBad ? Promise.reject(new Error('읽지 못함')) : Promise.resolve(kv[k] === undefined ? undefined : plain(kv[k])));
DB.kvSet = (k, v) => { kv[k] = plain(v === undefined ? null : v); return Promise.resolve(); };
M.liveLogOk = () => false;

let H, SRC, ACC, W, env, toks, me, net, sent, caps, ver, note;
g.fetch = async (url, init) => { busy++; try { return await answer(url, init); } finally { busy--; } };
async function answer(url, init) {
  const p = String(url).replace('https://store.test', ''), r = { m: init.method, p, b: init.body ? JSON.parse(init.body) : null, t: init.headers['X-PT-Token'] }; sent.push(r);
  const f = net && net(r); if (f === 'down') throw new TypeError('Failed to fetch');
  if (typeof f === 'number') return { status: f, ok: false, json: async () => ({ error: 'x' }) };
  const a = await H.call(W, env, init.method, p, { headers: init.headers, body: init.body });
  if (f === 'lost') throw new TypeError('Failed to fetch');   // 서버는 받았는데 답이 오지 않았다
  return { status: a.status, ok: a.status >= 200 && a.status < 300, json: async () => JSON.parse(a.text) };
}
NG.Auth = { user: () => '박트레이너', token: () => (me ? toks[me] : ''), isAdmin: () => me === 'boss' };
NG.AI = { countV: () => ver, capsLoad: async (force) => { caps.push(!!force); if (net && net({ m: 'GET', p: '/__ver' })) return; ver = 1; } };
const asks = () => sent.filter((r) => r.b).map((r) => r.b.op + (r.b.id ? '' : r.b.items ? r.b.items.length : ''));
const open = () => env.BUCKET.json('__meta/ptcount/open.json'), log = () => env.BUCKET.keys('__meta/ptcount/log/').reduce((l, k) => l.concat(env.BUCKET.json(k).log), []);
const start = () => { delete require.cache[require.resolve(P + 'count.js')]; require(P + 'count.js'); NG.Cnt.onChange = (w) => note.push([w.ok.map((m) => m.name), w.no.map((m) => m.name), w.fresh, w.lock]); };   // 앱을 새로 연다
const row = (id, mid, type, qty, at, o) => Object.assign({ id, memberId: mid, type, qty, note: '', at }, o);
async function setup(who, o) {
  fakeTime = true; timers = []; clock += 100 * DAY; mem = {}; kv = {}; kvBad = false; net = null; sent = []; caps = []; ver = 1; note = []; me = who || 'kim';
  env = { APP_API_KEY: 'test', BUCKET: H.fakeBucket() }; toks = {};
  for (const [k, u] of [['boss', ACC.admin], ['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) toks[k] = await H.mintPtToken(W, env, u);
  const at = clock - 60 * DAY; S.ready = true;
  S.members = [{ id: 'm_1', name: '김회원', createdAt: at }, { id: 'm_2', name: '이회원', createdAt: at }, { id: 'm_s', name: '샘플', sample: 1, createdAt: at }];
  S.sessions = []; S.ledger = [row('l_1', 'm_1', 'add', 30, at), row('l_2', 'm_1', 'prior', -14, at), row('l_3', 'm_2', 'add', 10, at), row('l_4', 'm_s', 'add', 10, at)]; S.inbody = [];
  g.navigator = undefined; delete g.document;
  if (!o || !o.raw) start();
}
const m1 = () => M.member('m_1'), pack = (id) => { const p = M.pack(id || 'm_1'); return [p.total, p.used, p.remain]; };
const as = async (who, body) => (await H.call(W, env, 'POST', '/pt-count', { headers: { 'X-PT-Token': toks[who], 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json;   // 다른 폰이 한 일
const lesson = (id, mid, at, tx) => { const s = { id, memberId: mid, startAt: at, endAt: at + 3000000, status: 'draft', entries: [], tx: tx || [], updatedAt: at }; S.sessions.push(s); return s; };

let n = 0, fails = 0;
async function t(name, fn) {
  n++;
  try { await fn(); say('ok ' + n + ' ' + name); } catch (e) { fails++; say('NOT OK ' + n + ' ' + name + '\n   ' + [ACC.admin].concat(ACC.staff).reduce((a, x, i) => a.split(x).join('계정' + i), String((e && e.stack) || e)).split('\n').slice(0, 14).join('\n   ')); }
  finally { fakeTime = false; }
}

(async () => {
  H = await import('./_worker_harness.mjs'); SRC = H.newSource(); ACC = H.ptAccounts(SRC); W = await H.loadNew();

  await t('요청: 횟수는 그대로이고, 대표가 승인하면 요청한 때의 맞는 수로 바뀐다. 그 뒤에 한 수업과 등록은 거기에 더해진다', async () => {
    await setup(); eq(await NG.Cnt.ask(m1(), 40, 21, '종이 일지와 맞춤'), 'wait'); eq([pack(), m1().cr.st, open().req.length, open().req[0].st], [[30, 14, 16], 'wait', 1, 'wait']); eq([mem.members.m_1.cr.why, mem.members.m_1.cr.row.to], ['종이 일지와 맞춤', { t: 40, u: 21, r: 19 }], '회원에 적어 둔다');
    clock += DAY; M.confirm(lesson('s_1', 'm_1', clock - 4000000), 'trainer'); M.addLedger('m_1', 'add', 10, '재등록'); eq(pack(), [40, 15, 25]);
    clock += DAY; await as('boss', { op: 'decide', ids: [m1().cr.id], yes: true }); eq(await NG.Cnt.sync(), true); eq([pack(), m1().cr, note.map((x) => x[0])], [[50, 22, 28], null, [[], ['김회원']]], '처음 것은 잠금을 처음 들은 것이다');
    await pass(1000); eq([asks(), !!open().req[0].done, log().map((x) => [x.k, x.was, x.to, x.why])], [['ask', 'done'], true, [['fix', { t: 30, u: 14 }, { t: 40, u: 21 }, '종이 일지와 맞춤']]]);
    const f = S.ledger.filter((l) => l.type === 'fix'); eq([f.length, f[0].ok > 0, f[0].by, mem.ledger[f[0].id].note], [1, true, '박트레이너', '종이 일지와 맞춤']); await NG.Cnt.sync(); eq(pack(), [50, 22, 28], '다시 들어도 한 번만');
  });
  await t('기다리는 사이에 취소하거나 지운 수업은 승인된 수에서 뺀다. 다시 확인했으면 그대로다', async () => {
    await setup(); const a = lesson('s_1', 'm_1', clock - 5 * DAY), b = lesson('s_2', 'm_1', clock - 4 * DAY), c = lesson('s_3', 'm_1', clock - 3 * DAY); [a, b, c].forEach((s) => M.confirm(s, 'trainer')); clock += 1000; eq(pack(), [30, 17, 13]);
    await NG.Cnt.ask(m1(), 40, 21, '맞춤'); clock += DAY; M.unconfirm(a); M.unconfirm(b); clock += 1000; M.confirm(b, 'trainer'); await M.deleteSession('s_3'); eq(m1().cr.un.map((l) => l.sessionId), ['s_1', 's_2', 's_3']);
    await as('boss', { op: 'decide', ids: [m1().cr.id], yes: true }); await NG.Cnt.sync(); eq(pack(), [40, 19, 21]);
  });
  await t('잠금이 풀려 있으면 서버가 바로 승인으로 답해 그 자리에서 바뀐다. 대표가 승인한 것으로 적지 않는다', async () => {
    await setup(); await as('boss', { op: 'lock', on: false }); eq(NG.Cnt.locked(), true, '아직 듣지 못했다'); eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'ok'); eq([pack(), NG.Cnt.locked(), kv.cnt.on, S.ledger.filter((l) => l.type === 'fix')[0].ok, m1().cr], [[40, 21, 19], false, false, null, null]);
    await pass(1000); eq(log().map((x) => [x.k, x.auto, !!x.by]), [['fix', 1, false]]); start(); await NG.Cnt.load(); eq(NG.Cnt.locked(), false, '앱을 새로 열어도 안다');
  });
  await t('거절: 이유를 적어 둔다. 치우면 서버에 알리지 않는다', async () => {
    await setup(); await NG.Cnt.ask(m1(), 40, 21, '맞춤'); await as('boss', { op: 'decide', ids: [m1().cr.id], yes: false, why: '종이와 다름' }); await NG.Cnt.sync(); eq([pack(), m1().cr.st, m1().cr.re, note.map((x) => x[1])], [[30, 14, 16], 'no', '종이와 다름', [[], ['김회원']]]);
    sent = []; NG.Cnt.cancel(m1()); await pass(5000); eq([m1().cr, asks()], [null, []]);
  });
  await t('거두기: 보내기 전이면 보내지 않고, 보낸 뒤면 서버에서도 거둔다. 보내는 중에 거두어도 남지 않는다', async () => {
    await setup(); net = () => 'down'; eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'off'); eq([NG.Cnt.queued(m1().cr.id), NG.Cnt.waiting()], [true, 1]); NG.Cnt.cancel(m1()); await turn(); eq([NG.Cnt.waiting(), kv.cntQ], [0, []]); net = null; await pass(400000); eq(open(), null);
    await NG.Cnt.ask(m1(), 40, 21, '맞춤'); NG.Cnt.cancel(m1()); await pass(1000); eq(open().req.map((x) => x.st), ['cx']);
    const p = NG.Cnt.ask(m1(), 41, 21, '맞춤'); while (!sent.some((r) => r.b && r.b.op === 'ask' && r.b.to.t === 41)) await turn(1); NG.Cnt.cancel(m1()); await p; await pass(1000); eq([open().req.map((x) => x.st), m1().cr, pack()], [['cx', 'cx'], null, [30, 14, 16]]);
  });
  await t('새로 요청하면 앞의 요청은 거두고 하나만 남는다', async () => {
    await setup(); await NG.Cnt.ask(m1(), 40, 21, '맞춤'); const a = m1().cr.id; eq(await NG.Cnt.ask(m1(), 40, 22, '다시'), 'wait'); eq(open().req.map((x) => [x.st, x.to && x.to.u]), [['cx', null], ['wait', 22]]); assert.notStrictEqual(m1().cr.id, a);
  });
  await t('연결이 안 되면 두었다가 30초, 2분, 5분 간격으로 다시 보낸다. 앱을 닫았다 열어도 차례대로 남아 있다', async () => {
    await setup(); net = () => 'down'; eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'off'); const t0 = clock, seen = []; net = () => { seen.push(Math.round((clock - t0) / 1000)); return 'down'; };
    await pass(1000 * 1000); eq(seen, [30, 150, 450, 750]); NG.Cnt.log('add', m1(), { q: 10, to: { t: 40, u: 14 } }); await turn(); eq(kv.cntQ.map((x) => x.op), ['ask', 'log']);
    start(); net = null; sent = []; eq(await NG.Cnt.sync(), true); eq([asks(), open().req[0].st, log().map((x) => x.k), kv.cntQ], [['ask', 'log1'], 'wait', ['add'], []]);
  });
  await t('서버는 받았는데 답이 오지 않았으면 다시 보내도 하나다. 승인된 뒤에 온 답도 한 번만 넣는다', async () => {
    await setup(); let once = 1; net = (r) => (r.b && r.b.op === 'ask' && once-- > 0 ? 'lost' : ''); eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'off'); await as('boss', { op: 'decide', ids: [m1().cr.id], yes: true }); await pass(31000); eq([open().req.length, pack(), m1().cr], [1, [40, 21, 19], null]);
    await pass(5000); eq([!!open().req[0].done, log().length], [true, 1]);
  });
  await t('고쳤다는 말이 가지 못하면 다시 보낸다. 기록은 한 번만 남는다', async () => {
    await setup(); await NG.Cnt.ask(m1(), 40, 21, '맞춤'); await as('boss', { op: 'decide', ids: [m1().cr.id], yes: true }); let k = 2; net = (r) => (r.b && r.b.op === 'done' && k-- > 0 ? (k ? 503 : 'lost') : ''); await NG.Cnt.sync(); eq(pack(), [40, 21, 19]); await pass(200000); eq([!!open().req[0].done, log().length, NG.Cnt.waiting()], [true, 1, 0]);
  });
  await t('로그인이 풀렸으면 지우지 않고 두었다가, 다시 로그인하면 보낸다', async () => {
    await setup(); const tk = toks.kim; toks.kim = 'ptk1.x.y'; eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'off'); await pass(20000); eq(asks().length, 1, '되풀이해 묻지 않는다'); me = ''; await NG.Cnt.sync(); eq(asks().length, 1, '로그인하지 않았으면 보내지 않는다'); me = 'kim'; toks.kim = tk; await NG.Cnt.sync(); eq([open().req.length, NG.Cnt.waiting()], [1, 0]);
  });
  await t('서버가 받지 않는 요청은 버리고 회원에 적는다. 뒤의 것은 그대로 간다', async () => {
    await setup(); net = (r) => (r.b && r.b.op === 'ask' ? 400 : ''); const p = NG.Cnt.ask(m1(), 40, 21, '맞춤'); NG.Cnt.log('add', m1(), { q: 1 }); eq(await p, 'bad'); await pass(3000); eq([m1().cr.st, NG.Cnt.waiting(), log().length], ['bad', 0, 1]);
    net = null; eq(await NG.Cnt.ask(m1(), 40, 21, '맞춤'), 'wait', '다시 요청할 수 있다'); net = (r) => (r.b && r.b.op === 'ask' ? 429 : ''); NG.Cnt.cancel(m1()); eq(await NG.Cnt.ask(m1(), 40, 22, '맞춤'), 'off', '요청이 너무 많으면 나중에 다시');
  });
  await t('승인 길이 없는 서버: 요청을 보내지 않고 바로 고친다. 되돌려진 서버도 알아본다', async () => {
    await setup('kim', { raw: 1 }); ver = 0; start(); eq([NG.Cnt.ready(), NG.Cnt.asks(m1()), NG.Cnt.locked()], [false, false, false]); NG.Cnt.log('add', m1(), { q: 1 }); eq([NG.Cnt.waiting(), sent.length], [0, 0]); net = () => 'down'; eq(await NG.Cnt.sync(), false);
    net = null; eq([await NG.Cnt.sync(), NG.Cnt.asks(m1())], [true, true], '새 서버를 알아본다');
    net = (r) => (/pt-count/.test(r.p) ? 404 : ''); caps = []; ver = 0; await NG.Cnt.ask(m1(), 40, 21, '맞춤'); eq([caps, kv.cnt], [[true], null]);
  });
  await t('샘플 회원과 대표 계정은 요청 없이 고친다. 샘플의 횟수는 보내지 않는다', async () => {
    await setup(); eq([NG.Cnt.asks(M.member('m_s')), NG.Cnt.asks(m1())], [false, true]); NG.Cnt.log('add', M.member('m_s'), { q: 1 }); NG.Cnt.log('add', null, { q: 1 }); eq(NG.Cnt.waiting(), 0); await setup('boss'); eq(NG.Cnt.asks(m1()), false);
  });
  await t('기록: 모아서 보내고, 한 번에 스무 줄과 8KB 를 넘지 않는다', async () => {
    await setup(); for (let i = 0; i < 45; i++) NG.Cnt.log('add', m1(), { q: i + 1, to: { t: 30 + i, u: 14 } }); await pass(3000); eq(asks(), ['log20', 'log20', 'log5']); eq([log().length, log()[44].q, log()[0].n], [45, 45, '김회원']);
    m1().name = '가'.repeat(80); sent = []; for (let i = 0; i < 40; i++) NG.Cnt.log('undo', m1(), { q: 1, why: '나'.repeat(300), was: { t: 9999, u: 9999 }, to: { t: 9999, u: 9999 } }); await pass(3000); const big = sent.map((r) => Buffer.byteLength(JSON.stringify(r.b))); assert.ok(Math.max(...big) < 8192, '가장 큰 본문 ' + Math.max(...big)); eq(log().length, 85);
  });
  await t('백업을 가져오거나 합치면: 횟수가 달라진 회원과 없어진 회원만 적는다', async () => {
    await setup(); const seen = NG.Cnt.watch(); S.ledger = S.ledger.filter((l) => l.memberId !== 'm_2'); S.members = S.members.filter((m) => m.id !== 'm_2'); S.ledger.push(row('l_9', 'm_1', 'add', 5, clock)); seen(); await pass(3000); eq(log().map((x) => [x.k, x.n, x.was, x.to]), [['imp', '김회원', { t: 30, u: 14 }, { t: 35, u: 14 }], ['del', '이회원', { t: 10, u: 0 }, null]]);
    sent = []; NG.Cnt.watch()(); await pass(3000); eq(sent.length, 0, '달라진 것이 없다');
  });
  await t('언제 묻는가: 앱으로 돌아오면 20초, 기다리는 것이 있으면 3분, 없으면 30분. 수업 중이거나 화면이 꺼졌거나 인터넷이 없으면 묻지 않는다', async () => {
    await setup(); const gets = async (ms, back) => { sent = []; await pass(ms); NG.Cnt.look(back); await turn(); return sent.filter((r) => r.m === 'GET').length; };
    await NG.Cnt.sync(); eq([await gets(19000, true), await gets(2000, true), await gets(200000), await gets(1500000), await gets(200000)], [0, 1, 0, 0, 1]);
    await NG.Cnt.ask(m1(), 40, 21, '맞춤'); eq([await gets(170000), await gets(20000)], [0, 1]); eq(sent.filter((r) => r.m === 'GET')[0].p, '/pt-count?ids=' + m1().cr.id);
    const live = lesson('s_l', 'm_1', clock); live.status = 'live'; eq(await gets(3600000, true), 0); S.sessions = []; g.document = { visibilityState: 'hidden' }; eq(await gets(3600000), 0); delete g.document; g.navigator = { onLine: false }; eq(await gets(3600000), 0); g.navigator = undefined; eq(await gets(1000), 1);
    me = 'boss'; eq([await gets(170000), await gets(20000)], [0, 1], '대표 계정은 3분');
  });
  await t('서버가 모르는 요청이면 한 번 더 보낸다. 다른 폰에서 거둔 요청이면 지운다', async () => {
    await setup(); await NG.Cnt.ask(m1(), 40, 21, '맞춤'); await env.BUCKET.delete('__meta/ptcount/open.json'); await NG.Cnt.sync(); await pass(1000); eq([open().req.length, open().req[0].to], [1, { t: 40, u: 21 }]);
    await as('kim', { op: 'cancel', id: m1().cr.id }); await NG.Cnt.sync(); eq([m1().cr, pack(), note.length], [null, [30, 14, 16], 2]);
  });
  await t('대표: 요청을 모두 받고, 새로 들어온 것만 센다. 답을 보내지 못하면 그대로다', async () => {
    await setup('boss'); eq(NG.Cnt.heard(), false); await as('kim', { op: 'ask', id: 'c1', mkey: 'm_9', name: '박회원', was: { t: 10, u: 2 }, to: { t: 10, u: 3 }, why: '맞춤', at: clock }); await NG.Cnt.sync(); eq([NG.Cnt.all().map((x) => [x.n, x.st]), note.map((x) => x[2])], [[['박회원', 'wait']], [0]], '처음 들은 것은 새로 온 것으로 세지 않는다');
    await as('lee', { op: 'ask', id: 'c2', mkey: 'm_8', name: '최회원', was: { t: 10, u: 2 }, to: { t: 10, u: 3 }, why: '맞춤', at: clock }); clock += 1000; await NG.Cnt.sync(); eq(note.map((x) => x[2]), [0, 1]); await NG.Cnt.sync(); eq(note.length, 2, '달라진 것이 없으면 알리지 않는다');
    net = () => 'down'; eq([await NG.Cnt.decide(['c1'], true), NG.Cnt.all()[0].st, await NG.Cnt.lock(false), NG.Cnt.locked(), await NG.Cnt.month(NG.Cnt.ym()), await NG.Cnt.wipe('m_9')], [false, 'wait', false, true, null, false]);
    net = null; eq([await NG.Cnt.decide(['c1', 'c2'], true), NG.Cnt.all().map((x) => x.st), await NG.Cnt.lock(false), NG.Cnt.locked(), await NG.Cnt.month(NG.Cnt.ym())], [true, ['ok', 'ok'], true, false, []]);
    await as('kim', { op: 'cancel', id: 'c1' }); await NG.Cnt.sync(); eq(NG.Cnt.all().map((x) => x.n), ['최회원'], '거둔 것은 보이지 않는다');
  });
  await t('대표가 자기 폰의 회원을 고치면 바로 바뀌고 기록만 간다', async () => {
    await setup('boss'); const f = M.fixCount('m_1', 40, 21, '맞춤'); NG.Cnt.log('fix', m1(), { was: f.was, to: f.to, why: '맞춤' }); eq(pack(), [40, 21, 19]); await pass(3000); eq(log().map((x) => [x.k, x.was, x.to, x.why, x.by]), [['fix', { t: 30, u: 14 }, { t: 40, u: 21 }, '맞춤', null]]);
  });
  await t('승인된 횟수를 넣고 요청을 치우기 전에 앱이 꺼졌으면, 다음에 열 때 치운다. 합친 백업의 요청도 마저 기다린다', async () => {
    await setup(); await NG.Cnt.ask(m1(), 40, 21, '맞춤'); const c = plain(m1().cr); await as('boss', { op: 'decide', ids: [c.id], yes: true }); await NG.Cnt.sync(); m1().cr = c; M.ledAgain(); eq([m1().cr, pack(), S.ledger.filter((l) => l.type === 'fix').length], [null, [40, 21, 19], 1]);
    const cur = { members: [{ id: 'm_1', name: '김회원' }], ledger: [], sessions: [], inbody: [] }, inc = { members: [{ id: 'm_1', name: '옛 이름', cr: c }], ledger: [], sessions: [], inbody: [] }; let p = L.mergeDump(cur, inc).put.members; eq(p.map((m) => [m.id, m.name, m.cr.id]), [['m_1', '김회원', c.id]]);
    p = L.mergeDump(Object.assign({}, cur, { ledger: [row('fix_' + c.id, 'm_1', 'fix', 0, clock, c.row)] }), inc).put.members; eq(p.length, 0, '이미 고친 요청'); p = L.mergeDump({ members: [{ id: 'm_1', name: '김회원', cr: { id: 'c_other', st: 'wait', row: c.row, un: [] } }], ledger: [], sessions: [], inbody: [] }, inc).put.members; eq(p.length, 0, '이 폰의 요청이 먼저다');
  });
  await t('회원의 운동일지에는 대표가 승인한 것만 한 줄로 간다', async () => {
    await setup(); const s = lesson('s_1', 'm_1', clock - DAY); s.status = 'done'; s.entries = [{ name: '스쿼트', part: '하체', did: true, sets: [{ kg: 20, reps: 10, done: true }] }]; const fx = () => (M.livePayload('m_1').st || {}).fx; eq(fx(), null); M.fixCount('m_1', 30, 15, '맞춤'); eq(fx(), null, '바로 고친 것'); clock += 1000;
    await NG.Cnt.ask(m1(), 40, 21, '맞춤'); await as('boss', { op: 'decide', ids: [m1().cr.id], yes: true }); await NG.Cnt.sync(); eq(fx().slice(1), [30, 15, 40, 21]);
  });
  await t('저장소를 읽지 못하면 앞서 남은 것을 덮어쓰지 않는다', async () => {
    await setup(); net = () => 'down'; await NG.Cnt.ask(m1(), 40, 21, '맞춤'); start(); kvBad = true; NG.Cnt.log('add', m1(), { q: 5 }); await pass(2000); eq(kv.cntQ.map((x) => x.op), ['ask']); kvBad = false; net = null; await NG.Cnt.sync(); await pass(3000); eq([asks().filter((x) => x === 'ask').length > 0, open().req.length, log().map((x) => x.q)], [true, 1, [5]]);
  });
  await t('한국시간의 달: 해가 바뀌는 때와 자정 앞뒤', async () => {
    await setup(); const ym = (iso, b) => { clock = Date.parse(iso); return NG.Cnt.ym(b); }, keep = clock; eq([ym('2026-12-31T14:59:59Z'), ym('2026-12-31T15:00:00Z'), ym('2026-12-31T15:00:00Z', 1), ym('2027-03-31T10:00:00Z', 1), ym('2027-01-15T00:00:00Z', 12)], ['202612', '202701', '202612', '202702', '202601']); clock = keep;
  });

  say('\n' + (fails ? fails + '개 실패' : '모두 통과') + ' (' + n + ')'); process.exit(fails ? 1 : 0);
})();
