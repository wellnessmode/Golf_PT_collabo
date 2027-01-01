#!/usr/bin/env node
/* ZZC) 일지가 맞게 적혔는지 보는 확인 기록(/pt-look)과 저절로 늘어나는 운동 이름(/pt-words). 폰 두 대와 진짜 워커 코드로 본다:
 *      예전 문구(5판)로 서명한 회원에게는 일주일에 한 번만 묻고, 그 회원의 수업은 녹음 상태의 숫자만 올라간다 · 새 문구로 서명한 뒤의 수업은 글과 일지가 이름 없이 올라간다 ·
 *      잘못 들린 이름을 고쳐 확정하면 다른 선생님의 폰이 그 이름을 알고, 받아쓰기와 AI 정리에도 함께 나간다 · 동의를 철회하면 올라간 기록이 지워진다 */
'use strict';
const D = require('./data'), P = require('./phones-lib'), { kindOf } = require('./server');
const SAID = '빅토리아 스탭', NAME = '빅토리 스텝', TALK = '자 이번에는 ' + SAID + ' 열두 개씩 두 세트 갈게요. 하나 둘 셋 넷 다섯 여섯. 문가온 님 무릎이 발끝을 넘지 않게 천천히 내려가세요. 어제 오나래 님도 이거 하셨어요.';
const up = { mai: [], org: [], names: [] }; let aiName = SAID, talk = TALK;
const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
const said = (b, o) => { const usage = { input_tokens: 2000, output_tokens: 500 }, text = JSON.stringify(o); return b.stream ? new Response(require('./server').sseBytes(b.model, text, 'end_turn', usage, -1), { status: 200, headers: { 'content-type': 'text/event-stream' } }) : J({ id: 'm', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage }); };
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const url = String(typeof input === 'string' ? input : input.url), h = new URL(url).host;
  if (h === 'openrouter.ai') { up.mai.push(init.body && init.body.getAll ? init.body.getAll('keyterms[]') : null); return J({ text: talk, usage: { seconds: 10, cost: 0.0003 } }); }
  if (h !== 'api.anthropic.com') throw new Error('시험에서 정하지 않은 바깥 주소: ' + h);
  const b = JSON.parse(init.body), k = kindOf(b.system), user = b.messages[0].content, inp = JSON.parse(typeof user === 'string' ? user : user[0].text);
  if (k === 'organize') { up.org.push(inp); return said(b, D.organize({ exercises: [D.ex({ name: aiName, part: '하체', said_as: SAID, quote: '이번에는 ' + SAID + ' 열두 개씩 두 세트 갈게요', seg: 1, sets: [{ w: null, r: 12 }, { w: null, r: 12 }], fix: '무릎이 발끝을 넘지 않게 천천히 내려갑니다.' })] })); }
  if (k === 'plan') return said(b, D.PLAN);
  up.names.push(inp.names.map((x) => x.name)); return said(b, { names: inp.names.map((x) => ({ i: x.i, v: 'ok', same_as: '', part: '하체', unit: 'rep' })) });   // 새 이름을 AI에 묻는 요청
};

require('./lib').flow('zzc-names', '일지 확인 기록과 저절로 늘어나는 운동 이름', { real: P.real }, async (t) => {
  const { ok, eq, step } = t, now = Date.now(), set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.1' });
  t.secrets.texts = [TALK]; t.secrets.priv.push('test-or', 'test-ant'); t.secrets.names.push('문가온', '정다솜');   // 이름이 '회원'인 회원은 없다: 성만 적어 둔 것과 구별되지 않아 가릴 것이 없는 이름이 된다
  const mem = (id, name, v) => D.member17(id, name, { consent: D.consent(v, now - 40 * D.DAY) });
  const { boss, bucket } = await P.two(t, { settings: set, members: [mem('m_a', '문가온', 5), mem('m_b', '오나래', 6)], ledger: [D.added('m_a', 30, now - 60 * D.DAY)] }, { settings: set, members: [mem('m_z', '정다솜', 6)], ledger: [D.added('m_z', 10, now - 60 * D.DAY)] }, false, null, { OPENROUTER_API_KEY: 'test-or', ANTHROPIC_API_KEY: 'test-ant' });
  const recs = () => bucket.keys('__meta/ptlook/20').map((k) => ({ id: /\d-(.+)\.json$/.exec(k)[1], r: bucket.json(k), t: JSON.stringify(bucket.json(k)) })), rec1 = (id) => recs().filter((x) => x.id === id)[0];
  const lesson = async (p) => {   // 녹음을 조금 하고 끝내 정리까지 기다린다
    await p.wait(() => /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(), null, 12000, '녹음 켜짐');
    const sid = await p.page.evaluate(() => window.NG.M.live().id); await p.segAge(2500); await p.endLesson(); await p.waitAi(sid, 'ok'); return sid;
  };

  step('새 판의 안내: 일지를 저절로 확인하는 것과 이름을 기억하는 것');
  await t.wait(() => window.NG.AI.lookV() && window.NG.AI.wordsV(), null, 8000, '서버에 두 길이 있는 것을 안다'); await t.go('#/members'); await t.go('#/home');
  { const n = await t.text('#news'); ok(/운동 목록에 없는 이름도 앱이 기억합니다/.test(n) && /동의 문구가 6판으로 바뀌었습니다.*이름을 뺀 받아쓴 글과 일지를 30일 동안/.test(n), '첫 화면의 안내', n); await t.shot('0-news'); await t.act('newsOk').click(); await t.wait(() => !document.querySelector('#news'), null, 3000, '안내가 사라짐'); eq(await t.page.evaluate(() => window.NG.S.set.newsApp), '2.2.3'); }

  step('5판으로 서명한 회원: 무엇이 바뀌었는지 묻는다. 다음에 받기로 하면 바로 수업을 시작한다');
  await t.tapStart('m_a'); await t.sheet(/동의 문구가 바뀌었습니다.*이름을 빼고 30일 동안 저장 서버에 두고, 맞게 적혔는지 확인합니다.*새 문구로 동의 받기.*다음에 받고 수업 시작/); await t.shot('1-ask');
  eq(await t.page.evaluate(() => [!!window.NG.M.live(), window.NG.Rec.isOn()]), [false, false], '고르기 전에는 시작하지 않는다'); await t.sheetAct('startOld').click(); const s1 = await lesson(t);
  await t.until(() => rec1(s1), 9000, '확인 기록이 올라감');
  { const x = rec1(s1); eq([x.r.full, x.r.cs, x.r.ai.st, x.r.tx.length, x.r.tx[0].eng], [0, 5, 'ok', 1, 'microsoft/mai-transcribe-2.5']); ok(!/빅토리|무릎|문가온|"txt"|"entries"/.test(x.t) && x.r.snd.length === 1 && x.r.snd[0].chars > 40, '숫자만: 글도 운동 이름도 회원 이름도 없다', x.t); }
  await t.go('#/member/m_a'); await t.act('startFor', '[data-id="m_a"]').click(); await t.wait(() => /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(), null, 9000, '이레 안에는 묻지 않고 시작'); await t.page.evaluate(async () => { const N = window.NG, id = N.M.live().id; await N.Rec.stop(); await N.M.deleteSession(id); location.hash = '#/home'; });

  step('이레가 지나 다시 물었을 때 새 문구로 서명하면 그 수업부터 글과 일지가 올라간다. 회원 이름은 뺀다');
  await t.page.evaluate((d) => { window.NG.S.set.csLook.m_a = Date.now() - 8 * d; return window.NG.M.saveSet(); }, D.DAY); await t.tapStart('m_a'); await t.sheet(/새 문구로 동의 받기/); await t.sheetAct('csStart').click(); await t.page.waitForSelector('#sign');
  { const c = await t.text('#app'); ok(/기록 확인: 일지가 맞게 적혔는지 확인하고.*이름을 뺀 받아쓴 글과 수업일지를 저장 서버\(Cloudflare\)에도 둡니다.*30일이 지나면 지웁니다/.test(c) && /동의 문구 6판/.test(c), '동의서에 확인 기록의 내용이 있다', c.slice(500, 1300)); await t.shot('2-consent'); }
  await t.consent('m_a'); const s2 = await lesson(t); await t.until(() => rec1(s2), 9000, '확인 기록이 올라감');
  { const x = rec1(s2); eq([x.r.full, x.r.cs, x.r.txt.length, x.r.entries.map((e) => [e.name, e.need])], [1, 6, 1, [[SAID, 1]]]); ok(x.r.txt[0].indexOf(SAID) > 0 && / 회원 님 무릎이 발끝을/.test(x.r.txt[0]) && /어제 다른 회원 님도/.test(x.r.txt[0]) && !/문가온|오나래/.test(x.t), '글이 이름 없이 올라간다. 말 속에 나온 다른 회원의 이름도 뺀다', x.r.txt); eq(rec1(s1).r.full, 0, '앞의 수업은 그대로 숫자만'); }

  step('잘못 들린 이름을 고쳐 확정한다: 센터의 이름이 된다');
  await t.answer(SAID, 'renameEx'); ok(!/빅토리/.test(await t.text('#rn-list')), '아직 모르는 이름이다', await t.text('#rn-list'));
  await t.page.fill('#rn-name', '스텝업'); eq(await t.page.locator('#rn-list .chip', { hasText: /^바벨 스텝업$/ }).count(), 1, '치는 대로 목록에서 찾아 준다'); await t.page.fill('#rn-name', NAME); await t.sheetAct('renameSave').click(); await t.sleep(500);
  await t.answer(NAME, 'aiOk'); await t.act('finalize').click(); await t.wait((id) => window.NG.M.session(id).status === 'done', s2, 9000, '확정');
  await t.until(() => rec1(s2) && rec1(s2).r.st === 'done', 9000, '확정한 일지로 바뀜'); eq(rec1(s2).r.entries.map((e) => [e.name, e.ren, e.need, e.did]), [[NAME, SAID, 0, 1]], '확인 기록에는 처음 들린 이름도 남는다');
  await t.until(() => up.names.length, 9000, '새 이름을 AI에 한 번 묻는다'); eq(up.names, [[NAME]]);

  step('다른 폰: 운동 추가에서 그 이름이 나온다');
  await boss.page.evaluate(() => window.NG.Look.sync(true)); eq(await boss.page.evaluate(() => [window.NG.L.learned().map((x) => [x.n, x.p]), window.NG.L.learnedFix()]), [[[NAME, '하체']], [[SAID, NAME]]]);
  aiName = NAME; talk = TALK.replace('문가온', '정다솜').replace(/ 어제.*/, ''); await boss.tapStart('m_z'); await boss.wait(() => /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(), null, 12000, '묻지 않고 시작(이미 6판)');
  await boss.act('addEx').click(); await boss.page.fill('#sheet-root [data-inp="exq"]', '빅토리'); eq(await boss.page.evaluate(() => [...document.querySelectorAll('#exlist .row')].map((x) => x.textContent)), ['“빅토리” 직접 추가목록에 없는 운동을 이 이름으로 추가합니다.', NAME + '센터에서 쓰는 이름하체']); await boss.shot('3-find'); await boss.closeSheet();

  step('그 폰의 수업: 받아쓰기와 AI 정리에 그 이름이 함께 나가고, 똑같이 잘못 들려도 맞는 이름의 제안이 된다');
  const m = up.mai.length, z = await lesson(boss); eq([up.mai[m][0], up.mai[m].length > 300, up.mai[m].some((w) => /회원/.test(w))], [NAME, true, false], '받아쓰기 엔진에 알려 준 말');
  { const o = up.org[up.org.length - 1]; eq([o.known_names.indexOf(NAME) >= 0, o.misheard[0], o.misheard.filter((x) => x.name === NAME).length], [true, { heard: SAID, name: NAME }, 1], 'AI 정리에 알려 준 말: 이 센터에서 배운 것이 먼저, 그다음 앱에 넣어 둔 본보기'); }
  eq([(await boss.cards()).map((c) => [c.name, c.need]), (await boss.s(z)).ai2.suspects.length], [[[NAME, true]], 0]); await boss.until(() => rec1(z), 9000, '이 수업도 올라감'); ok(!/정다솜/.test(rec1(z).t), '이름 없이');

  step('설정에서 두 가지가 돌고 있는 것이 보인다');
  await t.go('#/settings'); ok(/운동 이름 ?1,?\d{3}개 \(센터에서 배운 1개\) ?일지 확인 기록 ?모두 올림/.test(await t.text('#conn-card')), '연결 상태', await t.text('#conn-card')); await t.shot('4-settings');

  step('동의를 철회하면 그 회원의 확인 기록이 서버에서 지워진다. 다른 회원의 것은 그대로');
  await t.go('#/member/m_a'); await t.act('csOff').click(); await t.sheet(/동의 철회/); await t.sheetAct('csOffGo').click(); await t.until(() => recs().every((x) => x.id === z), 9000, '두 수업의 기록이 지워짐'); eq(recs().map((x) => x.id), [z]);
  { const all = bucket.keys('__meta/ptwords/').map((k) => JSON.stringify(bucket.json(k))).join('\n'); ok(all.indexOf(NAME) > 0 && !/문가온|정다솜|m_a|m_z/.test(all) && all.indexOf(s1) < 0 && all.indexOf(s2) < 0, '이름 목록에는 회원도 수업도 적히지 않는다', all.slice(0, 400)); }
});
