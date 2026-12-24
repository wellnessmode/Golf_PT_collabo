#!/usr/bin/env node
/* J) 모듈 사이의 틈: 마이크가 늦게 열리는 사이의 종료, 앱이 닫혀도 남는 말로 정리 글, 고친 숫자와 요약, 1.7 초안의 글에서 뺀 운동 이야기 */
'use strict';
const D = require('./data');
require('./lib').flow('j-edge', '늦게 열리는 마이크 · 말로 정리 초안 · 숫자 고치기 · 1.7 초안', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.secrets.texts = D.words(D.SEG1); t.script.stt = [D.SEG1]; t.script.sttDefault = { text: '' };
  t.script.organize = [{ json: D.organize({ exercises: [D.SQUAT], summary: D.LESSON_AI.summary.slice(0, 1).concat([{ text: '앉는 깊이가 깊어졌습니다.', about: ['스쿼트'] }]) }) }]; t.script.plan = [{ json: D.PLAN }];
  const now = Date.now(), at = now - 10 * D.DAY;
  const old = D.session17('s_old', 'm_a', now - 5 * 3600000, { status: 'draft', summary: '오늘은 벤치프레스를 45kg로 했습니다. 랫풀다운도 30kg로 했습니다. 자세가 7.5도 좋아졌습니다.', coaching: '랫풀다운에서 어깨 내리기\n가슴 펴기', edited: {},
    tx: [{ q: 1, t: '오늘은 가슴 운동부터 하겠습니다' }], entries: [D.entry17('벤치프레스', '가슴', [[45, 8]]), D.entry17('랫풀다운', '등', [[30, 15]], { src: 'ai', touched: undefined, aiNew: true })] });
  old.confirm = D.auto(old, 3);
  const old2 = JSON.parse(JSON.stringify(old)); old2.id = 's_old2'; old2.startAt -= D.DAY; old2.endAt -= D.DAY;
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [old, old2], ledger: [D.added('m_a', 20, at), D.usedBy(old), D.usedBy(old2)] });

  step('1.7 초안에서 아님 → 글에서도 그 운동 이야기가 빠진다');
  await t.go('#/review/s_old');
  await t.answer('랫풀다운', 'aiNo');
  let s = await t.s('s_old');
  eq([s.summary, s.coaching], ['오늘은 벤치프레스를 45kg로 했습니다. 자세가 7.5도 좋아졌습니다.', '가슴 펴기'], '남은 운동 이야기만 남음');
  eq([await t.field('summary'), await t.field('coaching')], [s.summary, s.coaching], '화면의 칸도 같음');
  await t.go('#/review/s_old2');
  await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/);
  await page.locator('#sheet-root [data-act="finDrop"]').click();
  await t.wait(() => window.NG.M.session('s_old2').status === 'done', null, 6000, '확정');
  ok(!/랫풀다운/.test(JSON.stringify((await t.payload('s_old2'))).replace(/"np":.*$/, '')), '빼고 확정해도 회원 글에 남지 않는다', await t.payload('s_old2'));

  step('마이크가 열리기 전에 수업을 끝내면 녹음이 시작되지 않는다');
  await t.fastSegments();
  await page.evaluate(() => { const m = navigator.mediaDevices, o = m.getUserMedia.bind(m); window.__st = []; window.__wait = 2500; m.getUserMedia = async (c) => { if (window.__wait) await new Promise((r) => setTimeout(r, window.__wait)); const x = await o(c); window.__st.push(x); return x; }; });
  await t.tapStart('m_a');
  await t.wait(() => /^#\/lesson\//.test(location.hash) && document.querySelector('[data-act="endLesson"]'), null, 8000, '수업 화면');
  eq(await page.evaluate(() => window.NG.Rec.isOn()), false, '아직 마이크를 여는 중');
  await t.endLesson();
  await t.wait(() => window.__st.length > 0, null, 8000, '늦게 열린 마이크'); await t.sleep(500);
  eq(await page.evaluate(() => [window.NG.Rec.isOn(), window.__st.filter((x) => x.getTracks().some((k) => k.readyState === 'live')).length, !!document.querySelector('#sheet-root .sheet')]), [false, 0, false], '녹음도 켜진 마이크도 실패 창도 없다');
  await page.evaluate(() => { window.__wait = 0; });

  step('수업 → 요약의 숫자를 고친 카드에 맞춘다');
  const sid = await t.startLesson('m_a'); await t.segAge(3000);
  await t.endLesson(); await t.waitAi(sid, 'ok', 30000);
  s = await t.s(sid);
  ok(s.recLog && s.recLog.some((x) => x.k === 'stop') && s.recLog.some((x) => x.k === 'seg'), '녹음 기록에 마지막 구간과 끝이 들어 있다', s.recLog);
  await t.answer('스쿼트', 'aiOk');
  ok(/20kg/.test(await t.field('summary')), '처음 요약은 20kg', await t.field('summary'));
  const sq = (await t.s(sid)).entries.find((e) => e.name === '스쿼트').id, w = page.locator('#entries [data-inp="setw"][data-e="' + sq + '"]');
  eq(await w.count(), 3, '스쿼트 세 세트');
  await page.locator('#entries .ex[data-e="' + sq + '"] details[data-ned] > summary').click();   // 확인한 AI 운동은 접혀 있다: 펼쳐서 고친다
  for (let i = 0; i < 3; i++) { await w.nth(i).fill('25'); await w.nth(i).dispatchEvent('change'); }
  ok(!/20kg/.test(await t.field('summary')) && /깊이가 깊어졌습니다/.test(await t.field('summary')), '25kg 로 고치면 20kg 라고 한 문장은 빠지고 나머지는 남는다', await t.field('summary'));

  step('말로 정리하기에 적던 글은 앱을 다시 열어도 남는다');
  await t.act('recap').click(); await page.waitForSelector('#recap-t');
  await page.fill('#recap-t', '런지 10개 두 세트도 했습니다'); 
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await t.sleep(300);   // 창을 닫지 않은 채 앱이 꺼진다
  await t.reload(); await t.go('#/review/' + sid); await t.act('recap').click();
  eq(await page.inputValue('#recap-t'), '런지 10개 두 세트도 했습니다', '다시 연 앱에서도 그 글이 보인다');
  eq((await t.s(sid)).recap, undefined, '반영을 누르기 전에는 정리에 쓰지 않는다');
  ok(JSON.stringify(await t.payload(sid)).indexOf('두 세트도') < 0, '회원에게 나가는 내용에도 없다');
  await t.closeSheet();
});
