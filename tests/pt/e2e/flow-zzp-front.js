#!/usr/bin/env node
/* ZZP) 먼저 보여야 하는 것이 정말 보이는가: 곧 재등록할 회원의 “등록 추가” · 낮은 첫 화면의 주의사항 · 소리가 안 들어올 때의 큰 글 ·
 *      아래로 내려 보거나 글을 적는 중에 온 녹음 경고 · 오늘 화면의 긴 시계 · AI 정리가 안 된 일지의 까닭 · 다 답한 일지의 “일지 확정” · 지난번과 최고 기록 · 안 본 피드백 ·
 *      다시 정리가 있는 쪽 · 두 번 톡톡 누른 저장 · 오늘 화면의 “소리 없음” · 되풀이 알림 · 자판에 밀린 화면의 알림 ·
 *      마이크를 못 쓴 때의 큰 글 · 긴 글 칸 · 글씨를 크게 켠 폰의 회차 */
'use strict';
const D = require('./data');
require('./lib').flow('zzp-front', '먼저 보여야 하는 것이 보인다', { mode: 'scribe', ctx: { viewport: { width: 390, height: 664 } } }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), H = 3600000, at = now - 40 * D.DAY, ORANGE = 'rgb(255, 107, 0)'; let n = 0;
  const ai2 = (o) => Object.assign({ v: 2, q: 'good', why: '', model: 'claude-opus-5-6', mode: 'v2', at: now, sum: [], coach: [], hw: [], hl: [], cond: '', said: [], tnote: '', uncertain: [], suspects: [] }, o);
  const txt = (...l) => ({ seq: l.length, sttOk: l.length, aiTx: l.length, tx: l.map((x, i) => ({ q: i + 1, at: i * 180000, t: D.words(x).join(' ') })) });
  const conf = (id, o) => { const s = D.session17(id, 'm_a', now - (++n) * 2 * H - H, Object.assign({ status: 'draft', no: null, planState: 'ok', aiState: 'ok', aiAt: now, ai2: ai2(), next: { focus: '', items: [], by: 'rule' } }, txt(D.SEG1, D.SEG2), o)); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; return s; };
  const row = (id, name, part, sets, o) => D.entry17(name, part, sets, Object.assign({ id: id + '_' + name }, o));
  const need = (id, name, sets, o) => { const e = row(id, name, '하체', sets, Object.assign({ src: 'ai', aiNew: true, need: true, touched: false, ai: { q: '스쿼트 20킬로로 12개씩 세 세트 갈게요', seg: 1, conf: 'high', said: name }, fb: { w: '', f: '', c: [] } }, o)); e.sets.forEach((x) => { x.done = false; }); return e; };
  const lunge = (id, o) => need(id, '런지', [[null, 10], [null, 10]], Object.assign({ ai: { q: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, conf: 'high', said: '런지' } }, o));
  const sus = (name, why) => ({ name, part: '등', why, q: name + ' 갈게요', seg: 1, said: name, unit: 'rep', sets: [{ w: 30, r: 15 }], fb: null });
  const FB = { w: '앉는 깊이가 깊어졌습니다.', f: '일어날 때 무릎이 안쪽으로 모이지 않게 합니다.', c: ['무릎은 발끝 방향으로'] };
  const rows = [
    conf('fail', { aiState: 'fail', aiErr: '인터넷 연결을 확인해 주세요.', entries: [need('fail', '스쿼트', [[20, 12]])], ai2: ai2({ suspects: [sus('랫풀다운', '확실하지 않음')] }) }),
    conf('not', { entries: [row('not', '스쿼트', '하체', [[20, 12]])], ai2: ai2({ suspects: [sus('랫풀다운', '다음에 하겠다고 한 운동')] }) }),
    conf('may', { entries: [row('may', '스쿼트', '하체', [[20, 12]])], ai2: ai2({ suspects: [sus('랫풀다운', '확실하지 않음')] }) }),
    conf('noq', { entries: [row('noq', '스쿼트', '하체', [[20, 12]])], ai2: ai2({ suspects: [Object.assign(sus('랫풀다운', '원문에서 근거를 찾지 못함'), { q: '', seg: -1, miss: [{ k: 'w', v: 30 }, { k: 'r', v: 15 }], fb: FB, note: '손목을 곧게 폅니다.' })] }) }),
    Object.assign(conf('hand', { entries: [row('hand', '레그 컬', '하체', [[20, 12]]), (() => { const e = row('hand', '런지', '하체', [[null, 10]], { src: 'manual', touched: false }); e.sets.forEach((x) => { x.done = false; }); return e; })()] }), { startAt: now - 2 * D.DAY, endAt: now - 2 * D.DAY + 50 * 60000 }),
    conf('all', { summary: Array.from({ length: 40 }, () => '앉는 깊이가 깊어졌고 호흡이 고르게 이어졌습니다.').join(' '), entries: [need('all', '스쿼트', [[20, 12]], { fb: FB }), lunge('all', { fb: { w: '', f: '상체를 세우고 천천히 내려갑니다.', c: [] } })] }),
    conf('best', { entries: [need('best', '스쿼트', [[20, 12], [20, 12], [20, 12]], { fb: FB }), lunge('best', { fb: { w: '', f: '상체를 세우고 천천히 내려갑니다.', c: [] } })] }),
    Object.assign(conf('was', { status: 'done', entries: [row('was', '스쿼트', '하체', [[15, 12], [15, 12]])] }), { doneAt: now - 9 * H })
  ];
  await t.seed({ settings: D.SETTINGS17, sessions: rows,
    ledger: [D.added('m_a', 40, at), D.added('m_low', 20, at), D.added('m_mid', 20, at), D.added('m_end', 10, at), { id: 'l_low', memberId: 'm_low', type: 'prior', qty: -17, note: '이전 진행', at }, { id: 'l_mid', memberId: 'm_mid', type: 'prior', qty: -5, note: '이전 진행', at }, { id: 'l_end', memberId: 'm_end', type: 'prior', qty: -10, note: '이전 진행', at }].concat(rows.map(D.usedBy)),
    members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) }), D.member17('m_low', '이회원', { consent: D.consent(4, at) }), D.member17('m_mid', '박회원', { consent: D.consent(4, at) }), D.member17('m_end', '최회원', { consent: D.consent(4, at), caution: '오른쪽 무릎이 깊게 굽힐 때 불편함. 깊은 스쿼트는 통증 없는 범위까지만.' })] });
  await t.folds(false);   // 접힌 칸은 접힌 채로 본다: 펴지 않아도 보여야 하는 것을 재는 시험이다
  const seen = (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) if (!d.open && !d.querySelector('summary').contains(e)) return false; return e.getBoundingClientRect().height > 0; }).length, sel), bg = (sel) => page.evaluate((q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).backgroundColor : ''; }, sel);
  const toast = () => t.text('#toast-root'), y = (sel) => page.evaluate((q) => { const e = document.querySelector(q), r = e && e.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : null; }, sel);

  step('회원 화면: 곧 재등록할 회원은 “등록 추가”가 펴지 않아도 보인다');
  const ADD = '[data-act="ledgerForm"]'; await t.go('#/member/m_low'); ok(/남은 3회/.test(await t.text('.remain-card')), '남은 횟수', await t.text('.remain-card')); eq([await seen('.remain-card ' + ADD), await bg('.remain-card ' + ADD) === ORANGE], [1, false], '세 번 남았다: 수업 시작 아래에 회색으로'); await t.shot('1-low');
  await t.go('#/member/m_mid'); eq(await seen(ADD), 0, '넉넉하면 횟수 내역 안에만 둔다');
  await t.go('#/member/m_end'); eq([await seen('.remain-card ' + ADD), await bg('.remain-card ' + ADD)], [1, ORANGE], '다 썼으면 그것이 지금 누를 것이다');

  step('남은 횟수가 없는데 수업을 시작하면, 그 창에서 바로 등록을 더하러 갈 수 있다');
  await t.act('startFor', '[data-id="m_end"]').click(); await t.sheet(/남은 횟수가 -1회가 됩니다/); eq(await bg('#sheet-root ' + ADD), ORANGE); await t.sleep(500); await t.shot('2-none');
  await page.locator('#sheet-root ' + ADD).click(); await t.sheet(/더할 횟수/); eq(await t.sheetTitle(), '최회원 등록 추가'); ok(await page.locator('#sheet-root [data-act="ledgerSave"][data-id="m_end"]').count() === 1, '그 회원의 것이다'); await t.closeSheet(); await t.sleep(500);
  eq(await page.evaluate(() => !!window.NG.M.live()), false, '수업은 아직 시작하지 않았다');
  await t.act('startFor', '[data-id="m_end"]').click(); await t.sheet(/남은 횟수가 없습니다/); await t.sleep(500); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => { const l = window.NG.M.live(); return l && l.memberId === 'm_end' && /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(); }, null, 15000, '그대로 수업 시작'); const sid0 = await page.evaluate(() => window.NG.M.live().id);

  await page.evaluate((id) => window.NG.Rec.stop().then(() => window.NG.M.deleteSession(id)), sid0);
  step('오늘 화면에서 시작하려다 등록을 더하면, 저장한 뒤 그 회원 화면으로 간다');
  await t.go('#/'); await t.act('pickMember', '[data-v="70"]').click(); await page.fill('#pq', '최회원'); await page.locator('#plist .row').click(); await t.sheet(/남은 횟수가 없습니다/); await t.sleep(500);
  await page.locator('#sheet-root ' + ADD).click(); await t.sheet(/더할 횟수/); await page.fill('#lf-qty', '10'); await t.sleep(500); await page.locator('#sheet-root [data-act="ledgerSave"]').click();
  await t.wait(() => location.hash === '#/member/m_end' && /남은 10회/.test((document.querySelector('.remain-card') || {}).textContent || ''), null, 5000, '그 회원 화면'); eq(await page.evaluate(() => !!window.NG.M.live()), false, '수업은 시작하지 않았다');

  step('창의 저장을 두 번 톡톡 눌러도 뒤에 있던 줄로 넘어가지 않는다');
  await t.go('#/member/m_a'); const LINK = '#app main a.row', openLf = () => page.evaluate(() => document.querySelector('#app [data-act="ledgerForm"]').click()); await openLf(); await t.sheet(/더할 횟수/); await t.sleep(500);
  const sb = await page.evaluate(() => { const r = document.querySelector('#sheet-root [data-act="ledgerSave"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await t.closeSheet(); await t.sleep(500);
  await page.evaluate(([q, y1]) => { document.querySelector('#app').style.padding = '900px 0'; const r = document.querySelector(q).getBoundingClientRect(); window.scrollBy(0, r.top + r.height / 2 - y1); }, [LINK, sb[1]]); eq(await page.evaluate(([x, y1]) => !!document.elementFromPoint(x, y1).closest('a[href]'), sb), true, '저장 단추 자리에 줄이 있다');
  await openLf(); await t.sheet(/더할 횟수/); await page.fill('#lf-qty', '1'); await t.sleep(500); await page.mouse.click(sb[0], sb[1]); await t.sleep(120); await page.mouse.click(sb[0], sb[1]); await t.sleep(700);
  eq(await page.evaluate(() => [location.hash, window.NG.M.pack('m_a').total]), ['#/member/m_a', 41], '한 번 저장되고 그 자리에 있다'); await page.mouse.click(sb[0], sb[1]); await t.wait(() => location.hash !== '#/member/m_a', null, 3000, '따로 누르면 열린다'); await page.evaluate(() => { document.querySelector('#app').style.padding = ''; });
  await page.evaluate(() => { const R = window.NG.Rec, go = R.start; R.start = (o) => go.call(R, Object.assign({}, o, { onAlert() { } })); });   // 흉내 마이크는 소리를 계속 내어 경고를 바꾸거나 거둔다: 여기서 경고는 시험이 내는 것만 받는다
  await t.go('#/member/m_end'); await t.startLesson('m_end'); const sid = await page.evaluate(() => window.NG.M.live().id);

  step('수업 중: 낮은 첫 화면에도 주의사항이 보이고, 마이크 줄은 그 아래다');
  await page.evaluate(() => { window.NG.ui.noWake = false; window.NG.ui.recWarn = null; window.NG.render(true); window.scrollTo(0, 0); }); const care = await y('.caution-card p'), foot = await y('.foot'), more = await y('.rec-more');
  ok(care && care[0] + 30 <= foot[0] && more[0] >= care[1], '주의사항의 첫 줄이 발 위에 있다', [care, foot, more]); ok(/^\d\d:\d\d에 끝$/.test(await t.text('.timer-end')), '끝나는 시각은 남은 시간과 달리 읽힌다', await t.text('.timer-end')); await t.shot('3-lesson');

  step('소리가 들어오지 않는 동안에는 가장 큰 글이 “녹음 중”이 아니다');
  const warn = (k) => page.evaluate((x) => { window.NG._t.recAlert(x); }, k), badge = () => t.text('#recbar .rec-badge'); await page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; });
  eq(await badge(), '녹음 중'); await warn('dead'); eq([await badge(), await toast()], ['소리 없음', ''], '칸이 보이면 그 칸이 말한다'); ok(/눌러서 마이크 다시 잡기/.test(await t.text('#recbar .rec-warn.big')), '할 일'); await t.shot('4-dead');
  // 소리를 잴 수 없을 때(막 돌아온 화면): 소리가 돌아온 것으로 보지 않되, 보이는 화면에서 15초 넘게 재지 못하면 거둔다(여기서는 12초 지난 때부터 본다)
  await page.evaluate(() => { const R = window.NG.Rec; window.__li = R.levelInfo; R.levelInfo = () => ({ db: null, clip: false, dead: false, speech: false }); window.NG._t.recAlert('dead'); const w = window.NG.ui.recWarn; w.at -= 12000; w.un = 12; });
  await t.sleep(1600); eq(await badge(), '소리 없음', '재지 못한다고 바로 거두지 않는다'); await t.wait(() => document.querySelector('#recbar .rec-badge').textContent === '녹음 중', null, 6000, '오래 재지 못하면 거둔다'); await page.evaluate(() => { window.NG.Rec.levelInfo = window.__li; }); await warn('dead');
  await warn('speech'); eq(await badge(), '녹음 중', '소리가 들어오면 돌아온다');

  step('아래로 내려 보던 중이면 알림 줄로도 알린다');
  await page.evaluate(() => window.scrollTo(0, 99999)); await warn('dead'); ok(/소리가 들어오지 않습니다/.test(await toast()), '내려 보던 중의 경고', await toast()); await warn('speech'); await t.wait(() => !document.querySelector('#toast-root .toast'), null, 3000, '소리가 돌아오면 경고를 거둔다');
  await warn('dead'); await warn('clip'); await t.wait(() => !document.querySelector('#toast-root .toast'), null, 3000, '다른 경고로 바뀌어도 옛 알림은 거둔다'); await warn('speech');

  step('내려 보던 중에 녹음이 멈췄다: 그 자리에서 바로 맨 위의 주황 화면으로 바뀌고, 알림이 겹치지 않는다');
  await page.evaluate(() => { const si = window.setInterval; window.__si = si; window.setInterval = (f, ms) => si(f, ms === 20000 ? 1500 : ms); window.scrollTo(0, 99999); });   // 20초마다 다시 알리는 것을 1.5초로
  eq(await page.evaluate(() => { const R = window.NG.Rec; window.__nt = R.needTap; R.needTap = () => true; window.NG._t.recAlert('needtap'); return [document.body.classList.contains('halted'), window.scrollY, document.querySelector('#toast-root').textContent]; }), [true, 0, ''], '기다리지 않고 바로');
  await page.evaluate(() => { window.NG.Rec.needTap = window.__nt; window.NG._t.recAlert('speech'); }); await t.wait(() => !document.body.classList.contains('halted'), null, 4000, '이어짐');

  step('글을 적는 중에 녹음이 멈췄다: 적던 칸은 그 자리에 있고, 알림은 키보드에 가리지 않게 위에 뜬다');
  await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });   // 아이폰 사파리에는 보던 자리를 스스로 붙잡아 주는 기능이 없다
  const PAIN = '#app [data-inp="sfield"][data-f="pain"]'; await page.locator(PAIN).click(); const y0 = (await y(PAIN))[0];
  await page.evaluate(() => { const R = window.NG.Rec; window.__nt = R.needTap; R.needTap = () => true; window.NG._t.recAlert('needtap'); }); await t.sleep(100);
  ok(Math.abs((await y(PAIN))[0] - y0) <= 2, '칸이 튀지 않는다', [y0, await y(PAIN)]); eq(await page.evaluate((q) => document.activeElement === document.querySelector(q), PAIN), true); ok(/녹음이 멈췄습니다/.test(await toast()) && (await y('#toast-root'))[0] < 100, '위에 뜬 알림', [await toast(), await y('#toast-root')]); await page.screenshot({ path: t.out + '/5-typing.png' }); ok(/화면 맨 위에서 이어가세요/.test(await toast()), '이미 수업 화면이다', await toast());
  { const up = (await y('#toast-root'))[0]; await page.evaluate(() => { Object.defineProperty(window.visualViewport, 'offsetTop', { configurable: true, get: () => 98 }); window.visualViewport.dispatchEvent(new Event('scroll')); }); eq((await y('#toast-root'))[0] - up, 98, '자판이 올라와 화면이 밀리면 밀린 만큼 내려 붙인다'); await page.evaluate(() => { delete window.visualViewport.offsetTop; window.visualViewport.dispatchEvent(new Event('scroll')); }); eq((await y('#toast-root'))[0], up); }
  await page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; }); await t.wait(() => /녹음이 멈췄습니다/.test(document.querySelector('#toast-root').textContent), null, 4000, '알림이 사라진 뒤에도 20초마다 글까지 다시 보인다'); await page.evaluate(() => { window.setInterval = window.__si; });
  await page.evaluate(() => document.activeElement.blur()); await t.wait(() => window.scrollY === 0 && document.body.classList.contains('halted'), null, 4000, '다 적으면 멈춘 것을 먼저 보인다'); await t.wait(() => !document.querySelector('#toast-root .toast'), null, 3000, '화면이 크게 말하면 알림 줄은 거둔다');
  await page.evaluate(() => { window.NG.Rec.needTap = window.__nt; window.NG._t.recAlert('speech'); }); await t.wait(() => !document.body.classList.contains('halted'), null, 4000, '이어짐');

  step('적던 칸이 화면 밖에 있으면, 경고가 와도 보던 자리가 밀리지 않는다');
  await page.locator(PAIN).click(); await page.evaluate(() => window.scrollTo(0, 0)); await t.sleep(200); await warn('dead'); eq(await page.evaluate(() => [window.scrollY, !!document.activeElement.closest('[data-f="pain"]')]), [0, true], '맨 위 그대로다'); await warn('speech'); await page.evaluate(() => document.activeElement.blur());

  step('마이크를 쓰지 못해 녹음이 꺼졌다: 가장 큰 글이 그렇게 말한다. 수업을 끝내는 중에는 다시 켜지지 않는다');
  await page.evaluate(async () => { const md = navigator.mediaDevices; window.__gum = md.getUserMedia; await window.NG.Rec.stop(); md.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); window.NG.render(true); window.scrollTo(0, 0); });
  await t.act('recToggle', '[data-v="on"]').click(); await t.wait(() => !!document.querySelector('#sheet-root h2'), null, 9000, '까닭을 말하는 창'); await t.closeSheet(); await t.sleep(500); eq(await page.evaluate(() => { const e = document.querySelector('#recbar .rec'); return [e.className, e.querySelector('.rec-l').textContent]; }), ['rec off dead', '녹음이 꺼졌습니다'], '일부러 끈 것(녹음 꺼짐)과 다르다'); await t.shot('5-dead-mic');
  eq(await page.evaluate(async () => { const N = window.NG, on = { getAttribute: () => 'on' }, out = []; navigator.mediaDevices.getUserMedia = window.__gum; N.ui.finishing = true; await N.A.recToggle(on); out.push(N.Rec.isOn()); N.ui.finishing = false; await N.A.recToggle(on); out.push(N.Rec.isOn()); return out; }), [false, true], '끝내는 중에는 켜지지 않고, 아니면 켜진다'); await page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; });

  step('오늘 화면의 수업 칸도 소리가 안 들어오면 “녹음 중”이라고 하지 않는다');
  await t.go('#/'); const card = (k) => page.evaluate((x) => { if (x) window.NG._t.recAlert(x); return document.querySelector('#lesson-now').innerText; }, k || '');   // 흉내 마이크가 내는 다른 알림이 끼어들기 전에 읽는다
  { const c = [await card('speech'), await card('dead'), await card('speech')]; eq(c.map((x) => [/녹음 중/.test(x), /소리 없음/.test(x)]), [[true, false], [false, true], [true, false]], '평소 → 소리가 안 들어올 때 → 돌아왔을 때'); }
  // 녹음이 멈췄다: 수업 칸이 보이면 그 칸이 말하고, 내려 보던 중이면 되풀이 알림(20초마다, 여기서는 1.2초)이 글로 말한다
  await page.evaluate(() => { const si = window.setInterval, R = window.NG.Rec, r = document.querySelector('#toast-root'); window.__si = si; window.setInterval = (f, ms) => si(f, ms === 20000 ? 1200 : ms); window.__nt = R.needTap; R.needTap = () => true; window.NG._t.recAlert('needtap'); window.setInterval = si; r.innerHTML = ''; window.scrollTo(0, 0); });
  await t.sleep(2700); eq([await toast(), /녹음이 멈췄습니다/.test(await card())], ['', true], '칸이 보이면 알림을 겹치지 않는다'); await page.evaluate(() => window.scrollTo(0, 99999)); await t.wait(() => /녹음이 멈췄습니다/.test(document.querySelector('#toast-root').textContent), null, 3000, '칸이 보이지 않으면 글로 알린다');
  await page.evaluate(() => { window.NG.Rec.needTap = window.__nt; window.NG._t.recAlert('speech'); window.scrollTo(0, 0); }); await t.wait(() => !document.querySelector('#toast-root .toast') && /녹음 중/.test(document.querySelector('#lesson-now').textContent), null, 4000, '이어지면 거둔다');

  step('오늘 화면: 100분이 넘어도 시계가 칸 밖으로 나가지 않는다');
  await page.setViewportSize({ width: 360, height: 640 }); await page.evaluate((id) => { const s = window.NG.M.session(id); s.startAt = Date.now() - 100 * 60000 + 2500; s.extraMin = 65; }, sid); await t.go('#/');
  const over = () => page.evaluate(() => { const b = document.querySelector('#lesson-now .lc-t'); return [document.querySelector('#live-el').textContent.length, b.scrollWidth - b.clientWidth]; });
  await t.wait(() => document.querySelector('#live-el') && document.querySelector('#live-el').textContent.length === 6, null, 8000, '100분'); eq(await over(), [6, 0], '숫자가 늘어도 맞춘다'); await warn('speech'); eq(await over(), [6, 0], '다시 그려도 맞춘다'); await t.shot('6-home');
  await page.evaluate((id) => window.NG.Rec.stop().then(() => window.NG.M.deleteSession(id)), sid); await page.setViewportSize({ width: 390, height: 664 });

  step('일지 검토: 정리하지 못한 까닭이 운동보다 먼저 나온다');
  const open = async (id) => { await t.go('#/review/' + id); await page.waitForSelector('#ai-card'); await t.sleep(250); }, fin = () => bg('.foot [data-act="finalize"]');
  await open('fail'); const st = await y('#ai-st'), en = await y('#entries'); ok(st && en && st[1] <= en[0], '상태 → 운동', [st, en]); await t.shot('7-fail');

  step('다 답했으면 “일지 확정”이 주황이다. 접어 둔 “아닌 것으로 본 이름”은 막지 않는다');
  await open('may'); eq(await fin() === ORANGE, false, '확인이 필요한 항목이 남았다'); ok(/한 운동이면 추가하세요/.test(await t.text('#ai-card .uncertain')), '무엇을 하라는 것인지 말한다'); await open('not'); ok(/아닌 것으로 본 이름 1개/.test(await t.text('#ai-card')), '접어 둔 이름'); eq(await fin(), ORANGE, '다 답했다'); await t.shot('8-not');
  await open('hand'); eq(await fin() === ORANGE, false, '완료 표시가 없는 운동이 있으면 누를 때 묻는다'); await t.act('finalize').click(); await t.sheet(/완료 표시가 없는 운동 1개/); ok(/그날 한 운동입니까\?/.test(await t.text('#sheet-root')), '지난 날의 일지에서도 맞는 물음', await t.text('#sheet-root')); await t.closeSheet(); await t.sleep(500);

  step('근거 글이 없는 항목은 확정 창에서 찾지 못한 숫자를 보인다');
  await open('noq'); await t.act('finalize').click(); await t.sheet(/확신하지 못한 운동 1개/); eq(await t.text('#sheet-root .need-miss'), '받아쓴 글에서 찾지 못한 숫자: 30kg, 15회'); await t.shot('8-noq');
  await t.act('finFix').click(); await t.sheet(/운동 고치기/); ok(/피드백.*깊어졌습니다.*모이지 않게.*발끝 방향.*메모: 손목을 곧게/.test(await t.text('#sheet-b')), '고쳐서 넣으면 함께 나갈 피드백', await t.text('#sheet-b')); await t.shot('8-noq-fix'); await t.act('fixStop').click(); await t.sheet(/확신하지 못한 운동 1개/); await t.closeSheet(); await t.sleep(500);

  step('늦게 온 글의 알림은 “다시 정리”가 있는 쪽을 말한다');
  const late = () => page.evaluate(() => { const s = window.NG.M.session('may'); s.aiLate = true; s.aiSg = 'x'; document.getElementById('toast-root').innerHTML = ''; window.NG._t.lateDone(s); return document.getElementById('toast-root').textContent; }), put = (k) => page.evaluate((v) => { const a = document.getElementById('ai-card'); document.querySelector('#app').style.paddingBottom = '900px'; window.scrollTo(0, 0); if (v) { const s = document.createElement('div'); s.id = 'gap'; s.style.height = '900px'; a.parentNode.insertBefore(s, a); } else { const g = document.getElementById('gap'); if (g) g.remove(); window.scrollTo(0, 99999); } }, k);
  await open('may'); await put(true); ok(/바뀌었습니다\. 아래쪽 “다시 정리”를 누르면/.test(await late()), '아래에 있다', await late()); await put(false); ok(/바뀌었습니다\. 위쪽 “다시 정리”를 누르면/.test(await late()), '위에 있다', await late()); await page.evaluate(() => document.getElementById('ai-card').scrollIntoView({ block: 'center' })); ok(/바뀌었습니다\. “다시 정리”를 누르면/.test(await late()), '보인다', await late());
  await page.evaluate(() => { const s = window.NG.M.session('may'); s.aiLate = true; window.NG.render(true); document.querySelector('#ai-st [data-act="reorganize"]').scrollIntoView({ block: 'start' }); document.getElementById('ai-card').style.minHeight = '1600px'; }); ok(/바뀌었습니다\. “다시 정리”를 누르면/.test(await late()), '칸이 길어도 단추가 보이면 쪽을 말하지 않는다', await late());

  step('답하지 않은 첫 카드의 “맞음”만 주황이고, 지난번과 최고 기록은 펴지 않아도 보인다');
  await open('best'); eq(await page.evaluate((c) => [...document.querySelectorAll('.ex.need .need-btns .btn.big')].map((b) => getComputedStyle(b).backgroundColor === c), ORANGE), [true, false]); ok(/지난번.*15kg/.test(await t.text('.ex.need[data-e="best_스쿼트"] > .ex-prev')), '카드의 지난번'); eq(await seen('.ex.need > .ex-prev'), 1);
  await t.act('finalize').click(); await t.sheet(/모두 맞음으로 확정하면 아직 안 본 피드백 \d개도 나갑니다/); await t.shot('9-gate');
  await t.sleep(500); await page.locator('#sheet-root [data-act="finFix"][data-e="best_런지"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '고치기 창'); ok(/피드백.*상체를 세우고 천천히 내려갑니다/.test(await t.text('#fix-now')), '확정 창에서 고치면, 카드에서 못 본 글을 여기서 보인다', await t.text('#fix-now')); await t.sleep(500); await t.shot('9-fix'); await t.closeSheet(); await t.sleep(500);
  await page.locator('#entries [data-act="fixEx"][data-e="best_런지"]').click(); await t.wait(() => !!document.querySelector('#fix-now'), null, 4000, '카드의 고치기'); eq(await page.locator('#fix-now .fb').count(), 0, '카드에서 열면 바로 뒤에 있는 글이라 되풀이하지 않는다'); await t.closeSheet(); await t.sleep(500);
  await page.locator('[data-act="aiOk"][data-e="best_스쿼트"]').click(); await t.wait(() => /최고 기록/.test((document.getElementById('pr-best_스쿼트') || {}).textContent || ''), null, 4000, '최고 기록'); eq(await seen('#pr-best_스쿼트 .tag'), 1, '접힌 줄 밖에 있다'); await page.locator('.okd[data-e="best_스쿼트"] > .ln > summary').click(); await t.sleep(300); { const a = await y('.okd[data-e="best_스쿼트"] .ex-n'), b = await y('#pr-best_스쿼트'), c = await y('.okd[data-e="best_스쿼트"] .sets-h'); ok(b && b[0] >= a[1] - 2 && b[0] - a[1] < 50 && b[1] <= c[0], '줄을 펴도 제 이름 바로 아래다', [a, b, c]); } await page.locator('.okd[data-e="best_스쿼트"] > .ln > summary').click(); await t.sleep(300); eq(await bg('.ex.need .need-btns .btn.big'), ORANGE, '다음 카드로 넘어간다'); await t.shot('10-best');

  step('잘 정리된 일지는 운동이 먼저다. 긴 글 칸은 다 펴지고, “모두 맞음”은 피드백도 나간다고 알린다');
  await open('all'); { const e = await y('#entries'), a = await y('#ai-card'); ok(e[1] <= a[0], '운동 → 정리', [e, a]); }
  eq(await page.evaluate(() => [...document.querySelectorAll('.review textarea')].filter((x) => x.offsetParent && x.value).map((x) => [x.value.length > 900, x.scrollHeight - x.clientHeight > 2])).then((l) => [l.some((x) => x[0]), l.some((x) => x[1])]), [true, false], '칸 안에서 따로 굴리지 않는다');
  await t.act('aiOkAll').click(); await t.wait(() => /맞음으로 확인했습니다/.test(document.querySelector('#toast-root').textContent), null, 4000, '모두 맞음'); ok(/^운동 2개를 맞음으로 확인했습니다\. 아래 피드백도 회원에게 나갑니다\.$/.test(await toast()), '무엇이 나가는지', await toast());

  step('글씨를 크게 켠 안드로이드: 회원이 받는 표지의 “108 회차 / 150회”가 갈라지거나 넘치지 않는다');
  {
    const url = await page.evaluate(async (p) => new URL('report.html', location.href.split('#')[0]).href + '#' + await window.NG.U.packReport(p), Object.assign(await t.payload('was'), { no: 108, tot: 150 })), bad = [];
    for (const z of [1, 1.3, 1.5]) for (const width of [320, 360, 390]) {   // 웹뷰는 폰의 글씨 배수만큼 글씨만 키운다: 꾸밈 파일과 글줄에 적는 크기에 곱해 흉내 낸다
      const w = await t.ctx.newPage(); await w.setViewportSize({ width, height: 700 });
      await w.addInitScript((k) => { const d = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'fontSize'), P = CSSStyleDeclaration.prototype; Object.defineProperty(P, 'fontSize', { configurable: true, get() { return d && d.get ? d.get.call(this) : this.getPropertyValue('font-size'); }, set(v) { this.setProperty('font-size', /px$/.test(v) ? parseFloat(v) * k + 'px' : v); } }); }, z);
      if (z !== 1) await w.route('**/css/report.css*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/font-size:\s*([^;}!]+)/g, (m, v) => (/^[\d.]+(em|%)\s*$|^inherit/.test(v) ? m : 'font-size: calc((' + v.trim() + ') * ' + z + ')')) }); });
      await w.goto(url); await w.waitForSelector('.st-no small'); await w.evaluate(() => document.fonts.ready); await t.sleep(250);
      const q = await w.evaluate(() => { const e = document.querySelector('.st-no'), s = e.querySelector('small'), g = document.createRange(); g.selectNodeContents(s); return [s.textContent, new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size, e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth]; });
      if (q[0] !== '/ 150회' || q[1] !== 1 || q[2] > 0 || q[3] > 0) bad.push([z, width, q]); await w.close();
    }
    eq(bad, [], '배수 1 · 1.3 · 1.5, 폭 320 · 360 · 390');
  }

  step('서명 칸: 폰을 돌려 칸의 폭이 달라져도 손끝에 그려진다');
  await t.go('#/consent/m_a'); await page.waitForSelector('#sign'); await page.evaluate(() => { const c = document.getElementById('sign'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); c.style.width = r.width / 2 + 'px'; c.style.height = r.height / 2 + 'px'; }); await t.sleep(200);
  const mark = await page.evaluate(() => { const c = document.getElementById('sign'), b = c.getBoundingClientRect(), p = (type, x, yy) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: b.left + x, clientY: b.top + yy }));
    p('pointerdown', b.width * .8, b.height * .5); p('pointermove', b.width * .84, b.height * .5); p('pointerup', b.width * .84, b.height * .5); const w = c.width, d = c.getContext('2d').getImageData(0, 0, w, c.height).data; let a = w, z = 0, m = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && d[i - 3] < 60) { const x = (i >> 2) % w; a = Math.min(a, x); z = Math.max(z, x); m = Math.max(m, (i >> 2) / w / c.height); } return [a / w, z / w, m]; });
  ok(mark[0] > .76 && mark[1] < .88 && mark[2] > .44 && mark[2] < .56, '누른 자리(가로 80~84%, 세로 50%)에 그려진다', mark);

  step('회원이 하나도 없으면 “회원 추가”는 한 번만 나온다');
  eq(await page.evaluate(() => { const { S, V } = window.NG, l = S.members, c = (h) => (h.match(/data-act="memberForm"/g) || []).length; const all = V.members(''); S.members = []; const none = V.members(''); S.members = l; return [c(all.split('<main')[0]), c(none.split('<main')[0]), c(none)]; }), [1, 0, 1]);
});
