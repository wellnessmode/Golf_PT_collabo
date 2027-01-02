#!/usr/bin/env node
/* ZP) 백업 파일로 다른 폰(또는 사파리와 홈 화면 앱)에 옮긴 수업. 아직 글이 되지 않은 녹음과 올리지 못한 사진은 파일을 만든 폰에 있다:
 *     열기만 한 폰이 “지워졌다”고 하지 않고, 그 폰의 옛 사본이 더 새것이 되어 나중 것을 덮지 않으며, 회원의 운동일지를 옛 내용으로 다시 올리지 않는다 ·
 *     그 폰이 하던 AI 정리와 자동 확인을 이 폰이 스스로 하지 않는다 · 동의를 철회해 일부러 지운 녹음은 다시 동의를 받아도 잃은 것으로 세지 않는다 · 글이 된 구간을 저장소에 다시 넣지 않는다 */
'use strict';
const fs = require('fs'), path = require('path'), D = require('./data');
require('./lib').flow('zp-two-phones', '두 폰에 나뉜 수업과 일부러 지운 녹음', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, RID = 'e2eRidAbCdEfGhIjKlMnOpQr', PH = 'ptm/e2eMediaTok00003/s_x/one.jpg', T1 = now - 3600000, T2 = now - 3000000;
  let there = false, stop = false, puts = 0; const png = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64');
  await t.ctx.route('**/ptm/**', (r) => { const w = r.request().method(); if (stop) return r.fulfill({ status: 503, body: '' }); if (w === 'HEAD' || w === 'GET') return r.fulfill(there ? { status: 200, contentType: 'image/png', body: png } : { status: 404, body: '' }); if (w === 'PUT') { puts++; there = true; } return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  t.okNet.push(['/' + PH, 404], ['/' + PH, 503], ['/' + PH, 'net']);
  await t.ctx.addInitScript(() => { const p = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { if (window.__full && this.name === 'audio') throw new DOMException('x', 'QuotaExceededError'); return p.apply(this, arguments); }; });
  const mem = [D.member17('m_a', '김회원', { consent: D.consent(4, at), rid: RID, ridUp: now - 3 * D.DAY })], led = [D.added('m_a', 20, at)];
  const tx = (n) => Array.from({ length: n }, (_, i) => ({ q: i + 1, t: (i + 1) + '번째 구간의 온전한 글입니다.', at: i * 60000 }));
  const les = (status, n, up, coaching, upd, o) => { const e = D.entry17('스쿼트', '하체', [[20, 10]]); e.media = [{ k: PH, t: 'p', at: T1 - 60000, up }]; return D.session17('s_x', 'm_a', now - 7200000, Object.assign({ status, aiState: 'ok', entries: [e], trainer: '', endAt: now - 4200000, coaching, updatedAt: upd, seq: 4, sttOk: n, tx: tx(n), rec: true }, o)); };
  const file = (s) => { const f = path.join(t.out, 'backup.json'); fs.writeFileSync(f, JSON.stringify({ app: 'ngpt', ver: 1, at: new Date(T1).toISOString(), data: { members: mem, sessions: [s], inbody: [], ledger: led, kv: [{ key: 'settings', val: D.SETTINGS17 }] } })); return f; };
  const merge = async (s) => { await t.go('#/settings'); await page.setInputFiles('#mrg-file', file(s)); await t.sheet(/백업 파일 합치기/); const b = page.locator('#sheet-root [data-act="mergeGo"]'), n = await b.count(); if (n) { await b.click(); await t.sleep(400); } else await t.closeSheet(); return n; };
  const bring = async (s) => { await t.go('#/settings'); await page.setInputFiles('#imp-file', file(s)); await t.sheet(/백업 가져오기/); await page.locator('#sheet-root [data-act="confirmOk"]').click(); await t.sleep(400); return 1; };
  const pubs = () => t.requests('object').filter((r) => /^ptr\//.test(r.key || '') && r.method === 'PUT').length;
  // 앱을 다시 열어 오늘 화면을 보고만 있는다. [잃은 구간 말, 다시 찍으라는 말, 고친 때가 바뀌었나, 스스로 올린 운동일지, 사진이 올라간 것으로 적혔나]
  const look = async (ms) => { const n = pubs(), u = (await t.s('s_x')).updatedAt; await t.reload(); await t.go('#/home'); await t.sleep(ms || 1200); const s = await t.s('s_x'), m = s.entries[0].media[0];
    return [/지워진/.test(await page.evaluate(() => (document.querySelector('#q-wait') || {}).textContent || '')) || !!s.sttLost, /다시 찍어/.test(await t.text('#toast-root')) || !!m.bad, s.updatedAt !== u, pubs() - n, m.up || 0]; };
  const fresh = async (rows) => { await page.evaluate(() => window.NG && window.NG.DB.wipe()); await t.seed(Object.assign({ settings: D.SETTINGS17, members: [], ledger: [], sessions: [] }, rows)); }, full = (status) => les(status, 4, 1, '선생님이 나중에 고친 코칭입니다.', T2);

  for (const [status, way, how] of [['draft', '합치기', merge], ['done', '합치기', merge], ['done', '가져오기', bring]]) {
    step(way + ' · ' + (status === 'done' ? '확정한' : '검토할') + ' 수업: 다른 폰에 구간 둘과 사진 하나가 남아 있다'); there = false; await fresh();
    eq(await how(les(status, 2, 0, '처음 적은 코칭입니다.', T1)), 1, '파일의 수업이 들어왔다'); eq(await look(status === 'done' && how === merge ? 4500 : 0), [false, false, false, 0, 0], '열기만 했다: 지워졌다고도, 다시 찍으라고도 하지 않고, 운동일지도 올리지 않는다');
    there = true; eq(await look(status === 'done' && how === merge ? 4500 : 0), [false, false, false, 0, 1], '다른 폰이 사진을 올렸다: 올라간 것만 적는다'); const old = await t.s('s_x');
    eq(await merge(full(status)), 1, '다른 폰에서 마친 것이 들어온다'); const s = await t.s('s_x'); eq([s.tx.length, s.coaching, s.sttLost || 0], [4, '선생님이 나중에 고친 코칭입니다.', 0], '글 넷과 나중에 고친 코칭');
    eq(await merge(old), 0, '열기만 한 폰의 옛 사본은 나중에 고친 것을 이기지 못한다');
  }

  step('그 폰이 AI로 정리하는 중에 만든 파일: 이 폰이 덜 받아쓴 글로 스스로 정리하거나 확인·차감하지 않는다'); there = true; await fresh();
  const calls = () => t.requests('claude').length, uses = async () => (await t.db('ledger')).filter((l) => l.type === 'use').length, half = les('draft', 2, 1, '', T1, { aiState: 'wait', planState: 'run', autoWait: true, confirm: null, summary: '' }), n0 = calls();
  eq(await merge(half), 1, '들어왔다'); eq((await look(1500)).slice(0, 4), [false, false, false, 0], '열기만 했다'); let h = await t.s('s_x'); eq([calls() - n0, await uses(), h.aiState, h.planState, 'autoWait' in h, !!h.confirm], [0, 0, 'fail', '', false, false], 'AI를 부르지 않았고 확인도 차감도 하지 않았다');
  eq(await merge(les('draft', 3, 1, '', T1 + 60000, { aiState: 'wait', planState: 'run', autoWait: true, confirm: null, summary: '' })), 1, '조금 뒤에 만든 파일도 들어왔다'); await t.sleep(900); h = await t.s('s_x'); eq([h.tx.length, calls() - n0, await uses(), h.aiState, 'autoWait' in h], [3, 0, 0, 'fail', false], '이미 이 폰에 있는 수업이어도 다른 폰의 수업이다');
  await t.go('#/review/s_x'); ok(/이 수업을 녹음한 폰에서 정리하는 중에 옮긴 기록입니다/.test(await t.text('#ai-st')) && await page.locator('#ai-st [data-act="reorganize"]').count() === 1, '까닭과 다시 시도 단추가 보인다', await t.text('#ai-st'));
  eq(await merge(full('done')), 1, '그 폰에서 마친 일지가 들어온다'); h = await t.s('s_x'); eq([h.status, h.tx.length, h.aiState], ['done', 4, 'ok'], '마친 그대로');

  step('예전 버전에서 합쳐 둔 사본(어느 폰의 것인지 모른다): 적는 말은 있어도 새것이 되지는 않는다'); there = false;
  await fresh({ members: mem, ledger: led, sessions: [les('done', 2, 0, '처음 적은 코칭입니다.', T1)] }); eq((await look(1500)).slice(0, 4), [true, true, false, 0], '이 폰이 잃은 것으로 보지만 고친 때는 그대로이고, 운동일지도 올리지 않는다');
  await t.go('#/home'); await t.sleep(3000); eq(pubs(), 0, '그 뒤로도 올리지 않는다'); eq(await merge(full('done')), 1, '나중에 고친 것이 들어온다'); eq([(await t.s('s_x')).tx.length, (await t.s('s_x')).sttLost || 0], [4, 0], '온전한 것으로 바뀜');

  step('이 폰에서 올리고 적기 전에 꺼진 사진: 회원의 운동일지까지 올린다'); there = true; await fresh({ members: mem, ledger: led, sessions: [les('done', 4, 0, '코칭입니다.', T1)] });
  eq((await look(4500)).slice(1), [false, false, 1, 1], '올라간 것으로 적고 운동일지를 한 번 올린다');

  // 파일의 수업에 든 사진과 구간이 이 폰에 있다: 다른 폰의 것으로 보지도, 지우지도 않는다
  const url = await page.evaluate((k) => window.NG.Media.url(k), PH); t.okNet.push([url, 404], [url, 503]);
  const wait = async () => { there = false; stop = true; puts = 0; await fresh({ members: mem, ledger: led, sessions: [les('done', 2, 0, '코칭입니다.', T1, { seq: 2 })] }); await page.evaluate(([k, sid]) => { const T = window.NG._t, s = window.NG.M.session(sid); T.Q.hold = Date.now() + 3600000; window.NG.Media.enqueue(k, new Blob([new Uint8Array(900)], { type: 'image/jpeg' })); for (let i = 1; i <= 2; i++) T.enqueue(sid, new Blob([new Uint8Array(20000 + i)], { type: 'audio/mp4' }), { at: s.startAt + i * 60000, ms: 60000, act: 0.5, peak: 0.3, metered: 1 }); }, [PH, 's_x']); await t.until(async () => (await t.db('audio')).length === 2 && (await mq()) === 1, 5000, '사진 하나와 구간 둘이 기다림'); };
  const mq = async () => (await t.db('kv')).filter((r) => /^mq:/.test(r.key)).length, go = async () => { stop = false; await page.evaluate(() => { const T = window.NG._t; T.Q.hold = 0; T.pump(); window.NG.Media.flush(); }); await t.until(async () => (await t.s('s_x')).tx.length === 4 && !(await mq()), 15000, '글이 되고 사진이 올라감'); await t.sleep(3500); };
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  for (const [way, how, upd] of [['이 폰에서 만든 백업을 이 폰에 되돌렸다', bring, T1], ['다른 폰에서 고쳐 온 파일을 합쳤다', merge, now + 600000]]) {
    step(way + ': 이 폰에서 기다리던 사진과 녹음이 그대로 이어진다'); await wait();
    eq(await how(les('done', 2, 0, '되돌린 코칭입니다.', upd, { seq: 4 })), 1, '들어왔다'); let s = await t.s('s_x'); eq([s.coaching, s.sttCut || 0, s.entries[0].media[0].far || 0, await mq(), (await t.db('audio')).length], ['되돌린 코칭입니다.', 0, 0, 1, 2], '다른 폰의 것으로 보지 않고, 지우지 않았다');
    await t.go('#/review/s_x'); eq(await page.evaluate(() => [...document.querySelectorAll('#app .mst')].map((x) => x.textContent)), ['올리는 중'], '사진은 올리는 중이다'); const n = pubs(); await go(); s = await t.s('s_x');
    eq([puts, s.entries[0].media[0].up, pubs() - n, s.sttLost || 0], [1, 1, 1, 0], '사진이 올라가고 회원의 운동일지도 한 번 올라간다');
  }
  step('되돌린 파일에 없는 수업의 사진은 올리지 않는다'); await wait(); await bring(Object.assign(les('done', 4, 1, '다른 수업입니다.', T1), { id: 's_y', entries: [D.entry17('런지', '하체', [[10, 10]])] }));
  stop = false; await page.evaluate(() => window.NG.Media.flush()); await t.sleep(600); eq([await mq(), puts], [0, 0], '이름을 아는 곳이 없는 사진을 서버에 남기지 않는다');

  step('합치기 창을 읽는 사이에 이 폰의 수업이 더 새것이 되었다'); await fresh({ members: mem, ledger: led, sessions: [les('done', 2, 1, '처음 코칭입니다.', T1, { seq: 2 })] }); await t.go('#/settings'); await page.setInputFiles('#mrg-file', file(les('done', 2, 1, '파일의 코칭입니다.', T2, { seq: 2 }))); await t.sheet(/백업 파일 합치기/);
  await page.evaluate(() => { const s = window.NG.M.session('s_x'); s.coaching = '방금 이 폰에서 고친 코칭입니다.'; window.NG.M.putSession(s); }); await page.locator('#sheet-root [data-act="mergeGo"]').click(); await t.sleep(500); eq((await t.s('s_x')).coaching, '방금 이 폰에서 고친 코칭입니다.', '더 나중에 고친 쪽이 남는다');

  step('동의를 철회해 지운 녹음은 다시 동의를 받고 앱을 다시 열어도 잃은 것이 아니다');
  t.script.organize = Array.from({ length: 6 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 6 }, () => ({ json: D.PLAN }));
  const draft = (id) => D.session17(id, 'm_a', now - 7200000, { status: 'draft', entries: [], tx: [], aiState: 'empty', summary: '', trainer: '' }), one = [D.member17('m_a', '김회원', { consent: D.consent(4, at) })];
  const put = (id, n) => page.evaluate(([id, n]) => { const T = window.NG._t, s = window.NG.M.session(id); T.Q.hold = Date.now() + 3600000; for (let k = 1; k <= n; k++) T.enqueue(id, new Blob([new Uint8Array(20000 + k)], { type: 'audio/mp4' }), { at: s.startAt + k * 60000, ms: 60000, act: 0.5, peak: 0.3, metered: 1 }); }, [id, n]);
  await fresh({ members: one, ledger: led, sessions: [draft('s_a')] }); await put('s_a', 3); await t.until(async () => (await t.db('audio')).length === 3, 5000, '구간 셋이 저장됨');
  await page.evaluate(() => window.NG.A.csOffGo({ getAttribute: (k) => (k === 'data-id' ? 'm_a' : '') })); await t.sleep(400); eq((await t.db('audio')).length, 0, '녹음을 지웠다'); await t.consent('m_a'); await t.sleep(500);
  await t.reload(); await t.go('#/home'); await t.sleep(500); eq([(await t.s('s_a')).sttLost || 0, await page.evaluate(() => (document.querySelector('#q-wait') || {}).textContent || '')], [0, ''], '잃었다고 하지 않는다');

  step('폰에 자리가 없어 다시 넣으려는 사이에 글이 된 구간: 넣지 않는다(넣으면 아무도 거두지 않아 저장 못 한다는 줄이 남는다)');
  await fresh({ members: one, ledger: led, sessions: [draft('s_b')] }); const line = () => page.evaluate(() => [!!window.NG.DB.failing, !!document.getElementById('store-bad')]);
  await page.evaluate(() => { window.__full = true; }); await put('s_b', 1); await t.wait(() => window.NG._t.Q.items.some((x) => x.sv === -1 && x.re === 1) && !!window.NG._t.Q.saveT, null, 6000, '저장하지 못함'); eq(await line(), [true, true], '저장하지 못한다고 알린다');
  await page.evaluate(() => { const B = window.NG.DB, f = B.alive; B.alive = async (b) => { if (window.__slow) { window.__slow = 0; await new Promise((r) => { window.__go = r; }); } return f(b); }; window.__slow = 1; B.onWrite(false); });
  await t.wait(() => !!window.__go, null, 3000, '다시 넣으려고 읽는 중'); await page.evaluate(() => { const T = window.NG._t; T.Q.hold = T.Q.last = 0; T.pump(); }); await t.until(async () => (await t.s('s_b')).tx.length === 1, 9000, '글이 됨'); await t.sleep(300);
  await page.evaluate(() => window.__go()); await t.sleep(700); eq([await line(), await page.evaluate(() => window.NG._t.Q.items.length + window.NG._t.Q.txt.length)], [[false, false], 0], '줄이 사라지고 기다리는 것이 없다');
});
