/* 폰 두 대(선생님, 대표)와 저장소의 진짜 워커 코드로 하는 시험의 공통 부분: flow-zy, flow-zz, flow-zzb, flow-zzc, flow-zzl.
 * 흉내인 것은 저장소(R2)뿐이다(strict = 진짜처럼 같은 키를 1초 안에 다시 쓰면 거절한다). 계정 이름은 워커 소스에서 읽고, 화면의 이름은 견주기 전에 '대표'와 '선생님'으로 바꾼다. */
'use strict';
let worker = null, env = null, down = false;
async function real(req, res, u, body, r, storage) {
  if (!storage || (down && /^\/pt-count/.test(r.path))) { r.note = 'down'; return res.destroy(); }
  const h = new Headers(); Object.keys(req.headers).forEach((k) => { if (!/^(x-mock-host|host|connection|content-length|transfer-encoding)$/.test(k)) h.set(k, req.headers[k]); });
  const init = { method: req.method, headers: h }; if (/^(POST|PUT)$/.test(req.method)) init.body = body;
  const jobs = [], a = await worker.fetch(new Request('https://' + (r.host || 'store.example') + r.path + r.search, init), env, { waitUntil: (p) => jobs.push(Promise.resolve(p).catch(() => { })), passThroughOnException() { } });
  const buf = Buffer.from(await a.arrayBuffer()), out = {}; a.headers.forEach((v, k) => { if (k !== 'content-length') out[k] = v; });
  r.status = a.status; if (/^\/pt-count/.test(r.path)) r.answer = buf.toString('utf8');
  res.writeHead(a.status, out); res.end(buf); await Promise.all(jobs);
}
const print = console.log;
console.log = (...a) => { const s = a.join(' '); if (!/^\s*[\[{]/.test(s) || /^\[\d/.test(s)) print(...a); };   // 워커가 남기는 기록(계정 이름이 들어 있다)은 적지 않는다

// t = 선생님 폰, 돌려주는 것 = { boss: 대표 폰, … }. ready(boss) = 대표 폰에서 앱을 열기 전에 할 일 · more = 워커에 더 넣을 설정(받아쓰기와 AI의 열쇠) · same = 두 곳 다 대표로 로그인한다(flow-zzh)
async function two(t, mine, his, strict, ready, more, same) {
  const H = await import('../_worker_harness.mjs'), acc = H.ptAccounts(H.newSource()), tok = {};
  worker = await H.loadNew(); env = { APP_API_KEY: String(t.cfg.R2_API_KEY || 'test-key'), BUCKET: H.fakeBucket({ strict: !!strict }), PT_PUSH_APP: t.app, ...more }; down = false;
  for (const u of [acc.staff[0], acc.admin]) tok[u] = { token: await H.mintPtToken(worker, env, u), exp: Date.now() + 30 * 86400000 };
  t.server.issue = (u) => tok[u];
  t.okNet.push(['/pt-count', 'net'], ['/pt-count', 503]);
  const hide = (s) => [acc.admin].concat(acc.staff).reduce((a, n, i) => a.split(n).join(i ? '선생님' : '대표'), String(s));
  const boss = await t.another(); if (ready) await ready(boss);
  await t.seed(mine, same ? acc.admin : acc.staff[0]); await boss.seed(his, acc.admin);
  [t, boss].forEach((p) => {
    p.see = async (sel) => hide(await p.text(sel));
    p.toast = async (re, ms) => { await p.wait((r) => new RegExp(r).test((document.querySelector('#toast-root') || {}).textContent || ''), re.source, ms || 9000, '알림 ' + re.source); };
    p.quiet = () => p.page.evaluate(() => { document.querySelector('#toast-root').innerHTML = ''; });
    p.sync = () => p.page.evaluate(() => window.NG.Cnt.sync());   // 앱으로 돌아왔거나 몇 분이 지났다
    p.sheetAct = (a) => p.page.locator('#sheet-root [data-act="' + a + '"]');
    // 로그인 화면에서 이름을 고르고 비밀번호를 넣는다(mintPtToken 이 정해 둔 것)
    p.enter = async (u) => { await p.page.locator('[data-act="lgPick"][data-v="' + u + '"]').click(); await p.page.fill('#lg-pw', 'test-pass-1'); await p.act('lgGo').click(); await p.wait(() => window.NG.Auth.ok() && !!window.NG.Auth.token() && !document.querySelector('#lg-pw'), null, 10000, '로그인'); };
    p.count = async () => [await p.text('.remain-n'), await p.text('.remain-of')].join(' ');
  });
  // 1분마다 저절로 도는 일(Cron). ago = 맡겨 둔 정리(/pt-job)의 마지막 소식을 그만큼 전의 것으로 돌린다: 기다리지 않고 시간이 지난 것으로 본다
  const cron = async (ago) => {
    if (ago) env.BUCKET.keys('__meta/ptjob/w/').forEach((k) => { env.BUCKET._store.get(k).uploaded = new Date(Date.now() - ago); });
    const jobs = []; await worker.scheduled({ cron: '* * * * *', scheduledTime: Date.now() }, env, { waitUntil: (p) => jobs.push(p), passThroughOnException() { } }); await Promise.all(jobs);
  };
  return { boss, hide, acc, cron, bucket: env.BUCKET, down: (v) => { down = v; }, open: () => env.BUCKET.json('__meta/ptcount/open.json'), log: () => env.BUCKET.keys('__meta/ptcount/log/').reduce((l, k) => l.concat(env.BUCKET.json(k).log), []) };
}
module.exports = { real, two };
