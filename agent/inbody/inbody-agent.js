// =====================================================================
//  내셔널짐 인바디 자동 업로드 (지점 공용 PC — 피티앤골프·피티샵)
// ---------------------------------------------------------------------
//  인바디 PC 프로그램(LookinBody 등)이 측정마다 폴더에 남기는 CSV 파일을 읽어
//   ① 피티앤골프 앱의 회원 인바디 기록으로 올리고 (config 에 SUPABASE_URL·키가 있을 때 — 3호점)
//   ② PT 수업일지 앱의 지점 받은편지함에 넣는다   (config 에 PT_INBOX 가 있을 때 — 1호점·3호점)
//  ①만 쓰던 3호점 설정은 PT_INBOX 를 넣기 전까지 예전과 똑같이 동작한다.
//
//  PT 받은편지함 (②)
//   · 저장 서버의 pti/<받은편지함 id>.json 한 파일. 최근 60일·최대 300건만 둔다.
//   · 내용은 AES-256-GCM 으로 암호화한다. 열쇠는 이 PC 의 config.json 과, 연결 코드를 넣은 PT 앱 폰에만 있다.
//     저장 서버(Cloudflare)에는 암호문만 남는다.
//   · 회원 연결은 PT 앱(트레이너 폰)이 한다: 번호가 같은 회원, 연락처가 비어 있으면 이름이 같은 회원.
//     정하지 못한 것은 앱에서 트레이너가 고른다. 이 PC 는 PT 회원 명단을 모른다.
//   · 지난 기록: 인바디 프로그램의 자료 파일(C:\LookinBody120\Database\LookinBody.mdb. 다른 PC 에서 백업해 가져온 측정은 여기에만 있다)도
//     읽어서, PT 앱 회원의 것만 pti/<id>-h.json 에 같은 방법으로 잠가 둔다. 누구의 것이 필요한지는 폰이 pti/<id>-w.json 에
//     이름과 번호를 알아볼 수 없게 바꾼 표식으로 적는다. 피티앤골프 앱으로는 보내지 않는다. 자세한 것은 아래 '지난 기록' 부분.
//   · 연결 코드: PT_INBOX 가 "new" 이면 처음 실행 때 만들어 config.json 에 적고, 같은 폴더의
//     'PT앱_인바디_연결코드.txt' 에 남긴다. 이 코드를 PT 앱 설정 → 인바디 자동 받기에 넣는다.
//
//  동작 원칙
//   · 인바디 프로그램 폴더는 읽기만 한다 (파일 삭제·이동·수정 없음).
//   · 회원 연결(2026-12-18 대표님 지시): 번호·이름이 같은 앱 회원이면 바로 넣는다(matchMember 참고).
//     넣을 회원을 정할 수 없을 때만 앱의 [인바디 대기함]으로 보낸다.
//   · 한 번 올린 측정은 다시 올리지 않는다(이 폴더의 state.json). 서버에 이미 있으면 덮어쓰지 않는다.
//   · 이름·번호는 인바디 기록에 싣지 않는다. 대기함에는 이름과 번호 끝 4자리만.
//   · Node.js 표준 기능만 쓴다 (추가 설치 없음, Node 18 이상).
//
//  실행
//   node inbody-agent.js            → 감시 시작 (보통은 설치_자동시작.bat 으로 백그라운드 실행)
//   node inbody-agent.js --test 파일.csv  → 아무것도 올리지 않고, 칸 연결·읽은 값만 화면에 보여 줌
//   node inbody-agent.js --check         → 어느 앱으로 보내는지, 인바디 폴더와 가장 최근 파일이 읽히는지, 지난 기록이 몇 건인지 몇 줄로 보여 줌(설치 창이 부름)
//   node inbody-agent.js --code          → PT 앱 연결 코드 파일이 없으면 설정에 적힌 코드로 다시 만듦(설치 창이 부름)
//   node inbody-agent.js --pt-check      → PT 받은편지함을 읽어 건수만 보여 줌(쓰지 않음)
//   node inbody-agent.js --backfill-check [폴더/파일]  → 기존 측정 가운데 넣을 수 있는 것을 세기만 함
//   node inbody-agent.js --backfill [폴더/파일]        → 기존 측정을 번호·이름이 둘 다 맞는 회원에게만 넣음
//                                                        (못 찾은 것은 건너뜀, 대기함으로 보내지 않음)
//
//  저장 위치(앱과 같은 약속 — js/app_inbody.js 참고)
//   · 회원 기록: assessments 표, item_key 'inbody_<기록id>', result '인바디', note = 기록 JSON
//   · 대기함:    reports 표, member_id 'inbody_inbox', content.type 'inbody_pending'
// =====================================================================
'use strict';
var INBODY_AGENT_VERSION = 4;

var fs = require('fs');
var os = require('os');
var path = require('path');
var crypto = require('crypto');

var DIR = __dirname;
var LOG = path.join(DIR, 'inbody-agent.log');
var STATE = path.join(DIR, 'state.json');
var STOP = path.join(DIR, 'agent.stop');
var ON = path.join(DIR, 'agent.on');           // 켜질 때마다 새로 적는 표시. 설치 창이 지워 놓고 다시 생기기를 기다린다
var CODE = path.join(DIR, 'PT앱_인바디_연결코드.txt');

function log(){
  var line = new Date().toLocaleString('sv-SE').replace('T', ' ') + '  ' + Array.prototype.slice.call(arguments).join(' ');
  try{ console.log(line); }catch(e){}
  try{
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1048576) fs.renameSync(LOG, LOG + '.1');
    fs.appendFileSync(LOG, line + '\n');
  }catch(e){}
}

// ---------------- 설정 ----------------
function readJson(p){ return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); }
// config.json + (있으면) config.pt.json 을 덮어 읽는다. config.pt.json = 이미 쓰던 3호점 PC 에 PT 앱 받은편지함만 더할 때 넣는 파일
function loadConfig(){
  var p = path.join(DIR, 'config.json'), q = path.join(DIR, 'config.pt.json'), cfg = null;
  if (fs.existsSync(p)){
    try{ cfg = readJson(p); }
    catch(e){ log('🚨 config.json 을 읽지 못함:', e.message); return null; }
  }
  if (fs.existsSync(q)){
    try{ var o = readJson(q); cfg = cfg || {}; Object.keys(o).forEach(function(k){ cfg[k] = o[k]; }); cfg._ptFile = 'config.pt.json'; }
    catch(e){ log('🚨 config.pt.json 을 읽지 못함:', e.message); }
  }
  return cfg;
}
function keyOrEmpty(v){ return (v && !/^\s*</.test(String(v))) ? String(v).trim() : ''; }

// ---------------- 글자 인코딩 ----------------
// 한글 Windows 프로그램의 CSV 는 EUC-KR(CP949)일 수 있다. UTF-8 로 깨짐 없이 읽히면 UTF-8, 아니면 EUC-KR.
function decode(buf){
  if (buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return buf.slice(3).toString('utf8');
  if (buf.length >= 2 && buf[0] === 0xFF && buf[1] === 0xFE) return buf.slice(2).toString('utf16le');
  try{ return new TextDecoder('utf-8', {fatal:true}).decode(buf); }catch(e){}
  try{ return new TextDecoder('euc-kr').decode(buf); }catch(e){}
  return buf.toString('latin1');
}

// ---------------- CSV ----------------
function parseCsv(text){
  var first = text.split(/\r?\n/, 1)[0] || '';
  var sep = (first.split('\t').length > first.split(',').length) ? '\t' : ((first.split(';').length > first.split(',').length) ? ';' : ',');
  var rows = [], row = [], cell = '', q = false;
  for (var i = 0; i < text.length; i++){
    var c = text[i];
    if (q){
      if (c === '"'){ if (text[i+1] === '"'){ cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep){ row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r'){
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(function(x){ return String(x).trim() !== ''; })) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some(function(x){ return String(x).trim() !== ''; })) rows.push(row);
  return rows;
}

// ---------------- 칸 이름 연결 ----------------
// 실제 CSV 의 칸 이름은 인바디 기종·프로그램 버전·언어 설정마다 다를 수 있다 → 여러 이름을 받아 준다.
// 맞지 않으면 config.json 의 "columns" 에 실제 칸 이름을 적으면 그것을 먼저 쓴다.
var ALIASES = {
  datetime:['측정일시','검사일시','측정일자시간','testdatetime','datetimes','testdate/time','검사일자시간'],
  date:    ['측정일','측정일자','측정날짜','검사일','검사일자','testdate','date'],
  time:    ['측정시간','측정시각','검사시간','testtime','time'],
  id:      ['id','아이디','회원번호','등록번호','userid','user id','회원id'],
  name:    ['이름','성명','회원명','name'],
  phone:   ['휴대폰','휴대폰번호','휴대전화','핸드폰','전화번호','연락처','mobile','mobilenumber','phone','phonenumber','cellphone'],
  w:       ['체중','몸무게','weight','wt'],
  smm:     ['골격근량','skeletalmusclemass','smm'],
  bfm:     ['체지방량','bodyfatmass','bfm'],
  pbf:     ['체지방률','percentbodyfat','pbf','bodyfatpercentage','bodyfat%'],
  bmi:     ['bmi','체질량지수','bodymassindex'],
  bmr:     ['기초대사량','basalmetabolicrate','bmr'],
  vfl:     ['내장지방레벨','visceralfatlevel','vfl'],
  score:   ['인바디점수','inbodyscore','점수','score']
};
// 표준 범위·상하한·목표 같은 칸은 측정값이 아니므로 건너뛴다
var SKIP = /(하한|상한|표준|범위|최소|최대|목표|적정|조절|변화|생년|생일|등록일|가입|lower|upper|limit|range|min|max|target|control|normal|change|birth|registration)/i;
function normHead(h){
  // LookinBody120 CSV 는 칸 이름 앞에 번호가 붙는다: "15. Weight", "33. SMM (Skeletal Muscle Mass)"
  return String(h == null ? '' : h).replace(/^\uFEFF/, '').replace(/^\s*\d+\s*\.\s*/, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[\s_\-.:·\/]/g, '').toLowerCase();
}
function mapColumns(header, override){
  var idx = {}, used = {};
  var norm = header.map(normHead);
  Object.keys(override || {}).forEach(function(k){
    var want = String(override[k] || ''); if (!want) return;
    var j = header.findIndex(function(h){ return String(h).trim() === want.trim(); });
    if (j < 0) j = norm.indexOf(normHead(want));
    if (j >= 0){ idx[k] = j; used[j] = 1; }
  });
  Object.keys(ALIASES).forEach(function(k){
    if (idx[k] != null) return;
    var al = ALIASES[k].map(normHead);
    var j = norm.findIndex(function(h, i){ return !used[i] && al.indexOf(h) !== -1 && !SKIP.test(header[i]); });
    if (j < 0) j = norm.findIndex(function(h, i){ return !used[i] && h && !SKIP.test(header[i]) && al.some(function(a){ return a.length >= 3 && h.indexOf(a) === 0; }); });
    if (j >= 0){ idx[k] = j; used[j] = 1; }
  });
  return idx;
}
// 머리줄 찾기 — 처음 10줄 가운데 체중 칸과 날짜 칸이 다 있는 줄
function findHeader(rows, override){
  for (var i = 0; i < Math.min(rows.length, 10); i++){
    var m = mapColumns(rows[i], override);
    if (m.w != null && (m.datetime != null || m.date != null)) return {row:i, map:m};
  }
  return null;
}

// ---------------- 값 읽기 ----------------
function num(v){
  var s = String(v == null ? '' : v).replace(/,/g, '').trim();
  if (!s || s === '-' ) return null;
  var n = parseFloat(s); return isFinite(n) ? n : null;
}
function pad(n){ return (n < 10 ? '0' : '') + n; }
// 여러 날짜 모양을 'YYYY-MM-DD' 와 'HH:MM' 으로
function parseWhen(dt, d, t){
  var s = String(dt || d || '').trim(), date = '', time = '';
  var m;
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/))){ date = m[1]+'-'+m[2]+'-'+m[3]; if (m[4]) time = m[4]+':'+(m[5]||'00'); }
  else if ((m = s.match(/(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/))){ date = m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]); }
  else if ((m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/))){ date = m[3]+'-'+pad(+m[1])+'-'+pad(+m[2]); }
  var tm = (s + ' ' + String(t || '')).match(/(오후|오전|pm|am)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(pm|am)?/i);
  if (!time && tm){
    var h = +tm[2], ap = (tm[1] || tm[4] || '').toLowerCase();
    if ((ap === '오후' || ap === 'pm') && h < 12) h += 12;
    if ((ap === '오전' || ap === 'am') && h === 12) h = 0;
    time = pad(h) + ':' + tm[3];
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  var y = +date.slice(0, 4); if (y < 2000 || y > 2100) return null;
  return {date:date, time:time};
}
var DEC = {w:1, smm:1, bfm:1, pbf:1, bmi:1, bmr:0, vfl:0, score:0};
function digits(s){ var d = String(s == null ? '' : s).replace(/\D/g, ''); if (d.indexOf('82') === 0 && d.length >= 11) d = '0' + d.slice(2); return d; }
function looksPhone(d){ return /^01\d{8,9}$/.test(d); }

// CSV 한 줄 → {rec, who, key}
function readRow(r, map){
  var g = function(k){ return map[k] != null ? r[map[k]] : ''; };
  var when = parseWhen(g('datetime'), g('date'), g('time'));
  if (!when) return null;
  var rec = {v:1, date:when.date, time:when.time, stage:'', memo:'', by:'인바디 PC', src:'auto'};
  var n = 0;
  Object.keys(DEC).forEach(function(k){
    var v = num(g(k)); if (v == null || v < 0 || v > 2000) return;
    rec[k] = Math.round(v * Math.pow(10, DEC[k])) / Math.pow(10, DEC[k]); n++;
  });
  if (!n || rec.w == null) return null;
  var idRaw = String(g('id') || '').trim(), phone = digits(g('phone'));
  if (!looksPhone(phone) && looksPhone(digits(idRaw))) phone = digits(idRaw);
  var who = {name:String(g('name') || '').trim().slice(0, 40), phone:looksPhone(phone) ? phone : '', id:idRaw};
  var key = crypto.createHash('sha1').update([idRaw, who.name, phone, rec.date, rec.time, rec.w, rec.smm, rec.pbf].join('|')).digest('hex').slice(0, 16);
  rec.ext = {from:'lb120', k:key};
  return {rec:rec, who:who, key:key};
}
function readFileRows(file, override){
  var text = decode(fs.readFileSync(file));
  var rows = parseCsv(text);
  var h = findHeader(rows, override);
  if (!h) return {error:'체중·측정일 칸을 찾지 못함', header:(rows[0] || []).slice(0, 40)};
  var out = [];
  for (var i = h.row + 1; i < rows.length; i++){ var x = readRow(rows[i], h.map); if (x) out.push(x); }
  return {rows:out, map:h.map, header:rows[h.row]};
}

// ---------------- 서버 ----------------
function Server(cfg){
  this.url = String(cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  this.key = keyOrEmpty(cfg.SUPABASE_ANON_KEY);
  this.token = keyOrEmpty(cfg.INBODY_TOKEN || cfg.STAFF_TOKEN);   // 잠금 뒤: SQL 의 private.issue_inbody_token() 으로 받은 인바디 PC 토큰(400일). 예전 이름 STAFF_TOKEN 도 읽음
}
Server.prototype.h = function(extra){
  var h = {'apikey':this.key, 'Authorization':'Bearer ' + this.key, 'Content-Type':'application/json'};
  if (this.token) h['x-staff-token'] = this.token;
  Object.keys(extra || {}).forEach(function(k){ h[k] = extra[k]; });
  return h;
};
Server.prototype.get = async function(q){
  var r = await fetch(this.url + '/rest/v1/' + q, {headers:this.h()});
  if (!r.ok) throw new Error('읽기 ' + r.status + ' ' + (await r.text()).slice(0, 120));
  return r.json();
};
// 이미 있으면 그대로 둔다(덮어쓰지 않음) → 직원이 고치거나 지운 기록을 되돌리지 않음
Server.prototype.insertKeep = async function(table, rows){
  var r = await fetch(this.url + '/rest/v1/' + table, {method:'POST', headers:this.h({'Prefer':'resolution=ignore-duplicates,return=minimal'}), body:JSON.stringify(rows)});
  if (!r.ok) throw new Error('쓰기 ' + table + ' ' + r.status + ' ' + (await r.text()).slice(0, 160));
  return true;
};

var _cache = {at:0, members:null};
async function loadMembers(sv){
  if (_cache.members && Date.now() - _cache.at < 120000) return _cache;
  var members = await sv.get('members?select=id,name,data');
  if (!Array.isArray(members) || !members.length) throw new Error('회원 목록이 비어 있음 — 키·토큰 확인');
  _cache = {at:Date.now(), members:members};
  return _cache;
}
function matchMember(cache, who){
  // 대표님 지시(2026-12-18): 번호·이름이 같은 회원이면 대기함·동의 확인 없이 바로 넣는다.
  //  1) 번호가 같은 회원이 1명 → 바로
  //  2) 번호가 같은 회원이 여럿 → 그중 이름까지 같은 1명이면 바로, 아니면 대기함(many)
  //  3) 번호로 못 찾음 → 이름이 같은 회원이 1명이고 그 회원 연락처가 비어 있으면 바로
  //     (연락처가 다른 번호로 있으면 어느 쪽이 맞는지 모르므로 대기함 no_match, 그 회원을 추천)
  var out = {reason:'no_match', mid:'', suggest:''};
  var nm = function(s){ return String(s || '').replace(/\s/g, ''); };
  var list = cache.members.filter(function(m){ var d = (m.data || {}); return !d.ownerWatch; });
  if (who.phone){
    var hit = list.filter(function(m){ return digits((m.data || {}).phone) === who.phone; });
    if (hit.length === 1){ out.reason = ''; out.mid = hit[0].id; return out; }
    if (hit.length > 1){
      var both = who.name ? hit.filter(function(m){ return nm(m.name) === nm(who.name); }) : [];
      if (both.length === 1){ out.reason = ''; out.mid = both[0].id; return out; }
      out.reason = 'many'; return out;
    }
  }
  if (who.name){
    var byName = list.filter(function(m){ return nm(m.name) === nm(who.name); });
    if (byName.length === 1){
      if (!digits((byName[0].data || {}).phone)){ out.reason = ''; out.mid = byName[0].id; return out; }
      out.suggest = byName[0].id;
    }
  }
  return out;
}
async function upload(sv, item){
  var cache = await loadMembers(sv);
  var mt = matchMember(cache, item.who);
  var recId = 'ab' + item.key;
  var now = new Date().toISOString();
  item.rec.createdAt = now; item.rec.updatedAt = now; item.rec.updatedBy = '인바디 PC';
  if (!mt.reason){
    await sv.insertKeep('assessments', [{member_id:mt.mid, item_key:'inbody_' + recId, result:'인바디', note:JSON.stringify(item.rec), updated_at:now}]);
    return '회원 기록에 넣음';
  }
  var tail = item.who.phone ? item.who.phone.slice(-4) : '';
  await sv.insertKeep('reports', [{id:'ibx_' + item.key, member_id:'inbody_inbox',
    member_name:item.who.name || '(이름 없음)', created_by:'인바디 PC', created_at:now,
    content:{type:'inbody_pending', reason:mt.reason, suggest:mt.suggest || '', phoneTail:tail, recId:recId, rec:item.rec, ext:item.rec.ext}}]);
  return '대기함으로 (' + mt.reason + ')';
}

// ---------------- PT 수업일지 앱 받은편지함 (②) ----------------
var PT_KEEP_DAYS = 60, PT_KEEP_MAX = 300;
var PT_CODE_RE = /^NGIB1\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(s){ s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Buffer.from(s, 'base64'); }
function newPtCode(){ return 'NGIB1.' + b64u(crypto.randomBytes(18)) + '.' + b64u(crypto.randomBytes(32)); }
function parsePtCode(code){
  var m = PT_CODE_RE.exec(String(code || '').trim()); if (!m) return null;
  var key = unb64u(m[2]); if (key.length !== 32) return null;
  return {id:m[1], key:key};
}
// 암호화: AES-256-GCM, 추가 인증 자료 = 'NGIB1:' + id + 파일 꼬리표(다른 파일과 바꿔치기 방지. 받은편지함은 꼬리표가 없고, 지난 기록은 -w · -h). ct = 암호문 + 인증 태그(브라우저 WebCrypto 와 같은 모양)
function ptSeal(pc, obj, sub){
  var iv = crypto.randomBytes(12);
  var c = crypto.createCipheriv('aes-256-gcm', pc.key, iv); c.setAAD(Buffer.from('NGIB1:' + pc.id + (sub || '')));
  var ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final(), c.getAuthTag()]);
  return {v:1, iv:b64u(iv), ct:b64u(ct)};
}
function ptOpen(pc, box, sub){
  if (!box || box.v !== 1 || !box.iv || !box.ct) throw new Error('받은편지함 형식이 다름');
  var iv = unb64u(box.iv), all = unb64u(box.ct);
  if (iv.length !== 12 || all.length < 17) throw new Error('받은편지함 형식이 다름');
  var d = crypto.createDecipheriv('aes-256-gcm', pc.key, iv); d.setAAD(Buffer.from('NGIB1:' + pc.id + (sub || ''))); d.setAuthTag(all.slice(all.length - 16));
  try{ return JSON.parse(Buffer.concat([d.update(all.slice(0, all.length - 16)), d.final()]).toString('utf8')); }
  catch(e){ throw new Error('받은편지함을 풀지 못함 — 연결 코드가 다른 PC 의 것인지 확인'); }
}
function PtBox(cfg){
  this.pc = parsePtCode(cfg.PT_INBOX);
  this.url = String(cfg.R2_WORKER_URL || '').replace(/\/+$/, '');
  this.key = keyOrEmpty(cfg.R2_API_KEY);
  this.branch = String(cfg.branch || '').slice(0, 20);
}
PtBox.prototype.ok = function(){ return !!(this.pc && /^https:\/\//.test(this.url)); };
PtBox.prototype.addr = function(sub){ return this.url + '/pti/' + this.pc.id + (sub || '') + '.json'; };
// 파일 하나를 읽어 푼다(없으면 null) · 잠가서 쓴다. 답이 없으면 그만두고 다음 차례에 다시 한다: 끝없이 기다리면 새로 잰 것까지 밀린다
PtBox.prototype.get = async function(sub){
  var r = await fetch(this.addr(sub) + '?t=' + Date.now(), {cache:'no-store', signal:AbortSignal.timeout(sub ? 60000 : 20000)});
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('받은편지함 읽기 ' + r.status);
  return ptOpen(this.pc, await r.json(), sub);
};
PtBox.prototype.put = async function(o, sub){
  var h = {'Content-Type':'application/json'}; if (this.key) h['X-API-Key'] = this.key;
  var r = await fetch(this.addr(sub), {method:'PUT', headers:h, body:JSON.stringify(ptSeal(this.pc, o, sub)), signal:AbortSignal.timeout(sub ? 120000 : 20000)});
  if (!r.ok) throw new Error('받은편지함 쓰기 ' + r.status + ' ' + (await r.text()).slice(0, 120) + (r.status === 400 ? ' — 저장 서버(워커)를 새 코드로 배포했는지 확인' : ''));
};
PtBox.prototype.read = async function(){
  var o = (await this.get()) || {v:1, branch:this.branch, items:[]};
  if (!Array.isArray(o.items)) throw new Error('받은편지함 내용이 이상함');
  return o;
};
// 받은편지함은 읽어서 고쳐 쓴다. 새 측정을 더하는 일과 지난 기록을 알리는 일이 겹치면 서로의 것을 지우므로 한 번에 하나씩 한다
PtBox.prototype.turn = function(f){ var p = (this.last || Promise.resolve()).then(f); this.last = p.catch(function(){}); return p; };
// 새 측정을 더해 다시 쓴다. 읽기에 실패하면 쓰지 않는다(남의 기록을 지우지 않게).
PtBox.prototype.add = function(items){ var me = this; return this.turn(function(){ return me.more(items); }); };
PtBox.prototype.more = async function(items){
  var box = await this.read(), have = {};
  box.items.forEach(function(x){ if (x && x.k) have[x.k] = 1; });
  items.forEach(function(x){ if (!have[x.k]){ box.items.push(x); have[x.k] = 1; } });
  var cut = new Date(Date.now() - PT_KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  box.items = box.items.filter(function(x){ return x && x.rec && x.rec.date >= cut; })
    .sort(function(a, b){ var p = a.rec.date + (a.rec.time || ''), q = b.rec.date + (b.rec.time || ''); return p < q ? -1 : p > q ? 1 : 0; })
    .slice(-PT_KEEP_MAX);
  box.v = 1; box.branch = this.branch; box.at = new Date().toISOString();
  await this.put(box);
  return box.items.length;
};
// 받은편지함 한 건: 이름·번호는 PT 앱이 회원을 찾는 데만 쓰고 기록에는 넣지 않는다
function ptItem(it){
  var r = it.rec, rec = {date:r.date, time:r.time || ''};
  ['w', 'smm', 'bfm', 'pbf', 'bmi', 'bmr', 'vfl', 'score'].forEach(function(k){ if (r[k] != null) rec[k] = r[k]; });
  return {k:it.key, who:{name:it.who.name || '', phone:it.who.phone || ''}, rec:rec};
}
function writeCode(cfg){
  fs.writeFileSync(CODE,
    '\uFEFF내셔널짐 PT 수업일지 앱 - 인바디 연결 코드' + (cfg.branch ? ' (' + cfg.branch + ')' : '') + '\r\n\r\n' + cfg.PT_INBOX + '\r\n\r\n' +
    'PT 앱 → 설정 → 인바디 자동 받기 → 연결 코드에 위 한 줄을 그대로 붙여 넣습니다.\r\n' +
    '이 코드가 있으면 이 지점 인바디 결과를 읽을 수 있으니 트레이너 폰에만 넣고 다른 곳에 올리지 마세요.\r\n');
}
// "new" 면 코드를 만들어 config.json 과 안내 파일에 적는다
function ensurePtCode(cfg){
  if (String(cfg.PT_INBOX || '').trim().toLowerCase() !== 'new') return;
  var code = newPtCode(), p = path.join(DIR, cfg._ptFile || 'config.json');
  try{
    var o = readJson(p); o.PT_INBOX = code;
    fs.writeFileSync(p, JSON.stringify(o, null, 2));
    cfg.PT_INBOX = code;
    writeCode(cfg);
    log('PT 앱 연결 코드를 새로 만들었음 → PT앱_인바디_연결코드.txt (' + (cfg._ptFile || 'config.json') + ' 에도 적음)');
  }catch(e){ log('🚨 PT 연결 코드를 config.json 에 적지 못함:', e.message); }
}

// ---------------- 기존 측정 한꺼번에 넣기 (2026-12-18) ----------------
// 대표님 요청: 기존 회원 목록과 번호·이름을 대조해 맞으면 기존 인바디 자료를 넣는다.
// 실시간 규칙보다 엄격하게 — 번호와 이름이 둘 다 같은 회원이 정확히 1명일 때만.
// 못 찾은 측정은 건너뛴다(대기함으로 보내지 않음). 같은 측정은 다시 넣지 않는다(같은 기록 id는 덮어쓰지 않음).
// 앱에서 손으로 넣은 기록과 날짜·체중이 같으면 그 측정도 건너뛴다(중복 방지).
function matchStrict(cache, who){
  var nm = function(s){ return String(s || '').replace(/\s/g, ''); };
  if (!who.phone) return {reason:'no_phone', mid:''};
  if (!who.name) return {reason:'no_name', mid:''};
  var list = cache.members.filter(function(m){ return !(m.data || {}).ownerWatch; });
  var byPhone = list.filter(function(m){ return digits((m.data || {}).phone) === who.phone; });
  if (!byPhone.length) return {reason:'phone_not_found', mid:''};
  var both = byPhone.filter(function(m){ return nm(m.name) === nm(who.name); });
  if (both.length === 1) return {reason:'', mid:both[0].id};
  if (!both.length) return {reason:'name_differs', mid:''};
  return {reason:'many', mid:''};
}
function collectRows(paths, cfg){
  var files = [];
  paths.forEach(function(p){
    try{
      var s = fs.statSync(p);
      if (s.isDirectory()) files = files.concat(listCsv(p, cfg.subfolders === false ? 0 : 2));
      else files.push(p);
    }catch(e){ log('⚠️ 찾을 수 없음:', p); }
  });
  var seen = {}, rows = [], bad = 0;
  files.forEach(function(f){
    var res; try{ res = readFileRows(f, cfg.columns); }catch(e){ bad++; return; }
    if (res.error){ bad++; return; }
    res.rows.forEach(function(it){ if (!seen[it.key]){ seen[it.key] = 1; rows.push(it); } });
  });
  return {files:files.length, bad:bad, rows:rows};
}
async function backfill(sv, cfg, paths, doIt){
  var got = collectRows(paths, cfg);
  var ds = got.rows.map(function(x){ return x.rec.date; }).sort();
  log('===== 기존 측정 ' + (doIt ? '넣기' : '확인(넣지 않음)') + ' — 파일 ' + got.files + '개, 측정 ' + got.rows.length + '건' + (ds.length ? ' (' + ds[0] + ' ~ ' + ds[ds.length - 1] + ')' : '') + (got.bad ? ', 못 읽은 파일 ' + got.bad + '개' : '') + ' =====');
  var cache = await loadMembers(sv);
  var have = {};   // 회원별 이미 있는 인바디 기록(날짜|체중)
  async function existing(mid){
    if (have[mid]) return have[mid];
    var set = {};
    var list = await sv.get('assessments?select=item_key,note&member_id=eq.' + encodeURIComponent(mid) + '&item_key=like.inbody_*');
    (list || []).forEach(function(a){
      set['id:' + a.item_key] = 1;
      try{ var n = typeof a.note === 'string' ? JSON.parse(a.note) : a.note; if (n && n.date != null && n.w != null) set[n.date + '|' + n.w] = 1; }catch(e){}
    });
    return (have[mid] = set);
  }
  var cnt = {put:0, dup:0, failed:0}, skip = {}, skipList = [], members = {};
  for (var i = 0; i < got.rows.length; i++){
    var it = got.rows[i], mt = matchStrict(cache, it.who);
    if (mt.reason){
      skip[mt.reason] = (skip[mt.reason] || 0) + 1;
      skipList.push('  ' + it.rec.date + '  ' + (it.who.name || '(이름 없음)') + '  번호끝 ' + (it.who.phone ? it.who.phone.slice(-4) : '없음') + '  — ' + SKIP_WHY[mt.reason]);
      continue;
    }
    var ex = await existing(mt.mid), recId = 'ab' + it.key;
    if (ex['id:inbody_' + recId] || ex[it.rec.date + '|' + it.rec.w]){ cnt.dup++; continue; }
    members[mt.mid] = 1;
    if (!doIt){ cnt.put++; ex[it.rec.date + '|' + it.rec.w] = 1; continue; }
    var now = new Date().toISOString();
    it.rec.createdAt = now; it.rec.updatedAt = now; it.rec.updatedBy = '인바디 PC(기존 자료)';
    try{
      await sv.insertKeep('assessments', [{member_id:mt.mid, item_key:'inbody_' + recId, result:'인바디', note:JSON.stringify(it.rec), updated_at:now}]);
      cnt.put++; ex['id:inbody_' + recId] = 1; ex[it.rec.date + '|' + it.rec.w] = 1;
    }catch(e){ cnt.failed++; log('✗ 넣기 실패:', e.message); if (cnt.failed >= 5){ log('실패가 계속돼 멈춤 — 다시 실행하면 이어서 넣음'); break; } }
  }
  var nSkip = Object.keys(skip).reduce(function(a, k){ return a + skip[k]; }, 0);
  log((doIt ? '넣음 ' : '넣을 수 있음 ') + cnt.put + '건 (회원 ' + Object.keys(members).length + '명) · 이미 있음 ' + cnt.dup + '건 · 건너뜀 ' + nSkip + '건' + (cnt.failed ? ' · 실패 ' + cnt.failed + '건' : ''));
  Object.keys(skip).forEach(function(k){ log('  건너뜀 — ' + SKIP_WHY[k] + ': ' + skip[k] + '건'); });
  // 건너뛴 측정 목록은 화면에만 보여 준다(로그 파일에는 남기지 않음)
  if (skipList.length){ console.log('\n건너뛴 측정 (앱 연락처·이름을 고치고 다시 실행하면 들어갑니다):'); console.log(skipList.join('\n')); }
  return {put:cnt.put, dup:cnt.dup, skip:skip, failed:cnt.failed, members:Object.keys(members).length};
}
var SKIP_WHY = {no_phone:'인바디에 번호 없음', no_name:'인바디에 이름 없음', phone_not_found:'앱에 이 번호인 회원 없음',
  name_differs:'번호는 있는데 이름이 다름', many:'번호·이름이 같은 회원이 여럿'};

// ---------------- 상태 ----------------
function loadState(){ try{ return JSON.parse(fs.readFileSync(STATE, 'utf8')); }catch(e){ return {files:{}, rows:{}, started:new Date().toISOString()}; } }
function saveState(st){
  var keys = Object.keys(st.rows); if (keys.length > 20000){ keys.sort(function(a, b){ return st.rows[a] < st.rows[b] ? -1 : 1; }).slice(0, keys.length - 20000).forEach(function(k){ delete st.rows[k]; }); }
  try{ fs.writeFileSync(STATE + '.tmp', JSON.stringify(st)); fs.renameSync(STATE + '.tmp', STATE); }catch(e){ log('⚠️ state.json 저장 실패:', e.message); }
}
function listCsv(dir, depth){
  var out = [];
  try{
    fs.readdirSync(dir, {withFileTypes:true}).forEach(function(d){
      var p = path.join(dir, d.name);
      if (d.isDirectory() && depth > 0) out = out.concat(listCsv(p, depth - 1));
      else if (d.isFile() && /\.(csv|txt)$/i.test(d.name)) out.push(p);
    });
  }catch(e){}
  return out;
}

// ---------------- 인바디 프로그램의 자료 파일(.mdb) 읽기 ----------------
// LookinBody120 은 모든 측정을 C:\LookinBody120\Database\LookinBody.mdb (Access 2000 모양의 파일)에 둔다. 다른 PC 에서 백업해 가져온 것도 여기에 들어간다.
// Access 나 드라이버 없이 이 파일을 읽기만 한다: 4096 바이트씩 나뉜 쪽들, 표의 정의(쪽 종류 2), 줄(쪽 종류 1). 쓰지 않고, 잠그지 않는다.
var MDB_PAGE = 4096;
function rc4(key, b){
  var s = [], i, j = 0, t; for (i = 0; i < 256; i++) s[i] = i;
  for (i = 0; i < 256; i++){ j = (j + s[i] + key[i % key.length]) & 255; t = s[i]; s[i] = s[j]; s[j] = t; }
  for (var n = i = j = 0; n < b.length; n++){ i = (i + 1) & 255; j = (j + s[i]) & 255; t = s[i]; s[i] = s[j]; s[j] = t; b[n] ^= s[(s[i] + s[j]) & 255]; }
  return b;
}
function isMdb(head){ return head.length > 20 && head[0] === 0 && head[1] === 1 && /^Standard (Jet|ACE) DB$/.test(head.toString('latin1', 4, 19)); }
function Mdb(file){
  this.fd = fs.openSync(file, 'r'); this.key = 0; this.memo = new Map();
  try{
    var h = this.page(0); if (!isMdb(h)) throw new Error('모르는 파일');
    if (h[0x14] === 0) throw new Error('Access 97 모양');
    rc4([0xC7, 0xDA, 0x39, 0x6B], h.subarray(0x18, 0x98)); this.key = h.readUInt32LE(0x3E);
    if (this.key && h[0x14] > 1) throw new Error('암호로 잠긴 파일');
    this.memo.clear();
    var me = this, cat = this.table(2); this.tables = [];
    this.rows(cat, ['Id', 'Name', 'Type', 'Flags'], function(r){
      if (r[2] !== 1 || (r[3] & 0x80000002) || /^(MSys|~)/i.test(r[1] || '')) return;
      try{ var t = me.table(r[0] & 0xFFFFFF); t.name = r[1]; me.tables.push(t); }catch(e){ }   // 읽지 못하는 표는 없는 것으로 본다
    });
  }catch(e){ this.close(); throw e; }
}
Mdb.prototype.close = function(){ try{ fs.closeSync(this.fd); }catch(e){} };
Mdb.prototype.page = function(n){
  var b = this.memo.get(n); if (b) return b;
  b = Buffer.alloc(MDB_PAGE); if (fs.readSync(this.fd, b, 0, MDB_PAGE, n * MDB_PAGE) < MDB_PAGE) throw new Error('쪽 ' + n + ' 없음');
  if (n && this.key){ var k = Buffer.alloc(4); k.writeUInt32LE((this.key ^ n) >>> 0); rc4(k, b); }
  if (this.memo.size > 200) this.memo.clear();
  this.memo.set(n, b); return b;
};
// 표의 정의: 이름과 종류, 줄 수, 그 표의 줄이 든 쪽들을 적은 자리(map)
Mdb.prototype.table = function(pg){
  var b = this.page(pg), l = [b], seen = {}, nx, i, p; seen[pg] = 1;
  if (b[0] !== 2) throw new Error('표가 아님');
  while ((nx = b.readUInt32LE(4)) && !seen[nx]){ seen[nx] = 1; b = this.page(nx); if (b[0] !== 2) throw new Error('표가 아님'); l.push(b.subarray(8)); }
  b = Buffer.concat(l);
  var n = b.readUInt16LE(0x2D), t = {page:pg, name:'', count:b.readUInt32LE(0x10), vars:b.readUInt16LE(0x2B), map:b.readUInt32LE(0x37), cols:[]};
  p = 0x3F + b.readUInt32LE(0x33) * 12;
  for (i = 0; i < n; i++, p += 25) t.cols.push({type:b[p], no:b.readUInt16LE(p + 5), vi:b.readUInt16LE(p + 7), scale:b[p + 12], fixed:!!(b[p + 15] & 1), off:b.readUInt16LE(p + 21)});
  t.cols.forEach(function(c){ var z = b.readUInt16LE(p); c.name = b.toString('utf16le', p + 2, p + 2 + z); p += 2 + z; });
  return t;
};
// 가리키는 곳(쪽 번호 3바이트 + 줄 번호 1바이트)의 내용
Mdb.prototype.at = function(ptr){
  var b = this.page(ptr >>> 8), r = ptr & 255; if (b[0] !== 1 || r >= b.readUInt16LE(12)) throw new Error('없는 줄');
  return b.subarray(b.readUInt16LE(14 + 2 * r) & 0x1FFF, r ? b.readUInt16LE(12 + 2 * r) & 0x1FFF : MDB_PAGE);
};
Mdb.prototype.pages = function(ptr){
  var m = this.at(ptr), out = [], i, j, q;
  function bits(b, first){ for (var k = 0; k < b.length; k++) if (b[k]) for (var z = 0; z < 8; z++) if (b[k] >> z & 1) out.push(first + k * 8 + z); }
  if (m[0] === 0) bits(m.subarray(5), m.readUInt32LE(1));
  else for (i = 1, j = 0; i + 4 <= m.length; i += 4, j++){ q = m.readUInt32LE(i); if (q){ q = this.page(q); if (q[0] === 5) bits(q.subarray(4), j * (MDB_PAGE - 4) * 8); } }
  return out;
};
// 표 t 의 모든 줄에서 names 칸의 값을 차례로 준다: f([값…]). 읽은 줄 수를 돌려준다
Mdb.prototype.rows = function(t, names, f){
  var me = this, n = 0, cols = names.map(function(x){ return t.cols.filter(function(c){ return c.name === x; })[0]; });
  this.pages(t.map).forEach(function(pg){
    var b = me.page(pg); if (b[0] !== 1 || b.readUInt32LE(4) !== t.page) return;
    for (var r = 0, z = b.readUInt16LE(12); r < z; r++){
      var o = b.readUInt16LE(14 + 2 * r), v; if (o & 0x8000) continue;   // 지운 줄
      try{
        var w = me.at((pg * 256) + r);
        for (var hop = 0; (o & 0x4000) && hop < 5; hop++){ var to = w.readUInt32LE(0), q = me.page(to >>> 8); o = q.readUInt16LE(14 + 2 * (to & 255)); w = me.at(to); }   // 길어져 다른 쪽으로 옮긴 줄
        v = me.cells(w, t, cols);
      }catch(e){ continue; }
      n++; f(v);
    }
  });
  return n;
};
Mdb.prototype.cells = function(w, t, cols){
  var me = this, n = w.readUInt16LE(0), m = w.length - ((n + 7) >> 3), vn = t.vars ? w.readUInt16LE(m - 2) : 0;
  return cols.map(function(c){
    if (!c) return null;
    var on = c.no < n && !!(w[m + (c.no >> 3)] >> (c.no & 7) & 1), p = 2 + c.off, b;
    if (c.type === 1) return on;   // 참·거짓은 빈칸 표시 자리에 적는다
    if (!on) return null;
    if (!c.fixed){ if (c.vi >= vn) return null; b = w.subarray(w.readUInt16LE(m - 4 - 2 * c.vi), w.readUInt16LE(m - 6 - 2 * c.vi)); p = 0; } else b = w;
    switch (c.type){
      case 2: return b[p];
      case 3: return b.readInt16LE(p);
      case 4: return b.readInt32LE(p);
      case 5: return Number(b.readBigInt64LE(p)) / 10000;
      case 6: return +b.readFloatLE(p).toPrecision(7);
      case 7: return b.readDoubleLE(p);
      case 8: return new Date(Date.UTC(1899, 11, 30) + Math.round(b.readDoubleLE(p) * 86400) * 1000).toISOString().slice(0, 19).replace(/\D/g, '');
      case 10: return mdbText(b);
      case 12: return mdbText(me.long(b));
      case 16: var s = 0; for (var i = 0; i < 4; i++) s = s * 4294967296 + b.readUInt32LE(p + 1 + 4 * i); return (b[p] & 128 ? -s : s) / Math.pow(10, c.scale);
    }
    return null;
  });
};
Mdb.prototype.long = function(b){
  var len = b.readUInt32LE(0), ptr = b.readUInt32LE(4), how = len >>> 30, l = [], got = 0, x; len &= 0x3FFFFFFF;
  if (how & 2) return b.subarray(12, 12 + len);
  if (how & 1) return this.at(ptr).subarray(0, len);
  while (ptr && got < len && l.length < 2000){ x = this.at(ptr); ptr = x.readUInt32LE(0); l.push(x.subarray(4)); got += x.length - 4; }
  return Buffer.concat(l).subarray(0, len);
};
// 글: 두 바이트씩, 또는 FF FE 로 시작하는 줄인 모양(00 이 나올 때마다 한 바이트 글자와 두 바이트 글자가 바뀐다)
function mdbText(b){
  if (b.length < 2 || b[0] !== 0xFF || b[1] !== 0xFE) return b.toString('utf16le');
  for (var s = '', zip = true, i = 2; i < b.length;){
    if (b[i] === 0){ zip = !zip; i++; } else if (zip) s += String.fromCharCode(b[i++]); else { s += String.fromCharCode(b[i] | (b[i + 1] || 0) << 8); i += 2; }
  }
  return s;
}

// ---------------- 자료 파일에서 지난 측정 찾기 ----------------
// 표와 칸의 이름은 프로그램 판마다 다를 수 있다. 이름으로 짚어 보고, 값이 인바디 측정답게 맞아떨어질 때만 쓴다.
//  · 체지방률 = 체지방량 ÷ 체중, 골격근량은 체지방을 뺀 무게의 절반 남짓, BMI = 체중 ÷ 키²(사람 표의 키): 칸이나 사람이 잘못 이어졌으면 맞지 않는다.
//  · 맞지 않으면 하나도 쓰지 않고 까닭을 남긴다. 남의 측정이 회원에게 들어가는 것이 안 들어가는 것보다 나쁘다.
//  · 칸이 맞아도 누구의 것인지 분명하지 않은 측정은 뺀다: 한 아이디에 다른 사람이 둘 적혀 있다, 잴 때 적힌 이름(측정 파일)이 지금 이름과 다르다,
//    체중과 BMI 로 셈한 키가 그 사람의 키와 3cm 넘게 다르다(한 아이디를 여러 사람이 돌려 썼다. 마지막 측정부터 거슬러 가다 어긋나는 곳에서 멈춘다).
var DB_NAMES = {
  when:['datetimes', 'datetime', 'testdatetime', 'testdatetimes', 'measuredatetime', 'measuredatetimes', '측정일시', '검사일시', 'testdate', 'measuredate', '측정일', '측정일자', '검사일', '검사일자'],
  time:['testtime', 'measuretime', '측정시간', '측정시각', '검사시간'],
  name:['username', 'membername', 'customername', 'custname', 'patientname', '이름', '성명', '회원명', 'name'],
  tall:['userheight', 'height', 'ht', '신장', '키'],
  del: ['delyn', 'deleteyn', 'isdelete', 'isdeleted', 'isdel', 'deleted', 'deleteflag', '삭제여부', '삭제됨']
};
var VALS = ['w', 'smm', 'bfm', 'pbf', 'bmi', 'bmr', 'vfl', 'score'];
VALS.forEach(function(k){ DB_NAMES[k] = ALIASES[k].map(normHead).concat(k === 'score' ? ['fs', 'fitnessscore'] : []); });
// 사람을 가리키는 칸 · 측정 하나를 가리키는 칸(칸 이름을 normHead 로 다듬은 것). 그냥 seq · no 같은 것은 표마다 따로 매긴 번호일 수 있어 사람을 가리키는 칸으로 보지 않는다
var WHO_ID = /^((user|member|customer|cust|patient|client|person|회원|고객)(u?id|no|num|number|seq|idx|sn|code|key|번호|아이디|코드)|uid|id|아이디|등록번호)$/;
var ROW_ID = /^((test|inbody|measure|result|record|exam|data|검사|측정)?(u?id|no|num|number|seq|idx|sn|key|번호)|uiddatetimes?|useriddatetimes?)$/;
function dbMap(t){                                                 // 그 표의 어느 칸이 무엇인가
  var m = {who:[], row:[]}, h = t.cols.map(function(c){ return SKIP.test(c.name) ? '' : normHead(c.name); });
  Object.keys(DB_NAMES).forEach(function(k){ DB_NAMES[k].some(function(a){ var i = h.indexOf(a); if (i >= 0) m[k] = t.cols[i].name; return i >= 0; }); });
  h.forEach(function(x, i){ var o = {c:t.cols[i].name, x:x, weak:x === 'id' && t.cols[i].type !== 10}; if (WHO_ID.test(x)) m.who.push(o); if (ROW_ID.test(x)) m.row.push(o); });
  return m;
}
function most(l, f){ var n = 0, ok = 0; l.forEach(function(x){ var y = f(x); if (y == null) return; n++; if (y) ok++; }); return {n:n, ok:n ? ok / n : 1}; }
function txt(v){ return String(v == null ? '' : v).trim(); }
function tallBy(r){ return r.bmi > 5 ? 100 * Math.sqrt(r.w / r.bmi) : 0; }   // 체중과 BMI 로 셈한 키
// 잇따라 잰 두 측정의 몸이 이어지는가: 체중은 10%, 체중에서 골격근이 차지하는 몫은 15% 안이다
function bodyLike(a, b){ var p = a.smm / a.w, q = b.smm / b.w; return Math.abs(a.w - b.w) <= 0.1 * Math.max(a.w, b.w) && (!(p > 0 && q > 0) || Math.abs(p - q) <= 0.15 * Math.max(p, q)); }
function unlike(a, b){ return !!a.name && !!b.name && pureName(a.name) !== pureName(b.name) && !(a.phone && a.phone === b.phone); }   // 다른 사람인가 {name, phone}
function atOf(r){ return r.date + ' ' + r.time + ' ' + r.w; }
// 자료 파일 하나 → {rows:[{rec, who, uid}], why, all, from, to, drop}. csv = 측정 파일에서 안 것 {ids:{아이디: 사람}, seen:{'날짜 시각 체중': 사람}}: 자료 파일의 이름이 잠겨 있을 때 쓰고, 사람을 맞게 이었는지도 이것과 견준다
// all = 그 파일에 적힌 측정 모두의 '날짜 시각 체중'(지웠거나 뺀 것까지) · from, to = 그 처음과 끝 · drop = 누구의 것인지 분명하지 않아 뺀 수
function dbRows(db, csv){
  var T = db.tables.filter(function(t){ return t.count > 0; }).sort(function(a, b){ return b.count - a.count; }).map(function(t){ return {t:t, m:dbMap(t), v:{}}; });
  var soon = new Date(Date.now() + 36 * 3600000).toISOString().slice(0, 10), why = 'shape', got = null, seen, drop;
  function col(x, c){                                              // 그 칸의 값들. one = 줄마다 다르다
    if (x.v[c]) return x.v[c]; var l = [], s; db.rows(x.t, [c], function(v){ l.push(txt(v[0])); });
    s = new Set(l.filter(Boolean)); return x.v[c] = {l:l, s:s, one:s.size > 0 && s.size >= l.length * 0.95};
  }
  // 표 b 의 줄에서 표 x 의 줄을 찾는 칸들 {at:[[b 의 칸, x 의 칸]…], n 얼마나 맞는가}. whom = x 가 사람의 표
  function joint(b, x, whom){
    var best = null;
    (whom ? b.m.who : b.m.who.concat(b.m.row)).forEach(function(p){
      (whom ? x.m.who : x.m.who.concat(x.m.row)).forEach(function(q){
        var same = p.x === q.x, pair = !whom && b.m.when && x.m.when && WHO_ID.test(p.x) && WHO_ID.test(q.x);
        if (whom ? p.weak || (p.x === 'id' && !same) : !same) return;
        if (!pair && (!col(x, q.c).one || (!whom && !col(b, p.c).one))) return;
        var hit = most(col(b, p.c).l, function(v){ return v ? col(x, q.c).s.has(v) : null; }), n = hit.ok + (same ? 1 : 0) + (pair ? 2 : 0);
        if (hit.n && hit.ok >= 0.5 && (!best || n > best.n)) best = {n:n, at:pair ? [[p.c, q.c], [b.m.when, x.m.when]] : [[p.c, q.c]]};
      });
    });
    return best;
  }
  function keyOf(v, at){ var l = at.map(function(i){ return txt(v[i]); }); return l.every(Boolean) ? l.join('|') : ''; }   // 빈 칸으로는 잇지 않는다
  T.filter(function(x){ return x.m.w; }).slice(0, 6).some(function(b){
    var base = {x:b, take:[]}, at = [base], from = {}, who = null, top = 0, all = [];
    function take(s, c){ var i = s.take.indexOf(c); return i >= 0 ? i : s.take.push(c) - 1; }
    function join(s, x, j){ var q = {x:x, take:[], src:s, b:j.at.map(function(c){ return take(s, c[0]); }), j:j.at.map(function(c){ return c[1]; })}; at.push(q); return q; }
    function reach(x){ var q = at.filter(function(q){ return q.x === x; })[0]; if (!q) at.slice().some(function(s){ var j = joint(s.x, x); if (j) q = join(s, x, j); return !!j; }); return q; }
    ['when', 'del'].concat(VALS).forEach(function(k){
      if (b.m[k]) from[k] = {s:base, i:take(base, b.m[k])};
      else if (k !== 'del') T.some(function(x){ var q = x !== b && x.m[k] && !x.m.name && reach(x); if (q) from[k] = {s:q, i:take(q, x.m[k])}; return !!q; });   // 이 표에 없는 것은 이어지는 다른 표에서
    });
    if (!from.when) return false;
    if (from.when.s.x.m.time) from.time = {s:from.when.s, i:take(from.when.s, from.when.s.x.m.time)};
    // 누구의 것인가: 이름이 든 표. 휴대폰 번호가 든 칸은 값으로 찾는다
    if (b.m.name) who = base;
    else T.forEach(function(x){ if (x.m.name) at.slice().forEach(function(s){ var j = s !== who && joint(s.x, x, true); if (j && j.n > top){ top = j.n; who = [s, x, j]; } }); });
    if (who){
      if (who !== base) who = join(who[0], who[1], who[2]);
      var x = who.x, ph = x.t.cols.filter(function(c){ return c.type === 10 && !x.m.who.some(function(w){ return w.c === c.name; }); }).map(function(c){ return {c:c.name, n:most(col(x, c.name).l, function(v){ return looksPhone(digits(v)) || null; }).n * (/hp|mobile|cell|휴대|핸드/i.test(c.name) ? 1.5 : 1)}; }).sort(function(a, z){ return z.n - a.n; })[0];
      if (ph && ph.n) from.phone = {s:who, i:take(who, ph.c)};
      if (x.m.tall) from.tall = {s:who, i:take(who, x.m.tall)};
      if (most(col(x, x.m.name).l, function(v){ return v ? /[가-힣]/.test(v) : null; }).ok >= 0.5) from.name = {s:who, i:take(who, x.m.name)};   // 아니면 이름이 잠겨 있다
    }
    var ids = at.reduce(function(l, s){ return l.concat(s === who && s !== base ? [] : s.x.m.who.filter(function(w){ return !w.weak; }).map(function(w){ return {s:s, i:take(s, w.c)}; })); }, []);
    // 이어지는 줄을 아이디로 찾는다. 한 아이디에 다른 내용이 둘이면 null: 어느 쪽인지 알 수 없다(사람의 표에서 키만 다르면 같은 사람이고, 키를 모르는 것으로 본다)
    at.slice(1).forEach(function(q){
      var n = q.j.length, k = q.j.map(function(c, i){ return i; }), h = from.tall && from.tall.s === q ? from.tall.i : -1; q.at = new Map();
      db.rows(q.x.t, q.j.concat(q.take), function(v){
        var key = keyOf(v, k), w = v.slice(n), was = q.at.get(key); if (!key) return;
        if (was === undefined) q.at.set(key, w); else if (was && w.some(function(c, i){ return i !== h && txt(c) !== txt(was[i]); })) q.at.set(key, null); else if (was && h >= 0 && txt(w[h]) !== txt(was[h])) was[h] = null;
      });
    });
    seen = new Set(); drop = 0;
    db.rows(b.t, base.take, function(v){
      var two = false; base.now = v; at.slice(1).forEach(function(q){ q.now = q.src.now && q.at.get(keyOf(q.src.now, q.b)); if (q.now === null) two = true; });
      var g = function(f){ return f && f.s.now ? f.s.now[f.i] : null; };
      var t = txt(g(from.time)).replace(/^18991230(\d\d)(\d\d)\d\d$/, '$1:$2').replace(/^(\d\d)(\d\d)(\d\d)?$/, '$1:$2'), d = txt(g(from.when)), when = parseWhen(t ? d.replace(/^(\d{8})0{6}$/, '$1') : d, '', t);
      if (!when || when.date > soon) return;
      var rec = {date:when.date, time:when.time};
      VALS.forEach(function(k){ var x = num(g(from[k])); if (x != null && x >= 0 && x < 9000) rec[k] = Math.round(x * Math.pow(10, DEC[k])) / Math.pow(10, DEC[k]); });
      if (rec.w == null) return;
      seen.add(atOf(rec)); if (/^(true|y|1)$/i.test(txt(g(from.del)))) return;
      if (two){ drop++; return; }
      var id = ids.map(function(f){ return txt(g(f)); }).filter(Boolean), nm = txt(g(from.name)), c = id.map(function(x){ return csv.ids[x]; }).filter(function(x){ return x && !(nm && unlike({name:nm}, x)); })[0] || {}, p = digits(g(from.phone));
      if (!looksPhone(p)) p = id.map(digits).filter(looksPhone)[0] || c.phone || '';
      all.push({rec:rec, who:{name:(nm || c.name || '').slice(0, 40), phone:p}, uid:id[0] || '', tall:num(g(from.tall))});
    });
    if (!all.length){ why = 'empty'; return false; }
    var ok = all.filter(function(x){ return x.rec.w >= 10 && x.rec.w <= 300; });
    var fat = most(ok, function(x){ var r = x.rec; return r.bfm > 0 && r.pbf != null ? Math.abs(r.bfm / r.w * 100 - r.pbf) <= 1 : null; });
    var mus = most(ok, function(x){ var r = x.rec, k = r.smm / (r.w - r.bfm); return r.smm > 0 && r.bfm != null ? k > 0.35 && k < 0.75 : null; });
    var tall = most(ok, function(x){ var h = x.tall / 100; return h > 1 && h < 2.3 && x.rec.bmi > 0 ? Math.abs(x.rec.w / h / h - x.rec.bmi) <= 1.2 : null; });
    var same = most(ok, function(x){ var c = csv.seen[x.rec.date + ' ' + x.rec.time + ' ' + x.rec.w]; return !c ? null : (!!x.who.phone && x.who.phone === c.phone) || pureName(x.who.name) === pureName(c.name); });
    why = 'shape';
    if (ok.length < all.length * 0.95 || fat.ok < 0.9 || mus.ok < 0.9 || (!fat.n && !same.n) || (tall.n > 9 && tall.ok < 0.6) || (same.n > 4 && same.ok < 0.5)) return false;
    ok = ok.filter(function(x){ return x.who.phone || x.who.name; });
    if (ok.length < all.length * 0.1) return false;                // 누구의 것인지 알 수 없다
    got = mine(ok); return true;
  });
  // 그 사람의 것이 분명한 것만. 새것부터 거슬러 보다가 키가 3cm 넘게 다르고 몸도 이어지지 않으면, 그 앞은 아이디를 먼저 쓰던 다른 사람의 것일 수 있다. 키만 다르면 잘못 적었다가 고친 것이다
  function mine(l){
    var by = new Map(), out = [];
    l.forEach(function(x){ var k = x.uid || x.who.phone + '|' + x.who.name, c = csv.seen[atOf(x.rec)]; x.far = !!c && unlike(x.who, c); if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
    by.forEach(function(g){
      var h = 0, off = false, was = null; g.sort(function(a, b){ var p = a.rec.date + a.rec.time, q = b.rec.date + b.rec.time; return p < q ? 1 : p > q ? -1 : 0; });
      g.forEach(function(x){ var t = tallBy(x.rec); if (!off && h && t && Math.abs(t - h) > 3 && !bodyLike(x.rec, was)) off = true; if (off || x.far){ drop++; return; } if (t) h = t; was = x.rec; out.push(x); });
    });
    return out;
  }
  if (!got) return {rows:[], why:why};
  var days = Array.from(seen).sort(); return {rows:got, why:'', all:seen, from:days[0], to:days[days.length - 1], drop:drop};
}
// 표와 칸의 이름, 칸마다 값의 생김새 하나(숫자는 9, 한글은 가, 다른 글자는 a). 회원의 이름·번호·측정값은 들어가지 않는다. 칸을 알아보지 못했을 때 무엇이 다른지 보려고 적는다
function dbShape(db){
  return db.tables.slice().sort(function(a, b){ return b.count - a.count; }).slice(0, 60).map(function(t){
    var ex = []; if (t.count) try{ db.rows(t, t.cols.map(function(c){ return c.name; }), function(v){ v.forEach(function(x, i){ if (ex[i] == null && typeof x !== 'boolean' && txt(x)) ex[i] = txt(x).slice(0, 14).replace(/\p{Nd}/gu, '9').replace(/\p{L}/gu, function(c){ return /[가-힣]/.test(c) ? '가' : 'a'; }); }); }); }catch(e){}
    return t.name + ' (' + t.count + '): ' + t.cols.map(function(c, i){ return c.name + ':' + c.type + (ex[i] ? '=' + ex[i] : ''); }).join(', ');
  });
}

// ---------------- 지난 측정(백업해 가져온 것까지) → PT 앱 ----------------
// 측정 파일(CSV)은 이 PC 에서 잴 때만 생긴다. 다른 PC 에서 백업해 가져온 측정은 인바디 프로그램의 자료 파일에만 들어 있어, 그 파일을 읽어 보낸다.
//  · 폰이 제 회원의 표식(이름과 번호를 알아볼 수 없게 바꾼 것)을 pti/<id>-w.json 에 적어 두면, 그 사람들의 것만 골라 pti/<id>-h.json 에 둔다. 다른 사람의 지난 측정은 이 PC 밖으로 나가지 않는다.
//  · 폰에 회원을 더하거나 연락처를 고치면 표식이 바뀌고, 1분쯤 뒤에 그 사람의 지난 측정이 올라간다. 폰에서 지운 회원의 것은 빠진다.
//  · 둘 다 받은편지함과 같은 열쇠로 잠근다. 피티앤골프 앱으로는 보내지 않는다.
var PAST_LOOK = 10 * 60000, PAST_ASK = 60000, PAST_QUIET = 30000, PAST_DEV_DAYS = 45, PAST_MAX = 20000, PAST_EACH = 300;
// 이름과 번호의 표식, 견줄 이름 {n 이름, t 같은 이름을 가르려고 끝에 붙인 것, q 이름에 적은 번호 뒷자리}: pt/js/inbox.js 의 mark · pure 와 꼭 같아야 한다(tests/inbody_past.test.js 가 견준다)
function mark(t){
  var a = 0xdeadbeef, b = 0x41c6ce57;
  for (var i = 0; i < t.length; i++){ var c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return '#' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
function pureName(s){ return pureOf(s).n; }
function pureOf(s){
  var a = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 30).replace(/\s/g, '').toLowerCase(), b = a.replace(/[(\[（].*$/, ''), h = /[(\[（](\d{4})[)\]）]/.exec(a), q; h = h ? h[1] : '';
  if (b.length < 2) return {n:a, t:'', q:''};
  ['회원님', '고객님', '회원', '님'].some(function(x){ var i = b.length - x.length, y = i > 1 && b.slice(i) === x; if (y) b = b.slice(0, i); return y; });
  q = /^(.*[가-힣]{2})[-_.]?(\d{4}|\d{1,2}|[a-z])$/.exec(b);
  return !q ? {n:b, t:'', q:h} : q[2].length === 4 ? {n:q[1], t:'', q:q[2]} : {n:q[1], t:q[2], q:h};
}
// 인바디 프로그램의 자료 파일이 있을 만한 곳: 측정 폴더 위의 인바디 폴더, 드라이브와 바탕 화면·문서·다운로드 바로 아래의 인바디 이름이 든 폴더(백업해 둔 USB 도). 이름이 아니라 파일의 첫머리로 알아본다
var LB_NAME = /lookin.?body|inbody|인바디/i, LB_SKIP = /\.(csv|txt|log|ini|xml|jpe?g|png|bmp|gif|pdf|dll|exe|msi|cab|js|json|bat|vbs|md|ldb|laccdb)$/i;
function within(ms, p){ var t; return Promise.race([p, new Promise(function(r, no){ t = setTimeout(function(){ no(new Error('늦음')); }, ms); })]).finally(function(){ clearTimeout(t); }); }
// 끊긴 네트워크 드라이브는 목록을 물으면 오래 멈추고, 그런 물음이 넷 쌓이면 서버에 보내는 일까지 멈춘다(Node 가 한꺼번에 맡는 수). 하나씩 물어 4초 안에 답이 없으면 적어 두고, 답이 온 뒤 한 시간이 지나야 다시 묻는다. 그런 곳이 둘이면 더 묻지 않는다
var LATE = new Set();
function late(d, p){ LATE.add(d); p.catch(function(){}).then(function(){ setTimeout(function(){ LATE.delete(d); }, 3600000).unref(); }); }
function isLate(f){ return Array.from(LATE).some(function(d){ return f.indexOf(d) === 0; }); }
async function dirList(d){
  if (LATE.size > 1 || isLate(d)) return [];
  var p = fs.promises.readdir(d, {withFileTypes:true});
  try{ return await within(4000, p); }catch(e){ if (e.message === '늦음') late(d, p); return []; }
}
function headOf(f){ var h = Buffer.alloc(MDB_PAGE), fd = fs.openSync(f, 'r'); try{ fs.readSync(fd, h, 0, MDB_PAGE, 0); }finally{ fs.closeSync(fd); } return h; }
function watchDirs(cfg){ return [].concat(cfg.watchDir || cfg.watchDirs || []).filter(Boolean); }
function topOf(p){ var top = ''; for (p = path.resolve(p); path.dirname(p) !== p; p = path.dirname(p)) if (LB_NAME.test(path.basename(p))) top = p; return top; }   // 그것이 든 인바디 폴더 가운데 가장 바깥 것
async function findMdb(cfg){
  var dirs = [], files = [].concat(cfg.dbFiles || []), home = os.homedir(), seen = {}, out = [], left = 20000, i, tops;
  watchDirs(cfg).forEach(function(d){ var top = topOf(d); if (top) dirs.push(top); });
  tops = cfg.dbRoots || (process.platform === 'win32' ? 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function(c){ return c + ':\\'; }) : [])
    .concat(['', 'OneDrive'].reduce(function(l, x){ return l.concat(['Desktop', 'Documents', 'Downloads', '바탕 화면', '문서', '다운로드'].map(function(y){ return path.join(home, x, y); })); }, []));
  for (i = 0; i < tops.length; i++) (await dirList(tops[i])).forEach(function(e){ if (LB_NAME.test(e.name)) (e.isDirectory() ? dirs : files).push(path.join(tops[i], e.name)); });
  dirs = dirs.map(function(d){ return [d, 0]; });
  for (i = 0; i < dirs.length && left > 0; i++){
    var d = dirs[i][0], n = dirs[i][1]; if (seen[d.toLowerCase()]) continue; seen[d.toLowerCase()] = 1;
    (await dirList(d)).forEach(function(e){
      left--; var p = path.join(d, e.name);
      if (e.isDirectory()){ if (n < 4 && !/^(csv|jpg|image.*|node_modules)$/i.test(e.name)) dirs.push([p, n + 1]); } else if (e.isFile()) files.push(p);
    });
  }
  files.forEach(function(f){
    if (out.indexOf(f) >= 0 || out.length >= 20 || LB_SKIP.test(f) || isLate(f)) return;
    var t0 = Date.now();
    try{ if (fs.statSync(f).size >= 65536 && isMdb(headOf(f))) out.push(f); }
    catch(e){ if (/^(EBUSY|EPERM|EACCES)$/.test(e.code) && /\.(mdb|accdb)$/i.test(f)) out.push(f); }   // 인바디 프로그램이 혼자 쓰고 있다: 읽을 때 다시 본다
    if (Date.now() - t0 > 4000) late(path.dirname(f), Promise.resolve());
  });
  return out.filter(function(f){ return !isLate(f); });
}
var PAST_WHY = {
  none:'인바디 프로그램의 자료 파일을 찾지 못했습니다.', busy:'인바디 프로그램이 자료 파일을 쓰고 있어 아직 읽지 못했습니다. 저절로 다시 읽습니다.',
  lock:'인바디 자료 파일이 잠겨 있어 읽지 못합니다.', old:'인바디 자료 파일이 읽을 수 없는 옛 모양입니다.', empty:'인바디 자료 파일에 측정이 없습니다.', shape:'인바디 자료 파일의 칸을 알아보지 못했습니다.'
};
function Past(cfg, box){ this.cfg = cfg; this.box = box; this.src = {}; this.csv = {}; this.wait = {}; this.bad = {}; this.looked = 0; this.asked = 0; this.dirty = false; this.sent = ''; }
// 바뀐 파일만 읽는다. 읽은 것이 달라졌으면 참
Past.prototype.look = async function(now){
  var me = this, cfg = this.cfg, files = [], n = 0, changed = false, i, f, s, sig, csv = {ids:{}, seen:{}}, have = {};
  watchDirs(cfg).forEach(function(d){ files = files.concat(listCsv(d, cfg.subfolders === false ? 0 : 2)); });
  for (i = 0; i < files.length; i++){
    f = files[i]; have[f] = 1; try{ s = fs.statSync(f); }catch(e){ continue; }
    sig = s.size + ':' + Math.floor(s.mtimeMs); if ((me.csv[f] && me.csv[f].sig === sig) || now - s.mtimeMs < 3000) continue;
    var r = null; try{ r = readFileRows(f, cfg.columns); }catch(e){}
    me.csv[f] = {sig:sig, rows:(r && r.rows) || []}; changed = true;
    if (++n % 50 === 0) await new Promise(function(r){ setImmediate(r); });
  }
  Object.keys(me.csv).forEach(function(f){ me.csv[f].rows.forEach(function(x){ csv.seen[atOf(x.rec)] = x.who; var u = x.who.id, was = csv.ids[u]; if (u) csv.ids[u] = was === null || (was && unlike(was, x.who)) ? null : x.who; }); });   // 한 아이디로 다른 사람들이 쟀으면 그 아이디로는 누구인지 모른다
  function sigOf(f){ s = fs.statSync(f); return s.size + ':' + Math.floor(s.mtimeMs) + ':' + crypto.createHash('sha1').update(headOf(f)).digest('hex').slice(0, 12); }
  files = await findMdb(cfg);
  for (i = 0; i < files.length; i++){
    f = files[i]; have[f] = 1; var was = me.src[f], got = {rows:[], why:'busy'}, db = null, hold = false;
    try{
      sig = sigOf(f); if (was && was.sig === sig) continue;
      // 방금 바뀌었으면 조용해진 뒤에 읽는다: 한 측정이 여러 표에 나뉘어 적히는 중일 수 있다
      if (Math.abs(now - s.mtimeMs) < PAST_QUIET && now - (me.wait[f] = me.wait[f] || now) < 10 * 60000){ me.soon = true; if (was) continue; throw new Error('쓰는 중'); }
      delete me.wait[f];
      db = new Mdb(f); got = dbRows(db, csv); if (got.why === 'shape') got.shape = dbShape(db);
      got.at = s.mtimeMs; if (sig !== sigOf(f)) throw new Error('읽는 사이에 바뀜');
    }catch(e){
      if (/암호|97/.test(e.message)) got = {rows:[], why:/97/.test(e.message) ? 'old' : 'lock'};
      else { got = {rows:[], why:'busy'}; sig = ''; me.soon = true;
        // 켜진 뒤로 읽지 못했다: 10분까지 기다린다(step). 다른 프로그램이 혼자 쓰는 중이면 풀릴 때까지 기다리되, 같은 폴더에서 측정이 든 자료 파일을 이미 읽었으면 이것은 다른 것을 적는 파일이다
        hold = now - (me.bad[f] = me.bad[f] || now) < 10 * 60000 || (e.code === 'EBUSY' && !Object.keys(me.src).some(function(g){ return g !== f && me.src[g].rows.length && topOf(g) === topOf(f); }));
      }
    }
    if (got.why !== 'busy') delete me.bad[f];
    if (db) db.close();
    if (!got.rows.length && was && was.rows.length){ was.sig = sig; continue; }              // 앞서 읽은 것이 있으면 그것을 쓴다
    if (!was || was.why !== got.why || was.rows.length || got.rows.length) changed = true;
    me.src[f] = {sig:sig, at:got.at || 0, rows:got.rows, why:got.why, shape:got.shape, all:got.all, from:got.from, to:got.to, drop:got.drop || 0, hold:hold};
    await new Promise(function(r){ setImmediate(r); });
  }
  Object.keys(me.src).forEach(function(f){ if (!have[f] && !me.src[f].rows.length){ delete me.src[f]; changed = true; } });   // 뺀 USB: 읽어 둔 것은 그대로 쓴다
  return changed;
};
// 읽은 것 모두: 사람마다 {n 이름, p 번호, u 등록, r 측정들}. 같은 측정이 여러 파일에 있으면 마지막에 바뀐 자료 파일의 것 하나로 본다
//  · 번호 없이 등록한 사람은 이름이 같아도 등록이 다르면 따로 적는다(u = 그 등록의 표식). 같은 사람으로 볼지는 폰이 정한다
//  · 앞선 것은 나중 것을 따른다(측정 파일과 옛 백업은 자료 파일을, 옛 백업은 새 백업을): 같은 측정이 다른 사람의 것으로 적혀 있으면 나중에 바로잡은 것이고, 한 PC 의 것인데 나중 것에 없으면 인바디 프로그램에서 지운 것이다
//    다른 PC 의 백업을 불러와 합친 자료 파일도 있다. 그래서 자료 파일끼리는, 두 파일에 함께 있는 측정이 있는 사람의 것이고 함께 있는 측정의 처음과 마지막 사이의 것일 때만 지운 것으로 본다(함께 있는 것이 없는 사람은 합칠 때 들어오지 않았다)
//    함께 있는 마지막 뒤의 것은 그 PC 에서 새로 잰 것이다. 다만 하나둘뿐이고 그사이에 나중 파일 쪽에서 잰 것도 없으면, 백업하기 바로 앞에 쟀다가 백업한 뒤에 지운 것으로 본다
//  · 같은 아이디의 같은 측정인데 이름이 다르면 아이디를 물려준 것이다. 그때 누가 쟀는지 알 수 없어 아무에게도 보내지 않는다
function ours(l, s){ var n = 0, hit = 0; if (s.all) l.forEach(function(x){ var t = atOf(x.rec); if (t >= s.from && t <= s.to){ n++; if (s.all.has(t)) hit++; } }); return hit > 0 && hit >= n / 2; }   // 측정들 l 이 자료 파일 s 와 한 PC 의 것인가
function settle(dbs){
  var bad = new Set(), at = dbs.map(function(){ return null; }), key = function(x){ return x.uid || x.who.phone + '|' + x.who.name; };
  dbs.forEach(function(s){ s.rows.forEach(function(x){ x.out = x.bad = false; }); });
  dbs.forEach(function(s, i){ dbs.slice(0, i).forEach(function(a, j){
    if (!a.all) return;
    var one = ours(s.rows, a), lo = '', hi = '', met = {}, m = at[j];
    if (one && s.all){
      s.rows.forEach(function(x){ if (a.all.has(atOf(x.rec))) met[key(x)] = 1; });
      s.all.forEach(function(t){ if (!a.all.has(t)) return; if (!lo || t < lo) lo = t; if (t > hi) hi = t; });
      if (Array.from(s.all).filter(function(t){ return t > hi; }).length < 3 && !Array.from(a.all).some(function(t){ return t > hi && t <= s.to; })) hi = '~';
    }
    if (!m){ m = at[j] = new Map(); a.rows.forEach(function(x){ var t = atOf(x.rec), l = m.get(t); if (l) l.push(x); else m.set(t, [x]); }); }
    s.rows.forEach(function(x){
      var t = atOf(x.rec), l = m.get(t) || [], z;
      if (!a.all.has(t)){ if (met[key(x)] && t > lo && t < hi) x.out = true; return; }
      z = l.filter(function(y){ return !!x.uid && y.uid === x.uid && unlike(y.who, x.who); });
      if (z.length){ z.concat(x).forEach(function(y){ y.bad = true; }); bad.add(t); } else if (!l.some(function(y){ return !unlike(y.who, x.who); })) x.out = true;
    });
  }); });
  return bad.size;
}
Past.prototype.all = function(){
  var me = this, by = new Map(), done = new Map(), days = [], num1 = {}, as = {}, drop = 0, csv = [], dbs = Object.keys(me.src).sort(function(a, b){ return me.src[b].at - me.src[a].at; }).map(function(f){ return me.src[f]; }).filter(function(s){ drop += s.drop || 0; return s.rows.length; });
  function root(u){ while (as[u]) u = as[u]; return u; }
  function take(l, no){
    l = l.filter(function(x){ return !x.bad; }).map(function(x){
      var a = pureOf(x.who.name), u = x.uid == null ? x.who.id : x.uid, nm = a.n + '/' + a.t, t = '|' + atOf(x.rec);
      return {x:x, old:!!x.out, k:nm + '/' + a.q, u:u ? 'i' + u + '|' + nm : 'l' + no + '|' + nm, p:x.who.phone || (u && num1[u + '|' + nm]) || '', is:[u && 'i' + u + t, a.n && 'n' + a.n + t, x.who.phone && 'p' + x.who.phone + t].filter(Boolean)};
    }).filter(function(y){ return y.p || y.k !== '//'; });
    // 같은 측정이 이미 있다: 아이디를 달리 적은 한 등록이다
    l.forEach(function(y){ y.is.some(function(s){ var z = done.get(s); if (z){ y.old = true; if (root(y.u) !== root(z)) as[root(y.u)] = root(z); } return !!z; }); });
    l.forEach(function(y){
      if (y.old || y.is.some(function(s){ return done.has(s); })) return;
      y.is.forEach(function(s){ done.set(s, y.u); }); days.push(y.x.rec.date);
      var k = y.p + '|' + y.k + (y.p ? '' : '|' + root(y.u)), o = by.get(k); if (!o) by.set(k, o = {n:y.x.who.name, p:y.p, u:y.p || root(y.u).charAt(0) === 'l' ? '' : mark(root(y.u)), r:[]}); o.r.push(y.x.rec);
    });
  }
  drop += settle(dbs);
  dbs.forEach(function(s){ s.rows.forEach(function(x){ if (x.bad || x.out) return; var k = x.uid + '|' + pureOf(x.who.name).n + '/' + pureOf(x.who.name).t; if (x.uid && x.who.phone && !num1[k]) num1[k] = x.who.phone; }); });   // 전에 번호 없이 등록했다가 나중에 적었다
  dbs.forEach(function(s, i){ take(s.rows, i); });
  Object.keys(me.csv).forEach(function(f){ csv = csv.concat(me.csv[f].rows); });
  dbs.forEach(function(s){ s.ours = ours(csv, s); });
  csv.forEach(function(x){ var t = atOf(x.rec); x.out = dbs.some(function(s){ return s.all && (s.all.has(t) || (s.ours && t >= s.from && t <= s.to)); }); });
  take(csv, 'c');
  days.sort(); return {by:by, n:days.length, from:days[0] || '', to:days[days.length - 1] || '', drop:drop};
};
// 자료 파일의 상태: 하나라도 읽었으면 '', 아니면 까닭(PAST_WHY)
Past.prototype.why = function(){ var me = this, l = Object.keys(me.src).map(function(f){ return me.src[f]; }); return l.some(function(x){ return x.rows.length; }) ? '' : l.length ? (l.filter(function(x){ return x.why === 'shape'; })[0] || l[0]).why : 'none'; };
Past.prototype.shape = function(){ var me = this, l = []; Object.keys(me.src).forEach(function(f){ if (me.src[f].shape) l = l.concat(path.basename(f), me.src[f].shape); }); return l; };
Past.prototype.step = async function(now){
  var me = this; now = now || Date.now();
  if (now - this.looked >= (this.soon ? PAST_ASK : PAST_LOOK)){ this.soon = false; this.looked = now; if (await this.look(now)) this.sum = null; }
  if (this.sum && now - this.asked < PAST_ASK) return;           // 못 올린 것도 1분에 한 번만 다시 해 본다
  if (!this.sum){ this.sum = this.all(); this.dirty = true; }
  this.asked = now;
  // 켜진 뒤로 아직 읽지 못한 자료 파일이 있으면 앞서 올린 것을 그대로 둔다: 반만 알고 올리면 이름이 같은 다른 사람이 있다는 것을 폰이 모른다
  if (Object.keys(this.src).some(function(f){ return me.src[f].hold; })){
    await this.box.turn(async function(){ var b = await me.box.read(); if (b.hs && (!b.hs.why || b.hs.why === 'busy')) return; b.hs = {n:0, from:'', to:'', why:'busy'}; await me.box.put(b); });
    return;
  }
  var w = (await this.box.get('-w')) || {}, devs = w.dev && typeof w.dev === 'object' ? w.dev : {}, want = {}, hw = {}, who = [], list = [], n = 0, each = PAST_EACH, sum = this.sum;
  Object.keys(devs).forEach(function(d){
    var x = devs[d]; if (!x || !Array.isArray(x.m) || !(x.at > now - PAST_DEV_DAYS * 86400000)) return;
    hw[d] = String(x.s || ''); x.m.slice(0, 5000).forEach(function(k){ want[k] = 1; });
  });
  var sig = JSON.stringify(hw); if (!this.dirty && sig === this.sent) return;
  this.dirty = true;
  sum.by.forEach(function(o){ if ((o.p && want[mark('p:' + o.p)]) || (o.n && want[mark('n:' + pureName(o.n))])) who.push(o); });
  // 번호 없이 등록한 같은 이름이 여럿이면 누구인지 알 수 없다: 그런 사람들이 있다는 것만 알린다(마지막 측정 하나씩)
  var regs = {}; who.forEach(function(o){ if (o.u){ var a = pureOf(o.n); o.g = a.n + '/' + a.t; regs[o.g] = (regs[o.g] || 0) + 1; } });
  // 너무 많으면 사람마다 오래된 것부터 뺀다
  while (each > 20 && who.reduce(function(n, o){ return n + Math.min(each, o.r.length); }, 0) > PAST_MAX) each = each >> 1;
  who.forEach(function(o){
    var l = o.r.slice().sort(function(a, b){ var p = a.date + a.time, q = b.date + b.time; return p < q ? 1 : p > q ? -1 : 0; }).slice(0, o.u && regs[o.g] > 1 ? 1 : each), x = {n:o.n, p:o.p};
    n += l.length; if (o.u) x.u = o.u;
    list.push(Object.assign(x, {r:l.map(function(r){ return [r.date, r.time].concat(VALS.map(function(k){ return r[k] == null ? null : r[k]; })); })}));
  });
  list.sort(function(a, b){ return a.p + a.n + (a.u || '') < b.p + b.n + (b.u || '') ? -1 : 1; });
  var h = list.length ? crypto.createHash('sha1').update(JSON.stringify(list)).digest('hex').slice(0, 16) : '', why = this.why(), box = await this.box.read(), hs = {n:sum.n, from:sum.from, to:sum.to};
  if ((box.h || '') !== h){ await this.box.put({v:1, h:h, people:list}, '-h'); log('지난 기록', n, '건을 PT 앱에 보냄(사람', list.length + '명' + (each < PAST_EACH ? ', 한 사람에 최근 ' + each + '건까지' : '') + ')'); }
  if (why){ hs.why = why; if (why === 'shape') hs.t = this.shape().join('\n').slice(0, 12000); }
  if ((box.h || '') !== h || JSON.stringify(box.hs) !== JSON.stringify(hs) || JSON.stringify(box.hw) !== sig) await this.box.turn(async function(){ box = await me.box.read(); box.h = h; box.hs = hs; box.hw = hw; await me.box.put(box); });
  this.sent = sig; this.dirty = false;
};
// 설치 창에 보이는 줄. 칸을 알아보지 못했으면 표와 칸의 이름을 파일에 적어 둔다
var SHAPE = path.join(DIR, '인바디_자료_모양.txt');
async function checkPast(cfg){
  var p = new Past(cfg, null), out = [], s, why, m = function(d){ return d.slice(0, 7); };
  await p.look(Date.now() + PAST_QUIET * 2); s = p.all(); why = p.why();
  if (s.n) out.push('지난 기록: ' + s.n.toLocaleString('ko-KR') + '건 (' + m(s.from) + ' ~ ' + m(s.to) + ')');
  if (s.drop) out.push('누구의 것인지 분명하지 않아 뺀 측정: ' + s.drop.toLocaleString('ko-KR') + '건');
  if (why){ out.push('[주의] ' + PAST_WHY[why]); if (why !== 'busy') out.push('다른 PC 에서 백업해 가져온 측정은 올라가지 않습니다.'); }
  if (why === 'shape'){ fs.writeFileSync(SHAPE, '\uFEFF' + p.shape().join('\r\n') + '\r\n'); out.push('이 폴더의 ' + path.basename(SHAPE) + ' 파일을 보내 주세요. 회원 이름과 측정값은 들어 있지 않습니다.'); }
  return out;
}

// ---------------- 감시 ----------------
// targets: {golf: Server|null, pt: PtBox|null}. 옛 호출 tick(cfg, sv, st, firstRun) 도 그대로 받는다(golf 만).
async function tick(cfg, targets, st, firstRun){
  if (targets && !('golf' in targets) && !('pt' in targets)) targets = {golf:targets, pt:null};
  var golf = targets.golf || null, pt = targets.pt || null;
  st.pt = st.pt || {};
  var dirs = [].concat(cfg.watchDir || cfg.watchDirs || []).filter(Boolean);
  var files = [];
  dirs.forEach(function(d){ files = files.concat(listCsv(d, cfg.subfolders === false ? 0 : 2)); });
  for (var i = 0; i < files.length; i++){
    var f = files[i], s;
    try{ s = fs.statSync(f); }catch(e){ continue; }
    var sig = s.size + ':' + Math.floor(s.mtimeMs);
    if (st.files[f] === sig) continue;
    if (Date.now() - s.mtimeMs < 3000) continue;      // 아직 쓰는 중일 수 있음 → 다음 차례
    var res; try{ res = readFileRows(f, cfg.columns); }catch(e){ log('⚠️ 읽기 실패', path.basename(f), e.message); st.files[f] = sig; continue; }
    if (res.error){ if (!st.bad || !st.bad[f]){ log('⚠️', path.basename(f), res.error, '— 칸 이름:', (res.header || []).join(' | ')); st.bad = st.bad || {}; st.bad[f] = 1; } st.files[f] = sig; continue; }
    var sent = 0, waiting = 0, failed = 0, ptNew = [];
    for (var j = 0; j < res.rows.length; j++){
      var it = res.rows[j];
      // 처음 켤 때 이미 있던 옛 측정은 올리지 않는다(processExisting 이 true 면 올림)
      if (firstRun && !cfg.processExisting){
        if (!st.rows[it.key]) st.rows[it.key] = 'skip:' + new Date().toISOString();
        if (!st.pt[it.key]) st.pt[it.key] = 'skip';
        continue;
      }
      if (golf && !st.rows[it.key]){
        try{ var how = await upload(golf, it); st.rows[it.key] = new Date().toISOString(); if (how.indexOf('대기함') === 0) waiting++; else sent++; log('✓', it.rec.date, it.rec.time || '', '체중', it.rec.w, '→', how); }
        catch(e){ failed++; log('✗ 올리기 실패(다음 차례에 다시):', e.message); break; }
      }
      if (pt && !st.pt[it.key]) ptNew.push(it);
    }
    if (pt && ptNew.length){
      try{
        var n = await pt.add(ptNew.map(ptItem));
        ptNew.forEach(function(x){ st.pt[x.key] = new Date().toISOString(); log('✓', x.rec.date, x.rec.time || '', '체중', x.rec.w, '→ PT 앱 받은편지함'); });
        log('PT 받은편지함', ptNew.length, '건 추가 · 보관', n, '건');
      }catch(e){ failed++; log('✗ PT 받은편지함 실패(다음 차례에 다시):', e.message); }
    }
    if (!failed) st.files[f] = sig;
    if (sent || waiting) log('파일', path.basename(f), '· 회원 기록', sent, '· 대기함', waiting);
    saveState(st);
  }
}

// ---------------- 확인 (설치 창에 보이는 몇 줄) ----------------
// 서버에 묻거나 보내지 않는다. 창을 사진으로 찍어 보낼 수 있으니 회원 이름·번호·측정값은 적지 않는다.
var HEADISH = /이름|성명|체중|몸무게|날짜|일자|일시|측정|검사|번호|name|weight|date|time|phone|mobile/i;
var SHOWN = [['w', '체중'], ['smm', '골격근량'], ['pbf', '체지방률'], ['name', '이름']];
function checkup(cfg){
  var out = [], to = [];
  if (cfg.SUPABASE_URL && keyOrEmpty(cfg.SUPABASE_ANON_KEY) && cfg.golf !== false) to.push('피티앤골프 앱');
  if (new PtBox(cfg).ok()) to.push('PT 수업일지 앱');
  out.push('지점: ' + (cfg.branch || '(적혀 있지 않음)'));
  out.push('보내는 앱: ' + (to.join(', ') || '없음'));
  if (!to.length) out.push('[주의] 보낼 앱이 정해지지 않았습니다.');
  var dirs = [].concat(cfg.watchDir || cfg.watchDirs || []).filter(Boolean), last = null, n = 0;
  if (!dirs.length) out.push('[주의] 인바디 폴더가 정해지지 않았습니다.');
  dirs.forEach(function(d){
    var there = fs.existsSync(d);
    out.push('인바디 폴더: ' + d);
    if (!there){ out.push('[주의] 이 폴더가 없습니다. 인바디 프로그램이 측정 파일을 저장하는 폴더를 확인해야 합니다.'); return; }
    listCsv(d, cfg.subfolders === false ? 0 : 2).forEach(function(f){
      var s; try{ s = fs.statSync(f); }catch(e){ return; }
      n++; if (!last || s.mtimeMs > last.t) last = {f:f, t:s.mtimeMs};
    });
  });
  if (!last){ if (dirs.some(function(d){ return fs.existsSync(d); })) out.push('[주의] 아직 측정 파일이 없습니다. 인바디를 한 번 잰 뒤에도 그대로면 인바디 프로그램에서 파일 저장을 켜야 합니다.'); return out; }
  out.push('측정 파일: ' + n + '개, 가장 최근 ' + new Date(last.t).toLocaleString('sv-SE').slice(0, 16));
  var res; try{ res = readFileRows(last.f, cfg.columns); }catch(e){ res = {error:e.message, header:[]}; }
  if (res.error || !res.rows.length){
    out.push('[주의] 가장 최근 파일을 읽지 못했습니다.');
    var head = (res.header || []).map(function(h){ return String(h).trim(); }).filter(Boolean);
    out.push(head.some(function(h){ return HEADISH.test(h); }) ? '칸 이름: ' + head.join(' | ') : '첫 줄에 칸 이름이 없습니다.');
    return out;
  }
  var miss = SHOWN.filter(function(x){ return res.map[x[0]] == null; }).map(function(x){ return x[1]; });
  if (res.map.phone == null && res.map.id == null) miss.push('휴대폰 번호');
  out.push('가장 최근 파일: 읽었습니다.' + (miss.length ? ' 없는 칸: ' + miss.join(', ') : ''));
  if (!res.rows[res.rows.length - 1].who.phone) out.push('[주의] 가장 최근 측정에 휴대폰 번호가 없습니다. 인바디를 잴 때 휴대폰 번호를 넣어야 회원에게 바로 들어갑니다.');
  return out;
}

async function main(){
  var argv = process.argv.slice(2);
  var cfg = loadConfig() || {};
  if (argv[0] === '--check'){
    checkup(cfg).forEach(function(l){ console.log('  ' + l); });
    if (new PtBox(cfg).ok()) try{ (await checkPast(cfg)).forEach(function(l){ console.log('  ' + l); }); }catch(e){ console.log('  [주의] 지난 기록을 읽지 못했습니다: ' + e.message); }
    return;
  }
  if (argv[0] === '--code'){
    if (!parsePtCode(cfg.PT_INBOX)){ process.exitCode = 1; return; }
    if (!fs.existsSync(CODE)){ try{ writeCode(cfg); }catch(e){ console.log('❌ 연결 코드 파일을 만들지 못함:', e.message); process.exitCode = 1; } }
    return;
  }
  if (argv[0] === '--test'){
    var f = argv[1]; if (!f || !fs.existsSync(f)){ console.log('사용법: node inbody-agent.js --test 파일.csv'); process.exit(1); }
    var res = readFileRows(f, cfg.columns);
    if (res.error){ console.log('❌', res.error); console.log('첫 줄 칸 이름:', (res.header || []).join(' | ')); process.exit(2); }
    console.log('칸 연결 (항목 → CSV 칸 이름):');
    Object.keys(ALIASES).forEach(function(k){ console.log('  ' + k.padEnd(9) + '→ ' + (res.map[k] != null ? res.header[res.map[k]] : '(없음)')); });
    console.log('\n읽은 측정 ' + res.rows.length + '건 (최근 5건, 서버에 올리지 않음):');
    res.rows.slice(-5).forEach(function(x){ var r = x.rec; console.log('  ' + r.date + ' ' + (r.time || '') + '  번호끝 ' + (x.who.phone ? x.who.phone.slice(-4) : '없음') + '  체중 ' + r.w + ' 골격근 ' + (r.smm == null ? '-' : r.smm) + ' 체지방률 ' + (r.pbf == null ? '-' : r.pbf) + ' BMI ' + (r.bmi == null ? '-' : r.bmi) + ' 점수 ' + (r.score == null ? '-' : r.score)); });
    process.exit(0);
  }
  if (argv[0] === '--pt-check'){
    var pb = new PtBox(cfg);
    if (!pb.ok()){ console.log('❌ config.json 의 PT_INBOX(NGIB1.로 시작) 와 R2_WORKER_URL 을 확인하세요'); process.exit(1); }
    try{ var bx = await pb.read(); console.log('PT 받은편지함 읽기 성공 · ' + bx.items.length + '건 · 지점 ' + (bx.branch || '-') + ' · 마지막 쓰기 ' + (bx.at || '-')); process.exit(0); }
    catch(e){ console.log('❌', e.message); process.exit(2); }
  }
  if (argv[0] === '--backfill' || argv[0] === '--backfill-check'){
    if (!cfg.SUPABASE_URL || !keyOrEmpty(cfg.SUPABASE_ANON_KEY)){ log('🚨 config.json 의 SUPABASE_URL / SUPABASE_ANON_KEY 가 비어 있음'); process.exit(1); }
    var bpaths = argv.slice(1).filter(Boolean);
    if (!bpaths.length) bpaths = [].concat(cfg.watchDir || cfg.watchDirs || []).filter(Boolean);
    if (!bpaths.length){ log('🚨 넣을 폴더가 없음 — config.json 의 watchDir 또는 폴더 경로를 주세요'); process.exit(1); }
    try{ var out = await backfill(new Server(cfg), cfg, bpaths, argv[0] === '--backfill'); process.exit(out.failed ? 3 : 0); }
    catch(e){ log('🚨', e.message); process.exit(2); }
  }
  log('===== 인바디 자동 업로드 v' + INBODY_AGENT_VERSION + ' 시작 =====');
  ensurePtCode(cfg);
  var useGolf = !!(cfg.SUPABASE_URL && keyOrEmpty(cfg.SUPABASE_ANON_KEY)) && cfg.golf !== false;
  var ptBox = String(cfg.PT_INBOX || '').trim() ? new PtBox(cfg) : null;
  if (ptBox && !ptBox.ok()){ log('🚨 PT_INBOX 또는 R2_WORKER_URL 형식이 맞지 않음 — PT 앱으로 보내지 않음'); ptBox = null; }
  log('보낼 곳:', (useGolf ? '피티앤골프 앱' : '') + (useGolf && ptBox ? ' + ' : '') + (ptBox ? 'PT 수업일지 앱' + (cfg.branch ? '(' + cfg.branch + ')' : '') : '') || '(없음)');
  if (!useGolf && !ptBox){ log('🚨 보낼 곳이 없음 — config.json 의 SUPABASE_URL·SUPABASE_ANON_KEY(피티앤골프 앱) 또는 PT_INBOX(PT 앱)를 넣으세요'); }
  var dirs = [].concat(cfg.watchDir || cfg.watchDirs || []).filter(Boolean);
  if (!dirs.length) log('🚨 config.json 의 watchDir(인바디 CSV 저장 폴더)가 비어 있음');
  dirs.forEach(function(d){ log('감시 폴더:', d, fs.existsSync(d) ? '' : '(❗ 폴더 없음)'); });
  var sv = useGolf ? new Server(cfg) : null;
  var st = loadState();
  var firstRun = !fs.existsSync(STATE);
  // 이미 쓰던 PC 에 PT 받은편지함을 처음 켰을 때: 그동안 처리한 측정은 PT 로 다시 보내지 않는다
  if (ptBox && !firstRun && !st.ptOn){ st.pt = st.pt || {}; Object.keys(st.rows).forEach(function(k){ if (!st.pt[k]) st.pt[k] = 'pre'; }); st.ptOn = new Date().toISOString(); saveState(st); }
  else if (ptBox && !st.ptOn){ st.ptOn = new Date().toISOString(); }
  var every = Math.max(5, +cfg.intervalSec || 10) * 1000;
  var past = ptBox ? new Past(cfg, ptBox) : null, pastErr = '', pastOn = false;
  var lastBeat = 0;
  try{ fs.writeFileSync(ON, 'v' + INBODY_AGENT_VERSION + ' ' + new Date().toLocaleString('sv-SE') + '\n'); }catch(e){}
  for (;;){
    if (fs.existsSync(STOP)){ log('중지 요청 → 종료'); process.exit(0); }   // 플래그는 런처(start-hidden.vbs)가 지우고 재시작하지 않음
    try{ await tick(cfg, {golf:sv, pt:ptBox}, st, firstRun); }catch(e){ log('⚠️', e.message); }
    if (firstRun){ firstRun = false; saveState(st); log('처음 실행 — 이미 있던 측정은 건너뜀(이후 새 측정만 올림)'); }
    // 지난 기록은 기다리지 않는다: 그 파일을 주고받는 것이 늦어도 새로 잰 것은 제때 올라간다
    if (past && !pastOn){ pastOn = true; past.step().then(function(){ pastErr = ''; }, function(e){ if (pastErr !== e.message) log('⚠️ 지난 기록(다음 차례에 다시):', pastErr = e.message); }).then(function(){ pastOn = false; }); }
    if (Date.now() - lastBeat > 30 * 60000){ lastBeat = Date.now(); log('감시 중 · 처리한 측정 누적', Object.keys(st.rows).length); }
    for (var w = 0; w < every && !fs.existsSync(STOP); w += 2000) await new Promise(function(r){ setTimeout(r, Math.min(2000, every - w)); });   // 중지 요청은 2초마다 본다
  }
}
if (require.main === module) main();
module.exports = {checkPast:checkPast, Past:Past, Mdb:Mdb, rc4:rc4, dbRows:dbRows, dbShape:dbShape, findMdb:findMdb, mark:mark, pureName:pureName, pureOf:pureOf, LATE:LATE, checkup:checkup, writeCode:writeCode, parseCsv:parseCsv, decode:decode, mapColumns:mapColumns, findHeader:findHeader, readRow:readRow, readFileRows:readFileRows, parseWhen:parseWhen, matchMember:matchMember, matchStrict:matchStrict, backfill:backfill, digits:digits, upload:upload, Server:Server, tick:tick, PtBox:PtBox, ptSeal:ptSeal, ptOpen:ptOpen, parsePtCode:parsePtCode, newPtCode:newPtCode, ptItem:ptItem, ensurePtCode:ensurePtCode, loadConfig:loadConfig, _cache:function(){ return _cache; }};
