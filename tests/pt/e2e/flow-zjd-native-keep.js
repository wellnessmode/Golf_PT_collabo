#!/usr/bin/env node
/* ZJD) 설치형 앱: 폰이 이 앱의 자료를 지웠을 때(안드로이드는 빈 공간이 모자라면 웹 저장소를 통째로 지울 수 있다).
 *      사본 만들기 · 지운 회원은 사본에서도 지움 · 꺼진 사이 / 켜 둔 사이 / 수업 중에 지워짐 · 사본이 없거나 읽지 못함 · 백업 가져오기 · 빈 공간 경고 · 그냥 브라우저. 드문 경우는 ZJE */
'use strict';
require('./lib').flow('zjd-native-keep', '설치형 앱: 폰이 지운 자료 되살리기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, x = await require('./keep-lib')(t), { D, phone, now, at, MIN, mem, rows, has, card, soon } = x;
  await x.seed();

  step('처음 켰다: 사본을 만들고, 자료가 그대로면 다시 만들지 않는다');
  await soon(); let c = await x.copy('data'), k = await x.kp();
  eq([x.ids(c.put.members), x.ids(c.put.sessions), c.put.ledger.length, x.ids(c.put.inbody), c.kv.some((r) => r.key === 'settings')], [['m_a', 'm_b', 'm_c'], ['s_1'], 4, ['i_1'], true], '모든 자료가 사본에 있다'); eq([k.m, k.s], [3, 1], '수를 적어 둔다');
  ok(!!k.id && (await page.evaluate(() => window.NG.DB.kvGet('kpId'))) === k.id, '저장소에도 같은 표식이 있다'); eq(await card(), '', '첫 화면에는 아무 말이 없다');
  let n = (await x.kept()).length; await soon(20 * MIN); eq((await x.kept()).length, n, '바뀐 것이 없으면 만들지 않는다');

  step('화면이 꺼질 때는 바뀐 것을 바로 둔다. 다른 주소로 떠나는 참에는 아무것도 하지 않는다(사파리 계열에서는 저장소를 읽던 채로 얼어붙어 다음 화면이 열리지 않는다)');
  const leave = async (gone) => {
    n = (await x.kept()).length;
    const r = await page.evaluate(async (l) => {
      const M = window.NG.M, Dg = window.NG.DB, was = {}; let cnt = 0; await M.putMember(M.member('m_b')); ['kvGet', 'get', 'all', 'keys'].forEach((f) => { was[f] = Dg[f]; Dg[f] = function () { cnt++; return was[f].apply(this, arguments); }; });
      const vis = (h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
      if (l) window.dispatchEvent(new Event('pagehide')); vis(true); await new Promise((q) => setTimeout(q, 500)); const got = cnt; Object.assign(Dg, was); if (l) window.dispatchEvent(new Event('pageshow')); vis(false); return got;
    }, gone);
    return [r, (await x.kept()).slice(n)];
  };
  eq(await leave(true), [0, []], '떠날 때는 읽지도 두지도 않는다'); await soon(); const off = await leave(false); eq(off[1], ['more'], '화면이 꺼지면 바뀐 것만 바로 둔다', off);

  step('회원을 더하면 몇 초 안에, 지우면 바로 사본도 바뀐다');
  const nid = await t.addMember({ name: '최회원', pack: 5 }), mid2 = await t.addMember({ name: '정회원', pack: 5 }); t.secrets.names.push('최회원', '정회원'); await soon();
  eq([(await has('members')).length, (await x.copy('data')).put.members.length], [5, 3], '바뀐 것만 따로 둔다'); ok((await has('members')).includes(nid), '새 회원이 사본에 있다');
  await page.evaluate((id) => window.NG.M.deleteMember(id), 'm_c'); await soon(); ok(!(await has('members')).includes('m_c'), '지운 회원은 바로 빠진다'); await soon(61000);
  ok(!/박회원/.test((await x.raw('data')) + (await x.raw('more'))) && /최회원/.test(await x.raw('data')), '1분 안에 사본 파일 어디에도 남지 않는다');

  step('앱이 꺼진 사이에 폰이 자료를 지웠다: 켜면 저절로 되살아난다');
  const was = { m: await rows('members'), s: await rows('sessions'), l: await rows('ledger'), i: await rows('inbody') }; await x.dead();
  eq([await rows('members'), await rows('sessions'), await rows('ledger'), await rows('inbody')], [was.m, was.s, was.l, was.i], '모두 그대로 돌아왔다(지운 회원은 돌아오지 않는다)');
  ok(/폰이 지운 자료를 되살렸습니다/.test(await card()) && /회원 4명과 수업 1건을 되살렸습니다/.test(await card()) && !/사본에도 없던|읽지 못했습니다|되살리지 못했습니다/.test(await card()), '첫 화면이 알린다', await card()); await t.shot('1-restored');
  eq(await page.evaluate(() => [window.NG.S.set.trainer, window.NG.S.set.onboarded, window.NG.Auth.ok()]), ['박트레이너', true, true], '설정과 로그인도 그대로다');
  ok((await page.evaluate((id) => window.NG.M.pack(id).remain, nid)) === 5 && /최회원/.test((await t.go('#/members'), await t.text('#app'))), '회원 목록에 보인다'); await t.go('#/');
  await t.act('keptOk').click(); await t.until(async () => !(await card()), 3000, '확인하면 사라진다'); await t.reload(); eq(await card(), '', '다시 켜도 나오지 않는다');

  step('사본보다 나중에 적은 것은 없다고 말한다');
  await soon(); await phone.set('room', false); await t.addMember({ name: '한회원', pack: 5 }); t.secrets.names.push('한회원'); await x.off(); await phone.set('room', true); await x.dead();
  eq((await rows('members')).length, 4, '사본에 있던 회원만 돌아왔다'); ok(/사본에도 없던 회원 1명은 되살리지 못했습니다/.test(await card()), '없어진 수를 말한다', await card()); await t.act('keptOk').click();

  step('앱을 켜 둔 동안 지워졌다: 쓰던 자료를 저장소에 다시 넣고, 빈 자료로 사본을 덮지 않는다');
  await soon(11 * MIN); const live = await rows('members'); await x.wipe(); await t.sleep(300);
  await page.evaluate((id) => { const m = window.NG.M.member(id); m.goal = '계단을 편하게'; return window.NG.M.putMember(m); }, 'm_a'); await page.evaluate((id) => window.NG.M.deleteMember(id), mid2);
  await soon(); await t.until(async () => (await t.db('members')).length >= 3, 5000, '다시 들어감');
  eq(await rows('members'), live.filter((i) => i !== mid2), '쓰던 회원이 모두 저장소에 있고, 그 사이에 지운 회원은 없다'); eq((await t.db('members')).find((r) => r.id === 'm_a').goal, '계단을 편하게', '방금 고친 것이 남는다');
  await soon(); eq(await has('members'), live.filter((i) => i !== mid2), '사본도 같다'); await t.go('#/'); eq(await card(), '', '잃은 것이 없으면 말하지 않는다'); await t.reload(); eq([(await rows('members')).length, await card()], [3, ''], '다시 켜도 그대로다');

  step('수업 중에 앱이 꺼졌고 자료가 지워졌다: 수업이 이어지고 받아쓴 글도 남는다');
  const sid = await t.startLesson('m_a'); await soon(); ok((await has('sessions')).includes(sid), '시작한 수업이 바로 사본에 든다'); await phone.jump(400000); await phone.drain(sid); n = (await t.s(sid)).tx.length; ok(n >= 2, '받아쓴 글이 있다', n);
  await soon(21000); eq((await x.all()).sessions[sid].tx.length, n, '받아쓴 글도 20초쯤 뒤에는 사본에 있다');
  await x.off(); await x.wipe(); await phone.reopen(MIN); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.drain(sid);
  let s = await t.s(sid); eq([s.status, new Set(s.tx.map((r) => r.at)).size === s.tx.length, s.gapMs || 0, s.sttLost || 0], ['live', true, 0, 0], '수업이 이어지고, 같은 글이 두 번 있지 않다'); ok(s.tx.length >= n, '받아쓴 글이 남아 있다', [n, s.tx.length]);
  await t.endLesson(); await phone.drain(sid); s = await t.s(sid); eq([s.status !== 'live', s.sttLost || 0], [true, 0], '끝까지 담았다'); await t.go('#/'); if (await card()) await t.act('keptOk').click();
  await soon(11 * MIN); eq((await x.all()).sessions[sid].status, 'draft', '끝난 수업이 사본에 있다');

  step('자료가 지워졌는데 사본을 읽지 못한다: 빈 앱으로 시작하지 않고, 사본도 건드리지 않는다');
  const keep = await x.raw('data'), blank = () => page.goto(t.app, { waitUntil: 'load' }).then(() => t.wait(() => /자료의 사본을 불러오지 못했습니다/.test(document.querySelector('#app').textContent), null, 15000, '알리는 화면'));
  await phone.fail('kept', 'err'); await x.off(); await x.wipe(); await blank(); await t.shot('2-unread');
  ok(!(await page.locator('nav.tabs [data-act], nav.tabs a').first().isVisible().catch(() => false)), '다른 화면으로 갈 수 없다'); await phone.fail('kept', ''); eq((await x.raw('data')) === keep, true, '사본은 그대로다');
  const back1 = () => t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#nat-kept'), null, 15000, '되살아난다'); await t.act('bootAgain').click(); await back1(); eq((await rows('members')).length, 3, '다시 열면 모두 돌아왔다'); await t.act('keptOk').click(); await soon();
  const skip = async () => { await t.act('keptSkip').click(); await t.sheet(/지운 사본은 되돌릴 수 없습니다/); await t.act('confirmOk').click(); };
  await phone.fail('kept', 'err'); await x.off(); await x.wipe(); await blank(); await phone.fail('kept', ''); await skip(); await back1(); eq((await rows('members')).length, 3, '“사본 없이 시작”을 눌러도, 그 사이에 읽을 수 있게 됐으면 지우지 않고 되살린다'); await t.act('keptOk').click(); await soon();
  await phone.fail('kept', 'err'); await x.off(); await x.wipe(); await blank(); await skip();
  await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('[data-act="obStart"]'), null, 15000, '빈 앱으로 시작'); eq((await rows('members')).length, 0, '자료가 없다'); await phone.fail('kept', ''); eq([await x.raw('data'), await x.raw('more')], [null, null], '사본을 지웠다'); await t.reload(); eq((await rows('members')).length, 0, '한번 그렇게 정하면 되살리지 않는다');

  step('백업 파일을 가져오면 사본도 그 자료로 바뀐다');
  await t.onboard(); await soon(); const back = JSON.stringify({ app: 'ngpt', ver: 1, at: new Date(now).toISOString(), data: { members: [mem('m_x', '김회원'), mem('m_y', '이회원')], sessions: [], ledger: [D.added('m_x', 20, at)], inbody: [], kv: [{ key: 'settings', val: D.SETTINGS17 }] } });
  await t.go('#/settings'); await page.setInputFiles('#imp-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(back) }); await t.sheet(/회원 2명/); await t.act('confirmOk').click(); await t.wait(() => /백업을 가져왔습니다/.test(document.body.textContent), null, 5000, '가져옴');
  await soon(); eq([x.ids((await x.copy('data')).put.members), await has('members')], [['m_x', 'm_y'], ['m_x', 'm_y']], '사본이 새 자료다'); await x.dead(); eq(await rows('members'), ['m_x', 'm_y'], '지워져도 새 자료로 되살아난다'); await t.act('keptOk').click();

  step('사본을 두지 못한다(폰이 꽉 찼다): 앱은 그대로 돌고, 앞의 사본이 남는다. 빈 공간을 알린다. 그동안 지운 회원은 되살아나지 않는다');
  await soon(); await phone.set('room', false); await phone.set('free', 1.4e9); await t.addMember({ name: '최회원', pack: 5 }); await page.evaluate(() => window.NG.M.deleteMember('m_y')); await soon(); await soon(11 * MIN); eq(await has('members'), ['m_x', 'm_y'], '앞의 사본이 그대로다');
  await phone.hide(true); await phone.hide(false); await t.go('#/'); await page.waitForSelector('#nat-low'); ok(/1\.4GB/.test(await t.text('#nat-low')) && /3GB/.test(await t.text('#nat-low')), '남은 공간을 말한다', await t.text('#nat-low')); await t.shot('3-low');
  await x.dead(); eq(await rows('members'), ['m_x'], '지운 회원은 사본에 있어도 되살아나지 않는다'); ok(/사본에도 없던 회원 1명/.test(await card()), '새로 더한 회원은 없다고 말한다', await card()); await t.act('keptOk').click();
  await phone.set('room', true); await phone.set('free', 20e9); await t.addMember({ name: '최회원', pack: 5 }); await soon(11 * MIN); eq((await has('members')).length, 2, '공간이 생기면 다시 둔다'); await t.go('#/'); await phone.hide(true); await phone.hide(false); await t.until(async () => !(await page.locator('#nat-low').count()), 3000, '경고가 사라진다');

  step('그냥 브라우저에서는 아무것도 하지 않는다');
  await phone.web(true); await page.evaluate(() => localStorage.removeItem('ngpt_keep')); await t.reload(); await x.tick(); eq([await x.kp(), await page.locator('#nat-home').count(), (await rows('members')).length, await page.evaluate(() => window.NG._t.kp())], [null, 0, 2, null], '사본도 안내도 없다');
});
