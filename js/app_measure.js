// ============ 트랙맨 측정 (v10.06 · v10.07 항목 정리) ============
// 체험·70분 분석 때 측정기록지에 손으로 적고 계산하던 '클럽마다 10구 평균·표준편차'를 앱이 저장된 샷에서 바로 계산한다.
//
// 쓰는 법 — 수업 센터 타석 카드의 [아이언 테스트 시작]을 누르고 친다 → [아이언 테스트 종료](또는 수업 종료) → 회원 화면 [트랙맨 측정] 칸에 기록이 생긴다. 드라이버도 같다(v10.15 — 그 전에는 [📏 측정 시작] 하나)
//  · 측정 중에 친 샷은 타석 모드(레슨·선별 저장 / 연습·자동 저장)와 상관없이 전부 그 회원에게 저장된다.
//    (선별 저장 모드에서는 비포·애프터로 누르지 않은 샷이 미배정으로 남아 24시간 뒤 지워진다 — 측정 10구가 남지 않던 이유)
//  · 연습구 빼기 — 클럽마다 '마지막 10구'만 계산에 넣는다(앞에 친 연습구는 자동으로 빠짐).
//    기록의 [스윙별 보기]에서 샷을 눌러 넣고 뺄 수 있다.
//  · 표준편차는 트랙맨(TPS) 화면의 ± 와 같은 방식(÷n). 값이 안 잡힌 샷은 그 항목 계산에서만 빠지고, 몇 구로 계산했는지 같이 보인다.
//  · 기록이 둘 이상이면 첫 측정(비포) → 최근 측정(애프터) 비교가 자동으로 나온다 — 샷마다 비포·애프터를 누를 필요 없음.
//  · 측정한 날의 일지 [트랙맨] 줄에 측정값이 자동으로 붙는다(회원에게 보여 줄 수치만 — 볼스피드·캐리·좌우 탄착 폭).
//  · (v10.09) 영상도 고르지 않는다 — 클럽마다 볼스피드 상위 5구의 영상만 자동으로 보관하고 나머지 영상은 3일 뒤 지운다(app_measvid.js).
//  · (v10.12) 하루 = 측정 1회. 같은 날 기록이 여러 건이면(클럽을 따로 쟀거나 다시 쟀을 때) 클럽마다 1건만 쓴다(measDayViews) —
//    회원 화면 요약 · 비포→애프터 비교 · 일지 · 회원 리포트가 모두 같은 기준. 타석 카드에는 측정 중에도 평균·표준편차가 바로 보인다.
//  · (v10.12) 회원 리포트에는 연습구를 뺀 '표준을 낸 샷'만 나간다(measReportFilter). 리포트의 [트랙맨 측정] 칸(measReportData)에
//    10구 평균·표준편차 · 늘어나는 거리 · 가장 잘 맞은 샷의 영상이 자동으로 들어간다.
//  · (v10.15) 타석 카드의 버튼을 클럽마다 나눴다 — [아이언 테스트 시작] → 치고 → [아이언 테스트 종료] → [드라이버 테스트 시작] → 치고 → [드라이버 테스트 종료].
//    테스트 1번 = 클럽 1개 = 기록 1건(같은 날 기록은 measDayViews 가 하루로 묶는다). 테스트 중에는 받은 구 수(7 / 10구)와 타석 · 회원 이름이 크게 보이고,
//    끝나면 그 자리에 평균·표준편차와 '늘어나는 거리'가 큰 글씨로 나온다(회원에게 바로 보여 줄 수 있게).
//
// 저장 위치 — DB 표·칸을 새로 만들지 않는다 (인바디 기록과 같은 방식, Supabase 에서 SQL 을 실행할 필요 없음)
//  · 기록 1건 = assessments 표의 행 1개. item_key 'tmm_<날짜>_<구간>', result '측정'(지운 기록은 '삭제'), note 에 기록 내용(JSON).
//  · 기록에는 계산에 쓴 샷의 수치를 같이 담는다(샷 행이 지워지거나 최근 목록에서 밀려도 기록은 그대로). 샷 행 자체는 고치지 않는다.
//  · 지우기는 행을 없애지 않고 '삭제' 표시로 덮어쓴다 — 다른 기기에 남은 옛 사본이 머지 때 되살리지 않게.
//
// 보는 사람 — 프로·트레이너(담당 회원)·관리자. 인포데스크 화면에는 나오지 않는다.

var MEAS_PREFIX = 'tmm_';
var MEAS_N = 10;          // 클럽마다 계산에 넣는 샷 수 (마지막 N구)
var MEAS_KEEP = 18;       // 기록 하나에 클럽마다 담아 두는 샷 수 상한 (계산 10구 + 그 앞 연습구)
var MEAS_TOL = 120000;    // 타석 PC 시계 오차 허용 — 샷 자동 저장(reconcileAgentShots)과 같은 2분
var MEAS_MARK = '측정(평균±표준편차)';   // 일지 [트랙맨] 줄에서 측정값이 시작되는 표시
// 기록에 담는 샷 1개의 칸 순서 (i 샷 id(v10.07 까지의 기록은 앞 8자) · t 기록 기준 시각에서 몇 초 뒤 · 나머지는 m, m/s, °)
var MEAS_COLS = ['i','t','bs','cs','ca','fa','cp','fp','aa','sd','sm'];
// 계산 항목 — 이 목록만 고치면 표·비교·일지 문구가 같이 바뀐다 (회원 자료를 줄일 때 여기서 뺀다)
//  grp: 'm' 회원에게 보여 줄 수치 · 't' 트레이너 참고 수치 / good: 1 클수록 좋음 · -1 작을수록 좋음 · 0 방향 판단 없음
//  one: 값 하나(표준편차 없음) / log: 일지에 넣음 / hint: 표의 항목 이름 옆에 붙는 설명(회원에게 설명할 때 쓰는 말)
var MEAS_FIELDS = [
  {k:'bs',    label:'볼스피드',          unit:'m/s', grp:'m', good:1,  dec:1, log:1},
  {k:'top5',  label:'볼스피드 상위 5구', unit:'m/s', grp:'m', good:1,  dec:1, one:1},
  {k:'ca',    label:'캐리',              unit:'m',   grp:'m', good:1,  dec:1, log:1},
  {k:'width', label:'좌우 탄착 폭',      unit:'m',   grp:'m', good:-1, dec:1, one:1, log:1},
  {k:'cs',    label:'클럽스피드',        unit:'m/s', grp:'t', good:1,  dec:1},
  {k:'fa',    label:'페이스앵글',        unit:'°',   grp:'t', good:0,  dec:1, hint:'출발 방향'},
  {k:'cp',    label:'클럽패스',          unit:'°',   grp:'t', good:0,  dec:1, hint:'휘는 방향'},
  {k:'fp',    label:'페이스 투 패스',    unit:'°',   grp:'t', good:0,  dec:1}
];
// v10.07 — 스매시팩터(sm)·어택앵글(aa)은 표준 지표에서 빼기로 해(2026-12-15 결정) 위 목록에서 뺐다 → 표·비교에 나오지 않는다.
//  샷별 값은 기록에 계속 담아 둔다(MEAS_COLS). 이미 만든 기록도 그대로 읽힌다(기록마다 자기 cols 를 갖고 있음).

function measRole(){ return S.currentRole==='pro' || S.currentRole==='trainer' || S.currentRole==='admin'; }
function _tmParse(v){ try{ var o=JSON.parse(v&&v.note||''); return (o&&typeof o==='object')?o:null; }catch(e){ return null; } }
function _tmNum(x){ if(x===''||x==null) return null; var n=parseFloat(x); return isFinite(n)?n:null; }
function _tmR(v, d){ if(v==null) return null; var k=Math.pow(10, d==null?2:d); return Math.round(v*k)/k; }
function _tmFmt(v, dec){ if(v==null) return '-'; var s=Number(v).toFixed(dec==null?1:dec); return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s; }
function _tmSigned(v, dec){ if(v==null) return ''; var s=_tmFmt(Math.abs(v), dec); if(!(parseFloat(s)>0)) return '변화 없음'; return (v>0?'+':'-')+s; }
function _tmField(k){ for(var i=0;i<MEAS_FIELDS.length;i++){ if(MEAS_FIELDS[i].k===k) return MEAS_FIELDS[i]; } return null; }
function measClubName(c){ var k=(typeof _clubKo==='function') ? _clubKo(c) : c; return String(k||'') || '클럽 미지정'; }
function _tmDayLabel(date){
  try{ var p=String(date||'').split('-'); if(p.length!==3) return String(date||''); var d=new Date(+p[0], +p[1]-1, +p[2]); return (+p[1])+'.'+(+p[2])+' ('+['일','월','화','수','목','금','토'][d.getDay()]+')'; }catch(e){ return String(date||''); }
}
function _tmHM(ms){ try{ var d=new Date(ms); if(isNaN(d.getTime())) return ''; return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }catch(e){ return ''; } }
function _tmShotTime(s){ var t=Date.parse((s&&s.data&&s.data.measuredAt)||(s&&s.ts)); return isNaN(t) ? NaN : t; }

// ---------- 계산 ----------
// 평균·표준편차(÷n — 트랙맨 화면의 ± 와 같은 방식). 값이 없는 샷은 빼고 센다
function measStat(vals){
  var v=(vals||[]).filter(function(x){ return x!=null && isFinite(x); }), n=v.length;
  if(!n) return {n:0, mean:null, sd:null};
  var m=v.reduce(function(a,b){ return a+b; },0)/n;
  var q=v.reduce(function(a,b){ return a+(b-m)*(b-m); },0)/n;
  return {n:n, mean:m, sd:Math.sqrt(q)};
}
// 샷 1개 → 기록에 담는 값 (m · m/s · °). 야드·mph 로 들어온 샷은 바꿔 담는다
function measShotVals(s){
  var d=(s&&s.data)||{}, metric=(typeof _isMetricShot==='function') ? _isMetricShot(d) : true;
  var dist=function(v){ var x=_tmNum(v); return x==null ? null : _tmR(metric ? x : x*0.9144); };
  var spd=function(v){ var x=_tmNum(v); return x==null ? null : _tmR(metric ? x : x*0.44704); };
  var ang=function(v){ return _tmR(_tmNum(v)); };
  var fa=ang(d.faceAngle), cp=ang(d.clubPath), fp=ang(d.faceToPath);
  if(fp==null && fa!=null && cp!=null) fp=_tmR(fa-cp);
  var side=dist(d.totalSide); if(side==null) side=dist(d.carrySide);   // 좌우 = 사이드 토털(없으면 캐리 사이드) · 오른쪽 +, 왼쪽 −
  return {id:String((s&&s.id)||''), time:_tmShotTime(s), bs:spd(d.ballSpeed), cs:spd(d.clubSpeed), ca:dist(d.carry), fa:fa, cp:cp, fp:fp, aa:ang(d.attack), sd:side, sm:_tmR(_tmNum(d.smash))};
}
// 회원의 샷 목록 → 기록의 clubs. 클럽마다 시간순으로 놓고 마지막 MEAS_N구만 계산에 넣는다(그 앞은 연습구로 표시)
// t0 = 기록 기준 시각(ms). 같은 샷이 두 번 들어와도 한 번만(id · 트랙맨 측정 id)
// 수치가 있는 샷만, 시간순으로, 같은 샷은 한 번만 → [{s, v}]
function _measValid(shots){
  var seen={}, out=[];
  (shots||[]).map(function(s){ return {s:s, v:measShotVals(s)}; })
    .filter(function(x){ return x.v.bs!=null || x.v.ca!=null; })   // 수치가 없는 샷(영상만)은 뺀다
    .sort(function(a,b){ var ta=isNaN(a.v.time)?0:a.v.time, tb=isNaN(b.v.time)?0:b.v.time; return ta-tb; })
    .forEach(function(x){
      var d=x.s.data||{}, mk=d.measurementId ? 'm:'+d.measurementId : '';
      if(seen[x.v.id] || (mk && seen[mk])) return;
      seen[x.v.id]=1; if(mk) seen[mk]=1;
      out.push(x);
    });
  return out;
}
// one = 클럽 1개로 모으기(v10.15 클럽별 테스트 — 샷의 클럽 표시와 상관없이 그 테스트의 클럽으로 담는다). 없으면 샷의 클럽 표시대로 나눈다
function measBuildClubs(shots, t0, one){
  var by={}, order=[];
  _measValid(shots).forEach(function(x){
    var c=(one!=null) ? String(one) : String((x.s.data||{}).club||'');
    if(!by[c]){ by[c]=[]; order.push(c); }
    by[c].push(x.v);
  });
  return order.map(function(c){
    var L=by[c].slice(-MEAS_KEEP), cut=L.length-MEAS_N, x=[];
    var rows=L.map(function(v,i){
      if(i<cut) x.push(i);
      return MEAS_COLS.map(function(k){
        if(k==='i') return v.id;   // v10.09 — 샷 id 전체(영상 자동 선별이 이 id 로 샷을 찾는다). 그 전 기록은 앞 8자
        if(k==='t') return isNaN(v.time) ? 0 : Math.round((v.time-t0)/1000);
        return v[k]==null ? null : v[k];
      });
    });
    var o={club:c, s:rows}; if(x.length) o.x=x;
    return o;
  });
}
// 기록의 클럽 1개 → 샷 목록 [{i,t,bs,…,x(계산에서 뺌)}]
function measClubShots(rec, club){
  var cols=(rec&&rec.cols) ? String(rec.cols).split(',') : MEAS_COLS, ex={};
  ((club&&club.x)||[]).forEach(function(i){ ex[i]=1; });
  return ((club&&club.s)||[]).map(function(row, i){
    var o={idx:i, x:!!ex[i]};
    cols.forEach(function(k, j){ o[k]=(row[j]===undefined ? null : row[j]); });
    return o;
  });
}
// 클럽 1개의 계산 결과 → {n(계산에 넣은 샷), skip(뺀 샷), f:{항목:{n,mean,sd}}}
function measClubStats(rec, club){
  var all=measClubShots(rec, club), inc=all.filter(function(s){ return !s.x; });
  var out={n:inc.length, skip:all.length-inc.length, f:{}};
  MEAS_FIELDS.forEach(function(f){ if(!f.one) out.f[f.k]=measStat(inc.map(function(s){ return s[f.k]; })); });
  var bs=inc.map(function(s){ return s.bs; }).filter(function(x){ return x!=null; }).sort(function(a,b){ return b-a; }).slice(0,5);
  out.f.top5={n:bs.length, mean:bs.length ? bs.reduce(function(a,b){ return a+b; },0)/bs.length : null, sd:null};
  var sd=inc.map(function(s){ return s.sd; }).filter(function(x){ return x!=null; });
  out.f.width={n:sd.length, mean:sd.length>=2 ? Math.max.apply(null,sd)-Math.min.apply(null,sd) : null, sd:null};
  return out;
}

// ---------- 같은 날 측정 묶기 (v10.12) ----------
// 하루 = 측정 1회로 본다. 같은 날 기록이 여러 건이면 클럽마다 1건만 쓴다:
//  · 10구를 채운 기록 중 가장 나중 것. 10구를 채운 기록이 없으면 계산에 넣은 샷이 가장 많은 것(같으면 나중 것)
//  · 아이언과 드라이버를 따로 재도(기록 2건) 한 날의 측정으로 같이 보이고, 다시 잰 클럽은 다시 잰 기록이 쓰인다.
// recs = measRecords() 결과(오래된 것부터) → [{date, recs:[그날 기록], clubs:[{rec, c(기록 안의 클럽), ci(순번), n(계산에 넣은 샷)}]}] 오래된 날부터
function measDayViews(recs){
  var by={}, dates=[];
  (recs||[]).forEach(function(r){ var d=String((r&&r.date)||''); if(!by[d]){ by[d]=[]; dates.push(d); } by[d].push(r); });
  dates.sort();
  return dates.map(function(d){
    var pick={}, order=[];
    by[d].forEach(function(r){
      ((r&&r.clubs)||[]).forEach(function(c, ci){
        var k=String(c.club||''), n=measClubStats(r, c).n, cur=pick[k];
        if(!n) return;
        if(!cur){ order.push(k); pick[k]={rec:r, c:c, ci:ci, n:n}; return; }
        if(n>=MEAS_N || (cur.n<MEAS_N && n>=cur.n)) pick[k]={rec:r, c:c, ci:ci, n:n};
      });
    });
    return {date:d, recs:by[d], clubs:order.map(function(k){ return pick[k]; })};
  });
}
function _measViewOf(views, date){ for(var i=0;i<(views||[]).length;i++){ if(views[i].date===date) return views[i]; } return null; }
// 이 기록의 이 클럽이 그날 '쓰이는' 것인가 (아니면 같은 날 다시 잰 기록이 대신 쓰인다)
function _measViewUses(view, rec, ci){
  return !!view && view.clubs.some(function(p){ return p.ci===ci && (p.rec===rec || (rec && rec.id!=null && p.rec.id===rec.id)); });
}
function measViewSummary(view){ return ((view&&view.clubs)||[]).map(function(p){ return measClubName(p.c.club)+' '+p.n+'구'; }).join(' · '); }

// ---------- 거리 3단계 (v10.08) — 회원 리포트에 '정타가 평균이 되면 · 헤드 속도가 오르면' 거리를 보여 준다 ----------
//  1 지금 = 계산에 넣은 샷의 캐리 평균
//  2 정타가 평균이 되면 = 볼스피드 상위 5구의 캐리 평균 (그날 실제로 친 거리)
//  3 헤드 속도 +1 m/s 당 = (볼스피드 ÷ 클럽스피드 평균) × (그날 샷에서 볼스피드 1 m/s 당 캐리가 늘어난 기울기)
//    · 볼스피드·캐리가 같이 잡힌 샷 6구 이상, 직선 설명력(R²) 0.7 이상, 클럽스피드가 잡힌 샷 3구 이상일 때만 낸다
//    · 1 m/s 를 더한 볼스피드가 그날 친 최고 볼스피드를 넘으면 쓰지 않는다
//      (상위 5구 기준으로 먼저 보고, 넘으면 평균 기준, 둘 다 넘으면 3단계는 안 보여 줌)
//    · (v10.12) 위 조건을 못 채우면 어림값(kind 'est') = (잘 맞은 5구의 캐리 ÷ 볼스피드) × (볼스피드 ÷ 클럽스피드 평균).
//      직선으로 낸 값은 kind 'fit'. 클럽스피드가 3구 미만으로 잡힌 날은 헤드 속도 값 대신 perBall(볼스피드 +1 m/s 당 캐리)만 낸다
//  방향 = 좌우 MEAS_BAND m 안에 떨어진 공 수 (계산 숫자로 바꾸지 않고 개수만)
var MEAS_BAND = 20;
function _tmAvg(a){ return a.length ? a.reduce(function(x,y){ return x+y; },0)/a.length : null; }
function measLadder(rec, club){
  var inc=measClubShots(rec, club).filter(function(s){ return !s.x; });
  var ca=inc.map(function(s){ return s.ca; }).filter(function(x){ return x!=null; });
  var pairs=inc.filter(function(s){ return s.bs!=null && s.ca!=null; });
  if(ca.length<6 || pairs.length<6) return null;   // 상위 5구가 전체와 같아지지 않게 6구 이상
  var top=pairs.slice().sort(function(a,b){ return b.bs-a.bs; }).slice(0,5);
  var out={n:ca.length, now:_tmR(_tmAvg(ca),1), best5:_tmR(_tmAvg(top.map(function(s){ return s.ca; })),1), per:null, base:null};
  if(pairs.length>=6){
    var xs=pairs.map(function(s){ return s.bs; }), ys=pairs.map(function(s){ return s.ca; });
    var mx=_tmAvg(xs), my=_tmAvg(ys), sxy=0, sxx=0, syy=0;
    xs.forEach(function(x,i){ sxy+=(x-mx)*(ys[i]-my); sxx+=(x-mx)*(x-mx); syy+=(ys[i]-my)*(ys[i]-my); });
    var slope=sxx>0 ? sxy/sxx : 0, r2=(sxx>0 && syy>0) ? (sxy*sxy)/(sxx*syy) : 0;
    var rat=inc.filter(function(s){ return s.bs!=null && s.cs!=null && s.cs>0; }).map(function(s){ return s.bs/s.cs; });
    var topBs=_tmAvg(top.map(function(s){ return s.bs; })), topCa=_tmAvg(top.map(function(s){ return s.ca; }));
    var fitOk=(slope>0 && r2>=0.7), ratio=(topBs>0 && topCa>0) ? topCa/topBs : null;
    if(fitOk && rat.length>=3){
      var add=_tmAvg(rat), bsMax=Math.max.apply(null, xs);
      var base=(topBs+add<=bsMax) ? 'best5' : ((mx+add<=bsMax) ? 'now' : null);
      if(base){ out.per=_tmR(slope*add,1); out.base=base; out.r2=_tmR(r2,2); out.kind='fit'; }
    }
    if(out.per==null && ratio!=null && rat.length>=3){ out.per=_tmR(ratio*_tmAvg(rat),1); out.base='best5'; out.kind='est'; }
    if(out.per==null && ratio!=null){ out.perBall=_tmR(fitOk ? slope : ratio,1); out.kind=fitOk ? 'fit' : 'est'; }
  }
  var sd=inc.map(function(s){ return s.sd; }).filter(function(x){ return x!=null; });
  if(sd.length>=5){ out.sideN=sd.length; out.inBand=sd.filter(function(x){ return Math.abs(x)<=MEAS_BAND; }).length; }
  return out;
}
// 회원 리포트용 — 가장 최근 측정(그날 기록을 클럽마다 묶은 것)의 클럽별 거리 3단계 (없으면 null)
function measLadderForReport(mid){
  var views=measDayViews(measRecords(mid)); if(!views.length) return null;
  var last=views[views.length-1];
  var clubs=last.clubs.map(function(p){
    var L=measLadder(p.rec, p.c); if(!L) return null;
    L.name=measClubName(p.c.club); return L;
  }).filter(function(x){ return !!x; });
  return clubs.length ? {date:last.date, band:MEAS_BAND, clubs:clubs} : null;
}

// ---------- 회원 리포트 (v10.12) ----------
// 리포트에는 '표준을 낸 샷'만 싣는다 — 측정 기록에 담겼지만 계산에서 빠진 샷(연습구 · 직접 뺀 샷 · 같은 날 다시 재서 안 쓰는 기록의 샷)과
// 측정 구간에 쳤지만 기록에 못 담긴 샷(연습구가 많아 밀린 샷 · 수치 없는 샷)을 뺀 샷 목록을 돌려준다. 측정과 상관없는 샷은 그대로.
function _measIdSets(mid){
  var recs=measRecords(mid), views=measDayViews(recs);
  var used={}, usedP={}, all={}, allP={}, wins=[];
  var put=function(m, mp, id){ id=String(id==null?'':id); if(!id) return; if(id.length>8) m[id]=1; else mp[id]=1; };   // v10.08 까지의 기록은 샷 id 앞 8자만 담겨 있다
  recs.forEach(function(r){
    (r.clubs||[]).forEach(function(c){ measClubShots(r, c).forEach(function(s){ put(all, allP, s.i); }); });
    if(r.src==='live'){ if(r.from && r.to) wins.push({from:r.from-MEAS_TOL, to:r.to+MEAS_TOL}); }
    else { var cl={}; (r.clubs||[]).forEach(function(c){ cl[String(c.club||'')]=1; }); wins.push({date:r.date, clubs:cl}); }
  });
  views.forEach(function(v){ v.clubs.forEach(function(p){ measClubShots(p.rec, p.c).forEach(function(s){ if(!s.x) put(used, usedP, s.i); }); }); });
  return {recs:recs, views:views, used:used, usedP:usedP, all:all, allP:allP, wins:wins};
}
function measReportFilter(mid, shots){
  try{
    var M=_measIdSets(mid); if(!M.recs.length) return shots;
    var out=(shots||[]).filter(function(s){
      if(!s) return false;
      var id=String(s.id||''), p=id.slice(0,8);
      if(M.used[id] || M.usedP[p]) return true;     // 표준을 낸 샷
      if(M.all[id] || M.allP[p]) return false;       // 기록에 담겼지만 계산에서 빠진 샷
      var t=_tmShotTime(s); if(isNaN(t)) return true;
      var club=String((s.data&&s.data.club)||''), day=null;
      for(var i=0;i<M.wins.length;i++){
        var w=M.wins[i];
        if(w.date){ if(day==null) day=localDay(t); if(day===w.date && w.clubs[club]) return false; }
        else if(t>=w.from && t<=w.to) return false;
      }
      return true;
    });
    if(shots && shots._limited) out._limited=true;
    return out;
  }catch(e){ try{ console.warn('[meas] report filter skip:', e); }catch(_){} return shots; }
}
// '가장 잘 맞은 샷' 순서 — 계산에 넣은 샷 중 볼스피드 큰 순(같으면 캐리 큰 순, 그래도 같으면 먼저 친 샷). 영상 자동 선별(mvRank)과 같은 기준
function measBestOrder(rec, club){
  var L=measClubShots(rec, club).filter(function(s){ return !s.x && s.bs!=null; });
  L.sort(function(a,b){ return (b.bs-a.bs) || ((b.ca==null?-1e9:b.ca)-(a.ca==null?-1e9:a.ca)) || (a.idx-b.idx); });
  return L;
}
// 리포트의 [트랙맨 측정] 칸 — 가장 최근 측정의 클럽마다: 회원에게 보여 줄 수치 3가지(평균 ± 표준편차) · 늘어나는 거리 ·
// 가장 잘 맞은 샷(영상이 있는 샷 중 볼스피드가 가장 높은 샷)과 그 영상 · 표준을 낸 샷 목록. shots = 리포트에 싣는 샷(영상 찾기용)
function measReportData(mid, shots){
  try{
    var views=measDayViews(measRecords(mid)); if(!views.length) return null;
    var last=views[views.length-1], byId={}, byP={};
    (shots||[]).forEach(function(s){ if(!s || !s.id) return; var id=String(s.id), p=id.slice(0,8); byId[id]=s; if(!byP[p]) byP[p]=s; });
    var find=function(i){ i=String(i==null?'':i); return i ? (i.length>8 ? byId[i] : byP[i]) : null; };
    var nk=function(k){ return (k && !/\.mkv$/i.test(String(k))) ? k : null; };   // 변환 전 원본(.mkv)은 폰에서 재생 불가
    var vkeys=function(s){
      if(typeof _shotAngles!=='function') return null;
      var a=_shotAngles(s), o={dl:nk(a.dl), fo:nk(a.fo), clubv:nk(a.club)};
      return (o.dl||o.fo||o.clubv) ? o : null;
    };
    var r1=function(v){ return v==null ? null : _tmR(v,1); };
    var clubs=last.clubs.map(function(p){
      var st=measClubStats(p.rec, p.c); if(!st.n) return null;
      var rows=measClubShots(p.rec, p.c).filter(function(s){ return !s.x; });
      var order=measBestOrder(p.rec, p.c), pref=[];
      (p.c.b||[]).forEach(function(i){ var s=order.filter(function(x){ return x.idx===i; })[0]; if(s) pref.push(s); });   // 보관 영상으로 고른 샷(순위 순)을 먼저
      order.forEach(function(s){ if(pref.indexOf(s)===-1) pref.push(s); });
      var best=null, bv=null, bts='';
      for(var i=0;i<pref.length && !bv;i++){ var sh=find(pref[i].i), k=sh ? vkeys(sh) : null; if(k){ best=pref[i]; bv=k; bts=sh.ts||''; } }
      if(!best) best=order[0]||null;
      var L=measLadder(p.rec, p.c)||{};
      var o={name:measClubName(p.c.club), n:st.n, skip:st.skip,
        bs:{m:r1(st.f.bs.mean), sd:r1(st.f.bs.sd)}, ca:{m:r1(st.f.ca.mean), sd:r1(st.f.ca.sd)},
        width:r1(st.f.width.mean), top5:r1(st.f.top5.mean),
        now:(L.now==null?null:L.now), best5:(L.best5==null?null:L.best5), per:(L.per==null?null:L.per), perBall:(L.perBall==null?null:L.perBall),
        kind:L.kind||null, base:L.base||null, inBand:(L.inBand==null?null:L.inBand), sideN:(L.sideN==null?null:L.sideN),
        shots:rows.map(function(s){ return [s.bs, s.ca, s.sd, (best && s.idx===best.idx) ? 1 : 0]; })};
      if(best){ o.best={bs:best.bs, ca:best.ca}; if(bv){ o.best.ts=bts; o.best.dl=bv.dl; o.best.fo=bv.fo; o.best.clubv=bv.clubv; } }
      return o;
    }).filter(function(x){ return !!x; });
    return clubs.length ? {v:1, date:last.date, band:MEAS_BAND, of:MEAS_N, clubs:clubs} : null;
  }catch(e){ try{ console.warn('[meas] report data skip:', e); }catch(_){} return null; }
}
// 앱의 성과 리포트 화면(담당자가 회원 링크에 반영하기 전에 보는 화면)에 넣는 [트랙맨 측정] 칸 — 회원 리포트와 같은 내용
// (v10.15) 회원에게 화면째 보여 줄 수 있게 큰 글씨로 — 수치 3가지는 한 줄에 하나씩, '늘어나는 거리'는 가장 크게
function _measUpRow(label, sub, v){
  return '<div class="meas-up"><div class="meas-up-l">'+label+(sub ? '<small>'+sub+'</small>' : '')+'</div><div class="meas-up-v">+'+_tmFmt(v,1)+'<small>m</small></div></div>';
}
// o = {now, best5, per, perBall, kind} (measLadder 결과 또는 measReportData 의 클럽) → '늘어나는 거리' 줄들 (없으면 '')
function _measUpRows(o){
  var r='';
  if(!o) return r;
  if(o.now!=null && o.best5!=null && o.best5>o.now) r+=_measUpRow('정타가 평균이 되면', '평균 '+_tmFmt(o.now,1)+' m → 잘 맞은 5구 '+_tmFmt(o.best5,1)+' m', o.best5-o.now);
  if(o.per!=null && o.per>0) r+=_measUpRow('헤드 속도가 1 m/s 오르면', o.kind==='est' ? '어림값' : '이날 친 공으로 계산', o.per);
  else if(o.perBall!=null && o.perBall>0) r+=_measUpRow('볼스피드가 1 m/s 오르면', '클럽스피드가 안 잡힌 날', o.perBall);
  return r;
}
function measPerfHtml(mid, shots, secNo){
  try{
    var ms=measReportData(mid, shots); if(!ms) return '';
    var na='<span class="tm-na">측정 안 됨</span>';
    var val=function(x, dec, unit){ return (x && x.m!=null) ? '<b>'+_tmFmt(x.m,dec)+'</b><u>'+unit+'</u>'+(x.sd!=null ? '<small>± '+_tmFmt(x.sd,dec)+'</small>' : '') : na; };
    var row=function(label, v){ return '<div class="mp-row"><div class="mp-row-l">'+label+'</div><div class="mp-row-v">'+v+'</div></div>'; };
    var h='<div class="pv-sec"><div class="pv-sec-h"><div class="pv-sec-t">'+(secNo?'<i>'+esc(secNo)+'</i>':'')+'트랙맨 측정</div><div class="pv-sec-x">'+esc(_tmDayLabel(ms.date))+' · 연습구를 뺀 '+MEAS_N+'구 · 회원 리포트에 나가는 내용</div></div>';
    h+=ms.clubs.map(function(c){
      var ups=_measUpRows(c), b=c.best, hasV=!!(b && (b.dl||b.fo||b.clubv));
      return '<div class="mp-club"><div class="mp-club-h"><b>'+esc(c.name)+'</b><span>'+c.n+'구 평균 ± 표준편차</span>'+(c.skip?'<small>연습구·제외 '+c.skip+'구는 리포트에 안 나감</small>':'')+'</div>'
        +'<div class="mp-rows">'+row('볼스피드', val(c.bs,1,'m/s'))+row('캐리', val(c.ca,1,'m'))+row('좌우 탄착 폭', c.width==null ? na : '<b>'+_tmFmt(c.width,1)+'</b><u>m</u>')+'</div>'
        +(ups ? '<div class="meas-ups big"><div class="meas-ups-t">늘어나는 거리</div>'+ups+'</div>' : '')
        +'<div class="mp-best">가장 잘 맞은 샷 · '+(b ? '볼스피드 '+_tmFmt(b.bs,1)+' m/s'+(b.ca!=null ? ' · 캐리 '+_tmFmt(b.ca,1)+' m' : '')+' <small>'+(hasV?'영상 있음 · 리포트에 자동으로 들어감':'영상 아직 없음')+'</small>' : '<span class="tm-na">–</span>')+'</div></div>';
    }).join('');
    return h+'</div>';
  }catch(e){ try{ console.warn('[meas] perf html skip:', e); }catch(_){} return ''; }
}

// ---------- 기록 읽기 · 쓰기 ----------
// 회원의 측정 기록 (지운 것 제외) — 오래된 측정이 앞 (첫 기록 = 비포, 마지막 = 애프터)
function measRecords(mid){
  var a=(S.assessments||{})[mid]||{}, out=[];
  Object.keys(a).forEach(function(k){
    if(k.indexOf(MEAS_PREFIX)!==0) return;
    var r=_tmParse(a[k]); if(!r || r.del || !r.date || !Array.isArray(r.clubs)) return;
    r.id=k.slice(MEAS_PREFIX.length); out.push(r);
  });
  out.sort(function(x,y){ var a1=String(x.date)+'|'+String(1e15+(x.t0||0)), b1=String(y.date)+'|'+String(1e15+(y.t0||0)); return a1<b1?-1:a1>b1?1:0; });
  return out;
}
function _tmPut(mid, id, rec, result){
  if(!S.assessments[mid]) S.assessments[mid]={};
  var o={}; Object.keys(rec).forEach(function(k){ if(k!=='id') o[k]=rec[k]; });
  var v={result:result||'측정', note:JSON.stringify(o)};
  S.assessments[mid][MEAS_PREFIX+id]=v;
  save();
  syncAssessUp(mid, MEAS_PREFIX+id, v);
}
// 측정 기록이 바뀌면 회원 리포트(이미 링크를 보낸 회원)에 '검토 대기' 표시 — 담당자가 [검토 완료]를 누르면 링크에 반영된다 (v10.12)
function _measReportDirty(mid){ try{ if(typeof markReportDirty==='function') markReportDirty(mid, S.currentUser||''); }catch(e){} }
// 샷 목록으로 기록을 만들어 저장. opt: {date, from(측정 시작 ms), to, src:'live'|'day', bay, kind('iron'|'driver' — 클럽별 테스트)}
function measSaveRecord(mid, shots, opt){
  opt=opt||{};
  var times=(shots||[]).map(_tmShotTime).filter(function(t){ return !isNaN(t); });
  var t0=opt.from || (times.length ? Math.min.apply(null,times) : Date.now());
  var one=(opt.kind && measTestOf(opt.kind)) ? measTestClub(opt.kind, shots) : null;
  var clubs=measBuildClubs(shots, t0, one);
  if(!clubs.length) return null;
  var date=opt.date || localDay(t0);
  var rec={v:1, date:date, t0:t0, src:opt.src||'day', by:S.currentUser||'', at:new Date().toISOString(), cols:MEAS_COLS.join(','), clubs:clubs};
  if(opt.from) rec.from=opt.from; if(opt.to) rec.to=opt.to; if(opt.bay) rec.bay=opt.bay;
  if(one!=null) rec.kind=opt.kind;
  var id=date.replace(/-/g,'')+'_'+(opt.from ? Number(opt.from).toString(36) : 'd'+Date.now().toString(36));
  try{ if(typeof mvPickRecord==='function') mvPickRecord(rec); }catch(e){}   // 영상 자동 선별 — 클럽마다 볼스피드 상위 5구 (v10.09, app_measvid.js)
  _tmPut(mid, id, rec);
  rec.id=id;
  try{ if(typeof mvAfterRecord==='function') mvAfterRecord(mid, rec); }catch(e){}   // 고른 샷에 영상 보관 표시 · 20분 뒤 확정
  var m=(S.members||[]).find(function(x){ return x.id===mid; });
  try{ logActivity('트랙맨 측정 기록', mid, date+' · '+measSummary(rec)); }catch(e){}
  try{ logAudit('assess','트랙맨 측정 기록', m?m.name:'', {date:date, src:rec.src, clubs:measSummary(rec)}); }catch(e){}
  _measReportDirty(mid);
  return rec;
}
// '7번 아이언 10구 · 드라이버 10구'
function measSummary(rec){
  return ((rec&&rec.clubs)||[]).map(function(c){ var st=measClubStats(rec, c); return measClubName(c.club)+' '+st.n+'구'; }).join(' · ');
}
function deleteMeasure(id){
  var mid=S.selectedMember; if(!mid || !id || !measRole()) return;
  var r=measRecords(mid).find(function(x){ return x.id===id; }); if(!r) return;
  if(!confirm(_tmDayLabel(r.date)+' 측정 기록을 지울까요?\n(저장된 샷은 그대로 남습니다)')) return;
  r.del=1; r.delBy=S.currentUser||''; r.delAt=new Date().toISOString(); r.clubs=[];
  _tmPut(mid, id, r, '삭제');
  var m=(S.members||[]).find(function(x){ return x.id===mid; });
  try{ logAudit('assess','트랙맨 측정 기록 삭제', m?m.name:'', {date:r.date||''}); }catch(e){}
  _measReportDirty(mid);
  render();
}
// [스윙별 보기]에서 샷 1개를 계산에 넣기/빼기
function measToggleShot(id, ci, si){
  var mid=S.selectedMember; if(!mid || !measRole()) return;
  var r=measRecords(mid).find(function(x){ return x.id===id; }); if(!r) return;
  var c=r.clubs[ci]; if(!c || !c.s || !c.s[si]) return;
  var x=(c.x||[]).slice(), p=x.indexOf(si);
  if(p!==-1) x.splice(p,1); else x.push(si);
  x.sort(function(a,b){ return a-b; });
  if(x.length>=c.s.length){ alert('계산에 넣을 샷이 하나는 있어야 합니다.'); return; }
  if(x.length) c.x=x; else delete c.x;
  r.editBy=S.currentUser||''; r.editAt=new Date().toISOString();
  // 영상 선별(v10.09) — 계산에서 뺀 샷은 보관 영상에서도 뺀다. 자동 선별 클럽은 다시 고른다(나머지 영상을 지우기 전까지만)
  var mvCh=false;
  try{
    if(r.vs && !r.vs.cl && typeof mvPickRecord==='function'){
      if(c.bm){ var b2=(c.b||[]).filter(function(i){ return x.indexOf(i)===-1; }); if(b2.length!==(c.b||[]).length){ c.b=b2; mvCh=true; } }
      else mvCh=mvPickRecord(r);
      if(mvCh) r.vs.fin=0;   // 다음 정리 때 영상이 있는 샷으로 다시 확정
    }
  }catch(e){ mvCh=false; }
  _tmPut(mid, id, r);
  try{ if(mvCh && typeof mvAfterRecord==='function') mvAfterRecord(mid, r); }catch(e){}
  _measReportDirty(mid);
  render();
}

// ---------- 수업 센터: 타석 카드의 클럽별 테스트 (v10.15) ----------
// [아이언 테스트 시작] → 치고 → [아이언 테스트 종료] → [드라이버 테스트 시작] → 치고 → [드라이버 테스트 종료]
//  · 테스트 1번 = 클럽 1개. 버튼을 누른 뒤 친 샷이 그 테스트의 샷이다. 트랙맨의 클럽 선택이 달라도 누른 버튼의 클럽으로 계산하고,
//    다르게 잡힌 샷이 있으면 테스트 중 화면에 몇 구인지 알린다(버튼을 잘못 눌렀으면 [그만두기]).
//  · 아이언 테스트의 클럽 이름 = 그 테스트 샷에 가장 많이 잡힌 클럽(드라이버 제외 — '7번 아이언' 등). 하나도 없으면 '아이언'.
//  · kind 없이 시작한 측정(v10.14 까지의 [측정 시작] — 업데이트 때 진행 중이던 측정)은 예전처럼 샷의 클럽 표시대로 나눈다.
var MEAS_TESTS = [
  {k:'iron',   label:'아이언',   club:'Iron'},
  {k:'driver', label:'드라이버', club:'Driver'}
];
function measTestOf(k){ for(var i=0;i<MEAS_TESTS.length;i++){ if(MEAS_TESTS[i].k===k) return MEAS_TESTS[i]; } return null; }
function _measIsDriver(club){ return /^driver$/i.test(String(club||'')); }
// 이 테스트의 샷을 담을 클럽
function measTestClub(kind, shots){
  var T=measTestOf(kind); if(!T) return null;
  if(kind==='driver') return T.club;
  var n={}, last={}, best='';
  (shots||[]).forEach(function(s, i){ var c=String((s&&s.data&&s.data.club)||''); if(!c || _measIsDriver(c)) return; n[c]=(n[c]||0)+1; last[c]=i; });
  Object.keys(n).forEach(function(c){ if(!best || n[c]>n[best] || (n[c]===n[best] && last[c]>last[best])) best=c; });
  return best || T.club;
}
// 트랙맨에 이 테스트와 다른 클럽으로 잡힌 샷 → [{club, n}]
//  아이언 테스트: 드라이버로 잡힌 샷 · 드라이버 테스트: 드라이버가 아닌 클럽으로 잡힌 샷. 클럽 표시가 없는 샷은 세지 않는다
function measTestOdd(kind, shots){
  if(!measTestOf(kind)) return [];
  return _measLiveCounts((shots||[]).filter(function(s){
    var c=String((s&&s.data&&s.data.club)||''); if(!c) return false;
    return kind==='driver' ? !_measIsDriver(c) : _measIsDriver(c);
  }));
}
// 이 샷이 지금 테스트 구간의 샷인가 — 샷 자동 저장(reconcileAgentShots)과 측정 기록이 같은 기준을 쓴다.
// [테스트 시작] 전에 이미 받은 샷(_measSkip)은 빼고, 그 뒤 샷은 타석 PC 시계가 2분까지 어긋나도 받는다
function measLiveWants(act, s){
  if(!act || !act._measFrom || !s) return false;
  if(act._measSkip && act._measSkip[s.id]) return false;
  var t=_tmShotTime(s);
  return isNaN(t) ? true : (t >= act._measFrom - MEAS_TOL);
}
function measLiveShots(bayId, act){
  if(!act || !act._measFrom) return [];
  return (S.shotEvents||[]).filter(function(s){ return s.bayId===bayId && s.memberId===act.memberId && s.source!=='mock' && measLiveWants(act, s); });
}
function _measLiveCounts(shots){
  var by={}, order=[];
  (shots||[]).forEach(function(s){ var c=String((s.data&&s.data.club)||''); if(by[c]==null){ by[c]=0; order.push(c); } by[c]++; });
  return order.map(function(c){ return {club:c, n:by[c]}; });
}
// [테스트 시작]을 누르기 전에 이번 수업에서 이미 친 샷(최근 MEAS_EARLY_MS 안 · 이 회원 것이거나 아직 주인 없는 것 · 수치가 있는 것) (v10.12)
//  kind 를 주면(v10.15) 그 테스트의 클럽으로 잡힌 샷만, 이미 저장한 테스트의 샷은 빼고
var MEAS_EARLY_MS = 20*60000;
function measEarlyShots(bayId, act, now, kind){
  var st=Date.parse(act&&act.startedAt); if(!act || isNaN(st)) return [];
  var lo=Math.max(st-MEAS_TOL, now-MEAS_EARLY_MS), used={};
  if(kind){
    try{ measRecords(act.memberId).forEach(function(r){ (r.clubs||[]).forEach(function(c){ measClubShots(r, c).forEach(function(x){ if(x.i) used[String(x.i)]=1; }); }); }); }catch(e){}
  }
  return (S.shotEvents||[]).filter(function(s){
    if(!s || s.bayId!==bayId || s.source==='mock') return false;
    var t=_tmShotTime(s); if(isNaN(t) || t<lo || t>now+MEAS_TOL) return false;
    var free=(!s.memberId || !s.memberName || (typeof AGENT_EMPTY_MEMBER!=='undefined' && s.memberId===AGENT_EMPTY_MEMBER));
    if(s.memberId!==act.memberId && !free) return false;
    if(kind){
      if(used[String(s.id)]) return false;
      var c=String((s.data&&s.data.club)||''); if(!c) return false;
      if(kind==='driver' ? !_measIsDriver(c) : _measIsDriver(c)) return false;
    }
    var v=measShotVals(s); return v.bs!=null || v.ca!=null;
  });
}
// 테스트 중 — 누르기 전에 친 샷 가운데 아직 이 테스트에 안 들어온 것(한 번 넣었으면 다시 묻지 않는다)
function _measLiveEarly(bayId, act){
  if(!act || !act._measFrom || !measTestOf(act._measKind) || act._measEarly) return [];
  try{ return measEarlyShots(bayId, act, act._measAt||act._measFrom, act._measKind).filter(function(s){ return !measLiveWants(act, s); }); }catch(e){ return []; }
}
// 테스트 시작 — kind: 'iron' | 'driver'. 묻지 않고 바로 시작한다(누른 뒤 친 샷만 들어간다)
function measLiveStart(bayId, kind){
  var act=S.activeSessions[bayId]; if(!act || !measRole()) return;
  if(act._gone || (typeof isStaleSession==='function' && isStaleSession(act))){ liveToast('끝난 수업입니다 — 수업을 다시 시작한 뒤 테스트하세요','err'); return; }
  if(act._measFrom){ liveToast('진행 중인 테스트를 먼저 종료하세요','err'); return; }
  var T=measTestOf(kind), now=Date.now(), skip={};
  (S.shotEvents||[]).forEach(function(s){
    if(s.bayId!==bayId) return;
    var t=_tmShotTime(s);
    if(isNaN(t) || t >= now - 2*MEAS_TOL) skip[s.id]=1;   // 누르기 전에 받은 샷은 넣지 않는다
  });
  act._measFrom=now; act._measAt=now; act._measSkip=skip; delete act._measEarly;
  if(T) act._measKind=T.k; else { delete act._measKind; delete act._measDone; }
  save();
  var nm=T ? T.label+' 테스트' : '측정';
  try{ logActivity(nm+' 시작', act.memberId, getBay(bayId).name); }catch(e){}
  render();
  liveToast('▶ '+nm+' 시작 — 지금부터 친 샷이 들어갑니다','ok');
}
// 테스트 중 [누르기 전에 친 N구 넣기] — 치고 나서 눌렀을 때 다시 치지 않아도 되게(묻는 창 없이, 누를 때만)
function measLiveAddEarly(bayId){
  var act=S.activeSessions[bayId]; if(!act || !act._measFrom || !measRole()) return;
  var early=_measLiveEarly(bayId, act); if(!early.length) return;
  var eid={}, from=act._measFrom, skip=act._measSkip||{};
  early.forEach(function(s){ eid[s.id]=1; var t=_tmShotTime(s); if(t<from) from=t; });
  (S.shotEvents||[]).forEach(function(s){
    if(s.bayId!==bayId) return;
    if(eid[s.id]){ delete skip[s.id]; return; }
    if(measLiveWants(act, s)) return;   // 누른 뒤 들어온 샷은 그대로
    skip[s.id]=1;                         // 그 밖에 이미 있던 샷은 넣지 않는다
  });
  act._measFrom=from; act._measSkip=skip; act._measEarly=early.length;
  save();
  try{ if(typeof reconcileAgentShots==='function') reconcileAgentShots(); }catch(e){}   // 아직 주인 없는 샷을 바로 이 회원에게 저장
  render();
  liveToast('누르기 전에 친 '+early.length+'구를 넣었습니다','ok');
}
// 테스트 종료 — 구간의 샷으로 기록을 만든다. quiet: 수업 종료가 부를 때(알림·화면 갱신 없이)
function measLiveFinish(bayId, quiet){
  var act=S.activeSessions[bayId]; if(!act || !act._measFrom) return null;
  try{ reconcileAgentShots(); }catch(e){}   // 아직 대기 중인 구간 샷을 먼저 회원에게 저장
  var from=act._measFrom, T=measTestOf(act._measKind), shots=measLiveShots(bayId, act);
  delete act._measFrom; delete act._measSkip; delete act._measKind; delete act._measAt; delete act._measEarly;
  var rec=null;
  try{ rec=measSaveRecord(act.memberId, shots, {from:from, to:Date.now(), src:'live', bay:bayId, kind:(T ? T.k : '')}); }catch(e){ console.warn('[meas] save fail:', e); }
  var done = rec ? {id:rec.id, sum:measSummary(rec)} : {none:1};
  if(T){ if(!act._measDoneK) act._measDoneK={}; act._measDoneK[T.k]=done; }
  else act._measDone=done;
  save();
  if(!quiet){
    var nm=T ? T.label+' 테스트' : '측정';
    render();
    if(rec) liveToast('✓ '+nm+' 저장 — '+measSummary(rec)+(rec.vs ? ' · 볼스피드 상위 '+(rec.vs.n||5)+'구 영상 자동 보관' : ''),'ok');
    else liveToast(nm+' 구간에 저장된 샷이 없어 기록을 만들지 않았습니다','err');
  }
  return rec;
}
function measLiveCancel(bayId){
  var act=S.activeSessions[bayId]; if(!act || !act._measFrom) return;
  var T=measTestOf(act._measKind);
  if(!confirm((T ? T.label+' 테스트' : '측정')+'를 그만둘까요?\n기록은 만들지 않습니다. 이미 저장된 샷은 그대로 남습니다.')) return;
  delete act._measFrom; delete act._measSkip; delete act._measKind; delete act._measAt; delete act._measEarly;
  save(); render();
}
// 측정 블록의 내용 서명 — 타석 카드 부분 갱신(_patchLivePartials)이 바뀐 때만 바꿔 끼우게
function measLiveSig(bayId, act){
  if(!act) return '';
  var dk=act._measDoneK||{};
  var ds=MEAS_TESTS.map(function(T){ var d=dk[T.k]; return T.k+'='+(d ? (d.none ? 'none' : String(d.id||'')) : ''); }).join(',')
    +'|'+(act._measDone ? (act._measDone.none ? 'none' : String(act._measDone.id||'')) : '');
  if(act._measFrom){
    var sh=measLiveShots(bayId, act);
    return 'on|'+(act._measKind||'')+'|'+act._measFrom+'|'+_measLiveCounts(sh).map(function(c){ return c.club+':'+c.n; }).join(',')+'|v'+_measValid(sh).length+'|e'+_measLiveEarly(bayId, act).length+'|'+ds;
  }
  return 'off|'+ds;
}
// 타석 카드에 바로 보이는 결과 — 클럽마다 회원에게 보여 줄 수치 3가지(볼스피드 · 캐리 평균 ± 표준편차, 좌우 탄착 폭) (v10.12)
// live = 측정 중(아직 10구가 안 됐으면 지금까지 친 샷으로)
function measLiveStatsHtml(rec, live){
  try{
    return ((rec&&rec.clubs)||[]).map(function(c){
      var st=measClubStats(rec, c); if(!st.n) return '';
      var v=function(k){ var f=_tmField(k), s=st.f[k]; return (s && s.mean!=null) ? '<span>'+f.label+' <b>'+_tmFmt(s.mean,f.dec)+'</b>'+((f.one||s.sd==null) ? '' : ' ± '+_tmFmt(s.sd,f.dec))+' '+f.unit+'</span>' : ''; };
      var note=st.skip ? '마지막 '+st.n+'구 · 앞의 '+st.skip+'구는 연습구로 뺌' : (st.n<MEAS_N ? (live ? '지금까지 '+st.n+'구 · '+MEAS_N+'구까지 '+(MEAS_N-st.n)+'구 남음' : st.n+'구') : st.n+'구');
      return '<div class="meas-res"><div class="meas-res-h"><b>'+esc(measClubName(c.club))+'</b> <small>'+note+'</small></div><div class="meas-res-v">'+v('bs')+v('ca')+v('width')+'</div></div>';
    }).join('');
  }catch(e){ return ''; }
}
// 테스트를 마친 타석 카드에 크게 보이는 '늘어나는 거리' — 회원에게 그 자리에서 보여 줄 수 있게 (v10.15)
function measUpsHtml(rec){
  try{
    return ((rec&&rec.clubs)||[]).map(function(c){
      var rows=_measUpRows(measLadder(rec, c));
      return rows ? '<div class="meas-ups"><div class="meas-ups-t">'+esc(measClubName(c.club))+' · 늘어나는 거리</div>'+rows+'</div>' : '';
    }).join('');
  }catch(e){ return ''; }
}
function _measDoneRec(act, d){
  try{ if(d && !d.none && d.id) return measRecords(act.memberId).filter(function(x){ return x.id===d.id; })[0]||null; }catch(e){}
  return null;
}
// 타석 카드에 넣는 측정 블록
function measLiveHtml(bayId, act){
  if(!act || !measRole()) return '';
  if(typeof isOwnerWatchMember==='function' && isOwnerWatchMember(act.memberId)) return '';
  var b=safeId(bayId), h='<div class="meas-live" data-bay="'+b+'" data-msig="'+esc(measLiveSig(bayId, act))+'">';
  // 어느 타석 · 어느 회원의 테스트인지 크게 (v10.15)
  var bayName=''; try{ bayName=String((getBay(bayId)||{}).name||''); }catch(e){ bayName=''; }
  h+='<div class="meas-who">'+(bayName ? '<span class="meas-who-bay">'+esc(bayName)+'</span>' : '')+'<span class="meas-who-name">'+esc(act.memberName||'')+' 님</span><span class="meas-who-t">트랙맨 테스트</span></div>';
  if(act._measFrom){
    var T=measTestOf(act._measKind), nm=T ? T.label+' 테스트' : '측정';
    var lshots=measLiveShots(bayId, act), cnt=_measLiveCounts(lshots), lres='', n=_measValid(lshots).length;
    var noVal=lshots.filter(function(s){ var v=measShotVals(s); return v.bs==null && v.ca==null; }).length;
    try{ if(lshots.length) lres=measLiveStatsHtml({cols:MEAS_COLS.join(','), clubs:measBuildClubs(lshots, act._measFrom, T ? measTestClub(T.k, lshots) : null)}, true); }catch(e){ lres=''; }
    h+='<div class="meas-on"><div class="meas-on-h"><span class="meas-dot"></span>'+nm+' 중</div>';
    if(T){
      h+='<div class="meas-count'+(n>=MEAS_N?' full':'')+'"><b>'+n+'</b><span>/ '+MEAS_N+'구</span></div>'
        +'<div class="meas-count-sub">'+(n<MEAS_N ? (n ? MEAS_N+'구까지 '+(MEAS_N-n)+'구 남음' : '아직 받은 샷이 없습니다') : (n===MEAS_N ? MEAS_N+'구를 다 받았습니다 — ['+T.label+' 테스트 종료]를 누르세요' : n+'구 받음 — 마지막 '+MEAS_N+'구로 계산합니다(앞의 '+(n-MEAS_N)+'구는 연습구로 뺌)'))+'</div>';
      var odd=measTestOdd(T.k, lshots);
      if(odd.length) h+='<div class="meas-odd">트랙맨에는 '+odd.map(function(c){ return esc(measClubName(c.club))+' '+c.n+'구'; }).join(' · ')+'로 잡혔습니다. '+T.label+' 테스트의 샷으로 계산합니다. 버튼을 잘못 눌렀으면 [그만두기]를 누르세요.</div>';
      var early=_measLiveEarly(bayId, act);
      if(early.length) h+='<div class="meas-early"><span>누르기 전에 친 '+T.label+' 샷 '+early.length+'구가 있습니다</span><button class="mode-switch" onclick="measLiveAddEarly(\''+b+'\')">이 샷도 넣기</button></div>';
      else if(act._measEarly) h+='<div class="meas-early"><span>누르기 전에 친 '+act._measEarly+'구도 넣었습니다</span></div>';
    } else {
      h+='<div class="meas-on-cnt">'+(cnt.length ? cnt.map(function(c){ return esc(measClubName(c.club))+' <b>'+c.n+'</b>구'; }).join(' · ') : '아직 받은 샷 없음')+'</div>';
    }
    if(noVal) h+='<div class="meas-odd">수치가 안 잡힌 샷 '+noVal+'구는 계산에 들어가지 않습니다.</div>';
    h+=lres
      +'<div class="meas-on-act"><button class="btn primary meas-fin-btn" onclick="measLiveFinish(\''+b+'\')">■ '+(T ? T.label+' 테스트 종료' : '측정 마침 · 기록 저장')+'</button>'
      +'<button class="mode-switch" onclick="measLiveCancel(\''+b+'\')">그만두기</button></div>'
      +'<div class="meas-on-sub">누른 뒤 친 샷은 고르지 않아도 모두 저장됩니다 · '+MEAS_N+'구 넘게 치면 마지막 '+MEAS_N+'구로 계산'+((typeof mvLiveNote==='function') ? '<br>'+esc(mvLiveNote()) : '')+'</div></div>';
  } else {
    var dk=act._measDoneK||{}, anyDone=false, next='';
    MEAS_TESTS.forEach(function(T){ var d=dk[T.k]; if(!next && !(d && !d.none)) next=T.k; });
    if(act._measDone && !act._measDone.none){   // v10.14 까지의 [측정 시작]으로 이 수업에서 이미 잰 기록
      var orec=_measDoneRec(act, act._measDone);
      h+='<div class="meas-done"><div class="meas-done-h">✓ 측정 기록 저장됨 — '+esc(act._measDone.sum||'')+'</div>'+(orec ? measLiveStatsHtml(orec, false) : '')+'</div>';
      anyDone=true;
    }
    h+='<div class="meas-tests">';
    MEAS_TESTS.forEach(function(T){
      var d=dk[T.k], ok=!!(d && !d.none), drec=ok ? _measDoneRec(act, d) : null;
      h+='<div class="meas-test'+(ok?' ok':'')+'" data-test="'+T.k+'">';
      if(ok){
        anyDone=true;
        h+='<div class="meas-done"><div class="meas-done-h">✓ '+T.label+' 테스트 저장됨 — '+esc(d.sum||'')+'</div>'+(drec ? measLiveStatsHtml(drec, false)+measUpsHtml(drec) : '')+'</div>'
          +'<button class="btn meas-start-btn redo" onclick="measLiveStart(\''+b+'\',\''+T.k+'\')">'+T.label+' 다시 테스트</button>';
      } else {
        if(d && d.none) h+='<div class="meas-done none">'+T.label+' 테스트 구간에 저장된 샷이 없었습니다</div>';
        h+='<button class="btn meas-start-btn'+(next===T.k?' next':'')+'" onclick="measLiveStart(\''+b+'\',\''+T.k+'\')">▶ '+T.label+' 테스트 시작'
          +'<small>누르고 → 치고 → 다 되면 ['+T.label+' 테스트 종료] · '+MEAS_N+'구 넘게 치면 마지막 '+MEAS_N+'구로 계산</small></button>';
      }
      h+='</div>';
    });
    h+='</div>';
    if(anyDone) h+='<div class="meas-foot">자세한 표는 회원 화면 [트랙맨 측정] 칸에 있습니다</div>';
  }
  return h+'</div>';
}

// ---------- 회원 화면 카드 ----------
function toggleMeasure(){ S.measOpen=!S.measOpen; render(); }
function measToggleRec(id){ if(!S.measRecOpen) S.measRecOpen={}; S.measRecOpen[id]=!_measRecIsOpen(id, false); render(); }
function _measRecIsOpen(id, dflt){ var o=S.measRecOpen||{}; return (o[id]===undefined) ? !!dflt : !!o[id]; }
function measToggleShots(key){ if(!S.measShotsOpen) S.measShotsOpen={}; S.measShotsOpen[key]=!S.measShotsOpen[key]; render(); }

// 회원 화면이 부르는 입구 — 이 칸에서 오류가 나도 회원 화면 전체는 그대로 그려지게 감싼다
function renderMeasureCard(mid){
  try{ return _renderMeasureCard(mid); }catch(e){ try{ console.warn('[meas] card fail:', e); }catch(_){} return ''; }
}
function _renderMeasureCard(mid){
  if(!mid || !measRole()) return '';
  var m=(S.members||[]).find(function(x){ return x.id===mid; }); if(!m || m.ownerWatch) return '';
  var recs=measRecords(mid), last=recs[recs.length-1];
  // (v10.12) 하루 = 측정 1회 — 같은 날 기록이 여러 건이면 클럽마다 1건만 쓴다(클럽을 따로 재도 그날 친 클럽이 모두 보인다)
  var views=measDayViews(recs), lastV=views[views.length-1], firstV=views[0];
  var open=!!S.measOpen;
  try{ if(open && typeof swAfterCard==='function') swAfterCard(mid, recs); }catch(e){}   // 보관 영상이 확정된 최근 기록의 자세 분석을 스스로 시작 (v10.10)
  var head='<div class="section-header'+(open?' open':'')+'" onclick="toggleMeasure()"><div class="section-label"><div class="dot dot-tm"></div>트랙맨 측정<span class="sec-count">('+views.length+'회)'+(lastV?' · 최근 '+esc(lastV.date):'')+'</span></div><div class="chevron">▼</div></div>';
  if(!open){
    var peek='';
    if(lastV){
      peek=lastV.clubs.map(function(p){   // 그날 친 클럽 모두
        var st0=measClubStats(p.rec, p.c);
        return '<div class="tm-peek"><span><b>'+esc(measClubName(p.c.club))+'</b> '+st0.n+'구</span>'
          +['bs','ca'].map(function(k){ var f=_tmField(k), s=st0.f[k]; return (s&&s.mean!=null) ? '<span>'+f.label+' <b>'+_tmFmt(s.mean,f.dec)+'</b> ± '+_tmFmt(s.sd,f.dec)+' '+f.unit+'</span>' : ''; }).join('')
          +(st0.f.width.mean!=null ? '<span>좌우 탄착 폭 <b>'+_tmFmt(st0.f.width.mean,1)+'</b> m</span>' : '')+'</div>';
      }).join('');
    }
    return '<div class="section-card tm-card">'+head+peek+'</div>';
  }
  var body='<div class="tm-actions"><button class="btn primary" onclick="openMeasNew()">+ 측정 기록 만들기</button>'
    +'<span class="tm-hint">수업 센터 타석 카드의 [아이언 테스트 시작] · [드라이버 테스트 시작]을 쓰면 자동으로 만들어집니다</span></div>';
  if(!recs.length){
    body+='<div class="empty-state">측정 기록이 없습니다<br><span class="empty-sub">수업 센터 타석 카드에서 [아이언 테스트 시작] · [드라이버 테스트 시작]을 누르고 치면 마지막 '+MEAS_N+'구의 평균과 표준편차가 자동으로 계산됩니다</span></div>';
    return '<div class="section-card tm-card">'+head+body+'</div>';
  }
  body+='<div class="tm-goal">회원에게 보여 줄 수치는 <b>볼스피드 · 캐리 · 좌우 탄착 폭</b> 3가지 · 목표는 <b>잘 맞은 5구와 평균의 차이를 줄이는 것</b></div>';
  if(views.length>1) body+=_measCompareBox(firstV, lastV);
  body+='<div class="tm-list-h">측정 기록 <small>최근 측정이 위 · 값은 트랙맨 화면과 같은 단위(m · m/s · °) · 표준편차는 트랙맨의 ± 와 같은 방식</small></div>';
  body+=recs.slice().reverse().map(function(r){
    var view=_measViewOf(views, String(r.date||'')), n=views.indexOf(view)+1;
    var uses=r.clubs.map(function(c, ci){ return _measViewUses(view, r, ci); }), usedAny=uses.some(function(u){ return u; });
    var multi=!!(view && view.recs.length>1);
    var opened=_measRecIsOpen(r.id, view===lastV && usedAny);
    var badge=!usedAny ? '<span class="tm-badge before">같은 날 다시 측정함</span>'
      : ((views.length>1 && view===firstV) ? '<span class="tm-badge before">비포 (첫 측정)</span>' : ((views.length>1 && view===lastV) ? '<span class="tm-badge after">애프터 (최근)</span>' : ''));
    var hd='<div class="tm-rec-h" onclick="measToggleRec(\''+safeId(r.id)+'\')"><div class="tm-rec-t"><b>'+esc(_tmDayLabel(r.date))+'</b><span class="tm-rec-n">'+n+'번째 측정'+(multi && r.t0 ? ' · '+_tmHM(r.t0) : '')+'</span>'+badge+'</div>'
      +'<div class="tm-rec-s">'+esc(measSummary(r))+(r.by?' · 기록한 사람 '+esc(r.by):'')+'<span class="tm-rec-chev">'+(opened?'▲':'▼')+'</span></div></div>';
    if(!opened) return '<div class="tm-rec">'+hd+'</div>';
    var inner=r.clubs.map(function(c, ci){ return _measClubBlock(r, c, ci, !uses[ci]); }).join('')
      +'<div class="tm-rec-foot"><button class="btn danger" onclick="deleteMeasure(\''+safeId(r.id)+'\')">이 기록 삭제</button></div>';
    return '<div class="tm-rec open">'+hd+inner+'</div>';
  }).join('');
  return '<div class="section-card tm-card">'+head+body+'</div>';
}
// 기록 안의 클럽 1개 — 평균·표준편차 표 + [스윙별 보기]
function _measClubBlock(r, c, ci, unused){
  var st=measClubStats(r, c), key=r.id+'|'+ci, showShots=!!(S.measShotsOpen||{})[key];
  var row=function(f){
    var s=st.f[f.k]||{n:0, mean:null, sd:null};
    var note=(s.mean!=null && s.n<st.n && !f.one) ? '<small class="tm-n">'+s.n+'구</small>' : '';
    if(f.k==='top5' && s.mean!=null && s.n<5) note='<small class="tm-n">'+s.n+'구</small>';
    return '<tr><td class="tm-l">'+esc(f.label)+(f.unit?' <small>('+f.unit+')</small>':'')+(f.hint?' <small>· '+esc(f.hint)+'</small>':'')+'</td>'
      +'<td>'+(s.mean==null ? '<span class="tm-na">측정 안 됨</span>' : '<b>'+_tmFmt(s.mean,f.dec)+'</b>'+note)+'</td>'
      +'<td>'+(f.one ? '<span class="tm-na">–</span>' : (s.sd==null ? '<span class="tm-na">–</span>' : _tmFmt(s.sd,f.dec)))+'</td></tr>';
  };
  var grp=function(g, title){ return '<tr class="tm-grp"><td colspan="3">'+title+'</td></tr>'+MEAS_FIELDS.filter(function(f){ return f.grp===g; }).map(row).join(''); };
  var h='<div class="tm-club"><div class="tm-club-h"><b>'+esc(measClubName(c.club))+'</b> · 계산에 넣은 샷 '+st.n+'구'+(st.skip?' <small>(연습구·제외 '+st.skip+'구)</small>':'')
    +(st.n!==MEAS_N ? ' <span class="tm-warn">'+MEAS_N+'구가 아님</span>' : '')+'</div>'
    +(unused ? '<div class="tm-unused">같은 날 이 클럽을 다시 잰 기록이 있어 비교 · 일지 · 회원 리포트에는 이 기록을 쓰지 않습니다</div>' : '')
    +'<table class="tm-table"><thead><tr><th class="tm-l">항목</th><th>평균</th><th>표준편차</th></tr></thead><tbody>'
    +grp('m','회원에게 보여 줄 수치')+grp('t','트레이너 참고 수치')+'</tbody></table>'
    +((typeof mvClubHtml==='function') ? mvClubHtml(r, c, ci) : '')
    +((typeof swClubHtml==='function') ? swClubHtml(r, c, ci) : '')   // 자세 자동 판별(시험 · v10.10, app_swing.js)
    +'<button class="tm-shots-btn" onclick="measToggleShots(\''+safeId(r.id)+'|'+ci+'\')">스윙별 보기 '+(showShots?'▲':'▼')+'</button>';
  if(showShots){
    var shots=measClubShots(r, c), no=0;
    h+='<div class="tm-shots-wrap"><table class="tm-shots"><thead><tr><th>순서</th><th>볼스피드</th><th>클럽스피드</th><th>캐리</th><th>좌우</th><th>페이스</th><th>패스</th><th>계산</th></tr></thead><tbody>'
      +shots.map(function(s){
        if(!s.x) no++;
        var cell=function(v, dec){ return '<td>'+(v==null ? '<span class="tm-na">-</span>' : _tmFmt(v,dec))+'</td>'; };
        return '<tr class="'+(s.x?'off':'')+'" onclick="measToggleShot(\''+safeId(r.id)+'\','+ci+','+s.idx+')"><td>'+(s.x?'연습·제외':no+'구')+'</td>'
          +cell(s.bs,1)+cell(s.cs,1)+cell(s.ca,1)+cell(s.sd,1)+cell(s.fa,1)+cell(s.cp,1)
          +'<td><span class="tm-chk'+(s.x?'':' on')+'">'+(s.x?'뺌':'✓ 넣음')+'</span></td></tr>';
      }).join('')+'</tbody></table></div>'
      +'<div class="tm-legend">줄을 누르면 계산에 넣거나 뺍니다 · 회색 줄 = 계산에서 뺀 샷(연습구) · 좌우는 오른쪽 +, 왼쪽 −</div>';
  }
  return h+'</div>';
}
// 클럽 1개의 비포(recA·ca) → 애프터(recB·cb) 비교 줄
function _measCmpClub(recA, ca, recB, cb){
  var a=measClubStats(recA, ca), b=measClubStats(recB, cb), rows=[];
  MEAS_FIELDS.forEach(function(f){
    var x=a.f[f.k], y=b.f[f.k]; if(!x || !y || x.mean==null || y.mean==null) return;
    var d=y.mean-x.mean, noise=f.one ? null : Math.max(x.sd||0, y.sd||0);
    // 판정: same 그날 표준편차보다 작은 차이 · good/bad 좋아진·나빠진 쪽 · none 방향 판단 없음
    var verdict = (Math.abs(d) < Math.pow(10,-f.dec)/2) ? 'same' : ((noise!=null && Math.abs(d)<noise) ? 'same' : (!f.good ? 'none' : (((d>0)===(f.good>0)) ? 'good' : 'bad')));
    rows.push({f:f, a:x, b:y, d:d, verdict:verdict});
  });
  return rows.length ? {club:cb.club, na:a.n, nb:b.n, rows:rows} : null;
}
// 첫 측정(비포) → 최근 측정(애프터) 자동 비교. 두 기록에 다 있는 클럽만
function measCompare(first, last){
  var out=[];
  (last.clubs||[]).forEach(function(cb){
    var ca=(first.clubs||[]).filter(function(x){ return x.club===cb.club; })[0]; if(!ca) return;
    var r=_measCmpClub(first, ca, last, cb); if(r) out.push(r);
  });
  return out;
}
// 날짜 기준 비교(v10.12) — 첫 측정일 → 최근 측정일. 두 날에 다 있는 클럽만. ra · rb = 그 클럽이 쓰인 기록
function measCompareViews(va, vb){
  var out=[];
  ((vb&&vb.clubs)||[]).forEach(function(pb){
    var pa=((va&&va.clubs)||[]).filter(function(x){ return x.c.club===pb.c.club; })[0]; if(!pa) return;
    var r=_measCmpClub(pa.rec, pa.c, pb.rec, pb.c); if(r){ r.ra=pa.rec; r.rb=pb.rec; out.push(r); }
  });
  return out;
}
function _measCompareBox(first, last){
  var cmp=measCompareViews(first, last); if(!cmp.length) return '';
  var pm=function(s, f){ return '<b>'+_tmFmt(s.mean,f.dec)+'</b>'+(s.sd!=null && !f.one ? ' <small>± '+_tmFmt(s.sd,f.dec)+'</small>' : ''); };
  var h='<div class="tm-change"><div class="tm-change-h">비포 → 애프터 자동 비교 <small>첫 측정 '+esc(_tmDayLabel(first.date))+' → 최근 측정 '+esc(_tmDayLabel(last.date))+'</small></div>';
  h+=cmp.map(function(c){
    return '<div class="tm-club-h"><b>'+esc(measClubName(c.club))+'</b> <small>비포 '+c.na+'구 · 애프터 '+c.nb+'구</small>'+((typeof mvCompareBtn==='function') ? mvCompareBtn(c.ra, c.rb, c.club) : '')+'</div>'
      +'<table class="tm-table tm-cmp"><thead><tr><th class="tm-l">항목</th><th>비포</th><th>애프터</th><th>변화</th></tr></thead><tbody>'
      +c.rows.map(function(r){
        var arrow=(r.verdict==='same' && Math.abs(r.d) < Math.pow(10,-r.f.dec)/2) ? '변화 없음' : ((r.d>0?'▲ ':'▼ ')+_tmFmt(Math.abs(r.d), r.f.dec));
        return '<tr><td class="tm-l">'+esc(r.f.label)+(r.f.unit?' <small>('+r.f.unit+')</small>':'')+'</td><td>'+pm(r.a,r.f)+'</td><td>'+pm(r.b,r.f)+'</td>'
          +'<td><span class="tm-d '+r.verdict+'">'+arrow+'</span></td></tr>';
      }).join('')+'</tbody></table>';
  }).join('');
  return h+'<div class="tm-legend">초록 = 좋아진 쪽(스피드·캐리 늘어남, 좌우 탄착 폭 줄어듦) · 빨강 = 반대 · 회색 = 그날 표준편차보다 작은 차이(흔들림 범위 안) · 검정 = 각도처럼 방향 판단 없이 숫자만</div></div>';
}

// ---------- 측정 기록 만들기 창 (저장된 샷에서 날짜를 골라) ----------
async function measFetchMemberShots(mid){
  var srv=null;
  try{ if(typeof _fetchMemberShotsForReport==='function') srv=await _fetchMemberShotsForReport(mid); }catch(e){ srv=null; }
  var local=(S.shotEvents||[]).filter(function(s){ return s.memberId===mid && s.source!=='mock'; });
  var seen={}, out=[];
  (srv||[]).concat(local).forEach(function(s){ if(s && s.id && !seen[s.id]){ seen[s.id]=1; out.push(s); } });
  return {shots:out, server:!!srv};
}
// 날짜별로 묶기 → [{date, n, clubs:[{club,n}]}] 최근 날짜가 앞
function measDays(shots){
  var by={};
  (shots||[]).forEach(function(s){
    var v=measShotVals(s); if(v.bs==null && v.ca==null) return;
    var day=localDay(isNaN(v.time) ? s.ts : v.time); if(!day) return;
    (by[day]=by[day]||[]).push(s);
  });
  return Object.keys(by).sort().reverse().map(function(day){ return {date:day, n:by[day].length, clubs:_measLiveCounts(by[day].slice().sort(function(a,b){ return (_tmShotTime(a)||0)-(_tmShotTime(b)||0); })), shots:by[day]}; });
}
function openMeasNew(){
  var mid=S.selectedMember; if(!mid || !measRole()) return;
  var st=S.measNew={mid:mid, loading:true, days:[], sel:'', server:true};
  render();
  measFetchMemberShots(mid).then(function(r){
    if(S.measNew!==st) return;
    st.loading=false; st.server=r.server; st.days=measDays(r.shots).slice(0,12); st.sel=st.days.length ? st.days[0].date : '';
    render();
  }, function(){ if(S.measNew!==st) return; st.loading=false; st.server=false; render(); });
}
function closeMeasNew(){ S.measNew=null; render(); }
function measNewPick(date){ if(S.measNew){ S.measNew.sel=date; render(); } }
function saveMeasNew(){
  var st=S.measNew; if(!st || st.loading || !st.sel) return;
  var day=st.days.filter(function(d){ return d.date===st.sel; })[0]; if(!day) return;
  var had=measRecords(st.mid).filter(function(r){ return r.date===day.date; }).length;
  if(had && !confirm(_tmDayLabel(day.date)+' 측정 기록이 이미 '+had+'건 있습니다.\n하나 더 만들까요?')) return;
  var rec=measSaveRecord(st.mid, day.shots, {date:day.date, src:'day'});
  S.measNew=null; S.measOpen=true;
  if(rec){ if(!S.measRecOpen) S.measRecOpen={}; S.measRecOpen[rec.id]=true; }
  render();
  try{ if(rec) liveToastSafe('✓ 측정 기록 저장 — '+measSummary(rec)); }catch(e){}
}
function renderMeasNewModal(){
  try{ return _renderMeasNewModal(); }catch(e){ try{ console.warn('[meas] modal fail:', e); }catch(_){} return ''; }
}
function _renderMeasNewModal(){
  var st=S.measNew; if(!st) return '';
  var m=(S.members||[]).find(function(x){ return x.id===st.mid; });
  var body;
  if(st.loading) body='<div class="empty-state">저장된 샷을 불러오는 중…</div>';
  else if(!st.days.length) body='<div class="empty-state">이 회원에게 저장된 샷이 없습니다<br><span class="empty-sub">수업 센터 타석 카드에서 [아이언 테스트 시작] · [드라이버 테스트 시작]을 누르고 치면 샷이 저장되고 기록이 자동으로 만들어집니다</span></div>';
  else body='<div class="form-group"><label class="form-label">측정한 날짜</label><div class="tm-days">'
    +st.days.map(function(d){
      return '<div class="tm-day'+(st.sel===d.date?' sel':'')+'" onclick="measNewPick(\''+esc(d.date)+'\')"><b>'+esc(_tmDayLabel(d.date))+'</b><span>'
        +d.clubs.map(function(c){ return esc(measClubName(c.club))+' '+c.n+'구'; }).join(' · ')+'</span></div>';
    }).join('')+'</div></div>'
    +'<div class="form-hint">고른 날짜에 저장된 샷으로 클럽마다 마지막 '+MEAS_N+'구의 평균·표준편차를 계산합니다. 만든 뒤 [스윙별 보기]에서 샷을 눌러 넣고 뺄 수 있습니다.</div>'
    +(st.server ? '' : '<div class="form-hint tm-warn-box">서버에서 샷을 받지 못해 이 기기에 있는 최근 샷만 보입니다. 인터넷 연결을 확인하고 다시 열어 주세요.</div>');
  return '<div class="modal-overlay" onclick="if(event.target===this)closeMeasNew()"><div class="modal tm-modal">'
    +'<div class="modal-title">측정 기록 만들기 — '+(m?esc(m.name)+' 회원님':'')+'</div>'+body
    +'<div class="modal-actions"><button class="btn" onclick="closeMeasNew()">취소</button>'
    +((!st.loading && st.days.length) ? '<button class="btn primary" onclick="saveMeasNew()">기록 만들기</button>' : '')+'</div>'
    +'</div></div>';
}

// ---------- 일지 [트랙맨] 줄에 넣는 측정값 ----------
// 그날의 (마지막) 측정 기록 → 한 줄 문구. 회원 리포트에도 나가는 일지이므로 회원에게 보여 줄 수치만 넣는다.
// 한 줄로 만드는 이유 — AI 정리(다시 시도·자동 재시도)가 일지의 [트랙맨] '한 줄'만 떼어 두었다가 다시 붙인다.
function measLogText(mid, date){
  try{
    if(!mid || !date) return '';
    // (v10.12) 그날 기록을 클럽마다 묶어서 — 클럽을 따로 쟀어도 그날 친 클럽이 모두 들어간다
    var views=measDayViews(measRecords(mid)), r=_measViewOf(views, date), first=views[0];
    if(!r || !r.clubs.length) return '';
    var part=function(st, k){ var f=_tmField(k), s=st.f[k]; if(!s || s.mean==null) return ''; return f.label+' '+_tmFmt(s.mean,f.dec)+(f.one||s.sd==null ? '' : '±'+_tmFmt(s.sd,f.dec))+f.unit; };
    var txt=MEAS_MARK+' '+r.clubs.map(function(p){
      var st=measClubStats(p.rec, p.c), bits=MEAS_FIELDS.filter(function(f){ return f.log; }).map(function(f){ return part(st, f.k); }).filter(Boolean);
      var t5=st.f.top5; if(t5 && t5.mean!=null && bits.length) bits[0]+='(상위 5구 '+_tmFmt(t5.mean,1)+')';
      return measClubName(p.c.club)+' '+st.n+'구: '+bits.join(' · ');
    }).join(' / ');
    if(first && first!==r && first.date!==r.date){
      var cmp=measCompareViews(first, r).map(function(c){
        var ds=c.rows.filter(function(x){ return x.f.log; }).map(function(x){ return x.f.label+' '+_tmSigned(x.d, x.f.dec); });
        return ds.length ? measClubName(c.club)+' '+ds.join(' · ') : '';
      }).filter(Boolean);
      if(cmp.length) txt+=' / 첫 측정('+_tmDayLabel(first.date).replace(/\s*\(.*\)$/,'')+') 대비 '+cmp.join(' / ');
    }
    return txt;
  }catch(e){ return ''; }
}
// 일지 본문의 [트랙맨] 줄에 측정값을 넣거나 새 값으로 바꾼 본문 → {content, line('\n\n[트랙맨] …' — 본문 끝에 있을 때)}
function measLogApply(content, txt){
  var c=String(content||''), m=c.match(/(^|\n)(\[트랙맨\][^\n]*)/);
  if(m){
    var line=m[2], at=line.indexOf(MEAS_MARK), base=(at>=0 ? line.slice(0,at) : line).replace(/[\s·]+$/,'');
    var nl=base+(base==='[트랙맨]' ? ' ' : ' · ')+txt;
    c=c.replace(line, function(){ return nl; });
  } else {
    c=c.replace(/\s+$/,'')+'\n\n[트랙맨] '+txt;
  }
  var tail=c.match(/\n\n\[트랙맨\][^\n]*$/);
  return {content:c, line:tail ? tail[0] : ''};
}
// 새 일지를 열 때(빈 본문) — 그날 측정 기록이 있으면 [트랙맨] 줄로 미리 넣는다
function measLogPrefill(){
  try{
    var ns=S.newSession, mid=S.selectedMember; if(!ns || !mid || !measRole()) return;
    if(String(ns.content||'').trim()) return;
    var txt=measLogText(mid, ns.date); if(!txt) return;
    ns._tmSummary='\n\n[트랙맨] '+txt; ns.content=ns._tmSummary;
  }catch(e){}
}
// 일지 창의 안내 줄 — 그날 측정 기록이 있는데 본문에 없거나(넣기) 값이 달라졌을 때(새 값으로)
function measLogBarHtml(){
  try{
    var ns=S.newSession, mid=S.selectedMember; if(!ns || !mid || !measRole()) return '';
    var txt=measLogText(mid, ns.date); if(!txt) return '';
    var c=String(ns.content||''); if(c.indexOf(txt)!==-1) return '';
    var has=c.indexOf(MEAS_MARK)!==-1;
    return '<div class="ai-pending tm-logbar">📏 '+esc(_tmDayLabel(ns.date))+' 트랙맨 측정 기록이 있습니다 <button type="button" class="ex-add-btn" onclick="measLogInsert()">'+(has?'측정값 새로 넣기':'레슨 내용에 넣기')+'</button></div>';
  }catch(e){ return ''; }
}
function measLogInsert(){
  var ns=S.newSession, mid=S.selectedMember; if(!ns || !mid) return;
  var txt=measLogText(mid, ns.date); if(!txt) return;
  var old=ns._tmSummary||'', r=measLogApply(ns.content, txt);
  ns.content=r.content;
  if(r.line) ns._tmSummary=r.line;
  if(ns._aiAlt && old && r.line && ns._aiAlt.slice(-old.length)===old) ns._aiAlt=ns._aiAlt.slice(0, ns._aiAlt.length-old.length)+r.line;
  render();
}
