// 영상에서 자세 좌표를 뽑는 부분(js/app_swing.js 의 swEngine · swPoseFromVideo) 시험 — 설치할 것 없이  node tests/swing_video.test.js
// 브라우저 대신 가짜 영상·가짜 자세 추정 프로그램을 끼워, 장면을 훑는 순서와 다운스윙 구간을 촘촘히 다시 읽는 부분,
// 그리고 자세 추정이 아예 돌지 않는 기기에서 이유를 알리는 부분을 본다. 실제 브라우저에서 자세 추정이 도는지는 이 시험으로 알 수 없다.
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var synth = require(path.join(__dirname, 'swing_synth.js'));
var root = path.join(__dirname, '..');

function makeWorld(o){
  o = o || {};
  var W = { calls: 0, videos: [] };
  function fakeVideo(){
    var v = { style: {}, readyState: 4, duration: o.dur || 4.3, videoWidth: 720, videoHeight: 1280, _t: 0, _l: [], src: '' };
    v.setAttribute = function(){}; v.removeAttribute = function(){}; v.remove = function(){ v.removed = true; };
    v.load = function(){ if(v.src){ setTimeout(function(){ if(v.onloadedmetadata) v.onloadedmetadata(); }, 1); } };
    v.play = function(){ return Promise.resolve(); }; v.pause = function(){};
    v.addEventListener = function(n, f){ if(n === 'seeked') v._l.push(f); };
    v.removeEventListener = function(n, f){ v._l = v._l.filter(function(x){ return x !== f; }); };
    Object.defineProperty(v, 'currentTime', { get: function(){ return v._t; }, set: function(t){ v._t = t; setTimeout(function(){ v._l.slice().forEach(function(f){ f(); }); }, 0); } });
    W.videos.push(v); return v;
  }
  var ctx = { console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, URL: URL, Date: Date, Math: Math, JSON: JSON, isFinite: isFinite };
  ctx.document = { baseURI: 'https://app.test/index.html', body: { appendChild: function(){} }, head: { appendChild: function(s){ setTimeout(function(){ if(o.scriptFail){ s.onerror && s.onerror(); } else { ctx.Vision = o.vision; s.onload && s.onload(); } }, 1); } },
    createElement: function(tag){ if(tag === 'video') return fakeVideo(); if(tag === 'canvas') return { getContext: function(k){ return (o.gl2 && k === 'webgl2') ? {} : null; } }; return {}; } };
  vm.createContext(ctx);
  ['js/swing_core.js', 'js/app_swing.js'].forEach(function(f){ vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); });
  W.ctx = ctx; return W;
}
function lmAt(data, t){ var best = data.frames[0]; data.frames.forEach(function(f){ if(Math.abs(f.t - t) < Math.abs(best.t - t)) best = f; }); return best.lm.map(function(q){ return { x: q[0], y: q[1], z: q[2], visibility: q[3] }; }); }

(async function(){
  // ── 1. 정상 — 1초에 15장면으로 훑고, 다운스윙(톱부터) ~ 임팩트 0.35초 뒤를 30장면으로 다시 읽는다 ──
  var data = synth.swing(synth.GOOD, { view: 'dl' });
  var A = makeWorld(), ts = [], seen = [];
  A.ctx.swEngine = function(){ return Promise.resolve({ delegate: 'GPU', gpuErr: '', lm: { detectForVideo: function(v, t){ ts.push(t); seen.push(v.currentTime); return { landmarks: [lmAt(data, v.currentTime)] }; } } }); };
  var prog = 0, raw = await A.ctx.swPoseFromVideo('blob:x', { want: 'dl', onProgress: function(a, b){ assert.ok(a <= b + 40); prog = a; } });
  assert.strictEqual(raw.w, 720); assert.strictEqual(raw.h, 1280); assert.strictEqual(raw.delegate, 'GPU'); assert.strictEqual(raw.errs, 0);
  assert.ok(raw.frames.every(function(f){ return f.lm && f.lm.length === 33 && f.lm[0].length === 4; }), '좌표 모양');
  for(var i = 1; i < ts.length; i++) assert.ok(ts[i] > ts[i - 1], '자세 추정에 넘기는 시각은 늘 커져야 한다');
  var res = A.ctx.swAnalyze(raw, 'dl'); assert.ok(res.ok, res.why);
  assert.ok(Math.abs(res.t.imp - 2.9) <= 0.07, '임팩트 시각 ' + res.t.imp); assert.ok(res.m.ott != null, '손 경로를 잴 만큼 다운스윙 장면이 있어야 한다');
  var first = raw.frames.filter(function(f, k){ return k < 63; }), sorted = raw.frames.map(function(f){ return f.t; }).sort(function(a, b){ return a - b; });
  assert.ok(Math.abs((first[1].t - first[0].t) - 1 / 15) < 0.002, '1차는 15장면 간격');
  var inWin = sorted.filter(function(t){ return t >= res.t.top && t <= res.t.imp + 0.35; }), gap = 0; for(i = 1; i < inWin.length; i++) gap = Math.max(gap, inWin[i] - inWin[i - 1]);
  assert.ok(gap <= 1 / 30 + 0.013, '다운스윙 ~ 임팩트 직후는 30장면 간격으로 채워져야 한다 — 가장 큰 틈 ' + gap.toFixed(3));
  assert.ok(raw.frames.length > 64 && raw.frames.length < 100, '장면 수 ' + raw.frames.length); assert.strictEqual(prog, raw.frames.length);
  assert.ok(A.videos[0].removed, '쓴 영상은 치운다');

  // ── 2. 그래픽 가속(WebGL2)이 없는 브라우저 — 자세 추정이 매 장면 오류. 8장면에서 멈추고 이유를 알린다 ──
  var B = makeWorld({ gl2: false }), nB = 0;
  B.ctx.swEngine = function(){ return Promise.resolve({ delegate: 'CPU', gpuErr: 'x', lm: { detectForVideo: function(){ nB++; throw new Error('Cannot read properties of null'); } } }); };
  await assert.rejects(B.ctx.swPoseFromVideo('blob:x', { want: 'dl' }), /WebGL2/);
  assert.strictEqual(nB, 8, '8장면에서 멈춰야 한다'); assert.ok(B.videos[0].removed);
  // ── 3. 그래픽 가속은 있는데 다른 이유로 매번 오류 — 첫 오류 문구를 그대로 알린다 ──
  var C = makeWorld({ gl2: true });
  C.ctx.swEngine = function(){ return Promise.resolve({ delegate: 'GPU', lm: { detectForVideo: function(){ throw new Error('graph failed'); } } }); };
  await assert.rejects(C.ctx.swPoseFromVideo('blob:x', {}), /돌지 않습니다 — graph failed/);
  // ── 4. 오류가 몇 번 섞여도(가려진 장면 등) 계속 간다 ──
  var D = makeWorld({ gl2: true }), nD = 0;
  D.ctx.swEngine = function(){ return Promise.resolve({ delegate: 'GPU', lm: { detectForVideo: function(v){ nD++; if(nD % 7 === 3) throw new Error('one off'); if(nD % 11 === 5) return { landmarks: [] }; return { landmarks: [lmAt(data, v.currentTime)] }; } } }); };
  var rawD = await D.ctx.swPoseFromVideo('blob:x', { want: 'dl' });
  assert.ok(rawD.errs > 0 && rawD.err1 === 'one off'); assert.ok(rawD.frames.some(function(f){ return !f.lm; })); assert.ok(D.ctx.swAnalyze(rawD, 'dl').ok);
  // ── 5. 멈춤 · 너무 짧은 영상 ──
  var E = makeWorld({ gl2: true }), nE = 0;
  E.ctx.swEngine = function(){ return Promise.resolve({ delegate: 'GPU', lm: { detectForVideo: function(v){ nE++; return { landmarks: [lmAt(data, v.currentTime)] }; } } }); };
  await assert.rejects(E.ctx.swPoseFromVideo('blob:x', { cancel: function(){ return nE >= 5; } }), /멈췄습니다/);
  var F = makeWorld({ dur: 0.3 }); F.ctx.swEngine = E.ctx.swEngine;
  await assert.rejects(F.ctx.swPoseFromVideo('blob:x', {}), /길이·크기/);

  // ── 6. 자세 추정 프로그램 올리기 — GPU 방식이 안 되면 CPU 방식으로, 실패 이유를 남긴다. 내려받기 실패는 다음에 다시 시도할 수 있다 ──
  var made = [];
  var vision = { PoseLandmarker: { createFromOptions: function(fileset, opt){ made.push([fileset, opt]); if(opt.baseOptions.delegate === 'GPU') return Promise.reject(new Error('no gl')); return Promise.resolve({ detectForVideo: function(){ return { landmarks: [] }; } }); } } };
  var G = makeWorld({ vision: vision }), eng = await G.ctx.swEngine();
  assert.strictEqual(eng.delegate, 'CPU'); assert.strictEqual(eng.gpuErr, 'no gl'); assert.strictEqual(made.length, 2);
  assert.strictEqual(made[0][0].wasmLoaderPath, 'https://app.test/vendor/mediapipe/wasm/vision_wasm_internal.js'); assert.strictEqual(made[0][0].wasmBinaryPath, 'https://app.test/vendor/mediapipe/wasm/vision_wasm_internal.wasm');
  assert.strictEqual(made[1][1].baseOptions.modelAssetPath, 'https://app.test/vendor/mediapipe/pose_landmarker_full.task'); assert.strictEqual(made[1][1].runningMode, 'VIDEO'); assert.strictEqual(made[1][1].numPoses, 1);
  assert.strictEqual(await G.ctx.swEngine(), eng, '한 번 올린 것은 다시 올리지 않는다');
  var H2 = makeWorld({ scriptFail: true });
  await assert.rejects(H2.ctx.swEngine(), /내려받지 못했습니다/);
  await new Promise(function(r){ setTimeout(r, 5); });
  await assert.rejects(H2.ctx.swEngine(), /내려받지 못했습니다/);   // 캐시된 실패가 아니라 다시 시도한 결과
  ['vendor/mediapipe/vision_bundle.js', 'vendor/mediapipe/wasm/vision_wasm_internal.js', 'vendor/mediapipe/wasm/vision_wasm_internal.wasm', 'vendor/mediapipe/pose_landmarker_full.task'].forEach(function(f){ assert.ok(fs.existsSync(path.join(root, f)), f + ' 없음'); });

  console.log('swing_video.test.js 통과');
})().catch(function(e){ console.error(e); process.exit(1); });
