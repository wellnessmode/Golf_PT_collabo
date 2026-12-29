#!/usr/bin/env node
/* ZZB) 대표에게 온 요청은 앱을 열지 않아도 알림으로 간다. 폰 두 대와 진짜 워커 코드로 끝에서 끝까지 본다:
 *      대표의 첫 화면에서 켜기 → 시험 알림 → 앱을 닫음 → 선생님이 승인을 요청 → 서버가 보낸 것이 폰에 뜸 → 누르면 승인 화면 → 승인 → 선생님 폰에서 바뀜 ·
 *      앱을 열어 두었으면 화면도 바로 새로 그려짐 · 로그아웃하거나 끄면 더 가지 않음 · 선생님 폰에는 이 칸이 없고, 알림에 회원 이름이 들어가지 않음.
 *      흉내인 것은 휴대폰 회사의 알림 서버(push-lib.js)와 phone.js 머리에 적은 것뿐이다 */
'use strict';
const D = require('./data'), P = require('./phones-lib'), phone = require('./phone'), { sent, keys } = require('./push-lib');
require('./lib').flow('zzb-owner-alert', '대표에게 온 요청 알림', phone.opt({ real: P.real }), async (t) => {
  const { ok, eq, step } = t, now = Date.now(), at = now - 60 * D.DAY, row = (id, mid, type, qty) => ({ id, memberId: mid, type, qty, note: '', at });
  t.secrets.names.push('박회원', '최회원'); t.script.swPass = true;
  const set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.1' });
  const { boss, hide, open, bucket } = await P.two(t, { settings: set, sessions: [], members: [D.member17('m_a', '김회원'), D.member17('m_b', '박회원'), D.member17('m_c', '이회원')], ledger: [D.added('m_a', 30, at), row('l_p', 'm_a', 'prior', -13), D.added('m_b', 20, at), D.added('m_c', 20, at)] },
    { settings: set, sessions: [], members: [D.member17('m_z', '최회원')], ledger: [D.added('m_z', 10, at)] }, false, (b) => phone.install(b, keys));
  const mine = () => bucket.keys('__live/own/'), pushes = () => t.requests('pt-push'), B = boss.page;
  const form = async (mid, used) => { await t.go('#/'); await t.go('#/member/' + mid); await t.act('countForm').click(); await t.page.waitForSelector('#nf-used'); await t.page.fill('#nf-used', String(used)); await t.page.fill('#nf-why', '종이 일지와 맞춤'); await t.quiet(); await t.sheetAct('countSave').click(); await t.toast(/승인 요청을 보냈습니다/); };

  step('대표의 첫 화면에서 한 번 권한다. 선생님 폰에는 없다');
  await boss.wait(() => document.querySelector('#alert-ohome [data-act="ownOn"]'), null, 9000, '권하는 칸'); ok(/^승인 요청을 알림으로 받기.*앱을 열지 않아도 알림이 오고/.test(await boss.see('#alert-ohome')), '글', await boss.see('#alert-ohome')); eq(await boss.see('#alert-home'), '', '녹음 끊김 알림의 권유는 겹치지 않는다'); await boss.shot('1-home');
  await t.wait(() => window.NG.Cnt.ready(), null, 8000, '서버에 승인 길이 있다'); await t.sync(); eq([await t.see('#alert-ohome'), mine().length], ['', 0], '선생님의 첫 화면에는 없다'); await t.go('#/settings'); eq([await t.page.locator('#alert-own, #alert-oline').count(), /요청 알림/.test(await t.see('#app'))], [0, false], '선생님의 설정에도 없다');

  step('켠다');
  await boss.act('ownOn').click(); await boss.wait(() => /요청 알림을 켰습니다/.test(document.querySelector('#alert-ohome').textContent), null, 15000, '켜짐'); eq([mine().length, bucket.keys('__live/sub/').length], [1, 0], '서버가 이 기기를 요청 알림에만 적었다'); await boss.shot('2-on');
  const ph = await phone.connect(boss);
  step('시험 알림을 보내고 누른다');
  await boss.act('ownTest').click(); await boss.wait(() => /지금 화면을 끄세요/.test(document.querySelector('#alert-ohome').textContent), null, 6000, '서버가 맡음'); await t.until(() => sent.length, 13000, '시험 알림'); await ph.deliver(sent[0].text);
  let n = (await ph.notes())[0]; eq([n.title, n.tag, n.data], ['시험 알림입니다', 'own-test', { kind: 'test', url: t.app + '#/counts' }], '뜬 알림'); await ph.tap('own-test'); await boss.wait(() => location.hash === '#/counts' && document.querySelector('#alert-own'), null, 6000, '승인 화면');
  await boss.wait(() => /알림을 받는 기기1대/.test(document.querySelector('#alert-own').textContent), null, 6000, '받는 기기 한 대'); ok(/이 기기켜짐.*시험 알림이 왔습니다/.test(await boss.see('#alert-own')), '횟수 관리의 칸: 받아서 눌렀으면 왔다고 적는다', await boss.see('#alert-own')); eq((await ph.notes()).length, 0, '누른 알림은 사라졌다'); await boss.shot('3-card');

  step('앱을 닫아 두었는데 선생님이 요청한다');
  await B.goto(t.base + '/__blank'); const k0 = sent.length; await form('m_a', 21); await t.until(() => sent.length > k0, 9000, '서버가 알림을 보냄');
  const s1 = sent[k0], m1 = JSON.parse(s1.text); eq([s1.enc, s1.by.ok, s1.topic, s1.ttl > 86400], ['aes128gcm', true, 'own-cnt', true], '잠그고 서명해서, 폰이 꺼져 있어도 이틀 동안 기다린다'); eq([m1.notification.title, hide(m1.notification.body), m1.notification.navigate, m1.web_push], ['횟수 승인 요청', '선생님 선생님이 요청했습니다. 누르면 승인 화면이 열립니다.', t.app + '#/counts', 8030], '알림의 글과 열리는 화면');
  await ph.deliver(s1.text); n = (await ph.notes())[0]; eq([n.title, n.tag, n.data.url], ['횟수 승인 요청', 'own-cnt', t.app + '#/counts'], '열린 창이 없어도 뜬다');
  await form('m_b', 7); await t.until(() => sent.length > k0 + 1, 9000, '두 번째 요청'); await ph.deliver(sent[k0 + 1].text); eq([(await ph.notes()).map((x) => [x.title, x.tag]), (await ph.shown()).slice(-1)[0]], [[['횟수 승인 요청 2건', 'own-cnt']], ['횟수 승인 요청 2건', true, false]], '열어 보기 전에 또 온 것은 건수만 바꾸고 다시 울리지 않는다');

  step('알림을 누르면 승인 화면이 열리고, 승인하면 선생님 폰에서 바뀐다');
  await B.goto(n.data.url, { waitUntil: 'load' }); await boss.wait(() => document.querySelectorAll('#cnt-req .cq').length === 2, null, 12000, '승인 화면에 요청 둘'); ok(/김회원.*전체 30회|김회원.*진행 13회 → 21회/.test(await boss.see('#cnt-req')), '요청', await boss.see('#cnt-req')); await t.until(async () => !(await ph.notes()).length, 5000, '떠 있던 알림은 치워진다'); await boss.shot('4-counts');
  await boss.act('cntYes').click(); await boss.wait(() => /승인했습니다/.test(document.querySelector('#cnt-req').textContent), null, 9000, '승인'); const mid = open().req.filter((x) => x.st === 'ok')[0].mk, used = () => t.page.evaluate((m) => window.NG.M.pack(m).used, mid), was = await used(); await t.sync(); eq([was, await used()], mid === 'm_a' ? [13, 21] : [0, 7], '선생님 폰의 횟수가 바뀜');

  step('앱을 열어 두었으면 화면도 바로 바뀐다');
  await boss.go('#/log'); const k1 = sent.length; await form('m_c', 3); await t.until(() => sent.length > k1, 9000, '세 번째 요청'); eq(JSON.parse(sent[k1].text).notification.title, '횟수 승인 요청 2건', '아직 답하지 않은 것까지 센다'); await ph.deliver(sent[k1].text); await boss.wait(() => window.NG.Cnt.all().filter((x) => x.st === 'wait').length === 2, null, 6000, '몇 분을 기다리지 않고 요청을 새로 받음');
  await B.evaluate(() => { window.__mark = 1; }); await ph.tap('own-cnt'); await boss.wait(() => location.hash === '#/counts' && /이회원/.test((document.querySelector('#cnt-req') || {}).textContent || ''), null, 6000, '승인 화면'); eq(await B.evaluate(() => window.__mark), 1, '앱을 새로 열지 않았다');
  await boss.act('cntAll').click(); await boss.sheetAct('confirmOk').click(); await boss.wait(() => !window.NG.Cnt.all().some((x) => x.st === 'wait'), null, 9000, '모두 승인'); eq((await ph.notes()).length, 0, '남은 알림이 없다');

  step('로그아웃하면 가지 않고, 대표로 다시 로그인하면 이어진다. 끄면 끝난다');
  const who = await B.evaluate(() => window.NG.Auth.user()); await boss.go('#/settings'); ok(/요청 알림: 이 기기에서 받습니다/.test(await boss.see('#cnt-card')), '설정의 한 줄', await boss.see('#cnt-card')); await boss.act('logout').click(); await boss.sheetAct('confirmOk').click(); await t.until(() => !mine().length, 6000, '등록이 지워짐');
  await boss.login(who); await boss.reload(); await t.until(() => mine().length === 1, 9000, '저절로 다시 적힘'); await boss.go('#/counts'); await boss.act('ownOff').click(); await boss.wait(() => /꺼짐/.test(document.querySelector('#alert-own').textContent), null, 6000, '꺼짐'); await t.until(() => !mine().length, 6000, '서버에서도 지워짐');
  const k2 = sent.length; await form('m_b', 9); await t.until(() => open().req.some((x) => x.mk === 'm_b' && x.st === 'wait' && x.to.u === 9), 9000, '요청은 닿았다'); await t.sleep(1200); eq(sent.length, k2, '끈 뒤에는 보내지 않는다'); await boss.go('#/'); await boss.sync(); await boss.sleep(200); eq(await boss.see('#alert-ohome'), '', '끈 사람에게 첫 화면에서 또 권하지 않는다');
  ok(sent.every((x) => !/회원/.test(x.text)) && pushes().length > 4, '알림에 회원 이름이 없다', sent.map((x) => hide(x.text)));
});
