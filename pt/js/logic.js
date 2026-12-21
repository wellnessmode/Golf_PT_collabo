/* 내셔널짐 PT 수업일지 — 계산·해석 로직 (화면과 분리, 자동 시험 대상) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U;
  var L = NG.L = {};

  // ---------- 운동 목록 ----------
  var _ex = null, _exByKey = null;
  L.exList = function () {
    if (_ex) return _ex;
    _ex = (NG.EX_RAW || []).map(function (r, i) {
      return { i: i, n: r[0], p: r[1], u: r[2] || 'rep', ds: r[3] || 3, dr: r[4] || 10, k: U.norm(r[0]), c: U.chosung(r[0].replace(/\s/g, '')) };
    });
    _exByKey = {};
    _ex.forEach(function (x) { if (!_exByKey[x.k]) _exByKey[x.k] = x; });
    return _ex;
  };
  L.PARTS = ['하체', '가슴', '등', '어깨', '팔', '코어', '전신', '유산소', '가동성', '교정', '상체', '기타'];

  // 말로 부를 때 자주 달라지는 표기 → 목록 표기
  var SPOKEN = [
    [/푸시업/g, '푸쉬업'], [/레터럴/g, '래터럴'], [/사레레/g, '사이드래터럴레이즈'], [/스퀏|스쿼드/g, '스쿼트'],
    [/렛풀다운|랫플다운|렛플다운/g, '랫풀다운'], [/레그익스텐션|레그익스텐숀/g, '레그익스텐션'], [/힙스러스트|힙쓰러스트|힙트러스트/g, '힙쓰러스트'],
    [/데드리프트|데드맆트/g, '데드리프트'], [/밴치프레스|벤치프래스/g, '벤치프레스'], [/숄더프래스|쇼울더프레스/g, '숄더프레스'],
    [/런닝머신|러닝머신|트레드밀/g, '러닝머신'], [/사이클|자전거/g, '실내사이클'], [/천국의계단|스텝밀/g, '스텝밀'],
    [/암컬|이두컬|바이셉컬|바이셉스컬/g, '덤벨컬'], [/삼두푸쉬다운|케이블푸쉬다운|푸쉬다운/g, '트라이셉푸쉬다운'],
    [/윗몸일으키기/g, '싯업'], [/턱걸이/g, '풀업'], [/팔굽혀펴기/g, '푸쉬업']
  ];
  function spokenKey(name) {
    var k = U.norm(name);
    SPOKEN.forEach(function (p) { k = k.replace(p[0], p[1]); });
    return k;
  }
  // 이름으로 목록에서 찾기. 없으면 null
  L.matchExercise = function (name) {
    L.exList();
    var k0 = U.norm(name);
    if (!k0 || k0.length < 2) return null;
    if (_exByKey[k0]) return _exByKey[k0];
    var k = spokenKey(name);
    if (_exByKey[k]) return _exByKey[k];
    var keys = k === k0 ? [k0] : [k, k0], best = null, i, j, x;
    // 목록 이름이 말한 이름을 포함 → 가장 짧은 것
    for (j = 0; j < keys.length && !best; j++) {
      for (i = 0; i < _ex.length; i++) { x = _ex[i]; if (x.k.indexOf(keys[j]) >= 0 && (!best || x.k.length < best.k.length)) best = x; }
    }
    if (best) return best;
    // 말한 이름이 목록 이름을 포함 → 가장 긴 것(3글자 이상)
    for (j = 0; j < keys.length && !best; j++) {
      for (i = 0; i < _ex.length; i++) { x = _ex[i]; if (x.k.length >= 3 && keys[j].indexOf(x.k) >= 0 && (!best || x.k.length > best.k.length)) best = x; }
    }
    return best;
  };
  L.searchExercise = function (q, part, limit) {
    var list = L.exList(), out = [], k = U.norm(q), cho = U.isCho(k);
    limit = limit || 60;
    for (var i = 0; i < list.length && out.length < limit; i++) {
      var x = list[i];
      if (part && x.p !== part) continue;
      if (!k) { out.push(x); continue; }
      if (cho ? x.c.indexOf(k) >= 0 : x.k.indexOf(k) >= 0) out.push(x);
    }
    if (k && !cho) out.sort(function (a, b) { return (a.k.indexOf(k) - b.k.indexOf(k)) || (a.k.length - b.k.length) || (a.i - b.i); });
    return out;
  };

  // ---------- 한글 숫자 → 숫자 ----------
  var SINO = { '일': 1, '이': 2, '삼': 3, '사': 4, '오': 5, '육': 6, '칠': 7, '팔': 8, '구': 9 };
  function sinoToNum(s) {
    var total = 0, cur = 0, ok = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (SINO[ch]) { cur = SINO[ch]; ok = true; }
      else if (ch === '십') { total += (cur || 1) * 10; cur = 0; ok = true; }
      else if (ch === '백') { total += (cur || 1) * 100; cur = 0; ok = true; }
      else return null;
    }
    return ok ? total + cur : null;
  }
  var NAT_TEN = { '열': 10, '스물': 20, '스무': 20, '서른': 30, '마흔': 40, '쉰': 50 };
  var NAT_ONE = { '하나': 1, '한': 1, '둘': 2, '두': 2, '셋': 3, '세': 3, '넷': 4, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9 };
  var UNIT_W = '킬로그램|킬로|키로|kg|파운드|lb';
  var UNIT_C = '회|개|번|세트|셋트|set';
  var UNIT_T = '초|분';
  L.koNum = function (text) {
    var t = String(text || '');
    // 고유어: 열두 개, 세 세트, 스무 번 …
    t = t.replace(new RegExp('(열|스물|스무|서른|마흔|쉰)?\\s?(하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?(?=\\s?(?:' + UNIT_C + ')(?!원))', 'g'), function (m, ten, one) {
      if (!ten && !one) return m;
      return String((ten ? NAT_TEN[ten] : 0) + (one ? NAT_ONE[one] : 0));
    });
    // 한자어: 육십 킬로, 백이십 킬로, 삼십 초 … ('번'은 제외: "이번 세트" 오인 방지)
    t = t.replace(new RegExp('([일이삼사오육칠팔구십백]+)(?=\\s?(?:' + UNIT_W + '|회(?!원)|세트|셋트|' + UNIT_T + '))', 'g'), function (m, s) {
      var n = sinoToNum(s);
      return n == null ? m : String(n);
    });
    return t;
  };

  // ---------- 말(또는 글) → 운동 기록 ----------
  // 예: "벤치프레스 60킬로 10회 3세트 하고 랫풀다운 45키로 12개 세 세트"
  var FILLER = /^(하고|그리고|그다음에|그다음|다음에|다음은|다음|이어서|또|은|는|이|가|을|를|로|으로|에|씩|총|해서|했고|했습니다|했어요|합니다|할게요|갑니다|가겠습니다|진행|완료|오늘|이번)+/;
  function cleanName(s) {
    var t = String(s || '').replace(/[,.!?~]/g, ' ').replace(/\s+/g, ' ').trim();
    var prev;
    do { prev = t; t = t.replace(FILLER, '').trim(); } while (t !== prev);
    t = t.replace(/(은|는|을|를|으로|로|에서)$/, '').trim();
    return t;
  }
  L.parseVoice = function (text) {
    var t = L.koNum(text);
    // "60에 10개" 처럼 단위 없이 말한 무게
    t = t.replace(/(\d+(?:\.\d+)?)\s?에\s?(?=\d+\s?(?:회|개|번))/g, '$1kg ');
    var re = new RegExp('(\\d+(?:\\.\\d+)?)\\s?(' + UNIT_W + '|' + UNIT_C + '|' + UNIT_T + ')', 'gi');
    var clauses = [], cur = null, last = 0, m;
    while ((m = re.exec(t))) {
      var between = cleanName(t.slice(last, m.index));
      var bw = /맨몸|체중으로|자중/.test(between);
      var nameCand = between.replace(/맨몸으로|맨몸|체중으로|자중으로|자중/g, '').trim();
      // 새 운동으로 보는 경우: 첫 운동이거나, 목록에 있는 이름일 때. 그 밖의 말은 앞 운동의 이어지는 말로 본다.
      if (nameCand.length >= 2 && (!cur || L.matchExercise(nameCand))) { cur = { name: nameCand, specs: [], bw: bw }; clauses.push(cur); }
      else if (bw && cur) cur.bw = true;
      if (cur) cur.specs.push({ v: parseFloat(m[1]), u: m[2].toLowerCase() });
      last = re.lastIndex;
    }
    var out = [];
    clauses.forEach(function (c) {
      var groups = [], gcur = null;
      function flush() { if (gcur && (gcur.r != null || gcur.w != null || gcur.t != null)) groups.push(gcur); gcur = null; }
      c.specs.forEach(function (s) {
        if (!gcur) gcur = { w: null, r: null, t: null, tu: null, n: null };
        if (/킬로|키로|kg|파운드|lb/.test(s.u)) {
          if (gcur.w != null && (gcur.r != null || gcur.t != null)) { flush(); gcur = { w: null, r: null, t: null, tu: null, n: null }; }
          gcur.w = /파운드|lb/.test(s.u) ? Math.round(s.v * 0.4536 * 10) / 10 : s.v;
        } else if (/세트|셋트|set/.test(s.u)) { gcur.n = Math.min(20, Math.max(1, Math.round(s.v))); }
        else if (/회|개|번/.test(s.u)) {
          if (gcur.r != null) { flush(); gcur = { w: null, r: null, t: null, tu: null, n: null }; }
          gcur.r = Math.round(s.v);
        } else if (/초|분/.test(s.u)) { gcur.t = s.v; gcur.tu = s.u === '분' ? 'min' : 'sec'; }
      });
      flush();
      if (!groups.length) return;
      var ex = L.matchExercise(c.name);
      var unit = groups[0].t != null ? groups[0].tu : 'rep';
      var sets = [], lastW = null;
      groups.forEach(function (gp) {
        // 무게를 다시 말하지 않은 세트는 앞 세트 무게를 잇는다
        if (gp.w == null && gp.t == null) gp.w = lastW; else if (gp.w != null) lastW = gp.w;
        var n = gp.n || 1;
        for (var i = 0; i < n; i++) sets.push({ w: c.bw ? null : gp.w, r: gp.t != null ? gp.t : gp.r, done: true });
      });
      out.push({ name: ex ? ex.n : c.name, part: ex ? ex.p : '기타', unit: unit, sets: sets, known: !!ex, raw: c.name });
    });
    return out;
  };

  // ---------- 세트 요약 ----------
  L.unitLabel = function (u) { return u === 'sec' ? '초' : u === 'min' ? '분' : '회'; };
  L.setText = function (s, unit) {
    var a = [];
    if (s.w != null && s.w !== '') a.push(U.fnum(s.w) + 'kg');
    if (s.r != null && s.r !== '') a.push(U.fnum(s.r) + L.unitLabel(unit));
    return a.join(' × ');
  };
  // "60kg × 10회 × 3세트" 또는 "60kg×10, 65kg×8, 70kg×6"
  L.setsSummary = function (entry, onlyDone) {
    var sets = (entry.sets || []).filter(function (s) { return (s.w != null && s.w !== '') || (s.r != null && s.r !== ''); });
    if (onlyDone) sets = sets.filter(function (s) { return s.done; });
    if (!sets.length) return '';
    var texts = sets.map(function (s) { return L.setText(s, entry.unit); });
    var same = texts.every(function (x) { return x === texts[0]; });
    if (same) return texts[0] + (sets.length > 1 ? ' × ' + sets.length + '세트' : ' × 1세트');
    return texts.join(', ');
  };
  L.filledSets = function (entry) {
    return (entry.sets || []).filter(function (s) { return (s.w != null && s.w !== '') || (s.r != null && s.r !== ''); });
  };
  L.sessionVolume = function (session) {
    var v = 0;
    (session.entries || []).forEach(function (e) {
      if (e.unit && e.unit !== 'rep') return;
      (e.sets || []).forEach(function (s) { if (s.done && s.w && s.r) v += Number(s.w) * Number(s.r); });
    });
    return Math.round(v);
  };

  // ---------- 횟수(원장) ----------
  L.packInfo = function (ledger) {
    var total = 0, remain = 0, used = 0;
    (ledger || []).forEach(function (l) {
      var q = Number(l.qty) || 0;
      remain += q;
      if (l.type === 'add') total += q;
      if (l.type === 'use') used += 1;
      if (l.type === 'prior') used += Math.abs(q);   // 이 앱을 쓰기 전에 이미 진행한 수업(기존 회원 옮겨 오기)
    });
    return { total: total, remain: remain, used: used };
  };

  // ---------- 다음 수업 계획의 근거 자료 ----------
  // 수업 목록에서 부위별 완료 세트 수. {하체: 9, 코어: 3}
  L.partSetCounts = function (sessions) {
    var o = {};
    (sessions || []).forEach(function (s) {
      ((s && s.entries) || []).forEach(function (e) {
        var n = L.filledSets(e).filter(function (x) { return x.done; }).length;
        if (!n) return;
        var p = e.part || '기타'; o[p] = (o[p] || 0) + n;
      });
    });
    return o;
  };
  // 오늘 수업을 뺀 최근 확정·검토 수업 n개(새것부터)의 날짜와 부위별 세트 수
  L.recentParts = function (sessions, exceptSid, n) {
    return (sessions || []).filter(function (s) { return s && s.id !== exceptSid && s.status !== 'live' && !s.imp; })
      .sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, n || 4)
      .map(function (s) { return { date: U.ymd(s.startAt), parts: L.partSetCounts([s]) }; })
      .filter(function (x) { return Object.keys(x.parts).length; });
  };
  // 이 회원이 이 앱에서 완료한 적 있는 운동 이름(최근 것부터, 중복 없이)
  L.knownExercises = function (sessions, max) {
    var seen = {}, out = [];
    (sessions || []).slice().sort(function (a, b) { return b.startAt - a.startAt; }).forEach(function (s) {
      ((s && s.entries) || []).forEach(function (e) {
        if (!e || !e.name || !L.filledSets(e).some(function (x) { return x.done; })) return;
        var k = U.norm(e.name); if (seen[k]) return; seen[k] = 1; out.push(e.name);
      });
    });
    return out.slice(0, max || 40);
  };

  // ---------- 다음 수업 계획(규칙) ----------
  // 지난 수업 기록 기준. 전 세트 완료면 소폭 증량, 아니면 그대로.
  L.nextPlanFromSession = function (session) {
    var items = [];
    (session.entries || []).forEach(function (e) {
      var sets = L.filledSets(e);
      if (!sets.length) return;
      var allDone = sets.every(function (s) { return s.done; });
      var ws = sets.map(function (s) { return s.w == null || s.w === '' ? null : Number(s.w); }).filter(function (x) { return x != null; });
      var rs = sets.map(function (s) { return s.r == null || s.r === '' ? null : Number(s.r); }).filter(function (x) { return x != null; });
      var w = ws.length ? Math.max.apply(null, ws) : null;
      var r = rs.length ? rs[rs.length - 1] : null;
      var note = '지난번과 동일';
      if (e.unit === 'rep' || !e.unit) {
        if (allDone && w != null) { var inc = e.part === '하체' ? 5 : 2.5; if (w < 20) inc = Math.min(inc, 2); w = Math.round((w + inc) * 10) / 10; note = '지난번 전 세트 완료 → +' + inc + 'kg'; }
        else if (allDone && w == null && r != null) { r = r + 2; note = '지난번 전 세트 완료 → +2회'; }
        else if (!allDone) note = '지난번 일부 미완료 → 같은 무게';
      } else if (allDone && r != null) {
        if (e.unit === 'sec') { r = r + 5; note = '지난번 완료 → +5초'; }
      }
      items.push({ name: e.name, part: e.part || '기타', unit: e.unit || 'rep', sets: sets.length, reps: r, w: w, note: note });
    });
    return { focus: '', items: items, by: 'rule' };
  };
  // AI 가 만든 다음 계획에서 횟수(시간 운동은 초·분) 칸이 비어 오면, 오늘 기록 기준 규칙 초안의 같은 운동 값으로 채운다.
  // 규칙 초안에 없는 운동은 지어내지 않고 빈 칸으로 둔다.
  L.fillPlanGaps = function (plan, rule) {
    if (!plan || !Array.isArray(plan.items)) return plan;
    var by = {};
    ((rule && rule.items) || []).forEach(function (it) { if (it && it.name) by[U.norm(it.name)] = it; });
    plan.items.forEach(function (it) {
      if (!it || it.reps != null) return;
      var r = by[U.norm(it.name)];
      if (r && r.reps != null) { it.reps = r.reps; it.unit = r.unit || it.unit; }
    });
    return plan;
  };
  L.planItemText = function (it) {
    var a = [];
    if (it.w != null && it.w !== '') a.push(U.fnum(it.w) + 'kg');
    if (it.reps != null && it.reps !== '') a.push(U.fnum(it.reps) + L.unitLabel(it.unit));
    if (it.sets) a.push(it.sets + '세트');
    return a.join(' × ');
  };
  L.planToEntries = function (plan) {
    return ((plan && plan.items) || []).filter(function (it) { return it && it.name; }).map(function (it) {
      var n = Math.min(12, Math.max(1, parseInt(it.sets, 10) || 1)), sets = [];
      for (var i = 0; i < n; i++) sets.push({ w: it.w == null || it.w === '' ? null : Number(it.w), r: it.reps == null || it.reps === '' ? null : Number(it.reps), done: false });
      return { id: U.uid('e'), name: it.name, part: it.part || '기타', unit: it.unit || 'rep', sets: sets, note: '', src: 'plan', planNote: it.note || '' };
    });
  };

  // ---------- AI 응답 해석 ----------
  // AI 가 돌려준 글에서 JSON 하나를 꺼낸다. 모델이 형식을 조금 어겨도(코드블록 표시, 끝의 쉼표, 따옴표 안 줄바꿈,
  // "60kg" 같은 숫자 표기, 글자 수 한도에 걸려 끝이 잘린 응답) 읽을 수 있는 만큼 살린다.
  function jsonStart(t) {
    var a = t.indexOf('{');
    if (a < 0) throw new Error('AI 응답에서 일지 내용을 찾지 못했습니다');
    return t.slice(a);
  }
  // 따옴표 밖의 낱말(숫자·true·false·null 이 아닌 것)을 숫자 또는 null 로 바꾼다
  function bare(tok) {
    if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(tok) || tok === 'true' || tok === 'false' || tok === 'null') return tok;
    var n = parseFloat(tok.replace(/,/g, ''));
    return isFinite(n) ? String(n) : 'null';
  }
  L.repairJson = function (src) {
    var out = '', st = [], inStr = false, esc = false, cuts = [], i, c, n = src.length;
    function nextSig(j) { while (j < n && /\s/.test(src[j])) j++; return j < n ? src[j] : ''; }
    for (i = 0; i < n; i++) {
      c = src[i];
      if (inStr) {
        if (esc) { out += c; esc = false; continue; }
        if (c === '\\') { out += c; esc = true; continue; }
        if (c === '"') {
          // 문자열 안에 그대로 들어간 큰따옴표: 뒤에 구분 기호가 오지 않으면 글자로 본다
          var nx = nextSig(i + 1);
          if (nx === '' || nx === ',' || nx === ':' || nx === '}' || nx === ']') { out += c; inStr = false; }
          else out += '\\"';
          continue;
        }
        if (c === '\n') { out += '\\n'; continue; }
        if (c === '\r') continue;
        if (c === '\t') { out += ' '; continue; }
        if (c < ' ') continue;
        out += c; continue;
      }
      if (c === '"' || c === '\u201c' || c === '\u201d') { out += '"'; inStr = true; continue; }
      if (c === '{' || c === '[') { st.push(c === '{' ? '}' : ']'); out += c; continue; }
      if (c === '}' || c === ']') {
        out = out.replace(/[\s,]+$/, '');
        if (st.length && st[st.length - 1] === c) { st.pop(); out += c; }
        if (!st.length) break;
        continue;
      }
      if (c === ',') { out = out.replace(/\s+$/, ''); if (/[,\[{]$/.test(out)) continue; cuts.push({ at: out.length, st: st.slice() }); out += c; continue; }
      if (/\s/.test(c) || c === ':') { out += c; continue; }
      // 따옴표 없는 낱말
      var j = i; while (j < n && !/[,\}\]\n:]/.test(src[j])) j++;
      var tok = src.slice(i, j).trim();
      if (src[j] === ':') { out += JSON.stringify(tok); }   // 따옴표 없는 이름
      else out += bare(tok);
      i = j - 1;
    }
    function close(s, stack, open) {
      if (open) s += '"';
      s = s.replace(/[\s,]+$/, '');
      // 객체 안에서 값 없이 끝난 이름("name" 또는 "name":)은 버린다
      if (stack.length && stack[stack.length - 1] === '}') s = s.replace(/([\{,])\s*"(?:[^"\\]|\\.)*"\s*:?\s*$/, function (m, p1) { return p1 === '{' ? '{' : ''; });
      else s = s.replace(/:\s*$/, '');
      s = s.replace(/[\s,]+$/, '');
      for (var k = stack.length - 1; k >= 0; k--) s += stack[k];
      return s;
    }
    var tries = [close(out, st, inStr)];
    for (var k = cuts.length - 1; k >= 0 && tries.length < 40; k--) tries.push(close(out.slice(0, cuts[k].at), cuts[k].st, false));
    for (var t = 0; t < tries.length; t++) { try { return JSON.parse(tries[t]); } catch (e) { } }
    throw new Error('AI 응답 형식이 깨져 읽지 못했습니다');
  };
  L.parseAiJson = function (text) {
    var t = String(text || '').replace(/```(?:json)?/gi, '').trim();
    t = jsonStart(t);
    var b = t.lastIndexOf('}');
    if (b > 0) { try { var o = JSON.parse(t.slice(0, b + 1)); if (o && typeof o === 'object') return o; } catch (e) { } }
    var r = L.repairJson(t);
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('AI 응답 형식이 깨져 읽지 못했습니다');
    return r;
  };
  function strList(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
    if (typeof v === 'string') return U.lines(v);
    return [];
  }
  function numOrNull(v) { var n = U.num(v); return n == null ? null : n; }
  // AI 초안을 앱 형식으로 정돈(형식이 어긋나도 버틸 수 있게)
  L.normalizeAi = function (o) {
    o = o || {};
    var exs = (Array.isArray(o.exercises) ? o.exercises : []).map(function (e) {
      if (!e || !e.name) return null;
      var m = L.matchExercise(String(e.name));
      var unit = /sec|초/.test(e.unit || '') ? 'sec' : /min|분/.test(e.unit || '') ? 'min' : (m ? m.u : 'rep');
      var sets = (Array.isArray(e.sets) ? e.sets : []).map(function (s) {
        return { w: numOrNull(s && s.w), r: numOrNull(s && (s.r != null ? s.r : s.reps)), done: true };
      }).filter(function (s) { return s.w != null || s.r != null; });
      return { id: U.uid('e'), name: String(e.name).trim(), part: (m && m.p) || (L.PARTS.indexOf(e.part) >= 0 ? e.part : '기타'), unit: unit, sets: sets, note: String(e.note || '').trim(), src: 'ai' };
    }).filter(Boolean);
    var np = o.next_plan || {};
    var items = (Array.isArray(np.items) ? np.items : []).map(function (it) {
      if (!it || !it.name) return null;
      var m = L.matchExercise(String(it.name));
      var unit = /sec|초/.test(it.unit || '') ? 'sec' : /min|분/.test(it.unit || '') ? 'min' : (m ? m.u : 'rep');
      return { name: String(it.name).trim(), part: (m && m.p) || '기타', unit: unit, sets: Math.min(12, Math.max(1, parseInt(it.sets, 10) || 3)), reps: numOrNull(it.reps), w: numOrNull(it.weight != null ? it.weight : it.w), note: String(it.note || '').trim() };
    }).filter(Boolean);
    return {
      exercises: exs,
      coaching: strList(o.coaching).join('\n'),
      cond: String(o.condition || '').trim(),
      homework: strList(o.homework).join('\n'),
      summary: String(o.member_summary || '').trim(),
      tnote: String(o.trainer_note || '').trim(),
      next: { focus: String(np.focus || '').trim(), items: items, by: 'ai' },
      uncertain: strList(o.uncertain)
    };
  };

  // ---------- 기간 통계 ----------
  L.periodStats = function (sessions, inbody, fromTs, toTs) {
    var ss = (sessions || []).filter(function (s) { return s.status !== 'live' && s.startAt >= fromTs && s.startAt <= toTs; })
      .sort(function (a, b) { return a.startAt - b.startAt; });
    var minutes = 0, partSets = {}, exMap = {}, volume = 0;
    ss.forEach(function (s) {
      if (s.endAt) minutes += Math.max(0, Math.round((s.endAt - s.startAt) / 60000));
      volume += L.sessionVolume(s);
      (s.entries || []).forEach(function (e) {
        var sets = L.filledSets(e).filter(function (x) { return x.done; });
        if (!sets.length) return;
        partSets[e.part || '기타'] = (partSets[e.part || '기타'] || 0) + sets.length;
        var ws = sets.map(function (x) { return Number(x.w) || 0; });
        var top = Math.max.apply(null, ws);
        var rec = exMap[e.name] || (exMap[e.name] = { name: e.name, part: e.part, n: 0, first: null, last: null, unit: e.unit || 'rep' });
        rec.n++;
        if (rec.first == null) rec.first = top;
        rec.last = top;
      });
    });
    var exs = Object.keys(exMap).map(function (k) { return exMap[k]; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
    var ib = (inbody || []).filter(function (r) { var t = new Date(r.date).getTime(); return t >= fromTs - 86400000 && t <= toTs + 86400000; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return {
      count: ss.length, minutes: minutes, volume: volume, partSets: partSets, exercises: exs,
      inbodyFirst: ib.length ? ib[0] : null, inbodyLast: ib.length > 1 ? ib[ib.length - 1] : null
    };
  };

  L.INBODY_FIELDS = [
    ['weight', '체중', 'kg'], ['smm', '골격근량', 'kg'], ['fatMass', '체지방량', 'kg'], ['fatPct', '체지방률', '%'],
    ['bmi', 'BMI', ''], ['bmr', '기초대사량', 'kcal'], ['visceral', '내장지방레벨', ''], ['score', '인바디 점수', '점']
  ];
  L.delta = function (cur, prev) {
    if (cur == null || prev == null) return '';
    var d = Math.round((Number(cur) - Number(prev)) * 10) / 10;
    if (!isFinite(d) || d === 0) return '변화 없음';
    return (d > 0 ? '+' : '') + d;
  };

  L.CONSENT_VER = 3;   // 동의 문구 판. 2 = 글 기록 기준(받아쓴 기록이 있어야 자동 확인), 3 = 회원 전용 운동일지 주소(서버 보관) 추가·한 번에 동의
  L.CONSENT_LEAD = '수업 녹음은 회원님의 정확한 운동 빈도와 강도 설정, 운동 목적에 맞춘 프로그램 구성, 부상 방지, 체력과 신체 능력 향상을 위해서만 사용됩니다. 녹음 파일은 글로 변환되어 내셔널짐의 업무용 기기와 저장 서버에 안전하게 보관되며, 정리된 수업 기록을 제외한 원본 녹음은 변환 즉시 파기됩니다.';
  // ---------- 회원 전용 운동일지 주소 ----------
  // 내셔널짐 주소(대표님이 도메인을 연결하면 열림). 열리기 전에는 지금 주소의 log.html 로 보낸다.
  L.PUBLIC_BASE = 'https://pt.nationalgym.kr';
  L.LOG_MAX = 20;   // 운동일지에 담는 최근 수업 수
  // 회원마다 하나. 짐작할 수 없는 무작위 22자(영문·숫자·-·_)
  L.newRid = function (rand) {
    var b = new Uint8Array(16), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', out = '';
    if (rand) rand(b); else if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    var bits = 0, acc = 0;
    for (var j = 0; j < b.length; j++) { acc = (acc << 8) | b[j]; bits += 8; while (bits >= 6) { bits -= 6; out += A[(acc >> bits) & 63]; } }
    if (bits) out += A[(acc << (6 - bits)) & 63];
    return out;
  };
  L.RID_RE = /^[A-Za-z0-9_-]{22,64}$/;
  // pub = 내셔널짐 주소가 열려 있는지, here = 지금 앱 주소(# 앞)
  L.logUrl = function (rid, pub, here) {
    if (!rid) return '';
    if (pub) return L.PUBLIC_BASE + '/log/' + rid;
    // 짧은 주소: 앱 폴더(pt/) 옆의 l/ 로 보낸다 → …/l/?<id> (그 화면이 운동일지로 넘긴다)
    return new URL('../l/', String(here || '').split('#')[0].split('?')[0]).href + '?' + rid;
  };

  L.confirmLabel = function (m) { return m === 'auto' ? '자동 확인' : m === 'sign' ? '회원 직접 서명' : m === 'paper' ? '종이 서명' : m === 'trainer' ? '트레이너 확인' : '확인 전'; };

  // ---------- 종목별 기록 ----------
  // 한 종목의 그날 대표 기록. 무게가 있으면 가장 무거운 무게, 없으면 가장 많이 한 횟수·시간. 완료 표시한 세트만 센다.
  L.entryBest = function (e) {
    var unit = (e && e.unit) || 'rep', w = null, wr = null, r = null;
    ((e && e.sets) || []).forEach(function (s) {
      if (!s || !s.done) return;
      var sw = Number(s.w) || 0, sr = Number(s.r) || 0;
      if (unit === 'rep' && sw > 0) {
        if (w == null || sw > w) { w = sw; wr = sr > 0 ? sr : null; }
        else if (sw === w && sr > (wr || 0)) wr = sr;
      }
      if (sr > 0 && (r == null || sr > r)) r = sr;
    });
    if (w != null) return { kind: 'w', v: w, reps: wr, label: U.fnum(w) + 'kg' + (wr ? ' × ' + U.fnum(wr) + '회' : '') };
    if (r != null) return { kind: unit === 'rep' ? 'r' : unit, v: r, reps: null, label: U.fnum(r) + L.unitLabel(unit) };
    return null;
  };
  L.kindUnit = function (kind) { return kind === 'w' ? 'kg' : L.unitLabel(kind === 'r' ? 'rep' : kind); };
  // 종목 하나의 볼륨(무게 × 횟수 합). 맨몸·시간 운동은 0. 참고용 값이다.
  L.entryVolume = function (e) {
    if (!e || (e.unit && e.unit !== 'rep')) return 0;
    var v = 0;
    (e.sets || []).forEach(function (s) { if (s && s.done && s.w && s.r) v += Number(s.w) * Number(s.r); });
    return Math.round(v * 10) / 10;
  };
  // 회원의 수업 목록에서 한 종목의 날짜별 기록(오래된 것부터). pr = 같은 종류의 앞선 기록을 모두 넘은 날(첫 기록은 견줄 것이 없어 표시하지 않는다)
  L.exHistory = function (sessions, name) {
    var k = U.norm(name), rows = [];
    (sessions || []).filter(function (s) { return s && s.status !== 'live'; }).sort(function (a, b) { return a.startAt - b.startAt; }).forEach(function (s) {
      var best = null, vol = 0, texts = [], part = '', unit = 'rep', nm = '';
      (s.entries || []).forEach(function (e) {
        if (U.norm(e.name) !== k) return;
        var b = L.entryBest(e); if (!b) return;
        if (!best || (b.kind === 'w' && best.kind !== 'w') || (b.kind === best.kind && b.v > best.v)) best = b;
        vol += L.entryVolume(e); texts.push(L.setsSummary(e, true)); part = e.part || part; unit = e.unit || unit; nm = e.name;
      });
      if (best) rows.push({ sid: s.id, at: s.startAt, kind: best.kind, v: best.v, label: best.label, vol: Math.round(vol * 10) / 10, text: texts.filter(Boolean).join(', '), part: part, unit: unit, name: nm, imp: !!s.imp });
    });
    var top = {};
    rows.forEach(function (r) {
      var t = top[r.kind];
      r.prev = t != null ? t : null; r.pr = t != null && r.v > t;
      if (t == null || r.v > t) top[r.kind] = r.v;
    });
    return rows;
  };
  // 이 수업의 이 종목이 그때까지의 최고 기록을 넘었는지. 넘었으면 { kind, v, prev, label, prevLabel }
  L.prOf = function (sessions, session, entry) {
    var b = L.entryBest(entry); if (!b || !session) return null;
    var k = U.norm(entry.name), prev = null;
    (sessions || []).forEach(function (s) {
      if (!s || s.id === session.id || s.status === 'live' || !(s.startAt < session.startAt)) return;
      (s.entries || []).forEach(function (e) {
        if (U.norm(e.name) !== k) return;
        var x = L.entryBest(e);
        if (x && x.kind === b.kind && (prev == null || x.v > prev)) prev = x.v;
      });
    });
    if (prev == null || !(b.v > prev)) return null;
    return { kind: b.kind, v: b.v, prev: prev, label: b.label, prevLabel: U.fnum(prev) + L.kindUnit(b.kind) };
  };
  // 회원이 해 온 종목 목록(최근에 한 순)
  L.memberExercises = function (sessions) {
    var map = {};
    (sessions || []).filter(function (s) { return s && s.status !== 'live'; }).sort(function (a, b) { return a.startAt - b.startAt; }).forEach(function (s) {
      var seen = {};
      (s.entries || []).forEach(function (e) {
        var b = L.entryBest(e); if (!b) return;
        var k = U.norm(e.name), r = map[k] || (map[k] = { name: e.name, part: e.part || '기타', unit: e.unit || 'rep', n: 0, lastAt: 0, last: '', best: null, w: false });
        if (!seen[k]) { r.n++; seen[k] = 1; }
        r.name = e.name; r.part = e.part || r.part; r.lastAt = s.startAt; r.last = b.label;
        if (b.kind === 'w') r.w = true;
        if (!r.best || (b.kind === 'w' && r.best.kind !== 'w') || (b.kind === r.best.kind && b.v > r.best.v)) r.best = b;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.lastAt - a.lastAt || b.n - a.n; });
  };

  // ---------- 자료 합치기 ----------
  // cur·inc = { members, sessions, inbody, ledger }. 이 기기의 자료(cur)는 지우지 않고 들어오는 자료(inc)를 더한다.
  // 백업 합치기: 번호(id)가 같은 것끼리만 같은 것으로 본다. 같은 수업은 더 나중에 고친 쪽을 남긴다.
  // 지난 기록 옮기기(opt.history): 이름이 같은 회원이 한 명이면 그 회원에 붙이고, 수업은 '옮긴 기록'으로만 넣는다(수업 확인·횟수 차감 없음).
  L.mergeDump = function (cur, inc, opt) {
    opt = opt || {}; cur = cur || {}; inc = inc || {};
    var put = { members: [], sessions: [], inbody: [], ledger: [] }, del = { ledger: [] };
    var st = { mAdd: 0, mSame: 0, mDup: 0, sAdd: 0, sUpd: 0, sKeep: 0, sLive: 0, sLost: 0, iAdd: 0, lAdd: 0, lDel: 0, amb: [] };
    var mById = {}, mByName = {}, idmap = {};
    function nameKey(m) { return String((m && m.name) || '').trim(); }
    (cur.members || []).forEach(function (m) { mById[m.id] = m; var k = nameKey(m); (mByName[k] = mByName[k] || []).push(m); });
    (inc.members || []).forEach(function (m) {
      if (!m || !m.id || !nameKey(m)) return;
      if (mById[m.id]) { idmap[m.id] = m.id; st.mSame++; return; }
      var same = mByName[nameKey(m)] || [];
      if (opt.history && same.length === 1) { idmap[m.id] = same[0].id; st.mSame++; return; }
      if (opt.history && same.length > 1) { if (st.amb.indexOf(nameKey(m)) < 0) st.amb.push(nameKey(m)); return; }
      if (same.length) st.mDup++;
      idmap[m.id] = m.id; put.members.push(m); mById[m.id] = m; (mByName[nameKey(m)] = mByName[nameKey(m)] || []).push(m); st.mAdd++;
    });
    var sById = {}, fin = {};
    (cur.sessions || []).forEach(function (s) { sById[s.id] = s; });
    (inc.sessions || []).forEach(function (s) {
      if (!s || !s.id) return;
      var mid = idmap[s.memberId]; if (!mid) { st.sLost++; return; }
      if (s.status === 'live') { st.sLive++; return; }
      var have = sById[s.id];
      if (have) {
        if (have.status === 'live' || !((s.updatedAt || 0) > (have.updatedAt || 0))) { st.sKeep++; return; }
        st.sUpd++;
      } else st.sAdd++;
      var c = s;
      if (mid !== s.memberId || opt.history) { c = Object.assign({}, s, { memberId: mid }); if (opt.history) { c.imp = true; c.confirm = null; c.status = 'done'; } }
      put.sessions.push(c); fin[c.id] = c;
    });
    var iKey = {};
    (cur.inbody || []).forEach(function (r) { iKey[r.id] = 1; iKey[r.memberId + '|' + r.date] = 1; });
    (inc.inbody || []).forEach(function (r) {
      if (!r || !r.id) return;
      var mid = idmap[r.memberId]; if (!mid) return;
      if (iKey[r.id] || iKey[mid + '|' + r.date]) return;
      iKey[r.id] = iKey[mid + '|' + r.date] = 1;
      put.inbody.push(mid === r.memberId ? r : Object.assign({}, r, { memberId: mid })); st.iAdd++;
    });
    if (!opt.history) {
      var lById = {};
      (cur.ledger || []).forEach(function (l) { lById[l.id] = l; });
      (inc.ledger || []).forEach(function (l) {
        if (!l || !l.id || lById[l.id]) return;
        var mid = idmap[l.memberId]; if (!mid) return;
        if (l.type === 'use' && l.sessionId) {
          // 차감은 합친 뒤의 그 수업이 확인된 상태일 때만 들여온다
          var s = fin[l.sessionId] || sById[l.sessionId];
          if (!s || !s.confirm) return;
        }
        lById[l.id] = l; put.ledger.push(l); st.lAdd++;
      });
      // 들어온 쪽이 더 나중 기록인데 확인이 취소된 수업이면, 이 기기에 남아 있던 그 수업의 차감도 지운다
      (cur.ledger || []).forEach(function (l) {
        if (l.type === 'use' && l.sessionId && fin[l.sessionId] && !fin[l.sessionId].confirm) { del.ledger.push(l.id); st.lDel++; }
      });
    }
    return { put: put, del: del, stat: st };
  };

  // ---------- 표로 된 지난 기록 읽기 ----------
  var COLS = {
    member: ['회원', '회원명', '이름', '성함', '성명', 'name', 'member'],
    date: ['날짜', '일자', '수업일', '운동일', '일시', 'date'],
    ex: ['운동', '종목', '운동명', '종목명', '동작', 'exercise'],
    w: ['무게', '중량', '무게(kg)', '중량(kg)', 'kg', 'weight'],
    r: ['횟수', '반복', '반복수', '회', '횟수(회)', 'reps', 'rep'],
    sets: ['세트', '세트수', 'sets', 'set'],
    note: ['메모', '비고', '특이사항', '코멘트', 'note', 'memo'],
    part: ['부위', 'part']
  };
  function hkey(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function splitLine(line, sep) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur === '') q = true;
      else if (c === sep) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(function (x) { return x.trim(); });
  }
  // 날짜 글자를 그날 낮 12시 시각으로. 읽지 못하면 null
  L.parseDate = function (v, now) {
    v = String(v == null ? '' : v).trim(); if (!v) return null;
    var y, mo, d, m;
    if ((m = v.match(/^(\d{4})\s*[-.\/년]\s*(\d{1,2})\s*[-.\/월]\s*(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{2})\s*[-.\/]\s*(\d{1,2})\s*[-.\/]\s*(\d{1,2})(?!\d)/))) { y = 2000 + (+m[1]); mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{4})(\d{2})(\d{2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{1,2})\s*[\/.월]\s*(\d{1,2})\s*일?(?!\d)/))) {
      // 연도가 없으면 올해로 보고, 그 날짜가 아직 오지 않았으면 지난해로 본다
      var n = new Date(now || Date.now()); y = n.getFullYear(); mo = +m[1]; d = +m[2];
      if (new Date(y, mo - 1, d, 12).getTime() > n.getTime() + 86400000) y--;
    }
    else if (/^\d{5}(\.\d+)?$/.test(v) && +v > 30000 && +v < 60000) {
      // 엑셀 날짜 번호(1900년 기준 일수)
      var t = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000);
      y = t.getUTCFullYear(); mo = t.getUTCMonth() + 1; d = t.getUTCDate();
    }
    else return null;
    if (!(y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    var dt = new Date(y, mo - 1, d, 12, 0, 0, 0);
    if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt.getTime();
  };
  function numList(v) {
    v = String(v == null ? '' : v).trim(); if (!v) return [];
    return v.split(/[\/,\-~\s]+/).map(function (x) { return U.num(String(x).replace(/[^0-9.]/g, '')); }).filter(function (x) { return x != null && x >= 0; });
  }
  // 표(첫 줄이 칸 이름) → { rows, bad, miss, cols }. 탭·쉼표로 나뉜 글을 읽는다.
  L.parseTable = function (text, now) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (x) { return x.trim(); });
    var res = { rows: [], bad: [], miss: [], cols: {}, lines: Math.max(0, lines.length - 1) };
    if (!lines.length) { res.miss = ['날짜', '운동']; return res; }
    var sep = lines[0].indexOf('\t') >= 0 ? '\t' : lines[0].indexOf(';') >= 0 && lines[0].indexOf(',') < 0 ? ';' : ',';
    var head = splitLine(lines[0], sep).map(hkey), ix = {};
    Object.keys(COLS).forEach(function (k) {
      for (var i = 0; i < head.length; i++) if (COLS[k].indexOf(head[i]) >= 0) { ix[k] = i; break; }
    });
    res.cols = ix;
    if (ix.date == null) res.miss.push('날짜');
    if (ix.ex == null) res.miss.push('운동');
    if (res.miss.length) return res;
    var lastMember = '', lastDate = null;
    for (var n = 1; n < lines.length; n++) {
      var c = splitLine(lines[n], sep);
      var get = function (k) { return ix[k] == null ? '' : (c[ix[k]] || ''); };
      var name = get('ex');
      // 병합한 칸처럼 회원·날짜가 빈 줄은 윗줄 값을 잇는다
      var member = get('member') || lastMember, at = get('date') ? L.parseDate(get('date'), now) : lastDate;
      if (get('member')) lastMember = get('member');
      if (!name) { if (get('date') && at) lastDate = at; continue; }
      if (!at) { res.bad.push({ n: n + 1, why: get('date') ? '날짜를 읽지 못함' : '날짜 없음', text: lines[n].slice(0, 60) }); continue; }
      lastDate = at;
      var rawR = get('r'), ws = numList(get('w')), rs = numList(rawR), sets = parseInt(String(get('sets')).replace(/[^0-9]/g, ''), 10) || 0;
      var cnt = Math.max(ws.length, rs.length, sets, 1);
      if (cnt > 20) cnt = 20;
      var list = [];
      for (var i = 0; i < cnt; i++) {
        var w = ws.length ? ws[Math.min(i, ws.length - 1)] : null, r = rs.length ? rs[Math.min(i, rs.length - 1)] : null;
        list.push({ w: w > 0 ? w : null, r: r > 0 ? r : null, done: true });
      }
      if (!list.some(function (x) { return x.w != null || x.r != null; })) { res.bad.push({ n: n + 1, why: '무게·횟수 없음', text: lines[n].slice(0, 60) }); continue; }
      res.rows.push({ member: member.trim(), at: at, name: name.slice(0, 40), sets: list, unit: /초/.test(rawR) ? 'sec' : /분/.test(rawR) ? 'min' : '', note: get('note').slice(0, 200), part: get('part') });
    }
    return res;
  };
  function shash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  // 읽은 줄을 이 앱의 자료 꼴로. fallbackMember = 표에 회원 칸이 없을 때 쓸 이름
  L.tableToDump = function (rows, fallbackMember, now) {
    now = now || Date.now();
    var members = {}, sessions = {}, skipped = 0;
    (rows || []).forEach(function (r) {
      var mn = String(r.member || fallbackMember || '').trim();
      if (!mn) { skipped++; return; }
      var mk = shash(mn), m = members[mk] || (members[mk] = { id: 'imp_m_' + mk, name: mn.slice(0, 30), phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: now, consent: null, nextPlan: null, imp: true });
      var sid = 'imp_' + mk + '_' + U.ymd(r.at);
      var s = sessions[sid] || (sessions[sid] = {
        id: sid, memberId: m.id, status: 'done', imp: true, startAt: r.at, endAt: r.at, planMin: 0, extraMin: 0, no: null, tot: null,
        trainer: '', branch: '', endedBy: 'import', rec: false, tx: [], memos: [], feel: '', pain: '', entries: [],
        coaching: '', cond: '', homework: '', summary: '', tnote: '', next: null, uncertain: [], aiState: '', edited: {}, confirm: null,
        createdAt: now, updatedAt: now, doneAt: now
      });
      var x = L.matchExercise(r.name), exact = x && U.norm(x.n) === U.norm(r.name);
      s.entries.push({
        id: 'e' + shash(sid + '|' + s.entries.length + '|' + r.name), name: exact ? x.n : r.name,
        part: exact ? x.p : (L.PARTS.indexOf(r.part) >= 0 ? r.part : '기타'), unit: r.unit || (exact ? x.u : 'rep'),
        sets: r.sets, note: r.note || '', src: 'import'
      });
    });
    return {
      app: 'ngpt', ver: 1, kind: 'migrate', at: new Date(now).toISOString(), skipped: skipped,
      data: { members: Object.keys(members).map(function (k) { return members[k]; }), sessions: Object.keys(sessions).map(function (k) { return sessions[k]; }), inbody: [], ledger: [] }
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
})(typeof window !== 'undefined' ? window : globalThis);
