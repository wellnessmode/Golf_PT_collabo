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
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.0' }), members: [D.member17('m_a', '김회원', { consent: D.consent(4, Date.now()) })], sessions: [], ledger: [D.added('m_a', 20, Date.now())] });

  step('서버를 올리기 전에는 쓸 수 없다고 말한다');
  await t.go('#/home'); eq(await page.locator('#news').count(), 0, '2.0 의 안내를 본 폰에는, 비교할 수 있는 서버가 올라오기 전까지 안내가 없다');
  await t.go('#/settings'); await t.act('cmpSheet').click();
  await t.sheet(/저장 서버에 새 파일을 올린 뒤에 쓸 수 있습니다/);
  eq([await t.act('cmpMic').count(), sent().length], [0, 0], '녹음 단추가 없고 아무것도 보내지 않는다');
  await t.shot('1-old-server'); await shut();

  step('읽고, 무료·유료 엔진 여섯에 보내고, 나란히 본다');
  const LEG = await page.evaluate(() => window.NG.L.CMP_TEXTS[0].t);
  t.secrets.texts = [LEG];
  const FREE = '자유롭게 한 말입니다.', geo = { fail: { st: 400, w: 'geo', d: 'User location is not supported' } };
  t.script.cmp = {
    turbo: { text: '오늘은 하체부터 하겠습니다. 스쿼트 20kg로 12개씩 3세트 할게요. 랫풀다운 하고 다음은 레그 익스텐션 35kg로 15개 갑니다.', ms: 700, rd: 100 },
    large: { text: LEG.replace('두 세트 하고', '하고'), ms: 1900, wait: 400, rd: 100 },
    cf: [{ fail: { st: 400, bad: 1, d: 'invalid audio' } }, { text: LEG.replace('열다섯 개', '열여덟 개'), ms: 1500 }, { text: '' }, { text: FREE }, { text: LEG }],
    gemini: geo,
    mai: [{ text: LEG, ms: 2400 }, { text: '' }, { text: FREE }, { text: LEG }],
    scribe: [{ fail: { st: 401 } }, { text: LEG, ms: 3200 }, { text: '' }, { text: FREE }, { text: LEG, wait: 1500 }]
  };
  await t.act('cmpSheet').click();
  await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '서버에 다시 물어 새 엔진을 알아본다');
  const list = () => page.evaluate(() => Array.from(document.querySelectorAll('.cmp-eng .row')).map((x) => [x.querySelector('.row-t').firstChild.textContent.trim(), x.querySelector('.tag').textContent, x.querySelector('.row-r').textContent, /켜는 데 필요한 것/.test(x.textContent)]));
  await page.locator('.cmp-eng > summary').click();
  eq(await list(), [['Groq turbo', '무료 하루 2수업', '비교함', false], ['Groq large-v3', '무료 하루 2수업', '비교함', false], ['Cloudflare Whisper', '무료 하루 4수업', '비교함', false], ['Google Gemini', '시험은 무료', '비교함', false], ['Microsoft MAI 2.5', '유료', '비교함', false], ['ElevenLabs Scribe v3', '유료', '비교함', false], ['OpenAI gpt-transcribe', '유료', '꺼짐', true]], '무료와 유료를 갈라 보이고, 꺼진 엔진은 켜는 데 필요한 것을 적는다');
  ok(/녹음을 받는 회사: Groq, Cloudflare, Google, Microsoft, ElevenLabs\./.test(await t.text('#cmp-ctl')) && /아직 켜지 않은 엔진 1개/.test(await t.text('.cmp-eng > summary')), '녹음이 어느 회사로 가는지 말한다', await t.text('#cmp-ctl'));
  await t.shot('2-ready'); await page.locator('.cmp-eng > summary').click(); await say('legs', 2500); await t.shot('3-run'); await done(6);
  let l = await cards();
  eq(l.map((x) => x.slice(0, 3)), [['Microsoft MAI 2.5', '가장 정확', '11개 중 11개 맞음 · 글자 100%'], ['Groq large-v3', '', '11개 중 10개 맞음 · 글자 97%'], ['Cloudflare Whisper', '', '11개 중 10개 맞음 · 글자 99%'], ['Groq turbo', '', '11개 중 7개 맞음 · 글자 53%'], ['Google Gemini', '', '이 회사가 지금 서버가 있는 나라에서 온 요청을 받지 않습니다. 잠시 뒤 다시 보내 보세요. 계속되면 이 엔진은 지금 서버로 쓸 수 없습니다.'], ['ElevenLabs Scribe v3', '', '업체가 열쇠를 받지 않았습니다(401). 열쇠 값과 권한을 확인해 주세요.']], '잘 받아쓴 차례로 서고, 답하지 못한 엔진은 까닭을 말한다');
  eq([l[1][3], l[3][3]], [['놓친 말: 2세트'], ['놓친 말: 힙 쓰러스트, 60킬로, 10개, 2세트', '읽지 않은 말: 랫풀다운']], '놓친 말과 읽지 않은 말을 따로 말한다');
  ok(/^오늘은 하체부터/.test(l[3][4]), '받아쓴 글이 그대로 보인다', l[3][4]); await t.shot('4-result');
  ok(/지금 서버의 Groq 열쇠는 무료 요금제입니다\(엔진마다 하루 100번까지\)/.test(await t.text('#cmp-out')), '서버가 알려 준 한도로 Groq 의 요금제를 말한다', await t.text('#cmp-out'));
  let q = sent(); const kind = (w) => q.filter((r) => r.wav === w).map((r) => r.cmp).sort(), size = (w) => new Set(q.filter((r) => r.wav === w).map((r) => r.sha)).size;
  eq([kind(false), kind(true), size(false), size(true), q.every((r) => r.size > 1000 && r.prompt === undefined)], [['cf', 'gemini', 'large', 'scribe', 'turbo'], ['cf', 'mai'], 1, 1, true], '같은 녹음 하나를 엔진마다 한 번씩, 안내말 없이 보낸다. 폰의 형식을 받지 않는 엔진(MAI)과 거절한 엔진(Cloudflare)에는 WAV 로 바꿔 보낸다');

  step('답하지 못한 엔진만 다시 보낸다');
  eq(await page.locator('[data-act="cmpAgain"]').count(), 2, '답하지 못한 엔진 둘'); await t.act('cmpAgain', '[data-v="scribe"]').click(); await done(6); l = await cards();
  eq([l.slice(0, 3).map((x) => x.slice(0, 2)), await page.locator('[data-act="cmpAgain"]').count(), sent().length], [[['Microsoft MAI 2.5', '가장 정확'], ['ElevenLabs Scribe v3', '가장 정확'], ['Groq large-v3', '']], 1, 8], '한 번 더 보낸 답으로 다시 매긴다');
  eq((await runs()).map((x) => [x[0], Object.keys(x[1]).sort().map((k) => [k].concat(x[1][k].slice(0, 4)))]), [['legs', [['cf', 10, 11, 1, 99], ['large', 10, 11, 0, 97], ['mai', 11, 11, 0, 100], ['scribe', 11, 11, 0, 100], ['turbo', 7, 11, 1, 53]]]], '점수는 읽은 것 하나에 한 줄이고, 답하지 못한 엔진은 없다');
  ok(!(await page.evaluate(() => JSON.stringify(window.NG.S.set))).includes('무릎이 안으로'), '받아쓴 글은 남기지 않는다');

  step('결과를 복사한다');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x) => { window.__clip = x; return window.__no ? Promise.reject(new Error('no')) : Promise.resolve(); } } }); });
  await t.act('cmpCopy').click(); await t.wait(() => window.__clip, null, 3000, '복사'); const clip = await page.evaluate(() => window.__clip);
  ok(/^받아쓰기 비교 \d{4}-\d\d-\d\d · 하체 · \d+초 · 마이크 /.test(clip) && /\[ElevenLabs Scribe v3\] 유료 · 11\/11 · 글자 100% · 3\.2초\n오늘은 하체부터/.test(clip) && /\[Groq turbo\] 무료 한도 있음 · 7\/11 · 글자 53% · 놓침 힙 쓰러스트, 60킬로, 10개, 2세트 · 읽지 않은 말 랫풀다운 · 0\.7초/.test(clip) && /지금까지: Microsoft MAI 2\.5, ElevenLabs Scribe v3 점수가[^\n]+\nMicrosoft MAI 2\.5: 1번 · 맞힌 말 100%/.test(clip), '엔진마다 점수와 글이 들어 있다', clip);
  await page.evaluate(() => { window.__no = 1; }); await t.act('cmpCopy').click(); await page.waitForSelector('#cmp-copy-t');
  eq(await page.inputValue('#cmp-copy-t'), clip, '복사가 막힌 폰에서는 글을 펼쳐 준다');

  step('말없이 녹음하면 지어낸 말을 가려낸다');
  t.script.cmp.large = { text: '네 오늘은 여기까지 하고요.' }; t.script.cmp.turbo = { text: '시청해 주셔서 감사합니다.' };   // 앞의 것은 지어낸 말, 뒤의 것은 수업에서도 앱이 걸러 내는 말
  await say('quiet'); await done(6); l = await cards();
  eq(l.slice(0, 5).map((x) => [x[0], x[2], x[4]]), [['Groq turbo', '아무것도 적지 않음(맞음)', ''], ['Cloudflare Whisper', '아무것도 적지 않음(맞음)', ''], ['Microsoft MAI 2.5', '아무것도 적지 않음(맞음)', ''], ['ElevenLabs Scribe v3', '아무것도 적지 않음(맞음)', ''], ['Groq large-v3', '하지 않은 말을 적음', '네 오늘은 여기까지 하고요.']], '아무것도 적지 않은 엔진이 위에 선다');
  eq((await runs())[1], ['quiet', { turbo: [0], large: [15], cf: [0], mai: [0], scribe: [0] }], '적은 글자 수만 남긴다');

  step('자유롭게 말한 것은 점수를 매기지 않는다');
  await say('free'); await done(6); l = await cards();
  eq([l.map((x) => x[2]).join('').length > 0, l.filter((x) => x[4] === FREE).length, (await runs()).length], [true, 3, 2], '받아쓴 글만 나란히 보이고 남기는 점수가 없다');
  const table = () => page.evaluate(() => Array.from(document.querySelectorAll('#cmp-sum tbody tr')).map((r) => Array.from(r.children).map((c) => c.textContent)));
  eq(await table(), [['Microsoft MAI 2.5', '100%', '0개', '약 $44*', '1번 중 0번 지어냄', '100%', '1'], ['ElevenLabs Scribe v3', '100%', '0개', '약 $88', '1번 중 0번 지어냄', '100%', '1'], ['Groq large-v3', '91%', '0개', '약 $46', '1번 중 1번 지어냄', '97%', '1'], ['Cloudflare Whisper', '91%', '1개', '약 $18', '1번 중 0번 지어냄', '99%', '1'], ['Groq turbo', '64%', '1개', '약 $17', '1번 중 0번 지어냄', '53%', '1']], '지금까지의 점수와 한 달 값을 엔진마다 모아 보인다');
  eq(await t.text('.cmp-say2'), 'Microsoft MAI 2.5, ElevenLabs Scribe v3 점수가 비슷하게 가장 높습니다. 그중 Microsoft MAI 2.5 쪽이 가장 쌉니다. 무료로 쓸 수 있는 것 중에서는 Groq large-v3 점수가 가장 높습니다(맞힌 말 91%). 글을 바꿔 가며 세 번은 읽어야 믿을 수 있는 차이가 됩니다.', '유료와 무료에서 무엇이 나은지 한 문장으로 말한다');
  await t.shot('5-table');

  step('답을 기다리다 창을 닫아도 점수는 남고, 새로 열면 처음부터다');
  t.script.cmp.large = t.script.cmp.turbo = { text: LEG };
  await say('legs'); await t.wait(() => { const c = window.NG.ui.cmp; return c && c.ran === 'legs' && c.ids.length === 6 && c.ids.some((id) => c.res[id].st === 'run'); }, null, 8000, '보내는 중'); await shut();   // 앞의 결과 여섯 칸이 남아 있으므로 칸 수로는 알 수 없다
  await t.wait(() => (window.NG.S.set.sttCmp || []).length === 3 && Object.keys(window.NG.S.set.sttCmp[2].r).length === 5, null, 8000, '닫은 뒤에 온 답의 점수');
  await t.reload(); await t.go('#/settings'); await t.act('cmpSheet').click(); await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '다시 연 창');
  eq([await page.locator('.cmp-r').count(), (await table()).map((r) => r[6])], [0, ['2', '2', '2', '2', '2']], '앞의 결과는 없고 점수만 있다');

  step('점수 지우기는 두 번 눌러야 한다');
  await t.act('cmpClear').click(); eq([await t.text('[data-act="cmpClear"]'), (await runs()).length], ['한 번 더 누르면 지웁니다', 3], '한 번으로는 지우지 않는다');
  await t.act('cmpClear').click(); await t.wait(() => !document.querySelector('#cmp-sum table'), null, 3000, '점수 표가 사라짐');
  eq((await t.db('kv')).filter((x) => x.key === 'settings').map((x) => x.val.sttCmp), [[]], '저장된 점수도 지워진다'); await shut();

  step('안내 카드: 비교할 수 있는 서버가 올라오면 한 줄이 나오고, 확인하면 다시 나오지 않는다');
  await t.go('#/home'); await page.waitForSelector('#news');
  eq([await t.text('#news h2'), await page.locator('#news li').count(), /설정 → 마이크 → “받아쓰기 비교”/.test(await t.text('#news'))], ['2.1에서 달라진 점', 1, true], '2.0 의 안내를 본 폰에는 새로 더해진 것만'); await t.shot('6-news');
  await t.act('newsOk').click(); await t.wait(() => !document.querySelector('#news'), null, 3000, '안내가 사라짐');
  await t.reload(); await t.go('#/home'); await t.sleep(700); eq([await page.locator('#news').count(), await page.evaluate(() => window.NG.S.set.news)], [0, '2.1'], '다시 열어도 나오지 않는다');

  step('수업 중에는 열지 않는다');
  await t.startLesson('m_a'); await page.evaluate(() => window.NG.A.cmpSheet());
  ok(/진행 중인 수업을 마친 뒤에 비교해 주세요/.test(await toast()) && !(await page.locator('#cmp-ctl').count()), '수업 녹음을 건드리지 않는다', await toast());
});
