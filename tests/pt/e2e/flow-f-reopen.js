#!/usr/bin/env node
/* F) 1.7 에서 빈 채로 확정된 수업: 다시 고치기 → 말로 정리하기 → 맞음 → 확정. 횟수는 다시 빠지지 않고 회원 운동일지 주소가 새 내용으로 바뀐다. */
'use strict';
const D = require('./data');
require('./lib').flow('f-reopen', '확정된 빈 일지 되살리기', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t;
  t.script.organize = [{ json: D.RECAP_AI, delay: 400 }]; t.script.plan = [{ json: D.PLAN }];
  const at = Date.now() - 12 * D.DAY, RID = 'e2eTestRid0123456789abcdef', KEY = '/ptr/' + RID + '.json';
  const s0 = D.session17('s_empty', 'm_f', Date.now() - 2 * D.DAY, { aiState: 'empty' });
  s0.confirm = { m: 'trainer', at: s0.endAt, by: '박트레이너' };
  await t.seed({ settings: D.SETTINGS17, members: [D.member17('m_f', '김회원', { consent: D.consent(3, at), rid: RID, ridSharedAt: at, ridUp: at })], sessions: [s0], ledger: [D.added('m_f', 20, at), D.usedBy(s0)] });
  const uses = async () => (await t.db('ledger')).filter((l) => l.type === 'use');
  eq([(await t.pack('m_f')).remain, (await uses()).length], [19, 1], '이미 1회 차감된 상태');

  step('다시 고치기 → 말로 정리하기');
  await t.go('#/review/s_empty');
  await t.act('reopen').click(); await t.sheet(/다시 고치/); await page.locator('#sheet-root [data-act="confirmOk"]').click();
  await t.wait(() => window.NG.M.session('s_empty').status === 'draft', null, 5000, '다시 고치는 상태');
  await page.waitForSelector('#ai-card [data-act="recap"]');
  await t.act('recap').click(); await t.recap(D.RECAP);
  await t.waitAi('s_empty', 'ok', 20000);
  await t.wait(() => document.querySelector('#entries .ex.need'), null, 5000, '제안 카드');
  eq((await t.cards()).map((c) => [c.name, c.need]), [['레그 프레스', true]], '말로 정리한 운동이 제안됨');
  await t.answer('레그 프레스', 'aiOk');
  await t.waitPlan('s_empty');
  eq(t.requests('object').filter((r) => r.method === 'PUT').length, 0, '확정 전에는 운동일지 주소를 바꾸지 않는다');

  step('다시 확정 → 운동일지 주소 갱신');
  await t.act('finalize').click();
  await t.wait(() => window.NG.M.session('s_empty').status === 'done', null, 6000, '확정');
  const put = await t.until(() => t.requests('object').filter((r) => r.method === 'PUT' && r.path === KEY).pop(), 10000, 'PUT ' + KEY);
  eq([(await t.pack('m_f')).remain, (await uses()).length], [19, 1], '두 번 차감하지 않는다');
  ok(put.json && put.json.t === 'm' && put.json.ss.length === 1 && put.json.ss[0].ex.length === 1 && put.json.ss[0].ex[0][0] === '레그 프레스' && /60kg/.test(put.json.ss[0].ex[0][2]), '올린 운동일지에 레그 프레스가 들어 있다', put.json);
  ok(put.text.indexOf(D.RECAP.slice(0, 20)) < 0 && !/"(tx|recap|tnote|ai2)"/.test(put.text), '올린 내용에 트레이너가 말한 원문이 없다');
  await t.shot('1-review');
  const p = await t.openPage(t.app + 'log.html?i=' + RID), lt = await t.text('#rp', p);
  ok(/레그 프레스/.test(lt) && /60kg/.test(lt) && lt.indexOf('끝까지 힘을 일정하게 주었습니다.') >= 0 && /누적 기록/.test(lt) && !/undefined|NaN|\[object/.test(lt), '회원이 받은 주소를 열면 새 내용이 보인다', lt);
  await t.shot('2-log', p); await p.close();
});
