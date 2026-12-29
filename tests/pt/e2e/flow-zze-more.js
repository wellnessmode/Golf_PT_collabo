#!/usr/bin/env node
/* ZZE) 다시 정리했을 때 이미 있는 운동이 녹음의 다른 대목에서 한 번 더 나오면: 스스로 더하지 않고 카드에서 묻는다(세트 더하기 · 기록 그대로 두기) ·
 *      답한 대목은 다시 묻지 않고, 답하지 않은 물음은 다음 정리까지 이어진다 · 확정할 때도 묻는다 ·
 *      말로 정리하며 고친 숫자(=)와 한 번 더 나온 세트(+)는 따로 묻는다 · 아님이라고 한 짐작과 고친 이름은 그 대목에만 걸린다: 다른 대목에서 제 이름으로 부른 운동은 빠지지 않는다 ·
 *      한 대목이 두 이름으로 남거나 같은 운동일 수 있으면 어느 카드와 겹치는지 적고 하나씩 묻는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zze-more', '다시 정리해도 운동과 세트가 말없이 빠지거나 두 번 적히지 않는다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY;
  const LG = '런지 맨몸으로 열 개씩 두 세트 할게요', LG2 = '아까 하던 런지 한 번 더 열다섯 개 갈게요', SQ = '스쿼트 열 개 할게요', SQ2 = '스쿼트 한 번 더 스무 개 갈게요', LV = '레버 파인드 스쿼트 열다섯 개 갈게요', MB = '메디신볼 와이드 스쿼트 열두 개 할게요', MC = '마운틴 클라이머 열 개 갈게요', MC2 = '마운틴 클라이머로 삼십 초 갈게요';
  const TX = [LG + '. 무릎이 발끝을 넘지 않게 하시고 하나 둘 셋. ' + SQ + '. 가슴 펴시고 하나 둘 셋.', MC + '. 배에 힘 주시고요. ' + LV + '. 공은 가슴 앞에 두시고 하나 둘 셋.', LG2 + '. 하나 둘 셋 좋아요. ' + SQ2 + '. 뒤꿈치로 미세요. ' + MC2 + '. ' + MB + '. 물 드시고 쉴게요.'];
  const ids = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10', 'h11'], ss = ids.map((id, i) => D.session17(id, 'm_b', now - (i + 2) * 5 * 3600000, { status: 'draft', no: null, aiState: '', planState: '', entries: [], next: { focus: '', items: [], by: 'rule' }, tx: TX.map((x, k) => ({ q: k + 1, at: k * 180000, t: x })), seq: 3, sttOk: 3 }));
  ss.forEach((s) => { s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; });
  await t.seed({ settings: D.SETTINGS17, sessions: ss, members: [D.member17('m_b', '오나래', { consent: D.consent(6, at) })], ledger: [D.added('m_b', 20, at)].concat(ss.map((s) => D.usedBy(s))) });
  const row = (name, said, quote, seg, reps, o) => Object.assign({ name, part: /클라이머/.test(name) ? '코어' : '하체', status: 'done', said_as: said, quote, seg, unit: (o || {}).unit || 'rep', sets: [].concat(reps).map((r) => ({ w: null, r })), confidence: 'high', feedback_well: '', feedback_fix: '', cues: [] }, (o || {}).conf ? { confidence: o.conf } : {});
  // AI의 답(줄들)을 앱의 관문과 정리에 그대로 넣는다. 서버에 묻는 자리만 바꿔 둔다
  await page.evaluate(() => { const N = window.NG; window.__no = []; N.AI.plan = async () => { throw new Error('no'); }; N.AI.organize = async (i, at, no) => { window.__no.push(i.rejected); return Object.assign(N.L.gateAi({ transcript_quality: 'good', quality_note: '', exercises: window.__ex, summary: [], next_said: [], uncertain: [] }, N.AI.gateCtx(i, at, no)), { model: 'm', mode: 'v2' }); }; });
  const org = async (id, ex) => { await page.evaluate(async ([id, ex]) => { window.__ex = ex; await window.NG._t.organize(id); }, [id, ex]); await t.sleep(250); };
  const said = async (id) => { const s = await t.s(id); return s.entries.map((e) => e.name + (e.need ? '?' : '') + ' ' + e.sets.map((x) => x.r).join(',') + (e.say ? ' =' + e.say.sets.map((x) => x.r).join(',') : '') + (e.again ? ' +' + e.again.from.map((x) => x.sets.map((y) => y.r).join(',')).join(',') : '')).concat(((s.ai2 || {}).suspects || []).map((x) => '(' + x.name + ' ' + x.sets.map((y) => y.r).join(',') + ')')); };
  const clear = () => page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; }), sheetAct = (a) => page.locator('#sheet-root [data-act="' + a + '"]').first(), say = page.locator('#entries .ex .say'), btns = () => page.evaluate(() => Array.from(document.querySelectorAll('#sheet-root .btn-col .btn')).map((b) => b.textContent.trim() + (b.classList.contains('primary') ? '*' : '')));
  const L1 = row('런지', '런지', LG, 1, [10, 10]), L2 = row('런지', '런지', LG2, 3, 15), S1 = row('스쿼트', '스쿼트', SQ, 1, 10), S2 = row('스쿼트', '스쿼트', SQ2, 3, 20);

  step('확인한 운동이 다른 대목에서 한 번 더 나왔다: 기록은 그대로 두고 카드에서 묻는다');
  await t.go('#/review/h1'); await org('h1', [L1]); eq(await said('h1'), ['런지? 10,10']); await t.answer('런지', 'aiOk'); await t.sleep(500);
  await org('h1', [L1, L2]); eq(await said('h1'), ['런지 10,10 +15'], '더하지 않고 묻는다'); eq(await say.count(), 1);
  { const x = (await say.textContent()).replace(/\s+/g, ' '); ok(/녹음의 다른 부분에서 한 번 더 나왔습니다/.test(x) && /기록 ?10회 × 2세트/.test(x) && /더하면 ?10회 × 2세트 · 15회|더하면 ?10, 10, 15회|더하면/.test(x) && x.indexOf(LG2) >= 0 && /세트 더하기/.test(x) && /기록 그대로 두기/.test(x), '카드의 물음', x); }
  ok(/녹음에서 한 번 더 나온 운동 1개가 있습니다\. 아래 “오늘 한 운동”에서 세트를 더할지 골라 주세요/.test(await t.text('#ai-card')), 'AI 정리 카드의 안내', (await t.text('#ai-card')).slice(0, 500)); await say.scrollIntoViewIfNeeded(); await t.shot('1-more');

  step('답하지 않은 물음은 다음 정리에 그 대목이 나오지 않아도 이어진다. 그 대목을 다른 운동으로 읽었으면 그 운동에서 묻는다');
  await org('h1', [L1]); eq(await said('h1'), ['런지 10,10 +15']); await org('h1', [L1, row('사이드 런지', '런지', LG2, 3, 15)]); eq(await said('h1'), ['런지 10,10', '사이드 런지? 15']); await org('h1', [L1, L2]);
  eq(await said('h1'), ['런지 10,10 +15', '(사이드 런지 15)'], '다시 런지로 읽으면 런지에서 묻고, 앞의 이름은 확인이 필요한 항목에 남는다');
  { const x = await t.text('#ai-card'); ok(/같은 대목이 런지 카드에도 있습니다\. 한 번 한 것이면 맞는 쪽만 남겨 주세요/.test(x), '한 대목이 두 이름으로 남은 것을 알린다', x.slice(0, 700)); } await t.shot('2-same');
  await page.evaluate(() => { const e = window.NG.M.session('h1').entries[0]; e.did = false; e.sets.forEach((x) => { x.done = false; }); }); await t.go('#/'); await t.go('#/review/h1'); ok(!/같은 대목이 런지 카드에도/.test(await t.text('#ai-card')), '그 카드의 완료를 모두 풀었으면 겹친 것이 아니다');

  step('기록 그대로 두기: 같은 대목은 다시 묻지 않는다');
  await t.go('#/'); await t.go('#/review/h2'); await org('h2', [L1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await org('h2', [L1, L2]); await clear(); await say.locator('[data-act="againKeep"]').click(); await t.sleep(400);
  ok(/런지 기록을 그대로 두었습니다\. 같은 부분은 다시 묻지 않습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); eq(await said('h2'), ['런지 10,10']); await org('h2', [L1, L2]); eq([await said('h2'), await say.count()], [['런지 10,10'], 0]);

  step('세트 더하기: 세트와 근거 문장이 함께 들어가고, 다시 정리해도 또 더하지 않는다');
  await t.go('#/'); await t.go('#/review/h3'); await org('h3', [L1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await org('h3', [L1, L2]); await clear(); await say.locator('[data-act="againUse"]').click(); await t.sleep(400);
  ok(/런지 기록에 세트를 더했습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); eq([await said('h3'), (await t.s('h3')).entries[0].sets.map((x) => x.done), (await t.s('h3')).entries[0].ai.more.map((x) => x.q)], [['런지 10,10,15'], [true, true, true], [LG2]]);
  ok((await t.text('#entries')).indexOf('그 밖의 근거: “' + LG2 + '”') >= 0, '근거 문장', (await t.text('#entries')).slice(0, 600)); await org('h3', [L1, L2]); eq([await said('h3'), await say.count()], [['런지 10,10,15'], 0]);

  step('답하지 않고 확정을 누르면 묻는다. 고른 숫자가 회원에게 나간다');
  await t.go('#/'); await t.go('#/review/h4'); await org('h4', [L1, S1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500); await org('h4', [L1, L2, S1]); eq(await said('h4'), ['런지 10,10 +15', '스쿼트 10']);
  await t.act('finalize').click(); await t.sheet(/녹음에서 한 번 더 나온 운동 1개가 있습니다/); eq(await btns(), ['기록 그대로 확정*', '세트를 더하고 확정', '돌아가서 확인'], '더하지 않는 쪽이 앞이다'); ok(/세트를 더할지 골라 주세요\. 고른 숫자가 회원에게 나갑니다/.test(await t.text('#sheet-root')) && (await t.text('#sheet-root')).indexOf(LG2) >= 0, '묻는 창', await t.text('#sheet-root')); await t.shot('3-gate');
  await org('h4', [L1, L2, S1, S2]); await t.sleep(500); await sheetAct('finAgainUse').click(); await t.sheet(/한 번 더 나온 운동 1개가 있습니다.*스쿼트/); eq([(await t.s('h4')).status, await said('h4')], ['draft', ['런지 10,10,15', '스쿼트 10 +20']], '창을 띄운 뒤에 끝난 정리가 찾은 것은 보여 주고 다시 묻는다');
  await t.sleep(500); await sheetAct('finAgainKeep').click(); await t.wait(() => window.NG.M.session('h4').status === 'done', null, 9000, '확정'); eq((await t.payload('h4')).ex.map((e) => [e[0], e[2]]), [['런지', '10회, 10회, 15회'], ['스쿼트', '10회 × 1세트']]);

  step('이름을 고친 운동의 예전 이름이 다른 대목에서 또 나오면 묻고, 아님이라고 한 짐작은 그 말에만 걸린다');
  await t.go('#/'); await t.go('#/review/h5'); const G = row('메디신볼 와이드 스쿼트', '레버 파인드 스쿼트', LV, 2, 15, { conf: 'medium' }), M = row('메디신볼 와이드 스쿼트', '메디신볼 와이드 스쿼트', MB, 3, 12);
  await org('h5', [S1, G]); eq(await said('h5'), ['스쿼트? 10', '메디신볼 와이드 스쿼트? 15']); await t.answer('스쿼트', 'renameEx'); await page.fill('#rn-name', '와이드 스쿼트'); await sheetAct('renameSave').click(); await t.sleep(500); await t.answer('와이드 스쿼트', 'aiOk'); await t.sleep(500); await t.answer('메디신볼 와이드 스쿼트', 'aiNo'); await t.sleep(500);
  if (await page.locator('#sheet-root .btn').count()) { await page.locator('#sheet-root .btn.primary, #sheet-root .btn.danger').first().click(); await t.sleep(500); }
  await org('h5', [S1, G, S2, M]); eq(await said('h5'), ['와이드 스쿼트 10', '메디신볼 와이드 스쿼트? 12', '(스쿼트 20)'], '고친 자리와 아님이라고 한 말은 다시 나오지 않고, 다른 대목의 두 운동은 남는다');
  ok(/이름을 고친 와이드 스쿼트와 같은 운동일 수 있음/.test(await t.text('#ai-card')), '까닭', (await t.text('#ai-card')).slice(0, 600)); eq((await page.evaluate(() => window.__no[window.__no.length - 1])).sort(), ['메디신볼 와이드 스쿼트(“레버 파인드 스쿼트”라고 들린 대목만)', '스쿼트(와이드 스쿼트로 이름을 고친 대목만)'], 'AI에게도 그 대목만 틀렸다고 알린다');
  await page.locator('[data-act="susAdd"]').first().click(); await t.sleep(500); eq(await said('h5'), ['와이드 스쿼트 10', '스쿼트 20', '메디신볼 와이드 스쿼트? 12'], '추가하면 말한 차례에 놓인다'); await org('h5', [S1, G, S2, M]); eq(await said('h5'), ['와이드 스쿼트 10', '스쿼트 20', '메디신볼 와이드 스쿼트? 12'], '다시 정리해도 같다');

  step('단위가 다르거나 확실하지 않은 대목은 더하지도 묻지도 않고 알린다');
  await t.go('#/'); await t.go('#/review/h6'); const P1 = row('마운틴 클라이머', '마운틴 클라이머', MC, 2, 10); await org('h6', [P1, S1]); await t.answer('마운틴 클라이머', 'aiOk'); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500);
  await org('h6', [P1, row('마운틴 클라이머', '마운틴 클라이머', MC2, 3, 30, { unit: 'sec' }), S1, row('스쿼트', '스쿼트', SQ2, 3, 20, { conf: 'low' })]); eq((await said('h6')).sort(), ['마운틴 클라이머 10', '스쿼트 10']);
  { const x = await t.text('#ai-card'); ok(/마운틴 클라이머는 녹음의 다른 부분에 30초 × 1세트로도 나옵니다\. 단위가 달라 세트를 더하지 않았습니다/.test(x) && /스쿼트는 녹음의 다른 부분에 20회 × 1세트로도 들렸지만 확실하지 않아 더하지 않았습니다/.test(x), '알림', x.slice(0, 900)); }

  step('한 대목이 두 이름으로 남은 채 확정을 누르면: 어느 카드인지 적고, 추가해도 바로 확정하지 않는다');
  await t.go('#/'); await t.go('#/review/h7'); await org('h7', [L1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await org('h7', [L1, row('사이드 런지', '런지', LG2, 3, 15)]); await t.answer('사이드 런지', 'aiOk'); await t.sleep(500);
  await org('h7', [L1, row('사이드 런지', '런지', LG2, 3, 15), row('프론트 런지', '런지', LG2, 3, 15, { conf: 'low' })]); { const l = await said('h7'); eq(l, ['런지 10,10', '사이드 런지 15', '(프론트 런지 15)']); }
  await t.act('finalize').click(); await t.sleep(600); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/같은 대목이 사이드 런지 카드에도 있습니다/.test(x) && /다른 카드와 겹칠 수 있는 운동은 추가해도 바로 확정하지 않고 하나씩 다시 묻습니다/.test(x), '묻는 창', x.slice(0, 700)); }
  await sheetAct('finSusAdd').click(); await t.sleep(700); eq([(await t.s('h7')).status, (await said('h7')).filter((x) => /프론트/.test(x))], ['draft', ['프론트 런지? 15']]); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/다른 카드와 겹칠 수 있는 운동 1개는 카드에서 보고 맞음을 눌러 주세요/.test(x), '이어 묻는 창', x.slice(0, 700)); eq(await btns(), ['돌아가서 확인*', '확인 안 한 운동은 빼고 확정'], '한꺼번에 확정하는 단추는 없다'); }
  await t.sleep(500); await sheetAct('needBack').click(); await t.sleep(600); { const x = await t.text('#entries .ex.need'); ok(/프론트 런지/.test(x) && /같은 운동일 수 있습니다|같은 대목이/.test(x), '카드에도 어느 카드와 겹치는지 적는다', x.slice(0, 500)); }
  const all = async (f) => { await page.evaluate(f, SQ); await t.go('#/'); await t.go('#/review/h7'); await clear(); await page.evaluate(() => window.NG.A.aiOkAll()); await t.sleep(400); return said('h7'); };
  eq(await all((q) => { window.NG.M.session('h7').entries.push({ id: 'e_sq', name: '스쿼트', part: '하체', unit: 'rep', src: 'ai', aiNew: true, need: true, sets: [{ w: null, r: 10, done: false }], ai: { q, seg: 1, said: '스쿼트', conf: 'high' } }); }), ['런지 10,10', '사이드 런지 15', '프론트 런지? 15', '스쿼트 10'], '모두 맞음은 겹칠 수 있는 카드를 남긴다'); ok(/다른 카드와 겹칠 수 있는 운동 1개는 카드에서 보고 맞음을 눌러 주세요/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root'));
  eq(await all(() => { const s = window.NG.M.session('h7'); s.entries = s.entries.filter((e) => e.name !== '사이드 런지'); }), ['런지 10,10', '프론트 런지 15', '스쿼트 10'], '겹치던 카드가 없어졌으면 보통 카드다');

  step('같은 운동일 수 있는 항목이 남은 채 확정을 누르면: 돌아가는 쪽을 앞세우고, 추가해도 따로 묻는다');
  await page.evaluate(([LG, LG2, SQ, SQ2]) => {
    const s = window.NG.M.session('h11'), sets = (...l) => l.map((r) => ({ w: null, r, done: true })), e = (id, name, o) => Object.assign({ id, name, part: '하체', unit: 'rep', src: 'ai' }, o);
    s.entries = [e('a1', '런지', { sets: sets(10, 10, 15), ai: { q: LG, seg: 1, said: '런지' }, again: { unit: 'rep', n: 2, from: [{ q: LG2, seg: 3, said: '런지', unit: 'rep', sets: [{ w: null, r: 15 }] }] } }), e('a2', '와이드 스쿼트', { ren: '스쿼트', sets: sets(10), ai: { q: SQ, seg: 1, said: '스쿼트' } }), e('a3', '스쿼트', { src: 'manual', sets: [] })];
    s.ai2 = { v: 2, q: 'good', at: Date.now(), sum: [], uncertain: [], suspects: [{ name: '스쿼트', part: '하체', why: '이름을 고친 와이드 스쿼트와 같은 운동일 수 있음', one: '와이드 스쿼트', q: SQ2, seg: 3, said: '스쿼트', unit: 'rep', sets: [{ w: null, r: 20 }], fb: null }] }; s.aiState = 'ok';
  }, [LG, LG2, SQ, SQ2]); await t.go('#/'); await t.go('#/review/h11'); eq(await said('h11'), ['런지 10,10,15 +15', '와이드 스쿼트 10', '스쿼트 ', '(스쿼트 20)']); { const x = await t.text('#ai-card'); ok(/이름을 고친 와이드 스쿼트와 같은 운동일 수 있음/.test(x) && !/같은 운동일 수 있습니다/.test(x), '같은 말을 두 번 적지 않는다', x.slice(0, 600)); }
  await t.act('finalize').click(); await t.sheet(/AI가 확신하지 못한 운동 1개가 있습니다/); eq(await btns(), ['돌아가서 확인*', '모두 추가하고 확정', '빼고 확정']); await t.sleep(500); await sheetAct('finSusAdd').click(); await t.sheet(/다른 카드와 겹칠 수 있는 운동 1개는 카드에서 보고 맞음을 눌러 주세요/); eq([(await t.s('h11')).status, (await said('h11')).pop()], ['draft', '스쿼트? 20']);
  await t.sleep(500); await sheetAct('needBack').click(); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500); await t.act('finalize').click(); await t.wait(() => window.NG.M.session('h11').status === 'done', null, 9000, '확정'); eq((await t.s('h11')).entries.map((e) => [e.name, 'again' in e, 'dup' in e]), [['런지', false, false], ['와이드 스쿼트', false, false], ['스쿼트', false, false]], '세트를 손으로 더해 적었으면 묻지 않고, 확정한 일지에 묻던 것이 남지 않는다');

  step('말로 정리하며 고친 숫자와 한 번 더 나온 세트는 따로 묻는다: 카드에 두 칸, 확정할 때도 차례로 두 번. 고친 뒤에도 녹음의 자리를 기억한다');
  await t.go('#/'); await t.go('#/review/h8'); await org('h8', [L1, S1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500);
  const RC = '스쿼트는 열두 개씩 세 세트 했습니다'; await page.evaluate((x) => { window.NG.M.session('h8').recap = { t: x + '.', at: Date.now(), h: [] }; }, RC); const R0 = row('스쿼트', '스쿼트', RC, 0, [12, 12, 12]);
  await org('h8', [L1, L2, R0, S2]); const W8 = ['런지 10,10 +15', '스쿼트 10 =12,12,12 +20']; eq(await said('h8'), W8, '말한 숫자와 한 번 더 나온 세트를 따로 묻는다'); await org('h8', [L1, L2, R0, S2]); eq([await said('h8'), await say.count()], [W8, 3], '답하지 않고 다시 정리해도 같다');
  { const x = await t.text('#ai-card'); ok(/숫자와 기록이 다른 운동 1개가 있습니다/.test(x) && /한 번 더 나온 운동 2개가 있습니다/.test(x), 'AI 정리 카드의 안내', x.slice(0, 700)); } await t.shot('4-two');
  await t.act('finalize').click(); await t.sheet(/말로 정리한 숫자와 기록이 다른 운동 1개가 있습니다/); eq(await btns(), ['말한 대로 바꾸고 확정*', '기록 그대로 확정', '돌아가서 확인']); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/말한 숫자: 12회 × 3세트/.test(x) && !/더하면:/.test(x), '말한 숫자부터', x.slice(0, 700)); }
  await t.sleep(500); await sheetAct('finSayUse').click(); await t.sheet(/녹음에서 한 번 더 나온 운동 2개가 있습니다/); eq(await btns(), ['기록 그대로 확정*', '세트를 더하고 확정', '돌아가서 확인']); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/더하면: 10회, 10회, 15회/.test(x) && /기록: 12회 × 3세트 ?더하면: 12회, 12회, 12회, 20회/.test(x), '그다음에 세트', x.slice(0, 700)); }
  await t.sleep(500); await sheetAct('finAgainBack').click(); await t.sleep(500); eq([(await t.s('h8')).status, await said('h8')], ['draft', ['런지 10,10 +15', '스쿼트 12,12,12 +20']], '고친 숫자는 남고, 답하지 않은 것도 남는다'); await org('h8', [L1, L2, R0, S1]); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 12,12,12 +20'], '처음 녹음에서 들은 자리를 한 번 더 한 것으로 묻지 않는다');
  await clear(); await page.locator('#entries .ex', { hasText: '스쿼트' }).locator('[data-act="againKeep"]').click(); await t.sleep(500); await org('h8', [L1, L2, R0, S1, S2]); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 12,12,12']);

  step('이름을 고친 카드: 말로 정리하며 예전 이름으로 불러도 그 카드이고, 그 카드마저 뺐으면 예전 이름도 다시 나오지 않는다');
  await t.go('#/'); await t.go('#/review/h9'); await org('h9', [S1]); await t.answer('스쿼트', 'renameEx'); await page.fill('#rn-name', '와이드 스쿼트'); await sheetAct('renameSave').click(); await t.sleep(500); await t.answer('와이드 스쿼트', 'aiOk'); await t.sleep(500);
  const RD = '스쿼트 열 개 했습니다'; await page.evaluate((x) => { window.NG.M.session('h9').recap = { t: x + '.', at: Date.now(), h: [] }; }, RD); await org('h9', [S1, row('스쿼트', '스쿼트', RD, 0, 10)]); eq(await said('h9'), ['와이드 스쿼트 10']);
  await page.evaluate(() => { const s = window.NG.M.session('h9'); s.recap = null; s.entries[0].need = true; s.entries[0].sets.forEach((x) => { x.done = false; }); }); await t.go('#/'); await t.go('#/review/h9'); await t.answer('와이드 스쿼트', 'aiNo'); await t.sleep(500);
  if (await page.locator('#sheet-root .btn').count()) { await page.locator('#sheet-root .btn.primary, #sheet-root .btn.danger').first().click(); await t.sleep(500); } eq(await said('h9'), []); await org('h9', [S1, S2]); eq(await said('h9'), []);

  step('이번 답의 줄이 어느 카드의 것인지 가리는 규칙들: 하지 않은 카드가 늘지 않고, 한 세트가 말없이 사라지거나 두 번 적히지 않는다');
  // cards = 전부터 있던 카드(need: 확인 전, touched: 손댄 것, ren: 고치기 전 이름, off: 완료 표시를 끈 것), rounds = 차례로 온 답. 글이면 그 사이에 누른 단추다(ok 맞음 · no 아님 · use 세트 더하기 · keep 기록 그대로 두기 · say 말한 대로 바꾸기 · ren 이름 수정 · num 숫자를 고쳐 적기 · cut 운동 삭제). unc = AI가 확인해 달라고 적은 줄. 돌려주는 값: 그때마다의 모습(~ = 그 카드와 겹칠 수 있다고 적힌 것)과 마지막 알림
  await t.go('#/'); await t.go('#/review/h10'); const LG3 = '아까 하던 런지 한 번 더 열 개 갈게요', LV2 = '레버 파인드 스쿼트 한 번 더 열 개 갈게요', DS = '디스코 스쿼트 열 개 할게요', C = (name, said, q, r, o) => Object.assign({ name, r, ai: { q, seg: 1, said, conf: 'high' } }, o), G2 = (q, seg, r) => row('메디신볼 와이드 스쿼트', '레버 파인드 스쿼트', q, seg, r, { conf: 'medium' });
  const rule = (o) => page.evaluate(async (o) => {
    const N = window.NG, s = N.M.session('h10'), ACT = { ok: 'aiOk', no: 'aiNo', use: 'againUse', keep: 'againKeep', say: 'sayUse' }; Object.assign(s, { entries: [], ai2: null, aiNo: {}, susAsk: {}, edited: {}, recap: null, uncertain: [], tx: o.tx.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })) }, o.s);
    s.entries = o.cards.map((c, i) => Object.assign({ id: 'c' + i, name: c.name, part: '하체', unit: 'rep', src: 'ai', sets: c.r.map((r) => ({ w: null, r, done: !c.need && !c.off })), ai: c.ai }, c.need ? { need: true, aiNew: true } : {}, c.touched ? { touched: true } : {}, c.ren ? { ren: c.ren } : {}));
    const nums = (l) => l.map((x) => x.r).join(','), show = () => s.entries.map((e) => e.name + (e.need ? '?' : '') + ' ' + nums(e.sets) + (N.L.sayDiff(e) ? ' =' + nums(e.say.sets) : '') + (N.L.againDiff(e) ? ' +' + nums(N.L.againDiff(e).sets) : '')).concat(((s.ai2 || {}).suspects || []).map((x) => '(' + x.name + ' ' + nums(x.sets) + (x.twin || x.one ? ' ~' + (x.twin || x.one) : '') + ')')).join(' | ');
    const l = []; for (const ex of o.rounds) {
      if (typeof ex === 'string') {
        await new Promise((r) => setTimeout(r, 320));   // 두 번 톡톡 누른 것으로 보지 않게
        const p = ex.split(':'); p[1].split(',').forEach((nm) => {
          const n = nm.split('>'), e = s.entries.filter((x) => x.name === n[0])[0], b = document.createElement('button'); b.setAttribute('data-e', e.id);
          if (p[0] === 'cut') s.entries = s.entries.filter((x) => x !== e); else if (p[0] === 'num') e.sets.forEach((x) => { x.r = +n[1]; }); else if (p[0] === 'ren') N.M.renameExercise(s.memberId, { from: n[0], name: n[1], scope: 'one', sid: s.id, eid: e.id }); else N.A[ACT[p[0]]](b);
        });
        l.push(show()); continue;
      }
      N._t.applyAi(s, N.L.gateAi({ transcript_quality: 'good', quality_note: '', exercises: ex, summary: [], next_said: [], uncertain: o.unc || [] }, N.AI.gateCtx(N._t.organizeInput(s), s.startAt, N._t.noWhy(s)))); l.push(show());
    }
    return l.concat((s.ai2.uncertain || []).filter((x) => /녹음의 다른 부분|같은 운동으로 보았습니다|들린 곳이 있습니다/.test(x)).map((x) => x.split('. ')[0].split('도 ')[0]));
  }, Object.assign({ tx: [LG + '. 하나 둘 셋. ' + SQ + '.', LG2 + '. 하나 둘 셋. ' + SQ2 + '.', LG3 + '. 좋아요.'], s: {}, cards: [] }, o)), last = async (o) => (await rule(o)).pop();
  const L2b = Object.assign({}, L2, { seg: 2 }), S2b = Object.assign({}, S2, { seg: 2 }), L3 = row('런지', '런지', LG3, 3, 10), SD = row('사이드 런지', '런지', LG, 1, [10, 10]), card = C('런지', '런지', LG, [10, 10]), mine = Object.assign({ need: 1, touched: 1 }, card);
  eq(await rule({ cards: [card], rounds: [[SD, L2b]] }), ['런지 10,10 +15'], '카드의 자리를 다른 이름으로 적은 답: 카드를 하나 더 만들지 않는다');
  eq(await rule({ cards: [card], rounds: [[SD, L3]] }), ['런지 10,10 +10'], '그 줄이 카드의 세트를 쓴다: 숫자가 같은 다른 대목은 한 번 더 한 것이다');
  eq(await rule({ cards: [card], rounds: [[row('런지', '런지', '런지 옆으로 서서 하겠습니다', 1, 10), SD]] }), ['런지 10,10 | 사이드 런지? 10,10'], '카드의 이름이 어느 자리인지 모르게 적혔으면, 같은 자리의 다른 이름은 따로 묻는다'); eq(await last({ cards: [card], rounds: [[row('런지', '런지', '런지 옆으로 서서 하겠습니다', 1, []), SD]] }), '런지 10,10 | 사이드 런지? 10,10', '숫자 없이 이름만 왔어도 그렇다');
  eq(await rule({ cards: [C('사이드 런지', '런지', LG, [10, 10])], rounds: [[L1, L2b]] }), ['사이드 런지 10,10 | 런지? 15'], '한 카드로 모아 온 줄 가운데 이미 있는 카드의 것은 덜어 낸다');
  eq(await rule({ cards: [mine], rounds: [[L1, L2b]] }), ['런지? 10,10 +15'], '손대고 아직 확인하지 않은 카드에도 묻는다');
  eq(await rule({ cards: [mine], rounds: [[Object.assign({}, L2b, { confidence: 'low' })]] }), ['런지? 10,10', '런지는 녹음의 다른 부분에 15회 × 1세트로'], '확실하지 않은 줄은 알리기만 한다');
  { const V = [LV + '. 하나 둘 셋.', LV2 + '. 하나 둘 셋.'], c = C('고블릿 스쿼트', '레버 파인드 스쿼트', LV, [15], { ren: '메디신볼 와이드 스쿼트' });
    eq(await rule({ tx: V, cards: [c], s: { aiNo: { 메디신볼와이드스쿼트: 2 } }, rounds: [[G2(LV, 1, 15), G2(LV2, 2, 10)]] }), ['고블릿 스쿼트 15 +10'], '이름을 고친 짐작을 같은 말에서 또 짐작했다: 고친 카드에서 묻는다'); }
  eq(await rule({ tx: [DS + '. 하나 둘 셋.', SQ2 + '. 하나 둘 셋.'], rounds: [[row('스쿼트', '디스코 스쿼트', DS, 1, 10)], 'ren:스쿼트>와이드 스쿼트', [S2b], 'no:와이드 스쿼트', [S2b]] }), ['스쿼트? 10', '와이드 스쿼트? 10', '와이드 스쿼트? 10 | (스쿼트 20 ~와이드 스쿼트)', '(스쿼트 20 ~와이드 스쿼트)', '스쿼트? 20'], '예전 이름의 운동이 다른 자리에서 나오면 먼저 묻고, 이름을 고친 카드를 나중에 빼도 남는다');
  eq(await rule({ cards: [], s: { aiNo: { 스쿼트: 2 }, ai2: { suspects: [{ name: '스쿼트', part: '하체', why: '확실하지 않음', q: SQ2, seg: 2, said: '스쿼트', unit: 'rep', sets: [{ w: null, r: 20 }], fb: null }] } }, rounds: [[L1]] }), ['런지? 10,10'], '이름을 고친 카드마저 뺐으면 예전 이름도 이어 묻지 않는다');
  eq(await rule({ cards: [C('고블릿 스쿼트', '스쿼트', SQ, [10], { ren: '스쿼트', off: 1 })], s: { aiNo: { 스쿼트: 2 } }, rounds: [[S2b], 'cut:고블릿 스쿼트', [S2b]] }), ['고블릿 스쿼트 10 | 스쿼트? 20', '스쿼트? 20', '스쿼트? 20'], '이름을 고친 카드를 하지 않은 것으로 두었으면 예전 이름은 새 카드이고, 그 카드를 지워도 남는다');
  { const at = (q, seg, said) => ({ ai: { q, seg, said, conf: 'high' } }), NQ = '스쿼트 천천히 앉으세요', FQ = '자 이번에도 ' + LG, WN = '스쿼트 와이드 내로우 열 개씩 할게요', CS = '로우는 케이블, 시티드 열 개씩 할게요', BF = '벤치 열 개 하고 플라이 열 개 할게요';
    eq(await rule({ cards: [card, C('사이드 런지', '런지', LG2, [15], at(LG2, 2, '런지'))], rounds: [[L1, L2b]] }), ['런지 10,10 | 사이드 런지 15'], '같은 말로 부른 다른 카드의 자리는 그 카드의 것이다');
    eq(await rule({ tx: [SQ + '. 하나 둘 셋. ' + NQ + '.', SQ2 + '. 좋아요.'], cards: [C('고블릿 스쿼트', '스쿼트', SQ, [10], { ren: '스쿼트' }), C('스쿼트', '스쿼트', SQ2, [20], at(SQ2, 2, '스쿼트'))], s: { aiNo: { 스쿼트: 2 } }, rounds: [[row('스쿼트', '스쿼트', NQ, 1, 10), S2b]] }), ['고블릿 스쿼트 10 | 스쿼트 20'], '이름을 고친 카드의 옆 문장을 예전 이름으로 옮겨 적은 줄은, 그 이름의 다른 카드에 세트로 묻지 않는다');
    eq(await rule({ tx: [LG + '. 하나 둘 셋.', '좋아요. 숨 쉬세요.', FQ + '. 하나 둘 셋.'], cards: [C('사이드 런지', '런지', LG, [10, 10])], rounds: [[row('런지', '런지', FQ, 3, [10, 10])]] }), ['사이드 런지 10,10 | (런지 10,10 ~사이드 런지)'], '글이 거의 같아도 한참 뒤의 말이면 말없이 그 카드의 것으로 보지 않는다');
    eq(await rule({ tx: [WN + '. 하나 둘 셋.'], cards: [C('와이드 스쿼트', '스쿼트', WN, [10])], rounds: [[row('내로우 스쿼트', '스쿼트', WN, 1, 10)]] }), ['와이드 스쿼트 10 | (내로우 스쿼트 10 ~와이드 스쿼트)'], '와이드와 내로우는 이어 불러도 두 가지다');
    eq(await rule({ tx: [CS + '. 하나 둘 셋.'], cards: [C('케이블 로우', '로우', CS, [10])], rounds: [[row('시티드 로우', '로우', CS, 1, 10)]] }), ['케이블 로우 10 | (시티드 로우 10 ~케이블 로우)'], '쉼표로 나누어 부른 두 가지도 말없이 하나로 보지 않는다');
    eq(await rule({ tx: [BF + '. 하나 둘 셋.'], cards: [C('벤치프레스', '벤치', BF, [10])], rounds: [[row('플라이', '플라이', BF, 1, 10)]] }), ['벤치프레스 10 | 플라이? 10'], '한 문장에서 두 이름을 다 불렀으면 두 운동이다');
    eq(await rule({ cards: [C('고블릿 스쿼트', '', '', [10], { ren: '스쿼트' })], s: { aiNo: { 스쿼트: 2 } }, rounds: [[S1]] }), ['고블릿 스쿼트 10'], '이름을 고친 카드가 녹음의 어느 자리인지 모르면, 예전 이름으로 나온 것은 그 카드로 본다');
    eq(await rule({ cards: [C('와이드 스쿼트', '스쿼트', SQ, [10], { ren: '스쿼트' })], s: { aiNo: { 스쿼트: 2 } }, rounds: [[Object.assign({}, S2b, { confidence: 'low' })]] }), ['와이드 스쿼트 10 | (스쿼트 20 ~와이드 스쿼트)'], '확실하지 않은 항목이 이름을 고친 카드의 예전 이름이면 어느 카드인지 적는다');
    eq(await rule({ tx: [SQ + '. 하나 둘 셋. ' + NQ + '.'], cards: [C('와이드 스쿼트', '스쿼트', SQ, [10], { ren: '스쿼트' })], s: { aiNo: { 스쿼트: 2 } }, rounds: [[row('스쿼트', '스쿼트', NQ, 1, 10, { conf: 'low' })]] }), ['와이드 스쿼트 10'], '그 카드의 옆 문장이면 확실하지 않은 항목으로도 묻지 않는다');
    // 정리를 기다리는 동안 짐작한 이름에 아님을 눌렀다: 그 전에 물어본 답이 다른 말을 같은 이름으로 짐작해 와도 넣지 않고, 이름을 부른 것은 넣는다
    eq(await page.evaluate(() => ['이두', '팔 운동', '덤벨 컬'].map((said, i) => { const N = window.NG, s = N.M.session('h10'), sets = [{ w: null, r: 10 }]; Object.assign(s, { ai2: null, entries: [], aiNo: { 덤벨컬: { g: '이두' } }, susAsk: {}, recap: null });
      N._t.applyAi(s, { exercises: [{ name: '덤벨 컬', part: '팔', unit: 'rep', sets, ai: Object.assign({ q: said + ' 열 개 할게요', seg: 1, said, conf: 'medium' }, i < 2 ? { guess: 1 } : {}), fb: { w: '', f: '', c: [] } }] }); return s.entries.length; })), [0, 0, 1]);
    eq(await page.evaluate(([LG, LG2]) => { const N = window.NG, s = N.M.session('h10'), st = (...l) => l.map((r) => ({ w: null, r })), P = (q, seg, sets) => ({ q, seg, said: '런지', unit: 'rep', ok: 1, sets });
      Object.assign(s, { ai2: null, aiNo: {}, susAsk: {}, recap: null, entries: [{ id: 'c0', name: '런지', part: '하체', unit: 'rep', src: 'ai', need: true, aiNew: true, touched: true, sets: st(10, 10), ai: { q: LG, seg: 1, said: '런지', conf: 'high' } }] });
      N._t.applyAi(s, { exercises: [{ name: '런지', part: '하체', unit: 'rep', sets: st(10, 10, 15, 15), parts: [P(LG, 1, st(10, 10)), P(LG2, 2, st(15)), P(LG2.slice(3), 2, st(15))], ai: { q: LG, seg: 1, said: '런지', conf: 'high' }, fb: { w: '', f: '', c: [] } }] });
      return [N.L.againDiff(s.entries[0]).sets.map((x) => x.r), N.L.quotesOf(s.entries[0]).map((x) => x.seg)]; }, [LG, LG2]), [[15], [1]], '묻고 있는 대목은 조금 다르게 끊어 두 번 왔어도 카드의 근거로 적지 않는다'); }
  // 한 번 부른 운동은 답마다 이름을 달리 줄여 적어도, 옆 문장을 옮겨 적어도 카드 하나다
  const w20 = (x) => Object.assign(x, { part: '등', sets: x.sets.map((y) => ({ w: 20, r: y.r })) }), CR = '시티드 케이블 로우 이십 킬로로 열두 개 할게요', cr = (name) => w20(row(name, '시티드 케이블 로우', CR, 1, 12)), CT = [CR + '. 하나 둘 셋.'];
  eq(await rule({ tx: CT, rounds: [[cr('케이블 로우')], 'ok:케이블 로우', [cr('시티드 로우')]] }), ['케이블 로우? 12', '케이블 로우 12', '케이블 로우 12'], '확인한 카드의 자리를 달리 줄인 이름으로 적은 답');
  eq(await last({ tx: CT, rounds: [[cr('케이블 로우')], [cr('시티드 로우')]] }), '시티드 로우? 12', '확인 전이면 이번 답의 이름으로 바꾼다');
  const CR2 = '시티드 케이블 로우 하실 때 허리 펴시고요'; eq(await last({ tx: [CR + '. ' + CR2 + '. 하나 둘 셋.'], rounds: [[cr('케이블 로우')], 'ok:케이블 로우', [w20(row('시티드 로우', '시티드 케이블 로우', CR2, 1, 12))]] }), '케이블 로우 12 | (시티드 로우 12 ~케이블 로우)', '달리 줄인 이름으로 옆 문장을 옮겨 적은 답: 카드를 하나 더 만들지 않고 묻는다');
  { const CR3 = '시티드 케이블 로우 천천히 당기세요', cr2 = (name, q, r) => w20(row(name, '시티드 케이블 로우', q, 1, r)), go = (l, step) => last({ tx: [CR + '. ' + CR2 + '. ' + CR3 + '. 하나 둘 셋.'], rounds: [[cr('케이블 로우')], 'ok:케이블 로우'].concat(step || [], [l]) });
    eq([await go([cr2('시티드 로우', CR2, 15)]), await go([cr2('케이블 로우', CR3, 12), cr2('시티드 로우', CR2, 12)])], ['케이블 로우 12 | 시티드 로우? 15', '케이블 로우 12 | 시티드 로우? 12'], '숫자가 다르거나, 그 구간에서 카드의 운동도 따로 적은 답이면 다른 운동이다');
    eq([await go([cr2('시티드 로우', CR2, [12, 15])]), await go([cr2('시티드 로우', CR2, 12)], ['num:케이블 로우>20'])], ['케이블 로우 12 | (시티드 로우 12,15 ~케이블 로우)', '케이블 로우 20 | (시티드 로우 12 ~케이블 로우)'], '카드의 세트에 더 적은 답과, 카드의 숫자를 손으로 고친 뒤의 답도 겹칠 수 있다'); }
  const NB = '무릎 조심하시고 런지 천천히 하세요', NR = (name) => rule({ tx: [LG + '. ' + NB + '. 하나 둘 셋.'], cards: [card], rounds: [[row(name, '런지', NB, 1, [10, 10])]] }); eq([await NR('사이드 런지'), await NR('스쿼트')], [['런지 10,10', '‘사이드 런지’로 정리된 부분은 이미 있는 런지와 같은 운동으로 보았습니다'], ['런지 10,10 | (스쿼트 10,10 ~런지)']], '같은 구간에서 같은 말로 부른 같은 세트를 다른 이름으로 적은 답: 카드로 올리지 않고 알리거나 묻는다');
  // 고친 이름과 아님으로 뺀 이름
  const N1 = '이제 스쿼트 열 개씩 세 세트 할게요', N2 = '자 스쿼트 마지막 세트 열 개 갑니다', n1 = row('스쿼트', '스쿼트', N1, 1, [10, 10, 10]), FS = '프론트 스쿼트 여덟 개 갈게요', NT = [N1 + '. 하나 둘 셋. 가슴 펴시고요. ' + N2 + '. 하나 둘 셋.', FS + '. 하나 둘 셋.'];
  eq(await last({ tx: NT, rounds: [[n1], 'ren:스쿼트>와이드 스쿼트', 'ok:와이드 스쿼트', [row('스쿼트', '스쿼트', N2, 1, [10, 10, 10])]] }), '와이드 스쿼트 10,10,10', '이름을 고친 카드의 옆 문장을 옮겨 적은 답: 예전 이름이 다시 올라오지 않는다');
  eq(await last({ tx: NT, rounds: [[n1], 'ren:스쿼트>프론트 스쿼트', 'ren:프론트 스쿼트>고블릿 스쿼트', 'ok:고블릿 스쿼트', [n1, row('프론트 스쿼트', '프론트 스쿼트', FS, 2, 8)]] }), '고블릿 스쿼트 10,10,10 | 프론트 스쿼트? 8', '두 번 고친 이름의 가운데 이름은 틀린 이름이 아니다: 따로 했으면 나온다');
  const LP1 = '렛풀다운 이십 킬로로 열두 개 할게요', LP2 = '랫풀다운 이십 킬로로 열 개 갈게요', p1 = w20(row('랫풀다운', '렛풀다운', LP1, 1, 12)), p2 = w20(row('랫풀다운', '랫풀다운', LP2, 2, 10));
  eq(await rule({ tx: [LP1 + '. 하나 둘 셋.', LP2 + '. 하나 둘 셋.'], rounds: [[p1], 'no:랫풀다운', [p1, p2]] }), ['랫풀다운? 12', '', ''], '아님으로 뺀 운동은 받아쓴 글자가 조금 달라도 다시 나오지 않는다');
  const V1 = '레버 파인드 하겠습니다. 열다섯 개씩 세 세트', V2 = '랫풀 사십 킬로로 열 개 갈게요'; eq(await rule({ tx: [V1 + '. 하나 둘 셋.', V2 + '. 하나 둘 셋.'], rounds: [[w20(row('랫풀다운', '레버 파인드', V1, 1, [15, 15, 15], { conf: 'medium' }))], 'no:랫풀다운', [w20(row('랫풀다운', '랫풀', V2, 2, 10))]] }), ['랫풀다운? 15,15,15', '', '랫풀다운? 10'], '짐작을 뺀 것은 그 말에만 걸린다: 다른 대목에서 줄여 부른 진짜 운동은 나온다');
  // 한 번 더 나온 세트: 같은 대목을 두 번 묻거나 두 번 세지 않고, 묻던 것이 말없이 사라지지 않는다
  const LG4 = '런지 한 번 더 열 개씩 두 세트 갈게요', B1 = '아까 하던 런지 한 번 더 갈게요', B2 = '런지 열다섯 개 하고 쉴게요', BT = [LG + '. 하나 둘 셋.', B1 + '. ' + B2 + '. 하나 둘 셋.'], b1 = row('런지', '런지', B1, 2, 15), b2 = row('런지', '런지', B2, 2, 15);
  eq(await last({ tx: [LG + '. 하나 둘 셋.', LG4 + '. 하나 둘 셋.'], cards: [card], rounds: [[L1, row('런지', '런지', LG4, 2, [10, 10])]] }), '런지 10,10 +10,10', '숫자가 똑같아도 두 대목이 함께 나오면 묻는다');
  eq(await rule({ tx: BT, cards: [card], rounds: [[L1, b1], [L1, b2], 'keep:런지', [L1, b1], [L1, b2]] }), ['런지 10,10 +15', '런지 10,10 +15', '런지 10,10', '런지 10,10', '런지 10,10'], '한 대목의 두 문장은 한 번만 묻고, 답한 뒤에는 어느 문장으로 와도 묻지 않는다');
  eq(await rule({ tx: [LG + '. 하나 둘 셋.', B1 + '. 하나 둘 셋.', B2 + '.'], cards: [card], rounds: [[L1, b1], 'keep:런지', [L1, Object.assign({}, b2, { seg: 3 })], [L1, row('런지', '런지', '런지를 열다섯 개 더 하셨어요', 2, 15)]] }), ['런지 10,10 +15', '런지 10,10', '런지 10,10', '런지 10,10'], '답한 대목을 바로 다음 구간의 문장이나 받아쓴 글에 없는 문장으로 적어도 다시 묻거나 알리지 않는다');
  eq(await rule({ tx: BT, cards: [card], rounds: [[L1, b1], 'use:런지', [L1, b2]] }), ['런지 10,10 +15', '런지 10,10,15', '런지 10,10,15'], '더한 뒤에도 같다');
  eq(await last({ rounds: [[L1, L2b, Object.assign({}, L2b)]] }), '런지? 10,10,15', '한 답에 같은 대목이 두 줄로 와도 세트를 한 번만 센다');
  eq(await rule({ cards: [card], rounds: [[L1, L2b], [L1, Object.assign(row('워킹 런지', '런지', LG2, 2, 15), { status: 'mentioned' })]] }), ['런지 10,10 +15', '런지 10,10 +15 | (워킹 런지 15 ~런지)'], '다음 답이 그 대목을 이름만 나온 다른 운동으로 읽어도 묻던 것은 남는다');
  eq(await rule({ cards: [card], rounds: [[L1, L2b], [L1, Object.assign({}, L2b, { confidence: 'low' })]] }), ['런지 10,10 +15', '런지 10,10 +15'], '묻고 있는 대목이 다음 답에서 확실하지 않다고 와도 묻던 것은 남고, 같은 것을 따로 알리지 않는다');
  eq(await rule({ cards: [mine], rounds: [[L1, L2b], 'ok:런지'] }), ['런지? 10,10 +15', '런지 10,10 +15'], '맞음을 눌러도 세트를 더할지는 따로 묻는다');
  const RL = '런지는 열두 개씩 두 세트 했습니다', rl = row('런지', '런지', RL, 0, [12, 12]), rs = { recap: { t: RL + '.', at: now, h: [] } }, UN = '런지를 10회로 적었는데 15회로 들린 곳이 있습니다';
  eq(await rule({ cards: [card], s: rs, rounds: [[L1, L2b, rl], 'use:런지'] }), ['런지 10,10 =12,12 +15', '런지 10,10,15 =12,12'], '세트를 더해도, 말로 고친 숫자를 묻던 것은 남는다');
  // 카드의 숫자를 손으로 고치면 말로 고친 숫자는 묻지 않고, 세트를 더할지는 이어서 묻는다: 카드에서도 그 칸만 빠진다
  await rule({ cards: [card], s: rs, rounds: [[L1, L2b, rl]] }); await t.go('#/'); await t.go('#/review/h10'); const boxes = () => page.evaluate(() => [...document.querySelectorAll('#entries .ex .say .say-t')].map((x) => x.textContent)); eq(await boxes(), ['말로 정리한 숫자와 다릅니다', '녹음의 다른 부분에서 한 번 더 나왔습니다']);
  await page.locator('#entries .ex details.need-ed > summary').first().click(); await t.sleep(400); await page.locator('#entries [data-inp="setr"][data-i="1"]').first().fill('8'); await t.sleep(400); eq([await boxes(), /기록 ?10회, 8회/.test((await t.text('#entries .ex .say')).replace(/\s+/g, ' '))], [['녹음의 다른 부분에서 한 번 더 나왔습니다'], true]);
  // 아이폰은 숫자 칸에 커서를 둔 채 단추가 눌린다: 적던 숫자가 그 단추로 옮겨 온 다른 세트를 덮어쓰지 않는다
  await page.evaluate(() => { document.activeElement.blur(); const e = window.NG.M.session('h10').entries[0]; delete e.say; e.sets = [10, 10, null, null].map((r) => ({ w: null, r, done: r != null })); }); await t.go('#/'); await t.go('#/review/h10'); if (!(await page.locator('#entries .ex details.need-ed').first().evaluate((x) => x.open))) { await page.locator('#entries .ex details.need-ed > summary').first().click(); await t.sleep(400); }
  { const i = page.locator('#entries [data-inp="setr"][data-i="3"]').first(); await i.click(); await page.keyboard.type('8'); await t.sleep(300); await page.locator('#entries [data-act="againUse"]').first().evaluate((b) => b.click()); await t.sleep(500); eq((await t.s('h10')).entries[0].sets.map((x) => x.r), [10, 10, 8, 15]); }
  eq(await rule({ cards: [card], s: rs, rounds: [[L1, rl], 'say:런지', [L1, L2b, rl]] }), ['런지 10,10 =12,12', '런지 12,12', '런지 12,12 +15'], '말한 대로 바꾼 뒤에도 녹음의 자리를 기억해, 다른 대목에서 더 한 세트를 묻는다');
  eq([await last({ cards: [card], unc: [UN], rounds: [[L1, L2b]] }), await last({ cards: [card], unc: [UN], rounds: [[L1, L2b], 'keep:런지'] })], [UN, '런지 10,10'], '같은 것을 확인해 달라던 줄은 답하면 함께 끝난다');
  eq(await rule({ cards: [card, C('스쿼트', '스쿼트', SQ, [10])], rounds: [[L1, L2b, S1, S2b], 'keep:런지,스쿼트'] }), ['런지 10,10 +15 | 스쿼트 10 +20', '런지 10,10 | 스쿼트 10 +20'], '두 번 톡톡 눌러도 밑에서 올라온 다음 물음까지 답하지 않는다');
});
