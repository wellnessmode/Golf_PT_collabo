// 내셔널짐 PT 운동일지 전용 주소 — pt.nationalgym.kr
// ---------------------------------------------------------------
// 하는 일
//   PT 수업일지 앱과 회원 운동일지 화면을 내셔널짐 주소로 보여 준다.
//   파일은 지금처럼 깃허브 페이지에 두고, 이 워커가 그대로 받아서 내보낸다(파일 복사·DNS 이동 없음).
//     https://pt.nationalgym.kr/           → PT 수업일지 앱(트레이너용)
//     https://pt.nationalgym.kr/log/<id>   → 회원 운동일지(회원마다 고정 주소)
//     https://pt.nationalgym.kr/__ok       → 'ok' (앱이 이 주소가 열렸는지 확인할 때)
//
// 설치 (nationalgym.kr 이 들어 있는 Cloudflare 계정에서 — report-proxy 를 올린 계정)
//   1. Workers & Pages → Create → Worker → 이름 pt-proxy → Deploy
//   2. Edit code → 이 파일 전체 붙여넣기 → Deploy
//   3. Settings → Domains & Routes → Add → Custom domain → pt.nationalgym.kr
//   4. 휴대폰 브라우저로 https://pt.nationalgym.kr/__ok 를 열어 ok 가 보이면 끝
//
// 보안: GET/HEAD 만 통과. PT 앱 폴더(pt/)와 설정 파일(config.js) 말고는 내보내지 않는다(골프 앱 파일은 이 주소로 안 열림).
//       회원 운동일지 내용은 이 워커가 아니라 저장 서버(golf-pt-storage)에 있고, 화면이 직접 읽는다.

const UPSTREAM = 'https://wellnessmode.github.io/Golf_PT_collabo';
const APP_DIR = UPSTREAM + '/pt';
const LOG_RE = /^\/log\/[A-Za-z0-9_-]{22,64}\/?$/;
const PATH_RE = /^\/[A-Za-z0-9._\-\/]*$/;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (request.method !== 'GET' && request.method !== 'HEAD') return plain('Not found', 404);

    if (p === '/__ok') {
      return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
    }
    // 회원 운동일지: log.html 을 내보내되, 그 안의 상대 경로(css/·js/·../config.js)가 이 주소의 맨 위를 가리키게 한다
    if (LOG_RE.test(p)) {
      const r = await fetch(APP_DIR + '/log.html', { cf: { cacheTtl: 300 } });
      if (!r.ok) return plain('잠시 뒤 다시 열어 주세요.', 502);
      const html = (await r.text()).replace(/<head>/i, '<head>\n<base href="/">');
      return new Response(request.method === 'HEAD' ? null : html, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' }
      });
    }
    if (!PATH_RE.test(p) || p.indexOf('..') >= 0 || p.indexOf('//') >= 0) return plain('Not found', 404);
    // 설정 파일은 저장소 맨 위에 있다(앱은 ../config.js 로 부른다 — 이 주소에서는 /config.js)
    const target = p === '/config.js' ? UPSTREAM + '/config.js' : APP_DIR + (p === '/' ? '/' : p);
    const r = await fetch(target + url.search, { method: request.method, redirect: 'manual', cf: { cacheTtl: 120 } });
    if (r.status >= 300 && r.status < 400) {
      // 깃허브 페이지의 '폴더 주소에 / 붙이기' 이동은 이 주소 기준으로 바꿔 준다
      const loc = r.headers.get('location') || '';
      const rel = loc.indexOf(APP_DIR + '/') === 0 ? loc.slice(APP_DIR.length) : (loc.indexOf('/Golf_PT_collabo/pt/') === 0 ? loc.slice('/Golf_PT_collabo/pt'.length) : '');
      return rel ? Response.redirect(url.origin + rel, r.status === 301 ? 301 : 302) : plain('Not found', 404);
    }
    const h = new Headers(r.headers);
    h.set('x-content-type-options', 'nosniff');
    h.delete('set-cookie');
    return new Response(request.method === 'HEAD' ? null : r.body, { status: r.status, headers: h });
  },
};

function plain(t, status) {
  return new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
