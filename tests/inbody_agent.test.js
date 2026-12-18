// 인바디 자동 업로드(agent/inbody) 시험 — 설치할 것 없이  node tests/inbody_agent.test.js  로 돌린다.
// LookinBody120 실물 CSV 와 같은 칸 이름(번호 붙음, EUC-KR, 끝 쉼표)에 지어낸 값을 넣어 읽기를 확인한다.
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
var A = require('../agent/inbody/inbody-agent.js');
var HEAD = require('./fixtures_lb120_header.js');
var cols = HEAD.replace(/,$/, '').split('","').map(function(c){ return c.replace(/"/g, ''); });
function row(v){ return cols.map(function(c){ return JSON.stringify(c in v ? String(v[c]) : '-'); }).join(',') + ','; }
var vals = {'1. Name':'홍길동','2. ID':'010-1234-5678','7. Mobile Number':'01012345678','4. Date of Birth':'1990.01.02.',
  '12. Date of Registration':'2026.12.01.','14. Test Date / Time':'20261201093000','15. Weight':'70.4',
  '16. Lower Limit (Weight Normal Range)':'55.0','27. BFM (Body Fat Mass)':'14.2','33. SMM (Skeletal Muscle Mass)':'31.5',
  '36. BMI (Body Mass Index)':'23.1','39. PBF (Percent Body Fat)':'20.2','42. InBody Score':'77','43. Target Weight':'68.0',
  '47. BMR (Basal Metabolic Rate)':'1580','51. VFL (Visceral Fat Level)':'6','84. SMM/WT':'44.7'};
// 한글 Windows 프로그램처럼 EUC-KR 로 저장 (Node 만으로: 이름만 EUC-KR 바이트로 바꿔 넣음)
var text = HEAD + '\r\n' + row(vals) + '\r\n';
var nameEuc = Buffer.from([0xC8,0xAB,0xB1,0xE6,0xB5,0xBF]);   // '홍길동' (EUC-KR)
var parts = text.split('홍길동');
var buf = Buffer.concat([Buffer.from(parts[0], 'latin1'), nameEuc, Buffer.from(parts[1], 'latin1')]);
var f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ibt-')), 'x.csv');
fs.writeFileSync(f, buf);

var r = A.readFileRows(f, {});
assert.ok(!r.error, '읽기 실패: ' + r.error);
var h = function(k){ return r.map[k] == null ? null : r.header[r.map[k]]; };
assert.strictEqual(h('datetime'), '14. Test Date / Time');
assert.strictEqual(h('date'), null, '생년월일·등록일을 측정일로 쓰면 안 됨');
assert.strictEqual(h('w'), '15. Weight');
assert.strictEqual(h('smm'), '33. SMM (Skeletal Muscle Mass)');
assert.strictEqual(h('bfm'), '27. BFM (Body Fat Mass)');
assert.strictEqual(h('pbf'), '39. PBF (Percent Body Fat)');
assert.strictEqual(h('bmi'), '36. BMI (Body Mass Index)');
assert.strictEqual(h('bmr'), '47. BMR (Basal Metabolic Rate)');
assert.strictEqual(h('vfl'), '51. VFL (Visceral Fat Level)');
assert.strictEqual(h('score'), '42. InBody Score');
assert.strictEqual(h('phone'), '7. Mobile Number');
assert.strictEqual(r.rows.length, 1);
var x = r.rows[0];
assert.strictEqual(x.rec.date, '2026-12-01'); assert.strictEqual(x.rec.time, '09:30');
assert.deepStrictEqual([x.rec.w, x.rec.smm, x.rec.bfm, x.rec.pbf, x.rec.bmi, x.rec.bmr, x.rec.vfl, x.rec.score], [70.4, 31.5, 14.2, 20.2, 23.1, 1580, 6, 77]);
assert.strictEqual(x.who.phone, '01012345678');
assert.strictEqual(x.who.name, '홍길동', 'EUC-KR 이름');
assert.ok(JSON.stringify(x.rec).indexOf('1234') < 0 && JSON.stringify(x.rec).indexOf('홍길동') < 0, '기록에 이름·번호 없음');

// 생년월일 칸이 있어도 측정일 칸이 비면 그 줄은 버림(생년월일로 대신하지 않음)
vals['14. Test Date / Time'] = '-';
fs.writeFileSync(f, HEAD + '\r\n' + row(vals) + '\r\n');
assert.strictEqual(A.readFileRows(f, {}).rows.length, 0);

// 회원 연결 (2026-12-18 대표님 지시: 번호·이름이 같으면 동의·대기함 없이 바로)
var cache = {members:[
  {id:'m1', name:'가나다', data:{phone:'010-1111-2222'}},
  {id:'m3', name:'쌍둥', data:{phone:'01055556666'}}, {id:'m4', name:'쌍둥 둘', data:{phone:'010 5555 6666'}},
  {id:'m5', name:'번호없음', data:{}},
  {id:'m6', name:'번호다름', data:{phone:'01077778888'}},
  {id:'m7', name:'대표본인', data:{phone:'01099990000', ownerWatch:true}}]};
var who = function(n, p){ return {name:n, phone:p}; };
var mm;
mm = A.matchMember(cache, who('가나다', '01011112222')); assert.ok(!mm.reason && mm.mid === 'm1', '번호 1명 → 바로(동의 기록 없어도)');
mm = A.matchMember(cache, who('딴이름', '01011112222')); assert.ok(!mm.reason && mm.mid === 'm1', '번호가 1명이면 이름 달라도 바로');
mm = A.matchMember(cache, who('쌍둥', '01055556666')); assert.ok(!mm.reason && mm.mid === 'm3', '같은 번호 여럿 → 이름까지 같은 1명이면 바로');
mm = A.matchMember(cache, who('모름', '01055556666')); assert.ok(mm.reason === 'many' && !mm.mid, '같은 번호 여럿, 이름 안 맞음 → 대기함');
mm = A.matchMember(cache, who('번호없음', '01033334444')); assert.ok(!mm.reason && mm.mid === 'm5', '번호 못 찾음, 이름 1명·연락처 빈 회원 → 바로');
mm = A.matchMember(cache, who('번호다름', '01033334444')); assert.ok(mm.reason === 'no_match' && !mm.mid && mm.suggest === 'm6', '이름 같아도 연락처가 다른 번호면 대기함(추천)');
mm = A.matchMember(cache, who('대표본인', '01099990000')); assert.ok(mm.reason === 'no_match' && !mm.mid, '대표 관찰용 회원은 제외');
// 기존 측정 한꺼번에 넣기 (2026-12-18) — 번호와 이름이 둘 다 맞는 회원 1명일 때만
mm = A.matchStrict(cache, who('가나다', '01011112222')); assert.ok(!mm.reason && mm.mid === 'm1', '번호·이름 다 맞음 → 넣음');
mm = A.matchStrict(cache, who('딴이름', '01011112222')); assert.strictEqual(mm.reason, 'name_differs', '번호만 맞으면 건너뜀');
mm = A.matchStrict(cache, who('쌍둥', '01055556666')); assert.ok(!mm.reason && mm.mid === 'm3', '같은 번호 여럿 중 이름 맞는 1명');
mm = A.matchStrict(cache, who('번호없음', '01033334444')); assert.strictEqual(mm.reason, 'phone_not_found', '이름만 맞으면 건너뜀');
mm = A.matchStrict(cache, who('가나다', '')); assert.strictEqual(mm.reason, 'no_phone');
mm = A.matchStrict(cache, who('대표본인', '01099990000')); assert.strictEqual(mm.reason, 'phone_not_found', '대표 관찰용 회원 제외');

(async function(){
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibb-'));
  var mk = function(name, phone, dt, w){ var v = Object.assign({}, vals); v['1. Name'] = name; v['2. ID'] = phone; v['7. Mobile Number'] = phone; v['14. Test Date / Time'] = dt; v['15. Weight'] = w; return row(v); };
  fs.writeFileSync(path.join(dir, 'a.csv'), HEAD + '\r\n' + mk('가나다', '01011112222', '20260301100000', '71.0') + '\r\n' + mk('가나다', '01011112222', '20260401100000', '70.0') + '\r\n');
  fs.writeFileSync(path.join(dir, 'b.csv'), HEAD + '\r\n' + mk('딴이름', '01011112222', '20260501100000', '69.0') + '\r\n' + mk('가나다', '01011112222', '20260301100000', '71.0') + '\r\n' + mk('모르는', '01012121212', '20260501100000', '60.0') + '\r\n');
  var inserted = [];
  var fake = {
    get: async function(q){
      if (q.indexOf('members') === 0) return cache.members;
      // 앱에서 손으로 넣은 4/1 측정이 이미 있음
      return [{item_key:'inbody_manual1', note:JSON.stringify({date:'2026-04-01', w:70})}];
    },
    insertKeep: async function(t, rows){ inserted.push({t:t, rows:rows}); return true; }
  };
  var lines = []; var orig = console.log; console.log = function(){ lines.push([].join.call(arguments, ' ')); };
  var chk = await A.backfill(fake, {}, [dir], false);
  var out = await A.backfill(fake, {}, [dir], true);
  console.log = orig;
  assert.strictEqual(chk.put, 1, '확인 단계: 3/1 측정 1건만 넣을 수 있음');
  assert.strictEqual(inserted.length, 1, '넣기는 확인 단계에서 안 함, 넣기 단계에서 1건');
  assert.strictEqual(out.put, 1); assert.strictEqual(out.dup, 1, '앱에 이미 있는 4/1 측정은 건너뜀');
  assert.strictEqual(out.skip.name_differs, 1); assert.strictEqual(out.skip.phone_not_found, 1);
  assert.strictEqual(inserted[0].t, 'assessments', '대기함(reports)으로 보내지 않음');
  assert.strictEqual(inserted[0].rows[0].member_id, 'm1');
  var note = JSON.parse(inserted[0].rows[0].note); assert.strictEqual(note.date, '2026-03-01');
  assert.ok(inserted[0].rows[0].note.indexOf('가나다') < 0 && inserted[0].rows[0].note.indexOf('1111') < 0, '기록에 이름·번호 없음');
  try{ var lg = fs.readFileSync(path.join(__dirname, '../agent/inbody/inbody-agent.log'), 'utf8'); assert.ok(lg.indexOf('모르는') < 0, '건너뛴 사람 이름은 로그 파일에 안 남김'); }catch(e){ if (e.code !== 'ENOENT') throw e; }
  console.log('inbody_agent: 통과');
})().catch(function(e){ console.error(e); process.exit(1); });
