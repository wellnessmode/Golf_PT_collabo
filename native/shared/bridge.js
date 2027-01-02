/* 설치형 PT 앱과 웹 화면(pt/)을 잇는 다리. 두 앱이 문서가 시작될 때 넣는다(약속은 native/README.md).
   앱이 넣을 때 __OS__ 를 android 또는 ios 로 바꾼다.
   웹 → 앱: 아이폰은 webkit.messageHandlers.NGNativeHost, 안드로이드는 NGNativeHost(WebMessageListener). 앱 → 웹: NGNative._in(글) */
(function (g) {
  'use strict';
  if (g.NGNative || g.top !== g) return;
  var seq = 0, wait = {}, subs = [];
  function post(m) {
    var h = g.webkit && g.webkit.messageHandlers && g.webkit.messageHandlers.NGNativeHost;
    if (h) { h.postMessage(m); return; }
    g.NGNativeHost.postMessage(JSON.stringify(m));
  }
  function take(m) {
    if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
    if (!m || typeof m !== 'object') return;
    if (m.ev) { subs.slice().forEach(function (f) { try { f(m.ev, m.d || {}); } catch (e) { } }); return; }
    var w = wait[m.id]; if (!w) return;
    delete wait[m.id];
    if (m.err) { var er = new Error(m.msg || m.err); er.code = m.err; w[1](er); } else w[0](m.r);
  }
  g.NGNative = {
    v: 1, os: '__OS__',
    call: function (name, args) {
      return new Promise(function (ok, no) {
        var id = ++seq; wait[id] = [ok, no];
        try { post({ id: id, m: String(name), a: args || {} }); } catch (e) { delete wait[id]; e.code = 'err'; no(e); }
      });
    },
    on: function (f) { if (typeof f === 'function' && subs.indexOf(f) < 0) subs.push(f); },
    off: function (f) { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); },
    _in: take
  };
  if (g.NGNativeHost && 'onmessage' in g.NGNativeHost) g.NGNativeHost.onmessage = function (e) { take(e.data); };
})(window);
