#!/usr/bin/env node
/* ZZS) 수업 화면의 “사진·영상”: 녹음하는 중에 찍어도 녹음이 끊기지 않는다. 폰이 카메라를 켜며 마이크를 막아도 저절로 이어지고, 손으로 눌러야 하면 카메라 창이 그렇게 말한다 ·
 *      화면이 꺼지거나 오래 두면 카메라만 닫힌다. 흉내인 것은 shots-lib.js 에 적었다 */
'use strict';
const D = require('./data'), H = require('./shots-lib');
require('./lib').flow('zzs-camera', '녹음하면서 사진·영상 찍기', { mode: 'scribe', ctx: { viewport: { width: 390, height: 664 } } }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY;
  t.script.sttDefault = D.SEG1; t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }]; t.secrets.texts = D.words(D.SEG1);
  const box = await H.store(t); await H.phone(t);
  const mem = (id, n, o) => D.member17(id, n, Object.assign({ consent: D.consent(6, at) }, o));
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), sessions: [], members: [mem('m_a', '김회원'), mem('m_b', '이회원', { consent: Object.assign(D.consent(4, at), { media: false }) }), mem('m_c', '박회원', { noMedia: { at, by: '박트레이너' } }), mem('m_d', '최회원', { consent: null })],
    ledger: ['m_a', 'm_b', 'm_c', 'm_d'].map((x) => D.added(x, 30, at)) });
  const dev = () => page.evaluate(() => window.__dev()), pics = (sid) => page.evaluate((i) => ((window.NG.M.session(i).pic || {}).media || []).map((x) => x.t), sid), cut = () => page.evaluate(() => [window.NG.Rec.gapMs(), window.NG.Rec.holes().length, window.NG.Rec.needTap()]);
  const ev = () => page.evaluate(() => window.NG.Rec.log().map((x) => x.k).filter((k) => /^(cam|camoff|mute|unmute|ended|reacq-ok|reacq-fail|needtap)$/.test(k)).join(' ')), line = () => page.evaluate(() => { const b = document.querySelector('#cam-rec'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const face = (q) => page.evaluate((x) => getComputedStyle(document.querySelector(x)).backgroundColor, q), ORANGE = 'rgb(255, 107, 0)', say = () => page.evaluate(() => document.querySelector('#toast-root').innerText);
  const open = async () => { await t.act('camOpen').first().click(); await page.waitForSelector('#cam-v'); await t.wait(() => { const v = document.querySelector('#cam-v'); return v && v.videoWidth > 0; }, null, 8000, '카메라 화면'); await t.sleep(600); }, shut = () => t.wait(() => !document.querySelector('#cam-v'), null, 5000, '카메라 창이 닫힘');

  step('1) 수업 화면 맨 아래에 늘 보인다');
  const a = await t.startLesson('m_a'); await t.segAge(1500);
  eq(await page.evaluate(() => ['camOpen', 'endLesson'].map((k) => { const b = document.querySelector('.foot [data-act="' + k + '"]'), r = b.getBoundingClientRect(); return [b.innerText.trim(), r.top > 0 && r.bottom <= innerHeight, r.height >= 56, r.width >= 150]; })), [['사진·영상', true, true, true], ['수업 종료', true, true, true]], '첫 화면에 두 버튼이 나란히 보인다');

  step('2) 사진과 영상을 찍는 동안 녹음은 그대로다');
  const d0 = await dev(); eq(d0.slice(0, 4), [1, 0, 1, 0], '마이크 하나로 녹음하고 있다');
  await open(); eq((await dev()).slice(0, 4), [1, 1, 1, 0], '카메라를 켜도 그 마이크로 녹음이 이어진다'); ok(/^녹음 중 \d+:\d\d$/.test(await line()), '카메라 창에 녹음 중이라고 보인다', await line());
  { const c0 = await line(); await t.sleep(1500); ok((await line()) !== c0, '시계가 간다', [c0, await line()]); } eq([await face('#cam-go'), (await face('#cam-go2')) === ORANGE], [ORANGE, false], '주황 단추는 사진 찍기 하나다'); await t.shot('1-cam');
  await page.locator('#cam-go').click(); await shut(); eq([await pics(a), await dev()], [['p'], [1, 0, 1, 0, d0[4]]], '사진 한 장. 카메라는 꺼지고 마이크는 새로 열지 않았다');
  await open(); await page.locator('#cam-go2').click(); await t.wait(() => /멈추기/.test(document.querySelector('#cam-go2').innerText), null, 4000, '멈추기'); await t.sleep(1300);
  eq([(await dev()).slice(0, 4), await page.evaluate(() => [getComputedStyle(document.querySelector('#cam-go')).display, getComputedStyle(document.querySelector('.cam-flip')).display, document.querySelector('#cam-t').hidden, /^[89]초$/.test(document.querySelector('#cam-t').innerText)])], [[1, 1, 1, 1], ['none', 'none', false, true]], '찍는 동안에는 멈추기와 남은 시간만 보이고, 소리 녹음도 함께 이어진다'); await t.shot('2-film');
  await page.locator('#cam-go2').click(); await shut(); eq([await pics(a), await dev()], [['p', 'v'], [1, 0, 1, 0, d0[4]]], '영상 하나. 녹음기는 그대로다');
  eq([await cut(), await ev()], [[0, 0, false], 'cam camoff cam camoff'], '끊긴 시간이 없고, 카메라를 켜고 끈 때가 녹음 기록에 남는다');
  await t.until(() => box.ups.length === 2, 8000, '올리기'); eq(await page.evaluate(() => [document.querySelector('#cam-n').innerText, document.querySelectorAll('#shots [data-act="mediaView"]').length]), ['2', 2], '버튼에 찍은 수가, 수업 화면에 찍은 것이 보인다');

  step('3) 카메라를 켤 때 폰이 마이크를 막는다: 카메라를 닫는 순간 다시 잡는다');
  await page.evaluate(() => { window.__camHit = 'mute'; }); await open(); eq(await dev(), [1, 1, 1, 0, d0[4]], '아직 막힌 마이크를 쥐고 있다'); await page.evaluate(() => { window.__camHit = ''; }); await page.locator('#cam-go').click(); await shut();
  await t.until(async () => (await dev())[4] === d0[4] + 1, 2500, '마이크를 새로 연다'); await t.sleep(400); eq([(await dev()).slice(0, 4), (await cut())[2]], [[1, 0, 1, 0], false], '누른 그때 마이크를 다시 잡아 녹음한다'); ok((await cut())[0] < 6000, '빈 시간은 몇 초뿐이다', await cut()); ok(/mute.*reacq-ok/.test(await ev()), '기록에도 남는다', await ev());

  step('4) 카메라가 마이크를 빼앗는다: 카메라 창이 열려 있는 사이에도 저절로 다시 잡는다');
  await page.evaluate(() => { window.__camHit = 'end'; }); await open(); await page.evaluate(() => { window.__camHit = ''; }); await t.until(async () => (await dev())[0] === 1, 6000, '마이크를 다시 연다'); eq([(await dev()).slice(0, 3), (await line()).slice(0, 4)], [[1, 1, 1], '녹음 중'], '카메라를 켠 채로 녹음이 이어진다');
  await t.act('camClose').click(); await shut(); eq(await pics(a), ['p', 'v', 'p'], '닫기만 누르면 아무것도 남지 않는다');

  step('5) 폰이 눌러 줘야 마이크를 연다: 카메라 창이 그렇게 말하고, 누르면 이어진다');
  await page.evaluate(() => { window.__camHit = 'end'; window.__noMic = true; }); await open(); await page.evaluate(() => { window.__camHit = ''; }); await t.wait(() => !!document.querySelector('#cam-rec.cut'), null, 20000, '멈춘 줄'); await t.sleep(500);
  eq([await line(), await face('#cam-rec .rec-warn'), (await face('#cam-go')) === ORANGE], ['녹음이 멈췄습니다 눌러서 이어가기', ORANGE, false], '주황은 이어가기 하나로 옮겨 간다'); ok(!/녹음이 멈췄/.test(await say()), '같은 말을 알림으로 또 하지 않는다', await say()); await t.shot('3-cut');
  await page.evaluate(() => { window.__noMic = false; }); await page.locator('#cam-rec [data-act="recHeal"]').click(); await t.wait(() => /^녹음 중/.test((document.querySelector('#cam-rec') || {}).innerText || ''), null, 8000, '다시 녹음 중'); await t.sleep(500); eq([(await dev()).slice(0, 3), await face('#cam-go')], [[1, 1, 1], ORANGE], '창을 닫지 않고 그 자리에서 이어졌다');
  await page.locator('#cam-go').click(); await shut(); eq(await pics(a), ['p', 'v', 'p', 'p'], '이어서 찍는다');

  step('6) 화면이 꺼지면 카메라만 닫는다. 찍던 영상은 거기까지 남는다');
  await open(); await page.evaluate(() => window.__hide(true)); eq((await dev()).slice(0, 3), [1, 0, 1], '카메라가 꺼지고 마이크는 그대로다'); await page.evaluate(() => window.__hide(false)); await t.sleep(900); eq([(await dev()).slice(0, 3), await page.evaluate(() => !!document.querySelector('#cam-v'))], [[1, 0, 1], false], '돌아와도 녹음 중이다');
  await open(); await page.locator('#cam-go2').click(); await t.sleep(1500); await page.evaluate(() => window.__hide(true)); await shut(); await page.evaluate(() => window.__hide(false)); await t.sleep(900); eq([await pics(a), (await dev()).slice(0, 4)], [['p', 'v', 'p', 'p', 'v'], [1, 0, 1, 0]], '찍던 영상이 남았다');
  await open(); await page.evaluate(() => { window.NG.ui.cam.at -= 130000; }); await shut(); ok(/찍지 않아 카메라를 닫았습니다/.test(await say()), '2분 동안 찍지 않으면 닫고 알린다', await say()); eq((await dev()).slice(0, 3), [1, 0, 1], '카메라만 꺼지고 녹음은 그대로다');

  step('7) 수업을 마치면 찍은 것이 일지에 있다');
  await t.endLesson(); await t.waitAi(a, 'ok'); await t.sleep(300); eq(await page.evaluate((i) => { const s = window.NG.M.session(i), n = (l) => (l || []).length; return n((s.pic || {}).media) + s.entries.reduce((k, e) => k + n(e.media), 0); }, a), 5, '하나도 잃지 않았다');
  await t.until(() => box.ups.length === 5, 8000, '모두 올림'); eq(box.dels, [], '지운 것이 없다');

  step('8) 동의: 말로 받으면 그 자리에서 열리고, 찍지 않기로 한 회원과 동의 전인 회원은 열리지 않는다');
  const b = await t.startLesson('m_b'); await t.act('camOpen').first().click(); await t.sheet(/사진·영상 촬영 동의/); await t.act('camOkSave').click(); await page.waitForSelector('#cam-go2'); await t.wait(() => { const v = document.querySelector('#cam-v'); return v && v.videoWidth > 0; }, null, 8000, '카메라 화면'); await t.sleep(600); await page.locator('#cam-go').click(); await shut(); eq([await pics(b), await page.evaluate(() => window.NG.M.member('m_b').mediaOk.how)], [['p'], 'verbal'], '말로 동의받음 → 사진'); await t.endLesson(); await t.waitAi(b, 'ok');
  for (const [m, re] of [['m_c', /찍지 않기로 했습니다/], ['m_d', /동의 전이라/]]) {
    if (m === 'm_c') await t.startLesson(m); else { await t.tapStart(m); await t.act('recSkip').click(); await t.sleep(600); }
    await t.act('camOpen').first().click(); await t.sleep(500); eq([re.test(await page.evaluate(() => document.querySelector('#toast-root').innerText + document.querySelector('#sheet-root').innerText)), await page.evaluate(() => !!document.querySelector('#cam-v')), (await dev())[1]], [true, false, 0], m === 'm_c' ? '찍지 않기로 한 회원' : '동의 전인 회원');
    if (await page.evaluate(() => !!document.querySelector('#sheet-root .sheet'))) await t.closeSheet(); await t.endLesson(); await t.sleep(300);
  }
});
