#!/usr/bin/env node
/* ZZN) 인바디가 누구에게 들어가는가. 센터 PC 프로그램이 올린 것과 같은 봉인 상자를 받아서 푼다 ·
 *      번호를 적지 않은 회원도 이름이 같으면 묻지 않고 들어가고, 따로 등록돼 있던 같은 사람은 합쳐진다 · 같은 이름이 둘이면 횟수를 적고 수업하는 회원이다 ·
 *      연락처에 다른 번호가 적혀 있으면 회원 화면에서 한 번 눌러 넣는다 · 다른 사람 것이면 옮기고, 다시 받아도 섞이지 않는다 ·
 *      회원을 새로 적거나 이름을 고쳐도 합쳐진다 · 창이 열려 있는 동안에는 합치지 않는다 · 정할 수 없는 것만 대기함에 남는다 */
'use strict';
const D = require('./data'), C = require('crypto');
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// agent/inbody 의 ptSeal 과 같은 봉인
const seal = (id, key, o) => { const iv = C.randomBytes(12), c = C.createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from('NGIB1:' + id)); return JSON.stringify({ v: 1, iv: b64u(iv), ct: b64u(Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final(), c.getAuthTag()])) }); };
require('./lib').flow('zzn-inbody', '인바디가 이미 있는 회원에게 저절로 들어감', {}, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 30 * D.DAY, id = b64u(C.randomBytes(18)), key = C.randomBytes(32), code = 'NGIB1.' + id + '.' + b64u(key), P = (n) => '010-0000-' + n;
  t.secrets.names.push('박회원', '최회원', '정회원', '강회원', '윤회원', '한회원', '양회원', '남회원', '하회원', '방회원', '010-0000-', '0100000');
  const day = (n) => new Date(now - n * D.DAY + 9 * 3600000).toISOString().slice(0, 10), items = []; let seq = 0;
  const it = (name, phone, ago, w) => items.push({ k: 'abcd' + String(++seq).padStart(6, '0'), who: { name, phone: phone ? P(phone) : '' }, rec: { date: day(ago), time: '10:' + String(seq).padStart(2, '0'), w, smm: 25.5, bfm: 15, pbf: 22.1, bmi: 23, bmr: 1400, vfl: 6, score: 74 } });
  // 옮긴 측정이 다 적힌 뒤에 회원을 적으므로 저장은 화면의 알림보다 100분의 1초쯤 늦다. 사람이 할 수 없는 그 틈에 앱을 다시 열지 않게 저장을 기다린다(끝내 다르면 뒤의 확인이 잡는다)
  const saved = () => page.evaluate(async () => { const D = window.NG.DB, S = window.NG.S, k = (l) => JSON.stringify(l.map((x) => JSON.stringify(x)).sort()); for (let i = 0; i < 100; i++) { if (k(await D.all('members')) === k(S.members) && k(await D.all('inbody')) === k(S.inbody)) return; await new Promise((r) => setTimeout(r, 20)); } });
  const box = () => t.server.state.objects.set('pti/' + id + '.json', { ct: 'application/json', body: Buffer.from(seal(id, key, { branch: '테스트점', at: new Date().toISOString(), items })) });
  const quiet = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; }), said = () => t.text('#toast-root'), toast = (re) => t.wait((r) => new RegExp(r).test(((document.querySelector('#toast-root') || {}).textContent || '').replace(/\s+/g, ' ')), re.source, 8000, '알림 ' + re.source);
  // 이름 · 연락처 · 인바디로 등록만 된 사람인가 · 인바디 몇 건
  const who = (name) => page.evaluate((x) => window.NG.S.members.filter((m) => !x || m.name === x).map((m) => [m.name, m.phone.slice(-4) || '-', m.src === 'inbody' ? '등록' : '회원', window.NG.M.inbodyOf(m.id).length].join(' ')).sort(), name || ''), n = (mid) => page.evaluate((x) => window.NG.M.inbodyOf(x).length, mid);
  const card = async () => (await page.evaluate(() => [...document.querySelectorAll('.card')].filter((c) => (c.querySelector('h2') || {}).textContent === '인바디')[0].textContent)).replace(/\s+/g, ' ').slice(5), rows = (sel) => page.$$eval(sel, (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  const inSheet = (a) => page.locator('#sheet-root [data-act="' + a + '"]'), pick = async (name) => { await page.fill('#pq', name); await page.locator('#plist .row', { hasText: name }).first().click(); }, get = async () => { box(); await t.go('#/settings'); await quiet(); await t.act('ibFetch').click(); await t.wait(() => (document.querySelector('#toast-root') || {}).textContent, null, 8000, '받은 뒤의 알림'); return said(); };
  const tap = async (a) => { await t.sleep(460); await t.act(a).click(); };   // 앞에 누른 자리와 겹치면 앱이 두 번 톡톡 누른 것으로 본다
  const folder = () => page.evaluate(() => window.NG.S.members.filter((m) => window.NG.M.dirOf(m) === 'ib').map((m) => m.name).sort());

  step('연결하면 저절로 들어간다: 번호를 적은 회원, 번호를 비워 둔 회원(이름으로), 앞의 판이 따로 등록해 둔 사람까지');
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), sessions: [], inbody: [{ id: 'ibold000001', memberId: 'm_x', date: day(3), time: '09:00', weight: 71.5, smm: 30, fatPct: 20, src: 'auto', k: 'abcdef0001' }],
    members: [D.member17('m_a', '김회원', { phone: P('1001') }), D.member17('m_b', '이회원', { memo: '무릎' }), D.member17('m_c', '박회원'), D.member17('m_c2', '박회원'), D.member17('m_d', '최회원', { phone: P('2004') }), D.member17('m_x', '이회원', { src: 'inbody', ibAt: now, phone: P('1002') }), D.member17('m_e', '정회원')],
    ledger: [D.added('m_a', 10, at), D.added('m_b', 20, at), D.added('m_c2', 30, at), D.added('m_d', 10, at), D.added('m_e', 10, at)] }, t.server.users[0]);
  it('김회원', '1001', 1, 60.1); it('이회원', '1002', 1, 71); it('박 회원 님', '1003', 1, 55.5); it('최회원', '1004', 1, 80); it('강회원', '1005', 1, 66); box();
  await t.go('#/settings'); await page.fill('#ib-code', code); await t.act('ibAdd').click(); await toast(/연결했습니다\. 인바디 5건을 받았습니다\. 2명은 회원에 없어 새로 등록했습니다\. 이름으로 찾아 넣은 회원: 이회원, 박회원\./);
  eq(await who(), ['강회원 1005 등록 1', '김회원 1001 회원 1', '박회원 - 회원 0', '박회원 - 회원 1', '이회원 - 회원 2', '정회원 - 회원 0', '최회원 1004 등록 1', '최회원 2004 회원 0'], '따로 등록돼 있던 이회원은 합쳐졌고, 연락처는 건드리지 않는다');
  eq([await n('m_c'), await n('m_c2'), await t.sheetTitle()], [0, 1, ''], '같은 이름이 둘이면 횟수를 적은 회원에게 들어간다. 아무것도 묻지 않는다'); await quiet(); await t.shot('1-settings');
  await t.go('#/'); ok(!/인바디 대기함/.test(await t.text('#app')), '대기함에 남은 것이 없다');
  await t.go('#/member/m_b'); ok(/^이름이 같아 넣은 인바디입니다\. 인바디에 넣은 번호는 끝자리가 1002입니다\. 다른 사람 것이면 옮기기첫 측정/.test(await card()), '회원 화면에 어떻게 들어왔는지 보인다', await card()); await t.shot('2-by-name');
  await t.go('#/member/m_a'); ok(/^최근/.test(await card()), '번호가 같은 회원에게는 아무 말도 없다', await card());
  await t.go('#/period/m_b'); ok(/인바디 변화.*이름이 같아 넣은 인바디입니다.*보내기 전에 이 회원의 것이 맞는지 보세요\.체중/.test(await t.text('#app')), '기간 리포트에도 들어가고, 보내기 전에 한 번 보라고 한다'); await t.shot('3-period');
  ok(!/이름이 같아/.test(JSON.stringify(await page.evaluate(() => window.NG.M.periodPayload(window.NG.M.member('m_b'), Date.now() - 56 * 86400000, Date.now(), 8)))), '그 말은 회원에게 나가지 않는다');

  step('연락처에 다른 번호가 적힌 회원: 저절로 넣지 않고 회원 화면에서 한 번 눌러 넣는다');
  await t.go('#/member/m_d'); ok(/같은 이름의 인바디가 따로 있습니다번호 끝자리 1004 · 측정 1건/.test(await card()), '회원 화면에 보인다', await card()); await t.shot('4-twin');
  await tap('ibTwin'); await toast(/최회원 회원에게 인바디 1건을 넣었습니다/); eq([await who('최회원'), /따로 있습니다/.test(await card())], [['최회원 2004 회원 1'], false]);
  it('최회원', '1004', 0, 79.5); await get(); eq(await who('최회원'), ['최회원 2004 회원 2'], '다음부터는 그 번호로 재어도 바로 들어간다');
  ok(/^골라서 넣은 인바디입니다\. 인바디에 넣은 번호는 끝자리가 1004입니다\. 다른 사람 것이면 옮기기/.test(await (await t.go('#/member/m_d'), card)()), '고른 것도 보이고 되돌릴 수 있다', await card()); await tap('ibNo'); await inSheet('ibNoNew').click(); await toast(/인바디 등록 폴더에 따로 두었습니다/);
  it('최회원', '1004', 0, 79); await get(); eq(await who('최회원'), ['최회원 1004 등록 3', '최회원 2004 회원 0'], '잘못 눌렀으면 도로 뺀다. 그 뒤로는 따로 들어간다'); await t.go('#/member/m_d'); ok(!/따로 있습니다/.test(await card()), '아니라고 한 사람을 다시 묻지 않는다', await card());
  const tel = async (x) => { await t.act('memberForm').click(); await page.fill('#mf-phone', P(x)); await t.sleep(460); await inSheet('memberSave').click(); };
  await tel('1004'); await toast(/저장했습니다\. 인바디 3건을 이 회원에게 넣었습니다/); eq([await who('최회원'), /번호/.test(await card())], [['최회원 1004 회원 3'], false], '연락처에 그 번호를 적으면 그것을 따른다');
  await quiet(); await tel('2004'); await toast(/저장했습니다\./); eq(await who('최회원'), ['최회원 2004 회원 3'], '연락처를 바꾸어도 측정은 남는다'); ok(/^지금 연락처에 없는 번호로 잰 인바디입니다\. 인바디에 넣은 번호는 끝자리가 1004입니다\. 다른 사람 것이면 옮기기/.test(await card()), '바꾸기 전 번호로 잰 것이라고 보인다', await card());
  await tap('ibNo'); await inSheet('ibNoNew').click(); await toast(/따로 두었습니다/); await saved(); await t.reload(); eq([await who('최회원'), /따로 있습니다/.test(await card()), await folder()], [['최회원 1004 등록 3', '최회원 2004 회원 0'], false, ['강회원', '최회원']], '앱을 다시 열어도 묻지 않는다');

  step('이름이 같아 들어왔지만 다른 사람의 것일 때: 다른 회원에게 옮기거나 새 사람으로 둔다. 다시 받아도 섞이지 않는다');
  await t.go('#/member/m_b'); await tap('ibNo'); await t.sheet(/누구의 인바디입니까.*이회원\(번호 끝자리 1002\) 이름으로 잰 인바디 2건을 옮깁니다\. 앞으로 같은 번호로 재는 인바디도 그쪽에 들어갑니다/); await t.shot('6-whose'); await page.fill('#pq', '이회원'); eq(await page.locator('#plist .row').count(), 0, '빼려는 회원은 고를 목록에 없다'); await inSheet('sheetClose').last().click();
  await quiet(); await tap('ibNo'); await pick('정회원'); await t.sheet(/이름이 다릅니다.*인바디에 적힌 이름은 이회원입니다\. 정회원 회원에게 넣으면 앞으로 같은 번호로 재는 인바디도 이 회원에게 들어갑니다/); await inSheet('sheetClose').last().click(); eq([await n('m_b'), await n('m_e')], [2, 0], '취소하면 그대로다');
  const toE = async () => { await tap('ibNo'); await pick('정회원'); await t.sheet(/이름이 다릅니다/); await inSheet('confirmOk').click(); await toast(/정회원 회원에게 옮겼습니다/); }; await toE(); eq([await n('m_b'), await n('m_e'), await card()], [0, 2, '인바디 기록이 없습니다.']);
  await t.go('#/member/m_e'); ok(/^골라서 넣은 인바디입니다\. 인바디에 적힌 이름은 이회원, 번호는 끝자리가 1002입니다\. 다른 사람 것이면 옮기기/.test(await card()), '옮긴 곳에도 보인다', await card()); await t.sleep(460); await page.locator('[data-act="inbodyForm"][data-rid]').first().click(); await t.sheet(/^인바디 수정.*골라서 넣은 인바디입니다\. 인바디에 적힌 이름은 이회원/); await t.shot('5-edit'); await t.sleep(460); await inSheet('ibNo').click(); await t.sheet(/누구의 인바디입니까/); eq(await page.inputValue('#pq'), '이회원', '그 이름의 회원을 먼저 찾아 둔다');
  await page.locator('#plist .row').first().click(); await toast(/이회원 회원에게 옮겼습니다/); eq([await n('m_b'), await n('m_e')], [2, 0], '잘못 옮겼으면 되돌린다'); await quiet(); await t.go('#/member/m_b'); await toE(); eq([await n('m_b'), await n('m_e')], [0, 2]);
  it('이회원', '1002', 0, 70.5); it('이회원', '1012', 0, 58); await get(); eq([await n('m_b'), await n('m_e'), await who('이회원')], [1, 3, ['이회원 - 회원 1']], '옮긴 번호는 정회원에게, 새 번호는 이회원에게 들어간다');
  await t.go('#/member/m_b'); await tap('ibNo'); await inSheet('ibNoNew').click(); await toast(/인바디 등록 폴더에 따로 두었습니다/); it('이회원', '1012', 0, 58.2); await get(); eq(await who('이회원'), ['이회원 - 회원 0', '이회원 1012 등록 2'], '따로 두면 그 번호는 새 사람에게 들어간다');
  await saved(); await t.reload(); await get(); eq([await who('이회원'), await folder()], [['이회원 - 회원 0', '이회원 1012 등록 2'], ['강회원', '이회원', '최회원']], '앱을 다시 열어도 합쳐지지 않는다');

  step('회원을 새로 적거나 이름을 고치면 따로 등록돼 있던 인바디가 온다');
  await t.go('#/members'); await page.locator('header [data-act="memberForm"]').click(); await page.fill('#mf-name', '강회원'); await page.fill('#mf-pack', '20'); await inSheet('memberSave').click(); await toast(/강회원 회원을 추가했습니다\. 인바디 1건을 이 회원에게 넣었습니다/); eq(await who('강회원'), ['강회원 - 회원 1']);
  it('윤 회언', '1006', 0, 62); it('한회원', '1007', 0, 63); await get(); await t.go('#/members'); await page.locator('.fd', { hasText: '인바디 등록' }).click(); await t.wait(() => /이미 있는 회원이면 열어서 옮기세요/.test(document.querySelector('#app').textContent), null, 5000, '폴더의 안내');
  await page.locator('#mlist .row', { hasText: '윤 회언' }).click(); const u = await page.evaluate(() => location.hash); await tap('ibJoin'); await t.sheet(/윤 회언 인바디를 넣을 회원/); await t.shot('7-join'); await pick('강회원'); await t.sheet(/인바디에 적힌 이름은 윤 회언입니다\. 강회원 회원에게/); await inSheet('sheetClose').last().click();
  await page.evaluate(() => { window.NG.M.addMember({ name: '윤회원', phone: '', goal: '', caution: '', memo: '' }, 10, 0); }); await t.sleep(500);
  await t.act('memberForm').click(); await page.fill('#mf-name', '윤회원'); await inSheet('memberSave').click(); await toast(/저장했습니다\. 윤회원 회원이 이미 있어 하나로 합쳤습니다/); eq([await who('윤회원'), await t.text('.tt-main'), await n(await page.evaluate(() => decodeURIComponent(location.hash.split('/')[2])))], [['윤회원 - 회원 1'], '윤회원', 1], '보고 있던 사람이 합쳐지면 그 회원 화면으로 간다'); await t.go('#/home'); await page.evaluate((x) => { location.hash = x; }, u); await t.wait((x) => location.hash !== x && /윤회원/.test((document.querySelector('.tt-main') || {}).textContent || ''), u, 5000, '합쳐져 없어진 사람의 주소로 들어와도 그 회원이 열린다');

  step('창이 열려 있는 동안에는 합치지 않는다. 닫으면 합치고 알린다');
  const h = await page.evaluate(() => window.NG.S.members.filter((m) => m.name === '한회원' && m.src === 'inbody')[0].id); await t.go('#/member/' + h); await quiet(); await t.act('memberForm').click(); await page.fill('#mf-goal', '쓰던 글');
  await page.evaluate(() => { window.NG.M.addMember({ name: '한회원', phone: '', goal: '', caution: '', memo: '' }, 10, 0); return window.NG.IB.fetch(true); }); eq([await who('한회원'), await page.inputValue('#mf-goal')], [['한회원 - 회원 0', '한회원 1007 등록 1'], '쓰던 글']); await inSheet('sheetClose').last().click();
  await toast(/이름으로 찾아 넣은 회원: 한회원\./); await t.wait((x) => location.hash !== '#/member/' + x && !!document.querySelector('[data-act="ibNo"]'), h, 5000, '합쳐진 회원 화면'); eq(await who('한회원'), ['한회원 - 회원 1']);
  await t.go('#/member/m_a'); await page.evaluate((d) => { const N = window.NG, r = { id: 'ihand1', memberId: 'm_a', date: d, weight: 60.4, smm: null, memo: '결과지' }; N.S.inbody.push(r); N.DB.put('inbody', r); N.App && N.App.render && N.App.render(true); }, day(0)); await saved(); await t.reload(); await t.sleep(460); await page.locator('[data-act="inbodyForm"][data-rid="ihand1"]').click(); await page.fill('#ib-memo', '고친 메모');
  it('김회원', '1001', 0, 60.4); box(); await page.evaluate(() => window.NG.IB.fetch(true)); await inSheet('inbodySave').click(); await toast(/인바디를 저장했습니다/); eq(await page.evaluate(() => { const r = window.NG.S.inbody.find((x) => x.id === 'ihand1'); return [r.memo, r.smm, r.weight, window.NG.M.inbodyOf('m_a').length]; }), ['고친 메모', 25.5, 60.4, 2], '창을 열어 둔 사이에 받은 값을 저장이 지우지 않는다');

  await quiet(); await t.sleep(460); await page.locator('[data-act="inbodyForm"][data-rid="ihand1"]').click(); await page.fill('#ib-smm', '26.1'); await inSheet('inbodySave').click(); await toast(/인바디를 저장했습니다/); eq(await page.evaluate(() => { const r = window.NG.S.inbody.find((x) => x.id === 'ihand1'); return [r.smm, r.fill.includes('smm'), r.fill.includes('fatPct')]; }), [26.1, false, true], '손으로 고친 칸은 받은 값이 아니다');

  step('둘 다 수업하는 같은 이름의 회원이면 따로 저장해 두고 대기함에서 묻는다. 한 번 고르면 다음부터 묻지 않는다');
  await page.evaluate(() => { const M = window.NG.M; ['1', '2'].forEach((x) => ['윤이회원', '윤삼회원'].forEach((y) => M.addMember({ name: y, phone: '', goal: '목표 ' + x, caution: '', memo: '' }, 10, 0))); }); t.secrets.names.push('윤이회원', '윤삼회원'); it('윤이회원', '1008', 0, 64); it('윤삼회원', '1009', 0, 65); it('', '', 0, 77); eq(await get(), '인바디 2건을 받았습니다. 오늘 화면의 인바디 대기함에 3건이 있습니다.');
  const md = await page.evaluate((x) => window.NG.U.mdw(Date.parse(x + 'T12:00:00')), day(0)), row = (a, i, w) => a + md + ' 10:' + String(seq - i).padStart(2, '0') + ' · 테스트점' + w; await t.go('#/'); eq(await rows('.ib-row .row-main'), [row('윤삼회원 · 1009', 1, '이름이나 번호가 같은 회원이 있음'), row('윤이회원 · 1008', 2, '이름이나 번호가 같은 회원이 있음'), row('이름 없음', 0, '이름·번호 없음')]); await t.shot('8-inbox');
  await t.sleep(460); await page.locator('.ib-row', { hasText: '윤이회원' }).locator('[data-act="ibJoin"]').click(); await t.sheet(/윤이회원 인바디를 넣을 회원/); eq(await page.inputValue('#pq'), '윤이', '그 이름의 회원을 먼저 찾아 둔다(끝의 “회원”은 빼고 찾는다)'); await t.shot('9-pick'); await page.locator('#plist .row', { hasText: '목표 2' }).click(); await toast(/윤이회원 회원에게 인바디 1건을 넣었습니다/); await quiet();
  await t.sleep(460); await page.locator('.ib-row', { hasText: '윤삼회원' }).locator('[data-act="ibApart"]').click(); await toast(/다른 사람으로 두었습니다\. 인바디 등록 폴더에 그대로 있습니다/); await quiet(); await tap('ibPick'); await pick('김회원'); await toast(/김회원 회원에게 넣었습니다/); ok(!/인바디 대기함/.test(await t.text('#app')), '대기함이 비었다');
  await t.go('#/member/m_a'); ok(/^골라서 넣은 인바디입니다\. 인바디에 이름과 번호가 없습니다\. 다른 사람 것이면 옮기기/.test(await card()), '이름도 번호도 없이 잰 것도 옮길 수 있다', await card());
  it('윤이회원', '1008', 0, 64.2); it('윤삼회원', '1009', 0, 65.2); eq(await get(), '인바디 2건을 받았습니다.'); eq([await who('윤이회원'), await who('윤삼회원')], [['윤이회원 - 회원 0', '윤이회원 - 회원 2'], ['윤삼회원 - 회원 0', '윤삼회원 - 회원 0', '윤삼회원 1009 등록 2']], '다음부터는 묻지 않는다');

  step('창을 열어 둔 사이에 들어온 것은 창을 닫으면 화면에 보인다. 같은 이름으로 다시 등록해 수업하면 그쪽으로, 다른 회원에게 그 번호를 적으면 그 회원에게 간다');
  t.secrets.names.push('오회원', '조회원', '표회원', '문회원'); await page.evaluate(() => { const m = (name) => ({ name, phone: '', goal: '', caution: '', memo: '' }); window.NG.M.addMember(m('오회원'), 10, 0); window.NG.M.addMember(m('조회원'), 10, 10); });
  const o = await page.evaluate(() => window.NG.S.members.filter((m) => m.name === '오회원')[0].id); await t.go('#/member/' + o); await quiet(); await t.sleep(460); await page.locator('[data-act="inbodyForm"]:not([data-rid])').first().click(); await t.sheet(/인바디 입력/);
  it('오회원', '1010', 0, 67); it('조회원', '1011', 0, 68); it('표회원', '1002', 0, 69); box(); await page.evaluate(() => window.NG.IB.fetch(true)); eq([await n(o), await said(), await card()], [1, '', '인바디 기록이 없습니다.'], '창이 열려 있는 동안에는 뒤의 화면을 바꾸지 않는다'); await inSheet('sheetClose').last().click();
  await toast(/이름으로 찾아 넣은 회원: 오회원, 조회원\./); ok(/^이름이 같아 넣은 인바디입니다\. 인바디에 넣은 번호는 끝자리가 1010입니다/.test(await card()), '닫으면 새로 그린다', await card()); await quiet();
  await page.evaluate(() => { const I = window.NG.IB; I.was = I.late; I.late = () => false; });   // 인바디로 등록만 된 사람이 없는 폰: 창 때문에 미룬 합치기도 없다
  await t.sleep(460); await page.locator('[data-act="inbodyForm"]:not([data-rid])').first().click(); it('오회원', '1010', 0, 67.2); box(); await page.evaluate(() => window.NG.IB.fetch(true)); await t.sleep(460); await inSheet('sheetClose').last().click(); await t.wait(() => /67\.2/.test([...document.querySelectorAll('.card')].filter((c) => (c.querySelector('h2') || {}).textContent === '인바디')[0].textContent), null, 5000, '알릴 말이 없어도 닫으면 새로 그린다'); eq(await said(), ''); await page.evaluate(() => { const I = window.NG.IB; I.late = I.was; delete I.was; });
  await t.go('#/member/m_e'); ok(/골라서 넣은 인바디입니다\. 인바디에 적힌 이름은 이회원, 표회원, 번호는 끝자리가 1002입니다/.test(await card()), '고른 번호로 다른 이름이 또 재었으면 그 이름도 보인다', await card()); await tap('ibNo'); await t.sheet(/누구의 인바디입니까.*이회원, 표회원\(번호 끝자리 1002\) 이름으로 잰 인바디 4건을 옮깁니다/); await t.sleep(460); await inSheet('sheetClose').last().click();
  const join = async (name, tel, pack) => { await t.go('#/members'); await quiet(); await page.locator('header [data-act="memberForm"]').click(); await page.fill('#mf-name', name); if (tel) await page.fill('#mf-phone', P(tel)); if (pack) await page.fill('#mf-pack', pack); await t.sleep(460); await inSheet('memberSave').click(); await t.wait(() => /추가했습니다/.test((document.querySelector('#toast-root') || {}).textContent), null, 8000, '추가한 뒤의 알림'); return said(); };
  eq([await join('조회원', '', '20'), await who('조회원')], ['조회원 회원을 추가했습니다. 인바디 1건을 이 회원에게 넣었습니다.', ['조회원 - 회원 0', '조회원 - 회원 1']], '만료회원에게 이름으로 넣어 두었던 것은 다시 등록한 쪽으로 간다');
  eq([await join('오회원 저녁', '1010', '10'), await n(o), await who('오회원 저녁')], ['오회원 저녁 회원을 추가했습니다. 인바디 2건을 이 회원에게 넣었습니다.', 0, ['오회원 저녁 1010 회원 2']], '합친 사람이 없으면 합쳤다고 하지 않는다');

  step('백업 파일을 합쳐도 측정이 두 번 들어가지 않고, 두 폰에 저마다 등록돼 있던 같은 사람은 하나가 된다');
  it('문회원', '1013', 0, 61); await get(); eq(await who('문회원'), ['문회원 1013 등록 1']);
  const dump = await page.evaluate((d) => { const S = window.NG.S, x = S.members.filter((m) => m.name === '문회원')[0], c = (o, w) => Object.assign(JSON.parse(JSON.stringify(o)), w), r = S.inbody.filter((y) => y.memberId === x.id)[0]; return { app: 'ngpt', at: d, data: { members: [c(x, { id: 'm_far' }), c(window.NG.M.member('m_a'))], sessions: [], ledger: [], inbody: [c(r, { memberId: 'm_far' }), { id: 'i_far', memberId: 'm_far', date: '2026-01-05', weight: 62 }] } }; }, new Date(now).toISOString());
  await t.go('#/settings'); await quiet(); await page.setInputFiles('#mrg-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dump)) }); await t.sheet(/백업 파일 합치기/); await t.sleep(460); await inSheet('mergeGo').click(); await toast(/^합쳤습니다\.$/); eq(await who('문회원'), ['문회원 1013 등록 2'], '측정은 하나, 저 폰에서 손으로 적은 것은 더한다'); await quiet(); await t.sleep(1500); eq(await said(), '', '기존 회원과 합친 것이 아니므로 그렇게 말하지 않는다');
  // 창이 열려 있어 미룬 합치기가, 느린 폰이 파일을 적는 동안 끼어들지 않는다: 파일에서 온 측정의 임자가 이미 없어진 사람이 된다
  it('양회원', '1014', 0, 62.5); await get(); const slow = await page.evaluate((o) => { const N = window.NG, was = N.DB.merge, x = N.S.members.filter((m) => m.name === '양회원')[0], r = N.S.inbody.filter((y) => y.memberId === x.id)[0]; N.DB.merge = async function () { N.DB.merge = was; await new Promise((y) => setTimeout(y, 400)); return was.apply(this, arguments); };
    return JSON.stringify({ app: 'ngpt', at: o[0], data: { members: [x], sessions: [], ledger: [], inbody: [Object.assign({}, r, { id: 'ibfa50000001', k: 'fa50000001', date: o[1], weight: 62.9 })] } }); }, [new Date(now).toISOString(), day(9)]);
  await quiet(); await page.setInputFiles('#mrg-file', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(slow) }); await t.sheet(/백업 파일 합치기/); await page.evaluate(() => { window.NG.M.addMember({ name: '양회원', phone: '', goal: '', caution: '', memo: '' }, 10, 0); window.NG.IB.apply(); }); eq(await who('양회원'), ['양회원 - 회원 0', '양회원 1014 등록 1']);
  await t.sleep(460); await inSheet('mergeGo').click(); await toast(/^합쳤습니다\.$/); eq([await who('양회원'), await page.evaluate(() => window.NG.S.inbody.every((r) => !!window.NG.M.member(r.memberId)))], [['양회원 - 회원 2'], true], '다 적은 뒤에 합친다'); await toast(/이름으로 찾아 넣은 회원: 양회원\./);

  step('연락처를 다른 번호로 고치면 전의 번호로 잰 인바디를 따로 두고, 어디에서 도로 넣는지 알린다');
  await join('남회원', '1015', '10'); await join('방회원', '', '10'); await join('방회원', ''); it('하회원', '1015', 0, 82); it('방회원', '1016', 0, 83); box();
  await t.go('#/settings'); await page.evaluate(() => { document.querySelector('#toast-root').textContent = '앞의 알림'; }); await t.act('ibFetch').click(); await toast(/인바디 2건을 받았습니다\. 이름으로 찾아 넣은 회원: 방회원\./); await quiet(); await t.sleep(900); eq(await said(), '', '앞의 알림이 떠 있는 사이에 눌러 받아도 한 번만 알린다'); eq([await who('남회원'), await who('하회원'), await who('방회원')], [['남회원 1015 회원 1'], [], ['방회원 - 회원 0', '방회원 - 회원 1']]);
  const retel = async (name, x) => { await t.go('#/member/' + await page.evaluate((v) => window.NG.S.members.filter((m) => m.name === v && m.src !== 'inbody').sort((a, b) => window.NG.M.inbodyOf(b.id).length - window.NG.M.inbodyOf(a.id).length)[0].id, name)); await quiet(); await t.sleep(460); await tel(x); await toast(/저장했습니다/); return said(); };
  eq([await retel('남회원', '3015'), await who('하회원'), /따로 있습니다/.test(await card())], ['저장했습니다. 이 연락처와 다른 번호(끝자리 1015)로 잰 인바디는 따로 두었습니다. 이 회원의 것이면 인바디 등록 폴더의 하회원 화면에서 “기존 회원에게 옮기기”를 누르세요.', ['하회원 1015 등록 1'], false], '이름이 달라 이 회원 화면에는 보이지 않는다');
  eq([await retel('강회원', '3005'), /같은 이름의 인바디가 따로 있습니다번호 끝자리 1005/.test(await card())], ['저장했습니다. 이 연락처와 다른 번호(끝자리 1005)로 잰 인바디는 따로 두었습니다. 이 회원의 것이면 “이 회원에게 넣기”를 누르세요.', true]);
  eq([await retel('방회원', '3016'), await who('방회원')], ['저장했습니다. 이 연락처와 다른 번호(끝자리 1016)로 잰 인바디는 이름이 같은 다른 회원에게 넣었습니다.', ['방회원 - 회원 1', '방회원 3016 회원 0']]);

  step('저장소에도 그대로 적혀 있고, 연결 코드는 저장 서버에 나눠 줄 때만 나간다'); await saved();
  const same = await page.evaluate(async () => { const D = window.NG.DB, S = window.NG.S, k = (l) => JSON.stringify(l.map((x) => JSON.stringify(x, Object.keys(x).sort())).sort()); return [k(await D.all('members')) === k(S.members), k(await D.all('inbody')) === k(S.inbody), S.inbody.every((r) => !!window.NG.M.member(r.memberId)), S.inbody.length]; }); eq(same, [true, true, true, seq + 3], '측정이 하나도 없어지지 않았다');
  const sec = b64u(key); eq([...new Set(t.requests().filter((r) => JSON.stringify([r.path, r.search, r.headers, r.text || '']).includes(sec)).map((r) => r.method + ' ' + r.path))], ['PUT /pt-ib']); ok(!t.consoleAll.some((c) => c.text.includes(sec)));
});
