#!/usr/bin/env node
/* ZS) 이 폰에서 녹음한 수업이 파일로 돌아올 때(제 백업을 되돌리거나, 다른 폰에서 고친 것을 합친다). 파일이 더 옛것이거나 덜 아는 것이라도 이 폰이 아는 것을 잃지 않는다:
 *     이미 올린 사진이 회원의 운동일지에서 빠지지 않는다 · 받아쓰기를 기다리던 수업의 AI 정리와 자동 확인이 그대로 이어진다 ·
 *     그 사이에 다른 폰이 사본을 고쳐 돌려보내도 이어진다 · 가져오기 창은 되돌리면 사라지는 수업이 몇 건인지 말한다 ·
 *     덜 받아쓴 사본을 다른 폰에서 나중에 고쳤으면, 고친 내용을 따르되 받아쓴 글과 수업 확인과 차감은 남는다 */
'use strict';
const fs = require('fs'), path = require('path'), D = require('./data');
require('./lib').flow('zs-own-file', '파일로 돌아온 이 폰의 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, RID = 'e2eRidAbCdEfGhIjKlMnOpQr', PH = 'ptm/e2eMediaTok00003/s_x/one.jpg', T1 = now - 3600000, T2 = now - 3000000, T3 = now - 60000;
  let there = false, stop = false, asked = 0; const png = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64');
  await t.ctx.route('**/ptm/**', (r) => { const w = r.request().method(); if (stop) return r.fulfill({ status: 503, body: '' }); if (w === 'HEAD' || w === 'GET') { asked++; return r.fulfill(there ? { status: 200, contentType: 'image/png', body: png } : { status: 404, body: '' }); } if (w === 'PUT') there = true; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  const mem = [D.member17('m_a', '김회원', { consent: D.consent(4, at), rid: RID, ridUp: now - 3 * D.DAY, ridSharedAt: now - 3 * D.DAY })], led = [D.added('m_a', 20, at)], used = { id: 'use_s_x', memberId: 'm_a', type: 'use', qty: -1, note: '', at: T2, sessionId: 's_x' }, cf = { m: 'auto', at: T2, by: '', cv: 4, led: 1 };
  const tx = (n) => Array.from({ length: n }, (_, i) => ({ q: i + 1, t: (i + 1) + '번째 구간의 온전한 글입니다. 무릎은 발끝 방향으로 두고 천천히 내려갑니다.', at: i * 60000 })); t.secrets.texts = ['구간의 온전한 글입니다'];
  const les = (status, n, up, coaching, upd, o) => { const e = D.entry17('스쿼트', '하체', [[20, 10]]); e.media = [{ k: PH, t: 'p', at: T1 - 60000, up }]; return D.session17('s_x', 'm_a', now - 7200000, Object.assign({ status, aiState: 'ok', entries: [e], trainer: '', endAt: now - 4200000, coaching, updatedAt: upd, seq: 4, sttOk: n, tx: tx(n), aiTx: n, rec: true }, o)); };
  const write = (dump) => { const f = path.join(t.out, 'backup.json'); fs.writeFileSync(f, typeof dump === 'string' ? dump : JSON.stringify(dump)); return f; };
  const wrap = (s, l) => ({ app: 'ngpt', ver: 1, at: new Date(T1).toISOString(), data: { members: mem, sessions: [s], inbody: [], ledger: l || led, kv: [{ key: 'settings', val: D.SETTINGS17 }] } });
  const exported = () => page.evaluate(async () => { window.NG.M.flush(); await new Promise((r) => setTimeout(r, 200)); return JSON.stringify(await window.NG.DB.exportAll()); });
  const bring = async (dump, look) => { await t.go('#/settings'); await page.setInputFiles('#imp-file', write(dump)); await t.sheet(/백업 가져오기/); const x = await t.text('#sheet-b'); if (look) await t.closeSheet(); else { await page.locator('#sheet-root [data-act="confirmOk"]').click(); await t.sleep(500); } return x; };
  const merge = async (dump) => { await t.go('#/settings'); await page.setInputFiles('#mrg-file', write(dump)); await t.sheet(/백업 파일 합치기/); const x = (await t.text('#sheet-b')).replace(/\s+/g, ' '), b = page.locator('#sheet-root [data-act="mergeGo"]'); if (await b.count()) { await b.click(); await t.sleep(500); } else await t.closeSheet(); return x; };
  const onPage = () => { const o = t.server.state.objects.get('ptr/' + RID + '.json'); return !!o && String(o.body).indexOf(PH) >= 0; };
  const fresh = async (rows) => { await page.evaluate(() => window.NG && window.NG.DB.wipe()); t.server.state.objects.clear(); await t.seed(Object.assign({ settings: D.SETTINGS17, members: mem, ledger: led, sessions: [] }, rows)); };
  const photo = async () => { const x = (await t.s('s_x')).entries[0].media[0]; return [x.up || 0, x.far || 0, x.bad || 0]; }, uses = async () => (await t.db('ledger')).filter((l) => l.type === 'use').length;
  const edit = async () => { await t.go('#/review/s_x'); await page.locator('[data-inp="sfield"][data-f="coaching"]').fill('한 글자 고친 코칭입니다.'); await t.sleep(4300); };

  step('사진이 올라가기를 기다릴 때 만든 백업을, 사진이 올라간 뒤에 되돌렸다'); await t.seed({ settings: D.SETTINGS17, members: [], ledger: [], sessions: [] }); const url = await page.evaluate((k) => window.NG.Media.url(k), PH); ['/' + PH, url].forEach((u) => t.okNet.push([u, 404], [u, 503], [u, 'net']));
  stop = true; await fresh({ sessions: [les('done', 4, 0, '코칭입니다.', T1)] });
  await page.evaluate((k) => window.NG.Media.enqueue(k, new Blob([new Uint8Array(900)], { type: 'image/jpeg' })), PH); await t.sleep(300); const own = await exported(); stop = false; await page.evaluate(() => window.NG.Media.flush()); await t.until(async () => onPage(), 9000, '사진이 올라가고 운동일지에 나옴');
  asked = 0; stop = true; eq(/바뀐 수업/.test(await bring(own)), false, '바뀐 것이 없으면 사라지는 수업을 말하지 않는다'); eq(await photo(), [1, 0, 0], '이 폰이 올린 것을 안다(서버에 묻지 못해도)'); stop = false; await edit(); eq(onPage(), true, '일지를 고쳐 다시 올려도 운동일지에 사진이 그대로 있다');

  step('다른 폰은 그 사진이 아직 올라가지 않은 줄로 안다: 그 폰에서 고친 것을 합쳐도 사진이 남는다'); const b = les('done', 4, 0, '다른 폰에서 고친 코칭입니다.', now + 600000, { far: 1 }); b.entries[0].media[0].far = 1; stop = true; await merge(wrap(b)); stop = false;
  eq([(await t.s('s_x')).coaching, await photo(), (await t.s('s_x')).far || 0], ['다른 폰에서 고친 코칭입니다.', [1, 0, 0], 0], '고친 코칭은 들어오고 사진은 올라간 그대로다');

  step('이 폰이 모르는 사진: 가져오자마자 서버에 있는지 물어 적는다'); there = true; await fresh({ sessions: [] }); asked = 0; await bring(wrap(les('done', 4, 0, '코칭입니다.', T1))); await t.until(async () => (await photo())[0] === 1, 4000, '올라간 것으로 적힘'); eq([asked, await photo()], [1, [1, 0, 0]], '한 번 물었다'); await edit(); eq(onPage(), true, '운동일지에 사진이 나온다');

  step('받아쓰기를 기다리는 수업이 있을 때 제 백업을 되돌렸다: AI 정리와 자동 확인이 이어진다');
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다. 허리는 곧게 펴고 호흡을 유지합니다.' }; t.secrets.texts.push(t.script.sttDefault.text); t.script.organize = Array.from({ length: 8 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 8 }, () => ({ json: D.PLAN }));
  const waiting = async () => {
    await fresh({ sessions: [D.session17('s_x', 'm_a', now - 3600000, { status: 'draft', entries: [], tx: [], aiState: '', summary: '', trainer: '', confirm: null, unAt: 0, seq: 0, sttOk: 0, rec: true })] });
    await page.evaluate(() => { const T = window.NG._t, s = window.NG.M.session('s_x'); T.Q.hold = Date.now() + 3600000; s.autoWait = true; s.aiState = 'wait'; for (let k = 1; k <= 2; k++) T.enqueue('s_x', new Blob([new Uint8Array(20000 + k)], { type: 'audio/mp4' }), { at: s.startAt + k * 60000, ms: 60000, act: 0.5, peak: 0.3, metered: 1 }); window.NG.M.putSession(s); });
    await t.until(async () => (await t.db('audio')).length === 2, 5000, '구간 둘이 저장됨');
  }, goOn = async () => { await page.evaluate(() => { const T = window.NG._t; T.Q.hold = 0; T.pump(); }); await t.until(async () => (await t.s('s_x')).aiState === 'ok' && !!(await t.s('s_x')).confirm, 25000, '정리와 자동 확인'); return t.s('s_x'); };
  await waiting(); await bring(await exported()); let s = await t.s('s_x'); eq([s.aiState === 'fail', !!s.autoWait, (await t.db('audio')).length, s.sttCut || 0, s.far || 0], [false, true, 2, 0, 0], '기다리던 그대로다');
  s = await goOn(); eq([s.tx.length, s.confirm.m, await uses()], [2, 'auto', 1], '글 둘, 자동 확인, 1회 차감');

  step('받아쓰기를 기다리는 사이에 다른 폰이 그 사본에 숙제를 적어 돌려보냈다: 숙제가 들어오고, 정리와 자동 확인은 이 폰에서 이어진다');
  const visit = (dump, o) => page.evaluate(([d, o]) => { d = JSON.parse(d); const x = window.NG.L.fromFile(d.data.sessions[0]); if (x.aiState !== 'fail' || x.autoWait) throw new Error('다른 폰이 멈추지 않음'); Object.assign(x, { homework: '다른 폰에서 적은 숙제입니다.', edited: { homework: true }, updatedAt: Date.now() + 60000 }, o); return JSON.stringify(d); }, [dump, o || {}]);
  await waiting(); await merge(await visit(await exported())); s = await t.s('s_x'); eq([s.homework, s.aiState === 'fail', s.aiErr || '', !!s.autoWait, s.far || 0, (await t.db('audio')).length], ['다른 폰에서 적은 숙제입니다.', false, '', true, 0, 2], '숙제만 들어오고 기다리던 그대로다');
  s = await goOn(); eq([s.tx.length, s.homework, s.confirm.m, await uses()], [2, '다른 폰에서 적은 숙제입니다.', 'auto', 1], '글 둘, 자동 확인, 1회 차감'); await t.go('#/review/s_x'); ok(!/녹음한 폰에서/.test(await t.text('#ai-card')), '녹음한 폰에서 하라고 하지 않는다', await t.text('#ai-card'));

  step('파일을 만든 뒤에 받아쓴 글과 수업 확인이 더해졌다: 되돌리면 사라진다고 먼저 말한다'); await waiting(); const was = await exported(); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await goOn(); const warn = await bring(was, true);
  ok(/파일을 만든 뒤에 바뀐 수업 1건은 받아쓴 글과 수업 확인까지 사라지고 되살릴 수 없습니다. 남기려면 취소하고 “백업 파일 합치기”를 누르세요/.test(warn), '몇 건인지와 다른 방법을 말한다', warn); await merge(was); s = await t.s('s_x'); eq([s.tx.length, s.confirm.m, await uses()], [2, 'auto', 1], '합치면 그대로 남는다');

  step('다른 폰이 덜 받아쓴 사본을 더 나중에 고쳤다: 고친 내용을 따르되 글과 확인과 차감이 남는다'); there = true;
  const mine = les('draft', 4, 1, '', T2, { confirm: cf, no: 1, tot: 20 }), theirs = les('draft', 2, 1, '다른 폰에서 고친 코칭입니다.', T3, { confirm: null, no: 1, tot: 20, sttCut: 2, far: 1 });
  const after = async () => { const x = await t.s('s_x'), l = await t.db('ledger'); return [x.coaching, x.tx.map((y) => y.q), !!x.confirm, x.no, l.filter((y) => y.type === 'use').length, x.sttCut || 0, x.sttOk]; }, want = ['다른 폰에서 고친 코칭입니다.', [1, 2, 3, 4], true, 1, 1, 0, 4];
  await fresh({ ledger: led.concat([used]), sessions: [mine] }); await merge(wrap(theirs)); eq(await after(), want, '녹음한 폰에서 합쳤다'); await t.go('#/review/s_x'); ok(/다시 정리/.test(await t.text('#app')), '정리에 들어가지 않은 글이 있다고 알리고 다시 정리를 권한다'); await t.reload(); eq(await after(), want, '앱을 다시 열어도 그대로다');
  ok(/더할 것이 없습니다/.test(await merge(wrap(theirs))), '같은 파일을 한 번 더 합쳐도 바뀌지 않는다'); eq(await after(), want, '그대로다');
  await fresh({ sessions: [theirs] }); const say = await merge(wrap(mine, led.concat([used]))); ok(/받아쓴 글: 이 기기에 없던 2구간 더함/.test(say) && /횟수 기록: 새로 1건/.test(say), '고친 폰에서 합쳤다: 더하는 것을 먼저 보여 준다', say); eq(await after(), want, '결과가 같다'); ok(/더할 것이 없습니다/.test(await merge(wrap(mine, led.concat([used])))), '한 번 더 합쳐도 바뀌지 않는다');
  await fresh({ ledger: led.concat([used]), sessions: [Object.assign({}, mine, { sttOk: 3, sttCut: 1 })] }); const mark = await merge(wrap(mine, led.concat([used]))); ok(/수업 확인과 녹음 표시: 1건 맞춤/.test(mark), '구간을 센 수만 맞출 때도 무엇이 바뀌는지 먼저 말한다', mark); eq([(await t.s('s_x')).sttOk, (await t.s('s_x')).sttCut || 0], [4, 0], '녹음한 폰의 수를 따른다');

  step('이 폰에서 확인을 취소한 뒤에 확인된 옛 사본을 합쳤다: 취소가 남는다'); await fresh({ ledger: led.concat([used]), sessions: [mine] }); await t.go('#/review/s_x'); await page.evaluate(() => { const M = window.NG.M; M.unconfirm(M.session('s_x')); M.flush(); }); await t.sleep(300); await merge(wrap(mine, led.concat([used]))); s = await t.s('s_x'); eq([!!s.confirm, await uses(), s.unAt > T3], [false, 0, true], '확인도 차감도 되살아나지 않는다');
});
