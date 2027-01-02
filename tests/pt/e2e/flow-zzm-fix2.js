#!/usr/bin/env node
/* ZZM) 말로 고치기, 어긋나기 쉬운 자리: 일부만 하거나 끈 세트의 표시는 숫자를 고쳐도 그대로다 · 확인이 필요한 항목이 확인한 카드와 같은 이름이어도 그 카드를 덮지 않는다 · 추천을 두 번 눌러도 한 번이다 ·
 *      다 알아듣지 못한 숫자는 AI가 답할 때까지 넣지 않고, 답이 없으면 그렇게 알린다 · 트레이너가 지은 이름은 AI가 답하지 못해도 말한 그대로 넣거나 고를 수 있다 · 다른 운동을 더 했다는 말과 숫자 없는 말에는 어떻게 하면 되는지 알린다 ·
 *      창을 열어 둔 사이에 새 정리가 들어오면 다시 보게 한다 · 확정하다가 사진이 있는 운동을 빼도 확정이 이어진다 · 또렷이 들린 이름을 바꾼 것은 '잘못 들린 말'로 다른 수업에 알려 주지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zzm-fix2', '말로 고치기: 어긋나기 쉬운 자리', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY, PIR = '밴드 수파인 골반 내회전';
  const TX = ['스쿼트 20킬로로 15개씩 세 세트 갈게요. 하나 둘 셋. 좋아요. 이번에는 스쿼트 30킬로로 8개씩 네 세트 갈게요. 하나 둘 셋 넷.', '내외반 운동 열다섯 개씩 두 세트 하겠습니다. 스페이스 스쿼트 열 개 할게요. 골반 내회전 운동 열 개 더 할게요.'];
  const need = (id, name, part, seg, q, sets, o, p) => D.entry17(name, part, sets, Object.assign({ id, src: 'ai', need: true, aiNew: true, touched: false, fb: { w: '', f: '', c: [] }, ai: Object.assign({ q, seg, conf: 'high', said: name }, o) }, p));
  const hand = (id, name, part, sets, o) => Object.assign({ id, name, part, unit: 'rep', note: '', src: 'manual', touched: true, sets: sets.map(([w, r, done, off]) => Object.assign({ w, r, done: !!done }, off ? { off: true } : null)) }, o);
  const draft = (id, mid, h, entries, sus) => { const g = D.session17(id, mid, now - h * 3600000, { status: 'draft', no: null, planState: '', next: { focus: '', items: [], by: 'rule' }, tx: TX.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })), seq: 2, sttOk: 2, aiTx: 2, entries,
    ai2: { v: 2, q: 'good', sum: [], coach: [], hw: [], hl: [], cond: '', said: [], uncertain: [], sus: [], suspects: sus || [] } }); g.confirm = { m: 'trainer', at: g.endAt, by: '박트레이너', consentAt: null, sig: null }; return g; };
  const QS = '스쿼트 20킬로로 15개씩 세 세트 갈게요', QI = '내외반 운동 열다섯 개씩 두 세트 하겠습니다', QP = '스페이스 스쿼트 열 개 할게요';
  const SQ = (p) => need('x1', '스쿼트', '하체', 1, QS, [[20, 15], [20, 15], [20, 15]], null, p), IN = (p) => need('x2', '내외반 운동', '하체', 2, QI, [[null, 15], [null, 15]], { alts: [PIR] }, p), SP = () => need('x3', '스페이스 스쿼트', '하체', 2, QP, [[null, 10]]);
  const rows = [
    draft('g1', 'm_b', 3, [hand('p1', '런지', '하체', [[20, 12, 1], [20, 12, 1], [20, 12, 0]]), Object.assign(hand('p2', '랫풀다운', '등', [[30, 12, 1], [30, 12, 1], [30, 12, 0, 1]]), { src: 'ai', did: true, fb: { w: '', f: '', c: [] }, ai: { q: '랫풀다운 30킬로', seg: 2, conf: 'high', said: '랫풀다운' } }), hand('p3', '플랭크', '코어', [])]),
    draft('g2', 'm_b', 5, [hand('c1', PIR, '교정', [[null, 15, 1], [null, 15, 1], [null, 15, 1]])], [{ name: PIR, part: '교정', unit: 'rep', sets: [{ w: null, r: 10 }], q: '골반 내회전 운동 열 개 더 할게요', seg: 2, conf: 'low', said: '골반 내회전 운동', why: '', alts: [] }]),
    draft('g3', 'm_b', 7, [SQ(), IN()]), draft('g4', 'm_b', 9, [SQ()]), draft('g5', 'm_b', 11, [SQ({ media: [{ k: 'pt/x/1.jpg', t: 'p', at: now }] }), IN()]), draft('g6', 'm_b', 13, [SQ(), SP()]), draft('g7', 'm_b', 15, [SQ(), IN()])];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, members: [D.member17('m_b', '문가온', { consent: D.consent(6, at) })], ledger: [D.added('m_b', 40, at)].concat(rows.map(D.usedBy)) }); t.script.plan = [{ json: D.PLAN }, { json: D.PLAN }, { json: D.PLAN }];
  const act = (a, x) => page.locator('#sheet-root [data-act="' + a + '"]' + (x || '')).first(), now1 = () => t.text('#fix-now'), sheet = () => t.text('#sheet-root'), fixes = () => t.aiCalls('fix').length, idle = () => t.wait(() => window.NG.ui.fix && !window.NG.ui.fix.ai, null, 9000, 'AI 답');
  const E = async (sid, id) => (await t.s(sid)).entries.filter((e) => !id || e.id === id).map((e) => e.name + (e.need ? '?' : '') + ' ' + e.sets.map((x) => (x.w == null ? '' : x.w + 'x') + x.r + (x.done ? '' : x.off ? '(끔)' : '(-)')).join(' '));
  const open = async (id) => { const b = page.locator('#entries [data-act="fixEx"][data-e="' + id + '"]'); if (!(await b.isVisible())) await page.locator('#entries details[data-ned="ok:' + id + '"] > summary').click(); await b.click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); }, type = async (x) => { await page.fill('#fix-text', x); await t.sleep(350); }, save = async () => { await act('fixSave').click(); await t.sleep(300); };
  const FIX = (o) => Object.assign({ name: '', alts: [], change_sets: false, unit: 'rep', sets: [], not_done: false }, o);

  step('일부만 한 카드: 무게를 고쳐도 하지 않은 세트는 하지 않은 채다. 모두 몇 세트 했다고 말하면 그만큼 한 것이 된다');
  await t.go('#/review/g1'); await open('p1'); await type('무게는 25킬로'); ok(/25kg × 12회 × 3세트 \(2세트 완료\)/.test(await now1()), '몇 세트를 했는지 함께 보인다', await now1()); await save(); eq(await E('g1', 'p1'), ['런지 25x12 25x12 25x12(-)']);
  await open('p1'); await type('마지막 세트는 10개'); await save(); eq(await E('g1', 'p1'), ['런지 25x12 25x12 25x10'], '짚어 말한 세트는 한 것이다');
  await open('p2'); await type('첫 세트는 32킬로'); await save(); eq(await E('g1', 'p2'), ['랫풀다운 32x12 30x12 30x12(끔)'], '끈 세트는 저절로 켜지지 않는다'); await open('p2'); await type('세 세트 했어'); ok(!/지금 적힌 그대로/.test(await now1()), '완료 표시가 바뀐다', await now1()); await save(); eq(await E('g1', 'p2'), ['랫풀다운 32x12 30x12 30x12']);
  { const p = JSON.stringify(await t.payload('g1')); ok(p.indexOf('32') > 0, '회원에게 나가는 글', p.slice(0, 300)); }

  step('확인이 필요한 항목이 확인한 카드와 같은 운동일 때: 숫자만 고치면 그 카드는 그대로 두고 따로 넣는다. 이미 있다고 알린다');
  await t.go('#/review/g2'); await t.act('susFix').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await type('10개씩 2세트'); ok(/카드가 이미 있습니다\(15회 × 3세트\)\. 한 번 했으면 이 항목을 빼세요/.test(await now1()), '알림', await now1());
  await save(); eq([await E('g2'), (await t.s('g2')).ai2.suspects.length], [[PIR + ' 15 15 15', PIR + ' 10 10'], 0]);

  step('추천을 두 번 잇달아 눌러도 한 번 누른 것과 같다');
  await t.go('#/review/g3'); await open('x1'); await page.locator('#fix-rec [data-act="fixNum"]', { hasText: '한 세트 더' }).first().dblclick(); await t.sleep(300); ok(/20kg × 15회 × 4세트/.test(await now1()), '한 세트만 는다', await now1()); await act('fixStop').click(); await t.sleep(400);
  await page.locator('#entries [data-act="fixPick"]').first().dblclick(); await t.sleep(400); eq(await E('g3'), ['스쿼트? 20x15 20x15 20x15', PIR + ' 15 15'], '카드의 추천 이름');

  step('숫자를 다 알아듣지 못했으면 AI에 묻는다. 답이 오기 전에는 고치기를 누를 수 없고, 답이 없으면 넣지 않았다고 알린다');
  t.script.fix = [{ json: FIX({ change_sets: true, sets: [{ w: 20, r: 15 }, { w: 20, r: 15 }, { w: 20, r: 12 }] }), delay: 900 }, { status: 500, body: { error: 'mock' } }]; t.okNet.push(['/claude', 500]);   // 마지막 답은 되풀이된다: 두 번째 물음부터는 모두 서버 오류
  await open('x1'); await type('한 세트만 12개'); eq(await act('fixSave').isDisabled(), true); await t.sheet(/AI가 말을 풀어 보는 중입니다/, 4000); eq(await act('fixSave').isDisabled(), true, '답을 기다리는 동안'); await idle(); ok(/20kg × 15회, 20kg × 15회, 20kg × 12회/.test(await now1()), 'AI가 읽은 숫자', await now1()); eq([fixes(), await act('fixSave').isDisabled()], [1, false]);
  await type('총 45개'); await t.sheet(/숫자를 다 알아듣지 못해 넣지 않았습니다/, 6000); eq([await act('fixSave').isDisabled(), fixes() > 1], [true, true], 'AI도 답하지 못했다');
  // 이름은 알아들었고 숫자는 모르겠다: 답이 오기 전에 이름만 들어간 채로 누를 수 없다. AI도 숫자를 말하지 않으면 숫자는 넣지 않았다고 알린다
  t.script.fix = [{ json: FIX({ name: '런지' }), delay: 900 }]; await type('런지 한 세트만 12개'); await t.sheet(/AI가 말을 풀어 보는 중입니다/, 4000); eq([/런지/.test(await now1()), await act('fixSave').isDisabled()], [true, true], '답을 기다리는 동안');
  await idle(); await t.sheet(/숫자를 다 알아듣지 못해 넣지 않았습니다/, 4000); eq([/런지/.test(await now1()), /20kg × 15회 × 3세트/.test(await now1()), await act('fixSave').isDisabled()], [true, true, false], '이름만 고칠 수 있다');
  // 숫자는 코드가 다 알아들었고 이름만 모르겠으면, AI에게서는 이름만 받는다
  const n1 = fixes(); t.script.fix = [{ json: FIX({ name: '레그 프레스', change_sets: true, sets: [{ w: 1, r: 1 }] }) }];
  await type('발로 밀어내는 큰 거 10개씩 두 세트'); await t.until(() => fixes() > n1, 5000, 'AI에 물음'); await idle(); await t.sleep(200); ok(/레그 프레스/.test(await now1()) && /20kg × 10회 × 2세트/.test(await now1()), '이름은 AI, 숫자는 말한 대로', await now1()); await save(); eq([await E('g3', 'x1'), fixes() - n1], [['레그 프레스 20x10 20x10'], 1]);

  step('트레이너가 지은 이름: AI가 답하지 못해도 말한 그대로 넣거나, 말한 그대로를 골라 넣는다');
  t.script.fix = [{ status: 500, body: { error: 'mock' } }]; const chips = () => page.$$eval('#fix-rec [data-act="fixName"]', (l) => l.map((x) => x.textContent.trim()));
  await t.go('#/review/g7'); await open('x1'); { const n = fixes(); await type('고블릿 스쿼트 무릎이 아파서 12개, 아니 10개씩 두 세트만 했어'); ok(/^이름스쿼트기록/.test(await now1()) && /20kg × 10회 × 2세트/.test(await now1()) && (await chips())[0] === '고블릿 스쿼트' && fixes() === n, '까닭을 이어 말한 이름은 바꾸지 않고 맨 앞에 추천한다. 숫자는 고쳐 말한 대로', [await now1(), await chips(), fixes() - n]); await act('fixStop').click(); await t.sleep(300); await open('x1'); }
  t.script.fix = [{ status: 500, body: { error: 'mock' }, delay: 900 }, { status: 500, body: { error: 'mock' } }]; await type('날개뼈 모으기 15개씩 2세트'); await t.sheet(/AI가 말을 풀어 보는 중입니다/, 4000); eq([/날개뼈 모으기/.test(await now1()), await act('fixSave').isDisabled()], [true, true], '운동에 쓰는 낱말이 없는 이름은 AI가 보는 동안 누를 수 없다'); await idle(); await t.sheet(/목록에는 없는 이름입니다\. 맞는 이름이면 그대로 써도 됩니다/, 6000); ok(/날개뼈 모으기/.test(await now1()) && /20kg × 15회 × 2세트/.test(await now1()), '이름과 숫자', await now1()); await save();
  await open('x2'); await type('풋 도밍 10개씩'); await idle(); await t.sheet(/이름은 알아듣지 못했습니다/, 6000); eq((await chips()).slice(-1), ['“풋 도밍” 그대로'], '추천의 맨 끝'); await page.locator('#fix-rec [data-act="fixName"]').last().click(); await t.sleep(200); ok(/풋 도밍/.test(await now1()) && /10회 × 2세트/.test(await now1()), '누르면 이름만 들어가고 숫자는 말한 대로다', await now1()); await save();
  await open('x1'); await type('무릎 대고 푸쉬업'); await idle(); { const c = await chips(); ok(c[0] === '니 푸쉬업' && c.indexOf('“무릎 대고 푸쉬업” 그대로') > 0 && c.length <= 6, '풀어 말한 동작은 목록의 이름이 앞에 나온다', c); } await act('fixStop').click(); await t.sleep(300);
  eq(await E('g7'), ['날개뼈 모으기 20x15 20x15', '풋 도밍 10 10']);

  step('다른 운동을 더 했다는 말, 숫자 없는 세트 수, 지금과 같은 말: AI에 묻지 않고 어떻게 하면 되는지 알린다');
  const n2 = fixes(); await t.go('#/review/g1'); await open('p1'); await type('덤벨 로우도 했어'); await t.sheet(/덤벨 로우는 이 창을 닫고 “운동 추가”로 넣어 주세요/, 4000); eq(await act('fixSave').isDisabled(), true); await type('런지 맞아'); await t.sheet(/지금 적힌 그대로입니다\. 바꿀 것이 없으면 창을 닫아 주세요/, 4000); await act('fixStop').click(); await t.sleep(300);
  await open('p3'); await type('3세트'); await t.sheet(/횟수나 무게를 함께 말해 주세요\. 예: 15개씩 3세트/, 4000); eq([await act('fixSave').isDisabled(), fixes() - n2], [true, 0]); await type('40초 3세트'); await save(); eq([await E('g1', 'p3'), (await t.s('g1')).entries[2].unit], [['플랭크 40 40 40'], 'sec']);

  step('창을 열어 둔 사이에 새 정리가 그 운동의 숫자를 바꾸었다: 다시 보게 하고, 한 번 더 눌러야 고친다');
  t.script.organize = [{ delay: 3500, json: D.organize({ exercises: [Object.assign({}, D.SQUAT, { quote: '스쿼트 30킬로로 8개씩 네 세트 갈게요', sets: [0, 1, 2, 3].map(() => ({ w: 30, r: 8 })), well: '', fix: '', cues: [] })] }) }];
  await t.go('#/review/g4'); await page.locator('#ai-card [data-act="reorganize"]').click(); await t.sleep(300); await open('x1'); await type('고블릿 스쿼트'); ok(/20kg × 15회 × 3세트/.test(await now1()), '지금 숫자', await now1());
  await t.wait(() => window.NG.M.session('g4').aiState === 'ok' && !window.NG.ui.orgBusy.g4, null, 15000, '새 정리'); await t.sleep(300); const g4 = await E('g4'); ok(/30x8/.test(g4[0]), '새 정리의 숫자', g4);
  await page.evaluate(() => { if (!window.NG.ui.fix.old) document.querySelector('.sheet-f [data-act="fixSave"]').click(); }); await t.sleep(300); eq(await E('g4'), g4, '보지 못한 숫자에 이름을 붙이지 않는다');   // 알림이 아직 없을 때만 누른다. 보고 나서 누르는 사이에 알림이 뜨지 않게 한 번에 한다
  await t.sheet(/그 사이에 새로 정리한 내용이 들어와 이 운동이 바뀌었습니다/, 3000); ok(/30kg × 8회 × 4세트/.test(await now1()) && /고블릿 스쿼트/.test(await now1()), '새 숫자가 보이고 적은 말은 남는다', await now1()); await t.sleep(1800); ok(/이 운동이 바뀌었습니다/.test(await sheet()), '알림은 그대로 있다', await sheet()); await save(); eq(await E('g4'), ['고블릿 스쿼트 30x8 30x8 30x8 30x8']);

  step('확정하다가 사진이 있는 운동을 오늘 한 운동이 아니라고 하면, 사진을 지울지 물은 뒤 확정이 이어진다');
  await t.go('#/review/g5'); await t.act('finalize').click(); await t.sheet(/운동 2개를 아직 확인하지 않았습니다/); await act('finFix', '[data-e="x1"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await act('fixNo').click(); await t.sheet(/찍은 사진·영상도 지웁니다/, 4000);
  await page.locator('#sheet-root .btn', { hasText: '빼고 지우기' }).click(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/, 5000); eq(await E('g5'), ['내외반 운동? 15 15']); await t.closeSheet();

  step('바꾼 이름을 다음 수업에 알려 줄 때: 잘못 들린 말만 알려 준다. 목록에 있는 이름으로 또렷이 들린 것을 바꾼 것은 다른 운동을 한 것이다');
  await t.go('#/review/g6'); await open('x1'); await type('레그 컬'); await save(); await open('x3'); await type('고블릿 스쿼트'); await save(); eq(await E('g6'), ['레그 컬 20x15 20x15 20x15', '고블릿 스쿼트 10']);
  await t.act('finalize').click(); await t.sleep(500); if (await page.locator('#sheet-root .btn', { hasText: '그대로 확정' }).count()) await page.locator('#sheet-root .btn', { hasText: '그대로 확정' }).click(); await t.wait(() => window.NG.M.session('g6').status === 'done', null, 9000, '확정');
  t.script.organize = [{ json: D.organize({ exercises: [Object.assign({}, D.SQUAT, { quote: '스쿼트 30킬로로 8개씩 네 세트 갈게요', sets: [{ w: 30, r: 8 }], well: '', fix: '', cues: [] })] }) }]; const n0 = t.aiCalls('organize').length;
  await t.go('#/review/g5'); await page.locator('#ai-card [data-act="reorganize"]').click(); await t.until(() => t.aiCalls('organize').length > n0, 12000, '다시 정리'); { const u = JSON.parse(t.aiCalls('organize')[n0].json.messages[0].content), m = JSON.stringify(u.misheard); ok(/스페이스 스쿼트/.test(m) && !/"스쿼트"/.test(m), '알려 준 말', m); }
  await t.wait(() => !window.NG.ui.orgBusy.g5, null, 12000, '정리가 끝남');
});
