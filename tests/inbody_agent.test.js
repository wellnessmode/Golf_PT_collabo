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
console.log('inbody_agent: 통과');
