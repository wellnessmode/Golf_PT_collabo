#!/usr/bin/env node
/* ZZQ) 설정·사용법·횟수 관리의 모양이 지키는 약속.
 * 어쩌다 쓰는 것은 접혀 있고, 펴 둔 칸은 화면을 다시 그려도 펴진 채이며 적던 값이 남는다. 손볼 것이 있으면 접지 않는다.
 * 켜고 끄는 줄은 글을 눌러도 되고 켬/끔을 글자로 말한다. 대표님 메뉴는 대표 계정에만 맨 위에 있다. 좁은 폰에서도 단추가 화면 밖으로 나가지 않는다. */
'use strict';
const D = require('./data');
require('./lib').flow('zzq-settings', '설정: 접는 칸 · 켜고 끄는 줄 · 대표님 메뉴 · 좁은 폰', {}, async (t) => {
  const { page, ok, eq, step } = t, at = Date.now() - 20 * D.DAY;
  t.okNet.push(['/stt', 400]);   // 받아쓰기 확인은 빈 음성을 보내 400(빈 음성)을 받으면 준비된 것으로 본다
  const rows = () => ({ settings: Object.assign({}, D.SETTINGS17, { segSec: 180 }), members: [D.member17('m_a', '김회원', { consent: D.consent(5, at) })], sessions: [], ledger: [D.added('m_a', 20, at)] });
  const open = () => page.evaluate(() => Array.from(document.querySelectorAll('#app details[data-f]')).filter((x) => x.open).map((x) => x.getAttribute('data-f')));
  const says = (k) => page.evaluate((x) => { const s = document.querySelector('#app details[data-f="' + x + '"] .fold-s'); return s ? [s.textContent, /warn/.test(s.className)] : null; }, k);
  const sum = (k) => page.locator('#app details[data-f="' + k + '"] > summary');

  step('회원이 없는 폰: 백업을 가져오는 단추가 바로 보인다');
  await t.seed(Object.assign(rows(), { members: [], ledger: [] })); await t.go('#/settings'); await t.folds(false); eq([await open(), await t.act('importData').isVisible()], [['data'], true], '“가져오기·합치기·그 밖”이 펴져 있다');

  step('선생님의 설정: 어쩌다 쓰는 것은 접혀 있고, 대표님 메뉴가 없다');
  await t.seed(rows()); await t.go('#/settings'); await t.folds(false); await t.shot('1-teacher');
  eq(await open(), [], '접는 칸이 모두 접혀 있다'); eq([await t.act('segSec').isVisible(), await t.act('importData').isVisible(), await t.act('crmSave').isVisible()], [false, false, false], '안에 든 단추는 펴야 보인다');
  ok(await t.act('exportData').isVisible() && await t.act('micSheet').isVisible(), '백업과 마이크 고르기는 접지 않는다');
  eq([await t.act('usageSheet').count(), await t.act('resetSheet').count(), /대표님 메뉴/.test(await t.text('#app'))], [0, 0, false], '대표님 메뉴는 선생님에게 없다');
  eq(await page.evaluate(() => { const c = (a) => document.querySelector('[data-act="' + a + '"]').closest('.card'); return c('logout') === c('updateCheck'); }), false, '로그아웃은 “새 버전 확인”과 다른 칸에 있다');

  step('켜고 끄는 줄: 글을 눌러도 바뀌고, 켬/끔을 글자로 말한다');
  const tog = () => page.evaluate(() => { const b = document.querySelector('[data-act="setToggle"][data-k="autoEnd"]'); return [b.getAttribute('role'), b.getAttribute('aria-checked'), b.querySelector('.tog-s').textContent, window.NG.S.set.autoEnd !== false, b.getBoundingClientRect().height >= 72]; });
  eq(await tog(), ['switch', 'true', '켬', true, true], '켜져 있다'); await page.locator('[data-act="setToggle"][data-k="autoEnd"] .tog-t').click();
  eq(await tog(), ['switch', 'false', '끔', false, true], '줄의 글을 눌러도 꺼진다'); await t.sleep(500); await page.locator('[data-act="setToggle"][data-k="autoEnd"] .tog-t').click(); eq((await tog())[2], '켬', '다시 켜진다');

  step('펴 둔 칸은 다시 그려도 펴져 있다');
  await sum('mic').click(); await t.act('segSec', '[data-v="300"]').click(); eq([await open(), await page.evaluate(() => window.NG.S.set.segSec), await t.act('segSec', '[data-v="300"]').getAttribute('aria-pressed')], [['mic'], 300, 'true'], '녹음 구간을 5분으로 바꿔도 “자세히”가 닫히지 않는다');
  await sum('crm').click(); await page.fill('#crm-url', 'https://crm.example.test'); await sum('conn').click(); await t.act('connCheck').click();
  await t.wait(() => !window.NG.ui.conn.busy && window.NG.ui.conn.stt && !document.querySelector('[data-act="connCheck"][disabled]'), null, 15000, '연결 확인이 끝남');
  eq([await open(), await page.inputValue('#crm-url')], [['mic', 'crm', 'conn'], 'https://crm.example.test'], '연결 확인이 끝나 그 칸을 다시 그려도 펴진 채이고, 적던 CRM 주소가 그대로다');
  eq(await says('conn'), ['정상', false], '접는 줄에 결과를 한마디로 말한다'); await sum('conn').click(); eq(await t.act('connCheck').isVisible(), false, '다시 접을 수 있다');
  await t.go('#/'); await t.go('#/settings'); eq(await open(), ['mic', 'crm'], '다른 화면에 다녀와도 펴고 접은 그대로');

  step('손볼 것이 있으면 접지 않는다');
  await page.evaluate(() => { const A = window.NG.AI; A.__was = A.sttTrouble; A.sttTrouble = () => ({ k: 'mai', w: 'q', or: 1, by: 'whisper-large-v3', at: Date.now() }); window.NG.ui.fold = {}; window.NG.render(true); });
  eq([await open(), await says('conn')], [['conn'], ['확인 필요', true]], '받아쓰기 잔액이 없으면 “연결 상태”가 펴져 있다'); ok(/받아쓰기 잔액이 없어/.test(await t.text('#conn-card')), '까닭이 바로 보인다'); await t.shot('2-trouble');
  await sum('conn').click(); await t.sleep(80); await page.evaluate(() => window.NG.render(true)); eq([await open(), await says('conn')], [[], ['확인 필요', true]], '손으로 접으면 접힌 채이고, 그래도 줄에는 “확인 필요”가 남는다');
  await page.evaluate(() => { const A = window.NG.AI; A.sttTrouble = A.__was; window.NG.render(true); });

  step('사용법: 첫 묶음만 펴져 있다');
  await page.evaluate(() => { window.NG.ui.fold = {}; }); await t.go('#/help'); eq(await open(), ['h-flow'], '“수업 한 번의 흐름”만 펴져 있다'); await t.shot('3-help');
  const help = await t.text('#app');
  ok(/50분 수업 시작/.test(help) && /70분, 25분, 35분/.test(help), '수업 시간을 고르는 법'); ok(/회원 삭제는 대표님 계정에서만 됩니다/.test(help), '회원 삭제는 대표 계정에서만'); ok(/맞음으로 확인한 운동만 회원에게 나갑니다/.test(help), '확인한 운동만 회원에게 나간다는 말');

  step('대표 계정: 맨 위에 대표님 메뉴');
  await t.seed(rows(), t.server.admin); await t.go('#/settings');
  eq(await page.evaluate(() => [document.querySelector('#app .page h2').textContent, document.querySelector('[data-act="usageSheet"]').getBoundingClientRect().bottom < window.innerHeight]), ['대표님 메뉴', true], '첫 칸이고, 굴리지 않아도 보인다');

  step('좁은 폰: 단추와 적는 칸이 화면 밖으로 나가지 않는다');
  // 화면이나 창 안에서 누르고 적는 것이 옆으로 넘친 것, 글이 단추를 넘친 것
  const spill = (root) => page.evaluate((r) => {
    const box = document.querySelector(r), w = document.documentElement.clientWidth, out = [];
    if (document.documentElement.scrollWidth > w) out.push('옆으로 굴러감 ' + document.documentElement.scrollWidth);
    Array.from(box.querySelectorAll('button, a, input, textarea, summary')).forEach((e) => {
      const b = e.getBoundingClientRect(); if (!b.width || !b.height) return; const n = (e.textContent || e.id).trim().slice(0, 20);
      if (b.left < -1 || b.right > w + 1) out.push(n + ' ' + Math.round(b.left) + '~' + Math.round(b.right)); else if (/btn|chip/.test(e.className) && e.scrollWidth > e.clientWidth + 1) out.push(n + ' 글이 넘침');
    });
    return out;
  }, root);
  await t.folds(true);
  for (const w of [360, 320]) {
    await page.setViewportSize({ width: w, height: 640 });
    for (const h of ['#/settings', '#/help', '#/counts']) { await t.go(h); eq(await spill('#app'), [], w + ' 폭 ' + h); }
    await t.go('#/settings');
    for (const a of ['micSheet', 'cmpSheet', 'usageSheet', 'resetSheet', 'tableSheet', 'oldAddr', 'logout']) { await t.act(a).click(); await page.waitForSelector('#sheet-root .sheet'); await t.sleep(250); eq(await spill('#sheet-root .sheet'), [], w + ' 폭 ' + a + ' 창'); await t.closeSheet(); await t.sleep(120); }
  }
  await t.shot('4-narrow');
});
