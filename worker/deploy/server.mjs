#!/usr/bin/env node
// 저장 서버(golf-pt-storage)를 대시보드 없이 보고, 올리고, 되돌리는 도구. 골프 앱과 PT 앱이 함께 쓰는 서버다.
//
//   node worker/deploy/server.mjs look                        지금 무엇이 서비스 중인지 본다(바꾸지 않음)
//   node worker/deploy/server.mjs up [--file 파일] [--yes]     시험 → 백업 → 새 버전 올리기 → 견주기 → 서비스 → 확인. 이상하면 저절로 되돌린다
//   node worker/deploy/server.mjs back [버전 id] [--yes]       앞의 버전으로 되돌린다
//
//   --yes      up: 서버 코드가 저장소에 없는 것이거나 REV 가 더 높아도 올린다.  back: 그 사이 바뀐 키가 있어도 되돌린다
//   --account  계정 id (또는 환경 변수 CF_ACCOUNT)     --url 공개 주소(기본: config.js 의 R2_WORKER_URL)
//   --backup   백업 폴더 (또는 GOLF_PT_BACKUP). 저장소 안은 안 된다. 기본: 홈 폴더의 .golf-pt-server-backup
//   열쇠는 CLOUDFLARE_API_TOKEN, 없으면 세션의 중계 서버가 넣는다(api.mjs).
//
// 끝 번호: 0 = 부탁한 일이 모두 되었고 확인까지 됨.  2 = 바뀌었지만 공개 주소를 여기서 열 수 없어 확인이 남음.  1 = 그 밖(서비스는 앞의 버전 또는 새 버전 하나가 온전히 맡고 있음)
// 저장소는 공개되어 있고 서버 코드에는 직원 이름, 설정에는 키 값이 있다. 코드 내용·설정값·계정 id·열쇠는 화면에 내지 않는다.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeApi, makeWorker, alone, Stop, ApiError, WORKER } from './api.mjs';
import { makeAsk, differ } from './ask.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REL = 'worker/golf-pt-storage-worker.js', TAG = 'golf-pt-auto-';
// 서버 파일을 시험하는 것들. repo = 저장소의 서버 파일만 읽는 시험(다른 파일을 올릴 때는 뜻이 없다)
export const TESTS = [{ f: 'tests/pt/worker.test.mjs' }, { f: 'tests/pt/golf_v3.test.mjs' }, { f: 'tests/pt/alert.test.mjs' }, { f: 'tests/pt/logic.test.js', repo: true }];

// ---------- 코드 견주기 ----------
const BUILD_RE = /^const BUILD = '([^'\r\n]*)';/gm, REV_RE = /^const REV = (\d+);/m;
const sha = (x) => createHash('sha256').update(x).digest('hex');
export function facts(buf) {
  const src = buf.toString('utf8'), builds = [...src.matchAll(BUILD_RE)], rev = REV_RE.exec(src);
  return { src, rev: rev ? Number(rev[1]) : 0, build: builds.length === 1 ? builds[0][1] : '', stampable: builds.length === 1 && !!rev, ver: src.indexOf("'/__ver'") !== -1 };
}
const plain = (src) => src.replace(BUILD_RE, "const BUILD = '';");
const exactKey = (src) => sha(plain(src));
// 브라우저에서 복사해 붙이면 줄바꿈이나 끝의 빈 줄이 달라질 수 있다. 코드는 같다
const looseKey = (src) => sha(plain(src.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')).trimEnd());
export function stamp(src, build) { return src.replace(BUILD_RE, () => "const BUILD = '" + build + "';"); }
const shown = (s) => (/^[\w .:+-]{1,60}$/.test(s) ? s : s ? '(알 수 없는 글자)' : '없음');   // 손으로 고친 코드의 값은 무엇이 들었을지 모른다
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const J = (v) => JSON.stringify(canon(v === undefined || (v && typeof v === 'object' && !Object.keys(v).length) ? null : v));
const place = (p) => { const o = {}; ['mode', 'region', 'hostname', 'host', 'target'].forEach((k) => { if (p && p[k] !== undefined) o[k] = p[k]; }); return Object.keys(o).length ? o : undefined; };

// 버전 하나의 설정
export function config(v) {
  const r = (v && v.resources) || {}, rt = r.script_runtime || {}, s = r.script || {};
  return { bindings: Array.isArray(r.bindings) ? r.bindings : null, date: rt.compatibility_date, flags: (rt.compatibility_flags || []).slice().sort(), usage: rt.usage_model, limits: rt.limits,
    handlers: (s.handlers || []).slice().sort(), etag: s.etag || '', odd: !!(rt.migration_tag || (rt.exports && Object.keys(rt.exports).length)) };
}
// 새 버전이 앞 버전과 다른 점들(이름만). 비어 있어야 서비스에 쓴다
export function changes(a, b, fa, fb) {
  const out = [], A = new Map(a.bindings.map((x) => [x.name, x])), B = new Map((b.bindings || []).map((x) => [x.name, x]));
  A.forEach((x, n) => { const y = B.get(n); if (!y) out.push('설정 ' + n + ' 이(가) 빠짐'); else if (x.type !== y.type) out.push('설정 ' + n + ' 의 종류가 달라짐'); else if (J(x) !== J(y)) out.push('설정 ' + n + ' 의 값이 달라짐'); });
  B.forEach((x, n) => { if (!A.has(n)) out.push('설정 ' + n + ' 이(가) 새로 생김'); });
  if (a.date !== b.date) out.push('호환 날짜가 달라짐');
  if (J(a.flags) !== J(b.flags)) out.push('호환 플래그가 달라짐');
  if (a.usage !== b.usage) out.push('사용 방식(usage model)이 달라짐');
  if (J(a.limits) !== J(b.limits)) out.push('한도(limits)가 달라짐');
  if (b.odd !== a.odd) out.push('내보내기 설정이 달라짐');
  a.handlers.forEach((h) => { if (b.handlers.indexOf(h) === -1) out.push('코드가 받는 일 ' + h + ' 이(가) 빠짐'); });
  if (fb && fb.exact) {
    if (J(place(fa.placement)) !== J(place(fb.placement))) out.push('실행 위치(placement)가 달라짐');
    if (J(fa.cache) !== J(fb.cache)) out.push('캐시 설정이 달라짐');
  }
  return out;
}

// ---------- 저장소 ----------
const git = (root, args, input) => { try { return execFileSync('git', args, { cwd: root, input, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { return Buffer.alloc(0); } };
export function history(root) {
  const lines = (args) => String(git(root, args)).split('\n').filter(Boolean).map((l) => l.split(' '));
  const want = lines(['log', '-n', '1', '--format=%h %cs', '--', REL]).map(([c, d]) => ({ commit: c, at: 'HEAD:' + REL, label: '저장소의 지금 파일(' + c + ', ' + d + ')' }))
    .concat(lines(['log', '--all', '-n', '200', '--format=%h %cs', '--', REL]).map(([c, d]) => ({ commit: c, at: c + ':' + REL, label: '저장소의 예전 파일(' + c + ', ' + d + ')' })));
  const out = git(root, ['cat-file', '--batch'], want.map((x) => x.at + '\n').join('')), seen = [];   // 한 번에 읽는다. 답 = "id blob 크기" 줄 + 내용 + 줄바꿈
  for (let i = 0, p = 0; i < want.length && p < out.length; i++) {
    const e = out.indexOf(10, p), m = / blob (\d+)$/.exec(out.toString('utf8', p, e)), size = m ? Number(m[1]) : -1;
    p = e + 1;
    if (size < 0) continue;   // 그 커밋에는 파일이 없음
    const src = out.toString('utf8', p, p + size); p += size + 1;
    seen.push({ label: want[i].label, commit: want[i].commit, exact: exactKey(src), loose: looseKey(src) });
  }
  return { seen, shallow: String(git(root, ['rev-parse', '--is-shallow-repository'])).trim() === 'true' };
}
function known(src, hist) {
  const e = exactKey(src), l = looseKey(src), hit = hist.seen.find((x) => x.exact === e);
  if (hit) return { ...hit, how: '한 글자도 다르지 않음(BUILD 제외)' };
  const near = hist.seen.find((x) => x.loose === l);
  return near ? { ...near, how: '줄바꿈만 다름' } : null;
}

// 백업에는 서버 코드(직원 이름)가 들어가므로 공개 저장소 안에는 두지 않는다
export function backupRoot(dir, home) {
  const want = path.resolve(dir || path.join(home, '.golf-pt-server-backup'));
  let at = want; while (!fs.existsSync(at)) at = path.dirname(at);
  for (let p = fs.realpathSync(at); ; p = path.dirname(p)) { if (fs.existsSync(path.join(p, '.git'))) throw new Stop('백업 폴더가 저장소 안에 있습니다. --backup 으로 저장소 밖의 폴더를 정해 주세요.'); if (p === path.dirname(p)) break; }
  return want;
}
export function runTests(root, file, list, say, env) {
  const clean = { ...env, PT_WORKER_FILE: file }; ['CLOUDFLARE_API_TOKEN', 'CF_ACCOUNT', 'CLOUDFLARE_ACCOUNT_ID'].forEach((k) => delete clean[k]);
  for (const t of list) {
    const r = spawnSync(process.execPath, [path.join(root, t.f)], { cwd: root, env: clean, stdio: 'ignore', timeout: 300000 });   // 시험 글에는 코드 조각이 섞일 수 있어 옮기지 않는다
    if (r.status !== 0) { say('시험 실패: ' + t.f + ' (내용은 node ' + t.f + ' 로 봅니다)'); return false; }
  }
  return true;
}

// ---------- 명령 ----------
const HELP = '쓰는 법: node worker/deploy/server.mjs look | up [--file 파일] [--yes] | back [버전 id] [--yes]';
function parse(argv) {
  const o = { cmd: argv[0], rest: [] };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--yes') o.yes = true;
    else if (/^--(file|account|url|backup)$/.test(a)) { if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Stop(a + ' 뒤에 값이 없습니다. ' + HELP); o[a.slice(2)] = argv[++i]; }
    else if (a.startsWith('-')) throw new Stop('모르는 선택입니다. ' + HELP);
    else o.rest.push(a);
  }
  if (['look', 'up', 'back'].indexOf(o.cmd) === -1 || o.rest.length > (o.cmd === 'back' ? 1 : 0)) throw new Stop(HELP);
  return o;
}

export async function main(argv, deps) {
  const d = { env: process.env, root: ROOT, home: os.homedir(), fetch: globalThis.fetch, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), print: (s) => console.log(s), tests: TESTS, preview: null, state: {}, ...deps };
  const state = d.state;
  let account = '', api = null;
  const say = (s) => {   // 마지막 그물: 계정 id 와 열쇠는 어떤 길로 섞여 와도 가린다
    let t = String(s).replace(/\b[0-9a-f]{32}\b/gi, '***');
    [account, d.env.CLOUDFLARE_API_TOKEN].filter((x) => x && x.length > 5).forEach((x) => { t = t.split(x).join('***'); });
    d.print(t);
  };
  // 어디까지 됐는지 한 줄. 끊겼을 때도 이 글이 나간다
  state.now = '서비스 중인 서버는 바뀌지 않았습니다.';
  try {
    const o = parse(argv);
    api = makeApi(d);
    const base = publicUrl(o, d), ask = makeAsk(d);
    account = await findAccount(o, d, api);
    const w = makeWorker(api, account, d.sleep);
    return await ({ look, up, back })[o.cmd]({ o, d, w, base, ask, say, state });
  } catch (e) {
    say('멈춤: ' + (await explain(e, api, account)));
    if (state.now) say(state.now);
    return 1;
  }
}

function publicUrl(o, d) {
  let u = o.url;
  if (!u) { try { u = /R2_WORKER_URL:\s*'([^']+)'/.exec(fs.readFileSync(path.join(d.root, 'config.js'), 'utf8'))[1]; } catch (e) { return ''; } }
  if (!/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost):)[^\s?#]+$/.test(u)) throw new Stop('--url 은 https:// 로 시작하는 서버 주소여야 합니다.');
  return u.replace(/\/+$/, '');
}

const WHERE = '클라우드플레어 대시보드 주소창의 dash.cloudflare.com/ 바로 뒤에 있는 32자리 글자가 계정 id 입니다. CF_ACCOUNT 에 넣거나 --account 로 주세요(저장소 파일에는 적지 않습니다).';
async function findAccount(o, d, api) {
  const given = o.account || d.env.CF_ACCOUNT || d.env.CLOUDFLARE_ACCOUNT_ID;
  if (given) { if (!/^[0-9a-f]{32}$/.test(given.trim())) throw new Stop('계정 id 의 모양이 아닙니다. ' + WHERE); return given.trim(); }
  let list;
  try { list = (await api.get('/accounts?per_page=50')).result; } catch (e) { if (!(e instanceof ApiError) || e.kind !== 'auth' || badKey(e)) throw e; }
  if (Array.isArray(list) && list.length === 1 && /^[0-9a-f]{32}$/.test(list[0].id)) return list[0].id;
  throw new Stop('계정 id 를 스스로 찾지 못했습니다. ' + WHERE);
}

const badKey = (e) => e.status === 401 || (e.has(9109) && /invalid/i.test(e.text));
async function explain(e, api, account) {
  if (e instanceof Stop) return e.message;
  if (!(e instanceof ApiError)) return '예상하지 못한 오류입니다 (' + ((e && e.name) || '이름 없음') + ').';   // 오류 글에 코드나 값이 섞일 수 있어 종류만 적는다
  const no = e.codes.length ? ' (번호 ' + e.codes.join(', ') + ')' : e.status ? ' (HTTP ' + e.status + ')' : '';
  if (e.kind === 'auth') {
    // 같은 번호(10000)가 "열쇠가 틀림"에도 "권한이 없음"에도 쓰인다. 열쇠만 따로 확인해 가른다
    let good = null;
    if (badKey(e)) good = false;
    else if (account) { try { good = (await api.once('GET', '/accounts/' + account + '/tokens/verify')).result.status === 'active'; } catch (x) { if (x instanceof ApiError && (x.kind === 'auth' || x.has(1000))) good = false; } }
    if (good === false) return '클라우드플레어가 이 키를 받지 않습니다' + no + '. 키가 연결되지 않았거나, 잘못 붙여넣었거나, 지워진 키입니다.';
    if (good) return '이 키로는 이 일을 할 수 없습니다' + no + '. 키의 대상이 ' + WORKER + ' 이고 역할이 Editor 인지 확인하세요.';
    return '클라우드플레어가 거절했습니다' + no + '. 키가 맞는지, 키의 대상이 ' + WORKER + ' 이고 역할이 Editor 인지 확인하세요.';
  }
  return {
    blocked: '여기서는 api.cloudflare.com 에 갈 수 없습니다. 클라우드 세션의 네트워크 설정이 막고 있습니다. 키를 연결하면 함께 열립니다.',
    net: '클라우드플레어와 연결이 끊겼거나 답이 늦습니다. 잠시 뒤 다시 실행하세요.',
    busy: '클라우드플레어가 요청이 너무 많다고 합니다. 몇 분 뒤 다시 실행하세요.',
    server: '클라우드플레어 쪽 오류입니다' + no + '. 잠시 뒤 다시 실행하세요.',
    firewall: '클라우드플레어의 방화벽이 요청을 막았습니다' + no + '.',
    missing: WORKER + ' 을(를) 찾지 못했습니다' + no + '. 계정 id 와 키의 대상을 확인하세요.',
  }[e.kind] || '클라우드플레어가 요청을 거절했습니다' + no + '.';
}

const day = (x) => { const t = new Date(x); return isNaN(t) ? '날짜 모름' : new Date(t.getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' (한국 시각)'; };
const list = (b) => b.map((x) => x.name + ' [' + x.type + ']').sort().join(', ');
const only = (full) => (full && full.files.length === 1 ? full.files[0].buf : null);

async function look({ w, d, base, ask, say }) {
  const dep = await w.active(), newest = (await w.versions())[0], hist = history(d.root);
  say('배포: ' + day(dep.created_on) + (dep.versions.length > 1 ? ' · 두 버전이 나누어 맡고 있음' : ''));
  for (const s of dep.versions) {
    const v = await w.version(s.version_id), c = config(v), full = await w.full(s.version_id, !!newest && newest.id === s.version_id), buf = only(full);
    say('버전 ' + s.version_id + ' (번호 ' + (v.number || '모름') + ') · 트래픽 ' + s.percentage + '% · 만든 때 ' + day(v.metadata && v.metadata.created_on));
    if (buf) {
      const f = facts(buf), k = known(f.src, hist);
      say('  코드: REV ' + (f.rev || '없음') + ' · BUILD ' + shown(f.build));
      say('  저장소와 견줌: ' + (k ? k.label + '와 같음, ' + k.how : '같은 파일이 없음(대시보드에서 고쳤을 수 있음)' + (hist.shallow ? '. 이 저장소 사본에는 오래된 기록이 없습니다(git fetch --unshallow)' : '')));
    } else say('  코드: ' + (full ? '파일이 여러 개라 견주지 못함' : '이 버전의 코드는 읽을 수 없음'));
    say('  설정 ' + (c.bindings ? c.bindings.length + '개: ' + list(c.bindings) : '목록을 읽지 못함'));
    say('  호환 날짜 ' + (c.date || '없음') + ' · 플래그 ' + (c.flags.join(', ') || '없음') + ' · 받는 일 ' + (c.handlers.join(', ') || '모름'));
  }
  const around = await w.around();
  say('1분 알림 등 예약(cron): ' + (around.crons ? around.crons.join(' | ') || '없음' : '읽지 못함'));
  if (newest && !dep.versions.some((s) => s.version_id === newest.id)) say('참고: 서비스에 쓰이지 않는 더 새 버전이 있습니다 (번호 ' + newest.number + ', ' + day(newest.metadata && newest.metadata.created_on) + ').');
  if (base) { const ok = await ask.reach(base), v = ok && (await ask.ver(base)); say('공개 주소: ' + (ok ? '열림 · ' + (v && v.rev ? 'REV ' + v.rev + ' · BUILD ' + shown(v.build) : '/__ver 를 모르는 예전 서버') : '여기서는 열 수 없음. 직접 여세요: ' + base + '/__ver')); }
  return 0;
}

// 공개 주소가 이 판을 내보내고, 요청들의 답이 앞과 같은가. 문제들을 돌려준다(비어 있으면 좋음)
async function verify({ ask, d }, base, want, before) {
  let streak = 0, last = null;
  for (let t = 0; t < 30 && streak < 3; t++) {   // 새 버전이 퍼지는 데 몇 초가 걸리고, 그동안 옛 답과 새 답이 섞인다. 세 번 잇따라 맞아야 한다
    last = await ask.ver(base);
    streak = last && last.rev === want.rev && (want.rev ? last.build === want.build : last.old) ? streak + 1 : 0;
    if (streak < 3) await d.sleep(streak ? 1000 : 3000);
  }
  if (streak < 3) return [last ? '/__ver 가 이 버전을 말하지 않음(' + (last.rev ? 'REV ' + last.rev + ' · BUILD ' + shown(last.build) : 'HTTP ' + (last.status || 200)) + ')' : '공개 주소가 답하지 않음'];
  let bad = [];
  for (let t = 0; t < 4; t++) {
    const after = await ask.measure(base);
    bad = before ? differ(before, after) : Object.keys(after).length ? Object.entries(after).filter(([, r]) => r.status >= 500 && r.status !== 501).map(([k, r]) => k + ' (HTTP ' + r.status + ')') : ['답이 없음'];
    if (!bad.length) return [];
    await d.sleep(4000);
  }
  return bad;
}
const wantOf = (f) => (f.ver ? { rev: f.rev, build: f.build } : { rev: 0, build: '' });

async function up(x) {
  const { o, d, w, base, ask, say, state } = x;
  // (가) 시험. 파일은 한 번만 읽고, 시험한 바로 그 내용을 올린다
  const file = path.resolve(o.file || path.join(d.root, REL));
  let buf; try { buf = fs.readFileSync(file); } catch (e) { throw new Stop('올릴 파일을 읽을 수 없습니다.'); }
  const f = facts(buf);
  if (!f.stampable || !buf.equals(Buffer.from(f.src))) throw new Stop('올릴 파일이 서버 파일이 아닙니다(REV 와 BUILD 줄이 하나씩 있어야 합니다).');
  const home = backupRoot(o.backup || d.env.GOLF_PT_BACKUP, d.home);
  const hist = history(d.root), mine = hist.seen.find((s) => s.exact === exactKey(f.src));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-pt-up-'));
  try {
    const copy = path.join(tmp, 'server.js'); fs.writeFileSync(copy, buf, { mode: 0o600 });
    let same = false; try { same = fs.readFileSync(path.join(d.root, REL)).equals(buf); } catch (e) { }
    const tests = d.tests.filter((t) => same || !t.repo);
    say('시험하는 중 (' + tests.length + '가지, 30초쯤)');
    if (!(d.runTests || runTests)(d.root, copy, tests, say, d.env)) throw new Stop('시험을 통과하지 못해 올리지 않습니다.');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  say('시험 통과 · 올릴 코드 REV ' + f.rev + (mine ? ' (' + mine.commit + ')' : ' · 저장소에 커밋되지 않은 내용'));

  // (나) 지금 것 읽고 백업
  const dep = await w.active(), oldId = alone(dep);
  if (!oldId) throw new Stop('지금 두 버전이 트래픽을 나누어 맡고 있습니다. 먼저 back <버전 id> 로 하나에 모으세요: ' + dep.versions.map((s) => s.version_id + ' ' + s.percentage + '%').join(', '));
  const versions = await w.versions(), oldV = await w.version(oldId), oldC = config(oldV);
  const newer = versions.filter((v) => v.id !== oldId && (!oldV.number || !v.number || v.number > oldV.number)), atTop = !!versions.length && versions[0].id === oldId;
  const oldF = await w.full(oldId, atTop);
  if (!oldF) throw new Stop('서비스 중인 버전의 코드를 읽지 못했습니다. 백업 없이 올리지 않습니다.');
  if (!oldC.bindings || !oldC.bindings.length || (Array.isArray(oldF.bindings) && J(oldF.bindings.map((b) => b.name).sort()) !== J(oldC.bindings.map((b) => b.name).sort()))) throw new Stop('지금 서버의 설정 목록을 확실히 읽지 못했습니다. 설정을 잃을 수 있어 올리지 않습니다.');
  if (oldC.odd || oldC.bindings.some((b) => b.type === 'assets')) throw new Stop('지금 서버에 이 도구가 모르는 설정이 있습니다. 대시보드로 올리세요.');
  const around = await w.around(), oldBuf = only(oldF), old = facts(oldBuf || Buffer.from('')), k = oldBuf && known(old.src, hist);
  const dir = path.join(home, new Date().toISOString().replace(/[:.]/g, '-') + '-' + oldId.slice(0, 8));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  oldF.files.forEach((m, i) => fs.writeFileSync(path.join(dir, oldF.files.length === 1 ? 'server.js' : i + '-' + path.basename(m.name).replace(/[^\w.-]/g, '_')), m.buf, { mode: 0o600 }));
  fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify({ version: oldId, number: oldV.number, rev: old.rev, sha256: sha(oldBuf || ''), compatibility_date: oldC.date, compatibility_flags: oldC.flags, bindings: oldC.bindings.map((b) => ({ name: b.name, type: b.type })) }, null, 1), { mode: 0o600 });
  say('백업함: ' + dir + ' · 지금 버전 ' + oldId + ' (REV ' + (old.rev || '없음') + ', 설정 ' + oldC.bindings.length + '개)');

  // (다) 올려도 되는가
  if (oldBuf && looseKey(old.src) === looseKey(f.src)) {
    say('같은 코드가 이미 서비스 중입니다. 새로 올리지 않습니다.');
    return finish(x, wantOf(old), null);
  }
  const doubts = [];
  if (old.rev > f.rev) doubts.push('서버의 REV(' + old.rev + ')가 올릴 것(' + f.rev + ')보다 높습니다');
  if (!k) doubts.push('서버의 코드가 저장소의 어느 파일과도 다릅니다(대시보드에서 고쳤을 수 있습니다)' + (hist.shallow ? '. 이 저장소 사본에는 오래된 기록이 없으니 git fetch --unshallow 뒤에 다시 해 보세요' : ''));
  if (doubts.length && !o.yes) throw new Stop(doubts.join('. ') + '. 백업을 확인한 뒤 그래도 올리려면 --yes 를 붙이세요.');
  if (doubts.length) say('주의: ' + doubts.join('. ') + '. --yes 가 있어 계속합니다.');
  else say('지금 코드는 ' + k.label + '와 같습니다(' + k.how + ').');
  const open = !!base && await ask.reach(base), before = open ? await ask.measure(base) : null;
  say(open ? '올리기 전 답을 재어 둠 (요청 ' + Object.keys(before).length + '가지)' : '공개 주소를 여기서 열 수 없습니다. 올린 뒤의 확인은 클라우드플레어가 알려 주는 것까지만 합니다.');

  // (라)(마) 표시를 넣고, 서비스에 쓰지 않는 새 버전으로 올린다
  const build = (mine ? mine.commit : 'file-' + sha(buf).slice(0, 7)) + ' ' + new Date().toISOString().slice(0, 16) + 'Z', code = Buffer.from(stamp(f.src, build));
  if (exactKey(code.toString()) !== exactKey(f.src) || facts(code).build !== build) throw new Stop('BUILD 를 넣지 못했습니다.');
  const names = oldC.bindings.map((b) => b.name), meta = {}, put = (key, v) => { if (v !== undefined && v !== null) meta[key] = v; };
  put('compatibility_date', oldC.date); put('compatibility_flags', oldC.flags); put('usage_model', oldC.usage); put('limits', oldC.limits); put('placement', place(oldF.placement)); put('cache_options', oldF.cache);
  // 서비스 중인 것보다 새 버전이 이 도구가 남긴 것뿐이면 설정은 서비스 중인 것에서 이어받은 그대로다. 남이 만든 것이 섞였으면 콕 집어 잇는다
  const ours = (v) => w.tagOf(v).startsWith(TAG), pin = newer.some((v) => !ours(v)) ? oldId : '';
  if (pin) say('서비스에 쓰이지 않는 더 새 버전이 있어, 설정은 서비스 중인 버전에서 콕 집어 이어받습니다.');
  const tag = TAG + randomBytes(6).toString('hex'), main_ = /^[\w.-]+\.m?js$/.test(oldF.main || '') ? oldF.main : 'worker.js';
  let id;
  try { id = await w.upload({ code, main: main_, meta, names, tag, message: 'REV ' + f.rev + ' ' + build, pin, onRetry: () => say('올라가지 않은 것을 확인하고 다시 보냅니다.') }); } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.has(10057)) throw new Stop('이어받지 못하는 설정이 있어 클라우드플레어가 받지 않았습니다' + (e.names(names).length ? ': ' + e.names(names).join(', ') : '') + '.');
    if (e.has(10021)) throw new Stop('코드에 오류가 있어 클라우드플레어가 받지 않았습니다' + (e.spot() ? ' (' + e.spot() + ')' : '') + '.');
    throw e;
  }
  say('새 버전을 올림(아직 서비스에 쓰지 않음): ' + id + ' · BUILD ' + build);

  // (바) 되읽어 견주기
  const newV = await w.version(id), newC = config(newV), newF = await w.full(id, false), bad = changes(oldC, newC, oldF, newF);
  if (newF && !(newF.files.length === 1 && newF.files[0].buf.equals(code))) bad.push('올라간 코드가 보낸 것과 다름');
  if (!pin) {   // 확인하고 올리는 사이 누가 버전을 만들었으면 그 버전의 값을 이었을 수 있다
    const seen = new Set(versions.map((v) => v.id));
    if ((await w.versions()).some((v) => v.id !== id && !seen.has(v.id) && !ours(v))) bad.push('올리는 사이 다른 버전이 생김');
  }
  const around2 = await w.around();
  [['set', '기록·꼬리표 설정'], ['crons', '예약(cron)'], ['sub', '공개 주소 설정']].forEach(([key, n]) => { if (around[key] !== undefined && around2[key] !== undefined && J(around[key]) !== J(around2[key])) bad.push(n + '이(가) 달라짐'); });
  if (bad.length) throw new Stop('새 버전이 지금 서버와 다릅니다: ' + bad.join(', ') + '. 서비스에 쓰지 않습니다.');
  const more = newC.handlers.filter((h) => oldC.handlers.indexOf(h) === -1);
  say('견줌: 설정 ' + names.length + '개, 호환 날짜, 한도가 모두 같음' + (more.length ? ' · 코드가 새로 받는 일 ' + more.join(', ') : '') + (newF ? '' : ' · 코드와 실행 위치는 되읽을 수 없었음'));

  // (사) 미리보기 주소가 열리면 서비스 전에 물어본다
  const want = { rev: f.rev, build }, suffix = around.sub && around.sub.previews_enabled && String(around.sub.preview_url_suffix || '');
  const pre = d.preview ? d.preview(id) : /^-[a-z0-9.-]+\.workers\.dev$/.test(suffix || '') ? 'https://' + id.slice(0, 8) + suffix : '';
  if (pre && await ask.reach(pre)) {
    const p = await verify(x, pre, want, before);
    if (p.length) throw new Stop('미리보기에서 새 버전의 답이 다릅니다: ' + p.join(', ') + '. 서비스에 쓰지 않습니다.');
    say('미리보기 주소에서 새 버전의 답을 확인함');
  } else say('미리보기 주소는 여기서 열 수 없어 건너뜀');

  // (아) 서비스에 쓰기
  if ((await w.active()).id !== dep.id) throw new Stop('올리는 사이 다른 배포가 생겼습니다(대시보드 등). 새 버전을 서비스에 쓰지 않습니다.');
  state.now = '배포 요청을 보낸 뒤 끊겼습니다. 앞의 버전이나 새 버전 가운데 하나가 온전히 서비스 중입니다. look 으로 확인하고, 되돌리려면: back ' + oldId;
  let live;
  try { live = await w.deploy(id, { from: dep.id, message: 'REV ' + f.rev + ' ' + build }); } catch (e) {
    if (e.same || (e instanceof ApiError && e.sure && e.kind !== 'blocked')) state.now = '서비스 중인 서버는 바뀌지 않았습니다.';
    if (e.foreign) state.now = '지금 무엇이 서비스 중인지 look 으로 확인하세요.';
    throw e;
  }
  state.now = '새 버전 ' + id + ' 이(가) 서비스 중이지만 확인을 마치지 못했습니다. 되돌리려면: back ' + oldId;
  say('새 버전에 트래픽 100% 를 줌');

  // (자)(차) 확인하고, 이상하면 바로 되돌린다
  let p;
  try { p = open ? await verify(x, base, want, before) : []; } catch (e) { p = ['확인하다 오류가 남']; }
  if (!p.length) {
    if (alone(await w.active()) !== id) { state.now = ''; throw new Stop('확인하는 사이 다른 배포가 생겼습니다. look 으로 확인하세요.'); }
    return done(x, open, want);
  }
  say('이상함: ' + p.join(', ') + '. 앞의 버전으로 되돌립니다.');
  try { await w.deploy(oldId, { from: live.id, force: true, tries: 6, message: '자동 되돌리기' }); } catch (e) { if (e.foreign) state.now = '지금 무엇이 서비스 중인지 look 으로 확인하세요.'; throw e; }   // force: 그 사이 키가 바뀌었다는 이유로 막히지 않게
  state.now = '';
  const q = await verify(x, base, wantOf(old), before);
  if (q.length) say('앞의 버전 ' + oldId + ' 로 되돌렸지만 답이 아직 앞과 다릅니다: ' + q.join(', ') + '. 직접 확인하세요: ' + base + '/__ver');
  else say('되돌림: 앞의 버전 ' + oldId + ' 이(가) 다시 100% 맡고 있고, 답도 앞과 같습니다.');
  say('새 버전은 서비스에 쓰지 않는 채로 남아 있습니다.');
  return 1;
}

function done({ base, say }, open, want) {
  if (open) { say('확인 끝: REV ' + (want.rev || '없음') + ' · BUILD ' + shown(want.build) + ', 골프 앱과 PT 앱 요청의 답이 정상입니다.'); return 0; }
  say('클라우드플레어의 배포 기록까지만 확인했습니다. 사람이 이 주소를 열어 ' + (want.rev ? '"rev":' + want.rev + ' 가 보이는지' : '"rev" 가 보이지 않는지') + ' 확인해 주세요: ' + (base || '<서버 주소>') + '/__ver');
  return 2;
}
async function finish(x, want, before) {
  const open = !!x.base && await x.ask.reach(x.base), p = open ? await verify(x, x.base, want, before) : [];
  if (p.length) throw new Stop('공개 주소의 답이 이상합니다: ' + p.join(', ') + '.');
  return done(x, open, want);
}

async function back(x) {
  const { o, w, say, state } = x, deps = await w.deployments(), dep = deps[0], nowId = alone(dep), versions = await w.versions();
  let id = o.rest[0];
  if (id) {
    const hit = [...new Set(versions.map((v) => v.id).concat(deps.flatMap((y) => y.versions.map((s) => s.version_id))))].filter((v) => id.length >= 8 && v.startsWith(id));
    if (hit.length !== 1) throw new Stop('그런 버전을 찾지 못했습니다. look 이나 대시보드의 Deployments 에서 버전 id 를 확인하세요.');
    id = hit[0];
  } else {
    if (!nowId) throw new Stop('지금 두 버전이 트래픽을 나누어 맡고 있습니다. 어느 버전에 모을지 정해 주세요: back ' + dep.versions.map((s) => s.version_id).join(' 또는 back '));
    // "바로 앞 배포"가 아니라 "코드가 다른 바로 앞 버전". 키를 저장해도 버전이 하나 생기고(코드는 같음), 한 번 되돌린 뒤의 바로 앞 배포는 되돌리기 전의 나쁜 버전이다
    const now = await w.version(nowId), tried = new Set([nowId]);
    for (const y of deps.slice(1, 40)) {
      const c = alone(y);
      if (!c || tried.has(c)) continue;
      tried.add(c);
      const v = await w.version(c).catch((e) => { if (e instanceof ApiError && e.kind === 'missing') return null; throw e; });
      if (!v || (now.number && v.number && v.number > now.number) || (config(v).etag && config(v).etag === config(now).etag)) continue;
      id = c; break;
    }
    if (!id) throw new Stop('되돌아갈 앞의 버전을 찾지 못했습니다. 버전 id 를 적어 주세요.');
  }
  const v = await w.version(id), c = config(v), full = await w.full(id, false), buf = only(full), f = buf && facts(buf);
  say('되돌아갈 버전: ' + id + ' (번호 ' + (v.number || '모름') + ', ' + day(v.metadata && v.metadata.created_on) + (f ? ', REV ' + (f.rev || '없음') : '') + ')');
  if (nowId && nowId !== id) {
    const names = new Set((c.bindings || []).map((b) => b.name)), lost = (config(await w.version(nowId)).bindings || []).filter((b) => !names.has(b.name)).map((b) => b.name);
    if (lost.length) say('주의: 그 버전에는 없는 설정이 있습니다: ' + lost.join(', '));
  }
  const crons = (await w.around()).crons || [];
  if (crons.length && c.handlers.length && c.handlers.indexOf('scheduled') === -1) say('주의: 그 버전은 예약(cron)을 받지 못합니다. 대시보드의 Cron Triggers 를 지우세요.');
  if (nowId === id) say('이미 그 버전이 서비스 중입니다.');
  else {
    state.now = '되돌리기 요청이 처리됐는지 모릅니다. 지금 버전이나 되돌아갈 버전 하나가 온전히 서비스 중입니다. look 으로 확인하세요.';
    try { await w.deploy(id, { from: dep.id, message: '되돌리기', force: !!o.yes }); } catch (e) {
      if (e.same || (e instanceof ApiError && e.sure && e.kind !== 'blocked')) state.now = '서비스 중인 서버는 바뀌지 않았습니다.';
      if (e instanceof ApiError && e.has(10220)) { const n = e.names([...new Set((c.bindings || []).map((b) => b.name))]); throw new Stop('그 버전 뒤에 키가 바뀌었습니다' + (n.length ? ': ' + n.join(', ') : '') + '. 옛 키 값으로 돌아가도 괜찮으면 --yes 를 붙이세요.'); }
      throw e;
    }
    say('트래픽 100% 를 그 버전에 줌');
  }
  state.now = '버전 ' + id + ' 이(가) 서비스 중입니다.';
  if (f) return finish(x, wantOf(f), null);
  say('그 버전의 코드를 읽을 수 없어 /__ver 의 답을 견주지 못했습니다.');
  return done(x, false, { rev: 0 }) && 2;
}

// ---------- 바로 실행했을 때 ----------
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const e = process.env;
  if ((e.HTTPS_PROXY || e.https_proxy) && !e.NODE_USE_ENV_PROXY) {   // Node 의 fetch 는 시작할 때 이 값이 있어야 중계 서버를 쓴다
    const c = spawn(process.execPath, ['--disable-warning=UNDICI-EHPA', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...e, NODE_USE_ENV_PROXY: '1' } });
    ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((s) => process.on(s, () => c.kill(s)));
    c.on('exit', (code) => process.exit(code === null ? 1 : code));
  } else {
    const state = {};
    ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((s) => process.on(s, () => { try { console.log('중단됨. ' + (state.now || 'look 으로 확인하세요.')); } catch (x) { } process.exit(1); }));
    main(process.argv.slice(2), { state }).then((code) => { process.exitCode = code; });
  }
}
