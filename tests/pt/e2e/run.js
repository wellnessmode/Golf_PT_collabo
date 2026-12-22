#!/usr/bin/env node
/* 모든 flow 를 동시에(브라우저 최대 4개) 돌린다. 하나라도 실패하면 1 로 끝난다.
 *   node tests/pt/e2e/run.js            전부
 *   node tests/pt/e2e/run.js a d        이름이 flow-a…, flow-d… 인 것만
 *   PT_E2E_OUT=<폴더>  화면 사진과 기록(<폴더>/<이름>.log)을 둘 곳. 기본은 <OS 임시 폴더>/pt-e2e
 *   PT_E2E_REQUIRE=1   Playwright 나 브라우저가 없어 건너뛴 것도 실패로 친다(자동 검사용)
 *   PT_E2E_JOBS=2      동시에 띄울 브라우저 수(1~4) */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.resolve(process.env.PT_E2E_OUT || path.join(os.tmpdir(), 'pt-e2e'));
const JOBS = Math.min(4, Math.max(1, Number(process.env.PT_E2E_JOBS) || 4));
const want = process.argv.slice(2).map((x) => x.toLowerCase());
const flows = fs.readdirSync(__dirname).filter((f) => /^flow-[a-z0-9-]+\.js$/.test(f)).sort().filter((f) => !want.length || want.some((w) => f.indexOf('flow-' + w) === 0));
if (!flows.length) { console.error('돌릴 flow 가 없습니다: ' + want.join(' ')); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

function one(f) {
  return new Promise((done) => {
    const t0 = Date.now(), c = spawn(process.execPath, [path.join(__dirname, f)], { env: Object.assign({}, process.env, { PT_E2E_OUT: OUT }), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => { out += '\n  FAIL 120초 안에 끝나지 않아 멈췄습니다\n'; c.kill('SIGKILL'); }, 120000);
    c.on('close', (code) => {
      clearTimeout(kill);
      const log = path.join(OUT, f.replace(/^flow-|\.js$/g, '') + '.log'); 
      try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(log, out); } catch (e) { console.log('     기록을 남기지 못했습니다: ' + e.message); }   // 도는 사이에 폴더가 지워져도 결과는 끝까지 센다
      const last = (/^(?:PASSED|FAILED|SKIP) .*$/gm.exec(out) || [''])[0];
      const st = code !== 0 ? 'FAIL' : /^SKIP /m.test(out) ? 'skip' : 'ok';
      console.log((st + '    ').slice(0, 5) + f.replace(/\.js$/, '') + '  ' + ((Date.now() - t0) / 1000).toFixed(1) + 's  ' + last.replace(/ · \/.*$/, ''));
      if (code !== 0) console.log(out.split('\n').filter((l, i, a) => /^  FAIL/.test(l) || (/^ {9}/.test(l) && a.slice(0, i).reverse().find((x) => !/^ {9}/.test(x)).indexOf('  FAIL') === 0)).map((l) => '      ' + l).join('\n') + '\n        전체 기록: ' + log);
      done(st);
    });
  });
}
(async () => {
  const t0 = Date.now(), q = flows.slice(), res = [];
  await Promise.all(Array.from({ length: Math.min(JOBS, q.length) }, async () => { while (q.length) res.push(await one(q.shift())); }));
  const n = (s) => res.filter((x) => x === s).length;
  console.log('\n' + flows.length + ' flows, ' + n('ok') + ' passed, ' + n('FAIL') + ' failed' + (n('skip') ? ', ' + n('skip') + ' skipped(Playwright 없음)' : '') + ' · ' + ((Date.now() - t0) / 1000).toFixed(1) + 's · ' + OUT);
  if (n('skip') === flows.length) console.log('주의: 모두 건너뛰었습니다. 아무것도 확인하지 않은 것입니다.' + (process.env.PT_E2E_REQUIRE === '1' ? '' : ' (PT_E2E_REQUIRE=1 이면 실패로 끝납니다)'));
  process.exit(n('FAIL') || (n('skip') && process.env.PT_E2E_REQUIRE === '1') ? 1 : 0);
})();
