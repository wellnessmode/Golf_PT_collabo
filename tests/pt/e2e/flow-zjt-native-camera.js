#!/usr/bin/env node
/* ZJT) 설치형 앱(갤럭시)에서 수업 중에 사진·영상을 찍는다. 녹음은 폰의 녹음기가 하므로 웹 화면의 마이크를 열지 않는다 ·
 *      카메라를 켠 채로 전화가 오면 카메라 창이 까닭을 말하고, 끝나면 저절로 이어진다 · 화면을 끄면 카메라만 닫히고 녹음은 그대로다 */
'use strict';
const H = require('./shots-lib');
require('./lib').flow('zjt-native-camera', '설치형 앱: 녹음하면서 사진·영상 찍기', { mode: 'scribe', ctx: { viewport: { width: 360, height: 640 } } }, async (t) => {
  const { page, ok, eq, step } = t, box = await H.store(t); await H.phone(t);
  const X = await require('./end-lib')(t), { phone, done, said } = X;
  const line = () => page.evaluate(() => { const b = document.querySelector('#cam-rec'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : ''; }), dev = () => page.evaluate(() => window.__dev()), on = async (sid) => { const r = await phone.rec(sid); return !!(r && r.on && !r.cut); };
  const open = async () => { await t.act('camOpen').first().click(); await t.wait(() => { const v = document.querySelector('#cam-v'); return v && v.videoWidth > 0; }, null, 8000, '카메라 화면'); await t.sleep(600); }, shut = () => t.wait(() => !document.querySelector('#cam-v'), null, 5000, '카메라 창이 닫힘'), pics = (sid) => page.evaluate((i) => ((window.NG.M.session(i).pic || {}).media || []).map((x) => x.t), sid);

  step('사진과 영상: 웹 화면의 마이크는 한 번도 열지 않고, 폰의 녹음은 그대로 간다');
  const sid = await X.begin('m_a', []); await open(); ok(/^녹음 중 \d+:\d\d/.test(await line()), '카메라 창에 녹음 중이라고 보인다', await line()); eq([(await dev()).slice(0, 3), await on(sid)], [[0, 1, 0], true], '켜진 것은 카메라뿐이다'); await t.shot('1-cam');
  await page.locator('#cam-go').click(); await shut(); await open(); await page.locator('#cam-go2').click(); await t.sleep(1300); eq((await dev()).slice(0, 4), [0, 1, 0, 1], '영상에는 소리를 담지 않는다'); await page.locator('#cam-go2').click(); await shut();
  eq([await pics(sid), await on(sid), (await dev())[4], (await t.s(sid)).gapMs || 0], [['p', 'v'], true, 0, 0], '둘 다 남고, 녹음은 끊기지 않았다'); await t.until(() => box.ups.length === 2, 8000, '올리기');

  step('카메라를 켠 채로 전화가 왔다 끊긴다');
  await open(); await phone.cut('call', 0); await t.wait(() => !!document.querySelector('#cam-rec.cut'), null, 12000, '멈춘 줄'); ok(/^녹음이 멈췄습니다 통화 중입니다\. 통화가 끝나면 이어집니다\.$/.test(await line()), '까닭을 말한다', await line()); eq(await page.locator('#cam-rec button').count(), 0, '저절로 이어지는 것이라 누를 것이 없다'); await t.shot('2-call');
  await phone.back(); await t.wait(() => /^녹음 중/.test((document.querySelector('#cam-rec') || {}).innerText || ''), null, 9000, '다시 녹음 중'); eq([await on(sid), await page.evaluate(() => !!document.querySelector('#cam-v'))], [true, true], '카메라를 닫지 않아도 이어진다');

  step('화면을 끄면 카메라만 닫힌다');
  await phone.hide(true); await t.sleep(300); eq((await dev())[1], 0, '카메라가 꺼진다'); await phone.jump(60000); await phone.hide(false); await t.sleep(1200); eq([await on(sid), await page.evaluate(() => !!document.querySelector('#cam-v'))], [true, false], '녹음은 이어지고 있다');
  await page.evaluate((id) => window.NG._t.finishLesson(id, {}), sid); await X.ended(sid, 12000); const s = await done(sid); eq([s.sttLost || 0, left(s)], [0, 2], '잃은 구간이 없고 사진도 그대로다'); await said();
  function left(x) { return ((x.pic || {}).media || []).length + x.entries.reduce((k, e) => k + (e.media || []).length, 0); }
});
