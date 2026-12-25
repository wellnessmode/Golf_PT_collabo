/* 설치형 앱에 진짜 수업일지 화면을 띄우고 수업 하나를 끝까지 돌린다: 시작 → 화면 끄기(또는 다른 앱) → 다시 열기 → 종료 → 정리.
 *
 *   node native/e2e/run.js android <잠들 초> [결과 폴더]      앱(시험판)이 깔린 에뮬레이터 하나가 켜져 있어야 한다
 *   node native/e2e/run.js ios <잠들 초> [결과 폴더]          앱(시험판)이 깔린 시뮬레이터 하나가 켜져 있어야 한다. SIM=<UDID>
 *
 * 보는 것: 화면이 잠든 동안의 소리가 하나도 빠지지 않고, 겹치지도 않고 받아쓰기로 갔는가. 끝난 뒤 정리까지 되었는가.
 */
'use strict';
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const os = process.argv[2], SLEEP = Number(process.argv[3]) || 240, OUT = process.argv[4] || path.join(require('os').tmpdir(), 'ng-e2e');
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
    shot: (f) => { adb('shell', 'screencap', '-p', '/sdcard/s.png'); adb('pull', '/sdcard/s.png', f); }
  },
  ios: {
    open: () => { sim('privacy', UDID, 'grant', 'microphone', APP); sim('terminate', UDID, APP); sim('launch', UDID, APP, '-ngURL', BASE + '/__start'); },
    hide: () => { sim('launch', UDID, 'com.apple.Preferences'); },
    show: () => { sim('launch', UDID, APP); },
    shot: (f) => { sim('io', UDID, 'screenshot', f); }
  }
}[os];
if (!PHONE) { console.error('android 또는 ios 를 적으세요'); process.exit(2); }

let total = 0, failed = 0;
function ok(c, name, more) { total++; if (!c) failed++; console.log((c ? '  ok   ' : '  FAIL ') + name + (more === undefined ? '' : ' · ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 700))); return c; }

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const srv = spawn('node', [path.join(__dirname, 'serve.js'), String(PORT), path.join(OUT, 'sound')], { stdio: ['ignore', 'inherit', 'inherit'] });
  const st = async () => (await fetch(BASE + '/__state')).json(), go = (k) => fetch(BASE + '/__do?k=' + k);
  const until = async (fn, ms, what) => { const end = Date.now() + ms; for (;;) { let s = null; try { s = await st(); } catch (e) { } const v = s && fn(s); if (v) return v; if (Date.now() > end) throw new Error(ms / 1000 + '초를 기다려도 오지 않음: ' + what + ' · 마지막 상태 ' + JSON.stringify(s && s.last)); await wait(500); } };
  const heard = (k) => (s) => s.says.find((x) => x.k === k), bad = (s) => { const f = s.says.find((x) => x.k === 'fail'); if (f) throw new Error('화면에서 실패: ' + JSON.stringify(f)); return null; };
  const shot = (n) => { try { PHONE.shot(path.join(OUT, os + '-' + n + '.png')); } catch (e) { } };
  try {
    await until((s) => s.now, 10000, '시험 서버'); PHONE.open();
    const r = await until((s) => heard('ready')(s) || bad(s), 90000, '앱 첫 화면'); ok(r.nat, '수업일지 화면이 앱의 녹음기를 알아본다', r.ua);
    await go('start'); const on = await until((s) => heard('rec-on')(s) || bad(s), 60000, '녹음 켜짐'); ok(on.native, '폰의 녹음기로 녹음을 켰다', on.nat + ' ' + on.label); const t0 = on.rt;
    await wait(8000); shot('lesson');
    PHONE.hide(); const tHide = Date.now(); console.log('화면에서 사라짐. ' + SLEEP + '초 기다립니다.');
    await wait(SLEEP * 1000); shot('hidden');
    PHONE.show(); const tShow = Date.now();
    await until((s) => s.last && s.last.rt > tShow && s.last.vis && s.last, 60000, '앱이 다시 보임');
    const c = await until((s) => s.last.rt > tShow + 1500 && s.last.on && !s.last.sync && s.last.ok >= Math.floor((tShow - t0) / 1000 / 200) && !s.last.wait && s.last, 180000, '밀린 소리를 모두 보냄');
    console.log('다시 연 뒤 ' + ((c.rt - tShow) / 1000).toFixed(1) + '초 만에 밀린 소리를 모두 보냈다'); shot('back');
    const g = (await st()).gap; console.log('화면이 잠들어 있던 틈(시작, 길이 초): ' + JSON.stringify(g));
    await go('end'); const d = await until((s) => heard('done')(s) || bad(s), 240000, '수업 종료와 정리'); shot('review');
    const s = await st(), len = (d.endAt - d.startAt) / 1000, tx = d.tx.slice().sort((a, b) => a[0] - b[0]);
    let hole = 0, twice = 0, at = 0; tx.forEach((x) => { if (x[0] > at) hole += x[0] - at; else twice += at - x[0]; at = Math.max(at, x[0] + x[1]); }); hole += Math.max(0, len - at);
    const sec = s.stt.reduce((n, x) => n + x.sec, 0);
    console.log('수업 ' + len.toFixed(1) + '초, 받아쓴 구간 ' + tx.length + '개: ' + JSON.stringify(tx)); console.log('받은 파일: ' + JSON.stringify(s.stt.map((x) => [x.n, x.sec, x.size, x.eng, x.wav ? 'wav' : 'm4a'])));
    ok(len > SLEEP, '수업이 잠든 시간보다 길다', len.toFixed(1) + '초');
    ok(hole < 3, '빠진 소리가 3초를 넘지 않는다', hole.toFixed(1) + '초'); ok(twice < 0.5, '두 번 보낸 소리가 없다', twice.toFixed(1) + '초');
    ok(Math.abs(sec - tx.reduce((n, x) => n + x[1], 0)) < 1 + tx.length * 0.2, '파일에 든 소리의 길이가 적힌 길이와 같다', sec.toFixed(1) + '초');
    ok(d.ai === 'ok', '수업이 정리되었다', d.ex.join(', ')); ok(d.gapMs < 3000, '화면에 적힌 빠진 시간이 3초를 넘지 않는다', d.gapMs + 'ms');
    ok(!s.complaints.length, '저장 서버 흉내가 본 잘못된 요청이 없다', s.complaints); const err = s.says.filter((x) => x.k === 'error'); ok(!err.length, '화면에 오류가 없다', err);
  } catch (e) { failed++; console.log('  FAIL 멈춤: ' + e.message); shot('fail'); }
  srv.kill();
  console.log((failed ? 'FAILED ' : 'PASSED ') + os + ' · ' + total + ' checks, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
