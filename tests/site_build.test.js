// 앱 주소에 올릴 파일 묶음(.github/scripts/build_site.sh) 확인 — node tests/site_build.test.js
//  ① 묶음이 만들어진다  ② 앱이 쓰는 파일은 모두 들어 있다  ③ 서버 쪽 코드·시험·문서·시안은 들어 있지 않다
//  ④ 들어간 파일은 저장소 파일과 한 글자도 다르지 않다  ⑤ 필요한 파일이 빠지면 확인 단계가 잡아낸다
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const { check } = require(path.join(ROOT, '.github/scripts/check_site.js'));
let pass = 0, fail = 0;
function ok(c, msg) { if (c) pass++; else { fail++; console.error('  ✗ ' + msg); } }
function walk(dir, base, out) { base = base || dir; out = out || []; for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); if (fs.statSync(p).isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/')); } return out; }
const has = (base, rel) => { try { return fs.statSync(path.join(base, rel)).isFile(); } catch (e) { return false; } };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
const site = path.join(tmp, 'out');
const r = cp.spawnSync('bash', [path.join(ROOT, '.github/scripts/build_site.sh'), site], { cwd: ROOT, encoding: 'utf8' });
ok(r.status === 0, '묶음 만들기 실패: ' + (r.stderr || '').trim());
const files = r.status === 0 ? walk(site) : [];

// ② 앱이 쓰는 파일
['index.html', 'report.html', 'consent.html', 'manual.html', 'sw.js', 'version.json', 'config.js', 'manifest.json',
 'css/style.css', 'js/app_core.js', 'js/app_dashboard.js', 'js/app_measure.js', 'js/app_live.js', 'assets/logo.png', 'l/index.html',
 'pt/index.html', 'pt/log.html', 'pt/report.html', 'pt/sw.js', 'pt/manifest.webmanifest',
 // 타석 PC 가 내려받는 것 (update.ps1 · gpt-admin.ps1 · remote-*.ps1 · 상태확인.bat 이 부른다)
 'agent/agent.js', 'agent/ftmf-parser.js', 'agent/start-hidden.vbs', 'agent/config.sample.json', 'agent/상태확인.bat',
 'agent/update.ps1', 'agent/gpt-admin.ps1', 'agent/remote-setup.ps1', 'agent/remote-admin-setup.ps1', 'agent/remote-vnc-setup.ps1',
 'agent/player-diag.ps1', 'agent/vnc-indicator.ps1', 'agent/ftmf-diag.ps1'
].forEach(f => ok(has(site, f), '빠진 파일: ' + f));
// 서비스 워커가 미리 받는 파일(하나라도 없으면 앱 설치·업데이트가 실패)
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const assets = (sw.match(/const ASSETS = \[([\s\S]*?)\];/) || [, ''])[1].match(/'\.\/[^']*'/g) || [];
ok(assets.length >= 20, 'sw.js ASSETS 를 읽지 못함');
assets.map(a => a.slice(3, -1)).filter(Boolean).forEach(a => ok(has(site, a), 'sw.js 가 받는 파일이 없음: ' + a));
// vendor 는 통째로
walk(path.join(ROOT, 'vendor')).forEach(f => ok(has(site, 'vendor/' + f), 'vendor 파일이 빠짐: ' + f));

// ③ 올라가면 안 되는 것
['worker', 'tests', 'docs', 'mockups', 'native', 'agent/inbody', '.github', '.git'].forEach(d => ok(!fs.existsSync(path.join(site, d)), '올라가면 안 되는 폴더: ' + d));
files.filter(f => !f.startsWith('vendor/')).forEach(f => ok(!/\.(md|sql|log)$/i.test(f), '올라가면 안 되는 파일: ' + f));
ok(!files.some(f => /(^|\/)\.gitignore$/.test(f)), '.gitignore 가 들어감');

// ④ 저장소 파일과 같다 · 저장소에 없는 파일이 끼어들지 않았다
files.forEach(f => {
  ok(has(ROOT, f), '저장소에 없는 파일이 들어감: ' + f);
  if (has(ROOT, f)) ok(fs.readFileSync(path.join(site, f)).equals(fs.readFileSync(path.join(ROOT, f))), '내용이 다름: ' + f);
});

// ⑤ 필요한 파일이 빠지면 잡아낸다
ok(check(ROOT, site).errors.length === 0, '온전한 묶음인데 오류로 봄: ' + check(ROOT, site).errors.join(' / '));
[['js/app_measure.js', 'index.html 이 부르는 js'], ['assets/icon-192.png', '서비스 워커·매니페스트가 쓰는 아이콘'], ['consent.html', '서비스 워커가 받는 화면'],
 ['pt/js/util.js', 'PT 앱이 부르는 js'], ['config.js', '설정 파일'], ['pt/icons/icon-192.png', 'PT 앱 아이콘']].forEach(([f, what]) => {
  const p = path.join(site, f), keep = fs.readFileSync(p);
  fs.unlinkSync(p);
  ok(check(ROOT, site).errors.length > 0, '빠진 것을 못 잡음: ' + f + ' (' + what + ')');
  fs.writeFileSync(p, keep);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? ('실패 ' + fail + '건 / 통과 ' + pass + '건') : ('ok — 통과 ' + pass + '건'));
process.exit(fail ? 1 : 0);
