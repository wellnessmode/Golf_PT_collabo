#!/usr/bin/env node
/* ZY) 횟수는 대표가 승인해야 바뀐다. 폰 두 대와 진짜 워커 코드로 본다:
 *     이유를 적어 요청하면 횟수는 그대로이고 대표의 첫 화면에 나온다 · 승인하면 선생님 폰에서 바뀌고, 그 사이에 한 수업은 고친 수에 더해진다 · 회원의 운동일지에 고친 줄이 보인다 ·
 *     거절한 이유가 보이고 적었던 값으로 다시 요청한다 · 거두면 대표의 화면에서도 없어진다 · 인터넷이 없으면 두었다가 보낸다 · 서버가 이름과 횟수를 선생님에게 돌려주지 않는다 */
'use strict';
const D = require('./data'), P = require('./phones-lib');
require('./lib').flow('zy-approve', '횟수 변경 요청과 대표 승인', { real: P.real }, async (t) => {
  const { ok, eq, step } = t, now = Date.now(), at = now - 60 * D.DAY, RID = 'e2eTestRid0123456789abcdezy';
  t.secrets.names.push('박회원', '최회원');
  const les = (id, mid, ago, o) => { const s = D.session17(id, mid, now - ago * D.DAY, Object.assign({ no: null, tot: 30, entries: [D.entry17('스쿼트', '하체', [[20, 12]])] }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너' }; return s; };
  const s1 = les('s_1', 'm_a', 9), s2 = les('s_2', 'm_a', 1, { status: 'draft' }), row = (id, mid, type, qty) => ({ id, memberId: mid, type, qty, note: '', at }); delete s2.confirm;
  const set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' });
  const { boss, open, log, down, bucket } = await P.two(t, {
    settings: set, sessions: [s1, s2], members: [D.member17('m_a', '김회원', { consent: D.consent(5, at), rid: RID, ridSharedAt: at, ridUp: at }), D.member17('m_b', '박회원')],
    ledger: [D.added('m_a', 30, at), row('l_p', 'm_a', 'prior', -13), D.usedBy(s1), D.added('m_b', 20, at), row('l_q', 'm_b', 'prior', -5)]
  }, { settings: set, sessions: [], members: [D.member17('m_z', '최회원')], ledger: [D.added('m_z', 10, at)] }, true);
  const form = async (mid, total, used, why) => { await t.go('#/member/' + mid); await t.act('countForm').click(); await t.page.waitForSelector('#nf-used'); if (total) await t.page.fill('#nf-total', String(total)); await t.page.fill('#nf-used', String(used)); if (why) await t.page.fill('#nf-why', why); };
  const send = async (re) => { await t.sheetAct('countSave').click(); await t.toast(re); };

  step('고치려면 이유를 적어 승인을 요청한다. 횟수는 아직 그대로다');
  await t.wait(() => window.NG.Cnt.ready(), null, 8000, '서버에 승인 길이 있는 것을 안다');
  await form('m_a', 40, 21); eq([await t.text('#sheet-root [data-act="countSave"]'), /횟수는 대표님이 승인해야 바뀝니다/.test(await t.text('#sheet-root'))], ['승인 요청', true]); await t.shot('1-ask');
  await send(/고치는 이유를 고르거나 적으세요/); await t.page.fill('#nf-why', '종이 일지와 맞춤'); await t.quiet(); await send(/대표님에게 승인 요청을 보냈습니다\. 승인되면 이 폰에서 저절로 바뀝니다/);
  eq([await t.count(), await t.see('.cr-t'), await t.see('.cr-n'), await t.see('.cr .btn-row')], ['14 / 30회', '횟수 변경 · 대표님 승인 대기', '전체 30회 → 40회진행 14회 → 21회', '요청 거두기']); await t.shot('2-wait');
  eq(open().req.map((x) => [x.st, x.n, x.was, x.to, x.why]), [['wait', '김회원', { t: 30, u: 14 }, { t: 40, u: 21 }, '종이 일지와 맞춤']], '서버에 적힌 것');
  await t.go('#/home'); ok(/보낸 횟수 변경 요청 ?1 ?김회원 ?전체 30회 → 40회, 진행 14회 → 21회 ?승인 대기/.test(await t.see('#app')), '첫 화면에도 보인다', await t.see('#app'));

  step('기다리는 동안 수업을 하나 확인한다');
  await t.page.evaluate(() => window.NG.M.confirm(window.NG.M.session('s_2'), 'trainer')); await t.go('#/member/m_a'); eq(await t.count(), '15 / 30회');

  step('대표의 첫 화면에 요청이 나온다. 승인하면 줄이 제자리에서 바뀐다');
  await boss.sync(); await boss.page.waitForSelector('#cnt-req'); ok(/^횟수 승인 요청 ?1 ?김회원선생님 · .+전체 30회 → 40회진행 14회 → 21회이유: 종이 일지와 맞춤거절승인횟수 관리$/.test(await boss.see('#cnt-req')), '요청 한 건', await boss.see('#cnt-req')); await boss.shot('3-boss');
  await boss.act('cntYes').click(); await boss.wait(() => /승인했습니다/.test(document.querySelector('#cnt-req').textContent), null, 9000, '승인했습니다'); eq(await boss.text('#cnt-req .count'), '0'); eq([open().req[0].st, log().length], ['ok', 0], '폰이 고치기 전에는 기록에 적지 않는다');

  step('선생님 폰이 답을 들으면 그 자리에서 바뀐다. 기다리는 동안 한 수업은 고친 수에 더해진다');
  await t.quiet(); await t.sync(); await t.toast(/대표님이 승인해 김회원 회원의 횟수를 바꿨습니다/); eq([await t.count(), await t.page.locator('.cr').count()], ['22 / 40회', 0]);
  ok(/고침 ?\+3 ?전체 30→40회, 진행 14→21회 · 종이 일지와 맞춤 · 선생님 · 대표님 승인/.test(await t.see('.led')), '횟수 내역', await t.see('.led')); await t.shot('4-done');
  await t.until(() => log().length === 1 && open().req[0].done, 9000, '고쳤다고 서버에 알린다'); eq(log().map((x) => [x.k, x.n, x.was, x.to, x.why, !!x.by, !!x.dAt]), [['fix', '김회원', { t: 30, u: 14 }, { t: 40, u: 21 }, '종이 일지와 맞춤', true, true]]);
  await t.reload(); await t.go('#/member/m_a'); eq(await t.count(), '22 / 40회', '앱을 새로 열어도 한 번만 바뀐다');

  step('회원의 운동일지 주소에 고친 횟수가 한 줄로 보인다');
  await t.until(() => bucket.json('ptr/' + RID + '.json') && bucket.json('ptr/' + RID + '.json').st.fx, 12000, '주소에 새로 올리기');
  { const p = await t.openPage(t.app + 'log.html?i=' + RID); ok(/^\d+월 \d+일에 횟수를 바로잡았습니다\. 진행 14회 → 21회, 전체 30회 → 40회$/.test(await t.text('.st-fx', p)), '줄', await t.text('#rp', p)); eq(await t.text('.st-no b', p), '22'); await t.shot('6-log', p); await p.close(); }

  step('거절하면 이유가 보이고, 적었던 값으로 다시 요청할 수 있다');
  await form('m_b', 0, 9, '잘못 적음'); await send(/승인 요청을 보냈습니다/); await boss.sync(); await boss.go('#/home'); await boss.act('cntNo').click(); await boss.sheet(/횟수 변경 거절.*박회원 회원 · 진행 5회 → 9회/); await boss.page.fill('#cq-why', '종이 일지와 다릅니다'); await boss.sheetAct('cntNoGo').click();
  await boss.wait(() => /거절했습니다/.test(document.querySelector('#cnt-req').textContent), null, 9000, '거절했습니다'); await t.quiet(); await t.sync(); await t.toast(/대표님이 박회원 회원의 횟수 변경을 거절했습니다\. 회원 화면에서 이유를 확인하세요/);
  eq([await t.count(), await t.see('.cr-t'), await t.see('.cr .hint'), await t.see('.cr .btn-row')], ['5 / 20회', '대표님이 횟수 변경을 거절했습니다', '거절한 이유: 종이 일지와 다릅니다', '확인다시 요청']); await t.shot('5-no');
  await t.go('#/home'); ok(/박회원 ?진행 5회 → 9회 ?거절됨/.test(await t.see('#app'))); await t.go('#/member/m_b'); await t.page.locator('.cr [data-act="countForm"]').click(); eq([await t.page.inputValue('#nf-total'), await t.page.inputValue('#nf-used'), await t.page.inputValue('#nf-why')], ['20', '9', '잘못 적음'], '적었던 값');
  eq(await t.page.locator('#nf-more').count(), 0); await t.closeSheet();
  await t.page.evaluate(() => { const M = window.NG.M; M.addLedger('m_b', 'add', 10, '재등록'); window.NG.A.sheetClose(); }); await t.go('#/home'); await t.go('#/member/m_b'); await t.page.locator('.cr [data-act="countForm"]').click(); eq([await t.page.inputValue('#nf-total'), await t.page.inputValue('#nf-used'), await t.see('#nf-more')], ['30', '9', '앞서 요청한 수에, 그 뒤에 한 수업과 등록까지 더해 두었습니다.'], '거절된 뒤에 등록한 10회가 더해져 있다');
  await t.closeSheet(); await t.page.evaluate(() => { const S = window.NG.S, l = S.ledger.filter((x) => x.memberId === 'm_b' && x.note === '재등록')[0]; S.ledger.splice(S.ledger.indexOf(l), 1); return window.NG.DB.del('ledger', l.id); }); await t.go('#/home'); await t.go('#/member/m_b'); await t.page.locator('.cr [data-act="countForm"]').click();
  await t.page.fill('#nf-used', '8'); await t.quiet(); await send(/승인 요청을 보냈습니다/); eq([await t.see('.cr-t'), await t.see('.cr-n')], ['횟수 변경 · 대표님 승인 대기', '진행 5회 → 8회']);

  step('거두면 횟수는 그대로이고 대표의 화면에서도 없어진다');
  await boss.sync(); await boss.go('#/counts'); await boss.go('#/home'); ok(/박회원/.test(await boss.see('#cnt-req'))); await t.act('crOff').click(); await t.sheet(/요청 거두기.*횟수는 지금 그대로 둡니다/); await t.sheetAct('confirmOk').click(); await t.toast(/요청을 거두었습니다/);
  eq([await t.count(), await t.page.locator('.cr').count()], ['5 / 20회', 0]); await t.until(() => open().req.some((x) => x.st === 'cx'), 9000, '서버도 안다'); eq(open().req.filter((x) => x.st === 'cx').map((x) => Object.keys(x).sort()), [['dAt', 'id', 'mk', 'st', 'u']], '거둔 요청의 이름과 횟수는 서버에 남지 않는다');
  await boss.sync(); await boss.wait(() => !document.querySelector('#cnt-req'), null, 5000, '대표의 첫 화면에서 없어짐');

  step('인터넷이 없으면 두었다가 이어지면 보낸다. 앱을 닫았다 열어도 남아 있다');
  down(true); await form('m_b', 30, 7, '재등록 횟수가 빠졌음'); await send(/아직 보내지 못했습니다\. 인터넷이 이어지면 앱이 저절로 보냅니다/); eq([await t.count(), await t.see('.cr .hint')], ['5 / 20회', '아직 보내지 못했습니다. 인터넷이 이어지면 앱이 저절로 보냅니다.']);
  await t.go('#/home'); ok(/박회원 ?전체 20회 → 30회, 진행 5회 → 7회 ?보내기 전/.test(await t.see('#app'))); await t.reload(); await t.wait(() => window.NG.Cnt.waiting() === 1, null, 5000, '앱을 다시 열어도 보낼 것이 남아 있다');
  down(false); await t.page.evaluate(() => window.dispatchEvent(new Event('online'))); await t.until(() => open().req.some((x) => x.st === 'wait'), 9000, '저절로 보낸다'); await t.go('#/member/m_b'); ok(/에 보냈습니다\. 승인되면 이 화면의 횟수가 저절로 바뀝니다/.test(await t.see('.cr .hint')), '보냈다', await t.see('.cr .hint'));
  // 대표는 연결이 없으면 눌러도 그대로이고, 다시 누를 수 있다
  await boss.sync(); await boss.go('#/counts'); await boss.go('#/home'); down(true); await boss.act('cntYes').click(); await boss.toast(/저장 서버에 보내지 못했습니다/); eq([await boss.text('[data-act="cntYes"]'), await boss.act('cntYes').evaluate((b) => b.disabled), open().req.filter((x) => x.st === 'wait').length], ['승인', false, 1]);
  down(false); await boss.sleep(500); await boss.act('cntYes').click(); await boss.wait(() => /승인했습니다/.test(document.querySelector('#cnt-req').textContent), null, 9000, '승인했습니다');
  await t.act('memberForm').click(); await t.page.waitForSelector('#sheet-root input'); await t.quiet(); await t.sync(); await t.toast(/대표님이 승인해 박회원/); eq(await t.count(), '5 / 20회', '창을 열어 둔 동안에는 뒤의 화면을 건드리지 않는다'); await t.closeSheet(); await t.wait(() => /7 ?\/ ?30회/.test(document.querySelector('#app').textContent.replace(/\s+/g, ' ')), null, 5000, '창을 닫으면 바뀐 횟수가 보인다'); eq(await t.count(), '7 / 30회');

  step('선생님에게는 이름과 횟수를 돌려주지 않는다. 다른 서버로는 아무것도 가지 않는다');
  { const l = t.requests().filter((r) => /^\/pt-count/.test(r.path)), mine = l.filter((r) => r.answer && JSON.parse(r.answer).admin === false); ok(mine.length > 5 && mine.every((r) => !/회원|"was"|"to"|"why"/.test(r.answer)), '선생님이 받은 답 ' + mine.length + '개'); ok(l.every((r) => r.host === t.hosts.store), '저장 서버로만'); }
});
