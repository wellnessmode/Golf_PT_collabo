// NFPT(체형 기능 평가) v10.15 시험 — 설치할 것 없이  node tests/nfpt.test.js  로 돌린다.
// 실제 파일(js/app_core.js · js/app_handlers.js · js/app_render.js · manual.html)로 확인한다:
//  1 이름(NFPT = Nationalgym Functional & Posture Test)  2 2026-12-29 에 정한 항목 설명 4가지(SLR · Patrick · One Leg Bridge · Calf)
//  3 One Leg Bridge 좌·우 초 / Patrick 불편한 곳·더 타이트한 쪽을 특이사항에 담고 다시 읽기  4 입력 칸 그리기와 저장  5 점수 계산은 그대로
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
function read(f){ return fs.readFileSync(path.join(root, f), 'utf8'); }
function fnSrc(src, name){
  var L = src.split('\n'), i = L.findIndex(function(l){ return l.indexOf('function ' + name + '(') === 0; });
  assert.ok(i !== -1, '함수를 찾지 못함: ' + name);
  if(/\}\s*(\/\/.*)?$/.test(L[i]) && (L[i].match(/\{/g) || []).length === (L[i].match(/\}/g) || []).length) return L[i];
  var j = i + 1; while(j < L.length && L[j] !== '}') j++;
  return L.slice(i, j + 1).join('\n');
}
function constSrc(src, name){   // 최상위 const 1개 (한 줄 또는 '];' · '};' 로 끝나는 줄까지)
  var L = src.split('\n'), i = L.findIndex(function(l){ return l.indexOf('const ' + name + ' ') === 0; });
  assert.ok(i !== -1, '상수를 찾지 못함: ' + name);
  if(/;\s*(\/\/.*)?$/.test(L[i])) return L[i];
  var j = i + 1; while(j < L.length && !/^[\]}];/.test(L[j])) j++;
  return L.slice(i, j + 1).join('\n');
}
var core = read('js/app_core.js'), hand = read('js/app_handlers.js'), rend = read('js/app_render.js'), manual = read('manual.html'), dash = read('js/app_dashboard.js');
var n = 0; function ok(v, msg){ assert.ok(v, msg); n++; }
function eq(a, b, msg){ assert.deepStrictEqual(a, b, msg); n++; }

var W = { saved: [], synced: [] };
var ctx = {
  console: console, JSON: JSON, Math: Math, Object: Object, Array: Array, String: String, Number: Number, RegExp: RegExp, isFinite: isFinite, parseFloat: parseFloat,
  S: { selectedMember: 'm1', assessments: {}, members: [{ id: 'm1', name: '시험 회원' }] },
  save: function(){ W.saved.push(1); }, today: function(){ return '2026-12-29'; }, logActivity: function(){}, logAudit: function(){},
  syncAssessUp: function(mid, key, v){ W.synced.push([mid, key, v.result, v.note]); }
};
vm.createContext(ctx);
vm.runInContext([
  constSrc(core, 'NFPT_NAME'), constSrc(core, 'NFPT_FULL'), constSrc(core, 'ASSESSMENT_ITEMS'), constSrc(core, 'RESULT_OPTIONS'), constSrc(core, 'BODY_SWING_MAP'),
  constSrc(core, 'ASSESS_X_SPOT'), constSrc(core, 'ASSESS_X_TIGHT'),
  fnSrc(core, 'esc'), fnSrc(core, 'assessXKind'), fnSrc(core, 'assessXParse'), fnSrc(core, 'assessXSec'), fnSrc(core, 'assessXCompose'), fnSrc(core, 'calcFitness'),
  fnSrc(hand, 'updateAssess'), fnSrc(hand, 'assessXHtml'), fnSrc(hand, 'updateAssessX'),
  'this.T = {NFPT_NAME: NFPT_NAME, NFPT_FULL: NFPT_FULL, ITEMS: ASSESSMENT_ITEMS, MAP: BODY_SWING_MAP};'
].join('\n'), ctx);
var c = ctx, T = ctx.T;
function item(k){ return T.ITEMS.filter(function(i){ return i.key === k; })[0]; }

// ---------- 1 이름 ----------
eq(T.NFPT_NAME, 'NFPT'); eq(T.NFPT_FULL, 'Nationalgym Functional & Posture Test');
ok(rend.indexOf('${NFPT_NAME} 체형 기능 평가<span class="sec-count">') !== -1, '회원 화면 평가 칸 이름');
ok(rend.indexOf('<div class="assess-nfpt">${NFPT_NAME} = ${esc(NFPT_FULL)}</div>') !== -1, '평가 칸을 펼치면 풀어 쓴 이름');
ok(dash.indexOf("'+NFPT_NAME+' 체형 기능 평가</div>") !== -1, '성과 리포트 화면의 칸 이름');
ok(manual.indexOf('6. NFPT 체형 기능 평가') !== -1 && manual.indexOf('NFPT(Nationalgym Functional &amp; Posture Test)') !== -1, '사용 설명서');
ok(!/\bNPT\b/.test(core + hand + rend + manual + dash), "'NPT' 라고 쓴 곳이 없음");

// ---------- 2 항목 설명 ----------
eq(T.ITEMS.length, 14, '항목은 그대로 14가지'); eq(Object.keys(T.MAP).length, 14);
ok(/햄스트링 검사/.test(item('slr_test').cp) && /무릎을 편 채 한 다리씩/.test(item('slr_test').cp), 'SLR = 햄스트링 검사');
ok(/^햄스트링 유연성 제한/.test(T.MAP.slr_test) && T.MAP.slr_test.indexOf('팔로스루') === -1, 'SLR 스윙 연결 문구');
ok(item('calf_palpation').cp.indexOf('Bump') === -1 && /Achilles \/ Calf Palpation/.test(item('calf_palpation').cp) && /20초/.test(item('calf_palpation').cp), 'Calf: Bump 없음');
ok(/Lt\. \/ Rt\. 초/.test(item('one_leg_bridge').cp) && /최대 60초/.test(item('one_leg_bridge').cp) && item('one_leg_bridge').cp.indexOf('Under 10s') === -1, 'One Leg Bridge: 좌우 초');
ok(/더 타이트한 쪽/.test(item('patrick_test').cp), 'Patrick: 더 타이트한 쪽');
ok(manual.indexOf('혹/아킬레스/종아리') === -1 && manual.indexOf('10초/30초/60초') === -1 && manual.indexOf('좌/우 버틴 초를 적음(최대 60초)') !== -1 && manual.indexOf('더 타이트한 쪽을 표시') !== -1, '사용 설명서의 표');

// ---------- 3 특이사항에 담고 다시 읽기 ----------
eq(c.assessXKind('one_leg_bridge'), 'sec'); eq(c.assessXKind('patrick_test'), 'spot'); eq(c.assessXKind('slr_test'), '');
eq(c.assessXCompose('one_leg_bridge', { l: '35', r: '28', memo: '' }), '좌 35초 · 우 28초');
eq(c.assessXCompose('one_leg_bridge', { l: '35', r: '', memo: '오른쪽 골반이 먼저 떨어짐' }), '좌 35초 · 우 -초 | 오른쪽 골반이 먼저 떨어짐');
eq(c.assessXCompose('one_leg_bridge', { l: '75', r: '-3', memo: '' }), '좌 60초 · 우 0초', '0~60 초로 맞춤');
eq(c.assessXCompose('one_leg_bridge', { l: '12.6', r: 'abc', memo: '' }), '좌 13초 · 우 -초');
eq(c.assessXCompose('one_leg_bridge', { l: '', r: '', memo: '  메모만  ' }), '메모만', '값이 없으면 메모만');
eq(JSON.parse(JSON.stringify(c.assessXParse('one_leg_bridge', '좌 35초 · 우 -초 | 오른쪽 골반이 먼저 떨어짐'))), { l: '35', r: '', memo: '오른쪽 골반이 먼저 떨어짐' });
eq(JSON.parse(JSON.stringify(c.assessXParse('one_leg_bridge', '좌 0초 · 우 60초'))), { l: '0', r: '60', memo: '' });
eq(JSON.parse(JSON.stringify(c.assessXParse('one_leg_bridge', '왼쪽이 약함'))), { l: '', r: '', memo: '왼쪽이 약함' }, '예전에 적은 특이사항은 전부 메모');
eq(JSON.parse(JSON.stringify(c.assessXParse('one_leg_bridge', null))), { l: '', r: '', memo: '' });
eq(c.assessXCompose('patrick_test', { l: '앞쪽', r: '뒤쪽', tight: '왼쪽이 더 타이트', memo: '' }), '좌 앞쪽 · 우 뒤쪽 · 왼쪽이 더 타이트');
eq(c.assessXCompose('patrick_test', { l: '', r: '불편 없음', tight: '', memo: 'x' }), '좌 - · 우 불편 없음 · - | x');
eq(c.assessXCompose('patrick_test', { l: '옆', r: '', tight: '위', memo: '' }), '', '목록에 없는 값은 버림');
eq(JSON.parse(JSON.stringify(c.assessXParse('patrick_test', '좌 앞쪽 · 우 뒤쪽 · 왼쪽이 더 타이트 | 서혜부'))), { l: '앞쪽', r: '뒤쪽', tight: '왼쪽이 더 타이트', memo: '서혜부' });
eq(JSON.parse(JSON.stringify(c.assessXParse('patrick_test', '좌 - · 우 불편 없음 · 좌우 비슷'))), { l: '', r: '불편 없음', tight: '좌우 비슷', memo: '' });
eq(JSON.parse(JSON.stringify(c.assessXParse('patrick_test', 'Post. 불편'))), { l: '', r: '', tight: '', memo: 'Post. 불편' });
['one_leg_bridge', 'patrick_test'].forEach(function(k){   // 담았다가 읽으면 그대로
  [{ l: '10', r: '60', tight: '', memo: '메모 | 안에 세로줄' }, { l: '앞쪽', r: '앞쪽', tight: '좌우 비슷', memo: '' }].forEach(function(o){
    var s = c.assessXCompose(k, o); eq(c.assessXCompose(k, c.assessXParse(k, s)), s);
  });
});

// ---------- 4 입력 칸 그리기와 저장 ----------
var hSec = c.assessXHtml('one_leg_bridge', '좌 35초 · 우 28초 | 메모', false);
ok((hSec.match(/type="number"/g) || []).length === 2 && /min="0" max="60"/.test(hSec) && hSec.indexOf('value="35"') !== -1 && hSec.indexOf('value="28"') !== -1, '좌·우 초 입력 칸');
ok(hSec.indexOf("updateAssessX('one_leg_bridge','l',this.value)") !== -1 && hSec.indexOf("updateAssessX('one_leg_bridge','r',this.value)") !== -1 && hSec.indexOf('placeholder="특이사항" value="메모"') !== -1);
var hSpot = c.assessXHtml('patrick_test', '좌 앞쪽 · 우 뒤쪽 · 오른쪽이 더 타이트', false);
ok((hSpot.match(/<select /g) || []).length === 3 && hSpot.indexOf('<option value="앞쪽" selected>') !== -1 && hSpot.indexOf('<option value="뒤쪽" selected>') !== -1 && hSpot.indexOf('<option value="오른쪽이 더 타이트" selected>') !== -1, 'Patrick 선택 칸 3개');
ok(hSpot.indexOf('<option value="">더 타이트한 쪽</option>') !== -1 && hSpot.indexOf('<option value="">불편한 곳</option>') !== -1);
ok(c.assessXHtml('patrick_test', '', true).indexOf('disabled') !== -1 && c.assessXHtml('one_leg_bridge', '', true).indexOf('disabled') !== -1, '인포데스크 화면에서는 잠김');
ok(c.assessXHtml('one_leg_bridge', '"><b>x', false).indexOf('<b>x') === -1, '특이사항은 바꿔서 넣음');
ok(rend.indexOf('${assessXKind(item.key) ? assessXHtml(item.key, v.note, isInfo) : `<input class="assess-note-input"') !== -1, '평가 화면이 두 항목에 추가 입력 칸을 그림');
c.updateAssessX('one_leg_bridge', 'l', '35'); c.updateAssessX('one_leg_bridge', 'r', '28'); c.updateAssessX('one_leg_bridge', 'memo', '왼쪽이 약함');
eq(c.S.assessments.m1.one_leg_bridge.note, '좌 35초 · 우 28초 | 왼쪽이 약함'); eq(c.S.assessments.m1.one_leg_bridge.result, '미검사', '결과 선택은 건드리지 않음');
eq(W.synced[W.synced.length - 1], ['m1', 'one_leg_bridge', '미검사', '좌 35초 · 우 28초 | 왼쪽이 약함'], '서버에 올리는 값');
c.updateAssessX('one_leg_bridge', 'r', ''); eq(c.S.assessments.m1.one_leg_bridge.note, '좌 35초 · 우 -초 | 왼쪽이 약함');
c.S.assessments.m1.patrick_test = { result: '경미한 제한', note: '예전 메모' };
c.updateAssessX('patrick_test', 'tight', '오른쪽이 더 타이트'); c.updateAssessX('patrick_test', 'l', '뒤쪽');
eq(c.S.assessments.m1.patrick_test.note, '좌 뒤쪽 · 우 - · 오른쪽이 더 타이트 | 예전 메모'); eq(c.S.assessments.m1.patrick_test.result, '경미한 제한');
var before = W.synced.length; c.updateAssessX('slr_test', 'l', '1'); eq(W.synced.length, before, '다른 항목에는 쓰이지 않음');

// ---------- 5 점수 계산은 그대로 ----------
var all = {}; T.ITEMS.forEach(function(i){ all[i.key] = { result: '정상', note: '' }; });
eq(c.calcFitness(all).score, 100); all.one_leg_bridge = { result: '제한', note: '좌 5초 · 우 8초' }; eq(c.calcFitness(all).score, 93);
console.log('ok — 통과 ' + n + '건');
