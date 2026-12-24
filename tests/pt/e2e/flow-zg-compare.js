#!/usr/bin/env node
/* ZG) 설정의 받아쓰기 비교: 선생님이 읽은 녹음 하나를 서버의 엔진 모두에 보내 나란히 보고 점수를 모은다. 옛 서버면 쓸 수 없다고 말한다 */
'use strict';
const D = require('./data');
require('./lib').flow('zg-compare', '받아쓰기 비교', { mode: 'groq' }, async (t) => {
  const { page, ok, eq, step } = t;
  // 엔진마다 한 줄: [이름, 꼬리표, 점수나 오류, 놓친 말/읽지 않은 말, 받아쓴 글]
  const cards = () => page.evaluate(() => Array.from(document.querySelectorAll('.cmp-r')).map((x) => { const q = (s) => Array.from(x.querySelectorAll(s)).map((e) => e.textContent.trim()); return [q('.cmp-h b')[0], q('.cmp-h .best')[0] || '', q('.cmp-s')[0] || q('.rec-err')[0] || '', q('.hint'), q('.tx')[0] || '']; }));
  const runs = () => page.evaluate(() => (window.NG.S.set.sttCmp || []).map((x) => [x.k, x.r])), sent = () => t.requests('stt').filter((r) => r.cmp), toast = () => t.text('#toast-root');
  const done = (n) => t.wait((k) => { const c = window.NG.ui.cmp; return c && c.phase === 'idle' && document.querySelectorAll('.cmp-r').length === k && !c.ids.some((id) => c.res[id].st === 'run'); }, n, 15000, '엔진 ' + n + '개의 답');
  const say = async (k, ms) => {   // 글을 고르고 녹음한다
    await t.act('cmpPick', '[data-v="' + k + '"]').click(); await t.act('cmpMic').click();
    await t.wait(() => window.NG.ui.cmp && window.NG.ui.cmp.phase === 'rec', null, 8000, '녹음 시작'); await t.sleep(ms || 1800); await t.act('cmpMic').click();
  };
  const shut = () => page.locator('.sheet-f [data-act="sheetClose"]').click();
  t.okNet.push(['/stt', 502], ['/stt', 501]);
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, Date.now()) })], sessions: [], ledger: [D.added('m_a', 20, Date.now())] });

  step('서버를 올리기 전에는 쓸 수 없다고 말한다');
  await t.go('#/settings'); await t.act('cmpSheet').click();
  await t.sheet(/저장 서버에 새 파일을 올린 뒤에 쓸 수 있습니다/);
  eq([await t.act('cmpMic').count(), sent().length], [0, 0], '녹음 단추가 없고 아무것도 보내지 않는다');
  await t.shot('1-old-server'); await shut();

  step('읽고, 엔진 셋에 보내고, 나란히 본다');
  const LEG = await page.evaluate(() => window.NG.L.CMP_TEXTS[0].t);
  t.secrets.texts = [LEG];
  t.script.cmp = {
    turbo: { text: '오늘은 하체부터 하겠습니다. 스쿼트 20kg로 12개씩 3세트 할게요. 랫풀다운 하고 다음은 레그 익스텐션 35kg로 15개 갑니다.', ms: 700 },
    large: { text: LEG.replace('두 세트 하고', '하고'), ms: 1900, wait: 400 },
    scribe: [{ fail: { st: 401 } }, { text: LEG, ms: 3200 }, { text: '' }, { text: '자유롭게 한 말입니다.' }, { text: LEG, wait: 1500 }]
  };
  await t.act('cmpSheet').click();
  await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '서버에 다시 물어 새 엔진을 알아본다');
  await t.shot('2-ready'); await say('legs', 2500); await t.shot('3-run'); await done(3);
  let l = await cards();
  eq(l.map((x) => x.slice(0, 3)), [['Groq large-v3', '가장 정확', '11개 중 10개 맞음 · 글자 97%'], ['Groq turbo', '', '11개 중 7개 맞음 · 글자 53%'], ['ElevenLabs Scribe v3', '', '업체가 열쇠를 받지 않았습니다(401). 열쇠 값과 권한을 확인해 주세요.']], '잘 받아쓴 차례로 서고, 답하지 못한 엔진은 까닭을 말한다');
  eq([l[0][3], l[1][3]], [['놓친 말: 2세트'], ['놓친 말: 힙 쓰러스트, 60킬로, 10개, 2세트', '읽지 않은 말: 랫풀다운']], '놓친 말과 읽지 않은 말을 따로 말한다');
  ok(/^오늘은 하체부터/.test(l[1][4]), '받아쓴 글이 그대로 보인다', l[1][4]); await t.shot('4-result');
  let q = sent();
  eq([q.map((r) => r.cmp).sort(), new Set(q.map((r) => r.size)).size, q.every((r) => r.size > 1000), q.map((r) => r.prompt === undefined)], [['large', 'scribe', 'turbo'], 1, true, [true, true, true]], '같은 녹음 하나를 엔진마다 한 번씩, 안내말 없이 보낸다');

  step('답하지 못한 엔진만 다시 보낸다');
  await t.act('cmpAgain').click(); await done(3); l = await cards();
  eq([l[0].slice(0, 3), l[1].slice(0, 2), await t.act('cmpAgain').count(), sent().length], [['ElevenLabs Scribe v3', '가장 정확', '11개 중 11개 맞음 · 글자 100%'], ['Groq large-v3', ''], 0, 4], '한 번 더 보낸 답으로 다시 매긴다');
  eq((await runs()).map((x) => [x[0], Object.keys(x[1]).sort().map((k) => [k].concat(x[1][k].slice(0, 4)))]), [['legs', [['large', 10, 11, 0, 97], ['scribe', 11, 11, 0, 100], ['turbo', 7, 11, 1, 53]]]], '점수는 읽은 것 하나에 한 줄이다');
  ok(!(await page.evaluate(() => JSON.stringify(window.NG.S.set))).includes('무릎이 안으로'), '받아쓴 글은 남기지 않는다');

  step('결과를 복사한다');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x) => { window.__clip = x; return window.__no ? Promise.reject(new Error('no')) : Promise.resolve(); } } }); });
  await t.act('cmpCopy').click(); await t.wait(() => window.__clip, null, 3000, '복사'); const clip = await page.evaluate(() => window.__clip);
  ok(/^받아쓰기 비교 \d{4}-\d\d-\d\d · 하체 · \d+초 · 마이크 /.test(clip) && /\[ElevenLabs Scribe v3\] 11\/11 · 글자 100% · 3\.2초\n오늘은 하체부터/.test(clip) && /\[Groq turbo\] 7\/11 · 글자 53% · 놓침 힙 쓰러스트, 60킬로, 10개, 2세트 · 읽지 않은 말 랫풀다운 · 0\.7초/.test(clip) && /지금까지\nElevenLabs Scribe v3: 1번 · 맞힌 말 100%/.test(clip), '엔진마다 점수와 글이 들어 있다', clip);
  await page.evaluate(() => { window.__no = 1; }); await t.act('cmpCopy').click(); await page.waitForSelector('#cmp-copy-t');
  eq(await page.inputValue('#cmp-copy-t'), clip, '복사가 막힌 폰에서는 글을 펼쳐 준다');

  step('말없이 녹음하면 지어낸 말을 가려낸다');
  t.script.cmp.large = { text: '네 오늘은 여기까지 하고요.' }; t.script.cmp.turbo = { text: '시청해 주셔서 감사합니다.' };   // 앞의 것은 지어낸 말, 뒤의 것은 수업에서도 앱이 걸러 내는 말
  await say('quiet'); await done(3); l = await cards();
  eq(l.map((x) => [x[0], x[2], x[4]]), [['Groq turbo', '아무것도 적지 않음(맞음)', ''], ['ElevenLabs Scribe v3', '아무것도 적지 않음(맞음)', ''], ['Groq large-v3', '하지 않은 말을 적음', '네 오늘은 여기까지 하고요.']], '아무것도 적지 않은 엔진이 위에 선다');
  eq((await runs())[1], ['quiet', { turbo: [0], large: [15], scribe: [0] }], '적은 글자 수만 남긴다');

  step('자유롭게 말한 것은 점수를 매기지 않는다');
  await say('free'); await done(3); l = await cards();
  eq([l.map((x) => x[2]), l[2][4], (await runs()).length], [['', '', ''], '자유롭게 한 말입니다.', 2], '받아쓴 글만 나란히 보이고 남기는 점수가 없다');
  const table = () => page.evaluate(() => Array.from(document.querySelectorAll('#cmp-sum tbody tr')).map((r) => Array.from(r.children).slice(0, 6).map((c) => c.textContent)));
  eq(await table(), [['ElevenLabs Scribe v3', '1', '100%', '0개', '100%', '1번 중 0번 지어냄'], ['Groq large-v3', '1', '91%', '0개', '97%', '1번 중 1번 지어냄'], ['Groq turbo', '1', '64%', '1개', '53%', '1번 중 0번 지어냄']], '지금까지의 점수를 엔진마다 모아 보인다');
  await t.shot('5-table');

  step('답을 기다리다 창을 닫아도 점수는 남고, 새로 열면 처음부터다');
  t.script.cmp.large = t.script.cmp.turbo = { text: LEG };
  await say('legs'); await t.wait(() => document.querySelectorAll('.cmp-r').length === 3, null, 8000, '보내는 중'); await shut();
  await t.wait(() => (window.NG.S.set.sttCmp || []).length === 3 && Object.keys(window.NG.S.set.sttCmp[2].r).length === 3, null, 8000, '닫은 뒤에 온 답의 점수');
  await t.reload(); await t.go('#/settings'); await t.act('cmpSheet').click(); await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '다시 연 창');
  eq([await page.locator('.cmp-r').count(), (await table()).map((r) => r[1])], [0, ['2', '2', '2']], '앞의 결과는 없고 점수만 있다');

  step('점수 지우기는 두 번 눌러야 한다');
  await t.act('cmpClear').click(); eq([await t.text('[data-act="cmpClear"]'), (await runs()).length], ['한 번 더 누르면 지웁니다', 3], '한 번으로는 지우지 않는다');
  await t.act('cmpClear').click(); await t.wait(() => !document.querySelector('#cmp-sum table'), null, 3000, '점수 표가 사라짐');
  eq((await t.db('kv')).filter((x) => x.key === 'settings').map((x) => x.val.sttCmp), [[]], '저장된 점수도 지워진다'); await shut();

  step('수업 중에는 열지 않는다');
  await t.startLesson('m_a'); await page.evaluate(() => window.NG.A.cmpSheet());
  ok(/진행 중인 수업을 마친 뒤에 비교해 주세요/.test(await toast()) && !(await page.locator('#cmp-ctl').count()), '수업 녹음을 건드리지 않는다', await toast());
});
