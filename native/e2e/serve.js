/* 설치형 앱(갤럭시·아이폰) 안에서 진짜 수업일지 화면(pt/)으로 수업 하나를 끝까지 돌려 보는 시험의 서버.
 *
 *   node native/e2e/serve.js [포트=8787] [받은 소리를 둘 폴더]
 *   E2E_MICID=n:test 갤럭시 시험판에 든 시험용 소리로 녹음한다(에뮬레이터가 넣어 준 소리를 받지 않는 판에서)
 *   E2E_MAI=fmt(기본) 첫 엔진이 폰의 녹음 형식을 거절한다 · ok 그대로 받아쓴다
 *   앱이 여는 주소: http://localhost:<포트>/__start      (안드로이드는 adb reverse 로 이 포트를 잇는다. localhost 라야 화면이 https 처럼 동작한다)
 *
 * 화면 파일과 저장 서버 흉내는 tests/pt/e2e/server.js 를 그대로 쓴다. 여기서 더하는 것은 다섯뿐이다.
 *   /__start          지어낸 회원 하나와 로그인 표를 넣고 그 회원 화면으로 간다
 *   /pt/              화면에 운전 글(driver.js)을 넣어 준다. 운전 글은 사람처럼 단추를 누른다
 *   /__wipe           웹 저장소의 자료만 비우고 앱을 새로 연다
 *   /__say            운전 글이 지금 상태를 알린다(1초마다). 답으로 다음에 할 일을 준다
 *   /__state /__do    밖(시험 스크립트)에서 상태를 읽고 할 일을 준다
 * 바깥으로는 아무것도 나가지 않는다. 이름·수업·글은 모두 지어낸 것이다. 실제 계정 이름은 출력하지 않는다.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '../..');
const fake = require(path.join(ROOT, 'tests/pt/e2e/server.js'));
const D = require(path.join(ROOT, 'tests/pt/e2e/data.js'));

const PORT = Number(process.argv[2]) || 8787, KEEP = process.argv[3] || '';
const MID = 'm_app', MIN = Number(process.env.E2E_MIN) || 50, MAI = process.env.E2E_MAI || 'fmt';

function config() {   // 공용 열쇠가 들어 있다: 값을 출력하지 않는다
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), box);
  return box.window.APP_CONFIG || {};
}
const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return ''; } };
// 받은 소리 파일에 적힌 길이(초). m4a 는 mdhd 칸, wav 는 크기로 센다. 그 밖(webm)은 0
function secs(b) {
  if (b.slice(0, 4).toString('latin1') === 'RIFF') { const rate = b.readUInt32LE(28), i = b.indexOf('data'); return i > 0 && rate ? (b.length - i - 8) / rate : 0; }
  const i = b.indexOf('mdhd'); if (i < 4) return 0;
  const long = b[i + 4] === 1, scale = b.readUInt32BE(i + (long ? 24 : 16)), n = long ? Number(b.readBigUInt64BE(i + 28)) : b.readUInt32BE(i + 20);
  return scale ? n / scale : 0;
}

// 시작 쪽 안에서 도는 것: 1판 저장소를 만들고 지어낸 회원을 넣는다(앱이 열리며 새 판으로 바꾼다)
async function seed(a) {
  try {
    localStorage.clear(); sessionStorage.clear();
    await new Promise((ok) => { const q = indexedDB.deleteDatabase('ngpt_db'); q.onsuccess = q.onerror = q.onblocked = () => ok(); });
    localStorage.setItem('ngpt_auth', JSON.stringify({ u: a.u, token: a.tok.token, exp: a.tok.exp, at: Date.now() }));
    const db = await new Promise((ok, no) => {
      const q = indexedDB.open('ngpt_db', 1);
      q.onupgradeneeded = () => {
        const d = q.result; d.createObjectStore('members', { keyPath: 'id' });
        ['sessions', 'inbody', 'ledger'].forEach((n) => d.createObjectStore(n, { keyPath: 'id' }).createIndex('memberId', 'memberId'));
        d.createObjectStore('audio', { keyPath: 'id' }).createIndex('sessionId', 'sessionId'); d.createObjectStore('kv', { keyPath: 'key' });
      };
      q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
    });
    const names = ['members', 'sessions', 'inbody', 'ledger', 'audio', 'kv'], tx = db.transaction(names, 'readwrite');
    Object.keys(a.rows).forEach((n) => { if (n !== 'settings') a.rows[n].forEach((r) => tx.objectStore(n).put(r)); });
    tx.objectStore('kv').put({ key: 'settings', val: a.rows.settings });
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    db.close();
    location.replace('/pt/#/member/' + a.mid);
  } catch (e) { document.body.textContent = '준비하지 못했습니다: ' + e; fetch('/__say', { method: 'POST', body: JSON.stringify({ k: 'error', msg: 'seed: ' + e }) }); }
}

// 앱 화면을 떠난 뒤에 비운다: 떠 있는 채로 비우면 앱이 그것을 알아채고 제 자료로 곧바로 다시 채울 때가 있다(그것대로 맞다). 여기서 보려는 것은 앱이 꺼진 사이에 지워진 때다. localStorage 는 남긴다
async function wipe() {
  try {
    const db = await new Promise((ok, no) => { const q = indexedDB.open('ngpt_db'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const names = [...db.objectStoreNames], tx = db.transaction(names, 'readwrite'); names.forEach((n) => tx.objectStore(n).clear());
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    db.close();
    location.replace('/pt/?again=' + Date.now());
  } catch (e) { fetch('/__say', { method: 'POST', body: JSON.stringify({ k: 'error', msg: 'wipe: ' + e }) }); }
}

async function main() {
  const cfg = config();
  const pub = (/L\.PUBLIC_BASE\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'pt/js/logic.js'), 'utf8')) || [])[1] || '';
  const ver = Number((/L\.CONSENT_VER\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'pt/js/logic.js'), 'utf8')) || [])[1]) || 4;
  const hosts = [hostOf(cfg.R2_WORKER_URL), hostOf(cfg.AI_WORKER_URL), hostOf(pub)].filter(Boolean);
  const ai = hostOf(cfg.AI_WORKER_URL);
  const srv = await fake.start({ root: ROOT, aiHost: ai && ai !== hosts[0] ? ai : '' });
  Object.assign(srv.state.script, { mode: 'scribe', mai: MAI, sttDefault: { turns: D.SEG1.turns, dur: D.SEG1.dur }, organize: [{ json: D.LESSON_AI }], plan: [{ json: D.PLAN }] });
  const inner = new URL(srv.base), st = { boot: 0, last: null, says: [], todo: [], stt: [], t0: Date.now() };
  if (KEEP) fs.mkdirSync(KEEP, { recursive: true });

  const page = (body) => '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="background:#0a0a0b;color:#f4f4f1">' + body + '</body></html>';
  const out = (res, status, type, body) => { const b = Buffer.from(body); res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-length': b.length }); res.end(b); };

  http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), parts = [];
    req.on('data', (c) => parts.push(c)); req.on('error', () => { }); res.on('error', () => { });
    req.on('end', () => {
      const body = Buffer.concat(parts), now = Date.now();
      if (/^kr\.nationalgym\.pt/.test(req.headers['x-requested-with'] || '')) delete req.headers['x-requested-with'];   // 안드로이드 웹 화면이 모든 요청에 스스로 붙인다. 브라우저의 허용 머리말 검사와는 상관없다
      if (u.pathname === '/favicon.ico') return out(res, 204, 'image/x-icon', '');
      if (u.pathname === '/__start') {
        // 준비는 한 번만 한다: 잠든 사이에 폰이 앱을 껐다면, 다시 열 때 폰이 처음 연 주소를 또 연다. 그때 지우고 새로 넣으면 하던 수업이 사라진다
        if (st.seeded) { res.writeHead(302, { location: '/pt/' }); return res.end(); } st.seeded = true;
        const at = now - 30 * D.DAY, rows = {
          settings: Object.assign({}, D.SETTINGS17, { lessonMin: MIN, trainer: '박트레이너' }, process.env.E2E_MICID ? { micId: process.env.E2E_MICID, micLabel: '시험용 소리' } : {}),
          members: [D.member17(MID, '김회원', { consent: D.consent(ver, at) })], sessions: [], inbody: [], ledger: [D.added(MID, 20, at)]
        };
        return out(res, 200, 'text/html; charset=utf-8', page('<p>준비하는 중입니다.</p><script>(' + seed.toString() + ')(' + JSON.stringify({ u: srv.users[0], tok: srv.issue(srv.users[0]), rows, mid: MID }).replace(/</g, '\\u003c') + ')</script>'));
      }
      if (u.pathname === '/__wipe') return out(res, 200, 'text/html; charset=utf-8', page('<p>저장소를 비우는 중입니다.</p><script>(' + wipe.toString() + ')()</script>'));
      if (u.pathname === '/__say') {
        let m = {}; try { m = JSON.parse(body.toString('utf8')); } catch (e) { }
        m.rt = now;
        if (m.k === 'tick') st.last = m; else { st.says.push(m); console.log('[' + ((now - st.t0) / 1000).toFixed(1) + 's] ' + JSON.stringify(m).slice(0, 600)); }
        st.ticks = (st.ticks || []).concat([[now, m.vis ? 1 : 0]]).slice(-20000);
        return out(res, 200, 'application/json', JSON.stringify({ todo: (m.k === 'tick' && m.boot && !m.busy && st.todo.shift()) || '' }));   // 할 일은 1초마다 오는 상태 알림에만 답으로 준다. 다른 알림의 답은 화면이 보지 않는다
      }
      if (u.pathname === '/__do') { st.todo.push(u.searchParams.get('k') || ''); return out(res, 200, 'application/json', '{"ok":true}'); }
      if (u.pathname === '/__state') return out(res, 200, 'application/json', JSON.stringify({ now, last: st.last, says: st.says, stt: st.stt, mai: MAI, gap: gaps(st.ticks || []), complaints: srv.state.complaints }));
      if (u.pathname === '/__driver.js') return out(res, 200, 'text/javascript; charset=utf-8', 'window.__E2E=' + JSON.stringify({ hosts, mid: MID }) + ';\n' + fs.readFileSync(path.join(__dirname, 'driver.js'), 'utf8'));
      if (u.pathname === '/pt/' || u.pathname === '/pt/index.html') {
        const h = fs.readFileSync(path.join(ROOT, 'pt/index.html'), 'utf8').replace(/<head>/, '<head>\n<script src="/__driver.js"></script>');
        return out(res, 200, 'text/html; charset=utf-8', h);
      }
      if (u.pathname === '/__w/stt') {   // 받은 소리를 적어 둔다: 어느 구간이 언제 왔는가
        const n = st.stt.length + 1, wav = body.slice(0, 4).toString('latin1') === 'RIFF';
        st.stt.push({ n, t: now, size: body.length, sec: Math.round(secs(body) * 100) / 100, eng: u.searchParams.get('eng') || '', wav, refused: MAI === 'fmt' && !wav });
        if (KEEP) fs.writeFileSync(path.join(KEEP, String(n).padStart(3, '0') + (wav ? '.wav' : '.m4a')), body);
      }
      const fwd = http.request({ host: inner.hostname, port: inner.port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      fwd.on('error', () => { try { res.writeHead(502); res.end(); } catch (e) { } });
      fwd.end(body);
    });
  }).listen(PORT, '127.0.0.1', () => console.log('시험 서버 http://localhost:' + PORT + '/__start · 동의서 ' + ver + '판 · 수업 ' + MIN + '분'));
}
// 운전 글이 소식을 보내지 못한 틈(화면이 잠들어 있던 동안) 가운데 5초가 넘는 것: [시작까지의 초, 길이 초]
function gaps(l) {
  const g = []; for (let i = 1; i < l.length; i++) { const d = l[i][0] - l[i - 1][0]; if (d > 5000) g.push([Math.round((l[i - 1][0] - l[0][0]) / 1000), Math.round(d / 1000)]); }
  return g;
}
main().catch((e) => { console.error(e); process.exit(1); });
