#!/usr/bin/env node
/* ZJM) 설치형 앱: 묻는 말은 사실이어야 한다. 일찍 끝내는지 묻는 창을 띄운 채 예정 시각을 넘겼다 · 통화가 녹음을 끊었다 · 예정 종료 전에 말이 끊겼다 ·
 *      녹음이 꺼진 뒤에 “계속 수업”을 눌렀다 · 다시 연 앱에 폰이 답하지 않는다 (폰의 소리를 듣지 못한 때는 ZJN) */
'use strict';
require('./lib').flow('zjm-native-unsure', '설치형 앱: 끝난 때를 묻는 말', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, X = await require('./end-lib')(t), { phone, MIN, said, ended, end, sentTo, done, begin, ask } = X, at = (s, m) => page.evaluate((x) => window.NG.U.hm(x), s.startAt + m * MIN);
  const why = async (re) => { await t.wait((x) => new RegExp(x).test((document.querySelector('#sheet-root') || {}).textContent), re.source, 45000, '묻는다 ' + re.source); return t.text('#sheet-root'); }, press = async (a) => { await t.sleep(900); await page.locator('#sheet-root [data-act="' + a + '"]').click({ timeout: 4000 }); };

  step('46분에 “수업 종료”를 눌러 “지금 종료할까요?”를 띄운 채 폰을 넣었다. 65분에 열어 “지금 종료”를 누른다: 쌓인 소리부터 듣고 묻는다');
  let sid = await begin('m_b', [[50, 'quiet'], [58, 'talk']]), s, w; await phone.sleep(46 * MIN); await t.act('endLesson').click(); await t.sheet(/예정 시간이 \d분 남았습니다/); await X.slow(300); await phone.sleep(19 * MIN); await page.evaluate(() => document.querySelector('#sheet-root [data-act="endGo"]').click());
  w = await ask('', 30000); await X.slow(5); ok(/까지만 담고 종료/.test(w), '묻는다', w); await press('endNow'); s = await ended(sid, 5000); eq([end(s), !!s.recMore], [50, true], '예정 시각에 끝났다'); s = await done(sid); ok((await sentTo(sid)) <= 50.1, '다음 회원의 말은 보내지 않는다', await sentTo(sid)); await said();

  step('47분부터 51분까지 통화가 마이크를 가져갔고 수업은 이어졌다: 조용했다고 하지 않고 녹음이 끊겼다고 말한다');
  sid = await begin('m_a', []); s = await t.s(sid); await phone.cut('call', 47 * MIN, 4 * MIN); await phone.sleep(55 * MIN); w = await why(/녹음이 끊겨 있었고, 그 뒤에 말소리가 있습니다/); ok(new RegExp('(' + (await at(s, 46.95)) + '|' + (await at(s, 47.1)) + ')부터 (' + (await at(s, 50.95)) + '|' + (await at(s, 51.1)) + ')까지 녹음이').test(w), '끊긴 때를 말한다', w); await press('endAll'); s = await ended(sid, 5000); ok(end(s) >= 55 && end(s) < 56, '모두 담았다', end(s)); await done(sid); await said();

  step('47분 조금 지나 말이 끊겼고 50분 40초부터 다시 들린다. 52분에 연다: 끊긴 때를 예정 시각으로 적지 않는다');
  sid = await begin('m_b', [[47.3, 'quiet'], [50.67, 'talk']]); s = await t.s(sid); await phone.sleep(52 * MIN); w = await ask('', 20000); ok(new RegExp('(' + (await at(s, 47.1)) + '|' + (await at(s, 47.5)) + ')쯤 말소리가 끊겼다가 (' + (await at(s, 50.6)) + '|' + (await at(s, 51)) + ')쯤 다시 들립니다').test(w), '두 때를 말한다', w); await press('endNow'); s = await ended(sid, 5000); eq(end(s), 50, '끝은 예정 시각이다'); await done(sid); await said();

  step('폰의 녹음이 스스로 꺼진 뒤(70분)인 74분에 열어 “계속 수업”을 누른다: 수업은 이어지고, 녹음을 다시 켤 수 있다');
  sid = await begin('m_a', [[50, 'quiet'], [58, 'talk']]); await phone.sleep(74 * MIN); await ask('extend', 20000); await t.sleep(1500); s = await t.s(sid); eq(s.status, 'live', '이어진다'); await t.shot('2-extend'); const on = await page.evaluate(() => window.NG.Rec.isOn()), page1 = await t.text('#app'); ok(on || /녹음 켜기|다시 켜기/.test(page1), '녹음이 켜졌거나 켜는 단추가 보인다', [on, page1.slice(0, 400)]);

  step('안드로이드가 닫은 앱을 55분에 다시 열었는데 폰이 아무 답도 하지 않는다: 예정 시각에 말없이 끝내지 않고, 한 번 기다려 본 뒤 묻는다. 모두 담으면 폰이 다시 답할 때 소리를 받는다');
  await page.evaluate((id) => window.NG._t.finishLesson(id, {}), sid); await ended(sid, 9000); await done(sid); await said(); sid = await begin('m_b', []); await phone.sleep(10 * MIN); const deaf = async (n) => { for (const m of ['state', 'list', 'read']) await phone.silence(m, n); }; await page.evaluate(() => { const M = window.NG.M; ['s_own', 's_oth'].forEach((id) => M.putSession(Object.assign({}, M.live(), { id, status: 'done', startAt: M.live().startAt - 86400000, endAt: M.live().startAt - 83000000, tx: [], recN: { o: 160000, end: M.live().startAt - 85000000 }, far: id === 's_oth' ? 1 : undefined }))); M.flush(); });
  await phone.reopen(0, async () => { await phone.jump(45 * MIN); await deaf(); }); const t0 = Date.now(); eq(await page.evaluate(() => [window.NG.Rec.booting(), window.NG.pendingOf('s_own'), window.NG.pendingOf('s_oth')]), [true, 1, 0], '답을 듣기 전에는 이 폰에서 녹음한 수업만 아직 소리가 남아 있다고 본다');
  await why(/폰에 쌓인 소리를 듣지 못해 수업이 언제 끝났는지 알 수 없습니다/); ok(Date.now() - t0 < 34000, '두 번 기다리지 않는다', Date.now() - t0); await deaf(0); await press('endAll'); s = await ended(sid, 9000); ok(end(s) >= 55 && end(s) < 57, '누른 때에 끝났다', end(s)); s = await done(sid); ok((await sentTo(sid)) >= 55, '소리도 모두 보냈다', await sentTo(sid)); eq([s.sttLost || 0, s.gapMs || 0], [0, 0], '잃은 구간이 없다');
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았고, 폰 흉내의 오류가 없다');
});
