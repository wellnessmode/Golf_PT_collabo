/* 설치형 PT 앱의 폰 쪽 흉내 (native/README.md 의 약속 1판).
 *
 *   브라우저 시험:  const phone = await require('./native-mock').install(t, { os: 'android' });   // 앱을 열기 전에
 *                   await phone.cut('call', 0, 40000); await phone.sleep(40 * 60000); …
 *   node 시험:      const P = require('./e2e/native-mock').fakePhone(g, { os: 'ios' });           // g.Date · g.setTimeout 을 쓴다
 *
 * 다리는 진짜 native/shared/bridge.js 를 그대로 쓰고, 그 너머(폰의 녹음기)만 흉내 낸다.
 * - 녹음은 시계로 셈한다: 페이지가 잠들어 있던 동안에도 소리는 쌓이고, 물을 때 그때까지의 것을 답한다. 새로 고쳐도 남는다(localStorage).
 * - 소리는 시각마다 정해져 있다(같은 자리를 두 번 읽으면 똑같다). scene 으로 말소리 · 조용함 · 잡음 · 무음 · 깨짐을 고른다.
 * - pack 은 진짜 M4A 파일(무음 AAC)을 준다. 파일 속 빈 칸(free 상자)에 어느 자리의 소리인지 적어, 시험이 보낸 자리를 되짚을 수 있다.
 * - 자료의 사본(keep · kept)은 웹 저장소와 따로 남는다: IndexedDB 를 지워도 그대로다(localStorage 의 __keep:이름).
 * - 폰 두 가지의 다른 점도 흉내 낸다: 안드로이드는 1분 파일이 다 비어야 지우고(free 의 kept 가 더 작다) 도는 녹음은 지우지 않는다. 아이폰은 소리 없는 녹음을 목록에 넣지 않는다.
 */
'use strict';

// 이 함수는 글자로 바꾸어 화면 안에도 넣는다: 바깥 변수를 쓰지 않는다
function fakePhone(g, opt) {
  opt = opt || {};
  var RATE = 16, MIN = 960000, KEY = '__phone', LOOP = 160000, FRAME = [0x00, 0xc8, 0x00, 0x80, 0x23, 0x80];
  var P = { log: [], out: [], sent: 0, delay: opt.delay == null ? 5 : opt.delay }, D = null, loops = {}, queue = [], parts = {};

  // ---- 남는 것(새로 고쳐도 그대로) ----
  try { D = JSON.parse(g.localStorage.getItem(KEY)); } catch (e) { }
  if (!D) {
    D = { os: opt.os || 'android', skew: 0, recs: {}, cur: '', cuts: [], scenes: [{ t: 0, k: opt.scene || 'talk' }], perm: opt.perm || 'ok', notif: opt.notif || 'ok', bat: opt.bat == null ? (opt.os === 'ios' ? '' : 'ok') : opt.bat, watch: opt.watch === undefined ? { pair: true, app: true, seen: 0 } : opt.watch,
      mics: opt.mics || [{ id: 'in', label: '폰 마이크', ext: false }], use: '', want: '', fail: {}, mute: {}, back: false, drift: opt.drift || 0, room: true, free: opt.free == null ? 50e9 : opt.free, last: '' };
  }
  P.d = D;
  function save() { try { g.localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { } }
  P.save = save;
  // ---- 시계: 페이지의 Date.now 도 함께 민다 ----
  if (opt.clock !== false) {
    var real = g.Date.now.bind(g.Date);
    g.Date.now = function () { return real() + D.skew; };
  }
  function now() { return g.Date.now(); }
  P.now = now;

  // ---- 소리: 10초짜리 되풀이를 종류마다 하나씩 ----
  function loop(k) {
    if (loops[k]) return loops[k];
    var a = new Int16Array(LOOP), i, seed = 7, env, sy, amp, r, x;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x40000000 - 1; }
    for (i = 0; i < LOOP; i++) {
      r = rnd();
      if (k === 'dead') x = 0;
      else if (k === 'quiet') x = r * 0.002;                                                    // 조용한 방: 소리 문턱(0.003) 아래, 진짜 소리(0.0005) 위
      else if (k === 'noise') x = 0.012 * Math.sin(i * 0.05) + r * 0.004;                       // 음악 · 잡음: 말소리 크기(0.0178)에는 못 미친다
      else if (k === 'verse' || k === 'chorus') x = (k === 'verse' ? 0.0424 : 0.0849) * Math.sin(i * 0.05) + r * 0.004;   // 노래의 절과, 그보다 6dB 큰 후렴
      else if (k === 'clip') x = Math.sin(i * 0.07) * 1.3;                                      // 깨진 소리
      else {                                                                                    // 말소리: 음절(0.2~0.4초)마다 크기가 다르고, 4초쯤 말하고 1초쯤 쉰다
        sy = Math.floor(i / 4800); env = Math.sin(Math.PI * (i % 4800) / 4800); amp = i % 80000 < 64000 ? 0.12 + 0.2 * ((sy * 37) % 10) / 10 : 0;
        x = (k === 'soft' ? 0.13 : k === 'far' ? 0.08 : Number(k.split(':')[1]) || 1) * amp * env * (0.6 * Math.sin(i * 0.06) + 0.3 * Math.sin(i * 0.17) + 0.1 * r) + r * (0.0012);   // soft: 작게 녹음되는 말소리 · far: 더 작게 · 'talk:0.3': 보통 말소리의 0.3배
      }
      a[i] = Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
    }
    return (loops[k] = a);
  }
  function sceneAt(t) { var i, s = D.scenes[0]; for (i = 0; i < D.scenes.length; i++) if (D.scenes[i].t <= t) s = D.scenes[i]; return s.k; }
  function sceneEnd(t) { var i, e = Infinity; for (i = 0; i < D.scenes.length; i++) if (D.scenes[i].t > t && D.scenes[i].t < e) e = D.scenes[i].t; return e; }
  function rate() { return RATE * (1 + D.drift / 1e6); }
  // 녹음 r 의 off 부터 len 개. 이어진 토막(segs)마다 그 시각의 소리를 찾아 넣는다
  function pcm(r, off, len) {
    var out = new Int16Array(len), i, s, e, a, b, t, end, src, k, n, at;
    for (i = 0; i < r.segs.length; i++) {
      s = r.segs[i]; e = i + 1 < r.segs.length ? r.segs[i + 1].o : Infinity;
      a = Math.max(off, s.o); b = Math.min(off + len, e);
      while (a < b) {
        t = s.t + (a - s.o) / rate(); end = sceneEnd(t);
        n = end === Infinity ? b - a : Math.max(1, Math.min(b - a, Math.ceil((end - t) * rate())));
        src = loop(sceneAt(t)); at = Math.floor(t * RATE) % LOOP;
        for (k = 0; k < n; ) { var c = Math.min(n - k, LOOP - at); out.set(src.subarray(at, at + c), a - off + k); k += c; at = 0; }
        a += n;
      }
    }
    return out;
  }
  P.pcm = function (rid, off, len) { return pcm(D.recs[rid], off, len); };

  // ---- 녹음기 ----
  function cur() { return D.recs[D.cur] || null; }
  function cutAt(t) { var i, c; for (i = 0; i < D.cuts.length; i++) { c = D.cuts[i]; if (t >= c.a && t < c.b) return c; } return null; }
  function edge(t) { var e = Infinity; D.cuts.forEach(function (c) { if (c.a > t && c.a < e) e = c.a; if (c.b > t && c.b < e) e = c.b; }); return e; }
  function mark(r, t, k) {
    var m = r.marks[r.marks.length - 1], o = Math.floor(r.total), rank = { sync: 0, back: 1, start: 2 };
    if (m && m.o === o) { m.t = Math.round(t); if (rank[k] > rank[m.k]) m.k = k; } else r.marks.push({ o: o, t: Math.round(t), k: k });
    if (k !== 'sync') r.segs.push({ o: o, t: t }); r.sync = t;
  }
  function inf(x) { return x == null ? Infinity : x; }
  // 녹음 r 을 시각 t 까지 돌린다. 바뀔 때마다 그때의 상태를 알릴 것에 쌓는다(페이지가 잠들어 있으면 깨어난 뒤에 한꺼번에 들어온다)
  function run(r, t) {
    while (r && r.on && r.at < t) {
      var c = cutAt(r.at), to = Math.min(t, edge(r.at), inf(r.until), c ? Infinity : Math.max(r.at, (r.fresh || r.gap ? r.at : r.sync) + 600000));   // 끊긴 사이에 10분 표시 때가 지났으면 이어진 표시가 그것을 대신한다
      if (c) { if (!r.cut && c.k) { r.cut = c.k; r.cutAt = Math.max(c.a, r.t0); note(r); } r.gap = 1; }
      else {
        if (r.fresh || r.gap) { mark(r, r.at, r.fresh ? 'start' : 'back'); var was = r.cut; r.cut = ''; r.cutAt = 0; if (was || r.fresh) { r.fresh = r.gap = 0; note(r); } r.fresh = r.gap = 0; }
        else if (r.at - r.sync >= 600000) mark(r, r.at, 'sync');
        r.total += (to - r.at) * rate();
      }
      r.at = to;
      if (r.at >= inf(r.until)) { r.on = false; r.end = 'until'; r.cut = ''; r.cutAt = 0; note(r); }
    }
  }
  function sync() { var r = cur(); if (r) run(r, now()); save(); }
  P.sync = sync;
  function mic() { var l = D.mics, i; for (i = 0; i < l.length; i++) if (l[i].id === D.want) return l[i]; for (i = 0; i < l.length; i++) if (l[i].ext && !l[i].bt) return l[i]; return l[0] || { id: '', label: '', ext: false }; }
  function real1(r) {   // 진짜 소리가 마지막으로 들어온 때
    var i, s, end = r.cut ? r.cutAt : r.at, t = end, k;
    if (!r.total) return 0;
    for (i = D.scenes.length - 1; i >= 0; i--) { s = D.scenes[i]; k = s.k; if (s.t < t) { if (k !== 'dead') return Math.round(t); t = s.t; } }
    return 0;
  }
  function S(at) {
    var r = cur(), m = mic(), w, i, x, pk = 0, sq = 0, n;
    if (!r) return { on: false, rid: D.last, cut: '', cutAt: 0, end: '', total: 0, kept: 0, marks: [], label: '', ext: false, lv: 0, pk: 0, rms: 0, real: 0, now: Math.round(at || now()) };
    if (r.on && !r.cut && r.total >= 4000) { w = pcm(r, Math.floor(r.total) - 4000, 4000); n = w.length; for (i = 0; i < n; i++) { x = Math.abs(w[i] / 32768); if (x > pk) pk = x; sq += x * x; } sq = Math.sqrt(sq / n); }
    return { on: r.on, rid: r.rid, cut: r.cut, cutAt: Math.round(r.cutAt), end: r.on ? '' : r.end, total: Math.floor(r.total), kept: r.kept, marks: JSON.parse(JSON.stringify(r.marks)),
      label: m.label, ext: !!m.ext, lv: pk > 0 ? Math.max(0, Math.min(1, (20 * Math.log(pk) / Math.LN10 + 60) / 60)) : 0, pk: pk, rms: sq, real: real1(r), now: Math.round(at || now()) };
  }
  P.state = function () { sync(); return S(); };
  function note(r) { queue.push(S(r.at)); if (queue.length > 200) queue.shift(); }
  function gone(m) { var e = new Error(m || 'gone'); e.code = 'gone'; return e; }
  function err(code, m) { var e = new Error(m || code); e.code = code; return e; }
  function front() { try { return !D.back && !(g.document && g.document.visibilityState === 'hidden'); } catch (e) { return true; } }
  function stop(r, why) { if (r && r.on) { run(r, now()); if (r.on) { r.on = false; r.end = why; r.cut = ''; r.cutAt = 0; note(r); } } }
  function recOf(rid) { var r = D.recs[rid]; if (!r) throw gone('그런 녹음이 없습니다'); return r; }
  function b64(u8) { if (g.Buffer) return g.Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64'); var s = '', i; for (i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return g.btoa(s); }

  // ---- 진짜 M4A: 무음 AAC 를 len 만큼. free 상자에 자리를 적고, 크기는 1초에 6KB(48kbps)의 8분의 1쯤으로 늘린다 ----
  function m4a(len, tag) {
    var n = Math.max(1, Math.ceil(len / 1024)), dur = n * 1024;
    function u32(x) { return [x >>> 24 & 255, x >>> 16 & 255, x >>> 8 & 255, x & 255]; }
    function u16(x) { return [x >>> 8 & 255, x & 255]; }
    function str(s) { return s.split('').map(function (c) { return c.charCodeAt(0); }); }
    function box(name) { var b = [].concat.apply([], [].slice.call(arguments, 1)); return u32(b.length + 8).concat(str(name), b); }
    function zero(k) { var a = []; while (k-- > 0) a.push(0); return a; }
    var mat = u32(0x10000).concat(zero(12), u32(0x10000), zero(12), u32(0x40000000));
    var note1 = str(JSON.stringify(tag)); while (note1.length < Math.max(2400, len / 16000 * 750)) note1.push(32);
    var head = box('ftyp', str('M4A '), u32(0), str('M4A mp42isom')).concat(box('free', note1)), at = head.length + 8;
    var esds = [0x03, 0x19, 0, 0, 0, 0x04, 0x11, 0x40, 0x15, 0, 0, 0].concat(u32(48000), u32(48000), [0x05, 0x02, 0x14, 0x08, 0x06, 0x01, 0x02]);   // AAC-LC · 16,000Hz · 한 채널
    var stbl = box('stbl',
      box('stsd', u32(0), u32(1), box('mp4a', zero(6), u16(1), zero(8), u16(1), u16(16), zero(4), u32(16000 * 65536), box('esds', u32(0), esds))),
      box('stts', u32(0), u32(1), u32(n), u32(1024)), box('stsc', u32(0), u32(1), u32(1), u32(n), u32(1)), box('stsz', u32(0), u32(FRAME.length), u32(n)), box('stco', u32(0), u32(1), u32(at)));
    var moov = box('moov', box('mvhd', u32(0), zero(8), u32(16000), u32(dur), u32(0x10000), u16(0x100), zero(10), mat, zero(24), u32(2)),
      box('trak', box('tkhd', u32(7), zero(8), u32(1), zero(4), u32(dur), zero(8), zero(4), u16(0x100), zero(2), mat, zero(8)),
        box('mdia', box('mdhd', u32(0), zero(8), u32(16000), u32(dur), u16(0x55c4), zero(2)), box('hdlr', u32(0), zero(4), str('soun'), zero(12), str('sound'), zero(1)),
          box('minf', box('smhd', u32(0), zero(4)), box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1)))), stbl))));
    var u = new Uint8Array(head.length + 8 + n * FRAME.length + moov.length), i;
    u.set(head, 0); u.set(u32(8 + n * FRAME.length).concat(str('mdat')), head.length);
    for (i = 0; i < n; i++) u.set(FRAME, at + i * FRAME.length);
    u.set(moov, at + n * FRAME.length);
    return u;
  }
  P.m4a = m4a;

  // ---- 부를 수 있는 것 ----
  var H = {
    info: function () { return { ver: '1.0.0', build: 1, os: D.os, osVer: D.os === 'ios' ? '18.5' : '15', model: '시험폰', mic: D.perm, notif: D.notif, bat: D.bat, watch: D.watch, free: D.free }; },
    ask: function (a) { if (a.what === 'mic') { if (D.perm === 'ask') D.perm = D.say || 'ok'; return { state: D.perm }; } if (D.notif === 'ask') D.notif = D.say || 'ok'; return { state: D.notif }; },
    settings: function (a) { P.out.push({ m: 'settings', what: a.what }); return {}; },
    mics: function () { var m = mic(); return D.mics.map(function (x) { return { id: x.id, label: x.label, ext: !!x.ext, cur: x.id === m.id }; }); },
    start: function (a) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(a.rid || '')) throw err('err', 'rid');
      var r = D.recs[a.rid], o = cur(), t = now(), before = mic().id;
      if (r && r.on) {   // 같은 수업: 새로 만들지 않는다. 마이크가 다르면 잠깐 끊겼다 그 마이크로 이어진다
        r.startAt = a.startAt; r.endAt = a.endAt; r.until = a.until; D.want = a.mic || '';
        if (mic().id !== before || a.again) D.cuts.push({ a: t, b: t + 300, k: 'route' });   // again: 끊기지 않았어도 마이크를 닫았다가 다시 연다
        if (a.again && D.dud) P.scene(D.dud, 300);   // 다시 열면 살아나는 마이크
        var c = cutAt(t); if (c && c.heal && front()) c.b = t;   // 화면에 나온 앱이 다시 잡으면 풀리는 끊김
        run(r, t + 1); return S();
      }
      if (D.perm !== 'ok') throw err('perm');
      if (!front()) throw err('back');
      if (D.busy) throw err('busy');
      if (!D.room) throw err('disk');
      if (o && o.on) stop(o, 'user');
      if (!r) r = D.recs[a.rid] = { rid: a.rid, marks: [], segs: [], total: 0, kept: 0, sync: 0 };
      r.total = Math.floor(r.total); r.on = true; r.end = ''; r.cut = ''; r.cutAt = 0; r.fresh = 1; r.gap = 0; r.t0 = t; r.at = t + (opt.warm == null ? 120 : opt.warm); r.sync = r.at; r.startAt = a.startAt; r.endAt = a.endAt; r.until = a.until > t ? a.until : t + 10800000;
      D.want = a.mic || ''; D.cur = a.rid; note({ at: t }); return S();
    },
    plan: function (a) { var r = recOf(a.rid); r.startAt = a.startAt; r.endAt = a.endAt; r.until = a.until; return S(); },
    state: function () { return S(); },
    read: function (a) {
      var r = recOf(a.rid), n = Math.min(a.len, Math.floor(r.total) - a.off);
      if (a.off < r.kept) throw gone(); if (a.len > 480000) throw err('err', '너무 깁니다'); if (!(n > 0)) n = 0;
      var w = pcm(r, a.off, n); return { off: a.off, len: n, b64: b64(new Uint8Array(w.buffer)) };
    },
    pack: function (a) {
      var r = recOf(a.rid); if (a.off < r.kept) throw gone(); if (a.len > 9600000 || a.off + a.len > Math.floor(r.total)) throw err('err', '길이');
      return { off: a.off, len: a.len, type: 'audio/mp4', b64: b64(m4a(a.len, { rid: a.rid, off: a.off, len: a.len })) };
    },
    free: function (a) { var r = recOf(a.rid), k = Math.min(a.off, Math.floor(r.total)); r.freed = Math.max(r.freed || 0, k); if (D.os === 'android') k = Math.floor(k / MIN) * MIN; r.kept = Math.max(r.kept, k); return { kept: r.kept }; },
    stop: function (a) { var r = recOf(a.rid); stop(r, 'user'); return S(); },
    list: function () { return Object.keys(D.recs).map(function (k) { return D.recs[k]; }).filter(function (r) { return r.total > 0 || (r.on && D.os !== 'ios'); }).map(function (r) { var e = r.segs[r.segs.length - 1]; return { rid: r.rid, total: Math.floor(r.total), kept: r.kept, marks: r.marks, on: r.on, t0: r.marks.length ? r.marks[0].t : 0, t1: e ? Math.round(e.t + (r.total - e.o) / rate()) : 0 }; }); },
    drop: function (a) { var r = D.recs[a.rid]; if (r && r.on && D.os === 'android') throw err('err', '녹음 중입니다'); if (r && r.on) stop(r, 'user'); delete D.recs[a.rid]; if (D.cur === a.rid) { D.cur = ''; D.last = D.holdRid ? a.rid : ''; } return {}; },   // holdRid: 지운 녹음의 번호를 계속 말하는 폰
    // 자료의 사본: 차례대로 이어 적고, 끝나면 앞의 것과 바꾼다. 빈 채로 끝나면 지운다
    keep: function (a) {
      if (!/^[a-z0-9-]{1,32}$/.test(a.name || '')) throw err('err', 'name');
      var u = g.atob(a.b64 || ''), t = a.off ? parts[a.name] : '', k = '__keep:' + a.name;
      if (u.length > 1048576) throw err('err', '너무 깁니다'); if (t == null || t.length !== a.off) throw err('err', 'off');
      if (!D.room) throw err('disk');
      t += u; parts[a.name] = t;
      if (a.end) { delete parts[a.name]; if (t) g.localStorage.setItem(k, now() + ' ' + g.btoa(t)); else g.localStorage.removeItem(k); }
      return { size: t.length };
    },
    kept: function (a) {
      var v = g.localStorage.getItem('__keep:' + a.name), i, t; if (v == null) throw gone();
      i = v.indexOf(' '); t = g.atob(v.slice(i + 1)); if (!(a.len <= 1048576)) throw err('err', '너무 깁니다');
      return { at: Number(v.slice(0, i)), size: t.length, off: a.off, len: Math.max(0, Math.min(a.len, t.length - a.off)), b64: g.btoa(t.slice(a.off, a.off + a.len)) };
    },
    awake: function (a) { D.awake = !!a.on; return {}; },
    share: function (a) { if (D.cancel) throw err('cancel'); P.out.push({ m: 'share', title: a.title, text: a.text, url: a.url }); return {}; },
    // 파일: 차례대로 이어 받고 끝 토막에서 창이 뜬다. 한 번에 너무 크게 넘기면 진짜 앱은 메모리가 모자라 꺼진다
    save: function (a) {
      var u = g.atob(a.b64 || ''), t = a.off ? parts['<save>'] : '';
      if (u.length > 1048576) throw err('err', '너무 깁니다'); if (t == null || t.length !== (a.off || 0)) throw err('err', 'off');
      if (!D.room) throw err('disk'); t += u; parts['<save>'] = t; if (a.end === false) return { size: t.length };
      delete parts['<save>']; if (D.cancel) throw err('cancel');
      P.out.push({ m: 'save', name: a.name, type: a.type, b64: g.btoa(t) }); return {};
    },
    open: function (a) { P.out.push({ m: 'open', url: a.url }); return {}; }
  };
  P.handle = function (m) {   // m = {id, m, a} → 답을 reply 로 보낸다
    var a = m.a || {}, f = D.fail[m.m], ans = { id: m.id }, k = {}, x;
    for (x in a) if (x !== 'b64') k[x] = a[x];
    P.log.push({ t: now(), m: m.m, a: k }); if (P.log.length > 6000) P.log.splice(0, 1000);
    if (D.mute[m.m]) { if (D.mute[m.m] > 0) D.mute[m.m]--; save(); return; }
    try {
      sync();
      if (f && f.n !== 0) { if (f.n > 0) f.n--; throw err(f.code || 'err', '시험이 낸 오류'); }
      if (!H[m.m]) throw err('err', '모르는 이름 ' + m.m);
      ans.r = H[m.m](a) || {};
    } catch (e) { ans.err = e.code || 'err'; ans.msg = String(e.message || e); if (!e.code) P.bug = String(e.stack || e); }
    save();
    g.setTimeout(function () { P.reply(ans); }, (D.late && D.late[m.m]) || P.delay);   // late: 그 답만 늦게(워치에 물어보느라 늦는 info 같은 것)
    push();
  };
  function push() { while (queue.length) P.reply({ ev: 'state', d: queue.shift() }); }
  P.tick = function () { sync(); push(); };
  P.reply = opt.reply || function () { };

  // ---- 시험이 부르는 것 ----
  // why 로 끊는다(after ms 뒤부터 ms 동안, 0 이면 back() 을 부를 때까지). heal: 화면에 나온 앱이 다시 잡으면 풀린다. why 가 '' 이면 알리지 않고 소리만 빠진다
  P.cut = function (why, after, ms, heal) { sync(); var t = now() + (after || 0); D.cuts.push({ a: t, b: ms ? t + ms : 9e15, k: why, heal: !!heal }); P.tick(); };
  P.back = function () { sync(); var t = now(); D.cuts.forEach(function (c) { if (c.a <= t && c.b > t) c.b = t; }); P.tick(); };
  P.scene = function (k, after) { sync(); var t = now() + (after || 0); D.scenes = D.scenes.filter(function (s) { return s.t < t; }).concat([{ t: t, k: k }]); save(); };
  P.fail = function (m, code, n) { D.fail[m] = { code: code || 'err', n: n == null ? -1 : n }; if (code === '') delete D.fail[m]; save(); };
  P.silence = function (m, n) { D.mute[m] = n == null ? -1 : n; save(); };
  P.plug = function (l) { sync(); D.mics = l; var r = cur(); if (r) note({ at: now() }); P.tick(); };
  P.set = function (k, v) { D[k] = v; save(); };
  P.kill = function () { var r = cur(); if (r) { run(r, now()); if (r.on) { r.on = false; r.end = 'err'; r.cut = ''; r.cutAt = 0; } } queue = []; save(); };   // 폰이 앱을 통째로 껐다(알릴 데도 없다)
  P.jump = function (ms) { D.skew += ms; save(); };
  P.rec = function (rid) { sync(); return D.recs[rid] ? JSON.parse(JSON.stringify(D.recs[rid])) : null; };
  P.calls = function (m) { return P.log.filter(function (x) { return x.m === m; }); };
  g.__phone = P;
  save();
  return P;
}

// 화면 안에서 다리와 폰을 잇는다. os 에 따라 진짜 앱과 같은 길(안드로이드 NGNativeHost, 아이폰 webkit.messageHandlers)을 쓴다
function wire(opt) {
  if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
  const P = window.fakePhoneMake(window, opt);
  if (opt.os === 'ios') {
    try { Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { NGNativeHost: { postMessage: (m) => P.handle(JSON.parse(JSON.stringify(m))) } } } }); } catch (e) { }
    P.reply = (m) => window.NGNative._in(m);
  } else {
    window.NGNativeHost = { postMessage: (s) => P.handle(JSON.parse(s)), onmessage: null };
    P.reply = (m) => { if (window.NGNativeHost.onmessage) window.NGNativeHost.onmessage({ data: JSON.stringify(m) }); };
  }
  // 웹 뷰에 없는 것: 안드로이드 웹 뷰에는 공유 창과 화면 꺼짐 방지가 없다
  if (opt.os !== 'ios') { try { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }); } catch (e) { } }
  setInterval(() => { if (!window.__asleep) P.tick(); }, 200);
  // 화면이 스스로 마이크를 연 횟수: 수업 녹음은 폰의 녹음기가 하므로 0 이어야 한다
  window.__gum = 0;
  const md = navigator.mediaDevices, gum = md && md.getUserMedia;
  if (gum) md.getUserMedia = function (c) { if (c && c.audio) window.__gum++; return gum.apply(md, arguments); };
  // 받아쓰기 서버로 간 파일마다 폰의 어느 소리였는지 적어 둔다(새로 고쳐도 남는다)
  const f = window.fetch;
  window.fetch = function (u, init) {
    try {
      const b = init && init.body;
      if (/\/stt(\?|$)/.test(String((u && u.url) || u)) && b instanceof Blob) b.arrayBuffer().then((ab) => {
        const s = new TextDecoder('latin1').decode(new Uint8Array(ab, 0, Math.min(ab.byteLength, 400))), x = /\{"rid":"[^"]+","off":\d+,"len":\d+\}/.exec(s);
        const l = JSON.parse(localStorage.getItem('__sent') || '[]'); l.push(Object.assign({ type: b.type, size: b.size, head: s.slice(0, 4) }, x ? JSON.parse(x[0]) : {})); localStorage.setItem('__sent', JSON.stringify(l));
      });
    } catch (e) { }
    return f.apply(this, arguments);
  };
}

// flow 에서: 앱을 열기 전에 부른다(다음부터 여는 모든 문서에 들어간다)
async function install(t, opt) {
  const fs = require('fs'), path = require('path'); opt = Object.assign({ os: 'android' }, opt);
  const bridge = fs.readFileSync(path.join(__dirname, '../../../native/shared/bridge.js'), 'utf8').replace(/__OS__/g, opt.os);
  // __web 을 적어 두면 다음 문서부터는 설치형 앱이 아닌 그냥 브라우저다(ph.web)
  await t.ctx.addInitScript({ content: '(function () { try { if (localStorage.getItem("__web")) return; } catch (e) { return; }\nwindow.fakePhoneMake = ' + fakePhone.toString() + ';\n(' + wire.toString() + ')(' + JSON.stringify(opt) + ');\n' + bridge + '\n})();' });
  const page = t.page, run = (name) => (...a) => page.evaluate(([n, l]) => { const v = window.__phone[n].apply(null, l); return v === undefined ? null : v; }, [name, a]);
  const ph = {};
  ['cut', 'back', 'scene', 'fail', 'silence', 'plug', 'set', 'kill', 'jump', 'rec', 'state', 'calls', 'tick'].forEach((n) => { ph[n] = run(n); });
  // 화면을 끈다(on = true) · 켠다. 켜기 전까지 이 페이지의 것은 아무것도 보지 않는다
  ph.hide = (on) => page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, on);
  // 페이지가 ms 동안 잠든다: 화면을 끄고, 시계를 그만큼 민 뒤(그 사이 페이지의 시계는 한 번도 돌지 않았다), 다시 켠다
  ph.sleep = async (ms) => {
    await ph.hide(true);
    await page.evaluate((n) => { window.__asleep = true; window.__phone.jump(n); }, ms);
    await page.evaluate(() => { window.__asleep = false; window.__phone.tick(); });
    await ph.hide(false);
  };
  // 앱이 꺼졌다 다시 열린다(폰의 녹음기는 그대로 돈다). ms: 꺼져 있던 시간. 그 사이에 그 폰에서 할 일은 fn 에 적는다
  ph.reopen = async (ms, fn) => {
    await page.goto(t.base + '/__blank'); if (ms) await ph.jump(ms); if (fn) await fn();
    await page.goto(t.app, { waitUntil: 'load' });
    await t.wait(() => window.NG && window.NG.S && window.NG.S.ready && document.querySelector('#app main.page:not(.boot)'), null, 20000, '다시 열린 앱의 첫 화면');
  };
  ph.web = (on) => page.evaluate((x) => { if (x) localStorage.setItem('__web', '1'); else localStorage.removeItem('__web'); }, on);
  ph.gum = () => page.evaluate(() => window.__gum);
  // 받아쓰기 요청 사이의 3초를 기다리지 않고 밀린 구간을 모두 글로 바꾼다
  ph.drain = async (sid, ms) => {
    await page.evaluate(() => window.NG.Rec._n.state());   // 방금 민 시계만큼 쌓인 소리를 화면이 먼저 알게 한다
    await t.until(() => page.evaluate(async (id) => { const T = window.NG._t; T.Q.last = 0; T.Q.hold = 0; await T.pump(); return !window.NG.pendingOf(id); }, sid), ms || 20000, '밀린 구간이 모두 글이 됨');
  };
  ph.out = () => page.evaluate(() => window.__phone.out);
  ph.sent = (sid) => page.evaluate((id) => JSON.parse(localStorage.getItem('__sent') || '[]').filter((x) => !id || x.rid === id || !x.rid), sid || '');
  ph.bug = () => page.evaluate(() => window.__phone.bug || '');
  return ph;
}

module.exports = { fakePhone, install };
