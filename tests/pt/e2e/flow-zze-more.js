#!/usr/bin/env node
/* ZZE) 다시 정리했을 때 이미 있는 운동이 녹음의 다른 대목에서 한 번 더 나오면: 스스로 더하지 않고 카드에서 묻는다(세트 더하기 · 기록 그대로 두기) ·
 *      답한 대목은 다시 묻지 않고, 답하지 않은 물음은 다음 정리까지 이어진다 · 확정할 때도 묻는다 ·
 *      아님이라고 한 짐작과 고친 이름은 그 대목에만 걸린다: 다른 대목에서 제 이름으로 부른 운동은 빠지지 않는다 · 한 대목이 두 이름으로 남으면 어느 카드인지 적는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zze-more', '다시 정리해도 운동과 세트가 말없이 빠지거나 두 번 적히지 않는다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY;
  const LG = '런지 맨몸으로 열 개씩 두 세트 할게요', LG2 = '아까 하던 런지 한 번 더 열다섯 개 갈게요', SQ = '스쿼트 열 개 할게요', SQ2 = '스쿼트 한 번 더 스무 개 갈게요', LV = '레버 파인드 스쿼트 열다섯 개 갈게요', MB = '메디신볼 와이드 스쿼트 열두 개 할게요', MC = '마운틴 클라이머 열 개 갈게요', MC2 = '마운틴 클라이머로 삼십 초 갈게요';
  const TX = [LG + '. 무릎이 발끝을 넘지 않게 하시고 하나 둘 셋. ' + SQ + '. 가슴 펴시고 하나 둘 셋.', MC + '. 배에 힘 주시고요. ' + LV + '. 공은 가슴 앞에 두시고 하나 둘 셋.', LG2 + '. 하나 둘 셋 좋아요. ' + SQ2 + '. 뒤꿈치로 미세요. ' + MC2 + '. ' + MB + '. 물 드시고 쉴게요.'];
  const ids = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10'], ss = ids.map((id, i) => D.session17(id, 'm_b', now - (i + 2) * 5 * 3600000, { status: 'draft', no: null, aiState: '', planState: '', entries: [], next: { focus: '', items: [], by: 'rule' }, tx: TX.map((x, k) => ({ q: k + 1, at: k * 180000, t: x })), seq: 3, sttOk: 3 }));
  ss.forEach((s) => { s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; });
  await t.seed({ settings: D.SETTINGS17, sessions: ss, members: [D.member17('m_b', '오나래', { consent: D.consent(6, at) })], ledger: [D.added('m_b', 20, at)].concat(ss.map((s) => D.usedBy(s))) });
  const row = (name, said, quote, seg, reps, o) => Object.assign({ name, part: /클라이머/.test(name) ? '코어' : '하체', status: 'done', said_as: said, quote, seg, unit: (o || {}).unit || 'rep', sets: [].concat(reps).map((r) => ({ w: null, r })), confidence: 'high', feedback_well: '', feedback_fix: '', cues: [] }, (o || {}).conf ? { confidence: o.conf } : {});
  // AI의 답(줄들)을 앱의 관문과 정리에 그대로 넣는다. 서버에 묻는 자리만 바꿔 둔다
  await page.evaluate(() => { const N = window.NG; window.__no = []; N.AI.plan = async () => { throw new Error('no'); }; N.AI.organize = async (i, at, no) => { window.__no.push(i.rejected); return Object.assign(N.L.gateAi({ transcript_quality: 'good', quality_note: '', exercises: window.__ex, summary: [], next_said: [], uncertain: [] }, N.AI.gateCtx(i, at, no)), { model: 'm', mode: 'v2' }); }; });
  const org = async (id, ex) => { await page.evaluate(async ([id, ex]) => { window.__ex = ex; await window.NG._t.organize(id); }, [id, ex]); await t.sleep(250); };
  const said = async (id) => { const s = await t.s(id); return s.entries.map((e) => e.name + (e.need ? '?' : '') + ' ' + e.sets.map((x) => x.r).join(',') + (e.say ? ' +' + e.say.sets.map((x) => x.r).join(',') : '')).concat(((s.ai2 || {}).suspects || []).map((x) => '(' + x.name + ' ' + x.sets.map((y) => y.r).join(',') + ')')); };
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
  await t.go('#/'); await t.go('#/review/h2'); await org('h2', [L1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await org('h2', [L1, L2]); await clear(); await say.locator('[data-act="sayKeep"]').click(); await t.sleep(400);
  ok(/런지 기록을 그대로 두었습니다\. 같은 부분은 다시 묻지 않습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); eq(await said('h2'), ['런지 10,10']); await org('h2', [L1, L2]); eq([await said('h2'), await say.count()], [['런지 10,10'], 0]);

  step('세트 더하기: 세트와 근거 문장이 함께 들어가고, 다시 정리해도 또 더하지 않는다');
  await t.go('#/'); await t.go('#/review/h3'); await org('h3', [L1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await org('h3', [L1, L2]); await clear(); await say.locator('[data-act="sayUse"]').click(); await t.sleep(400);
  ok(/런지 기록에 세트를 더했습니다/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); eq([await said('h3'), (await t.s('h3')).entries[0].sets.map((x) => x.done), (await t.s('h3')).entries[0].ai.more.map((x) => x.q)], [['런지 10,10,15'], [true, true, true], [LG2]]);
  ok((await t.text('#entries')).indexOf('그 밖의 근거: “' + LG2 + '”') >= 0, '근거 문장', (await t.text('#entries')).slice(0, 600)); await org('h3', [L1, L2]); eq([await said('h3'), await say.count()], [['런지 10,10,15'], 0]);

  step('답하지 않고 확정을 누르면 묻는다. 고른 숫자가 회원에게 나간다');
  await t.go('#/'); await t.go('#/review/h4'); await org('h4', [L1, S1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500); await org('h4', [L1, L2, S1]); eq(await said('h4'), ['런지 10,10 +15', '스쿼트 10']);
  await t.act('finalize').click(); await t.sheet(/녹음에서 한 번 더 나온 운동 1개가 있습니다/); eq(await btns(), ['세트를 더하고 확정*', '기록 그대로 확정', '돌아가서 확인']); ok(/세트를 더할지 골라 주세요\. 고른 숫자가 회원에게 나갑니다/.test(await t.text('#sheet-root')) && (await t.text('#sheet-root')).indexOf(LG2) >= 0, '묻는 창', await t.text('#sheet-root')); await t.shot('3-gate');
  await t.sleep(500); await sheetAct('finSayUse').click(); await t.wait(() => window.NG.M.session('h4').status === 'done', null, 9000, '확정'); eq((await t.payload('h4')).ex.map((e) => [e[0], e[2]]), [['런지', '10회, 10회, 15회'], ['스쿼트', '10회 × 1세트']]);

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
  await t.act('finalize').click(); await t.sleep(600); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/같은 대목이 사이드 런지 카드에도 있습니다/.test(x) && /다른 카드와 같은 대목인 운동은 추가해도 바로 확정하지 않고 하나씩 다시 묻습니다/.test(x), '묻는 창', x.slice(0, 700)); }
  await sheetAct('finSusAdd').click(); await t.sleep(700); eq([(await t.s('h7')).status, (await said('h7')).filter((x) => /프론트/.test(x))], ['draft', ['프론트 런지? 15']]);

  step('말로 정리하며 고친 숫자를 먼저 묻고, 한 번 더 나온 세트와 함께 있으면 창의 말이 둘 다에 맞는다. 고친 뒤에도 녹음의 자리를 기억한다');
  await t.go('#/'); await t.go('#/review/h8'); await org('h8', [L1, S1]); await t.answer('런지', 'aiOk'); await t.sleep(500); await t.answer('스쿼트', 'aiOk'); await t.sleep(500);
  const RC = '스쿼트는 열두 개씩 세 세트 했습니다'; await page.evaluate((x) => { window.NG.M.session('h8').recap = { t: x + '.', at: Date.now(), h: [] }; }, RC); const R0 = row('스쿼트', '스쿼트', RC, 0, [12, 12, 12]);
  await org('h8', [L1, L2, R0, S2]); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 10 +12,12,12'], '스쿼트는 말한 숫자를 먼저 묻는다'); await org('h8', [L1, L2, R0, S2]); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 10 +12,12,12'], '답하지 않고 다시 정리해도 말한 숫자를 먼저 묻는다'); await t.act('finalize').click(); await t.sheet(/기록과 다르게 들린 운동 2개가 있습니다/);
  eq(await btns(), ['들린 대로 고치고 확정*', '기록 그대로 확정', '돌아가서 확인']); { const x = (await t.text('#sheet-root')).replace(/\s+/g, ' '); ok(/더하면: 10회, 10회, 15회/.test(x) && /말한 숫자: 12회 × 3세트/.test(x) && /어느 쪽이 맞는지 골라 주세요/.test(x), '묻는 창', x.slice(0, 700)); }
  await t.sleep(500); await sheetAct('finSayBack').click(); await t.sleep(500); await t.answer('스쿼트', 'sayUse'); await t.sleep(500); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 12,12,12']); await org('h8', [L1, L2, R0, S1]); eq(await said('h8'), ['런지 10,10 +15', '스쿼트 12,12,12'], '처음 녹음에서 들은 자리를 한 번 더 한 것으로 묻지 않는다');

  step('이름을 고친 카드: 말로 정리하며 예전 이름으로 불러도 그 카드이고, 그 카드마저 뺐으면 예전 이름도 다시 나오지 않는다');
  await t.go('#/'); await t.go('#/review/h9'); await org('h9', [S1]); await t.answer('스쿼트', 'renameEx'); await page.fill('#rn-name', '와이드 스쿼트'); await sheetAct('renameSave').click(); await t.sleep(500); await t.answer('와이드 스쿼트', 'aiOk'); await t.sleep(500);
  const RD = '스쿼트 열 개 했습니다'; await page.evaluate((x) => { window.NG.M.session('h9').recap = { t: x + '.', at: Date.now(), h: [] }; }, RD); await org('h9', [S1, row('스쿼트', '스쿼트', RD, 0, 10)]); eq(await said('h9'), ['와이드 스쿼트 10']);
  await page.evaluate(() => { const s = window.NG.M.session('h9'); s.recap = null; s.entries[0].need = true; s.entries[0].sets.forEach((x) => { x.done = false; }); }); await t.go('#/'); await t.go('#/review/h9'); await t.answer('와이드 스쿼트', 'aiNo'); await t.sleep(500);
  if (await page.locator('#sheet-root .btn').count()) { await page.locator('#sheet-root .btn.primary, #sheet-root .btn.danger').first().click(); await t.sleep(500); } eq(await said('h9'), []); await org('h9', [S1, S2]); eq(await said('h9'), []);

  step('이번 답의 줄이 어느 카드의 것인지 가리는 규칙들: 하지 않은 카드가 늘지 않고, 한 세트가 말없이 사라지거나 두 번 적히지 않는다');
  // cards = 전부터 있던 카드(need: 확인 전, touched: 손댄 것, ren: 고치기 전 이름), rounds = 차례로 온 답(문자열이면 그 카드를 아님으로 뺀 것). 돌려주는 값: 답마다의 모습과 마지막 알림
  await t.go('#/'); const LG3 = '아까 하던 런지 한 번 더 열 개 갈게요', LV2 = '레버 파인드 스쿼트 한 번 더 열 개 갈게요', DS = '디스코 스쿼트 열 개 할게요', C = (name, said, q, r, o) => Object.assign({ name, r, ai: { q, seg: 1, said, conf: 'high' } }, o), G2 = (q, seg, r) => row('메디신볼 와이드 스쿼트', '레버 파인드 스쿼트', q, seg, r, { conf: 'medium' });
  const rule = (o) => page.evaluate((o) => {
    const N = window.NG, U = N.U, s = N.M.session('h10'); Object.assign(s, { entries: [], ai2: null, aiNo: {}, susAsk: {}, edited: {}, recap: null, uncertain: [], tx: o.tx.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })) }, o.s);
    s.entries = o.cards.map((c, i) => Object.assign({ id: 'c' + i, name: c.name, part: '하체', unit: 'rep', src: 'ai', sets: c.r.map((r) => ({ w: null, r, done: !c.need })), ai: c.ai }, c.need ? { need: true, aiNew: true } : {}, c.touched ? { touched: true } : {}, c.ren ? { ren: c.ren } : {}));
    const show = () => s.entries.map((e) => e.name + (e.need ? '?' : '') + ' ' + e.sets.map((x) => x.r).join(',') + (e.say ? ' +' + e.say.sets.map((x) => x.r).join(',') : '')).concat(((s.ai2 || {}).suspects || []).map((x) => '(' + x.name + ' ' + x.sets.map((y) => y.r).join(',') + ')')).join(' | ');
    const l = o.rounds.map((ex) => {
      if (typeof ex === 'string') { const e = s.entries.filter((x) => x.name === ex)[0]; s.entries = s.entries.filter((x) => x !== e); s.aiNo[U.norm(ex)] = e.ai.said; return show(); }
      N._t.applyAi(s, N.L.gateAi({ transcript_quality: 'good', quality_note: '', exercises: ex, summary: [], next_said: [], uncertain: [] }, N.AI.gateCtx(N._t.organizeInput(s), s.startAt, N._t.noWhy(s)))); return show();
    });
    return l.concat((s.ai2.uncertain || []).filter((x) => /녹음의 다른 부분/.test(x)).map((x) => x.split('도 ')[0]));
  }, Object.assign({ tx: [LG + '. 하나 둘 셋. ' + SQ + '.', LG2 + '. 하나 둘 셋. ' + SQ2 + '.', LG3 + '. 좋아요.'], s: {} }, o));
  const L2b = Object.assign({}, L2, { seg: 2 }), S2b = Object.assign({}, S2, { seg: 2 }), L3 = row('런지', '런지', LG3, 3, 10), SD = row('사이드 런지', '런지', LG, 1, [10, 10]), card = C('런지', '런지', LG, [10, 10]), mine = Object.assign({ need: 1, touched: 1 }, card);
  eq(await rule({ cards: [card], rounds: [[SD, L2b]] }), ['런지 10,10 +15'], '카드의 자리를 다른 이름으로 적은 답: 카드를 하나 더 만들지 않는다');
  eq(await rule({ cards: [card], rounds: [[SD, L3]] }), ['런지 10,10 +10'], '그 줄이 카드의 세트를 쓴다: 숫자가 같은 다른 대목은 한 번 더 한 것이다');
  eq(await rule({ cards: [card], rounds: [[row('런지', '런지', '런지 옆으로 서서 하겠습니다', 1, 10), SD]] }), ['런지 10,10 | 사이드 런지? 10,10'], '카드의 이름이 어느 자리인지 모르게 적혔으면, 같은 자리의 다른 이름은 따로 묻는다');
  eq(await rule({ cards: [C('사이드 런지', '런지', LG, [10, 10])], rounds: [[L1, L2b]] }), ['사이드 런지 10,10 | 런지? 15'], '한 카드로 모아 온 줄 가운데 이미 있는 카드의 것은 덜어 낸다');
  eq(await rule({ cards: [mine], rounds: [[L1, L2b]] }), ['런지? 10,10 +15'], '손대고 아직 확인하지 않은 카드에도 묻는다');
  eq(await rule({ cards: [mine], rounds: [[Object.assign({}, L2b, { confidence: 'low' })]] }), ['런지? 10,10', '런지는 녹음의 다른 부분에 15회 × 1세트로'], '확실하지 않은 줄은 알리기만 한다');
  { const V = [LV + '. 하나 둘 셋.', LV2 + '. 하나 둘 셋.'], c = C('고블릿 스쿼트', '레버 파인드 스쿼트', LV, [15], { ren: '메디신볼 와이드 스쿼트' });
    eq(await rule({ tx: V, cards: [c], s: { aiNo: { 메디신볼와이드스쿼트: 2 } }, rounds: [[G2(LV, 1, 15), G2(LV2, 2, 10)]] }), ['고블릿 스쿼트 15 +10'], '이름을 고친 짐작을 같은 말에서 또 짐작했다: 고친 카드에서 묻는다'); }
  eq(await rule({ tx: [DS + '. 하나 둘 셋.', SQ2 + '. 하나 둘 셋.'], cards: [C('와이드 스쿼트', '디스코 스쿼트', DS, [10], { ren: '스쿼트' })], s: { aiNo: { 스쿼트: 2 } }, rounds: [[S2b], '와이드 스쿼트', [S2b]] }), ['와이드 스쿼트 10 | 스쿼트? 20', '스쿼트? 20', '스쿼트? 20'], '예전 이름의 운동을 따로 했으면, 이름을 고친 카드를 나중에 빼도 남는다');
  eq(await rule({ cards: [], s: { aiNo: { 스쿼트: 2 }, ai2: { suspects: [{ name: '스쿼트', part: '하체', why: '확실하지 않음', q: SQ2, seg: 2, said: '스쿼트', unit: 'rep', sets: [{ w: null, r: 20 }], fb: null }] } }, rounds: [[L1]] }), ['런지? 10,10'], '이름을 고친 카드마저 뺐으면 예전 이름도 이어 묻지 않는다');
});
