#!/usr/bin/env node
/* V) 저장소와 올리기가 잠깐 안 될 때: 저장소가 답하지 않아도 수업은 끝나고 · 쓰던 폰의 저장소가 안 열리면 빈 앱으로 시작하지 않고 ·
      한 번 실패한 올리기·지우기는 앱으로 돌아오거나 시간이 지나면 저절로 다시 하고 · 철회했다가 다시 서명하면 주소가 새로 올라가고 · 못 가져온 백업은 그렇다고 알린다 */
'use strict';
const D = require('./data');
require('./lib').flow('v-data', '저장소·올리기 다시 해 보기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), day = D.DAY, at = now - 20 * day;
  const RID = 'e2eTestRid0123456789qrstuv', KEY = '/ptr/' + RID + '.json', PH = 'ptm/e2eMediaTok00003/s_a/late.jpg';
  const mk = (id, ago, o) => D.session17(id, 'm_q', now - ago * day, Object.assign({ entries: [D.entry17('스쿼트', '하체', [[20, 10], [20, 10]])], summary: '하체 위주로 진행했습니다.' }, o));
  const a = mk('s_a', 9); a.confirm = { m: 'trainer', at: a.endAt, by: '박트레이너' };
  // openFail: 저장소 열기가 몇 번 실패하는지(-1 은 계속). __stuck: 그때 쓰던 연결이 답하지 않는다. __cut: 그 저장소에 쓰는 도중 묶음을 끊는다. __skew: 시계를 앞으로 돌린다
  await t.ctx.addInitScript(() => {
    const o = IDBFactory.prototype.open, tr = IDBDatabase.prototype.transaction, put = IDBObjectStore.prototype.put, dn = Date.now;
    window.__skew = 0; Date.now = () => dn() + window.__skew;
    IDBFactory.prototype.open = function () { const n = +sessionStorage.getItem('openFail') || 0; if (!n) return o.apply(this, arguments); if (n > 0) sessionStorage.setItem('openFail', n - 1); const rq = {}; setTimeout(() => { rq.error = new DOMException('Connection to Indexed Database server lost', 'UnknownError'); rq.onerror(); }, 20); return rq; };
    IDBDatabase.prototype.transaction = function () { if (window.__stuck) { window.__dead = window.__dead || this; if (window.__dead === this) return { objectStore: () => ({ get: () => ({}), getAll: () => ({}), put: () => ({}), delete: () => ({}) }), abort() { } }; } return tr.apply(this, arguments); };
    IDBObjectStore.prototype.put = function () { const r = put.apply(this, arguments); if (window.__cut === this.name) { window.__cut = ''; this.transaction.abort(); } return r; };
  });
  let down = false; const seen = [];
  const gate = (r) => { const q = r.request(), m = q.method(); if (m === 'GET' || m === 'OPTIONS') return r.fallback(); seen.push(m + (/\/ptm\//.test(q.url()) ? ' photo' : ' page') + (down ? ' 503' : '')); return down ? r.fulfill({ status: 503, body: '{}' }) : /\/ptm\//.test(q.url()) ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) : r.fallback(); };
  await t.ctx.route('**' + KEY + '*', gate); await t.ctx.route('**/ptm/**', gate); t.okNet.push([KEY, 503], ['/' + PH, 503]);
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_q', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at })], sessions: [a], ledger: [D.added('m_q', 20, at), D.usedBy(a)] });
  const text = () => t.text('#app'), show = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }), skew = (m) => page.evaluate((x) => { window.__skew += x * 60000; }, m), clear = () => { seen.length = 0; };
  const wait = () => page.evaluate(() => window.NG.Live.waiting() + window.NG.Media.waiting() + window.NG.CRM.waiting());

  step('저장소가 잠깐 안 열린다');
  await page.evaluate(() => sessionStorage.setItem('openFail', '2')); await t.reload();
  eq(await page.evaluate(() => [window.NG.DB.memOnly, window.NG.S.members.length, window.NG.S.set.onboarded]), [false, 1, true], '두 번 안 열려도 세 번째에 열려 회원이 그대로 있다');
  await page.evaluate(() => sessionStorage.setItem('openFail', '-1')); await page.reload({ waitUntil: 'load' });
  const slow = () => page.evaluate(() => { const e = document.querySelector('.boot .slow'), a = e && e.getAnimations()[0]; if (!a) return null; const r = [getComputedStyle(e).visibility, a.effect.getTiming().delay]; a.finish(); r.push(getComputedStyle(e).visibility, e.innerText); return r; });
  eq(await slow(), ['hidden', 10000, 'visible', '오래 걸리면 앱을 완전히 닫았다가 다시 여세요. 자료는 이 폰에 그대로 있습니다.'], '여는 데 10초가 넘으면 할 일을 알린다');
  await t.wait(() => /저장소를 열지 못했습니다/.test(document.querySelector('#app').textContent), null, 10000, '안내'); await t.shot('open-fail');
  ok(/자료는 이 폰에 그대로 있습니다\. 앱을 완전히 닫았다가 다시 여세요\./.test(await text()) && !/처음 설정/.test(await text()), '자료가 그대로라고 알리고, 처음 설정 화면을 띄우지 않는다', await text());
  await page.evaluate(() => { location.hash = '#/members'; window.dispatchEvent(new Event('online')); }); await show(); await t.sleep(700);
  eq([await page.evaluate(() => [window.NG.DB.memOnly, window.NG.S.ready]), /저장소를 열지 못했습니다/.test(await text()), seen], [[false, false], true, []], '그 밖의 것은 시작하지 않는다');
  await page.evaluate(() => sessionStorage.removeItem('openFail')); await t.act('bootAgain').click(); await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && window.NG.S.members.length === 1, null, 15000, '다시 열기로 열린다');

  step('못 올린 운동일지·사진·지우기를 저절로 다시 한다');
  await t.go('#/home'); await t.until(async () => !(await wait()), 8000, '기다리는 것이 없음'); clear();
  await show(); await skew(30); await t.sleep(1500); await show(); await t.sleep(600); eq(seen, [], '기다리는 것이 없으면 아무것도 보내지 않는다');
  down = true; await page.evaluate(() => { const M = window.NG.M, s = M.session('s_a'); s.summary += ' 고친 문장입니다.'; M.putSession(s); });
  await t.until(() => seen.length === 1, 9000, '첫 올리기(503)'); await show(); await t.until(() => seen.length === 2, 3000, '앱으로 돌아오면 바로'); eq(seen, ['PUT page 503', 'PUT page 503'], '실패했다');
  const steps = []; for (const m of [0.7, 0.3, 1.7, 0.3, 4.7, 0.3, 9.7, 0.3, 9.7, 0.3]) { clear(); await skew(m); await t.sleep(1500); steps.push(seen.length); }   // 시계를 돌리면 1초 안에 다시 본다
  eq(steps, [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], '켜 둔 채로는 1·2·5·10·10분 뒤에 한 번씩');
  clear(); await show(); await t.until(() => seen.length === 1, 3000, '돌아오면 바로'); down = false; clear(); await skew(1.1); await t.until(() => seen.length, 7500, '돌아온 뒤로는 다시 1분부터');
  await t.until(async () => !(await wait()), 5000, '올라감'); eq(seen, ['PUT page'], '한 번에 올라갔다');
  // 사진과 주소 끄기
  down = true; clear(); await page.evaluate((k) => { const M = window.NG.M, s = M.session('s_a'); s.entries[0].media = [{ k, t: 'p', at: Date.now() }]; return window.NG.DB.put('sessions', s).then(() => window.NG.Media.enqueue(k, new Blob(['abc'], { type: 'image/jpeg' }))); }, PH);
  eq([seen, await wait()], [['PUT photo 503'], 1], '사진 올리기 실패'); down = false; await show(); await t.wait(() => window.NG.M.session('s_a').entries[0].media[0].up, null, 5000, '사진이 올라감');
  await t.until(async () => !(await wait()), 9000, '모두 올라감');
  down = true; await page.evaluate(() => window.NG.Live.off(window.NG.M.member('m_q'))); clear(); down = false; await show(); await t.until(async () => !(await wait()), 5000, '지워짐'); eq(seen.sort(), ['DELETE page', 'DELETE photo'], '주소 끄기도 이어서 지운다');

  step('철회했다가 다시 서명한다');
  await page.evaluate((rid) => { const M = window.NG.M, m = M.member('m_q'); m.rid = rid; M.putMember(m); window.NG.Live.mark('m_q'); return window.NG.Live.flush(); }, RID);
  const puts = () => t.requests('object').filter((x) => x.method === 'PUT' && x.path === KEY);
  await page.evaluate((s) => { const M = window.NG.M; M.withdraw(M.member('m_q')); M.putSession(s); }, Object.assign(mk('s_c', 1), { summary: '철회한 사이의 수업입니다.' })); await t.sleep(3600);
  const n0 = puts().length; ok(await page.evaluate(() => !!window.NG.M.member('m_q').consentWas.page) && !/철회한 사이/.test(JSON.stringify(puts().pop().json)), '철회한 동안의 수업은 올리지 않는다');
  await t.consent('m_q'); await t.until(() => puts().length > n0, 6000, '서명 뒤 올리기');
  eq([puts().pop().json.ss.length, await page.evaluate(() => { const w = window.NG.M.member('m_q').consentWas; return [!!w, !!w.page]; })], [2, [true, false]], '철회한 사이의 수업까지 올라가고, 남겨 둔 내용은 버린다');

  step('백업 가져오기가 실패한다');
  const all = async () => JSON.stringify([await t.db('members'), await t.db('sessions'), await t.db('ledger')]), was = await all();
  const file = async (cut, no) => { await t.go('#/settings'); const dump = await page.evaluate(async (x) => { const d = await window.NG.DB.exportAll(); d.data.members = d.data.members.filter((m) => m.id !== 'm_new').concat({ id: 'm_new', name: '이회원' }); d.data.sessions = d.data.sessions.filter((s) => s.id !== x); return JSON.stringify(d); }, no || ''); await page.evaluate((c) => { window.__cut = c; document.querySelector('#toast-root').textContent = ''; }, cut); await page.setInputFiles('#imp-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(dump) }); await t.sheet(/백업 가져오기/); await page.locator('#sheet-root [data-act="confirmOk"]').click(); await t.wait(() => document.querySelector('#toast-root').textContent.trim(), null, 8000, '결과'); return t.text('#toast-root'); };
  eq([await file('ledger'), await all() === was, await page.evaluate(() => window.NG.S.members.length)], ['저장하지 못해 가져오지 않았습니다. 이 기기의 자료는 그대로입니다.', true, 1], '그대로라고 알리고, 정말 그대로다'); await t.shot('import-fail');
  eq([await file(''), await page.evaluate(() => window.NG.S.members.length)], ['백업을 가져왔습니다.', 2], '다시 하면 들어온다');
  const drops = () => page.evaluate(() => window.NG.Look._t.st().del); eq(await drops(), ['s_a'], '앞에서 동의를 거두었을 때 적은 것뿐이다: 없어진 수업이 없으면 더하지 않는다');
  eq([await file('', 's_c'), await page.evaluate(() => window.NG.S.sessions.map((s) => s.id)), await drops(), (await t.db('kv')).filter((r) => r.key === 'look').map((r) => r.val.del)], ['백업을 가져왔습니다.', ['s_a'], ['s_a', 's_c'], [['s_a', 's_c']]], '파일에 없어 사라진 수업은 서버의 확인 기록도 지우도록 적어 둔다');

  step('수업 중에 저장소가 답하지 않는다');
  await t.fastSegments(); const sid = await t.startLesson('m_q'); await t.sleep(1500); await page.evaluate(() => { window.__stuck = 1; });
  const t0 = Date.now(); await t.endLesson(); const ms = Date.now() - t0;
  ok(ms < 9000 && await page.evaluate((id) => window.NG.M.session(id).status === 'draft' && !window.NG.Rec.isOn(), sid), '그래도 수업이 끝나 검토 화면으로 간다(' + ms + 'ms)');
  await t.wait(() => window.NG.DB.failing, null, 20000, '저장하지 못함'); await t.wait(() => !window.NG.DB.failing, null, 25000, '연결이 되살아남');
  // 답이 없던 저장 가운데 나중에 시작한 것은 아직 제 15초를 기다리는 중일 수 있다(컴퓨터가 바쁘면 그렇다). 그것까지 다시 저장되는지 본다
  await t.until(async () => (await t.db('sessions')).some((s) => s.id === sid && s.status === 'draft'), 20000, '새 연결로 모두 저장된다'); ok(true, '새 연결로 모두 저장된다');

  step('다른 창이 이어받으면 다시 하지 않는다');
  // 이 창이 보내는 올리기·지우기는 이 창 안에서 센다. 서버 쪽에서 세면(seen) 멈추기 전에 나간 요청이나 이어받은 창의 요청이 늦게 닿아, 멈춘 뒤에 이 창이 보낸 것으로 섞인다(여러 흐름을 함께 돌릴 때 WebKit 에서 실제로 그랬다)
  await page.evaluate((key) => { window.__sent = []; const f = window.fetch; window.fetch = function (u, o) { const m = (o && o.method) || 'GET', s = String((u && u.url) || u); if (m !== 'GET' && (s.indexOf(key) >= 0 || /\/ptm\//.test(s))) window.__sent.push(m + (/\/ptm\//.test(s) ? ' photo' : ' page')); return f.apply(this, arguments); }; }, KEY);
  const sent = () => page.evaluate(() => window.__sent.splice(0));
  down = true; await page.evaluate(() => { window.NG.Live.mark('m_q'); return window.NG.Live.flush(); }); eq(await sent(), ['PUT page'], '(이 창이 올려 본 것은 이 창 안에서 세어진다)');
  const p2 = await t.ctx.newPage(); await p2.goto(t.app); await p2.locator('[data-act="takeOver"]').click(); await t.wait(() => /다른 창에서 이어서/.test(document.querySelector('#app').textContent), null, 15000, '이 창은 멈춤');
  await p2.waitForFunction(() => window.NG && window.NG.S && window.NG.S.ready, null, { timeout: 15000 }); await p2.close(); await sent();   // 멈추기 전에 보낸 것(올려 보고 3초 뒤에 한 번 더 해 본다)은 세지 않는다
  down = false; await show(); await skew(30); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await t.sleep(1800); eq(await sent(), [], '이 창은 아무것도 보내지 않는다');
});
