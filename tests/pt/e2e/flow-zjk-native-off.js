#!/usr/bin/env node
/* ZJK) 설치형 앱: 화면이 꺼진 사이에 폰의 녹음이 멈춰 있던 수업.
 *      폰이 스스로 끈 녹음 · 그 뒤 “녹음 켜기” · 끝나지 않은 전화 · 배터리 사용 제한 · 소리를 건네지 않는 폰 */
'use strict';
require('./lib').flow('zjk-native-off', '설치형 앱: 폰의 녹음이 멈춰 있던 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin } = X;

  step('화면을 끈 채 앱이 꺼졌고, 폰은 70분에 스스로 녹음을 껐다. 100분에 다시 연다');
  let sid = await begin('m_a', [[56, 'quiet']]), s, talk; await phone.reopen(100 * MIN); s = await ended(sid); talk = await said();
  ok(end(s) >= 56 && end(s) <= 57.1, '끝난 때를 찾았다', end(s)); ok(!/받아쓴 기록이 (남지 않아|없어)/.test(talk), '폰에 남은 소리가 있는데 받아쓴 기록이 없다고 말하지 않는다', talk); s = await done(sid);
  ok(s.tx.length > 10 && !s.autoMiss, '남은 소리를 모두 글로 바꿨다', [s.tx.length, s.autoMiss]); await t.until(async () => (await t.s(sid)).confirm, 15000, '글이 된 뒤에 저절로 확인'); eq((await t.s(sid)).confirm.type || 'auto', 'auto', '자동 확인');

  step('폰은 70분에 녹음을 껐는데 수업은 아직 하고 있다. 75분에 열어 바로 “녹음 켜기”를 누른다: 정말로 켜지고 수업이 이어진다');
  sid = await begin('m_b'); await phone.sleep(75 * MIN); await said();
  await t.wait(() => { const b = document.querySelector('#recbar [data-act="recToggle"]'); if (!b || !/녹음 켜기/.test(b.textContent)) return false; b.click(); return true; }, null, 6000, '“녹음 켜기” 단추');
  await t.wait(() => window.NG.Rec.isOn(), null, 6000, '녹음이 켜짐'); await t.sleep(300); talk = await said(); ok((await phone.state()).on && /녹음을 시작했습니다/.test(talk), '폰이 정말로 녹음하고 있다', talk);
  await phone.jump(2 * MIN); await t.sleep(1500); s = await t.s(sid); eq(s.status, 'live', '수업은 이어진다'); ok(s.extraMin >= 30, '그만큼 늘어났다', s.extraMin);
  await t.endLesson(); s = await done(sid); ok(s.gapMs > 4.5 * MIN && s.gapMs < 5.6 * MIN && !(s.sttLost > 0) && s.tx.some((x) => x.at > 75 * MIN), '꺼져 있던 5분만 공백이고, 앞뒤의 말은 모두 글이 됐다', [s.gapMs, s.sttLost, s.tx.length]);

  step('44분에 온 전화가 끝나지 않았다: 들을 소리가 없어도 수업을 붙잡지 않는다');
  sid = await begin('m_b'); await phone.sleep(44 * MIN); await t.sleep(800); await phone.drain(sid, 30000); await phone.cut('call', 0, 0); await t.sleep(4000); await phone.sleep(20 * MIN);
  s = await ended(sid); eq(end(s), 50, '예정 시각에 끝났다'); await phone.back(); await done(sid);

  step('배터리 사용이 제한된 폰: 첫 화면과 녹음 줄이 알리고, 누르면 그 설정이 열린다');
  await phone.set('bat', 'limited'); await t.reload(); await t.go('#/'); await page.waitForSelector('#nat-bat'); await t.shot('2-battery');
  await page.locator('#nat-bat [data-act="natSet"]').click(); await t.until(async () => (await phone.out()).some((x) => x.m === 'settings' && x.what === 'bat'), 3000, '배터리 설정');
  sid = await t.startLesson('m_a'); await t.wait(() => /화면을 끄면 녹음이 멈춥니다/.test((document.querySelector('#recbar') || {}).textContent), null, 5000, '녹음 줄의 경고'); ok(!/화면을 꺼도 녹음이 이어집니다/.test(await t.text('#recbar')), '이어진다고 말하지 않는다'); await t.shot('3-battery-bar');
  await phone.set('bat', 'ok'); await phone.hide(true); await phone.hide(false); await t.wait(() => /화면을 꺼도 녹음이 이어집니다/.test((document.querySelector('#recbar') || {}).textContent), null, 6000, '바꾸고 돌아오면 사라진다'); await t.endLesson(); await phone.drain(sid, 30000);

  step('폰이 쌓인 소리를 끝내 건네지 않는다: 예정 시각에 끝내고, 확인하지 못했다고 말한다');
  sid = await begin('m_a', [[62, 'quiet']]); await phone.fail('read', 'err'); await phone.sleep(80 * MIN); s = await ended(sid, 45000); talk = await said(); eq([end(s), s.extraMin || 0], [50, 0], '예정 시각에 끝났다'); ok(/폰에 쌓인 소리를 확인하지 못해 예정 시각까지만 담았습니다/.test(talk), '화면에 말한다', talk);
  await phone.fail('read', ''); s = await done(sid); const to = await sentTo(sid); ok(to >= 50 && to <= 51.1 && !(s.sttLost > 0), '되살아나면 예정 시각까지의 소리는 모두 글이 된다', [to, s.sttLost]);
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
