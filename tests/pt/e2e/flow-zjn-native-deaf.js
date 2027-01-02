#!/usr/bin/env node
/* ZJN) 설치형 앱: 폰에 쌓인 소리를 듣지 못한 채 예정 시각을 넘겼다. 지금까지를 말없이 담지도, 예정 시각에서 말없이 끊지도 않고 묻는다 ·
 *      “수업 종료”를 눌렀을 때 · 저절로 끝날 때 · 폰이 아예 답하지 않다가 묻는 사이에 답했을 때 */
'use strict';
require('./lib').flow('zjn-native-deaf', '설치형 앱: 폰의 소리를 듣지 못한 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin } = X, at = (s, m) => page.evaluate((x) => window.NG.U.hm(x), s.startAt + m * MIN);
  const why = async (re) => { await t.wait((x) => new RegExp(x).test((document.querySelector('#sheet-root') || {}).textContent), re.source, 45000, '묻는다 ' + re.source); return t.text('#sheet-root'); }, press = async (a) => { await t.sleep(900); await page.locator('#sheet-root [data-act="' + a + '"]').click({ timeout: 4000 }); };

  step('50분에 끝났고 58분부터 다음 회원과 말한다. 61분에 열어 “수업 종료”를 눌렀는데 폰이 소리를 넘겨주지 못한다: 지금까지를 말없이 담지 않고 묻는다');
  let sid = await begin('m_a', [[50, 'quiet'], [58, 'talk']]), s, w, talk; s = await t.s(sid); await phone.fail('read', 'err'); await phone.sleep(61 * MIN); await X.hurry(true); await t.act('endLesson').click(); w = await why(/폰에 쌓인 소리를 듣지 못해 수업이 언제 끝났는지 알 수 없습니다. 예정 시각에 끝났으면 앞의 것만 담으세요/); await t.shot('1-dim');
  ok(w.indexOf((await at(s, 50)) + '까지만 담고 종료') >= 0 && /모두 담고 종료/.test(w), '예정 시각까지만 담거나 모두 담는다', w); await X.hurry(false); await phone.fail('read', ''); await press('endNow'); s = await ended(sid, 5000); talk = await said();
  eq([end(s), s.endedBy, s.recMore || 0], [50, 'manual', 0], '예정 시각에 끝났다'); ok(/폰에 쌓인 소리를 확인하지 못해 예정 시각까지만 담았습니다/.test(talk), '까닭을 말한다', talk); s = await done(sid); ok((await sentTo(sid)) <= 51.1, '다음 회원의 말은 보내지 않는다', await sentTo(sid)); await said();

  step('폰이 아예 답하지 않는다. 61분에 “수업 종료”를 누르고 90초(여기서는 짧게)를 기다려도 답이 없다: 묻는다. 묻는 사이에 폰이 답하면 들은 것으로 다시 묻는다');
  sid = await begin('m_b', [[50, 'quiet'], [58, 'talk']]); s = await t.s(sid); await phone.sleep(46 * MIN); await phone.drain(sid, 30000); await phone.silence('read', 1); await phone.sleep(15 * MIN);
  await X.hurry(true, 1000); await t.act('endLesson').click(); w = await why(/듣지 못해/); await X.hurry(false);
  ok(w.indexOf((await at(s, 50)) + '까지만 담고 종료') >= 0 && /지금까지 모두 담고 종료/.test(w), '지금까지를 말없이 담지 않는다', w); w = await why(/쯤 다시 들립니다/); ok(/까지만 담고 종료/.test(w), '들은 것으로 다시 묻는다', w); await t.shot('3-late');
  await press('endNow'); s = await ended(sid, 5000); eq([end(s), s.endedBy, !!s.recMore], [50, 'manual', true], '예정 시각에 끝났다'); await done(sid); await said();

  step('폰이 쌓인 소리를 끝내 건네지 않는다: 말없이 끊지 않고 묻는다. 답이 없으면 예정 시각에 끝내고, 확인하지 못했다고 말한다');
  sid = await begin('m_a', [[62, 'quiet']]); await phone.fail('read', 'err'); await X.hurry(true); await phone.sleep(80 * MIN); w = await why(/폰에 쌓인 소리를 듣지 못해/); await X.hurry(false); s = await t.s(sid); ok(w.indexOf((await page.evaluate((x) => window.NG.U.hm(x), s.startAt + 70 * MIN)) + '까지 모두 담고 종료') >= 0 && /계속 수업/.test(w), '모두 담아도 폰이 녹음을 껐을 때까지다', w);
  s = await ended(sid, 40000); talk = await said(); eq([end(s), s.extraMin || 0], [50, 0], '예정 시각에 끝났다'); ok(/폰에 쌓인 소리를 확인하지 못해 예정 시각까지만 담았습니다/.test(talk), '화면에 말한다', talk);
  await phone.fail('read', ''); s = await done(sid); const to = await sentTo(sid); ok(to >= 50 && to <= 51.1 && !(s.sttLost > 0), '되살아나면 예정 시각까지의 소리는 모두 글이 된다', [to, s.sttLost]);
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
