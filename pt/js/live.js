/* 내셔널짐 PT 수업일지 — 회원 전용 운동일지 주소
   회원마다 주소 하나를 한 번 보내고, 수업을 확정·수정·삭제할 때마다 그 주소의 내용을 새로 올린다(회원에게 알림은 가지 않는다).
   3판 동의(회원 전용 운동일지 주소 포함)를 받은 회원만 쓴다. 보기 예시 회원은 올리지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var L = NG.L, M = NG.M, DB = NG.DB, AI = NG.AI;

  var pending = {}, loaded = null, timer = null, busy = false, again = false;
  var PUB_KEY = 'ngpt_pubok', PUB_TTL = 12 * 3600000;

  function save() { try { DB.kvSet('livePending', Object.keys(pending)).catch(function () { }); } catch (e) { } }
  function load() {
    if (!loaded) {
      var p; try { p = DB.kvGet('livePending'); } catch (e) { p = Promise.resolve(null); }
      loaded = Promise.resolve(p).then(function (v) { (Array.isArray(v) ? v : []).forEach(function (id) { pending[id] = 1; }); }, function () { });
    }
    return loaded;
  }
  function usable(m) { return !!(m && m.rid && !m.sample && M.liveLogOk(m)); }

  // 내셔널짐 주소가 열려 있는지(기억해 둔 값). 앱이 그 주소에서 돌고 있으면 당연히 열려 있다.
  function pubOk() {
    try { if (g.location && g.location.origin === L.PUBLIC_BASE) return true; } catch (e) { }
    try { var o = JSON.parse(g.localStorage.getItem(PUB_KEY) || 'null'); return !!(o && o.ok); } catch (e) { return false; }
  }
  async function probe(force) {
    var o = null; try { o = JSON.parse(g.localStorage.getItem(PUB_KEY) || 'null'); } catch (e) { }
    if (!force && o && o.t && Date.now() - o.t < PUB_TTL) return !!o.ok;
    var ok = await AI.probe(L.PUBLIC_BASE);
    try { g.localStorage.setItem(PUB_KEY, JSON.stringify({ t: Date.now(), ok: ok ? 1 : 0 })); } catch (e) { }
    return ok;
  }

  async function pushOne(mid) {
    var m = M.member(mid);
    if (!usable(m)) return { ok: true, skip: true };
    var r = await AI.putLog(m.rid, M.livePayload(mid));
    m = M.member(mid); if (!m) return r;
    if (r.ok) { m.ridUp = Date.now(); delete m.ridErr; } else m.ridErr = r.why || '올리지 못함';
    M.putMember(m);
    return r;
  }

  async function flush() {
    await load();
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        var ids = Object.keys(pending);
        for (var i = 0; i < ids.length; i++) {
          var r = await pushOne(ids[i]);
          if (r.ok) { delete pending[ids[i]]; save(); }
        }
      } while (again);
    } finally { busy = false; }
    if (Live.onChange) try { Live.onChange(); } catch (e) { }
  }

  var Live = NG.Live = {
    onChange: null,
    pubOk: pubOk,
    probe: probe,
    url: function (m) { return m && m.rid ? L.logUrl(m.rid, pubOk(), g.location.href) : ''; },
    usable: usable,
    // 수업을 확정·수정·삭제했을 때. 주소가 있는 회원이면 3초 모았다가 올린다.
    mark: function (mid) {
      var m = M.member(mid); if (!usable(m)) return;
      pending[mid] = 1; save();
      clearTimeout(timer); timer = setTimeout(function () { flush(); }, 3000);
    },
    isPending: function (mid) { return !!pending[mid]; },
    // 처음 보낼 때: 주소를 만들고 바로 올린다. 실패하면 주소는 남겨 두고 이유를 돌려준다.
    publish: async function (m) {
      if (!m || m.sample || !M.liveLogOk(m)) return { ok: false, why: '3판 동의가 필요합니다' };
      if (!m.rid || !L.RID_RE.test(m.rid)) { m.rid = L.newRid(); M.putMember(m); }
      await load();
      var r = await pushOne(m.id);
      if (r.ok) { delete pending[m.id]; save(); }
      return r;
    },
    // 주소 끄기: 서버의 내용을 지우고 이 회원의 주소를 버린다(다시 보내면 새 주소가 생긴다)
    off: async function (m) {
      if (!m || !m.rid) return { ok: true };
      var r = await AI.delLog(m.rid);
      if (r.ok) { delete m.rid; delete m.ridUp; delete m.ridErr; delete m.ridSharedAt; delete pending[m.id]; save(); M.putMember(m); }
      return r;
    },
    drop: function (rid) { if (rid) AI.delLog(rid); },
    flush: flush,
    // 앱을 열 때·인터넷이 다시 연결될 때: 못 올린 것을 올린다
    resume: function () { return load().then(function () { if (Object.keys(pending).length) return flush(); }); }
  };
  try { g.addEventListener('online', function () { Live.resume(); }); } catch (e) { }
})(typeof window !== 'undefined' ? window : globalThis);
