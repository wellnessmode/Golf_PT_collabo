// ============ 인바디 기록 (v10.02) ============
// 회원별 인바디 측정 결과를 회차별로 쌓아 두고 첫 측정 → 최근 측정 변화를 본다.
//
// 저장 위치 — DB 표·칸을 새로 만들지 않는다 (Supabase 에서 SQL 을 실행할 필요 없음)
//  · 기록 1건 = assessments 표의 행 1개. item_key 'inbody_<기록id>', result '인바디'(지운 기록은 '삭제'),
//    note 에 기록 내용(JSON). 체형 평가 14항목과 같은 표지만 화면·점수 계산은 ASSESSMENT_ITEMS 만 보므로 섞이지 않는다.
//  · 기록 보관 동의 = 같은 표의 item_key 'inbody_consent' 행 (회원 data 칸은 저장할 때마다 정해진 항목만 다시 써서 못 씀).
//  · 지우기는 행을 없애지 않고 '삭제' 표시로 덮어쓴다 — 다른 기기에 남은 옛 사본이 머지 때 되살리지 않게.
//  · 공용 PC 자동 업로드(agent/inbody)가 회원을 못 찾은 결과는 reports 표의 member_id='inbody_inbox' 행으로
//    들어온다(관리자 알림이 member_id='notice' 로 쓰는 것과 같은 방식). 직원이 [인바디 대기함]에서 회원에게 넣는다.
//
// 보는 사람 — 프로·트레이너(담당 회원)·관리자. 인포데스크 화면에는 나오지 않는다(건강 정보).

var INBODY_FIELDS = [
  {k:'w',     label:'체중',        unit:'kg',   dec:1, good:0},
  {k:'smm',   label:'골격근량',    unit:'kg',   dec:1, good:1},
  {k:'bfm',   label:'체지방량',    unit:'kg',   dec:1, good:-1},
  {k:'pbf',   label:'체지방률',    unit:'%',    dec:1, good:-1},
  {k:'bmi',   label:'BMI',         unit:'',     dec:1, good:0},
  {k:'bmr',   label:'기초대사량',  unit:'kcal', dec:0, good:0},
  {k:'vfl',   label:'내장지방레벨',unit:'',     dec:0, good:-1},
  {k:'score', label:'인바디 점수', unit:'점',   dec:0, good:1}
];
var INBODY_PREFIX = 'inbody_';
var INBODY_CONSENT_KEY = 'inbody_consent';
var INBODY_INBOX = 'inbody_inbox';

function inbodyRole(){ return S.currentRole==='pro' || S.currentRole==='trainer' || S.currentRole==='admin'; }
function _ibParse(v){ try{ var o=JSON.parse(v&&v.note||''); return (o&&typeof o==='object')?o:null; }catch(e){ return null; } }
function _ibNum(x){ if(x===''||x==null) return null; var n=parseFloat(String(x).replace(/,/g,'')); return isFinite(n)?n:null; }
function _ibFmt(n, dec){ if(n==null) return ''; return Number(n).toFixed(dec).replace(/\.0+$/,'').replace(/(\.\d*?)0+$/,'$1'); }

// 회원의 기록 목록 (지운 것 제외) — 최근 측정이 앞
function inbodyRecords(mid){
  var a=(S.assessments||{})[mid]||{}, out=[];
  Object.keys(a).forEach(function(k){
    if(k.indexOf(INBODY_PREFIX)!==0 || k===INBODY_CONSENT_KEY) return;
    var r=_ibParse(a[k]); if(!r || r.del) return;
    r.id=k.slice(INBODY_PREFIX.length); out.push(r);
  });
  out.sort(function(x,y){ var a1=(x.date||'')+(x.time||''), b1=(y.date||'')+(y.time||''); return a1<b1?1:a1>b1?-1:0; });
  return out;
}
function inbodyConsent(mid){ var a=(S.assessments||{})[mid]||{}; var c=_ibParse(a[INBODY_CONSENT_KEY]); return (c&&c.ok)?c:null; }

// ---------- 회원 화면 카드 ----------
function renderInbodyCard(mid){
  if(!mid || !inbodyRole()) return '';
  var m=(S.members||[]).find(function(x){return x.id===mid;}); if(!m || m.ownerWatch) return '';
  var recs=inbodyRecords(mid), last=recs[0], first=recs[recs.length-1];
  var open=!!S.inbodyOpen;
  var head='<div class="section-header'+(open?' open':'')+'" onclick="toggleInbody()"><div class="section-label"><div class="dot dot-ib"></div>인바디<span class="sec-count">('+recs.length+'회)'+(last?' · 최근 '+esc(last.date):'')+'</span></div><div class="chevron">▼</div></div>';
  // 접힌 상태에서도 최근 값 한 줄
  var peek='';
  if(!open && last){
    peek='<div class="ib-peek">'+['w','smm','pbf'].map(function(k){ var f=INBODY_FIELDS.find(function(x){return x.k===k;}); var v=_ibNum(last[k]); return v==null?'':'<span>'+f.label+' <b>'+_ibFmt(v,f.dec)+'</b>'+f.unit+'</span>'; }).filter(Boolean).join('')+'</div>';
  }
  if(!open) return '<div class="section-card ib-card">'+head+peek+'</div>';
  var body='';
  body+='<div class="ib-actions"><button class="btn primary ib-add" onclick="openInbodyAdd()">+ 인바디 기록</button>'
      +(inbodyConsent(mid)?'<span class="ib-consent ok">기록 보관 동의 '+esc(inbodyConsent(mid).date||'')+'</span>':'<span class="ib-consent">기록 보관 동의 전 — 첫 기록 때 확인</span>')+'</div>';
  if(!recs.length){
    body+='<div class="empty-state">인바디 기록이 없습니다<br><span class="empty-sub">위 [+ 인바디 기록]으로 측정 결과를 넣거나, 3호점 공용 PC 자동 업로드를 켜면 자동으로 들어옵니다</span></div>';
  } else {
    if(recs.length>1) body+=_ibChangeBox(first, last);
    body+='<div class="ib-table-wrap"><table class="ib-table"><thead><tr><th class="ib-date">측정일</th>'+INBODY_FIELDS.map(function(f){return '<th>'+f.label+(f.unit?'<small>'+f.unit+'</small>':'')+'</th>';}).join('')+'<th class="ib-act"></th></tr></thead><tbody>'
      +recs.map(function(r,i){
        var prev=recs[i+1];
        return '<tr><td class="ib-date"><b>'+esc(r.date||'')+'</b>'+(r.stage?'<span class="ib-stage">'+esc(stageLabel(r.stage)||'')+'</span>':'')+(r.src==='auto'?'<span class="ib-src">자동</span>':'')+'</td>'
          +INBODY_FIELDS.map(function(f){ var v=_ibNum(r[f.k]); if(v==null) return '<td class="ib-na">-</td>'; var d=(prev&&_ibNum(prev[f.k])!=null)?v-_ibNum(prev[f.k]):null; return '<td>'+_ibFmt(v,f.dec)+(d!=null&&Math.abs(d)>=Math.pow(10,-f.dec)/2?_ibDelta(d,f,true):'')+'</td>'; }).join('')
          +'<td class="ib-act"><button class="small-btn edit" onclick="openInbodyEdit(\''+safeId(r.id)+'\')">수정</button></td></tr>'
          +(r.memo?'<tr class="ib-memo-row"><td colspan="'+(INBODY_FIELDS.length+2)+'">메모: '+esc(r.memo)+(r.by?' · '+esc(r.by):'')+'</td></tr>':'');
      }).join('')+'</tbody></table></div>';
  }
  return '<div class="section-card ib-card">'+head+body+'</div>';
}
function _ibDelta(d, f, small){
  var cls = !f.good ? 'ib-d' : ((d>0)===(f.good>0) ? 'ib-d up-good' : 'ib-d up-bad');
  return '<span class="'+cls+(small?' sm':'')+'">'+(d>0?'▲':'▼')+_ibFmt(Math.abs(d),f.dec)+'</span>';
}
function _ibChangeBox(first, last){
  var cells=INBODY_FIELDS.filter(function(f){ return _ibNum(first[f.k])!=null && _ibNum(last[f.k])!=null; }).slice(0,6).map(function(f){
    var a=_ibNum(first[f.k]), b=_ibNum(last[f.k]), d=b-a;
    return '<div class="ib-ch"><div class="ib-ch-l">'+f.label+'</div><div class="ib-ch-v">'+_ibFmt(a,f.dec)+' → <b>'+_ibFmt(b,f.dec)+'</b>'+(f.unit?' '+f.unit:'')+'</div>'+(Math.abs(d)>=Math.pow(10,-f.dec)/2?_ibDelta(d,f,false):'<span class="ib-d">변화 없음</span>')+'</div>';
  }).join('');
  if(!cells) return '';
  return '<div class="ib-change"><div class="ib-change-h">첫 측정 '+esc(first.date||'')+' → 최근 '+esc(last.date||'')+'</div><div class="ib-change-grid">'+cells+'</div><div class="ib-legend">초록 = 좋아진 쪽(골격근·점수 늘어남, 체지방·내장지방 줄어듦) · 빨강 = 반대 · 회색 = 방향 판단 없음</div></div>';
}
function toggleInbody(){ S.inbodyOpen=!S.inbodyOpen; render(); }

// ---------- 입력 창 ----------
function openInbodyAdd(prefill){
  var mid=S.selectedMember; if(!mid || !inbodyRole()) return;
  S.inbodyEdit=Object.assign({id:'', date:today(), time:'', stage:'', memo:'', consentOk:!!inbodyConsent(mid), by:S.currentUser||''}, prefill||{});
  render();
}
function openInbodyEdit(id){
  var mid=S.selectedMember; if(!mid) return;
  var r=inbodyRecords(mid).find(function(x){return x.id===id;}); if(!r) return;
  var e={id:id, date:r.date||'', time:r.time||'', stage:r.stage||'', memo:r.memo||'', consentOk:true, by:r.by||'', src:r.src||'manual', ext:r.ext||null, createdAt:r.createdAt||''};
  INBODY_FIELDS.forEach(function(f){ e[f.k]=(r[f.k]==null?'':String(r[f.k])); });
  S.inbodyEdit=e; render();
}
function closeInbody(){ S.inbodyEdit=null; render(); }
function inbodySet(k, v){ if(!S.inbodyEdit) return; S.inbodyEdit[k]=v; if(k==='stage'||k==='consentOk') render(); }

function renderInbodyModal(){
  var e=S.inbodyEdit; if(!e) return '';
  var mid=S.selectedMember, m=(S.members||[]).find(function(x){return x.id===mid;});
  var needConsent=!inbodyConsent(mid);
  return '<div class="modal-overlay" onclick="if(event.target===this)closeInbody()"><div class="modal ib-modal">'
    +'<div class="modal-title">'+(e.id?'인바디 기록 수정':'인바디 기록 추가')+' — '+(m?esc(m.name)+' 회원님':'')+'</div>'
    +'<div class="member-info-row"><div class="form-group"><label class="form-label">측정일</label><input type="date" class="form-input" value="'+esc(e.date)+'" onchange="inbodySet(\'date\',this.value)"></div>'
    +'<div class="form-group"><label class="form-label">분석 회차 (선택)</label><div class="radio-group">'
      +[['','없음']].concat(ANALYSIS_STAGES.map(function(s){return [s.key,s.label];})).map(function(s){return '<div class="radio-opt'+(e.stage===s[0]?' sel-ib':'')+'" onclick="inbodySet(\'stage\',\''+s[0]+'\')">'+s[1]+'</div>';}).join('')
    +'</div></div></div>'
    +'<div class="ib-form-grid">'+INBODY_FIELDS.map(function(f){ return '<div class="form-group"><label class="form-label">'+f.label+(f.unit?' <small>('+f.unit+')</small>':'')+'</label><input class="form-input" inputmode="decimal" value="'+esc(e[f.k]||'')+'" oninput="inbodySet(\''+f.k+'\',this.value)" placeholder="-"></div>'; }).join('')+'</div>'
    +'<div class="form-hint">결과지에 있는 값만 넣으면 됩니다. 빈 칸은 저장하지 않습니다.</div>'
    +'<div class="form-group"><label class="form-label">메모</label><input class="form-input" value="'+esc(e.memo||'')+'" oninput="inbodySet(\'memo\',this.value)" placeholder="예: 식사 후 측정"></div>'
    +(needConsent?'<label class="ib-consent-check'+(e.consentOk?' on':'')+'"><input type="checkbox" '+(e.consentOk?'checked':'')+' onchange="inbodySet(\'consentOk\',this.checked)"> 회원이 인바디 결과를 앱에 기록·보관하는 데 동의했습니다 <small>(처음 한 번만 · 기록한 직원 이름과 날짜가 남습니다)</small></label>':'')
    +'<div class="modal-actions">'
      +(e.id?'<button class="btn danger" onclick="deleteInbody(\''+safeId(e.id)+'\')">삭제</button><span style="flex:1"></span>':'')
      +'<button class="btn" onclick="closeInbody()">취소</button><button class="btn primary" onclick="saveInbody()">'+(e.id?'수정 저장':'기록 저장')+'</button></div>'
    +'</div></div>';
}

// 기록 객체(저장용) 만들기 — 숫자 칸 검사 포함. 오류면 문자열
function _ibBuild(e){
  if(!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return '측정일을 넣어 주세요';
  var rec={v:1, date:e.date, time:e.time||'', stage:(e.stage==='first'||e.stage==='mid'||e.stage==='last')?e.stage:'',
    memo:String(e.memo||'').trim().slice(0,200), by:e.by||S.currentUser||'', src:e.src||'manual'};
  var n=0, bad='';
  INBODY_FIELDS.forEach(function(f){
    var raw=String(e[f.k]==null?'':e[f.k]).trim(); if(!raw) return;
    var v=_ibNum(raw); if(v==null || v<0 || v>2000){ bad=bad||f.label; return; }
    rec[f.k]=Math.round(v*Math.pow(10,f.dec))/Math.pow(10,f.dec); n++;
  });
  if(bad) return bad+' 값이 숫자가 아닙니다';
  if(!n) return '측정값을 하나 이상 넣어 주세요';
  if(e.ext) rec.ext=e.ext;
  rec.createdAt=e.createdAt||new Date().toISOString();
  rec.updatedAt=new Date().toISOString(); rec.updatedBy=S.currentUser||'';
  return rec;
}
function _ibPut(mid, key, obj, result){
  if(!S.assessments[mid]) S.assessments[mid]={};
  var v={result:result||'인바디', note:JSON.stringify(obj)};
  S.assessments[mid][key]=v;
  save();
  syncAssessUp(mid, key, v);
}
function inbodyNewId(){ return 'ib'+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }

function saveInbody(){
  var e=S.inbodyEdit, mid=S.selectedMember; if(!e || !mid) return;
  if(!inbodyConsent(mid) && !e.consentOk){ alert('회원의 기록 보관 동의를 확인하고 체크해 주세요.'); return; }
  var rec=_ibBuild(e); if(typeof rec==='string'){ alert(rec); return; }
  if(!inbodyConsent(mid)) _ibPut(mid, INBODY_CONSENT_KEY, {ok:true, by:S.currentUser||'', date:today(), at:new Date().toISOString(), how:'app'}, '동의');
  var id=e.id||inbodyNewId();
  _ibPut(mid, INBODY_PREFIX+id, rec);
  var m=(S.members||[]).find(function(x){return x.id===mid;});
  logActivity(e.id?'인바디 수정':'인바디 기록', mid, rec.date);
  logAudit('assess', e.id?'인바디 수정':'인바디 기록', m?m.name:'', {date:rec.date});
  S.inbodyEdit=null; S.inbodyOpen=true; render();
}
function deleteInbody(id){
  var mid=S.selectedMember; if(!mid || !id) return;
  var a=(S.assessments[mid]||{})[INBODY_PREFIX+id]; var r=_ibParse(a); if(!r) return;
  if(!confirm((r.date||'')+' 인바디 기록을 지울까요?')) return;
  r.del=1; r.delBy=S.currentUser||''; r.delAt=new Date().toISOString();
  _ibPut(mid, INBODY_PREFIX+id, r, '삭제');
  var m=(S.members||[]).find(function(x){return x.id===mid;});
  logAudit('assess','인바디 삭제', m?m.name:'', {date:r.date||''});
  S.inbodyEdit=null; render();
}

// ---------- 자동 업로드 대기함 (회원을 못 찾았거나 동의 기록이 없는 결과) ----------
async function loadInbodyInbox(force){
  if(!inbodyRole() || typeof cloud==='undefined' || !cloud || !cloud.enabled || !cloud.client) return;
  var now=Date.now(); if(!force && window.__ibxLast && now-window.__ibxLast<60000) return;
  window.__ibxLast=now;
  try{
    var r=await cloud.client.from('reports').select('id,member_name,created_at,content').eq('member_id',INBODY_INBOX).order('created_at',{ascending:false}).limit(100);
    if(r.error || !Array.isArray(r.data)) return;
    var before=(S._ibInbox||[]).length;
    S._ibInbox=r.data.filter(function(x){ return x && x.content && x.content.type==='inbody_pending' && !x.content.done; });
    if(before!==S._ibInbox.length) render();
  }catch(e){}
}
function inbodyInboxCount(){ return inbodyRole() ? (S._ibInbox||[]).length : 0; }
function openInbodyInbox(){ S.showIbInbox=true; S.ibPick={}; render(); loadInbodyInbox(true); }
function closeInbodyInbox(){ S.showIbInbox=false; render(); }
function _ibReasonText(c){ return c.reason==='no_consent'?'기록 보관 동의 기록 없음':c.reason==='many'?'같은 번호 회원이 여러 명':'번호로 회원을 못 찾음'; }
function renderInbodyInbox(){
  if(!S.showIbInbox) return '';
  var list=S._ibInbox||[];
  var mine=(S.members||[]).filter(function(m){ return !m.ownerWatch && (S.currentRole==='admin' || (m.assignedTo&&m.assignedTo.indexOf(S.currentUser)!==-1)); }).sort(function(a,b){return a.name.localeCompare(b.name,'ko');});
  return '<div class="modal-overlay" onclick="if(event.target===this)closeInbodyInbox()"><div class="modal ib-modal">'
    +'<div class="modal-title">인바디 대기함 <span class="sec-count">('+list.length+'건)</span></div>'
    +'<div class="form-hint">3호점 공용 PC에서 올라왔지만 회원에게 바로 넣지 못한 결과입니다. 회원을 고르고 [넣기]를 누르세요. 넣으면 그 회원의 기록 보관 동의도 함께 기록됩니다.</div>'
    +(list.length?list.map(function(x){
      var c=x.content||{}, rec=c.rec||{}, pick=(S.ibPick||{})[x.id]||c.suggest||'';
      return '<div class="ibx-item"><div class="ibx-top"><b>'+esc(x.member_name||'이름 없음')+'</b>'+(c.phoneTail?' · 번호 끝 '+esc(c.phoneTail):'')+' · '+esc(rec.date||'')+(rec.time?' '+esc(rec.time):'')+'<span class="ibx-why">'+esc(_ibReasonText(c))+'</span></div>'
        +'<div class="ibx-vals">'+INBODY_FIELDS.map(function(f){ var v=_ibNum(rec[f.k]); return v==null?'':'<span>'+f.label+' <b>'+_ibFmt(v,f.dec)+'</b>'+f.unit+'</span>'; }).join('')+'</div>'
        +'<div class="ibx-row"><select class="form-input" onchange="(S.ibPick=S.ibPick||{})[\''+safeId(x.id)+'\']=this.value"><option value="">회원 선택</option>'+mine.map(function(m){return '<option value="'+safeId(m.id)+'"'+(pick===m.id?' selected':'')+'>'+esc(m.name)+(m.phone?' ('+esc(String(m.phone).replace(/\D/g,'').slice(-4))+')':'')+'</option>';}).join('')+'</select>'
        +'<button class="btn primary" onclick="assignInbodyInbox(\''+safeId(x.id)+'\')">넣기</button><button class="btn" onclick="discardInbodyInbox(\''+safeId(x.id)+'\')">버리기</button></div></div>';
    }).join(''):'<div class="empty-state">대기 중인 결과가 없습니다</div>')
    +'<div class="modal-actions"><button class="btn" onclick="closeInbodyInbox()">닫기</button></div></div></div>';
}
async function assignInbodyInbox(id){
  var x=(S._ibInbox||[]).find(function(y){return y.id===id;}); if(!x) return;
  var c=x.content||{}, mid=(S.ibPick||{})[id]||c.suggest||'';
  var m=(S.members||[]).find(function(y){return y.id===mid;});
  if(!m){ alert('회원을 먼저 골라 주세요.'); return; }
  if(!confirm(m.name+' 회원님에게 '+((c.rec||{}).date||'')+' 인바디 결과를 넣을까요?\n회원이 기록 보관에 동의한 경우에만 넣어 주세요.')) return;
  var e=Object.assign({}, c.rec||{}); INBODY_FIELDS.forEach(function(f){ if(e[f.k]!=null) e[f.k]=String(e[f.k]); });
  e.src='auto'; e.by=e.by||'인바디 PC'; e.ext=c.ext||null;
  var rec=_ibBuild(e); if(typeof rec==='string'){ alert(rec); return; }
  rec.assignedBy=S.currentUser||'';
  if(!inbodyConsent(mid)) _ibPut(mid, INBODY_CONSENT_KEY, {ok:true, by:S.currentUser||'', date:today(), at:new Date().toISOString(), how:'inbox'}, '동의');
  _ibPut(mid, INBODY_PREFIX+(c.recId||inbodyNewId()), rec);
  logAudit('assess','인바디 대기함 넣기', m.name, {date:rec.date});
  await _ibInboxDone(id);
}
async function discardInbodyInbox(id){
  if(!confirm('이 결과를 버릴까요? (회원 기록에는 들어가지 않습니다)')) return;
  logAudit('assess','인바디 대기함 버림', '', {id:id});
  await _ibInboxDone(id);
}
async function _ibInboxDone(id){
  S._ibInbox=(S._ibInbox||[]).filter(function(y){return y.id!==id;}); render();
  try{ await cloud._w('delete','reports',{filters:[{col:'id',op:'eq',val:id}]}); }catch(e){}
}
// 프로·트레이너·관리자 기기: 로그인 상태면 1분마다 대기함 확인
try{ setInterval(function(){ if(S && inbodyRole() && S.cloudSync==='connected') loadInbodyInbox(false); }, 60000); }catch(e){}
