#!/usr/bin/env node
/* ZJC) 설치형 앱: 화면이 꺼진 채 예정 시각을 넘긴 수업. 폰에 쌓인 소리에서 수업이 끝난 때를 찾는다.
 *      더 길게 한 수업 · 끝난 뒤 다음 회원과 하는 말 · 큰 소리 한 번 · 폰이 스스로 끈 녹음 · 들을 소리가 없는 수업 · 배터리 사용 제한 */
'use strict';
const D = require('./data');
require('./lib').flow('zjc-native-late', '설치형 앱: 예정 시각을 넘겨 연 수업', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, MIN = 60000, SEC = 16000;
  const phone = await require('./native-mock').install(t, { os: 'android' });
  await t.ctx.addInitScript(() => {   // 화면에 나온 알림을 모두 적어 둔다
    window.__toasts = []; const go = () => { const r = document.getElementById('toast-root') || document.body; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.textContent) window.__toasts.push(n.textContent.trim()); }))).observe(r, { childList: true, subtree: true }); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  });
  const said = () => page.evaluate(() => window.__toasts.splice(0).join(' | ')), mem = (id, name) => D.member17(id, name, { consent: D.consent(5, at) });
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 12 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 12 }, () => ({ json: D.PLAN }));
  await t.seed({ settings: D.SETTINGS17, members: [mem('m_a', '김회원'), mem('m_b', '이회원')], sessions: [], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)] });
  const ended = (sid, ms) => t.until(async () => { const s = await t.s(sid); return s.status !== 'live' && s; }, ms || 20000, '수업이 저절로 끝남');
  const end = (s) => (s.endAt - s.startAt) / MIN, sentTo = async (sid) => { const l = await phone.sent(sid), z = l[l.length - 1]; return (z.off + z.len) / SEC / 60; };
  const done = async (sid) => { await phone.drain(sid, 30000); await t.until(async () => !(await phone.rec(sid)), 9000, '폰의 녹음을 지움'); return t.s(sid); };
  // 수업을 켜고 화면을 끈 채 min 분에 연다. set 은 그 사이의 소리
  const lesson = async (mid, min, set) => { await phone.scene('talk', 0); const sid = await t.startLesson(mid); await t.sleep(700); for (const [m, k] of set) await phone.scene(k, m * MIN); await said(); await phone.sleep(min * MIN); return sid; };

  step('50분 수업을 62분까지 했다. 80분에 연다: 62분까지 담고, 늘어난 만큼을 말한다');
  let sid = await lesson('m_a', 78, [[62, 'quiet']]), s = await ended(sid), talk = await said();
  ok(end(s) >= 62 && end(s) <= 63.1, '끝난 시각은 말소리가 끊긴 때다', end(s)); ok(s.extraMin === s.autoExt && s.extraMin >= 12 && s.extraMin <= 14, '늘린 시간으로 남는다', [s.extraMin, s.autoExt]);
  ok(/말소리가 이어진 \d\d:\d\d까지 담았습니다/.test(talk) && !/담지 않았습니다/.test(talk), '화면에 말한다', talk); s = await done(sid);
  ok((await sentTo(sid)) >= 62 && (await sentTo(sid)) <= 64.2, '그때까지의 소리를 모두 글로 바꿨다', await sentTo(sid)); eq(s.sttLost || 0, 0, '잃은 구간이 없다');
  await t.go('#/review/' + sid); ok(/수업 시간을 1\d분 자동 연장/.test(await t.text('#app')), '검토 화면에도 남는다'); await t.shot('1-longer');

  step('57분까지 했고 60분이 되기 조금 전에 연다: 끊긴 지 3분이 안 됐어도 57분까지 담는다');
  sid = await lesson('m_b', 59.7, [[57, 'quiet']]); s = await ended(sid); ok(end(s) >= 57 && end(s) <= 58.1, '끝난 시각', end(s)); s = await done(sid); ok((await sentTo(sid)) >= 57, '그때까지의 소리를 보냈다', await sentTo(sid));

  step('50분에 끝났고, 60분부터 다음 회원과 말하고 있다. 66분에 연다: 어디까지 담을지 묻고, 30초 동안 답이 없으면 50분에 끝낸다. 뒤의 말은 담지 않는다');
  sid = await lesson('m_b', 66, [[50, 'quiet'], [60, 'talk']]); await t.wait(() => /3분 넘게 조용하다가 다시 들립니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, 15000, '묻는다'); await t.sleep(20000); eq((await t.s(sid)).status, 'live', '20초가 지나도 아직 묻고 있다'); s = await ended(sid, 15000); talk = await said();
  eq([end(s), s.extraMin || 0, !!s.recMore], [50, 0, true], '예정 시각에 끝났다'); ok(/50분|\d\d:\d\d 뒤에 다시 들린 말소리는 담지 않았습니다/.test(talk), '담지 않은 말소리가 있다고 말한다', talk); s = await done(sid);
  ok((await sentTo(sid)) <= 51.1, '다음 회원의 말은 서버로 보내지 않는다', await sentTo(sid)); await t.go('#/review/' + sid); ok(/종료 시각 뒤에 다시 들린 말소리는 담지 않음/.test(await t.text('#app')), '검토 화면에도 남는다');

  step('끝난 뒤 큰 소리만 한 번 났다: 수업이 이어지는 것으로 보지 않는다');
  sid = await lesson('m_a', 65, [[50, 'quiet'], [64, 'clip'], [64.005, 'quiet']]); s = await ended(sid); eq([end(s), s.extraMin || 0, s.recMore || 0], [50, 0, 0], '예정 시각에 끝났다'); talk = await said(); ok(!/담지 않았습니다|이어진/.test(talk), '따로 말할 것이 없다', talk); await done(sid);

  step('지금도 말하고 있다: 끝내지 않고 늘린다');
  sid = await lesson('m_b', 58, []); await t.until(async () => (await t.s(sid)).extraMin > 0, 15000, '연장'); s = await t.s(sid); eq(s.status, 'live', '수업은 이어진다'); await t.endLesson(); s = await done(sid); eq(s.sttLost || 0, 0, '잃은 구간이 없다');

  step('화면을 끈 채 앱이 꺼졌고, 폰은 70분에 스스로 녹음을 껐다. 100분에 다시 연다');
  await phone.scene('talk', 0); sid = await t.startLesson('m_a'); await t.sleep(700); await phone.scene('quiet', 56 * MIN); await phone.reopen(100 * MIN); s = await ended(sid); talk = await said();
  ok(end(s) >= 56 && end(s) <= 57.1, '끝난 때를 찾았다', end(s)); ok(!/받아쓴 기록이 (남지 않아|없어)/.test(talk), '폰에 남은 소리가 있는데 받아쓴 기록이 없다고 말하지 않는다', talk); s = await done(sid);
  ok(s.tx.length > 10 && !s.autoMiss, '남은 소리를 모두 글로 바꿨다', [s.tx.length, s.autoMiss]); await t.until(async () => (await t.s(sid)).confirm, 15000, '글이 된 뒤에 저절로 확인'); eq((await t.s(sid)).confirm.type || 'auto', 'auto', '자동 확인');

  step('폰은 70분에 녹음을 껐는데 수업은 아직 하고 있다. 75분에 열어 바로 “녹음 켜기”를 누른다: 정말로 켜지고 수업이 이어진다');
  await phone.scene('talk', 0); sid = await t.startLesson('m_b'); await t.sleep(700); await phone.sleep(75 * MIN); await said();
  await t.wait(() => { const b = document.querySelector('#recbar [data-act="recToggle"]'); if (!b || !/녹음 켜기/.test(b.textContent)) return false; b.click(); return true; }, null, 6000, '“녹음 켜기” 단추');
  await t.wait(() => window.NG.Rec.isOn(), null, 6000, '녹음이 켜짐'); await t.sleep(300); talk = await said(); ok((await phone.state()).on && /녹음을 시작했습니다/.test(talk), '폰이 정말로 녹음하고 있다', talk);
  await phone.jump(2 * MIN); await t.sleep(1500); s = await t.s(sid); eq(s.status, 'live', '수업은 이어진다'); ok(s.extraMin >= 30, '그만큼 늘어났다', s.extraMin);
  await t.endLesson(); s = await done(sid); ok(s.gapMs > 4.5 * MIN && s.gapMs < 5.6 * MIN && !(s.sttLost > 0) && s.tx.some((x) => x.at > 75 * MIN), '꺼져 있던 5분만 공백이고, 앞뒤의 말은 모두 글이 됐다', [s.gapMs, s.sttLost, s.tx.length]);

  step('44분에 온 전화가 끝나지 않았다: 들을 소리가 없어도 수업을 붙잡지 않는다');
  await phone.scene('talk', 0); sid = await t.startLesson('m_b'); await t.sleep(700); await phone.sleep(44 * MIN); await t.sleep(800); await phone.drain(sid, 30000); await phone.cut('call', 0, 0); await t.sleep(4000); await phone.sleep(20 * MIN);
  s = await ended(sid); eq(end(s), 50, '예정 시각에 끝났다'); await phone.back(); await done(sid);

  step('배터리 사용이 제한된 폰: 첫 화면과 녹음 줄이 알리고, 누르면 그 설정이 열린다');
  await phone.set('bat', 'limited'); await t.reload(); await t.go('#/'); await page.waitForSelector('#nat-bat'); await t.shot('2-battery');
  await page.locator('#nat-bat [data-act="natSet"]').click(); await t.until(async () => (await phone.out()).some((x) => x.m === 'settings' && x.what === 'bat'), 3000, '배터리 설정');
  sid = await t.startLesson('m_a'); await t.wait(() => /화면을 끄면 녹음이 멈춥니다/.test((document.querySelector('#recbar') || {}).textContent), null, 5000, '녹음 줄의 경고'); ok(!/화면을 꺼도 녹음이 이어집니다/.test(await t.text('#recbar')), '이어진다고 말하지 않는다'); await t.shot('3-battery-bar');
  await phone.set('bat', 'ok'); await phone.hide(true); await phone.hide(false); await t.wait(() => /화면을 꺼도 녹음이 이어집니다/.test((document.querySelector('#recbar') || {}).textContent), null, 6000, '바꾸고 돌아오면 사라진다'); await t.endLesson(); await phone.drain(sid, 30000);
  eq(await phone.gum(), 0, '화면은 마이크를 열지 않았다'); eq(await phone.bug(), '', '폰 흉내의 오류가 없다');
});
