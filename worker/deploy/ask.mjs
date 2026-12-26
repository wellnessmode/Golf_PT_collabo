// 공개 주소에 물어보기: 올리기 전과 뒤에 같은 요청을 보내 답이 같은지 본다 (server.mjs 가 쓴다).
// 읽기만 하는 요청뿐이다. 열쇠·로그인 없이 보내므로 저장된 자료를 읽거나 바꾸지 않고, 요금이 드는 받아쓰기·AI 도 부르지 않는다.
import { proxyRefused } from './api.mjs';

const PRE = { origin: 'https://example.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,x-api-key' };
const NONE = '/deploy-check-no-such-file.txt';   // 없는 파일
// golf = 골프 앱이 쓰는 길, pt = PT 앱이 쓰는 길. 이상할 때 어느 앱이 걸리는지 알리는 데 쓴다.
export const LIST = [
  ['golf', 'OPTIONS', '/db'], ['golf', 'OPTIONS', '/stt'], ['golf', 'OPTIONS', '/claude'], ['golf', 'OPTIONS', '/bay1/x.mp4'],
  ['golf', 'GET', '/db'], ['golf', 'GET', '/stt'], ['golf', 'GET', '/claude'], ['golf', 'GET', '/__list'],
  ['golf', 'GET', NONE], ['golf', 'HEAD', NONE], ['golf', 'GET', '/'], ['golf', 'GET', '/r/x'],
  ['pt', 'OPTIONS', '/pt-auth'], ['pt', 'GET', '/pt-auth'], ['pt', 'GET', '/pt-ib'], ['pt', 'GET', '/pt-usage'], ['pt', 'GET', '/pt-push'], ['pt', 'GET', '/stt?app=pt&v=2'],
];
const KEEP = ['content-type', 'cache-control', 'access-control-allow-origin', 'access-control-max-age'], GROW = ['access-control-allow-headers', 'access-control-allow-methods'];

// 답의 모양: 상태 번호, 앱이 보는 머리글, JSON 이면 칸 이름과 종류, 그리고 앱이 보고 갈라지는 error 글
function shape(status, headers, body) {
  const s = { status, h: {}, body: '' };
  KEEP.concat(GROW).forEach((k) => { s.h[k] = (headers.get(k) || '').toLowerCase(); });
  try { const j = JSON.parse(body); s.body = j && typeof j === 'object' ? Object.keys(j).sort().map((k) => k + ':' + (k === 'error' ? j[k] : typeof j[k])).join(',') : typeof j; } catch (e) { s.body = body ? 'text' : ''; }
  return s;
}
const words = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);
function same(a, b) {
  return a.status === b.status && a.body === b.body && KEEP.every((k) => a.h[k] === b.h[k])
    && GROW.every((k) => words(a.h[k]).every((w) => words(b.h[k]).indexOf(w) !== -1));   // 허용 목록은 늘어도 되고 줄면 안 된다
}
// 두 번 재어 얻은 답들이 같은가. 다른 요청의 이름을 돌려준다
export function differ(before, after) {
  const none = before['GET ' + NONE];
  return LIST.filter(([app, m, p]) => {
    const k = m + ' ' + p, a = before[k], b = after[k];
    if (!a) return false;   // 올리기 전에도 답이 고르지 않던 요청은 견줄 수 없다
    if (b && same(a, b)) return false;
    // 예전 서버가 모르던 길(없는 파일과 같은 답)이 생긴 것은 괜찮다. 생긴 길은 열쇠 없는 요청을 거절해야 한다
    const unknown = none && p !== NONE && a.status === none.status && a.body === none.body;
    return !(unknown && b && [400, 401, 403, 405].indexOf(b.status) !== -1);
  }).map(([app, m, p]) => (app === 'golf' ? '골프 앱 ' : 'PT 앱 ') + m + ' ' + p);
}

export function makeAsk({ fetch, sleep }) {
  // 답이 없으면 null
  async function ask(base, m, p) {
    try {
      const r = await fetch(base + p, { method: m, headers: m === 'OPTIONS' ? PRE : {}, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20000) });
      return { status: r.status, headers: r.headers, body: await r.text() };
    } catch (e) { return proxyRefused(e) ? { blocked: true } : null; }   // 중계 서버가 막은 곳은 다시 두드리지 않는다
  }
  return {
    // 우리 서버까지 닿는가. 막힌 곳에서는 중계 서버나 방화벽이 대신 답하기도 해서, 우리 서버만 주는 머리글로 가린다
    async reach(base) {
      for (let t = 0; t < 3; t++) {
        const r = await ask(base, 'OPTIONS', '/db');
        if (r && r.blocked) return false;
        if (r && r.status === 200 && r.headers.get('access-control-allow-origin') === '*') return true;
        await sleep(1000);
      }
      return false;
    },
    // /__ver 의 판 번호와 표시. 그 주소를 모르는 예전 서버면 {rev:0}, 답을 못 받으면 null
    async ver(base) {
      const r = await ask(base, 'GET', '/__ver');
      if (!r || r.blocked) return null;
      let j = null; try { j = JSON.parse(r.body); } catch (e) { }
      if (r.status === 200 && j && Number.isFinite(j.rev)) return { rev: j.rev, build: String(j.build || '') };
      return { rev: 0, build: '', status: r.status, old: r.status === 404 && !!j };
    },
    async measure(base) {
      const out = {};
      for (const [, m, p] of LIST) {
        for (let t = 0; t < 3; t++) {
          const r = await ask(base, m, p);
          if (r && !r.blocked) out[m + ' ' + p] = shape(r.status, r.headers, r.body);
          if (r && (r.blocked || r.status < 500)) break;
          await sleep(1000);
        }
      }
      return out;
    },
  };
}
