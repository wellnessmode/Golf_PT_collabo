#!/usr/bin/env node
/* ZJF) 설치형 앱: 예정 시각을 넘긴 수업의 끝을 찾는 일이 다른 일과 겹칠 때.
 *      중간에 잠깐 본 화면 · 저절로 늘린 시간과 손으로 늘린 시간 · 기다리지 않고 누른 "지금 시각으로 종료" · 한 시간 넘어 다시 연 앱 · 듣는 사이에 다시 잠든 화면 · 수업 뒤의 음악 */
'use strict';
require('./lib').flow('zjf-native-end', '설치형 앱: 수업의 끝을 찾는 일이 겹칠 때', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X;

  step('48분이 조금 지나 잠깐 봤고(그때까지의 말은 글이 됐다) 58분이 지나 연다. 아직 말하고 있다: 수업이 이어진다');
  let sid = await begin('m_a'), s, talk; await phone.sleep(48.8 * MIN); await t.sleep(800); await phone.drain(sid, 30000); await phone.sleep(10 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '연장'); await t.sleep(1500);
  s = await t.s(sid); eq([s.status, await page.evaluate(() => window.NG.Rec.isOn())], ['live', true], '수업과 녹음이 이어진다'); await t.act('endLesson').click(); s = await ended(sid, 9000); eq([s.endedBy, end(s) >= 58.8], ['manual', true], '앱이 저절로 늘린 시간이 남았다고 “일찍 끝내는지” 묻지 않는다'); s = await done(sid); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다');

  step('46분부터 말없이 운동하고 49분 반에 다시 말한다. 켜 둔 화면이 예정 시각에 시간을 늘렸고, 56분에 다시 연다: 이미 지나온 조용함으로 묻지 않는다. “5분 연장”을 누르면 그때까지가 선생님이 정한 시간이다');
  sid = await begin('m_b', [[46, 'quiet'], [49.5, 'talk']]); await phone.sleep(49.75 * MIN); await t.sleep(1200); await phone.jump(16000); await t.until(async () => (await t.s(sid)).extraMin > 0, 9000, '켜 둔 화면이 늘린다'); s = await t.s(sid); const first = s.extraMin; eq([s.softMin, s.softAt > s.startAt + 49.9 * MIN], [first, true], '저절로 늘린 것으로 적는다');
  await phone.sleep(6.2 * MIN); await t.until(async () => (await t.s(sid)).extraMin > first || (await t.text('#sheet-root')), 15000, '다시 들었다'); eq(await t.text('#sheet-root'), '', '묻지 않는다'); ok((await t.s(sid)).extraMin > first, '또 늘린다');
  await t.act('lessonMenu').click(); await t.sleep(300); await page.locator('#sheet-root [data-act="extend"]').click(); await t.sleep(500); s = await t.s(sid); eq([s.softMin || 0, s.softAt || 0], [0, 0], '늘어난 시간이 모두 선생님의 것이 된다'); const all = s.extraMin;
  await page.evaluate((id) => window.NG._t.finishLesson(id, {}), sid); await ended(sid, 9000); s = await done(sid); eq([s.extraMin, s.sttLost || 0, s.gapMs || 0], [all, 0, 0], '일찍 끝나도 선생님이 늘린 시간은 되돌리지 않는다');

  step('62분까지 한 수업을 64분에 열어 “수업 종료”, 기다리지 않고 “지금 시각으로 종료”를 누른다: 그대로 끝난다');
  sid = await begin('m_a', [[62, 'quiet']]); await X.slow(1500); await phone.sleep(64 * MIN); await t.act('endLesson').click(); await page.locator('#sheet-root [data-act="endSkip"]').click({ timeout: 6000 });
  s = await ended(sid, 8000); await X.slow(5); ok(end(s) >= 64 && end(s) < 65, '누른 때에 끝났다', end(s)); eq(s.endedBy, 'manual', '손으로 끝낸 것'); s = await done(sid); eq(s.sttLost || 0, 0, '잃은 구간이 없다');

  step('62분까지 했다. 앱은 꺼졌고, 끝난 지 한 시간이 넘은 130분에 다시 연다: 그래도 62분까지 담는다');
  sid = await begin('m_b', [[62, 'quiet']]); await phone.reopen(130 * MIN); s = await ended(sid); talk = await said(); ok(end(s) >= 62 && end(s) <= 63.1, '끝난 때를 찾았다', end(s)); ok(/말소리가 이어진 \d\d:\d\d까지 담았습니다/.test(talk), '화면에 말한다', talk);
  s = await done(sid); ok((await sentTo(sid)) >= 62, '그때까지의 소리를 보냈다', await sentTo(sid)); eq(s.sttLost || 0, 0, '잃은 구간이 없다');

  step('58분에 1초만 보고 다시 껐다(소리를 듣던 중이다). 62분까지 했고 80분에 연다: 처음부터 다시 듣는다');
  sid = await begin('m_a', [[62, 'quiet']]); await X.slow(300); await phone.sleep(58 * MIN); await t.sleep(1000); eq(await page.evaluate((id) => [window.NG.M.session(id).status, window.NG.Rec.syncing(id)], sid), ['live', true], '아직 듣는 중이다'); await phone.sleep(22 * MIN); await X.slow(60); s = await ended(sid, 40000); await X.slow(5);
  ok(end(s) >= 62 && end(s) <= 63.1, '끝난 때를 찾았다', end(s)); await done(sid); ok((await sentTo(sid)) >= 62, '그때까지의 소리를 보냈다', await sentTo(sid));

  step('50분에 끝났고 노래만 흐른다. 60분부터 다음 회원과 말한다. 66분에 연다: 노래의 후렴을 말로 듣지 않는다');
  const song = []; for (let m = 50; m < 60; m++) song.push([m, 'verse'], [m + 0.5, 'chorus']);
  sid = await begin('m_b', song.concat([[60, 'talk']])); await phone.sleep(66 * MIN); await ask('endNow', 20000); s = await ended(sid, 5000); eq([end(s), s.extraMin || 0, !!s.recMore, s.endedBy], [50, 0, true, 'auto'], '예정 시각에 끝났다'); await done(sid); ok((await sentTo(sid)) <= 50.1, '노래도 다음 회원의 말도 보내지 않는다', await sentTo(sid));
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
