/* 설치형 앱에 진짜 수업일지 화면을 띄우고 수업 하나를 끝까지 돌린다: 시작 → 화면 끄기(또는 다른 앱) → 다시 열기 → 종료 → 정리.
 *
 *   node native/e2e/run.js android <잠들 초> [결과 폴더] [close]      앱(시험판)이 깔린 에뮬레이터 하나가 켜져 있어야 한다
 *   node native/e2e/run.js ios <잠들 초> [결과 폴더] [close]          앱(시험판)이 깔린 시뮬레이터 하나가 켜져 있어야 한다. SIM=<UDID>
 *   E2E_MIC=<명령> 녹음이 켜진 뒤 돌릴 명령(에뮬레이터 마이크에 소리 넣기)
 *   E2E_MAI=ok 폰의 녹음을 그대로 받아 주는 MAI. 적지 않으면 형식을 거절하는 MAI 라서, 화면이 폰의 녹음을 WAV 로 풀어 다시 보낸다
 *
 * 보는 것: 화면이 잠든 동안의 소리가 하나도 빠지지 않고, 겹치지도 않고 받아쓰기로 갔는가. 끝난 뒤 정리까지 되었는가.
 * close 를 적으면 잠든 사이에 앱이 꺼진다. 갤럭시는 녹음기가 따로 돌아 그래도 빠지는 소리가 없어야 하고, 아이폰은 꺼져 있던 동안만 빠지고 그만큼이 화면에 적혀야 한다.
 */
'use strict';
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const os = process.argv[2], SLEEP = Number(process.argv[3]) || 240, OUT = process.argv[4] || path.join(require('os').tmpdir(), 'ng-e2e'), CLOSE = process.argv[5] === 'close';
const PORT = Number(process.env.PORT) || 8787, BASE = 'http://localhost:' + PORT, APP = os === 'android' ? 'kr.nationalgym.pt.trial' : 'kr.nationalgym.pt';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function sh(cmd, args, quiet) { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 90000 }); const o = ((r.stdout || '') + (r.stderr || '')).trim(); if (r.status && !quiet) console.log('  ! ' + cmd + ' ' + args.join(' ').slice(0, 120) + ' → ' + o.slice(0, 300)); return o; }
const adb = (...a) => sh('adb', a), sim = (...a) => sh('xcrun', ['simctl', ...a]), UDID = process.env.SIM || 'booted';
const ACT = APP + '/kr.nationalgym.pt.MainActivity';
const PHONE = {
  android: {
    open: () => { adb('reverse', 'tcp:' + PORT, 'tcp:' + PORT); ['RECORD_AUDIO', 'POST_NOTIFICATIONS', 'CAMERA'].forEach((p) => adb('shell', 'pm', 'grant', APP, 'android.permission.' + p)); adb('shell', 'am', 'force-stop', APP); adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', BASE + '/__start', '-n', ACT); },
    hide: () => { adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP'); adb('shell', 'dumpsys', 'deviceidle', 'force-idle'); },
    show: () => { adb('shell', 'dumpsys', 'deviceidle', 'unforce'); adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); adb('shell', 'wm', 'dismiss-keyguard'); adb('shell', 'am', 'start', '-W', '-n', ACT); },
    // 화면 쪽 프로세스만 꺼진다(메모리가 모자랄 때처럼). 녹음기는 다른 프로세스다. adb root 를 해 두어야 한다
    close: () => { const p = adb('shell', 'pidof', APP).split(/\s+/)[0]; adb('shell', 'kill', '-9', p); return '프로세스 ' + p; },
    reopen: () => { adb('shell', 'am', 'start', '-W', '-n', ACT, '-d', BASE + '/pt/'); },
    shot: (f) => { adb('shell', 'screencap', '-p', '/sdcard/s.png'); adb('pull', '/sdcard/s.png', f); },
    small: (f, to) => sh('ffmpeg', ['-loglevel', 'error', '-y', '-i', f, '-vf', 'scale=36:-2', to])
  },
  ios: {
    open: () => { sim('privacy', UDID, 'grant', 'microphone', APP); sim('terminate', UDID, APP); sim('launch', UDID, APP, '-ngURL', BASE + '/__start', '-ngSynth', '1'); },   // GitHub 의 맥에는 마이크가 없다: 소리의 내용만 정해진 것으로 바꾼다
    hide: () => { sim('launch', UDID, 'com.apple.Preferences'); },
    show: () => { sim('launch', UDID, APP); },
    close: () => sim('terminate', UDID, APP),
    reopen: () => { sim('launch', UDID, APP, '-ngURL', BASE + '/pt/', '-ngSynth', '1'); },
    shot: (f) => { sim('io', UDID, 'screenshot', f); },
    small: (f, to) => sh('sips', ['--resampleWidth', '36', f, '--out', to])
  }
}[os] || (process.env.E2E_PHONE && require(process.env.E2E_PHONE)({ BASE, os }));   // 이 시험을 폰 없이 돌려 볼 때만 쓰는 자리
if (!PHONE) { console.error('android 또는 ios 를 적으세요'); process.exit(2); }

let total = 0, failed = 0, mic = null;
function ok(c, name, more) { total++; if (!c) failed++; console.log((c ? '  ok   ' : '  FAIL ') + name + (more === undefined ? '' : ' · ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 700))); return c; }

// 받은 WAV 를 차례로 이어, 1초마다 넣어 준 '딱'(1000Hz) 사이가 정말 1초인지 센다. 소리를 넣는 길(에뮬레이터)이 멎었다 이어진 데도 함께 잡히므로 판정에는 쓰지 않고 적기만 한다
function ticks(dir) {
  const fs = require('fs'), N = 320, all = [], on = []; let n = 0, was = false;
  fs.readdirSync(dir).filter((f) => /\.wav$/.test(f)).sort().forEach((f) => { const b = fs.readFileSync(path.join(dir, f)), i = b.indexOf('data') + 8; for (let k = i; k + 1 < b.length; k += 2) all.push(b.readInt16LE(k)); });
  for (let k = 0; k + N <= all.length; k += N, n++) {   // 20ms 마다 1000Hz 의 몫
    let re = 0, im = 0, e = 1; for (let j = 0; j < N; j++) { const x = all[k + j], w = 2 * Math.PI * 1000 * j / 16000; re += x * Math.cos(w); im += x * Math.sin(w); e += x * x; }
    const is = e / N > 4e6 && 2 * (re * re + im * im) / (N * e) > 0.6; if (is && !was) on.push(n * 0.02); was = is;
  }
  const d = on.slice(1).map((x, i) => x - on[i]); return { 초: Math.round(all.length / 1600) / 10, 신호: on.length, 한초: d.filter((x) => Math.abs(x - 1) < 0.05).length, 다른틈: d.map((x, i) => [Math.round(on[i] * 10) / 10, Math.round(x * 100) / 100]).filter((x) => Math.abs(x[1] - 1) >= 0.05).slice(0, 12) };
}

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const srv = spawn('node', [path.join(__dirname, 'serve.js'), String(PORT), path.join(OUT, 'sound')], { stdio: ['ignore', 'inherit', 'inherit'] });
  const st = async () => (await fetch(BASE + '/__state')).json(), go = (k) => fetch(BASE + '/__do?k=' + k);
  const until = async (fn, ms, what) => { const end = Date.now() + ms; for (;;) { let s = null; try { s = await st(); } catch (e) { } const v = s && fn(s); if (v) return v; if (Date.now() > end) throw new Error(ms / 1000 + '초를 기다려도 오지 않음: ' + what + ' · 마지막 상태 ' + JSON.stringify(s && s.last)); await wait(500); } };
  const heard = (k) => (s) => s.says.find((x) => x.k === k), bad = (s) => { const f = s.says.find((x) => x.k === 'fail'); if (f) throw new Error('화면에서 실패: ' + JSON.stringify(f)); return null; };
  const shot = (n) => { try { PHONE.shot(path.join(OUT, os + '-' + n + '.png')); } catch (e) { } };
  // 넘어진 때의 그림은 글자를 읽을 수 없게 줄여서만 남긴다. 작업 기록은 누구나 볼 수 있고, 그때 앱이 시험 주소가 아니라 진짜 주소를 열고 있으면 로그인 화면에 사람 이름이 보인다
  const stuck = () => { const fs = require('fs'), f = path.join(OUT, os + '-fail.png'), t = path.join(OUT, 'fail-small.png'); shot('fail'); try { PHONE.small(f, t); } catch (e) { } fs.rmSync(f, { force: true }); if (fs.existsSync(t)) fs.renameSync(t, f); };
  try {
    await until((s) => s.now, 10000, '시험 서버'); PHONE.open();
    const r = await until((s) => heard('ready')(s) || bad(s), 90000, '앱 첫 화면'); ok(r.nat, '수업일지 화면이 앱의 녹음기를 알아본다', r.ua);
    await go('start'); const on = await until((s) => heard('rec-on')(s) || bad(s), 60000, '녹음 켜짐'); ok(on.native, '폰의 녹음기로 녹음을 켰다', on.nat + ' ' + on.label); const t0 = on.rt;
    if (process.env.E2E_MIC) mic = spawn('sh', ['-c', 'exec ' + process.env.E2E_MIC], { stdio: 'inherit' });
    if (mic) await until((s) => s.last && s.last.on && s.last.db !== null && s.last.db > -40, 90000, '마이크에 소리가 들어옴').catch((e) => console.log('  ! ' + e.message));
    await wait(8000); shot('lesson');
    PHONE.hide(); const tHide = Date.now(); console.log('화면에서 사라짐. ' + SLEEP + '초 기다립니다.');
    if (CLOSE) { await wait(8000); console.log('앱을 끕니다. ' + (await PHONE.close() || '')); }
    const tClose = Date.now(); await wait(SLEEP * 1000); shot('hidden');
    const tShow = Date.now(); if (CLOSE) { PHONE.show(); PHONE.reopen(); } else PHONE.show();
    await until((s) => s.last && s.last.rt > tShow && s.last.vis && s.last, 60000, '앱이 다시 보임');
    const c = await until((s) => s.last.rt > tShow + 1500 && s.last.on && !s.last.sync && s.last.ok >= Math.floor((tShow - t0) / 1000 / 200) && !s.last.wait && s.last, 240000, '밀린 소리를 모두 보냄');
    console.log('다시 연 뒤 ' + ((c.rt - tShow) / 1000).toFixed(1) + '초 만에 밀린 소리를 모두 보냈다'); shot('back');
    const g = (await st()).gap; console.log('화면이 잠들어 있던 틈(시작, 길이 초): ' + JSON.stringify(g));
    if (CLOSE) await wait(20000);
    await go('end'); const d = await until((s) => heard('done')(s) || bad(s), 240000, '수업 종료와 정리'); shot('review');
    const s = await st(), len = (d.endAt - d.startAt) / 1000, tx = d.tx.slice().sort((a, b) => a[0] - b[0]);
    let hole = 0, twice = 0, at = 0; tx.forEach((x) => { if (x[0] > at) hole += x[0] - at; else twice += at - x[0]; at = Math.max(at, x[0] + x[1]); }); hole += Math.max(0, len - at);
    const first = tx.length ? Math.max(0, tx[0][0]) : 0;   // 켜고 나서 마이크에서 첫 소리가 올 때까지. 막 켜진 에뮬레이터에서는 몇 초 걸리기도 한다. 그 뒤로 빠진 소리와 따로 본다(화면은 켜는 데 걸린 시간을 빠진 것으로 세지 않는다)
    const got = s.stt.filter((x) => !x.refused), sec = got.reduce((n, x) => n + x.sec, 0), away = CLOSE && !/android/.test(os) ? (tShow - tClose) / 1000 : 0;   // away = 녹음기까지 꺼져 있던 시간
    console.log('수업 ' + len.toFixed(1) + '초, 받아쓴 구간 ' + tx.length + '개: ' + JSON.stringify(tx)); console.log('받은 파일: ' + JSON.stringify(s.stt.map((x) => [x.n, x.sec, x.size, x.eng, x.wav ? 'wav' : 'm4a', x.refused ? '거절' : ''])));
    ok(len > SLEEP, '수업이 잠든 시간보다 길다', len.toFixed(1) + '초');
    if (away) { ok(hole > away - 3 && hole < away + 12, '빠진 소리는 앱이 꺼져 있던 ' + away.toFixed(1) + '초쯤이다', hole.toFixed(1) + '초'); ok(Math.abs(d.gapMs / 1000 - hole) < 4, '빠진 만큼이 화면에 적혔다', d.gapMs + 'ms'); }
    else { ok(first < 8, '켜고 8초 안에 소리가 들어온다', first.toFixed(1) + '초'); ok(hole - first < 2, '그 뒤로 빠진 소리가 2초를 넘지 않는다', (hole - first).toFixed(1) + '초'); ok(Math.min(Math.abs(d.gapMs / 1000 - hole), Math.abs(d.gapMs / 1000 - (hole - first))) < 2, '화면에 적힌 빠진 시간이 사실과 맞는다', d.gapMs + 'ms'); }
    ok(twice < 0.5, '두 번 보낸 소리가 없다', twice.toFixed(1) + '초');
    ok(Math.abs(sec - tx.reduce((n, x) => n + x[1], 0)) < 1 + tx.length * 0.2, '파일에 든 소리의 길이가 적힌 길이와 같다', sec.toFixed(1) + '초');
    if (s.mai !== 'ok') ok(got.length === tx.length && got.every((x) => x.wav) && s.stt.length - got.length === 1, '폰의 녹음을 화면이 WAV 로 풀어 보냈다(거절은 처음 한 번만)', s.stt.length + '번 보냄');
    if (process.env.E2E_MIC) { const k = ticks(path.join(OUT, 'sound')); console.log('받은 소리 속의 1초 신호: ' + JSON.stringify(k)); }
    ok(d.ai === 'ok', '수업이 정리되었다', d.ex.join(', '));
    // 폰이 웹 화면의 저장소를 지워도 회원과 수업은 앱이 따로 둔 사본에서 되살아난다
    PHONE.hide(); await wait(6000); PHONE.show(); await go('wipe'); const w = await until((x) => heard('wiped')(x) || bad(x), 90000, '저장소 비우기');
    if (ok(w.at > 0, '회원·수업 자료의 사본을 폰 안에 두었다', w)) { const b = await until((x) => x.says.find((y) => y.k === 'ready' && y.rt > w.rt) || bad(x), 60000, '비운 뒤 첫 화면'); await wait(1500); shot('kept'); ok(b.was && b.members === w.members && b.sessions === w.sessions && b.left === w.left, '웹 저장소가 지워져도 회원·수업·남은 회차가 되살아난다', [w.members, w.sessions, w.left, b.members, b.sessions, b.left]); }
    ok(!s.complaints.length, '저장 서버 흉내가 본 잘못된 요청이 없다', s.complaints); const err = (await st()).says.filter((x) => x.k === 'error'); ok(!err.length, '화면에 오류가 없다', err);
  } catch (e) { failed++; console.log('  FAIL 멈춤: ' + e.message); stuck(); }
  srv.kill(); if (mic) mic.kill();
  console.log((failed ? 'FAILED ' : 'PASSED ') + os + ' · ' + total + ' checks, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
