#!/usr/bin/env node
/* ZJI) 설치형 앱: 수업의 끝을 찾거나 어디까지 담을지 묻는 사이에 폰을 주머니에 넣었다가 한참 뒤에 다시 연다.
 *      그사이 지나간 시간은 읽을 수 있던 시간이 아니고, “수업 종료”를 누른 뒤의 말소리는 이 수업의 것이 아니다 */
'use strict';
require('./lib').flow('zji-native-put', '설치형 앱: 묻는 사이에 폰을 넣어 두기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X;
  const count = async () => Number(await t.text('#auto-count')), press = async () => { await t.act('endLesson').click(); await t.wait(() => /수업이 끝난 때를 찾고 있습니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 5000, '듣는 동안의 안내'); };

  // 듣는 사이에 넣어 둔 시간은 기다린 시간이 아니다: 열자마자 “소리를 듣지 못했다”는 물음이 잠깐이라도 뜨면 안 된다
  const deaf = () => page.evaluate(() => { const n = window.__deaf || 0; window.__deaf = 0; if (!window.__deafOn) { window.__deafOn = new MutationObserver(() => { if (/소리를 듣지 못해/.test(document.querySelector('#sheet-root').textContent)) window.__deaf++; }); window.__deafOn.observe(document.querySelector('#sheet-root'), { childList: true, subtree: true }); } return n; });
  step('46분에 끝났고 50분부터 다음 회원과 말한다. 51분에 잠깐 열었다가 묻는 창에 답하지 않고 넣었다. 69분에 연다: 끊긴 자리를 잊지 않고 처음부터 다시 묻는다');
  let sid = await begin('m_b', [[46.5, 'quiet'], [50.2, 'talk']]), s, talk; await phone.sleep(50.6 * MIN); let w = await ask('', 15000); await phone.drain(sid, 30000); await t.sleep(1500);
  await phone.sleep(18 * MIN); await t.until(async () => (await count()) >= 27, 15000, '30초를 처음부터 다시 센다'); w = await ask(''); ok(/까지만 담고 종료/.test(w) && /지금까지 모두 담고 종료/.test(w), '다시 묻는다', w); eq((await t.s(sid)).extraMin || 0, 0, '저절로 늘리지 않는다'); await t.shot('1-again');
  await ask('endNow'); s = await ended(sid, 5000); eq([end(s), !!s.recMore, s.endedBy], [50, true, 'auto'], '예정 시각에 끝났다'); await done(sid); ok((await sentTo(sid)) <= 50.1, '다음 회원의 말은 보내지 않는다', await sentTo(sid)); await said();

  step('61분까지 말하고 “수업 종료”를 눌렀는데, 듣는 사이에 폰을 넣었다. 쉬지 않고 다음 회원과 말했다. 69분에 연다: 누른 때에 끝난 것이다');
  sid = await begin('m_a'); await X.slow(500); await phone.sleep(61 * MIN); await press(); await deaf(); await phone.sleep(8 * MIN); await X.slow(20); s = await ended(sid, 40000); await X.slow(5); talk = await said(); eq(await deaf(), 0, '열자마자 듣지 못했다고 하지 않는다'); ok(end(s) >= 61 && end(s) < 61.3, '누른 때에 끝났다', end(s)); eq([s.endedBy, s.recMore || 0], ['manual', 0], '손으로 끝낸 것');
  ok(/“수업 종료”를 누른 \d\d:\d\d까지 담았습니다/.test(talk), '언제까지 담았는지 말한다', talk); s = await done(sid); const to = await sentTo(sid); ok(to >= 61 && to <= 62.4, '누른 뒤의 말은 보내지 않는다', to); eq(s.sttLost || 0, 0, '잃은 구간이 없다');

  step('52분이 되기 전에 말을 마치고 53분에 “수업 종료”를 눌렀다. 듣는 사이에 폰을 넣었고 58분부터 다음 회원과 말한다. 68분에 연다: 묻지 않고 52분에 끝낸다');
  sid = await begin('m_b', [[51.8, 'quiet'], [58, 'talk']]); await X.slow(500); await phone.sleep(53 * MIN); await press(); await deaf(); await phone.sleep(15 * MIN); await X.slow(20); s = await ended(sid, 40000); await X.slow(5); eq(await deaf(), 0, '여기서도 듣지 못했다고 하지 않는다'); ok(end(s) >= 51.9 && end(s) <= 52.2, '누른 때가 아니라 말을 마친 때에 끝났다', end(s)); eq([s.endedBy, s.recMore || 0], ['manual', 0], '누른 뒤의 말소리를 이 수업에서 빠뜨린 것으로 적지 않는다'); await done(sid); ok((await sentTo(sid)) <= 54.2, '누른 뒤의 말은 보내지 않는다', await sentTo(sid)); await said();

  step('50분부터 6분을 조용히 했다. 61분에 “수업 종료”를 눌러 묻는 창이 떴는데 40초 동안 넣어 두었다: 수업을 늘리지 않고 다시 묻는다');
  sid = await begin('m_a', [[50, 'quiet'], [56, 'talk']]); await phone.sleep(61 * MIN); await t.act('endLesson').click(); await ask('', 30000); await X.slow(400); await phone.sleep(40000); await t.sleep(2500);
  eq([(await t.s(sid)).status, (await t.s(sid)).extraMin || 0], ['live', 0], '저절로 늘리지 않는다'); w = await ask(''); ok((await count()) >= 50, '60초를 처음부터 다시 센다', await count()); await X.slow(5);
  step('그대로 8분을 더 넣어 두었다. 다시 묻고, “수업 종료”를 누른 때까지만 모두 담을 수 있다');
  await phone.sleep(8 * MIN); await t.until(async () => /“수업 종료”를 누른 \d\d:\d\d까지 모두 담고 종료/.test(await t.text('#sheet-root')), 8000, '누른 때를 단추에 적는다'); await t.shot('2-pressed'); await ask('endAll'); s = await ended(sid, 5000); talk = await said();
  ok(end(s) >= 61 && end(s) < 61.3, '누른 때에 끝났다', end(s)); eq([s.endedBy, s.recMore || 0], ['manual', 0], '모두 담았다'); s = await done(sid); const t2 = await sentTo(sid); ok(t2 >= 61 && t2 <= 62.4, '누른 뒤의 말은 보내지 않는다', t2); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다');
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
