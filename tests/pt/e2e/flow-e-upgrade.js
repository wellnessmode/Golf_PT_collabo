#!/usr/bin/env node
/* E) 1.7 이 남긴 저장소로 여는 2.0.0: 열리고, 모든 화면이 뜨고, 예전 리포트가 보이고, 그때 AI가 넣은 운동은 확인 전 제안이 된다. 동의는 예전(3판). */
'use strict';
const D = require('./data');
require('./lib').flow('e-upgrade', '1.7 저장소에서 올라옴 · 예전 동의(3판)', { mode: 'groq' }, async (t) => {
  const { page, ok, eq, step } = t;
  const LATE = { dur: 9, turns: [{ t: '마지막으로 시티드 로우 25킬로로 12개 두 세트 하고 마치겠습니다.' }] };
  t.script.stt = [LATE]; t.script.sttDefault = { text: '' };
  t.secrets.names.push('박회원'); t.secrets.texts = D.words(LATE).concat(['오늘은 가슴 운동부터 해 보겠습니다 벤치프레스 준비할게요']);
  const now = Date.now(), at = now - 10 * D.DAY;
  const fin = D.session17('s_fin', 'm_a', now - 7 * D.DAY, { coaching: '팔꿈치를 몸 쪽으로 붙이기', summary: '벤치프레스 중량을 올렸습니다.', homework: '스트레칭 10분', tx: [{ q: 1, t: '벤치프레스 40킬로 갑니다' }],
    entries: [D.entry17('벤치프레스', '가슴', [[40, 10], [40, 10]]), D.entry17('케이블 플라이', '가슴', [[15, 12]], { src: 'ai', touched: undefined })],
    next: { focus: '등', items: [{ name: '랫풀다운', part: '등', sets: 3, reps: 12, w: 30, unit: 'rep', note: '' }] } });
  fin.confirm = D.auto(fin, 3);
  const drf = D.session17('s_drf', 'm_a', now - 3 * 3600000, { status: 'draft', no: 2, tx: [{ q: 1, t: '오늘은 가슴 운동부터 해 보겠습니다 벤치프레스 준비할게요' }], coaching: '', summary: '벤치프레스를 했습니다.', seq: 2,
    entries: [D.entry17('벤치프레스', '가슴', [[45, 8]]), D.entry17('랫풀다운', '등', [[30, 15], [30, 15]], { src: 'ai', touched: undefined, aiNew: true })] });
  drf.confirm = D.auto(drf, 3);
  await t.seed({
    settings: D.SETTINGS17,
    members: [D.member17('m_a', '김회원', { consent: D.consent(3, at), goal: '상체 근력' }), D.member17('m_b', '이회원', { consent: D.consent(3, at) }), D.member17('m_c', '박회원')],
    sessions: [fin, drf], ledger: [D.added('m_a', 20, at), D.added('m_b', 10, at), D.usedBy(fin), D.usedBy(drf)],
    inbody: [{ id: 'i_1', memberId: 'm_a', date: '2026-11-20', weight: 70.5, smm: 30.1, fatPct: 22.4 }, { id: 'i_2', memberId: 'm_a', date: '2026-12-10', weight: 69.8, smm: 30.6, fatPct: 21.2 }],
    audio: [{ id: 'a_old', sessionId: 's_drf', seq: 2, at: now - 2 * 3600000, bytes: 9000 }]
  });

  step('자료가 그대로 남아 있음');
  eq([await page.evaluate(() => [window.NG.S.members.length, window.NG.S.sessions.length, window.NG.S.inbody.length]), (await t.pack('m_a')).remain], [[3, 2, 2], 18], '회원 3 · 수업 2 · 인바디 2 · 남은 횟수 18');
  step('못 보낸 옛 녹음');
  await t.until(() => t.requests('stt').some((r) => r.size), 10000, '옛 녹음 보내기');
  eq(t.requests('stt').filter((r) => r.size)[0].eng, 'groq', '3판 동의로 녹음한 옛 구간은 eng=groq 로만 보냄');
  await t.wait(() => window.NG.M.session('s_drf').tx.length === 2 && !window.NG.pendingOf('s_drf'), null, 6000, '옛 녹음 받아쓰기');
  await t.until(async () => !(await t.db('audio')).length, 5000, '옛 녹음 지우기');   // 지우기는 글을 넣은 바로 뒤에 따로 끝난다
  eq((await t.db('audio')).length, 0, '글이 된 뒤 녹음은 지워짐');

  step('모든 화면 열기');
  const pages = ['#/', '#/members', '#/member/m_a', '#/member/m_c', '#/review/s_fin', '#/review/s_drf', '#/log', '#/period/m_a', '#/ex/m_a/' + encodeURIComponent('벤치프레스'), '#/consent/m_a', '#/settings', '#/help'];
  for (const h of pages) {
    await t.go(h); await t.sleep(60);
    const r = await page.evaluate(() => { const p = document.querySelector('#app main.page'); return { t: p ? p.innerText : '', at: location.hash }; });
    ok(r.at === h && r.t.length > 40 && !/undefined|NaN|\[object|찾을 수 없/.test(r.t), '화면 ' + decodeURIComponent(h), r.at + ' ' + r.t.slice(0, 300));
    if (h === '#/help') ok(/3일 안에 보내지 못한 녹음은 지워집니다/.test(r.t), '웹의 사용법: 지우는 것은 보내지 못한 녹음뿐이다');   // 수업이 끝난 뒤의 소리를 지우는 것은 설치형 앱뿐
  }

  step('검토 중이던 일지: AI가 넣은 운동은 제안으로');
  await t.go('#/review/s_drf');
  const cards = await t.cards();
  eq(cards.map((c) => [c.name, c.need, c.ok && c.no]), [['벤치프레스', false, false], ['랫풀다운', true, true]], '손으로 적은 것은 그대로, AI가 넣은 것은 맞음/아님을 기다림');
  ok(/이전 버전에서 AI가 넣은 운동/.test(cards[1].ev), '근거가 없다고 알려 줌', cards[1].ev);
  eq((await t.payload('s_drf')).ex.map((x) => x[0]), ['벤치프레스'], '확인 전에는 회원 리포트에 나가지 않는다');
  await t.shot('1-draft');
  await t.answer('랫풀다운', 'aiNo');
  await t.act('finalize').click();
  await t.sheet(/아직 정리하지 않은 글이 있습니다/);   // 못 보냈던 옛 녹음의 글이 뒤늦게 왔고 아직 정리하지 않았다: 확정하기 전에 묻는다
  eq(await page.evaluate(() => window.NG.M.session('s_drf').status), 'draft', '늦게 온 글이 있으면 묻기 전에는 확정하지 않는다');
  await t.act('finNoTx').click();
  await t.wait(() => window.NG.M.session('s_drf').status === 'done', null, 8000, '확정');
  eq([(await t.pack('m_a')).remain, (await t.db('ledger')).filter((l) => l.sessionId === 's_drf').length], [18, 1], '이미 차감한 수업은 다시 차감하지 않음');

  step('예전 리포트');
  let rp = await t.openReport(await t.payload('s_fin')), rt = await t.text('#rp', rp);
  ok(/벤치프레스/.test(rt) && /케이블 플라이/.test(rt) && /팔꿈치를 몸 쪽으로/.test(rt) && /스트레칭 10분/.test(rt) && !/undefined|NaN|\[object/.test(rt), '확정한 1.7 일지는 운동이 모두 보인다', rt);
  await rp.close();
  // 1.7 이 이미 보낸 링크에 들어 있는 내용(새 칸이 없다)
  rp = await t.openReport({ t: 's', v: 1, br: '테스트점', tr: '박트레이너', n: '김회원', d: fin.startAt, e: fin.endAt, no: 1, tot: 20, ex: [['벤치프레스', '가슴', '40kg 10회 × 2세트', '메모', '', 800, 1]], vo: 800, imp: 0, cp: ['가슴 펴기'], cd: '좋음', hw: [], sm: '요약입니다.', np: { f: '등', it: [['랫풀다운', '30kg 12회 3세트', '']] } });
  rt = await t.text('#rp', rp);
  ok(/벤치프레스/.test(rt) && /40kg/.test(rt) && /가슴 펴기/.test(rt) && !/다음 수업 계획|랫풀다운/.test(rt) && !/undefined|NaN|\[object/.test(rt), '1.7 이 보낸 리포트 링크도 열리고, 들어 있던 다음 수업 계획은 보이지 않는다', rt);
  await t.shot('2-old-report', rp); await rp.close();

  step('예전 동의 + Scribe 없는 서버: 묻지 않고 바로 시작');
  await t.fastSegments();
  await t.tapStart('m_b');
  await t.until(() => page.evaluate(() => /^#\/lesson\//.test(location.hash) || !!document.querySelector('#sheet-root [data-act="startOld"]')), 6000, '수업 화면 또는 동의 창');
  ok(await page.evaluate(() => /^#\/lesson\//.test(location.hash)), '다시 서명하라는 창 없이 수업이 시작된다(X7)', await t.sheetTitle());
  if (await page.locator('#sheet-root [data-act="startOld"]').count()) await page.locator('#sheet-root [data-act="startOld"]').click();
  await t.wait(() => window.NG.Rec.isOn(), null, 8000, '녹음');
  await t.endLesson();

  step('Scribe 가 생긴 서버: 한 번 묻고, 기존 받아쓰기로 시작');
  t.script.mode = 'scribe';
  await page.evaluate(() => window.NG.AI.capsLoad(true));
  await t.tapStart('m_b');
  await t.sheet(/동의 문구가 바뀌었습니다/);
  ok(true, '새 문구로 받을지 묻는다');
  await t.shot('3-consent-sheet');
  await page.locator('#sheet-root [data-act="startOld"]').click();
  await t.wait(() => window.NG.Rec.isOn(), null, 8000, '녹음');
  await t.segAge(4500);
  const n0 = t.requests('stt').filter((r) => r.size).length;
  await t.endLesson();
  await t.until(() => t.requests('stt').filter((r) => r.size).length > n0, 15000, '녹음 보내기');
  eq(t.requests('stt').filter((r) => r.size).map((r) => r.eng).filter((x) => x !== 'groq'), [], '3판 동의 회원의 녹음은 하나도 새 업체로 가지 않는다(모두 eng=groq)');
  await t.wait(() => !window.NG.M.live(), null, 5000, '수업 끝');
  await t.tapStart('m_b');
  await t.until(() => page.evaluate(() => /^#\/lesson\//.test(location.hash) || !!document.querySelector('#sheet-root [data-act="startOld"]')), 6000, '수업 화면 또는 동의 창');
  ok(await page.evaluate(() => /^#\/lesson\//.test(location.hash)), '같은 날 같은 회원에게 다시 묻지 않는다(X7)', await t.sheetTitle());
  await page.evaluate(() => window.NG.Rec.stop && window.NG.Rec.stop());
});
