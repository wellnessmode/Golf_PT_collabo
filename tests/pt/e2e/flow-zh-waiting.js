#!/usr/bin/env node
/* ZH) 받아쓰기 업체의 하루 한도가 찬 날: 여러 수업의 녹음을 폰에 두고, 오늘 화면이 까닭과 할 일을 말한다 ·
      폰에 자리가 모자라면 오래된 것부터 지우되 어느 수업인지 알린다 · 한도가 풀리면 이어서 받아쓰고 안내가 사라진다 */
'use strict';
const D = require('./data');
require('./lib').flow('zh-waiting', '한도가 찬 날 밀린 녹음', { mode: 'groq' }, async (t) => {
  const { page, ok, eq, step } = t, H = 3600000, at = Date.now() - 6 * H, ids = ['a', 'b', 'c', 'd'], MB = 1048576;
  const busy = { status: 503, body: { error: 'stt-upstream-busy', retry: 3600, lim: 'ASPD:7200', tried: [{ e: 'whisper-large-v3', st: 429, ms: 90, lim: 'ASPD:7200' }] } };
  t.okNet.push(['/stt', 503]); t.script.sttDefault = busy;
  await t.ctx.addInitScript(() => { window.__room = { quota: 8e9, usage: 1e9 }; Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => window.__room, persist: async () => true } }); });
  await t.seed({
    settings: D.SETTINGS17, members: ids.map((x) => D.member17('m_' + x, '회원' + x.toUpperCase(), { consent: D.consent(4, at) })), ledger: [],
    sessions: ids.map((x, i) => D.session17('s_' + x, 'm_' + x, at + i * H, { status: 'draft', entries: [], tx: [], aiState: 'empty', summary: '', trainer: '', endAt: at + i * H + 50 * 60000 }))
  });
  const card = () => page.evaluate(() => (document.querySelector('#q-wait') || {}).textContent), room = (o) => page.evaluate(async (v) => { window.__room = v; }, o);
  const put = (id, n) => page.evaluate(async (a) => { for (let i = 0; i < a.n; i++) await window.NG._t.enqueue('s_' + a.id, new Blob([new Uint8Array(a.size)], { type: 'audio/mp4' }), null); await new Promise((r) => setTimeout(r, 300)); }, { id, n, size: 1080000 });
  const state = () => page.evaluate((l) => { const Q = window.NG._t.Q; return { n: Q.items.length + (Q.cur ? 1 : 0), mb: Math.round(Q.items.reduce((s, x) => s + x.blob.size, 0) / 1048576), max: Math.round(Q.max / 1048576), lost: l.map((x) => window.NG.M.session('s_' + x).sttLost || 0) }; }, ids);

  step('하루 한도가 찬 채 50분 수업 넷(구간 17개씩)이 쌓인다: 남은 공간이 넉넉하면 하나도 지우지 않는다');
  await t.go('#/home'); eq(await card(), '', '밀린 것이 없으면 안내도 없다');
  for (const x of ids) await put(x, 17);
  eq(await state(), { n: 68, mb: 70, max: 240, lost: [0, 0, 0, 0] }, '예전 상한(60MB)을 넘어도 그대로 둔다');
  await t.wait(() => /기다리는 수업 4개/.test(document.querySelector('#q-wait').textContent), null, 4000, '밀린 수업 안내');
  const c1 = await card();
  ok(/업체의 한도\(하루에 소리 2시간까지\)를 다 썼습니다\. 한도가 다시 차는 대로 받아씁니다\. 남은 녹음은 68구간이고, 이 폰에 3일까지 둡니다/.test(c1) && /“말로 정리하기”에 글로 적거나/.test(c1) && !/지워진/.test(c1), '까닭과 남은 녹음, 기다리기 어려울 때 할 일', c1);
  await t.shot('1-card');
  await t.go('#/review/s_a'); ok(/아직 글로 바뀌지 않은 녹음 17구간이 있습니다\. 받아쓰기 업체의 한도\(하루에 소리 2시간까지\)를 다 썼습니다/.test(await t.text('#ai-card')), '검토 화면에도 까닭이 나온다', await t.text('#ai-card'));
  await t.reload(); await t.go('#/home');
  eq([await state(), /기다리는 수업 4개/.test(await card())], [{ n: 68, mb: 70, max: 240, lost: [0, 0, 0, 0] }, true], '앱을 다시 열어도 지우지 않는다');

  step('남은 공간을 모르거나 모자라면 60MB 까지만 두고, 지운 수업을 알린다');
  eq(await page.evaluate(async (l) => { const T = window.NG._t, o = []; for (const r of l) { window.__room = r; T.Q.max = 0; await T.roomCheck(); o.push(Math.round(T.Q.max / 1048576)); } return o; }, [{ quota: 600 * MB, usage: 200 * MB }, { quota: 100 * MB, usage: 90 * MB }, { quota: 0 }, null]), [100, 60, 0, 0], '남은 공간의 4분의 1, 적어도 60MB. 모르면(0) 기본값 60MB');
  await room({ quota: 200 * MB, usage: 150 * MB }); await page.evaluate(() => { document.querySelector('#toast-root').textContent = ''; }); await put('d', 1);
  const s2 = await state(); ok(s2.mb <= 60 && s2.lost[0] === 69 - s2.n && s2.lost[0] > 5 && !s2.lost[1] && !s2.lost[2] && !s2.lost[3], '가장 오래된 수업의 구간부터 지운다', s2);
  ok(/오래된 것부터 지웠습니다: \d+\/\d+\(.\) 회원A\. 그 수업은 검토 화면에서 직접 적어 주세요/.test(await t.text('#toast-root')), '어느 수업인지 말한다', await t.text('#toast-root'));
  await page.evaluate(() => { document.querySelector('#toast-root').textContent = ''; }); await put('d', 1); eq([await t.text('#toast-root'), (await state()).lost[0]], ['', s2.lost[0] + 1], '같은 수업은 한 번만 알린다');
  ok(/기다리는 수업 4개/.test(await card()) && /녹음 일부가 지워진 수업이 1개 있습니다/.test(await card()), '안내에도 남는다', await card());
  await t.shot('2-lost');

  step('한도가 풀리면 이어서 받아쓰고, 밀린 수업 안내는 사라진다');
  t.script.sttDefault = D.SEG1;
  await page.evaluate(() => { const T = window.NG._t; T.Q.items = T.Q.items.slice(-1); T.Q.hold = 0; T.Q.last = 0; return T.pump(); });
  await t.wait(() => !/기다리는/.test(document.querySelector('#q-wait').textContent), null, 8000, '밀린 수업 안내가 사라짐');
  ok((await t.s('s_d')).tx.length === 1 && /녹음 일부가 지워진 수업 1개/.test(await card()) && /그 수업은 아래 “검토할 일지”에서/.test(await card()), '지워진 수업은 확정할 때까지 알린다', await card());
});
