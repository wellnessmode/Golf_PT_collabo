// 측정 영상 자동 선별 시험 — 설치할 것 없이  node tests/measvid.test.js  로 돌린다.
// 실제 파일(js/app_measure.js · js/app_measvid.js · js/app_core.js 의 샷 삭제 부분 · js/app_live.js 의 대기열 다시 확인)을
// 가짜 서버(샷 표·영상 저장소) 위에 올려 고르기 → 표시 쓰기 → 20분 뒤 확정 → 3일 뒤 나머지 영상 정리를 끝까지 돌려 본다.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
function read(f){ return fs.readFileSync(path.join(root, f), 'utf8'); }
function slice(src, from, to){ var a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a !== -1 && b > a, '표시를 찾지 못함: ' + from.slice(0, 30)); return src.slice(a, b); }

var core = read('js/app_core.js'), live = read('js/app_live.js');
var delBlock = slice(core, '// ============ 샷 삭제 — 영상(R2) 먼저', '// ============ 상태 ============');
var recheck = slice(live, 'async function _delAutoRecheck(jobs){', '// 영상 보관 정책 —');
var recent = slice(live, 'function _memberRecentVideoShotIds(n){', '// 프로·트레이너·관리자 기기 모두 실행');

var MIN = 60000, DAY = 86400000;
function makeWorld(){
  var W = { now: Date.parse('2026-12-22T07:30:00Z'), db: {}, files: {}, reports: {}, failWrites: false, writes: 0 };
  var store = {};
  var ctx = {
    console: { warn: function(){}, log: console.log, error: console.error },
    setTimeout: function(){ return 0; }, clearTimeout: function(){},
    localStorage: { getItem: function(k){ return store[k] == null ? null : store[k]; }, setItem: function(k, v){ store[k] = String(v); }, removeItem: function(k){ delete store[k]; } },
    Promise: Promise, JSON: JSON, Math: Math, Object: Object, Array: Array, String: String, Number: Number, isFinite: isFinite, parseFloat: parseFloat, parseInt: parseInt, isNaN: isNaN,
    S: { members: [{ id: 'm1', name: '시험 회원' }], assessments: {}, shotEvents: [], activeSessions: {}, currentRole: 'trainer', currentUser: '시험 트레이너', selectedMember: 'm1', _dbMode: '' },
    save: function(){}, render: function(){}, liveToast: function(){}, liveToastSafe: function(){}, logActivity: function(){}, logAudit: function(){},
    esc: function(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); },
    safeId: function(s){ return String(s == null ? '' : s).replace(/[^A-Za-z0-9_\-|:.]/g, ''); },
    localDay: function(t){ return new Date(typeof t === 'number' ? t : Date.parse(t)).toISOString().slice(0, 10); },
    _clubKo: function(c){ return ({ '7Iron': '7번 아이언', Driver: '드라이버' })[c] || c; },
    _isMetricShot: function(){ return true; },
    syncAssessUp: function(){},
    _lockedWriteOk: async function(){ return true; },
    _staleWanted: function(){ return false; },
    ORIG_VIDEO_KEEP_DAYS: 7,
    opened: []
  };
  ctx.window = ctx; ctx.APP_CONFIG = { SHOT_VIDEO_KEEP_DAYS: 3 };
  ctx.Date = class extends Date { constructor(...a){ if(a.length) super(...a); else super(W.now); } static now(){ return W.now; } };
  ctx.openShotVideo = function(id, s){ ctx.opened.push({ id: id, s: s }); };
  ctx.openCompareBA = function(){ ctx.opened.push({ cmp: JSON.parse(JSON.stringify(ctx.S._cmpBA)) }); };
  ctx.fixShotAngles = function(a){ return a; };
  var clone = function(o){ return JSON.parse(JSON.stringify(o)); };
  ctx.cloud = {
    enabled: true,
    shotsByIds: async function(ids){ if(W.failReads) return null; var out = {}; ids.forEach(function(id){ if(W.db[id]) out[id] = clone(W.db[id]); }); return out; },
    updateShotData: async function(shot, set, unset){ W.writes++; if(W.failWrites) return false; var r = W.db[shot.id]; if(!r) return false; Object.keys(set || {}).forEach(function(k){ r.data[k] = set[k]; }); (unset || []).forEach(function(k){ delete r.data[k]; }); return true; },
    reportStrings: async function(){ return W.reportsFail ? null : clone(W.reports); },
    clearShotVideo: async function(id, gone){ var r = W.db[id]; if(!r) return { gone: true }; var g = {}; gone.forEach(function(k){ g[k] = 1; }); ['videoMp4R2Key', 'videoDL', 'videoFO', 'videoClub'].forEach(function(f){ if(r.data[f] && g[r.data[f]]) delete r.data[f]; }); if(r.videoR2Key && g[r.videoR2Key]) r.videoR2Key = null; return { ok: true, data: r.data }; },
    clearShotOrig: async function(){ return { ok: true }; },
    deleteShotRows: async function(ids){ var o = {}; ids.forEach(function(id){ delete W.db[id]; o[id] = 1; }); return o; }
  };
  ctx.r2 = { enabled: true, removeSure: async function(k){ if(W.failFiles) return false; delete W.files[k]; return true; }, url: function(k){ return 'https://files.test/' + k; } };
  vm.createContext(ctx);
  vm.runInContext(delBlock + '\n' + recent + '\n' + recheck + '\n' + read('js/app_measure.js') + '\n' + read('js/app_measvid.js'), ctx);
  W.ctx = ctx;
  // 샷 만들기 — video: 'both' | 'none' | 'dl'
  W.shot = function(id, club, tMin, bs, ca, video, extra){
    var t = new Date(Date.parse('2026-12-22T07:00:00Z') + tMin * MIN).toISOString();
    var d = { club: club, ballSpeed: bs, carry: ca, totalSide: (bs % 7) - 3, measuredAt: t };
    if(video === 'both' || video === 'dl'){ d.videoDL = 'bay1/' + id + '_scene.mp4'; W.files[d.videoDL] = 1; }
    if(video === 'both'){ d.videoFO = 'bay1/' + id + '_fo.mp4'; W.files[d.videoFO] = 1; }
    Object.keys(extra || {}).forEach(function(k){ d[k] = extra[k]; });
    var s = { id: id, bayId: 'bay1', memberId: 'm1', memberName: '시험 회원', author: '시험 트레이너', ts: t, data: d, videoR2Key: null, source: 'agent' };
    W.db[id] = clone(s); return s;
  };
  W.rec = function(id){ return ctx.measRecords('m1').filter(function(r){ return r.id === id; })[0]; };
  return W;
}
function ids(rec, ci){ var c = rec.clubs[ci]; return (c.b || []).map(function(i){ return c.s[i][0]; }); }
var flush = function(){ return new Promise(function(r){ setImmediate(r); }); };

(async function(){
  // ── 1. 고르기 — 계산에 넣은 10구 중 볼스피드 상위 5구 (연습구 3구는 후보가 아님) ──
  var W = makeWorld(), c = W.ctx, shots = [];
  // 7번 아이언: 연습 3구(볼스피드가 가장 커도 뽑히면 안 됨) + 본 측정 10구
  [60, 61, 62].forEach(function(bs, i){ shots.push(W.shot('tm_aaaaaaaa-prac-' + i, '7Iron', i, bs, 150, 'both')); });
  var IRON = [44.1, 49.9, 46.0, 51.2, 43.0, 50.5, 47.7, 50.5, 45.2, 48.8];   // 50.5 가 둘 — 캐리 큰 쪽이 앞
  var CARRY = [118, 131, 122, 136, 110, 133, 126, 134.5, 120, 129];
  IRON.forEach(function(bs, i){ shots.push(W.shot('tm_aaaaaaaa-iron-' + i, '7Iron', 5 + i, bs, CARRY[i], i === 3 ? 'none' : 'both')); });   // 1위 샷(51.2)에는 영상이 안 붙음
  // 드라이버 10구 — 영상이 하나도 없음
  [55, 57, 53, 58, 52, 56, 54, 59, 51, 50].forEach(function(bs, i){ shots.push(W.shot('tm_bbbbbbbb-drv-' + i, 'Driver', 20 + i, bs, 150 + bs, 'none')); });
  c.S.shotEvents = shots;
  var rec = c.measSaveRecord('m1', shots, { from: Date.parse('2026-12-22T07:00:00Z'), to: W.now, src: 'live', bay: 'bay1' });
  await flush(); await flush(); await flush();
  assert.ok(rec && rec.vs && rec.vs.n === 5 && rec.vs.at === W.now, '기록에 선별 표시가 없음');
  var r0 = W.rec(rec.id);
  assert.strictEqual(r0.clubs[0].s.length, 13); assert.deepStrictEqual(Array.from(r0.clubs[0].x), [0, 1, 2]);
  assert.strictEqual(r0.clubs[0].s[3][0], 'tm_aaaaaaaa-iron-0', '기록에 샷 id 전체가 담겨야 함');
  assert.deepStrictEqual(ids(r0, 0), ['tm_aaaaaaaa-iron-3', 'tm_aaaaaaaa-iron-7', 'tm_aaaaaaaa-iron-5', 'tm_aaaaaaaa-iron-1', 'tm_aaaaaaaa-iron-9'], '7번 아이언 수치 순 선별');
  assert.deepStrictEqual(ids(r0, 1), ['tm_bbbbbbbb-drv-7', 'tm_bbbbbbbb-drv-3', 'tm_bbbbbbbb-drv-1', 'tm_bbbbbbbb-drv-5', 'tm_bbbbbbbb-drv-0']);
  // 고른 샷에 바로 보관 표시, 나머지는 그대로
  ids(r0, 0).concat(ids(r0, 1)).forEach(function(id){ assert.strictEqual(W.db[id].data._kept, 1, id); assert.strictEqual(W.db[id].data._mv, 'best', id); });
  assert.strictEqual(W.db['tm_aaaaaaaa-iron-0'].data._kept, undefined);
  assert.strictEqual(W.db['tm_aaaaaaaa-prac-2'].data._kept, undefined, '연습구는 고르지 않는다');

  // ── 2. 20분 전에는 확정하지 않는다 → 20분 뒤 확정: 영상 없는 1위 샷을 빼고 다음 순위(영상 있음)를 넣는다 ──
  W.now += 19 * MIN; assert.strictEqual(await c.mvMaintTick(), 0);
  assert.ok(!W.rec(rec.id).vs.fin);
  W.now += 2 * MIN; assert.strictEqual(await c.mvMaintTick(), 1);
  var r1 = W.rec(rec.id);
  assert.ok(r1.vs.fin, '확정 시각이 없음'); assert.strictEqual(r1.vs.nv, 1, '영상이 하나도 없던 클럽 수(드라이버)');
  assert.deepStrictEqual(ids(r1, 0), ['tm_aaaaaaaa-iron-7', 'tm_aaaaaaaa-iron-5', 'tm_aaaaaaaa-iron-1', 'tm_aaaaaaaa-iron-9', 'tm_aaaaaaaa-iron-6'], '영상 있는 샷으로 확정');
  assert.strictEqual(W.db['tm_aaaaaaaa-iron-3'].data._kept, undefined, '빠진 샷의 자동 보관 표시를 뗀다');
  assert.strictEqual(W.db['tm_aaaaaaaa-iron-3'].data._mv, undefined);
  assert.strictEqual(W.db['tm_aaaaaaaa-iron-6'].data._kept, 1);
  assert.deepStrictEqual(ids(r1, 1), ids(r0, 1), '영상이 하나도 없는 클럽은 수치 순 그대로');
  assert.strictEqual(await c.mvMaintTick(), 0, '확정한 기록을 다시 건드리지 않는다');

  // ── 3. 고객 리포트 — 선별에서 빠진 샷은 영상 없이, 고른 샷·손으로 저장한 샷은 그대로 ──
  W.db['tm_aaaaaaaa-iron-0'].data._kept = 1; W.db['tm_aaaaaaaa-iron-0'].data._tag = 'before';   // 트레이너가 손으로 [비포로 저장]
  var srv = Object.keys(W.db).map(function(id){ return JSON.parse(JSON.stringify(W.db[id])); });
  srv.push({ id: 'tm_other', memberId: 'm1', data: { club: '7Iron', videoDL: 'bay1/other_scene.mp4' }, videoR2Key: null });   // 측정과 무관한 샷
  var rs = c.mvReportShots('m1', srv), byId = {}; rs.forEach(function(s){ byId[s.id] = s; });
  assert.ok(byId['tm_aaaaaaaa-iron-7'].data.videoDL, '고른 샷 영상은 리포트에 남는다');
  assert.ok(byId['tm_aaaaaaaa-iron-0'].data.videoDL, '손으로 저장한 샷 영상은 남는다');
  assert.ok(byId['tm_other'].data.videoDL, '측정과 무관한 샷은 그대로');
  assert.strictEqual(byId['tm_aaaaaaaa-iron-2'].data.videoDL, undefined, '빠진 샷 영상은 싣지 않는다');
  assert.strictEqual(byId['tm_aaaaaaaa-iron-2'].data.videoFO, undefined);
  assert.strictEqual(byId['tm_aaaaaaaa-iron-2'].data.ballSpeed, 46.0, '수치는 그대로');
  assert.ok(W.db['tm_aaaaaaaa-iron-2'].data.videoDL, '서버 자료는 건드리지 않는다');

  // ── 4. 3일 전에는 지우지 않는다 → 3일 뒤: 고르지 않은 샷의 영상만 지운다 ──
  W.now = r1.vs.at + 3 * DAY - MIN; assert.strictEqual(await c.mvMaintTick(), 0);
  assert.ok(W.files['bay1/tm_aaaaaaaa-iron-2_scene.mp4']);
  W.reports['bay1/tm_aaaaaaaa-iron-4_scene.mp4'] = 1;   // 이미 발행된 고객 리포트가 쓰는 영상 파일
  W.now = r1.vs.at + 3 * DAY + MIN; assert.strictEqual(await c.mvMaintTick(), 0, '리포트가 쓰는 파일이 남아 있어 아직 끝나지 않음');
  ['iron-2', 'iron-8', 'prac-0', 'prac-1', 'prac-2'].forEach(function(k){
    var id = 'tm_aaaaaaaa-' + k;
    assert.ok(!W.files['bay1/' + id + '_scene.mp4'] && !W.files['bay1/' + id + '_fo.mp4'], id + ' 영상 파일이 남아 있음');
    assert.ok(!W.db[id].data.videoDL && !W.db[id].data.videoFO, id + ' 샷에 영상 키가 남아 있음');
    assert.ok(W.db[id].data.ballSpeed > 0, id + ' 수치가 지워짐');
  });
  ids(r1, 0).forEach(function(id){ assert.ok(W.files['bay1/' + id + '_scene.mp4'] && W.files['bay1/' + id + '_fo.mp4'], id + ' 보관 영상이 지워짐'); assert.ok(W.db[id].data.videoDL); });
  assert.ok(W.files['bay1/tm_aaaaaaaa-iron-0_scene.mp4'], '손으로 저장한 샷 영상이 지워짐');
  assert.ok(W.files['bay1/tm_aaaaaaaa-iron-4_scene.mp4'], '리포트가 쓰는 파일이 지워짐');
  assert.ok(!W.files['bay1/tm_aaaaaaaa-iron-4_fo.mp4'], '리포트가 안 쓰는 쪽 파일은 지운다');
  assert.ok(!W.rec(rec.id).vs.cl);
  // 리포트를 다시 발행해 그 파일을 더 안 쓰게 되면 다음 정리 때 지우고 끝낸다
  W.reports = {}; W.now += 30 * MIN; assert.strictEqual(await c.mvMaintTick(), 1);
  assert.ok(!W.files['bay1/tm_aaaaaaaa-iron-4_scene.mp4']); assert.ok(W.rec(rec.id).vs.cl, '정리 완료 시각');
  assert.strictEqual(Object.keys(W.files).length, 5 * 2 + 2, '남은 파일 = 보관 5구 × 2 + 손으로 저장한 1구 × 2');
  assert.strictEqual(await c.mvMaintTick(), 0);

  // ── 5. 직접 바꿔 고르기 — 자동 선별이 덮어쓰지 않는다 · 같은 샷을 쓰는 두 번째 기록이 첫 기록의 보관 영상을 지우지 않는다 ──
  var W2 = makeWorld(), c2 = W2.ctx, sh2 = [];
  [40, 41, 42, 43, 44, 45, 46, 47, 48, 49].forEach(function(bs, i){ sh2.push(W2.shot('tm_cccccccc-s-' + i, '7Iron', i, bs, 100 + bs, 'both')); });
  c2.S.shotEvents = sh2;
  var A = c2.measSaveRecord('m1', sh2, { from: Date.parse('2026-12-22T07:00:00Z'), src: 'live' });
  await flush(); await flush();
  assert.deepStrictEqual(ids(W2.rec(A.id), 0), [9, 8, 7, 6, 5].map(function(i){ return 'tm_cccccccc-s-' + i; }));
  c2.mvToggleKeep(A.id, 0, 0); await flush(); await flush();    // 가장 느린 샷을 보관에 넣고
  c2.mvToggleKeep(A.id, 0, 9); await flush(); await flush();    // 1위 샷을 뺀다
  var a1 = W2.rec(A.id);
  assert.strictEqual(a1.clubs[0].bm, 1);
  assert.deepStrictEqual(ids(a1, 0), [8, 7, 6, 5, 0].map(function(i){ return 'tm_cccccccc-s-' + i; }));
  assert.strictEqual(W2.db['tm_cccccccc-s-0'].data._kept, 1); assert.strictEqual(W2.db['tm_cccccccc-s-9'].data._kept, undefined);
  W2.now += 21 * MIN; assert.strictEqual(await c2.mvMaintTick(), 1);
  assert.deepStrictEqual(ids(W2.rec(A.id), 0), ids(a1, 0), '직접 고른 클럽은 확정 때 다시 고르지 않는다');
  // 같은 날 [측정 기록 만들기]로 같은 샷의 기록을 하나 더 → 자동 선별은 9,8,7,6,5
  W2.now += MIN;
  var B = c2.measSaveRecord('m1', sh2, { date: '2026-12-22', src: 'day' });
  await flush(); await flush();
  assert.deepStrictEqual(ids(W2.rec(B.id), 0), [9, 8, 7, 6, 5].map(function(i){ return 'tm_cccccccc-s-' + i; }));
  assert.strictEqual(W2.db['tm_cccccccc-s-0'].data._kept, 1, '다른 기록이 고른 샷의 보관 표시를 떼지 않는다');
  assert.strictEqual(W2.db['tm_cccccccc-s-9'].data._kept, 1);
  W2.now += 3 * DAY + 30 * MIN;
  await c2.mvMaintTick(); await c2.mvMaintTick();
  assert.ok(W2.rec(A.id).vs.cl && W2.rec(B.id).vs.cl);
  [0, 5, 6, 7, 8, 9].forEach(function(i){ assert.ok(W2.files['bay1/tm_cccccccc-s-' + i + '_scene.mp4'], i + '번 샷 영상(어느 한 기록의 보관)이 지워짐'); });
  [1, 2, 3, 4].forEach(function(i){ assert.ok(!W2.files['bay1/tm_cccccccc-s-' + i + '_scene.mp4'], i + '번 샷 영상이 남아 있음'); });

  // ── 6. 계산에서 뺀 샷은 보관 영상에서도 빠지고 다음 순위가 들어온다 · 서버에 못 쓰면 확정하지 않고 다음에 다시 ──
  var W3 = makeWorld(), c3 = W3.ctx, sh3 = [];
  [40, 41, 42, 43, 44, 45, 46, 47, 48, 49].forEach(function(bs, i){ sh3.push(W3.shot('tm_dddddddd-s-' + i, 'Driver', i, bs, 100 + bs, 'both')); });
  c3.S.shotEvents = sh3;
  W3.failWrites = true;
  var D = c3.measSaveRecord('m1', sh3, { from: Date.parse('2026-12-22T07:00:00Z'), src: 'live' });
  await flush(); await flush();
  assert.strictEqual(W3.db['tm_dddddddd-s-9'].data._kept, undefined);
  W3.now += 21 * MIN; assert.strictEqual(await c3.mvMaintTick(), 0, '표시를 못 썼으면 확정하지 않는다');
  assert.ok(!W3.rec(D.id).vs.fin);
  W3.failWrites = false; assert.strictEqual(await c3.mvMaintTick(), 1);
  assert.strictEqual(W3.db['tm_dddddddd-s-9'].data._kept, 1);
  c3.measToggleShot(D.id, 0, 9); await flush(); await flush();   // 1위 샷을 계산에서 뺌
  var d1 = W3.rec(D.id);
  assert.deepStrictEqual(ids(d1, 0), [8, 7, 6, 5, 4].map(function(i){ return 'tm_dddddddd-s-' + i; }));
  assert.strictEqual(W3.db['tm_dddddddd-s-9'].data._kept, undefined); assert.strictEqual(W3.db['tm_dddddddd-s-4'].data._kept, 1);
  // 서버를 못 읽는 동안에는 아무것도 지우지 않는다
  W3.now += 4 * DAY; W3.reportsFail = true; await c3.mvMaintTick(); await c3.mvMaintTick();
  assert.strictEqual(Object.keys(W3.files).length, 20, '리포트 목록을 못 받았는데 지움');
  W3.reportsFail = false; await c3.mvMaintTick(); await c3.mvMaintTick();
  assert.strictEqual(Object.keys(W3.files).length, 10);

  // ── 7. 이 버전 전에 만든 기록(선별 표시 없음)은 건드리지 않는다 · 화면 조각이 오류 없이 그려진다 ──
  var W4 = makeWorld(), c4 = W4.ctx, sh4 = [];
  [40, 41, 42].forEach(function(bs, i){ sh4.push(W4.shot('tm_eeeeeeee-s-' + i, '7Iron', i, bs, 100, 'both')); });
  c4.S.assessments.m1 = { tmm_20261215_old: { result: '측정', note: JSON.stringify({ v: 1, date: '2026-12-15', t0: 1, cols: 'i,t,bs,cs,ca,fa,cp,fp,aa,sd,sm', clubs: [{ club: '7Iron', s: [['tm_eeeee', 0, 40, null, 100, null, null, null, null, 0, null]] }] }) } };
  W4.now += 10 * DAY; assert.strictEqual(await c4.mvMaintTick(), 0);
  assert.strictEqual(Object.keys(W4.files).length, 6);
  assert.strictEqual(c4.mvClubHtml(c4.measRecords('m1')[0], c4.measRecords('m1')[0].clubs[0], 0), '', '옛 기록에는 보관 영상 줄이 없다');
  var html = c.mvClubHtml(W.rec(rec.id), W.rec(rec.id).clubs[0], 0);
  assert.ok(html.indexOf('보관 영상') !== -1 && html.indexOf('나머지 영상은 지웠습니다') !== -1);
  assert.ok(c._renderMeasureCard('m1').indexOf('트랙맨 측정') !== -1);
  c.S.measOpen = true; assert.ok(c._renderMeasureCard('m1').indexOf('tm-vid') !== -1, '측정 칸에 보관 영상 줄이 안 나옴');
  await c.mvPlay(rec.id, 0, r1.clubs[0].b[0]);
  assert.strictEqual(c.opened.length, 1); assert.strictEqual(c.opened[0].id, 'tm_aaaaaaaa-iron-7');

  // ── 8. 영상 파일을 못 지운 날(망 끊김) — 대기열에 남았다가 다음 정리 때 지워지고, 그 뒤에 정리 완료로 적는다 ──
  var W5 = makeWorld(), c5 = W5.ctx, sh5 = [];
  [40, 41, 42, 43, 44, 45, 46].forEach(function(bs, i){ sh5.push(W5.shot('tm_ffffffff-s-' + i, '7Iron', i, bs, 100 + bs, 'both')); });
  c5.S.shotEvents = sh5;
  var F = c5.measSaveRecord('m1', sh5, { from: Date.parse('2026-12-22T07:00:00Z'), src: 'live' });
  await flush(); await flush();
  W5.now += 21 * MIN; await c5.mvMaintTick();
  W5.now += 3 * DAY; W5.failFiles = true;
  assert.strictEqual(await c5.mvMaintTick(), 0);
  assert.strictEqual(Object.keys(W5.files).length, 14, '못 지웠는데 파일이 줄어듦');
  assert.ok(W5.db['tm_ffffffff-s-0'].data.videoDL, '파일을 못 지웠으면 샷의 영상 키도 그대로(영상은 계속 재생됨)');
  assert.ok(!W5.rec(F.id).vs.cl);
  assert.strictEqual(await c5.mvMaintTick(), 0, '대기 중인 삭제가 있는 동안에는 끝내지 않는다');
  W5.failFiles = false;
  await c5.delQueueRetry();   // 앱의 주기 정리(shotMaintTick)가 측정 영상 정리보다 먼저 부르는 것
  assert.strictEqual(Object.keys(W5.files).length, 10);
  assert.strictEqual(await c5.mvMaintTick(), 1);
  assert.ok(W5.rec(F.id).vs.cl);
  [2, 3, 4, 5, 6].forEach(function(i){ assert.ok(W5.files['bay1/tm_ffffffff-s-' + i + '_fo.mp4']); });

  // ── 9. 타석 PC 가 영상을 아직 올리는 중이면 확정을 미룬다(최대 2시간) · 남기는 샷과 같은 파일을 쓰는 영상은 지우지 않는다 ──
  var W6 = makeWorld(), c6 = W6.ctx, sh6 = [];
  [40, 41, 42, 43, 44, 45, 46].forEach(function(bs, i){ sh6.push(W6.shot('tm_gggggggg-s-' + i, '7Iron', i, bs, 100 + bs, i === 6 ? 'none' : 'both', i === 6 ? { _videoPending: 1 } : null)); });
  W6.db['tm_gggggggg-s-0'].data.videoDL = 'bay1/tm_gggggggg-s-6_scene.mp4';   // 옛 타석 PC 프로그램처럼 이웃 샷과 같은 파일을 쓰는 경우(0번 = 빠지는 샷, 6번 = 1위 샷)
  c6.S.shotEvents = sh6;
  var G = c6.measSaveRecord('m1', sh6, { from: Date.parse('2026-12-22T07:00:00Z'), src: 'live' });
  await flush(); await flush();
  W6.now += 30 * MIN; assert.strictEqual(await c6.mvMaintTick(), 0, '영상이 올라오는 중인데 확정함');
  assert.ok(!W6.rec(G.id).vs.fin);
  // 영상이 붙음 → 다음 정리 때 확정, 1위 샷(46)이 보관에 들어 있다
  delete W6.db['tm_gggggggg-s-6'].data._videoPending; W6.db['tm_gggggggg-s-6'].data.videoDL = 'bay1/tm_gggggggg-s-6_scene.mp4'; W6.files['bay1/tm_gggggggg-s-6_scene.mp4'] = 1;
  W6.now += 30 * MIN; assert.strictEqual(await c6.mvMaintTick(), 1);
  assert.strictEqual(ids(W6.rec(G.id), 0)[0], 'tm_gggggggg-s-6');
  c6.S.shotEvents = [];   // 3일 뒤 이 기기의 최근 샷 목록에는 이 샷들이 없다
  W6.now += 3 * DAY; await c6.mvMaintTick(); await c6.mvMaintTick();
  assert.ok(W6.files['bay1/tm_gggggggg-s-6_scene.mp4'], '보관 샷이 쓰는 파일을 지움(같은 파일을 쓰는 빠진 샷 때문에)');
  assert.ok(!W6.files['bay1/tm_gggggggg-s-0_fo.mp4'] && !W6.files['bay1/tm_gggggggg-s-1_scene.mp4']);
  // 2시간이 지나도 올라오는 중 표시가 남아 있으면(타석 PC 가 꺼짐 등) 그대로 확정한다
  var W7 = makeWorld(), c7 = W7.ctx, sh7 = [];
  [40, 41, 42].forEach(function(bs, i){ sh7.push(W7.shot('tm_hhhhhhhh-s-' + i, '7Iron', i, bs, 100, i ? 'both' : 'none', i ? null : { _videoPending: 1 })); });
  c7.S.shotEvents = sh7;
  var Hh = c7.measSaveRecord('m1', sh7, { from: Date.parse('2026-12-22T07:00:00Z'), src: 'live' });
  await flush(); await flush();
  W7.now += 119 * MIN; assert.strictEqual(await c7.mvMaintTick(), 0);
  W7.now += 2 * MIN; assert.strictEqual(await c7.mvMaintTick(), 1);
  assert.ok(W7.rec(Hh.id).vs.fin);

  console.log('measvid.test.js 통과');
})().catch(function(e){ console.error(e); process.exit(1); });
