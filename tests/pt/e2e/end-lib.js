/* 설치형 앱에서 예정 시각을 넘긴 수업을 다루는 흐름(zjf·zjg)이 함께 쓰는 준비 */
'use strict';
const D = require('./data');
module.exports = async (t, set) => {
  const { page } = t, at = Date.now() - 10 * D.DAY, MIN = 60000, SEC = 16000, X = { MIN };
  const phone = X.phone = await require('./native-mock').install(t, { os: 'android' });
  await t.ctx.addInitScript(() => {   // 화면에 나온 알림을 모두 적어 둔다
    window.__toasts = []; const go = () => { const r = document.getElementById('toast-root') || document.body; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.textContent) window.__toasts.push(n.textContent.trim()); }))).observe(r, { childList: true, subtree: true }); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  });
  const mem = (id, name) => D.member17(id, name, { consent: D.consent(5, at) });
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 12 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 12 }, () => ({ json: D.PLAN }));
  await t.seed({ settings: Object.assign({}, D.SETTINGS17, set), members: [mem('m_a', '김회원'), mem('m_b', '이회원')], sessions: [], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at)] });
  X.said = () => page.evaluate(() => window.__toasts.splice(0).join(' | '));
  X.ended = async (sid, ms) => { const s = await t.until(async () => { const s = await t.s(sid); return s.status !== 'live' && s; }, ms || 20000, '수업이 저절로 끝남'); await t.sleep(750); return s; };   // 누르지 않았는데 화면이 바뀐 직후의 누름은 앱이 받지 않는다
  X.end = (s) => (s.endAt - s.startAt) / MIN;
  X.sentTo = async (sid) => { const l = (await phone.sent(sid)).filter((x) => x.off != null); return Math.max(0, ...l.map((x) => (x.off + x.len) / SEC / 60)); };
  X.done = async (sid) => { await phone.drain(sid, 30000); await t.until(async () => !(await phone.rec(sid)), 9000, '폰의 녹음을 지움'); return t.s(sid); };
  X.begin = async (mid, set) => { await phone.scene('talk', 0); const sid = await t.startLesson(mid); await t.sleep(700); for (const [m, k] of set || []) await phone.scene(k, m * MIN); await X.said(); return sid; };
  X.slow = (ms) => page.evaluate((n) => { window.__phone.delay = n; }, ms);   // 폰이 답하는 데 걸리는 때
  // 기다리는 때를 줄인다: only 를 주면 그 길이의 타이머만, 아니면 1초 넘는 것 모두. 0 이면 되돌린다
  X.hurry = (on, only) => page.evaluate(([on, only]) => { const T = window.__T || (window.__T = window.setTimeout); window.setTimeout = on ? (f, ms, ...a) => T.call(window, f, (only ? ms === only : ms >= 1000) ? ms / 30 : ms, ...a) : T; }, [on, only || 0]);
  // 말소리가 끊겼다가 다시 들렸을 때 어디까지 담을지 묻는 창. act 를 주면 그 단추를 누른다(endNow 앞의 것만 · endAll 모두 · extend 계속). 창의 글을 돌려준다
  X.ask = async (act, ms) => {
    await t.wait(() => /쯤 다시 들립니다/.test((document.querySelector('#sheet-root') || {}).textContent), null, ms || 15000, '어디까지 담을지 묻는다');
    const text = await t.text('#sheet-root'), b = page.locator('#sheet-root [data-act="' + act + '"]'); if (!act) return text;
    await t.sleep(900); await b.click({ timeout: 4000 }); await t.sleep(400);
    if (await b.count()) { await t.sleep(700); if (await b.count()) await b.click({ timeout: 4000 }); }   // 바로 그때 다시 들어 본 답이 와서 창을 새로 그렸으면, 막 뜬 창의 단추는 0.7초 동안 듣지 않는다. 사람처럼 한 번 더 누른다
    return text;
  };
  X.look = async (sid) => { await t.go('#/review/' + sid); return t.text('#app'); };
  return X;
};
