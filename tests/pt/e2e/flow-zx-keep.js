#!/usr/bin/env node
/* ZX) 이미 정한 것을 지키기: 맞음을 누른 운동의 차례는 다시 정리해도 바뀌지 않는다(시작하기 전에 계획에서 미리 넣어 둔 운동도 녹음에서 찾은 차례로 놓인다) ·
 *     나중에 찾은 운동과 손으로 넣어 두었다가 녹음에서 찾은 운동은 그 사이 제자리에 들어간다 · 확인 전 제안도 위로 옮기면 그 자리를 지킨다 · 다음 수업 초점만 적고 확정해도 앞 수업에서 저장해 둔 계획의 운동은 남는다 ·
 *     계획 줄을 넣었다가 도로 지운 것도 저장된 계획을 지우지 않는다 · 지난 일지를 나중에 확정해도 더 최근 수업의 계획을 덮지 않는다 · 이 수업에서 저장한 초점은 확정한 뒤에도 고치고 지울 수 있다 */
'use strict';
const D = require('./data');
require('./lib').flow('zx-keep', '확인한 차례와 저장된 계획 지키기', { mode: 'scribe' }, async (t) => {
  const { page, eq, ok, step } = t, now = Date.now(), at = now - 40 * D.DAY;
  const it = (name, part, w) => ({ name, part, unit: 'rep', sets: 3, reps: 12, w, note: '' });
  const plan = { focus: '하체와 등', by: 'ai', from: 'old', items: [it('스쿼트', '하체', 20), it('랫풀다운', '등', 30), it('힙 쓰러스트', '하체', 40)] };
  const les = (id, mid, h, o) => { const s = D.session17(id, mid, now - h * 3600000, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, tx: [], next: { focus: '', by: 'rule', items: [] } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const old = (id, mid) => les(id, mid, 90, { status: 'done', doneAt: now - 90 * 3600000, entries: [D.entry17('스쿼트', '하체', [[20, 12]])], next: plan });
  // 상담만 한 수업(한 운동이 없다)과 스쿼트를 한 수업
  const talk = les('talk', 'm_c', 5, { entries: [], summary: '상담만 했습니다.', edited: { summary: true } }), back = les('back', 'm_d', 5, { entries: [], summary: '상담만 했습니다.', edited: { summary: true } });
  const did = les('did', 'm_e', 5, { entries: [Object.assign(D.entry17('스쿼트', '하체', [[20, 12], [20, 12]]), { id: 'sq' })], summary: '스쿼트를 했습니다.', edited: { summary: true }, next: { focus: '', by: 'rule', items: [it('스쿼트', '하체', 20)] } });
  // 더 최근 수업(new)에서 계획을 세운 뒤에 지난 일지(late)를 확정한다. 최근 수업에서 초점만 적은 회원(late2)도 같다
  const row = { focus: '지난 일지의 초점', by: 'rule', items: [it('런지', '하체', null)] }, late = les('late', 'm_f', 30, { entries: [], summary: '상담만 했습니다.', edited: { summary: true, next: true }, next: row }), late2 = les('late2', 'm_g', 30, { entries: [], summary: '상담만 했습니다.', edited: { summary: true, next: true }, next: row });
  const ses = [old('old', 'm_b'), old('oldc', 'm_c'), old('oldd', 'm_d'), old('olde', 'm_e'), talk, back, did, old('oldg', 'm_g'), late, late2, les('new', 'm_f', 5, { status: 'done', doneAt: now, entries: [], next: plan }), les('new2', 'm_g', 5, { status: 'done', doneAt: now, entries: [] })], mem = (id, name, from) => D.member17(id, name, { consent: D.consent(5, at), nextPlan: Object.assign({}, plan, { from }) });
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.3' }), sessions: ses, members: [mem('m_b', '이회원', 'old'), mem('m_c', '박회원', 'oldc'), mem('m_d', '최회원', 'oldd'), mem('m_e', '정회원', 'olde'), mem('m_f', '김회원', 'new'), D.member17('m_g', '이회원', { consent: D.consent(5, at), nextPlan: Object.assign({}, plan, { from: 'oldg', fs: 'new2' }) })],
    ledger: ['m_b', 'm_c', 'm_d', 'm_e', 'm_f', 'm_g'].map((m) => D.added(m, 20, at)).concat(ses.map(D.usedBy)) });
  const cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : '')), member = (id) => page.evaluate((x) => { const p = window.NG.M.member(x).nextPlan; return p ? [p.focus, p.items.map((i) => i.name), p.from, p.fs || ''] : null; }, id);

  // ---------- 확인한 운동의 차례 ----------
  const TX = ['힙 쓰러스트 40킬로로 12개씩 세 세트 갈게요. 하나 둘 셋 넷.', '이번에는 스쿼트 20킬로로 12개씩 세 세트 갈게요. 하나 둘 셋 넷.', '가볍게 런지 12개씩 두 세트 갈게요. 하나 둘 셋.', '마지막으로 랫풀다운 30킬로로 12개씩 세 세트 갈게요. 하나 둘 셋 넷.'];
  const mk = (name, part, w, seg, n, q) => D.ex({ name, part, said_as: name, quote: q, seg, sets: Array.from({ length: n }, () => ({ w, r: 12 })) });
  const HIP = mk('힙 쓰러스트', '하체', 40, 1, 3, '힙 쓰러스트 40킬로로 12개씩 세 세트 갈게요'), SQ = mk('스쿼트', '하체', 20, 2, 3, '스쿼트 20킬로로 12개씩 세 세트 갈게요'), LUN = mk('런지', '하체', null, 3, 2, '런지 12개씩 두 세트 갈게요'), LAT = mk('랫풀다운', '등', 30, 4, 3, '랫풀다운 30킬로로 12개씩 세 세트 갈게요');
  const answer = (exs, more) => { t.script.organize = [{ json: D.organize(Object.assign({ exercises: exs }, more || {})) }]; t.script.plan = [{ json: D.PLAN }]; };
  step('수업을 시작하고 계획의 세 운동을 미리 넣어 둔다(하기 전이라 실제 차례와 다르다)');
  const sid = await page.evaluate(() => { const s = window.NG.M.startLesson('m_b'); location.hash = '#/lesson/' + s.id; return s.id; });
  await page.waitForSelector('#plan-ref summary'); await t.sleep(400); await page.locator('#plan-ref summary').click();
  for (const n of ['스쿼트', '랫풀다운', '힙 쓰러스트']) { await page.locator('#plan-ref [data-act="planPut"][data-n="' + n + '"]').click(); await t.sleep(500); }
  eq(await cards(), ['스쿼트', '랫풀다운', '힙 쓰러스트']);

  step('실제로는 힙 쓰러스트 → 스쿼트 → 런지 → 랫풀다운을 했고, 정리는 처음에 런지를 놓친다: 카드는 녹음에서 찾은 차례로 놓인다');
  await page.evaluate((a) => { const s = window.NG.M.session(a.sid); s.tx = a.TX.map((x, i) => ({ q: i + 1, at: [2, 12, 20, 28][i] * 60000, dur: 180000, t: x })); s.rec = true; s.seq = 4; s.sttOk = 4; window.NG.M.putSession(s); }, { sid, TX });
  answer([HIP, SQ, LAT]); await t.endLesson(); await t.waitAi(sid, 'ok', 40000); await t.waitPlan(sid); await t.sleep(300); eq(await cards(), ['힙 쓰러스트?', '스쿼트?', '랫풀다운?']);
  for (const n of ['힙 쓰러스트', '스쿼트', '랫풀다운']) { await t.answer(n, 'aiOk'); await t.sleep(400); }

  step('말로 정리하기로 한마디만 더해도, 맞음을 누른 운동의 차례는 그대로다');
  const again = async (go) => { const n = t.aiCalls('organize').length; await go(); await t.until(() => t.aiCalls('organize').length > n, 15000, 'AI 정리 부름'); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(400); };
  answer([], { coaching: [{ text: '스쿼트에서 무릎을 발끝 방향으로 밀어 주세요.', about: '스쿼트', quote: '스쿼트에서 무릎을 발끝 방향으로 밀어 주세요' }] });
  await again(async () => { await t.act('recap').click(); await t.recap('스쿼트에서 무릎을 발끝 방향으로 밀어 주세요. 오늘 전체적으로 자세가 좋았습니다.'); }); eq(await cards(), ['힙 쓰러스트', '스쿼트', '랫풀다운']);

  step('다시 정리해서 놓쳤던 런지를 찾으면 스쿼트와 랫풀다운 사이에 들어가고, 회원에게도 그 차례로 나간다');
  answer([LUN]); await again(() => t.act('reorganize').click()); eq(await cards(), ['힙 쓰러스트', '스쿼트', '런지?', '랫풀다운']); await t.shot('1-order'); await t.answer('런지', 'aiOk'); await t.sleep(400);
  step('손으로 넣어만 둔 운동(맨 끝)을 다시 정리가 녹음에서 찾으면, 넣은 자리가 아니라 한 차례에 놓인다. 확인 전에 위로 옮기면 그다음 정리에서도 그 자리를 지킨다');
  await page.evaluate((id) => { const s = window.NG.M.session(id); s.tx.push({ q: 5, at: 16 * 60000, dur: 60000, t: '레그 컬 15킬로로 12개씩 두 세트 갈게요. 하나 둘 셋.' }); s.seq = s.sttOk = 5; window.NG.M.putSession(s); }, sid);
  await t.act('addEx').first().click(); await page.locator('#sheet-root input').first().fill('레그 컬'); await t.sleep(300); await page.locator('#sheet-root [data-act="exPick"]').filter({ hasText: /^레그 컬/ }).first().click(); await t.sleep(400); eq((await cards()).slice(-1), ['레그 컬']);
  const CURL = mk('레그 컬', '하체', 15, 5, 2, '레그 컬 15킬로로 12개씩 두 세트 갈게요'); answer([CURL]); await again(() => t.act('reorganize').click()); eq(await cards(), ['힙 쓰러스트', '스쿼트', '레그 컬?', '런지', '랫풀다운']);
  const curl = page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: /^레그 컬/ }) }); await curl.locator('summary', { hasText: '무게·횟수·피드백 직접 적기' }).click(); await t.sleep(400); await curl.locator('[data-act="exUp"]').click(); await t.sleep(400); eq(await cards(), ['힙 쓰러스트', '레그 컬?', '스쿼트', '런지', '랫풀다운']);
  answer([CURL]); await again(() => t.act('reorganize').click()); eq(await cards(), ['힙 쓰러스트', '레그 컬?', '스쿼트', '런지', '랫풀다운'], '옮긴 자리를 지킨다'); await t.answer('레그 컬', 'aiOk'); await t.sleep(400);
  await t.act('finalize').click(); await t.sleep(600); eq([(await t.s(sid)).status, (await t.payload(sid)).ex.map((x) => x[0])], ['done', ['힙 쓰러스트', '레그 컬', '스쿼트', '런지', '랫풀다운']]);

  // ---------- 저장된 다음 수업 계획 ----------
  const F = '#plan-edit [data-inp="pfocus"]', ALL = ['스쿼트', '랫풀다운', '힙 쓰러스트'], blur = () => page.evaluate(() => document.activeElement.blur()), open = async (id) => { await t.go('#/review/' + id); await page.waitForSelector('#ai-card'); await t.sleep(250); }, fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  step('운동 없이 다음 수업 초점만 적고 확정한다: 앞 수업에서 세워 둔 세 운동은 남고 초점만 바뀐다');
  await open('talk'); await page.fill(F, '무릎 부담 없이'); await blur(); await t.sleep(200); await fin(); ok(/다음 수업 초점을 회원에게 저장했습니다\. 전에 세운 계획의 운동은 그대로 둡니다/.test(await t.text('#toast-root')), await t.text('#toast-root'));
  eq([(await t.s('talk')).status, await member('m_c'), (await t.payload('talk')).np], ['done', ['무릎 부담 없이', ALL, 'oldc', 'talk'], { f: '무릎 부담 없이', it: [] }]); await t.go('#/member/m_c'); ok(/무릎 부담 없이/.test(await t.text('#app')) && /힙 쓰러스트/.test(await t.text('#app')), '회원 화면에도 초점과 운동이 함께 보인다'); await t.shot('2-member');

  step('확정한 뒤에도 그 초점을 고치고 지울 수 있다. 운동을 적으면 그때 이 수업의 계획으로 바뀐다');
  await open('talk'); await page.fill(F, '무릎과 발목'); await blur(); await t.sleep(300); eq(await member('m_c'), ['무릎과 발목', ALL, 'oldc', 'talk']); await page.fill(F, ''); await blur(); await t.sleep(300); eq(await member('m_c'), ['', ALL, 'oldc', 'talk']);
  await page.evaluate(() => { const s = window.NG.M.session('talk'); s.next.items.push({ name: '런지', part: '하체', unit: 'rep', sets: 2, reps: 12, w: null, note: '' }); s.edited.next = true; }); await page.fill(F, '하체'); await blur(); await t.sleep(300); eq(await member('m_c'), ['하체', ['런지'], 'talk', '']);

  step('계획 줄을 넣었다가 도로 지우고 확정한다: 저장된 계획은 그대로다');
  await open('back'); await page.locator('#plan-edit [data-act="padd"]').click(); await t.sleep(300); await page.locator('#sheet-root input').first().fill('런지'); await t.sleep(300); await page.locator('#sheet-root [data-act="exPick"], #sheet-root [data-act="ppick"]').first().click(); await t.sleep(400);
  eq(await page.locator('#plan-edit .plan-row').count(), 1, '한 줄을 넣었다');
  while (await page.locator('#plan-edit [data-act="pdel"]').count()) { await page.locator('#plan-edit [data-act="pdel"]').first().click(); await t.sleep(400); } await fin(); eq([(await t.s('back')).status, await member('m_d')], ['done', ['하체와 등', ALL, 'oldd', '']]);

  step('지난 일지를 나중에 확정한다: 더 최근 수업에서 세운 계획(초점만 적은 것도)은 덮지 않는다');
  for (const [id, mid, want] of [['late', 'm_f', ['하체와 등', ALL, 'new', '']], ['late2', 'm_g', ['하체와 등', ALL, 'oldg', 'new2']]]) { await open(id); eq(await page.locator('#plan-edit .plan-row').count(), 1); await fin(); ok(/다음 수업 계획은 더 최근 수업의 것을 그대로 둡니다/.test(await t.text('#toast-root')), await t.text('#toast-root')); eq([(await t.s(id)).status, await member(mid)], ['done', want]); }

  step('오늘 한 운동으로 만들어진 계획 줄을 직접 모두 지우면, 앞 수업의 계획도 남기지 않는다');
  await open('did'); eq(await page.locator('#plan-edit .plan-row').count(), 1);
  // 줄의 칸을 고치다가 커서를 둔 채 그 줄을 지운다(아이폰은 단추를 눌러도 커서가 칸에 남는다): 계획이 바뀌었다고 잘못 알리지 않는다
  { const i = page.locator('#plan-edit .plan-row [data-k="reps"]').first(); await page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; }); await i.click(); await page.keyboard.type('1'); await page.locator('#plan-edit [data-act="pdel"]').first().evaluate((b) => b.click()); await t.sleep(400); eq([await page.locator('#plan-edit .plan-row').count(), await t.text('#toast-root')], [0, '']); }
  await fin(); eq([(await t.s('did')).status, await member('m_e')], ['done', ['', [], 'did', '']]);
});
