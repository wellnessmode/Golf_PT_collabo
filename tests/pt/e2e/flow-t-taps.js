#!/usr/bin/env node
/* T) 보통 수업은 수업 종료부터 회원에게 보내기까지 몇 번 누르고 창이 몇 번 뜨는가 · 물을 것이 모두 쌓인 일지도 같은 창을 두 번 묻지 않고 확정까지 간다 ·
      말로 고친 숫자를 확정 창에서 답한다 · 계획을 기다리지 않고 확정한다 */
'use strict';
const D = require('./data');
require('./lib').flow('t-taps', '누르는 횟수와 확정 전 물음의 차례', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const conf = (id, o) => { const s = D.session17(id, 'm_b', now - (++k) * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const sq = (o) => D.entry17('스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o), say = { unit: 'rep', sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }], q: '스쿼트는 25킬로였습니다', was: 'rep|20x12 20x12 20x12' };
  const need = (name, sets, o) => Object.assign({ id: 'e_' + name, name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true, ai: { q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o || {});
  const hand = (name) => { const e = D.entry17(name, '하체', [[10, 10], [10, 10]]); e.sets.forEach((x) => { x.done = false; }); return e; };
  const S = [
    conf('g1', { entries: [sq({ say: Object.assign({}, say) })], edited: { summary: true }, summary: '스쿼트를 20kg로 했습니다.' }), conf('g2', { entries: [sq({ say: Object.assign({}, say) })] }), conf('p1', { entries: [sq()] }),
    conf('all', { entries: [need('런지', [[null, 10]]), need('카프 레이즈', [[null, 15]]), sq({ say: Object.assign({}, say) }), hand('레그 익스텐션')], tx: [{ t: D.SEG1.turns[0].t, at: 0, q: 1 }], aiTx: 1, seq: 1,
      ai2: ai2({ suspects: [{ name: '덤벨 컬', part: '팔', why: '확실하지 않음', q: '이두 할게요', seg: 1, said: '이두', unit: 'rep', sets: [{ w: 5, r: 12 }], fb: null }, { name: '레그 프레스', part: '하체', why: '근거 문장을 받아쓴 글에서 찾지 못함', q: '레그프레스 가겠습니다', seg: -1, said: '레그프레스', unit: 'rep', sets: [{ w: 60, r: 15 }], fb: null }] }) })
  ];
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)].concat(S.map(D.usedBy)) });
  // 누른 단추와 뜬 창을 차례로 적는다
  await page.evaluate(() => {
    const w = window; w.__tap = []; w.__sheet = [];
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act]'); if (b && e.isTrusted) w.__tap.push(b.getAttribute('data-act')); }, true);
    let was = ''; new MutationObserver(() => { const h = document.querySelector('#sheet-root .sheet-h h2'), x = h ? h.textContent + [...document.querySelectorAll('#sheet-root .gate-list .row-t')].map((r) => ' [' + r.textContent + ']').join('') : ''; if (x && x !== was) w.__sheet.push(x); was = x; }).observe(document.getElementById('sheet-root'), { childList: true, subtree: true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: (o) => { w.__shared = o; return Promise.resolve(); } });
  });
  const log = () => page.evaluate(() => { const r = [window.__tap.slice(), window.__sheet.slice()]; window.__tap.length = 0; window.__sheet.length = 0; return r; });
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const name = () => t.sheetTitle(), tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(300); };
  const w = async (sid, i) => (await t.s(sid)).entries.find((e) => e.name === '스쿼트').sets[i || 0].w, toast = () => page.evaluate(() => (document.querySelector('#toast-root') || {}).textContent || '');

  step('보통 수업: 모두 받아쓰고, AI가 둘을 찾고, 둘 다 맞고, 계획까지 온 수업');
  t.script.stt = [D.SEG1, D.SEG2]; t.script.sttDefault = { text: '' };
  t.script.organize = [{ json: D.organize({ exercises: [D.SQUAT, D.LUNGE], summary: D.LESSON_AI.summary.slice(0, 2) }) }]; t.script.plan = [{ json: D.PLAN }];
  await t.fastSegments(); const sid = await t.startLesson('m_a');
  await t.wait((id) => (window.NG.M.session(id).tx || []).length >= 1, sid, 25000, '첫 글'); await t.sleep(300); await t.segAge(5000);
  await page.evaluate((id) => { const s = window.NG.M.session(id); s.startAt -= 49 * 60000; }, sid);   // 예정 시간이 거의 다 된 수업: 일찍 끝낸다는 창이 뜨지 않는다
  await log(); await t.act('endLesson').click(); await t.wait(() => /^#\/review\//.test(location.hash), null, 15000, '검토 화면');
  await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(600);
  await t.act('aiOkAll').click(); await t.sleep(500); await t.act('finalize').click(); await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 5000, '확정'); await t.sleep(600);
  await t.act('share').click(); await t.wait(() => !!window.__shared, null, 15000, '보내기'); await t.sleep(300);
  const [taps, sheets] = await log(); console.log('  누른 단추 ' + taps.length + '번: ' + taps.join(' → ') + ' · 뜬 창 ' + sheets.length + '개' + (sheets.length ? ': ' + sheets.join(' / ') : ''));
  eq([taps, sheets], [['endLesson', 'aiOkAll', 'finalize', 'share'], []], '수업 종료 → 모두 맞음 → 일지 확정 → 회원에게 보내기: 네 번, 묻는 창 없음');
  eq((await t.payload(sid)).ex.map((x) => [x[0], x[2]]), [['스쿼트', '20kg × 12회 × 3세트'], ['런지', '10회 × 2세트']], '회원이 받는 운동');

  step('말로 고친 숫자: 확정 창에서 바로 답한다');
  await open('g1'); ok(/말로 정리한 숫자와 다릅니다/.test(await t.text('#entries .say')), '카드가 묻고 있다');
  await t.act('finalize').click(); await t.sheet(/말로 정리한 숫자와 기록이 다른 운동 1개/); await tap('finSayUse');
  eq([(await t.s('g1')).status, await w('g1'), await w('g1', 2), 'say' in (await t.s('g1')).entries[0]], ['done', 25, 25, false], '말한 대로 바꾸고 확정');
  ok(/직접 쓴 요약에 스쿼트의 무게·횟수·세트가 운동 칸과 다르게/.test(await toast()), '직접 쓴 요약에 옛 숫자가 남았다고 알린다', await toast()); eq((await t.s('g1')).summary, '스쿼트를 20kg로 했습니다.', '직접 쓴 글은 그대로');
  await open('g2'); await t.act('finalize').click(); await t.sheet(/말로 정리한/); await tap('finSayKeep'); eq([(await t.s('g2')).status, await w('g2')], ['done', 20], '기록 그대로 확정');

  step('다음 계획을 기다리지 않고 확정한다');
  await open('p1'); t.script.plan = [{ json: D.PLAN, delay: 2500 }]; await t.act('planAi').click(); await t.sleep(500); const nx = JSON.stringify((await t.s('p1')).next);
  await t.act('finalize').click(); await t.sheet(/계획을 아직 만드는 중/); await tap('finNoPlan'); eq((await t.s('p1')).status, 'done', '지금 확정'); await t.sleep(3200);
  { const s = await t.s('p1'), m = await page.evaluate(() => window.NG.M.member('m_b').nextPlan); eq([JSON.stringify(s.next) === nx || s.next.by !== 'ai', /시티드 로우/.test(JSON.stringify([s.next, m]))], [true, false], '늦게 온 계획은 쓰지 않는다'); }

  step('물을 것이 모두 쌓인 일지: 앞으로 가는 단추만 눌러 확정까지');
  await page.evaluate(() => { const T = window.NG._t; T.Q.hold = Date.now() + 9e6; return T.enqueue('all', new Blob([new Uint8Array(9000)], { type: 'audio/mp4' }), null); });
  t.script.plan = [{ json: D.PLAN, delay: 30000 }];
  await open('all'); await t.act('aiOkAll').click(); await t.sleep(400);
  eq((await t.s('all')).entries.map((e) => [e.name, !!e.need, !!e.say]), [['런지', false, false], ['카프 레이즈', false, false], ['스쿼트', false, true], ['레그 익스텐션', false, false]], '모두 맞음은 말로 고친 숫자에 답하지 않는다');
  await page.evaluate(() => { const s = window.NG.M.session('all'); s.entries[0].need = true; delete s.confirm; window.NG.render(true); }); await t.act('planAi').click(); await t.sleep(400); await log(); await t.act('finalize').click(); await t.sleep(400);
  const go = ['finalizeGo', 'finNoTx', 'finOkAll', 'finSusAdd', 'finDrop', 'finSayUse', 'finHandOk', 'finNoPlan', 'finLateOk', 'emptyOk']; let i = 0;
  for (; i < 15 && await name(); i++) { const a = await page.evaluate((l) => l.filter((x) => document.querySelector('#sheet-root [data-act="' + x + '"]'))[0], go); if (!a) break; await t.sleep(300); await tap(a); }
  const l = (await log())[1]; console.log('  뜬 창 ' + l.length + '개: ' + l.join(' / '));
  eq([(await t.s('all')).status, new Set(l).size === l.length, await sheet()], ['done', true, ''], '같은 것을 두 번 묻지 않고 확정된다(받아쓴 글에 없는 레그 프레스만 따로 한 번 더 묻는다)');
  eq((await t.payload('all')).ex.map((x) => [x[0], x[2]]), [['런지', '10회 × 1세트'], ['카프 레이즈', '15회 × 1세트'], ['스쿼트', '25kg × 12회 × 3세트'], ['레그 익스텐션', '10kg × 10회 × 2세트'], ['덤벨 컬', '5kg × 12회 × 1세트']], '답한 대로 나간다(받아쓴 글에 없는 레그 프레스는 빠졌다)');
});
