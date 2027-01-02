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
  ['김하나', '김 하나', '김하나 회원님', '김하나님', '김하나2', '김하나-1111', '김하나(1111)', '김하나 (오전)', '김하나A', 'Kim Hana', ' 김  하나 ', '이', '', '남궁솔', '회원', '님', '고객님', '황보가온3', '김하나1111', '김하나（저녁）', '김하나[2]', 'ㅁㅁ', '김하나회원', '김하나2(1111)', '김하나 b', '김하나(2222) 오전', '이(1111)'].forEach(function(s){
    eq(A.pureOf(s), T.pure(s), '견줄 이름: ' + s); eq(A.pureName(s), T.pure(s).n); eq(A.mark('n:' + s), T.mark('n:' + s)); eq(A.mark('p:0100000' + s.length), T.mark('p:0100000' + s.length));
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
  var db = path.join(lb, 'Database', 'LookinBody.mdb'), cut = Buffer.concat([SPLIT.subarray(0, 8192), Buffer.alloc(SPLIT.length - 8192)]); ask('d1', ['n:최세나', 'n:김하나']); await step(60); eq(get('-h').people.length, 3); var sig0 = past.src[db].sig;
  touch(db, cut, now + 595000); eq([await step(600), past.soon, get('').hs.n, past.src[db].sig], [[], true, 48, sig0], '방금 바뀌었으면 쓰는 중일 수 있어 읽지 않고, 앞서 읽은 것을 그대로 쓴다');
  touch(db, encode(SPLIT, 7), now + 1000); eq([await step(60), past.src[db].rows.length, past.soon], [[], 48, false], '조용해진 뒤에 읽는다. 내용이 같으면 쓰지 않는다');
  touch(db, cut, now + 400000); eq([await step(600), past.src[db].rows.length, past.why(), past.all().n], [[], 48, '', 48], '다시 읽지 못해도 앞서 읽은 것을 버리지 않는다'); touch(db, encode(SPLIT, 7), now + 100000); await step(600);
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

  // 11. 누구의 것인지 분명하지 않은 측정은 뺀다
  var bgU = [], bgR = []; for (i = 0; i < 40; i++){ bgU.push({USER_ID:'B' + i, USER_NAME:'배' + String.fromCharCode(0xac00 + i * 28) + '수', USER_HEIGHT:150 + i, TEL_HP:'0109000' + (1000 + i)}); for (k = 0; k < 2; k++) bgR.push({USER_ID:'B' + i, DATETIMES:'2021030' + (1 + k) + '1' + String(10 + i) + '000', WT:50 + i, BFM:r1((50 + i) * 0.2), PBF:20, BMI:r1((50 + i) / Math.pow(1.5 + i / 100, 2))}); }   // 배경이 되는 다른 사람들
  function two1(f, u){ return mem({BCA:bca(f || same).concat(bgR), USER_INFO:(u || users).concat(bgU)}); }
  function got(r){ var o = {}; r.rows.forEach(function(x){ if (/^배/.test(x.who.name)) return; var k = x.who.name + '/' + x.who.phone.slice(-1); o[k] = (o[k] || 0) + 1; }); return [r.why, r.drop || 0, o]; }
  var ALL = {'김하나/1':8, '이두리/2':8, '최세나/3':8, '정다섯/4':8, '김하나/5':8, '남궁솔/6':8}, but = function(o){ var r = Object.assign({}, ALL, o); Object.keys(r).forEach(function(k){ if (!r[k]) delete r[k]; }); return r; };
  function db1(f, u, c){ return got(A.dbRows(two1(f, u), c || none)); } function withU(x){ return users.concat([Object.assign({}, users[1], x)]); }
  eq(db1(), ['', 0, ALL]);
  eq(db1(null, withU({USER_NAME:'박이름', TEL_HP:'01000000099'})), ['', 8, but({'이두리/2':0})], '한 아이디에 다른 사람이 둘 적혀 있으면 그 아이디로 잰 것은 누구의 것인지 모른다');
  eq(db1(null, withU({USER_HEIGHT:180})), ['', 0, ALL], '같은 사람이 두 번 적혀 있고 키만 다르면 그 사람의 것이다');
  eq(db1(function(x, i){ if (i === 1) x.USER_ID = ''; return x; }, users.map(function(x, i){ return i === 1 ? Object.assign({}, x, {USER_ID:''}) : x; })), ['', 0, but({'이두리/2':0})], '아이디가 빈 줄끼리는 잇지 않는다');
  // i 번째 사람의 k 번째 측정(0 이 가장 오래된 것)을 f(k) = [키, 체중의 배수, 지방을 뺀 무게에서 골격근의 몫] 으로 바꾼다
  var nth, H = function(i, f){ nth = 0; return function(x, j){ var c = j === i ? f(nth++) : [0], w = r1(x.WT * (c[1] || 1)); x.WT = w; x.BFM = r1(w * x.PBF / 100); x.SMM = r1((w - x.BFM) * (c[2] || 0.55)); if (c[0]) x.BMI = r1(w / Math.pow(c[0] / 100, 2)); return x; }; };
  k = A.dbRows(two1(function(x, i, n){ x.DEL_YN = i === 1 && x.WT > 0 ? 'Y' : 'N'; return x; }), none); eq([got(k), k.all.size - k.rows.length], [['', 0, but({'이두리/2':0})], 8], '지웠다고 표시된 측정은 쓰지 않되, 그런 측정이 있었다는 것은 안다(측정 파일에 남은 것을 쓰지 않게)');
  eq(db1(H(1, function(k){ return k < 3 ? [160, 0.8] : [172]; })), ['', 3, but({'이두리/2':5})], '한 아이디를 다른 사람이 쓰던 때의 것(키와 체중이 다르다)은 뺀다');
  eq(db1(H(1, function(k){ return k < 3 ? [160, 1, 0.42] : [172]; })), ['', 3, but({'이두리/2':5})], '체중이 비슷해도 근육의 몫이 크게 다르면 다른 사람이다');
  eq(db1(H(1, function(k){ return k === 4 ? [160, 0.8] : [172]; })), ['', 5, but({'이두리/2':3})], '그보다 오래된 것은 모두 뺀다');
  eq([db1(H(1, function(k){ return [k === 4 ? 181 : 172]; })), db1(H(1, function(k){ return [k < 3 ? 167 : 172]; })), db1(H(1, function(k){ return [k === 7 ? 167 : 172]; }))], [['', 0, ALL], ['', 0, ALL], ['', 0, ALL]], '키만 다르면 잘못 적었다가 고친 것이다');
  eq(db1(H(1, function(k){ return [172, k < 3 ? 1.3 : 1]; })), ['', 0, ALL], '키가 그대로면 체중이 크게 달라도 그 사람이다');
  eq(db1(H(1, function(k){ return [158 + k * 2]; })), ['', 0, ALL], '크는 아이의 것은 그대로 쓴다');
  var c1 = want(1, 2), seenBy = function(who){ var o = {}; o[c1.rec.date + ' ' + c1.rec.time + ' ' + c1.rec.w] = who; return {ids:{}, seen:o}; };
  eq(db1(null, null, seenBy({name:'박이름', phone:''})), ['', 1, but({'이두리/2':7})], '잴 때 적힌 이름이 지금과 다르면 뺀다'); eq(db1(null, null, seenBy({name:'이 두리님', phone:''})), ['', 0, ALL]); eq(db1(null, null, seenBy({name:'이둘이', phone:'01000000002'})), ['', 0, ALL], '번호가 같으면 이름을 고쳐 적은 것이다');
  var nameless = users.map(function(x){ return {USER_ID:x.USER_ID, USER_NAME:'aGVsbG8=' + x.USER_ID, USER_HEIGHT:x.USER_HEIGHT, TEL_HP:''}; }), ids6 = {}; PS.forEach(function(p, i){ ids6['U' + i] = i === 1 ? null : {name:p[0], phone:p[1]}; });
  eq(got(A.dbRows(mem({BCA:bca(same), USER_INFO:nameless}), {ids:ids6, seen:seenBy({name:'이두리', phone:'01000000002'}).seen})), ['', 0, but({'이두리/2':0})], '이름이 잠긴 자료 파일은 측정 파일의 아이디로 찾되, 여러 사람이 쓴 아이디는 쓰지 않는다');
  eq(got(A.dbRows(two1(null, users.map(function(x, i){ return i === 1 ? Object.assign({}, x, {TEL_HP:''}) : x; })), {ids:{U1:{name:'박이름', phone:'01000000099'}}, seen:{}})), ['', 0, but({'이두리/2':0, '이두리/':8})], '아이디를 전에 쓰던 사람의 번호를 지금 사람에게 붙이지 않는다');
  ok('한 아이디를 여러 사람이 썼거나 이름이 바뀐 측정은 아무에게도 보내지 않는다');

  // 12. 사람마다 모으기: 번호 없이 따로 등록한 사람들, 인바디 프로그램에서 지운 측정
  function rw(name, phone, id, date, w, t){ return {rec:{date:date, time:t || '10:00', w:w}, who:{name:name, phone:phone, id:id}, uid:id}; }
  function src(at, l, more){ var all = new Set(l.concat(more || []).map(function(x){ return x.rec.date + ' ' + x.rec.time + ' ' + x.rec.w; })), d = Array.from(all).sort(); return {at:at, why:'', rows:l, all:all, from:d[0], to:d[d.length - 1], drop:0}; }
  function sum(dbs, csv){ var p = new A.Past({}, null); dbs.forEach(function(s, i){ p.src['f' + i] = s; }); p.csv = {c:{rows:(csv || []).map(function(x){ return {rec:x.rec, who:x.who}; })}}; return p.all(); }
  function ppl(dbs, csv){ return Array.from(sum(dbs, csv).by.values()).map(function(o){ return [o.n, o.p.slice(-1), o.u ? 'u' : '', o.r.length].join('/'); }).sort(); }
  var k1 = [rw('박이름', '', 'k1', '2026-01-01', 60), rw('박이름', '', 'k1', '2026-02-01', 61)], k2 = [rw('박이름', '', 'k2', '2026-03-01', 80)];
  eq(ppl([src(1, k1.concat(k2))]), ['박이름//u/1', '박이름//u/2'], '번호 없이 따로 등록한 같은 이름은 한 사람으로 모으지 않는다'); eq(ppl([src(1, [rw('박이름', '01000000009', 'k1', '2026-01-01', 60), rw('박 이름', '01000000009', 'k2', '2026-02-01', 61)])]), ['박이름/9//2'], '번호와 이름이 같으면 두 번 등록했어도 한 사람이다');
  eq(ppl([src(2, [rw('박이름', '01000000009', 'k1', '2026-02-01', 61)]), src(1, k1)]), ['박이름/9//2'], '번호를 나중에 적은 사람이면 옛 백업에 번호 없이 남은 것도 그 사람의 것이다');
  eq(ppl([src(1, k1)], [rw('박이름', '', 'A-1', '2026-01-01', 60), rw('박이름', '', 'A-1', '2026-05-01', 62)]), ['박이름//u/3'], '측정 파일이 아이디를 달리 적었어도 같은 측정이 있으면 같은 등록이다');
  eq(ppl([], [rw('박이름', '', '', '2026-01-01', 60), rw('박이름', '', '', '2026-05-01', 62)]), ['박이름///2'], '등록을 모르면 이름으로만 모은다'); eq(ppl([src(1, [rw('박이름A', '01000000009', 'k1', '2026-01-01', 60), rw('박이름B', '01000000009', 'k2', '2026-02-01', 61)])]), ['박이름A/9//1', '박이름B/9//1'], '가르는 표시가 다르면 따로 보낸다');
  var day3 = [rw('박이름', '01000000009', 'k1', '2026-01-01', 60), rw('박이름', '01000000009', 'k1', '2026-03-01', 62)], gone = rw('박이름', '01000000009', 'k1', '2026-02-01', 95), late = rw('박이름', '01000000009', 'k1', '2026-04-01', 63);
  eq(sum([src(1, day3)], day3.concat(gone, late)).n, 3, '자료 파일에서 지운 측정은 측정 파일에 남아 있어도 쓰지 않는다. 그 뒤에 잰 것은 쓴다'); eq(sum([src(1, day3, [gone])], [gone, late]).n, 3, '지웠다는 표시만 있는 것도 같다');
  eq(sum([src(1, [rw('남이름', '01000000008', 'z1', '2026-01-01', 70), rw('남이름', '01000000008', 'z1', '2026-06-01', 71)])], day3.concat(gone)).n, 5, '다른 PC 의 자료 파일에 없다고 지운 것으로 보지는 않는다');
  eq(ppl([src(1, [rw('김이름', '01000000007', 'k3', '2026-02-01', 95)].concat(day3))], day3.concat(gone)), ['김이름/7//1', '박이름/9//2'], '누구의 것인지 바로잡은 측정은 자료 파일을 따른다'); eq(ppl([src(1, [rw('김이름', '01000000007', 'k3', '2026-02-01', 95), rw('남이름', '01000000008', 'z1', '2025-06-01', 70), rw('남이름', '01000000008', 'z1', '2026-06-01', 71)])], day3.concat(gone)), ['김이름/7//1', '남이름/8//2', '박이름/9//2'], '측정 파일의 것이 거의 없는 자료 파일이어도 같은 측정은 그 파일을 따른다');
  // 자료 파일이 여럿일 때(인바디 프로그램의 것과 옛 백업): 늘 나중 것을 따른다
  var kim = rw('김이름', '01000000007', 'k3', '2026-02-01', 95), kim2 = rw('김이름', '01000000007', 'k3', '2026-01-20', 94), old3 = function(l){ return JSON.parse(JSON.stringify(l)); };
  eq([[2, 1], [1, 2]].map(function(t){ return ppl([src(t[0], old3(day3.concat(kim, kim2))), src(t[1], old3(day3.concat(gone, kim2)))]); }), [['김이름/7//2', '박이름/9//2'], ['김이름/7//1', '박이름/9//3']], '옛 백업에 다른 사람의 것으로 남아 있어도 바로잡은 쪽을 따른다');
  eq(ppl([src(2, old3(day3)), src(1, old3(day3.concat(gone)))]), ['박이름/9//2'], '지운 측정이 옛 백업에 남아 있어도 쓰지 않는다'); eq(ppl([src(3, old3(day3)), src(2, old3([rw('남이름', '01000000008', 'z1', '2026-01-15', 70)])), src(1, old3(day3.concat(gone)))]), ['남이름/8//1', '박이름/9//2'], '그 사이에 다른 PC 의 것이 있어도 그렇다');
  eq(ppl([src(2, old3([rw('남이름', '01000000008', 'z1', '2026-01-01', 70), rw('남이름', '01000000008', 'z1', '2026-06-01', 71)])), src(1, old3(day3.concat(gone)))]), ['남이름/8//2', '박이름/9//3'], '다른 PC 에서 가져온 백업은 그대로 더한다');
  eq(ppl([src(2, old3([day3[0], day3[1]])), src(1, old3([day3[0], rw('박이름', '01000000009', 'k1', '2025-12-01', 59)]))]), ['박이름/9//3'], '나중 파일이 담은 때보다 앞선 것은 지운 것이 아니다');
  // 다른 PC(1호점)의 백업을 불러와 합친 자료 파일이 있는데, 그 PC 의 새 백업을 또 가져왔다: 그사이에 잰 것은 지운 것이 아니다. 어느 쪽이 나중에 바뀌었든 같다
  var st1 = [rw('김하나', '01000000001', 'a1', '2026-03-01', 60), rw('김하나', '01000000001', 'a1', '2026-04-01', 61), rw('김하나', '01000000001', 'a1', '2026-05-01', 62), rw('이두리', '01000000002', 'a2', '2026-03-02', 70), rw('이두리', '01000000002', 'a2', '2026-04-02', 71)], new1 = [rw('김하나', '01000000001', 'a1', '2026-12-20', 65), rw('이두리', '01000000002', 'a2', '2026-12-21', 72)], st3 = [rw('최세나', '01000000003', 'c1', '2026-04-10', 55), rw('최세나', '01000000003', 'c1', '2026-11-28', 56), rw('이두리', '01000000002', 'c2', '2026-12-29', 73)];
  eq([[3, 2], [2, 3]].map(function(t){ return ppl([src(t[0], old3(st1.concat(st3))), src(t[1], old3(st1.concat(new1)))]); }), [['김하나/1//4', '이두리/2//4', '최세나/3//2'], ['김하나/1//4', '이두리/2//4', '최세나/3//2']]);
  eq([new1, new1.concat(rw('김하나', '01000000001', 'a1', '2026-12-22', 66))].map(function(l){ return ppl([src(3, old3(st1.concat(st3[2]))), src(2, old3(st1.concat(l)))]); }), [['김하나/1//3', '이두리/2//3'], ['김하나/1//5', '이두리/2//4']], '그사이에 이쪽에서 잰 사람이 없으면, 하나둘은 백업한 뒤에 지운 것이고 여럿이면 저쪽에서 새로 잰 것이다');
  eq(ppl([src(3, old3(day3.concat(late))), src(2, old3([day3[0], gone]))]), ['박이름/9//3'], '백업하기 바로 앞에 잘못 재었다가 백업한 뒤에 지운 것도 쓰지 않는다');
  eq(ppl([src(3, old3(st1.slice(0, 3).concat(st3))), src(2, old3(st1))]), ['김하나/1//3', '이두리/2//3', '최세나/3//2'], '합칠 때 아이디가 겹쳐 들어오지 않은 사람의 것도 백업에서 읽는다');
  var far3 = [0, 1, 2, 3, 4, 5].map(function(i){ return rw('최세나', '01000000003', 'c1', '2026-03-1' + i, 55); }).concat(rw('이두리', '01000000002', 'a2', '2026-03-20', 74)); eq(ppl([src(2, old3(st1.concat(far3))), src(3, old3(st1))]), ['김하나/1//3', '이두리/2//3', '최세나/3//6'], '함께 있는 것이 절반이 안 되면 한 PC 의 것으로 보지 않는다');
  eq(ppl([src(3, old3([st1[1], st1[2], st1[3], st1[4]])), src(2, old3(st1))]), ['김하나/1//3', '이두리/2//2'], '나중 파일이 오래된 것을 치운 것은 지운 것으로 보지 않는다');
  var hand = [rw('김처음', '01000000001', 'a1', '2026-02-10', 62), rw('김처음', '01000000001', 'a1', '2026-03-10', 63)], next = hand.map(function(x){ return rw('이나중', '01000000002', 'a1', x.rec.date, x.rec.w); }).concat(rw('이나중', '01000000002', 'a1', '2026-09-10', 75)), both = sum([src(2, old3(next)), src(1, old3(hand))]);
  eq([ppl([src(2, old3(next)), src(1, old3(hand))]), both.n, both.drop], [['이나중/2//1'], 1, 2], '아이디를 물려준 사람이 잰 것은 지금 사람에게도 옛 사람에게도 보내지 않는다');
  eq(ppl([src(2, old3(hand.map(function(x){ return rw('김처음', '01000000001', 'a1', x.rec.date, x.rec.w); }))), src(1, old3(hand.map(function(x){ return rw('김처움', '01000000001', 'a1', x.rec.date, x.rec.w); })))]), ['김처음/1//2'], '번호가 같으면 이름을 고쳐 적은 것이다');
  srv.f = {}; var reg = new A.Past(Object.assign({}, cfg, {dbRoots:[]}), new A.PtBox(cfg)), ten = []; for (i = 0; i < 10; i++) ten.push(rw('박이름', '', 'k1', '2026-01-' + (10 + i), 60), rw('박이름', '', 'k2', '2026-02-' + (10 + i), 80)); reg.look = async function(){ reg.src = {x:src(1, ten.concat(rw('최세나', '', 'k9', '2026-01-01', 50), rw('최세나', '', 'k9', '2026-01-05', 51)))}; return true; };
  ask('d1', ['n:박이름', 'n:최세나']); await quiet(function(){ return reg.step(Date.now()); }); h = get('-h'); eq(h.people.map(function(x){ return [x.n, x.r.length, x.r[0][0], /^#/.test(x.u)]; }), [['박이름', 1, '2026-01-19', true], ['박이름', 1, '2026-02-19', true], ['최세나', 2, '2026-01-05', true]].sort(function(a, b){ return 0; }), '누구인지 알 수 없는 사람들은 마지막 것 하나씩만 보낸다'); assert.ok(h.people[0].u !== h.people[1].u && !/k1|k2|k9/.test(JSON.stringify(h)));
  ok('번호 없이 따로 등록한 사람과 지운 측정을 가려서 모은다');

  // 13. 켠 바로 뒤, 자료 파일을 아직 읽지 못한 때
  var boot = tmp('ibboot-'), cb = path.join(boot, 'InBody', 'CSV'), fb = path.join(boot, 'InBody/data.mdb'), pb, tb = Date.now(), open0 = fs.openSync, lockd = {}; fs.mkdirSync(cb, {recursive:true}); srv.f = {}; ask('d1', ['n:김하나']);
  fs.openSync = function(f){ if (lockd[f]){ var e = new Error(lockd[f]); e.code = lockd[f]; throw e; } return open0.apply(fs, arguments); };
  function start(){ pb = new A.Past(Object.assign({}, cfg, {watchDir:cb, dbRoots:[]}), new A.PtBox(cfg)); } async function go(sec){ tb += sec * 1000; srv.puts = []; await quiet(function(){ return pb.step(tb); }); return srv.puts; } function touched(ms){ var t = new Date(tb - ms); fs.utimesSync(fb, t, t); }
  put(boot, 'InBody/data.mdb', SPLIT); touched(5000); start(); eq([await go(0), get('').hs, get('').h, await go(10)], [MAIN, {n:0, from:'', to:'', why:'busy'}, undefined, []], '처음 켰는데 쓰는 중이면 그렇다고만 알린다'); eq([await go(60), get('-h').people.length, get('').hs, Object.keys(get('').hw)], [BOTH, 2, HS, ['d1']], '조용해지면 읽어서 올린다');
  touched(5000); ask('d2', ['n:이두리']); start(); eq([await go(1), await go(60), get('-h').people.length, Object.keys(get('').hw)], [[], BOTH, 3, ['d1', 'd2']], '다시 켠 바로 뒤에는 앞서 올린 것을 건드리지 않는다');
  lockd[fb] = 'EBUSY'; ask('d3', ['n:정다섯']); start(); eq([await go(1), await go(3600), await go(3600), get('-h').people.length], [[], [], [], 3], '다른 프로그램이 혼자 쓰는 동안은 몇 시간이라도 그대로 둔다'); delete lockd[fb]; eq([await go(60), get('-h').people.length], [BOTH, 4]);
  lockd[put(boot, 'InBody/설정.mdb', SPLIT)] = 'EBUSY'; ask('d3b', ['n:윤일곱']); start(); await go(1); await go(300); k = Object.keys(get('').hw).indexOf('d3b'); await go(400); eq([k, Object.keys(get('').hw).indexOf('d3b') >= 0], [-1, true], '늘 잠겨 있는 파일이 같은 폴더에 있어도, 측정이 든 자료 파일을 읽었으면 10분을 넘겨 기다리지 않는다'); lockd = {}; fs.unlinkSync(path.join(boot, 'InBody/설정.mdb'));
  var ub = put(boot, 'USB/LookinBody120_Backup/LookinBody.mdb', SPLIT), eb = path.join(boot, 'InBody/설정.mdb'); lockd[fb] = 'EBUSY'; ask('d3c', ['n:강여덟']); start(); pb.cfg.dbFiles = [ub]; eq([await go(1), await go(300), await go(900), await go(3600)], [[], [], [], []], '백업은 읽었어도 인바디 프로그램의 자료 파일이 잠겨 있으면 풀릴 때까지 기다린다'); fs.unlinkSync(ub);
  put(boot, 'InBody/설정.mdb', SPLIT); start(); var look0 = pb.look; pb.look = async function(now){ var c = await look0.call(pb, now); if (pb.src[eb]) pb.src[eb].rows = []; return c; }; eq([await go(1), await go(300), await go(900), await go(3600)], [[], [], [], []], '같은 폴더에서 읽은 것이 측정이 없는 파일뿐이어도 기다린다'); lockd = {}; fs.unlinkSync(eb);
  lockd[put(boot, 'InBody/옛것.mdb', SPLIT)] = 'EPERM'; ask('d4', ['n:최세나']); start(); eq([await go(1), await go(300), get('-h').people.length], [[], [], 4], '열지 못하는 파일이 있으면 조금 기다려 본다'); eq([await go(400), get('-h').people.length], [BOTH, 5], '늘 열리지 않는 파일이 섞여 있어도 10분을 넘겨 기다리지는 않는다'); fs.openSync = open0;
  ok('자료 파일을 다 읽기 전에는 앞서 올린 것을 반쪽으로 바꾸지 않는다');

  // 14. 서버나 드라이브가 답하지 않아도 새로 잰 것은 밀리지 않는다
  var limit = AbortSignal.timeout, asked = [], f0 = globalThis.fetch, box = new A.PtBox(cfg); AbortSignal.timeout = function(ms){ asked.push(ms); return limit.call(AbortSignal, 20); };
  globalThis.fetch = function(u, o){ return new Promise(function(r, no){ o.signal.addEventListener('abort', function(){ no(new Error('그만둠')); }); }); };
  await assert.rejects(box.get(), /그만둠/); await assert.rejects(box.get('-w'), /그만둠/); await assert.rejects(box.put({}), /그만둠/); await assert.rejects(box.put({}, '-h'), /그만둠/); AbortSignal.timeout = limit; assert.ok(asked.length === 4 && asked.every(function(x){ return x >= 15000 && x <= 120000; }), '기다리는 시간: ' + asked);
  srv.f = {}; globalThis.fetch = async function(u, o){ await new Promise(function(r){ setTimeout(r, 15); }); return f0(u, o); }; var two = new A.Past(Object.assign({}, cfg, {dbRoots:[]}), box); two.look = reg.look; two.look = async function(){ two.src = reg.src; return true; }; ask('d1', ['n:최세나']);
  var item = function(k){ return {k:k, who:{name:'최세나', phone:''}, rec:{date:new Date().toISOString().slice(0, 10), time:'10:00', w:50}}; };
  await quiet(function(){ return Promise.all([two.step(Date.now()), box.add([item('aaaaaaaa01')]), new Promise(function(r){ setTimeout(r, 40); }).then(function(){ return box.add([item('aaaaaaaa02')]); })]); }); b = get(''); eq([b.items.map(function(x){ return x.k; }).sort(), !!b.h, b.hs.n], [['aaaaaaaa01', 'aaaaaaaa02'], true, 22], '지난 기록을 알리는 사이에 잰 것이 지워지지 않는다'); globalThis.fetch = f0;
  var rd = fs.promises.readdir, wait0 = globalThis.setTimeout, calls = [], dead = {}, bk = tmp('ibdead-'); put(bk, 'LookinBody120_Backup/LookinBody.mdb', SPLIT); globalThis.setTimeout = function(f, ms){ return wait0(f, ms === 4000 ? 30 : ms); };
  fs.promises.readdir = function(d, o){ calls.push(d); return dead[d] ? new Promise(function(){}) : rd.call(fs.promises, d, o); }; function find(l){ calls = []; return A.findMdb({watchDir:tmp('ibx-'), dbRoots:l}); }
  dead['/없는/가'] = dead['/없는/나'] = 1; eq([(await find(['/없는/가', bk])).length, calls.filter(function(d){ return /없는/.test(d); }).length], [1, 1], '답이 없는 드라이브가 있어도 다음 곳을 찾는다'); eq([(await find(['/없는/가', bk])).length, calls.indexOf('/없는/가')], [1, -1], '답이 없는 곳은 다시 묻지 않는다');
  eq([(await find(['/없는/나', bk])).length, calls], [0, ['/없는/나']], '그런 곳이 둘이면 더 묻지 않는다: 서버에 보내는 일까지 멈춘다'); fs.promises.readdir = rd; globalThis.setTimeout = wait0; A.LATE.clear();
  ok('답이 늦은 서버나 드라이브를 끝없이 기다리지 않는다');

  // 15. 실제로 켜 둔 프로그램에서: PT 앱의 지난 기록을 묻는 답이 오지 않아도 골프 앱과 PT 앱에 새 측정이 올라간다
  var run = tmp('ibrun-'), rc = path.join(run, 'InBody', 'CSV'), outf = path.join(run, 'out.txt'), H9 = '이름,휴대폰,측정일시,체중,골격근량,체지방률\n', stub = path.join(run, 'stub.js'); fs.mkdirSync(rc, {recursive:true}); fs.copyFileSync(SRC, path.join(run, 'inbody-agent.js'));
  fs.writeFileSync(stub, "var fs = require('fs'), J = function(o, s){ return new Response(JSON.stringify(o), {status:s || 200}); };\nglobalThis.fetch = async function(u, o){ u = String(u); var m = o && o.method || 'GET'; if (/golf\\.example/.test(u)){ if (m === 'GET') return J([{id:'m1', name:'김하나', data:{phone:'010-0000-0001'}}]); fs.appendFileSync(process.env.OUT, 'golf '); return new Response(null, {status:201}); } if (/-w\\.json/.test(u)){ fs.appendFileSync(process.env.OUT, 'ask '); return new Promise(function(){}); } if (m === 'PUT'){ fs.appendFileSync(process.env.OUT, 'pt '); return J({}); } return J({}, 404); };\n");
  fs.writeFileSync(path.join(run, 'config.json'), JSON.stringify({watchDir:rc, dbRoots:[], intervalSec:5, SUPABASE_URL:'https://golf.example.test', SUPABASE_ANON_KEY:'k', R2_WORKER_URL:'https://r2.example.test', R2_API_KEY:'K', PT_INBOX:CODE, branch:'시험점'})); fs.writeFileSync(path.join(rc, 'a.csv'), H9 + '김하나,01000000001,2026-12-01 10:00,60,25,20\n'); touchAgo(path.join(rc, 'a.csv')); fs.writeFileSync(outf, '');
  function touchAgo(f){ var t = new Date(Date.now() - 60000); fs.utimesSync(f, t, t); } function said(re, sec){ return new Promise(function(r){ var t0 = Date.now(), iv = setInterval(function(){ if (re.test(fs.readFileSync(outf, 'utf8')) || Date.now() - t0 > sec * 1000){ clearInterval(iv); r(fs.readFileSync(outf, 'utf8')); } }, 100); }); }
  var kid = require('child_process').spawn(process.execPath, ['-r', stub, path.join(run, 'inbody-agent.js')], {cwd:run, stdio:'ignore', env:Object.assign({}, process.env, {OUT:outf})});
  try{ await said(/ask/, 20); fs.writeFileSync(path.join(rc, 'b.csv'), H9 + '김하나,01000000001,2026-12-02 10:00,61,25,20\n'); touchAgo(path.join(rc, 'b.csv')); var tail = await said(/golf.*pt|pt.*golf/, 25); assert.ok(/golf/.test(tail) && /pt/.test(tail) && tail.match(/ask/g).length === 1, '멈춘 서버를 기다리느라 새로 잰 것이 밀렸다: ' + tail); }finally{ kid.kill(); }
  ok('지난 기록의 답이 오지 않아도 새로 잰 것은 두 앱에 제때 올라간다');

  // 16. 기록 파일(로그)에 이름·번호·값이 남지 않는다
  var log = out.join('\n'); assert.ok(/지난 기록 16 건을 PT 앱에 보냄\(사람 2명\)/.test(log), log.slice(0, 600)); assert.ok(!/하나|두리|세나|다섯|남궁|01000/.test(log), '로그에 이름이나 번호가 있다');
  ok('로그에는 몇 건인지만 남는다');
  globalThis.fetch = fetch0;
  console.log('inbody_past: 통과'); process.exit(0);
})().catch(function(e){ console.error('실패 ' + (e && e.stack || e)); process.exit(1); });
