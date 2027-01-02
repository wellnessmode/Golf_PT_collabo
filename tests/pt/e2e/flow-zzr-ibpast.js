#!/usr/bin/env node
/* ZZR) 인바디 PC 에 있는 지난 기록(다른 PC 에서 백업해 가져온 것)이 저절로 들어오는가. PC 쪽은 진짜 프로그램(agent/inbody)이 진짜 모양의 자료 파일(이름·번호·값은 지어낸 것)을 읽어 올린다 ·
 *      예전 프로그램이면 대표 계정에만 알린다 · 새 프로그램이면 이 폰의 회원 것만 올라오고, 번호나 이름이 맞는 회원에게 들어간다 · 이름이 같은 사람이 둘이면 회원 화면에서 고른다 ·
 *      다른 사람의 것이면 뺀다 · 회원을 새로 적으면 그 사람의 것도 온다 · 수백 건이어도 목록은 쉰 건씩 · 앱을 다시 열어도 그대로다 */
'use strict';
const D = require('./data'), C = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), T = path.join(__dirname, '../..');
require('./lib').flow('zzr-ibpast', '인바디 PC 의 지난 기록이 저절로 들어옴', {}, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 30 * D.DAY, P = (n) => '010-0000-' + n;
  t.secrets.names.push('김하나', '이두리', '최세나', '정다섯', '남궁솔', '한여섯', '010-0000-', '0100000');
  const unasked = (p) => t.okNet.push(['/pti/' + p.id + '-w.json', 404]);   // 아직 아무 폰도 적지 않았을 때의 답
  // ---- 인바디 PC ----
  const pcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibpc-')), csv = path.join(pcDir, 'LookinBody120', 'EMR', 'CSV'), db = path.join(pcDir, 'LookinBody120', 'Database', 'LookinBody.mdb');
  fs.mkdirSync(csv, { recursive: true }); fs.mkdirSync(path.dirname(db)); fs.copyFileSync(path.join(T, '../agent/inbody/inbody-agent.js'), path.join(pcDir, 'inbody-agent.js'));
  const A = require(path.join(pcDir, 'inbody-agent.js')), code = A.newPtCode(), pc = A.parsePtCode(code), cfg = { watchDir: csv, dbRoots: [], PT_INBOX: code, R2_WORKER_URL: t.server.base + '/__w', R2_API_KEY: 'pc', branch: '테스트점' }, net = globalThis.fetch;
  globalThis.fetch = (u, o) => net(u, Object.assign({}, o, { headers: Object.assign({ 'x-mock-host': t.hosts.store }, (o || {}).headers) }));
  // 자료 파일의 해를 바꾼다: 마지막 측정(8월 5일)이 늘 한 해 안에 들게
  const d0 = new Date(now + 9 * 3600000), y = d0.getUTCFullYear() - (d0.getUTCMonth() > 7 ? 0 : 1), mdb = zlib.gunzipSync(fs.readFileSync(path.join(T, 'fixtures_lb120_split.mdb.gz')));
  for (const [enc, re] of [['latin1', /2020(?=0[1-8]\d{8})/g], ['utf16le', null]]) { if (re) { const s = mdb.toString(enc); for (const m of s.matchAll(re)) mdb.write(String(y), m.index, enc); } else for (let i = -1, w = Buffer.from('20200', enc); (i = mdb.indexOf(w, i + 1)) >= 0;) mdb.write(String(y), i, enc); }
  const put = (b) => { fs.writeFileSync(db, b); const x = new Date(now - 3600000); fs.utimesSync(db, x, x); }; put(mdb);
  let past = null, clock = now; const say = console.log, work = async () => { past = past || new A.Past(cfg, new A.PtBox(cfg)); clock += 60000; console.log = () => { }; try { await past.step(clock); } finally { console.log = say; } };
  const file = (s) => 'pti/' + pc.id + (s || '') + '.json', open = (s) => { const o = t.server.state.objects.get(file(s)); return o ? A.ptOpen(pc, JSON.parse(o.body), s || '') : null; }, seal = (p, s, o) => t.server.state.objects.set('pti/' + p.id + s + '.json', { ct: 'application/json', body: Buffer.from(JSON.stringify(A.ptSeal(p, o, s))) });
  unasked(pc);
  // ---- 폰 ----
  const quiet = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; }), toast = (re) => t.wait((r) => new RegExp(r).test(((document.querySelector('#toast-root') || {}).textContent || '').replace(/\s+/g, ' ')), re.source, 8000, '알림 ' + re.source), said = () => t.text('#toast-root');
  const get = async () => { await t.go('#/settings'); await quiet(); await t.sleep(460); await t.act('ibFetch').click(); await t.wait(() => (document.querySelector('#toast-root') || {}).textContent, null, 8000, '받은 뒤의 알림'); return said(); };
  const n = (mid) => page.evaluate((x) => window.NG.M.inbodyOf(x).length, mid), all = async () => { const o = {}; for (const k of ['a', 'b', 'c', 'd', 'e']) o[k] = await n('m_' + k); return o; }, tap = async (a, x) => { await t.sleep(460); await t.act(a, x).click(); };
  const card = async () => (await page.evaluate(() => [...document.querySelectorAll('.card')].filter((c) => (c.querySelector('h2') || {}).textContent === '인바디')[0].textContent)).replace(/\s+/g, ' ').slice(5), box = async () => (await page.evaluate(() => { const b = document.querySelector('[data-act="ibFetch"]'); return b ? b.parentNode.textContent : ''; })).replace(/\s+/g, ' ');

  step('예전 프로그램이 도는 PC: 지난 기록은 아직 못 받는다고 대표 계정에만 보인다');
  const seed = { settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), sessions: [], inbody: [], ledger: [D.added('m_a', 10, at), D.added('m_c', 10, at), D.added('m_d', 10, at)],
    members: [D.member17('m_a', '이두리', { phone: P('0002') }), D.member17('m_b', '최세나'), D.member17('m_c', '김하나'), D.member17('m_d', '정다섯', { phone: P('9999') })] };
  const boss = await (async () => { for (const u of t.server.users) { await t.seed(seed, u); await t.go('#/settings'); if (await page.evaluate(() => window.NG.Auth.isAdmin())) return u; } })(), other = t.server.users.filter((u) => u !== boss)[0]; ok(!!boss && !!other, '대표 계정과 트레이너 계정이 있다');
  seal(pc, '', { v: 1, branch: '테스트점', at: new Date().toISOString(), items: [] });
  await page.fill('#ib-code', code); await tap('ibAdd'); await toast(/^연결했습니다\. 로그인한/); ok(/지난 기록은 아직 받지 못합니다\. 그 PC의 인바디 프로그램을 새 파일로 바꾸세요\./.test(await box()), '대표 계정에는 할 일이 보인다', await box());
  eq(open('-w'), null, '받을 사람이 없는 것은 적지 않는다');

  step('새 프로그램으로 바꾸면 1분쯤 뒤에 이 폰의 회원 것만 들어온다');
  await work(); ok(/^새로 넣을 측정이 없습니다\. 지난 기록은 인바디 PC가 켜져 있으면 1분쯤 뒤에 들어옵니다\.$/.test(await get()), '조금 기다리면 온다고 알린다', await said()); eq(Object.keys(open('-w').dev).length, 1, '폰이 회원의 표식을 적어 둔다'); ok(!/이두리|최세나|0000/.test(JSON.stringify(open('-w'))), '적어 둔 것은 이름도 번호도 아니다');
  await work(); eq([open('').hs.n, open('-h').people.map((x) => x.n + x.p.slice(-4)).sort()], [48, ['김하나0001', '김하나0005', '이두리0002', '정다섯0004', '최세나0003']], '회원과 이름이나 번호가 같은 사람의 것만 올린다(남궁솔은 이 폰의 회원이 아니다)');
  ok(/^지난 인바디 16건을 회원 2명에게 넣었습니다\. 이름으로 찾아 넣은 회원: 최세나\.$/.test(await get()), '몇 건이 누구에게 들어갔는지, 이름만 보고 넣은 회원이 누구인지 알린다', await said()); eq(await all(), { a: 8, b: 8, c: 0, d: 0, e: 0 }, '번호가 맞는 이두리와 이름이 맞는 최세나에게 들어간다. 김하나는 둘이고 정다섯은 연락처가 다르다');
  ok(new RegExp('지난 기록 48건\\(' + y + '\\.01~' + y + '\\.08\\)지난 기록 16건이 회원 2명에게|지난 기록 48건\\(' + y + '\\.01~' + y + '\\.08\\).*지난 기록 16건이 회원 2명에게 들어 있습니다\\.').test(await box()), '설정에 그 PC 에 몇 건이 있고 몇 건을 받았는지 보인다', await box()); await quiet(); await t.shot('1-settings');
  eq(await page.evaluate(() => window.NG.S.members.length), 4, '회원이 새로 생기지 않는다'); await t.go('#/'); ok(!/인바디 대기함/.test(await t.text('#app')), '대기함에 쌓이지 않는다');

  step('회원 화면: 이름으로 찾아 넣은 것은 보이고, 다른 사람의 것이면 뺀다');
  await t.go('#/member/m_a'); ok(new RegExp('^첫 측정 ' + y + '?.*체중').test(await card()) && !/이름이 같아|번호 끝자리/.test(await card()), '번호와 이름이 다 맞으면 아무 말도 없다', await card());
  await t.go('#/member/m_b'); ok(/^이름이 같아 넣은 지난 인바디입니다\. 인바디에 넣은 번호는 끝자리가 0003입니다\. 다른 사람 것이면 옮기기첫 측정/.test(await card()), '무엇을 보고 넣었는지 보인다', await card()); await t.shot('2-by-name');
  await tap('ibNo'); await t.sheet(/누구의 인바디입니까.*최세나\(번호 끝자리 0003\) 이름으로 잰 인바디 8건을 옮깁니다.*이 회원 기록에서 빼기/); await t.shot('3-whose'); await page.locator('#sheet-root [data-act="ibNoNew"]').click(); await toast(/이 회원의 기록에서 뺐습니다/);
  eq([await n('m_b'), /지난 인바디/.test(await card()), await page.evaluate(() => window.NG.S.members.length)], [0, false, 4], '빠지고, 다시 묻지 않고, 빈 회원이 생기지 않는다'); await get(); eq(await n('m_b'), 0, '다시 받아도 들어오지 않는다');

  step('누구인지 정하지 못한 것은 그 회원 화면에서 고른다');
  await t.go('#/member/m_c'); ok(/^같은 이름의 지난 인바디가 있습니다번호 끝자리 000[15] · 측정 8건 · 최근 .*다른 사람이 회원에게 넣기같은 이름의 지난 인바디가 있습니다번호 끝자리 000[15] · 측정 8건/.test(await card()), '같은 이름의 두 사람이 다 보인다', await card()); await t.shot('4-two');
  const two = await page.$$eval('.ib-twins .ib-row', (l) => l.map((x) => /끝자리 (\d+)/.exec(x.textContent)[1])); await t.sleep(460); await page.locator('.ib-row', { hasText: '0005' }).locator('[data-act="ibTwin"]').click(); await toast(/김하나 회원에게 지난 인바디 8건을 넣었습니다/);
  eq([two.sort(), await n('m_c'), /있습니다번호/.test(await card())], [['0001', '0005'], 8, false], '고르면 들어가고, 남은 한 사람은 다시 묻지 않는다'); ok(/^골라서 넣은 지난 인바디입니다\. 인바디에 넣은 번호는 끝자리가 0005입니다\. 다른 사람 것이면 옮기기/.test(await card()), '고른 것도 되돌릴 수 있다', await card());
  await t.go('#/member/m_d'); ok(/^같은 이름의 지난 인바디가 있습니다번호 끝자리 0004/.test(await card()), '연락처가 다르면 저절로 넣지 않고 묻는다', await card()); await tap('ibApart'); await toast(/^다른 사람으로 두었습니다\.$/); await get(); await t.go('#/member/m_d'); eq([await n('m_d'), await card()], [0, '인바디 기록이 없습니다.'], '아니라고 하면 다시 묻지 않는다');

  step('회원을 새로 적으면 그 사람의 지난 기록도 온다');
  await t.go('#/members'); await page.locator('header [data-act="memberForm"]').click(); await page.fill('#mf-name', '남궁솔'); await page.fill('#mf-phone', P('0006')); await page.fill('#mf-pack', '20'); await t.sleep(460); await page.locator('#sheet-root [data-act="memberSave"]').click(); await toast(/남궁솔 회원을 추가했습니다/);
  const sol = await page.evaluate(() => window.NG.S.members.filter((m) => m.name === '남궁솔')[0].id); ok(/^새로 넣을 측정이 없습니다\. 지난 기록은 인바디 PC가 켜져 있으면 1분쯤 뒤에 들어옵니다\.$/.test(await get()), '조금 기다리면 온다고 알린다', await said()); ok(/1분쯤 뒤에 회원에게 들어옵니다/.test(await box()), '설정에도 보인다', await box());
  await work(); eq([/^지난 인바디 8건을 남궁솔 회원에게 넣었습니다\.$/.test(await get()), await n(sol)], [true, 8], '한 사람이면 이름을 말한다: ' + await said());

  step('새로 잰 것과 겹쳐도 한 번만 들어간다');
  const last = await page.evaluate((x) => { const r = window.NG.M.inbodyOf(x).slice(-1)[0]; return { date: r.date, time: r.time, w: r.weight, smm: r.smm, bfm: r.fatMass, pbf: r.fatPct, bmi: r.bmi, bmr: r.bmr, vfl: r.visceral, score: r.score }; }, sol), b = open('');
  b.items = [{ k: 'abcd000001', who: { name: '남궁솔', phone: P('0006') }, rec: last }, { k: 'abcd000002', who: { name: '남궁솔', phone: P('0006') }, rec: Object.assign({}, last, { date: new Date(now + 9 * 3600000).toISOString().slice(0, 10), w: 77.7 }) }]; seal(pc, '', b);
  await get(); eq(await n(sol), 9, '같은 측정은 하나로, 오늘 잰 것은 하나 더'); await t.go('#/member/' + sol); ok(/77\.7kg/.test(await card()), '지금 값은 오늘 잰 것이다', await card());

  step('수백 건이어도 목록은 쉰 건씩 보인다');
  const code2 = A.newPtCode(), pc2 = A.parsePtCode(code2), day = (k) => new Date(now - k * 7 * D.DAY + 9 * 3600000).toISOString().slice(0, 10), rows = Array.from({ length: 120 }, (_, k) => [day(k + 1), '09:30', 80 - k % 9, 30, 15, 20, 24, 1500, 6, 75]);
  unasked(pc2); seal(pc2, '', { v: 1, branch: '둘째점', at: new Date().toISOString(), items: [], h: 'aaaabbbbccccdddd', hs: { n: 1300, from: rows[119][0], to: rows[0][0], why: 'lock' }, hw: {} }); seal(pc2, '-h', { v: 1, h: 'aaaabbbbccccdddd', people: [{ n: '정다섯', p: '01000009999', r: rows }] });
  await t.go('#/settings'); await quiet(); await page.fill('#ib-code', code2); await tap('ibAdd'); await toast(/^연결했습니다\. 지난 인바디 120건을 정다섯 회원에게 넣었습니다\. 지난 기록은 인바디 PC가 켜져 있으면 1분쯤 뒤에 들어옵니다\./);
  ok(/둘째점측정 0건 · \d\d:\d\d 받음지난 기록 1,?300건\([\d.]+~[\d.]+\)\. 인바디 PC가 켜져 있으면 1분쯤 뒤에 회원에게 들어옵니다\. 인바디 자료 파일이 비밀번호로 잠겨 있습니다\./.test(await box()), '일부만 읽었으면 그 까닭도 대표 계정에 보인다', await box()); await quiet(); await t.shot('7-settings2');
  await t.go('#/member/m_d'); const lines = () => page.locator('.ib-log .row').count(); eq([await lines(), await page.locator('.xc .xc-dot').count()], [50, 1], '목록은 쉰 건, 그래프는 선과 마지막 점만'); await t.shot('5-many'); await tap('ibAll'); eq([await lines(), await page.locator('[data-act="ibAll"]').count()], [120, 0], '더 보기를 누르면 모두');
  await t.sleep(460); await page.locator('.ib-log .row').nth(3).click(); await t.sheet(/^인바디 수정/); await t.sleep(460); await page.locator('#sheet-root [data-act="inbodyDel"]').click(); await t.sheet(/인바디 기록 삭제/); await t.sleep(460); await page.locator('#sheet-root [data-act="confirmOk"]').click(); await toast(/삭제했습니다/); await get(); eq(await n('m_d'), 119, '지운 지난 기록은 다시 들어오지 않는다');

  step('앱을 다시 열어도 그대로이고, 백업 파일에는 회원에게 넣은 것만 담긴다');
  const before = [await all(), await n(sol)]; await t.sleep(300); await t.reload(); eq([await all(), await n(sol)], before, '다시 열어도 그대로다');
  const dump = await page.evaluate(async () => { const o = await window.NG.DB.exportAll(), x = o.data || o.stores || o; return { ib: (x.inbody || []).length, kv: JSON.stringify(x.kv || []) }; }); eq([dump.ib, /ibPast|000009999/.test(dump.kv)], [Object.values(before[0]).reduce((a, x) => a + x, 0) + before[1], false], '받아 둔 것 자체는 백업 파일에 담지 않는다');

  step('읽지 못한 까닭은 대표 계정에만 보인다');
  fs.rmSync(db); past = null; await work(); const again = async (o, u) => { await t.seed(o, u); await t.go('#/settings'); await t.wait(() => /테스트점측정/.test((document.querySelector('#app') || {}).textContent), null, 8000, '로그인하면 연결 코드가 저절로 들어온다'); return box(); };
  const a1 = await again(Object.assign({}, seed, { ledger: [], members: [D.member17('m_z', '한여섯')] }), other); ok(!/지난 기록/.test(a1.replace(/둘째점.*/, '')), '트레이너 화면에는 할 일이 없는 말을 보이지 않는다', a1);
  const a2 = await again(seed, boss); ok(/테스트점측정 2건 · \d\d:\d\d 받음지난 기록 없음: 그 PC에서 인바디 자료 파일을 찾지 못했습니다\./.test(a2), '대표 계정에는 까닭이 보인다', a2); await quiet(); await t.shot('6-none');
  globalThis.fetch = net;
});
