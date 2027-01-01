#!/usr/bin/env node
/* ZZJ) 수업 종료를 누르고 바로 화면을 끄거나 다른 앱으로 나감: 마이크만 열어 두어 남은 받아쓰기와 AI 정리가 끝까지 이어지고, 끝나면 마이크를 닫는다.
 *      흉내인 것: 아이폰의 사파리는 보이지 않는 화면을 재워 통신을 끊는다. 마이크가 열려 있는 동안에는 재우지 않는다. 여기서는 그 규칙을 fetch 에 걸어 둔다(asleep). 진짜 폰에서 그런지는 폰에서만 볼 수 있다 */
'use strict';
const D = require('./data');
const tab = require('./safari-tab');
require('./lib').flow('zzj-hold', '수업을 마치고 앱을 나감 → 마이크만 열어 두고 정리를 끝낸다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, full = { json: D.LESSON_AI };
  t.okNet.push(['/claude', 'net']);
  t.script.organize = [full]; t.script.plan = [{ json: D.PLAN }]; t.script.sttDefault = D.SEG1;
  t.secrets.texts = D.words(D.SEG1);
  await tab.install(t);
  await t.ctx.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    const m = navigator.mediaDevices, gum = m.getUserMedia.bind(m), all = window.__mics = [], f = window.fetch, MR = window.MediaRecorder, recs = window.__recs = []; window.__cuts = 0; window.__free = 0;
    m.getUserMedia = async (c) => { const s = await gum(c); s.getAudioTracks().forEach((x) => all.push(x)); return s; };
    window.MediaRecorder = class extends MR { constructor(...a) { super(...a); recs.push(this); } };
    window.__mic = () => [all.filter((x) => x.readyState === 'live').length, recs.filter((r) => r.state === 'recording').length];   // [열린 마이크, 담고 있는 녹음기]
    const asleep = () => !window.__free && document.hidden && !all.some((x) => x.readyState === 'live' && !x.muted), cut = () => { window.__cuts++; return new TypeError('Load failed'); };
    window.fetch = function (u, o) {
      if (asleep()) return Promise.reject(cut());
      return new Promise((yes, no) => {
        const i = setInterval(() => { if (asleep()) { clearInterval(i); no(cut()); } }, 40);
        f.call(window, u, o).then((r) => { clearInterval(i); yes(r); }, (e) => { clearInterval(i); no(e); });
      });
    };
  });
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), members: ['m_a', 'm_b'].map((id, i) => D.member17(id, ['김회원', '이회원'][i], { consent: D.consent(4, at) })), sessions: [], ledger: ['m_a', 'm_b'].map((id) => D.added(id, 20, at)) });
  const mic = () => page.evaluate(() => window.__mic()), hide = (h) => page.evaluate((v) => window.__hide(v), h), cuts = () => page.evaluate(() => window.__cuts), say = () => t.text('#ai-st');
  // 수업을 켜고 조금 말한 뒤 끝낸다. 끝낸 바로 뒤에 화면이 꺼진다
  const lesson = async (mid, before) => { const sid = await t.startLesson(mid); await t.segAge(2500); if (before) await before(sid); await t.endLesson(); return sid; };

  step('1) 수업 종료를 누르고 바로 화면을 끈다: 받아쓰기도 AI 정리도 꺼진 화면에서 끝난다');
  t.script.organize = [Object.assign({ delay: 5000 }, full)];
  const a = await lesson('m_a');
  eq(await mic(), [1, 0], '마이크는 열려 있고 아무것도 담지 않는다'); await t.wait(() => /AI가 일지를 정리하는 중|받아쓰기를 마무리하는 중/.test(document.querySelector('#ai-st').textContent), null, 5000, '정리하는 중');
  ok(/화면을 끄거나 다른 앱을 써도 됩니다/.test(await say()) && /소리는 담지 않습니다/.test(await say()) && !/켜 두세요/.test(await say()), '나가도 된다고 카드에 적혀 있다', await say()); await t.shot('1-leave');
  await hide(true); let s = await t.waitAi(a, 'ok', 30000); eq([await page.evaluate(() => document.hidden), await cuts(), t.aiCalls('organize').length], [true, 0, 1], '꺼진 화면에서 한 번에 끝났다');
  eq([s.tx.length, s.entries.map((x) => x.name)], [1, ['스쿼트']], '마지막 구간의 글과 거기서 찾은 운동이 들어와 있다');
  await t.waitPlan(a); await t.until(async () => (await mic())[0] === 0, 9000, '끝나면 마이크를 닫는다'); eq([await cuts(), await page.evaluate(() => window.NG.Rec.held())], [0, false], '다음 수업 계획까지 마친 뒤에 닫았다');
  await hide(false); await t.sleep(300); ok(/AI 정리 완료/.test(await say()), '다시 보면 정리되어 있다', await say());

  step('2) 꺼진 화면에서 통신이 한 번 끊겨도 저절로 다시 한다');
  const n = t.aiCalls('organize').length; t.script.organize = [{ abort: true }, { abort: true }, { abort: true }, full]; t.script.cutAll = true;
  const b = await lesson('m_b'); await hide(true);
  await t.wait((id) => { const x = window.NG.M.session(id); return x.aiState === 'wait' && x.aiTry >= 1; }, b, 25000, '첫 실패'); t.script.cutAll = false; t.script.organize = [full];
  await t.waitAi(b, 'ok', 25000); eq([await page.evaluate(() => document.hidden), await cuts()], [true, 0], '보지 않는 사이에 다시 물어 끝났다'); ok(t.aiCalls('organize').length > n + 1, '다시 물었다', t.aiCalls('organize').length - n);
  await t.waitPlan(b); await t.until(async () => (await mic())[0] === 0, 9000, '끝나면 마이크를 닫는다'); await hide(false);

  step('3) 견주기: 마이크를 닫으면 같은 자리에서 끊긴다. 그때는 돌아와서 이어 한다');
  t.script.organize = [Object.assign({ delay: 3000 }, full), full];
  const c = await lesson('m_a'); await t.wait((id) => window.NG.M.session(id).aiState === 'run', c, 9000, '정리 시작'); await page.evaluate(() => window.NG.Rec.release()); eq(await mic(), [0, 0], '마이크를 닫았다');
  await t.wait(() => /이 화면을 켜 두세요/.test(document.querySelector('#ai-st').textContent), null, 4000, '카드의 말도 바뀐다'); await hide(true);
  await t.wait((id) => window.NG.M.session(id).aiState === 'wait', c, 15000, '끊김'); ok(await cuts() > 0, '흉내가 정말로 끊는다', await cuts()); await t.sleep(4000); eq((await t.s(c)).aiState, 'wait', '보지 않는 동안에는 더 묻지 않는다');
  await hide(false); await t.waitAi(c, 'ok', 20000); await t.waitPlan(c);

  step('3-2) 열어 둔 마이크를 전화가 가져가 소리가 없다: 그 마이크로 말을 담지 않고 새로 열어 담는다');
  t.script.organize = [Object.assign({ delay: 7000 }, full), full]; const f = await lesson('m_b'); eq(await mic(), [1, 0], '열어 두었다'); const n3 = await page.evaluate(() => { const l = window.__mics.filter((x) => x.readyState === 'live'); l.forEach((x) => { Object.defineProperty(x, 'muted', { configurable: true, get: () => true }); x.dispatchEvent(new Event('mute')); }); return window.__mics.length; });
  await t.act('recap').first().click(); await page.waitForSelector('#recap-t'); t.script.stt = [{ dur: 3, turns: [{ sp: 0, t: '스쿼트 열두 개씩 두 세트 했습니다.' }] }]; await t.act('recapMic').click(); await t.wait(() => /다 말했으면/.test(document.querySelector('#recap-ctl').textContent), null, 8000, '녹음 중');
  eq([await mic(), await page.evaluate((k) => [window.__mics.length - k, window.__mics[k - 1].readyState], n3)], [[1, 1], [1, 'ended']], '소리 없는 마이크는 닫고 새 마이크로 담는다'); await t.sleep(1200); await t.act('recapMic').click(); await t.wait(() => /스쿼트 열두 개씩/.test(document.querySelector('#recap-t').value), null, 9000, '받아쓴 글');
  await t.closeSheet(); await t.waitAi(f, 'ok', 25000); await t.waitPlan(f); await t.until(async () => (await mic())[0] === 0, 12000, '할 일이 끝나면 새 마이크도 닫는다');

  step('3-3) 전화가 가져가 소리가 없는 마이크도 할 일이 끝나면 닫는다');
  t.script.organize = [Object.assign({ delay: 2500 }, full)]; const f2 = await lesson('m_b'); eq(await mic(), [1, 0], '열어 두었다'); await page.evaluate(() => window.__mics.filter((x) => x.readyState === 'live').forEach((x) => { Object.defineProperty(x, 'muted', { configurable: true, get: () => true }); x.dispatchEvent(new Event('mute')); }));
  await t.waitAi(f2, 'ok', 25000); await t.waitPlan(f2); await t.until(async () => (await mic())[0] === 0, 12000, '소리 없는 마이크를 닫는다');

  step('4) 정리가 끝나기 전에 다음 수업을 켠다: 마이크는 새 수업의 것이 되고 앞 수업의 정리는 이어진다');
  t.script.organize = [Object.assign({ delay: 6000 }, full)];
  const d = await lesson('m_a'), e = await t.startLesson('m_b'); eq([await mic(), await page.evaluate(() => [window.NG.Rec.isOn(), window.NG.Rec.held()])], [[1, 1], [true, false]], '마이크 하나로 새 수업을 녹음한다');
  await hide(true); await t.waitAi(d, 'ok', 30000); eq(await mic(), [1, 1], '정리가 끝나도 새 수업의 녹음은 그대로'); await hide(false);
  await page.evaluate(() => { Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }); }); await t.segAge(2500); t.script.organize = [full]; await t.endLesson();
  eq(await mic(), [0, 0], '아이폰의 홈 화면 앱은 나가면 마이크가 바로 끊기므로 열어 두지 않는다'); ok(/이 화면을 켜 두세요/.test(await say()) || /완료/.test(await say()), '켜 두라고 적는다', await say()); await t.waitAi(e, 'ok', 20000); await t.waitPlan(e);
});
