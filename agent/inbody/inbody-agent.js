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
//   · 회원 연결은 PT 앱(트레이너 폰)이 한다: 번호가 같은 회원이 1명이고 '건강 관련 내용 기록' 동의가 있으면 자동,
//     아니면 앱의 인바디 대기함에서 트레이너가 고른다. 이 PC 는 PT 회원 명단을 모른다.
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
//   node inbody-agent.js --check         → 어느 앱으로 보내는지, 인바디 폴더와 가장 최근 파일이 읽히는지 몇 줄로 보여 줌(설치 창이 부름)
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
var INBODY_AGENT_VERSION = 3;

var fs = require('fs');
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
// 암호화: AES-256-GCM, 추가 인증 자료 = 'NGIB1:' + id (다른 받은편지함 파일과 바꿔치기 방지). ct = 암호문 + 인증 태그(브라우저 WebCrypto 와 같은 모양)
function ptSeal(pc, obj){
  var iv = crypto.randomBytes(12);
  var c = crypto.createCipheriv('aes-256-gcm', pc.key, iv); c.setAAD(Buffer.from('NGIB1:' + pc.id));
  var ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final(), c.getAuthTag()]);
  return {v:1, iv:b64u(iv), ct:b64u(ct)};
}
function ptOpen(pc, box){
  if (!box || box.v !== 1 || !box.iv || !box.ct) throw new Error('받은편지함 형식이 다름');
  var iv = unb64u(box.iv), all = unb64u(box.ct);
  if (iv.length !== 12 || all.length < 17) throw new Error('받은편지함 형식이 다름');
  var d = crypto.createDecipheriv('aes-256-gcm', pc.key, iv); d.setAAD(Buffer.from('NGIB1:' + pc.id)); d.setAuthTag(all.slice(all.length - 16));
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
PtBox.prototype.addr = function(){ return this.url + '/pti/' + this.pc.id + '.json'; };
PtBox.prototype.read = async function(){
  var r = await fetch(this.addr() + '?t=' + Date.now(), {cache:'no-store'});
  if (r.status === 404) return {v:1, branch:this.branch, items:[]};
  if (!r.ok) throw new Error('받은편지함 읽기 ' + r.status);
  var o = ptOpen(this.pc, await r.json());
  if (!o || !Array.isArray(o.items)) throw new Error('받은편지함 내용이 이상함');
  return o;
};
// 새 측정을 더해 다시 쓴다. 읽기에 실패하면 쓰지 않는다(남의 기록을 지우지 않게).
PtBox.prototype.add = async function(items){
  var box = await this.read(), have = {};
  box.items.forEach(function(x){ if (x && x.k) have[x.k] = 1; });
  items.forEach(function(x){ if (!have[x.k]){ box.items.push(x); have[x.k] = 1; } });
  var cut = new Date(Date.now() - PT_KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  box.items = box.items.filter(function(x){ return x && x.rec && x.rec.date >= cut; })
    .sort(function(a, b){ var p = a.rec.date + (a.rec.time || ''), q = b.rec.date + (b.rec.time || ''); return p < q ? -1 : p > q ? 1 : 0; })
    .slice(-PT_KEEP_MAX);
  box.v = 1; box.branch = this.branch; box.at = new Date().toISOString();
  var h = {'Content-Type':'application/json'}; if (this.key) h['X-API-Key'] = this.key;
  var r = await fetch(this.addr(), {method:'PUT', headers:h, body:JSON.stringify(ptSeal(this.pc, box))});
  if (!r.ok) throw new Error('받은편지함 쓰기 ' + r.status + ' ' + (await r.text()).slice(0, 120) + (r.status === 400 ? ' — 저장 서버(워커)를 새 코드로 배포했는지 확인' : ''));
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
  if (argv[0] === '--check'){ checkup(cfg).forEach(function(l){ console.log('  ' + l); }); return; }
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
  var lastBeat = 0;
  try{ fs.writeFileSync(ON, 'v' + INBODY_AGENT_VERSION + ' ' + new Date().toLocaleString('sv-SE') + '\n'); }catch(e){}
  for (;;){
    if (fs.existsSync(STOP)){ log('중지 요청 → 종료'); process.exit(0); }   // 플래그는 런처(start-hidden.vbs)가 지우고 재시작하지 않음
    try{ await tick(cfg, {golf:sv, pt:ptBox}, st, firstRun); }catch(e){ log('⚠️', e.message); }
    if (firstRun){ firstRun = false; saveState(st); log('처음 실행 — 이미 있던 측정은 건너뜀(이후 새 측정만 올림)'); }
    if (Date.now() - lastBeat > 30 * 60000){ lastBeat = Date.now(); log('감시 중 · 처리한 측정 누적', Object.keys(st.rows).length); }
    for (var w = 0; w < every && !fs.existsSync(STOP); w += 2000) await new Promise(function(r){ setTimeout(r, Math.min(2000, every - w)); });   // 중지 요청은 2초마다 본다
  }
}
if (require.main === module) main();
module.exports = {checkup:checkup, writeCode:writeCode, parseCsv:parseCsv, decode:decode, mapColumns:mapColumns, findHeader:findHeader, readRow:readRow, readFileRows:readFileRows, parseWhen:parseWhen, matchMember:matchMember, matchStrict:matchStrict, backfill:backfill, digits:digits, upload:upload, Server:Server, tick:tick, PtBox:PtBox, ptSeal:ptSeal, ptOpen:ptOpen, parsePtCode:parsePtCode, newPtCode:newPtCode, ptItem:ptItem, ensurePtCode:ensurePtCode, loadConfig:loadConfig, _cache:function(){ return _cache; }};
