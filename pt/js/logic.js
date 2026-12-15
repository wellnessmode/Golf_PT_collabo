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
    });
    return { total: total, remain: remain, used: used };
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
  L.parseAiJson = function (text) {
    var t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('AI 응답에서 내용을 찾지 못했습니다');
    return JSON.parse(t.slice(a, b + 1));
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

  L.confirmLabel = function (m) { return m === 'auto' ? '자동 확인' : m === 'sign' ? '회원 직접 서명' : m === 'trainer' ? '트레이너 확인' : '확인 전'; };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
})(typeof window !== 'undefined' ? window : globalThis);
