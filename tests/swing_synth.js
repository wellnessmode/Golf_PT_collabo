// 스윙 시험용 '막대 인형' 골퍼 — 3차원으로 움직여 정면·측면 카메라에 비춘 자세 좌표를 만든다 (tests/swing_core.test.js · 화면 시험이 같이 씀)
'use strict';
var W = 720, H = 1280, SCALE = 420, FPS = 30;
function rnd(seed){ var s = seed >>> 0; return function(){ s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; }; }
function lerp(a, b, k){ return a + (b - a) * k; }
function smooth(k){ k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
var D2R = Math.PI / 180;
// 벡터
function add(){ var o = [0, 0, 0]; for(var i = 0; i < arguments.length; i++){ o[0] += arguments[i][0]; o[1] += arguments[i][1]; o[2] += arguments[i][2]; } return o; }
function mul(a, k){ return [a[0] * k, a[1] * k, a[2] * k]; }
function sub(a, b){ return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function len(a){ return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
function norm(a){ var n = len(a) || 1; return mul(a, 1 / n); }

// 자세 하나(키프레임) — 단위 m · 도. 타깃 쪽 = tgt, 공 쪽 = fwd
//  pelT 골반이 타깃 쪽으로 간 거리 · pelF 공 쪽으로 간 거리 · pelYaw/shYaw 백스윙 방향 회전(+), 타깃 쪽으로 열림(−)
//  bend 상체 앞으로 숙임 · tilt 상체가 타깃 쪽으로 기움 · hands [타깃 쪽, 공 쪽, 위] (어깨 중심 기준) · elbow 앞팔 팔꿈치 각
//  pelZ 골반 높이 변화(− = 내려앉음) · flat 어깨가 도는 축(0 = 척추 축을 따라, 1 = 수직 축 = 어깨가 수평으로 돎)
//  down(없어도 됨) = 다운스윙 중간 자세 — 넣으면 톱 → down → 임팩트로 이어진다(손이 바깥으로 나가는 다운스윙을 만들 때)
var GOOD = {
  addr: { pelT: 0, pelF: 0, pelZ: 0, pelYaw: 0, shYaw: 0, flat: 0, bend: 33, tilt: -3, hands: [0.02, 0.28, -0.50], elbow: 172 },
  top:  { pelT: -0.02, pelF: 0, pelZ: 0, pelYaw: 45, shYaw: 88, flat: 0, bend: 32, tilt: -6, hands: [-0.30, 0.05, 0.22], elbow: 165 },
  imp:  { pelT: 0.07, pelF: 0.02, pelZ: 0, pelYaw: -35, shYaw: -15, flat: 0, bend: 31, tilt: -10, hands: [0.10, 0.27, -0.52], elbow: 172 },
  post: { pelT: 0.09, pelF: 0.03, pelZ: 0.01, pelYaw: -55, shYaw: -50, flat: 0, bend: 28, tilt: -12, hands: [0.42, 0.18, -0.20], elbow: 170 },
  fin:  { pelT: 0.12, pelF: 0.05, pelZ: 0.04, pelYaw: -85, shYaw: -100, flat: 0, bend: 8, tilt: -4, hands: [0.12, -0.10, 0.36], elbow: 95 }
};
// 두 자세 사이의 자세(k = 0 → a, 1 → b)
function mix(a, b, k){ var o = {}; Object.keys(a).forEach(function(q){ o[q] = Array.isArray(a[q]) ? a[q].map(function(v, j){ return lerp(v, b[q][j], k); }) : lerp(a[q], b[q], k); }); return o; }
function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b){ return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function turnAbout(v, axis, rad){ var c = Math.cos(rad), si = Math.sin(rad); return add(mul(v, c), mul(cross(axis, v), si), mul(axis, dot(axis, v) * (1 - c))); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function pose(k, hand){   // → 관절 3차원 좌표 (세계 좌표: 타깃 = +X, 위 = +Z)
  var s = hand === 'L' ? -1 : 1;                       // 오른손잡이: 왼쪽이 타깃 쪽
  var tgt = [1, 0, 0], fwd = [0, -s, 0], up = [0, 0, 1], right = [-s, 0, 0];   // 골퍼의 오른쪽
  var rot = function(deg){ var a = deg * D2R; return add(mul(right, Math.cos(a)), mul(fwd, -s * Math.sin(a))); };   // 회전한 '오른쪽' 축 (+ = 타깃 쪽 몸이 공 쪽으로)
  var P = add([0, 0, 0.93 + (k.pelZ || 0)], mul(tgt, k.pelT), mul(fwd, k.pelF));
  var pr = rot(k.pelYaw), RH = add(P, mul(pr, 0.09)), LH = add(P, mul(pr, -0.09));
  var sb = Math.sin(k.bend * D2R), st = Math.sin(k.tilt * D2R);
  var C = add(P, mul(add(mul(fwd, sb), mul(tgt, st), mul(up, Math.sqrt(Math.max(0, 1 - sb * sb - st * st)))), 0.50));
  // 어깨는 척추 축(골반 → 어깨 중심)을 따라 돈다. flat = 1 이면 수직 축을 따라(어깨선이 수평으로) 돈다
  var spine = norm(sub(C, P)), fl = k.flat || 0, axis = norm(add(mul(spine, 1 - fl), mul(up, fl)));
  var sr = turnAbout(right, axis, -s * k.shYaw * D2R), RS = add(C, mul(sr, 0.19)), LS = add(C, mul(sr, -0.19));
  var hands = add(C, mul(tgt, k.hands[0]), mul(fwd, k.hands[1]), mul(up, k.hands[2]));
  var leadS = s === 1 ? LS : RS, trailS = s === 1 ? RS : LS;
  var elbowOf = function(sh, ang, outward){   // 어깨–손목 사이에 팔꿈치 각이 ang 이 되게
    var a = len(sub(hands, sh)) / 2, m = mul(add(sh, hands), 0.5), d = a / Math.tan(Math.max(1, Math.min(179, ang)) / 2 * D2R);
    var axis = norm(sub(hands, sh)), o = sub(outward, mul(axis, outward[0] * axis[0] + outward[1] * axis[1] + outward[2] * axis[2]));
    return add(m, mul(norm(o), d));
  };
  var leadE = elbowOf(leadS, k.elbow, add(tgt, mul(up, 0.3))), trailE = elbowOf(trailS, 150, add(mul(tgt, -1), mul(up, -0.3)));
  var LA = add(mul(tgt, 0.21 * s), [0, 0, 0.08]), RA = add(mul(tgt, -0.21 * s), [0, 0, 0.08]);
  var knee = function(hip, an){ return add(mul(add(hip, an), 0.5), mul(fwd, 0.06)); };
  var J = {}; J[0] = add(C, mul(up, 0.20), mul(fwd, 0.06));
  J[11] = LS; J[12] = RS; J[13] = s === 1 ? leadE : trailE; J[14] = s === 1 ? trailE : leadE; J[15] = add(hands, mul(tgt, 0.02)); J[16] = add(hands, mul(tgt, -0.02));
  J[23] = LH; J[24] = RH; J[25] = knee(LH, LA); J[26] = knee(RH, RA); J[27] = LA; J[28] = RA;
  return J;
}
// 카메라 — 'fo': 골퍼의 가슴 쪽에서(오른손잡이 타석 기준 정면 카메라) · 'dl': 타깃 반대쪽 뒤에서 타깃을 보며
// camHand = 카메라가 설치된 타석의 기준 손(오른손잡이 타석에 왼손잡이가 서면 정면 카메라는 등을 본다)
function project(J, view, camHand){
  var s = camHand === 'L' ? -1 : 1, out = [];
  for(var i = 0; i < 33; i++){
    var p = J[i] || J[0], x, y = -p[2];
    if(view === 'fo') x = p[0] * s;          // 가슴 쪽 카메라: 화면 오른쪽 = 타깃(+X) (왼손잡이 타석은 반대)
    else x = -p[1] * s;                      // 뒤 카메라: 화면 오른쪽 = 공 쪽
    out.push([x, y]);
  }
  return out;
}
// 스윙 한 번의 프레임들. opt: {hand, view, camHand, start(영상이 시작하는 시각), noise, practice(연습 스윙을 앞에 넣음), fps}
function swing(keys, opt){
  opt = opt || {};
  var hand = opt.hand || 'R', view = opt.view || 'fo', camHand = opt.camHand || hand, fps = opt.fps || FPS, r = rnd(opt.seed || 7), noise = opt.noise == null ? 1.2 : opt.noise;
  // 시간표(초): 어드레스 0~1.6 → 톱 2.5 → (멈춤 2.62) → 임팩트 2.90 → 직후 3.02 → 피니시 3.7 → 4.3 까지 유지
  var seg = [[0, 'addr', 'addr'], [1.6, 'addr', 'top'], [2.5, 'top', 'top']].concat(keys.down ? [[2.62, 'top', 'down'], [2.78, 'down', 'imp']] : [[2.62, 'top', 'imp']]).concat([[2.90, 'imp', 'post'], [3.02, 'post', 'fin'], [3.7, 'fin', 'fin'], [4.3, 'fin', 'fin']]);
  var at = function(t){
    for(var i = 0; i < seg.length - 1; i++){
      if(t <= seg[i + 1][0]){
        var a = keys[seg[i][1]], b = keys[seg[i][2]], k = (t - seg[i][0]) / (seg[i + 1][0] - seg[i][0]);
        k = (seg[i][1] === 'top' && seg[i][2] !== 'top') ? k * k : ((seg[i][1] === 'imp' || seg[i][1] === 'down') ? k : smooth(k));   // 다운스윙은 가속, 임팩트 뒤는 그대로 이어서
        return mix(a, b, k);
      }
    }
    return keys.fin;
  };
  var frames = [], t0 = opt.start || 0, shift = 0;
  var emit = function(t, tt, slow){
    var k = at(tt), J = pose(k, hand), pr = project(J, view, camHand);
    var lm = pr.map(function(p){ return [(p[0] * SCALE + W / 2 + r() * noise) / W, (p[1] * SCALE + H * 0.82 + r() * noise) / H, 0, 0.9]; });
    frames.push({ t: Math.round(t * 1e4) / 1e4, lm: lm });
  };
  if(opt.practice){   // 느린 연습 스윙(절반 속도) 한 번 → 다시 어드레스
    for(var tp = 0; tp < 8.6; tp += 1 / fps) emit(tp, Math.min(4.3, tp / 2));
    shift = 8.6;
  }
  for(var t = t0; t <= 4.3 + 1e-9; t += 1 / fps) emit(shift + t - t0, t);
  return { w: W, h: H, frames: frames };
}
module.exports = { W: W, H: H, GOOD: GOOD, clone: clone, mix: mix, swing: swing };
