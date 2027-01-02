#!/usr/bin/env node
/* ZZK) 수업 중간 정리: 받아쓴 구간이 올 때마다 AI가 앞 구간과 견주어 메모하고, 그 말을 다음 구간의 받아쓰기에 먼저 알려 주고, 수업 뒤의 정리에 자료로 넘긴다.
 *      마이크: 고른 마이크가 아니거나 말소리가 작으면 녹음 줄에 계속 적어 둔다. */
'use strict';
const D = require('./data');
const say = (t, o) => Object.assign({ turns: [{ sp: 0, t }], dur: 10 }, o);
const T1 = '룩 익스테이션 이십 킬로 열다섯 개 할게요 하나 둘 셋 넷 다섯 무릎 끝까지 펴 주시고요 천천히 내려 주세요 아주 좋습니다 한 세트 더 갈게요 발끝은 몸쪽으로 당겨 주시고 허벅지 앞에 힘 들어오는 것 느껴 보세요 네 좋아요 조금만 더 버텨 볼게요';
const T2 = '이제 스커트 갈게요 사십 킬로 열두 개씩 두 세트 가슴 들고 엉덩이 뒤로 빼면서 앉습니다 뒤꿈치에 체중 실으시고요 허리는 곧게 펴고 천천히 한 번 더 갑니다 네 아주 좋아요 숨 내쉬면서 올라오시고 무릎은 발끝 방향으로 밀어 주세요 좋습니다';
const T3 = '이거 올렸다가 천천히 내려 주세요 하나 둘 셋 넷 다섯 여섯 어깨 힘 빼시고요 네 한 세트 더 할게요 열두 개 마저 하겠습니다 조금만 더 버텨 볼게요 좋습니다 반대쪽도 똑같이 갑니다 숨 참지 마시고 끝까지 천천히 내려 주세요 네 잘하셨어요';
const e = (i, name, heard, sure, why) => ({ i, name, heard: heard || '', sure: sure || 'high', why: why || '' }), A = (exercises, fixes, words) => ({ json: { exercises, fixes: fixes || [], words: words || [] } });
require('./lib').flow('zzk-mid', '수업 중간 정리 → 다음 받아쓰기와 수업 뒤의 정리를 돕는다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, S = t.script, bar = async () => (await t.text('#recbar')) + (await t.text('#heard')), mids = () => t.aiCalls('mid'), input = (r) => JSON.parse(r.json.messages[0].content);
  S.mai = 'ok'; S.organize = [{ json: D.LESSON_AI }]; S.plan = [{ json: D.PLAN }]; S.sttDefault = D.SEG1; S.mid = [A([])]; t.okNet.push(['/claude', 529]);
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.3.0' }), members: [['m_a', '김회원', 6], ['m_b', '이회원', 4]].map((x) => D.member17(x[0], x[1], { consent: D.consent(x[2], at) })), sessions: [], ledger: ['m_a', 'm_b'].map((id) => D.added(id, 30, at)) });
  // 지금 구간을 바로 끊어 보낸다(앱은 첫 구간 30초, 그 뒤 3분)
  const cut = async (n) => { await t.segAge(2300); await page.evaluate(() => window.NG.Rec.reset()); await t.until(() => t.requests('stt').length >= n, 9000, n + '번째 구간'); };
  const seen = (n) => t.until(() => mids().length >= n && mids()[n - 1].status, 9000, n + '번째 중간 정리'), line = (re) => t.wait((s) => new RegExp(s).test(document.querySelector('#recbar').textContent + document.querySelector('#heard').textContent), re.source, 6000, re.source);

  step('1) 첫 구간을 받아쓰면 바로 중간 정리를 하고, 알아들은 운동을 수업 화면에 보인다');
  S.stt = [say(T1), say('회원님 ' + T2), say(T3)]; S.mid = [A([e(1, '레그 익스텐션', '룩 익스테이션')], [{ heard: '룩 익스테이션', meant: '레그 익스텐션' }], ['스쿼트', '랫풀다운', '무릎']), A([e(2, '바벨 스쿼트', '스커트', 'medium')], [{ heard: '스커트', meant: '스쿼트' }]), A([e(3, '', '', 'low', '올렸다가 내리는 동작')])];
  const sid = await t.startLesson('m_a'); await cut(1); await seen(1); await line(/지금까지 알아들은 운동 1개레그 익스텐션/);
  let q = input(mids()[0]), s = await t.s(sid); eq([q.segments.length, q.new_from, q.so_far, mids()[0].json.model, mids()[0].host], [1, 1, { exercises: [], fixes: [] }, 'claude-haiku-5-5', t.requests('stt')[0].host], '받아쓴 구간만, 저장 서버의 값싼 모델로');
  ok(!t.requests('stt')[0].hint && s.mid.did.length === 1 && s.mid.in > 0, '첫 구간에는 알려 줄 말이 없다. 쓴 토큰은 수업에 적힌다', JSON.stringify(s.mid)); await t.shot('1-line');
  step('2) 다음 구간의 받아쓰기에는 이 수업에서 알아낸 말을 먼저 알려 준다');
  await cut(2); eq([t.requests('stt')[1].hint, t.requests('stt')[1].eng], [['레그 익스텐션'], 'v5'], '이 수업에서 부르지 않은 운동과 몸의 부위는 알려 주지 않는다'); await seen(2); await line(/운동 2개레그 익스텐션, 바벨 스쿼트/);
  q = input(mids()[1]); eq([q.segments.map((x) => x.i), q.new_from, q.so_far.exercises.map((x) => x.name)], [[1, 2], 2, ['레그 익스텐션']], '앞 구간과 앞의 메모를 함께 보낸다'); ok(!/이름을 알아듣지 못했습니다/.test(await bar()), '모르는 운동이 없으면 묻지 않는다');
  step('3) 이름을 알아듣지 못한 운동이 있으면 한 번 더 말해 달라고 적는다');
  await cut(3); eq(t.requests('stt')[2].hint.slice(0, 2), ['바벨 스쿼트', '레그 익스텐션'], '방금 한 운동이 앞에 선다'); await seen(3); await line(/방금 한 운동의 이름을 알아듣지 못했습니다/); await t.shot('3-ask');
  step('4) 수업을 마치면 메모를 자료로 함께 보낸다. 일지에 들어가는 것은 받아쓴 글에 근거가 있는 운동뿐이다');
  await t.segAge(2300); await t.endLesson(); s = await t.waitAi(sid, 'ok'); q = input(t.aiCalls('organize')[0]);
  eq([q.notes.exercises.map((x) => [x.i, x.name, x.sure]), q.notes.fixes], [[[1, '레그 익스텐션', 'high'], [2, '바벨 스쿼트', 'medium'], [3, '', 'low']], [{ heard: '룩 익스테이션', meant: '레그 익스텐션' }, { heard: '스커트', meant: '스쿼트' }]], '앞뒤를 견주어 적은 것이 그대로 간다'); eq([s.entries.map((x) => x.name), mids().length], [['스쿼트'], 3], '메모만으로 운동이 들어가지 않고, 수업이 끝난 뒤에는 중간 정리를 하지 않는다');
  await t.waitPlan(sid);

  step('5) 중간 정리가 안 되어도 수업은 예전과 같다. 앞선 문구로 서명한 회원의 수업에서는 묻지 않는다');
  const n = mids().length, k = t.requests('stt').length; S.mid = [{ status: 529, body: { error: 'overloaded' } }]; S.stt = [say(T1), say(T2)]; const s2 = await t.startLesson('m_a'); await cut(k + 1); await seen(n + 1); await cut(k + 2); await seen(n + 2); await t.until(async () => (((await t.s(s2)) || {}).mid || {}).no === 2, 5000, '두 번째 답도 받지 못했다고 적음');
  s = await t.s(s2); eq([s.tx.length, s.mid.no, s.mid.did, s.mid.ex], [2, 2, [], []], '받아쓴 글은 그대로 쌓이고, 답을 받지 못한 횟수만 적힌다'); ok(!/알아들은 운동|오류|실패/.test(await bar()), '화면에 오류를 보이지 않는다', await bar()); eq(t.requests('stt').slice(k).map((r) => !!r.hint), [false, false], '메모가 없으면 받아쓰기에도 예전 안내말만 간다');
  await t.segAge(2300); await t.endLesson(); await t.waitAi(s2, 'ok'); eq('notes' in input(t.aiCalls('organize').slice(-1)[0]), false, '메모가 없으면 보내지 않는다'); await t.waitPlan(s2);
  const m = mids().length, h = t.requests('stt').length; await t.tapStart('m_b'); await page.getByText('기존 받아쓰기로 시작').click(); await t.wait(() => window.NG.Rec.isOn(), null, 9000, '녹음 켜짐');
  const s3 = await page.evaluate(() => window.NG.M.live().id); await cut(h + 1); await t.sleep(700); eq([mids().length, (await t.s(s3)).mid === undefined], [m, true], '앞선 문구로 서명한 회원');

  step('6) 고른 마이크를 찾지 못하면 녹음 줄에 계속 보이고, 누르면 다시 찾는다. 말소리가 작아도 적는다');
  await page.evaluate(() => { const g = window.NG.Look.piece; window.NG.Look.piece = (a, it, r) => { it.info.rms95 = 0.0014; return g(a, it, r); }; }); await cut(h + 2); await t.until(async () => (await t.s(s3)).tx.length === 2, 6000, '둘째 글');
  const calm = () => page.evaluate(() => { window.NG.ui.recWarn = null; window.NG.Mid.on(); });   // 시험용 소리는 커서 "소리가 너무 커서 깨집니다"가 먼저 뜬다. 그 경고를 치우고 본다
  ok(/소리가 너무 커서 깨집니다/.test(await bar()) && !/말소리가 작게/.test(await bar()), '다른 경고가 있으면 그것을 먼저 보인다', await bar()); await calm(); await line(/말소리가 작게 들어옵니다/); await t.shot('6-low');
  await page.evaluate(() => { window.NG.S.set.micLabel = 'Wireless Mic Rx'; window.NG.Rec.setPref({ id: 'gone', label: 'Wireless Mic Rx' }); window.NG.Rec.reset(); }); await t.wait(() => window.NG.Rec.fellBack(), null, 6000, '폰 마이크로 바뀜'); await calm(); await line(/폰 마이크로 녹음하고 있습니다\. 수신기를 확인하세요\. 눌러서 고른 마이크 다시 찾기/); ok(!/말소리가 작게/.test(await bar()), '한 번에 한 가지만 적는다');
  const row = page.locator('#recbar .rec-warn.tap.soft'), at0 = await page.evaluate(() => window.NG.Rec.segment().at); await t.shot('6-fell'); await row.click(); await t.wait((x) => window.NG.Rec.segment().at > x, at0, 6000, '마이크를 다시 잡음'); await t.wait(() => /고른 마이크를 찾지 못했습니다/.test(document.querySelector('#toast-root').textContent), null, 7000, '찾지 못했다는 말');
  eq([await page.evaluate(() => window.NG.Rec.isOn()), await row.count()], [true, 1], '녹음은 이어지고 줄은 남아 있다');
  const other = await page.evaluate(() => { document.querySelector('#toast-root').textContent = ''; window.NG._t.recAlert('other'); return document.querySelector('#toast-root').textContent; }); ok(/고른 마이크\(Wireless Mic Rx\)를 찾지 못해 꽂혀 있는 다른 마이크\(.+\)로 녹음합니다\./.test(other), '다른 바깥 마이크로 받으면 그 이름을 알린다', other);
  await page.evaluate(() => { window.NG.S.set.micLabel = ''; window.NG.Rec.setPref({ id: '', label: '' }); window.NG.Rec.reset(); }); await t.wait(() => !document.querySelector('#recbar .rec-warn.tap'), null, 6000, '폰 마이크를 고르면 사라짐');
  await t.segAge(2300); await t.endLesson(); await t.waitAi(s3, 'ok'); ok(/말소리가 작게 들어온 구간 \d+개/.test(await t.text('#tx-card')), '검토 화면에도 남는다', (await t.text('#tx-card')).slice(0, 300));
  const ins = (await t.s(s3)).micIns; ok(Array.isArray(ins) && ins.length === 3 && ins[0] >= 1 && ins[2] === 0, '그동안 폰에 보인 마이크 수가 수업에 남는다', JSON.stringify(ins));
});
