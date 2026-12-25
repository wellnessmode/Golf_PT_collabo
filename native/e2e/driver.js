/* 설치형 앱 시험의 운전 글: serve.js 가 수업일지 화면(pt/)의 맨 앞에 넣는다. 사람처럼 단추를 누르고, 1초마다 상태를 서버에 알린다.
 * 할 일은 서버의 /__do?k=<이름> 으로 받는다: start 수업 시작 · end 수업 종료 · wipe 웹 저장소가 통째로 지워진 뒤 다시 열기 · sum 지금까지의 내용 · reload 화면 새로 읽기 */
(function () {
  'use strict';
  var E = window.__E2E || { hosts: [], mid: '' }, real = window.fetch, busy = false, born = Date.now();
  // 저장 서버로 가는 요청을 시험 서버로 돌린다(tests/pt/e2e/lib.js 의 shim 과 같다)
  window.fetch = function (input, init) {
    var u; try { u = new URL(typeof input === 'string' ? input : input.url || String(input), location.href); } catch (e) { return real.apply(window, arguments); }
    if (E.hosts.indexOf(u.host) < 0) return real.apply(window, arguments);
    var h = new Headers((init && init.headers) || {}); h.set('x-mock-host', u.host);
    return real.call(window, location.origin + '/__w' + u.pathname + u.search, Object.assign({}, init, { headers: h }));
  };
  function say(o) { return real.call(window, '/__say', { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); }).catch(function () { return {}; }); }
  window.addEventListener('error', function (e) { say({ k: 'error', msg: String(e.message).slice(0, 300), at: String(e.filename || '').split('/').pop() + ':' + e.lineno }); });
  window.addEventListener('unhandledrejection', function (e) { say({ k: 'error', msg: 'promise ' + String((e.reason && e.reason.stack) || e.reason).slice(0, 400) }); });

  function q(s) { return document.querySelector(s); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function until(fn, ms, what) { var end = Date.now() + ms; for (;;) { var v = null; try { v = fn(); } catch (e) { } if (v) return v; if (Date.now() > end) throw new Error(ms / 1000 + '초를 기다려도 오지 않음: ' + what); await sleep(150); } }
  function tap(s) { var e = q(s); if (!e) throw new Error('단추가 없음: ' + s); e.click(); }
  function NGok() { return window.NG && NG.S && NG.S.ready && q('#app main.page:not(.boot)'); }
  function lesson() { return NG.S.sessions.filter(function (s) { return s.memberId === E.mid; }).sort(function (a, b) { return a.createdAt - b.createdAt; }).pop() || null; }
  function sheet() { var r = q('#sheet-root'); return r ? r.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) : ''; }
  function toast() { var r = q('#toast-root'); return r ? r.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; }
  function has(n) { return NG.Rec && typeof NG.Rec[n] === 'function'; }

  function look() {
    var o = { k: 'tick', vis: document.visibilityState === 'visible', up: Math.round((Date.now() - born) / 1000), boot: !!NGok(), busy: busy };
    if (!o.boot) return o;
    var s = lesson(), R = NG.Rec;
    o.page = location.hash.split('/')[1] || ''; o.on = !!R.isOn(); o.native = !!R.native; o.sync = has('syncing') ? !!R.syncing() : false; o.db = has('levelInfo') ? R.levelInfo().db : null;
    if (s) { o.st = s.status; o.seq = s.seq || 0; o.ok = s.sttOk || 0; o.ai = s.aiState || ''; o.wait = has('isOn') && NG.pendingOf ? NG.pendingOf(s.id) : 0; o.gap = (s.gapMs || 0) + (s.gapLive || 0); }
    o.bar = (q('#recbar') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim().slice(0, 120); o.sheet = sheet(); o.toast = toast();
    return o;
  }
  function sum() {
    var s = lesson(); if (!s) return { k: 'sum', none: 1 };
    return { k: 'sum', st: s.status, ai: s.aiState, startAt: s.startAt, endAt: s.endAt || 0, seq: s.seq || 0, ok: s.sttOk || 0, gapMs: s.gapMs || 0, dead: s.sttDead || 0,
      tx: (s.tx || []).map(function (x) { return [Math.round((x.at || 0) / 100) / 10, Math.round((x.dur || 0) / 100) / 10]; }),
      ex: (s.entries || []).map(function (x) { return x.name; }) };
  }
  var DO = {
    start: async function () {
      tap('[data-act="startFor"][data-id="' + E.mid + '"]');
      try { await until(function () { return /^#\/lesson\//.test(location.hash) && q('#recbar'); }, 10000, '수업 화면'); await until(function () { return NG.Rec.isOn(); }, 20000, '녹음 켜짐'); }
      catch (e) { return say({ k: 'fail', what: 'start', msg: String(e.message), sheet: sheet(), toast: toast() }); }
      var i = has('info') ? NG.Rec.info() : {};
      return say({ k: 'rec-on', native: !!NG.Rec.native, label: String((i && i.label) || '').slice(0, 60), nat: window.NGNative ? NGNative.os + ' ' + NGNative.v : '' });
    },
    end: async function () {
      try {
        tap('[data-act="endLesson"]'); await sleep(700);
        var g = q('#sheet-root [data-act="endGo"][data-v="deduct"]'); if (g) g.click();
        await until(function () { return /^#\/review\//.test(location.hash) && q('#ai-card'); }, 60000, '일지 검토 화면');
        say({ k: 'ended' });
        await until(function () { return /^(ok|fail|empty)$/.test(lesson().aiState || ''); }, 180000, 'AI 정리');
      } catch (e) { return say({ k: 'fail', what: 'end', msg: String(e.message), sheet: sheet(), toast: toast() }); }
      var r = sum(); r.k = 'done'; return say(r);
    },
    // 안드로이드는 폰의 빈 공간이 모자라면 웹 화면의 저장소를 통째로 지운다. 그때처럼 비우고 새로 연다(적어 둔 localStorage 는 남는다)
    wipe: async function () {
      var k = function () { return (NG.kept && NG.kept().at) || 0; }, s = lesson();
      try { await until(function () { return k() > (s.endAt || 0); }, k() ? 60000 : 45000, '자료의 사본'); } catch (e) { if (k()) throw e; return say({ k: 'wiped', at: 0 }); }
      await say({ k: 'wiped', at: k(), members: NG.S.members.length, sessions: NG.S.sessions.length, left: NG.M.pack(E.mid).remain });
      await new Promise(function (res, rej) {
        var r = indexedDB.open('ngpt_db'); r.onerror = rej;
        r.onsuccess = function () { var d = r.result, l = [].slice.call(d.objectStoreNames), t = d.transaction(l, 'readwrite'); l.forEach(function (n) { t.objectStore(n).clear(); }); t.oncomplete = function () { d.close(); res(); }; t.onerror = rej; };
      });
      location.href = '/pt/?again=' + Date.now();
    },
    sum: function () { return say(sum()); },
    reload: function () { return say({ k: 'reload' }).then(function () { location.reload(); }); }
  };
  async function step() {
    var r = await say(look());
    if (r && r.todo && DO[r.todo] && !busy) { busy = true; try { await DO[r.todo](); } catch (e) { say({ k: 'fail', what: r.todo, msg: String((e && e.message) || e) }); } busy = false; }
  }
  document.addEventListener('visibilitychange', function () { say({ k: 'vis', v: document.visibilityState }); });
  document.addEventListener('DOMContentLoaded', function () { until(NGok, 30000, '앱 첫 화면').then(function () { var w = NG.kept ? NG.kept().was : null; say({ k: 'ready', ver: NG.VER, ua: navigator.userAgent.slice(-90), nat: !!window.NGNative, members: NG.S.members.length, sessions: NG.S.sessions.length, left: NG.S.members.length ? NG.M.pack(E.mid).remain : null, was: w }); }, function (e) { say({ k: 'fail', what: 'boot', msg: String(e.message) }); }); });
  // 할 일을 하는 동안에도(정리를 기다리는 동안) 상태는 계속 알린다
  setInterval(step, 1000);
})();
