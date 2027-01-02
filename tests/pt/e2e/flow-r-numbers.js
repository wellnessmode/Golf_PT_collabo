#!/usr/bin/env node
/* R) 숫자를 고친 뒤에도 회원이 읽는 글이 서로 어긋나지 않는다: 확정한 일지·세트 삭제·1.7 일지 · 손으로 넣은 운동의 완료 표시 · 다른 무게가 적힌 아래 세트 · 이름 수정의 범위 · 사진이 있는 운동 빼기 */
'use strict';
const D = require('./data');
require('./lib').flow('r-numbers', '숫자·세트·이름을 고친 뒤의 글과 기록', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 60 * D.DAY; let k = 0;
  const PH = 'ptm/e2eMediaTok00003/s_ph/e1.jpg', PV = 'ptm/e2eMediaTok00003/s_ph/e2.mp4', PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64'), RID = 'e2eTestRid0123456789abcdnu';
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o || {});
  const need = (id, name, sets, o) => Object.assign({ id, name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true, ai: { q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o || {});
  const okd = (id, name, sets, o) => { const e = need(id, name, sets, o); delete e.need; e.did = true; e.touched = true; e.sets.forEach((x) => { x.done = true; }); return e; };
  const mk = (id, o, mid) => { const s = D.session17(id, mid || 'm_a', now - (++k) * H, Object.assign({ status: 'draft', no: null, ai2: ai2() }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const SUM = '오늘은 스쿼트를 20kg로 12회씩 세 세트 진행했습니다.', three = [[20, 12], [20, 12], [20, 12]], sums = () => ({ sum: [{ t: SUM, about: ['스쿼트'] }, { t: '무릎 방향이 좋아졌습니다.', about: [] }], coach: [{ t: '스쿼트 이십 킬로에서 무릎이 모였으니 밀어 주세요.', about: '스쿼트' }] });
  const shot = (key, ty) => ({ k: key, t: ty, at, up: 1 });
  const S = [
    mk('dn', { status: 'done', entries: [okd('e_dn', '스쿼트', three, { fb: { w: '20kg를 끝까지 버텼습니다.', f: '', c: [] } })], ai2: ai2(sums()), summary: SUM + ' 무릎 방향이 좋아졌습니다.', coaching: '스쿼트 이십 킬로에서 무릎이 모였으니 밀어 주세요.', next: { focus: '하체', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번 전 세트 완료 → +5kg' }], by: 'rule' } }, 'm_l'),
    mk('dl', { entries: [need('e_dl', '스쿼트', three)], ai2: ai2(sums()) }),
    mk('tk', { entries: [okd('e_tk', '스쿼트', three)], ai2: ai2(sums()), edited: { summary: true }, summary: SUM }),
    mk('o17', { status: 'done', ai2: undefined, entries: [D.entry17('스쿼트', '하체', three, { src: 'ai', touched: undefined, aiNew: true })], summary: SUM + ' 깊이가 좋았습니다.', coaching: '무릎을 밖으로' }),
    mk('d17', { status: 'done', ai2: undefined, entries: [D.entry17('스쿼트', '하체', three, { id: 'e_d17', src: 'ai', touched: undefined, aiNew: true, note: '20kg로 12회 수월함' })], summary: SUM, coaching: '스쿼트 20kg에서 허리를 세웠습니다.\n숨을 참지 마세요.' }),
    mk('add', { entries: [okd('e_sq', '스쿼트', [[20, 12]])] }),
    mk('pt', { entries: [D.entry17('스쿼트', '하체', three, { id: 'e_pt' })] }),
    mk('pyr', { entries: [need('e_py', '스쿼트', [[20, 12], [30, 10], [40, 8]]), need('e_eq', '런지', [[20, 12], [20, 12], [30, 10]])] }),
    mk('rn', { entries: [need('e_rn', '스쿼트', [[20, 12]])] }, 'm_r'),
    mk('p1', { status: 'done', entries: [D.entry17('스쿼트', '하체', [[40, 10]])], summary: '스쿼트 깊이가 좋았습니다.', ai2: undefined }, 'm_r'), mk('p2', { status: 'done', entries: [D.entry17('스쿼트', '하체', [[45, 10]])], ai2: undefined }, 'm_r'),
    mk('p3', { status: 'done', entries: [D.entry17('런지', '하체', [[10, 10]])], coaching: '스쿼트 때처럼 천천히 내려갑니다.', ai2: undefined }, 'm_r'), mk('p4', { status: 'done', entries: [D.entry17('런지', '하체', [[10, 10]])], ai2: undefined }, 'm_r'),
    mk('ph', { entries: [need('e_ph', '런지', [[null, 10]], { media: [shot(PH, 'p'), shot(PV, 'v')] }), okd('e_ok', '스쿼트', [[20, 12]], { media: [shot('ptm/e2eMediaTok00003/s_ph/e3.jpg', 'p')] })] }),
    mk('lv', { status: 'live', confirm: null, startAt: now - 5 * 60000, endAt: null, rec: false, ai2: undefined, entries: [D.entry17('스쿼트', '하체', [[20, 12], [30, 10], [20, 12], [20, 12]], { id: 'e_lv' })] }, 'm_v')
  ];
  S[S.length - 1].confirm = null; S[S.length - 1].entries[0].sets.forEach((x, i) => { x.done = i === 3; });
  S.find((s) => s.id === 'pt').entries[0].sets[2].done = false;
  await t.ctx.route('**/ptm/**', (r) => r.request().method() === 'DELETE' ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  const mem = (id, o) => D.member17(id, id === 'm_a' ? '김회원' : '이회원', Object.assign({ consent: D.consent(4, at) }, o));
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { recOn: false }), members: [mem('m_a'), mem('m_l', { rid: RID, ridSharedAt: at, ridUp: at, nextPlan: { focus: '하체', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번 전 세트 완료 → +5kg' }], by: 'rule', from: 'dn' } }), mem('m_r'), mem('m_v')],
    sessions: S, ledger: ['m_a', 'm_l', 'm_r', 'm_v'].map((m) => D.added(m, 40, at)).concat(S.filter((s) => s.confirm).map(D.usedBy)) });
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#entries .ex'); await t.sleep(300); };
  const unfold = async () => { const l = page.locator('#entries .need-ed:not([open]) > summary'); while (await l.count()) await l.first().click(); };
  const box = (e, i, r) => page.locator('#entries [data-inp="' + (r ? 'setr' : 'setw') + '"][data-e="' + e + '"][data-i="' + i + '"]');
  const put = async (e, i, v, r) => { await box(e, i, r).fill(String(v)); await box(e, i, r).evaluate((x) => x.blur()); await t.sleep(150); };
  const act = (a, e) => page.locator('#entries [data-act="' + a + '"][data-e="' + e + '"]').first().click();
  const inSheet = (a) => page.locator('#sheet-root [data-act="' + a + '"]').last();
  const fin = async (sid) => { await t.sleep(450); await t.act('finalize').click(); await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 5000, '확정'); };
  const pay = async (sid) => { const p = await t.payload(sid); return [p.sm, p.cp, p.ex.map((x) => [x[0], x[2]])]; };
  const sets = async (sid, i) => (await t.s(sid)).entries[i || 0].sets.map((x) => [x.w, x.r, x.done]);
  const toast = () => page.evaluate(() => (document.querySelector('#toast-root') || {}).textContent || '');
  const puts = () => t.requests('object').filter((r) => r.method === 'PUT' && r.path.indexOf('/ptr/' + RID) >= 0 && r.status === 200);

  step('확정한 일지의 숫자를 바로 고친다(T4)');
  await open('dn'); await box('e_dn', 0).fill('15');   // 칸을 떠나지 않고 멈춰 있어도(카드는 15·20·20kg) 올라가는 요약은 카드와 어긋나지 않는다
  await t.until(() => puts().length > 0, 9000, '회원 주소에 올라간다');
  let up = puts().pop().json.ss[0]; eq([up.sm, up.ex[0][2]], ['무릎 방향이 좋아졌습니다.', '15kg × 12회, 20kg × 12회, 20kg × 12회'], '치는 중에 올라간 요약도 "20kg로 세 세트"라고 하지 않는다');
  await box('e_dn', 0).evaluate((x) => x.blur()); await t.sleep(150);
  eq(await pay('dn'), ['무릎 방향이 좋아졌습니다.', [], [['스쿼트', '15kg × 12회 × 3세트']]], '같은 무게이던 세트가 함께 바뀌고, 옛 무게를 말하는 문장이 빠진다');
  eq([await t.field('summary'), await page.inputValue('#entries [data-inp="efb"][data-k="w"]')], ['무릎 방향이 좋아졌습니다.', ''], '화면의 글 칸과 피드백 칸도 같다');
  eq(await page.evaluate(() => [window.NG.M.session('dn').next.items[0].w, window.NG.M.member('m_l').nextPlan.items[0].w, window.NG.M.member('m_l').nextPlan.from]), [17, 17, 'dn'], '규칙으로 만든 다음 계획도 고친 무게에서 다시 셈한다');
  await put('e_dn', 0, 20); eq((await pay('dn'))[0], SUM + ' 무릎 방향이 좋아졌습니다.', '되돌리면 문장도 돌아온다');

  step('세트를 지우고, 더하고, 완료를 끈다(T5)');
  await open('dl'); await unfold(); await act('delSet', 'e_dl'); await t.sleep(150); eq(await t.field('summary'), '무릎 방향이 좋아졌습니다.', '세 세트라는 문장이 바로 빠진다');
  await act('aiOk', 'e_dl'); await fin('dl'); eq(await pay('dl'), ['무릎 방향이 좋아졌습니다.', ['스쿼트 이십 킬로에서 무릎이 모였으니 밀어 주세요.'], [['스쿼트', '20kg × 12회 × 2세트']]], '회원이 보는 세트 수와 요약이 맞는다');
  await unfold(); await act('addSet', 'e_dl'); await t.sleep(200); eq([(await sets('dl')).map((x) => x[2]), (await pay('dl'))[0]], [[true, true, true], SUM + ' 무릎 방향이 좋아졌습니다.'], '모두 완료한 운동에 더한 세트는 완료이고, 세 세트가 되면 문장이 돌아온다');
  await open('tk'); await unfold(); await act('setDone', 'e_tk'); await t.sleep(150);
  eq((await t.s('tk')).summary, SUM, '직접 고친 요약은 바꾸지 않고'); ok(/직접 쓴 요약에 스쿼트의 무게·횟수·세트가 운동 칸과 다르게/.test(await toast()), '어느 칸인지 알린다', await toast());
  await put('e_tk', 1, 22); eq((await sets('tk')).map((x) => x[2]), [false, true, true], '끈 세트는 다른 칸을 고쳐도 켜지지 않는다');

  step('1.7 이 정리한 일지의 숫자를 고친다(T6)');
  await open('d17'); const raw = JSON.stringify((await t.s('d17')).coaching); await put('e_d17', 0, 15);
  let s = await t.s('d17'); eq([s.summary, s.coaching, s.entries[0].note], ['오늘은 스쿼트 운동을 진행했습니다.', '숨을 참지 마세요.', ''], '확정한 채로 고쳐도 요약·코칭·AI 메모에서 옛 숫자가 빠진다');
  await put('e_d17', 0, 20); s = await t.s('d17'); eq([s.summary, JSON.stringify(s.coaching), s.entries[0].note], [SUM, raw, '20kg로 12회 수월함'], '되돌리면 돌아온다');
  await open('o17'); await t.act('reopen').click(); await t.sleep(500); await inSheet('confirmOk').click(); await t.sleep(400); await unfold();
  eq((await t.s('o17')).summary, SUM + ' 깊이가 좋았습니다.', '열기만 해서는 바뀌지 않는다');
  await put('e_스쿼트', 0, 15); await act('aiOk', 'e_스쿼트'); await fin('o17'); eq(await pay('o17'), ['깊이가 좋았습니다.', ['무릎을 밖으로'], [['스쿼트', '15kg × 12회 × 3세트']]], '다시 확정한 내용이 서로 맞는다');

  step('검토 화면에서 손으로 넣은 운동(T7)');
  await open('add'); await t.act('addEx').click(); await t.sleep(300); await page.fill('#sheet-root input[type=search]', '런지'); await t.sleep(200); await inSheet('exPick').waitFor(); await page.locator('#sheet-root [data-act="exPick"]').first().click(); await t.sleep(300);
  eq((await sets('add', 1)).map((x) => x[2]), [false, false, false], '넣기만 해서는 완료가 아니다'); ok(/완료 표시가 없는 운동 1개/.test(await t.text('#undone')), '완료 표시가 없다고 알린다');
  const lu = (await t.s('add')).entries[1].id, dr = (await sets('add', 1))[0][1]; await put(lu, 0, 10);
  eq(await sets('add', 1), [[10, dr, true], [10, dr, true], [10, dr, true]], '무게를 적으면 숫자가 있는 세트가 모두 완료된다');
  eq(await page.locator('#entries .ex[data-e="' + lu + '"] .chk.on').count(), 3, '화면의 완료 단추도 켜진다');
  await put(lu, 0, dr + 3, 1); eq((await sets('add', 1)).map((x) => x[1]), [dr + 3, dr + 3, dr + 3], '횟수도 같은 값이던 세트가 따라 바뀐다');
  await fin('add'); eq((await pay('add'))[2][1], ['런지', '10kg × ' + (dr + 3) + '회 × 3세트'], '회원에게 세 세트로 나간다');
  await open('pt'); await put('e_pt', 0, 25); eq(await sets('pt'), [[25, 12, true], [25, 12, true], [25, 12, false]], '수업 중에 완료하지 않은 세트는 무게를 고쳐도 완료가 되지 않는다');
  ok(/일부만 완료: 스쿼트 2\/3세트/.test(await t.text('#undone')), '일부만 완료라고 알린다', await t.text('#undone'));
  await page.locator('#undone [data-act="allDone"][data-v="part"]').click(); await t.sleep(200); eq([(await sets('pt')).map((x) => x[2]), await t.text('#undone')], [[true, true, true], ''], '단추로 한 번에 완료할 수 있다');

  step('첫 세트를 고쳐도 다른 무게가 적힌 세트는 그대로(T8)');
  await open('pyr'); await unfold(); await put('e_py', 0, 25); await put('e_eq', 0, 15);
  eq([(await sets('pyr', 0)).map((x) => x[0]), (await sets('pyr', 1)).map((x) => x[0])], [[25, 30, 40], [15, 15, 30]], '같은 값이던 세트만 따라 바뀐다');
  eq([await box('e_py', 1).inputValue(), await box('e_eq', 1).inputValue()], ['30', '15'], '화면도 같다');
  await t.go('#/lesson/lv'); await page.waitForSelector('#entries .ex'); await put('e_lv', 0, 25);
  eq(await sets('lv'), [[25, 12, true], [30, 10, false], [25, 12, false], [20, 12, true]], '수업 중에는 적은 세트만 완료되고, 이미 완료한 세트는 그대로다');

  step('이름 수정은 이 수업만부터(T9)');
  await open('rn'); await unfold(); await act('renameEx', 'e_rn'); await t.sleep(400);
  eq([await page.locator('#rn-scope .on').textContent(), await page.locator('#rn-scope [data-v="all"]').textContent()], ['이 수업만', '지난 기록까지(수업 3개)'], '이 수업만이 골라져 있고, 지난 기록까지는 몇 개가 바뀌는지 적혀 있다');
  await t.shot('rename'); await page.fill('#rn-name', '런지'); await t.act('renameSave').click(); await t.sleep(300);
  const nm = () => page.evaluate(() => ['rn', 'p1', 'p2', 'p3'].map((i) => window.NG.M.session(i).entries[0].name)); eq(await nm(), ['런지', '스쿼트', '스쿼트', '런지'], '지난 기록은 그대로다');
  const upAt = await page.evaluate(() => ['p1', 'p2', 'p3', 'p4'].map((i) => window.NG.M.session(i).updatedAt));
  await page.evaluate(() => { const s = window.NG.M.session('rn'); s.entries[0].name = '스쿼트'; }); await open('p4'); await open('rn'); await unfold(); await act('renameEx', 'e_rn'); await t.sleep(400);
  await page.locator('#rn-scope [data-v="all"]').click(); await page.fill('#rn-name', '박스 스쿼트'); await t.act('renameSave').click(); await t.sleep(300);
  eq([await nm(), await page.evaluate((u) => ['p1', 'p2', 'p3', 'p4'].filter((i, n) => window.NG.M.session(i).updatedAt !== u[n]).length, upAt)], [['박스 스쿼트', '박스 스쿼트', '박스 스쿼트', '런지'], 3], '지난 기록까지를 고르면 적힌 수만큼 바뀐다');
  await t.go('#/ex/m_r/' + encodeURIComponent('박스 스쿼트')); await t.act('renameEx').click(); await t.sleep(400); eq([await page.locator('#rn-scope').count(), /모든 수업의 기록과 글/.test(await t.text('#sheet-root'))], [0, true], '회원 화면에서는 전과 같다'); await t.closeSheet();

  step('사진·영상이 있는 운동의 아님·삭제는 먼저 묻는다');
  await open('ph'); await unfold(); await act('aiNo', 'e_ph'); await t.sheet(/사진 1장과 영상 1개도 함께 지웁니다/); eq((await t.s('ph')).entries.length, 2, '묻는 동안에는 그대로');
  await t.closeSheet(); await t.sleep(300); eq([(await t.s('ph')).entries.length, await page.evaluate(() => window.NG.Live.trashLeft())], [2, 0], '취소하면 아무것도 지우지 않는다');
  await act('aiNo', 'e_ph'); await t.sleep(500); await inSheet('confirmOk').click(); await t.sleep(300); eq((await t.s('ph')).entries.map((e) => e.name), ['스쿼트'], '확인하면 뺀다');
  await act('delEntry', 'e_ok'); await t.sheet(/사진·영상도 지웁니다\(사진 1장\)/); await t.closeSheet(); await t.sleep(300);
});
