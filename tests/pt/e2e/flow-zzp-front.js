#!/usr/bin/env node
/* ZZP) 먼저 보여야 하는 것이 정말 보이는가: 곧 재등록할 회원의 “등록 추가” · 낮은 첫 화면의 주의사항 · 소리가 안 들어올 때의 큰 글 ·
 *      아래로 내려 보거나 글을 적는 중에 온 녹음 경고 · 오늘 화면의 긴 시계 · AI 정리가 안 된 일지의 까닭 · 다 답한 일지의 “일지 확정” · 지난번과 최고 기록 · 안 본 피드백 */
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
  await page.locator('#sheet-root ' + ADD).click(); await t.sheet(/더할 횟수/); eq(await t.sheetTitle(), '등록 추가'); ok(await page.locator('#sheet-root [data-act="ledgerSave"][data-id="m_end"]').count() === 1, '그 회원의 것이다'); await t.closeSheet(); await t.sleep(500);
  eq(await page.evaluate(() => !!window.NG.M.live()), false, '수업은 아직 시작하지 않았다');
  await t.act('startFor', '[data-id="m_end"]').click(); await t.sheet(/남은 횟수가 없습니다/); await t.sleep(500); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => { const l = window.NG.M.live(); return l && l.memberId === 'm_end' && /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(); }, null, 15000, '그대로 수업 시작'); const sid = await page.evaluate(() => window.NG.M.live().id);

  step('수업 중: 낮은 첫 화면에도 주의사항이 보이고, 마이크 줄은 그 아래다');
  await page.evaluate(() => { window.NG.ui.noWake = false; window.NG.ui.recWarn = null; window.NG.render(true); window.scrollTo(0, 0); }); const care = await y('.caution-card p'), foot = await y('.foot'), more = await y('.rec-more');
  ok(care && care[0] + 30 <= foot[0] && more[0] >= care[1], '주의사항의 첫 줄이 발 위에 있다', [care, foot, more]); ok(/^\d\d:\d\d에 끝$/.test(await t.text('.timer-end')), '끝나는 시각은 남은 시간과 달리 읽힌다', await t.text('.timer-end')); await t.shot('3-lesson');

  step('소리가 들어오지 않는 동안에는 가장 큰 글이 “녹음 중”이 아니다');
  const warn = (k) => page.evaluate((x) => { window.NG._t.recAlert(x); }, k), badge = () => t.text('#recbar .rec-badge');
  eq(await badge(), '녹음 중'); await warn('dead'); eq([await badge(), await toast()], ['소리 없음', ''], '칸이 보이면 그 칸이 말한다'); ok(/눌러서 마이크 다시 잡기/.test(await t.text('#recbar .rec-warn.big')), '할 일'); await t.shot('4-dead');
  await warn('speech'); eq(await badge(), '녹음 중', '소리가 들어오면 돌아온다');

  step('아래로 내려 보던 중이면 알림 줄로도 알린다');
  await page.evaluate(() => window.scrollTo(0, 99999)); await warn('dead'); ok(/소리가 들어오지 않습니다/.test(await toast()), '내려 보던 중의 경고', await toast()); await warn('speech'); await t.wait(() => !document.querySelector('#toast-root .toast'), null, 3000, '소리가 돌아오면 경고를 거둔다');

  step('글을 적는 중에 녹음이 멈췄다: 적던 칸은 그 자리에 있고, 알림은 키보드에 가리지 않게 위에 뜬다');
  const PAIN = '#app [data-inp="sfield"][data-f="pain"]'; await page.locator(PAIN).click(); const y0 = (await y(PAIN))[0];
  await page.evaluate(() => { const R = window.NG.Rec; window.__nt = R.needTap; R.needTap = () => true; window.NG._t.recAlert('needtap'); }); await t.sleep(100);
  ok(Math.abs((await y(PAIN))[0] - y0) <= 2, '칸이 튀지 않는다', [y0, await y(PAIN)]); eq(await page.evaluate((q) => document.activeElement === document.querySelector(q), PAIN), true); ok(/녹음이 멈췄습니다/.test(await toast()) && (await y('#toast-root'))[0] < 100, '위에 뜬 알림', [await toast(), await y('#toast-root')]); await page.screenshot({ path: t.out + '/5-typing.png' });
  await page.evaluate(() => document.activeElement.blur()); await t.wait(() => window.scrollY === 0 && document.body.classList.contains('halted'), null, 4000, '다 적으면 멈춘 것을 먼저 보인다'); await t.wait(() => !document.querySelector('#toast-root .toast'), null, 3000, '화면이 크게 말하면 알림 줄은 거둔다');
  await page.evaluate(() => { window.NG.Rec.needTap = window.__nt; window.NG._t.recAlert('speech'); }); await t.wait(() => !document.body.classList.contains('halted'), null, 4000, '이어짐');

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

  step('답하지 않은 첫 카드의 “맞음”만 주황이고, 지난번과 최고 기록은 펴지 않아도 보인다');
  await open('best'); eq(await page.evaluate((c) => [...document.querySelectorAll('.ex.need .need-btns .btn.big')].map((b) => getComputedStyle(b).backgroundColor === c), ORANGE), [true, false]); ok(/지난번.*15kg/.test(await t.text('.ex.need[data-e="best_스쿼트"] > .ex-prev')), '카드의 지난번'); eq(await seen('.ex.need > .ex-prev'), 1);
  await t.act('finalize').click(); await t.sheet(/모두 맞음으로 확정하면 아직 안 본 피드백 \d개도 나갑니다/); await t.shot('9-gate'); await t.closeSheet(); await t.sleep(500);
  await page.locator('[data-act="aiOk"][data-e="best_스쿼트"]').click(); await t.wait(() => /최고 기록/.test((document.getElementById('pr-best_스쿼트') || {}).textContent || ''), null, 4000, '최고 기록'); eq(await seen('#pr-best_스쿼트 .tag'), 1, '접힌 줄 밖에 있다'); eq(await bg('.ex.need .need-btns .btn.big'), ORANGE, '다음 카드로 넘어간다'); await t.shot('10-best');

  step('서명 칸: 폰을 돌려 칸의 폭이 달라져도 손끝에 그려진다');
  await t.go('#/consent/m_a'); await page.waitForSelector('#sign'); await page.evaluate(() => { const c = document.getElementById('sign'); c.scrollIntoView({ block: 'center' }); c.style.width = c.getBoundingClientRect().width / 2 + 'px'; }); await t.sleep(200);
  const mark = await page.evaluate(() => { const c = document.getElementById('sign'), b = c.getBoundingClientRect(), p = (type, x, yy) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: b.left + x, clientY: b.top + yy }));
    p('pointerdown', b.width * .8, b.height * .5); p('pointermove', b.width * .84, b.height * .5); p('pointerup', b.width * .84, b.height * .5); const w = c.width, d = c.getContext('2d').getImageData(0, 0, w, c.height).data; let a = w, z = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && d[i - 3] < 60) { const x = (i >> 2) % w; a = Math.min(a, x); z = Math.max(z, x); } return [a / w, z / w]; });
  ok(mark[0] > .76 && mark[1] < .88, '누른 자리(80~84%)에 그려진다', mark);

  step('회원이 하나도 없으면 “회원 추가”는 한 번만 나온다');
  eq(await page.evaluate(() => { const { S, V } = window.NG, l = S.members, c = (h) => (h.match(/data-act="memberForm"/g) || []).length; const all = V.members(''); S.members = []; const none = V.members(''); S.members = l; return [c(all.split('<main')[0]), c(none.split('<main')[0]), c(none)]; }), [1, 0, 1]);
});
