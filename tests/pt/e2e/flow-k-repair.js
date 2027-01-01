#!/usr/bin/env node
/* K) 1.7 로 확정해 이미 보낸 일지 바로잡기: 하지 않은 운동(랫풀다운)이 들어 있는 일지를 여러 길로 고치고 다시 확정한다.
 * 어느 길로 가도 올라간 운동일지(요약·코칭·상태·숙제·메모·피드백·계획)와 다음 수업에 미리 들어갈 운동에 그 이름이 남지 않아야 한다. */
'use strict';
const D = require('./data');
const LAT = '랫풀다운', SAID = '스쿼트 20킬로로 12개씩 세 세트 갈게요. 앉는 깊이가 지난번보다 깊어졌어요.';
require('./lib').flow('k-repair', '1.7 확정본의 하지 않은 운동 바로잡기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 20 * D.DAY;
  const next = () => ({ focus: LAT + ' 무게 올리기', by: 'ai', items: [{ name: '스쿼트', part: '하체', sets: 3, reps: 12, w: 25, unit: 'rep', note: LAT + ' 전에 진행' }, { name: LAT, part: '등', sets: 3, reps: 12, w: 35, unit: 'rep', note: '지난번보다 5kg 올림' }] });
  // 1.7 이 만든 모양 그대로: AI 운동이 done:true, 근거(ai2)가 없다
  const kinds = ['del', 'no', 'live', 'redo', 'recap', 'one', 'all', 'drop'], S = {}, members = [], sessions = [], ledger = [];
  kinds.forEach((k, i) => {
    const mid = 'm_' + k, rid = 'e2eRepair' + k + '0123456789abcdef', s = S[k] = D.session17('s_' + k, mid, now - (i + 5) * 3600000, {
      status: k === 'drop' ? 'draft' : 'done', tx: [{ q: 1, t: SAID }],
      summary: '오늘은 스쿼트와 ' + LAT + '을 진행했습니다. 스쿼트 깊이가 좋아졌습니다.', coaching: LAT + '은 팔꿈치를 아래로 당겨 주세요.\n스쿼트는 무릎을 밖으로 밀어 주세요.', cond: '전반적으로 좋았습니다. 랫 풀다운 뒤 팔이 뻐근하다고 하셨습니다.', homework: LAT + ' 동작을 밴드로 연습\n하루 20분 걷기',
      entries: [D.entry17('스쿼트', '하체', [[20, 12], [20, 12]], { src: 'ai', touched: undefined, aiNew: true, note: LAT + ' 다음에 진행' }), D.entry17(LAT, '등', [[30, 12], [30, 12]], { src: 'ai', touched: k === 'del' ? true : undefined, aiNew: true })], next: next() });
    s.confirm = D.auto(s, 4); s.entries.forEach((e, n) => { e.id = 'e_' + k + n; });
    members.push(D.member17(mid, '김회원', { consent: D.consent(4, at), rid, ridSharedAt: at, ridUp: at, nextPlan: k === 'drop' ? null : Object.assign({ from: s.id }, next()) }));
    sessions.push(s); ledger.push(D.added(mid, 20, at), D.usedBy(s));
  });
  t.secrets.texts = [SAID];
  await t.seed({ settings: D.SETTINGS17, members, sessions, ledger });
  const puts = (k) => t.requests('object').filter((r) => r.method === 'PUT' && r.path.indexOf('e2eRepair' + k + '0') >= 0);
  const plan = (k) => page.evaluate((id) => { const p = window.NG.M.member(id).nextPlan; return p && { f: p.focus, n: p.items.map((i) => i.name), t: JSON.stringify(p) }; }, 'm_' + k);
  const openIt = async (k) => { await t.go('#/review/s_' + k); };
  const sheetOk = () => page.locator('#sheet-root [data-act="confirmOk"]').click();
  const reopen = async (k) => {
    await openIt(k); await t.act('reopen').click(); await sheetOk();
    await t.wait((id) => window.NG.M.session(id).status === 'draft' && document.querySelector('#entries .ex'), 's_' + k, 5000, '다시 고치는 상태');
  };
  const kept = async (k) => { const j = await page.evaluate((id) => window.NG.M.livePayload(id), 'm_' + k); ok(JSON.stringify(j.ss[0].ex).indexOf(LAT) >= 0 && !puts(k).length, k + ': 확정 전에는 회원 운동일지에 고치기 전 내용이 그대로', j.ss[0]); };
  // 다시 확정한 뒤: 올라간 내용과 다음 계획. want = 남아 있어야 하는 운동
  const check = async (k, want, planWant) => {
    if (await page.evaluate((id) => window.NG.M.session(id).status, 's_' + k) !== 'done') await t.act('finalize').click();
    await t.wait((id) => window.NG.M.session(id).status === 'done', 's_' + k, 8000, k + ' 확정');
    const put = await t.until(() => puts(k).pop(), 10000, k + ' 운동일지 올리기'), row = put.json.ss[0], np = await plan(k);
    eq(row.ex.map((x) => x[0]), want, k + ': 올라간 운동');
    ok(!/랫\s*풀|렛풀/.test(JSON.stringify(put.json)), k + ': 올라간 운동일지 어디에도 하지 않은 운동이 없다', { sm: row.sm, cp: row.cp, cd: row.cd, hw: row.hw, ex: row.ex, np: row.np });
    ok(row.sm.length > 5, k + ': 요약은 비어 있지 않다', row.sm);
    eq([np.n, /랫\s*풀/.test(np.t)], [planWant || want, false], k + ': 다음 수업에 미리 들어갈 운동');
    return row;
  };
  // 지난 일지에 있었는데 새 정리에서 나오지 않은 운동은 말없이 없애지 않고 확정할 때 묻는다: 빼고 확정
  const skipLost = async (n) => { await t.act('finalize').click(); await t.sheet(new RegExp('지난 일지에만 있는 운동 ' + n + '개')); ok(new RegExp(LAT + '.*지난 일지에 있던 운동인데 이번 정리에서는 찾지 못했습니다').test(await t.text('#sheet-root')), '빠진 운동을 확정할 때 묻는다'); await t.act('finSusSkip').click(); };
  const cards = async () => (await t.cards()).map((c) => [c.name, c.need]), cardOf = (name) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) });

  step('다시 고치기 → 삭제(트레이너가 손댄 AI 운동)');
  await reopen('del');
  eq(await cards(), [['스쿼트', true], [LAT, false]], '손대지 않은 AI 운동만 확인 전으로 돌아간다');
  await kept('del');
  await t.answer(LAT, 'delEntry'); await sheetOk(); await t.answer('스쿼트', 'aiOk');
  let r = await check('del', ['스쿼트']);
  eq([r.sm, r.cp, r.cd, r.hw, r.ex[0][3]], ['스쿼트 깊이가 좋아졌습니다.', ['스쿼트는 무릎을 밖으로 밀어 주세요.'], '전반적으로 좋았습니다.', ['하루 20분 걷기'], ''], '다른 운동 이야기는 남는다');
  await page.evaluate(() => { window.NG.M.startLesson('m_del'); });
  eq(await page.evaluate(() => { const M = window.NG.M, s = M.live(), n = [s.entries.map((e) => e.name), M.planFor(s).items.map((x) => x.name)]; M.deleteSession(s.id); return n; }), [[], ['스쿼트']], '다음 수업은 운동 없이 시작하고, 참고로 보는 계획에는 스쿼트만 있다');

  step('다시 고치기 → 아님');
  await reopen('no'); await kept('no'); await t.shot('1-reopened');
  await t.answer(LAT, 'aiNo'); await t.answer('스쿼트', 'aiOk'); await check('no', ['스쿼트']);

  step('확정한 일지에서 바로 삭제');
  await openIt('live'); await t.answer(LAT, 'delEntry'); await sheetOk(); await check('live', ['스쿼트']);

  step('다시 고치기 → 다시 정리(새 정리는 그 운동을 찾지 못하고, 계획 호출은 실패)');
  t.okNet.push(['/claude', 500]);
  t.script.organize = [{ json: D.organize({ exercises: [Object.assign({}, D.SQUAT, { cues: [] })] }), delay: 200 }];
  t.script.plan = [{ status: 500, body: { error: 'mock' } }];
  await reopen('redo'); await t.act('reorganize').click(); await t.waitAi('s_redo', 'ok', 20000); await t.waitPlan('s_redo');
  const req = JSON.stringify(t.aiCalls('organize').pop().json.messages);
  { const facts = req.replace(/\\"known_names\\":\[[^\]]*\]/, ''); ok(facts !== req && facts.indexOf(LAT) < 0, 'AI 에 하지 않은 운동을 사실로 보내지 않는다(이름의 표기를 알려 주는 목록은 사실이 아니다)', facts.slice(0, 600)); }
  eq(await cards(), [['스쿼트', true]], '새 정리가 찾은 운동만 제안');
  await t.answer('스쿼트', 'aiOk'); await skipLost(1); await check('redo', ['스쿼트']);

  step('확정한 일지에서 바로 말로 정리하기');
  t.script.organize = [{ json: D.RECAP_AI, delay: 200 }]; t.script.plan = [{ json: D.PLAN }];
  await openIt('recap'); await t.act('recap').click(); await t.recap(D.RECAP); await t.sheet(/다시 고치/); await t.sleep(600); await sheetOk();   // 같은 자리의 단추를 잇달아 누르면 두 번째는 무시된다
  await t.waitAi('s_recap', 'ok', 20000); await t.waitPlan('s_recap');
  await t.answer('레그 프레스', 'aiOk'); await skipLost(2); await check('recap', ['레그 프레스'], ['시티드 로우', '플랭크']);

  step('이름 수정: 이 수업만 · 지난 기록까지');
  for (const k of ['one', 'all']) {
    await reopen(k); await cardOf(LAT).locator('.need-ed > summary').click();
    await t.answer(LAT, 'renameEx'); await page.fill('#rn-name', '시티드 로우');
    if (k === 'one') await page.locator('#rn-scope [data-v="one"]').click();
    await t.act('renameSave').click();
    await t.answer('시티드 로우', 'aiOk'); await t.answer('스쿼트', 'aiOk');
    r = await check(k, ['스쿼트', '시티드 로우']);
    eq([r.cp[0], r.sm.split('.')[0]], ['시티드 로우는 팔꿈치를 아래로 당겨 주세요.', '오늘은 스쿼트와 시티드 로우를 진행했습니다'], k + ': 글에도 새 이름이 조사까지 맞게 들어간다');
  }

  step('1.7 초안 → 확인 안 한 운동은 빼고 확정');
  await openIt('drop'); await t.answer('스쿼트', 'aiOk');
  await cardOf(LAT).scrollIntoViewIfNeeded(); await t.sleep(400);
  await t.act('finalize').click(); await t.act('finDrop').click(); await check('drop', ['스쿼트']);

  step('다시 정리가 끝나는 사이에 고치는 칸');
  t.script.organize = [{ json: D.organize({ exercises: [D.SQUAT] }), delay: 1500 }]; t.script.plan = [{ status: 500, body: { error: 'mock' } }];
  await reopen('no'); await page.evaluate(() => { const s = window.NG.M.session('s_no'); s.entries = []; window.NG.A.reorganize(); });
  await t.waitAi('s_no', 'ok', 20000); await t.wait(() => document.querySelector('#entries .ex.need'), null, 5000, '제안'); await t.waitPlan('s_no'); await t.sleep(200);
  const at0 = await page.evaluate(() => window.NG.M.session('s_no').aiAt);
  await page.locator('.need-ed > summary').first().click(); await t.sleep(200); await page.evaluate(() => window.NG.A.reorganize());
  await t.sleep(300); const box = page.locator('#entries [data-inp="setw"]').first(); await box.click();
  await t.wait((a) => window.NG.M.session('s_no').aiAt > a, at0, 20000, '두 번째 정리');
  await page.keyboard.press('Control+A'); await page.keyboard.type('35'); await page.locator('#ai-card').click({ position: { x: 5, y: 5 } }); await t.sleep(200);
  eq(await page.evaluate(() => window.NG.M.session('s_no').entries.map((e) => [e.name, e.need, e.sets[0].w])), [['스쿼트', true, 35]], '정리가 끝나는 사이에 넣은 숫자가 남는다');
});
