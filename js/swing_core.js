// ============ 스윙 자세 자동 판별 — 계산 (v10.10 · 시험 기능) ============
// 영상에서 뽑은 자세 좌표(프레임마다 관절 33점)로 스윙 구간(어드레스·톱·임팩트·피니시)을 찾고,
// 흔한 스윙 문제 6가지를 수치로 잰 뒤 기준을 넘으면 '의심'으로 표시한다. 화면·영상 처리는 app_swing.js.
// 이 파일은 화면 없이도 돈다 —  node tests/swing_core.test.js
//
// 재는 것과 쓰는 영상
//  · 얼리 익스텐션      측면 — 어드레스 → 임팩트 사이 골반이 공 쪽으로 간 거리(몸통 길이 대비), 상체가 일어선 각도
//  · 치킨윙            정면 — 임팩트 직후 0.15초 동안 앞팔(타깃 쪽 팔) 팔꿈치가 가장 많이 굽은 각도
//  · 몸통·골반 회전 제한 정면 — 톱에서 어깨선·골반선이 어드레스보다 돌아간 각도(폭이 줄어든 비율로 계산 — 한 대의 카메라로는 대략값)
//  · 체중 이동          정면 — 톱에서 골반이 타깃 반대쪽으로 밀린 거리, 임팩트 때 타깃 쪽으로 간 거리(스탠스 폭 대비)
//  · 리버스 피봇        정면 — 톱에서 상체가 타깃 쪽으로 기운 각도
//  · 오버스윙(참고)     정면 — 톱에서 앞팔 팔꿈치 각도. 클럽 샤프트는 인식하지 않으므로 '클럽이 수평을 넘었는지'는 재지 못한다
//
// ⚠️ 아래 SW_RULES 의 숫자는 임시 기준이다 — 이 매장의 카메라 위치·실제 회원 영상으로 맞춰 보기 전의 값.
//    판정은 '의심'일 뿐이고 트레이너가 영상으로 확인하는 것을 전제로 한다. 기준을 바꿀 때는 이 표만 고치면 된다.
var SW_VER = 1;
var SW_RULES = {
  ee:  { hip: 0.25, spine: 12 },     // 골반이 공 쪽으로 몸통 길이의 25% 이상 이동, 또는 상체가 12° 이상 일어섬
  cw:  { elbow: 150 },               // 임팩트 직후 앞팔 팔꿈치 각이 150° 미만
  rot: { sh: 70, pel: 30 },          // 톱에서 어깨 회전 70° 미만, 또는 골반 회전 30° 미만
  ws:  { sway: 0.20, shift: 0.05 },  // 톱에서 골반이 타깃 반대쪽으로 스탠스 폭의 20% 이상 밀림, 또는 임팩트 때 타깃 쪽 이동이 5% 미만
  rp:  { tilt: 5 },                  // 톱에서 상체가 타깃 쪽으로 5° 이상 기움
  os:  { arm: 140 }                  // 톱에서 앞팔 팔꿈치 각이 140° 미만
};
// 항목 표 — key · 이름 · 쓰는 영상(view) · 신뢰(rel: 2 직접 잼 · 1 대략값 · 0 참고) · 대표 수치와 단위
var SW_ITEMS = [
  { k: 'ee',  name: '얼리 익스텐션',       view: 'dl', rel: 2 },
  { k: 'cw',  name: '치킨윙',             view: 'fo', rel: 2 },
  { k: 'rot', name: '몸통·골반 회전 제한', view: 'fo', rel: 1 },
  { k: 'ws',  name: '체중 이동',           view: 'fo', rel: 2 },
  { k: 'rp',  name: '리버스 피봇',         view: 'fo', rel: 2 },
  { k: 'os',  name: '오버스윙',            view: 'fo', rel: 0 }
];
var _SWI = { NOSE: 0, LS: 11, RS: 12, LE: 13, RE: 14, LW: 15, RW: 16, LH: 23, RH: 24, LK: 25, RK: 26, LA: 27, RA: 28 };

function _swMed(a){ var v = a.filter(function(x){ return x != null && isFinite(x); }).sort(function(x, y){ return x - y; }); if(!v.length) return null; var m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }
function _swDeg(r){ return r * 180 / Math.PI; }
function _swR(v, d){ if(v == null || !isFinite(v)) return null; var k = Math.pow(10, d == null ? 1 : d); return Math.round(v * k) / k; }
function _swAngle(a, b, c){   // 꼭짓점 b 의 각(도)
  var ax = a.x - b.x, ay = a.y - b.y, cx = c.x - b.x, cy = c.y - b.y, n = Math.sqrt(ax * ax + ay * ay) * Math.sqrt(cx * cx + cy * cy);
  if(!(n > 0)) return null;
  return _swDeg(Math.acos(Math.max(-1, Math.min(1, (ax * cx + ay * cy) / n))));
}

// 자세 좌표 → 계산용 자료. raw = {w, h, frames:[{t(초), lm:[[x,y,z,vis] × 33] | null}]} (x·y 는 0~1). 시간순으로 정렬하고 자세가 안 잡힌 프레임은 뺀다
function swPrep(raw){
  var W = raw.w || 1, H = raw.h || 1, F = [];
  (raw.frames || []).forEach(function(f){
    if(!f || !f.lm || f.lm.length < 29) return;
    var p = function(i){ var q = f.lm[i]; return { x: q[0] * W, y: q[1] * H, v: q[3] == null ? 1 : q[3] }; };
    var o = { t: f.t };
    Object.keys(_SWI).forEach(function(k){ o[k] = p(_SWI[k]); });
    var mid = function(a, b){ return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    o.sh = mid(o.LS, o.RS); o.hip = mid(o.LH, o.RH);
    var wl = Math.max(o.LW.v, 0.05), wr = Math.max(o.RW.v, 0.05);   // 가려진 손목은 덜 믿는다
    o.hands = { x: (o.LW.x * wl + o.RW.x * wr) / (wl + wr), y: (o.LW.y * wl + o.RW.y * wr) / (wl + wr) };
    o.T = Math.sqrt(Math.pow(o.sh.x - o.hip.x, 2) + Math.pow(o.sh.y - o.hip.y, 2));
    F.push(o);
  });
  F.sort(function(a, b){ return a.t - b.t; });
  var out = [], last = -1;
  F.forEach(function(o){ if(o.t - last > 1e-4){ out.push(o); last = o.t; } });   // 같은 시각이 두 번 들어오면 한 번만
  var T0 = _swMed(out.map(function(o){ return o.T; }));
  return { F: out, T0: T0, W: W, H: H };
}
// 손 높이(골반 중심보다 얼마나 위인지 · 몸통 길이 단위) — 구간 찾기의 기준 신호
function _swH(S, i){ var o = S.F[i]; return (o.hip.y - o.hands.y) / S.T0; }
function _swIdxAt(S, t){ var F = S.F, lo = 0, hi = F.length - 1; while(lo < hi){ var m = (lo + hi) >> 1; if(F[m].t < t) lo = m + 1; else hi = m; } return lo; }

// 구간 찾기 → {ok, why, addr:[i0,i1](어드레스로 보는 프레임 범위), top, imp, fin, back(백스윙 중간)} (모두 S.F 의 순번)
function swPhases(S){
  var F = S.F, n = F.length;
  if(n < 12 || !(S.T0 > 0)) return { ok: false, why: '자세가 잡힌 장면이 너무 적습니다' };
  var h = [], i;
  for(i = 0; i < n; i++) h.push(_swH(S, i));
  // 0.2초 창으로 다듬은 손 높이 (촘촘한 구간과 성긴 구간이 섞여 있어도 시간 기준으로)
  var hs = h.map(function(_, k){ var a = [], j; for(j = k; j >= 0 && F[k].t - F[j].t <= 0.1; j--) a.push(h[j]); for(j = k + 1; j < n && F[j].t - F[k].t <= 0.1; j++) a.push(h[j]); return a.reduce(function(x, y){ return x + y; }, 0) / a.length; });
  var maxIn = function(t0, t1){ var best = -1, bv = -1e9; for(var j = 0; j < n; j++){ if(F[j].t >= t0 && F[j].t <= t1 && hs[j] > bv){ bv = hs[j]; best = j; } } return { i: best, v: bv }; };
  // 임팩트 후보 — 손이 낮은 골짜기 중, 바로 앞(1.6초 안)에 손이 어깨 높이쯤까지 올라갔고 바로 뒤(1.2초 안)에도 다시 올라가는 곳
  var cands = [];
  for(i = 1; i < n - 1; i++){
    if(!(hs[i] < 0.35 && hs[i] <= hs[i - 1] && hs[i] <= hs[i + 1])) continue;
    var before = maxIn(F[i].t - 1.6, F[i].t - 0.1), after = maxIn(F[i].t + 0.1, F[i].t + 1.2);
    if(before.i < 0 || after.i < 0 || before.v < 0.75 || after.v < 0.6) continue;
    // 다운스윙 속도(톱 → 골짜기) — 연습 스윙보다 실제 스윙이 빠르다
    var dt = F[i].t - F[before.i].t; if(!(dt > 0)) continue;
    cands.push({ i: i, top: before.i, speed: (before.v - hs[i]) / dt });
  }
  if(!cands.length) return { ok: false, why: '스윙 구간(톱 → 임팩트 → 피니시)을 찾지 못했습니다' };
  cands.sort(function(a, b){ return b.speed - a.speed; });
  var c0 = cands[0], imp = c0.i;
  // 톱 — 임팩트 앞 1.6초 안에서 손이 가장 높은 구간의 마지막 장면(전환 직전)
  var pk = maxIn(F[imp].t - 1.6, F[imp].t - 0.1), top = pk.i;
  for(i = pk.i; i < imp; i++){ if(hs[i] >= pk.v - 0.05) top = i; else if(hs[i] < pk.v - 0.25) break; }
  // 어드레스 — 톱 전에 손이 낮고 0.3초 넘게 거의 멈춰 있던 마지막 구간의 끝 0.3초
  var still = function(k){ if(k < 1) return false; var d = F[k].t - F[k - 1].t; if(!(d > 0)) return false; var v = Math.sqrt(Math.pow(F[k].hands.x - F[k - 1].hands.x, 2) + Math.pow(F[k].hands.y - F[k - 1].hands.y, 2)) / S.T0 / d; return v < 0.18; };
  var a1 = -1, a0 = -1;
  for(i = top - 1; i >= 1; i--){
    if(hs[i] > hs[top] - 0.8 || !still(i)) continue;
    var j = i; while(j >= 1 && still(j) && hs[j] <= hs[top] - 0.8) j--;
    if(F[i].t - F[j].t >= 0.3){ a1 = i; a0 = j; break; }
    i = j;
  }
  var weak = false;
  if(a1 < 0){
    // 멈춘 구간이 없다(영상이 백스윙 도중에 시작) — 톱 전 1.5초 안에서 손이 가장 낮은 장면을 쓰되 '약함'으로 표시
    var lo = -1, lv = 1e9; for(i = 0; i < top; i++){ if(F[top].t - F[i].t <= 1.5 && hs[i] < lv){ lv = hs[i]; lo = i; } }
    if(lo < 0 || lv > 0.25) return { ok: false, why: '어드레스 장면이 영상에 없습니다' };
    a0 = a1 = lo; weak = true;
  } else {
    while(a0 < a1 && F[a1].t - F[a0].t > 0.3) a0++;
  }
  // 임팩트 다듬기 — 골짜기 앞뒤 0.2초 안에서 손이 가장 낮은 장면(앞뒤 0.04초와 평균해 떨림을 줄임).
  // 손이 어드레스 자리로 돌아온 순간은 클럽이 아직 뒤에 있어 임팩트보다 0.1초쯤 이르다(공개 스윙 영상으로 확인) → 손의 최저점을 쓴다
  var bv = 1e18, bi = imp;
  for(i = top + 1; i < n; i++){
    if(Math.abs(F[i].t - F[c0.i].t) > 0.2) continue;
    var acc = 0, cnt = 0; for(var q = 0; q < n; q++){ if(Math.abs(F[q].t - F[i].t) <= 0.04){ acc += h[q]; cnt++; } }
    var hv = acc / cnt; if(hv < bv){ bv = hv; bi = i; }
  }
  imp = bi;
  var fin = maxIn(F[imp].t + 0.1, F[imp].t + 1.5).i; if(fin < 0) fin = n - 1;
  // 백스윙 중간 — 어드레스와 톱 사이에서 손이 가슴 높이를 지나는 장면(방향 판단용)
  var back = -1; for(i = a1; i <= top; i++){ if(hs[i] >= 0.45){ back = i; break; } } if(back < 0) back = top;
  return { ok: true, addr: [a0, a1], top: top, imp: imp, fin: fin, back: back, weak: weak, tImp: F[imp].t, tTop: F[top].t, tAddr: F[a1].t };
}
// 구간의 점 하나 — 어드레스는 범위의 중앙값, 톱은 앞뒤 한 장면까지의 중앙값(느린 구간), 임팩트는 그 장면 그대로
function _swPt(S, range, key){
  var xs = [], ys = [];
  for(var i = range[0]; i <= range[1]; i++){ var p = S.F[i][key]; if(p){ xs.push(p.x); ys.push(p.y); } }
  return { x: _swMed(xs), y: _swMed(ys) };
}
function _swAt(S, ph, which, key){
  if(which === 'addr') return _swPt(S, ph.addr, key);
  if(which === 'top') return _swPt(S, [Math.max(0, ph.top - 1), Math.min(S.F.length - 1, ph.top + 1)], key);
  return _swPt(S, [ph[which], ph[which]], key);
}
// 이 영상이 측면인지 정면인지 — 어드레스 때 어깨 폭(몸통 길이 대비). 정면은 넓고 측면은 두 어깨가 겹쳐 좁다 → 'dl' | 'fo' | ''(애매)
function swView(S, ph){
  var ls = _swAt(S, ph, 'addr', 'LS'), rs = _swAt(S, ph, 'addr', 'RS');
  var r = Math.abs(ls.x - rs.x) / S.T0;
  return { r: _swR(r, 2), view: r >= 0.55 ? 'fo' : (r <= 0.4 ? 'dl' : '') };
}

// ---------- 측면(다운 더 라인) ----------
function swMetricsDL(S, ph){
  var hipA = _swAt(S, ph, 'addr', 'hip'), hipI = _swAt(S, ph, 'imp', 'hip'), shA = _swAt(S, ph, 'addr', 'sh'), shI = _swAt(S, ph, 'imp', 'sh'), haA = _swAt(S, ph, 'addr', 'hands');
  var ball = (haA.x - hipA.x) >= 0 ? 1 : -1;   // 공이 있는 쪽 — 어드레스 때 손은 몸 앞(공 쪽)에 있다
  var bend = function(sh, hip){ return _swDeg(Math.atan2(Math.abs(sh.x - hip.x), hip.y - sh.y)); };   // 상체가 앞으로 숙인 각(수직에서)
  return {
    eeHip: _swR((hipI.x - hipA.x) * ball / S.T0, 3),          // + = 공 쪽으로
    eeSpine: _swR(bend(shA, hipA) - bend(shI, hipI), 1),      // + = 일어섬
    bendAddr: _swR(bend(shA, hipA), 1)
  };
}
// ---------- 정면(페이스 온) ----------
function swMetricsFO(S, ph){
  var F = S.F, haA = _swAt(S, ph, 'addr', 'hands'), haB = F[ph.back].hands;
  var tgt = (haB.x - haA.x) <= 0 ? 1 : -1;   // 타깃 방향 — 백스윙 때 손은 타깃 반대쪽으로 간다
  var lsA = _swAt(S, ph, 'addr', 'LS'), rsA = _swAt(S, ph, 'addr', 'RS');
  var leadL = ((lsA.x - rsA.x) * tgt) > 0;   // 타깃 쪽 어깨가 왼쪽이면 오른손잡이
  var K = leadL ? { s: 'LS', e: 'LE', w: 'LW', h: 'LH', ts: 'RS', th: 'RH' } : { s: 'RS', e: 'RE', w: 'RW', h: 'RH', ts: 'LS', th: 'LH' };
  var width = function(which, a, b){ var p = _swAt(S, ph, which, a), q = _swAt(S, ph, which, b); return (p.x - q.x) * tgt; };   // 타깃 쪽 − 반대쪽 (어드레스 때 +)
  var turn = function(a, b){ var w0 = width('addr', a, b), w1 = width('top', a, b); if(!(w0 > 0)) return null; return _swDeg(Math.acos(Math.max(-1, Math.min(1, w1 / w0)))); };
  var hipA = _swAt(S, ph, 'addr', 'hip'), hipT = _swAt(S, ph, 'top', 'hip'), hipI = _swAt(S, ph, 'imp', 'hip'), shT = _swAt(S, ph, 'top', 'sh');
  var laA = _swAt(S, ph, 'addr', 'LA'), raA = _swAt(S, ph, 'addr', 'RA'), stance = Math.abs(laA.x - raA.x);
  // 임팩트 직후(0.15초 안, 손이 가슴 높이에 닿기 전) 앞팔 팔꿈치가 가장 굽은 각 — 그 뒤에는 누구나 팔을 접으므로 보지 않는다
  var cw = null;
  for(var i = ph.imp; i < F.length; i++){
    if(F[i].t - F[ph.imp].t > 0.15 || _swH(S, i) > 0.5) break;
    var a = _swAngle(F[i][K.s], F[i][K.e], F[i][K.w]); if(a != null && (cw == null || a < cw)) cw = a;
  }
  var tp = S.F[ph.top];
  return {
    hand: leadL ? 'R' : 'L',                                                    // 오른손잡이 / 왼손잡이
    cwElbow: _swR(cw, 0),
    rotSh: _swR(turn(K.s, K.ts), 0), rotPel: _swR(turn(K.h, K.th), 0),
    swayTop: stance > 0 ? _swR((hipT.x - hipA.x) * -tgt / stance, 3) : null,     // + = 타깃 반대쪽으로 밀림
    shiftImp: stance > 0 ? _swR((hipI.x - hipA.x) * tgt / stance, 3) : null,     // + = 타깃 쪽으로 감
    tiltTop: _swR(_swDeg(Math.atan2((shT.x - hipT.x) * tgt, hipT.y - shT.y)), 1),   // + = 상체가 타깃 쪽으로 기움
    armTop: _swR(_swAngle(tp[K.s], tp[K.e], tp[K.w]), 0)
  };
}

// 영상 1개의 자세 좌표 → 결과. want = 'dl' | 'fo'(파일에 붙은 방향 — 자세로 본 방향과 다르면 자세로 본 쪽을 따르고 표시를 남긴다)
function swAnalyze(raw, want){
  var S = swPrep(raw), ph = swPhases(S);
  if(!ph.ok) return { ok: false, why: ph.why, n: S.F.length };
  var vw = swView(S, ph), view = vw.view || want || '';
  var out = { ok: true, v: SW_VER, view: view, want: want || '', swapped: !!(vw.view && want && vw.view !== want), shW: vw.r, n: S.F.length, weak: !!ph.weak,
    t: { addr: _swR(ph.tAddr, 2), top: _swR(ph.tTop, 2), imp: _swR(ph.tImp, 2), fin: _swR(S.F[ph.fin].t, 2) } };
  if(view === 'dl') out.m = swMetricsDL(S, ph);
  else if(view === 'fo') out.m = swMetricsFO(S, ph);
  else { out.ok = false; out.why = '측면인지 정면인지 가리지 못했습니다'; }
  return out;
}

// 샷 1개(측면 결과 dl · 정면 결과 fo — 없으면 null) → 항목별 판정 {k: {s: 'flag'(의심) | 'ok'(기준 안) | 'na'(잴 수 없음), v: 대표 수치, t: 근거 문구}}
function swJudge(dl, fo, rules){
  var R = rules || SW_RULES, o = {}, D = (dl && dl.ok && dl.view === 'dl') ? dl.m : null, Fm = (fo && fo.ok && fo.view === 'fo') ? fo.m : null;
  var na = function(why){ return { s: 'na', v: null, t: why }; };
  var pct = function(x){ return Math.round(x * 100); };
  if(D && D.eeHip != null && D.eeSpine != null){
    var f1 = D.eeHip >= R.ee.hip, f2 = D.eeSpine >= R.ee.spine;
    o.ee = { s: (f1 || f2) ? 'flag' : 'ok', v: D.eeHip, v2: D.eeSpine, t: '골반 공 쪽 이동 ' + pct(D.eeHip) + '%(몸통 길이 대비) · 상체 일어섬 ' + D.eeSpine + '°' };
  } else o.ee = na('측면 영상 분석 없음');
  if(!Fm){ ['cw', 'rot', 'ws', 'rp', 'os'].forEach(function(k){ o[k] = na('정면 영상 분석 없음'); }); return o; }
  o.cw = Fm.cwElbow == null ? na('임팩트 직후 팔 인식 안 됨') : { s: Fm.cwElbow < R.cw.elbow ? 'flag' : 'ok', v: Fm.cwElbow, t: '임팩트 직후 앞팔 팔꿈치 ' + Fm.cwElbow + '°' };
  if(Fm.rotSh == null || Fm.rotPel == null) o.rot = na('어깨·골반 폭 인식 안 됨');
  else o.rot = { s: (Fm.rotSh < R.rot.sh || Fm.rotPel < R.rot.pel) ? 'flag' : 'ok', v: Fm.rotSh, v2: Fm.rotPel, t: '톱에서 어깨 회전 약 ' + Fm.rotSh + '° · 골반 회전 약 ' + Fm.rotPel + '°' };
  if(Fm.swayTop == null || Fm.shiftImp == null) o.ws = na('발 위치 인식 안 됨');
  else o.ws = { s: (Fm.swayTop >= R.ws.sway || Fm.shiftImp < R.ws.shift) ? 'flag' : 'ok', v: Fm.swayTop, v2: Fm.shiftImp,
    t: '톱에서 골반 ' + (Fm.swayTop >= 0 ? '타깃 반대쪽 ' : '타깃 쪽 ') + pct(Math.abs(Fm.swayTop)) + '% · 임팩트 때 ' + (Fm.shiftImp >= 0 ? '타깃 쪽 ' : '타깃 반대쪽 ') + pct(Math.abs(Fm.shiftImp)) + '%(스탠스 폭 대비)' };
  o.rp = Fm.tiltTop == null ? na('상체 인식 안 됨') : { s: Fm.tiltTop >= R.rp.tilt ? 'flag' : 'ok', v: Fm.tiltTop, t: '톱에서 상체 ' + (Fm.tiltTop >= 0 ? '타깃 쪽 ' : '타깃 반대쪽 ') + Math.abs(Fm.tiltTop) + '° 기움' };
  o.os = Fm.armTop == null ? na('톱에서 팔 인식 안 됨') : { s: Fm.armTop < R.os.arm ? 'flag' : 'ok', v: Fm.armTop, t: '톱에서 앞팔 팔꿈치 ' + Fm.armTop + '° (클럽 각도는 재지 않음)' };
  return o;
}
// 여러 샷의 판정 → 항목별 요약 {k: {n: 잰 샷 수, f: 의심 샷 수, v: 대표 수치 평균, v2}}
function swSummary(judges){
  var out = {};
  SW_ITEMS.forEach(function(it){
    var L = (judges || []).map(function(j){ return j && j[it.k]; }).filter(function(x){ return x && x.s !== 'na'; });
    var avg = function(key){ var v = L.map(function(x){ return x[key]; }).filter(function(x){ return x != null; }); return v.length ? v.reduce(function(a, b){ return a + b; }, 0) / v.length : null; };
    out[it.k] = { n: L.length, f: L.filter(function(x){ return x.s === 'flag'; }).length, v: _swR(avg('v'), 3), v2: _swR(avg('v2'), 3) };
  });
  return out;
}
if(typeof module !== 'undefined' && module.exports){
  module.exports = { SW_VER: SW_VER, SW_RULES: SW_RULES, SW_ITEMS: SW_ITEMS, swPrep: swPrep, swPhases: swPhases, swView: swView, swMetricsDL: swMetricsDL, swMetricsFO: swMetricsFO, swAnalyze: swAnalyze, swJudge: swJudge, swSummary: swSummary };
}
