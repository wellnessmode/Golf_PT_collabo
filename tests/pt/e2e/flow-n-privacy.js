#!/usr/bin/env node
/* N) 동의와 개인정보: 동의 전 회원의 것은 받아쓰기·AI 업체로 아무것도 가지 않는다. 건강 내용 미동의, 이름 가리기, 동의 철회. */
'use strict';
const D = require('./data');
require('./lib').flow('n-privacy', '동의 전 · 건강 내용 미동의 · 이름 가리기 · 동의 철회', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  // 김하나: 이름만 떼면 "하나"라는 낱말이 되는 지어낸 이름
  t.secrets.names.push('김하나', '박트레이너'); t.secrets.texts = [];
  t.script.sttDefault = D.SEG1; t.script.plan = [{ json: D.PLAN }];
  const now = Date.now(), at = now - 20 * D.DAY, H = 3600000;
  const goal = '허리 디스크 재활 후 근력';
  const noHealth = Object.assign(D.consent(2, at), { health: false }), oldBoth = D.consent(3, at);
  const draft = (id, mid, o) => D.session17(id, mid, now - 5 * H, Object.assign({ status: 'draft', aiState: '', summary: '', confirm: D.auto({ startAt: at, endAt: at }, 3) }, o));
  const done = (id, mid) => D.session17(id, mid, now - 9 * D.DAY, { entries: [D.entry17('레그 프레스', '하체', [[50, 12]])] });
  const ib = (mid) => [{ id: 'ib1_' + mid, memberId: mid, date: new Date(now - 10 * D.DAY).toISOString().slice(0, 10), weight: 70.5, smm: 30, fatPct: 22 }, { id: 'ib2_' + mid, memberId: mid, date: new Date(now - 3 * D.DAY).toISOString().slice(0, 10), weight: 69.1, smm: 30.4, fatPct: 21 }];
  const said = { q: 1, t: '김하나 회원님 하나님 이제 스쿼트 20킬로로 12개씩 세 세트 갈게요. 하나 둘 셋 넷 가을 운동 좋습니다.' };
  await t.seed({
    settings: D.SETTINGS17,
    members: [D.member17('m_no', '김회원', { goal }), D.member17('m_h', '김회원', { goal, consent: noHealth }), D.member17('m_n', '김하나', { goal: '김하나 님 하체 근력', consent: D.consent(4, at) }),
      D.member17('m_3', '이회원', { goal, consent: oldBoth }), D.member17('m_w', '이회원', { consent: D.consent(4, at), rid: 'E2Erid0000000000000000w', ridSharedAt: at }), D.member17('m_x', '김회원', { consent: D.consent(4, at) })],
    sessions: [done('s_no0', 'm_no'), done('s_h0', 'm_h'), done('s_30', 'm_3'), done('s_n0', 'm_n'), done('s_x0', 'm_x'),
      draft('s_h', 'm_h', { memos: [{ at: now, text: '무릎 통증 있다고 함' }, { at: now, text: '물 자주 마시기' }], entries: [D.entry17('런지', '하체', [[null, 10]], { note: '무릎이 아프다고 함' }), D.entry17('스쿼트', '하체', [[20, 12]], { note: '발 넓게' })] }),
      draft('s_n', 'm_n', { tx: [said], memos: [{ at: now, text: '하나 씨 발목 유연성 보기' }], recap: { t: '하나회원 오늘 잘했습니다. 김 하나 회원', at: now } })],
    inbody: ib('m_no').concat(ib('m_h'), ib('m_3'), ib('m_n')),
    ledger: ['m_no', 'm_h', 'm_n', 'm_3', 'm_w', 'm_x'].map((m) => D.added(m, 20, at))
  });
  await t.fastSegments();
  const out = () => t.requests().filter((r) => (r.route === 'claude' || r.route === 'stt') && r.size).length;
  const body = (r) => JSON.parse(r.json.messages[0].content);
  const ORG = D.organize({ exercises: [Object.assign({}, D.SQUAT, { quote: '회원 회원님 회원님 이제 스쿼트 20킬로로 12개씩 세 세트 갈게요' })], summary: [{ text: '오늘은 스쿼트를 20kg로 12회씩 세 세트 진행했습니다.', about: ['스쿼트'] }] });
  const csneed = async (re) => { await t.sheet(re); const x = await page.locator('#sheet-root a[href^="#/consent/"]').count(); await t.closeSheet(); return x === 1; };

  step('동의 전 회원: 수업 전체에서 아무것도 보내지 않는다');
  await t.tapStart('m_no');
  await t.sheet(/녹음 동의를 아직 받지 않아/); await page.locator('#sheet-root [data-act="recSkip"]').click();
  await t.act('voice').click(); ok(await csneed(/동의 전이라 말로 기록을 쓰지 않습니다/), '말로 기록: 까닭과 동의 받기');
  const sid = await page.evaluate(() => { const s = window.NG.M.live(); s.entries.push({ id: 'e_m', name: '스쿼트', part: '하체', unit: 'rep', sets: [{ w: 40, r: 10, done: true }], note: '무릎이 아프다고 함', src: 'manual', touched: true }); s.memos = [{ at: Date.now(), text: '허리 디스크 있음' }]; window.NG.M.putSession(s); return s.id; });
  await t.endLesson();
  await t.wait((id) => window.NG.M.session(id).aiState === 'nocs', sid, 8000, '동의 전 상태');
  let s = await t.s(sid);
  ok(/스쿼트/.test(s.summary) && s.next && s.next.by === 'rule' && s.next.items.length > 0 && !s.confirm, '규칙으로 만든 요약과 계획이 들어 있고 자동 확인은 하지 않음', [s.summary, s.next]);
  const card = await t.text('#ai-card');
  ok(card.indexOf('동의 전이라 AI로 정리하지 않습니다. 동의를 받으면 AI가 정리합니다.') >= 0 && !/말로 정리하기|다시 정리/.test(card), 'AI 칸의 글', card);
  eq(await page.getAttribute('#ai-card a', 'href'), '#/consent/m_no', '동의 받기 단추');
  await t.shot('1-ai-card');
  await t.act('planAi').click(); ok(await csneed(/동의 전이라 AI로 계획을 만들지 않습니다/), 'AI 계획');
  await page.evaluate(() => window.NG.A.recap()); ok(await csneed(/동의 전이라 말로 정리하기를 쓰지 않습니다/), '말로 정리하기');
  await page.evaluate(() => window.NG.A.reorganize()); await t.sleep(300);
  await t.go('#/period/m_no'); await t.act('periodAi').click(); ok(await csneed(/동의 전이라 AI로 총평을 쓰지 않습니다/), 'AI 총평');
  await t.reload(); await t.fastSegments(); await t.sleep(400);
  eq(out(), 0, '받아쓰기·AI 로 나간 요청 0건');

  step('서명하면 다시 정리가 된다');
  t.script.organize = [{ json: D.organize({ summary: [] }) }];
  await t.go('#/review/' + sid); await page.locator('#ai-card a[href="#/consent/m_no"]').click(); await page.waitForSelector('#sign');
  const cs = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('.consent dl.kv > div')).map((x) => [x.children[0].textContent, x.children[1].textContent])));
  ok(/위 업체들로 가는 전송을 중계하고/.test(cs['이전받는 자와 국가']) && /인바디 측정값/.test(cs['이전되는 항목']) && /이름은 녹음과 받아쓴 글에 들어갈 수 있습니다/.test(cs['이전되는 항목']) && /30초~5분/.test(cs['이전 시기와 방법']) && /찍은 직후/.test(cs['이전 시기와 방법']) && /3일 안에 다시/.test(cs['이전 시기와 방법']), '국외 처리 안내의 사실', cs);
  await t.shot('2-consent-page');
  await t.consent('m_no'); eq(out(), 0, '서명만으로는 보내지 않는다');
  await t.go('#/review/' + sid); await t.act('reorganize').click();
  await t.waitAi(sid, 'ok'); await t.waitPlan(sid);
  ok(t.aiCalls('organize').length === 1 && body(t.aiCalls('organize')[0]).memos[0] === '허리 디스크 있음', '동의한 회원의 메모는 지금처럼 간다');
  eq(body(t.aiCalls('plan')[0]).member.goal, goal, '목표도 지금처럼 간다');

  step('건강 내용 미동의(2판)');
  let n = t.aiCalls('organize').length;
  await t.go('#/review/s_h'); await t.act('reorganize').click(); await t.waitAi('s_h', 'ok'); await t.waitPlan('s_h');
  let b = body(t.aiCalls('organize')[n]);
  eq([b.health_consent, b.memos, b.manual_entries.map((x) => x.note)], [false, ['물 자주 마시기'], ['', '발 넓게']], '건강 내용이 든 메모·종목 메모만 빠진다');
  const period = async (mid) => {   // 요청은 진짜로 보내고, 답은 정해 둔 글로 바꾼다
    await page.evaluate(() => { const A = window.NG.AI; if (!A.__p) { A.__p = A.periodSummary; A.periodSummary = async function (x) { await A.__p.call(A, x); return '체중은 69.1kg입니다. 허리 디스크 재활을 잘 마쳤습니다. 다음 달에는 하체를 늘리겠습니다.'; }; } });
    const k = t.aiCalls('other').length; await t.go('#/period/' + mid); await t.act('periodAi').click();
    await t.wait((id) => (window.NG.M.member(id).period || {}).text && !window.NG.ui.periodBusy, mid, 8000, '총평');
    return [body(t.aiCalls('other')[k]), await page.evaluate((id) => window.NG.M.member(id).period.text, mid)];
  };
  let p = await period('m_h');
  eq([p[0].goal, p[0].inbody_first, p[0].inbody_last, p[1]], ['', null, null, '체중은 69.1kg입니다. 다음 달에는 하체를 늘리겠습니다.'], '총평: 목표·인바디를 보내지 않고, 돌아온 글의 건강 문장을 뺀다');
  p = await period('m_3');
  eq([p[0].goal, p[0].inbody_first, /디스크/.test(p[1])], [goal, null, true], '예전 3판(건강 동의): 목표는 지금처럼, 인바디는 보내지 않는다');
  p = await period('m_n');
  eq([p[0].goal, p[0].inbody_first && p[0].inbody_first.weight], ['회원 님 하체 근력', 70.5], '4판: 인바디까지 보내고 이름은 가린다');

  step('이름 가리기');
  t.script.organize = [{ json: ORG }]; n = t.aiCalls('organize').length;
  await t.go('#/review/s_n'); await t.act('reorganize').click(); await t.waitAi('s_n', 'ok'); await t.waitPlan('s_n');
  b = body(t.aiCalls('organize')[n]);
  eq([b.segments[0].t, b.memos, b.recap], ['회원 회원님 회원님 이제 스쿼트 20킬로로 12개씩 세 세트 갈게요. 하나 둘 셋 넷 가을 운동 좋습니다.', ['회원 씨 발목 유연성 보기'], '회원회원 오늘 잘했습니다. 회원 회원'], '이름은 회원으로, 세는 말 "하나"는 그대로');
  const c = (await t.cards()).find((x) => x.name === '스쿼트');
  ok(c && c.need && c.ev.indexOf('김하나 회원님 하나님 이제 스쿼트 20킬로로') >= 0 && /1번째 구간/.test(c.ev), '근거는 받아쓴 글 그대로 보이고 구간도 맞다', c);
  const hide = (nm, v) => page.evaluate((a) => window.NG.M.hideName(a[0], a[1]), [nm, v]);
  eq([await hide('박가을', '가을 운동 가을씨'), await hide('이지', '이지바 컬 이지님'), await hide('김수', '교수님 김수님 수님'), await hide('남궁민수', '남궁민수 민수님')], ['가을 운동 회원씨', '이지바 컬 회원님', '교수님 회원님 회원님', '회원 회원님'], '낱말과 겹치는 이름');

  step('동의 철회: 수업 중, 보내는 중인 녹음과 밀린 녹음이 있을 때');
  await page.evaluate(() => {   // 서버까지 갔다가 답을 못 받은 것처럼: 평소라면 같은 녹음을 다시 보낸다
    const A = window.NG.AI, o = A.stt; window.__stt = 0;
    A.stt = async function () { window.__stt++; await new Promise((r) => setTimeout(r, 6000)); throw new TypeError('Failed to fetch'); };
    window.__sttBack = () => { A.stt = o; };
  });
  await page.evaluate(() => window.NG.DB.put('audio', { id: 'a_other', sessionId: 's_x0', seq: 1, blob: new Blob([new Uint8Array(3000)]), at: Date.now(), eng: '' }));
  const w = await t.startLesson('m_w');
  await t.wait(() => window.__stt === 1, null, 20000, '첫 구간을 보내는 중'); await t.segAge(2500);
  await t.go('#/member/m_w');
  await t.act('csOff').click(); await t.sheet(/동의 철회/);
  const st = await t.text('#sheet-root');
  ok(/녹음하지 않고, AI로 정리하지 않으며, 수업 확인과 차감을 자동으로 하지 않습니다/.test(st) && /녹음은 지웁니다/.test(st) && /그대로 남습니다/.test(st) && /녹음도 바로 멈춥니다/.test(st) && /철회하고 운동일지 주소도 끄기/.test(st) && /동의만 철회/.test(st), '무엇이 바뀌는지 알리고 두 갈래를 준다', st);
  await t.shot('3-withdraw-sheet');
  await page.locator('#sheet-root [data-act="csOffGo"][data-v="log"]').click();
  await t.wait(() => /주소를 껐습니다/.test(document.body.textContent), null, 10000, '철회 알림');
  const mw = await page.evaluate(() => { const m = window.NG.M.member('m_w'); return { c: m.consent, was: m.consentWas, rid: m.rid || '', on: window.NG.Rec.isOn() }; });
  ok(mw.c === null && mw.was.v === 4 && mw.was.sig && Date.now() - mw.was.offAt < 20000 && !mw.rid && !mw.on, '예전 동의는 철회한 때와 함께 남고, 주소와 녹음은 꺼졌다', Object.assign({}, mw, { was: null }));
  eq((await t.db('audio')).map((x) => x.id), ['a_other'], '이 회원의 녹음만 지워졌다(다른 회원 것은 그대로)');
  eq(await page.evaluate((id) => [window.NG.pendingOf(id), window.NG._t.Q.items.length], w), [0, 0], '대기열에도 없다');
  const cc = await t.text('#app main');
  ok(/회원이 동의를 철회했습니다/.test(cc) && /동의 받기/.test(cc), '동의 상태 칸', cc.slice(0, 300));
  await t.shot('4-withdrawn-card');
  await t.sleep(5000);   // 보내던 것이 실패로 돌아오고도 남을 시간
  eq([await page.evaluate(() => window.__stt), (await t.s(w)).tx.length, (await t.db('audio')).length], [1, 0, 1], '돌아온 뒤에도 다시 보내지 않는다');
  await page.evaluate(() => window.__sttBack());
  n = out(); await t.go('#/lesson/' + w); await t.sleep(300);
  await page.evaluate(() => { window.NG.A.sheetClose(); }); await t.endLesson();
  await t.wait((id) => window.NG.M.session(id).aiState === 'nocs', w, 8000, '철회 뒤 상태');
  s = await t.s(w);
  eq([out() - n, !!s.confirm, !!s.autoWait, (await t.pack('m_w')).remain], [0, false, false, 20], '철회 뒤에 끝낸 수업: 보내는 것 없음 · 자동 확인 없음 · 차감 없음');

  step('주소는 두고 동의만 철회 · 정리하는 도중의 철회');
  t.script.organize = [{ json: ORG, delay: 1500 }];
  await page.evaluate(() => { const m = window.NG.M.member('m_n'); m.rid = 'E2Erid0000000000000000n'; m.ridSharedAt = Date.now(); delete window.NG.M.session('s_n').ai2; return window.NG.M.putMember(m); });
  await t.go('#/review/s_n'); await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length === 4, 5000, '정리 요청');
  const pl = t.aiCalls('plan').length;
  await t.go('#/member/m_n'); await t.act('csOff').click(); await page.locator('#sheet-root [data-act="csOffGo"]:not([data-v])').click();
  await t.wait(() => window.NG.M.session('s_n').aiState === 'nocs' && !window.NG.ui.orgBusy.s_n, null, 8000, '늦게 온 정리를 쓰지 않음');
  eq([(await t.s('s_n')).ai2 === undefined, t.aiCalls('plan').length - pl], [true, 0], '철회 뒤에 온 정리는 쓰지 않고 계획도 묻지 않는다');
  await t.go('#/member/m_n');
  ok(/운동일지 주소가 아직 열려 있습니다/.test(await t.text('#app main')) && await page.locator('[data-act="liveOff"][data-id="m_n"]').count() >= 1, '주소를 따로 끌 수 있다');
});
