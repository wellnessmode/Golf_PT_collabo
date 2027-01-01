#!/usr/bin/env node
/* ZZF) 아이폰의 사파리로 하는 수업: 화면을 끄는 대신 어둡게 두기 → 녹음이 멈추면 저절로 걷힘 → 알림을 받을 앱이 있는지 묻고 켜는 길을 보임 → 시험 알림 → 홈 화면 앱에서 알림을 눌렀을 때(#far).
 *      폰이 화면을 말없이 닫는 것은 flow-zzg. 폰에서만 볼 수 있는 것(알림이 정말 오는지)은 여기서 보지 못한다 */
'use strict';
const D = require('./data');
const tab = require('./safari-tab');
require('./lib').flow('zzf-dim', '사파리로 하는 수업: 어두운 화면과 끊긴 녹음', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 10 * D.DAY, push = (op) => t.requests('pt-push').filter((r) => !op || r.op === op), last = (op) => (push(op).slice(-1)[0] || {}).push || {};
  t.script.push = 2; t.script.far = 0; t.script.organize = [{ json: D.LESSON_AI }]; t.script.plan = [{ json: D.PLAN }];
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];   // 빈 글이면 "알아들은 말이 없습니다" 경고가 아무 때나 와서 어두운 화면을 걷는다
  await tab.install(t);
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.2' }), members: [D.member17('m_a', '김회원', { consent: D.consent(4, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });

  step('오늘 화면: 달라진 점과, 알림을 켜는 순서');
  await t.until(() => push('far').length, 8000, '알림을 받을 앱이 있는지 묻는다'); await t.wait(() => /녹음이 끊기면 알려 드립니다/.test(document.querySelector('#alert-home').textContent), null, 5000, '켜는 순서');
  const h = await t.text('#alert-home'); ok(/공유 버튼 → “홈 화면에 추가”/.test(h) && /수업은 지금처럼 사파리에서 하세요/.test(h), '수업은 사파리에서, 알림만 그 앱에서', h);
  const nw = await t.text('#news'); ok(/“화면 어둡게”를 누르세요/.test(nw) && /몇 시부터 몇 시까지인지/.test(nw) && /녹음이 멈추면 아이폰과 애플워치로 알립니다/.test(nw), '달라진 점', nw); await t.shot('1-home');
  eq(await page.evaluate(() => {   // 서버가 무엇을 할 수 있는지 아직 모를 때 누른 “확인했습니다”: 칸이 그대로 남지 않고, 그 서버를 알게 되면 보지 못한 것만 나온다
    const { AI, S, V } = window.NG, was = S.set.newsApp, f = AI.lookV, n = () => { const d = document.createElement('div'); d.innerHTML = V.newsCard(); return d.querySelectorAll('li').length; }, r = [];
    S.set.newsApp = '2.2.0'; AI.lookV = () => 0; r.push(n()); S.set.newsApp = V.newsAppVer(); r.push(n()); AI.lookV = () => 1; r.push(n()); S.set.newsApp = V.newsAppVer(); r.push(n(), S.set.newsApp); AI.lookV = f; S.set.newsApp = was; return r;
  }), [13, 0, 2, 0, '2.3.0'], '본 것만 본 것으로 적는다');
  eq(await page.evaluate(() => {   // 앞 버전의 안내를 본 폰: 이번 것만 펴서 보이고 접은 칸은 없다. 대표 계정에는 회원 삭제가 한 줄 더 있다. 2.2.3 에서 서버를 모른 채 누른 폰(2.2.1+)에는 못 본 두 줄이 접혀 있다
    const { AI, S, V, Auth } = window.NG, was = S.set.newsApp, f = AI.lookV, ad = Auth.isAdmin, r = [], n = (v, a) => { const d = document.createElement('div'); S.set.newsApp = v; Auth.isAdmin = () => a; d.innerHTML = V.newsCard(); return [d.querySelectorAll('#news > ol > li').length, d.querySelectorAll('.folds li').length, /회원 삭제/.test(d.textContent)]; };
    AI.lookV = () => 1; r.push(n('2.2.3', false), n('2.2.3', true), n('2.2.1+', false), n('2.3.0-', false)); AI.lookV = f; Auth.isAdmin = ad; S.set.newsApp = was; return r;
  }), [[4, 0, false], [5, 0, true], [4, 2, false], [2, 0, false]], '이번에 달라진 것만 펴서 보인다');
  await t.act('newsOk').click(); await t.wait(() => !document.querySelector('#news'), null, 4000, '달라진 점을 닫음'); await t.act('alertLater').click(); eq(await t.text('#alert-home'), '', '닫으면 사라진다');
  await t.go('#/settings'); const st = await t.text('#alert-card'); ok(/꺼짐/.test(st) && /아래 순서대로 한 번만 켜 두세요/.test(st) && (await page.evaluate(() => document.querySelectorAll('#alert-card [data-act]').length)) === 0, '설정에는 순서가 그대로 있다', st); await t.shot('2-settings-off');

  step('수업: 화면을 어둡게');
  const sid = await t.startLesson('m_a'), dim = () => page.evaluate(() => { const d = document.querySelector('#dim'); return d ? { ask: d.classList.contains('ask'), t: d.textContent.replace(/\s+/g, ' ').trim(), lock: document.body.classList.contains('dimmed') } : null; });
  ok(/화면을 끄면 녹음이 끊길 수 있습니다\.화면 어둡게/.test(await t.text('#recbar')), '녹음 줄의 단추', await t.text('#recbar')); eq(await t.text('#alert-bar'), '녹음이 멈추면 알림 받기', '켜 둔 앱이 없으면 켜는 길을 보인다'); await t.shot('3-lesson');
  const under = await page.evaluate(() => { const b = document.querySelector('[data-act="endLesson"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  await t.act('dimOn').click(); let d = await dim(); ok(d && d.ask && d.lock && /녹음 중/.test(d.t) && /남은 시간 \d+:\d\d/.test(d.t) && /화면을 끄지 말고 이대로 두세요/.test(d.t), '까맣게 덮고 녹음 중이라고 말한다', d); await page.screenshot({ path: t.out + '/4-dim-ask.png' });
  eq(await page.evaluate(() => { const r = document.querySelector('#dim').getBoundingClientRect(); return [r.x, r.y, r.width >= innerWidth, r.height >= innerHeight, getComputedStyle(document.querySelector('#dim')).backgroundColor]; }), [0, 0, true, true, 'rgb(0, 0, 0)'], '화면 전체가 까맣다');
  await t.wait(() => !document.querySelector('#dim').classList.contains('ask'), null, 7000, '단추가 저절로 사라짐'); await page.screenshot({ path: t.out + '/5-dim.png' });
  await page.evaluate(([x, y]) => { document.elementFromPoint(x, y).click(); }, under); await t.sleep(500); d = await dim(); ok(d && d.ask, '수업 종료가 있던 자리를 눌러도 앱의 단추는 눌리지 않고, 끄는 단추만 나온다', d); eq([await t.sheetTitle(), await page.evaluate(() => window.NG.Rec.isOn())], ['', true], '수업과 녹음은 그대로다');
  await page.evaluate(() => { window.NG.A.dimOff(); }); ok(!(await dim()), '화면 켜기를 누르면 걷힌다'); await t.act('dimOn').click(); await page.evaluate(() => { window.NG.A.dimTap(); window.NG.A.dimOff(); }); ok(await dim(), '잇따라 두 번 눌린 것으로는 걷히지 않는다'); await t.sleep(500); await page.locator('#dim [data-act="dimOff"]').click(); ok(!(await dim()), '단추로 걷는다');

  step('어두운 화면이 저절로 걷히는 때');
  await t.act('dimOn').click(); await page.evaluate(() => { window.__hide(true); window.__hide(false); }); await t.wait(() => !document.querySelector('#dim'), null, 3000, '폰을 껐다 켜면 걷힘');
  const here = await page.evaluate(() => location.hash); await t.act('dimOn').click(); await page.evaluate(() => { location.hash = '#/settings'; }); await t.wait(() => !document.querySelector('#dim'), null, 3000, '다른 화면으로 가면 걷힘'); await t.go(here);
  await t.act('dimOn').click(); await page.evaluate(() => { window.NG.A.endLesson(); }); await t.wait(() => !document.querySelector('#dim') && document.querySelector('#sheet-root h2'), null, 3000, '창이 뜨면 걷힘'); await t.closeSheet(); await t.sleep(400);
  await t.act('dimOn').click(); await page.evaluate((id) => { const x = window.NG.M.session(id); x.status = 'review'; }, sid); await t.wait(() => !document.querySelector('#dim'), null, 3000, '수업이 끝났으면 걷힘'); await page.evaluate((id) => { window.NG.M.session(id).status = 'live'; }, sid);
  await t.act('dimOn').click(); await page.evaluate(() => { window.NG.ui.recWarn = { kind: 'clip', at: Date.now() + 1e6, msg: '말소리가 거의 들리지 않습니다' }; }); await t.wait(() => { const s = document.querySelector('#dim-s'); return s.classList.contains('bad') && /말소리가 거의/.test(s.textContent); }, null, 3000, '경고는 어두운 화면에 나온다'); await page.screenshot({ path: t.out + '/6-dim-warn.png' });
  await page.evaluate(() => { window.NG.ui.recWarn = null; }); await t.wait(() => /녹음 중/.test(document.querySelector('#dim-s').textContent), null, 3000, '풀리면 다시 녹음 중');
  // 소리로 알리는 경고는 걷고 보여 준다. 저장하지 못하는 동안에는 다시 덮어도 그렇다고 말한다
  await page.evaluate(() => { window.NG.S.set.beep = false; window.NG._t.recAlert('changed'); window.NG.S.set.beep = true; }); eq([await dim(), /녹음 입력이 바뀌었습니다/.test(await t.text('#toast-root'))], [null, true], '마이크가 바뀌면 걷힌다'); await t.act('dimOn').click(); await page.evaluate(() => { window.NG._t.recAlert('extmic'); }); ok(await dim(), '좋은 소식으로는 걷히지 않는다');
  await page.evaluate(() => { window.__bad = window.NG.storeBad; window.NG.storeBad = () => true; window.NG.DB.onWrite(true); }); await t.wait(() => !document.querySelector('#dim'), null, 6000, '폰에 저장하지 못하면 걷힌다'); await t.act('dimOn').click(); ok(/저장하지 못하고 있습니다/.test((await dim()).t), '다시 덮어도 말한다', await dim());
  await page.evaluate(() => { window.NG.storeBad = window.__bad; window.NG.DB.onWrite(false); }); await t.wait(() => /녹음 중/.test(document.querySelector('#dim-s').textContent), null, 3000, '저장되면 다시 녹음 중');
  await page.evaluate(() => window.__call(true)); await t.wait(() => !document.querySelector('#dim'), null, 25000, '눌러야 이어지는 때는 걷혀서 녹음 줄이 보인다'); ok(/녹음이 멈췄습니다.*눌러서 이어가기/.test(await t.text('#recbar')), '녹음 줄이 할 일을 말한다', await t.text('#recbar'));

  step('녹음이 멈춘 동안에만 수업 화면 전체가 주황이다');
  const orange = () => page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name="theme-color"]').content]), ON = ['rgb(255, 107, 0)', 'rgb(255, 107, 0)', '#ff6b00'], OFF = ['rgb(10, 10, 11)', 'rgb(10, 10, 11)', '#0a0a0b'];
  eq(await orange(), ON, '멈췄다'); await t.shot('7-halt');
  eq(await page.evaluate(() => { const b = document.querySelector('#recbar [data-act="recHeal"]').getBoundingClientRect(), f = document.querySelector('.foot').getBoundingClientRect(); return [b.top > 0 && b.bottom <= f.top, b.height >= 56]; }), [true, true], '누를 단추가 첫 화면에 크게 있다');
  await t.go('#/settings'); eq(await orange(), OFF, '다른 화면으로 가면 남지 않는다'); await t.go(here); eq(await orange(), ON, '수업 화면으로 돌아오면 다시 주황이다');
  await page.evaluate(() => window.__call(false)); await t.wait(() => !window.NG.Rec.needTap(), null, 40000, '전화를 끊고 이어짐');
  await t.wait(() => !document.body.classList.contains('halted'), null, 1500, '이어지면 1초 안에 평소 모습'); eq(await orange(), OFF); ok(/녹음 중/.test(await t.text('#recbar .rec-badge')), '다시 녹음 중');

  step('알림을 켜 둔 앱이 생겼다: 꺼진 화면에서도 신호를 보낸다');
  t.script.far = 1; await page.evaluate(() => { window.__hide(true); window.__hide(false); }); await t.wait(() => /켜짐/.test(document.querySelector('#alert-bar').textContent), null, 5000, '켜진 것을 안다');
  const nb = push('beat').length; await page.evaluate(() => window.__hide(true)); await t.until(() => push('beat').length >= nb + 2, 25000, '꺼진 동안의 신호'); eq([push('hid').filter((r) => r.push.why === 'hide').length, last('beat').far, last('beat').st], [0, 1, 'rec'], '화면이 꺼졌다고 멈췄다고 하지 않는다');

  await page.evaluate(() => { window.__hide(false); window.__call(true); }); await t.sleep(5000); await page.evaluate(() => window.__call(false)); await t.wait(() => window.NG.Rec.holes().some((x) => x[1] - x[0] < 20000), null, 8000, '잠깐 끊김');
  await t.endLesson(); ok(((await t.s(sid)).holes || []).every((x) => x[1] - x[0] >= 20000), '잠깐 끊긴 것은 비어 있던 때로 적지 않는다', (await t.s(sid)).holes);

  step('사파리에서 누르는 시험 알림');
  await t.go('#/settings'); await t.wait(() => /켜짐/.test(document.querySelector('#alert-card .conn-v').textContent), null, 5000, '켜짐'); await t.shot('9-settings-on'); await t.sleep(500); await t.act('alertTest').click(); await t.wait(() => /지금 화면을 끄세요/.test(document.querySelector('#alert-card').textContent), null, 5000, '서버가 맡음'); eq([last('test').far, last('test').wait], [1, 10]);
  await t.wait(() => /시험 알림을 보냈습니다/.test(document.querySelector('#alert-card').textContent), null, 20000, '보낸 결과');

  step('홈 화면 앱에서 그 알림을 눌렀다: 여기에는 그 수업이 없다');
  await t.go('#/'); await page.evaluate(() => { location.hash = '#far'; }); await t.sheet(/사파리에서 확인하세요/); eq(await page.evaluate(() => location.hash), '#/', '주소는 오늘 화면으로'); await t.shot('10-far'); await t.act('sheetClose').click(); await t.sleep(300);
  await page.goto(t.base + '/__blank'); await page.goto(t.app + '#far', { waitUntil: 'load' }); await t.sheet(/사파리에서 확인하세요/, 15000); ok(true, '닫혀 있던 앱이 알림으로 열려도 같다');
});
