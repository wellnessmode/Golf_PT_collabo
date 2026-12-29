#!/usr/bin/env node
/* ZO) 아이폰의 사파리로 열어 폰을 잠근 채 하는 수업. 화면을 꺼도 녹음이 이어지는 폰인지는 수업에서 본 것만 말한다:
 *     화면이 꺼진 채 녹음한 구간에 소리가 제 길이만큼 있고 말이 나왔을 때만 · 끊긴 것을 보면 지운다 · 여는 방식마다 따로 · 백업으로 다른 기기에 옮기지 않는다 */
'use strict';
const D = require('./data');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
require('./lib').flow('zo-dark', '사파리로 열어 폰을 잠근 채 하는 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, bar = () => t.text('#recbar'), NOTE = /이 폰은 화면을 꺼도 녹음이 이어집니다\. \d+\/\d+\(.\) 수업에서 확인했습니다\./;
  // 같은 말을 되풀이하면 앱이 헛글로 보고 줄인다: 모두 다른 문장으로
  const SAY = ['무릎은 발끝 방향으로 두고 천천히 내려가겠습니다', '허리를 세우고 배에 힘을 주세요', '올라올 때 숨을 내쉽니다', '어깨가 올라가지 않게 내려 두세요', '발바닥 전체로 바닥을 밀어 봅니다', '이번에는 무게를 조금 올려 보겠습니다', '팔꿈치는 몸 옆에 붙여 주세요', '마지막 세트는 여덟 번만 하겠습니다', '엉덩이를 뒤로 빼면서 앉으세요', '시선은 정면을 보세요', '쉬는 시간은 일 분입니다', '반대쪽도 똑같이 해 보겠습니다', '손목이 꺾이지 않게 잡으세요', '등을 바닥에 붙이고 시작합니다', '아주 잘하셨습니다 물 한 모금 드세요'].join('. ');
  const long = (n) => { if (n > SAY.length) throw new Error('글이 모자람'); return SAY.slice(0, n); }; t.secrets.texts = SAY.split('. '); t.script.sttDefault = { text: '' };
  await t.ctx.addInitScript((ua) => {
    Object.defineProperty(navigator, 'userAgent', { get: () => ua }); Object.defineProperty(navigator, 'storage', { value: { persist: async () => true } });   // 저장소 보호를 켜 주어도, 오래 열지 않은 곳의 자료를 지우는 일은 막지 못한다
    window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
  }, UA);
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });
  // 화면이 꺼져 있던 구간 하나를 받아쓴다. 앱이 엔진에 알려 준 소리의 길이를 돌려준다
  let sid = ''; const piece = async (hiddenMs, dur, n, o) => {
    const was = (await t.s(sid)).sttOk || 0; t.script.stt = [{ text: long(n), dur }];
    await page.evaluate(([id, i]) => { const A = window.NG.AI, f = A.__f || (A.__f = A.stt); A.stt = (b, x) => { window.__ms = x.ms; return f(b, x); }; window.NG._t.Q.last = 0; return window.NG._t.enqueue(id, new Blob([new Uint8Array(9000)], { type: 'audio/mp4' }), i); },
      [sid, Object.assign({ at: Date.now() - 180000, ms: 180000, n: 0, peak: 0, act: 0, mutedMs: 0, hiddenMs }, o)]);
    await t.until(async () => (await t.s(sid)).sttOk === was + 1, 9000, '받아쓴 구간'); return page.evaluate(() => window.__ms);
  };

  step('아직 모르는 폰: 이어진다고 하지 않는다');
  await t.go('#/'); ok(/“홈 화면에 추가”로 만든 아이콘으로 열어야 알림을 켤 수 있습니다/.test(await t.text('#alert-home')), '오늘 화면은 알림을 받는 길을 권한다', await t.text('#alert-home'));
  await t.go('#/settings'); await t.until(async () => /사파리는 7일 동안 열지 않은 앱의 자료를 지울 수 있습니다/.test(await t.text('#app')), 4000, '사파리로 연 화면에서 하는 말'); ok(/저장소 보호 켜짐/.test(await t.text('#app')), '저장소 보호가 켜져 있어도 말한다'); ok(/홈 화면에 추가한 뒤 그 아이콘으로 연 앱에서만 쓰세요/.test(await t.text('#app')), '쓰던 안내 그대로');
  sid = await t.startLesson('m_a'); ok(!NOTE.test(await bar()), '녹음 줄에 아무 말이 없다', await bar());

  step('이것만으로는 알 수 없다');
  eq(await piece(180000, 4, 90), 0, '화면이 꺼져 있던 시간은 소리가 있었다고 세지 않는다'); ok(!NOTE.test(await bar()), '3분 구간에 소리가 4초뿐: 잠그기 직전의 말이다');
  await piece(180000, 130, 250); ok(!NOTE.test(await bar()), '3분 구간에 소리가 2분 남짓뿐이다');
  await piece(120000, 179, 250); ok(!NOTE.test(await bar()), '1분은 켜져 있었다: 그때 한 말일 수 있다');
  await piece(180000, 179, 30); ok(!NOTE.test(await bar()), '글이 거의 없다'); await piece(180000, null, 250); ok(!NOTE.test(await bar()), '엔진이 소리의 길이를 말해 주지 않았다');
  await piece(180000, 179, 250, { mutedMs: 60000 }); ok(!NOTE.test(await bar()), '그사이 마이크가 꺼졌다');

  step('잠근 3분이 온전히 글로 나왔다');
  await piece(179000, 178, 200); await t.wait((r) => new RegExp(r).test(document.querySelector('#recbar').textContent), NOTE.source, 4000, '녹음 줄이 말함'); await t.shot('1-note');
  eq(await piece(180000, 179, 90), 180000, '이제 화면이 꺼져 있던 시간도 소리로 센다');
  await t.reload(); await t.wait(() => window.NG.Rec.isOn(), null, 15000, '녹음이 이어짐'); ok(NOTE.test(await bar()), '앱을 다시 열어도 안다', await bar());
  eq(await page.evaluate(async () => (await window.NG.DB.exportAll()).data.kv.some((r) => r.key === 'dark')), false, '백업 파일에는 담지 않는다');
  eq(await page.evaluate(() => { Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }); const v = window.NG.darkOk(); delete navigator.standalone; return [v, window.NG.darkOk() > 0]; }), [0, true], '홈 화면 앱으로 열면 다시 모른다');
  await t.go('#/help'); ok(/이 폰은 화면을 꺼도 녹음이 이어집니다\(\d+\/\d+\(.\) 수업에서 확인\)/.test(await t.text('#app')), '사용법도 그렇게 말한다');
  await t.go('#/settings'); ok(/따로 저장되니, 지금 연 이 앱에서만 쓰세요/.test(await t.text('#app')) && !/홈 화면에 추가한 뒤 그 아이콘으로 연 앱에서만/.test(await t.text('#app')), '홈 화면 앱으로 옮기라고 하지 않는다');

  step('화면이 꺼진 사이에 녹음이 비었다');
  const gone = async (ms) => { await page.evaluate((n) => { const R = window.NG.Rec, f = R.gapMs; window.__hide(true); R.gapMs = () => f.call(R) + n; window.__hide(false); R.gapMs = f; }, ms); return page.evaluate(() => window.NG.darkOk() > 0); };
  await t.go('#/lesson/' + sid); eq([await gone(3000), await gone(20000)], [true, false], '몇 초는 두고, 길게 비면 지운다'); await t.wait((r) => !new RegExp(r).test(document.querySelector('#recbar').textContent), NOTE.source, 4000, '녹음 줄에서 사라짐');
  await piece(179000, 178, 200); eq(await page.evaluate(() => window.NG.darkOk() > 0), true, '다시 이어지면 다시 말한다'); await piece(180000, 20, 40); eq(await page.evaluate(() => window.NG.darkOk()), 0, '잠근 3분에 소리가 20초뿐이면 지운다');
  await piece(179000, 178, 200); await t.endLesson(); await t.go('#/'); ok(!/홈 화면에 추가/.test(await t.text('#alert-home')), '잠가도 이어지는 폰에는 알림 때문에 옮기라고 권하지 않는다', await t.text('#alert-home'));
});
