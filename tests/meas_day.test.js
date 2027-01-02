// 측정 칸 v10.12 시험 — 설치할 것 없이  node tests/meas_day.test.js  로 돌린다.
// 실제 파일(js/app_measure.js · js/app_core.js 의 샷 정렬과 샷 자동 저장 · js/app_dashboard.js 의 영상 키 · report.html 의 [트랙맨 측정] 칸)로 확인한다:
//  1 같은 날 기록 묶기(클럽을 따로 재거나 다시 쟀을 때)  2 회원 화면 요약 · 비교 · 일지가 그날 친 클럽을 모두 쓰는지
//  3 클럽별 테스트(v10.15) — 아이언 · 드라이버 시작·종료 버튼, 받은 구 수, 누르기 전 샷 넣기  4 타석 카드에 바로 보이는 평균·표준편차 · 늘어나는 거리
//  5 회원 리포트: 연습구 빼기 · [트랙맨 측정] 칸 내용(늘어나는 거리 · 가장 잘 맞은 샷 영상)  6 샷 목록 정렬  7 report.html 그리기
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
function read(f){ return fs.readFileSync(path.join(root, f), 'utf8'); }
function fnSrc(src, name){   // 최상위 함수 1개 (한 줄 함수 또는 '}' 만 있는 줄까지)
  var L = src.split('\n'), i = L.findIndex(function(l){ return l.indexOf('function ' + name + '(') === 0; });
  assert.ok(i !== -1, '함수를 찾지 못함: ' + name);
  if(/\}\s*(\/\/.*)?$/.test(L[i]) && (L[i].match(/\{/g) || []).length === (L[i].match(/\}/g) || []).length) return L[i];
  var j = i + 1; while(j < L.length && L[j] !== '}') j++;
  return L.slice(i, j + 1).join('\n');
}
var core = read('js/app_core.js'), dash = read('js/app_dashboard.js');
var T0 = Date.parse('2026-12-22T07:00:00Z'), MIN = 60000;   // 16:00 KST

function makeCtx(){
  var W = { now: T0 + 60 * MIN, confirm: true, asked: [], toasts: [], dirty: [], reassigned: [] };
  var ctx = {
    console: { warn: function(){}, log: console.log, error: console.error },
    JSON: JSON, Math: Math, Object: Object, Array: Array, String: String, Number: Number, RegExp: RegExp, Promise: Promise,
    isFinite: isFinite, parseFloat: parseFloat, parseInt: parseInt, isNaN: isNaN, setTimeout: function(){ return 0; }, clearTimeout: function(){},
    S: { currentRole: 'trainer', currentUser: '시험 트레이너', members: [{ id: 'm1', name: '시험 회원', reportId: 'rpt_x' }], assessments: {}, shotEvents: [], activeSessions: {}, selectedMember: 'm1' },
    AGENT_EMPTY_MEMBER: '__none__',
    save: function(){}, render: function(){}, syncAssessUp: function(){}, logActivity: function(){}, logAudit: function(){},
    liveToast: function(m){ W.toasts.push(m); }, liveToastSafe: function(m){ W.toasts.push(m); },
    confirm: function(m){ W.asked.push(String(m)); return W.confirm; }, alert: function(){},
    esc: function(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); },
    safeId: function(s){ return String(s == null ? '' : s).replace(/[^A-Za-z0-9_\-|:.]/g, ''); },
    localDay: function(t){ return new Date((typeof t === 'number' ? t : Date.parse(t)) + 9 * 3600000).toISOString().slice(0, 10); },   // 한국 날짜
    _clubKo: function(c){ return ({ '7Iron': '7번 아이언', Driver: '드라이버' })[c] || c; },
    _isMetricShot: function(){ return true; },
    getBay: function(id){ return { id: id, name: '3번룸', type: 'lesson_only' }; },
    isStaleSession: function(){ return false; }, isOwnerWatchMember: function(){ return false; },
    markReportDirty: function(mid, by){ W.dirty.push([mid, by]); },
    cloud: { reassignShot: function(id){ W.reassigned.push(id); } }
  };
  ctx.window = ctx;
  ctx.Date = class extends Date { constructor(...a){ if(a.length) super(...a); else super(W.now); } static now(){ return W.now; } };
  vm.createContext(ctx);
  vm.runInContext([fnSrc(core, 'bayMode'), fnSrc(core, 'shotNewestFirst'), fnSrc(core, 'reconcileAgentShots'), fnSrc(dash, '_shotAngles'), read('js/app_measure.js')].join('\n'), ctx);
  W.ctx = ctx; return W;
}
// 샷 만들기 — t 분(T0 기준). 주인 없는 샷은 owner=''
function shot(id, club, tMin, bs, ca, o){
  o = o || {};
  var t = new Date(T0 + tMin * MIN).toISOString();
  var d = { _src: 'trackman_io', club: club, measuredAt: t, ballSpeed: bs, carry: ca, totalSide: (o.side == null ? ((bs * 10) % 9) - 4 : o.side) };
  if(o.cs !== undefined){ if(o.cs != null) d.clubSpeed = o.cs; } else d.clubSpeed = bs / 1.4;
  if(o.video){ d.videoDL = 'bay3/' + id + '_scene.mp4'; d.videoFO = 'bay3/' + id + '_fo.mp4'; }
  var owner = (o.owner === undefined) ? 'm1' : o.owner;
  return { id: id, bayId: 'bay3', memberId: owner, memberName: owner ? '시험 회원' : '', author: '시험 트레이너', source: 'agent', ts: t, data: d };
}
function series(prefix, club, startMin, n, bs0, o){
  var out = []; for(var i = 0; i < n; i++) out.push(shot(prefix + ('0000000' + i).slice(-7) + 'xx', club, startMin + i * 0.5, bs0 + i, (bs0 + i) * 3, o)); return out;
}

// ---------- 1 · 2  같은 날 기록 묶기 ----------
(function(){
  var W = makeCtx(), c = W.ctx, S = c.S;
  // 12/15(첫 측정): 한 번에 아이언 15구(연습 5) · 드라이버 15구(연습 5)
  var d1 = series('a7', '7Iron', -7 * 1440, 15, 40).concat(series('ad', 'Driver', -7 * 1440 + 10, 15, 58));
  var r1 = c.measSaveRecord('m1', d1, { from: T0 - 7 * 1440 * MIN - 1000, to: T0 - 7 * 1440 * MIN + 20 * MIN, src: 'live', bay: 'bay3' });
  // 12/22: ① 아이언만 재고 마침 ② 드라이버만 재고 마침 (클럽을 따로 잰 경우)
  var i2 = series('b7', '7Iron', 5, 15, 42), dr2 = series('bd', 'Driver', 20, 15, 60);
  var r2 = c.measSaveRecord('m1', i2, { from: T0 + 4 * MIN, to: T0 + 14 * MIN, src: 'live', bay: 'bay3' });
  var r3 = c.measSaveRecord('m1', dr2, { from: T0 + 19 * MIN, to: T0 + 29 * MIN, src: 'live', bay: 'bay3' });
  assert.ok(r1 && r2 && r3);
  var recs = c.measRecords('m1'), views = c.measDayViews(recs);
  assert.strictEqual(recs.length, 3); assert.strictEqual(views.length, 2, '날짜 2일');
  var last = views[1];
  assert.strictEqual(last.date, '2026-12-22');
  assert.deepStrictEqual(Array.from(last.clubs, function(p){ return p.c.club + ':' + p.n; }), ['7Iron:10', 'Driver:10'], '같은 날 따로 잰 두 클럽이 한 측정으로');
  assert.strictEqual(c.measViewSummary(last), '7번 아이언 10구 · 드라이버 10구');
  // 접힌 요약에 두 클럽 모두
  S.measOpen = false;
  var peek = c.renderMeasureCard('m1');
  assert.ok(peek.indexOf('(2회)') !== -1 && peek.indexOf('최근 2026-12-22') !== -1, '측정 횟수는 날짜 기준');
  assert.strictEqual((peek.match(/class="tm-peek"/g) || []).length, 2, '요약에 그날 친 클럽 2개');
  assert.ok(peek.indexOf('7번 아이언') !== -1 && peek.indexOf('드라이버') !== -1);
  // 펼친 화면: 비교는 첫 측정일 → 최근 측정일, 두 클럽 모두. 최근 날의 기록 2건이 모두 펼쳐짐
  S.measOpen = true;
  var full = c.renderMeasureCard('m1');
  assert.ok(full.indexOf('비포 → 애프터 자동 비교') !== -1);
  var cmp = c.measCompareViews(views[0], views[1]);
  assert.deepStrictEqual(Array.from(cmp, function(x){ return x.club; }), ['7Iron', 'Driver'], '비교에 두 클럽');
  assert.strictEqual((full.match(/class="tm-rec open"/g) || []).length, 2, '최근 날 기록 2건이 펼쳐짐');
  assert.ok(full.indexOf('기록한 사람 시험 트레이너') !== -1, '기록 줄의 이름에 설명이 붙음');
  assert.ok(full.indexOf('잘 맞은 5구와 평균의 차이를 줄이는 것') !== -1 && full.indexOf('출발 방향') !== -1 && full.indexOf('휘는 방향') !== -1, '회의 때 쓰는 말');
  assert.strictEqual((full.match(/애프터 \(최근\)/g) || []).length, 2); assert.strictEqual((full.match(/같은 날 다시 측정함/g) || []).length, 0);
  // 일지: 그날 친 클럽 모두 + 첫 측정 대비
  var log = c.measLogText('m1', '2026-12-22');
  assert.ok(/7번 아이언 10구: .* \/ 드라이버 10구: /.test(log), '일지에 두 클럽: ' + log);
  assert.ok(/첫 측정\(12\.15\) 대비 7번 아이언 볼스피드 \+2\.0 .* \/ 드라이버 볼스피드 \+2\.0/.test(log), '첫 측정 대비: ' + log);
  // 회원 리포트용 거리 3단계도 두 클럽
  assert.strictEqual(c.measLadderForReport('m1').clubs.length, 2);
  // 기록을 만들면 리포트 '검토 대기' 표시
  assert.strictEqual(W.dirty.length, 3);

  // ③ 아이언을 다시 잼(10구를 채움) → 아이언은 다시 잰 기록, 드라이버는 그대로
  var i3 = series('c7', '7Iron', 35, 12, 44);
  var r4 = c.measSaveRecord('m1', i3, { from: T0 + 34 * MIN, to: T0 + 44 * MIN, src: 'live', bay: 'bay3' });
  views = c.measDayViews(c.measRecords('m1')); last = views[1];
  assert.strictEqual(last.clubs[0].rec.id, r4.id, '다시 잰 아이언 기록이 쓰임'); assert.strictEqual(last.clubs[1].rec.id, r3.id);
  full = c.renderMeasureCard('m1');
  assert.strictEqual((full.match(/같은 날 다시 측정함/g) || []).length, 1, '안 쓰는 기록에 표시');
  // ④ 실수로 2구만 치고 마친 기록은 10구 기록을 밀어내지 않음
  var r5 = c.measSaveRecord('m1', series('d7', '7Iron', 50, 2, 30), { from: T0 + 49 * MIN, to: T0 + 52 * MIN, src: 'live', bay: 'bay3' });
  views = c.measDayViews(c.measRecords('m1'));
  assert.strictEqual(views[1].clubs[0].rec.id, r4.id, '2구짜리 기록이 10구 기록을 대신하지 않음');
  assert.ok(r5);
  // 10구를 못 채운 기록끼리는 샷이 많은 쪽(같으면 나중 것)
  var W2 = makeCtx(), c2 = W2.ctx;
  var a = c2.measSaveRecord('m1', series('e7', '7Iron', 1, 6, 40), { from: T0, to: T0 + 5 * MIN, src: 'live' });
  var b = c2.measSaveRecord('m1', series('f7', '7Iron', 10, 4, 40), { from: T0 + 9 * MIN, to: T0 + 13 * MIN, src: 'live' });
  assert.strictEqual(c2.measDayViews(c2.measRecords('m1'))[0].clubs[0].rec.id, a.id);
  var b2 = c2.measSaveRecord('m1', series('g7', '7Iron', 20, 6, 40), { from: T0 + 19 * MIN, to: T0 + 23 * MIN, src: 'live' });
  assert.strictEqual(c2.measDayViews(c2.measRecords('m1'))[0].clubs[0].rec.id, b2.id); assert.ok(b);
  // 기록이 한 건뿐인 날은 예전과 같음
  var W3 = makeCtx(), c3 = W3.ctx;
  c3.measSaveRecord('m1', series('h7', '7Iron', 1, 13, 40).concat(series('hd', 'Driver', 10, 13, 60)), { from: T0, to: T0 + 20 * MIN, src: 'live' });
  c3.S.measOpen = true;
  var one = c3.renderMeasureCard('m1');
  assert.ok(one.indexOf('(1회)') !== -1 && one.indexOf('비포 → 애프터') === -1 && one.indexOf('같은 날 다시') === -1 && one.indexOf('애프터 (최근)') === -1);
})();

// ---------- 3 · 4  클럽별 테스트(v10.15) · 타석 카드에 바로 보이는 결과 ----------
// [아이언 테스트 시작] → 치고 → [아이언 테스트 종료] → [드라이버 테스트 시작] → 치고 → [드라이버 테스트 종료]
(function(){
  var W = makeCtx(), c = W.ctx, S = c.S;
  W.now = T0 + 30 * MIN;
  S.activeSessions.bay3 = { memberId: 'm1', memberName: '시험 회원', author: '시험 트레이너', startedAt: new Date(T0).toISOString() };   // 3번룸 = 선별 저장
  var act = S.activeSessions.bay3;
  var start = c.measLiveHtml('bay3', act);
  assert.ok(start.indexOf('class="meas-who-bay">3번룸<') !== -1 && start.indexOf('class="meas-who-name">시험 회원 님<') !== -1, '타석 · 회원 이름');
  assert.ok(/class="btn meas-start-btn next" onclick="measLiveStart\('bay3','iron'\)">▶ 아이언 테스트 시작/.test(start), '아이언 시작 버튼(다음 차례)');
  assert.ok(/class="btn meas-start-btn" onclick="measLiveStart\('bay3','driver'\)">▶ 드라이버 테스트 시작/.test(start), '드라이버 시작 버튼');
  assert.ok(start.indexOf('다시 측정') === -1 && start.indexOf('측정 시작') === -1, '예전 버튼 문구 없음');
  // 누르기 전에 친 아이언 7구(주인 없는 대기 샷) + 25분 전 샷 1구(20분보다 전) + 다른 회원 샷 1구 + 수업 시작 전 샷 1구
  S.shotEvents = series('p7', '7Iron', 22, 7, 40, { owner: '' })
    .concat([shot('oldoldold1', '7Iron', 5, 50, 150, { owner: '' }), shot('otherother', '7Iron', 25, 50, 150, { owner: 'm9' }), shot('beforebefo', '7Iron', -10, 50, 150, { owner: '' })]);
  S.shotEvents[S.shotEvents.length - 2].memberName = '다른 회원';
  c.reconcileAgentShots();
  assert.ok(S.shotEvents.filter(function(s){ return /^p7/.test(s.id); }).every(function(s){ return !s.memberId; }), '테스트 전: 대기');
  assert.strictEqual(c.measEarlyShots('bay3', act, W.now).length, 7, '이미 친 샷 = 최근 20분 · 이 수업 · 주인 없는 샷만');
  // 누르면 묻지 않고 바로 시작 — 누르기 전에 친 샷은 들어가지 않는다
  c.measLiveStart('bay3', 'iron');
  assert.strictEqual(W.asked.length, 0, '묻는 창 없음');
  assert.strictEqual(act._measFrom, W.now); assert.strictEqual(act._measKind, 'iron');
  assert.ok(/아이언 테스트 시작/.test(W.toasts[W.toasts.length - 1]));
  c.reconcileAgentShots();
  assert.ok(S.shotEvents.filter(function(s){ return /^p7/.test(s.id); }).every(function(s){ return !s.memberId; }), '누르기 전 샷은 그대로 대기');
  var on0 = c.measLiveHtml('bay3', act);
  assert.ok(on0.indexOf('아이언 테스트 중') !== -1 && /class="meas-count"><b>0<\/b><span>\/ 10구<\/span>/.test(on0), '받은 구 수 크게: ' + on0.slice(0, 600));
  assert.ok(on0.indexOf('누르기 전에 친 아이언 샷 7구가 있습니다') !== -1 && on0.indexOf("measLiveAddEarly('bay3')") !== -1, '누르기 전 샷 넣기 버튼');
  assert.ok(on0.indexOf('■ 아이언 테스트 종료') !== -1 && on0.indexOf('테스트 시작') === -1, '테스트 중에는 종료 버튼만');
  c.measLiveStart('bay3', 'driver');
  assert.strictEqual(act._measKind, 'iron', '테스트 중에는 다른 테스트를 시작할 수 없음');
  // [이 샷도 넣기]
  c.measLiveAddEarly('bay3');
  assert.strictEqual(act._measFrom, T0 + 22 * MIN, '구간이 누르기 전 첫 샷부터'); assert.strictEqual(act._measEarly, 7);
  assert.ok(act._measSkip.otherother && !act._measSkip.p70000000xx, '다른 회원 샷은 건너뜀 · 넣기로 한 샷은 아님');
  assert.strictEqual(S.shotEvents.filter(function(s){ return /^p7/.test(s.id) && s.memberId === 'm1'; }).length, 7, '넣은 샷이 바로 회원에게 저장됨');
  assert.ok(!S.shotEvents.filter(function(s){ return s.id === 'oldoldold1'; })[0].memberId && S.shotEvents.filter(function(s){ return s.id === 'otherother'; })[0].memberId === 'm9');
  // 이어서 8구 — 그중 2구는 트랙맨에 드라이버로 잡힘(클럽 선택을 잘못 둔 경우)
  S.shotEvents = S.shotEvents.concat(series('q7', '7Iron', 30.5, 6, 47, { owner: '' })).concat(series('qx', 'Driver', 33.5, 2, 53, { owner: '' }));
  W.now = T0 + 35 * MIN; c.reconcileAgentShots();
  var on = c.measLiveHtml('bay3', act);
  assert.ok(/class="meas-count full"><b>15<\/b><span>\/ 10구<\/span>/.test(on), '받은 구 수 15');
  assert.ok(on.indexOf('15구 받음 — 마지막 10구로 계산합니다(앞의 5구는 연습구로 뺌)') !== -1);
  assert.ok(on.indexOf('트랙맨에는 드라이버 2구로 잡혔습니다. 아이언 테스트의 샷으로 계산합니다.') !== -1, '다른 클럽으로 잡힌 샷 알림');
  assert.ok(on.indexOf('누르기 전에 친 7구도 넣었습니다') !== -1 && on.indexOf('measLiveAddEarly') === -1, '한 번 넣으면 다시 묻지 않음');
  assert.strictEqual((on.match(/class="meas-res"/g) || []).length, 1, '테스트 1번 = 클럽 1개');
  assert.ok(on.indexOf('<b>7번 아이언</b>') !== -1 && on.indexOf('마지막 10구 · 앞의 5구는 연습구로 뺌') !== -1);
  assert.ok(/볼스피드 <b>49\.5<\/b> ± 2\.9 m\/s/.test(on), '마지막 10구(45~54) 평균 49.5 ± 2.9: ' + on.slice(on.indexOf('meas-res'), on.indexOf('meas-res') + 300));
  var rec = c.measLiveFinish('bay3');
  assert.ok(rec && rec.kind === 'iron' && rec.from === T0 + 22 * MIN && rec.clubs.length === 1 && rec.clubs[0].club === '7Iron');
  assert.strictEqual(c.measSummary(rec), '7번 아이언 10구');
  assert.ok(!act._measFrom && !act._measKind && !act._measSkip && act._measDoneK.iron.id === rec.id);
  assert.ok(/아이언 테스트 저장 — 7번 아이언 10구/.test(W.toasts[W.toasts.length - 1]));
  var mid = c.measLiveHtml('bay3', act);
  assert.ok(mid.indexOf('✓ 아이언 테스트 저장됨 — 7번 아이언 10구') !== -1 && (mid.match(/class="meas-res"/g) || []).length === 1, '마친 뒤에도 타석 카드에 결과');
  assert.ok(mid.indexOf('class="meas-ups"') !== -1 && mid.indexOf('7번 아이언 · 늘어나는 거리') !== -1 && mid.indexOf('정타가 평균이 되면') !== -1, '마친 자리에 늘어나는 거리');
  assert.ok(/class="btn meas-start-btn redo" onclick="measLiveStart\('bay3','iron'\)">아이언 다시 테스트/.test(mid));
  assert.ok(/class="btn meas-start-btn next" onclick="measLiveStart\('bay3','driver'\)">▶ 드라이버 테스트 시작/.test(mid), '다음 차례는 드라이버');

  // 드라이버 테스트 — 트랙맨 클럽을 바꾸지 않아 12구가 7번 아이언으로 잡힌 경우에도 드라이버 기록으로
  W.now = T0 + 36 * MIN; c.measLiveStart('bay3', 'driver');
  assert.strictEqual(W.asked.length, 0);
  assert.ok(c.measLiveHtml('bay3', act).indexOf('누르기 전에 친') === -1, '앞 테스트의 샷을 다시 넣자고 하지 않음');
  S.shotEvents = S.shotEvents.concat(series('qd', '7Iron', 36.5, 12, 60, { owner: '' }));
  W.now = T0 + 43 * MIN; c.reconcileAgentShots();
  var on2 = c.measLiveHtml('bay3', act);
  assert.ok(on2.indexOf('드라이버 테스트 중') !== -1 && /<b>12<\/b><span>\/ 10구<\/span>/.test(on2));
  assert.ok(on2.indexOf('트랙맨에는 7번 아이언 12구로 잡혔습니다. 드라이버 테스트의 샷으로 계산합니다.') !== -1);
  assert.ok(on2.indexOf('■ 드라이버 테스트 종료') !== -1);
  var rec2 = c.measLiveFinish('bay3');
  assert.ok(rec2 && rec2.kind === 'driver' && rec2.clubs.length === 1 && rec2.clubs[0].club === 'Driver');
  assert.strictEqual(c.measSummary(rec2), '드라이버 10구');
  assert.notStrictEqual(rec2.id, rec.id);
  // 하루 = 측정 1회 — 두 테스트가 한 날의 측정으로 묶인다. 아이언 기록은 드라이버 테스트에 덮이지 않는다
  var views = c.measDayViews(c.measRecords('m1'));
  assert.strictEqual(views.length, 1); assert.strictEqual(c.measViewSummary(views[0]), '7번 아이언 10구 · 드라이버 10구');
  assert.strictEqual(c.measClubStats(views[0].clubs[0].rec, views[0].clubs[0].c).f.bs.mean, 49.5);
  // 회원 리포트에는 표준을 낸 20구만(연습구 5 + 2 는 빠짐)
  var mine = S.shotEvents.filter(function(s){ return s.memberId === 'm1'; });
  assert.strictEqual(mine.length, 27); assert.strictEqual(c.measReportFilter('m1', mine).length, 20);
  var done = c.measLiveHtml('bay3', act);
  assert.ok(done.indexOf('✓ 아이언 테스트 저장됨') !== -1 && done.indexOf('✓ 드라이버 테스트 저장됨 — 드라이버 10구') !== -1);
  assert.strictEqual((done.match(/meas-start-btn redo/g) || []).length, 2); assert.ok(done.indexOf('meas-start-btn next') === -1 && done.indexOf('▶') === -1, '둘 다 끝나면 다시 테스트 버튼만');
  assert.ok(done.indexOf('자세한 표는 회원 화면 [트랙맨 측정] 칸에 있습니다') !== -1);
  // 다시 시작했다가 그만두면 기록은 그대로
  W.now = T0 + 44 * MIN; c.measLiveStart('bay3', 'iron'); W.confirm = true; c.measLiveCancel('bay3');
  assert.ok(/아이언 테스트를 그만둘까요/.test(W.asked[W.asked.length - 1]));
  assert.ok(!act._measFrom && !act._measKind && act._measDoneK.iron.id === rec.id && c.measRecords('m1').length === 2);
  // 샷 없이 종료 → 기록 없음, 시작 버튼이 다시 나온다
  W.now = T0 + 50 * MIN; c.measLiveStart('bay3', 'driver'); W.now += 1000;
  assert.strictEqual(c.measLiveFinish('bay3'), null); assert.strictEqual(act._measDoneK.driver.none, 1);
  var none = c.measLiveHtml('bay3', act);
  assert.ok(none.indexOf('드라이버 테스트 구간에 저장된 샷이 없었습니다') !== -1 && /meas-start-btn next" onclick="measLiveStart\('bay3','driver'\)/.test(none));

  // 아이언 테스트인데 클럽 표시가 하나도 없으면 '아이언'으로 담는다 · 드라이버로만 잡혔어도 아이언 테스트의 기록
  assert.strictEqual(c.measTestClub('iron', [shot('n1xxxxxxxx', '', 1, 40, 120), shot('n2xxxxxxxx', 'Driver', 2, 41, 123)]), 'Iron');
  assert.strictEqual(c.measTestClub('iron', series('h', 'Hybrid', 1, 3, 40).concat(series('i', '7Iron', 3, 2, 40))), 'Hybrid', '가장 많이 잡힌 클럽');
  assert.strictEqual(c.measTestClub('driver', series('i', '7Iron', 3, 2, 40)), 'Driver');
  assert.strictEqual(c.measTestClub('putter', []), null);

  // 수업 종료가 부르는 조용한 종료 — 테스트 중이면 기록을 만든다
  var W4 = makeCtx(), c4 = W4.ctx, S4 = c4.S; W4.now = T0 + 30 * MIN;
  S4.activeSessions.bay3 = { memberId: 'm1', memberName: '시험 회원', author: '시험 트레이너', startedAt: new Date(T0).toISOString() };
  c4.measLiveStart('bay3', 'driver');
  S4.shotEvents = series('zd', 'Driver', 31, 10, 60, { owner: '' }); W4.now = T0 + 40 * MIN;
  var nT = W4.toasts.length, r4 = c4.measLiveFinish('bay3', true);
  assert.ok(r4 && r4.kind === 'driver' && c4.measSummary(r4) === '드라이버 10구' && W4.toasts.length === nT, '조용히 저장');

  // 예전 방식(종류 없이 시작한 측정 — 업데이트 때 진행 중이던 측정)은 샷의 클럽 표시대로 나눈다
  var W5 = makeCtx(), c5 = W5.ctx, S5 = c5.S; W5.now = T0 + 30 * MIN;
  S5.activeSessions.bay3 = { memberId: 'm1', memberName: '시험 회원', author: '시험 트레이너', startedAt: new Date(T0).toISOString() };
  c5.measLiveStart('bay3');
  S5.shotEvents = series('g7', '7Iron', 31, 10, 40, { owner: '' }).concat(series('gd', 'Driver', 37, 10, 60, { owner: '' })); W5.now = T0 + 45 * MIN; c5.reconcileAgentShots();
  var gOn = c5.measLiveHtml('bay3', S5.activeSessions.bay3);
  assert.ok(gOn.indexOf('측정 중') !== -1 && gOn.indexOf('7번 아이언 <b>10</b>구') !== -1 && gOn.indexOf('드라이버 <b>10</b>구') !== -1 && gOn.indexOf('측정 마침 · 기록 저장') !== -1);
  var r5 = c5.measLiveFinish('bay3');
  assert.ok(r5 && !r5.kind && r5.clubs.length === 2 && S5.activeSessions.bay3._measDone.id === r5.id);
  assert.ok(c5.measLiveHtml('bay3', S5.activeSessions.bay3).indexOf('✓ 측정 기록 저장됨 — 7번 아이언 10구 · 드라이버 10구') !== -1);
})();

// ---------- 5  회원 리포트 ----------
(function(){
  var W = makeCtx(), c = W.ctx, S = c.S;
  // 12/22: 아이언 15구(연습 5) 한 번 잼. 다시 잼(13구, 연습 3). 드라이버 22구(연습구가 많아 4구는 기록에 못 담김). 영상은 일부 샷만
  var i1 = series('a7', '7Iron', 1, 15, 40), i2 = series('b7', '7Iron', 12, 13, 42, { video: true }), dr = series('bd', 'Driver', 20, 22, 50);
  dr[21].data.videoDL = 'bay3/top_scene.mp4';   // 드라이버 볼스피드 1위(71)에만 영상이 없고 2위(70)에는 있게 아래에서 바꿈
  delete dr[21].data.videoDL; dr[20].data.videoDL = 'bay3/second_scene.mp4'; dr[19].data.videoDL = 'bay3/raw.mkv';
  var lesson = [shot('lessonlesson1', '7Iron', -3 * 1440, 45, 130, { video: true }), shot('lessonlesson2', 'Driver', 40, 66, 200)];   // 측정과 상관없는 샷(다른 날 레슨 · 측정 마친 뒤)
  var r1 = c.measSaveRecord('m1', i1, { from: T0, to: T0 + 9 * MIN, src: 'live' });
  var r2 = c.measSaveRecord('m1', i2, { from: T0 + 11 * MIN, to: T0 + 19 * MIN, src: 'live' });
  var r3 = c.measSaveRecord('m1', dr, { from: T0 + 19.5 * MIN, to: T0 + 32 * MIN, src: 'live' });
  var all = i1.concat(i2).concat(dr).concat(lesson);
  var kept = c.measReportFilter('m1', all), ids = Array.from(kept, function(s){ return s.id; });
  assert.strictEqual(kept.length, 10 + 10 + 2, '표준을 낸 20구 + 측정과 상관없는 2구: ' + kept.length);
  assert.ok(ids.indexOf('a70000014xx') === -1, '다시 재서 안 쓰는 기록의 샷은 빠짐');
  assert.ok(ids.indexOf('b70000002xx') === -1 && ids.indexOf('b70000003xx') !== -1, '연습구는 빠지고 표준을 낸 샷은 남음');
  assert.ok(ids.indexOf('bd0000000xx') === -1, '기록에 못 담긴 연습구(측정 구간 안)도 빠짐');
  assert.ok(ids.indexOf('lessonlesson1') !== -1 && ids.indexOf('lessonlesson2') !== -1, '측정과 상관없는 샷은 그대로');
  assert.strictEqual(c.measReportFilter('m1', kept).length, kept.length, '두 번 걸러도 같음');
  // 직접 뺀 샷도 리포트에서 빠짐
  S.selectedMember = 'm1'; c.measToggleShot(r3.id, 0, 17);
  assert.strictEqual(c.measReportFilter('m1', all).length, 21);
  c.measToggleShot(r3.id, 0, 17);
  // 측정 기록이 없는 회원은 손대지 않음
  assert.strictEqual(c.measReportFilter('nobody', all), all);
  // [트랙맨 측정] 칸 내용
  var ms = c.measReportData('m1', kept);
  assert.ok(ms && ms.date === '2026-12-22' && ms.of === 10 && ms.clubs.length === 2);
  var ir = ms.clubs[0], dv = ms.clubs[1];
  assert.strictEqual(ir.name, '7번 아이언'); assert.strictEqual(ir.n, 10); assert.strictEqual(ir.skip, 3);
  assert.strictEqual(ir.bs.m, 49.5); assert.strictEqual(ir.bs.sd, 2.9); assert.strictEqual(ir.ca.m, 148.5);
  assert.strictEqual(ir.shots.length, 10); assert.strictEqual(ir.shots.filter(function(r){ return r[3]; }).length, 1, 'BEST 1구');
  assert.strictEqual(ir.best.bs, 54); assert.ok(ir.best.dl === 'bay3/b70000012xx_scene.mp4' && ir.best.fo === 'bay3/b70000012xx_fo.mp4', '아이언: 볼스피드 1위 샷의 영상');
  assert.strictEqual(ir.now, 148.5); assert.strictEqual(ir.best5, 156); assert.strictEqual(ir.kind, 'fit'); assert.ok(ir.per > 0);
  // 드라이버: 1위(71)는 영상이 없고 2위(70)는 있음 → 영상이 있는 샷 중 가장 좋은 샷. .mkv 는 영상으로 치지 않음
  assert.strictEqual(dv.best.bs, 70); assert.strictEqual(dv.best.dl, 'bay3/second_scene.mp4');
  assert.strictEqual(dv.shots.filter(function(r){ return r[3]; })[0][0], 70);
  // 영상이 하나도 없으면 수치로 1위, 영상 칸 없음
  var noVid = c.measReportData('m1', []);
  assert.strictEqual(noVid.clubs[1].best.bs, 71); assert.strictEqual(noVid.clubs[1].best.dl, undefined);
  // 앱의 성과 리포트 화면에 넣는 칸
  var ph = c.measPerfHtml('m1', kept, '01');
  assert.ok(ph.indexOf('트랙맨 측정') !== -1 && ph.indexOf('정타가 평균이 되면') !== -1 && ph.indexOf('헤드 속도가 1 m/s 오르면') !== -1 && ph.indexOf('가장 잘 맞은 샷') !== -1 && ph.indexOf('영상 있음') !== -1);
  assert.strictEqual(c.measPerfHtml('nobody', [], '01'), '');

  // 늘어나는 거리 — 볼스피드가 고른 날(직선 조건을 못 채움)은 어림값, 클럽스피드가 안 잡힌 날은 볼스피드 기준
  var W2 = makeCtx(), c2 = W2.ctx;
  var flat = [50.1, 50.4, 49.8, 50.2, 50.0, 49.9, 50.3, 50.1, 49.7, 50.2].map(function(bs, i){ return shot('flat' + i + 'xxxxxx', 'Driver', 1 + i, bs, [200, 188, 204, 191, 207, 186, 195, 209, 190, 199][i]); });
  var rf = c2.measSaveRecord('m1', flat, { from: T0, to: T0 + 15 * MIN, src: 'live' });
  var Lf = c2.measLadder(rf, rf.clubs[0]);
  assert.strictEqual(Lf.kind, 'est'); assert.strictEqual(Lf.base, 'best5'); assert.ok(Lf.per > 4 && Lf.per < 7, '어림값 ' + Lf.per);
  var W3 = makeCtx(), c3 = W3.ctx;
  var nocs = series('nc', 'Driver', 1, 10, 55, { cs: null });
  var rn = c3.measSaveRecord('m1', nocs, { from: T0, to: T0 + 15 * MIN, src: 'live' });
  var Ln = c3.measLadder(rn, rn.clubs[0]);
  assert.strictEqual(Ln.per, null); assert.ok(Ln.perBall > 0, '클럽스피드 없는 날: 볼스피드 기준 ' + Ln.perBall);

  // 예전 기록(샷 id 앞 8자만 담김) · 날짜를 골라 만든 기록
  var W4 = makeCtx(), c4 = W4.ctx;
  var old = []; for(var oi = 0; oi < 12; oi++) old.push(shot(('00' + oi).slice(-2) + 'zzzzzz-tail', '7Iron', 1 + oi * 0.5, 40 + oi, (40 + oi) * 3));   // 앞 8자가 서로 다른 id
  c4.S.assessments.m1 = { 'tmm_20261222_d1': { result: '측정', note: JSON.stringify({ v: 1, date: '2026-12-22', t0: T0, src: 'day', cols: 'i,t,bs,cs,ca,fa,cp,fp,aa,sd,sm',
    clubs: [{ club: '7Iron', x: [0, 1], s: old.map(function(s, i){ return [s.id.slice(0, 8), i * 30, s.data.ballSpeed, null, s.data.carry, null, null, null, null, 1, null]; }) }] }) } };
  var extra = [shot('sameday7ironx', '7Iron', 60, 60, 180), shot('samedaydrvxx', 'Driver', 61, 60, 180)];   // 같은 날 같은 클럽의 다른 샷은 빠지고, 기록에 없는 클럽은 남음
  var k4 = c4.measReportFilter('m1', old.concat(extra));
  assert.strictEqual(k4.length, 10 + 1); assert.ok(Array.from(k4, function(s){ return s.id; }).indexOf('samedaydrvxx') !== -1);
  assert.strictEqual(c4.measReportData('m1', k4).clubs[0].n, 10);
})();

// ---------- 6  샷 목록 정렬 ----------
(function(){
  var W = makeCtx(), c = W.ctx;
  var L = [shot('s1', '7Iron', 1, 40, 100), shot('s2', '7Iron', 2, 41, 100), shot('s3', '7Iron', 3, 42, 100), shot('s4', '7Iron', 4, 43, 100)];
  L.forEach(function(s){ s._rcvAt = 1000; });   // 앱을 막 열었을 때 — 전부 같은 때 받음 (서버에서 온 순서는 오래된 것부터)
  assert.deepStrictEqual(Array.from(L.slice().sort(c.shotNewestFirst), function(s){ return s.id; }), ['s4', 's3', 's2', 's1'], '같은 때 받은 샷은 최신이 위');
  L[0]._rcvAt = 5000;   // 시계가 느린 타석 PC 의 샷이 나중에 도착 — 도착 순서가 먼저
  assert.strictEqual(L.slice().sort(c.shotNewestFirst)[0].id, 's1');
  var noRcv = [shot('n1', '7Iron', 1, 40, 100), shot('n2', '7Iron', 2, 40, 100)];
  assert.strictEqual(noRcv.slice().sort(c.shotNewestFirst)[0].id, 'n2');
  // 화면 코드가 이 정렬을 쓰는지
  var live = read('js/app_live.js');
  assert.ok(live.indexOf('S.shotEvents.slice().sort(shotNewestFirst)') !== -1 && live.indexOf('all.sort(shotNewestFirst)') !== -1 && core.indexOf('}).sort(shotNewestFirst)') !== -1);
})();

// ---------- 7  report.html 의 [트랙맨 측정] 칸 ----------
(function(){
  var html = read('report.html');
  function line(name){ var i = html.indexOf('function ' + name + '('); assert.ok(i !== -1, name); return html.slice(i, html.indexOf('\n', i)); }
  var a = html.indexOf('function __measHTML('), b = html.indexOf('function vwOpenMeas(');
  assert.ok(a !== -1 && b > a, 'report.html: __measHTML 을 찾지 못함');
  var rctx = { __RPT: {} }; vm.createContext(rctx);
  vm.runInContext([line('__esc'), line('__fmt'), line('__num'), line('__playable'), html.slice(a, b)].join('\n'), rctx);
  var ms = { v: 1, date: '2026-12-22', band: 20, of: 10, clubs: [
    { name: '드라이버', n: 10, skip: 5, bs: { m: 56.3, sd: 2.1 }, ca: { m: 152.9, sd: 24.5 }, width: 117.4, now: 152.9, best5: 173, per: 7.2, kind: 'fit', inBand: 4, sideN: 10,
      best: { bs: 58.8, ca: 185.2, ts: '2026-12-22T07:30:00Z', dl: 'bay3/x_scene.mp4', fo: 'bay3/x_fo.mp4', clubv: 'bay3/x.mkv' },
      shots: [[56.5, 160.8, 8.8, 0], [58.8, 185.2, -29.7, 1], [null, 112.7, null, 0]] },
    { name: '7번 아이언', n: 10, skip: 0, bs: { m: 46.3, sd: 1.4 }, ca: { m: 118.9, sd: 2.9 }, width: null, now: 118.9, best5: 118.9, per: null, perBall: 2.6, kind: 'est', best: { bs: 48, ca: 121 }, shots: [] },
    { name: '<b>x</b>', n: 3, bs: {}, ca: {} } ] };
  var out = rctx.__measHTML(ms, true);
  assert.ok(out.indexOf('트랙맨 측정') !== -1 && out.indexOf('2026.12.22 · 연습구를 뺀 10구') !== -1);
  assert.ok(out.indexOf('잘 맞은 5구와 평균의 차이 줄이기') !== -1 && out.indexOf('출발하는 방향은 클럽 페이스, 휘는 방향은 클럽 패스') !== -1, '회의록의 설명 문구');
  // (v10.15) 수치 3가지는 한 줄에 하나씩 — 항목 이름 · 값 · 단위 · ±
  assert.ok(out.indexOf('<div class="ms-row"><div class="ms-row-l">볼스피드</div><div class="ms-row-v"><b>56.3</b><u>m/s</u><small>± 2.1</small></div></div>') !== -1, '볼스피드 줄');
  assert.ok(out.indexOf('<div class="ms-row-l">캐리</div><div class="ms-row-v"><b>152.9</b><u>m</u><small>± 24.5</small></div>') !== -1 && out.indexOf('<div class="ms-row-l">좌우 탄착 폭</div><div class="ms-row-v"><b>117.4</b><u>m</u></div>') !== -1);
  assert.ok(out.indexOf('ms-3') === -1 && out.indexOf('ms-k') === -1 && html.indexOf('.ms-k') === -1, '예전 3칸 배치는 없음');
  // 글씨 크기 — [트랙맨 측정] 칸의 항목 이름 · 단위 · 설명 · 늘어나는 거리는 기본 글씨(1rem = 17px) 이상
  assert.ok(html.indexOf('html{-webkit-text-size-adjust:100%;font-size:17px}') !== -1);
  (html.match(/^(\.ms-[a-z0-9-]+[^{\n]*|#sec-meas[^{\n]*)\{[^}\n]*\}/gm) || []).forEach(function(rule){
    var m = rule.match(/font-size:([0-9.]+)rem/); if(!m) return;
    if(/^\.ms-tbl tr\.best td span/.test(rule)) return;   // BEST 표시(작은 알약)
    assert.ok(parseFloat(m[1]) >= 1, '1rem 보다 작은 글씨: ' + rule);
  });
  var up = function(sel){ var m = html.match(new RegExp('^' + sel.replace(/[.]/g, '\\.') + '\\{[^}]*font-size:([0-9.]+)rem', 'm')); assert.ok(m, sel); return parseFloat(m[1]); };
  assert.ok(up('.ms-up-l') >= 1.2 && up('.ms-up-v') >= 2.2 && up('.ms-row-v b') >= 1.7, '늘어나는 거리와 수치는 크게');
  assert.ok(out.indexOf('정타가 평균이 되면') !== -1 && out.indexOf('+20.1<small>m</small>') !== -1, '정타가 평균이 되면 +20.1 m');
  assert.ok(out.indexOf('헤드 속도가 1 m/s 오르면') !== -1 && out.indexOf('+7.2<small>m</small>') !== -1);
  assert.strictEqual((out.match(/정타가 평균이 되면/g) || []).length, 1, '차이가 0 인 클럽은 줄을 빼고 그림');
  assert.ok(out.indexOf('볼스피드가 1 m/s 오르면') !== -1 && out.indexOf('+2.6<small>m</small>') !== -1 && out.indexOf('어림한 값') !== -1);
  assert.ok(out.indexOf('vwOpenMeas(0,\'dl\')') !== -1 && out.indexOf('vwOpenMeas(0,\'fo\')') !== -1 && out.indexOf('clubv') === -1, '영상 버튼: 측면 · 정면 (재생 못 하는 .mkv 는 빼고)');
  assert.strictEqual((out.match(/가장 잘 맞은 샷/g) || []).length, 1, '영상이 없는 클럽에는 영상 칸이 없음');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rctx.__RPT.meas)), [{ ts: '2026-12-22T07:30:00Z', club: '드라이버 · 가장 잘 맞은 샷', carry: 185.2, ball: 58.8, dl: 'bay3/x_scene.mp4', fo: 'bay3/x_fo.mp4', clubv: null }]);
  assert.ok(out.indexOf('<tr class="best"><td>2구<span>BEST</span></td><td>58.8</td><td>185.2</td><td>왼 29.7</td></tr>') !== -1 && out.indexOf('<td>오 8.8</td>') !== -1 && out.indexOf('<td>—</td><td>112.7</td><td>—</td>') !== -1);
  assert.ok(out.indexOf('&lt;b&gt;x&lt;/b&gt;') !== -1 && out.indexOf('<b>x</b>') === -1, '이름은 그대로 넣지 않고 바꿔서');
  assert.ok(rctx.__measHTML(ms, false).indexOf('vwOpenMeas') === -1, '영상 주소가 없는 환경에서는 버튼 없음');
  assert.strictEqual(rctx.__measHTML(null, true), ''); assert.strictEqual(rctx.__measHTML({ clubs: [] }, true), '');
  // 이 칸이 있으면 예전 거리 3단계 칸은 따로 그리지 않고, 측면·정면 보정에도 들어 있음
  assert.ok(html.indexOf("html+=__measHTML(t&&t.meas, canVid)") !== -1 && html.indexOf('!(t.meas && Array.isArray(t.meas.clubs) && t.meas.clubs.length)') !== -1);
  assert.ok(html.indexOf('if(t.meas) each(t.meas.clubs, function(c){ if(c) one(c.best); });') !== -1);
  assert.ok(dash.indexOf('trackman.meas=ms') !== -1 && dash.indexOf('shots=measReportFilter(mid, shots)') !== -1 && dash.indexOf('memberShots=measReportFilter(memberId, memberShots)') !== -1);
})();
console.log('meas_day: ok');
