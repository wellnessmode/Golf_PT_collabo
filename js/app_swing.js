// ============ 스윙 자세 자동 판별 — 영상 처리 · 화면 (v10.10 · 시험 기능) ============
// 보관 영상(app_measvid.js 가 고른 볼스피드 상위 샷)을 이 기기 안에서 분석해 TPI 스윙 특성 11가지(+ 참고 2가지)를 '의심'으로 표시한다.
// 계산식과 기준은 swing_core.js. 이 파일은 영상에서 자세 좌표를 뽑는 부분과 화면.
//
// 어떻게 도는가
//  · 영상은 이 기기 밖으로 나가지 않는다 — 자세 추정 프로그램(vendor/mediapipe, 약 23MB · 처음 쓸 때 한 번 내려받음)을 브라우저 안에서 돌린다. 건당 비용 없음.
//  · 영상 1개 = 1초에 15장면으로 훑고, 다운스윙(톱 → 임팩트)과 임팩트 직후만 30장면으로 다시 본다(약 100~150장면).
//  · 측정 기록마다 클럽별 보관 영상 1~3순위의 측면·정면을 분석해 결과를 측정 기록에 적는다(다른 기기에서도 보임).
//  · 자동 시작 — 측정 기록의 보관 영상이 확정된 뒤, 이 기기에서 그 회원의 [트랙맨 측정] 칸을 열어 둔 동안(수업 녹음 중에는 시작하지 않음).
//    그 밖에는 [자세 분석 시작]을 누른다. 샷 영상 보기 창의 [자세 분석(시험)]으로 아무 저장 샷이나 한 번 돌려 볼 수도 있다(결과는 저장하지 않음).
//
// ⚠️ 시험 기능 — 판정 기준(swing_core.js SW_RULES)은 임시값이고, 실제 매장 영상으로 맞춰 보기 전이다. 결과는 '의심' 표시일 뿐 트레이너 확인이 필요하다.

var SW_BASE = 'vendor/mediapipe/';
var SW_MODEL = 'pose_landmarker_full.task';
var SW_SHOTS = 3;            // 클럽마다 분석하는 보관 영상 수 (순위 순)
var SW_FPS_A = 15;           // 1차로 훑는 장면 수(초당)
var SW_MAX_A = 150;          // 1차 장면 수 상한(긴 영상은 간격을 넓힌다)

// ---------- 자세 추정 프로그램 ----------
var _swEng = null, _swTs = 0;
function _swScript(src){
  return new Promise(function(res, rej){
    var s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = function(){ res(); }; s.onerror = function(){ rej(new Error('분석 프로그램을 내려받지 못했습니다')); };
    document.head.appendChild(s);
  });
}
function swEngine(){
  if(_swEng) return _swEng;
  _swEng = (async function(){
    var base = new URL(SW_BASE, document.baseURI).href;
    if(typeof Vision === 'undefined') await _swScript(base + 'vision_bundle.js');
    if(typeof Vision === 'undefined' || !Vision.PoseLandmarker) throw new Error('분석 프로그램을 불러오지 못했습니다');
    var fileset = { wasmLoaderPath: base + 'wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'wasm/vision_wasm_internal.wasm' };
    var make = function(delegate){
      return Vision.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: base + SW_MODEL, delegate: delegate }, runningMode: 'VIDEO', numPoses: 1 });
    };
    var lm, delegate = 'GPU', gpuErr = '';
    try{ lm = await make('GPU'); }catch(e){ delegate = 'CPU'; gpuErr = String((e && e.message) || e || '').slice(0, 120); lm = await make('CPU'); }
    return { lm: lm, delegate: delegate, gpuErr: gpuErr };
  })();
  _swEng.then(null, function(){ _swEng = null; });   // 실패하면 다음에 다시 시도할 수 있게
  return _swEng;
}

// 이 브라우저에서 그래픽 가속(WebGL2)을 쓸 수 있나 — 자세 추정 프로그램은 영상 장면을 읽을 때 CPU 방식이어도 WebGL 이 필요하다
function _swGl2(){
  try{ var c = document.createElement('canvas'), g = c.getContext && c.getContext('webgl2'); return !!g; }catch(e){ return false; }
}
// ---------- 영상 → 자세 좌표 ----------
function _swWait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function _swSeek(v, t){
  return new Promise(function(res){
    if(Math.abs((v.currentTime || 0) - t) < 0.002 && v.readyState >= 2){ res(); return; }
    var done = false, to = null;
    var fin = function(){ if(done) return; done = true; v.removeEventListener('seeked', fin); if(to) clearTimeout(to); res(); };
    to = setTimeout(fin, 2500);
    v.addEventListener('seeked', fin);
    try{ v.currentTime = t; }catch(e){ fin(); }
  });
}
// url 의 영상에서 자세 좌표를 뽑는다 → {w, h, dur, frames:[{t, lm}]}. opt: {want:'dl'|'fo', onProgress(done,total), cancel(): true 면 멈춤}
async function swPoseFromVideo(url, opt){
  opt = opt || {};
  var eng = await swEngine();
  var v = document.createElement('video');
  v.crossOrigin = 'anonymous'; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  // 화면 구석에 2px 로 둔다 — 화면 밖(left:-9999px)에 둔 영상은 아이폰에서 장면이 안 풀릴 수 있다
  v.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
  document.body.appendChild(v);
  try{
    await new Promise(function(res, rej){
      var to = setTimeout(function(){ rej(new Error('영상을 불러오지 못했습니다(시간 초과)')); }, 30000);
      v.onloadedmetadata = function(){ clearTimeout(to); res(); };
      v.onerror = function(){ clearTimeout(to); rej(new Error('영상을 불러오지 못했습니다')); };
      v.src = url; v.load();
    });
    // 아이폰·아이패드는 한 번 재생해야 장면을 꺼낼 수 있다(소리 없는 영상이라 자동 재생이 허용됨)
    try{ var p = v.play(); if(p && p.then) await Promise.race([p, _swWait(4000)]); v.pause(); }catch(e){ try{ v.pause(); }catch(_){} }
    var D = v.duration, W = v.videoWidth, H = v.videoHeight, started = Date.now();
    if(!isFinite(D) || !(D > 0.5) || !W || !H) throw new Error('영상 길이·크기를 읽지 못했습니다');
    var step = Math.max(1 / SW_FPS_A, D / SW_MAX_A), frames = [], total = Math.ceil(D / step) + 18, done = 0, errs = 0, err1 = '';
    var grab = async function(t){
      if(Date.now() - started > 150000) throw new Error('영상 분석이 너무 오래 걸려 멈췄습니다');
      await _swSeek(v, t);
      if(v.readyState < 2) await _swWait(60);
      var lm = null;
      try{
        _swTs += 40;
        var r = eng.lm.detectForVideo(v, _swTs);
        var L = r && r.landmarks && r.landmarks[0];
        if(L && L.length >= 29) lm = L.map(function(q){ return [q.x, q.y, q.z, q.visibility == null ? 1 : q.visibility]; });
      }catch(e){ lm = null; errs++; if(!err1) err1 = String((e && e.message) || e || '알 수 없는 오류').slice(0, 120); }
      frames.push({ t: Math.round(t * 1e4) / 1e4, lm: lm });
      // 처음 8장면이 전부 오류면 이 기기에서는 자세 추정이 돌지 않는 것 — 끝까지 가지 않고 이유를 알린다('자세가 안 잡힘'과 구분)
      if(frames.length === 8 && errs === 8) throw new Error(_swGl2() ? '자세 추정이 이 기기에서 돌지 않습니다 — ' + err1 : '이 기기의 브라우저는 그래픽 가속(WebGL2)이 꺼져 있어 자세 분석을 돌릴 수 없습니다');
      done++; if(opt.onProgress){ try{ opt.onProgress(done, total); }catch(e){} }
      await _swWait(0);   // 화면이 멈추지 않게 한 장면마다 쉰다
    };
    for(var t = 0.02; t < D - 0.02; t += step){
      if(opt.cancel && opt.cancel()) throw new Error('분석을 멈췄습니다');
      await grab(t);
    }
    // 다운스윙(톱부터 · 길어도 임팩트 0.5초 전부터) ~ 임팩트 0.35초 뒤를 30장면으로 다시 — 손 경로(오버 더 톱)와 임팩트 직후(치킨 윙 · 레이트 버클)를 촘촘히 본다
    var r1 = swAnalyze({ w: W, h: H, frames: frames }, opt.want);
    if(r1.ok && step > 1 / 24){
      var have = frames.map(function(f){ return f.t; });
      for(var t2 = Math.max(0.02, Math.min(r1.t.imp - 0.2, Math.max(r1.t.top, r1.t.imp - 0.5))); t2 <= Math.min(D - 0.02, r1.t.imp + 0.35); t2 += 1 / 30){
        if(have.some(function(x){ return Math.abs(x - t2) < 0.012; })) continue;
        if(opt.cancel && opt.cancel()) throw new Error('분석을 멈췄습니다');
        await grab(t2);
      }
    }
    return { w: W, h: H, dur: D, frames: frames, delegate: eng.delegate, gpuErr: eng.gpuErr || '', errs: errs, err1: err1 };
  } finally {
    try{ v.pause(); v.removeAttribute('src'); v.load(); }catch(e){}
    try{ v.remove(); }catch(e){}
  }
}
// 결과에서 기록에 남길 것만
function _swLite(r){
  if(!r) return null;
  var o = { ok: r.ok ? 1 : 0 };
  if(!r.ok){ o.why = String(r.why || '분석 실패').slice(0, 80); return o; }
  o.view = r.view; if(r.swapped) o.sw = 1; if(r.weak) o.wk = 1; o.t = r.t; o.m = r.m;
  return o;
}
function _swFull(o){ return o ? { ok: !!o.ok, why: o.why, view: o.view, swapped: !!o.sw, weak: !!o.wk, t: o.t, m: o.m } : null; }
// 샷의 측면·정면 영상 키 (3번룸 바뀜 보정 포함 · mp4 만)
function swShotKeys(s){
  var d = (s && s.data) || {}, dl = d.videoDL || d.videoMp4R2Key || s.videoR2Key || null;
  if(dl && (dl === d.videoClub || dl === d.videoFO)) dl = null;
  var a = { dl: dl, fo: d.videoFO || null };
  if(typeof fixShotAngles === 'function'){ try{ a = fixShotAngles(a, s.ts, s.bayId, !!d.videoDL); }catch(e){} }
  var ok = function(k){ return (k && !/\.mkv$/i.test(String(k))) ? k : null; };
  return { dl: ok(a.dl), fo: ok(a.fo) };
}
// 샷 1개 분석 → {dl, fo}(기록용 축약형). 영상이 없으면 그 방향은 null
async function swAnalyzeShot(s, opt){
  opt = opt || {};
  var keys = swShotKeys(s), out = { dl: null, fo: null, at: Date.now() }, views = ['dl', 'fo'].filter(function(k){ return keys[k]; });
  if(!views.length) throw new Error('이 샷에는 분석할 영상이 없습니다');
  for(var i = 0; i < views.length; i++){
    var want = views[i], res;
    try{
      var raw = await swPoseFromVideo(r2.url(keys[want]), { want: want, cancel: opt.cancel, onProgress: function(a, b){ if(opt.onProgress) opt.onProgress(i, views.length, a, b); } });
      res = swAnalyze(raw, want);
    }catch(e){
      if(opt.cancel && opt.cancel()) throw e;
      res = { ok: false, why: (e && e.message) || '분석 실패' };
    }
    var lite = _swLite(res), slot = (res.ok && res.view) ? res.view : want;   // 자세로 본 방향이 파일 표시와 다르면 자세로 본 쪽 칸에
    if(out[slot] && out[slot].ok && !(lite && lite.ok)) continue;
    out[slot] = lite;
  }
  return out;
}

// ---------- 측정 기록의 보관 영상 분석 ----------
function swRole(){ return (typeof measRole === 'function') && measRole(); }
function _swRecording(){ try{ return typeof _rec !== 'undefined' && !!(_rec && _rec.bayId); }catch(e){ return false; } }
function _swTargets(rec){   // 분석할 (클럽 순번, 줄 번호) — 클럽마다 보관 영상 1~3순위
  var out = [];
  ((rec && rec.clubs) || []).forEach(function(c, ci){ (c.b || []).slice(0, SW_SHOTS).forEach(function(i){ out.push({ ci: ci, i: i }); }); });
  return out;
}
function swPending(rec){ return _swTargets(rec).filter(function(t){ var c = rec.clubs[t.ci]; return !(c.sw && c.sw[t.i]); }); }
var _swJob = null;   // {mid, recId, done, total, msg, cancel}
function swJobFor(recId){ return (_swJob && _swJob.recId === recId) ? _swJob : null; }
function swCancel(){ if(_swJob) _swJob.cancel = true; }
async function swRunRecord(mid, recId, force){
  if(_swJob || !swRole()) return false;
  var rec0 = measRecords(mid).find(function(x){ return x.id === recId; }); if(!rec0 || !rec0.vs) return false;
  var todo = force ? _swTargets(rec0) : swPending(rec0);
  if(!todo.length) return false;
  var job = _swJob = { mid: mid, recId: recId, done: 0, total: todo.length, msg: '분석 프로그램을 준비하는 중…', cancel: false };
  var paint = function(){ try{ if(S.selectedMember === mid && S.measOpen && !S.showLiveSession && !S.showAddSession) _swPatch(recId); }catch(e){} };
  paint();
  try{
    await swEngine();
    for(var n = 0; n < todo.length; n++){
      if(job.cancel) break;
      var t = todo[n], sid = _mvRowId(rec0, rec0.clubs[t.ci], t.i), res;
      job.msg = measClubName(rec0.clubs[t.ci].club) + ' ' + (n + 1) + '/' + todo.length + '번째 샷'; paint();
      try{
        if(!sid) throw new Error('샷을 찾지 못했습니다');
        var s = (S.shotEvents || []).find(function(x){ return x.id === sid; });
        if(!s){ var rows = await _mvShots([sid]); s = rows && rows[sid]; }
        if(!s) throw new Error('샷을 불러오지 못했습니다');
        res = await swAnalyzeShot(s, { cancel: function(){ return job.cancel; }, onProgress: function(vi, vn, a, b){ job.msg = measClubName(rec0.clubs[t.ci].club) + ' ' + (n + 1) + '/' + todo.length + '번째 샷 · ' + (vi === 0 && vn > 1 ? '첫' : (vn > 1 ? '둘째' : '')) + ' 영상 ' + Math.min(99, Math.round(a / b * 100)) + '%'; if(a % 5 === 0) paint(); } });
      }catch(e){
        if(job.cancel) break;
        res = { dl: null, fo: null, at: Date.now(), err: String((e && e.message) || '분석 실패').slice(0, 80) };
      }
      // 그사이 기록이 바뀌었을 수 있으니 다시 읽어 그 줄에만 적는다
      var cur = measRecords(mid).find(function(x){ return x.id === recId; });
      if(!cur || !cur.clubs[t.ci]) break;
      if(!cur.clubs[t.ci].sw) cur.clubs[t.ci].sw = {};
      cur.clubs[t.ci].sw[t.i] = res;
      cur.swAt = Date.now(); cur.swV = SW_VER;
      _tmPut(mid, recId, cur);
      job.done = n + 1; paint();
    }
  }catch(e){
    job.err = String((e && e.message) || '분석 실패');
    try{ console.warn('[swing] run fail:', e); }catch(_){}
  } finally {
    var err = job.err; _swJob = null;
    if(err){ try{ liveToastSafe('자세 분석을 마치지 못했습니다 — ' + err); }catch(e){} }
    try{ if(S.selectedMember === mid) mvSafeRender(); }catch(e){}
  }
  return true;
}
// 자동 시작 — 회원 화면의 측정 칸이 열려 있고(이 회원), 보관 영상이 확정됐고, 아직 분석 안 한 샷이 있고, 수업 녹음 중이 아닐 때
var _swAutoTried = {};
function swAutoMaybe(mid, rec){
  try{
    if(!rec || !rec.vs || !rec.vs.fin || (rec.vs.nv && rec.vs.nv >= (rec.clubs || []).length) || _swJob || !swRole() || _swRecording()) return;   // 영상이 하나도 없는 측정은 스스로 시작하지 않는다
    if(typeof document !== 'undefined' && document.hidden) return;
    if(_swAutoTried[rec.id] || !swPending(rec).length) return;
    _swAutoTried[rec.id] = 1;   // 이 기기에서 기록마다 한 번만 스스로 시작(실패하면 버튼으로)
    setTimeout(function(){ swRunRecord(mid, rec.id, false); }, 600);
  }catch(e){}
}
function swStart(recId, force){
  var mid = S.selectedMember; if(!mid) return;
  if(_swJob){ try{ liveToastSafe('다른 분석이 진행 중입니다'); }catch(e){} return; }
  if(force && !confirm('이 측정의 자세 분석을 처음부터 다시 할까요?')) return;
  swRunRecord(mid, recId, !!force);
}

// ---------- 화면 ----------
function _swPct(x){ return Math.round(x * 100); }
// 항목별 수치 문구(분석한 샷의 평균)
function swItemText(k, m){
  if(!m || !m.n || m.v == null) return '';
  var sg = function(x){ return (x >= 0 ? '+' : '−') + Math.abs(x); }, side = function(x, pos, neg){ return (x >= 0 ? pos : neg) + ' ' + Math.abs(_swPct(x)) + '%'; };
  if(k === 'lp') return '상체 숙임 각 ' + sg(Math.round(m.v)) + '°' + (m.v2 != null ? ' · 머리 높이 ' + sg(_swPct(m.v2)) + '%' : '');
  if(k === 'fsp') return '어깨선이 척추 축보다 ' + Math.abs(Math.round(m.v)) + '° ' + (m.v >= 0 ? '평평' : '가파름');
  if(k === 'ee') return '골반 공 쪽 ' + sg(_swPct(m.v)) + '%';
  if(k === 'ott') return '다운스윙 손 위치 ' + side(m.v, '공 쪽', '몸 쪽');
  if(k === 'sway') return '톱에서 골반 ' + side(m.v, '타깃 반대쪽', '타깃 쪽');
  if(k === 'slide') return '임팩트 때 앞쪽 골반이 앞발목 ' + side(m.v, '바깥', '안쪽');
  if(k === 'lb') return m.v > 0 ? '임팩트 뒤 골반 내려앉음 ' + _swPct(m.v) + '%' : '임팩트 뒤 내려앉지 않음';
  if(k === 'rsa') return '톱에서 상체 ' + (m.v >= 0 ? '타깃 쪽 ' : '타깃 반대쪽 ') + Math.abs(Math.round(m.v)) + '°';
  if(k === 'fl') return '임팩트 때 어깨 중심 ' + side(m.v, '타깃 쪽', '타깃 반대쪽');
  if(k === 'hb') return '임팩트 때 골반 ' + side(m.v, '타깃 쪽', '타깃 반대쪽');
  if(k === 'cw') return '임팩트 직후 앞팔 팔꿈치 ' + Math.round(m.v) + '°';
  if(k === 'rot') return '어깨 약 ' + Math.round(m.v) + '°' + (m.v2 != null ? ' · 골반 약 ' + Math.round(m.v2) + '°' : '');
  if(k === 'os') return '톱에서 앞팔 팔꿈치 ' + Math.round(m.v) + '°';
  return '';
}
function swRuleText(k){
  var R = SW_RULES;
  if(k === 'lp') return '상체 숙임 각이 톱 또는 임팩트에서 어드레스보다 ' + R.lp.spine + '° 이상 달라짐, 또는 임팩트 때 머리 높이가 몸통 길이의 ' + _swPct(R.lp.head) + '% 이상 달라짐 (측면)';
  if(k === 'fsp') return '톱에서 어깨선 기울기가 어드레스 상체 숙임 각보다 ' + R.fsp.diff + '° 이상 평평함 (측면 · 대략값)';
  if(k === 'ee') return '어드레스 → 임팩트 사이 골반이 공 쪽으로 몸통 길이의 ' + _swPct(R.ee.hip) + '% 이상 이동 (측면)';
  if(k === 'ott') return '같은 손 높이에서 다운스윙 손 위치가 백스윙 때보다 공 쪽으로 몸통 길이의 ' + _swPct(R.ott.out) + '% 이상 나감 (측면 · 클럽은 재지 않고 손 경로로 본 대략값)';
  if(k === 'sway') return '톱에서 골반이 타깃 반대쪽으로 스탠스 폭의 ' + _swPct(R.sway.top) + '% 이상 밀림 (정면)';
  if(k === 'slide') return '임팩트 때 앞쪽 골반 관절이 앞발목 선에 닿거나 지나감 (정면)';
  if(k === 'lb') return '임팩트 뒤 0.3초 안에 골반이 몸통 길이의 ' + _swPct(R.lb.drop) + '% 이상 내려앉음 (정면 · 대략값)';
  if(k === 'rsa') return '톱에서 상체가 타깃 쪽으로 ' + R.rsa.tilt + '° 이상 기움 (정면)';
  if(k === 'fl') return '임팩트 때 어깨 중심이 어드레스보다 타깃 쪽으로 스탠스 폭의 ' + _swPct(R.fl.shift) + '% 이상 감 (정면)';
  if(k === 'hb') return '임팩트 때 골반의 타깃 쪽 이동이 스탠스 폭의 ' + _swPct(R.hb.shift) + '% 미만 (정면)';
  if(k === 'cw') return '임팩트 직후 앞팔 팔꿈치 각 ' + R.cw.elbow + '° 미만 (정면)';
  if(k === 'rot') return '톱에서 어깨 회전 ' + R.rot.sh + '° 미만, 또는 골반 회전 ' + R.rot.pel + '° 미만 (정면 · 카메라 한 대로 잰 대략값)';
  if(k === 'os') return '톱에서 앞팔 팔꿈치 각 ' + R.os.arm + '° 미만 (정면 · 클럽이 수평을 넘었는지는 재지 않음)';
  return '';
}
function _swClubJudges(rec, c){
  var out = [];
  (c.b || []).slice(0, SW_SHOTS).forEach(function(i, n){ var r = c.sw && c.sw[i]; if(r) out.push({ idx: i, rank: n + 1, r: r, j: swJudge(_swFull(r.dl), _swFull(r.fo)) }); });
  return out;
}
function swToggleDetail(key){ if(!S.swOpen) S.swOpen = {}; S.swOpen[key] = !S.swOpen[key]; render(); }
// 표(항목 · 판정 · 수치) — 측정 기록과 샷 영상 보기 창이 같이 쓴다.
//  full 이 아니면 '의심' 항목만 표로 보여 주고 나머지는 이름만 한 줄로 접는다(항목이 13개라 다 펼치면 길다). full = 전부 · 측면/정면/참고로 묶어서
function _swBadge(m){
  if(!m.n) return '<span class="sw-b na">잴 수 없음</span>';
  if(m.f) return '<span class="sw-b flag">의심 ' + m.f + '/' + m.n + '구</span>';
  return '<span class="sw-b ok">기준 안 ' + m.n + '/' + m.n + '구</span>';
}
function _swRow(it, m){
  return '<tr><td class="tm-l">' + esc(it.name) + (it.rel < 2 ? ' <small>(' + (it.rel === 1 ? '대략값' : '참고') + ')</small>' : '') + '</td><td>' + _swBadge(m) + '</td><td class="tm-l sw-v">' + esc(swItemText(it.k, m) || '–') + '</td></tr>';
}
function _swTable(js, full){
  var sum = swSummary(js.map(function(x){ return x.j; })), avg = js.length > 1 ? ' (분석한 샷 평균)' : '';
  var head = '<table class="tm-table sw-table"><thead><tr><th class="tm-l">항목</th><th>판정</th><th class="tm-l">수치' + avg + '</th></tr></thead><tbody>';
  var fl = SW_ITEMS.filter(function(it){ return sum[it.k].n && sum[it.k].f; }), ok = SW_ITEMS.filter(function(it){ return sum[it.k].n && !sum[it.k].f; }), na = SW_ITEMS.filter(function(it){ return !sum[it.k].n; });
  var h = '<div class="sw-sum"><span class="sw-b flag">의심 ' + fl.length + '</span><span class="sw-b ok">기준 안 ' + ok.length + '</span>' + (na.length ? '<span class="sw-b na">잴 수 없음 ' + na.length + '</span>' : '') + '<small>TPI 스윙 특성 ' + SW_ITEMS.filter(function(it){ return it.tpi; }).length + '가지 + 참고 ' + SW_ITEMS.filter(function(it){ return !it.tpi; }).length + '가지</small></div>';
  if(full){
    var grp = [['측면 영상', function(it){ return it.tpi && it.view === 'dl'; }], ['정면 영상', function(it){ return it.tpi && it.view === 'fo'; }], ['TPI 목록 밖 참고', function(it){ return !it.tpi; }]];
    return h + head + grp.map(function(g){ var L = SW_ITEMS.filter(g[1]); return L.length ? '<tr class="sw-g"><td colspan="3">' + g[0] + '</td></tr>' + L.map(function(it){ return _swRow(it, sum[it.k]); }).join('') : ''; }).join('') + '</tbody></table>';
  }
  h += fl.length ? head + fl.map(function(it){ return _swRow(it, sum[it.k]); }).join('') + '</tbody></table>' : '<div class="sw-none">임시 기준을 넘은 항목이 없습니다</div>';
  var names = function(L){ return L.map(function(it){ return esc(it.name); }).join(' · '); };
  if(ok.length) h += '<div class="sw-rest"><b>기준 안</b> ' + names(ok) + '</div>';
  if(na.length) h += '<div class="sw-rest na"><b>잴 수 없음</b> ' + names(na) + '</div>';
  return h;
}
function _swLegend(){
  return '<div class="tm-legend">빨강 = 임시 기준을 넘은 샷이 있음(의심) · 회색 = 기준 안 · 잴 수 없음 = 그 방향 영상이 없거나 스윙 구간을 못 찾음<br>'
    + '시험 기능입니다. 항목 이름과 뜻은 TPI 스윙 특성을 따르고, 재는 방법과 기준 숫자는 이 앱의 임시값입니다(이 매장 영상으로 맞춰 보기 전) — 의심 표시는 영상으로 확인해 주세요.</div>';
}
// 측정 기록의 클럽 칸에 넣는 '자세 자동 판별' 줄 (app_measure.js _measClubBlock 이 부른다)
function swClubHtml(rec, c, ci){
  try{
    if(!rec || !rec.vs || !swRole() || !(c.b || []).length) return '';
    var rid = safeId(rec.id), key = rec.id + '|' + ci, job = swJobFor(rec.id), js = _swClubJudges(rec, c), need = (c.b || []).slice(0, SW_SHOTS).length;
    var h = '<div class="tm-vid sw-box" data-swrec="' + esc(rid) + '"><div class="tm-vid-h"><b>자세 자동 판별</b> <small>시험 · 보관 영상 1~' + need + '순위</small>';
    if(job) h += '<button class="tm-vedit" onclick="swCancel()">멈춤</button>';
    else if(js.length) h += '<button class="tm-vedit" onclick="swStart(\'' + rid + '\', true)">다시 분석</button>';
    h += '</div>';
    if(job) h += '<div class="sw-prog"><span class="meas-dot"></span><span class="sw-prog-t">자세 분석 중 — ' + esc(job.msg || '') + ' <small>(이 화면을 열어 두세요)</small></span></div>';
    if(!js.length){
      if(!job){
        if(!rec.vs.fin) h += '<div class="tm-vnote">보관 영상이 확정되면(측정 20분 뒤) 분석할 수 있습니다</div>';
        else h += '<button class="btn primary sw-go" onclick="swStart(\'' + rid + '\')">자세 분석 시작</button><div class="tm-vnote">영상은 이 기기 안에서만 분석합니다. 처음 한 번은 분석 프로그램(약 23MB)을 내려받습니다.</div>';
      }
      return h + '</div>';
    }
    h += _swTable(js, !!(S.swOpen || {})[key]);
    if(!job && js.length < need) h += '<button class="btn sw-go" onclick="swStart(\'' + rid + '\')">남은 ' + (need - js.length) + '구 분석</button>';
    h += '<button class="tm-shots-btn" onclick="swToggleDetail(\'' + rid + '|' + ci + '\')">전체 항목 · 샷별 · 기준 보기 ' + ((S.swOpen || {})[key] ? '▲' : '▼') + '</button>';
    if((S.swOpen || {})[key]){
      h += '<div class="sw-detail">' + js.map(function(x){
        var r = x.r, st = function(o, name){ return name + ' ' + (o ? (o.ok ? '분석됨' + (o.sw ? '(영상 칸이 바뀌어 있어 자세로 방향을 맞춤)' : '') + (o.wk ? '(어드레스 장면이 짧음)' : '') : '실패 — ' + (o.why || '')) : '영상 없음'); };
        return '<div class="sw-shot"><div class="sw-shot-h"><b>' + x.rank + '순위 샷</b> <button class="tm-vsee" onclick="mvPlay(\'' + rid + '\',' + ci + ',' + x.idx + ')">▶ 보기</button><small>' + esc(r.err ? '분석 실패 — ' + r.err : st(r.dl, '측면') + ' · ' + st(r.fo, '정면')) + '</small></div>'
          + '<ul>' + SW_ITEMS.map(function(it){ var j = x.j[it.k]; return '<li class="' + j.s + '">' + esc(it.name) + ' — ' + (j.s === 'flag' ? '의심 · ' : (j.s === 'ok' ? '기준 안 · ' : '잴 수 없음 · ')) + esc(j.t || '') + '</li>'; }).join('') + '</ul></div>';
      }).join('')
        + '<div class="sw-rules"><b>항목의 뜻과 임시 기준</b><ul>' + SW_ITEMS.map(function(it){ return '<li>' + esc(it.name) + (it.tpi ? ' <small>' + esc(it.tpi) + '</small>' : ' <small>TPI 목록 밖 참고</small>') + ' — ' + esc(it.desc) + '. 기준: ' + esc(swRuleText(it.k)) + '</li>'; }).join('') + '</ul>'
        + '<b>TPI 16가지 중 재지 않는 것</b><ul>' + SW_SKIPPED.map(function(x){ return '<li>' + esc(x.name) + ' — ' + esc(x.why) + '</li>'; }).join('') + '</ul></div></div>';
    }
    return h + _swLegend() + '</div>';
  }catch(e){ try{ console.warn('[swing] club html fail:', e); }catch(_){} return ''; }
}
// 분석 중 진행 문구만 바꿔 끼운다(전체 화면을 다시 그리면 스크롤·입력이 튄다)
function _swPatch(recId){
  var job = swJobFor(recId), els = document.querySelectorAll('.sw-box[data-swrec="' + safeId(recId) + '"] .sw-prog-t');
  if(!els.length){ mvSafeRender(); return; }
  for(var i = 0; i < els.length; i++) els[i].innerHTML = '자세 분석 중 — ' + esc((job && job.msg) || '') + ' <small>(이 화면을 열어 두세요)</small>';
}
// 회원 화면의 측정 칸을 그릴 때(app_measure.js) — 자동 시작할 기록이 있는지 본다
function swAfterCard(mid, recs){
  try{ if(!S.measOpen || !recs || !recs.length) return; var last = recs[recs.length - 1]; swAutoMaybe(mid, last); }catch(e){}
}

// ---------- 샷 영상 보기 창의 [자세 분석(시험)] — 아무 저장 샷이나 한 번 돌려 본다(결과는 저장하지 않음) ----------
var _swOv = {};
function swOverlayBtn(s){
  try{
    if(!s || !swRole()) return '';
    var k = swShotKeys(s); if(!k.dl && !k.fo) return '';
    _swOv[s.id] = s;
    return '<div class="sw-ov" data-shot="' + esc(safeId(s.id)) + '"><button class="sw-ov-btn" onclick="swOverlayRun(this)">자세 분석 (시험)</button><div class="sw-ov-out"></div></div>';
  }catch(e){ return ''; }
}
async function swOverlayRun(btn){
  var box = btn && btn.closest ? btn.closest('.sw-ov') : null; if(!box) return;
  var s = _swOv[box.getAttribute('data-shot')], out = box.querySelector('.sw-ov-out'); if(!s || !out) return;
  if(_swJob || box._busy){ out.textContent = '다른 분석이 진행 중입니다'; return; }
  box._busy = true; btn.disabled = true;
  var alive = function(){ return document.body.contains(box); };
  try{
    out.textContent = '분석 프로그램을 준비하는 중… (처음 한 번은 약 23MB 내려받음)';
    var res = await swAnalyzeShot(s, { cancel: function(){ return !alive(); }, onProgress: function(vi, vn, a, b){ out.textContent = '분석 중 — ' + (vn > 1 ? (vi === 0 ? '첫' : '둘째') + ' ' : '') + '영상 ' + Math.min(99, Math.round(a / b * 100)) + '%'; } });
    if(!alive()) return;
    var j = swJudge(_swFull(res.dl), _swFull(res.fo));
    var st = function(o, name){ return name + ' ' + (o ? (o.ok ? '분석됨' + (o.sw ? '(자세로 방향을 맞춤)' : '') : '실패 — ' + (o.why || '')) : '영상 없음'); };
    out.innerHTML = '<div class="sw-ov-card">' + _swTable([{ j: j }], true) + '<div class="tm-vnote">' + esc(st(res.dl, '측면') + ' · ' + st(res.fo, '정면')) + '</div>' + _swLegend() + '</div>';
  }catch(e){
    if(alive()) out.textContent = '분석하지 못했습니다 — ' + ((e && e.message) || '');
  } finally { box._busy = false; if(alive()) btn.disabled = false; }
}
