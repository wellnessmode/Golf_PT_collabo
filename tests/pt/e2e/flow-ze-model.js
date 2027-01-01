#!/usr/bin/env node
/* ZE) AI 정리 모델 고르기: 고른 적이 없으면 Opus(생각 깊이 high) · Sonnet 을 고르면 medium 으로 보낸다(계획은 둘 다 medium) ·
      저장 서버가 허용한 모델(PT_AI_MODELS)만 쓰고, 허용되지 않은 칸은 고를 수 없다 · 고른 값은 지우지 않아 서버가 다시 풀면 돌아온다 ·
      서버에서 허용 모델을 바꾸면 설정 화면에 들어올 때·앱으로 돌아올 때 화면이 따라온다(10분에 한 번만 묻는다) ·
      그때 "연결 상태" 카드만 다시 그린다: 저장 전인 칸(CRM 주소, 인바디 코드)과 커서가 그대로 남고, 칸을 치는 중이어도 카드는 바뀐다 · 모델을 골라도, "연결 확인"을 눌러도 같다 ·
      "연결 확인"이 도는 동안 단추는 "확인 중"이고, 그 사이 다른 화면으로 갔으면 그 화면은 다시 그리지 않는다 · 앱을 막 연 뒤 서버의 첫 답이 늦게 와도 같다 ·
      "연결 확인"에서 서버의 답을 듣지 못하면 그렇다고 보이고, 조금 전에 들은 답(허용 모델)은 그대로 쓴다 ·
      설정 화면에서 앱을 새로 열어도 저장해 둔 CRM 주소가 칸에 보인다(빈칸으로 두면 열쇠만 적어 저장할 때 주소가 지워진다) */
'use strict';
const D = require('./data');
require('./lib').flow('ze-model', 'AI 정리 모델 고르기 · 모델별 생각 깊이 · 서버가 허용한 모델', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const sess = (id) => { const tx = [{ q: 1, at: 0, t: D.words(D.SEG1).join(' ') }], s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, { status: 'draft', no: null, planState: '', aiState: '', next: { focus: '', items: [], by: 'rule' }, tx, seq: 1, sttOk: 1, aiTx: 1, entries: [] }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const rows = ['a', 'b', 'c', 'd', 'e'].map(sess);
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at)].concat(rows.map(D.usedBy)), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  const SON = 'claude-sonnet-5-6', OPU = 'claude-opus-5-6';
  const chips = () => page.$$eval('.model-fld .chip', (l) => l.map((b) => [b.getAttribute('data-v'), b.classList.contains('on'), b.getAttribute('aria-pressed'), b.disabled]));
  // 저장 전인 칸에 적어 둔 글과 커서가 있는 칸
  const draft = () => page.evaluate(() => [document.getElementById('crm-url').value, document.getElementById('ib-code').value, document.activeElement && document.activeElement.id || '']);
  const hint = () => t.text('.model-fld + .hint'), pick = () => page.evaluate(() => [localStorage.getItem('ngpt_model'), window.NG.AI.modelKey(), window.NG.AI.modelUse().id]);
  const fill = async (code) => { await page.fill('#crm-url', 'https://crm.example.test'); await page.fill('#ib-code', code); await page.evaluate(() => document.activeElement.blur()); };   // 저장하기 전인 칸. 칸에서 손을 뗀다
  const settings = async () => { await t.go('#/'); await t.go('#/settings'); await page.waitForSelector('.model-fld'); await t.sleep(150); };   // 다른 화면에 갔다 와서 새로 그린다
  // 서버가 받은 AI 요청: [어느 서버, 무엇, 모델, 생각 깊이]
  const sent = (n) => t.aiCalls().slice(n).map((r) => [r.host === t.hosts.store ? 'store' : 'pass', r.kind, String(r.json.model).replace('claude-', ''), (r.json.output_config || {}).effort, r.status]);
  const again = async (sid) => {
    t.script.organize = [{ json: D.organize({ exercises: [D.SQUAT] }) }]; t.script.plan = [{ json: D.PLAN }];
    const n = t.aiCalls().length;
    await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250);
    await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length && t.aiCalls().length > n, 10000, 'AI 정리 부름');
    await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(300);
    return { sent: sent(n), card: await t.text('#ai-card') + ' ' + await t.text('#tx-card'), model: (await t.s(sid)).ai2.model };
  };
  // 서버로 나가는 요청을 붙잡아 두었다가(hold) 한꺼번에 보낸다(release): 확인이 도는 동안의 화면을 본다
  const hold = () => page.evaluate(() => { const f = window.fetch; let go; const gate = new Promise((r) => { go = r; }); window.fetch = function () { const a = arguments, me = this; return gate.then(() => f.apply(me, a)); }; window.__release = () => { window.fetch = f; go(); }; });
  const release = () => page.evaluate(() => window.__release());
  // 서버가 허용하는 모델을 바꾸고 앱이 그것을 다시 읽게 한다(앱은 10분에 한 번만 묻는다)
  const allow = async (models) => { if (models) t.script.models = models; else delete t.script.models; await page.evaluate(() => window.NG.AI.capsLoad(true)); };

  step('고른 적이 없는 기기: Opus, 생각 깊이 high');
  await settings();
  eq(await chips(), [['opus', true, 'true', false], ['sonnet', false, 'false', false]], '설정의 모델 칸: Opus 가 켜져 있고 둘 다 고를 수 있다');
  ok(/Opus는 정리한 글이 가장 자세하고 정확합니다\. Sonnet은 정리 비용이 절반 이하/.test(await hint()) && !/허용한 모델만/.test(await hint()), '두 모델의 차이를 알린다', await hint());
  eq(await pick(), [null, 'opus', OPU], '저장된 고름은 없다');
  let r = await again('a');
  eq(r.sent, [['store', 'organize', 'opus-5-6', 'high', 200], ['store', 'plan', 'opus-5-6', 'medium', 200]], '정리는 high, 계획은 medium 으로 저장 서버에');
  ok(/Opus 5\.6/.test(r.card) && r.model === OPU, '검토 화면이 정리한 모델을 알린다', r.card);

  step('Sonnet 을 고르면 정리를 medium 으로 보낸다');
  await settings(); await page.fill('#crm-url', 'https://crm.example.test');   // 저장하기 전인 칸
  await page.locator('.model-fld [data-act="aiModel"][data-v="sonnet"]').click(); await t.sleep(200);
  eq([await chips(), await pick()], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], ['sonnet', 'sonnet', SON]], 'Sonnet 칸이 켜지고 이 기기에 저장된다');
  eq((await draft())[0], 'https://crm.example.test', '모델을 골라도 저장 전인 칸은 그대로다(연결 상태 카드만 다시 그린다)');
  r = await again('b');
  eq(r.sent, [['store', 'organize', 'sonnet-5-6', 'medium', 200], ['store', 'plan', 'sonnet-5-6', 'medium', 200]], '정리도 계획도 medium');
  ok(/Sonnet 5\.6/.test(r.card) && r.model === SON, '검토 화면이 Sonnet 으로 정리했다고 알린다', r.card);
  await t.reload(); await settings(); eq((await chips())[1], ['sonnet', true, 'true', false], '앱을 다시 열어도 고른 모델이 남는다');

  step('저장 서버가 Sonnet 만 허용: Opus 를 골라 둔 기기도 처음부터 Sonnet 으로 보낸다');
  await page.locator('.model-fld [data-act="aiModel"][data-v="opus"]').click(); await t.sleep(200); eq((await pick())[0], 'opus', '(Opus 로 돌려 둔다)');
  await allow([SON, 'claude-haiku-5-5']); await settings();
  eq(await chips(), [['opus', false, 'false', true], ['sonnet', true, 'true', false]], 'Opus 칸은 고를 수 없고 Sonnet 이 켜져 있다');
  ok(/^저장 서버에서 허용한 모델만 고를 수 있습니다\./.test(await hint()), '왜 못 고르는지 알린다', await hint());
  eq(await pick(), ['opus', 'opus', SON], '골라 둔 값(Opus)은 지우지 않는다');
  r = await again('c');
  eq(r.sent, [['store', 'organize', 'sonnet-5-6', 'medium', 200], ['store', 'plan', 'sonnet-5-6', 'medium', 200]], 'Opus 요청은 어느 서버로도 나가지 않는다(먼저 부딪히고 넘어가지 않는다)');

  step('화면이 옛 목록으로 그려져 있을 때 허용되지 않는 칸을 눌러도 골라지지 않고, 화면이 지금 값으로 바뀐다');
  await allow(null); await settings(); await page.locator('.model-fld [data-act="aiModel"][data-v="sonnet"]').click(); await t.sleep(200);
  eq([await chips(), await pick()], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], ['sonnet', 'sonnet', SON]], '(둘 다 허용일 때 Sonnet 을 골라 둔다)');
  await fill('NGIB1.T1');
  await allow([SON]);   // 서버가 Sonnet 만 허용하게 바뀌었고 앱도 알았지만, 화면은 아직 다시 그려지지 않았다
  eq((await chips())[0], ['opus', false, 'false', false], '(화면의 Opus 칸은 아직 눌리는 모양이다)');
  await page.locator('.model-fld [data-act="aiModel"][data-v="opus"]').click(); await t.sleep(200);
  eq([await chips(), await pick()], [[['opus', false, 'false', true], ['sonnet', true, 'true', false]], ['sonnet', 'sonnet', SON]], '골라지지 않는다: 저장된 값은 Sonnet 그대로이고 Opus 칸이 고를 수 없게 바뀐다');
  eq(await draft(), ['https://crm.example.test', 'NGIB1.T1', ''], '저장 전인 칸은 그대로다');

  step('저장 서버가 Opus 만 허용: Sonnet 을 골랐어도 Opus 로, 다시 둘 다 풀리면 고른 대로');
  await allow([OPU]); await settings();
  eq(await chips(), [['opus', true, 'true', false], ['sonnet', false, 'false', true]], 'Sonnet 칸은 고를 수 없고 Opus 가 켜져 있다');
  await fill('NGIB1.T2');
  await page.locator('.model-fld [data-act="aiModel"][data-v="opus"]').click(); await t.sleep(200);   // 서버가 정해 줘서 켜져 있는 칸을 눌러 본다
  eq([await chips(), await pick()], [[['opus', true, 'true', false], ['sonnet', false, 'false', true]], ['sonnet', 'sonnet', OPU]], '켜져 있는 칸을 눌러도 골라 둔 값(Sonnet)은 바뀌지 않는다');
  eq(await draft(), ['https://crm.example.test', 'NGIB1.T2', ''], '저장 전인 칸은 그대로다');
  r = await again('d'); eq(r.sent, [['store', 'organize', 'opus-5-6', 'high', 200], ['store', 'plan', 'opus-5-6', 'medium', 200]], 'Opus 로 high');
  await allow(null); await settings();
  eq([await chips(), await pick()], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], ['sonnet', 'sonnet', SON]], '서버가 풀면 골라 둔 Sonnet 으로 돌아온다');
  ok(!/허용한 모델만/.test(await hint()), '못 고른다는 말이 사라진다', await hint());

  step('앱을 연 채 서버에서 허용 모델을 바꾸면: 설정 화면에 들어올 때와 앱으로 돌아올 때 화면이 따라온다');
  const vers = () => t.requests('ver').length, later = (min) => page.evaluate((ms) => { const d = Date.now; Date.now = () => d() + ms; }, min * 60000);   // 시계를 앞으로 돌린다(폰을 그만큼 두었다)
  let n = vers();
  t.script.models = [OPU];   // 서버만 바뀌었다. 앱은 아직 모른다
  await later(9); await settings(); await t.sleep(300);
  eq([await chips(), vers() - n], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], 0], '물은 지 9분: 서버에 다시 묻지 않는다(화면은 조금 전 값)');
  await later(2); await settings();
  await t.until(async () => (await chips())[1][3] === true, 8000, '설정 화면에 들어오면 다시 물어 화면이 바뀐다');
  eq([await chips(), vers() - n, await pick()], [[['opus', true, 'true', false], ['sonnet', false, 'false', true]], 1, ['sonnet', 'sonnet', OPU]], 'Opus 가 켜지고 Sonnet 은 고를 수 없다(서버에는 한 번만 물었다)');
  ok(/^저장 서버에서 허용한 모델만 고를 수 있습니다\./.test(await hint()), '안내도 함께 바뀐다', await hint());
  await settings(); await t.sleep(300); eq(vers() - n, 1, '곧바로 다시 들어와도 또 묻지 않는다');
  delete t.script.models; await later(11); n = vers();
  await page.fill('#crm-url', 'https://crm.example.test'); await page.fill('#ib-code', 'NGIB1.TEST');   // 저장하기 전인 칸. 커서는 인바디 코드 칸에 있다
  eq(await draft(), ['https://crm.example.test', 'NGIB1.TEST', 'ib-code'], '(칸에 적어 두었다)');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // 설정 화면을 둔 채 다른 앱에 갔다 돌아왔다
  await t.until(async () => (await chips())[1][3] === false, 8000, '앱으로 돌아오면 다시 물어 화면이 바뀐다(칸을 치는 중이어도)');
  eq([await chips(), vers() - n], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], 1], '서버가 풀었으면 골라 둔 Sonnet 이 다시 켜진다');
  eq(await draft(), ['https://crm.example.test', 'NGIB1.TEST', 'ib-code'], '저장 전인 칸의 글과 커서는 그대로다(연결 상태 카드만 다시 그린다)');
  await page.evaluate(() => document.activeElement.blur()); t.script.models = [OPU]; await later(11); n = vers();   // 칸에서 손을 뗀 뒤에 돌아왔을 때도 같다
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await t.until(async () => (await chips())[1][3] === true, 8000, '앱으로 돌아오면 다시 물어 화면이 바뀐다(칸에서 손을 뗀 뒤)');
  eq([await chips(), vers() - n, await draft()], [[['opus', true, 'true', false], ['sonnet', false, 'false', true]], 1, ['https://crm.example.test', 'NGIB1.TEST', '']], '카드는 바뀌고 저장 전인 칸은 그대로다');
  ok(await page.evaluate(() => document.querySelectorAll('#conn-card').length === 1 && !!document.getElementById('imp-file') && !!document.getElementById('mrg-file')), '연결 상태 카드는 하나이고 백업 파일 고르기 칸도 그대로 있다');

  delete t.script.models; await later(11); await t.act('tableSheet').click(); await page.waitForSelector('#tbl-text'); await page.fill('#tbl-text', '붙여 넣던 표');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await t.until(async () => (await chips())[1][3] === false, 8000, '창이 열려 있어도 그 뒤의 카드는 바뀐다');
  eq([await chips(), await page.inputValue('#tbl-text')], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], '붙여 넣던 표'], '열려 있는 창과 적던 글은 그대로다'); await t.closeSheet();
  await t.go('#/'); await later(11); n = vers(); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await t.sleep(400);
  eq(vers() - n, 0, '설정 화면이 아닐 때는 돌아왔다고 묻지 않는다(정리하기 직전에 묻는다)');

  step('"연결 확인"을 눌러도 연결 상태 카드만 바뀐다: 확인하는 동안 적은 칸도 지워지지 않는다');
  const conn = () => page.$$eval('#conn-card .conn', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  n = vers(); await settings(); await t.until(() => vers() === n + 1, 8000, '설정 화면에 들어오며 서버에 한 번 묻는다'); await t.sleep(200);
  await page.fill('#crm-url', 'https://crm.example.test'); await page.fill('#ib-code', 'NGIB1.TEST');
  t.okNet.push(['/stt', 400]);   // 받아쓰기 확인은 빈 음성을 보내 400(빈 음성)을 받으면 준비된 것으로 본다
  const btn = () => page.evaluate(() => { const b = document.querySelector('#conn-card [data-act="connCheck"]'); return [b.textContent.trim(), b.disabled]; });
  n = vers(); await hold(); await t.act('connCheck').click(); await t.sleep(150);
  eq(await btn(), ['확인 중', true], '확인이 도는 동안 단추가 "확인 중"으로 바뀌고 다시 눌리지 않는다');
  await page.fill('#crm-url', 'https://crm2.example.test');   // 확인이 끝나기 전에 주소를 고쳐 적는다
  await release();
  await t.until(async () => (await btn())[0] === '연결 확인' && (await conn()).some((x) => /^AI 정리 서버.*준비됨/.test(x)), 20000, '연결 확인이 끝난다');
  ok((await conn()).some((x) => /^받아쓰기 서버.*준비됨/.test(x)) && (await conn()).some((x) => /^새 AI 모델.*준비됨/.test(x)), '확인 결과가 카드에 나온다', JSON.stringify(await conn()));
  eq([vers() - n, (await draft()).slice(0, 2)], [1, ['https://crm2.example.test', 'NGIB1.TEST']], '서버에 바로 다시 물었고, 저장 전인 칸은 그대로다');
  await fill('NGIB1.T3'); n = vers(); await t.act('connCheck').click();
  await t.until(async () => vers() === n + 1 && (await btn())[0] === '연결 확인', 20000, '한 번 더 누른 연결 확인이 끝난다');
  eq(await draft(), ['https://crm.example.test', 'NGIB1.T3', ''], '칸에서 손을 뗀 뒤에 끝나도 그대로다');
  // 확인이 끝나기 전에 다른 화면으로 갔으면, 확인이 끝나도 그 화면을 다시 그리지 않는다(그 화면에 표시를 해 두고 남아 있는지 본다)
  n = vers(); await hold(); await t.act('connCheck').click(); await t.sleep(150); await t.go('#/');
  await page.evaluate(() => { document.getElementById('app').firstElementChild.setAttribute('data-kept', '1'); });
  const calls = t.aiCalls().length;
  await release(); await t.until(() => vers() === n + 1 && t.aiCalls().length > calls, 20000, '다른 화면에 있는 동안 연결 확인이 끝까지 돈다'); await t.sleep(500);
  ok(await page.evaluate(() => !!document.querySelector('#app > [data-kept]') && !document.getElementById('conn-card')), '연결 확인이 끝나도 지금 보고 있는 화면은 다시 그려지지 않는다');
  await t.go('#/settings'); await page.waitForSelector('.model-fld');
  await t.until(async () => (await btn())[0] === '연결 확인' && (await conn()).some((x) => /^새 AI 모델.*준비됨/.test(x)), 20000, '설정 화면에 돌아오면 확인 결과가 보인다');
  delete t.script.models; await page.evaluate(() => window.NG.AI.capsLoad(true)); await settings();
  eq([await chips(), await pick()], [[['opus', false, 'false', false], ['sonnet', true, 'true', false]], ['sonnet', 'sonnet', SON]], '(서버를 다시 풀어 둔다)');

  step('"연결 확인"에서 저장 서버의 답을 듣지 못하면 그렇다고 보이고, 조금 전에 들은 답(허용 모델)은 그대로 쓴다');
  const engine = () => page.$$eval('#conn-card .conn', (l) => { const x = l.find((y) => /^받아쓰기 엔진/.test(y.textContent)); return [x.querySelector('.conn-v').textContent, x.querySelector('.dot').className]; }), READY = ['ElevenLabs → Groq', 'dot good'], isVer = /\/__w\/__ver(?:\?|$)/, only = [['opus', true, 'true', false], ['sonnet', false, 'false', true]];
  await allow([OPU]); await settings(); eq([await engine(), await chips()], [READY, only], '(서버가 Opus 만 허용한다고 들었다)');
  t.okNet.push(['/__ver', 'net']); await t.ctx.route(isVer, (route) => route.abort()); await fill('NGIB1.T4');
  await t.act('connCheck').click(); await t.until(async () => (await engine())[0] === '확인하지 못했습니다' && (await btn())[0] === '연결 확인', 20000, '연결 확인이 끝난다');
  eq([await engine(), await chips(), await pick(), await draft()], [['확인하지 못했습니다', 'dot bad'], only, ['sonnet', 'sonnet', OPU], ['https://crm.example.test', 'NGIB1.T4', '']], '엔진 줄만 바뀐다: 허용하지 않은 모델로 보내지 않는다');
  await t.ctx.unroute(isVer); t.script.mode = 'v2'; await allow(null); await settings();   // 새 받아쓰기 키를 빼 둔 서버
  eq([await engine(), (await chips())[1]], [['Groq large-v3 (새 키를 넣으면 Microsoft MAI)', 'dot off'], ['sonnet', true, 'true', false]], '그 뒤에 새 답을 들으면 그 답을 보인다'); t.script.mode = 'scribe';

  step('앱을 막 연 뒤 서버의 첫 답이 늦게 와도 연결 상태 카드만 다시 그린다');
  let letGo = null; const held = new Promise((r) => { letGo = r; });
  await t.ctx.route(isVer, async (route) => { await held; await route.continue().catch(() => { }); });   // 느린 망: 서버의 첫 답을 붙잡아 둔다
  await t.go('#/'); await page.evaluate(() => sessionStorage.removeItem('ngpt_caps')); await t.reload();   // 새로 연 앱: 서버에 대해 아는 것이 없다
  await page.locator('nav.tabs a[href="#/settings"]').click(); await page.waitForSelector('#ib-code'); await fill('NGIB1.T5');
  eq(await engine(), ['확인 전', 'dot off'], '(아직 답이 없다)'); n = vers(); t.script.models = [OPU]; letGo();
  await t.until(async () => (await chips())[1][3] === true, 8000, '첫 답이 오면 카드가 바뀐다');
  eq([await engine(), vers() - n, await draft()], [READY, 1, ['https://crm.example.test', 'NGIB1.T5', '']], '저장 전인 칸은 그대로다(물음도 한 번뿐이다)');
  await t.ctx.unroute(isVer); await allow(null);

  step('CRM 주소만 저장해 둔 채 설정 화면에서 앱을 새로 열어도 주소가 칸에 보이고, 열쇠만 적어 저장하면 주소가 남는다');
  const crm = () => page.evaluate(() => { const c = window.NG.CRM.conf(); return [document.getElementById('crm-url').value, c.url, c.hasKey]; }), URL1 = 'https://crm.example.test', save = async () => { await t.act('crmSave').click(); await t.sleep(300); };
  await settings(); await page.fill('#crm-url', URL1); await save(); eq(await crm(), [URL1, URL1, false], '(주소만 저장했다)');
  await t.reload(); await page.waitForSelector('#crm-url'); await t.until(async () => (await crm())[0] === URL1, 8000, '새로 열면 저장해 둔 주소가 칸에 채워진다'); await t.sleep(300);
  eq(await crm(), [URL1, URL1, false], '새로 연 설정 화면'); await page.evaluate(() => { window.NG.CRM.ping = () => Promise.resolve({ ok: true }); });   // 연결이 되는지는 여기서 보지 않는다(바깥 주소를 부르지 않게)
  await page.fill('#crm-key', 'test-only'); await save(); eq(await crm(), [URL1, URL1, true], '열쇠만 적어 저장해도 주소가 남아 연결된다');
  await page.fill('#crm-url', ''); await save(); eq(await crm(), ['', '', false], '(주소를 비우고 저장하면 연결이 꺼진다)');

  step('앱이 쓰는 모델이 서버 목록에 하나도 없으면 고른 그대로 보내고 다음 길로 넘어간다');
  await allow(['claude-opus-5-5']); await settings();
  eq(await chips(), [['opus', false, 'false', false], ['sonnet', true, 'true', false]], '둘 다 고를 수 있다');
  t.okNet.push(['/claude', 400]);
  r = await again('e');
  eq(r.sent, [['store', 'organize', 'sonnet-5-6', 'medium', 400], ['pass', 'organize', 'sonnet-5-6', 'medium', 200], ['store', 'plan', 'sonnet-5-6', 'medium', 400], ['pass', 'plan', 'sonnet-5-6', 'medium', 200]], '저장 서버가 거절하면 AI 전용 서버로(모델과 생각 깊이는 그대로)');
});
