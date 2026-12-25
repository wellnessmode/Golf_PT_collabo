#!/usr/bin/env node
/* ZJF) 설치형 앱: 예정 시각을 넘긴 수업의 끝을 찾는 일이 다른 일과 겹칠 때.
 *      중간에 잠깐 본 화면 · 열자마자 누른 "수업 종료" · 한 시간 넘어 다시 연 앱 · 듣는 사이에 다시 잠든 화면 · 소리를 건네지 않는 폰 · 수업 뒤의 음악 */
'use strict';
require('./lib').flow('zjf-native-end', '설치형 앱: 수업의 끝을 찾는 일이 겹칠 때', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin } = X;

  step('48분이 조금 지나 잠깐 봤고(그때까지의 말은 글이 됐다) 58분이 지나 연다. 아직 말하고 있다: 수업이 이어진다');
  let sid = await begin('m_a'), s, talk; await phone.sleep(48.8 * MIN); await t.sleep(800); await phone.drain(sid, 30000); await phone.sleep(10 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '연장'); await t.sleep(1500);
  s = await t.s(sid); eq([s.status, await page.evaluate(() => window.NG.Rec.isOn())], ['live', true], '수업과 녹음이 이어진다'); await t.endLesson(); s = await done(sid); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다');

  step('50분에 끝났고 58분부터 다음 회원과 말한다. 61분에 열어 바로 “수업 종료”를 누른다: 끝난 때를 듣고 나서 끝낸다');
  sid = await begin('m_b', [[50, 'quiet'], [58, 'talk']]); await X.slow(300); await phone.sleep(61 * MIN); await t.act('endLesson').click();
  await t.wait(() => /수업이 끝난 때를 찾고 있습니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 5000, '듣는 동안의 안내'); await t.shot('1-ending');
  s = await ended(sid, 30000); talk = await said(); await X.slow(5); eq([end(s), s.endedBy, s.extraMin || 0, !!s.recMore], [50, 'manual', 0, true], '예정 시각에 끝난 것으로 적는다'); ok(/예정한 \d\d:\d\d에 끝난 것으로 적었습니다/.test(talk) && /뒤에 다시 들린 말소리는 담지 않았습니다/.test(talk), '누른 때와 다른 까닭을 말한다', talk);
  s = await done(sid); ok((await sentTo(sid)) <= 50.1, '다음 회원의 말은 서버로 보내지 않는다', await sentTo(sid)); eq(s.tx.filter((x) => x.at > 50 * MIN).length, 0, '이 회원의 기록에도 없다');

  step('같은 수업에서 기다리지 않고 “지금 시각으로 종료”를 누른다: 그대로 끝난다');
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
  sid = await begin('m_b', song.concat([[60, 'talk']])); await phone.sleep(66 * MIN); s = await ended(sid, 20000); eq([end(s), s.extraMin || 0, !!s.recMore], [50, 0, true], '예정 시각에 끝났다'); await done(sid); ok((await sentTo(sid)) <= 50.1, '노래도 다음 회원의 말도 보내지 않는다', await sentTo(sid));

  step('폰이 쌓인 소리를 끝내 건네지 않는다: 예정 시각에 끝내고, 확인하지 못했다고 말한다');
  sid = await begin('m_a', [[62, 'quiet']]); await phone.fail('read', 'err'); await phone.sleep(80 * MIN); s = await ended(sid, 45000); talk = await said(); eq([end(s), s.extraMin || 0], [50, 0], '예정 시각에 끝났다'); ok(/폰에 쌓인 소리를 확인하지 못해 예정 시각까지만 담았습니다/.test(talk), '화면에 말한다', talk);
  await phone.fail('read', ''); s = await done(sid); const to = await sentTo(sid); ok(to >= 50 && to <= 51.1 && !(s.sttLost > 0), '되살아나면 예정 시각까지의 소리는 모두 글이 된다', [to, s.sttLost]);
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
