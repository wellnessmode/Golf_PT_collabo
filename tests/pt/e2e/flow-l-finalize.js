#!/usr/bin/env node
/* L) 일지 확정 길: 두 번 톡톡 누름, 확인 창이 떠 있는 동안의 늦은 자동 확인, 모두 맞음의 범위, 확신하지 못한 운동 묻기, 접힌 확인 카드, 미리보기, 빈 일지 보내기 */
'use strict';
const D = require('./data');
require('./lib').flow('l-finalize', '일지 확정 · 두 번 누름 · 늦은 자동 확인 · 모두 맞음 · 빈 일지 보내기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  const now = Date.now(), H = 3600000, at = now - 40 * D.DAY;
  let k = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o || {});
  const done = (name, sets) => D.entry17(name, '하체', sets || [[20, 12]]);
  const need = (name, sets, miss) => ({ id: 'n' + (++k) + '_' + name.replace(/ /g, ''), name, part: '하체', unit: 'rep', sets: sets.map((x) => ({ w: x[0], r: x[1], done: false })), note: '', src: 'ai', aiNew: true, need: true,
    ai: Object.assign({ q: name + ' 하겠습니다', seg: 1, conf: 'high', said: name }, miss ? { miss } : {}), fb: { w: '잘된 점 글', f: '다음에 볼 점 글', c: [] } });
  const sess = (id, o, mid) => D.session17(id, mid || 'm_a', now - (++k) * H, Object.assign({ status: 'draft', no: null, ai2: ai2() }, o));
  const conf = (id, o, mid) => { const s = sess(id, o, mid); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; s.no = 1; return s; };
  const S = [
    sess('d1', { entries: [done('스쿼트')] }), conf('d2', { entries: [] }), conf('d3', { entries: [done('스쿼트')] }),
    sess('c1', { entries: [done('스쿼트')] }), sess('c2', { entries: [done('스쿼트')] }), sess('c3', { entries: [done('스쿼트')] }),
    sess('w1', { entries: [done('스쿼트')] }), sess('w2', { entries: [done('스쿼트')] }), sess('w3', { entries: [done('스쿼트')] }),
    conf('p1', { entries: [need('스쿼트', [[20, 12]])] }), conf('p2', { entries: [need('스쿼트', [[20, 12]]), need('런지', [[10, 12]])] }),
    conf('m1', { entries: [need('레그 프레스', [[137, 15]], [{ k: 'w', v: 137 }]), need('스쿼트', [[20, 12]])] }),
    conf('s1', { entries: [done('스쿼트')], ai2: ai2({ suspects: [{ name: '루마니안 데드리프트', part: '하체', why: 'AI가 추정한 운동(원문에 이름이 직접 나오지 않음)', q: 'RDL 할게요 빈 봉으로 열두 개', seg: 1, said: 'RDL', unit: 'rep', sets: [{ w: null, r: 12 }], fb: { w: '', f: '', c: [] } },
      { name: '플랭크', part: '코어', why: '다음에 하겠다고 말한 운동', q: '다음에 플랭크도 하겠습니다', seg: 1, said: '플랭크', unit: 'sec', sets: [], fb: null }] }) }),
    conf('s2', { entries: [done('스쿼트')], ai2: ai2({ suspects: [{ name: '덤벨 컬', part: '팔', why: '확실하지 않음', q: '이두 할게요 오 킬로 열두 개', seg: 1, said: '이두', unit: 'rep', sets: [{ w: 5, r: 12 }], fb: null }] }) }),
    conf('f1', { entries: ['스쿼트', '런지', '레그 컬', '힙 쓰러스트'].map((n) => need(n, [[20, 12], [25, 12], [30, 10]])).concat([done('벤치프레스', [[40, 10]])]) }),
    conf('h1', { entries: [] }), ...['f2', 'f3', 'f4'].map((id) => conf(id, { entries: ['스쿼트', '런지', '레그 컬', '힙 쓰러스트'].map((n) => need(n, [[20, 12]])) })), conf('v1', { entries: [need('스쿼트', [[20, 12]])] }),
    conf('r1', { entries: [done('스쿼트')], recap: { t: '오늘 스쿼트 20킬로 12개 했습니다', at: now }, ai2: ai2({ q: 'unusable', why: '받아쓴 글이 없습니다.' }) }),
    conf('e1', { status: 'done', entries: [], ai2: undefined }, 'm_e')
  ];
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_e', '이회원', { consent: D.consent(4, at) }), D.member17('m_z', '최회원', { consent: D.consent(4, at) })],
    sessions: S, ledger: [D.added('m_a', 40, at), D.added('m_e', 10, at)].concat(S.filter((s) => s.confirm).map(D.usedBy)) });
  await page.evaluate(() => { window.__sh = []; navigator.share = async (x) => { window.__sh.push(x.text || ''); }; });
  const shares = () => page.evaluate(() => window.__sh.length);
  const uses = (sid) => page.evaluate((id) => window.NG.S.ledger.filter((l) => l.type === 'use' && l.sessionId === id).length, sid);
  const st = async (sid) => { const s = await t.s(sid); return [s.status, s.confirm ? s.confirm.m : null, await uses(sid)]; };
  const open = async (sid) => { await t.go('#/review/' + sid); await page.waitForSelector('#ai-card'); await t.sleep(500); };
  const inSheet = (act) => page.locator('#sheet-root [data-act="' + act + '"]');
  const tap = async (act) => { await t.sleep(500); await inSheet(act).last().click(); };
  const sheetOn = () => page.evaluate(() => (document.querySelector('#sheet-root .sheet') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
  const toast = () => page.evaluate(() => (document.querySelector('#toast-root') || {}).textContent || '');
  const twice = async (act) => { const b = await t.act(act).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.click(x, y); await t.sleep(150); await page.mouse.click(x, y); await t.sleep(250); };
  const sign = async () => { const b = await page.locator('#sign2').boundingBox(); await page.mouse.move(b.x + 30, b.y + 40); await page.mouse.down(); for (let i = 1; i < 6; i++) await page.mouse.move(b.x + 30 + i * 25, b.y + 40 + (i % 2) * 25); await page.mouse.up(); };
  // 받아쓰기를 기다리던 수업에 마지막 글이 도착한 순간을 만든다
  const waitOn = (sid) => page.evaluate((id) => { window.NG.M.session(id).autoWait = true; }, sid);
  const arrive = (sid) => page.evaluate((id) => { window.NG.M.addTx(id, 1, '스쿼트 이십 킬로 열두 개 하겠습니다. 무릎이 안쪽으로 모이지 않게 발끝 방향으로 밀어 주세요. 좋습니다. 한 세트 더 하겠습니다. 천천히 내려가서 끝까지 올라오세요.'); window.NG._t.autoSweep(); }, sid);

  step('일지 확정을 두 번 톡톡 눌러도 밑에서 올라온 단추가 눌리지 않는다');
  await open('d1'); await twice('finalize');
  eq(await st('d1'), ['draft', null, 0], '수업 확인이 없는 일지: 그대로 초안');
  ok(/수업 확인이 아직 없습니다/.test(await sheetOn()), '묻는 창이 떠 있다', await sheetOn());
  await tap('finalizeGo');
  eq(await st('d1'), ['done', null, 0], '따로 누른 “확인 없이 확정”은 차감 없이 확정한다');
  await open('d2'); await twice('finalize');
  eq([(await st('d2'))[0], /보일 내용이 없습니다/.test(await sheetOn())], ['draft', true], '빈 일지: 창만 뜨고 확정되지 않는다');
  await t.closeSheet();
  await open('d3'); await twice('finalize'); await t.sleep(300);
  eq([(await st('d3'))[0], await shares(), await sheetOn()], ['done', 0, ''], '확정만 되고 보내기는 시작되지 않는다');

  step('일지 확정에서 고른 수업 확인은 확정까지 이어진다');
  await open('c1'); await t.act('finalize').click(); await tap('confirmTrainer'); await tap('confirmOk'); await t.sleep(200);
  eq(await st('c1'), ['done', 'trainer', 1], '트레이너 확인 → 확정, 차감 1회');
  ok(/1회 차감/.test(await toast()) && /일지를 확정했습니다/.test(await toast()), '알림에 차감과 확정이 함께 나온다', await toast());
  await open('c2'); await t.act('finalize').click(); await tap('confirmPaper'); await t.sleep(500); await page.locator('#sheet-root .sheet-f [data-act="sheetClose"]').click(); await t.sleep(200);
  eq(await st('c2'), ['draft', null, 0], '취소하면 확정하지 않는다');
  await t.act('finalize').click(); await tap('confirmSign'); await sign(); await tap('signSave'); await t.sleep(200);
  eq(await st('c2'), ['done', 'sign', 1], '회원 서명 → 확정');
  await open('c3'); await t.act('confirmPaper').click(); await tap('confirmOk'); await t.sleep(200);
  eq(await st('c3'), ['draft', 'paper', 1], '수업 확인 칸에서 기록하면 확정하지 않는다');

  step('확인 창이 떠 있는 동안 받아쓴 글이 와도 뒤에서 차감하지 않는다');
  await open('w1'); await waitOn('w1'); await t.act('finalize').click(); await arrive('w1');
  eq(await st('w1'), ['draft', null, 0], '묻는 동안에는 자동 확인을 미룬다');
  await tap('finalizeGo'); await t.sleep(200); await page.evaluate(() => window.NG._t.autoSweep());
  eq(await st('w1'), ['done', null, 0], '확인 없이 확정 → 차감 없음(나중에도)');
  await open('w2'); await waitOn('w2'); await t.act('confirmSign').click(); await t.sleep(500); await sign(); await arrive('w2');
  eq(await st('w2'), ['draft', null, 0], '서명하는 동안에도 미룬다');
  await tap('signSave'); await t.sleep(200);
  let s = await t.s('w2');
  eq([await st('w2'), /^data:image\/png/.test(s.confirm.sig || '')], [['draft', 'sign', 1], true], '서명이 그대로 남고 차감은 1회');
  await open('w3'); await waitOn('w3'); await t.act('finalize').click(); await arrive('w3'); await t.closeSheet(); await t.sleep(250);
  eq(await st('w3'), ['draft', 'auto', 1], '창을 닫으면 미뤄 둔 자동 확인이 이어진다');

  step('모두 맞음은 화면에 보인 운동만 확인한다');
  const late = (sid, e) => page.evaluate((a) => { window.NG.M.session(a.sid).entries.push(a.e); }, { sid, e });
  const names = async (sid) => (await t.s(sid)).entries.map((e) => e.name + (e.need ? '?' : ''));
  await open('p1'); await t.act('finalize').click(); await t.sheet(/아직 확인하지 않았습니다/); await late('p1', need('랫풀다운', [[30, 15]]));
  await tap('finOkAll'); await t.sleep(150);
  eq([(await st('p1'))[0], await names('p1')], ['draft', ['스쿼트', '랫풀다운?']], '창에 없던 운동은 확인하지 않고 확정도 멈춘다');
  ok(/랫풀다운/.test(await sheetOn()) && !/스쿼트/.test(await sheetOn()), '새로 찾은 운동을 다시 보여 준다', await sheetOn());
  await tap('finDrop'); await t.sleep(150);
  eq([(await st('p1'))[0], await names('p1')], ['done', ['스쿼트']], '빼고 확정');
  await open('p2'); await late('p2', need('랫풀다운', [[30, 15]])); await t.act('aiOkAll').click(); await t.sleep(150);
  eq(await names('p2'), ['스쿼트', '런지', '랫풀다운?'], '검토 화면의 모두 맞음도 보이던 것만');
  ok(await page.locator('#entries .ex.need').count() === 1 && /새로 찾은 운동/.test(await toast()), '새 운동 카드가 나타나고 알려 준다', await toast());

  step('받아쓴 글에서 찾지 못한 숫자가 있는 운동은 따로 확인한다');
  await open('m1'); await t.act('finalize').click(); await tap('finOkAll'); await t.sleep(150);
  eq([(await st('m1'))[0], await names('m1')], ['draft', ['레그 프레스?', '스쿼트']], '137kg 는 한꺼번에 확인되지 않는다');
  ok(/받아쓴 글에서 찾지 못한 숫자가 있는 운동 1개는 따로 확인해 주세요\./.test(await sheetOn()) && await inSheet('finOkAll').count() === 0, '그 운동만 다시 보여 준다', await sheetOn());
  await tap('needBack'); await t.sleep(200);
  ok(await page.evaluate(() => { const r = document.querySelector('#entries .ex.need').getBoundingClientRect(); return !document.querySelector('#sheet-root .sheet') && r.top >= 0 && r.top < innerHeight / 2; }), '돌아가면 그 카드가 보인다');
  await t.answer('레그 프레스', 'aiOk'); await t.sleep(500); await t.act('finalize').click(); await t.sleep(150);
  eq((await st('m1'))[0], 'done', '맞음을 누른 뒤에는 확정된다');

  step('확신하지 못한 운동은 확정 전에 한 번 묻는다');
  await open('s1'); await t.act('finalize').click(); await t.sheet(/루마니안 데드리프트/);
  ok(/RDL 할게요/.test(await sheetOn()) && /12회/.test(await sheetOn()) && !/플랭크/.test(await sheetOn()), '이름·세트·근거를 보여 주고 다음에 할 운동은 묻지 않는다', await sheetOn());
  await tap('finSusAdd'); await t.sleep(150);
  eq([(await st('s1'))[0], (await t.payload('s1')).ex.map((x) => x[0])], ['done', ['스쿼트', '루마니안 데드리프트']], '모두 추가하고 확정');
  await open('s2'); await t.act('finalize').click(); await t.sheet(/덤벨 컬/); await tap('finSusSkip'); await t.sleep(150);
  eq([(await st('s2'))[0], (await t.payload('s2')).ex.map((x) => x[0])], ['done', ['스쿼트']], '빼고 확정');
  await t.act('reopen').click(); await tap('confirmOk'); await t.sleep(600); await t.act('finalize').click(); await t.sleep(200);
  eq([(await st('s2'))[0], await sheetOn()], ['done', ''], '다시 고쳐 확정할 때 같은 운동을 또 묻지 않는다');

  step('맞음을 누른 카드는 한 줄로 접혀서 다음 맞음이 바로 보인다(360×740)');
  await page.setViewportSize({ width: 360, height: 740 }); await open('f1'); await t.folds(false); await t.sleep(200);
  const okBtn = page.locator('#entries [data-act="aiOk"]').first(); await okBtn.scrollIntoViewIfNeeded(); await okBtn.click(); await t.sleep(200);
  const c = await page.evaluate(() => { const e = document.querySelector('#entries .ex'), n = document.querySelector('#entries [data-act="aiOk"]').getBoundingClientRect(), d = e.querySelector('details[data-ned]'); return { h: e.offsetHeight, open: d && d.open, ok: !!d && !!d.querySelector('summary [aria-label="확인함"]'), t: e.innerText.replace(/\s+/g, ' '), all: e.textContent, top: n.top, bottom: n.bottom, vh: innerHeight }; });
  ok(c.open === false && c.h < 200 && c.ok && /스쿼트/.test(c.t) && /20kg/.test(c.t) && !/잘된 점 글/.test(c.t) && /잘된 점 글/.test(c.all) && /다음에 볼 점 글/.test(c.all), '이름·확인 표시·세트만 보이고, 카드에서 이미 본 피드백은 그 안에 있다', c);
  ok(c.top > 0 && c.bottom <= c.vh, '다음 맞음이 화면 안에 있다', c);
  await t.shot('folded');
  await page.locator('#entries .ex details[data-ned] > summary').first().click();
  const w = page.locator('#entries .ex').first().locator('[data-inp="setw"]').first(); await w.fill('22'); await w.dispatchEvent('change'); await t.sleep(100);
  ok(/22kg/.test(await page.locator('#entries .ex').first().locator('.need-sum').textContent()), '펼쳐서 고치면 접힌 줄의 숫자도 바뀐다');
  await page.locator('#entries .ex').first().locator('[data-act="setDone"]').first().click(); await t.sleep(100);
  ok(!/22kg/.test(await page.locator('#entries .ex').first().locator('.need-sum').textContent()), '완료를 끄면 그 세트는 회원에게 나가는 줄에서 빠진다');
  const unfolds = async () => { const e = page.locator('#entries .ex').last(), b = e.locator('[data-inp="setw"]').first(), shut = !(await b.isVisible()); await e.locator('details[data-ned] > summary').first().click(); await t.sleep(100); return [shut, await b.isVisible()]; };
  eq(await unfolds(), [true, true], '손으로 넣은 운동도 한 줄이고, 누르면 숫자 칸이 나온다');
  await t.go('#/review/s1'); await page.waitForSelector('#entries .ex'); await t.sleep(300); eq(await unfolds(), [true, true], '확정한 일지의 AI 운동도 누르면 숫자 칸이 나온다');
  // 손으로 넣은 운동은 다 적을 때까지 펴져 있고, 모두 완료해도 적던 자리에서 저절로 접히지 않는다
  await t.go('#/review/h1'); await t.act('addEx').click(); await page.fill('[data-inp="exq"]', '레그 익스텐션'); await t.sleep(300); await page.locator('#exlist [data-act="exPick"]').first().click(); await t.sleep(600);
  const hw = page.locator('#entries [data-inp="setw"]').first(), dn = page.locator('#entries [data-act="setDone"]:not(.on)'); await hw.fill('60'); await hw.press('Tab'); await t.sleep(200); while (await dn.count()) { await dn.first().click(); await t.sleep(200); }
  eq([await hw.isVisible(), (await t.s('h1')).entries[0].sets.map((x) => x.w + 'x' + x.r + x.done)], [true, ['60x15true', '60x15true', '60x15true']], '손으로 넣고 적는 동안에는 펴져 있다'); await t.folds(true);

  step('모두 맞음: 화면에 나온 적이 없는 카드의 나갈 글은 접지 않는다');
  await open('f2'); const shown = (n) => page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + n + '$') }) }).locator('.need-fb').isVisible();
  await t.act('aiOkAll').click(); await t.sleep(300); eq([await names('f2'), await shown('스쿼트'), await shown('힙 쓰러스트')], [['스쿼트', '런지', '레그 컬', '힙 쓰러스트'], false, true], '본 글은 한 줄에 접히고, 보지 못한 글은 줄 아래에 그대로 보인다'); await t.shot('unseen-fb');
  await open('f3'); await page.locator('#entries .ex').last().scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 200)); await t.sleep(400); await page.evaluate(() => window.scrollTo(0, 0)); await t.sleep(400);
  await t.act('aiOkAll').click(); await t.sleep(300); eq(await shown('힙 쓰러스트'), false, '굴려서 본 글은 한 줄에 접힌다');
  { const e = page.locator('#entries .ex').first(), ln = e.locator('details[data-ned] > summary').first(); await ln.click(); await e.locator('[data-k="w"]').fill('직접 고친 글'); await e.locator('[data-k="w"]').press('Tab'); await t.sleep(200); await ln.click(); await page.evaluate(() => window.NG.render(true)); await t.sleep(200);
    eq([await shown('스쿼트'), (await t.s('f3')).entries[0].fb.w], [false, '직접 고친 글'], '손으로 고친 글도 본 글이라 함께 접힌다'); }
  const hid = () => page.evaluate(() => { const l = document.querySelector('#gate-fb'); return l ? [l.previousElementSibling.textContent.trim(), [...l.querySelectorAll('.row-t')].map((x) => x.textContent)] : null; });
  await open('f4'); await t.act('finalize').click(); await t.sheet(/운동 4개를 아직 확인하지 않았습니다/); { const h = (await hid()) || ['', []]; eq([h[0], h[1].includes('스쿼트 피드백'), h[1].includes('힙 쓰러스트 피드백')], ['모두 맞음으로 확정하면 아래 글도 회원에게 나갑니다.', false, true], '굴려 보지 않고 확정을 누르면, 화면에 나온 적 없는 피드백을 창에서 보여 준다'); }
  await t.shot('gate-unseen-fb'); await t.closeSheet(); await t.sleep(300); for (let i = 0; i < 4; i++) { await page.locator('#entries .ex.need [id^="nfb-"]').nth(i).evaluate((e) => e.scrollIntoView({ block: 'center' })); await t.sleep(350); }
  await t.act('finalize').click(); await t.sheet(/운동 4개를 아직 확인하지 않았습니다/); eq(await hid(), null, '모두 굴려 본 뒤에는 창에서 되풀이하지 않는다'); await tap('finOkAll'); await t.sleep(300); eq([(await st('f4'))[0], await names('f4')], ['done', ['스쿼트', '런지', '레그 컬', '힙 쓰러스트']], '모두 맞음으로 확정');

  step('360 폭: 창의 닫기·운동 줄·작은 단추·사용량 줄');
  await open('f1'); await t.act('finalize').click(); await t.sleep(200);
  const g = await page.evaluate(() => { const l = document.querySelector('.sheet-h .link'), r = [...document.querySelectorAll('.gate-list .row-main')].map((x) => Math.round(x.getBoundingClientRect().left)); return { h: l.offsetHeight, lh: parseFloat(getComputedStyle(l).lineHeight) || 22, r }; });
  ok(g.h < g.lh * 2 + 8 && new Set(g.r).size === 1, '닫기는 한 줄, 운동 줄은 모두 왼쪽에 맞는다', g);
  await t.shot('needgate-360'); await t.closeSheet();
  ok(await page.evaluate(() => [...document.querySelectorAll('.btn.sm')].filter((b) => b.offsetHeight).every((b) => b.offsetHeight >= 40)), '작은 단추도 높이 40 이상');
  await t.go('#/settings'); await t.sleep(200);
  const u = await page.evaluate(() => { const e = [...document.querySelectorAll('.conn')].find((x) => /사용량/.test(x.textContent)).querySelector('.conn-v'); e.textContent = '받아쓰기 128 / 300회 · AI 정리 28 / 60회'; const n = e.firstChild, bad = []; n.textContent.replace(/[0-9]+ \/ [0-9]+회/g, (m, i) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + m.length); if (r.getClientRects().length > 1) bad.push(m); return m; }); return { bad, w: e.getBoundingClientRect().right <= innerWidth }; });
  eq(u, { bad: [], w: true }, '사용량 숫자가 가운데서 끊기지 않는다');
  await page.setViewportSize({ width: 390, height: 844 });

  step('미리보기: 빠진 운동을 알리고 되돌아가게 한다');
  await open('v1'); await t.act('preview').click(); await page.waitForSelector('iframe.rp-frame');
  ok(/확인하지 않은 운동 1개는 빠져 있습니다\. 맞음을 누르면 들어갑니다\./.test(await sheetOn()) && await inSheet('share').count() === 0, '빠진 운동 안내가 있고 보내기 단추는 없다', await sheetOn());
  await tap('needBack'); await t.sleep(200);
  eq(await sheetOn(), '', '돌아가서 확인을 누르면 창이 닫힌다');
  await open('r1');
  const card = await t.text('#ai-card');
  ok(/받아쓴 글이 부족해 말로 정리한 내용을 기준으로 정리했습니다\./.test(card) && !/빠진 운동을 말해 주세요/.test(card) && await page.locator('#ai-card .btn.primary[data-act="recap"]').count() === 0 && await page.locator('#ai-card [data-act="recap"]').count() === 1, '말로 정리한 뒤에는 다시 말하라고 하지 않는다', card);

  step('빈 일지를 회원 화면·기간 화면에서 보낼 때');
  await t.go('#/member/m_e'); const n0 = await shares();
  await t.act('liveSend').click(); await t.sheet(/보일 내용이 없습니다/);
  eq([await shares(), await page.locator('#sheet-root a[href="#/review/e1"]').count()], [n0, 1], '먼저 묻고, 그 일지를 여는 단추가 있다');
  await tap('liveSendGo'); await t.until(async () => (await shares()) === n0 + 1, 15000, '그래도 보내기');
  await t.go('#/period/m_e'); await t.act('periodShare').click(); await t.sheet(/운동 기록과 총평이 없습니다/); eq(await shares(), n0 + 1, '기간 리포트도 먼저 묻는다');
  await tap('periodShareGo'); await t.until(async () => (await shares()) === n0 + 2, 8000, '그래도 보내기');
  await t.go('#/period/m_z'); await t.sleep(500); await t.act('periodShare').click(); await t.sleep(300);
  ok(await shares() === n0 + 2 && /이 기간에 수업 기록이 없습니다/.test(await toast()), '수업이 없는 기간은 보내지 않는다', await toast());
});
