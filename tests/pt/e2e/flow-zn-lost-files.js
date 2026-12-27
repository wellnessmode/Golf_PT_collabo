#!/usr/bin/env node
/* ZN) 앱이 뒤에 있는 동안 폰이 웹 엔진의 저장 프로세스를 끈 뒤(아이폰의 브라우저 앱): 들고 있던 파일은 오류도 없이 빈 것이 되고, 이 문서의 저장소는 앱을 다시 열 때까지 열리지 않는다.
 *     빈 녹음과 빈 사진을 보내지 않고 저장소의 것을 보낸다 · 저장하기 전에 사라진 것은 잃은 것으로 세고 알린다 · 저장소는 새 문서의 것으로 이어서 연다 */
'use strict';
const D = require('./data');
require('./lib').flow('zn-lost-files', '폰이 저장 프로세스를 끈 뒤', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, RID = 'e2eTestRid0123456789qrstuv', PH = (n) => 'ptm/e2eMediaTok00003/s_p/' + n + '.jpg';
  const ups = []; let block = false;
  await t.ctx.route('**/ptm/**', (r) => { if (r.request().method() !== 'PUT') return r.fulfill({ status: 200, body: '{}' }); if (block) return r.abort(); ups.push([r.request().url().replace(/^.*\//, ''), (r.request().postDataBuffer() || Buffer.alloc(0)).length]); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  t.okNet.push(['/' + PH('one'), 'net']);
  await t.ctx.addInitScript(() => {
    if (window !== window.top) return;
    // 읽으면 비어 있는데 크기는 그대로로 보이는 파일
    window.__gone = (b) => { const d = new Blob([], { type: b.type }); Object.defineProperty(d, 'size', { value: b.size }); return d; };
    const no = (E) => new E('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
    // 이 창(w)의 저장소를 끈다: 맺어 둔 연결은 죽고, 같은 창의 indexedDB 는 다시 열리지 않는다
    window.__kill = (w, tell) => {
      w.IDBFactory.prototype.open = function () { const r = { error: no(w.DOMException) }; setTimeout(() => r.onerror && r.onerror(), 0); return r; };
      w.IDBDatabase.prototype.transaction = function () { throw new w.DOMException('The database connection is closing.', 'InvalidStateError'); };
      if (tell) (w.__dbs || []).forEach((d) => { if (d.onclose) d.onclose(); });
    };
    const o = IDBFactory.prototype.open, tr = IDBDatabase.prototype.transaction; window.__dbs = [];
    IDBFactory.prototype.open = function () { const r = o.apply(this, arguments); r.addEventListener('success', () => window.__dbs.push(r.result)); return r; };
    IDBDatabase.prototype.transaction = function (s, m) { if (window.__dead && m === 'readwrite') throw new DOMException('closing', 'InvalidStateError'); return tr.apply(this, arguments); };
    const p = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (x) { if (window.__noPhoto && this.name === 'kv' && /^mq:/.test(x.key)) throw new DOMException('x', 'QuotaExceededError'); return p.apply(this, arguments); };
  });
  const draft = (id, o) => D.session17(id, 'm_a', now - 7200000, Object.assign({ status: 'draft', entries: [], tx: [], aiState: 'empty', summary: '', trainer: '' }, o));
  const photo = draft('s_p', { entries: [D.entry17('스쿼트', '하체', [[20, 10]])] });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at })], sessions: [draft('s_a'), draft('s_b'), draft('s_c'), photo], ledger: [D.added('m_a', 20, at)] });
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 4 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 4 }, () => ({ json: D.PLAN }));
  const hold = (ms) => page.evaluate((n) => { window.NG._t.Q.hold = n ? Date.now() + n : 0; }, ms);
  const put = (sid, n) => page.evaluate(([id, k]) => { const s = window.NG.M.session(id); window.NG._t.enqueue(id, new Blob([new Uint8Array(20000 + k)], { type: 'audio/mp4' }), { at: s.startAt + k * 60000, ms: 60000, act: 0.5, peak: 0.3, metered: 1 }); }, [sid, n]);
  const sizes = (from) => t.requests('stt').slice(from).map((r) => r.size);
  // 이 문서가 아닌 새 문서로 폰에 적힌 것을 읽는다
  const disk = async (store) => { const p = await t.ctx.newPage(); await p.goto(t.base + '/__blank'); const l = await p.evaluate((s) => new Promise((res, rej) => { const r = indexedDB.open('ngpt_db'); r.onerror = rej; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); res(g.result.map((x) => Object.assign({}, x, { blob: x.blob ? x.blob.size : 0 }))); }; }; }), store); await p.close(); return l; };

  step('저장해 둔 구간: 들고 있던 파일이 비었으면 저장소의 것을 보낸다');
  await t.go('#/home'); await hold(3600000); await put('s_a', 1); await put('s_a', 2);
  await t.until(async () => (await t.db('audio')).length === 2, 6000, '구간 둘이 폰에 저장됨'); let n = t.requests('stt').length;
  await page.evaluate(() => { const Q = window.NG._t.Q; Q.items.forEach((x) => { x.blob = window.__gone(x.blob); }); });
  await hold(0); await page.evaluate(() => window.NG._t.pump());
  await t.until(async () => (await t.s('s_a')).tx.length === 2, 12000, '글 둘'); let s = await t.s('s_a');
  eq([sizes(n), s.sttLost || 0, s.sttBad || 0, s.sttOk], [[20001, 20002], 0, 0, 2], '두 구간 모두 온전한 소리로 한 번씩만 갔다'); await t.until(async () => !(await t.db('audio')).length, 4000, '받아쓴 구간은 폰에서 지움');

  step('저장하기 전에 사라진 구간: 빈 것을 보내지 않고, 잃은 것으로 세어 알린다');
  await hold(3600000); await page.evaluate(() => { window.__dead = true; }); await put('s_b', 3);
  await t.wait(() => window.NG._t.Q.items.some((x) => x.sv === -1), null, 6000, '저장하지 못한 구간'); n = t.requests('stt').length;
  await page.evaluate(() => { const Q = window.NG._t.Q; Q.items[0].blob = window.__gone(Q.items[0].blob); });
  const look = () => page.evaluate(async () => { const T = window.NG._t; T.Q.hold = 0; T.Q.last = 0; T.Q.items.forEach((x) => { x.next = 0; }); await T.pump(); return T.Q.items.length; });
  // 저장소를 읽지 못하는 동안에는 거기에 있는지 알 수 없다: 몇 번을 보아도 잃었다고 하지 않는다
  await page.evaluate(() => { const B = window.NG.DB; B.__get = B.get; B.get = () => Promise.reject(new Error('저장소가 답하지 않습니다')); });
  for (let i = 0; i < 5; i++) await look();
  eq([await page.evaluate(() => window.NG._t.Q.items.length), (await t.s('s_b')).sttLost || 0], [1, 0], '저장소를 읽지 못하는 동안에는 그대로 둔다');
  await page.evaluate(() => { const B = window.NG.DB; B.get = B.__get; window.__dead = false; });
  await t.until(async () => (await look()) === 0, 9000, '구간을 놓음');
  eq([sizes(n), (await t.s('s_b')).sttLost], [[], 1], '빈 녹음은 보내지 않았고, 받아쓰지 못한 구간 하나로 셌다');
  await t.wait(() => !document.getElementById('store-bad') && !window.NG.storeBad(), null, 9000, '저장하지 못한다는 줄이 사라짐'); await t.go('#/home');
  ok(/녹음 일부가 지워진 수업 1개/.test(await t.text('#q-wait')), '첫 화면이 직접 적으라고 알린다', await t.text('#q-wait'));

  step('기다리던 사진: 빈 사진을 올리지 않는다. 저장소에도 없으면 다시 찍으라고 한다');
  block = true; await page.evaluate(async ([a, b]) => {
    const N = window.NG, s = N.M.session('s_p'), pic = (k) => new Blob([new Uint8Array(k)], { type: 'image/jpeg' }); s.entries[0].media = [a, b].map((k) => ({ k, t: 'p', at: Date.now() })); N.M.putSession(s);
    const f = N.DB.fresh; N.DB.fresh = async (st) => (await f(st)).map((r) => (r && /^mq:/.test(r.key) ? { key: r.key, val: Object.assign({}, r.val, { blob: window.__gone(r.val.blob) }) } : r)); window.__fresh = f;
    await N.Media.enqueue(a, pic(3001)); window.__noPhoto = true; await N.Media.enqueue(b, pic(3002));   // 두 번째 것은 저장되지 않는다
  }, [PH('one'), PH('two')]);
  await t.until(async () => (await disk('kv')).some((r) => r.key === 'mq:' + PH('one')), 5000, '사진 하나가 폰에 저장됨'); block = false;
  for (let i = 0; i < 4; i++) { await page.evaluate(() => window.NG.Media.flush()); await t.sleep(150); }
  s = await t.s('s_p'); eq([ups, s.entries[0].media.map((x) => [x.up || 0, x.bad || 0])], [[['one.jpg', 3001]], [[1, 0], [0, 1]]], '저장된 사진은 온전한 것이 올라갔고, 사라진 사진은 올렸다고 하지 않는다');
  ok(/올리지 못한 사진·영상이 있습니다\. 다시 찍어 주세요\./.test(await t.text('#toast-root')), '다시 찍으라고 알린다', await t.text('#toast-root')); await page.evaluate(() => { window.NG.DB.fresh = window.__fresh; window.__noPhoto = false; });

  step('받아쓰지 못해 들고 있던 말로 정리한 녹음');
  await t.go('#/review/s_c'); await page.evaluate(() => { window.NG.ui.recapBlob = { sid: 's_c', blob: window.__gone(new Blob([new Uint8Array(9000)], { type: 'audio/mp4' })) }; }); n = t.requests('stt').length;
  await t.act('recap').click(); await t.act('recapAgain').click(); await t.sheet(/방금 녹음이 폰에서 지워졌습니다\. 다시 눌러 말하거나 아래 칸에 글로 적어 주세요\./);
  eq([sizes(n), await t.act('recapAgain').count()], [[], 0], '빈 녹음을 보내지 않고, 다시 받아쓰기 단추도 없앤다'); await t.closeSheet();

  step('저장소가 이 문서에서는 다시 열리지 않는다: 새 문서의 것으로 이어서 저장한다');
  const frames = () => page.evaluate(() => Array.from(document.querySelectorAll('iframe')).map((f) => [f.hidden, !f.getAttribute('src')])), goal = async () => ((await disk('members'))[0] || {}).goal;
  const write = (g) => page.evaluate(async (x) => { const M = window.NG.M, m = M.member('m_a'); m.goal = x; const r = M.putMember(m); await (r && r.then ? r : 0); }, g);
  eq(await frames(), [], '평소에는 틀이 없다'); await page.evaluate(() => window.__kill(window, true)); await write('저장소가 꺼진 뒤');
  await t.until(async () => (await goal()) === '저장소가 꺼진 뒤', 9000, '꺼진 뒤에 고친 것이 폰에 남음'); eq(await frames(), [[true, true]], '보이지 않는 빈 틀 하나로 연다');
  await hold(3600000); await put('s_c', 5); await t.until(async () => (await disk('audio')).some((r) => r.sessionId === 's_c' && r.blob === 20005), 6000, '그 뒤에 녹음한 구간도 폰에 남음');
  await page.evaluate(() => window.__kill(document.querySelector('iframe').contentWindow, false)); await write('또 꺼진 뒤');   // 이번에는 끊겼다고 알리지도 않는다
  await t.until(async () => (await goal()) === '또 꺼진 뒤', 9000, '또 꺼져도 다시 저장됨'); eq([await frames(), await page.evaluate(() => [window.NG.DB.failing, window.NG.DB.memOnly])], [[[true, true]], [false, false]], '틀은 늘 하나이고, 임시 저장으로 넘어가지 않는다');
  n = t.requests('stt').length; await t.reload(); eq([await page.evaluate(() => window.NG.M.member('m_a').goal), await frames()], ['또 꺼진 뒤', []], '다시 열어도 그대로다');
  await t.until(async () => (await t.s('s_c')).tx.length === 1, 9000, '남은 구간도 받아씀'); eq([sizes(n), sizes(0).concat(ups.map((u) => u[1])).filter((x) => !x)], [[20005], []], '그 구간도 온전히 갔다. 빈 것을 보낸 적은 한 번도 없다');
});
