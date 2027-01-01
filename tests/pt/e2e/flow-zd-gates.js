#!/usr/bin/env node
/* ZD) 아님으로 지운 운동을 정식 이름·줄인 말로 다시 말하면 되살아난다 · 돌아가서 확인을 고른 운동은 같은 말로 다시 묻지 않는다 ·
      다시 고칠 때 빈 회원 상태를 그 자리에서 채운다 · 빼고 확정할 때 바뀔 회원 상태와 직접 고친 글에 남는 이야기를 창에서 알린다 ·
      숫자 칸에 커서를 둔 채 확정을 눌러도 화면에 없던 숫자는 먼저 보여 준다 */
'use strict';
const D = require('./data');
require('./lib').flow('zd-gates', '다시 말한 운동 · 되묻기 · 빼고 확정 창 · 숫자 칸의 커서', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY, ex = D.ex; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const Q3 = '이번엔 사이드 플랭크 30초씩 양쪽 두 세트 할게요', Q4 = '이번엔 벤치 40킬로로 10개씩 세 세트 갈게요', LYING = '이번엔 누워서 미는 거 갈게요. 40킬로로 10개', LATQ = '랫풀다운 30킬로로 15개씩 두 세트 하겠습니다';
  const txOf = (segs) => segs.map((x, i) => ({ q: i + 1, at: i * 180000, t: typeof x === 'string' ? x : D.words(x).join(' ') }));
  // 아직 정리하지 않은 수업
  const sess = (id, segs) => { const tx = txOf(segs), s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, { status: 'draft', no: null, planState: '', aiState: '', next: { focus: '', items: [], by: 'rule' }, tx, seq: tx.length, sttOk: tx.length, aiTx: tx.length, entries: [] }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  // 정리가 끝난 수업
  const tx3 = txOf([D.SEG1, D.SEG2, '이번에는 ' + LATQ + '. 하나 둘 셋.']);
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), seq: 3, sttOk: 3, aiTx: 3, tx: JSON.parse(JSON.stringify(tx3)), next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o)), sq = (id) => row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]]);
  const off = (e) => { e.sets.forEach((x) => { x.done = false; }); return e; };
  const need = (id, name, part, sets, q, seg) => off(row(id, name, part, sets, { src: 'ai', aiNew: true, need: true, touched: false, ai: { q, seg, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }));
  const rule = () => ({ focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번 전 세트 완료 → +5kg' }] });
  const CND = '스쿼트 20kg이 무겁지 않다고 했습니다.', LC = '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.', SUM = '오늘은 스쿼트를 20kg로 12회씩 세 세트 진행했습니다.', HANDC = '랫풀다운 때 어깨가 조금 뻐근했음. 그래도 끝까지 함.', FEEL = '컨디션 보통. 오른쪽 어깨 뻐근함';
  const body = { feel: 'ok', pain: '오른쪽 어깨 뻐근함' }, CARRY = '지난 수업에서 하지 못함 → 다시 계획', AINOTE = '오늘 20kg을 편하게 했습니다. 다음에는 조금 올립니다.';
  const rows = [
    sess('full', [D.SEG1, Q3 + '. 하나 둘 셋. 좋아요.']), sess('short', [D.SEG1, Q4 + '. 하나 둘 셋. 좋습니다.']), sess('ask', [D.SEG1, LYING + '.']),
    conf('recond', Object.assign({ status: 'done', doneAt: now - 1000, entries: [sq('recond')], next: rule(), cond: CND, ai2: ai2({ cond: CND }) }, body)),
    conf('handcond', Object.assign({ entries: [sq('handcond'), off(row('handcond', '랫풀다운', '등', [[30, 15], [30, 15]]))], cond: LC, summary: SUM, ai2: ai2({ cond: LC, sum: [{ t: SUM, about: ['스쿼트'] }] }), next: rule() }, body)),
    conf('handok', Object.assign({ entries: [sq('handok'), off(row('handok', '랫풀다운', '등', [[30, 15], [30, 15]]))], cond: LC, summary: SUM, ai2: ai2({ cond: LC, sum: [{ t: SUM, about: ['스쿼트'] }] }), next: rule() }, body)),
    conf('handed', Object.assign({ entries: [sq('handed'), off(row('handed', '랫풀다운', '등', [[30, 15], [30, 15]]))], cond: HANDC, edited: { cond: true }, summary: SUM, ai2: ai2({ cond: LC, sum: [{ t: SUM, about: ['스쿼트'] }] }), next: rule() }, body)),
    conf('drop', Object.assign({ entries: [sq('drop'), need('drop', '랫풀다운', '등', [[30, 15], [30, 15]], LATQ, 3)], cond: HANDC, edited: { cond: true }, ai2: ai2({ cond: LC }), next: rule() }, body)),
    conf('num', { entries: [sq('num')], next: rule() }), conf('num2', { entries: [sq('num2')], next: rule() }), conf('memo', { entries: [sq('memo')], next: rule() }),
    // 2.2.0 까지의 자료: 직접 고친 계획에 "지난 수업에서 하지 못함"이 붙어 있고, 그 운동은 오늘 아직 완료 표시가 없다
    conf('carry', { entries: [off(sq('carry'))], edited: { next: true }, next: { focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 20, note: CARRY, carry: 1 }] } }),
    // AI 계획의 메모가 오늘 기록(20kg)을 말하고, 말로 정리하며 말한 숫자(25kg)는 기록과 다르다
    conf('sayplan', { entries: [row('sayplan', '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], { say: { unit: 'rep', sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }], q: '스쿼트는 25킬로였습니다', was: 'rep|20x12 20x12 20x12' } })],
      next: { focus: '', by: 'ai', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 30, note: AINOTE }] } })
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 60, at)].concat(rows.map(D.usedBy)), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  await t.fastSegments();
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(350); };
  // 아이폰처럼 커서를 옮기지 않고 누른다
  const stay = async (sel) => { await page.evaluate((q) => { const l = document.querySelectorAll(q); l[l.length - 1].click(); }, sel); await t.sleep(350); };
  const toast = () => t.text('#toast-root'), st = async (sid) => (await t.s(sid)).status, field = (f) => page.inputValue('#app [data-inp="sfield"][data-f="' + f + '"]');
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const less = () => page.evaluate(() => { const b = document.querySelector('#gate-less'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; });
  const cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : ''));
  const sent = async (sid) => (await t.payload(sid)).ex.map((x) => (x[0] + ' ' + x[2]).trim()), np = async (sid) => page.evaluate(([id, sent]) => sent ? ['회원에게 나감'] : ((window.NG.M.session(id).next || {}).items || []).map((x) => x.name + ' ' + window.NG.L.planItemText(x)), [sid, (await t.payload(sid)).np]);
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => ['name', 'sets', 'reps', 'w'].map((k) => r.querySelector('[data-k="' + k + '"]').value).join('/')));
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('#entries [data-inp="setw"]')].map((x) => x.value));
  const called = (n) => t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'), done = async (sid) => { await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(300); };
  const again = async (sid, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await called(n); await done(sid); };
  const say = async (sid, text, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('recap').click(); await t.recap(text); await called(n); await done(sid); return JSON.parse(t.aiCalls('organize')[n].json.messages[0].content); };
  const no = async (name) => { await t.answer(name, 'aiNo'); await t.sleep(350); if (await t.sheetTitle()) await tap('confirmOk'); };
  const reopen = async () => { await t.act('reopen').click(); await t.sleep(300); await tap('confirmOk'); await t.sleep(400); };
  const through = async (sid) => { for (let i = 0; i < 5 && (await st(sid)) === 'draft'; i++) { const a = await page.evaluate(() => ['finNoPlan', 'finLateOk'].find((x) => document.querySelector('#sheet-root [data-act="' + x + '"]'))); if (!a) break; await tap(a); } };

  step('아님으로 지운 운동을 정식 이름으로 다시 말한다: 이름 안에 다른 운동의 이름(플랭크)이 들어 있어도 되살린다');
  const SIDE = ex({ name: '사이드 플랭크', said_as: '사이드 플랭크', quote: Q3, seg: 2, unit: 'sec', sets: [{ w: null, r: 30 }, { w: null, r: 30 }] }), R2 = '사이드 플랭크 40초씩 양쪽 두 세트 했습니다';
  await open('full'); await again('full', { exercises: [D.SQUAT, SIDE] }); eq(await cards(), ['스쿼트?', '사이드 플랭크?'], '(첫 정리의 카드)');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(200); await no('사이드 플랭크'); eq([await cards(), Object.keys((await t.s('full')).aiNo || {})], [['스쿼트'], ['사이드플랭크']], '(아님으로 지웠다)');
  const q1 = await say('full', R2 + '.', { exercises: [D.SQUAT, Object.assign({}, SIDE, { quote: R2, seg: 0, sets: [{ w: null, r: 40 }, { w: null, r: 40 }] })] });
  eq([q1.rejected || [], await cards()], [[], ['스쿼트', '사이드 플랭크?']], '다시 말한 운동은 제안으로 돌아온다');
  await t.answer('사이드 플랭크', 'aiOk'); await t.sleep(250); await fin(); await through('full'); eq([await st('full'), await sent('full')], ['done', ['스쿼트 20kg × 12회 × 3세트', '사이드 플랭크 40초 × 2세트']], '맞음으로 확인하면 회원에게 나간다');

  step('줄인 말에 다른 말이 붙어 있어도 알아듣는다(벤치까지)');
  const BENCH = ex({ name: '벤치프레스', said_as: '벤치', quote: Q4, seg: 2, sets: [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }] }), R3 = '스쿼트 하고 벤치까지 40킬로로 10개씩 세 세트 했습니다';
  await open('short'); await again('short', { exercises: [D.SQUAT, BENCH] }); await t.answer('스쿼트', 'aiOk'); await t.sleep(200); await no('벤치프레스'); eq(Object.keys((await t.s('short')).aiNo || {}), ['벤치프레스'], '(아님으로 지웠다)');
  const q2 = await say('short', R3 + '.', { exercises: [D.SQUAT, Object.assign({}, BENCH, { quote: R3, seg: 0 })] });
  eq([q2.rejected || [], await cards()], [[], ['스쿼트', '벤치프레스?']], '"벤치까지"도 벤치프레스를 부른 말이다');

  step('확신하지 못한 운동: 말로 풀어 말한 뒤 돌아가서 확인을 골랐으면 같은 말로는 다시 묻지 않는다');
  const GUESS = ex({ name: '벤치프레스', said_as: '누워서 미는 거', quote: LYING, seg: 2, confidence: 'low', sets: [{ w: 40, r: 10 }] }), FREE = '바닥에 누워서 미는 운동 40킬로로 10개 했습니다', DESC = Object.assign({}, GUESS, { said_as: '누워서 미는 운동', quote: FREE, seg: 0 });
  await open('ask'); await again('ask', { exercises: [D.SQUAT, GUESS] }); await t.answer('스쿼트', 'aiOk'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusSkip'); await through('ask');
  eq([await st('ask'), await sent('ask')], ['done', ['스쿼트 20kg × 12회 × 3세트']], '(빼고 확정했다)');
  await reopen(); await say('ask', FREE + '.', { exercises: [D.SQUAT, DESC] }); await fin(); ok(/확신하지 못한 운동 1개/.test(await t.sheetTitle()), '새로 말한 뒤에는 한 번 묻는다', await t.sheetTitle()); await tap('finSusBack');
  await again('ask', { exercises: [D.SQUAT, DESC] }); await fin(); const ta = await t.sheetTitle(); ok(!/확신하지 못한/.test(ta), '돌아가서 확인 뒤에는 다시 정리해도 또 묻지 않는다', ta); await through('ask');
  eq([await st('ask'), await sent('ask'), ((await t.s('ask')).ai2.suspects || []).map((x) => x.name)], ['done', ['스쿼트 20kg × 12회 × 3세트'], ['벤치프레스']], '확인하지 않은 운동은 나가지 않고 확인이 필요한 항목에 남는다');

  step('확정한 일지의 숫자를 고쳐 회원 상태가 비었다: 다시 고치기를 누르면 그 자리에서 채워 보여 준다');
  await open('recond'); eq(await field('cond'), CND, '(확정한 일지의 회원 상태)');
  await page.locator('#entries [data-inp="setw"]').first().fill('30'); await page.locator('#app [data-inp="sfield"][data-f="summary"]').click(); await t.sleep(400); await page.evaluate(() => document.activeElement.blur());
  eq(await field('cond'), '', '(숫자를 고치면 그 숫자를 말하던 문장이 빠진다)');
  await reopen(); const c1 = await field('cond'); eq([await st('recond'), c1], ['draft', FEEL], '다시 고칠 때 수업 때 적은 컨디션·통증으로 채운다');
  await fin(); await through('recond'); eq([await st('recond'), (await t.payload('recond')).cd], ['done', c1], '화면에 보이던 회원 상태가 그대로 나간다');

  step('완료 표시가 없는 운동을 빼고 확정하면 바뀌는 회원 상태를 창에서 보여 준다');
  await open('handcond'); eq(await field('cond'), LC, '(화면의 회원 상태)'); await fin(); eq([await t.sheetTitle(), await less()], ['완료 표시가 없는 운동 1개가 있습니다', '회원 상태' + FEEL], '빼고 확정하면 나갈 회원 상태');
  await t.shot('handgate'); await tap('finHandDrop'); await through('handcond'); eq([await st('handcond'), (await t.payload('handcond')).cd, await sent('handcond')], ['done', FEEL, ['스쿼트 20kg × 12회 × 3세트']], '창에서 본 글이 나간다');
  await open('handok'); await fin(); await tap('finHandOk'); await through('handok'); eq([await st('handok'), (await t.payload('handok')).cd], ['done', LC], '적힌 대로 확정하면 그 운동을 말하던 문장이 남는다');

  step('직접 고친 글에 빼는 운동 이야기가 남으면 고르기 전에 알린다');
  const LEFT = '직접 고친 회원 상태에 랫풀다운 이야기가 있습니다. 빼고 확정해도 그 글은 그대로 나갑니다.';
  await open('drop'); await fin(); let w = await sheet(); eq([/음성에서 찾은 운동 1개/.test(await t.sheetTitle()), w.indexOf(LEFT) >= 0, await less()], [true, true, null], '확인하지 않은 운동의 창'); await t.shot('needgate-left');
  await tap('finDrop'); await through('drop'); eq([await st('drop'), (await t.payload('drop')).cd, await sent('drop')], ['done', HANDC, ['스쿼트 20kg × 12회 × 3세트']], '직접 고친 글은 그대로 나간다');
  await open('handed'); await fin(); w = await sheet(); eq([await t.sheetTitle(), w.indexOf(LEFT) >= 0, await less()], ['완료 표시가 없는 운동 1개가 있습니다', true, null], '완료 표시가 없는 운동의 창'); await tap('finHandBack');

  step('숫자 칸에 커서를 둔 채 일지 확정을 누른다(아이폰): 칸을 떠나며 바뀌는 숫자를 먼저 보여 준다');
  const type30 = async (sid) => { await open(sid); const b = page.locator('#entries [data-inp="setw"]').first(); await b.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('30', { delay: 20 }); await t.sleep(200); };
  await type30('num'); eq([await boxes(), await plan()], [['30', '20', '20'], ['스쿼트/3/12/25']], '(누를 때의 화면)');
  await stay('#app [data-act="finalize"]'); eq([await st('num'), await t.sheetTitle(), /방금 적은 내용에 맞춰 바뀐 곳이 있습니다/.test(await toast()), await boxes(), await plan()], ['draft', '', true, ['30', '30', '30'], ['스쿼트/3/12/35']], '확정하지 않고 바뀐 숫자를 보여 준다');
  await t.sleep(300); await fin(); await through('num'); eq([await st('num'), await sent('num'), await np('num')], ['done', ['스쿼트 30kg × 12회 × 3세트'], ['스쿼트 35kg × 12회 × 3세트']], '보고 다시 누르면 본 대로 나간다');
  // 손가락으로 누르면 누르는 순간 칸을 떠난다: 한 번에 확정된다
  await type30('num2'); await fin(); await through('num2'); eq([await st('num2'), await sent('num2'), await np('num2')], ['done', ['스쿼트 30kg × 12회 × 3세트'], ['스쿼트 35kg × 12회 × 3세트']], '커서가 옮겨 가는 기기에서는 전처럼 한 번에 확정된다');
  // 글 칸: 칸을 떠나도 바뀌는 것이 없으면 한 번에 확정된다
  await open('memo'); await page.locator('#entries [data-inp="enote"]').first().click(); await page.keyboard.type('깊이 좋음'); await t.sleep(200); await stay('#app [data-act="finalize"]'); await through('memo');
  eq([await st('memo'), /바뀐 곳이 있습니다/.test(await toast()), (await t.s('memo')).entries[0].note], ['done', false, '깊이 좋음'], '메모 칸에 커서가 있어도 한 번에 확정된다');

  step('모두 완료·말한 숫자로 바꾸기로 계획의 메모가 지워지면 계획 칸도 그 자리에서 다시 그린다');
  const notes = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-note')].map((x) => x.textContent.trim())), pnote = async (sid) => (await t.s(sid)).next.items.map((it) => it.note || '');
  await open('carry'); eq([await notes(), await pnote('carry')], [[], ['']], '하지 못해 넘어왔다는 메모는 처음부터 보이지 않는다');
  await page.locator('#app [data-act="allDone"]').first().click(); await t.sleep(400);
  eq([await pnote('carry'), await notes()], [[''], []], '모두 완료를 눌러도 직접 고친 계획은 그대로다');
  await fin(); await through('carry'); eq([await st('carry'), await np('carry'), await pnote('carry')], ['done', ['스쿼트 20kg × 12회 × 3세트'], ['']], '화면에 보이던 계획이 그대로 남는다');
  await open('sayplan'); eq([await notes(), await pnote('sayplan')], [[AINOTE], [AINOTE]], '(바꾸기 전: 오늘 기록을 말하는 AI 메모)');
  await page.locator('#entries [data-act="sayUse"]').first().click(); await t.sleep(400);
  eq([await boxes(), await pnote('sayplan'), await notes()], [['25', '25', '25'], [''], []], '말한 숫자로 바꾸면 고치기 전 숫자를 말하던 메모가 화면에서도 사라진다');
  await fin(); await through('sayplan'); eq([await st('sayplan'), await sent('sayplan'), await np('sayplan'), await pnote('sayplan')], ['done', ['스쿼트 25kg × 12회 × 3세트'], ['스쿼트 30kg × 12회 × 3세트'], ['']], '화면에 보이던 계획이 그대로 남는다');
});
