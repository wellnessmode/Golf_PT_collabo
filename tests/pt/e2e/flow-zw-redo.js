#!/usr/bin/env node
/* ZW) 앞 버전으로 이미 확정한 수업을 고칠 때: 열면 하지 않은 계획 운동이 보이지 않고, “일지 다시 고치기” → “다시 정리”를 누르면
 *     빠졌던 운동(영어로 부른 밴드 골반 내회전)이 한 차례대로 맨 앞에 들어온다. 이미 확인한 운동은 그대로다 · 다음에 하자고 말만 한 운동은 들어오지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zw-redo', '이미 확정한 수업을 새 규칙으로 다시 정리', { mode: 'scribe' }, async (t) => {
  const { page, eq, ok, step } = t, now = Date.now(), at = now - 40 * D.DAY, FAIL = '지난 수업에서 하지 못함 → 다시 계획';
  const TX = ['수파인 포지션 pelvic internal rotation exercise with band 15개씩 3세트 하겠습니다. 하나 둘 셋. 좋아요.', '다음은 캐틀벨 와이드 스쿼트 12킬로로 15개씩 3세트 갈게요. 하나 둘 셋.', '벤치 딥스 15개씩 3세트 하겠습니다. 하나 둘 셋. 오케이.', '다음 시간에는 랫풀다운도 해볼게요. 수고하셨습니다.'];
  const s3 = (w) => [1, 2, 3].map(() => ({ w, r: 15 }));
  const HIP = D.ex({ name: '밴드 골반 내회전', part: '교정', said_as: 'pelvic internal rotation exercise with band', quote: '수파인 포지션 pelvic internal rotation exercise with band 15개씩 3세트 하겠습니다', seg: 1, sets: s3(null) });
  const KB = D.ex({ name: '케틀벨 와이드 스쿼트', part: '하체', said_as: '캐틀벨 와이드 스쿼트', quote: '캐틀벨 와이드 스쿼트 12킬로로 15개씩 3세트 갈게요', seg: 2, sets: s3(12) });
  const DIP = D.ex({ name: '벤치 딥스', part: '팔', said_as: '벤치 딥스', quote: '벤치 딥스 15개씩 3세트 하겠습니다', seg: 3, sets: s3(null) });
  const LAT = D.ex({ name: '랫풀다운', part: '등', said_as: '랫풀다운', quote: '다음 시간에는 랫풀다운도 해볼게요', seg: 4, sets: [] });   // 모델이 잘못 넣어도 막는지
  const plan = (id, name, part, sets) => { const e = D.entry17(name, part, sets, { id, src: 'plan', touched: false, planNote: FAIL, carry: 1 }); e.sets.forEach((x) => { x.done = false; }); return e; };
  const ai = (id, name, part, sets, x) => D.entry17(name, part, sets, { id, src: 'ai', did: true, ai: { q: x.quote, seg: x.seg, conf: 'high', said: x.said_as } });
  const mk = (id, status) => { const s = D.session17(id, 'm_a', now - 6 * 3600000, { status, no: null, tot: 30, planState: 'ok', aiState: 'ok', aiAt: now - 5 * 3600000, doneAt: status === 'done' ? now - 4 * 3600000 : undefined,
    entries: [plan('p1', '랫풀다운', '등', [[30, 15], [30, 15]]), plan('p2', '레그 프레스', '하체', [[60, 15]]), ai('k', '케틀벨 와이드 스쿼트', '하체', [[12, 15], [12, 15], [12, 15]], KB), ai('d', '벤치 딥스', '팔', [[null, 14], [null, 15], [null, 15]], DIP)],
    tx: TX.map((x, i) => ({ q: i + 1, at: i * 180000, dur: 180000, t: x })), aiTx: 4, seq: 4, sttOk: 4 }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const d = mk('dn', 'done');
  await t.seed({ settings: D.SETTINGS17, sessions: [d], members: [D.member17('m_a', '김회원', { consent: D.consent(5, at) })], ledger: [D.added('m_a', 30, at), D.usedBy(d)] });
  step('확정한 일지를 열면 하지 않은 계획 운동이 보이지 않는다');
  await t.go('#/review/dn'); await page.waitForSelector('#app'); await t.sleep(400); ok(!/하지 못함|레그 프레스/.test(await t.text('#app')), '계획 줄이 없다');
  step('일지 다시 고치기 → 다시 정리');
  t.script.organize = [{ json: D.organize({ exercises: [HIP, KB, DIP, LAT], summary: [{ text: '골반 내회전으로 시작해 벤치 딥스까지 했습니다.', about: ['밴드 골반 내회전', '벤치 딥스'] }] }) }]; t.script.plan = [{ json: D.PLAN }];
  await t.act('reopen').first().click(); await t.sleep(400); const b = page.locator('#sheet-root .btn.primary'); if (await b.count()) { await b.last().click(); await t.sleep(400); }
  await page.waitForSelector('#ai-card'); await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > 0, 10000, 'AI 정리 부름'); await t.waitAi('dn', 'ok'); await t.sleep(500);
  eq((await t.cards()).map((x) => x.name + (x.need ? '?' : '')), ['밴드 골반 내회전?', '케틀벨 와이드 스쿼트', '벤치 딥스'], '골반 내회전이 맨 앞에 새로 들어오고 이미 확인한 운동은 그대로다');
  eq((await t.s('dn')).entries.map((e) => e.sets.map((x) => x.r)), [[15, 15, 15], [15, 15, 15], [14, 15, 15]], '확인한 운동의 숫자는 다시 정리해도 바뀌지 않는다');
  step('맞음을 누르고 다시 확정하면 그 차례로 회원에게 나간다');
  await t.answer('밴드 골반 내회전', 'aiOk'); await t.sleep(350); await t.act('finalize').click(); await t.sleep(400);
  { const p = await t.payload('dn'); eq([(await t.s('dn')).status, p.ex.map((x) => x[0]), /랫풀다운|레그 프레스/.test(JSON.stringify([p.ex, p.sm, p.cp]))], ['done', ['밴드 골반 내회전', '케틀벨 와이드 스쿼트', '벤치 딥스'], false], '회원에게 나간 운동'); }
});
