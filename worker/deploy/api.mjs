// 클라우드플레어 API 와 주고받는 부분 (server.mjs 가 쓴다).
// 주소·칸 이름·오류 번호는 클라우드플레어의 배포 도구(wrangler 4.177.0)와 공식 클라이언트(cloudflare 7.5.0)를 따랐다.
//
// 열쇠: 클라우드 세션에서는 이 프로그램이 열쇠를 모른다. 세션의 중계 서버가 api.cloudflare.com 으로 가는 요청의
//       Authorization 을 진짜 값으로 바꿔 넣는다. 그래서 자리만 채운 값을 보낸다. CLOUDFLARE_API_TOKEN 이 있으면 그것을 쓴다(GitHub Actions 등).
// 오류: 서버가 준 오류 글에는 코드 조각이나 설정값이 섞일 수 있어 화면에 옮기지 않는다. 번호와 우리가 아는 이름만 꺼낸다.

export const WORKER = 'golf-pt-storage';
const BASE = 'https://api.cloudflare.com/client/v4';
export const NOT_YET = 100146;   // 방금 올린 버전이 아직 안 보임. 몇 초 동안 보였다 안 보였다 할 수 있다

// 사람에게 그대로 보여도 되는 글로 멈춘다
export class Stop extends Error { constructor(msg, more) { super(msg); Object.assign(this, more || {}); } }

// sure = true : 서버가 분명히 거절했다(아무 일도 일어나지 않음). false : 처리됐는지 알 수 없다
export class ApiError extends Error {
  constructor(kind, sure, more) { super('api ' + kind); this.kind = kind; this.sure = sure; this.status = 0; this.codes = []; this.text = ''; this.wait = 0; Object.assign(this, more || {}); }
  has(code) { return this.codes.indexOf(code) !== -1; }
  // 오류 글에 들어 있는 이름만 돌려준다(이미 아는 설정 이름 가운데서)
  names(known) { const w = new Set(this.text.split(/[^A-Za-z0-9_$]+/)); return known.filter((n) => w.has(n)); }
  // 코드 오류의 자리(줄:칸)만
  spot() { const m = /:(\d{1,6}):(\d{1,6})\b/.exec(this.text); return m ? m[1] + '줄 ' + m[2] + '칸' : ''; }
}

// 세션의 중계 서버가 그 주소를 막았는가. 다시 해도 같으므로 되풀이하지 않는다
export function proxyRefused(e) { for (; e; e = e.cause) if (/Proxy response \((403|407)\)/.test(String(e.message))) return true; return false; }

function retryAfter(h) {
  const v = h.get('retry-after');
  if (!v) return 0;
  const s = /^\d+$/.test(v.trim()) ? Number(v) : (Date.parse(v) - Date.now()) / 1000;
  return Number.isFinite(s) && s > 0 ? Math.min(s, 60) * 1000 : 0;
}

export function makeApi({ env, fetch, sleep }) {
  let base = BASE;
  if (env.CLOUDFLARE_API_BASE_URL) {   // 시험용. 열쇠가 다른 곳으로 나가지 않게 이 컴퓨터 안의 주소만 받는다
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+(\/|$)/.test(env.CLOUDFLARE_API_BASE_URL)) throw new Stop('CLOUDFLARE_API_BASE_URL 은 시험용입니다. 이 컴퓨터 안의 주소만 쓸 수 있습니다.');
    base = env.CLOUDFLARE_API_BASE_URL.replace(/\/+$/, '');
  }
  const token = String(env.CLOUDFLARE_API_TOKEN || '').trim() || 'added-by-the-session-proxy';

  // 한 번만 보낸다. 되풀이할지는 부른 쪽이 정한다
  async function once(method, path, opt) {
    opt = opt || {};
    const headers = { authorization: 'Bearer ' + token, ...(opt.json ? { 'content-type': 'application/json' } : {}) };
    let r, text = '';
    try {
      r = await fetch(base + path, { method, headers, body: opt.json ? JSON.stringify(opt.json) : opt.body, redirect: 'manual', signal: AbortSignal.timeout(opt.ms || 75000) });
      if (r.ok && opt.raw) return { headers: r.headers, buf: Buffer.from(await r.arrayBuffer()) };
      text = await r.text();
    } catch (e) {
      if (proxyRefused(e)) throw new ApiError('blocked', true);   // 요청이 클라우드플레어까지 가지 않았다
      throw new ApiError('net', false);
    }
    let j = null;
    try { j = JSON.parse(text); } catch (e) { }
    if (r.ok && j && j.success === true) return j;
    const errs = (j && Array.isArray(j.errors) ? j.errors : []).flatMap((e) => [e].concat((e && e.error_chain) || [])).filter(Boolean);
    const more = { status: r.status, codes: errs.map((e) => Number(e.code)).filter(Boolean), text: errs.map((e) => String(e.message || '')).join('\n'), wait: retryAfter(r.headers) };
    const kind = r.status === 429 ? 'busy' : r.status >= 500 || (r.ok && !j) ? 'server' : r.headers.get('cf-mitigated') ? 'firewall'
      : r.status === 401 || r.status === 403 ? 'auth' : r.status === 404 ? 'missing' : 'refused';
    // 429 는 처리하지 않았다는 뜻이지만, 보내기 요청은 다른 불확실한 경우와 똑같이 "먼저 확인하고 다시" 로 다룬다
    throw new ApiError(kind, kind !== 'busy' && kind !== 'server', more);
  }

  // 읽기: 여러 번 해도 바뀌는 것이 없으므로 잠깐의 오류는 다시 읽는다
  async function get(path, opt) {
    for (let t = 0; ; t++) {
      try { return await once('GET', path, opt); } catch (e) {
        if (!(e instanceof ApiError) || t >= 5 || (e.sure && !e.has(NOT_YET))) throw e;
        await sleep(e.wait || Math.min(1000 * 2 ** t, 8000));
      }
    }
  }
  return { get, once, token };
}

// 한 Worker 에 대한 일들
export function makeWorker(api, account, sleep) {
  const S = '/accounts/' + account + '/workers/scripts/' + WORKER, W = '/accounts/' + account + '/workers/workers/' + WORKER;
  const quiet = async (p) => { try { return (await api.get(p)).result; } catch (e) { return undefined; } };   // 못 읽어도 되는 것

  const me = {
    // 지금 서비스 중인 배포가 목록의 첫 번째다
    async deployments() {
      const d = (await api.get(S + '/deployments')).result, list = d && d.deployments;
      if (!Array.isArray(list) || !list.length || !list.every((x) => x && x.id && Array.isArray(x.versions))) throw new Stop('배포 목록을 읽었지만 모르는 모양입니다. 아무것도 바꾸지 않습니다.');
      return list;
    },
    async active() { return (await me.deployments())[0]; },
    // 배포할 수 있는 버전들(최근 100개), 번호가 큰 것부터
    async versions() {
      const r = (await api.get(S + '/versions?deployable=true')).result, list = (r && r.items) || r;
      if (!Array.isArray(list)) throw new Stop('버전 목록을 읽었지만 모르는 모양입니다. 아무것도 바꾸지 않습니다.');
      return list.slice().sort((a, b) => (b.number || 0) - (a.number || 0));
    },
    async version(id) { return (await api.get(S + '/versions/' + id)).result; },
    // 그 버전의 코드와, 위 답에는 없는 설정(배치·캐시). content/v2 는 어느 버전인지 고를 수 없어서,
    // 서비스 중인 버전이 가장 새 버전일 때만 대신 쓴다(newest)
    async full(id, newest) {
      try {
        const r = (await api.get(W + '/versions/' + id + '?include=modules', { ms: 120000 })).result;
        if (r && r.id === id && Array.isArray(r.modules) && r.modules.length) {
          return { exact: true, main: r.main_module, placement: r.placement, cache: r.cache_options, bindings: r.bindings,
            files: r.modules.map((m) => ({ name: String(m.name), buf: Buffer.from(m.content_base64, 'base64') })) };
        }
      } catch (e) { if (!(e instanceof ApiError) || !e.sure || e.kind === 'blocked') throw e; }
      if (!newest) return null;
      const c = await api.get(S + '/content/v2', { raw: true, ms: 120000 }), type = c.headers.get('content-type') || '', set = (await quiet(S + '/settings')) || {};
      let files;
      if (/^multipart\//i.test(type)) {
        const form = await new Response(c.buf, { headers: { 'content-type': type } }).formData();
        files = await Promise.all([...form.entries()].map(async ([k, v]) => ({ name: (typeof v === 'object' && v.name) || k, buf: Buffer.from(typeof v === 'string' ? v : await v.arrayBuffer()) })));
      } else files = [{ name: 'worker.js', buf: c.buf }];
      return { exact: false, main: c.headers.get('cf-entrypoint') || files[0].name, placement: set.placement, cache: set.cache_options, bindings: set.bindings, files };
    },
    // 버전에 딸리지 않는 설정. 바꾸지 않으므로, 그대로인지 견주는 데만 쓴다
    async around() {
      const [set, cron, sub] = [await quiet(S + '/script-settings'), await quiet(S + '/schedules'), await quiet(W)];
      return { set, crons: cron && Array.isArray(cron.schedules) ? cron.schedules.map((x) => String(x.cron)).sort() : undefined, sub: sub && sub.subdomain };
    },

    // 예약 전체를 이 목록으로 바꾼다. 몇 번을 보내도 같은 결과라, 답을 못 받았으면 다시 보낸다
    async setCrons(list) {
      for (let t = 0; ; t++) {
        try { await api.once('PUT', S + '/schedules', { json: list.map((cron) => ({ cron })) }); return; } catch (e) {
          if (!(e instanceof ApiError) || e.sure || t >= 3) throw e;
          await sleep(e.wait || 2000 * 2 ** t);
        }
      }
    },

    // 새 버전을 서비스에 쓰지 않는 상태로 올린다.
    // 답을 못 받았으면 이 실행의 표시(tag)로 찾아본다. 찾지 못해도 다시 보내지 않고 멈춘다. 늦게 나타나면 같은 것이 둘이 되기 때문이다.
    // 다시 보내는 것은 클라우드플레어가 "너무 많아 처리하지 않았다"(429)고 분명히 답했을 때뿐이다.
    //
    // 길을 고른 까닭: "PUT …/content" 는 설정을 건드리지 않지만 올리는 순간 서비스가 바뀌어 미리 확인할 수 없다.
    //   버전으로 올리면 설정마다 "앞 버전 것을 그대로"(inherit)를 적고, 하나라도 못 이으면 strict 가 거절하며(10057),
    //   서비스에 쓰기 전에 되읽어 견줄 수 있다. wrangler deploy 도 이 두 요청(versions → deployments)을 쓴다.
    // pin: inherit 는 "서비스 중인 버전"이 아니라 "가장 나중에 올라온 버전"의 값을 잇는다. 둘이 다르면(대시보드에서 되돌린 뒤 등)
    //   바뀐 키 값이 섞일 수 있는데, 버전을 콕 집어 이을 수 있는 주소는 /workers/workers/…/versions 뿐이라 그때만 그쪽으로 올린다.
    // add: 앞 버전에서 잇지 않고 값을 적어 올리는 설정(공개해도 되는 것만)
    async upload({ code, main, meta, names, add = [], tag, message, pin, onRetry }) {
      const annotations = { 'workers/tag': tag, 'workers/message': message };
      const send = () => {
        if (pin) {
          return api.once('POST', W + '/versions', { ms: 180000, json: { ...meta, main_module: main, annotations, bindings: names.map((name) => ({ name, type: 'inherit', version_id: pin })).concat(add),
            modules: [{ name: main, content_type: 'application/javascript+module', content_base64: code.toString('base64') }] } });
        }
        const form = new FormData();
        form.set('metadata', JSON.stringify({ ...meta, main_module: main, annotations, bindings: names.map((name) => ({ name, type: 'inherit' })).concat(add) }));
        form.set(main, new File([code], main, { type: 'application/javascript+module' }));
        return api.once('POST', S + '/versions?bindings_inherit=strict', { ms: 180000, body: form });
      };
      for (let t = 0; ; t++) {
        let busy = null;
        try { const r = (await send()).result; if (r && r.id) return r.id; } catch (e) {
          if (!(e instanceof ApiError) || e.sure) throw e;
          if (e.kind === 'busy') busy = e;
        }
        for (let look = 0; look < (busy ? 1 : 15); look++) {   // 목록에 늦게 나타날 수 있어 1분쯤 살펴본다
          await sleep(look ? 4000 : 1500);
          const hit = (await me.versions()).find((v) => me.tagOf(v) === tag);
          if (hit) return hit.id;
        }
        if (!busy) throw new Stop('올리기 요청의 답을 받지 못했고, 새 버전도 아직 보이지 않습니다. 두 번 올리지 않으려고 멈춥니다. 잠시 뒤 다시 실행하세요.');
        if (t >= 3) throw busy;
        if (onRetry) onRetry();
        await sleep(busy.wait || 5000 * (t + 1));
      }
    },
    tagOf(v) { const a = (v && (v.annotations || (v.metadata && v.metadata.annotations))) || {}; return String(a['workers/tag'] || ''); },

    // 트래픽 100% 를 한 버전에 준다. 배포는 요청 하나로 한꺼번에 바뀌므로 중간 상태가 없다.
    //   from  = 지금 서비스 중이어야 하는 배포의 id. 그 사이 다른 사람이 배포를 바꿨으면 덮어쓰지 않는다.
    //   undo  = (되돌릴 때) 걷어 낼 버전. 그 버전이 서비스 중이면 배포 id 가 달라도 우리 것이다. 답을 못 받은 앞의 요청이 늦게 처리되면 배포가 하나 더 생긴다.
    //   stale = 이미 지나간 배포의 id 들. 목록이 잠깐 옛것을 보여 줄 수 있어서, 이 배포가 보이는 것은 "됐다"는 증거가 아니다.
    // 돌려주는 것: { id, seen } — seen 이 false 면 받아들였다는 답은 받았지만 배포 목록에서는 아직 못 봤다
    async deploy(id, { from, undo, stale = [], message, force, tries = 4 }) {
      const check = async () => {   // 됐으면 그 배포, 아직이면 null
        const now = await me.active(), v = alone(now);
        if (stale.indexOf(now.id) !== -1) return null;
        if (v === id) return { id: now.id, seen: true };
        if (undo ? v !== undo : now.id !== from) throw new Stop('그 사이 다른 배포가 생겼습니다(대시보드 등). 덮어쓰지 않고 멈춥니다.', { foreign: true });
        return null;
      };
      for (let t = 0; ; t++) {
        const already = await check(); if (already) return already;   // 보내기 바로 앞에 본다. 앞의 요청이 늦게 처리됐을 때 두 번 배포하지 않게도 한다
        let err = null, made = null;
        try {
          const r = (await api.once('POST', S + '/deployments' + (force ? '?force=true' : ''), { json: { strategy: 'percentage', versions: [{ version_id: id, percentage: 100 }], annotations: { 'workers/message': message } } })).result;
          if (r && r.id && Array.isArray(r.versions) && alone(r) === id) made = { id: r.id, seen: false };   // 답에 든 배포가 "만들어졌다"는 증거다
        } catch (e) {
          if (!(e instanceof ApiError) || (e.sure && !e.has(NOT_YET))) throw e;   // 방금 올린 버전이 아직 안 보인다는 답이면 기다렸다 다시 보낸다
          err = e;
        }
        for (let look = 0; look < (made ? 6 : err ? 5 : 15); look++) {
          let now = null;
          try { now = await check(); } catch (e) { if (made && e instanceof ApiError) return made; throw e; }
          if (now) return now;
          await sleep(2000);
        }
        if (made) return made;
        if (!err) throw new Stop('배포했다는 답은 받았지만 배포 목록이 바뀌지 않습니다.');   // 받아들여진 요청은 다시 보내지 않는다
        if (t >= tries - 1) throw err.has(NOT_YET) ? new Stop('방금 올린 버전이 클라우드플레어에 아직 보이지 않아 배포하지 못했습니다(번호 ' + NOT_YET + '). 잠시 뒤 다시 실행하세요.', { refused: true }) : new Stop('배포 요청이 처리되지 않았습니다.', { same: true });
        await sleep(err.wait || (err.has(NOT_YET) ? 4000 : 0));
      }
    },
  };
  return me;
}

// 한 버전이 100% 를 받고 있으면 그 id, 나뉘어 있으면 ''
export function alone(dep) { const v = dep.versions; return v.length === 1 && Number(v[0].percentage) === 100 ? v[0].version_id : ''; }
