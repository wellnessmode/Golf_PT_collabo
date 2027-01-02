// 인바디 설치·중지 파일을 진짜 윈도우에서 눌러 보는 시험 — GitHub 의 윈도우에서 돈다(.github/workflows/inbody-windows.yml)
// 바깥으로 나가는 것은 없다: 설정의 서버 주소를 이 PC 안의 빈 자리로 바꾸고, 측정 파일은 지어낸 것만 쓴다.
// 화면 기록은 누구나 볼 수 있으니 설정 파일과 연결 코드의 내용은 찍지 않는다.
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
if (process.platform !== 'win32'){ console.log('윈도우에서만 돕니다.'); process.exit(0); }

var REPO = path.join(__dirname, '..');
var V1 = '2bf16842ba';                                            // 12월 16일 판(PT 앱으로 보내기 전)
var V2 = '029b1a7761';                                            // 고치기 전 판
var ROOT = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'ib-'));
var STARTUP = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
var LNK = path.join(STARTUP, 'GolfPT-InBody.lnk');
var NOWHERE = 'https://127.0.0.1:9';
var HEAD = require('./fixtures_lb120_header.js');
var began = Date.now(), n = 0, bad = 0;

function say(t){ console.log(('   ' + Math.round((Date.now() - began) / 1000)).slice(-4) + '초  ' + t); }
function ok(c, t){ n++; if (!c) bad++; say((c ? '통과  ' : '실패  ') + t); return !!c; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
async function until(f, sec){ for (var i = 0; i < sec * 2; i++){ if (f()) return true; await sleep(500); } return !!f(); }

// ---------------- 폴더 만들기 ----------------
function csvDir(name){
  var cols = HEAD.replace(/,$/, '').split('","').map(function(c){ return c.replace(/"/g, ''); });
  var v = {'1. Name':'KIM TEST', '7. Mobile Number':'01000000000', '14. Test Date / Time':'20261201093000', '15. Weight':'70.4', '33. SMM (Skeletal Muscle Mass)':'31.5', '39. PBF (Percent Body Fat)':'20.2'};
  var d = path.join(ROOT, name); fs.mkdirSync(d, {recursive:true});
  var f = path.join(d, 'a_20261201093000.csv'), t = new Date(Date.now() - 3600000);
  fs.writeFileSync(f, HEAD + '\r\n' + cols.map(function(c){ return JSON.stringify(v[c] || '-'); }).join(',') + ',\r\n'); fs.utimesSync(f, t, t);
  return d;
}
function safe(dir, csv){                                           // 견본 설정의 서버 주소와 인바디 폴더를 시험용으로
  fs.readdirSync(dir).filter(function(f){ return /^config.*\.json$/.test(f); }).forEach(function(f){
    var p = path.join(dir, f), o = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
    ['SUPABASE_URL', 'R2_WORKER_URL'].forEach(function(k){ if (o[k]) o[k] = NOWHERE; });
    ['SUPABASE_ANON_KEY', 'R2_API_KEY'].forEach(function(k){ if (o[k]) o[k] = 'x'; });
    if (o.watchDir) o.watchDir = csv;
    fs.writeFileSync(p, JSON.stringify(o, null, 2));
  });
}
function put(rev, dir, csv){                                       // 내려받은 묶음과 같게 저장소에 든 그대로 푼다
  fs.mkdirSync(dir, {recursive:true});
  var ls = cp.execFileSync('git', ['-C', REPO, 'ls-tree', '-z', '--name-only', rev, 'agent/inbody/'], {encoding:'utf8'}).split('\0').filter(Boolean);
  ls.forEach(function(f){ fs.writeFileSync(path.join(dir, path.basename(f)), cp.execFileSync('git', ['-C', REPO, 'show', rev + ':' + f], {maxBuffer:1e8})); });
  safe(dir, csv);
}

// ---------------- 보기 ----------------
function procs(){
  var q = "Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='wscript.exe' OR Name='cscript.exe'\" | ForEach-Object { '' + $_.ProcessId + '|' + $_.Name + '|' + $_.CommandLine }";
  var s = cp.execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ' + q], {encoding:'utf8'});
  var out = {node:[], launcher:[], other:[]};
  s.split(/\r?\n/).filter(Boolean).forEach(function(l){
    var a = l.split('|'), cmd = a.slice(2).join('|').trim();
    if (/inbody-agent\.js"?$/.test(cmd)) out.node.push(+a[0]);
    else if (/start-hidden\.vbs/.test(cmd)) out.launcher.push(+a[0]);
    else if (/other-program/.test(cmd)) out.other.push(+a[0]);
  });
  return out;
}
function count(p){ return '실행기 ' + p.launcher.length + ', 프로그램 ' + p.node.length; }
function text(dir, f){ try{ return fs.readFileSync(path.join(dir, f), 'utf8'); }catch(e){ return ''; } }
function json(dir, f){ return JSON.parse(text(dir, f).replace(/^\uFEFF/, '')); }
function has(dir, f){ return fs.existsSync(path.join(dir, f)); }
var CODE = 'PT앱_인바디_연결코드.txt', SETUP = '인바디_설치_자동시작.bat', HALT = '인바디_중지.bat';
function codeOf(dir){ return (text(dir, CODE).match(/^NGIB1\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}$/m) || [''])[0]; }
function lines(buf){                                               // 배치 파일의 글은 CP949, 프로그램의 글은 UTF-8
  var out = [], s = 0;
  for (var i = 0; i <= buf.length; i++) if (i === buf.length || buf[i] === 10){
    var b = buf.subarray(s, i); s = i + 1;
    try{ out.push(new TextDecoder('utf-8', {fatal:true}).decode(b)); }catch(e){ out.push(new TextDecoder('euc-kr').decode(b)); }
  }
  return out.join('\n').replace(/\r/g, '');
}

// ---------------- 누르기 ----------------
function press(dir, bat, keys){                                    // 더블클릭한 것과 같게: 한글 창, 그 폴더의 파일
  return new Promise(function(done){
    var c = cp.spawn('cmd.exe', ['/d', '/s', '/c', '"chcp 949>nul & call "' + path.join(dir, bat) + '""'], {windowsVerbatimArguments:true, cwd:os.tmpdir()});
    var b = []; c.stdout.on('data', function(x){ b.push(x); }); c.stderr.on('data', function(x){ b.push(x); });
    c.stdin.on('error', function(){}); c.stdin.end(keys || '');
    c.on('exit', function(code){ setTimeout(function(){ done({code:code, out:lines(Buffer.concat(b))}); }, 200); });
  });
}
function launch(dir){ cp.spawn('wscript.exe', [path.join(dir, 'start-hidden.vbs')], {detached:true, stdio:'ignore', cwd:os.tmpdir()}).unref(); }
function reboot(){                                                 // PC 를 껐다 켠 것과 같게: 다 끄고 시작프로그램 바로가기만 연다
  kill(procs());
  cp.execFileSync('cmd.exe', ['/d', '/s', '/c', '"start "" "' + LNK + '""'], {windowsVerbatimArguments:true});
}
function target(){ return cp.execFileSync('powershell', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; (New-Object -ComObject WScript.Shell).CreateShortcut('" + LNK + "').Arguments"], {encoding:'utf8'}).trim(); }
function kill(p){ p.launcher.concat(p.node).forEach(function(id){ try{ process.kill(id, 'SIGKILL'); }catch(e){} }); }
function shut(){ try{ cp.execFileSync('taskkill', ['/f', '/im', 'notepad.exe'], {stdio:'ignore'}); }catch(e){} }
function show(r){ console.log(r.out.split('\n').filter(function(l){ return l.trim(); }).map(function(l){ return '        | ' + l; }).join('\n')); }

(async function(){
  fs.mkdirSync(STARTUP, {recursive:true});
  var csv = csvDir(path.join('LookinBody120', 'EMR', 'CSV')), lb = path.join(ROOT, 'LookinBody120', 'Database'), od = path.join(ROOT, 'other-program'); fs.mkdirSync(od);
  fs.writeFileSync(path.join(od, 'agent.js'), 'setInterval(function(){}, 1000);');
  var other = cp.spawn(process.execPath, [path.join(od, 'agent.js')], {stdio:'ignore'});     // 같은 PC 의 다른 프로그램(타석 프로그램 등)
  // 인바디 프로그램의 자료 파일: 지어낸 여섯 사람의 측정 48건
  fs.mkdirSync(lb); fs.writeFileSync(path.join(lb, 'LookinBody.mdb'), require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_lb120_split.mdb.gz')))); fs.utimesSync(path.join(lb, 'LookinBody.mdb'), new Date(Date.now() - 3600000), new Date(Date.now() - 3600000));
  var p, r, was;

  say('가. 고치기 전 판이 두 번 켜진 PC');
  var A = path.join(ROOT, '바탕 화면', '운영앱', 'inbody'); put(V1, A, csv);
  fs.copyFileSync(path.join(A, 'config.sample.json'), path.join(A, 'config.json'));
  launch(A); await until(function(){ return /시작 =====/.test(text(A, 'inbody-agent.log')); }, 30);
  launch(A); await sleep(6000);
  p = procs(); ok(p.launcher.length === 2 && p.node.length === 1, '두 번 켜면 실행기 둘에 프로그램 하나 — ' + count(p));
  r = await press(A, HALT); await sleep(16000);
  p = procs(); say('참고  고치기 전 중지를 누르고 16초 뒤 — ' + count(p));
  if (p.node.length !== 1 || p.launcher.length < 1){ launch(A); await sleep(6000); }
  if (procs().launcher.length < 2){ launch(A); await sleep(5000); }
  was = procs(); ok(was.launcher.length >= 2 && was.node.length === 1, '새 파일을 덮어쓰기 전 — ' + count(was));

  say('나. 새 파일을 덮어쓰고 설치를 누름');
  put('HEAD', A, csv);
  r = await press(A, SETUP); show(r); shut();
  ok(r.code === 0 && /\[완료\] 켜졌습니다/.test(r.out), '켜졌다고 알림');
  ok(codeOf(A) && json(A, 'config.pt.json').PT_INBOX === codeOf(A), '연결 코드 파일이 생김');
  ok(/지점: 피티앤골프/.test(r.out) && /보내는 앱: 피티앤골프 앱, PT 수업일지 앱/.test(r.out) && /가장 최근 파일: 읽었습니다/.test(r.out) && r.out.indexOf('KIM') < 0, '지점, 보내는 앱, 인바디 파일을 보여 줌(이름은 없음)');
  ok(/지난 기록: 49건 \(2020-01 ~ 2026-12\)/.test(r.out) && !/김하나|01000000/.test(r.out), '백업해 가져온 지난 기록의 수를 보여 줌');
  await sleep(5000); p = procs();
  ok(p.launcher.length === 1 && p.node.length === 1, '하나만 돎 — ' + count(p));
  ok(!was.launcher.concat(was.node).some(function(id){ return p.launcher.concat(p.node).indexOf(id) >= 0; }), '먼저 돌던 것은 모두 꺼짐');
  ok(/v4 시작 =====/.test(text(A, 'inbody-agent.log')), '새 판이 돎');
  ok(!has(A, 'agent.stop'), '중지 표시가 남지 않음');
  var st = json(A, 'state.json'); ok(Object.keys(st.rows).length === 1 && Object.keys(st.pt).length === 1 && !('PT_INBOX' in json(A, 'config.json')), '쓰던 설정은 그대로이고, 옛 측정은 다시 보내지 않음');

  say('다. 설치를 한 번 더 누름, 두 창에서 한꺼번에 누름');
  var code = codeOf(A); was = procs(); fs.unlinkSync(path.join(A, CODE));
  r = await press(A, SETUP); shut(); p = procs();
  ok(r.code === 0 && codeOf(A) === code, '코드는 바뀌지 않고, 지웠던 코드 파일은 다시 생김');
  ok(p.launcher.length === 1 && p.node.length === 1 && was.node[0] !== p.node[0], '새로 켠 하나만 돎 — ' + count(p));
  var two = await Promise.all([press(A, SETUP), press(A, SETUP)]); shut(); await sleep(16000); p = procs();
  ok(two.every(function(x){ return x.code === 0; }) && p.launcher.length === 1 && p.node.length === 1 && codeOf(A) === code, '한꺼번에 눌러도 하나만 돎 — ' + count(p));

  say('라. 중지를 누름');
  r = await press(A, HALT); show(r); p = procs();
  ok(r.code === 0 && /\[완료\] 멈췄습니다/.test(r.out), '멈췄다고 알림');
  ok(p.launcher.length === 0 && p.node.length === 0 && !has(A, 'agent.stop'), '다 꺼짐 — ' + count(p));
  ok(p.other.length === 1 && other.exitCode === null, '같은 PC 의 다른 프로그램은 그대로');

  // 시작프로그램 바로가기에는 그 윈도우의 지역 글자만 담긴다. 시험하는 윈도우는 영문이라 한글 폴더 이름이 물음표가 되므로
  // (한글 윈도우에서는 그대로 담긴다) 다시 켜는 시험만 영문 폴더에서 한다.
  say('참고  한글 폴더의 바로가기가 가리키는 곳: ' + target());
  say('마. PC 를 다시 켬');
  var F = path.join(ROOT, 'desk top', 'inbody'); put('HEAD', F, csv);
  fs.copyFileSync(path.join(F, 'config.sample.json'), path.join(F, 'config.json'));
  r = await press(F, SETUP); shut(); ok(r.code === 0 && target().indexOf(path.join(F, 'start-hidden.vbs')) >= 0, '시작프로그램에 등록됨');
  fs.unlinkSync(path.join(F, 'agent.on')); reboot();
  ok(await until(function(){ return has(F, 'agent.on'); }, 40), '저절로 켜짐');
  p = procs(); ok(p.launcher.length === 1 && p.node.length === 1, '하나만 돎 — ' + count(p));

  say('바. 고치기 전 판(PT 앱 설정까지 있음)에서 PC 를 다시 켬');
  kill(procs()); await sleep(1000);
  var B = path.join(ROOT, 'old desk', 'inbody'); put(V2, B, csv);
  fs.copyFileSync(path.join(B, 'config.sample.json'), path.join(B, 'config.json'));
  launch(B); await until(function(){ return /시작 =====/.test(text(B, 'inbody-agent.log')); }, 30);
  kill(procs()); await sleep(1000);
  r = await press(B, SETUP); await until(function(){ return codeOf(B); }, 30);
  ok(codeOf(B), '고치기 전 판도 먼저 돌던 것이 없으면 코드가 생김');
  fs.writeFileSync(path.join(B, 'config.pt.json'), fs.readFileSync(path.join(B, 'config.pt.sample.json'))); fs.unlinkSync(path.join(B, CODE));
  reboot(); ok(await until(function(){ return codeOf(B); }, 40), '고치기 전 판도 PC 를 다시 켜면 코드가 생김');
  p = procs(); ok(p.launcher.length === 1 && p.node.length === 1, '하나만 돎 — ' + count(p));

  say('사. 다른 폴더의 1호점 첫 설치, 꺼지지 않는 옛 프로그램');
  kill(procs()); await sleep(1000);
  var C = path.join(ROOT, 'PT SHOP', 'inbody'); put('HEAD', C, csv);
  var D = path.join(ROOT, 'stuck', 'inbody'); put('HEAD', D, csv);
  var hold = cp.spawn('cmd.exe', ['/d', '/s', '/c', '"ping -n 200 127.0.0.1 >> node-crash.log"'], {windowsVerbatimArguments:true, cwd:D, stdio:'ignore'}); await sleep(1500);
  var both = await Promise.all([press(C, SETUP, '1\r\n'), press(D, HALT)]); shut();
  r = both[0]; show(r);
  ok(r.code === 0 && json(C, 'config.json').branch === '피티샵' && !has(C, 'config.pt.json'), '1 을 누르면 1호점 설정');
  ok(/지점: 피티샵/.test(r.out) && /보내는 앱: PT 수업일지 앱\n/.test(r.out) && codeOf(C) && /피티샵/.test(text(C, CODE)), '1호점 연결 코드가 생김');
  r = both[1]; show(r);
  ok(r.code === 1 && /\[오류\] 아직 멈추지 않았습니다/.test(r.out) && !has(D, 'agent.stop'), '꺼지지 않으면 꺼지지 않았다고 알림');
  try{ cp.execFileSync('taskkill', ['/f', '/t', '/pid', String(hold.pid)], {stdio:'ignore'}); }catch(e){}
  r = await press(C, HALT); p = procs(); ok(r.code === 0 && p.launcher.length === 0 && p.node.length === 0, '1호점도 멈춤 — ' + count(p));

  other.kill(); try{ fs.unlinkSync(LNK); }catch(e){}
  console.log(bad ? '\n' + n + '개 가운데 실패 ' + bad + '개' : '\n' + n + '개 모두 통과');
  process.exit(bad ? 1 : 0);
})().catch(function(e){ console.log('시험이 멈춤:', e && e.stack || e); try{ kill(procs()); }catch(x){} process.exit(1); });
