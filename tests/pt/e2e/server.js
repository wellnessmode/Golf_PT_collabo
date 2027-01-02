/* PT 앱 E2E — 화면 파일 서버 + 저장 서버(워커) 흉내. 의존성 없음. 실제 서버로는 아무것도 나가지 않는다.
 *
 *   http://127.0.0.1:<port>/pt/           저장소의 화면 파일 그대로
 *   http://127.0.0.1:<port>/__w/<경로>     워커 흉내 (lib.js 가 화면의 fetch 를 이리로 돌린다. x-mock-host = 원래 부르려던 서버)
 *
 * script (시험이 바꾸는 값)
 *   mode        'scribe' 새 워커 + ElevenLabs 키 · 'groq' 새 워커, Groq 키만 · 'legacy' 지금 배포된 옛 워커
 *               legacy: GET /__ver → 404, /stt 는 주소 뒤의 ?app=pt&v=2 를 무시하고 {text} 만, /claude 는 claude-haiku-4-5 만 받는다
 *   aiHost      'pass' 받은 본문을 Anthropic 에 그대로 넘기는 AI 전용 서버 · 'legacy' 하이쿠만 · 'down' 끊김.   기본: legacy 모드면 'legacy', 아니면 'pass'
 *   stt         [답,…] 순서대로, 다 쓰면 sttDefault.   답 = {turns:[{sp,t}], dur} | {text} | {status, body} | {abort:true}.   mai = MAI 가 받아썼을 때의 글(없으면 같은 글)
 *   mai         새 동의서(5판) 회원의 차례(eng=v5)에서 첫 엔진인 Microsoft MAI(OpenRouter 열쇠를 넣은 서버). 없으면 그 열쇠가 없는 서버
 *               'ok' 받아쓴다 · 'fmt' WAV 가 아니면 형식을 거절한다 · 'nowav' WAV 도 까닭 없이 거절한다 · 'q' 잔액이 없다 · 'key' 열쇠가 틀리다 · 'slow' maiMs 동안 답하지 않아 다음 엔진이 받아쓴다
 *   maiMs       MAI 가 답하는 데 걸리는 시간(ms)
 *   v5          false: 그 차례를 모르는 앞선 서버(/__ver 에 stt.order 가 없다). 앱이 여기로 eng=v5 를 보내면 실패다
 *   organize    [답,…] 수업 정리, 다 쓰면 마지막 것 되풀이.   plan: 같은 방식(다음 수업 계획).   fix: 말로 고치기(운동 카드 한 장)
 *               답 = {json} | {status, body} | {cut:'<이 글자까지 보내고>', clean:bool} | {abort:true} | {stop:'refusal'|…}
 *   mid         [답,…] 수업 중간 정리, 다 쓰면 마지막 것 되풀이. 없으면 그 길을 알리지 않는 서버다(앱이 물으면 실패)
 *   cutAll      true 인 동안: 흘려보내는 답은 중간에 끊고, 나머지 /claude 는 연결을 끊는다
 *   v2Fail      {status, body}: 있는 동안 새 모델 요청은 어느 서버로 가든, 무엇을 묻든 모두 이 답이다(Anthropic 이 거절하거나 붐비는 때). only:'opus' 면 그 모델만
 *   models      저장 서버가 허용하는 새 모델(서버 변수 PT_AI_MODELS 흉내). 없으면 전부. /__ver 가 이 목록을 알리고 저장 서버의 /claude 가 그 밖의 모델을 400 으로 거절한다(AI 전용 서버는 그대로 전부 받는다)
 *   push        false 면 녹음 끊김 알림 길이 없는 옛 저장 서버(/__ver 에 push 가 없고 /pt-push 는 404). 2 면 사파리에서 하는 녹음도 지켜보는 서버(far)
 *   far         사파리의 녹음을 알릴 폰의 수(기본 0).   farLast: 그 폰들에 마지막으로 보낸 알림의 결과
 *   pushFail    { op: 상태 } 그 요청에 이 상태로 답한다(0 이면 연결을 끊는다).   pushLast: sub 답의 last(마지막 알림의 결과)
 *               /pt-push 로 온 것은 requests('pt-push') 에 r.op 와 r.push(토큰을 뺀 본문)로 남는다. 알림은 보내지 않는다(flow-zi 가 브라우저에 직접 넣는다)
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const V2_MODELS = ['claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-5-5'];
const LEGACY_MODEL = 'claude-haiku-4-5';
const V2_BODY = ['model', 'max_tokens', 'system', 'messages', 'output_config', 'stream'];   // 이 밖의 칸은 Anthropic 이 400 으로 거절하거나 앱이 보내면 안 되는 것
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const ORG = '당신은 퍼스널 트레이닝 수업 기록', PLAN = '당신은 퍼스널 트레이닝 다음 수업 계획', FIX = '당신은 퍼스널 트레이닝 운동 카드 한 장', MID = '당신은 퍼스널 트레이닝 수업을 옆에서';
// 브라우저가 스스로 붙이는 머리말(CORS 허용 목록과 견줄 때 뺀다)
const BROWSER = new Set(['accept', 'accept-encoding', 'accept-language', 'cache-control', 'pragma', 'connection', 'content-length', 'transfer-encoding', 'cookie', 'host', 'origin', 'referer', 'user-agent', 'dnt', 'priority', 'range', 'if-none-match', 'if-modified-since', 'upgrade-insecure-requests', 'x-mock-host']);
const SIMPLE_CT = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

function read(root, rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
// 계정 이름은 저장소의 워커 소스에서 읽는다(이 시험 파일에는 실제 이름을 적지 않는다)
function accounts(root) {
  const src = read(root, 'worker/golf-pt-storage-worker.js');
  const u = /const PT_USERS\s*=\s*\[([^\]]*)\]/.exec(src), a = /const PT_ADMIN_USER\s*=\s*'([^']*)'/.exec(src);
  const users = u ? u[1].split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : [];
  if (!users.length) throw new Error('worker 소스에서 PT_USERS 를 읽지 못했습니다');
  return { users, admin: a ? a[1] : users[0] };
}
function corsList(root, file) {
  const m = /'Access-Control-Allow-Headers'\s*:\s*'([^']*)'/.exec(read(root, file));
  return (m ? m[1] : '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}
// 답이 요청에 담긴 JSON schema 에 맞는지(진짜 서버는 schema 를 강제한다). 어긋난 첫 자리를 돌려준다.
function schemaDiff(sc, v, at) {
  at = at || '$';
  if (!sc || typeof sc !== 'object') return at + ': schema 가 없습니다';
  const types = [].concat(sc.type || []), t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  const fits = types.some((x) => x === t || (x === 'integer' && t === 'number' && Number.isInteger(v)));
  if (types.length && !fits) return at + ': ' + t + ' 인데 ' + types.join('|') + ' 이어야 합니다';
  if (sc.enum && sc.enum.indexOf(v) < 0) return at + ': ' + v + ' 는 enum 에 없습니다';
  if (t === 'object') {
    const p = sc.properties || {};
    if (sc.additionalProperties !== false) return at + ': additionalProperties:false 가 없습니다';
    for (const k of Object.keys(p)) if ((sc.required || []).indexOf(k) < 0) return at + '.' + k + ': required 에 없습니다';
    for (const k of sc.required || []) if (!(k in v)) return at + '.' + k + ': 답에 없습니다';
    for (const k of Object.keys(v)) { if (!(k in p)) return at + '.' + k + ': schema 에 없는 칸입니다'; const d = schemaDiff(p[k], v[k], at + '.' + k); if (d) return d; }
  }
  if (t === 'array') for (let i = 0; i < v.length; i++) { const d = schemaDiff(sc.items, v[i], at + '[' + i + ']'); if (d) return d; }
  return '';
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 진짜 Messages API 와 같은 순서의 SSE. 생각(thinking) 조각에는 그럴듯한 JSON 을 넣어 둔다: 앱은 글 조각만 읽어야 한다.
// cutAt >= 0 이면 글을 거기까지만 싣고 끝맺음(message_delta, message_stop)이 없다.
function sseBytes(model, text, stop, usage, cutAt) {
  const ev = (o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n', cut = cutAt >= 0, body = cut ? text.slice(0, cutAt) : text;
  let s = ev({ type: 'message_start', message: { id: 'msg_e2e', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: usage.input_tokens, output_tokens: 1 } } }) +
    ev({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }) + ev({ type: 'ping' }) +
    ev({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '{"exercises":[{"name":"생각 속 운동"}]}' } }) +
    ev({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'c2ln' } }) + ev({ type: 'content_block_stop', index: 0 }) +
    ev({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } });
  for (let i = 0, n; i < body.length; i += n) { n = 7 + (i * 31) % 40; s += ev({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: body.slice(i, i + n) } }); if (i % 5 === 0) s += ev({ type: 'ping' }); }
  if (!cut) s += ev({ type: 'content_block_stop', index: 1 }) + ev({ type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } }) + ev({ type: 'message_stop' });
  return Buffer.from(s, 'utf8');
}
function pieces(buf, seed) {
  const out = []; let k = seed * 7 + 3;
  for (let at = 0; at < buf.length;) { k = (Math.imul(k, 1103515245) + 12345) & 0x7fffffff; const n = 1 + (k >> 8) % 700; out.push(buf.subarray(at, at + n)); at += n; }
  return out;
}
const kindOf = (sys) => { const s = String(sys || ''); return s.indexOf(ORG) === 0 ? 'organize' : s.indexOf(PLAN) === 0 ? 'plan' : s.indexOf(FIX) === 0 ? 'fix' : s.indexOf(MID) === 0 ? 'mid' : 'other'; };

function start(opt) {
  const root = path.resolve(opt.root);
  const ACC = accounts(root), cors = corsList(root, 'worker/golf-pt-storage-worker.js'), corsAi = corsList(root, 'worker/golf-pt-ai-worker.js');
  const t0 = Date.now();
  const st = {
    requests: [], statics: [], complaints: [], objects: new Map(), tokens: new Map(), push: new Map(), pw: {}, n: 0,
    script: { mode: 'scribe', aiHost: '', stt: [], sttDefault: { text: '' }, organize: [], plan: [], fix: [], cutAll: false }
  };
  const S = () => st.script;
  const complain = (s) => { st.complaints.push(s); };

  function rec(req, route, p, body) {
    const h = req.headers, u = new URL(req.url, 'http://x');
    const r = { n: ++st.n, t: Date.now() - t0, route, method: req.method, path: p, search: u.search, host: h['x-mock-host'] || '', headers: Object.assign({}, h), size: body.length, status: 0 };
    ['x-api-key', 'x-pt-token', 'x-staff-token', 'x-admin-key', 'authorization'].forEach((k) => { if (r.headers[k]) r.headers[k] = '<set>'; });   // 값은 남기지 않는다
    if (h['x-stt-prompt']) { try { r.prompt = decodeURIComponent(h['x-stt-prompt']); } catch (e) { r.prompt = h['x-stt-prompt']; } }
    if (/json/.test(h['content-type'] || '') || route === 'claude') r.text = body.toString('utf8');
    st.requests.push(r);
    return r;
  }
  function send(res, r, status, obj, headers) {
    const out = Buffer.isBuffer(obj) ? obj : Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj));
    if (r) r.status = status;
    res.writeHead(status, Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store', 'content-length': out.length }, headers || {}));
    res.end(out);
  }
  function drop(res, r, note) { r.status = 0; r.note = note; res.destroy(); }
  const storageOf = (r) => !opt.aiHost || r.host !== opt.aiHost;
  function user(req) { const c = st.tokens.get(req.headers['x-pt-token'] || ''); return c && c.exp > Date.now() ? c.u : ''; }
  function issue(u) { const tok = 'ptk1.' + crypto.randomBytes(18).toString('base64url'), exp = Date.now() + 30 * 86400000; st.tokens.set(tok, { u, exp }); return { token: tok, exp }; }
  const next = (q, d) => (q.length > 1 ? q.shift() : q.length ? q[0] : d);

  // ---------- GET /__ver ----------
  function ver(req, res, r) {
    if (S().mode === 'legacy') return send(res, r, 404, { error: 'not found' });
    if (req.method !== 'GET') return send(res, r, 405, { error: 'use GET' });
    return send(res, r, 200, { build: 'repo', rev: S().v5 === false ? 2026122501 : 2026122604, stt: Object.assign({ v: 2, engines: S().mode === 'scribe' ? ['scribe', 'groq'] : ['groq'] }, S().cmp ? { cmp: Object.keys(S().cmp) } : {}, S().v5 === false ? {} : { order: order(), bad: S().mai ? st.bad || null : null }), claude: { v: 2, stream: true, models: S().models || V2_MODELS }, push: S().push === false ? undefined : { v: S().push > 1 ? S().push : 1 }, mid: S().mid ? { v: 1 } : undefined });
  }

  // ---------- POST /stt ----------
  // eng=v5 의 차례: OpenRouter 열쇠(script.mai)로 MAI 와 ElevenLabs, ElevenLabs 열쇠(mode 'scribe')로 ElevenLabs, 그리고 Groq
  function order() { return [].concat(S().mai ? ['mai'] : [], S().mai || S().mode === 'scribe' ? ['scribe'] : [], ['large', 'turbo']); }
  // 돈이 드는 엔진은 로그인한 PT 앱만 쓴다(진짜 서버의 규칙). 앞선 서버(v5: false)에는 그 규칙이 없다
  const paid = (k) => k !== 'large' && k !== 'turbo';
  // 진짜 서버처럼: MAI 가 받아쓰지 못하면 까닭을 miss 에 적고 다음 엔진으로 간다. 돌려주는 값 = 받아쓴 엔진
  async function v5(r, miss, login) {
    if (!login && paid(order()[0])) { miss.push({ k: order()[0], st: 401, w: 'login' }); return 'whisper-large-v3'; }
    const m = S().mai, wav = r.head === 'RIFF', el = S().mode === 'scribe' ? 'scribe_v3' : 'elevenlabs/scribe-v3';
    if (!m) return S().mode === 'scribe' ? el : 'whisper-large-v3';
    if (S().maiMs) await sleep(S().maiMs);
    if (m === 'ok' || (m === 'fmt' && wav)) return 'microsoft/mai-transcribe-2.5';
    miss.push({ fmt: { k: 'mai', st: 400, fmt: 1 }, nowav: wav ? { k: 'mai', st: 400 } : { k: 'mai', st: 400, fmt: 1 }, q: { k: 'mai', st: 402, q: 1 }, key: { k: 'mai', st: 401, w: 'key' }, slow: { k: 'mai', st: 0 } }[m]);
    return (m === 'q' || m === 'key') && S().mode !== 'scribe' ? 'whisper-large-v3' : el;   // 잔액과 열쇠는 OpenRouter 의 것: 거기를 거치는 ElevenLabs 도 함께 못 쓴다
  }
  // 진짜 서버처럼: 앞 엔진의 마지막 거절(돈·열쇠)을 기억해 두고 /__ver 로 알린다. 그 엔진이 받아쓰면 지운다
  function mark(miss, by) {
    const x = miss.filter((k) => k.k === 'mai' && k.w !== 'login')[0];
    if (x && (x.q || x.w === 'key')) st.bad = { k: 'mai', w: x.q ? 'q' : 'key', at: Date.now(), by }; else if (!x && /mai/.test(by)) st.bad = null;
  }
  async function stt(req, res, r, body) {
    if (req.method !== 'POST') return send(res, r, 405, { error: 'use POST' });
    if (!req.headers['x-api-key']) return send(res, r, 401, { error: 'unauthorized' });
    if (!body.length) return send(res, r, 400, { error: 'empty audio' });
    r.sha = crypto.createHash('sha1').update(body).digest('hex'); r.head = body.slice(0, 4).toString('latin1');
    const q = new URL(req.url, 'http://x').searchParams, v2 = S().mode !== 'legacy' && q.get('app') === 'pt';
    if (q.get('hint') === '1') { r.hint = String(r.prompt || '').split('|').filter(Boolean); if (!r.hint.length) complain('알려 줄 말 없이 hint=1 을 붙였습니다'); if (q.get('eng') !== 'v5') complain('낱말 목록을 받지 않는 길로 알려 줄 말을 보냈습니다'); }
    r.eng = q.get('eng') || ''; r.login = !!user(req); const login = r.login || S().v5 === false;
    if (S().mode === 'legacy' && req.headers['x-pt-token']) { r.eng = q.get('eng') || ''; return drop(res, r, 'cors'); }   // 옛 서버는 이 머리말을 허용하지 않아 브라우저가 요청을 막는다
    if (v2 && q.has('cmp') && S().cmp) return !login && paid(q.get('cmp')) ? send(res, r, 403, { error: 'stt-login' }) : cmp(res, r, q.get('cmp'));
    const by5 = v2 && r.eng === 'v5', miss = [];
    if (r.eng === 'v5' && (S().mode === 'legacy' || S().v5 === false)) complain('새 차례(eng=v5)를 모르는 서버로 그 요청을 보냈습니다');
    const e5 = by5 ? await v5(r, miss, login) : '', again = miss.some((x) => x.fmt);   // 형식을 거절했으면 앱이 같은 구간을 WAV 로 다시 보낸다 → 그때도 같은 답을 주게 남겨 둔다
    if (by5) mark(miss, e5);
    const it = !S().stt.length ? S().sttDefault : again ? S().stt[0] : S().stt.shift();
    if (it.abort) return drop(res, r, 'abort');
    if (it.status && it.status !== 200) return send(res, r, it.status, Object.assign({}, it.body || { error: 'mock' }, by5 ? { miss } : {}));
    const mai = /mai/.test(e5), said = mai && it.mai ? [{ t: it.mai }] : it.turns || (it.text ? [{ t: it.text }] : []);
    const text = said.map((x) => x.t).join(' '), turns = mai && text ? [{ t: text }] : said;   // MAI 는 말한 사람을 나누지 않는다
    r.reply = text;
    if (!v2) return send(res, r, 200, { text });
    const dur = it.dur === null ? null : it.dur || 10;
    r.engine = e5 || (S().mode === 'scribe' && r.eng !== 'groq' && login ? 'scribe_v3' : 'whisper-large-v3');
    const scribe = /scribe/.test(r.engine);
    return send(res, r, 200, Object.assign({ v: 2, text, engine: r.engine, dur, ev: [], kept: turns.length, dropped: 0, tried: miss.map((x) => ({ e: 'microsoft/mai-transcribe-2.5', st: x.st, ms: 30 })).concat({ e: r.engine, st: 200, ms: 40 }),
      turns: turns.map((x, i) => { const o = { s: Math.round(dur * i / turns.length * 10) / 10, e: Math.round(dur * (i + 1) / turns.length * 10) / 10, t: x.t }; if (scribe) o.sp = x.sp || 0; return o; }) }, by5 ? { miss } : {}, mai ? { usd: 0.0075, words: 300 + (r.hint || []).length } : {}, mai && r.hint ? { hint: r.hint.length } : {}));
  }

  // 받아쓰기 비교: script.cmp = { 엔진: 답 | 답의 차례(배열) }. 답 = { text, ms, wait } 또는 { fail: tried 의 한 줄 }. rd = Groq 의 하루 요청 한도, usd = 이 요청에 든 값
  async function cmp(res, r, id) {
    r.cmp = id; r.wav = r.head === 'RIFF';
    if (!Object.prototype.hasOwnProperty.call(S().cmp, id)) return send(res, r, 501, { error: 'stt-cmp-off', cmp: Object.keys(S().cmp) });
    const a = S().cmp[id], it = Array.isArray(a) ? next(a, { text: '' }) : a, e = { scribe: 'scribe_v3', large: 'whisper-large-v3', turbo: 'whisper-large-v3-turbo' }[id] || id;
    if (it.wait) await sleep(it.wait);
    if (it.fail) return send(res, r, 502, { error: 'stt-cmp-failed', cmp: id, tried: [Object.assign({ e, st: 0, ms: 5 }, it.fail)] });
    return send(res, r, 200, { v: 2, cmp: id, text: it.text, engine: e, dur: 20, ev: [], kept: 1, dropped: 0, usd: it.usd, tried: [Object.assign({ e, st: 200, ms: it.ms || 900 }, it.rd ? { rd: it.rd } : {})], turns: it.text ? [{ s: 0, e: 20, t: it.text }] : [] });
  }

  // ---------- POST /claude ----------
  function checkV2(b, r) {
    Object.keys(b).forEach((k) => { if (V2_BODY.indexOf(k) < 0) complain('/claude v2 본문에 보내면 안 되는 칸: ' + k); });
    const last = b.messages[b.messages.length - 1];
    if (!last || last.role !== 'user') complain('/claude v2 요청이 assistant 첫머리(prefill)로 끝납니다');
    const oc = b.output_config;
    if (!oc || ['low', 'medium', 'high', 'xhigh', 'max'].indexOf(oc.effort) < 0) complain('/claude v2 요청의 output_config.effort 가 올바르지 않습니다');
    r.v2 = true;
  }
  async function claude(req, res, r, body) {
    if (req.method !== 'POST') return send(res, r, 405, { error: 'use POST' });
    if (!req.headers['x-api-key']) return send(res, r, 401, { error: 'unauthorized' });
    let b; try { b = JSON.parse(body.toString('utf8')); } catch (e) { return send(res, r, 400, { error: 'bad json' }); }
    r.json = b;
    const storage = storageOf(r), aiHost = S().aiHost || (S().mode === 'legacy' ? 'legacy' : 'pass');
    r.kind = kindOf(b.system);
    if (!storage && aiHost === 'down') return drop(res, r, 'down');
    const v2ok = storage ? S().mode !== 'legacy' : aiHost === 'pass';
    const isV2 = V2_MODELS.indexOf(b.model) >= 0 && (!storage || !S().models || S().models.indexOf(b.model) >= 0);
    if (b.model !== LEGACY_MODEL && !(isV2 && v2ok)) return send(res, r, 400, { error: 'model not allowed', detail: '허용 모델: ' + LEGACY_MODEL });
    if (isV2 && storage && !user(req)) return send(res, r, 400, { error: 'model not allowed', detail: '로그인 토큰이 없습니다' });
    if (!Array.isArray(b.messages) || !b.messages.length) return send(res, r, 400, { error: 'unsupported content' });
    if (isV2) checkV2(b, r);
    else if (b.output_config) complain('claude-haiku-4-5 요청에 output_config 가 있습니다');
    if (isV2 && S().v2Fail && (!S().v2Fail.only || String(b.model).indexOf(S().v2Fail.only) >= 0)) return send(res, r, S().v2Fail.status, S().v2Fail.body);
    // 이 서버까지 온 요청만 답 순서를 쓴다(거절된 것은 쓰지 않는다)
    if (r.kind === 'mid' && !S().mid) complain('수업 중간 정리를 알리지 않은 서버로 물었습니다');
    if (r.kind === 'mid' && b.stream) complain('수업 중간 정리는 흘려받지 않는다(토큰을 서버가 센다)');
    const src = r.kind === 'organize' ? S().organize : r.kind === 'plan' ? S().plan : r.kind === 'fix' ? S().fix : r.kind === 'mid' ? S().mid || [] : [{ text: '확인' }];
    let it = S().cutAll ? { abort: true } : next(src, { status: 500, body: { error: 'mock: ' + r.kind + ' 답을 정하지 않았습니다' } });
    if (S().cutAll && b.stream === true && storage && isV2) it = Object.assign({}, src[0], { cut: S().cutAll === true ? 0.5 : S().cutAll });
    if (it.abort) return drop(res, r, 'abort');
    if (it.delay) await sleep(it.delay);
    if (it.status && it.status !== 200) return send(res, r, it.status, it.body || { error: 'mock' });
    if (isV2 && it.json) {
      const f = b.output_config && b.output_config.format, d = f && f.type === 'json_schema' ? schemaDiff(f.schema, it.json) : 'output_config.format 이 없습니다';
      if (d) complain('/claude ' + r.kind + ' 답과 schema 가 다릅니다 — ' + d);
    }
    let text = it.json !== undefined ? JSON.stringify(it.json) : String(it.text || '');
    const stop = it.stop || 'end_turn', usage = { input_tokens: Math.ceil(body.length / 3), output_tokens: Math.ceil(text.length / 2) + 900 };
    if (!isV2) {   // 하이쿠: 앱이 정한 첫머리("{") 뒤부터 이어서 쓴다
      const l = b.messages[b.messages.length - 1], pre = l.role === 'assistant' ? String(l.content) : '';
      r.prefill = pre;
      if (pre && text.indexOf(pre) === 0) text = text.slice(pre.length);
      return send(res, r, 200, { id: 'msg_' + r.n, type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text }], stop_reason: stop, usage });
    }
    if (b.stream === true && storage) return stream(res, r, b.model, text, stop, usage, it);
    // 흘려보내지 않는 답. AI 전용 서버는 Anthropic 의 답을 그대로 넘기므로 생각(thinking) 조각이 앞에 있고, 저장 서버는 글 조각만 남긴다.
    if (b.stream === true) complain('AI 전용 서버로 stream:true 를 보냈습니다(그 서버는 끝까지 모아서 JSON 이라고 돌려줍니다)');
    const content = (storage ? [] : [{ type: 'thinking', thinking: '', signature: 'c2ln' }]).concat([{ type: 'text', text }]);
    return send(res, r, 200, { id: 'msg_' + r.n, type: 'message', role: 'assistant', model: b.model, content, stop_reason: stop, usage });
  }
  // SSE 를 아무 데서나(한글 한 글자 가운데, data: 줄 가운데) 끊어 여러 조각으로 보낸다.
  async function stream(res, r, model, text, stop, usage, it) {
    const cutAt = !it.cut ? -1 : typeof it.cut === 'number' ? Math.floor(text.length * it.cut) : text.indexOf(it.cut) + String(it.cut).length;
    const parts = pieces(sseBytes(model, text, stop, usage, cutAt), r.n);
    r.status = 200; r.streamed = true; r.cut = cutAt >= 0; r.chunks = parts.length;
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' });
    if (res.socket) res.socket.setNoDelay(true);
    for (const p of parts) { if (res.destroyed) return; res.write(p); await sleep(1); }
    if (cutAt >= 0 && !it.clean) { await sleep(30); r.note = 'cut'; res.destroy(); return; }
    if (cutAt >= 0) r.note = 'cut-clean';
    res.end();
  }

  // ---------- POST /pt-auth · 그 밖 ----------
  function auth(req, res, r, body) {
    r.text = '';   // 비밀번호가 들어 있다
    if (req.method !== 'POST') return send(res, r, 405, { error: 'use POST' });
    let b; try { b = JSON.parse(body.toString('utf8')); } catch (e) { return send(res, r, 400, { error: 'bad json' }); }
    const u = ACC.users.indexOf(b.u) >= 0 ? b.u : '', own = st.pw[u];
    r.op = b.op;
    if (b.op === 'ping') return send(res, r, 200, { ok: true, ready: true });
    if (b.op === 'refresh') { const c = user(req); return c ? send(res, r, 200, Object.assign({ ok: true, u: c }, issue(c))) : send(res, r, 401, { error: 'unauthorized' }); }
    if (!u) return send(res, r, 400, { error: 'bad request' });
    if (b.op === 'state') return send(res, r, 200, { ok: true, u, first: !own });
    if (b.op === 'login') { if (!own) return send(res, r, 200, { ok: true, u, must: true, first: true }); return b.p === own ? send(res, r, 200, Object.assign({ ok: true, u, must: false }, issue(u))) : send(res, r, 401, { error: 'bad-password' }); }
    if (b.op === 'change' && !own && String(b.n || '').length >= 6) { st.pw[u] = b.n; return send(res, r, 200, Object.assign({ ok: true, u, must: false }, issue(u))); }
    return send(res, r, 400, { error: 'bad op' });
  }
  // ---------- POST /pt-push (녹음 끊김 알림) ----------
  // 화면이 약속대로 보내는지 본다. 답은 진짜 서버와 같은 모양이다
  const vapid = crypto.createECDH('prime256v1').generateKeys().toString('base64url');
  const PUSH_HOST = /^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
  function push(req, res, r, body) {
    if (S().mode === 'legacy' || S().push === false) { complain('알림 길이 없는 서버로 /pt-push 를 보냈습니다'); return send(res, r, 404, { error: 'not found' }); }
    if (req.method !== 'POST') return send(res, r, 405, { error: 'use POST' });
    const wrong = (s) => { complain('/pt-push ' + (r.op || '') + ': ' + s); return send(res, r, 400, { error: 'bad-request' }); };
    // 화면이 사라지는 순간에 나가는 요청이라 미리 묻는 요청(preflight)이 생기면 안 된다
    const extra = Object.keys(req.headers).filter((k) => !BROWSER.has(k) && k.indexOf('sec-') !== 0 && k !== 'content-type' && k !== 'x-mock-host');
    if (!/^text\/plain\b/.test(req.headers['content-type'] || '') || extra.length) complain('/pt-push 에 미리 묻는 요청이 생깁니다: ' + req.headers['content-type'] + ' ' + extra.join(','));
    let b; try { b = JSON.parse(body.toString('utf8')); } catch (e) { return wrong('JSON 이 아닙니다'); }
    r.op = b.op; r.push = Object.assign({}, b); delete r.push.t;   // 로그인 토큰은 남기지 않는다
    if (body.length > 6144) return wrong('6KB 를 넘습니다: ' + body.length);
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(b.dev || '')) return wrong('dev 가 올바르지 않습니다');
    const c = st.tokens.get(b.t || ''), fail = (S().pushFail || {})[b.op], far = b.far === 1;
    if ((b.op === 'far' || 'far' in b) && !(S().push > 1 && far)) return wrong('사파리의 녹음을 모르는 서버에 far 를 보냈거나 far 가 올바르지 않습니다: ' + b.far);
    if (!c || c.exp <= Date.now()) return send(res, r, 401, { error: 'unauthorized' });
    if (fail === 0) return drop(res, r, 'abort');
    if (fail) return send(res, r, fail, { error: 'mock' });
    if (/^(hid|back|beat|end)$/.test(b.op) && !/^[A-Za-z0-9_-]{8,28}$/.test(b.run || '')) return wrong('run 이 올바르지 않습니다: ' + b.run);
    if ((b.op === 'hid' || b.op === 'back') && !(Number.isInteger(b.n) && b.n > (far && b.op === 'back' ? -1 : 0))) return wrong('n 이 올바르지 않습니다: ' + b.n);
    const known = far ? S().far > 0 : st.push.get(b.dev);
    if (b.op === 'far') return send(res, r, 200, { ok: 1, n: S().far || 0, last: S().farLast || null });
    if (far && b.op === 'test') { if (!(b.wait >= 0 && b.wait <= 15)) return wrong('wait 가 올바르지 않습니다'); if (known) S().farLast = { st: 201, at: Date.now(), kind: 'test' }; return send(res, r, 200, known ? { ok: 1, n: S().far } : { ok: 0, st: 0, sub: false }); }
    if (b.op === 'key') return send(res, r, 200, { ok: 1, key: vapid });
    if (b.op === 'sub') {
      const u = b.sub || {}, k = u.keys || {}, len = (x) => Buffer.from(String(x || ''), 'base64url').length;
      if (!/^https:/.test(u.endpoint || '') || !PUSH_HOST.test(new URL(u.endpoint).hostname) || len(k.p256dh) !== 65 || len(k.auth) !== 16) return wrong('sub 이 올바르지 않습니다');
      st.push.set(b.dev, { u: c.u, last: known ? known.last : null });
      return send(res, r, 200, { ok: 1, last: S().pushLast || st.push.get(b.dev).last });
    }
    if (b.op === 'unsub') { st.push.delete(b.dev); return send(res, r, 200, { ok: 1 }); }
    if (b.op === 'test') { if (!(b.wait >= 0 && b.wait <= 15)) return wrong('wait 가 올바르지 않습니다'); if (!known) return send(res, r, 200, { ok: 0, st: 0, sub: false }); known.last = { st: 201, at: Date.now(), kind: 'test' }; return send(res, r, 200, b.wait ? { ok: 1 } : { ok: 1, st: 201 }); }
    if (b.op === 'hid') return /^(hide|mute)$/.test(b.why) ? send(res, r, 200, { ok: 1 }) : wrong('why 가 올바르지 않습니다: ' + b.why);
    if (b.op === 'beat') return /^(rec|mute)$/.test(b.st) && b.q > 0 && b.n >= 0 ? send(res, r, 200, { ok: 1, sub: !!known }) : wrong('beat 가 올바르지 않습니다');
    return b.op === 'back' || b.op === 'end' ? send(res, r, 200, { ok: 1 }) : wrong('모르는 op');
  }
  function object(req, res, r, body) {
    const key = decodeURIComponent(r.path.slice(1)); r.key = key;
    if (req.method === 'GET' || req.method === 'HEAD') { const o = st.objects.get(key), no = req.method === 'HEAD'; return o ? send(res, r, 200, no ? '' : o.body, { 'content-type': o.ct }) : send(res, r, 404, no ? '' : { error: 'not found' }); }
    if (!req.headers['x-api-key']) return send(res, r, 401, { error: 'unauthorized' });
    const media = /^ptm\/[A-Za-z0-9_-]{8,64}\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9_-]{1,80}\.(jpg|mp4|webm)$/.test(key);   // 동작 사진·영상
    if (!media && !/^(ptr|pti)\/[A-Za-z0-9_-]{22,64}\.json$/.test(key)) { complain('허용되지 않은 저장 경로: ' + key); return send(res, r, 400, { error: 'key not allowed' }); }
    if (media && req.method === 'PUT') { const ct = req.headers['content-type']; if (!/^(image\/jpeg|video\/mp4|video\/webm)$/.test(ct) || body.length > 10 * 1024 * 1024) { complain('사진·영상의 형식이나 크기가 올바르지 않습니다: ' + ct + ' ' + body.length); return send(res, r, 400, { error: 'content type not allowed' }); } st.objects.set(key, { ct, body }); return send(res, r, 200, { ok: true, key }); }
    if (req.method === 'PUT') { st.objects.set(key, { ct: req.headers['content-type'], body }); try { r.json = JSON.parse(body.toString('utf8')); } catch (e) { complain('저장한 JSON 을 읽을 수 없습니다'); } return send(res, r, 200, { ok: true, key }); }
    if (req.method === 'DELETE') { st.objects.delete(key); return send(res, r, 200, { ok: true }); }
    return send(res, r, 405, { error: 'method not allowed' });
  }

  async function mock(req, res, u, body) {
    const p = u.pathname.slice(4) || '/', name = p.split('/')[1];
    const route = { __ver: 'ver', stt: 'stt', claude: 'claude', 'pt-auth': 'pt-auth', 'pt-ib': 'pt-ib', 'pt-usage': 'pt-usage', 'pt-push': 'pt-push', 'pt-look': 'pt-look', 'pt-words': 'pt-words', 'pt-job': 'pt-job', __ok: 'ok' }[name] || 'object';
    const r = rec(req, route, p, body);
    // 브라우저는 여기서 같은 주소로 부르므로 CORS 검사를 하지 않는다 → 서버의 허용 목록과 직접 견준다(어기면 진짜처럼 연결이 끊긴다)
    const allow = storageOf(r) ? cors : corsAi;
    const badH = Object.keys(req.headers).filter((k) => !BROWSER.has(k) && k.indexOf('sec-') !== 0 && !(k === 'content-type' && SIMPLE_CT.indexOf(String(req.headers[k]).split(';')[0]) >= 0) && allow.indexOf(k) < 0);
    if (badH.length) { complain('CORS 허용 목록에 없는 머리말: ' + badH.join(', ') + ' → ' + r.host + p); return drop(res, r, 'cors'); }
    if (opt.real) {   // flow-h: 흉내 대신 저장소의 진짜 워커 코드가 답한다
      if (route === 'claude') { try { r.json = JSON.parse(r.text); r.kind = kindOf(r.json.system); } catch (e) { } }
      if (route === 'pt-auth') r.text = '';
      return opt.real(req, res, u, body, r, storageOf(r));
    }
    if (route === 'pt-look' || route === 'pt-words' || route === 'pt-job') { complain('그 길을 알리지 않은 서버로 ' + p + ' 를 보냈습니다'); return send(res, r, 404, { error: 'not found' }); }   // 이 세 길은 진짜 워커로만 본다(flow-zzc, flow-zzl)
    if (route === 'ver') return ver(req, res, r);
    if (route === 'stt') return stt(req, res, r, body);
    if (route === 'claude') return claude(req, res, r, body);
    if (route === 'pt-auth') return auth(req, res, r, body);
    if (route === 'pt-push') return push(req, res, r, body);
    if (route === 'pt-ib') return user(req) ? send(res, r, 200, { ok: true, codes: [] }) : send(res, r, 401, { error: 'unauthorized' });
    if (route === 'pt-usage') return send(res, r, 200, { ok: true, since: '2026-12-01', days: [] });
    if (route === 'ok') return send(res, r, 404, { error: 'not found' });   // pt.nationalgym.kr 은 아직 연결 전
    return object(req, res, r, body);
  }
  function file(req, res, u) {
    if (u.pathname === '/__blank') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><title>.</title>'); }
    st.statics.push(req.url);
    let f = path.join(root, decodeURIComponent(u.pathname));
    if (f !== root && f.indexOf(root + path.sep) !== 0) { res.writeHead(403); return res.end(); }
    if (/\/$/.test(u.pathname)) f = path.join(f, 'index.html');
    fs.readFile(f, (e, buf) => {
      if (e) { complain('화면 파일이 없습니다: ' + u.pathname); res.writeHead(404); return res.end('404'); }
      // 시험에서는 저장 서버가 앱과 같은 주소에 있어, 서비스 워커가 그리로 가는 것까지 받아 머리말(로그인) 없이 다시 보낸다. swPass 면 진짜처럼 남의 주소로 보게 한다
      if (S().swPass && u.pathname === '/pt/sw.js') { const s = buf.toString('utf8'), x = s.replace('if (url.origin !== self.location.origin)', "if (url.origin !== self.location.origin || url.pathname.indexOf('/__w/') === 0)"); if (x === s) complain('sw.js 의 다른 주소를 지나치는 줄을 찾지 못했습니다'); buf = Buffer.from(x); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-length': buf.length }); res.end(buf);
    });
  }
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1'), parts = [];
    req.on('data', (c) => parts.push(c)); req.on('error', () => { }); res.on('error', () => { });
    req.on('end', () => {
      const body = Buffer.concat(parts);
      Promise.resolve().then(() => (u.pathname.indexOf('/__w/') === 0 ? mock(req, res, u, body) : file(req, res, u)))
        .catch((e) => { complain('mock 오류: ' + (e && e.stack || e)); try { res.writeHead(500); res.end(); } catch (x) { } });
    });
  });
  return new Promise((ok, no) => {
    server.on('error', no);
    server.listen(opt.port || 0, '127.0.0.1', () => {
      const base = 'http://127.0.0.1:' + server.address().port;
      ok({ base, state: st, users: ACC.users, admin: ACC.admin, issue, requests: (k) => st.requests.filter((r) => !k || r.route === k),
        close: () => new Promise((d) => { server.close(() => d()); if (server.closeAllConnections) server.closeAllConnections(); }) });
    });
  });
}
module.exports = { start, sseBytes, pieces, kindOf, V2_MODELS, LEGACY_MODEL };
