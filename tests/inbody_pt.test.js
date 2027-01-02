// 인바디 자동 업로드 → PT 앱 받은편지함 시험 — node tests/inbody_pt.test.js
// 프로그램 파일을 임시 폴더에 복사해 그 폴더에서 돌린다(설정·상태·로그 파일이 저장소에 생기지 않게).
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
var SRC = path.join(__dirname, '../agent/inbody/inbody-agent.js');
var HEAD = require('./fixtures_lb120_header.js');

function freshAgent(files){
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibpt-'));
  fs.copyFileSync(SRC, path.join(dir, 'inbody-agent.js'));
  Object.keys(files || {}).forEach(function(n){ fs.writeFileSync(path.join(dir, n), files[n]); });
  return {dir:dir, A:require(path.join(dir, 'inbody-agent.js'))};
}
var cols = HEAD.replace(/,$/, '').split('","').map(function(c){ return c.replace(/"/g, ''); });
function row(v){ return cols.map(function(c){ return JSON.stringify(c in v ? String(v[c]) : '-'); }).join(',') + ','; }
function csv(rows){ return HEAD + '\r\n' + rows.map(row).join('\r\n') + '\r\n'; }
function meas(name, phone, when, w){ return {'1. Name':name, '7. Mobile Number':phone, '14. Test Date / Time':when, '15. Weight':w, '33. SMM (Skeletal Muscle Mass)':'30.0', '39. PBF (Percent Body Fat)':'20.0'}; }
function ymd(d){ return d.toISOString().slice(0, 10).replace(/-/g, ''); }
var today = ymd(new Date(Date.now() + 9 * 3600000));

// 저장 서버 흉내: pti/ 만 받는다
function fakeServer(){
  var srv = {store:{}, puts:0, gets:0, fail:''};
  global.fetch = async function(u, init){
    u = String(u); init = init || {};
    var m = /^https:\/\/r2\.example\.test\/(pti\/[A-Za-z0-9_-]+\.json)(\?.*)?$/.exec(u);
    if (!m) throw new Error('예상 밖 요청: ' + u);
    var key = m[1];
    if ((init.method || 'GET') === 'GET'){
      srv.gets++;
      if (srv.fail === 'get') return new Response('x', {status:500});
      return srv.store[key] ? new Response(srv.store[key], {status:200}) : new Response('{}', {status:404});
    }
    if (init.method === 'PUT'){
      srv.puts++;
      if (init.headers['X-API-Key'] !== 'K') return new Response('no', {status:401});
      if (srv.fail === 'put') return new Response('bad', {status:400});
      srv.store[key] = init.body; return new Response('{}', {status:200});
    }
    throw new Error('예상 밖 방식');
  };
  return srv;
}

(async function(){
  // 1. 코드 모양과 암호화
  var t = freshAgent(), A = t.A;
  var code = A.newPtCode(), pc = A.parsePtCode(code);
  assert.ok(/^NGIB1\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}$/.test(code), '코드 모양: ' + code);
  assert.strictEqual(pc.key.length, 32);
  assert.strictEqual(A.parsePtCode('NGIB1.abc'), null);
  var obj = {v:1, branch:'피티샵', items:[{k:'a', who:{name:'가', phone:'01000000000'}, rec:{date:'2026-12-18', w:70}}]};
  var box = A.ptSeal(pc, obj);
  assert.ok(JSON.stringify(box).indexOf('01000000000') < 0 && JSON.stringify(box).indexOf('피티샵') < 0, '상자에 평문 없음');
  assert.deepStrictEqual(A.ptOpen(pc, box), obj);
  var pc2 = A.parsePtCode(A.newPtCode());
  assert.throws(function(){ A.ptOpen(pc2, box); }, /풀지 못함/);
  assert.throws(function(){ A.ptOpen({id:'x'.repeat(24), key:pc.key}, box); }, /풀지 못함/, '다른 상자 이름(AAD)으로는 안 풀림');

  // 2. 브라우저(WebCrypto)로 풀리는지 — PT 앱과 같은 방식
  var wc = globalThis.crypto.subtle;
  var b64 = function(s){ return Buffer.from(s, 'base64url'); };
  var k = await wc.importKey('raw', pc.key, {name:'AES-GCM'}, false, ['decrypt']);
  var plain = await wc.decrypt({name:'AES-GCM', iv:b64(box.iv), additionalData:Buffer.from('NGIB1:' + pc.id), tagLength:128}, k, b64(box.ct));
  assert.deepStrictEqual(JSON.parse(Buffer.from(plain).toString('utf8')), obj, 'WebCrypto 로 풀림');

  // 3. 설정: config.json + config.pt.json 겹치기, "new" 면 코드 만들어 config.pt.json 에 적기
  t = freshAgent({'config.json':JSON.stringify({SUPABASE_URL:'https://x.supabase.co', SUPABASE_ANON_KEY:'anon', watchDir:'C:\\a', branch:'골프'}),
                  'config.pt.json':'\ufeff' + JSON.stringify({PT_INBOX:'new', R2_WORKER_URL:'https://r2.example.test', R2_API_KEY:'K', branch:'피티앤골프'})});
  A = t.A;
  var cfg = A.loadConfig();
  assert.strictEqual(cfg.SUPABASE_URL, 'https://x.supabase.co', '골프 설정 유지');
  assert.strictEqual(cfg.branch, '피티앤골프', 'PT 설정이 위에 겹침');
  assert.strictEqual(cfg._ptFile, 'config.pt.json');
  A.ensurePtCode(cfg);
  assert.ok(A.parsePtCode(cfg.PT_INBOX), '코드 생성');
  var saved = JSON.parse(fs.readFileSync(path.join(t.dir, 'config.pt.json'), 'utf8'));
  assert.strictEqual(saved.PT_INBOX, cfg.PT_INBOX, 'config.pt.json 에 적음');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(t.dir, 'config.json'), 'utf8')).PT_INBOX, undefined, 'config.json 은 그대로');
  assert.ok(fs.readFileSync(path.join(t.dir, 'PT앱_인바디_연결코드.txt'), 'utf8').indexOf(cfg.PT_INBOX) >= 0, '안내 파일에 코드');
  A.ensurePtCode(cfg);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(t.dir, 'config.pt.json'), 'utf8')).PT_INBOX, saved.PT_INBOX, '두 번째 실행에 코드가 바뀌지 않음');
  // config.pt.json 만 있어도(피티샵) 읽힘
  t = freshAgent({'config.pt.json':JSON.stringify({PT_INBOX:'new', R2_WORKER_URL:'https://r2.example.test', R2_API_KEY:'K', branch:'피티샵'})});
  assert.strictEqual(t.A.loadConfig().branch, '피티샵');

  // 4. PT 만 쓰는 지점(피티샵): 감시 → 받은편지함
  var srv = fakeServer();
  t = freshAgent(); A = t.A;
  var watch = fs.mkdtempSync(path.join(os.tmpdir(), 'ibcsv-'));
  var code1 = A.newPtCode();
  cfg = {PT_INBOX:code1, R2_WORKER_URL:'https://r2.example.test/', R2_API_KEY:'K', branch:'피티샵', watchDir:watch, columns:{}};
  var ptb = new A.PtBox(cfg);
  assert.ok(ptb.ok());
  var f1 = path.join(watch, 'a.csv');
  fs.writeFileSync(f1, csv([meas('김옛날', '01011112222', today + '080000', '70.0')]));
  var old = new Date(Date.now() - 10000); fs.utimesSync(f1, old, old);
  var st = {files:{}, rows:{}};
  await A.tick(cfg, {golf:null, pt:ptb}, st, true);
  assert.strictEqual(srv.puts, 0, '처음 켤 때 있던 측정은 보내지 않음');
  fs.writeFileSync(f1, csv([meas('김옛날', '01011112222', today + '080000', '70.0'), meas('이새로', '010-3333-4444', today + '093000', '61.5')]));
  old = new Date(Date.now() - 9000); fs.utimesSync(f1, old, old);
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  assert.strictEqual(srv.puts, 1, '새 측정 → 한 번 씀');
  var opened = A.ptOpen(A.parsePtCode(code1), JSON.parse(srv.store['pti/' + A.parsePtCode(code1).id + '.json']));
  assert.strictEqual(opened.branch, '피티샵');
  assert.strictEqual(opened.items.length, 1, '새 측정만');
  assert.strictEqual(opened.items[0].who.name, '이새로');
  assert.strictEqual(opened.items[0].rec.w, 61.5);
  assert.ok(/^[0-9a-f]{16}$/.test(opened.items[0].k));
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  assert.strictEqual(srv.puts, 1, '바뀐 것 없으면 다시 쓰지 않음');

  // 읽기 실패 → 쓰지 않음(남의 기록을 덮지 않게), 다음 차례에 다시
  fs.writeFileSync(f1, csv([meas('이새로', '010-3333-4444', today + '093000', '61.5'), meas('박셋째', '01055556666', today + '100000', '80.2')]));
  old = new Date(Date.now() - 8000); fs.utimesSync(f1, old, old);
  srv.fail = 'get';
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  assert.strictEqual(srv.puts, 1, '읽기 실패 때 쓰지 않음');
  srv.fail = '';
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  opened = A.ptOpen(A.parsePtCode(code1), JSON.parse(srv.store['pti/' + A.parsePtCode(code1).id + '.json']));
  assert.strictEqual(opened.items.length, 2, '다음 차례에 더해짐(앞 측정 유지)');
  // 쓰기 실패(옛 워커 400) → 다시 시도 대상으로 남음
  fs.writeFileSync(f1, csv([meas('최넷째', '01077778888', today + '110000', '55.0')]));
  old = new Date(Date.now() - 7000); fs.utimesSync(f1, old, old);
  srv.fail = 'put';
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  var s1 = fs.statSync(f1), newSig = s1.size + ':' + Math.floor(s1.mtimeMs);
  assert.notStrictEqual(st.files[f1], newSig, '쓰기 실패면 파일을 끝난 것으로 적지 않음');
  srv.fail = '';
  await A.tick(cfg, {golf:null, pt:ptb}, st, false);
  opened = A.ptOpen(A.parsePtCode(code1), JSON.parse(srv.store['pti/' + A.parsePtCode(code1).id + '.json']));
  assert.strictEqual(opened.items.length, 3, '쓰기 실패 뒤 다시 보냄');
  assert.strictEqual(st.files[f1], newSig, '성공하면 끝난 것으로 적음');

  // 5. 옛 호출 방식 tick(cfg, sv, st, firstRun) 그대로 — 골프만
  var calls = [];
  var golf = {fake:true};
  t = freshAgent(); A = t.A;
  // upload 는 Server 메서드를 부르므로, 골프 서버 흉내로 Supabase 요청을 막는다
  global.fetch = async function(u){ calls.push(String(u)); throw new Error('골프 서버 흉내 없음'); };
  var w2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ibcsv-'));
  var f2 = path.join(w2, 'b.csv'); fs.writeFileSync(f2, csv([meas('정골프', '01099990000', today + '120000', '77.0')]));
  old = new Date(Date.now() - 6000); fs.utimesSync(f2, old, old);
  var st2 = {files:{}, rows:{}};
  var sv = new A.Server({SUPABASE_URL:'https://x.supabase.co', SUPABASE_ANON_KEY:'anon'});
  await A.tick({watchDir:w2, columns:{}}, sv, st2, false);
  assert.ok(calls.length >= 1 && calls[0].indexOf('https://x.supabase.co') === 0, '옛 호출도 골프 서버로 감');
  assert.ok(calls.every(function(u){ return u.indexOf('/pti/') < 0; }), '옛 호출은 PT 받은편지함을 건드리지 않음');
  assert.strictEqual(st2.files[f2], undefined, '실패하면 다음 차례에 다시');

  // 설치 창에 보이는 확인 몇 줄: 창을 사진으로 보낼 수 있으니 이름·번호·측정값은 나오지 않는다
  t = freshAgent(); A = t.A;
  var wc2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ibck-'));
  cfg = {SUPABASE_URL:'https://x.supabase.co', SUPABASE_ANON_KEY:'anon', PT_INBOX:A.newPtCode(), R2_WORKER_URL:'https://r2.example.test', branch:'피티앤골프', watchDir:wc2, columns:{}};
  var told = function(c){ return A.checkup(c).join('\n'); };
  assert.ok(told(cfg).indexOf('지점: 피티앤골프\n보내는 앱: 피티앤골프 앱, PT 수업일지 앱\n인바디 폴더: ' + wc2 + '\n[주의] 아직 측정 파일이 없습니다.') === 0, told(cfg));
  fs.writeFileSync(path.join(wc2, 'a.csv'), csv([meas('가나다', '010-1234-5678', today + '093000', '71.3')]));
  assert.ok(/\n측정 파일: 1개, 가장 최근 \d{4}-\d\d-\d\d \d\d:\d\d\n가장 최근 파일: 읽었습니다\.$/.test(told(cfg)), told(cfg));
  assert.ok(!/가나다|1234|5678|71\.3|NGIB1/.test(told(cfg)), '이름·번호·측정값·연결 코드는 보이지 않음');
  var old = new Date(Date.now() - 3600000); fs.utimesSync(path.join(wc2, 'a.csv'), old, old);
  fs.writeFileSync(path.join(wc2, 'b.csv'), csv([meas('가나다', '-', today + '103000', '71.3')]));
  assert.ok(/측정 파일: 2개[^]*\[주의\] 가장 최근 측정에 휴대폰 번호가 없습니다\./.test(told(cfg)), told(cfg));
  fs.unlinkSync(path.join(wc2, 'b.csv')); fs.writeFileSync(path.join(wc2, 'c.csv'), '이름,전화,키\r\n가나다,01012345678,170\r\n');
  assert.ok(/\[주의\] 가장 최근 파일을 읽지 못했습니다\.\n칸 이름: 이름 \| 전화 \| 키$/.test(told(cfg)), told(cfg));
  fs.writeFileSync(path.join(wc2, 'c.csv'), '가나다,01012345678,170\r\n');
  assert.ok(/\n첫 줄에 칸 이름이 없습니다\.$/.test(told(cfg)) && !/가나다|0101234/.test(told(cfg)), '칸 이름이 없는 파일은 첫 줄(회원 측정)을 보이지 않음');
  assert.ok(/보내는 앱: PT 수업일지 앱\n[^]*\[주의\] 이 폴더가 없습니다\./.test(told({PT_INBOX:cfg.PT_INBOX, R2_WORKER_URL:cfg.R2_WORKER_URL, branch:'피티샵', watchDir:path.join(wc2, 'none')})), 'PT 만 쓰는 지점, 없는 폴더');
  assert.ok(/보내는 앱: 없음\n\[주의\] 보낼 앱이 정해지지 않았습니다\./.test(told({watchDir:wc2})), '보낼 앱이 없음');

  // 진짜로 켜 보기: 켜졌다는 표시, 코드 파일 다시 만들기, 중지 요청은 2초마다 봄
  var cp = require('child_process'), run = function(d, a){ return cp.spawnSync(process.execPath, [path.join(d, 'inbody-agent.js')].concat(a), {encoding:'utf8'}); };
  t = freshAgent({'config.json':JSON.stringify({PT_INBOX:'new', R2_WORKER_URL:'https://127.0.0.1:9', branch:'피티샵', watchDir:path.join(wc2, 'none')})});
  assert.strictEqual(run(t.dir, ['--code']).status, 1, '아직 코드가 없으면 메모장을 열지 않게 실패로 답함');
  assert.ok(!fs.existsSync(path.join(t.dir, 'agent.on')) && !fs.existsSync(path.join(t.dir, 'state.json')) && /지점: 피티샵/.test(run(t.dir, ['--check']).stdout), '확인만 할 때는 켜지지 않음');
  var kid = cp.spawn(process.execPath, [path.join(t.dir, 'inbody-agent.js')], {stdio:'ignore'}), gone = new Promise(function(r){ kid.on('exit', r); });
  for (var z = 0; z < 100 && !fs.existsSync(path.join(t.dir, 'agent.on')); z++) await new Promise(function(r){ setTimeout(r, 50); });
  var note = path.join(t.dir, 'PT앱_인바디_연결코드.txt'), made = fs.readFileSync(note, 'utf8');
  assert.ok(fs.existsSync(path.join(t.dir, 'agent.on')) && /^NGIB1\./m.test(made), '켜졌다는 표시가 생길 때는 코드 파일도 있음');
  fs.unlinkSync(note); assert.strictEqual(run(t.dir, ['--code']).status, 0); assert.strictEqual(fs.readFileSync(note, 'utf8'), made, '지운 코드 파일을 같은 코드로 다시 만듦');
  var asked = Date.now(); fs.writeFileSync(path.join(t.dir, 'agent.stop'), ''); assert.strictEqual(await gone, 0); assert.ok(Date.now() - asked < 4000, '중지 요청 뒤 4초 안에 꺼짐');

  // 윈도우 파일: 한글 윈도우가 읽는 글자(CP949)와 줄바꿈. 실행기는 영문만(지역 글자로 읽힘)
  var IB = path.join(__dirname, '../agent/inbody'), bats = fs.readdirSync(IB).filter(function(f){ return /\.bat$/.test(f); });
  assert.strictEqual(bats.length, 3);
  bats.forEach(function(f){
    var s = new TextDecoder('euc-kr', {fatal:true}).decode(fs.readFileSync(path.join(IB, f)));
    assert.ok(/인바디/.test(s) && /\r\n$/.test(s) && !/[^\r]\n/.test(s), f + ': CP949, CRLF');
    (s.match(/%~dp0[\w.-]+/g) || []).map(function(x){ return x.slice(5); }).forEach(function(x){
      assert.ok(fs.existsSync(path.join(IB, x)) || ['config.json', 'config.pt.json', 'node-path.txt', 'agent.on', 'PT'].indexOf(x) >= 0, f + ' 가 부르는 파일이 없음: ' + x);
    });
  });
  assert.ok(fs.readFileSync(path.join(IB, 'start-hidden.vbs')).every(function(c){ return c < 128; }), 'start-hidden.vbs 는 영문만');

  console.log('inbody_pt: 통과');
})().catch(function(e){ console.error('inbody_pt: 실패\n', e && e.stack || e); process.exit(1); });
