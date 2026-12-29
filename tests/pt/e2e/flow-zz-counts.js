#!/usr/bin/env node
/* ZZ) 대표의 "횟수 관리" 화면. 폰 두 대와 진짜 워커 코드로 본다:
 *     여러 요청을 한꺼번에 승인한다 · 잠금을 풀면 이유만 적고 바로 바뀌고, 다시 켜면 요청으로 돌아온다 · 대표 계정에서는 요청 없이 바로 고친다 ·
 *     처음 적은 횟수, 등록 추가, 차감 취소, 서명도 녹음도 없는 확인, 백업 합치기, 회원 자료 지우기가 기록에 모인다 · 지난달 기록도 본다 · 회원 한 명의 기록을 지운다 · 선생님 계정에서는 열리지 않는다 */
'use strict';
const D = require('./data'), P = require('./phones-lib');
require('./lib').flow('zz-counts', '대표의 횟수 관리 화면', { real: P.real }, async (t) => {
  const { ok, eq, step } = t, now = Date.now(), at = now - 60 * D.DAY;
  t.secrets.names.push('박회원', '최회원', '정회원', '강회원');
  const les = (id, mid, ago, o) => { const s = D.session17(id, mid, now - ago * D.DAY, Object.assign({ no: null, tot: 30, entries: [D.entry17('스쿼트', '하체', [[20, 12]])] }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너' }; return s; };
  const s1 = les('s_1', 'm_a', 9), s2 = les('s_2', 'm_a', 3, { status: 'draft', tx: [], txt: '' }), row = (id, mid, type, qty) => ({ id, memberId: mid, type, qty, note: '', at }); delete s2.confirm; s2.tx = [];
  const set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.2' }), led = [D.added('m_a', 30, at), row('l_p', 'm_a', 'prior', -13), D.usedBy(s1), D.added('m_b', 20, at), D.added('m_c', 10, at)];
  const { boss, hide, acc, open, log, bucket } = await P.two(t, { settings: set, sessions: [s1, s2], members: [D.member17('m_a', '김회원'), D.member17('m_b', '박회원'), D.member17('m_c', '정회원'), D.member17('m_d', '이회원')], ledger: led }, { settings: set, sessions: [], members: [D.member17('m_z', '최회원')], ledger: [D.added('m_z', 10, at)] });
  const fix = async (p, mid, total, used, why, re) => { await p.go('#/member/' + mid); await p.act('countForm').click(); await p.page.waitForSelector('#nf-used'); if (total) await p.page.fill('#nf-total', String(total)); await p.page.fill('#nf-used', String(used)); if (why) await p.page.fill('#nf-why', why); const b = p.sheetAct('countSave'), w = await b.textContent(); await p.quiet(); await b.click(); await p.toast(re); return w; };
  const has = (re, what) => boss.wait((r) => new RegExp(r).test(document.querySelector('#app').textContent), re.source, 9000, what || re.source), rows = () => boss.page.$$eval('[data-act="cntRow"]', (l) => l.map((x) => [...x.querySelectorAll('.row-t,.row-s')].slice(0, 2).map((y) => y.textContent.trim()).join(' | ')));

  step('여러 요청을 한꺼번에 승인한다');
  await t.wait(() => window.NG.Cnt.ready(), null, 8000, '서버에 승인 길이 있다');
  for (const [m, n, u] of [['m_a', 0, 15], ['m_b', 30, 4], ['m_c', 0, 2]]) eq(await fix(t, m, n, u, '종이 일지와 맞춤', /승인 요청을 보냈습니다/), '승인 요청');
  await boss.go('#/settings'); await boss.sync(); await boss.wait(() => /기다리는 요청이 3건/.test(document.querySelector('#cnt-card').textContent), null, 9000, '설정의 칸'); eq(await boss.text('#cnt-card .count'), '3');
  await boss.page.locator('#cnt-card a').click(); await has(/승인을 기다리는 요청 ?3/); await has(/이번 달에 달라진 횟수가 없습니다/); await boss.shot('1-counts');
  await boss.act('cntAll').click(); await boss.sheet(/기다리는 요청 3건을 모두 승인합니다: 김회원, 박회원, 정회원\. 선생님이 앱을 열면 그 폰에서 바뀝니다/); await boss.sheetAct('confirmOk').click(); await has(/승인을 기다리는 요청 ?0/);
  eq([await boss.page.locator('.cq-a').count(), await boss.page.locator('[data-act="cntAll"]').count(), /아직 선생님 폰에서 바뀌지 않은 것 3건: 김회원\(선생님\), 박회원\(선생님\), 정회원\(선생님\)/.test(await boss.see('#cnt-req'))], [3, 0, true]);
  await t.quiet(); await t.sync(); await t.toast(/대표님이 승인해 김회원, 박회원, 정회원 회원의 횟수를 바꿨습니다/); eq(await t.page.evaluate(() => ['m_a', 'm_b', 'm_c'].map((x) => { const p = window.NG.M.pack(x); return [p.total, p.used]; })), [[30, 15], [30, 4], [10, 2]]);
  await t.until(() => log().length === 3 && open().req.every((x) => x.done), 15000, '세 건 모두 고쳤다고 알린다');

  step('잠금을 풀면 이유만 적고 바로 바뀐다. 다시 켜면 요청으로 돌아온다');
  await boss.act('cntLock').click(); await boss.sheet(/횟수 잠금 풀기/); await boss.sheetAct('confirmOk').click(); await boss.toast(/잠금을 풀었습니다/); eq(await boss.act('cntLock').getAttribute('aria-checked'), 'false');
  eq(await fix(t, 'm_b', 0, 5, '하나 빠뜨림', /전체 30회 중 5회 진행으로 저장했습니다/), '승인 요청', '이 폰은 아직 잠근 줄 안다. 서버가 바로 승인으로 답한다'); eq([await t.count(), await t.page.locator('.cr').count()], ['5 / 30회', 0]);
  eq(await fix(t, 'm_b', 0, 6, '다시 셈', /전체 30회 중 6회 진행으로 저장했습니다/), '저장', '잠금이 풀린 것을 안 뒤'); eq([await t.count(), await t.see('.led tbody tr:first-child td:last-child')], ['6 / 30회', '진행 5→6회 · 다시 셈 · 선생님'], '승인이 아니라 바로 고친 줄이다');
  await boss.act('cntLock').click(); await boss.toast(/횟수를 잠갔습니다/); eq(await fix(t, 'm_b', 0, 7, '또 셈', /승인 요청을 보냈습니다/), '저장', '이 폰은 아직 풀린 줄 안다. 서버가 잠겨 있어 요청이 된다'); eq(await t.count(), '6 / 30회');
  await t.act('countForm').click(); await t.sheet(/승인을 기다리는 요청이 있습니다\. 다시 보내면 앞의 요청은 거두고/); eq([await t.text('#sheet-root [data-act="countSave"]'), await t.page.inputValue('#nf-used')], ['승인 요청', '7']); await t.sheetAct('sheetClose').last().click();

  step('횟수가 달라지는 다른 일은 막지 않고 기록한다');
  await fix(t, 'm_d', 20, 3, '', /전체 20회 중 3회 진행으로 저장했습니다/);   // 처음 적는 횟수
  await t.act('ledgerForm').click(); await t.page.waitForSelector('#lf-note'); await t.sheetAct('packPreset').filter({ hasText: '10회' }).click(); await t.page.fill('#lf-note', '재등록'); await t.sheetAct('ledgerSave').click(); await t.sleep(400);
  await t.go('#/review/s_2'); await t.page.waitForSelector('#entries'); await t.act('confirmTrainer').click(); await t.sleep(500); const ask = t.sheetAct('confirmOk'); if (await ask.count()) await ask.click();
  await t.wait(() => !!window.NG.M.session('s_2').confirm, null, 5000, '강사 확인'); await t.act('unconfirm').click(); await t.sheet(/되돌/); await t.sheetAct('confirmOk').click(); await t.sleep(400);
  const f = { app: 'ngpt', ver: 1, at: new Date(now).toISOString(), data: { members: [D.member17('m_c', '정회원')], sessions: [], inbody: [], ledger: [Object.assign(D.added('m_c', 5, Date.now()), { id: 'l_new' })], kv: [] } };
  await t.go('#/settings'); await t.page.setInputFiles('#mrg-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) }); await t.sheet(/백업 파일 합치기/); await t.sheetAct('mergeGo').click(); await t.wait(() => window.NG.M.pack('m_c').total === 15, null, 8000, '합치기');
  const mine = await t.login(acc.admin); await t.wipeMember('m_d'); await t.until(() => log().some((x) => x.k === 'del'), 9000, '지운 기록'); await t.login(mine); await t.sync();   // 회원 자료는 대표가 그 폰에서 제 계정으로 로그인해 지운다
  await t.until(() => ['reg', 'add', 'conf', 'undo', 'imp', 'del'].every((k) => log().some((x) => x.k === k)), 20000, '여섯 가지가 서버에 적힌다');

  step('대표 계정에서는 요청 없이 바로 고치고, 그것도 기록에 남는다');
  eq(await fix(boss, 'm_z', 0, 4, '종이 일지와 맞춤', /전체 10회 중 4회 진행으로 저장했습니다/), '저장'); eq(await boss.count(), '4 / 10회'); await boss.until(() => log().some((x) => x.n === '최회원'), 9000, '기록');

  step('최근 횟수 변경: 새것부터 보이고, 누르면 자세히 본다');
  await boss.go('#/counts'); await boss.page.waitForSelector('[data-act="cntRow"]'); const l = await rows(), d2 = await t.page.evaluate((x) => window.NG.U.mdw(x), s2.startAt);
  eq([l[0], l.slice(1).sort()], ['최회원 | 횟수 고침 · 진행 0회 → 4회', ['이회원 | 회원 자료 지움 · 전체 30회, 진행 3회이던 회원', '정회원 | 백업 파일로 바뀜 · 전체 10회 → 15회', '김회원 | 차감 취소 · ' + d2 + ' 수업 확인 취소 · 전체 30회, 진행 15회', '김회원 | 서명도 녹음도 없이 확인 · ' + d2 + ' 수업 · 전체 30회, 진행 16회', '이회원 | 등록 추가 · +10회 · 전체 30회, 진행 3회', '이회원 | 횟수 처음 적음 · 전체 20회, 진행 3회', '박회원 | 횟수 고침 · 진행 5회 → 6회', '박회원 | 횟수 고침 · 진행 4회 → 5회', '박회원 | 횟수 고침 · 전체 20회 → 30회, 진행 0회 → 4회', '정회원 | 횟수 고침 · 진행 0회 → 2회', '김회원 | 횟수 고침 · 진행 14회 → 15회'].sort()]);
  await boss.shot('2-log'); const see = async (re) => { await boss.page.locator('[data-act="cntRow"]').filter({ hasText: re }).first().click(); await boss.page.waitForSelector('#sheet-root .kv'); const x = await boss.see('#sheet-root .kv'); await boss.sheetAct('sheetClose').last().click(); await boss.sleep(500); return x.replace(/\d+\/\d+\([^)]\) \d+:\d+/g, '언제'); };
  eq([await see(/진행 14회 → 15회/), await see(/진행 5회 → 6회/), await see(/최회원/), await see(/등록 추가/)], ['한 일횟수 고침내용진행 14회 → 15회이유종이 일지와 맞춤선생님선생님한 때언제승인언제에 승인함', '한 일횟수 고침내용진행 5회 → 6회이유다시 셈선생님선생님한 때언제승인잠금이 꺼져 있어 바로 고침', '한 일횟수 고침내용진행 0회 → 4회이유종이 일지와 맞춤선생님대표한 때언제승인대표님 계정에서 바로 고침', '한 일등록 추가내용+10회 · 전체 30회, 진행 3회메모재등록선생님선생님한 때언제']);

  step('지난달 기록을 이어 본다. 연결이 안 되면 다시 누를 수 있다');
  const ym = await boss.page.evaluate(() => [window.NG.Cnt.ym(), window.NG.Cnt.ym(1), window.NG.Cnt.ym(12)]), kst = (b) => { const x = new Date(Date.now() + 32400000), n = x.getUTCFullYear() * 12 + x.getUTCMonth() - b; return Math.floor(n / 12) + String(n % 12 + 1).padStart(2, '0'); }; eq(ym, [kst(0), kst(1), kst(12)], '한국시간의 달');
  await bucket.put('__meta/ptcount/log/' + ym[1] + '.json', JSON.stringify({ log: [{ id: 'old1', k: 'add', u: '선생님', mk: 'm_q', n: '강회원', at: now - 40 * D.DAY, rv: now - 40 * D.DAY, q: 20, to: { t: 40, u: 12 } }] })); eq(await boss.text('[data-act="cntMore"]'), Number(ym[1].slice(4)) + '월 기록 보기');
  await boss.page.evaluate(() => Promise.all([window.NG.A.cntMore(), window.NG.A.cntMore()])); await has(/강회원/); eq([(await rows()).pop(), (await rows()).length, await boss.text('[data-act="cntMore"]')], ['강회원 | 등록 추가 · +20회 · 전체 40회, 진행 12회', 13, Number(kst(2).slice(4)) + '월 기록 보기'], '두 번 눌러도 한 달만 더 보인다');

  step('회원 한 명의 기록을 서버에서 지운다. 기다리는 요청은 남는다');
  await boss.page.locator('[data-act="cntRow"]').filter({ hasText: '박회원' }).first().click(); await boss.sheetAct('cntWipe').click(); await boss.sheet(/이 회원의 이름과 횟수 기록을 저장 서버에서 모두 지웁니다/); await boss.sheetAct('confirmOk').click(); await boss.toast(/지웠습니다/); await boss.sleep(300);
  eq([(await rows()).filter((x) => /박회원/.test(x)).length, log().filter((x) => x.n === '박회원').length, open().req.filter((x) => x.n === '박회원').map((x) => x.st)], [0, 0, ['wait']]);

  step('선생님 계정: 이 화면도, 설정의 칸도 없다. 도움말은 계정에 맞게 나온다');
  await t.go('#/counts'); ok(/대표님 계정에서만 볼 수 있는 화면입니다/.test(await t.see('#app')) && await t.page.locator('[data-act="cntLock"]').count() === 0); await t.go('#/settings'); eq(await t.page.locator('#cnt-card').evaluate((x) => x.hidden), true);
  await t.go('#/help'); ok(/횟수를 고치려면 대표님 승인이 필요합니다/.test(await t.see('#app')) && /저장 서버에 올라가는 것: 운동일지 주소를 보낸 회원의.*횟수를 고치거나 되돌린 기록\(.*일지 확인 기록\(6판 동의서에.*선생님들이 새로 쓴 운동 이름과 잘못 들린 운동 이름\(어느 회원의 수업인지는 적지 않음\)\./.test(await t.see('#app'))); await boss.go('#/help'); ok(/요청은 대표님의 첫 화면과 설정 → 횟수 관리에 나옵니다/.test(await boss.see('#app')));
  void hide;
});
