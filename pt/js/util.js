/* 내셔널짐 PT 수업일지 — 공통 도구 (화면·리포트 페이지 공용) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  NG.VER = '2.3.0';
  var U = NG.U = {};

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  U.uid = function (p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  U.hash = function (t) { var h = 2166136261; for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + t.length.toString(36); };   // 글이 달라졌는지 견주는 짧은 표식
  U.pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  U.ymd = function (d) { d = new Date(d); return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()); };
  U.hm = function (d) { d = new Date(d); return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
  U.mdw = function (d) { d = new Date(d); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DOW[d.getDay()] + ')'; };
  U.ymdw = function (d) { d = new Date(d); return d.getFullYear() + '.' + U.pad(d.getMonth() + 1) + '.' + U.pad(d.getDate()) + '(' + DOW[d.getDay()] + ')'; };
  U.dayk = function (d) { d = new Date(d); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW[d.getDay()] + '요일'; };
  U.clock = function (sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return U.pad(m) + ':' + U.pad(s); };
  // 한 줄에 다 들어야 하는 큰 글(시계·회차)이 넘치면 들어갈 때까지 줄인다: 폰에서 글씨를 크게 해 두었거나 숫자가 한 자리 늘었을 때.
  // .fit = 넘치면 안 되는 줄, 그 안의 .fit-n = 줄일 글(없으면 그 줄 자신)
  U.fit = function (root) {
    var l = (root || document).querySelectorAll('.fit'), i, k, n, z, over;
    for (i = 0; i < l.length; i++) {
      n = l[i].querySelector('.fit-n') || l[i];
      // 카카오톡(안드로이드)처럼 폰의 글씨 배수를 곱해 그리는 곳에서는 적은 크기와 잰 크기가 다르다: 그 배수로 나누어 적는다
      n.style.fontSize = '100px'; z = parseFloat(getComputedStyle(n).fontSize) / 100 || 1;
      n.style.fontSize = '';
      for (k = 0; k < 4 && l[i].clientWidth && (over = l[i].scrollWidth - l[i].clientWidth) > 0; k++) {
        n.style.fontSize = Math.max(24, Math.floor(parseFloat(getComputedStyle(n).fontSize) * (1 - over / Math.max(n.scrollWidth, over * 2)))) / z + 'px';
      }
    }
  };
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
  // 압축 풀기(deflate-raw). 브라우저에 기능이 없을 때(아이폰 iOS 16.3 이하 등) 쓰는 작은 대체 구현.
  U.inflateRaw = function (src) {
    var pos = 0, bitBuf = 0, bitCnt = 0, out = [], i;
    var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258],
      LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
      DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577],
      DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13],
      ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    function bits(n) {
      while (bitCnt < n) { if (pos >= src.length) throw new Error('eof'); bitBuf |= src[pos++] << bitCnt; bitCnt += 8; }
      var v = bitBuf & ((1 << n) - 1); bitBuf >>>= n; bitCnt -= n; return v;
    }
    function build(lens) {
      var count = new Uint16Array(16), offs = new Uint16Array(16), syms = new Uint16Array(lens.length), k;
      for (k = 0; k < lens.length; k++) count[lens[k]]++;
      count[0] = 0;
      for (k = 1; k < 16; k++) offs[k] = offs[k - 1] + count[k - 1];
      for (k = 0; k < lens.length; k++) if (lens[k]) syms[offs[lens[k]]++] = k;
      return { count: count, syms: syms };
    }
    function decode(h) {
      var code = 0, first = 0, index = 0, len, c;
      for (len = 1; len < 16; len++) {
        code |= bits(1); c = h.count[len];
        if (code - c < first) return h.syms[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('code');
    }
    function codes(lh, dh) {
      for (;;) {
        var sym = decode(lh);
        if (sym < 256) out.push(sym);
        else if (sym === 256) return;
        else {
          sym -= 257; if (sym >= 29) throw new Error('len');
          var len = LBASE[sym] + bits(LEXT[sym]);
          var ds = decode(dh); if (ds >= 30) throw new Error('dist');
          var dist = DBASE[ds] + bits(DEXT[ds]);
          if (dist > out.length) throw new Error('dist');
          var from = out.length - dist;
          for (var k = 0; k < len; k++) out.push(out[from + k]);
        }
        if (out.length > 4000000) throw new Error('big');
      }
    }
    var last, type;
    do {
      last = bits(1); type = bits(2);
      if (type === 0) {
        bitBuf = 0; bitCnt = 0;
        if (pos + 4 > src.length) throw new Error('eof');
        var n = src[pos] | (src[pos + 1] << 8); pos += 4;
        if (pos + n > src.length) throw new Error('eof');
        for (i = 0; i < n; i++) out.push(src[pos++]);
      } else if (type === 1) {
        var l = new Uint8Array(288), d = new Uint8Array(30);
        for (i = 0; i < 144; i++) l[i] = 8;
        for (; i < 256; i++) l[i] = 9;
        for (; i < 280; i++) l[i] = 7;
        for (; i < 288; i++) l[i] = 8;
        for (i = 0; i < 30; i++) d[i] = 5;
        codes(build(l), build(d));
      } else if (type === 2) {
        var nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, cl = new Uint8Array(19);
        for (i = 0; i < ncode; i++) cl[ORDER[i]] = bits(3);
        var ch = build(cl), lens = new Uint8Array(nlen + ndist), idx = 0;
        while (idx < nlen + ndist) {
          var s = decode(ch), rep, v = 0;
          if (s < 16) { lens[idx++] = s; continue; }
          if (s === 16) { if (!idx) throw new Error('rep'); v = lens[idx - 1]; rep = 3 + bits(2); }
          else if (s === 17) rep = 3 + bits(3);
          else rep = 11 + bits(7);
          if (idx + rep > nlen + ndist) throw new Error('rep');
          while (rep--) lens[idx++] = v;
        }
        codes(build(lens.subarray(0, nlen)), build(lens.subarray(nlen)));
      } else throw new Error('block');
    } while (!last);
    return new Uint8Array(out);
  };
  U.unpackReport = async function (str) {
    str = String(str || '').replace(/^#/, '');
    if (!str) throw new Error('empty');
    var kind = str[0], bytes = b64uDec(str.slice(1));
    if (kind === 'z') {
      var done = false;
      if (typeof DecompressionStream !== 'undefined') {
        try { bytes = await pipe(bytes, new DecompressionStream('deflate-raw')); done = true; } catch (e) { }
      }
      if (!done) bytes = U.inflateRaw(bytes);
    }
    else if (kind !== 'j') throw new Error('format');
    return JSON.parse(new TextDecoder().decode(bytes));
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
  NG.F = NG.F || {}; NG.F.util = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
