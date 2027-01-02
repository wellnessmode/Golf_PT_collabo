#!/usr/bin/env node
/* ZJA) 설치형 앱(갤럭시): 소리를 잃거나 두 번 받아쓸 수 있는 길마다.
 *      전화 · 다른 앱이 마이크를 씀 · 마이크 사용 꺼짐 · 폰이 앱을 통째로 끔 · 저장소에 넣지 못함 · 저장하고 지우기 전에 앱이 꺼짐 · 수업 취소 · 동의 철회 · 지난 수업에 남은 소리 */
'use strict';
const D = require('./data');
require('./lib').flow('zja-native-lost', '설치형 앱: 끊긴 녹음과 남은 소리', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 10 * D.DAY, bar = () => t.text('#recbar'), SEC = 16000, ONAIR = /REC|녹음 중/;   // ONAIR: 녹음 줄의 표시(판에 따라 "REC" 또는 "녹음 중")
  const phone = await require('./native-mock').install(t, { os: 'android' });
  await t.ctx.addInitScript(() => {   // 저장소에 쓰지 못하는 폰
    const o = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (s, m) { if (window.__dead && m === 'readwrite') throw new DOMException('closing', 'InvalidStateError'); return o.apply(this, arguments); };
  });
  const hold = (ms) => page.evaluate((n) => { window.NG._t.Q.hold = n ? Date.now() + n : 0; }, ms);
  const joined = (l) => l.every((x, i) => i === 0 ? x.off === 0 : x.off === l[i - 1].off + l[i - 1].len);
  const barHas = (re, ms) => t.wait((s) => new RegExp(s).test((document.querySelector('#recbar') || {}).textContent), re.source, ms || 9000, '녹음 줄 "' + re.source + '"');
  const halted = () => page.evaluate(() => document.body.classList.contains('halted')), freed = async (sid) => ((await phone.rec(sid)) || {}).freed || 0;
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 6 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 6 }, () => ({ json: D.PLAN }));
  const mem = (id, name) => D.member17(id, name, { consent: D.consent(4, at) });
  const no = D.member17('m_c', '박회원', { consent: Object.assign(D.consent(4, at), { rec: false }) });
  await t.seed({ settings: D.SETTINGS17, members: [mem('m_a', '김회원'), mem('m_b', '이회원'), no], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)],
    sessions: [D.session17('s_old', 'm_a', now - 7200000, { status: 'draft', aiState: 'ok', summary: '지난 수업', tx: [{ q: 1, t: '앞서 받아쓴 글입니다.', at: 0, dur: 30000 }], seq: 1 }), D.session17('s_no', 'm_c', now - 10800000, { status: 'draft', aiState: 'ok' })] });

  step('전화가 왔다: 까닭을 말하고, 끝나면 이어진다');
  const sid = await t.startLesson('m_a'); await phone.jump(70000); await phone.cut('call', 0, 40000);
  await barHas(/녹음이 멈췄습니다통화 중입니다\. 통화가 끝나면 이어집니다\./); await t.sleep(1600);   // 3초 넘게 끊겼을 때만 다시 이어졌다고 알린다(BORDER_MS). 화면은 그보다 먼저 바뀐다
  ok(/녹음이 멈췄습니다/.test(await bar()) && !ONAIR.test(await bar()) && !(await page.locator('#recbar [data-act="recHeal"]').count()) && !/화면을 꺼도/.test(await bar()), '멈춘 동안에는 녹음 중으로 보이지 않고, 누를 것이 없다', await bar()); ok(await halted(), '화면 전체가 주황이다'); await t.shot('1-call');
  await t.go('#/'); ok(!(await halted()) && /통화 중이라 녹음이 멈췄습니다/.test(await t.text('#lesson-now')), '첫 화면의 수업 칸도 까닭을 말한다', await t.text('#lesson-now')); await t.go('#/lesson/' + sid);
  await phone.jump(41000); await barHas(ONAIR); ok(!(await halted()), '이어지면 평소 모습이다');
  ok(/녹음이 다시 이어집니다\./.test(await page.evaluate(() => document.body.textContent)) && /녹음 공백 00:4\d/.test(await bar()), '다시 이어졌다고 알리고, 비어 있던 시간을 보인다', await bar());
  await phone.drain(sid); let l = await phone.sent(sid), r = await phone.rec(sid); const back = r.marks.filter((m) => m.k === 'back')[0].o;
  ok(joined(l) && l.some((x) => x.off + x.len === back), '끊긴 자리에서 구간을 나눴다(한 구간이 통화를 사이에 두지 않는다)', [l.map((x) => [x.off, x.len]), back]);

  step('다른 앱이 마이크를 쓴다: 저절로 이어지지 않으면 눌러서 잇는다');
  await phone.cut('busy', 0, 0); await barHas(/녹음이 멈췄습니다다른 앱이 마이크를 쓰고 있습니다\. 그 앱을 닫아 주세요\./); await phone.jump(16000);
  await t.act('recHeal').waitFor({ timeout: 5000 }); ok(/눌러서 이어가기/.test(await bar()), '15초 뒤에는 누르는 단추가 나온다', await bar());
  await page.evaluate(() => { const c = window.__phone.d.cuts; c[c.length - 1].heal = true; }); await phone.jump(3000);
  await t.act('recHeal').click(); await barHas(ONAIR); ok(!(await page.locator('#recbar [data-act="recHeal"]').count()), '이어졌다');

  step('마이크 사용이 꺼졌다: 폰 설정으로 보낸다. 켜고 돌아오면 이어진다');
  await phone.set('perm', 'no'); await phone.cut('perm', 0, 0); await phone.jump(4000); await barHas(/눌러서 폰 설정 열기/); await t.shot('2-perm');
  await t.act('recHeal').click(); await t.until(async () => (await phone.out()).some((x) => x.m === 'settings' && x.what === 'app'), 3000, '폰 설정');
  await phone.hide(true); await phone.set('perm', 'ok'); await page.evaluate(() => { const c = window.__phone.d.cuts; c[c.length - 1].heal = true; }); await phone.jump(6000); await phone.hide(false); await barHas(ONAIR); await phone.drain(sid);
  // 이 앱의 허용은 켜져 있는데 막혔다: 폰 전체의 마이크 스위치다(이 앱의 설정으로 보내지 않는다)
  await phone.cut('perm', 0, 0); await phone.jump(4000); await barHas(/녹음이 멈췄습니다폰 전체의 마이크가 꺼져 있습니다\. 화면 맨 위를 쓸어내려 마이크를 켜 주세요\./); await t.shot('2-switch'); await phone.back(); await barHas(ONAIR);

  step('다른 화면이나 수업 화면의 아래쪽을 보던 중에 끊겼다 깨어났다');
  const note = () => t.text('#toast-root'), wipe = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });
  await t.go('#/member/m_b'); await wipe(); await phone.hide(true); await phone.cut('perm', 0, 0); await phone.jump(40000); await phone.hide(false);
  await t.wait(() => /녹음이 멈췄습니다/.test(document.querySelector('#toast-root').textContent), null, 6000, '알림'); await t.sleep(4000); ok(/녹음이 멈췄습니다/.test(await note()), '까닭을 다시 알아낸 뒤에도 알림이 남아 있다', await note());
  await t.go('#/lesson/' + sid); await phone.back(); await barHas(ONAIR); await wipe(); await page.evaluate(() => window.scrollTo(0, 99999)); await phone.hide(true); await phone.cut('call', 0, 0); await phone.jump(40000); await phone.hide(false);
  await t.wait(() => document.body.classList.contains('halted') && window.scrollY === 0, null, 6000, '맨 위의 주황 화면'); await t.sleep(600); ok(!/녹음이 멈췄습니다/.test(await note()), '화면이 말하므로 알림이 겹치지 않는다', await note()); await phone.back(); await barHas(ONAIR); await phone.drain(sid);

  step('저장소에 넣지 못한다: 폰의 소리를 지우지 않는다');
  // 자료의 사본도 두지 못하는 때다(사본에 그 글이 들어 있으면 다시 받지 않고 사본의 것을 쓴다: ZJO)
  const f0 = await freed(sid); let n0 = (await t.s(sid)).tx.length; await phone.fail('keep', 'disk');
  await page.evaluate(() => { window.__dead = true; }); await phone.jump(181000);
  await barHas(/폰에 저장하지 못하고 있습니다/); await t.wait(([id, n]) => window.NG.M.session(id).tx.length > n, [sid, n0], 9000, '받아쓰기는 메모리의 것으로 한다');
  await t.sleep(1200); eq(await freed(sid), f0, '글도 녹음도 저장되지 않은 동안에는 폰에 지우라고 하지 않는다');
  step('그대로 앱이 꺼졌다 다시 열린다: 폰에 남은 소리로 다시 받는다');
  await phone.reopen(2000); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.drain(sid);
  await t.until(async () => (await freed(sid)) > f0, 9000, '이번에는 저장됐고 폰의 소리를 지움'); await phone.fail('keep', '');
  let s = await t.s(sid), ats = s.tx.map((x) => x.at); ok(s.tx.length > n0 && new Set(ats).size === ats.length && ats.every((x, i) => !i || x > ats[i - 1]), '받아쓴 글은 한 번씩만 들어 있다', ats);

  step('저장소가 저절로 돌아왔다: 앱을 다시 열지 않아도 이어서 저장하고, 그때 폰의 소리를 지운다');
  const f1 = await freed(sid); await hold(3600000); await page.evaluate(() => { window.__dead = true; }); await phone.jump(181000);
  await t.wait((id) => window.NG._t.Q.items.some((x) => x.sessionId === id && x.sv < 0), sid, 9000, '저장하지 못한 구간'); eq(await freed(sid), f1, '저장되기 전에는 지우지 않는다');
  await page.evaluate(() => { window.__dead = false; }); await t.until(async () => (await freed(sid)) > f1, 15000, '저장되자 폰의 소리를 지움'); eq((await t.db('audio')).length, 1, '구간은 저장소에 있다'); await phone.drain(sid);

  step('저장은 됐는데 폰에 지우라는 말이 닿지 않은 채 앱이 꺼졌다: 같은 소리를 두 번 받아쓰지 않는다');
  await phone.silence('free'); await phone.jump(181000); await phone.drain(sid); n0 = (await phone.sent(sid)).length;
  await hold(3600000); await phone.jump(181000); await t.until(async () => (await t.db('audio')).length === 1, 9000, '구간이 저장소에 들어감');
  await phone.reopen(1000); await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음에 이어 붙음'); await phone.silence('free', 0); await phone.drain(sid);
  l = (await phone.sent(sid)).slice(n0 - 1); ok(l.length === 2 && l[1].off === l[0].off + l[0].len, '다음 구간만 한 번 보냈다', l.map((x) => [x.off / SEC, x.len / SEC]));

  step('폰이 앱을 통째로 껐다(녹음기도 꺼졌다). 5분 뒤에 다시 연다');
  const g0 = await page.evaluate(() => window.NG.Rec.gapMs()), w0 = (await phone.rec(sid)).total; await page.evaluate(() => window.scrollTo(0, 99999)); await phone.kill();
  await t.wait(() => /녹음이 꺼졌습니다/.test(document.querySelector('#recbar').textContent) && window.scrollY === 0, null, 6000, '아래를 보던 중이어도 꺼진 것을 맨 위에서 보인다'); await phone.drain(sid); await phone.reopen(5 * 60000);   // 보내던 구간의 답을 받은 뒤에 연다
  await t.wait(() => window.NG.Rec.isOn(), null, 10000, '저절로 다시 켜짐'); await t.until(async () => (await phone.rec(sid)).marks.filter((m) => m.k === 'start').length === 2, 5000, '같은 녹음에 이어 붙음');
  const gap = await t.until(() => page.evaluate((g) => { const x = window.NG.Rec.gapMs(); return x - g > 250000 && x; }, g0), 5000, '공백'); r = await phone.rec(sid);
  ok(Math.abs(gap - g0 - 5 * 60000) < 6000 && r.total > w0, '꺼져 있던 5분이 공백으로 남고, 앞의 소리는 그대로 있다', [g0, gap, w0, r.total]);
  { const b = await bar(), m = b.match(/녹음 공백 (\d\d):(\d\d)/); ok(m && Math.abs((+m[1] * 60 + +m[2]) * 1000 - gap) < 6000, '녹음 줄에도 보인다', [gap, b]); }

  step('끝낸다');
  await t.endLesson(); await phone.drain(sid); s = await t.s(sid); l = await phone.sent(sid);
  ok(s.gapMs > gap - 3000 && s.gapMs < gap + 3000, '수업에 남은 공백이 화면에 보이던 것과 같다', [s.gapMs, gap]);
  await t.until(async () => !(await phone.rec(sid)), 6000, '폰의 녹음을 지움'); ok(!(await t.db('audio')).length, '남은 녹음이 없다');
  const seen = {}, twice = l.filter((x) => { const k = x.off; if (seen[k]) return true; seen[k] = 1; return false; }); eq(twice.length, 1, '두 번 보낸 구간은 글이 저장되지 않았던 그 하나뿐이다');

  step('수업을 취소하면 녹음을 끄고 폰의 소리도 바로 지운다');
  const s2 = await t.startLesson('m_b'); await hold(3600000); await phone.jump(100000); await t.until(async () => (await t.db('audio')).length === 1, 9000, '구간 하나가 기다림');
  await page.evaluate(() => window.NG.A.cancelLesson()); await t.sheet(/이 수업의 기록과 녹음을 지웁니다/); await page.locator('#sheet-root button', { hasText: '수업 취소' }).last().click();
  await t.wait(() => location.hash === '#/' || location.hash === '', null, 9000, '첫 화면'); await t.until(async () => !(await phone.rec(s2)), 6000, '폰의 녹음을 지움');
  await hold(0); await t.sleep(700); eq([(await phone.sent(s2)).length, (await t.db('audio')).length, (await phone.state()).on], [0, 0, false], '보낸 것도 남은 것도 없다');

  step('수업 중에 회원이 동의를 철회했다');
  const s3 = await t.startLesson('m_b'); await hold(3600000); await phone.jump(100000); await t.until(async () => (await t.db('audio')).length === 1, 9000, '구간 하나가 기다림');
  await page.evaluate(() => window.NG.A.csOff({ getAttribute: () => 'm_b' })); await t.sheet(/지금 하는 수업의 녹음도 바로 멈춥니다/); await t.act('csOffGo').click();
  await t.until(async () => !(await phone.rec(s3)), 6000, '폰의 녹음을 지움'); await hold(0); await t.sleep(700);
  eq([(await phone.sent(s3)).length, (await t.db('audio')).length, (await phone.state()).on, await page.evaluate(() => window.NG.Rec.isOn())], [0, 0, false, false], '녹음이 꺼지고, 보낸 것도 남은 것도 없다');
  await page.evaluate(() => window.NG.A.cancelLesson()); await t.sheet(/이 수업의 기록과 녹음을 지웁니다/); await page.locator('#sheet-root button', { hasText: '수업 취소' }).last().click(); await t.wait(() => !window.NG.M.live(), null, 9000, '수업 취소');

  step('앱을 열 때 폰에 남아 있던 녹음: 끝난 수업의 것은 마저 받고, 없는 수업과 동의하지 않은 회원의 것은 지운다');
  await phone.reopen(0, () => page.evaluate(async (a) => {
    const N = window.NGNative, P = window.__phone, rec = async (rid, ms) => { const n = Date.now(); await N.call('start', { rid, startAt: n, endAt: n + 3000000, until: n + 4200000, mic: '' }); P.jump(ms); await N.call('stop', { rid }); };
    P.d.recs = {}; await rec('s_old', 200000); await rec('s_no', 100000); await rec('s_gone', 100000);
    const r = P.d.recs.s_old, by = r.marks[0].t - a.t; r.marks.concat(r.segs).forEach((x) => { x.t -= by; }); P.save();   // 지난 수업의 마지막 몇 분에 녹음된 소리로 바꾼다
  }, { t: now - 7200000 + 46 * 60000 }));
  await t.until(async () => !(await phone.rec('s_no')) && !(await phone.rec('s_gone')), 9000, '받지 않을 것은 바로 지움'); await phone.drain('s_old'); await t.until(async () => !(await phone.rec('s_old')), 9000, '다 받고 지움');
  l = await phone.sent('s_old'); s = await t.s('s_old'); ok(joined(l) && l.length === 2 && s.tx.length === 3 && s.tx[0].t === '앞서 받아쓴 글입니다.', '끝난 수업의 남은 소리가 그 수업의 글로 들어갔다', [l, s.tx]);
  eq([(await phone.sent('s_no')).filter((x) => x.rid).length, (await phone.sent('s_gone')).filter((x) => x.rid).length], [0, 0], '받지 않을 녹음은 보내지 않았다');
  eq([await phone.gum(), await phone.bug()], [0, ''], '화면은 마이크를 열지 않았다');

  step('통화 중에 수업을 시작했다: 첫 소리까지의 시간이 공백으로 남는다');
  await phone.cut('call', 0, 0); const s4 = await t.startLesson('m_a'); await phone.jump(60000); await barHas(/녹음이 멈췄습니다통화 중입니다/); await t.until(async () => /녹음 공백 01:0\d/.test(await bar()), 5000, '공백 1분');
  await phone.back(); await barHas(ONAIR); await t.wait((id) => window.NG.M.session(id).gapMs > 55000, s4, 5000, '수업에 적힌 공백'); const g4 = (await t.s(s4)).gapMs;
  ok(g4 < 70000 && await page.evaluate(() => window.NG.Rec.gapMs()) === 0 && /녹음 공백 01:0\d/.test(await bar()), '한 번만 센다', [g4, await bar()]);

  step('3일 넘게 앱을 열지 않아 폰이 녹음을 통째로 지웠다: 받아쓰지 못한 것으로 세고, 첫 화면에서 알린다');
  await phone.jump(40000); await phone.drain(s4); eq((await t.s(s4)).tx.length, 1, '첫 구간만 받아썼다');
  await phone.reopen(73 * 3600000, () => page.evaluate((id) => { const d = window.__phone.d; delete d.recs[id]; d.cur = ''; window.__phone.save(); }, s4));
  await t.wait((id) => window.NG.M.session(id).status !== 'live', s4, 20000, '지난 수업을 정리함'); s = await t.s(s4);
  eq([s.sttLost, s.endAt - s.startAt, s.tx.length, s.gapMs], [1, 50 * 60000, 1, g4], '받아쓰지 못한 구간 하나, 예정 시각에 끝난 수업');
  await t.go('#/'); ok(/녹음 일부가 지워진 수업 1개/.test(await t.text('#q-wait')) && /말로 정리하기/.test(await t.text('#q-wait')), '첫 화면이 직접 적으라고 알린다', await t.text('#q-wait')); await t.shot('4-lost');
  await phone.reopen(1000); eq((await t.s(s4)).sttLost, 1, '다시 열어도 또 세지 않는다'); eq(await phone.bug(), '', '폰 쪽 오류 없음');
});
