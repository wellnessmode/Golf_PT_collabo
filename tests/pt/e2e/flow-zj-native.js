#!/usr/bin/env node
/* ZJ) 설치형 앱(갤럭시): 수업 녹음은 폰의 녹음기가 하고, 화면은 깨어 있을 때 쌓인 소리를 받아 온다.
 *     수업 내내 화면이 꺼져 있다가 나중에 열었을 때 · 수업 중간에 깨어났을 때 · 수업 중간에 앱이 다시 열렸을 때 */
'use strict';
const D = require('./data');
require('./lib').flow('zj-native', '설치형 앱: 화면이 꺼져 있던 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, bar = () => t.text('#recbar'), ONAIR = /REC|녹음 중/;   // ONAIR: 녹음 줄의 표시(판에 따라 "REC" 또는 "녹음 중")
  const phone = await require('./native-mock').install(t, { os: 'android', mics: [{ id: 'in', label: '폰 마이크', ext: false }, { id: 'usb7', label: '무선 마이크 RX', ext: true }] });
  const SEC = 16000, sum = (l) => l.reduce((a, x) => a + x.len, 0);
  // 보낸 구간들이 빈틈도 겹침도 없이 이어지는가
  const joined = (l) => l.every((x, i) => i === 0 ? x.off === 0 : x.off === l[i - 1].off + l[i - 1].len);
  t.secrets.texts = D.words(D.SEG1).concat(D.words(D.SEG2));
  t.script.stt = [D.SEG1, D.SEG2].concat(Array.from({ length: 16 }, (_, i) => ({ text: (i + 3) + '번째 구간입니다. 숨 고르고 이어서 가겠습니다.' })));
  t.script.organize = [{ json: D.LESSON_AI }, { json: D.LESSON_AI }, { json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }, { json: D.PLAN }, { json: D.PLAN }];
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) }), D.member17('m_c', '박회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 20, at)] });

  step('수업을 시작하면 폰의 녹음기가 켜지고, 화면은 마이크를 열지 않는다');
  const sid = await t.startLesson('m_a'); let s = await t.s(sid), c = (await phone.calls('start'))[0].a;
  eq([await page.evaluate(() => window.NG.Rec.native), await phone.gum(), c.rid, c.mic], [true, 0, sid, ''], '폰의 녹음기에 이 수업의 번호로 맡기고, 고르지 않은 마이크는 폰이 정하게 둔다');
  eq([c.startAt - s.startAt, c.endAt - s.startAt, c.until - s.startAt], [0, 50 * 60000, 70 * 60000], '예정 종료와, 폰이 스스로 끌 때(예정 종료 20분 뒤)를 함께 알린다');
  await t.wait(() => /말소리가 들어오고 있습니다/.test(document.querySelector('#recbar').textContent) && parseFloat(document.querySelector('#rec-lv').style.width) > 20, null, 8000, '소리 막대가 움직임');
  ok(ONAIR.test(await bar()) && /화면을 꺼도 녹음이 이어집니다\./.test(await bar()) && /입력: 무선 마이크 RX/.test(await bar()), '녹음 줄: 녹음 중 · 마이크 이름 · 화면을 꺼도 된다는 안내', await bar());
  ok(!/화면을 켜|화면이 꺼지면|꺼짐 방지/.test(await t.text('#app')), '화면을 켜 두라는 말은 나오지 않는다'); await t.shot('1-lesson');

  step('폰에 묻는 횟수: 소리 막대가 보이면 1초에 네 번, 다른 화면이면 1초에 한 번, 화면이 꺼지면 10초에 한 번');
  const asked = async (ms) => { const a = (await phone.calls('state')).length; await t.sleep(ms); return (await phone.calls('state')).length - a; };
  const n4 = await asked(2000); await t.go('#/members'); await t.sleep(900); const n1 = await asked(3000); await phone.hide(true); await t.sleep(1200); const n0 = await asked(3000); await phone.hide(false);
  ok(n4 >= 5 && n4 <= 10 && n1 >= 2 && n1 <= 4 && n0 <= 1, '묻는 횟수', [n4, n1, n0]);
  ok((await phone.calls('awake')).every((x) => !x.a.on), '수업 중에 화면을 켜 두지 않는다', await phone.calls('awake'));

  step('수업 내내 화면이 꺼져 있었다. 끝나고 10분 뒤에 연다');
  await t.go('#/lesson/' + sid); await phone.scene('quiet', 50.3 * 60000);   // 마무리 인사까지
  await phone.sleep(60 * 60000);
  await t.wait(() => /^#\/review\//.test(location.hash), null, 30000, '밀린 소리를 다 받은 뒤 검토 화면');
  s = await t.s(sid);
  eq([s.endedBy, s.endAt - s.startAt, s.gapMs || 0], ['auto', 50 * 60000, 0], '예정 시각에 끝난 것으로 정리하고, 녹음 공백은 없다');
  ok(/대기/.test(await t.text('#app')) || await page.evaluate((id) => window.NG.pendingOf(id), sid) > 0, '받아쓰기를 기다리는 구간이 보인다'); await t.shot('2-review-wait');
  await phone.drain(sid); s = await t.waitAi(sid, 'ok', 20000);
  let l = await phone.sent(sid); const first = l[0].off;
  eq([l.length, l.slice(0, 3).map((x) => x.len / SEC), l.every((x) => x.type === 'audio/mp4')], [18, [30, 180, 180], true], '첫 구간 30초, 그 뒤 3분씩 18구간을 보냈다');
  ok(first === 0 && joined(l) && Math.abs(sum(l) / SEC - 51 * 60) < 2, '빈틈도 겹침도 없이, 예정 종료 1분 뒤까지만 보냈다(그 뒤의 소리는 보내지 않는다)', [first, joined(l), sum(l) / SEC]);
  eq(s.tx.map((x) => x.q), Array.from({ length: 18 }, (_, i) => i + 1), '받아쓴 글이 차례대로 들어갔다');
  ok(s.tx.every((x, i) => Math.abs(x.at - (i ? 30000 + (i - 1) * 180000 : 0)) < 4000) && s.tx[1].dur === 180000, '구간마다 실제로 녹음된 시각이 적혔다', s.tx.map((x) => x.at));
  eq([s.confirm && s.confirm.m, (await t.pack('m_a')).remain, t.aiCalls('organize').length], ['auto', 19, 1], '수업 확인과 차감이 되고, AI 정리는 글이 다 모인 뒤 한 번만 했다');
  await t.until(async () => !(await phone.rec(sid)), 5000, '폰의 녹음을 지움');
  ok((await phone.calls('free')).length >= 17 && (await phone.calls('stop')).length >= 1, '다 받은 뒤 폰의 소리를 지웠다'); eq((await t.db('audio')).length, 0, '이 폰의 저장소에도 남은 녹음이 없다');

  step('다음 수업: 40분 동안 꺼져 있다가 수업 중간에 깨어난다');
  t.script.stt = [D.SEG1, D.SEG2]; t.script.sttDefault = { text: '다음 세트 준비하시고 천천히 내려가겠습니다.' };
  await phone.scene('talk'); const s2 = await t.startLesson('m_b');
  await page.evaluate(() => { window.NG._t.Q.hold = Date.now() + 3600000; });   // 받아쓰기를 잠깐 막아 밀린 수를 본다
  await phone.sleep(40 * 60000);
  await page.evaluate(() => { window.NG._t.Q.hold = Date.now() + 60000; });
  await t.wait(() => /대기 14/.test(document.querySelector('#recbar').textContent), null, 20000, '밀린 14구간');
  ok(ONAIR.test(await bar()) && !/녹음 공백|녹음 멈춤/.test(await bar()), '수업은 그대로 녹음 중이고 공백이 없다', await bar()); await t.shot('3-backlog');
  const sg = await page.evaluate(() => { const g = window.NG.Rec.segment(); return [Date.now() - g.at, g.len]; });
  ok(sg[0] > 25000 && sg[0] < 60000 && sg[1] === 180000, '지금 채우고 있는 구간의 시각이 맞다', sg);
  await phone.drain(s2); eq((await t.s(s2)).tx.length, 14, '밀린 구간이 모두 글이 됐다');

  step('수업 중간에 앱이 다시 열렸다: 끊기지 않고 이어진다');
  await phone.reopen(3 * 60000);
  eq(await page.evaluate(() => location.hash), '#/lesson/' + s2, '수업 화면이 바로 열린다');
  await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음');
  eq([(await phone.calls('start')).length, (await phone.rec(s2)).marks.filter((m) => m.k !== 'sync').length, (await t.s(s2)).gapMs || 0], [0, 1, 0], '녹음을 새로 켜지 않았고 끊긴 자리가 없다');
  await phone.drain(s2); l = await phone.sent(s2);
  ok(joined(l) && l.length === 15, '앞서 보낸 구간을 다시 보내지 않고 그다음부터 받는다', l.map((x) => [x.off / SEC, x.len / SEC]));

  step('예정 시각이 지나도 말소리가 이어지면 5분 늘리고, 폰에도 새 시각을 알린다');
  await phone.sleep(8 * 60000);
  await t.wait((id) => window.NG.M.session(id).extraMin > 0, s2, 15000, '수업이 이어짐');
  s = await t.s(s2); const pl = await t.until(async () => (await phone.calls('plan')).filter((x) => x.a.endAt === s.startAt + (50 + s.extraMin) * 60000)[0], 2000, '폰에 새 종료 시각을 알림');
  eq([s.status, pl.a.rid === s2, pl.a.until - pl.a.endAt], ['live', true, 20 * 60000], '폰이 스스로 끌 때도 함께 늦춰진다');
  await phone.drain(s2);

  step('직접 끝낸다: 남은 소리까지 받아쓴다');
  const end = await page.evaluate(() => Date.now()); await t.endLesson(); await phone.drain(s2); s = await t.waitAi(s2, 'ok', 20000); l = await phone.sent(s2);
  ok(joined(l) && Math.abs(sum(l) / SEC - (end - s.startAt) / 1000) < 4 && s.tx.length === l.length, '처음부터 끝까지 한 번씩만 보냈다', [sum(l) / SEC, (end - s.startAt) / 1000, s.tx.length, l.length]);
  await t.until(async () => !(await phone.rec(s2)), 5000, '폰의 녹음을 지움');

  step('수업을 시작한 뒤 화면 쪽이 통째로 꺼졌다(녹음기는 그대로 돈다). 끝나고 한 시간 넘어 연다');
  const s3 = await t.startLesson('m_c'); await phone.reopen(125 * 60000);
  await t.wait(() => /^#\/review\//.test(location.hash), null, 30000, '밀린 소리를 다 받은 뒤 검토 화면'); await phone.drain(s3); s = await t.waitAi(s3, 'ok', 20000); l = await phone.sent(s3);
  // 그때까지 말하고 있었고 폰은 70분(예정 시각 + 20분)에 스스로 껐다: 소리가 있는 데까지가 수업이다
  eq([s.endedBy, s.endAt - s.startAt, s.gapMs || 0, (await phone.calls('start')).length], ['auto', 70 * 60000, 0, 0], '폰에 남은 소리가 끝나는 때로 정리하고, 녹음을 새로 켜지 않는다');
  ok(joined(l) && l.length === 25 && Math.abs(sum(l) / SEC - 70 * 60) < 2 && s.tx.length === 25, '남은 소리를 모두 한 번씩만 보냈다', [l.length, sum(l) / SEC, s.tx.length]);
  await t.until(async () => !(await phone.rec(s3)), 5000, '폰의 녹음을 지움');
  eq([await phone.gum(), await phone.bug()], [0, ''], '처음부터 끝까지 화면은 마이크를 열지 않았다');
});
