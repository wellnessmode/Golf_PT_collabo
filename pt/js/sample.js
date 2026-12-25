/* 내셔널짐 PT 수업일지 — 둘러보기용 샘플 자료. 모두 가상의 인물이며 실제 회원과 무관하다. */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U;

  function set(w, r, done) { return { w: w, r: r, done: done !== false }; }
  function entry(name, part, unit, sets, note) { return { id: U.uid('e'), name: name, part: part, unit: unit || 'rep', sets: sets, note: note || '', src: 'manual' }; }
  // 종목 피드백(잘된 점, 다음에 신경 쓸 점, 자세 포인트)을 붙인 종목
  function withFb(e, w, f, c) { e.fb = { w: w || '', f: f || '', c: c || [] }; return e; }

  NG.sample = function (now, trainer, branch) {
    var DAY = 86400000;
    var at = function (daysAgo, h, m) { var d = new Date(now - daysAgo * DAY); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
    var members = [], sessions = [], inbody = [], ledger = [];

    // ---- 회원 1: 수업 기록·인바디·다음 계획이 있는 회원 ----
    var a = {
      id: 'sample-a', name: '김하늘', sample: true, phone: '', gender: '여', birthYear: 1992,
      goal: '체지방 감량, 하체 근력 강화', caution: '오른쪽 무릎이 깊게 굽힐 때 불편함. 깊은 스쿼트는 통증 없는 범위까지만.',
      memo: '', createdAt: at(30, 10),
      consent: { v: 2, rec: true, health: true, auto: true, at: at(21, 10), sig: null, sample: true },
      nextPlan: {
        focus: '하체 근력, 무릎 부담 없는 범위 유지', by: 'rule',
        items: [
          { name: '레그 프레스', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 85, note: '지난번 전 세트 완료 → +5kg' },
          { name: '힙 쓰러스트', part: '하체', unit: 'rep', sets: 3, reps: 12, w: 45, note: '지난번 전 세트 완료 → +5kg' },
          { name: '레그 컬', part: '하체', unit: 'rep', sets: 3, reps: 15, w: 25, note: '지난번과 동일' },
          { name: '랫풀다운', part: '등', unit: 'rep', sets: 3, reps: 12, w: 32.5, note: '지난번 전 세트 완료 → +2.5kg' },
          { name: '플랭크', part: '코어', unit: 'sec', sets: 3, reps: 45, w: null, note: '지난번 완료 → +5초' }
        ]
      }
    };
    members.push(a);
    ledger.push({ id: 'sample-la0', memberId: a.id, type: 'add', qty: 20, at: at(30, 10), note: 'PT 20회 등록' });
    var aDays = [[14, 60, 30, 20], [10, 70, 35, 22.5], [7, 75, 40, 25], [3, 80, 40, 30]];
    aDays.forEach(function (d, i) {
      var st = at(d[0], 10, 0), id = 'sample-as' + i;
      sessions.push({
        id: id, memberId: a.id, status: 'done', startAt: st, endAt: st + 50 * 60000, planMin: 50, extraMin: 0, no: i + 1, tot: 20,
        trainer: trainer, branch: branch, endedBy: 'auto', rec: false, tx: [], memos: [], feel: 'ok', pain: '',
        entries: [
          withFb(entry('레그 프레스', '하체', 'rep', [set(d[1], 12), set(d[1], 12), set(d[1], 12)]),
            '무릎과 발끝 방향을 끝까지 같게 유지했습니다.', '내려올 때 속도를 조금 더 천천히 가져갑니다.', ['발끝과 무릎은 같은 방향', '허리는 등받이에 붙이기']),
          i === 3 ? withFb(entry('힙 쓰러스트', '하체', 'rep', [set(d[2], 12), set(d[2], 12), set(d[2], 12)]), '맨 위에서 1초 멈추는 동작이 안정적이었습니다.', '', ['턱은 살짝 당기기'])
            : entry('힙 쓰러스트', '하체', 'rep', [set(d[2], 12), set(d[2], 12), set(d[2], 12)]),
          entry('레그 컬', '하체', 'rep', [set(25, 15), set(25, 15), set(25, 12, i < 3 ? true : false)]),
          entry('랫풀다운', '등', 'rep', [set(d[3], 12), set(d[3], 12), set(d[3], 12)]),
          entry('플랭크', '코어', 'sec', [set(null, 40), set(null, 40), set(null, 40)])
        ],
        coaching: '레그 프레스에서 무릎이 안쪽으로 모이지 않게 발끝 방향 유지\n힙 쓰러스트 맨 위에서 1초 멈춤',
        cond: i === 3 ? '무릎 불편감 없음. 컨디션 보통.' : '컨디션 보통.',
        homework: '하루 20분 걷기\n자기 전 고관절 스트레칭 5분',
        high: i === 0 ? '첫 수업의 기본 동작을 모두 마쳤습니다' : '레그 프레스 무게를 지난 수업보다 올려 전 세트를 마쳤습니다\n힙 쓰러스트 자세가 끝까지 흐트러지지 않았습니다',
        summary: '오늘은 하체 위주로 진행했습니다. 레그 프레스와 힙 쓰러스트 모두 계획한 세트를 마쳤습니다. 다음 수업에서는 무게를 조금 올려 진행하겠습니다.',
        tnote: '무릎 각도 90도 안쪽에서만 진행. 레그 컬 마지막 세트 횟수 확인.',
        next: U.clone(a.nextPlan), uncertain: [], aiState: 'sample', edited: {},
        confirm: { m: 'auto', at: st + 50 * 60000, by: trainer, consentAt: a.consent.at, sig: null },
        sample: true, createdAt: st, updatedAt: st + 55 * 60000
      });
      ledger.push({ id: 'sample-lu' + i, memberId: a.id, type: 'use', qty: -1, sessionId: id, at: st + 50 * 60000, note: '' });
    });
    inbody.push({ id: 'sample-ia0', memberId: a.id, date: U.ymd(at(28, 9)), weight: 62.4, smm: 22.1, fatMass: 19.8, fatPct: 31.7, bmi: 23.5, bmr: 1290, visceral: 7, score: 70, memo: '' });
    inbody.push({ id: 'sample-ia1', memberId: a.id, date: U.ymd(at(2, 9)), weight: 61.1, smm: 22.6, fatMass: 18.2, fatPct: 29.8, bmi: 23.0, bmr: 1302, visceral: 6, score: 72, memo: '' });

    // ---- 회원 2: 검토할 일지가 하나 있는 회원("AI로 정리"를 시험해 볼 수 있게 샘플 동의를 넣어 둔다) ----
    var b = {
      id: 'sample-b', name: '박도윤', sample: true, phone: '', gender: '남', birthYear: 1988,
      goal: '상체 근력, 굽은 어깨 자세 개선', caution: '', memo: '', createdAt: at(8, 19),
      consent: { v: 2, rec: true, health: true, auto: true, at: at(8, 19), sig: null, sample: true }, nextPlan: null
    };
    members.push(b);
    ledger.push({ id: 'sample-lb0', memberId: b.id, type: 'add', qty: 10, at: at(8, 19), note: 'PT 10회 등록' });
    var bst = at(1, 19, 0);
    sessions.push({
      id: 'sample-bs0', memberId: b.id, status: 'draft', startAt: bst, endAt: bst + 50 * 60000, planMin: 50, extraMin: 0, no: 1, tot: 10,
      trainer: trainer, branch: branch, endedBy: 'auto', rec: false,
      tx: [{ q: 1, t: '오늘은 상체 위주로 갈게요. 벤치프레스 40킬로로 열 개 세 세트 하고, 어깨가 말리지 않게 견갑 먼저 모으고 내려오세요. 시티드 로우는 30킬로 열두 개씩. 마지막에 페이스 풀 가볍게 하고 마무리할게요.' }],
      memos: [{ at: bst + 20 * 60000, text: '벤치프레스 내려올 때 왼쪽 어깨가 먼저 들림' }], feel: 'good', pain: '',
      entries: [
        withFb(entry('벤치프레스', '가슴', 'rep', [set(40, 10), set(40, 10), set(40, 8)]),
          '견갑을 모은 자세로 두 세트를 마쳤습니다.', '내려올 때 왼쪽 어깨가 먼저 들리지 않게 봅니다.', ['견갑 먼저 모으기', '손목은 팔꿈치 바로 위']),
        entry('시티드 로우', '등', 'rep', [set(30, 12), set(30, 12), set(30, 12)]),
        entry('페이스 풀', '어깨', 'rep', [set(15, 15), set(15, 15)])
      ],
      coaching: '벤치프레스 전에 견갑을 먼저 모으고 시작\n시티드 로우 당길 때 어깨가 올라가지 않게',
      cond: '컨디션 좋음.', homework: '벽에 등 대고 팔 올리기 10회 × 2세트',
      high: '시티드 로우를 세 세트 모두 같은 횟수로 마쳤습니다',
      summary: '첫 수업으로 상체 기본 동작을 점검했습니다. 벤치프레스와 시티드 로우를 진행했고, 어깨 위치를 잡는 연습을 함께 했습니다.',
      tnote: '왼쪽 어깨 움직임 다음 수업에 다시 확인.',
      next: {
        focus: '상체 기본 동작, 어깨 위치 잡기', by: 'rule', items: [
          { name: '벤치프레스', part: '가슴', unit: 'rep', sets: 3, reps: 10, w: 40, note: '지난번 일부 미완료 → 같은 무게' },
          { name: '시티드 로우', part: '등', unit: 'rep', sets: 3, reps: 12, w: 32.5, note: '지난번 전 세트 완료 → +2.5kg' },
          { name: '페이스 풀', part: '어깨', unit: 'rep', sets: 2, reps: 15, w: 17, note: '지난번 전 세트 완료 → +2kg' }
        ]
      },
      uncertain: [], aiState: 'sample', edited: {}, confirm: null, sample: true, createdAt: bst, updatedAt: bst + 52 * 60000
    });
    return { members: members, sessions: sessions, inbody: inbody, ledger: ledger };
  };
  NG.F = NG.F || {}; NG.F.sample = '2.1.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
