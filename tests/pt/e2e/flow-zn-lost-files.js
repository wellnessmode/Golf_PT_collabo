#!/usr/bin/env node
/* ZN) 앱이 뒤에 있는 동안 폰이 웹 엔진의 저장 프로세스를 끈 뒤(아이폰의 브라우저 앱): 들고 있던 파일은 오류도 없이 빈 것이 되고, 이 문서의 저장소는 앱을 다시 열 때까지 열리지 않는다.
 *     빈 녹음과 빈 사진을 보내지 않고 저장소의 것을 보낸다 · 저장하는 사이에 사라진 것은 따로 들고 있던 내용으로 되살린다 · 그것도 없으면 잃은 것으로 세고 알린다 ·
 *     저장하기 전에 앱이 닫혔으면 다시 열 때 알아낸다 · 저장소는 새 문서의 것으로 이어서 연다 */
'use strict';
const D = require('./data');
require('./lib').flow('zn-lost-files', '폰이 저장 프로세스를 끈 뒤', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, RID = 'e2eTestRid0123456789qrstuv', PH = (n) => 'ptm/e2eMediaTok00003/s_p/' + n + '.jpg';
  const ups = [], asked = [], PNG = Buffer.from(D.consent(4, at).sig.split(',')[1], 'base64'); let block = false;
  await t.ctx.route('**/ptm/**', (r) => {
    const w = r.request().method(), k = r.request().url().replace(/^.*\//, '');
    if (w === 'HEAD') { asked.push(k); return k === 'net.jpg' ? r.abort() : r.fulfill({ status: k === 'none.jpg' ? 404 : 200, body: '' }); }
    if (w !== 'PUT') return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); if (block) return r.abort(); ups.push([r.request().url().replace(/^.*\//, ''), (r.request().postDataBuffer() || Buffer.alloc(0)).length]); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  t.okNet.push(['/' + PH('one'), 'net'], ['/' + PH('net'), 'net'], ['/' + PH('none'), 404]);
  await t.ctx.addInitScript(() => {
    if (window !== window.top) return;
    // 읽으면 비어 있는데 크기는 그대로로 보이는 파일
    window.__gone = (b) => { const d = new Blob([], { type: b.type }); Object.defineProperty(d, 'size', { value: b.size }); return d; };
    const no = (E) => new E('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
    // 있던 자리에서 비게 만든다. 이런 파일은 저장소에도 들어가지 않는다. __cutIn = 저장소 이름 이면 거기에 넣는 사이에 그렇게 된다
    window.__vanish = (b) => { b.__v = 1; b.slice = () => new Blob([]); b.arrayBuffer = () => Promise.resolve(new ArrayBuffer(0)); return b; };
    // 이 창(w)의 저장소를 끈다: 맺어 둔 연결은 죽고, 같은 창의 indexedDB 는 다시 열리지 않는다
    window.__kill = (w, tell) => {
      w.IDBFactory.prototype.open = function () { const r = { error: no(w.DOMException) }; setTimeout(() => r.onerror && r.onerror(), 0); return r; };
      w.IDBDatabase.prototype.transaction = function () { throw new w.DOMException('The database connection is closing.', 'InvalidStateError'); };
      if (tell) (w.__dbs || []).forEach((d) => { if (d.onclose) d.onclose(); });
    };
    const o = IDBFactory.prototype.open, tr = IDBDatabase.prototype.transaction; window.__dbs = [];
    IDBFactory.prototype.open = function () { const r = o.apply(this, arguments); r.addEventListener('success', () => window.__dbs.push(r.result)); return r; };
    IDBDatabase.prototype.transaction = function (s, m) { if (window.__dead && m === 'readwrite') throw new DOMException('closing', 'InvalidStateError'); return tr.apply(this, arguments); };
    const p = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (x) {
      const b = x && (x.blob || (x.val && x.val.blob)); if (b && window.__cutIn === this.name) { window.__cutIn = ''; window.__vanish(b); } if (b && b.__v) throw no(DOMException);
      if (window.__noPhoto && this.name === 'kv' && /^mq:/.test(x.key)) throw new DOMException('x', 'QuotaExceededError'); return p.apply(this, arguments);
    };
  });
  const draft = (id, o) => D.session17(id, 'm_a', now - 7200000, Object.assign({ status: 'draft', entries: [], tx: [], aiState: 'empty', summary: '', trainer: '' }, o));
  const photo = draft('s_p', { entries: [D.entry17('스쿼트', '하체', [[20, 10]])] }), old = draft('s_q', { entries: [D.entry17('런지', '하체', [[20, 10]])] }); old.entries[0].media = ['srv', 'none', 'net'].map((n) => ({ k: PH(n), t: 'p', at: now - 7000000, up: 0 }));
  // 구간 번호는 셋인데 글은 하나뿐이고 폰에 남은 녹음도 없다: 저장하는 사이에 앱이 닫혔다. s_e 는 동의가 없어 일부러 지운 회원, s_f 는 보관 기간이 지난 수업
  const cut = { seq: 3, sttOk: 1 };
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at), rid: RID, ridSharedAt: at, ridUp: at }), D.member17('m_b', '이회원', {})], ledger: [D.added('m_a', 20, at)],
    sessions: [draft('s_a'), draft('s_b'), draft('s_c'), photo, old, draft('s_d', cut), Object.assign(draft('s_e', cut), { memberId: 'm_b' }), D.session17('s_f', 'm_a', now - 5 * D.DAY, Object.assign({ status: 'draft', entries: [], tx: [], aiState: 'empty', summary: '' }, cut))] });
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 4 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 4 }, () => ({ json: D.PLAN }));
  const hold = (ms) => page.evaluate((n) => { window.NG._t.Q.hold = n ? Date.now() + n : 0; }, ms);
  const put = (sid, n) => page.evaluate(([id, k]) => { const s = window.NG.M.session(id); window.NG._t.enqueue(id, new Blob([new Uint8Array(20000 + k)], { type: 'audio/mp4' }), { at: s.startAt + k * 60000, ms: 60000, act: 0.5, peak: 0.3, metered: 1 }); }, [sid, n]);
  const sizes = (from) => t.requests('stt').slice(from).map((r) => r.size);
  // 이 문서가 아닌 새 문서로 폰에 적힌 것을 읽는다
  const disk = async (store) => { const p = await t.ctx.newPage(); await p.goto(t.base + '/__blank'); const l = await p.evaluate((s) => new Promise((res, rej) => { const r = indexedDB.open('ngpt_db'); r.onerror = rej; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); res(g.result.map((x) => Object.assign({}, x, { blob: x.blob ? x.blob.size : 0 }))); }; }; }), store); await p.close(); return l; };

  step('앱을 열 때: 저장하는 사이에 닫혀 번호만 남은 구간과 사진을 알아낸다');
  await t.go('#/home');
  await t.until(async () => (await t.s('s_q')).entries[0].media.filter((x) => x.up || x.bad).length === 2, 6000, '사진 둘을 서버에 물어 적음');
  eq([await Promise.all(['s_d', 's_e', 's_f', 's_a'].map(async (id) => (await t.s(id)).sttLost || 0)), (await t.s('s_q')).entries[0].media.map((x) => [x.up || 0, x.bad || 0]), asked.sort()], [[2, 0, 0, 0], [[1, 0], [0, 1], [0, 0]], ['net.jpg', 'none.jpg', 'srv.jpg']],
    '사라진 두 구간을 잃은 것으로 센다(동의 없는 회원과 오래된 수업은 빼고). 서버에 있는 사진은 올린 것으로, 없는 사진은 실패로 적고, 알 수 없으면 그대로 둔다');
  ok(/녹음 일부가 지워진 수업 1개/.test(await t.text('#q-wait')), '첫 화면이 직접 적으라고 알린다', await t.text('#q-wait'));
  await t.reload(); await t.go('#/home'); await t.sleep(300); eq((await t.s('s_d')).sttLost, 2, '다시 열어도 또 세지 않는다');

  step('저장해 둔 구간: 들고 있던 파일이 비었으면 저장소의 것을 보낸다');
  await t.go('#/home'); await hold(3600000); await put('s_a', 1); await put('s_a', 2);
  await t.until(async () => (await t.db('audio')).length === 2, 6000, '구간 둘이 폰에 저장됨'); let n = t.requests('stt').length;
  await page.evaluate(() => { const Q = window.NG._t.Q; Q.items.forEach((x) => { x.blob = window.__gone(x.blob); }); });
  await hold(0); await page.evaluate(() => window.NG._t.pump());
  await t.until(async () => (await t.s('s_a')).tx.length === 2, 12000, '글 둘'); let s = await t.s('s_a');
  eq([sizes(n), s.sttLost || 0, s.sttBad || 0, s.sttOk], [[20001, 20002], 0, 0, 2], '두 구간 모두 온전한 소리로 한 번씩만 갔다'); await t.until(async () => !(await t.db('audio')).length, 4000, '받아쓴 구간은 폰에서 지움');

  step('저장하는 사이에 사라진 구간: 따로 들고 있던 내용으로 되살린다');
  await hold(3600000); await page.evaluate(() => { window.__cutIn = 'audio'; }); await put('s_b', 3);
  await t.until(async () => (await disk('audio')).some((r) => r.sessionId === 's_b' && r.blob === 20003), 4000, '되살린 구간이 바로 폰에 저장됨');   // 10초 뒤의 다시 저장을 기다리지 않는다
  eq(await page.evaluate(() => { const x = window.NG._t.Q.items[0]; return [x.sv, x.raw, window.NG.storeBad()]; }), [1, null, false], '저장된 뒤에는 따로 들고 있지 않는다');
  await page.evaluate(() => { window.__dead = true; }); await put('s_b', 4); await t.wait(() => window.NG._t.Q.items.some((x) => x.sv === -1), null, 6000, '저장하지 못한 구간');
  await page.evaluate(() => { window.NG._t.Q.items.filter((x) => x.sv === -1).forEach((x) => { x.blob = window.__gone(x.blob); }); }); n = t.requests('stt').length; await hold(0); await page.evaluate(() => window.NG._t.pump());
  await t.until(async () => (await t.s('s_b')).tx.length === 2, 12000, '두 구간의 글'); eq([sizes(n), (await t.s('s_b')).sttLost || 0], [[20003, 20004], 0], '저장소가 막힌 동안에도 온전한 소리가 갔다');

  step('그 내용마저 없는 구간: 빈 것을 보내지 않고, 잃은 것으로 세어 알린다');
  await hold(3600000); await put('s_b', 5);
  await t.wait(() => window.NG._t.Q.items.some((x) => x.sv === -1), null, 6000, '저장하지 못한 구간'); n = t.requests('stt').length;
  await page.evaluate(() => { const x = window.NG._t.Q.items[0]; x.blob = window.__gone(x.blob); x.raw = null; });
  const look = () => page.evaluate(async () => { const T = window.NG._t; T.Q.hold = 0; T.Q.last = 0; T.Q.items.forEach((x) => { x.next = 0; }); await T.pump(); return T.Q.items.length; });
  // 저장소를 읽지 못하는 동안에는 거기에 있는지 알 수 없다: 몇 번을 보아도 잃었다고 하지 않는다
  await page.evaluate(() => { const B = window.NG.DB; B.__get = B.get; B.get = () => Promise.reject(new Error('저장소가 답하지 않습니다')); });
  for (let i = 0; i < 5; i++) await look();
  eq([await page.evaluate(() => window.NG._t.Q.items.length), (await t.s('s_b')).sttLost || 0], [1, 0], '저장소를 읽지 못하는 동안에는 그대로 둔다');
  await page.evaluate(() => { const B = window.NG.DB; B.get = B.__get; window.__dead = false; });
  await t.until(async () => (await look()) === 0, 9000, '구간을 놓음');
  eq([sizes(n), (await t.s('s_b')).sttLost], [[], 1], '빈 녹음은 보내지 않았고, 받아쓰지 못한 구간 하나로 셌다');
  await t.wait(() => !document.getElementById('store-bad') && !window.NG.storeBad(), null, 9000, '저장하지 못한다는 줄이 사라짐'); await t.go('#/home');
  ok(/녹음 일부가 지워진 수업 2개/.test(await t.text('#q-wait')), '첫 화면의 수도 는다', await t.text('#q-wait'));

  step('줄만 남고 파일이 없는 구간: 뒤의 구간을 막지 않고, 여러 번 보고 나서 놓는다');
  await hold(3600000); await put('s_a', 6); await put('s_a', 7); await t.until(async () => (await disk('audio')).length === 2, 6000, '구간 둘이 폰에 저장됨'); n = t.requests('stt').length;
  await page.evaluate(() => { const B = window.NG.DB, x = window.NG._t.Q.items[0]; x.blob = window.__gone(x.blob); B.__get = B.get; B.get = (st, id) => B.__get(st, id).then((r) => (r && id === x.id ? Object.assign({}, r, { blob: window.__gone(r.blob) }) : r)); });
  await hold(0); await page.evaluate(() => window.NG._t.pump()); await t.until(async () => sizes(n).length === 1, 5000, '뒤의 구간'); await t.wait(() => !window.NG._t.Q.cur, null, 5000, '받아씀');
  eq([sizes(n), await page.evaluate(() => { const Q = window.NG._t.Q, w = Q.items[0].next - Date.now(); return [Q.items.length, w > 5000 && w < 15000]; })], [[20007], [1, true]], '읽지 못한 구간은 15초 뒤로 미루고, 뒤의 구간을 바로 보낸다');
  let see = 1, msg = []; while (await look()) { see++; msg.push(await page.evaluate(() => window.NG.S.sttErr)); }
  eq([see, Array.from(new Set(msg)), await page.evaluate(() => window.NG.S.sttErr), (await t.s('s_a')).sttLost, sizes(n)], [4, ['보관한 녹음 구간 하나를 읽지 못했습니다. 잠시 뒤 다시 해 봅니다.'], '', 1, [20007]], '네 번까지 다시 보고 다섯 번째에 놓는다. 읽지 못했다는 글도 함께 사라진다');
  await page.evaluate(() => { const B = window.NG.DB; B.get = B.__get; });

  step('기다리던 사진: 빈 사진을 올리지 않는다. 저장소에도 없으면 다시 찍으라고 한다');
  block = true; await page.evaluate(async ([a, b]) => {
    const N = window.NG, s = N.M.session('s_p'), pic = (k) => new Blob([new Uint8Array(k)], { type: 'image/jpeg' }); s.entries[0].media = [a, b].map((k) => ({ k, t: 'p', at: Date.now() })); N.M.putSession(s);
    const f = N.DB.fresh; N.DB.fresh = async (st) => (await f(st)).map((r) => (r && /^mq:/.test(r.key) ? { key: r.key, val: Object.assign({}, r.val, { blob: window.__gone(r.val.blob) }) } : r)); window.__fresh = f;
    await N.Media.enqueue(a, pic(3001)); window.__noPhoto = true; await N.Media.enqueue(b, pic(3002));   // 두 번째 것은 저장되지 않는다
  }, [PH('one'), PH('two')]);
  await t.until(async () => (await disk('kv')).some((r) => r.key === 'mq:' + PH('one')), 5000, '사진 하나가 폰에 저장됨'); block = false;
  const from = Date.now(); await page.evaluate(() => window.NG.Media.flush()); await t.until(async () => (await t.s('s_p')).entries[0].media[1].bad, 15000, '어디에도 없는 사진을 몇 초 간격으로 다시 봄'); const took = Date.now() - from; ok(took > 5000 && took < 12000, '한 번 보고 놓지 않되 10초 안팎에 알린다', took);
  s = await t.s('s_p'); eq([ups, s.entries[0].media.map((x) => [x.up || 0, x.bad || 0])], [[['one.jpg', 3001]], [[1, 0], [0, 1]]], '저장된 사진은 온전한 것이 올라갔고, 사라진 사진은 올렸다고 하지 않는다');
  ok(/올리지 못한 사진·영상이 있습니다\. 다시 찍어 주세요\./.test(await t.text('#toast-root')), '다시 찍으라고 알린다', await t.text('#toast-root')); await page.evaluate(() => { window.NG.DB.fresh = window.__fresh; window.__noPhoto = false; });
  await page.evaluate(async (k) => { const N = window.NG, s = N.M.session('s_p'); s.entries[0].media.push({ k, t: 'p', at: Date.now() }); await N.M.putSession(s); window.__cutIn = 'kv'; await N.Media.enqueue(k, new Blob([new Uint8Array(3003)], { type: 'image/jpeg' })); }, PH('three'));
  await t.until(async () => (await t.s('s_p')).entries[0].media[2].up, 6000, '넣는 사이에 사라진 사진'); eq([ups.slice(1), await page.evaluate(() => window.NG.storeBad())], [[['three.jpg', 3003]], false], '들고 있던 내용으로 다시 넣고 온전한 것을 올린다. 저장하지 못한다는 줄도 남지 않는다');
  // 올린 사진을 이 폰의 주소로 보이던 화면: 그 주소가 죽으면 저장 서버의 것으로 바꾼다
  const deadUrl = await page.evaluate((k) => { const u = window.NG.Media.local(k); URL.revokeObjectURL(u); return u; }, PH('one')); t.okNet.push([deadUrl, 'net']); await t.go('#/review/s_p');
  await t.wait((k) => Array.from(document.querySelectorAll('[data-k="' + k + '"] img')).some((x) => x.src.endsWith('/' + k) && x.naturalWidth > 0), PH('one'), 6000, '서버의 사진'); await t.act('mediaView', '[data-k="' + PH('one') + '"]').first().click();
  await t.wait((k) => { const x = document.querySelector('#sheet-root .mview'); return x && x.src.endsWith('/' + k) && x.naturalWidth > 0; }, PH('one'), 6000, '크게 본 사진'); await t.closeSheet();

  step('찍는 사이에 앞부분이 사라진 영상');
  eq(await page.evaluate(async () => {
    const Md = window.NG.Media, was = window.MediaRecorder, gum = navigator.mediaDevices.getUserMedia, one = (n) => new Blob([new Uint8Array(n)], { type: 'video/mp4' }); let parts;
    window.MediaRecorder = class { constructor(s, o) { this.mimeType = o.mimeType; this.state = 'inactive'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; parts.forEach((data) => this.ondataavailable({ data })); this.onstop(); } };
    navigator.mediaDevices.getUserMedia = async () => Object.assign(new MediaStream(), { getVideoTracks: () => [{ readyState: 'live', addEventListener: () => { } }] }); const shoot = async (l) => { parts = l; await Md.startCam(null); const p = Md.record(); Md.stopRecord(); return p.then((b) => b.size, (e) => e.message); };
    const o = [await shoot([one(3000), one(2000)]), await shoot([window.__gone(one(3000)), one(2000)])]; Md.stopCam(); window.MediaRecorder = was; navigator.mediaDevices.getUserMedia = gum; return o;
  }), [5000, '녹화한 영상의 일부가 폰에서 사라졌습니다. 다시 찍어 주세요.'], '온전하면 그대로 쓰고, 조각이 사라졌으면 올리지 않고 다시 찍으라고 한다');

  step('받아쓰지 못해 들고 있던 말로 정리한 녹음');
  await t.go('#/review/s_c'); await page.evaluate(() => { window.NG.ui.recapBlob = { sid: 's_c', blob: window.__gone(new Blob([new Uint8Array(9000)], { type: 'audio/mp4' })) }; }); n = t.requests('stt').length;
  await t.act('recap').click(); await t.act('recapAgain').click(); await t.sheet(/방금 녹음이 폰에서 지워졌습니다\. 다시 눌러 말하거나 아래 칸에 글로 적어 주세요\./);
  eq([sizes(n), await t.act('recapAgain').count()], [[], 0], '빈 녹음을 보내지 않고, 다시 받아쓰기 단추도 없앤다'); await t.closeSheet();
  await page.evaluate(async () => { const b = new Blob([new Uint8Array(9001)], { type: 'audio/mp4' }), h = window.NG.DB.hold(b); await new Promise((r) => setTimeout(r, 200)); window.NG.ui.recapBlob = { sid: 's_c', blob: window.__vanish(b), h }; });
  await t.act('recap').click(); await t.act('recapAgain').click(); await t.until(async () => sizes(n).length === 1, 5000, '되살린 말로 정리한 녹음'); eq(sizes(n), [9001], '따로 들고 있던 내용이 있으면 되살려 보낸다'); await t.sleep(300); await t.closeSheet(); n = t.requests('stt').length;
  eq([await page.evaluate(() => window.NG.AI.stt(window.__gone(new Blob([new Uint8Array(9002)], { type: 'audio/mp4' })), { eng: 'groq' }).then(() => 'sent', (e) => [e.message, e.net])), sizes(n)], [['녹음을 읽지 못해 보내지 않았습니다.', true], []], '보내기 바로 앞에서도 한 번 더 본다');

  step('저장소가 이 문서에서는 다시 열리지 않는다: 새 문서의 것으로 이어서 저장한다');
  const frames = () => page.evaluate(() => Array.from(document.querySelectorAll('iframe')).map((f) => [f.hidden, !f.getAttribute('src')])), goal = async () => ((await disk('members'))[0] || {}).goal;
  const write = (g) => page.evaluate(async (x) => { const M = window.NG.M, m = M.member('m_a'); m.goal = x; const r = M.putMember(m); await (r && r.then ? r : 0); }, g);
  eq(await frames(), [], '평소에는 틀이 없다'); await page.evaluate(() => window.__kill(window, true)); await write('저장소가 꺼진 뒤');
  await t.until(async () => (await goal()) === '저장소가 꺼진 뒤', 9000, '꺼진 뒤에 고친 것이 폰에 남음'); eq(await frames(), [[true, true]], '보이지 않는 빈 틀 하나로 연다');
  await hold(3600000); await put('s_c', 5); await t.until(async () => (await disk('audio')).some((r) => r.sessionId === 's_c' && r.blob === 20005), 6000, '그 뒤에 녹음한 구간도 폰에 남음');
  await page.evaluate(() => window.__kill(document.querySelector('iframe').contentWindow, false)); await write('또 꺼진 뒤');   // 이번에는 끊겼다고 알리지도 않는다
  await t.until(async () => (await goal()) === '또 꺼진 뒤', 9000, '또 꺼져도 다시 저장됨'); eq([await frames(), await page.evaluate(() => [window.NG.DB.failing, window.NG.DB.memOnly])], [[[true, true]], [false, false]], '틀은 늘 하나이고, 임시 저장으로 넘어가지 않는다');
  n = t.requests('stt').length; await t.reload(); eq([await page.evaluate(() => window.NG.M.member('m_a').goal), await frames()], ['또 꺼진 뒤', []], '다시 열어도 그대로다');
  await t.until(async () => (await t.s('s_c')).tx.length === 1, 9000, '남은 구간도 받아씀'); eq([sizes(n), (await t.s('s_c')).sttLost || 0, sizes(0).concat(ups.map((u) => u[1])).filter((x) => !x)], [[20005], 0, []], '그 구간도 온전히 갔고, 기다리던 것을 잃은 것으로 세지 않았다. 빈 것을 보낸 적은 한 번도 없다');
});
