#!/usr/bin/env node
/* S) 뒤늦게 오는 것들: 끝낸 뒤에 도착한 받아쓰기, 말로 고친 숫자, 확정 창 뒤에서 들어온 AI 글·계획, 완료 표시가 없는 손 입력 운동 */
'use strict';
const D = require('./data');
require('./lib').flow('s-late', '늦게 온 녹음 · 말로 고친 숫자 · 확정 전 물음', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  const now = Date.now(), H = 3600000, at = now - 40 * D.DAY;
  let k = 0;
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H, Object.assign({ status: 'draft', aiState: '', planState: 'ok', next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const tx = (seg, q) => ({ t: seg.turns.map((x) => x.t).join('\n'), at: q * 10000, q });
  const sq = (o) => D.entry17('스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o);
  const hand = (name, sets) => { const e = D.entry17(name, '하체', sets); e.sets.forEach((x) => { x.done = false; }); return e; };
  const ai2 = { v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] };
  const S = [
    conf('u1', { aiState: 'ok', ai2, aiAt: now, summary: '오늘 스쿼트를 했습니다.', entries: [sq()] }),
    conf('a1', { tx: [tx(D.SEG1, 1)], seq: 1 }), conf('a2', { tx: [tx(D.SEG1, 1)], seq: 1 }), conf('a3', { aiState: 'ok', ai2, aiAt: now, entries: [sq()], tx: [tx(D.SEG1, 1)], aiTx: 1, seq: 1 }),
    conf('b1', { aiState: 'ok', ai2, aiAt: now, entries: [sq()], tx: [tx(D.SEG1, 1)], aiTx: 1 }), conf('b2', { aiState: 'ok', ai2, aiAt: now, entries: [sq()], tx: [tx(D.SEG1, 1)], aiTx: 1 }),
    conf('c1', { tx: [tx(D.SEG1, 1)] }), conf('c2', { aiState: 'ok', ai2, aiAt: now, entries: [sq()] }),
    conf('h1', { entries: [sq(), hand('런지', [[10, 10], [10, 10]]), Object.assign(hand('레그 컬', [[30, 12]]), { src: 'plan', touched: false })], aiState: 'ok', ai2 }),
    conf('h2', { entries: [sq(), hand('런지', [[10, 10]])], aiState: 'ok', ai2 }),
    conf('x1', { entries: [sq()], aiState: 'ok', ai2: Object.assign({}, ai2, { suspects: [
      { name: '덤벨 컬', part: '팔', why: '확실하지 않음', q: '이두 할게요 오 킬로 열두 개', seg: 1, said: '이두', unit: 'rep', sets: [{ w: 5, r: 12 }], fb: null },
      { name: '레그 프레스', part: '하체', why: '근거 문장을 받아쓴 글에서 찾지 못함', q: '레그프레스 가겠습니다', seg: -1, said: '레그프레스', unit: 'rep', sets: [{ w: 60, r: 15 }], fb: null }] }) }),
    conf('n1', { entries: [sq()], aiState: 'ok', ai2 })
  ];
  delete S[S.length - 1].confirm;
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 40, at)].concat(S.filter((s) => s.confirm).map(D.usedBy)) });
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(500); };
  const sheetOn = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const tap = async (act) => { await t.sleep(500); await page.locator('#sheet-root [data-act="' + act + '"]').last().click(); await t.sleep(250); };
  const fin = async () => { await t.sleep(500); await t.act('finalize').click(); await t.sleep(350); };
  const toast = () => page.evaluate(() => (document.querySelector('#toast-root') || {}).textContent || '');
  const queue = (sid) => page.evaluate((id) => { const T = window.NG._t; T.Q.hold = Date.now() + 9e6; return T.enqueue(id, new Blob([new Uint8Array(9000)], { type: 'audio/mp4' }), null); }, sid);
  const send = async (seg) => { t.script.stt = [].concat(seg); await page.evaluate(() => { window.NG._t.Q.hold = 0; window.NG._t.pump(); }); };
  const names = async (sid) => (await t.payload(sid)).ex.map((x) => x[0]);
  const sets = async (sid, n) => (await t.s(sid)).entries.find((e) => e.name === n).sets.map((x) => x.w + 'x' + x.r + (x.done ? '' : '-')).join(' ');
  const orgs = () => t.aiCalls('organize').length;
  const ONE = D.organize({ exercises: [D.SQUAT], summary: [{ text: '오늘은 스쿼트를 진행했습니다.', about: ['스쿼트'] }] });
  const TWO = D.organize({ exercises: [D.SQUAT, D.LUNGE], summary: [{ text: '오늘은 스쿼트와 런지를 진행했습니다.', about: ['스쿼트', '런지'] }] });

  step('보통 수업: 한 번 눌러 확정된다');
  await open('u1'); await fin();
  eq([(await t.s('u1')).status, await sheetOn()], ['done', ''], '묻는 창 없이 확정');

  step('늦은 녹음: 손대지 않은 초안은 마지막 구간이 오면 한 번 저절로 이어서 정리한다');
  t.script.organize = [{ json: ONE }, { json: TWO }, { json: ONE }, { json: TWO }]; t.script.plan = [{ json: D.PLAN }, { json: D.PLAN }, { json: D.PLAN }, { json: D.PLAN }];
  await queue('a1'); await open('a1'); await t.act('reorganize').click(); await t.waitAi('a1', 'ok'); await t.waitPlan('a1');
  await t.wait(() => /아직 글로 바뀌지 않은 녹음 1구간이 있습니다\. 바뀌면 이어서 정리합니다\./.test(document.querySelector('#ai-card').textContent), null, 5000, '남은 구간 안내');
  ok(true, 'AI 정리 칸이 남은 구간을 알린다');
  let n = orgs(); await send(D.SEG2);
  await t.wait(() => (window.NG.M.session('a1').entries || []).length === 2, null, 15000, '런지까지 정리됨');
  await t.waitPlan('a1'); await t.sleep(1500);
  eq([orgs() - n, (await t.cards()).map((c) => c.name)], [1, ['스쿼트', '런지']], '한 번만 다시 정리하고 런지를 찾았다');
  ok(!/더 도착|바뀌지 않은/.test(await t.text('#ai-card')), '남은 알림이 없다', await t.text('#ai-card'));

  step('늦은 녹음: 트레이너가 확인을 시작했으면 저절로 바꾸지 않고 확정할 때 묻는다');
  await queue('a2'); await open('a2'); await t.act('reorganize').click(); await t.waitAi('a2', 'ok'); await t.waitPlan('a2');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(300);
  await fin(); ok(/아직 글로 바뀌지 않은 녹음이 1구간 있습니다/.test(await sheetOn()), '남은 구간을 묻는다', await sheetOn());
  await t.shot('txgate'); await tap('finTxWait'); eq((await t.s('a2')).status, 'draft', '기다리기: 그대로 초안');
  n = orgs(); await send(D.SEG2);
  await t.wait(() => /더 도착했습니다/.test(document.querySelector('#ai-card').textContent), null, 8000, '다시 정리 안내'); await t.sleep(1500);
  eq(orgs() - n, 0, '저절로 정리하지 않는다');
  await fin(); ok(/아직 정리하지 않은 글이 있습니다/.test(await sheetOn()), '정리하지 않은 글을 묻는다', await sheetOn());
  await tap('finReorg'); await t.wait(() => (window.NG.M.session('a2').entries || []).length === 2, null, 15000, '다시 정리로 런지'); ok(true, '다시 정리하기가 새 글까지 넣는다'); await t.waitPlan('a2');

  step('확정한 뒤에 온 글: 몇 마디면 조용하고, 내용이 있으면 알리고 다시 고칠 때까지 표시가 남는다');
  await queue('a3'); await queue('a3'); await open('a3'); await fin(); await tap('finNoTx');
  eq((await t.s('a3')).status, 'done', '지금 확정');
  await send({ dur: 3, turns: [{ sp: 0, t: '네 좋아요' }] }); await t.wait(() => window.NG.M.session('a3').tx.length === 2, null, 8000, '짧은 글'); await t.sleep(300);
  eq([(await t.s('a3')).txLate || 0, /뒤늦게/.test(await toast())], [0, false], '몇 마디뿐인 글은 알리지 않는다');
  await t.go('#/'); await send(D.SEG2);
  await t.wait(() => /늦게 도착한 녹음 있음/.test((document.querySelector('#app a[href="#/review/a3"]') || {}).textContent || ''), null, 12000, '홈의 표시');
  ok(/뒤늦게 글로 바뀌었습니다/.test(await toast()), '알림이 뜬다', await toast()); await t.shot('home-late');
  await open('a3'); ok(/확정한 뒤에 받아쓴 글이 더 도착했습니다/.test(await t.text('#ai-card')), '일지에 안내', await t.text('#ai-card')); await t.shot('done-late');
  await page.locator('#ai-card [data-act="reopen"]').click(); await tap('confirmOk'); await t.sleep(300);
  { const s = await t.s('a3'); eq([s.status, !!s.txLate, !!s.aiLate], ['draft', false, true], '다시 고치기: 표시가 지워지고 다시 정리를 권한다'); }

  step('말로 고친 숫자: 카드에서 묻고, 앱이 스스로 바꾸지 않는다');
  const FIX = '스쿼트는 25킬로였습니다. 깊이가 좋았습니다.';
  const fix = (q) => D.organize({ exercises: [D.ex({ name: '스쿼트', said_as: '스쿼트', quote: q || '스쿼트는 25킬로였습니다', seg: 0, sets: [{ w: 25, r: null }] })] });
  t.script.organize = [{ json: fix() }, { json: fix() }, { json: fix() }]; t.script.plan = [{ json: D.PLAN }, { json: D.PLAN }, { json: D.PLAN }];
  const recap = async (sid, text) => { await t.act('recap').click(); await t.recap(text); await t.wait((id) => window.NG.M.session(id).aiState !== 'ok', sid, 5000, '다시 정리 시작').catch(() => { }); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(400); };
  await open('b1'); await recap('b1', FIX);
  eq(await sets('b1', '스쿼트'), '20x12 20x12 20x12', '기록은 그대로');
  { const c = await t.text('#entries .say'); ok(/말로 정리한 숫자와 다릅니다/.test(c) && /20kg/.test(c) && /25kg × 12회 × 3세트/.test(c), '카드에 두 숫자와 단추가 있다', c); }
  await t.shot('say-card');
  await fin(); ok(/말로 정리한 숫자와 기록이 다른 운동 1개/.test(await sheetOn()), '확정할 때 묻는다', await sheetOn()); await t.shot('saygate'); await tap('finSayBack');
  await t.act('sayUse').click(); await t.sleep(400);
  eq([await sets('b1', '스쿼트'), await page.locator('#entries .say').count()], ['25x12 25x12 25x12', 0], '말한 대로 바꾸기');
  await fin(); eq((await t.s('b1')).status, 'done', '답한 뒤에는 묻지 않고 확정');
  await open('b2'); await recap('b2', FIX); await t.act('sayKeep').click(); await t.sleep(400);
  await t.act('reorganize').click(); await t.sleep(300); await t.waitAi('b2', 'ok'); await t.waitPlan('b2');
  eq([await sets('b2', '스쿼트'), await page.locator('#entries .say').count()], ['20x12 20x12 20x12', 0], '기록 그대로 두기는 기억된다');

  await page.evaluate(() => { const s = window.NG.M.session('b2'), e = s.entries[0]; delete e.sayNo; e.sets.forEach((x) => { x.w = 22; }); });   // 말로 정리한 뒤에 손으로 고친 숫자
  t.script.organize = [{ json: fix() }]; t.script.plan = [{ json: D.PLAN }];
  await t.act('reorganize').click(); await t.sleep(300); await t.waitAi('b2', 'ok'); await t.waitPlan('b2'); await t.sleep(300);
  eq([await sets('b2', '스쿼트'), await page.locator('#entries .say').count()], ['22x12 22x12 22x12', 0], '말로 정리한 뒤에 고친 숫자는 다시 묻지 않는다');

  step('확정 창 뒤에서 들어온 AI 글과 계획');
  t.script.organize = [{ json: ONE, delay: 2500 }]; t.script.plan = [{ json: D.PLAN }];
  await page.evaluate(() => { const s = window.NG.M.session('c1'); s.entries = [{ id: 'e_c', name: '벤치프레스', part: '가슴', unit: 'rep', sets: [{ w: 40, r: 10, done: true }], note: '', src: 'manual', touched: true }]; delete s.confirm; });
  await open('c1'); await t.act('reorganize').click(); await fin();
  ok(/회차가 나오지 않습니다/.test(await sheetOn()), '수업 확인 창이 회차 이야기를 한다', await sheetOn());
  await t.waitAi('c1', 'ok'); await t.waitPlan('c1'); await tap('finalizeGo');
  if (/확인하지 않은|확인이 필요한|찾은 운동/.test(await sheetOn())) await tap('finOkAll');
  ok(/묻는 사이에 .*들어왔습니다/.test(await sheetOn()), '들어온 글을 보여 준다', await sheetOn()); await t.shot('lategate');
  await tap('finLateOk'); eq((await t.s('c1')).status, 'done', '그대로 확정');
  t.script.plan = [{ json: D.PLAN, delay: 3000 }];
  await open('c2'); await t.act('planAi').click(); await fin();
  ok(/계획을 아직 만드는 중/.test(await sheetOn()), '계획을 만드는 중이면 묻는다', await sheetOn()); await tap('finPlanWait');
  await t.waitPlan('c2'); await t.sleep(900);
  eq([await sheetOn(), (await t.s('c2')).status], ['', 'draft'], '계획이 오면 창이 닫히고 초안으로 남는다');
  ok(/계획이 만들어졌습니다/.test(await toast()), '확인하라고 알린다', await toast());
  ok(await page.evaluate(() => { const r = document.querySelector('#plan-edit').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), '계획 칸이 화면에 보인다');
  await fin(); eq((await t.s('c2')).status, 'done', '다시 누르면 바로 확정');

  step('완료 표시가 없는 손 입력 운동');
  await open('h1'); await fin();
  { const x = await sheetOn(); ok(/완료 표시가 없는 운동 1개/.test(x) && /런지/.test(x) && !/레그 컬/.test(x), '손으로 넣은 것만 묻는다(계획에서 온 줄은 아님)', x); } await t.shot('handgate');
  await tap('finHandOk'); eq([(await t.s('h1')).status, await names('h1')], ['done', ['스쿼트', '런지']], '적힌 대로 한 것으로 하고 확정');
  await open('h2'); await fin(); await tap('finHandDrop'); eq([(await t.s('h2')).status, await names('h2')], ['done', ['스쿼트']], '빼고 확정');

  step('확신하지 못한 운동: 받아쓴 글에 없는 문장은 추가해도 따로 묻는다');
  await open('x1'); await fin(); await t.shot('held'); await tap('finSusAdd');
  { const s = await t.s('x1'); eq([s.status, s.entries.map((e) => e.name + (e.need ? '?' : ''))], ['draft', ['스쿼트', '덤벨 컬', '레그 프레스?']], '근거가 있는 것만 바로 추가'); }
  ok(/따로 확인해 주세요/.test(await sheetOn()), '나머지는 따로 묻는다', await sheetOn()); await t.shot('held-need');
});
