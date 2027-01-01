/* A·B 가 함께 쓰는 한 수업: 로그인 → 회원 → 동의 서명 → 가짜 마이크로 녹음 → 정리 → 맞음/아님 → 확정 → 회원 리포트 → 누적 기록.
 * 새 워커(scribe)와 지금 배포된 옛 워커(legacy)에서 회원이 받는 결과가 같아야 한다.
 * legacy 만: 저장 서버는 옛 워커이고 AI 전용 서버 주소는 비어 있다. 받아쓰기도 정리도 옛 길이다.
 * early 도: 저장 서버는 옛 워커이고 AI 전용 서버는 받은 모델을 그대로 넘긴다. 받아쓰기는 옛 길, 정리와 계획은 새 모델이다 */
'use strict';
const D = require('./data');

module.exports = async function lesson(t, legacy, early) {
  const { page, ok, eq, step } = t;
  t.script.stt = [D.SEG1, D.SEG2]; t.script.sttDefault = D.SEG3;
  t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN, delay: 300 }];
  t.secrets.texts = D.words(D.SEG1).concat(D.words(D.SEG2), D.words(D.SEG3));
  if (legacy) t.okNet.push(['/__ver', 404]);
  if (legacy && !early) t.okNet.push(['/claude', 'net']);

  step('앱 열기 · 로그인 · 처음 설정');
  await t.go(); await t.loginUI(); await t.onboard();
  eq(await page.evaluate(() => window.NG.VER), '2.2.4', '앱 버전 2.2.4');
  await t.until(() => t.requests('ver').length, 8000, 'GET /__ver');
  const caps = await page.evaluate(async () => { await window.NG.AI.capsLoad(); return window.NG.AI.caps(); });
  ok(legacy ? caps.stt.v === 0 && caps.claude.v === 0 : caps.stt.v === 2 && caps.claude.v === 2 && caps.stt.engines.indexOf('scribe') >= 0 && caps.claude.stream === true, legacy ? '옛 서버로 알아봄(v 0)' : '새 서버로 알아봄(받아쓰기 v2 scribe · 정리 v2 stream)', caps);

  step('회원 등록 · 동의 서명');
  const mid = await t.addMember({ name: '김회원', phone: '010-0000-0000', pack: 20, goal: '하체 근력 키우기', caution: '왼쪽 발목 조심' });
  await t.consent(mid);
  const cs = await page.evaluate((id) => window.NG.M.member(id).consent, mid);
  ok(cs.v === 6 && cs.rec && cs.auto && /^data:image\/png/.test(cs.sig), '동의 6판이 서명과 함께 저장됨', { v: cs.v, rec: cs.rec, auto: cs.auto });

  step('수업 시작 · 녹음');
  await t.fastSegments();
  const sid = await t.startLesson(mid);
  await t.wait((id) => (window.NG.M.session(id).tx || []).length >= 1, sid, 25000, '첫 구간 받아쓰기');
  const s1 = t.requests('stt').filter((r) => r.size)[0];
  ok(/[?&]app=pt\b/.test(s1.search) && /[?&]v=2\b/.test(s1.search) && s1.eng === (legacy ? '' : 'v5') && s1.host === t.hosts.store, '/stt?app=pt&v=2 로 보냄(5판부터의 동의 → ' + (legacy ? '새 차례를 모르는 서버라 지금까지의 길' : '서버가 정한 새 차례') + ')', s1.search);
  await t.wait(() => /방금 받아쓴 말/.test(document.querySelector('#heard').textContent) && /발끝 방향/.test(document.querySelector('#heard').textContent), null, 5000, '수업 화면에 방금 받아쓴 말');
  ok(true, '수업 화면에 방금 받아쓴 말이 보인다');
  await t.shot('1-lesson');
  const tx1 = (await t.s(sid)).tx[0];
  if (legacy) ok(!tx1.turns && !/A: /.test(tx1.t), '옛 서버: 말한 사람 표시 없이 글만', tx1);
  else ok(tx1.eng === 'scribe_v3' && tx1.turns.length === 4 && /^A: .* B: .* A: /.test(tx1.t), '새 서버: 엔진 이름·말차례·말한 사람 표시가 남음', tx1);
  await t.sleep(300); await t.segAge(5000);

  step('수업 종료 · AI 정리');
  await t.endLesson();
  await t.waitAi(sid, 'ok', 40000);
  let s = await t.s(sid);
  eq(s.tx.length, 2, '끝난 구간 둘이 모두 글로 바뀜');
  ok(s.confirm && s.confirm.m === 'auto', '받아쓴 기록으로 수업 확인 자동 기록', s.confirm);
  eq((await t.pack(mid)).remain, 19, '1회 차감(20 → 19)');
  const org = t.aiCalls('organize'), good = org[org.length - 1], b = good.json;
  if (early) {
    eq([org.length, b.model, 'stream' in b, b.max_tokens, good.host === t.hosts.ai, s.ai2.mode, s.ai2.model], [1, 'claude-opus-5-6', false, 16000, true, 'v2', 'claude-opus-5-6'], '저장 서버가 옛것이어도 AI 전용 서버로 한 번, Opus 5.6 · 흘려받지 않음 · 16000');
    eq([b.output_config.effort, b.output_config.format.type], ['high', 'json_schema'], '형식 강제(json_schema)와 effort high');
  } else if (legacy) {
    eq([b.model, good.prefill, good.host === t.hosts.store, s.ai2.mode], ['claude-haiku-4-5', '{', true, 'legacy'], '저장 서버에서 하이쿠 옛 방식(첫머리 "{")으로 정리됨');
    ok(org.length > 1 && org.slice(0, -1).every((r) => r.host === t.hosts.ai && r.note === 'down'), '그 앞의 시도는 모두 비어 있는 AI 전용 서버 주소로 간 것', org.map((r) => [r.host === t.hosts.store ? 'store' : 'ai', r.json.model, r.status]));
  } else {
    eq([org.length, b.model, b.stream, b.max_tokens, good.host === t.hosts.store, s.ai2.mode, s.ai2.model], [1, 'claude-opus-5-6', true, 32000, true, 'v2', 'claude-opus-5-6'], '저장 서버로 한 번, Opus 5.6 · 흘려받기 · 32000');
    eq([b.output_config.effort, b.output_config.format.type], ['high', 'json_schema'], '형식 강제(json_schema)와 effort high');
    ok(good.chunks > 5, '답이 ' + good.chunks + '조각으로 흘러왔다', good.chunks);
  }
  const input = JSON.parse(b.messages[0].content);
  eq(input.segments.map((x) => x.i), [1, 2], '받아쓴 구간 1·2 가 정리 입력에 들어감');
  ok(!/하체 근력 키우기|왼쪽 발목|known_exercises|previous_lesson/.test(good.text), '정리 입력에 회원 목표·주의사항·지난 수업이 없다');

  step('검토 화면: 제안 둘, 확인이 필요한 항목 하나');
  await t.wait(() => document.querySelectorAll('#entries .ex.need').length === 2, null, 8000, '제안 카드 둘');
  const cards = await t.cards();
  eq(cards.map((c) => [c.name, c.need, c.ok && c.no]), [['스쿼트', true, true], ['런지', true, true]], '스쿼트·런지가 맞음/아님 단추와 함께 제안됨');
  ok(cards[0].ev.indexOf(D.SQUAT.quote) >= 0 && /1번째 구간/.test(cards[0].ev) && cards[1].ev.indexOf(D.LUNGE.quote) >= 0 && /2번째 구간/.test(cards[1].ev), '제안마다 근거 문장과 구간이 보인다', cards.map((c) => c.ev));
  const aiCard = await t.text('#ai-card');
  ok(/확인이 필요한 항목.*랫풀다운/.test(aiCard) && /원문에서 근거를 찾지 못함/.test(aiCard), '근거가 없는 랫풀다운은 “확인이 필요한 항목”에만', aiCard.slice(0, 400));
  if (legacy) ok(early ? /AI 정리: Opus 5\.6/.test(await t.text('#tx-card')) && !/기존 모델/.test(aiCard) : /기존 모델/.test(aiCard) && !/이유:/.test(aiCard), 'AI 정리 칸에 “' + (early ? 'Opus 5.6' : '기존 모델') + '” 표시', aiCard.slice(0, 160));
  eq((await t.payload(sid)).ex, [], '확인하기 전에는 회원 리포트에 운동이 없다');
  ok(!/랫풀다운/.test(await t.field('summary')) && !/랫풀다운/.test(await t.field('coaching')), '요약·코칭에 랫풀다운 이야기가 없다');
  await t.shot('2-review');

  step('스쿼트 맞음 · 런지 아님');
  await t.answer('스쿼트', 'aiOk'); await t.answer('런지', 'aiNo');
  await t.wait(() => !document.querySelector('#entries .ex.need'), null, 5000, '남은 제안 없음');
  eq((await t.cards()).map((c) => [c.name, c.need]), [['스쿼트', false]], '스쿼트만 남음');
  ok(!/런지/.test(await t.field('summary') + await t.field('coaching')) && /스쿼트/.test(await t.field('summary')), '런지 이야기가 요약·코칭에서도 빠짐', [await t.field('summary'), await t.field('coaching')]);
  await t.waitPlan(sid);
  s = await t.s(sid);
  eq([s.planState, s.next.by, s.next.items.map((x) => x.name)], ['ok', 'ai', ['시티드 로우', '플랭크']], '다음 수업 계획은 따로 불러 채움');
  if (!legacy || early) { const p = t.aiCalls('plan').pop(); eq([p.json.model, p.json.max_tokens, p.json.output_config.effort, p.host === (early ? t.hosts.ai : t.hosts.store)], ['claude-opus-5-6', 8000, 'medium', true], '계획도 같은 서버와 모델로 · 8000 · medium'); }

  step('일지 확정');
  await t.act('finalize').click();
  await t.sheet(/확신하지 못한 운동 1개.*랫풀다운/);   // 근거가 없던 랫풀다운은 확정 전에 한 번 묻는다
  await page.locator('#sheet-root [data-act="finSusSkip"]').click();
  await t.wait((id) => window.NG.M.session(id).status === 'done', sid, 6000, '확정');
  eq((await t.pack(mid)).remain, 19, '확정해도 차감은 한 번뿐');
  const pay = await t.payload(sid);
  ok(!/김회원.*김회원/.test(JSON.stringify(pay)) && !('tx' in pay) && JSON.stringify(pay).indexOf(D.LESSON_AI.trainer_note) < 0 && JSON.stringify(pay).indexOf(D.SQUAT.quote) < 0, '리포트 내용에 트레이너 메모·근거 원문이 없다');

  step('회원 리포트(report.html)');
  const rp = await t.openReport(pay), rt = await t.text('#rp', rp);
  ok(/스쿼트/.test(rt) && /20kg/.test(rt) && rt.indexOf(D.SQUAT.well) >= 0 && rt.indexOf(D.SQUAT.fix) >= 0 && rt.indexOf(D.SQUAT.cues[0]) >= 0, '스쿼트가 무게·잘된 점·신경 쓸 점·자세 포인트와 함께 나온다', rt);
  ok(!/런지|랫풀다운/.test(rt), '아님으로 지운 런지와 근거 없던 랫풀다운은 어디에도 없다', rt);
  ok(/오늘 잘한 점/.test(rt) && /하루 20분씩 걷기/.test(rt) && !/다음 수업 계획|시티드 로우/.test(rt) && !/undefined|NaN|\[object/.test(rt), '잘한 점·숙제가 나오고, 다음 수업 계획과 깨진 글자는 없다', rt);
  await t.shot('3-report', rp); await rp.close();

  step('운동일지 미리보기(log.html)');
  await t.act('preview').click();
  await page.waitForSelector('iframe.rp-frame', { timeout: 8000 });
  const fr = await (await page.$('iframe.rp-frame')).contentFrame();
  await fr.waitForFunction(() => /누적 기록/.test((document.querySelector('#rp') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => { });
  const lt = ((await fr.textContent('#rp')) || '').replace(/\s+/g, ' ');
  ok(/\/pt\/log\.html#/.test(fr.url()) && /누적 기록/.test(lt) && /1회차/.test(lt) && /스쿼트/.test(lt), '운동일지에 누적 기록 카드가 보인다', lt.slice(0, 500));
  ok(!/런지|랫풀다운/.test(lt), '운동일지에도 확인하지 않은 운동이 없다');
  await t.shot('4-log');
  await t.closeSheet();

  step('기기 한도 · 요청 수');
  const use = await page.evaluate(() => window.NG.AI.usage());
  eq([use.stt, use.ai], [t.requests('stt').filter((r) => r.size).length, 2], '받아쓰기는 보낸 수만큼, AI 는 정리 1 + 계획 1 로 센다');
};
