#!/usr/bin/env node
/* ZA) 다시 정리해도 잃지 않는다: 한 문장에 말한 두 운동 · 이름이 비슷한 다른 운동 · 빼기로 했다가 다시 말한 운동 · 돌아가서 확인만 한 운동 ·
      글을 치는 사이에 바뀐 카드와 없어진 칸 */
'use strict';
const D = require('./data');
require('./lib').flow('za-again', '다시 정리해도 한 운동을 잃지 않는다 · 치는 사이에 바뀐 카드', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY, ex = D.ex; let k = 0;
  const TWO = '벤치 40킬로로 10개씩 세 세트 하고 플라이 10킬로로 15개씩 두 세트 갈게요', LYING = '이번엔 누워서 미는 거 갈게요. 40킬로로 10개';
  const sess = (id, segs, entries) => { const tx = segs.map((x, i) => ({ q: i + 1, at: i * 180000, t: typeof x === 'string' ? x : D.words(x).join(' ') })), s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, { status: 'draft', no: null, planState: '', aiState: '', next: { focus: '', items: [], by: 'rule' }, tx, seq: tx.length, sttOk: tx.length, aiTx: tx.length, entries: entries || [] }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const roll = (id) => [D.entry17('폼롤러', '기타', [[null, 10]], { id: id + '_폼롤러' })], both = [D.SEG1, D.SEG2];
  const rows = [
    sess('two', ['안녕하세요 오늘은 가슴 하겠습니다. ' + TWO + '. 하나 둘 셋 넷 다섯. 팔꿈치 각도 좋아요.']), sess('later', ['안녕하세요. ' + TWO + '. 하나 둘 셋.']),
    sess('like', [D.SEG1, '이번엔 고블릿 스쿼트 12킬로로 10개씩 두 세트 갈게요. 하나 둘 셋 넷 다섯. 좋습니다.']), sess('nick', [D.SEG1, LYING + '.']), sess('no', [D.SEG1, LYING + '.']),
    sess('back', both), sess('name', ['이번엔 앉아서 당기는 거 로우 30킬로로 15개 세 세트 갈게요. 하나 둘 셋 넷 다섯.']),
    sess('stale', both, roll('stale')), sess('typed', both, roll('typed')), sess('sets', both, roll('sets')), sess('plan', both, roll('plan')), sess('memo', both, roll('memo'))
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at)].concat(rows.map(D.usedBy)), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  await t.fastSegments();
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); }, toast = () => t.text('#toast-root');
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const st = async (sid) => (await t.s(sid)).status, sent = async (sid) => (await t.payload(sid)).ex.map((x) => (x[0] + ' ' + x[2]).trim());
  const cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : ''));
  const called = (n) => t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'), done = async (sid) => { await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(300); };
  const again = async (sid, json, delay) => { t.script.organize = [{ json: D.organize(json), delay: delay || 0 }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await called(n); if (!delay) await done(sid); };
  const say = async (sid, text, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('recap').click(); await t.recap(text); await called(n); await done(sid); return JSON.parse(t.aiCalls('organize')[n].json.messages[0].content); };
  const reopen = async () => { await t.act('reopen').click(); await tap('confirmOk'); await t.sleep(400); };
  const card = (name) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) }), memo = async (sid) => { await page.locator('#entries [data-inp="enote"][data-e="' + sid + '_폼롤러"]').click(); await page.keyboard.type('등 풀기'); };
  const BENCH = ex({ name: '벤치프레스', said_as: '벤치', quote: TWO, seg: 1, sets: [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }] }), FLY = ex({ name: '덤벨 플라이', said_as: '플라이', quote: TWO, seg: 1, sets: [{ w: 10, r: 15 }, { w: 10, r: 15 }] });
  const GUESS = ex({ name: '벤치프레스', said_as: '누워서 미는 거', quote: LYING, seg: 2, confidence: 'low', sets: [{ w: 40, r: 10 }] }), SAY = '벤치 40킬로로 10개씩 세 세트 했습니다';
  const SAID = ex({ name: '벤치프레스', said_as: '벤치', quote: SAY, seg: 0, sets: [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }] }), LOW = Object.assign({}, D.LUNGE, { confidence: 'low' });

  step('이름이 바뀐 것인가, 다른 운동인가');
  const Q1 = '로우 30킬로로 15개씩 세 세트 갈게요', Q2 = '스쿼트 20킬로 하고 고블릿 스쿼트 12킬로로 갈게요', Q3 = '바벨 스쿼트 20킬로로 12개씩 갈게요';
  eq(await page.evaluate((l) => l.map((a) => window.NG._t.renamed({ name: a[0], ai: { q: a[1], said: a[2] } }, { name: a[3], q: a[4], said: a[5] })), [
    ['바벨 로우', Q1, '로우', '시티드 로우', Q1, '로우'], ['바벨 스쿼트', Q3, '바벨 스쿼트', '스쿼트', Q3, '스쿼트'], ['스쿼트', Q3, '스쿼트', '바벨 스쿼트', Q3, '바벨 스쿼트'], ['고블릿 스쿼트', '고블릿 스쿼트 12킬로 갈게요', '고블릿', '스쿼트', '고블릿 스쿼트 12킬로 갈게요', '스쿼트'],
    ['덤벨 플라이', TWO, '플라이', '벤치프레스', TWO, '벤치'], ['덤벨 플라이', TWO, '', '벤치프레스', TWO, '벤치'], ['고블릿 스쿼트', Q2, '고블릿 스쿼트', '스쿼트', Q2, '스쿼트'], ['스쿼트', Q2, '스쿼트', '고블릿 스쿼트', Q2, '고블릿 스쿼트'],
    ['고블릿 스쿼트', Q2, '고블릿 스쿼트', '스쿼트', D.SQUAT.quote, '스쿼트'], ['바벨 스쿼트', '', '', '스쿼트', Q3, '스쿼트'], ['덤벨 플라이', '', '', '벤치프레스', TWO, '벤치'],
    ['덤벨 체스트 프레스', LYING, '누워서 미는 거', '벤치프레스', LYING, '']
  ]), [true, true, true, true, false, false, false, false, false, true, false, true], '같은 말을 다르게 옮긴 것만 이름이 바뀐 것이다');

  step('한 문장에서 두 운동을 말했다: 다시 정리가 하나만 찾아도 나머지를 잃지 않는다');
  await open('two'); await again('two', { exercises: [BENCH] }); eq(await cards(), ['벤치프레스?'], '(첫 정리)'); await again('two', { exercises: [FLY] });
  eq([await cards(), (await t.s('two')).ai2.suspects.map((x) => [x.name, x.lost])], [['덤벨 플라이?'], [['벤치프레스', 1]]], '빠진 운동이 확인이 필요한 항목에 남는다');
  await t.answer('덤벨 플라이', 'aiOk'); await fin(); ok(/벤치프레스 · 40kg × 10회 × 3세트/.test(await sheet()), '확정할 때 묻는다', await sheet()); await tap('finSusAdd'); eq([await st('two'), await sent('two')], ['done', ['덤벨 플라이 10kg × 15회 × 2세트', '벤치프레스 40kg × 10회 × 3세트']], '두 운동이 모두 나간다');
  await open('later'); await again('later', { exercises: [BENCH] }); await again('later', { exercises: [Object.assign({}, FLY, { said_as: '벤치', status: 'next_time' })] });
  ok((await t.s('later')).ai2.suspects.some((x) => x.name === '벤치프레스' && x.lost), '다음에 할 운동으로 읽은 다른 이름이 답하지 않은 카드를 삼키지 않는다', (await t.s('later')).ai2.suspects);

  step('이름이 비슷해도 다른 문장에서 말한 운동이면 따로 남는다');
  const GOB = ex({ name: '고블릿 스쿼트', said_as: '고블릿 스쿼트', quote: '이번엔 고블릿 스쿼트 12킬로로 10개씩 두 세트 갈게요', seg: 2, sets: [{ w: 12, r: 10 }, { w: 12, r: 10 }] });
  await open('like'); await again('like', { exercises: [D.SQUAT] }); await again('like', { exercises: [GOB] }); eq([await cards(), (await t.s('like')).ai2.suspects.map((x) => x.name)], [['고블릿 스쿼트?'], ['스쿼트']], '스쿼트를 잃지 않는다');

  step('빼고 확정한 운동을 말로 다시 말하면, 줄여 부르거나 풀어 말해도 다시 찾는다');
  await open('nick'); await again('nick', { exercises: [D.SQUAT, GUESS] }); await t.answer('스쿼트', 'aiOk'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusSkip'); eq([await st('nick'), await sent('nick')], ['done', ['스쿼트 20kg × 12회 × 3세트']], '(빼고 확정했다)');
  await reopen(); await again('nick', { exercises: [D.SQUAT, GUESS] }); eq([await cards(), (await t.s('nick')).ai2.suspects], [['스쿼트'], []], '다시 정리만 하면 꺼내지 않는다');
  await say('nick', '스쿼트 다음에 ' + SAY + '.', { exercises: [D.SQUAT, SAID] }); eq(await cards(), ['스쿼트', '벤치프레스?'], '줄여 부른 이름도 알아듣는다');
  await fin(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); await tap('needBack'); await t.answer('벤치프레스', 'aiNo'); await t.sleep(300); if (await t.sheetTitle()) await tap('confirmOk'); await again('nick', { exercises: [D.SQUAT, SAID] }); eq(await cards(), ['스쿼트'], '그 뒤에 아님을 누르면 같은 말로는 돌아오지 않는다');
  const FREE = '바닥에 누워서 미는 운동 40킬로로 10개 했습니다', DESC = Object.assign({}, GUESS, { said_as: '누워서 미는 운동', quote: FREE, seg: 0 });
  await open('no'); await again('no', { exercises: [D.SQUAT, GUESS] }); await t.answer('스쿼트', 'aiOk'); await fin(); await tap('finSusSkip'); await reopen();
  await say('no', FREE + '.', { exercises: [D.SQUAT, DESC] }); eq((await t.s('no')).ai2.suspects.map((x) => x.name), ['벤치프레스'], '이름 없이 풀어 말한 문장이 근거여도 다시 묻는다');
  await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusSkip'); await reopen(); await again('no', { exercises: [D.SQUAT, DESC] }); eq((await t.s('no')).ai2.suspects, [], '듣고도 다시 뺐으면 같은 말로는 묻지 않는다');
  await t.closeSheet(); await open('no'); await page.evaluate(() => { const N = window.NG, s = N.M.session('no'); s.aiNo = { '벤치프레스': 1 }; N.M.putSession(s); });
  const q0 = await say('no', FREE + '. 숄더 프레스 20킬로로 10개씩 했습니다.', { exercises: [D.SQUAT] }); eq(q0.rejected, ['벤치프레스'], '다른 운동(숄더 프레스)을 말한 것으로는 아님이 풀리지 않는다');
  const q1 = await say('no', FREE + '. 숄더 프레스 20킬로로 10개씩 했습니다. ' + SAY + '.', { exercises: [D.SQUAT, SAID] }); eq([q1.rejected, await cards()], [[], ['스쿼트', '벤치프레스?']], '아님으로 지운 운동도 줄임말로 다시 말하면 찾는다');

  step('돌아가서 확인은 빼기가 아니다: 다음 정리가 확실하게 찾으면 카드로 올라온다');
  await open('back'); await again('back', { exercises: [D.SQUAT, LOW] }); await t.answer('스쿼트', 'aiOk'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusBack'); await fin(); eq(await st('back'), 'done', '(다시 누르면 묻지 않고 확정한다)');
  await reopen(); await again('back', { exercises: [D.SQUAT, LOW] }); eq((await t.s('back')).ai2.suspects.map((x) => x.name), ['런지'], '아직 확실하지 않으면 확인이 필요한 항목에 그대로 있다'); await again('back', { exercises: [D.SQUAT, D.LUNGE] }); eq(await cards(), ['스쿼트', '런지?'], '확실하게 찾으면 카드로 묻는다');

  step('확인 창 뒤에서 이름만 바뀐 운동을 두 번 넣지 않는다');
  const row1 = (name) => ex({ name, said_as: '로우', quote: '이번엔 앉아서 당기는 거 로우 30킬로로 15개 세 세트 갈게요', seg: 1, sets: [{ w: 30, r: 15 }, { w: 30, r: 15 }, { w: 30, r: 15 }] });
  await open('name'); await again('name', { exercises: [row1('시티드 로우')] }); await again('name', { exercises: [row1('바벨 로우')] }, 1500); await fin(); await tap('finNoAi'); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); await t.until(async () => (await cards()).join() === '바벨 로우?', 6000, '창 뒤의 새 정리'); await t.sleep(200);
  for (let i = 0; i < 5 && await st('name') === 'draft'; i++) { const a = await page.evaluate(() => ['finOkAll', 'finNoPlan', 'finLateOk'].find((x) => document.querySelector('#sheet-root [data-act="' + x + '"]'))); if (!a) break; await tap(a); }
  eq([await st('name'), await sent('name')], ['done', ['바벨 로우 30kg × 15회 × 3세트']], '한 운동은 한 번만 나간다');

  step('메모를 치는 사이에 카드의 숫자가 바뀌면, 화면에 보이던 옛 숫자로는 확인되지 않는다');
  const five = Object.assign({}, D.SQUAT, { sets: Array.from({ length: 5 }, () => ({ w: 20, r: 12 })) });
  await open('stale'); await again('stale', { exercises: [D.SQUAT, D.LUNGE] }); await again('stale', { exercises: [five] }, 700); await memo('stale'); await t.waitAi('stale', 'ok'); await t.sleep(300); ok(/3세트/.test(await card('스쿼트').textContent()), '(화면에는 아직 3세트)');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(400); eq([await cards(), /5세트/.test(await card('스쿼트').textContent()), /확인한 뒤 맞음을 다시/.test(await toast())], [['폼롤러', '스쿼트?'], true, true], '바뀐 카드를 보여 주고 다시 묻는다');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(300); eq(await cards(), ['폼롤러', '스쿼트'], '보고 누르면 확인된다'); eq((await t.s('stale')).entries[0].note, '등 풀기', '치던 메모는 남는다');

  step('적던 칸의 운동이나 세트가 새 정리에서 없어지면 알려 준다');
  await open('typed'); await again('typed', { exercises: [D.SQUAT, D.LUNGE] }); await card('런지').locator('.need-ed > summary').click(); await again('typed', { exercises: [D.SQUAT] }, 700); await memo('typed'); await t.waitAi('typed', 'ok'); await t.sleep(300);
  await card('런지').locator('[data-inp="setw"]').first().click(); await page.keyboard.type('1'); await t.sleep(300); eq([await card('런지').count(), /적던 칸이 없어졌습니다/.test(await toast()), (await t.s('typed')).ai2.suspects.map((x) => x.name)], [0, true, ['런지']], '운동이 없어졌다');
  await again('typed', { exercises: [D.SQUAT, D.LUNGE] }); await again('typed', { exercises: [D.SQUAT] }, 700); await memo('typed'); await t.waitAi('typed', 'ok'); await t.sleep(300); await t.answer('런지', 'aiOk'); await t.sleep(300); ok(/자리가 바뀌었습니다/.test(await toast()), '없어진 카드의 맞음을 눌러도 알려 준다', await toast());
  // 그 카드의 칸과 단추 어느 것도 말없이 헛돌지 않는다
  const land = (l) => page.evaluate((x) => { const N = window.NG, s = N.M.session('typed'); N._t.applyAi(s, { quality: 'good', exercises: x }); N.M.putSession(s); N._t.refreshReview(s); }, l.map((x) => ({ name: x.name, part: '하체', unit: 'rep', sets: x.sets, note: '', fb: { w: '', f: '', c: [] }, ai: { q: x.quote, seg: x.seg, conf: 'high', said: x.said_as } })));
  for (const [what, act] of [['잘된 점', async (c) => { await c.locator('[data-inp="efb"]').first().click(); await page.keyboard.type('1'); }], ['메모', async (c) => { await c.locator('[data-inp="enote"]').click(); await page.keyboard.type('1'); }],
    ['세트 추가', (c) => c.locator('[data-act="addSet"]').click()], ['세트 삭제', (c) => c.locator('[data-act="delSet"]').click()], ['이름 수정', (c) => c.locator('[data-act="renameEx"]').click()], ['아님', (c) => c.locator('[data-act="aiNo"]').click()]]) {
    await page.evaluate(() => document.activeElement.blur()); await t.sleep(260); await land([D.SQUAT, D.LUNGE]); await page.evaluate(() => { document.querySelector('#toast-root').textContent = ''; document.querySelectorAll('#entries details').forEach((d) => { d.open = true; }); });
    await page.locator('#entries [data-inp="enote"][data-e="typed_폼롤러"]').click(); await land([D.SQUAT]); const on = await card('런지').count(); await act(card('런지')); await t.sleep(300);
    eq([on, await card('런지').count(), /적던 칸이 없어졌습니다|자리가 바뀌었습니다/.test(await toast()), await t.sheetTitle()], [1, 0, true, ''], '없어진 카드의 ' + what);
  }
  await open('sets'); await again('sets', { exercises: [D.SQUAT] }); await card('스쿼트').locator('.need-ed > summary').click(); await again('sets', { exercises: [Object.assign({}, D.SQUAT, { sets: [{ w: 20, r: 12 }] })] }, 700); await memo('sets'); await t.waitAi('sets', 'ok'); await t.sleep(300);
  await card('스쿼트').locator('[data-inp="setw"]').nth(2).click(); await page.keyboard.type('3'); await t.sleep(300); ok(/적던 칸이 없어졌습니다/.test(await toast()), '세트가 없어졌다', await toast());

  step('메모 칸이나 계획 칸에 커서가 있어도 새로 들어온 것이 없으면 한 번에 확정된다');
  await open('memo'); await again('memo', { exercises: [D.SQUAT] }); await t.answer('스쿼트', 'aiOk'); await t.sleep(200); await again('memo', { exercises: [D.SQUAT] }, 700); await memo('memo'); await t.waitAi('memo', 'ok'); await t.sleep(400);
  await fin(); eq([await st('memo'), await t.sheetTitle(), (await t.s('memo')).entries.map((e) => e.note)], ['done', '', ['등 풀기', '']], '메모 칸: 괜한 알림 없이 확정하고, 적은 메모가 남는다');
  await open('plan'); await again('plan', { exercises: [D.SQUAT] }); await t.answer('스쿼트', 'aiOk'); await t.sleep(200); await page.locator('#plan-edit [data-k="reps"]').first().fill('9'); await again('plan', { exercises: [D.SQUAT] }, 700); await page.locator('#plan-edit [data-k="reps"]').first().click(); await t.waitAi('plan', 'ok'); await t.sleep(400);
  await fin(); eq([await st('plan'), await page.evaluate(() => window.NG.L.planItemText(window.NG.M.session('plan').next.items[0])), (await t.payload('plan')).np], ['done', '25kg × 9회 × 3세트', null], '괜한 알림 없이 확정하고, 고친 횟수가 남는다');
});
