#!/usr/bin/env node
/* ZQ) 손가락이 단추 위에 있는 사이에 화면이 바뀔 때. 누르던 단추가 없어지면 아이폰은 그 누름을 버리고, 안드로이드는 그 자리에 새로 온 단추를 누른다.
 *     뒤에서 온 변화(AI 계획, 새 정리, 녹음이 저절로 이어짐, 사진이 올라감)는 누름이 끝난 뒤에 그린다 · 그사이 달라진 줄은 누른 일을 하지 않고 먼저 보여 준다 · 켜기를 눌렀는데 꺼지지 않는다 */
'use strict';
const D = require('./data');
require('./lib').flow('zq-press', '누르고 있는 사이에 바뀌는 화면', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY, PH = 'ptm/e2eMediaTok00003/s_p/one.jpg';
  await t.ctx.route('**/ptm/**', (r) => r.fulfill({ status: 503, body: '' })); t.okNet.push(['/' + PH, 503]);   // 올라갔는지 물어도 서버가 답하지 못한다: “올리는 중”으로 남는다
  const need = (name, sets) => ({ id: 'e_' + name, name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true, ai: { q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } });
  const sus = (name, w) => ({ name, part: '팔', why: '확실하지 않음', q: name + ' 할게요', seg: 1, said: name, unit: 'rep', sets: [{ w, r: 12 }], fb: null });
  const ai2 = (l) => ({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: l });
  const les = (id, entries, l) => { const s = D.session17(id, 'm_b', now - 7200000, { status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(l || []), entries, next: { focus: '', items: [], by: 'rule' }, tx: [{ t: '런지 하겠습니다. 데드리프트 하겠습니다. 덤벨 컬 할게요. 레그 프레스 할게요.', at: 0, q: 1 }], aiTx: 1, seq: 1, sttOk: 1 }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const shot = D.entry17('스쿼트', '하체', [[20, 12], [20, 12]]); shot.media = [{ k: PH, t: 'p', at: now - 60000, up: 0 }];
  const S = [les('s_a', [need('런지', [[10, 10]]), need('데드리프트', [[40, 8]])]), les('s_b', [need('런지', [[10, 10]])], [sus('덤벨 컬', 5), sus('레그 프레스', 60)]), les('s_c', [D.entry17('스쿼트', '하체', [[20, 12], [20, 12]]), need('런지', [[10, 10]]), need('데드리프트', [[40, 8]])]), les('s_p', [shot])];
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)].concat(S.map(D.usedBy)) });
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(500); };
  // 손가락을 단추 위에 댄다. still = 대고 있는 그 단추가 아직 화면에 있는가
  const down = async (sel) => { await page.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await t.sleep(500); const b = await page.locator(sel).first().boundingBox(); await page.evaluate((s) => { window.__b = document.querySelector(s); }, sel); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); };
  const up = async (ms) => { await page.mouse.up(); await t.sleep(ms || 150); }, still = () => page.evaluate(() => document.contains(window.__b)), names = async (sid) => (await t.s(sid)).entries.map((e) => e.name + (e.need ? '?' : ''));
  const plan = () => page.evaluate(() => [...document.querySelectorAll('#plan-edit [data-k="name"]')].map((x) => x.value)), toast = () => t.text('#toast-root');
  // 뒤에서 일이 끝나 자료가 바뀌고 화면을 새로 그리라고 한 때
  const change = (sid, f) => page.evaluate(([id, src]) => { const s = window.NG.M.session(id); (0, eval)('(' + src + ')')(s); window.NG._t.refreshReview(s); }, [sid, f.toString()]);

  step('아님을 누르는 사이에 AI 계획이 왔다'); await open('s_a'); t.script.plan = [{ json: D.PLAN, delay: 900 }]; await page.evaluate(() => { window.NG._t.planAi('s_a', true); });
  const was = await plan(); await down('#entries [data-act="aiNo"][data-e="e_런지"]'); await t.wait(() => window.NG.M.session('s_a').planState !== 'run', null, 6000, '계획이 옴'); await t.sleep(60);
  eq([await still(), await plan()], [true, was], '누르고 있는 단추가 그대로 있고, 계획은 아직 그리지 않았다'); await up();
  eq(await names('s_a'), ['데드리프트?'], '누른 대로 뺐다'); const got = await plan(); ok(got.length > 0 && JSON.stringify(got) === JSON.stringify((await t.s('s_a')).next.items.map((x) => x.name)), '손을 떼자 계획이 보인다', got);

  step('손을 대고만 있거나, 화면을 밀거나, 누름이 되지 않고 끝났다: 그래도 그린다'); const focus = () => page.evaluate(() => document.querySelector('#plan-edit [data-inp="pfocus"]').value);
  await down('#entries [data-act="aiNo"]'); await change('s_a', (s) => { s.next.focus = '하나'; }); eq(await focus() === '하나', false, '아직 그리지 않았다'); await t.sleep(1700); eq([await focus(), await still()], ['하나', false], '1.5초가 지나면 그린다'); await page.mouse.move(2, 2); await up(); eq(await names('s_a'), ['데드리프트?'], '밀려난 단추는 눌리지 않았다');
  const ptr = (type) => page.evaluate((ty) => window.__b.dispatchEvent(new PointerEvent(ty, { bubbles: true, pointerType: 'touch' })), type), touch = async () => { await page.evaluate(() => { window.__b = document.querySelector('#entries [data-act="aiNo"]'); }); await ptr('pointerdown'); };
  await touch(); await change('s_a', (s) => { s.next.focus = '둘'; }); await ptr('pointercancel'); await t.sleep(60); eq(await focus(), '둘', '화면을 밀기 시작하면 바로 그린다');
  await touch(); await change('s_a', (s) => { s.next.focus = '셋'; }); await ptr('pointerup'); eq(await focus(), '둘', '손을 뗀 바로 뒤에는 누름을 기다린다'); await t.sleep(600); eq(await focus(), '셋', '누름이 오지 않으면 그린다');
  await page.evaluate(() => { document.querySelector('#plan-edit').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); }); await change('s_a', (s) => { s.next.focus = '넷'; }); eq(await focus(), '넷', '단추가 아닌 곳에 댄 손가락은 막지 않는다');

  step('맞음을 누르는 사이에 숫자가 바뀌었다: 보지 못한 숫자를 확인한 것으로 하지 않는다');
  await down('#entries [data-act="aiOk"]'); await change('s_a', (s) => { s.entries[0].sets[0].w = 50; }); await up(); eq([await names('s_a'), /그 사이에 새로 정리한 내용이 들어왔습니다/.test(await toast()), /50kg/.test(await t.text('#entries'))], [['데드리프트?'], true, true], '새 숫자를 보여 주고 다시 묻는다');
  await t.sleep(500); await down('#entries [data-act="aiOk"]'); await up(); eq(await names('s_a'), ['데드리프트'], '본 뒤에 누르면 확인된다');

  step('일지 확정을 누르는 사이에 새 내용이 왔다'); await down('[data-act="finalize"]'); await change('s_a', (s) => { s.summary = '새로 들어온 요약입니다.'; }); await up(300);
  eq([(await t.s('s_a')).status, /새로 들어온 내용이 있습니다/.test(await toast())], ['draft', true], '확정하지 않고 먼저 보여 준다'); eq(await page.evaluate(() => document.querySelector('[data-inp="sfield"][data-f="summary"]').value), '새로 들어온 요약입니다.', '새 요약이 보인다');

  // 칸에서 손을 떼면 미뤄 둔 화면을 그린다(0.2초 뒤). 그때 확정을 누르고 있어도, 새로 볼 것이 없으면 다시 묻지 않는다
  await t.sleep(500); await page.locator('[data-inp="sfield"][data-f="summary"]').fill('고쳐 적은 요약입니다.'); await page.evaluate(() => window.NG.Live.onChange()); await down('[data-act="finalize"]'); await t.sleep(400); eq(await still(), true, '칸을 떠나 화면을 그릴 때가 되어도 확정 단추가 그대로 있다'); await up(300); await t.sleep(300);
  eq([/새로 들어온 내용이 있습니다/.test(await toast()), (await t.s('s_a')).summary], [false, '고쳐 적은 요약입니다.'], '볼 것이 새로 없으면 확정으로 간다'); if (await t.sheetTitle()) await t.closeSheet();

  step('확인이 필요한 항목의 추가를 누르는 사이에 목록이 바뀌었다: 다른 운동이 들어가지 않는다'); await open('s_b');
  await down('#ai-card [data-act="susAdd"][data-i="0"]'); await change('s_b', (s) => { s.ai2.suspects.shift(); }); await up(); eq([await names('s_b'), (await t.s('s_b')).ai2.suspects.map((x) => x.name), /확인한 뒤 다시 눌러 주세요/.test(await toast())], [['런지?'], ['레그 프레스'], true], '아무것도 넣지 않고 새 목록을 보여 준다');
  await t.sleep(500); await down('#ai-card [data-act="susAdd"][data-i="0"]'); await change('s_b', (s) => { s.next.focus = '상체'; }); await up(); eq(await names('s_b'), ['런지?', '레그 프레스'], '그 줄이 그대로면 누른 대로 한다');

  step('숫자를 고친 칸에서 모두 맞음으로 바로 옮겨 누른다'); await open('s_c'); await page.evaluate(() => { const d = document.querySelector('#entries .ex:not(.need) details.need-ed'); if (d) d.open = true; });
  await page.locator('#entries [data-inp="setw"][data-e]').first().fill('22.5'); await down('#undone [data-act="aiOkAll"]'); await t.sleep(60); eq(await still(), true, '칸을 떠나며 바뀐 것이 있어도 단추가 그대로 있다'); await up(); eq([await names('s_c'), (await t.s('s_c')).entries[0].sets[0].w], [['스쿼트', '런지', '데드리프트'], 22.5], '한 번에 확인된다');

  // 그 숫자를 따라 다음 수업 계획이 바뀌어도, 직접 적은 것이므로 새로 들어온 내용이라고 다시 묻지 않는다(누름이 긴 마우스에서도)
  const w0 = (await plan()).length; await page.evaluate(() => { const d = document.querySelector('#entries .ex details.need-ed'); if (d) d.open = true; }); await page.locator('#entries [data-inp="setw"][data-e]').first().fill('32.5'); await down('[data-act="finalize"]'); await t.sleep(150); await up(500);
  const pw = (await t.s('s_c')).next.items.filter((x) => x.name === '스쿼트').map((x) => x.w); ok(w0 > 0 && pw[0] > 30, '적은 숫자를 따라 계획이 바뀌었다', [w0, pw]); eq([/새로 들어온 내용이 있습니다/.test(await toast()), (await t.s('s_c')).status], [false, 'done'], '한 번에 확정된다');

  step('사진이 올라갔다: 그 표시만 바뀌고 적던 칸은 그대로다'); t.okNet.push([await page.evaluate((k) => window.NG.Media.url(k), PH), 503]); await open('s_p'); await page.evaluate(() => { document.querySelectorAll('#entries details').forEach((d) => { d.open = true; }); }); eq(await page.locator('#entries .mst').count(), 1, '올리는 중');
  await page.locator('#entries [data-inp="setw"]').first().focus(); await page.evaluate(() => { window.__f = document.activeElement; }); await page.evaluate((k) => window.NG.Media.onDone([k]), PH); await t.sleep(100);
  eq([await page.locator('#entries .mst').count(), await page.evaluate(() => document.activeElement === window.__f && document.contains(window.__f)), (await t.s('s_p')).entries[0].media[0].up], [0, true, 1], '표시가 없어지고 커서가 그대로 있다');

  step('수업 화면에서 특이사항을 적다가 단추를 누르는 사이에 운동 목록이 바뀌었다: 적던 칸은 두고 목록만 새로 그린다'); await t.startLesson('m_a'); const pain = '[data-inp="sfield"][data-f="pain"]', rows = () => page.locator('#entries [data-inp="setw"]').count();
  await page.evaluate(() => { const s = window.NG.M.live(); s.entries = [{ id: 'e_live', name: '스쿼트', part: '하체', unit: 'rep', sets: [{ w: 20, r: null, done: false }], note: '' }]; window.NG.M.putSession(s); }); const lid = await page.evaluate(() => window.NG.M.live().id); await t.go('#/home'); await t.go('#/lesson/' + lid); await page.locator(pain).fill('오른쪽 어깨'); eq(await rows(), 1, '세트 하나');
  await page.evaluate(() => { window.__b = document.querySelector('[data-act="addEx"]'); }); await ptr('pointerdown'); await page.evaluate(() => { const s = window.NG.M.live(); window.NG.A.addSet({ getAttribute: (k) => (k === 'data-e' ? s.entries[0].id : '') }); }); eq(await rows(), 1, '누르는 동안은 그대로'); await ptr('pointercancel'); await t.sleep(60);
  eq([await rows(), await page.evaluate((q) => document.activeElement === document.querySelector(q), pain), await page.inputValue(pain)], [2, true, '오른쪽 어깨'], '늘어난 세트가 보이고, 적던 칸은 그대로다'); await page.evaluate(() => document.activeElement.blur());

  step('녹음 단추: 누르는 사이에 저절로 이어지거나 끊겨도 단추에 적힌 대로 된다'); const on = () => page.evaluate(() => window.NG.Rec.isOn()), label = () => page.evaluate(() => document.querySelector('#recbar [data-act="recToggle"]').textContent), sid = await page.evaluate(() => window.NG.M.live().id);
  await t.act('recToggle').click(); await t.wait(() => !window.NG.Rec.isOn(), null, 8000, '녹음 꺼짐'); await t.sleep(500); eq([await label(), await page.evaluate(() => document.body.classList.contains('halted'))], ['녹음 켜기', false], '껐다. 스스로 끈 것은 멈춘 것이 아니라서 화면이 주황이 되지 않는다');
  await down('#recbar [data-act="recToggle"]'); await page.evaluate(() => { const s = window.NG.M.live(); s.rec = true; window.NG.A.recToggle(); }); await t.wait(() => window.NG.Rec.isOn(), null, 1200, '저절로 이어짐'); eq([await still(), await label()], [true, '녹음 켜기'], '누르고 있는 동안은 그대로');
  await page.evaluate(() => { const f = window.NG.Rec.start; window.__starts = 0; window.NG.Rec.start = function () { window.__starts++; return f.apply(this, arguments); }; }); await up(500);
  eq([await on(), await label(), await page.evaluate(() => window.__starts)], [true, '녹음 끄기', 0], '켜기를 눌렀으니 켜져 있다(이미 켜진 녹음을 다시 시작하지 않는다)'); await t.sleep(500);
  await down('#recbar [data-act="recToggle"]'); await page.evaluate(() => window.NG.Rec.stop()); await up(600); eq([await on(), (await t.s(sid)).rec, await label()], [false, false, '녹음 켜기'], '끄기를 눌렀으니 꺼져 있다');
});
