// 공개 주소에 물어보기: 올리기 전과 뒤에 같은 요청을 보내 답이 같은지 본다 (server.mjs 가 쓴다).
// 아무것도 바꾸지 않는 요청뿐이다. 열쇠·로그인 없이 보내므로 저장된 자료를 읽거나 바꾸지 않고, 요금이 드는 받아쓰기·AI 도 부르지 않는다.
// 올리기(PUT)·지우기(DELETE)·보내기(POST)도 본문 없이 보내 "로그인이 없어 거절"까지만 본다. 서버는 이때 저장소를 건드리기 전에 거절한다.
// 로그인 시도(op login)는 횟수를 세고 계정을 잠글 수 있어 절대 보내지 않는다.
import { proxyRefused } from './api.mjs';

const PRE = { origin: 'https://example.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,x-api-key' };
const NONE = '/deploy-check-no-such-file.txt';   // 없는 파일
// golf = 골프 앱이 쓰는 길, pt = PT 앱이 쓰는 길. 이상할 때 어느 앱이 걸리는지 알리는 데 쓴다.
export const LIST = [
  ['golf', 'OPTIONS', '/db'], ['golf', 'OPTIONS', '/stt'], ['golf', 'OPTIONS', '/claude'], ['golf', 'OPTIONS', '/bay1/x.mp4'],
  ['golf', 'GET', '/db'], ['golf', 'GET', '/stt'], ['golf', 'GET', '/claude'], ['golf', 'GET', '/__list'],
  ['golf', 'GET', NONE], ['golf', 'HEAD', NONE], ['golf', 'GET', '/'], ['golf', 'GET', '/r/x'],
  ['pt', 'OPTIONS', '/pt-auth'], ['pt', 'GET', '/pt-auth'], ['pt', 'GET', '/pt-ib'], ['pt', 'GET', '/pt-usage'], ['pt', 'GET', '/pt-push'], ['pt', 'GET', '/pt-count'], ['pt', 'GET', '/stt?app=pt&v=2'],
  ['golf', 'POST', '/stt'], ['golf', 'POST', '/claude'], ['golf', 'PUT', NONE], ['golf', 'DELETE', NONE], ['golf', 'GET', '/r/rpt_deploy-check-none'],
  ['pt', 'POST', '/stt?app=pt&v=2'], ['pt', 'POST', '/pt-push'], ['pt', 'POST', '/pt-count'], ['pt', 'POST', '/pt-auth', '{"op":"ping"}', 'ping'], ['pt', 'POST', '/pt-auth', '{"op":"refresh"}', 'refresh'],
  ['pt', 'GET', '/__ver'],
];
export const nameOf = ([, m, p, , tail]) => m + ' ' + p + (tail ? ' ' + tail : '');
const KEEP = ['content-type', 'cache-control', 'access-control-allow-origin', 'access-control-max-age'], GROW = ['access-control-allow-headers', 'access-control-allow-methods'];

// /__ver 가 말하는 받아쓰기 엔진과 AI 모델 목록. 키 값이 제대로 이어졌는지가 여기에 드러난다
function lists(j) {
  const arr = (x) => (Array.isArray(x) ? x.map((y) => JSON.stringify(y)) : null);
  return { engines: arr(j.stt && j.stt.engines), cmp: arr(j.stt && j.stt.cmp), models: arr(j.claude && j.claude.models) };
}
// 답의 모양: 상태 번호, 앱이 보는 머리글, JSON 이면 칸 이름과 종류, 그리고 앱이 보고 갈라지는 error 글
function shape(status, headers, body) {
  const s = { status, h: {}, body: '' };
  KEEP.concat(GROW).forEach((k) => { s.h[k] = (headers.get(k) || '').toLowerCase(); });
  try { const j = JSON.parse(body); if (j && Number.isFinite(j.rev)) s.lists = lists(j); s.body = j && typeof j === 'object' ? Object.keys(j).sort().map((k) => k + ':' + (k === 'error' ? j[k] : typeof j[k])).join(',') : typeof j; } catch (e) { s.body = body ? 'text' : ''; }
  return s;
}
const words = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);
function same(a, b) {
  return a.status === b.status && a.body === b.body && KEEP.every((k) => a.h[k] === b.h[k])
    && GROW.every((k) => words(a.h[k]).every((w) => words(b.h[k]).indexOf(w) !== -1));   // 허용 목록은 늘어도 되고 줄면 안 된다
}
// 두 번 재어 얻은 답들이 같은가. 다른 요청을 "이름 (앞 -> 뒤)" 로 돌려준다. ok = 일부러 바꾼 것이라 견주지 않을 요청의 이름들
export function differ(before, after, ok = []) {
  const none = before['GET ' + NONE];
  return LIST.filter((x) => {
    const k = nameOf(x), a = before[k], b = after[k];
    if (!a || ok.indexOf(k) !== -1) return false;   // 올리기 전에도 답이 고르지 않던 요청은 견줄 수 없다
    if (k === 'GET /__ver') {   // 판 번호는 달라지는 것이 맞다. 목록에서 빠진 것만 본다
      if (!a.lists) return false;
      return !b || b.status !== 200 || !b.lists || Object.keys(a.lists).some((n) => a.lists[n] && b.lists[n] && a.lists[n].some((w) => b.lists[n].indexOf(w) === -1));
    }
    if (b && same(a, b)) return false;
    // 앞의 서버가 고장 난 답(5xx)을 주던 요청은 잣대가 못 된다. 되돌려도 고장 난 답으로 돌아갈 뿐이다. 501 은 "설정 안 됨"이라는 정해진 답이다
    if (b && a.status >= 500 && a.status !== 501) return false;
    // 예전 서버가 모르던 길(그 길을 GET 으로 물은 답이 없는 파일과 같음)이 생긴 것은 괜찮다. 생긴 길은 열쇠 없는 요청을 거절해야 한다(인사말 ping 만 받아 준다)
    const g = before['GET ' + (x[2].startsWith('/r/') ? '/r/x' : x[2])], unknown = none && g && x[2] !== NONE && g.status === none.status && g.body === none.body;
    return !(unknown && b && (x[4] === 'ping' ? b.status < 500 : [400, 401, 403, 404, 405, 410, 501].indexOf(b.status) !== -1));
  }).map((x) => {
    const k = nameOf(x), a = before[k], b = after[k];
    return (x[0] === 'golf' ? '골프 앱 ' : 'PT 앱 ') + k + ' (' + a.status + ' -> ' + (b ? b.status + (b.status === a.status ? ', 내용이 다름' : '') : '답 없음') + ')';
  });
}

export function makeAsk({ fetch, sleep }) {
  // 답이 없으면 null
  async function ask(base, m, p, body) {
    try {
      const r = await fetch(base + p, { method: m, headers: m === 'OPTIONS' ? PRE : body ? { 'content-type': 'application/json' } : m === 'PUT' ? { 'content-type': 'text/plain' } : {}, body, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20000) });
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
      for (const x of LIST) {
        const [, m, p, body] = x;
        for (let t = 0; t < 3; t++) {
          const r = await ask(base, m, p, body);
          if (r && !r.blocked) out[nameOf(x)] = shape(r.status, r.headers, r.body);
          if (r && (r.blocked || r.status < 500 || r.status === 501)) break;
          await sleep(1000);
        }
      }
      return out;
    },
  };
}
