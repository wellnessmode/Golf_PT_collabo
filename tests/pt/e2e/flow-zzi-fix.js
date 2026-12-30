#!/usr/bin/env node
/* ZZI) 운동 카드에서 말로 고치기: "내외반 운동"으로 들린 카드에 맞는 이름을 추천하고 한 번 눌러 고친다 · "고치기"를 누르고 말하면 이름과 세트가 바뀌어 보이고, 단추를 눌러야 카드가 바뀐다 ·
 *      앱이 다 알아듣지 못한 말만 AI에 묻고, 그 사이에 직접 고른 것은 덮이지 않는다 · 안 했다고 말하면 빠진다 · 확인이 필요한 항목과 확정 창에서도 고친다 ·
 *      수업 중에는 완료 표시가 그대로다 · 동의하지 않은 회원에게는 녹음도 AI도 쓰지 않는다 · 창을 닫으면 녹음이 남지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zzi-fix', '운동 카드에서 말로 고치기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY, PIR = '밴드 수파인 골반 내회전';
  const TX = ['매트에 누워 볼게요. 무릎 위에 밴드 걸어 드릴게요. 내외반 운동 열다섯 개씩 두 세트 하겠습니다. 하나 둘 셋.', '스쿼트 20킬로로 12개씩 세 세트 갈게요. 이번에는 레이트 풀 열다섯 개 할게요. 팔꿈치 옆구리로요.'];
  const need = (id, name, part, seg, q, sets, o) => D.entry17(name, part, sets, { id, src: 'ai', need: true, aiNew: true, touched: false, fb: { w: '', f: '', c: [] }, ai: Object.assign({ q, seg, conf: 'high', said: name }, o) });
  const draft = (id, mid, h, entries, sus) => { const g = D.session17(id, mid, now - h * 3600000, { status: 'draft', no: null, planState: '', next: { focus: '', items: [], by: 'rule' }, tx: TX.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })), seq: 2, sttOk: 2, aiTx: 2, entries,
    ai2: { v: 2, q: 'good', sum: [], coach: [], hw: [], hl: [], cond: '', said: [], uncertain: [], sus: [], suspects: sus || [] } }); g.confirm = { m: 'trainer', at: g.endAt, by: '박트레이너', consentAt: null, sig: null }; return g; };
  const Q = '내외반 운동 열다섯 개씩 두 세트 하겠습니다', QS = '스쿼트 20킬로로 12개씩 세 세트 갈게요', QL = '이번에는 레이트 풀 열다섯 개 할게요', PI = () => need('x1', '내외반 운동', '하체', 1, Q, [[null, 15], [null, 15]], { alts: [PIR] }), SQ = () => need('x2', '스쿼트', '하체', 2, QS, [[20, 12], [20, 12], [20, 12]]);
  const g0 = D.session17('g0', 'm_b', now - 9 * D.DAY, { entries: [D.entry17(PIR, '교정', [[null, 20], [null, 20]])] });
  const rows = [draft('g1', 'm_b', 5, [PI(), SQ()], [{ name: '레이트 풀', part: '등', unit: 'rep', sets: [{ w: null, r: 15 }], q: QL, seg: 2, conf: 'low', said: '레이트 풀', why: '', alts: ['랫풀다운'] }, { name: PIR, part: '교정', unit: 'rep', sets: [{ w: null, r: 10 }], q: '팔꿈치 옆구리로요', seg: 2, conf: 'low', said: '', why: '', alts: [] }]), draft('g2', 'm_b', 4, [PI(), SQ()]), draft('g3', 'm_c', 3, [PI()])];
  t.secrets.names.push('문가온', '가온님'); await t.seed({ settings: D.SETTINGS17, sessions: [g0].concat(rows), members: [D.member17('m_b', '문가온', { consent: D.consent(6, at) }), D.member17('m_c', '김회원')], ledger: [D.added('m_b', 20, at), D.added('m_c', 20, at), D.usedBy(g0)].concat(rows.map(D.usedBy)) });
  const act = (a, x) => page.locator('#sheet-root [data-act="' + a + '"]' + (x || '')).first(), now1 = () => t.text('#fix-now'), sheetOpen = () => page.evaluate(() => !!document.querySelector('#fix-now')), fixes = () => t.aiCalls('fix');
  const chips = (sel) => page.$$eval(sel, (l) => l.map((x) => x.textContent.trim())), E = async (sid, id) => (await t.s(sid)).entries.filter((e) => e.id === id).map((e) => [e.name, !!e.need, e.sets.map((x) => (x.w == null ? '' : x.w + 'x') + x.r + (x.done ? '' : '?')).join(' ')])[0];
  const say = async (text, ms) => { t.script.stt = [{ dur: 3, turns: [{ sp: 0, t: text }] }]; await act('fixMic').click(); await t.wait(() => window.NG.ui.fix && window.NG.ui.fix.phase === 'rec' && window.NG.Rec.clipOn(), null, 8000, '말하기'); await t.sleep(ms || 900); await act('fixMic').click(); await t.wait(() => window.NG.ui.fix && window.NG.ui.fix.phase === 'idle' && window.NG.ui.fix.text, null, 9000, '받아쓰기'); await t.sleep(150); };

  step('카드: 맞음 · 고치기 · 아님이 나란히 있고, 이름이 틀렸을 수 있는 카드에만 맞는 이름을 권한다');
  await t.go('#/review/g1'); eq(await page.$$eval('#entries .ex.need', (l) => l.map((e) => Array.from(e.querySelectorAll('.need-btns .btn')).map((b) => b.textContent))), [['맞음', '고치기', '아님'], ['맞음', '고치기', '아님']]);
  eq((await chips('#entries .ex:nth-of-type(1) .need-rec .chip'))[0], PIR, 'AI가 함께 적은 이름이 먼저'); eq(await page.locator('#entries .ex').nth(1).locator('.need-rec').count(), 0, '목록에 있는 이름에는 권하지 않는다'); ok(/“고치기”를 누르고 말로 고칩니다/.test(await t.text('#entries')), '안내');

  step('말로 고치기: 바뀐 것을 먼저 보여 주고, 단추를 누르기 전에는 카드가 그대로다. 다 알아들은 말이면 AI에 묻지 않는다');
  await t.answer('내외반 운동', 'fixEx'); eq(await t.sheetTitle(), '운동 고치기'); eq((await chips('#fix-rec .chip')).slice(0, 1), [PIR]); ok((await chips('#fix-rec [data-act="fixNum"]')).some((x) => /개씩 \d세트/.test(x)), '추천 숫자', await chips('#fix-rec [data-act="fixNum"]')); eq(await act('fixSave').isDisabled(), true, '바꿀 것이 없으면 누를 수 없다'); await t.shot('1-open');
  await say('그거 누워서 내회전 운동 하는 거야. 열다섯 개씩 세 세트.'); ok(/내외반 운동밴드 수파인 골반 내회전/.test(await now1()) && /15회 × 2세트15회 × 3세트/.test(await now1()), '앞뒤가 함께 보인다', await now1()); eq(await page.inputValue('#fix-text'), '그거 누워서 내회전 운동 하는 거야. 열다섯 개씩 세 세트.'); ok((t.requests('stt').slice(-1)[0].hint || []).indexOf(PIR) >= 0, '추천 이름을 받아쓰기에 먼저 알려 준다', t.requests('stt').slice(-1)[0].hint); await t.shot('2-said');
  eq([await E('g1', 'x1'), fixes().length, await act('fixSave').textContent()], [['내외반 운동', true, '15 15'], 0, '고치고 맞음']);
  await say('한 세트 더 했어'); ok(/밴드 수파인 골반 내회전/.test(await now1()) && /15회 × 4세트/.test(await now1()), '이어서 말하면 고친 것에 더한다', await now1()); await say('마지막 세트는 못 했어'); ok(/15회 × 3세트/.test(await now1()), '되돌리는 말', await now1());
  await act('fixSave').click(); await t.sleep(300); eq([await E('g1', 'x1'), await sheetOpen()], [[PIR, false, '15 15 15'], false]); ok(/‘내외반 운동’을 ‘밴드 수파인 골반 내회전’으로 고치고 맞음으로 확인했습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root'));
  { const e = (await t.s('g1')).entries[0]; eq([e.ren, e.ai.said, e.part], ['내외반 운동', '내외반 운동', '교정'], '들린 말을 기억해 다음부터 알아듣는다'); }

  step('앱이 알아듣지 못한 말은 AI가 풀어 본다: 회원 이름은 가리고 보낸다. 기다리는 동안 직접 고르면 고른 것이 남는다');
  const FIX = (o) => ({ json: Object.assign({ name: '', alts: [], change_sets: false, unit: 'rep', sets: [], not_done: false }, o), delay: 700 });
  t.script.fix = [FIX({ name: '메디신볼 스쿼트', alts: ['고블릿 스쿼트'] }), FIX({ name: '레그 프레스' }), FIX({}), { status: 500, body: { error: 'mock' } }]; t.okNet.push(['/claude', 500]);
  await t.answer('스쿼트', 'fixEx'); await say('문가온 님이 동그란 무거운 거 안고 앉았다 일어난 거요'); await t.sheet(/AI가 말을 풀어 보는 중입니다/, 3000); await t.wait(() => window.NG.ui.fix && !window.NG.ui.fix.ai, null, 8000, 'AI 답'); ok(/메디신볼 스쿼트/.test(await now1()) && !/세트.*세트/.test(await now1()), '이름만 바뀐다', await now1()); ok((await chips('#fix-rec [data-act="fixName"]')).indexOf('고블릿 스쿼트') >= 0, '다른 이름도 권한다');
  { const r = fixes()[0], b = r.json, u = JSON.parse(b.messages[0].content); eq([fixes().length, b.model, b.output_config.effort, u.card.name, u.card.sets.length], [1, 'claude-haiku-5-5', 'low', '스쿼트', 3]); ok(!/가온/.test(r.text) && /동그란 무거운 거/.test(u.said), '이름을 가린다', u.said); ok(u.candidates.length && u.near.indexOf(QS) >= 0, '앞뒤 말과 후보', u); }
  await say('그 왜 있잖아 발로 밀어내는 큰 거요'); await t.sheet(/AI가 말을 풀어 보는 중입니다/, 3000); const own = await act('fixName').textContent(); await act('fixName').click(); await t.sleep(1000); ok((await now1()).indexOf(own) >= 0 && !/레그 프레스/.test(await now1()), '늦은 답이 고른 것을 덮지 않는다', await now1());
  await act('fixStop').click(); await t.sleep(200); eq(await E('g1', 'x2'), ['스쿼트', true, '20x12 20x12 20x12'], '취소하면 그대로');
  // AI도 이름을 듣지 못했거나 답하지 못하면 그렇게 말하고, 추천에서 고르게 한다
  for (const w of ['그냥 이렇게 저렇게 하던데요', '그 뭐냐 저번에 한 거 있잖아요']) { await t.answer('스쿼트', 'fixEx'); await say(w); await t.wait(() => window.NG.ui.fix && !window.NG.ui.fix.ai, null, 8000, 'AI 답'); await t.sleep(200); ok(/바꿀 이름이나 숫자를 찾지 못했습니다/.test(await t.text('#sheet-root')) && await act('fixSave').isDisabled(), w, await t.text('#sheet-root')); await act('fixStop').click(); await t.sleep(200); }

  step('글로 적어도 되고, 추천 숫자와 이름을 눌러도 된다. 누른 뒤에 글을 더 적어도 누른 것이 남는다');
  await t.answer('스쿼트', 'fixEx'); await page.fill('#fix-text', '런지 25킬로'); await t.sleep(400); ok(/스쿼트런지/.test(await now1()) && /25kg × 12회 × 3세트/.test(await now1()), '적은 이름과 숫자', await now1()); const other = (await chips('#fix-rec [data-act="fixName"]')).filter((x) => !/런지/.test(x))[0]; await act('fixName', '[data-n="' + other + '"]').click(); await t.sleep(600); const pick = (await page.evaluate(() => window.NG.ui.fix.d.name)); ok(pick && pick === other && pick !== '스쿼트', '누른 이름. 적은 말과 전혀 다른 운동이다', pick);
  await page.fill('#fix-text', '런지 25킬로 10개'); await t.sleep(400); eq(await page.evaluate(() => [window.NG.ui.fix.d.name, window.NG.ui.fix.d.sets.map((x) => x.w + 'x' + x.r).join(' ')]), [pick, '25x10 25x10 25x10']); await act('fixSave').click(); await t.sleep(300); eq(await E('g1', 'x2'), [pick, false, '25x10 25x10 25x10']);

  step('확인한 카드도 고친다: 이미 있는 운동과 같은 이름이면 알리고, 안 했다고 말하면 지울지 묻는다');
  await t.answer(pick, 'fixEx'); eq(await act('fixNo').count(), 0); await page.fill('#fix-text', PIR); await t.sleep(400); ok(/카드가 이미 있습니다\(15회 × 3세트\)/.test(await now1()), '같은 운동', await now1()); await page.fill('#fix-text', '이거 안 했어'); await t.sleep(400); eq([/오늘 하지 않은 운동으로 뺍니다/.test(await now1()), await act('fixSave').textContent()], [true, '빼기']);
  await act('fixSave').click(); await t.sleep(400); eq((await t.s('g1')).entries.map((e) => e.name), [PIR, pick], '묻는 동안은 그대로'); ok(/삭제/.test(await t.text('#sheet-root')), '묻는 창', await t.text('#sheet-root')); await t.closeSheet();

  step('확인이 필요한 항목은 고쳐서 추가한다');
  await t.act('susFix').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); eq((await chips('#fix-rec .chip'))[0], '랫풀다운'); await act('fixName', '[data-n="랫풀다운"]').click(); await page.fill('#fix-text', '35킬로 15개 2세트'); await t.sleep(400); await act('fixSave').click(); await t.sleep(400);
  { const s = await t.s('g1'), e = s.entries.filter((x) => x.name === '랫풀다운')[0]; eq([s.ai2.suspects.length, !!e && !e.need && e.sets.map((x) => x.w + 'x' + x.r + x.done).join(' '), e && e.ren, e && e.ai.said], [1, '35x15true 35x15true', '레이트 풀', '레이트 풀']); ok(/랫풀다운 운동을 고쳐서 오늘 한 운동에 넣었습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); }
  // 이미 카드가 있는 운동과 같은 이름으로 온 항목: 다른 운동이었다고 고치면 있던 카드는 그대로 두고 따로 넣는다
  await t.act('susFix').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await page.fill('#fix-text', '고관절 외회전'); await t.sleep(400); await act('fixSave').click(); await t.sleep(400);
  { const s = await t.s('g1'); eq([s.ai2.suspects.length, s.entries.map((e) => e.name).sort(), s.entries.filter((e) => e.name === PIR).map((e) => e.sets.map((x) => x.r).join(' '))], [0, [PIR, pick, '랫풀다운', '고관절 외회전'].sort(), ['15 15 15']]); }

  step('확정 창에서도 고친다: 돌아가기를 누르면 그 창으로, 고치면 남은 것만 묻는다');
  await t.go('#/review/g2'); await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/); eq(await page.locator('#sheet-root [data-act="finFix"]').count(), 2); await t.shot('3-gate'); await act('finFix', '[data-e="x1"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await act('fixStop').click(); await t.sheet(/운동 2개를 아직 확인하지 않았습니다/);
  await act('finFix', '[data-e="x1"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await act('fixName', '[data-n="' + PIR + '"]').click(); await act('fixSave').click(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); eq(await E('g2', 'x1'), [PIR, false, '15 15']);
  await act('finFix', '[data-e="x2"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); await act('fixNo').click(); await t.sleep(500); eq((await t.s('g2')).entries.map((e) => e.name), [PIR]); await t.sheet(/다음 수업 계획이 바뀌었습니다/); await page.locator('#sheet-root .btn', { hasText: '그대로 확정' }).click(); await t.wait(() => window.NG.M.session('g2').status === 'done', null, 9000, '남은 물음이 없으면 확정된다');
  { const x = JSON.stringify(await t.payload('g2')); ok(x.indexOf(PIR) > 0 && !/내외반|스쿼트/.test(x), '회원에게는 고친 이름만 나간다', x.slice(0, 400)); }

  step('카드의 추천 이름을 바로 누르면 고치고 맞음까지 된다. 동의하지 않은 회원에게는 말로 고치기를 내지 않는다');
  await t.go('#/review/g3'); const n0 = [t.requests('stt').length, fixes().length]; await t.answer('내외반 운동', 'fixEx'); eq([await act('fixMic').count(), /녹음 동의를 받지 않은 회원/.test(await t.text('#sheet-root'))], [0, true]); await page.fill('#fix-text', '그냥 이렇게 저렇게 하던데요'); await t.sleep(1900); await act('fixStop').click(); eq([t.requests('stt').length, fixes().length], n0, '녹음도 AI도 쓰지 않는다');
  await page.locator('#entries [data-act="fixPick"]').first().click(); await t.sleep(300); eq(await E('g3', 'x1'), [PIR, false, '15 15']); ok(/고치고 맞음으로 확인했습니다/.test(await t.text('#toast-root')), '알림');

  step('수업 중: 수업 녹음은 이어지고, 아직 하지 않은 세트는 하지 않은 채로 남는다. 창을 닫으면 말하던 녹음이 남지 않는다');
  t.script.sttDefault = { dur: 5, turns: [{ sp: 0, t: '좋습니다.' }] }; const sid = await t.startLesson('m_b');
  await page.evaluate((id) => { const N = window.NG, s = N.M.session(id); s.entries.push({ id: 'z1', name: '런지', part: '하체', unit: 'rep', sets: [{ w: null, r: 10, done: true }, { w: null, r: 10, done: false }], note: '', src: 'manual', touched: true }); return N.M.putSession(s); }, sid); await t.go('#/'); await t.go('#/lesson/' + sid);
  await page.locator('#entries [data-act="fixEx"][data-e="z1"]').click(); await say('덤벨 런지 5킬로 12개', 1100); ok(await page.evaluate(() => window.NG.Rec.isOn()), '수업 녹음'); await act('fixSave').click(); await t.sleep(300); eq(await E(sid, 'z1'), ['덤벨 런지', false, '5x12 5x12?']);
  await page.locator('#entries [data-act="fixEx"][data-e="z1"]').click(); await act('fixMic').click(); await t.wait(() => window.NG.Rec.clipOn(), null, 5000, '말하는 중'); await t.sleep(400); await t.closeSheet(); await t.sleep(300); eq(await page.evaluate(() => [window.NG.Rec.clipOn(), window.NG.Rec.isOn(), window.NG.ui.fix]), [false, true, null]);
});
