#!/usr/bin/env node
/* I) 예전 동의(3판) 회원과 새 받아쓰기. (지시서의 "H 추가 시험" — 이름 H 는 진짜 워커 시험이 먼저 썼다)
 * Scribe 가 없는 서버(옛 워커 · Groq 키만)에서는 다시 서명하라는 창이 끝까지 뜨지 않고, Scribe 가 생기면 수업을 시작할 때 한 번 묻는다.
 * '기존 받아쓰기로 시작'을 고르면 녹음은 모두 eng=groq 로만 가고 그날은 그 회원에게 다시 묻지 않는다. 새 문구로 서명하면 새 엔진으로 간다. */
'use strict';
const D = require('./data');
require('./lib').flow('i-consent', '예전 동의(3판) 회원 · 다시 서명 창 · eng=groq', { mode: 'legacy' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.secrets.texts = D.words(D.SEG1); t.script.stt = []; t.script.sttDefault = D.SEG1;
  t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }];
  t.okNet.push(['/__ver', 404], ['/claude', 400]);
  const at = Date.now() - 30 * D.DAY;
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(3, at) }), D.member17('m_b', '이회원', { consent: D.consent(3, at) })], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)] });
  await t.fastSegments();
  const sent = () => t.requests('stt').filter((r) => r.size);
  const caps = async (mode) => { t.script.mode = mode; return page.evaluate(async () => (await window.NG.AI.capsLoad(true)).stt); };
  // 수업 시작을 누르고, 수업 화면이 되었는지 동의 창이 떴는지 본다
  const tap = async (mid) => {
    await t.tapStart(mid);
    await t.until(() => page.evaluate(() => (/^#\/lesson\//.test(location.hash) && !!document.querySelector('#recbar')) || !!document.querySelector('#sheet-root [data-act="startOld"]')), 8000, '수업 화면 또는 동의 창');
    await t.sleep(250);   // 창이 늦게 떠도 잡는다
    return page.evaluate(() => (document.querySelector('#sheet-root [data-act="startOld"]') ? 'sheet' : 'lesson'));
  };
  const lesson = async () => {   // 이미 시작한 수업: 녹음을 조금 하고 끝낸다. 보낸 엔진 제한 값을 돌려준다
    await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음 켜짐');
    const sid = await page.evaluate(() => window.NG.M.live().id), n = sent().length;
    const note = await page.evaluate(() => /예전 동의 문구라 기존 받아쓰기로/.test(document.querySelector('#recbar').textContent));
    await t.segAge(2500); await t.endLesson();
    await t.until(() => sent().length > n, 15000, '녹음 보내기');
    await t.wait((id) => !window.NG.pendingOf(id), sid, 10000, '받아쓰기 끝');
    return { sid, note, eng: sent().slice(n).map((r) => r.eng), tx: (await t.s(sid)).tx.map((x) => x.eng) };
  };

  step('지금 배포된 옛 워커: 묻지 않는다');
  eq((await caps('legacy')).v, 0, '옛 워커로 알아봄');
  eq(await tap('m_a'), 'lesson', '창 없이 바로 수업이 시작된다');
  let r = await lesson();
  eq([r.note, r.eng], [false, ['groq']], '녹음 줄에도 동의 안내가 없고 eng=groq 로 보냄');

  step('새 워커, ElevenLabs 키 없음: 묻지 않는다');
  eq((await caps('groq')).engines, ['groq'], 'Groq 만 있는 새 워커');
  eq(await tap('m_a'), 'lesson', '창 없이 바로 수업이 시작된다');
  r = await lesson(); eq([r.note, r.eng, r.tx], [false, ['groq'], ['whisper-large-v3']], '안내 없음 · eng=groq');

  step('새 워커 + Scribe: 시작할 때 묻는다');
  ok((await caps('scribe')).engines.indexOf('scribe') >= 0, 'Scribe 가 생긴 서버');
  eq(await tap('m_a'), 'sheet', '동의 문구가 바뀌었다는 창이 뜬다');
  const tx = await t.text('#sheet-root');
  ok(/동의 문구가 바뀌었습니다/.test(tx) && /새 문구로 동의 받기/.test(tx) && /기존 받아쓰기로 시작/.test(tx), '창의 글과 두 갈래', tx);
  eq(await page.evaluate(() => [!!window.NG.M.live(), window.NG.Rec.isOn()]), [false, false], '고르기 전에는 수업도 녹음도 시작하지 않는다');
  await t.shot('1-sheet');
  await page.locator('#sheet-root [data-act="startOld"]').click();
  r = await lesson();
  eq([r.note, r.eng, r.tx], [true, ['groq'], ['whisper-large-v3']], '기존 받아쓰기로 시작 → eng=groq, 녹음 줄에 한 줄 안내');

  step('같은 날 같은 회원에게는 다시 묻지 않는다');
  eq(await tap('m_a'), 'lesson', '두 번째 수업은 창 없이 시작');
  r = await lesson(); eq(r.eng, ['groq'], '그래도 eng=groq 는 그대로');
  await t.reload(); await t.fastSegments(); await caps('scribe');
  eq(await tap('m_a'), 'lesson', '앱을 다시 열어도 묻지 않는다');
  r = await lesson(); eq(r.eng, ['groq'], 'eng=groq');

  step('다른 회원 · 다음 날');
  eq(await tap('m_b'), 'sheet', '다른 회원에게는 묻는다');
  await t.closeSheet();
  await page.evaluate(() => { window.NG.S.set.csAsk = { m_a: '2026-01-01' }; return window.NG.M.saveSet(); });
  eq(await tap('m_a'), 'sheet', '날짜가 바뀌면 다시 묻는다');

  step('새 문구로 서명하면 새 받아쓰기로');
  await page.locator('#sheet-root a[href^="#/consent/"]').click();
  await page.waitForSelector('#sign');
  await t.consent('m_a');
  eq(await page.evaluate(() => window.NG.M.member('m_a').consent.v), 5, '5판 동의');
  await t.wait(() => /^#\/lesson\//.test(location.hash) && !!document.querySelector('#recbar'), null, 8000, '서명한 뒤 수업 화면(수업 시작에서 온 동의서)');
  r = await lesson(); eq([r.note, r.eng, r.tx], [false, ['v5'], ['scribe_v3']], '그 수업이 바로 시작되고, 서버가 정한 새 차례로 보내 ElevenLabs 로 받아씀');
  eq(sent().filter((x) => x.engine === 'scribe_v3').length, 1, '예전 동의로 한 녹음 가운데 새 업체로 간 것은 없다');
  eq(await tap('m_a'), 'lesson', '다음 수업부터는 더 묻지 않는다');
});
