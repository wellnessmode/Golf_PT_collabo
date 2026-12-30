/* 아이폰의 사파리로 연 화면(flow-zzf, flow-zzg). 흉내인 것: 이름표(userAgent), 화면이 꺼짐(visibilityState), 전화(마이크의 muted), 폰이 화면을 말없이 닫음(__kill: 떠난다는 말을 앱이 듣지 못한다) */
'use strict';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const install = (t) => t.ctx.addInitScript((a) => {
  Object.defineProperty(navigator, 'userAgent', { get: () => a.ua });
  const bc = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, b) => { const x = new URL(u, location.href); return bc(a.hosts.indexOf(x.host) < 0 ? u : location.origin + '/__w' + x.pathname, b); };   // 맡겨 보내는 것도 흉내 서버로
  ['pagehide', 'visibilitychange', 'freeze', 'beforeunload'].forEach((k) => window.addEventListener(k, (e) => { if (window.__kill) e.stopImmediatePropagation(); }, true));
  window.__hide = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); };
  if (!navigator.mediaDevices) return;
  const m = navigator.mediaDevices, gum = m.getUserMedia.bind(m), all = []; let off = false; const set = (x) => { Object.defineProperty(x, 'muted', { configurable: true, get: () => off }); };
  m.getUserMedia = async (c) => { const s = await gum(c); s.getAudioTracks().forEach((x) => { all.push(x); set(x); }); return s; };
  window.__call = (v) => { off = v; all.forEach((x) => { if (x.readyState === 'live') x.dispatchEvent(new Event(v ? 'mute' : 'unmute')); }); };
}, { ua: UA, hosts: Object.values(t.hosts).filter(Boolean) });
module.exports = { UA, install };
