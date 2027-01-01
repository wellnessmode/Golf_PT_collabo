#!/usr/bin/env node
/* ZB) 확정 창은 되풀이되지 않고, 화면·미리보기에 보인 그대로 나간다: 계획의 운동을 모두 뺐을 때 · 회원 상태 · 창 뒤에서 자리를 옮긴 운동 · 계획을 만드는 중에 새로 고침 */
'use strict';
const D = require('./data');
require('./lib').flow('zb-close', '확정 창은 되풀이되지 않는다 · 보인 그대로 나간다', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY; let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const LATQ = '랫풀다운 30킬로로 15개씩 두 세트 하겠습니다', LUNQ = '런지 맨몸으로 10개씩 두 세트 할게요', tx = [D.SEG1, D.SEG2].map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })).concat([{ q: 3, at: 360000, t: '이번에는 ' + LATQ + '. 하나 둘 셋.' }]);
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++k) * H - 2 * H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), seq: 3, sttOk: 3, aiTx: 3, tx: JSON.parse(JSON.stringify(tx)), next: { focus: '', items: [], by: 'rule' } }, o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o)), sq = (id) => row(id, '스쿼트', '하체', [[20, 12], [20, 12], [20, 12]]);
  const need = (id, name, part, sets, q, seg) => { const e = row(id, name, part, sets, { src: 'ai', aiNew: true, need: true, touched: false, ai: { q, seg, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }); e.sets.forEach((x) => { x.done = false; }); return e; };
  const lat = (id) => need(id, '랫풀다운', '등', [[30, 15], [30, 15]], LATQ, 3), lun = (id) => need(id, '런지', '하체', [[null, 10], [null, 10]], LUNQ, 2);
  const sus = (name, q, seg, sets) => ({ name, part: '하체', why: '확실하지 않음', q, seg, said: name, unit: 'rep', sets, fb: null }), latS = () => sus('랫풀다운', LATQ, 3, [{ w: 30, r: 15 }, { w: 30, r: 15 }]);
  const OLD = '오늘 20kg로 세 세트를 마쳐 조금 올립니다.', ROW = '지난 수업에서 하체를 주로 했습니다.';
  const item = (name, w) => ({ name, part: '등', unit: 'rep', sets: 3, reps: 12, w, note: '' }), aiP = (...l) => ({ focus: '', by: 'ai', items: l });
  const rows = [
    conf('drop', { entries: [sq('drop')], next: aiP(item('랫풀다운', 32.5)), ai2: ai2({ suspects: [latS()] }) }),
    conf('dropone', { entries: [sq('dropone')], next: aiP(item('랫풀다운', 32.5), item('스쿼트', 22)), ai2: ai2({ suspects: [latS()] }), high: '랫풀다운 자세가 좋았습니다.', edited: { high: 1 } }),
    conf('noagain', { entries: [sq('noagain'), lat('noagain')], next: aiP(item('랫풀다운', 32.5)) }),
    conf('window', { entries: [sq('window'), lat('window')], next: aiP(item('랫풀다운', 32.5)) }),
    conf('only', { entries: [lat('only')], next: aiP(item('시티드 로우', 25)) }),
    conf('stale', { entries: [sq('stale')], next: aiP(item('랫풀다운', 32.5)), aiNo: { '랫풀다운': 1 } }),
    conf('state', { entries: [sq('state'), lat('state')], feel: 'ok', pain: '오른쪽 어깨 뻐근함', cond: '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.', ai2: ai2({ cond: '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.' }) }),
    conf('state2', { entries: [sq('state2'), lat('state2')], feel: 'ok', pain: '오른쪽 어깨 뻐근함', cond: '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.', ai2: ai2({ cond: '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.' }) }),
    conf('state3', { entries: [sq('state3'), lat('state3')], feel: 'ok', pain: '', cond: '컨디션이 좋았습니다.', ai2: ai2({ cond: '컨디션이 좋았습니다.' }) }),
    conf('num', { entries: [sq('num')], feel: 'ok', pain: '', cond: '스쿼트 20kg이 무겁지 않다고 했습니다.', ai2: ai2({ cond: '스쿼트 20kg이 무겁지 않다고 했습니다.' }) }),
    conf('moved', { entries: [sq('moved'), lun('moved')] }), conf('out', { entries: [sq('out'), lun('out')] }), conf('lost', { entries: [sq('lost'), lun('lost')] }),
    conf('up', { entries: [sq('up')], ai2: ai2({ suspects: [sus('런지', LUNQ, 2, [{ w: null, r: 10 }, { w: null, r: 10 }])] }) }),
    conf('load', { entries: [sq('load')], next: { focus: '', by: 'rule', items: [item('스쿼트', 25)] } }), conf('fail', { entries: [sq('fail')], next: aiP(item('시티드 로우', 25)) }),
    conf('fix', { entries: [sq('fix')], next: aiP(Object.assign(item('스쿼트', 22), { note: OLD }), Object.assign(item('시티드 로우', 25), { note: ROW })) }),
    conf('fixnow', { entries: [sq('fixnow')], next: aiP(Object.assign(item('스쿼트', 22), { note: OLD }), Object.assign(item('시티드 로우', 25), { note: ROW })) })
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows, ledger: [D.added('m_a', 40, at)].concat(rows.map(D.usedBy)), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })] });
  await t.fastSegments();
  const tap = async (a) => { await page.locator('#sheet-root [data-act="' + a + '"]').last().click(); await t.sleep(300); }, toast = () => t.text('#toast-root');
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(250); }, fin = async () => { await t.act('finalize').click(); await t.sleep(300); };
  const st = async (sid) => (await t.s(sid)).status, np = async (sid) => page.evaluate(([id, sent]) => sent ? ['회원에게 나감'] : ((window.NG.M.session(id).next || {}).items || []).map((x) => x.name + ' ' + window.NG.L.planItemText(x)), [sid, (await t.payload(sid)).np]);
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => ['name', 'sets', 'reps', 'w'].map((k) => r.querySelector('[data-k="' + k + '"]').value).join('/'))), line = () => t.text('#plan-edit .plan-st');
  const field = (f) => page.inputValue('#app [data-inp="sfield"][data-f="' + f + '"]');
  // 창이 뜨는 대로 고르며 확정될 때까지 간다. 지나온 창의 제목을 돌려준다
  const through = async (sid, picks) => { const l = []; for (let i = 0; i < 8 && await st(sid) === 'draft'; i++) { const a = await page.evaluate((p) => p.find((x) => document.querySelector('#sheet-root [data-act="' + x + '"]')), picks); if (!a) break; l.push(await t.sheetTitle()); await t.sleep(200); await tap(a); } return l; };

  step('AI 계획의 운동을 모두 빼도 확정 창은 한 번만 뜨고, 화면의 계획이 바로 바뀐다');
  await open('drop'); eq(await plan(), ['랫풀다운/3/12/32.5'], '(AI 계획)'); await page.locator('#ai-card [data-act="susDrop"]').first().click(); await t.sleep(300); eq(await plan(), ['스쿼트/3/12/25'], '확인이 필요한 항목에서 지우면 계획에서도 바로 빠진다');
  await fin(); eq([await through('drop', ['finLateOk']), await st('drop'), await np('drop')], [[], 'done', ['스쿼트 25kg × 12회 × 3세트']], '보인 계획이 창 없이 나간다');
  await open('dropone'); await page.locator('#ai-card [data-act="susDrop"]').first().click(); await t.sleep(300); eq([await plan(), /직접 고친 오늘 잘한 점에 랫풀다운 이야기가 남아 있습니다/.test(await toast())], [['스쿼트/3/12/22'], true], '일부만 빠져도 바로 보이고, 직접 쓴 글에 남은 이야기는 알려 준다');
  await open('noagain'); t.script.plan = [{ json: D.PLAN, delay: 2500 }]; await t.act('planAi').click(); await t.sleep(300); await t.answer('랫풀다운', 'aiNo'); await t.sleep(300); eq(await plan(), ['스쿼트/3/12/25'], '계획을 다시 짜는 동안에도 뺀 운동은 바로 빠진다');
  await fin(); eq([await through('noagain', ['finNoPlan', 'finLateOk']), await st('noagain'), await np('noagain')], [['다음 수업 계획을 아직 만드는 중입니다'], 'done', ['스쿼트 25kg × 12회 × 3세트']], '지금 확정을 누르면 보인 계획이 나간다');
  await open('window'); t.script.plan = [{ json: D.PLAN, delay: 2500 }]; await t.act('planAi').click(); await t.sleep(300); await fin();
  eq([await through('window', ['finDrop', 'finNoPlan', 'finLateOk']), await st('window'), await np('window')], [['음성에서 찾은 운동 1개를 아직 확인하지 않았습니다', '다음 수업 계획을 아직 만드는 중입니다'], 'done', ['스쿼트 25kg × 12회 × 3세트']], '창에서 빼서 계획이 바뀌어도 더 묻지 않는다');
  await open('only'); t.script.plan = [{ json: D.PLAN, delay: 2500 }]; await t.act('planAi').click(); await t.sleep(300); await fin(); await tap('finDrop'); await tap('finNoPlan'); await t.sheet(/회원에게 보일 내용이 없습니다/); await t.closeSheet(); await t.sleep(300);
  eq([/짜는 중/.test(await line()), await t.act('planAi').count()], [false, 1], '지금 확정을 고르고 돌아오면 계획을 만드는 중이라고 하지 않는다', await line());

  await open('stale'); await fin(); eq([await through('stale', ['finLateOk']), await st('stale'), await np('stale')], [[], 'done', ['스쿼트 25kg × 12회 × 3세트']], '회원에게 나가지 않는 계획 때문에는 창을 띄우지 않는다');

  step('회원 상태: AI가 쓴 문장이 빠지면 그 자리에서 채운다. 미리보기도 나가는 것과 같다');
  await open('state'); await t.act('preview').click(); await t.sheet(/리포트 미리보기/); const pv = () => page.evaluate(async () => { const f = document.querySelector('#sheet-root .rp-frame'), p = await window.NG.U.unpackReport(f.src.split('#')[1]); return [p.cd, p.ex.map((x) => x[0]), p.sm, p.np]; }), p0 = await pv(); await t.closeSheet();
  eq(p0[0], '컨디션 보통. 오른쪽 어깨 뻐근함', '확인하지 않은 운동을 말하는 문장은 미리보기에 없다'); await t.answer('랫풀다운', 'aiNo'); await t.sleep(300); eq(await field('cond'), '컨디션 보통. 오른쪽 어깨 뻐근함', '아님을 누르면 수업 때 적은 컨디션이 칸에 보인다');
  await fin(); const p1 = await t.payload('state'); eq([await st('state'), p0], ['done', [p1.cd, p1.ex.map((x) => x[0]), p1.sm, null]], '미리보기로 본 것이 그대로 나간다');
  // 확정 창에서 빼고 확정을 고를 때: 화면에는 AI가 쓴 문장이 있었으므로, 대신 나갈 글을 창에서 미리 보여 준다
  const less = () => page.evaluate(() => { const l = document.querySelector('#sheet-root #gate-less'); return l ? l.previousElementSibling.textContent + ' / ' + l.textContent.replace(/\s+/g, ' ').trim() : ''; });
  await open('state2'); eq(await field('cond'), '랫풀다운을 할 때 어깨가 뻐근하다고 했습니다.', '(화면의 회원 상태)'); await fin(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/);
  eq(await less(), '빼고 확정하면 회원 상태는 이렇게 나갑니다. / 회원 상태컨디션 보통. 오른쪽 어깨 뻐근함', '창에서 미리 보여 준다'); await tap('finDrop'); eq([await st('state2'), (await t.payload('state2')).cd], ['done', '컨디션 보통. 오른쪽 어깨 뻐근함'], '보여 준 대로 나간다');
  await open('state3'); await fin(); await t.sheet(/운동 1개를 아직 확인하지 않았습니다/); eq(await less(), '', '빼도 회원 상태가 그대로이면 따로 적지 않는다'); await tap('finDrop'); eq((await t.payload('state3')).cd, '컨디션이 좋았습니다.', '(그대로 나간다)');
  await open('num'); await page.locator('#entries [data-inp="setw"]').first().fill('30'); await page.evaluate(() => document.activeElement.blur()); await t.sleep(300); eq(await field('cond'), '컨디션 보통.', '숫자를 고쳐 문장이 빠져도 칸에 바로 보인다'); await fin(); eq((await t.payload('num')).cd, '컨디션 보통.', '나간 회원 상태');

  step('확인 창 뒤에서 새 정리가 운동의 자리를 옮겨도, 고른 답이 통하고 그 자리로 간다');
  const LOW = Object.assign({}, D.LUNGE, { confidence: 'low' }), behind = async (sid, list) => { await open(sid); t.script.organize = [{ json: D.organize({ exercises: list }), delay: 1200 }]; t.script.plan = [{ json: D.PLAN, delay: 4000 }]; await t.act('reorganize').click(); await t.sleep(250); await page.evaluate(() => scrollTo(0, 99999)); await fin(); await tap('finNoAi'); await t.wait((x) => window.NG.M.session(x).aiState === 'ok', sid, 8000, '창 뒤의 새 정리'); await t.sleep(200); };
  const seen = (sel) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }, sel);
  await behind('moved', [LOW]); await tap('needBack'); eq([await t.sheetTitle(), await seen('#ai-card .uncertain')], ['', true], '돌아가서 확인: 확신하지 못한 운동으로 바뀌었으면 그 칸으로 간다');
  await behind('up', [D.LUNGE]); await tap('finSusBack'); eq([await t.sheetTitle(), await seen('#entries .ex.need')], ['', true], '돌아가서 확인: 카드로 올라왔으면 그 카드로 간다');
  await behind('out', [LOW]); eq([await through('out', ['finDrop', 'finNoPlan', 'finLateOk']), (await t.payload('out')).ex.map((x) => x[0])], [['음성에서 찾은 운동 1개를 아직 확인하지 않았습니다', '다음 수업 계획을 아직 만드는 중입니다', '묻는 사이에 AI 정리가 들어왔습니다'], ['스쿼트']], '빼고 확정: 확신하지 못한 운동으로 바뀌었어도 또 묻지 않는다');
  await behind('lost', [D.SQUAT]); eq([(await through('lost', ['finDrop', 'finNoPlan', 'finLateOk'])).filter((x) => /런지|확신하지/.test(x)), await st('lost')], [[], 'done'], '새 정리에서 빠졌어도 마찬가지다');

  step('계획을 만드는 사이에 무게를 고치면, 고치기 전 무게를 말하는 메모는 남지 않는다');
  const notes = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit .plan-row')].map((r) => (r.querySelector('.plan-note') || { textContent: '' }).textContent)), kg = async (v) => { await page.locator('#entries [data-inp="setw"]').first().fill(v); await page.evaluate(() => document.activeElement.blur()); await t.sleep(350); };
  const NEW = { focus: '', items: [{ name: '스쿼트', sets: 3, reps: 12, weight: 22, unit: 'rep', note: OLD }, { name: '플랭크', sets: 3, reps: 40, weight: null, unit: 'sec', note: '코어' }] };
  await open('fix'); eq(await notes(), [OLD, ROW], '(앞의 AI 계획)'); t.script.plan = [{ json: NEW, delay: 1500 }]; await t.act('planAi').click(); await t.sleep(300); await kg('30'); eq(await notes(), ['', ROW], '만드는 동안 보이는 앞의 계획에서도 바로 빠진다');
  await t.waitPlan('fix'); await t.sleep(300); eq([await plan(), await notes()], [['스쿼트/3/12/22', '플랭크/3/40/'], ['', '코어']], '새로 들어온 계획도 마찬가지다. 맞는 메모는 그대로 둔다');
  // 오늘 숫자와 다음 목표를 한 문장에 적은 메모(오늘 숫자만 보면 22kg 이 맞지 않아 보인다)도, 고친 숫자가 없으면 그대로 둔다
  const UP = '오늘 20kg 12회가 가벼웠으니 22kg으로 올립니다.', NEW2 = { focus: '', items: [Object.assign({}, NEW.items[0], { note: UP }), NEW.items[1]] };
  await open('fixnow'); t.script.plan = [{ json: NEW2, delay: 1500 }]; await t.act('planAi').click(); await t.waitPlan('fixnow'); await t.sleep(300); eq(await notes(), [UP, '코어'], '숫자를 고치지 않았으면 메모를 건드리지 않는다');

  step('계획 칸은 지금 상태를 바르게 말한다');
  t.okNet.push(['/claude', 500]); await open('fail'); t.script.plan = [{ status: 500, body: { error: 'mock' } }]; await t.act('planAi').click(); await t.waitPlan('fail'); await t.sleep(300); ok(/앞서 만든 계획을 그대로 둡니다/.test(await line()) && !/앱이 만든 초안/.test(await line()), 'AI로 다시 짜기가 실패하면 앞의 AI 계획이 남아 있다고 한다', await line());
  await open('load'); t.script.plan = [{ json: D.PLAN, delay: 3000 }]; await t.act('planAi').click(); await t.sleep(700); ok(/짜는 중/.test(await line()), '(만드는 중)'); t.okNet.push(['/claude', 'net']); await page.reload(); await page.waitForSelector('#entries .ex'); await t.folds(true); await page.waitForSelector('#plan-edit');
  await t.wait(() => { const s = window.NG.M.session('load'); return s.planState === 'ok' && !window.NG.ui.planBusy.load; }, null, 9000, '새로 고친 뒤 계획을 이어서 만든다'); await t.sleep(300);
  eq([/짜는 중/.test(await line()), await t.act('planAi').count()], [false, 1], '만드는 중에 새로 고치면 이어서 다시 만들고, 다 만들면 만드는 중이라고 하지 않는다', await line());
});
