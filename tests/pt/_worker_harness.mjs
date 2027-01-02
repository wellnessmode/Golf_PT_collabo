// 저장 워커(worker/golf-pt-storage-worker.js)를 node 에서 돌려 보는 도구.
// 가짜 R2 버킷 + 가짜 외부 호출(fetch) + 가짜 시계 + ctx.waitUntil. 실제 서버로는 아무것도 나가지 않는다.
// 사용: tests/pt/worker.test.mjs, tests/pt/alert.test.mjs, tests/pt/count.test.mjs, tests/pt/look.test.mjs, tests/pt/job.test.mjs
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');
export const WORKER_REL = 'worker/golf-pt-storage-worker.js';
// PT_WORKER_FILE 로 다른 파일을 가리키면 그 파일을 '새 워커'로 시험한다(일부러 고장 낸 사본으로 테스트가 잡아내는지 볼 때).
export const WORKER_PATH = process.env.PT_WORKER_FILE ? path.resolve(process.env.PT_WORKER_FILE) : path.join(REPO, WORKER_REL);

// 비교 기준(2.0 작업 전 워커). 파일 내용의 git blob id 로 고정해 두어, 이 작업이 main 에 합쳐진 뒤에도
// '예전 워커'와 견줄 수 있다. 그 blob 이 없으면(얕은 복제 등) origin/main 의 파일을 쓴다.
export const BASE_BLOB = '7789e77fa00cf2c64c7b275adcb8aad65e4a4bf7';
export const BASE_REF = 'origin/main';

let tmpDir = null;
function tmp() {
  if (!tmpDir) {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ptworker-'));
    process.on('exit', () => { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { } });
  }
  return tmpDir;
}

// 워커 소스를 임시 폴더에 .mjs 로 두고 불러온다(저장소에 package.json 이 없어 .js 는 ES 모듈로 안 읽힐 수 있음).
// 부를 때마다 새 모듈(안에 든 캐시·횟수 기억이 테스트끼리 섞이지 않게).
let seq = 0;
async function loadModule(name, src) {
  const file = path.join(tmp(), name + '.mjs');
  if (!fs.existsSync(file)) fs.writeFileSync(file, src);
  return import(pathToFileURL(file).href + '?i=' + (++seq));
}
async function loadSource(name, src) { return (await loadModule(name, src)).default; }
export function newSource() { return fs.readFileSync(WORKER_PATH, 'utf8'); }
let baseInfo = null;
export function baseSource() {
  if (baseInfo) return baseInfo;
  const git = (args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  try { baseInfo = { src: git(['cat-file', 'blob', BASE_BLOB]), from: 'blob ' + BASE_BLOB.slice(0, 10) }; }
  catch (e) { baseInfo = { src: git(['show', BASE_REF + ':' + WORKER_REL]), from: BASE_REF }; }
  return baseInfo;
}
export function loadNew() { return loadSource('worker-new', newSource()); }
export function loadBase() { return loadSource('worker-base', baseSource().src); }
// 워커 안쪽 함수를 시험이 직접 부르게 꺼내 온다. 올리는 파일은 그대로 두고, 임시 사본의 끝에만 한 줄을 붙인다
export async function loadInner(names) { return (await loadModule('worker-inner-' + names.join('-'), newSource() + '\nexport const inner = { ' + names.join(', ') + ' };\n')).inner; }

// ---------- 가짜 R2 ----------
// opt.strict = 진짜 R2 처럼 같은 키를 1초 안에 다시 쓰면 오류를 낸다
// .ops = 요금이 매겨지는 횟수: a 쓰기·목록(Class A), b 읽기(Class B), d 지우기(무료).  .fail(하는 일, 키) 가 글을 돌려주면 그 일은 오류로 끝난다
export function fakeBucket(opt) {
  const store = new Map(); // key -> { buf, etag, uploaded, httpMetadata }
  const wrote = new Map(); // key -> 마지막으로 쓴 시각
  let n = 0;
  const toBuf = async (body) => {
    if (body == null) return new Uint8Array(0);
    if (typeof body === 'string') return new TextEncoder().encode(body);
    if (body instanceof Uint8Array) return body;
    if (body instanceof ArrayBuffer) return new Uint8Array(body);
    if (typeof body.getReader === 'function') return new Uint8Array(await new Response(body).arrayBuffer());
    if (typeof body.arrayBuffer === 'function') return new Uint8Array(await body.arrayBuffer());
    throw new Error('fakeBucket: unsupported body');
  };
  const obj = (key, rec, range) => {
    let buf = rec.buf, r;
    if (range) {
      if (range.suffix != null) { buf = buf.slice(buf.length - range.suffix); r = { suffix: range.suffix }; }
      else {
        const off = range.offset || 0;
        const len = range.length != null ? range.length : buf.length - off;
        buf = buf.slice(off, off + len); r = { offset: off, length: len };
      }
    }
    return {
      key, size: rec.buf.length, etag: rec.etag, httpEtag: '"' + rec.etag + '"', uploaded: rec.uploaded, range: r,
      body: new Response(buf).body,
      text: async () => new TextDecoder().decode(buf),
      writeHttpMetadata: (h) => { if (rec.httpMetadata && rec.httpMetadata.contentType) h.set('content-type', rec.httpMetadata.contentType); },
    };
  };
  const op = (self, kind, what, key) => { self.ops[kind]++; const why = self.fail && self.fail(what, key); if (why) throw new Error(what + ': ' + why); };
  return {
    _store: store, ops: { a: 0, b: 0, d: 0 }, fail: null,
    async get(key, opts) { op(this, 'b', 'get', key); const rec = store.get(key); return rec ? obj(key, rec, opts && opts.range) : null; },
    async head(key) { op(this, 'b', 'head', key); const rec = store.get(key); return rec ? { key, size: rec.buf.length, etag: rec.etag, uploaded: rec.uploaded } : null; },
    async put(key, body, opts) {
      op(this, 'a', 'put', key);
      const buf = await toBuf(body);   // 본문을 다 받은 다음 한 번에 견주고 쓴다. 진짜 R2 처럼, 함께 온 두 '없을 때만 만들기' 가운데 하나만 된다
      if (opt && opt.strict) {
        if (Date.now() - (wrote.has(key) ? wrote.get(key) : -Infinity) < 1000) throw new Error('put: Reduce your concurrent request rate for the same object. (10058)');
        wrote.set(key, Date.now());
      }
      const cur = store.get(key);
      const oi = opts && opts.onlyIf;
      if (oi) {
        if (oi instanceof Headers) { if (oi.get('If-None-Match') === '*' && cur) return null; }
        else if (oi.etagMatches != null) { if (!cur || cur.etag !== oi.etagMatches) return null; }
      }
      const rec = { buf, etag: 'e' + (++n), uploaded: new Date(Date.now()), httpMetadata: (opts && opts.httpMetadata) || {} };
      store.set(key, rec);
      return { key, etag: rec.etag };
    },
    async delete(key) { op(this, 'd', 'delete', key); [].concat(key).forEach((k) => store.delete(k)); },
    // 이름 순서로, 한 번에 많아야 limit 개. 남았으면 truncated 와 cursor(여기서는 마지막에 준 키)
    async list({ prefix, limit, cursor } = {}) {
      op(this, 'a', 'list', prefix);
      const all = [...store.entries()].filter(([k]) => (!prefix || k.startsWith(prefix)) && (!cursor || k > cursor)).sort((x, y) => (x[0] < y[0] ? -1 : 1));
      const objects = all.slice(0, Math.min(limit || 1000, 1000)).map(([k, r]) => ({ key: k, size: r.buf.length, uploaded: r.uploaded }));
      return objects.length < all.length ? { objects, truncated: true, cursor: objects[objects.length - 1].key } : { objects, truncated: false };
    },
    // 테스트용 보기
    keys(prefix) { return [...store.keys()].filter((k) => !prefix || k.startsWith(prefix)).sort(); },
    json(key) { const r = store.get(key); if (!r) return null; try { return JSON.parse(new TextDecoder().decode(r.buf)); } catch (e) { return null; } },
    first(prefix) { const k = this.keys(prefix)[0]; return k ? this.json(k) : null; },
  };
}

// ---------- 가짜 외부 호출 ----------
// handlers: [{ match:'주소에 든 글자', reply:(기록, 그 주소로 몇 번째 호출인지) => Response | Promise<Response> | throw }]
export function mockFetch(handlers) {
  const calls = [];
  const counts = new Map();
  const orig = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const rec = {
      url, method: init.method || 'GET',
      headers: Object.fromEntries(new Headers(init.headers || {}).entries()),
      signal: init.signal || null,
    };
    if (init.body instanceof FormData) {
      rec.form = {}; rec.all = (k) => init.body.getAll(k);   // all(칸) = 같은 이름으로 여러 번 넣은 값 모두
      for (const [k, v] of init.body.entries()) rec.form[k] = (typeof v === 'string') ? v : { name: v.name, type: v.type, size: v.size };
    } else if (typeof init.body === 'string') {
      rec.bodyText = init.body;
      try { rec.json = JSON.parse(init.body); } catch (e) { }
    } else if (init.body instanceof Uint8Array || init.body instanceof ArrayBuffer) rec.bytes = new Uint8Array(init.body);
    calls.push(rec);
    for (const h of handlers) {
      if (url.indexOf(h.match) !== -1) {
        const i = counts.get(h.match) || 0;
        counts.set(h.match, i + 1);
        return h.reply(rec, i);
      }
    }
    throw new Error('mockFetch: unexpected ' + url);
  };
  return { calls, restore() { globalThis.fetch = orig; } };
}
// 끊길 때까지(AbortController) 답하지 않는 가짜 서버 — 시간 초과 시험용
export function hang(rec) {
  return new Promise((_, reject) => {
    if (!rec.signal) return;   // 신호가 없으면 영원히 기다림(= 시간 제한이 없는 코드라는 뜻 → 테스트가 잡아냄)
    if (rec.signal.aborted) return reject(new DOMException('aborted', 'AbortError'));
    rec.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });
}
// 가짜 시계 — setTimeout 을 손으로 넘긴다(시간 제한 30초를 실제로 기다리지 않으려고). 끝나면 restore().
export function fakeTimers() {
  const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
  let now = 0, id = 0;
  const q = new Map();
  globalThis.setTimeout = (fn, ms, ...args) => { q.set(++id, { at: now + (Number(ms) || 0), fn, args }); return id; };
  globalThis.clearTimeout = (h) => { q.delete(h); };
  return {
    tick(ms) {
      now += ms;
      for (;;) {
        const due = [...q.entries()].filter(([, v]) => v.at <= now).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        q.delete(due[0]);
        due[1].fn(...due[1].args);
      }
    },
    restore() { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; },
  };
}
// 가짜 시계 둘째 판 — setTimeout 과 함께 Date.now 도 속인다. await run(ms) 만큼 시간을 흘리면 그 사이에 맞춰 둔 일이 제 시각에 차례로 일어난다.
// 한 가지 일이 일어날 때마다, 뒤따르는 약속(promise)과 암호 계산이 정말 끝날 때까지 기다린다(settle) → 컴퓨터가 느려도 결과가 같다.
export function fakeClock(start) {
  const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout, realNow = Date.now, subtle = globalThis.crypto.subtle;
  const METHODS = ['sign', 'verify', 'importKey', 'exportKey', 'generateKey', 'deriveBits', 'encrypt', 'decrypt', 'digest'];
  const q = new Map();
  let now = start == null ? realNow() : start, id = 0, busy = 0;
  globalThis.setTimeout = (fn, ms, ...args) => { q.set(++id, { at: now + Math.max(0, Number(ms) || 0), fn: () => fn(...args) }); return id; };
  globalThis.clearTimeout = (h) => { q.delete(h); };
  Date.now = () => now;
  METHODS.forEach((m) => { const f = subtle[m]; subtle[m] = (...a) => { const p = f.apply(subtle, a), done = () => { busy--; }; busy++; p.then(done, done); return p; }; });
  async function settle() { for (let calm = 0; calm < 6;) { await new Promise((r) => setImmediate(r)); calm = busy ? 0 : calm + 1; } }
  return {
    now: () => now, settle, waiting: () => q.size,
    async run(ms) {
      const end = now + ms;
      for (;;) {
        await settle();
        let due = null;   // 가장 먼저 올 일(같은 시각이면 먼저 맞춰 둔 것)
        for (const [h, v] of q) if (v.at <= end && (!due || v.at < due.at)) due = { h, at: v.at, fn: v.fn };
        if (!due) break;
        q.delete(due.h);
        now = Math.max(now, due.at);
        due.fn();
      }
      now = end;
      await settle();
    },
    restore() { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; Date.now = realNow; METHODS.forEach((m) => { delete subtle[m]; }); },
  };
}
export const jsonRes = (body, status) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: status || 200, headers: { 'content-type': 'application/json' } });

// ---------- 워커 한 번 부르기 ----------
export async function call(worker, env, method, p, { headers, body, cf } = {}) {
  const pending = [];
  const ctx = { waitUntil(pr) { pending.push(Promise.resolve(pr).catch(() => { })); } };
  const init = { method, headers: headers || {} };
  if (body !== undefined) { init.body = body; init.duplex = 'half'; }
  const req = new Request('https://worker.example.test' + p, init);
  if (cf) Object.defineProperty(req, 'cf', { value: cf });   // Cloudflare 가 요청에 붙여 주는 정보(처리한 지점 등)
  const logs = [];
  const origLog = console.log;
  console.log = (...a) => { logs.push(a.join(' ')); };
  let res;
  let text;
  // 본문을 읽으면서 waitUntil 일을 기다린다 — 흘려보내는 응답은 읽어 주지 않으면 뒷일이 끝나지 않는다(실제 접속과 같은 순서)
  try { res = await worker.fetch(req, env, ctx); text = await res.text(); await Promise.all(pending); } finally { console.log = origLog; }
  let json = null;
  try { json = JSON.parse(text); } catch (e) { }
  return {
    status: res.status, headers: Object.fromEntries(res.headers.entries()), text, json,
    logs: logs.map((l) => { try { return JSON.parse(l); } catch (e) { return l; } }),
  };
}

// 흘려보내는 응답 시험용 — 본문을 읽지 않은 Response 를 그대로 돌려준다. settle() = waitUntil 에 맡긴 일이 끝날 때까지.
export async function openCall(worker, env, method, p, { headers, body, signal } = {}) {
  const pending = [], logs = [];
  const ctx = { waitUntil(pr) { pending.push(pr); } };
  const origLog = console.log;
  console.log = (...a) => { logs.push(a.join(' ')); };
  const init = { method, headers: headers || {} };
  if (body !== undefined) { init.body = body; init.duplex = 'half'; }
  if (signal) init.signal = signal;
  let res;
  try { res = await worker.fetch(new Request('https://worker.example.test' + p, init), env, ctx); }
  catch (e) { console.log = origLog; throw e; }
  return {
    res, pending,
    // 맡긴 일이 하나라도 실패(reject)하면 여기서 던진다. ms 안에 안 끝나도 던진다.
    async settle(ms) {
      let timer;
      try { await Promise.race([Promise.all(pending), new Promise((_, no) => { timer = setTimeout(() => no(new Error('waitUntil 일이 끝나지 않음')), ms || 3000); })]); }
      finally { clearTimeout(timer); console.log = origLog; }
      return logs.map((l) => { try { return JSON.parse(l); } catch (e) { return l; } });
    },
  };
}

// PT 앱 로그인 토큰 받기 — 워커의 /pt-auth 첫 로그인(비밀번호 정하기) 흐름 그대로.
// 계정 이름은 테스트에 적지 않고 워커 소스의 계정 목록 첫 번째를 읽어 쓴다.
export function firstPtUser(src) {
  const m = /const PT_USERS = \[\s*'([^']+)'/.exec(src);
  if (!m) throw new Error('PT_USERS not found in worker source');
  return m[1];
}
// 대표 계정 하나와 그 밖의 선생님 계정들
export function ptAccounts(src) {
  const u = /const PT_USERS = \[([^\]]*)\]/.exec(src), a = /const PT_ADMIN_USER = '([^']+)'/.exec(src);
  if (!u || !a) throw new Error('PT accounts not found in worker source');
  return { admin: a[1], staff: [...u[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((x) => x !== a[1]) };
}
export async function mintPtToken(worker, env, user) {
  const r = await call(worker, env, 'POST', '/pt-auth', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'change', u: user, n: 'test-pass-1' }),
  });
  if (r.status !== 200 || !r.json || !r.json.token) throw new Error('mintPtToken failed: ' + r.status + ' ' + r.text.slice(0, 120));
  return r.json.token;
}
