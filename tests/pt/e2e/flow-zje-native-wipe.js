#!/usr/bin/env node
/* ZJE) 설치형 앱: 폰이 자료를 지우는 일이 다른 일과 겹쳤을 때. 저장도 되지 않는 중 · 다른 수업 중에 지우고 거둔 것 · 잇단 수업 · 사본에 없는 수업의 녹음 ·
 *      받아쓰기를 기다리던 녹음과 올리지 못한 사진 · 되살리다 닫음 · 사본 하나가 깨짐 · 연결 값 */
'use strict';
require('./lib').flow('zje-native-wipe', '설치형 앱: 자료가 지워지는 일이 다른 일과 겹칠 때', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, x = await require('./keep-lib')(t), { D, phone, at, MIN, mem, rows, has, card, soon } = x, seen = async () => { if (await card()) await t.act('keptOk').click(); };
  const sb = D.session17('s_b', 'm_b', at + D.DAY, { summary: '이회원 수업' }), sd = D.session17('s_d', 'm_a', at + 2 * D.DAY, { status: 'draft', summary: '잘못 만든 수업' }); sb.confirm = Object.assign(D.auto(sb, 5), { led: 1 }); t.secrets.names.push('최회원', '박회원');
  await x.seed({ members: [mem('m_a', '김회원'), mem('m_b', '이회원'), mem('m_c', '박회원'), mem('m_e', '최회원', { rid: 'rrrrrrrrrrrrrrrrrrrrrr' })], sessions: [x.s1, sb, sd], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 10, at), D.usedBy(x.s1), D.usedBy(sb)] });
  await soon(); await page.evaluate(() => window.NG.DB.kvSet('crm', { url: 'https://crm.example', key: 'test-only' })); await soon(21000);

  step('저장이 되지 않는 동안 저장소까지 지워졌다: 좋은 사본을 빈 자료로 덮지 않고, 그 뒤에 고친 것도 사본에 담는다');
  const full = (on) => page.evaluate((f) => { const P = IDBDatabase.prototype; P._tx = P._tx || P.transaction; P.transaction = f ? function (s, m) { if (m === 'readwrite') throw new DOMException('시험', 'QuotaExceededError'); return P._tx.apply(this, arguments); } : P._tx; }, on);
  await full(true); await x.wipe(); await t.sleep(200); await page.evaluate(() => { const m = window.NG.M.member('m_a'); m.goal = '계단을 편하게'; window.NG.M.putMember(m); }); for (let i = 0; i < 4; i++) { await soon(31000); await t.sleep(60); }
  let a = await x.all(); eq([await has('members'), await has('sessions'), Object.keys(a.ledger).length, a.members.m_a.goal, (await x.copy('more')).kv.some((r) => r.key === 'crm')], [['m_a', 'm_b', 'm_c', 'm_e'], ['s_1', 's_b', 's_d'], 5, '계단을 편하게', true], '사본에 모두 있다');
  await x.dead(); eq([await rows('members'), await rows('sessions'), (await rows('ledger')).length, await page.evaluate(() => window.NG.M.member('m_a').goal)], [['m_a', 'm_b', 'm_c', 'm_e'], ['s_1', 's_b', 's_d'], 5, '계단을 편하게'], '닫았다 열면 모두 있다'); await seen();

  step('다른 회원의 수업 중에 지운 회원·지운 수업·되돌린 차감·거둔 동의·끈 주소는 되살아나지 않는다. 폰이 꽉 차 사본을 두지 못했어도 그렇다');
  for (const room of [true, false]) {
    if (!room) { await page.evaluate(([m, s, l]) => { const M = window.NG.M; M.putMember(m); return Promise.all([window.NG.DB.put('sessions', s), window.NG.DB.put('ledger', l)]).then(() => M.load()); }, [mem('m_c', '박회원'), sd, D.usedBy(sb)]); await page.evaluate(([c]) => { const m = window.NG.M.member('m_e'), s = window.NG.M.session('s_b'); m.consent = c.consent; m.rid = 'rrrrrrrrrrrrrrrrrrrrrr'; s.confirm = c.confirm; window.NG.M.putMember(m); window.NG.M.putSession(s); }, [{ consent: D.consent(5, at), confirm: sb.confirm }]); await soon(); await soon(61000); }
    const sid = await t.startLesson('m_a'); await phone.jump(5 * MIN); await phone.drain(sid); await soon(); await phone.fail('keep', room ? '' : 'disk');
    await page.evaluate(async () => { const M = window.NG.M; await M.deleteMember('m_c'); M.unconfirm(M.session('s_b')); await M.deleteSession('s_d'); M.withdraw(M.member('m_e')); const m = M.member('m_e'); delete m.rid; M.putMember(m); }); await soon();
    await x.off(); await x.wipe(); await phone.reopen(MIN, () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__phone')); d.fail = {}; localStorage.setItem('__phone', JSON.stringify(d)); }));
    eq(await page.evaluate(() => { const M = window.NG.M, e = M.member('m_e'); return [window.NG.S.members.map((m) => m.id).sort(), M.pack('m_b').remain, !!M.session('s_b').confirm, !!M.session('s_d'), !!e.consent, M.recOk(e), !!e.rid]; }), [['m_a', 'm_b', 'm_e'], room ? 20 : 19, !room, false, false, false, false], room ? '사본을 둘 수 있을 때' : '사본을 두지 못할 때(되돌린 확인은 사본의 것으로 돌아가되, 확인과 차감이 서로 맞는다)');
    await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.drain(sid); ok((await t.s(sid)).tx.length >= 2, '하고 있던 수업은 이어진다'); await page.evaluate(() => window.NG.A.cancelLesson()); await t.sheet(/이 수업의 기록과 녹음을 지웁니다/); await page.locator('#sheet-root button', { hasText: '수업 취소' }).last().click(); await t.wait(() => !window.NG.M.live(), null, 9000, '수업 취소'); await t.go('#/'); await seen();
  }

  step('앞 수업을 확정하자마자 다음 수업을 시작했고, 다음 수업 중에 지워졌다: 앞 수업도 그대로 남는다');
  const a1 = await t.startLesson('m_a'); await phone.jump(5 * MIN); await phone.drain(a1); await t.endLesson(); await phone.drain(a1); await t.waitAi(a1, 'ok'); await page.evaluate((id) => { const M = window.NG.M, s = M.session(id); s.coaching = '무릎이 안쪽으로 모이지 않게'; M.putSession(s); M.confirm(s, 'trainer', null); }, a1);
  const b1 = await t.startLesson('m_b'); await soon(); await phone.jump(5 * MIN); await phone.drain(b1); await soon(21000); await x.off(); await x.wipe(); await phone.reopen(MIN); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음');
  eq(await page.evaluate(([p, q]) => { const M = window.NG.M, s = M.session(p); return [!!s && !!s.confirm, s && s.coaching, s && s.tx.length > 0, M.pack('m_a').remain, M.session(q).status]; }, [a1, b1]), [true, '무릎이 안쪽으로 모이지 않게', true, 18, 'live'], '앞 수업의 확인·글·차감과 하고 있는 수업');
  await phone.drain(b1); await t.endLesson(); await phone.drain(b1); await t.waitAi(b1, 'ok'); await t.go('#/'); await seen(); await soon(21000);

  step('사본에 들지 못한 수업이다: 폰에 남은 그 녹음을 지우지 않는다');
  await phone.fail('keep', 'disk'); const c1 = await t.startLesson('m_a'); await phone.jump(9 * MIN); await soon(); ok(!(await has('sessions')).includes(c1), '(사본을 두지 못했다)'); await phone.fail('keep', ''); await x.off(); await x.wipe(); await phone.reopen(10000); await t.go('#/'); await t.sleep(1200);
  let r = await phone.rec(c1); eq([!!r, r && r.on, (await rows('sessions')).includes(c1)], [true, false, false], '녹음은 폰에 남고, 더 녹음하지는 않는다'); ok(/사본에도 없던 수업 1건/.test(await card()), '없어진 수업을 말한다', await card()); await seen();
  await phone.reopen(4 * D.DAY); await t.until(async () => !(await phone.rec(c1)), 6000, '3일이 지나면 폰에서 지운다');

  step('받아쓰기를 기다리던 녹음이 함께 지워졌다: 받아쓰지 못한 구간으로 세고 첫 화면이 말한다');
  t.okNet.push(['/stt', 503]); const d1 = await t.startLesson('m_a'); await phone.jump(35000); await phone.drain(d1); t.script.sttDefault = { status: 503 }; await phone.jump(10 * MIN); await t.until(async () => (await t.db('audio')).length >= 3, 15000, '구간이 쌓임'); await soon(21000);
  const w = (await t.db('audio')).length; await x.off(); await x.wipe(); t.script.sttDefault = { text: t.secrets.texts[0] }; await phone.reopen(1000); await t.go('#/'); eq([(await t.s(d1)).sttLost, (await t.s(d1)).tx.length], [w, 1], '잃은 구간을 센다'); ok(new RegExp('받아쓰기를 기다리던 녹음 ' + w + '구간은 되살리지 못했습니다').test(await card()), '첫 화면이 말한다', await card()); await t.shot('1-lost'); await seen();
  await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.jump(4 * MIN); await phone.drain(d1); await t.go('#/lesson/' + d1); await t.endLesson(); await phone.drain(d1); await t.waitAi(d1, 'ok'); ok(new RegExp('받아쓰지 못한 구간').test(await t.text('#app')), '일지 화면에도 보인다'); await t.go('#/'); await soon(21000);

  step('앱을 켜 둔 동안 지워졌다: 받아쓰기를 기다리던 녹음은 이 창이 들고 있던 것을 다시 담아, 닫았다 열어도 끝까지 받아쓴다');
  const e1 = await t.startLesson('m_a'); await phone.jump(35000); await phone.drain(e1); t.script.sttDefault = { status: 503 }; await phone.jump(10 * MIN); await t.until(async () => (await t.db('audio')).length >= 3, 15000, '구간이 쌓임'); const q1 = (await t.db('audio')).map((r) => r.id).sort();
  await x.wipe(); await t.sleep(200); await soon(31000); await t.until(async () => (await t.db('audio')).length >= q1.length, 5000, '다시 담음'); ok(q1.every((id) => a1 && id), '(기다리던 것이 있었다)', q1); const q2 = (await t.db('audio')).map((r) => r.id); ok(q1.every((id) => q2.includes(id)), '기다리던 녹음이 저장소에 다시 있다', [q1, q2]);
  await x.off(); t.script.sttDefault = { text: t.secrets.texts[0] }; await phone.reopen(1000); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.drain(e1); await t.go('#/lesson/' + e1); await t.endLesson(); await phone.drain(e1); await t.waitAi(e1, 'ok'); let z = await t.s(e1);
  eq([z.sttLost || 0, z.tx.length, z.gapMs || 0], [0, z.seq, 0], '잃은 구간 없이 모두 글이 됐다'); await t.go('#/'); await seen(); await soon(21000);

  step('올리지 못한 사진이 함께 지워졌다: 언제까지나 “올리는 중”이라고 하지 않는다');
  await t.ctx.route('**/ptm/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(D.consent(5, at).sig.split(',')[1], 'base64') }));   // 사진 칸이 저장 서버에서 그림을 찾는다
  const k = 'ptm/aaaaaaaabbbbbbbb/s_1/e_1_abc123.jpg'; await page.evaluate(async (key) => { const M = window.NG.M, s = M.session('s_1'); Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); await window.NG.DB.kvSet('mq:' + key, { k: key, blob: new Blob([new Uint8Array(5000)], { type: 'image/jpeg' }), at: Date.now() }); s.status = 'draft'; s.entries = [{ id: 'e_1', name: '스쿼트', part: '하체', src: 'manual', sets: [{ kg: 20, reps: 12 }], media: [{ k: key, t: 'p', at: Date.now(), up: 0 }] }]; await M.putSession(s); }, k); await soon();
  await x.dead(); ok(/올리지 못한 사진·영상 1개는 되살리지 못했습니다/.test(await card()) && /다시 찍어 주세요/.test(await card()), '첫 화면이 말한다', await card()); await seen(); await t.go('#/review/s_1'); await page.waitForSelector('.mst'); eq(await page.$$eval('.mst', (l) => l.map((e) => e.textContent)), ['실패'], '사진 자리에 실패라고 보인다'); await t.go('#/');

  step('되살리는 데 오래 걸린다: 닫지 말라고 알린다. 그래도 닫으면 다음에 켤 때 이어서 넣는다');
  await soon(11 * MIN); const many = await rows('members'), ses = await rows('sessions'), led = await rows('ledger'); await x.off(); await x.wipe();
  await t.ctx.addInitScript({ content: '(function () { var ms = Number(localStorage.getItem("__slow") || 0); if (!ms || !window.IDBObjectStore) return; var P = IDBObjectStore.prototype, put = P.put; P.put = function (v) { if (this.name === "sessions") throw new DOMException("시험", "AbortError"); return put.apply(this, arguments); }; })();' }); await page.evaluate(() => localStorage.setItem('__slow', '1'));
  await page.goto(t.app, { waitUntil: 'load' }); await t.wait(() => /자료를 되살리는 중입니다. 앱을 닫지 마세요/.test(document.body.textContent) || /자료를 되살리지 못했습니다/.test(document.body.textContent), null, 15000, '알리는 글'); await t.sleep(700); await x.off(); await page.evaluate(() => localStorage.removeItem('__slow')); await phone.reopen(1000); await t.go('#/');
  eq([await rows('members'), await rows('sessions'), await rows('ledger')], [many, ses, led], '이어서 모두 넣었다'); ok(/되살렸습니다/.test(await card()), '되살렸다고 말한다', await card()); await seen();

  step('작은 사본 하나가 깨졌다: 큰 사본으로 되살리고, 최근 것이 빠졌을 수 있다고 말한다');
  await soon(11 * MIN); await page.evaluate(() => window.NG._t.kp()._kp().full = 2); await page.evaluate(() => window.NG.M.putMember(window.NG.M.member('m_b'))); await soon(11 * MIN); await x.off(); await page.evaluate(() => { const v = localStorage.getItem('__keep:more'); localStorage.setItem('__keep:more', v.slice(0, -40)); }); await x.wipe(); await phone.reopen(0); await t.go('#/');
  eq([await rows('members'), await rows('sessions')], [many, ses], '큰 사본에 있던 것이 모두 돌아왔다'); ok(/마지막에 바뀐 것만 따로 둔 사본은 읽지 못했습니다/.test(await card()), '첫 화면이 말한다', await card()); await t.shot('2-half'); await seen(); await soon();

  step('켜자마자 지워졌고 그때 사본이 한 번 읽히지 않았다: 연결 값(CRM)이 없어지지 않는다');
  eq(await page.evaluate(() => window.NG.DB.kvGet('crm').then((v) => v && v.url)), 'https://crm.example', '(그대로 있다)'); await t.reload(); await phone.fail('kept', 'err', 2); await x.wipe(); await soon(31000); await phone.fail('kept', ''); for (let i = 0; i < 3; i++) await soon(31000);
  eq(await page.evaluate(() => window.NG.DB.kvGet('crm').then((v) => v && v.url)), 'https://crm.example', '저장소에 다시 들어갔다'); ok((await x.copy('more')).kv.some((q) => q.key === 'crm'), '사본에도 있다'); eq([await rows('members'), await phone.bug()], [many, ''], '회원도 그대로다');
});
