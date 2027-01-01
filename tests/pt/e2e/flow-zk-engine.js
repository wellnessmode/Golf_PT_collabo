#!/usr/bin/env node
/* ZK) 새 받아쓰기 차례(Microsoft MAI → ElevenLabs → Groq, eng=v5)와 새 동의서(5판).
 * 그 차례로는 5판에 서명한 회원의 녹음만 간다. 4판 회원에게는 서버에 MAI 가 있을 때만 하루 한 번 권하고, 받지 않으면 지금까지의 엔진으로 받아쓴다.
 * MAI 가 폰의 녹음 형식을 거절하면 같은 구간을 WAV 로 바꿔 다시 보내고(글을 저장하기 전에), 그다음 구간은 처음부터 WAV 로 보낸다.
 * 그 차례를 모르는 앞선 서버에서는 아무것도 달라지지 않는다. (잔액과 열쇠 문제는 flow-zl-balance.js)
 * 여기 서버에는 ElevenLabs 열쇠가 없다(OpenRouter 열쇠 하나로 MAI 와 ElevenLabs 를 부르는 서버). */
'use strict';
const D = require('./data');
const MAI = 'microsoft/mai-transcribe-2.5', L3 = 'whisper-large-v3', EL = 'elevenlabs/scribe-v3';
const SAID = '오늘은 하체부터 할게요 스쿼트 이십 킬로로 열 번씩 네 세트 갑니다', HEARD = '오늘은 하체 먼저 하겠습니다 스쿼트 20kg으로 10회씩 4세트 진행합니다';   // 같은 말을 다른 엔진이 받아쓴 글과 MAI 가 받아쓴 글

require('./lib').flow('zk-engine', '새 받아쓰기 차례 · 동의서 5판 · WAV 로 다시 보내기', { mode: 'groq' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.secrets.texts = [SAID, HEARD]; t.script.mai = 'ok'; t.script.stt = []; t.script.sttDefault = { text: SAID, mai: HEARD };
  t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }];
  const now = Date.now(), at = now - 30 * D.DAY, old = D.session17('s_old', 'm_c', 0, { status: 'draft', aiState: '', entries: [], tx: [], seq: 3 }), left = (q, eng) => Object.assign({ id: 'a_' + q, sessionId: 's_old', seq: q, at: now - 3600000 + q, bytes: 5000, info: null }, eng === undefined ? {} : { eng });
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) }), D.member17('m_c', '이회원', { consent: D.consent(5, at) })],
    sessions: [old], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 20, at)], audio: [left(1, 'v5'), left(2, ''), left(3)] });

  const sent = () => t.requests('stt').filter((r) => r.size);
  const caps = () => page.evaluate(async () => { const s = (await window.NG.AI.capsLoad(true)).stt; return [s.v, s.order]; });
  // 설정 > 연결 상태의 받아쓰기 줄과 그 아래 안내들
  const card = async () => {
    await t.go('#/'); await t.go('#/settings'); await page.waitForSelector('#conn-card .conn');
    return page.evaluate(() => { const row = Array.from(document.querySelectorAll('#conn-card .conn')).find((x) => /^받아쓰기 엔진/.test(x.textContent)), o = [];
      for (let e = row.nextElementSibling; e && e.classList.contains('hint'); e = e.nextElementSibling) o.push(e.textContent);
      return { row: row.querySelector('.conn-v').textContent, dot: row.querySelector('.dot').className, notes: o }; });
  };
  const tap = async (mid) => {   // 수업 시작을 눌렀을 때: 'lesson' 바로 시작 · 'sheet' 새 문구를 권하는 창
    await t.tapStart(mid);
    await t.until(() => page.evaluate(() => (/^#\/lesson\//.test(location.hash) && !!document.querySelector('#recbar')) || !!document.querySelector('#sheet-root [data-act="startOld"]')), 8000, '수업 화면 또는 동의 창');
    await t.sleep(250);
    return page.evaluate(() => (document.querySelector('#sheet-root [data-act="startOld"]') ? 'sheet' : 'lesson'));
  };
  // 이미 시작한 수업에서 조금 녹음하고 끝낸다. 보낸 것마다 [길, WAV 인가], 저장된 글과 엔진
  const lesson = async (o) => {   // during = 녹음하는 사이에 할 일, hold = 받아쓰기를 기다리지 않는다
    await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음 켜짐');
    const sid = await page.evaluate(() => window.NG.M.live().id), n = sent().length;
    const note = await page.evaluate(() => /예전 동의 문구라 기존 받아쓰기로/.test(document.querySelector('#recbar').textContent));
    await t.segAge(2200); if (o && o.during) await o.during(); await t.endLesson();
    await t.until(() => sent().length > n, 15000, '녹음 보내기'); if (o && o.hold) return { sid };
    await t.wait((id) => !window.NG.pendingOf(id), sid, 20000, '받아쓰기 끝');
    return { sid, note, req: sent().slice(n).map((r) => [r.eng, r.head === 'RIFF']), tx: (await t.s(sid)).tx.map((x) => [x.t.replace(/^[AB]: /, ''), x.eng]) };
  };
  const mem = () => page.evaluate(() => JSON.parse(localStorage.getItem('ngpt_stt') || '{}'));

  step('지난번에 보내지 못한 녹음: 구간마다 녹음할 때 적어 둔 길로');
  await t.wait(() => !window.NG.pendingOf('s_old'), null, 15000, '밀린 구간 셋');
  eq([sent().map((x) => x.eng), (await t.s('s_old')).tx.map((x) => x.eng)], [['v5', '', ''], [MAI, L3, L3]], '적어 둔 것이 없는 구간(예전 앱)은 5판 회원이어도 새 차례로 보내지 않는다');

  step('연결 상태: 받아쓰는 차례와, 새 동의가 있어야 하는 엔진');
  eq(await caps(), [2, ['mai', 'scribe', 'large', 'turbo']], '서버가 알린 차례'); await t.fastSegments();
  eq(await card(), { row: 'Microsoft MAI → ElevenLabs → Groq', dot: 'dot good', notes: ['Microsoft MAI와 ElevenLabs는 새 동의서(5판부터)에 서명한 회원의 수업에 씁니다. 그보다 앞선 동의서에 서명한 회원의 수업은 Groq 엔진으로 받아씁니다.'] }, '받아쓰기 엔진 줄과 안내');
  await t.shot('1-card');

  step('4판 회원: 한 번 묻고, 받지 않으면 지금까지의 엔진으로');
  await t.go('#/member/m_a'); ok(/동의 문구가 6판으로 바뀌었습니다\(받아쓰기 업체와 일지 확인 추가\)/.test(await t.text('#app')), '회원 화면에 새 문구 안내'); await t.shot('2-member');
  eq(await tap('m_a'), 'sheet', '수업 시작을 누르면 새 문구를 권한다');
  ok(/동의 문구가 바뀌었습니다.*새 동의서에 서명하면 더 정확한 받아쓰기로 기록합니다/.test(await t.text('#sheet-root')) && !(await page.evaluate(() => window.NG.M.live())), '아직 수업은 시작하지 않았다'); await t.shot('3-sheet');
  await page.locator('#sheet-root [data-act="startOld"]').click();
  let r = await lesson(); eq([r.note, r.req, r.tx], [true, [['', false]], [[SAID, L3]]], '“기존 받아쓰기로 시작”: 새 차례로 보내지 않고 지금까지처럼 받아쓴다');
  eq(await tap('m_a'), 'lesson', '같은 날 다시 묻지 않는다');

  step('수업 중에 새 문구로 서명해도, 그 전에 녹음을 시작한 구간은 앞선 동의를 따른다(보내지 못해 앱을 다시 열어도)');
  t.okNet.push(['/stt', 'net']); t.script.sttDefault = { abort: true };
  r = await lesson({ hold: true, during: async () => {
    await page.locator('#recbar a[href^="#/consent/"]').click(); await page.waitForSelector('#sign'); await t.consent('m_a');
    await t.wait(() => /^#\/lesson\//.test(location.hash) && !!document.querySelector('#recbar'), null, 8000, '서명한 뒤 수업 화면');
    eq(await page.evaluate(() => { const c = window.NG.M.member('m_a').consent; return [c.v, c.was, window.NG.Rec.isOn(), /예전 동의 문구/.test(document.querySelector('#recbar').textContent)]; }), [6, 4, true, false], '앞선 판을 함께 적어 둔다. 녹음은 이어지고, 녹음 줄의 안내는 없어진다');
    await t.sleep(500);   // 바로 앞에 누른 “동의하고 시작”과 같은 자리의 “수업 종료”를 곧바로 누르면 앱이 두 번 톡톡 누른 것으로 보고 무시한다
  } });
  eq((await t.db('audio')).map((x) => [x.sessionId === r.sid, x.eng]), [[true, '']], '저장된 구간에 앞선 동의의 길이 적혀 있다');
  t.script.sttDefault = { text: SAID, mai: HEARD }; let n = sent().length; await t.reload(); await t.fastSegments();
  await t.until(() => sent().length > n, 20000, '앱을 다시 열면 이어서 보낸다'); await t.wait((id) => !window.NG.pendingOf(id), r.sid, 10000, '받아쓰기 끝');
  eq([sent().slice(n).map((x) => x.eng), (await t.s(r.sid)).tx.map((x) => x.eng)], [[''], [L3]], '새 업체로 보내지 않았다');
  n = sent().length; await page.evaluate(async (sid) => { for (const d of [-1000, 1000]) await window.NG._t.enqueue(sid, new Blob([new Uint8Array(5000)], { type: 'audio/webm' }), { at: window.NG.M.member('m_a').consent.at + d, ms: 3000 }); }, r.sid);
  await t.until(() => sent().length >= n + 2, 15000, '늦게 넘어온 두 구간');
  eq(sent().slice(n).map((x) => x.eng), ['', 'v5'], '앱을 다시 연 뒤에야 넘어온 구간도 녹음한 때의 동의를 따른다: 서명 앞의 것은 앞선 길, 뒤의 것은 새 차례');

  step('5판 회원: 서버가 정한 차례로 보내 MAI 가 받아쓴다');
  eq(await tap('m_a'), 'lesson', '더 묻지 않는다');
  await t.wait(() => /받아쓴 글[\d,]+자 · Microsoft MAI/.test(document.querySelector('#recbar').textContent), null, 25000, '첫 구간의 글(10초)');
  const bar = await t.text('#recbar'), heard = await t.text('#heard'); ok(/방금 받아쓴 말/.test(heard) && heard.indexOf(HEARD.slice(-12)) >= 0 && !/예전 동의/.test(bar), '녹음 칸에 엔진 이름, 그 아래에 방금 받아쓴 말', [bar, heard]); await t.shot('4-bar');
  r = await lesson(); eq([r.req.every((x) => x[0] === 'v5' && !x[1]), r.tx.every((x) => x[0] === HEARD && x[1] === MAI)], [true, true], '모두 새 차례로 보내고 MAI 의 글이 저장된다');
  ok(/Microsoft MAI/.test(await t.text('#app')), '일지 검토 화면에도 엔진 이름');

  step('MAI 가 녹음 형식을 거절하면 WAV 로 바꿔 한 번 더 보내고, 그다음은 처음부터 WAV');
  t.script.mai = 'fmt'; t.script.sttDefault = { text: SAID, mai: HEARD };
  eq(await tap('m_a'), 'lesson', '(수업)'); r = await lesson();
  eq([r.req, r.tx], [[['v5', false], ['v5', true]], [[HEARD, MAI]]], '녹음 그대로 → WAV. 글은 한 번만, MAI 의 것으로 저장된다');
  const wav = sent().slice(-1)[0]; ok(wav.size > 44 + 32000 * 1.5 && wav.size < 32000 * 8 && /audio\/wav/.test(wav.headers['content-type']), 'WAV 의 크기(1초에 32KB)', [wav.size, wav.headers['content-type']]);
  ok(Math.abs(Date.now() - (await mem()).wav) < 60000, '이 기기가 기억한다', await mem());
  await t.reload(); await t.fastSegments(); eq(await tap('m_a'), 'lesson', '(앱을 다시 연 뒤의 수업)'); r = await lesson(); eq([r.req, r.tx], [[['v5', true]], [[HEARD, MAI]]], '다음 구간은 처음부터 WAV 로 한 번만 보낸다');

  step('MAI 가 늦으면 서버가 다음 엔진으로 넘긴다');
  t.script.mai = 'slow'; t.script.maiMs = 1500; eq(await tap('m_a'), 'lesson', '(수업)'); r = await lesson();
  eq([r.req, r.tx, (await mem()).tr], [[['v5', true]], [[SAID, EL]], null], '글은 ElevenLabs 로 오고, 문제로 적지 않는다'); delete t.script.maiMs;

  step('그 차례를 모르는 앞선 서버: 아무것도 달라지지 않는다');
  t.script.v5 = false; delete t.script.mai; eq(await caps(), [2, []], '(앞선 서버)');
  eq(await tap('m_b'), 'lesson', '4판 회원에게 묻지 않는다'); r = await lesson(); eq([r.note, r.req, r.tx], [false, [['', false]], [[SAID, L3]]], '4판 회원');
  await t.go('#/member/m_b'); ok(!/동의 문구가/.test(await t.text('#app')), '회원 화면에도 새 문구 안내가 없다');
  eq(await tap('m_a'), 'lesson', '(5판 회원)'); r = await lesson(); eq([r.req, r.tx], [[['', false]], [[SAID, L3]]], '5판 회원도 지금까지의 길로 보낸다');
  eq((await card()).row, 'Groq large-v3 (새 키를 넣으면 ElevenLabs)', '연결 상태도 앞선 서버의 말로');
});
