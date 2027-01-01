#!/usr/bin/env node
/* ZZG) 아이폰의 사파리로 하는 수업에서 화면을 끈 사이에 폰이 그 화면을 말없이 닫음: 꺼진 화면에서도 서버로 신호를 보내다가 사라진다 → 다시 열면 이어 녹음하고, 언제 비었고 어떻게 사라졌는지 남는다 → 검토 화면이 그 시각을 말한다.
 *      사파리가 언제 화면을 닫는지는 폰에서만 볼 수 있다. 여기서는 떠난다는 말을 앱이 듣지 못하게 하고 다른 주소로 옮긴다 */
'use strict';
const D = require('./data');
const tab = require('./safari-tab');
require('./lib').flow('zzg-gone', '사파리가 녹음하던 화면을 닫음', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, push = (op) => t.requests('pt-push').filter((r) => !op || r.op === op), last = (op) => (push(op).slice(-1)[0] || {}).push || {};
  t.script.push = 2; t.script.far = 1; t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }]; t.script.sttDefault = { text: '' };
  await tab.install(t);
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });

  step('화면을 끈다: 신호는 이어서 간다');
  const sid = await t.startLesson('m_a'), rl = () => page.evaluate(() => JSON.parse(localStorage.getItem('ngpt_rl') || 'null')); await t.until(() => push('beat').length, 5000, '첫 신호'); await page.evaluate(async () => { await window.NG.DB.kvSet('dark', { tab: Date.now() - 1000 }); window.__hide(true); });
  await t.until(async () => { const x = await rl(); return x && x.hid && x.sig && x.sig[0] >= 1; }, 25000, '꺼진 화면에서 닿은 신호를 적어 둠'); eq([push('hid').length, last('beat').far, last('beat').st], [0, 1, 'rec'], '멈췄다고 하지 않는다');

  step('폰이 그 화면을 말없이 닫았다가, 한참 뒤에 다시 열린다');
  const run = last('beat').run; await page.evaluate(() => { window.__kill = 1; }); await page.goto(t.base + '/__blank'); const t0 = Date.now(); await t.sleep(21000);
  await page.goto(t.app, { waitUntil: 'load' }); await t.wait(() => window.NG && window.NG.Rec && window.NG.Rec.isOn(), null, 20000, '다시 열면 녹음이 이어짐');
  let s = await t.s(sid); const g = (s.recLog || []).filter((x) => x.k === 'gone'); eq([g.length, /^dark navigate/.test((g[0] || {}).v)], [1, true], '화면이 꺼진 채 사라졌다고 남는다: ' + JSON.stringify(g)); ok(Math.abs(g[0].t - t0) < 12000, '살아 있던 마지막 때', g[0].t - t0);
  ok(s.recLog.some((x) => x.k === 'start') && s.recLog.some((x) => x.k === 'hidden'), '그때까지 생긴 일도 남는다', s.recLog.map((x) => x.k)); ok(s.recSig && s.recSig[0] >= 1 && s.recSig[1] === 0, '꺼진 화면에서 닿은 신호의 수', s.recSig);
  eq(await page.evaluate(() => window.NG.darkOk()), 0, '화면을 꺼도 이어지는 폰이라고 적어 두었던 것을 지운다');
  const big = (s.holes || []).slice(-1)[0]; ok(big && big[1] - big[0] > 20000 && Math.abs(big[1] - Date.now()) < 15000, '비어 있던 때가 시각으로 남는다', s.holes); ok(/\d\d:\d\d/.test(await t.text('#recbar')), '녹음 줄도 말한다', await t.text('#recbar')); await t.until(() => push('end').some((r) => r.push.run === run && r.push.far === 1), 6000, '앞의 녹음은 끝났다고 서버에 알린다'); await t.shot('1-back');

  step('수업을 마치면, 비어 있던 시각을 검토 화면 맨 위에서 말한다');
  await page.evaluate((id) => { const M = window.NG.M, x = M.session(id); x.startAt = Date.now() - 50 * 60000; x.holes = [[x.startAt + 25000, x.startAt + 25000 + 40 * 60000]]; x.gapMs = 40 * 60000; M.touchSession(x); }, sid); await t.endLesson(); await t.wait(() => document.querySelector('#hole-card'), null, 9000, '비어 있던 시각 칸');
  const hc = await t.text('#hole-card'); ok(/녹음이 40분 비어 있습니다/.test(hc) && /\d\d:\d\d부터 \d\d:\d\d까지/.test(hc) && /한 운동은 적히지 않았습니다/.test(hc) && await page.locator('#hole-card [data-act="recap"]').isVisible() && await t.act('addEx').isVisible(), '언제 비었고 무엇을 하면 되는지', hc); await t.shot('2-review');
});
