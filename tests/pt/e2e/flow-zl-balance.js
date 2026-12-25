#!/usr/bin/env node
/* ZL) 앞 엔진(Microsoft MAI)을 잔액이나 열쇠 때문에 쓰지 못할 때. 글은 예비 엔진으로 그대로 들어오고, 설정의 연결 상태 카드에 한 줄로 적는다.
 * 알림 줄은 대표 계정에만 뜬다: 잔액은 하루 한 번, 열쇠는 한 번. 로그인이 풀린 폰에는 그 폰에서 말한다(돈이 드는 엔진은 로그인한 앱만 쓴다). 앞 엔진이 다시 받아쓰면 저절로 지워진다. 마이크 점검은 수업에서 실제로 쓰는 차례로 받아쓴다. */
'use strict';
const D = require('./data');
const MAI = 'microsoft/mai-transcribe-2.5', L3 = 'whisper-large-v3', SAID = '오늘은 하체부터 할게요 스쿼트 이십 킬로로 열 번씩 네 세트 갑니다';
const LOW = '받아쓰기 잔액이 없어 예비 엔진(Groq)으로 받아쓰고 있습니다. OpenRouter 를 충전하세요.', KEY = 'OpenRouter 열쇠가 맞지 않아 예비 엔진(Groq)으로 받아쓰고 있습니다. 서버의 OPENROUTER_API_KEY 값을 확인하세요.', OUT = '로그인이 풀려 예비 엔진(Groq)으로 받아쓰고 있습니다. 로그아웃했다가 다시 로그인하세요.';

require('./lib').flow('zl-balance', '받아쓰기 잔액 없음 · 틀린 열쇠 · 알림 줄은 대표 계정에만', { mode: 'groq' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.secrets.texts = [SAID]; t.script.mai = 'q'; t.script.sttDefault = { text: SAID }; t.script.organize = [{ json: D.LESSON_AI }];
  const at = Date.now() - 30 * D.DAY, other = t.server.users.find((u) => u !== t.server.admin);
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(5, at) })], ledger: [D.added('m_a', 20, at)] }, t.server.admin);
  const sent = () => t.requests('stt').filter((r) => r.size), mem = () => page.evaluate(() => JSON.parse(localStorage.getItem('ngpt_stt') || '{}'));
  const ready = async () => {
    await page.evaluate(() => {
      const R = window.NG.Rec, o = R.test; R.test = (ms) => o.call(R, Math.min(ms, 1800));   // 점검 녹음을 짧게
      const r = document.querySelector('#toast-root'); window.__said = []; new MutationObserver(() => { const x = r.textContent.trim(); if (x) window.__said.push(x); }).observe(r, { childList: true });   // 지금부터 뜨는 알림 줄을 모은다
    });
  };
  const said = () => page.evaluate(() => window.__said.filter((x) => /받아쓰기 잔액|열쇠가 맞지|로그인이 풀려/.test(x))), clear = () => page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });
  // 설정의 마이크 점검. 보낸 것마다 [길, 받아쓴 엔진]. 새 알림 줄이 뜰 만큼 기다린다
  const check = async () => {
    const n = sent().length; await clear(); await page.evaluate(() => window.NG.A.micCheck());
    await t.until(() => sent().length > n, 10000, '점검 녹음 보내기'); await t.sleep(2300); return sent().slice(n).map((x) => [x.eng, x.engine]);
  };
  // 설정 > 연결 상태의 받아쓰기 줄: [글, 점, 그 아래 첫 안내에서 시각을 뺀 것, 안내 수]
  const card = async () => {
    await t.go('#/'); await t.go('#/settings'); await page.waitForSelector('#conn-card .conn');
    const c = await page.evaluate(() => { const row = Array.from(document.querySelectorAll('#conn-card .conn')).find((x) => /^받아쓰기 엔진/.test(x.textContent)), o = [];
      for (let e = row.nextElementSibling; e && e.classList.contains('hint'); e = e.nextElementSibling) o.push(e.textContent);
      return [row.querySelector('.conn-v').textContent, row.querySelector('.dot').className, o[0], o.length]; });
    c[2] = c[2].replace(/ \(\d+\/\d+\([월화수목금토일]\) \d\d:\d\d 확인\)$/, ' (시각)'); return c;
  };

  step('수업: 글은 예비 엔진으로 그대로 들어온다'); await ready();
  const sid = await t.startLesson('m_a'); await t.segAge(2200); await t.endLesson(); await t.wait((id) => !window.NG.pendingOf(id), sid, 20000, '받아쓰기 끝');
  eq([sent().map((x) => x.eng), (await t.s(sid)).tx.map((x) => [x.t, x.eng])], [['v5'], [[SAID, L3]]], 'Groq 가 받아쓴 글이 저장된다');
  await t.sleep(1800); const first = await t.text('#toast-root'); ok(first && !(await said()).length, '(수업을 끝내며 뜬 다른 알림 줄이 먼저 있다)', first);
  await clear(); await t.until(async () => (await said()).length, 5000, '알림 줄'); eq([await said(), await t.text('#toast-root')], [[LOW], LOW], '그 알림이 사라지면 대표 계정에 말한다(다른 알림에 묻히지 않는다)'); await t.shot('1-toast');
  eq(await card(), ['Groq (예비 엔진)', 'dot bad', LOW + ' (시각)', 2], '연결 상태에 한 줄'); await t.shot('2-card');
  eq([await check(), await said()], [[['v5', L3]], [LOW]], '같은 날 다시 알리지 않는다');

  step('열쇠가 맞지 않을 때');
  t.script.mai = 'key'; await check(); eq([await said(), await card()], [[LOW, KEY], ['Groq (예비 엔진)', 'dot bad', KEY + ' (시각)', 2]], '그 말로 바뀐다');
  await check(); eq((await said()).length, 2, '열쇠 이야기는 한 번만');

  step('다른 선생님 계정: 알림 줄 없이 연결 상태에만');
  const login = () => page.evaluate((a) => localStorage.setItem('ngpt_auth', JSON.stringify({ u: a.u, token: a.tok.token, exp: a.tok.exp, at: Date.now() })), { u: other, tok: t.server.issue(other) });
  t.script.mai = 'q'; await login(); await t.reload(); await ready(); await check(); eq([await said(), await card()], [[], ['Groq (예비 엔진)', 'dot bad', LOW + ' (시각)', 2]], '알림 줄이 없다');

  step('이 폰의 로그인이 풀렸을 때: 글은 Groq 로 들어오고, 누구의 폰이든 그 폰에서 말한다');
  t.script.mai = 'ok'; t.server.state.tokens.clear(); eq([await check(), await said(), await card()], [[['v5', L3]], [OUT], ['Groq (예비 엔진)', 'dot bad', OUT + ' (시각)', 2]], '유료 엔진을 쓰지 못한 까닭과 할 일'); await t.shot('3-login');
  await login(); await t.reload(); await ready();

  step('충전하고 다시 로그인한 뒤 한 번 받아쓰면 저절로 지워진다');
   eq(await check(), [['v5', MAI]], '마이크 점검도 새 차례로 받아쓴다'); const c = await card();
  eq([c[0], c[1], c[3], (await mem()).tr], ['Microsoft MAI → ElevenLabs → Groq', 'dot good', 1, null], '줄이 없어지고 차례가 다시 보인다');
});
