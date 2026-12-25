#!/usr/bin/env node
/* ZJD) 설치형 앱: 폰이 이 앱의 자료를 지웠을 때(안드로이드는 빈 공간이 모자라면 웹 저장소를 통째로 지울 수 있다).
 *      사본 만들기 · 지운 회원은 사본에서도 지움 · 꺼진 사이 / 켜 둔 사이 / 수업 중에 지워짐 · 사본이 없거나 읽지 못함 · 백업 가져오기 · 빈 공간 경고 · 그냥 브라우저 */
'use strict';
const D = require('./data');
require('./lib').flow('zjd-native-keep', '설치형 앱: 폰이 지운 자료 되살리기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, MIN = 60000;
  const phone = await require('./native-mock').install(t, { os: 'android' }), cdp = t.ctx.newCDPSession ? await t.ctx.newCDPSession(page) : null;
  // 폰이 하는 것처럼 저장소만 통째로 지운다(localStorage 는 남는다). 크로미움이 아니면 줄을 모두 지우는 것으로 대신한다
  const wipe = () => (cdp ? cdp.send('Storage.clearDataForOrigin', { origin: t.base, storageTypes: 'indexeddb' }) : page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('ngpt_db'); r.onerror = rej; r.onsuccess = () => { const d = r.result, l = [...d.objectStoreNames]; if (!l.length) { d.close(); return res(); } const x = d.transaction(l, 'readwrite'); l.forEach((n) => x.objectStore(n).clear()); x.oncomplete = () => { d.close(); res(); }; x.onerror = rej; }; })));
  const off = () => page.goto(t.base + '/__blank'), tick = (out) => page.evaluate((o) => window.NG._t.kpTick(o), !!out);
  const copy = (n) => page.evaluate((k) => { const v = localStorage.getItem('__keep:' + k); if (v == null) return null; const u = Uint8Array.from(atob(v.slice(v.indexOf(' ') + 1)), (c) => c.charCodeAt(0)); return JSON.parse(new TextDecoder().decode(u)); }, n || 'data');
  const kp = () => page.evaluate(() => JSON.parse(localStorage.getItem('ngpt_keep') || 'null')), ids = (l) => l.map((x) => x.id).sort(), rows = async (s) => ids(await t.db(s));
  const card = async () => (await page.locator('#nat-kept').count()) ? t.text('#nat-kept') : '';
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 6 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 6 }, () => ({ json: D.PLAN }));
  const mem = (id, name) => D.member17(id, name, { consent: D.consent(5, at) }), s1 = D.session17('s_1', 'm_a', at + D.DAY, { summary: '지난 수업', coaching: '등을 곧게 폅니다.' });
  await t.seed({ settings: D.SETTINGS17, members: [mem('m_a', '김회원'), mem('m_b', '이회원'), mem('m_c', '박회원')], sessions: [s1], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 10, at), D.usedBy(s1)], inbody: [{ id: 'i_1', memberId: 'm_a', at, weight: 61.2 }] });

  step('처음 켰다: 사본을 만들고, 자료가 그대로면 다시 만들지 않는다');
  eq(await copy(), null, '아직 사본이 없다'); await tick(); let c = await copy(), k = await kp();
  eq([ids(c.data.members), ids(c.data.sessions), c.data.ledger.length, ids(c.data.inbody)], [['m_a', 'm_b', 'm_c'], ['s_1'], 4, ['i_1']], '모든 자료가 사본에 있다'); eq([k.m, k.s, k.d], [3, 1, 0], '수를 적어 둔다');
  ok(!!k.id && (await page.evaluate(() => window.NG.DB.kvGet('kpId'))) === k.id, '저장소에도 같은 표식이 있다'); eq(await card(), '', '첫 화면에는 아무 말이 없다');
  const n1 = (await phone.calls('keep')).length; await phone.jump(20 * MIN); await tick(); eq((await phone.calls('keep')).length, n1, '바뀐 것이 없으면 만들지 않는다');

  step('다른 주소로 떠나는 참에는 저장소를 읽기 시작하지 않는다(사파리 계열에서는 읽던 채로 얼어붙어 다음 화면이 열리지 않는다)');
  const reads = (leave) => page.evaluate(async (l) => { const D = window.NG.DB, f = D.kvGet; let n = 0; D.kvGet = function () { n++; return f.apply(this, arguments); }; window.dispatchEvent(new Event(l ? 'pagehide' : 'pageshow')); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 300)); delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); D.kvGet = f; return n; }, leave);
  eq(await reads(true), 0, '떠날 때는 읽지 않는다'); ok((await reads(false)) > 0, '화면만 꺼질 때는 사본을 살핀다');

  step('회원을 더하면 10분 뒤에, 지우면 바로 사본도 바뀐다');
  const nid = await t.addMember({ name: '최회원', pack: 5 }); t.secrets.names.push('최회원'); await tick(); eq(ids((await copy()).data.members).length, 4, '앞의 사본이 오래되었으면 바로 담는다');
  const mid2 = await t.addMember({ name: '정회원', pack: 5 }); t.secrets.names.push('정회원'); await tick(); eq(ids((await copy()).data.members).length, 4, '10분 안에는 다시 만들지 않는다'); await phone.jump(11 * MIN); await tick(); eq(ids((await copy()).data.members).length, 5, '10분 뒤에 담는다');
  await page.evaluate((id) => window.NG.M.deleteMember(id), 'm_c'); await tick(); ok(!ids((await copy()).data.members).includes('m_c'), '지운 회원은 사본에서도 바로 지운다', ids((await copy()).data.members));

  step('앱이 꺼진 사이에 폰이 자료를 지웠다: 켜면 저절로 되살아난다');
  const was = { m: await rows('members'), s: await rows('sessions'), l: await rows('ledger'), i: await rows('inbody') };
  await off(); await wipe(); await phone.reopen(0);
  eq([await rows('members'), await rows('sessions'), await rows('ledger'), await rows('inbody')], [was.m, was.s, was.l, was.i], '모두 그대로 돌아왔다(지운 회원은 돌아오지 않는다)');
  ok(/폰이 지운 자료를 되살렸습니다/.test(await card()) && /회원 4명과 수업 1건을 되살렸습니다/.test(await card()) && !/사본에도 없던/.test(await card()), '첫 화면이 알린다', await card()); await t.shot('1-restored');
  eq(await page.evaluate(() => [window.NG.S.set.trainer, window.NG.S.set.onboarded, window.NG.Auth.ok()]), ['박트레이너', true, true], '설정과 로그인도 그대로다');
  ok((await page.evaluate((id) => window.NG.M.pack(id).remain, nid)) === 5 && /최회원/.test((await t.go('#/members'), await t.text('#app'))), '회원 목록에 보인다'); await t.go('#/');
  await t.act('keptOk').click(); await t.until(async () => !(await card()), 3000, '확인하면 사라진다'); await t.reload(); eq(await card(), '', '다시 켜도 나오지 않는다');

  step('사본보다 나중에 적은 것은 없다고 말한다');
  await phone.jump(MIN); await tick(); await t.addMember({ name: '한회원', pack: 5 }); t.secrets.names.push('한회원'); await off(); await wipe(); await phone.reopen(0);
  eq((await rows('members')).length, 4, '사본에 있던 회원만 돌아왔다'); ok(/사본에도 없던 회원 1명은 되살리지 못했습니다/.test(await card()), '없어진 수를 말한다', await card()); await t.act('keptOk').click();

  step('앱을 켜 둔 동안 지워졌다: 쓰던 자료를 저장소에 다시 넣고, 빈 자료로 사본을 덮지 않는다');
  await phone.jump(11 * MIN); await tick(); const live = await rows('members'); await wipe(); await t.sleep(300);
  await page.evaluate((id) => { const m = window.NG.M.member(id); m.goal = '계단을 편하게'; return window.NG.M.putMember(m); }, 'm_a'); await page.evaluate((id) => window.NG.M.deleteMember(id), mid2);
  await tick(); await t.until(async () => (await t.db('members')).length >= 3, 5000, '다시 들어감');
  eq(await rows('members'), live.filter((x) => x !== mid2), '쓰던 회원이 모두 저장소에 있고, 그 사이에 지운 회원은 없다'); eq((await t.db('members')).find((x) => x.id === 'm_a').goal, '계단을 편하게', '방금 고친 것이 남는다');
  c = await copy(); eq(ids(c.data.members), live.filter((x) => x !== mid2), '사본도 같다'); await t.go('#/'); eq(await card(), '', '잃은 것이 없으면 말하지 않는다'); await t.reload(); eq([(await rows('members')).length, await card()], [3, ''], '다시 켜도 그대로다');

  step('수업 중에 앱이 꺼졌고 자료가 지워졌다: 수업이 이어지고 받아쓴 글도 남는다');
  const sid = await t.startLesson('m_a'); await phone.jump(400000); await phone.drain(sid); const n = (await t.s(sid)).tx.length; ok(n >= 2, '받아쓴 글이 있다', n);
  await tick(true); await t.sleep(200); c = await copy('live'); eq([ids(c.data.sessions), c.data.sessions[0].tx.length], [[sid], n], '하고 있는 수업은 1분마다 따로 둔다');
  await off(); await wipe(); await phone.reopen(60000); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.drain(sid);
  let s = await t.s(sid); eq([s.status, new Set(s.tx.map((x) => x.at)).size === s.tx.length, s.gapMs || 0], ['live', true, 0], '수업이 이어지고, 같은 글이 두 번 있지 않다'); ok(s.tx.length >= n, '받아쓴 글이 남아 있다', [n, s.tx.length]);
  await t.endLesson(); await phone.drain(sid); s = await t.s(sid); eq([s.status !== 'live', s.sttLost || 0], [true, 0], '끝까지 담았다'); await t.go('#/'); if (await card()) await t.act('keptOk').click();
  await tick(); ok(ids((await copy()).data.sessions).includes(sid), '끝난 수업은 모든 자료의 사본에 든다'); eq(await copy('live'), null, '수업 중의 사본은 지운다');

  step('자료가 지워졌는데 사본을 읽지 못한다: 빈 앱으로 시작하지 않고, 사본도 건드리지 않는다');
  const keep = await page.evaluate(() => localStorage.getItem('__keep:data')); await phone.fail('kept', 'err'); await off(); await wipe();
  await page.goto(t.app, { waitUntil: 'load' }); await t.wait(() => /자료의 사본을 읽지 못했습니다/.test(document.querySelector('#app').textContent), null, 15000, '알리는 화면'); await t.shot('2-unread');
  ok(!(await page.locator('nav.tabs [data-act], nav.tabs a').first().isVisible().catch(() => false)), '다른 화면으로 갈 수 없다'); await phone.fail('kept', ''); eq(await page.evaluate(() => localStorage.getItem('__keep:data')), keep, '사본은 그대로다');
  await t.act('bootAgain').click(); await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#nat-kept'), null, 15000, '다시 열면 되살아난다'); eq((await rows('members')).length, 3, '모두 돌아왔다'); await t.act('keptOk').click();
  await phone.fail('kept', 'err'); await off(); await wipe(); await page.goto(t.app, { waitUntil: 'load' }); await t.act('keptSkip').waitFor({ timeout: 15000 }); await t.act('keptSkip').click(); await t.sheet(/사본 없이 시작/); await t.act('confirmOk').click();
  await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('[data-act="obStart"]'), null, 15000, '빈 앱으로 시작'); eq((await rows('members')).length, 0, '자료가 없다'); await phone.fail('kept', ''); await t.reload(); eq((await rows('members')).length, 0, '한번 그렇게 정하면 되살리지 않는다');

  step('백업 파일을 가져오면 사본도 그 자료로 바뀐다');
  await t.onboard(); const back = JSON.stringify({ app: 'ngpt', ver: 1, at: new Date(now).toISOString(), data: { members: [mem('m_x', '김회원'), mem('m_y', '이회원')], sessions: [], ledger: [D.added('m_x', 20, at)], inbody: [], kv: [{ key: 'settings', val: D.SETTINGS17 }] } });
  await t.go('#/settings'); await page.setInputFiles('#imp-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(back) }); await t.sheet(/회원 2명/); await t.act('confirmOk').click(); await t.wait(() => /백업을 가져왔습니다/.test(document.body.textContent), null, 5000, '가져옴');
  await tick(); eq(ids((await copy()).data.members), ['m_x', 'm_y'], '사본이 새 자료다'); await t.reload(); eq([await rows('members'), await card()], [['m_x', 'm_y'], ''], '다시 켜도 그대로다');

  step('사본을 두지 못한다(폰이 꽉 찼다): 앱은 그대로 돌고, 앞의 사본이 남는다. 빈 공간을 알린다');
  await phone.set('room', false); await phone.set('free', 1.4e9); await t.addMember({ name: '최회원', pack: 5 }); await phone.jump(11 * MIN); await tick(); eq(ids((await copy()).data.members), ['m_x', 'm_y'], '앞의 사본이 그대로다'); ok((await kp()).d > 0, '다음에 다시 한다');
  await phone.hide(true); await phone.hide(false); await t.go('#/'); await page.waitForSelector('#nat-low'); ok(/1\.4GB/.test(await t.text('#nat-low')) && /3GB/.test(await t.text('#nat-low')), '남은 공간을 말한다', await t.text('#nat-low')); await t.shot('3-low');
  await phone.set('room', true); await phone.set('free', 20e9); await phone.jump(11 * MIN); await tick(); eq(ids((await copy()).data.members).length, 3, '공간이 생기면 다시 둔다'); await phone.hide(true); await phone.hide(false); await t.until(async () => !(await page.locator('#nat-low').count()), 3000, '경고가 사라진다');

  step('그냥 브라우저에서는 아무것도 하지 않는다');
  await phone.web(true); await page.evaluate(() => localStorage.removeItem('ngpt_keep')); await t.reload(); await page.evaluate(() => window.NG._t.kpTick(true)); eq([await kp(), await page.locator('#nat-home').count(), (await rows('members')).length], [null, 0, 3], '사본도 안내도 없다');
});
