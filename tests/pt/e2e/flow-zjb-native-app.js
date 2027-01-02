#!/usr/bin/env node
/* ZJB) 설치형 앱(아이폰): 앱을 둘러싼 것들.
 *      처음 열었을 때 자료 옮기는 안내 · 설정의 설치형 앱 줄 · 백업 가져오기 · 마이크 사용 꺼짐 · 앱이 뒤에 있을 때 켜기 · 마이크 고르기 · 수업 중 말로 기록 · 화면 켜 두기 · 공유와 저장 창.
 *      끝으로, 같은 화면을 그냥 브라우저로 열면 지금까지의 녹음(rec.js)이 그대로 돈다 */
'use strict';
const D = require('./data');
require('./lib').flow('zjb-native-app', '설치형 앱: 권한 · 마이크 · 설정 · 공유 · 백업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, bar = () => t.text('#recbar'), IN = { id: 'port-in', label: 'iPhone 마이크', ext: false }, RX = { id: 'port-usb', label: '무선 마이크 RX', ext: true };
  const phone = await require('./native-mock').install(t, { os: 'ios', perm: 'no', notif: 'ask', bat: '', mics: [IN, RX] });
  const NOT_HERE = /화면을 켜|화면이 꺼지면|꺼짐 방지|홈 화면에 추가|주소창|브라우저 설정|크롬|사파리/, body = () => page.evaluate(() => document.querySelector('#app').textContent.replace(/\s+/g, ' '));
  const pic = (sel, name) => page.locator(sel).screenshot({ path: require('path').join(t.out, name + '.png') }).catch(() => { });
  const barHas = (re, ms) => t.wait((s) => new RegExp(s).test((document.querySelector('#recbar') || {}).textContent), re.source, ms || 9000, '녹음 줄 "' + re.source + '"');
  t.script.sttDefault = { text: '벤치프레스 60킬로 10회 3세트' }; t.script.organize = [{ json: D.organize({ summary: [{ text: '벤치프레스를 진행했습니다.', about: ['벤치프레스'] }] }), delay: 1800 }]; t.script.plan = [{ json: D.PLAN }];

  step('처음 열었다: 쓰던 자료를 옮기는 법을 알려 준다');
  await t.go(); await t.loginUI(); await t.onboard(); await t.go('#/');
  ok(/쓰던 자료 가져오기.*백업 파일 내보내기.*백업 파일 가져오기/.test(await t.text('#nat-bring')), '첫 화면의 안내', await t.text('#nat-bring')); await t.shot('1-first');
  await page.locator('#nat-bring a').click(); await t.wait(() => /설치형 앱 1\.0\.0/.test((document.querySelector('#nat-card') || {}).textContent), null, 5000, '설정의 설치형 앱 줄');
  ok(/알림 꺼짐 · 워치 연결됨/.test(await t.text('#nat-card')) && /마이크 사용이 꺼져 있어/.test(await t.text('#nat-card')), '앱 판 · 알림 · 워치 · 꺼진 것이 보인다', await t.text('#nat-card')); await pic('#nat-card', '2-app-row');   // 설정 화면 전체에는 로그인한 계정 이름이 있어 이 줄만 남긴다
  await t.act('natSet', '[data-v="ask"]').click(); await t.wait(() => /알림 허용됨/.test(document.querySelector('#nat-card').textContent) && !document.querySelector('#nat-card [data-v="ask"]'), null, 5000, '알림 허용');
  await t.act('natSet', '[data-v="app"]').click(); await t.until(async () => (await phone.out()).some((x) => x.m === 'settings' && x.what === 'app'), 3000, '폰 설정');
  await phone.hide(true); await phone.set('perm', 'ok'); await phone.jump(4000); await phone.hide(false);
  await t.wait(() => !document.querySelector('#nat-card button') && !/꺼져/.test(document.querySelector('#nat-card').textContent), null, 5000, '돌아오면 줄이 바뀜'); ok(true, '켜고 돌아오면 꺼진 것이 없다');
  await phone.set('watch'); await t.go('#/'); await phone.jump(4000); await t.go('#/settings'); await t.wait(() => /워치 확인 중/.test(document.querySelector('#nat-card').textContent), null, 5000, '폰이 워치가 있는지 아직 모르면 확인 중이라고 한다');
  await phone.set('watch', { pair: true, app: false, seen: 0 }); await t.wait(() => /워치 연결됨\(워치에 앱 없음\)/.test(document.querySelector('#nat-card').textContent), null, 9000, '알게 되면 화면을 그대로 두어도 바뀐다'); await phone.set('watch', { pair: true, app: true, seen: 0 }); ok(true, '워치가 있는지는 폰이 알 때까지 다시 묻는다');
  ok(!NOT_HERE.test(await body()) && /화면을 꺼도 녹음이 이어집니다/.test(await body()), '설정에 브라우저 · 화면 켜 두기 이야기가 없다', (NOT_HERE.exec(await body()) || [''])[0]);
  await t.go('#/help'); ok(!NOT_HERE.test(await body()) && /수업을 시작한 뒤에는 화면을 꺼도 녹음이 이어집니다/.test(await body()) && /보내지 못한 녹음과 수업이 끝난 뒤의 소리는 지워집니다/.test(await body()), '사용법도 그렇다', (NOT_HERE.exec(await body()) || [''])[0]); await t.shot('3-help');

  step('백업 파일을 가져온다');
  const done = D.session17('s_done', 'm_a', at, { entries: [D.entry17('스쿼트', '하체', [[20, 10], [20, 10]])], summary: '하체 위주로 진행했습니다.', confirm: { m: 'trainer', at, by: '박트레이너' } });
  const away = D.session17('s_away', 'm_a', at - D.DAY, { entries: [D.entry17('런지', '하체', [[10, 10]])], confirm: null, seq: 3, sttOk: 2, rec: true, recN: { o: 1920000, end: at - D.DAY + 120000 } });   // 설치형 앱을 쓰는 다른 폰이 아직 소리를 받는 중이던 수업
  const dump = await page.evaluate(async (a) => { const d = await window.NG.DB.exportAll(); Object.assign(d.data, a); Object.assign(d.data.kv.filter((r) => r.key === 'settings')[0].val, { micId: 'web-mic-0123', micLabel: 'USB Audio', segSec: 300 }); return d; },
    { members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) })], sessions: [done, away], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.usedBy(done)] });
  await t.go('#/settings'); await page.setInputFiles('#imp-file', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dump)) });
  await t.sheet(/회원 2명, 수업 2건/); await page.locator('#sheet-root button', { hasText: '가져오기' }).last().click(); await t.wait(() => window.NG.S.members.length === 2, null, 8000, '회원 2명');
  await t.go('#/'); ok(!(await page.locator('#nat-bring').count()), '자료가 들어오면 안내는 사라진다'); eq(await page.evaluate(() => [window.NG.S.set.segSec, window.NG.S.set.micId, window.NG.S.set.micLabel]), [300, '', ''], '설정도 넘어오고, 웹에서 고른 마이크만 자동으로 되돌린다');

  step('마이크 사용이 꺼진 채 수업을 시작한다');
  await phone.set('perm', 'no'); await t.tapStart('m_a'); await t.sheet(/PT 앱의 마이크 사용이 꺼져 있습니다/); await t.shot('4-perm');
  const n0 = (await phone.out()).length; await page.locator('#sheet-root [data-act="natSet"]').click(); await t.until(async () => (await phone.out()).length === n0 + 1, 3000, '폰 설정');
  await phone.hide(true); await phone.set('perm', 'ok'); await phone.jump(5000); await phone.hide(false);
  await t.wait(() => window.NG.Rec.isOn() && !document.querySelector('#sheet-root .gate'), null, 8000, '켜고 돌아오면 저절로 녹음이 켜짐'); const sid = await page.evaluate(() => window.NG.M.live().id); await barHas(/마이크무선 마이크 RX/);
  ok(!NOT_HERE.test(await body()), '수업 화면에도 브라우저 · 화면 켜 두기 이야기가 없다', (NOT_HERE.exec(await body()) || [''])[0]);

  step('마이크를 고르고, 빠졌다가 다시 꽂힌다');
  await t.act('micSheet').click(); await t.sheet(/iPhone 마이크/); ok(!/폰 소음 제거/.test(await t.text('#sheet-root')), '폰이 고른 입력을 그대로 받으므로 소음 제거 스위치는 없다'); await t.shot('5-mics');
  await page.locator('#sheet-root [data-act="micPick"]', { hasText: 'iPhone 마이크' }).click(); await t.until(async () => (await phone.calls('start')).pop().a.mic === 'port-in', 5000, '고른 마이크로 바꿔 달라고 함');
  await page.locator('#sheet-root [data-act="micPick"]', { hasText: '무선 마이크 RX' }).click(); await t.until(async () => (await phone.calls('start')).pop().a.mic === 'port-usb', 5000, '다시 무선 마이크'); await t.closeSheet();
  eq(await page.evaluate(() => window.NG.S.set.micLabel), '무선 마이크 RX', '고른 마이크를 기억한다'); await barHas(/마이크무선 마이크 RX/); await phone.jump(12000); await t.sleep(400);
  await phone.plug([IN]); await barHas(/폰 마이크로 녹음하고 있습니다\. 수신기를 확인하세요\..*마이크iPhone 마이크 고른 마이크 아님/); await phone.plug([IN, RX]); await phone.jump(12000); await barHas(/마이크무선 마이크 RX/); ok(!/고른 마이크 아님|폰 마이크로 녹음/.test(await bar()), '다시 꽂으면 그쪽으로 돌아온다', await bar());

  step('수업 중 말로 기록: 폰이 녹음하고 있는 소리에서 그 시간만큼 쓴다');
  const n1 = (await phone.sent()).length; await t.act('voice').click(); await t.act('voiceMic').click(); await t.wait(() => window.NG.Rec.clipOn(), null, 5000, '말하는 중');
  await t.until(async () => ((await phone.calls('awake')).pop() || { a: {} }).a.on === true, 3000, '말하는 동안에는 화면을 켜 둔다'); await t.sleep(700); await t.act('voiceMic').click(); await t.act('voiceAdd').waitFor({ timeout: 9000 });
  const c = (await phone.sent())[n1]; ok(c && c.rid === sid && c.type === 'audio/mp4' && c.len > 16000 && c.len < 16000 * 9, '폰의 녹음에서 말한 만큼만 보냈다', c);
  await t.act('voiceAdd').click(); await t.wait(() => /벤치프레스/.test(document.querySelector('#entries').textContent), null, 4000, '운동이 들어감'); await t.until(async () => (await phone.calls('awake')).pop().a.on === false, 3000, '다 말하면 풀어 준다'); eq(await phone.gum(), 0, '화면은 마이크를 따로 열지 않았다');

  step('수업을 끝낸다: AI 정리를 기다리는 동안에는 화면을 켜 둔다');
  await phone.jump(11 * 60000); await t.endLesson(); await t.until(async () => (await phone.calls('awake')).pop().a.on === true, 6000, '화면 켜 두기');
  ok(!NOT_HERE.test(await t.text('#ai-card')) && /이 화면을 열어 두세요/.test(await t.text('#ai-card')), '무엇을 하면 되는지 말한다', await t.text('#ai-card')); await phone.drain(sid); await t.waitAi(sid, 'ok', 25000); await t.until(async () => (await phone.calls('awake')).pop().a.on === false, 3000, '다 되면 풀어 준다');

  step('앱이 아직 화면에 나오지 않은 채 수업이 시작된다: 보이면 녹음을 켠다');
  await phone.set('back', true); await t.tapStart('m_b'); await t.sleep(1500); eq([await page.evaluate(() => window.NG.Rec.isOn()), await t.sheetTitle()], [false, ''], '실패로 보지 않고 기다린다');
  await phone.set('back', false); await t.wait(() => window.NG.Rec.isOn(), null, 6000, '저절로 켜짐'); await page.evaluate(() => window.NG.A.cancelLesson()); await t.sheet(/이 수업의 기록과 녹음을 지웁니다/); await page.locator('#sheet-root button', { hasText: '수업 취소' }).last().click(); await t.wait(() => !window.NG.M.live(), null, 9000, '수업 취소');

  step('막 켜서 폰에 아직 소리가 없는 녹음, 폰에서 사라진 녹음: 앱이 다시 열려도 이어서 녹음하고, 잃은 것만 센다');
  const again = async (ms, fn) => { await phone.reopen(ms, fn); await t.until(async () => (await phone.calls('list')).length > 0 && await page.evaluate(() => window.NG.Rec.isOn()), 9000, '폰의 녹음을 살피고 이어서 녹음함'); await t.sleep(300); return t.s(s2); };
  await phone.cut('', 0, 0); const s2 = await t.startLesson('m_b'); await phone.jump(15000); let q = await again(0); eq([q.recN, q.sttLost], [{}, undefined], '막 켠 녹음을 지워진 것으로 보지 않는다');
  await phone.back(); await phone.jump(35000); await phone.drain(s2); q = await t.s(s2); eq([q.tx.length, q.recN.off > 0, q.recN.done], [1, true, undefined], '첫 구간을 받아썼다');
  const mine = Object.assign({}, away, { id: 's_mine' });   // 이 폰에서 녹음했고, 소리를 다 받기 전에 폰이 지운 지난 수업
  await page.evaluate((m) => window.NG.DB.put('sessions', m), mine);
  q = await again(60000, () => page.evaluate((id) => { const d = window.__phone.d; delete d.recs[id]; d.cur = ''; window.__phone.save(); }, s2)); eq([q.sttLost, q.recN.done, q.tx.length], [1, undefined, 1], '사라진 녹음은 잃은 구간으로 한 번 센다');
  await phone.jump(35000); await phone.drain(s2); q = await t.s(s2); eq([q.sttLost, q.tx.length, q.tx[1].at > q.tx[0].at + 60000, (await phone.sent(s2)).map((x) => x.off)], [1, 2, true, [0, 0]], '새 녹음의 첫 구간도 받아썼다');
  q = await t.s('s_away'); eq([q.far, q.sttCut, q.sttLost || 0, q.recN.done, q.updatedAt === away.updatedAt], [1, 1, 0, undefined, true], '다른 폰에서 녹음한 수업은 이 폰에 그 소리가 없어도 잃은 것으로 세지 않는다');
  q = await t.s('s_mine'); eq([q.far, q.sttLost, q.recN.done, q.updatedAt === mine.updatedAt], [undefined, 1, 1, true], '이 폰에서 녹음한 지난 수업은 한 구간을 세되, 고친 수업으로 적지 않는다');
  await page.evaluate(() => window.NG.A.cancelLesson()); await t.sheet(/이 수업의 기록과 녹음을 지웁니다/); await page.locator('#sheet-root button', { hasText: '수업 취소' }).last().click(); await t.wait(() => !window.NG.M.live(), null, 9000, '수업 취소'); await t.until(async () => !(await phone.rec(s2)), 6000, '폰의 녹음을 지움');

  step('공유 창과 저장 창은 폰의 것을 쓴다');
  await page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); } catch (e) { } });
  await t.go('#/review/s_done'); await t.act('share').click(); const sh = await t.until(async () => (await phone.out()).filter((x) => x.m === 'share')[0], 9000, '공유 창');
  ok(/^https?:\/\//.test(sh.url) && sh.text.length > 5, '글과 주소를 넘겼다', [sh.title, sh.url.length]);
  await t.go('#/settings'); await t.act('exportData').click(); const sv = await t.until(async () => (await phone.out()).filter((x) => x.m === 'save')[0], 9000, '저장 창'), back = JSON.parse(Buffer.from(sv.b64, 'base64').toString('utf8'));
  eq([/^pt-수업일지-백업-\d{4}-?\d\d-?\d\d\.json$/.test(sv.name), sv.type, back.app, back.data.members.length], [true, 'application/json', 'ngpt', 2], '백업 파일을 폰의 저장 창에 넘겼다');
  await phone.set('cancel', true); await t.sleep(500); await page.evaluate(() => { document.querySelectorAll('.toast, #toast').forEach((e) => { e.textContent = ''; }); }); await t.act('exportData').click(); await t.sleep(700); ok(!/저장하지 못했습니다/.test(await page.evaluate(() => document.body.textContent)), '그만두면 아무 말도 하지 않는다'); eq(await phone.bug(), '', '폰의 녹음기에서 난 오류가 없다');

  step('같은 화면을 그냥 브라우저로 연다: 지금까지의 녹음이 그대로 돈다');
  await phone.web(true); await t.reload(); eq(await page.evaluate(() => [window.NGNative === undefined, window.NG.Rec.native === undefined, !!window.NG.RecN]), [true, true, true], '다리가 없으면 아무것도 덧씌우지 않는다');
  await t.go('#/settings'); ok(!(await page.locator('#nat-card').count()) && /홈 화면에 추가/.test(await body()) && /이 앱 화면을 켜 둡니다/.test(await body()), '설정의 글도 예전 그대로다');
  await page.evaluate(() => { const g = navigator.mediaDevices.getUserMedia; window.__web = 0; navigator.mediaDevices.getUserMedia = function (x) { if (x && x.audio) window.__web++; return g.apply(navigator.mediaDevices, arguments); }; });
  const s3 = await t.startLesson('m_b'); ok(await page.evaluate(() => window.__web > 0 && !!document.querySelector('#wake-hint') && !/화면을 꺼도/.test(document.querySelector('#recbar').textContent)), '화면이 마이크를 열고, 화면 꺼짐 안내 줄이 있다');
  await t.segAge(1500); const s = await t.s(s3); await t.endLesson(); ok(s.rec && s.recAt > 0 && s.recN === undefined && (await t.s(s3)).recN === undefined, '설치형 앱의 표시가 남지 않는다', [s.rec, s.recN, s.recAt]);
});
