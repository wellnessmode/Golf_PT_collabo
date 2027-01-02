#!/usr/bin/env node
/* ZJH) 설치형 앱: 예정 시각 뒤로 말소리가 3분 넘게 끊겼다가 다시 들린다. 다음 회원의 말일 수도, 잠깐 조용했던 이 수업일 수도 있다: 어디까지 담을지 묻는다.
 *      앞의 것만 · 지금까지 모두 · 계속 수업 · 자동 종료를 끈 수업 (답이 없을 때는 ZJC) */
'use strict';
require('./lib').flow('zjh-native-ask', '설치형 앱: 어디까지 담을지 묻기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X;

  step('50분에 끝났고 58분부터 다음 회원과 말한다. 61분에 열어 바로 “수업 종료”를 누른다: 끝난 때를 듣고 나서 끝낸다');
  let sid = await begin('m_b', [[50, 'quiet'], [58, 'talk']]), s, talk; await X.slow(300); await phone.sleep(61 * MIN); await t.act('endLesson').click();
  await t.wait(() => /수업이 끝난 때를 찾고 있습니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 5000, '듣는 동안의 안내'); await t.shot('1-ending');
  let w = await ask('', 30000); await t.shot('2-ask'); ok(/이회원 회원 수업이 끝났습니까\?/.test(w) && /\d\d:\d\d까지만 담고 종료/.test(w) && /지금까지 모두 담고 종료/.test(w) && /계속 수업/.test(w), '앱이 혼자 정하지 않고 묻는다', w); eq((await t.s(sid)).status, 'live', '묻는 동안 끝내지 않는다');
  await ask('endNow'); s = await ended(sid, 5000); talk = await said(); await X.slow(5); eq([end(s), s.endedBy, s.extraMin || 0, !!s.recMore], [50, 'manual', 0, true], '예정 시각에 끝난 것으로 적는다'); ok(/예정한 \d\d:\d\d에 끝난 것으로 적었습니다/.test(talk) && /뒤에 다시 들린 말소리는 담지 않았습니다/.test(talk), '누른 때와 다른 까닭을 말한다', talk);
  s = await done(sid); ok((await sentTo(sid)) <= 50.1, '다음 회원의 말은 서버로 보내지 않는다', await sentTo(sid)); eq(s.tx.filter((x) => x.at > 50 * MIN).length, 0, '이 회원의 기록에도 없다');

  step('조용한 운동을 하고 다시 말했을 뿐이다(50분부터 6분). 61분에 열어 “수업 종료”, “지금까지 모두 담고 종료”를 누른다: 61분까지 담는다');
  sid = await begin('m_a', [[50, 'quiet'], [56, 'talk']]); await phone.sleep(61 * MIN); await t.act('endLesson').click(); await ask('endAll', 30000); s = await ended(sid, 5000); talk = await said();
  ok(end(s) >= 61 && end(s) < 62, '누른 때에 끝났다', end(s)); eq([s.endedBy, s.recMore || 0, s.extraMin || 0], ['manual', 0, 0], '빠뜨린 것이 없다'); ok(!/담지 않았습니다/.test(talk), '담지 않은 말이 있다고 하지 않는다', talk);
  s = await done(sid); ok((await sentTo(sid)) >= 61, '모두 서버로 보냈다', await sentTo(sid)); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다'); ok(!/담지 않음/.test(await X.look(sid)), '검토 화면에도 그런 말이 없다');

  step('같은 수업을 61분에 열기만 했다: 저절로 끝내지 않고 묻는다. “계속 수업”을 누르면 수업과 녹음이 이어지고, 그사이의 말도 모두 담는다');
  sid = await begin('m_b', [[50, 'quiet'], [56, 'talk']]); await phone.sleep(61 * MIN); w = await ask('', 15000); ok(/\d+초 뒤 \d\d:\d\d까지만 담고 종료합니다/.test(w), '남은 때를 말한다', w); await t.sleep(2500); ok((await sentTo(sid)) <= 50.1, '묻는 동안에는 그 뒤의 말을 보내지 않는다', await sentTo(sid));
  await ask('extend'); await phone.drain(sid, 30000); s = await t.s(sid); eq([s.status, await page.evaluate(() => window.NG.Rec.isOn()), s.recMore || 0], ['live', true, 0], '이어진다'); ok(s.extraMin >= 15 && s.extraMin <= 17, '지금부터 5분을 늘렸다', s.extraMin); ok((await sentTo(sid)) >= 57.5, '그사이의 말도 글이 된다', await sentTo(sid));
  await phone.sleep(7 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 17, 15000, '말소리가 이어지면 또 늘린다'); await t.endLesson(); s = await done(sid); ok(end(s) >= 68 && end(s) < 69, '끝낸 때', end(s)); eq([s.sttLost || 0, s.gapMs || 0, s.recMore || 0], [0, 0, 0], '잃은 구간이 없다');

  step('자동 종료를 끈 수업에서도 “수업 종료”를 누르면 끝난 때를 그대로 적는다: 묻지 않는다');
  sid = await begin('m_a', [[50, 'quiet'], [58, 'talk']]); await page.evaluate(() => { const M = window.NG.M, s = M.live(); s.autoEnd = false; M.putSession(s); }); await phone.sleep(61 * MIN); await t.act('endLesson').click(); s = await ended(sid, 8000); ok(end(s) >= 61 && end(s) < 62, '누른 때에 끝났다', end(s)); await done(sid); await said();
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
