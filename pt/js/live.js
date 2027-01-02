/* 내셔널짐 PT 수업일지 — 회원 전용 운동일지 주소
   회원마다 주소 하나를 한 번 보내고, 수업을 확정·수정·삭제할 때마다 그 주소의 내용을 새로 올린다(회원에게 알림은 가지 않는다).
   3판 동의(회원 전용 운동일지 주소 포함)를 받은 회원만 쓴다. 보기 예시 회원은 올리지 않는다.
   동의만 철회하고 주소는 끄지 않은 회원(M.logShut)의 주소에서는 지운 수업·운동·사진만 빠진다. 새로 더해지는 것은 없다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var L = NG.L, M = NG.M, DB = NG.DB, AI = NG.AI;

  // pending: 회원 → 몇 번째 변경인지(tick). 올리는 사이에 또 바뀌면 수가 달라지므로, 보낸 뒤에도 그대로일 때만 지운다.
  var pending = {}, tick = 1, loaded = null, ready = false, timer = null, running = null, again = false;
  var pub = null, PUB_TTL = 12 * 3600000;   // 내셔널짐 주소 확인 결과 {t, ok} — 이 앱의 저장소(IndexedDB)에만 둔다

  // 저장해 둔 목록을 읽은 뒤에 적는다(읽기 전에 적으면 앞서 남은 것을 덮어쓴다). 읽지 못했으면 적지 않고 두었다가 다시 해 본다.
  var putT = {};
  function put(key, o) {
    return load().then(function () { return DB.kvSet(key, Object.keys(o)).catch(function () { }); }, function () {
      if (!putT[key] && !DB.frozen) putT[key] = setTimeout(function () { delete putT[key]; put(key, o); }, 10000);
    });
  }
  function save() { return put('livePending', pending); }
  // 저장해 둔 목록을 읽는다. 읽지 못하면 '없음'으로 보지 않고 실패로 돌려준다(다음에 부르면 다시 읽는다).
  function load() {
    if (!loaded) {
      var p = loaded = Promise.all([DB.kvGet('livePending'), DB.kvGet('pubOk'), DB.kvGet('delQ')]).then(function (v) {
        ready = true;
        (Array.isArray(v[0]) ? v[0] : []).forEach(function (id) { pending[id] = pending[id] || 1; });
        (Array.isArray(v[2]) ? v[2] : []).forEach(function (k) { bin[k] = bin[k] || 1; });
        if (!pub && v[1] && typeof v[1] === 'object') pub = v[1];
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  // 읽지 못했어도 지금 알고 있는 것으로 이어 갈 때
  function tryLoad() { return load().catch(function () { }); }
  function usable(m) { return !!(m && m.rid && !m.sample && M.liveLogOk(m)); }

  // 내셔널짐 주소가 열려 있는지(기억해 둔 값). 앱이 그 주소에서 돌고 있으면 당연히 열려 있다.
  function pubOk() {
    try { if (g.location && g.location.origin === L.PUBLIC_BASE) return true; } catch (e) { }
    return !!(pub && pub.ok);
  }
  async function probe(force) {
    await tryLoad();
    if (!force && pub && pub.t && Date.now() - pub.t < PUB_TTL) return !!pub.ok;
    var ok = await AI.probe(L.PUBLIC_BASE);
    pub = { t: Date.now(), ok: ok ? 1 : 0 };
    try { DB.kvSet('pubOk', pub).catch(function () { }); } catch (e) { }
    return ok;
  }

  // 운동일지를 올리고 지우는 요청은 한 줄로 차례차례 보낸다(먼저 만든 내용이 나중 내용을 덮어쓰지 않게)
  var line = Promise.resolve();
  function inLine(fn) { var p = line.then(fn); line = p.catch(function () { }); return p; }

  function pushOne(mid) {
    return inLine(async function () {
      var m = M.member(mid), n = pending[mid];
      if (!usable(m) && !M.logShut(m)) { delete pending[mid]; save(); return { ok: true, skip: true }; }
      var rid = m.rid, r = await AI.putLog(rid, M.livePayload(mid));
      if (r.ok && pending[mid] === n) { delete pending[mid]; save(); }
      m = M.member(mid); if (!m || m.rid !== rid) return r;   // 올리는 사이에 회원을 지웠거나 주소를 껐다
      if (r.ok) { m.ridUp = Date.now(); delete m.ridErr; } else m.ridErr = r.why || '올리지 못함';
      M.putMember(m);
      return r;
    });
  }

  function flush() {
    if (running) { again = true; return running; }
    running = (async function () {
      await tryLoad();
      if (!NG.S.ready || DB.frozen) return;   // 회원을 아직 읽지 않았다: 없는 회원으로 보고 목록에서 지우면 안 된다
      do {
        again = false;
        var ids = Object.keys(pending);
        for (var i = 0; i < ids.length && !DB.frozen; i++) await pushOne(ids[i]);
      } while (again);
    })();
    var end = function () { running = null; };
    running.then(end, end);
    return running.then(function () {
      if (NG.S.ready && Object.keys(bin).length && !Object.keys(pending).length) sweep().catch(function () { });   // 바뀐 내용이 올라갔으니, 그 전까지 보이던 사진을 이제 지운다
      if (Live.onChange) try { Live.onChange(); } catch (e) { }
    });
  }

  // ---------- 저장 서버에서 지울 것 ----------
  // 주소를 끄거나 회원·수업·사진을 지우면 그 운동일지('ptr/<주소>')와 사진·영상('ptm/…')을 여기에 적어 두고 지운다.
  // 인터넷이 없거나 서버가 받지 못하면 남겨 두었다가 앱을 열 때와 다시 연결될 때 이어서 지운다. 지워졌거나(ok) 이미 없을 때(404)만 뺀다.
  var bin = {}, doing = {}, sweeping = null, sweepMore = false;
  function mediaKeys(s) {
    var o = {}, keep = (s && s.pubKeep) || {};
    var add = function (k) { if (typeof k === 'string' && /^ptm\//.test(k)) o[k] = 1; };
    L.boxes(s).forEach(function (e) { e.media.forEach(function (x) { if (x) add(x.k); }); });
    (Array.isArray(keep.ex) ? keep.ex : []).forEach(function (r) { if (r && Array.isArray(r[7])) r[7].forEach(function (x) { if (x) add(x[0]); }); });
    (Array.isArray(keep.sh) ? keep.sh : []).forEach(function (x) { if (x) add(x[0]); });
    return Object.keys(o);
  }
  // 아직 쓰는 것은 지우지 않는다(다른 수업에 있는 사진, 백업에서 되살린 회원의 주소)
  function inUse(k) {
    if (k.indexOf('ptr/') === 0) return NG.S.members.some(function (m) { return m.rid === k.slice(4); });
    return NG.S.sessions.some(function (s) { return mediaKeys(s).indexOf(k) >= 0; });
  }
  // 이 회원의 수업에서 사진·영상을 모두 빼고, 뺀 것의 이름을 돌려준다
  function cutAll(mid) {
    var keys = [];
    NG.S.sessions.forEach(function (s) {
      if (s.memberId !== mid) return;
      var l = mediaKeys(s); if (!l.length) return;
      keys = keys.concat(l);
      l.forEach(function (k) { Live.cutMedia(s, k); });
      M.putSession(s);
    });
    return keys;
  }
  function dropOne(k) {
    if (doing[k]) return doing[k];
    var end = function () { delete doing[k]; };
    doing[k] = (async function () {
      var n = bin[k], r = null;
      if (!n || inUse(k)) return { ok: false, keep: true };
      if (k.indexOf('ptr/') === 0) r = await inLine(function () { return AI.delLog(k.slice(4)); });
      else if (NG.Media) r = await NG.Media.del(k);
      r = r || { ok: false, status: 0 };
      if ((r.ok || r.status === 404) && bin[k] === n) { delete bin[k]; put('delQ', bin); }
      return r;
    })();
    doing[k].then(end, end);
    return doing[k];
  }
  function sweep() {
    if (sweeping) { sweepMore = true; return sweeping; }
    sweeping = (async function () {
      await tryLoad();
      do {
        sweepMore = false;
        if (!NG.S.ready || DB.frozen) return;
        var ks = Object.keys(bin).sort(function (a, b) { return (a.indexOf('ptr/') === 0 ? 0 : 1) - (b.indexOf('ptr/') === 0 ? 0 : 1); });
        for (var i = 0; i < ks.length; i++) {
          if (DB.frozen || (g.navigator && g.navigator.onLine === false)) return;
          var r = await dropOne(ks[i]);
          if (!r.ok && !r.keep && !r.status) break;   // 연결이 안 된다: 다음에 이어서
        }
      } while (sweepMore);
    })();
    var end = function () { sweeping = null; };
    sweeping.then(end, end);
    return sweeping;
  }
  // 지울 것을 적는다. 적어 두기가 끝나면 풀리고, 지우기는 뒤에서 이어진다.
  function trash(keys, later) {
    (keys || []).forEach(function (k) {
      bin[k] = ++tick;
      if (k.indexOf('ptm/') === 0 && !inUse(k)) { try { DB.del('kv', 'mq:' + k).catch(function () { }); } catch (e) { } }   // 아직 못 올린 것은 올리지 않는다
    });
    if (!keys || !keys.length) return Promise.resolve();
    var p = put('delQ', bin);
    if (!later) p.then(sweep).catch(function () { });
    return p;
  }

  var Live = NG.Live = {
    onChange: null,
    pubOk: pubOk,
    _setPub: function (o) { pub = o; },
    probe: probe,
    url: function (m) { return m && m.rid ? L.logUrl(m.rid, pubOk(), g.location.href) : ''; },
    usable: usable,
    // 수업을 확정·수정·삭제했을 때. 주소가 있는 회원이면 3초 모았다가 올린다.
    mark: function (mid) {
      var m = M.member(mid); if (!usable(m) && !(M.logShut(m) && M.logTrim(m))) return;
      pending[mid] = ++tick; save();
      clearTimeout(timer); timer = setTimeout(function () { flush(); }, 3000);
    },
    isPending: function (mid) { return !!pending[mid]; },
    // 처음 보낼 때: 주소를 만들고 바로 올린다. 실패하면 주소는 남겨 두고 이유를 돌려준다.
    publish: async function (m) {
      if (!m || m.sample || !M.liveLogOk(m)) return { ok: false, why: '3판 동의가 필요합니다' };
      if (!m.rid || !L.RID_RE.test(m.rid)) { m.rid = L.newRid(); M.putMember(m); }
      await tryLoad();
      return pushOne(m.id);
    },
    // 주소 끄기: 서버의 운동일지와 이 회원의 사진·영상을 지우고 주소를 버린다(다시 보내면 새 주소가 생긴다).
    // 지금 지우지 못하면 지울 것으로 적어 두고 나중에 지운다. ok = 운동일지가 이미 지워졌는지
    off: async function (m) {
      if (!m || !m.rid) return { ok: true };
      m = M.member(m.id) || m;
      var page = 'ptr/' + m.rid;
      delete m.rid; delete m.ridUp; delete m.ridErr; delete m.ridSharedAt; delete pending[m.id]; m.ridOffAt = Date.now();
      var keys = [page].concat(cutAll(m.id));   // 주소를 뗀 다음에: 수업을 고쳐 적는 것이 새로 올리기를 부르지 않게
      if (m.consentWas) delete m.consentWas.page;
      M.putMember(m); save();
      await trash(keys, true);
      var r = await dropOne(page);
      sweep().catch(function () { });
      return r;
    },
    drop: function (rid) { if (rid) trash(['ptr/' + rid]); },
    // 이 회원의 사진·영상 가운데 저장 서버에 올라가 있는 것의 수 · 그것을 모두 지우기(주소가 없는 회원: 있으면 off 가 함께 지운다)
    shots: function (mid) { var n = -Live.unsent(mid).length; NG.S.sessions.forEach(function (s) { if (s.memberId === mid) n += mediaKeys(s).length; }); return Math.max(0, n); },
    cutShots: function (mid) { return trash(cutAll(mid)); },
    mediaKeys: mediaKeys,
    // 이 수업에서 사진·영상 하나를 뺀다. 다시 고치는 중이면 회원에게 보이고 있는 내용(pubKeep)에서도 뺀다.
    cutMedia: function (s, k) {
      L.boxes(s).forEach(function (e) { e.media = e.media.filter(function (x) { return !x || x.k !== k; }); });
      if (s.pic && !s.pic.media.length) delete s.pic;
      if (s.pubKeep && Array.isArray(s.pubKeep.sh)) { s.pubKeep.sh = s.pubKeep.sh.filter(function (x) { return !x || x[0] !== k; }); if (!s.pubKeep.sh.length) delete s.pubKeep.sh; }
      ((s.pubKeep && Array.isArray(s.pubKeep.ex) && s.pubKeep.ex) || []).forEach(function (r) {
        if (!r || !Array.isArray(r[7])) return;
        r[7] = r[7].filter(function (x) { return !x || x[0] !== k; });
        if (!r[7].length) r[7] = 0;
        while (r.length > 7 && r[r.length - 1] === 0) r.pop();
      });
    },
    // 이 회원의 사진·영상 가운데 아직 올리지 못한 것
    unsent: function (mid) {
      var o = [];
      NG.S.sessions.forEach(function (s) { if (s.memberId === mid) L.boxes(s).forEach(function (e) { e.media.forEach(function (x) { if (x && x.k && !x.up && !x.bad) o.push(x.k); }); }); });
      return o;
    },
    // 그것을 올리지 않고 버린다(동의 철회). 마침 올라가던 것이 있으면 서버에서도 지운다.
    cutUnsent: function (mid) {
      var ks = Live.unsent(mid); if (!ks.length) return 0;
      NG.S.sessions.forEach(function (s) {
        if (s.memberId !== mid || !mediaKeys(s).some(function (k) { return ks.indexOf(k) >= 0; })) return;
        ks.forEach(function (k) { Live.cutMedia(s, k); }); M.putSession(s);
      });
      trash(ks);
      return ks.length;
    },
    // 회원이 받은 주소로 찾기: 폰을 잃어버렸거나 오래된 백업을 가져와서 이 앱이 모르는 주소도 끌 수 있어야 한다.
    // null = 주소가 아니다 · {rid, mid} 이 앱의 회원이 쓰는 주소 · {rid, none} 이미 지워졌다 · {rid, bad} 읽지 못했다 · {rid, name, n, keys}
    look: async function (text) {
      var x = /(?:\/log\/|\/l\/\?|[?&]i=|^)([A-Za-z0-9_-]{22,64})(?![A-Za-z0-9_-])/.exec(String(text || '').trim()), rid = x && x[1]; if (!rid) return null;
      var m = NG.S.members.filter(function (y) { return y.rid === rid; })[0]; if (m) return { rid: rid, mid: m.id };
      var r = await AI.getLog(rid); if (!r.ok) return r.status === 404 ? { rid: rid, none: true } : { rid: rid, bad: true };
      var p = r.page || {}, ks = {}; (JSON.stringify(p).match(/ptm\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(?:jpg|mp4|webm)/g) || []).forEach(function (k) { ks[k] = 1; });
      return { rid: rid, name: typeof p.n === 'string' ? p.n : '', n: Array.isArray(p.ss) ? p.ss.length : 0, keys: Object.keys(ks) };
    },
    // 그렇게 찾은 주소를 끈다: 운동일지와 거기 실린 사진·영상을 지운다. 지금 지우지 못하면 적어 두고 나중에 지운다
    shut: async function (o) {
      await trash(['ptr/' + o.rid].concat(o.keys || []), true);
      var r = await dropOne('ptr/' + o.rid);
      sweep().catch(function () { });
      return r;
    },
    trash: trash,
    binned: function (k) { return !!bin[k] && !inUse(k); },   // 지우기로 한 것(아직 못 올렸으면 올리지 않는다)
    trashLeft: function (rid) { return rid ? (bin['ptr/' + rid] ? 1 : 0) : Object.keys(bin).length; },   // rid: 그 운동일지 주소만
    // 올리거나 지우려고 기다리는 것의 수(app.js 의 goOn 이 본다). 목록을 아직 읽지 못했으면 있다고 본다.
    waiting: function () { return Object.keys(pending).length + Object.keys(bin).filter(function (k) { return !inUse(k); }).length + (ready ? 0 : 1); },
    sweep: sweep,
    flush: flush,
    // 앱을 열 때·인터넷이 다시 연결될 때: 못 올린 것을 올린다
    resume: function () { return tryLoad().then(function () { if (Object.keys(pending).length) return flush(); }); }
  };
  try { g.addEventListener('online', function () { if (DB.frozen || !NG.S.ready) return; Live.resume(); sweep().catch(function () { }); }); } catch (e) { }
  NG.F = NG.F || {}; NG.F.live = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
