// 스윙 자세 판별 계산 시험 — 설치할 것 없이  node tests/swing_core.test.js  로 돌린다.
// 실제 영상 대신 '막대 인형' 골퍼를 3차원으로 움직여 정면·측면 카메라에 비춘 좌표를 만들고,
// 일부러 넣은 문제(TPI 스윙 특성 11가지 + 회전 부족·앞팔 굽힘)를 계산식이 그대로 잡아내는지 본다.
// 확인하는 것은 계산식과 방향(오른손·왼손잡이, 카메라 방향)이다. 실제 영상에서 자세 추정이 얼마나 정확한지는 이 시험으로 알 수 없다.
'use strict';
var assert = require('assert'), path = require('path');
var core = require(path.join(__dirname, '..', 'js', 'swing_core.js'));

var synth = require(path.join(__dirname, 'swing_synth.js')), W = synth.W, H = synth.H, GOOD = synth.GOOD, clone = synth.clone, swing = synth.swing, mix = synth.mix;
function run(keys, opt){ return core.swAnalyze(swing(keys, opt), (opt && opt.want) || (opt && opt.view) || 'fo'); }
function judge(keys, hand, camHand){
  var dl = run(keys, { view: 'dl', hand: hand, camHand: camHand }), fo = run(keys, { view: 'fo', hand: hand, camHand: camHand });
  assert.ok(dl.ok, 'dl: ' + dl.why); assert.ok(fo.ok, 'fo: ' + fo.why);
  return { dl: dl, fo: fo, j: core.swJudge(dl, fo) };
}
function near(a, b, tol, msg){ assert.ok(a != null && Math.abs(a - b) <= tol, (msg || '') + ' 기대 ' + b + ' ± ' + tol + ', 실제 ' + a); }
function flags(j){ return Object.keys(j).filter(function(k){ return j[k].s === 'flag'; }).sort().join(','); }

// ── 1. 문제없는 스윙 — 구간 시각과 수치가 넣은 값대로 나오고, 의심 표시가 하나도 없다 (오른손·왼손, 왼손잡이가 오른손 타석에 선 경우까지) ──
[['R', 'R'], ['L', 'L'], ['L', 'R']].forEach(function(hc){
  var g = judge(GOOD, hc[0], hc[1]), tag = hc[0] + '손잡이/' + hc[1] + '타석 ';
  near(g.fo.t.imp, 2.90, 0.07, tag + '정면 임팩트 시각'); near(g.dl.t.imp, 2.90, 0.07, tag + '측면 임팩트 시각');
  near(g.fo.t.top, 2.55, 0.12, tag + '톱 시각'); assert.ok(g.fo.t.addr <= 1.65 && g.fo.t.addr >= 1.0, tag + '어드레스 시각 ' + g.fo.t.addr);
  assert.strictEqual(g.fo.view, 'fo'); assert.strictEqual(g.dl.view, 'dl'); assert.strictEqual(g.fo.swapped, false);
  assert.strictEqual(g.fo.m.hand, hc[0], tag + '오른손/왼손 판단');
  near(g.fo.m.rotSh, 88, 4, tag + '어깨 회전'); near(g.fo.m.rotPel, 45, 4, tag + '골반 회전');
  near(g.fo.m.cwElbow, 170, 10, tag + '임팩트 직후 팔꿈치(화면에 비친 각이라 넣은 값과 조금 다름)'); near(g.fo.m.armTop, 165, 10, tag + '톱 팔꿈치');
  near(g.fo.m.swayTop, 0.02 / 0.42, 0.03, tag + '톱 골반 이동'); near(g.fo.m.shiftImp, 0.07 / 0.42, 0.03, tag + '임팩트 골반 이동');
  near(g.fo.m.tiltTop, -6, 2, tag + '톱 상체 기울기');
  near(g.dl.m.eeHip, 0.02 / 0.5, 0.02, tag + '골반 공 쪽 이동'); near(g.dl.m.riseImp, 2, 2, tag + '임팩트 상체 일어섬'); near(g.dl.m.riseTop, 1, 2, tag + '톱 상체 일어섬');
  near(g.dl.m.headImp, 0, 0.03, tag + '머리 높이'); near(g.dl.m.shTilt, 36, 4, tag + '톱 어깨선 기울기(척추 축을 따라 돌면 상체 숙임 각과 비슷)'); near(g.dl.m.ott, 0, 0.03, tag + '손 경로');
  near(g.fo.m.slideOver, (0.07 + 0.09 * Math.cos(35 * Math.PI / 180) - 0.21) / 0.42, 0.03, tag + '앞쪽 골반과 앞발목'); near(g.fo.m.lungeImp, 0.02, 0.03, tag + '어깨 중심 이동'); assert.ok(g.fo.m.lbDrop < 0.02, tag + '임팩트 뒤 골반 ' + g.fo.m.lbDrop);
  assert.strictEqual(flags(g.j), '', tag + '문제없는 스윙에 의심 표시: ' + flags(g.j));
});

// ── 2. 문제를 하나씩 넣으면 그 항목만 의심으로 나온다 ──
function withFault(fn){ var k = clone(GOOD); fn(k); return k; }
var CASES = [
  // 측면
  ['ee',    function(k){ k.imp.pelF = 0.16; k.post.pelF = 0.17; }, function(g){ near(g.dl.m.eeHip, 0.32, 0.03, '얼리 익스텐션 골반'); near(g.dl.m.riseImp, 2, 2.5, '상체 각은 그대로'); }],
  ['ee,lp', function(k){ k.imp.pelF = 0.16; k.imp.bend = 17; k.post.pelF = 0.17; k.post.bend = 14; }, function(g){ near(g.dl.m.eeHip, 0.32, 0.03, '얼리 익스텐션 골반'); near(g.dl.m.riseImp, 16, 2.5, '임팩트 때 일어섬'); }],
  ['lp',    function(k){ k.imp.bend = 47; k.post.bend = 44; }, function(g){ near(g.dl.m.riseImp, -14, 2.5, '임팩트 때 더 숙임'); }],
  ['lp',    function(k){ k.imp.pelZ = -0.13; k.post.pelZ = -0.12; k.fin.pelZ = -0.05; }, function(g){ near(g.dl.m.headImp, -0.26, 0.04, '임팩트 때 머리가 내려감'); }],
  ['fsp',   function(k){ k.top.flat = 1; }, function(g){ near(g.dl.m.shTilt, 0, 4, '톱 어깨선이 수평'); }],
  ['fsp,lp', function(k){ k.top.bend = 11; }, function(g){ near(g.dl.m.riseTop, 22, 2.5, '백스윙에서 일어섬'); near(g.dl.m.shTilt, 14, 5, '일어서면 어깨선도 평평해짐'); }],
  ['ott',   function(k){ k.down = mix(k.top, k.imp, 0.3); k.down.hands[1] += 0.16; }, function(g){ assert.ok(g.dl.m.ott >= 0.15, '손이 바깥으로 ' + g.dl.m.ott); }],
  // 정면
  ['sway',  function(k){ k.top.pelT = -0.13; }, function(g){ near(g.fo.m.swayTop, 0.13 / 0.42, 0.03, '스웨이'); }],
  ['slide', function(k){ k.imp.pelT = 0.22; k.imp.tilt = -24; k.post.pelT = 0.24; k.post.tilt = -26; }, function(g){ near(g.fo.m.slideOver, (0.22 + 0.09 * Math.cos(35 * Math.PI / 180) - 0.21) / 0.42, 0.04, '슬라이드'); }],
  ['lb',    function(k){ k.post.pelZ = -0.07; k.fin.pelZ = -0.03; }, function(g){ near(g.fo.m.lbDrop, 0.07 / 0.42, 0.05, '임팩트 뒤 내려앉음'); }],
  ['rsa',   function(k){ k.top.tilt = 11; }, function(g){ near(g.fo.m.tiltTop, 11, 2, '리버스 스파인 앵글'); }],
  ['fl',    function(k){ k.imp.tilt = 6; k.post.tilt = 8; }, function(g){ near(g.fo.m.lungeImp, (0.07 + 0.5 * Math.sin(6 * Math.PI / 180) + 0.5 * Math.sin(3 * Math.PI / 180)) / 0.42, 0.04, '포워드 런지'); }],
  ['hb',    function(k){ k.imp.pelT = -0.03; k.post.pelT = -0.02; }, function(g){ near(g.fo.m.shiftImp, -0.03 / 0.42, 0.03, '행잉 백'); }],
  ['cw',    function(k){ k.imp.elbow = 150; k.post.elbow = 118; }, function(g){ assert.ok(g.fo.m.cwElbow < 135, '치킨 윙 팔꿈치 ' + g.fo.m.cwElbow); }],
  ['rot',   function(k){ k.top.shYaw = 55; k.top.pelYaw = 20; }, function(g){ near(g.fo.m.rotSh, 55, 4, '어깨 회전'); near(g.fo.m.rotPel, 20, 5, '골반 회전'); }],
  ['os',    function(k){ k.top.elbow = 118; }, function(g){ near(g.fo.m.armTop, 118, 6, '톱 앞팔 굽힘'); }]
];
var IDX = {}; CASES.forEach(function(c, i){ if(IDX[c[0]] == null) IDX[c[0]] = i; });
CASES.forEach(function(c, n){
  ['R', 'L'].forEach(function(hand){
    var g = judge(withFault(c[1]), hand, hand);
    c[2](g);
    assert.strictEqual(flags(g.j), c[0].split(',').sort().join(','), '사례 ' + n + '(' + c[0] + ', ' + hand + '손잡이) 의심 항목: ' + flags(g.j));
  });
});

// ── 3. 영상 방향 알아보기 — 파일에는 정면이라 붙었는데 실제는 측면(3번룸처럼 두 칸이 바뀐 경우) ──
var sw = core.swAnalyze(swing(GOOD, { view: 'dl' }), 'fo');
assert.ok(sw.ok && sw.view === 'dl' && sw.swapped === true, '바뀐 방향을 알아보지 못함'); assert.ok(sw.m.eeHip != null);
var sw2 = core.swAnalyze(swing(GOOD, { view: 'fo' }), 'dl');
assert.ok(sw2.ok && sw2.view === 'fo' && sw2.swapped === true && sw2.m.rotSh != null);

// ── 4. 영상 상태 — 어드레스가 없는 영상, 스윙이 없는 영상, 연습 스윙이 앞에 있는 영상, 중간에 자세가 안 잡힌 장면, 15fps + 임팩트 근처만 촘촘한 좌표 ──
var noAddr = core.swAnalyze(swing(GOOD, { view: 'fo', start: 2.3 }), 'fo');
assert.strictEqual(noAddr.ok, false); assert.ok(/어드레스/.test(noAddr.why), noAddr.why);
var stillOnly = swing(GOOD, { view: 'fo' }); stillOnly.frames = stillOnly.frames.filter(function(f){ return f.t < 1.5; });
var st = core.swAnalyze(stillOnly, 'fo'); assert.strictEqual(st.ok, false); assert.ok(/스윙 구간/.test(st.why), st.why);
var pr = core.swAnalyze(swing(GOOD, { view: 'fo', practice: true }), 'fo');
assert.ok(pr.ok); near(pr.t.imp, 8.6 + 2.90, 0.08, '연습 스윙이 아니라 실제 스윙의 임팩트'); near(pr.m.rotSh, 88, 4);
var holes = swing(withFault(CASES[IDX.rsa][1]), { view: 'fo' }); holes.frames.forEach(function(f, i){ if(i % 9 === 4) f.lm = null; });
var hr = core.swAnalyze(holes, 'fo'); assert.ok(hr.ok); near(hr.m.tiltTop, 11, 2.5, '빠진 장면이 있어도');
var full = swing(withFault(CASES[IDX.ee][1]), { view: 'dl' });
var A = full.frames.filter(function(_, i){ return i % 2 === 0; }), r1 = core.swAnalyze({ w: W, h: H, frames: A }, 'dl');
var B = full.frames.filter(function(f, i){ return i % 2 === 1 && f.t >= r1.t.imp - 0.2 && f.t <= r1.t.imp + 0.35; });
var r2 = core.swAnalyze({ w: W, h: H, frames: A.concat(B) }, 'dl');   // 순서가 섞여 들어와도 시간순으로 다시 놓는다
assert.ok(r1.ok && r2.ok); near(r2.t.imp, 2.90, 0.07); near(r2.m.eeHip, 0.32, 0.03); near(r1.m.eeHip, 0.32, 0.04);

// ── 5. 판정 · 요약 ──
var none = core.swJudge(null, null); Object.keys(none).forEach(function(k){ assert.strictEqual(none[k].s, 'na'); });
var onlyDl = core.swJudge(run(GOOD, { view: 'dl' }), null);
assert.strictEqual(onlyDl.ee.s, 'ok'); assert.strictEqual(onlyDl.lp.s, 'ok'); assert.strictEqual(onlyDl.cw.s, 'na'); assert.ok(/정면 영상/.test(onlyDl.cw.t));
var onlyFo = core.swJudge(null, run(GOOD, { view: 'fo' }));
assert.strictEqual(onlyFo.sway.s, 'ok'); assert.strictEqual(onlyFo.ee.s, 'na'); assert.ok(/측면 영상/.test(onlyFo.ott.t));
var J1 = judge(withFault(CASES[IDX.ee][1]), 'R', 'R').j, J2 = judge(GOOD, 'R', 'R').j, J3 = core.swJudge(null, run(withFault(CASES[IDX.cw][1]), { view: 'fo' }));
var sum = core.swSummary([J1, J2, J3]);
assert.deepStrictEqual([sum.ee.n, sum.ee.f], [2, 1]); assert.deepStrictEqual([sum.cw.n, sum.cw.f], [3, 1]); assert.deepStrictEqual([sum.rsa.n, sum.rsa.f], [3, 0]);
// 항목 표 — TPI 11가지 + 참고 2가지, 판정·기준·이름이 빠짐없이 맞물린다
assert.strictEqual(core.SW_ITEMS.length, 13); assert.strictEqual(core.SW_ITEMS.filter(function(it){ return it.tpi; }).length, 11);
core.SW_ITEMS.forEach(function(it){ assert.ok(core.SW_RULES[it.k], it.k + ' 기준 없음'); assert.ok(J2[it.k] && J2[it.k].t, it.k + ' 판정 없음'); assert.ok(none[it.k], it.k); });
assert.deepStrictEqual(Object.keys(J2).sort(), core.SW_ITEMS.map(function(it){ return it.k; }).sort());
// 기준을 바꾸면 판정이 바뀐다(기준표 한 곳만 고치면 됨)
var strict = JSON.parse(JSON.stringify(core.SW_RULES)); strict.rot.sh = 95;
assert.strictEqual(core.swJudge(null, run(GOOD, { view: 'fo' }), strict).rot.s, 'flag');

console.log('swing_core.test.js 통과');
