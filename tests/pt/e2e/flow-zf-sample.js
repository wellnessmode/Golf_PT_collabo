#!/usr/bin/env node
/* ZF) 서버 안내문(worker/PT-2.0-서버-올리기.md) 4번의 2·3을 적힌 그대로 따라 한다:
 *   연결 확인의 "새 AI 모델" 줄 → 샘플 회원 불러오기 → 샘플 일지 → AI로 정리 → 어느 모델이 정리했는지 보기 → 샘플 회원 지우기.
 * 새 모델이 정리한 때, 잠깐 붐빈 때(저절로 다시 한다), 새 모델이 요청을 거절하는 때가 화면에서 갈리고 이유가 보여야 한다. 어느 때도 예전 모델이 대신 정리하지 않는다. 진짜 회원은 그대로다.
 * AI 전용 서버는 마지막으로 확인한 실제 상태대로 비어 있다(aiHost down). */
'use strict';
const fs = require('fs'), path = require('path');
const D = require('./data');
require('./lib').flow('zf-sample', '서버를 올린 뒤 확인: 연결 확인과 샘플 회원으로 새 모델이 수업을 정리하는지 본다', { mode: 'scribe', aiHost: 'down' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 40 * D.DAY;
  // 안내문 4번에 적힌 말. 아래에서 화면의 말과 견준다
  const sec = fs.readFileSync(path.join(__dirname, '../../../worker/PT-2.0-서버-올리기.md'), 'utf8').split('\n## 4. ')[1].split('\n## 5. ')[0];
  const says = (n, w) => sec.split('\n' + n + '. ')[1].split('\n' + (n + 1) + '. ')[0].indexOf(w) >= 0;
  await t.seed({ settings: D.SETTINGS17, sessions: [], ledger: [D.added('m_a', 40, at)], members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  t.script.organize = [{ json: D.organize({ exercises: [] }) }]; t.script.plan = [{ json: D.PLAN }];
  t.okNet.push(['/claude', 'net'], ['/stt', 400]);   // 빈 AI 전용 서버, 빈 음성으로 하는 받아쓰기 확인
  const BUSY = { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } }, NO = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: '모의 서버: 답 형식을 받지 않음' } } };
  const row = async () => (await page.$$eval('#conn-card .conn', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()))).filter((x) => /^새 AI 모델/.test(x))[0] || '';
  // 설정 → 연결 확인. 확인이 끝난 뒤 "새 AI 모델" 줄
  const check = async () => {
    await t.go('#/settings'); await page.waitForSelector('#conn-card [data-act="connCheck"]'); await t.act('connCheck').click();
    await t.until(async () => (await t.text('#conn-card [data-act="connCheck"]')) === '연결 확인' && !!(await row()), 20000, '연결 확인이 끝난다'); return row();
  };
  const card = () => t.text('#ai-st'), again = () => page.locator('#ai-st [data-act="reorganize"]');
  // 정리 단추를 누르고, 새 정리가 화면에 나온 뒤의 AI 정리 칸
  const run = async (sid) => {
    const was = (await t.s(sid)).aiAt || 0; await again().click();
    await t.wait((a) => { const s = window.NG.M.session(a[0]); return s.aiState === 'ok' && s.aiAt > a[1] && /AI 정리 완료/.test((document.querySelector('#ai-st') || {}).textContent || ''); }, [sid, was], 30000, '정리 완료 줄'); return card();
  };

  step('4번의 2: 연결 확인의 "새 AI 모델" 줄');
  let st = await check();
  ok(st === '새 AI 모델준비됨 · Opus 5.6' && says(2, '"새 AI 모델" 줄') && says(2, '`준비됨 · Opus 5.6`'), '새 모델이 받아 주면 안내문대로 보인다', st);
  const ask = t.aiCalls('other').filter((r) => r.json.model === 'claude-opus-5-6').pop().json;

  step('예전 앱(1.7.2)에서 불러온 샘플 회원이 남아 있는 폰: 동의가 없어 AI로 정리할 수 없으니, 안내문대로 지우고 다시 불러온다');
  await page.evaluate(async () => { const M = window.NG.M; await M.loadSample(); const b = M.member('sample-b'); b.consent = null; await window.NG.DB.put('members', b); });
  await t.go('#/'); await page.locator('#app a[href*="review"]').filter({ hasText: '샘플' }).filter({ hasText: '검토할 일지' }).first().click(); await page.waitForSelector('#ai-st', { timeout: 8000 });
  st = await card(); eq([/동의/.test(st), await again().count()], [true, 0], '예전 샘플 일지에는 AI로 정리 단추가 없다');
  const wipe = async () => {
    await t.go('#/settings'); await page.waitForSelector('[data-act="sampleRemove"]');
    const rm = await t.text('[data-act="sampleRemove"]'); ok(rm === '샘플 회원 지우기' && says(3, '**' + rm + '**'), '단추 이름이 안내문과 같다', rm);
    await page.locator('[data-act="sampleRemove"]').click(); await t.sheet(/샘플 회원/); await page.locator('#sheet-root .btn', { hasText: '지우기' }).last().click();
    await t.wait(() => !window.NG.S.members.some((m) => m.sample), null, 8000, '샘플 회원이 없어짐');
  };
  await t.go('#/settings'); eq(await page.locator('[data-act="sampleLoad"]').count(), 0, '설정에는 불러오기 대신 지우기 단추만 있다'); await wipe();
  await t.go('#/'); await t.go('#/settings'); await page.waitForSelector('[data-act="sampleLoad"]');

  step('4번의 3: 설정에서 샘플 회원 불러오기');
  const load = await t.text('[data-act="sampleLoad"]'); ok(load === '샘플 회원 불러오기' && says(3, '**' + load + '**'), '단추 이름이 안내문과 같다', load);
  await page.locator('[data-act="sampleLoad"]').click();
  await t.wait(() => window.NG.S.members.some((m) => m.sample), null, 8000, '샘플 회원이 들어옴');

  step('첫 화면의 "검토할 일지" → AI로 정리');
  await t.go('#/');
  const line = page.locator('#app a[href*="review"]').filter({ hasText: '샘플' }).filter({ hasText: '검토할 일지' });
  await line.first().waitFor({ timeout: 8000 }); ok(says(3, '첫 화면의 "검토할 일지"에 있는 샘플 일지'), '첫 화면에 안내문이 말한 샘플 일지가 있다', await line.first().textContent());
  await line.first().click(); await page.waitForSelector('#ai-st [data-act="reorganize"]', { timeout: 8000 });
  const go = await t.text('#ai-st [data-act="reorganize"]'); ok(go === 'AI로 정리' && says(3, '**' + go + '**'), '단추 이름이 안내문과 같다', go);
  const sid = await page.evaluate(() => decodeURIComponent(location.hash.split('/')[2]));
  st = await run(sid);
  const c = t.aiCalls('organize'), b = c[0].json;
  eq([c.length, b.model, b.stream, b.output_config.effort, b.output_config.format.type], [1, 'claude-opus-5-6', true, 'high', 'json_schema'], '수업과 똑같은 요청이 나간다(흘려받기 · 깊이 high · 답 형식)');
  eq([ask.output_config, ask.stream], [b.output_config, b.stream], '연결 확인도 같은 답 형식·깊이·흘려받기로 물었다(받아 준다고 나오면 수업 정리의 형식도 받아 준다)');
  ok(/AI 정리 완료.*Opus 5\.6/.test(st) && !/기존 모델|이유:/.test(st) && says(3, '"AI 정리 완료" 옆에 `Opus 5.6`'), '새 모델이 정리했으면 안내문대로 Opus 5.6 이 보인다', st);
  eq([await again().textContent(), await again().evaluate((e) => e.classList.contains('primary'))], ['다시 정리', false], '잘 정리됐으면 다시 정리 단추는 앞에 나서지 않는다');
  await t.shot('1-new');

  step('그 순간만 붐볐다면: 예전 모델이 대신 정리하지 않고, 이유를 보이며 기다렸다가 스스로 다시 한다');
  const n = c.length; t.okNet.push(['/claude', 529]); t.script.v2Fail = BUSY;
  // 정리가 끝나지 못한 뒤의 AI 정리 칸(기다림 또는 실패)
  const stop = async (want) => { await again().click(); await t.wait((a) => { const s = window.NG.M.session(a[0]), x = (document.querySelector('#ai-st') || {}).textContent || ''; return s.aiState === a[1] && !/AI가 일지를 정리하는 중/.test(x); }, [sid, want], 30000, '정리가 멈춘 줄(' + want + ')'); return card(); };
  const kept = JSON.stringify((await t.s(sid)).ai2); st = await stop('wait');
  ok(/AI 서버가 붐벼 정리를 마치지 못했습니다\. 잠시 뒤 자동으로 다시 시도합니다/.test(st) && /이유: AI 서버 오류 529: Overloaded/.test(st) && says(3, '`AI 서버가 붐벼 정리를 마치지 못했습니다`') && says(3, '`이유:`'), '왜 기다리는지와 이유가 안내문대로 보인다', st);
  eq([await again().textContent(), says(3, '**지금 다시 시도**'), JSON.stringify((await t.s(sid)).ai2) === kept], ['지금 다시 시도', true, true], '기다리지 않고 바로 누를 수도 있다. 앞서 정리한 내용은 그대로 남아 있다'); await t.shot('2-busy');
  delete t.script.v2Fail; st = await run(sid);
  ok(/Opus 5\.6/.test(st) && !/기존 모델|이유:/.test(st), '붐빔이 풀리면 새 모델이 정리하고 이유가 사라진다', st);
  const sent = t.aiCalls('organize').slice(n).map((r) => r.json.model.replace('claude-', '') + ' ' + r.status).filter((x, i, l) => !/ 0$/.test(x) || x !== l[i - 1]);   // 끊긴 연결은 브라우저가 스스로 한 번 더 보내기도 한다
  eq(sent, ['opus-5-6 529', 'opus-5-6 0', 'sonnet-5-6 529', 'opus-5-6 200'], '보낸 요청: 붐빔 → 빈 AI 전용 서버 → Sonnet 도 붐빔 → (다시) 새 모델이 한 번에. 예전 모델에는 묻지 않았다');

  step('고른 모델만 붐볐다면: Sonnet 이 대신 정리하고, 예전 모델로 내려가지 않는다');
  const n2 = t.aiCalls('organize').length; t.script.v2Fail = Object.assign({ only: 'opus' }, BUSY); st = await run(sid); delete t.script.v2Fail;
  ok(/AI 정리 완료.*Sonnet 5\.6/.test(st) && !/기존 모델|이유:/.test(st), '정리한 모델이 그대로 보인다', st);
  eq(t.aiCalls('organize').slice(n2).map((r) => r.json.model.replace('claude-', '') + ' ' + r.status).filter((x) => !/ 0$/.test(x)), ['opus-5-6 529', 'sonnet-5-6 200'], '한 번만 더 물었다');
  t.script.v2Fail = Object.assign({ only: 'opus' }, BUSY); st = await check(); delete t.script.v2Fail;
  ok(st === '새 AI 모델준비됨 · Sonnet 5.6' && says(2, '`준비됨 · Sonnet 5.6`'), '연결 확인도 Sonnet 이 대신 답했다고 보인다(안내문에 적힌 대로)', st);
  await t.go('#/review/' + encodeURIComponent(sid)); await page.waitForSelector('#ai-st [data-act="reorganize"]');

  step('새 모델이 이 요청을 거절한다면: 다시 정리해도 같고, 연결 확인에도 드러난다');
  t.okNet.push(['/claude', 400]); t.script.v2Fail = NO;
  for (let i = 0; i < 2; i++) { st = await stop('fail'); ok(/AI 정리 실패: AI 서버 오류 400: 모의 서버: 답 형식을 받지 않음/.test(st) && /앞서 AI가 정리한 내용은 그대로 두었습니다/.test(st) && says(3, '`AI 정리 실패`'), '이유가 보인다(' + (i + 1) + '번째)', st); }
  eq([await again().textContent(), await again().evaluate((e) => e.classList.contains('primary')), says(3, '**다시 시도**')], ['다시 시도', true, true], '다시 시도 단추가 앞에 나선다');
  await t.shot('3-refused');
  st = await check(); ok(st === '새 AI 모델새 모델이 답하지 못했습니다(AI 서버 오류 400: 모의 서버: 답 형식을 받지 않음)' && says(2, '`새 모델이 답하지 못했습니다(…)`'), '연결 확인도 같은 이유를 보인다', st);
  delete t.script.v2Fail;

  delete t.script.v2Fail; await t.go('#/review/' + encodeURIComponent(sid)); await page.waitForSelector('#ai-st [data-act="reorganize"]'); st = await run(sid);

  step('이유마다 할 일이 다르다: 한도는 풀린 뒤에, 로그인이나 서버 설정은 먼저 고친 뒤에 누른다');
  // 이번 앱의 실패한 줄(fail)과, 2.2.0 까지의 앱이 예전 모델로 정리해 둔 일지의 줄(old)
  const tell = (why) => page.evaluate(([id, f]) => [{ aiState: 'fail', aiErr: f }, { aiState: 'ok', ai2: { mode: 'legacy', model: 'claude-haiku-4-5', fell: f } }].map((o) => { const s = Object.assign(JSON.parse(JSON.stringify(window.NG.M.session(id))), o), d = document.createElement('div'); d.innerHTML = window.NG.V.aiStateHtml(s); return [d.textContent.replace(/\s+/g, ' '), !!d.querySelector('[data-act="reorganize"].primary')]; }), [sid, why]);
  const both = async (why, todo, press, what) => {
    const [[a, onA], [b, onB]] = await tell(why);
    ok(a.indexOf('AI 정리 실패: ' + why) >= 0 && (!todo || a.indexOf(todo.replace('#', '다시 시도')) > 0) && onA, what + '(실패한 줄)', a);
    ok(/기존 모델로 정리했습니다\. 하지 않은 운동이 들어 있을 수 있습니다/.test(b) && b.indexOf('이유: ' + why) > 0 && b.indexOf(todo ? todo.replace('#', '다시 정리') : '“다시 정리”를 누르면 새 모델이 다시 정리합니다') > 0 && onB === press, what + '(예전 앱이 정리해 둔 줄)', b);
  };
  for (const f of ['오늘 AI 서버 한도를 넘었습니다(429). 한국시간 자정에 풀립니다', '서버의 하루 요청 한도를 넘었습니다(429). 한국시간 아침 9시에 풀립니다']) await both(f, '한도가 풀린 뒤에 “#”를 눌러 주세요', false, '한도: ' + f.slice(0, 16));
  for (const f of ['AI 서버 인증 실패(401)', '저장 서버가 이 모델을 받지 않습니다(400). 서버 설정 PT_AI_MODELS 에 없는 모델이거나 앱 로그인이 풀린 것입니다']) await both(f, '로그아웃했다가 다시 로그인한 뒤에 “#”를 눌러 주세요. 그래도 같으면 서버 설정을 확인해야 합니다', false, '로그인·서버 설정: ' + f.slice(0, 16));
  for (const f of ['AI 사용료의 이번 달 한도를 다 썼습니다(429). 대표가 Claude Console 에서 한도를 올리거나, 한도가 풀리는 날까지 기다려야 합니다', 'AI 사용료의 잔액이 부족하거나 결제가 되지 않았습니다(400). 대표가 Claude Console 의 Billing 화면에서 확인해야 합니다']) await both(f, '사용료 문제가 풀린 뒤에 “#”를 눌러 주세요', false, '사용료: ' + f.slice(0, 24));
  await both('AI 서버 오류 529: Overloaded', '', true, '잠깐 붐빈 것이면 바로 누른다');
  for (const f of ['AI 서버와 연결이 끊겼습니다', '저장 서버에 연결하지 못했습니다', 'AI 서버가 답하지 않습니다(응답 시간 초과)']) { const [[x]] = await tell(f); ok(/인터넷이 되는 곳에서 이 화면을 켜 둔 채 “다시 시도”를 눌러 주세요/.test(x), '끊긴 연결: ' + f, x); }
  { const [[x], [y]] = await tell('AI 서버 오류 529: Overloaded'); ok(!/한도|로그아웃|인터넷이 되는/.test(x + y), '붐빈 때에는 다른 할 일을 적지 않는다', [x, y]); }

  { const seen = await page.evaluate((id) => { const V = window.NG.V, f = (o, late) => { const s = JSON.parse(JSON.stringify(window.NG.M.session(id))), d = document.createElement('div'); Object.assign(s.ai2, o); s.aiLate = late; d.innerHTML = V.aiStateHtml(s); return [/이유:/.test(d.textContent), /받아쓴 글이 더 도착했습니다/.test(d.textContent), !!d.querySelector('[data-act="reorganize"].primary'), d.querySelectorAll('b, i').length, d.textContent.indexOf('<b>') >= 0]; };
    return [f({ mode: 'v2', model: 'claude-opus-5-6', fell: '지난번 이유' }), f({ mode: 'legacy', fell: '' }, true), f({ mode: 'legacy', fell: '서버의 말 <b>굵게</b>' })]; }, sid);
    eq(seen, [[false, false, false, 0, false], [false, true, true, 0, false], [true, false, true, 0, true]], '새 모델이 정리한 일지에는 이유가 없다 · 글이 더 오면 다시 정리가 앞에 나선다 · 서버가 보낸 글은 글자 그대로 보인다'); }

  step('확정한 일지에는 다시 정리하라는 말이 없다(누를 단추가 없으므로)');
  const html = await page.evaluate((id) => { const s = Object.assign({}, window.NG.M.session(id), { ai2: { mode: 'legacy', model: 'claude-haiku-4-5', fell: 'AI 서버 오류 529: x' } }); const d = document.createElement('div'); const f = (x) => { d.innerHTML = window.NG.V.aiStateHtml(x); return d.textContent; }; return [f(s), f(Object.assign({}, s, { status: 'done' }))]; }, sid);
  ok(/이유:/.test(html[0]) && /기존 모델 · Haiku 4\.5/.test(html[1]) && !/이유:|다시 정리/.test(html[1]), '어느 모델이 했는지만 남는다', html);

  step('샘플 회원 지우기');
  await wipe();
  eq([await page.evaluate(() => [window.NG.S.members.length, window.NG.S.sessions.length]), (await t.pack('m_a')).remain], [[1, 0], 40], '진짜 회원과 남은 횟수는 그대로다');
});
