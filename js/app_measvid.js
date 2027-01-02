// ============ 측정 영상 자동 선별 (v10.09) ============
// 측정(app_measure.js)을 마치면 영상을 사람이 고르지 않아도 되게 한다.
//
// 하는 일
//  · 측정 기록을 만들 때 클럽마다 '볼스피드 상위 5구'(계산에 넣은 샷 중 · 회원에게 말하는 "잘 맞은 5구"와 같은 샷)를 고른다.
//  · 고른 샷의 영상은 영구 보관한다(샷에 보관 표시 _kept — [비포로 저장]/[애프터로 저장]을 누른 것과 같은 표시).
//  · 측정 20분 뒤 한 번 더 확인해 확정한다 — 영상은 수치보다 늦게 올라오므로, 고른 샷에 영상이 안 붙었으면 영상이 있는 다음 순위 샷으로 바꾼다.
//  · 같은 측정의 나머지 샷 영상은 3일(영상 보관 일수 SHOT_VIDEO_KEEP_DAYS) 뒤 지운다. 수치는 측정 기록에 그대로 남는다.
//    그 전까지는 측정 기록의 [보관 영상 바꾸기]에서 다른 샷으로 바꿔 고를 수 있다.
//  · 고객 리포트에는 고른 샷의 영상만 나간다(나머지 영상은 곧 지워지므로 리포트에 싣지 않는다).
//
// 지우지 않는 것 — 손으로 [저장]한 샷(_kept), 다른 측정 기록에서 고른 샷, 이미 발행된 고객 리포트가 쓰고 있는 영상 파일,
//                 다른 샷과 함께 쓰는 파일. 이 버전 전에 만든 측정 기록(선별 표시가 없는 기록)은 건드리지 않는다.
//
// 기록에 적는 것 (측정 기록 JSON — DB 표·칸을 새로 만들지 않는다)
//  · 클럽마다 b: [고른 샷의 줄 번호 …](순위 순) · bm: 1 = 사람이 바꿔 고름(자동 선별이 다시 건드리지 않음)
//  · vs: {n: 고르는 수, at: 선별한 시각, fin: 확정한 시각, cl: 나머지 영상 정리를 마친 시각, nv: 영상이 하나도 없던 클럽 수}

var MV_BEST_N = 5;               // 클럽마다 영상을 남기는 샷 수 (볼스피드 상위 N구)
var MV_SETTLE_MS = 20*60000;     // 영상이 다 올라오기를 기다렸다가 확정하는 시간
var MV_SETTLE_MAX_MS = 2*3600000; // 타석 PC 가 아직 영상을 올리는 중(_videoPending)이면 이 시간까지는 확정을 미룬다
var MV_GIVEUP_DAYS = 30;         // 리포트가 쓰는 영상 등 못 지운 것이 남아도 이 날수가 지나면 정리를 끝낸다
var MV_TICK_MAX = 8;             // 한 번 정리 때 처리하는 기록 수
function mvDropDays(){ return (window.APP_CONFIG && APP_CONFIG.SHOT_VIDEO_KEEP_DAYS) || 3; }
function mvRole(){ return (typeof measRole==='function') && measRole(); }

// ---------- 고르기 (계산만) ----------
// 클럽 1개의 '잘 맞은 샷' 순위 → 줄 번호 목록. 계산에 넣은 샷 중 볼스피드 큰 순(같으면 캐리 큰 순, 그래도 같으면 먼저 친 샷).
// has = {줄 번호: 영상 있음} 을 주면 영상이 있는 샷만 순위에 넣는다
function mvRank(rec, club, has){
  var L=measClubShots(rec, club).filter(function(s){ return !s.x && s.bs!=null && (!has || has[s.idx]); });
  L.sort(function(a,b){ return (b.bs-a.bs) || ((b.ca==null?-1e9:b.ca)-(a.ca==null?-1e9:a.ca)) || (a.idx-b.idx); });
  return L.map(function(s){ return s.idx; });
}
function _mvSame(a,b){ a=a||[]; b=b||[]; if(a.length!==b.length) return false; for(var i=0;i<a.length;i++){ if(a[i]!==b[i]) return false; } return true; }
// 기록에 선별 결과를 적는다(저장은 부르는 쪽). hasByClub[클럽 순번] = {줄 번호: 영상 있음}(없으면 수치만으로). 바뀌었으면 true
function mvPickRecord(rec, hasByClub){
  if(!rec || !Array.isArray(rec.clubs)) return false;
  var changed=false;
  if(!rec.vs){ rec.vs={n:MV_BEST_N, at:Date.now()}; changed=true; }
  rec.clubs.forEach(function(c, ci){
    if(c.bm) return;   // 사람이 바꿔 고른 클럽
    var has=hasByClub ? hasByClub[ci] : null;
    var pick=mvRank(rec, c, has).slice(0, rec.vs.n||MV_BEST_N);
    if(!_mvSame(pick, c.b)){ c.b=pick; changed=true; }
  });
  return changed;
}
// 줄 번호 → 샷 id (이 버전부터 기록에 샷 id 전체를 담는다. 앞 8자만 담긴 옛 기록의 줄은 '')
function _mvRowId(rec, club, idx){
  var cols=(rec&&rec.cols) ? String(rec.cols).split(',') : MEAS_COLS, p=cols.indexOf('i');
  var row=(club&&club.s||[])[idx]; var id=(row && p!==-1) ? String(row[p]||'') : '';
  return id.length>8 ? id : '';
}
function mvRecIds(rec){
  var out=[], seen={};
  ((rec&&rec.clubs)||[]).forEach(function(c){ (c.s||[]).forEach(function(_, i){ var id=_mvRowId(rec, c, i); if(id && !seen[id]){ seen[id]=1; out.push(id); } }); });
  return out;
}
function _mvRecBest(rec){
  var m={};
  ((rec&&rec.clubs)||[]).forEach(function(c){ (c.b||[]).forEach(function(i){ var id=_mvRowId(rec, c, i); if(id) m[id]=1; }); });
  return m;
}
// 이 회원의 측정 기록 전체에서 — best: 보관으로 고른 샷 · all: 선별을 거친 기록에 든 샷 전부 (exceptRecId 기록은 빼고)
function mvMemberSets(mid, exceptRecId){
  var best={}, all={};
  measRecords(mid).forEach(function(r){
    if(!r.vs || r.id===exceptRecId) return;
    mvRecIds(r).forEach(function(id){ all[id]=1; });
    var b=_mvRecBest(r); Object.keys(b).forEach(function(id){ best[id]=1; });
  });
  return {best:best, all:all};
}

// ---------- 샷에 보관 표시 쓰기 ----------
// 지금 서버의 샷 → {id: 샷}. 서버를 못 읽으면 null. DB 미연결(로컬 모드)이면 이 기기의 샷
async function _mvShots(ids){
  if(!ids || !ids.length) return {};
  if(typeof cloud!=='undefined' && cloud.enabled) return await cloud.shotsByIds(ids);
  var want={}, out={}; ids.forEach(function(id){ want[id]=1; });
  (S.shotEvents||[]).forEach(function(s){ if(s && want[s.id]) out[s.id]=s; });
  return out;
}
async function _mvFlag(s, set, unset){
  var loc=(S.shotEvents||[]).find(function(x){ return x.id===s.id; });
  var put=function(o){ if(!o) return; if(!o.data) o.data={}; Object.keys(set||{}).forEach(function(k){ o.data[k]=set[k]; }); (unset||[]).forEach(function(k){ delete o.data[k]; }); };
  if(typeof cloud!=='undefined' && cloud.enabled){
    var ok=false; try{ ok=await cloud.updateShotData(s, set, unset); }catch(e){ ok=false; }
    if(!ok) return false;
  }
  put(s); if(loc && loc!==s) put(loc);
  return true;
}
// 기록의 선별대로 샷 표시를 맞춘다 — 고른 샷: 보관(_kept) + 자동 선별 표시(_mv) · 고르지 않게 된 자동 선별 샷: 표시를 뗀다.
// 손으로 저장한 샷(_kept 만 있고 _mv 없음)은 건드리지 않는다. 모두 맞췄으면 true
async function mvApply(mid, rec, rows){
  var ids=mvRecIds(rec); if(!ids.length) return true;
  rows=rows || await _mvShots(ids); if(!rows) return false;
  var best=_mvRecBest(rec), other=null, ok=true;
  for(var i=0;i<ids.length;i++){
    var s=rows[ids[i]]; if(!s) continue;
    var d=s.data||{};
    if(best[s.id]){ if(!d._kept){ ok=(await _mvFlag(s, {_kept:1, _mv:'best'}, null)) && ok; } }
    else if(d._mv==='best'){
      if(!other) other=mvMemberSets(mid, rec.id).best;
      if(!other[s.id]) ok=(await _mvFlag(s, null, ['_kept','_mv'])) && ok;
    }
  }
  try{ save(); }catch(e){}
  return ok;
}
// 측정 기록을 만든 직후(app_measure.js measSaveRecord) — 수치로 고른 샷에 바로 보관 표시를 하고, 20분 뒤 확정을 예약한다
var _mvTimer=null;
function mvAfterRecord(mid, rec){
  if(!rec || !rec.vs) return;
  Promise.resolve().then(function(){ return mvApply(mid, rec); }).then(null, function(){});
  try{ if(_mvTimer) clearTimeout(_mvTimer); _mvTimer=setTimeout(function(){ _mvTimer=null; mvMaintTick(); }, MV_SETTLE_MS+15000); }catch(e){}
}

// ---------- 확정 · 나머지 영상 정리 ----------
function _mvPut(mid, rec){ _tmPut(mid, rec.id, rec); }
// 확정 — 영상이 붙은 샷 중에서 다시 고르고(영상이 하나도 없는 클럽은 수치 순 그대로) 표시를 맞춘다
async function mvFinalize(mid, rec){
  var ids=mvRecIds(rec);
  var rows=await _mvShots(ids); if(!rows) return false;
  // 타석 PC 가 이 측정의 영상을 아직 올리는 중이면 기다린다(늦게 붙는 영상이 선별에서 빠져 지워지지 않게) — 최대 2시간
  if(Date.now()-rec.vs.at < MV_SETTLE_MAX_MS && ids.some(function(id){ var r=rows[id]; return r && r.data && r.data._videoPending; })) return false;
  var hasBy=[], noVid=0;
  rec.clubs.forEach(function(c, ci){
    var has={}, any=false;
    measClubShots(rec, c).forEach(function(s){ var r=rows[s.i]; var hv=!!(r && shotVideoKeys(r,'video').length); has[s.idx]=hv; if(hv && !s.x && s.bs!=null) any=true; });
    hasBy[ci]=any ? has : null;
    if(!any) noVid++;
  });
  var changed=mvPickRecord(rec, hasBy);
  var ok=await mvApply(mid, rec, rows);
  if(!ok){ if(changed) _mvPut(mid, rec); return false; }
  rec.vs.fin=Date.now();
  if(noVid) rec.vs.nv=noVid; else delete rec.vs.nv;
  _mvPut(mid, rec);
  return true;
}
// 나머지 영상 정리 — 이 기록의 샷 중 고르지 않은 샷의 영상 파일을 지운다(수치·샷 기록은 그대로). 끝났으면 true
async function mvCleanup(mid, rec){
  var ids=mvRecIds(rec);
  var rows=await _mvShots(ids); if(!rows) return false;
  var best=mvMemberSets(mid, null).best, busy=delQ.ids(), left=false;
  ids.forEach(function(id){ if(busy[id]) left=true; });
  var targets=ids.map(function(id){ return rows[id]; }).filter(function(s){
    return s && !best[s.id] && !(s.data && s.data._kept) && !busy[s.id] && shotVideoKeys(s,'video').length;
  });
  if(targets.length){
    var online=(typeof cloud!=='undefined' && cloud.enabled);
    var rep=online ? await cloud.reportStrings() : {};
    if(!rep) return false;   // 리포트 목록을 못 받음 → 이번엔 지우지 않음
    var tid={}; targets.forEach(function(s){ tid[s.id]=1; });
    var keep=_keysInUse(tid);
    // 같은 측정의 남기는 샷(보관·손으로 저장)이 같은 파일을 쓰고 있으면 지우지 않는다 — 이 기기의 최근 샷 목록 밖이어도 놓치지 않게 서버에서 받은 값으로
    ids.forEach(function(id){ var s=rows[id]; if(s && !tid[id]) shotVideoKeys(s).forEach(function(k){ keep[k]=1; }); });
    var jobs=[];
    targets.forEach(function(s){
      var ks=shotVideoKeys(s,'video'), k2=ks.filter(function(k){ return !keep[k] && !rep[k]; });
      if(k2.length<ks.length) left=true;   // 리포트·다른 샷이 쓰는 파일 — 다음 정리 때 다시 본다
      if(!k2.length) return;
      var j=delJob(s.id, 'clear', k2); j.a='meas'; jobs.push(j);
    });
    if(jobs.length){
      var r=await delJobsRun(delQ.add(jobs));
      if(r.left) left=true;
      var n=r.done.filter(function(j){ return j.op==='clear'; }).length;
      if(n){ try{ console.warn('[measvid] 측정 선별에서 빠진 샷 영상 '+n+'건 정리(수치 유지)'); }catch(e){} }
    }
  }
  if(left && Date.now()-rec.vs.at < MV_GIVEUP_DAYS*86400000) return false;
  rec.vs.cl=Date.now();
  _mvPut(mid, rec);
  try{ save(); }catch(e){}
  return true;
}
// 뒤에서 끝난 일로 화면을 다시 그릴 때 — 글을 쓰는 중(입력 칸에 커서)이거나 일지·회원 등록 창이 열려 있으면 그리지 않는다(다음에 화면이 바뀔 때 반영됨)
function mvSafeRender(){
  try{
    var el=document.activeElement, tag=el && el.tagName;
    if(tag==='INPUT' || tag==='TEXTAREA' || tag==='SELECT' || (el && el.isContentEditable)) return false;
    if(S.showAddSession || S.showAddMember) return false;
    render(); return true;
  }catch(e){ return false; }
}
// 주기 실행 — 샷 자동 정리(shotMaintTick: 앱 시작·로그인·30분마다·앱으로 돌아올 때)가 부른다. 프로·트레이너·관리자 기기만
var _mvBusy=false;
async function mvMaintTick(){
  if(_mvBusy || !mvRole()) return 0;
  if(typeof cloud!=='undefined' && cloud.enabled && (S.cloudSync==='loading' || S.cloudSync==='auth' || S._authNeedLoad)) return 0;
  _mvBusy=true;
  var done=0;
  try{
    var now=Date.now(), todo=[], alive={};
    (S.members||[]).forEach(function(m){ if(m && m.id) alive[m.id]=1; });
    Object.keys(S.assessments||{}).forEach(function(mid){
      if(!alive[mid]) return;
      measRecords(mid).forEach(function(r){
        if(!r.vs || !r.vs.at || r.vs.cl) return;
        if(!r.vs.fin){ if(now-r.vs.at >= MV_SETTLE_MS) todo.push({mid:mid, r:r, op:'fin'}); }
        else if(now-r.vs.at >= mvDropDays()*86400000) todo.push({mid:mid, r:r, op:'cl'});
      });
    });
    todo.sort(function(a,b){ return a.r.vs.at-b.r.vs.at; });
    for(var i=0;i<todo.length && i<MV_TICK_MAX;i++){
      var t=todo[i], ok=false;
      try{ ok=(t.op==='fin') ? await mvFinalize(t.mid, t.r) : await mvCleanup(t.mid, t.r); }catch(e){ try{ console.warn('[measvid] tick fail:', e&&e.message); }catch(_){} }
      if(ok) done++;
    }
    if(done && S.selectedMember && !S.showLiveSession) mvSafeRender();
  } finally { _mvBusy=false; }
  return done;
}

// ---------- 고객 리포트 — 선별에서 빠진 샷의 영상은 싣지 않는다 ----------
// (실은 채로 발행하면 그 영상 파일이 '리포트가 쓰는 파일'로 보호돼 지워지지 않는다)
function mvReportShots(mid, shots){
  var sets=mvMemberSets(mid, null);
  if(!Object.keys(sets.all).length) return shots;
  var out=(shots||[]).map(function(s){
    if(!s || !sets.all[s.id] || sets.best[s.id] || (s.data && s.data._kept)) return s;
    var d={}; Object.keys(s.data||{}).forEach(function(k){ if(['videoMp4R2Key','videoDL','videoFO','videoClub'].indexOf(k)===-1) d[k]=s.data[k]; });
    var o={}; Object.keys(s).forEach(function(k){ o[k]=s[k]; });
    o.data=d; o.videoR2Key=null;
    return o;
  });
  if(shots && shots._limited) out._limited=true;
  return out;
}

// ---------- 화면 ----------
// 수업 센터 타석 카드의 안내 한 줄 (측정 중)
function mvLiveNote(){ return '볼스피드 상위 '+MV_BEST_N+'구의 영상만 자동으로 보관하고, 나머지 영상은 '+mvDropDays()+'일 뒤 지웁니다(수치는 남음)'; }
function _mvMD(ms){ try{ var d=new Date(ms); return (d.getMonth()+1)+'.'+d.getDate(); }catch(e){ return ''; } }
function _mvStateText(rec){
  var vs=rec.vs||{};
  if(vs.cl) return '나머지 영상은 지웠습니다 · 수치는 기록에 그대로 있습니다';
  var when=_mvMD((vs.at||0)+mvDropDays()*86400000);
  if(!vs.fin) return '영상이 올라오는 중일 수 있어 측정 20분 뒤 확정합니다 · 나머지 영상은 '+when+' 이후 자동 삭제';
  return '나머지 영상은 '+when+' 이후 자동 삭제 · 수치는 남습니다';
}
function mvEditToggle(key){ S.mvEdit=(S.mvEdit===key) ? null : key; render(); }
// 측정 기록의 클럽 칸에 넣는 '보관 영상' 줄 (app_measure.js _measClubBlock 이 부른다)
function mvClubHtml(rec, c, ci){
  try{
    if(!rec || !rec.vs || !mvRole()) return '';
    var shots=measClubShots(rec, c), by={}; shots.forEach(function(s){ by[s.idx]=s; });
    var key=rec.id+'|'+ci, edit=(S.mvEdit===key), rid=safeId(rec.id);
    var chip=function(s, rank){
      return '<button class="tm-vchip" onclick="mvPlay(\''+rid+'\','+ci+','+s.idx+')"><b>▶ '+rank+'</b> 볼스피드 '+_tmFmt(s.bs,1)+(s.ca!=null ? ' · 캐리 '+_tmFmt(s.ca,1)+'m' : '')+'</button>';
    };
    var best=(c.b||[]).map(function(i){ return by[i]; }).filter(Boolean);
    var h='<div class="tm-vid"><div class="tm-vid-h"><b>보관 영상</b> — 볼스피드 상위 '+((rec.vs&&rec.vs.n)||MV_BEST_N)+'구'+(c.bm?' <small>(직접 고름)</small>':' <small>(자동 선별)</small>')
      +(rec.vs.cl ? '' : '<button class="tm-vedit" onclick="mvEditToggle(\''+rid+'|'+ci+'\')">'+(edit?'닫기':'보관 영상 바꾸기')+'</button>')+'</div>';
    if(rec.vs.nv && rec.vs.fin) h+='<div class="tm-vnote warn">이 측정의 영상이 올라오지 않은 클럽이 있습니다 — 타석 PC 프로그램 상태를 확인해 주세요</div>';
    h+='<div class="tm-vlist">'+(best.length ? best.map(function(s, n){ return chip(s, n+1); }).join('') : '<span class="tm-na">고른 샷 없음</span>')+'</div>';
    if(edit){
      var isB={}; (c.b||[]).forEach(function(i){ isB[i]=1; });
      var rank=mvRank(rec, c, null), ord={}; rank.forEach(function(i, n){ ord[i]=n+1; });
      h+='<div class="tm-vpick">'+shots.filter(function(s){ return !s.x && s.bs!=null; }).sort(function(a,b){ return ord[a.idx]-ord[b.idx]; }).map(function(s){
        return '<div class="tm-vrow'+(isB[s.idx]?' on':'')+'"><span class="tm-vrk">볼스피드 '+ord[s.idx]+'위</span><span>'+_tmFmt(s.bs,1)+' m/s'+(s.ca!=null ? ' · '+_tmFmt(s.ca,1)+'m' : '')+'</span>'
          +'<button class="tm-vsee" onclick="mvPlay(\''+rid+'\','+ci+','+s.idx+')">▶ 보기</button>'
          +'<button class="tm-vkeep'+(isB[s.idx]?' on':'')+'" onclick="mvToggleKeep(\''+rid+'\','+ci+','+s.idx+')">'+(isB[s.idx]?'✓ 보관':'보관 안 함')+'</button></div>';
      }).join('')+'<div class="tm-legend">파란 줄 = 영상을 보관하는 샷 · [보관 안 함]을 누르면 보관으로, [✓ 보관]을 누르면 빠집니다</div></div>';
    }
    return h+'<div class="tm-vnote">'+esc(_mvStateText(rec))+'</div></div>';
  }catch(e){ try{ console.warn('[measvid] club html fail:', e); }catch(_){} return ''; }
}
// 보관 영상 바꾸기 — 샷 1개를 보관에 넣거나 뺀다
function mvToggleKeep(id, ci, si){
  var mid=S.selectedMember; if(!mid || !mvRole()) return;
  var r=measRecords(mid).find(function(x){ return x.id===id; }); if(!r || !r.vs || r.vs.cl) return;
  var c=r.clubs[ci]; if(!c || !c.s || !c.s[si]) return;
  var b=(c.b||[]).slice(), p=b.indexOf(si);
  if(p!==-1) b.splice(p,1); else b.push(si);
  var ord={}; mvRank(r, c, null).forEach(function(i, n){ ord[i]=n; });
  b.sort(function(x,y){ return (ord[x]==null?1e9:ord[x])-(ord[y]==null?1e9:ord[y]); });
  c.b=b; c.bm=1;
  r.editBy=S.currentUser||''; r.editAt=new Date().toISOString();
  _mvPut(mid, r);
  Promise.resolve().then(function(){ return mvApply(mid, r); }).then(function(ok){ if(!ok){ try{ liveToastSafe('보관 표시를 서버에 쓰지 못했습니다 — 잠시 뒤 자동으로 다시 맞춥니다'); }catch(e){} r.vs.fin=0; _mvPut(mid, r); } }, function(){});
  render();
}
// 기록의 샷 1개 영상 보기 — 이 기기의 최근 샷 목록에 없으면 서버에서 그 샷을 받아 연다
async function mvPlay(id, ci, si){
  var mid=S.selectedMember; if(!mid) return;
  var r=measRecords(mid).find(function(x){ return x.id===id; }); if(!r) return;
  var sid=_mvRowId(r, r.clubs[ci], si); if(!sid) return;
  var s=(S.shotEvents||[]).find(function(x){ return x.id===sid; });
  if(!s){ try{ var rows=await _mvShots([sid]); s=rows && rows[sid]; }catch(e){ s=null; } }
  if(!s || !shotVideoKeys(s,'video').length){ try{ liveToastSafe(s ? '이 샷에는 영상이 없습니다' : '샷을 불러오지 못했습니다'); }catch(e){} return; }
  openShotVideo(sid, s);
}
// 첫 측정 ↔ 최근 측정 영상 비교 — 같은 클럽의 보관 영상 1순위끼리 나란히 재생(성과 화면의 비교 재생기를 그대로 쓴다)
function mvCompareBtn(first, last, clubKey){
  try{
    if(!first || !last || !first.vs || !last.vs || !mvRole()) return '';
    var cf=(first.clubs||[]).filter(function(x){ return x.club===clubKey; })[0], cl=(last.clubs||[]).filter(function(x){ return x.club===clubKey; })[0];
    if(!cf || !cl || !(cf.b||[]).length || !(cl.b||[]).length) return '';
    return ' <button class="tm-vedit" onclick="mvCompare(\''+safeId(first.id)+'\',\''+safeId(last.id)+'\',\''+esc(String(clubKey)).replace(/'/g,'')+'\')">▶ 영상 나란히 보기</button>';
  }catch(e){ return ''; }
}
async function mvCompare(firstId, lastId, clubKey){
  var mid=S.selectedMember; if(!mid) return;
  var recs=measRecords(mid), f=recs.find(function(x){ return x.id===firstId; }), l=recs.find(function(x){ return x.id===lastId; }); if(!f || !l) return;
  var one=function(rec){ var c=(rec.clubs||[]).filter(function(x){ return String(x.club).replace(/'/g,'')===clubKey; })[0]; if(!c) return null; var i=(c.b||[])[0]; return i==null ? null : {id:_mvRowId(rec, c, i), row:measClubShots(rec, c)[i]}; };
  var a=one(f), b=one(l); if(!a || !b || !a.id || !b.id) return;
  var rows=null; try{ rows=await _mvShots([a.id, b.id]); }catch(e){ rows=null; }
  var side=function(x, rec){
    var s=rows && rows[x.id]; if(!s) return null;
    var d=s.data||{}, dl=d.videoDL||d.videoMp4R2Key||s.videoR2Key||null;
    if(dl && (dl===d.videoClub || dl===d.videoFO)) dl=null;
    var ang={dl:dl, fo:d.videoFO||null, club:d.videoClub||null};
    if(typeof fixShotAngles==='function'){ try{ ang=fixShotAngles(ang, s.ts, s.bayId, !!d.videoDL); }catch(e){} }
    return {dl:ang.dl, fo:ang.fo, club:ang.club, cap:_tmDayLabel(rec.date)+' · 볼스피드 '+_tmFmt(x.row && x.row.bs, 1)+' m/s'};
  };
  var B=side(a, f), A=side(b, l);
  if(!B || !A || !((B.dl&&A.dl)||(B.fo&&A.fo)||(B.club&&A.club))){ try{ liveToastSafe('두 측정에 같은 방향의 영상이 없어 나란히 볼 수 없습니다'); }catch(e){} return; }
  S._cmpBA={b:B, a:A};
  openCompareBA();
}
