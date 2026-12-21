/* 내셔널짐 PT 수업일지 — 기기 저장소(IndexedDB). 이름은 모두 ngpt_ 로 시작해 다른 앱 자료와 섞이지 않는다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB_NAME = 'ngpt_db', VER = 1;
  var STORES = ['members', 'sessions', 'inbody', 'ledger', 'kv', 'audio'];
  var _db = null, _mem = null;
  // 다른 창이 이어받은 뒤에는 이 창의 옛 내용이 저장소를 덮어쓰지 않게 쓰기를 멈춘다(아직 글로 못 바꾼 녹음 조각만 예외)
  var frozen = false;
  function held(s) { return frozen && s !== 'audio'; }

  function memStore() {
    var m = {}; STORES.forEach(function (s) { m[s] = new Map(); });
    return m;
  }
  function keyOf(store, o) { return store === 'kv' ? o.key : o.id; }

  function open() {
    if (_db) return Promise.resolve(_db);
    if (_mem) return Promise.reject(new Error('mem'));
    return new Promise(function (res, rej) {
      var rq;
      try { rq = g.indexedDB.open(DB_NAME, VER); } catch (e) { rej(e); return; }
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
        _db = rq.result;
        _db.onversionchange = function () { try { _db.close(); } catch (e) { } _db = null; };
        res(_db);
      };
      rq.onerror = function () { rej(rq.error || new Error('idb')); };
      rq.onblocked = function () { rej(new Error('blocked')); };
    });
  }

  function tx(store, mode, fn) {
    return open().then(function (d) {
      return new Promise(function (res, rej) {
        var t, out;
        try { t = d.transaction(store, mode); out = fn(t.objectStore(store)); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && typeof out === 'object' && 'result' in out ? out.result : out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('tx')); };
      });
    }, function (e) {
      // IndexedDB 를 못 쓰는 브라우저(일부 사생활 보호 모드) → 화면을 닫으면 사라지는 임시 저장
      if (!_mem) { _mem = memStore(); NG.DB.memOnly = true; }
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

  // 그 기기·그 주소에만 두는 값: 오늘 사용량, 내셔널짐 주소 확인 결과, CRM 연결(열쇠 포함)
  var DEVICE_KV = ['budget', 'pubOk', 'crm', 'ib', 'ibHide'];
  async function keepDevice() {
    var out = [];
    for (var i = 0; i < DEVICE_KV.length; i++) { var r = await DB.get('kv', DEVICE_KV[i]).catch(function () { }); if (r) out.push(r); }
    return out;
  }
  var DB = NG.DB = {
    memOnly: false,
    open: function () { return open().then(function () { return true; }, function () { if (!_mem) { _mem = memStore(); DB.memOnly = true; } return false; }); },
    get: function (s, id) { return tx(s, 'readonly', function (st) { return st.get(id); }); },
    all: function (s) { return tx(s, 'readonly', function (st) { return st.getAll(); }).then(function (r) { return r || []; }); },
    put: function (s, o) { if (held(s)) return Promise.resolve(); return tx(s, 'readwrite', function (st) { return st.put(o); }); },
    del: function (s, id) { if (frozen) return Promise.resolve(); return tx(s, 'readwrite', function (st) { return st.delete(id); }); },
    clear: function (s) { if (frozen) return Promise.resolve(); return tx(s, 'readwrite', function (st) { return st.clear(); }); },
    freeze: function () { frozen = true; },
    kvGet: function (key) { return DB.get('kv', key).then(function (r) { return r ? r.val : undefined; }); },
    kvSet: function (key, val) { return DB.put('kv', { key: key, val: val }); },
    exportAll: async function () {
      var out = { app: 'ngpt', ver: 1, at: new Date().toISOString(), data: {} };
      var names = ['members', 'sessions', 'inbody', 'ledger', 'kv'];
      for (var i = 0; i < names.length; i++) out.data[names[i]] = await DB.all(names[i]);
      // 오늘 사용량(하루 요청 한도)은 그 기기의 것이라 백업에 담지 않는다
      // CRM 연결 열쇠·주소 확인 결과도 그 기기(그 주소)의 것이라 담지 않는다
      out.data.kv = out.data.kv.filter(function (r) { return r && DEVICE_KV.indexOf(r.key) < 0 && !/^mq:/.test(String(r.key)); });
      return out;
    },
    importAll: async function (dump) {
      if (!dump || dump.app !== 'ngpt' || !dump.data) throw new Error('이 앱의 백업 파일이 아닙니다');
      var names = ['members', 'sessions', 'inbody', 'ledger', 'kv'];
      // 백업을 가져오거나 자료를 지워도 이 기기의 오늘 사용량은 그대로 둔다(한도를 되돌리는 길이 되지 않게)
      var keep = await keepDevice();
      for (var i = 0; i < names.length; i++) {
        var n = names[i], rows = dump.data[n];
        if (!Array.isArray(rows)) continue;
        await DB.clear(n);
        for (var j = 0; j < rows.length; j++) { if (n === 'kv' && rows[j] && DEVICE_KV.indexOf(rows[j].key) >= 0) continue; await DB.put(n, rows[j]); }
      }
      for (var k = 0; k < keep.length; k++) await DB.put('kv', keep[k]);
      return true;
    },
    wipe: async function () {
      var keep = await keepDevice();
      for (var i = 0; i < STORES.length; i++) await DB.clear(STORES[i]);
      for (var k = 0; k < keep.length; k++) await DB.put('kv', keep[k]);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
