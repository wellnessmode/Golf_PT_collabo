#!/usr/bin/env node
/* ZV) 등록된 회원의 횟수 고치기: 회원을 지우지 않고 전체 등록 횟수와 진행한 회차를 맞는 수로 바꾼다 · 저장하기 전에 남은 횟수와 다음 회차가 보인다 ·
 *     적을 수 없는 수와 이유가 없는 것은 막는다 · 고치기 앞뒤의 수·이유·고친 사람이 내역에 남는다 · 수업의 회차와 회원 운동일지 주소도 함께 바뀐다 ·
 *     회원 정보 창에서도 간다 · 등록 추가는 더하기만 한다 · 횟수를 적은 적이 없는 회원 · 앞 버전의 정정 · 전체를 CRM 에 맞추는 회원 ·
 *     등록한 것보다 더 진행한 회원은 한 번 더 묻고 적는다 · 창을 연 사이에 내역이 바뀌면 적은 값을 두고 다시 보게 한다 · 다른 폰의 자료를 합쳐도 고친 수가 부풀지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zv-count', '등록된 회원의 횟수 고치기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 60 * D.DAY, RID = 'e2eTestRid0123456789abcdez', CRM = 'https://crm.example';
  t.secrets.names.push('이회원', '박회원', '최회원', '정회원');
  const mk = (id, mid, ago, o) => { const s = D.session17(id, mid, now - ago * D.DAY, Object.assign({ no: null, tot: 30, entries: [D.entry17('스쿼트', '하체', [[20, 12]])] }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너' }; return s; };
  const s1 = mk('s_1', 'm_a', 9), s2 = mk('s_2', 'm_a', 2), c1 = mk('c_1', 'm_c', 5);
  const row = (id, mid, type, qty, note) => ({ id, memberId: mid, type, qty, note: note || '', at });
  // CRM 은 이 창이 흉내 낸다: 전체 24회(__total 로 바꾼다). X1 은 CRM 에 없는 회원
  await t.ctx.addInitScript(() => { const net = window.fetch; window.fetch = function (u) { return String(u).indexOf('https://crm.example/') === 0 ? Promise.resolve(/X1$/.test(u) ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ total: window.__total || 24, used: 9, remaining: 15 }), { status: 200, headers: { 'Content-Type': 'application/json' } })) : net.apply(this, arguments); }; });
  const d1 = mk('d_1', 'm_d', 1, { status: 'draft' }), d2 = mk('d_2', 'm_d', 4); delete d1.confirm; delete d2.confirm;   // 끝났지만 아직 확인하지 않은 수업(검토 중인 것, 확인 없이 확정한 것)
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2' }), sessions: [s1, s2, c1, d1, d2], members: [D.member17('m_a', '김회원', { consent: D.consent(5, at), rid: RID, ridSharedAt: at, ridUp: at, goal: '체력' }), D.member17('m_b', '이회원'), D.member17('m_c', '박회원', { crmId: 'C1' }), D.member17('m_d', '최회원'), D.member17('m_e', '정회원'), D.member17('m_f', '김회원'), D.member17('m_g', '김회원', { crmId: 'G1' }), D.member17('m_h', '박회원', { crmId: 'X1' })],
    ledger: [D.added('m_a', 30, at), row('l_p', 'm_a', 'prior', -12, '이 앱 쓰기 전 12회 진행'), D.usedBy(s1), D.usedBy(s2), D.added('m_c', 24, at), D.usedBy(c1), D.added('m_d', 20, at), row('l_m', 'm_d', 'adj', -8, '정정'), D.added('m_e', 20, at), row('l_s', 'm_e', 'adj', 1, '서비스 1회'), D.added('m_f', 10, at), row('l_q', 'm_f', 'prior', -9, ''), D.added('m_h', 20, at), row('l_h', 'm_h', 'prior', -20, '')] });
  const puts = () => t.requests('object').filter((r) => r.method === 'PUT' && r.path.indexOf('/ptr/' + RID) >= 0 && r.status === 200);
  const inSheet = (a) => page.locator('#sheet-root [data-act="' + a + '"]'), toast = () => t.text('#toast-root'), view = () => t.text('#nf-view');
  const big = async () => [await t.text('.remain-n'), await t.text('.remain-of'), await t.text('.remain-note')];
  const nos = () => page.$$eval('a.row[href^="#/review/s_"]', (l) => l.map((x) => Number((/(\d+)회차/.exec(x.querySelector('.row-s').textContent) || [])[1])));
  let me = '';
  // 고친 사람은 로그인한 이름이다. 시험 기록에는 이름 대신 '본인'으로 적는다
  const led = () => page.$$eval('.tbl tbody tr', (l, who) => l.map((r) => [...r.children].slice(1).map((c) => c.textContent.trim().split(who).join('본인'))).filter((r) => /^(등록|수업 차감|이전 진행|정정|고침|차감 취소)$/.test(r[0])), me);
  const pack = (id) => page.evaluate((x) => { const p = window.NG.M.pack(x); return [p.total, p.used, p.remain]; }, id);
  const save = async (re) => { await inSheet('countSave').click(); await t.wait((r) => new RegExp(r).test((document.querySelector('#toast-root') || {}).textContent || ''), re.source, 4000, '알림 ' + re.source); };

  step('앞 버전의 안내를 이미 본 폰에도 이번에 앱에서 달라진 것이 한 번 나온다');
  await t.go('#/home'); eq([await page.locator('#news li').count(), /“횟수 고치기”에서 바로잡으세요/.test(await t.text('#news'))], [13, true]); await t.act('newsOk').click(); await t.wait(() => !document.querySelector('#news'), null, 3000, '안내가 사라짐'); eq(await page.evaluate(() => [window.NG.S.set.news, window.NG.S.set.newsApp, window.NG.V.newsCard()]), ['2.2', '2.3.0-', ''], '앞에서 본 것이 되돌아가지 않는다. 일지 확인을 받지 않는 서버에서는 그 안내를 보지 않은 것으로 둔다');

  step('회원 화면 맨 위에 “횟수 고치기”가 있고, 지금 적힌 수가 칸에 들어 있다');
  await t.go('#/member/m_a'); me = await page.evaluate(() => window.NG.Auth.user()); ok(!!me, '로그인한 이름'); eq([await big(), await nos(), await t.text('.remain-card [data-act="countForm"]')], [['14', '/ 30회', '남은 16회'], [14, 13], '횟수 고치기']);
  await t.act('countForm').click(); await t.sheet(/전체 30회 중 14회를 진행한 것으로 적혀 있습니다/); ok(/이 앱에서 차감한 수업 2회가 들어 있습니다/.test(await t.text('#sheet-root'))); eq(await page.locator('#nf-wait').count(), 0, '확인을 기다리는 수업이 없다');
  eq([await page.inputValue('#nf-total'), await page.inputValue('#nf-used'), await view()], ['30', '14', '남은 횟수 16회 · 다음 수업 15회차가장 최근에 차감한 ' + (await page.evaluate((x) => window.NG.U.mdw(x), s2.startAt)) + ' 수업이 14회차가 됩니다.']);

  step('적을 수 없는 수는 적는 동안 알려 주고 저장하지 않는다. 이유가 없어도 저장하지 않는다');
  await save(/지금 적혀 있는 횟수와 같습니다/);
  await page.fill('#nf-used', '1'); ok(/차감한 수업이 2회라서/.test(await view())); await save(/그보다 작게 적을 수 없습니다/);
  await page.fill('#nf-used', '31'); ok(/^진행한 회차가 전체 등록 횟수\(30회\)보다 1회 많습니다\. 재등록한 횟수가 있으면 전체에 더해 적으세요\.$/.test(await view())); await page.fill('#nf-used', ''); ok(/숫자로 적으세요/.test(await view())); await page.fill('#nf-used', '열둘'); ok(/숫자로 적으세요/.test(await view())); await save(/숫자로 적으세요/);
  await page.fill('#nf-total', '40회'); await page.fill('#nf-used', '21'); ok(/^남은 횟수 19회 · 다음 수업 22회차/.test(await view()), await view()); await t.shot('1-sheet'); await save(/고치는 이유를 고르거나 적으세요/); eq(await pack('m_a'), [30, 14, 16], '아직 그대로다');

  step('이유를 고르고 저장하면 회원 화면, 수업의 회차, 회원 운동일지 주소가 함께 바뀌고 내역에 남는다');
  await inSheet('cfWhy').filter({ hasText: '종이 일지와 맞춤' }).click(); eq(await page.inputValue('#nf-why'), '종이 일지와 맞춤'); const n0 = puts().length; await save(/전체 40회 중 21회 진행으로 저장했습니다/);
  eq([await big(), await nos(), await page.locator('#sheet-root .sheet').count(), (await led())[0]], [['21', '/ 40회', '남은 19회'], [21, 20], 0, ['고침', '+3', '전체 30→40회, 진행 14→21회 · 종이 일지와 맞춤 · 본인']]); await t.shot('2-member');
  await t.until(() => puts().length > n0, 9000, '주소에 새로 올리기'); { const p = puts().pop().json; eq([p.st.done, p.st.tot, p.ss.map((x) => x.no)], [21, 40, [21, 20]], '회원이 보는 수'); }
  await t.reload(); await t.go('#/member/m_a'); eq([await big(), (await led()).length], [['21', '/ 40회', '남은 19회'], 5], '앱을 새로 열어도 같다');

  step('회원 정보 창에서도 고칠 수 있다. 저장하지 않은 회원 정보가 있으면 먼저 저장하게 한다');
  await t.act('memberForm').click(); await t.sheet(/수업 횟수 ?전체 40회 중 21회 진행/); await page.fill('#mf-goal', '근력'); await page.locator('#sheet-root [data-act="countForm"]').click(); ok(/고친 회원 정보를 먼저 저장하세요/.test(await toast())); eq(await page.inputValue('#mf-goal'), '근력', '적던 글이 남아 있다'); await t.shot('3-edit');
  await page.fill('#mf-goal', '체력'); await page.locator('#sheet-root [data-act="countForm"]').click(); await t.sheet(/전체 40회 중 21회를 진행한 것으로/); await page.fill('#nf-used', '20'); await page.fill('#nf-why', '다시 셈'); await save(/20회 진행으로 저장했습니다/);
  eq([await big(), await nos(), (await led()).slice(0, 2)], [['20', '/ 40회', '남은 20회'], [20, 19], [['고침', '+1', '진행 21→20회 · 다시 셈 · 본인'], ['고침', '+3', '전체 30→40회, 진행 14→21회 · 종이 일지와 맞춤 · 본인']]], '앞서 고친 줄도 남는다');

  step('고친 뒤에도 등록 추가, 확인 취소는 평소대로 센다');
  await t.act('ledgerForm').click(); await t.sheet(/등록 추가.*지금은 전체 40회입니다/); eq(await page.locator('#sheet-root .seg').count(), 0, '더하기만 한다'); await inSheet('packPreset').filter({ hasText: '10회' }).click(); await inSheet('ledgerSave').click(); eq([await big(), (await led())[0]], [['20', '/ 50회', '남은 30회'], ['등록', '+10', 'PT 10회 등록']]);
  // 고친 수에 들어 있던 수업의 차감을 되돌리면 한 회가 빠지고, 내역에 취소한 줄이 남는다
  await t.go('#/review/s_2'); await page.waitForSelector('#entries'); await t.act('unconfirm').click(); await t.sheet(/되돌/); await page.locator('#sheet-root [data-act="confirmOk"]').click(); await t.sleep(300); eq(await pack('m_a'), [50, 19, 31]);
  await t.go('#/member/m_a'); eq([await big(), (await led())[0]], [['19', '/ 50회', '남은 31회'], ['차감 취소', '+1', (await page.evaluate((x) => window.NG.U.mdw(x), s2.endAt)) + ' 수업']]); await t.shot('4-undo');

  step('다른 폰의 백업을 합치면: 고치기 전에 한 수업이 더 들어와도 고친 수는 그대로이고, 합치기 전에 알린다');
  { const other = mk('s_9', 'm_a', 20), f = { app: 'ngpt', ver: 1, at: now, data: { members: [D.member17('m_a', '김회원')], sessions: [other], inbody: [], ledger: [D.usedBy(other)], kv: [] } };
    await t.go('#/settings'); await page.setInputFiles('#mrg-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) }); await t.sheet(/백업 파일 합치기/); const x = await t.text('#sheet-root'); ok(/횟수를 고쳐 적은 회원\(김회원\)은 고친 수를 그대로 둡니다/.test(x), x); await t.shot('5-merge');
    await inSheet('mergeGo').click(); await t.wait(() => !!window.NG.M.session('s_9'), null, 8000, '합치기'); await t.go('#/member/m_a'); eq([await big(), (await nos()).length], [['19', '/ 50회', '남은 31회'], 3], '수업은 들어왔고 회차는 그대로다'); }

  step('등록한 것보다 더 진행한 회원(재등록 전): 한 번 더 누르게 하고 적는다. 값을 바꾸면 다시 묻는다');
  await t.go('#/member/m_f'); await t.act('countForm').click(); await page.fill('#nf-used', '12'); await inSheet('cfWhy').first().click(); ok(/전체 등록 횟수\(10회\)보다 2회 많습니다/.test(await view())); await save(/재등록 전에 더 진행한 것이 맞으면 “저장”을 한 번 더 누르세요/); eq(await pack('m_f'), [10, 9, 1], '아직 그대로다'); await t.sleep(400);
  // 창을 닫았다가 다시 열면 처음부터 다시 묻는다
  await page.locator('#sheet-root [data-act="sheetClose"]').last().click(); await page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; }); await t.sleep(400); await t.act('countForm').click(); await page.fill('#nf-used', '12'); await inSheet('cfWhy').first().click(); await save(/“저장”을 한 번 더 누르세요/); eq(await pack('m_f'), [10, 9, 1], '다시 묻는다'); await t.sleep(400);
  await page.fill('#nf-used', '13'); await inSheet('countSave').click(); await t.sleep(400); eq([await pack('m_f'), await page.locator('#nf-used').count()], [[10, 9, 1], 1], '바꾼 값은 다시 묻는다'); await save(/전체 10회 중 13회 진행으로 저장했습니다/); eq([await big(), await pack('m_f')], [['13', '/ 10회', '남은 -3회'], [10, 13, -3]]);

  step('횟수를 적은 적이 없는 회원은 이유를 묻지 않고 적는다');
  await t.go('#/member/m_b'); eq([await t.text('.remain-of'), await t.text('.remain-card [data-act="countForm"]')], ['횟수 미등록', '횟수 적기']); await t.act('countForm').click(); await t.sheet(/전체 등록 횟수와 이미 진행한 횟수를 적으세요/); eq([await page.locator('#nf-why').count(), await page.inputValue('#nf-total'), await page.inputValue('#nf-used')], [0, '', '']);
  await save(/전체 등록 횟수를 적으세요/); await page.fill('#nf-total', '20'); eq(await view(), '남은 횟수 20회 · 다음 수업 1회차'); await page.fill('#nf-used', '7'); await save(/전체 20회 중 7회 진행으로 저장했습니다/); eq([await big(), await led()], [['7', '/ 20회', '남은 13회'], [['등록', '+20', 'PT 20회 등록'], ['이전 진행', '-7', '이 앱 쓰기 전 7회 진행']]]);

  step('앞 버전에서 남은 횟수만 정정한 회원: 뺀 만큼은 진행에, 더한 만큼은 전체에 넣어 보인다');
  await t.go('#/member/m_d'); eq(await big(), ['0', '/ 20회', '남은 12회']); await t.act('countForm').click(); await t.sheet(/따로 정정한 8회를 진행한 회차에 넣어/); ok(/^아직 차감하지 않은 수업 2회\([^,]+, [^,]+\)는 빼고 적으세요/.test(await t.text('#nf-wait')), '확인하지 않은 수업은 빼고 적게 한다', await t.text('#nf-wait')); eq([await page.inputValue('#nf-total'), await page.inputValue('#nf-used')], ['20', '8']); await page.fill('#nf-why', '이전에 진행한 8회'); await save(/8회 진행으로/); eq(await big(), ['8', '/ 20회', '남은 12회']);
  await page.evaluate(() => { window.NG.M.confirm(window.NG.M.session('d_1'), 'trainer'); window.NG.M.confirm(window.NG.M.session('d_2'), 'trainer'); }); eq(await pack('m_d'), [20, 10, 10], '알린 수업을 확인하면 그때 더해진다');
  await t.go('#/member/m_e'); await t.act('countForm').click(); await t.sheet(/따로 정정한 1회를 전체 등록 횟수에 넣어/); eq([await page.inputValue('#nf-total'), await page.inputValue('#nf-used')], ['21', '0']); await inSheet('sheetClose').last().click();

  step('전체 횟수를 CRM 에 맞추는 회원은 진행만 고친다');
  await page.evaluate((u) => window.NG.CRM.setConf(u, 'test-only'), CRM); await t.go('#/member/m_c'); await t.act('ledgerForm').first().click(); await t.wait(() => /CRM에 등록하면 여기에도 바뀝니다/.test(document.querySelector('#toast-root').textContent), null, 4000, '등록 추가는 CRM에서'); eq(await page.locator('#sheet-root .sheet').count(), 0, '더해도 되돌려질 창을 열지 않는다'); await t.act('countForm').click(); await t.sheet(/전체 등록 횟수는 CRM에서 가져옵니다/); eq([await page.locator('#nf-total').evaluate((x) => x.disabled), await page.inputValue('#nf-total')], [true, '24']);
  await page.fill('#nf-used', '25'); ok(/CRM의 전체 등록 횟수\(24회\)보다 1회 많습니다\. CRM의 등록 횟수를 먼저/.test(await view())); await page.fill('#nf-used', '9'); await inSheet('cfWhy').first().click(); await save(/전체 24회 중 9회 진행으로/); eq(await pack('m_c'), [24, 9, 15]);
  await t.go('#/home'); await t.go('#/member/m_c'); await t.sleep(400); eq([await pack('m_c'), /이 앱과 같음/.test(await t.text('.remain-card'))], [[24, 9, 15], true], 'CRM 의 수를 다시 읽어도 그대로다');
  // 창을 연 사이에 CRM 의 등록 횟수가 늘었다: 새 수를 보인 창에서 한 번 더 저장하게 한다. 적던 진행과 이유는 남아 있다
  await t.act('countForm').click(); await t.sheet(/전체 등록 횟수는 CRM에서 가져옵니다/); await page.evaluate(() => window.NG.M.addLedger('m_c', 'add', 10, 'CRM 등록')); await page.fill('#nf-used', '10'); await inSheet('cfWhy').first().click(); await save(/그 사이에 횟수 내역이 바뀌었습니다/); eq([await pack('m_c'), await page.inputValue('#nf-total'), await page.inputValue('#nf-used'), await page.inputValue('#nf-why')], [[34, 9, 25], '34', '10', '처음에 어림으로 적음']); await t.sleep(400);
  await save(/전체 34회 중 10회 진행으로/); eq(await pack('m_c'), [34, 10, 24]);

  step('횟수를 처음 적는 창을 연 사이에 CRM 의 답이 왔다: 이유 칸이 있는 창으로 바뀌고, 적던 값으로 이어서 저장한다');
  await page.evaluate(() => { const n = window.NG, p = n.CRM.pull; n.CRM.pull = () => Promise.resolve(null); window.__pull = p; }); await t.go('#/member/m_g'); eq(await pack('m_g'), [0, 0, 0]); await t.act('countForm').click(); await t.sheet(/전체 등록 횟수와 이미 진행한 횟수를 적으세요/); await page.fill('#nf-total', '30'); await page.fill('#nf-used', '9');
  await page.evaluate(() => { window.NG.CRM.pull = window.__pull; return window.NG.CRM.pull('m_g', true); }); eq(await pack('m_g'), [24, 0, 24]); await save(/그 사이에 횟수 내역이 바뀌었습니다/); eq([(await t.text('#sheet-root')).slice(0, 6), await page.inputValue('#nf-total'), await page.inputValue('#nf-used'), await page.locator('#nf-why').count()], ['횟수 고치기', '24', '9', 1]); await t.sleep(400);
  await inSheet('cfWhy').first().click(); await save(/전체 24회 중 9회 진행으로/); eq(await pack('m_g'), [24, 9, 15]);

  step('CRM 에 등록하고 돌아와 “등록 추가”를 누르면 바로 다시 읽는다. CRM 의 횟수를 한 번도 읽지 못한 회원은 손으로 등록한다');
  await t.sleep(400); await page.evaluate(() => { window.__total = 44; }); await t.go('#/'); await t.go('#/member/m_g'); await t.sleep(300); eq(await pack('m_g'), [24, 9, 15], '5분 안에는 스스로 다시 읽지 않는다'); await t.act('ledgerForm').first().click(); await t.wait(() => window.NG.M.pack('m_g').total === 44, null, 4000, '바로 다시 읽음'); await t.wait(() => /44회/.test(document.querySelector('.remain-card').textContent), null, 4000, '화면도 바뀐다');
  await t.go('#/member/m_h'); await t.wait(() => /CRM 횟수를 읽지 못했습니다/.test(document.querySelector('#app').textContent), null, 4000, '읽지 못함'); await t.act('ledgerForm').first().click(); await t.sheet(/등록 추가/); await page.fill('#lf-qty', '10'); await inSheet('ledgerSave').click(); await t.wait(() => window.NG.M.pack('m_h').total === 30, null, 4000, '저장'); eq(await pack('m_h'), [30, 20, 10]); await t.sleep(400); await t.act('countForm').click(); await t.sheet(/횟수 고치기/); eq(await page.locator('#nf-total').evaluate((x) => x.disabled), false, '전체 횟수도 고칠 수 있다'); await t.closeSheet();
});
