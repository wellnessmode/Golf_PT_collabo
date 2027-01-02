// ============ 로컬 AI 분석 (키워드 기반, API 불필요) ============
var GOLF_KEYWORDS = {
  '셋업': {keywords:['그립','어드레스','포스처','볼 포지션','얼라인먼트','스탠스','셋업'], drills:['그립 체크','포스처 체크','볼 포지션 드릴','알라이먼트 스틱 드릴']},
  '백스윙': {keywords:['백스윙','테이크어웨이','숄더턴','어깨 회전','코킹','힌지','탑 포지션','오버스윙','플레인'], drills:['원피스 테이크어웨이','숄더 턴 드릴','하프 백스윙 드릴','탑 포지션 홀드']},
  '다운스윙': {keywords:['다운스윙','전환','트랜지션','하체','힙','골반','샬로윙','라그','슬롯','시퀀스','범프','인사이드','지면반력'], drills:['하체 리드 드릴','샬로윙 연습','라그 유지 드릴','범프 드릴','힙 클리어 드릴']},
  '임팩트': {keywords:['임팩트','핸드퍼스트','스쿠핑','플리핑','컴프레션','스매시','디센딩'], drills:['임팩트 백 드릴','핸드 퍼스트 연습','스쿠핑 방지 드릴','임팩트 포지션 홀드']},
  '릴리스': {keywords:['릴리스','손목','팔로스루','피니시','익스텐션','로테이션'], drills:['손목 릴리스 드릴','팔로스루 체크','피니시 밸런스']},
  '구질': {keywords:['드로우','페이드','슬라이스','훅','푸시','풀','탑핑','뒤땅','생크','탄도','구질'], drills:['인텐셔널 페이드','인텐셔널 드로우','슬라이스 교정 드릴','훅 교정 드릴']},
  '숏게임': {keywords:['칩','피치','벙커','로브','어프로치','웨지','스핀','업앤다운'], drills:['칩 샷 드릴','피치 컨트롤','벙커 익스플로전','웨지 거리 컨트롤']},
  '퍼팅': {keywords:['퍼팅','퍼트','스트로크','라인','브레이크','래그','그린'], drills:['퍼팅 거리 드릴','퍼팅 방향 드릴','게이트 드릴','브레이크 리딩']},
  '드라이버': {keywords:['드라이버','티샷','비거리','어퍼블로','런치'], drills:['드라이버 어퍼 블로','드라이버 페이드','드라이버 드로우']},
  '템포': {keywords:['템포','리듬','속도','타이밍','메트로놈'], drills:['템포 드릴','메트로놈 스윙','슬로우 모션 스윙']},
  '스피드': {keywords:['스피드','스윙속도','파워','폭발력'], drills:['스윙 스피드 트레이닝','스피드 스틱','지면반력 드릴']},
};
var PT_KEYWORDS = {
  '하체': {keywords:['스쿼트','런지','데드리프트','힙','둔근','대퇴','햄스트링','카프','레그'], exercises:['스쿼트','루마니안 데드리프트','불가리안 SS','힙 쓰러스트','레그 프레스']},
  '상체': {keywords:['벤치','프레스','로우','풀업','푸쉬업','숄더','래터럴','컬','삼두','이두','가슴','등','어깨'], exercises:['벤치프레스','덤벨 로우','숄더 프레스','랫풀다운','페이스 풀']},
  '코어': {keywords:['코어','플랭크','데드버그','크런치','복근','버드독','팔로프','항회전'], exercises:['플랭크','사이드 플랭크','데드버그','팔로프 프레스','행잉 레그 레이즈']},
  '회전': {keywords:['회전','로테이션','우드찹','메디신볼','MB','랜드마인','사선'], exercises:['메디신볼 회전 슬램','케이블 우드 찹','랜드마인 트위스트','로테이셔널 MB 쓰로우']},
  '모빌리티': {keywords:['모빌리티','가동성','스트레치','흉추','고관절','CARs','FRC','90/90'], exercises:['T스파인 로테이션','90/90 힙 트위스트','월드 그레이티스트 스트레치','힙 CARs']},
  '안정성': {keywords:['안정성','밸런스','싱글레그','보수','프리오셉션','고유감각'], exercises:['싱글 레그 RDL','힙 에어플레인','보수볼 스탠스','Y밸런스 테스트']},
  '파워': {keywords:['파워','폭발력','점프','스윙','케틀벨','클린','스내치'], exercises:['케틀벨 스윙','박스 점프','파워 클린','메디신볼 슬램']},
};

// noSave: 저장은 부른 쪽이 한 번에 (앱 시작 때 모든 일지를 훑는 analyzeExistingSessions — 일지마다 기기 저장을 하면 화면이 멈췄다)
function generateLocalSummary(memberId, session, noSave){
  if(session._ai) return;
  if(!session.content || session.content.trim().length<5) return;
  // 요약 인용에는 헤더([레슨 녹음 메모...] 등)·마크다운 기호·불릿 대시를 걷어낸 본문만 사용
  var plain = session.content.replace(/^\[[^\]]*\]\s*/,'').replace(/^#+\s.*$/gm,'').replace(/^[-•*]\s*/gm,'').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
  if(plain.length<5) plain=session.content.trim();
  var content = session.content.toLowerCase();
  var role = getRole(session.author);
  var detected = [];
  var drills = [];
  var exercises = [];

  if(role==='pro'){
    Object.keys(GOLF_KEYWORDS).forEach(function(cat){
      var k = GOLF_KEYWORDS[cat];
      var matched = k.keywords.filter(function(w){return content.indexOf(w)!==-1;});
      if(matched.length>0){
        detected.push(cat);
        drills = drills.concat(k.drills.slice(0, 2));
      }
    });
    // PT 추천도 추가
    var ptRecs = [];
    Object.keys(PT_KEYWORDS).forEach(function(cat){
      var k = PT_KEYWORDS[cat];
      // 골프 키워드와 연관된 PT 추천
      if(detected.indexOf('다운스윙')!==-1 && (cat==='하체'||cat==='회전'||cat==='코어')) ptRecs=ptRecs.concat(k.exercises.slice(0,1));
      if(detected.indexOf('백스윙')!==-1 && (cat==='모빌리티'||cat==='회전')) ptRecs=ptRecs.concat(k.exercises.slice(0,1));
      if(detected.indexOf('임팩트')!==-1 && (cat==='코어'||cat==='하체')) ptRecs=ptRecs.concat(k.exercises.slice(0,1));
      if(detected.indexOf('스피드')!==-1 && (cat==='파워'||cat==='하체')) ptRecs=ptRecs.concat(k.exercises.slice(0,1));
    });
    if(ptRecs.length===0) ptRecs=['코어 안정화 훈련','흉추 모빌리티','힙 파워 트레이닝'];
    session._ai = {
      summary: detected.length>0 ? detected.join(' · ')+' 관련 레슨 진행. '+plain.slice(0,60)+(plain.length>60?'...':'') : plain.slice(0,80)+(plain.length>80?'...':''),
      golf_drills: drills.length>0 ? drills.slice(0,3) : ['기본 스윙 드릴','숏게임 연습','퍼팅 루틴'],
      weight_training: ptRecs.slice(0,3),
      next_focus: detected.length>0 ? detected[0]+' 심화 연습 권장' : '기본기 반복 훈련'
    };
  } else {
    // 트레이너
    Object.keys(PT_KEYWORDS).forEach(function(cat){
      var k = PT_KEYWORDS[cat];
      var matched = k.keywords.filter(function(w){return content.indexOf(w)!==-1;});
      if(matched.length>0){
        detected.push(cat);
        exercises = exercises.concat(k.exercises.slice(0, 2));
      }
    });
    var golfRecs = [];
    if(detected.indexOf('회전')!==-1) golfRecs.push('하체턴 드릴','샬로윙 연습');
    if(detected.indexOf('하체')!==-1) golfRecs.push('지면반력 드릴','웨이트 시프트');
    if(detected.indexOf('코어')!==-1) golfRecs.push('임팩트 포지션 연습','피니시 밸런스');
    if(detected.indexOf('모빌리티')!==-1) golfRecs.push('백스윙 플레인 체크','숄더 턴 드릴');
    if(golfRecs.length===0) golfRecs=['스윙 템포 연습','숏게임 연습','퍼팅 드릴'];
    session._ai = {
      summary: detected.length>0 ? detected.join(' · ')+' 훈련 진행. '+plain.slice(0,60)+(plain.length>60?'...':'') : plain.slice(0,80)+(plain.length>80?'...':''),
      golf_drills: golfRecs.slice(0,3),
      weight_training: exercises.length>0 ? exercises.slice(0,3) : ['코어 안정화','하체 근력 훈련','모빌리티 루틴'],
      next_focus: detected.length>0 ? detected[0]+' 강화 훈련 지속' : '전신 밸런스 훈련'
    };
  }
  if(!noSave) save();
}

// ============ 세션 수정 ============
function openEditSession(sid){
  var mid = S.selectedMember;
  var sess = (S.sessions[mid]||[]).find(function(s){return s.id===sid;});
  if(!sess) return;
  S.editSessionId = sid;
  S.newSession = {
    date: sess.date,
    time: sess.time || '',
    author: sess.author,
    content: sess.content,
    rawTranscript: sess.rawTranscript || '',   // 녹음 원문 — 저장된 일지도 AI로 다시 정리할 수 있게
    media: (sess.media||[]).slice(),
    mediaUrls:['',''],
    kind: sessionKind(sess), stage: sessionStage(sess) || undefined   // 수업 종류(체험·70분 분석)와 분석 회차 (v10.01)
  };
  S.showAddSession = true;
  render();
  // 관리자: 원문은 앱을 켤 때 받지 않으므로(B3) 수정 창을 열 때 그 일지 원문만 받아 '녹음 원문 전체' 칸에 (기기에는 저장 안 함)
  if(S.currentRole==='admin' && !String(sess.rawTranscript||'').trim() && typeof cloud!=='undefined' && cloud.enabled){
    var ns=S.newSession, known=(typeof _rawTx!=='undefined') ? _rawTx[sid] : undefined;
    var put=function(raw){ if(S.newSession===ns && S.showAddSession && S.editSessionId===sid && typeof raw==='string' && raw.trim() && !String(ns.rawTranscript||'').trim()){ ns.rawTranscript=raw; render(); } };
    if(typeof known==='string') put(known);
    else Promise.resolve(cloud.fetchSessionRaw(sid, true)).then(function(raw){ if(typeof raw==='string' && typeof _rawTx!=='undefined') _rawTx[sid]=raw; put(raw); }, function(){});
  }
}
function saveEditSession(){
  var mid = S.selectedMember;
  var sess = (S.sessions[mid]||[]).find(function(s){return s.id===S.editSessionId;});
  if(!sess) return;
  if(!S.newSession.content.trim()){alert('내용을 입력하세요');return;}
  var _kd = readSessionKind(S.newSession, mid);
  if(!_kd.ok){alert('분석 회차(1회차 · 중간 · 마지막)를 선택하세요');return;}
  var _kindBefore = kindLabel(sess);
  if(_kd.kind) sess.kind = _kd.kind; else delete sess.kind;
  if(_kd.stage) sess.stage = _kd.stage; else delete sess.stage;
  sess.date = S.newSession.date;
  sess.time = S.newSession.time || undefined;
  var _contentChanged = sess.content !== S.newSession.content.trim();
  sess.content = S.newSession.content.trim();
  sess.media = (S.newSession.media||[]).slice();
  // 내용이 바뀌면 'AI 분석' 박스(로컬 요약)도 다시 만든다 — 예전엔 처음 저장 때 것이 그대로 남아
  // 받아쓰기 조각 기반의 엉뚱한 요약이 정리된 일지 밑에 계속 보였다
  if(_contentChanged){ try{ delete sess._ai; generateLocalSummary(mid, sess); }catch(e){} }
  logActivity('세션 수정', mid, sess.content.slice(0,40));
  logAudit('session','세션 수정',(S.members.find(function(x){return x.id===mid;})||{}).name||'',{date:sess.date,content:sess.content.slice(0,80),kind:kindLabel(sess)||'정규 수업',kindBefore:(_kindBefore!==kindLabel(sess))?(_kindBefore||'정규 수업'):undefined});
  var _pr = (typeof _perfReturnTake==='function') ? _perfReturnTake() : null;   // 리포트(검토) 화면에서 연 수정이면 저장 뒤 그 화면으로
  // 검토하던 사람이 고친 것이면 검토 담당을 그대로 둔다 — 다른 담당자의 일지를 고쳤다고 검토가 그 사람에게 넘어가지 않게 (v10.16)
  var _mm = S.members.find(function(x){return x.id===mid;})||{};
  var _by = _pr ? (_mm.reportDirtyBy || (S.currentRole==='admin' ? sess.author : S.currentUser)) : sess.author;
  S.editSessionId = null;
  S.showAddSession = false;
  save(); if(!_pr) render();
  syncSessionUp(mid, sess);
  try{ if(typeof autoPublishReport==='function') autoPublishReport(mid, _by); }catch(e){}   // 고정 리포트 링크 자동 갱신 — 검토 담당 = 일지 작성자
  if(_pr) _perfReturnOpen(_pr);
}

// ============ 대시보드 ============
function openDashboard(){S.showDashboard=true;S.showLiveSession=false;S.selectedMember=null;render();}
// 대시보드 최근 활동 → 해당 회원의 그 일지를 펼쳐서 열기
function openSessionFromDash(mid, sid){
  if(!S.openSessions) S.openSessions={};
  S.openSessions[sid]=true;
  selectMember(mid);
  setTimeout(function(){
    try{ var el=document.querySelector('.session-hd[onclick*="'+sid+'"]'); if(el) el.scrollIntoView({behavior:'smooth', block:'center'}); }catch(e){}
  }, 150);
}
function closeDashboard(){S.showDashboard=false;render();}
// ── 대시보드 공용 작은 도구 ──
// 오늘(today(), 일지 날짜와 같은 기준)에서 n일 전 'YYYY-MM-DD'
function _dashCut(n){ var t=Date.parse(today()+'T00:00:00Z'); return new Date(t-n*86400000).toISOString().slice(0,10); }
function _dashMD(d){ d=String(d||''); return d ? d.slice(5,10).replace('-','.') : ''; }
function _dashAgo(d){ var a=Date.parse(today()+'T00:00:00Z'), b=Date.parse(String(d||'').slice(0,10)+'T00:00:00Z'); if(isNaN(a)||isNaN(b)) return ''; var n=Math.round((a-b)/86400000); return n<=0?'오늘':n+'일 전'; }
// 일지 목록에서 가장 늦은 날짜(pred 로 거를 수 있음) — 없으면 ''
function _dashLast(sess, pred){ return (sess||[]).reduce(function(x,s){ if(pred && !pred(s)) return x; var d=String(s.date||''); return d>x?d:x; }, ''); }
// 목록 펼치기·접기 — 화면을 다시 그려도 유지
function dashToggle(k){ if(!S._dashOpen) S._dashOpen={}; S._dashOpen[k]=!S._dashOpen[k]; render(); }
function _dashOpenK(k){ return !!(S._dashOpen && S._dashOpen[k]); }
function _dashMore(k, n, unit){ return '<button class="dash-more" onclick="dashToggle(\''+k+'\')">'+(_dashOpenK(k)?'접기':'전체 '+n+unit+' 보기')+'</button>'; }
// 대시보드 카드들(Stage 5 · D1 D2 D3 D5 D9) — renderDashboard 가 계산한 목록을 그린다. 회원 이름·작성자 등 DB 값은 모두 esc, id 는 safeId
function _dashCards(o){
  var out={ai:'', link:'', rc:'', inst:'', warn:'', tx:'', hb:'', kind:''};
  var LIM=8;
  // 체험 · 70분 분석 점검 카드 (v10.01) — 숫자 3칸 + 등록 전 체험 회원 + 최근 60일 체험·분석 일지
  var kT=(o.kindRows&&o.kindRows.trial)||[], kA=(o.kindRows&&o.kindRows.analysis)||[], tm=o.trialMembers||[];
  if(o.isInfo || kT.length || kA.length || tm.length){
    var in30=function(x){ return String(x.s.date||'')>=o.d30; };
    var kRow=function(x, k){
      var right=(k==='trial')
        ? '<span class="dkr-state '+(isTrialMember(x.m)?'wait':'done')+'">'+(isTrialMember(x.m)?'등록 전':'등록 회원')+'</span>'
        : '<span class="kind-tag analysis">'+esc(stageLabel(sessionStage(x.s))||'회차 없음')+'</span>';
      return '<button class="dash-kind-row" onclick="openSessionFromDash(\''+safeId(x.m.id)+'\',\''+safeId(x.s.id)+'\')"><span class="dkr-date">'+esc(_dashMD(x.s.date))+'</span><span class="dkr-name">'+esc(x.m.name)+'<small>'+esc(x.s.author||'')+'</small></span>'+right+'<em>열기 ›</em></button>';
    };
    var kList=function(key, rows, k, emptyMsg){
      var show=_dashOpenK(key)?rows:rows.slice(0,LIM);
      return rows.length ? show.map(function(x){ return kRow(x,k); }).join('')+(rows.length>LIM?_dashMore(key, rows.length, '건'):'') : '<div class="dash-kind-empty">'+emptyMsg+'</div>';
    };
    var tmShow=_dashOpenK('tmem')?tm:tm.slice(0,LIM);
    out.kind='<div class="dash-card dash-kind-card"><h3>체험 · 70분 분석 <small>최근 60일 기록 · 체험은 구매 횟수에서 빼고 따로 셉니다</small></h3>'
      +'<div class="dash-kind-nums">'
        +'<div class="dkn trial"><b>'+kT.filter(in30).length+'</b><span>체험 · 최근 30일</span></div>'
        +'<div class="dkn analysis"><b>'+kA.filter(in30).length+'</b><span>70분 분석 · 최근 30일</span></div>'
        +'<div class="dkn wait"><b>'+tm.length+'</b><span>등록 전 체험 회원</span></div>'
      +'</div>'
      +(tm.length?'<div class="dash-kind-sec"><div class="dks-h">등록 전 체험 회원 <b>'+tm.length+'</b>명</div>'
        +tmShow.map(function(x){
          var who=(Array.isArray(x.m.assignedTo) && x.m.assignedTo.length) ? esc(x.m.assignedTo.join(', ')) : '담당 미배정';
          return '<button class="dash-kind-row" onclick="selectMember(\''+safeId(x.m.id)+'\')"><span class="dkr-name">'+esc(x.m.name)+'<small>'+who+'</small></span><span class="dkr-when">'+(x.last?'체험 '+esc(_dashMD(x.last))+' · '+esc(_dashAgo(x.last)):'체험 기록 없음')+'</span><em>열기 ›</em></button>';
        }).join('')
        +(tm.length>LIM?_dashMore('tmem', tm.length, '명'):'')+'</div>':'')
      +'<div class="dash-kind-cols">'
        +'<div class="dash-kind-sec"><div class="dks-h"><span class="kind-tag trial">체험</span> 기록 <b>'+kT.length+'</b>건</div>'+kList('ktrial', kT, 'trial', '최근 60일 체험 기록이 없습니다')+'</div>'
        +'<div class="dash-kind-sec"><div class="dks-h"><span class="kind-tag analysis">70분 분석</span> 기록 <b>'+kA.length+'</b>건</div>'+kList('kanal', kA, 'analysis', '최근 60일 70분 분석 기록이 없습니다')+'</div>'
      +'</div>'
      +((!kT.length && !kA.length && !tm.length)?'<div class="dash-kind-tip">일지를 쓸 때 [수업 종류]에서 체험 또는 70분 분석을 고르면 여기에 모입니다.</div>':'')
      +'</div>';
  }
  if(o.aiWait.length){
    var aiShow=_dashOpenK('ai')?o.aiWait:o.aiWait.slice(0,LIM);
    out.ai='<div class="dash-card dash-ai-card"><h3>🤖 AI 정리 대기 <b>'+o.aiWait.length+'</b>건 <small>받아쓰기 조각 상태라 회원 리포트에는 빠져요 · 배지를 눌러 다시 정리</small></h3>'
      +aiShow.map(function(x){
        var mid=safeId(x.m.id), sid=safeId(x.s.id), fail=x.st==='failed';
        return '<div class="dash-ai-row"><button class="dar-open" onclick="openSessionFromDash(\''+mid+'\',\''+sid+'\')"><span>'+esc(x.m.name)+'<small>'+esc(_dashMD(x.s.date))+(o.isAdmin?' · '+esc(x.s.author||''):'')+'</small></span></button>'
          +'<span class="ai-wait-chip'+(fail?' fail':'')+'" onclick="retryAiForSession(\''+mid+'\',\''+sid+'\')">'+(fail?'⚠️ AI 정리 실패 — 눌러서 다시':'🤖 AI 정리 중 · 탭하면 재시도')+'</span></div>';
      }).join('')
      +(o.aiWait.length>LIM?_dashMore('ai', o.aiWait.length, '건'):'')
      +'</div>';
  }
  if(o.noLink.length){
    var lkShow=_dashOpenK('nolink')?o.noLink:o.noLink.slice(0,LIM);
    out.link='<div class="dash-card dash-link-card"><h3>📤 리포트 링크 없는 활성 회원 <b>'+o.noLink.length+'</b>명 <small>레슨 기록은 있는데 아직 리포트 링크를 못 받은 회원 · 눌러서 리포트를 확인하고 공유</small></h3>'
      +lkShow.map(function(x){
        var who=(o.isInfo && Array.isArray(x.m.assignedTo) && x.m.assignedTo.length) ? ' · '+esc(x.m.assignedTo.join(', ')) : '';
        return '<button class="dash-link-row" onclick="selectMember(\''+safeId(x.m.id)+'\');openPerformance()"><span>'+esc(x.m.name)+'<small>최근 레슨 '+esc(_dashMD(x.last))+who+'</small></span><em>공유 →</em></button>';
      }).join('')
      +(o.noLink.length>LIM?_dashMore('nolink', o.noLink.length, '명'):'')
      +'</div>';
  }
  // 녹음 동의 미기록 활성 회원 (v9.99) — 녹음하기 전에 동의를 받아 기록할 회원(최근 레슨 순). 거부한 회원은 수만 보여 준다
  if(o.rcNone.length){
    var rcShow=_dashOpenK('rc')?o.rcNone:o.rcNone.slice(0,LIM);
    out.rc='<div class="dash-card dash-rc-card"><h3>🎙 녹음 동의 미기록 활성 회원 <b>'+o.rcNone.length+'</b>명 <small>수업 녹음 전에 녹음·AI 정리 동의를 받아 기록해 주세요'+(o.rcNo?' · 거부 '+o.rcNo+'명':'')+'</small></h3>'
      +rcShow.map(function(x){
        var id=safeId(x.m.id), who=(o.isInfo && Array.isArray(x.m.assignedTo) && x.m.assignedTo.length) ? ' · '+esc(x.m.assignedTo.join(', ')) : '';
        return '<button class="dash-rc-row" onclick="selectMember(\''+id+'\');openConsentEdit(\''+id+'\')"><span>'+esc(x.m.name)+'<small>'+(x.last?'최근 레슨 '+esc(_dashMD(x.last)):'레슨 기록 없음')+who+'</small></span><em>기록 →</em></button>';
      }).join('')
      +(o.rcNone.length>LIM?_dashMore('rc', o.rcNone.length, '명'):'')
      +(o.isInfo?'<button class="rc-print" onclick="openConsentForm()">🖨 동의서 인쇄</button>':'')
      +'</div>';
  }
  if(o.isInfo){
    out.inst='<div class="dash-card dash-inst-card"><h3>지도자별 기록 <small>최근 7일·30일 일지 수 · 마지막 작성 · 60일간 기록이 없는 담당 활성 회원</small></h3><div class="dash-inst-list">'
      +INSTRUCTORS.map(function(i, ix){
        var a=o.instructorStats[i.name]; if(!a) return '';
        var k='idle'+ix, open=_dashOpenK(k);
        return '<div class="dash-inst-row">'
          +'<div class="dir-top"><span class="dir-name '+(i.role==='trainer'?'trainer':'pro')+'">'+esc(i.name)+'</span>'
          +'<span class="dir-n"><b>'+a.n7+'</b>7일</span><span class="dir-n"><b>'+a.n30+'</b>30일</span>'
          +'<span class="dir-last">'+(a.last?'마지막 '+esc(_dashMD(a.last))+' · '+esc(_dashAgo(a.last)):'기록 없음')+'</span></div>'
          +'<div class="dir-sub">담당 활성 '+a.active+'명 · '+(a.idle.length?'<button class="dir-idle" onclick="dashToggle(\''+k+'\')">60일 기록 없음 <b>'+a.idle.length+'</b>명 '+(open?'▲':'▼')+'</button>':'60일 기록 없음 0명')+' · 누적 '+a.total+'건'+((a.t30||a.a30)?' · 30일 체험 '+a.t30+'건 · 70분 분석 '+a.a30+'건':'')+'</div>'
          +((open && a.idle.length)?'<div class="dir-idle-list">'+a.idle.map(function(x){ return '<button onclick="selectMember(\''+safeId(x.m.id)+'\')">'+esc(x.m.name)+'<small>'+(x.last?'마지막 '+esc(_dashMD(x.last)):'기록 없음')+'</small></button>'; }).join('')+'</div>':'')
          +'</div>';
      }).join('')+'</div></div>';
    var uniq=function(list){ var u={}; list.forEach(function(x){ u[x.m.id]=1; }); return Object.keys(u).length; };
    var none='<div class="empty-state" style="padding:16px">해당 회원이 없습니다</div>';
    out.warn='<div class="dash-card dash-warn-card"><h3>⚠️ 만료됐는데 최근 30일 레슨 있음 <b>'+uniq(o.expLess)+'</b>명 <small>결제·재등록을 확인하고 유효기간을 고쳐 주세요</small></h3>'
      +(o.expLess.length?'<div class="dash-warn-list">'+o.expLess.map(function(x){
        return '<button class="dash-warn-row" onclick="selectMember(\''+safeId(x.m.id)+'\')"><span>'+esc(x.m.name)+'<small>'+x.kind+' '+(x.exp?'만료 '+esc(x.exp):'유효기간 미입력')+' · 최근 레슨 '+esc(_dashMD(x.last))+(x.after?' · 만료 후 '+x.after+'회':'')+'</small></span><em>확인 →</em></button>';
      }).join('')+'</div>':none)
      +'</div>'
      +'<div class="dash-card dash-warn-card"><h3>📈 구매 횟수 초과 <b>'+uniq(o.overUse)+'</b>명 <small>구매한 횟수보다 일지가 많은 회원 — 재등록·결제를 확인해 주세요</small></h3>'
      +(o.overUse.length?'<div class="dash-warn-list">'+o.overUse.map(function(x){
        return '<button class="dash-warn-row" onclick="selectMember(\''+safeId(x.m.id)+'\')"><span>'+esc(x.m.name)+'<small>'+x.kind+' '+x.used+'/'+x.total+'회 (+'+(x.used-x.total)+')</small></span><em>확인 →</em></button>';
      }).join('')+'</div>':none)
      +'</div>';
  }
  if(o.isAdmin){
    setTimeout(function(){ try{ _dashTxMissFill(); }catch(e){} }, 0);
    out.tx='<div class="dash-card dash-txmiss" id="dash-txmiss">'+_dashTxMissHtml()+'</div>';
    // 타석 PC 상태(하트비트, A3) — 대시보드가 보이는 동안 60초마다 새로 (js/app_live.js)
    if(typeof _hbDashHtml==='function'){ out.hb=_hbDashHtml(); setTimeout(function(){ try{ hbEnsure(); }catch(e){} }, 0); }
  }
  return out;
}
// 관리자 '원문 없는 녹음 일지 N건'(D9) — 서버에서 개수만 센다(5분마다 새로). 늘어나면 녹음 원문이 지워지고 있다는 신호
var _txMiss={at:0, tryAt:0, busy:false, all:null, recent:null, err:false};
function _dashTxMissHtml(){
  var c=_txMiss;
  if(c.all==null) return '<h3>🎙 원문 없는 녹음 일지 <small>'+(c.err?'확인하지 못했어요 — 잠시 후 대시보드를 다시 열어 주세요':'확인 중…')+'</small></h3>';
  return '<h3>🎙 원문 없는 녹음 일지 <b class="'+(c.all?'warn':'ok')+'">'+c.all+'</b>건'+(c.recent!=null?' · 최근 30일 '+c.recent+'건':'')
    +' <small>AI로 정리된 녹음 일지인데 서버에 녹음 원문이 없는 것 — 늘어나면 원문이 지워지고 있다는 신호예요</small></h3>';
}
async function _dashTxMissFill(){
  if(S.currentRole!=='admin') return;
  var put=function(){ var el=document.getElementById('dash-txmiss'); if(el) el.innerHTML=_dashTxMissHtml(); };
  if(_txMiss.busy) return;
  if(_txMiss.all!=null && Date.now()-_txMiss.at<300000){ put(); return; }
  if(Date.now()-_txMiss.tryAt<60000){ put(); return; }   // 1분 안에는 다시 묻지 않음 — 실패했을 때 화면을 다시 그릴 때마다 묻지 않게
  if(S.cloudSync==='auth'){ put(); return; }               // 잠긴 DB 에 로그인 전 — 0건으로 잘못 보이지 않게, 로그인 뒤 다시
  if(typeof cloud==='undefined' || !cloud.enabled){ _txMiss.err=true; put(); return; }
  _txMiss.busy=true; _txMiss.tryAt=Date.now();
  try{
    var r=await Promise.all([cloud.countTxMissing(), cloud.countTxMissing(_dashCut(29))]);
    if(r[0]==null){ _txMiss.err=true; }
    else { _txMiss.all=r[0]; _txMiss.recent=r[1]; _txMiss.err=false; _txMiss.at=Date.now(); }
  }catch(e){ _txMiss.err=true; }
  _txMiss.busy=false;
  put();
}
// 홈 대시보드 — 회원을 선택하지 않은 기본 화면 (로그인 착지점).
// 예전엔 담당 첫 회원이 자동 선택돼 "첫 화면이 맨날 로버트" 였음.
function renderDashboard(){
  var isInfo = S.currentRole==='infodesk'||S.currentRole==='admin';
  var visibleMembers = S.members.filter(function(m){
    if(m.ownerWatch) return false;   // 관찰용 회원은 통계·목록 어디에도 산입 안 함 (사이드바에서만 접근)
    if(isInfo) return true;
    return m.assignedTo && m.assignedTo.indexOf(S.currentUser)!==-1;
  });
  var totalMembers = visibleMembers.length;
  var totalSessions = 0;
  var proSessions = 0;
  var trainerSessions = 0;
  var thisMonthSessions = 0;
  var todaySessions = 0;
  var todayStr = today();
  var thisMonth = today().slice(0,7);
  var expiringMembers = [];
  var recentActivity = [];
  visibleMembers.forEach(function(m){
    var sess = S.sessions[m.id]||[];
    totalSessions += sess.length;
    sess.forEach(function(s){
      if(getRole(s.author)==='pro') proSessions++;
      else trainerSessions++;
      if(s.date.slice(0,7)===thisMonth) thisMonthSessions++;
      if(s.date===todayStr) todaySessions++;
      recentActivity.push({member:m.name, mid:m.id, date:s.date, time:s.time||'', author:s.author, content:s.content, id:s.id, _addedAt:s._addedAt, kind:s.kind, stage:s.stage});
    });
    // 레슨/PT 각각 만료 임박 체크
    ['golfLessonExpiry','golfPTExpiry','expiry'].forEach(function(key){
      var val = m[key];
      if(!val) return;
      // expiry는 레슨/PT 값이 있으면 건너뜀 (하위호환용)
      if(key==='expiry' && (m.golfLessonExpiry||m.golfPTExpiry)) return;
      var d = daysUntilExpiry(val);
      if(d!==null && d>=0 && d<=30){
        var label = key==='golfPTExpiry'?'PT':(key==='golfLessonExpiry'?'레슨':'');
        expiringMembers.push({name:m.name+(label?' ('+label+')':''), days:d, expiry:val});
      }
    });
  });
  recentActivity.sort(sessionCompare); // 날짜+시간 기준 최신순 (앱 공통 정렬 규칙)
  recentActivity = recentActivity.slice(0,15);
  expiringMembers.sort(function(a,b){return a.days-b.days;});
  var isStaff = S.currentRole==='pro'||S.currentRole==='trainer';
  var isAdmin = S.currentRole==='admin';
  var d7=_dashCut(6), d30=_dashCut(29), d60=_dashCut(59);   // 최근 7·30·60일 (오늘 포함)
  // 지도자별 기록 (D1) — 예전엔 누적 건수만 보여 '요즘 누가 안 쓰는지'가 안 보였다.
  // 최근 7일·30일 일지 수 · 마지막 작성일 · 담당 활성 회원 중 60일간 본인 기록이 없는 회원 (프로는 레슨, 트레이너는 PT 유효기간 기준)
  var instructorStats = {};
  INSTRUCTORS.forEach(function(i){ instructorStats[i.name]={total:0, n7:0, n30:0, t30:0, a30:0, last:'', active:0, idle:[]}; });
  if(isInfo) visibleMembers.forEach(function(m){
    var sess=S.sessions[m.id]||[];
    sess.forEach(function(s){
      if(!instructorStats.hasOwnProperty(s.author)) return;
      var a=instructorStats[s.author], d=String(s.date||'');
      a.total++; if(d>=d7) a.n7++; if(d>=d30){ a.n30++; var _k=sessionKind(s); if(_k==='trial') a.t30++; else if(_k==='analysis') a.a30++; } if(d>a.last) a.last=d;
    });
    INSTRUCTORS.forEach(function(i){
      if(!(m.assignedTo && m.assignedTo.indexOf(i.name)!==-1) || !memberActive(m, i.role)) return;
      var a=instructorStats[i.name]; a.active++;
      var last=_dashLast(sess, function(s){ return s.author===i.name; });
      if(last<d60) a.idle.push({m:m, last:last});
    });
  });
  Object.keys(instructorStats).forEach(function(k){ instructorStats[k].idle.sort(function(a,b){ return a.last.localeCompare(b.last); }); });
  // 리포트 링크 없는 활성 회원 (D2) — 레슨 기록은 있는데 링크를 한 번도 못 받은 회원, 최근 레슨 순
  var noLink = visibleMembers.filter(function(m){ return !m.reportId && memberActive(m) && (S.sessions[m.id]||[]).length>0; })
    .map(function(m){ return {m:m, last:_dashLast(S.sessions[m.id])}; })
    .sort(function(a,b){ return b.last.localeCompare(a.last); });
  // 인포데스크 확인 목록 (D5) — ① 유효기간이 지났거나 비었는데 최근 30일 레슨이 있는 회원(레슨·PT 각각) ② 구매 횟수보다 일지가 많은 회원
  var expLess = [], overUse = [];
  if(isInfo) visibleMembers.forEach(function(m){
    var sess=S.sessions[m.id]||[];
    [['pro','레슨'],['trainer','PT']].forEach(function(k){
      var mine=sess.filter(function(s){ return getRole(s.author)===k[0] && sessionKind(s)!=='trial'; });   // 체험은 유효기간·구매 횟수와 무관 (v10.01)
      var last=_dashLast(mine);
      if(!last || last<d30) return;
      var exp=expiryFor(m, k[0]), dd=exp?daysUntilExpiry(exp):null;
      if(exp && dd!==null && dd>=0) return;   // 아직 유효
      expLess.push({m:m, kind:k[1], exp:exp, last:last, after:exp?mine.filter(function(s){ return String(s.date||'')>exp; }).length:0});
    });
    var st=stats(m.id), lc=parseInt(m.golfLessonCount)||0, pc=parseInt(m.golfPTCount)||0;
    if(lc>0 && st.pro>lc) overUse.push({m:m, kind:'레슨', used:st.pro, total:lc});
    if(pc>0 && st.trainer>pc) overUse.push({m:m, kind:'PT', used:st.trainer, total:pc});
  });
  expLess.sort(function(a,b){ return b.last.localeCompare(a.last); });
  overUse.sort(function(a,b){ return (b.used-b.total)-(a.used-a.total); });
  // 'AI 정리 대기' 일지 (D3) — 담당자는 본인 일지, 관리자는 전체 (일지 카드 배지와 같은 대상·기준). 관찰용 회원 제외
  var aiWait = [];
  if(isStaff || isAdmin) S.members.forEach(function(m){
    if(m.ownerWatch) return;
    (S.sessions[m.id]||[]).forEach(function(s){ var ap=aiPendingState(s); if(ap && (isAdmin || s.author===S.currentUser)) aiWait.push({m:m, s:s, st:ap}); });
  });
  aiWait.sort(function(a,b){ return sessionCompare(a.s,b.s); });
  // 녹음 동의 미기록 활성 회원 (v9.99) — 인포데스크·관리자는 전체, 프로·트레이너는 담당 회원. 거부한 회원은 따로 수만
  var rcNone = [], rcNo = 0;
  visibleMembers.forEach(function(m){ if(!memberActive(m)) return; var rs=recConsentState(m); if(rs==='no') rcNo++; else if(!rs) rcNone.push({m:m, last:_dashLast(S.sessions[m.id])}); });
  rcNone.sort(function(a,b){ return b.last.localeCompare(a.last) || String(a.m.name||'').localeCompare(String(b.m.name||'')); });
  // 회원별 진행률 — 구매 횟수보다 많이 기록되면 100%를 넘긴 값을 그대로 보여 준다(예: 12/10 · 120%). 예전엔 100%에서 멈춰 초과가 안 보였다 (D5)
  // 체험 · 70분 분석 점검 (v10.01) — 최근 60일의 체험·분석 일지와 아직 정식 등록 전인 체험 회원.
  // 인포데스크·관리자는 전체, 프로·트레이너는 담당 회원만 (visibleMembers 기준)
  var kindRows = {trial:[], analysis:[]}, trialMembers = [];
  visibleMembers.forEach(function(m){
    var sess=S.sessions[m.id]||[];
    sess.forEach(function(s){ var k=sessionKind(s); if(k && String(s.date||'')>=d60) kindRows[k].push({m:m, s:s}); });
    if(isTrialMember(m)) trialMembers.push({m:m, last:_dashLast(sess, function(s){ return sessionKind(s)==='trial'; })});
  });
  kindRows.trial.sort(function(a,b){ return sessionCompare(a.s,b.s); });
  kindRows.analysis.sort(function(a,b){ return sessionCompare(a.s,b.s); });
  trialMembers.sort(function(a,b){ return String(b.last||b.m.registeredDate||'').localeCompare(String(a.last||a.m.registeredDate||'')); });
  var memberProgress = visibleMembers.filter(function(m){ return !isTrialMember(m); }).map(function(m){
    var sess = (S.sessions[m.id]||[]);
    var st = stats(m.id);
    var lessonTotal = parseInt(m.golfLessonCount)||0;
    var ptTotal = parseInt(m.golfPTCount)||0;
    var lessonRaw = lessonTotal>0?Math.round(st.pro/lessonTotal*100):0;
    var ptRaw = ptTotal>0?Math.round(st.trainer/ptTotal*100):0;
    return {name:m.name, id:m.id, total:sess.length, lessonPct:Math.min(100,lessonRaw), ptPct:Math.min(100,ptRaw), lessonRaw:lessonRaw, ptRaw:ptRaw,
      lessonOver:lessonTotal>0&&st.pro>lessonTotal, ptOver:ptTotal>0&&st.trainer>ptTotal, pro:st.pro, trainer:st.trainer, lessonTotal:lessonTotal, ptTotal:ptTotal};
  }).sort(function(a,b){return b.total-a.total;});
  var cards = _dashCards({isInfo:isInfo, isAdmin:isAdmin, instructorStats:instructorStats, noLink:noLink, expLess:expLess, overUse:overUse, aiWait:aiWait, rcNone:rcNone, rcNo:rcNo, kindRows:kindRows, trialMembers:trialMembers, d30:d30});
  var todayLabel = (function(){ var d=new Date(); return (d.getMonth()+1)+'월 '+d.getDate()+'일 '+['일','월','화','수','목','금','토'][d.getDay()]+'요일'; })();
  return `
  <div class="dashboard">
    <div class="dash-header">
      <h2>${isStaff?('안녕하세요, '+esc(S.currentUser)+'님 👋'):'대시보드'}</h2>
      <span class="dash-ver">${todayLabel} · ${APP_VERSION.version}</span>
    </div>
    ${S.currentRole!=='infodesk'?'<button class="dash-live-btn" onclick="openLiveSession()">🏌️ 수업 센터 <small>타석 레슨 시작 · 트랙맨 샷 자동 저장</small></button>':''}
    ${S.currentRole!=='infodesk'?(function(){ try{ setTimeout(function(){ if(typeof _rvFillPushCta==='function') _rvFillPushCta(); },0); }catch(e){} return '<div id="dash-push-cta" class="rvn-push dash-push-cta">'+(window.__rvCtaHtml||'')+'</div>'; })():''}
    ${(function(){
      var dm=visibleMembers.filter(function(m){return m.reportDirty&&m.reportId&&(isInfo||(typeof _canReview==='function'&&_canReview(m)));});
      if(!dm.length) return '';
      // 오래 밀린 순으로 — 며칠씩 방치된 검토부터 위에
      dm.sort(function(a,b){ return String(a.reportDirty).localeCompare(String(b.reportDirty)); });
      return '<div class="dash-card dash-review-card"><h3>📤 리포트 검토 대기 <b>'+dm.length+'</b>명 <small>검토 완료를 눌러야 회원 링크에 반영됩니다</small></h3>'
        +dm.map(function(m){
          var last=(S.sessions[m.id]||[]).slice().sort(sessionCompare)[0];
          var lastD=last&&last.date ? String(last.date).slice(5).replace('-','.') : '';
          var days=Math.floor((Date.now()-(Date.parse(m.reportDirty)||Date.now()))/86400000);
          var wait=days<=0?'오늘':days+'일째 대기';
          var who=(isInfo&&typeof _reviewOwner==='function')?_reviewOwner(m):'';
          return '<button class="dash-review-row" onclick="selectMember(\''+safeId(m.id)+'\');openPerformance()">'
            +'<span>'+esc(m.name)+((lastD||who)?'<small>'+(lastD?'레슨 '+esc(lastD):'')+(who?(lastD?' · ':'')+'검토 '+esc(who):'')+'</small>':'')+'</span>'
            +'<i class="drr-days'+(days>=3?' late':'')+'">'+wait+'</i>'
            +'<em>검토 →</em></button>';
        }).join('')
        +'</div>';
    })()}
    ${cards.hb}
    ${cards.ai}
    <div class="dash-stats">
      <div class="dash-stat"><div class="ds-val green">${todaySessions}</div><div class="ds-lbl">오늘 세션</div></div>
      <div class="dash-stat"><div class="ds-val blue">${thisMonthSessions}</div><div class="ds-lbl">이번 달</div></div>
      <div class="dash-stat"><div class="ds-val">${totalMembers}</div><div class="ds-lbl">회원</div></div>
      <div class="dash-stat"><div class="ds-val">${totalSessions}</div><div class="ds-lbl">총 세션</div></div>
      <div class="dash-stat"><div class="ds-val amber">${trainerSessions}</div><div class="ds-lbl">PT 세션</div></div>
    </div>
    ${cards.kind}
    ${cards.link}
    ${cards.rc}
    ${cards.inst}
    <div class="dash-grid">
      <div class="dash-card">
        <h3>만료 임박 회원</h3>
        ${expiringMembers.length>0?'<div class="dash-expire-list">'+expiringMembers.map(function(e){
          return '<div class="dash-expire-item"><span>'+esc(e.name)+'</span><span class="exp-badge exp-soon">D-'+e.days+'</span><span class="de-date">~'+esc(e.expiry)+'</span></div>';
        }).join('')+'</div>':'<div class="empty-state" style="padding:20px">30일 이내 만료 회원이 없습니다</div>'}
      </div>
      ${cards.warn}
      ${cards.tx}
    </div>
    <div class="dash-card" style="margin-top:12px">
      <h3>회원별 진행률</h3>
      <div class="dash-progress-list">
        ${memberProgress.map(function(p){
          return '<div class="dash-prog-row" onclick="selectMember(\''+safeId(p.id)+'\');closeDashboard()">'+
            '<span class="dp-name">'+esc(p.name)+'</span>'+
            '<div class="dp-bars">'+
              '<div class="dp-bar-group"><span class="dp-lbl">레슨</span><div class="dp-bar-wrap"><div class="dp-bar pro'+(p.lessonOver?' over':'')+'" style="width:'+p.lessonPct+'%"></div></div><span class="dp-pct'+(p.lessonOver?' over':'')+'">'+p.pro+'/'+p.lessonTotal+(p.lessonOver?' <em>'+p.lessonRaw+'%</em>':'')+'</span></div>'+
              '<div class="dp-bar-group"><span class="dp-lbl">PT</span><div class="dp-bar-wrap"><div class="dp-bar trainer'+(p.ptOver?' over':'')+'" style="width:'+p.ptPct+'%"></div></div><span class="dp-pct'+(p.ptOver?' over':'')+'">'+p.trainer+'/'+p.ptTotal+(p.ptOver?' <em>'+p.ptRaw+'%</em>':'')+'</span></div>'+
            '</div>'+
          '</div>';
        }).join('')}
      </div>
    </div>
    <div class="dash-card" style="margin-top:12px">
      <h3>최근 활동 (최근 15건)</h3>
      <div class="dash-recent">
        ${recentActivity.map(function(a){
          var prevTxt=String(a.content||'').replace(/^##\s+/gm,'').replace(/\*\*/g,'').replace(/^[-•·]\s+/gm,'').replace(/\s+/g,' ').trim();
          return '<div class="dash-recent-item clickable" onclick="openSessionFromDash(\''+safeId(a.mid)+'\',\''+safeId(a.id)+'\')"><span class="dr-date">'+esc(a.date)+(a.time?'<em class="dr-time">'+esc(timeLabel(a.time))+'</em>':'')+'</span><span class="dr-member">'+esc(a.member)+'</span><span class="dr-author role-tag '+(getRole(a.author)==='pro'?'pro':'trainer')+'">'+(getRole(a.author)==='pro'?'PRO':'PT')+'</span>'+kindTag(a)+'<span class="dr-content">'+esc(prevTxt.slice(0,50))+(prevTxt.length>50?'…':'')+'</span><span class="dr-open">열기 ›</span></div>';
        }).join('')||'<div class="empty-state" style="padding:20px">최근 활동이 없습니다</div>'}
      </div>
    </div>
  </div>`;
}

function addMember(){
  const name = S.newMember.name.trim();
  if(!name){alert('이름을 입력하세요'); return;}
  const id = uid();
  const color = AVATAR_COLORS[S.members.length % AVATAR_COLORS.length];
  const m = {
    id, name, color,
    phone:S.newMember.phone||'', email:S.newMember.email||'',
    registeredDate:S.newMember.registeredDate||today(),
    golfLessonCount:S.newMember.golfLessonCount,
    golfPTCount:S.newMember.golfPTCount,
    golfLessonAmount:S.newMember.golfLessonAmount,
    golfPTAmount:S.newMember.golfPTAmount,
    expiry:S.newMember.expiry||'',
    golfLessonExpiry:S.newMember.golfLessonExpiry||'',
    golfPTExpiry:S.newMember.golfPTExpiry||'',
    assignedTo:S.newMember.assignedTo||[],
    memberType:S.newMember.memberType||'pt_lesson',
    handicap:S.newMember.handicap||'',
    avgScore:S.newMember.avgScore||'',
    goal:S.newMember.goal||'',
    focusPoints:S.newMember.focusPoints||''
  };
  var rcSet = (typeof _rcApply==='function') && _rcApply(m, S.newMember);   // 등록하면서 받은 녹음·AI 정리 동의(보통 서면)
  S.members.push(m);
  S.assessments[id] = {};
  S.sessions[id] = [];
  S.selectedMember = id;
  S.showAddMember = false;
  logActivity('회원 등록', id, name);
  logAudit('member','회원 등록',name,{phone:m.phone,email:m.email,registeredDate:m.registeredDate,expiry:m.expiry});
  if(rcSet) _rcLog(m);
  save(); render();
  syncMemberUp(m);
}


async function handleFileUpload(input, view){
  var files=Array.from(input.files||[]);
  if(!files.length)return;
  var existing=S.newSession.media||[];
  // view별로 1개만 허용
  if(view){
    var exists = existing.find(function(x){return x.view===view;});
    if(exists){alert(view==='front'?'정면 영상이 이미 있습니다':'측면 영상이 이미 있습니다');input.value='';return;}
  }
  var MAX_FILE_SIZE = 100*1024*1024;
  if(!mediaDB.db){
    var ok = await mediaDB.init();
    if(!ok){alert('브라우저가 IndexedDB를 지원하지 않습니다.\nURL 입력을 사용해주세요.');input.value='';return;}
  }
  if(navigator.storage && navigator.storage.persist){
    try{await navigator.storage.persist();}catch(e){}
  }
  var est = await getStorageEstimate();
  if(est && est.quota){
    var totalWanted = files.reduce(function(a,f){return a+f.size;},0);
    var remaining = est.quota - est.usage;
    if(totalWanted > remaining * 0.8){
      console.warn('storage low');
      input.value=''; return;
    }
  }
  input.value='';
  for(var i=0;i<files.length;i++){
    var origFile = files[i];
    if(origFile.size > MAX_FILE_SIZE){
      alert(origFile.name+' : '+(origFile.size/1024/1024).toFixed(1)+'MB\n파일당 최대 100MB까지 가능합니다.');
      continue;
    }
    S.uploading++;
    S.uploadMsg = '저장 중...';
    render();
    var file = origFile;
    var mediaId = 'm_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);
    var resolvedMime = file.type || inferMime(file.name);
    var saved = await mediaDB.put(mediaId, file, {mimeType:resolvedMime, name:file.name});
    S.uploading--;
    S.uploadMsg = '';
    if(!saved){
      console.warn('file save failed');
      render();
      continue;
    }
    var verify = await mediaDB.get(mediaId);
    if(!verify || !verify.blob){
      console.warn('file verify failed');
      render();
      continue;
    }
    try{S.mediaUrls[mediaId] = URL.createObjectURL(file);}catch(e){}
    var mediaItem = {type:'file', view:view||'other', name:file.name, mimeType:resolvedMime, size:file.size, mediaId:mediaId};
    // R2 업로드 (백그라운드) — 성공 시 r2Key 기록
    if(r2.enabled){
      mediaItem.r2Key = mediaId;
      mediaItem.r2Status = 'uploading';
      (function(item, blob, sessDraft){
        r2.upload(mediaId, blob).then(function(ok){
          item.r2Status = ok ? 'synced' : 'failed';
          render();
          // 이미 세션이 저장된 이후라면 세션 메타를 재업로드해서 r2Key 동기화
          try{
            var sid = S.selectedMember;
            var stored = sid && (S.sessions[sid]||[]).find(function(x){
              return (x.media||[]).some(function(mm){return mm.mediaId===mediaId;});
            });
            if(stored) syncSessionUp(sid, stored);
          }catch(e){}
        });
      })(mediaItem, file, S.newSession);
    }
    S.newSession.media.push(mediaItem);
    render();
    if(view) break; // view별 1개만
  }
}
async function handleExerciseVideoUpload(input){
  var files = Array.from(input.files||[]);
  if(!files.length) return;
  input.value='';
  for(var i=0;i<files.length;i++){
    await handleFileUploadSingle(files[i], 'exercise');
  }
}
async function handleFileUploadSingle(file, view){
  var MAX_FILE_SIZE = 100*1024*1024;
  if(file.size > MAX_FILE_SIZE){
    alert(file.name+' : '+(file.size/1024/1024).toFixed(1)+'MB\n파일당 최대 100MB까지 가능합니다.');
    return;
  }
  if(!mediaDB.db){
    var ok = await mediaDB.init();
    if(!ok){alert('브라우저가 IndexedDB를 지원하지 않습니다.');return;}
  }
  S.uploading++;
  S.uploadMsg = '저장 중...';
  render();
  var processed = file;
  var mediaId = 'm_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);
  var resolvedMime = processed.type || inferMime(file.name);
  var saved = await mediaDB.put(mediaId, processed, {mimeType:resolvedMime, name:file.name});
  S.uploading--;
  S.uploadMsg = '';
  if(!saved){console.warn('file save failed'); render(); return;}
  try{S.mediaUrls[mediaId] = URL.createObjectURL(processed);}catch(e){}
  var mediaItem = {type:'file', view:view, name:file.name, mimeType:resolvedMime, size:processed.size, mediaId:mediaId};
  if(r2.enabled){
    mediaItem.r2Key = mediaId;
    mediaItem.r2Status = 'uploading';
    (function(item, blob){
      r2.upload(mediaId, blob).then(function(ok){
        item.r2Status = ok ? 'synced' : 'failed';
        render();
        // 세션이 이미 저장된 뒤 업로드가 끝났으면 세션 메타를 재동기화 (r2Key 반영)
        try{
          var sid = S.selectedMember;
          var stored = sid && (S.sessions[sid]||[]).find(function(x){
            return (x.media||[]).some(function(mm){return mm.mediaId===mediaId;});
          });
          if(stored) syncSessionUp(sid, stored);
        }catch(e){}
      });
    })(mediaItem, processed);
  }
  S.newSession.media.push(mediaItem);
  render();
}
// 업로드 실패 영상 수동 재업로드 (세션카드 배지에서 호출)
async function retryMediaUpload(sid, mi){
  var mid = S.selectedMember;
  var sess = (S.sessions[mid]||[]).find(function(x){return x.id===sid;});
  var item = sess && sess.media && sess.media[mi];
  if(!item) return;
  if(!item.mediaId){ alert('로컬 원본이 없어 재업로드할 수 없습니다'); return; }
  var rec = await mediaDB.get(item.mediaId);
  if(!rec || !rec.blob){ alert('이 기기에 원본이 없습니다.\n업로드했던 기기에서 앱을 열면 자동 재업로드됩니다.'); return; }
  item.r2Status='uploading'; render();
  var ok = await r2.upload(item.r2Key||item.mediaId, rec.blob);
  item.r2Status = ok ? 'synced' : 'failed';
  if(ok){ item.r2Key = item.r2Key||item.mediaId; syncSessionUp(mid, sess); }
  try{save();}catch(e){}
  render();
  liveToastSafe(ok ? '☁ 영상 업로드 완료 — 다른 기기에서도 보입니다' : '업로드 실패 — 네트워크 확인 후 다시 시도');
}
async function removeMediaFile(idx){
  var m = S.newSession.media[idx];
  if(m && m.mediaId){
    await mediaDB.del(m.mediaId);
        if(m.r2Key || m.mediaId) r2.remove(m.r2Key||m.mediaId);
    if(S.mediaUrls[m.mediaId]){URL.revokeObjectURL(S.mediaUrls[m.mediaId]); delete S.mediaUrls[m.mediaId];}
  }
  S.newSession.media.splice(idx,1);
  render();
}
function updateMediaUrl(idx,val){S.newSession.mediaUrls[idx]=val;}
function toggleLoop(vid){
  var v=document.getElementById(vid);
  var btn=document.getElementById('loop_'+vid);
  if(!v)return;
  v.loop=!v.loop;
  if(btn){btn.classList.toggle('active',v.loop);}
}
// 영상 로드 실패 시 사용자 안내 (R2 누락 / CORS / 디코딩 실패 등)
function onVideoError(videoEl, vid){
  try{
    var wrap=document.getElementById('wrap_'+vid);
    if(!wrap || wrap.querySelector('.sm-error')) return;
    var reason='영상을 불러올 수 없습니다';
    var err=videoEl && videoEl.error;
    if(err){
      if(err.code===2) reason='네트워크 오류 — R2 연결 확인';
      else if(err.code===3) reason='영상 디코딩 실패 — 포맷 문제';
      else if(err.code===4) reason='영상 파일 없음 — 업로드 기기에서 다시 열어 R2 동기화가 완료되면 표시됩니다';
    }
    var src=videoEl ? videoEl.currentSrc || videoEl.src : '';
    var note=document.createElement('div');
    note.className='sm-error';
    var safe=safeUrl(src);
    note.innerHTML=reason+(safe?' · <a href="'+esc(safe)+'" target="_blank" rel="noopener">새 창 열기</a>':'');
    wrap.appendChild(note);
  }catch(e){}
}
function setSpeed(vid,spd){
  var v=document.getElementById(vid);
  var label=document.getElementById('spd_'+vid);
  if(!v)return;
  v.playbackRate=spd;
  if(label) label.textContent=spd+'x';
  var wrap=document.getElementById('wrap_'+vid);
  if(wrap){
    wrap.querySelectorAll('.vc-btn').forEach(function(b){
      if(b.textContent.indexOf('x')!==-1 && b.textContent.indexOf('반복')===-1){
        b.classList.toggle('active', parseFloat(b.textContent)===spd);
      }
    });
  }
}
function openMediaView(src){
  var d=document.createElement('div');d.className='media-overlay';
  d.onclick=function(){d.remove();};
  d.innerHTML='<img src="'+esc(safeUrl(src))+'" style="max-width:92vw;max-height:92vh;border-radius:8px">';
  document.body.appendChild(d);
}


async function deleteSession(id){
  if(!confirm('이 세션 기록을 삭제하시겠습니까?')) return;
  // 잠긴 DB: 이 기기 토큰이 지금 유효할 때만 지운다 — 무효(취소·만료)면 첨부 영상만 지워지고 일지는 서버에 오류 없이 남는다(무효면 비밀번호 로그인부터)
  if(typeof _lockedWriteOk==='function' && !(await _lockedWriteOk())){ if(S.currentRole) liveToastSafe('지금은 삭제할 수 없어요 — 연결을 확인한 뒤 다시 눌러 주세요'); return; }
  const mid = S.selectedMember;
  var sess = (S.sessions[mid]||[]).find(function(x){return x.id===id;});
  if(sess && sess.media){
    for(var i=0;i<sess.media.length;i++){
      var m = sess.media[i];
      if(m.mediaId){
        await mediaDB.del(m.mediaId);
                if(m.r2Key || m.mediaId) r2.remove(m.r2Key||m.mediaId);
        if(S.mediaUrls[m.mediaId]){URL.revokeObjectURL(S.mediaUrls[m.mediaId]); delete S.mediaUrls[m.mediaId];}
      }
    }
  }
  S.sessions[mid] = (S.sessions[mid]||[]).filter(s => s.id!==id);
  if(!S.deletedSessionIds) S.deletedSessionIds = {};
  S.deletedSessionIds[id] = Date.now();   // tombstone — 머지에서 부활 방지
  logActivity('세션 삭제', mid, '');
  logAudit('session','세션 삭제', (S.members.find(function(x){return x.id===mid;})||{}).name||'', {sessionId:id, date:sess&&sess.date, author:sess&&sess.author});
  save(); render();
  try{ await cloud.deleteSession(id); }catch(e){ console.warn('[cloud] deleteSession await fail:', e); }
  try{ if(typeof autoPublishReport==='function') autoPublishReport(mid); }catch(e){}   // 고정 리포트 링크 자동 갱신
}

// ============ 기존 세션 자동 분석 (로컬) ============
// 앱 시작 3초 뒤 모든 일지의 로컬 요약(_ai)을 만든다 — 기기 저장(save)은 끝에 한 번만. 예전엔 일지마다 상태 전체를 기기에 다시 써서
// (일지 수 × 전체 크기) 앱을 켤 때마다 화면이 몇 초씩 멈췄고, 일지가 1,500건을 넘으면 페이지가 죽었다
function analyzeExistingSessions(){
  var count = 0;
  for(var mid in S.sessions){
    var sessions = S.sessions[mid]||[];
    for(var i=0;i<sessions.length;i++){
      if(sessions[i]._ai) continue;
      if(!sessions[i].content || sessions[i].content.trim().length<5) continue;
      generateLocalSummary(mid, sessions[i], true);
      count++;
    }
  }
  if(count>0){ try{ save(); }catch(e){} }
  if(count>0 && !(typeof _rvFormOpen==='function' && _rvFormOpen())) render();   // 입력 중(일지·회원 폼, 관리자 열쇠 칸)이면 다시 그리지 않음 — 친 글자가 지워지지 않게
}

// ============ 시작 ============
init();
setTimeout(function(){ analyzeExistingSessions(); }, 3000);
