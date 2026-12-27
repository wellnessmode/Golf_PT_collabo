#!/usr/bin/env node
/* ZR) 숫자를 고치고, 자판을 내리지 않은 채 바로 단추를 누를 때. 트레이너가 카드마다 하는 일이다.
 *     손가락으로 누르면 칸을 떠나면서(change) 아래 세트까지 이어 채운 뒤에 단추가 눌린다: 한 번에 눌리고, 적은 숫자가 나머지 세트에도 들어간다 ·
 *     커서가 칸에 남은 채 단추가 눌리거나, 칸을 떠나도 change 가 오지 않는 폰에서도 같다 · 고친 숫자를 말하던 피드백이 빠져 카드가 짧아져도 누른 단추가 눌린다 ·
 *     숫자를 적고 바로 끈 완료 표시가 되살아나지 않는다 · 앱을 잠깐 나갔다 온 것은 다 적은 것이 아니다 */
'use strict';
const D = require('./data');
require('./lib').flow('zr-number-tap', '숫자를 고치고 바로 누르는 단추', { mode: 'scribe' }, async (t) => {
  const { page, eq, step } = t, now = Date.now(), at = now - 40 * D.DAY;
  const need = (id, name, sets) => ({ id, name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true, ai: { q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } });
  const okd = (id, name, sets) => { const e = need(id, name, sets); delete e.need; e.did = e.touched = true; e.sets.forEach((x) => { x.done = true; }); return e; };
  const ai2 = { v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, p3 = [[10, 10], [10, 10], [10, 10]];
  const fb = (e) => { e.fb = { w: '10kg으로 10회를 흔들림 없이 끝까지 마쳤고 호흡도 일정하게 유지했습니다.', f: '', c: [] }; return e; };
  const les = (id, entries) => { const s = D.session17(id, 'm_b', now - 7200000, { status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2, entries, next: { focus: '', items: [], by: 'rule' }, tx: [{ t: '런지 하겠습니다. 데드리프트 하겠습니다.', at: 0, q: 1 }], aiTx: 1, seq: 1, sttOk: 1 }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  // 누르는 방법마다 수업 다섯: 운동의 번호는 수업마다 다르다
  const WAYS = ['a', 'b', 'c', 'd'], S = [].concat(...WAYS.map((w) => [les('s_ok' + w, [need('ok' + w, '런지', p3), need('dl' + w, '데드리프트', [[40, 8]])]), les('s_no' + w, [need('no' + w, '런지', p3)]), les('s_ad' + w, [okd('ad' + w, '런지', p3)]), les('s_al' + w, [need('al' + w, '런지', p3), need('dk' + w, '데드리프트', [[40, 8]])]), les('s_su' + w, [need('su' + w, '런지', p3)]), les('s_fb' + w, [fb(need('fb' + w, '런지', p3))]), les('s_of' + w, [fb(okd('of' + w, '런지', p3))])]));
  S.push(les('s_dot', [need('dot', '런지', p3)]), les('s_in', [fb(need('in', '런지', p3))]), les('s_in2', [fb(need('in2', '런지', p3))]));
  S[S.length - 1].entries[0].fb.w += ' 시선이 곧았습니다.';
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_b', '이회원', { consent: D.consent(4, at) })], sessions: S, ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)].concat(S.map(D.usedBy)) });
  const box = (k, id, i) => '#entries [data-inp="set' + k + '"][data-e="' + id + '"][data-i="' + (i || 0) + '"]', btn = (a, id) => '#entries [data-act="' + a + '"][data-e="' + id + '"]';
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(300); await page.evaluate(() => document.querySelectorAll('#entries details.need-ed').forEach((d) => { d.open = true; })); await page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; }); };
  const mid = async (sel) => { await page.evaluate((q) => { const l = document.querySelectorAll(q); l[l.length - 1].scrollIntoView({ block: 'center' }); }, sel); await t.sleep(200); const b = await page.locator(sel).last().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const hit = async (sel) => { const [x, y] = await mid(sel); if (page.touchscreen) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
  const mute = (l) => page.evaluate((names) => { const el = document.activeElement; names.forEach((n) => window.addEventListener(n, (ev) => { if (ev.target === el) ev.stopImmediatePropagation(); }, true)); }, l);
  // a = 손가락으로 누른다 · b = 커서가 칸에 남은 채 단추가 눌리고, 그 칸이 화면에서 없어져도 아무 소식이 오지 않는다(사파리 계열) · c = 칸을 떠났는데 change 가 오지 않는다 · d = 컴퓨터의 마우스로 천천히 누른다(누르는 사이에 화면이 움직이면 빗나간다)
  const press = { a: hit, b: async (sel) => { await mute(['change', 'focusout']); await page.evaluate((q) => { const l = document.querySelectorAll(q); l[l.length - 1].click(); }, sel); }, c: async (sel) => { await mute(['change']); await hit(sel); }, d: async (sel) => { const [x, y] = await mid(sel); await page.mouse.move(x, y); await page.mouse.down(); await t.sleep(120); await page.mouse.up(); } };
  const type = async (sel, v) => { await hit(sel); await t.sleep(80); await page.evaluate(() => document.activeElement.select()); await page.keyboard.type(v); await t.sleep(80); };
  const sets = async (sid, i) => { const e = (await t.s(sid)).entries[i || 0]; return e ? e.sets.map((x) => x.w + '×' + x.r).join(' ') : ''; }, names = async (sid) => (await t.s(sid)).entries.map((e) => e.name + (e.need ? '?' : '')), toast = async () => (await t.text('#toast-root')).trim();
  const fbox = (id) => page.evaluate((q) => { const el = document.querySelector(q); return el ? el.value : '(칸 없음)'; }, '#entries [data-inp="efb"][data-k="w"][data-e="' + id + '"]'), entryW = (s) => (s.entries[0].fb || {}).w;
  const quiet = async (why) => eq(/새로 정리한 내용|확인한 뒤 다시/.test(await toast()), false, why || '그 사이에 바뀌었다고 하지 않는다');

  for (const w of WAYS) {
    step({ a: '손가락으로 누른다', b: '커서가 칸에 남은 채 단추가 눌린다', c: '칸을 떠나도 change 가 오지 않는다', d: '마우스로 천천히 누른다' }[w]); const go = press[w];
    await open('s_ok' + w); await type(box('w', 'ok' + w), '12'); await go(btn('aiOk', 'ok' + w)); await t.sleep(250);
    eq([await names('s_ok' + w), await sets('s_ok' + w)], [['런지', '데드리프트?'], '12×10 12×10 12×10'], '맞음: 한 번에 확인되고 세 세트가 모두 고친 무게다'); await quiet();
    await open('s_no' + w); await type(box('r', 'no' + w), '8'); await go(btn('aiNo', 'no' + w)); await t.sleep(250); eq(await names('s_no' + w), [], '아님: 한 번에 빠진다'); await quiet();
    await open('s_ad' + w); await type(box('w', 'ad' + w), '12'); await go(btn('addSet', 'ad' + w)); await t.sleep(250); eq((await sets('s_ad' + w)).split(' ').slice(0, 3), ['12×10', '12×10', '12×10'], '세트 추가: 고친 무게가 앞의 세 세트에 다 들어갔다'); eq((await t.s('s_ad' + w)).entries[0].sets.length, 4, '한 번에 늘었다'); await quiet();
    await open('s_al' + w); await type(box('w', 'al' + w), '12'); await go('#undone [data-act="aiOkAll"]'); await t.sleep(250); eq([await names('s_al' + w), await sets('s_al' + w)], [['런지', '데드리프트'], '12×10 12×10 12×10'], '모두 맞음: 방금 고친 카드까지 한 번에 확인된다'); await quiet();
    await open('s_su' + w); await type(box('w', 'su' + w), '12'); await go('details[data-ned="su' + w + '"] > summary'); await t.sleep(250); eq([await page.evaluate((id) => document.querySelector('details[data-ned="' + id + '"]').open, 'su' + w), (await sets('s_su' + w)).slice(0, w === 'b' ? 5 : 99), /12kg/.test(await t.text('#nsum-su' + w))], [false, w === 'b' ? '12×10' : '12×10 12×10 12×10', true], '카드 접기: 한 번에 접히고 요약 줄에 새 숫자가 보인다');
    await open('s_fb' + w); await type(box('w', 'fb' + w), '12'); await go(btn('aiOk', 'fb' + w)); await t.sleep(250); let e = (await t.s('s_fb' + w)).entries[0]; eq([!!e.need, e.sets.map((x) => x.w), await fbox('fb' + w)], [false, [12, 12, 12], ''], '피드백이 옛 숫자를 말하던 카드의 맞음: 한 번에 확인되고 그 피드백은 빠졌다'); await quiet();
    await open('s_of' + w); await type(box('w', 'of' + w), '12'); await go('#entries [data-act="setDone"][data-e="of' + w + '"][data-i="1"]'); await t.sleep(250); await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await t.sleep(100); e = (await t.s('s_of' + w)).entries[0]; eq([e.sets.map((x) => x.done), e.sets.map((x) => x.w), await fbox('of' + w)], [[true, false, true], [12, 12, 12], ''], '둘째 세트의 완료 끄기: 누른 세트만 꺼진다'); await quiet();
  }

  step('숫자 뒤에 점을 찍어 둔 채 누른다: 칸의 “12.”과 새로 그릴 “12”가 달라도 직접 적은 것이다'); await open('s_dot'); await type(box('w', 'dot'), '12.'); await press.a(btn('aiOk', 'dot')); await t.sleep(250); eq([await names('s_dot'), await sets('s_dot')], [['런지'], '12×10 12×10 12×10'], '한 번에 확인된다'); await quiet();

  step('숫자를 적은 그 세트의 완료를 끈다: 나중에 칸을 떠나도 다시 켜지지 않는다'); await open('s_ofa'); await page.evaluate(() => { const s = window.NG.M.session('s_ofa'); s.entries[0].sets.forEach((x) => { x.done = true; delete x.off; }); }); await t.go('#/home'); await open('s_ofa'); await type(box('w', 'ofa'), '15'); await page.evaluate((q) => document.querySelector(q).click(), '#entries [data-act="setDone"][data-e="ofa"][data-i="0"]'); eq((await t.s('s_ofa')).entries[0].sets.map((x) => x.done), [false, true, true], '꺼졌다'); await page.evaluate(() => document.activeElement.blur()); await t.sleep(150); eq((await t.s('s_ofa')).entries[0].sets.map((x) => [x.w, x.done]), [[15, false], [15, true], [15, true]], '칸을 떠난 뒤에도 꺼져 있다');
  await page.evaluate((q) => { const el = document.querySelector(q); el.value = '17'; el.dispatchEvent(new Event('change', { bubbles: true })); }, box('w', 'ofa')); eq((await t.s('s_ofa')).entries[0].sets.map((x) => x.w), [17, 17, 17], '적는 소식(input) 없이 change 로만 온 새 숫자는 받는다');

  step('숫자를 고치고 바로 그 카드의 피드백 칸을 누른다: 옛 숫자가 든 글에 이어서 적지 않는다'); await open('s_in'); await type(box('w', 'in'), '12'); await hit('#entries [data-inp="efb"][data-k="w"][data-e="in"]'); await t.sleep(80); await page.keyboard.type('자세가 좋았습니다.'); await t.sleep(100); eq([await fbox('in'), entryW(await t.s('s_in'))], ['자세가 좋았습니다.', '자세가 좋았습니다.'], '새로 적은 글만 있다');
  await open('s_in2'); await type(box('w', 'in2'), '12'); await hit('#entries [data-inp="efb"][data-k="w"][data-e="in2"]'); await t.sleep(80); await page.keyboard.type(' 자세가 좋았습니다.'); await t.sleep(100); eq([await fbox('in2'), entryW(await t.s('s_in2'))], Array(2).fill('시선이 곧았습니다. 자세가 좋았습니다.'), '한 문장만 빠지면 남은 글의 끝에 이어 적는다');

  step('숫자를 적다 말고 다른 앱에 다녀왔다: 적던 숫자를 다 적은 것으로 보지 않는다'); await t.startLesson('m_a'); const sid = await page.evaluate(() => window.NG.M.live().id);
  await page.evaluate(() => { const s = window.NG.M.live(); s.entries = [{ id: 'live1', name: '스쿼트', part: '하체', unit: 'rep', sets: [1, 2, 3].map(() => ({ w: 20, r: null, done: false })), note: '' }]; window.NG.M.putSession(s); window.NG._t.render ? window.NG._t.render(true) : 0; }); await t.go('#/home'); await t.go('#/lesson/' + sid); await page.waitForSelector(box('r', 'live1'));
  await type(box('r', 'live1'), '1'); await page.evaluate(() => { const el = document.activeElement; el.dispatchEvent(new FocusEvent('blur')); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); }); eq(await sets(sid), '20×1 20×null 20×null', '앱을 나갈 때: 아래 세트에 1을 넣지 않는다');
  await page.keyboard.type('2'); await hit('[data-act="setDone"][data-e="live1"][data-i="1"]'); await t.sleep(250); eq(await sets(sid), '20×12 20×12 20×12', '돌아와서 마저 적은 12가 아래 세트에 들어간다'); await quiet();
});
