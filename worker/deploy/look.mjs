#!/usr/bin/env node
// 선생님 폰의 앱이 올린 일지 확인 기록(/pt-look)과 센터의 운동 이름 목록(/pt-words)을 읽는 도구. 화면 사진을 받지 않고도 일지가 맞게 적혔는지 본다.
//
//   node worker/deploy/look.mjs new                 지난번에 본 뒤로 올라오거나 바뀐 수업과, 수업마다 눈여겨볼 점(날마다 하는 확인)
//   node worker/deploy/look.mjs list [며칠]          최근 수업 모두(기본 3일)
//   node worker/deploy/look.mjs show <수업 표식>      수업 하나를 끝까지: 녹음, 받아쓴 글, 일지, AI가 버리거나 물은 것. 표식은 list 에 나온 것의 일부여도 된다
//   node worker/deploy/look.mjs names               센터가 배운 운동 이름, 잘못 들린 말, AI의 판단
//   node worker/deploy/look.mjs fix [--ex 이름:부위:단위] [--as "들린 말=맞는 이름"] [--no "이름이나 들린 말"] [--del 이름]     이름을 손으로 다듬는다(쉼표로 여럿. no = 이름으로도 들린 말로도 쓰지 않는다, del = 다듬은 것과 AI의 판단을 잊는다)
//   node worker/deploy/look.mjs key                 읽는 열쇠 한 쌍을 만든다(이미 있으면 그대로 둔다). 화면에는 공개 쪽만 나온다
//
//   --key  열쇠 파일 (또는 PT_LOOK_KEY). 저장소 안은 안 된다. 기본: 홈 폴더의 .golf-pt-look/key.json     --url  공개 주소(기본: config.js 의 R2_WORKER_URL)
//
// 열쇠를 잃었으면: key 로 새로 만들고, 화면에 나온 공개 열쇠를 node worker/deploy/server.mjs pub 로 서버에 알린다(코드는 그대로 두고 설정 PT_LOOK_PUB 만 바꾼다).
// 저장소는 공개되어 있다. 비밀 열쇠는 저장소에 넣지 않고, 읽은 글도 저장소의 파일·시험·커밋에 옮기지 않는다. 받아쓴 글과 일지는 그 내용에 서명한 회원의 것만 이름 없이 올라온다.
import { spawn } from 'node:child_process';
import { createHash, webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Stop, proxyRefused } from './api.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), MIN = 60000, DAY = 86400000;
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
const mins = (ms) => Math.round((ms || 0) / MIN), db = (v) => (v > 0 ? Math.round(20 * Math.log10(v)) : -99), sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
const kst = (ms, a, b) => new Date(ms + 9 * 3600000).toISOString().slice(a, b).replace('T', ' ').replace(/-/g, '/');
const mai = (e) => /mai/i.test(e || ''), short = (e) => String(e || '모름').split('/').pop();
const rejText = (x) => (Array.isArray(x) ? x[0] + (x[1] ? '(들린 말 ' + x[1] + ')' : '') : String(x));
const list = (l, n) => l.slice(0, n || 8).join(', ') + (l.length > (n || 8) ? ' 외 ' + (l.length - (n || 8)) : '');
const line = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ');   // 올라온 글이 터미널을 움직이거나 다른 줄처럼 보이지 않게, 한 번에 한 줄만 적는다

const clock = (n, s) => kst((n.startAt || 0) + s * 1000, 11, 16);
const goneText = (v) => { const w = String(v || '').split(' '); return (w[0] === 'dark' ? '화면이 꺼졌거나 다른 앱을 보는 동안' : '화면이 켜진 채') + (w.indexOf('took') > 0 ? ', 다른 창이 이어받음' : w.indexOf('out') > 0 ? ', 새로 읽거나 다른 곳으로 감' : ', 아무 말 없이 닫힘'); };
const EV = { start: '녹음 켬', cam: '카메라 켬', camoff: '카메라 끔', hidden: '화면 안 보임(꺼짐·다른 앱)', visible: '화면 다시 보임', mute: '소리 막힘', unmute: '소리 돌아옴', ended: '마이크 끝남', 'reacq-ok': '마이크 다시 잡음', 'reacq-fail': '마이크 못 잡음', needtap: '눌러야 이어짐', dead: '소리 없음', extmic: '무선 마이크로 바꿈', seek: '고른 마이크가 보여 다시 잡아 봄', wd: '녹음기 안 멈춤', stop: '녹음 끔', gone: '화면 사라짐' };
// ---------- 눈여겨볼 점 ----------
// 기록 하나에서 사람이 볼 만한 것을 골라낸다. 앞의 것은 녹음과 받아쓰기, 뒤의 것은 일지
const IB_WHY = { err: '받은편지함을 읽지 못함', prog: 'PC 프로그램이 지난 기록을 보내지 못하는 판(새 파일로 바꿔야 함)', none: '인바디 자료 파일을 찾지 못함', lock: '인바디 자료 파일이 잠겨 있음', old: '인바디 자료 파일이 Access 97 모양', empty: '인바디 자료 파일에 측정이 없음', shape: '인바디 자료의 칸을 알아보지 못함' };
export function signs(r) {
  const out = [], n = r.n || {}, snd = r.snd || [], tx = r.tx || [], ai = r.ai || {}, long = (n.endAt || 0) - (n.startAt || 0), heard = sum(tx, (x) => x.dur), chars = sum(tx, (x) => x.len);
  const add = (c, t) => { if (c) out.push(t); }, lost = (n.sttLost || 0) + (n.sttBad || 0) + (n.sttDead || 0);
  add(!tx.length && long > 5 * MIN, '받아쓴 글이 없음');
  add(n.gapMs > 2 * MIN, '녹음이 비어 있던 시간 ' + mins(n.gapMs) + '분' + ((r.holes || []).length ? '(' + list(r.holes.map((x) => clock(n, x[0]) + '~' + clock(n, x[1]))) + ')' : ''));
  (r.ev || []).filter((x) => x[1] === 'gone').forEach((x) => out.push('녹음하던 화면이 ' + clock(n, x[0]) + '에 사라짐(' + goneText(x[2]) + ')'));
  add(r.sig && r.sig[1] > 3 && r.sig[1] > r.sig[0], '꺼진 화면에서 서버로 보낸 신호가 잘 닿지 않음(닿음 ' + (r.sig || [])[0] + ', 닿지 않음 ' + (r.sig || [])[1] + ')');
  add(tx.length && long > 10 * MIN && heard < 0.75 * long, '수업 ' + mins(long) + '분 가운데 ' + mins(heard) + '분만 받아씀');
  add(lost, '받아쓰지 못한 구간 ' + lost);
  add(n.sttEmpty >= 2, '글이 비어 있는 구간 ' + n.sttEmpty);
  add(heard > 5 * MIN && chars / (heard / MIN) < 80, '말이 적게 들어옴(1분에 ' + Math.round(chars / (heard / MIN)) + '자)');
  const other = tx.filter((x) => !mai(x.eng)).map((x) => short(x.eng));
  add(r.cs >= 5 && other.length, 'MAI 가 아닌 엔진이 받아쓴 구간 ' + other.length + '(' + list([...new Set(other)]) + ')');
  const bare = snd.filter((x) => mai(x.eng) && !x.words);
  add(bare.length, '운동 이름 목록 없이 받아쓴 구간 ' + bare.length);
  const used = r.mic || [];
  add(n.micFell, (used.length > 1 ? '수업 중에 마이크가 바뀜(' + used.join(' → ') + ')' : '고른 마이크(' + (r.want || '모름') + ')를 찾지 못해 수업 내내 ' + (used[0] || '폰 마이크') + '(으)로 녹음') + (r.ins ? ' · 그동안 폰에 보인 바깥 마이크 ' + r.ins[1] + '개' + (r.ins[2] ? '(고른 것도 보였음)' : '') : ''));
  add(!n.micFell && r.want && used.length && used.indexOf(r.want) < 0, '고른 마이크(' + r.want + ')가 아니라 ' + used.join(', ') + '(으)로 녹음');
  const low = snd.filter((x) => x.peak !== undefined && x.chars < 40 && db(x.peak) < -30), clip = snd.filter((x) => x.clip > 0.01);
  add(low.length, '소리가 작은 구간 ' + low.length); add(clip.length, '소리가 찢어진 구간 ' + clip.length);
  add(sum(snd, (x) => x.mutedMs) > MIN, '마이크가 막혀 있던 시간 ' + mins(sum(snd, (x) => x.mutedMs)) + '분');
  add(ai.st === 'fail', 'AI 정리 실패' + (ai.err ? ': ' + ai.err : '')); add(ai.st === 'empty', 'AI가 정리할 글이 없음'); add(ai.st === 'nocs', 'AI 정리 동의가 없는 회원');
  add((ai.st === 'wait' || ai.st === 'run') && r.up - (n.endAt || r.up) > 30 * MIN, 'AI 정리가 끝나지 않음');
  add(ai.st === 'ok' && (ai.mode === 'legacy' || !/opus/.test(ai.model || '')), '예전 AI가 정리함(' + (ai.model || '모름') + ')');
  add(ai.q === 'poor', 'AI가 글이 부족하다고 함');
  (r.ib || []).filter((x) => x && x.why && x.why !== 'busy').forEach((x) => out.push('인바디 PC(' + (x.b || '지점 모름') + '): ' + (IB_WHY[x.why] || '지난 기록을 읽지 못함 ' + x.why) + (x.t ? '. 표의 모양은 show 의 ib[].t 에 있음' : '')));
  if (!r.full) return out;
  const E = r.entries || [], names = (f) => list(E.filter(f).map((e) => e.name)), sus = (r.ai2 && r.ai2.suspects) || [];
  add(!E.length && tx.length, '운동이 하나도 없음');
  add(E.some((e) => e.need), '확인을 기다리는 운동: ' + names((e) => e.need));
  add(E.some((e) => e.ai && e.ai.guess), 'AI가 이름을 짐작한 운동: ' + list(E.filter((e) => e.ai && e.ai.guess).map((e) => e.name + '(들린 말 ' + (e.ai.said || '없음') + ')')));
  add(ai.st === 'ok' && E.some((e) => e.src !== 'ai' && e.did), 'AI가 놓쳐 손으로 넣은 운동: ' + names((e) => e.src !== 'ai' && e.did));
  add(E.some((e) => e.ren), '이름을 고친 운동: ' + list(E.filter((e) => e.ren).map((e) => e.ren + ' → ' + e.name)));
  add((r.rej || []).length, '아님으로 뺀 이름: ' + list((r.rej || []).map(rejText)));
  add(sus.length, '확인할 것으로 물은 이름: ' + list(sus.map((x) => x.name)));
  add(E.some((e) => e.did && !(e.sets || []).some((s) => s[1])), '횟수 없는 운동: ' + names((e) => e.did && !(e.sets || []).some((s) => s[1])));
  return out;
}
const STATE = { live: '수업 중', draft: '검토 중', done: '확정' }, SHOWN = { summary: '요약', coaching: '코칭', homework: '숙제', high: '잘한 점', cond: '컨디션' };
export function head(k, r) {
  const n = r.n || {}, tx = r.tx || [], E = r.entries || [];
  return kst(n.startAt || 0, 5, 16) + ' · ' + k + ' · ' + mins((n.endAt || n.startAt || 0) - (n.startAt || 0)) + '분 · ' + tx.length + '구간 ' + sum(tx, (x) => x.len) + '자 · ' + (STATE[r.st] || r.st) + ' · ' +
    (r.full ? '운동 ' + E.filter((e) => e.did).length + (E.some((e) => e.need) ? '(확인 전 ' + E.filter((e) => e.need).length + ')' : '') : '숫자만(동의서 ' + (r.cs || 0) + '판)') + ' · ' + (r.dev || '') + ' · 앱 ' + (r.app || '');
}
const setsOf = (e) => list((e.sets || []).map((s) => (s[0] == null ? '' : s[0] + 'kg×') + (s[1] == null ? '-' : s[1]) + (s[2] ? '' : '(안 함)')), 12) || '숫자 없음';
export function full(k, r) {
  const l = [head(k, r)], n = r.n || {}, at = (ms) => (ms === undefined ? '' : mins(ms - (ms > 1e12 ? n.startAt || 0 : 0)) + '분');
  signs(r).forEach((s) => l.push('  ! ' + s));
  l.push('', '[녹음] 마이크 ' + ((r.mic || []).join(' → ') || '모름') + (r.want ? ' (고른 것: ' + r.want + ')' : ''));
  (r.snd || []).forEach((x) => l.push('  ' + x.q + ') ' + short(x.eng) + ' ' + Math.round((x.ms || 0) / 1000) + '초 ' + x.chars + '자 · 가장 큰 소리 ' + db(x.peak) + ' · 말소리 ' + db(x.rms95) + ' · 바닥 ' + db(x.floor) + ' dB' + (x.words ? ' · 이름 ' + x.words + '개' : '')));
  if ((r.ev || []).length) l.push('  일: ' + r.ev.map((x) => Math.floor(x[0] / 60) + ':' + String(Math.abs(x[0]) % 60).padStart(2, '0') + ' ' + (EV[x[1]] || x[1]) + (x[2] === undefined ? '' : x[1] === 'gone' ? '(' + goneText(x[2]) + ')' : '(' + x[2] + ')')).join(' · '));
  if (r.sig) l.push('  꺼진 화면에서 보낸 신호: 닿음 ' + r.sig[0] + ', 닿지 않음 ' + r.sig[1]);
  l.push('', '[AI] ' + JSON.stringify(r.ai || {}));
  if (!r.full) return l;
  l.push('', '[받아쓴 글]'); (r.txt || []).forEach((t, i) => { const x = (r.tx || [])[i] || {}; l.push('  ' + (i + 1) + '번 구간(' + at(x.at) + ', ' + short(x.eng) + ') ' + t); });
  if (r.recap && r.recap.t) l.push('  말로 정리하기: ' + r.recap.t);
  (r.memos || []).forEach((t) => l.push('  메모: ' + t));
  l.push('', '[일지] ' + (r.no || '?') + '/' + (r.tot || '?') + '회차');
  (r.entries || []).forEach((e, i) => {
    l.push('  ' + (i + 1) + '. ' + e.name + ' (' + e.part + ') ' + setsOf(e) + ' · ' + (e.src === 'ai' ? 'AI' : '손으로') + (e.need ? ' · 확인 전' : e.did ? '' : ' · 하지 않음') + (e.ren ? ' · 처음 이름 ' + e.ren : ''));
    if (e.ai && e.ai.q) l.push('     근거(' + (e.ai.seg || '?') + '번, ' + (e.ai.conf || '') + ', 들린 말 ' + (e.ai.said || '') + ') ' + e.ai.q);
    const f = e.fb || {}; [['잘된 점', f.w], ['다음에', f.f], ['자세', (f.c || []).join(' · ')], ['메모', e.note]].forEach((x) => { if (x[1]) l.push('     ' + x[0] + ': ' + x[1]); });
  });
  const a = r.ai2 || {};
  (a.suspects || []).forEach((x) => l.push('  ? ' + x.name + ' — ' + (x.why || '') + (x.q ? ' “' + x.q + '”' : '')));
  if ((a.uncertain || []).length) l.push('  확인하지 못한 말: ' + a.uncertain.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' / '));
  if (a.why) l.push('  AI의 말: ' + a.why);
  if ((r.rej || []).length) l.push('  아님으로 뺀 이름: ' + r.rej.map(rejText).join(', '));
  if (r.shown) Object.keys(r.shown).forEach((x) => l.push('  회원에게 보이는 글(' + (SHOWN[x] || x) + '): ' + String(r.shown[x]).replace(/\n/g, ' / ')));
  return l;
}

// ---------- 열쇠 ----------
const inside = (dir, f) => { const r = path.relative(dir, f); return !r.startsWith('..') && !path.isAbsolute(r); };
const real = (f) => { try { return fs.realpathSync(f); } catch (e) { const up = path.dirname(f); return up === f ? f : path.join(real(up), path.basename(f)); } };   // 바로가기를 따라간 진짜 자리. 아직 없는 파일이면 있는 폴더까지
function keyFile(o, x) {
  const f = path.resolve(o.key || x.env.PT_LOOK_KEY || path.join(x.home, '.golf-pt-look', 'key.json'));
  if (inside(x.root, f) || inside(real(x.root), real(f))) throw new Stop('열쇠는 저장소 안에 둘 수 없습니다. 저장소는 공개되어 있습니다.');
  return f;
}
function readKey(f) {
  let k; try { k = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Stop(e.code === 'ENOENT' ? '읽는 열쇠가 없습니다. key 로 먼저 만드세요.' : '열쇠 파일을 읽지 못했습니다.'); }
  if (!k || !k.priv || !k.pub) throw new Stop('열쇠 파일의 내용이 다릅니다.');
  return k;
}
async function makeKey(f) {
  const k = await webcrypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, JSON.stringify({ priv: await webcrypto.subtle.exportKey('jwk', k.privateKey), pub: Buffer.from(await webcrypto.subtle.exportKey('raw', k.publicKey)).toString('base64url') }), { mode: 0o600, flag: 'wx' });
}
function served(x) { try { return /const LOOK_PUB = '([\w-]+)'/.exec(fs.readFileSync(path.join(x.root, 'worker/golf-pt-storage-worker.js'), 'utf8'))[1]; } catch (e) { return ''; } }

// ---------- 서버 ----------
function reader(o, x) {
  let base = o.url; if (!base) { try { base = /R2_WORKER_URL:\s*'([^']+)'/.exec(fs.readFileSync(path.join(x.root, 'config.js'), 'utf8'))[1]; } catch (e) { throw new Stop('서버 주소를 찾지 못했습니다. --url 로 적어 주세요.'); } }
  base = base.replace(/\/+$/, ''); let key = null;
  return async function (method, p, body) {
    if (!key) key = await webcrypto.subtle.importKey('jwk', readKey(keyFile(o, x)).priv, EC, false, ['sign']);
    const at = String(x.now()), text = 'pt-look\n' + at + '\n' + p + (body ? '\n' + method + '\n' + createHash('sha256').update(body).digest('hex') : '');
    const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(text))).toString('base64url');
    let r; try { r = await x.fetch(base + p, { method, headers: { 'X-Look-At': at, 'X-Look-Sig': sig, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body }); } catch (e) { throw new Stop(proxyRefused(e) ? '이 컴퓨터의 네트워크 설정이 저장 서버의 주소를 막고 있습니다.' : '저장 서버에 닿지 못했습니다.'); }
    if (r.status === 401) throw new Stop('서버가 이 열쇠를 받지 않았습니다. 열쇠가 서버의 LOOK_PUB 과 다르거나, 이 컴퓨터의 시계가 5분 넘게 틀립니다.');
    const j = await r.json().catch(() => null);
    if (r.status === 404 && !/[?&]k=/.test(p)) throw new Stop('서비스 중인 서버에 이 길이 없습니다(REV 2026122902 부터 있습니다).');
    if (!r.ok || !j) throw new Stop('서버가 ' + r.status + ' 로 답했습니다.');
    return j;
  };
}
async function records(ask, ks) {   // 한 번에 여섯 개씩. 그사이 지워진 것은 null, 읽지 못한 것은 그 까닭(Stop). 하나 때문에 나머지를 못 보는 일이 없게 한다
  const out = [];
  for (let i = 0; i < ks.length; i += 6) out.push(...await Promise.all(ks.slice(i, i + 6).map((k) => ask('GET', '/pt-look?k=' + encodeURIComponent(k)).catch((e) => { if (e instanceof Stop) return /404/.test(e.message) ? null : e; throw e; }))));
  return out;
}
function brief(k, r) { try { const s = signs(r); return [head(k, r)].concat((s.length ? s : ['눈에 띄는 것 없음']).map((t) => '  - ' + t)); } catch (e) { return [k + ' · 기록의 모양이 달라 풀어 읽지 못함(show 로 그대로 볼 수 있음)']; } }
const refused = (no, say, now) => { if (no && no.at && now - no.at < 3 * DAY) say('! 받아쓰기 엔진이 운동 이름 목록을 거절함(' + kst(no.at, 5, 16) + ', ' + (no.st || no.e || '') + (no.d ? ', ' + String(no.d).slice(0, 160) : '') + '). 목록 없이 받아쓰고 있습니다.'); };

const split = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
export async function main(argv, over) {
  const x = { print: console.log, fetch: globalThis.fetch, home: os.homedir(), now: Date.now, env: process.env, root: ROOT, ...over }, o = { rest: [] }, say = (s) => x.print(line(s));
  try {
    for (let i = 0; i < argv.length; i++) { const m = /^--(key|url|ex|as|no|del)$/.exec(argv[i]); if (m) { if (argv[i + 1] === undefined) throw new Stop(argv[i] + ' 뒤에 값이 없습니다.'); o[m[1]] = argv[++i]; } else if (/^--/.test(argv[i])) throw new Stop('모르는 말: ' + argv[i]); else o.rest.push(argv[i]); }
    const cmd = o.rest.shift(), ask = reader(o, x), f = keyFile(o, x);
    if (cmd === 'key') {
      if (!fs.existsSync(f)) { await makeKey(f); say('열쇠를 만들었습니다: ' + f); }
      const pub = readKey(f).pub; say('공개 열쇠: ' + pub); say(pub === served(x) ? '서버 파일의 LOOK_PUB 과 같습니다.' : '서버 파일의 LOOK_PUB 과 다릅니다. 서버에 아직 알리지 않았으면 이렇게 알려야 읽을 수 있습니다: node worker/deploy/server.mjs pub ' + pub);
      return 0;
    }
    if (cmd === 'new' || cmd === 'list') {
      const a = await ask('GET', '/pt-look'), old = path.join(path.dirname(f), 'seen.json'), days = Math.max(1, Math.min(31, Number(o.rest[0]) || 3)), from = kst(x.now() - (days - 1) * DAY, 0, 10).replace(/\//g, '');
      let seen = {}; try { seen = JSON.parse(fs.readFileSync(old, 'utf8')) || {}; } catch (e) { }
      const l = a.list.filter((y) => (cmd === 'new' ? seen[y.k] !== y.up : y.k >= from)).sort((p, q) => (p.k < q.k ? -1 : 1)), rs = await records(ask, l.map((y) => y.k));
      refused(a.no, say, x.now());
      say((cmd === 'new' ? '새로 올라오거나 바뀐 수업 ' : '최근 ' + days + '일의 수업 ') + l.length + '개 (서버에 있는 것 ' + a.list.length + '개)');
      if (a.cut) say('! 기록이 너무 많아 서버가 끝까지 훑지 못했습니다. 아래는 그 가운데 일부입니다.');
      const got = l.map((y, i) => [y.k, rs[i]]), bad = got.filter((y) => y[1] instanceof Stop), when = (r) => Number(r.n && r.n.startAt) || 0;
      got.filter((y) => y[1] && !(y[1] instanceof Stop)).sort((p, q) => when(p[1]) - when(q[1])).forEach(([k, r]) => { say(''); brief(k, r).forEach(say); });
      if (bad.length) { say(''); say('! 읽지 못한 수업 ' + bad.length + '개(다음에 다시 읽습니다): ' + bad.map((y) => y[0] + ' ' + y[1].message).join(' / ')); }
      if (cmd === 'new') fs.writeFileSync(old, JSON.stringify(Object.assign(a.cut ? seen : {}, Object.fromEntries(a.list.filter((y) => !bad.some((b) => b[0] === y.k)).map((y) => [y.k, y.up])))), { mode: 0o600 });   // 다 보인 뒤에 적는다
      return bad.length ? 1 : 0;
    }
    if (cmd === 'show') {
      if (!o.rest[0]) throw new Stop('어느 수업인지 적어 주세요: show <수업 표식>');
      const hit = (await ask('GET', '/pt-look')).list.map((y) => y.k).filter((k) => k.indexOf(o.rest[0]) >= 0);
      if (hit.length !== 1) throw new Stop(hit.length ? '여러 수업이 맞습니다: ' + list(hit) : '그런 수업이 없습니다. 30일이 지난 것은 지워집니다.');
      const r = await ask('GET', '/pt-look?k=' + encodeURIComponent(hit[0])); let l;
      try { l = full(hit[0], r); } catch (e) { l = [hit[0] + ' · 기록의 모양이 달라 그대로 보입니다.', JSON.stringify(r).slice(0, 20000)]; }
      l.forEach(say);
      return 0;
    }
    if (cmd === 'names' || cmd === 'fix') {
      let a;
      if (cmd === 'fix') {
        const b = { ex: split(o.ex).map((s) => s.split(':').map((t) => t.trim())).map((s) => [s[0], s[1] || '기타', s[2] || 'rep']), fix: split(o.as).map((s) => s.split('=').map((t) => t.trim())), no: split(o.no), del: split(o.del) };
        if (b.fix.some((s) => s.length !== 2 || !s[0] || !s[1])) throw new Stop('--as 는 "들린 말=맞는 이름" 으로 적습니다.');
        if (!b.ex.length && !b.fix.length && !b.no.length && !b.del.length) throw new Stop('다듬을 것이 없습니다. --ex, --as, --no, --del 가운데 하나를 적어 주세요.');
        a = await ask('PUT', '/pt-words', Buffer.from(JSON.stringify(b)));
      } else a = await ask('GET', '/pt-words?all=1');
      const cnt = (n) => sum(a.acc.flatMap((y) => y.ex), (r) => (r[0] === n ? r[3] : 0)), c = a.center || {}, m = c.mine || {};
      say('센터가 쓰는 이름 ' + a.list.ex.length + '개' + (a.ask ? ' (AI에 아직 묻지 않은 것 ' + a.ask + ')' : '')); a.list.ex.forEach((r) => say('  ' + r[0] + ' · ' + r[1] + ' · ' + r[2] + (cnt(r[0]) ? ' · 수업 ' + cnt(r[0]) : '')));
      say('잘못 들린 말이나 다른 이름 ' + a.list.fix.length + '개'); a.list.fix.forEach((r) => say('  ' + r[0] + ' → ' + r[1]));
      say('쓰지 않기로 한 말 ' + a.list.no.length + '개' + (a.list.no.length ? ': ' + a.list.no.join(', ') : ''));
      const have = new Set(a.list.ex.concat(a.list.fix).map((r) => r[0]).concat(a.list.no)), wait = a.acc.flatMap((y) => y.ex).filter((r) => !have.has(r[0]));
      say('아직 쓰지 않는 이름 ' + wait.length + '개' + (wait.length ? ': ' + list(wait.map((r) => r[0] + '(확정 ' + r[3] + ', 직접 ' + r[4] + ', 바꾸거나 뺌 ' + r[5] + ')'), 40) : ''));
      say('손으로 다듬은 것: 이름 ' + (m.ex || []).length + ', 바꿔 읽기 ' + (m.fix || []).length + ', 쓰지 않기 ' + (m.no || []).length);
      return 0;
    }
    throw new Stop('할 일을 적어 주세요: new · list [며칠] · show <수업> · names · fix · key');
  } catch (e) { if (!(e instanceof Stop)) throw e; say('멈춤: ' + e.message); return 1; }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const e = process.env;
  if ((e.HTTPS_PROXY || e.https_proxy) && !e.NODE_USE_ENV_PROXY) {   // Node 의 fetch 는 시작할 때 이 값이 있어야 중계 서버를 쓴다
    spawn(process.execPath, ['--disable-warning=UNDICI-EHPA', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...e, NODE_USE_ENV_PROXY: '1' } }).on('exit', (code) => process.exit(code === null ? 1 : code));
  } else main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
