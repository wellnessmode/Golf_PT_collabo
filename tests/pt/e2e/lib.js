/* PT 앱 E2E 공통 도구 (Playwright · Chromium).
 *
 *   require('./lib').flow('a', '제목', { mode: 'scribe' }, async (t) => { … });
 *   (channel 과 ctx 는 브라우저를 다르게 열 때만: 알림을 시험하는 flow-zi)
 *
 * flow 하나 = 서버 하나(빈 포트) + 브라우저 하나. 그래서 여러 flow 를 동시에 돌려도 섞이지 않는다.
 * 화면은 저장소의 파일과 진짜 ../config.js 를 그대로 읽는다. 화면이 워커 주소로 부르는 fetch 만 server.js 의 흉내로 돌린다
 * (route.fulfill 은 답을 다 모은 뒤 한꺼번에 주므로 쓰지 않는다 — 흘려보내는 답이 정말 조각조각 화면에 닿아야 한다).
 * 그 밖의 바깥 주소로 가는 요청은 모두 막고 적어 두며, 하나라도 있으면 실패다.
 *
 * 환경 변수: PT_E2E_OUT 결과(화면 사진·실패 기록) 폴더, 기본 <OS 임시 폴더>/pt-e2e · PT_E2E_VERBOSE=1 화면 콘솔도 출력 · PT_E2E_HEADED=1
 * 끝나는 값: 0 통과(또는 Playwright 가 없어 건너뜀) · 1 실패
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const serve = require('./server');

const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(process.env.PT_E2E_OUT || path.join(os.tmpdir(), 'pt-e2e'));
const LIMIT_MS = 100000;   // 한 flow 가 이보다 오래 걸리면 멈춘다(어딘가에서 끝없이 기다리는 것)

function config() {   // 저장소의 config.js (공용 열쇠가 들어 있다: 값을 출력하지 않는다)
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), box);
  return box.window.APP_CONFIG || {};
}
const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return ''; } };
const squeeze = (s) => String(s).replace(/[^0-9a-zA-Z가-힣]/g, '');

function getPlaywright() {
  try { return require('playwright'); } catch (e) { }
  try { return require('playwright-core'); } catch (e) { return null; }
}

// 화면 안에서 도는 것: 워커 주소로 가는 fetch 를 시험 서버로 돌린다
function shim(a) {
  const real = window.fetch;
  window.fetch = function (input, init) {
    let u; try { u = new URL(typeof input === 'string' ? input : input.url || String(input), location.href); } catch (e) { return real.apply(window, arguments); }
    if (a.hosts.indexOf(u.host) < 0) return real.apply(window, arguments);
    const h = new Headers((init && init.headers) || {}); h.set('x-mock-host', u.host);
    return real.call(window, location.origin + '/__w' + u.pathname + u.search, Object.assign({}, init, { headers: h }));
  };
}

async function open(name, opt, pw) {
  const cfg = config(), root = ROOT;
  const pub = (/L\.PUBLIC_BASE\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(root, 'pt/js/logic.js'), 'utf8')) || [])[1] || '';
  const hosts = { store: hostOf(cfg.R2_WORKER_URL), ai: hostOf(cfg.AI_WORKER_URL), pub: hostOf(pub) };
  const out = path.join(OUT, name);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const server = await serve.start({ root, aiHost: hosts.ai && hosts.ai !== hosts.store ? hosts.ai : '', real: opt.real });
  Object.assign(server.state.script, { mode: opt.mode || 'scribe', aiHost: opt.aiHost || '' });
  const browser = await pw.chromium.launch({ channel: opt.channel, headless: process.env.PT_E2E_HEADED !== '1', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--proxy-server=http://127.0.0.1:9'] });   // 9번 포트에는 아무것도 없다: 막지 못한 요청이 있어도 밖으로 못 나간다
  const t = {
    name, root, out, server, browser, hosts, cfg, base: server.base, app: server.base + '/pt/', script: server.state.script, requests: server.requests,
    failed: 0, total: 0, blocked: [], pageErrors: [], consoleAll: [], okNet: [['/__ok', 404]], secrets: { names: ['김회원', '이회원', '010-0000-0000'], texts: [], priv: [] }
  };
  // 폰 하나: 저장소가 따로인 창
  const phone = async (t) => {
    const ctx = t.ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['microphone', 'camera'], serviceWorkers: 'block' }, opt.ctx || {}));
    await ctx.addInitScript(shim, { hosts: Object.values(hosts).filter(Boolean) });
    await ctx.route((u) => u.origin !== server.base, (route) => { const r = route.request(); t.blocked.push(r.method() + ' ' + r.url().slice(0, 160)); return route.abort('blockedbyclient').catch(() => { }); });
    ctx.on('page', (p) => {
      p.on('console', (m) => { t.consoleAll.push({ type: m.type(), text: m.text(), url: (m.location() || {}).url || '' }); if (process.env.PT_E2E_VERBOSE === '1') console.log('  [' + m.type() + '] ' + m.text()); });
      p.on('pageerror', (e) => { t.pageErrors.push(String((e && e.stack) || e)); });
    });
    t.page = await ctx.newPage();
    await pace(t.page);
    helpers(t);
    return t;
  };
  // 다른 사람의 폰을 하나 더 켠다. 같은 도구를 그 폰에 대고 쓰고, 검사 수와 오류는 함께 센다
  t.another = async () => Object.assign(await phone(Object.create(t)), { ok: t.ok, eq: t.eq, step: t.step });
  return phone(t);
}

// 사람처럼 누른다: 앱은 같은 자리에서 0.45초 안에 이어진 "다른" 버튼 누름을 두 번 톡톡 누른 것으로 보고 무시한다(app.js strayTap).
// 시험은 사람보다 빨라서, 바로 앞에 누른 자리와 겹치는 다른 버튼이면 그만큼 기다렸다가 누른다. 같은 버튼을 두 번 누르는 시험은 그대로다.
// 화면 밖이나 막대 밑에 있는 버튼(off)은 Playwright 가 가운데로 굴려 놓고 눌러서 어디에 놓일지 모른다: 그때도 기다린다.
async function pace(page) {
  const P = Object.getPrototypeOf(page.locator('body')), click = P.click;
  if (P._paced) return; P._paced = true;
  let last = null;
  P.click = async function (o) {
    let me = null;
    try { me = await this.evaluate((e) => { const b = e.closest('[data-act]') || e, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { a: b.getAttribute('data-act'), x: x, y: y, off: !(h && (b.contains(h) || h.contains(b))) }; }, null, { timeout: 5000 }); } catch (e) { }
    if (last && me && me.a !== last.a && (me.off || last.off || (Math.abs(me.x - last.x) < 60 && Math.abs(me.y - last.y) < 60))) await new Promise((r) => setTimeout(r, Math.max(0, 480 - (Date.now() - last.at))));
    try { return await click.call(this, o); } finally { if (me) last = Object.assign(me, { at: Date.now() }); }
  };
}

function helpers(t) {
  const page = t.page, T0 = Date.now();
  t.step = (s) => console.log('[' + ((Date.now() - T0) / 1000).toFixed(1) + 's] ' + s);
  t.ok = (cond, name, detail) => {
    t.total++; if (!cond) t.failed++;
    console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond || detail === undefined ? '' : '\n         ' + (typeof detail === 'string' ? detail : JSON.stringify(detail) || String(detail)).slice(0, 900)));
    return !!cond;
  };
  t.eq = (got, want, name) => t.ok(JSON.stringify(got) === JSON.stringify(want), name, '실제 ' + JSON.stringify(got) + ' / 기대 ' + JSON.stringify(want));
  t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  t.until = async (fn, ms, what) => { const end = Date.now() + (ms || 15000); for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error((ms || 15000) / 1000 + '초를 기다려도 오지 않음: ' + what); await t.sleep(100); } };
  t.wait = (fn, arg, ms, what) => page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: ms || 15000, polling: 100 }).catch((e) => { throw new Error((ms || 15000) / 1000 + '초를 기다려도 오지 않음: ' + (what || String(fn).slice(0, 120)) + (/Timeout/.test(e.message) ? '' : ' (' + e.message.split('\n')[0] + ')')); });
  t.shot = async (name, p) => { const f = path.join(t.out, name + '.png'); try { await (p || page).screenshot({ path: f, fullPage: true }); } catch (e) { } return f; };
  t.text = async (sel, p) => ((await (p || page).textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const booted = () => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#app main.page:not(.boot)');
  // 시험에서는 접는 줄(V.fold)이 모두 펴진 채로 시작한다: 시험은 안에 든 단추를 바로 누른다. 접힌 모양을 보는 시험은 t.folds(false) 를 부른다
  // 일지의 운동 줄도 편다. 검토 중에 맞음을 눌러 접힌 줄만 폰에서처럼 접힌 채로 둔다(펴는 것까지 시험이 누른다)
  t.folds = (open) => page.evaluate((o) => {
    const N = window.NG, u = N.ui, row = (k) => { const s = /^ok:/.test(k) && N.M.session(decodeURIComponent(location.hash.split('/')[2] || '')), e = s && (s.entries || []).find((x) => 'ok:' + x.id === k); return !!e && (s.status !== 'draft' || !(e.src === 'ai' && (e.did === true || e.ai))); };
    u.fold = o ? new Proxy({}, { get: (b, k) => (k in b ? b[k] : true) }) : {}; u.needOpen = o ? new Proxy({}, { get: (b, k) => (k in b ? b[k] : row(String(k)) || undefined) }) : {}; N.render(true);
  }, open !== false);
  const unfold = async () => { if (!(await page.evaluate(() => !!window.NG.ui.fold))) await t.folds(true); };
  t.go = async (hash) => {
    const same = page.url().indexOf(t.app) === 0;
    if (same) await page.evaluate((h) => { location.hash = h; }, hash || '#/'); else await page.goto(t.app + (hash || ''), { waitUntil: 'load' });
    await t.wait(booted, null, 20000, '앱 첫 화면'); await unfold();
    if (same) await t.sleep(80);
  };
  t.reload = async () => { await page.reload({ waitUntil: 'load' }); await t.wait(booted, null, 20000, '새로 고친 뒤 첫 화면'); await unfold(); };
  t.act = (name, extra) => page.locator('[data-act="' + name + '"]' + (extra || '')).first();
  t.sheetTitle = () => page.evaluate(() => { const h = document.querySelector('#sheet-root h2, #sheet-root .sheet-t, #sheet-root h1'); return h ? h.textContent.trim() : ''; });
  t.sheet = (re, ms) => t.wait((s) => { const r = document.querySelector('#sheet-root'); return r && new RegExp(s).test(r.textContent.replace(/\s+/g, ' ')); }, re.source, ms || 8000, '창 "' + re.source + '"');

  // ---- 로그인 ----
  // 진짜 화면으로: 이름 고르기 → 처음이면 비밀번호 정하기
  t.loginUI = async () => {
    const pw = 'e2e-' + Math.random().toString(36).slice(2, 10); t.secrets.priv.push(pw);
    await page.locator('[data-act="lgPick"]').first().click();
    await page.waitForSelector('#lg-n1', { timeout: 8000 });
    await page.fill('#lg-n1', pw); await page.fill('#lg-n2', pw); await t.act('lgSet').click();
    await t.wait(() => window.NG.Auth.ok() && !!window.NG.Auth.token() && !document.querySelector('[data-act="lgPick"]'), null, 10000, '로그인');
  };
  t.onboard = async () => {
    await page.waitForSelector('[data-act="obStart"]');
    const box = page.locator('#ob-sample'); if (await box.isChecked()) await box.setChecked(false);
    await t.act('obStart').click();
    await t.wait(() => window.NG.S.set.onboarded && document.querySelector('nav.tabs'), null, 10000, '처음 설정 끝');
    await page.evaluate(() => { window.NG.S.set.trainer = '박트레이너'; return window.NG.M.saveSet(); });   // 화면 사진에 실제 계정 이름이 남지 않게
  };
  // 저장소를 미리 채우고 앱을 연다. rows = {settings, members, sessions, ledger, inbody, audio:[{…, bytes:n}]}
  t.seed = async (rows, user) => {
    const u = user || t.server.users[0], tok = t.server.issue(u);
    await page.goto(t.base + '/__blank');
    await page.evaluate(async (a) => {
      localStorage.setItem('ngpt_auth', JSON.stringify({ u: a.u, token: a.tok.token, exp: a.tok.exp, at: Date.now() }));
      const db = await new Promise((ok, no) => {   // db.js 의 1판 저장소와 같은 모양
        const q = indexedDB.open('ngpt_db', 1);
        q.onupgradeneeded = () => {
          const d = q.result; d.createObjectStore('members', { keyPath: 'id' });
          ['sessions', 'inbody', 'ledger'].forEach((n) => d.createObjectStore(n, { keyPath: 'id' }).createIndex('memberId', 'memberId'));
          d.createObjectStore('audio', { keyPath: 'id' }).createIndex('sessionId', 'sessionId'); d.createObjectStore('kv', { keyPath: 'key' });
        };
        q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
      });
      const names = ['members', 'sessions', 'inbody', 'ledger', 'audio', 'kv'], tx = db.transaction(names, 'readwrite');
      ['members', 'sessions', 'inbody', 'ledger'].forEach((n) => (a.rows[n] || []).forEach((r) => tx.objectStore(n).put(r)));
      (a.rows.audio || []).forEach((r) => { const b = new Uint8Array(r.bytes); for (let i = 0; i < b.length; i++) b[i] = (i * 37 + 11) & 255; const x = Object.assign({}, r); delete x.bytes; x.blob = new Blob([b], { type: 'audio/mp4' }); tx.objectStore('audio').put(x); });
      tx.objectStore('kv').put({ key: 'settings', val: a.rows.settings });
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
      db.close();
    }, { u, tok, rows });
    await t.go();
  };
  t.db = (store) => page.evaluate((s) => window.NG.DB.all(s).then((l) => l.map((x) => { const o = Object.assign({}, x); if (o.blob) o.blob = o.blob.size; return o; })), store);

  // ---- 회원·동의 ----
  t.addMember = async (m) => {
    await t.go('#/members'); await page.locator('header [data-act="memberForm"], #mlist > .btn[data-act="memberForm"]').first().click();
    await page.fill('#mf-name', m.name); await page.fill('#mf-pack', String(m.pack || 20));
    for (const k of ['phone', 'goal', 'caution']) if (m[k]) await page.fill('#mf-' + k, m[k]);
    await t.act('memberSave').click();
    await t.wait(() => /^#\/member\//.test(location.hash) && document.querySelector('[data-act="startFor"]'), null, 8000, '회원 화면');
    return page.evaluate(() => decodeURIComponent(location.hash.split('/')[2]));
  };
  // 이 폰에서 다른 계정으로 바꿔 로그인한다. 돌려주는 것 = 앞의 계정
  t.login = async (u) => { const tok = t.server.issue(u); return page.evaluate((a) => { const was = window.NG.Auth.user(); localStorage.setItem('ngpt_auth', JSON.stringify({ u: a.u, token: a.tok.token, exp: a.tok.exp, at: Date.now() })); window.NG.Auth.load(); return was; }, { u, tok }); };
  // 회원 삭제: 대표 계정의 회원 화면에서만 된다. 기록이 있는 회원은 창에 이름을 적고 지운다. see = 창의 글을 받아 볼 함수
  t.wipeMember = async (mid, see) => {
    const name = await page.evaluate((id) => window.NG.M.member(id).name, mid);
    await t.go('#/'); await t.go('#/member/' + encodeURIComponent(mid)); await t.act('delMember').click(); await page.waitForSelector('#sheet-root [data-act="delGo"]'); if (see) await see(await t.text('#sheet-root'));
    if (await page.locator('#dm-name').count()) await page.fill('#dm-name', name);
    await page.locator('#sheet-root [data-act="delGo"]').click(); await t.wait((id) => !window.NG.M.member(id) && /^#\/members/.test(location.hash), mid, 8000, '회원 삭제');
  };
  t.consent = async (mid) => {
    await t.go('#/consent/' + encodeURIComponent(mid));
    await page.waitForSelector('#sign'); await page.locator('#sign').scrollIntoViewIfNeeded();
    const b = await page.locator('#sign').boundingBox();
    await page.mouse.move(b.x + 30, b.y + b.height / 2); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + 30 + i * 25, b.y + b.height / 2 + (i % 2 ? -18 : 18));
    await page.mouse.up();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await t.wait(() => { const x = document.querySelector('#cs-go'); return x && !x.disabled; }, null, 5000, '“동의하고 시작” 단추가 켜짐');
    await page.click('#cs-go');
    await t.wait((id) => { const c = window.NG.M.member(id).consent; return c && c.rec; }, mid, 5000, '동의 저장');
  };

  // ---- 수업 ----
  // 녹음 구간을 10초로(rec.js 가 받는 가장 짧은 값). 앱의 값은 첫 구간 30초, 그 뒤 3분이다.
  t.fastSegments = () => page.evaluate(() => { const R = window.NG.Rec, o = R.start; R.start = function (x) { return o.call(R, Object.assign({}, x, { firstSec: 10, segSec: 10 })); }; });
  t.tapStart = async (mid) => { await t.go('#/member/' + encodeURIComponent(mid)); await t.act('startFor', '[data-id="' + mid + '"]').click(); };
  t.startLesson = async (mid) => {
    await t.tapStart(mid);
    await t.wait(() => /^#\/lesson\//.test(location.hash) && document.querySelector('#recbar'), null, 8000, '수업 화면');
    await t.wait(() => window.NG.Rec.isOn(), null, 10000, '녹음 켜짐');
    return page.evaluate(() => decodeURIComponent(location.hash.split('/')[2]));
  };
  t.segAge = (ms) => t.wait((n) => { const g = window.NG.Rec.segment(); return g && Date.now() - g.at >= n; }, ms, 15000, '지금 구간이 ' + ms + 'ms 를 넘음');
  t.endLesson = async () => {
    await t.act('endLesson').click();
    const go = page.locator('#sheet-root [data-act="endGo"][data-v="deduct"]');
    try { await go.waitFor({ timeout: 2000 }); await go.click(); } catch (e) { }
    await t.wait(() => /^#\/review\//.test(location.hash) && document.querySelector('#ai-card'), null, 15000, '일지 검토 화면');
  };
  t.waitAi = async (sid, want, ms) => {
    await t.wait((id) => { const s = window.NG.M.session(id); return s && /^(ok|fail|empty)$/.test(s.aiState) && s; }, sid, ms || 40000, 'AI 정리가 끝남');
    const s = await t.s(sid);
    t.ok(s.aiState === want, 'AI 정리 상태가 ' + want, s.aiState + ' ' + (s.aiErr || ''));
    return s;
  };
  t.waitPlan = (sid) => t.wait((id) => /^(ok|fail)$/.test(window.NG.M.session(id).planState), sid, 20000, '다음 수업 계획이 끝남');
  t.s = (sid) => page.evaluate((id) => JSON.parse(JSON.stringify(window.NG.M.session(id))), sid);
  t.payload = (sid) => page.evaluate((id) => JSON.parse(JSON.stringify(window.NG.M.reportPayload(window.NG.M.session(id)))), sid);
  t.pack = (mid) => page.evaluate((id) => window.NG.M.pack(id), mid);
  // 화면에 보이는 운동 카드들
  t.cards = () => page.$$eval('#entries .ex', (l) => l.map((e) => ({ name: e.querySelector('.ex-n').textContent.trim(), need: e.classList.contains('need'), ev: Array.from(e.querySelectorAll('.ev')).map((x) => x.textContent).join(' ').replace(/\s+/g, ' ').trim(), ok: !!e.querySelector('[data-act="aiOk"]'), no: !!e.querySelector('[data-act="aiNo"]') })));
  let answerAt = 0;   // 맞음을 누르면 다음 카드의 맞음이 같은 자리로 올라온다. 앱은 0.3초 안에 이어진 누름을 두 번 톡톡 누른 것으로 보고 무시하므로 사람처럼 사이를 둔다
  t.answer = async (name, act) => {
    const c = page.locator('#entries .ex').filter({ has: page.locator('.ex-n', { hasText: new RegExp('^' + name + '$') }) }), b = c.locator('[data-act="' + act + '"]');
    if (!(await b.isVisible())) await c.locator('details[data-ned]').filter({ has: page.locator('[data-act="' + act + '"]') }).locator('> summary').first().click();   // 접힌 줄과 “직접 적기” 안의 단추는 먼저 편다
    await t.sleep(Math.max(0, 400 - (Date.now() - answerAt))); await b.click(); answerAt = Date.now();
  };
  t.field = (f) => page.inputValue('#app [data-inp="sfield"][data-f="' + f + '"]');
  t.recap = async (text) => {
    await page.waitForSelector('#sheet-root #recap-t', { timeout: 6000 });
    await page.fill('#recap-t', text);
    await page.locator('#sheet-root [data-act="recapApply"]').click();
  };
  t.closeSheet = async () => { await page.evaluate(() => window.NG.A.sheetClose()); };
  // 회원이 여는 화면. 새 창에서 연다.
  t.openPage = async (url, waitSel) => {
    const p = await t.ctx.newPage(); await p.goto(url);
    await p.waitForFunction((s) => { const r = document.querySelector(s); return r && r.textContent.trim() && !/여는 중/.test(r.textContent); }, waitSel || '#rp', { timeout: 10000 });
    return p;
  };
  t.openReport = async (payload) => {
    const url = await page.evaluate(async (p) => new URL('report.html', location.href.split('#')[0]).href + '#' + await window.NG.U.packReport(p), payload);
    return t.openPage(url);
  };
  t.aiCalls = (kind) => t.requests('claude').filter((r) => !kind || r.kind === kind);
}

// ---------- 모든 flow 가 끝에 하는 검사 ----------
async function hygiene(t) {
  t.step('공통 검사: 오류·바깥 요청·새면 안 되는 것');
  t.ok(!t.pageErrors.length, '잡히지 않은 오류가 없다', t.pageErrors);
  // 시험이 일부러 만든 서버 오류(t.okNet)로 브라우저가 스스로 남긴 줄만 봐준다
  const badLog = t.consoleAll.filter((c) => c.type === 'error').filter((c) => {
    const p = c.url.replace(t.base + '/__w', '').split('?')[0], m = /^Failed to load resource: (?:the server responded with a status of (\d+)|(net::\S+))/.exec(c.text);
    return !(m && t.okNet.some((o) => p === o[0] && (m[1] ? +m[1] === o[1] : o[1] === 'net')));
  });
  t.ok(!badLog.length, '콘솔 오류가 없다', badLog.map((c) => c.text + ' @ ' + c.url));
  t.ok(!t.blocked.length, '흉내 서버 밖으로 나가려 한 요청이 없다', t.blocked);
  t.ok(!t.server.state.complaints.length, '흉내 서버가 본 잘못된 요청이 없다(허용되지 않은 머리말·칸, schema 어긋남 등)', t.server.state.complaints);

  const all = t.requests(), names = t.secrets.names.concat(t.server.users), keys = [t.cfg.R2_API_KEY, t.cfg.AI_WORKER_KEY].filter((k) => k && String(k).length >= 6).map(String);
  const toks = Array.from(t.server.state.tokens.keys());
  // 한글은 띄어쓰기·문장부호를 빼고 견준다(글이 조금 바뀌어 새어 나가도 잡게)
  const texts = t.secrets.texts.map(squeeze).filter((x) => x.length >= 12);
  const has = (s, list) => list.filter((x) => String(s).indexOf(x) >= 0);
  const hit = (s, w) => { let d = String(s); try { d = decodeURIComponent(d.replace(/\+/g, ' ')); } catch (e) { } const r = []; if (w.names && has(d, names).length) r.push('회원·선생님 이름이나 연락처'); if (w.keys && has(d, keys.concat(toks, t.secrets.priv)).length) r.push('열쇠·토큰·비밀번호'); if (w.texts && has(squeeze(d), texts).length) r.push('받아쓴 글'); return r; };
  const A = { names: 1, keys: 1, texts: 1 }, leaks = [];
  const note = (where, h) => { if (h.length) leaks.push(where + ' 에 ' + h.join(', ')); };
  all.forEach((r) => {
    note(r.method + ' ' + r.path + ' 주소', hit(r.path + r.search, A));
    Object.keys(r.headers).forEach((k) => note(r.path + ' 머리말 ' + k, hit(r.headers[k], A)));
    if (r.route === 'claude') note('/claude(' + (r.kind || '') + ') 본문', hit(r.text, { names: 1, keys: 1 }));
    if (r.route === 'claude' && r.kind === 'plan') note('/claude(plan) 본문', hit(r.text, { texts: 1 }));
    if (r.route === 'object') note(r.path + ' 본문', hit(r.text, { keys: 1, texts: 1 }));
    if (r.route === 'pt-ib' || r.route === 'ver' || r.route === 'pt-words') note(r.path + ' 본문', hit(r.text || '', A));
    if (r.route === 'pt-look') note(r.path + ' 본문', hit(r.text || '', { names: 1, keys: 1 }));   // 받아쓴 글은 그 내용에 서명한 회원의 것만 간다(flow-zzc)
    if (r.route === 'pt-job') note(r.path + ' 본문', hit(r.text || '', { names: 1, keys: 1 }));   // 맡겨 두는 정리도 마찬가지다(flow-zzl)
    if (r.route === 'claude' && r.host !== t.hosts.store && r.headers['x-pt-token']) leaks.push('로그인 토큰이 ' + r.host + ' 로 나감');
  });
  t.server.state.statics.forEach((u) => note('화면 파일 주소', hit(u, A)));
  t.consoleAll.forEach((c) => note('콘솔(' + c.type + ')', hit(c.text, A)));
  const web = await t.page.evaluate(() => { const o = []; [localStorage, sessionStorage].forEach((s) => { for (let i = 0; i < s.length; i++) if (s.key(i) !== 'ngpt_auth') o.push(s.key(i) + '=' + s.getItem(s.key(i))); }); return o; });
  web.forEach((x) => note('브라우저 저장소 ' + x.split('=')[0], hit(x, A)));
  t.ok(!leaks.length, '회원 이름·받아쓴 글·열쇠가 가면 안 되는 곳에 없다(/claude 본문·주소·머리말·콘솔·운동일지)', Array.from(new Set(leaks)));
  // 받아쓰기 안내말은 정해진 한 문장뿐(운동 이름을 보내면 그 이름이 글에 되돌아온다). 낱말 목록을 받는 길에만 이 수업에서 알아낸 짧은 말들이 그 자리에 간다(hint=1)
  const neutral = await t.page.evaluate(() => window.NG.L.STT_NEUTRAL), dig = await t.page.evaluate(() => window.NG.L.exList().map((e) => e.n).filter((n) => /\d/.test(n)));   // 숫자가 든 말은 목록에 있는 운동 이름("4포인트 로테이션")뿐이어야 한다
  const badHint = t.requests('stt').filter((r) => r.size && (r.hint ? r.hint.length > 40 || r.hint.some((x) => x.length > 30 || (/\d/.test(x) && dig.indexOf(x) < 0)) : r.prompt !== (r.cmp ? undefined : neutral))).map((r) => String(r.prompt));   // 비교 요청은 안내말을 아예 보내지 않는다
  t.ok(!badHint.length, '/stt 안내말(X-STT-Prompt)은 중립 문장 하나뿐이다', badHint);
}

function flow(name, title, opt, fn) {
  const T0 = Date.now(), pw = getPlaywright();
  console.log('== ' + name + ' · ' + title);
  if (!pw) { console.log('SKIP ' + name + ': Playwright 가 설치되어 있지 않아 건너뜁니다(npm i -g playwright 뒤 npx playwright install chromium).'); process.exit(0); }
  (async () => {
    let t = null, timer = null;
    try {
      t = await open(name, opt || {}, pw);
      const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error(LIMIT_MS / 1000 + '초 안에 끝나지 않았습니다')), LIMIT_MS); });
      await Promise.race([(async () => { await fn(t); await hygiene(t); })(), limit]);
    } catch (e) {
      if (!t && /Executable doesn't exist/.test(String(e))) { console.log('SKIP ' + name + ': Playwright 는 있지만 브라우저(Chromium)가 없어 건너뜁니다(npx playwright install chromium).'); process.exit(0); }
      if (t) t.failed++;
      console.log('  FAIL 멈춤: ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n         '));
      if (t) {
        console.log('         사진: ' + await t.shot('failure'));
        try { console.log('         화면: ' + (await t.page.evaluate(() => location.hash + ' | 창: ' + (document.querySelector('#sheet-root') || {}).textContent)).replace(/\s+/g, ' ').slice(0, 400)); } catch (x) { }
        try { console.log('         수업: ' + JSON.stringify(await t.page.evaluate(() => window.NG.S.sessions.map((s) => ({ st: s.status, ai: s.aiState, err: s.aiErr, try: s.aiTry, plan: s.planState, perr: s.planErr, seq: s.seq, ok: s.sttOk, tx: (s.tx || []).length, entries: (s.entries || []).map((x) => x.name + (x.need ? '?' : '')) }))))); } catch (x) { }
        console.log('         서버: ' + JSON.stringify(t.requests().slice(-14).map((r) => [r.t, r.route, r.kind || r.method, r.json && r.json.model || r.search, r.status, r.note || ''])));
        if (t.pageErrors.length) console.log('         오류: ' + t.pageErrors.slice(0, 3).join('\n         '));
        if (t.server.state.complaints.length) console.log('         서버가 본 잘못: ' + t.server.state.complaints.slice(0, 5).join(' | '));
      }
    } finally {
      clearTimeout(timer);
      if (t) { try { await t.browser.close(); } catch (e) { } try { await t.server.close(); } catch (e) { } }
    }
    const bad = !t || t.failed;
    console.log((bad ? 'FAILED ' : 'PASSED ') + name + ' · ' + (t ? t.total + ' checks, ' + t.failed + ' failed' : '시작하지 못함') + ' · ' + ((Date.now() - T0) / 1000).toFixed(1) + 's' + (t ? ' · ' + t.out : ''));
    process.exit(bad ? 1 : 0);
  })();
}
module.exports = { flow, ROOT, squeeze };
