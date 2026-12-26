#!/usr/bin/env node
/* ZJR) 설치형 앱: 예정 시각 무렵에 소리가 비었거나 다른 회원의 말이 섞였을 때.
 *      예정 시각을 걸친 통화 · 폰이 꺼 버린 녹음기 · 예정 시각보다 먼저 시작한 다음 회원 · 잠깐 본 사이에 저절로 늘어난 시간 */
'use strict';
require('./lib').flow('zjr-native-gap', '설치형 앱: 끝 무렵의 통화와 꺼진 녹음, 먼저 시작한 다음 회원', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X;
  const sheet = () => t.text('#sheet-root'), on = () => page.evaluate(() => window.NG.Rec.isOn()), click = async (act) => { await t.sleep(900); await page.locator('#sheet-root [data-act="' + act + '"]').click({ timeout: 4000 }); };
  const stop = async (sid) => { await page.evaluate((id) => window.NG._t.finishLesson(id, {}), sid); await ended(sid, 9000); const s = await done(sid); await said(); return s; };
  const died = async (at, open) => phone.reopen(0, async () => { await phone.jump(at * MIN); await phone.kill(); await phone.jump((open - at) * MIN); });
  const last = async (s) => Math.round((Math.max(...(await phone.calls('plan')).map((c) => (c.a || c).until)) - s.startAt) / MIN * 10) / 10;   // 폰에 알린, 스스로 끌 때(분)
  const pass = (ms) => page.evaluate((n) => { window.__phone.jump(n); window.NG._t.tick(); }, ms);   // 폰이 스스로 끄기 바로 앞에 앱의 1초마다 하는 일이 돈 것처럼
  const deadAsk = () => t.wait(() => /에 폰의 녹음이 꺼져 그 뒤의 소리가 없습니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 12000, '녹음이 꺼져 있었다고 묻는다');

  step('49분에 걸려 온 전화를 51분 반에 끊고 3초 뒤에 앱을 연다: 통화한 동안을 조용했던 것으로 보고 끝내지 않는다');
  let sid = await begin('m_a', []), s, x; await phone.cut('call', 49 * MIN, 2.5 * MIN); await phone.sleep(51.55 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '이어지는 수업이다'); eq([await sheet(), await on()], ['', true], '묻지 않고 이어 간다');
  s = await stop(sid); ok(s.gapMs > 140000 && s.gapMs < 160000, '끊겨 있던 2분 반은 공백으로 센다', s.gapMs);

  step('49분에 걸려 온 전화를 아직 하고 있는데 52분에 앱을 열었다: 기다린다. “수업 종료”를 누르면 묻지 않고 끝낸다');
  sid = await begin('m_b', []); await phone.cut('call', 49 * MIN, 6 * MIN); await phone.sleep(52 * MIN); await t.sleep(5000); eq([(await t.s(sid)).status, await sheet()], ['live', ''], '끝내지도 묻지도 않는다'); await t.act('endLesson').click();
  s = await ended(sid, 12000); eq([end(s), s.endedBy, !!s.recMore], [50, 'manual', false], '예정 시각까지다'); await done(sid); ok((await sentTo(sid)) >= 48.9, '통화 전까지의 소리를 보냈다', await sentTo(sid)); await said();

  step('48분에 폰이 앱을 껐고 52분에 다시 열었다: 예정 시각에 끝났다고 하지 않고 묻는다. “계속 수업”을 누르면 녹음을 다시 켠다');
  sid = await begin('m_a', []); await died(48, 52); await deadAsk(); x = await sheet(); ok(/\d\d:\d\d에 끝난 것으로 종료/.test(x) && !/모두 담고/.test(x), '담을 것이 더 없으니 두 가지만 묻는다', x); await t.shot('dead'); await said();
  await click('extend'); await t.until(on, 9000, '녹음을 다시 켰다'); await t.sleep(1500); eq([(await t.s(sid)).status, await sheet()], ['live', ''], '수업이 이어진다'); s = await stop(sid); ok(s.gapMs > 200000, '꺼져 있던 4분은 공백으로 센다', s.gapMs);
  sid = await begin('m_b', []); await died(48, 52); await deadAsk(); await click('endNow'); s = await ended(sid, 9000); x = await said(); ok(/\d\d:\d\d에 폰의 녹음이 꺼져 그 뒤의 말소리는 없습니다/.test(x), '언제부터 소리가 없는지 말한다', x); eq([end(s), s.endedBy], [50, 'auto']); await done(sid); ok((await sentTo(sid)) >= 47.9, '꺼지기 전까지의 소리를 보냈다', await sentTo(sid)); ok(/\d\d:\d\d에 폰의 녹음이 꺼져 그 뒤의 말소리는 없음/.test(await X.look(sid)), '검토 화면에도 적는다');

  step('45분에 일찍 끝냈고 49분부터 다음 회원과 말한다. 54분에 연다: 세지 않고 묻고, 앞의 것만 담는다');
  sid = await begin('m_a', [[45, 'quiet'], [49, 'talk']]); await page.evaluate(() => { const r = document.getElementById('sheet-root'), o = new MutationObserver(() => { const b = r.querySelector('[data-act="endNow"]'); if (b) { o.disconnect(); b.click(); window.__early = 1; } }); o.observe(r, { childList: true, subtree: true }); });   // 다른 것을 누르려던 손가락이 막 뜬 창에 닿는다
  await phone.sleep(54 * MIN); x = await ask(''); await t.sleep(500); eq([await page.evaluate(() => window.__early), (await t.s(sid)).status], [1, 'live'], '막 뜬 창은 0.7초 동안 눌리지 않는다'); ok(!/초 뒤/.test(x) && !(await page.evaluate(() => !!document.querySelector('#auto-count'))), '이 수업의 끝부분일 수도 있어 저절로 자르지 않는다', x); await t.shot('early');
  await pass(16.2 * MIN); await t.until(async () => !(await on()), 9000, '폰이 스스로 끈다'); eq(await last(await t.s(sid)), 70, '답이 없는 동안 녹음을 더 미루지 않는다'); await ask('endNow'); s = await ended(sid, 9000);
  ok(end(s) >= 45 && end(s) <= 46.1, '말이 끊긴 때에 끝났다', end(s)); eq([s.extraMin || 0, s.autoExt || 0, !!s.recMore], [0, 0, true], '저절로 늘린 시간은 되돌린다'); await done(sid); ok((await sentTo(sid)) <= 45.3, '다음 회원의 말은 보내지 않는다', await sentTo(sid)); await said();

  step('52분에 잠깐 봐서 시간이 늘었다. 53분에 끝났고 57분부터 다음 회원과 말한다. 65분에 연다: 늘어난 시각이 아니라 말이 끊긴 때를 찾아 묻는다');
  sid = await begin('m_b', [[53, 'quiet'], [57, 'talk']]); await phone.sleep(52 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '늘린다'); await t.sleep(500); await phone.sleep(13 * MIN - 2000); await ask('endNow'); s = await ended(sid, 9000);
  ok(end(s) >= 53 && end(s) <= 54.1, '말이 끊긴 때에 끝났다', end(s)); ok((s.autoExt || 0) <= 4, '쓰지 않은 연장은 되돌린다', s.autoExt); await done(sid); ok((await sentTo(sid)) <= 54, '다음 회원의 말은 보내지 않는다', await sentTo(sid));

  step('수업이 끝났는데 폰을 넣어 둔 채 아무도 열지 않는다. 화면 뒤에서 앱이 깨어 있어도 폰의 녹음기가 스스로 꺼질 때(예정 종료 20분 뒤)를 미루지 않는다');
  sid = await begin('m_a', [[50.3, 'quiet']]); await phone.hide(true); await phone.jump(69.9 * MIN); await t.sleep(1500); eq([(await t.s(sid)).status, await on()], ['live', true], '아직 녹음하고 있다');
  await pass(0.2 * MIN); s = await ended(sid, 9000); eq([await on(), await last(s), end(s), s.endedBy], [false, 70, 50, 'auto'], '스스로 꺼지면 마무리한다'); await done(sid); ok((await sentTo(sid)) <= 51.1, '조용한 20분은 보내지 않는다', await sentTo(sid));
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
