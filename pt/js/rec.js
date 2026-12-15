/* 내셔널짐 PT 수업일지 — 녹음.
   수업 전체 녹음은 일정 길이 구간으로 끊어 구간마다 새 녹음기를 돌린다(구간 하나하나가 독립 파일이라 중간에 끊겨도 앞 구간은 살아 있다). */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};

  var st = { on: false, stream: null, rec: null, timer: null, mime: '', segMs: 180000, tiny: 0, reacq: false, lastRe: 0, onBlob: null, onState: null, err: '', startedAt: 0 };

  function supported() {
    return !!(g.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof g.MediaRecorder !== 'undefined');
  }
  function pickMime() {
    var c = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) { } }
    return '';
  }
  function getStream() {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  }
  function emit() { if (st.onState) { try { st.onState(); } catch (e) { } } }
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
  // 마이크가 중간에 끊겼을 때(블루투스 끊김, 전화, 다른 앱) 한 번 다시 잡아 본다. 20초 안에 또 끊기면 멈춘다.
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
    emit();
  }
  function watch(stream) {
    var t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    if (t) t.onended = function () { if (st.on && st.stream === stream) recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' }); };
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
    st.timer = setTimeout(function () { try { if (r.state !== 'inactive') r.stop(); } catch (e) { } }, st.segMs);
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
    var ns = null, fail = null;
    try { ns = await getStream(); } catch (e) { fail = e; }
    st.reacq = false;
    if (!st.on) { if (ns) ns.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } }); return; }   // 그사이 녹음을 끈 경우
    if (!ns) {
      // 새로 잡지 못했다. 쓰던 마이크가 살아 있으면 그대로 계속, 죽었으면 멈춘다.
      if (trackDead()) { giveUp(fail); return; }
      if (!st.rec || st.rec.state === 'inactive') segment();
      return;
    }
    var old = st.stream; st.stream = ns; watch(ns); st.err = '';
    var active = st.rec && st.rec.state !== 'inactive';
    if (active) { try { st.rec.stop(); } catch (e) { active = false; } }   // 멈추면 onstop 에서 새 마이크로 다음 구간이 시작된다
    if (old && old !== ns) old.getTracks().forEach(function (t) { try { t.onended = null; t.stop(); } catch (e) { } });
    if (!active) segment();
    emit();
  }

  var Rec = NG.Rec = {
    supported: supported,
    isOn: function () { return st.on; },
    error: function () { return st.err; },
    startedAt: function () { return st.startedAt; },
    // 수업 전체 녹음 시작. onBlob(blob): 구간이 끝날 때마다 호출
    start: async function (o) {
      o = o || {};
      if (st.on) return true;
      st.err = '';
      if (!supported()) { st.err = '이 브라우저는 녹음을 지원하지 않습니다. 크롬이나 사파리에서 열어 주세요.'; emit(); return false; }
      try { st.stream = await getStream(); } catch (e) { st.err = errText(e); emit(); return false; }
      watch(st.stream);
      st.mime = pickMime();
      st.segMs = Math.max(10000, Math.min(300000, (o.segSec || 180) * 1000));
      st.onBlob = o.onBlob || null; st.onState = o.onState || null;
      st.on = true; st.tiny = 0; st.reacq = false; st.lastRe = 0; st.startedAt = Date.now();
      segment();
      emit();
      return st.on;
    },
    // 녹음 끝. 마지막 구간까지 넘긴 뒤 끝난다
    stop: function () {
      if (!st.on) return Promise.resolve();
      st.on = false; clearTimeout(st.timer);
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
      if (!st.on || !st.stream) return;
      if (trackDead()) recover({ _txt: '마이크 연결이 끊겨 녹음이 멈췄습니다. “녹음 켜기”를 눌러 다시 시작하세요.' });
      else if (!st.reacq && (!st.rec || st.rec.state === 'inactive')) segment();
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
