/* 일지 확인 기록과 운동 이름 모으기(pt/js/look.js) 검사. 서버는 저장소의 진짜 워커 코드이고, 저장소·시계·연결만 흉내 낸다. 기다리지 않는다.
   node tests/pt/look_app.test.js      실패하면 종료 코드 1. 회원 이름과 수업 내용은 모두 지어낸 것이고, 계정 이름은 화면에 적지 않는다 */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/'), g = globalThis, say = console.log.bind(console);
console.log = () => { };   // 워커가 남기는 기록에는 계정 이름이 들어 있다
g.APP_CONFIG = { R2_WORKER_URL: 'https://store.test/' };
Object.defineProperty(g, 'navigator', { value: undefined, configurable: true, writable: true });
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store'].forEach((f) => require(P + f + '.js'));
const NG = g.NG, L = NG.L, U = NG.U, M = NG.M, S = NG.S, DB = NG.DB, DAY = 86400000, MIN = 60000;
const plain = (o) => JSON.parse(JSON.stringify(o)), eq = (a, b, w) => assert.deepStrictEqual(plain(a === undefined ? null : a), plain(b === undefined ? null : b), w);

// ---------- 흉내: 시계, 저장소, 연결 ----------
const realNow = Date.now, realSet = g.setTimeout, realClear = g.clearTimeout;
let clock = 1798400000000, timers = [], tid = 0, fake = false, busy = 0;
Date.now = () => (fake ? clock : realNow());
g.setTimeout = (f, ms, ...a) => { if (!fake) return realSet(f, ms, ...a); timers.push({ id: ++tid, at: clock + (ms || 0), f }); return tid; };
g.clearTimeout = (id) => { if (typeof id !== 'number') return realClear(id); timers = timers.filter((x) => x.id !== id); };
const turn = async (n) => { for (let i = 0; i < (n || 12) || (!n && busy); i++) await new Promise((r) => setImmediate(r)); };
let kv, kvBad = false;
DB.put = () => Promise.resolve(); DB.del = () => Promise.resolve();
DB.kvGet = (k) => (kvBad ? Promise.reject(new Error('읽지 못함')) : Promise.resolve(kv[k] === undefined ? undefined : plain(kv[k])));
DB.kvSet = (k, v) => { kv[k] = plain(v === undefined ? null : v); return Promise.resolve(); };
const on = {}; g.addEventListener = (k, f) => { on[k] = f; };
NG.Rec = { _t: { isBuiltin: (l) => /내장|iPhone 마이크|built-?in/i.test(l), isExtName: (l) => /usb|wireless|dji|rode/i.test(l) } };

let H, SRC, ACC, W, env, toks, me, net, sent, caps, vl, vw;
g.fetch = async (url, init) => {
  busy++;
  try {
    const p = String(url).replace('https://store.test', ''), r = { m: init.method, p, b: init.body || '', t: init.headers['X-PT-Token'] }; sent.push(r);
    const f = net && await net(r); if (f === 'down') throw new TypeError('Failed to fetch');
    if (typeof f === 'number') return { status: f, ok: false, json: async () => ({ error: 'x' }) };
    const a = await H.call(W, env, init.method, p, { headers: init.headers, body: init.body });
    return { status: a.status, ok: a.status >= 200 && a.status < 300, json: async () => JSON.parse(a.text) };
  } finally { busy--; }
};
NG.Auth = { USERS: [], user: () => me, token: () => (me ? toks[me] : '') };
NG.AI = { lookV: () => vl, wordsV: () => vw, capsLoad: async (force) => { caps.push(!!force); } };
const start = () => { delete require.cache[require.resolve(P + 'look.js')]; require(P + 'look.js'); };   // 앱을 새로 연다
const cs = (v, at, o) => Object.assign({ v, rec: true, health: true, auto: true, at, sig: 'x' }, o);
async function setup(o) {
  fake = true; timers = []; clock += 100 * DAY; kv = {}; kvBad = false; net = null; sent = []; caps = []; vl = vw = 1; me = 'kim';
  env = { APP_API_KEY: 'test', BUCKET: H.fakeBucket() }; toks = {};
  for (const [k, u] of [['kim', ACC.staff[0]], ['lee', ACC.staff[1]]]) toks[k] = await H.mintPtToken(W, env, u);
  S.ready = true; S.set.trainer = '박트레이너'; S.ledger = []; S.inbody = []; S.sessions = []; L.setLearned(null); delete g.document; g.navigator = undefined; DB.frozen = false;
  S.members = [{ id: 'm_6', name: '김하늘', consent: cs(6, clock - 5 * DAY) }, { id: 'm_5', name: '이바다', consent: cs(5, clock - 9 * DAY) }, { id: 'm_0', name: '박구름' }, { id: 'm_s', name: '샘플', sample: 1, consent: cs(6, clock - 5 * DAY) }];
  if (!o || !o.raw) start();
}
const ses = (id, mid, at, o) => { const s = Object.assign({ id, memberId: mid, startAt: at, endAt: at + 50 * MIN, status: 'draft', entries: [], tx: [], updatedAt: at + 50 * MIN, aiState: 'ok', no: 12, tot: 30 }, o); S.sessions.push(s); return s; };
const talk = (o) => Object.assign({
  tx: [{ q: 0, t: '하늘님 스쿼트 갈게요', at: 0, dur: 30000, eng: 'mai-transcribe-2.5' }, { q: 1, t: '무릎이 아프다고 하셨죠', at: 30000, dur: 180000, eng: 'mai-transcribe-2.5' }],
  entries: [{ id: 'e1', name: '스쿼트', part: '하체', unit: 'rep', src: 'ai', sets: [{ w: 20, r: 12, done: true }], fb: { w: '김하늘 회원님 깊이가 좋아졌습니다', f: '' }, ai: { q: '하늘님 스쿼트 갈게요', said: '스쿼트', seg: 0 } }],
  ai2: { v: 2, q: 'good', model: 'm', mode: 'v2', at: clock, sum: ['하늘님과 스쿼트를 했습니다'], suspects: [{ name: '런지', q: '런지는 다음에', seg: 1 }] }, memos: [{ text: '무릎 통증 있음' }, { text: '물 자주 드시기' }],
  mics: ['김하늘의 AirPods'], micWant: 'Wireless Mic Rx', recap: { t: '하늘님 스쿼트 했습니다', h: [] }, sttOk: 2, sttEmpty: 1, gapMs: 4000
}, o);
const all = () => env.BUCKET.keys('__meta/ptlook/20').map((k) => ({ id: /\d-(.+)\.json$/.exec(k)[1], r: env.BUCKET.json(k) })).sort((a, b) => (a.id < b.id ? -1 : 1));
const one = (id) => (all().filter((x) => x.id === id)[0] || {}).r, ids = () => all().map((x) => x.id), puts = () => sent.filter((r) => r.m === 'PUT' && r.p.startsWith('/pt-look')).map((r) => /id=([^&]+)/.exec(r.p)[1]);

let n = 0, fails = 0;
async function t(name, fn) {
  n++;
  try { await fn(); say('ok ' + n + ' ' + name); } catch (e) { fails++; say('NOT OK ' + n + ' ' + name + '\n   ' + [ACC.admin].concat(ACC.staff).reduce((a, x, i) => a.split(x).join('계정' + i), String((e && e.stack) || e)).split('\n').slice(0, 12).join('\n   ')); }
  finally { fake = false; }
}
(async () => {
  H = await import('./_worker_harness.mjs'); SRC = H.newSource(); ACC = H.ptAccounts(SRC); W = await H.loadNew();

  // ── 일지 확인 기록 ──
  await t('새 문구(6판)로 서명한 뒤에 시작한 수업만 글과 일지가 올라간다. 그 앞의 수업과 5판 회원의 수업은 숫자만', async () => {
    await setup(); ses('s_new', 'm_6', clock - DAY, talk()); ses('s_old', 'm_6', clock - 6 * DAY, talk()); ses('s_five', 'm_5', clock - DAY, talk({ mics: ['이바다의 AirPods'] }));
    eq(await NG.Look.sync(), true); eq(ids(), ['s_five', 's_new', 's_old']); eq([one('s_new').full, one('s_old').full, one('s_five').full, one('s_five').cs], [1, 0, 0, 5]);
    const r = one('s_new'); eq([r.txt.length, r.entries[0].name, r.entries[0].sets, r.ai2.suspects[0].name, r.no, r.tot, r.memos.length], [2, '스쿼트', [[20, 12, 1]], '런지', 12, 30, 2]);
    ['s_old', 's_five'].forEach((id) => { const x = JSON.stringify(one(id)); assert.ok(!/스쿼트|런지|무릎|물 자주|깊이|하늘|바다|AirPods/.test(x), id + ': 말과 이름이 한 글자도 없다 ' + x); eq([one(id).tx.map((y) => [y.len > 0, y.dur]), one(id).n.sttEmpty, one(id).mic, one(id).no === undefined], [[[true, 30000], [true, 180000]], 1, ['airpods'], true]); });
  });
  await t('회원 이름은 어디에 있든 "회원"으로 바뀌고, 마이크는 이름 대신 종류만 올라간다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk()); await NG.Look.sync(); const x = JSON.stringify(one('s_1'));
    assert.ok(!/하늘/.test(x), x); assert.ok(/회원님 스쿼트 갈게요/.test(x) || /회원 스쿼트|회원님/.test(x), x); eq([one('s_1').mic, one('s_1').want], [['airpods'], 'external']);
    eq([S.sessions[0].tx[0].t, S.sessions[0].entries[0].fb.w], ['하늘님 스쿼트 갈게요', '김하늘 회원님 깊이가 좋아졌습니다'], '폰의 일지는 그대로다');
    eq(['', '이름 없음(폰 기본 입력)', 'iPhone 마이크', 'Galaxy Buds2 Pro', 'DJI MIC MINI', '무엇'].map(NG.Look._t.micKind), ['unknown', 'unknown', 'phone', 'bluetooth', 'external', 'other']);
  });
  const LOG = (at) => [{ t: at + 1200, k: 'start', v: '김하늘의 AirPods' }, { t: at + 1300, k: 'input', v: '이바다의 Wireless Mic' }, null, { k: 'mute', v: '' }, { t: at + 5000, k: '하늘', v: '바다' }, { t: at + 24800, k: 'hidden', v: '' }, { t: at + 60000, k: 'visible', v: '35s' }, { t: at + 61000, k: 'reacq-fail', v: 'NotReadableError' }, { t: at + 62000, k: 'dead', v: '-61.2dB' }, { t: at + 63000, k: 'extmic', v: '김하늘의 AirPods' }, { t: at + 64000, k: 'seek', v: '2' }, { t: at + 90000, k: 'gone', v: 'dark out reload 하늘' }, { t: at + 95000, k: 'stop', v: 'gap 1234s' }];
  await t('녹음 중에 생긴 일과 비어 있던 때: 정해 둔 말과 숫자만 올라간다. 마이크의 이름은 빠진다. 숫자만 올리는 수업도 같다', async () => {
    await setup(); const at = clock - DAY, o = { recLog: LOG(at), holes: [[at + 24800, at + 3000000]], recSig: [12, 1], micIns: [2, 1, 0] }; ses('s_1', 'm_6', at, talk(o)); ses('s_five', 'm_5', at, talk(o)); ses('s_none', 'm_6', at, talk()); await NG.Look.sync(true);
    const ev = [[1, 'start'], [25, 'hidden'], [60, 'visible', 35], [61, 'reacq-fail', 'NotReadableError'], [62, 'dead', -61], [63, 'extmic'], [64, 'seek', 2], [90, 'gone', 'dark out reload '], [95, 'stop', 1234]];
    ['s_1', 's_five'].forEach((id) => { const r = one(id); eq([r.ev, r.holes, r.sig, r.ins], [ev, [[25, 3000]], [12, 1], [2, 1, 0]], id); assert.ok(!/하늘|바다|AirPods|Wireless/.test(JSON.stringify([r.ev, r.holes, r.sig])), id); }); const z = one('s_none'); eq(['ev' in z, 'holes' in z, 'sig' in z, 'ins' in z], [false, false, false, false], '적은 것이 없으면 칸도 없다');
    await setup(); const b = clock - DAY; ses('s_2', 'm_6', b, talk({ recLog: Array.from({ length: 200 }, (x, i) => ({ t: b + i * 1000, k: 'hidden', v: '' })) })); await NG.Look.sync(true); eq([one('s_2').ev.length, one('s_2').ev[79][0]], [80, 199], '마지막 80개');
  });
  await t('숫자만 올리는 수업에서도 오류 글에 섞인 이름을 뺀다', async () => {
    await setup(); ses('s_five', 'm_5', clock - DAY, talk({ aiState: 'fail', aiErr: '이바다 회원님의 답을 읽지 못함' })); await NG.Look.sync(true); eq([one('s_five').full, one('s_five').ai.err], [0, '회원 회원님의 답을 읽지 못함']);
  });
  await t('말 속에 나온 다른 회원과 선생님의 이름도 뺀다. 이름과 같은 글자가 든 보통 말은 그대로다', async () => {
    await setup(); NG.Auth.USERS = ['최나루', '남궁솔']; S.members.push({ id: 'm_h', name: '정하나' }, { id: 'm_t', name: '윤슬' });
    const T = '하나 둘 셋. 어제 이바다 회원님도 했어요. 바다님은 더 깊이 앉았고 정하나 님은 쉬었어요. 최나루 선생님이 박트레이너 선생님한테 물어봤대요. 솔님, 윤슬님도 오늘 와요. 구름 위를 걷듯이요.';
    ses('s_1', 'm_6', clock - DAY, talk({ tx: [{ q: 0, t: T, at: 0, dur: 30000, eng: 'mai-transcribe-2.5' }] })); await NG.Look.sync(); NG.Auth.USERS = [];
    eq(one('s_1').txt, ['하나 둘 셋. 어제 다른 회원 회원님도 했어요. 다른 회원님은 더 깊이 앉았고 다른 회원 님은 쉬었어요. 선생님 선생님이 선생님 선생님한테 물어봤대요. 선생님님, 다른 회원님도 오늘 와요. 구름 위를 걷듯이요.']); eq(S.sessions[0].tx[0].t, T);
  });
  await t('연결한 인바디 PC 의 상태가 함께 올라간다: 지난 기록의 수와 읽지 못한 까닭, 그때의 표 모양. 연결 코드와 받은편지함 이름은 올리지 않는다', async () => {
    const T = await import('../../worker/deploy/look.mjs'), code = (o) => Object.assign({ id: 'abcdefghijklmnopqrstuvwx', branch: '피티앤골프', tail: 'uvwx', n: 3, old: false }, o);
    await setup(); let l = []; NG.IB = { codes: () => l };
    try {
      ses('s_a', 'm_5', clock - DAY, talk()); await NG.Look.sync(true); eq('ib' in one('s_a'), false, '연결한 것이 없으면 적지 않는다');
      const put = async (x) => { l = x; clock += 11 * MIN; S.sessions[0].updatedAt = clock; await NG.Look.sync(true); return one('s_a'); };
      let r = await put([code({ past: { n: 4812, from: '2019-03-02', to: '2026-12-30' } }), code({ branch: '피티샵', old: true, past: { n: 0 } })]);
      eq(r.ib, [{ b: '피티앤골프', n: 4812 }, { b: '피티샵', n: 0, why: 'prog' }]); assert.ok(!/abcdefghijkl|uvwx/.test(JSON.stringify(r)), '받은편지함 이름은 없다');
      let s = T.signs(r).filter((x) => /인바디/.test(x)); eq(s, ['인바디 PC(피티샵): PC 프로그램이 지난 기록을 보내지 못하는 판(새 파일로 바꿔야 함)'], '잘 되는 곳은 적지 않는다');
      r = await put([code({ past: { n: 0, why: 'shape', t: 'LookinBody.mdb\n[표] BCA 10줄: USER_ID 숫자\n' + '가'.repeat(20000) } })]); eq([r.ib[0].why, r.ib[0].t.length, r.ib[0].t.slice(0, 24)], ['shape', 6000, 'LookinBody.mdb\n[표] BCA 1']);
      s = T.signs(r).filter((x) => /인바디/.test(x)); eq(s, ['인바디 PC(피티앤골프): 인바디 자료의 칸을 알아보지 못함. 표의 모양은 show 의 ib[].t 에 있음']);
      for (const [why, t] of [['none', /찾지 못함/], ['lock', /잠겨 있음/], ['old', /Access 97/], ['empty', /측정이 없음/]]) { r = await put([code({ past: { n: 0, why } })]); assert.ok(t.test(T.signs(r).join('\n')), why); eq(r.ib[0].t === undefined, true); }
      r = await put([code({ past: { n: 0, why: 'busy' } })]); eq(T.signs(r).filter((x) => /인바디/.test(x)), [], '쓰는 중이라 못 읽은 것은 저절로 다시 읽는다');
      r = await put([code({ err: '읽지 못함(500)', past: null })]); eq(r.ib, [{ b: '피티앤골프', why: 'err' }]); assert.ok(/받은편지함을 읽지 못함/.test(T.signs(r).join('\n')));
    } finally { delete NG.IB; }
  });
  await t('건강 내용 기록에 동의하지 않은 회원이면 손으로 적은 건강 메모는 올리지 않는다', async () => {
    await setup(); S.members[0].consent.health = false; ses('s_1', 'm_6', clock - DAY, talk({ entries: [{ id: 'e', name: '스쿼트', sets: [], note: '무릎 통증 조심' }] })); await NG.Look.sync(); eq([one('s_1').memos, one('s_1').entries[0].note], [['물 자주 드시기'], null]);
  });
  await t('건강 내용 기록에 동의하지 않은 회원이면 받아쓴 글과 일지에서도 건강 내용이 든 문장을 뺀다. 동의한 회원의 것은 그대로다', async () => {
    const X = '(건강 내용은 뺌)', o = () => talk({ tx: [{ q: 0, t: '스쿼트 갈게요. 디스크 수술하셨죠? 열 개만 할게요.', at: 0, dur: 9 }, { q: 1, t: '자 내려가고 '.repeat(20) + '무릎 통증이 있어서 살살 ' + '그대로 올라오고 '.repeat(20), at: 9, dur: 9 }], entries: [{ id: 'e', name: '스쿼트', sets: [], src: 'ai', fb: { w: '통증 없이 했습니다', f: '속도를 맞춥니다', c: ['허리 디스크 조심', '시선은 앞'] } }],
      recap: { t: '허리가 아프다고 하셨습니다. 스쿼트를 했습니다.', h: [] }, summary: '스쿼트를 했습니다.\n무릎 통증이 있었습니다.\n30.5kg까지 올렸습니다.', cond: '허리 디스크 수술 이력' });
    await setup(); S.members[0].consent.health = false; ses('s_1', 'm_6', clock - DAY, o()); await NG.Look.sync(); const r = one('s_1');
    eq(r.txt[0], '스쿼트 갈게요. ' + X + ' 열 개만 할게요.'); assert.ok(r.txt[1].indexOf('자 내려가고 자 내려가고') === 0 && r.txt[1].indexOf(X) > 60 && /올라오고\s*$/.test(r.txt[1]) && r.txt[1].length > 200, r.txt[1]);
    eq([r.entries[0].fb, r.recap.t, r.shown, r.ai2.sum], [{ w: X, f: '속도를 맞춥니다', c: [X, '시선은 앞'] }, X + ' 스쿼트를 했습니다.', { summary: '스쿼트를 했습니다.\n' + X + '\n30.5kg까지 올렸습니다.', cond: X }, ['회원님과 스쿼트를 했습니다']]); assert.ok(!/통증|디스크|수술|아프/.test(JSON.stringify(r)));
    await setup(); ses('s_1', 'm_6', clock - DAY, o()); await NG.Look.sync(); eq([one('s_1').recap.t, one('s_1').shown.cond], ['허리가 아프다고 하셨습니다. 스쿼트를 했습니다.', '허리 디스크 수술 이력']);
  });
  await t('기록에는 회원이 보는 글, 아님으로 뺀 이름과 그렇게 들린 말, 물어본 이름이 들어가고, 거기에서도 이름을 뺀다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk({ summary: '하늘님과 스쿼트', coaching: '무릎을 폅니다', homework: '물 마시기', high: '김하늘 회원님 최고', cond: '좋음', aiNo: { 프렌치프레스: '프리치', 김하늘로우: 1 }, susAsk: { 바다님스텝: 2 } })); await NG.Look.sync(); const r = one('s_1');
    eq(r.shown, { summary: '회원님과 스쿼트', coaching: '무릎을 폅니다', homework: '물 마시기', high: '회원 회원님 최고', cond: '좋음' }); eq([r.rej, r.ask], [[['프렌치프레스', '프리치'], ['회원로우', '']], [['다른 회원님스텝', 2]]]);
    // 짐작한 카드를 뺀 것({ g: 들은 말 })도 들은 말과 함께 적는다
    await setup(); ses('s_1', 'm_6', clock - DAY, talk({ aiNo: { 런지: { g: '김하늘 런치' }, 버드독: { g: '' } } })); await NG.Look.sync(); eq(one('s_1').rej, [['런지', '회원 런치'], ['버드독', '']]);
    // 이름을 고친 것(2)은 아님이 아니다: 그 카드에 앞의 이름(ren)으로 남으므로 뺀 이름에 넣지 않는다
    await setup(); ses('s_1', 'm_6', clock - DAY, talk({ aiNo: { 스쿼트: 2, 런지: 1 } })); await NG.Look.sync(); eq(one('s_1').rej, [['런지', '']]);
  });
  await t('건강 동의가 없으면 병이나 약 이야기, 몸이 불편하다는 문장도 뺀다', async () => {
    await setup(); S.members[0].consent.health = false; const say = ['오십견 때문에 팔이 안 올라가세요', '갑상선 약 드시고 계시죠', '우울증 약을 드신다고 하셨죠', '항암 끝나신 지 얼마 안 됐죠'], X = '(건강 내용은 뺌)';
    ses('s_1', 'm_6', clock - DAY, talk({ tx: [{ q: 0, t: say.map((x) => x + '. 스쿼트 열 개 갈게요.').join(' '), at: 0, dur: 9 }] })); await NG.Look.sync(); eq(one('s_1').txt, [say.map(() => X + ' 스쿼트 열 개 갈게요.').join(' ')]);
  });
  await t('자료가 상한 수업 하나 때문에 다른 수업이 올라가지 못하거나, 지워 달라는 일이 멈추지 않는다', async () => {
    await setup(); const bad = ses('s_bad', 'm_6', clock - DAY, talk({ entries: [null, 7], tx: [null] })); ses('s_1', 'm_6', clock - 2 * DAY, talk()); eq(await NG.Look.sync(true), true); assert.ok(ids().indexOf('s_1') >= 0); sent = []; await NG.Look.sync(true); eq(puts(), [], '되풀이하지 않는다');
    S.sessions.splice(S.sessions.indexOf(bad), 1); const real = L.learnNames; L.learnNames = () => { throw new Error('x'); }; start(); try { NG.Look.drop(['s_1']); await NG.Look.sync(true); } finally { L.learnNames = real; } eq([ids(), NG.Look._t.st().del], [[], []], '이름을 배우지 못해도 지운다');
  });
  await t('지운 회원이 옛 백업에서 되살아나도 서버는 받지 않고, 앱은 되풀이해 보내지 않는다', async () => {
    await setup(); const s = ses('s_1', 'm_6', clock - DAY, talk()), m = S.members[0]; await NG.Look.sync(true); eq(ids(), ['s_1']); S.sessions = []; NG.Look.drop(['s_1']); await turn(); eq(ids(), []);
    S.sessions = [Object.assign(s, { updatedAt: clock })]; sent = []; await NG.Look.sync(true); await NG.Look.sync(true); eq([ids(), puts()], [[], ['s_1']]); assert.ok(m);
  });
  await t('올리지 않는 수업: 진행 중, 옮긴 기록, 보기 예시, 녹음 동의가 없는 회원, 두 주가 지난 것', async () => {
    await setup(); ses('s_i', 'm_6', clock - DAY, talk({ imp: 1 })); ses('s_s', 'm_s', clock - DAY, talk()); ses('s_n', 'm_0', clock - DAY, talk()); ses('s_o', 'm_6', clock - 15 * DAY, talk()); S.members.push({ id: 'm_r', name: '최나무', consent: cs(6, 1, { rec: false }) }); ses('s_r', 'm_r', clock - DAY, talk());
    eq(await NG.Look.sync(), true); eq([ids(), puts()], [[], []]);
    ses('s_1', 'm_6', clock - DAY, talk()); ses('s_l', 'm_6', clock, { status: 'live' }); eq(NG.Look.info().wait, 1, '진행 중인 수업은 올릴 것으로 세지 않는다'); sent = []; eq(await NG.Look.sync(true), null); NG.Look.look(true); await turn(); eq(sent, [], '수업 중에는 아무것도 보내지 않는다');
    S.sessions.pop(); NG.Look.look(); await turn(); eq(ids(), ['s_1'], '끝나면 바로 잇는다');
  });
  await t('올리는 사이에 수업을 시작하면 거기서 멈추고, 수업이 끝난 뒤에 잇는다', async () => {
    await setup(); ses('s_a', 'm_6', clock - DAY, talk()); ses('s_b', 'm_6', clock - 2 * DAY, talk()); let live = null;
    net = (r) => { if (r.m === 'PUT' && r.p.startsWith('/pt-look') && !live) live = ses('s_live', 'm_5', clock, { status: 'live' }); };
    await NG.Look.sync(true); eq([puts(), ids()], [['s_a'], ['s_a']]); live.status = 'draft'; await NG.Look.sync(true); eq(ids(), ['s_a', 's_b', 's_live']);
  });
  await t('정리하거나 확정했을 때는 바로, 조금씩 고친 것은 10분에 한 번 다시 올린다. 바뀌지 않았으면 보내지 않는다', async () => {
    await setup(); const s = ses('s_1', 'm_6', clock - DAY, talk()); await NG.Look.sync(); eq(puts(), ['s_1']);
    for (let i = 0; i < 20; i++) { clock += 61000; NG.Look.look(); await turn(); } eq(puts(), ['s_1']);
    s.updatedAt = clock; s.entries[0].name = '프론트 스쿼트'; await NG.Look.sync(true); eq([puts().length, one('s_1').entries[0].name], [2, '프론트 스쿼트']);
    s.updatedAt = ++clock; NG.Look.look(true); clock += 30000; NG.Look.look(true); await turn(); eq(puts().length, 2, '방금 올렸다'); clock += 9 * MIN; NG.Look.look(); await turn(); eq(puts().length, 2); clock += 2 * MIN; NG.Look.look(); await turn(); eq(puts().length, 3);
    s.status = 'done'; s.updatedAt = clock; await NG.Look.sync(true); eq(one('s_1').st, 'done');
  });
  await t('앱을 다시 열어도 이미 올린 것은 다시 보내지 않는다. 저장해 둔 것을 읽지 못한 때에도 멈추지 않는다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk()); await NG.Look.boot(); eq(puts(), ['s_1']); clock += DAY; start(); await NG.Look.boot(); eq(puts(), ['s_1']);
    kvBad = true; start(); await NG.Look.boot(); eq(puts(), ['s_1']); kvBad = false; clock += 2 * MIN; NG.Look.look(); await turn(); eq(puts(), ['s_1'], '읽게 되면 올린 것을 안다');
  });
  await t('동의를 철회하거나 수업이나 회원을 지우면 서버의 기록도 지운다. 인터넷이 없으면 적어 두었다가 지운다', async () => {
    await setup(); const mk = () => { ses('s_1', 'm_6', clock - DAY, talk()); ses('s_2', 'm_6', clock - 2 * DAY, talk()); ses('s_3', 'm_5', clock - DAY, talk()); ses('s_4', 'm_5', clock - 50 * DAY, talk()); }; mk(); await NG.Look.sync(); eq(ids(), ['s_1', 's_2', 's_3']);
    await M.deleteSession('s_2'); await turn(); eq(ids(), ['s_1', 's_3']);
    sent = []; M.deleteMember('m_5'); await turn(); eq([ids(), sent.filter((r) => r.m === 'DELETE').map((r) => r.p)], [['s_1'], ['/pt-look?ids=s_3']], '서버에 남아 있을 수 없는 옛 수업은 부르지 않는다');
    net = () => 'down'; M.withdraw(M.member('m_6')); await turn(); eq([ids(), kv.look.del], [['s_1'], ['s_1']]); start(); await NG.Look.boot(); eq(ids(), ['s_1']); net = null; clock += 31 * MIN; NG.Look.look(); await turn(); eq([ids(), kv.look.del], [[], []]);
    clock += DAY; NG.Look.look(true); await turn(); eq(ids(), [], '철회한 회원의 것은 다시 올라가지 않는다');
  });
  await t('올리는 사이에 지웠거나 철회했으면, 올라간 것을 곧바로 지운다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk()); let once = 0; net = (r) => { if (r.m === 'PUT' && /pt-look/.test(r.p) && !once++) M.withdraw(M.member('m_6')); return ''; }; await NG.Look.sync(); await turn(); eq([once > 0, ids(), kv.look.del, Object.keys(kv.look.sent)], [true, [], [], []]);
  });
  await t('폰의 계정을 바꾼 뒤에 지워도 남지 않는다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk()); await NG.Look.sync(); me = 'lee'; await M.deleteSession('s_1'); await turn(); eq(ids(), []);
  });
  await t('서버에 그 길이 없으면 아무것도 보내지 않는다. 있다가 없어지면(되돌린 서버) 다시 묻고, 되풀이해 두드리지 않는다', async () => {
    await setup(); vl = vw = 0; ses('s_1', 'm_6', clock - DAY, talk()); eq(await NG.Look.sync(true), true); NG.Look.look(true); eq(sent, []);
    vl = vw = 1; net = () => 404; sent = []; caps = []; eq(await NG.Look.sync(true), false); assert.ok(caps.indexOf(true) >= 0, '서버가 할 수 있는 일을 다시 묻는다'); const k = sent.length;
    for (let i = 0; i < 100; i++) { clock += 5000; NG.Look.look(); await turn(2); } assert.ok(sent.length - k <= 6, '8분 남짓에 ' + (sent.length - k) + '번');
  });
  await t('로그인하지 않았거나 풀렸으면 멈춘다. 다시 로그인하면 잇는다', async () => {
    await setup(); me = ''; ses('s_1', 'm_6', clock - DAY, talk()); eq(await NG.Look.sync(true), null); eq(sent, []); me = 'kim'; const good = toks.kim; toks.kim = 'ptk1.x.y'; eq(await NG.Look.sync(true), false); eq(ids(), []);
    toks.kim = good; await NG.Look.sync(); eq(ids(), ['s_1']);
  });
  await t('너무 크면 숫자만 올리고, 서버가 받지 못하는 것은 되풀이해 보내지 않는다', async () => {
    await setup(); ses('s_1', 'm_6', clock - DAY, talk({ tx: [{ q: 0, t: '가'.repeat(150000) }] })); eq(await NG.Look.sync(), true); eq([one('s_1').full, one('s_1').tx[0].len], [0, 150000]);
    ses('s_2', 'm_6', clock - DAY, talk()); net = (r) => (/id=s_2/.test(r.p) ? 400 : ''); await NG.Look.sync(true); sent = []; await NG.Look.sync(true); eq(puts(), []);
  });
  await t('받아쓴 구간마다 소리와 받아쓰기의 숫자를 적는다: 글이 비었거나 버린 구간도, 다시 받은 구간은 한 번만', async () => {
    await setup(); const s = ses('s_1', 'm_5', clock - DAY, {}), inf = { at: 1, ms: 180000, n: 9, peak: 0.51234567, rms95: 0.1, rms50: 0.02, floor: 0.001, clip: 0, act: 0.4, mutedMs: 0, hiddenMs: 100, label: '이바다의 AirPods', raw: false };
    NG.Look.piece(s, { seq: 0, info: inf }, { text: '안녕 하세요', engine: 'mai', words: 300 }); NG.Look.piece(s, { seq: 1, info: null }, { text: '', engine: 'mai' }); NG.Look.piece(s, { seq: 2, info: inf }, null); NG.Look.piece(s, { seq: 1 }, { text: '가나다', engine: 'large' });
    eq(s.snd.map((x) => [x.q, x.eng, x.chars, x.mic, x.words]), [[0, 'mai', 5, 'airpods', 300], [2, 'bad', 0, 'airpods', null], [1, 'large', 3, null, null]]); eq([s.snd[0].peak, s.snd[0].raw, s.snd[0].clip], [0.512, 0, 0]);
    await NG.Look.sync(); eq(one('s_5') === undefined && one('s_1').snd.length, 3); assert.ok(!/바다|안녕/.test(JSON.stringify(one('s_1'))));
    for (let i = 0; i < 300; i++) NG.Look.piece(s, { seq: i }, { text: 'a' }); eq(s.snd.length, 200);
  });

  // ── 운동 이름 ──
  const own = (id, name, o) => ses(id, 'm_5', clock - DAY, Object.assign({ status: 'done', entries: [{ id: 'e', name, part: '하체', unit: 'rep', src: 'manual', sets: [{ w: null, r: 10, done: true }] }] }, o));
  const phone = (who) => { const x = { S: { members: S.members, sessions: S.sessions }, kv, me }; me = who; kv = {}; S.members = [{ id: 'm_z', name: '정이슬', consent: cs(5, 1) }]; S.sessions = []; L.setLearned(null); start(); return () => { me = x.me; kv = x.kv; S.members = x.S.members; S.sessions = x.S.sessions; L.setLearned(null); start(); }; };
  await t('한 선생님이 직접 적은 운동을 확정하면, 다른 선생님 폰의 목록과 받아쓰기가 그 이름을 안다', async () => {
    await setup(); own('s_1', '빅토리 스텝'); eq(await NG.Look.sync(true), true); eq(L.learned().map((x) => x.n), ['빅토리 스텝']); assert.ok(L.matchExercise('빅토리스텝') && L.searchExercise('빅토리', '', 5).length, '이 폰에서는 바로');
    phone('lee'); eq(L.matchExercise('빅토리 스텝'), null); await NG.Look.boot(); eq(L.learned().map((x) => [x.n, x.p]), [['빅토리 스텝', '하체']]); eq(L.matchExercise('빅토리스텝').n, '빅토리 스텝');
    assert.ok(L.sttWords([]).indexOf('빅토리 스텝') >= 0 && L.aiNames([], []).indexOf('빅토리 스텝') >= 0); assert.ok(env.BUCKET.json('__meta/ptwords/center.json') || 1);
    start(); L.setLearned(null); net = () => 'down'; await NG.Look.boot(); eq(L.learned().map((x) => x.n), ['빅토리 스텝'], '앱을 다시 열면 인터넷이 없어도 안다');
  });
  await t('이름을 고쳐 확정하면 그렇게 들린 말을 다음부터 그 이름으로 알아듣는다', async () => {
    await setup(); const s = own('s_1', '브릿지', { entries: [{ id: 'e', name: '레버 파인드 스텝', part: '하체', unit: 'rep', src: 'ai', sets: [{ w: null, r: 10, done: true }], ai: { q: '레버 파인드 스텝 갈게요', said: '레버 파인드 스텝' } }] }); s.status = 'draft';
    M.renameExercise('m_5', { from: '레버 파인드 스텝', name: '빅토리 스텝', part: '하체', scope: 'one', sid: 's_1', eid: 'e' }); eq([s.entries[0].name, s.entries[0].ren], ['빅토리 스텝', '레버 파인드 스텝']); s.status = 'done'; await NG.Look.sync(true);
    eq(L.learned().map((x) => x.n), ['빅토리 스텝']); const b = JSON.parse(sent.filter((r) => /pt-words/.test(r.p) && r.b)[0].b); eq(b.fix.map((f) => [f[0], f[1], f[4]]), [['레버 파인드 스텝', '빅토리 스텝', 0]]);
    own('s_2', 'x', { entries: [Object.assign({}, s.entries[0], { id: 'e2' })] }); await NG.Look.sync(true); eq(L.learnedFix(), [['레버 파인드 스텝', '빅토리 스텝']], '소리가 닮지 않은 말은 두 수업부터'); eq(L.matchExercise('레버 파인드 스텝').n, '빅토리 스텝');
  });
  await t('아님을 누르면 그렇게 들린 말도 함께 센다. 두 번 확정한 말버릇도 두 번 빼면 쓰지 않는다', async () => {
    await setup(); const H = '레버 파인드 스텝', e = (id) => ({ id, name: '빅토리 스텝', part: '하체', unit: 'rep', src: 'ai', sets: [{ w: null, r: 10, done: true }], ai: { q: H + ' 갈게요', said: H } }), done = (id, o) => ses(id, 'm_5', clock - DAY, Object.assign({ status: 'done', entries: [e('e')] }, o));
    done('s_1'); done('s_2'); await NG.Look.sync(true); eq(L.learnedFix(), [[H, '빅토리 스텝']]); const no = (id) => done(id, { entries: [], aiNo: { 빅토리스텝: H } });
    done('s_3', { entries: [], aiNo: { 빅토리스텝: { g: H } } }); await NG.Look.sync(true); eq(L.learnedFix().length, 1, '두 번 확정하고 한 번 뺐다(짐작한 카드를 뺀 것도 같다)'); no('s_4'); await NG.Look.sync(true); eq(L.learnedFix(), []); const b = JSON.parse(sent.filter((r) => /pt-words/.test(r.p) && r.b).pop().b); eq(b.fix, [[H, '빅토리 스텝', 2, U.ymd(clock - DAY).replace(/-/g, '').slice(0, 6), 0, 2]]);
  });
  await t('녹음 동의를 거둔 회원의 수업에서는 들린 말을 보내지 않는다. 확정한 이름만 센다', async () => {
    await setup(); const e = { id: 'e', name: '빅토리 스텝', part: '하체', unit: 'rep', src: 'manual', sets: [{ w: null, r: 10, done: true }], ai: { q: '레버 파인드 스텝 갈게요', said: '레버 파인드 스텝' } }, last = () => JSON.parse(sent.filter((r) => /pt-words/.test(r.p) && r.b).pop().b);
    ses('s_1', 'm_5', clock - DAY, { status: 'done', entries: [e], aiNo: { 글루트브릿지: '뿌릿지' } }); await NG.Look.sync(true); eq(last().fix.map((f) => [f[0], f[2], f[5]]), [['레버 파인드 스텝', 1, 0], ['뿌릿지', 0, 1]]);
    S.members[1].consent.rec = false; me = 'lee'; await NG.Look.sync(true); eq([last().fix, last().ex.map((x) => x[0])], [[], ['빅토리 스텝']]); eq([S.sessions[0].aiNo.글루트브릿지, S.sessions[0].entries[0].ai.said], ['뿌릿지', '레버 파인드 스텝'], '폰의 일지는 그대로다');
  });
  await t('운동 이름에는 회원과 선생님의 이름이 나가지 않고, 어느 회원의 어느 수업인지도 나가지 않는다', async () => {
    await setup(); NG.Auth.USERS = ['최나래']; own('s_1', '바다님 스페셜 스쿼트'); own('s_2', '이바다 스텝'); own('s_3', '나래 스트레칭'); own('s_4', '회원님 전용 동작'); own('s_5', '빅토리 스텝'); own('s_6', '항암 회복 운동'); S.members.push({ id: 'm_k', name: '김행자 (연산동)' }); own('s_7', '김행자 스텝업'); own('s_8', '행자님 스텝업'); await NG.Look.sync(true); NG.Auth.USERS = [];
    const b = sent.filter((r) => /pt-words/.test(r.p)).map((r) => r.b).join(' '); assert.ok(/빅토리 스텝/.test(b)); assert.ok(!/바다|나래|회원|s_1|s_5|m_5|하늘|구름|박트레이너|행자|항암/.test(b), b.slice(0, 400));
  });
  await t('손으로 뺀 말은 그 말을 배운 폰에서도 쓰지 않는다. 앱을 다시 열어도 그렇다', async () => {
    await setup(); const e = { id: 'e', name: '빅토리 스텝', part: '하체', unit: 'rep', src: 'manual', sets: [{ w: null, r: 10, done: true }], ai: { q: '비토리 스탭 갈게요', said: '비토리 스탭' } }; ses('s_1', 'm_5', clock - DAY, { status: 'done', entries: [e] });
    await NG.Look.sync(true); eq([L.learnedFix(), L.matchExercise('비토리 스탭').n], [[['비토리 스탭', '빅토리 스텝']], '빅토리 스텝']); const mine = env.BUCKET.json('__meta/ptwords/center.json') || {}; mine.mine = { ex: [], fix: [], no: ['비토리 스탭'] }; await env.BUCKET.put('__meta/ptwords/center.json', JSON.stringify(mine));
    clock += 4 * 60 * MIN; await NG.Look.sync(true); eq([L.learnedFix(), L.learned().map((x) => x.n)], [[], ['빅토리 스텝']]); start(); L.setLearned(null); net = () => 'down'; await NG.Look.boot(); eq([L.learnedFix(), L.learned().map((x) => x.n)], [[], ['빅토리 스텝']]);
  });
  await t('바뀐 것이 없으면 이름을 다시 올리지 않고 세 시간마다 묻기만 한다. 계정을 바꾸면 그 계정으로 올린다', async () => {
    await setup(); own('s_1', '빅토리 스텝'); await NG.Look.sync(true); const w = () => sent.filter((r) => /pt-words/.test(r.p)).map((r) => r.m), k = w().filter((m) => m === 'PUT').length; assert.ok(k >= 1 && k <= 2, '처음 ' + k); await NG.Look.sync(true); eq(w().filter((m) => m === 'PUT').length, k);
    sent = []; for (let i = 0; i < 100; i++) { clock += 2 * MIN; NG.Look.look(); await turn(3); } eq(w(), ['GET'], '3시간 20분에 한 번'); me = 'lee'; sent = []; await NG.Look.sync(true); assert.ok(w().indexOf('PUT') >= 0);
  });
  await t('수업 1,500개가 있어도 이름을 배우는 데 오래 걸리지 않는다', async () => {
    await setup(); const names = L.exList().slice(0, 200).map((x) => x.n); for (let i = 0; i < 300; i++) S.members.push({ id: 'mm' + i, name: '회' + String.fromCharCode(0xAC00 + i * 7) + String.fromCharCode(0xB000 + i * 5), consent: cs(5, 1) });
    for (let i = 0; i < 1500; i++) ses('z' + i, 'm_5', clock - (i % 180) * DAY - DAY, { status: 'done', entries: [0, 1, 2, 3, 4, 5].map((j) => ({ id: 'e' + j, name: j === 5 ? '특별한 동작 ' + (i % 40) + '번' : names[(i * 7 + j) % 200], part: '하체', unit: 'rep', src: j === 5 ? 'manual' : 'ai', sets: [{ w: null, r: 10, done: true }], ai: { said: names[(i * 7 + j) % 200].slice(0, 6), q: 'x' } })) });
    fake = false; const a = realNow(); L.learnNames(S.sessions, NG.Look.people()); const ms = realNow() - a; fake = true; assert.ok(ms < 1500, ms + 'ms'); say('   (1,500개 ' + ms + 'ms)');
  });
  // ── 읽는 도구(worker/deploy/look.mjs) ──
  await t('읽는 도구: 열쇠를 만들고, 새로 올라온 수업과 눈여겨볼 점을 보여 주고, 수업 하나와 이름 목록을 읽고 다듬는다', async () => {
    const T = await import('../../worker/deploy/look.mjs'), fs = require('fs'), home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'look-tool-')), file = path.join(home, '.golf-pt-look/key.json'); let out = [], all = '', busy = null, cut = false;
    const run = async (...a) => { out = []; const code = await T.main(a, { print: (x) => { out.push(x); all += x + '\n'; }, home, now: () => clock, env: {}, fetch: async (u, i) => { if (busy && busy.test(u)) return new Response('{}', { status: 503 }); const r = await H.call(W, env, i.method, u.replace('https://store.test', ''), { headers: i.headers, body: i.body }); return new Response(cut && /pt-look$/.test(u) ? r.text.replace(/^\{/, '{"cut":true,') : r.text, { status: r.status }); } }); return [code, out.join('\n')]; };
    const go = (...a) => run(...a, '--url', 'https://store.test');
    try {
      await setup(); eq(await go('new'), [1, '멈춤: 읽는 열쇠가 없습니다. key 로 먼저 만드세요.']); eq((await go('list', '--key', path.join(__dirname, 'k.json')))[1], '멈춤: 열쇠는 저장소 안에 둘 수 없습니다. 저장소는 공개되어 있습니다.');
      eq((await go('key'))[0], 0); const k = JSON.parse(fs.readFileSync(file, 'utf8')); assert.ok(out[1] === '공개 열쇠: ' + k.pub && /LOOK_PUB 과 다릅니다/.test(out[2])); eq(fs.statSync(file).mode & 0o777, 0o600); await go('key'); eq(JSON.parse(fs.readFileSync(file, 'utf8')), k, '이미 있으면 그대로 둔다');
      eq((await go('list'))[1], '멈춤: 서버가 이 열쇠를 받지 않았습니다. 열쇠가 서버의 LOOK_PUB 과 다르거나, 이 컴퓨터의 시계가 5분 넘게 틀립니다.'); env.PT_LOOK_PUB = k.pub;
      const s = ses('s_new', 'm_6', clock - DAY, talk({ rec: true, snd: [{ q: 0, eng: 'microsoft/mai-transcribe-2.5', chars: 9, ms: 180000, peak: 0.5, rms95: 0.1, floor: 0.001, words: 300 }], entries: talk().entries.concat([{ id: 'e2', name: '빅토리 스텝', part: '하체', unit: 'rep', src: 'manual', sets: [{ w: null, r: 10, done: true }] }, { id: 'e3', name: '글루트 브릿지', part: '하체', unit: 'rep', src: 'ai', need: true, ren: '프리치', sets: [], ai: { q: '프리치 열다섯 개', said: '프리치', seg: 2 } }, { id: 'e4', name: '메디신볼 와이드 스쿼트', part: '하체', unit: 'rep', src: 'ai', did: true, sets: [], ai: { q: '레버 파인드 스쿼트 열다섯 개', said: '레버 파인드 스쿼트', seg: 2, guess: 1 } }]), aiNo: { 랫풀다운: 1 } }));
      ses('s_five', 'm_5', clock - 2 * DAY, talk({ aiState: 'fail', aiErr: '연결이 끊겼습니다' })); await NG.Look.sync(true);
      const a = await go('new'); eq(a[0], 0); assert.ok(/수업 2개 \(서버에 있는 것 2개\)/.test(out[0]), out[0]);
      ['녹음이 비어', '수업 50분 가운데 4분만 받아씀', '확인을 기다리는 운동: 글루트 브릿지', 'AI가 놓쳐 손으로 넣은 운동: 빅토리 스텝', '이름을 고친 운동: 프리치 → 글루트 브릿지', '아님으로 뺀 이름: 랫풀다운', 'AI가 이름을 짐작한 운동: 메디신볼 와이드 스쿼트\\(들린 말 레버 파인드 스쿼트\\)', '확인할 것으로 물은 이름: 런지', '숫자만\\(동의서 5판\\)', 'AI 정리 실패: 연결이 끊겼습니다'].forEach((x, i) => eq(new RegExp(x).test(a[1]), i > 0, x));
      eq(out.filter((x) => /s_five|s_new/.test(x)).map((x) => /-(s_\w+)/.exec(x)[1]), ['s_five', 's_new'], '수업한 차례로'); eq((await go('new'))[1], '새로 올라오거나 바뀐 수업 0개 (서버에 있는 것 2개)');
      clock += 11 * MIN; s.status = 'done'; s.entries[2].need = false; s.updatedAt = clock; await NG.Look.sync(true); await go('new'); assert.ok(/수업 1개/.test(out[0]) && / · 확정 · 운동 3 · /.test(out[2]), out.join('\n')); await go('list', '1'); eq(/수업 0개/.test(out[0]), true, '어제 수업은 하루 치 목록에 없다'); await go('list', '2'); eq(/수업 1개/.test(out[0]), true);
      // 모양이 다른 기록 하나, 그때만 읽히지 않은 기록 하나가 나머지를 막지 않는다. 읽지 못한 것은 다음에 다시 읽고, 본 것은 다시 나오지 않는다
      const D = '__meta/ptlook/' + new Date(clock + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '') + '/0-'; for (const [k, r] of [['s_odd', { n: 5, snd: {}, tx: 'x', full: 1 }], ['s_busy', { n: { startAt: clock } }], ['s_fine', { n: { startAt: clock }, app: '\x1b[2J줄\n  - 가짜 줄\u202e' }]]) await env.BUCKET.put(D + k + '.json', JSON.stringify(r));
      busy = /s_busy/; const od = await go('new'); eq([od[0], /수업 3개/.test(od[1]), /s_odd · 기록의 모양이 달라/.test(od[1]), /s_fine · /.test(od[1]), /읽지 못한 수업 1개.*s_busy 서버가 503/.test(od[1])], [1, true, true, true, true], od[1]); assert.ok(!/\x1b|\u202e/.test(all) && out.every((x) => x.indexOf('\n') < 0) && out.filter((x) => /가짜 줄/.test(x)).every((x) => /s_fine/.test(x)), '올라온 글은 한 줄로만 나온다');
      busy = null; const o2 = await go('new'); eq([o2[0], /수업 1개/.test(o2[1]), /s_busy · /.test(o2[1])], [0, true, true], o2[1]); eq((await go('show', 's_odd'))[1].split('\n')[1], JSON.stringify({ n: 5, snd: {}, tx: 'x', full: 1 }));
      cut = true; assert.ok(/^! 기록이 너무 많아/.test((await go('list', '1'), out[1])), out.join('\n')); cut = false; for (const k of ['s_odd', 's_busy', 's_fine']) await env.BUCKET.delete(D + k + '.json');
      fs.symlinkSync(path.join(__dirname, '..'), path.join(home, 'link')); eq((await go('list', '--key', path.join(home, 'link/new-dir/k.json')))[1], '멈춤: 열쇠는 저장소 안에 둘 수 없습니다. 저장소는 공개되어 있습니다.', '바로가기를 거쳐도 저장소 안이다');
      const w = (await go('show', 's_new'))[1]; ['1번 구간\\(.*회원님 스쿼트 갈게요', '1\\. 스쿼트 \\(하체\\) 20kg×12 · AI', '잘된 점: 회원 회원님 깊이가 좋아졌습니다', '처음 이름 프리치', '\\? 런지', '가장 큰 소리 -6 ', '12/30회차', '이름 300개'].forEach((x) => assert.ok(new RegExp(x).test(w), x + '\n' + w));
      eq([(await go('show', 's_'))[1].slice(0, 13), (await go('show', '없는것'))[1].slice(0, 15), (await go('show'))[0], (await go('look'))[0]], ['멈춤: 여러 수업이 맞습', '멈춤: 그런 수업이 없습니다', 1, 1]);
      assert.ok(/센터가 쓰는 이름 1개/.test((await go('names'))[1]) && /빅토리 스텝 · 하체 · rep · 수업 1/.test(out[1]), out.join('\n'));
      await go('fix', '--as', '빅토리아 스탭=빅토리 스텝', '--ex', '벽 밀기:코어:sec', '--no', '이거 다시'); assert.ok(/벽 밀기 · 코어 · sec/.test(out.join('\n')) && /빅토리아 스탭 → 빅토리 스텝/.test(out.join('\n')) && /쓰지 않기로 한 말 1개: 이거 다시/.test(out.join('\n')), out.join('\n')); eq([(await go('fix'))[0], (await go('fix', '--as', '빅토리'))[0]], [1, 1]);
      await NG.Look.sync(true); clock += 4 * 3600000; NG.Look.look(true); await turn(); eq([L.matchExercise('벽 밀기').p, L.nameKey('빅토리아 스탭') === L.nameKey('빅토리 스텝')], ['코어', true], '다듬은 것이 폰에 닿는다');
      // 녹음하던 화면이 사라진 수업: 언제 비었고 무슨 일이 있었는지 보인다
      const g0 = clock - DAY; ses('s_gone', 'm_6', g0, talk({ rec: true, gapMs: 2975000, recLog: LOG(g0), holes: [[g0 + 24800, g0 + 3000000]], recSig: [0, 6] })); await NG.Look.sync(true); const gl = (await go('new'))[1], hm = (x) => new Date(x + 9 * 3600000).toISOString().slice(11, 16);
      ['녹음이 비어 있던 시간 50분\\(' + hm(g0 + 25000) + '~' + hm(g0 + 3000000) + '\\)', '녹음하던 화면이 ' + hm(g0 + 90000) + '에 사라짐\\(화면이 꺼졌거나 다른 앱을 보는 동안, 새로 읽거나 다른 곳으로 감\\)', '신호가 잘 닿지 않음\\(닿음 0, 닿지 않음 6\\)'].forEach((x) => assert.ok(new RegExp(x).test(gl), x + '\n' + gl));
      const gs = (await go('show', 's_gone'))[1]; ['일: 0:01 녹음 켬 · 0:25 화면 안 보임\\(꺼짐·다른 앱\\) · 1:00 화면 다시 보임\\(35\\) · 1:01 마이크 못 잡음\\(NotReadableError\\)', '1:30 화면 사라짐', '꺼진 화면에서 보낸 신호: 닿음 0, 닿지 않음 6'].forEach((x) => assert.ok(new RegExp(x).test(gs), x + '\n' + gs));
      assert.ok(all.indexOf(k.priv.d) < 0 && !/하늘|바다/.test(all), '비밀 열쇠와 이름은 화면에 나오지 않는다');
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
  });
  say(fails ? '실패 ' + fails + ' / ' + n : '모두 통과 (' + n + ')'); process.exit(fails ? 1 : 0);
})().catch((e) => { say('시험이 멈춤 ' + ((e && e.stack) || e)); process.exit(1); });
process.on('beforeExit', () => { say('끝까지 돌지 않음'); process.exit(1); });
