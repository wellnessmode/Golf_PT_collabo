#!/usr/bin/env node
/* P) 따로 고친 것들이 맞물리는 자리: 지난 수업을 나중에 채울 때의 숫자 · 직접 고친 글에 남은 운동 알림 · AI가 손 입력 운동에 붙인 피드백 · 지운 운동의 사진 ·
      회차가 어디서나 같음 · 말로 정리 녹음의 하루 한도 · 동의 없는 회원의 밀린 녹음 */
'use strict';
const D = require('./data');
require('./lib').flow('p-together', '따로 고친 것들이 맞물리는 자리', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, day = D.DAY, now = Date.now(), at = now - 60 * day;
  const RID = 'e2eTestRid0123456789abcdeg', PH = 'ptm/e2eMediaTok00002/s_ph/e1.jpg', PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64');
  const mk = (id, ago, o, mid) => D.session17(id, mid || 'm_a', now - ago * day, Object.assign({ no: null, tot: 20 }, o));
  const SQ = (w) => D.entry17('스쿼트', '하체', [[w, 12]]);
  const early = mk('s_1', 20, { entries: [SQ(20)] }), late = mk('s_9', 1, { entries: [SQ(40)] });
  const mid = mk('s_5', 10, { status: 'draft', aiState: 'ok', ai2: { v: 2, q: 'good', why: '', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [], seen: ['런지'] }, edited: { summary: 1 }, summary: '스쿼트와 런지를 했습니다.',
    entries: [D.entry17('데드리프트', '하체', [[30, 10]]), { id: 'n_l', name: '런지', part: '하체', unit: 'rep', sets: [{ w: null, r: 10, done: false }], note: '', src: 'ai', aiNew: true, need: true, ai: { q: '런지 할게요', seg: 1, conf: 'high', said: '런지' }, fb: { w: '', f: '', c: [] } }] });
  const fb = mk('s_fb', 6, { status: 'draft', aiState: '', entries: [SQ(20)], tx: [{ q: 1, t: D.words(D.SEG1).join(' '), at: 0, eng: 'scribe_v3' }, { q: 2, t: D.words(D.SEG2).join(' '), at: 60000, eng: 'scribe_v3' }], seq: 2, sttOk: 2 });
  const ph = mk('s_ph', 3, { entries: [SQ(20), Object.assign(D.entry17('런지', '하체', [[null, 10]]), { media: [{ k: PH, t: 'p', at, up: 1 }] })], summary: '스쿼트를 했습니다.' });
  ph.confirm = { m: 'trainer', at: ph.endAt, by: '박트레이너' }; early.confirm = { m: 'trainer', at: early.endAt, by: '박트레이너' };
  const nc = mk('s_nc', 1, { status: 'draft', aiState: '', entries: [], seq: 1 }, 'm_n');
  const dels = [];
  await t.ctx.route('**/ptm/**', (r) => { if (r.request().method() === 'DELETE') dels.push({ k: new URL(r.request().url()).pathname.replace(/^.*\/ptm\//, 'ptm/'), puts: puts().length }); return r.request().method() === 'DELETE' ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  const puts = () => t.requests('object').filter((r) => r.method === 'PUT' && r.path.indexOf('/ptr/' + RID) >= 0 && r.status === 200);
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at }), D.member17('m_n', '이회원')], sessions: [early, late, mid, fb, ph, nc],
    ledger: [D.added('m_a', 20, at), D.usedBy(early), D.usedBy(ph)], audio: [{ id: 'a_nc', sessionId: 's_nc', seq: 1, at: now - 60000, eng: '', bytes: 5000, info: null }] });
  const toast = () => page.evaluate(() => (document.querySelector('#toast-root') || {}).textContent || '');
  const inSheet = (a) => page.locator('#sheet-root [data-act="' + a + '"]');

  step('녹음 동의가 없는 회원의 밀린 녹음');
  await t.until(async () => !(await t.db('audio')).length, 8000, '녹음을 지움');
  eq([t.requests('stt').length, await page.evaluate(() => window.NG._t.Q.items.length)], [0, 0], '보내지 않고 지운다');

  step('지난 수업을 나중에 채운다');
  await t.go('#/review/s_5'); await page.evaluate(() => window.NG.A.addEx({ getAttribute: () => null }));
  await t.sleep(300); await inSheet('exPick').filter({ hasText: /^스쿼트하체$/ }).first().click(); await t.sleep(300);
  eq((await t.s('s_5')).entries.find((e) => e.name === '스쿼트').sets.map((x) => x.w), [20], '그 뒤에 한 수업(40kg)이 아니라 앞 수업(20kg)의 숫자가 들어간다');

  step('직접 고친 요약에 아님으로 뺀 운동이 남아 있다');
  await t.answer('런지', 'aiNo'); await t.sleep(200);
  ok(/직접 고친 요약에 런지 이야기가 남아 있습니다/.test(await toast()), '남아 있다고 알린다', await toast());
  eq((await t.s('s_5')).summary, '스쿼트와 런지를 했습니다.', '직접 고친 글은 바꾸지 않는다');

  step('AI가 손 입력 운동에 붙인 피드백이 아님으로 뺀 운동을 말한다');
  t.script.organize = [{ json: D.organize({ exercises: [D.LUNGE], feedback_manual: [{ name: '스쿼트', quote: '일어날 때 무릎이 안쪽으로 모이지 않게', well: '앉는 깊이가 깊어졌습니다.', fix: '런지처럼 무릎을 발끝 방향으로 둡니다.', cues: [] }] }) }];
  t.script.plan = [{ json: D.PLAN }];
  await t.go('#/review/s_fb'); await t.act('reorganize').click(); await t.waitAi('s_fb', 'ok', 20000); await t.waitPlan('s_fb');
  const sq = async () => { const f = (await t.s('s_fb')).entries.find((e) => e.name === '스쿼트').fb; return [f.w, f.f]; };
  eq(await sq(), ['앉는 깊이가 깊어졌습니다.', '런지처럼 무릎을 발끝 방향으로 둡니다.'], '확인 전에는 그대로');
  await t.answer('런지', 'aiNo'); await t.sleep(200);
  eq(await sq(), ['앉는 깊이가 깊어졌습니다.', ''], '런지를 말하는 줄만 빠진다');

  step('회차는 앱의 목록·수업 화면·회원 주소에서 같다');
  await t.go('#/member/m_a'); await page.locator('[data-act="ledgerForm"]').first().click(); await page.locator('#sheet-root [data-v="prior"]').click(); await page.fill('#lf-qty', '12'); await inSheet('ledgerSave').click();
  await t.until(() => puts().length > 0, 9000, '이전 진행을 넣으면 주소도 새로 올라간다');
  const big = Number(await t.text('.remain-n')), rows = await page.$$eval('a.row[href="#/review/s_ph"], a.row[href="#/review/s_1"]', (l) => l.map((x) => (/(\d+)회차/.exec(x.querySelector('.row-s').textContent) || [])[1]).map(Number)), pay = puts().pop().json;
  eq([big, rows, pay.st.done, pay.ss.map((x) => x.no)], [14, [14, 13], 14, [null, 14, 13]], '진행한 회차 14, 수업은 14회차와 13회차, 차감 없이 확정한 수업은 회차가 없다');

  step('확정한 일지를 고치며 사진이 있는 운동을 지운다');
  await t.go('#/review/s_ph'); await page.evaluate(() => window.NG._t.reopen(window.NG.M.session('s_ph'))); await t.sleep(200);
  await page.locator('#entries .ex').filter({ hasText: '런지' }).locator('[data-act="delEntry"]').first().click(); await t.sheet(/사진·영상도 지웁니다/); await inSheet('confirmOk').click(); await t.sleep(700);
  eq([dels.length, await page.evaluate(() => window.NG.Live.trashLeft())], [0, 1], '회원에게 아직 보이는 동안에는 지우지 않고 적어 둔다');
  const n0 = puts().length; await t.act('finalize').click(); await t.wait(() => window.NG.M.session('s_ph').status === 'done', null, 6000, '확정');
  await t.until(() => dels.length === 1, 12000, '사진 지우기');
  await t.wait(() => window.NG.Live.trashLeft() === 0, null, 5000, '지웠다는 답을 받아 적어 둔 것도 지운다');
  eq([dels[0].k, dels[0].puts > n0, await page.evaluate(() => window.NG.Live.trashLeft())], [PH, true, 0], '바뀐 일지를 올린 다음에 지운다');

  step('말로 정리한 녹음: 오늘 받아쓰기 횟수를 다 썼다');
  await page.evaluate(() => { const A = window.NG.AI; A.__stt = A.stt; A.stt = async () => { const e = new Error('오늘 한도'); e.budget = true; throw e; }; });
  await t.go('#/review/s_fb'); await page.evaluate(() => window.NG.A.recap()); await page.waitForSelector('#recap-t'); await t.act('recapMic').click(); await t.wait(() => /다 말했으면/.test(document.querySelector('#recap-ctl').textContent), null, 8000, '녹음'); await t.sleep(1500); await t.act('recapMic').click();
  await t.sheet(/오늘 받아쓰기 횟수를 다 썼습니다.*앱을 닫으면 사라집니다/); ok(await inSheet('recapAgain').count() === 1, '녹음을 버리지 않고, 이 앱을 열어 둔 동안만 남는다고 말한다');
  await page.evaluate(() => { const A = window.NG.AI; A.stt = A.__stt; }); t.script.stt = [{ dur: 3, turns: [{ sp: 0, t: '스쿼트 자세가 좋았습니다' }] }]; await t.sleep(500); await inSheet('recapAgain').click();
  await t.wait(() => /자세가 좋았습니다/.test(document.querySelector('#recap-t').value), null, 8000, '다시 받아쓰기'); ok(true, '다시 누르면 그 녹음이 글이 된다');
});
