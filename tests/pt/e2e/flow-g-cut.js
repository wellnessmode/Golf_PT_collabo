#!/usr/bin/env node
/* G) 흘러오던 정리 답이 중간에 끊긴다. 반만 온 답은 하나도 쓰지 않고, 저절로 다시 해서 끝난다.
 *   1) 저장 서버의 답만 끊김 → 같은 정리 안에서 다음 서버로 이어 성공
 *   2) 답이 끊기고 다른 길도 모두 막힘(인터넷 끊김) → 예전 모델이나 다른 모델에 묻지 않고, 몇 초 뒤 저절로 다시
 *   3) 정리하는 사이에 폰을 잠그거나 다른 앱을 열어 연결이 끊김 → 보고 있지 않은 동안은 묻지 않고, 돌아오면 저절로 다시 */
'use strict';
const D = require('./data');
require('./lib').flow('g-cut', '정리 답이 중간에 끊김 → 저절로 다시', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  await t.ctx.addInitScript(() => {   // 폰을 잠그거나 다른 앱을 열어 화면이 가려진 때
    window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
  });
  const full = { json: D.LESSON_AI };
  t.okNet.push(['/claude', 'net']);
  t.script.plan = [{ json: D.PLAN }]; t.script.organize = [Object.assign({ cut: '"name":"런지"', clean: true }, full), full];
  t.secrets.texts = D.words(D.SEG1).concat(D.words(D.SEG2));
  const now = Date.now(), at = now - 5 * D.DAY;
  const talk = (seg, q) => ({ q, t: seg.turns.map((x) => (x.sp ? 'B: ' : 'A: ') + x.t).join(' '), eng: 'scribe_v3' });
  const draft = (id, mid, o) => D.session17(id, mid, now - 2 * 3600000, Object.assign({ status: 'draft', tx: [talk(D.SEG1, 1), talk(D.SEG2, 2)], seq: 2, sttOk: 2 }, o));
  const opus = (l) => l.every((r) => /opus/.test(r.json.model)), say = () => t.text('#ai-st');
  const g1 = draft('s_g1', 'm_1', { aiState: 'run' }), g2 = draft('s_g2', 'm_2', { aiState: 'fail', aiErr: '시험' }), g3 = draft('s_g3', 'm_1', { aiState: 'fail', aiErr: '시험' });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_1', '김회원', { consent: D.consent(4, at) }), D.member17('m_2', '이회원', { consent: D.consent(4, at) })], sessions: [g1, g2, g3], ledger: [D.added('m_1', 20, at), D.added('m_2', 20, at)] });

  step('1) 정리하던 중 앱을 다시 열었고, 저장 서버의 답이 반만 온다');
  await t.go('#/review/s_g1');
  let s = await t.waitAi('s_g1', 'ok', 20000);
  const o1 = t.aiCalls('organize');
  ok(o1[0].cut && o1[0].streamed && o1[0].host === t.hosts.store, '첫 답은 흘러오다 끊겼다', o1.map((r) => [r.host === t.hosts.store ? 'store' : 'ai', r.json.model, r.status, r.note]));
  ok(o1.length === 2 && o1[1].host === t.hosts.ai && !o1[1].json.stream && o1[1].json.max_tokens === 16000 && s.ai2.mode === 'v2', '다음 서버가 한 번에 받는 방식(16000)으로 이어서 끝냈다', o1.map((r) => [r.host === t.hosts.store ? 'store' : 'ai', r.json.model, r.json.stream, r.json.max_tokens]));
  eq(s.entries.map((e) => [e.name, e.need]), [['스쿼트', true], ['런지', true]], '온전한 답의 운동만 한 번씩');
  await t.waitPlan('s_g1');

  step('2) 답이 끊기고 다른 길도 모두 막힘');
  t.script.organize = [full]; t.script.cutAll = '"name":"런지"';
  const n = t.aiCalls('organize').length;
  await t.go('#/review/s_g2');
  await page.evaluate(() => { window.NG.S.sessions.filter((x) => x.id === 's_g2')[0].aiTry = 0; });
  await page.locator('#ai-st button').first().click();
  await t.wait(() => { const x = window.NG.M.session('s_g2'); return x.aiState === 'wait' && x.aiTry >= 1; }, null, 25000, '첫 실패 뒤 기다리는 상태(wait)');
  ok(/인터넷 연결이 끊겨 AI 정리를 마치지 못했습니다\. 연결되면 자동으로 다시 시도합니다/.test(await say()), '왜 기다리는지 화면에 적혀 있다', await say());
  step('아무것도 누르지 않아도 몇 초 뒤 스스로 다시 묻는다(그것도 끊긴다)');
  await t.wait(() => { const x = window.NG.M.session('s_g2'); return x.aiState === 'wait' && x.aiTry === 2; }, null, 15000, '두 번째 실패 뒤 기다리는 상태');
  s = await t.s('s_g2');
  const o2 = t.aiCalls('organize').slice(n);
  ok(o2.length && o2.every((r) => r.cut || r.status === 0), '모든 길이 끊겼다', o2.map((r) => [r.host === t.hosts.store ? 'store' : 'ai', r.json.model, r.status, r.note]));
  ok(opus(o2) && o2.filter((r) => r.host === t.hosts.store).length === 2, '끊겼다고 예전 모델이나 Sonnet 이 대신 정리하지 않는다: 두 번 다 고른 모델에만 물었다', o2.map((r) => r.json.model));
  ok(o2.some((r) => r.cut), '그중 흘러오던 답은 첫 운동까지 도착한 뒤 끊겼다', o2.map((r) => r.note));
  eq([s.entries, s.ai2 || null, s.summary, s.coaching, s.uncertain || []], [[], null, '', '', []], '반만 온 답은 운동·요약·코칭 어디에도 들어가지 않았다');
  eq(await t.cards(), [], '화면에도 운동이 없다');
  await t.shot('1-waiting');
  t.script.cutAll = false;
  const m = t.aiCalls('organize').length, t0 = Date.now();
  step('연결이 돌아오면 저절로 끝난다(아무것도 누르지 않음)');
  s = await t.waitAi('s_g2', 'ok', 40000);
  ok(t.aiCalls('organize').length === m + 1, '한 번 더 불러 성공(' + Math.round((Date.now() - t0) / 1000) + '초 뒤)', t.aiCalls('organize').slice(m).map((r) => [r.host === t.hosts.store ? 'store' : 'ai', r.json.model, r.status]));
  eq(s.entries.map((e) => [e.name, e.need]), [['스쿼트', true], ['런지', true]], '온전한 답이 제안으로 들어옴');
  eq((await t.cards()).map((c) => c.name), ['스쿼트', '런지'], '화면에 제안 둘');
  ok(s.ai2.mode === 'v2' && /AI 정리: Opus 5\.6/.test(await t.text('#tx-card')) && !/이유|기존 모델/.test(await say()), '새 모델이 정리했다', await say());
  await t.waitPlan('s_g2');

  step('3) 정리하는 사이에 폰을 잠가 연결이 끊긴다: 잠겨 있는 동안은 묻지 않고, 화면을 다시 켜면 저절로 이어서 한다');
  t.script.cutAll = '"name":"런지"'; const k = t.aiCalls('organize').length;
  await t.go('#/review/s_g3');
  await page.locator('#ai-st button').first().click();
  await t.wait(() => window.NG.M.session('s_g3').aiState === 'run', null, 8000, '정리 시작'); await page.evaluate(() => window.__hide(true));
  await t.wait(() => { const x = window.NG.M.session('s_g3'); return x.aiState === 'wait' && x.aiTry === 1; }, null, 15000, '끊긴 뒤 기다리는 상태');
  t.script.cutAll = false; t.script.plan = [{ abort: true }]; const k1 = t.aiCalls('organize').length, p1 = t.aiCalls('plan').length; await t.sleep(5000);
  eq([t.aiCalls('organize').length - k1, (await t.s('s_g3')).aiState], [0, 'wait'], '화면이 꺼진 동안은 묻지 않는다(또 끊겨 헛돈이 든다)');
  await page.evaluate(() => window.__hide(false));
  s = await t.waitAi('s_g3', 'ok', 15000); ok(opus(t.aiCalls('organize').slice(k)) && t.aiCalls('organize').length === k1 + 1, '화면을 켜자마자 한 번 물어 끝났다', t.aiCalls('organize').slice(k).map((r) => [r.json.model, r.status, r.note]));
  eq(s.entries.map((e) => e.name), ['스쿼트', '런지'], '온전한 답의 운동');
  // 끊긴 요청을 크롬은 그 자리에서 스스로 한 번 더 보내고 사파리는 보내지 않는다. 앱이 3초 뒤에 다시 묻기 전까지 온 것은 모두 끊는다
  await t.until(async () => t.aiCalls('plan').length > p1, 8000, '계획을 묻는다'); await t.sleep(1000); const cut = t.aiCalls('plan').length - p1; t.script.plan = [{ json: D.PLAN }];
  await t.waitPlan('s_g3'); const pl = t.aiCalls('plan').slice(p1);
  eq([pl.slice(0, cut).every((r) => r.note === 'abort'), pl.slice(cut).map((r) => r.status), opus(pl), (await t.s('s_g3')).next.items.length > 0], [true, [200], true, true], '다음 수업 계획도 끊기면 스스로 한 번 더 받아 온다');
  await t.go('#/review/s_g2');

  step('확인하지 않은 제안이 남은 채로 확정');
  await t.answer('스쿼트', 'aiOk');
  await t.act('finalize').click(); await t.sheet(/수업 확인이 아직 없습니다/); await page.locator('#sheet-root [data-act="finalizeGo"]').click();
  await t.sheet(/음성에서 찾은 운동 1개를 아직 확인하지 않았습니다/);
  eq((await t.s('s_g2')).status, 'draft', '남은 제안이 있으면 먼저 묻는다');
  await page.locator('#sheet-root [data-act="finDrop"]').click();
  await t.sheet(/확신하지 못한 운동 1개.*랫풀다운/); await page.locator('#sheet-root [data-act="finSusSkip"]').click();   // 근거가 없던 운동도 한 번 묻는다
  await t.wait(() => window.NG.M.session('s_g2').status === 'done', null, 6000, '확정');
  const pay = await t.payload('s_g2');
  eq([(await t.s('s_g2')).entries.map((e) => e.name), pay.ex.map((x) => x[0]), (await t.pack('m_2')).remain], [['스쿼트'], ['스쿼트'], 20], '맞음으로 확인한 것만 남고, 수업 확인이 없으니 차감도 없다');
  ok(!/런지|랫풀다운/.test(JSON.stringify(pay)), '회원 리포트 내용에 확인하지 않은 런지 이야기가 없다', pay);
});
