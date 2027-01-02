// 측면·정면 바뀜 보정 시험 — 설치할 것 없이  node tests/angle_fix.test.js  로 돌린다.
// ① js/angle_fix.js 와 report.html 안의 블록이 글자 그대로 같은지 ② 규칙이 기대대로 동작하는지 확인.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
var BEGIN = '/* ANGLE-FIX:BEGIN */', END = '/* ANGLE-FIX:END */';
function block(file){
  var s = fs.readFileSync(path.join(root, file), 'utf8');
  var a = s.indexOf(BEGIN), b = s.indexOf(END);
  assert.ok(a !== -1 && b > a, file + ': 블록 표시를 찾지 못함');
  assert.strictEqual(s.indexOf(BEGIN, a + 1), -1, file + ': 블록이 두 번 들어 있음');
  return s.slice(a, b + END.length);
}
var jsBlock = block('js/angle_fix.js'), htmlBlock = block('report.html');
assert.strictEqual(htmlBlock, jsBlock, 'js/angle_fix.js 와 report.html 의 보정 블록이 서로 다름');

// report.html 의 발행 자료 정리 함수도 같이 올린다
var html = fs.readFileSync(path.join(root, 'report.html'), 'utf8');
var fa = html.indexOf('function __fixSnapAngles(t){'), fb = html.indexOf('\n}\n', fa);
assert.ok(fa !== -1 && fb > fa, 'report.html: __fixSnapAngles 를 찾지 못함');
var ctx = {}; vm.createContext(ctx);
vm.runInContext(jsBlock + '\n' + html.slice(fa, fb + 2), ctx);
var fix = ctx.fixShotAngles, active = ctx.angleSwapActive, snap = ctx.__fixSnapAngles;

var IN = '2026-12-15T08:02:00.000Z';        // 3번룸, 바뀐 기간 안 (한국 시각 12/15 17:02)
var BEFORE = '2026-10-18T00:56:00.000Z';    // 3번룸, 정상이던 때 (한국 시각 10/18 09:56)
var S3 = 'bay3/tm_bay3_1797321720_scene.mp4', F3 = 'bay3/tm_bay3_1797321720_fo.mp4', C3 = 'bay3/tm_bay3_1797321720_club.mp4';
var S1 = 'bay1/tm_bay1_1797321720_scene.mp4', F1 = 'bay1/tm_bay1_1797321720_fo.mp4';
var EMB = 'bay3/0a1b2c3d-1111-2222-3333-444455556666_scene.mp4';   // 트랙맨 내장 카메라(아이폰 아님)
function same(a, b){ assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b); }

// 기간·타석 판단
assert.strictEqual(active('bay3', IN), true);
assert.strictEqual(active('bay3', BEFORE), false);
assert.strictEqual(active('bay3', '2026-10-18T14:59:59.000Z'), false);   // 한국 시각 10/18 23:59:59
assert.strictEqual(active('bay3', '2026-10-18T15:00:00.000Z'), true);    // 한국 시각 10/19 00:00:00
assert.strictEqual(active('bay3', '2026-10-19T23:55:00.000Z'), true);    // 한국 시각 10/20 08:55 (바뀐 것 확인된 샷)
assert.strictEqual(active('bay1', IN), false);
assert.strictEqual(active('bay2', IN), false);
assert.strictEqual(active('bay3', ''), false);
assert.strictEqual(active(null, IN), false);

// 3번룸·기간 안: 두 칸을 바꾼다 (다른 속성은 그대로)
same(fix({ dl: S3, fo: F3, club: C3 }, IN), { dl: F3, fo: S3, club: C3 });
// 두 번 적용해도 한 번만
var once = fix({ dl: S3, fo: F3 }, IN); assert.strictEqual(fix(once, IN), once);
// 한쪽만 있는 샷
same(fix({ dl: S3, fo: null }, IN), { dl: null, fo: S3 });
same(fix({ dl: null, fo: F3 }, IN), { dl: F3, fo: null });
var o1 = fix({ dl: null, fo: F3 }, IN); assert.strictEqual(fix(o1, IN), o1);
var o2 = fix({ dl: S3, fo: null }, IN); assert.strictEqual(fix(o2, IN), o2);
// 기간 전·다른 타석: 받은 것을 그대로 돌려준다
var a1 = { dl: S3, fo: F3 }; assert.strictEqual(fix(a1, BEFORE), a1);
var a2 = { dl: S1, fo: F1 }; assert.strictEqual(fix(a2, IN), a2);
// 아이폰이 아닌 영상(내장·볼 카메라)은 측면 칸에 그대로
var a3 = { dl: EMB, fo: null }; assert.strictEqual(fix(a3, IN), a3);
var a4 = { dl: S3, fo: null }; assert.strictEqual(fix(a4, IN, 'bay3', false), a4);     // 볼 카메라 대체 영상
var a5 = { dl: EMB, fo: F3 }; assert.strictEqual(fix(a5, IN), a5);                      // 드문 조합 — 손대지 않음
// 샷 시각을 모르면 파일 이름 속 시각으로, 그것도 없으면 그대로
same(fix({ dl: S3, fo: F3 }, ''), { dl: F3, fo: S3 });
var a6 = { dl: 'bay3/tm_abc_scene.mp4', fo: 'bay3/tm_abc_fo.mp4' }; assert.strictEqual(fix(a6, ''), a6);
// 키에 타석이 없으면 넘겨받은 타석으로
same(fix({ dl: 'tm_x_scene.mp4', fo: 'tm_x_fo.mp4' }, IN, 'bay3'), { dl: 'tm_x_fo.mp4', fo: 'tm_x_scene.mp4' });
// 빈 값
assert.strictEqual(fix(null, IN), null);
var a7 = { dl: null, fo: null, club: C3 }; assert.strictEqual(fix(a7, IN), a7);

// 발행된 리포트 자료(옛 발행본 포함) 정리
var t = {
  byClub: [{ key: 'driver', shots: [{ ts: IN, dl: S3, fo: F3, clubv: C3 }, { ts: BEFORE, dl: S3, fo: F3 }, { ts: IN, dl: S1, fo: F1 }], best: { ts: IN, dl: S3, fo: F3 } }],
  videos: [{ ts: IN, key: S3, dl: S3, fo: F3, clubv: C3 }, { ts: IN, key: C3, dl: null, fo: null, clubv: C3 }],
  beforeAfter: { b: { ts: IN, key: S3, dl: S3, fo: F3 }, a: { ts: IN, key: S3 } },
  baDates: [{ date: '2026-12-15', b: { ts: IN, key: S3, dl: S3, fo: F3 }, a: null, clubs: [{ b: { ts: IN, key: S3, dl: S3, fo: F3 }, a: { ts: IN, key: F3, dl: null, fo: F3 } }] }]
};
snap(t); snap(t);   // 두 번 불러도 결과가 같아야 한다
same(t.byClub[0].shots[0], { ts: IN, dl: F3, fo: S3, clubv: C3 });
same(t.byClub[0].shots[1], { ts: BEFORE, dl: S3, fo: F3 });
same(t.byClub[0].shots[2], { ts: IN, dl: S1, fo: F1 });
same(t.byClub[0].best, { ts: IN, dl: F3, fo: S3 });
same(t.videos[0], { ts: IN, key: F3, dl: F3, fo: S3, clubv: C3 });
same(t.videos[1], { ts: IN, key: C3, dl: null, fo: null, clubv: C3 });
same(t.beforeAfter.b, { ts: IN, key: F3, dl: F3, fo: S3 });
same(t.beforeAfter.a, { ts: IN, key: S3, dl: null, fo: S3 });          // 키만 있던 옛 발행본: 정면 칸으로
same(t.baDates[0].b, { ts: IN, key: F3, dl: F3, fo: S3 });
same(t.baDates[0].clubs[0].b, { ts: IN, key: F3, dl: F3, fo: S3 });
same(t.baDates[0].clubs[0].a, { ts: IN, key: F3, dl: F3, fo: null });
snap(null); snap({});

console.log('angle_fix: 모든 확인 통과');
