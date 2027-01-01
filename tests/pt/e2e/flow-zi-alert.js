#!/usr/bin/env node
/* ZI) 녹음 끊김 알림: 켜기(폰에 묻고 서버에 적기) → 수업 중 10초마다 신호 → 화면이 사라지는 순간 무엇보다 먼저 알림 → 돌아와 이어지면 그쳤다고 알림
 *     → 전화로 멈춤 → 알림을 누르면 수업 화면으로 → 앱이 닫혔다 다시 열림 → 수업 끝 → 끄기.
 *     서비스 워커와 뜨는 알림은 진짜다. 폰에서 흉내인 것은 phone.js 머리에 적었다. 진짜 서버 코드와 붙여 보는 것은 flow-hc */
'use strict';
const D = require('./data');
const phone = require('./phone');
const CUT = { title: '녹음이 멈췄습니다', body: '앱을 열고 “녹음 중” 표시를 확인하세요. 마이크 허용을 물으면 허용을 누르세요.' };
const keys = { p256dh: Buffer.from(Array.from({ length: 65 }, (_, i) => (i ? i * 7 & 255 : 4))).toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') };
require('./lib').flow('zi-alert', '녹음 끊김 알림', phone.opt(), async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY;
  const push = (op) => t.requests('pt-push').filter((r) => !op || r.op === op), last = (op) => (push(op).slice(-1)[0] || {}).push || {};
  t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }]; t.script.sttDefault = { text: '벤치프레스 60킬로 10회 3세트' };
  await phone.install(t, keys);

  step('알림 길이 없는 옛 저장 서버: 권하지도 보내지도 않는다');
  t.script.push = false;
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });
  await t.wait(() => window.NG.AI.caps().at, null, 8000, '서버가 할 수 있는 일을 들음');
  eq(await t.text('#alert-home'), '', '오늘 화면에 권하는 칸이 없다');
  await t.go('#/settings'); ok(/아직 쓸 수 없음/.test(await t.text('#alert-card')) && !(await page.$('#alert-card [data-act]')), '설정에는 까닭만 적혀 있다', await t.text('#alert-card'));

  step('새 저장 서버: 오늘 화면에서 한 번 권한다');
  t.script.push = true; await t.go('#/'); await page.evaluate(() => sessionStorage.removeItem('ngpt_caps')); await t.reload();
  await t.wait(() => /녹음이 끊기면 알려 드립니다/.test(document.querySelector('#alert-home').textContent), null, 8000, '권하는 칸'); await t.shot('1-home');
  await t.act('alertLater').click(); eq(await t.text('#alert-home'), '', '나중에를 누르면 사라진다');
  await t.reload(); await t.sleep(300); eq(await t.text('#alert-home'), '', '다시 열어도 권하지 않는다'); eq(push().length, 0, '켜기 전에는 아무것도 보내지 않는다');

  step('설정에서 켠다');
  await t.go('#/settings'); await t.wait(() => document.querySelector('#alert-card [data-act="alertOn"]'), null, 5000, '켜기 버튼'); await t.shot('2-settings-off');
  await page.evaluate(() => { window.__did = []; }); await t.act('alertOn', '').click();
  await t.wait(() => /켜짐/.test(document.querySelector('#alert-card .conn-v').textContent), null, 15000, '켜짐');
  eq(await page.evaluate(() => window.__did.filter((x) => /^ask/.test(x))), ['ask true'], '누른 그 자리에서 폰에 묻는다'); eq(push().map((r) => r.op), ['key', 'sub'], '열쇠를 받고 이 폰을 적는다');
  const s0 = push('sub')[0].push; eq([s0.app, s0.os, /^[0-9a-f]{32}$/.test(s0.dev)], [t.app, 'android', true], '앱 주소와 폰 종류, 무작위 번호');
  eq(await page.evaluate(() => window.NG.ui.swReg.scope), t.app, '이 앱의 서비스 워커에 연결했다'); await t.shot('3-settings-on');

  const P = await phone.connect(t), notes = P.notes, sw = P.sw, lastShown = async () => (await P.shown()).slice(-1)[0]; eq(P.scopes(), [t.app], '피티앤골프 앱의 서비스 워커는 만들지 않는다');
  const deliver = (kind, n) => P.deliver(JSON.stringify({ web_push: 8030, notification: Object.assign({ navigate: t.app + '#rec', lang: 'ko' }, n), kind }));

  step('시험 알림(서버가 그사이 이 폰을 잊었다)');
  t.server.state.push.clear(); const nt = push().length; await t.act('alertTest').click(); await t.until(() => push('test').length > 1, 5000, '시험을 부탁함'); eq([push().slice(nt).map((r) => r.op), last('test').wait], [['test', 'key', 'sub', 'test'], 10], '이 폰을 다시 적고 10초 뒤로 부탁한다'); await t.wait(() => /10초 뒤에 시험 알림을 보냅니다\. 지금 화면을 끄세요\./.test(document.querySelector('#alert-try').textContent), null, 3000, '할 일을 적는다');
  await deliver('test', { title: '시험 알림입니다', body: '수업 중 녹음이 멈추면 이렇게 알려 드립니다.', tag: 'rec-test' });
  eq((await notes()).map((n) => [n.title, n.lang]), [['시험 알림입니다', 'ko']], '화면을 보고 있어도 시험 알림은 뜬 채로 있다');
  await P.tap('rec-test'); eq([await page.evaluate(() => location.hash), (await notes()).length], ['#/settings', 0], '누르면 보던 화면 그대로이고 알림은 사라진다');

  step('수업: 신호가 간다');
  const sid = await t.startLesson('m_a'); eq(await t.text('#alert-bar'), '끊기면 알림: 켜짐', '녹음 줄 아래 한 줄'); ok(/녹음 중/.test(await t.text('#recbar .rec-badge')), '알림이 말하는 “녹음 중” 표시가 있다', await t.text('#recbar .rec-top'));
  await t.until(() => push('beat').length, 5000, '첫 신호'); const run = last('beat').run; await t.shot('4-lesson');
  await t.until(() => push('beat').length > 1, 13000, '두 번째 신호'); const b = push('beat'); ok(b[1].t - b[0].t > 9000 && b[1].t - b[0].t < 12500, '10초 간격', b[1].t - b[0].t); eq(b.map((r) => [r.push.q, r.push.n, r.push.st, r.push.run === run]), [[1, 0, 'rec', true], [2, 0, 'rec', true]], '녹음 중이라고 알린다');

  step('화면이 꺼진다');
  await page.evaluate(() => { window.__did = []; window.__hide(true); }); await t.until(() => push('hid').length, 5000, '끊김을 알림');
  const did = await page.evaluate(() => window.__did); ok(did[0] === 'beacon hid' && did.indexOf('cut') > 0 && did.indexOf('save') > 0 && did.filter((x) => x === 'beacon hid').length === 1, '녹음을 끊고 저장하는 일보다 먼저, 한 번만 나간다', did);
  eq([last('hid').n, last('hid').why, last('hid').run, push('hid')[0].host], [1, 'hide', run, ''], '맡겨 보낸 것(sendBeacon)이 그대로 닿았다');
  await t.sleep(5400); await t.until(async () => (await notes()).length, 4000, '안드로이드에서 앱이 스스로 띄움'); let l = await notes(); eq(l.map((n) => [n.title, n.body, n.tag, n.data.local]), [[CUT.title, CUT.body, 'rec-' + run, true]], '서버와 같은 글과 꼬리표'); const quiet = push().length;
  await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT)); l = await notes(); eq(l.map((n) => [n.title, n.tag, n.data]), [[CUT.title, 'rec-' + run, { kind: 'cut', url: t.app + '#rec' }]], '서버의 알림이 그 자리를 바꾼다(두 개가 되지 않는다)'); eq(await lastShown(), [CUT.title, false, false], '방금 울린 것을 바꿀 때는 다시 울리지 않는다');
  await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT)); eq(await lastShown(), [CUT.title, false, true], '두 번째 알림은 다시 울린다'); eq([push().length, (await notes()).length], [quiet, 1], '숨은 동안에는 신호를 보내지 않는다');

  step('돌아온다');
  const nb = push('beat').length; await page.evaluate(() => window.__hide(false)); await t.until(() => push('back').length, 5000, '이어졌다고 알림'); eq([last('back').n, last('back').run], [1, run], '첫 번째 끊김이 끝났다');
  ok(push('beat').slice(nb).every((r) => r.push.st === 'mute' || r.t >= push('back')[0].t), '그전의 신호는 녹음 중이라고 하지 않는다'); await t.until(async () => !(await notes()).length, 4000, '알림이 치워짐');
  await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT)); await t.until(async () => !(await notes()).length, 3000, '늦게 온 알림이 치워짐'); eq(await lastShown(), [CUT.title, true, false], '늦게 온 알림은 소리 없이 띄웠다가 치운다');

  step('화면은 켜져 있는데 전화가 와서 입력이 꺼진다');
  await page.evaluate(() => window.__call(true)); await t.until(() => push('hid').length > 1, 14000, '멈춘 것을 알림'); eq([last('hid').n, last('hid').why], [2, 'mute'], '두 번째 끊김');
  await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT)); eq((await notes()).length, 1, '화면을 보고 있어도 녹음이 멈춰 있으면 알림을 남긴다'); await t.shot('5-call');
  await page.evaluate(() => window.__call(false)); await t.until(() => push('back').length > 1, 15000, '전화를 끊고 이어짐'); eq(last('back').n, 2, '두 번째 끊김이 끝났다'); await t.until(async () => !(await notes()).length, 4000, '알림이 치워짐');

  step('알림을 누르면 수업 화면으로 간다');
  await t.go('#/settings'); await page.evaluate(() => { window.__mark = 1; window.__hide(true); }); await t.until(() => push('hid').length > 2, 5000, '세 번째 끊김'); await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT));
  await P.tap('rec-' + run); await t.wait((id) => location.hash === '#/lesson/' + id && document.querySelector('#recbar'), sid, 5000, '수업 화면'); eq(await page.evaluate(() => [window.__mark, window.NG.Rec.isOn(), window.NG.Alert._t.run().id]), [1, true, run], '앱을 새로 열지 않았고 녹음도 그대로다');
  await page.evaluate(() => window.__hide(false)); await t.until(() => push('back').length > 2, 5000, '이어짐'); eq(last('back').n, 3, '세 번째 끊김이 끝났다');

  step('앱이 닫혔다가 알림을 눌러 다시 열린다(진짜로 화면을 떠난다)');
  const nh = push('hid').length; await page.evaluate(() => { delete document.hidden; delete document.visibilityState; }); await page.goto(t.base + '/__blank'); await t.until(() => push('hid').length > nh, 5000, '떠나는 순간의 알림'); await t.sleep(300); eq([push('hid').length - nh, last('hid').n, last('hid').why], [1, 4, 'hide'], '한 번만 나간다');
  await deliver('cut', Object.assign({ tag: 'rec-' + run }, CUT)); eq((await notes()).length, 1, '열린 창이 없어도 알림이 뜬다');
  const ne = push('end').length; await page.goto(t.app + '#rec', { waitUntil: 'load' }); await t.wait(() => window.NG && window.NG.Rec && window.NG.Rec.isOn(), null, 15000, '녹음이 이어짐'); eq(await page.evaluate(() => location.hash), '#/lesson/' + sid, '#rec 로 열면 진행 중인 수업으로');
  await t.until(() => last('beat').run !== run, 5000, '새 녹음의 신호'); eq(push('end').slice(ne).map((r) => r.push.run), [run], '앞의 녹음은 끝났다고 알린다'); const run2 = last('beat').run; await t.until(async () => !(await notes()).length, 4000, '앞의 알림이 치워짐');

  // 서비스 워커가 요청을 듣고 있으면 떠나는 화면이 보낸 것은 대답을 기다리다 사라진다: 서버로 보내는 것은 거치지 않아야 한다(sw.js 의 addRoutes)
  ok(await sw().evaluate(() => self.__post) === 0 && push().length > 15, '서버로 보낸 것이 하나도 서비스 워커를 거치지 않았다', await sw().evaluate(() => self.__post));

  step('화면을 꺼도 녹음이 이어지는 폰: 멈췄다고 하지 않고 소리를 지켜본다');
  const SAY = '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다. 허리를 세우고 배에 힘을 주세요. 올라올 때 숨을 내쉽니다. 어깨가 올라가지 않게 내려 두세요. 발바닥 전체로 바닥을 밀어 봅니다.', h0 = push('hid').length;
  t.script.stt = [{ text: SAY, dur: 179 }]; await page.evaluate((s) => { const T = window.NG._t; T.Q.last = 0; return T.enqueue(s, new Blob([new Uint8Array(9000)], { type: 'audio/mp4' }), { at: Date.now() - 180000, ms: 180000, hiddenMs: 180000, mutedMs: 0 }); }, sid);
  await t.wait(() => window.NG.darkOk() > 0, null, 9000, '화면이 꺼진 채 녹음한 3분이 글로 나옴'); await page.evaluate(() => window.__hide(true));
  await t.until(() => push('end').some((r) => r.push.run === run2), 3000, '서버는 쉬게 한다'); await t.sleep(100); const b2 = push('beat').length; await t.sleep(5600); eq([push('hid').length - h0, push('beat').length - b2, (await notes()).length], [0, 0, 0], '멈췄다고 하지 않는다(서버에도, 폰에도)');
  await page.evaluate(() => window.__call(true)); await t.until(() => push('hid').length > h0, 14000, '소리가 끊긴 것은 알린다'); const run3 = last('hid').run; eq([last('hid').n, last('hid').why, run3 !== run2], [1, 'mute', true], '새 이름으로 알리는 첫 끊김');
  await t.until(async () => (await notes()).some((n) => n.tag === 'rec-' + run3 && n.data.local), 8000, '폰도 스스로 띄운다'); await page.evaluate(() => window.__call(false)); await t.until(() => push('end').some((r) => r.push.run === run3), 9000, '이어지면 다시 쉬게 한다'); await t.until(async () => !(await notes()).length, 4000, '알림이 치워짐');
  await page.evaluate(() => document.dispatchEvent(new Event('freeze'))); await t.until(() => push('hid').length > h0 + 1, 3000, '폰이 앱을 재우면 알린다'); eq([last('hid').n, last('hid').why, last('hid').run !== run3], [1, 'hide', true], '재우기 직전에 한 번');
  const k = push('back').length; await page.evaluate(() => window.__hide(false)); await t.until(() => push('back').length > k, 5000, '돌아오면 이어졌다고 알림'); const run4 = last('back').run; await t.until(() => last('beat').run === run4 && last('beat').st === 'rec', 13000, '다시 녹음 중이라는 신호가 간다');

  step('수업을 끝내면 조용해진다');
  await t.endLesson(); await t.until(() => push('end').filter((r) => r.push.run === run4).length === 2, 9000, '끝났다고 알리고, 서버가 들었는지 한 번 더 확인한다'); await t.sleep(300); const n1 = push().length; await page.evaluate(() => { window.__hide(true); window.__hide(false); }); await t.sleep(1500); eq(push().length, n1, '그 뒤로는 아무것도 나가지 않는다');
  await t.go('#rec'); eq([await page.evaluate(() => location.hash), !!(await page.$('#alert-home'))], ['#/', true], '진행 중인 수업이 없을 때 #rec 는 오늘 화면'); eq(await t.text('#alert-home'), '', '켠 폰에는 권하지 않는다');

  step('마지막 알림이 실패했으면 설정에 적는다 · 끈다');
  t.script.pushLast = { st: 410, at: Date.now(), kind: 'cut' }; const ns = push('sub').length; await page.evaluate(() => window.NG.Alert.sync()); eq(push('sub').slice(ns).map((r) => r.push.sub.endpoint.slice(-5)), ['e2e-1', 'e2e-2'], '거절당한 연결은 새로 만들어 적는다'); await t.go('#/settings'); ok(/마지막 알림을 보내지 못했습니다\(/.test(await t.text('#alert-card')), '실패를 적는다', await t.text('#alert-card'));
  await t.folds(false); await page.locator('#alert-card summary').first().click(); await t.act('alertOff').click(); await t.wait(() => /꺼짐/.test(document.querySelector('#alert-card .conn-v').textContent) && document.querySelector('#alert-card [data-act="alertOn"]') && document.querySelector('#alert-card details').open, null, 5000, '꺼짐(펼쳐 둔 설명은 그대로)');
  await t.until(() => push('unsub').length, 5000, '서버에서 지움'); eq(await page.evaluate(() => localStorage.getItem('e2e_sub')), null, '폰의 연결도 지웠다'); await t.shot('6-settings-help');
  eq(await sw().evaluate(async () => { const u = (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname.replace(/.*\//, '')); return ['alert.js', 'badge-96.png'].map((x) => u.indexOf(x) >= 0); }), [true, true], '인터넷이 없어도 열리게 새 파일도 담아 둔다');
});
