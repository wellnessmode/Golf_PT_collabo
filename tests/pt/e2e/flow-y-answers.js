#!/usr/bin/env node
/* Y) 트레이너가 고른 답은 그대로 남는다: 계획을 만드는 사이의 확정 · 창 뒤에서 달라진 것 · 빼기로 한 운동 ·
      말로 정리하기를 다시 할 때 · 비운 칸 · 막 뜬 종료 안내 */
'use strict';
const D = require('./data');
require('./lib').flow('y-answers', '고른 답은 그대로 남는다 · 창 뒤에서 달라진 것 · 종료 안내', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const txt = (...l) => ({ seq: l.length, sttOk: l.length, aiTx: l.length, tx: l.map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })) });
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, txt(D.SEG1, D.SEG2), o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o));
  const off = (e) => { e.sets.forEach((x) => { x.done = false; }); return e; };
  const need = (id, name, part, sets, o) => off(row(id, name, part, sets, Object.assign({ src: 'ai', aiNew: true, need: true, touched: false, ai: { q: '스쿼트 20킬로로 12개씩 세 세트 갈게요', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o)));
  const sq = (id, o) => row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o);
  const sqPlan = (w) => ({ focus: '', by: 'rule', items: [{ name: '스쿼트', part: '하체', unit: 'rep', sets: 3, reps: 12, w, note: '지난번 전 세트 완료 → +5kg' }] });
  const sus = (name, o) => Object.assign({ name, part: '하체', why: '확실하지 않음', q: name + ' 갈게요', seg: 1, said: name, unit: 'rep', sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }], fb: null }, o);
  const old17 = { focus: '', by: 'rule', items: [{ name: '런지', part: '하체', unit: 'rep', sets: 3, reps: 10, w: 10, note: '지난번 계획' }] };
  const rows = [
    conf('focus', { entries: [sq('focus')], next: sqPlan(25) }),
    conf('run', { entries: [need('run', '스쿼트', '하체', [[40, 10], [40, 10], [40, 10]])], next: old17 }),
    conf('late', { entries: [sq('late')], next: sqPlan(25) }),
    conf('force', { entries: [sq('force')], next: sqPlan(25) }),
    conf('row', { entries: [sq('row'), off(row('row', '런지', '하체', [[12, 10], [12, 10]], { src: 'manual', touched: false }))] }),
    conf('next', { entries: [sq('next')], ai2: ai2({ suspects: [sus('레그 프레스')] }) }),
    conf('skip', { entries: [sq('skip')], ai2: ai2({ suspects: [sus('레그 프레스')] }) }),
    conf('twice', { entries: [need('twice', '스쿼트', '하체', [[20, 12], [20, 12]])] }),
    conf('voice', { entries: [sq('voice')] }),
    conf('sets', { entries: [sq('sets')], next: { focus: '', by: 'ai', items: [{ name: '시티드 로우', part: '등', unit: 'rep', sets: 3, reps: 12, w: 25, note: '' }, { name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 40, w: null, note: '' }] } }),
    conf('blank', { entries: [], homework: '하루 20분씩 걷기', high: '끝까지 집중했습니다.', cond: '컨디션이 좋았습니다.', edited: { homework: 1, high: 1, cond: 1 } })
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at), D.added('m_o', 20, at)].concat(rows.map(D.usedBy)),
    members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_o', '이회원', { consent: D.consent(4, at), caution: '왼쪽 무릎 주의' })] });
  await t.fastSegments();
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const toast = () => t.text('#toast-root'), st = async (sid) => (await t.s(sid)).status, names = async (sid) => (await t.payload(sid)).ex.map((x) => x[0]);
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => ['name', 'sets', 'reps', 'w'].map((k) => r.querySelector('[data-k="' + k + '"]').value).join('/')));
  const box = (sid, name, f) => page.locator('#entries [data-inp="' + f + '"][data-e="' + sid + '_' + name + '"]');
  const land = (sid, r) => page.evaluate((a) => { const N = window.NG, s = N.M.session(a.sid); N._t.applyAi(s, Object.assign({ quality: 'good', exercises: [] }, a.r)); N._t.prunePlan(s); N._t.rulePlan(s); N.M.putSession(s); N._t.refreshReview(s); }, { sid, r });
  const prop = (name, q, seg, sets, o) => Object.assign({ name, part: '하체', unit: 'rep', sets, note: '', fb: { w: '', f: '', c: [] }, ai: { q, seg, conf: 'high', said: name } }, o);
  const sent = (n) => t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름');
  const again = async (sid, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await sent(n); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(250); };
  const say = async (sid, text, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('recap').click(); await t.recap(text); await sent(n); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(250); };
  const late = async () => { if (/들어왔습니다|바뀌었습니다|달라졌습니다/.test(await t.sheetTitle())) await tap('finLateOk'); };

  step('AI가 계획을 만드는 동안: 확인한 운동에 맞춰 화면의 계획이 바뀌고, 지금 확정하면 그것이 남는다');
  const kept = async (sid) => (await t.s(sid)).next.items.map((x) => [x.name, x.sets, x.reps, x.w].join('/'));
  await open('run'); eq(await plan(), ['런지/3/10/10'], '확인하기 전에는 지난번 계획'); t.script.plan = [{ json: D.PLAN, delay: 1800 }]; await t.act('planAi').click(); await t.sleep(300);
  await t.answer('스쿼트', 'aiOk'); await t.sleep(400); eq(await plan(), ['스쿼트/3/10/45'], '만드는 중에도 규칙 계획은 오늘 기록을 따른다');
  await fin(); await t.sheet(/다음 수업 계획을 아직 만드는 중입니다/); await tap('finNoPlan'); eq([await st('run'), await kept('run'), (await t.payload('run')).np], ['done', ['스쿼트/3/10/45'], null], '보인 계획이 남고, 회원에게는 나가지 않는다');
  await t.sleep(1900); eq(await kept('run'), ['스쿼트/3/10/45'], '늦게 온 AI 계획은 쓰지 않는다');

  step('그대로 확정: 그 창을 읽는 사이에 또 바뀌면 바뀐 것을 다시 보여 준다');
  await open('late'); t.script.plan = [{ json: D.PLAN, delay: 1500 }]; await t.act('planAi').click(); await t.sleep(300); await fin(); await t.sheet(/다음 수업 계획을 아직 만드는 중입니다/);
  await land('late', { sum: [{ t: '오늘은 스쿼트를 20kg로 진행했습니다.', about: ['스쿼트'] }] }); await tap('finNoPlan'); await t.sheet(/오늘은 스쿼트를 20kg로 진행했습니다/);
  await t.sleep(1700); eq([/시티드 로우/.test(await sheet()), (await t.s('late')).next.items.map((x) => x.name)], [false, ['스쿼트']], '지금 확정을 골랐으면 창이 떠 있는 사이에 온 AI 계획도 쓰지 않는다');
  await land('late', { sum: [{ t: '오늘은 스쿼트를 20kg로 진행했습니다.', about: ['스쿼트'] }], coach: [{ t: '스쿼트는 무릎을 밖으로 밀어 주세요.', about: ['스쿼트'] }] }); await tap('finLateOk');
  eq(await st('late'), 'draft', '바로 나가지 않는다'); await t.sheet(/스쿼트는 무릎을 밖으로 밀어 주세요/); await tap('finLateOk'); eq([await st('late'), (await t.payload('late')).cp], ['done', ['스쿼트는 무릎을 밖으로 밀어 주세요.']], '본 다음에는 나간다');

  step('AI 계획을 누른 뒤 숫자를 고쳐도, 직접 고친 계획이 아니면 AI 계획이 들어온다');
  await open('force'); t.script.plan = [{ json: D.PLAN, delay: 1200 }]; await t.act('planAi').click(); await t.sleep(200); await box('force', '스쿼트', 'setw').first().fill('30'); await page.evaluate(() => document.activeElement.blur()); await t.waitPlan('force'); await t.sleep(300);
  eq([await plan(), /고친 내용이 있어 그대로 두었습니다/.test(await toast())], [['시티드 로우/3/12/25', '플랭크/3/40/'], false], '누른 대로 AI 계획이 된다');

  step('모두 맞음: 창 뒤에서 손으로 넣은 줄로 되돌아간 운동도 창에 보인 그대로 들어간다');
  await open('row'); await land('row', { exercises: [prop('런지', '런지 맨몸으로 10개씩 두 세트 할게요', 2, [{ w: null, r: 10 }, { w: null, r: 10 }])] }); await fin(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); ok(/런지 · 10회 × 2세트/.test(await sheet()), '창에 보인 숫자', await sheet());
  await land('row', { exercises: [] }); eq((await t.s('row')).entries.map((e) => [e.name, e.src, !!e.need]), [['스쿼트', 'manual', false], ['런지', 'manual', false]], '(새 정리가 빠뜨려 손으로 넣은 줄로 되돌아갔다)');
  await tap('finOkAll'); await late(); eq([await st('row'), (await t.payload('row')).ex.map((x) => x[0] + ' ' + x[2])], ['done', ['스쿼트 20kg × 12회 × 3세트', '런지 10회 × 2세트']], '두 번 적히지 않고 보인 그대로 나간다');

  step('모두 추가: 창 뒤에서 새 정리가 다음에 할 운동으로 읽어도, 고른 답이 이긴다');
  await open('next'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await land('next', { suspects: [sus('레그 프레스', { why: '다음에 하겠다고 말한 운동', sets: [] })] }); await tap('finSusAdd'); await late();
  eq([await st('next'), await names('next')], ['done', ['스쿼트', '레그 프레스']], '추가한 운동이 나간다');

  step('빼고 확정: 창 뒤에서 확실한 카드로 올라와도 빼고, 다시 고쳐 정리해도 꺼내지 않는다');
  const press = D.ex({ name: '레그 프레스', said_as: '스쿼트', quote: '스쿼트 20킬로로 12개씩 세 세트 갈게요', seg: 1, sets: [{ w: 20, r: 12 }] });
  await open('skip'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await land('skip', { exercises: [prop('레그 프레스', '스쿼트 20킬로로 12개씩 세 세트 갈게요', 1, [{ w: 20, r: 12 }])] }); await tap('finSusSkip'); await late();
  eq([await st('skip'), await names('skip'), (await t.s('skip')).entries.map((e) => e.name)], ['done', ['스쿼트'], ['스쿼트']], '카드로도 남지 않는다');
  await t.act('reopen').click(); await tap('confirmOk'); await t.sleep(400); await land('skip', { exercises: [prop('레그 프레스', '스쿼트 20킬로로 12개씩 세 세트 갈게요', 1, [{ w: 20, r: 12 }])] }); eq((await t.cards()).map((c) => c.name), ['스쿼트'], '이번에는 확실하다고 해도 다시 제안하지 않는다');
  await land('skip', { suspects: [sus('레그 프레스')] }); eq((await t.s('skip')).ai2.suspects, [], '확인이 필요한 항목에도 넣지 않는다');
  await say('skip', '스쿼트 다음에 레그 프레스 60킬로로 15개씩 두 세트 했습니다.', { exercises: [Object.assign({}, press, { said_as: '레그 프레스', quote: '레그 프레스 60킬로로 15개씩 두 세트 했습니다', seg: 0, sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }] })] });
  eq((await t.cards()).filter((c) => c.need).map((c) => c.name), ['레그 프레스'], '트레이너가 직접 말하면 다시 찾는다');

  step('이미 카드로 묻는 운동을 확인이 필요한 항목에서 한 번 더 묻지 않는다');
  await open('twice'); await page.locator('#entries .need-ed > summary').first().click(); await box('twice', '스쿼트', 'setw').first().fill('45'); await page.evaluate(() => document.activeElement.blur()); await t.sleep(200); await land('twice', { suspects: [sus('스쿼트')] });
  eq([(await t.cards()).map((c) => [c.name, c.need]), (await t.s('twice')).ai2.suspects, (await t.s('twice')).entries[0].sets[0].w], [[['스쿼트', true]], [], 45], '카드 하나에서만 묻고, 고친 숫자는 그대로다');

  step('말로 정리하기를 다시 할 때: 아님이라고 한 운동은 앞의 글에 이름이 있다고 돌아오지 않는다');
  const L1 = '런지 10킬로로 12개씩 2세트 했습니다.', lunge = (q) => D.ex({ name: '런지', said_as: '런지', quote: q, seg: 0, sets: [{ w: 10, r: 12 }, { w: 10, r: 12 }] });
  await open('voice'); await say('voice', L1, { exercises: [lunge('런지 10킬로로 12개씩 2세트 했습니다')] }); eq((await t.cards()).map((c) => c.name), ['스쿼트', '런지'], '말한 운동을 찾는다');
  await t.answer('런지', 'aiNo'); await t.sleep(300); if (await page.locator('#sheet-root [data-act="confirmOk"]').count()) await tap('confirmOk');
  await say('voice', L1 + ' 회원님 컨디션이 좋았습니다.', { exercises: [lunge('런지 10킬로로 12개씩 2세트 했습니다')] }); eq((await t.cards()).map((c) => c.name), ['스쿼트'], '다른 이야기를 덧붙였을 뿐이면 아님이 그대로다');
  await say('voice', L1 + ' 회원님 컨디션이 좋았습니다. 확인해 보니 런지도 10킬로로 12개씩 했습니다.', { exercises: [lunge('런지도 10킬로로 12개씩 했습니다')] }); eq((await t.cards()).map((c) => c.name), ['스쿼트', '런지'], '그 운동을 새로 말하면 다시 찾는다');

  step('계획의 세트 칸: 비우거나 너무 큰 수를 적으면 실제로 나갈 수를 바로 보여 준다');
  await open('sets'); await page.locator('#plan-edit [data-k="sets"]').nth(0).fill(''); await page.locator('#plan-edit [data-k="sets"]').nth(1).fill('15'); await page.evaluate(() => document.activeElement.blur()); await t.sleep(200);
  eq((await plan()).map((x) => x.split('/')[1]), ['1', '12'], '보이는 수'); await fin(); eq((await kept('sets')).map((x) => x.split('/').slice(1).join('/')), ['1/12/25', '12/40/'], '저장한 수');

  step('운동이 없는 일지: 함께 나갈 것을 빠짐없이 적는다');
  await open('blank'); await fin(); await t.sheet(/회원에게 보일 내용이 없습니다/); { const p = await sheet(); ok(['숙제', '오늘 잘한 점', '회원 상태'].every((x) => p.indexOf(x) >= 0) && !/수업 시간만/.test(p), '숙제·잘한 점·상태도 나간다고 적는다', p); } await t.closeSheet();

  step('초점만 있는 계획은 회원 화면에도 보인다');
  await open('focus'); await t.act('pdel').click(); await t.sleep(300); await page.fill('#plan-edit [data-inp="pfocus"]', '어깨 풀고 등 운동'); await fin(); eq(await st('focus'), 'done', '확정');
  await t.go('#/member/m_a'); ok(/다음 수업 계획 ?초점: 어깨 풀고 등 운동/.test(await t.text('#app')), '회원 화면의 다음 수업 계획', (await t.text('#app')).slice(0, 600));

  step('종료 안내: 비우기만 한 칸도 고치던 것으로 보고, 막 뜬 안내는 누르던 손가락에 반응하지 않는다');
  await t.startLesson('m_o');
  const past = (ms) => page.evaluate((n) => { const N = window.NG, s = N.M.live(); N.Rec.heard = () => 0; N.Rec.needTap = () => true; s.txAt = 0; s.planMin = (Date.now() - s.startAt - n) / 60000 - (s.extraMin || 0); }, ms), live = () => page.evaluate(() => !!window.NG.M.live());
  await t.go('#/member/m_o'); await page.locator('[data-act="memberForm"][data-id="m_o"]').first().click(); await page.fill('#mf-caution', ''); await past(1000); await t.sleep(2500);
  eq([await t.sheetTitle(), await page.inputValue('#mf-caution')], ['회원 정보 수정', ''], '주의사항을 지우던 창이 그대로 있다'); await t.act('memberSave').click();
  await t.wait(() => document.querySelector('#sheet-root [data-act="endNow"]'), null, 5000, '종료 안내'); await page.evaluate(() => document.querySelector('#sheet-root [data-act="endNow"]').click()); await t.sleep(200);
  eq([await live(), await page.evaluate(() => window.NG.M.member('m_o').caution)], [true, ''], '안내가 뜨자마자 눌린 것은 수업을 끝내지 않는다'); await t.sleep(800); await tap('endNow');
  await t.wait(() => /^#\/review\//.test(location.hash) && document.querySelector('#ai-card'), null, 15000, '일지 검토 화면'); eq(await live(), false, '보고 누르면 끝난다');
});
