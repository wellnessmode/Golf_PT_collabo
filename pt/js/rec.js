/* 내셔널짐 PT 수업일지 — 녹음.
   수업 전체 녹음은 일정 길이 구간으로 끊어 구간마다 새 녹음기를 돌린다(구간 하나하나가 독립 파일이라 중간에 끊겨도 앞 구간은 살아 있다).
   무선 마이크(USB 수신기)를 쓸 때를 위해: 쓸 마이크 고르기, 지금 잡힌 입력 이름, 소리 크기, 무음·끊김 알림. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};

  var st = { on: false, stream: null, rec: null, timer: null, mime: '', segMs: 180000, tiny: 0, reacq: false, lastRe: 0, onBlob: null, onState: null, onAlert: null, onDevices: null, err: '', startedAt: 0,
    pref: { id: '', label: '', raw: false }, fell: false, lab: '', probe: null, devT: null,
    ac: null, an: null, src: null, buf: null, fbuf: null, lvT: null, lv: 0, lastSound: 0, lastTick: 0, silent: false };
  // 이 시간 동안 소리가 전혀 들어오지 않으면 한 번 알린다(송신기 전원 꺼짐·음소거·거리 벗어남)
  var SILENT_MS = 180000;

  function supported() {
    return !!(g.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof g.MediaRecorder !== 'undefined');
  }
  function pickMime() {
    var c = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) { } }
    return '';
  }
  function cons(id) {
    var a = st.pref.raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: true, noiseSuppression: true };
    if (id) a.deviceId = { exact: id };
    return { audio: a };
  }
  function denied(e) { var n = (e && e.name) || ''; return n === 'NotAllowedError' || n === 'SecurityError'; }
  function labelOf(stream) {
    var t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    return (t && t.label) || '';
  }
  function stopTracks(stream) { if (stream) stream.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } }); }
  async function inputs() {
    try {
      var l = await navigator.mediaDevices.enumerateDevices();
      return l.filter(function (d) { return d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'; });
    } catch (e) { return []; }
  }
  // 마이크를 고르지 않았으면 예전처럼 폰이 주는 마이크를 그대로 쓴다.
  // 골랐으면 같은 기기 → 같은 이름의 기기 → 폰 기본 마이크 순서로 잡고, 기본 마이크로 내려갔으면 fell 로 표시한다.
  async function getStream() {
    var p = st.pref, md = navigator.mediaDevices, s = null, l, hit;
    if (!p.id && !p.label) { st.fell = false; return md.getUserMedia(cons('')); }
    if (p.id) { try { s = await md.getUserMedia(cons(p.id)); st.fell = false; return s; } catch (e) { if (denied(e)) throw e; } }
    if (p.label) {
      l = await inputs(); hit = l.filter(function (d) { return d.label === p.label; })[0];
      if (hit) { try { s = await md.getUserMedia(cons(hit.deviceId)); st.fell = false; return s; } catch (e) { if (denied(e)) throw e; } }
    }
    s = await md.getUserMedia(cons(''));
    if (p.label && labelOf(s) === p.label) { st.fell = false; return s; }
    // 권한을 처음 받은 직후에는 기기 이름이 이제야 보인다: 이름으로 한 번 더 찾는다
    if (p.label) {
      l = await inputs(); hit = l.filter(function (d) { return d.label === p.label; })[0];
      if (hit) { try { var s2 = await md.getUserMedia(cons(hit.deviceId)); stopTracks(s); st.fell = false; return s2; } catch (e) { } }
    }
    st.fell = true;
    return s;
  }
  function emit() { if (st.onState) { try { st.onState(); } catch (e) { } } }
  function alertApp(kind) { if (st.onAlert) { try { st.onAlert(kind); } catch (e) { } } }
  function errText(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return '마이크 권한이 꺼져 있습니다. 주소창의 자물쇠(또는 설정)에서 마이크를 허용하세요.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '마이크를 찾지 못했습니다. 마이크 연결을 확인하세요.';
    if (n === 'NotReadableError') return '다른 앱이 마이크를 쓰고 있습니다. 통화·녹음 앱을 닫고 다시 켜세요.';
    return '녹음을 시작하지 못했습니다' + (e && e.message ? ' (' + e.message + ')' : '');
  }
  function makeRecorder(stream) {
    var opt = { audioBitsPerSecond: 48000 };
    if (st.mime) opt.mimeType = st.mime;
    try { return new MediaRecorder(stream, opt); } catch (e) { return new MediaRecorder(stream); }
  }
  function trackDead() {
    var t = st.stream && st.stream.getAudioTracks ? st.stream.getAudioTracks()[0] : null;
    return !t || t.readyState === 'ended';
  }

  // ---- 소리 크기 재기(녹음 내용은 건드리지 않고 옆에서 듣기만 한다) ----
  function meterOff() {
    clearInterval(st.lvT); st.lvT = null;
    try { if (st.src) st.src.disconnect(); } catch (e) { }
    st.src = null; st.an = null; st.lv = 0; st.silent = false;
  }
  function meterOn(stream) {
    meterOff();
    var AC = g.AudioContext || g.webkitAudioContext;
    if (!AC || !stream) return;
    try {
      if (!st.ac) st.ac = new AC();
      if (st.ac.state === 'suspended' && st.ac.resume) { var p = st.ac.resume(); if (p && p.catch) p.catch(function () { }); }
      st.src = st.ac.createMediaStreamSource(stream);
      st.an = st.ac.createAnalyser(); st.an.fftSize = 1024;
      st.src.connect(st.an);   // 스피커로는 내보내지 않는다(울림 방지)
      st.buf = new Uint8Array(st.an.fftSize);
      st.fbuf = st.an.getFloatTimeDomainData && typeof Float32Array !== 'undefined' ? new Float32Array(st.an.fftSize) : null;
      st.lastSound = st.lastTick = Date.now(); st.silent = false; st.lv = 0;
      st.lvT = setInterval(sample, 250);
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
    if (!st.an || !st.ac || st.ac.state !== 'running') { st.lastSound = st.lastTick = now; return; }
    if (now - st.lastTick > 5000) st.lastSound = now;   // 화면이 꺼져 재지 못한 동안은 무음으로 세지 않는다
    st.lastTick = now;
    var pk = 0, i, d;
    try {
      if (st.fbuf) { st.an.getFloatTimeDomainData(st.fbuf); for (i = 0; i < st.fbuf.length; i++) { d = Math.abs(st.fbuf[i]); if (d > pk) pk = d; } }
      else { st.an.getByteTimeDomainData(st.buf); for (i = 0; i < st.buf.length; i++) { d = Math.abs(st.buf[i] - 128) / 128; if (d > pk) pk = d; } }
    } catch (e) { return; }
    var v = Math.min(1, pk * 2);
    st.lv = v > st.lv ? v : st.lv * 0.7;
    if (pk >= (st.fbuf ? 0.003 : 0.008)) {
      st.lastSound = now;
      if (st.silent) { st.silent = false; alertApp('sound'); emit(); }
    } else if (st.on && !st.silent && now - st.lastSound > SILENT_MS) { st.silent = true; alertApp('silent'); emit(); }
  }

  // 마이크가 중간에 끊겼을 때(수신기 빠짐, 블루투스 끊김, 전화, 다른 앱) 한 번 다시 잡아 본다. 20초 안에 또 끊기면 멈춘다.
  function recover(e) {
    if (!st.on || st.reacq) return;
    var now = Date.now();
    if (now - st.lastRe > 20000) { st.lastRe = now; reacquire(); return; }
    giveUp(e);
  }
  function giveUp(e) {
    st.err = (e && e._txt) || errText(e);
    st.on = false; clearTimeout(st.timer);
    if (st.stream) st.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (x) { } });
    st.stream = null; st.rec = null;
    meterOff();
    alertApp('lost');
    emit();
  }
  function watch(stream) {
    var t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    if (t) t.onended = function () { if (st.on && st.stream === stream) recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' }); };
    // 통화 같은 일로 입력이 꺼짐(mute) 상태가 되면, 5초 뒤에도 그대로일 때 마이크를 다시 잡는다
    if (t) {
      t.onmute = function () {
        clearTimeout(st.muteT);
        st.muteT = setTimeout(function () { if (st.on && st.stream === stream && t.muted) { st.mutedAt = Date.now(); reacquire(); } }, 5000);
      };
      t.onunmute = function () { clearTimeout(st.muteT); };
    }
  }
  function segment() {
    if (!st.on || !st.stream || st.reacq) return;
    if (trackDead()) { recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' }); return; }
    var chunks = [], r;
    try { r = makeRecorder(st.stream); } catch (e) { recover(e); return; }
    st.rec = r;
    r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
    r.onstop = function () {
      var blob = new Blob(chunks, { type: (r.mimeType || st.mime || 'audio/webm').split(';')[0] });
      if (st.on) segment();
      handle(blob);
      if (r._done) r._done();
    };
    r.onerror = function () { try { if (r.state !== 'inactive') r.stop(); } catch (e) { } };
    try { r.start(); } catch (e) { st.rec = null; recover(e); return; }
    clearTimeout(st.timer);
    // 첫 구간은 짧게(기본 30초) 끊어, 녹음을 켠 뒤 받아쓰기가 되는지 바로 확인할 수 있게 한다
    var ms = st.firstMs && !st.segN ? Math.min(st.firstMs, st.segMs) : st.segMs;
    st.segN = (st.segN || 0) + 1; st.segAt = Date.now(); st.segLen = ms;
    st.timer = setTimeout(function () { try { if (r.state !== 'inactive') r.stop(); } catch (e) { } }, ms);
  }
  function handle(blob) {
    if (!blob || blob.size <= 2000) {
      st.tiny++;
      // 빈 구간이 연달아 나오면 마이크를 다시 잡는다(일부 폰에서 화면이 꺼졌다 켜진 뒤 생기는 현상)
      if (st.tiny >= 2 && st.on) reacquire();
      return;
    }
    st.tiny = 0;
    if (st.onBlob) { try { st.onBlob(blob); } catch (e) { } }
  }
  async function reacquire() {
    if (st.reacq) return;
    st.tiny = 0; st.reacq = true;
    var ns = null, fail = null, wasFell = st.fell, wasLab = st.lab;
    try { ns = await getStream(); } catch (e) { fail = e; }
    st.reacq = false;
    if (!st.on) { if (ns) ns.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } }); return; }   // 그사이 녹음을 끈 경우
    if (!ns) {
      // 새로 잡지 못했다. 쓰던 마이크가 살아 있으면 그대로 계속, 죽었으면 멈춘다.
      st.fell = wasFell;
      if (trackDead()) { giveUp(fail); return; }
      if (!st.rec || st.rec.state === 'inactive') segment();
      return;
    }
    var old = st.stream; st.stream = ns; watch(ns); st.err = '';
    st.lab = labelOf(ns);
    meterOn(ns);
    var active = st.rec && st.rec.state !== 'inactive';
    if (active) { try { st.rec.stop(); } catch (e) { active = false; } }   // 멈추면 onstop 에서 새 마이크로 다음 구간이 시작된다
    if (old && old !== ns) old.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } });
    if (!active) segment();
    // 입력이 바뀌었으면 알린다: 고른 마이크를 놓쳤다 / 되찾았다 / (고르지 않은 경우) 다른 마이크로 넘어갔다
    if (st.fell && !wasFell) alertApp('fell');
    else if (!st.fell && wasFell) alertApp('micback');
    else if (!st.fell && wasLab && st.lab && wasLab !== st.lab && !st.pref.id && !st.pref.label) alertApp('changed');
    emit();
  }
  // 수신기를 꽂거나 뺐을 때
  async function onDevChange() {
    if (st.onDevices) { try { st.onDevices(); } catch (e) { } }
    if (!st.on) return;
    if (trackDead()) { recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' }); return; }
    if (st.fell && (st.pref.id || st.pref.label)) {
      var l = await inputs();
      if (l.some(function (d) { return d.deviceId === st.pref.id || (st.pref.label && d.label === st.pref.label); })) reacquire();
    }
  }
  try {
    if (g.document && g.document.addEventListener) {
      ['touchend', 'pointerup', 'keydown'].forEach(function (ev) { g.document.addEventListener(ev, function () { st.wakeAt = 0; wake(); }, true); });
    }
  } catch (e) { }
  try {
    if (g.navigator && navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', function () { clearTimeout(st.devT); st.devT = setTimeout(onDevChange, 800); });
    }
  } catch (e) { }

  var Rec = NG.Rec = {
    supported: supported,
    isOn: function () { return st.on; },
    error: function () { return st.err; },
    startedAt: function () { return st.startedAt; },
    // 지금 녹음 중인 구간: 시작 시각과 길이(ms). 이 구간이 끝나면 받아쓰기로 보낸다
    segment: function () { return st.on && st.segAt ? { at: st.segAt, len: st.segLen, n: st.segN } : null; },
    // 수업 전체 녹음 시작. onBlob(blob): 구간이 끝날 때마다 호출
    start: async function (o) {
      o = o || {};
      if (st.on) return true;
      st.err = '';
      if (!supported()) { st.err = '이 브라우저는 녹음을 지원하지 않습니다. 크롬이나 사파리에서 열어 주세요.'; emit(); return false; }
      Rec.probeStop();
      try { st.stream = await getStream(); } catch (e) { st.err = errText(e); emit(); return false; }
      watch(st.stream);
      st.lab = labelOf(st.stream);
      st.mime = pickMime();
      st.segMs = Math.max(10000, Math.min(300000, (o.segSec || 180) * 1000));
      st.onBlob = o.onBlob || null; st.onState = o.onState || null; st.onAlert = o.onAlert || null;
      st.firstMs = o.firstSec === 0 ? 0 : Math.max(10000, Math.min(st.segMs, (o.firstSec || 30) * 1000)); st.segN = 0; st.segAt = 0; st.segLen = 0;
      st.on = true; st.tiny = 0; st.reacq = false; st.lastRe = 0; st.startedAt = Date.now();
      meterOn(st.stream);
      segment();
      if (st.fell) alertApp('fell');
      emit();
      return st.on;
    },
    // 녹음 끝. 마지막 구간까지 넘긴 뒤 끝난다
    stop: function () {
      if (!st.on) return Promise.resolve();
      st.on = false; clearTimeout(st.timer);
      meterOff();
      var r = st.rec, stream = st.stream;
      return new Promise(function (res) {
        var fin = false;
        function done() {
          if (fin) return; fin = true;
          if (stream) stream.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } });
          st.stream = null; st.rec = null; emit(); res();
        }
        if (r && r.state !== 'inactive') { r._done = done; try { r.stop(); } catch (e) { done(); } setTimeout(done, 2500); }
        else done();
      });
    },
    // 화면이 다시 보일 때: 마이크가 끊겼으면 다시 잡는다
    heal: function () {
      st.wakeAt = 0; wake();
      if (!st.on || !st.stream) return;
      if (trackDead()) recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' });
      else if (!st.reacq && (!st.rec || st.rec.state === 'inactive')) segment();
    },

    // ---- 마이크 고르기와 상태 ----
    // 지금 소리를 받고 있는 마이크 이름(폰이 알려 주는 이름 그대로)
    label: function () { return labelOf(st.stream || st.probe) || ''; },
    // 고른 마이크를 찾지 못해 폰 기본 마이크로 받고 있는가
    fellBack: function () { return !!st.fell && !!(st.stream || st.probe); },
    // 녹음 중인데 한동안 소리가 전혀 없는가
    silent: function () { return !!st.silent; },
    // 녹음 중인데 소리 크기를 잴 수 없는 상태인가(통화 뒤 등)
    meterStopped: function () { return !!(st.on && st.ac && st.ac.state !== 'running' && st.meterWarned); },
    // 마이크를 처음부터 다시 잡는다(받아쓴 글이 연달아 비었을 때 등)
    reset: function () { if (st.on) reacquire(); },
    // 마지막으로 소리가 들어온 시각(녹음 중이고 소리 크기를 재고 있을 때만, 아니면 0)
    heard: function () { return st.on && st.an && st.ac && st.ac.state === 'running' ? st.lastSound : 0; },
    // 소리 크기 0~1. 이 폰에서 잴 수 없으면 null
    level: function () { return st.an && st.ac && st.ac.state === 'running' ? st.lv : null; },
    pref: function () { return { id: st.pref.id, label: st.pref.label, raw: st.pref.raw }; },
    devices: async function () {
      if (!supported() || !navigator.mediaDevices.enumerateDevices) return [];
      return (await inputs()).map(function (d) { return { id: d.deviceId, label: d.label || '' }; });
    },
    // 쓸 마이크를 바꾼다. 녹음(또는 시험) 중이면 바로 그 마이크로 다시 잡는다.
    setPref: async function (p) {
      p = p || {};
      var same = st.pref.id === (p.id || '') && st.pref.label === (p.label || '') && st.pref.raw === !!p.raw;
      st.pref = { id: p.id || '', label: p.label || '', raw: !!p.raw };
      if (same) return;
      if (st.on) { await reacquire(); return; }
      if (st.probe) { Rec.probeStop(); try { await Rec.probeStart(); } catch (e) { } }
    },
    onDevices: function (f) { st.onDevices = f || null; },
    // 시험용으로 마이크만 열어 둔다(녹음 중이면 그 마이크를 그대로 본다)
    probeStart: async function () {
      if (st.on || st.probe) return true;
      if (!supported()) throw new Error('이 브라우저는 녹음을 지원하지 않습니다');
      try { st.probe = await getStream(); } catch (e) { throw new Error(errText(e)); }
      meterOn(st.probe);
      return true;
    },
    probeStop: function () {
      if (!st.probe) return;
      stopTracks(st.probe); st.probe = null;
      if (!st.on) meterOff();
    },
    // 시험 녹음 한 번(ms 동안). 수업 녹음 중에는 하지 않는다.
    test: function (ms) {
      if (st.on) return Promise.reject(new Error('수업 녹음 중에는 시험 녹음을 하지 않습니다'));
      if (!st.probe) return Promise.reject(new Error('마이크가 열려 있지 않습니다'));
      var mime = pickMime(), chunks = [], r, stream = st.probe;
      try { r = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream); } catch (e) { try { r = new MediaRecorder(stream); } catch (e2) { return Promise.reject(new Error(errText(e2))); } }
      return new Promise(function (res, rej) {
        var fin = false;
        function done() {
          if (fin) return; fin = true;
          var blob = new Blob(chunks, { type: (r.mimeType || mime || 'audio/webm').split(';')[0] });
          if (blob.size > 1500) res(blob); else rej(new Error('녹음된 소리가 없습니다'));
        }
        r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        r.onstop = done;
        try { r.start(); } catch (e) { rej(new Error(errText(e))); return; }
        setTimeout(function () { try { if (r.state !== 'inactive') r.stop(); else done(); } catch (e) { done(); } setTimeout(done, 2500); }, Math.max(1000, ms || 3000));
      });
    },
    // 알림음(삐 소리 n번). 낼 수 없는 폰이면 false
    beep: function (n) {
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return false;
      try {
        var ac = st.ac || (st.ac = new AC());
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

    // ---- 말로 기록(짧은 녹음 한 번) ----
    clip: null,
    clipStart: async function () {
      if (Rec.clip) return true;
      if (!supported()) throw new Error('이 브라우저는 녹음을 지원하지 않습니다');
      var own = false, stream = st.on && st.stream ? st.stream : null;
      if (!stream) { try { stream = await getStream(); own = true; } catch (e) { throw new Error(errText(e)); } }
      var mime = st.mime || pickMime(), chunks = [], r;
      try { r = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream); } catch (e) { r = new MediaRecorder(stream); }
      r.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      Rec.clip = { r: r, chunks: chunks, own: own, stream: stream, mime: mime, at: Date.now() };
      r.start();
      return true;
    },
    clipStop: function () {
      var c = Rec.clip; Rec.clip = null;
      if (!c) return Promise.resolve(null);
      return new Promise(function (res) {
        var fin = false;
        function done() {
          if (fin) return; fin = true;
          if (c.own) c.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } });
          var blob = new Blob(c.chunks, { type: (c.r.mimeType || c.mime || 'audio/webm').split(';')[0] });
          res(blob.size > 1500 ? blob : null);
        }
        c.r.onstop = done;
        try { if (c.r.state !== 'inactive') c.r.stop(); else done(); } catch (e) { done(); }
        setTimeout(done, 2500);
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
