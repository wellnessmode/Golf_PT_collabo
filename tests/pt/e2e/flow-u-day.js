#!/usr/bin/env node
/* U) 하루 종일 쓸 때: 다른 회원의 일지를 고치는 사이에 수업이 저절로 끝나도 글이 섞이지 않는다 · 서명하는 동안 종료 안내가 기다린다 ·
      운동 이름 하나에 카드 하나(손으로 넣은 줄·고친 제안) · 확정 전에는 보내지 않는다 · 앞선 정리에 있던 운동은 말없이 없어지지 않는다 · 통째로 바뀐 계획은 보여 준다 */
'use strict';
const D = require('./data');
require('./lib').flow('u-day', '글이 섞이지 않고, 운동이 겹치거나 말없이 없어지지 않는다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const rule = (name, w) => ({ focus: '원래 초점', by: 'rule', items: [{ name, part: '하체', unit: 'rep', sets: 3, reps: 12, w, note: '' }] });
  const conf = (id, o, bare) => { const s = D.session17(id, 'm_b', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, o)); if (!bare) s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const sq = (o) => D.entry17('스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o);
  const hand = (name, sets, o) => { const e = D.entry17(name, '하체', sets || [[15, 10], [15, 10], [15, 10]], o); e.sets.forEach((x) => { x.done = false; }); return e; };
  const need = (name, sets, o) => Object.assign({ id: 'n_' + name, name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true, ai: { q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o || {});
  const ai17 = (n, sets) => D.entry17(n, '하체', sets, { src: 'ai', touched: false, aiNew: true });
  const txt = (...l) => ({ seq: l.length, sttOk: l.length, aiTx: l.length, tx: l.map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })) });
  const aiPlan = { focus: '하체', by: 'ai', items: [{ name: '레그 컬', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 15, note: 'AI 메모' }] };
  const S = [
    Object.assign(D.session17('live', 'm_a', now - 50 * 60000 + 9000, { no: null, status: 'live', endAt: null, aiState: '', rec: true, entries: [sq()], next: null }), txt(D.SEG1, D.SEG2)),
    conf('b', { entries: [sq({ id: 'e_b', note: '원래 메모' })], summary: '원래 요약', next: rule('스쿼트', 25) }, true),
    conf('c', { entries: [sq({ id: 'e_c' })], summary: '다른 요약', next: rule('런지', 65) }),
    conf('h', Object.assign(txt(D.SEG1, D.SEG2), { entries: [hand('스쿼트', null, { src: 'manual', touched: false, note: '손 메모', media: [{ k: 'ptm/x/h/1.jpg', t: 'p', at: 1, up: 1 }] })] })),
    conf('x7', Object.assign(txt(D.SEG1, D.SEG2), { entries: [hand('스쿼트', null, { src: 'plan', touched: true })] })),
    conf('old', { entries: [hand('스쿼트', null, { media: [{ k: 'ptm/x/o/1.jpg', t: 'p', at: 1, up: 1 }] }), sq({ id: 'e_ok', src: 'ai', did: true, ai: { q: '스쿼트 갈게요', seg: 1, conf: 'high', said: '스쿼트' } })], next: rule('스쿼트', 25) }),
    conf('like', { entries: [hand('스쿼트'), D.entry17('바벨 스쿼트', '하체', [[20, 12], [20, 12], [20, 12]])] }), conf('mix', { entries: [hand('스쿼트'), hand('레그 프레스', [[60, 15]]), D.entry17('바벨 스쿼트', '하체', [[20, 12], [20, 12], [20, 12]])] }),
    conf('pv', { entries: [sq({ say: { unit: 'rep', sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }], q: '스쿼트는 25킬로였습니다', was: 'rep|20x12 20x12 20x12' } })] }),
    conf('d17', Object.assign(txt(D.SEG1, D.SEG2), { status: 'done', sharedAt: now - H, ai2: undefined, entries: [ai17('스쿼트', [[20, 12], [20, 12], [20, 12]]), ai17('런지', [[null, 10], [null, 10]]), Object.assign(ai17('레그 컬', [[15, 12], [15, 12]]), { note: '천천히 내립니다' })], summary: '스쿼트와 런지, 레그 컬을 했습니다.' })),
    conf('p1', { entries: [sq(), need('레그 컬', [[15, 12]])], next: aiPlan }), conf('p2', { entries: [sq(), need('레그 컬', [[15, 12]])], next: { focus: '', by: 'ai', items: aiPlan.items.concat([{ name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '' }]) } }),
    conf('p3', { entries: [sq(), need('레그 컬', [[15, 12]], { media: [{ k: 'ptm/x/p3/1.jpg', t: 'p', at: 1, up: 1 }] })], next: rule('레그 컬', 15) }),
    conf('shot', { entries: [sq(), Object.assign(hand('케이블 킥백', [[null, null]]), { id: 'e_shot', media: [{ k: 'ptm/x/s/1.jpg', t: 'p', at: 1, up: 1 }] })] })
  ];
  S.forEach((s) => { if (s.ai2 === undefined) delete s.ai2; });
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { recOn: false }), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 20, at), D.added('m_b', 30, at)].concat(S.filter((s) => s.confirm).map(D.usedBy)) });
  await page.evaluate(() => { window.NG.ui.recTried.live = true; Object.defineProperty(navigator, 'share', { configurable: true, value: (o) => { window.__shared = o; return Promise.resolve(); } }); });
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim()), toast = () => t.text('#toast-root');
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); }, main = () => page.evaluate(() => (document.querySelector('#sheet-root .btn-col .btn.primary') || document.querySelector('#sheet-root .btn.primary') || { textContent: '' }).textContent.trim());
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const sets = (e) => page.evaluate((x) => window.NG.L.setsSummary(x, false), e), ex = async (sid) => (await t.payload(sid)).ex.map((x) => [x[0], x[2]]);
  const cards = async (sid) => { const out = []; for (const e of (await t.s(sid)).entries) out.push([e.name, !!e.need, await sets(e)]); return out; };
  const F = { summary: '#app [data-inp="sfield"][data-f="summary"]', cond: '#app [data-inp="sfield"][data-f="cond"]', focus: '#app [data-inp="pfocus"]', w: '#app [data-inp="pitem"][data-k="w"]', note: '#entries [data-inp="enote"]', set: '#entries [data-inp="setw"]' };
  const organize = async (sid, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(400); };

  step('A6: 서명하는 동안에는 종료 안내가 기다린다');
  await open('b'); await t.act('confirmSign').click(); await page.waitForSelector('#sign2');
  await t.wait(() => { const N = window.NG; return Date.now() > N.M.plannedEnd(N.M.live()) + 2500; }, null, 20000, '예정 종료 시각이 지남');
  eq(await t.sheetTitle(), '회원 서명', '예정 시각이 지나도 서명 창이 그대로 있다');
  { const b = await page.locator('#sign2').boundingBox(); await page.mouse.move(b.x + 30, b.y + 40); await page.mouse.down(); for (let i = 1; i < 7; i++) await page.mouse.move(b.x + 30 + i * 25, b.y + 40 + (i % 2) * 30); await page.mouse.up(); }
  await tap('signSave'); eq((await t.s('b')).confirm.m, 'sign', '서명이 저장된다');
  await t.sheet(/수업 시간이 끝났습니다/, 4000); const n0 = +(await t.text('#auto-count'));
  eq([await t.sheetTitle(), n0 >= 8 && n0 <= 10], ['김회원 회원 수업 시간이 끝났습니다', true], '서명한 뒤에 누구의 수업인지 적은 안내가 뜨고 10초를 그대로 센다'); await t.shot('autoend');

  step('A1: 다른 회원의 일지에 적던 글은 수업이 저절로 끝나도 그 일지에만 남는다');
  await page.evaluate(() => { const N = window.NG, s = N.M.live(); s.planMin = 50 + (Date.now() - N.M.plannedEnd(s)) / 60000 + 0.05; N._t.tick(); });   // 안내를 거두고 3초 뒤에 다시 끝난다
  t.script.organize = [{ json: D.organize({ exercises: [D.LUNGE], summary: [{ text: '오늘은 하체 위주로 안정적으로 진행했습니다.', about: [] }] }) }]; t.script.plan = [{ json: D.PLAN }];
  await page.locator(F.cond).click(); await page.keyboard.type('어깨 통증');
  await t.sheet(/수업 시간이 끝났습니다/, 9000); await page.keyboard.type('이 있다고 하셨습니다');
  const plannedEnd = await page.evaluate(() => window.NG.M.plannedEnd(window.NG.M.live()));
  await t.wait(() => /review\/live/.test(location.hash), null, 20000, '자동 종료'); await t.waitAi('live', 'ok'); await t.waitPlan('live'); await t.sleep(300);
  { const a = await t.s('live'), b = await t.s('b'); eq([a.edited, a.cond, a.next.by, a.endAt === plannedEnd], [{}, '', 'ai', true], '끝난 수업에는 아무것도 들어가지 않고 AI 계획도 만들어지며, 종료 시각은 예정 시각이다'); eq([b.cond, b.edited], ['어깨 통증이 있다고 하셨습니다', { cond: true }], '적던 일지에는 끝까지 남는다'); }
  for (const f of ['summary', 'focus', 'w', 'note', 'set']) {
    const was = JSON.stringify(await t.s('c')); await open('b'); if (f === 'set') await page.evaluate(() => { window.NG.M.session('b').entries[0].id = window.NG.M.session('c').entries[0].id; window.NG.render(true); });   // 운동 번호까지 같아도
    const el = page.locator(F[f]).first(); await el.click(); await el.press('End'); await page.keyboard.type('9');
    await page.evaluate(() => { location.hash = '#/review/c'; }); await t.wait(() => !!document.querySelector('#app [data-s="c"]'), null, 5000, '화면이 바뀜'); await t.sleep(150);
    const b = await t.s('b'), got = { summary: b.summary, focus: b.next.focus, w: String(b.next.items[0].w), note: b.entries[0].note, set: String(b.entries[0].sets[0].w) }[f], a = await t.s('c');
    ok(/9$/.test(got) && JSON.stringify(Object.assign(a, { updatedAt: 0 })) === JSON.stringify(Object.assign(JSON.parse(was), { updatedAt: 0 })), f + ' 칸: 앞 일지에 남고 다음 일지는 그대로다', got);
  }
  eq(await page.evaluate(() => { const x = document.createElement('textarea'), s = window.NG.M.session('c'), was = s.summary; x.setAttribute('data-inp', 'sfield'); x.setAttribute('data-f', 'summary'); x.setAttribute('data-s', 'b'); x.value = '섞인 글'; document.querySelector('#app').appendChild(x); x.dispatchEvent(new Event('change', { bubbles: true })); x.remove(); return s.summary === was; }), true, '다른 수업의 칸에서 뒤늦게 온 입력은 받지 않는다');

  step('A2: 손으로 넣고 완료하지 않은 운동을 AI가 찾으면 카드 하나로 합친다');
  await open('h'); const h0 = (await t.s('h')).entries[0]; await organize('h', { exercises: [D.SQUAT, D.LUNGE] });
  eq(await cards('h'), [['스쿼트', true, '20kg × 12회 × 3세트'], ['런지', true, '10회 × 2세트']], '그 카드가 말한 숫자의 제안이 된다');
  { const e = (await t.s('h')).entries[0]; eq([e.id, e.note, (e.media || []).length, e.was.src], [h0.id, '손 메모', 1, 'manual'], '번호·메모·사진은 그대로다'); }
  await organize('h', { exercises: [D.LUNGE] });
  { const s = await t.s('h'); const e = s.entries.find((x) => x.name === '스쿼트'); eq(JSON.stringify([e.sets, e.src, !!e.need, !!e.touched, e.note, e.media, 'was' in e, 'ai' in e, 'fb' in e]), JSON.stringify([h0.sets, 'manual', false, false, '손 메모', h0.media, false, false, false]), '다음 정리에 없으면 처음 모습 그대로 되돌린다');
    eq(s.ai2.suspects.map((x) => [x.name, x.lost, x.seg]), [['스쿼트', 1, 1]], '답하지 않은 제안은 확인이 필요한 항목에 남는다'); }
  await organize('h', { exercises: [D.SQUAT, D.LUNGE] }); eq((await t.s('h')).ai2.suspects, [], '다시 찾으면 확인이 필요한 항목에서 빠진다');
  await t.act('aiOkAll').click(); await t.sleep(300); eq(await t.text('#undone'), '', '완료 표시가 없는 운동이 남지 않는다');
  await t.act('finalize').click(); await t.sleep(400); eq([(await t.s('h')).status, await ex('h')], ['done', [['스쿼트', '20kg × 12회 × 3세트'], ['런지', '10회 × 2세트']]], '묻지 않고 확정되고 회원은 한 번씩만 받는다');

  step('A3: 고친 제안은 다시 정리해도 겹치지 않는다');
  await open('x7'); await organize('x7', { exercises: [D.SQUAT, D.LUNGE] });
  await page.locator('#entries .ex.need summary').first().click(); await page.locator(F.set).first().fill('25'); await page.locator(F.set).first().press('Tab'); await t.sleep(200);
  await organize('x7', { exercises: [D.SQUAT, D.LUNGE] }); eq(await cards('x7'), [['스쿼트', true, '25kg × 12회 × 3세트'], ['런지', true, '10회 × 2세트']], '고친 카드 하나만 남는다');
  { const r = await page.evaluate((e) => { const N = window.NG, mk = (n, o) => Object.assign({ id: 'q' + n, name: '스쿼트', unit: 'rep', part: '하체', note: '', src: 'ai', sets: [{ w: n, r: 10, done: false }] }, o), s = { id: 'zz', status: 'draft', entries: [mk(15, { src: 'plan', touched: true }), mk(25, { need: true, touched: true, ai: { q: 'x', seg: 1 } })], tx: [] };
    N._t.applyAi(s, { exercises: [{ name: '스쿼트', unit: 'rep', sets: [{ w: 20, r: 12 }], ai: { q: '스쿼트', seg: 1 }, fb: { w: '좋음', f: '', c: [] } }] }); const a = s.entries.map((x) => [x.sets[0].w, !!x.need]);
    const p = { id: 'zy', status: 'draft', entries: [mk(15, { src: 'plan', touched: true, fbEd: 1, fb: { w: '직접 쓴 말', f: '', c: [] } })], tx: [] }; N._t.applyAi(p, { exercises: [{ name: '스쿼트', sets: [], fb: { w: '좋음', f: '', c: [] } }] }); const q = p.entries.map((x) => [x.sets, !!x.need, x.fb.w, !!x.touched]); N._t.applyAi(p, {}); const o = p.entries[0]; return [a, q, [o.src, o.touched, o.fb.w, o.sets, !!o.need]]; });
    eq(r, [[[15, false], [25, true]], [[[{ w: 15, r: 10, done: false }], true, '직접 쓴 말', false]], ['plan', true, '직접 쓴 말', [{ w: 15, r: 10, done: false }], false]], '앞 판이 남긴 두 카드에는 셋째 카드를 만들지 않고, 숫자를 듣지 못했으면 적힌 숫자를 쓰며, 되돌리면 그대로다'); }

  step('A2: 이미 든 운동과 이름이 같은 줄은 완료로 바꾸지 않는다');
  await open('old'); eq([await t.act('allDone').count(), await page.evaluate(() => { window.NG.A.allDone(); return window.NG.M.session('old').entries[0].sets.some((x) => x.done); })], [0, false], '모두 완료 단추가 그 줄을 세지도 바꾸지도 않는다');
  await t.act('finalize').click(); await t.sheet(/완료 표시가 없는 운동 1개/); ok(/이미 들어 있는 운동: 스쿼트 20kg × 12회 × 3세트/.test(await sheet()) && await main() === '빼고 확정' && !/적힌 대로 한 것으로/.test(await sheet()), '같은 운동이 들어 있다고 알리고 빼는 쪽을 앞세운다', await sheet()); await t.shot('hand-same');
  await tap('finHandDrop'); eq([(await t.s('old')).status, await ex('old')], ['done', [['스쿼트', '20kg × 12회 × 3세트']]], '한 번만 나간다'); eq((await t.s('old')).entries.map((e) => (e.media || []).length), [1], '뺀 줄에 찍어 둔 사진은 들어 있는 운동으로 옮긴다');
  await open('like'); await t.act('finalize').click(); await t.sheet(/이미 들어 있는 운동: 바벨 스쿼트 20kg × 12회 × 3세트/); eq(await main(), '빼고 확정', '비슷한 이름도 알린다'); await tap('finHandOk'); eq((await ex('like')).length, 2, '정말 따로 한 운동이면 넣을 수 있다');
  await open('mix'); await t.act('finalize').click(); await t.sheet(/완료 표시가 없는 운동 2개/); eq(await main(), '돌아가서 확인', '다른 운동과 섞여 있으면 돌아가서 고르게 한다'); await t.closeSheet();

  step('A4: 확정하지 않은 일지는 보내지 않는다');
  await open('pv'); await t.act('preview').click(); await page.waitForSelector('iframe.rp-frame'); eq([await main(), await page.locator('#sheet-root [data-act="share"]').count()], ['일지 확정', 0], '미리보기에는 보내기 대신 일지 확정'); await t.shot('preview-draft');
  await page.evaluate(() => window.NG.A.share()); ok(/일지를 확정한 뒤 보낼 수 있습니다\./.test(await toast()) && !(await page.evaluate(() => window.__shared)), '초안은 어느 길로도 보내지 않는다');
  await tap('prevFinal'); await t.sheet(/말로 정리한 숫자와 기록이 다른 운동 1개/); await tap('finSayUse'); eq([(await t.s('pv')).status, await sheet(), await ex('pv')], ['done', '', [['스쿼트', '25kg × 12회 × 3세트']]], '확정할 때 묻는 것을 모두 묻고 확정된다');
  await t.act('preview').click(); await page.waitForSelector('iframe.rp-frame'); eq(await main(), '회원에게 보내기', '확정한 뒤에는 미리보기에서 보낼 수 있다'); await t.closeSheet();

  step('A5: 1.7 일지를 말로 고쳐도 다른 운동이 말없이 없어지지 않는다');
  await open('d17'); t.script.organize = [{ json: D.organize({ exercises: [D.ex({ name: '스쿼트', said_as: '스쿼트', quote: '스쿼트는 25킬로로 12개씩 세 세트 했습니다', seg: 0, sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }] }), D.LUNGE] }) }]; t.script.plan = [{ json: D.PLAN }];
  await page.locator('[data-act="recap"]').first().click(); await t.recap('스쿼트는 25킬로로 12개씩 세 세트 했습니다.'); await t.sleep(300); await tap('confirmOk');
  await t.wait(() => { const s = window.NG.M.session('d17'); return s.aiState === 'ok' && s.ai2; }, null, 20000, 'AI 정리'); await t.waitPlan('d17'); await t.sleep(400);
  ok(/레그 컬지난 일지에 있던 운동인데 이번 정리에서는 찾지 못했습니다15kg × 12회 × 2세트/.test((await t.text('#ai-card .uncertain')).replace(/ (?=지난|15kg)/g, '')), '확인이 필요한 항목에 숫자와 함께 있다', await t.text('#ai-card .uncertain'));
  eq(await page.evaluate(() => { const c = document.querySelector('#ai-card').getBoundingClientRect(); return [...document.querySelectorAll('#ai-card .sus .tag')].every((x) => x.getBoundingClientRect().right <= c.right); }), true, '까닭이 카드 밖으로 넘치지 않는다'); await t.shot('lost-card');
  await organize('d17', { exercises: [D.SQUAT, D.LUNGE] }); eq((await t.s('d17')).ai2.suspects.map((x) => [x.name, x.lost]), [['레그 컬', 1]], '답하지 않았으면 다음 정리에도 남는다');
  await t.act('aiOkAll').click(); await t.sleep(300); await t.act('finalize').click(); await t.sheet(/지난 일지에만 있는 운동 1개/); eq(await main(), '빼고 확정', '빼는 쪽이 앞선 단추다'); ok(/레그 컬 · 15kg × 12회 × 2세트/.test(await sheet()) && !/받아쓴 글에 없는/.test(await sheet()), '확정할 때 묻는다', await sheet()); await t.shot('lost-gate');
  await tap('finSusAdd'); eq([(await t.s('d17')).status, await ex('d17')], ['done', [['스쿼트', '20kg × 12회 × 3세트'], ['런지', '10회 × 2세트'], ['레그 컬', '15kg × 12회 × 2세트']]], '추가하면 숫자째로 다시 들어간다'); eq((await t.s('d17')).entries.find((e) => e.name === '레그 컬').note, '천천히 내립니다', '회원이 보던 메모도 돌아온다');
  { const r = await page.evaluate(() => { const T = window.NG._t, ev = (n) => ({ q: n + ' 갈게요', seg: 2, conf: 'high', said: n }), p = (n, w) => ({ name: n, unit: 'rep', sets: [{ w, r: 10 }], ai: ev(n), fb: { w: n + ' 좋음', f: '', c: [] } }), nm = (s) => s.ai2.suspects.map((x) => x.name + (x.lost || '')), out = [];
      const s = { id: 'zx', status: 'draft', entries: [], tx: [], aiNo: {} }; T.applyAi(s, { exercises: [p('스쿼트', 20), p('런지', 5), p('레그 컬', 15), p('딥스', 0)] }); s.entries = s.entries.filter((e) => e.name !== '딥스'); s.aiNo['딥스'] = 1;
      T.applyAi(s, { exercises: [p('바벨 스쿼트', 20)] }); out.push(nm(s)); const x = s.ai2.suspects[0]; out.push([x.q, x.seg, x.unit, x.sets, x.fb.w, x.why]);
      s.ai2.suspects.splice(0, 1); s.aiNo['런지'] = 1; T.applyAi(s, { exercises: [p('바벨 스쿼트', 20)] }); out.push(nm(s)); T.applyAi(s, { suspects: [{ name: '바벨 스쿼트', why: '확실하지 않음', sets: [], q: '' }] }); out.push(nm(s));
      s.ai2.suspects.forEach((y) => { if (y.lost) y.lost = 2; }); T.applyAi(s, {}); out.push(nm(s)); const c = { id: 'zw', status: 'draft', entries: [], tx: [] }; T.applyAi(c, { exercises: [p('런지', 5)] }); c.entries[0].media = [{ k: 'a' }]; T.applyAi(c, {}); out.push([c.entries.map((e) => [e.name, e.need, e.media.length]), nm(c)]); return out; });
    eq(r, [['런지1', '레그 컬1'], ['런지 갈게요', 2, 'rep', [{ w: 5, r: 10 }], '런지 좋음', '앞선 정리에는 있었는데 이번 정리에서는 나오지 않은 운동입니다'], ['레그 컬1'], ['바벨 스쿼트', '레그 컬1'], [], [[['런지', true, 1]], []]], '사진을 찍어 둔 제안은 카드로 남고, 이름이 이어지는 운동·아님·답한 것은 다시 나오지 않는다'); }

  step('A7: 확정 창에서 뺀 운동 때문에 AI 계획이 통째로 바뀌면 한 번 보여 준다');
  await open('p1'); await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/); await tap('finDrop'); eq(await t.sheetTitle(), '다음 수업 계획이 바뀌었습니다', '바뀐 계획을 보여 준다'); const shown = await page.$$eval('#sheet-root .gate-list .row-main', (l) => l.map((x) => x.textContent)); await t.shot('plan-swap');
  await tap('finLateOk'); { const s = await t.s('p1'), sent = (await t.payload('p1')).np, want = await page.evaluate((p) => p.items.map((it) => '다음 수업 · ' + it.name + [window.NG.L.planItemText(it), it.note].filter(Boolean).join(' · ')), s.next); eq([s.status, shown, JSON.stringify(sent).includes('스쿼트'), JSON.stringify(sent).includes('레그 컬')], ['done', want, true, false], '보인 그대로 확정되고 회원에게 나간다'); }
  await open('p2'); await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/); await tap('finDrop'); eq([(await t.s('p2')).status, (await t.s('p2')).next.items.map((x) => x.name)], ['done', ['플랭크']], '한 줄만 빠졌으면 묻지 않는다');
  await open('p3'); await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/); ok(/빼면 이 운동의 사진·영상도 지웁니다/.test(await sheet()), '사진을 찍어 둔 제안을 빼면 사진도 지운다고 알린다', await sheet()); await tap('finDrop'); eq((await t.s('p3')).status, 'done', '처음부터 규칙 계획이었으면 묻지 않는다');

  step('사진만 찍어 둔 운동과, 찍는 사이에 바뀐 화면');
  await open('shot'); await t.act('finalize').click(); await t.sheet(/완료 표시가 없는 운동 1개/); ok(/케이블 킥백/.test(await sheet()) && /숫자 없이 사진·영상만 있습니다/.test(await sheet()) && /빼면 이 운동의 사진·영상도 지웁니다/.test(await sheet()), '숫자 없이 사진만 있는 손 입력 운동은 말없이 지우지 않고 묻는다', await sheet());
  await tap('finHandOk'); { const s = await t.s('shot'), e = s.entries.find((x) => x.id === 'e_shot'); eq([s.status, e && e.did, e && e.media.length, (await ex('shot')).map((x) => x[0])], ['done', true, 1, ['스쿼트', '케이블 킥백']], '한 것으로 하면 사진과 함께 나간다'); }
  await open('b');
  eq(await page.evaluate(async () => {
    const N = window.NG, s = N.M.session('b'), eid = s.entries[0].id, Md = N.Media, keep = [Md.startCam, Md.stopCam, Md.photo, Md.enqueue], n0 = (s.entries[0].media || []).length; let give, off = 0;
    Md.startCam = async () => { }; Md.stopCam = () => { off++; }; Md.enqueue = async () => { }; Md.photo = () => new Promise((r) => { give = r; });
    const el = { getAttribute: (k) => (k === 'data-e' ? eid : 'p') }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    N.A.camOpen(el); const p = N.A.camShoot(); location.hash = '#/review/c'; await wait(300); N.A.memo(); give(new Blob([new Uint8Array(3000)], { type: 'image/jpeg' })); await p; await wait(100);
    const out = [(s.entries[0].media || []).length - n0, [...document.querySelectorAll('#entries [data-s]')].every((x) => x.getAttribute('data-s') === 'c'), !!document.querySelector('#memo-text'), off > 0, N.ui.cam];
    N.A.sheetClose(); const o0 = off; N.A.camOpen({ getAttribute: (k) => (k === 'data-e' ? N.M.session('c').entries[0].id : 'p') }); N.A.memo(); out.push(off - o0, N.ui.cam); N.A.sheetClose();
    [Md.startCam, Md.stopCam, Md.photo, Md.enqueue] = keep; return out;
  }), [1, true, true, true, null, 1, null], '찍는 사이에 화면이 바뀌면 사진은 찍던 수업에 들어가고, 바뀐 화면의 카드와 창은 그대로이며, 카메라는 꺼진다');
});
