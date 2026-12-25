#!/usr/bin/env node
/* ZJO) 설치형 앱의 사본: 저장이 되지 않은 채 앱이 꺼졌을 때(저장소는 지워지지 않았다) · 앞의 안내를 보기 전에 또 지워졌을 때 · 되살리는 동안 다른 앱에 갔다 왔을 때 ·
 *      지워진 줄 모르고 백업 파일을 저장하거나 합칠 때 · 하루 넘게 사본을 두지 못할 때 */
'use strict';
require('./lib').flow('zjo-native-unsaved', '설치형 앱: 저장하지 못한 채 꺼졌을 때와 사본을 두지 못할 때', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, x = await require('./keep-lib')(t), { D, phone, at, now, MIN, mem, rows, has, card, soon } = x, HOUR = 60 * MIN;
  const late = async () => ((await page.locator('#nat-late').count()) ? t.text('#nat-late') : ''), clean = (s) => s.replace(/\s+/g, ' ').trim();
  t.secrets.names.push('이회원', '박회원', '최회원'); await t.ctx.route('https://crm.example/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{}' })); t.okNet.push(['https://crm.example/pt/lesson', 503]);
  const sb = D.session17('s_b', 'm_b', at + D.DAY, { summary: '이회원 수업' });
  await x.seed({ members: [mem('m_a', '김회원', { crmId: 'C1' }), mem('m_b', '이회원', { crmId: 'C2', rid: 'rrrrrrrrrrrrrrrrrrrrrr' }), mem('m_c', '박회원')], sessions: [x.s1, sb], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 10, at), D.usedBy(x.s1), D.usedBy(sb)] }); await soon(); await soon(21000);
  // 저장소에 쓰기만 되지 않는다. 앱을 다시 열면 풀린다
  const full = () => page.evaluate(() => { const P = IDBDatabase.prototype, tx = P.transaction; P.transaction = function (s, m) { if (m === 'readwrite') throw new DOMException('시험', 'QuotaExceededError'); return tx.apply(this, arguments); }; });

  step('수업 중에 저장이 되지 않다가 앱이 꺼졌다. 다시 켜면 그사이의 메모·새 회원·확정·지운 것·거둔 동의가 사본에서 돌아오고, 폰에 쌓인 녹음도 모두 글이 된다');
  const s1 = await t.startLesson('m_a'); await phone.jump(5 * MIN); await phone.drain(s1); const n0 = (await t.s(s1)).tx.length; ok(n0 >= 1, '(저장된 글이 있다)', n0); await soon(21000); await full();
  await page.evaluate(([m, s]) => { const M = window.NG.M, S = window.NG.S; S.members.push(m); M.putMember(m); S.sessions.push(s); M.putSession(s); M.confirm(s, 'trainer', null); M.deleteSession('s_1'); M.withdraw(M.member('m_b')); const b = M.member('m_b'); delete b.rid; M.putMember(b); const l = M.live(); l.memo = '오른쪽 무릎 살피기'; M.putSession(l); }, [mem('m_n', '최회원'), D.session17('s_new', 'm_c', now - 2 * HOUR, { status: 'draft', summary: '저장하지 못한 수업' })]);
  await phone.jump(9 * MIN); await soon(21000);
  const d1 = await t.db('sessions'), l1 = d1.find((r) => r.id === s1); eq([(await t.db('members')).length, d1.length, l1.tx.length, l1.memo || ''], [3, 3, n0, ''], '저장소에는 앞의 것만 있다'); await phone.reopen(20000);
  const st = () => page.evaluate((a) => { const M = window.NG.M, b = M.member('m_b'); return { 메모: M.session(a).memo, 상태: M.session(a).status, 회원: window.NG.S.members.map((m) => m.id).sort().join(), 확정: !!(M.session('s_new') || {}).confirm, 남은: M.pack('m_c').remain, 지운수업: !!M.session('s_1'), 동의: !!b.consent, 주소: !!b.rid }; }, s1);
  const want = { 메모: '오른쪽 무릎 살피기', 상태: 'live', 회원: 'm_a,m_b,m_c,m_n', 확정: true, 남은: 9, 지운수업: false, 동의: false, 주소: false };
  await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); eq(await st(), want, '앱이 마지막으로 알던 그대로다'); eq([await rows('members'), (await rows('sessions')).length, (await t.s(s1)).memo], [['m_a', 'm_b', 'm_c', 'm_n'], 3, '오른쪽 무릎 살피기'], '저장소에도 들어갔다');
  await phone.drain(s1); const z = await t.s(s1); ok(z.tx.length >= n0 + 3 && z.tx.length === z.seq && !z.sttLost && !z.gapMs, '저장되지 않던 동안의 녹음도 모두 글이 됐다', [n0, z.tx.length, z.seq, z.sttLost, z.gapMs]); await t.go('#/');
  ok(/저장하지 못했던 내용을 되살렸습니다/.test(await late()) && /회원 2명과 수업 3건의 내용을 되살렸습니다/.test(clean(await late())) && !(await card()), '첫 화면이 알린다(폰이 자료를 지웠다고 하지 않는다)', [await late(), await card()]); await t.shot('1-late');
  await phone.reopen(1000); await t.go('#/'); ok(await late(), '확인하기 전에는 남아 있다'); await t.act('keptOk').click(); await t.until(async () => !(await late()), 3000, '확인하면 사라진다'); await t.reload(); eq([await late(), await st()], ['', want], '다시 켜도 나오지 않고, 자료는 그대로다');
  await t.go('#/lesson/' + s1); await t.endLesson(); await phone.drain(s1); await t.waitAi(s1, 'ok'); await t.go('#/'); await soon(21000);

  step('없어진 것이 있다는 안내를 보기 전에 또 지워졌다: 되살리지 못한 수가 안내에서 빠지지 않는다');
  await phone.fail('keep', 'disk'); await page.evaluate((s) => { window.NG.S.sessions.push(s); return window.NG.M.putSession(s); }, D.session17('s_x', 'm_c', now - 3 * HOUR, { summary: '사본에 들지 못한 수업' })); await soon();
  await x.off(); await x.wipe(); await phone.reopen(1000, () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__phone')); d.fail = {}; localStorage.setItem('__phone', JSON.stringify(d)); })); await t.go('#/'); ok(/사본에도 없던 수업 1건/.test(await card()), '수업 1건', await card());
  await soon(); await soon(31000); await x.dead(1000); ok(/사본에도 없던 수업 1건/.test(await card()), '또 지워진 뒤에도 수업 1건이라고 한다', await card()); await t.act('keptOk').click(); await t.until(async () => !(await card()), 3000, '확인하면 사라진다'); await soon(21000);

  step('사본을 읽는 동안 다른 앱에 갔다 왔고 인터넷도 다시 이어졌다: 보내려고 기다리던 것이 없어지지 않는다');
  await page.evaluate(() => Promise.all([window.NG.DB.kvSet('crm', { url: 'https://crm.example', key: 'test-only' }), window.NG.DB.kvSet('crmOut', { s_new: { body: { event_id: 's_new:1', session_id: 's_new', used: true, member: { crm_id: 'C1', name: '김회원', phone_last4: '' } } } }), window.NG.DB.kvSet('delQ', { rrrrrrrrrrrrrrrrrrrrrr: 1 })])); await soon(21000);
  await phone.set('late', { kept: 1200 }); await x.off(); await x.wipe(); await page.goto(t.app, { waitUntil: 'load' }); await t.wait(() => /사본을 읽고 있습니다|되살리는 중입니다/.test(document.body.textContent), null, 9000, '되살리는 화면');
  await phone.hide(true); await t.sleep(200); await phone.hide(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await t.wait(() => window.NG.S.ready && document.querySelector('#app main.page:not(.boot)'), null, 20000, '첫 화면'); await phone.set('late', {});
  eq(await page.evaluate(async () => { const C = window.NG.CRM; await C.load(); return [C.on(), C.pendingCount(), !!(await window.NG.DB.kvGet('crm')), Object.keys((await window.NG.DB.kvGet('crmOut')) || {})]; }), [true, 1, true, ['s_new']], 'CRM 연결과 보내려던 차감이 그대로 있다'); await t.go('#/'); if (await card()) await t.act('keptOk').click(); await soon(21000);

  step('켜 둔 동안 지워졌고 앱이 아직 모른다: 그때 저장한 백업 파일에도 모든 자료가 있다. 합쳐도 없어졌다고 하지 않는다');
  const cnt = () => page.evaluate(() => { const S = window.NG.S; return [S.members.length, S.sessions.length, S.ledger.length]; }), c0 = await cnt(); await t.go('#/settings'); await x.wipe(); await t.sleep(200); await t.act('exportData').click(); await t.until(async () => (await phone.out()).some((q) => q.m === 'save'), 5000, '폰의 저장 창');
  const f = JSON.parse(Buffer.from((await phone.out()).filter((q) => q.m === 'save').pop().b64, 'base64').toString('utf8')); eq([f.data.members.length, f.data.sessions.length, f.data.ledger.length, (f.data.kv.find((r) => r.key === 'settings') || { val: {} }).val.trainer], c0.concat(['박트레이너']), '파일에 모두 있다');
  await soon(31000); await soon(21000); f.data.members.push(mem('m_z', '정회원')); t.secrets.names.push('정회원'); await x.wipe(); await t.sleep(200);
  await page.setInputFiles('#mrg-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) }); await t.sheet(/백업 파일 합치기/); await t.act('mergeGo').click(); await t.until(async () => (await rows('members')).includes('m_z'), 8000, '합쳐졌다'); await t.sleep(400); await t.go('#/');
  eq([await card(), await cnt(), (await rows('members')).length, (await rows('sessions')).length], ['', [c0[0] + 1, c0[1], c0[2]], c0[0] + 1, c0[1]], '합친 회원까지 모두 있고, 없어진 것이 있다고 하지 않는다');

  step('하루 넘게 사본을 두지 못했다: 첫 화면이 말하고, 거기서 백업 파일을 저장할 수 있다. 다시 되면 사라진다');
  const stale = async () => ((await page.locator('#nat-stale').count()) ? clean(await t.text('#nat-stale')) : ''); await soon(21000); await phone.fail('keep', 'disk'); await page.evaluate(() => window.NG.M.putMember(window.NG.M.member('m_a'))); for (let i = 0; i < 4; i++) await soon(HOUR); eq(await stale(), '', '몇 시간으로는 말하지 않는다'); await soon(21 * HOUR); await soon(MIN);
  ok(/자료의 사본을 두지 못하고 있습니다/.test(await stale()) && /백업 파일을 저장해 두세요/.test(await stale()), '첫 화면이 말한다', await stale()); await t.shot('2-stale'); const o0 = (await phone.out()).length; await t.act('exportData').click(); await t.until(async () => (await phone.out()).length > o0, 5000, '백업 파일 저장'); await phone.fail('keep', ''); await soon(11 * MIN); await soon(); await t.until(async () => !(await stale()), 4000, '사본이 다시 되면 사라진다'); eq(await phone.bug(), '', '폰에 잘못 부탁한 것이 없다');
});
