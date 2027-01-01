#!/usr/bin/env node
/* Z) 다음 수업 계획과 트레이너가 적은 것: 초점만 적어도 운동 줄은 오늘 확인한 운동을 따른다 · 적은 초점은 그대로 남고 AI 도 그 초점에 맞춘다 ·
      고친 줄에 맞지 않는 앱의 메모는 남지 않는다 · 숫자 없이 완료만 누른 운동의 무게·횟수를 버리지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('z-plan', '초점만 적은 계획 · 고친 줄의 메모 · 숫자 없이 완료만 누른 운동', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const tx = [D.SEG1, D.SEG2].map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') }));
  const conf = (id, mid, o) => { const s = D.session17(id, mid, now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), seq: 2, sttOk: 2, aiTx: 2, tx: JSON.parse(JSON.stringify(tx)), next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o));
  const off = (e) => { e.sets.forEach((x) => { x.done = false; }); return e; };
  const FAIL = '지난 수업에서 하지 못함 → 다시 계획', PLUS = '지난번 전 세트 완료 → +5kg';
  // 2.2.0 까지의 자료: 지난 계획이 운동 줄로 미리 들어와 있고, 하지 못한 운동이 다음 계획으로 넘어가 있다
  const planned = (id) => [off(row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], { src: 'plan', touched: false })), off(row(id, '런지', '하체', [[null, 10], [null, 10]], { src: 'plan', touched: false }))];
  const carry = () => ({ focus: '하체 근력', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 20, note: FAIL, carry: 1 }, { name: '런지', part: '하체', unit: 'rep', sets: 2, reps: 10, w: null, note: FAIL, carry: 1 }] });
  const sq = (id) => row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]]);
  const aiPlan = (focus) => ({ focus, by: 'ai', items: [{ name: '시티드 로우', part: '등', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난 수업에서 하체를 주로 했습니다.' }, { name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '코어' }] });
  const sus = (name) => ({ name, part: '하체', why: '확실하지 않음', q: name + ' 갈게요', seg: 1, said: name, unit: 'rep', sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }], fb: null });
  const rows = [
    conf('wait', 'm_a', { entries: planned('wait'), next: carry(), ai2: null }),
    conf('empty', 'm_b', { entries: [], ai2: null }),
    conf('during', 'm_a', { entries: [sq('during')], next: { focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: PLUS }] } }),
    conf('stay', 'm_a', { entries: [sq('stay')], next: { focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: PLUS }] } }),
    conf('clear', 'm_a', { entries: [sq('clear')], next: aiPlan('상체와 코어를 함께') }),
    conf('named', 'm_a', { entries: [sq('named'), off(row('named', '런지', '하체', [[null, 10], [null, 10]], { src: 'ai', need: true, touched: false, aiNew: true, ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '런지' }, fb: { w: '', f: '', c: [] } }))], next: aiPlan('상체와 코어를 함께') }),
    conf('rowed', 'm_a', { entries: planned('rowed'), next: carry(), edited: { next: true }, ai2: null }),
    conf('notes', 'm_a', { entries: [sq('notes')], next: { focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: PLUS }, { name: '런지', part: '하체', unit: 'rep', sets: 2, reps: 12, w: null, note: '지난번 전 세트 완료 → +2회' }] } }),
    conf('ainotes', 'm_a', { entries: [sq('ainotes')], next: aiPlan('상체와 코어를 함께') }),
    conf('gone', 'm_a', { entries: [sq('gone')], next: { focus: '하체 근력', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: PLUS }] }, planFocus: '하체 근력' }),
    conf('only', 'm_c', { entries: [], next: { focus: '어깨 풀고 시작', by: 'rule', items: [] }, planFocus: '어깨 풀고 시작', summary: '상담만 했습니다.', edited: { summary: true } }),
    conf('bare', 'm_a', { entries: [sq('bare'), off(row('bare', '런지', '하체', [[null, null]], { src: 'manual', touched: false }))] }),
    conf('held', 'm_a', { entries: [off(row('held', '레그 프레스', '하체', [[null, null]], { src: 'manual', touched: false }))], ai2: ai2({ suspects: [sus('레그 프레스')] }) })
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at), D.added('m_b', 20, at), D.added('m_c', 20, at)].concat(rows.map(D.usedBy)),
    members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) }), D.member17('m_c', '박회원', { consent: D.consent(4, at), nextPlan: { focus: '어깨 풀고 시작', by: 'rule', items: [] } })] });
  await t.fastSegments();
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const toast = () => t.text('#toast-root'), blur = () => page.evaluate(() => document.activeElement.blur());
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => ['name', 'sets', 'reps', 'w'].map((k) => r.querySelector('[data-k="' + k + '"]').value).join('/')));
  const notes = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => (r.querySelector('.plan-note') || { textContent: '' }).textContent));
  const F = '#plan-edit [data-inp="pfocus"]', focus = () => page.inputValue(F), cell = (i, f) => page.locator('#plan-edit [data-k="' + f + '"]').nth(i);
  const box = (sid, name) => page.locator('#entries [data-inp="setw"][data-e="' + sid + '_' + name + '"]');
  const input = (r) => JSON.parse(r.json.messages[0].content), np = async (sid) => page.evaluate(([id, sent]) => { const p = window.NG.M.session(id).next; return sent ? '회원에게 나감' : p && [p.focus || '', (p.items || []).map((x) => x.name + ' ' + window.NG.L.planItemText(x))]; }, [sid, (await t.payload(sid)).np]);
  const sent = (kind, n) => t.until(() => t.aiCalls(kind).length > n, 10000, kind + ' 부름');
  const LESSON = D.organize({ exercises: [D.SQUAT, D.LUNGE], summary: [{ text: '오늘은 스쿼트를 20kg로 12회씩 세 세트 진행했습니다.', about: ['스쿼트'] }] });

  step('AI가 정리하는 동안 초점만 적어도, 계획의 운동 줄은 오늘 확인한 운동을 따른다');
  await open('wait'); eq([(await t.cards()).length, await plan(), /(오늘|그날) 한 운동을 확인하면 그 운동으로 계획을 만듭니다/.test(await t.text('#plan-edit'))], [0, [], true], '지난 계획에서 미리 들어와 있던 운동과, 하지 못해 넘어온 계획은 보이지 않는다');
  t.script.organize = [{ json: LESSON, delay: 1500 }]; t.script.plan = [{ json: D.PLAN, delay: 1500 }];
  await t.act('reorganize').click(); await t.wait((id) => window.NG.M.session(id).aiState === 'run', 'wait', 10000, 'AI 도는 중');
  await page.locator(F).click(); await page.fill(F, ''); await page.keyboard.type('무릎 부담 없이 하체', { delay: 15 });
  await t.waitAi('wait', 'ok'); await t.answer('스쿼트', 'aiOk'); await t.answer('런지', 'aiOk'); await t.sleep(250);
  eq([await plan(), await notes(), await focus()], [['스쿼트/3/12/25', '런지/2/12/'], [PLUS, '지난번 전 세트 완료 → +2회'], '무릎 부담 없이 하체'], '한 운동을 하지 못했다고 하지 않고, 적은 초점은 그대로다');
  await t.waitPlan('wait'); await t.sleep(250); const p1 = t.aiCalls('plan');
  eq([p1.length, input(p1[0]).trainer_focus], [1, '무릎 부담 없이 하체'], '적은 초점을 AI 에 함께 보낸다');
  eq([await plan(), await focus()], [['시티드 로우/3/12/25', '플랭크/3/40/'], '무릎 부담 없이 하체'], 'AI 계획이 들어와도 적은 초점은 그대로다');
  await fin(); eq([(await t.s('wait')).status, await np('wait')], ['done', ['무릎 부담 없이 하체', ['시티드 로우 25kg × 12회 × 3세트', '플랭크 40초 × 3세트']]], '보인 그대로 나간다');

  step('저장된 계획이 없던 회원: 초점만 적었다고 다음 수업이 비지 않는다');
  t.okNet.push(['/claude', 500]); await open('empty'); t.script.organize = [{ json: LESSON, delay: 1200 }]; t.script.plan = [{ status: 500, body: { error: 'mock' } }];
  await t.act('reorganize').click(); await t.sleep(300); await page.fill(F, '하체 근력'); await t.waitAi('empty', 'ok');
  // 아이폰은 다른 단추를 눌러도 커서가 치던 칸에 남는다(스크립트로 누르면 커서가 옮겨 가지 않는다)
  for (const n of ['스쿼트', '런지']) { eq(await page.evaluate(() => !!document.querySelector('#entries [data-act="aiOk"]')), true, n + ' 카드가 보인다'); await page.evaluate(() => document.querySelector('#entries [data-act="aiOk"]').click()); await t.sleep(300); }
  eq(await plan(), ['스쿼트/3/12/25', '런지/2/12/'], '커서가 초점 칸에 남아 있어도 바뀐 줄이 바로 보인다'); await t.waitPlan('empty'); await t.sleep(250);
  eq([await plan(), await focus()], [['스쿼트/3/12/25', '런지/2/12/'], '하체 근력'], 'AI 계획이 실패해도 오늘 한 운동으로 채운다'); await fin(); eq(await np('empty'), ['하체 근력', ['스쿼트 25kg × 12회 × 3세트', '런지 12회 × 2세트']], '확정한 계획');
  await t.go('#/member/m_b'); ok(/초점: 하체 근력/.test(await t.text('#app')), '회원 화면의 계획');

  step('AI가 계획을 짜는 사이에 초점을 적으면 그 초점으로 한 번 더 짠다. 누르기 전에 고친 줄은 AI 계획으로 바뀐다');
  await open('during'); await cell(0, 'w').fill('30'); await blur(); await t.sleep(200); const n2 = t.aiCalls('plan').length;
  t.script.plan = [{ json: D.PLAN, delay: 900 }, { json: { focus: '하체 근력을 이어 갑니다', items: [{ name: '레그 프레스', sets: 3, reps: 15, weight: 60, unit: 'rep', note: '하체' }] }, delay: 300 }];
  await t.act('planAi').click(); await sent('plan', n2); await page.fill(F, '하체 한 번 더'); await blur(); await t.waitPlan('during'); await t.sleep(300);
  const p2 = t.aiCalls('plan').slice(n2); eq(p2.map((r) => input(r).trainer_focus || null), [null, '하체 한 번 더'], '처음에는 없던 초점을 두 번째에 보낸다');
  eq([await plan(), await focus(), /그대로 두었습니다/.test(await toast())], [['레그 프레스/3/15/60'], '하체 한 번 더', false], '적은 초점에 맞춘 줄이 들어온다');

  step('초점 칸에 커서를 둔 채 일지 확정을 눌러도 기다리기는 끝난다');
  // 아이폰처럼 커서를 옮기지 않고 누른다
  const press = async (sel) => { await page.evaluate((q) => document.querySelector(q).click(), sel); await t.sleep(300); }, onFocus = () => page.evaluate((q) => document.activeElement === document.querySelector(q), F);
  await open('stay'); const n9 = t.aiCalls('plan').length;
  t.script.plan = [{ json: D.PLAN, delay: 600 }, { json: { focus: '하체 근력을 이어 갑니다', items: [{ name: '레그 프레스', sets: 3, reps: 15, weight: 60, unit: 'rep', note: '하체' }] }, delay: 1500 }];   // 묻는 창을 누르기 전에 계획이 와 버리지 않게 넉넉히 둔다
  await press('#app [data-act="planAi"]'); await sent('plan', n9); await page.click(F); await page.keyboard.type('상체 위주로'); await t.sleep(1400);
  eq([(await t.s('stay')).planState, t.aiCalls('plan').length - n9, await onFocus()], ['run', 1, true], '(커서가 초점 칸에 있는 동안에는 적는 것을 기다린다)');
  await press('#app [data-act="finalize"]'); eq(await t.sheetTitle(), '다음 수업 계획을 아직 만드는 중입니다', '확정을 누르면 계획을 기다릴지 묻는다'); await press('#sheet-root [data-act="finPlanWait"]');
  await t.until(async () => !(await t.sheetTitle()), 8000, '기다리던 창이 닫힘'); await t.sleep(300);
  eq([t.aiCalls('plan').slice(n9).map((r) => input(r).trainer_focus || null), await plan(), await focus(), /다음 수업 계획이 만들어졌습니다/.test(await toast())], [[null, '상체 위주로'], ['레그 프레스/3/15/60'], '상체 위주로', true], '기다리기가 끝나고, 적은 초점에 맞춘 계획이 보인다');
  await t.sleep(700); await fin(); eq([(await t.s('stay')).status, await np('stay')], ['done', ['상체 위주로', ['레그 프레스 60kg × 15회 × 3세트']]], '본 계획이 그대로 나간다');

  step('지운 초점은 저절로 돌아오지 않는다. AI로 다시 짜기를 누르면 채운다');
  await open('clear'); await page.fill(F, ''); await blur(); t.script.organize = [{ json: LESSON }]; t.script.plan = [{ json: D.PLAN }]; const n3 = t.aiCalls('organize').length;
  await t.act('reorganize').click(); await sent('organize', n3); await t.waitAi('clear', 'ok'); await t.waitPlan('clear'); await t.sleep(250); eq([await focus(), 'trainer_focus' in input(t.aiCalls('plan').slice(-1)[0])], ['', false], '다시 정리해도 빈 채로 둔다');
  const lateAuto = () => page.evaluate(() => window.NG.lateAuto(window.NG.M.session('clear'))), un = await lateAuto(); await page.fill(F, '어깨 가동성'); await blur(); eq([un, await lateAuto()], [true, false], '초점을 적으면 손댄 일지로 본다(늦게 온 글로 저절로 다시 정리하지 않는다)'); await page.fill(F, ''); await blur();
  await t.act('planAi').click(); await t.waitPlan('clear'); await t.sleep(300); eq(await focus(), '상체와 코어를 함께', '직접 누르면 AI가 쓴 초점이 들어온다');

  await open('gone'); await page.fill(F, ''); await blur(); await box('gone', '스쿼트').first().fill('30'); await blur(); await t.sleep(300); eq([await plan(), await focus()], [['스쿼트/3/12/35'], ''], '줄은 오늘 기록을 따라가도 지운 초점은 빈 채로 둔다');
  await t.act('prule').click(); await t.sleep(200); eq(await focus(), '', '오늘 기록으로 다시 만들어도 마찬가지다');
  await open('only'); eq(await focus(), '어깨 풀고 시작', '(지난번에 저장된 초점)'); await page.fill(F, ''); await blur(); await fin(); eq([(await t.s('only')).status, await page.evaluate(() => (window.NG.M.member('m_c').nextPlan || {}).focus)], ['done', ''], '초점만 있던 계획을 비우면 회원에게 저장된 것도 비운다');

  step('적은 초점이 뺀 운동을 말해도 앱이 지우지 않고 알려 준다');
  await open('named'); await page.fill(F, '런지 자세 잡기'); await blur(); await t.answer('런지', 'aiNo'); await t.sleep(300);
  eq([await focus(), /다음 수업 계획에 런지 이야기가 남아 있습니다/.test(await toast())], ['런지 자세 잡기', true], '트레이너가 적은 글은 그대로 두고 알린다');
  const own = '오늘 스쿼트 20kg 12회 3세트를 잘했으니 이어 갑니다'; await page.fill(F, own); await blur(); await box('named', '스쿼트').first().fill('30'); await blur(); await t.sleep(300); eq(await focus(), own, '숫자를 고쳐도 적은 초점은 앱이 비우지 않는다');
  eq(await page.evaluate(() => { const N = window.NG, s = JSON.parse(JSON.stringify(N.M.session('named'))); s.status = 'done'; s.aiNo = { '시티드로우': 1, '플랭크': 1 }; N._t.prunePlan(s); return [s.next.focus, s.next.items.map((x) => x.name)]; }), [own, ['스쿼트']], '계획의 운동이 모두 빠져 다시 만들 때도 그대로다');

  step('오늘 카드에서 아님을 눌러도, 다음에 하기로 한 그 운동은 계획에 남는다');
  const kept = (said) => page.evaluate((l) => { const N = window.NG, s = JSON.parse(JSON.stringify(N.M.session('named'))); s.edited = {}; s.entries = []; s.gone = []; s.aiNo = { '레그컬': 1, '플랭크': 1 }; s.ai2 = Object.assign({}, s.ai2, { said: l, seen: [], suspects: [] }); s.next = { by: 'ai', focus: '', items: ['이너타이', '레그 컬', '플랭크', '레그 익스텐션'].map((n) => ({ name: n, sets: 3, reps: 12, weight: null, unit: 'rep', note: '' })) }; N._t.prunePlan(s); return s.next.items.map((x) => x.name); }, said);
  eq([await kept([{ name: '하체 운동 (이너타이, 레그 컬)', detail: '' }]), await kept([{ name: '하체 운동', detail: '이너타이와 레그 컬로 합니다.' }]), await kept([{ name: '레그 컬', detail: '' }]), await kept([{ name: '하체 운동 (불가리안 스플릿 스쿼트, 이너타이, 레그 컬', detail: '플랭크 대신 가볍게 합니다.' }]), await kept([{ name: '하체 운동 (이너타이, 레그 컬)', detail: '' }, { name: '벤치프레스', detail: '가볍게 합니다.' }])], [0, 0, 0, 0, 0].map(() => ['이너타이', '레그 컬', '레그 익스텐션']), '괄호 안에 적힌 운동도(길어서 잘린 것도), 부위에 붙은 설명이 부른 운동도, 따로 적힌 운동도 남는다');
  eq([await kept([]), await kept([{ name: '하체 운동', detail: '가볍게 합니다.' }]), await kept([{ name: '스티프 레그 데드리프트', detail: '' }]), await kept([{ name: '라잉 레그 컬', detail: '' }]), await kept([{ name: '하체 운동', detail: '레그 컬 말고 이너타이로 합니다.' }]), await kept([{ name: '하체 운동 (레그 컬 빼고 이너타이)', detail: '플랭크 대신, 가볍게 합니다.' }])], [0, 0, 0, 0, 0, 0].map(() => ['이너타이', '레그 익스텐션']), '다음에 하자고 하지 않은 운동은 빠진다');
  eq([await kept([{ name: '하체 운동', detail: '레그 컬은 당분간 안 합니다. 이너타이로 합니다.' }]), await kept([{ name: '하체 운동', detail: '레그 컬보다 이너타이 위주로 합니다.' }]), await kept([{ name: '하체 운동', detail: '레그 컬은 쉬고 이너타이로 합니다.' }])], [0, 0, 0].map(() => ['이너타이', '레그 익스텐션']), '하지 않겠다고 말한 운동도 빠진다');
  eq(await kept([{ name: '하체 운동', detail: '이너타이 말고도 레그 컬까지 합니다.' }]), ['이너타이', '레그 컬', '레그 익스텐션'], '"말고도"는 함께 하자는 말이다');

  step('넘어온 운동이 든 계획을 직접 고쳐 둔 일지: 줄은 그대로 두고, 하지 못했다는 메모만 없앤다');
  await open('rowed'); eq([(await t.cards()).length, await plan(), await notes()], [0, ['스쿼트/3/12/20', '런지/2/10/'], ['', '']], '연 때부터'); t.script.organize = [{ json: LESSON, delay: 1000 }]; const n4 = t.aiCalls('plan').length; await t.act('reorganize').click(); await t.sleep(300);
  await cell(0, 'w').fill('22'); await blur(); await t.sleep(200); await t.waitAi('rowed', 'ok'); await t.answer('스쿼트', 'aiOk'); await t.sleep(300);
  eq([await plan(), await notes()], [['스쿼트/3/12/22', '런지/2/10/'], ['', '']], '정리하는 동안 고친 숫자는 맞음을 눌러도 그대로다');
  await t.answer('런지', 'aiOk'); await t.sleep(300); await fin(); eq([(await np('rowed'))[1], t.aiCalls('plan').length - n4], [['스쿼트 22kg × 12회 × 3세트', '런지 10회 × 2세트'], 0], '직접 고친 줄이 남고, AI 계획은 부르지 않는다');

  step('고친 줄에 맞지 않는 메모는 남지 않는다');
  await open('notes'); await cell(0, 'w').fill('30'); await cell(1, 'name').fill('레그 익스텐션'); await blur(); await t.sleep(200); eq([await plan(), await notes()], [['스쿼트/3/12/30', '레그 익스텐션/2/12/'], ['', '']], '화면'); await fin(); eq((await np('notes'))[1], ['스쿼트 30kg × 12회 × 3세트', '레그 익스텐션 12회 × 2세트'], '저장한 줄');
  await open('ainotes'); await cell(0, 'w').fill('30'); await cell(1, 'name').fill('데드버그'); await blur(); await t.sleep(200); eq(await notes(), ['지난 수업에서 하체를 주로 했습니다.', ''], '까닭이 그대로인 메모는 두고, 다른 운동으로 바꾼 줄의 메모는 지운다');

  step('숫자 없이 완료만 누른 운동: 녹음에서 들은 무게·횟수를 버리지 않고 묻는다');
  await open('bare'); await page.locator('#entries [data-act="setDone"][data-e="bare_런지"]').click(); await t.sleep(200); ok((await t.s('bare')).entries[1].did, '(한 운동으로 센다)');
  t.script.organize = [{ json: LESSON }]; t.script.plan = [{ json: D.PLAN }]; const n5 = t.aiCalls('organize').length; await t.act('reorganize').click(); await sent('organize', n5); await t.waitAi('bare', 'ok'); await t.waitPlan('bare'); await t.sleep(250);
  eq(input(t.aiCalls('organize')[n5]).manual_entries.map((x) => x.name), ['스쿼트'], '숫자를 적은 운동만 이미 적은 기록으로 보낸다'); eq((await t.cards()).map((c) => [c.name, c.need]), [['스쿼트', false], ['런지', true]], '같은 이름의 카드를 하나 더 만들지 않고 그 카드에서 묻는다');
  await t.answer('런지', 'aiOk'); await t.sleep(300); await fin(); eq((await t.payload('bare')).ex.map((x) => x[0] + ' ' + x[2]), ['스쿼트 20kg × 12회 × 3세트', '런지 10회 × 2세트'], '들은 숫자가 나간다');
  await open('held'); await page.locator('#entries [data-act="setDone"]').click(); await t.sleep(200); await page.locator('#ai-card [data-act="susAdd"]').first().click(); await t.sleep(300);
  eq((await t.s('held')).entries.map((e) => [e.name, e.sets.map((x) => x.w + 'x' + x.r + (x.done ? ' 완료' : ''))]), [['레그 프레스', ['60x15 완료', '60x15 완료']]], '확인이 필요한 항목에서 추가해도 숫자가 들어간다');
});
