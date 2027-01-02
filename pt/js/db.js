/* 내셔널짐 PT 수업일지 — 기기 저장소(IndexedDB). 이름은 모두 ngpt_ 로 시작해 다른 앱 자료와 섞이지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB_NAME = 'ngpt_db', VER = 1;
  var STORES = ['members', 'sessions', 'inbody', 'ledger', 'kv', 'audio'];
  var _db = null, _mem = null, _was = false, _opening = null;   // _was = 이 창에서 저장소가 한 번이라도 열렸다
  var OPEN_MS = 6000, GET_MS = 8000, LIST_MS = 40000, WRITE_MS = 15000, ALL_MS = 120000, RETRY_MS = 5000, FIRST = [500, 1000, 2000];
  // 다른 창이 이어받은 뒤에는 이 창의 옛 내용이 저장소를 덮어쓰지 않게 쓰기를 멈춘다(아직 글로 못 바꾼 녹음 조각만 예외)
  var frozen = false;
  function held(s) { return frozen && s !== 'audio'; }

  function memStore() {
    var m = {}; STORES.forEach(function (s) { m[s] = new Map(); });
    return m;
  }
  function keyOf(store, o) { return store === 'kv' ? o.key : o.id; }

  // 이 폰에서 이 앱을 쓴 적이 있는가. 있으면 저장소가 안 열려도 임시 저장으로 시작하지 않는다(자료가 모두 사라진 것처럼 보이고, 그 뒤에 적은 것은 정말 사라진다).
  // ngpt_used: 저장소가 한 번이라도 열렸다 · ngpt_mem: 저장소를 못 쓰는 창이라 임시 저장으로 쓰고 있다(로그인 자국만으로 '쓰던 폰'이라고 보지 않게)
  function mark(k, del) { try { if (del) g.localStorage.removeItem(k); else if (g.localStorage.getItem(k) !== '1') g.localStorage.setItem(k, '1'); } catch (e) { } }
  function usedBefore() { try { var l = g.localStorage; return !!(l.getItem('ngpt_used') || (l.getItem('ngpt_auth') && !l.getItem('ngpt_mem'))); } catch (e) { return false; } }
  // 이 창에서 처음 여는 것: 잠깐 안 열리는 때가 있어 세 번 더 해 본다. 저장소가 아예 없는 브라우저는 바로 안다.
  async function first() {
    for (var i = 0; ; i++) {
      try { var d = await connect(); mark('ngpt_used'); mark('ngpt_mem', true); return d; }
      catch (e) {
        if (i < FIRST.length && g.indexedDB) { await new Promise(function (r) { setTimeout(r, FIRST[i]); }); if (_db) return _db; continue; }
        if (!_was && !usedBefore()) { _mem = memStore(); DB.memOnly = true; mark('ngpt_mem'); }
        throw e;
      }
    }
  }
  function open() {
    if (_db) return Promise.resolve(_db);
    if (_mem) return Promise.reject(new Error('mem'));
    if (_opening) return _opening;
    var p = _opening = _was ? connect() : first(), end = function () { if (_opening === p) _opening = null; };
    p.then(end, end);
    return p;
  }
  // iOS 26.4 까지: 폰이 웹 엔진의 저장 프로세스를 끄면, 살아 있는 이 문서의 indexedDB 는 앱을 다시 열 때까지 열리지 않는다(WebKit 309386). 새 문서의 것은 열린다: 보이지 않는 빈 틀 하나를 두고 그 안의 것을 쓴다
  var _idb = null, _frame = null;
  function other() {
    try {
      var d = g.document, f = d.createElement('iframe'), i; f.hidden = true; d.documentElement.appendChild(f); i = f.contentWindow.indexedDB;
      if (_frame) _frame.remove(); _frame = f; _idb = i || null;
    } catch (e) { }
  }
  // two: 새 문서의 것으로 한 번 더 해 보는 참이다
  function connect(two) {
    return new Promise(function (res, rej) {
      var rq;
      setTimeout(function () { rej(new Error('저장소가 열리지 않습니다')); }, OPEN_MS);   // 폰이 끝내 답하지 않으면 다음에 다시 해 본다
      try { rq = (_idb || g.indexedDB).open(DB_NAME, VER); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = function () {
        var d = rq.result;
        if (!d.objectStoreNames.contains('members')) d.createObjectStore('members', { keyPath: 'id' });
        ['sessions', 'inbody', 'ledger'].forEach(function (n) {
          if (!d.objectStoreNames.contains(n)) { var s = d.createObjectStore(n, { keyPath: 'id' }); s.createIndex('memberId', 'memberId'); }
        });
        if (!d.objectStoreNames.contains('audio')) { var a = d.createObjectStore('audio', { keyPath: 'id' }); a.createIndex('sessionId', 'sessionId'); }
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'key' });
      };
      rq.onsuccess = function () {
        var d = rq.result; if (_mem || _db) { try { d.close(); } catch (e) { } res(_db || d); return; }   // 기다리다 그만둔 뒤에 늦게 열린 것
        _db = d; _was = true;
        d.onversionchange = function () { try { d.close(); } catch (e) { } drop(d); };
        d.onclose = function () { drop(d); };   // 폰이 연결을 끊었다: 다음에 쓸 때 다시 맺는다
        res(d);
      };
      rq.onerror = function () { if (_was && !two) { other(); connect(true).then(res, rej); return; } rej(rq.error || new Error('idb')); };   // 한 번 열렸던 저장소다
      rq.onblocked = function () { rej(new Error('blocked')); };
    });
  }
  function drop(d) { if (_db === d) _db = null; }
  function once(d, store, mode, fn, ms) {
    return new Promise(function (res, rej) {
      var t, out, w = null;
      function no(e) { clearTimeout(w); rej(e); }
      try { t = d.transaction(store, mode); } catch (e) { e = e || new Error('tx'); try { e._again = e.name !== 'NotFoundError'; } catch (x) { } no(e); return; }
      try { out = fn(t.objectStore(store)); } catch (e2) { try { e2._never = /^(DataError|DataCloneError)$/.test(e2.name); } catch (x) { } no(e2); return; }
      if (mode === 'readwrite') {
        if (t.commit) { try { t.commit(); } catch (e3) { } }   // 더 쓸 것이 없다고 바로 알린다: 누르자마자 앱을 닫아도 이 한 건이 남는다(알리지 않으면 화면이 답을 받은 뒤에야 끝난다)
        w = setTimeout(function () { drop(d); no(new Error('저장이 끝나지 않습니다')); }, ms || WRITE_MS);
      }
      // 읽기도 끝없이 기다리지 않는다: 답이 없으면 그 연결을 버리고 새로 맺어 한 번 더 읽는다(그래도 없으면 실패로 알린다)
      else w = setTimeout(function () { var e = new Error('저장소가 답하지 않습니다'); e._again = true; drop(d); no(e); }, ms || GET_MS);
      t.oncomplete = function () { clearTimeout(w); res(out && typeof out === 'object' && 'result' in out ? out.result : out); };
      t.onerror = t.onabort = function () {
        var e = t.error; if (!e) { try { e = out.error; } catch (x0) { } } e = e || new Error('tx');   // 사파리는 까닭을 요청(out)에만 적어 둔다
        // 연결이 끊겨 멈춘 것이면 다시 맺어 볼 만하다(공간 부족 등은 다시 해도 같다)
        try { if (/^(Error|UnknownError|InvalidStateError|AbortError)$/.test(e.name)) e._again = true; } catch (x) { }
        no(e);
      };
    });
  }
  // ---------- 저장하지 못한 것 ----------
  // 쓰기가 실패하면 여기에 적어 두고 될 때까지 다시 쓴다(부른 쪽에는 그대로 실패를 알린다). 같은 것을 새로 쓰거나 지우면 그것으로 바뀐다.
  // '저장소 번호' → { s, k, o: 적을 것, del: 지우기, n: 몇 번째 쓰기, busy: 부른 쪽의 쓰기가 가는 중, app: app.js 가 스스로 다시 넣는 녹음 구간, full: 공간 부족 }
  // o 는 앱이 쓰고 있는 그 물건이라, 다시 쓸 때는 그때의 내용이 들어간다.
  var todo = {}, newest = {}, seq = 0, tryT = null, tryAt = 0, trying = false;
  function isFull(e) { return !!(e && e.name === 'QuotaExceededError'); }
  // 하나라도 남아 있으면 failing = true. 바뀔 때마다 onWrite(실패인가) 를 부른다.
  function tell() {
    var ks = Object.keys(todo), bad = ks.length > 0, full = ks.some(function (k) { return todo[k].full; });
    if (DB.failing === bad && DB.full === full) return;
    DB.failing = bad; DB.full = full;
    if (DB.onWrite) { try { DB.onWrite(bad); } catch (e) { } }
  }
  // 자료가 바뀔 때마다 바뀐 줄을 알린다(설치형 앱의 사본, keep.js). l = [[저장소, 번호, 지웠나, 줄]…], 통째로 바꿨으면 null
  function tellData(l) { if (DB.onData) { try { DB.onData(l); } catch (e) { } } }
  // 설치형 앱에서만: 사본(keep.js)과 저장소 가운데 어느 줄이 더 새것인지 알 수 있게, 적을 때마다 커지는 번호(u)를 줄에 둔다
  var kvU = {};
  function stamp(s, o) {
    if (!DB.onData || !o || s === 'audio') return;
    o.u = Math.max(Date.now(), ((s === 'kv' ? kvU[o.key] : o.u) || 0) + 1); if (s === 'kv') kvU[o.key] = o.u;
  }
  function doIt(e) { return function (st) { return e.del ? st.delete(e.k) : st.put(e.o); }; }
  function write(e) {
    var id = e.s + ' ' + e.k;
    e.n = newest[id] = ++seq;
    if (todo[id]) { e.busy = true; e.full = todo[id].full; todo[id] = e; }
    if (!e.del) stamp(e.s, e.o);
    tellData([[e.s, e.k, !!e.del, e.o]]);
    return tx(e.s, 'readwrite', doIt(e)).then(function (r) { settle(id, e, null); return r; }, function (err) { settle(id, e, err); throw err; });
  }
  function settle(id, e, err) {
    var last = newest[id] === e.n; if (last) delete newest[id];
    e.busy = false; e.at = Date.now();
    if (!err) { if (todo[id] && todo[id].n <= e.n) delete todo[id]; }
    else if (last && !frozen) {
      if (err._never) delete todo[id];   // 저장할 수 없는 모양이다: 다시 해도 같다
      else { e.full = isFull(err); if (e.s === 'audio' && !e.del) { e.app = true; e.o = null; } todo[id] = e; }
    }
    tell(); later(err ? RETRY_MS : 50);
  }
  function mine() { return Object.keys(todo).filter(function (k) { return !todo[k].app && !todo[k].busy; }); }
  function later(ms) {
    if (frozen || !mine().length || (tryT && tryAt <= Date.now() + ms)) return;
    clearTimeout(tryT); tryAt = Date.now() + ms; tryT = setTimeout(again, ms);
  }
  // 오래 기다린 것부터 다시 쓴다. 큰 것 하나가 안 들어가도 작은 것은 들어가게 이어 가고, 셋이 거듭 안 되면 다음에 한다.
  async function again() {
    tryT = null; if (trying || frozen) return;
    trying = true;
    var ids = mine().sort(function (a, b) { return todo[a].at - todo[b].at; }), bad = 0;
    for (var i = 0; i < ids.length && bad < 3 && !frozen; i++) {
      var id = ids[i], e = todo[id];
      if (!e || e.busy || e.app || Date.now() - e.at < 1000) continue;
      try { await tx(e.s, 'readwrite', still(id, e)); if (todo[id] === e) delete todo[id]; bad = 0; }
      catch (x) { e.at = Date.now(); e.full = isFull(x); bad++; }
      if (!frozen) tell();
    }
    trying = false; later(RETRY_MS);
  }
  function still(id, e) { return function (st) { if (todo[id] === e) return doIt(e)(st); }; }   // 그 사이에 새로 쓴 것이 있으면 옛것을 쓰지 않는다

  function tx(store, mode, fn, ms) {
    return open().then(function (d) {
      return once(d, store, mode, fn, ms).catch(function (e) {
        if (!e || !e._again) throw e;
        // 쓰던 연결이 죽어 있다: 버리고 새로 맺어 한 번 더(하는 일이 모두 한 건짜리라 두 번 해도 같다)
        drop(d); try { d.close(); } catch (x) { }
        return open().then(function (d2) { return once(d2, store, mode, fn, ms); });
      });
    }, function (e) {
      if (!_mem) throw e;   // 되던 저장소가 잠깐 안 열리는 것이다. 임시 저장으로 넘어가면 그 뒤의 자료가 모두 사라진다.
      // IndexedDB 를 못 쓰는 브라우저(일부 사생활 보호 모드) → 화면을 닫으면 사라지는 임시 저장(first 가 정한다)
      var m = _mem[store];
      return fn({
        get: function (k) { return m.get(k); },
        getAll: function () { return Array.from(m.values()); },
        put: function (o) { m.set(keyOf(store, o), o); return keyOf(store, o); },
        delete: function (k) { m.delete(k); },
        clear: function () { m.clear(); }
      });
    });
  }

  // 그 기기·그 주소에만 두는 값: 오늘 사용량, 내셔널짐 주소 확인 결과, CRM 연결(열쇠 포함), 인바디 PC 에서 받은 지난 기록, 횟수 승인에서 아직 보내지 못한 것, 확인 기록을 어디까지 올렸는지와 센터에서 받은 운동 이름
  var DEVICE_KV = ['budget', 'pubOk', 'delQ', 'crm', 'ib', 'ibHide', 'ibPast', 'kpT', 'kpId', 'kpQ', 'dark', 'cnt', 'cntQ', 'look'];
  // 저장소를 통째로 바꾼다. data = { 저장소: [줄…] }. 한 번에 묶어 쓰므로, 도중에 꺼지거나 공간이 모자라면 예전 자료가 그대로 남는다.
  // 백업을 가져오거나 자료를 지워도 이 기기의 값(DEVICE_KV)은 그대로 둔다(오늘 사용량의 한도를 되돌리는 길이 되지 않게).
  // del = { 저장소: [번호…] } 를 주면 비우지 않고, 그 줄만 지우고 data 를 더한다(백업 합치기).
  async function swap(data, del, stay) {   // stay: 남길 kv 줄인가(아직 올리지 못한 사진)
    var names = Object.keys(data); if (frozen || !names.length) return;
    function ours(k) { k = String(k); return DEVICE_KV.indexOf(k) >= 0 || !!(stay && stay(k)); }
    await DB.open();
    if (_mem) {
      names.forEach(function (n) {
        var m = _mem[n];
        (del ? del[n] || [] : Array.from(m.keys()).filter(function (k) { return n !== 'kv' || !ours(k); })).forEach(function (k) { m.delete(k); });
        data[n].forEach(function (o) { m.set(keyOf(n, o), o); });
      });
      return;
    }
    var d = await open(); if (del) names.forEach(function (n) { data[n].forEach(function (o) { stamp(n, o); }); });
    try { await swapOn(d, names, data, del, ours); }
    catch (e) { if (!e || !e._again) throw e; drop(d); await swapOn(await open(), names, data, del, ours); }
    tellData(del ? [].concat.apply([], names.map(function (n) { return (del[n] || []).map(function (k) { return [n, k, true]; }).concat(data[n].map(function (o) { return [n, keyOf(n, o), false, o]; })); })) : null);
    if (del) {   // 방금 쓴 줄의 못 쓴 옛것만 버린다
      names.forEach(function (n) { data[n].map(function (o) { return keyOf(n, o); }).concat(del[n] || []).forEach(function (k) { delete todo[n + ' ' + k]; delete newest[n + ' ' + k]; }); });
      tell(); return;
    }
    // 바꾸기 전 자료의 못 쓴 줄은 버린다(되살아나지 않게)
    [todo, newest].forEach(function (l) { Object.keys(l).forEach(function (id) { var n = id.split(' ')[0]; if (data[n] && !(n === 'kv' && ours(id.slice(3)))) delete l[id]; }); });
    tell();
  }
  function swapOn(d, names, data, del, ours) {
    return new Promise(function (res, rej) {
      var t, err = null, w = null;
      try { t = d.transaction(names, 'readwrite'); } catch (e) { e = e || new Error('tx'); try { e._again = true; } catch (x) { } rej(e); return; }
      function stop(e) { err = err || e; try { t.abort(); } catch (x) { } clearTimeout(w); rej(err); }
      w = setTimeout(function () { stop(new Error('저장이 끝나지 않습니다')); }, ALL_MS);
      t.oncomplete = function () { clearTimeout(w); res(); };
      t.onerror = t.onabort = function () { clearTimeout(w); rej(err || t.error || new Error('tx')); };
      function fill(n, keys) {   // keys: 그 저장소의 모든 이름(골라 지울 때)
        try { var st = t.objectStore(n); if (del) (del[n] || []).forEach(function (k) { st.delete(k); }); else if (keys) keys.forEach(function (k) { if (!ours(k)) st.delete(k); }); else st.clear(); data[n].forEach(function (o) { st.put(o); }); } catch (e) { stop(e); }
      }
      try {
        names.forEach(function (n) {
          if (n !== 'kv' || del) { fill(n); return; }
          var q = t.objectStore('kv').getAllKeys(); q.onsuccess = function () { fill('kv', q.result); };
        });
      } catch (e) { stop(e); }
    });
  }
  // 저장소의 줄에, 아직 저장하지 못한 것까지 얹은 것(백업 파일에는 이것을 담고, 합친 뒤에 다시 읽을 때도 이것을 읽는다)
  async function fresh(s) {
    var rows = await DB.all(s), pend = Object.keys(todo).map(function (k) { return todo[k]; }).filter(function (e) { return e.s === s && !e.app; });
    pend.forEach(function (e) { rows = rows.filter(function (r) { return keyOf(s, r) !== e.k; }); if (!e.del) rows.push(e.o); });
    return rows;
  }
  // 이 파일을 정말 읽을 수 있는가. 폰이 웹 엔진의 저장 프로세스를 끄면 들고 있던 파일은 오류도 없이 빈 것이 된다. 8초 동안 답이 없어도 읽지 못한 것으로 본다
  async function alive(b) {
    var w = null;
    try { return !!(b && (!b.slice || !b.arrayBuffer || (await Promise.race([b.slice(0, 1).arrayBuffer(), new Promise(function (r) { w = setTimeout(function () { r({}); }, GET_MS); })])).byteLength)); }
    catch (e) { return false; } finally { clearTimeout(w); }
  }
  // 저장소에 넣기 전의 파일은 웹 엔진의 저장 프로세스 안에만 있다: 그사이 폰이 그것을 끄면 넣던 것도 들고 있던 것도 함께 사라진다. 들어갈 때까지 내용을 따로 들고 있다가 파일을 다시 만든다(again)
  function hold(b) {
    var raw = null;
    if (b && b.arrayBuffer) b.arrayBuffer().then(function (x) { if (x.byteLength === b.size) raw = x; }, function () { });
    return { again: function () { return raw && raw.byteLength ? new Blob([raw], { type: b.type }) : null; } };
  }
  var DB = NG.DB = {
    memOnly: false, failing: false, full: false, frozen: false, onWrite: null, onData: null,   // failing: 아직 저장하지 못한 것이 있다 · full: 폰 공간이 모자라서 · frozen: 다른 창이 이어받았다
    open: function () { return open().then(function () { return true; }, function () { return false; }); },
    get: function (s, id) { return tx(s, 'readonly', function (st) { return st.get(id); }); },
    all: function (s) { return tx(s, 'readonly', function (st) { return st.getAll(); }, LIST_MS).then(function (r) { return r || []; }); },
    fresh: fresh, alive: alive, hold: hold,
    put: function (s, o) { if (held(s)) return Promise.resolve(); return write({ s: s, k: o ? keyOf(s, o) : '', o: o }); },
    del: function (s, id) { if (frozen) return Promise.resolve(); return write({ s: s, k: id, del: true }); },
    freeze: function () { frozen = DB.frozen = true; clearTimeout(tryT); tryT = null; todo = {}; newest = {}; tell(); },
    // 아직 저장하지 못한 것이 있으면 그것(다른 저장소는 fresh 가 한다). 저장소에 정말 있는 것만 보려면 get('kv', …)
    kvGet: function (key) {
      function val(e) { return e.del ? undefined : e.o.val; }
      var id = 'kv ' + key; if (todo[id]) return Promise.resolve(val(todo[id]));
      return DB.get('kv', key).then(function (r) { if (todo[id]) return val(todo[id]); if (r && r.u > (kvU[key] || 0)) kvU[key] = r.u; return r ? r.val : undefined; });
    },
    kvSet: function (key, val) { return DB.put('kv', { key: key, val: val }); },
    // 저장소에 들어갔다고 아직 말할 수 없는 줄들: 폰이 받지 못해 다시 쓰려고 들고 있는 것과 지금 쓰고 있는 것 [[저장소, 번호, 지우기인가]…]
    // 사본(keep.js)에 담지 않는 것(녹음·사진·인바디의 지난 기록)과 keep.js 가 스스로 적는 것, 사용량은 뺀다
    unsaved: function () {
      return Object.keys(Object.assign({}, newest, todo)).map(function (id) { var i = id.indexOf(' '), e = todo[id]; return [id.slice(0, i), id.slice(i + 1), !!e && !!e.del]; })
        .filter(function (x) { return x[0] !== 'audio' && !(x[0] === 'kv' && /^(mq:|kp[TIQ]|budget$|pubOk$|ibPast$)/.test(x[1])); });
    },
    // 사본으로 다시 채울 때(keep.js): 있는 줄의 번호들 · 여러 줄을 한 번에 넣기(onData 를 부르지 않는다)
    keys: function (s) { return tx(s, 'readonly', function (st) { return st.getAllKeys(); }, LIST_MS).then(function (r) { return r || []; }); },
    fill: function (s, rows) { if (frozen) return Promise.resolve(); return tx(s, 'readwrite', function (st) { rows.forEach(function (o) { st.put(o); }); }, ALL_MS); },
    exportAll: async function () {
      var out = { app: 'ngpt', ver: 1, at: new Date().toISOString(), data: {} };
      var names = ['members', 'sessions', 'inbody', 'ledger', 'kv'];
      for (var i = 0; i < names.length; i++) out.data[names[i]] = await fresh(names[i]);
      // 오늘 사용량(하루 요청 한도)은 그 기기의 것이라 백업에 담지 않는다
      // CRM 연결 열쇠·주소 확인 결과도 그 기기(그 주소)의 것이라 담지 않는다
      out.data.kv = out.data.kv.filter(function (r) { return r && DEVICE_KV.indexOf(r.key) < 0 && !/^mq:/.test(String(r.key)); });
      return out;
    },
    importAll: async function (dump, stay) {
      if (!dump || dump.app !== 'ngpt' || !dump.data) throw new Error('이 앱의 백업 파일이 아닙니다');
      var names = ['members', 'sessions', 'inbody', 'ledger', 'kv'];
      var data = {};
      names.forEach(function (n) { if (Array.isArray(dump.data[n])) data[n] = dump.data[n].filter(function (r) { return r && keyOf(n, r) != null && !(n === 'kv' && (DEVICE_KV.indexOf(r.key) >= 0 || /^mq:/.test(String(r.key)))); }); });
      await swap(data, null, stay);
      return true;
    },
    // 여러 저장소에 한 번에 더하고 지운다: 모두 저장되거나 하나도 저장되지 않는다
    merge: function (put, del) { return swap(put, del || {}); },
    wipe: function () { var data = {}; STORES.forEach(function (n) { data[n] = []; }); return swap(data); }
  };
  NG.F = NG.F || {}; NG.F.db = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
