#!/usr/bin/env node
/* ZZL) 앱을 나가도 이어지는 정리(/pt-job). 진짜 워커 코드로 본다:
 *      정리를 물으면서 같은 물음을 저장 서버에도 맡긴다 · 앱이 꺼지면 1분마다 도는 일이 대신 묻고, 다시 열면 그 답이 바로 보인다 · 서버가 아직 하고 있으면 기다린다 ·
 *      잠든 화면이 깨어나도 같다 · 연결이 끊긴 사이에 내용이 달라졌으면 예전 내용의 답은 쓰지 않는다 · 스스로 끝냈거나, 확정하거나, 동의를 거두면 맡긴 것이 지워진다 · 6판에 서명하지 않은 회원의 글은 맡기지 않는다 */
'use strict';
const D = require('./data'), P = require('./phones-lib'), { kindOf, sseBytes } = require('./server');
const TALK = '자 이번에는 스쿼트 열두 개씩 두 세트 갈게요. 하나 둘 셋 넷 다섯 여섯. 문가온 님 무릎이 발끝을 넘지 않게 천천히 내려가세요. 네 아주 좋습니다. 오늘 여기까지 할게요.';
const NEVER = -1, BUSY = -2, up = { org: [] }; let talk = TALK, plan = [];   // plan = 정리 물음마다 할 일: 몇 ms 뒤에 답한다 · 답하지 않는다 · 붐빈다. 다 쓰면 바로 답한다
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
const said = (b, o) => { const usage = { input_tokens: 2000, output_tokens: 500 }, text = JSON.stringify(o); return b.stream ? new Response(sseBytes(b.model, text, 'end_turn', usage, -1), { status: 200, headers: { 'content-type': 'text/event-stream' } }) : J({ id: 'm', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', usage, content: [{ type: 'text', text }] }); };
globalThis.fetch = async (input, init) => {   // 워커가 바깥으로 거는 전화
  const url = String(typeof input === 'string' ? input : input.url), h = new URL(url).host;
  if (h === 'openrouter.ai') return J({ text: talk, usage: { seconds: 10, cost: 0.0003 } });
  if (h !== 'api.anthropic.com') throw new Error('시험에서 정하지 않은 바깥 주소: ' + h);
  const b = JSON.parse(init.body), k = kindOf(b.system), user = b.messages[0].content, inp = JSON.parse(typeof user === 'string' ? user : user[0].text);
  if (k === 'plan') return said(b, D.PLAN);
  if (k === 'mid') return said(b, { exercises: [], fixes: [], words: [] });
  if (k !== 'organize') return said(b, { names: inp.names.map((x) => ({ i: x.i, v: 'ok', same_as: '', part: '하체', unit: 'rep' })) });
  const ms = plan.length ? plan.shift() : 0; up.org.push([b.model, ms]);
  if (ms === BUSY) return J({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 529);
  await new Promise((y) => { if (ms >= 0) setTimeout(y, ms); });
  return said(b, D.organize({ exercises: [D.ex({ name: '스쿼트', part: '하체', said_as: '스쿼트', quote: '이번에는 스쿼트 열두 개씩 두 세트 갈게요', seg: 1, sets: [{ w: null, r: 12 }, { w: null, r: 12 }], fix: '무릎이 발끝을 넘지 않게 천천히 내려갑니다.' })] }));
};

require('./lib').flow('zzl-job', '앱을 나가도 저장 서버가 이어서 정리한다', { real: P.real }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), set = Object.assign({}, D.SETTINGS17, { news: '2.2', newsApp: '2.2.3' });
  t.secrets.texts = [TALK]; t.secrets.priv.push('test-or', 'test-ant'); t.secrets.names.push('문가온', '오나래'); t.okNet.push(['/claude', 529], ['/claude', 'net'], ['/pt-job', 404], ['/pt-job', 'net'], ['/pt-look', 'net'], ['/pt-words', 'net'], ['/pt-push', 'net'], ['/pt-usage', 'net']);
  // 잠든 화면: 하던 통신이 멈췄다가 깨어나면 끊긴다
  await t.ctx.addInitScript(() => {
    const f = window.fetch, on = new Set(), no = () => { throw new TypeError('Load failed'); }; let nap = null, wake = null, off = false;
    window.__off = (v) => { off = v; if (v) on.forEach((x) => x()); };   // 인터넷이 끊김: 화면은 깨어 있고 통신만 안 된다
    window.__nap = (v) => { if (v) { nap = new Promise((y) => { wake = y; }); on.forEach((x) => x()); } else { nap = null; wake(); } };
    window.fetch = function (u, o) {
      if (nap) return nap.then(no); if (off) return Promise.resolve().then(no);
      return new Promise((yes, bad) => { const x = () => { on.delete(x); (nap || Promise.resolve()).then(() => bad(new TypeError('Load failed'))); }; on.add(x); f.call(window, u, o).then((r) => { if (on.delete(x)) yes(r); }, (e) => { if (on.delete(x)) bad(e); }); });
    };
  });
  const mem = (id, name, v) => D.member17(id, name, { consent: D.consent(v, now - 40 * D.DAY) });
  const { boss, bucket, cron } = await P.two(t, { settings: set, members: [mem('m_a', '문가온', 6), mem('m_b', '오나래', 5)], ledger: [D.added('m_a', 30, now - 60 * D.DAY), D.added('m_b', 30, now - 60 * D.DAY)] }, { settings: set, members: [], ledger: [] }, false, null, { OPENROUTER_API_KEY: 'test-or', ANTHROPIC_API_KEY: 'test-ant' });
  await boss.page.close();
  const kept = () => bucket.keys('__meta/ptjob/').map((k) => k.slice(13)).filter((k) => !/^(w\/on|clean)$/.test(k)).map((k) => k.replace(/\/\d+-.*/, '')).sort().join(), jobs = (from) => t.requests('pt-job').slice(from || 0).map((r) => r.method);
  const LEAVE = '앱을 나가도 됩니다. 저장 서버가 이어서 정리해 두고, 다시 열면 바로 보입니다.', STAY = '이 화면을 켜 두세요.';
  const say = () => t.text('#ai-st'), says = (x) => t.wait((w) => document.querySelector('#ai-st').textContent.indexOf(w) >= 0, x, 6000, '카드의 말: ' + x), free = () => page.evaluate(() => window.NG.Rec.release()), org = () => up.org.length;
  // 조금 말하고 끝낸다. 그다음 마이크를 닫아(끄고 나간 것과 같게) 화면의 말이 맡긴 일을 따르게 한다
  const lesson = async (mid, todo, old) => {
    plan = todo; const n = org(); if (old) { await t.tapStart(mid); await t.sheet(/동의 문구가 바뀌었습니다/); await t.sheetAct('startOld').click(); await t.wait(() => /^#\/lesson\//.test(location.hash) && window.NG.Rec.isOn(), null, 9000, '수업 화면'); }
    const sid = old ? await page.evaluate(() => window.NG.M.live().id) : await t.startLesson(mid); await t.segAge(2500); await t.endLesson(); await t.until(() => org() > n, 15000, 'AI에 물음'); await free(); return sid;
  };
  const away = async () => { await page.goto(t.base + '/__blank'); }, back = async (sid) => { await t.go('#/review/' + sid); };
  const got = async (sid) => { const s = await t.waitAi(sid, 'ok', 20000); eq(s.entries.map((e) => [e.name, e.sets.length]), [['스쿼트', 2]], '찾은 운동'); await t.until(() => kept() === '', 9000, '맡긴 것이 지워짐'); return s; };

  step('1) 1분마다 도는 일이 아직 없는 서버: 맡겨는 두지만 나가도 된다고 적지 않는다. 스스로 끝내면 지운다');
  await t.wait(() => window.NG.AI.jobV() === 1, null, 8000, '서버에 그 길이 있는 것을 안다');
  let a = await lesson('m_a', [2500]); await t.until(() => kept() === 'q,w', 4000, '맡겨 둠'); await says(STAY); ok(!/나가도 됩니다/.test(await say()), '나가도 된다고 하지 않는다', await say());
  { const q = bucket.keys('__meta/ptjob/q/').map((k) => Buffer.from(bucket._store.get(k).buf).toString('utf8'))[0]; ok(/스쿼트 열두 개씩/.test(q) && !/문가온|m_a/.test(q) && /회원 님 무릎이/.test(q), '맡긴 물음에 회원의 이름이 없다', q.slice(-300)); }
  await got(a); eq([org(), jobs()], [1, ['PUT', 'DELETE']], 'AI에는 한 번만 물었다');

  step('2) 정리하는 중에 앱이 꺼짐: 서버가 대신 묻고, 다시 열면 그 답이 바로 보인다');
  await cron(); a = await lesson('m_a', [NEVER]); await says(LEAVE); await t.shot('1-leave');
  await away(); await cron(); eq([org(), kept()], [2, 'q,w'], '소식이 끊긴 지 얼마 안 되면 서버가 나서지 않는다'); await cron(80000); eq([org(), kept()], [3, 'a'], '서버가 대신 물어 답을 맡아 두었다');
  let n = jobs().length; await back(a); let s = await got(a); eq([org(), jobs(n), s.job], [3, ['GET', 'DELETE'], undefined], '다시 묻지 않았다'); ok(/AI 정리 완료/.test(await say()), '카드', await say()); await t.shot('2-back');
  await t.waitPlan(a); eq((await t.s(a)).planState, 'ok', '다음 수업 계획도 이어서 짠다');

  step('3) 서버가 아직 묻고 있을 때 돌아옴: 기다렸다가 그 답을 쓴다');
  a = await lesson('m_a', [NEVER, 7000]); await away(); const c = cron(80000); await t.until(() => org() === 5, 4000, '서버가 묻기 시작'); n = jobs().length; await back(a);
  await says(LEAVE); s = await got(a); await c; eq([org(), jobs(n).filter((m) => m !== 'GET')], [5, ['DELETE']], '스스로 또 묻지 않았다');

  step('4) 금방 돌아옴(화면만 새로 열림): 서버가 맡기 전이면 스스로 다시 묻고, 맡긴 것을 새로 바꾼다');
  a = await lesson('m_a', [NEVER]); await t.until(() => kept() === 'q,w', 4000, '맡겨 둠'); n = jobs().length; await t.reload(); await back(a); await got(a); eq([org(), jobs(n)], [7, ['GET', 'PUT', 'DELETE']], '스스로 한 번 더 물었다');

  step('5) 화면이 잠들었다 깨어남: 하던 요청은 끊겼지만 서버의 답을 받는다');
  a = await lesson('m_a', [NEVER]); await says(LEAVE); await page.evaluate(() => window.__nap(true)); await cron(80000); eq([org(), kept(), (await t.s(a)).aiState], [9, 'a', 'run'], '잠든 사이에 서버가 끝냈다');
  await page.evaluate(() => window.__nap(false)); await got(a); eq([org(), (await t.s(a)).aiTry], [9, 0], '끊긴 것으로 세지도 않는다');

  step('5-2) 인터넷이 끊긴 사이에 메모를 더 적음: 서버가 예전 내용으로 해 둔 답은 쓰지 않고, 새 내용으로 다시 묻는다');
  a = await lesson('m_a', [NEVER]); await says(LEAVE); await t.until(() => kept() === 'q,w', 4000, '맡겨 둠'); n = jobs().length; await page.evaluate(() => window.__off(true)); await cron(80000); eq([org(), kept()], [11, 'a'], '예전 내용으로 서버가 끝냈다');
  await page.evaluate((id) => { const N = window.NG, x = N.M.session(id); (x.memos = x.memos || []).push({ at: Date.now(), text: '다음에는 런지부터 하자고 함' }); return N.M.putSession(x); }, a); await page.evaluate(() => { window.__off(false); window.dispatchEvent(new Event('online')); }); await got(a);
  { const l = jobs(n).filter((m) => m !== 'POST'), g = t.requests('pt-job').slice(n).filter((r) => r.method === 'GET'); eq([org(), l.filter((m) => m === 'PUT').length, g.length], [12, 1, 0], '스스로 새 내용으로 물었고, 예전 답은 찾지도 않았다'); ok(l.indexOf('DELETE') >= 0, '예전에 맡긴 것도 지웠다', l); }

  step('6) AI가 붐벼 마치지 못한 정리: 맡긴 것은 남아 있고, 수업을 지우거나 확정하거나 동의를 거두면 지워진다');
  a = await lesson('m_a', [BUSY, BUSY]); await t.wait((id) => window.NG.M.session(id).aiState === 'wait' && window.NG.M.session(id).aiTry === 1, a, 9000, '조금 뒤 다시 하기로 함'); eq([up.org.slice(-2).map((x) => x[0]), kept()], [['claude-opus-5-6', 'claude-sonnet-5-6'], 'q,w'], '두 모델에 묻고 맡긴 것은 그대로');
  await says(LEAVE); ok(/AI 서버가 붐벼/.test(await say()), '카드', await say()); await t.shot('3-busy');
  await page.evaluate((id) => window.NG.M.deleteSession(id), a); await t.until(() => kept() === '', 6000, '수업을 지우면 맡긴 것도 지워짐');
  a = await lesson('m_a', [BUSY, BUSY]); await t.until(() => kept() === 'q,w', 9000, '맡겨 둠'); await t.wait((id) => window.NG.M.session(id).aiState === 'wait', a, 9000, '기다리는 중'); await t.act('finalize').click(); await t.sheet(/AI 정리가 아직 끝나지 않았습니다/); await t.sheetAct('finNoAi').click(); await t.sheet(/회원에게 보일 내용이 없습니다/); await page.locator('#sheet-root button', { hasText: '내용 없이 확정' }).click();
  await t.wait((id) => window.NG.M.session(id).status === 'done', a, 9000, '확정'); await t.until(() => kept() === '', 6000, '확정하면 지워짐'); eq((await t.s(a)).job, undefined, '맡긴 표시도 없다');
  a = await lesson('m_a', [BUSY, BUSY]); await t.until(() => kept() === 'q,w', 9000, '맡겨 둠'); await t.wait((id) => window.NG.M.session(id).aiState === 'wait', a, 9000, '기다리는 중');
  await t.go('#/member/m_a'); await t.act('csOff').click(); await t.sheet(/동의 철회/); await t.sheetAct('csOffGo').click(); await t.until(() => kept() === '', 6000, '동의를 거두면 지워짐');

  step('7) 5판에 서명한 회원: 받아쓴 글을 맡기지 않는다. 정리는 예전처럼 된다');
  talk = TALK.replace('문가온', '오나래'); n = jobs().length; a = await lesson('m_b', [2500], true); await says(STAY); await got(a); eq([jobs(n), (await t.s(a)).job], [[], undefined], '맡기지 않았다');
  await t.go('#/help'); { const h = await t.text('#app'); ok(/AI 정리 칸에 나가도 된다고 적혀 있으면 화면을 끄거나 다른 앱을 써도 끝까지 됩니다/.test(h) && /앱을 나가도 이어서 정리하려고 잠시 맡기는, 이름을 뺀 받아쓴 글\(6판 동의서에 서명한 회원만\. 정리가 끝나면 바로, 늦어도 이틀 안에 지워짐\)/.test(h) && /“지금까지 알아들은 운동”에 방금 한 운동이 없으면/.test(h), '사용법에 적혀 있다', h.slice(0, 900)); await t.shot('4-help'); }
});
