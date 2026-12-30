// 가짜 클라우드플레어: worker_deploy.test.mjs 가 쓴다. 이 컴퓨터 안에서만 열린다.
// 답의 모양과 규칙은 wrangler 4.177.0 과 공식 클라이언트 7.5.0 에서 확인한 것만 흉내 낸다:
//   오류 봉투, content/v2 의 여러 부분 답, 버전과 배포, inherit(가장 나중에 올라온 버전에서 잇기, strict 면 10057), 10220, 100146 …
// 공개 주소도 함께 흉내 낸다. 서비스 중인 버전의 코드를 정말로 불러와 답하게 한다.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fakeBucket } from './pt/_worker_harness.mjs';

export const ACC = '0123456789abcdef0123456789abcdef';
const uuid = (n) => String(n).padStart(8, '0') + '-aaaa-4bbb-8ccc-dddddddddddd';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fakecf-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
let files = 0;

export async function fake(first) {
  const F = { versions: [], deployments: [], log: [], uploads: 0, deploys: 0, hook: null, answer: null, noExact: false, plainContent: false, blockedPreview: false, crons: ['* * * * *'], lag: 0, extra: {} };
  let depN = 0;
  F.addVersion = (o) => {
    const n = F.versions.length + 1, v = { n, id: uuid(n), source: 'dash', handlers: /async scheduled\(/.test(o.code) ? ['fetch', 'scheduled'] : ['fetch'], date: '2025-01-01', flags: ['nodejs_compat'], usage: 'standard', limits: { cpu_ms: 50 }, placement: { mode: 'smart' }, main: 'worker.js', tag: '', seenAt: 0, ...o };
    F.versions.push(v); return v;
  };
  F.deploy = (shares) => { const d = { id: 'dep-' + (++depN), created_on: new Date(1.79e12 + depN * 6e4).toISOString(), strategy: 'percentage', author_email: 'MARK-EMAIL@example.com', versions: shares.map(([id, percentage]) => ({ version_id: id, percentage })) }; F.deployments.unshift(d); return d; };
  F.live = () => F.deployments[0].versions[0].version_id;
  F.get = (id) => F.versions.find((v) => v.id === id);
  const v1 = F.addVersion(first); F.deploy([[v1.id, 100]]);

  const bucket = fakeBucket();
  async function run(v, req, url, body) {   // 그 버전의 코드로 답한다
    if (!v.mod) { const f = path.join(tmp, 'v' + (++files) + '.mjs'); fs.writeFileSync(f, v.code); v.mod = (await import(pathToFileURL(f).href)).default; }
    const env = { BUCKET: bucket }; v.bindings.forEach((b) => { if (b.type === 'secret_text' || b.type === 'plain_text') env[b.name] = b.text; });
    const log = console.log; console.log = () => { };   // 서버 코드의 기록이 시험 화면에 섞이지 않게
    try { return await v.mod.fetch(new Request('https://x.example' + url, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => ['host', 'connection', 'content-length'].indexOf(k) === -1)), body: ['GET', 'HEAD'].indexOf(req.method) === -1 && body.length ? body : undefined }), env, { waitUntil() { }, passThroughOnException() { } }); }
    finally { console.log = log; }
  }
  const isSecret = (b) => /^secret/.test(b.type);
  const view = (b) => (isSecret(b) ? { name: b.name, type: b.type } : b);
  const detail = (v) => ({ id: v.id, number: v.n, metadata: { created_on: new Date(1.79e12 + v.n * 6e4).toISOString(), source: v.source, author_email: 'MARK-EMAIL@example.com' }, annotations: v.tag ? { 'workers/tag': v.tag, 'workers/message': v.message } : {},
    resources: { bindings: v.bindings.map(view), script: { etag: 'e' + Buffer.from(v.code).toString('base64').length + v.code.length, handlers: v.handlers }, script_runtime: { compatibility_date: v.date, ...(v.flags.length ? { compatibility_flags: v.flags } : {}), usage_model: v.usage, limits: v.limits } } });

  const server = http.createServer(async (req, res) => {
    const chunks = []; try { for await (const c of req) chunks.push(c); } catch (e) { return; }
    const body = Buffer.concat(chunks), url = new URL(req.url, 'http://x'), send = (status, j, h) => { if (res.destroyed) return; res.writeHead(status, { 'content-type': 'application/json', ...h }); res.end(j === undefined ? '' : JSON.stringify(j)); };
    const good = (result) => send(200, { success: true, result, errors: [], messages: [] });
    const bad = (status, code, message, h) => send(status, { success: false, result: null, errors: [{ code, message }], messages: [] }, h);
    const pub = /^\/(pub|pre-(\d{8}))(\/.*)$/.exec(url.pathname);
    if (pub) {
      if (pub[2] && F.blockedPreview) return send(404, { error: 'no preview' });
      const v = pub[2] ? F.versions.find((x) => x.id.startsWith(pub[2])) : F.get(F.live());
      const mine = F.answer && F.answer({ v, method: req.method, path: pub[3], preview: !!pub[2] });
      if (mine === 'cut') return req.socket.destroy();
      if (mine) return send(mine.status, mine.json, mine.h);
      const r = await run(v, req, pub[3] + url.search, body);
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const p = url.pathname.replace(/^\/client\/v4/, ''), key = req.method + ' ' + p.replace('/accounts/' + ACC, '').replace('/golf-pt-storage', '');
    F.log.push({ key, query: url.search, auth: req.headers.authorization });
    // 시험이 끼어드는 자리. 'cut' = 답 없이 끊음, 'cut-after' = 처리한 뒤 답 없이 끊음, [status, code, message, headers] = 오류, { result } = 이 답(목록이 잠깐 옛것을 보여 줄 때)
    const h = F.hook && await F.hook(key, F.log.filter((x) => x.key === key).length, body);
    if (h === 'cut' || (h === 'cut-after' && req.method === 'GET')) return req.socket.destroy();
    if (Array.isArray(h)) return bad(...h);
    if (h && h.result) return good(h.result);
    const finish = (result) => (h === 'cut-after' ? req.socket.destroy() : good(result));
    if (key === 'GET /accounts') return good([{ id: ACC, name: 'MARK-ACCOUNT-NAME' }]);
    if (!p.startsWith('/accounts/' + ACC + '/')) return bad(403, 10000, 'Authentication error');
    if (key === 'GET /tokens/verify') return good({ id: 'x', status: 'active' });
    if (key === 'GET /workers/scripts/deployments') return good({ deployments: F.deployments });
    if (key === 'GET /workers/scripts/versions') { F.lag > 0 && F.lag--; return good({ items: F.versions.filter((v) => !(F.lag > 0 && v === F.versions[F.versions.length - 1])).map((v) => { const d = detail(v); delete d.resources; return d; }).reverse() }); }
    if (key === 'GET /workers/scripts/content/v2') {
      const v = F.versions[F.versions.length - 1];
      if (F.plainContent) { res.writeHead(200, { 'content-type': 'application/javascript' }); return res.end(v.code); }
      const b = 'BOUND' + v.n; res.writeHead(200, { 'content-type': 'multipart/form-data; boundary=' + b, 'cf-entrypoint': v.main });
      return res.end(`--${b}\r\nContent-Disposition: form-data; name="${v.main}"; filename="${v.main}"\r\nContent-Type: application/javascript+module\r\n\r\n${v.code}\r\n--${b}--\r\n`);
    }
    if (key === 'GET /workers/scripts/settings') { const v = F.versions[F.versions.length - 1]; return good({ bindings: v.bindings.map(view), placement: v.placement }); }
    if (key === 'GET /workers/scripts/script-settings') return good({ observability: { enabled: true }, logpush: false, ...F.extra });
    if (key === 'GET /workers/scripts/schedules') return good({ schedules: F.crons.map((cron) => ({ cron, created_on: 'x' })) });
    if (key === 'PUT /workers/scripts/schedules') { const l = JSON.parse(body); if (!Array.isArray(l) || !l.every((x) => typeof x.cron === 'string' && Object.keys(x).length === 1)) return bad(400, 10026, 'bad body'); F.crons = l.map((x) => x.cron); return finish({ schedules: l }); }
    if (key === 'GET /workers/workers') return good({ id: 'w', subdomain: { enabled: true, previews_enabled: true, preview_url_suffix: '-golf-pt-storage.example.workers.dev' } });
    let m = /^GET \/workers\/(scripts|workers)\/versions\/([\w-]+)$/.exec(key);
    if (m) {
      const v = F.get(m[2]); if (!v) return bad(404, 10007, 'not found');
      if (m[1] === 'scripts') return good(detail(v));
      if (F.noExact) return bad(403, 10000, 'Authentication error');
      return good({ id: v.id, number: v.n, bindings: v.bindings.map(view), main_module: v.main, placement: v.placement && { ...v.placement, status: 'SUCCESS' + v.n }, ...(url.searchParams.get('include') ? { modules: [{ name: v.main, content_type: 'application/javascript+module', content_base64: Buffer.from(v.code).toString('base64') }] } : {}) });
    }
    if (key === 'POST /workers/scripts/versions' || key === 'POST /workers/workers/versions') {
      const pinned = key.includes('/workers/workers/'); let meta, code;
      if (pinned) { meta = JSON.parse(body); code = Buffer.from(meta.modules[0].content_base64, 'base64').toString(); if (meta.modules[0].name !== meta.main_module) return bad(400, 10021, 'no main'); }
      else {
        const form = await new Response(body, { headers: { 'content-type': req.headers['content-type'] } }).formData();
        meta = JSON.parse(form.get('metadata')); const f = form.get(meta.main_module);
        if (!f || f.type !== 'application/javascript+module') return bad(400, 10021, 'no main module');
        code = await f.text();
      }
      if (/\bSYNTAX ERROR\b/.test(code)) return bad(400, 10021, "Uncaught SyntaxError: Unexpected identifier MARK-SOURCE at worker.js:12:34");
      const last = F.versions[F.versions.length - 1], out = [], miss = [];
      for (const b of meta.bindings || []) {
        if (b.type !== 'inherit') { out.push(b); continue; }
        if (b.version_id && !pinned) return bad(400, 10057, 'inherit binding version_id');
        const from = b.version_id && b.version_id !== 'latest' ? F.get(b.version_id) : last, src = from.bindings.find((x) => x.name === b.name);
        if (src) out.push(src); else miss.push(b.name);
      }
      if (miss.length && url.searchParams.get('bindings_inherit') === 'strict') return bad(400, 10057, miss.map((n) => `inherit binding '${n}' is invalid MARK-VALUE`).join('\n'));
      F.uploads++; F.lastMeta = meta;
      const v = F.addVersion({ code, bindings: out, source: 'api', main: meta.main_module, tag: (meta.annotations || {})['workers/tag'], message: (meta.annotations || {})['workers/message'], date: meta.compatibility_date || '2021-11-02', flags: meta.compatibility_flags || [], usage: meta.usage_model || 'standard', limits: meta.limits, placement: meta.placement, handlers: /async scheduled\(/.test(code) ? ['fetch', 'scheduled'] : ['fetch'], ...(F.twist || {}) });
      return finish({ id: v.id, number: v.n, startup_time_ms: 5 });
    }
    if (key === 'POST /workers/scripts/deployments') {
      const j = JSON.parse(body), force = url.searchParams.get('force') === 'true';
      if (j.strategy !== 'percentage' || j.versions.reduce((a, x) => a + x.percentage, 0) !== 100) return bad(400, 10021, 'percentage');
      const v = F.get(j.versions[0].version_id), now = F.get(F.live()); if (!v) return bad(404, 10007, 'not found');
      const changed = now.bindings.filter((b) => isSecret(b) && v.bindings.some((x) => x.name === b.name && x.text !== b.text)).map((b) => b.name);
      if (v.n < now.n && changed.length && !force) return bad(400, 10220, 'The following secrets have changed: ' + changed.join(', '));
      F.deploys++; return finish(F.deploy([[v.id, 100]]));
    }
    return bad(404, 7003, 'Could not route ' + key);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  F.base = 'http://127.0.0.1:' + server.address().port;
  F.close = () => { server.closeAllConnections(); server.close(); };
  return F;
}
