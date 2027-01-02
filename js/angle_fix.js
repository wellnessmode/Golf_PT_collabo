// ============ 측면·정면 바뀜 보정 (v10.05) ============
// 이 파일 전체(아래 BEGIN~END 블록)는 report.html 안에도 글자 그대로 한 벌 더 있다.
// 고객 리포트 주소(/r/…)는 report.html 한 장만 내려보내므로 별도 파일을 불러올 수 없기 때문.
// 한쪽을 고치면 다른 쪽도 똑같이 고칠 것 — tests/angle_fix.test.js 가 두 벌이 같은지 확인한다.
/* ANGLE-FIX:BEGIN */
// 트랙맨 프로그램(TPS)은 두 아이폰 영상 파일에 "DL iPhone"(측면)·"FO iPhone"(정면) 이름을 붙이고,
// 타석 PC 프로그램(agent.js)은 그 이름만 보고 측면(…_scene)·정면(…_fo) 파일로 올린다.
// 그래서 TPS 에서 두 아이폰의 자리 지정이 반대로 돼 있으면 영상이 반대 칸에 저장된다.
// 저장된 자료(샷 행·발행된 리포트)는 건드리지 않고, 화면에 보여 줄 때만 아래 규칙(타석·기간)에 드는
// 샷의 측면·정면 칸을 바꿔 보여 준다. 파일 이름(_scene/_fo)으로 판단하므로 같은 샷에 두 번 적용해도 한 번만 바뀐다.
var ANGLE_SWAP_RULES = [
  // 3번룸 — 2026-10-18 09:56 샷까지 정상, 2026-10-20 08:55 샷부터 바뀐 것을 영상으로 확인.
  // 그 사이 정확히 언제 바뀌었는지는 확인하지 못해 10-19 0시(한국 시각)를 경계로 둔다.
  // TPS 에서 카메라 지정을 바로잡으면 그 시각을 to 에 넣어 닫는다(안 닫으면 그 뒤 영상이 다시 반대로 보인다).
  { bay:'bay3', from:'2026-10-19T00:00:00+09:00', to:null }
];
function _angleMs(t){
  if(t==null || t==='') return NaN;
  if(typeof t==='number') return t;
  return Date.parse(String(t));
}
// 파일 키에서 타석 — 'bay3/tm_…_scene.mp4' → 'bay3' (요청 원본 'orig/bay3/…' 도 같음)
function _angleKeyBay(k){ var m=/^(?:orig\/)?([^\/]+)\//.exec(String(k||'')); return m?m[1]:null; }
// 파일 키에 들어 있는 측정 시각 — 'tm_bay3_1760000000_scene.mp4' 꼴일 때만 (샷 시각을 모를 때의 대비용)
function _angleKeyMs(k){ var m=/(?:^|\/)tm_[^\/]*_(\d{10})_(?:scene|fo|club)\.\w+$/i.exec(String(k||'')); return m?parseInt(m[1],10)*1000:NaN; }
// 이 타석·이 시각의 샷이 '측면·정면이 반대로 저장된' 기간에 드는가
function angleSwapActive(bay, ts){
  var t=_angleMs(ts); if(!bay || isNaN(t)) return false;
  for(var i=0;i<ANGLE_SWAP_RULES.length;i++){
    var r=ANGLE_SWAP_RULES[i]; if(!r || r.bay!==bay) continue;
    var f=_angleMs(r.from), e=_angleMs(r.to);
    if(!isNaN(f) && t<f) continue;
    if(!isNaN(e) && t>=e) continue;
    return true;
  }
  return false;
}
// a = {dl:측면 칸 키, fo:정면 칸 키, …}. 바꿀 것이 없으면 받은 a 를 그대로, 바꾸면 새 객체를 돌려준다(다른 속성은 그대로 복사).
// ts = 샷 시각, bay = 샷의 타석(키에서 못 읽을 때만 씀), dlIsPhone = 측면 칸이 DL 아이폰 영상인지(모르면 생략 — 아이폰으로 본다).
function fixShotAngles(a, ts, bay, dlIsPhone){
  if(!a) return a;
  var dl=a.dl||null, fo=a.fo||null;
  if(!dl && !fo) return a;
  var b=_angleKeyBay(dl)||_angleKeyBay(fo)||bay||null;
  var t=_angleMs(ts); if(isNaN(t)) t=_angleKeyMs(dl); if(isNaN(t)) t=_angleKeyMs(fo);
  if(!angleSwapActive(b, t)) return a;
  var rawFo=!!fo && /_fo\.\w+$/i.test(fo);                                       // TPS 가 '정면'이라 이름 붙인 아이폰 영상
  var rawDl=!!dl && dlIsPhone!==false && /(?:^|\/)tm_[^\/]*_scene\.\w+$/i.test(dl);   // TPS 가 '측면'이라 이름 붙인 아이폰 영상
  if(fo && !rawFo) return a;         // 정면 칸에 _fo 가 아닌 파일 = 이미 바로잡힌 배열
  if(dl && !rawDl && fo) return a;   // 측면 칸이 아이폰이 아닌 영상(내장·볼 카메라)인데 정면도 있는 드문 경우 — 손대지 않는다
  if(!rawFo && !rawDl) return a;
  var o={}; for(var k in a){ if(Object.prototype.hasOwnProperty.call(a,k)) o[k]=a[k]; }
  o.dl = rawFo ? fo : null;
  o.fo = rawDl ? dl : null;
  return o;
}
/* ANGLE-FIX:END */
