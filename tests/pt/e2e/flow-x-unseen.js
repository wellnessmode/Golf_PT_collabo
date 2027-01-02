#!/usr/bin/env node
/* X) 보이지 않은 것은 나가지 않고, 지운 것은 돌아오지 않는다: 계획 · 피드백 · 자세 포인트 · 메모 ·
      글을 치거나 미리보기를 보는 사이에 들어온 정리와 계획 · 묻는 창에서 고른 운동 */
'use strict';
const D = require('./data');
require('./lib').flow('x-unseen', '보이지 않은 것은 나가지 않는다 · 지운 것은 돌아오지 않는다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const txt = (...l) => ({ seq: l.length, sttOk: l.length, aiTx: l.length, tx: l.map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })) });
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, txt(D.SEG1, D.SEG2), o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o));
  const off = (e) => { e.sets.forEach((x) => { x.done = false; }); return e; };
  // 확인을 기다리는 제안 카드
  const need = (id, name, part, sets, o) => off(row(id, name, part, sets, Object.assign({ src: 'ai', aiNew: true, need: true, touched: false, ai: { q: '스쿼트 20킬로로 12개씩 세 세트 갈게요', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o)));
  const sq = (id, o) => row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o);
  const aiPlan = () => ({ focus: '상체 중심', by: 'ai', items: [{ name: '시티드 로우', part: '등', unit: 'rep', sets: 3, reps: 12, w: 25, note: '' }, { name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '' }] });
  const SAME = '일어날 때 무릎이 안쪽으로 모이지 않게 합니다.', LEAN = '상체를 세우고 천천히 내려갑니다.', CUE = '무릎은 발끝 방향으로', MEMO = '팔꿈치를 옆구리 쪽으로 붙이도록 지도';
  const sus = (name, o) => Object.assign({ name, part: '하체', why: '확실하지 않음', q: name + ' 갈게요', seg: 1, said: name, unit: 'rep', sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }], fb: null }, o);
  const LONG = (n) => ({ w: n + '에서 끝까지 힘을 일정하게 주고 천천히 내려온 점이 좋았습니다', f: n + '에서 발 위치를 조금 더 높게 놓고 허리가 뜨지 않게 합니다', c: [] });
  const rows = [
    conf('gone', { entries: [sq('gone')], next: aiPlan() }),
    conf('plan', { entries: [sq('plan')], next: { focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 25, note: '지난번 전 세트 완료 → +5kg' }] } }),
    conf('fb', { entries: [need('fb', '스쿼트', '하체', [[20, 12]], { fb: { w: '앉는 깊이가 깊어졌습니다.', f: SAME, c: [CUE, '숨을 참지 않기'] } }), need('fb', '런지', '하체', [[null, 10]], { ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '런지' }, fb: { w: '', f: LEAN, c: [] } })], ai2: ai2({ coach: [{ t: SAME, about: ['스쿼트'] }, { t: LEAN, about: ['런지'] }, { t: '다음에는 폼롤러로 먼저 풀고 시작합니다.', about: [] }] }), coaching: '다음에는 폼롤러로 먼저 풀고 시작합니다.' }),
    conf('type', { entries: [sq('type')] }),
    conf('box', { entries: [sq('box')] }),
    conf('prev', { entries: [sq('prev')], next: { focus: '', by: 'rule', items: [] } }),
    conf('back', { entries: [need('back', '스쿼트', '하체', [[20, 12], [20, 12]]), need('back', '런지', '하체', [[null, 10]], { ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '런지' } })] }),
    conf('say', { entries: [sq('say', { say: { unit: 'rep', sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }], q: '스쿼트는 25킬로였습니다', was: 'rep|20x12 20x12 20x12' } }), off(row('say', '런지', '하체', [[null, 10], [null, 10]]))],
      ai2: ai2({ hl: [{ t: '스쿼트를 25kg로 올렸습니다.', about: ['스쿼트'] }], coach: [{ t: '런지는 상체를 세우고 천천히 내려가 주세요.', about: ['런지'] }], uncertain: ['스쿼트 다음에 한 운동이 25kg 데드리프트인지 분명하지 않습니다.', '스쿼트 무게가 25kg인지 20kg인지 확인해 주세요.'] }), uncertain: ['스쿼트 다음에 한 운동이 25kg 데드리프트인지 분명하지 않습니다.', '스쿼트 무게가 25kg인지 20kg인지 확인해 주세요.'] }),
    conf('like', { entries: [need('like', '사이드 런지', '하체', [[10, 10]], { ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '사이드 런지' } }), need('like', '런지', '하체', [[null, 10], [null, 10]], { ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '런지' } })] }),
    conf('name', { entries: [sq('name')], ai2: ai2({ suspects: [sus('시티드 로우', { part: '등', q: '이번엔 앉아서 당기는 거 서른 킬로로 갑니다' }), sus('레그 컬', { q: '', seg: -1 })] }) }),
    conf('own', { entries: [sq('own')], ai2: ai2({ suspects: [sus('레그 컬', { q: '', seg: -1 })] }) }),
    conf('hand', { entries: [sq('hand')] }),
    conf('small', { entries: [sq('small')], ai2: ai2({ suspects: ['레그 프레스', '시티드 로우', '레그 컬'].map((n) => sus(n, { fb: LONG(n) })), sum: ['레그 프레스', '시티드 로우', '레그 컬'].map((n) => ({ t: n + '를 60kg로 15회씩 두 세트 했습니다.', about: [n] })) }) }),
    conf('old', { entries: [sq('old', { src: 'ai', touched: true }), row('old', '레그 프레스', '하체', [[60, 15]], { src: 'ai', touched: false, note: MEMO })], ai2: undefined, status: 'done' }),
    conf('focus', { entries: [sq('focus')], next: aiPlan() }),
    conf('want', { entries: [sq('want')], ai2: ai2({ suspects: [sus('레그 컬', { sets: [{ w: 47, r: 12 }], miss: [{ k: 'w', v: 47 }] })] }) })
  ];
  rows.forEach((s) => { if (s.ai2 === undefined) delete s.ai2; });
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at), D.added('m_o', 20, at)].concat(rows.map(D.usedBy)),
    members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_o', '이회원', { consent: D.consent(3, at) })] });
  await t.fastSegments();
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const main = () => page.evaluate(() => [...document.querySelectorAll('#sheet-root .btn-col .btn')].map((b) => (b.classList.contains('primary') ? '*' : '') + b.textContent.trim()));
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const toast = () => t.text('#toast-root'), st = async (sid) => (await t.s(sid)).status;
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => ['name', 'sets', 'reps', 'w'].map((k) => r.querySelector('[data-k="' + k + '"]').value).join('/')));
  const box = (sid, name, f) => page.locator('#entries [data-inp="' + f + '"][data-e="' + sid + '_' + name + '"]');
  // 새 정리가 끝난 순간(organize 끝과 같은 차례): 결과를 넣고 저장하고 화면을 맞춘다
  const land = (sid, r) => page.evaluate((a) => { const N = window.NG, s = N.M.session(a.sid); N._t.applyAi(s, Object.assign({ quality: 'good', exercises: [] }, a.r)); N._t.prunePlan(s); N._t.rulePlan(s); N.M.putSession(s); N._t.refreshReview(s); }, { sid, r });
  const prop = (name, q, seg, sets, o) => Object.assign({ name, part: '하체', unit: 'rep', sets, note: '', fb: { w: '', f: '', c: [] }, ai: { q, seg, conf: 'high', said: name } }, o);
  const again = async (sid, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(250); };
  const susNames = async (sid) => ((await t.s(sid)).ai2.suspects || []).map((x) => x.name);

  const mine = async (sid) => { const s = await t.s(sid); return [s.status, (await t.payload(sid)).np, s.next && s.next.focus || '', ((s.next && s.next.items) || []).map((x) => [x.name, x.sets, x.reps, x.w].join('/'))]; };
  step('규칙으로 만든 계획: 숫자를 고치면 화면의 계획도 바로 바뀌고, 보이는 그대로 남는다. 회원에게는 나가지 않는다');
  await open('plan'); eq(await plan(), ['스쿼트/3/12/25'], '확정하기 전 계획');
  await box('plan', '스쿼트', 'setw').first().fill('60'); await box('plan', '스쿼트', 'setw').first().press('Tab'); await t.sleep(200);
  eq(await plan(), ['스쿼트/3/12/65'], '무게를 고치면 계획 줄도 바뀐다');
  // 숫자 칸에서 계획 칸으로 곧장 옮겨 눌러도 첫 누름이 먹힌다
  await box('plan', '스쿼트', 'setw').first().fill('50'); await page.locator('#plan-edit [data-k="reps"]').first().click(); await t.sleep(200);
  eq(await page.evaluate(() => (document.activeElement.getAttribute('data-inp') || '') + ':' + (document.activeElement.getAttribute('data-k') || '')), 'pitem:reps', '누른 칸에 커서가 있다');
  await page.evaluate(() => document.activeElement.blur()); await t.sleep(400); eq(await plan(), ['스쿼트/3/12/55'], '칸을 떠나면 바뀐 계획이 보인다');
  await fin(); eq((await mine('plan')).filter((x, i) => i !== 2), ['done', null, ['스쿼트/3/12/55']], '더 묻지 않고 보인 그대로 남는다');

  step('계획을 모두 지우면 지운 채로 남는다. 초점만 적은 계획도 리포트에 나오지 않는다');
  await open('gone'); while (await page.locator('#plan-edit [data-act="pdel"]').count()) { await page.locator('#plan-edit [data-act="pdel"]').first().click(); await t.sleep(350); }
  await page.fill('#plan-edit [data-inp="pfocus"]', ''); await page.evaluate(() => document.activeElement.blur());
  const kept = () => page.evaluate(() => { const p = window.NG.M.member('m_a').nextPlan; return p ? [p.from, (p.items || []).length] : null; });
  eq(await kept(), ['plan', 1], '(앞서 확정한 수업의 계획이 저장되어 있다)');
  await fin(); eq([await st('gone'), (await t.payload('gone')).np, await kept()], ['done', null, ['gone', 0]], '회원 리포트에도 다음 수업에도 지운 계획이 돌아오지 않고, 앞 수업의 계획도 남지 않는다');
  await open('focus'); while (await page.locator('#plan-edit [data-act="pdel"]').count()) { await page.locator('#plan-edit [data-act="pdel"]').first().click(); await t.sleep(350); }
  await page.fill('#plan-edit [data-inp="pfocus"]', '어깨 풀고 등 운동'); await fin();
  { const p = await t.payload('focus'); eq(await mine('focus'), ['done', null, '어깨 풀고 등 운동', []], '적은 초점은 앱에만 남는다');
    const rp = await t.openReport(Object.assign({}, p, { np: { f: '어깨 풀고 등 운동', it: [['시티드 로우', '25kg × 12회 × 3세트', '']] } })), tx = await t.text('#rp', rp); ok(/운동 [0-9]+개/.test(tx) && !/다음 수업 계획|어깨 풀고|시티드 로우/.test(tx), '예전에 보낸 리포트를 열어도 계획이 보이지 않는다', tx.slice(-200)); await rp.close(); }

  step('자세 포인트와 피드백: 카드에 모두 보이고, 지우면 어디로도 돌아오지 않는다');
  await open('fb'); { const c = await page.locator('#entries .need-fb').first().innerText(); ok(c.indexOf(CUE) >= 0 && c.indexOf('숨을 참지 않기') >= 0, '펼치지 않은 카드에 자세 포인트가 보인다', c); }
  await page.locator('#entries .need-ed summary').first().click(); await page.locator('#entries [data-act="cueDel"]').first().click(); await t.sleep(400);
  { const v = await page.evaluate(() => ({ t: document.querySelector('#entries .need-fb').textContent, n: document.querySelectorAll('#entries [data-act="cueDel"]').length, open: document.querySelector('#entries .need-ed').open })); eq([v.t.indexOf(CUE) < 0, v.n, v.open], [true, 1, true], '누른 한 줄만 없어지고 펼친 칸은 그대로다'); }
  await box('fb', '스쿼트', 'efb').nth(1).fill(''); await page.evaluate(() => document.activeElement.blur()); await t.sleep(300);
  // 런지는 피드백 칸만 비운다
  await page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: /^런지$/ }) }).locator('.need-ed > summary').click(); await box('fb', '런지', 'efb').nth(1).fill(''); await page.evaluate(() => document.activeElement.blur()); await t.sleep(300);
  await again('fb', { exercises: [D.SQUAT, D.LUNGE], coaching: [{ text: SAME, about: '스쿼트', quote: '무릎이 안쪽으로 모이지 않게 발끝 방향으로 밀어 주세요' }, { text: LEAN, about: '런지', quote: '상체 세우고 천천히 내려가세요' }] });
  await t.answer('스쿼트', 'aiOk'); await t.answer('런지', 'aiOk'); await t.sleep(300);
  { const f = await t.field('coaching'), e = (await t.s('fb')).entries[0].fb; eq([[SAME, LEAN].filter((x) => f.indexOf(x) >= 0), e], [[], { w: '앉는 깊이가 깊어졌습니다.', f: '', c: ['숨을 참지 않기'] }], '다시 정리하고 맞음을 눌러도 지운 말이 코칭 포인트로 돌아오지 않는다'); }
  await fin(); { const out = JSON.stringify(await t.payload('fb')); eq([await st('fb'), [SAME, LEAN, CUE].filter((x) => out.indexOf(x) >= 0)], ['done', []], '회원에게도 가지 않는다'); }
  await page.locator('#entries [data-act="cueDel"]').first().click(); await t.sleep(300); eq((await t.payload('fb')).ex[0][8], ['앉는 깊이가 깊어졌습니다.', '', []], '확정한 일지에서도 뺄 수 있다');

  step('글을 치는 사이에 들어온 정리: 커서가 떠난 자리는 바로 그리고, 아직 못 본 것이 있으면 확정하지 않고 먼저 보여 준다');
  await open('type'); await box('type', '스쿼트', 'enote').click(); await page.keyboard.type('깊이 좋음');
  await land('type', { exercises: [prop('런지', '런지 맨몸으로 10개씩 두 세트 할게요', 2, [{ w: null, r: 10 }, { w: null, r: 10 }], { fb: { w: '', f: '상체를 세우고 내려갑니다.', c: [] } })] });
  eq(await page.locator('#entries .ex').count(), 1, '치는 동안에는 그 자리를 갈아 끼우지 않는다'); await page.locator('#app [data-inp="sfield"][data-f="homework"]').click(); await page.keyboard.type('하루 20분 걷기'); await t.sleep(500);
  eq([await page.locator('#entries .ex').count(), await page.evaluate(() => document.activeElement.getAttribute('data-f')), await t.field('homework')], [2, 'homework', '하루 20분 걷기'], '다른 칸으로 옮겨 적으면 새 카드가 나타나고, 치던 칸은 그대로다');
  await box('type', '스쿼트', 'enote').click(); await page.keyboard.type('.'); await land('type', { exercises: [prop('데드리프트', '스쿼트 20킬로로 12개씩 세 세트 갈게요', 1, [{ w: 30, r: 10 }])] });
  await fin(); eq([await st('type'), await sheet(), /새로 들어온 내용이 있습니다/.test(await toast()), (await t.cards()).map((c) => c.name)], ['draft', '', true, ['스쿼트', '데드리프트']], '곧장 확정을 누르면 확정하지 않고 새 카드를 보여 준다');
  await t.sleep(500); await fin(); await t.sheet(/아직 확인하지 않았습니다/); await t.closeSheet();
  await open('box'); await page.locator('#app [data-inp="sfield"][data-f="summary"]').click(); await land('box', { sum: [{ t: '오늘은 스쿼트를 20kg로 진행했습니다.', about: ['스쿼트'] }] });
  await fin(); eq([await st('box'), await t.field('summary')], ['draft', '오늘은 스쿼트를 20kg로 진행했습니다.'], '커서만 두었던 칸에 들어온 글도 먼저 보여 준다'); await t.sleep(500); await fin(); eq(await st('box'), 'done', '본 다음에는 그대로 확정된다');

  step('미리보기를 보는 사이에 들어온 계획은 미리보기의 확정으로 나가지 않는다');
  await open('prev'); await t.act('preview').click(); await t.sheet(/리포트 미리보기/);
  await page.evaluate(() => { const N = window.NG, s = N.M.session('prev'); s.next = { focus: '', by: 'ai', items: [{ name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '' }] }; s.planAt = Date.now(); s.planState = 'ok'; N.M.putSession(s); N._t.planCard(s); });
  await tap('prevFinal'); await t.sleep(300); eq([await st('prev'), await plan(), /새로 들어온 내용이 있습니다/.test(await toast())], ['draft', ['플랭크/3/40/'], true], '확정하지 않고 새 계획을 보여 준다');
  await t.sleep(300); await fin(); eq((await mine('prev')).filter((x, i) => i !== 2), ['done', null, ['플랭크/3/40/']], '보고 나서 확정하면 남는다');

  step('모두 맞음으로 확정: 창에 있던 운동은 뒤에서 새 정리가 빠뜨려도 들어간다');
  await open('back'); await fin(); await t.sheet(/운동 2개를 아직 확인하지 않았습니다/); ok(!/다음 수업/.test(await sheet()), '회원에게 나가지 않는 계획은 적지 않는다', await sheet());
  await land('back', { exercises: [prop('스쿼트', '스쿼트 20킬로로 12개씩 세 세트 갈게요', 1, [{ w: 20, r: 12 }, { w: 20, r: 12 }])], suspects: [] }); await tap('finOkAll'); if (/들어왔습니다|바뀌었습니다/.test(await sheet())) await tap('finLateOk');
  eq([await st('back'), (await t.payload('back')).ex.map((x) => x[0] + ' ' + x[2]), await susNames('back')], ['done', ['스쿼트 20kg × 12회 × 2세트', '런지 10회 × 1세트'], []], '두 운동이 보인 그대로 나가고, 확인할 것으로 또 남지 않는다');

  step('숫자를 고르거나 완료로 바꾸면 함께 나갈 글을 그 창에서 보여 준다. 다른 것을 묻던 줄은 남는다');
  await open('say'); await fin(); await t.sheet(/기록이 다른 운동 1개/); ok(/말한 대로 바꾸면 아래 내용도/.test(await sheet()) && /스쿼트를 25kg로 올렸습니다/.test(await sheet()), '말한 대로 바꾸면 나갈 글', await sheet()); await tap('finSayUse');
  await t.sheet(/완료 표시가 없는 운동 1개/); ok(/적힌 대로 확정하면 아래 내용도/.test(await sheet()) && /런지는 상체를 세우고/.test(await sheet()), '적힌 대로 확정하면 나갈 글', await sheet()); await t.shot('hand-more'); await tap('finHandOk');
  { const s = await t.s('say'), p = await t.payload('say'); eq([s.status, p.ex.map((x) => x[0]), p.hl, p.cp, s.uncertain], ['done', ['스쿼트', '런지'], ['스쿼트를 25kg로 올렸습니다.'], ['런지는 상체를 세우고 천천히 내려가 주세요.'], ['스쿼트 다음에 한 운동이 25kg 데드리프트인지 분명하지 않습니다.']], '더 묻지 않고 보인 그대로 나간다'); }

  step('이름이 비슷한 운동이 따로 있어도, 답하지 않은 운동은 없어지지 않는다');
  await open('like'); await t.answer('사이드 런지', 'aiOk'); await t.sleep(400); await again('like', { exercises: [] });
  eq([(await t.s('like')).entries.map((e) => e.name), await susNames('like')], [['사이드 런지'], ['런지']], '런지는 확인이 필요한 항목에 남는다');

  step('같은 문장을 두 이름으로 두 번 넣지 않는다. 오늘 찾은 운동을 지난 일지의 것이라고 하지 않는다');
  await open('name'); await land('name', { suspects: [sus('랫풀다운', { part: '등', q: '이번엔 앉아서 당기는 거 서른 킬로로 갑니다' })] });
  eq(await susNames('name'), ['랫풀다운', '레그 컬'], '이름만 바뀌어 나온 것은 하나로 본다'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 2개/); await tap('finSusAdd');
  await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); ok(/레그 컬/.test(await sheet()) && /받아쓴 글에서 근거 문장을 찾지 못한 운동입니다/.test(await sheet()) && !/이전 버전/.test(await sheet()), '근거가 없던 운동은 한 번 더 묻고, 이전 버전 탓으로 적지 않는다', await sheet()); eq((await main())[0], '*돌아가서 확인', '근거가 없는 운동이면 돌아가서 보는 쪽을 앞세운다'); await tap('needBack');
  await open('own'); await land('own', { suspects: [] }); await fin(); eq(await t.sheetTitle(), 'AI가 확신하지 못한 운동 1개가 있습니다', '오늘 찾았다가 빠진 운동을 지난 일지의 것이라고 하지 않는다'); await t.closeSheet();
  await open('want'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusAdd'); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); await tap('needBack');
  await land('want', { suspects: [sus('레그 컬', { why: '다음에 하겠다고 말한 운동' })] }); await t.sleep(200); ok(/레그 컬/.test(await t.text('#ai-card .uncertain')), '추가를 누른 운동은 새 정리가 오늘 한 것이 아니라고 읽어도 다시 묻는다', await susNames('want'));

  step('숫자 없이 완료만 누른 운동도 한 운동이다');
  await open('hand'); await t.act('addEx').click(); await page.fill('#sheet-root input[type="search"]', '폼롤러 스트레칭'); await t.sleep(300); await page.locator('#sheet-root [data-act="exPick"], #sheet-root [data-act="exCustom"]').first().click(); await t.sleep(400);
  { const last = page.locator('#entries .ex').last(), n = await last.locator('[data-inp="setr"]').count(); for (let i = 0; i < n; i++) await last.locator('[data-inp="setr"]').nth(i).fill(''); await page.evaluate(() => document.activeElement.blur()); await t.sleep(300);
    await fin(); await t.sheet(/완료 표시가 없는 운동 1개/); ok(/무게·횟수가 비어 있습니다/.test(await sheet()), '완료하지 않았으면 말없이 빠지지 않고 묻는다', await sheet()); await tap('finHandBack');
    for (let i = 0; i < n; i++) { await last.locator('[data-act="setDone"]').nth(i).click(); await t.sleep(80); } }
  await fin(); eq([await st('hand'), (await t.payload('hand')).ex.map((x) => [x[0], x[2]])], ['done', [['스쿼트', '20kg × 12회 × 3세트'], ['폼롤러 스트레칭', '']]], '완료를 누르면 회원 리포트에 이름이 나간다');

  step('1.7 이 쓴 메모는 카드와 창에 보인다. 어제 일지를 고칠 때 하지 않은 운동을 앞세워 넣지 않는다');
  await open('old'); await t.act('reopen').click(); await tap('confirmOk'); await t.sleep(400);
  ok((await t.text('#entries .ex.need')).indexOf(MEMO) >= 0, '확인할 카드에 메모가 보인다'); await fin(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); ok(/이전 버전에서 AI가 넣은 운동입니다/.test(await sheet()), '창에도 카드의 경고를 적는다', await sheet());
  eq(await main(), ['*돌아가서 확인', '확인 안 한 운동은 빼고 확정', '모두 맞음으로 확정'], '돌아가서 확인하는 쪽을 앞세운다'); await tap('needBack');
  await again('old', { exercises: [D.SQUAT] }); await fin(); await t.sheet(/지난 일지에만 있는 운동 1개/); ok((await sheet()).indexOf('메모: ' + MEMO) >= 0, '추가하면 함께 나갈 메모를 적는다', await sheet()); await tap('finSusSkip'); eq((await t.payload('old')).ex.map((x) => x[0]), ['스쿼트'], '빼고 확정');

  step('운동이 여럿이고 글이 길어도 묻는 창의 단추는 처음부터 화면 안에 있다');
  await open('small'); for (const [w, h] of [[390, 844], [390, 664], [320, 568]]) {
    await page.setViewportSize({ width: w, height: h }); await t.sleep(150); await fin(); await t.sheet(/AI가 확신하지 못한 운동 3개/);
    const r = await page.evaluate(() => [...document.querySelectorAll('#sheet-root .btn-col .btn')].map((b) => { const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return q.top >= 0 && q.bottom <= innerHeight && !!e && (e === b || b.contains(e)); }));
    eq(r, [true, true, true], w + '×' + h + ' 화면에서 세 단추를 바로 누를 수 있다'); await t.shot('held-' + w + 'x' + h);
    // 끝까지 밀면 마지막 줄이 단추 뒤에 가리지 않는다
    ok(await page.evaluate(() => { const l = [...document.querySelectorAll('#sheet-root .gate-list .row')].pop(), bar = document.querySelector('#sheet-root .btn-col'); let b = l; while (b && !(b.scrollHeight > b.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement; if (b) b.scrollTop = b.scrollHeight; return l.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1; }), '끝까지 밀면 마지막 줄까지 읽힌다');
    await t.closeSheet(); await t.sleep(200);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  step('동의서에서 바로 시작한 수업에서 뒤로 가면 빈 동의서가 아니라 회원 화면이다');
  await t.tapStart('m_o'); await t.sheet(/동의 문구가 바뀌었습니다/); await tap('csStart'); await page.waitForSelector('#sign'); await t.consent('m_o');
  await t.wait(() => /^#\/lesson\//.test(location.hash) && document.querySelector('#recbar') && window.NG.Rec.isOn(), null, 10000, '수업과 녹음이 시작됨');
  await page.goBack(); await t.sleep(400); eq(await page.evaluate(() => [location.hash, !!document.querySelector('#sign'), !!window.NG.M.live()]), ['#/member/m_o', false, true], '수업은 그대로 진행 중이다');
});
