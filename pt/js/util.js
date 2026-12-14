/* 내셔널짐 PT 수업일지 — 공통 도구 (화면·리포트 페이지 공용) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  NG.VER = '1.0.0';
  var U = NG.U = {};

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  U.uid = function (p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  U.pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  U.ymd = function (d) { d = new Date(d); return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()); };
  U.hm = function (d) { d = new Date(d); return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
  U.mdw = function (d) { d = new Date(d); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DOW[d.getDay()] + ')'; };
  U.ymdw = function (d) { d = new Date(d); return d.getFullYear() + '.' + U.pad(d.getMonth() + 1) + '.' + U.pad(d.getDate()) + '(' + DOW[d.getDay()] + ')'; };
  U.clock = function (sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return U.pad(m) + ':' + U.pad(s); };
  U.num = function (v) {
    if (v === '' || v == null) return null;
    var n = parseFloat(String(v).replace(/,/g, ''));
    return isFinite(n) ? n : null;
  };
  U.fnum = function (n) {
    if (n == null || n === '') return '';
    var x = Math.round(Number(n) * 100) / 100;
    return isFinite(x) ? String(x) : '';
  };
  U.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  U.lines = function (s) { return String(s || '').split(/\n+/).map(function (x) { return x.replace(/^\s*[-•·*]\s*/, '').trim(); }).filter(Boolean); };

  // 초성 검색
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  U.chosung = function (s) {
    s = String(s || ''); var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) o += CHO[Math.floor((c - 0xAC00) / 588)]; else o += s[i];
    }
    return o;
  };
  U.norm = function (s) { return String(s || '').toLowerCase().replace(/[\s\-·_()\/.,]/g, ''); };
  U.isCho = function (s) { return /^[ㄱ-ㅎ]+$/.test(s); };

  // ---------- 리포트 링크: 자료를 주소의 # 뒤에 담는다(서버로 전송되지 않음) ----------
  function b64uEnc(bytes) {
    var bin = ''; for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64uDec(str) {
    str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '=';
    var bin = atob(str), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function pipe(bytes, stream) {
    var rs = new Blob([bytes]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(rs).arrayBuffer());
  }
  U.packReport = async function (obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    try {
      if (typeof CompressionStream !== 'undefined') {
        var z = await pipe(bytes, new CompressionStream('deflate-raw'));
        return 'z' + b64uEnc(z);
      }
    } catch (e) { /* 압축 미지원 → 그대로 */ }
    return 'j' + b64uEnc(bytes);
  };
  U.unpackReport = async function (str) {
    str = String(str || '').replace(/^#/, '');
    if (!str) throw new Error('empty');
    var kind = str[0], bytes = b64uDec(str.slice(1));
    if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    else if (kind !== 'j') throw new Error('format');
    return JSON.parse(new TextDecoder().decode(bytes));
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
})(typeof window !== 'undefined' ? window : globalThis);
