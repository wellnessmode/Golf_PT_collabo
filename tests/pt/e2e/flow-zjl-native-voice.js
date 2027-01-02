#!/usr/bin/env node
/* ZJL) 설치형 앱: 수업의 말소리 크기가 달라질 때. 시작할 때만 크게 말한 수업을 끝난 것으로 보지 않고, 예정 시각 뒤로 말소리가 작아졌으면 혼자 끊지 않고 묻는다 ·
 *      폰의 녹음이 스스로 꺼진 뒤에 열어도 묻고, “모두 담고 종료”는 녹음이 꺼진 때까지다 (다음 회원의 말은 ZJH) */
'use strict';
require('./lib').flow('zjl-native-voice', '설치형 앱: 목소리 크기가 달라진 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X, at = (s, m) => page.evaluate((x) => window.NG.U.hm(x), s.startAt + m * MIN);

  step('처음 6초만 폰 가까이서 말하고, 그 뒤로는 10dB 작게 쉬지 않고 말한다. 57분에 연다: 끝난 것으로 보지 않고 이어 간다');
  let sid = await begin('m_a', [[0.1, 'talk:0.3']]), s, talk, w; await phone.sleep(57 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 20000, '연장'); s = await t.s(sid); eq(s.status, 'live', '수업은 이어진다'); ok(/말소리가 계속 들려 녹음을 이어갑니다/.test(await said()), '까닭을 말한다');
  await t.endLesson(); s = await done(sid); ok(end(s) >= 57 && end(s) < 58.5, '누른 때에 끝난다', end(s)); ok((await sentTo(sid)) >= 57, '끝까지 서버로 보냈다', await sentTo(sid)); await said();

  step('53분부터 말소리가 10dB 작아졌다. 61분에 연다: 혼자 끊지 않고 묻는다. “모두 담고 종료”를 누르면 지금까지 담는다');
  sid = await begin('m_b', [[20, 'quiet'], [22, 'talk'], [53, 'talk:0.3']]); s = await t.s(sid); await phone.sleep(61 * MIN); await t.wait(() => /말소리가 작게 들립니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 20000, '묻는다'); w = await t.text('#sheet-root'); await t.shot('1-low');
  ok(w.indexOf((await at(s, 52.9)) + '쯤부터 말소리가 작게 들립니다') >= 0 || w.indexOf((await at(s, 53.1)) + '쯤부터 말소리가 작게 들립니다') >= 0, '작아진 때를 말한다', w); ok(/지금까지 모두 담고 종료/.test(w) && /\d+초 뒤 \d\d:\d\d까지만 담고 종료합니다/.test(w), '단추', w);
  await t.sleep(900); await page.locator('#sheet-root [data-act="endAll"]').click(); s = await ended(sid, 5000); ok(end(s) >= 61 && end(s) < 62, '누른 때에 끝났다', end(s)); s = await done(sid); ok((await sentTo(sid)) >= 61, '작아진 말도 모두 보냈다', await sentTo(sid)); await said();

  step('같은 일에서 “까지만 담고 종료”를 누르면 작아지기 전까지만 담고, 화면에 말한다');
  sid = await begin('m_a', [[20, 'quiet'], [22, 'talk'], [53, 'talk:0.3']]); await phone.sleep(61 * MIN); await t.wait(() => /말소리가 작게 들립니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 20000, '묻는다'); await t.sleep(900); await page.locator('#sheet-root [data-act="endNow"]').click();
  s = await ended(sid, 5000); talk = await said(); ok(end(s) >= 53 && end(s) <= 54, '작아진 때에 끝났다', end(s)); ok(/뒤에 작게 들린 말소리는 담지 않았습니다/.test(talk), '담지 않은 것을 말한다', talk); s = await done(sid); ok((await sentTo(sid)) <= 54.1, '그 뒤는 보내지 않는다', await sentTo(sid));

  step('조용했다가 다시 말한 수업을, 폰의 녹음이 스스로 꺼진 뒤(70분)인 85분에 연다: 그때도 묻는다. 모두 담으면 녹음이 꺼진 때까지다');
  sid = await begin('m_b', [[50, 'quiet'], [58, 'talk']]); s = await t.s(sid); await phone.sleep(85 * MIN); w = await ask('', 20000); ok(w.indexOf('녹음이 꺼진 ' + (await at(s, 70)) + '까지 모두 담고 종료') >= 0, '단추에 담는 끝을 적는다', w); await t.shot('2-off');
  await ask('endAll'); s = await ended(sid, 5000); talk = await said(); ok(end(s) >= 69.9 && end(s) <= 70.1, '녹음이 꺼진 때에 끝났다', end(s)); ok(/녹음이 꺼진 \d\d:\d\d까지 담았습니다/.test(talk), '화면에 말한다', talk); s = await done(sid); ok((await sentTo(sid)) >= 69.9, '모두 보냈다', await sentTo(sid)); eq([s.sttLost || 0, s.recMore || 0], [0, 0], '빠뜨린 것이 없다');

  step('화면을 켜 둔 채 하는 수업이 47분부터 10dB 작아졌다. 예정 시각이 됐을 때 조용해졌다고 10초를 세어 끝내지 않고, 폰에 쌓인 소리를 들어 본다');
  sid = await begin('m_a', [[47, 'talk:0.3']]); await phone.sleep(46.5 * MIN); const awake = async (n, ms) => { for (let i = 0; i < n; i++) { await phone.jump(ms); await t.sleep(1100); } };
  await awake(11, 20000); eq([(await t.s(sid)).status, await t.text('#sheet-root')], ['live', ''], '예정 시각을 막 넘겼다: 작은 말이 이어지는 것을 알고 2분을 더 들어 본다'); await awake(6, 20000); w = await t.wait(() => /말소리가 작게 들립니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 20000, '묻는다').then(() => t.text('#sheet-root'));
  ok(/\d+초 뒤 \d\d:\d\d까지만 담고 종료합니다/.test(w), '30초를 세며 묻는다', w); await t.sleep(900); await page.locator('#sheet-root [data-act="endAll"]').click(); s = await ended(sid, 5000); ok(end(s) >= 52, '누른 때에 끝났다', end(s)); await done(sid); ok((await sentTo(sid)) >= 52, '작은 말도 모두 보냈다', await sentTo(sid)); await said();
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
