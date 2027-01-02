#!/usr/bin/env node
/* ZZA) 유효회원과 만료회원. 회원 화면에는 유효회원만 나오고, 횟수를 다 쓴 회원은 만료회원 폴더에, 인바디로 등록만 된 사람은 그 폴더에 있다 ·
 *      마지막 회차를 확인하면 폴더로 가고 등록 추가를 하면 돌아온다 · 그만둔 회원은 손으로 옮기고 꺼낸다 · 이름으로 찾으면 폴더 안까지 나온다 · 수업할 회원을 고르는 창도 같다 ·
 *      선생님은 회원을 지울 수 없다(단추도, 백업 가져오기로도). 대표 계정의 회원 화면에만 "회원 삭제"가 있다: 기록이 있는 회원은 이름을 적어야 지우고, 지운 뒤에는 열었던 목록으로 돌아간다 */
'use strict';
const D = require('./data');
require('./lib').flow('zza-folders', '유효회원과 만료회원 폴더, 선생님은 회원을 지울 수 없음', {}, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 90 * D.DAY, boss = t.server.admin, me = t.server.users.filter((u) => u !== boss)[0];
  t.secrets.names.push('박회원', '최회원', '정회원', '강회원', '윤회원', '한회원', '010-0000-1234');
  const row = (id, mid, type, qty) => ({ id, memberId: mid, type, qty, note: '', at });
  const les = (id, mid, ago, o) => { const s = D.session17(id, mid, now - ago * D.DAY, Object.assign({ no: null, tot: 30, entries: [D.entry17('스쿼트', '하체', [[20, 12]])] }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너' }; return s; };
  const last = les('s_last', 'm_a', 0.1, { status: 'draft' }); delete last.confirm; last.tx = [];   // 마지막 한 회를 아직 확인하지 않았다
  const rec = les('s_rec', 'm_c', 5), old = les('s_old', 'm_d', 40), rows = {   // 마지막 수업의 차례가 이름의 차례와 반대다
    settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }),
    members: [D.member17('m_a', '김회원', { goal: '하체 근력' }), D.member17('m_b', '박회원'), D.member17('m_c', '최회원'), D.member17('m_d', '정회원'), D.member17('m_e', '이회원'), D.member17('m_i', '강회원', { src: 'inbody', ibAt: now, phone: '010-0000-1234' })],
    sessions: [last, old, rec], inbody: [],
    ledger: [D.added('m_a', 10, at), row('p_a', 'm_a', 'prior', -9), D.added('m_b', 30, at), row('p_b', 'm_b', 'prior', -12), D.added('m_c', 20, at), row('p_c', 'm_c', 'prior', -19), D.usedBy(old), D.added('m_d', 10, at), row('p_d', 'm_d', 'prior', -10), D.usedBy(rec)]
  };
  const names = (sel) => page.$$eval(sel + ' .row .row-t', (l) => l.map((x) => (x.firstChild.textContent || '').trim())), right = (sel) => page.$$eval(sel + ' .row', (l) => l.map((x) => [...x.querySelectorAll('.row-s,.row-r')].map((y) => y.textContent.trim()).join(' | ')));
  const folders = (sel) => page.$$eval(sel + ' .fd', (l) => l.map((x) => [...x.querySelectorAll('span')].map((y) => y.textContent).join(' '))), heads = (sel) => page.$$eval(sel + ' .card-h', (l) => l.map((x) => x.textContent.trim().replace(/(\d+)$/, ' $1')));
  const toast = async (re) => { await t.wait((r) => new RegExp(r).test((document.querySelector('#toast-root') || {}).textContent || ''), re.source, 8000, '알림 ' + re.source); }, quiet = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });
  // 위쪽의 뒤로 가기를 누르고, 그 화면(만료회원 폴더 또는 회원 목록)이 그려질 때까지 기다린다
  const back = async (dir) => { await page.locator('.top-sub a.icon-btn').click(); await t.wait((d) => location.hash === '#/members' + (d ? '/' + d : '') && !!document.querySelector('#mlist') && !!document.querySelector('header [data-act="memberForm"]') === !d, dir || '', 5000, '뒤로 = #/members/' + (dir || '')); };
  const inSheet = (a) => page.locator('#sheet-root [data-act="' + a + '"]'), dir = (id) => page.evaluate((x) => window.NG.M.dirOf(window.NG.M.member(x)), id), day = (ms) => page.evaluate((x) => window.NG.U.mdw(x), ms);

  step('회원 화면에는 유효회원만 나오고, 나머지는 폴더에 있다');
  await t.seed(rows, me); eq(await page.$$eval('.st', (l) => l[3].textContent), '3유효회원', '첫 화면의 숫자도 유효회원이다');
  ok(!/최회원|정회원/.test(await page.evaluate(() => [...document.querySelectorAll('.card')].filter((c) => /남은 횟수 3회 이하/.test(c.textContent)).map((c) => c.textContent).join())), '다 쓴 회원은 "남은 횟수 3회 이하"에 나오지 않는다');
  await t.go('#/members'); eq([await folders('#mlist'), await heads('#mlist'), await names('#mlist')], [['만료회원 2', '인바디 등록 1'], ['유효회원 3'], ['김회원', '박회원', '이회원']]);
  await t.shot('1-list');
  await page.locator('.fd').first().click(); await t.wait(() => location.hash === '#/members/done' && /만료회원/.test((document.querySelector('.top-sub .tt-main') || {}).textContent || ''), null, 5000, '만료회원 폴더');
  eq([await names('#mlist'), await right('#mlist')], [['최회원', '정회원'], ['20 / 20회마지막 ' + await day(rec.startAt), '11 / 10회마지막 ' + await day(old.startAt)]], '마지막에 수업한 회원부터 나온다');
  await page.fill('[data-inp="q"]', 'ㅊㅎ'); eq(await names('#mlist'), ['최회원'], '폴더 안에서 초성으로 찾는다'); await page.fill('[data-inp="q"]', '김회원'); eq([await names('#mlist'), await t.text('#mlist')], [[], '이 폴더에 찾는 회원이 없습니다.'], '폴더에서는 그 안에서만 찾는다');
  await back(); await page.locator('.fd').first().click(); await t.wait(() => location.hash === '#/members/done' && !!document.querySelector('.top-sub'), null, 5000, '만료회원 폴더'); eq([await page.inputValue('[data-inp="q"]'), await names('#mlist')], ['', ['최회원', '정회원']], '폴더를 새로 열면 앞서 찾던 글은 비어 있다'); await t.shot('2-folder');

  step('만료회원을 열면 등록 추가가 위에 보이고, 뒤로 가면 그 폴더다. 등록을 추가하면 유효회원으로 돌아온다');
  const open = () => page.locator('#mlist .row', { hasText: '최회원' }).click(); await open(); await page.waitForSelector('.remain-card'); ok(/최회원 ?만료회원/.test(await t.text('.tt-main')), '이름 옆에 만료회원 표시가 있다', await t.text('.tt-main'));
  eq([await page.locator('.remain-card .btn.primary').allTextContents(), await t.act('memberOut').count(), await t.act('memberIn').count()], [['등록 추가'], 0, 0], '횟수를 다 써서 들어간 회원은 등록 추가가 주황 단추이고, 옮기는 단추는 없다'); await t.shot('3-done-member');
  await back('done'); eq((await names('#mlist')).length, 2, '찾던 글이 비어 있다');
  await open(); await page.locator('.remain-card [data-act="ledgerForm"]').click(); await t.sheet(/등록 추가/); await page.fill('#lf-qty', '10'); await inSheet('ledgerSave').click(); await toast(/저장했습니다\. 최회원 회원을 유효회원으로 옮겼습니다/);
  eq([await dir('m_c'), await t.text('.tt-main'), await page.locator('.remain-card [data-act="ledgerForm"]').count(), await t.act('memberOut').count()], ['on', '최회원', 0, 1]);
  await t.go('#/members'); eq([await folders('#mlist'), await names('#mlist')], [['만료회원 1', '인바디 등록 1'], ['김회원', '박회원', '이회원', '최회원']]);

  step('마지막 회차를 확인하면 만료회원 폴더로 가고 그렇게 알린다. 확인을 취소하면 돌아온다');
  await t.go('#/review/s_last'); await t.act('confirmTrainer').click(); await t.sheet(/트레이너 확인으로 기록/); await inSheet('confirmOk').click(); await toast(/1회 차감했습니다\. 등록한 10회를 모두 진행해 만료회원 폴더로 옮겼습니다/); eq(await dir('m_a'), 'done');
  await quiet(); await t.act('unconfirm').click(); await inSheet('confirmOk').click(); await toast(/확인을 취소하고 1회를 되돌렸습니다/); eq(await dir('m_a'), 'on');
  await quiet(); await t.act('confirmTrainer').click(); await inSheet('confirmOk').click(); await toast(/만료회원 폴더로 옮겼습니다/); await t.go('#/'); eq(await page.$$eval('.st', (l) => l[3].textContent), '3유효회원');

  step('그만둔 회원은 만료회원으로 옮긴다. 남은 횟수가 보이고, 꺼내거나 수업을 시작하면 돌아온다');
  await t.go('#/members'); await page.locator('#mlist .row', { hasText: '박회원' }).click(); await t.act('memberOut').click(); await toast(/박회원 회원을 만료회원 폴더로 옮겼습니다\. 수업 기록과 횟수는 그대로 있습니다/);
  eq([await dir('m_b'), await t.pack('m_b')], ['done', { total: 30, remain: 18, used: 12 }]); ok(/만료회원 폴더로 옮겨 둔 회원입니다/.test(await t.text('#app')), '언제 옮겼는지 보인다'); await t.shot('4-moved');
  await back(); ok(!(await names('#mlist')).includes('박회원')); await t.go('#/members/done');
  eq((await right('#mlist')).filter((x) => /남은/.test(x)), ['남은 18회 | 12 / 30회수업 기록 없음']); await t.reload(); eq(await dir('m_b'), 'done', '앱을 다시 열어도 그대로다');
  await t.go('#/member/m_b'); await t.act('memberIn').click(); await toast(/박회원 회원을 유효회원으로 옮겼습니다/); eq(await dir('m_b'), 'on'); await t.sleep(500); await t.act('memberOut').click(); await t.sleep(300); eq(await dir('m_b'), 'done');

  await page.evaluate(() => { window.NG.M.member('m_d').out = Date.now(); }); await t.go('#/member/m_d'); eq([/만료회원 폴더로 옮겨 둔 회원입니다/.test(await t.text('#app')), await t.act('memberIn').count(), await page.locator('.remain-card [data-act="ledgerForm"]').count()], [true, 0, 1], '손으로 옮긴 회원이 횟수까지 다 썼으면, 돌아오는 길은 등록 추가뿐이다'); await page.evaluate(() => { delete window.NG.M.member('m_d').out; });

  step('수업할 회원을 고르는 창: 유효회원이 나오고, 폴더를 누르면 그 자리에서 열린다. 이름으로 찾으면 폴더 안까지 나온다');
  await t.go('#/'); await t.act('pickMember').click(); await t.sheet(/수업할 회원 선택/); eq([await folders('#plist'), await heads('#plist'), await names('#plist')], [['만료회원 3', '인바디 등록 1'], ['유효회원 2'], ['이회원', '최회원']]);
  await page.locator('#plist .fd').nth(1).click(); eq([await heads('#plist'), await names('#plist'), await page.$$eval('#plist .fd', (l) => l.map((x) => x.getAttribute('aria-pressed')))], [['인바디 등록 1'], ['강회원'], ['false', 'true']]); await t.shot('5-pick');
  await t.sleep(400); await page.locator('#plist .fd').nth(1).click(); eq(await heads('#plist'), ['유효회원 2'], '한 번 더 누르면 닫힌다');
  await page.fill('#pq', '회원'); eq(await heads('#plist'), ['유효회원 2', '만료회원 3', '인바디 등록 1']); await t.shot('6-find'); await page.fill('#pq', 'ㅂㅎㅇ'); eq([await heads('#plist'), await names('#plist')], [['만료회원 1'], ['박회원']]);
  await page.fill('#pq', '정회원'); await page.locator('#plist .row').click(); await t.sheet(/정회원 회원은 등록한 횟수를 모두 진행했습니다\. 재등록했으면 “등록 추가”부터 하세요/); await inSheet('sheetClose').last().click();
  await t.act('pickMember').click(); await page.fill('#pq', '박'); await page.locator('#plist .row').click(); await t.wait(() => /^#\/lesson\//.test(location.hash), null, 8000, '수업 화면'); eq(await dir('m_b'), 'on', '옮겨 둔 회원이 다시 수업하면 유효회원이다');
  await t.sheet(/녹음 동의가 없습니다/); await inSheet('recSkip').click(); await t.go('#/member/m_b'); await t.sleep(500); await t.act('memberOut').click(); await toast(/이 회원의 수업이 진행 중입니다/); eq(await dir('m_b'), 'on');
  await page.evaluate(() => { const s = window.NG.M.live(); return window.NG.M.deleteSession(s.id); }); await t.go('#/');

  step('회원 화면의 찾기는 모든 회원에서 찾고, 회원을 열었다 돌아와도 찾던 글이 남는다');
  await t.go('#/members'); await page.fill('[data-inp="q"]', 'ㅈㅎ'); eq([await heads('#mlist'), await names('#mlist'), await folders('#mlist')], [['만료회원 1'], ['정회원'], []]);
  await page.locator('#mlist .row').click(); await page.waitForSelector('.remain-card'); await back(); eq([await page.inputValue('[data-inp="q"]'), await names('#mlist')], ['ㅈㅎ', ['정회원']]);
  await page.fill('[data-inp="q"]', '없는이름'); eq(await t.text('#mlist'), '찾는 회원이 없습니다.'); await page.fill('[data-inp="q"]', '');
  await t.go('#/log'); await t.go('#/member/m_d'); await back('done'); ok(true, '다른 화면에서 연 만료회원의 뒤로는 만료회원 폴더다'); await t.go('#/members/없는폴더'); eq((await heads('#mlist')), ['유효회원 3']);

  step('선생님은 회원을 지울 수 없다: 단추가 없고, 회원이 사라지는 백업 가져오기도 되지 않는다');
  await t.go('#/member/m_e'); eq([await page.locator('[data-act="delMember"],[data-act="delGo"]').count(), /삭제|지우기/.test(await page.evaluate(() => [...document.querySelectorAll('#app button, #app a')].map((x) => x.textContent).join()))], [0, false]);
  await t.go('#/settings'); ok(!/회원 삭제/.test(await t.text('#app')));
  await page.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-id', 'm_e'); const i = document.createElement('input'); i.id = 'dm-name'; i.value = '이회원'; document.body.append(i); window.NG.A.delMember(b); window.NG.A.delGo(b); i.remove(); }); await t.sleep(200); eq([await t.sheetTitle(), await page.evaluate(() => !!window.NG.M.member('m_e'))], ['', true], '단추 없이 불러도, 이름까지 맞게 적혀 있어도 지우지 않는다');
  const file = (ms, o) => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(Object.assign({ app: 'ngpt', ver: 1, at: new Date(now).toISOString(), data: { members: ms, sessions: [], inbody: [], ledger: [], kv: [] } }, o))) }), all = () => page.evaluate(() => window.NG.S.members.map((m) => m.id).sort().join(' '));
  await page.setInputFiles('#imp-file', file([D.member17('m_n', '윤회원')])); await t.sheet(/이 기기에만 있는 회원 5명이 사라지게 되어 가져오지 않습니다/); eq(await page.locator('#sheet-root [data-act="confirmOk"]').count(), 0); await t.shot('7-import');
  await inSheet('impMerge').click(); await t.sheet(/백업 파일 합치기.*새로 추가 1명/); await inSheet('mergeGo').click(); await toast(/합쳤습니다/); eq(await all(), 'm_a m_b m_c m_d m_e m_i m_n', '파일을 다시 고르지 않아도 합친다');
  await t.sleep(300); const keep = await page.evaluate(() => window.NG.S.members.filter((m) => m.id !== 'm_i').map((m) => Object.assign({}, m))); await page.setInputFiles('#imp-file', file(keep)); await t.sheet(/이 기기에만 있는 회원 1명은 사라집니다/); ok(true, '인바디로 등록만 된 사람은 막지 않는다: 새 폰에 백업을 가져올 때 먼저 들어와 있을 수 있다'); await inSheet('sheetClose').last().click();

  step('대표 계정: 회원 화면 맨 아래의 "회원 삭제"로 지운다');
  await t.seed({ settings: rows.settings }, boss);
  await t.go('#/settings'); await page.setInputFiles('#imp-file', file([D.member17('m_n', '윤회원')])); await t.sheet(/이 기기에만 있는 회원 6명은 사라집니다/); eq(await inSheet('confirmOk').count(), 1, '대표 계정에서는 알리고 가져올 수 있다'); await inSheet('sheetClose').last().click();
  const del = () => page.locator('main [data-act="delMember"]'), see = async (id) => { await page.locator('#mlist a[href="#/member/' + id + '"]').click(); await page.waitForSelector('.remain-card'); }, hash = () => page.evaluate(() => location.hash);
  await t.go('#/members'); await see('m_n'); eq([await del().count(), await del().textContent()], [1, '회원 삭제']);
  await page.evaluate(() => { window.NG.S.sessions.push({ id: 's_lv', memberId: 'm_n', status: 'live', startAt: Date.now(), entries: [], tx: [] }); }); await quiet(); await del().click(); await toast(/이 회원의 수업이 진행 중입니다/); eq(await t.sheetTitle(), '', '수업 중인 회원은 지우지 않는다');
  await page.evaluate(() => { const S = window.NG.S; S.sessions = S.sessions.filter((s) => s.id !== 's_lv'); }); await t.sleep(500); await quiet(); await del().click(); await t.sheet(/^윤회원 회원 삭제.*회원 정보를 지웁니다\.\s*되돌릴 수 없습니다/);
  eq(await page.locator('#dm-name').count(), 0, '수업도 횟수도 없는 회원은 이름을 묻지 않는다'); await inSheet('sheetClose').last().click(); ok((await all()).includes('m_n'), '취소하면 그대로다');
  await t.go('#/members'); await page.fill('#app .find input', '윤회원'); await see('m_n');   // 이름을 찾아서 들어온 길
  await t.sleep(500); await del().click(); await inSheet('delGo').click(); await toast(/^윤회원 회원을 삭제했습니다/); eq([await page.inputValue('#app .find input'), await page.locator('#mlist .row').count() > 0], ['', true], '지운 회원을 찾던 말은 남지 않는다'); eq([await all(), await t.sheetTitle(), await hash(), (await t.db('members')).some((m) => m.id === 'm_n')], ['m_a m_b m_c m_d m_e m_i', '', '#/members', false], '지운 뒤에는 회원 목록이다');

  step('기록이 있는 회원은 이름을 적어야 지우고, 폴더에서 연 회원이면 그 폴더로 돌아간다');
  await t.go('#/members/done'); await see('m_d'); await quiet(); await del().click(); await t.sheet(/^정회원 회원 삭제.*회원 정보와 수업 기록 1건, 횟수 내역까지 모두 지웁니다\.\s*되돌릴 수 없습니다\.\s*이미 보낸 리포트 링크.*다른 선생님 폰의 자료는 남습니다/); await t.shot('8-delete');
  await inSheet('delGo').click(); await toast(/적은 이름이 회원 이름과 다릅니다/); await page.fill('#dm-name', '박회원'); await quiet(); await inSheet('delGo').click(); await toast(/적은 이름이 회원 이름과 다릅니다/); ok((await all()).includes('m_d'), '이름이 맞지 않으면 지우지 않는다');
  await page.fill('#dm-name', ' 정회원 '); await quiet(); await inSheet('delGo').click(); await toast(/^정회원 회원을 삭제했습니다/); eq([await all(), await hash(), await names('#mlist')], ['m_a m_b m_c m_e m_i', '#/members/done', ['김회원']]);
  eq([(await t.db('sessions')).some((s) => s.memberId === 'm_d'), (await t.db('ledger')).some((l) => l.memberId === 'm_d')], [false, false], '수업 기록과 횟수 내역도 지워진다');
  await page.evaluate(() => history.back()); await t.sleep(400); ok(!/^#\/member\//.test(await hash()), '뒤로 가도 지운 회원의 화면은 나오지 않는다', await hash());
  await t.go('#/members'); await t.go('#/members/done'); await see('m_a'); await t.sleep(500); await del().click(); await page.fill('#dm-name', '김회원'); await inSheet('delGo').click(); await t.wait(() => location.hash === '#/members', null, 5000, '폴더가 비면 회원 목록으로');
  step('이름을 묻지 않는 창을 열어 둔 사이에 횟수가 적히면 이름을 묻는다');
  await t.go('#/member/m_e'); await t.sleep(500); await del().click(); eq(await page.locator('#dm-name').count(), 0); await page.evaluate((r) => { window.NG.S.ledger.push(r); }, row('a_e', 'm_e', 'add', 10)); await inSheet('delGo').click(); await page.waitForSelector('#dm-name'); ok((await all()).includes('m_e')); await inSheet('sheetClose').last().click();
  await page.evaluate(() => { const S = window.NG.S; S.members = S.members.filter((m) => m.id !== 'm_i'); }); await t.go('#/members'); eq(await folders('#mlist'), ['만료회원 0'], '인바디로 등록만 된 사람이 없으면 그 폴더도 없다');
});
