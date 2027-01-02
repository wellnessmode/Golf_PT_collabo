#!/usr/bin/env node
/* W) 마지막 손질: 수업 시작에서 동의를 받으면 그 수업이 시작된다 · 확정 창은 추가하면 나갈 글까지 보여 주고 하지 않은 운동을 앞세우지 않는다 ·
      답하지 않은 운동은 다시 정리해도 없어지지 않는다 · 종료 안내는 적던 창을 기다린다 · 숫자를 고르면 같은 것을 묻던 줄도 없어진다 */
'use strict';
const D = require('./data');
require('./lib').flow('w-close', '동의 뒤 바로 시작 · 확정 창의 글 · 빠진 운동 · 적던 창', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const sq = (o) => D.entry17('스쿼트', '하체', [[20, 12], [20, 12], [20, 12]], o);
  const txt = (...l) => ({ seq: l.length, sttOk: l.length, aiTx: l.length, tx: l.map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })) });
  const hand = (name) => { const e = D.entry17(name, '하체', [[10, 10]]); e.sets.forEach((x) => { x.done = false; }); return e; };
  const FB = { w: '끝까지 힘을 일정하게 주었습니다', f: '발 위치를 조금 더 높게 놓습니다', c: [] };
  const press = (o) => Object.assign({ name: '레그 프레스', part: '하체', why: '확실하지 않음', q: '레그프레스 육십 킬로 열다섯 개 갈게요', seg: 1, said: '레그프레스', unit: 'rep', sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }, { w: 60, r: 15 }], fb: FB }, o || {});
  const TEXTS = { sum: [{ t: '오늘은 스쿼트를 20kg로 진행했습니다.', about: ['스쿼트'] }, { t: '레그 프레스를 60kg로 15회씩 했습니다.', about: ['레그 프레스'] }], coach: [{ t: '스쿼트는 무릎을 밖으로 밀어 주세요.', about: ['스쿼트'] }, { t: '레그 프레스는 발을 높게 놓고 밀어 주세요.', about: ['레그 프레스'] }] };
  const shown = { summary: '오늘은 스쿼트를 20kg로 진행했습니다.', coaching: '스쿼트는 무릎을 밖으로 밀어 주세요.' };
  const rows = [
    conf('add', Object.assign({ entries: [sq()], ai2: ai2(Object.assign({ suspects: [press()] }, TEXTS)) }, shown)),
    conf('two', { entries: [sq()], ai2: ai2({ suspects: [press(), press({ name: '런지', lost: 1, why: '앞선 정리에는 있었는데 이번 정리에서는 나오지 않은 운동입니다', q: '런지 갈게요', fb: null })] }) }),
    conf('run', Object.assign(txt(D.SEG1), { entries: [sq()], ai2: ai2({ suspects: [press(), press({ name: '플랭크', why: '다음에 하겠다고 말한 운동' }), press({ name: '덤벨 컬', sets: [] })] }) })),
    conf('skip', Object.assign(txt(D.SEG1), { entries: [sq(), hand('런지')], ai2: ai2({ suspects: [press()] }) })),
    conf('late', Object.assign(txt(D.SEG1), { entries: [sq()], ai2: ai2({ suspects: [press({ name: '딥스', sets: [], fb: null, q: '딥스 갈게요' }), press()] }) })),
    conf('say', { entries: [sq({ say: { unit: 'rep', sets: [{ w: 25, r: 12 }, { w: 25, r: 12 }, { w: 25, r: 12 }], q: '스쿼트는 25킬로였습니다', was: 'rep|20x12 20x12 20x12' } }), D.entry17('런지', '하체', [[null, 10]])],
      uncertain: ['스쿼트 무게가 수업 뒤 정리에서는 25kg, 기록에서는 20kg입니다. 확인해 주세요.', '스쿼트 25kg 세트에서 무릎 통증을 말했는지 분명하지 않습니다.', '런지 10회가 한쪽 기준인지 확인이 필요합니다.'],
      ai2: ai2({ uncertain: ['스쿼트 무게가 수업 뒤 정리에서는 25kg, 기록에서는 20kg입니다. 확인해 주세요.', '스쿼트 25kg 세트에서 무릎 통증을 말했는지 분명하지 않습니다.', '런지 10회가 한쪽 기준인지 확인이 필요합니다.'] }) }),
    conf('none', { entries: [], aiState: 'empty', ai2: undefined, tx: [] })
  ];
  rows.forEach((s) => { if (s.ai2 === undefined) delete s.ai2; });
  const plan0 = { focus: '하체', by: 'ai', from: 'old', items: [{ name: '런지', part: '하체', unit: 'rep', sets: 3, reps: 10, w: null, note: '' }] };
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 30, at), D.added('m_o', 20, at)].concat(rows.map(D.usedBy)),
    members: [D.member17('m_a', '김회원', { consent: D.consent(4, at), nextPlan: plan0 }), D.member17('m_o', '이회원', { consent: D.consent(3, at) })] });
  await t.fastSegments();
  const sheet = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const main = () => page.evaluate(() => [...document.querySelectorAll('#sheet-root .btn-col .btn')].map((b) => (b.classList.contains('primary') ? '*' : '') + b.textContent.trim()));
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const names = async (sid) => (await t.payload(sid)).ex.map((x) => x[0]), toast = () => t.text('#toast-root'), live = () => page.evaluate(() => { const s = window.NG.M.live(); return s ? s.memberId : null; });
  const seen = () => page.evaluate(() => { const f = [...document.querySelectorAll('#app textarea, #app input')].map((x) => x.value); return (document.querySelector('#app').textContent + ' ' + f.join(' ') + ' ' + document.querySelector('#sheet-root').textContent).replace(/\s+/g, ' '); });

  step('처음 열었을 때: 달라진 점에 새 동의서 이야기까지 있다');
  await t.wait(() => { const n = document.querySelector('#news'); return n && /새 동의서에 서명한 회원부터/.test(n.textContent); }, null, 8000, '새 동의서 줄(화면을 옮기지 않아도)');
  eq([await page.locator('#news li').count(), /“횟수 고치기”에서 바로잡으세요/.test(await t.text('#news')), /“만료회원” 폴더로 들어가고/.test(await t.text('#news'))], [18, true, true], '열여덟 줄'); await t.shot('news');

  step('확정 창은 추가하면 회원에게 나갈 글까지 보여 준다');
  await open('add'); ok(!/레그 프레스를 60kg|발을 높게|발 위치를/.test(await seen()), '검토 화면에는 아직 그 운동의 글이 없다');
  await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await t.shot('held-text');
  { const p = await seen(), want = [FB.w, FB.f, '레그 프레스는 발을 높게 놓고 밀어 주세요.', '레그 프레스를 60kg로 15회씩 했습니다.']; eq(want.filter((x) => p.indexOf(x) < 0), [], '피드백·코칭·요약이 창에 있다');
    ok(!/오늘은 스쿼트를|무릎을 밖으로/.test(await sheet()), '이미 보이던 글은 되풀이하지 않는다', await sheet());
    ok(!/다음 수업/.test(await sheet()), '회원에게 나가지 않는 계획은 적지 않는다', await sheet());
    eq(await main(), ['*모두 추가하고 확정', '빼고 확정', '돌아가서 확인'], '이번 정리가 근거와 함께 찾은 운동이면 추가가 앞선다');
    await tap('finSusAdd'); const s = await t.s('add'), q = await t.payload('add'), out = JSON.stringify(q); eq([s.status, q.ex.map((x) => x[0]), want.filter((x) => out.indexOf(x.replace(/\.$/, '')) < 0)], ['done', ['스쿼트', '레그 프레스'], []], '보인 그대로 나간다'); }

  step('이번 정리에서 빠진 운동이 섞여 있으면 돌아가서 고르는 쪽을 앞세운다');
  await open('two'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 2개/); eq(await main(), ['*돌아가서 확인', '모두 추가하고 확정', '빼고 확정'], '단추 차례');
  await tap('finSusBack'); eq([(await t.s('two')).status, await page.evaluate(() => document.querySelector('#ai-card .uncertain').getBoundingClientRect().top >= 0)], ['draft', true], '확인할 자리로 간다');

  step('답하지 않은 운동은 다시 정리해도 말없이 없어지지 않는다');
  const again = async (sid, json) => { t.script.organize = [{ json: D.organize(json) }]; t.script.plan = [{ json: D.PLAN }]; const n = t.aiCalls('organize').length; await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > n, 10000, 'AI 정리 부름'); await t.waitAi(sid, 'ok'); await t.waitPlan(sid); await t.sleep(250); };
  const sus = async (sid) => ((await t.s(sid)).ai2.suspects || []).map((x) => [x.name, x.lost || 0]);
  await open('run'); await again('run', { exercises: [D.SQUAT] }); eq(await sus('run'), [['레그 프레스', 1]], '숫자까지 들은 운동만 남는다(다음에 할 운동·이름만 있는 것은 아님)');
  ok(/앞선 정리에서 확신하지 못한 운동인데 이번 정리에서는 나오지 않았습니다/.test(await t.text('#ai-card .uncertain')), '까닭을 적는다', await t.text('#ai-card .uncertain'));
  await fin(); await t.sheet(/레그 프레스 · 60kg × 15회 × 3세트/); await tap('finSusSkip'); eq([(await t.s('run')).status, await names('run')], ['done', ['스쿼트']], '빼고 확정');
  await t.act('reopen').click(); await tap('confirmOk'); await t.sleep(500); await again('run', { exercises: [D.SQUAT] }); eq(await sus('run'), [], '빼기로 한 운동은 다시 고쳐 정리해도 또 꺼내지 않는다');
  await open('skip'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 1개/); await tap('finSusSkip'); await t.sheet(/완료 표시가 없는 운동 1개/); await tap('finHandBack');
  await again('skip', { exercises: [D.SQUAT] }); eq(await sus('skip'), [], '빼기로 했으면 확정하지 않고 돌아가 다시 정리해도 꺼내지 않는다');
  await open('late'); await fin(); await t.sheet(/AI가 확신하지 못한 운동 2개/);
  await page.evaluate(() => { const N = window.NG, s = N.M.session('late'); N._t.applyAi(s, { quality: 'good', exercises: [] }); N.M.putSession(s); });   // 창 뒤에서 새 정리가 들어왔다: 둘 다 나오지 않았다
  await tap('finSusAdd'); if ((await t.s('late')).status === 'draft') { await t.sheet(/들어왔습니다/); await tap('finLateOk'); }
  eq([(await t.s('late')).status, await names('late')], ['done', ['스쿼트', '딥스', '레그 프레스']], '창에 보인 운동은 모두 들어간다');

  step('숫자를 고르면 같은 것을 묻던 AI의 줄도 없어진다');
  await open('say'); ok(/확인해 주세요/.test(await t.text('#ai-card .uncertain')), '고르기 전에는 있다'); await t.act('sayKeep').click(); await t.sleep(300);
  { const s = await t.s('say'), want = ['스쿼트 25kg 세트에서 무릎 통증을 말했는지 분명하지 않습니다.', '런지 10회가 한쪽 기준인지 확인이 필요합니다.']; eq([s.uncertain, s.ai2.uncertain, s.entries[0].sets[0].w], [want, want, 20], '그 운동의 그 숫자를 묻던 줄만 지운다'); }

  step('내용 없는 수업을 확정하면 무엇이 나가는지 그대로 적는다');
  await open('none'); await fin(); await t.sheet(/회원에게 보일 내용이 없습니다/); ok(/수업 시간만 올라갑니다/.test(await sheet()), '하지 않은 운동으로 만든 지난 계획은 나가지 않는다', await sheet());
  const saved = () => page.evaluate(() => JSON.stringify(window.NG.M.member('m_a').nextPlan)), was = await saved(); await tap('finEmpty');
  eq([(await t.s('none')).status, (await t.payload('none')).np, JSON.parse(was).items.length > 0, await saved() === was], ['done', null, true, true], '회원에게 저장돼 있던 계획은 그대로 남는다');

  step('새 동의서: 수업 시작에서 왔으면 서명한 뒤 그 수업이 시작된다');
  await t.go('#/consent/m_o'); await t.go('#/member/m_o'); await t.act('startFor', '[data-id="m_o"]').click(); await t.sheet(/서명이 끝나면 바로 수업을 시작합니다/); await tap('csStart'); await page.waitForSelector('#sign');
  await t.go('#/members'); await t.consent('m_o'); await t.sleep(300);
  eq([await live(), /수업은 “수업 시작”을 눌러야 시작됩니다/.test(await toast()), /^#\/member\//.test(await page.evaluate(() => location.hash))], [null, true, true], '서명하지 않고 나갔다가 회원 화면에서 받으면 수업은 시작되지 않고, 그렇게 알린다');
  await page.evaluate(() => { const m = window.NG.M.member('m_o'); m.consent.v = 3; return window.NG.M.putMember(m); });
  await t.tapStart('m_o'); await t.sheet(/동의 문구가 바뀌었습니다/); await tap('csStart'); await page.waitForSelector('#sign'); await t.consent('m_o');
  await t.wait(() => /^#\/lesson\//.test(location.hash) && document.querySelector('#recbar') && window.NG.Rec.isOn(), null, 10000, '수업과 녹음이 시작됨');
  eq([await live(), await page.evaluate(() => window.NG.M.member('m_o').consent.v), await sheet()], ['m_o', 6, ''], '더 누를 것 없이 녹음까지 켜진다'); await t.shot('lesson');

  step('종료 안내는 적던 창을 기다린다');
  const past = (ms) => page.evaluate((n) => { const N = window.NG, s = N.M.live(); N.Rec.heard = () => 0; N.Rec.needTap = () => true; s.txAt = 0; s.planMin = (Date.now() - s.startAt - n) / 60000 - (s.extraMin || 0); }, ms);
  const back3 = () => page.evaluate(() => { const u = window.NG.ui; u.signWait.at -= 181000; u.inpAt -= 181000; });
  await t.act('voice').click(); await page.fill('#voice-text', '스쿼트 20킬로 12회 3세트'); await tap('voiceParse'); await past(1000); await t.sleep(2500);
  eq([await t.sheetTitle(), await page.locator('[data-act="voiceAdd"]').count()], ['말로 기록', 1], '예정 시각이 지나도 말로 기록 창이 그대로 있다');
  await tap('voiceAdd'); await t.sheet(/이회원 회원 수업 시간이 끝났습니다/, 4000); await tap('extend');
  eq((await page.evaluate(() => window.NG.M.live().entries.map((e) => [e.name, e.sets.length])))[0], ['스쿼트', 3], '추가한 운동은 기록에 있고, 그 뒤에 안내가 뜬다');
  await t.act('voice').click(); await page.fill('#voice-text', '버드독, 케이블 스노우 엔젤 18킬로 15개 2세트, 골반 내회전'); await tap('voiceParse');
  eq(await page.locator('#sheet-b .rows .row').evaluateAll((l) => l.map((x) => x.querySelector('.row-t').textContent + ' · ' + x.querySelector('.row-s').textContent)), ['버드독 · 무게·횟수 없음', '케이블 스노우 엔젤목록에 없는 이름 · 18kg × 15회 × 2세트', '골반 내회전 · 무게·횟수 없음'], '말로 기록: 이름만 말한 운동과 목록에 없는 운동도 저마다 한 줄이다');
  await tap('voiceAdd'); eq(await page.evaluate(() => window.NG.M.live().entries.slice(1).map((e) => [e.name, window.NG.L.performed(e), window.NG.L.setsSummary(e)])), [['버드독', true, ''], ['케이블 스노우 엔젤', true, '18kg × 15회 × 2세트'], ['골반 내회전', true, '']], '모두 한 운동으로 기록된다');
  await t.go('#/members'); await page.locator('header [data-act="memberForm"]').click(); await past(1000); await t.sheet(/수업 시간이 끝났습니다/, 4000); await tap('extend'); ok(true, '아무것도 적지 않은 창은 기다리지 않는다');
  await page.locator('header [data-act="memberForm"]').click(); await page.fill('#mf-name', '박회원'); await past(90000); await t.sleep(2500);
  eq([await t.sheetTitle(), await page.inputValue('#mf-name'), await live()], ['회원 추가', '박회원', 'm_o'], '회원 추가에 적던 이름이 남아 있고, 한참 지났어도 바로 끝내지 않는다');
  await t.act('memberSave').click(); await t.sheet(/수업 시간이 끝났습니다/, 4000); await tap('extend'); eq(await page.evaluate(() => window.NG.S.members.some((m) => m.name === '박회원')), true, '저장한 뒤에 안내가 뜬다');
  await page.evaluate(() => { location.hash = '#/lesson/' + window.NG.M.live().id; }); await page.waitForSelector('#recbar'); await t.act('voice').click(); await page.fill('#voice-text', '런지 10회 2세트'); await past(1000); await t.sleep(1500);
  await page.evaluate(() => { window.NG.ui.signWait.at -= 181000; }); await t.sleep(1500); eq(await t.sheetTitle(), '말로 기록', '3분이 지났어도 방금까지 적던 창이면 더 기다린다'); await back3();
  await t.sheet(/수업 시간이 끝났습니다/, 4000); eq([await page.evaluate(() => window.NG.M.live().memos.map((x) => x.text)), /말로 기록에 적던 글을 메모로 남겼습니다/.test(await toast())], [['런지 10회 2세트'], true], '3분 동안 손대지 않으면 안내가 뜨고 적던 글은 메모로 남는다');
  await tap('endNow'); await t.wait(() => /^#\/review\//.test(location.hash) && document.querySelector('#ai-card'), null, 15000, '일지 검토 화면'); ok(/런지 10회 2세트/.test(await t.text('#app')), '검토 화면에 그 메모가 보인다');

  step('카메라 허용을 묻는 사이에 닫으면 늦게 켜진 카메라를 바로 끈다');
  eq(await page.evaluate(async () => {
    const md = navigator.mediaDevices, real = md.getUserMedia, off = []; let give;
    const cam = (n) => ({ getTracks: () => [{ stop: () => { off.push(n); } }], getVideoTracks: () => [{ readyState: 'live', addEventListener: () => { } }] });
    Object.defineProperty(md, 'getUserMedia', { configurable: true, value: () => new Promise((r) => { give = r; }) });
    const Md = window.NG.Media, a = Md.startCam(null); Md.stopCam(); give(cam('닫음')); const r1 = await a;
    const b = Md.startCam(null), g1 = give, c = Md.startCam(null), g2 = give; g2(cam('둘째')); const r3 = await c; g1(cam('첫째')); const r2 = await b;
    const mid = off.slice(); Md.stopCam(); Object.defineProperty(md, 'getUserMedia', { configurable: true, value: real });
    return [r1, r2, !!r3, mid, off];
  }), [null, null, true, ['닫음', '첫째'], ['닫음', '첫째', '둘째']], '닫았거나 바꾼 카메라만 꺼진다');
});
