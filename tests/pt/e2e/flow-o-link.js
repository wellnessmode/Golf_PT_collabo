#!/usr/bin/env node
/* O) 회원 운동일지 주소와 횟수: 앱과 주소의 회차가 같다 · 올리는 사이에 고친 것도 올라간다 · 올리기가 끝나도 치던 칸이 닫히지 않는다 ·
      계획 칸을 만지는 동안에는 AI 계획이 기다린다 · 다시 고치는 수업의 사진 삭제 · 인터넷 없이 끈 주소는 연결된 뒤 지워진다 */
'use strict';
const D = require('./data');
require('./lib').flow('o-link', '운동일지 주소와 횟수', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, day = D.DAY, now = Date.now(), at = now - 20 * day;
  const RID = 'e2eTestRid0123456789abcdef', KEY = '/ptr/' + RID + '.json', PH = (n) => 'ptm/e2eMediaTok00001/s_b/' + n + '.jpg';
  const PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64');
  const mk = (id, ago, o) => D.session17(id, 'm_o', now - ago * day, Object.assign({ no: null, tot: 20, entries: [D.entry17('스쿼트', '하체', [[20, 10], [20, 10], [20, 10]])], summary: '하체 위주로 진행했습니다.' }, o));
  const a = mk('s_a', 9), b = mk('s_b', 5), c = mk('s_c', 1, { status: 'draft', next: { focus: '하체', by: 'rule', items: [{ name: '데드리프트', part: '하체', unit: 'rep', sets: 3, reps: 10, w: 12, note: '' }, { name: '런지', part: '하체', unit: 'rep', sets: 3, reps: 10, w: null, note: '' }] } });
  b.entries[0].media = [{ k: PH('e1'), t: 'p', at, up: 1 }, { k: PH('e2'), t: 'p', at, up: 1 }]; b.confirm = { m: 'trainer', at: b.endAt, by: '박트레이너' };
  // 사진 파일은 흉내 서버가 다루지 않으므로 여기서 답한다
  const dels = []; let slow = 0;
  await t.ctx.route('**/ptm/**', (r) => { if (r.request().method() === 'DELETE') { dels.push(new URL(r.request().url()).pathname.replace(/^.*\/ptm\//, 'ptm/')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); } return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  await t.ctx.route('**/__w/ptr/**', async (r) => { if (slow && r.request().method() === 'PUT') await t.sleep(slow); return r.continue().catch(() => { }); });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_o', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at })], sessions: [a, b, c],
    ledger: [D.added('m_o', 20, at), { id: 'l_prior', memberId: 'm_o', type: 'prior', qty: -3, note: '', at }, D.usedBy(b)] });
  const puts = () => t.requests('object').filter((r) => r.method === 'PUT' && r.path === KEY), done = () => t.wait(() => !window.NG.Live.isPending('m_o'), null, 12000, '올리기 끝');
  const big = async () => { await t.go('#/member/m_o'); return Number(await t.text('.remain-n')); };
  const inLog = async () => { const p = await t.openPage(t.app + 'log.html?i=' + RID), n = Number(await t.text('.st-no b', p)); await t.shot('log', p); await p.close(); return n; };

  step('확인 없이 확정했던 앞 수업을 나중에 확인한다: 앱과 주소의 회차가 같다');
  eq(await big(), 4, '확인 전: 앱의 진행한 회차');
  await t.go('#/review/s_a'); await t.act('confirmPaper').click(); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => window.NG.Live.isPending('m_o'), null, 3000, '올릴 것으로 표시'); await done();
  eq([await big(), await inLog()], [5, 5], '앱의 진행한 회차 = 회원 주소의 큰 숫자');
  eq(puts().pop().json.ss.map((x) => x.no), [5, 4], '수업마다 회차가 다르다(시작 시각 순서)');

  step('올리는 사이에 또 고친다');
  slow = 1500; await t.go('#/review/s_a');
  const n0 = puts().length;
  await page.evaluate(() => { const M = window.NG.M, s = M.session('s_a'); s.entries[0].sets[2].done = false; M.putSession(s); });
  await t.sleep(3700);   // 3초 뒤 첫 올리기가 나갔고 아직 끝나지 않았다
  await page.evaluate(() => { const M = window.NG.M, s = M.session('s_a'); s.entries[0].sets[1].done = false; M.putSession(s); });
  await t.until(() => puts().length >= n0 + 2, 12000, '두 번째 올리기'); await done(); slow = 0;
  ok(/1세트/.test(puts().pop().json.ss[1].ex[0][2]), '회원 주소에 마지막으로 고친 내용이 있다', puts().pop().json.ss[1].ex[0]);

  step('글을 치는 동안 올리기가 끝난다');
  const n1 = puts().length, ta = page.locator('#app [data-inp="sfield"][data-f="summary"]');
  await ta.click(); await ta.press('End'); await page.keyboard.type(' 자세가 좋아졌습니다.');
  await t.until(() => puts().length > n1, 8000, '올리기'); await done(); await t.sleep(200);
  eq(await page.evaluate(() => (document.activeElement.getAttribute('data-f'))), 'summary', '치던 칸이 그대로 있다');
  await page.keyboard.type(' 다음에도 이어 갑니다.');
  ok(/좋아졌습니다\. 다음에도 이어 갑니다\.$/.test((await t.s('s_a')).summary), '이어서 친 글이 들어간다', (await t.s('s_a')).summary);

  step('계획 칸에 커서가 있을 때 AI 계획이 온다');
  t.script.plan = [{ json: D.PLAN, delay: 900 }];
  await t.go('#/review/s_c');
  const w0 = page.locator('#plan-edit [data-k="w"][data-i="0"]'), next = async () => (await t.s('s_c')).next.items.map((x) => [x.name, x.w]);
  const ask = () => page.evaluate(() => { window.NG._t.planAi('s_c'); });
  await ask(); await w0.click(); await t.until(() => t.aiCalls('plan').length === 1 && t.aiCalls('plan')[0].status === 200, 6000, '계획 답'); await t.sleep(700);
  eq((await next())[0], ['데드리프트', 12], '커서가 있는 동안에는 계획이 바뀌지 않는다');
  await page.evaluate(() => document.activeElement.blur()); await t.waitPlan('s_c');
  eq((await next()).map((x) => x[0]), ['시티드 로우', '플랭크'], '손대지 않고 나오면 AI 계획이 들어간다');
  await t.wait(() => (document.querySelector('#plan-edit [data-k="name"]') || {}).value === '시티드 로우', null, 3000, '화면의 계획');
  await page.evaluate(() => { const s = window.NG.M.session('s_c'); s.next = { focus: '', by: 'rule', items: [{ name: '데드리프트', part: '하체', unit: 'rep', sets: 3, reps: 10, w: 12, note: '' }] }; s.planState = ''; window.NG.render(true); });
  await ask(); await w0.click(); await t.until(() => t.aiCalls('plan').length === 2 && t.aiCalls('plan')[1].status === 200, 6000, '두 번째 계획 답'); await t.sleep(400);
  await w0.fill('60'); await t.sleep(400); await page.evaluate(() => document.activeElement.blur()); await t.waitPlan('s_c');
  eq(await next(), [['데드리프트', 60]], '친 무게는 보고 있던 운동에 들어가고, 고친 계획은 AI가 바꾸지 않는다');
  await page.evaluate(() => { window.NG.M.session('s_c').next = { focus: '', by: 'ai', items: [{ name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '' }, { name: '데드리프트', part: '하체', unit: 'rep', sets: 3, reps: 10, w: 12, note: '' }] }; });
  await w0.fill('70');
  eq(await next(), [['플랭크', null], ['데드리프트', 70]], '화면을 그린 뒤 줄 순서가 바뀌어도 보이는 운동이 고쳐진다');

  step('다시 고치는 수업에서 사진을 지운다');
  const st0 = puts().pop().json.st;
  await t.go('#/review/s_b'); await page.evaluate(() => window.NG._t.reopen(window.NG.M.session('s_b')));
  const n2 = puts().length;
  await t.act('mediaDel', '[data-k="' + PH('e1') + '"]').click(); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.until(() => dels.indexOf(PH('e1')) >= 0, 5000, '사진 삭제 요청'); await t.until(() => puts().length > n2, 10000, '올리기'); await done();
  const pay = puts().pop().json;
  eq(pay.ss[0].ex[0][7], [[PH('e2'), 'p']], '회원 주소에서 지운 사진만 빠진다');
  eq([pay.st.done, pay.st.m4, pay.st.parts], [st0.done, st0.m4, st0.parts], '다시 고치는 동안에도 누적 기록이 줄지 않는다');

  step('인터넷 없이 주소를 끈다 → 연결되면 지운다');
  dels.length = 0; await t.go('#/member/m_o'); await t.ctx.setOffline(true);
  await t.act('liveOff').click(); await t.sheet(/사진·영상 1개/); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => /이어서 지웁니다/.test(document.querySelector('#toast-root').textContent), null, 5000, '나중에 지운다는 알림'); await t.shot('off');
  ok(!(await page.evaluate(() => window.NG.M.member('m_o').rid)) && t.server.state.objects.has(KEY.slice(1)), '앱에서는 주소가 꺼졌고 서버에는 아직 있다');
  t.okNet.push([KEY, 'net']);
  await t.ctx.setOffline(false);
  await t.until(() => !t.server.state.objects.has(KEY.slice(1)) && dels.indexOf(PH('e2')) >= 0, 10000, '연결된 뒤 지우기');
  await t.wait(() => !window.NG.Live.trashLeft(), null, 5000, '지울 것이 남지 않음');
  eq((await t.db('kv')).filter((x) => x.key === 'delQ').map((x) => x.val), [[]], '지울 것 목록이 비었다');
});
