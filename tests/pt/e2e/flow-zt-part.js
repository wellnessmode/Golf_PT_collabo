#!/usr/bin/env node
/* ZT) 운동의 부위: 부위를 몰라 '기타'로 저장된 운동이 목록에 들어오면 목록의 부위로 보인다(벤치 딥스 → 팔) ·
 *     지난 기록이 '기타'여도 새로 넣는 운동은 목록의 부위다 · 목록에 없는 운동을 확인 항목에서 넣으면 정리할 때 적어 둔 부위가 남는다 ·
 *     시작하면서 말한 15개 3세트: 열넷에서 "오케이"로 끝내도 카드가 숫자를 의심하지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zt-part', '운동의 부위', { mode: 'scribe' }, async (t) => {
  const { page, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY, Q = '짐스틱 크로스 워크 할게요 열두 개';
  const sus = (name, o) => Object.assign({ name, part: '하체', why: '확실하지 않음', q: Q, seg: 1, said: name, unit: 'rep', sets: [{ w: null, r: 12 }], fb: null }, o);
  const ai2 = (l) => ({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: l || [] });
  const les = (id, h, o) => { const s = D.session17(id, 'm_a', now - h * 3600000, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' }, tx: [{ t: Q + '. 하나 둘 셋', at: 0, q: 1 }], aiTx: 1, seq: 1, sttOk: 1 }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const S = [les('old', 50, { status: 'done', entries: [D.entry17('벤치 딥스', '기타', [[null, 15], [null, 15], [null, 14]])] }),
    les('new', 3, { entries: [D.entry17('스쿼트', '하체', [[20, 12]])], next: { focus: '', by: 'rule', items: [{ name: '벤치 딥스', part: '기타', unit: 'rep', sets: 3, reps: 15, w: null, note: '' }] },
      ai2: ai2([sus('짐스틱 크로스 워크'), sus('짐스틱 사이드 워크', { q: '', seg: -1, part: '전신' }), sus('짐스틱 로우 무브', { part: undefined }), sus('짐스틱 당기기', { part: '등', miss: [{ k: 'r', v: 12 }] })]) })];
  const C14 = '하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열 열하나 열둘 열셋 열넷', BD = '벤치 딥스 15개씩 3세트 하겠습니다';
  S.push(les('ai', 1, { entries: [], tx: [{ t: BD + '. ' + C14 + ' 오케이. 쉬고 갈게요. ' + C14 + ' 열다섯. 마지막 세트. ' + C14 + ' 오케이 수고하셨어요. ' + Q + '. 하나 둘 셋', at: 0, q: 1 }] }));
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 20, at)].concat(S.map(D.usedBy)) });
  const parts = async (sid) => (await t.s(sid)).entries.map((e) => [e.name, e.part]), tag = (name) => page.evaluate((n) => { const c = [...document.querySelectorAll('#entries .ex')].filter((x) => x.querySelector('.ex-n').textContent === n)[0]; return c ? c.querySelector('.tag').textContent : ''; }, name);

  step("앞 버전이 '기타'로 저장한 벤치 딥스: 열면 목록의 부위로 보인다"); await t.go('#/review/old'); await page.waitForSelector('#entries .ex'); eq([await tag('벤치 딥스'), await parts('old')], ['팔', [['벤치 딥스', '팔']]], '카드의 부위'); eq((await t.s('old')).entries[0].sets.map((x) => x.r), [15, 15, 14], '숫자는 그대로다');

  step('지난 기록이 있는 운동을 새로 넣는다'); await t.go('#/review/new'); await page.waitForSelector('#ai-card'); eq((await t.s('new')).next.items.map((x) => x.part), ['팔'], '다음 계획의 부위');
  await page.locator('[data-act="addEx"]').first().click(); await page.waitForSelector('[data-inp="exq"]'); await page.fill('[data-inp="exq"]', '벤치딥'); await t.sleep(200); await page.locator('#exlist [data-act="exPick"]').first().click(); await t.sleep(300);
  eq(await parts('new'), [['스쿼트', '하체'], ['벤치 딥스', '팔']], '“벤치딥”으로 찾아 넣은 운동은 팔이다');

  step('확인이 필요한 항목에서 넣는다'); const add = async () => { await page.locator('#ai-card [data-act="susAdd"]').first().click(); await t.sleep(300); };
  for (let i = 0; i < 4; i++) await add();
  eq((await parts('new')).slice(2).sort(), [['짐스틱 당기기', '등'], ['짐스틱 로우 무브', '기타'], ['짐스틱 사이드 워크', '전신'], ['짐스틱 크로스 워크', '하체']], '목록에 없는 운동도 정리할 때 적어 둔 부위가 남는다'); eq(await tag('짐스틱 크로스 워크'), '하체', '카드의 부위');

  step('AI 가 정리한다: 목록에 있는 운동은 목록의 부위, 없는 운동은 AI 가 적은 부위'); await t.go('#/review/ai'); await page.waitForSelector('#ai-card');
  t.script.organize = [{ json: D.organize({ exercises: [D.ex({ name: '벤치 딥스', part: '가슴', said_as: '벤치 딥스', quote: BD, seg: 1, sets: [1, 2, 3].map(() => ({ w: null, r: 15 })) }), D.ex({ name: '짐스틱 크로스 워크', part: '하체', said_as: '짐스틱 크로스 워크', quote: Q, seg: 1, sets: [{ w: null, r: 12 }] })] }) }]; t.script.plan = [{ json: D.PLAN }];
  const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'); await t.waitAi('ai', 'ok'); await t.waitPlan('ai'); await t.sleep(300);
  eq(await parts('ai'), [['벤치 딥스', '팔'], ['짐스틱 크로스 워크', '하체']], '카드의 부위'); const s = await t.s('ai');
  eq([s.entries[0].sets.map((x) => x.r), s.entries.map((e) => (e.ai.miss || []).length), s.ai2.suspects.length], [[15, 15, 15], [0, 0], 0], '열넷에서 “오케이”로 끝냈어도 15개 3세트이고, 받아쓴 글에 없는 숫자라고 하지 않는다');
});
