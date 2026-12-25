// 저장 워커(worker/golf-pt-storage-worker.js)를 node 에서 돌려 보는 도구.
// 가짜 R2 버킷 + 가짜 외부 호출(fetch) + ctx.waitUntil. 실제 서버로는 아무것도 나가지 않는다.
// 사용: tests/pt/worker.test.mjs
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
async function loadSource(name, src) {
  const file = path.join(tmp(), name + '.mjs');
  if (!fs.existsSync(file)) fs.writeFileSync(file, src);
  const mod = await import(pathToFileURL(file).href + '?i=' + (++seq));
  return mod.default;
}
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

// ---------- 가짜 R2 ----------
export function fakeBucket() {
  const store = new Map(); // key -> { buf, etag, uploaded, httpMetadata }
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
  return {
    _store: store,
    async get(key, opts) { const rec = store.get(key); return rec ? obj(key, rec, opts && opts.range) : null; },
    async head(key) { const rec = store.get(key); return rec ? { key, size: rec.buf.length, etag: rec.etag, uploaded: rec.uploaded } : null; },
    async put(key, body, opts) {
      const cur = store.get(key);
      const oi = opts && opts.onlyIf;
      if (oi) {
        if (oi instanceof Headers) { if (oi.get('If-None-Match') === '*' && cur) return null; }
        else if (oi.etagMatches != null) { if (!cur || cur.etag !== oi.etagMatches) return null; }
      }
      const rec = { buf: await toBuf(body), etag: 'e' + (++n), uploaded: new Date(), httpMetadata: (opts && opts.httpMetadata) || {} };
      store.set(key, rec);
      return { key, etag: rec.etag };
    },
    async delete(key) { store.delete(key); },
    async list({ prefix, limit } = {}) {
      const objects = [...store.entries()].filter(([k]) => !prefix || k.startsWith(prefix)).slice(0, limit || 1000)
        .map(([k, r]) => ({ key: k, size: r.buf.length, uploaded: r.uploaded }));
      return { objects, truncated: false };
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
      rec.form = {};
      for (const [k, v] of init.body.entries()) rec.form[k] = (typeof v === 'string') ? v : { name: v.name, type: v.type, size: v.size };
    } else if (typeof init.body === 'string') {
      rec.bodyText = init.body;
      try { rec.json = JSON.parse(init.body); } catch (e) { }
    }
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
export async function mintPtToken(worker, env, user) {
  const r = await call(worker, env, 'POST', '/pt-auth', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'change', u: user, n: 'test-pass-1' }),
  });
  if (r.status !== 200 || !r.json || !r.json.token) throw new Error('mintPtToken failed: ' + r.status + ' ' + r.text.slice(0, 120));
  return r.json.token;
}
