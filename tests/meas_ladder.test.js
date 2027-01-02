// 거리 3단계 시험 — 설치할 것 없이  node tests/meas_ladder.test.js  로 돌린다.
// 2026-12-15 1차 측정(이상렬 드라이버 10구) 값으로 js/app_measure.js 의 measLadder 를 확인하고,
// report.html 의 [비거리 3단계] 칸이 값 없는 줄을 빼고 그리는지 본다.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
var ctx = { S:{}, console:console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/app_measure.js'), 'utf8'), ctx);

// 칸 순서: i,t,bs,cs,ca,fa,cp,fp,aa,sd,sm
var LD = [
  [null,56.5,160.8,8.8],[null,54.4,150.5,-87.7],[null,53.0,140.3,-10.0],[null,46.9,112.7,-9.1],[44.6,56.7,166.4,15.5],
  [43.1,49.1,126.7,-56.7],[null,48.7,133.8,-67.8],[42.9,55.9,163.7,-87.7],[44.2,57.9,188.9,-69.8],[44.0,58.8,185.2,29.7]
];
function rec(rows){
  return { cols:'i,t,bs,cs,ca,fa,cp,fp,aa,sd,sm', clubs:[{ club:'Driver', s:rows.map(function(r,i){ return ['s'+i,i,r[1],r[0],r[2],null,null,null,null,r[3],null]; }) }] };
}
var R = rec(LD), L = ctx.measLadder(R, R.clubs[0]);
assert.strictEqual(L.n, 10);
assert.strictEqual(L.now, 152.9);
assert.strictEqual(L.best5, 173.0);
assert.strictEqual(L.base, 'best5');          // 상위 5구 57.2 + 1.27 = 58.5 ≤ 그날 최고 58.8
assert.ok(Math.abs(L.per - 7.2) < 0.15, 'per ' + L.per);
assert.strictEqual(L.inBand, 4);
assert.strictEqual(L.sideN, 10);

// 클럽스피드가 2구뿐이면 3단계는 안 냄
var R2 = rec(LD.map(function(r,i){ return [i<2?44:null, r[1], r[2], r[3]]; }));
assert.strictEqual(ctx.measLadder(R2, R2.clubs[0]).per, null);
// 샷이 4구뿐이면 아예 없음
var R3 = rec(LD.slice(0,4));
assert.strictEqual(ctx.measLadder(R3, R3.clubs[0]), null);
// 계산에서 뺀 샷(x)은 넣지 않음
var R4 = rec(LD); R4.clubs[0].x = [0,1,2,3,4];
assert.strictEqual(ctx.measLadder(R4, R4.clubs[0]), null);

// report.html 칸 그리기
var html = fs.readFileSync(path.join(root, 'report.html'), 'utf8');
var a = html.indexOf('  var lad=(t&&t.ladder'), b = html.indexOf('  // ── 2. 비포 · 애프터');
assert.ok(a !== -1 && b > a, 'report.html: 거리 3단계 블록을 찾지 못함');
function fn(name){ var i = html.indexOf('function '+name+'('), j = html.indexOf('\n', i); return html.slice(i, j); }
var rctx = {}; vm.createContext(rctx);
vm.runInContext([fn('__esc'), fn('__fmt'), fn('__fmtU'), fn('__num')].join('\n')
  + '\nfunction draw(t){ var html="", esc=__esc, fmt=__fmt, num=__num;\n' + html.slice(a, b) + '\n return html; }', rctx);
var out = rctx.draw({ ladder:{ date:'2026-12-15', band:20, clubs:[ Object.assign({name:'드라이버'}, L), {name:'7번 아이언', n:10, now:123.4, best5:130.6, per:null, base:null} ] } });
assert.ok(out.indexOf('비거리 3단계') !== -1);
assert.ok(out.indexOf('173.0') !== -1 && out.indexOf('+20.1') !== -1);
assert.ok(out.indexOf('4<small>/ 10구') !== -1);
assert.strictEqual((out.match(/헤드 속도가 1 m\/s/g) || []).length, 1);   // 7번 아이언은 3단계 줄 없음
assert.strictEqual(rctx.draw({}), '');
assert.strictEqual(rctx.draw({ ladder:{ clubs:[] } }), '');
console.log('meas_ladder: ok');
