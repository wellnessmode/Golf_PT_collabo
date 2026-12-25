#!/usr/bin/env node
/* PT 수업일지 — keep.js(설치형 앱: 폰이 웹 저장소를 지웠을 때 되살릴 사본) 검사.   node tests/pt/keep.test.js
 *  시계·저장소·localStorage·폰의 파일을 모두 흉내 낸다. 앱은 아무 때나 꺼지고(적던 것은 끊긴다), 폰은 아무 때나 저장소를 지운다.
 *  1) 정해 둔 상황  2) 무작위 순서: 적기·고치기·지우기·동의 거두기·주소 끄기·수업·가져오기·합치기·폰 꽉 참·사본 읽기 실패·꺼짐·지워짐
 *     KEEP_RUNS=횟수  KEEP_FROM=처음 씨앗  KEEP_SEED=씨앗(그 하나만)  KEEP_LOG=1(한 일을 모두 적는다) */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const SRC = fs.readFileSync(process.env.KEEP_JS || path.join(__dirname, '../../pt/js/keep.js'), 'utf8');
const T0 = 1798000000000, SEC = 1000, MIN = 60000, clone = (x) => JSON.parse(JSON.stringify(x));
const TABLES = ['members', 'sessions', 'inbody', 'ledger'];
class FBlob { constructor(p) { this.s = p.map((x) => (x && x.s != null ? x.s : String(x))).join(''); } get size() { return Buffer.byteLength(this.s); } text() { return Promise.resolve(this.s); } }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* 폰 하나. 앱은 kill() 로 꺼지고 open() 으로 다시 켜진다. 꺼지면 그 앱이 맡겨 둔 타이머와 아직 저장소에 닿지 않은 쓰기는 사라진다. */
class World {
  constructor(seed) {
    this.r = rng(seed || 1); this.t = T0; this.skew = 0; this.timers = []; this.no = 0; this.app = 0;
    this.db = null; this.disk = {}; this.files = {}; this.log = []; this.keepErr = ''; this.keptErr = {}; this.writeErr = false; this.unknown = false; this.lat = 20; this.lsAt = 0; this.calls = 0;
    this.newDb();
  }
  newDb() { this.db = { kv: new Map(), members: new Map(), sessions: new Map(), inbody: new Map(), ledger: new Map(), audio: new Map() }; }
  now() { return this.t + this.skew; }
  timer(f, ms, app) { const id = ++this.no; this.timers.push({ id, at: this.t + Math.max(0, ms || 0), f, app }); return id; }
  untimer(id) { this.timers = this.timers.filter((x) => x.id !== id); }
  // 시간을 보낸다. 타이머 하나를 부를 때마다 이어지는 일(프로미스)이 다 끝나기를 기다린다
  async run(ms) {
    const end = this.t + ms; await tick();
    for (;;) {
      let n = null; for (const x of this.timers) if (x.at <= end && (!n || x.at < n.at || (x.at === n.at && x.id < n.id))) n = x;
      if (!n) break; this.timers.splice(this.timers.indexOf(n), 1); this.t = Math.max(this.t, n.at); n.f(); await tick();
    }
    this.t = end;
  }
  // 폰이나 저장소에 부탁한 일: 얼마 뒤에 이뤄지고(eff), 조금 더 뒤에 답이 온다. 사이에 앱이 꺼지면 이뤄졌지만 답은 받지 못한다
  io(eff, ms) { const app = this.app, d = (ms || this.lat) * this.r(); return new Promise((ok, no) => { this.timer(() => { let v, e = null; try { v = eff(); } catch (x) { e = x; } this.timer(() => (e ? no(e) : ok(v)), d / 2, app); }, d, app); }); }
  wipe() { this.newDb(); this.wiped = this.t; }
  kill() { this.app++; const a = this.app; this.timers = this.timers.filter((x) => x.app === 'phone' || x.app === a); this.A = null; this.ls = null; }
  async open(o) { this.A = new App(this, o); return this.A.start(); }
  file(name) { return this.files[name] ? JSON.parse(this.files[name].s) : null; }
  // 사본에 지금 무엇이 있는가(keep.js 와 따로, 가장 단순한 방법으로 읽는다)
  copy() {
    const d = this.file('data'), m = this.file('more'), out = {}; if (!d && !m) return null;
    [d, m && (!d || m.n > d.n) ? m : null].forEach((x) => { if (x) TABLES.forEach((s) => { ((x.del || {})[s] || []).forEach((id) => { delete out[s + ' ' + id]; }); (x.put[s] || []).forEach((r) => { out[s + ' ' + r.id] = r; }); }); });
    return out;
  }
}
const tick = () => new Promise((r) => setImmediate(r));

/* 앱: db.js · store.js · app.js 가 keep.js 를 쓰는 방식 그대로를 줄여 놓은 것 */
class App {
  constructor(w, o) {
    this.w = w; this.id = w.app; this.o = o || {}; this.S = { members: [], sessions: [], inbody: [], ledger: [] }; this.set = null; this.q = Promise.resolve(); this.todo = new Map(); this.said = []; this.shown = 0; this.loads = 0; this.lost = [];
    const app = this, id = this.id, my = {}, win = { document: { visibilityState: 'visible' } }; this.win = win;
    // localStorage: 이 창에는 바로 보이고, 폰에는 얼마 뒤에 적힌다
    w.ls = Object.assign({}, w.disk); this.lsDue = false;
    const ls = { getItem: (k) => (k in w.ls ? w.ls[k] : null), setItem: (k, v) => { w.ls[k] = v; if (!app.lsDue) { app.lsDue = true; w.timer(() => { app.lsDue = false; w.disk = Object.assign({}, w.ls); w.lsAt = w.t; }, app.o.lsLag != null ? app.o.lsLag : 5000 + 40000 * w.r(), id); } }, removeItem: (k) => { delete w.ls[k]; } };
    new Function('window', 'setTimeout', 'clearTimeout', 'Blob', SRC)(win, (f, ms) => w.timer(f, ms, id), (x) => w.untimer(x), FBlob);
    this.DB = {
      onData: null,
      all: (s) => w.io(() => Array.from(w.db[s].values()).map(clone)), get: (s, k) => w.io(() => { const r = w.db[s].get(k); return r ? clone(r) : undefined; }), keys: (s) => w.io(() => Array.from(w.db[s].keys())),
      kvGet: (k) => app.after(() => { const r = w.db.kv.get(k); return r ? clone(r.val) : undefined; }), kvSet: (k, v) => app.DB.put('kv', { key: k, val: v }),
      put: (s, r) => { app.hook([[s, s === 'kv' ? r.key : r.id, false, r]]); const c = clone(r); return app.write(s, s === 'kv' ? r.key : r.id, () => w.db[s].set(s === 'kv' ? r.key : r.id, c), r); },
      del: (s, k) => { app.hook([[s, k, true, undefined]]); return app.write(s, k, () => w.db[s].delete(k), null); },
      fill: (s, l) => { const c = l.map(clone); return app.after(() => { if (w.writeErr) throw new Error('full'); c.forEach((r) => w.db[s].set(s === 'kv' ? r.key : r.id, r)); }); }
    };
    const phone = {
      keep: (n, b) => { w.calls++; return w.io(() => { if (w.unknown) throw new Error('unknown'); if (w.keepErr) throw new Error(w.keepErr); if (b.size) w.files[n] = { s: b.s, at: w.t }; else delete w.files[n]; }, 200); },
      kept: (n) => w.io(() => { if (w.unknown) throw new Error('unknown'); if (w.keptErr[n]) { if (w.keptErr[n] > 0) w.keptErr[n]--; throw new Error('read'); } return w.files[n] ? { at: w.files[n].at, blob: new FBlob([w.files[n].s]) } : null; }, 100)
    };
    this.K = win.NG.Keep.make({ phone, db: this.DB, ls, mem: () => app.S, set: () => app.set, load: () => app.load(), can: () => app.ready && !app.stop, live: () => app.S.sessions.some((s) => s.live), say: (n, a) => app.said.push([n, a]),
      lost: async (open) => { app.lost.push(open); if (app.o.lost instanceof Error) throw app.o.lost; return app.o.lost || {}; }, show: () => { app.shown++; }, uid: () => 'k' + (++w.no), now: () => w.now(), tm: this.o.tm });
  }
  hook(l) { if (this.DB.onData) this.DB.onData(l); }
  after(eff) { const p = this.q.then(() => this.w.io(eff)); this.q = p.then(null, () => { }); return p; }      // 저장소의 일은 부탁한 차례대로 이뤄진다
  write(s, k, eff, live) {
    const id = s + ' ' + k, w = this.w, n = ++w.no; this.newest = this.newest || {}; this.newest[id] = n; this.todo.delete(id);
    return this.after(() => { if (w.writeErr) throw new Error('full'); eff(); }).then(null, (e) => { if (this.newest[id] === n) this.todo.set(id, Object.assign(() => { if (this.newest[id] === n) { if (live) w.db[s].set(k, clone(live)); else w.db[s].delete(k); } }, { s, k, live })); throw e; });
  }
  async load() {
    const kv = await this.DB.kvGet('settings'), l = [];
    for (const s of TABLES) { let x = await this.DB.all(s); this.todo.forEach((f) => { if (f.s === s) { x = x.filter((r) => r.id !== f.k); if (f.live) x.push(f.live); } }); l.push(x); }   // 아직 저장하지 못한 것까지(DB.fresh)
    TABLES.forEach((s, i) => { this.S[s] = l[i]; }); this.set = kv || { v: 0 }; this.loads++; this.ready = true;
  }
  async start() {
    const w = this.w, id = this.id; this.DB.onData = this.K.note; let ok = null, err = null;
    (async () => { await this.K.open(); await this.load(); return this.K.boot(); })().then((x) => { ok = x; }, (e) => { err = e; });
    for (let i = 0; i < 4000 && ok === null && !err && w.app === id; i++) await w.run(10);
    if (w.app !== id) return null; if (err) throw err; assert.notStrictEqual(ok, null, '앱이 끝내 열리지 않았다'); this.up = ok;
    if (ok) { const every = (f, ms) => { const go = () => { f(); w.timer(go, ms, id); }; w.timer(go, ms, id); }; every(() => { this.K.watch(); this.K.tick(); }, 30000); every(() => { if (!w.writeErr) this.todo.forEach((f, k) => this.after(f).then(() => { if (this.todo.get(k) === f) this.todo.delete(k); })); }, 5000); }
    return ok;
  }
  // --- 앱이 하는 일 ---
  put(s, r) { if (!this.S[s].includes(r)) this.S[s].push(r); this.DB.put(s, r).catch(() => { }); return r; }
  del(s, id) { this.DB.del(s, id).catch(() => { }); this.S[s] = this.S[s].filter((x) => x.id !== id); }
  delMember(id) { ['sessions', 'inbody', 'ledger'].forEach((s) => this.S[s].filter((x) => x.memberId === id).forEach((x) => this.DB.del(s, x.id).catch(() => { }))); ['sessions', 'inbody', 'ledger'].forEach((s) => { this.S[s] = this.S[s].filter((x) => x.memberId !== id); }); this.S.members = this.S.members.filter((m) => m.id !== id); this.DB.del('members', id).catch(() => { }); }
  setting(v) { this.set = Object.assign({}, this.set, v); this.DB.kvSet('settings', this.set).catch(() => { }); }
  async replace(data) {   // 백업 가져오기
    await this.K.hold();
    try { await this.after(() => { if (this.w.writeErr) throw new Error('full'); const keep = ['kpT', 'kpId', 'kpQ', 'crm'].map((k) => this.w.db.kv.get(k)).filter(Boolean); TABLES.forEach((s) => { this.w.db[s] = new Map(data[s].map((r) => [r.id, clone(r)])); }); this.w.db.kv = new Map(keep.concat([{ key: 'settings', val: data.set }]).map((r) => [r.key, r])); }); }
    catch (e) { await this.K.free(); return false; }
    this.hook(null); this.todo.clear(); this.newest = {}; await this.load(); return this.free();
  }
  // 다 바꾼 뒤에 푼다. 그 사이에 지워졌으면 app.js 는 앱을 다시 연다
  async free() { if (await this.K.free(true)) return true; this.w.reopen = true; return true; }
  async merge(put, del) {   // 백업 합치기
    await this.K.hold(); const l = [];
    try { await this.after(() => { if (this.w.writeErr) throw new Error('full'); del.forEach((k) => this.w.db.ledger.delete(k)); Object.keys(put).forEach((s) => put[s].forEach((r) => this.w.db[s].set(r.id, clone(r)))); }); }
    catch (e) { await this.K.free(); return false; }
    del.map((k) => 'ledger ' + k).concat([].concat(...Object.keys(put).map((s) => put[s].map((r) => s + ' ' + r.id)))).forEach((id) => { this.todo.delete(id); delete this.newest[id]; });
    del.forEach((k) => l.push(['ledger', k, true])); Object.keys(put).forEach((s) => put[s].forEach((r) => l.push([s, r.id, false, r]))); this.hook(l); await this.load(); return this.free();
  }
}
// 앱이 꺼질 수 있는 동안의 일을 시간과 함께 돌린다
async function during(w, p, max) { let done = false, v, e; p.then((x) => { done = true; v = x; }, (x) => { done = true; e = x; }); const id = w.app; for (let i = 0; i < (max || 2000) && !done && w.app === id; i++) await w.run(10); if (e) throw e; return v; }
const ids = (w, s) => w.A.S[s].map((r) => r.id).sort();
const rowOf = (w, s, id) => w.A.S[s].find((r) => r.id === id);
const mem = (id, x) => Object.assign({ id, name: id, consent: { at: 1 }, rid: 'r_' + id }, x), ses = (id, m, x) => Object.assign({ id, memberId: m, tx: [], v: 1 }, x), led = (id, m, x) => Object.assign({ id, memberId: m, qty: 10 }, x);
async function fresh(seed, o) { const w = new World(seed); assert.strictEqual(await w.open(o), true); w.A.setting({ v: 1, onboarded: true }); return w; }
async function again(w, wipe, o) { w.kill(); if (wipe) w.wipe(); return w.open(o); }

const tests = [];
const test = (name, f) => tests.push([name, f]);

test('처음 켠 앱: 쓰기 시작한 뒤에 사본을 만들고, 바뀐 것이 없으면 다시 만들지 않는다', async () => {
  const w = new World(1); assert.strictEqual(await w.open(), true); assert.deepStrictEqual(w.A.said, []); await w.run(5 * MIN); assert.strictEqual(w.calls, 0, '빈 앱은 사본을 두지 않는다'); assert.strictEqual(w.A.K.at(), 0);
  w.A.setting({ v: 1, onboarded: true }); w.A.put('members', mem('m1')); w.A.put('ledger', led('l1', 'm1')); await w.run(6 * SEC); assert.ok(w.file('data') && w.file('more')); assert.deepStrictEqual(Object.keys(w.copy()).sort(), ['ledger l1', 'members m1']);
  const n = w.calls; await w.run(60 * MIN); assert.strictEqual(w.calls, n); assert.ok(w.A.K.at() > 0); assert.strictEqual(w.A.K.was(), null);
});
test('꺼진 사이에 지워졌다: 회원·수업·설정·연결 값이 모두 돌아오고 수를 알린다. 두 번 되살리지 않는다', async () => {
  const w = await fresh(2); w.A.put('members', mem('m1')); w.A.put('members', mem('m2')); w.A.put('sessions', ses('s1', 'm1')); w.A.put('inbody', { id: 'i1', memberId: 'm1' }); w.A.DB.kvSet('crm', { url: 'x' }); w.A.DB.kvSet('budget', { n: 3 }); await w.run(30 * SEC);
  assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), ids(w, 'sessions'), ids(w, 'inbody'), w.A.set.v], [['m1', 'm2'], ['s1'], ['i1'], 1]);
  assert.deepStrictEqual([w.db.kv.get('crm').val, w.db.kv.get('budget').val], [{ url: 'x' }, { n: 3 }]); const k = w.A.K.was(); assert.deepStrictEqual([k.m, k.s, k.lm, k.ls, k.bad], [2, 1, 0, 0, 0]); assert.ok(k.at > 0 && w.A.said.length > 2); assert.deepStrictEqual(w.A.lost, [false]);
  w.A.K.seen(); await w.run(MIN); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual([w.A.K.was(), w.A.loads, w.A.said], [null, 1, []]);
});
test('새 회원·지운 회원은 3초쯤 뒤에, 하고 있는 수업의 글은 20초쯤 안에 사본에 든다. 앞의 수업과 다른 회원도 함께 있다', async () => {
  const w = await fresh(3); w.A.put('members', mem('m1')); w.A.put('sessions', ses('s1', 'm1')); await w.run(20 * MIN);
  const s2 = w.A.put('sessions', ses('s2', 'm1', { live: true })); s2.tx.push('a'); w.A.put('members', mem('m2')); await w.run(5 * SEC); let c = w.copy(); assert.ok(c['sessions s1'] && c['sessions s2'] && c['members m2'], '수업 중에도 다른 자료가 사본에 있다');
  const d0 = w.file('data').n; for (let i = 0; i < 40; i++) { s2.tx.push('t' + i); w.A.put('sessions', s2); await w.run(7 * SEC); c = w.copy(); assert.ok(s2.tx.length - c['sessions s2'].tx.length <= 4, i + ': ' + c['sessions s2'].tx.length + ' / ' + s2.tx.length); }
  assert.strictEqual(w.file('data').n, d0, '수업 중에는 모두 다시 뜨지 않는다'); w.A.delMember('m2'); await w.run(4 * SEC); assert.ok(!w.copy()['members m2']); await w.run(3 * MIN); assert.strictEqual(w.file('data').n, d0, '회원을 지웠어도 수업이 끝난 뒤에 다시 뜬다');
  delete s2.live; w.A.put('sessions', s2); await w.run(2 * MIN); assert.ok(!w.files.data.s.includes('"m2"') && !w.files.more.s.includes('"name":"m2"'), '수업이 끝나면 지운 회원의 글이 어느 파일에도 없다'); assert.ok(w.file('data').n > d0);
});
test('지워진 것을 아직 모르고, 저장도 되지 않는다: 좋은 사본을 빈 자료로 덮지 않는다', async () => {
  const w = await fresh(4); for (let i = 0; i < 5; i++) w.A.put('members', mem('m' + i)); await w.run(20 * MIN); w.wipe(); w.writeErr = true;
  w.A.put('members', mem('m9')); await w.run(15 * MIN); assert.strictEqual(Object.keys(w.copy()).length, 6); w.writeErr = false; await w.run(MIN); assert.strictEqual(w.db.members.size, 6, '저장이 되면 모두 다시 들어간다'); assert.strictEqual(w.A.K.was(), null);
});
test('폰이 꽉 차 사본을 두지 못하는 동안 지운 회원·거둔 동의·끈 주소는 되살아나지 않는다', async () => {
  const w = await fresh(5); ['m1', 'm2', 'm3', 'm4'].forEach((m) => { w.A.put('members', mem(m)); w.A.put('sessions', ses('s' + m, m)); }); await w.run(MIN); w.keepErr = 'disk';
  w.A.delMember('m1'); const m2 = rowOf(w, 'members', 'm2'); m2.consentWas = m2.consent; m2.consent = null; w.A.put('members', m2); const m3 = rowOf(w, 'members', 'm3'); delete m3.rid; w.A.put('members', m3); await w.run(3 * MIN);
  assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), ids(w, 'sessions')], [['m2', 'm3', 'm4'], ['sm2', 'sm3', 'sm4']]);
  assert.deepStrictEqual([rowOf(w, 'members', 'm2').consent, !!rowOf(w, 'members', 'm2').consentWas, rowOf(w, 'members', 'm3').rid, !!rowOf(w, 'members', 'm3').consent, rowOf(w, 'members', 'm4').rid], [null, true, undefined, true, 'r_m4']);
  w.keepErr = ''; await w.run(15 * MIN); const c = w.copy(); assert.ok(!c['members m1'] && !c['sessions sm1'] && c['members m2'].consent === null && !c['members m3'].rid);
});
test('사본을 두지 못하다가 다시 되면 이어서 둔다(기다리는 간격은 길어도 10분)', async () => {
  const w = await fresh(6); w.keepErr = 'disk'; w.A.put('members', mem('m1')); await w.run(3 * 60 * MIN); assert.ok(w.calls < 40, w.calls); w.keepErr = ''; await w.run(11 * MIN); assert.ok(w.copy()['members m1']);
  w.keepErr = 'disk'; w.A.put('members', mem('m2')); await w.run(3 * MIN); assert.ok(!w.copy()['members m2']); w.keepErr = ''; await w.run(11 * MIN); assert.ok(w.copy()['members m2'], '그 뒤에 바뀐 것이 없어도 다시 해 본다');
});
test('모두 다시 뜨는 일이 되지 않아도 바뀐 것은 따로 둔다', async () => {
  const w = await fresh(7); w.A.put('members', mem('m1')); await w.run(MIN); const keep = w.io.bind(w); w.A.K._kp().full = 1; w.A.K._kp().dAt = 1; const n = w.file('data').n;
  w.io = (eff, ms) => keep(ms === 200 ? () => { const d = w.files.data; eff(); if (w.files.data !== d) { w.files.data = d; throw new Error('disk'); } } : eff, ms); w.A.put('members', mem('m2')); await w.run(MIN); assert.strictEqual(w.file('data').n, n); assert.ok(w.copy()['members m2']);
});
test('되살리다 꺼졌다: 다음에 켤 때 남은 줄부터 이어서 넣는다. 그 사이 차감 줄 없는 수업이 저장소에 있지 않다', async () => {
  const w = await fresh(8); w.A.put('members', mem('m1')); for (let i = 0; i < 2300; i++) { w.A.S.sessions.push(ses('s' + i, 'm1')); w.A.S.ledger.push(led('use_s' + i, 'm1')); w.db.sessions.set('s' + i, ses('s' + i, 'm1')); w.db.ledger.set('use_s' + i, led('use_s' + i, 'm1')); } w.A.hook([['sessions', 's0', false, rowOf(w, 'sessions', 's0')]]); await w.run(MIN);
  w.kill(); w.wipe(); w.A = new App(w); const p = w.A.start(); let stops = 0;
  for (let i = 0; i < 400 && w.A.up == null; i++) { await w.run(60); if (w.db.sessions.size > 0 && stops < 3) { for (const s of w.db.sessions.keys()) assert.ok(w.db.ledger.has('use_' + s)); assert.ok(!w.db.kv.has('kpId')); stops++; w.kill(); w.A = new App(w); w.A.start(); } }
  await p; for (let i = 0; i < 400 && w.A.up == null; i++) await w.run(100); assert.strictEqual(stops, 3); assert.deepStrictEqual([w.A.S.sessions.length, w.A.S.ledger.length, w.A.S.members.length], [2300, 2300, 1]); assert.ok(w.db.kv.has('kpId')); assert.deepStrictEqual(w.A.said[w.A.said.length - 1][0], w.A.said[w.A.said.length - 1][1]);
});
test('지워진 뒤에 적은 줄이 사본보다 새것이다', async () => {
  const w = await fresh(9); const s = w.A.put('sessions', ses('s1', 'm1')); w.A.put('members', mem('m1')); await w.run(50 * SEC); w.wipe(); s.v = 2; w.A.put('sessions', s); await w.run(500); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual([rowOf(w, 'sessions', 's1').v, ids(w, 'members')], [2, ['m1']]);
});
test('앱을 켜 둔 동안 지워졌다: 30초 안에 다시 넣는다. 그 사이에 지운 줄은 넣지 않고, 녹음을 챙기고, 잃은 것이 없으면 말하지 않는다', async () => {
  const w = await fresh(10); ['m1', 'm2', 'm3'].forEach((m) => w.A.put('members', mem(m))); w.A.DB.kvSet('crm', { url: 'x' }); await w.run(MIN); w.wipe(); w.A.delMember('m2'); await w.run(32 * SEC);
  assert.deepStrictEqual([Array.from(w.db.members.keys()).sort(), w.db.kv.get('settings').val.v, w.db.kv.get('crm').val, w.A.lost, w.A.K.was(), w.A.shown], [['m1', 'm3'], 1, { url: 'x' }, [true], null, 1]);
  w.A.o.lost = { seg: 2, ph: 1 }; w.wipe(); await w.run(32 * SEC); w.wipe(); await w.run(32 * SEC); const k = w.A.K.was(); assert.deepStrictEqual([k.at, k.open, k.seg, k.ph], [0, 1, 4, 2]);
});
test('켜자마자 지워져 연결 값을 아직 읽지 못했다: 사본에서 가져오고, 그것도 못 읽으면 표식을 적지 않고 다음에 다시 한다', async () => {
  const w = await fresh(11); w.A.put('members', mem('m1')); w.A.DB.kvSet('crm', { url: 'x' }); await w.run(MIN); assert.strictEqual(await again(w, false), true); w.wipe(); w.keptErr = { data: 1, more: 4 }; await w.run(33 * SEC); assert.ok(!w.db.kv.has('kpId')); await w.run(92 * SEC);
  assert.ok(w.db.kv.has('kpId')); assert.deepStrictEqual([w.db.kv.get('crm').val, Array.from(w.db.members.keys())], [{ url: 'x' }, ['m1']]);
  assert.strictEqual(await again(w, false), true); w.wipe(); w.files.more = { s: '{', at: 0 }; await w.run(3 * MIN); assert.ok(w.db.kv.has('kpId') && w.db.kv.get('crm') && w.file('more').put.members.length + w.file('data').put.members.length > 0, 'more 가 아주 깨졌으면 세 번째에는 data 의 값으로 채우고 more 를 새로 둔다');
});
test('사본을 읽지 못한다: 빈 자료로 시작하지 않고 사본도 그대로 둔다. 다시 켜면 되살아난다', async () => {
  const w = await fresh(12); w.A.put('members', mem('m1')); await w.run(MIN); const f = clone(w.files); w.keptErr = { data: -1 }; assert.strictEqual(await again(w, true), false); await w.run(20 * MIN); assert.deepStrictEqual(clone(w.files), f); assert.strictEqual(await again(w, false), false); w.keptErr = {}; assert.strictEqual(await again(w, false), true); assert.deepStrictEqual(ids(w, 'members'), ['m1']);
});
test('바뀐 것만 둔 사본이 깨졌다: 모든 자료의 사본으로 되살리고 그렇게 말한다. 둘 다 못 읽으면 막는다', async () => {
  const w = await fresh(13); w.A.put('members', mem('m1')); await w.run(MIN); w.A.put('members', mem('m2')); await w.run(MIN); w.files.more.s = w.files.more.s.slice(0, 40); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), w.A.K.was().bad, w.A.K.was().lm], [['m1'], 1, 1]);
  await w.run(MIN); w.files.data.s = '{'; w.files.more.s = '{'; assert.strictEqual(await again(w, true), false);
});
test('사본 없이 시작: 읽을 수 있게 됐으면 지우지 않는다. 끝내 못 읽으면 사본을 지우고, 그 뒤로 되살리지 않는다', async () => {
  const w = await fresh(14); w.A.put('members', mem('m1')); await w.run(MIN); w.keptErr = { data: -1 }; assert.strictEqual(await again(w, true), false); w.keptErr = {}; assert.strictEqual(await during(w, w.A.K.skip()), false); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual(ids(w, 'members'), ['m1']);
  await w.run(MIN); w.keptErr = { data: -1 }; assert.strictEqual(await again(w, true), false); w.keepErr = 'err'; assert.strictEqual(await during(w, w.A.K.skip()), true); w.keepErr = ''; w.keptErr = {}; await w.run(MIN); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual([ids(w, 'members'), w.A.K.was()], [[], null]);
  assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(ids(w, 'members'), [], '지우지 못한 옛 파일도 쓰지 않는다'); w.A.setting({ v: 5, onboarded: true }); w.A.put('members', mem('m7')); await w.run(MIN); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(ids(w, 'members'), ['m7']);
});
test('백업 가져오기: 앞의 자료는 되살아나지 않는다. 되지 않았으면 앞의 사본을 그대로 쓰고, 도중에 꺼졌으면 모두 다시 뜬다', async () => {
  const w = await fresh(15), data = () => ({ members: [mem('x1')], sessions: [], inbody: [], ledger: [], set: { v: 7, onboarded: true } }); w.A.put('members', mem('m1')); w.A.DB.kvSet('crm', { url: 'x' }); await w.run(MIN);
  w.writeErr = true; assert.strictEqual(await during(w, w.A.replace(data())), false); w.writeErr = false; assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(ids(w, 'members'), ['m1']); await w.run(MIN);
  assert.strictEqual(await during(w, w.A.replace(data())), true); await w.run(5 * SEC); assert.deepStrictEqual([Object.keys(w.copy()), w.file('data').kv.map((r) => r.key).sort(), w.file('data').kv.find((r) => r.key === 'settings').val.v], [['members x1'], ['crm', 'settings'], 7]); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), w.A.set.v], [['x1'], 7]);
  await w.run(MIN); const n = w.file('data').n; w.A.K.hold(); await w.run(100); w.db.members = new Map([['y1', mem('y1')]]); assert.strictEqual(await again(w, false), true); await w.run(8 * SEC); assert.ok(w.file('data').n > n); assert.deepStrictEqual(Object.keys(w.copy()), ['members y1']);
});
test('백업 합치기: 합친 줄과 지운 줄이 사본에 든다', async () => {
  const w = await fresh(16); w.A.put('members', mem('m1')); w.A.put('ledger', led('l1', 'm1')); await w.run(MIN); assert.strictEqual(await during(w, w.A.merge({ members: [mem('m1', { name: '새 이름' }), mem('m5')], ledger: [led('l2', 'm5')] }, ['l1'])), true); await w.run(5 * SEC);
  const c = w.copy(); assert.deepStrictEqual([Object.keys(c).sort(), c['members m1'].name], [['ledger l2', 'members m1', 'members m5'], '새 이름']); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'ledger'), rowOf(w, 'members', 'm1').name], [['l2'], '새 이름']);
});
test('적자마자 꺼졌고 localStorage 에는 남지 않았다: 그 줄도 다음 사본에 든다', async () => {
  const w = await fresh(17, { lsLag: 10 * MIN }); w.A.put('members', mem('m1')); await w.run(11 * MIN); w.A.put('members', mem('m2')); await w.run(300); assert.strictEqual(await again(w, false, { lsLag: 10 * MIN }), true); w.A.put('members', mem('m3')); await w.run(5 * SEC); assert.ok(w.copy()['members m2']); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(ids(w, 'members'), ['m1', 'm2', 'm3']);
});
test('localStorage 의 것이 더 옛것이다: 그 뒤에 다시 받은 동의는 지우지 않는다', async () => {
  for (const full of [false, true]) {   // 동의를 거둔 것까지만 localStorage 에 남았고, 다시 받은 것은 사본에만 있다
    const w = await fresh(18, { lsLag: 0 }); const m = w.A.put('members', mem('m1')); await w.run(MIN); m.consent = null; w.A.put('members', m); await w.run(MIN); assert.ok(/"members m1":5/.test(w.disk.ngpt_keep)); w.kill(); assert.strictEqual(await w.open({ lsLag: 30 * MIN }), true); const m1 = rowOf(w, 'members', 'm1'); assert.ok(!m1.consent); m1.consent = { at: 2 }; w.A.put('members', m1); if (full) { w.A.K._kp().full = 2; } await w.run(10 * SEC);
    assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(rowOf(w, 'members', 'm1').consent, { at: 2 }, full ? 'data' : 'more');
  }
});
test('사본을 모르는 폰의 앱: 사본 없이 쓰고, 다음에 켤 때도 막지 않는다', async () => {
  const w = new World(19); w.unknown = true; assert.strictEqual(await w.open(), true); w.A.setting({ v: 1, onboarded: true }); w.A.put('members', mem('m1')); await w.run(5 * MIN); assert.strictEqual(w.calls, 0); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual([ids(w, 'members'), w.A.K.was()], [['m1'], null]);
  w.unknown = false; await w.run(5 * MIN); assert.strictEqual(await again(w, false), true); await w.run(10 * SEC); assert.ok(w.copy()['members m1'], '앱을 새로 깔아 사본을 둘 수 있게 되면 둔다');
});
test('표식을 읽지 못했다: 자료가 있으면 그대로 열고, 이번에는 사본을 만들지 않는다. 다음에 켤 때 모두 다시 뜬다', async () => {
  const w = await fresh(20); w.A.put('members', mem('m1')); await w.run(MIN); w.kill(); w.A = new App(w); const g = w.A.DB.kvGet; w.A.DB.kvGet = (k) => (/^kp/.test(k) ? Promise.reject(new Error('read')) : g(k)); assert.strictEqual(await w.A.start(), true); const n = w.calls; w.A.put('members', mem('m2')); await w.run(5 * MIN); assert.strictEqual(w.calls, n);
  const d = w.file('data').n; assert.strictEqual(await again(w, false), true); await w.run(10 * SEC); assert.ok(w.file('data').n > d && w.copy()['members m2']);
});
test('폰의 시계를 되돌려도 사본을 이어서 두고, 나중 것이 이긴다', async () => {
  const w = await fresh(21); w.A.put('members', mem('m1')); await w.run(MIN); w.skew = -26 * 60 * MIN; const m = rowOf(w, 'members', 'm1'); m.name = '고침'; w.A.put('members', m); await w.run(35 * SEC); assert.strictEqual(w.copy()['members m1'].name, '고침'); w.A.put('members', mem('m2')); await w.run(5 * SEC); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), rowOf(w, 'members', 'm1').name], [['m1', 'm2'], '고침']);
  w.keepErr = 'disk'; w.A.put('members', mem('m3')); await w.run(MIN); w.skew -= 24 * 60 * MIN; w.keepErr = ''; await w.run(11 * MIN); assert.ok(w.copy()['members m3'], '되지 않아 미뤄 둔 때도 새 시계로 다시 정한다');
});
test('나가는 참에는 바뀐 것을 바로 두고, 저장소를 읽지 않는다', async () => {
  const w = await fresh(22); w.A.put('members', mem('m1')); await w.run(70 * SEC); let reads = 0; ['all', 'get', 'keys', 'kvGet'].forEach((k) => { const f = w.A.DB[k]; w.A.DB[k] = (...a) => { reads++; return f(...a); }; }); w.A.put('members', mem('m2')); w.A.K.tick(true); await w.run(400); assert.ok(w.copy()['members m2']); assert.strictEqual(reads, 0);
  assert.strictEqual(await again(w, false), true); reads = 0; w.A.DB.all = (() => { const f = w.A.DB.all; return (...a) => { reads++; return f(...a); }; })(); w.A.K.tick(true); await w.run(400); assert.strictEqual(reads, 0);
});
test('새 수업은 방금 사본을 두었어도 3초쯤 뒤에 든다', async () => { const w = await fresh(30); w.A.put('members', mem('m1')); await w.run(MIN); w.A.put('members', mem('m2')); await w.run(4 * SEC); assert.ok(w.copy()['members m2']); w.A.put('sessions', ses('s1', 'm1', { live: true })); await w.run(4 * SEC); assert.ok(w.copy()['sessions s1']); });
test('연결 값을 읽는 사이에 바뀐 값이 사본에 든다', async () => {
  for (let d = 0; d < 400; d += 10) { const w = await fresh(31); w.lat = 300; w.A.put('members', mem('m1')); w.A.DB.kvSet('crm', { url: 'a' }); await w.run(2900 + d); w.A.DB.kvSet('crm', { url: 'b' }); await w.run(40 * SEC); assert.strictEqual(w.file('more').kv.find((r) => r.key === 'crm').val.url, 'b', d); }
});
test('이 창의 목록에 없는 줄은 저장소에서 읽어 담는다', async () => { const w = await fresh(32); w.A.put('members', mem('m1')); await w.run(MIN); w.A.DB.put('inbody', { id: 'i1', memberId: 'm1' }); await w.run(5 * SEC); assert.ok(w.copy()['inbody i1']); });
test('바뀐 것만 둔 사본을 한 번 읽지 못하면 한 번 더 읽는다', async () => { const w = await fresh(33); w.A.put('members', mem('m1')); await w.run(MIN); w.A.put('members', mem('m2')); await w.run(MIN); w.keptErr = { more: 1 }; assert.strictEqual(await again(w, true), true); assert.deepStrictEqual([ids(w, 'members'), w.A.K.was().bad], [['m1', 'm2'], 0]); });
test('다시 채우는 사이에 지운 회원은 저장소에 남지 않는다', async () => {
  for (let d = 0; d < 2600; d += 40) { const w = await fresh(34); w.lat = 300; ['m1', 'm2'].forEach((m) => w.A.put('members', mem(m))); await w.run(50 * SEC); w.wipe(); w.A.K.watch(); await w.run(d); w.A.delMember('m2'); await w.run(40 * SEC); assert.deepStrictEqual([Array.from(w.db.members.keys()), ids(w, 'members')], [['m1'], ['m1']], d); }
});
test('되살리거나 다시 채우다가 아무 때나 꺼져도, 사본에만 있던 고침이 다음 사본에서 빠지지 않는다', async () => {
  for (const wiped of [true, false]) for (let d = 0; d < 3600; d += 45) {
    const o = { lsLag: 20 * SEC }, w = await fresh(35, o); w.lat = 200; const m = w.A.put('members', mem('m1')); await w.run(50 * SEC); m.name = '고침'; w.A.put('members', m); await w.run(8 * SEC); assert.strictEqual(w.copy()['members m1'].name, '고침');
    if (wiped) { w.kill(); w.wipe(); w.A = new App(w, o); w.A.start(); } else { w.wipe(); w.A.K.watch(); }
    await w.run(d); assert.strictEqual(await again(w, false, o), true); w.A.put('members', mem('m3')); await w.run(10 * SEC); const c = w.copy(); assert.deepStrictEqual([c['members m1'] && c['members m1'].name, !!c['members m3']], ['고침', true], wiped + ' ' + d); assert.strictEqual(await again(w, true, o), true); assert.strictEqual(rowOf(w, 'members', 'm1').name, '고침', wiped + ' ' + d);
  }
});
test('되살리는 사이에 또 지워져도, 또 지워지고 바로 꺼져도 자료가 빠지지 않는다', async () => {
  for (const off of [false, true]) for (let d = 0; d < 4000; d += 50) {
    const w = await fresh(36); w.lat = 200; ['m1', 'm2'].forEach((m) => { w.A.put('members', mem(m)); w.A.put('sessions', ses('s' + m, m)); }); await w.run(50 * SEC); w.kill(); w.wipe(); w.A = new App(w); const p = w.A.start(); await w.run(d); w.wipe();
    if (off) { for (let i = 0; i < 900 && !w.db.kv.has('kpId'); i++) await w.run(10); assert.strictEqual(await again(w, false), true); } else { for (let i = 0; i < 2000 && w.A.up == null; i++) await w.run(10); await p; assert.strictEqual(w.A.up, true); await w.run(35 * SEC); }
    assert.deepStrictEqual([ids(w, 'members'), ids(w, 'sessions'), Array.from(w.db.members.keys()).sort()], [['m1', 'm2'], ['sm1', 'sm2'], ['m1', 'm2']], off + ' ' + d);
  }
});
test('저장되지 않는 동안 지운 수업이 다시 켰을 때 남아 있으면, 그 수업도 다시 사본에 든다', async () => {
  const w = await fresh(37, { lsLag: 0 }); w.A.put('members', mem('m1')); w.A.put('sessions', ses('s1', 'm1')); await w.run(50 * SEC); w.writeErr = true; w.A.del('sessions', 's1'); w.A.K._kp().full = 2; await w.run(20 * SEC); assert.ok(!w.copy()['sessions s1']); w.kill(); w.writeErr = false;
  assert.strictEqual(await w.open(), true); assert.deepStrictEqual(ids(w, 'sessions'), ['s1']); await w.run(12 * MIN); assert.ok(w.copy()['sessions s1']);
});
test('적어 둔 것(q)을 저장소에서 읽지 못했거나 다른 저장소의 것이면 모든 자료를 다시 뜬다', async () => {
  const w = await fresh(38); w.A.put('members', mem('m1')); await w.run(50 * SEC); w.A.put('members', mem('m2')); await w.run(50 * SEC); let n = w.file('data').n; w.kill(); w.A = new App(w); const g = w.A.DB.kvGet; w.A.DB.kvGet = (k) => (k === 'kpQ' ? Promise.reject(new Error('read')) : g(k)); assert.strictEqual(await w.A.start(), true); await w.run(10 * SEC); assert.ok(w.file('data').n > n);
  await w.run(50 * SEC); n = w.file('data').n; w.kill(); w.db.kv.delete('kpQ'); w.disk.ngpt_keep = JSON.stringify(Object.assign(JSON.parse(w.disk.ngpt_keep), { id: 'other', q: {} })); assert.strictEqual(await w.open(), true); await w.run(10 * SEC); assert.ok(w.file('data').n > n); assert.strictEqual(w.A.K._kp().id, w.db.kv.get('kpId').val);
});
test('동의를 다시 받았는데 저장되지 않고 꺼졌다: 거둔 옛 동의가 되살아나지 않는다', async () => {
  const w = await fresh(39, { lsLag: 0 }), m = w.A.put('members', mem('m1')); await w.run(50 * SEC); w.keepErr = 'disk'; m.consent = null; w.A.put('members', m); await w.run(5 * SEC); w.writeErr = true; m.consent = { at: 2 }; w.A.put('members', m); await w.run(5 * SEC); w.kill(); w.writeErr = false;
  assert.strictEqual(await w.open({ lsLag: 0 }), true); assert.strictEqual(rowOf(w, 'members', 'm1').consent, null); await w.run(5 * SEC); assert.strictEqual(await again(w, true), true); assert.strictEqual(rowOf(w, 'members', 'm1').consent, null);
});
test('저장소가 지워졌는데 저장도 되지 않는 동안에도 사본은 이어서 둔다', async () => {
  const w = await fresh(40); w.A.put('members', mem('m1')); w.A.DB.kvSet('crm', { url: 'x' }); await w.run(50 * SEC); assert.strictEqual(await again(w, false), true); w.wipe(); w.writeErr = true; w.A.put('members', mem('m2')); await w.run(3 * MIN); assert.deepStrictEqual([Object.keys(w.copy()).sort(), w.file('more').kv.some((r) => r.key === 'crm')], [['members m1', 'members m2'], true]);
});
test('사본을 만드는 사이에 자료를 통째로 바꿨다: 앞의 자료가 사본에 남지 않는다', async () => {
  for (const full of [2, 0]) for (let d = 0, mid = 0; d < 3700; d += 20) {
    const w = await fresh(41); w.lat = 300; w.A.put('members', mem('m1')); await w.run(MIN); w.A.K._kp().full = full; w.A.put('members', mem('m2')); const c = w.calls; await w.run(d); if (w.calls > c) mid++;
    w.A.S.members = [mem('m9')]; w.db.members = new Map([['m9', mem('m9')]]); w.A.hook(null); w.A.put('members', mem('m8')); await w.run(12 * SEC); assert.deepStrictEqual(Object.keys(w.copy()).sort(), ['members m8', 'members m9'], full + ' ' + d);
    w.A.put('members', mem('m7')); await w.run(MIN); assert.deepStrictEqual(Object.keys(w.copy()).length, 3, '그 뒤에도 이어서 둔다 ' + d); if (d > 3600) assert(mid > 5 && mid < 180, '사본을 두는 도중이 있었다');
  }
});
test('적지 못한 사본이 있고 폰의 시계도 되돌렸다: 다시 켠 뒤에 지운 회원이 그 사본에서 돌아오지 않는다', async () => {
  for (let d = 0; d < 700; d += 20) {
    const w = await fresh(42, { lsLag: 0 }); w.lat = 200; w.A.put('members', mem('m1')); await w.run(50 * SEC); w.A.put('members', mem('m2')); await w.run(2900 + d); w.kill(); w.skew = -60 * MIN; assert.strictEqual(await w.open({ lsLag: 0 }), true); w.A.delMember('m2'); await w.run(300); assert.strictEqual(await again(w, true), true); assert.deepStrictEqual(ids(w, 'members'), ['m1'], d);
  }
});
test('저장소가 지워진 것을 모르고 합쳤다: 앱을 다시 열게 하고, 다시 열면 모두 있다', async () => {
  const w = await fresh(43); w.A.put('members', mem('m1')); await w.run(50 * SEC); w.wipe(); assert.strictEqual(await during(w, w.A.merge({ members: [mem('m5')], ledger: [] }, [])), true); assert.strictEqual(w.reopen, true); assert.strictEqual(await again(w, false), true); assert.deepStrictEqual(ids(w, 'members'), ['m1', 'm5']);
});
test('모르는 수업의 녹음: 지워진 지 3일 안이면 지우지 않는다. 지운 수업이면 지운다', async () => {
  const w = await fresh(23); w.A.put('members', mem('m1')); w.A.put('sessions', ses('s1', 'm1')); await w.run(MIN); assert.strictEqual(w.A.K.unsure('zz'), false); assert.strictEqual(await again(w, true), true); assert.strictEqual(w.A.K.unsure('zz'), true); w.A.del('sessions', 's1'); assert.strictEqual(w.A.K.unsure('s1'), false); await w.run(3 * 24 * 60 * MIN + MIN); assert.strictEqual(w.A.K.unsure('zz'), false);
});
test('잃은 녹음을 세다가 오류가 나도 앱은 열린다', async () => { const w = await fresh(24); w.A.put('members', mem('m1')); await w.run(MIN); assert.strictEqual(await again(w, true, { lost: new Error('x') }), true); assert.strictEqual(w.A.K.was().seg, 0); });
test('사진이 기다리는 줄(mq:)은 사본에 담지 않는다. 사용량만 바뀌어서는 새로 두지 않는다', async () => {
  const w = await fresh(25); w.A.put('members', mem('m1')); await w.run(MIN); const n = w.calls; w.A.DB.kvSet('budget', { n: 1 }); w.A.DB.kvSet('mq:ptm/x', { k: 'x' }); await w.run(5 * MIN); assert.strictEqual(w.calls, n); w.A.DB.kvSet('ibGone', { a: 1 }); await w.run(MIN); const k = w.file('more').kv.map((r) => r.key).sort(); assert.deepStrictEqual(k, ['budget', 'ibGone', 'settings']);
  assert.strictEqual(await again(w, false), true); w.A.put('members', mem('m2')); await w.run(MIN); assert.deepStrictEqual(w.file('more').kv.map((r) => r.key).sort(), ['budget', 'ibGone', 'settings'], '다시 켠 뒤에도 같다');
});
test('바뀐 줄이 많이 쌓이면 모든 자료를 다시 뜬다(수업이 없을 때, 10분에 한 번까지)', async () => {
  const w = await fresh(26); w.A.put('members', mem('m1')); await w.run(MIN); const n = w.file('data').n; for (let i = 0; i < 200; i++) w.A.put('inbody', { id: 'i' + i, memberId: 'm1' }); await w.run(5 * MIN); assert.strictEqual(w.file('data').n, n); assert.strictEqual(Object.keys(w.copy()).length, 201); await w.run(6 * MIN); assert.ok(w.file('data').n > n); assert.strictEqual(w.file('more').put.inbody.length, 0);
});

/* ---------- 무작위 ----------
 * 앱이 아는 것(truth)을 따로 적어 두고, 지워진 뒤에 켤 때마다 견준다:
 *  - 사본에 있던 줄은 그만큼 새것이거나 더 새것으로 돌아온다   - 사본을 둘 수 있었던 동안의 것은 LIM 보다 오래된 변화가 빠지지 않는다
 *  - 지운 줄·거둔 동의·끈 주소는 돌아오지 않는다(적자마자 꺼져 어디에도 남지 못한 것은 뺀다)   - 켜 둔 동안 지워졌으면 40초 안에 모두 다시 들어간다 */
async function random(seed) {
  const w = new World(seed), R = w.r, pick = (l) => l[Math.floor(R() * l.length)], hist = {}, top = {}, cut = {}, wish = {}, ghost = {}, out = []; w.lat = pick([2, 20, 120, 400]);
  const say = (...a) => { out.push(((w.t - T0) / 1000).toFixed(1) + ' ' + a.join(' ')); if (process.env.KEEP_LOG) console.log(out[out.length - 1]); };
  let no = 0, okSince = w.t, lossy = false, checks = 0, badSince = 0;
  const opt = () => ({ lsLag: pick([0, 3000, 30000, 90000]) });
  const key = (s, r) => s + ' ' + r.id, seen = (s, r, gone) => { const k = key(s, r); cut[k] = !!gone; if (r && !gone && !wish[k]) wish[k] = { con: !!r.consent, rid: !!r.rid }; top[k] = Math.max(top[k] || 0, r._v || 0); (hist[k] = hist[k] || []).push({ t: w.t, v: gone ? -1 : r._v, con: !!(r && r.consent), rid: !!(r && r.rid) }); };
  const put = (s, r) => { r._v = (r._v || 0) + 1; w.A.put(s, r); seen(s, r); return r; };
  const at = (k, t) => { const l = hist[k].filter((x) => x.t <= t); return l.length ? l[l.length - 1] : null; };
  const truth = () => { const o = {}; TABLES.forEach((s) => w.A.S[s].forEach((r) => { o[key(s, r)] = r; })); return o; };
  // 앱을 다시 켰다. 저장소에 닿지 못하고 꺼진 것은 앱이 아는 것에서 뺀다(그것은 앱의 다른 부분이 맡는다). 사본에 남아 나중에 돌아오면 좋은 일이다
  const resync = () => { const now = truth(); Object.keys(hist).forEach((k) => {
    const l = hist[k], r = now[k]; if (!r) { const e = l[l.length - 1]; if (e.v !== -1) l.push({ t: w.t, v: -1, app: true }); else if (e.lost) e.app = true; return; }
    if (cut[k]) ghost[k] = w.t;   // 지웠는데 저장되지 않아 다시 보인다
    const x = l.filter((y) => y.v > 0 && y.v <= r._v), h = x[x.length - 1]; if (!h || x.length < l.length || h.v !== r._v || h.con !== !!r.consent || h.rid !== !!r.rid) x.push({ t: w.t, v: r._v, con: !!r.consent, rid: !!r.rid, back: true }); hist[k] = x; });
  };
  // 앱이 꺼졌다. 저장소에 쓰지 못하던 동안의 것, 막 부탁한 것은 어디에도 적히지 않았을 수 있다(soft)
  const kill = () => { const t = w.t - 40 * w.lat - 100; Object.keys(hist).forEach((k) => hist[k].forEach((h) => { if (h.t > w.lsAt - 10 && (badSince || h.t > t)) { h.soft = true; if (badSince) h.lost = true; } })); w.kill(); if (badSince) { badSince = 0; w.writeErr = false; } };
  const boot = (o) => w.open(o);
  assert.strictEqual(await boot(opt()), true); w.A.setting({ v: 1, onboarded: true });
  for (let step = 0; step < 60; step++) {
    const A = w.A, m = pick(A.S.members), s = pick(A.S.sessions), x = R();
    if (x < 0.1 || !m) { const id = 'm' + (++no); put('members', mem(id, { consent: R() < 0.7 ? { at: 1 } : null, rid: R() < 0.7 ? 'r' : undefined })); put('ledger', led('l' + id, id)); say('회원', id); }
    else if (x < 0.2) { const id = 's' + (++no); if (!A.S.sessions.some((y) => y.live)) { put('sessions', ses(id, m.id, { live: true, big: R() < 0.05 ? 'x'.repeat(400000) : '' })); say('수업', id); } }
    else if (x < 0.42 && s) { s.tx.push(++no); if (R() < 0.15) delete s.live; put('sessions', s); say('글', s.id, s._v); }
    else if (x < 0.47) { m.consent = m.consent ? null : { at: w.t }; put('members', m); wish['members ' + m.id].con = !!m.consent; say('동의', m.id, !!m.consent); }
    else if (x < 0.52) { if (m.rid) delete m.rid; else m.rid = 'r'; put('members', m); wish['members ' + m.id].rid = !!m.rid; say('주소', m.id, !!m.rid); }
    else if (x < 0.56) { const gone = [['members', m]]; ['sessions', 'inbody', 'ledger'].forEach((t) => A.S[t].filter((r) => r.memberId === m.id).forEach((r) => gone.push([t, r]))); A.delMember(m.id); gone.forEach(([t, r]) => seen(t, r, true)); say('회원 지움', m.id); }
    else if (x < 0.6 && s) { A.del('sessions', s.id); seen('sessions', s, true); say('수업 지움', s.id); }
    else if (x < 0.63) { A.setting({ v: A.set.v + 1 }); say('설정', A.set.v); }
    else if (x < 0.645) {   // 가져오기. 도중에 꺼질 수도 있다
      const old = truth(), d = { members: [mem('m' + (++no), { _v: 1 })], sessions: [ses('s' + no, 'm' + no, { _v: 1 })], inbody: [], ledger: [], set: { v: A.set.v + 1, onboarded: true } }; say('가져오기'); const cut = R() < 0.3, p = A.replace(d); if (cut) { await w.run(R() * 2 * w.lat); }
      const ok = cut ? null : await during(w, p); if (cut) { p.catch(() => { }); say('가져오다 꺼짐'); kill(); assert.strictEqual(await boot(opt()), true); } else say('가져옴', ok);
      const now = truth(); Object.keys(old).forEach((k) => { if (!now[k]) hist[k].push({ t: w.t, v: -1, soft: cut, app: !now['members ' + d.members[0].id] }); });   // app: 바뀌기 전에 꺼졌다. 저장하지 못했던 줄만 없어졌다
        TABLES.forEach((t) => w.A.S[t].forEach((r) => { if (!old[key(t, r)]) seen(t, r); })); resync(); lossy = true;
    }
    else if (x < 0.66) { const c = clone(m), n = mem('m' + (++no), { _v: 1 }); c._v++; c.name = '합침'; say('합치기'); if (await during(w, A.merge({ members: [c, n], sessions: [], inbody: [], ledger: [] }, []))) { seen('members', c); seen('members', n); } }
    else if (x < 0.69) { w.keepErr = w.keepErr ? '' : 'disk'; okSince = w.t; say('폰 꽉 참', w.keepErr); }
    else if (x < 0.71) { w.writeErr = !w.writeErr; if (w.writeErr) badSince = badSince || w.t; say('쓰기 실패', w.writeErr); }
    else if (x < 0.73) { A.win.document.visibilityState = 'hidden'; A.K.tick(true); await w.run(R() * 2000); if (w.A) w.A.win.document.visibilityState = 'visible'; say('나갔다 옴'); }
    else if (x < 0.74) { w.skew += Math.round((R() - 0.5) * 4 * 60 * MIN); say('시계', w.skew / MIN); }
    else if (x < 0.78) {   // 켜 둔 동안 지워졌다
      say('켜 둔 채 지워짐'); w.wipe(); if (w.writeErr) { w.writeErr = false; } await w.run(R() < 0.4 ? R() * 30 * SEC : 45 * SEC);
      if (w.t - w.wiped >= 45 * SEC && !Object.keys(w.keptErr).length) { TABLES.forEach((t) => { const a = A.S[t].map((r) => r.id + ' ' + r._v).sort(), b = Array.from(w.db[t].values()).map((r) => r.id + ' ' + r._v).sort(); assert.deepStrictEqual(b, a, '켜 둔 동안 지워진 자료가 모두 다시 들어간다: ' + t); }); assert.ok(w.db.kv.has('kpId')); checks++; }
    }
    else if (x < 0.82) { say('꺼짐'); kill(); assert.strictEqual(await boot(opt()), true, '그냥 껐다 켰다'); resync(); }
    else if (x < 0.9) {   // 꺼지고 지워졌다
      const T = w.t, had = truth(), copy = w.copy() || {}, lsAt = w.lsAt, f = w.file('more'), g = w.file('data'), goodAt = Math.max(f && (!g || f.n > g.n) ? w.files.more.at : 0, g ? w.files.data.at : 0) - 400, fullAt = g ? w.files.data.at - 400 : 0; say('꺼지고 지워짐'); kill(); w.wipe(); if (process.env.KEEP_LOG) { const L = JSON.parse(w.disk.ngpt_keep || '{}'); console.log('   ls', JSON.stringify({ v: L.v, n: (L.n - T0) / 1000, dn: (L.dn - T0) / 1000, from: L.from && (L.from - T0) / 1000, full: L.full, h: L.h }), JSON.stringify(L.q || {}).slice(0, 400), 'lsAt', (lsAt - T0) / 1000, 'more', f && (f.n - T0) / 1000, 'data', g && (g.n - T0) / 1000, 'skew', w.skew / 1000, 'keepErr', w.keepErr); }
      if (R() < 0.2) { w.keptErr = { data: 1 }; say('사본 읽기 실패'); if (Object.keys(copy).length && JSON.parse(w.disk.ngpt_keep || '{}').id) { assert.strictEqual(await w.open(opt()), false, '읽지 못했는데 열렸다'); w.kill(); } else w.keptErr = {}; }
      w.A = null; const interrupted = R() < 0.3; if (interrupted) { w.A = new App(w, opt()); w.A.start(); await w.run(R() * 12 * w.lat); say('되살리다 꺼짐'); w.kill(); }
      assert.strictEqual(await boot(opt()), true, '되살리지 못했다'); const now = truth(), big = (w.files.more ? w.files.more.s.length : 0) / 1e6, lim = 3000 + 20000 * Math.max(1, big * 1.5) + 40 * w.lat + 6000, calm = !w.keepErr && T - okSince > 11 * MIN;
      Object.keys(hist).forEach((k) => {
        const h = hist[k], last = h[h.length - 1], r = now[k], c = copy[k], gone = last.v === -1, kept = (t, soft) => t <= (soft ? fullAt : goodAt) - 10 * w.lat || (!soft && t <= lsAt - 10) || (calm && t <= T - lim);
        if (last.app) return;   // 저장하지 못한 채 꺼진 줄이다: 사본에 남아 돌아오면 좋다
        if (gone) { const td = h[h.length - 1].t; if (r && kept(td, h[h.length - 1].soft)) assert.fail('지운 줄이 돌아왔다 ' + k + ' (지운 때 ' + (td - T0) / 1000 + ')'); }
        else {
          if (!r && (cut[k] || (ghost[k] && fullAt < ghost[k]))) return;   // 지웠는데 저장하지 못하고 꺼졌던 줄이다: 이제 지워졌으면 좋다
          if (c && !lossy && (!r || r._v < c._v)) assert.fail('사본에 있던 줄이 없거나 옛것이다 ' + k + ' ' + (r && r._v) + ' < ' + c._v);
          const e = calm && !lossy ? at(k, T - lim) : null; if (e && e.v > 0 && (!r || r._v < e.v)) assert.fail('사본을 둘 수 있었는데 빠졌다 ' + k + ' ' + (r && r._v) + ' < ' + e.v);
          if (r && r._v > top[k]) assert.fail('없던 판이다 ' + k); if (r && had[k] && r._v > had[k]._v) return;   // 앱이 저장하지 못하고 꺼졌던 더 새 판이 돌아왔다
          if (r && /^members /.test(k)) { ['con', 'rid'].forEach((q) => { const l = h.filter((y) => y.v > 0); let i = l.length - 1; if (l[i][q] || wish[k][q]) return;   // 다시 받았는데 저장되지 않았던 동의는 돌아와도 된다
            while (i > 0 && !l[i].back && !l[i - 1][q]) i--; if ((q === 'con' ? !!r.consent : !!r.rid) && kept(l[i].t)) assert.fail((q === 'con' ? '거둔 동의가' : '끈 주소가') + ' 돌아왔다 ' + k); }); }
        }
      });
      checks++; if (!lossy || calm) lossy = false; resync();
    }
    else await w.run(pick([500, 4000, 25000, MIN, 5 * MIN, 12 * MIN]) * (0.5 + R()));
    if (w.reopen) { w.reopen = false; say('다시 엶'); kill(); assert.strictEqual(await boot(opt()), true, '합치거나 가져온 뒤 다시 열지 못했다'); resync(); }
    await w.run(R() * 3000); if (w.keepErr) okSince = w.t;
  }
  return checks;
}

(async () => {
  let bad = 0;
  if (!process.env.KEEP_SEED) for (const [name, f] of tests) { try { await f(); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n     ')); } }
  const one = Number(process.env.KEEP_SEED) || 0, runs = one ? 1 : Number(process.env.KEEP_RUNS) || 400; let checks = 0, fails = 0;
  for (let i = 0; i < runs && fails < 5; i++) { const seed = one || (Number(process.env.KEEP_FROM) || 1) + i; try { checks += await random(seed); } catch (e) { fails++; console.log('FAIL 무작위 ' + seed + ': ' + String((e && (process.env.KEEP_SEED ? e.stack : e.message)) || e).split('\n').slice(0, process.env.KEEP_SEED ? 12 : 3).join('\n     ')); } }
  if (!one) assert.ok(bad || fails || checks > runs, '무작위 시험이 거의 견주지 않았다: ' + checks);
  console.log(bad || fails ? '실패 ' + bad + '개, 무작위 실패 ' + fails + '개' : 'keep.js 검사 ' + (one ? 0 : tests.length) + '개와 무작위 ' + runs + '번(견줌 ' + checks + '번) 통과');
  process.exit(bad || fails ? 1 : 0);
})();
