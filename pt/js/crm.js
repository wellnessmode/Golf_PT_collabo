/* 내셔널짐 PT 수업일지 — 내셔널짐 CRM 수업 횟수 맞추기
   설정에서 CRM 주소와 연결 열쇠를 넣고, 회원 정보에 CRM 회원번호를 넣은 회원만 주고받는다.
   - 보내기: 수업이 확정되어 1회 차감되거나, 확정을 되돌리거나 지워 차감이 취소될 때 CRM에 알린다(못 보내면 모아 두었다가 다시 보낸다).
   - 받기: 회원 화면을 열 때 CRM의 등록·사용·남은 횟수를 읽어, 등록 횟수가 다르면 이 앱의 등록 횟수를 CRM에 맞춘다.
   CRM 쪽이 받아야 하는 모양은 pt/CRM-연동-명세.md 에 있다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var DB = NG.DB, M = NG.M, S = NG.S;
  var ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
  var cfg = null, out = {}, loaded = null, ready = false, outT = null, busy = false, again = false, timer = null, pulled = {};
  var PULL_GAP = 5 * 60000;

  // 읽지 못하면 '없음'으로 보지 않고 실패로 돌려준다(다음에 부르면 다시 읽는다)
  function load() {
    if (!loaded) {
      var p = loaded = Promise.all([DB.kvGet('crm'), DB.kvGet('crmOut')]).then(function (v) {
        ready = true;
        if (v[0] && typeof v[0] === 'object') cfg = v[0];
        if (v[1] && typeof v[1] === 'object') out = Object.assign({}, v[1], out);   // 읽기 전에 생긴 것을 남긴다(같은 수업이면 새것이 맞다)
      });
      p.catch(function () { if (loaded === p) loaded = null; });
    }
    return loaded;
  }
  // 저장해 둔 목록을 읽은 뒤에 적는다(읽기 전에 적으면 앞서 남은 것을 덮어쓴다). 읽지 못했으면 적지 않고 두었다가 다시 해 본다.
  function saveOut() {
    return load().then(function () { return DB.kvSet('crmOut', out).catch(function () { }); }, function () {
      if (!outT && !DB.frozen) outT = setTimeout(function () { outT = null; saveOut(); }, 10000);
    });
  }
  function base() { return cfg && cfg.url ? String(cfg.url).replace(/\/+$/, '') : ''; }
  function on() { return !!(base() && cfg.key); }
  function linked(m) { return !!(m && !m.sample && m.crmId && ID_RE.test(m.crmId)); }
  function iso(t) { return t ? new Date(t).toISOString() : null; }
  function last4(p) { var d = String(p || '').replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; }

  async function req(method, path, body) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    try {
      var r = await fetch(base() + path, {
        method: method, cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined,
        headers: Object.assign({ 'Authorization': 'Bearer ' + cfg.key }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
      var data = null; try { data = await r.json(); } catch (e) { }
      return { status: r.status, ok: r.ok, data: data };
    } catch (e) { return { status: 0, ok: false, data: null }; }
    finally { if (tm) clearTimeout(tm); }
  }
  function why(st) {
    return st === 0 ? 'CRM에 연결하지 못함(인터넷·주소 확인)' : st === 401 || st === 403 ? '연결 열쇠가 맞지 않음(' + st + ')' : st === 404 ? 'CRM이 이 기능을 아직 받지 않거나 회원번호가 없음(404)' : 'CRM 오류(' + st + ')';
  }

  async function flush() {
    try { await load(); } catch (e) { return; }
    if (!on() || DB.frozen) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        var ids = Object.keys(out);
        for (var i = 0; i < ids.length && !DB.frozen; i++) {
          var ev = out[ids[i]]; if (!ev || ev.stop) continue;
          var r = await req('POST', '/pt/lesson', ev.body);
          var cur = out[ids[i]];
          if (!cur || cur.body.event_id !== ev.body.event_id) continue;   // 보내는 사이 새 상태가 들어왔다
          if (r.ok) { delete out[ids[i]]; }
          else if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) { cur.err = why(r.status); cur.stop = true; }
          else cur.err = why(r.status);
          saveOut();
          if (r.status === 0 || r.status >= 500) break;   // 연결이 안 되면 나머지는 다음에
        }
      } while (again);
    } finally { busy = false; }
    if (CRM.onChange) try { CRM.onChange(); } catch (e) { }
  }
  function later(ms) { clearTimeout(timer); timer = setTimeout(function () { flush(); }, ms); }

  var CRM = NG.CRM = {
    onChange: null,
    ID_RE: ID_RE,
    load: load,
    on: on,
    linked: linked,
    conf: function () { return cfg ? { url: cfg.url || '', hasKey: !!cfg.key } : { url: '', hasKey: false }; },
    // 주소는 https 만. 열쇠는 빈칸이면 그대로 둔다.
    setConf: async function (url, key) {
      await load();
      url = String(url || '').trim();
      if (url && !/^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(url)) return { ok: false, why: 'CRM 주소는 https:// 로 시작해야 합니다' };
      var next = { url: url.replace(/\/+$/, ''), key: key ? String(key).trim() : (cfg && cfg.key) || '' };
      if (!next.url) next = { url: '', key: '' };
      cfg = next;
      await DB.kvSet('crm', cfg);
      return { ok: true };
    },
    ping: async function () { await load(); if (!on()) return { ok: false, why: '주소와 열쇠를 넣으세요' }; var r = await req('GET', '/pt/ping'); return r.ok ? { ok: true } : { ok: false, why: why(r.status) }; },
    // 수업 차감 상태가 바뀌었을 때(확정=차감, 되돌림·삭제=차감 취소). 회원번호가 있는 회원만.
    lesson: function (s, used) {
      var m = s && M.member(s.memberId);
      if (!linked(m) || s.imp) return;
      var at = Date.now();
      out[s.id] = {
        body: {
          event_id: s.id + ':' + at, session_id: s.id, used: !!used,
          member: { crm_id: m.crmId, name: m.name || '', phone_last4: last4(m.phone) },
          lesson_no: M.lessonNo(s).no || s.no || null, started_at: iso(s.startAt), ended_at: iso(s.endAt),
          method: (s.confirm && s.confirm.m) || null, trainer: s.trainer || S.set.trainer || '', branch: s.branch || S.set.branch || '', at: iso(at)
        }
      };
      saveOut();
      load().then(function () { if (on()) later(1500); }, function () { });
    },
    pendingCount: function () { return Object.keys(out).length; },
    // 보내려고 기다리는 것의 수(app.js 의 goOn 이 본다). CRM 이 거절한 것(stop)은 트레이너가 다시 보낸다.
    waiting: function () { return !ready ? 1 : on() ? Object.keys(out).filter(function (k) { return out[k] && !out[k].stop; }).length : 0; },
    stuck: function () { return Object.keys(out).map(function (k) { return out[k]; }).filter(function (e) { return e && e.err; }); },
    retry: async function () { Object.keys(out).forEach(function (k) { if (out[k]) { delete out[k].stop; delete out[k].err; } }); saveOut(); await flush(); },
    flush: flush,
    // CRM의 횟수 읽기. 등록 횟수가 다르면 이 앱의 등록 횟수를 CRM에 맞추는 줄을 하나 넣는다.
    pull: async function (mid, force) {
      await load();
      var m = M.member(mid);
      if (!on() || !linked(m)) return null;
      if (!force && pulled[mid] && Date.now() - pulled[mid] < PULL_GAP) return m.crm || null;
      pulled[mid] = Date.now();
      var r = await req('GET', '/pt/member/' + encodeURIComponent(m.crmId));
      m = M.member(mid); if (!m) return null;
      var d = r.data;
      if (!r.ok || !d || typeof d !== 'object' || !isFinite(d.total)) { m.crm = Object.assign({}, m.crm || {}, { err: why(r.ok ? 422 : r.status), at: Date.now() }); M.putMember(m); return m.crm; }
      var total = Math.max(0, Math.min(10000, Math.round(+d.total))), used = isFinite(d.used) ? Math.round(+d.used) : null, remain = isFinite(d.remaining) ? Math.round(+d.remaining) : null;
      var p = M.pack(mid);
      if (total !== p.total) {
        M.addLedger(mid, 'add', total - p.total, 'CRM 등록 횟수에 맞춤(' + p.total + '→' + total + ')');
        if (NG.Cnt) NG.Cnt.log('crm', m, { was: { t: p.total, u: p.used }, to: NG.Cnt.now(mid) });   // 대표가 한자리에서 본다(count.js)
      }
      m.crm = { total: total, used: used, remain: remain, at: Date.now() };
      M.putMember(m);
      return m.crm;
    },
    resume: function () { return load().then(function () { if (on() && Object.keys(out).length) return flush(); }, function () { }); }
  };
  try { g.addEventListener('online', function () { if (NG.S && NG.S.ready) CRM.resume(); }); } catch (e) { }   // 자료를 되살리는 동안에는 저장소의 값을 읽지 않는다(앱이 다 열리면 스스로 잇는다)
  NG.F = NG.F || {}; NG.F.crm = '2.2.4';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
