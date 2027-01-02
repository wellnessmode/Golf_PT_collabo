#!/usr/bin/env node
/* ZJG) 설치형 앱: 긴 수업의 끝. 폰이 스스로 끈 녹음을 다시 켜기 · 더 늘릴 수 없는 수업(120분) · 말하는 중에 꺼진 녹음 */
'use strict';
require('./lib').flow('zjg-native-long', '설치형 앱: 긴 수업의 끝', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin } = X;
  const len = (n) => page.evaluate((v) => { window.NG.S.set.lessonMin = v; window.NG.M.saveSet(); }, n);

  step('120분 수업이다. 폰은 140분에 스스로 녹음을 껐고, 142분에 열어 “녹음 켜기”를 누른다: 켜지고, 수업 시간이 줄지 않는다');
  await len(120); let sid = await begin('m_a'), s, talk; await X.slow(60); await phone.sleep(142 * MIN); await t.sleep(200); await page.locator('#recbar [data-act="recToggle"]').click({ timeout: 4000 }); await t.wait(() => window.NG.Rec.isOn(), null, 6000, '녹음이 켜짐'); await t.sleep(1500); await X.slow(5);
  s = await t.s(sid); ok((await phone.state()).on && s.status === 'live', '폰이 정말로 녹음하고, 수업이 이어진다', [await phone.state(), s.status]); ok(s.extraMin >= 22 && !s.autoExt, '손으로 늘린 시간이다', [s.extraMin, s.autoExt]);
  await t.endLesson(); s = await done(sid); ok(end(s) >= 142 && !(s.sttLost > 0) && s.gapMs > 1.5 * MIN && s.gapMs < 2.6 * MIN, '꺼져 있던 2분만 공백이다', [end(s), s.sttLost, s.gapMs]);

  step('120분 수업이 아직 이어지는 126분에 연다: 저절로는 더 늘리지 않지만, 10초를 세며 묻고 지금까지를 담는다');
  sid = await begin('m_b'); await phone.sleep(126 * MIN); await t.wait(() => /초 뒤 자동으로 종료합니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 30000, '10초를 세는 창'); await t.shot('1-limit');
  await page.locator('#sheet-root [data-act="extend"]').click(); await t.sleep(800); s = await t.s(sid); eq(s.status, 'live', '“5분 연장”을 누르면 이어진다'); ok(s.extraMin >= 11, '지금에서 5분 뒤까지', s.extraMin);
  await t.endLesson(); s = await done(sid); ok(end(s) >= 126 && end(s) < 128 && (await sentTo(sid)) >= 126 && !(s.sttLost > 0), '그때까지의 소리가 모두 글이 됐다', [end(s), await sentTo(sid), s.sttLost]);

  step('같은 수업에서 아무것도 누르지 않는다: 10초 뒤 지금까지를 담고 끝난다');
  sid = await begin('m_a'); await phone.sleep(126 * MIN); s = await ended(sid, 40000); ok(end(s) >= 126 && end(s) < 128, '예정 시각이 아니라 지금까지다', end(s)); await done(sid); ok((await sentTo(sid)) >= 126, '소리도 지금까지 보냈다', await sentTo(sid));

  step('50분 수업을 80분까지 했다. 폰은 70분에 스스로 녹음을 껐고 85분에 연다: 70분까지 담고, 녹음이 꺼졌던 것을 말한다');
  await len(50); sid = await begin('m_b', [[80, 'quiet']]); await phone.sleep(85 * MIN); s = await ended(sid); talk = await said(); eq([end(s), !!s.recCut, !!s.recMore], [70, true, false], '소리가 있는 데까지가 수업이다'); ok(/그때 폰의 녹음이 꺼져 그 뒤의 말소리는 없습니다/.test(talk), '화면에 말한다', talk);
  s = await done(sid); const to = await sentTo(sid); ok(Math.abs(to - 70) < 0.05 && !(s.sttLost > 0), '남은 소리를 모두 보냈다', [to, s.sttLost]); ok(/종료 시각에 폰의 녹음이 꺼져 그 뒤의 말소리는 없음/.test(await X.look(sid)), '검토 화면에도 남는다'); await t.shot('2-cut');
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
