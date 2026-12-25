#!/usr/bin/env node
/* ZM) 회원에게 한 약속: 동의서에 업체 이름이 바로 보인다 · 동의 전이거나 원하지 않는 회원은 카메라가 열리지 않는다 · 말로 정리한 것도 서명한 판의 업체로만 간다 ·
       철회할 때 사진·영상까지 지운다 · 회원 삭제 안내 · 오래된 백업을 가져와도 철회한 동의와 끈 주소가 되살아나지 않는다 · 앱이 모르는 주소도 받은 글로 끈다 */
'use strict';
const D = require('./data');
require('./lib').flow('zm-promise', '동의서에 적은 약속과 실제 동작', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, day = D.DAY, now = Date.now(), at = now - 20 * day;
  const RID = 'e2eTestRid0123456789abcdef', LOST = 'e2eLostRid0123456789abcdef', PH = (s, n) => 'ptm/e2eMediaTok00001/' + s + '/' + n + '.jpg';
  const PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64'), dels = [];
  await t.ctx.route('**/ptm/**', (r) => { if (r.request().method() === 'DELETE') { dels.push(new URL(r.request().url()).pathname.replace(/^.*\/ptm\//, 'ptm/')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); } return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  const les = (id, mid, pics, o) => D.session17(id, mid, now - 3 * day, Object.assign({ entries: [Object.assign(D.entry17('스쿼트', '하체', [[20, 10]]), { media: pics.map((n) => ({ k: PH(id, n), t: 'p', at, up: 1 })) })] }, o));
  await t.seed({
    settings: D.SETTINGS17,
    members: [D.member17('m_no', '김회원'), D.member17('m_ok', '이회원', { consent: D.consent(5, at) }), D.member17('m_3', '김회원', { consent: D.consent(3, at) }), D.member17('m_w', '이회원', { consent: D.consent(5, at) }), D.member17('m_k', '김회원', { consent: D.consent(5, at) }),
      D.member17('m_r', '이회원', { consent: D.consent(5, at), rid: RID, ridSharedAt: at, ridUp: at }), D.member17('m_new', '김회원', { consent: D.consent(5, at) })],
    sessions: [les('s_no', 'm_no', [], { status: 'draft' }), les('s_ok', 'm_ok', [], { status: 'draft' }), les('s_3', 'm_3', [], { status: 'draft' }), les('s_3d', 'm_3', []), les('s_w', 'm_w', ['a', 'b']), les('s_k', 'm_k', ['a']), les('s_r', 'm_r', [])],
    ledger: ['m_no', 'm_ok', 'm_3', 'm_w', 'm_k', 'm_r'].map((m) => D.added(m, 20, at))
  });
  const inSheet = (a, x) => page.locator('#sheet-root [data-act="' + a + '"]' + (x || '')), sheetText = async () => (await page.textContent('#sheet-root')).replace(/\s+/g, ' ');
  const toast = (re) => t.wait((s) => new RegExp(s).test(document.querySelector('#toast-root').textContent), re.source, 6000, '알림 ' + re.source);
  const cam = async (sid) => { await t.go('#/review/' + sid); await t.act('camOpen', '[data-kind="p"]').click(); };
  const val = (f, a) => page.evaluate(new Function('a', 'return (' + f + ')(window.NG, a);'), a);

  step('동의서: 누르지 않아도 소리와 글을 받는 회사가 보인다');
  await t.go('#/consent/m_no'); await page.waitForSelector('#sign');
  const seen = await page.evaluate(() => { const c = document.querySelector('.consent').cloneNode(true); c.querySelectorAll('details').forEach((d) => { if (!d.open) d.querySelectorAll(':scope > :not(summary)').forEach((x) => x.remove()); }); return c.textContent.replace(/\s+/g, ' '); });
  eq(['Microsoft', 'OpenRouter', 'ElevenLabs', 'Groq', 'Anthropic', 'Cloudflare', '미국'].filter((x) => seen.indexOf(x) < 0), [], '펼치지 않은 화면에 회사 이름과 나라가 있다');
  ok(/3일이 지나면 보내지 않고, 앱을 여는 때에 파기합니다/.test(seen) && /찍지 않기를 원하시면 찍지 않고/.test(seen) && /수업 하나짜리 링크는 내용이 링크 안에 들어 있어, 보낸 뒤에는 지울 수 없습니다/.test(seen), '녹음 3일 · 촬영 거부 · 리포트 링크', seen);

  step('사진·영상: 동의 전이면 카메라가 열리지 않는다');
  await cam('s_no'); await t.sheet(/동의 전이라 사진·영상을 찍지 않습니다/); eq(await page.locator('#sheet-root a[href="#/consent/m_no"]').count(), 1, '동의 받기 단추'); await t.shot('1-cam'); await t.closeSheet();
  await cam('s_ok'); await page.waitForSelector('#cam-v'); await t.act('camClose').click();
  await t.go('#/member/m_ok'); await t.act('noMedia').click(); ok(await val((N) => !!N.M.member('m_ok').noMedia), '“사진·영상 찍지 않음”을 켬');
  await cam('s_ok'); await toast(/사진·영상을 찍지 않기로 했습니다/); eq(await page.locator('#cam-v').count(), 0, '원하지 않는 회원도 열리지 않는다');
  await t.go('#/member/m_ok'); await t.act('noMedia').click(); await cam('s_ok'); await page.waitForSelector('#cam-v'); await t.act('camClose').click(); ok(true, '끄면 다시 열린다');
  await page.evaluate(() => { const m = window.NG.M.member('m_no'); m.mediaOk = Date.now(); window.NG.M.putMember(m); }); await cam('s_no'); await page.waitForSelector('#cam-v'); await t.act('camClose').click(); ok(true, '종이로 서명하고 말로 촬영에 동의해 둔 회원은 예전처럼 찍을 수 있다');

  step('말로 정리하기: 그 회원이 서명한 동의서에 적힌 업체로만');
  const say = async (sid) => {
    t.script.stt = [{ dur: 3, turns: [{ sp: 0, t: '스쿼트 자세가 좋았습니다' }] }]; const n = t.requests('stt').filter((r) => r.size).length;
    await t.go('#/review/' + sid); await page.evaluate(() => window.NG.A.recap()); await page.waitForSelector('#recap-t'); await t.act('recapMic').click(); await t.wait(() => /다 말했으면/.test(document.querySelector('#recap-ctl').textContent), null, 8000, '녹음'); await t.sleep(1500); await t.act('recapMic').click();
    await t.wait(() => /자세가 좋았습니다/.test(document.querySelector('#recap-t').value), null, 12000, '받아쓰기'); await t.closeSheet();
    return t.requests('stt').filter((r) => r.size).slice(n).map((r) => r.eng);
  };
  eq([await say('s_3'), await say('s_ok')], [['groq'], ['v5']], '3판 회원은 Groq 만, 5판 회원은 새 차례로');

  step('철회: 주소가 없어도 올려 둔 사진·영상을 함께 지울 수 있다');
  await t.go('#/member/m_w'); await t.act('csOff').click(); await t.sheet(/저장 서버에 올린 이 회원의 사진·영상 2개/); ok(/따로 보낸 리포트 링크/.test(await sheetText()), '리포트 링크는 지울 수 없다고 알린다'); await t.shot('2-off');
  await inSheet('csOffGo', '[data-v="shots"]').click(); await toast(/철회하고 사진·영상을 지웠습니다/); await t.until(() => dels.length === 2, 8000, '지우기 요청');
  eq([dels.slice().sort(), await val((N) => [!!N.M.member('m_w').consent, N.Live.shots('m_w')])], [[PH('s_w', 'a'), PH('s_w', 'b')], [false, 0]], '서버와 앱에서 지워졌다');
  dels.length = 0; await t.go('#/member/m_k'); await t.act('csOff').click(); await t.sheet(/사진·영상 1개/); await inSheet('csOffGo', ':not([data-v])').click(); await toast(/동의를 철회했습니다/);
  await t.wait(() => /사진·영상 1개가 저장 서버에 남아 있습니다/.test(document.querySelector('#app').textContent), null, 5000, '남은 사진 안내'); eq(dels, [], '동의만 철회하면 지우지 않는다');
  await t.act('shotsDel').click(); await t.sheet(/1개를 저장 서버와 이 앱에서 지웁니다/); await inSheet('confirmOk').click(); await t.until(() => dels.length === 1, 8000, '나중에 지우기');
  await t.wait(() => !/저장 서버에 남아 있습니다/.test(document.querySelector('#app').textContent), null, 5000, '안내가 사라짐');

  step('오래된 백업: 철회한 동의와 끈 주소는 되살아나지 않는다');
  const dump = await page.evaluate(async () => JSON.parse(JSON.stringify(await window.NG.DB.exportAll())));
  await t.go('#/member/m_ok'); await t.act('csOff').click(); await t.sheet(/동의/); await inSheet('csOffGo').last().click(); await toast(/동의를 철회했습니다/);
  await t.go('#/member/m_r'); await t.act('liveOff').click(); await t.sheet(/주소/); await inSheet('confirmOk').click(); await toast(/주소를 껐습니다/);
  await t.go('#/member/m_3'); await t.act('delMember').click(); await t.sheet(/회원 삭제/); ok(/리포트 링크/.test(await sheetText()), '회원 삭제 창에도 리포트 링크 이야기가 있다'); await inSheet('confirmOk').click(); await t.wait(() => !window.NG.M.member('m_3'), null, 5000, '삭제');
  await val((N) => { N.S.members.push({ id: 'm_late', name: '이회원', createdAt: Date.now() }); return N.M.putMember(N.S.members[N.S.members.length - 1]); });
  await t.go('#/settings'); await page.setInputFiles('#imp-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dump)) });
  await t.sheet(/백업 가져오기/); const w = await sheetText(); ok(/이 기기에만 있는 회원 1명은 사라집니다/.test(w) && /이 기기에 없는 회원 1명이 들어옵니다\. 파일을 만든 뒤에 지운 회원이면 다시 지워 주세요/.test(w), '무엇이 사라지고 돌아오는지 알린다', w); await t.shot('3-import');
  await inSheet('confirmOk').click(); await toast(/백업을 가져왔습니다/);
  eq(await val((N) => ['m_ok', 'm_r', 'm_new', 'm_3'].map((i) => { const m = N.M.member(i); return [!!m.consent, m.rid || '', !!(m.consentWas && m.consentWas.offAt)]; })), [[false, '', true], [true, '', false], [true, '', false], [true, '', false]], '철회·주소는 그대로, 나머지는 파일대로');
  await t.reload(); eq(await val((N) => [!!N.M.member('m_ok').consent, N.M.member('m_r').rid || '']), [false, ''], '저장되어 있다');

  step('앱이 모르는 주소를 받은 글로 끈다');
  t.server.state.objects.set('ptr/' + LOST + '.json', { body: Buffer.from(JSON.stringify({ t: 'm', v: 1, n: '김회원', br: '', tr: '', up: at, ss: [{ e: [['스쿼트', '하체', '', 0, 0, 0, 0, [[PH('old', 'x'), 'p']]]] }] })), ct: 'application/json' });
  dels.length = 0; await t.go('#/settings'); await t.act('oldAddr').click(); const find = async (s) => { await page.fill('#oa-url', s); await t.sleep(500); await inSheet('oldAddrFind').click(); await t.wait(() => { const x = document.querySelector('#oa-msg'); return !x || (x.textContent && !/찾는 중/.test(x.textContent)); }, null, 20000, '답'); return page.evaluate(() => (document.querySelector('#oa-msg') || {}).textContent || ''); };
  ok(/운동일지 주소가 아닙니다/.test(await find('안녕하세요')), '주소가 아닌 글'); ok(/내용이 링크 안에 들어 있는 리포트입니다/.test(await find(t.app + 'report.html#abc')), '리포트 링크'); t.okNet.push(['/ptr/' + LOST + 'x.json', 404]);
  ok(/이미 꺼져 있습니다/.test(await find(t.base + '/l/?' + LOST + 'x')), '이미 지운 주소');
  await find('[내셔널짐] 운동일지 주소입니다.\n' + t.base + '/l/?' + LOST); await t.sheet(/김회원 회원의 운동일지\(수업 1건, 사진·영상 1개\)를 저장 서버에서 지우고/); await t.shot('4-old'); await inSheet('confirmOk').click(); await toast(/운동일지 주소를 껐습니다/);
  ok(!t.server.state.objects.has('ptr/' + LOST + '.json'), '서버에서 지워졌다'); await t.until(() => dels.indexOf(PH('old', 'x')) >= 0, 8000, '거기 실린 사진도');
});
