#!/usr/bin/env node
/* ZU) 일지에는 그날 한 운동만: 새 수업은 빈 목록으로 시작하고, 지난번에 세운 계획은 참고로만 보인다(“넣기”를 눌러야 들어간다) ·
 *     녹음에서 찾은 운동이 수업에서 한 차례대로 놓이고 회원 운동일지에도 그 차례로 나간다(누워서 한 밴드 골반 내회전이 맨 앞) ·
 *     위로 옮기기로 바꾼 차례는 다시 정리해도 남는다 · 앞 버전이 미리 넣어 둔 계획 줄은 열면 없다 */
'use strict';
const D = require('./data');
require('./lib').flow('zu-only-heard', '일지에는 그날 한 운동만, 한 차례대로', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY, FAIL = '지난 수업에서 하지 못함 → 다시 계획';
  const it = (name, part, o) => Object.assign({ name, part, unit: 'rep', sets: 3, reps: 15, w: null, note: '' }, o);
  const plan = { focus: '하체와 등을 번갈아', by: 'ai', from: 'old', items: [it('레그 프레스', '하체', { w: 60 }), it('버드독', '코어', { reps: 10, sets: 2 }), it('랫풀다운', '등', { w: 30, note: FAIL, carry: 1 })] };
  const row = (id, name, part, sets, o) => { const e = D.entry17(name, part, sets, Object.assign({ id, src: 'plan', touched: false, planNote: '지난번과 동일' }, o)); if (!(o && o.touched)) e.sets.forEach((x) => { x.done = false; }); return e; };
  const les = (id, h, o) => { const s = D.session17(id, 'm_b', now - h * 3600000, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  // 앞 버전(2.2.0)이 쓰던 모양: 계획 줄이 맨 앞에 있고 AI 가 찾은 운동이 그 뒤에 붙었다
  const TX = ['누워서 밴드 끼고 골반 내회전 15개씩 세 세트 할게요. 하나 둘 셋. 좋아요.', '이번에는 케틀벨 와이드 스쿼트 12킬로로 15개씩 세 세트 갈게요. 발은 넓게 두세요.'];
  const HIP = D.ex({ name: '밴드 골반 내회전', part: '교정', said_as: '밴드 끼고 골반 내회전', quote: '누워서 밴드 끼고 골반 내회전 15개씩 세 세트 할게요', seg: 1, sets: [1, 2, 3].map(() => ({ w: null, r: 15 })) });
  const KB = D.ex({ name: '케틀벨 와이드 스쿼트', part: '하체', said_as: '케틀벨 와이드 스쿼트', quote: '케틀벨 와이드 스쿼트 12킬로로 15개씩 세 세트 갈게요', seg: 2, sets: [1, 2, 3].map(() => ({ w: 12, r: 15 })), cues: ['발은 넓게'] });
  const old = les('old', 60, { status: 'done', entries: [D.entry17('레그 프레스', '하체', [[55, 15]])], doneAt: now - 60 * 3600000 }), was = les('was', 5, {
    entries: [row('p1', '랫풀다운', '등', [[30, 15], [30, 15]], { carry: 1, planNote: FAIL }), row('p2', '레그 프레스', '하체', [[60, 15]]), row('p3', '버드독', '코어', [[null, 10]], { touched: true }),
      D.entry17('케틀벨 와이드 스쿼트', '하체', [[12, 15], [12, 15], [12, 15]], { id: 'k', src: 'ai', did: true, ai: { q: KB.quote, seg: 2, conf: 'high', said: KB.said_as } })],
    planFocus: '등 위주로', tx: TX.map((x, i) => ({ q: i + 1, at: i * 180000, t: x })), aiTx: 2, seq: 2, sttOk: 2, next: { focus: '', by: 'rule', items: [it('버드독', '코어', { reps: 12, sets: 1 }), it('랫풀다운', '등', { w: 30, note: FAIL, carry: 1 })] } });
  await t.seed({ settings: D.SETTINGS17, sessions: [old, was], ledger: [D.added('m_b', 20, at), D.added('m_c', 20, at)].concat([old, was].map(D.usedBy)),
    members: [D.member17('m_b', '이회원', { consent: D.consent(5, at), nextPlan: plan }), D.member17('m_c', '박회원')] });
  const names = async (sid) => (await t.s(sid)).entries.map((e) => e.name), cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : ''));
  const ref = () => page.evaluate(() => { const d = document.querySelector('#plan-ref details'); return d ? [d.open, d.querySelector('summary').textContent, [...d.querySelectorAll('.row')].map((r) => r.querySelector('.row-t').textContent + ':' + (r.querySelector('.row-r') || r.querySelector('button')).textContent)] : null; });
  const link = (name, act) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) }).locator('[data-act="' + act + '"]');

  step('앞 버전에서 만든 일지를 열면, 하지 않은 계획 줄은 없고 손댄 줄과 실제로 한 운동만 있다');
  await t.go('#/review/was'); await page.waitForSelector('#ai-card'); eq(await cards(), ['버드독', '케틀벨 와이드 스쿼트'], '카드'); ok(!/넘어온 운동|계획 근거|랫풀다운|하지 못함/.test(await t.text('#app')), '하지 않은 랫풀다운은 다음 계획에도 없다'); eq(await ref(), null, '받아쓴 글이 있는 일지에는 지난 계획을 보이지 않는다');

  step('회원 화면의 계획과 새 수업: 빈 목록으로 시작하고 지난 계획은 접힌 채 참고로만 있다');
  await t.go('#/member/m_b'); { const x = await t.text('#app'); eq([/레그 프레스/.test(x), /랫풀다운/.test(x), /자동으로 들어/.test(x)], [true, false, false], '회원 화면에도 하지 못해 넘어온 운동은 없다'); }
  await t.fastSegments(); t.script.stt = TX.map((x) => ({ dur: 10, turns: [{ sp: 0, t: x }] })); t.script.sttDefault = { dur: 5, turns: [{ sp: 0, t: '수고하셨습니다.' }] }; t.secrets.texts = TX;
  const sid = await t.startLesson('m_b'); eq([await cards(), await ref()], [[], [false, '지난번에 세운 계획 보기 (2개)', ['레그 프레스:넣기', '버드독:넣기']]], '운동 카드는 없다'); ok(/끝난 뒤 AI가 찾은 운동이 한 순서대로 들어오고/.test(await t.text('#entries')), '손으로 적지 않아도 된다고 알린다', await t.text('#entries')); await t.shot('1-lesson');

  step('두 번째 구간 가운데(케틀벨을 시작한 뒤)에 버드독을 “넣기”로 넣는다');
  await t.wait((id) => (window.NG.M.session(id).tx || []).length >= 1, sid, 25000, '첫 구간 받아쓰기'); await t.segAge(5000); await page.locator('#plan-ref summary').click(); await t.shot('2-plan'); await page.locator('#plan-ref [data-act="planPut"][data-n="버드독"]').click(); await t.sleep(300); await page.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-n', '버드독'); window.NG.A.planPut(b); });   // 이미 넣은 운동은 두 번 들어가지 않는다
  eq([await cards(), await ref(), (await t.s(sid)).entries.map((e) => [e.src, e.sets.map((x) => [x.r, x.done]), e.addAt > 0])], [['버드독'], [true, '지난번에 세운 계획 보기 (2개)', ['레그 프레스:넣기', '버드독:넣음']], [['manual', [[10, false], [10, false]], true]]], '누른 것만 완료 표시 없이 들어가고, 펼친 칸은 그대로 열려 있다');
  await page.locator('#entries [data-act="setDone"]').first().click(); await t.wait((id) => (window.NG.M.session(id).tx || []).length >= 2, sid, 25000, '두 번째 구간 받아쓰기'); await t.segAge(4000);

  step('수업을 끝내면 녹음에서 찾은 운동이 한 차례대로 놓이고, 손으로 넣은 버드독은 그때 하던 자리에 있다');
  const both = () => { t.script.organize = [{ json: D.organize({ exercises: [HIP, KB], summary: [{ text: '누워서 골반 내회전으로 시작해 케틀벨 와이드 스쿼트까지 진행했습니다.', about: ['밴드 골반 내회전', '케틀벨 와이드 스쿼트'] }] }) }]; t.script.plan = [{ json: D.PLAN }]; };
  both(); await t.endLesson(); await t.waitAi(sid, 'ok', 40000); await t.waitPlan(sid); await t.sleep(300);
  eq(await cards(), ['밴드 골반 내회전?', '케틀벨 와이드 스쿼트?', '버드독'], '누워서 한 밴드 골반 내회전이 맨 앞이다');
  eq((await t.cards())[0].ev.indexOf(HIP.quote) >= 0, true, '카드에 근거가 된 말이 보인다'); await t.shot('3-review');

  step('위로 옮기기: 옮긴 차례는 다시 정리해도 남고 회원 운동일지에도 그 차례로 나간다');
  await t.answer('밴드 골반 내회전', 'aiOk'); await t.sleep(350); await t.answer('케틀벨 와이드 스쿼트', 'aiOk'); await t.sleep(300); eq(await link('밴드 골반 내회전', 'exUp').count(), 0, '맨 앞 운동에는 옮기기가 없다');
  await page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: /^버드독$/ }) }).scrollIntoViewIfNeeded(); while ((await cards())[0] !== '버드독') { const y = (await link('버드독', 'exUp').boundingBox()).y; await link('버드독', 'exUp').click(); await t.sleep(200); const b = await link('버드독', 'exUp').count() ? await link('버드독', 'exUp').boundingBox() : null; if (b) ok(Math.abs(b.y - y) < 2, '옮긴 뒤에도 단추가 손가락 밑에 있다', [y, b.y]); }
  eq(await cards(), ['버드독', '밴드 골반 내회전', '케틀벨 와이드 스쿼트'], '버드독을 맨 앞으로 옮겼다'); const n = t.aiCalls('organize').length; both(); await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(300);
  eq(await cards(), ['버드독', '밴드 골반 내회전', '케틀벨 와이드 스쿼트'], '다시 정리해도 옮긴 차례다'); await t.act('finalize').click(); await t.sleep(400);
  { const s = await t.s(sid), p = await t.payload(sid); eq([s.status, p.ex.map((x) => x[0]), /랫풀다운|레그 프레스/.test(JSON.stringify([p.ex, p.sm, p.cp]))], ['done', ['버드독', '밴드 골반 내회전', '케틀벨 와이드 스쿼트'], false], '회원에게 나간 운동'); }

  step('녹음에 동의하지 않은 회원: 손으로 적는 안내가 나오고, 계획이 없으면 참고 칸도 없다');
  await page.evaluate(() => { const s = window.NG.M.startLesson('m_c'); location.hash = '#/lesson/' + s.id; }); await page.waitForSelector('#entries'); await t.sleep(300); eq([/아직 운동이 없습니다. “운동 추가”로 고르거나/.test(await t.text('#entries')), await ref()], [true, null], '빈 목록의 안내'); await page.evaluate(() => { window.NG.M.deleteSession(window.NG.M.live().id); }); await t.go('#/today');
});
