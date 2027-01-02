// 인바디 프로그램의 자료 파일에서 지난 측정(백업해 가져온 것까지)을 읽어 PT 앱에 보내기 — node tests/inbody_past.test.js
// 자료 파일 두 개(fixtures_lb120_*.gz)는 Access 모양으로 만든 것이고, 이름·번호·값은 모두 지어낸 것이다.
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), assert = require('assert');
var SRC = path.join(__dirname, '../agent/inbody/inbody-agent.js'), P = path.join(__dirname, '../pt/js/');
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store', 'inbox'].forEach(function(f){ require(P + f + '.js'); });
var NG = globalThis.NG, S = NG.S, IB = NG.IB, T = IB._t, eq = assert.deepStrictEqual, n = 0;
function ok(t){ console.log('ok ' + (++n) + ' ' + t); }
function tmp(k){ return fs.mkdtempSync(path.join(os.tmpdir(), k)); }
var DIR = tmp('ibpast-'); fs.copyFileSync(SRC, path.join(DIR, 'inbody-agent.js'));
var A = require(path.join(DIR, 'inbody-agent.js'));
var SPLIT = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_lb120_split.mdb.gz'))), ONE = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_lb120_one.accdb.gz')));
var out = []; function quiet(f){ var was = console.log; console.log = function(){ out.push([].join.call(arguments, ' ')); }; return Promise.resolve().then(f).finally(function(){ console.log = was; }); }

// 자료 파일을 만들 때 쓴 값: 여섯 사람을 2020-01-01 부터 31일마다 여덟 번 쟀다
var PS = [['김하나', '01000000001', 165], ['이두리', '01000000002', 172], ['최세나', '01000000003', 158], ['정다섯', '01000000004', 180], ['김하나', '01000000005', 170], ['남궁솔', '01000000006', 169.5]];
function r1(v){ return Math.round(v * 10) / 10; }
function want(i, k){
  var d = new Date(Date.UTC(2020, 0, 1, 9) + k * 31 * 86400000 + i * 660000).toISOString(), w = r1(52 + i * 6 + (k % 4) * 0.7), f = r1(18 + i * 1.5 - k * 0.2), b = r1(w * f / 100), h = PS[i][2];
  return {name:PS[i][0], phone:PS[i][1], rec:{date:d.slice(0, 10), time:d.slice(11, 16), w:w, smm:r1((w - b) * 0.55), bfm:b, pbf:f, bmi:r1(w / (h * h / 10000)), bmr:1200 + i * 50 + k, vfl:3 + i, score:70 + k}};
}
function put(dir, name, buf, ago){ var f = path.join(dir, name); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, buf); var t = new Date(Date.now() - (ago == null ? 3600000 : ago)); fs.utimesSync(f, t, t); return f; }
// Access 의 '인코딩'(쪽마다 RC4)으로 바꾼다
function encode(src, key){
  var b = Buffer.from(src), H = [0xC7, 0xDA, 0x39, 0x6B];
  A.rc4(H, b.subarray(0x18, 0x98)); b.writeUInt32LE(key, 0x3E); A.rc4(H, b.subarray(0x18, 0x98));
  for (var i = 1; i * 4096 < b.length; i++){ var k = Buffer.alloc(4); k.writeUInt32LE((key ^ i) >>> 0); A.rc4(k, b.subarray(i * 4096, (i + 1) * 4096)); }
  return b;
}
function read(f, csv){ var d = new A.Mdb(f); try{ return A.dbRows(d, csv || {ids:{}, seen:{}}); }finally{ d.close(); } }

(async function(){
  // 1. 표식과 견줄 이름은 PT 앱과 꼭 같아야 한다: 다르면 아무도 찾지 못한다
  ['김하나', '김 하나', '김하나 회원님', '김하나님', '김하나2', '김하나-1111', '김하나(1111)', '김하나 (오전)', '김하나A', 'Kim Hana', ' 김  하나 ', '이', '', '남궁솔', '회원', '님', '고객님', '황보가온3', '김하나1111', '김하나（저녁）', '김하나[2]', 'ㅁㅁ', '김하나회원'].forEach(function(s){
    eq(A.pureName(s), T.pure(s).n, '견줄 이름: ' + s); eq(A.mark('n:' + s), T.mark('n:' + s)); eq(A.mark('p:0100000' + s.length), T.mark('p:0100000' + s.length));
  });
  ok('이름과 번호의 표식이 PT 앱과 같다');

  // 2. 자료 파일 읽기
  var d = tmp('ibdb-'), f1 = put(d, 'LookinBody.mdb', SPLIT), f2 = put(d, 'old.accdb', ONE), f3 = put(d, 'enc.mdb', encode(SPLIT, 0x1234ABCD)), i, k, l;
  [f1, f3].forEach(function(f){
    var r = read(f); eq([r.why, r.rows.length], ['', 48], path.basename(f));
    for (i = 0; i < 6; i++) for (k = 0; k < 8; k++){ var w = want(i, k); l = r.rows.filter(function(x){ return x.who.phone === w.phone && x.rec.date === w.rec.date; }); eq([l.length, l[0].who.name, l[0].rec], [1, w.name, w.rec], path.basename(f) + ' ' + i + '/' + k); }
  });
  assert.ok(encode(SPLIT, 0x1234ABCD).indexOf(Buffer.from('김하나', 'utf16le')) < 0, '인코딩한 파일에는 이름이 그대로 보이지 않는다');
  var r = read(f2); eq([r.why, r.rows.length, new Set(r.rows.map(function(x){ return x.who.name + x.rec.date + x.rec.time; })).size], ['', 45, 45], '한 표에 다 있는 모양: 지운 줄 둘과 지운 표시가 된 하나를 뺀다');
  r.rows.forEach(function(x){ for (var k = 0, hit = null; k < 8 && !hit; k++) for (var i = 0; i < 6; i++){ var w = want(i, k); if (w.rec.date === x.rec.date && w.rec.time === x.rec.time) hit = [w, i]; } eq([x.who.name, x.who.phone, x.rec.w, x.rec.pbf, x.rec.smm], [hit[0].name, hit[1] === 3 ? '' : hit[0].phone, hit[0].rec.w, hit[0].rec.pbf, hit[0].rec.smm]); });
  ok('자료 파일(표가 나뉜 것, 한 표에 있는 것, 인코딩한 것)의 사람과 값을 그대로 읽는다');

  // 3. 읽지 못하는 것은 하나도 쓰지 않고 까닭을 말한다
  var bad = Buffer.from(SPLIT); bad[0x14] = 0; assert.throws(function(){ new A.Mdb(put(d, 'a97.mdb', bad)); }, /97/);
  assert.throws(function(){ new A.Mdb(put(d, 'x.mdb', Buffer.alloc(99999, 65))); }, /모르는/);
  function mem(tabs){ var l = Object.keys(tabs).map(function(t){ var c = Object.keys(tabs[t][0]); return {name:t, count:tabs[t].length, cols:c.map(function(x){ return {name:x, type:typeof tabs[t][0][x] === 'number' ? 7 : 10}; }), c:c, l:tabs[t]}; }); return {tables:l, rows:function(t, names, f){ t.l.forEach(function(r){ f(names.map(function(x){ return r[x] == null ? null : r[x]; })); }); return t.l.length; }}; }
  var all = []; for (k = 0; k < 8; k++) for (i = 0; i < 6; i++) all.push([i, want(i, k)]);
  function bca(f){ return all.map(function(a){ var x = a[1]; return f({USER_ID:'U' + a[0], DATETIMES:(x.rec.date + x.rec.time).replace(/\D/g, '') + '00', WT:x.rec.w, BFM:x.rec.bfm, PBF:x.rec.pbf, BMI:x.rec.bmi}, a[0]); }); }
  var users = PS.map(function(p, i){ return {USER_ID:'U' + i, USER_NAME:p[0], USER_HEIGHT:p[2], TEL_HP:p[1]}; }), none = {ids:{}, seen:{}}, same = function(x){ return x; };
  eq(A.dbRows(mem({BCA:bca(same), USER_INFO:users}), none).rows.length, 48);
  eq(A.dbRows(mem({BCA:bca(function(x){ x.PBF += 9; return x; }), USER_INFO:users}), none), {rows:[], why:'shape'}, '체지방률이 체지방량과 맞지 않으면 칸을 잘못 짚은 것이다');
  eq(A.dbRows(mem({BCA:bca(function(x, i){ x.USER_ID = 'U' + (i + 1) % 6; return x; }), USER_INFO:users}), none), {rows:[], why:'shape'}, '키와 BMI 가 맞지 않으면 사람이 어긋나게 이어진 것이다');
  eq(A.dbRows(mem({BCA:bca(function(x){ delete x.BFM; delete x.PBF; delete x.BMI; return x; }), USER_INFO:users}), none), {rows:[], why:'shape'}, '체중만 있으면 인바디 측정인지 알 수 없다');
  eq(A.dbRows(mem({BCA:bca(same), USER_INFO:users.map(function(x, i){ return {USER_ID:x.USER_ID, USER_NAME:'aGVsbG8' + i + '==', USER_HEIGHT:x.USER_HEIGHT, TEL_HP:'Zm9v' + i}; })}), none), {rows:[], why:'shape'}, '이름과 번호가 잠겨 있으면 누구의 것인지 모른다');
  var shape = A.dbShape(mem({BCA:bca(same), USER_INFO:users})).join('\n'); assert.ok(/USER_NAME:10=가가가/.test(shape) && /TEL_HP:10=99999999999/.test(shape) && !/하나|0000|165/.test(shape), '모양에는 이름과 번호, 값이 없다: ' + shape);
  ok('칸이나 사람이 잘못 이어졌거나 잠겨 있으면 하나도 쓰지 않는다');

  // 4. 어디에 있든 찾는다: 측정 폴더 위의 인바디 폴더, USB 나 바탕 화면에 둔 백업 폴더. 이름이 아니라 첫머리로 알아본다
  var root = tmp('ibroot-'), lb = path.join(root, 'LookinBody120'), csv = path.join(lb, 'EMR', 'CSV'), usb = tmp('ibusb-'); fs.mkdirSync(csv, {recursive:true});
  put(root, 'LookinBody120/Database/LookinBody.mdb', SPLIT); put(root, 'LookinBody120/Database/readme.txt', 'x'); put(root, 'LookinBody120/JPG/a.mdb.jpg', SPLIT); put(root, '딴폴더/b.mdb', SPLIT); put(usb, 'LookinBody120_Backup/20261230/data.bak', ONE); put(usb, '사진/c.mdb', SPLIT); put(usb, 'LookinBody120_Backup/big.bin', Buffer.alloc(70000, 1));
  eq((await A.findMdb({watchDir:csv, dbRoots:[usb, path.join(usb, '없는곳')]})).map(function(f){ return path.basename(f); }).sort(), ['LookinBody.mdb', 'data.bak']);
  eq(await A.findMdb({watchDir:tmp('ibx-'), dbRoots:[]}), []);
  ok('인바디 프로그램의 자료 파일과 백업 폴더를 찾는다');

  // 5. 폰이 적어 둔 회원의 것만 보낸다
  var srv = {f:{}, puts:[], bad:''}, CODE = A.newPtCode(), pc = A.parsePtCode(CODE), fetch0 = globalThis.fetch;
  globalThis.APP_CONFIG = {R2_WORKER_URL:'https://r2.example.test', R2_API_KEY:'K'};
  globalThis.fetch = async function(u, o){
    var m = /^https:\/\/r2\.example\.test\/pti\/([A-Za-z0-9_-]{24})(-w|-h|)\.json(\?.*)?$/.exec(String(u)); if (!m || m[1] !== pc.id) throw new Error('예상 밖 요청: ' + u);   // 골프 앱의 서버로는 아무것도 가지 않는다
    if (o && o.method === 'PUT'){ if (o.headers['X-API-Key'] !== 'K') return new Response('', {status:401}); if (srv.bad === m[2] + '!') return new Response('', {status:500}); srv.f[m[2]] = o.body; srv.puts.push(m[2]); return new Response('{}'); }
    return srv.f[m[2]] ? new Response(srv.f[m[2]]) : new Response('{}', {status:404});
  };
  function get(s){ return srv.f[s] ? A.ptOpen(pc, JSON.parse(srv.f[s]), s) : null; }
  function ask(dev, l, at){ var w = get('-w') || {v:1, dev:{}}; w.dev[dev] = {at:at || Date.now(), s:'s' + l.join(), m:l.map(function(x){ return A.mark(x); })}; srv.f['-w'] = JSON.stringify(A.ptSeal(pc, w, '-w')); }
  var cfg = {watchDir:csv, dbRoots:[], PT_INBOX:CODE, R2_WORKER_URL:'https://r2.example.test', R2_API_KEY:'K', branch:'시험점'}, past = new A.Past(cfg, new A.PtBox(cfg)), now = Date.now();
  async function step(sec){ srv.puts = []; now += sec * 1000; await quiet(function(){ return past.step(now); }); return srv.puts; }
  var HS = {n:48, from:'2020-01-01', to:'2020-08-05'}, MAIN = [''], BOTH = ['-h', ''];   // MAIN 받은편지함만 · BOTH 지난 기록까지 썼다
  eq([await step(0), get('').hs, get('').h, get('').hw], [MAIN, HS, '', {}], '아무도 부탁하지 않았으면 몇 건이 있는지만 알린다');
  assert.ok(!srv.f['-h'], '부탁하지 않은 사람의 것은 올리지 않는다');
  ask('d1', ['p:01000000002', 'n:남궁솔']); eq(await step(10), [], '1분에 한 번만 물어본다'); eq(await step(60), BOTH); var h = get('-h'), b = get('');
  eq([h.people.map(function(x){ return [x.n, x.p, x.r.length]; }), b.h === h.h && /^[0-9a-f]{16}$/.test(b.h), b.hw], [[['이두리', '01000000002', 8], ['남궁솔', '01000000006', 8]], true, {d1:'sp:01000000002,n:남궁솔'}], '번호나 이름을 적은 사람의 것만 올린다');
  var w0 = want(1, 7).rec; eq(h.people[0].r[0], [w0.date, w0.time, w0.w, w0.smm, w0.bfm, w0.pbf, w0.bmi, w0.bmr, w0.vfl, w0.score], '마지막 것이 먼저다');
  assert.ok(!/이두리|00000002|2020-0/.test(srv.f['-h'] + srv.f[''] + srv.f['-w']), '서버에는 잠근 것만 있다'); assert.throws(function(){ A.ptOpen(pc, JSON.parse(srv.f['-h']), ''); }, /풀지 못함/, '파일을 서로 바꿔치기할 수 없다');
  eq([await step(60), await step(600)], [[], []], '바뀐 것이 없으면 쓰지 않는다');
  ask('d2', ['n:김하나'], now - 50 * 86400000); eq(await step(60), [], '오래 열지 않은 폰의 것은 보지 않는다'); ask('d2', ['n:김하나'], now); eq([await step(60), get('-h').people.length, Object.keys(get('').hw).length], [BOTH, 4, 2], '폰이 더해지면 그 사람들도 올린다(같은 이름 둘 다)');
  var wb = get('-w'); delete wb.dev.d1; delete wb.dev.d2; srv.f['-w'] = JSON.stringify(A.ptSeal(pc, wb, '-w')); eq([await step(60), get('-h').people, get('').h], [BOTH, [], ''], '아무도 기다리지 않으면 치운다');
  ask('d1', ['n:최세나']); srv.bad = '-h!'; await assert.rejects(step(60), /500/); eq(await step(10), [], '못 올린 것도 곧바로 거듭하지 않는다'); srv.bad = ''; eq([await step(60), get('-h').people.length], [BOTH, 1], '다음 차례에 올린다');
  ok('폰이 부탁한 회원의 지난 측정만, 바뀌었을 때만 잠가서 올린다');

  // 6. 백업을 들여와 자료 파일이 바뀌면 저절로 다시 읽는다
  function touch(f, buf, at){ fs.writeFileSync(f, buf); fs.utimesSync(f, new Date(at), new Date(at)); }
  var db = path.join(lb, 'Database', 'LookinBody.mdb'), cut = Buffer.concat([SPLIT.subarray(0, 8192), Buffer.alloc(SPLIT.length - 8192)]); ask('d1', ['n:최세나', 'n:김하나']); await step(60); eq(get('-h').people.length, 3);
  touch(db, cut, now + 595000); eq([await step(600), past.soon, get('').hs.n], [[], true, 48], '방금 바뀌었으면 쓰는 중일 수 있어 읽지 않고, 앞서 읽은 것을 그대로 쓴다');
  touch(db, encode(SPLIT, 7), now + 1000); eq([await step(60), past.src[db].rows.length, past.soon], [[], 48, false], '조용해진 뒤에 읽는다. 내용이 같으면 쓰지 않는다');
  past.cfg.dbRoots = [usb]; await step(600); eq([get('').hs, past.all().n, Object.keys(past.src).length], [HS, 48, 2], '백업 폴더의 같은 측정은 하나로 본다');
  fs.rmSync(path.join(usb, 'LookinBody120_Backup'), {recursive:true}); fs.rmSync(db); await step(600); eq([past.why(), past.all().n], ['', 48], 'USB 를 빼거나 파일이 잠깐 없어도 읽어 둔 것은 그대로 쓴다');
  ok('자료 파일이 바뀌면 조용해진 뒤에 다시 읽는다');

  // 7. 읽지 못했으면 까닭을 알린다. 표와 칸의 이름만 보내고 사람의 이름·번호·값은 보내지 않는다
  async function why(buf, over){ var r = tmp('ibwhy-'), c = path.join(r, 'InBody', 'CSV'), p; fs.mkdirSync(c, {recursive:true}); if (buf) put(r, 'InBody/data.mdb', buf); p = new A.Past(Object.assign({}, cfg, {watchDir:c, dbRoots:[]}, over), new A.PtBox(cfg)); srv.f = {}; await quiet(function(){ return p.step(Date.now() + 1); }); return [p.why(), get('').hs, p, c]; }
  eq((await why(null)).slice(0, 2), ['none', {n:0, from:'', to:'', why:'none'}]); bad = Buffer.from(SPLIT); bad[0x14] = 0; eq((await why(bad))[0], 'old');
  var lock = Buffer.from(SPLIT), H = [0xC7, 0xDA, 0x39, 0x6B]; A.rc4(H, lock.subarray(0x18, 0x98)); lock[0x42] ^= 0x31; A.rc4(H, lock.subarray(0x18, 0x98)); var lk = await why(lock); assert.ok(lk[0] === '' || lk[0] === 'lock', '비밀번호만 걸린 파일: ' + lk[0]);
  var names = Buffer.from(SPLIT), at = -1, W = Buffer.from('DATETIMES', 'utf16le'); while ((at = names.indexOf(W, at + 1)) >= 0) names.write('DATETIMEZ', at, 'utf16le');   // 날짜 칸의 이름이 다른 판
  var sh = await why(names); eq([sh[0], sh[1].why], ['shape', 'shape']); assert.ok(/BCA \(48\): USER_ID:10=a999, DATETIMEZ:10=99999999999999, WT:7=99/.test(sh[1].t) && /data\.mdb/.test(sh[1].t), sh[1].t); assert.ok(!/하나|두리|남궁|0000000|01000|165/.test(sh[1].t), '모양에 이름·번호·값이 없다: ' + sh[1].t);
  ok('읽지 못하면 까닭과 표의 모양만 알린다');

  // 8. 너무 많으면 사람마다 최근 것만 남긴다: 사람이 빠지지는 않는다
  var many = new A.Past(Object.assign({}, cfg, {dbRoots:[]}), new A.PtBox(cfg)), l300 = []; srv.f = {}; for (i = 0; i < 90; i++) for (k = 0; k < 320; k++) l300.push({rec:{date:'20' + String(10 + Math.floor(k / 28)) + '-0' + (1 + i % 9) + '-' + String(1 + k % 28).padStart(2, '0'), time:'10:00', w:50 + k % 9}, who:{name:'회' + String.fromCharCode(0xac00 + i * 28), phone:'0100001' + (1000 + i)}, uid:'u' + i});
  many.look = async function(){ many.src = {x:{at:1, rows:l300, why:''}}; return true; }; ask('d1', Array.from({length:90}, function(_, i){ return 'p:0100001' + (1000 + i); })); await quiet(function(){ return many.step(Date.now()); }); h = get('-h');
  eq([h.people.length, h.people[0].r.length, h.people[0].r[0][0].slice(0, 4)], [90, 150, '2021']); assert.ok(srv.f['-h'].length < 3e6, '한 파일이 너무 크지 않다: ' + srv.f['-h'].length);
  ok('지난 측정이 아주 많아도 사람을 빼지 않고 최근 것만 올린다');

  // 9. 설치 창에 보이는 줄
  var fix = tmp('ibfix-'), c9 = path.join(fix, 'InBody', 'CSV'); fs.mkdirSync(c9, {recursive:true}); put(fix, 'InBody/data.mdb', SPLIT); eq(await A.checkPast({watchDir:c9, dbRoots:[]}), ['지난 기록: 48건 (2020-01 ~ 2020-08)']);
  put(fix, 'InBody/data.mdb', names); l = await A.checkPast({watchDir:c9, dbRoots:[]}); assert.ok(/^\[주의\] .*알아보지 못했습니다/.test(l[0]) && /인바디_자료_모양\.txt/.test(l[2]), l.join('/')); var txt = fs.readFileSync(path.join(DIR, '인바디_자료_모양.txt'), 'utf8'); assert.ok(/BCA \(48\)/.test(txt) && !/하나|01000/.test(txt));
  fs.rmSync(path.join(fix, 'InBody/data.mdb')); l = await A.checkPast({watchDir:c9, dbRoots:[]}); assert.ok(/^\[주의\] .*찾지 못했습니다/.test(l[0]), l.join('/'));
  ok('설치 창이 지난 기록이 몇 건인지, 못 읽었으면 까닭을 보인다');

  // 10. PC 와 폰을 이어서: 폰이 회원을 적고 → PC 가 그 사람의 것만 올리고 → 폰이 회원에게 넣는다
  put(root, 'LookinBody120/Database/LookinBody.mdb', SPLIT); srv.f = {}; cfg.dbRoots = []; past = new A.Past(cfg, new A.PtBox(cfg)); now = Date.now();
  function member(id, name, phone){ return {id:id, name:name, phone:phone || '', gender:'', birthYear:null, goal:'', caution:'', memo:'', createdAt:now, consent:null, nextPlan:null}; }
  T.reset([{code:CODE}]); Object.assign(S, {ready:true, members:[member('a', '이두리', '010-0000-0002'), member('b', '박회원', '010-0000-0006'), member('c', '정다섯')], sessions:[], ledger:[], inbody:[]});
  await step(0); await IB.fetch(true); eq([S.inbody.length, IB.codes()[0].past.wait, IB.codes()[0].branch], [0, true, '시험점']); await step(60); await IB.fetch(true);
  function rows(id){ return S.inbody.filter(function(r){ return r.memberId === id; }).length; } eq([rows('a'), rows('b'), rows('c'), S.members.length, IB.codes()[0].past.wait], [8, 0, 0, 3, false], '번호와 이름이 맞는 회원에게만 저절로 들어간다(이름이 다른 번호와 오래전에 잰 사람은 고르게 한다)');
  eq(['b', 'c'].map(function(id){ return IB.twins(id).map(function(x){ return [x.nm, x.tail, x.n]; }); }), [[['남궁솔', '0006', 8]], [['', '0004', 8]]]); IB.take(IB.twins('c')[0].id, 'c'); eq(rows('c'), 8);
  var v0 = S.inbody.filter(function(r){ return r.memberId === 'a'; }).sort(function(a, b){ return a.date < b.date ? 1 : -1; })[0]; eq([v0.date, v0.time, v0.weight, v0.smm, v0.fatMass, v0.fatPct, v0.bmi, v0.bmr, v0.visceral, v0.score, v0.memo], [w0.date, w0.time, w0.w, w0.smm, w0.bfm, w0.pbf, w0.bmi, w0.bmr, w0.vfl, w0.score, '인바디 PC · 시험점']);
  S.members.push(member('d', '최세나', '01000000003')); await IB.fetch(true); await step(60); await IB.fetch(true); eq([rows('d'), rows('a')], [8, 8], '회원을 더하면 그 사람의 것도 들어온다');
  ok('PC 에서 폰까지 이어진다');

  // 11. 기록 파일(로그)에 이름·번호·값이 남지 않는다
  var log = out.join('\n'); assert.ok(/지난 기록 16 건을 PT 앱에 보냄\(사람 2명\)/.test(log), log.slice(0, 600)); assert.ok(!/하나|두리|세나|다섯|남궁|01000/.test(log), '로그에 이름이나 번호가 있다');
  ok('로그에는 몇 건인지만 남는다');
  globalThis.fetch = fetch0;
  console.log('inbody_past: 통과'); process.exit(0);
})().catch(function(e){ console.error('실패 ' + (e && e.stack || e)); process.exit(1); });
