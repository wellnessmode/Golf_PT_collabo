#!/usr/bin/env node
/* ZZO) 수업 시간 50 · 70 · 25 · 35분. 큰 단추는 50분이고 그 아래에 나머지가 따로 있다 · 누른 길이가 회원 고르기, 남은 횟수 창, 동의 창, 동의서를 지나 그 수업에 적힌다 · 다음 수업은 다시 50분부터다 ·
 *      예전 설정에 남은 수업 시간(1분)은 읽지 않는다 · 수업 메뉴에서 바꾼다(벌써 지난 길이로는 안 된다) · 25분·35분 수업은 끝나기 전에 30초를 세고, 잘못 누른 것이면 50분으로 바꾼다 · 수업 중에는 시작 단추가 없다 */
'use strict';
const D = require('./data');
require('./lib').flow('zzo-length', '수업 시간 고르기(50·70·25·35분)', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 30 * D.DAY, MIN = 60000;
  t.secrets.names.push('박회원', '최회원');
  await t.seed({
    settings: Object.assign({}, D.SETTINGS17, { lessonMin: 1 }),
    members: [D.member17('m_a', '김회원', { consent: D.consent(6, at) }), D.member17('m_z', '이회원', { consent: D.consent(6, at) }), D.member17('m_o', '박회원', { consent: D.consent(3, at) }), D.member17('m_s', '최회원', { consent: D.consent(3, at) })],
    sessions: [], ledger: [D.added('m_a', 20, at), D.added('m_z', 10, at), { id: 'p_z', memberId: 'm_z', type: 'prior', qty: -10, note: '', at }, D.added('m_o', 20, at), D.added('m_s', 20, at)]
  });
  const inSheet = (a, x) => page.locator('#sheet-root [data-act="' + a + '"]' + (x || '')), len = (v) => '[data-v="' + v + '"]', toast = () => t.text('#toast-root'), quiet = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });
  const live = () => page.evaluate(() => { const s = window.NG.M.live(); return s && { id: s.id, mid: s.memberId, plan: s.planMin, extra: s.extraMin || 0, end: (window.NG.M.plannedEnd(s) - s.startAt) / 60000 }; });
  const begun = async (mid) => { await t.wait((m) => { const s = window.NG.M.live(); return s && s.memberId === m && /^#\/lesson\//.test(location.hash) && !!document.querySelector('#recbar'); }, mid, 9000, '수업 화면'); return (await live()).plan; };
  const starts = () => page.$$eval('main .start-btns button', (l) => l.map((b) => b.textContent.trim()));
  const cancel = async () => { await page.evaluate(() => { location.hash = '#/lesson/' + window.NG.M.live().id; }); await page.waitForSelector('#recbar'); await t.act('lessonMenu').click(); await inSheet('cancelLesson').click(); await t.sheet(/되돌릴 수 없습니다\.\s*이 수업의 기록과 녹음을 지웁니다\.\s*횟수는 차감되지 않습니다/); await t.sleep(500); await inSheet('confirmOk').click(); await t.wait(() => !window.NG.M.live() && location.hash === '#/', null, 8000, '수업 취소'); await t.sleep(300); };
  const back = (min) => page.evaluate((m) => { const N = window.NG, s = N.M.live(); N.Rec.heard = () => 0; N.Rec.needTap = () => true; s.txAt = 0; s.startAt = Date.now() - m * 60000; s.extraMin = 0; N.M.putSession(s); }, min);   // 시작한 지 m분이 된 것으로 하고, 말소리는 없는 것으로 한다

  step('오늘 화면: 50분이 큰 단추이고 나머지는 따로 있다. 예전 설정의 1분은 읽지 않는다');
  eq(await starts(), ['50분 수업 시작', '70분', '25분', '35분']); await t.go('#/settings'); ok(!/수업 시간\(분\)/.test(await t.text('#app')), '설정에는 적는 칸이 없다');
  for (const w of [390, 360, 320]) { await page.setViewportSize({ width: w, height: 760 }); await t.go('#/'); const g = await page.$$eval('main .start-btns button', (l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), b.scrollWidth <= b.clientWidth, r.right <= innerWidth]; })); ok(g[0][1] >= 56 && g[1][0] === g[2][0] && g[2][0] === g[3][0] && g.every((x) => x[1] >= 44 && x[2] && x[3]), w + '폭: 나머지 셋은 한 줄이고 글이 넘치지 않는다', g); }
  await page.setViewportSize({ width: 390, height: 844 });
  await t.act('pickMember', len(50)).click(); await t.sheet(/수업할 회원 선택/); eq(await t.sheetTitle(), '50분 수업할 회원 선택'); await page.locator('#plist .row', { hasText: '김회원' }).click(); eq(await begun('m_a'), 50, '50분 수업'); eq((await live()).end, 50); ok(/지난 시간50분 수업/.test(await t.text('#timer-card')));

  step('수업 중에는 시작 단추가 없고, 그 수업으로 가는 길이 있다');
  await t.go('#/'); eq([await starts(), await page.locator('#lesson-now').count()], [[], 1]); await t.go('#/member/m_a'); eq([await starts(), await t.text('main a[href^="#/lesson/"]')], [[], '수업 화면으로']);
  await t.go('#/member/m_z'); eq([await starts(), await t.text('main a[href^="#/lesson/"]')], [[], '김회원 수업 화면으로'], '다른 회원의 수업이면 누구의 수업인지 적는다'); await page.locator('main a[href^="#/lesson/"]').click(); eq(await begun('m_a'), 50); await cancel();

  step('70분을 누르면 그 수업만 70분이다');
  await t.act('pickMember', len(70)).click(); await t.sheet(/70분 수업할 회원 선택/); await t.shot('1-pick'); await page.locator('#plist .row', { hasText: '김회원' }).click(); eq(await begun('m_a'), 70); ok(/지난 시간70분 수업/.test(await t.text('#timer-card')), '화면의 전체 시간'); await t.shot('2-lesson');

  step('수업 메뉴에서 길이를 바꾼다');
  const menu = async () => { await t.act('lessonMenu').click(); await t.sheet(/수업 메뉴/); await t.sleep(450); return page.$$eval('#sheet-root [data-act="lenSet"]', (l) => l.map((b) => b.textContent + (b.className === 'on' ? '*' : '') + (b.disabled ? '-' : ''))); };
  eq(await menu(), ['50분', '70분*', '25분', '35분']); await t.shot('3-menu'); await quiet(); await inSheet('lenSet', len(35)).click(); await t.wait(() => /수업 시간을 35분으로 바꿨습니다/.test(document.querySelector('#toast-root').textContent), null, 4000, '알림'); eq(await live().then((s) => [s.plan, s.end]), [35, 35]); ok(/지난 시간35분 수업/.test(await t.text('#timer-card')));
  await back(30); eq(await menu(), ['50분', '70분', '25분-', '35분*'], '벌써 지난 길이는 눌리지 않는다'); await inSheet('extend').click(); await t.sleep(400); eq([(await live()).end, await menu(), /수업 시간 · 지금 40분/.test(await t.text('#sheet-root'))], [40, ['50분', '70분', '25분-', '35분'], true], '5분 늘린 뒤');
  await inSheet('lenSet', len(35)).click(); await t.sleep(400); eq(await live().then((s) => [s.plan, s.extra]), [35, 0], '늘린 것을 되돌린다');
  await menu(); await quiet(); await page.evaluate(() => { const b = document.querySelector('#sheet-root [data-act="lenSet"][data-v="25"]'); b.disabled = false; b.click(); }); await t.sleep(300); ok(/시작한 지 25분이 지나 바꿀 수 없습니다/.test(await toast())); eq(await live().then((s) => [s.plan, !!s]), [35, true], '창을 열어 둔 사이에 지난 길이를 눌러도 수업이 끝나지 않는다'); await inSheet('sheetClose').last().click(); await cancel();
  eq(await starts(), ['50분 수업 시작', '70분', '25분', '35분']); await t.act('pickMember').click(); eq(await t.sheetTitle(), '50분 수업할 회원 선택', '다음 수업은 다시 50분부터다'); await inSheet('sheetClose').last().click();

  step('회원 화면에서 25분: 남은 횟수가 없다는 창을 지나도 25분이다. 끝나기 전에 30초를 세고 50분으로 바꿀 수 있다');
  await t.go('#/member/m_z'); await t.act('startFor', len(25)).click(); await t.sheet(/남은 횟수가 없습니다/); await t.sleep(450); await inSheet('confirmOk').click(); eq(await begun('m_z'), 25);
  const left = async () => Number(await t.text('#auto-count')); await back(25.02); await t.sheet(/이회원 회원 수업 시간이 끝났습니다/, 5000); let n = await left(); ok(n >= 27 && n <= 30, '30초를 센다', n); await t.shot('4-end'); await t.sleep(900);
  await inSheet('lenSet', len(50)).click(); await t.sleep(1400); eq([await live().then((s) => [s.plan, s.end]), await t.sheetTitle()], [[50, 50], ''], '50분 수업이 되고 이어진다');
  await back(50.02); await t.sheet(/수업 시간이 끝났습니다/, 5000); n = await left(); ok(n >= 7 && n <= 10, '50분 수업은 10초를 센다', n); eq(await inSheet('lenSet').count(), 0); await t.sleep(800); await inSheet('extend').click(); await t.sleep(300); await cancel();
  await t.go('#/member/m_a'); await t.act('startFor', len(35)).click(); eq(await begun('m_a'), 35); await back(38); await t.sheet(/수업 시간이 끝났습니다/, 5000); eq([(await live()).plan, await inSheet('lenSet').count()], [35, 1], '한참 지나 다시 봐도 말없이 끝내지 않는다');
  await t.sleep(900); await inSheet('endNow').click(); await t.wait(() => /^#\/review\//.test(location.hash) && document.querySelector('#ai-card'), null, 15000, '일지 검토 화면'); eq(await page.evaluate(() => { const s = window.NG.S.sessions.filter((x) => x.status === 'draft')[0]; return Math.round((s.endAt - s.startAt) / 60000); }), 35, '끝난 시각은 예정 시각이다');

  step('동의 창과 동의서를 지나도 누른 길이다');
  await t.go('#/member/m_o'); await t.act('startFor', len(35)).click(); await t.sheet(/서명이 끝나면 바로 수업을 시작합니다/); await t.sleep(450); await inSheet('csStart').click(); await page.waitForSelector('#sign'); await t.consent('m_o'); eq(await begun('m_o'), 35, '새 문구로 서명하고 시작'); await cancel();
  await t.go('#/member/m_s'); await t.act('startFor', len(70)).click(); await t.sheet(/동의 문구가 바뀌었습니다/); await t.sleep(450); await inSheet('startOld').click(); eq(await begun('m_s'), 70, '다음에 받기로 하고 시작'); await cancel();
  await t.go('#/member/m_o'); await t.act('startFor').first().click(); eq(await begun('m_o'), 50, '그다음 수업은 50분');

  step('세는 수가 다 되어 저절로 끝난 바로 그때의 누름은 새 화면의 버튼을 누르지 않는다');
  await page.evaluate(() => {   // 일지 검토 화면이 뜨자마자, 그리고 0.9초 뒤에 “운동 추가”를 누른다
    const hit = () => document.querySelector('[data-act="addEx"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), title = () => (document.querySelector('#sheet-root h2') || {}).textContent || '';
    const R = window.NG.Rec, f = R.stop; R.stop = async function () { await new Promise((r) => setTimeout(r, 900)); return f.apply(R, arguments); };   // 녹음을 끝맺는 데 조금 걸려 창이 닫힌 뒤 한참 만에 화면이 바뀐다
    window.__late = null; const iv = setInterval(() => { if (!/^#\/review\//.test(location.hash) || !document.querySelector('[data-act="addEx"]')) return; clearInterval(iv); hit(); const first = title(); setTimeout(() => { hit(); window.__late = [first, title()]; }, 900); }, 20);
  });
  await back(50.02); await t.sheet(/수업 시간이 끝났습니다/, 5000); const late = await t.wait(() => window.__late, null, 20000, '저절로 끝나고 두 번 누름').then((h) => h.jsonValue ? h.jsonValue() : h); eq([late[0], late[1] !== ''], ['', true], '곧바로 누른 것은 받지 않고, 보고 누른 것은 받는다');
});
