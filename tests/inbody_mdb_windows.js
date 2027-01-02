// 인바디 프로그램의 자료 파일과 같은 종류(Access)의 파일을 진짜 윈도우의 Access 엔진(Jet 4.0)으로 만들어, 우리 프로그램이 읽은 것과 견준다
// GitHub 의 윈도우에서 돈다(.github/workflows/inbody-windows.yml). 이름·번호·값은 모두 지어낸 것이고, 바깥으로 나가는 것은 없다.
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
if (process.platform !== 'win32'){ console.log('윈도우에서만 돕니다.'); process.exit(0); }
var ROOT = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'ibm-'));
var HOME = path.join(ROOT, 'agent'); fs.mkdirSync(HOME); fs.copyFileSync(path.join(__dirname, '../agent/inbody/inbody-agent.js'), path.join(HOME, 'inbody-agent.js'));
var A = require(path.join(HOME, 'inbody-agent.js')), NONE = {ids:{}, seen:{}};
var began = Date.now(), n = 0, bad = 0;
function say(t){ console.log(('   ' + Math.round((Date.now() - began) / 1000)).slice(-4) + '초  ' + t); }
function ok(c, t){ n++; if (!c) bad++; say((c ? '통과  ' : '실패  ') + t); return !!c; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
// 한 묶음이 멈춰도 나머지는 끝까지 본다
async function part(t, f){ say(t); try{ await f(); }catch(e){ ok(false, '멈춤: ' + String(e && e.stderr || e && e.stack || e).slice(0, 600)); } }
async function until(f, sec){ for (var i = 0; i < sec * 5; i++){ if (f()) return true; await sleep(200); } return !!f(); }

// ---------------- Access 엔진을 부르는 작은 32비트 프로그램 ----------------
var CS = [
'using System; using System.IO; using System.Text; using System.Data.OleDb; using System.Globalization; using System.Reflection;',
'class Jet {',
'  static CultureInfo I = CultureInfo.InvariantCulture;',
'  static string F(object v){',
'    if (v == null || v is DBNull) return "\\\\N"; if (v is DateTime) return ((DateTime)v).ToString("yyyyMMddHHmmss", I); if (v is bool) return (bool)v ? "true" : "false";',
'    if (v is string) return "s" + ((string)v).Replace("\\\\", "\\\\\\\\").Replace("\\r", "\\\\r").Replace("\\n", "\\\\n").Replace("\\t", "\\\\t");',
'    if (v is float) return ((float)v).ToString("R", I); if (v is Guid || v is byte[]) return "?"; return Convert.ToDouble(v, I).ToString("R", I);',
'  }',
'  static void Run(OleDbConnection c, string l){ using (OleDbCommand q = new OleDbCommand(l, c)) q.ExecuteNonQuery(); }',
'  static int Main(string[] a){',
'    string p = "Provider=Microsoft.Jet.OLEDB.4.0;Data Source=" + a[1] + ";" + (a.Length > 3 ? a[3] : "");',
'    if (a[0] == "new"){ object k = Activator.CreateInstance(Type.GetTypeFromProgID("ADOX.Catalog", true)), n = k.GetType().InvokeMember("Create", BindingFlags.InvokeMethod, null, k, new object[]{p}); n.GetType().InvokeMember("Close", BindingFlags.InvokeMethod, null, n, null); return 0; }',
'    using (OleDbConnection c = new OleDbConnection(p + "OLE DB Services=-4;")){',
'      c.Open();',
'      if (a[0] == "sql") foreach (string l in File.ReadAllLines(a[2], Encoding.UTF8)){ if (l.Trim() != "") try { Run(c, l); } catch (OleDbException e) { Console.Error.WriteLine("SQL " + e.Message + " << " + l.Substring(0, Math.Min(160, l.Length))); return 3; } }',
'      if (a[0] == "dump") foreach (string t in a[2].Split(\',\')) using (OleDbCommand q = new OleDbCommand("SELECT * FROM [" + t + "]", c)) using (OleDbDataReader r = q.ExecuteReader()) using (StreamWriter w = new StreamWriter(a[1] + "." + t + ".txt", false, new UTF8Encoding(false))){',
'        string[] x = new string[r.FieldCount]; for (int i = 0; i < x.Length; i++) x[i] = r.GetName(i); w.Write(string.Join("\\t", x) + "\\n");',
'        while (r.Read()){ for (int i = 0; i < x.Length; i++) x[i] = F(r.GetValue(i)); w.Write(string.Join("\\t", x) + "\\n"); }',
'      }',
'      if (a[0] == "hold"){ string l; StreamReader s = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8); Console.WriteLine("open"); while ((l = s.ReadLine()) != null && l != ""){ Run(c, l); Console.WriteLine("done"); } }',
'    }',
'    return 0;',
'  }',
'}'].join('\r\n');
var EXE = path.join(ROOT, 'jet.exe');
function build(){
  fs.writeFileSync(path.join(ROOT, 'jet.cs'), '\uFEFF' + CS);
  cp.execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'), ['/nologo', '/platform:x86', '/r:System.Data.dll', '/out:' + EXE, path.join(ROOT, 'jet.cs')], {encoding:'utf8'});
}
function jet(how, db, arg, opt){ return cp.execFileSync(EXE, [how, db, arg || '', opt || ''], {encoding:'utf8', stdio:['ignore', 'pipe', 'pipe']}); }
function make(name, sql, opt, engine){
  var f = path.join(ROOT, name), q = f + '.sql'; fs.mkdirSync(path.dirname(f), {recursive:true});
  jet('new', f, '', (opt || '') + 'Jet OLEDB:Engine Type=' + (engine || 5) + ';');
  if (sql){ fs.writeFileSync(q, sql.join('\r\n'), 'utf8'); jet('sql', f, q, String(opt || '').replace(/Jet OLEDB:Encrypt Database=True;/, '')); fs.unlinkSync(q); }
  return f;
}
function hold(db, opt){                                             // 인바디 프로그램이 켜져 있는 것과 같게: 열어 둔 채로 쓴다
  var c = cp.spawn(EXE, ['hold', db, '', opt || ''], {stdio:['pipe', 'pipe', 'inherit']}), out = ''; c.stdout.on('data', function(b){ out += b; });
  function seen(w, k){ return until(function(){ return out.split(w).length - 1 >= k; }, 30); } var k = 0;
  return {ready:seen('open', 1), run:async function(l){ c.stdin.write(l + '\n'); if (!await seen('done', ++k)) throw new Error('쓰지 못함'); }, close:function(){ return new Promise(function(r){ c.on('exit', r); c.stdin.end('\n'); }); }};
}

// ---------------- 견주기: 엔진이 읽은 것과 우리가 읽은 것 ----------------
function near(a, b){ return a === b || (a !== '\\N' && b !== '\\N' && /^-?[\d.]/.test(a) && /^-?[\d.]/.test(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a))); }
function mine(v){ return v == null ? '\\N' : typeof v === 'boolean' ? String(v) : typeof v === 'number' ? String(v) : 's' + v.replace(/\\/g, '\\\\').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t'); }
function same(f, tab, opt){
  jet('dump', f, tab, opt);
  var l = fs.readFileSync(f + '.' + tab + '.txt', 'utf8').split('\n').slice(0, -1).map(function(x){ return x.split('\t'); }), head = l.shift(), db = new A.Mdb(f), got = [], why = '';
  try{
    var t = db.tables.filter(function(x){ return x.name === tab; })[0]; if (!t) return '표가 없음';
    var is = head.filter(function(c){ return !t.cols.some(function(x){ return x.name === c; }); }); if (is.length) return '칸이 없음 ' + is;
    db.rows(t, head, function(v){ got.push(v.map(function(x, i){ var c = t.cols.filter(function(y){ return y.name === head[i]; })[0]; return c.type === 8 && x ? x : mine(x); })); });
  }finally{ db.close(); }
  if (got.length !== l.length) return '줄 수 ' + got.length + ' (엔진 ' + l.length + ')';
  // 읽는 차례가 다를 수 있다: 첫 칸과 둘째 칸으로 짝을 짓는다
  var by = {}; l.forEach(function(r){ (by[r[0] + '|' + r[1]] = by[r[0] + '|' + r[1]] || []).push(r); });
  got.some(function(r, i){ var p = (by[r[0] + '|' + r[1]] || []).shift(); if (!p) return !!(why = i + '번째 줄의 짝이 없음'); return r.some(function(x, c){ if (p[c] !== '?' && !near(x, p[c])) why = i + '번째 줄 ' + head[c] + ' 칸이 다름(' + String(x).slice(0, 20) + ' · ' + String(p[c]).slice(0, 20) + ')'; return !!why; }); });
  return why;
}
function read(f){ var d = new A.Mdb(f); try{ return A.dbRows(d, NONE); }finally{ d.close(); } }

// ---------------- 지어낸 자료 ----------------
var FAM = '김이박최정강조윤장임', GIV = ['하나', '두리', '세나', '네온', '다섯', '여섯', '일곱', '여덟', '가온', '나래', '다온', '라온'];
function nameOf(i){ return FAM[i % 10] + GIV[i % 12]; }
function telOf(i){ return '0100' + String(1000000 + i); }
var WHO = ['CREATE TABLE USER_INFO (USER_ID TEXT(20), USER_NAME TEXT(50), USER_HEIGHT DOUBLE, TEL_HP TEXT(30), REG_DATE DATETIME, REMARK MEMO)', 'CREATE TABLE SEQ1 (NO1 LONG)'];
function people(from, to){ for (var l = [], i = from; i < to; i++) l.push("INSERT INTO USER_INFO VALUES ('U" + i + "', '" + nameOf(i) + "', " + (155 + i % 30) + ", '" + telOf(i) + "', #2020-01-01 09:" + ('0' + i % 60).slice(-2) + ":00#, " + (i % 7 ? 'NULL' : "'" + '긴 메모 '.repeat(i % 5 ? 30 : 900) + "'") + ')'); return l; }
function times(z){ for (var l = [], i = 0; i < z; i++) l.push('INSERT INTO SEQ1 VALUES (' + i + ')'); return l; }
// 사람마다 31일에 한 번씩. 체중·체지방률은 번호에서 나오고, 나머지는 거기서 셈한다
var W = 'Round(50 + Val(Mid(u.USER_ID, 2)) Mod 40 + (k.NO1 Mod 4) * 0.7, 1)', PF = 'Round(18 + Val(Mid(u.USER_ID, 2)) Mod 12 - k.NO1 * 0.1, 1)', AT = "Format(DateAdd('n', Val(Mid(u.USER_ID, 2)), DateAdd('d', 31 * k.NO1, #2020-01-01 06:00:00#)), 'yyyymmddhhnnss')";
var BODY = [
  'CREATE TABLE BCA (USER_ID TEXT(20), DATETIMES TEXT(14), OLD1 TEXT(10), WT DOUBLE, BFM DECIMAL(8,2))',
  'CREATE TABLE MFA (USER_ID TEXT(20), DATETIMES TEXT(14), SMM REAL, PBF DOUBLE, BMI DOUBLE)',
  'CREATE TABLE WC (USER_ID TEXT(20), DATETIMES TEXT(14), BMR LONG, VFL BYTE, FS SMALLINT)',
  'INSERT INTO BCA (USER_ID, DATETIMES, OLD1, WT, BFM) SELECT u.USER_ID, ' + AT + ", 'x', " + W + ', Round(' + W + ' * ' + PF + ' / 100, 2) FROM USER_INFO AS u, SEQ1 AS k',
  'INSERT INTO MFA (USER_ID, DATETIMES, SMM, PBF, BMI) SELECT u.USER_ID, ' + AT + ', Round(' + W + ' * (1 - ' + PF + ' / 100) * 0.55, 1), ' + PF + ', Round(' + W + ' / (u.USER_HEIGHT * u.USER_HEIGHT / 10000), 1) FROM USER_INFO AS u, SEQ1 AS k',
  'INSERT INTO WC (USER_ID, DATETIMES, BMR, VFL, FS) SELECT u.USER_ID, ' + AT + ', 1200 + k.NO1, 5, 70 FROM USER_INFO AS u, SEQ1 AS k'];

(async function(){
  build(); say('Access 엔진을 부르는 프로그램을 만듦');
  var f = '', w, r;

  await part('가. 표가 여럿으로 나뉜 자료: 엔진이 읽은 것과 한 칸씩 견줌', async function(){
  // 프로그램이 새 판으로 바뀌며 칸을 더하고 뺀 것, 길어져 다른 쪽으로 옮긴 줄, 지운 줄까지
  f = make('LookinBody120/Database/LookinBody.mdb', WHO.concat(people(0, 40), times(12), BODY, ['ALTER TABLE BCA DROP COLUMN OLD1', 'ALTER TABLE BCA ADD COLUMN ETC TEXT(200)', "UPDATE BCA SET ETC = '" + '늘린 글 '.repeat(30) + "' WHERE USER_ID IN ('U3', 'U14', 'U25')", "UPDATE USER_INFO SET REMARK = '" + '더 긴 메모 '.repeat(500) + "' WHERE USER_ID IN ('U2', 'U9')",
    "DELETE FROM BCA WHERE USER_ID = 'U5'", "DELETE FROM MFA WHERE USER_ID = 'U5'", "DELETE FROM WC WHERE USER_ID = 'U5'", 'ALTER TABLE USER_INFO ADD COLUMN MAIL TEXT(50)', "INSERT INTO USER_INFO (USER_ID, USER_NAME, USER_HEIGHT, TEL_HP, MAIL) VALUES ('U40', '남궁솔', 170.5, '010-0000-0040', 'a@example.test')"]));
  ['USER_INFO', 'BCA', 'MFA', 'WC'].forEach(function(t){ w = same(f, t); ok(!w, t + ' 표가 같음' + (w ? ': ' + w : '')); });
  r = read(f); ok(r.why === '' && r.rows.length === 39 * 12, '측정 ' + r.rows.length + '건을 사람과 이어 읽음 ' + r.why);
  var x = r.rows.filter(function(y){ return y.who.phone === telOf(7); }); ok(x.length === 12 && x.every(function(y){ return y.who.name === nameOf(7); }) && !r.rows.some(function(y){ return y.who.phone === telOf(5); }), '한 사람의 것이 모두 있고, 지운 측정은 없음');
  });

  await part('나. 한 표에 다 있는 자료: 여러 가지 칸', async function(){
  var g = make('one.mdb', WHO.concat(people(0, 15), times(9), ['CREATE TABLE 측정기록 (순번 COUNTER, 측정일시 DATETIME, 이름 TEXT(50), 휴대폰 TEXT(30), 체중 REAL, 체지방량 CURRENCY, 체지방률 DECIMAL(6,2), 골격근량 DOUBLE, 기초대사량 SMALLINT, 내장지방 BYTE, 표시 BIT, 메모 MEMO, 열쇠 GUID)',
    'INSERT INTO 측정기록 (측정일시, 이름, 휴대폰, 체중, 체지방량, 체지방률, 골격근량, 기초대사량, 내장지방, 표시, 메모) SELECT DateAdd(\'n\', Val(Mid(u.USER_ID, 2)), DateAdd(\'d\', 31 * k.NO1, #2020-01-01 06:00:00#)), u.USER_NAME, u.TEL_HP, ' + W + ', Round(' + W + ' * ' + PF + ' / 100, 2), ' + PF + ', Round(' + W + ' * (1 - ' + PF + ' / 100) * 0.55, 1), 1200 + k.NO1, 5, (k.NO1 Mod 2) = 1, u.REMARK FROM USER_INFO AS u, SEQ1 AS k']));
  w = same(g, '측정기록'); ok(!w, '칸마다 같음(날짜, 실수, 통화, 십진수, 참·거짓, 긴 글)' + (w ? ': ' + w : ''));
  r = read(g); ok(r.why === '' && r.rows.length === 135, '측정 ' + r.rows.length + '건을 읽음 ' + r.why);
  });

  await part('다. 잠근 모양', async function(){
  var small = WHO.concat(people(0, 12), times(6), BODY);
  var e = make('enc.mdb', small, 'Jet OLEDB:Encrypt Database=True;'); ok(fs.readFileSync(e).indexOf(Buffer.from('USER_HEIGHT', 'utf16le')) < 0, '엔진이 인코딩한 파일에는 칸 이름이 그대로 보이지 않음');
  w = ['USER_INFO', 'BCA', 'MFA', 'WC'].map(function(t){ return same(e, t); }).join(''); r = read(e); ok(!w && r.rows.length === 72, '인코딩한 파일도 같음, 측정 ' + r.rows.length + '건 ' + w);
  var pw = 'Jet OLEDB:Database Password=test1234;', s = make('pw.mdb', small, pw); w = ['USER_INFO', 'BCA'].map(function(t){ return same(s, t, pw); }).join(''); r = read(s); ok(!w && r.rows.length === 72, '암호를 건 파일, 측정 ' + r.rows.length + '건 ' + w);
  var o = make('old.mdb', null, '', 4); w = ''; try{ read(o); }catch(er){ w = er.message; } ok(/97/.test(w), 'Access 97 모양은 읽지 못한다고 알림: ' + w);
  });

  await part('라. 큰 자료', async function(){
  var b = make('big.mdb', WHO.concat(people(0, 1200), times(40), BODY)), at = Date.now(); r = read(b); at = Date.now() - at;
  ok(r.rows.length === 48000 && r.why === '', '1,200명 48,000건(' + Math.round(fs.statSync(b).size / 1048576) + 'MB)을 ' + at + 'ms 에 읽음'); ok(at < 20000, '오래 걸리지 않음');
  w = same(b, 'MFA'); ok(!w, '큰 표도 한 칸씩 같음' + (w ? ': ' + w : ''));
  });

  await part('마. 인바디 프로그램이 켜져 있는 PC: 자료를 열어 둔 채로, 그 사이에 새로 잰 것까지', async function(){
  var csv = path.join(ROOT, 'LookinBody120', 'EMR', 'CSV'); fs.mkdirSync(csv, {recursive:true});
  var files = {}, puts = [], srv = http.createServer(function(q, a){ var p = q.url.split('?')[0], l = []; q.on('data', function(d){ l.push(d); }); q.on('end', function(){ if (q.method === 'PUT'){ files[p] = Buffer.concat(l).toString(); puts.push(p); a.end('{}'); } else if (files[p]) a.end(files[p]); else { a.statusCode = 404; a.end('{}'); } }); });
  await new Promise(function(z){ srv.listen(0, '127.0.0.1', z); });
  // 프로그램은 https 주소로만 보낸다: 지어낸 주소로 보내는 것을 이 컴퓨터의 서버가 받게 이어 준다(프로그램 글은 그대로 두고 켤 때 함께 읽힌다)
  var pre = path.join(ROOT, 'pre.js'); fs.writeFileSync(pre, 'var f = globalThis.fetch; globalThis.fetch = function(u, o){ return f(String(u).replace("https://ib.test", "http://127.0.0.1:' + srv.address().port + '"), o); };'); require(pre);
  var code = A.newPtCode(), pc = A.parsePtCode(code), cfg = {R2_WORKER_URL:'https://ib.test', R2_API_KEY:'x', PT_INBOX:code, branch:'시험점', watchDir:csv, intervalSec:5, dbRoots:[]};
  fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify(cfg)); globalThis.APP_CONFIG = cfg;
  var want = [A.mark('p:' + telOf(7)), A.mark('n:' + nameOf(8))]; files['/pti/' + pc.id + '-w.json'] = JSON.stringify(A.ptSeal(pc, {v:1, dev:{d1:{at:Date.now(), s:'s1', m:want}}}, '-w'));
  function list(){ var v = files['/pti/' + pc.id + '-h.json']; return v ? A.ptOpen(pc, JSON.parse(v), '-h').people : []; }
  function box(){ var v = files['/pti/' + pc.id + '.json']; return v ? A.ptOpen(pc, JSON.parse(v)) : {}; }
  var t0 = new Date(Date.now() - 3600000), h = hold(f); ok(await h.ready, '자료 파일을 열어 둠'); fs.utimesSync(f, t0, t0);
  var chk = cp.execFileSync(process.execPath, ['-r', pre, path.join(HOME, 'inbody-agent.js'), '--check'], {encoding:'utf8'}); ok(/지난 기록: 468건 \(2020-01 ~ 2020-12\)/.test(chk) && !/주의.*자료/.test(chk), '설치 창에 지난 기록의 수가 나옴: ' + (/지난 기록[^\r\n]*/.exec(chk) || ['없음'])[0]);
  var run = cp.spawn(process.execPath, ['-r', pre, path.join(HOME, 'inbody-agent.js')], {cwd:HOME, stdio:'ignore'});
  ok(await until(function(){ return list().length; }, 40), '켜진 프로그램이 1분 안에 지난 기록을 올림'); run.kill(); await sleep(500);
  var l = list(), q7 = l.filter(function(y){ return y.p === telOf(7); })[0] || {r:[]}; ok(q7.n === nameOf(7) && q7.r.length === 12 && l.every(function(y){ return y.p === telOf(7) || y.n === nameOf(8); }) && box().hs.n === 468 && !box().hs.why, '폰에 등록된 회원의 것만(' + l.length + '명) 올라감');

  var past = new A.Past(cfg, new A.PtBox(cfg)), log0 = console.log; async function step(now){ console.log = function(){}; try{ await past.step(now); }finally{ console.log = log0; } }
  await step(Date.now()); ok(past.sum && past.sum.n === 468, '다시 켜도 같은 수: ' + (past.sum && past.sum.n));
  var sig = fs.statSync(f).mtimeMs; await h.run("INSERT INTO BCA (USER_ID, DATETIMES, WT, BFM) VALUES ('U7', '20270102093000', 57.3, 12.03)"); await h.run("INSERT INTO MFA VALUES ('U7', '20270102093000', 24.9, 21, 21.8)"); await h.run("INSERT INTO WC VALUES ('U7', '20270102093000', 1300, 5, 77)");
  ok(await until(function(){ return fs.statSync(f).mtimeMs !== sig; }, 20), '열어 둔 채로 써도 파일이 바뀐 것을 앎'); await sleep(6000);
  await step(Date.now() + 11 * 60000); q7 = list().filter(function(y){ return y.p === telOf(7); })[0]; ok(q7.r.length === 13 && JSON.stringify(q7.r[0].slice(0, 4)) === '["2027-01-02","09:30",57.3,24.9]' && past.sum.n === 469, '새로 잰 것이 올라감(' + past.sum.n + '건): ' + JSON.stringify(q7.r[0]));
  await h.close();

  var x1 = hold(f, 'Mode=Share Exclusive;'); ok(await x1.ready, '혼자 쓰도록 열어 둠'); var p2 = new A.Past(cfg, null); await p2.look(Date.now() + 60000); ok(p2.why() === 'busy' && p2.soon === true, '읽지 못하면 쓰는 중이라고 하고 1분 뒤에 다시 봄: ' + p2.why());
  await step(Date.now() + 25 * 60000); ok(past.sum.n === 469 && list().length, '앞서 올린 것은 그대로 둠');
  await x1.close(); await p2.look(Date.now() + 120000); ok(p2.why() === '' && p2.all().n === 469, '닫으면 다시 읽음: ' + p2.all().n + '건');
  srv.close(); });

  console.log(bad ? '\n' + n + '개 가운데 실패 ' + bad + '개' : '\n' + n + '개 모두 통과');
  process.exit(bad ? 1 : 0);
})().catch(function(e){ console.log('시험이 멈춤:', e && e.stack || e, String(e && e.stderr || '').slice(0, 600)); process.exit(1); });
