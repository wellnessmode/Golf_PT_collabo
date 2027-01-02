#!/usr/bin/env node
/* ZZD) 이름이 심하게 잘못 들린 운동: 횟수까지 말하며 시킨 것은 "오늘 한 운동"에 순서대로 올라오고, 이름은 AI가 짐작한 것이라고 카드에 적힌다 ·
 *      한꺼번에 넘기는 단추("모두 맞음", "모두 맞음으로 확정")로는 넘어가지 않고 카드에서 하나씩 누른다 · 횟수를 말하지 않은 말은 확인이 필요한 항목에 남는다 ·
 *      요약은 카드의 이름을 따라간다(힙 브릿지로 적은 답도 글루트 브릿지) · 들린 말은 남아 다음부터 알아듣는 데 쓰인다 */
'use strict';
const D = require('./data');
require('./lib').flow('zzd-guess', '이름을 짐작한 운동은 하나씩 확인한다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY;
  const TX = ['프리치 열다섯 개씩 두 세트 하겠습니다. 엉덩이가 저번보다 훨씬 높이 올라가요. 이번에는 레버 파인드 스쿼트 하겠습니다. 공을 가슴 앞에 안고 열다섯 개씩 세 세트 갈게요.', '런지 맨몸으로 10개씩 두 세트 할게요. 정리 운동은 목 옆으로 당기고 반대쪽도요. 아까 하던 빅토리아 스탭 열두 개만 더 할까요.'];
  const n = (r, k, w) => Array.from({ length: k }, () => ({ w: w == null ? null : w, r }));
  const AI = D.organize({ exercises: [
    D.ex({ name: '힙 브릿지', part: '하체', said_as: '프리치', quote: '프리치 열다섯 개씩 두 세트 하겠습니다', seg: 1, sets: n(15, 2), well: '힙 브릿지에서 엉덩이가 훨씬 높이 올라갔습니다.' }),
    D.ex({ name: '메디신볼 와이드 스쿼트', part: '하체', said_as: '레버 파인드 스쿼트', quote: '이번에는 레버 파인드 스쿼트 하겠습니다', seg: 1, confidence: 'medium', sets: n(15, 3), cues: ['공을 가슴 앞에 안기'] }),
    D.ex({ name: '런지', part: '하체', said_as: '런지', quote: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, sets: n(10, 2) }),
    D.ex({ name: '목 스트레칭', part: '교정', said_as: '목 옆으로 당기고', quote: '정리 운동은 목 옆으로 당기고', seg: 2, confidence: 'medium' }),
    D.ex({ name: '빅토리 스텝', part: '하체', said_as: '빅토리아 스탭', quote: '아까 하던 빅토리아 스탭 열두 개만 더 할까요', seg: 2, confidence: 'low', sets: n(12, 1) })],
  summary: [{ text: '힙 브릿지를 15회씩 2세트 했습니다.', about: ['힙 브릿지'] }, { text: '메디신볼 와이드 스쿼트를 15회씩 3세트 했습니다.', about: ['메디신볼 와이드 스쿼트'] }, { text: '런지를 10회씩 2세트 했습니다.', about: ['런지'] }],
  uncertain: ["받아쓴 글에 '프리치'로 적힌 운동을 힙 브릿지로 적었습니다."] });
  // 모두 확인 전인 검토 중 일지 하나: 확정 창에서 고르는 것을 본다
  const need = (id, name, seg, q, r, k, o) => D.entry17(name, '하체', Array.from({ length: k }, () => [null, r]), { id, src: 'ai', need: true, aiNew: true, touched: false, fb: { w: '', f: '', c: [] }, ai: Object.assign({ q, seg, conf: 'high', said: name }, o) });
  const g2 = D.session17('g2', 'm_b', now - 5 * 3600000, { status: 'draft', no: null, planState: '', next: { focus: '', items: [], by: 'rule' }, tx: TX.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })), seq: 2, sttOk: 2, aiTx: 2, ai2: { v: 2, q: 'good', sum: [], coach: [], hw: [], hl: [], cond: '', said: [], uncertain: [], suspects: [], seen: [] },
    entries: [need('x1', '글루트 브릿지', 1, '프리치 열다섯 개씩 두 세트 하겠습니다', 15, 2, { said: '프리치' }), need('x2', '메디신볼 와이드 스쿼트', 1, '이번에는 레버 파인드 스쿼트 하겠습니다', 15, 3, { said: '레버 파인드 스쿼트', guess: 1 }), need('x3', '런지', 2, '런지 맨몸으로 10개씩 두 세트 할게요', 10, 2)] });
  g2.confirm = { m: 'trainer', at: g2.endAt, by: '박트레이너', consentAt: null, sig: null };
  const g3 = D.session17('g3', 'm_b', now - 3 * 3600000, { status: 'draft', no: null, aiState: '', confirm: g2.confirm, next: { focus: '', items: [], by: 'rule' } });
  const g0 = D.session17('g0', 'm_b', now - 9 * D.DAY, { entries: [D.entry17('고관절 돌리기', '하체', [[null, 12], [null, 12]])] });
  await t.seed({ settings: D.SETTINGS17, sessions: [g0, g2, g3], members: [D.member17('m_b', '이회원', { consent: D.consent(6, at) })], ledger: [D.added('m_b', 20, at), D.usedBy(g0), D.usedBy(g2), D.usedBy(g3)] });
  const cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : '')), card = (name) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) });
  const sheetAct = (a) => page.locator('#sheet-root [data-act="' + a + '"]').first(), text = async (l) => (await l.textContent()).replace(/\s+/g, ' ').trim(), GUESS = '“레버 파인드 스쿼트”라고 들려 이름은 AI가 동작을 보고 짐작했습니다.';

  step('수업을 끝내면: 잘못 들린 두 운동도 순서대로 카드에 있고, 짐작한 이름에는 들린 말이 적혀 있다');
  await t.fastSegments(); t.script.stt = TX.map((x) => ({ dur: 10, turns: [{ sp: 0, t: x }] })); t.script.sttDefault = { dur: 5, turns: [{ sp: 0, t: '수고하셨습니다.' }] }; t.secrets.texts = TX;
  t.script.organize = [{ json: AI }]; t.script.plan = [{ json: D.PLAN }];
  const sid = await t.startLesson('m_b'); await t.wait((id) => (window.NG.M.session(id).tx || []).length >= 2, sid, 40000, '두 구간 받아쓰기'); await t.endLesson(); await t.waitAi(sid, 'ok', 40000); await t.waitPlan(sid); await t.sleep(300);
  eq(await cards(), ['글루트 브릿지?', '메디신볼 와이드 스쿼트?', '런지?'], '카드'); eq((await t.s(sid)).ai2.suspects.map((x) => x.name), ['목 스트레칭', '빅토리 스텝'], '횟수를 말하지 않은 말과 확신이 낮은 것은 확인이 필요한 항목에');
  eq([await text(card('메디신볼 와이드 스쿼트').locator('.need-tag')), await text(card('메디신볼 와이드 스쿼트').locator('.need-heard')), await text(card('런지').locator('.need-tag')), await page.locator('.need-heard').count()], ['음성에서 찾음 · 이름 확인 필요', GUESS, '음성에서 찾음 · 확인 필요', 1]);
  ok(/프리치’로 적힌 운동을 글루트 브릿지로|'프리치'로 적힌 운동을 글루트 브릿지로/.test(await t.text('#app')) && !/힙 브릿지/.test(await t.text('#app')), '글도 카드의 이름을 따라간다'); await card('메디신볼 와이드 스쿼트').scrollIntoViewIfNeeded(); await t.shot('1-cards');
  eq(await page.evaluate(() => [true, false].map((need) => window.NG.V.guess({ need, ai: { guess: 1, said: '레버 파인드 스쿼트' } }))), [GUESS, ''], '확인하고 나면 짐작했다는 말은 보이지 않는다');
  eq(await page.locator('.need-heard').evaluate((p) => [getComputedStyle(p).color, getComputedStyle(document.body).color].map((c) => c.replace(/\s/g, ''))).then((c) => c[0] === c[1]), true, '그 문장은 본문과 같은 색이라 어두운 바탕에서 읽힌다');

  step('모두 맞음: 이름을 짐작한 운동은 남기고 알려 준다. 남은 것이 그것뿐이면 단추도 없다');
  ok(/확인이 필요한 운동 3개.*이름을 AI가 짐작한 1개는 카드에서 이름을 보고 하나씩 눌러 주세요/.test(await t.text('.undone.need')), '안내', await t.text('.undone.need')); await t.act('aiOkAll').click(); await t.sleep(300);
  ok(/운동 2개를 맞음으로 확인했습니다\. 이름을 AI가 짐작한 운동 1개는 카드에서 이름을 보고 맞음을 눌러 주세요/.test(await t.text('#toast-root')), '알림', await t.text('#toast-root')); eq(await cards(), ['글루트 브릿지', '메디신볼 와이드 스쿼트?', '런지']);
  ok(/확인이 필요한 운동 1개.*짐작한 운동이니 카드에서 이름을 보고/.test(await t.text('.undone.need')), '안내', await t.text('.undone.need')); eq(await page.locator('[data-act="aiOkAll"]').count(), 0, '모두 맞음 단추'); await t.shot('2-left');

  step('그대로 확정을 누르면 묻는 창에도 짐작한 까닭이 적혀 있다');
  const btns = () => page.evaluate(() => Array.from(document.querySelectorAll('#sheet-root .btn-col .btn')).map((b) => b.getAttribute('data-act') + (b.classList.contains('primary') ? '*' : ''))), ASK = '이름을 AI가 짐작한 운동 1개는 카드에서 이름을 보고 맞음을 눌러 주세요.';
  await t.act('finalize').click(); await t.sheet(/음성에서 찾은 운동 1개를 아직 확인하지 않았습니다/); { const x = await t.text('#sheet-root'); ok(x.indexOf(GUESS) >= 0 && x.indexOf(ASK) >= 0, '까닭', x); } eq(await btns(), ['needBack*', 'finDrop'], '모두 맞음으로 확정은 없다'); await t.shot('3-gate'); await sheetAct('needBack').click(); await t.sleep(500);

  step('이름 수정: 고친 이름으로 바뀌고 더는 짐작이 아니다. 들린 말은 남는다');
  await t.answer('메디신볼 와이드 스쿼트', 'renameEx'); await page.fill('#rn-name', '메디신볼 고블릿 스쿼트'); await sheetAct('renameSave').click(); await t.sleep(500);
  eq([await cards(), await page.locator('.need-heard').count(), await text(card('메디신볼 고블릿 스쿼트').locator('.need-tag'))], [['글루트 브릿지', '메디신볼 고블릿 스쿼트?', '런지'], 0, '음성에서 찾음 · 확인 필요']); await t.answer('메디신볼 고블릿 스쿼트', 'aiOk'); await t.sleep(400);

  step('확인이 필요한 항목에서 추가한 운동도 들린 말을 기억한다');
  await page.locator('[data-act="susAdd"][data-i="' + (await t.s(sid)).ai2.suspects.findIndex((x) => x.name === '빅토리 스텝') + '"]').click(); await t.sleep(400);
  eq((await t.s(sid)).entries.map((e) => [e.name, e.need || false, (e.ai || {}).said, (e.ai || {}).guess || 0, e.ren || '']), [['글루트 브릿지', false, '프리치', 0, ''], ['메디신볼 고블릿 스쿼트', false, '레버 파인드 스쿼트', 0, '메디신볼 와이드 스쿼트'], ['런지', false, '런지', 0, ''], ['빅토리 스텝', false, '빅토리아 스탭', 0, '']]);

  step('확정: 회원에게는 확인한 이름만 나가고, 짐작했다는 말은 나가지 않는다. 고친 이름은 센터의 이름이 된다');
  await t.act('finalize').click(); await t.sleep(500); if (await page.locator('[data-act="finSusSkip"]').count()) { await sheetAct('finSusSkip').click(); await t.sleep(400); } await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 9000, '확정');
  { const p = await t.payload(sid), x = JSON.stringify(p); eq(p.ex.map((e) => e[0]), ['글루트 브릿지', '메디신볼 고블릿 스쿼트', '런지', '빅토리 스텝']); ok(!/짐작|레버 파인드|프리치|힙 브릿지|와이드/.test(x) && /글루트 브릿지를 15회씩 2세트 했습니다/.test(p.sm) && /메디신볼 고블릿 스쿼트를 15회씩 3세트/.test(p.sm), '회원에게 나가는 글', x.slice(0, 900)); }
  { const w = await page.evaluate(() => window.NG.L.learnNames(window.NG.S.sessions, [])); ok(JSON.stringify(w).indexOf('메디신볼 고블릿 스쿼트') > 0, '배운 이름', JSON.stringify(w)); }

  step('모두 맞음으로 확정: 이름을 들은 운동만 확인하고, 짐작한 것은 남겨 다시 묻는다. 앞세우는 단추는 돌아가서 확인이다');
  await t.go('#/review/g2'); await page.waitForSelector('#ai-card'); await t.sleep(400); eq(await cards(), ['글루트 브릿지?', '메디신볼 와이드 스쿼트?', '런지?']);
  await t.act('finalize').click(); await t.sheet(/음성에서 찾은 운동 3개를 아직 확인하지 않았습니다/); ok((await t.text('#sheet-root')).indexOf(ASK) >= 0, '안내', await t.text('#sheet-root')); eq(await btns(), ['needBack*', 'finDrop', 'finOkAll']); await t.shot('4-gate-all');
  await t.sleep(500); await sheetAct('finOkAll').click(); await t.sheet(/음성에서 찾은 운동 1개를 아직 확인하지 않았습니다/); eq([(await t.s('g2')).status, (await t.s('g2')).entries.map((e) => !!e.need), await btns()], ['draft', [false, true, false], ['needBack*', 'finDrop']]);
  await t.sleep(500); await sheetAct('needBack').click(); await t.sleep(500); eq(await cards(), ['글루트 브릿지', '메디신볼 와이드 스쿼트?', '런지']);
  await t.answer('메디신볼 와이드 스쿼트', 'aiOk'); await t.sleep(400); await t.act('finalize').click(); await t.wait(() => window.NG.M.session('g2').status === 'done', null, 9000, '확정'); eq((await t.payload('g2')).ex.map((e) => e[0]), ['글루트 브릿지', '메디신볼 와이드 스쿼트', '런지']);

  step('운동 추가: 지난번에 다른 이름으로 적은 같은 운동의 기록을 불러온다');
  await t.go('#/review/g3'); await t.act('addEx').first().click(); await page.waitForSelector('#sheet-root [data-inp="exq"]'); eq((await page.evaluate(() => [...document.querySelectorAll('#exlist [data-act="exRecent"]')].map((b) => b.getAttribute('data-n')))).filter((n) => /브릿지/.test(n)), ['글루트 브릿지'], '최근에 한 운동');
  await page.fill('#sheet-root [data-inp="exq"]', '힙 브릿지'); await t.sleep(300); await page.locator('#exlist [data-act="exPick"][data-n="힙 브릿지"]').click(); await t.sleep(400);
  eq([(await t.s('g3')).entries.map((e) => [e.name, e.sets.map((x) => [x.w, x.r, x.done])]), /힙 브릿지 추가 · 지난번 기록을 불러왔습니다/.test(await t.text('#toast-root'))], [[['힙 브릿지', [[null, 15, false], [null, 15, false]]]], true]);
  await t.sleep(500); await t.act('addEx').first().click(); await page.waitForSelector('#sheet-root [data-inp="exq"]'); await page.fill('#sheet-root [data-inp="exq"]', '고관절 회전'); await t.sleep(300); await page.locator('#exlist [data-act="exPick"][data-n="고관절 회전"]').click(); await t.sleep(400);
  eq((await t.s('g3')).entries.map((e) => [e.name, e.sets.map((x) => x.r)])[1], ['고관절 회전', [12, 12]], '고관절 돌리기로 적어 둔 기록');

  // + = 확인이 필요한 항목에서 묻는 것, ~ = 겹칠 수 있다고 적는 카드
  step('다시 정리: 한 문장에서 같은 말로 부른 두 운동은 저마다 카드가 된다. 확인한 카드를 어느 쪽이 잇는지 알 수 없으면 둘 다 겹칠 수 있는 운동으로 묻는다');
  eq(await page.evaluate(() => { const N = window.NG, ai = { q: '스쿼트 와이드로 열 개 하고 내로우로 열 개 할게요', seg: 1, conf: 'high', said: '스쿼트' }, fb = () => ({ w: '', f: '', c: [] });
    const run = (card, names, ren) => { const s = { id: 'zz', memberId: 'm_b', status: 'draft', tx: [], entries: [{ id: 'c', name: card, ren, part: '하체', unit: 'rep', src: 'ai', sets: [{ w: null, r: 10, done: true }], ai: Object.assign({}, ai), fb: fb() }] };
      N._t.applyAi(s, { exercises: names.map((x) => [].concat(x)).map(([name, q]) => ({ name, part: '하체', unit: 'rep', sets: [{ w: null, r: 10 }], ai: Object.assign({}, ai, q ? { q } : {}), fb: fb() })) }); return s.entries.map((e) => e.name + (e.need ? '?' : '')).concat(s.ai2.suspects.map((x) => '+' + x.name + ' ~' + (x.twin || x.one || ''))); };
    return [run('와이드 스쿼트', ['와이드 스쿼트', '내로우 스쿼트']), run('와이드 스쿼트', ['내로우 스쿼트', '와이드 스쿼트']), run('스쿼트', ['와이드 스쿼트', '내로우 스쿼트']), run('와이드 스쿼트', ['메디신볼 와이드 스쿼트']),
      run('내로우 스쿼트', [['스쿼트', '스쿼트 한 번 더 열 개 갈게요'], '와이드 스쿼트'], '스쿼트')]; }),   // 이름을 고친 카드를 고치기 전 이름의 답이 이었으면, 같은 말로 부른 다음 운동은 따로 묻는다
    [['와이드 스쿼트', '내로우 스쿼트?'], ['내로우 스쿼트?', '와이드 스쿼트'], ['스쿼트', '+와이드 스쿼트 ~스쿼트', '+내로우 스쿼트 ~스쿼트'], ['와이드 스쿼트'], ['내로우 스쿼트', '+와이드 스쿼트 ~내로우 스쿼트']]);

  step('다시 정리를 처음부터 끝까지: 첫 답 → 맞음 → 둘째 답. 확인한 운동은 두 장이 되지 않고, 새로 나온 다른 운동은 사라지지 않는다');
  // ~ = 이름을 짐작한 카드, ? = 확인을 기다리는 카드, + = 확인이 필요한 항목에 남은 것
  const again = (list) => page.evaluate(async (list) => {
    const N = window.NG, S = N.S, had = [N.AI.organize, N.AI.plan], out = []; N.AI.plan = async () => { throw new Error('no'); };
    const show = (s) => s.entries.map((e) => e.name + (e.need ? '?' : '') + (e.ai && e.ai.guess ? '~' : '')).concat(((s.ai2 && s.ai2.suspects) || []).map((x) => '+' + x.name + (x.guess ? '~' : '')));
    for (const c of list) {
      const id = 'zz' + out.length, ex = (a) => a.map((x) => ({ name: x[0], part: '하체', status: 'done', said_as: x[1], quote: x[2] || c.q, seg: 1, unit: 'rep', sets: Array.from({ length: x[4] || 1 }, () => ({ weight_kg: null, reps: x[3] || 10, seconds: null })), confidence: x[5] || 'high', feedback_well: '', feedback_fix: '', cues: [] })), seen = [];
      const g2 = S.sessions.filter((x) => x.id === 'g2')[0], s = { id, memberId: 'm_b', status: 'draft', startAt: g2.startAt, endAt: g2.endAt, entries: [], memos: [], snd: [], tx: [{ q: 1, at: 0, t: c.t }], seq: 1, sttOk: 1, aiState: '', confirm: g2.confirm, next: { focus: '', items: [], by: 'rule' }, updatedAt: Date.now() }; S.sessions.push(s);
      for (const a of c.a) {
        if (typeof a === 'string') { s.entries.filter((e) => e.name === a).forEach((e) => { e.need = false; e.aiNew = false; e.sets.forEach((x) => { x.done = true; }); }); continue; }
        N.AI.organize = async (i, at) => Object.assign(N.L.gateAi({ transcript_quality: 'good', quality_note: '', exercises: ex(a), summary: [], next_said: [], uncertain: [] }, { segs: i.segments, recap: i.recap, memos: i.memos, manual: (i.manual_entries || []).map((e) => e.name), record: i.manual_entries, rejected: i.rejected, healthOk: true, at }), { model: 'm', mode: 'v2' });
        await N._t.organize(id); seen.push(show(s));
      }
      out.push(seen); S.sessions.splice(S.sessions.indexOf(s), 1);
    }
    N.AI.organize = had[0]; N.AI.plan = had[1]; return out;
  }, list);
  const SQ = { t: '자 이제 스쿼트 할게요. 스쿼트 와이드로 열 개 하고 내로우로 열두 개 갈게요. 하나 둘 셋 좋아요. 물 드시고 쉴게요.', q: '스쿼트 와이드로 열 개 하고 내로우로 열두 개 갈게요' }, W = ['와이드 스쿼트', '스쿼트'], N2 = ['내로우 스쿼트', '스쿼트', '', 12];
  const LV = '자 이번에는 레버 파인드 스쿼트 하겠습니다. 공을 가슴 앞에 안고 열다섯 개씩 세 세트 갈게요. 하나 둘 셋 좋아요. 물 드시고 쉴게요.', H = '레버 파인드 스쿼트', far = (name, q, said) => [name, said || H, q, 15, 3, 'medium'], LQ = ['이번에는 레버 파인드 스쿼트 하겠습니다', '이번에는 레버 파인드 스쿼트 하겠습니다. 공을 가슴 앞에 안고 열다섯 개씩 세 세트 갈게요', '레버 파인드 스쿼트 하겠습니다. 공을 가슴 앞에 안고 열다섯 개씩 세 세트 갈게요', '파인드 스쿼트 하겠습니다. 공을 가슴 앞에 안고 열다섯 개씩 세 세트 갈게요'];
  const two = { t: '스쿼트 열다섯 개씩 두 세트 할게요. 무릎 벌리시고 하나 둘 셋. ' + LV }, sq = ['스쿼트', '스쿼트', '스쿼트 열다섯 개씩 두 세트 할게요', 15, 2], MW = '메디신볼 와이드 스쿼트';
  eq(await again([Object.assign({ a: [[W], W[0], [W, N2]] }, SQ), Object.assign({ a: [[W, N2], W[0], [W, N2]] }, SQ), Object.assign({ a: [[W], [N2, W]] }, SQ)]), [[['와이드 스쿼트?'], ['와이드 스쿼트', '내로우 스쿼트?']], [['와이드 스쿼트?', '내로우 스쿼트?'], ['와이드 스쿼트', '내로우 스쿼트?']], [['와이드 스쿼트?'], ['내로우 스쿼트?', '와이드 스쿼트?']]], '한 문장의 두 운동');
  eq(await again(LQ.map((q, i) => ({ t: LV, a: [[far(MW, LQ[0])], MW, [far('고블릿 스쿼트', q, i === 3 ? '파인드 스쿼트' : H)]] }))), LQ.map(() => [[MW + '?~'], [MW + '~']]), '확인한 운동을 다음 답이 다른 이름으로 짐작해도 한 장이다');
  eq(await again([Object.assign({ a: [[sq, far(MW, LQ[1])], [sq]] }, two)]), [[['스쿼트?', MW + '?~'], ['스쿼트?', '+' + MW + '~']]], '다음 답에서 빠진 운동은 짐작한 것이라는 표시와 함께 남는다');
});
