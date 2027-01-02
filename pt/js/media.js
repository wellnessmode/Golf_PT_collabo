/* 내셔널짐 PT 수업일지 — 동작별 사진·짧은 영상
   앱 안 카메라로 찍고, 줄여서(사진 긴 변 1600px, 영상 720p·약 1.5Mbps·소리 없음·최대 10초) 저장 서버(R2)에 바로 올린다.
   올리지 못한 것은 이 기기 저장소에 두었다가 다시 올린다. 주소(키)는 회원마다 만든 임의 글자를 써서 짐작할 수 없게 한다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U, DB = NG.DB;

  var VIDEO_MAX_MS = 10000;          // 영상은 10초까지만 찍힌다(그 뒤 저절로 멈춤)
  var VIDEO_BPS = 1500000;           // 720p 기준 10초 약 2MB
  var PHOTO_SIDE = 1600, PHOTO_Q = 0.8;
  var PUT_MS = 300000;               // 하나를 올리는 데 이보다 오래 걸리면 그만두고 다음에 다시 올린다
  var MAX_BYTES = 8 * 1024 * 1024;   // 이보다 크면 올리지 않는다(저장 공간 보호)
  var PER_SESSION = 30;              // 한 수업에 올릴 수 있는 사진·영상 수
  var KEY_RE = /^ptm\/[A-Za-z0-9_-]{8,64}\/[A-Za-z0-9_-]{1,40}\/[A-Za-z0-9_-]{1,80}\.(jpg|mp4|webm)$/;

  function cfg() {
    var c = g.APP_CONFIG || {};
    return { base: String(c.R2_WORKER_URL || '').replace(/\/+$/, ''), key: c.R2_API_KEY || '' };
  }
  function rand(n) {
    var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', b = new Uint8Array(n), o = '';
    try { g.crypto.getRandomValues(b); } catch (e) { for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < n; j++) o += A[b[j] % A.length];
    return o;
  }
  function safe(x) { return String(x || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'x'; }

  // 카메라 ----------------------------------------------------------
  var cam = { stream: null, facing: 'environment', halt: null, n: 0 };   // n = 켜고 끈 차례 · halt = 찍는 영상을 거기서 끝내는 일
  function supported() { return !!(g.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  function videoMime() {
    if (typeof g.MediaRecorder === 'undefined') return '';
    var list = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) { try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) { } }
    return '';
  }
  function stopCam() {
    cam.n++;
    stopRecord(); cam.halt = null;
    if (cam.stream) cam.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } });
    cam.stream = null;
  }
  function on() { var t = cam.stream && cam.stream.getVideoTracks()[0]; return !!t && t.readyState !== 'ended'; }   // 카메라가 정말 켜져 있는가(허용을 묻는 동안은 아니다)
  async function startCam(videoEl, facing) {
    stopCam();
    if (facing) cam.facing = facing;
    var c = { audio: false, video: { facingMode: { ideal: cam.facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } };
    var n = cam.n, st;
    try { st = await navigator.mediaDevices.getUserMedia(c); } catch (e) { if (n !== cam.n) return null; throw e; }
    // 카메라 허용을 묻는 사이에 창을 닫았거나 다른 쪽 카메라로 바꿨다: 늦게 켜진 카메라를 바로 끈다
    if (n !== cam.n) { st.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } }); return null; }
    cam.stream = st;
    st.getVideoTracks().forEach(function (t) { t.addEventListener('ended', function () { if (cam.stream === st && Media.onCut) Media.onCut(); }); });   // 폰이 카메라를 가져갔다(우리가 끈 것은 알리지 않는다)
    if (videoEl) { videoEl.srcObject = cam.stream; videoEl.muted = true; videoEl.setAttribute('playsinline', ''); try { await videoEl.play(); } catch (e) { } }
    return cam.stream;
  }
  async function flip(videoEl) {
    var was = cam.facing;
    try { return await startCam(videoEl, was === 'environment' ? 'user' : 'environment'); }
    catch (e) { await startCam(videoEl, was); throw e; }   // 다른 쪽을 켜지 못했다: 쓰던 카메라는 이미 껐으므로 다시 켠다
  }
  // 지금 화면을 사진으로(긴 변 1600px JPEG)
  function photo(videoEl) {
    return new Promise(function (res, rej) {
      var w = videoEl.videoWidth, h = videoEl.videoHeight;
      if (!on() || !w || !h) { rej(new Error('카메라 화면이 아직 준비되지 않았습니다.')); return; }   // 꺼진 카메라의 마지막 그림이 화면에 남아 있을 수 있다: 그것을 찍지 않는다
      var k = Math.min(1, PHOTO_SIDE / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cv.getContext('2d').drawImage(videoEl, 0, 0, cv.width, cv.height);
      cv.toBlob(function (b) { if (b) res(b); else rej(new Error('사진을 만들지 못했습니다.')); }, 'image/jpeg', PHOTO_Q);
    });
  }
  // 영상 녹화: 10초가 되면 저절로 멈춘다. onTick(남은 ms)
  function record(onTick) {
    return new Promise(function (res, rej) {
      if (!on()) { rej(new Error('카메라 화면이 아직 준비되지 않았습니다.')); return; }
      var mime = videoMime();
      if (!mime) { rej(new Error('이 폰 브라우저는 영상 녹화를 지원하지 않습니다. 사진으로 남겨 주세요.')); return; }
      var chunks = [], sum = 0, r, t0 = Date.now(), tick, timer, late = 0, over = false;
      try { r = new MediaRecorder(cam.stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BPS }); }
      catch (e) { try { r = new MediaRecorder(cam.stream, { mimeType: mime }); } catch (e2) { rej(new Error('영상 녹화를 시작하지 못했습니다.')); return; } }
      cam.halt = halt;
      r.ondataavailable = function (ev) { if (ev.data && ev.data.size) { chunks.push(ev.data); sum += ev.data.size; } };
      r.onstop = end; r.onerror = function () { setTimeout(end, 500); };
      // 멈추라고 하면 녹화기가 마지막 조각을 주고 끝났다고 알린다. 그 말이 오지 않는 폰도 있다: 4초(벌써 꺼져 있었으면 0.5초)를 기다리고, 그때까지 받은 것으로 끝낸다
      function halt() {
        if (late || over) return;
        var run = r.state !== 'inactive'; clearTimeout(timer); clearInterval(tick);
        try { if (run) r.stop(); } catch (e) { }
        late = setTimeout(end, run ? 4000 : 500);
      }
      function end() {
        if (over) return; over = true;
        clearTimeout(timer); clearInterval(tick); clearTimeout(late);
        try { if (r.state !== 'inactive') r.stop(); } catch (e) { }
        var type = (r.mimeType || mime).split(';')[0];
        var b = new Blob(chunks, { type: type });
        b.ms = Date.now() - t0;
        if (!b.size) rej(new Error('녹화된 내용이 없습니다.'));
        else if (b.size !== sum) rej(new Error('녹화한 영상의 일부가 폰에서 사라졌습니다. 다시 찍어 주세요.'));   // 찍는 사이에 폰이 저장 프로세스를 끄면 앞부분이 소리 없이 빠진다
        else res(b);
      }
      try { r.start(500); } catch (e) { over = true; rej(new Error('영상 녹화를 시작하지 못했습니다.')); return; }
      tick = setInterval(function () { if (onTick) onTick(Math.max(0, VIDEO_MAX_MS - (Date.now() - t0))); }, 200);
      timer = setTimeout(halt, VIDEO_MAX_MS);
    });
  }
  function stopRecord() { if (cam.halt) cam.halt(); }

  // 올리기 ----------------------------------------------------------
  var local = {};      // 키 → 이 기기의 사진·영상(아직 못 올렸을 때 미리보기용 주소)
  var gone = {};       // 키 → 파일이 읽히지 않고 저장소에도 없던 횟수(줄만 있고 그 파일이 읽히지 않으면 반씩 센다. 지우면 되돌릴 수 없으니 더 여러 번 본다)
  var busy = false, more = false, lookT = null, left = 1;   // left: 아직 못 올린 것의 수(대기열을 읽기 전과 읽지 못했을 때는 있다고 본다)
  function extOf(type) { return /mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : 'jpg'; }
  // 회원마다 한 번 만드는 임의 글자(주소를 짐작할 수 없게)
  function scopeOf(m) {
    if (!m.mtok || !/^[A-Za-z0-9_-]{8,64}$/.test(m.mtok)) m.mtok = rand(16);
    return m.mtok;
  }
  function keyFor(m, sid, eid, type) { return 'ptm/' + scopeOf(m) + '/' + safe(sid) + '/' + safe(eid) + '_' + Date.now().toString(36) + rand(4) + '.' + extOf(type); }
  function url(k) { var c = cfg(); return c.base && KEY_RE.test(String(k || '')) ? c.base + '/' + k : ''; }
  // PT 로그인 토큰을 함께 보낸다 — 저장 서버가 공용 열쇠를 끈 뒤(잠금 마지막 단계)에도 사진·영상을 올리고 지울 수 있게
  function ptTok(h) { var t = NG.Auth && NG.Auth.token ? NG.Auth.token() : ''; if (t) h['X-PT-Token'] = t; return h; }
  async function putOne(k, blob) {
    var c = cfg(); if (!c.base) return { ok: false, why: '저장 서버 설정 없음' };
    var h = { 'Content-Type': blob.type || 'application/octet-stream' }, ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (c.key) h['X-API-Key'] = c.key;
    ptTok(h);
    var t = ac ? setTimeout(function () { ac.abort(); }, PUT_MS) : null;
    try {
      var r = await fetch(c.base + '/' + k, Object.assign({ method: 'PUT', headers: h, body: blob }, ac ? { signal: ac.signal } : {}));
      return { ok: r.ok, status: r.status, why: r.ok ? '' : '저장 서버 오류 ' + r.status };
    } catch (e) { return { ok: false, status: 0, why: '인터넷 연결 확인' }; }
    finally { clearTimeout(t); }
  }
  // 저장 서버에서 하나 지우기. 다시 해 보는 일은 부르는 쪽(NG.Live 의 지울 것 목록)이 한다.
  async function delOne(k) {
    var c = cfg(); if (!KEY_RE.test(k)) return { ok: true, status: 0 };   // 우리가 올린 파일이 아니다
    if (!c.base) return { ok: false, status: 0 };
    var h = {}, ac = typeof AbortController !== 'undefined' ? new AbortController() : null; if (c.key) h['X-API-Key'] = c.key;
    ptTok(h);
    var t = ac ? setTimeout(function () { ac.abort(); }, 15000) : null;
    try { var r = await fetch(c.base + '/' + k, Object.assign({ method: 'DELETE', headers: h }, ac ? { signal: ac.signal } : {})); return { ok: r.ok, status: r.status }; }
    catch (e) { return { ok: false, status: 0 }; }
    finally { clearTimeout(t); }
  }
  // 저장 서버에 있는가: true · false · null 모름(인터넷이 없거나 서버가 답하지 못함)
  async function has(k) {
    var u = url(k); if (!u) return null;
    try { var r = await fetch(u, { method: 'HEAD', cache: 'no-store' }); return r.ok ? true : r.status === 404 ? false : null; } catch (e) { return null; }
  }
  function show(k, blob) { local[k] = (g.URL && URL.createObjectURL) ? URL.createObjectURL(blob) : ''; }
  // 대기열: kv 저장소의 'mq:<키>' 로 둔다(백업 파일에는 담지 않는다)
  async function enqueue(k, blob) {
    var h = DB.hold(blob), b; show(k, blob);
    try { await DB.kvSet('mq:' + k, { k: k, blob: blob, at: Date.now() }); }
    catch (e) {   // 넣는 사이에 저장 프로세스가 꺼져 파일이 사라졌으면 들고 있던 내용으로 다시 넣는다
      b = (await DB.alive(blob)) ? null : h.again();
      if (b) { show(k, b); try { await DB.kvSet('mq:' + k, { k: k, blob: b, at: Date.now() }); } catch (e2) { } }
    }
    return flush();
  }
  async function waiting(key) { try { return (await DB.kvGet(key)) !== undefined; } catch (e) { return true; } }
  // 브라우저: 이 사진의 이름이 든 수업이 저장소에 들어갔는가. 그 전에 올리고 앱이 닫히면 이름을 아는 곳이 없어, 회원을 지워도 서버의 사진을 지울 수 없다(설치형 앱에서는 사본이 그 수업을 되살린다)
  async function named(k) {
    var s = DB.onData || !NG.Live ? null : NG.S.sessions.filter(function (x) { return NG.Live.mediaKeys(x).indexOf(k) >= 0; })[0]; if (!s) return true;
    try { var r = await DB.get('sessions', s.id); return !!r && NG.Live.mediaKeys(r).indexOf(k) >= 0; } catch (e) { return false; }
  }
  async function flush(onDone) {
    if (DB.frozen) return;   // 다른 창이 이어받았다: 그 창이 올린다
    if (busy) { more = true; return; }   // 올리는 사이에 찍은 것은 이어서 올린다
    busy = true;
    var done = [], soon = false;
    try {
      do {
        more = false;
        var rows = [];
        try { rows = (await DB.fresh('kv')).filter(function (r) { return r && /^mq:/.test(r.key) && r.val && r.val.blob; }); left = rows.length; } catch (e) { left = 1; }   // 폰이 꽉 차 저장하지 못한 것도 올린다
        for (var i = 0; i < rows.length; i++) {
          var v = rows[i].val;
          if (g.navigator && navigator.onLine === false) break;
          if (!(await waiting(rows[i].key)) || (NG.Live && NG.Live.binned(v.k))) { left--; continue; }   // 차례를 기다리는 사이에 지웠다
          if (!(await named(v.k))) continue;   // 그 수업이 저장되면 올린다(app.js 의 onStore 와 upTick 이 다시 부른다)
          // 읽히지 않는 파일을 보내면 서버에는 빈 사진이 남고, 앱은 올렸다고 보아 하나뿐인 것을 지운다. 저장소의 것으로 다시 해 보고, 그것도 읽히지 않으면 그대로 두고 다음 것부터
          if (!(await DB.alive(v.blob))) {
            var key = rows[i].key, row = null, no = false; try { row = await DB.get('kv', key); no = !row; } catch (e) { }
            if (row && row.val && await DB.alive(row.val.blob)) v = row.val;
            else {
              gone[key] = (gone[key] || 0) + (no ? 1 : row ? 0.5 : 0);
              if (gone[key] > 2) { await DB.del('kv', key).catch(function () { }); done.push('!' + v.k); left--; }   // 저장하기 전에 사라졌다: 실패로 보여 다시 찍을 수 있게 한다
              else if (no && !DB.onData) soon = true;   // 이 화면에도 저장소에도 없다: 몇 초 뒤에 또 보고 바로 알린다. 수업 중이면 그 자리에서 다시 찍을 수 있다
              continue;
            }
          }
          var r = await putOne(v.k, v.blob);
          // 올리는 사이에 지웠다: 서버에 남지 않게 지울 것으로 적는다
          if (!(await waiting(rows[i].key)) || (NG.Live && NG.Live.binned(v.k))) { left--; if (NG.Live) NG.Live.trash([v.k]); continue; }
          if (r.ok) { await DB.del('kv', rows[i].key).catch(function () { }); done.push(v.k); left--; }
          else if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) {
            // 서버가 받지 않는 파일(형식·크기)은 다시 보내지 않는다
            await DB.del('kv', rows[i].key).catch(function () { }); done.push('!' + v.k); left--;
          } else break;
        }
      } while (more);
    } finally { busy = false; }
    clearTimeout(lookT); if (soon) lookT = setTimeout(flush, 4000);
    if (Media.onDone && done.length) { try { Media.onDone(done); } catch (e) { } }
    return done;
  }
  // 아직 올리지 못해 이 폰에 있는 것들. 읽지 못했으면 null(없다고 보면 안 된다)
  async function pendingKeys() {
    try { return (await DB.fresh('kv')).filter(function (r) { return r && /^mq:/.test(r.key); }).map(function (r) { return r.key.slice(3); }); }
    catch (e) { return null; }
  }

  var Media = NG.Media = {
    VIDEO_MAX_MS: VIDEO_MAX_MS, MAX_BYTES: MAX_BYTES, PER_SESSION: PER_SESSION, KEY_RE: KEY_RE,
    supported: supported, canVideo: function () { return !!videoMime(); },
    startCam: startCam, stopCam: stopCam, flip: flip, photo: photo, record: record, stopRecord: stopRecord,
    keyFor: keyFor, url: url, has: has, local: function (k) { return local[k] || ''; }, forget: function (k) { delete local[k]; },
    enqueue: enqueue, flush: flush, waiting: function () { return left; }, del: delOne, pendingKeys: pendingKeys,
    onDone: null, onCut: null, on: on,
    // 한 종목의 사진·영상 수 / 한 수업 전체 수
    countSession: function (s) { return NG.L.boxes(s).reduce(function (n, e) { return n + e.media.length; }, 0); }
  };
  try { g.addEventListener('online', function () { if (!NG.S || NG.S.ready) Media.flush(); }); } catch (e) { }   // 자료를 다 읽기 전에는 하지 않는다: 올렸다는 것을 옛 줄에 적게 된다(다 열리면 app.js 가 부른다)
  NG.F = NG.F || {}; NG.F.media = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
