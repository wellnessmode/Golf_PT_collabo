#!/usr/bin/env node
/* ZJQ) 설치형 앱: 꺼진 화면 뒤에서는 수업을 끝내지도, 묻는 창의 남은 때를 세지도 않는다.
 *      잠깐 보고 다시 넣은 폰 · 화면이 꺼진 채 예정 시각을 넘긴 수업 · 조용한 동작을 하는 사이에 켠 화면 · 화면 뒤에서 스스로 꺼진 녹음기 */
'use strict';
require('./lib').flow('zjq-native-dark', '설치형 앱: 꺼진 화면에서 예정 시각을 넘긴 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X;
  const sheet = () => t.text('#sheet-root'), live = async (sid) => { const s = await t.s(sid), r = await phone.rec(sid); return [s.status, !!(r && r.on), await page.evaluate(() => window.NG.Rec.isOn())]; }, count = async () => +((await t.text('#auto-count').catch(() => '')) || 0);
  const stop = async (sid) => { await page.evaluate((id) => window.NG._t.finishLesson(id, {}), sid); await ended(sid, 9000); const s = await done(sid); await said(); return s; };

  step('46분 반부터 말없이 운동하고 50분이 지나 다시 말한다. 52분에 1초만 보고 폰을 넣었다: 꺼진 화면 뒤에서 30초를 세어 끝내지 않는다');
  let sid = await begin('m_a', [[46.5, 'quiet'], [50.2, 'talk']]), s; await X.slow(300); await phone.sleep(52 * MIN); await t.sleep(1000); await phone.hide(true); await X.slow(5);
  await t.sleep(33000); eq(await live(sid), ['live', true, true], '33초가 지나도 수업과 녹음이 이어진다');
  await phone.jump(10 * MIN); await t.sleep(1500); eq(await live(sid), ['live', true, true], '10분이 더 지나도 마찬가지다'); await phone.hide(false); await ask(''); ok((await count()) >= 27, '다시 켜면 묻고, 처음부터 센다', await count()); await t.shot('ask');
  await t.sleep(1500); await phone.hide(true); await t.sleep(6000); await phone.hide(false); await t.sleep(1200); ok((await count()) >= 27, '6초만 넣었다가 꺼내도 그동안은 세지 않는다', await count());
  await ask('extend'); await t.sleep(1500); eq([(await live(sid))[0], await sheet()], ['live', ''], '계속 수업을 누르면 이어진다'); ok((await t.s(sid)).extraMin >= 13, '지금보다 뒤로 늘렸다', (await t.s(sid)).extraMin); s = await stop(sid); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다');

  step('화면이 꺼진 채 예정 시각이 됐다. 말하고 있으면 시간을 늘리고, 끝났으면 켤 때까지 그대로 둔다');
  sid = await begin('m_b', [[50.25, 'quiet']]); await phone.hide(true); await phone.jump(50.2 * MIN); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '꺼진 화면에서 시간을 늘린다'); s = await t.s(sid); const more = s.extraMin; eq([s.softMin, more >= 5 && more <= 6, await sheet()], [more, true, ''], '저절로 늘린 것으로 적고, 묻는 창은 띄우지 않는다');
  await phone.jump(9 * MIN); await t.sleep(6000); eq([(await live(sid))[0], (await t.s(sid)).extraMin, await sheet()], ['live', more, ''], '조용해졌어도 꺼진 화면에서는 끝내지 않는다');
  await phone.hide(false); s = await ended(sid); ok(end(s) >= 50 && end(s) <= 51.1, '켜면 바로 마무리한다: 말이 끊긴 때까지다', end(s)); eq([s.endedBy, s.extraMin || 0, s.autoExt || 0], ['auto', end(s) - 50, end(s) - 50], '쓰지 않은 연장은 되돌린다'); await done(sid);
  // 끝난 때를 찾아낸 뒤 수업을 닫기까지의 짧은 사이(여기서는 0.03초쯤)에 받아 가면, 끝이 든 3분짜리 구간(48.5~51.5분)이 통째로 간다. 그 뒤로는 말소리가 없는 것을 확인한 다음이다
  ok((await sentTo(sid)) <= 51.5, '조용한 9분은 보내지 않는다', await sentTo(sid)); await said();

  step('예정 시각을 넘겨 하는 수업에서 51분 20초부터 말없이 운동한다. 53분 50초에 켠다: 바로 끝내지 않고 10초를 세며 묻는다');
  sid = await begin('m_a', [[51.33, 'quiet'], [54.2, 'talk']]); await phone.sleep(53.83 * MIN); await t.wait(() => /수업 시간이 끝났습니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 9000, '10초를 세는 창'); ok((await count()) >= 7, '10초를 센다', await count()); await t.sleep(900);
  await page.locator('#sheet-root [data-act="extend"]').click(); await t.sleep(700); eq([(await live(sid))[0], await sheet()], ['live', ''], '5분 연장'); s = await stop(sid); eq(s.sttLost || 0, 0, '잃은 구간이 없다');

  step('50분에 끝났고 58분부터 다음 회원과 말한다. 화면이 꺼진 채 70분에 폰의 녹음기가 스스로 꺼졌다: 보는 사람이 없는 동안에는 묻지도 세지도 않는다');
  sid = await begin('m_b', [[50.2, 'quiet'], [58, 'talk']]); await phone.hide(true); await phone.jump(70.2 * MIN); await t.until(async () => !(await live(sid))[2], 9000, '녹음기가 꺼졌다'); await t.sleep(5000); eq([(await live(sid))[0], await sheet()], ['live', ''], '묻는 창을 띄우지 않는다');
  await phone.hide(false); await ask(''); ok((await count()) >= 27, '켜면 그때부터 30초를 센다', await count()); await ask('endNow'); s = await ended(sid, 9000); ok(end(s) >= 50 && end(s) <= 51.1, '말이 끊긴 때까지 담는다', end(s)); await done(sid); ok((await sentTo(sid)) <= 51.3, '다음 회원의 말은 보내지 않는다', await sentTo(sid)); await said();
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
