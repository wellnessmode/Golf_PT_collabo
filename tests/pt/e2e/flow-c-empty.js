#!/usr/bin/env node
/* C) 받아쓴 글이 하나도 없는 수업: 빈 채로 확정되지 않고, 말로 정리하기로 채워진다. */
'use strict';
const D = require('./data');
require('./lib').flow('c-empty', '빈 수업 → 말로 정리하기 → 확정', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.script.sttDefault = { text: '' };
  t.script.organize = [{ json: D.RECAP_AI }]; t.script.plan = [{ json: D.PLAN }];
  t.secrets.texts = [];
  step('회원 하나(4판 동의)로 시작');
  const at = Date.now() - 3 * D.DAY;
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_c', '김회원', { consent: D.consent(4, at) })], ledger: [D.added('m_c', 20, at)] });
  await t.fastSegments();
  const sid = await t.startLesson('m_c');
  await t.segAge(4500);
  step('말 없이 종료');
  await t.endLesson();
  await t.waitAi(sid, 'empty', 30000);
  let s = await t.s(sid);
  eq([t.aiCalls().length, s.tx.length, s.sttEmpty], [0, 0, 1], '정리할 것이 없어 AI 를 부르지 않음(빈 구간 1)');
  ok(!s.confirm && s.autoMiss && (await t.pack('m_c')).remain === 20, '받아쓴 기록이 없어 자동 확인·차감하지 않음', { confirm: s.confirm, miss: s.autoMiss });
  const card = await t.text('#ai-card');
  ok(/받아쓴 내용이 없어 정리하지 못했습니다/.test(card) && /말로 정리하기/.test(card) && /빈 구간 1개/.test(card), 'AI 정리 칸이 까닭과 말로 정리하기를 보여 준다', card);

  step('트레이너 확인 → 일지 확정 → 막힘');
  await t.act('confirmTrainer').click(); await t.sheet(/트레이너 확인으로 기록/); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait((id) => !!window.NG.M.session(id).confirm, sid, 5000, '수업 확인');
  await t.act('finalize').click();
  await t.sheet(/회원에게 보일 내용이 없습니다/);
  ok(true, '“회원에게 보일 내용이 없습니다” 창이 뜬다');
  eq((await t.s(sid)).status, 'draft', '확정되지 않았다');
  await t.shot('1-empty-gate');

  step('말로 정리하기(글로 적기)');
  await page.locator('#sheet-root [data-act="recap"]').click();
  await t.recap(D.RECAP);
  await t.waitAi(sid, 'ok', 20000);
  const input = JSON.parse(t.aiCalls('organize')[0].json.messages[0].content);
  eq([input.recap, input.segments], [D.RECAP, []], '적은 글이 recap 으로 들어감');
  await t.wait(() => document.querySelector('#entries .ex.need'), null, 5000, '제안 카드');
  const c = (await t.cards())[0];
  ok(c.name === '레그 프레스' && /말로 정리/.test(c.ev) && c.ev.indexOf('레그프레스 60킬로로') >= 0, '레그프레스가 “말로 정리” 근거로 제안됨', c);
  await t.answer('레그 프레스', 'aiOk');
  await t.act('finalize').click();
  await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 6000, '확정');
  s = await t.s(sid);
  ok(!s.emptyOk && (await t.pack('m_c')).remain === 19, '내용 있는 일지로 확정, 차감 1회');
  const rp = await t.openReport(await t.payload(sid)), rt = await t.text('#rp', rp);
  ok(/레그 프레스/.test(rt) && /60kg/.test(rt) && rt.indexOf('끝까지 힘을 일정하게 주었습니다.') >= 0 && !/수업 확인과 수업 시간만 기록/.test(rt), '회원 리포트에 내용이 있다', rt);
  await t.shot('2-report', rp); await rp.close();
});
