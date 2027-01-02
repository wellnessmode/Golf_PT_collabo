#!/usr/bin/env node
/* Q) 폰에 저장하지 못하는 동안: 어느 화면에서나 한 줄로 알리고, 다시 저장되면 차감·사진까지 모두 남는다 · 차감 줄이 빠진 수업은 앱을 열 때 되살린다 ·
      백업 불러오기와 전체 지우기는 중간에 끊겨도 예전 자료가 그대로다 · 동의만 철회한 회원의 주소에서는 빠지기만 한다 · 옛 판 파일이 하나라도 섞이면 열지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('q-storage', '저장 실패와 되살리기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, day = D.DAY, now = Date.now(), at = now - 20 * day;
  const RID = 'e2eTestRid0123456789qrstuv', KEY = '/ptr/' + RID + '.json', PH = (n) => 'ptm/e2eMediaTok00002/s_b/' + n + '.jpg';
  const PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64');
  const mk = (id, mid, ago, o) => D.session17(id, mid, now - ago * day, Object.assign({ no: null, tot: 20, entries: [D.entry17('스쿼트', '하체', [[20, 10], [20, 10]]), D.entry17('런지', '하체', [[10, 10]])], summary: '하체 위주로 진행했습니다.' }, o));
  const conf = (s) => { s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너' }; return s; };
  const a = conf(mk('s_a', 'm_q', 9)), b = conf(mk('s_b', 'm_q', 5)), c = mk('s_c', 'm_p', 1, { status: 'draft' });
  b.entries[0].media = [{ k: PH('e1'), t: 'p', at, up: 1 }];
  const ups = []; let block = false;
  await t.ctx.route('**/ptm/**', (r) => { const m = r.request().method(), k = new URL(r.request().url()).pathname.replace(/^.*\/ptm\//, 'ptm/'); if (m === 'PUT') { if (block) return r.fulfill({ status: 503, body: '{}' }); ups.push(k); } return r.fulfill(m === 'GET' ? { status: 200, contentType: 'image/png', body: PNG } : { status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  // 저장만 막는다: __dead = 1 이면 연결이 죽은 것처럼, 'full' 이면 폰이 가득 찬 것처럼. __cut 은 그 저장소에 쓰는 도중에 묶음을 끊는다. __saf = 가득 찼을 때의 사파리: 까닭을 요청에만 적고 묶음에는 적지 않는다
  await t.ctx.addInitScript(() => {
    const tr = IDBDatabase.prototype.transaction, put = IDBObjectStore.prototype.put;
    IDBDatabase.prototype.transaction = function (s, m) { if (window.__dead && m === 'readwrite') throw new DOMException('x', window.__dead === 'full' ? 'QuotaExceededError' : 'InvalidStateError'); return tr.apply(this, arguments); };
    IDBObjectStore.prototype.put = function () { const r = put.apply(this, arguments); if (window.__cut === this.name) { window.__cut = ''; this.transaction.abort(); } if (window.__saf) { Object.defineProperty(r, 'error', { get: () => new DOMException('x', 'QuotaExceededError') }); this.transaction.abort(); } return r; };
  });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_q', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at }), D.member17('m_p', '김회원', { consent: D.consent(4, at) })], sessions: [a, b, c],
    ledger: [D.added('m_q', 20, at), D.usedBy(a), D.usedBy(b), D.added('m_p', 20, at)] });
  const dead = (v) => page.evaluate((x) => { window.__dead = x; }, v), line = () => page.evaluate(() => { const e = document.getElementById('store-bad'), r = e && e.getBoundingClientRect(), h = document.querySelector('.top'), q = h && h.getBoundingClientRect(); return e ? { t: e.textContent, over: !!q && q.top < r.bottom - 1, top: Math.round(r.top) } : null; });
  const TXT = '폰에 저장하지 못하고 있습니다. 앱을 닫지 마세요.', use = async (id) => (await t.db('ledger')).filter((l) => l.type === 'use' && l.sessionId === id).length;

  step('저장이 막힌 채 수업을 확인한다');
  eq(await line(), null, '평소에는 줄이 없다');
  await t.go('#/review/s_c'); await dead(1); await t.act('confirmPaper').click(); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => document.getElementById('store-bad'), null, 6000, '저장 못 함 줄');
  for (const h of ['#/review/s_c', '#/member/m_p', '#/home', '#/members', '#/settings']) { await t.go(h); await page.evaluate(() => window.scrollTo(0, 600)); await t.sleep(80); eq(await line(), { t: TXT, over: false, top: 0 }, h + ' 에서 맨 위에 보이고 머리줄을 가리지 않는다'); }
  await t.shot('line'); await t.go('#/member/m_q'); await t.act('csOff').click(); await t.sheet(/./);
  ok(await page.evaluate(() => { const e = document.getElementById('store-bad').getBoundingClientRect(); return !!document.elementFromPoint(e.left + 30, e.top + e.height / 2).closest('#store-bad'); }), '창이 열려 있어도 보인다'); await t.shot('line-sheet'); await t.closeSheet();
  await dead('full'); await page.evaluate(() => { window.NG.M.putMember(window.NG.M.member('m_p')); }); await t.wait((s) => (document.getElementById('store-bad') || {}).textContent === s, TXT + ' 저장 공간을 비워 주세요.', 8000, '저장 공간 안내');
  const blobKey = PH('late'); await page.evaluate((k) => { const s = window.NG.M.session('s_b'); s.entries[0].media.push({ k, t: 'p', at: Date.now() }); window.NG.M.putSession(s); window.NG.Media.enqueue(k, new Blob(['abc'], { type: 'image/jpeg' })).catch(() => { }); }, blobKey);
  await t.sleep(500); eq([await use('s_c'), (await t.db('kv')).some((r) => r.key === 'mq:' + blobKey), ups], [0, false, []], '차감도 사진도 아직 폰에 없다. 이름을 적어 두지 못한 사진은 올리지 않는다: 앱이 닫히면 서버에서 찾아 지울 수 없다');
  await dead(0); await t.wait(() => !document.getElementById('store-bad'), null, 12000, '줄이 사라짐');
  eq([await use('s_c'), (await t.db('sessions')).find((s) => s.id === 's_c').confirm.led], [1, 1], '차감이 폰에 남았다');
  await t.until(() => ups.indexOf(blobKey) >= 0, 8000, '기다리던 사진 올리기');
  await t.until(async () => (await t.db('sessions')).find((s) => s.id === 's_b').entries[0].media.every((x) => x.up), 8000, '올렸다고 폰에 적음'); await t.reload();   // 서버가 받은 것과 앱이 그 답을 듣고 적는 것은 다르다: 적기 전에 새로 고치면 다음에 다시 올린다
  eq([(await t.pack('m_p')).used, (await t.s('s_b')).entries[0].media.map((x) => !!x.up)], [1, [true, true]], '다시 열어도 차감과 사진이 그대로다');
  // 자리가 조금 남아 수업은 저장되고 사진만 거절된다: 사진을 잃지 않게 바로 올린다
  await page.evaluate(() => { const p = IDBObjectStore.prototype.put; window.__put = p; IDBObjectStore.prototype.put = function (o) { if (this.name === 'kv' && /^mq:/.test(o.key)) throw new DOMException('x', 'QuotaExceededError'); return p.apply(this, arguments); }; });
  const big = PH('big'); await page.evaluate((k) => { const s = window.NG.M.session('s_a'); (s.entries[0].media = s.entries[0].media || []).push({ k, t: 'p', at: Date.now() }); window.NG.M.putSession(s); window.NG.Media.enqueue(k, new Blob(['abc'], { type: 'image/jpeg' })).catch(() => { }); }, big);
  await t.until(() => ups.indexOf(big) >= 0, 8000, '사진만 거절된 때 올리기'); await t.until(async () => (await t.db('sessions')).find((s) => s.id === 's_a').entries[0].media.every((x) => x.up), 8000, '올렸다고 폰에 적음');
  eq((await t.db('kv')).some((r) => r.key === 'mq:' + big), false, '그 사진은 폰에 없었다'); await page.evaluate((k) => { IDBObjectStore.prototype.put = window.__put; const M = window.NG.M, s = M.session('s_a'); window.NG.Live.cutMedia(s, k); return M.putSession(s); }, big);

  await page.evaluate(() => { window.__saf = true; window.NG.M.putMember(window.NG.M.member('m_p')); }); await t.wait((s) => (document.getElementById('store-bad') || {}).textContent === s, TXT + ' 저장 공간을 비워 주세요.', 8000, '사파리의 저장 공간 안내');
  await page.evaluate(() => { window.__saf = false; }); await t.wait(() => !document.getElementById('store-bad'), null, 12000, '줄이 사라짐');

  step('차감 줄을 쓰기 전에 꺼졌던 수업');
  await page.evaluate(() => window.NG.DB.del('ledger', 'use_s_c')); await t.reload();
  eq([(await t.pack('m_p')).used, await use('s_c')], [1, 1], '앱을 열 때 차감 줄을 되살린다');

  step('고치자마자 앱이 닫힌다: 닫히는 순간에 쓴 것도 남는다');
  // 닫히는 화면은 저장소의 답을 듣지 못한다. 더 쓸 것이 없다고 바로 알려 두지 않으면 그 저장은 통째로 버려진다
  // 사파리 계열은 닫히는 순간(pagehide)에 보낸 쓰기를 웹 엔진이 버린다(앱이 막을 수 없다). 아이폰은 닫기 전에 화면이 꺼졌다고 먼저 알리고 앱은 그때 적어 두므로, 그 차례대로 본다
  const saf = await page.evaluate(() => !/Chrome/.test(navigator.userAgent)), leave = async () => { if (saf) await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); await t.reload(); };
  await page.evaluate(() => { const M = window.NG.M, s = M.session('s_c'); s.memo = '닫기 직전에 적은 글'; M.touchSession(s); return window.NG.DB.put('ledger', { id: 'zz0', type: 'add', qty: 0, memberId: 'm_p', at: 1 }); }); await leave();
  eq((await t.db('sessions')).find((s) => s.id === 's_c').memo, '닫기 직전에 적은 글', '0.5초 모아 쓰는 글이 남았다');
  // 크롬은 바쁠 때, 닫히는 순간에 잇달아 보낸 둘째 쓰기를 처리하기 전에 화면을 없애기도 한다(앱이 막을 수 없다). 보낸 것이 닿을 틈만 준다: 그동안 화면은 멈춰 있어 저장소의 답은 여전히 듣지 못한다
  await page.evaluate((e) => { const w = e === 'pagehide' ? window : document; w.addEventListener(e, () => { window.NG.S.set.e2eLast = 1; window.NG.M.saveSet(); window.NG.DB.del('ledger', 'zz0'); }); w.addEventListener(e, () => { for (const t0 = Date.now(); Date.now() - t0 < 200;); }); }, saf ? 'visibilitychange' : 'pagehide'); await leave();
  eq([await page.evaluate(() => window.NG.S.set.e2eLast), (await t.db('ledger')).some((l) => l.id === 'zz0')], [1, false], '바꾼 설정과 지운 줄도 그대로다'); await page.evaluate(() => { delete window.NG.S.set.e2eLast; return window.NG.M.saveSet(); });

  step('백업 불러오기와 전체 지우기가 중간에 끊긴다');
  const all = async () => JSON.stringify([await t.db('members'), await t.db('sessions'), await t.db('ledger')]), was = await all();
  const r = await page.evaluate(async () => { const d = await window.NG.DB.exportAll(), o = []; d.data.members = [{ id: 'm_new', name: '이회원' }]; d.data.sessions = []; window.__cut = 'ledger'; try { await window.NG.DB.importAll(d); o.push('ok'); } catch (e) { o.push('fail'); } window.__dead = 1; try { await window.NG.DB.wipe(); o.push('ok'); } catch (e) { o.push('fail'); } window.__dead = 0; return o; });
  eq(r, ['fail', 'fail'], '둘 다 실패를 알린다'); ok(await all() === was, '예전 자료가 그대로다');

  eq(await page.evaluate(async () => {
    const B = window.NG.DB, put = { members: [{ id: 'zz1', name: '이회원' }], ledger: [{ id: 'zz2', type: 'add', qty: 1, memberId: 'zz1', at: 1 }] }, del = { ledger: ['zz3'] }, has = async () => [(await B.all('members')).filter((x) => /^zz/.test(x.id)).length, (await B.all('ledger')).filter((x) => /^zz/.test(x.id)).map((x) => x.id), (await B.all('sessions')).length], o = [];
    await B.put('ledger', { id: 'zz3', type: 'add', qty: 1, memberId: 'zz1', at: 1 }); window.__cut = 'ledger'; await B.merge(put, del).catch(() => { o.push('fail'); }); o.push(await has()); await B.merge(put, del); o.push(await has());
    await B.del('members', 'zz1'); await B.del('ledger', 'zz2'); return o;
  }), ['fail', [0, ['zz3'], 3], [1, ['zz2'], 3]], '합치기도 모두 저장되거나 하나도 저장되지 않는다'); ok(await all() === was, '그 밖의 자료는 그대로다');

  // 설정 화면의 "표로 지난 기록 가져오기"(백업 합치기와 같은 길): 쓰는 도중에 끊기면 알리고, 하나도 남기지 않는다
  const table = async (cut) => {
    await t.go('#/settings'); await page.evaluate(() => window.NG.A.tableSheet()); await page.fill('#tbl-text', '회원,날짜,운동,무게,횟수,세트\n표회원,2026-01-05,스쿼트,40,10,3'); await t.act('tblRead').click(); await page.waitForSelector('[data-act="tblGo"]');
    await page.evaluate((c) => { window.__cut = c; document.querySelector('#toast-root').textContent = ''; }, cut); await t.act('tblGo').click(); await t.wait(() => /합치지 않았습니다|들여왔습니다/.test((document.querySelector('#toast-root') || {}).textContent), null, 8000, '들여온 결과');
    return [await page.evaluate(() => /그대로입니다/.test(document.querySelector('#toast-root').textContent)), (await t.db('members')).filter((x) => x.name === '표회원').length, await page.evaluate(() => window.NG.S.sessions.filter((s) => s.imp).length)];
  };
  eq(await table('sessions'), [true, 0, 0], '들여오다 끊기면 그렇다고 알리고 회원도 남기지 않는다'); ok(await all() === was, '이 기기의 자료는 그대로다');
  eq(await table(''), [false, 1, 1], '다시 하면 모두 들어온다');

  step('동의만 철회한다: 주소에서는 빠지기만 한다');
  const puts = () => t.requests('object').filter((x) => x.method === 'PUT' && x.path === KEY), done = () => t.wait(() => !window.NG.Live.isPending('m_q'), null, 12000, '올리기 끝');
  await page.evaluate(() => window.NG.Live.mark('m_q')); await done(); const p0 = puts().pop().json;
  t.okNet.push(['/' + PH('stop'), 503]); block = true; await page.evaluate((k) => { const s = window.NG.M.session('s_b'); s.entries[0].media.push({ k, t: 'p', at: Date.now() }); window.NG.M.putSession(s); return window.NG.Media.enqueue(k, new Blob(['abc'], { type: 'image/jpeg' })); }, PH('stop')).catch(() => { });
  await t.go('#/member/m_q'); await t.act('csOff').click(); await t.sheet(/아직 올리지 못한 이 회원의 사진·영상 1개는 올리지 않고 지웁니다/); await t.shot('off-sheet');
  await page.locator('#sheet-root [data-act="csOffGo"]:not([data-v])').click(); await t.wait(() => !window.NG.M.member('m_q').consent, null, 6000, '철회');
  block = false; await page.evaluate(() => window.NG.Media.flush()); await t.sleep(600);
  eq([ups.indexOf(PH('stop')), (await t.s('s_b')).entries[0].media.length, (await t.db('kv')).filter((x) => /^mq:/.test(x.key)).length], [-1, 2, 0], '못 올린 사진은 올라가지 않고 카드도 남지 않는다');
  await done(); const n0 = puts().length;   // 철회하기 전에 적어 둔 올리기까지 끝난 뒤
  await page.evaluate(() => { const M = window.NG.M, s = M.session('s_a'); s.summary += ' 철회 뒤에 쓴 문장입니다.'; M.putSession(s); }); await t.sleep(3800); eq(puts().length, n0, '새로 쓴 글로는 올리지 않는다');
  await page.evaluate(() => { const M = window.NG.M, s = M.session('s_a'); s.entries.splice(1, 1); M.putSession(s); }); await t.until(() => puts().length > n0, 8000, '운동을 지운 것 올리기'); await done();
  let p = puts().pop().json; eq([p.ss.map((x) => x.ex.length), /철회 뒤에/.test(JSON.stringify(p))], [[2, 1], false], '지운 운동만 빠졌다');
  await page.evaluate(() => window.NG.M.deleteSession('s_b')); await t.until(() => puts().length > n0 + 1, 8000, '수업을 지운 것 올리기'); await done();
  p = puts().pop().json; eq([p0.ss.length, p.ss.length, p.st.done, await page.evaluate(() => window.NG.Live.usable(window.NG.M.member('m_q')))], [2, 1, 1, false], '지운 수업이 주소에서 빠졌다');

  step('옛 판 파일이 하나만 섞여도 열지 않는다');
  let loads = 0; const re = /\/js\/store\.js/;
  await t.ctx.route(re, async (route) => { loads++; const x = await route.fetch(); await route.fulfill({ response: x, body: (await x.text()).replace(/NG\.F\.store = '[^']*';/, '') }); });
  await page.reload({ waitUntil: 'load' }); await t.wait(() => /새 버전을 다 받지 못했습니다/.test((document.querySelector('#app') || {}).textContent) && document.getElementById('mix-again'), null, 10000, '안내'); await t.shot('mixed');
  eq([loads, await page.evaluate(() => window.NG.S.ready), await page.evaluate(() => sessionStorage.getItem('ngpt_mixed'))], [2, false, '1'], '한 번 다시 읽고 멈췄고, 자료는 읽지 않았다');
  await t.ctx.unroute(re); await page.locator('#mix-again').click(); await t.wait(() => window.NG && window.NG.S && window.NG.S.ready, null, 15000, '온전히 받으면 열린다');
  eq(await page.evaluate(() => sessionStorage.getItem('ngpt_mixed')), null, '센 것을 지운다');
});
