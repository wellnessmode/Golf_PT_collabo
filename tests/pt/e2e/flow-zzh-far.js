#!/usr/bin/env node
/* ZZH) 아이폰의 사파리로 하는 대표의 수업과 같은 폰의 홈 화면 앱을, 진짜 워커 코드로 끝에서 끝까지 본다:
 *      홈 화면 앱에서 “승인 요청을 알림으로 받기”만 켜 두었다 → 사파리의 수업을 서버가 지켜본다 → 전화가 와서 소리가 끊기면 알리고, 끊고 나서 이어지면 그것도 알린다 →
 *      화면이 꺼진 사이에 폰이 그 화면을 말없이 닫으면 알린다 → 알림을 누르면 사파리로 가라고 한다 → 다시 열면 이어진다(보고 있으므로 알리지 않는다) → 끝낸 수업은 지켜보지 않는다.
 *      흉내인 것은 휴대폰 회사의 알림 서버(push-lib.js)와, phone.js·safari-tab.js 머리에 적은 것뿐이다 */
'use strict';
const D = require('./data'), P = require('./phones-lib'), phone = require('./phone'), tab = require('./safari-tab'), { sent, keys } = require('./push-lib');
const real = (req, res, u, body, r, storage) => { if (r.route === 'pt-push') { const b = JSON.parse(body.toString('utf8')); r.op = b.op; r.push = b; delete b.t; } return P.real(req, res, u, body, r, storage); };   // 로그인 토큰은 남기지 않는다
require('./lib').flow('zzh-far', '사파리로 하는 수업의 알림이 홈 화면 앱으로 간다', phone.opt({ real }), async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 60 * D.DAY, set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.3' }), push = (op) => t.requests('pt-push').filter((r) => r.op === op), text = (i) => JSON.parse(sent[i].text).notification;
  await tab.install(t); t.secrets.priv.push('test-groq');
  const { boss, bucket } = await P.two(t, { settings: set, sessions: [], members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], ledger: [D.added('m_a', 20, at)] }, { settings: set, sessions: [], members: [], ledger: [] }, false, (b) => phone.install(b, keys), { GROQ_API_KEY: 'test-groq' }, true);

  step('홈 화면 앱: 승인 요청의 알림만 켠다');
  await boss.go('#/counts'); await boss.wait(() => document.querySelector('[data-act="ownOn"]'), null, 9000, '켜는 단추'); await boss.act('ownOn').click(); await boss.until(() => bucket.keys('__live/own/').length, 15000, '서버가 이 기기를 적음'); eq(bucket.keys('__live/sub/').length, 0, '녹음 끊김 알림은 따로 켜지 않았다'); const ph = await phone.connect(boss);

  step('사파리의 수업');
  await t.go('#/settings'); ok(/꺼짐/.test(await t.text('#alert-card .conn-v')), '켜기 전에 물은 답'); await page.evaluate(() => window.__hide(true)); await t.sleep(3500); await page.evaluate(() => window.__hide(false)); await t.wait(() => /켜짐/.test(document.querySelector('#alert-card .conn-v').textContent), null, 6000, '그 앱에서 켜고 돌아오면 안다');
  const sid = await t.startLesson('m_a'); await t.until(() => push('beat').some((r) => r.status === 200), 6000, '첫 신호'); eq([push('beat')[0].push.far, push('beat')[0].push.st], [1, 'rec'], '사파리의 녹음이라고 알린다'); ok(/켜짐/.test(await t.text('#alert-bar')), '수업 화면의 한 줄', await t.text('#alert-bar')); eq(sent.length, 0, '잘 되는 동안에는 알리지 않는다');

  step('전화가 와서 소리가 들어오지 않는다');
  await page.evaluate(() => window.__call(true)); await t.until(() => sent.length, 25000, '멈췄다는 알림'); eq([text(0).title, text(0).navigate, text(0).tag], ['녹음이 멈췄습니다', t.app + '#far', 'far-' + push('beat')[0].push.run], '알림'); ok(/^사파리를 열고/.test(text(0).body), '어디로 가야 하는지', text(0).body);
  await ph.deliver(sent[0].text); await ph.tap(text(0).tag); await boss.sheet(/사파리에서 확인하세요/); eq(await boss.page.evaluate(() => window.NG.S.sessions.length), 0, '이 앱에는 그 수업이 없다');
  await page.evaluate(() => window.__call(false)); await t.until(() => sent.length > 1, 40000, '이어졌다는 알림'); eq([text(1).title, text(1).navigate, await page.evaluate(() => window.NG.Rec.needTap())], ['녹음이 이어지고 있습니다', t.app + '#/', false], '알림');

  step('화면이 꺼진 사이에 폰이 사파리의 화면을 말없이 닫는다');
  const nb = push('beat').length; await page.evaluate(() => window.__hide(true)); await t.until(() => push('beat').length > nb + 1, 25000, '꺼진 화면에서도 신호를 보낸다'); eq(sent.length, 2, '화면을 껐다고 알리지 않는다');
  await page.evaluate(() => { window.__kill = 1; }); await page.goto(t.base + '/__blank'); const t0 = Date.now(); await t.until(() => sent.length > 2, 35000, '신호가 멎었다는 알림'); eq([text(2).title, text(2).navigate], ['녹음이 멈춘 것 같습니다', t.app + '#far'], '알림'); ok(sent[2].at - t0 < 31000, '30초 안에 안다', sent[2].at - t0);

  step('사파리를 다시 연다');
  await page.goto(t.app, { waitUntil: 'load' }); await t.wait(() => window.NG && window.NG.Rec && window.NG.Rec.isOn(), null, 20000, '이어 녹음'); await t.until(() => push('end').some((r) => r.push.run === push('beat')[0].push.run && r.status === 200), 6000, '앞의 녹음은 끝났다고 알린다'); await t.until(() => push('beat').slice(-1)[0].push.run !== push('beat')[0].push.run, 6000, '새 녹음의 신호'); eq((await t.s(sid)).recLog.filter((x) => x.k === 'gone').length, 1, '사라졌던 것이 남는다');

  step('수업을 취소한다');
  await t.go('#/lesson/' + sid); const run = push('beat').slice(-1)[0].push.run; await t.act('lessonMenu').click(); await t.act('cancelLesson').click(); await t.act('confirmOk').click(); await t.until(() => push('end').some((r) => r.push.run === run && r.status === 200), 6000, '그만이라고 알림');
  await t.sleep(4000); eq(sent.map((x) => JSON.parse(x.text).kind), ['cut', 'again', 'lost'], '보낸 알림 셋: 사람이 다시 연 것은 알리지 않는다'); ok(sent.every((x) => !/회원/.test(x.text)), '알림에 회원 이름이 없다');
});
