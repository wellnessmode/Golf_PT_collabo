/* 내셔널짐 PT 수업일지 — 녹음.
   수업 전체 녹음은 일정 길이 구간으로 끊어 구간마다 새 녹음기를 돌린다(구간 하나하나가 독립 파일이라 중간에 끊겨도 앞 구간은 살아 있다).
   무선 마이크(USB 수신기)를 쓸 때를 위해: 쓸 마이크 고르기, 지금 잡힌 입력 이름, 소리 크기, 무음·끊김 알림.

   2.0.0: 시작 → 구간 → 멈춤 → onBlob 흐름은 그대로 두고 그 둘레에 아래를 덧붙였다.
   - 소리는 폰이 손대지 않은 그대로 받는 것이 기본(폰의 통화용 소음 제거를 끈다).
   - 소리 크기를 빠짐없이 재고 구간마다 통계를 낸다(onBlob 의 두 번째 인자).
   - 2초마다 상태를 살피고, 마이크가 끊기면 화면이 보일 때만 다시 잡는다. 실패하면 간격을 늘려 가며 계속 시도한다.
   - 덧붙인 기능(재기·기록·점검·입력 바꾸기)에서 오류가 나도 녹음은 멈추지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};

  var st = { on: false, stream: null, rec: null, timer: null, mime: '', segMs: 180000, tiny: 0, reacq: false, lastRe: 0, onBlob: null, onState: null, onAlert: null, onDevices: null, err: '', startedAt: 0,
    pref: { id: '', label: '', raw: true }, fell: false, miss: false, ins: null, seekAt: 0, seekN: 0, lab: '', probe: null, devT: null,   // miss: 고른 마이크가 아니다 · fell: 그래서 폰 마이크로 받는다 · ins: 그동안 목록에서 본 [마이크 수, 바깥 마이크 수, 고른 것이 있었나]
    ac: null, an: null, src: null, buf: null, fbuf: null, lvT: null, lv: 0, lastSound: 0, lastTick: 0, silent: false,
    // 2.0.0
    reacqAt: 0, reGen: 0, runId: 0, startP: null, info: null, log: [], holes: [], hT: null, visT: null, muteT: null, mutedAt: 0, hid: false, hidAt: 0, visAt: 0,
    rc: null, wantRe: false, hang: 0, hangAt: 0, extDone: false, extBusy: false, extId: '', extLab: '', extTry: 0,
    cutAt: 0, stopReq: false, prGen: 0, prP: null, clGen: 0, testEnd: null, held: null, heldT: null, heldTo: 0, relN: 0,
    gap: 0, ga: null, sg: null, tsg: null, tinfo: null, testing: false, clipP: null,
    mStream: null, mCt: null, pk: 0, pdb: -100, pollAt: 0, sigPk: -1, sigRms: -1, judgeAt: 0, deadMs: 0, deadOn: false, deadFix: false, noSpMs: 0, noSpOn: false, spWant: false, speechAt: 0, clipQ: [], clipAt: 0 };
  // 이 시간 동안 소리가 전혀 들어오지 않으면 한 번 알린다(송신기 전원 꺼짐·음소거·거리 벗어남)
  var SILENT_MS = 180000;
  var GUM_MS = 8000;          // 마이크 요청을 기다리는 한도
  var TICK_MS = 2000;         // 상태 살피기 간격
  var POLL_MS = 250;          // 소리 크기 재기 간격
  var MUTE_MS = 3000;         // 화면이 보이는 채로 입력이 이만큼 꺼져 있으면 다시 잡는다
  var VIS_MS = 1500;          // 화면이 다시 보인 뒤 입력이 스스로 돌아오기를 기다리는 시간
  var STOP_WD_MS = 3000;      // 녹음기를 멈췄는데 끝났다는 신호가 없을 때 기다리는 한도
  var STOP_LATE_MS = 10000;   // 그 뒤로도 늦게 오는 소리 조각을 더 기다려 주는 시간
  var REACQ_MAX_MS = 10000;   // 다시 잡기가 이보다 오래 걸리면 걸린 것으로 보고 푼다
  var SEG_SLACK_MS = 15000;   // 구간이 예정보다 이만큼 길어지면 직접 끊는다
  var FROZEN_MS = 6000;       // 살피기가 이만큼 건너뛰었으면 폰이 앱을 재웠던 것
  var LIST_MS = 3000;         // 마이크 목록을 기다리는 한도
  var SEEK_MS = 15000;        // 고른 마이크가 없는 동안 목록을 다시 살피는 간격
  var CUT_MIN_MS = 1500;      // 입력을 바꾸느라 끊긴 조각이 이보다 짧으면 받아쓰기로 넘기지 않는다
  var ZERO_MS = 4000;         // 완전한 0 만 이만큼 이어지면 소리 재는 연결을 새로 맺어 본다
  var HIDE_MIN_MS = 10000;    // 화면이 꺼질 때 구간이 이보다 길면 받은 데까지 바로 끊어 넘긴다(폰이 앱을 닫아도 남게)
  var HIDE_GAP_MS = 20000;    // 그렇게 끊는 것은 이 시간에 한 번까지만
  var EMPTY_MS = 5000;        // 이보다 긴 구간이 비어 나오면 소리를 놓친 것이다: 바로 다시 잡고 알린다
  var CLIP_MAX_MS = 180000;   // 짧은 녹음(말로 기록)의 안전 한도: 닫는 것을 잊어도 마이크가 계속 열려 있지 않게
  var CLIP_X = 0.985, SPEECH_RMS = 0.0178, DEAD_DB = -70, DEAD_MS = 10000, NOSPEECH_MS = 120000, CLIP_GAP_MS = 60000, LOG_MAX = 200;
  var BACKOFF = [2000, 5000, 10000, 20000], BACKOFF_MAX = 30000;
  var RE_BUILTIN = /iphone|ipad|내장|built-?in|internal|기본|default/i;
  var RE_EXT = /wireless|usb|무선|외장|external|lavalier|mic rx|receiver|rode|dji|hollyland|lark|boya|saramonic/i;

  // ---- 계산만 하는 함수들(시험할 수 있게 NG.Rec._t 로 내놓는다) ----
  // 0~1 크기를 dBFS 로. 0 이하는 -100 으로 친다.
  function db(x) { x = Number(x); if (!(x > 0)) return -100; var d = 20 * Math.log(x) / Math.LN10; return d < -100 ? -100 : d; }
  function db1(x) { return Math.round(db(x) * 10) / 10; }
  // dBFS -60..0 을 막대 길이 0..1 로
  function lvl(d) { d = Number(d); if (isNaN(d)) return 0; var v = (d + 60) / 60; return v < 0 ? 0 : (v > 1 ? 1 : v); }
  // 백분위(0~1). 값 사이는 곧게 이어 계산한다.
  function pct(list, p) {
    var a = (list || []).filter(function (x) { return typeof x === 'number' && !isNaN(x); }).sort(function (x, y) { return x - y; });
    if (!a.length) return 0;
    p = Number(p); if (isNaN(p)) p = 0;
    var k = (a.length - 1) * Math.max(0, Math.min(1, p)), lo = Math.floor(k), hi = Math.ceil(k);
    return a[lo] + (a[hi] - a[lo]) * (k - lo);
  }
  // 한 번 잰 소리 조각: from 번째부터 끝까지의 최고 크기, 평균 크기(RMS), 깨진 표본 수
  function pollOf(buf, from, isByte) {
    var len = buf ? buf.length : 0, i, d, pk = 0, sq = 0, clip = 0, n;
    from = Math.max(0, Math.min(len, Math.floor(Number(from) || 0)));
    n = len - from;
    for (i = from; i < len; i++) {
      d = isByte ? (buf[i] - 128) / 128 : buf[i];
      if (d < 0) d = -d;
      if (d > pk) pk = d;
      if (d >= CLIP_X) clip++;
      sq += d * d;
    }
    return { n: n, pk: pk, rms: n ? Math.sqrt(sq / n) : 0, clip: clip };
  }
  function segNew(at) { return { at: at || 0, n: 0, peak: 0, rms: [], samp: 0, clipN: 0, actN: 0, mutedMs: 0, hiddenMs: 0, label: '', raw: false }; }
  function segAdd(sg, p) {
    if (!sg || !p || !(p.n > 0)) return;
    sg.n++;
    if (p.pk > sg.peak) sg.peak = p.pk;
    if (sg.rms.length < 6000) sg.rms.push(p.rms);
    sg.samp += p.n; sg.clipN += p.clip || 0;
    if (p.rms >= SPEECH_RMS) sg.actN++;
  }
  // 구간 통계. metered 는 소리 재기가 구간의 6할 넘게 실제로 돌았을 때만 참이다.
  function segOut(sg, ms) {
    sg = sg || segNew(0); ms = Math.max(0, Math.round(Number(ms) || 0));
    return { at: sg.at, ms: ms, n: sg.n, peak: sg.peak, rms95: pct(sg.rms, 0.95), rms50: pct(sg.rms, 0.5), floor: pct(sg.rms, 0.05),
      clip: sg.samp ? sg.clipN / sg.samp : 0, act: sg.n ? sg.actN / sg.n : 0, mutedMs: Math.round(sg.mutedMs || 0), hiddenMs: Math.round(sg.hiddenMs || 0),
      label: sg.label || '', raw: !!sg.raw, metered: sg.n > 0 && sg.n >= 0.6 * ms / POLL_MS };
  }
  function isIOS(ua, plat, touch) {
    if (ua == null) { var n = g.navigator || {}; ua = n.userAgent || ''; plat = n.platform || ''; touch = n.maxTouchPoints || 0; }
    return /iPhone|iPad|iPod/i.test(String(ua)) || ((/Macintosh/i.test(String(ua)) || /MacIntel/i.test(String(plat || ''))) && Number(touch) > 1);
  }
  function isBuiltin(label) { return RE_BUILTIN.test(String(label || '')); }
  function isExtName(label) { return RE_EXT.test(String(label || '')); }
  // 바깥(무선·USB) 마이크로 보이는 입력만 고른다. 아이폰은 "내장이 아닌 것", 그 밖의 폰은 "이름이 바깥 마이크 같은 것".
  function extCands(list, ios) {
    return (list || []).filter(function (d) {
      var l = String((d && d.label) || '');
      if (!d || !l || !d.deviceId || (d.kind && d.kind !== 'audioinput')) return false;
      return ios ? !isBuiltin(l) : isExtName(l);
    });
  }
  // n번째 시도 뒤 다음 시도까지 기다릴 시간: 2초, 5초, 10초, 20초, 그 뒤로는 30초마다
  function backoff(n) { n = Math.floor(Number(n) || 0); if (n < 1) return 0; return n <= BACKOFF.length ? BACKOFF[n - 1] : BACKOFF_MAX; }
  // 두 시점 사이에 소리를 받지 못한 시간. a·b = { t, muted, ended, down(녹음기 안 돎), hidden }, a 는 그 사이 내내의 상태.
  function gapStep(a, b) {
    if (!a || !b) return 0;
    var dt = b.t - a.t;
    if (!(dt > 0)) return 0;
    var bad = !!(a.muted || a.ended);
    // 폰이 앱을 재워 살피지 못한 동안: 입력이 꺼져 있었거나 깨어 보니 꺼져 있을 때만 센다
    if (dt > FROZEN_MS) return (bad || b.muted || b.ended) ? dt : 0;
    if (bad) return dt;
    if (a.down && !a.hidden) return dt;
    return 0;
  }
  function gapOf(evs) { var s = 0, i; for (i = 1; i < (evs || []).length; i++) s += gapStep(evs[i - 1], evs[i]); return s; }

  function supported() {
    return !!(g.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof g.MediaRecorder !== 'undefined');
  }
  function pickMime() {
    var c = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) { } }
    return '';
  }
  function rawPref() { return st.pref.raw !== false; }
  // mode: 'raw'(폰이 손대지 않은 소리) | 'proc'(폰의 소음 제거) | 'bare'(조건 없이)
  function cons(id, mode) {
    mode = mode || (rawPref() ? 'raw' : 'proc');
    if (mode === 'bare') return id ? { audio: { deviceId: { exact: id } } } : { audio: true };
    var a = mode === 'raw' ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: true, noiseSuppression: true };
    a.channelCount = { ideal: 1 };
    if (id) a.deviceId = { exact: id };
    return { audio: a };
  }
  function denied(e) { var n = (e && e.name) || ''; return n === 'NotAllowedError' || n === 'SecurityError'; }
  // 다른 마이크로 넘어가 볼 필요가 없는 실패(권한 거절, 기다리다 끝남, 화면이 안 보임)
  function hard(e) { return denied(e) || !!(e && (e._timeout || e._hidden)); }
  function hidden() { try { return !!(g.document && (g.document.hidden === true || g.document.visibilityState === 'hidden')); } catch (e) { return false; } }
  function userActive() { try { var u = g.navigator && navigator.userActivation; return u ? !!u.isActive : null; } catch (e) { return null; } }
  function trackOf(stream) { try { return stream && stream.getAudioTracks ? (stream.getAudioTracks()[0] || null) : null; } catch (e) { return null; } }
  function labelOf(stream) {
    var t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    return (t && t.label) || '';
  }
  function stopTracks(stream) { if (stream) stream.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } }); }
  // ---- 녹음이 끝난 뒤에도 마이크만 잠시 열어 두기(Rec.stop · Rec.clipStop 의 keep) ----
  // 아이폰의 사파리는 화면을 끄거나 다른 앱으로 나가면 곧 이 화면을 재운다. 그러면 마지막 구간의 받아쓰기와 AI 정리가 끊긴다. 마이크가 열려 있는 동안에는 재우지 않는다.
  // 열어 두기만 한다: 녹음기를 돌리지 않으므로 소리는 어디에도 담기지 않고 보내지도 않는다. 언제 닫을지는 앱이 정한다(app.js 의 holdTick). 늦어도 ms 뒤에는 닫는다.
  function holdOn(stream, ms) {
    var t = trackOf(stream);
    if (st.held !== stream) holdOff();
    st.held = stream; st.heldTo = Date.now() + ms;
    clearTimeout(st.heldT); st.heldT = setTimeout(holdOff, ms);
    if (t) { t.onmute = t.onunmute = null; t.onended = function () { if (st.held === stream) holdOff(); }; }
    if (st.mStream !== stream) meterOn(stream);
  }
  // give: 닫지 않고 내준다(말로 기록이 그 마이크를 이어 쓴다)
  function holdOff(give) {
    var s = st.held, t; if (!s) return null;
    st.held = null; clearTimeout(st.heldT); st.heldT = null;
    t = trackOf(s); if (t) t.onended = null;
    if (give === true) return s;
    stopTracks(s); if (st.mStream === s) meterOff();
    emit();
    return null;
  }
  function logAdd(k, v) {
    try {
      v = String(v == null ? '' : v).slice(0, 80);
      st.log.push({ t: Date.now(), k: k, v: v });
      if (st.log.length > LOG_MAX) st.log.splice(0, st.log.length - LOG_MAX);
      if (Rec.onLog) Rec.onLog(k, v);   // 앱이 따로 적어 둔다: 폰이 이 화면을 닫으면 st.log 는 함께 사라진다
    } catch (e) { }
  }
  async function inputs() {
    try {
      // 목록이 끝내 오지 않아도 녹음 시작·다시 잡기가 걸리지 않게 3초만 기다린다
      var l = await new Promise(function (res, rej) {
        var t = setTimeout(function () { res([]); }, LIST_MS);
        navigator.mediaDevices.enumerateDevices().then(function (x) { clearTimeout(t); res(x || []); }, function (e) { clearTimeout(t); rej(e); });
      });
      return l.filter(function (d) { return d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'; });
    } catch (e) { return []; }
  }
  // 마이크 요청 한 번. 8초 안에 답이 없으면 실패로 치고, 그 뒤 늦게 온 마이크는 바로 닫는다.
  // guard 가 참이면 화면이 보이지 않을 때 요청하지 않는다(보이지 않을 때의 요청은 폰이 쌓아 두었다가 허용 창으로 바꿀 수 있다).
  function gumT(c, guard) {
    return new Promise(function (res, rej) {
      var over = false, late = false, p, t;
      if (guard && hidden()) { var he = new Error('hidden'); he.name = 'HiddenError'; he._hidden = true; rej(he); return; }
      t = setTimeout(function () {
        if (over) return; over = true; late = true; st.hang++; st.hangAt = Date.now();
        var e = new Error('timeout'); e.name = 'TimeoutError'; e._timeout = true; rej(e);
      }, GUM_MS);
      try { p = navigator.mediaDevices.getUserMedia(c); } catch (e) { over = true; clearTimeout(t); rej(e); return; }
      p.then(function (s) {
        if (late) { st.hang = Math.max(0, st.hang - 1); try { stopTracks(s); } catch (e) { } lateBack(); return; }
        over = true; clearTimeout(t); res(s);
      }, function (e) {
        if (late) { st.hang = Math.max(0, st.hang - 1); return; }
        over = true; clearTimeout(t); rej(e);
      });
    });
  }
  // 기다리다 포기한 요청이 뒤늦게 허용됐다: 그 마이크는 이미 닫았으니, 녹음이 끊겨 있으면 바로 새로 잡는다
  function lateBack() {
    try {
      if (!st.on || st.reacq || hidden() || !capDown()) return;
      clearTimeout(st.rc.timer); st.rc.timer = null;
      reacquire({ recov: true });
    } catch (e) { }
  }
  // 고른 조건으로 안 되면(조건을 못 맞춤) 폰 처리 조건, 그다음 조건 없이 한 번씩 더 해 본다
  async function gum(id, guard) {
    var modes = rawPref() ? ['raw', 'proc', 'bare'] : ['proc', 'bare'], i, s, n;
    for (i = 0; i < modes.length; i++) {
      try {
        s = await gumT(cons(id, modes[i]), guard);
        try { s._ngMode = modes[i]; } catch (e2) { }
        return s;
      } catch (e) {
        n = (e && e.name) || '';
        if (i === modes.length - 1) throw e;
        if (!(n === 'TypeError' || (n === 'OverconstrainedError' && e.constraint !== 'deviceId'))) throw e;
      }
    }
  }
  function isPref(d) { var p = st.pref; return (!!p.id && d.deviceId === p.id) || (!!p.label && d.label === p.label); }
  // 바깥 마이크를 골라 두었는데 그것이 없고 다른 바깥 마이크가 꼭 하나 있으면 그것(멀리 놓인 폰 마이크보다 낫다)
  function stand(l) { var x = extCands(l, isIOS()); return st.pref.label && !isBuiltin(st.pref.label) && x.length === 1 ? x[0] : null; }
  function insOf(l) { return [l.length, extCands(l, isIOS()).length, l.some(isPref) ? 1 : 0]; }
  function insAdd(v) { st.ins = st.ins ? st.ins.map(function (x, i) { return Math.max(x, v[i]); }) : v; }
  // 마이크를 고르지 않았으면 예전처럼 폰이 주는 마이크를 그대로 쓴다.
  // 골랐으면 같은 기기 → 같은 이름의 기기 → 하나뿐인 다른 바깥 마이크 → 폰 기본 마이크 순서로 잡는다. 고른 것이 아니면 out.miss, 기본 마이크로 내려갔으면 out.fell 로도 알린다.
  // (버려질 수도 있는 요청이라 st.fell 은 여기서 바꾸지 않고, 그 입력을 실제로 쓰게 될 때 부른 쪽이 바꾼다)
  async function getStream(guard, out) {
    var p = st.pref, s = null, l, hit;
    out = out || {}; out.fell = out.miss = false;
    if (!p.id && !p.label) {
      // 이 녹음에서 바깥 마이크로 넘어간 적이 있으면 다시 잡을 때도 그 마이크부터 본다
      if (st.on && st.extId) { try { return await gum(st.extId, guard); } catch (e) { if (hard(e)) throw e; } }
      return gum('', guard);
    }
    if (p.id) { try { return await gum(p.id, guard); } catch (e) { if (hard(e)) throw e; } }
    if (p.label) {
      l = await inputs(); hit = l.filter(function (d) { return d.label === p.label; })[0];
      if (hit) { try { return await gum(hit.deviceId, guard); } catch (e) { if (hard(e)) throw e; } }
    }
    s = await gum('', guard);
    if (p.label && labelOf(s) === p.label) return s;
    // 권한을 처음 받은 직후에는 기기 이름이 이제야 보인다: 이름으로 한 번 더 찾는다
    if (p.label) {
      l = await inputs(); hit = l.filter(function (d) { return d.label === p.label; })[0];
      if (hit) { try { var s2 = await gum(hit.deviceId, guard); stopTracks(s); return s2; } catch (e) { } }
    }
    out.miss = true; l = l || []; out.ins = insOf(l); hit = stand(l);
    if (hit && hit.label === labelOf(s)) return s;
    if (hit) { try { var s3 = await gum(hit.deviceId, guard); stopTracks(s); return s3; } catch (e) { } }
    out.fell = true;
    return s;
  }
  function took(o) { st.fell = !!o.fell; st.miss = !!o.miss; if (o.ins) insAdd(o.ins); }
  // 수업 녹음이 아닐 때(마이크 창, 시험 녹음, 말로 기록) 쓰는 입력 열기. "자동"이면 수업 녹음과 같은 마이크가 잡히게 바깥 마이크를 찾아 본다.
  async function openInput() {
    var o = {}, s = await getStream(true, o);
    if (!st.on) took(o);
    try {
      if (!st.pref.id && !st.pref.label) {
        var c = extCands(await inputs(), isIOS());
        if (c.length === 1 && c[0].label !== labelOf(s)) { var s2 = await gum(c[0].deviceId, true); stopTracks(s); s = s2; }
      }
    } catch (e) { }
    return s;
  }
  // 지금 잡힌 입력의 실제 설정을 적어 둔다(기기 식별값은 남기지 않는다)
  function noteInput(stream) {
    try {
      var t = trackOf(stream), s = {}, o = {}, k, mode = (stream && stream._ngMode) || '';
      try { s = (t && t.getSettings && t.getSettings()) || {}; } catch (e) { s = {}; }
      for (k in s) { if (k !== 'deviceId' && k !== 'groupId') o[k] = s[k]; }
      var ec = (typeof o.echoCancellation === 'boolean' || typeof o.echoCancellation === 'string') ? o.echoCancellation : null;
      st.info = { label: (t && t.label) || '', set: o, mode: mode, ec: ec, raw: mode === 'raw' && (ec === false || ec === null), rate: typeof o.sampleRate === 'number' ? o.sampleRate : null };
      if (st.on) logAdd('input', st.info.label + ' · ' + (st.info.raw ? 'raw' : 'proc') + ' ec=' + ec + ' ' + (st.info.rate || '?') + 'Hz');
    } catch (e) { }
  }
  function emit() { if (st.onState) { try { st.onState(); } catch (e) { } } }
  function alertApp(kind) { if (st.onAlert) { try { st.onAlert(kind); } catch (e) { } } }
  function errText(e) {
    var n = (e && e.name) || '';
    if (e && e._timeout) return '마이크 허용을 기다리다 시작하지 못했습니다. 화면에 뜬 마이크 허용 창을 확인하세요.';
    if (e && e._hidden) return '화면이 꺼져 있어 마이크를 열지 않았습니다. 앱 화면을 켠 뒤 다시 눌러 주세요.';
    if (n === 'NotAllowedError' || n === 'SecurityError') return '마이크 권한이 꺼져 있습니다. 주소창의 자물쇠(또는 설정)에서 마이크를 허용하세요.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '마이크를 찾지 못했습니다. 마이크 연결을 확인하세요.';
    if (n === 'NotReadableError') return '다른 앱이 마이크를 쓰고 있습니다. 통화·녹음 앱을 닫고 다시 켜세요.';
    return '녹음을 시작하지 못했습니다' + (e && e.message ? ' (' + e.message + ')' : '');
  }
  function makeRecorder(stream, mime) {
    var opt = { audioBitsPerSecond: 48000 };
    if (mime == null) mime = st.mime;
    if (mime) opt.mimeType = mime;
    try { return new MediaRecorder(stream, opt); } catch (e) { return new MediaRecorder(stream); }
  }
  function trackDead() {
    var t = st.stream && st.stream.getAudioTracks ? st.stream.getAudioTracks()[0] : null;
    return !t || t.readyState === 'ended';
  }
  // 소리가 들어올 수 없는 상태인가(입력이 없거나 끝났거나 꺼짐)
  function capDown() { var t = trackOf(st.stream); return !t || t.readyState === 'ended' || t.muted === true; }
  // 녹음이 실제로 흐르고 있는가
  function flowOk() { var r = st.rec; return !capDown() && !!r && !r._dead && r.state === 'recording' && !r._stopAt; }

  // ---- 소리 크기 재기(녹음 내용은 건드리지 않고 옆에서 듣기만 한다) ----
  function meterOff() {
    clearInterval(st.lvT); st.lvT = null;
    try { if (st.src) st.src.disconnect(); } catch (e) { }
    st.src = null; st.an = null; st.lv = 0; st.silent = false;
    st.mStream = null; st.mCt = null; st.pollAt = 0; st.pk = 0; st.pdb = -100; st.clipQ = []; st.deadMs = 0; st.deadOn = false; st.noSpMs = 0; st.noSpOn = false; st.judgeAt = 0;
  }
  // 소리 재기·알림음에 쓰는 AudioContext 는 하나만 만들어 계속 쓴다(닫혔으면 새로 만든다)
  function acOpen(AC) {
    if (st.ac && st.ac.state === 'closed') st.ac = null;
    if (st.ac) return st.ac;
    st.ac = new AC();
    try { st.ac.onstatechange = function () { try { wake(); } catch (e) { } }; } catch (e) { }
    return st.ac;
  }
  // 재던 값은 그대로 두고 재는 연결만 새로 맺는다
  function remeter() {
    var k = ['lastSound', 'speechAt', 'clipQ', 'deadMs', 'noSpMs', 'noSpOn', 'silent'], v = {}, m = st.mStream;
    k.forEach(function (x) { v[x] = st[x]; });
    meterOn(m);
    if (st.an) k.forEach(function (x) { st[x] = v[x]; });
  }
  function meterOn(stream) {
    meterOff();
    var AC = g.AudioContext || g.webkitAudioContext;
    if (!AC || !stream) return;
    try {
      acOpen(AC);
      if (st.ac.state === 'suspended' && st.ac.resume) { var p = st.ac.resume(); if (p && p.catch) p.catch(function () { }); }
      st.src = st.ac.createMediaStreamSource(stream);
      st.an = st.ac.createAnalyser();
      // 0.25초마다 재도 빈틈이 없도록 넉넉한 길이(48kHz 에서 0.34초)로 듣는다. 안 되는 폰은 예전 길이로.
      try { st.an.fftSize = 16384; } catch (e) { try { st.an.fftSize = 2048; } catch (e2) { } }
      st.src.connect(st.an);   // 스피커로는 내보내지 않는다(울림 방지)
      st.buf = new Uint8Array(st.an.fftSize);
      st.fbuf = st.an.getFloatTimeDomainData && typeof Float32Array !== 'undefined' ? new Float32Array(st.an.fftSize) : null;
      st.lastSound = st.lastTick = Date.now(); st.silent = false; st.lv = 0;
      st.mStream = stream; st.sigPk = -1; st.sigRms = -1; st.speechAt = 0;
      try { st.mCt = typeof st.ac.currentTime === 'number' ? st.ac.currentTime : null; } catch (e) { st.mCt = null; }
      st.lvT = setInterval(sample, POLL_MS);
    } catch (e) { meterOff(); }
  }
  // 소리 재기가 멈춰 있으면 다시 깨운다. 아이폰은 통화가 오면 'interrupted', 화면을 오래 끄면 'suspended' 로 둔다.
  function wake() {
    if (!st.ac || st.ac.state === 'running' || st.ac.state === 'closed') return;
    var now = Date.now();
    if (now - (st.wakeAt || 0) < 2000) return;
    st.wakeAt = now;
    try { var p = st.ac.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
  }
  // 지난번 잰 뒤로 새로 들어온 소리만 읽는다. 새로 들어온 것이 없으면 null(0 으로 치지 않는다).
  function poll() {
    var ac = st.ac, an = st.an, len, n = Infinity, ct = ac.currentTime, sr = ac.sampleRate || 48000, p;
    if (typeof ct === 'number' && !isNaN(ct)) {
      if (st.mCt == null) { st.mCt = ct; return null; }
      n = Math.round((ct - st.mCt) * sr); st.mCt = ct;
      if (!(n > 0)) return null;
    }
    if (st.fbuf) {
      an.getFloatTimeDomainData(st.fbuf); len = st.fbuf.length;
      p = pollOf(st.fbuf, len - Math.min(n, len), false);
      // 0 이 아닌데 지난번과 한 치도 다르지 않으면 같은 조각을 또 읽은 것이다
      if (p.pk > 0 && p.pk === st.sigPk && p.rms === st.sigRms) return null;
      st.sigPk = p.pk; st.sigRms = p.rms;
      return p;
    }
    an.getByteTimeDomainData(st.buf); len = st.buf.length;
    return pollOf(st.buf, len - Math.min(n, len), true);
  }
  function sample() {
    var now = Date.now();
    if (st.ac && st.ac.state !== 'running') {
      wake();
      if (st.on) {
        if (!st.stopAt) st.stopAt = now;
        // 20초 넘게 소리 크기를 못 재면 한 번 알린다(화면을 한 번 누르면 다시 깨어남)
        if (now - st.stopAt > 20000 && !st.meterWarned) { st.meterWarned = true; alertApp('meter'); }
      }
    } else { st.stopAt = 0; if (st.meterWarned) { st.meterWarned = false; emit(); } }
    if (!st.an || !st.ac || st.ac.state !== 'running') { st.lastSound = st.lastTick = now; st.mCt = null; return; }
    if (now - st.lastTick > 5000) st.lastSound = now;   // 화면이 꺼져 재지 못한 동안은 무음으로 세지 않는다
    st.lastTick = now;
    var p = null, pk;
    try { p = poll(); } catch (e) { return; }
    if (!p) return;
    pk = p.pk;
    st.pk = pk; st.pdb = db(pk); st.lv = lvl(st.pdb); st.pollAt = now;
    if (pk >= (st.fbuf ? 0.003 : 0.008)) {
      st.lastSound = now;
      if (st.silent) { st.silent = false; alertApp('sound'); emit(); }
    } else if (st.on && !st.silent && now - st.lastSound > SILENT_MS) { st.silent = true; alertApp('silent'); emit(); }
    try { judge(p, now); } catch (e) { }
  }
  function clipCount(now) { var c = 0, i; for (i = 0; i < st.clipQ.length; i++) { if (now - st.clipQ[i] <= 2000) c++; } return c; }
  // 구간 통계에 더하고, 무입력·깨짐·말소리 없음을 가린다. 알림은 화면이 보이고 입력이 켜져 있을 때 새로 잰 값으로만 낸다.
  function judge(p, now) {
    if (st.on && st.sg) segAdd(st.sg, p);
    if (st.tsg) segAdd(st.tsg, p);
    var sp = p.rms >= SPEECH_RMS, t = trackOf(st.mStream), dt, i;
    if (sp) st.speechAt = now;
    if (p.clip > 0) st.clipQ.push(now);
    for (i = 0; i < st.clipQ.length && now - st.clipQ[i] > 2000; i++) { }
    if (i) st.clipQ.splice(0, i);
    if (hidden() || !t || t.muted === true || t.readyState === 'ended') { st.judgeAt = 0; return; }
    dt = st.judgeAt ? Math.min(1000, Math.max(0, now - st.judgeAt)) : POLL_MS;
    st.judgeAt = now;
    // 무입력: 화면이 보이고 입력이 켜진 채로 10초 동안 -70dBFS 아래(숫자가 거친 예전 방식으로 잴 때는 가리지 않는다)
    if (st.fbuf && st.pdb < DEAD_DB) st.deadMs += dt;
    else {
      st.deadMs = 0; st.deadFix = false;
      if (st.deadOn) { st.deadOn = false; st.noSpMs = 0; st.noSpOn = false; if (st.on) { alertApp('sound'); emit(); } }   // 송신기를 껐다 켠 것일 수 있다: 말소리 없음도 처음부터 센다
    }
    // 완전한 0 만 이어지면 소리 재는 쪽이 끊겼을 수도 있다: 알리기 전에 재는 연결을 한 번 새로 맺어 본다
    if (p.pk === 0 && st.deadMs >= ZERO_MS && st.deadMs < DEAD_MS && !st.deadFix) { st.deadFix = true; remeter(); return; }
    if (st.deadMs >= DEAD_MS && !st.deadOn) {
      st.deadOn = true;
      if (st.on) { st.spWant = true; logAdd('dead', db1(st.pk) + 'dB'); alertApp('dead'); emit(); }
    }
    if (sp) {
      st.noSpMs = 0; st.noSpOn = false;
      if (st.spWant && st.on) { st.spWant = false; alertApp('speech'); emit(); }
    } else {
      if (!st.deadOn) st.noSpMs += dt;   // 소리가 아예 없는 것(dead)이 먼저다: 그 경고를 “말소리가 없습니다”로 바꾸지 않는다
      if (st.noSpMs >= NOSPEECH_MS && !st.noSpOn) {
        st.noSpOn = true;
        if (st.on) { st.spWant = true; logAdd('nospeech', ''); alertApp('nospeech'); emit(); }
      }
    }
    if (st.on && clipCount(now) >= 3 && (!st.clipAt || now - st.clipAt >= CLIP_GAP_MS)) { st.clipAt = now; logAdd('clip', ''); alertApp('clip'); emit(); }
  }

  // ---- 녹음 공백 셈 ----
  function flagsNow(now) {
    var t = trackOf(st.stream), r = st.rec;
    return { t: now, muted: !!(t && t.muted === true), ended: !t || t.readyState === 'ended', down: !(r && !r._dead && r.state === 'recording' && !r._stopAt), hidden: hidden() };
  }
  // 소리를 받지 못한 때를 [부터, 까지]로도 적는다. 이어진 것은 하나로 합치고, 구간이 바뀌는 틈(1초 미만)은 남기지 않는다
  function wide(x) { return x[1] - x[0] >= 1000; }
  function holeAdd(from, to) {
    var l = [];
    st.holes.concat([[from, to]]).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) {   // 빈 구간은 다 지난 뒤에 알게 되어 차례가 바뀔 수 있다
      var z = l[l.length - 1];
      if (z && x[0] - z[1] < 3000) { z[1] = Math.max(z[1], x[1]); return; }
      if (z && !wide(z)) l.pop();
      l.push(x);
    });
    st.holes = l.slice(-100);
  }
  function acct(now) {
    now = now || Date.now();
    var cur = flagsNow(now), a = st.ga, dt;
    if (a) {
      dt = cur.t - a.t;
      if (dt > 0) {
        if (gapStep(a, cur)) { st.gap += dt; holeAdd(a.t, cur.t); }
        if (st.sg) { if (a.muted) st.sg.mutedMs += dt; if (a.hidden) st.sg.hiddenMs += dt; }
      }
    }
    st.ga = cur;
  }

  // ---- 끊겼을 때 되살리기 ----
  function newRc() { return { tries: 0, fails: 0, timer: null, lastTry: 0, since: 0, need: false, gest: false, soft: false, want: false, told: false, okAt: 0 }; }
  st.rc = newRc();
  function needTapNow() { return !!(st.on && st.rc.since && (st.rc.fails >= 2 || st.rc.gest)); }
  function needCheck() {
    if (needTapNow() && !st.rc.need) { st.rc.need = true; logAdd('needtap', 'fails=' + st.rc.fails); alertApp('needtap'); emit(); }
  }
  function arm(ms) { clearTimeout(st.rc.timer); st.rc.timer = setTimeout(retry, ms); }
  // 녹음이 다시 흐르면 되살리기를 끝내고 알린다
  function flow(now, quiet) {
    if (!st.rc.since && !st.rc.timer) return;
    if (!flowOk()) return;
    clearTimeout(st.rc.timer); st.rc.timer = null;
    var had = st.rc.since;
    quiet = quiet || st.rc.told; st.rc.told = false;
    st.rc.since = 0; st.rc.soft = false; st.rc.need = false; st.rc.gest = false; st.rc.want = false; st.rc.okAt = now || Date.now();
    if (had && st.deadOn) { st.deadOn = false; st.deadMs = 0; }   // 이어졌다고 알리면 화면의 무음 경고가 지워진다: 그래도 소리가 없으면 다시 알리게 처음부터 잰다
    if (had && !quiet) { alertApp('micback'); emit(); }
    if (!st.extDone && !st.pref.id && !st.pref.label) autoExt();
  }
  // 마이크가 중간에 끊겼을 때(수신기 빠짐, 블루투스 끊김, 전화, 다른 앱) 다시 잡는다.
  // 화면이 보이지 않을 때는 잡지 않고 표시만 해 둔다. 실패하면 2초·5초·10초·20초, 그 뒤 30초마다 수업이 끝날 때까지 다시 해 본다.
  function recover(why, force) {
    if (!st.on) return;
    var now = Date.now();
    if (!force && !capDown()) { flow(now); return; }
    if (!st.rc.since) st.rc.since = now;
    if (st.reacq || st.rc.timer) return;
    if (hidden()) { st.rc.want = true; return; }
    var wait = st.rc.tries ? backoff(st.rc.tries) - (now - st.rc.lastTry) : 0;
    if (wait > 0) { arm(wait); return; }
    reacquire({ recov: true });
  }
  function retry() {
    st.rc.timer = null;
    if (!st.on) return;
    try {
      var now = Date.now();
      if (flowOk()) { flow(now); return; }
      if (st.visT) return;   // 화면이 막 다시 보였다: afterVisible 이 이어서 한다
      if (st.rc.soft) {
        // 지난번에 마이크는 잡혔는데 소리가 흐르지 않았다: 실패로 센다
        st.rc.soft = false; st.rc.fails++; logAdd('reacq-fail', 'no-audio'); needCheck();
      }
      if (st.reacq) return;
      if (hidden()) { st.rc.want = true; return; }
      // 허용 창이 떠 있는 듯하면(답 없는 요청이 남아 있음) 요청을 더 쌓지 않고 기다린다
      if (st.hang > 0 && now - st.hangAt < 60000) { arm(5000); return; }
      reacquire({ recov: true });
    } catch (e) { try { arm(BACKOFF_MAX); } catch (e2) { } }
  }
  // 다시 잡기에 실패했고 쓰던 마이크도 죽어 있다
  function reFail(e) {
    st.rc.fails++; st.rc.soft = false;
    if (!st.rc.since) st.rc.since = Date.now();
    if (!st.rc.tries) { st.rc.tries = 1; st.rc.lastTry = Date.now(); }
    logAdd('reacq-fail', (e && e.name) || 'Error');
    if (denied(e) || (e && e._timeout)) st.rc.gest = true;   // 폰이 화면을 누르기를 기다리고 있을 수 있다
    needCheck();
    arm(backoff(st.rc.tries));
    emit();
  }
  function watch(stream) {
    var t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    if (!t) return;
    t.onended = function () {
      if (!st.on || st.stream !== stream) return;
      try { acct(); logAdd('ended', ''); } catch (e) { }
      if (st.visT) return;   // 화면이 막 다시 보였다: 잠깐 뒤(afterVisible)에 한꺼번에 본다
      recover('ended');
    };
    // 통화 같은 일로 입력이 꺼짐(mute) 상태가 되면, 화면이 보이는 채로 3초 뒤에도 그대로일 때 마이크를 다시 잡는다
    t.onmute = function () {
      if (!st.on || st.stream !== stream) return;
      try { acct(); logAdd('mute', ''); } catch (e) { }
      st.mutedAt = Date.now();
      clearTimeout(st.muteT);
      st.muteT = setTimeout(function () { if (st.on && st.stream === stream && t.muted) tick(); }, MUTE_MS + 100);
    };
    t.onunmute = function () {
      clearTimeout(st.muteT);
      if (!st.on || st.stream !== stream) return;
      try { acct(); logAdd('unmute', ''); } catch (e) { }
      st.mutedAt = 0;
      try { flow(Date.now()); } catch (e) { }
    };
    try { st.mutedAt = t.muted === true ? Date.now() : 0; } catch (e) { }
  }
  // 녹음기를 멈춘다. 끝났다는 신호(onstop)가 3초 안에 없으면 기다리지 않고 다음 구간으로 넘어간다.
  function stopRec(r) {
    if (!r || r._stopAt) return;
    r._stopAt = Date.now();
    try { acct(r._stopAt); } catch (e) { }
    try { r._wd = setTimeout(function () { try { if (r._late) r._late(); } catch (e) { } }, STOP_WD_MS); } catch (e) { }
    r.stop();
  }
  function segment() {
    if (!st.on || !st.stream || st.reacq) return;
    // 녹음기는 한 번에 하나만 돌린다(돌고 있거나 마무리 중이면 새로 만들지 않는다)
    if (st.rec && !st.rec._dead && (st.rec.state !== 'inactive' || st.rec._stopAt)) return;
    if (trackDead()) { recover('ended'); return; }
    var chunks = [], r, sg = null, adv = false, fin = false, prev = st.rec;
    try { r = makeRecorder(st.stream); } catch (e) { recover(e, true); return; }
    st.rec = r;
    // 이 구간을 받을 곳은 지금 정해 둔다: 늦게 끝난 구간이 그사이 새로 시작한 다른 수업으로 들어가지 않게
    r._cb = st.onBlob; r._run = st.runId;
    // 앞 녹음기가 저절로 멈췄는데 아직 끝났다는 신호가 없으면 받은 만큼은 나중에 넘긴다
    try { if (prev && !prev._dead && prev._late) prev._late(); } catch (e) { }
    r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
    function advance() { if (adv) return; adv = true; if (st.on && st.rec === r) segment(); }
    function finish() {
      if (fin) return; fin = true; r._dead = true;
      clearTimeout(r._wd); clearTimeout(r._wd2);
      var blob = new Blob(chunks, { type: (r.mimeType || st.mime || 'audio/webm').split(';')[0] }), info = null;
      try { info = segOut(sg, sg ? (r._stopAt || Date.now()) - sg.at : 0); } catch (e) { info = null; }
      // 녹음을 켜자마자 입력을 바꾸느라 끊긴 첫 구간은 세지 않는다(다음 구간이 다시 짧은 첫 구간이 된다)
      try { if (cutShort(blob, info, r) && st.segN === 1 && st.rec === r) st.segN = 0; } catch (e) { }
      try { advance(); } catch (e) { }   // 다음 구간을 못 열어도 이 구간은 넘긴다(다음 구간은 tick 이 다시 연다)
      handle(blob, info, r);
      if (r._done) r._done();
    }
    r.onstop = finish;
    // 멈췄는데 onstop 이 오지 않을 때: 다음 구간부터 시작하고, 이 구간은 조금 더 기다렸다가 받은 만큼만 넘긴다
    r._late = function () {
      if (fin) return;
      r._dead = true; logAdd('wd', 'onstop');
      advance();
      try { r._wd2 = setTimeout(finish, STOP_LATE_MS); } catch (e) { finish(); }
    };
    r.onerror = function () { try { if (r.state !== 'inactive') stopRec(r); } catch (e) { } };
    try { r.start(); } catch (e) { st.rec = null; recover(e, true); return; }
    clearTimeout(st.timer);
    // 첫 구간은 짧게(기본 30초) 끊어, 녹음을 켠 뒤 받아쓰기가 되는지 바로 확인할 수 있게 한다
    var ms = st.firstMs && !st.segN ? Math.min(st.firstMs, st.segMs) : st.segMs;
    st.segN = (st.segN || 0) + 1; st.segAt = Date.now(); st.segLen = ms;
    try { sg = st.sg = segNew(st.segAt); sg.label = st.lab || ''; sg.raw = st.info ? !!st.info.raw : rawPref(); } catch (e) { }
    st.timer = setTimeout(function () { try { if (r.state !== 'inactive') stopRec(r); } catch (e) { } }, ms);
    try { acct(st.segAt); flow(st.segAt); } catch (e) { }
  }
  // 입력을 바꾸느라 끊긴 아주 짧은 조각인가(받아쓸 말이 없고, 첫 구간이면 "알아들은 말이 없다"는 헛경고만 낸다)
  function cutShort(blob, info, r) { return !!(r && r._cut && ((info && info.ms < CUT_MIN_MS) || ((!blob || blob.size <= 2000) && lostMs(info) <= EMPTY_MS))); }
  // 비어 나온 구간에서 놓친 시간(입력이 꺼져 있던 동안은 이미 공백으로 셌으므로 뺀다)
  function lostMs(info) { return info ? Math.max(0, info.ms - (info.mutedMs || 0)) : 0; }
  function handle(blob, info, r) {
    var mine = !r || r._run === st.runId, cb = r ? r._cb : st.onBlob;
    try { if (mine) logAdd('seg', (info ? info.ms : 0) + 'ms ' + (blob ? blob.size : 0) + 'B ' + (info && info.metered ? 'pk' + db1(info.peak) + 'dB act' + Math.round(info.act * 100) + '%' : 'unmetered')); } catch (e) { }
    if (cutShort(blob, info, r)) return;   // 빈 구간으로도 세지 않는다
    if (!blob || blob.size <= 2000) {
      if (!mine) return;
      var lost = lostMs(info);
      if (lost > EMPTY_MS) { st.gap += lost; if (info.at) holeAdd(info.at, info.at + info.ms); } else lost = 0;
      st.tiny++;
      // 비어 나온 구간이 있으면 마이크를 다시 잡는다(일부 폰에서 화면이 꺼졌다 켜진 뒤 생기는 현상). 아주 짧은 조각이면 연달아 나올 때만.
      if (st.on && (lost || st.tiny >= 2)) {
        if (!(r && r._cut)) reacquire();   // 다시 잡느라 끊긴 구간이면 이미 새로 잡았다
        if (lost) { alertApp('lostseg'); emit(); }
      }
      return;
    }
    if (mine) st.tiny = 0;
    if (cb) { try { cb(blob, info); } catch (e) { } }
  }
  // opt.id: 이 기기로 잡는다(자동으로 바깥 마이크로 넘어갈 때). opt.recov: 끊겨서 되살리는 중. opt.force: 진행 중인 다시 잡기가 있어도 새로 시작한다.
  async function reacquire(opt) {
    opt = opt || {};
    if (st.reacq && !opt.force) return;
    if (!opt.force && !opt.recov && st.rc.timer) return;   // 되살리기가 기다리는 중이면 그 차례에 맡긴다
    var down = capDown(), isRecov = !!opt.recov || down, now = Date.now();
    // 화면이 보이지 않을 때는 마이크를 요청하지 않는다: 다시 보일 때 한다
    if (hidden()) { if (isRecov) st.rc.want = true; else st.wantRe = true; return; }
    var gen = ++st.reGen;
    st.tiny = 0; st.reacq = true; st.reacqAt = now;
    if (isRecov) { st.rc.tries++; st.rc.lastTry = now; if (!st.rc.since) st.rc.since = now; clearTimeout(st.rc.timer); st.rc.timer = null; }
    var ns = null, fail = null, wasFell = st.fell, wasMiss = st.miss, wasLab = st.lab, mb = false, got = {};
    try { ns = opt.id ? await gum(opt.id, true) : await getStream(true, got); } catch (e) { fail = e; }
    if (gen !== st.reGen) { if (ns) stopTracks(ns); return; }   // 그사이 새로 시작한 다시 잡기(또는 녹음 끄기)에 밀렸다
    st.reacq = false;
    if (!st.on) { if (ns) ns.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } }); return; }   // 그사이 녹음을 끈 경우
    if (!ns) {
      // 새로 잡지 못했다. 쓰던 마이크가 살아 있으면 그대로 계속, 죽었으면 간격을 두고 다시 해 본다.
      if (fail && fail._hidden) {
        if (isRecov) { st.rc.tries = Math.max(0, st.rc.tries - 1); st.rc.want = true; } else st.wantRe = true;
        return;
      }
      if (capDown()) { reFail(fail); return; }
      if (!st.rec || st.rec._dead || (st.rec.state === 'inactive' && !st.rec._stopAt)) segment();
      return;
    }
    var old = st.stream; st.stream = ns; took(got); st.wantRe = false; watch(ns); st.err = '';
    st.lab = labelOf(ns);
    noteInput(ns);
    meterOn(ns);
    var active = st.rec && !st.rec._dead && st.rec.state !== 'inactive';
    if (active) {
      // 멈추면 onstop 에서 새 마이크로 다음 구간이 시작된다
      st.rec._cut = true;
      try { stopRec(st.rec); } catch (e) { st.rec._dead = true; active = false; }
    }
    // 옛 마이크로 '말로 기록'을 받던 중이면 마이크를 끄기 전에 그 녹음을 먼저 마친다(사파리 계열은 마이크가 꺼진 뒤에 멈추면 그때까지의 말이 비어 온다)
    try { if (Rec.clip && Rec.clip.stream === old && old !== ns && Rec.clip.r.state === 'recording') Rec.clip.r.stop(); } catch (e) { }
    if (old && old !== ns) old.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } });
    if (!active) segment();
    logAdd('reacq-ok', st.lab);
    // 입력이 바뀌었으면 알린다: 고른 마이크를 놓쳤다 / 되찾았다 / (고르지 않은 경우) 다른 마이크로 넘어갔다
    if (st.fell && !wasFell) alertApp('fell');
    else if (st.miss && !st.fell && (!wasMiss || wasFell || wasLab !== st.lab)) alertApp('other');
    else if (!st.miss && wasMiss) { alertApp('micback'); mb = true; }
    else if (!opt.ext && !st.fell && wasLab && st.lab && wasLab !== st.lab && !st.pref.id && !st.pref.label) alertApp(st.extLab && st.lab === st.extLab ? 'extmic' : 'changed');
    if (isRecov) {
      // 마이크는 잡혔다. 소리가 실제로 흐르는지는 조금 뒤에 다시 본다(그대로면 실패로 세고 또 잡는다).
      try { st.rc.soft = true; arm(backoff(Math.max(1, st.rc.tries))); st.rc.told = mb; flow(Date.now()); } catch (e) { }
    }
    emit();
    if (!opt.ext && !st.extDone && !st.pref.id && !st.pref.label) autoExt();
  }
  // "자동"일 때: 바깥 마이크(무선·USB)가 하나 보이는데 폰이 다른 마이크를 줬으면 그 마이크로 한 번 넘어간다(녹음 한 번에 한 번만).
  async function autoExt() {
    try {
      if (!st.on || st.extDone || st.extBusy || st.pref.id || st.pref.label || st.reacq || st.rc.timer || hidden() || capDown()) return;
      st.extBusy = true;
      var run = st.runId, l, c;
      try { l = await inputs(); } finally { st.extBusy = false; }
      if (!st.on || run !== st.runId || st.extDone || st.pref.id || st.pref.label) return;
      c = extCands(l, isIOS());
      if (c.length !== 1) return;
      st.extDone = true;
      if (c[0].label === st.lab) { st.extId = c[0].deviceId; st.extLab = st.lab; return; }
      await toExt(c[0]);
    } catch (e) { st.extBusy = false; }
  }
  // 그 바깥 마이크로 넘어간다(못 잡으면 지금 마이크로 계속 녹음한다)
  async function toExt(d) {
    var run = st.runId, before = st.lab;
    await reacquire({ id: d.deviceId, ext: true });
    if (st.on && run === st.runId && st.lab && st.lab !== before && st.lab === d.label) {
      st.extId = d.deviceId; st.extLab = d.label;
      logAdd('extmic', st.lab);
      alertApp('extmic'); emit();
    }
  }
  // 2초마다(그리고 화면·입력 상태가 바뀔 때) 녹음이 살아 있는지 본다
  function tick() {
    if (!st.on) return;
    var now = Date.now(), t, r;
    try { onVis(); } catch (e) { }   // 화면 상태가 바뀐 것을 알림 없이 놓쳤을 때를 위해
    try { acct(now); } catch (e) { }
    try {
      if (st.reacq && now - st.reacqAt > REACQ_MAX_MS) {
        // 다시 잡기가 걸려 있다: 풀고, 늦게 오는 결과는 버린다
        st.reacq = false; st.reGen++;
        if (capDown()) reFail({ name: 'StuckError', _timeout: true }); else logAdd('reacq-fail', 'stuck');
      }
      t = trackOf(st.stream);
      if (!t || t.readyState === 'ended') { if (!st.visT) recover('ended'); }
      else if (t.muted === true) {
        if (!st.mutedAt) st.mutedAt = now;
        if (!st.visT && !hidden() && now - Math.max(st.mutedAt, st.visAt) > MUTE_MS) recover('muted');
      } else {
        st.mutedAt = 0;
        if (!st.reacq) {
          r = st.rec;
          if (!r || r._dead || (r.state === 'inactive' && !r._stopAt)) segment();
          else if (r.state === 'paused') { try { r.resume(); } catch (e) { } }
          else if (r.state === 'recording' && !r._stopAt && st.segAt && now - st.segAt > st.segLen + SEG_SLACK_MS) { try { stopRec(r); } catch (e) { } }
        }
      }
      if (st.ac && st.ac.state !== 'running') wake();
      flow(now);
      if (st.miss && now >= st.seekAt && !hidden() && !st.reacq && !st.rc.timer && !st.visT) seek(now);
      if (!st.rc.since && !st.rc.timer && st.rc.tries && st.rc.okAt && now - st.rc.okAt > 10000) { st.rc.tries = 0; st.rc.fails = 0; }
      needCheck();
    } catch (e) { }
  }
  // 화면이 다시 보이고 1.5초 뒤: 입력이 스스로 돌아오지 않았으면 다시 잡는다
  function afterVisible() {
    st.visT = null;
    if (!st.on || hidden()) return;
    try {
      if (capDown()) {
        if (!st.rc.since) st.rc.since = Date.now();
        if (!st.reacq) { clearTimeout(st.rc.timer); st.rc.timer = null; reacquire({ recov: true }); }
      } else if (st.wantRe) { st.wantRe = false; st.rc.want = false; reacquire(); }
      else { st.rc.want = false; tick(); }
    } catch (e) { }
  }
  // 화면이 꺼지는 순간: 돌던 구간을 평소 길로 끊어 넘긴다. 폰이 곧 앱을 닫아도 여기까지는 저장소에 남는다.
  // 다음 구간은 onstop 에서 같은 마이크로 이어진다(마이크를 새로 요청하지 않고, 말로 기록하던 녹음기는 건드리지 않는다).
  function hideCut(now) {
    try {
      var r = st.rec;
      if (st.reacq || !r || r._dead || r._stopAt || r.state !== 'recording') return;
      if (now - st.segAt <= HIDE_MIN_MS || (st.cutAt && now - st.cutAt < HIDE_GAP_MS)) return;
      st.cutAt = now;
      stopRec(r);
    } catch (e) { }
  }
  function onVis() {
    try {
      var h = hidden(), now = Date.now();
      if (h === st.hid) { if (!h && st.on) { st.wakeAt = 0; wake(); } return; }
      if (st.on) { try { acct(now); } catch (e) { } }
      st.hid = h;
      if (h) {
        st.hidAt = now; clearTimeout(st.visT); st.visT = null;
        if (st.on) { logAdd('hidden', ''); hideCut(now); }
      } else {
        st.visAt = now;
        if (st.on) {
          logAdd('visible', Math.round((now - (st.hidAt || now)) / 1000) + 's');
          clearTimeout(st.visT); st.visT = setTimeout(afterVisible, VIS_MS);
          st.wakeAt = 0; wake();
        }
      }
    } catch (e) { }
  }
  // 고른 마이크가 없어 다른 마이크로 받는 동안, 그 마이크(또는 하나뿐인 다른 바깥 마이크)가 목록에 나타나면 넘어간다. 꽂았다는 신호를 주지 않는 폰이 있어 직접 살핀다.
  // 목록에는 있는데 열리지 않는 마이크면 잡아 볼 때마다 구간이 끊기므로, 그럴 때는 1분, 4분, 5분으로 사이를 벌린다.
  async function seek(now) {
    var run = st.runId, l;
    st.seekAt = now + Math.min(300000, SEEK_MS * Math.pow(4, st.seekN));
    l = await inputs();
    if (!st.on || run !== st.runId || !st.miss || st.reacq || st.rc.timer || hidden() || capDown()) return;
    insAdd(insOf(l));
    if (!l.some(isPref) && !(st.fell && stand(l))) return;
    st.seekN++; st.seekAt = Date.now() + Math.min(300000, SEEK_MS * Math.pow(4, st.seekN));
    logAdd('seek', st.ins[1]); reacquire();
  }
  // 수신기를 꽂거나 뺐을 때
  async function onDevChange() {
    if (st.onDevices) { try { st.onDevices(); } catch (e) { } }
    if (!st.on) return;
    try {
      if (trackDead()) { if (!st.visT) recover('ended'); return; }
      if (st.miss) {
        var l = await inputs();
        insAdd(insOf(l));
        if (l.some(isPref) || (st.fell && stand(l))) reacquire();
        return;
      }
      if (st.pref.id || st.pref.label) return;
      if (!st.extDone) { autoExt(); return; }
      // "자동"으로 쓰던 바깥 마이크가 빠져 폰 마이크로 내려갔다가 다시 꽂힌 경우: 그 마이크로 돌아간다(10초에 한 번까지만)
      if (st.extLab && st.lab !== st.extLab) {
        var wait = st.extTry + 10000 - Date.now(), run = st.runId, hit;
        if (wait > 0) { clearTimeout(st.devT); st.devT = setTimeout(onDevChange, wait); return; }
        hit = (await inputs()).filter(function (d) { return d.label === st.extLab; })[0];
        if (!hit || !st.on || run !== st.runId || st.pref.id || st.pref.label) return;
        st.extId = hit.deviceId;   // 다시 꽂으면 식별값이 바뀔 수 있다
        if (hidden()) { st.wantRe = true; return; }
        if (st.reacq || st.rc.timer || capDown()) return;   // 되살리는 중이면 그쪽이 이 마이크부터 잡는다
        st.extTry = Date.now(); await toExt(hit);
      }
    } catch (e) { }
  }
  try {
    if (g.document && g.document.addEventListener) {
      ['touchend', 'pointerup', 'keydown'].forEach(function (ev) { g.document.addEventListener(ev, function () { st.wakeAt = 0; wake(); }, true); });
      g.document.addEventListener('visibilitychange', onVis);
    }
  } catch (e) { }
  try {
    if (g.addEventListener) {
      ['pageshow', 'focus'].forEach(function (ev) { g.addEventListener(ev, function () { onVis(); try { if (st.on && !hidden()) tick(); } catch (e) { } }); });
    }
  } catch (e) { }
  try {
    if (g.navigator && navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', function () { clearTimeout(st.devT); st.devT = setTimeout(onDevChange, 800); });
    }
  } catch (e) { }

  // 화면이 보일 때까지 기다린다(최대 ms)
  function seen(ms) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function look() { if (!hidden() || st.stopReq || Date.now() - t0 >= ms) res(); else setTimeout(look, 200); })();
    });
  }
  async function start1(o) {
    o = o || {};
    st.err = '';
    if (!supported()) { st.err = '이 브라우저는 녹음을 지원하지 않습니다. 크롬이나 사파리에서 열어 주세요.'; emit(); return false; }
    Rec.probeStop(); holdOff();
    try { if (st.testEnd) st.testEnd(); } catch (e) { }   // 시험 녹음이 돌고 있으면 끝낸다
    var got = {}, ns = null;
    // 화면이 보이지 않을 때는 마이크를 요청하지 않는다: 잠깐 기다려 보고 그대로면 시작하지 못했다고 알린다
    if (hidden() && userActive() !== true) await seen(GUM_MS);
    try { ns = await getStream(userActive() !== true, got); } catch (e) { st.err = errText(e); emit(); return false; }
    if (st.stopReq) { stopTracks(ns); emit(); return false; }   // 마이크를 여는 사이에 녹음 끄기가 불렸다
    st.stream = ns; st.ins = null; took(got);
    // 2.0.0: 이번 녹음의 기록·공백·되살리기 상태를 새로 시작한다
    try {
      st.runId++; st.reGen++; st.log = []; st.holes = []; st.gap = 0; st.ga = null; st.sg = null; st.rec = null;
      clearTimeout(st.rc.timer); st.rc = newRc();
      st.wantRe = false; st.extDone = false; st.extBusy = false; st.extId = ''; st.extLab = ''; st.extTry = 0; st.seekAt = Date.now() + 4000; st.seekN = 0; st.stopAt = 0; st.meterWarned = false; st.spWant = true; st.clipAt = 0; st.deadFix = false; st.cutAt = 0;
      st.hid = hidden();
    } catch (e) { }
    watch(st.stream);
    st.lab = labelOf(st.stream);
    st.mime = pickMime();
    st.segMs = Math.max(10000, Math.min(300000, (o.segSec || 180) * 1000));
    st.onBlob = o.onBlob || null; st.onState = o.onState || null; st.onAlert = o.onAlert || null;
    st.firstMs = o.firstSec === 0 ? 0 : Math.max(10000, Math.min(st.segMs, (o.firstSec || 30) * 1000)); st.segN = 0; st.segAt = 0; st.segLen = 0;
    st.on = true; st.tiny = 0; st.reacq = false; st.lastRe = 0; st.startedAt = Date.now();
    logAdd('start', 'seg ' + Math.round(st.segMs / 1000) + 's first ' + Math.round((st.firstMs || 0) / 1000) + 's');
    noteInput(st.stream);
    meterOn(st.stream);
    segment();
    try { clearInterval(st.hT); st.hT = setInterval(tick, TICK_MS); } catch (e) { }
    if (st.miss) alertApp(st.fell ? 'fell' : 'other');
    emit();
    autoExt();
    return st.on;
  }

  var Rec = NG.Rec = {
    supported: supported,
    isOn: function () { return st.on; },
    error: function () { return st.err; },
    startedAt: function () { return st.startedAt; },
    // 지금 녹음 중인 구간: 시작 시각과 길이(ms). 이 구간이 끝나면 받아쓰기로 보낸다
    segment: function () { return st.on && st.segAt ? { at: st.segAt, len: st.segLen, n: st.segN } : null; },
    // 수업 전체 녹음 시작. onBlob(blob, info): 구간이 끝날 때마다 호출. info 는 그 구간의 통계.
    start: function (o) {
      if (st.on) return Promise.resolve(true);
      if (st.startP) return st.stopReq ? st.startP.then(function () { return Rec.start(o); }) : st.startP;   // 시작이 겹쳐 불려도 마이크는 한 번만 연다
      st.stopReq = false;
      var p = start1(o).then(function (v) { st.startP = null; st.stopReq = false; return v; }, function (e) {
        // 시작 도중 예상 못 한 오류: 마이크를 연 채로 두지 않는다
        st.startP = null; st.stopReq = false; st.on = false; clearTimeout(st.timer); clearInterval(st.hT); st.hT = null;
        try { stopTracks(st.stream); } catch (e2) { }
        st.stream = null; st.rec = null; meterOff();
        st.err = errText(e); emit(); return false;
      });
      st.startP = p;
      return p;
    },
    // 녹음 끝. 마지막 구간까지 넘긴 뒤 끝난다. keep(ms)를 주면 마이크는 닫지 않고 그동안 열어 둔다(위의 holdOn). s 는 설치형 앱만 쓴다(recnative.js)
    stop: function (s, keep) {
      if (!st.on) { if (st.startP) st.stopReq = true; return Promise.resolve(); }   // 아직 시작하는 중이면 시작을 거둔다
      try { acct(); } catch (e) { }
      st.on = false; clearTimeout(st.timer);
      try {
        clearInterval(st.hT); st.hT = null; clearTimeout(st.rc.timer); st.rc.timer = null; clearTimeout(st.visT); st.visT = null; clearTimeout(st.muteT);
        st.reGen++; st.reacq = false;
        logAdd('stop', 'gap ' + Math.round(st.gap / 1000) + 's');
      } catch (e) { }
      var r = st.rec, stream = st.stream, hold = Math.max(0, Number(keep) || 0), rn = st.relN;
      if (!hold) meterOff();
      return new Promise(function (res) {
        var fin = false;
        function done() {
          if (fin) return; fin = true;
          if (st.stream === stream) st.stream = null;
          if (st.rec === r) st.rec = null;
          if (hold && rn === st.relN && !st.on && !st.startP && !deadIn(stream)) holdOn(stream, hold);
          else { stopTracks(stream); if (hold && st.mStream === stream) meterOff(); }
          emit(); res();
        }
        if (r && !r._dead) {
          // 돌고 있으면 멈추고, 이미 멈춰 마무리되는 중이면 그 구간이 넘어갈 때까지 기다린다(최대 2.5초)
          r._done = done;
          try {
            if (r.state !== 'inactive') stopRec(r);
            else if (!r._stopAt) r._wd = setTimeout(function () { try { r._late(); } catch (e) { } }, STOP_WD_MS);
          } catch (e) { done(); }
          setTimeout(done, 2500);
        }
        else done();
      });
    },
    // 녹음은 끝났는데 마이크만 열어 두고 있는가. 전화가 마이크를 가져갔으면(muted) 아니다: 폰이 이 화면을 재울 수 있다
    // any: 전화가 가져간 것까지. 할 일이 끝나면 그것도 닫아야 한다
    held: function (any) { var t = trackOf(st.held); return !!t && t.readyState !== 'ended' && (any === true || t.muted !== true); },
    // 열어 둔 마이크를 닫는다. 끝나는 중인 녹음과 돌고 있는 짧은 녹음도 마이크를 열어 두지 않고 끝낸다
    release: function () { var c = Rec.clip; st.relN++; st.clGen++; holdOff(); if (c && c.own) { c.back = 0; clipEnd(c); } },
    // 화면이 다시 보일 때, 그리고 "눌러서 녹음 이어가기"를 눌렀을 때: 마이크가 끊겼으면 바로 다시 잡는다
    heal: function () {
      st.wakeAt = 0; wake();
      if (!st.on || !st.stream) return;
      try {
        onVis();
        if (hidden()) return;
        var now = Date.now(), ep = !!st.rc.since, down = capDown(), ua = userActive();
        if (ep || down) {
          // 화면이 막 보인 참이고 누른 것이 아니면 잠깐 기다린다(afterVisible 이 이어서 한다)
          if (ua !== true && st.visT && now - st.visAt < VIS_MS && (ua === false || !(st.rc.fails > 0 || st.rc.need))) return;
          if (flowOk()) { flow(now); return; }
          clearTimeout(st.rc.timer); st.rc.timer = null;
          reacquire({ recov: true, force: true });
          return;
        }
        // 입력은 살아 있는데 소리가 전혀 없다고 알린 상태에서 누른 경우: 마이크를 새로 잡는다
        if (st.deadOn && ua !== false) { reacquire({ force: true }); return; }
        if (!st.reacq && (!st.rec || st.rec._dead || (st.rec.state === 'inactive' && !st.rec._stopAt))) segment();
      } catch (e) { }
    },
    // 끊긴 녹음을 잇기 위해 화면을 눌러 줘야 하는가(자동으로 두 번 넘게 실패했거나, 폰이 누르기를 기다리는 중)
    needTap: function () { return needTapNow(); },

    // ---- 마이크 고르기와 상태 ----
    // 지금 소리를 받고 있는 마이크 이름(폰이 알려 주는 이름 그대로)
    label: function () { return labelOf(st.stream || st.probe || (Rec.clip && Rec.clip.stream)) || ''; },
    // 고른 마이크를 찾지 못해 폰 기본 마이크로 받고 있는가
    fellBack: function () { return !!st.fell && !!(st.stream || st.probe); },
    // 고른 마이크가 아닌 것으로 받고 있는가(다른 바깥 마이크일 때도)와, 그동안 폰이 보여 준 마이크의 수
    missed: function () { return !!st.miss && !!(st.stream || st.probe); },
    seen: function () { return st.ins ? st.ins.slice() : null; },
    // 녹음 중인데 한동안 소리가 전혀 없는가
    silent: function () { return !!st.silent; },
    // 녹음 중인데 소리 크기를 잴 수 없는 상태인가(통화 뒤 등)
    meterStopped: function () { return !!(st.on && st.ac && st.ac.state !== 'running' && st.meterWarned); },
    // 마이크를 처음부터 다시 잡는다(받아쓴 글이 연달아 비었을 때 등)
    reset: function () { if (st.on) reacquire(); },
    // 마지막으로 소리가 들어온 시각(녹음 중이고 소리 크기를 재고 있을 때만, 아니면 0)
    heard: function () { return st.on && st.an && st.ac && st.ac.state === 'running' ? st.lastSound : 0; },
    // 소리 크기 0~1(마지막으로 잰 최고 크기, -60dBFS=0 … 0dBFS=1). 지금 잴 수 없으면 null
    level: function () { return st.an && st.ac && st.ac.state === 'running' && st.pollAt && Date.now() - st.pollAt < 1500 ? st.lv : null; },
    // 소리 상태: db(마지막 최고 크기 dBFS, 잴 수 없으면 null), clip(깨짐), dead(입력 없음), speech(최근 15초 안에 말소리 크기)
    levelInfo: function () {
      var now = Date.now(), ok = !!(st.an && st.ac && st.ac.state === 'running' && st.pollAt && now - st.pollAt < 1500);
      return { db: ok ? db1(st.pk) : null, clip: ok && clipCount(now) >= 3, dead: ok && st.deadMs >= DEAD_MS, speech: !!(st.speechAt && now - st.speechAt < 15000) };
    },
    // 지금(또는 마지막으로) 잡힌 입력: 이름, 소리 그대로 받는지, 폰이 알려 준 울림 제거 설정, 표본 속도, 녹음 형식, 폰 마이크로 내려갔는지
    inputInfo: function () {
      var i = st.info;
      return { label: i ? i.label : '', raw: i ? !!i.raw : rawPref(), ec: i ? i.ec : null, rate: i ? i.rate : null, mime: st.mime || '', fell: !!st.fell };
    },
    // 이번 녹음에서 생긴 일(최근 200개)
    note: function (k, v) { if (st.on) logAdd(k, v); },   // 앱이 한 일(카메라를 켜고 끔): 그때 마이크가 끊겼는지 나중에 견줄 수 있게
    log: function () { return st.log.map(function (x) { return { t: x.t, k: x.k, v: x.v }; }); },
    // 이번 녹음에서 소리를 받지 못한 시간(ms): 입력이 꺼졌거나 끝났거나 녹음기가 돌지 않은 동안
    gapMs: function () {
      try { return Math.round(st.gap + (st.on && st.ga ? gapStep(st.ga, flagsNow(Date.now())) : 0)); } catch (e) { return Math.round(st.gap) || 0; }
    },
    // 그 시간이 언제였는지 [[부터, 까지], …]. 지금 비어 있으면 그것까지
    holes: function () {
      var l = st.holes.map(function (x) { return [x[0], x[1]]; }), a = st.on && st.ga, now = Date.now();
      try { if (a && gapStep(a, flagsNow(now))) { if (l.length && a.t - l[l.length - 1][1] < 3000) l[l.length - 1][1] = now; else l.push([a.t, now]); } } catch (e) { }
      return l.filter(wide);
    },
    pref: function () { return { id: st.pref.id, label: st.pref.label, raw: st.pref.raw }; },
    devices: async function () {
      if (!supported() || !navigator.mediaDevices.enumerateDevices) return [];
      return (await inputs()).map(function (d) { return { id: d.deviceId, label: d.label || '' }; });
    },
    // 쓸 마이크를 바꾼다. 녹음(또는 시험) 중이면 바로 그 마이크로 다시 잡는다.
    // raw 를 false 로 줄 때만 폰의 소음 제거를 쓴다(주지 않으면 소리 그대로).
    setPref: async function (p) {
      p = p || {};
      var raw = p.raw !== false;
      var same = st.pref.id === (p.id || '') && st.pref.label === (p.label || '') && st.pref.raw === raw;
      st.pref = { id: p.id || '', label: p.label || '', raw: raw };
      if (same) return;
      if (st.on) { await reacquire({ force: true }); return; }
      if (st.probe || st.prP) { Rec.probeStop(); try { await Rec.probeStart(); } catch (e) { } }
    },
    onDevices: function (f) { st.onDevices = f || null; },
    // 시험용으로 마이크만 열어 둔다(녹음 중이면 그 마이크를 그대로 본다)
    probeStart: async function () {
      if (st.on) return true;
      if (st.probe && deadIn(st.probe)) Rec.probeStop();   // 열어 둔 사이에 수신기가 빠졌다: 새로 연다
      if (st.probe) return true;
      if (st.prP) return st.prP;
      if (!supported()) throw new Error('이 브라우저는 녹음을 지원하지 않습니다');
      holdOff();
      var p = st.prP = probe1(st.prGen);
      try { return await p; } finally { if (st.prP === p) st.prP = null; }
    },
    probeStop: function () {
      st.prGen++; st.prP = null;   // 아직 여는 중이면 열리는 대로 닫게 한다
      if (!st.probe) return;
      stopTracks(st.probe); st.probe = null;
      if (!st.on) meterOff();
    },
    // 시험 녹음 한 번(ms 동안). 수업 녹음 중에는 하지 않는다. 마이크 창이 열어 둔 입력이 없으면 수업 녹음과 같은 방법으로 직접 열고 닫는다.
    test: function (ms) {
      if (st.on) return Promise.reject(new Error('수업 녹음 중에는 시험 녹음을 하지 않습니다'));
      if (st.testing) return Promise.reject(new Error('시험 녹음이 이미 진행 중입니다'));
      st.testing = true; holdOff();
      return test1(Math.max(1000, ms || 3000)).then(function (b) { st.testing = false; return b; }, function (e) { st.testing = false; throw e; });
    },
    // 마지막 시험 녹음의 통계
    testInfo: function () { var t = st.tinfo, o = {}, k; if (!t) return null; for (k in t) o[k] = t[k]; return o; },
    // 녹음된 파일을 실제로 풀어 길이와 최고 크기를 본다. 풀지 못하면 ok 는 null(모름)이고 경고로 쓰지 않는다. 절대 실패(reject)하지 않는다.
    check: function (blob, expectedMs) {
      return new Promise(function (res) {
        var fin = false, t = null, ctx = null, own = false;
        function out(o) {
          if (fin) return; fin = true; clearTimeout(t);
          try { if (own && ctx && ctx.close) { var p = ctx.close(); if (p && p.catch) p.catch(function () { }); } } catch (e) { }
          res(o);
        }
        function unknown(why) { out({ ok: null, dur: null, peakDb: null, why: why }); }
        try {
          t = setTimeout(function () { unknown('확인 시간이 초과되었습니다'); }, 6000);
          if (!blob || !blob.size) { unknown('녹음 파일이 비어 있습니다'); return; }
          readBuf(blob).then(function (ab) {
            if (fin) return;
            try {
              var c = decodeCtx(); ctx = c.ctx; own = c.own;
              if (!ctx) { unknown('이 폰에서는 녹음 파일을 열어 볼 수 없습니다'); return; }
              decode(ctx, ab).then(function (buf) {
                if (fin) return;
                try {
                  var dur = Number(buf.duration) || 0, pk = 0, ch, d, i, x, why = '', ok = true;
                  for (ch = 0; ch < (buf.numberOfChannels || 1); ch++) {
                    d = buf.getChannelData(ch);
                    for (i = 0; i < d.length; i++) { x = d[i]; if (x < 0) x = -x; if (x > pk) pk = x; }
                  }
                  var pdb = db1(pk);
                  if (expectedMs > 0 && dur < 0.5 * expectedMs / 1000) { ok = false; why = '녹음된 길이가 예상보다 짧습니다'; }
                  if (pdb < DEAD_DB) { ok = false; why = '녹음에 소리가 거의 없습니다'; }
                  out({ ok: ok, dur: Math.round(dur * 100) / 100, peakDb: pdb, why: why });
                } catch (e) { unknown('이 폰에서는 녹음 파일을 열어 볼 수 없습니다'); }
              }, function () { unknown('이 폰에서는 녹음 파일을 열어 볼 수 없습니다'); });
            } catch (e) { unknown('이 폰에서는 녹음 파일을 열어 볼 수 없습니다'); }
          }, function () { unknown('녹음 파일을 읽지 못했습니다'); });
        } catch (e) { unknown('이 폰에서는 녹음 파일을 열어 볼 수 없습니다'); }
      });
    },
    // 알림음(삐 소리 n번). 낼 수 없는 폰이면 false
    beep: function (n) {
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return false;
      try {
        var ac = acOpen(AC);
        if (ac.state === 'suspended' && ac.resume) { var p = ac.resume(); if (p && p.catch) p.catch(function () { }); }
        var t0 = ac.currentTime + 0.03;
        for (var i = 0; i < (n || 2); i++) {
          var o = ac.createOscillator(), gn = ac.createGain(), t = t0 + i * 0.36;
          o.type = 'sine'; o.frequency.value = 880;
          gn.gain.setValueAtTime(0.0001, t);
          gn.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
          gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
          o.connect(gn); gn.connect(ac.destination);
          o.start(t); o.stop(t + 0.26);
        }
        return true;
      } catch (e) { return false; }
    },

    // ---- 말로 기록(짧은 녹음 한 번). 수업 녹음이 꺼져 있어도 된다(그때는 마이크를 직접 열고 닫는다) ----
    clip: null,
    // 지금 짧은 녹음이 돌고 있는가
    clipOn: function () { var c = Rec.clip; return !!(c && c.r && c.r.state === 'recording'); },
    // o.maxMs: 이 시간이 지나면 저절로 멈춘다(주지 않으면 3분). 그 뒤 clipStop() 을 부르면 저절로 멈춘 녹음을 돌려준다. o.onStop(blob): 저절로 멈췄을 때 불린다.
    clipStart: async function (o) {
      o = o || {};
      // 마이크가 바뀌면서 저절로 끊긴 앞 녹음이 남아 있으면 치우고 새로 시작한다(그대로 두면 지난번 말을 다시 받아쓴다)
      if (Rec.clip && Rec.clip.r.state === 'inactive') await clipEnd(Rec.clip);
      if (Rec.clip) return true;
      if (!supported()) throw new Error('이 브라우저는 녹음을 지원하지 않습니다');
      st.clipP = null;
      var own = false, stream = st.on && st.stream ? st.stream : null, gen = st.clGen, back = 0;
      // 열어 둔 마이크를 이어 쓰고, 말이 끝나면 남은 시간만큼 도로 열어 둔다. 전화나 다른 앱이 가져가 소리가 없는 마이크면 닫고 새로 연다
      if (!stream && st.held) { back = st.heldTo; if (Rec.held()) { stream = holdOff(true); own = true; } else holdOff(); }
      if (!stream) { try { stream = await openInput(); own = true; } catch (e) { throw new Error(errText(e)); } }
      if (gen !== st.clGen) { if (own) stopTracks(stream); throw new Error('녹음을 시작하기 전에 닫았습니다'); }   // 여는 사이에 clipStop() 이 불렸다
      if (Rec.clip) { if (own) stopTracks(stream); return true; }   // 여는 사이에 이미 시작됐다
      var mime = st.mime || pickMime(), chunks = [], r;
      try { r = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream); }
      catch (e) { try { r = new MediaRecorder(stream); } catch (e2) { if (own) stopTracks(stream); throw new Error(errText(e2)); } }
      r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      var c = { r: r, chunks: chunks, own: own, back: back, stream: stream, mime: mime, at: Date.now(), t: null, meter: false, onStop: typeof o.onStop === 'function' ? o.onStop : null };
      try { r.start(); } catch (e) { if (own) stopTracks(stream); throw new Error(errText(e)); }
      Rec.clip = c;
      // 수업 녹음도 마이크 창도 없으면 이 녹음의 소리 크기를 잰다(말하는 동안 막대를 보여 줄 수 있게)
      if (own && !st.on && !st.probe) { try { noteInput(stream); meterOn(stream); c.meter = true; } catch (e) { } }
      c.t = setTimeout(function () {
        if (Rec.clip !== c) return;
        var p = clipEnd(c);
        st.clipP = p;
        if (c.onStop) p.then(function (b) { try { c.onStop(b); } catch (e) { } });
      }, Math.max(1000, Number(o.maxMs) > 0 ? Number(o.maxMs) : CLIP_MAX_MS));
      return true;
    },
    // keep(ms): 직접 연 마이크를 닫지 않고 그동안 열어 둔다(위의 holdOn)
    clipStop: function (keep) {
      var c = Rec.clip, p;
      if (!c) { st.clGen++; p = st.clipP; st.clipP = null; return p || Promise.resolve(null); }
      return clipEnd(c, keep);
    }
  };
  function deadIn(stream) { var t = trackOf(stream); return !t || t.readyState === 'ended'; }
  async function probe1(gen) {
    var s;
    try { s = await openInput(); } catch (e) { throw new Error(errText(e)); }
    if (gen !== st.prGen || st.on || st.probe) { stopTracks(s); return true; }   // 여는 사이에 창이 닫혔거나 녹음이 시작됐다
    st.probe = s;
    noteInput(s);
    meterOn(s);
    return true;
  }
  function clipEnd(c, keep) {
    if (Rec.clip === c) Rec.clip = null;
    clearTimeout(c.t);
    return new Promise(function (res) {
      var fin = false, rn = st.relN;
      function done() {
        if (fin) return; fin = true;
        var ms = Math.max(Number(keep) || 0, c.back ? c.back - Date.now() : 0);
        if (c.own && ms > 0 && rn === st.relN && !st.on && !st.startP && !st.probe && !st.held && !deadIn(c.stream)) holdOn(c.stream, ms);
        else {
          if (c.own) c.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } });
          try { if (c.meter && !st.on && !st.probe && st.mStream === c.stream) meterOff(); } catch (e) { }
        }
        var blob = new Blob(c.chunks, { type: (c.r.mimeType || c.mime || 'audio/webm').split(';')[0] });
        res(blob.size > 1500 ? blob : null);
      }
      c.r.onstop = done;
      try { if (c.r.state !== 'inactive') c.r.stop(); else done(); } catch (e) { done(); }
      setTimeout(done, 2500);
    });
  }
  async function test1(ms) {
    var own = false, stream = st.probe && !deadIn(st.probe) ? st.probe : null, mime = pickMime(), chunks = [], r;
    if (!stream) {
      if (!supported()) throw new Error('이 브라우저는 녹음을 지원하지 않습니다');
      try { stream = await openInput(); } catch (e) { throw new Error(errText(e)); }
      if (st.on) { stopTracks(stream); throw new Error('수업 녹음 중에는 시험 녹음을 하지 않습니다'); }
      own = true;
      try { noteInput(stream); meterOn(stream); } catch (e) { }
    }
    function close() {
      st.tsg = null; st.testEnd = null;
      if (!own) return;
      try { stopTracks(stream); } catch (e) { }
      try { if (!st.on && !st.probe && st.mStream === stream) meterOff(); } catch (e) { }
    }
    try { r = makeRecorder(stream, mime); } catch (e) { close(); throw new Error(errText(e)); }
    return new Promise(function (res, rej) {
      var fin = false, at = 0, endAt = 0, sg = null;
      function done() {
        if (fin) return; fin = true;
        var blob = new Blob(chunks, { type: (r.mimeType || mime || 'audio/webm').split(';')[0] });
        try {
          var wall = (endAt || Date.now()) - at, s = segOut(sg, wall), i = st.info;
          st.tinfo = { ms: ms, wallMs: wall, bytes: blob.size, mime: (r.mimeType || mime || '').split(';')[0], label: labelOf(stream), raw: i ? !!i.raw : null,
            peakDb: s.n ? db1(s.peak) : null, rms95Db: s.n ? db1(s.rms95) : null, floorDb: s.n ? db1(s.floor) : null, clip: s.clip, act: s.act, metered: s.metered };
        } catch (e) { st.tinfo = null; }
        close();
        if (blob.size > 1500) res(blob); else rej(new Error('녹음된 소리가 없습니다'));
      }
      r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      r.onstop = done;
      try { r.start(); } catch (e) { close(); rej(new Error(errText(e))); return; }
      at = Date.now();
      try { sg = st.tsg = segNew(at); } catch (e) { }
      function end() { if (fin || endAt) return; endAt = Date.now(); try { if (r.state !== 'inactive') r.stop(); else done(); } catch (e) { done(); } setTimeout(done, 2500); }
      st.testEnd = end;
      setTimeout(end, ms);
    });
  }
  // ---- 녹음 파일 풀어 보기(check)에 쓰는 것들 ----
  function readBuf(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) {
      try { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej(fr.error || new Error('read')); }; fr.readAsArrayBuffer(blob); } catch (e) { rej(e); }
    });
  }
  // 소리를 내지 않는 풀기 전용 틀을 먼저 쓴다(녹음 중인 마이크·스피커를 건드리지 않는다). first = 먼저 해 볼 초당 표본 수
  function decodeCtx(first) {
    var OC = g.OfflineAudioContext || g.webkitOfflineAudioContext, AC = g.AudioContext || g.webkitAudioContext, rates = (first ? [first] : []).concat([22050, 44100, 48000]), i;
    if (OC) { for (i = 0; i < rates.length; i++) { try { return { ctx: new OC(1, 1, rates[i]), own: false }; } catch (e) { } } }
    if (st.ac && st.ac.state !== 'closed' && st.ac.decodeAudioData) return { ctx: st.ac, own: false };
    if (AC) { try { return { ctx: new AC(), own: true }; } catch (e) { } }
    return { ctx: null, own: false };
  }
  function decode(ctx, ab) {
    return new Promise(function (res, rej) {
      var p;
      try { p = ctx.decodeAudioData(ab, res, rej); } catch (e) { rej(e); return; }
      if (p && p.then) p.then(res, rej);
    });
  }
  // 녹음을 WAV(16비트, 한 줄, 되면 초당 16,000)로 바꾼다. 폰의 녹음 형식(M4A·WebM)을 받지 않는 받아쓰기 엔진에 보낼 때 쓴다. 바꾸지 못하면 오류를 던진다
  Rec.wav = async function (blob) {
    var c = decodeCtx(16000), ab, n, k, i, x, ch = [], v, at = 44;
    if (!c.ctx) throw new Error('이 폰에서는 소리 형식을 바꾸지 못합니다.');
    try { ab = await decode(c.ctx, await readBuf(blob)); }
    catch (e) { throw new Error('이 폰에서 소리 형식을 바꾸지 못했습니다.'); }
    finally { if (c.own) { try { c.ctx.close(); } catch (e2) { } } }
    n = ab.length; for (k = 0; k < ab.numberOfChannels; k++) ch.push(ab.getChannelData(k));
    v = new DataView(new ArrayBuffer(44 + n * 2));
    function tag(o, t) { for (var q = 0; q < 4; q++) v.setUint8(o + q, t.charCodeAt(q)); }
    tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, ab.sampleRate, true); v.setUint32(28, ab.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++, at += 2) { x = 0; for (k = 0; k < ch.length; k++) x += ch[k][i]; x = Math.max(-1, Math.min(1, x / ch.length)); v.setInt16(at, Math.round(x < 0 ? x * 32768 : x * 32767), true); }
    return new Blob([v.buffer], { type: 'audio/wav' });
  };

  Rec._t = { db: db, lvl: lvl, pct: pct, pollOf: pollOf, segNew: segNew, segAdd: segAdd, segOut: segOut, isIOS: isIOS, isBuiltin: isBuiltin, isExtName: isExtName, extCands: extCands, errText: errText,
    backoff: backoff, gapStep: gapStep, gapOf: gapOf, cons: cons,
    K: { GUM_MS: GUM_MS, TICK_MS: TICK_MS, POLL_MS: POLL_MS, MUTE_MS: MUTE_MS, VIS_MS: VIS_MS, STOP_WD_MS: STOP_WD_MS, STOP_LATE_MS: STOP_LATE_MS, DEAD_MS: DEAD_MS, NOSPEECH_MS: NOSPEECH_MS, FROZEN_MS: FROZEN_MS, CUT_MIN_MS: CUT_MIN_MS, SPEECH_RMS: SPEECH_RMS, CLIP_X: CLIP_X, DEAD_DB: DEAD_DB } };
  NG.F = NG.F || {}; NG.F.rec = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
