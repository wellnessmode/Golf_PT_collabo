#!/usr/bin/env node
/* ZJS) 설치형 앱(갤럭시): 화면이 하는 말이 폰의 녹음기와 같다.
 *      소리가 안 들어오는 채로 화면을 껐다 켬 · 통화하고 옴 · 송신기를 껐다 켬
 *      글을 적는 중 · 창을 연 중 · 단추를 누르는 중에 녹음기가 꺼짐 · 잠근 사이에 꺼진 녹음기를 앱이 스스로 다시 켬 */
'use strict';
const D = require('./data');
require('./lib').flow('zjs-native-say', '설치형 앱: 화면의 말이 녹음기와 같다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, bar = () => t.text('#recbar'), note = () => t.text('#toast-root'), PAIN = '#app [data-inp="sfield"][data-f="pain"]';
  const phone = await require('./native-mock').install(t, { os: 'android' });
  const barHas = (re, ms) => t.wait((s) => new RegExp(s).test((document.querySelector('#recbar') || {}).textContent), re.source, ms || 9000, '녹음 칸 "' + re.source + '"');
  const y = () => page.evaluate(() => Math.round(window.scrollY)), low = async () => { await page.evaluate(() => window.scrollTo(0, 99999)); await t.sleep(150); return y(); };
  const top = (why) => t.wait(() => window.scrollY === 0 && /녹음이 꺼졌습니다/.test(document.querySelector('#recbar').textContent), null, 4000, why);
  const on = async () => { await t.act('recToggle', '[data-v="on"]').click(); await barHas(/녹음 중/); await page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; }); };
  // 무음 10초: 처음 한 번 듣게 한 뒤 시계를 민다
  const quiet = async () => { await t.sleep(1300); await phone.jump(9500); await barHas(/소리 없음/); };
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], ledger: [D.added('m_a', 20, at)], sessions: [] });
  await t.startLesson('m_a'); await barHas(/녹음 중/);

  step('소리가 들어오지 않는 채로 화면을 껐다 켰다: 켠 그때부터 “소리 없음”이다');
  await phone.scene('dead'); await quiet(); ok(/눌러서 마이크 다시 잡기/.test(await bar()), '누를 것이 있다', await bar()); await phone.hide(true); await t.sleep(4500);
  await page.evaluate(() => { const l = window.__l = []; window.__li = setInterval(() => l.push(document.querySelector('#recbar .rec-badge').textContent), 100); }); await phone.hide(false); await t.sleep(2500);
  eq(await page.evaluate(() => { clearInterval(window.__li); return [...new Set(window.__l)]; }), ['소리 없음'], '잠깐이라도 “녹음 중”이라고 하지 않는다'); ok(/눌러서 마이크 다시 잡기/.test(await bar()), '누를 것도 그대로다', await bar());

  step('그대로 통화를 하고 왔다: 이어졌다고 한 뒤에도 소리가 없으면 다시 알린다');
  await phone.cut('call', 0, 0); await barHas(/통화 중입니다/); await t.sleep(3400); await phone.back(); await barHas(/녹음 중/); await quiet(); ok(/눌러서 마이크 다시 잡기/.test(await bar()), '', await bar());
  await phone.scene('talk'); await barHas(/녹음 중/); await page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });

  step('글을 적는 중에 폰의 녹음기가 꺼졌다: 적던 자리는 그대로 두고, 다 적으면 꺼진 것을 먼저 보인다');
  await low(); await page.locator(PAIN).click(); await page.keyboard.type('왼쪽 무릎'); ok((await y()) > 200, '아래쪽의 칸이다', await y()); const box = () => page.evaluate((q) => Math.round(document.querySelector(q).getBoundingClientRect().top), PAIN), b0 = await box(); await phone.kill(); await t.wait(() => /녹음기가 꺼졌습니다/.test(document.querySelector('#toast-root').textContent), null, 5000, '알림'); await t.sleep(1300);
  eq([Math.abs((await box()) - b0) <= 2, (await y()) > 200, await page.evaluate((q) => document.activeElement === document.querySelector(q), PAIN), await page.inputValue(PAIN)], [true, true, true, '왼쪽 무릎'], '적던 칸은 보던 자리에 있다'); await page.evaluate(() => document.activeElement.blur()); await top('다 적은 뒤'); await t.shot('1-off'); await on();

  step('메모 창을 연 중에 꺼졌다: 창을 닫으면 꺼진 것을 먼저 보인다');
  await low(); await t.act('memo').first().click(); await t.wait(() => !!document.querySelector('#sheet-root .sheet'), null, 4000, '메모 창'); await phone.kill(); await t.wait(() => !window.NG.Rec.isOn(), null, 5000, '꺼짐'); await t.sleep(800); ok((await y()) > 200, '창 뒤의 화면을 움직이지 않는다', await y()); await t.closeSheet(); await top('창을 닫은 뒤'); await on();

  step('단추를 누르고 있는 참에 꺼졌다: 누른 단추가 눌린다');
  await low(); const b = t.act('addEx').first(); await b.scrollIntoViewIfNeeded(); await t.sleep(300); const y0 = await y(); ok(y0 > 50, '내려가 있다', y0); const x = await b.boundingBox();
  await page.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await page.mouse.down(); await phone.kill(); await t.wait(() => !window.NG.Rec.isOn(), null, 1400, '꺼짐'); await t.sleep(150); eq(await y(), y0, '누르는 동안 화면이 움직이지 않는다'); await page.mouse.up(); await t.sheet(/운동 추가/); await t.closeSheet(); await top('그 뒤'); await on();

  step('잠근 사이에 꺼졌고, 켜자 앱이 스스로 다시 켰다: 꺼졌다는 알림을 남기지 않는다');
  await low(); await phone.hide(true); await phone.kill(); await t.wait(() => !window.NG.Rec.isOn(), null, 14000, '꺼 둔 화면에서 알아챔'); ok(/녹음기가 꺼졌습니다/.test(await note()), '알림', await note()); await phone.hide(false); await t.wait(() => window.NG.Rec.isOn() && /녹음 중/.test(document.querySelector('#recbar').textContent), null, 9000, '스스로 켜짐'); await t.sleep(200);
  eq(await note(), '녹음이 다시 이어집니다.', '“녹음 켜기”를 누르라는 알림을 바꾼다'); eq(await phone.bug(), '', '폰 쪽 오류 없음');
});
