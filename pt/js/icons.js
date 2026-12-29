/* 내셔널짐 PT 수업일지 — 종목 아이콘(쓰는 부위·기구 그림). 화면과 회원 리포트 공용.
   부위는 종목에 정해 둔 부위로, 기구는 종목 이름에서 읽어 낸다. 이름만 보고 고르므로 틀린 그림이 나올 수 있다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var X = NG.XI = {};
  var DIM = '.26';

  // 사람 그림에서 밝게 칠할 곳. h 머리 · s 어깨 · a 팔 · c 가슴(몸통 위) · k 코어(몸통 아래) · l 다리
  var REGION = {
    '하체': 'l', '가슴': 'c', '등': 'ck', '어깨': 's', '팔': 'a', '코어': 'k',
    '전신': 'hsackl', '상체': 'sack', '교정': '', '기타': ''
  };
  function op(on) { return on ? '' : ' opacity="' + DIM + '"'; }
  function figure(part) {
    var r = REGION[part] || '', has = function (c) { return r.indexOf(c) >= 0; };
    var back = part === '등';
    var torso = back
      // 등: 몸통을 척추 선으로 둘로 나눠 그린다
      ? '<path d="M9 7.4h2.5v7.8H9.6a.6.6 0 0 1-.6-.6zM12.5 7.4H15v7.2a.6.6 0 0 1-.6.6h-1.9z"/>'
      : '<path d="M9 7.4h6v3.7H9z"' + op(has('c')) + '/><path d="M9 11.5h6v3.1a.6.6 0 0 1-.6.6H9.6a.6.6 0 0 1-.6-.6z"' + op(has('k')) + '/>';
    return '<circle cx="12" cy="3.9" r="2.1"' + op(has('h')) + '/>' +
      '<circle cx="7.3" cy="8.3" r="1.5"' + op(has('s')) + '/><circle cx="16.7" cy="8.3" r="1.5"' + op(has('s')) + '/>' +
      '<rect x="6.1" y="10.2" width="2.2" height="5.6" rx="1.1"' + op(has('a')) + '/><rect x="15.7" y="10.2" width="2.2" height="5.6" rx="1.1"' + op(has('a')) + '/>' +
      torso +
      '<rect x="9" y="15.8" width="2.7" height="7" rx="1.2"' + op(has('l')) + '/><rect x="12.3" y="15.8" width="2.7" height="7" rx="1.2"' + op(has('l')) + '/>' +
      (part === '교정' ? '<path d="M12 .8v22.6" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="1.6 1.6"/>' : '');
  }
  var LINE = ' fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  function partInner(part) {
    if (part === '유산소') return '<path d="M2.5 12.5h4.2l2-5.6 3.4 11 2.6-7.2 1.3 1.8h5.5"' + LINE + '/>';
    if (part === '가동성') return '<path d="M19.2 12a7.2 7.2 0 1 1-2.2-5.2"' + LINE + '/><path d="M17.6 3.2v4h-4"' + LINE + '/><circle cx="12" cy="12" r="1.7"/>';
    return figure(part);
  }
  X.partSvg = function (part, size) {
    size = size || 30;
    return '<svg class="xi-svg" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="currentColor" aria-hidden="true">' + partInner(part || '기타') + '</svg>';
  };

  // 기구
  var EQ = {
    bb: ['바벨', '<path d="M2 12h20"' + LINE + '/><rect x="4.2" y="6.5" width="2.6" height="11" rx="1"/><rect x="17.2" y="6.5" width="2.6" height="11" rx="1"/>'],
    db: ['덤벨', '<path d="M8 12h8"' + LINE + '/><rect x="4" y="8" width="4" height="8" rx="1.2"/><rect x="16" y="8" width="4" height="8" rx="1.2"/>'],
    kb: ['케틀벨', '<path d="M8.6 9.4V7.6a3.4 3.4 0 0 1 6.8 0v1.8"' + LINE + '/><circle cx="12" cy="15" r="6"/>'],
    mc: ['머신', '<rect x="4.5" y="3" width="15" height="18" rx="2"' + LINE + '/><path d="M8.5 8h7M8.5 12h7M8.5 16h7"' + LINE + '/>'],
    cb: ['케이블', '<circle cx="7" cy="5.5" r="2.6"' + LINE + '/><path d="M9.2 7.2 16 16"' + LINE + '/><path d="M13 19l6-5"' + LINE + '/>'],
    bd: ['밴드', '<ellipse cx="12" cy="12" rx="9" ry="4.6"' + LINE + '/>'],
    tl: ['소도구', '<circle cx="12" cy="12" r="7.6"' + LINE + '/><path d="M6.6 6.8c3 3 3 7.6 0 10.4M17.4 6.8c-3 3-3 7.6 0 10.4"' + LINE + '/>'],
    cd: ['유산소 기구', '<rect x="2.5" y="14.5" width="19" height="5" rx="2.5"' + LINE + '/><path d="M17 14.5V5.5h-4"' + LINE + '/>'],
    wt: ['중량', '<circle cx="12" cy="12" r="8.4"' + LINE + '/><circle cx="12" cy="12" r="2.2"/>'],
    bw: ['맨몸', '<circle cx="12" cy="4.6" r="2.3"/><path d="M12 8.6v7M7 11h10M12 15.6l-3.6 5.6M12 15.6l3.6 5.6"' + LINE + '/>']
  };
  var RULES = [
    ['cd', /러닝머신|트레드밀|사이클|바이크|스텝밀|스텝퍼|일립티컬|엘립티컬|로잉 ?머신|에르그|스키 ?에르그|점프 ?로프|줄넘기/],
    ['kb', /케틀벨/],
    ['db', /덤벨/],
    ['bb', /바벨|EZ ?바|이지바|트랩바|헥스바|랜드마인|스위스바/i],
    ['bd', /밴드|밴디드/],
    ['cb', /케이블|푸쉬다운|푸시다운|프레스다운|페이스 ?풀|크로스오버/],
    ['mc', /머신|스미스|레그 ?프레스|레그 ?컬|레그 ?익스텐션|랫 ?풀다운|풀다운|시티드 ?로우|펙 ?덱|펙 ?플라이|체스트 ?프레스 ?머신|핵 ?스쿼트|어덕터|어브덕터|GHD|GHR|로만 ?체어/i],
    ['tl', /폼롤러|폼롤링|라크로스|메디신볼|스위스볼|짐볼|스터빌리티 ?볼|보수|TRX|슬라이더|슬레드|배틀 ?로프|샌드백|산드백|AB ?휠|앱 ?휠|박스 ?점프|스텝 ?박스|플레이트/i],
    ['bb', /^(벤치 ?프레스|인클라인 벤치 ?프레스|디클라인 벤치 ?프레스|데드리프트|루마니안 데드리프트|스티프 레그 데드리프트|스모 데드리프트|RDL|스쿼트|백 ?스쿼트|프론트 ?스쿼트|오버헤드 ?스쿼트|박스 ?스쿼트|핀 ?스쿼트|오버헤드 ?프레스|밀리터리 ?프레스|파워 ?클린|행 ?클린|클린|스내치|저크|클린 앤 저크|굿모닝|힙 ?쓰러스트|벤트오버 ?로우)$/i]
  ];
  // 이름·부위·무게 사용 여부로 기구를 고른다. weighted: true 무게를 씀 · false 무게 없이 함 · 그 밖은 모름
  X.eq = function (name, part, weighted) {
    var n = String(name || '').trim();
    if (!n) return '';
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(n)) return RULES[i][0];
    if (part === '유산소') return 'cd';
    if (weighted === true) return 'wt';
    if (weighted === false && part !== '가동성' && part !== '교정') return 'bw';
    return '';
  };
  X.eqLabel = function (code) { return (EQ[code] && EQ[code][0]) || ''; };
  X.eqSvg = function (code, size) {
    if (!EQ[code]) return '';
    size = size || 14;
    return '<svg class="xi-eq" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="currentColor" aria-hidden="true">' + EQ[code][1] + '</svg>';
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // 종목 이름 앞에 놓는 부위 그림
  X.badge = function (part, size) {
    var p = part || '기타';
    return '<span class="xi" role="img" aria-label="' + esc(p) + '">' + X.partSvg(p, size) + '</span>';
  };
  // 기구 꼬리표(그림 + 글자). 고르지 못하면 빈 글자
  X.eqTag = function (name, part, weighted) {
    var c = X.eq(name, part, weighted);
    return c ? '<span class="tag eq">' + X.eqSvg(c) + esc(X.eqLabel(c)) + '</span>' : '';
  };
  // 세트에 무게가 하나라도 있는지. 세트가 비어 있으면 null(모름)
  X.weightedOf = function (entry) {
    var sets = (entry && entry.sets) || [], any = false, w = false;
    sets.forEach(function (s) { if (!s) return; if (s.w || s.r) any = true; if (Number(s.w) > 0) w = true; });
    return any ? w : null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
  NG.F = NG.F || {}; NG.F.icons = '2.2.1';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
