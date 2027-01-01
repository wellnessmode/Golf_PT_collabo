#!/usr/bin/env node
/* M) 소리를 잃을 수 있는 길마다: 화면이 꺼질 때 바로 저장, 앱이 꺼졌다 열리면 저절로 이어 녹음, 저장이 안 되면 그대로 알림,
 *    막힌 구간은 뒤로, 3일 지난 녹음은 앱이 열려 있어도 파기, 잴 수 없는 소리는 조용한 것으로 보지 않음, 섞인 파일이면 열지 않음 */
'use strict';
const D = require('./data');
require('./lib').flow('m-record', '녹음이 비는 길 막기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  const now = Date.now(), at = now - 10 * D.DAY, bar = () => t.text('#recbar');
  t.secrets.texts = D.words(D.SEG1).concat(D.words(D.SEG2)); t.okNet.push(['/stt', 'net']);
  t.script.sttDefault = { text: '벤치프레스 60킬로 10회 3세트' };
  await t.ctx.addInitScript(() => {   // 저장소 연결이 죽은 폰, 화면이 꺼진 폰을 흉내 낸다
    const o = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (s, m) { if (window.__dead && m === 'readwrite') throw new DOMException('closing', 'InvalidStateError'); return o.apply(this, arguments); };
    window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
  });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });

  step('말로 기록하는 사이에 마이크가 바뀐다');
  const sid = await t.startLesson('m_a');
  await t.act('voice').click(); await t.act('voiceMic').click();
  await t.wait(() => window.NG.Rec.clipOn(), null, 5000, '말로 기록 시작'); await t.sleep(1600);
  await page.evaluate(() => window.NG.Rec.reset());
  await t.sheet(/녹음이 끊겨 여기까지만 받아썼습니다/, 9000);
  ok(!/말하는 중/.test(await t.text('#sheet-root')), '끊긴 뒤에는 말하는 중으로 보이지 않는다');
  await t.act('voiceMic').click(); await t.wait(() => window.NG.Rec.clipOn(), null, 5000, '한도까지 말하기'); await t.sleep(1600);
  await page.evaluate(() => { window.NG.ui.voice.end = true; window.NG.A.voiceMic(); }); await t.sheet(/한 번에 말할 수 있는 90초가 지나 여기까지만 받아썼습니다/, 9000);
  const n0 = t.requests('stt').length;
  await t.act('voiceMic').click(); await t.wait(() => window.NG.Rec.clipOn(), null, 5000, '다시 말하기는 새 녹음기로 돈다'); await t.sleep(700);
  await page.evaluate(() => { window.NG.Rec.clip.old = 1; const v = window.NG.ui.voice; window.NG.A.sheetClose(); return !v; });
  eq(await page.evaluate(() => [window.NG.Rec.clip, window.NG.Rec.isOn()]), [null, true], '창을 닫으면 남는 녹음이 없고 수업 녹음은 계속');

  step('화면이 꺼지는 순간 받은 데까지 저장된다');
  t.script.stt = [D.SEG1]; t.script.sttDefault = { text: '' };
  await t.segAge(10300);
  const seg = await page.evaluate(() => window.NG.Rec.segment().at), seq0 = (await t.s(sid)).seq;
  await page.evaluate(() => { window.NG.AI.__stt = window.NG.AI.stt; window.NG.AI.stt = () => { const e = new Error('끊김'); e.net = true; return Promise.reject(e); }; window.__hide(true); });
  await t.until(async () => (await t.db('audio')).some((r) => r.info && r.info.at === seg), 4000, '저장소에 들어간 구간');
  let s = await t.s(sid), dbs = (await t.db('sessions'))[0];
  ok(s.seq === seq0 + 1 && dbs.seq === s.seq && dbs.recAt > seg + 10000, '구간 번호와 어디까지 저장했는지도 바로 저장된다', [s.seq, dbs.seq, dbs.recAt - seg]);
  ok(await page.evaluate((a) => { const g = window.NG.Rec.segment(); return window.NG.Rec.isOn() && g.at > a && !window.NG.Rec.needTap(); }, seg), '화면이 꺼진 채로 녹음은 이어진다');

  step('앱이 꺼졌다가 홈 화면 아이콘으로 다시 열린다');
  await page.goto(t.base + '/__blank'); await t.sleep(5500);
  await page.goto(t.app, { waitUntil: 'load' });
  await t.wait(() => window.NG && window.NG.Rec && window.NG.Rec.isOn(), null, 15000, '아무것도 누르지 않아도 녹음이 이어짐');
  eq(await page.evaluate(() => location.hash), '#/lesson/' + sid, '수업 화면이 바로 열린다');
  s = await t.s(sid);
  ok(s.gapMs > 5000 && s.gapMs < 40000, '꺼져 있던 시간이 공백으로 남는다', s.gapMs);
  ok(/녹음 공백 00:\d\d/.test(await bar()), '녹음 줄에도 보인다', await bar());
  await t.wait((id) => (window.NG.M.session(id).tx || []).some((x) => /스쿼트/.test(x.t)), sid, 15000, '꺼지기 전 구간의 받아쓴 글');
  await t.until(async () => !(await t.db('audio')).length, 5000, '글이 저장된 뒤 녹음을 지움');

  step('첫 화면의 수업 칸은 녹음 상태를 그대로 말한다');
  await t.go('#/');
  ok(!/녹음 꺼짐|녹음이 꺼졌습니다/.test(await t.text('#lesson-now')), '녹음 중에는 평소대로');
  await page.evaluate(() => window.NG.Rec.stop());
  await t.wait(() => /녹음이 꺼졌습니다.*눌러서 이어가기/.test((document.querySelector('#lesson-now') || {}).textContent) && !document.querySelector('#lesson-now .pulse'), null, 5000, '녹음 꺼짐 표시');
  await t.shot('1-home-off');
  await page.evaluate((id) => { window.NG.ui.recTried[id] = false; }, sid);
  await page.locator('#lesson-now').click(); await t.wait(() => window.NG.Rec.isOn(), null, 8000, '눌러서 이어짐');

  step('폰에 저장하지 못한다 → 녹음 줄이 말하고, 되살아나면 스스로 저장한다');
  await t.until(async () => !(await t.db('audio')).length, 9000, '녹음을 껐다 켜며 끊긴 구간이 먼저 정리된다');   // 그 구간이 아직 받아쓰는 중이면 아래 “아직 저장되지 않았다”가 그 줄을 센다(WebKit 에서 가끔)
  await page.evaluate((id) => { const T = window.NG._t; T.Q.hold = Date.now() + 600000; window.__dead = true; return T.enqueue(id, new Blob([new Uint8Array(4000)], { type: 'audio/mp4' }), null); }, sid);
  await t.wait(() => /폰에 저장하지 못하고 있습니다\. 앱을 닫지 마세요\./.test(document.querySelector('#recbar').textContent), null, 5000, '저장 못 함 안내');
  await t.shot('2-store-bad');
  eq((await t.db('audio')).length, 0, '아직 저장되지 않았다');
  // 저장이 안 되는 채로 받아쓰기가 끝난다: 글이 저장될 때까지 안내가 남는다
  t.script.stt = [D.SEG2];
  await page.evaluate(() => { const T = window.NG._t; T.Q.hold = 0; T.Q.last = 0; return T.pump(); });
  ok(/폰에 저장하지 못하고/.test(await bar()) && (await t.s(sid)).tx.some((x) => /런지/.test(x.t)), '글은 화면에 있지만 저장되지 않았다고 계속 말한다', await bar());
  ok(!(await t.db('sessions'))[0].tx.some((x) => /런지/.test(x.t)), '저장소에는 없다');
  await page.evaluate(() => { window.__dead = false; });
  await t.wait(() => !/폰에 저장하지 못하고/.test(document.querySelector('#recbar').textContent), null, 14000, '안내가 사라짐');
  ok((await t.db('sessions'))[0].tx.some((x) => /런지/.test(x.t)) && !(await t.db('audio')).length, '글이 저장됐고 남은 녹음은 없다');

  step('한 구간이 거듭 실패해도 뒤 구간은 간다 · 3일 지난 녹음은 열린 채로도 파기');
  const q = await page.evaluate(async (id) => {
    const N = window.NG, T = N._t, Q = T.Q, mk = (n) => new Blob([new Uint8Array(4000 + n)], { type: 'audio/mp4' }), sent = [], real = N.AI.stt, tries = N.M.session(id).sttLost || 0;
    N.AI.stt = async (b) => { sent.push(b.size); if (b.size === 4001) { const e = new Error('Failed to fetch'); e.net = true; throw e; } return { text: '하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열', turns: null, engine: 'x', dur: 0, v: 2 }; };
    Q.hold = Date.now() + 600000;
    for (const n of [1, 2, 3]) await T.enqueue(id, mk(n), null);
    const round = async () => { Q.hold = 0; Q.last = 0; await T.pump(); };
    for (let i = 0; i < 6; i++) await round();
    const left = Q.items.map((x) => [x.blob.size, x.net, x.next > Date.now()]);
    const it = Q.items[0]; it.next = 0; it.at = Date.now() - 3 * 86400000 - 1000;
    // 보내는 중인 구간은 3일이 지났어도 그대로 두고, 돌아온 뒤에 지운다
    let go; N.AI.stt = () => new Promise((_, no) => { go = () => { const e = new Error('x'); e.net = true; no(e); }; });
    it.at += 5000; const p = round(); await new Promise((r) => setTimeout(r, 200)); it.at -= 5000; await T.pump(); const cur = Q.cur === it; go(); await p; const back = Q.items.length; await T.pump(); await new Promise((r) => setTimeout(r, 300));
    N.AI.stt = real; Q.hold = 0;
    return { sent, left, cur, back, end: Q.items.length, rows: (await N.DB.all('audio')).length, lost: (N.M.session(id).sttLost || 0) - tries };
  }, sid);
  eq([q.sent, q.left], [[4001, 4001, 4001, 4002, 4003], [[4001, 3, true]]], '세 번 실패한 구간은 뒤로 돌고 버리지는 않는다');
  eq([q.cur, q.back, q.end, q.rows, q.lost], [true, 1, 0, 0, 1], '3일이 지나면 지우고 개수를 남긴다. 보내는 중에는 건드리지 않는다');

  step('소리 크기를 잴 수 없으면 조용한 것으로 보지 않는다');
  await page.evaluate((id) => { const N = window.NG, x = N.M.session(id); N.Rec.__h = N.Rec.heard; N.Rec.heard = () => 0; window.__beep = 0; const b = N.Rec.beep; N.Rec.beep = function (n) { window.__beep++; return b.call(N.Rec, n); }; x.txAt = Date.now(); x.startAt = Date.now() - 50 * 60000 - 500; }, sid);
  await t.wait((id) => window.NG.M.session(id).extraMin > 0, sid, 5000, '수업이 이어짐');
  eq([await page.evaluate(() => window.NG.Rec.isOn()), await t.sheetTitle()], [true, ''], '자동 종료 안내 없이 계속 녹음한다');
  await page.evaluate((id) => { const x = window.NG.M.session(id); x.txAt = Date.now() - 400000; x.extraMin = 0; x.startAt = Date.now() - 50 * 60000 - 500; window.__beep = 0; }, sid);
  await t.sheet(/초 뒤 자동으로 종료합니다/, 4000);
  ok(await page.evaluate(() => window.__beep) === 1, '받아쓴 말도 없으면 안내가 뜨고 소리로 한 번 알린다', await page.evaluate(() => window.__beep));
  await t.act('extend').click();

  step('마이크 고르기의 자동 설명');
  await t.act('micSheet').click(); await t.sheet(/꽂힌 무선 마이크를 찾으면 그쪽으로, 없으면 폰 마이크로 녹음합니다/, 6000); await t.closeSheet();

  step('옛 판 파일이 섞이면 한 번 다시 읽어 보고, 그래도 섞여 있으면 열지 않는다');
  let loads = 0; const re = /\/js\/logic\.js/;
  await t.ctx.route(re, async (route) => { loads++; const r = await route.fetch(); await route.fulfill({ response: r, body: await r.text() + '\nNG.L.turnsText = undefined;' }); });
  await page.reload({ waitUntil: 'load' });
  await t.wait(() => /새 버전을 다 받지 못했습니다/.test((document.querySelector('#app') || {}).textContent), null, 10000, '안내');
  eq([loads, await page.evaluate(() => window.NG.S.ready)], [2, false], '두 번 읽고 멈췄고, 자료는 건드리지 않았다'); await t.shot('3-mixed');
  await t.ctx.unroute(re); await t.act('bootAgain').click();
  await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && window.NG.Rec.isOn(), null, 15000, '온전히 받으면 수업 녹음까지 이어짐');
  ok(n0 > 0 && !(await t.s(sid)).confirm, '수업은 아직 진행 중');
});
