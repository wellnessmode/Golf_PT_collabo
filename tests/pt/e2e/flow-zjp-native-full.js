#!/usr/bin/env node
/* ZJP) 설치형 앱: 폰이 꽉 차 저장소에 넣는 것만 되지 않을 때(크롬은 지우는 것은 받는다). 그동안 한 일이 앱이 꺼진 뒤 사본에서 돌아오는가:
 *      확인 취소 · 확정 · 설정 · 서버에서 지울 운동일지 · CRM 에 보낼 차감 · 손으로 적은 글 · 올리지 못한 사진.
 *      처음 켤 때부터 꽉 차 있던 폰에서도 사본은 남는가
 *      사본을 얹는 사이에 인터넷이 이어지고 다른 앱에 갔다 와도, 사본을 세 번 못 읽어도, 켰을 때 폰이 아직 꽉 차 있어도. 끝내 읽지 못하면 그대로 시작하지 않는다 */
'use strict';
require('./lib').flow('zjp-native-full', '설치형 앱: 폰이 꽉 차 넣는 것만 되지 않을 때', { mode: 'scribe' }, async (t) => {
  const { page, eq, ok, step } = t, x = await require('./keep-lib')(t), { D, phone, at, now, mem, soon } = x, RID = 'rrrrrrrrrrrrrrrrrrrrrr', CRM = 'https://crm.example', HOUR = 3600000;
  t.secrets.names.push('이회원', '박회원', '최회원'); t.okNet.push(['/ptr/' + RID + '.json', 'net']);
  // 저장소는 넣기만 거절한다: 앱을 다시 열어도 room(true) 까지 그대로다. CRM 은 이 창이 흉내 낸다: 받은 것을 적어 둔다
  await t.ctx.addInitScript(() => {
    const P = IDBObjectStore.prototype, put = P.put, net = window.fetch; P.put = function () { if (localStorage.getItem('__full')) throw new DOMException('시험', 'QuotaExceededError'); return put.apply(this, arguments); };
    window.fetch = function (u, o) { if (String(u).indexOf('https://crm.example/') !== 0) return net.apply(this, arguments); if (!navigator.onLine) return Promise.reject(new TypeError('Failed to fetch')); const b = JSON.parse(o.body); localStorage.setItem('__crm', JSON.stringify(JSON.parse(localStorage.getItem('__crm') || '[]').concat([[b.session_id, b.used]]))); return Promise.resolve(new Response('{}', { status: 200 })); };
  });
  const crm = () => page.evaluate(() => JSON.parse(localStorage.getItem('__crm') || '[]'));
  const room = (on) => page.evaluate((v) => { if (v) localStorage.removeItem('__full'); else localStorage.setItem('__full', '1'); }, on);
  const sb = D.session17('s_b', 'm_b', at + D.DAY, { summary: '이회원 수업', confirm: { m: 'trainer', at: at + D.DAY + HOUR, by: '박트레이너', consentAt: null, sig: null, led: 1 } }), sc = D.session17('s_c', 'm_c', at + 2 * D.DAY, { summary: '박회원 수업', entries: [D.entry17('런지', '하체', [[10, 10]])] });
  const sw = D.session17('s_w', 'm_a', now - HOUR, { summary: '', status: 'draft', entries: [], tx: [{ q: 1, t: t.secrets.texts[0], at: 60000, dur: 30000 }] }); delete sc.confirm; delete sw.confirm;
  await x.seed({ members: [mem('m_a', '김회원', { crmId: 'C1' }), mem('m_b', '이회원', { crmId: 'C2', rid: RID }), mem('m_c', '박회원', { crmId: 'C3' })], sessions: [x.s1, sb, sc, sw], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 10, at), D.usedBy(x.s1), D.usedBy(sb)] });
  await page.evaluate((u) => window.NG.CRM.setConf(u, 'test-only'), CRM); await soon(); await soon(21000);
  const st = () => page.evaluate(async () => {
    const N = window.NG, M = N.M, b = M.member('m_b'), w = M.session('s_w'), q = M.session('s_b'), c = M.session('s_c'), use = (id) => N.S.ledger.filter((l) => l.sessionId === id).length; await N.CRM.load();
    return { 취소한확인: !!q.confirm, 취소한차감: use('s_b'), 이회원남은: M.pack('m_b').remain, 확정: !!c.confirm, 확정차감: use('s_c'), 박회원남은: M.pack('m_c').remain, 수업시간: N.S.set.lessonMin, 동의: !!b.consent, 주소: !!b.rid, 메모: w.memo || '', 운동: (w.entries || []).map((e) => e.name + ' ' + e.sets.length).join() };
  });
  const media = (id) => page.evaluate((i) => [].concat(...window.NG.M.session(i).entries.map((e) => (e.media || []).map((m) => (m.up ? '올라감' : m.bad ? '못 올림' : '올리는 중')))).join(), id);
  const photo = (id) => page.evaluate((i) => { const M = window.NG.M, Media = window.NG.Media, s = M.session(i), e = s.entries[0], blob = new Blob([new Uint8Array(30000)], { type: 'image/jpeg' }), k = Media.keyFor(M.member(s.memberId), s.id, e.id, blob.type); (e.media = e.media || []).push({ k, t: 'p', at: Date.now(), up: 0 }); M.putSession(s); return Media.enqueue(k, blob); }, id);
  const dels = () => t.requests().filter((r) => r.method === 'DELETE' && r.path.includes(RID)).length, late = async () => ((await page.locator('#nat-late').count()) ? t.text('#nat-late') : '');
  const start = async (when) => { await page.goto(t.app, { waitUntil: 'load' }); if (when) { await t.wait(() => window.NG && window.NG.S && window.NG.S.sessions && window.NG.S.sessions.length && !window.NG.S.ready, null, 9000, '저장소를 읽었고 아직 사본을 얹기 전'); await when(); } await t.wait(() => window.NG.S.ready && document.querySelector('#app main.page:not(.boot)'), null, 25000, '첫 화면'); };

  step('폰이 꽉 찼고 인터넷도 없다: 확인 취소, 확정, 설정, 동의 철회와 주소 끄기, 손으로 적은 일지, 사진. 저장소에는 하나도 들어가지 않는다');
  await room(false); await t.ctx.setOffline(true); await t.go('#/review/s_b'); await t.act('unconfirm').click(); await page.locator('#sheet-root .btn', { hasText: '확인 취소' }).last().click(); await t.until(async () => !(await st()).취소한확인, 4000, '확인 취소');
  await page.evaluate(async (e) => { const N = window.NG, M = N.M, b = M.member('m_b'), w = M.session('s_w'); N.S.set.lessonMin = 60; M.saveSet(); M.withdraw(b); await N.Live.off(b); M.confirm(M.session('s_c'), 'trainer', null); w.memo = '오른쪽 무릎 살피기'; w.entries = [e]; M.putSession(w); }, D.entry17('스쿼트', '하체', [[60, 10], [60, 10]]));
  await photo('s_c'); const want = { 취소한확인: false, 취소한차감: 0, 이회원남은: 20, 확정: true, 확정차감: 1, 박회원남은: 9, 수업시간: 60, 동의: false, 주소: false, 메모: '오른쪽 무릎 살피기', 운동: '스쿼트 2' }; eq(await st(), want, '화면에는 모두 되어 있다'); await soon(); await soon(21000);
  const db = await t.db('sessions'), row = (l, id) => l.find((r) => r.id === id); eq([!!row(db, 's_b').confirm, !!row(db, 's_c').confirm, row(db, 's_w').memo || '', (await t.db('ledger')).filter((l) => l.sessionId === 's_b').length], [true, false, '', 0], '저장소: 넣은 것은 없고 지운 차감 줄만 없다');

  step('앱이 꺼졌다가 켜졌다. 폰은 아직 꽉 차 있고 사본을 세 번 읽지 못한다. 그 사이에 다른 앱에 갔다 왔고 인터넷이 이어졌다: 모두 그대로다');
  await page.goto('about:blank'); await t.ctx.setOffline(false); await x.off(); await phone.fail('kept', 'err', 3); await phone.set('late', { kept: 500 }); await phone.jump(20000);
  await start(async () => { await phone.hide(true); await t.sleep(200); await phone.hide(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); }); await phone.set('late', {}); eq(await st(), want, '앱이 마지막으로 알던 그대로다');
  ok(/회원 1명과 수업 3건의 내용을 되살렸습니다/.test(await late()) && /올리지 못한 사진·영상 1개는 되살리지 못했습니다/.test(await late()), '무엇을 되살렸고 무엇을 잃었는지 말한다', await late()); eq(await media('s_c'), '못 올림', '잃은 사진을 올리는 중이라고 하지 않는다'); await t.shot('1-late');
  await t.until(() => dels() > 0, 8000, '끈 운동일지를 서버에서 지운다'); await t.until(async () => { const l = (await crm()).map((c) => c[0]); return l.includes('s_b') && l.includes('s_c'); }, 8000, 'CRM 에 두 수업의 차감을 알린다'); const last = {}; (await crm()).forEach((c) => { last[c[0]] = c[1]; }); eq(last, { s_b: false, s_c: true }, '취소한 것은 취소로, 확정한 것은 차감으로');
  await photo('s_w'); await t.until(async () => (await media('s_w')) === '올라감', 8000, '폰이 꽉 차 있어도 새로 찍은 사진은 올라간다'); await soon(); await soon(21000);

  step('자리가 났다: 밀린 것이 모두 저장소에 들어가고, 다시 켜도 그대로이며 앞의 사본을 다시 얹지 않는다');
  await room(true); await t.wait(() => !window.NG.DB.failing, null, 20000, '밀린 것이 저장됐다'); await t.act('keptOk').click(); await t.until(async () => !(await late()), 3000, '안내를 확인했다'); await soon(); await soon(31000); await phone.reopen(1000); await t.go('#/'); eq([await st(), await late(), await media('s_w'), await media('s_c')], [want, '', '올라감', '못 올림'], '그대로다');
  const d2 = await t.db('sessions'); eq([!!row(d2, 's_b').confirm, !!row(d2, 's_c').confirm, row(d2, 's_w').memo, (await t.db('ledger')).map((l) => l.sessionId).filter((i) => i === 's_b' || i === 's_c'), (await t.db('kv')).find((r) => r.key === 'settings').val.lessonMin], [false, true, '오른쪽 무릎 살피기', ['s_c'], 60], '저장소에도 있다');

  step('또 꽉 찬 채 꺼졌는데 이번에는 사본을 끝내 읽지 못한다: 그대로 시작하지 않고 묻는다. 읽을 수 있게 되면 모두 돌아온다');
  const add = (m) => page.evaluate((r) => { window.NG.S.members.push(r); window.NG.M.putMember(r); }, m), names = () => page.evaluate(() => window.NG.S.members.map((m) => m.id).sort()), app = () => t.text('#app main'); await room(false); await add(mem('m_d', '최회원')); await soon(); await soon(21000); await x.off(); await room(true); await phone.fail('kept', 'err');
  const stuck = async () => { await page.goto(t.app, { waitUntil: 'load' }); await t.act('bootAgain').waitFor({ timeout: 20000 }); }; await stuck(); ok(/지난번에 폰이 마지막 내용을 저장하지 못한 채 앱이 꺼졌습니다/.test(await app()) && !/저장소에 이 앱의 자료가 없습니다/.test(await app()), '까닭을 바르게 말한다', await app()); await t.shot('2-unread');
  await t.act('keptSkip').click(); await t.sheet(/마지막 내용 없이 시작/); await phone.fail('kept', ''); await page.locator('#sheet-root .btn', { hasText: '시작' }).last().click(); await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#app main.page:not(.boot)') && !document.querySelector('[data-act="keptSkip"]'), null, 20000, '다시 열렸다'); eq(await names(), ['m_a', 'm_b', 'm_c', 'm_d'], '그 사이에 읽을 수 있게 됐으면 지우지 않고 되살린다');
  await room(false); await add(mem('m_e', '최회원')); await soon(); await soon(21000); await x.off(); await room(true); await phone.fail('kept', 'err'); await stuck(); await t.act('keptSkip').click(); await t.sheet(/마지막 내용 없이 시작/); await page.locator('#sheet-root .btn', { hasText: '시작' }).last().click(); await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#app main.page:not(.boot)') && !document.querySelector('[data-act="keptSkip"]'), null, 20000, '다시 열렸다');
  eq([await names(), await st()], [['m_a', 'm_b', 'm_c', 'm_d'], want], '저장되어 있던 것으로 시작한다'); await phone.fail('kept', ''); await soon(); await soon(21000); eq(await x.has('members'), ['m_a', 'm_b', 'm_c', 'm_d'], '사본도 그것으로 새로 뜬다');

  step('처음 쓰는 앱인데 폰이 이미 꽉 차 있다: 그래도 사본은 남는다. 아직 꽉 차 있으면 빈 앱으로 시작하지 않고, 자리를 내면 돌아온다');
  await x.off(); await x.wipe(); await page.evaluate(() => ['ngpt_keep', '__keep:data', '__keep:more'].forEach((k) => localStorage.removeItem(k))); await room(false); await start(); await t.onboard(); const first = await t.addMember({ name: '김회원', pack: 20 }); await soon(); await soon(21000); eq([await names(), (await t.db('members')).length, await x.has('members')], [[first], 0, [first]], '저장소에는 없고 사본에는 있다');
  await x.off(); await stuck(); ok(/사본은 그대로 있는데, 저장소에 다시 넣지 못했습니다/.test(await app()) && /폰의 빈 공간을 1GB 넘게 비운 뒤/.test(await app()), '사본은 온전하고 무엇을 해야 하는지 말한다', await app()); eq(await t.act('keptSkip').count(), 0, '온전한 사본을 버리는 단추는 없다'); await t.shot('3-none');
  await x.off(); await room(true); await start(); eq([await names(), (await t.db('members')).length], [[first], 1], '돌아왔고 저장됐다'); ok(/회원 1명/.test(await x.card()), '되살렸다고 말한다', await x.card()); eq(await phone.bug(), '', '폰에 잘못 부탁한 것이 없다');
});
