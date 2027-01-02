/* ZJD · ZJE 가 함께 쓰는 것: 설치형 앱의 가짜 폰, 회원 셋과 수업 하나, 폰이 저장소를 지우는 일, 사본(data · more)을 읽는 일 */
'use strict';
const D = require('./data');
module.exports = async function (t, opt) {
  const { page } = t, now = Date.now(), at = now - 10 * D.DAY, MIN = 60000, x = { D, now, at, MIN };
  const phone = x.phone = await require('./native-mock').install(t, Object.assign({ os: 'android' }, opt || {})), cdp = t.ctx.newCDPSession ? await t.ctx.newCDPSession(page) : null;
  // 폰이 하는 것처럼 저장소만 통째로 지운다(localStorage 는 남는다). 크로미움이 아니면 줄을 모두 지우는 것으로 대신한다
  x.wipe = () => (cdp ? cdp.send('Storage.clearDataForOrigin', { origin: t.base, storageTypes: 'indexeddb' }) : page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('ngpt_db'); r.onerror = rej; r.onsuccess = () => { const d = r.result, l = [...d.objectStoreNames]; if (!l.length) { d.close(); return res(); } const w = (d._tx || d.transaction).call(d, l, 'readwrite'); l.forEach((n) => w.objectStore(n).clear()); w.oncomplete = () => { d.close(); res(); }; w.onerror = rej; }; })));
  x.off = () => page.goto(t.base + '/__blank'); x.dead = async (ms) => { await x.off(); await x.wipe(); await phone.reopen(ms || 0); await t.go('#/'); };   // 앱이 꺼진 사이에 지워졌고, 다시 연다
  x.tick = () => page.evaluate(() => window.NG._t.kpTick());
  x.soon = async (ms) => { await phone.jump(ms || 4000); await x.tick(); await x.tick(); };   // ms 가 지났다. 앞의 것이 하던 일이 끝날 때까지 기다린다
  x.raw = (n) => page.evaluate((k) => { const v = localStorage.getItem('__keep:' + k); if (v == null) return null; return new TextDecoder().decode(Uint8Array.from(atob(v.slice(v.indexOf(' ') + 1)), (c) => c.charCodeAt(0))); }, n);
  x.copy = async (n) => JSON.parse(await x.raw(n));
  // 두 사본을 겹친 것: data 위에 그 뒤에 만든 more 를 얹는다(되살릴 때 앱이 하는 것)
  x.all = async () => {
    const d = await x.copy('data'), m = await x.copy('more'), o = { members: {}, sessions: {}, ledger: {}, inbody: {} };
    [d, m].forEach((c) => { if (c && !(c === m && d && m.n < d.n)) Object.keys(o).forEach((s) => { ((c.del || {})[s] || []).forEach((i) => { delete o[s][i]; }); c.put[s].forEach((r) => { o[s][r.id] = r; }); }); });
    return o;
  };
  x.ids = (l) => l.map((r) => r.id).sort(); x.has = async (s) => Object.keys((await x.all())[s]).sort(); x.rows = async (s) => x.ids(await t.db(s));
  x.kp = () => page.evaluate(() => JSON.parse(localStorage.getItem('ngpt_keep') || 'null')); x.kept = () => phone.calls('keep').then((l) => l.map((c) => c.a.name));
  x.card = async () => (await page.locator('#nat-kept').count()) ? t.text('#nat-kept') : '';
  t.script.sttDefault = { text: '무릎은 발끝 방향으로 두고 천천히 내려가겠습니다.' }; t.secrets.texts = [t.script.sttDefault.text];
  t.script.organize = Array.from({ length: 9 }, () => ({ json: D.organize({ summary: [{ text: '자세를 천천히 익혔습니다.', about: [] }] }) })); t.script.plan = Array.from({ length: 9 }, () => ({ json: D.PLAN }));
  x.mem = (id, name, o) => D.member17(id, name, Object.assign({ consent: D.consent(5, at) }, o)); x.s1 = D.session17('s_1', 'm_a', at + D.DAY, { summary: '지난 수업', coaching: '등을 곧게 폅니다.' });
  x.seed = (o) => t.seed(Object.assign({ settings: D.SETTINGS17, members: [x.mem('m_a', '김회원'), x.mem('m_b', '이회원'), x.mem('m_c', '박회원')], sessions: [x.s1], ledger: [D.added('m_a', 20, at), D.added('m_b', 20, at), D.added('m_c', 10, at), D.usedBy(x.s1)], inbody: [{ id: 'i_1', memberId: 'm_a', at, weight: 61.2 }] }, o));
  return x;
};
