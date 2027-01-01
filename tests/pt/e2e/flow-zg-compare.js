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
  const quick = () => page.evaluate(() => { window.NG.L.CMP_TEXTS.forEach((x) => { x.min = 0; }); });   // 가짜 마이크로 짧게 녹음한 것도 보내게 한다(가장 짧은 길이는 아래에서 따로 본다)
  const shut = () => page.locator('.sheet-f [data-act="sheetClose"]').click();
  t.okNet.push(['/stt', 502], ['/stt', 501]);
  await t.ctx.addInitScript(() => { window.__wake = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wake++; return { addEventListener() { }, release() { window.__wake--; } }; } } }); });
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.0', newsApp: '2.3.0' }), members: [D.member17('m_a', '김회원', { consent: D.consent(4, Date.now()) })], sessions: [], ledger: [D.added('m_a', 20, Date.now())] });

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
    mai: [{ text: LEG, ms: 2400, usd: 0.0002 }, { text: '' }, { text: FREE }, { text: LEG }],
    scribe: [{ fail: { st: 401 } }, { text: LEG, ms: 3200 }, { text: '' }, { text: FREE }, { text: LEG, wait: 1500 }]
  };
  await t.act('cmpSheet').click();
  await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '서버에 다시 물어 새 엔진을 알아본다');
  const list = () => page.evaluate(() => Array.from(document.querySelectorAll('.cmp-eng .row')).map((x) => [x.querySelector('.row-t').firstChild.textContent.trim(), x.querySelector('.tag').textContent, x.querySelector('.row-r').textContent, /켜는 데 필요한 것/.test(x.textContent)]));
  await page.locator('.cmp-eng > summary').click();
  eq(await list(), [['Groq turbo', '무료 하루 2수업', '비교함', false], ['Groq large-v3', '무료 하루 2수업', '비교함', false], ['Cloudflare Whisper', '무료 하루 4수업', '비교함', false], ['Google Gemini', '시험은 무료', '비교함', false], ['Microsoft MAI 2.5', '유료', '비교함', false], ['ElevenLabs Scribe v3', '유료', '비교함', false], ['OpenAI gpt-transcribe', '유료', '꺼짐', true]], '무료와 유료를 갈라 보이고, 꺼진 엔진은 켜는 데 필요한 것을 적는다');
  ok(/회원 목소리가 들어가지 않게 해 주세요\. .*녹음을 받는 회사: Groq, Cloudflare, Google, Microsoft, ElevenLabs, OpenRouter\(중계\)\. 구글은 무료로 쓰는 동안 받은 소리를 제품 개선에 쓸 수 있습니다\./.test(await t.text('#cmp-ctl')) && /아직 켜지 않은 엔진 1개/.test(await t.text('.cmp-eng > summary')), '녹음이 어느 회사로 가는지 말한다', await t.text('#cmp-ctl'));
  await t.shot('2-ready'); await page.locator('.cmp-eng > summary').click();

  step('읽다 만 녹음과 버린 녹음은 보내지 않는다');
  await say('legs', 1500); await t.wait(() => /초뿐이라 보내지 않았습니다\. 글을 끝까지 읽어 주세요/.test((document.querySelector('#cmp-ctl .rec-err') || {}).textContent), null, 8000, '너무 짧은 녹음');
  await say('quiet', 1500); await t.wait(() => /초뿐이라 보내지 않았습니다\. 조금 더 길게 녹음해 주세요/.test((document.querySelector('#cmp-ctl .rec-err') || {}).textContent), null, 8000, '너무 짧은 말없이 녹음');
  await t.act('cmpPick', '[data-v="legs"]').click(); await page.setViewportSize({ width: 360, height: 560 });
  ok(await page.evaluate(() => { const r = document.querySelector('.sheet-f [data-act="cmpMic"]').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }), '작은 폰에서도 글을 굴리지 않고 녹음 단추가 보인다');
  await page.evaluate(() => new Promise((done) => { const tap = () => document.querySelector('[data-act="cmpMic"]').click(); tap(); const i = setInterval(() => { if (window.NG.ui.cmp.phase === 'rec') { clearInterval(i); tap(); setTimeout(done, 700); } }, 10); }));   // 멈추는 단추가 누른 자리에 나온다
  await t.wait(() => window.NG.ui.cmp.phase === 'rec' && window.__wake === 1, null, 8000, '두 번 톡톡 눌러도 바로 멈추지 않고, 녹음하는 동안 화면을 켜 둔다');
  const see = (h) => page.setViewportSize({ width: 360, height: h }).then(() => page.evaluate(() => { const b = document.getElementById('sheet-b'); b.scrollTop = 1e6; const r = ['cmpMic', 'cmpDrop'].map((a) => document.querySelectorAll('[data-act="' + a + '"]')), ok = (e) => { const x = e.getBoundingClientRect(), y = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return x.top > 0 && x.bottom <= innerHeight && e.contains(y); }; return [document.querySelectorAll('[data-act="cmpPick"]').length, r.map((x) => x.length).join(), r.every((x) => ok(x[0])), ok(document.getElementById('cmp-el'))]; }));
  eq([await see(560), await see(800)], [[0, '1,1', true, true], [0, '1,1', true, true]], '녹음하는 동안에는 글만 남고, 시간·멈춤·버리기는 작은 폰에서 글을 끝까지 굴려도 아래에 보인다'); await page.setViewportSize({ width: 390, height: 844 }); await t.sleep(500);   // 같은 자리에 새로 나온 단추는 0.45초 동안 눌리지 않는다(두 번 톡톡)
  await t.act('cmpDrop').click(); await t.wait(() => window.NG.ui.cmp.phase === 'idle' && !window.NG.Rec.clipOn() && window.__wake === 0, null, 8000, '버리고 처음으로');
  eq([sent().length, (await runs()).length, await page.locator('.cmp-r').count(), await t.act('cmpDrop').count(), await t.act('cmpMic').count()], [0, 0, 0, 0, 1], '아무것도 보내지 않고 다시 읽을 수 있다');
  await t.sleep(500); await t.act('cmpMic').click(); await t.wait(() => window.NG.ui.cmp.phase === 'rec' && window.NG.Rec.clipOn(), null, 8000, '다시 읽기'); await t.sleep(2000);
  await page.evaluate(() => window.NG.Rec.clip.stream.getTracks().forEach((x) => x.stop()));
  await t.wait(() => /녹음이 중간에 끊겨 보내지 않았습니다/.test((document.querySelector('#cmp-ctl .rec-err') || {}).textContent), null, 8000, '읽는 도중 마이크가 저절로 멎었다고 알린다');
  eq([sent().length, (await runs()).length], [0, 0], '읽다 끊긴 녹음을 끝까지 읽은 것처럼 채점하지 않는다'); await t.sleep(500);

  step('같은 녹음 하나를 여섯 엔진에 보낸다');
  await quick(); await say('legs', 2500); await t.shot('3-run'); await done(6);
  let l = await cards();
  eq(l.map((x) => x.slice(0, 3)), [['Microsoft MAI 2.5', '가장 정확', '11개 중 11개 맞음 · 글자 100%'], ['Groq large-v3', '', '11개 중 10개 맞음 · 글자 97%'], ['Cloudflare Whisper', '', '11개 중 10개 맞음 · 글자 99%'], ['Groq turbo', '', '11개 중 7개 맞음 · 글자 53%'], ['Google Gemini', '', '이 회사가 지금 서버가 있는 나라에서 온 요청을 받지 않습니다. 잠시 뒤 다시 보내 보세요. 계속되면 이 엔진은 지금 서버로 쓸 수 없습니다.'], ['ElevenLabs Scribe v3', '', '업체가 열쇠를 받지 않았습니다. 서버에 넣은 열쇠 값과 권한을 확인해 주세요.']], '잘 받아쓴 차례로 서고, 답하지 못한 엔진은 까닭을 말한다');
  eq([l[1][3], l[3][3]], [['놓친 말: 2세트'], ['놓친 말: 힙 쓰러스트, 60킬로, 10개, 2세트', '읽지 않은 말: 랫풀다운']], '놓친 말과 읽지 않은 말을 따로 말한다');
  ok(/^오늘은 하체부터/.test(l[3][4]), '받아쓴 글이 그대로 보인다', l[3][4]); await t.shot('4-result');
  ok(/지금 서버의 Groq 열쇠는 무료 요금제입니다\(엔진마다 하루 100번까지\)/.test(await t.text('#cmp-out')), '서버가 알려 준 한도로 Groq 의 요금제를 말한다', await t.text('#cmp-out'));
  let q = sent(); const kind = (w) => q.filter((r) => r.wav === w).map((r) => r.cmp).sort(), size = (w) => new Set(q.filter((r) => r.wav === w).map((r) => r.sha)).size;
  eq([kind(false), kind(true), size(false), size(true), q.every((r) => r.size > 1000 && r.prompt === undefined)], [['cf', 'gemini', 'large', 'scribe', 'turbo'], ['cf', 'mai'], 1, 1, true], '같은 녹음 하나를 엔진마다 한 번씩, 안내말 없이 보낸다. 폰의 형식을 받지 않는 엔진(MAI)과 거절한 엔진(Cloudflare)에는 WAV 로 바꿔 보낸다');

  step('답하지 못한 엔진만 다시 보낸다');
  eq(await page.locator('.cmp-r [data-act="cmpAgain"]').count(), 2, '답하지 못한 엔진 둘');
  await page.evaluate(() => { document.querySelector('#cmp-play audio').__mine = 1; }); await t.act('cmpAgain', '[data-v="scribe"]').click(); await done(6); l = await cards();
  ok(await page.evaluate(() => document.querySelector('#cmp-play audio').__mine === 1), '답이 와도 듣던 녹음이 끊기지 않는다');
  eq([l.slice(0, 3).map((x) => x.slice(0, 2)), await page.locator('.cmp-r [data-act="cmpAgain"]').count(), sent().length], [[['Microsoft MAI 2.5', '가장 정확'], ['ElevenLabs Scribe v3', '가장 정확'], ['Groq large-v3', '']], 1, 8], '한 번 더 보낸 답으로 다시 매긴다');
  eq((await runs()).map((x) => [x[0], Object.keys(x[1]).sort().map((k) => [k].concat(x[1][k].slice(0, 4)))]), [['legs', [['cf', 10, 11, 1, 99], ['large', 10, 11, 0, 97], ['mai', 11, 11, 0, 100], ['scribe', 11, 11, 0, 100], ['turbo', 7, 11, 1, 53]]]], '점수는 읽은 것 하나에 한 줄이고, 답하지 못한 엔진은 없다');
  ok(!(await page.evaluate(() => JSON.stringify(window.NG.S.set))).includes('무릎이 안으로'), '받아쓴 글은 남기지 않는다');

  step('결과를 복사한다');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x) => { window.__clip = x; return window.__no ? Promise.reject(new Error('no')) : Promise.resolve(); } } }); });
  await t.act('cmpCopy').click(); await t.wait(() => window.__clip, null, 3000, '복사'); const clip = await page.evaluate(() => window.__clip);
  ok(/^받아쓰기 비교 \d{4}-\d\d-\d\d · 하체 · \d+초 · 마이크 /.test(clip) && /\[ElevenLabs Scribe v3\] 유료 · 11\/11 · 글자 100% · 3\.2초\n오늘은 하체부터/.test(clip) && /\[Groq turbo\] 무료 한도 있음 · 7\/11 · 글자 53% · 놓침 힙 쓰러스트, 60킬로, 10개, 2세트 · 읽지 않은 말 랫풀다운 · 0\.7초/.test(clip) && /\n지금까지: 지금까지는 Microsoft MAI 2\.5, ElevenLabs Scribe v3 점수가 가장 높습니다\.[^\n]+\nMicrosoft MAI 2\.5: 1번 · 맞힌 말 100% · 읽지 않은 말 0개 · 글자 100%/.test(clip), '엔진마다 점수와 글이 들어 있다', clip.slice(-700));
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
  const NOT = ' · 말없이 1번 중 지어낸 적 없음';
  eq(await table(), [['Microsoft MAI 2.5글자 100%' + NOT, '100%', '0개', '$44*'], ['ElevenLabs Scribe v3글자 100%' + NOT, '100%', '0개', '$88'], ['Groq large-v3글자 97% · 말없이 1번 중 1번 지어냄', '91%', '0개', '$46'], ['Cloudflare Whisper글자 99%' + NOT, '91%', '1개', '$18'], ['Groq turbo글자 53%' + NOT, '64%', '1개', '$17']], '지금까지의 점수와 한 달 값을 엔진마다 모아 보인다');
  ok(/아래 엔진이 모두 들은 녹음 1번으로 셉니다/.test(await t.text('#cmp-sum')), '몇 번으로 센 점수인지 말한다', await t.text('#cmp-sum'));
  eq(await t.text('.cmp-say2'), '지금까지는 Microsoft MAI 2.5, ElevenLabs Scribe v3 점수가 가장 높습니다. 아직 1번 들은 점수라 고르기에는 이릅니다. 말이 없을 때 하지 않은 말을 적은 엔진이 있습니다: Groq large-v3. 글을 바꿔 가며 5번쯤 더 읽으면 믿을 수 있는 결과가 됩니다.', '한 번 읽은 것으로는 권하지 않고, 몇 번 더 읽으면 되는지 말한다');
  await t.shot('5-table');

  step('답을 기다리다 창을 닫아도 점수는 남고, 새로 열면 처음부터다');
  t.script.cmp.large = t.script.cmp.turbo = { text: LEG };
  await say('legs'); await t.wait(() => { const c = window.NG.ui.cmp; return c && c.ran === 'legs' && c.ids.length === 6 && c.ids.some((id) => c.res[id].st === 'run'); }, null, 8000, '보내는 중'); await shut();   // 앞의 결과 여섯 칸이 남아 있으므로 칸 수로는 알 수 없다
  await t.wait(() => (window.NG.S.set.sttCmp || []).length === 3 && Object.keys(window.NG.S.set.sttCmp[2].r).length === 5, null, 8000, '닫은 뒤에 온 답의 점수');
  await t.reload(); await t.go('#/settings'); await t.act('cmpSheet').click(); await t.wait(() => document.querySelector('[data-act="cmpMic"]'), null, 8000, '다시 연 창'); await quick();
  eq([await page.locator('.cmp-r').count(), (await table()).length, /모두 들은 녹음 2번으로 셉니다/.test(await t.text('#cmp-sum'))], [0, 5, true], '앞의 결과는 없고 점수만 있다');

  step('답하지 못한 엔진을 한꺼번에 다시 보내고, 잘못 읽은 녹음은 점수에서 뺀다');
  const keep = t.script.cmp; t.script.cmp = { turbo: { text: '' }, large: [{ fail: { st: 503 } }, { text: LEG }], cf: { text: '' }, gemini: geo, mai: [{ fail: { st: 0, err: 'timeout' } }, { text: LEG }], scribe: { text: LEG } };
  await say('legs'); await done(6); let n0 = sent().length;
  eq((await cards()).filter((x) => /답하지/.test(x[2])).map((x) => x[2]).sort(), ['이 업체가 시간 안에 답하지 않았습니다. 다시 보내 보세요.', '이 업체가 지금 답하지 못합니다(503). 조금 뒤 다시 보내 보세요.'], '까닭을 우리말로');
  await page.locator('#cmp-out [data-act="cmpAgain"][data-v=""]').click(); await done(6);
  eq([sent().slice(n0).map((r) => r.cmp).sort(), await page.locator('.cmp-r [data-act="cmpAgain"]').count(), await page.locator('#cmp-out [data-act="cmpAgain"][data-v=""]').count()], [['gemini', 'large', 'mai'], 1, 0], '셋을 한 번에 다시 보내고, 하나만 남으면 그 단추는 없다');
  eq([(await runs()).length, Object.keys((await runs())[3][1]).length], [4, 5], '점수가 한 줄 늘었다');
  await t.act('cmpSkip').click(); eq([(await runs()).length, /이 녹음은 점수에서 뺐습니다/.test(await t.text('#cmp-out')), await t.act('cmpSkip').count()], [3, true, 0], '그 녹음만 빠진다');
  await page.locator('.cmp-r [data-act="cmpAgain"]').click(); await done(6); eq((await runs()).length, 3, '빼고 나서 다시 보내도 점수에 들어오지 않는다');
  t.script.cmp = Object.fromEntries(Object.keys(keep).map((k) => [k, { text: '' }])); await say('legs'); await done(6); eq((await cards()).filter((x) => x[1]).length, 0, '하나도 맞히지 못했으면 “가장 정확”이 없다'); await t.act('cmpSkip').click(); t.script.cmp = keep;

  step('여러 번 읽으면 어느 엔진이 나은지 말한다');
  // [맞힌 말, 맞힐 말, 읽지 않은 말, 글자 %] 를 n 번 들은 것으로 두고 창을 다시 연다. q = 말없이 녹음한 것에서 적은 글자 수
  const verdict = async (n, r, q) => {
    await shut(); await page.evaluate((a) => { const S = window.NG.S, l = []; for (let i = 0; i < a.n; i++) l.push({ at: i, k: 'legs', r: a.r }); if (a.q) l.push({ at: 99, k: 'quiet', r: a.q }); S.set.sttCmp = l; }, { n, r, q });
    await t.act('cmpSheet').click(); await page.waitForSelector('#cmp-sum'); return t.text('.cmp-say2');
  };
  const R6 = { mai: [11, 11, 0, 99], scribe: [11, 11, 0, 98], large: [9, 11, 1, 90], turbo: [7, 11, 2, 80] };
  eq(await verdict(6, R6), 'Microsoft MAI 2.5, ElevenLabs Scribe v3 점수가 비슷하게 가장 높습니다. 그중 Microsoft MAI 2.5 쪽이 가장 쌉니다. 무료로 쓸 수 있는 것 중에서는 Groq large-v3 점수가 가장 높습니다(맞힌 말 82%).', '가장 나은 것, 그중 싼 것, 무료 중 나은 것');
  eq(await verdict(6, R6, { mai: [20], scribe: [0], large: [0] }), 'Microsoft MAI 2.5, ElevenLabs Scribe v3 점수가 비슷하게 가장 높습니다. 말이 없을 때 하지 않은 말을 적은 엔진이 있습니다: Microsoft MAI 2.5. 점수가 높으면서 지어내지 않은 엔진은 ElevenLabs Scribe v3 하나입니다. 무료로 쓸 수 있는 것 중에서는 Groq large-v3 점수가 가장 높습니다(맞힌 말 82%).', '지어낸 엔진을 권하지 않는다');
  eq(await verdict(6, R6, { mai: [20], scribe: [9], large: [0] }), 'Microsoft MAI 2.5, ElevenLabs Scribe v3 점수가 비슷하게 가장 높습니다. 말이 없을 때 하지 않은 말을 적은 엔진이 있습니다: Microsoft MAI 2.5, ElevenLabs Scribe v3. 지어내지 않은 엔진 중에서는 Groq large-v3(무료 한도 있음) 점수가 가장 높습니다(맞힌 말 82%).', '점수가 높은 엔진이 모두 지어냈으면 그러지 않은 엔진을 말한다');
  eq(await verdict(4, { mai: [7, 11, 0, 70], turbo: [6, 11, 0, 60] }), '엔진끼리 점수 차이가 아직 뚜렷하지 않습니다. 그중 Groq turbo 쪽이 가장 쌉니다. 가장 잘 받아쓴 엔진도 열에 셋 넘게 놓쳤습니다. 엔진보다 마이크 위치와 음악 소리를 먼저 바꿔 보세요. 글을 바꿔 가며 2번쯤 더 읽으면 믿을 수 있는 결과가 됩니다.', '모두 많이 놓치면 마이크부터 보라고 한다');

  step('점수 지우기는 두 번 눌러야 한다');
  await t.act('cmpClear').click(); eq([await t.text('[data-act="cmpClear"]'), (await runs()).length], ['한 번 더 누르면 지웁니다', 4], '한 번으로는 지우지 않는다');
  await t.act('cmpClear').click(); await t.wait(() => !document.querySelector('#cmp-sum table'), null, 3000, '점수 표가 사라짐');
  eq((await t.db('kv')).filter((x) => x.key === 'settings').map((x) => x.val.sttCmp), [[]], '저장된 점수도 지워진다'); await shut();

  step('안내 카드: 비교할 수 있는 서버가 올라오면 한 줄이 나오고, 확인하면 다시 나오지 않는다');
  await t.go('#/home'); await page.waitForSelector('#news');
  eq([await t.text('#news h2'), await page.locator('#news li').count(), /설정 → 마이크 → 자세히 → “받아쓰기 비교”/.test(await t.text('#news'))], ['이번 업데이트에서 달라진 점', 1, true], '2.0 의 안내를 본 폰에는 새로 더해진 것만');
  eq(await page.evaluate(() => { const AI = window.NG.AI, was = AI.caps, c = was(); AI.caps = () => Object.assign({}, c, { stt: Object.assign({}, c.stt, { order: ['mai', 'large'] }) }); const h = window.NG.V.newsCard(); AI.caps = was; return [(h.match(/<li>/g) || []).length, /엔진\(Microsoft MAI\)으로 바꿨습니다\. 새 동의서에 서명한 회원부터/.test(h)]; }), [2, true], 'MAI 로 받아쓰는 서버면 새 동의서 이야기도 한 줄'); await t.shot('6-news');
  await t.act('newsOk').click(); await t.wait(() => !document.querySelector('#news'), null, 3000, '안내가 사라짐');
  await t.reload(); await t.go('#/home'); await t.sleep(700); eq([await page.locator('#news').count(), await page.evaluate(() => window.NG.S.set.news)], [0, '2.1'], '다시 열어도 나오지 않는다');
  // 앱이 서버보다 먼저 올라간 폰: 비교 줄을 이미 확인했어도, 새 받아쓰기가 되는 서버가 올라오면 그 줄은 한 번 나온다
  const later = await page.evaluate(() => {
    const N = window.NG, was = N.AI.caps, c = was(); N.AI.caps = () => Object.assign({}, c, { stt: Object.assign({}, c.stt, { order: ['mai', 'large'] }) });
    const h = N.V.newsCard(), v = N.V.newsVer(), set = N.S.set.news; N.S.set.news = v; const after = N.V.newsCard(); N.S.set.news = set; N.AI.caps = was;
    return [(h.match(/<li>/g) || []).length, /Microsoft MAI/.test(h), v, after];
  });
  eq(later, [1, true, '2.2', ''], '새 받아쓰기 줄은 그 서버가 올라온 뒤에 한 번 나오고, 확인하면 끝난다');

  step('수업 중에는 열지 않는다');
  await t.startLesson('m_a'); await page.evaluate(() => window.NG.A.cmpSheet());
  ok(/진행 중인 수업을 마친 뒤에 비교해 주세요/.test(await toast()) && !(await page.locator('#cmp-ctl').count()), '수업 녹음을 건드리지 않는다', await toast());
});
