#!/usr/bin/env node
/* ZC) 글을 치는 사이에 답이 들어와도: 바뀐 카드는 세트 줄까지 보고 다시 묻는다 · 예전 줄로 돌아간 카드의 맞음·아님도 알려 준다 ·
      피드백 칸에 적은 글과 같은 답으로는 괜한 알림을 띄우지 않는다 · 카드 차례가 바뀌지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zc-typing', '치는 사이에 들어온 답: 세트 줄 · 예전 줄 · 피드백 칸 · 카드 차례', { mode: 'scribe' }, async (t) => {
  const { page, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const sess = (id, entries) => { const tx = [D.SEG1, D.SEG2].map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })), s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, { status: 'draft', no: null, planState: '', aiState: '', next: { focus: '', items: [], by: 'rule' }, tx, seq: tx.length, sttOk: tx.length, aiTx: tx.length, entries: entries || [] }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const roll = (id) => [D.entry17('폼롤러', '기타', [[null, 10]], { id: id + '_폼롤러' })];
  const planned = (id) => { const e = D.entry17('런지', '하체', [[null, 10], [null, 10]], { id: id + '_런지', src: 'manual', touched: false }); e.sets.forEach((x) => { x.done = false; }); return e; };
  const rows = [sess('own', roll('own')), sess('row', roll('row').concat([planned('row')])), sess('fbox', roll('fbox')), sess('order', roll('order'))];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at)].concat(rows.map(D.usedBy)), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  await t.fastSegments();
  const toast = () => t.text('#toast-root');
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const st = async (sid) => (await t.s(sid)).status, cards = async () => (await t.cards()).map((c) => c.name + (c.need ? '?' : ''));
  const called = (n) => t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'), done = async (sid) => { await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(300); };
  const again = async (sid, json, delay) => { t.script.organize = [{ json: D.organize(json), delay: delay || 0 }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await called(n); if (!delay) await done(sid); };
  const card = (name) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) }), memo = async (sid) => { await page.locator('#entries [data-inp="enote"][data-e="' + sid + '_폼롤러"]').click(); await page.keyboard.type('등 풀기'); };
  const five = Object.assign({}, D.SQUAT, { sets: Array.from({ length: 5 }, () => ({ w: 20, r: 12 })) });

  step('바뀐 카드에 메모를 적으면 요약 줄은 새 숫자로 다시 쓰인다. 펼쳐 둔 세트 줄이 예전 그대로이면 맞음을 눌러도 다시 묻는다');
  await open('own'); await again('own', { exercises: [D.SQUAT, D.LUNGE] }); await card('스쿼트').locator('.need-ed > summary').click(); await again('own', { exercises: [five, D.LUNGE] }, 700); await memo('own'); await t.waitAi('own', 'ok'); await t.sleep(300);
  await card('스쿼트').locator('[data-inp="enote"]').click(); await page.keyboard.type('깊이 좋음'); await t.sleep(300); eq([/5세트/.test(await card('스쿼트').locator('.need-sum').textContent()), await card('스쿼트').locator('[data-inp="setw"]').count()], [true, 3], '(요약 줄만 새 숫자이고 세트 줄은 3개)');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(400); eq([await cards(), await card('스쿼트').locator('[data-inp="setw"]').count(), /확인한 뒤 맞음을 다시/.test(await toast())], [['폼롤러', '스쿼트?', '런지?'], 5, true], '세트 줄이 바뀐 카드도 보여 주고 다시 묻는다');
  await t.answer('스쿼트', 'aiOk'); await t.sleep(300); eq([await cards(), (await t.s('own')).entries.filter((e) => e.name === '스쿼트')[0].note], [['폼롤러', '스쿼트', '런지?'], '깊이 좋음'], '보고 누르면 확인되고, 적은 메모는 남는다');

  step('손으로 넣은 줄로 만든 제안이 새 정리에서 빠져 예전 줄로 돌아갔다: 화면에 남은 카드의 맞음·아님도 말없이 헛돌지 않는다');
  for (const act of ['aiOk', 'aiNo']) {
    await open('row'); await again('row', { exercises: [D.SQUAT, D.LUNGE] }); eq(await cards(), ['폼롤러', '스쿼트?', '런지?'], '(손으로 넣은 줄이 제안이 되고, 수업에서 한 차례대로 놓인다)'); await again('row', { exercises: [D.SQUAT] }, 700); await memo('row'); await t.waitAi('row', 'ok'); await t.sleep(300);
    eq([await card('런지').locator('[data-act="' + act + '"]').count(), (await t.s('row')).entries.filter((e) => e.name === '런지').map((e) => !!e.need)], [1, [false]], '(화면에는 카드가 남아 있고 자료는 예전 줄이다)');
    await card('런지').locator('[data-act="' + act + '"]').click(); await t.sleep(300); eq([await cards(), /자리가 바뀌었습니다/.test(await toast()), await t.sheetTitle()], [['폼롤러', '스쿼트?', '런지'], true, ''], '예전 줄로 돌아간 카드의 ' + (act === 'aiOk' ? '맞음' : '아님'));
  }

  step('피드백 글 칸에 글을 적는 사이에 같은 답이 다시 와도 한 번에 확정된다');
  await open('fbox'); await again('fbox', { exercises: [D.SQUAT] }); await t.answer('스쿼트', 'aiOk'); await t.sleep(200); await again('fbox', { exercises: [D.SQUAT] }, 700);
  await card('폼롤러').locator('details.fb > summary').click(); await card('폼롤러').locator('[data-inp="efb"]').first().click(); await page.keyboard.type('등이 잘 풀렸습니다'); await t.waitAi('fbox', 'ok'); await t.sleep(400);
  await fin(); eq([await st('fbox'), await t.sheetTitle(), /새로 들어온/.test(await toast()), (await t.s('fbox')).entries[0].fb.w], ['done', '', false, '등이 잘 풀렸습니다'], '괜한 알림 없이 확정하고, 적은 글이 남는다');

  step('제안 카드의 칸에 커서가 있을 때 같은 답이 다시 와도 카드 차례는 그대로다');
  await open('order'); await again('order', { exercises: [D.SQUAT, D.LUNGE] }); eq(await cards(), ['폼롤러', '스쿼트?', '런지?'], '(첫 정리)'); await card('런지').locator('.need-ed > summary').click(); await again('order', { exercises: [D.SQUAT, D.LUNGE] }, 700);
  await card('런지').locator('[data-inp="enote"]').click(); await t.waitAi('order', 'ok'); await t.sleep(400); eq((await t.s('order')).entries.map((e) => e.name), ['폼롤러', '스쿼트', '런지'], '다시 만든 제안은 있던 자리에 둔다');
  await fin(); eq([/운동 2개를 아직 확인하지 않았습니다/.test(await t.sheetTitle()), /새로 들어온/.test(await toast())], [true, false], '괜한 알림 없이 바로 묻는다');
});
