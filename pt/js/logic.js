/* 내셔널짐 PT 수업일지 — 계산·해석 로직 (화면과 분리, 자동 시험 대상) */
(function (g) {
  'use strict';
  var NG = g.NG = g.NG || {};
  var U = NG.U;
  var L = NG.L = {};

  // ---------- 운동 목록 ----------
  var _ex = null, _exByKey = null, _more = [], _fix = {}, _said = [];   // _more = 배운 운동 [이름, 부위, 단위], _fix = 배운 말버릇 { 들린 말: 맞는 이름 }(_said 는 그것을 적힌 그대로). L.setLearned 가 넣는다
  L.exList = function () {
    if (_ex) return _ex;
    _ex = (NG.EX_RAW || []).map(exRow);
    _more.forEach(function (r) { var x = exRow(r, _ex.length); x.lr = 1; _ex.push(x); });
    _exByKey = {};
    _ex.forEach(function (x) { if (!_exByKey[x.k]) _exByKey[x.k] = x; });
    // 목록 이름에 든 영어(BOX 흉추 신전)는 한글로 바꾼 표기로도, 목록 이름을 달리 부르는 말(싱글 암 머신 로우 ← 한 팔 머신 로우)은 아래 표기 규칙을 거친 꼴로도 찾는다
    [function (n) { return U.norm(koWords(n)); }, spokenKey].forEach(function (f) { _ex.forEach(function (x) { var k = f(x.n); if (k.length > 2 && !_exByKey[k]) _exByKey[k] = x; }); });
    return _ex;
  };
  function exRow(r, i) { return { i: i, n: r[0], p: r[1], u: r[2] || 'rep', ds: r[3] || 3, dr: r[4] || 10, k: U.norm(r[0]), c: U.chosung(r[0].replace(/\s/g, '')) }; }
  L.PARTS = ['하체', '가슴', '등', '어깨', '팔', '코어', '전신', '유산소', '가동성', '교정', '상체', '기타'];

  // 말로 부를 때 자주 달라지는 표기 → 목록 표기
  function pushdown(k) {
    var tri = /트라이셉|삼두/.test(k), g = /언더/.test(k) ? '언더그립트라이셉푸쉬다운' : /리버스/.test(k) ? '리버스그립푸쉬다운' : /로프/.test(k) ? '로프푸쉬다운' : '';
    return /푸쉬다운|프레스다운/.test(k) || (tri && /풀다운/.test(k)) ? g || '트라이셉푸쉬다운' : g && tri ? g : k;
  }
  var SPOKEN = [
    [/[엑액][서설썰][사싸]이즈|포지션/g, ''],   // 이름에 붙여 부르는 군말. 아래 규칙이 이름의 끝을 보므로 먼저 뗀다
    // 받아쓰기가 자주 틀리게 적는 이름. 목록의 다른 이름과 겹치지 않는 꼴만 둔다
    [/언더(?:브릭|그릭|그맆)/g, '언더그립'], [/인[버벌](?:티드|디드|트드?)(?=로우)/g, '인버티드'], [/벤[드트]오[버바브]/g, '벤트오버'], [/(?:앞을|앞풀|암플|암을)다운/g, '암풀다운'], [/티[발파빠](?=로우)/g, '티바'],
    [/(?:레이|러|레|래|리)[니네너][게개]이?[드트]?(?=로우|$)/g, '레니게이드'], [/^(덤벨)?레니게이드$/, '$1레니게이드로우'], [/이지바/g, 'ez바'], [/티알엑스/g, 'trx'],
    [/푸시|푸싱/g, '푸쉬'], [/레터럴/g, '래터럴'], [/사[레래]{2}/g, '사이드래터럴레이즈'], [/스퀏|스쿼드/g, '스쿼트'], [/브리지/g, '브릿지'], [/[프후]라이$/, '플라이'],
    [/밴치/g, '벤치'], [/rdl|알디엘/g, '루마니안데드리프트'], [/롱풀(?:로우)?(?!다운)/g, '시티드로우'],
    [/렛풀다운|랫플다운|렛플다운/g, '랫풀다운'], [/레그익스텐션|레그익스텐숀/g, '레그익스텐션'], [/힙스러스트|힙쓰러스트|힙트러스트/g, '힙쓰러스트'],
    [/데드리프트|데드맆트/g, '데드리프트'], [/밴치프레스|벤치프래스/g, '벤치프레스'], [/숄더프래스|쇼울더프레스/g, '숄더프레스'],
    [/런닝머신|러닝머신|트레드밀/g, '러닝머신'], [/(?:실내)?(?:사이클|자전거)/g, '실내사이클'], [/천국의계단|스텝밀/g, '스텝밀'],
    [/암컬|이두컬|바이셉컬|바이셉스컬/g, '덤벨컬'], [/(?:트라이셉스?|삼두|케이블)?푸쉬다운/g, function (m, at, k) { return /^(?:리버스그립|로프)푸쉬다운$/.test(k) ? m : '트라이셉푸쉬다운'; }],
    // 푸쉬다운: 케이블·삼두·프레스다운이라고도 부르고, 붙이는 차례도 제각각이다. 손잡이(언더그립·리버스 그립·로프)만 다른 운동으로 본다
    [/^(?:(?:언더(?:핸드)?|리버스)그립(?:으로)?|로프|케이블|트라이셉스?|삼두|(?:푸쉬|프레스|풀)다운)+$/, pushdown],
    [/트라이셉스|삼두(?=익스텐션)/g, '트라이셉'], [/^(?:케이블|벤트오버|스트레이트)*암풀다운$/, function (k) { return (!/벤트오버/.test(k) ? '스트레이트' : /케이블/.test(k) ? '케이블벤트오버' : '벤트오버') + '암풀다운'; }], [/^(?:케이블벤트오버|벤트오버케이블)풀다운$/, '케이블벤트오버암풀다운'], [/^덤벨오버헤드(?:트라이셉)?익스텐션$/, '오버헤드덤벨익스텐션'],
    // 한 팔·한 다리로 하는 것: 부르는 말이 여럿이다("한 팔로", "한쪽 손", "원 핸드", "한 다리로", "외발")
    [/^(?:원핸드|싱글암|(?:한쪽?|외)(?:팔|손))(?:으?로(?!우))?(?=.)/, '원암'], [/^(?:원레그|(?:원|싱글)렉|(?:한쪽?|외)(?:다리|발))(?:로(?!우))?(?=.)/, '싱글레그'], [/^싱글레그프레스$/, '싱글레그레그프레스'], [/^싱글레그(?:힙|글루트)브릿지$/, '싱글레그브릿지'],
    [/^덤벨원암로우$/, '원암덤벨로우'], [/^벤트오버(바벨|덤벨)로우$/, '$1벤트오버로우'], [/^시티드케이블로우$/, '케이블시티드로우'],
    [/^(?:덤벨)?플랭크(?:덤벨)?로우$/, '플랭크위드로우'], [/^인버티드로우(?:앤드?|하고|위드|플러스)?(?:암|팔)(?:익스텐(?:션|드|디드)|펴기)$/, '인버티드로우앤암익스텐션'],
    [/^메도우로우$/, '메도우스로우'], [/^벤트오버(?:사이드래터럴|사이드)?레이즈$|^벤트오버사이드래터럴레이즈$/, '벤트오버래터럴레이즈'], [/^와이드(?=랫풀다운)/, '와이드그립'], [/^사이드밴드워크$/, '래터럴밴드워크'], [/^스미스(?=(?:스쿼트|런지)$)/, '스미스머신'], [/동키/g, '덩키'],
    [/^노르딕컬$/, '노르딕햄스트링'], [/^케이블힙킥백$/, '케이블킥백'], [/^파머스캐리$/, '파머스워크'], [/^(?:ab|에이비|복근)(?:슬라이드|휠|롤러|롤아웃|휠슬라이드)$|^롤아웃$/, 'ab휠롤아웃'], [/^v업$/, '브이업'], [/^[할홀]로우?바디(?:홀드)?$/, '할로우홀드'],
    // 우리말로 풀어 부른 자세와 도구: "누운 자세 골반 내회전", "선 자세로 막대 골반 돌리기", "벽 짚고 달리기", 그리고 들린 대로 적힌 thoracic
    [/누운자세(?:로|에서)?(?:하는)?/g, '수파인'], [/^(밴드|스틱)?(?:선자세(?:로|에서)?|서서(?!히))(?:하는)?(?=.{3})/, '$1스탠딩'], [/^(스탠딩)?막대기?(?=골반|고관절|흉추|몸통|스탠딩)/, '$1스틱'], [/^벽(?:을|에)?(?:짚고|밀고|기대고?)?(?:서|하는)?(?:러닝|런닝|달리기|뛰기)$/, '월러닝'], [/[토소쏘써떠]라[식씩](?=모빌리티|가동성|로테이|회전|익스)/g, '흉추'],
    // 돌리기·로테이션·회전은 같은 말이다("고관절 돌리기", "골반 스탠딩 로테이션"). '프리치'와 '헤빅 로테이션'은 받아쓰기가 브릿지와 펠빅 로테이션을 잘못 적은 것이다(프리처 컬은 아니다)
    [/프리[치찌](?!컬|머신|벤치)/g, '브릿지'], [/(?:펠|헤|해|벨)[비빅픽][크스]?(?=로테이[션숀]|돌리기)/g, '골반'], [/(골반|고관절|흉추|몸통)(?:을|를)?(?:로테이[션숀]|돌리기)/g, '$1회전'], [/(골반|고관절|흉추|몸통)스탠딩(?:회전|로테이[션숀]|돌리기)/g, '스탠딩$1회전'],
    [/^스탠딩스틱(?=골반회전$)/, '스틱스탠딩'], [/메디(?:슨|씬|신)?볼/g, '메디신볼'], [/모빌리티/g, '가동성'], [/^(흉추가동성|스텝박스)(?:운동)?$/, '$1운동'], [/월런닝/g, '월러닝'], [/^(스탠딩|라잉|시티드|밴드)?힙(?:회전|로테이[션숀]|돌리기)$/, '$1고관절회전'], [/^힙(?=[내외]회전)/, '고관절'], [/^싱글레그데드리프트덤벨$/, '덤벨싱글레그데드리프트'],
    [/^캣카우(?:스트레[칭치])?$/, '캣카우호흡'], [/^(?:피죤포즈|비둘기(?:자세|포즈))$/, '피죤포즈스트레치'], [/디스로케이션/g, '디스로케이트'],
    [/윗몸일으키기/g, '싯업'], [/턱걸이/g, '풀업'], [/팔굽혀펴기/g, '푸쉬업'],
    [/고블[렛랫]/g, '고블릿'], [/t바/g, '티바'], [/^불가리안(?:스쿼트)?$/, '불가리안스플릿스쿼트'], [/^컨벤(?:셔널)?데드(?:리프트)?$/, '컨벤셔널데드리프트'], [/데드$/, '데드리프트'],
    // '아웃사이드 머신'도 아우터타이 머신을 받아쓴 말이다. 서서 하는 기구는 따로 둔다
    [/(?:이너|인너|인어)(?:[싸사]이드?|타이)(?:머신)?|^(?:시티드)?(?:힙)?어덕션머신$/g, '이너타이'], [/아(?:우터|웃터|웃)[타싸사]이드?(?:머신)?|^(?:시티드)?(?:힙)?어브덕션머신$/g, '아우터타이'], [/^스탠딩(?:힙)?어(브)?덕션머신$/, function (m, b) { return b ? '스탠딩아우터타이' : '스탠딩이너타이'; }],
    [/(?:포|네)포인트(?:로테이션|회전)|네발(?:기기)?(?:자세)?(?:로테이션|회전)/g, '4포인트로테이션'], [/하프닐링회전/g, '하프닐링로테이션'], [/힙인터널로테이션/g, '고관절내회전'], [/힙익스터널로테이션/g, '고관절외회전'],
    [/스모스쿼트/g, '와이드스쿼트'], [/^(?:힙|골반|엉덩이)브[릿리]지$/, '글루트브릿지'], [/[케캐][틀들][벨밸]/g, '케틀벨'], [/[수슈]파인/g, '수파인'],
    [/(?:펠[비빅픽][크스]?|골반)인[터토][널날넬]로테이[션숀]|골반[을를]?안(?:쪽으로|쪽|으로)(?:돌리[기는]|회전)/g, '골반내회전'],
    // "수파인 … 위드 밴드", "누워서 하는 밴드 골반 내회전", "골반 내회전(밴드)"를 목록의 차례(밴드 수파인 골반 내회전)로
    [/누워서?(?:하는)?(?=(?:밴드)?골반내회전)/g, '수파인'], [/수파인밴드(?=골반내회전)/g, '밴드수파인'], [/(수파인)?골반내회전(?:위드밴드|밴드(?=로|\d|$))/g, '밴드$1골반내회전'], [/^(.{2,20})위드밴드$/, '밴드$1']
  ];
  // 영어로 부른 운동은 받아쓴 글에도 영어로 적힌다("pelvic internal rotation exercise with band"). 낱말마다 목록에서 쓰는 한글 표기로 바꾼 뒤 위의 표기 규칙을 쓴다. 여기 없는 영어는 그대로 둔다
  var EN = Object.create(null);
  ('exercise: ex: position: with:위드 supine:수파인 prone:프론 lying:라잉 seated:시티드 sitting:시티드 standing:스탠딩 kneeling:닐링 half:하프 tall:톨 side:사이드 single:싱글 double:더블 arm:암 straight:스트레이트 under:언더 underhand:언더핸드 leg:레그 knee:니 hip:힙 pelvic:골반 pelvis:골반 thoracic:흉추 spine:스파인 spinal:스파이널 body:바디 ' +
    'internal:인터널 external:익스터널 rotation:로테이션 rotational:로테이셔널 abduction:어브덕션 adduction:어덕션 inner:이너 outer:아우터 thigh:타이 flexion:플렉션 flexor:플렉서 extension:익스텐션 extend:익스텐드 ' +
    'band:밴드 banded:밴드 dumbbell:덤벨 dumbell:덤벨 db:덤벨 barbell:바벨 bb:바벨 kettlebell:케틀벨 kb:케틀벨 cable:케이블 machine:머신 smith:스미스 bench:벤치 box:박스 ball:볼 medicine:메디신 plate:플레이트 landmine:랜드마인 trap:트랩 bar:바 rope:로프 sled:슬레드 foam:폼 roller:롤러 weighted:웨이티드 ' +
    'wide:와이드 close:클로즈 grip:그립 sumo:스모 goblet:고블릿 split:스플릿 bulgarian:불가리안 romanian:루마니안 conventional:컨벤셔널 stiff:스티프 incline:인클라인 decline:디클라인 inverted:인버티드 reverse:리버스 front:프론트 rear:리어 delt:델트 lateral:래터럴 overhead:오버헤드 hammer:해머 walking:워킹 jump:점프 cross:크로스 crossover:크로스오버 ' +
    'bent:벤트 over:오버 upright:업라이트 arnold:아놀드 preacher:프리처 concentration:컨센트레이션 military:밀리터리 hack:핵 pistol:피스톨 cossack:코삭 nordic:노르딕 jefferson:제퍼슨 diamond:다이아몬드 alternating:얼터네이팅 assisted:어시스트 deficit:디피싯 hanging:행잉 high:하이 low:로우 ' +
    'squat:스쿼트 lunge:런지 dead:데드 deadlift:데드리프트 lift:리프트 press:프레스 chest:체스트 shoulder:숄더 row:로우 rowing:로잉 lat:랫 pull:풀 pulldown:풀다운 pullup:풀업 pullover:풀오버 push:푸쉬 pushup:푸쉬업 pushdown:푸쉬다운 pressdown:프레스다운 pec:펙 deck:덱 hamstring:햄스트링 ankle:앵클 pendlay:펜들레이 renegade:레니게이드 chin:친 up:업 down:다운 curl:컬 biceps:바이셉 bicep:바이셉 triceps:트라이셉 tricep:트라이셉 raise:레이즈 fly:플라이 flye:플라이 face:페이스 shrug:슈러그 dip:딥 dips:딥스 ' +
    'glute:글루트 bridge:브릿지 thrust:쓰러스트 thruster:스러스터 kick:킥 kickback:킥백 donkey:덩키 back:백 hyper:하이퍼 calf:카프 clam:클램 shell:셸 clamshell:클램셸 monster:몬스터 walk:워크 step:스텝 stepup:스텝업 stepbox:스텝박스 stick:스틱 running:러닝 outside:아웃사이드 hinge:힌지 good:굿 morning:모닝 plank:플랭크 crunch:크런치 sit:싯 situp:싯업 twist:트위스트 russian:러시안 hollow:할로우 hold:홀드 rollout:롤아웃 ' +
    'bird:버드 dog:독 bug:버그 deadbug:데드버그 cat:캣 cow:카우 child:차일드 pose:포즈 pigeon:피죤 cobra:코브라 four:포 point:포인트 quadruped:쿼드러페드 stretching:스트레칭 stretch:스트레치 mobility:모빌리티 open:오픈 book:북 reach:리치 wall:월 slide:슬라이드 angel:엔젤 rolling:롤링 bear:베어 crawl:크롤 airplane:에어플레인 pike:파이크 ' +
    'swing:스윙 airbike:에어바이크 skierg:스키에르그 rower:로잉머신 treadmill:트레드밀 bike:바이크 copenhagen:코펜하겐 yoga:요가 pilates:필라테스 clean:클린 snatch:스내치 jerk:저크 burpee:버피 mountain:마운틴 climber:클라이머 superman:슈퍼맨 turkish:터키시 get:겟 getup:겟업 farmer:파머스 farmers:파머스 carry:캐리 suitcase:수트케이스 pallof:팔로프 chop:찹 slam:슬램 battle:배틀 windmill:윈드밀 halo:헤일로 skull:스컬 crusher:크러셔 skip:스킵 hop:홉 tap:탭 touch:터치 march:마치').split(' ').forEach(function (x) { x = x.split(':'); EN[x[0]] = x[1]; });
  function enKo(w) { var k = w.toLowerCase(), v = EN[k]; if (v == null) v = EN[k.replace(/s$/, '')]; return v == null ? w : v; }
  function koWords(t) { t = String(t == null ? '' : t); return /[a-z]{2}/i.test(t) ? t.replace(/\bone(?=[\s-]*(?:arm|leg))/gi, '원').replace(/\b(clean|row)\s+and(?=\s+(?:jerk|press|arm)\b)/gi, '$1 앤').replace(/[a-z]{2,}/gi, enKo).replace(/[^\S\n]+/g, ' ').trim() : t; }   // one 은 one arm·one leg 일 때만(one more, one minute 은 이름이 아니다). and 도 한 운동의 이름일 때만(squat and lunge 는 두 운동이다)
  function spokenKey(name) {
    var k = U.norm(koWords(name));
    SPOKEN.forEach(function (p) { k = k.replace(p[0], p[1]); });
    if (_fix[k]) return _fix[k];
    return k || U.norm(name);   // "포지션", "exercise" 뿐인 말. 빈 글자는 어느 이름에나 들어 있는 것이 되므로 말한 그대로 돌려준다
  }
  var SHORT = { '익스텐션': '레그익스텐션', '체스트': '체스트프레스', '벤치': '벤치프레스', '브릿지': '글루트브릿지', '스모': '스모데드리프트' };
  // 이름으로 목록에서 찾기. 없으면 null. 받아쓴 글의 낱말마다 물으므로 답을 기억해 둔다(배운 이름이 바뀌면 지운다)
  var exMemo = Object.create(null), exCount = 0;
  L.matchExercise = function (name) {
    var id = String(name == null ? '' : name), o = exMemo[id];
    if (o !== undefined) return o;
    if (++exCount > 5000) { exMemo = Object.create(null); exCount = 1; }
    return (exMemo[id] = findExercise(id));
  };
  function findExercise(name) {
    L.exList();
    var k0 = U.norm(name);
    if (!k0 || k0.length < 2) return null;
    if (_exByKey[k0]) return _exByKey[k0];
    var k = U.norm(koWords(name));
    if (_exByKey[k]) return _exByKey[k];
    k = spokenKey(name);
    if (_exByKey[k]) return _exByKey[k];
    if (SHORT[k]) return _exByKey[SHORT[k]] || null;   // 짧게 부르는 말. 아래처럼 찾으면 이름이 더 짧은 벤치 딥스·힙 브릿지·스모 스쿼트가 된다
    var keys = k === k0 ? [k0] : [k, k0], best = null, i, j, x;
    // 목록 이름이 말한 이름을 포함 → 가장 짧은 것
    for (j = 0; j < keys.length && !best; j++) {
      for (i = 0; i < _ex.length; i++) { x = _ex[i]; if (x.k.indexOf(keys[j]) >= 0 && (!best || x.k.length < best.k.length)) best = x; }
    }
    if (best) return best;
    // 말한 이름이 목록 이름을 포함 → 가장 긴 것(3글자 이상)
    for (j = 0; j < keys.length && !best; j++) {
      for (i = 0; i < _ex.length; i++) { x = _ex[i]; if (x.k.length >= 3 && keys[j].indexOf(x.k) >= 0 && (!best || x.k.length > best.k.length)) best = x; }
    }
    return best;
  }
  // 목록에 같은 이름(띄어쓰기·말버릇 표기 차이만)으로 있는 운동. 비슷한 이름으로 넘겨짚지 않는다. 없으면 null
  function exExact(name) {
    L.exList();
    var k0 = U.norm(name);
    if (!k0 || k0.length < 2) return null;
    return _exByKey[k0] || _exByKey[U.norm(koWords(name))] || _exByKey[spokenKey(name)] || null;
  }
  // 달리 부르거나 달리 적어도 같은 운동이면 같은 글자가 나온다: '고관절 돌리기'와 '고관절 회전', '브릿지'와 '글루트 브릿지', 목록에 두 이름으로 있는 '스모 스쿼트'와 '와이드 스쿼트'
  var keyMemo = Object.create(null), keyCount = 0;   // 지난 기록을 견줄 때 같은 이름을 수천 번 묻는다. 배운 이름이 바뀌면 지운다
  L.nameKey = function (name) {
    var id = String(name == null ? '' : name), o = keyMemo[id];
    if (o !== undefined) return o;
    if (++keyCount > 5000) { keyMemo = Object.create(null); keyCount = 1; }
    return (keyMemo[id] = keyOf(id));
  };
  function keyOf(name) { var x = exExact(name), k = spokenKey(name); x = x || _exByKey[SHORT[k]]; if (!x) return k; k = spokenKey(x.n); return _exByKey[k] ? k : x.k; }
  function forget() { exMemo = Object.create(null); exCount = 0; keyMemo = Object.create(null); keyCount = 0; }
  // 배운 말버릇을 잠시 내려놓고 fn 을 돌린다: 이미 아는 말로 치면 셀 때마다, 합칠 때마다 답이 달라진다
  function unlearned(fn) { var fx = _fix; _fix = {}; forget(); try { return fn(); } finally { _fix = fx; forget(); } }

  // ---------- 운동 이름 배우기 ----------
  // 선생님마다 목록에 없는 운동을 만들어 쓴다. 확정한 일지에서 그런 이름과 "잘못 들린 말 → 맞는 이름"을 모으고(learnNames), 저장 서버가 센터의 것을 합쳐 돌려주면(look.js) 목록에 더한다(setLearned).
  // 사람이 고르지 않는다: 직접 적은 이름은 한 번, AI가 적은 이름은 확정을 두 번 받아야 쓰고, 선생님이 바꾸거나 빼는 일이 잦으면 저절로 빠진다(learnOk).
  var JUNK_WORD = /^(?:운동|동작|자세|종목|스트레칭|준비|마무리|정리|휴식|워밍업|웜업|쿨다운|본운동|루틴|세트|셋트|오른쪽|왼쪽|양쪽|한쪽|반대쪽|반대|오른발|왼발|오른손|왼손|앞|뒤|옆|위|아래|상체|하체|전신|코어|유산소|가동성|교정|근력|맨몸|밴드|덤벨|바벨|케이블|머신|기구|매트|볼|이거|그거|저거|요거|이걸|그걸|저걸|이것|그것|이런|그런|이렇게|그렇게|여기|거기|저기|이번|다음|아까|지금|오늘|먼저|이제|다시|한번|한|번|더|좀|쭉|자|네|예|음|어|아|그|이|저|요|좋아요|좋습니다|테스트|연습|기타)(?:은|는|이|가|을|를|도|로|으로|만)?$/;
  var BODY_WORD = /^(?:몸|몸통|목|어깨|팔|팔꿈치|손|손목|가슴|등|허리|배|복부|골반|고관절|엉덩이|다리|허벅지|무릎|종아리|발|발목)(?:은|는|이|가|을|를|도|로|으로|만)?$/;   // 몸을 가리킨 말만으로는 이름이 아니다("오른쪽 다리"). "어깨 스트레칭"은 이름이다
  function nameTidy(t) { return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f<>"'`“”‘’]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // 회원 이름 칸에는 이름 말고도 적는다("김지우 어머님", "★김지우/이하늘", "박도윤2", "VIP 김 지우(화목)"). 그 안의 사람 이름만 고른다 → [{ full: '김지우', given: ['지우'] }]
  var NAME_NOTE = /^(?:vip|pt|ot|new|mr|ms|mrs|회원|고객|학생|신규|재등록|기존|대기|휴회|체험|상담|소개|지인|친구|가족|부부|커플|남편|아내|와이프|아들|딸|형|누나|언니|오빠|동생|형제|자매|남매|엄마|아빠|어머니?|아버지?|부모|할머니|할아버지|이모|삼촌|남자|여자|남성|여성|남|여|(?:오전|오후|아침|점심|저녁|새벽|평일|주말|매일)반?|[월화수목금토일]{1,7}|선생|쌤|샘|코치|트레이너|관장|대표|원장|실장|팀장|점장|매니저|피티|필라테스|골프|재활|교정|다이어트|임산부|시니어|주니어)(?:님|씨)?$/i;
  // 성씨와, 이름에 쓰는 글자. "정다솜"은 사람이고 "정기권"·"고혈압"은 아니다
  var TWO_SUR = /^(?:남궁|황보|제갈|사공|선우|서문|독고|동방)/, SURNAME = /^[가강견경고공곽구국권금기길김나남노당도동라려류마맹명모목문민박반방배백변복봉부빈사서석선설성소손송신심안양어엄여연염엽예오옥온왕용우원위유육윤은이인임장전정제조주지진차채천최추탁태편표하한함허현형호홍화황]/;
  var GIVEN = /^[가강건겨견겸경고관광교구국규균근금기길김나난남내네노누늘니다단담대덕도동두드들디라란람랑래량레려련렬령로록루류륜률리린림마만말매명모목무묵문미민바방배백버범별병보복봄봉비빈빛사산삼상새샘샛서석선설섭성세셀소솔솜송수숙순숲슬슴승시식신실심아안애양언얼에엘여연열엽영예오옥온완용우욱운울웅원월유윤율으은을음의이익인일임잎자잔장재전정제조종주준중쥬지직진찬창채천철청초총춘충치칠탁태택푸필하학한해향헌혁현형혜호홍화환황회효후훈휘휴흠흥희힘갑걸결곤들득돌롬롱름뜸룡권귀계행점분협업례요셉든론달응억외평참존막생융공돈락몽쇠차추풍티테]{1,2}$/;
  // 이름 칸에 적어 두는 그 밖의 말. 건강 이야기(L.HEALTH_RE), 운동과 몸을 가리키는 말은 따로 본다
  var FIELD_NOTE = new RegExp('^(?:(?:고혈압|저혈압|십자인대|십자|강사|강의|고령|(?:고등|중|초등|유|여|남|재)학생|공무원|구회원|기간|기존|기초|기타|나이|대학생|대리|과장|부장|차장|이사|사장|교수|교사|의사|기사|변호사|간호사|모델|문의|미납|방학|배우|배드민턴|백신|변경|변비|보류|사원|상담사|서비스|선결제|선불|선수|성인|성장기|소방관|소방서|손님|송년|수험생|신입|신입생|신혼|신부|신랑|심리사|안내|안마사|양도|양도인|양수|어르신|여행|연습생|연예인|연장|예비|예약|예약제|오십견|거북목|일자목|척추측만|라운드숄더|산후|산전|조심|우수|원어민|유아|육아|은행원|이관|이벤트|이용|이월|이월분|인계|인수|임산부|임직원|장기|단기|장기간|전업|전문직|전화|정기|정산|정상|정지|정회원|조기|조기축구|종료|주부|주의|지방간|지방|지각|진행|추가|추천|추천인|축구|탁구|테니스|하지정맥|현금가|현역|홍보|홍보용|환불|회사원|직장인|직원|군인|경찰|농구|야구|수영|등산|조깅|마라톤|발레|요가|댄스|무용|헬스|크로스핏|복싱|사격|양궁|유도|주짓수|배구|승마|볼링|필라|웨이트|한의원|정형외과|벌크업|바프|바디프로필|체중|감량|증량|체형|체력|식단|초보|입문|중급|상급|만기|만료|홀딩|할인|결제|완납|카드|계좌|분할|횟수|세션|시즌|회차|레슨|그룹|개인|단체|기간제)(?:님|씨|반|분|중|함|자)?|' +
    '현금|(?:정기|이용|장기|단기|하루|일일|주간|월간|회원|기간|무료|양도|개인|그룹|횟수)권)$'), NOTE_END = /^(?:[가-힣]{1,4}(?:점|증|반|학생)|[가-힣]{2,4}(?:교정|강화|감량)|(?:왼|오른)[가-힣]{1,3})$/;
  // 성씨로 시작하는 석 자라 사람 이름처럼 보이는 수업 말("이두근", "유연성", "고중량", "주삼회", "오전만"). 이런 말을 사람으로 보면 일지에서 그 말이 지워진다.
  // 모르는 말은 사람으로 본다: 동네 이름 같은 메모가 지워져도 일지에는 해롭지 않지만, 사람을 메모로 보면 이름이 가려지지 않는다. 그래서 여기에는 수업에서 쓰는 말만 적는다.
  var KO_NUM = '(?:[일이삼사오육칠팔구]?[십백][일이삼사오육칠팔구]?|[일이삼사오육칠팔구한두세네열]|다섯|여섯|일곱|여덟|아홉)', FIT = new RegExp('^(?:' +
    '(?:[이삼사]두|대퇴(?:[이사]두|직)?|[전상하]완(?:[이삼]두)?|복[직횡사]|[외내]복사|[대소]?흉|가슴|등|[광활]배|승모|(?:척추)?기립|장[요골경늑]|요방형|이상|[내외]전|[내외]?회전|[대중소]?둔|[대소]원|비복|[전후]거|능형|극[상하]|견갑(?:거|하|상)?|[전측후]?삼각|전경골?|봉공|[전중후]?사각|기저|다열|심부|주동|길항|협력|[상하]체|[상하]지|코어|엉덩이|허벅지|종아리|허리|목|팔|다리|어깨|골반|항문|치골|넙다리|[속겉소대]|양쪽|주요)근(?:육|력|막|전체)?|' +
    '(?:유연|안정|불안정|가동|민첩|탄력|전신|신전|신장|굴곡|협응|균형|지속|효율|급|만|습관|활동|기립|운동|집중|반응|수축|이완|저항|폭발|퇴행|유착|강직|근지구|정적|동적|관절|심폐|대칭|비대칭|적응|주기|규칙|계획|기능|기초|감|수동|능동|등척|등장|편측|양측|점진|고정|유동|중독|수용|방향|정확|일관|연속|지구)성|' +
    '[고저중최](?:강도|중량|반복|볼륨|난[도이]도?|부하|칼로리|단백(?:질|식)?|탄수|지방|염식?|속|충격|체중|혈당|빈도|각도|자세)|' +
    '(?:매?[주월]|하루|일주)?' + KO_NUM + '(?:(?:회차?|번째?|분|초|개월?|세트|셋트|킬로|키로|시간|주차|년차?|명|단계|동작|종목|라운드|바퀴)(?:만|씩|권|이상|이하|정도)?|(?:시반?|주|달|차|대일?|살|세|일|월)(?:이상|이하|정도|초반|중반|후반)?)|주[이삼사오육칠]|' +
    '(?:오전|오후|아침|점심|저녁|새벽|주말|평일|주중|주간|야간|심야|공휴일|휴일|격일|격주|[월화수목금토일]요일)(?:만|반|용|에만|팀|타임|시간|수업|레슨|운동|가능|위주)|[월화수목금토일]{1,6}(?:만|반|타임|가능)|' +
    '(?:방문|전화|문자|카톡|현장|지방|온라인|비대면|연수|이직|출장|여행|휴가|방학|시험|입덧|수유|금주|금연|단식|회복|재활|준비|적응)(?:만|중|용|반|후|전|기)|이[사동]중|' +
    '(?:오|엑스|휜|안짱|평|곧은|짧은|긴)다리|평발|구부정|굽은등|말린어깨|편평족|왕초보|고정식|이동식|유산소|무산소|전후|좌우|상하|[전후측]방(?:경사|굴곡|이동)?|(?:[상중하]|아랫|윗|옆)복부|[상중하]허리|견관절|[요경흉]추|천장관절|지구력|순발력|근지구력|최대치|정자세|바른자세|차렷자세|주특기|주종목|주운동|전체|전반)$');
  // 이름 칸에 문장으로 적은 메모("허리가 약함", "조심하세요")의 말. "유지은", "정도은"은 이름이다
  var PHRASE = /[가-힣]{2}요$|(?:하|시|으)(?:고|며|면|는|던|려고?|다가?|도록)$|하(?:기|게|지)$|^(?:하기로|하지만|하면서|하는데|(?:고정|유지|조심|진행|이동)해|지난주|이번주|다음주|[월화수목금토일]요일)$|^(?:오늘|이제|지금|방금|다음|처음|운동|수업|자세|동작|시간|허리|가슴|다리|어깨|무릎|손목|발목|여기|거기|우리|나이|이름|부분|사람|문제|소리|길이|차이|조금|모두|위주|주말|연말|하루|주중|지난주|[월화수목금토일]요일|이거|저거|기구|한쪽)(?:은|는|이|가|을|를|에|에서|에는|에만|이랑|랑|도|만|로|으로|의|서|부터|까지)$|^(?:정도|유지|고정|이동|위치|하나)(?:가|이|를|을|로|도|만|의|에)$/;
  // 이름에 쓰는 글자로만 된 말인가("다솜", "빛나라"). 석 자부터는 첫 글자가 성씨여도 된다
  function nameish(w) { return /^[가-힣]{2,4}$/.test(w) && (w.length > 2 && SURNAME.test(w) ? w.slice(1) : w).split('').every(function (x) { return GIVEN.test(x); }); }
  // 괄호 안에서 곁의 말이 사람임을 알려 주는 말: "나래 (다솜 소개)", "오나래 (담당 다솜)"
  var KIN = /^(?:소개|추천|추천인|지인|친구|가족|부부|커플|남편|아내|와이프|아들|딸|형|누나|언니|오빠|동생|형제|자매|남매|엄마|아빠|어머니?|아버지?|부모|할머니|할아버지|이모|고모|삼촌|조카|보호자|담당|선생|쌤|샘|코치|트레이너|맘|개명|본명)(?:님|씨)?$/;
  // 이름 뒤에 붙여 적는 말("오나래맘", "오나래화목")
  var TAIL_NOTE = /^(?:맘|모|남|여|녀|신|구|부|형|딸|만|초|중|고|대|유|랑|와|과|이랑|하고|[월화수목금토일]{1,5})$/, NAME_END = /(?:(?:회원|고객|학생|어머|아버|선생|코치|트레이너|관장|대표|원장|실장|팀장|점장)?님|씨|쌤|회원|고객|학생|어머니|아버지|엄마|아빠|언니|오빠|누나|부부|커플|가족|맘)$/;
  var ROLE_NOTE = /^(?:회원|고객|학생|선생|쌤|샘|코치|트레이너|관장|대표|원장|실장|팀장|점장|매니저|사장|사모|부장|과장|차장|대리|교수|강사|기사|여사|지인분|친구|가족|엄마|아빠|어머니?|아버지?|부모|할머니|할아버지|이모|삼촌|언니|오빠|누나|동생|형제|자매|남매|남편|아내|와이프|아들|부부|커플|남자|여자|남성|여성)(?:님|씨|분)?$/;
  function inList(w) {   // "유지은", "예은"은 유지나 예에 조사가 붙은 말이 아니라 이름이다
    return NAME_NOTE.test(w) || FIELD_NOTE.test(w) || FIT.test(w) || [JUNK_WORD, BODY_WORD, TALK_WORD, PLAIN_WORD].some(function (re) { return re.test(w) && !((w.length > 2 || /[은는이가을를도로만]$/.test(w)) && re.test(w.slice(0, -1))); });
  }
  function listed(w) { return inList(w) || NOTE_END.test(w) || PHRASE.test(w); }
  function noted(w) { return listed(w) || L.HEALTH_RE.test(w); }
  // 성과 이름을 다 적은 것으로 볼 수 있는 말: "오나래", "남궁솔잎"
  function fullName(w) {
    return ((w.length === 3 && SURNAME.test(w) && GIVEN.test(w.slice(1))) || (TWO_SUR.test(w) && w.length > 2 && GIVEN.test(w.slice(2)))) && !listed(w) && !baseWords()[w] && !(/[중후병자]$/.test(w) && L.HEALTH_RE.test(w));
  }
  L.realName = function (w) { return fullName(w) && !knownWord(w) && !/(?:은|만|서|로|한|주|도)$/.test(w); };   // 글 속의 낱말: "지금은", "조금만"은 이름이 아니다
  // 부르는 말(회원님, 쌤, 언니) 앞에 온 이 낱말이 사람 이름일 수 있는가. 모르는 사람의 이름을 저장 서버로 나가는 글에서 뺄 때만 쓴다: 이름이 남는 것보다 보통 말이 하나 지워지는 편이 낫다. stuck = 붙여 적었다("뽀미쌤")
  var BEFORE = /^(?:이제|오늘|아주|우리|저희|하나|유지|정지|이동|이완|고정|전신|신전|반동|양손|양발|정도|미리|우선|상태|차이|최고|자유|정리|영상|기운|시선|기준|하루|아니|모두|모든|이미|수고|사실|계시|하시|오시|주시|무리|아예|이리|저리|전에|후에|서로|제가|내가|네가|이건|저건|사람|[하오계가주드보되]신|하하|호호|아하|오호|아이|아유|에이|어떤|무슨|유명|전담|전문|선배|후배|사모|주인|형수|제수|이모|고모|장모|장인|조교|소장|국장|상무|전무|회장|아저|아가|마음|영어|수학|학교|담임|담당|여의|간호)$|요$/;
  L.someone = function (w, stuck) { return (stuck || nameish(w)) && !BEFORE.test(w) && (WORDY.test(w) || !(listed(w) || baseWords()[w])); };
  // 낱말 하나에서 사람 이름만 → [[이름, 틀림없는가]]. 붙여 적은 메모를 떼고("오나래신규", "나래오전반"), 붙여 적은 두 사람을 가른다("오나래정다솜"). 뒤에 붙은 말을 모르면("오나래필라") 앞의 석 자로 어림한다
  function namesIn(w) {
    var n = TWO_SUR.test(w) ? 4 : 3, a = w.slice(0, n), b = w.slice(n), ok = fullName(a), t = w.slice(2);
    if (!b || ((inList(w) || PHRASE.test(w)) && !(ok && b.length > 1))) return [[w, ok && !b]];   // "정형외과", "고정하고". "오나래하고"는 사람이다
    if (ok && fullName(b)) return [[a, true], [b, true]];
    if (n === 3 && (inList(t) || t.search(L.HEALTH_RE) === 0) && !noted(w.slice(0, 2))) return [[w.slice(0, 2), false]];
    if (ok && (TAIL_NOTE.test(b) || noted(b))) return [[a, true]];
    if (n === 3 && !ok && !noted(w.slice(0, 2)) && (listed(t) || [4, 3, 2].some(function (k) { return t.length > k && inList(t.slice(0, k)); }))) return [[w.slice(0, 2), false]];
    return [[ok && b.length > 1 && !noted(w) ? a : w, false]];
  }
  var pMemo = Object.create(null), pCount = 0;
  // weak = 이름인지 메모인지 모르는 말("오나래 뽀미", "오나래 (다솜)"의 뒷말). 뒤에 부르는 말이 붙은 것만 사람으로 본다
  L.personOf = function (raw) {
    raw = String(raw == null ? '' : raw); if (pMemo[raw]) return pMemo[raw];
    if (++pCount > 3000) { pMemo = Object.create(null); pCount = 1; }
    return (pMemo[raw] = readPersons(raw));
  };
  function readPersons(raw) {
    try { raw = raw.normalize('NFC'); } catch (e) { }
    var t = raw.replace(/님(?=[가-힣])/g, '님 '), re = /[가-힣]+|[A-Za-z]+|[()\[\]{}（）]/g, ws = [], en = [], c = [], kin = {}, end = 0, box = 0, n = 0, m;
    while ((m = re.exec(t))) {
      if (/[(\[{（]/.test(m[0])) { box = ++n; continue; }
      if (/[)\]}）]/.test(m[0])) { box = 0; continue; }
      ws.push({ w: m[0], box: box, by: ws.length && /^\s+$/.test(t.slice(end, m.index)) }); end = m.index + m[0].length;   // by = 앞 낱말과 띄어쓰기만으로 떨어져 있다. box = 몇 번째 괄호 안인가
      if (KIN.test(m[0])) kin[box] = 1;
    }
    function put(w, title) {
      var b = ws[i].box;
      namesIn(w).forEach(function (x) {   // "예은", "가은", "민서"는 끝 글자가 조사나 어미로 보일 뿐 아는 말이 아니다
        var n = x[0], note = noted(n), end = nameish(n) && /[은가도만로서자한]$/.test(n) && !WORDY.test(n) && !baseWords()[n];
        c.push({ w: n, sure: x[1], box: b, kin: title || kin[b], note: note, known: note || (!end && knownWord(n)) });
      });
    }
    function next(i, n) { var x = ws[i]; return x && x.by && /^[가-힣]/.test(x.w) && x.w.length <= n ? x.w : ''; }
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i].w, a, b;
      if (/^[A-Za-z]/.test(w)) { if (w.length > 1 && !NAME_NOTE.test(w)) en.push({ w: w, box: ws[i].box }); continue; }
      if (w.length === 1 || (w.length === 2 && TWO_SUR.test(w))) {   // 성을 띄어 적은 것: "김 지우", "김 지 우". "여 오나래"의 여는 성이 아니다
        a = next(i + 1, 1); b = a && w.length === 1 ? next(i + 2, 1) : '';
        if (a) { put(w + a + b); i += b ? 2 : 1; continue; }
        a = SURNAME.test(w) ? next(i + 1, 9) : ''; if (ROLE_NOTE.test(a) || (a.length > 2 && namesIn(a)[0][1])) a = '';
        a = a.replace(NAME_END, '');
        if (a.length > 1 && (a.length < 4 || namesIn(w + a)[0][0] !== w + a)) { put(w + a); i++; continue; }
        if (w.length === 1) continue;
      }
      if (NAME_NOTE.test(w) || KIN.test(w)) continue;
      a = /^([가-힣]{2,3})(?:이랑|랑|와|과|하고)$/.exec(w); b = a ? next(i + 1, 4).replace(NAME_END, '') : '';
      if (b && nameish(b) && !noted(b) && !inList(w)) { if (fullName(w)) put(w); put(a[1]); continue; }   // "나래랑 다솜". "김사랑 오나래"의 사랑도 놓치지 않게 둘 다 넣는다
      b = listed(w) ? w : w.replace(NAME_END, '');
      if (b.length > 1 && !NAME_NOTE.test(b)) put(b, b !== w);   // "박선생님"처럼 성만 적힌 것에는 가릴 이름이 없다
    }
    // 틀림없는 사람: 성과 이름을 다 적은 것("오나래"), 괄호 밖에서 이름에 쓰는 글자로만 된 것("나래/다솜"), 괄호 안이라도 소개·담당이 곁에 있는 것.
    // 성과 이름을 다 적은 것이 괄호 밖에 없으면 메모로 보이지 않는 첫 낱말이 이 칸의 이름이다("나래 (남천동)", "제이크", "쁘띠 (오나래)")
    function pick(f) { return c.filter(f); }
    var lead = pick(function (x) { return !x.box && !x.known; })[0], whole = c.some(function (x) { return x.sure && !x.box; });
    var main = pick(function (x) { return x.sure || (!x.known && (x.box ? x.kin && nameish(x.w) : nameish(x.w) || (x === lead && !whole))); });
    if (!main.length) main = pick(function (x) { return !x.known; }).slice(0, 1);
    if (!main.length) main = pick(function (x) { return !x.note; }).slice(0, 1);
    if (!main.length) main = c.slice(0, 1);
    var out = pick(function (x) { return main.indexOf(x) >= 0 || !x.known || (!x.note && WORDY.test(x.w)); }).map(function (x) {
      var w = x.w, two = TWO_SUR.test(w) && w.length > 2, p = { full: w, given: w.length > 4 ? [] : (two ? [w.slice(2)] : []).concat(w.slice(1)) };
      if (main.indexOf(x) < 0) p.weak = 1;
      return p;
    });
    if (out.length) en = en.filter(function (x) { return EN[x.w.toLowerCase()] === undefined; });   // "오나래 squat"
    if (en.length) {
      m = { full: en.map(function (x) { return x.w; }).join(' '), given: [], en: en.map(function (x) { return x.w; }).filter(function (x) { return x.length > 3 && !EN[x.toLowerCase()]; }) };
      if (out.length && (en[0].box || main.some(function (x) { return !x.box; }))) m.weak = 1;   // "Emma (오나래)"의 Emma 는 이 칸의 이름이다
      out.push(m);
    }
    return out;
  }
  // 이름이면서 수업에서 흔히 하는 말이기도 한 것. 뒤에 부르는 말이 붙을 때만 사람으로 본다. 말로는 거의 쓰지 않는 이름(나래, 슬기)은 넣지 않는다: 늘 사람이다
  var WORDY = /^(?:하나|가을|겨울|여름|보라|사랑|나라|하늘|바다|소리|유리|미리|지수|정도|대로|시원|나은|보람|한결|이유|유지|선수|자연|정상|수리|주인|희망|우리|마루|마음|미소|새벽|아침|하루|현재|바른|연두|진실|모아|성실|수정|승리|신나|우주|이랑|장미|재미|조아|지나|최고|평화|향기|고정|이동|이완|이대로|이정도|고정하|세라|전신|신전|반동|양손|양발|하강|구름|노을|햇살|태양|보름|방울|바람|미래|행복|축복|자유|용기|의지|정성|자랑|여유|성공|전진|유연|기준|상태|수영|지연|세미|정지|정리|영상|동시|우선|시선|기운|기대|안정|인정|상호|상하|주연|인사|아주|강하|차이|오늘|이제|보리|시내)$/;
  L.wordy = function (n) { return WORDY.test(n) || FIT.test(n) || !!baseWords()[n]; };
  // 이름 뒤에 붙어 그 사람의 것이나 그 사람임을 나타내는 말("지우표 스쿼트", "지우쌤 로우"). "지우개"는 아니다
  var OF_WHOM = /^(?:이|님|씨|쌤|샘|가|는|은|의|용|표|식|류|꺼|네|아|야|형|언니|오빠|누나|엄마|아빠|어머|아버|랑|한테|전용|회원|고객|선생|코치|트레이너)/;
  // 사람 이름이 든 말. people = 이 폰에 있는 회원과 선생님의 이름. 성을 뺀 이름은 낱말의 첫머리에 있을 때만 본다
  function hasPerson(t, people) {
    if (/회원|고객|트레이너|선생|코치|관장|원장|대표|쌤|언니|오빠|누나|사모님|어머님|아버님/.test(t)) return true;
    if (!people || !people.length) return false;
    if (whoOf.l !== people) {   // 회원이 수백 명이어도 한 번만 만든다
      var full = {}, g = {};
      people.forEach(function (n) { L.personOf(n).forEach(function (p) {
        if ((!p.weak || (p.full.length === 3 && SURNAME.test(p.full))) && !L.wordy(p.full)) full[U.norm(p.full)] = 1;
        (p.en || []).forEach(function (x) { if (!p.weak) full[x.toLowerCase()] = 1; });
        (p.weak || L.wordy(p.full) ? [p.full] : []).concat(p.given).forEach(function (x) { if (x.length > 1 && /^[가-힣]/.test(x)) g[x] = g[x] === 2 || !(p.weak || L.wordy(x)) ? 2 : 1; });
      }); });
      whoOf = { l: people, full: Object.keys(full), g: g, re: Object.keys(g).length ? new RegExp('^(' + Object.keys(g).sort(function (a, b) { return b.length - a.length; }).join('|') + ')(.*)$') : null };
    }
    var k = U.norm(t);
    return whoOf.full.some(function (p) { return k.indexOf(p) >= 0; }) || (!!whoOf.re && t.split(/[\s()\/,+·]+/).some(function (w) { var m = whoOf.re.exec(w); return !!m && !baseWords()[L.evNorm(w)] && (OF_WHOM.test(m[2]) || (whoOf.g[m[1]] === 2 && (!m[2] || (m[2].length > 1 && knownWord(m[2]))))); }));   // 1 = 흔한 말이기도 한 이름: "하늘이 스텝"은 사람, "하늘 자전거"는 운동이다
  }
  var whoOf = { l: null, full: [], re: null };
  // ---- 뜻을 아는 말 ----
  // 이름이 되지 못하는 그 밖의 말: 때와 차례, 자리, 몸, 맞장구
  var TALK_WORD = /^(?:새|새로운|다른|첫|맨|저번|지난|지난번|요번|방금|어제|내일|잠깐|잠깐만|잠시|잠시만|그냥|일단|우선|그렇지|그렇죠|오케이|굿|나이스|파이팅|화이팅|뒤쪽|앞쪽|옆쪽|위쪽|아래쪽|몸풀기|마사지|호흡|숨|균형|중심|힘|속도|박자|템포|반동|각도|높이|깊이|방향|자리|기계|도구|손잡이|의자|바닥|벽|거울|얼굴|머리|이마|턱|가슴팍|옆구리|뱃살|아랫배|윗배|정강이|발끝|발뒤꿈치|뒤꿈치|손바닥|손끝|척추|견갑|날개뼈|갈비뼈|쇄골|꼬리뼈|사타구니|힙|둔근|복근|이두|삼두|전완|승모|광배|햄스트링|대퇴|부분|부위|근육|느낌|자극|이거저거|이것저것|여러|가지|데이|반복|유지|고정|집중|회복|재활|이완|수축|및|그리고|위주|오늘의|이번주|프로그램)(?:은|는|이|가|을|를|도|로|으로|만|에|에서|의|이랑|랑|하고)?$/;
  // 움직임을 설명하는 말("당기는", "내려오기", "들고", "앉아서")
  var MOVE_WORD = new RegExp('^(?:하|쓰|밀|미|당기|들|드|올리|올라가|올라오|내리|내려가|내려오|돌리|도|버티|누르|벌리|모으|굽히|구부리|펴|피|뻗|차|뛰|걷|달리|앉|일어나|일어서|눕|엎드리|서|매달리|기대|잡|넘기|던지|조이|늘리|풀|푸|흔들|비틀|숙이|젖히|찍|짚|붙이|떼|넣|빼|맞추|멈추|쉬|밀어내|끌어당기|끌어올리|들어올리|잡아당기|오르|내딛|딛|걸|메|뒤집|굴리|구르|보|오|가|있|없)(?:기|는|던|고|며|면서|면|지|게|자|시고|시면|시는|은)(?:거|것)?(?:은|는|이|가|을|를|도|로|으로|만)?$|' +
    '(?:고|서|면서|며|다가|려고|으면|지만|는데|듯이|처럼|[요죠까]|..다|^[하가오보있없같쓰되좋크]다)$');
  // 무엇이든 꾸미는 말("무거운", "빨간", "마지막")과 자리. 어느 운동에나 붙는다
  var PLAIN_WORD = new RegExp('^(?:(?:무거|가벼|쉬|어려|두꺼|부드러|뜨거|차가|매우|아까|가까|즐거|무서|귀여)운|(?:힘든|편한|불편한|재밌는|재미있는|재미없는|비슷한|똑같은|같은|좋은|나쁜|이상한|특이한|특별한|간단한|복잡한|짧은|긴|큰|작은|높은|낮은|넓은|좁은|얇은|굵은|빠른|느린|강한|약한|센|빡센|남은|못한|안한|빠뜨린|빠진|숨차는|맞는|틀린|예쁜|멋진|오래된|비싼|진짜|가짜|제대로된)|(?:좋아|싫어)(?:하는|하시는)|' +
    '빨간|빨강|노란|노랑|파란|파랑|초록|녹색|까만|검은|검정|하얀|하양|흰|회색|보라|주황|분홍|핑크|갈색|남색|연두|[가-힣]{1,2}색|메인|보조|서브|중간|기본|기초|초급|중급|고급|원래|평소|항상|매번|늘|자주|가끔|마지막|처음|제일|가장|살짝|천천히|빨리|가볍게|무겁게|세게|약하게|조금|많이|적당히|충분히|완전|진짜|정말|너무|아주|되게|엄청|약간|계속|같이|혼자|둘이|셋이|따로|바로|미리|나중|나중에|아직|역시|특히|이상한|창가|입구|구석|구석에|가운데|중앙|안쪽|바깥쪽|바깥|안|밖|끝|쪽|[일이삼사]층|본인|본인이|회사|집|집에서|숙제|숙제로)' +
    '(?:은|는|이|가|을|를|도|로|으로|만|에|에서|의)?$');
  // 앱에 넣어 둔 이름과 영어 낱말표, 몸의 부위에 쓰이는 낱말들. 배운 이름의 것은 넣지 않는다: 배울 때마다 셈이 달라지지 않게
  var _base = null;
  function baseWords() {
    if (_base) return _base;
    _base = Object.create(null);
    (NG.EX_RAW || []).forEach(function (r) { r[0].split(/[\s()+\/]+/).forEach(function (t) { var k = L.evNorm(t); if (k) _base[k] = 1; }); });
    Object.keys(EN).forEach(function (w) { var k = EN[w] && L.evNorm(EN[w]); if (k) _base[k] = 1; });
    '몸통 어깨 팔꿈치 손목 가슴 허리 복부 골반 고관절 엉덩이 다리 허벅지 무릎 종아리 발목 둔근 복근 이두 삼두 전완 승모 광배 햄스트링 옆구리 척추 견갑 힙 운동 동작 자세'.split(' ').forEach(function (k) { _base[k] = 1; });
    return _base;
  }
  // 아는 낱말들을 이어 붙인 것인가("레그컬", "인클라인체스트프레스")
  function madeOf(k) {
    for (var B = baseWords(), ok = [1], i = 1, j; i <= k.length; i++) for (j = Math.max(0, i - 8); j < i; j++) if (ok[j] && B[k.slice(j, i)]) { ok[i] = 1; break; }
    return !!ok[k.length];
  }
  function knownWord(w) {
    var k = L.evNorm(w), b = k.replace(CALL_JOSA, '');
    return k.length < 2 || !!VOICE_PART[b] || [JUNK_WORD, BODY_WORD, TALK_WORD, MOVE_WORD, PLAIN_WORD, POINTING, NOT_NAME, SET_TALK, VOICE_SAY, VOICE_PREP, VOICE_EQ, VOICE_SIDE].some(function (re) { return re.test(k); }) ||
      [k, b, L.evNorm(spokenKey(w))].some(function (x) { return x.length > 1 && madeOf(x); });
  }
  // 뜻을 모르는 낱말이 하나는 있는 말인가. 잘못 받아쓴 이름("레버 파인드 스쿼트")이나 선생님이 지어 부르는 이름이 그렇다.
  // 아는 낱말만으로 된 말("저기 기구", "등 운동", "인클라인 체스트 프레스")은 그 말 그대로의 뜻이 있다: 한 운동의 다른 이름으로 배우면 그 뒤로 모든 폰이 그 말을 그 운동 하나로 읽는다
  function strange(h) { return koWords(h).split(/[\s()\/,+·]+/).filter(Boolean).some(function (w) { return !knownWord(w); }); }
  function keyWords(t) { return koWords(t).replace(/\s*\([^)]*\)/g, '').split(/\s+/).map(spokenKey).filter(Boolean); }
  // 한쪽이 다른 쪽을 품었는가: "디스코 스쿼트"와 스쿼트는 좁고 넓은 이름이지 같은 운동이 아니다
  function inside(h, n) {
    var a = spokenKey(h), b = spokenKey(n), A = keyWords(h), B = keyWords(n);
    return a.indexOf(b) >= 0 || b.indexOf(a) >= 0 || U.norm(n).indexOf(U.norm(h)) >= 0 || A.every(function (w) { return B.indexOf(w) >= 0; }) || B.every(function (w) { return A.indexOf(w) >= 0; });
  }
  // 똑같은 낱말을 빼고 남은 말끼리 소리가 비슷한가. "고블린 스쿼트"는 고블릿 스쿼트를 잘못 들은 말이지만, "디스코 스쿼트"와 맨몸 스쿼트는 끝말이 같을 뿐이다
  function soundNear(h, n) {
    var A = keyWords(h), B = keyWords(n), a = A.filter(function (w) { return B.indexOf(w) < 0; }).join(''), b = B.filter(function (w) { return A.indexOf(w) < 0; }).join('');
    B.forEach(function (w) {   // 붙여 적힌 것("고블린스쿼트")
      var l = w.length; if (l < 2 || a.length <= l || b.length <= l) return;
      if (a.slice(-l) === w && b.slice(-l) === w) { a = a.slice(0, -l); b = b.slice(0, -l); } else if (a.slice(0, l) === w && b.slice(0, l) === w) { a = a.slice(l); b = b.slice(l); }
    });
    return !!a && !!b && similar(a, b, 0.5);
  }
  // 끝말(스쿼트, 로우)이 같은가. 붙여 적은 것도 본다("레버파인드스쿼트"). 어느 운동에나 붙는 끝말(운동, 자세, 밴드, 돌리기)이 같은 것은 치지 않는다
  function sameHead(h, n) {
    var A = keyWords(h), B = keyWords(n), a = A[A.length - 1] || '', b = B[B.length - 1] || '', s = a.length < b.length ? a : b;
    return (s.length > 1 || s === '컬') && a.slice(-s.length) === b.slice(-s.length) && ![JUNK_WORD, BODY_WORD, TALK_WORD, MOVE_WORD].some(function (re) { return re.test(s); });
  }
  // 운동 자리에 적어 둔 메모("식단 상담", "수업 취소"), 건강 이야기("허리 통증"), 이름에 붙여 적은 양("스쿼트 20kg 10회"). "3초 정지 스쿼트", "케틀벨 스윙", "회전근개 외회전", "디스크 홀드"는 운동이다
  var NOT_EX = /상담|취소|캔슬|지각|결석|노쇼|촬영|영상|사진|카톡|전화|유튜브|인스타|숙제|과제|체험|결제|이체|입금|송금|계좌|미수금|미납|완납|예약|환불|등록|식단|인바디|체성분|눈바디|체형|프로필|바프|대회|측정|신기록|컨디션|난조|피곤|졸[리려]|늦[게은음었]|쉼$|중단(?:함|됨)?$|여기까지|없음|생략|미정|진행|휴식|수업|확인|체크|홍보|친구|주의|물\s?마시|잡담|대화|질문|아무거나|하고\s?싶|봐\s?[주준줌]|테이핑|부항|도수|마사지\s?건|요일|(?:다음|이번|저번|지난)\s?주|데이$/;
  var UNWELL = /통증|아[파프픈팠플픔]|다[쳤친쳐]|부상|골절|파열|염좌|염증|수술|시술|임신|임산|출산|산[전후]\s|혈압|당뇨|두통|생리|감기\s?(?:기운|몸살|걸|약)|몸살|독감|깁스|질환|질병|병원|치료|저[림려리]|관절염|마비|어지[러럼]|불편|(?:허리|목|경추|요추)\s?디스크|디스크\s?(?:재활|환자|있)|재활(?:\s?운동)?$/;
  var AMOUNT = /\d\s?(?:kg|킬로|키로|파운드|회|개|세트|셋트|분|초|번)/i, HOLD = /\d+\s?초\s?(?=정지|멈[추춤]|버티|홀드|유지|포즈|템포|네거티브|이센트릭|내리기|하강)/g;
  var ADDED = /^(?:운동|동작|자세|폼|교정|연습|테스트|마무리|준비|워밍업|웜업|본운동|루틴|세트|셋트|다시|한번|더|오늘|이번|먼저|마지막|많이|조금|위주|좋음|가볍게|무겁게|천천히|빠르게|느리게|짧게|길게|같이|혼자|열심히|계속|추가|반복|\d+)$/;
  // 몸의 부위에 붙어 이름이 되는 말("햄스트링 스트레칭", "승모 이완"). "등 운동", "하체 운동"은 어느 운동이나 된다
  var CARE = /(?:스트레칭|가동성|교정|이완|마사지|호흡)(?:\s?(?:운동|동작))?$/, MUSCLE = /^(?:햄스트링|둔근|승모|광배|척추|견갑|날개뼈|갈비뼈|삼두|이두|전완|대퇴|복근|사타구니|옆구리|발바닥|힙|코어|상체|하체|전신)$/;
  // 운동 이름으로 쓸 수 있는 말인가
  L.nameOk = function (name, people) {
    var t = nameTidy(name), k = U.norm(t), ws = t.split(/[\s()\/,+·]+/).filter(Boolean), l;
    if (!(k.length >= 3 && t.length <= 30 && ws.length <= 7 && /[가-힣a-z]{2}/i.test(k)) || /\d{3}/.test(t) || /(?:니다|세요|어요|아요|해요|게요|까요|네요|거든요|는데|습니까)$/.test(k) || NOT_NAME.test(k) || NOT_EX.test(t) || UNWELL.test(t) || L.SICK_RE.test(t) || AMOUNT.test(t.replace(HOLD, '')) || k.slice(0, k.length / 2) === k.slice(k.length / 2)) return false;
    if (!/[가-힣]/.test(t) && !(t.match(/[a-z]{2,}/gi) || []).some(function (w) { return enKo(w) !== w; }) && (t.match(/[a-z]*[aeiouy][a-z]*/gi) || []).filter(function (w) { return w.length > 2; }).length < 2) return false;   // "asdf": 영어 한 낱말뿐인데 운동에 쓰는 말이 아니다
    if (ws.every(function (w) { var c = L.evNorm(w).replace(/\d+$/, ''); return !c || JUNK_WORD.test(c) || BODY_WORD.test(c) || TALK_WORD.test(c) || PLAIN_WORD.test(c) || POINTING.test(L.evNorm(w)); }) && !(CARE.test(t) && ws.some(function (w) { return BODY_WORD.test(w) || MUSCLE.test(w); }))) return false;
    // 앱에 넣어 둔 이름에 군말만 붙인 것("스쿼트 자세 교정", "벤치프레스 60")
    l = ws.filter(function (w) { return !ADDED.test(w); }); if (l.length < ws.length && l.length) { l = exExact(l.join(' ')); if (l && !l.lr) return false; }
    return !hasPerson(t, people);
  };
  // 운동을 부른 말로 볼 수 있는가(숫자를 세는 말, "이거 한 번 더"가 아니다)
  function heardOk(t, people) {
    t = nameTidy(t); var k = U.norm(t), ws = t.split(' ');
    return k.length >= 2 && t.length <= 20 && ws.length <= 4 && !/\d/.test(t) && /[가-힣a-z]{2}/i.test(k) && !NOT_NAME.test(k) && !UNWELL.test(t) && !L.SICK_RE.test(t) && !hasPerson(t, people) &&
      !ws.some(function (w) { return /^(?:이거|그거|저거|요거|이걸|그걸|저걸|이것|그것|이렇게|그렇게|이번|다음|한번|하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|스물|세트|셋트|더|다시|자|네)(?:은|는|이|가|을|를|도|만)?$/.test(w); });
  }
  L.heardOk = function (t, people) { return heardOk(t, people); };
  // sessions = 이 폰의 수업, people = 회원과 선생님의 이름 →
  //   ex  [[이름, 부위, 단위, 확정한 수업 수, 그 가운데 직접 적은 수, AI가 냈지만 바꾸거나 뺀 수, 마지막 연월, 목록에서 가장 가까운 이름]]
  //   fix [[들린 말, 맞는 이름, 그렇게 확정한 수업 수, 마지막 연월, 소리가 비슷한가(1·0), 그렇게 적은 것을 바꾸거나 뺀 수]]
  L.learnNames = function (sessions, people) { L.exList(); return unlearned(function () { return learn(sessions, people); }); };   // 이미 배운 말버릇도 다시 센다
  var nearMemo = Object.create(null);
  function learn(sessions, people) {
    var ex = {}, fix = {}, rej = [], bad = [], named = {}, nm = {}, pr = {};   // rej = 아님으로 뺀 이름, bad = 바꾸거나 뺀 [들린 말, 이름], named = 확정한 이름의 글자 → ex 의 열쇠. nm·pr = 같은 글자는 한 번만 따진다(수업이 천 건이 넘어도 서로 다른 이름은 이백 개쯤이다)
    function own(name) { var x = exExact(name) || _exByKey[SHORT[spokenKey(name)]]; return x && !x.lr ? null : x ? x.k : spokenKey(name); }   // 앱에 넣어 둔 목록에 있는 이름이나 그것을 짧게 부르는 말("브릿지")이면 null
    function nameRow(n) {
      if (nm[n]) return nm[n];
      var t = nameTidy(n), k = own(t);
      return (nm[n] = { t: t, k: k && L.nameOk(t, people) ? k : '' });
    }
    // 들린 말 h0 을 이름 n0 의 다른 이름으로 배워도 되는가. 되면 { id, h, n, near }
    function pairRow(h0, n0) {
      var id = h0 + '\n' + n0; if (pr[id] !== undefined) return pr[id];
      pr[id] = null;
      var h = nameTidy(h0), t = nameTidy(n0), hk = U.norm(h); if (!hk || !t) return null;
      var to = L.nameKey(t), x = exExact(t) || _exByKey[to], n = x ? x.n : t, hx = exExact(h) || _exByKey[SHORT[spokenKey(h)]];   // 배운 이름을 고친 것은 그 이름이 지금 목록에 있어도 센다(어느 쪽을 쓸지는 learnMix 가 정한다)
      if ((hx && !hx.lr) || L.nameKey(h) === to || !heardOk(h, people) || NOT_EX.test(h) || !(x || L.nameOk(t, people)) || !strange(h) || inside(h, n)) return null;
      var ws = n.replace(/\s*\([^)]*\)/g, '').split(' '), short = shortOf(hk, to), near = short || soundNear(h, n);
      var last = U.norm(ws[ws.length - 1]); if (ws.length > 1 && !short && hk.length <= last.length + 1 && similar(hk, last, 0.5)) return null;   // 끝말만 비슷한 것("프레시")은 여러 운동에 든다
      // 소리도 끝말도 다르면 배우지 않는다. "무거운 거", "줄넘기", "창가 쪽 기구"를 한 운동의 다른 이름으로 배우면, 그 뒤로 모든 폰이 그 말을 그 운동으로 읽는다. 선생님이 지어 부르는 이름은 그 이름으로 적으면 새 이름이 된다
      if (!near && !sameHead(h, n)) return null;
      if (!near && Object.keys(SHORT).some(function (s) { return SHORT[s] === to && to.slice(-s.length) === s && spokenKey(h).slice(-s.length) === s; })) return null;   // "디스코 브릿지": 짧게 부르는 이름(브릿지)에 말을 붙인 다른 운동이다
      return (pr[id] = { id: hk + '>' + to, h: h, n: n, near: near });
    }
    (sessions || []).filter(function (s) { return s && s.status === 'done' && !s.imp && Array.isArray(s.entries); }).sort(function (a, b) { return a.startAt - b.startAt; }).forEach(function (s) {
      var ym = U.ymd(s.startAt).replace(/-/g, '').slice(0, 6), seen = {}, pairs = {};
      s.entries.forEach(function (e) {
        if (!e || !e.name || !L.performed(e)) return;
        var r = nameRow(e.name), t = r.t, k = r.k, hand = !!e.ren || e.src === 'manual', q = (e.ai && e.ai.q) || '', said = q ? String(e.ai.said || '') : '';
        if (k && !seen[k]) {
          var o = ex[k] || (ex[k] = { c: 0, h: 0, x: 0 });
          seen[k] = 1; named[U.norm(t)] = k; o.n = t; o.c++; if (hand) o.h++; o.m = ym; o.u = e.unit || 'rep';
          if (e.part && e.part !== '기타') o.p = e.part;
        }
        // 들린 말과 이름이 다른 채 확정했다: 받아쓰기가 이 운동을 이렇게 적는다(또는 선생님이 이렇게 부른다). 고치기 전의 이름은 그 말이 정말 들렸을 때만 본다(AI가 지어 붙인 이름일 수 있다)
        [said, e.ren && q && (U.norm(q).indexOf(U.norm(e.ren)) >= 0 || (said && soundNear(e.ren, said))) ? e.ren : ''].forEach(function (h) {
          var p = h && pairRow(h, t), f; if (!p || pairs[p.id]) return;
          pairs[p.id] = 1; f = fix[p.id] || (fix[p.id] = { h: p.h, c: 0, x: 0, near: p.near }); f.c++; f.n = p.n; f.m = ym;
        });
        if (e.ren && said) bad.push([said, e.ren, ym, pairs]);
      });
      Object.keys(s.aiNo || {}).forEach(function (n) { var h = s.aiNo[n]; if (!h) return; rej.push({ n: n, m: ym, seen: seen }); if (isObj(h)) h = h.g; if (typeof h === 'string' && h) bad.push([h, n, ym, pairs]); });
    });
    // 선생님이 아님이라고 했거나 다른 이름으로 바꾼 것. 그 이름이 지금 목록에 있든 없든 센다: 있을 때만 세면, 빠진 이름은 뺀 수가 0 이 되어 다음에 셀 때 다시 들어온다
    rej.forEach(function (r) {
      var x = exExact(r.n), k = x ? (x.lr ? x.k : '') : named[r.n] || spokenKey(r.n), o = k && ex[k];
      if (!k || r.seen[k] || !(o || x)) return;
      if (!o) o = ex[k] = { c: 0, h: 0, x: 0, n: x.n, p: x.p, u: x.u };
      r.seen[k] = 1; o.x++; if (!(o.m > r.m)) o.m = r.m;
    });
    // 들린 말을 그 이름으로 읽은 것이 틀렸다. 이 폰에서 그렇게 확정한 적이 없어도 센다: 다른 선생님이 가르친 말버릇일 수 있다
    bad.forEach(function (b) {
      var p = pairRow(b[0], b[1]), f; if (!p || b[3][p.id] || !(exExact(p.n) || named[U.norm(p.n)])) return;   // 아무도 쓰지 않는 이름으로는 읽지도 않는다
      b[3][p.id] = 1; f = fix[p.id] || (fix[p.id] = { h: p.h, n: p.n, c: 0, x: 0, near: p.near }); f.x++; if (!(f.m > b[2])) f.m = b[2];
    });
    var late = function (a, b) { return a.m < b.m ? 1 : a.m > b.m ? -1 : b.c - a.c; }, room = 30;
    // 목록에서 가장 가까운 이름. 저장 서버의 AI가 "레그프래스"를 레그 프레스로 모을 때 본다. 이름 하나에 0.01초쯤(폰에서는 그 몇 배) 걸리므로 아직 함께 쓰지 않는 새 이름만, 한 번에 서른 개까지 찾고 기억해 둔다
    function nearOf(o) {
      var x = exExact(o.n), n = o.n; if (x || o.c + o.h < 2) return '';
      if (nearMemo[n] === undefined && room-- > 0) { x = L.nearNames(n, 5).filter(function (y) { return !y.lr; })[0] || L.matchExercise(n); nearMemo[n] = x && !x.lr ? x.n : ''; }
      return nearMemo[n] || '';
    }
    return {
      ex: Object.keys(ex).map(function (k) { return ex[k]; }).sort(late).slice(0, 300).map(function (o) { return [o.n, o.p || tailPart(o.n), o.u, o.c, o.h, o.x, o.m, nearOf(o)]; }),
      fix: Object.keys(fix).map(function (k) { return fix[k]; }).sort(function (a, b) { return (b.c > 0) - (a.c > 0) || late(a, b); }).slice(0, 200).map(function (f) { return [f.h, f.n, f.c, f.m, f.near ? 1 : 0, f.x]; })
    };
  }
  // 들린 말(h)이 그 운동(to)을 줄여 부르는 말과 비슷한가('푸릿지' → 브릿지 → 글루트 브릿지)
  function shortOf(h, to) { return Object.keys(SHORT).some(function (k) { return SHORT[k] === to && h.length <= k.length + 1 && similar(h, k, 0.5); }); }
  // 이만하면 쓰는 이름인가. 저장 서버(ptwList)도 센터 전체의 수를 더해 같은 셈을 한다
  L.learnOk = function (r) { return r[3] + r[4] >= 2 && r[3] >= 2 * r[5]; };
  // 한 번 들은 말은 소리가 비슷할 때만, 두 번부터는 그대로 믿는다("막대기 돌리기" → 스틱 스탠딩 골반 회전). 바꾸거나 뺀 일이 절반을 넘으면 쓰지 않는다
  L.fixOk = function (f) { return (f[2] >= 2 || (f[2] > 0 && !!f[4])) && f[2] >= 2 * (f[5] || 0); };
  // d.off = 손으로 뺀 말: 이 폰에서 배운 것이라도 쓰지 않는다
  // 이 폰에서 배운 것(own)과 센터의 것(d)을 합친다. 센터가 이름으로 쓰는 말이거나 이 폰에서 그 이름으로 확정한 일이 더 많으면(같아도), 이 폰에서 고친 일이 있어도 이름으로 남긴다. 저장 서버(ptwList)와 같은 셈이다
  L.learnMix = function (own, d) {
    return unlearned(function () {
      var ex = list(own && own.ex).filter(L.learnOk), dx = list(d && d.ex).filter(Array.isArray), n = {}, bar = {}, key = function (t) { return spokenKey(nameTidy(t)); };
      list(d && d.off).forEach(function (t) { bar[key(t)] = 1; });
      ex.forEach(function (r) { n[key(r[0])] = r[3]; }); dx.forEach(function (r) { n[key(r[0])] = Infinity; });
      return { ex: ex.concat(dx), fix: list(d && d.fix).concat(list(own && own.fix).filter(function (f) { return L.fixOk(f) && !bar[key(f[0])] && !(n[key(f[0])] >= f[2]); })), no: list(d && d.no), off: list(d && d.off) };
    });
  };
  // 배운 것을 목록에 더한다. d = { ex: [[이름, 부위, 단위]], fix: [[들린 말이나 다른 이름, 맞는 이름]], no: [쓰지 않을 이름] } 앞에 있는 것이 먼저다. 앱에 넣어 둔 목록과 같은 이름은 더하지 않는다
  L.setLearned = function (d) {
    function wipe() { _ex = _exByKey = _exHead = _numListOf = null; _numKeys = {}; forget(); return L.exList(); }
    _more = []; _fix = {}; wipe();
    var rows = [], has = {}, ex = list(d && d.ex).filter(Array.isArray), off = {}, all = {}, go = {}, no = {}, left = {};
    var fix = list(d && d.fix).filter(function (p) { return Array.isArray(p) && (heardOk(p[0]) || L.nameOk(p[0])) && !exExact(p[0]) && !_exByKey[SHORT[spokenKey(p[0])]]; });   // 앱에 넣어 둔 이름은 다른 이름으로 읽지 않는다
    // 쓰지 않기로 한 말(no)은 적힌 그대로만 뺀다: 적는 법만 다른 같은 이름(짱구 로우 · 짱구 row)이 쓰는 이름으로 남아 있으면 그 이름은 쓴다(서버도 그렇게 센다). 손으로 뺀 말(off)은 어떻게 적었든 뺀다
    list(d && d.no).forEach(function (n) { no[U.norm(n)] = 1; });
    ex.forEach(function (r) { var n = nameTidy(r[0]), k = spokenKey(n); if (L.nameOk(n)) { all[k] = 1; if (!no[U.norm(n)]) left[k] = 1; } });
    list(d && d.no).forEach(function (n) { var k = spokenKey(n); if (!left[k]) off[k] = 1; });
    list(d && d.off).forEach(function (n) { off[spokenKey(n)] = 1; });
    // 다른 이름으로 모으기로 한 말은 이름으로 두지 않는다. 모을 이름도 다른 이름으로 모았으면 그 이름까지 잇는다. 돌아서 제자리로 오면 앞의 것만 따른다(둘 다 사라지지 않게)
    function end(t) { while (go[t]) t = go[t]; return t; }
    fix.forEach(function (p) {
      var h = spokenKey(p[0]), x = exExact(p[1]) || _exByKey[SHORT[spokenKey(p[1])]], n = x ? x.k : spokenKey(p[1]), t = end(n);
      if (!go[h] && t !== h && (x || t !== n || (all[t] && !off[t]))) { go[h] = t; off[h] = 1; }
    });
    ex.forEach(function (r) {
      var n = nameTidy(r[0]), k = n && spokenKey(n);
      if (!n || rows.length >= 400 || off[k] || no[U.norm(n)] || !L.nameOk(n) || exExact(n) || _exByKey[SHORT[k]] || has[k]) return;
      has[k] = 1; rows.push([n, L.PARTS.indexOf(r[1]) >= 0 ? r[1] : '기타', /^(?:rep|sec|min)$/.test(r[2]) ? r[2] : 'rep', 3, 10]);
    });
    _more = rows; wipe();
    var f = {}; _said = [];
    fix.forEach(function (p) {
      var h = spokenKey(p[0]), x = go[h] && _exByKey[end(h)];
      if (x && !f[h]) { f[h] = x.k; _said.push([nameTidy(p[0]), x.n]); }
    });
    _fix = f; wipe();
    return rows.length;
  };
  L.learned = function () { return L.exList().filter(function (x) { return x.lr; }); };
  L.learnedFix = function () { return _said.slice(); };   // [[들린 말, 맞는 이름]]

  // 받아쓰기 엔진에 미리 알려 줄 말: 배운 이름, 가장 흔한 운동, 선생님들의 말을 듣고 더한 이름, 영어로 부르는 말과 자세·부위·도구. 흔한 말(왼쪽, 세트)은 넣지 않는다: 하지 않은 말까지 그렇게 들린다
  var STT_EXTRA = ('thoracic mobility|bird dog|dead bug|glute bridge|supine position|prone position|pelvic internal rotation|pelvic external rotation|standing pelvic rotation|hip hinge|wall running|step box|inner thigh machine|outer thigh machine|medicine ball wide squat|one leg deadlift|single leg deadlift|split squat|kettlebell swing|' +
    'lat pull down|seated row|bent over row|leg press|leg extension|leg curl|chest press|shoulder press|triceps push down|biceps curl|bench dips|half kneeling rotation|shoulder external rotation|hip internal rotation|' +
    '브릿지|내회전|외회전|내회전 운동|누워서 내회전|스플릿 스쿼트|펠빅 로테이션|펠빅 틸트|인터널 로테이션|익스터널 로테이션|수파인 포지션|프론 포지션|사이드 라잉|하프 닐링|톨 닐링|쿼드러페드|힙 힌지|힙 인터널 로테이션|아웃사이드 머신|이너타이 머신|아우터타이 머신|원 레그 데드리프트|메디볼 와이드 스쿼트|고관절 돌리기|골반 돌리기|흉추 가동성|흉추 신전|견갑 안정화|코어 브레이싱|골반 중립|척추 중립|복압|' +
    '견갑골|흉추|요추|경추|고관절|골반|둔근|중둔근|햄스트링|대퇴사두근|내전근|외전근|장요근|광배근|승모근|전거근|능형근|회전근개|삼두|이두|전완|종아리|기립근|덤벨|바벨|케틀벨|메디신볼|짐볼|보수볼|폼롤러|루프 밴드|스틱|스텝박스|케이블 머신|스미스 머신|원판|TRX|슬라이더').split('|');
  var NEW_FROM = '이너타이';   // 운동 목록에서 이 이름부터는 이 센터의 수업을 듣고 더한 것이다(exdata.js 의 끝)
  function centerRows() { var l = L.exList().filter(function (x) { return !x.lr; }), i = l.map(function (x) { return x.n; }).indexOf(NEW_FROM); return i < 0 ? [] : l.slice(i); }
  L.sttWords = function (people, max) {
    var seen = {}, out = [];
    function add(t) { t = nameTidy(String(t).replace(/\s*\([^)]*\)/g, '')); var k = t.toLowerCase(); if (t.length < 2 || t.length > 40 || seen[k] || out.length >= (max || 560) || hasPerson(t, people)) return; seen[k] = 1; out.push(t); }
    L.learned().slice(0, 250).map(function (x) { return x.n; }).concat(STT_EXTRA, centerRows().map(function (x) { return x.n; }), L.exList().slice(0, 130).map(function (x) { return x.n; })).forEach(add);
    return out;
  };
  // AI 정리에 알려 줄 이름: 이 회원이 해 온 운동, 배운 이름, 이 센터의 수업을 듣고 더한 이름. 흔한 운동의 이름은 AI가 이미 안다
  L.aiNames = function (mine, people, max) {
    var seen = {}, out = [];
    // 두 이름으로 있는 운동은 한 이름만 알려 준다(힙 브릿지 → 글루트 브릿지): 같은 운동의 기록이 두 이름으로 갈라지지 않게
    (mine || []).slice(0, 60).concat(L.learned().slice(0, 150).map(function (x) { return x.n; }), centerRows().map(function (x) { return (_exByKey[L.nameKey(x.n)] || x).n; })).forEach(function (n) {
      n = nameTidy(n); var k = L.nameKey(n); if (!n || seen[k] || out.length >= (max || 280) || hasPerson(n, people)) return; seen[k] = 1; out.push(n);
    });
    return out;
  };

  L.searchExercise = function (q, part, limit) {
    var list = L.exList(), out = [], k0 = U.norm(q), k = U.norm(koWords(q)) || k0, cho = U.isCho(k);   // 영어로 쳐도 찾는다(pelvic → 골반). 목록 이름에 든 영어(BOX 흉추 신전)는 친 그대로도 견준다
    function at(x) { var i = x.k.indexOf(k); return i >= 0 ? i : x.k.indexOf(k0); }
    limit = limit || 60;
    for (var i = 0; i < list.length && out.length < limit; i++) {
      var x = list[i];
      if (part && x.p !== part) continue;
      if (!k) { out.push(x); continue; }
      if (cho ? x.c.indexOf(k) >= 0 : at(x) >= 0) out.push(x);
    }
    if (!k || cho) return out;
    var top = exExact(q) || _exByKey[SHORT[k]];   // 친 말이 그대로 부르는 이름("푸쉬다운", "체스트")이면 그 운동을 맨 위에
    return out.sort(function (a, b) { return ((b === top) - (a === top)) || (at(a) - at(b)) || (a.k.length - b.k.length) || (a.i - b.i); });
  };

  // ---------- 한글 숫자 → 숫자 ----------
  var SINO = { '영': 0, '공': 0, '일': 1, '이': 2, '삼': 3, '사': 4, '오': 5, '육': 6, '륙': 6, '칠': 7, '팔': 8, '구': 9 };
  function sinoToNum(s) {
    var total = 0, cur = 0, ok = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (SINO[ch]) { cur = SINO[ch]; ok = true; }
      else if (ch === '십') { total += (cur || 1) * 10; cur = 0; ok = true; }
      else if (ch === '백') { total += (cur || 1) * 100; cur = 0; ok = true; }
      else return null;
    }
    return ok ? total + cur : null;
  }
  var NAT_TEN = { '열': 10, '스물': 20, '스무': 20, '서른': 30, '마흔': 40, '쉰': 50 };
  var NAT_ONE = { '하나': 1, '한': 1, '둘': 2, '두': 2, '셋': 3, '세': 3, '넷': 4, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9 };
  var UNIT_W = '킬로그램|킬로|키로|kg|파운드|lb';
  var UNIT_C = '회|개|번|세트|셋트|set';
  var UNIT_T = '초|분';
  L.koNum = function (text) {
    var t = String(text || '');
    // 고유어: 열두 개, 세 세트, 스무 번 …
    t = t.replace(new RegExp('(열|스물|스무|서른|마흔|쉰)?\\s?(하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?(?=\\s?(?:' + UNIT_C + ')(?!원))', 'g'), function (m, ten, one) {
      if (!ten && !one) return m;
      return (!ten && /^\s/.test(m) ? ' ' : '') + ((ten ? NAT_TEN[ten] : 0) + (one ? NAT_ONE[one] : 0));
    });
    // 한자어: 육십 킬로, 백이십 킬로, 삼십 초 … ('번'은 제외: "이번 세트" 오인 방지)
    t = t.replace(new RegExp('([일이삼사오육칠팔구십백]+)(?=\\s?(?:' + UNIT_W + '|회(?!원)|세트|셋트|' + UNIT_T + '))', 'g'), function (m, s) {
      var n = sinoToNum(s);
      return n == null ? m : String(n);
    });
    return t;
  };

  // ---------- 말(또는 글) → 운동 기록 ----------
  // 예: "벤치프레스 60킬로 10회 3세트 하고 랫풀다운 45키로 12개 세 세트", 종이 일지를 차례로 읽은 "버드독, 이너타이 25킬로 15개 세 세트"
  // 세 가지를 지킨다: 목록에 없는 운동도 새 운동으로 받는다(그 숫자를 앞 운동에 붙이지 않는다) · 비슷할 뿐인 다른 운동으로 바꿔 적지 않는다("크로스오버 랫 풀"은 랫풀다운이 아니다) · 숫자 없이 부른 운동도 남긴다
  // 잘못 받아쓴 이름. 근거를 견주는 규칙(SPOKEN)에는 넣지 않는다: 거기서는 오타가 "확신 낮음"의 근거다
  var MISHEARD = [
    [/익스테이션|익스텐[숀선]/g, '익스텐션'], [/(스플릿|불가리안|고블릿|프론트|점프|백)\s?스커트/g, '$1 스쿼트'], [/캐틀벨/g, '케틀벨'], [/햄머/g, '해머'], [/클램쉘/g, '클램셸'], [/버드\s?(?:도그|덕)/g, '버드독'], [/데드\s?벅/g, '데드버그'],
    [/사이드\s?밴드(?!\s?(?:워크|걷기|스텝|스쿼트))/g, '사이드 벤드'], [/로[딩테]션/g, '로테이션'], [/컨벤션(?:을|널|얼)?(?=\s?데드)/g, '컨벤셔널'], [/크로스\s?오버\s?(?:랩|렛|레드|래트|레트)\s?[풀프]/g, '크로스오버 랫 풀']
  ];
  // 한 낱말로 줄여 부른 이름. 여기 적은 말만 정식 이름으로 바꾼다(그 밖의 줄임말은 말한 그대로 남긴다)
  var VOICE_SHORT = {};
  [['벤치프레스', '벤치 벤프'], ['인클라인 벤치프레스', '인클벤치 인클벤프 인클라인벤치'], ['디클라인 벤치프레스', '디클벤치 디클라인벤치'], ['인클라인 덤벨 프레스', '인클덤벨 인클라인덤벨'], ['벤트오버 래터럴 레이즈', '벤레레 벤래래 밴레레'],
    ['프론트 레이즈', '프레레 프래래'], ['스모 데드리프트', '스모'], ['루마니안 데드리프트', '루마니안 루데'], ['컨벤셔널 데드리프트', '컨벤 컨벤셔널 컨데'], ['스티프 레그 데드리프트', '스티프'], ['트랩바 데드리프트', '트랩바'], ['해머 컬', '해머'],
    ['랫풀다운', '랫풀 렛풀'], ['불가리안 스플릿 스쿼트', '불스스 불스플'], ['고블릿 스쿼트', '고블릿'], ['핵 스쿼트', '핵'], ['티바 로우', '티바'], ['시티드 로우', '시티드'], ['펙 덱 플라이', '펙덱 팩덱'], ['힙 쓰러스트', '힙쓰'], ['레그 프레스', '레그프 레프'],
    ['레그 익스텐션', '레익'], ['레그 컬', '레컬'], ['숄더프레스', '숄프'], ['덤벨 숄더프레스', '덤숄'], ['체스트 프레스', '체프'], ['행잉 레그 레이즈', '행레']].forEach(function (x) { x[1].split(' ').forEach(function (w) { VOICE_SHORT[w] = x[0]; }); });
  // 부위나 유산소를 부른 말. "이두 5킬로 12개 삼두 10킬로 12개"는 두 운동이다
  var VOICE_PART = { '이두': '팔', '삼두': '팔', '전완': '팔', '가슴': '가슴', '어깨': '어깨', '숄더': '어깨', '승모': '어깨', '하체': '하체', '종아리': '하체', '엉덩이': '하체', '둔근': '하체', '햄스트링': '하체', '복근': '코어', '코어': '코어', '러닝': '유산소', '런닝': '유산소', '조깅': '유산소', '걷기': '유산소', '인터벌': '유산소' };
  // 세트를 설명하는 말. 이름에서 떼어 내고, 이 말만 남으면 앞 운동에 이어지는 말이다
  var SET_TALK = new RegExp('^(?:양쪽|양발|양손|양팔|왼쪽|오른쪽|왼발|오른발|왼손|오른손|좌우|각각|각|교대로|번갈아(?:가며)?|마지막|처음|첫|나머지|본|번째|[가-힣]{0,3}세트|[가-힣]{0,3}셋트|워밍업|웜업|본운동|빈봉|빈바|실패|실패지점|증량|감량|최대|무게|중량|개수|횟수|강도|' +
    '다시|더|좀|조금|살짝|많이|계속|쭉|한번|똑같이|동일하게|그대로|같은|똑같은|정도|약|바로|이번|이제|자|네|예|총|또|씩|오늘|그럼|그러면|일단|우선|먼저|천천히|가볍게|무겁게|힘들게|추가|이거|그거|저거|이것|그것|이|그|저|요|이요|짜리|완료|진행|시작|마무리|끝|들어|해|운동|회원님|회원|저희|우리|같이|함께)?' +
    '(?:에서는|에서|에는|으로|이랑|랑|에|은|는|씩|로|도|만|를|을|가|엔|마다|까지|부터|와|과)?$');
  var VOICE_SAY = /^(?:이제|바로)?(?:해|하|할|했|합|갈|가|갑|간|들|들어|들어가|들어갈|볼|보|봅|시작|진행|넘어가|넘어갈|마무리|끝내|끝)(?:겠|볼|봅|보|할|하|합|했|갈|갑|가)?(?:습)?(?:니다|시다|게요?|께요?|까요?|죠|자|고요?|어요|아요|요|거예요|겁니다)$/;   // "할게요", "갑니다", "들어 볼게요"
  var VOICE_VERB = /(?:[가-힣](?:고|며|면|데|까|다|죠|자|게)|[가-힣]*[^에]서|지만|다가|요)$/;   // 자세를 설명하는 말의 끝
  var VOICE_PREP = /^(?:무릎|어깨|가슴|팔꿈치|허리|골반|엉덩이|발|손|목|등|배|다리|팔|몸|시선|바닥|벤치|의자|박스|벽|덤벨|바벨|케이블|머신|기구|밴드|케틀벨|원판|스미스|봉|짐볼|매트|무게|중량)(?:은|는|을|를|이|가|도|만|에|에서|로|으로)?$|[가-힣](?:을|를|에서|으로|에게|한테)$/;
  var VOICE_EQ = /^(?:덤벨|바벨|케이블|머신|기구|밴드|케틀벨|원판|스미스|봉|짐볼|매트|맨몸|체중|자중)(?:으로|로)?$/, VOICE_SIDE = /^한(?:쪽|발|손|팔|다리)(?:에|씩|으로|은|는|도|마다|만)?$/;
  var EX_TAIL = /(?:로우|컬|프레스|스쿼트|런지|레이즈|풀|풀다운|푸[쉬시]다운|익스텐션|로테이션|회전|내전|외전|브[릿리]지|플랭크|벤드|플라이|킥백|[타싸]이|스트레[칭치]|크런치|데드리프트|힌지|스윙|찹|리프트|머신|홀드|워크|점프|스텝|스텝업|슬램|롤아웃|쓰러스트|덕션|싯업|푸[쉬시]업|풀업|친업|딥스|슈러그|쓰로우|캐리|버피|클린|스내치|버드독|데드버그|오버|[써서]클|롤링|사이클|러닝|터치|트위스트)$/;
  var _exWords = null, _exBare = null;
  function exIndex() {   // 목록의 이름에 쓰이는 낱말(꾸밈말 포함)과, 괄호를 뗀 이름("힙 어덕션 (케이블)" → 힙 어덕션)
    if (_exWords) return;
    _exWords = {}; _exBare = {};
    L.exList().forEach(function (x) {
      x.n.split(/[\s()+\/]+/).forEach(function (t) { if (t) _exWords[L.evNorm(t)] = 1; });
      var b = U.norm(x.n.replace(/\s*\(.*$/, '')); if (b && !_exBare[b]) _exBare[b] = x;
    });
  }
  function exWord(w) { exIndex(); return _exWords[L.evNorm(w)] === 1 || VOICE_EQ.test(w) || /^한(?:쪽|발|손|팔|다리)$/.test(w); }
  // 한 토막의 말에서 이름이 될 낱말만 남긴다 → { ws, verb: 자세를 설명하는 말이 있었다 }
  function voiceWords(part) {
    var out = [], verb = false, i, t;
    part.replace(/한\s(쪽|발|손|팔|다리)/g, '한$1').split(/[\s.!?~"'“”]+/).forEach(function (w0) {
      var w = w0.length > 2 ? w0.replace(/(?:이랑|랑|하고|했고|하면서|하다가|해서|할게요?|했어요|했습니다|합니다|입니다|이에요|예요|이고|이요|요)$/, '') : w0;
      if (w !== w0 && !(exWord(w) || EX_TAIL.test(w) || VOICE_SHORT[w] || VOICE_PART[w])) w = w0;
      if (!w || /^\d+(?:\.\d+)?$/.test(w) || SET_TALK.test(w) || VOICE_SAY.test(w)) return;
      if (w === w0 && VOICE_VERB.test(w) && !exWord(w)) { verb = true; while (out.length && VOICE_PREP.test(out[out.length - 1])) out.pop(); return; }   // "허리 펴고", "벤치에 누워서", "덤벨 들고"
      out.push(w);
    });
    while (out.length && VOICE_SIDE.test(out[out.length - 1])) out.pop();   // "런지 한쪽에 열 개씩"
    if (out.length) { i = out.length - 1; t = out[i].replace(/(?:은|는|을|를|으로|로|에서|도|만|부터|까지|씩)$/, ''); if (t.length >= 2 && !exWord(out[i])) out[i] = t; }
    return { ws: out, verb: verb };
  }
  // 낱말들 → { all: 운동들 [{ name, part, u, known }], full: 남는 낱말 없이 모두 이름이다 }
  function voiceNames(ws) {
    var name = ws.join(' '), k = U.norm(name), i, j, n, x, got = [], best = null, pre, post;
    var hit = function (x) { return { name: x.n, part: x.p, u: x.u, known: true }; }, as = function (nm, x) { return { name: nm.replace(/\s*[(\[]+$/, '').slice(0, 40), part: x ? x.p : tailPart(nm), u: x ? x.u : 'rep', known: false }; };
    if (!name) return { all: [], full: true };
    exIndex();
    if (VOICE_SHORT[k] && (x = exExact(VOICE_SHORT[k]))) return { all: [hit(x)], full: true };
    if ((x = exExact(name))) return { all: [hit(x)], full: true };
    for (i = 0; i < ws.length; i += n) {   // 쉼표 없이 이어 부른 이름들
      for (n = Math.min(6, ws.length - i), x = null; n > 0 && !(x = exExact(ws.slice(i, i + n).join(' '))); n--);
      if (!x) break;
      got.push(hit(x));
    }
    if (i >= ws.length && got.length > 1) return { all: got, full: true };
    // 뒤에 붙여 부른 말은 앞으로 옮겨 찾고("덤벨 프레스 인클라인" → 인클라인 덤벨 프레스), 그런 이름이 없으면 기구 이름만 떼고 찾는다("사이드 플랭크 매트")
    for (n = ws.length - 1; n > 0 && ws.length < 6; n--) if ((x = exExact(ws.slice(n).concat(ws.slice(0, n)).join(' ')))) return { all: [hit(x)], full: true };
    for (n = ws.length; n > 1 && (VOICE_EQ.test(ws[n - 1]) || ws[n - 1] === '위드');) if ((x = exExact(ws.slice(0, --n).join(' ')))) return { all: [hit(x)], full: true };
    if (_exBare[k]) return { all: [as(name, _exBare[k])], full: true };   // 목록에는 "힙 어덕션 (케이블)"뿐인데 "힙 어덕션"이라고만 했다: 말한 이름 그대로
    // 목록의 이름을 품은 말. 둘레의 말이 운동 이름에 쓰는 낱말이면 함께 이름으로 남기고("덤벨 해머 컬"), 아니면 그 이름만 쓴다. 여럿이면 숫자에 가까운 뒤쪽
    for (j = ws.length; j > 0 && !best; j--) for (i = Math.max(0, j - 6); i < j && !best; i++) if ((x = exExact(ws.slice(i, j).join(' '))) && x.k.length >= 2) best = { i: i, j: j, x: x };
    if (best) {
      for (pre = best.i; pre > 0 && exWord(ws[pre - 1]) && !/(?:서|에|을|를|으로|로|등|상체|전신)$/.test(ws[pre - 1]) && !VOICE_PART[ws[pre - 1]];) pre--;   // "하체 레그 프레스", "앉아서 이너타이"는 뒤의 이름만
      for (post = best.j; post < ws.length && (EX_TAIL.test(ws[post]) || (exWord(ws[post]) && !NOT_NAME.test(ws[post])));) post++;
      n = pre === best.i && post === best.j;
      return { all: [n ? hit(best.x) : as(ws.slice(pre, post).join(' '), best.x)], full: pre === 0 && post === ws.length };
    }
    x = nameOf(name);
    if (x.base) return { all: [{ name: x.name, part: x.part, u: x.u, known: false }], full: ws.length === 1 };
    if (ws.length === 1 && VOICE_PART[k]) return { all: [{ name: name, part: VOICE_PART[k], u: VOICE_PART[k] === '유산소' ? 'min' : 'rep', known: false }], full: true, weak: true };
    for (i = ws.length - 1; i > 0 && !/[가-힣](?:에서|을|를|으로)$/.test(ws[i - 1]);) i--;
    if (ws.length - i <= 5 && EX_TAIL.test(ws[ws.length - 1])) {
      name = ws.slice(i).join(' '); x = ws.length - i > 1 ? L.matchExercise(name) : null;   // 부위만 비슷한 이름에서 얻는다("오버헤드 익스텐션" → 케이블 오버헤드 익스텐션의 팔)
      return { all: [as(name, x && x.k.indexOf(U.norm(name)) >= 0 ? x : null)], full: i === 0, weak: true };
    }
    return { all: [], full: false };
  }
  function isW(s) { return /킬로|키로|kg|파운드|lb/.test(s.u); }
  L.parseVoice = function (text) {
    var t = String(text == null ? '' : text).replace(/(?:첫|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+)\s?번째/g, ' 번째');   // "두 번째 세트"의 두 번은 횟수가 아니다
    t = heardAs(t); MISHEARD.forEach(function (m) { t = t.replace(m[0], m[1]); });
    t = koWords(t.replace(/\bexercises?\b/gi, '엑서사이즈').replace(/\bposition\b/gi, '포지션'));   // 영어로 부른 이름. 단위(kg·lb·set)는 바꾸는 말에 없다. exercise·position 은 지우지 않고 한글로 둔다: 붙여 부른 말이 새 운동이라는 표시다(EX_WORD)
    t = L.koNum(t).replace(/\d+\s?(?:초|분)\s?(?:정도|간|만|씩)?\s?(?:휴식|쉬|쉰|쉴|쉽)[가-힣]*/g, ' ');
    // "60에 10개" 처럼 단위 없이 말한 무게
    t = t.replace(/(\d+(?:\.\d+)?)\s?에\s?(?=\d+\s?(?:회|개|번))/g, '$1kg ');
    var re = new RegExp('(\\d+(?:\\.\\d+)?)\\s?(' + UNIT_W + '|' + UNIT_C + '|' + UNIT_T + ')', 'gi');
    var clauses = [], cur = null, pend = [], last = 0, m;
    function start(g, raw) {
      if (cur && U.norm(cur.name) === U.norm(g.name)) return;
      cur = { name: g.name, part: g.part, u: g.u, known: g.known, raw: String(raw).trim(), specs: pend, bw: false }; pend = []; clauses.push(cur);
    }
    // 숫자와 숫자 사이의 말을 토막(쉼표·문장·이어 주는 말)으로 나눠 새 운동을 찾는다. num = 이 말 뒤에 숫자가 온다
    function between(s, num) {
      var parts = s.split(/[,;\n]+|·(?=\s*[가-힣])(?![^()]*\))|[.!?](?=\s|$)|(?:^|\s)(?:하고|그리고|and|이어서|다음(?:에는|에|은|으로)?|그\s?다음(?:에는|에|은|으로)?|그\s?담에)(?=\s|$)/), bw = /맨몸|체중으로|자중/.test(s), hint = null;
      parts.forEach(function (p, i) {
        var near = num && i === parts.length - 1, whole = exExact(p.trim()), bare = p.replace(/(?:맨몸|체중|자중)으로|(?:맨몸|체중|자중)(?!\s?[가-힣])/g, ' '), v = whole ? { ws: [whole.n], verb: false } : voiceWords(bare), ws = v.ws, g = voiceNames(ws);
        if (!g.all.length || (g.weak && !near && i === 0 && cur)) {   // 쉼표나 줄로 떼어 적은 짧은 말, 맨 처음에 부른 말은 모르는 이름이라도 운동이다
          if (!(near && ws.length && ws.length <= 5 && !v.verb && (!cur || (i > 0 && /[,;\n]/.test(s))) && !ws.every(function (w) { w = L.evNorm(w); return NOT_NAME.test(w) && !EX_WORD.test(w); }))) return;
          g = { all: [{ name: ws.join(' ').slice(0, 40), part: '기타', u: 'rep', known: false }], full: true };
        }
        // "하이 로우 느낌으로 당겨 주세요. 20킬로 15개": 설명하는 말에 나온 이름은 바로 뒤에 숫자가 올 때만 운동이다
        if (!near && !(g.full || !v.verb)) { hint = g.all[g.all.length - 1]; hint.raw = p; return; }
        g.all.forEach(function (x) { start(x, p); }); hint = null;
      });
      if (hint && num) start(hint, hint.raw);
      if (bw && cur) cur.bw = true;
    }
    while ((m = re.exec(t))) {
      var spec = { v: parseFloat(m[1]), u: m[2].toLowerCase() }, was = cur;
      between(t.slice(last, m.index), true);
      // "10회 3세트 20킬로 런지 10회": 이름 바로 앞에서 말한 무게는 뒤 운동의 것이다
      if (was && cur !== was && was.specs.length > 1 && !/[,.;\n]/.test(t.slice(last, m.index)) && isW(was.specs[was.specs.length - 1]) && !isW(was.specs[was.specs.length - 2])) cur.specs.unshift(was.specs.pop());
      (cur ? cur.specs : pend).push(spec);
      last = re.lastIndex;
    }
    between(t.slice(last), false);
    var out = [];
    clauses.forEach(function (c) {
      var groups = [], gcur = null;
      function flush() { if (gcur && (gcur.r != null || gcur.w != null || gcur.t != null)) groups.push(gcur); gcur = null; }
      c.specs.forEach(function (s) {
        if (!gcur) gcur = { w: null, r: null, t: null, tu: null, n: null };
        if (isW(s)) {
          if (gcur.w != null && (gcur.r != null || gcur.t != null)) { flush(); gcur = { w: null, r: null, t: null, tu: null, n: null }; }
          gcur.w = /파운드|lb/.test(s.u) ? Math.round(s.v * 0.4536 * 10) / 10 : s.v;
        } else if (/세트|셋트|set/.test(s.u)) { gcur.n = Math.min(20, Math.max(1, Math.round(s.v))); }
        else if (/회|개|번/.test(s.u)) {
          if (gcur.r != null) { flush(); gcur = { w: null, r: null, t: null, tu: null, n: null }; }
          gcur.r = Math.round(s.v);
        } else if (/초|분/.test(s.u)) { gcur.t = s.v; gcur.tu = s.u === '분' ? 'min' : 'sec'; }
      });
      flush();
      var unit = !groups.length ? c.u : groups[0].t != null ? groups[0].tu : 'rep';
      var sets = [], lastW = null;
      groups.forEach(function (gp) {
        // 무게를 다시 말하지 않은 세트는 앞 세트 무게를 잇는다
        if (gp.w == null && gp.t == null) gp.w = lastW; else if (gp.w != null) lastW = gp.w;
        var n = gp.n || 1;
        for (var i = 0; i < n; i++) sets.push({ w: c.bw ? null : gp.w, r: gp.t != null ? gp.t : gp.r, done: true });
      });
      out.push({ name: c.name, part: c.part, unit: unit, sets: sets, known: c.known, raw: c.raw });
    });
    return out;
  };

  // ---------- 세트 요약 ----------
  L.unitLabel = function (u) { return u === 'sec' ? '초' : u === 'min' ? '분' : '회'; };
  L.setText = function (s, unit) {
    var a = [];
    if (s.w != null && s.w !== '') a.push(U.fnum(s.w) + 'kg');
    if (s.r != null && s.r !== '') a.push(U.fnum(s.r) + L.unitLabel(unit));
    return a.join(' × ');
  };
  // "60kg × 10회 × 3세트" 또는 "60kg×10, 65kg×8, 70kg×6"
  L.setsSummary = function (entry, onlyDone) {
    var sets = (entry.sets || []).filter(function (s) { return (s.w != null && s.w !== '') || (s.r != null && s.r !== ''); });
    if (onlyDone) sets = sets.filter(function (s) { return s.done; });
    if (!sets.length) return '';
    var texts = sets.map(function (s) { return L.setText(s, entry.unit); });
    var same = texts.every(function (x) { return x === texts[0]; });
    if (same) return texts[0] + (sets.length > 1 ? ' × ' + sets.length + '세트' : ' × 1세트');
    return texts.join(', ');
  };
  L.filledSets = function (entry) {
    return (entry.sets || []).filter(function (s) { return (s.w != null && s.w !== '') || (s.r != null && s.r !== ''); });
  };
  L.sessionVolume = function (session) {
    var v = 0;
    (session.entries || []).forEach(function (e) {
      if (!e || e.need) return;   // 확인 전인 AI 제안은 세지 않는다
      if (e.unit && e.unit !== 'rep') return;
      (e.sets || []).forEach(function (s) { if (s.done && s.w && s.r) v += Number(s.w) * Number(s.r); });
    });
    return Math.round(v);
  };

  // ---------- 횟수(원장) ----------
  // 줄의 종류: add 등록(결제) · use 수업 차감 · prior 이 앱을 쓰기 전에 진행한 수업 · adj 남은 횟수만 정정(2.2.0 까지)
  //   · fix 횟수 고치기(2.2.1 부터). to = 그때 적은 맞는 수 { t 전체, u 진행, r 남은 }, was = 그 앞의 수 · undo 고친 수에 들어 있던 수업의 차감을 나중에 취소한 것
  L.lastFix = function (ledger) {
    return (ledger || []).reduce(function (f, l) { return l && l.type === 'fix' && l.to && (!f || l.at > f.at || (l.at === f.at && String(l.id) > String(f.id))) ? l : f; }, null);
  };
  // 횟수를 고칠 때 적은 수는 그때의 맞는 수이므로, 그 뒤에 생긴 줄만 더한다: 고친 뒤 이 앱이 적은 줄(fx, 승인을 기다리는 사이에 적은 줄은 cq), 시각이 더 나중인 줄(그때 이미 있던 줄 k 는 빼고), 빼고 적으라고 알린 수업(w)의 차감.
  // 나머지 줄은 적은 수에 이미 들어 있다. 그래서 다른 폰의 자료를 합쳐 앞의 수업이 더 들어와도, 두 폰에서 저마다 고쳤어도 고친 수가 부풀지 않는다
  L.afterFix = function (f, l) {
    if (l.sessionId && (f.w || []).indexOf(l.sessionId) >= 0) return l.type !== 'undo';
    return l.fx === f.id || l.cq === f.id || (l.at > f.at && (f.k || []).indexOf(l.id) < 0);
  };
  // 고친 수에 들어 있던 수업의 차감 줄(l)을 지울 때 함께 남길 줄. 들어 있지 않던 수업이면 null(차감 줄을 지우는 것으로 충분하다)
  L.undoRow = function (ledger, l, at) {
    var f = l.type === 'use' && l.sessionId ? L.lastFix(ledger) : null;
    return f && !L.afterFix(f, l) ? { id: 'un_' + l.sessionId + '_' + f.id, memberId: l.memberId, type: 'undo', qty: 0, note: U.mdw(l.at) + ' 수업', at: at, sessionId: l.sessionId, fx: f.id } : null;
  };
  function packRaw(ledger) {
    var f = L.lastFix(ledger), o = { total: f ? f.to.t : 0, remain: f ? f.to.r : 0, used: f ? f.to.u : 0, uses: 0 }, inn = {}, un = {};
    (ledger || []).forEach(function (l) {
      if (!l || l.type === 'fix') return;
      var q = Number(l.qty) || 0, late = !f || L.afterFix(f, l);
      if (l.type === 'use') { o.uses += 1; if (!late) inn[l.sessionId] = 1; }
      if (!late) return;
      if (l.type === 'undo') { if (f) un[l.sessionId] = 1; return; }
      o.remain += q;
      if (l.type === 'add') o.total += q;
      if (l.type === 'use') o.used += 1;
      if (l.type === 'prior') o.used += Math.abs(q);   // 이 앱을 쓰기 전에 이미 진행한 수업(기존 회원 옮겨 오기)
    });
    Object.keys(un).forEach(function (id) { if (!inn[id]) { o.used -= 1; o.remain += 1; } });   // 그 차감 줄이 다른 폰의 자료로 되돌아와 있으면 취소한 것이 아니다
    if (o.used < o.uses) { o.remain -= o.uses - o.used; o.used = o.uses; }   // 진행한 회차는 이 앱에서 차감한 수업 수보다 작을 수 없다
    return o;
  }
  L.packInfo = function (ledger) { var o = packRaw(ledger); return { total: o.total, remain: o.remain, used: o.used }; };
  // 전체 등록 횟수를 total, 진행한 회차를 used 로 고치는 줄의 내용(at = 고친 때, wait = 빼고 적으라고 알린 수업들). 남은 횟수는 언제나 전체 - 진행이 된다(예전의 '정정'은 전체나 진행에 들어간다: L.countNow).
  // qty 는 fix 를 모르는 앞 버전(2.2.0)을 위한 것이다: 그 버전은 모든 줄의 qty 를 더해 남은 횟수로 보인다
  L.countFix = function (ledger, total, used, at, wait) {
    var rows = (ledger || []).filter(Boolean), p = packRaw(rows), sum = rows.reduce(function (n, l) { return n + (Number(l.qty) || 0); }, 0);
    return { type: 'fix', at: at, qty: total - used - sum, was: { t: p.total, u: p.used, r: p.remain }, to: { t: total, u: used, r: total - used }, w: wait || [], k: rows.filter(function (l) { return l.at > at; }).map(function (l) { return l.id; }) };
  };
  // 고치는 칸에 먼저 보일 값. '정정'으로 남은 횟수만 바꾼 회원은 더한 만큼을 전체에, 뺀 만큼을 진행에 넣어 보인다: 그대로 저장해도 남은 횟수가 달라지지 않는다.
  // uses = 이 앱에서 차감한 수업 수(진행은 그보다 작을 수 없다), adj = 정정한 만큼
  L.countNow = function (ledger) {
    var o = packRaw(ledger), adj = o.used + o.remain - o.total;
    return { total: o.total + Math.max(0, adj), used: o.used + Math.max(0, -adj), uses: o.uses, adj: adj };
  };
  // 적을 수 없는 값이면 그 이유, 아니면 ''
  L.countBad = function (ledger, total, used) {
    var c = L.countNow(ledger), p = L.packInfo(ledger), whole = function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0 && n <= 2000; };
    if (!whole(total) || !whole(used)) return '횟수를 숫자로 적으세요.';
    if (!total && (p.total || c.total)) return '전체 등록 횟수를 적으세요.';
    if (used < c.uses) return '이 앱에서 차감한 수업이 ' + c.uses + '회라서 진행한 회차를 그보다 작게 적을 수 없습니다. 잘못 차감한 수업은 그 수업을 열고 “확인 취소(차감 되돌리기)”를 누르세요.';
    return '';
  };
  // 등록한 것보다 더 진행했다고 적었을 때 알릴 말, 아니면 ''. 재등록을 빠뜨렸거나 두 칸을 바꿔 적은 때가 많아 한 번 더 묻지만, 재등록 전에 더 진행한 회원도 있으므로 막지는 않는다. crm = 전체 횟수를 CRM 에서 가져오는 회원
  L.countOver = function (total, used, crm) {
    return !(total && used > total) ? '' : '진행한 회차가 ' + (crm ? 'CRM의 ' : '') + '전체 등록 횟수(' + total + '회)보다 ' + (used - total) + '회 많습니다. ' +
      (crm ? 'CRM의 등록 횟수를 먼저 확인하세요.' : '재등록한 횟수가 있으면 전체에 더해 적으세요.');
  };

  // 회원이 들어 있는 곳: 'on' 유효회원 · 'done' 만료회원(등록한 횟수를 모두 진행했거나, 트레이너가 옮겨 둠: m.out = 옮긴 때) · 'ib' 인바디 측정으로 저절로 등록되고 아직 수업도 횟수도 없는 사람.
  // 적어 두지 않고 볼 때마다 횟수에서 정한다: 등록을 추가하거나 차감을 취소하면 저절로 유효회원이 된다. 횟수를 적지 않은 회원은 끝났는지 알 수 없으므로 유효회원이다
  L.dirOf = function (m, ledger, lessons) {
    if (m.out) return 'done';
    if (m.src === 'inbody' && !lessons && !ledger.length) return 'ib';
    var p = L.packInfo(ledger); return p.total > 0 && p.remain <= 0 ? 'done' : 'on';
  };

  // ---------- 다음 수업 계획의 근거 자료 ----------
  // 수업 목록에서 부위별 완료 세트 수. {하체: 9, 코어: 3}
  L.partSetCounts = function (sessions) {
    var o = {};
    (sessions || []).forEach(function (s) {
      ((s && s.entries) || []).forEach(function (e) {
        if (!e || e.need) return;
        var n = L.filledSets(e).filter(function (x) { return x.done; }).length;
        if (!n) return;
        var p = e.part || '기타'; o[p] = (o[p] || 0) + n;
      });
    });
    return o;
  };
  // 오늘 수업을 뺀 최근 확정·검토 수업 n개(새것부터)의 날짜와 부위별 세트 수
  L.recentParts = function (sessions, exceptSid, n) {
    return (sessions || []).filter(function (s) { return s && s.id !== exceptSid && s.status !== 'live' && !s.imp; })
      .sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, n || 4)
      .map(function (s) { return { date: U.ymd(s.startAt), parts: L.partSetCounts([s]) }; })
      .filter(function (x) { return Object.keys(x.parts).length; });
  };
  // 이 회원이 이 앱에서 완료한 적 있는 운동 이름(최근 것부터, 중복 없이). 무게·횟수 없이 한 것으로 확인한 운동(did)도 넣는다
  L.knownExercises = function (sessions, max) {
    var seen = {}, out = [];
    (sessions || []).slice().sort(function (a, b) { return b.startAt - a.startAt; }).forEach(function (s) {
      ((s && s.entries) || []).forEach(function (e) {
        if (!e || !e.name || !L.performed(e)) return;
        var k = U.norm(e.name); if (seen[k]) return; seen[k] = 1; out.push(e.name);
      });
    });
    return out.slice(0, max || 40);
  };

  // ---------- 다음 수업 계획(규칙) ----------
  // 오늘 실제로 한 운동(L.performed)만으로 만든다. 전 세트 완료면 소폭 증량, 아니면 그대로.
  // 하지 않은 운동은 다음 계획으로 넘기지 않는다(2.2.0 까지는 "지난 수업에서 하지 못함 → 다시 계획"으로 한 번 넘겼다. 그 표시가 carry 다).
  L.nextPlanFromSession = function (session) {
    var items = [];
    ((session && session.entries) || []).forEach(function (e) {
      if (!e || !e.name || !L.performed(e)) return;
      var sets = L.filledSets(e);
      var ws = sets.map(function (s) { return s.w == null || s.w === '' ? null : Number(s.w); }).filter(function (x) { return x != null; });
      var rs = sets.map(function (s) { return s.r == null || s.r === '' ? null : Number(s.r); }).filter(function (x) { return x != null; });
      var w = ws.length ? Math.max.apply(null, ws) : null;
      var r = rs.length ? rs[rs.length - 1] : null;
      var count = sets.length || Math.min(12, Math.max(1, (e.sets || []).length || 1));
      var note = '지난번과 동일';
      if (!sets.length) note = '지난번 무게·횟수 기록 없음';
      else {
        var allDone = sets.every(function (s) { return s.done; });
        if (e.unit === 'rep' || !e.unit) {
          if (allDone && w != null) { var inc = e.part === '하체' ? 5 : 2.5; if (w < 20) inc = Math.min(inc, 2); w = Math.round((w + inc) * 10) / 10; note = '지난번 전 세트 완료 → +' + inc + 'kg'; }
          else if (allDone && w == null && r != null) { r = r + 2; note = '지난번 전 세트 완료 → +2회'; }
          else if (!allDone) note = '지난번 일부 미완료 → 같은 무게';
        } else if (allDone && r != null) {
          if (e.unit === 'sec') { r = r + 5; note = '지난번 완료 → +5초'; }
        }
      }
      items.push({ name: e.name, part: e.part || '기타', unit: e.unit || 'rep', sets: count, reps: r, w: w, note: note });
    });
    return { focus: '', items: items, by: 'rule' };
  };
  // AI 가 만든 다음 계획에서 횟수(시간 운동은 초·분) 칸이 비어 오면, 오늘 기록 기준 규칙 초안의 같은 운동 값으로 채운다.
  // 규칙 초안에 없는 운동은 지어내지 않고 빈 칸으로 둔다.
  L.fillPlanGaps = function (plan, rule) {
    if (!plan || !Array.isArray(plan.items)) return plan;
    var by = {};
    ((rule && rule.items) || []).forEach(function (it) { if (it && it.name) by[U.norm(it.name)] = it; });
    plan.items.forEach(function (it) {
      if (!it || it.reps != null) return;
      var r = by[U.norm(it.name)];
      if (r && r.reps != null) { it.reps = r.reps; it.unit = r.unit || it.unit; }
    });
    return plan;
  };
  L.planItemText = function (it) {
    var a = [];
    if (it.w != null && it.w !== '') a.push(U.fnum(it.w) + 'kg');
    if (it.reps != null && it.reps !== '') a.push(U.fnum(it.reps) + L.unitLabel(it.unit));
    if (it.sets) a.push(it.sets + '세트');
    return a.join(' × ');
  };
  // 회원에게 저장된 계획 가운데 보여 줄 것 → { focus, items } 또는 null. 2.2.0 까지가 넘겨 둔 "하지 못한 운동"(carry)은 보이지 않는다
  L.planShow = function (plan) {
    var it = ((plan && plan.items) || []).filter(function (x) { return x && x.name && !x.carry; }), f = String((plan && plan.focus) || '').trim();
    return it.length || f ? { focus: f, items: it } : null;
  };
  // 계획의 한 줄 → 손으로 넣은 운동과 같은 줄(완료 표시 없음). 계획은 참고일 뿐이라 트레이너가 “넣기”를 눌렀을 때만 일지에 들어간다
  L.planRow = function (it) {
    var n = Math.min(12, Math.max(1, parseInt(it.sets, 10) || 1)), sets = [];
    for (var i = 0; i < n; i++) sets.push({ w: it.w == null || it.w === '' ? null : Number(it.w), r: it.reps == null || it.reps === '' ? null : Number(it.reps), done: false });
    return { id: U.uid('e'), name: it.name, part: it.part || '기타', unit: it.unit || 'rep', sets: sets, note: '', src: 'manual' };
  };

  // ---------- AI 응답 해석 ----------
  // AI 가 돌려준 글에서 JSON 하나를 꺼낸다. 모델이 형식을 조금 어겨도(코드블록 표시, 끝의 쉼표, 따옴표 안 줄바꿈,
  // "60kg" 같은 숫자 표기, 글자 수 한도에 걸려 끝이 잘린 응답) 읽을 수 있는 만큼 살린다.
  function jsonStart(t) {
    var a = t.indexOf('{');
    if (a < 0) throw new Error('AI 응답에서 일지 내용을 찾지 못했습니다');
    return t.slice(a);
  }
  // 따옴표 밖의 낱말(숫자·true·false·null 이 아닌 것)을 숫자 또는 null 로 바꾼다
  function bare(tok) {
    if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(tok) || tok === 'true' || tok === 'false' || tok === 'null') return tok;
    var n = parseFloat(tok.replace(/,/g, ''));
    return isFinite(n) ? String(n) : 'null';
  }
  L.repairJson = function (src) {
    var out = '', st = [], inStr = false, esc = false, cuts = [], i, c, n = src.length;
    function nextSig(j) { while (j < n && /\s/.test(src[j])) j++; return j < n ? src[j] : ''; }
    for (i = 0; i < n; i++) {
      c = src[i];
      if (inStr) {
        if (esc) { out += c; esc = false; continue; }
        if (c === '\\') { out += c; esc = true; continue; }
        if (c === '"') {
          // 문자열 안에 그대로 들어간 큰따옴표: 뒤에 구분 기호가 오지 않으면 글자로 본다
          var nx = nextSig(i + 1);
          if (nx === '' || nx === ',' || nx === ':' || nx === '}' || nx === ']') { out += c; inStr = false; }
          else out += '\\"';
          continue;
        }
        if (c === '\n') { out += '\\n'; continue; }
        if (c === '\r') continue;
        if (c === '\t') { out += ' '; continue; }
        if (c < ' ') continue;
        out += c; continue;
      }
      if (c === '"' || c === '\u201c' || c === '\u201d') { out += '"'; inStr = true; continue; }
      if (c === '{' || c === '[') { st.push(c === '{' ? '}' : ']'); out += c; continue; }
      if (c === '}' || c === ']') {
        out = out.replace(/[\s,]+$/, '');
        if (st.length && st[st.length - 1] === c) { st.pop(); out += c; }
        if (!st.length) break;
        continue;
      }
      if (c === ',') { out = out.replace(/\s+$/, ''); if (/[,\[{]$/.test(out)) continue; cuts.push({ at: out.length, st: st.slice() }); out += c; continue; }
      if (/\s/.test(c) || c === ':') { out += c; continue; }
      // 따옴표 없는 낱말
      var j = i; while (j < n && !/[,\}\]\n:]/.test(src[j])) j++;
      var tok = src.slice(i, j).trim();
      if (src[j] === ':') { out += JSON.stringify(tok); }   // 따옴표 없는 이름
      else out += bare(tok);
      i = j - 1;
    }
    function close(s, stack, open) {
      if (open) s += '"';
      s = s.replace(/[\s,]+$/, '');
      // 객체 안에서 값 없이 끝난 이름("name" 또는 "name":)은 버린다
      if (stack.length && stack[stack.length - 1] === '}') s = s.replace(/([\{,])\s*"(?:[^"\\]|\\.)*"\s*:?\s*$/, function (m, p1) { return p1 === '{' ? '{' : ''; });
      else s = s.replace(/:\s*$/, '');
      s = s.replace(/[\s,]+$/, '');
      for (var k = stack.length - 1; k >= 0; k--) s += stack[k];
      return s;
    }
    var tries = [close(out, st, inStr)];
    for (var k = cuts.length - 1; k >= 0 && tries.length < 40; k--) tries.push(close(out.slice(0, cuts[k].at), cuts[k].st, false));
    for (var t = 0; t < tries.length; t++) { try { return JSON.parse(tries[t]); } catch (e) { } }
    throw new Error('AI 응답 형식이 깨져 읽지 못했습니다');
  };
  L.parseAiJson = function (text) {
    var t = String(text || '').replace(/```(?:json)?/gi, '').trim();
    t = jsonStart(t);
    var b = t.lastIndexOf('}');
    if (b > 0) { try { var o = JSON.parse(t.slice(0, b + 1)); if (o && typeof o === 'object') return o; } catch (e) { } }
    var r = L.repairJson(t);
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('AI 응답 형식이 깨져 읽지 못했습니다');
    return r;
  };
  function strList(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
    if (typeof v === 'string') return U.lines(v);
    return [];
  }
  function numOrNull(v) { var n = U.num(v); return n == null ? null : n; }
  // AI 가 만든 다음 수업 계획을 앱 형식으로 정돈
  function normPlan(np) {
    np = np && typeof np === 'object' && !Array.isArray(np) ? np : {};
    var items = (Array.isArray(np.items) ? np.items : []).map(function (it) {
      if (!it || !it.name) return null;
      var m = L.matchExercise(String(it.name));
      var unit = /sec|초/.test(it.unit || '') ? 'sec' : /min|분/.test(it.unit || '') ? 'min' : (m ? m.u : 'rep');
      return { name: String(it.name).trim(), part: (m && m.p) || '기타', unit: unit, sets: Math.min(12, Math.max(1, parseInt(it.sets, 10) || 3)), reps: numOrNull(it.reps), w: numOrNull(it.weight != null ? it.weight : it.w), note: String(it.note || '').trim() };
    }).filter(Boolean);
    return { focus: String(np.focus || '').trim(), items: items, by: 'ai' };
  }
  // AI 초안을 앱 형식으로 정돈(형식이 어긋나도 버틸 수 있게). 1.x 형식 — 옛 호출과 시험이 쓴다.
  L.normalizeAi = function (o) {
    o = o || {};
    var exs = (Array.isArray(o.exercises) ? o.exercises : []).map(function (e) {
      if (!e || !e.name) return null;
      var m = L.matchExercise(String(e.name));
      var unit = /sec|초/.test(e.unit || '') ? 'sec' : /min|분/.test(e.unit || '') ? 'min' : (m ? m.u : 'rep');
      var sets = (Array.isArray(e.sets) ? e.sets : []).map(function (s) {
        return { w: numOrNull(s && s.w), r: numOrNull(s && (s.r != null ? s.r : s.reps)), done: true };
      }).filter(function (s) { return s.w != null || s.r != null; });
      return { id: U.uid('e'), name: String(e.name).trim(), part: (m && m.p) || (L.PARTS.indexOf(e.part) >= 0 ? e.part : '기타'), unit: unit, sets: sets, note: String(e.note || '').trim(), src: 'ai' };
    }).filter(Boolean);
    return {
      exercises: exs,
      coaching: strList(o.coaching).join('\n'),
      cond: String(o.condition || '').trim(),
      homework: strList(o.homework).join('\n'),
      summary: String(o.member_summary || '').trim(),
      tnote: String(o.trainer_note || '').trim(),
      next: normPlan(o.next_plan),
      uncertain: strList(o.uncertain)
    };
  };

  // ---------- 받아쓴 글 다듬기 ----------
  // 받아쓰기 서버에 보내는 안내말은 이것 하나뿐이다. 운동 이름을 넣지 않는다:
  // 받아쓰기 모델은 조용하거나 시끄러운 구간에서 안내말을 그대로 되뱉는데, 예전에는 그 안내말이 운동 이름 목록이어서
  // 하지 않은 운동(랫풀다운 등)이 받아쓴 글에 들어갔다. (옛 서버는 이 머리말이 비면 다른 앱의 용어 사전을 대신 쓰므로 비우지 않는다.)
  L.STT_NEUTRAL = '안녕하세요. 오늘 수업 시작하겠습니다.';
  // 1.x 가 보내던 안내말의 낱말들. 받아쓴 글에 이 낱말들만 줄줄이 나오면 사람이 한 말이 아니라 안내말이 되돌아온 것이다.
  var OLD_HINT = ['퍼스널 트레이닝 수업', '스쿼트', '데드리프트', '벤치프레스', '랫풀다운', '레그프레스', '런지', '숄더프레스', '시티드 로우', '힙 쓰러스트', '플랭크',
    '킬로', '세트', '회', '반복', '호흡', '복압', '견갑', '고관절', '햄스트링', '대퇴사두', '둔근', '광배근', '코어', '가동범위', '인바디'];
  var _hint = null, _hintRun = null, _neutralRe = null;
  function hintSet() {
    if (!_hint) { _hint = {}; OLD_HINT.forEach(function (t) { _hint[L.evNorm(t)] = 1; }); }
    return _hint;
  }
  // 근거 대조용 정규화: 한글·영문·숫자만 남긴다(띄어쓰기·문장부호·대소문자 차이를 없앤다)
  var evMemo = Object.create(null), evCount = 0;   // 짧은 글의 답은 적어 둔다: 운동 목록의 이름 천여 개를 낱말마다 다시 묻는다
  L.evNorm = function (s) {
    var t = String(s == null ? '' : s), o = t.length < 25 ? evMemo[t] : undefined;
    if (o !== undefined) return o;
    o = t; try { o = o.normalize('NFC'); } catch (e) { }
    o = o.toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/g, '');
    if (t.length < 25) { if (++evCount > 20000) { evMemo = Object.create(null); evCount = 1; } evMemo[t] = o; }
    return o;
  };
  // 무음·음악 구간에서 받아쓰기 모델이 지어내는 문장(영상 자막·방송 끝인사 따위).
  // 규칙: 문장 하나 전체가 이 말일 때만 그 문장을 지운다. 다른 말이 섞인 문장은 건드리지 않는다
  // (1.x 는 "다음 시간에 만나서 상체 위주로 …", "알림 설정 해두시고 … 레그프레스 40킬로 12개"까지 지웠다).
  // 비교는 모두 L.evNorm 을 거친 글(띄어쓰기·문장부호 없음)로 한다.
  var STOCK_THANKS = '감사합니다|고맙습니다|감사드립니다';
  var STOCK = [
    '(?:여러분|오늘도|지금까지|끝까지|영상을?|항상|늘)*(?:시청해?(?:주셔서|주신여러분|주신분들)?|끝까지봐주셔서|영상봐주셔서|봐주셔서)(?:정말|대단히|너무|진심으로)*(?:감사합니다|감사드립니다|고맙습니다|감사해요|고마워요|감사)',
    '(?:그럼|그러면|우리|저희는?)*다음영상(?:에서|에|으로)?(?:또|다시)?(?:만나요|만나겠습니다|만납시다|만나도록하겠습니다|만나뵙겠습니다|뵙겠습니다|뵙도록하겠습니다|뵐게요|봬요|봐요|찾아뵙겠습니다|찾아뵐게요|돌아오겠습니다)',
    '(?:이영상은)?유료광고(?:를|가)?(?:포함하고있습니다|포함되어있습니다|포함한영상입니다|포함)',
    '한글자막[0-9a-z가-힣]{0,24}', '자막(?:제공|제작|정보|협찬)[0-9a-z가-힣]{0,20}', '(?:번역|자막)(?:by)[0-9a-z가-힣]{0,20}',
    '(?:mbc|kbs|sbs|jtbc|ytn|mbn|tv조선|채널a|연합)뉴스(?:tv)?[0-9a-z가-힣]{0,14}', '[0-9a-z가-힣]{0,14}뉴스[0-9a-z가-힣]{0,8}(?:기자|앵커)?(?:입니다|이었습니다|였습니다)',
    '이시각세계(?:였습니다|입니다)', '날씨였습니다', '기상캐스터[가-힣]{2,4}(?:입니다|이었습니다|였습니다)?',
    '[0-9a-z가-힣]{0,20}(?:기자|앵커|특파원)(?:입니다|이었습니다|였습니다)',
    'thank(?:s|you)(?:somuch|verymuch)?forwatching', 'subtitlesby[0-9a-z가-힣]{0,30}', '광고문의[0-9a-z가-힣]{0,20}'
  ];
  // 실제 수업에서도 할 수 있는 짧은 말. 말차례 하나가 통째로 이 말뿐일 때만 지운다(무음을 "감사합니다."로 받아쓰는 일이 가장 잦다).
  var STOCK_SOFT = ['다음시간에(?:또)?(?:만나요|만나겠습니다|만납시다|뵙겠습니다|뵐게요|봬요|봐요)', '안녕하세요', '오늘수업시작하겠습니다', '끝', '네', '예', 'thankyou', '자막'];
  var _stockSent = null, _stockTurn = null;
  // "구독과 좋아요, 알림 설정 부탁드립니다" — 이 낱말들로만 된 문장이고 구독이 들어 있거나, 좋아요·알림 설정이 함께 나올 때만
  var SUBS = /^(?:구독|좋아요|알림설정|알림|버튼|채널|댓글|영상|공유|한번|한번씩|꼭|꾹|꾹꾹|많이|많은|까지|모두|도|과|와|을|를|은|는|부탁|부탁드립니다|부탁드려요|부탁드릴게요|부탁합니다|눌러|눌러주세요|눌러주시고|눌러주시면|해주세요|해주시면|해주시고|잊지|마시고|마세요|말아주세요|감사합니다|감사하겠습니다|큰|힘이|됩니다|여러분|의)+$/;
  // 수업 내용이 든 문장인가(숫자+단위 또는 목록의 운동 이름). 이런 문장은 어떤 경우에도 지우지 않는다
  function gymish(t) { return /\d\s*(?:킬로|키로|kg|개|회|세트|셋트|초|분)/i.test(t) || listMentions(mentionIdx(t)).length > 0; }
  function isStockSent(t) {
    var k = L.evNorm(t);
    if (!k || k.length > 90) return false;
    if (!_stockSent) _stockSent = new RegExp('^(?:(?:' + STOCK_THANKS + ')*(?:' + STOCK.join('|') + ')(?:' + STOCK_THANKS + ')*){1,4}$');
    if (_stockSent.test(k) || (/^(?:번역|자막)\s*[:：]/.test(String(t).trim()) && k.length <= 24)) return !gymish(t);
    if (/구독|좋아요.*알림설정|알림설정.*좋아요/.test(k) && k.length <= 50 && SUBS.test(k)) return true;
    return false;
  }
  // 말차례 하나가 통째로 상투어(또는 안내말 L.STT_NEUTRAL 의 토막)뿐인가
  function isStockTurn(t) {
    var k = L.evNorm(t);
    if (!k) return true;
    if (k.length >= 5 && L.evNorm(L.STT_NEUTRAL).indexOf(k) >= 0) return true;
    if (!_stockTurn) _stockTurn = new RegExp('^(?:' + STOCK_THANKS + '|' + STOCK_SOFT.join('|') + ')+$');
    return k.length <= 400 && _stockTurn.test(k) && !/^(?:네|예)+$/.test(k);
  }
  // 문장(. ? ! 줄바꿈)으로 나눠 지어낸 문장만 뺀다
  function dropStock(t) {
    return t.replace(/https?:\/\/\S+/gi, ' ').replace(/(^|\s)www\.[a-z0-9.\-\/]+/gi, '$1').replace(/(^|\s)[a-z0-9\-]*[a-z][a-z0-9\-]*(?:\.[a-z0-9\-]+)*\.(?:com|net|org|co\.kr|kr|tv|io)(?:\/\S*)?(?=[\s.,]|$)/gi, '$1')
      .replace(/[^.?!。\n]+[.?!。\n]*/g, function (x) { return isStockSent(x) ? ' ' : x; });
  }
  // 숫자나 수를 세는 말이 든 토막인가: "10개", "하나 둘", "열두 개", "세트"
  var NUMW = /\d|하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|스물|스무|서른|마흔|킬로|키로|세트|셋트/;
  var NUMT = /^(?:[일이삼사오육칠팔구십백]+|열|한|두|세|개|회|번|(?:[가-힣]*(?:개|회)))$/;
  // 받아쓰기 모델의 되풀이(같은 토막을 끝없이 되뇜)만 줄인다. 같은 낱말 묶음(12개까지)이 4번 이상 이어질 때만이고,
  // 숫자·세는 말이 든 묶음은 6번 이상일 때만이다("10개 10개 10개"는 세트 수다). 그보다 적으면 말한 그대로 둔다.
  // 한 번만 남기되, 운동 이름만 되뇐 것("힙 쓰러스트, 랩, 힙 쓰러스트, 랩, …")은 남기지 않는다. 서로 다른 낱말이 이어지는 것은 건드리지 않는다.
  L.dedupeTx = function (t) { return squash(String(t == null ? '' : t)).t; };
  function squash(t) {
    var toks = [], re = /[^\s,，、.。!?~…·]+/g, m;
    while ((m = re.exec(t))) { var k = L.evNorm(m[0]); if (k) toks.push({ at: m.index, end: m.index + m[0].length, k: k }); }
    var cuts = [], i = 0, big = 0, n = toks.length;
    while (i < n) {
      var hit = null;
      for (var u = 1; u <= 12 && i + u * 4 <= n && !hit; u++) {
        var r = 1;
        while (i + (r + 1) * u <= n) {
          var same = true;
          for (var j = 0; j < u && same; j++) same = toks[i + r * u + j].k === toks[i + j].k;
          if (!same) break;
          r++;
        }
        if (r < 4) continue;
        var num = false;
        for (j = 0; j < u; j++) if (NUMW.test(toks[i + j].k) || NUMT.test(toks[i + j].k)) num = true;
        if (r >= (num ? 6 : 4)) hit = { u: u, r: r };
      }
      if (!hit) { i++; continue; }
      var end = i + hit.u * hit.r, unit = t.slice(toks[i].at, toks[i + hit.u - 1].end), from, to;
      if (nameUnit(unit)) {
        // 끝에 잘린 채 남은 토막("…, 힙 쓰러스")까지 함께 뺀다
        for (j = 0; j < hit.u && end < n && toks[i + j].k.indexOf(toks[end].k) === 0; j++) end++;
        from = toks[i].at; to = end < n ? toks[end].at : t.length;
        big += L.evNorm(t.slice(from, to)).length;
      } else {
        from = toks[i + hit.u - 1].end; to = toks[end - 1].end;
        if (hit.r >= 8) big += L.evNorm(t.slice(from, to)).length;
      }
      cuts.push([from, to]);
      i = end;
    }
    var out = t;
    for (var c = cuts.length - 1; c >= 0; c--) out = out.slice(0, cuts[c][0]) + out.slice(cuts[c][1]);
    return { t: out, big: big };
  }
  // 되풀이된 묶음에 운동 이름(또는 옛 안내말 낱말)이 항목으로 들어 있고, 말끝(요·다·고 …)이나 숫자가 없는가
  function nameUnit(unit) {
    if (/\d/.test(unit)) return false;
    var its = unit.split(/[,，、.。!?~…·]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (its.some(function (x) { return /(요|다|죠|고|게|까)$/.test(x); })) return false;
    return its.some(function (x) { return hintSet()[L.evNorm(x)] === 1 || !!exExact(x); });
  }
  // 옛 안내말이 되돌아온 부분을 지운다.
  // (가) 쉼표·마침표로 나뉜 항목이 5개 이상 이어지고 그 80% 이상이 옛 안내말 낱말일 때 그 줄 전체
  // (나) 쉼표 없이 옛 안내말 낱말만 6개 이상 이어질 때
  function stripHintEcho(t) {
    var H = hintSet(), parts = [], re = /[^,，、.。!?\n]+|[,，、.。!?\n]+/g, m;
    while ((m = re.exec(t))) {
      var sep = /^[,，、.。!?\n]/.test(m[0]), k = sep ? '' : L.evNorm(m[0]);
      if (sep) { if (parts.length) parts[parts.length - 1].end = m.index + m[0].length; continue; }
      if (!k) continue;
      parts.push({ at: m.index, end: m.index + m[0].length, s: m[0], k: k, hit: H[k] === 1 });
    }
    var cuts = [], i = 0;
    while (i < parts.length) {
      if (!parts[i].hit) { i++; continue; }
      var best = -1, hit = 0, tot = 0, j;
      for (j = i; j < parts.length; j++) {
        var p = parts[j];
        if (!p.hit) {
          // 낱말 사이에 낀 것은 잘못 받아쓴 낱말 하나쯤만 봐준다(긴 말·숫자가 든 말은 사람이 한 말이다)
          if (p.k.length > 8 || /\d/.test(p.k) || (j > i && !parts[j - 1].hit)) break;
        } else hit++;
        tot++;
        if (p.hit && tot >= 5 && hit / tot >= 0.8) best = j;
      }
      if (best < 0) { i++; continue; }
      if (spokenList(parts, i, best)) { i = best + 2; continue; }
      var from = parts[i].at, to = parts[best].end;
      // 줄의 앞뒤 항목에 붙어 있는 안내말 낱말도 함께 지운다: “네 좋아요 스쿼트, 데드리프트, …, 인바디 자 시작할게요”
      if (i > 0) { var a = edgeTerm(parts[i - 1].s, true); if (a) from = parts[i - 1].at + parts[i - 1].s.length - a; }
      if (best + 1 < parts.length) { var b = edgeTerm(parts[best + 1].s, false); if (b) to = parts[best + 1].at + b; }
      // 글이 끝에서 잘려 토막만 남은 이름("…, 힙 쓰러스트, 힙 쓰러")도 함께 지운다
      if (best + 2 === parts.length && OLD_HINT.some(function (h) { return L.evNorm(h).indexOf(parts[best + 1].k) === 0; })) to = parts[best + 1].end;
      cuts.push([from, to]);
      i = best + 1;
    }
    for (var c = cuts.length - 1; c >= 0; c--) t = t.slice(0, cuts[c][0]) + ' ' + t.slice(cuts[c][1]);
    if (!_hintRun) {
      var alt = OLD_HINT.slice().sort(function (x, y) { return y.length - x.length; }).map(function (x) { return x.replace(/\s+/g, '\\s*'); }).join('|');
      _hintRun = new RegExp('(^|[\\s,.!?])(?:' + alt + ')(?:\\s+(?:' + alt + ')){5,}(?=$|[\\s,.!?])', 'g');
    }
    return t.replace(_hintRun, '$1 ');
  }
  // 사람이 말한 운동 나열인가: "스쿼트, 레그프레스, 런지, … 플랭크 했습니다". 운동 이름뿐이고 끝 항목이 "이름 + 했다/하자"로 끝날 때.
  // 안내말 메아리에는 운동 이름이 아닌 낱말(코어, 가동범위, 인바디 …)이 섞이고 말끝이 없다.
  function spokenList(parts, from, to) {
    for (var i = from; i <= to; i++) if (!exExact(parts[i].s)) return false;
    var nx = parts[to + 1]; if (!nx) return false;
    var a = edgeTerm(nx.s, false); if (!a) return false;
    return exExact(nx.s.slice(0, a)) ? /^\s*(?:까지|이렇게|순서로|정도|다|모두|를|을)?\s*(?:했|진행|마무리|끝냈|하고|하겠|할게|할\s*거|해\s*볼|해봤)/.test(nx.s.slice(a)) : false;
  }
  // 항목의 끝(tail=true) 또는 처음에 낱말로 떨어져 붙은 옛 안내말 낱말의 길이(글자 수). 없으면 0
  function edgeTerm(s, tail) {
    var H = hintSet(), toks = [], re = /\S+/g, m;
    while ((m = re.exec(s))) toks.push({ at: m.index, end: m.index + m[0].length });
    if (toks.length < 2) return 0;
    for (var n = Math.min(3, toks.length - 1); n >= 1; n--) {
      var seg = tail ? s.slice(toks[toks.length - n].at) : s.slice(0, toks[n - 1].end);
      if (H[L.evNorm(seg)] === 1) return tail ? s.length - toks[toks.length - n].at : toks[n - 1].end;
    }
    return 0;
  }
  // 받아쓴 글에서 지어낸 문장·안내말 메아리·되풀이를 걷어 낸다. 뜻 있는 글자가 2자 미만이면 ''
  // 받아쓰기가 말이 아니라 소리를 적은 표시: "(음악)", "[박수]", "(music)"
  var SOUND_RE = /[(\[][^()\[\]\d]{0,12}(?:음악|노래|박수|웃음|기침|한숨|숨소리|소음|잡음|효과음|배경음|침묵|무음|music|singing|applause|laugh|cough|sigh|breath|noise|silence|inaudible)[^()\[\]\d]{0,12}[)\]]/gi;
  L.cleanStt = function (text) {
    var t = String(text == null ? '' : text);
    try { t = t.normalize('NFC'); } catch (e) { }
    if (!_neutralRe) {
      var gap = '[\\s.,!?~…]*';
      _neutralRe = new RegExp(L.evNorm(L.STT_NEUTRAL).split('').join(gap) + gap, 'g');
    }
    t = t.replace(_neutralRe, ' ').replace(SOUND_RE, ' ');
    t = stripHintEcho(t);
    t = dropStock(t);
    t = t.replace(/\s+([,.])/g, '$1').replace(/([,.])(?:\s*[,.])+/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,.]+/, '').trim();
    var before = L.evNorm(t).length, sq = squash(t);
    t = sq.t.replace(/\s{2,}/g, ' ').replace(/^[\s,.]+/, '').trim();
    // 거의 전부가 되풀이였고 남은 것이 말끝도 무게·횟수도 없는 토막이면("제 2라운드 3라운드 4라운드") 통째로 지어낸 글이다
    if (sq.big >= before * 0.6 && L.evNorm(t).length <= 24 && !/(요|다|죠|고|게|까)[\s.,!?~]*$/.test(t) && !/\d\s*(?:킬로|키로|kg|개|회|세트|초|분)|하나\s*둘/i.test(t)) return '';
    if (isStockTurn(t)) return '';
    return L.evNorm(t).length < 2 ? '' : t;
  };
  // 새 받아쓰기 서버가 준 말차례(turns: [{s,e,sp,t}]) → 글. 말한 사람이 둘 이상이면 차례마다 "A: ", "B: " 를 붙인다.
  L.turnsText = function (turns) {
    var list = [];
    (Array.isArray(turns) ? turns : []).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var t = L.cleanStt(x.t); if (!t) return;
      var sp = typeof x.sp === 'number' && isFinite(x.sp) && x.sp >= 0 ? Math.floor(x.sp) : null;
      var last = list[list.length - 1];
      if (last && last.sp === sp) last.t += ' ' + t; else list.push({ sp: sp, t: t });
    });
    // 이어 붙인 뒤에 보이는 되풀이(차례마다 같은 말)도 한 번 더 걷어 낸다
    list = list.map(function (x) { return { sp: x.sp, t: L.cleanStt(x.t) }; }).filter(function (x) { return x.t; });
    var seen = {}, n = 0;
    list.forEach(function (x) { if (x.sp != null && !seen[x.sp]) { seen[x.sp] = 1; n++; } });
    return list.map(function (x) { return n >= 2 && x.sp != null ? String.fromCharCode(65 + (x.sp % 26)) + ': ' + x.t : x.t; }).join(' ');
  };

  // ---------- 근거 대조 ----------
  // AI 가 "이 운동을 했다"며 붙인 원문 한 토막(quote)이 정말 받아쓴 글에 있는지 코드로 확인한다.
  // 말한 사람 표시("A: ")는 글이 아니다. 모델이 "해주세요.B:네"처럼 붙여 옮겨도 떼어 낸다.
  var SPK_RE = /(^|[\s.,!?~…"'“”‘’(])[A-Z]\s?[:：]\s*/g;
  function stripSpk(t) { return String(t == null ? '' : t).replace(SPK_RE, '$1 '); }
  L.noSpk = stripSpk;
  function evIndex(src) {
    src = src && typeof src === 'object' ? src : {};
    var segs = (Array.isArray(src.segs) ? src.segs : []).map(function (x, n) {
      if (!x || typeof x !== 'object') return null;
      var i = Number(x.i); if (!(i >= 1)) i = n + 1;
      return { seg: Math.floor(i), n: L.evNorm(stripSpk(x.t)) };
    }).filter(function (x) { return x && x.n; }).sort(function (a, b) { return a.seg - b.seg; });
    var rest = [];
    if (typeof src.recap === 'string' && L.evNorm(src.recap)) rest.push({ seg: 0, n: L.evNorm(src.recap) });
    (Array.isArray(src.memos) ? src.memos : []).forEach(function (m) { if (typeof m === 'string' && L.evNorm(m)) rest.push({ seg: 0, n: L.evNorm(m) }); });
    return { segs: segs, rest: rest };
  }
  // 두 글에 똑같이 이어지는 가장 긴 토막
  function lcsStr(a, b) {
    var best = 0, at = 0, prev = new Uint16Array(b.length + 1), cur = new Uint16Array(b.length + 1), i, j, t;
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        if (a.charCodeAt(i - 1) === b.charCodeAt(j - 1)) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) { best = cur[j]; at = i - best; } }
        else cur[j] = 0;
      }
      t = prev; prev = cur; cur = t;
    }
    return a.substr(at, best);
  }
  function findIn(q, idx) {
    var miss = { seg: -1, exact: false }, i, x, p;
    if (!q || q.length < 4) return miss;
    // after = 찾은 자리 바로 뒤에 이어지는 글(그 운동을 정말 했는지 볼 때 쓴다)
    function next(i, end) { var a = idx.segs[i], b = idx.segs[i + 1]; return (a.n + (b && b.seg === a.seg + 1 ? b.n : '')).substr(end, 60); }
    for (i = 0; i < idx.segs.length; i++) { p = idx.segs[i].n.indexOf(q); if (p >= 0) return { seg: idx.segs[i].seg, exact: true, after: next(i, p + q.length) }; }
    // 구간 경계에 걸친 말: 바로 이어지는 두 구간을 붙여서 본다
    for (i = 0; i + 1 < idx.segs.length; i++) {
      if (idx.segs[i + 1].seg !== idx.segs[i].seg + 1) continue;
      p = (idx.segs[i].n + idx.segs[i + 1].n).indexOf(q);
      if (p >= 0) return { seg: idx.segs[i].seg, exact: true, after: next(i, p + q.length) };
    }
    for (i = 0; i < idx.rest.length; i++) if (idx.rest[i].n.indexOf(q) >= 0) return { seg: 0, exact: true, after: '' };
    if (q.length < 10) return miss;
    // 글자가 조금 다른 경우
    //  (가) 한 곳과 이어서 겹치는 토막이 quote 의 70% 이상이거나(그 자리에 없는 숫자가 들어 있으면 받지 않는다)
    //  (나) 원문의 한 자리와 글자 차이(빠짐·바뀜·끼어듦)가 15% 이하일 때 — 모델이 오타 한두 글자를 고쳐 옮긴 경우. 숫자가 바뀐 것은 받지 않는다.
    // win = 원문에서 quote 가 놓이는 자리의 글. 운동을 부른 말은 이 안에 "원문 글자 그대로" 있어야 한다(L.gateAi).
    var all = idx.segs.concat(idx.rest), need = Math.ceil(q.length * 0.7), best = null;
    for (i = 0; i < all.length; i++) {
      x = all[i];
      var seed = false;
      for (p = 0; p + 4 <= q.length && !seed; p++) seed = x.n.indexOf(q.substr(p, 4)) >= 0;
      if (!seed) continue;
      var c = lcsStr(q, x.n);
      if (c.length >= need) {
        if (!best || c.length > best.lcs.length) {
          var room = q.length - c.length + 2; p = x.n.indexOf(c);
          var win = x.n.slice(Math.max(0, p - room), p + c.length + room), wd = digits(win).split(' ');
          // quote 에만 있는 숫자가 있으면 무게·횟수를 바꿔 적은 것이다
          if (digits(q).split(' ').every(function (d) { return !d || wd.indexOf(d) >= 0; })) best = { seg: x.seg, exact: false, lcs: c, win: win, after: i < idx.segs.length ? next(i, p + c.length) : '' };
        }
        continue;
      }
      // 글자 차이가 lim 이하이면 똑같이 이어지는 토막이 적어도 (길이-lim)/(lim+1) 은 있다 → 그보다 짧으면 볼 것도 없다
      var lim = Math.floor(q.length * 0.15);
      if (best || c.length * (lim + 1) < q.length - lim) continue;
      var a = align(q, x.n);
      if (a && a.d <= lim && digits(a.win) === digits(q)) best = { seg: x.seg, exact: false, lcs: c, win: a.win, after: i < idx.segs.length ? next(i, a.end) : '' };
    }
    return best || miss;
  }
  function digits(t) { return t.replace(/[^0-9]+/g, ' ').trim(); }
  // q 를 b 의 어느 한 자리에 맞출 때 가장 적은 글자 차이 d 와 그 자리의 글 win
  function align(q, b) {
    var n = b.length, prev = new Uint16Array(n + 1), cur = new Uint16Array(n + 1), ps = new Uint32Array(n + 1), cs = new Uint32Array(n + 1), i, j, t;
    for (j = 0; j <= n; j++) ps[j] = j;
    for (i = 1; i <= q.length; i++) {
      cur[0] = i; cs[0] = 0;
      for (j = 1; j <= n; j++) {
        var sub = prev[j - 1] + (q.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1), del = prev[j] + 1, ins = cur[j - 1] + 1;
        if (sub <= del && sub <= ins) { cur[j] = sub; cs[j] = ps[j - 1]; }
        else if (del <= ins) { cur[j] = del; cs[j] = ps[j]; }
        else { cur[j] = ins; cs[j] = cs[j - 1]; }
      }
      t = prev; prev = cur; cur = t; t = ps; ps = cs; cs = t;
    }
    var at = 0;
    for (j = 1; j <= n; j++) if (prev[j] < prev[at]) at = j;
    return n ? { d: prev[at], win: b.slice(ps[at], at), end: at } : null;
  }
  // src = { segs:[{i,t}], recap:'', memos:[''] } → { seg, exact }. seg: 찾은 구간 번호, 말로 정리·메모면 0, 못 찾으면 -1.
  // 정확히 같지 않고 비슷해서 찾은 경우 exact=false.
  L.evFind = function (quote, src) { var r = findIn(L.evNorm(stripSpk(quote)), evIndex(src)); return { seg: r.seg, exact: r.exact }; };
  // 운동 이름(또는 옛 안내말 낱말)만 늘어놓은 글인지. 이런 글은 받아쓰기 오류라서 근거로 쓰지 않는다.
  // names = 이름(또는 옛 안내말 낱말) 수, units = 전체 낱말 묶음 수. 숫자나 말끝(요·다·고 …)이 있으면 null
  function nameUnits(quote) {
    var raw = stripSpk(quote), H = hintSet();
    if (/\d/.test(raw)) return null;
    var toks = raw.split(/[\s,，、.。·\/!?]+/).filter(function (x) { return L.evNorm(x); });
    var units = 0, hit = 0, i = 0, n;
    for (i = 0; i < toks.length; i++) if (/(요|다|죠|고|게|세요|니다|까)$/.test(toks[i])) return null;
    i = 0;
    while (i < toks.length) {
      // 띄어 쓴 이름(시티드 로우, 힙 쓰러스트, 퍼스널 트레이닝 수업)은 한 낱말로 센다
      var took = 0;
      for (n = Math.min(3, toks.length - i); n >= 2 && !took; n--) {
        var joined = toks.slice(i, i + n).join(' ');
        if (H[L.evNorm(joined)] === 1 || exExact(joined)) took = n;
      }
      if (took) { units++; hit++; i += took; continue; }
      units++;
      if (H[L.evNorm(toks[i])] === 1 || (!NOT_NAME.test(L.evNorm(toks[i])) && L.matchExercise(toks[i]))) hit++;
      i++;
    }
    return { toks: toks.length, units: units, names: hit };
  }
  // 목록 이름의 일부로 나오지만 그 말만으로는 운동 이름이 아닌 말(몸 부위·기구·꾸밈말). 자세 지시에 흔하다: "벤치 가슴 어깨 팔꿈치 내려"
  var NOT_NAME = /^(?:무릎|어깨|가슴|팔꿈치|허리|골반|엉덩이|발목|손목|발|손|목|등|배|다리|하체|상체|팔|햄스트링|종아리|덤벨|바벨|케이블|머신|기구|밴드|케틀벨|스미스|스미스머신|원판|바|벤치대|짐볼|매트|맨몸|체중|싱글|원암|한발|한팔|사이드|프론트|백|오버헤드|와이드|인클라인|시티드|스탠딩|라잉|[수슈]파인|프론|포지션|[엑액][서설썰][사싸]이즈|레그|다운|업|스텝|운동|동작|자세|종목|세트|셋트|무게|중량|이거|그거|저거|요거|이걸|그걸|이것|그것|이번|다음|하나|워밍업|웜업|본운동|마무리)(?:은|는|이|가|을|를|도|로|으로)?$/;
  var EX_WORD = /^(?:[수슈]파인|프론|포지션|[엑액][서설썰][사싸]이즈)/;   // 이 말이 붙으면 목록에 없는 운동을 부른 것이다("밴드 엑서사이즈 15회"): 말로 기록에서는 이름으로 받는다
  L.isNameList = function (quote) {
    var c = nameUnits(quote);
    return !!c && c.toks >= 3 && c.names / c.units >= 0.8;
  };
  // 이름만 한두 개 있고 다른 말이 하나도 없는 글인지("랫풀다운, 레그프레스"). 했다는 근거가 되지 못한다.
  function onlyNames(quote) { var c = nameUnits(quote); return !!c && c.units > 0 && c.names === c.units; }

  // ---------- AI 정리 형식 ----------
  function sObj(props) { return { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false }; }
  function sArr(items) { return { type: 'array', items: items }; }
  function sStr() { return { type: 'string' }; }
  function sEnum(list) { return { type: 'string', enum: list }; }
  function sNum() { return { type: ['number', 'null'] }; }
  // 수업 정리 응답 형식(JSON schema). 모델이 이 형식으로만 답하게 서버에 함께 보낸다.
  L.aiSchema = function () {
    return sObj({
      transcript_quality: sEnum(['good', 'partial', 'unusable']),
      quality_note: sStr(),
      exercises: sArr(sObj({
        name: sStr(), said_as: sStr(), alts: sArr(sStr()), part: sEnum(L.PARTS), status: sEnum(['done', 'next_time', 'mentioned']), quote: sStr(), seg: { type: 'integer' },
        confidence: sEnum(['high', 'medium', 'low']), unit: sEnum(['rep', 'sec', 'min']),
        sets: sArr(sObj({ w: sNum(), r: sNum() })), well: sStr(), fix: sStr(), cues: sArr(sStr())
      })),
      feedback_manual: sArr(sObj({ name: sStr(), well: sStr(), fix: sStr(), cues: sArr(sStr()), quote: sStr() })),
      coaching: sArr(sObj({ text: sStr(), about: sStr(), quote: sStr() })),
      homework: sArr(sObj({ text: sStr(), quote: sStr() })),
      condition: sObj({ text: sStr(), quote: sStr() }),
      highlights: sArr(sObj({ text: sStr(), about: sStr(), quote: sStr() })),
      summary: sArr(sObj({ text: sStr(), about: sArr(sStr()) })),
      next_said: sArr(sObj({ name: sStr(), detail: sStr(), quote: sStr() })),
      trainer_note: sStr(),
      uncertain: sArr(sStr())
    });
  };
  // 다음 수업 계획 응답 형식
  L.planSchema = function () {
    return sObj({
      focus: sStr(),
      items: sArr(sObj({ name: sStr(), sets: { type: 'integer' }, reps: { type: 'number' }, weight: sNum(), unit: sEnum(['rep', 'sec', 'min']), note: sStr() }))
    });
  };
  // 형식을 빈 값으로 채운 뼈대(형식 강제가 없는 옛 서버로 보낼 때 프롬프트에 붙인다). 예시 이름·숫자는 넣지 않는다.
  L.schemaSkeleton = function (sc) {
    if (!sc || typeof sc !== 'object') return null;
    if (sc.type === 'object') { var o = {}; Object.keys(sc.properties || {}).forEach(function (k) { o[k] = L.schemaSkeleton(sc.properties[k]); }); return o; }
    if (sc.type === 'array') return [L.schemaSkeleton(sc.items)];
    if (sc.type === 'string') return '';
    return null;
  };

  // ---------- 근거 관문 ----------
  // 자세 지시에 흔한 말("허리가 꺾이지 않게", "다치지 않게")은 넣지 않는다.
  // 건강 관련 표현. 건강정보 동의가 없는 회원의 글(회원에게 보이는 칸)에서는 이 표현이 든 줄을 뺀다.
  // HEALTH_RE 보다 넓게 본다: 병과 약, 몸이 좋지 않다는 말. 건강 내용 기록에 동의하지 않은 회원의 글을 저장 서버로 보낼 때(look.js)와 운동 이름을 배울 때 쓴다. 회원에게 보이는 글에는 쓰지 않는다: "통풍이 잘 되는 옷" 같은 말도 걸린다
  L.SICK_RE = new RegExp('[오사]십견|족저\\s?근막(?:이|도|에|\\s?(?:때문|있))|근막염|협착|갑상[선샘]|우울|공황|조울|불안\\s?(?:장애|증)|항암|(?:^|[^가-힣])(?:[위폐간]|유방|대장|피부|자궁)?암\\s?(?:투병|환자|수술|치료|진단|판정|검[사진]|걸|이(?:라|었|래)|때문|전이|완치)|투병|이명|이석증|측만|불면|고지혈|콜레스테롤|유산(?=[을이하한했됐되기]|\\s)|갱년기|폐경|투석|뇌[졸경출]|중풍|심근|협심|부정맥|심부전|스텐트|전립선|방광|요실금|치질|치핵|간질|뇌전증|경련|발작|류[마머]티|루푸스|통풍|골다공|골감소|인공\\s?관절|철심|핀\\s?박|탈장|탈구|빠진\\s?적|과호흡|호흡\\s?곤란|아토피|알[레러][르]?[기지]|건선|대상\\s?포진|[위장]염|궤양|역류|간[염경]|신부전|신우|췌장|담석|결석|맹장|자궁|난소|근종|종양|낭종|용종|물혹|다낭|폐렴|결핵|코로나|확진|기관지|축농|비염|백내장|녹내장|황반|망막|메니에르|편두통|설사|변비|장애(?!물)|치매|파킨슨|알츠|자폐|트라우마|강박|정신과|수면제|안정제|항우울|스테로이드|주사(?=[를도]?\\s?(?:맞|놓|치료|때문))|도수|물리\\s?치료|(?:^|[^가-힣])침(?:을|도)?\\s?맞|한의원|한약|(?:^|[^가-힣])약(?:도|은|이)?\\s?(?:드|먹|바르|타|처방)|처방|의사|응급실|구급|검사\\s?결과|엑스\\s?레이|엠알아이|MRI|초음파|내시경|재발|완치|후유증|합병증|백혈병|림프|혈전|정맥류|하지\\s?정맥|혈당|인슐린|(?:^|[^가-힣])당(?:이|도)\\s?(?:높|떨어|있)|당화|쓰러[지졌]|실신|기절|엘보(?:가|는|도|라|때문|\\s?(?:있|때문|증상|환자|통))|거북목\\s?증|터널\\s?증|(?:^|[^차])증후군|찢어졌|수치[가도]?\\s?높|몸이\\s?(?:안|많이\\s안)\\s?좋|물이\\s?(?:찼|차\\s?있|고[였여])|삐(?:셨|신|어서|긋|끗|었)|삔|늘어나셨|' +
    '(?:무릎|허리|어깨|목|발목|손목|팔꿈치|고관절|골반|등|간|위|장|신장|심장|폐|눈|귀|관절|척추|[경요]추|인대|발|발바닥|팔|다리|손)(?:이|가|도|은|는|에|\\s?쪽이|\\s?쪽도|\\s?상태가)?\\s?(?:(?:많이|좀|조금|별로|계속|원래|자주|다시|또)\\s?)*(?:안\\s?좋|좋지\\s?않|나쁘|나빠|망가|시[리려]|찌릿|찌르|뻐근|뻑뻑|뻐끈|부었|부어|늘어났|끊어|찢어|찢겼|나갔|나가서|빠졌|빠지셨|틀어졌|휘었|굳었|불편|안\\s?올라가)', 'i');
  L.HEALTH_RE = /통증|아프|아파|아픔|아픈|아팠|아플|부상|다쳤|다친|다치(?!지|게)|다쳐|삐끗|골절|파열|염좌|디스크|수술|시술|임신|임산|출산|(?:^|[^가-힣])약을|복용|진통제|질환|질병|병원|진단|염증|저림|저리|마비|관절염|혈압|당뇨|두통|어지러|어지럼|현기증|재활|치료|근육통|접질|삐었|몸살|독감|(?:^|[^을를가-힣\s]|[^을를]\s)감기(?!\s?전|게|지)|(?:^|[^연])결[리린]|시큰(?!둥)|쑤시|쑤신|쑤셔|(?:^|[^가-힣])생리(?!학|적)|(?:^|[^가-힣]|십자|무릎|발목|측부|어깨)인대|연골|회전근개|천식|심장(?!\s?박동)|빈혈|깁스|붓기|입원|퇴원|(?:^|[^가-힣])담(?:이|에)?\s?(?:걸렸|걸려|들었|왔)/;
  function hasHealth(t) { return L.HEALTH_RE.test(String(t == null ? '' : t)); }
  function cut(v, n) {
    if (typeof v === 'number' && isFinite(v)) v = String(v);
    if (typeof v !== 'string') return '';
    try { v = v.normalize('NFC'); } catch (e) { }
    return v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 200);
  }
  function list(v) { return Array.isArray(v) ? v : []; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function unitOf(u, dflt) { return u === 'sec' || u === 'min' ? u : (dflt || 'rep'); }
  function gateSets(v) {
    return list(v).slice(0, 10).map(function (s) {
      var w = isObj(s) ? U.num(s.w != null ? s.w : s.weight) : null, r = isObj(s) ? U.num(s.r != null ? s.r : s.reps) : null;
      return { w: w != null && w > 0 && w <= 600 ? w : null, r: r != null && r > 0 && r <= 3000 ? r : null, done: false };
    });
  }
  // 모델이 준 운동 이름 → 앱에서 쓸 이름·부위·기본 단위.
  // 목록에 같은 이름이 있으면 목록 표기를 쓴다. 목록 이름을 품은 더 긴 이름(예: 바벨 스쿼트)은 이름은 그대로 두고 부위·단위만 가져온다.
  // 줄임말(프레스, 다운)을 목록의 어느 한 운동으로 넘겨짚지 않는다.
  // a 의 낱말이 모두 b 에 들어 있지만 이어서 나오지는 않는가(이어서 나오면 "케이블 스쿼트"처럼 꾸밈말이 붙은 이름이다). 로테이션 = 회전
  function wordsIn(a, b) {
    function key(t) { return spokenKey(t).replace(/로테이션/g, '회전'); }
    var ws = String(a).split(/\s+/).map(key).filter(Boolean), k = key(b);
    return ws.length >= 2 && k.indexOf(key(a)) < 0 && ws.every(function (w) { return w.length >= 2 && k.indexOf(w) >= 0; });
  }
  // 목록에 없는 이름의 부위: 끝말로 분명한 것만("언더그립 풀다운" → 등)
  function tailPart(name) {
    var k = spokenKey(name);
    return /(?:로우|풀다운)$/.test(k) ? '등' : /컬$/.test(k) && !/레그|렉|햄|볼|슬라이|노르딕|제퍼슨/.test(k) ? '팔' : /플라이$/.test(k) ? '가슴' : '기타';
  }
  function nameOf(raw) {
    var name = cut(raw, 40); if (!name) return null;
    var kn = U.norm(name), x = exExact(name);
    if (x) return { name: x.n, part: x.p, u: x.u, x: x, keys: [x.k, kn] };
    var m = L.matchExercise(name);
    if (m && m.k.length >= 3 && (kn.indexOf(m.k) >= 0 || spokenKey(name).indexOf(m.k) >= 0)) return { name: name, part: m.p, u: m.u, x: null, keys: [kn, m.k], base: m.n };
    return { name: name, part: tailPart(name), u: 'rep', x: null, keys: [kn] };
  }
  function jamo(s) {
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i) - 0xAC00;
      if (c < 0 || c > 11171) { o += s[i]; continue; }
      o += String.fromCharCode(0x1100 + Math.floor(c / 588), 0x1161 + Math.floor((c % 588) / 28));
      if (c % 28) o += String.fromCharCode(0x11A7 + (c % 28));
    }
    return o;
  }
  // 두 글자열이 min(0~1) 이상 비슷한가. 한글은 자모로 풀어 글자 차이를 센다. 소리가 없는 첫소리 ㅇ 은 빼고 ㅐ·ㅔ 는 같은 소리로 본다(받아쓰기 오타는 소리가 비슷하게 난다).
  // 길이만으로 이미 min 에 못 미치면 글자를 견주지 않는다
  function soundOf(x) { return jamo(x).replace(/\u110b/g, '').replace(/\u1162/g, '\u1166').replace(/\u1164/g, '\u1168'); }
  function similar(a, b, min) { return alike(soundOf(a), soundOf(b), min) >= min; }
  // 소리로 바꾼 두 글자가 얼마나 같은가(0~1). min 에 닿을 수 없으면 셈하지 않고 0
  function alike(a, b, min) {
    if (!a || !b || Math.min(a.length, b.length) / Math.max(a.length, b.length) < min) return 0;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      prev = cur;
    }
    return 1 - prev[b.length] / Math.max(a.length, b.length);
  }
  function nameWords(n) { return String(n).replace(/\s*\([^)]*\)/g, '').split(/\s+/).map(U.norm).filter(Boolean).map(soundOf); }
  // 낱말마다 견준 값: 한 낱말만 크게 틀리게 들린 이름도 찾는다("레버 파인드 스쿼트" → 메디신볼 와이드 스쿼트)
  function wordsAlike(a, b) {
    var left = b.slice(), sum = 0; if (b.length < 2) return 0;
    a.forEach(function (w) { var best = 0, at = -1; left.forEach(function (x, i) { var v = alike(w, x, 0.3); if (v > best) { best = v; at = i; } }); if (at >= 0) { sum += best; left.splice(at, 1); } });
    return sum / Math.max(a.length, b.length);
  }
  // 소리가 비슷한 운동, 가까운 것부터. 잘못 들린 이름을 고칠 때 치지 않고 고르게 한다("프리치" → 글루트 브릿지)
  L.nearNames = function (name, n) {
    var k = U.norm(name), to = L.nameKey(name), a = soundOf(k), b = soundOf(spokenKey(name)), sh = {}, out = [], ws = nameWords(koWords(name));
    Object.keys(SHORT).forEach(function (w) { sh[SHORT[w]] = Math.max(sh[SHORT[w]] || 0, alike(a, soundOf(w), 0.5)); });
    if (k.length > 1) L.exList().forEach(function (x) {
      if (x.k === k) return;
      var s = soundOf(x.k), v = x.k === to ? 1 : Math.max(alike(a, s, 0.5), a === b ? 0 : alike(b, s, 0.5), sh[x.k] || 0, ws.length > 1 ? wordsAlike(ws, nameWords(x.n)) : 0);
      if (v >= 0.5) out.push([v, x]);
    });
    return out.sort(function (p, q) { return q[0] - p[0] || p[1].k.length - q[1].k.length; }).slice(0, n || 4).map(function (p) { return p[1]; });
  };
  // 받아쓰기가 실제로 이렇게 적었던 말 → 맞는 말. 소리는 가깝지만 뜻이 전혀 다른 말이라 글자만 견주어서는 찾지 못한다. 그 말이 제 뜻으로 쓰이는 자리(발목 내외반)는 건드리지 않는다.
  // 이름을 그대로 바꿔 적지는 않는다: 카드의 이름을 찾고(L.fitNames), AI가 바로잡은 이름이 들린 말과 맞는지 볼 때만 쓴다(saidFits)
  var MISSAID = [[/스페이스(?=\s?스(?:쿼트|쿼드|커트|퀏))/g, '스플릿'], [/(?:원\s?)?(?:온\s?)?레이크(?=\s?데드)|원\s?네[그크](?=\s?(?:데드|스쿼|스커|브릿|런지|카프|프레))/g, '싱글레그'], [/카프\s?[레래](?:제|져|저|지)(?=\s|$|[를을은는도로])/g, '카프 레이즈']];
  // "내외반"은 누워서 하는 골반 내회전을 잘못 받아쓴 말일 때가 많지만, 발목의 안쪽번짐·가쪽번짐 운동을 부르는 진짜 이름이기도 하다. 같은 문장에서 발목 이야기를 했으면 그대로 둔다. all = 그 말의 앞뒤까지 든 글
  var ANKLE = /발목|앵클|복숭아\s?뼈|발날|발바닥|발등|발끝|(?:^|\s)발(?:을|를|에|로|만|이|은)?(?=\s|$)/;
  function heardAs(t, all) {
    t = String(t == null ? '' : t); MISSAID.forEach(function (p) { t = t.replace(p[0], p[1]); });
    return t.indexOf('내외반') < 0 || (all && ANKLE.test(all)) ? t : t.replace(/내외반/g, function (w, at) {
      return ANKLE.test(/[^.!?\n]*$/.exec(t.slice(0, at))[0].slice(-40) + ' ' + /^[^.!?\n]*/.exec(t.slice(at + 3))[0].slice(0, 15)) ? w : '내회전';
    });
  }
  L.HEARD = [['내외반 운동', '내회전 운동'], ['스페이스 스쿼트', '스플릿 스쿼트'], ['원 온 레이크 데드리프트', '원 레그 데드리프트'], ['카프레제', '카프 레이즈']];   // AI 정리에 본보기로 알려 준다

  // ---------- 풀어서 한 말로 운동 찾기 ----------
  // 선생님이 말로 고칠 때는 목록의 이름이 아니라 "누워서 밴드로 내회전", "막대기 잡고 서서 골반 돌리기"처럼 말한다.
  // 그런 말을 목록에서 쓰는 낱말로 바꾼 뒤(PLAIN), 드문 낱말이 많이 맞는 운동부터 고른다
  var PLAIN = [
    [/프리[치찌](?!\s?(?:컬|머신|벤치))/g, ' 브릿지 '], [/[헤해벨][비빅픽][크스]?(?=\s?(?:로테이|회전|돌리))/g, ' 골반 '],
    [/(?:옆으로|모로)\s?(?:누[워운우웠]|눕)[가-힣]*|사이드\s?라잉/g, ' 사이드라잉 '], [/엎드[리려린렸][가-힣]*|엎드(?:립|릴)[가-힣]*|배\s?깔고/g, ' 프론 '], [/(?:똑바로\s|바로\s|등\s?대고\s)?(?:드러)?(?:누(?:워|운|우[세시셨실신십]|웠|울)[가-힣]*|눕[가-힣]+)(?:\s?자세)?/g, ' 수파인 '],
    [/(?:한쪽|반|한)\s?무릎(?:을|만)?\s?(?:꿇|세우)[가-힣]*|하프\s?닐링/g, ' 하프닐링 '], [/무릎(?:을)?\s?꿇[가-힣]*|톨\s?닐링/g, ' 닐링 '], [/네\s?발(?:\s?기기)?(?:\s?자세)?(?:로|에서)?(?=\s|$)/g, ' 쿼드러페드 '],
    [/(?:의자에\s|벤치에\s)?앉(?:아서?|은|고|으[세시]|습|을)[가-힣]*(?:\s?자세)?/g, ' 시티드 '], [/일어나[가-힣]*|(?:일어)?(?:서서|선\s?자세)(?:로|에서)?(?=\s|$)|입식/g, ' 스탠딩 '], [/매달[리려린][가-힣]*/g, ' 행잉 '],
    [/(?:한\s?쪽?\s?|외\s?)(?:다리|발)(?:로|씩|으로)?(?=\s|$)|싱글\s?레그|원\s?레그|싱글\s?렉/g, ' 싱글레그 '], [/한\s?쪽?\s?(?:팔|손)(?:로|씩|으로)?(?=\s|$)|원\s?암|싱글\s?암/g, ' 원암 '],
    [/막대기?(?:를|로)?(?=\s|$)|스틱(?:으로|을)?(?=\s|$)/g, ' 스틱 '], [/메디(?:슨|씬|신)?\s?볼|엠비(?=\s)|(?:^|\s)mb(?=\s)/gi, ' 메디신볼 '], [/짐\s?볼|스위스\s?볼/g, ' 스위스볼 '],
    [/안\s?(?:쪽)?(?:으로)?\s?(?:돌[리려][가-힣]*|회전)|인터널\s?로테이[션숀]/g, ' 내회전 '], [/(?:바깥|밖)\s?(?:쪽)?(?:으로)?\s?(?:돌[리려][가-힣]*|회전)|익스터널\s?로테이[션숀]/g, ' 외회전 '], [/돌리[기는]|로테이[션숀]|트위스트|턴(?=\s|$)/g, ' 회전 '],
    [/(?:발)?뒤?꿈치(?:를)?\s?(?:들|올리)[가-힣]*|까치발(?:\s?들기)?/g, ' 카프 레이즈 '], [/허벅지\s?안쪽|다리\s?(?:를\s?)?(?:모으|모아|오므)[가-힣]*/g, ' 이너타이 '], [/허벅지\s?(?:바깥쪽?|옆쪽?)|다리\s?(?:를\s?)?(?:벌리|벌려)[가-힣]*/g, ' 아우터타이 '],
    [/다리\s?(?:를\s?)?(?:뒤로\s?)?(?:접|굽히|구부리)[가-힣]*/g, ' 레그 컬 '], [/다리\s?(?:를\s?)?(?:펴|피)(?:는|기)/g, ' 레그 익스텐션 '], [/다리로\s?미(?:는|기)/g, ' 레그 프레스 '], [/가슴\s?미(?:는|기)/g, ' 체스트 프레스 '], [/엉덩이\s?(?:를\s?)?(?:들|올리)(?:기|는|고)?/g, ' 글루트 브릿지 '], [/벽\s?(?:을\s?|에\s?)?(?:짚고|밀고|기대고)?\s?(?:뛰|달리)[가-힣]*/g, ' 월 러닝 '],
    [/티\s?스파인|(?:^|\s)t\s?스파인|[쏘소토떠써]라[식씩]/gi, ' 흉추 '], [/펠[비빅픽][크스]?/g, ' 골반 '], [/힙(?=\s?[내외]?회전)/g, ' 고관절 '], [/스모/g, ' 와이드 '], [/스트레[칭치]/g, ' 스트레치 '], [/푸[시쉬]\s?업|팔굽혀\s?펴기/g, ' 푸쉬업 '], [/브리지/g, ' 브릿지 '], [/스쿼드|스퀏|스커트/g, ' 스쿼트 '], [/데드\s리프트/g, ' 데드리프트 '], [/레이[지스](?=\s|$)/g, ' 레이즈 '], [/버드\s?(?:독|도그|덕)/g, ' 버드독 '], [/데드\s?벅|데드\s?버그/g, ' 데드버그 ']
  ];
  // 이름을 찾는 데 쓰지 않는 말
  var FIT_SKIP = /^(?:그거|이거|저거|그건|이건|그게|이게|그것|이것|운동|동작|자세|포지션|엑서사이즈|하는|하던|했던|하고|하면서|해서|한|거|거야|거예요|거에요|건데|걸로|것|기계|기구|방금|아까|오늘|잡고|들고|차고|끼고|대고|놓고|이름|이름은|위드|플러스|앤|그리고|그냥|좀|아|어|음|네|예|그|이|저|양쪽|양|왼쪽|오른쪽|각각|씩|정도|with|and|the|of|on|a|우리|상태|상태에서|할게요|하겠습니다|합니다|해요|했어요|했습니다|했어|입니다|이야|야|요)$/;
  var FIT_JOSA = /(?:이라고|라고|이랑|에서|으로|하는|하기|하고|했고|이고|이야|이에요|예요|입니다|은|는|이|가|을|를|도|로|에|의|요|야)$/;
  var _fit = null;
  function fitToks(t, row, all) {
    t = ' ' + heardAs(koWords(t), all).replace(/[“”"'‘’.,!?~()\/+·:;\-]+/g, ' ') + ' ';
    PLAIN.forEach(function (p) { t = t.replace(p[0], p[1]); });
    return t.split(/\s+/).map(function (w) {
      if (!w || FIT_SKIP.test(w)) return '';
      if (/^\d+[가-힣a-z]*$/i.test(w)) return row || (_fit && _fit.df[U.norm(w)]) ? U.norm(w) : '';   // 숫자는 횟수나 무게다. 이름에 든 숫자(4포인트, 90/90)만 남긴다
      var k = U.norm(w), b; if (!_fit || _fit.df[k]) return k;
      b = w.replace(FIT_JOSA, ''); if (b !== w && (b.length > 1 || _fit.df[U.norm(b)])) { if (FIT_SKIP.test(b)) return ''; k = U.norm(b); }
      return k;
    }).filter(Boolean);
  }
  // 목록 이름의 낱말마다 무게를 매겨 둔다: 드문 낱말(내회전)이 흔한 낱말(밴드, 스쿼트)보다 많은 것을 알려 준다. 배운 이름이 바뀌면 다시 만든다
  function fitIndex() {
    var ex = L.exList(); if (_fit && _fit.of === ex) return _fit;
    _fit = null;
    var df = Object.create(null), rows = ex.map(function (x) { return { x: x, w: fitToks(x.n, true) }; }), n = rows.length + 1;
    rows.forEach(function (r) { var o = {}; r.w.forEach(function (w) { if (!o[w]) { o[w] = 1; df[w] = (df[w] || 0) + 1; } }); });
    function idf(w) { return Math.log(n / ((df[w] || 4) + 0.5)); }
    rows.forEach(function (r) { r.s = r.w.map(soundOf); r.j = r.s.join(''); r.v = r.w.map(idf); r.sum = r.v.reduce(function (a, b) { return a + b; }, 0) || 1; });
    return (_fit = { of: ex, df: df, rows: rows, idf: idf, from: ex.map(function (x) { return x.n; }).indexOf(NEW_FROM) });
  }
  // 함께 든 소리의 수로 어림한 가장 큰 값. 이것이 min 에 못 미치면 글자를 하나씩 견줄 것도 없다(목록 전체와 견주는 시간이 열 배쯤 줄어든다)
  function mayBe(a, b, min) {
    var m = Math.max(a.length, b.length), n = 0, c = Object.create(null), i; if (Math.min(a.length, b.length) < min * m) return false;
    for (i = 0; i < a.length; i++) c[a[i]] = (c[a[i]] || 0) + 1;
    for (i = 0; i < b.length; i++) if (c[b[i]] > 0) { c[b[i]]--; n++; }
    return n >= min * m;
  }
  // text 로 말한 운동을 목록에서 찾는다, 잘 맞는 것부터 [{ x: 목록의 운동, v: 맞는 정도(1 안팎이면 확실하다) }]
  // o.near = 그 말의 앞뒤 글(자세나 도구를 따로 말해 둔 것을 본다: "매트에 누워 볼게요. 무릎 위에 밴드 걸어 드릴게요"), o.use = { 이름의 글자(L.nameKey): 0~1 } 이 센터에서 해 온 운동, o.n = 몇 개까지
  L.fitNames = function (text, o) {
    o = o || {}; var I = fitIndex(), T = fitToks(text, false, o.all), near = Object.create(null), use = o.use || {}, top = exExact(String(text || '').trim()), memo = [], out = [], seen = {}, raw = U.norm(koWords(text));
    if (!T.length && !top) return [];
    fitToks(o.near || '').forEach(function (w) { near[w] = 1; });
    var S = T.map(soundOf), W = T.map(I.idf), all = W.reduce(function (a, b) { return a + b; }, 0) || 1, one = S.join('');
    function like(i, s) { var m = memo[i] || (memo[i] = {}); return m[s] !== undefined ? m[s] : (m[s] = mayBe(S[i], s, 0.5) ? alike(S[i], s, 0.5) : 0); }
    I.rows.forEach(function (r) {
      var got = [], hit = 0, sup = 0, more = 0, v, w; if (!r.w.length) return;
      r.w.forEach(function (k, j) {
        var best = 0, at = -1;
        T.forEach(function (t, i) { var q = t === k ? 1 : k === '라잉' && (t === '수파인' || t === '프론') ? 0.96 : like(i, r.s[j]); if (q > best) { best = q; at = i; } });
        if (best >= 0.5) { var q1 = best === 1 ? 1 : (best - 0.3) / 0.7; hit += r.v[j] * q1; if (!(got[at] > q1)) got[at] = q1; } else if (near[k]) sup += r.v[j] * 0.8; else more = 1;
      });
      if (hit) { v = got.reduce(function (a, q, i) { return a + q * W[i]; }, 0) / all; w = (hit + sup) / r.sum; v = 2 * v * w / (v + w); } else v = 0;
      w = mayBe(one, r.j, 0.6) ? alike(one, r.j, 0.6) : 0; if (w >= 0.6) v = Math.max(v, (w - 0.1) / 0.9);   // 붙여 들렸거나 엉뚱한 데서 끊긴 말
      if (!more) T.forEach(function (t, i) { if (!(got[i] >= 0.5) && I.df[t]) more = 1; });
      if (r.x === top || w >= 0.85) more = 0;
      if (r.x === top) v = 2; else if (v) v += 0.12 * (use[L.nameKey(r.x.n)] || 0) + (r.x.lr || r.x.i >= I.from ? 0.05 : r.x.i < 130 ? 0.04 : 0);
      // 목록에 두 이름으로 있는 운동(와이드 스쿼트 · 스모 스쿼트)은 부른 쪽 이름으로 보인다
      if (v >= 0.3) out.push({ x: r.x, add: !!more && !(r.x.lr || r.x.i >= I.from || use[L.nameKey(r.x.n)]), v: v + r.x.n.split(/[\s()]+/).filter(function (w) { return w.length > 1 && raw.indexOf(U.norm(w)) >= 0; }).length * 0.002 });
    });
    out.sort(function (a, b) { return b.v - a.v || a.x.k.length - b.x.k.length || a.x.i - b.x.i; });
    return out.filter(function (c) { var k = L.nameKey(c.x.n); if (seen[k]) return false; return (seen[k] = 1); }).slice(0, o.n || 5);
  };

  // ---------- 말로 고치기 ----------
  // 트레이너가 카드를 보며 한 말(text)에서 바꿀 이름과 숫자를 찾는다. e = 그 카드의 운동, o = { near, use } (L.fitNames)
  // → { no: 하지 않았다고 말함, off: 이름이 틀렸다고만 하고 맞는 이름은 말하지 않음, add: 이 카드 말고 더 했다고 말한 운동의 이름, miss: 이름인 듯한 말을 알아듣지 못했다, say: 이름을 부른 말('' 이면 이름은 그대로), name, part, unit, known: 목록에 있는 이름, v: 맞는 정도, names: [달리 고를 목록의 운동], lit: 말한 그대로의 이름({ n, p, u }. 확신하지 못할 때만),
  //     sets: 바꿀 세트(숫자를 말하지 않았으면 null. at = 이 카드의 몇째 세트에서 왔는가, 새 세트는 -1. own = 그 세트를 짚어 말했다), full: 모두 몇 세트인지 말했다, hard: 숫자 이야기를 다 알아듣지 못했다, few: 세트 수만 말해 적을 숫자가 없다 }
  // 숫자는 다 알아들었을 때만 넣는다. "나머지", "부터", "빼고"처럼 어느 세트인지 가리키는 말이 하나라도 남으면 sets 를 비우고 hard 로 알린다(AI가 풀어 본다): 그럴듯하게 틀린 숫자는 그대로 저장되기 쉽다
  var FX_S = '(?:세트|셋트|sets?)', FX_END = '(?=[\\s.,!?;~…\\d\\u0002]|$)';
  // 숫자 바로 뒤에 붙는 말: 토씨(1)와 문장의 끝(2)
  var FX_TAIL = new RegExp('^((?:씩|정도|쯤|짜리|만|도|를|을|은|는|이|가|의|에는|에만|에서|에선|에|엔|때는|때|이랑|랑|과|와|으로|로|까지|부터|마다|밖에|요)*)((?:이고|고|이구|구|야|이야|예요|이에요|에요|입니다|인데|이었|였|이지|지|하고|했|하|해|임|맞)[가-힣]*)?' + FX_END);
  function fxRe(s) { return new RegExp('^(?:' + s + ')', 'i'); }
  var FX = {
    cnt: fxRe('(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|스무|열(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)?)\\s?(?:걸음|발짝|발자국|바퀴|왕복)(?:씩|정도|쯤)?' + FX_END),
    brk: /^[.,!?;~…]+/, and: fxRe('(?:하고|그리고|이고|그다음(?:에|엔|에는|은)?|그담에|하고서|했고)' + FX_END),
    rest: fxRe('나머지(?:\\s?\\u0002?(\\d+)?\\s?' + FX_S + ')?'), whole: fxRe('(?:첫\\s?' + FX_S + '|처음|\\u0002?1\\s?' + FX_S + ')\\s?부터\\s?(?:끝|마지막\\s?(?:' + FX_S + ')?)\\s?까지'),
    lastN: fxRe('(?:맨\\s?)?(?:마지막|막|끝|뒤쪽|뒤|나중)(?:에|의)?\\s?\\u0002?(\\d+)\\s?' + FX_S), last: fxRe('(?:맨\\s?)?(?:마지막|막)\\s?' + FX_S + '|막판(?=(?:은|는|에|에는|에만|엔|만)?(?:[\\s.,\\d]|$))|(?:맨\\s?)?마지막(?=(?:은|는|에|에는|에만|엔|만|도|이|으로)?(?:[\\s.,\\d]|$))'),
    firstN: fxRe('(?:맨\\s?)?(?:첫|처음|앞쪽|앞|초반)(?:에|의)?\\s?\\u0002?(\\d+)\\s?' + FX_S), first: fxRe('(?:맨\\s?)?(?:첫|처음)\\s?' + FX_S + '|(?:맨\\s?)?처음(?=(?:은|는|에|엔|에는|에만|만)?(?:[\\s.,\\d]|$))'),
    nth: fxRe('(\\d+)번째\\s?' + FX_S + '|(\\d+)번째(?=(?:은|는|만|에|엔|도|랑|이랑|하고|부터|까지)?\\s*(?:,\\s*)?(?:[\\d\\u0002]|$)|(?:은|는|만|에|엔|도|랑|이랑|하고|부터|까지)' + FX_END + ')'), nthx: fxRe('(?:맨\\s?)?(?:마지막|처음|첫)(?:에|으로)?\\s?(?:(?:한|했던|하는)\\s?(?:거|건|게|것|운동|동작)|운동|동작|종목|회차|수업|시간|날|주(?!세)|레슨|만남)[가-힣]*|\\d+번째(?:로\\s?(?:한|했|하는)[가-힣]*|\\s?(?:수업|운동|동작|종목|회차|시간|날|주|레슨|만남)[가-힣]*)'),
    from: fxRe('\\u0002?(\\d+)\\s?' + FX_S + '\\s?(?=부터|까지|때|에서|에선|에는|쯤에)'), each: fxRe('(?:매|각)\\s?' + FX_S + '(?:마다)?|' + FX_S + '\\s?(?:마다|당)|\\u0002?1\\s?' + FX_S + '\\s?(?:에|당)(?=\\s)'),
    ms: fxRe('(\\d+)\\s?분\\s?(?:(\\d+)\\s?초|반)'), w: fxRe('(\\d+(?:\\.\\d+)?)\\s?(킬로그램|킬로|키로|kg|파운드|lbs?)'), n: fxRe('(\\u0002?)(\\d+)\\s?' + FX_S), r: fxRe('(\\d+)\\s?(회|개|번)(?!째)'), t: fxRe('(\\d+(?:\\.\\d+)?)\\s?(초|분)'), at: fxRe('(\\d+(?:\\.\\d+)?)\\s?에\\s?(?=\\d)'),
    held: fxRe('\\d+\\s?개(?:를|씩)?\\s?(?:들|잡|쥐|끼|올려\\s?놓|놓)[가-힣]*'), sum: fxRe('(?:총|합쳐서?|도합|다\\s?해서|전부\\s?합쳐서?)' + FX_END), num: fxRe('(\\d+(?:\\.\\d+)?)'), nat: fxRe('(하나|둘|셋|넷|다섯|여섯)(?=(?:를|을|만|로|는|은|가)?' + FX_END + ')'),
    bare: fxRe('(?:맨몸|자중)(?:으로|만|이[가-힣]*)?' + FX_END + '|체중(?:으로|만)' + FX_END + '|(?:무게|중량)(?:는|은|를|을)?\\s?(?:없[가-힣]+|안\\s?(?:들|썼|쓰|달)[가-힣]*|빼고|빼(?:\\s?줘|\\s?주세요)?|지[워우][가-힣]*|삭제[가-힣]*|없애[가-힣]*)' + FX_END),
    topN: fxRe('세트\\s?(?:수|숫자|개수|갯수)(?:는|은|를|을|가|만|도|로)?|' + FX_S + '(?:는|은|를|을|가|만|도|로)?' + FX_END), topW: fxRe('(?:무게|중량|킬로수)(?:는|은|를|을|가|만|도)?' + FX_END), topR: fxRe('(?:횟수|개수|갯수|반복\\s?수)(?:는|은|를|을|가|만|도)?' + FX_END),
    neg: fxRe('(?:대신에?|말고|말구|아니고요?|아니라고?|아니구|아닌데|아니야|아니에요|아니예요|아닙니다|아니었[가-힣]*|아님)(?:는|요)?' + FX_END), hm: fxRe('아니(?:요|오|야)?' + FX_END), hm2: fxRe('(?:(?:아니[다요]?|아\\s?(?:맞다|참|차))(?:\\s(?:[그이]게|[그이]거)\\s?아니(?:고|구|라)요?)?|(?:[그이]게|[그이]거)\\s?아니(?:고|구|라)요?)' + FX_END),
    not: fxRe('(?:안|못)\\s?(했|하|함|한|할|해|됐|채|들|밀|버|진행|시[켰키])(?![리려렸린릴])[가-힣]*|다음(?:에|번에|\\s?시간에|\\s?주에)?(?:는|은)?\\s?(?:하기로|하자고|할|하려고|하겠|하는\\s?걸로|해야|넘[겼기긴])[가-힣]*(?:\\s?(?:했|거|것)[가-힣]*)?|(?:시범|설명)만?(?:\\s?(?:보[가-힣]*|했[가-힣]*|드[가-힣]*|한))?(?:\\s?(?:거|것)[가-힣]*)?(?=[\\s.,]|$)|없던\\s?(?:걸|거|것)로|없는\\s?(?:거|것|운동)[가-힣]*|하지(?:도|는)?\\s?(?:않|못)[가-힣]*|하진\\s?(?:않|못)[가-힣]*|(?:한|해\\s?본|했던)\\s?(?:적(?:이|도)?\\s?없|(?:거|게|것|운동)(?:이|은|가|는)?\\s?아[니닙닌])[가-힣]*'), exc: fxRe('(?:빼고|제외하고|제외하곤|제하고|빼놓고|제외|없이|안\\s?(?:쓰고|썼[가-힣]*|끼고|차고|걸고))(?:는|요)?' + FX_END),
    del: fxRe('(?:빼(?:\\s?(?:줘요?|주세요|주십시오|야\\s?[돼해][가-힣]*|자|기))?|뺐[가-힣]*|뺄[가-힣]*|지워[가-힣]*|지우[가-힣]*|삭제[가-힣]*|취소[가-힣]*|없애[가-힣]*|빠졌[가-힣]*|건너[뛰뛴][가-힣]*)' + FX_END),
    more: fxRe('(?:더\\s?추가[가-힣]*|(?:더|추가)(?:요|이?야|로|이고|예요|이에요|에요|입니다|인데요?|이?었[가-힣]*|였[가-힣]*|이?지요?|이?죠|이?네요?|이?거든요?)?|추가[했해하][가-힣]*)' + FX_END), up: fxRe('(?:올려|올렸|올릴|올림|높여|높였|늘려|늘렸|늘릴|늘었|증량)[가-힣]*|더?\\s?무겁게'), down: fxRe('덜(?:요|이야|이고|이에요|입니다|이었[가-힣]*)?' + FX_END + '|(?:낮춰|낮췄|낮출|낮추|내려|내렸|내릴|줄여|줄였|줄일|줄었|감량)[가-힣]*|더?\\s?가볍게'),
    chg: fxRe('(?:무게|중량|횟수|개수|갯수|숫자|세트(?:\\s?(?:수|숫자|개수))?)(?:를|을|만|도)?\\s?(?:더\\s?|확\\s?|좀\\s?|조금\\s?|살짝\\s?)?(?:올리|높이|늘리|키우|내리|낮추|줄이)기(?:만|로)?' + FX_END + '|(?:횟수|개수|갯수|숫자|세트(?:\\s?수)?)(?:는|은|를|을|만|도)?\\s?(?:지[워우]|삭제|없애|빼)[가-힣]*'), up2: fxRe('(?:올리|높이|늘리|키우)(?:고|는|자|기|면|게|도록|시|던|려)[가-힣]*'), down2: fxRe('(?:내리|낮추|줄이)(?:고|는|자|기|면|게|도록|시|던|려)[가-힣]*'),
    how: fxRe('더\\s?(?:깊|천천|낮|높|넓|좁|크|작|빨|빠|잘|세|강|편|쉽|어렵|힘)[가-힣]*'), odd: fxRe('\\u0003\\S*|점점|점차|차례로|드롭\\s?세트|피라미드|절반|반만|두\\s?배|빈\\s?(?:봉|바)(?:으로|로)?' + FX_END + '|부터|까지|마다|곱하기|이상(?:은|도|으로|씩)?' + FX_END + '|미만|몇\\s?' + FX_S), some: fxRe('몇\\s?(?:번|개|회|킬로)[가-힣]*'),
    deg: /^\d+(?:\.\d+)?\s?(?:도|센[치티]|cm|인치|단계?|칸|레벨)(?:로|에|에서|까지|의|짜리)?(?=[\s.,]|$)/i, word: /^[^\s\d.,!?;~…\u0002]+/
  };
  // 이름에 숫자가 든 목록의 운동(힙쓰러스트 1.5, 4포인트 로테이션)은 먼저 떼어 둔다: 그 숫자는 횟수도 무게도 아니다
  var _fxNum = null;
  function fxNamed(t) {
    var ex = L.exList(), hit = null; if (!_fxNum || _fxNum.of !== ex) _fxNum = { of: ex, l: ex.filter(function (x) { return /\d|세트|(?:^|\s)더\s/.test(x.n.replace(/\s*\(.*$/, '')); }).map(function (x) { return { x: x, re: new RegExp('(^|[^\\d가-힣a-z])' + x.n.replace(/\s*\(.*$/, '').replace(/[\s·-]+/g, '').split('').map(function (c) { return c.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }).join('[\\s·-]*') + '(?![\\d.])', 'i') }; }).sort(function (a, b) { return b.x.k.length - a.x.k.length; }) };
    _fxNum.l.some(function (r) { if (!r.re.test(t)) return false; hit = r.x; t = t.replace(r.re, '$1 '); return true; });
    return { t: t, x: hit };
  }
  function fxNorm(t) {
    var time = '\\d+\\s?분(?:\\s?(?:\\d+\\s?초|반))?|\\d+\\s?초';
    t = t.replace(/(?:열|스물|스무|서른|마흔|쉰)?\s?(?:한두|두세|두서너|서너|너댓|네댓|너덧|네다섯|다섯여섯|대여섯|예닐곱|일고여덟|여덟아홉)\s?(?=(?:개|번|회|세트|셋트|킬로|키로|초|분)(?!째))/g, ' \u0003')   // "열두세 개": 어림한 수는 넣지 않는다
      .replace(/(열|스물|스무|서른|마흔|쉰)?\s?(첫|한|두|세|네|다섯|여섯|일곱|여덟|아홉)?\s?번\s?째/g, function (a, x, y) { return x || y ? ' ' + ((x ? NAT_TEN[x] : 0) + (y === '첫' ? 1 : y ? NAT_ONE[y] : 0)) + '번째' : a; })
      .replace(/(첫|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열)째/g, function (a, y) { return ' ' + (y === '첫' ? 1 : y === '열' ? 10 : NAT_ONE[y]) + '번째'; }).replace(/(\d+)\s?번\s?째/g, '$1번째')
      .replace(/(^|\s)한\s(?=(?:쪽|다리|발|팔|손|무릎))/g, '$1한')
      .replace(/([일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?)(?=\s?(?:개|번))/g, function (a) { var n = sinoToNum(a); return n == null ? a : n; })
      .replace(/(열|스물|스무)?\s?(한|두|세|네|다섯|여섯|일곱|여덟|아홉)?\s?(?=(?:세트|셋트))/g, function (a, x, y) { return x || y ? ' \u0002' + ((x ? NAT_TEN[x] : 0) + (y ? NAT_ONE[y] : 0)) : a; });   // \u0002 = "두 세트"처럼 수를 센 말. "2세트"는 둘째 세트일 수도 있다
    t = t.replace(/([일이삼사오육칠팔구십백]+|\d+)\s?점\s?([영공일이삼사오육칠팔구]|\d)(?=\s?(?:킬로|키로|kg|파운드))/g, function (a, x, y) { var p = /\d/.test(x) ? +x : sinoToNum(x), q = /\d/.test(y) ? +y : SINO[y]; return p == null ? a : ' ' + p + '.' + q; })
      .replace(/((?:열|스물|스무|서른|마흔|쉰)(?:하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?)(?=\s\u0002|\s?$)/g, function (a) { var ten = /^(?:열|스물|스무|서른|마흔|쉰)/.exec(a)[0], one = a.slice(ten.length); return String(NAT_TEN[ten] + (one ? NAT_ONE[one] : 0)); });
    t = L.koNum(t.replace(/(^|\s)(한|두|세)\s?시간/g, function (a, p, x) { return p + NAT_ONE[x] + '시간'; }).replace(/(^|\s)반\s?시간/g, '$130분')).replace(/(\d+)\s?시간(?:\s?(?:(\d+)\s?분|(반)(?=[\s.,]|$)))?/g, function (a, h, m, b) { return +h * 60 + (m ? +m : b ? 30 : 0) + '분'; }).replace(/(\d+)\s?(킬로그램|킬로|키로|kg)\s?반(?=[\s.,]|$)/g, '$1.5$2').replace(/(\d+)\s?(?:세트|셋트)\s?째/g, '$1번째 세트');
    // 쉬는 시간과 늦은 시간은 운동의 숫자가 아니다
    return t.replace(new RegExp('(?:' + time + ')\\s?(?:정도|간|만|씩|동안)?\\s?(?:휴식|쉬|쉰|쉴|쉽)[가-힣]*', 'g'), ' ').replace(new RegExp('(?:쉬는\\s?(?:시간|텀|건|거)|휴식(?:\\s?시간)?|세트\\s?(?:사이|간격|간)|인터벌)(?:은|는|을|를|이|도|에|엔)?\\s?(?:각각|다|모두)?\\s?(?:' + time + ')[가-힣]*', 'g'), ' ')
      .replace(new RegExp('(?:' + time + ')\\s?(?:정도|쯤)?\\s?(?:늦|일찍|먼저|전에|뒤에|후에|남[아았은])[가-힣]*', 'g'), ' ');
  }
  // 말을 차례대로 조각낸다. 숫자에 관한 조각에는 b(앞 조각과의 사이: 0 이어짐 · 1 하고/이고 · 2 쉼표나 문장 끝)와 x(그 사이의 말)를 적는다
  function fxLex(t) {
    var out = [], s = t, m, bd = 2, gap = [], tail;
    function put(k, o) {
      var it = Object.assign({ k: k, b: bd, x: gap.join(' '), p: '', end: '' }, o); s = s.slice(m[0].length);
      if (/^(?:sel|w|r|t|n|num|all)$/.test(k) && (tail = FX_TAIL.exec(s))) { it.p = tail[1] || ''; it.end = tail[2] || ''; s = s.slice(tail[0].length); }
      else if (/^(?:w|r|t|n|num)$/.test(k) && /^[가-힣a-z]/i.test(s)) { it.k = /^(?:월|세|살|학년|층|호|시|년|일|주|도|센[치티]|cm|인치|단|칸|레벨)/i.test(s) ? 'x' : 'odd'; it.dig = true; it.t = (m[0] + /^\S+/.exec(s)[0]).trim(); s = s.replace(/^\S+/, ''); }   // "3개월", "50세"
      out.push(it); if (it.k === 'x') { gap.push(it.t); return; }
      bd = it.end ? 1 : 0; gap = [];
    }
    function is(k) { return (m = FX[k].exec(s)); }
    while ((s = s.replace(/^\s+/, ''))) {
      if (is('brk')) { s = s.slice(m[0].length); bd = 2; out.push({ k: 'brk', b: 2 }); }
      else if (is('chg') || is('cnt')) put('odd');   // "무게 올리기 10킬로": 10킬로를 올렸는지 10킬로로 올렸는지 알 수 없다. "횟수 지워 줘"도 그대로 둔다
      else if (!bd && !gap.length && out.length && /^(?:w|r|t|n|num)$/.test(out[out.length - 1].k) && (is('up2') || is('down2'))) put(/^(?:올|높|늘|키)/.test(m[0]) ? 'up' : 'down', { t: m[0] });   // "5킬로 올리고"
      else if (is('whole') || is('each')) put('all', { each: !/부터/.test(m[0]) });
      else if (is('rest')) put('sel', { s: 'rest', n: m[1] ? +m[1] : 0 });
      else if (is('nthx')) { out.push({ k: 'x', t: m[0], junk: true }); s = s.slice(m[0].length); }
      else if (is('lastN')) put('sel', { s: 'last', n: +m[1], cnt: true });
      else if (is('last')) put('sel', { s: 'last', n: 1 });
      else if (is('firstN')) put('sel', { s: 'first', n: +m[1], cnt: true });
      else if (is('first')) put('sel', { s: 'first', n: 1 });
      else if (is('nth')) put(+(m[1] || m[2]) > 20 || +(m[1] || m[2]) < 1 ? 'odd' : 'sel', { s: 'nth', n: +(m[1] || m[2]) });
      else if (is('from')) put('sel', { s: 'nth', n: +m[1] });
      else if (is('deg')) { out.push({ k: 'x', t: m[0], dig: true }); s = s.slice(m[0].length); }
      else if (is('held')) { out.push({ k: 'x', t: m[0], junk: true }); s = s.slice(m[0].length); }
      else if (is('ms')) put('t', { v: +m[1] * 60 + (m[2] ? +m[2] : 30), u: 'sec' });
      else if (is('w')) put('w', { v: /파운드|lb/i.test(m[2]) ? Math.round(parseFloat(m[1]) * 4.536) / 10 : parseFloat(m[1]) });
      else if (is('n')) put('n', { v: +m[2], nat: !!m[1] });
      else if (is('r')) put('r', { v: +m[1], bun: m[2] === '번' });
      else if (is('t')) put('t', { v: parseFloat(m[1]), u: m[2] === '분' ? 'min' : 'sec' });
      else if (is('at')) put('w', { v: parseFloat(m[1]), at: true });
      else if (is('num')) put('num', { v: parseFloat(m[1]) });
      else if (is('nat')) put('num', { v: NAT_ONE[m[1]], nat: true });
      else if (is('bare')) put('bare');
      else if (is('topN')) put('top', { f: 'n' });
      else if (is('topW')) put('top', { f: 'w' });
      else if (is('topR')) put('top', { f: 'r' });
      else if (is('some') || is('how')) { out.push({ k: 'x', t: m[0], junk: true }); gap.push(m[0]); s = s.slice(m[0].length); }
      else if (is('odd')) put('odd');
      else if (is('sum')) put('sum');
      else if (is('hm') && bd === 2 && !gap.length && s.length > m[0].length && !out.some(function (x) { return x.k !== 'brk'; })) { s = s.slice(m[0].length); }   // "아니, 12개"
      else if (is('hm2') && s.length > m[0].length && out.some(function (x) { return x.k !== 'brk'; })) put('neg', { hm: true, b: 0, x: '' });   // "12개, 아니 15개", "런지, 아니 레그 프레스": 바로 앞에서 한 말을 고친 것이다
      else if (is('neg')) { put('neg'); }
      else if (is('not')) put('not', { v: m[1] || '했', go: /고$/.test(m[0]) });
      else if (is('exc')) put('exc', { t: m[0] });
      else if (is('del')) put('del');
      else if (is('up')) put('up', { t: m[0] });
      else if (is('down')) put('down', { t: m[0] });
      else if (is('more')) put('more', { t: m[0] });
      else if (is('and')) { s = s.slice(m[0].length); bd = Math.max(bd, 1); out.push({ k: 'brk', b: 1 }); }
      else if (is('word')) { if (/[가-힣a-z]/i.test(m[0])) { out.push({ k: 'x', t: m[0] }); gap.push(m[0]); } s = s.slice(m[0].length); }
      else s = s.slice(1);
    }
    return out;
  }
  // 조각에서 바꿀 세트를 만든다. cur = 지금 세트 [{ w, r, at }], cu = 지금 단위 → { any: 숫자 이야기가 있었다, hard, few, sets, unit }
  var FX_FILL = /^(?:정도|쯤|좀|또|다시|그냥|추가로|만|은|는|을|를|거|걸|건|걸로|거로|것|에|각각|각|양쪽|양쪽으로)?$/, FX_TEMPO = /^(?:동안|간)?(?:내리|내려|내렸|올리|올려|올렸|올라|버티|버텼|버텨|버틴|멈|정지|유지|홀드|잡|들고|간격|템포)/, FX_VAL = /^(?:w|r|t|n)$/, FX_SHORT = /^[채들밀버]$/;   // "못 채웠어", "못 버텼어": 하지 않은 것이 아니라 덜 한 것이다
  function fxSets(seq, cur, cu) {
    var out = { any: false, hard: false, few: false, full: false, sets: null, unit: cu }, a, i, j, c, d, k, gs = [], g, more = [], less = 0, gone = [], tot = null, totAt = -1, opAt = -1, rest = false, op = null;
    function bad() { out.any = out.hard = true; return out; }
    function near(x) { return !!x && x.b === 0 && (x.x || '').split(' ').every(function (w) { return FX_FILL.test(w); }); }
    function has(p, re) { return re.test(p || ''); }
    function word(it) { var q = seq[seq.indexOf(it) + 1]; return q && q.k === 'x' ? q.t : ''; }
    function drop(it) { a.splice(a.indexOf(it), 1); }
    seq = seq.filter(function (x) { return x.k !== 'gone'; }); a = seq.filter(function (x) { return x.k !== 'x' && x.k !== 'brk'; });
    // 1) "세트 수는 4개", "무게는 25", "25에 10": 단위 없이 말한 수
    for (i = 0; i < a.length; i++) {
      c = a[i]; d = a[i - 1];
      if (c.k === 'num') {
        if (d && d.k === 'top' && near(c)) c.k = d.f; else if (d && d.hm && a[i - 2] && FX_VAL.test(a[i - 2].k)) { c.k = a[i - 2].k; c.u = a[i - 2].u; } else if (d && d.at && c.b === 0) c.k = 'r'; else if (a[i + 1] && a[i + 1].k === 'n' && near(a[i + 1]) && c.v >= 3 && c.v <= 100 && !(d && d.k === 'r' && c.b < 2)) c.k = 'r'; else if (c.nat && !(a[i + 1] && near(a[i + 1]) && /^(?:more|not|del|exc|down|up)$/.test(a[i + 1].k))) { a.splice(i--, 1); continue; } else c.k = 'odd';
        if (c.k !== 'w' && c.v % 1) c.k = 'odd';
      } else if (c.k === 'r' && d && d.k === 'top' && d.f === 'n' && near(c)) { if (c.v > 6 || has(c.p, /씩/)) c.k = 'odd'; else { c.k = 'n'; c.nat = true; } }
    }
    // 2) "세 번": 횟수인가 세트 수인가
    a.slice().forEach(function (x) {
      if (x.k !== 'r' || !x.bun) return; var p = a[a.indexOf(x) - 1], q = a[a.indexOf(x) + 1];
      if (q && q.k === 'more' && near(q)) x.k = 'n'; else if (has(x.p, /씩/)) return;
      else if (p && /^[rt]$/.test(p.k) && near(x)) { x.k = 'n'; x.nat = true; } else if (x.v >= 6 || (q && q.k === 'n' && near(q))) return; else if (x.v === 1) drop(x); else x.k = 'odd';
    });
    // "덤벨 5킬로 두 개", "원판 10킬로 두 개": 도구의 개수다. 원판은 모두 얼마인지 알 수 없다
    if (seq.some(function (x) { return x.k === 'x' && /덤벨|케틀벨|아령|원판|플레이트/.test(x.t); }) && a.some(function (x) { return x.k === 'w'; })) {
      if (a.some(function (x) { return x.k === 'r' && x.v <= 2 && !has(x.p, /씩/); }) && seq.some(function (x) { return x.k === 'x' && /원판|플레이트/.test(x.t); })) return bad();
      a = a.filter(function (x) { return !(x.k === 'r' && x.v <= 2 && !has(x.p, /씩/)); });
    }
    // 3) "3초 내리고", "10초 버티기": 횟수를 세는 운동의 빠르기는 적는 칸이 없다
    a.slice().forEach(function (x) {
      if (x.k !== 't') return; var q = a[a.indexOf(x) + 1], v = q && /^(?:up|down)$/.test(q.k) && near(q);
      if (!v && !FX_TEMPO.test(word(x))) return;
      if (a.some(function (y) { return y.k === 'r'; })) { drop(x); if (v) drop(q); } else if (cu === 'rep') x.k = 'odd'; else if (v) drop(q);
    });
    // 4) 말고 · 아니고 · 아니라: 바로 앞에서 말한 숫자 가운데, 뒤에서(뒤에 말이 없으면 그 앞에서) 다시 말한 것만 버린다. 이름을 두고 한 말이면 여기서는 보지 않는다
    for (i = 0; i < a.length; i++) {
      if (a[i].k !== 'neg') continue;
      c = a[i]; j = i - 1; d = a[j];
      if (c.hm) {   // "12개, 아니 15개씩 3세트": 뒤에서 다시 말한 것만 버린다. 다시 말한 것이 없으면 말버릇이다
        var nx = a[i + 1], fam = {}, old = [], kind = function (x) { return /^(?:w|bare)$/.test(x.k) ? 'w' : /^[rt]$/.test(x.k) ? 'r' : x.k === 'n' ? 'n' : ''; }, past = a.slice(0, i);
        if (nx && (nx.k === 'sel' ? past.some(function (x) { return x.k === 'sel'; }) : past.length && /^(?:not|del|exc|more|up|down)$/.test(past[past.length - 1].k))) return bad();   // "마지막 세트는 못 했어, 아니 10개 했어": 무엇을 고친 것인지 모른다
        for (k = i + 1; a[k] && (a[k].k === 'top' || (kind(a[k]) && !fam[kind(a[k])])); k++) if (kind(a[k])) fam[kind(a[k])] = 1;
        if (k > i + 1 && a[k] && /^(?:more|up|down)$/.test(a[k].k) && past.some(function (x) { return kind(x) === kind(a[k - 1]); })) return bad();   // "3세트, 아니 한 세트 더": 세 세트인지 네 세트인지 모른다
        while (past.length && Object.keys(fam).some(function (q) { return past.some(function (x) { return kind(x) === q; }); })) {
          d = past.pop(); if (d.k !== 'top' && !kind(d)) return bad();
          if (fam[kind(d)]) { delete fam[kind(d)]; old.push(d); }
        }
        if (nx) { d = old[old.length - 1]; nx.b = d ? d.b : 2; nx.x = d ? d.x : ''; if (d) out.any = true; }   // 새로 말한 것이 버린 말의 자리에 들어간다
        a = a.filter(function (x) { return x !== c && old.indexOf(x) < 0; }); i -= old.length + 1; continue;
      }
      if (!d || c.b !== 0 || c.x || !/^(?:w|r|t|n|sel|bare)$/.test(d.k)) { c.name = true; a.splice(i--, 1); continue; }
      var run = [d], to = i + 1, kin = {}, was = {}; c.num = true; out.any = true;
      while (d.k !== 'sel' && a[j].b === 0 && !a[j].x && j > 0 && FX_VAL.test(a[j - 1].k)) run.push(a[--j]);
      while (to < a.length && a[to].k !== 'neg') kin[a[to++].k] = 1;
      a.slice(0, j).forEach(function (x) { was[x.k] = 1; });
      k = Object.keys(kin).some(function (q) { return /^(?:w|r|t|n|sel|bare)$/.test(q); }) ? kin : was;
      var cut = run.filter(function (x) { return k[x.k] || (/^(?:w|bare)$/.test(x.k) && (k.w || k.bare)) || (/^[rt]$/.test(x.k) && (k.r || k.t)); }); if (!cut.length) return bad();
      a = a.filter(function (x) { return x !== c && cut.indexOf(x) < 0; }); i = Math.max(-1, i - cut.length - 1);
      if (a[i + 1] && !cut.some(function (x) { return x.b; })) a[i + 1].b = Math.min(a[i + 1].b, 1);
    }
    a = a.filter(function (x) { return !(x.k === 'top' || (/^(?:not|del|exc|up|down)$/.test(x.k) && !a.some(function (y) { return FX_VAL.test(y.k) || /^(?:sel|odd|sum|more|bare|all)$/.test(y.k) || (y.k === 'top' && y.f === 'n'); }))); });
    if (!a.length) return out;
    var ww = a.filter(function (x) { return x.k === 'w'; }), wx = seq.filter(function (x) { return x.k === 'x'; }).map(function (x) { return x.t; }).join(' ');
    if (ww.length > 1 && (/원판|플레이트|양쪽|한쪽|양손|한\s?손|(?:^|\s)(?:빈\s?)?(?:봉|바)(?:는|은|만|가|이|\s|$)/.test(wx) || ww.slice(1).some(function (x) { return /(?:해서|합|더해|포함|까지)/.test(x.x); }))) return bad();
    if (ww.some(function (x) { return /씩/.test(x.p) && /(?:양쪽|한쪽|양\s?옆|양\s?사이드)/.test(x.x); }) && /원판|플레이트|끼[우웠워]|꽂|달[았고]/.test(wx)) return bad();
    if (ww.length && (cu === 'min' || a.some(function (x) { return x.k === 't' && x.u === 'min'; }) || /(?:^|\s)(?:뛰|뛴|달리|달렸|걷|걸었|거리|탔|타고)/.test(wx))) return bad();   // "2킬로 뛰었어": 무게가 아니라 거리다
    if (cur.length > 1 && a.length === 1 && a[0].k === 'r' && !has(a[0].p, /씩/) && /전부|모두|다\s/.test(wx + ' ') && a[0].v === cur.reduce(function (n, x) { return n + (x.r || 0); }, 0)) return bad();   // "전부 45개": 모두 더한 수
    // 5) "1세트 10개, 2세트 12개, 3세트 8개": 차례를 말한 것이다. 센 말("두 세트")은 아니다
    var ns = a.filter(function (x) { return x.k === 'n'; });
    // "1세트 15개, 2세트 12개"는 세트 셋인 카드에서는 차례인지 세트 수인지 알 수 없다
    if (ns.length > 1 && ns.every(function (x, q) { var y = a[a.indexOf(x) + 1]; return !x.nat && !x.end && x.v === ns[0].v + q && y && /^(?:w|r|t|bare)$/.test(y.k) && !/(?:로|밖에)/.test(x.p); }) && a.indexOf(ns[0]) === 0 && (ns[0].v === 1 || ns[ns.length - 1].v <= cur.length)) { if (cur.length !== ns.length && cur.length === ns.reduce(function (n, x) { return n + x.v; }, 0)) return bad(); ns.forEach(function (x) { x.k = 'sel'; x.s = 'nth'; x.n = x.v; }); }
    // 6) 어느 세트의 무엇인지 묶는다
    function open(s, each) { if (g && (g.has || g.sel)) gs.push(g); g = { sel: s, each: each, w: null, r: null, t: null, u: '', n: null, bare: false, dw: 0, dr: 0, has: false, it: [] }; op = null; }
    open(null);
    for (i = 0; i < a.length; i++) {
      c = a[i]; d = a[i + 1]; var on = near(d) ? d.k : '';
      if (c.k === 'odd') return bad();
      if (c.k === 'all') { open(null, c.each); continue; }
      if (c.k === 'sum') { if (!d || d.k !== 'n' || d.b) return bad(); continue; }
      if (c.k === 'sel') {
        if (on === 'more' && c.cnt) { more.push({ n: c.n }); op = more[more.length - 1]; opAt = i; i++; continue; }   // "마지막에 한 세트 더"
        if (d && d.b === 0 && d.k === 'not') { if (/(?:^|\s)(?:제대로|잘|끝까지|다|전부|완전히|완벽[가-힣]*)(?=\s|$)/.test(d.x) || FX_SHORT.test(d.v)) return bad(); gone.push(c); i++; continue; }
        if (on === 'del') { gone.push(c); i++; continue; }
        if (on === 'exc') { i++; if (a.length === 2 && /^(?:빼|제)[^는]*$/.test(d.t) && /^(?:[했한해하][가-힣]*)?$/.test(seq.slice(seq.indexOf(d) + 1).map(function (x) { return x.t || ''; }).join(''))) { gone.push(c); continue; } c.exc = true; }   // "마지막 세트는 빼고"로 끝난 말은 그 세트를 빼라는 말이다
        if (!d && c.s === 'nth' && (/^까지/.test(c.p) || (c.p === '에서' && /^(?:멈|끝|그만|중단|마무리|포기)/.test(word(c)))) && !g.has && !g.sel && a.length === 1) { tot = c.n; totAt = i; continue; }   // "두 세트까지만 했어"
        if (!d && c.s === 'first' && c.p === '만' && !g.has && !g.sel && a.length === 1 && c.n < cur.length && /^[했한]/.test(word(c))) { tot = c.n; totAt = i; continue; }   // "처음 두 세트만 했어"
        if (c.s === 'rest') rest = true;
        if (g.sel && !g.has && !c.exc && !g.sel[g.sel.length - 1].exc && c.s !== 'rest') g.sel.push(c); else open([c]);
        continue;
      }
      if (c.k === 'more') { if (d && d.k === 'n' && d.b < 2 && /^(?:[했한해하][가-힣]*)?$/.test(d.x)) { more.push({ n: d.v }); opAt = i; i++; continue; } return bad(); }   // "추가로 한 세트", "더 했어 한 세트"
      if (c.k === 'up' || c.k === 'down') { if (d && FX_VAL.test(d.k) && d.b === 0 && /[서고]$/.test(c.t)) continue; return bad(); }   // "올려서 25킬로"
      if (/^(?:not|del|exc)$/.test(c.k)) return bad();
      if (c.k === 'bare') {
        if (op && c.b === 0) { op.bare = true; continue; }
        if (g.w != null) return bad(); g.bare = g.has = true; g.it.push(c); continue;
      }
      // 여기부터 숫자다: 뒤에 붙은 말(더 · 덜 · 못 · 빼 · 올려 · 낮춰)로 뜻이 달라진다
      var sign = 0, all1 = has(c.p, /로$/) || has(c.p, /로만$/);
      if (/(?:[했였]나|던가|는지|려나)요?$/.test(c.end || word(c))) return bad();   // "12개 했나 15개 했나"
      if (c.p === '에서' && /^[rt]$/.test(c.k) && !g.sel && cur.length > 1 && /^(?:멈|끝|그만|중단|마무리|포기)/.test(word(c))) return bad();   // "8개에서 멈췄어": 마지막 세트만인지 모두인지 모른다
      if (has(c.p, /까지|부터|마다/) && !(/^[rt]$/.test(c.k) && c.p === '까지만' && (g.sel || cur.length < 2))) return bad();   // "마지막 세트는 8개까지만 했어"
      if (on === 'more') { sign = 1; if (a[i + 2] && near(a[i + 2]) && /^(?:up|down)$/.test(a[i + 2].k)) { if (a[i + 2].k === 'down') sign = -1; d = a[i + 2]; a.splice(i + 1, 1); } }
      else if (on === 'up') sign = 1; else if (on === 'down') sign = -1;
      else if (on === 'not' && c.k === 'n' && FX_SHORT.test(d.v)) return bad();
      else if (on === 'not' || (d && d.k === 'not' && d.b === 0 && has(c.p, /밖에/))) { if (has(c.p, /밖에/)) { i++; } else sign = -1; }
      else if (on === 'del' && c.k === 'n') sign = -1; else if (on === 'del' || on === 'exc') return bad();
      if (!sign && c.k === 'w' && /^(?:은|는|엔|에는|에선|때는|짜리는|짜리는요)/.test(c.p) && d && /^[rt]$/.test(d.k) && d.b < 2 && !g.sel && !c.x.match(/무게|중량/)) {
        var mine = cur.map(function (x, q) { return x.w === c.v ? q : -1; }).filter(function (q) { return q >= 0; });
        if (!mine.length && cur.length) return bad(); if (mine.length && mine.length < cur.length) { open([{ s: 'at', l: mine, p: '' }]); continue; }
      }
      if (sign) {
        i++;
        if (all1 && d.k !== 'more') sign = 0;   // "10킬로로 낮춰"
        else if (c.k !== 'n' && has(c.p, /씩/) && /[렸췄였]|^(?:올리|높이|늘리|키우|내리|낮추|줄이)/.test(d.t || '')) return bad();   // "5킬로씩 올렸어", "5킬로씩 올리면서": 세트마다 올려 간 것일 수도 있다
      }
      if (sign && c.k === 'n') {
        if (sign < 0) { less += c.v; opAt = i; continue; }
        op = { n: c.v }; more.push(op); opAt = i;   // "40킬로 한 세트 더": 바로 앞에 이어 말한 값은 새 세트의 것이다
        for (j = g.it.length - 1, k = c; j >= 0 && k.b === 0 && g.it[j].k !== 'n'; j--) { k = g.it[j]; op[k.k] = k.k === 'bare' ? true : k.v; if (k.k === 't') op.u = k.u; g[k.k] = k.k === 'bare' ? false : null; g.it.pop(); }
        g.has = g.it.length > 0; if (!g.has && g.sel) { if (g.sel.length > 1 || g.sel[0].s !== 'last' || g.sel[0].exc) return bad(); g.sel = null; }
        continue;
      }
      if (sign) {
        if (c.k === 't' || (c.k === 'r' && !g.sel) || g.each || !(c.v > 0)) return bad();
        g[c.k === 'w' ? 'dw' : 'dr'] += sign * c.v; g.has = true; op = null; continue;
      }
      if (op) { if (c.b === 0 && c.k !== 'n' && op[c.k] == null) { op[c.k] = c.v; if (c.k === 't') op.u = c.u; continue; } if (c.k !== 'n') return bad(); op = null; }
      if (c.k === 'n') {
        if (c.v < 1 || c.v > 20) return bad();
        if (d && d.b === 0 && /^(?:w|r|t|bare)$/.test(d.k) && has(c.p, /^(?:은|는|만|에|에는|에만|엔)/) && !c.end) c.part = true;   // "두 세트는 15개": 나머지 세트도 말해야 안다
        if (g.sel) { if (tot != null) return bad(); tot = c.v; totAt = i; c.b1 = g; continue; }
        if (g.n != null || (c.part && g.has)) open(null);
        if (!g.has && !c.part && d && d.b === 2) { if (tot == null) { tot = c.v; totAt = i; continue; } }
        g.n = c.v; g.part = !!c.part; g.at = i; g.has = true; g.it.push(c); continue;
      }
      if (g[c.k] != null || (c.k === 'r' && g.t != null) || (c.k === 't' && g.r != null) || (c.k === 'w' && g.bare)) {
        if (c.k === 'r' && g.r != null && /(?:오른|왼|반대)/.test(c.x)) { if (g.r === c.v) continue; return bad(); }   // "왼쪽 12개 오른쪽 12개"
        if (g.sel || g.t != null !== (c.k === 't') && (g.t != null || c.k === 't')) return bad();
        open(null);
      }
      if (g.sel && g.has && c.b && a[i].x && /(?:무게|중량|횟수|개수|갯수)/.test(c.x)) return bad();
      g[c.k] = c.v; if (c.k === 't') g.u = c.u; g.has = true; g.it.push(c);
    }
    open(null); gs = gs.filter(function (x) { if (!x.has && x.sel && x.sel[0].s === 'rest') return false; return true; });
    out.any = true;
    if (gs.some(function (x) { return !x.has; })) return bad();   // 어느 세트라고만 하고 무엇인지는 말하지 않았다
    // 7) 세트를 만든다
    var base = cur.map(function (x) { return { w: x.w, r: x.r, at: x.at }; }), free = gs.filter(function (x) { return !x.sel; }), sels = gs.filter(function (x) { return x.sel; }), list = null, len, vals = free.filter(function (x) { return x.w != null || x.r != null || x.t != null || x.bare || x.dw; });
    if (rest && free.length === 1 && free[0].n != null) { free[0].sel = [{ s: 'first', n: free[0].n, cnt: true, p: '' }]; free[0].n = null; sels.unshift(free[0]); free = vals = []; }   // "15개 두 세트, 나머지는 12개"
    if (vals.length > 1) list = free;
    else if (free.length > 1) { if (free.some(function (x) { return x.n != null && x !== vals[0]; }) && free.filter(function (x) { return x.n != null; }).length > 1) return bad(); free.forEach(function (x) { if (x !== vals[0] && x.n != null) { if (tot != null) return bad(); tot = x.n; totAt = x.at; } }); if (vals.length) free = vals; }
    if (free.some(function (x) { return x.part; }) && !list) return bad();
    if (list) {
      // "총 세 세트고 10개, 12개, 8개": 앞에서 말한 세트 수는 첫 값의 것이 아니라 모두 몇 세트인지다
      if (list[0].n != null && !list[0].part && list[0].it[0].k === 'n' && list[0].it.length > 1 && !list.slice(1).some(function (x) { return x.n != null; })) { if (list[0].n !== list.length) return bad(); list[0].n = null; }
      if (sels.length || gone.length || list.some(function (x) { return x.dw || x.dr || (x.w == null && x.r == null && x.t == null && !x.bare); })) return bad();
      var sum = list.reduce(function (n, x) { return n + (x.n || 1); }, 0), sw = cur.length && cur.every(function (x) { return x.w === cur[0].w; }) ? cur[0].w : undefined, sr = cur.length && cur.every(function (x) { return x.r === cur[0].r; }) ? cur[0].r : undefined, lw;
      if (tot != null && tot !== sum) return bad();
      if (cur.length && sum < cur.length && !list.some(function (x) { return x.n != null; }) && !(list.every(function (x) { return x.w != null && x.r != null; }) && list.length > 1)) return bad();   // "15개, 12개": 세 세트 가운데 어느 둘인지 모른다
      if (list.some(function (x) { return x.part; }) && cur.length && sum !== cur.length) return bad();
      base = []; if (sum > 20) return bad();
      if (list.some(function (x) {
        for (var q = 0; q < (x.n || 1); q++) {
          var at = base.length, o = cur[at] && (cur.length === sum ? cur[at] : null), w = x.bare ? null : x.w != null ? x.w : lw !== undefined ? lw : sw !== undefined ? sw : o ? o.w : cur.length ? undefined : null, r = x.r != null || x.t != null ? x.r : sr !== undefined ? sr : o ? o.r : undefined;
          if (w === undefined || (r === undefined && x.t == null && x.w == null)) return true;
          base.push({ w: w, r: r === undefined ? null : r, t: x.t, u: x.u, at: at < cur.length ? at : -1 });
        }
        if (x.w != null) lw = x.w; else if (x.bare) lw = null;
        return false;
      })) return bad();
    } else {
      g = free[0] || null; if (g && g.n != null) { if (tot != null && tot !== g.n) return bad(); tot = g.n; totAt = g.at; }
      // "15개 두 세트 하고 마지막은 12개": 지금 세트 수와 맞는 쪽으로 읽는다
      var lastOnly = sels.length === 1 && sels[0].sel.length === 1 && sels[0].sel[0].s === 'last' && !sels[0].sel[0].exc, grow = 0;
      if (lastOnly && g && g.n != null && cur.length && g.n + sels[0].sel[0].n === cur.length && g.n !== cur.length) { tot = cur.length; }
      len = tot != null ? tot : base.length;
      if (tot != null && more.length + less && totAt < opAt) { /* 말한 세트 수에서 더하거나 뺀다 */ } else if (tot != null && (more.length || less) && cur.length) { k = more.reduce(function (n, x) { return n + x.n; }, 0) - less; if (cur.length + k !== tot) return bad(); len = cur.length; }
      // 가리킨 세트가 지금 세트보다 많다: 하나까지만 늘린다
      var need = 0, ln = 0, ord = {}, whole = true, excd = false; sels.forEach(function (x) { x.sel.forEach(function (s) {
        if (s.exc) excd = true; if (/부터|까지/.test(s.p)) whole = false;
        if (s.s === 'last') ln = Math.max(ln, s.n); else if (s.s === 'nth' || s.s === 'first') { need = Math.max(need, s.n); for (var q = s.s === 'nth' ? s.n : 1; q <= s.n; q++) ord[q] = 1; }
      }); });
      whole = whole && need > 0 && Object.keys(ord).length === need;   // "첫 세트는 10개, 두 번째는 12개, 마지막은 8개": 처음부터 빠짐없이 차례로 말했으면 카드의 세트 수보다 많아도 그만큼이다
      need = whole ? need + ln : Math.max(need, ln);
      if (sels.length && need > len) {
        if (tot != null || excd || !(whole || (len && need === len + 1))) return bad();
        grow = need - len; len = need;
      }
      if (sels.length && !len) return bad();
      if (!len) len = 1;
      while (base.length < len) base.push(base.length ? Object.assign({}, base[base.length - 1], { at: -1 }) : { w: null, r: null, at: -1 });
      if (grow && cur.length) base[base.length - 1].fresh = true;
      base = base.slice(0, len);
      function idx(l) {   // 가리킨 세트의 번호. 없으면 null
        var o = [], f = 0, ok = true;
        l.forEach(function (s, q) {
          var from, to2; if (s.s === 'rest') { ok = false; return; }
          if (s.s === 'at') { s.l.forEach(function (x) { if (x < len && o.indexOf(x) < 0) o.push(x); }); return; }
          if (s.s === 'nth') { from = to2 = s.n; if (/부터/.test(s.p)) { if (l[q + 1] && /까지/.test(l[q + 1].p)) { f = from; return; } to2 = len; } else if (/까지/.test(s.p)) { from = f || 1; f = 0; } }
          else if (s.s === 'first') { from = 1; to2 = s.n; if (/부터/.test(s.p)) { if (l[q + 1] && /까지/.test(l[q + 1].p)) { f = 1; return; } to2 = len; } }
          else { from = len - s.n + 1; to2 = len; if (/까지/.test(s.p) && f) { from = f; f = 0; } else if (/부터|까지/.test(s.p)) ok = false; }
          if (from < 1 || to2 > len || from > to2) ok = false;
          for (; from <= to2; from++) if (o.indexOf(from - 1) < 0) o.push(from - 1);
        });
        if (l[l.length - 1].exc) { var no = o; o = base.map(function (x, q) { return q; }).filter(function (q) { return no.indexOf(q) < 0; }); }
        return ok && o.length ? o : null;
      }
      var hit = {}, bads = false;
      function put(x, l) {
        l.forEach(function (q) {
          var b = base[q]; if (x.w != null) b.w = x.w; if (x.bare) b.w = null; if (x.r != null) { b.r = x.r; b.t = null; } if (x.t != null) { b.t = x.t; b.u = x.u; }
          if (x.dw) { b.w = b.w == null ? -1 : Math.round((b.w + x.dw) * 100) / 100; if (!(b.w > 0)) bads = true; } if (x.dr) { b.r = b.r == null ? -1 : b.r + x.dr; if (!(b.r > 0)) bads = true; }
        });
      }
      if (g) put(g, base.map(function (x, q) { return q; }));
      var out1 = gone.map(function (s) { return idx([s]); }); if (out1.some(function (x) { return !x; })) return bad();
      out1.forEach(function (l) { l.forEach(function (q) { hit[q] = 1; }); });
      sels.forEach(function (x) { if (x.sel[0].s === 'rest') return; var l = idx(x.sel); if (!l) { bads = true; return; } if (l.some(function (q) { return hit[q]; }) && !g) bads = true; l.forEach(function (q) { hit[q] = 1; if (!x.sel[x.sel.length - 1].exc) base[q].own = true; }); put(x, l); });
      sels.forEach(function (x) { if (x.sel[0].s !== 'rest') return; var l = base.map(function (y, q) { return q; }).filter(function (q) { return !hit[q]; }); if (!l.length || l.length === len || (x.sel[0].n && x.sel[0].n !== l.length)) { bads = true; return; } put(x, l); });
      if (bads) return bad();
      if (base.some(function (x) { return x.fresh && x.r == null && x.t == null; })) return bad();
      var rm = {}; out1.forEach(function (l) { l.forEach(function (q) { rm[q] = 1; }); }); base = base.filter(function (x, q) { return !rm[q]; });
      if (less) { if (less >= base.length) return bad(); base = base.slice(0, base.length - less); }
    }
    if (list && less) return bad();
    if (!base.length) return bad();
    more.forEach(function (x) { for (var q = 0; q < x.n && base.length < 21; q++) { var b = base[base.length - 1]; base.push({ w: x.bare ? null : x.w != null ? x.w : b.w, r: x.r != null ? x.r : b.r, t: x.r != null ? null : x.t != null ? x.t : b.t, u: x.t != null ? x.u : b.u, at: -1 }); } });
    // 8) 단위: 초와 분을 섞어 말했으면 초로, 횟수와 시간이 섞이면 모른다
    var tt = base.filter(function (x) { return x.t != null; }), un = cu, said = a.some(function (x) { return x.k === 'r'; }), mix;
    if (tt.length) {
      mix = tt.length < base.length; if (mix && cu === 'rep') return bad();
      un = tt.every(function (x) { return x.u === 'min'; }) && (!mix || cu === 'min') ? 'min' : 'sec';
      if (mix && cu === 'sec') un = 'sec';
      base.forEach(function (x) { x.r = x.t != null ? (x.u === 'min' && un === 'sec' ? x.t * 60 : x.t) : cu === 'min' && un === 'sec' && x.r != null ? x.r * 60 : x.r; });
      // 횟수로 세던 카드가 초나 분으로 세는 운동이 되었다: 말하지 않은 무게와 세트 수는 예전 운동의 것이다. "30초씩"이면 세트 수는 그대로다
      if (cu === 'rep') { if (!a.some(function (x) { return x.k === 'w'; })) base.forEach(function (x) { x.w = null; }); if (tot == null && !list && !more.length && !a.some(function (x) { return x.k === 't' && /씩/.test(x.p); })) base = base.slice(0, 1); }
    } else if (said && cu !== 'rep') { if (sels.length && !(free[0] && free[0].r != null)) return bad(); un = 'rep'; }
    if (base.length > 20 || base.some(function (x) { return (x.r != null && !(x.r > 0 && x.r <= 3600)) || (x.w != null && !(x.w > 0 && x.w <= 999)); })) return bad();
    if (!base.some(function (x) { return x.w != null || x.r != null; })) { out.few = true; return out; }
    out.unit = un; out.full = !!list || (tot != null && !(lastOnly && grow)); out.sets = base.map(function (x) { var o = { w: x.w == null ? null : x.w, r: x.r == null ? null : x.r, at: x.at }; if (x.own) o.own = true; return o; });
    return out;
  }
  // 말한 이름을 찾는다. 도구나 자세만 말한 것("밴드 끼고 했어", "한 다리로 했어")은 이름이 아니다: 지금 이름에 보태어 목록에 있으면 그 이름, 없으면 추천만 한다
  var FX_TOOL = /^(?:밴드|바벨|덤벨|케틀벨|케이블|머신|스미스|스틱|메디신볼|메디볼|스위스볼|폼롤러|trx|루프|로프|맨몸|보수|산드백|슬라이더|랜드마인|원판)$/i, FX_POSE = /^(?:시티드|스탠딩|수파인|프론|사이드라잉|라잉|하프닐링|닐링|쿼드러페드|행잉|인클라인|디클라인|플랫)$/, FX_KIND = /^(?:싱글레그|원암|와이드|내로우|클로즈|그립|언더그립|오버그립|리버스|박스|스텝박스|밸런스|패드|벤치|사이드|프론트|오버헤드|템포|슬로우|제자리)$/;
  var FIX_TALK = /^(?:이름|이름은|이름을|적[어었는을은힌혀기][가-힣]*|무리[가-힣]*|바[꿔꾸꿉][가-힣]*|고[쳐치칠][가-힣]*|수정[가-힣]*|정정[가-힣]*|줘|주세요|부탁[가-힣]*|맞[아는고습][가-힣]*|틀[렸린려][가-힣]*|잘못[가-힣]*|아니[가-힣]*|아닙니다|말고|안|못|했[가-힣]*|한|진행[가-힣]*|기록[가-힣]*|확정[가-힣]*|추가[가-힣]*|회원|회원님|이번|사실|원래|실제로|정확히는?|그대로|같은|똑같이|전부|모두|다|다시|더|만|에|은|는|로|으로|이고|이었[가-힣]*|였[가-힣]*|거였[가-힣]*|(?:세트|셋트|무게|중량|횟수|개수)(?:수)?(?:은|는|만|를|을|가|이)?|맨몸|맨몸으로|체중|체중으로|처음|나머지|나머지는|총|합쳐서)$/;
  var FX_MORE = /^(?:멈[추춰췄춘][가-힣]*|그만[가-힣]*|중단[가-힣]*|포기[가-힣]*|스[톱탑][했하][가-힣]*|한(?:다리|팔|발|쪽|무릎)씩|(?:이거|그거|저거|요거|거|이것|그것|저것|것|이건|그건|운동|동작|세트|숫자|무게|횟수|이름)(?:는|은|도|를|을|만|로|가|이|의|야|요)?|이따가?|아무튼|어쨌든|기억[가-힣]*|생각[가-힣]*|모르[가-힣]*|뭐더라|뭐였[가-힣]*|뭐라[가-힣]*|이걸|그걸|부르지|저번처럼|지난번처럼|저번이랑|지난번이랑|마이크[가-힣]*|녹음[가-힣]*|소리[가-힣]*|들려[가-힣]*|안들려[가-힣]*|화장실[가-힣]*|리포트[가-힣]*|일지[가-힣]*|숙제[가-힣]*|힘들[가-힣]*|하나둘셋?|반복[가-힣]*|속도|속도는|경사도|경사도는|레벨|레벨은|단계|거리|거리는|뛰었[가-힣]*|달렸[가-힣]*|걸었[가-힣]*|양쪽에|한쪽에|양쪽으로|열|점|끼[우웠워][가-힣]*|올[렸라][가-힣]*|포함[가-힣]*|사이|사이에|간격|간격으로|중간에|양손|양손에|양손으로|한손씩|손에|게|건|걸|거를|것은|것이|이건요|그건요|바꾼|바꿨[가-힣]*|바뀌[가-힣]*|바뀐|변경[가-힣]*|교체[가-힣]*|대체[가-힣]*|다음에|나중에|다음시간에?|시간에|하기로|하려고|하려다|하려던|할|했|했고|하고요|합니다만|제가|내가|저는|나는|우리가|저희가|회원이|회원님이|회원님은|회원님도|회원들도|선생님이|근데|그런데|그래서|그러니까|아까는|오늘은|이번에는?|이번엔|여기는?|여기서|전에|예전에|저번에|지난번에|늘|항상|매번|주로|거의|약간|조금|조금만|많이|그대로요|마무리로|마무리는|워밍업으로|웜업으로|본운동으로|정도로|왜|뭐|뭐야|아마|혹시|일단|우선|먼저|그다음|그다음에|다음|이제|지금|네요|요거|요건|저건|맞고|맞는데|틀렸고|맞긴|횟수랑|무게랑|세트랑|숫자|숫자는|숫자만|이름만|이름도|같아요?|같은데|같습니다|때|때는|때문에|빈|빼고는|제대로|잘|끝까지|완전히|쉬지|안하고|하면|하면서|하다가|하는데|했는데|했거든요?|해주[가-힣]*|해줘요?|해|됩니다|되|돼요?|됐[가-힣]*|시켰[가-힣]*|시키[가-힣]*|진행으로|운동으로|운동은|운동이|운동을|동작은|동작이|자세는|자세가|하는거|한거|한건|하던거|부른|부르는|불러[가-힣]*)$/;
  var FX_STAY = /(?:누워|누운|앉아|앉은|^서|일어서|엎드려|매달려|기대|올라|올라가|걸어|걸고|잡아|잡고|들어|들고|끼워|끼고|차고|^차|대고|^대|짚어|짚고|굽혀|벌려|모아|펴|구부려|숙여|돌려|꿇어|꿇고|세워|밟아|밟고|감아|묶어)서$/;
  var FX_MID = /^(?:자세|동작|포지션)(?:으로|로|에서)$|^(?:앤|앤드|플러스)$/, FX_WHY = /(?:다고|냐고|자고|라고|니까|으니|길래|지만|거든요?|때문에|탓에|보다|려고|려다|다가|더니|[는은던]데|[가-힣]서|[가-힣]면)$/;
  function fxPlain(t) { return FIX_TALK.test(t) || FIT_SKIP.test(t) || FX_MORE.test(t) || PLAIN_WORD.test(t); }
  function fxTalk(t) {   // 토씨가 붙은 것("오늘이", "오른쪽은")도 같은 말이다
    var m; return fxPlain(t) || (!!(m = /^(.{2,}?)(?:은|는|이|가|을|를|도|만|에|엔|에는|으로|로|이랑|랑|이요|요|이라|이라서)$/.exec(t)) && fxPlain(m[1]) && !fxKnown(t) && !exExact(t));
  }
  function fxKnown(w) { return !!(w && fitIndex().df[U.norm(w)]); }
  var FX_JOSA = /^(?:(이고요?|이구|고요?|구|이야|야|이에요|예요|에요|입니다|이지|지|이네요?|네요?|이요|요|이다|임|인데요?|이었[가-힣]*|였[가-힣]*)|(으로|로)|([을를])|은|는|이|가|도|만|이랑|랑|하고|과|와|에서|에는|에)$/;
  // 괄호나 "체중"을 빼고 부른 목록의 이름("니업", "힌두 푸쉬업"). 그렇게 부를 운동이 하나뿐일 때만
  var _fxBare = null;
  function fxBare(t) {
    var ex = L.exList(), m; if (exExact(t)) return null;
    if (!_fxBare || _fxBare.of !== ex) { m = {}; ex.forEach(function (x) { var b = x.n.replace(/\s*\(.*$/, '').replace(/^체중\s/, ''), k = spokenKey(b); if (b !== x.n) m[k] = m[k] ? 1 : x; }); _fxBare = { of: ex, m: m }; }
    m = _fxBare.m[spokenKey(t)]; return m && m !== 1 ? m : null;
  }
  // 낱말 하나에서 말끝을 뗀다 → { w, cop: "~이야", "~이고"로 말을 맺었다, to: "~로 (바꿔)" }
  function fxWord(w) {
    var m, b; if (fxKnown(w) || exExact(w)) return { w: w };
    for (var i = w.length - 1; i > 0; i--) if ((m = FX_JOSA.exec(w.slice(i))) && (b = w.slice(0, i)) && (fxKnown(b) || exExact(b))) return { w: b, cop: !!m[1], to: !!m[2], obj: !!m[3], also: m[0] === '도', two: /^(?:이랑|랑|하고|과|와)$/.test(m[0]) };   // 짧게 떼어 본 것부터: "플라이야"는 "플라"가 아니라 "플라이"다
    if ((m = /^(.*[가-힣])야$/.exec(w)) && m[1].length > 1 && !/이$/.test(m[1]) && !((m[1].charCodeAt(m[1].length - 1) - 0xAC00) % 28) || (m = /^(.+기)(?:요|예요|에요|입니다|인데요?|였[가-힣]*|고요?|구요?|지요?|네요?)$/.exec(w)) && !(/(?:[당땡넘옮남벗숨튕안맡웃씻감잠쫓뜯찢끊담챙즐이비생섬풍우신빗여])기(?:고|구|지|네)요?$/.test(w))) return { w: m[1], cop: true };   // "날개뼈 모으기야"
    b = w.replace(/(?:이야|이에요|예요|거야|거예요|입니다|이고요?|인데요?|이라고|라고|이었[가-힣]+|였[가-힣]+|했[가-힣]+|이요)$/, function (x) { return /^[가-힣]/.test(w.slice(0, -x.length)) && w.length - x.length > 1 ? '' : x; });
    if (b !== w) return { w: b, cop: true };
    if ((m = /(?:으로|로)$/.exec(w)) && m.index > 1) return { w: w.slice(0, m.index), to: true };
    return { w: w };
  }
  // 동작을 이르는 말로 끝난 이름("날개뼈 모으기", "벽에 기대서 버티기", "나비 자세")인가: 운동에 쓰는 낱말이 없고 숫자와 함께 말했어도 이름으로 본다.
  // 숫자를 두고도 하는 말("무게 확 올리기")은 앞에서 몸이나 도구를 말했을 때만 이름이다
  var FX_ACT = /^(?:하|보|가|오|얘|이야|크|세|굵|쉬|숨쉬|여|거|저|자|감|경|시|분위|이|아|고|말하|바꾸|고치|빼|더하|넣|지우|추가하|수정하|확인하|시작하|끝내|끝나|힘들|어렵|무겁|가볍|빠르|느리|마시|먹|찍|적|쓰|재|말|듣|알|모르|나누|곱하|맞추|채우|마치|멈추|끊|부르|읽|나오|들어가|나가|[가-힣]+하|[가-힣]*(?:주|두|놓|남기|내쉬|들이쉬|들이마시|참))기$/, FX_NUMV = /^(?:올리|내리|낮추|높이|늘리|줄이|키우)기$/, FX_HOLDV = /^(?:들|잡|버티|서)기$/;
  var FX_SPOT = /^(?:(?:한|외|양|두|네|맨)(?:발|다리|손|팔|무릎)|발끝|발가락|발바닥|발뒤꿈치|뒤꿈치|손끝|손가락|손바닥|머리|턱|벽|바닥|의자|수건|공|볼|문틀)(?:에|에서|을|를|으로|로)?$/;
  function fxOn(w) { return w.some(function (x) { return BODY_WORD.test(x) || MUSCLE.test(x) || FX_TOOL.test(x) || FX_SPOT.test(x) || gymWord(x); }); }
  function fxNoun(t) {
    var w = t.split(' '), z = w.pop(); if (!w.length) return /^(?:줄넘|달리|매달리|물구나무서|앞구르|뒤구르|제자리뛰|제자리걷|팔벌려뛰|계단오르|앉았다일어나|발끝들|까치발들)기$/.test(z); if (z === '자세') return true;
    return /^[가-힣]{1,6}기$/.test(z) && !FX_ACT.test(z) && !plainWord(w.join('') + z) && (!(FX_NUMV.test(z) || FX_HOLDV.test(z)) || fxOn(w));
  }
  function fxDeed(t) { var w = t.split(' '), z = w.pop(); return FX_ACT.test(z) || (FX_NUMV.test(z) && !fxOn(w)) || (FX_HOLDV.test(z) && !w.length); }   // 운동이 아니라 고치는 일이나 메모를 말한 것("무게 줄이기", "15개로 맞추기")
  var FX_BARE = /^(?:(?:이|그|저|요|이거|그거|저거|이것|그것|거)(?:는|은|도|를|을|로|가|이)?|[이그저요]건|이름[은을이]?|운동|하는|한|했던|거[야예]?요?|이?야|이?예요|에요|입니다|했[어다]요?|했습니다|이?었어요?|였어요?|바[꿔꾸][가-힣]*|고쳐[가-힣]*|으?로|해|줘요?|주세요|맞아요?|정확히는?|사실|원래|실제로|아니|아니고|말고)$/;
  function fxSaid(t) { return /(?:어|아|여|워|와|줘|해|돼|자|까|네|니|음|함|됨|요|다|한)$/.test(t) && !/걸음$/.test(t); }   // 말끝으로 맺은 말이나 꾸미는 말("구부정한")이면 이름이 아니다
  // 우리말로 풀어 말한 동작과 목록에서 그것을 이르는 이름. 이름을 바꿔 적지는 않고 추천의 맨 앞에 띄운다
  var FX_KO = [[/무릎\S* (?:대|꿇|짚|붙이)고 .*(?:푸[쉬시]업|팔굽혀펴기)/, '니 푸쉬업'], [/벽\S* .*(?:푸[쉬시]업|팔굽혀펴기)|벽 (?:짚고 )?밀기/, '월 푸쉬업'], [/벽에? .*(?:버티|앉)기|투명 ?의자/, '월 싯'], [/매달리기/, '매달리기 (데드 행)'], [/팔 ?벌려 ?뛰기/, '체중 점핑 잭'], [/줄넘기/, '점프 로프'], [/계단 ?(?:오르|타)기/, '스텝밀'], [/오리 ?걸음/, '덕 워크'],
    [/누워서? .*다리 .*(?:들|올리)기/, '라잉 레그 레이즈'], [/(?:뒤꿈치|까치발) ?(?:들|올리|서)기/, '카프 레이즈'], [/발끝 ?(?:들|올리|당기)기/, '티비아리스 레이즈'], [/(?:의자|박스|벤치)\S* 앉았다/, '박스 스쿼트'], [/네발로? ?(?:기|걷)기/, '비어 크롤'], [/(?:한|외)발\S* ?서기/, '싱글 레그 스탠스'], [/옆으로 걷기/, '래터럴 밴드 워크'],
    [/고양이/, '캣-카우 호흡'], [/아기 ?자세/, '차일드 포즈'], [/코브라/, '코브라 포즈'], [/개구리/, '프록 스트레치'], [/팔꿈치\S* .*버티기/, '플랭크'], [/밴드 (?:당기|벌리)기/, '밴드 풀 어파트'], [/다리 벌리고 .*스쿼트/, '와이드 스쿼트'], [/햄스트링 (?:늘리|풀)기/, '햄스트링 스트레치'], [/종아리 (?:늘리|풀)기/, '밴드 스트레치 종아리'], [/어깨 돌리기/, '숄더 서클'], [/팔 돌리기/, '암 서클']];
  // 부른 말 그대로("의자 짚고 스쿼트"). 앱이 확신하지 못하면 이것도 이름으로 고를 수 있게 한다
  function fxLit(p) {
    var l = (p.raw || []).slice(), t; while (l.length && l[l.length - 1].n < 0) l.pop();
    t = l.map(function (x, i) { return i === l.length - 1 ? x.w : x.t; }).join(' ') + (l.length && /^(?:자세|포지션)$/.test(p.tail || '') ? ' ' + p.tail : '');
    return t.length <= 30 && U.norm(t).length > 1 && !fxSaid(t) && !/(?:는|던|거|것|데|서|고|게|면|만|에)$/.test(t) ? t : '';
  }
  // 조각에서 이름을 부른 말을 토막토막 모은다. 이름을 두고 한 "말고 · 아니라 · 안 했어 · 빼고"는 바로 앞의 토막에만 걸린다
  // → { on: [부른 말], off: [아니라고 한 말], not: [하지 않았다고 한 말], exc: [빼고 했다는 말], talk: 이름과 상관없는 말이 섞였다 }
  // 부른 말의 raw = 받아쓴 그대로의 낱말 [{ t, w: 말끝을 뗀 것, n: w 의 몇째인가(이름에 넣지 않은 말은 -1) }]
  function fxSay(seq) {
    var out = { on: [], off: [], not: [], exc: [], talk: false }, cur = { w: [], raw: [] }, num = false, wi = -1, ni = -1;
    function end(o) { if (cur.w.length) { Object.assign(cur, o); out.on.push(cur); } cur = { w: [], raw: [] }; }
    function add(t, w) { if (cur.tail) cur.raw.push({ t: cur.tail, w: cur.tail, n: -1 }); cur.tail = cur.to2 = ''; cur.raw.push({ t: t, w: w, n: cur.w.length }); cur.w.push(w); }
    function hold(t) { if (!cur.w.length) return false; var z = cur.raw[cur.raw.length - 1]; cur.raw.push({ t: t, w: t, n: -1 }); if (!FX_TOOL.test(z.w)) { cur.keep = true; if (z.n >= 0 && !fitToks(z.w, false).some(function (k) { return FX_TOOL.test(k) || FX_POSE.test(k) || FX_KIND.test(k); })) z.of = true; } return true; }   // "벽 짚고": 이름에 넣지 않지만 말한 그대로 적을 때 쓴다
    function pop(l) {   // "런지, 스쿼트 아니고"에서 쉼표를 빠뜨리고 받아쓴 것: 뒤의 이름만 아니라고 한 것이다
      for (var j = 1, w = cur.w; l === out.off && j < w.length; j++) if (exExact(w.slice(0, j).join(' ')) && exExact(w.slice(j).join(' '))) { out.on.push({ w: w.slice(0, j) }); w = w.slice(j); break; }
      l.push((l === out.off ? w : cur.w).join(' ')); cur = { w: [], raw: [] };
    }
    function called(j) {   // 여기부터 운동을 부르는가
      var y = false, w; for (; seq[j] && seq[j].k === 'x'; j++) { if (seq[j].junk || seq[j].dig) continue; w = fxWord(seq[j].t).w; if (FX_WHY.test(seq[j].t) && !FX_STAY.test(seq[j].t) && !fxKnown(seq[j].t)) return false; if (!fxTalk(seq[j].t) && !fxTalk(w) && (fxKnown(w) || exExact(w))) y = true; }
      return y;
    }
    seq.forEach(function (it, i) {
      var t = it.t, r, p = seq[i - 1], near = p && /^(?:w|r|t|n|sel|bare|num)$/.test(p.k);
      if (it.k === 'brk') { end(); if (it.b === 2) num = false; return; }
      if (it.k === 'x') {
        if (it.junk) return;
        if (it.dig) { cur.dig = true; return; }
        if (fxTalk(t)) { if (!FX_BARE.test(t) && !FX_MID.test(t) && !/^(?:자세|동작)/.test(t)) out.talk = true; if (/^(?:자세|동작|운동|포지션)$/.test(t) && cur.w.length) cur.tail = t; if (/^(?:잡|들|차|끼|대|놓)고$/.test(t)) hold(t); if (cur.w.length && FX_MID.test(t)) { cur.raw.push({ t: t, w: t, n: -1 }); (cur.mid = cur.mid || []).push([cur.w.length, t]); cur.to2 = (/^(?:자세|포지션)(?=으?로$)/.exec(t) || [''])[0]; } if (/^(?:바[꿔꾸꿉꿨]|고[쳐치칠]|변경|교체|수정)/.test(t)) { cur.chg = true; if (cur.to2) cur.tail = cur.to2; } if (/^맞[아는고습]/.test(t) && cur.w.length) cur.ok = true; if (/^(?:이야|야|예요|에요|입니다|거야|거예요|거에요|건데)$/.test(t)) end({ cop: true }); return; }
        if ((p && p.k === 't' && !p.end && FX_TEMPO.test(t)) || (/(?:고|며|면서|도록|게|다)$/.test(t) && !fxKnown(t) && !exExact(t) && !fxWord(t).cop)) { if (!hold(t)) out.talk = true; return; }
        if (FX_WHY.test(t) && !FX_STAY.test(t) && !fxKnown(t) && !exExact(t)) { out.talk = true; r = fxWord(t); if (r.w !== t && fxKnown(r.w)) { add(t, r.w); end({ cop: true }); } else { for (var h = cur.w.length; h > 0 && !out.hint; h--) out.hint = exExact(cur.w.slice(0, h).join(' ')); cur = { w: [], raw: [] }; } return; }   // "허리 아프다고 하셔서": 까닭을 말한 토막에는 이름이 없다
        r = fxWord(t); if (r.w !== t && fxTalk(r.w)) { if (cur.w.length && /^(?:자세|동작|운동|포지션)$/.test(r.w) && r.cop) cur.tail = r.w; if (r.cop) end({ cop: true }); return; } if (cur.wait && cur.w.length) cur.two = [cur.w.join(' ')]; cur.wait = !!r.two; add(t, r.w); wi = i; if (r.also) cur.also = true;
        if (r.obj) cur.obj = cur.w.length; if (r.to) { cur.to = true; if (cur.obj && cur.obj < cur.w.length) { out.off.push(cur.w.slice(0, cur.obj).join(' ')); cur.w = cur.w.slice(cur.obj); while (cur.raw[0].n !== cur.obj) cur.raw.shift(); cur.obj = 0; } }   // "스쿼트를 런지로 바꿔 줘"
        if (r.cop) end({ cop: true });
        return;
      }
      if (it.k === 'neg' && it.hm) { if (called(i + 1)) { if (!cur.w.length && out.on.length) cur = out.on.pop(); if (cur.w.length) pop(out.off); } return; }
      if (it.k === 'neg') { if (near && it.b === 0 && !it.x) { cur.nb = true; end(); return; } pop(out.off); it.k = 'gone'; return; }
      if (it.k === 'exc') { if (near) return; pop(out.exc); it.k = 'gone'; return; }
      if (it.k === 'not' && FX_SHORT.test(it.v)) { out.talk = true; return; }   // "다 못 채웠어"
      if (it.k === 'not' || it.k === 'del') {
        if (num && (near || !cur.w.length || ni > wi)) return;   // "레그 컬 마지막 세트는 못 했어": 이름이 아니라 세트를 두고 한 말이다
        if (it.k === 'del' && near) return;
        pop(out.not); it.k = 'gone'; return;
      }
      if (it.k === 'more' && cur.w.length && (ni < wi || (p && p.k === 'num' && p.nat))) cur.also = true;   // "런지 추가해 줘", "런지 하나 더"
      if (/^(?:w|r|t|n|sel|bare|num|all|odd)$/.test(it.k)) { num = true; ni = i; if (it.k === 'odd' || it.k === 'num') cur.dig = true; else if (it.p === '도' && cur.w.length) cur.also = true; }
    });
    end(); return out;
  }
  function fxJoin(mod, name) {   // 지금 이름에 도구 · 자세를 보태거나 바꾼 이름이 목록에 있으면 그 운동
    var I = fitIndex(), C = fitToks(name, true), hit = null;
    function find(base) { var want = base.slice(); mod.forEach(function (w) { if (want.indexOf(w) < 0) want.push(w); }); I.rows.some(function (r) { return r.w.length === want.length && want.every(function (w) { return r.w.indexOf(w) >= 0; }) && (hit = r.x); }); return hit; }
    return find(C) || find(C.filter(function (w) { return ![FX_TOOL, FX_POSE].some(function (re) { return re.test(w) && mod.some(function (m) { return re.test(m); }); }); }));
  }
  // 목록에 없으면 도구를 지금 이름 앞에 붙인다: "밴드 끼고 했어" → "밴드 글루트 브릿지". 자세는 이름으로 부르는 말이 여러 가지라 붙이지 않는다
  function fxMake(mod, name) {
    var w = mod.length === 1 && name && (FX_TOOL.test(mod[0]) && !/^(?:맨몸|머신|원판)$/.test(mod[0]) ? mod[0] : { '싱글레그': '싱글 레그', '원암': '원 암' }[mod[0]]), l;
    if (!w) return ''; l = name.split(' ').filter(function (x) { var t = fitToks(x, true)[0] || ''; return !(FX_TOOL.test(mod[0]) && FX_TOOL.test(t)); });
    return l.length ? (w === '메디볼' ? '메디신볼' : w) + ' ' + l.join(' ') : '';
  }
  function fxLess(mod, name) {   // "밴드는 빼고 했어"
    var I = fitIndex(), C = fitToks(name, true), want = C.filter(function (w) { return mod.indexOf(w) < 0; }), hit = null; if (!want.length || want.length === C.length) return null;
    I.rows.some(function (r) { return r.w.length === want.length && want.every(function (w) { return r.w.indexOf(w) >= 0; }) && (hit = r.x); }); return hit;
  }
  L.parseFix = function (text, e, o) {
    o = o || {}; var card = e || {}, cu = card.unit || 'rep', cur = L.filledSets(card).map(function (x, i) { return { w: U.num(x.w), r: U.num(x.r), at: i }; });
    var res = { no: false, off: false, say: '', name: '', part: '', unit: '', known: false, v: 0, names: [], lit: null, sets: null, full: false, hard: false, few: false, add: '', miss: false };
    var raw = koWords(String(text == null ? '' : text)).replace(/\s+/g, ' ').trim(), ck = L.nameKey(card.name || ''), cn = U.norm(card.name || ''), sn = U.norm((card.ai && card.ai.said) || ''), ctx = raw + ' ' + (card.name || ''), o2 = Object.assign({}, o, { all: ctx }), best = null, whole = exExact(raw);
    // "시리즈 로우라고 적혔는데": 잘못 적힌 쪽이다
    var t = raw.replace(/(?:(\S+)\s)?\S+?(?:이라고|라고|으로|로)\s?(?:잘못\s?)?(?:적[혔힌혀었은]|들[리려렸]|나[오왔]|알아들|인식|뜨|떴|(?:써|돼|되어)\s?[있졌])[가-힣]*(?:\s?있[가-힣]*)?/g, function (a, p) { return p && /(?:[을를은는데고야가이만도건게]|[이그저]거|아니)$/.test(p) ? p + ' ' : ' '; }).replace(/네\s발/g, '네발').replace(/구십\s?(?:에\s?)?구십|나인티\s?나인티/g, '90/90');
    if (/^(?:아니\s?|아\s?|잠깐만?\s?)?취소[가-힣]*(?:\s?(?:줘요?|주세요))?[.!]?$/.test(t.trim())) t = '';   // 이 창에서 한 말을 취소한다는 뜻일 때가 많다: 운동을 빼지 않는다
    var named = whole ? { t: '', x: whole } : fxNamed(t), seq = fxLex(fxNorm(named.t)), said = fxSay(seq), num = fxSets(seq, cur, cu), I = fitIndex();
    // 이 카드의 운동을 부른 말인가: 줄여 부르거나("라잉 레그 컬"을 "레그 컬") 들린 대로 부른 것까지
    function same(say) {
      var k = U.norm(say); if (k.length < 2 || !ck) return false; if (L.nameKey(say) === ck) return true;
      return !NOT_NAME.test(k) && !say.split(' ').every(modOf) && [cn, sn].some(function (n) { return n && (n.indexOf(k) >= 0 || say.split(' ').every(function (w) { return n.indexOf(U.norm(w)) >= 0; })); });
    }
    function look(p) {
      var ws = p.w, say = ws.join(' '), x = exExact(say) || _exByKey[SHORT[spokenKey(say)]] || fxBare(say), T, l, i, j, sub, extra = false; if (L.evNorm(say).length < 2) return null;
      // "팔 올리고 스쿼트", "무릎 대고 푸쉬업": 어떻게 했는지 말한 것을 빼면 목록의 이름이다
      if (!x && p.keep && (sub = p.raw.filter(function (y) { return y.n >= 0 && !y.of; }).map(function (y) { return y.w; }).join(' ')) && sub !== say && (x = exExact(sub) || _exByKey[SHORT[spokenKey(sub)]])) { say = sub; extra = true; }
      T = fitToks(say, false, ctx);
      if (!x && T.length && !same(say) && T.every(function (w) { return NOT_NAME.test(w) || BODY_WORD.test(w) || JUNK_WORD.test(w) || modOf(w); })) { T = T.filter(modOf); return T.length ? { say: say, v: 0.2, mod: T, l: [], p: p } : null; }
      // "마무리로 레그 프레스": 운동 이름에 쓰지 않는 말이 앞뒤에 붙었다
      for (i = ws.length - 1; !x && i > 0; i--) for (j = 0; !x && j + i <= ws.length; j++) if ((sub = exExact(ws.slice(j, j + i).join(' '))) && ws.slice(0, j).concat(ws.slice(j + i)).every(function (w) { return !NOT_NAME.test(w) && !BODY_WORD.test(w) && !gymWord(w) && !fitToks(w, false, ctx).some(function (k) { return I.df[k] || modOf(k); }); })) { x = sub; say = ws.slice(j, j + i).join(' '); extra = true; }
      l = x && same(say) && x.k === ck ? [] : L.fitNames(say, o2); if (p.dig && x) { l = [{ x: x, v: 0.65 }].concat(l); x = null; }   // "45도로 백 익스텐션": 숫자가 이름의 일부일 수 있다
      var v = x ? 2 : !l.length ? 0.1 : p.dig || l[0].add ? Math.min(0.65, l[0].v) : l[0].v, own = !x && !p.dig && v >= 0.7 && l.some(function (c) { return L.nameKey(c.x.n) === ck && c.v >= l[0].v - 0.08 && !c.add; });
      return { say: say, v: v + (v >= 0.35 ? p.to && p.chg ? 0.5 : p.cop || p.to ? 0.02 : 0 : 0), sure: x || (v >= 0.7 && l[0].x) || null, x: x, l: l, p: p, same: own || same(say), own: own, extra: extra };
    }
    function modOf(w) { return FX_TOOL.test(w) || FX_POSE.test(w) || FX_KIND.test(w); }
    // 목록에 없는 이름으로 받아도 되는가. 운동에 쓰는 낱말이 하나도 없으면("나비 자세") 그 말만 했을 때만 받는다
    function freeOk(c) {
      if (/(?:는|던|거|것|데|서|고|게|면|만|에)$/.test(c.say)) return false;
      if (c.p.mid && c.say === c.p.w.join(' ')) c.say = c.p.w.map(function (w, i) { return [w].concat(i + 1 < c.p.w.length ? c.p.mid.filter(function (x) { return x[0] === i + 1; }).map(function (x) { return x[1]; }) : []).join(' '); }).join(' ');   // "새우 자세로 등 말기"
      var gym = gymWord(c.say), z = c.p.tail && (/^(?:자세|포지션)$/.test(c.p.tail) || (!gym && !/기$/.test(c.say))) ? ' ' + c.p.tail : '';
      if (!gym && ((num.any && !fxNoun(c.say + z)) || said.on.length > 1 || said.not.length || c.p.w.length > 3 || fxSaid(c.say))) return false;
      c.say += z; return L.nameOk(c.say, o.people || []);
    }
    function pick(ps) { ps.forEach(function (p) { var c = look(p); if (c && (!best || c.v > best.v)) best = c; }); }
    if (named.x) best = { say: named.x.n, v: 2.6, x: named.x, sure: named.x, l: L.fitNames(named.x.n, o2), p: { w: [] }, same: L.nameKey(named.x.n) === ck };
    else { pick(said.on.filter(function (p) { return !p.nb; })); if (!best || best.v < 0.35) pick(said.on.filter(function (p) { return p.nb; })); }
    function offName(x) { return said.off.concat(said.exc).some(function (w) { return w && (L.nameKey(w) === L.nameKey(x.n) || U.norm(x.n) === U.norm(w)); }); }
    function names(l) { var had = {}; return l.map(function (c) { return c.x || c; }).filter(function (x) { var k = L.nameKey(x.n); if (k === ck || k === L.nameKey(res.name || '-') || offName(x) || had[k]) return false; return (had[k] = 1); }); }
    function take(x) { res.name = x.n; res.part = x.p; res.known = true; res.unit = x.u; }
    function free(n, v) { var nm = nameOf(n); res.name = res.say = n.slice(0, 40); res.part = nm ? nm.part : '기타'; res.unit = (nm && nm.u) || 'rep'; res.v = v; }
    // "스쿼트랑 런지 했어", "런지 하고 스쿼트 했어": 운동 둘을 말했다. 이 카드의 이름으로는 정할 수 없다
    var two = best && best.p.two && best.p.w.length > 1 && !best.x ? [best.p.two[0], best.p.w.slice(best.p.two[0].split(' ').length).join(' ')].map(exExact) : [];
    if (best && best.x && !best.p.chg && !best.p.cop && !best.p.to) two = said.on.filter(function (p) { return !p.chg && !p.cop && !p.to; }).map(function (p) { return exExact(p.w.join(' ')); }).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
    if (two.length > 1 && two.every(Boolean)) {
      res.hard = true; res.names = names(two); if (two.some(function (x) { return L.nameKey(x.n) === ck; })) res.add = two.filter(function (x) { return L.nameKey(x.n) !== ck; }).map(function (x) { return x.n; })[0] || '';
      return res;
    }
    // ---- 이름 ----
    var less = said.exc.concat(best && !best.same ? [] : said.off).map(function (w) { return fitToks(w, false, ctx); }).filter(function (T) { return T.length && T.every(function (w) { return FX_TOOL.test(w); }); }).map(function (T) { return ck && fxLess(T, card.name); }).filter(Boolean)[0];
    if (best && best.mod) {
      var j = ck ? fxJoin(best.mod, card.name) : null; res.say = best.say; res.v = best.v;
      if (j && L.nameKey(j.n) !== ck) { take(j); res.v = 1; res.names = names(L.fitNames(best.say + ' ' + card.name, o2)); }
      else if (ck && best.mod.every(function (w) { return fitToks(card.name, true).indexOf(w) >= 0; })) { res.say = ''; res.v = 0; res.known = true; }   // 이미 그 이름이다
      else {
        res.names = names(L.fitNames(best.say + ' ' + (card.name || ''), o2)); var mk = L.known(card.name) ? fxMake(best.mod, card.name) : '';   // 목록에 없는 이름은 그 이름부터 잘못 들은 것일 때가 많다
        if (mk && L.nameOk(mk, o.people || [])) { res.name = mk; res.part = card.part || (nameOf(mk) || {}).part || '기타'; res.unit = cu; res.v = 0.6; } else if (/기$/.test(mk = fxLit(best.p)) && fxNoun(mk) && L.nameOk(mk, o.people || [])) free(mk, 0.34); else res.miss = true;   // "박스에 앉았다 일어나기"
      }
    } else if (best && best.same && !(best.x && L.nameKey(best.x.n) !== ck && !best.p.ok && (!num.any || best.p.cop || (best.p.to && best.p.chg)))) {
      res.known = true; res.miss = !!best.extra && !num.any; res.names = names(best.x ? [best.x].concat(best.l) : []);   // 지금 이름을 줄여서 불렀다("레그 컬 15개씩 3세트"): 이름은 그대로 두고, 부른 이름은 고를 수 있게만 한다
    } else if (best) {
      var m = best.sure; res.say = best.say; res.v = best.v;
      if (m) { take(m); if (best.extra) res.v = Math.min(res.v, 0.8); res.names = names(best.l); if (L.nameKey(m.n) === ck) { res.name = res.say = res.part = res.unit = ''; res.known = true; } }
      else if (L.known(best.say)) { take(L.known(best.say)); res.names = names(best.l); }
      else if (freeOk(best)) {
        var full = fxLit(best.p); free(full && (best.p.keep || (/기$/.test(full) && fxNoun(full))) && L.nameOk(full, o.people || []) ? full : best.say, best.v); res.names = names(best.l);   // "벽 짚고 다리 차기", "벽에 기대서 버티기"
      } else { res.miss = true; res.say = ''; res.v = 0; res.names = best.v >= 0.45 && gymWord(best.say) ? names(best.l) : []; }
    }
    // "레그 컬인데 앉아서 했어": 따로 말한 자세 · 도구를 이름에 보탠다
    var mods = said.on.map(function (p) { return best && p !== best.p && look(p); }).filter(function (c) { return c && c.mod; }).reduce(function (l, c) { return l.concat(c.mod); }, []), jn = mods.length && best && !best.mod && (res.known || !best) ? fxJoin(mods, res.name || card.name || '') : null;
    if (jn && L.nameKey(jn.n) !== ck) { take(jn); res.say = best.say; res.v = 1; } else if (jn && res.name) { res.name = res.say = res.part = res.unit = ''; res.known = true; }
    if (!res.name && less && L.nameKey(less.n) !== ck) { take(less); res.say = less.n; res.v = 1; }
    // "런지도 했어", "런지 추가해 줘": 이 카드를 고치는 말이 아니라 다른 운동을 더 넣어 달라는 말이다
    if (res.name && best && best.p.also && !best.p.chg && !best.p.cop && ck) { res.add = res.name; res.name = res.say = res.part = res.unit = ''; res.names = []; res.known = true; return res; }
    if (best && !(res.known && res.v >= 0.85) && !res.off) { var ko = FX_KO.filter(function (r) { return r[0].test(fxLit(best.p) || best.say); }).map(function (r) { return exExact(r[1]); }).filter(Boolean); if (ko.length) res.names = names(ko.concat(res.names)); }
    // 확신하지 못한 이름이면 말한 그대로도 고를 수 있게 한다
    var lit = best && (best.mod || (res.known && !res.name ? best.extra && (!num.any || best.p.keep) : !(res.known && res.v >= 0.85))) ? fxLit(best.p) : '', lk = L.nameKey(lit);
    if (lit && !fxDeed(lit) && (best.mod ? /기$/.test(lit) && fxNoun(lit) : gymWord(lit) || fxNoun(lit) || !said.talk) && lk !== ck && lk !== L.nameKey(res.name || '-') && !exExact(lit) && !hasPerson(lit, o.people || [])) { lk = nameOf(lit) || {}; res.lit = { n: lit, p: lk.part || card.part || '기타', u: lk.u || 'rep' }; }
    // ---- 숫자 ----
    if (num.any) { res.hard = num.hard; res.few = num.few; if (num.sets) { res.sets = num.sets; res.unit = num.unit; res.full = num.full; } }
    if (said.hint && !res.name && !res.names.length) res.names = names([said.hint]);   // "고블릿 스쿼트 무릎이 아파서 두 세트만"
    // ---- 하지 않았다 · 이름이 틀렸다 ----
    if (!res.name && !num.any) {
      if (said.not.length && !res.say) res.no = said.not.some(function (w) { var c = w && look({ w: w.split(' ') }); return !w || same(w) || !!(c && !c.mod && (c.same || (c.sure || { n: '' }).n === card.name)); });
      else if (said.off.length && !res.say && !(best && best.same)) { res.off = true; res.names = names(L.fitNames([card.name || '', (card.ai && card.ai.said) || ''].join(' '), o2)); }
    }
    return res;
  };

  // 근거 문장의 앞뒤에서 한 말(L.fitNames 의 near)에서 치운 도구를 지운다("밴드는 빼고 매트에 누워 볼게요"): 그 말까지 나온 그 도구는 이 운동의 것이 아니다
  var TOOL_OFF = /(밴드|덤벨|바벨|케틀벨|케이블|짐볼|미니볼|소프트볼|메디신볼|스틱|롤러|루프|원판)[^\s.,]{0,3}\s?(?:이제\s|좀\s|다\s|잠깐\s|잠시\s)?(?:빼|뺄|뺍|뺐|풀(?:고|게|겠|었|면|어(?:서|\s(?!파트|아파트|헤드))|\s?게요)|내려\s?놓|치우|치울|치워|치웠)/g;
  L.toolsOff = function (t) {
    var m, cut = {}; t = String(t == null ? '' : t); TOOL_OFF.lastIndex = 0;
    while ((m = TOOL_OFF.exec(t))) cut[m[1]] = m.index + m[0].length;
    Object.keys(cut).forEach(function (k) { t = t.slice(0, cut[k]).split(k).join(k.replace(/./g, ' ')) + t.slice(cut[k]); });
    return t;
  };
  L.known = function (n) { return exExact(String(n == null ? '' : n).trim()); };   // 목록에 이 이름으로 있는 운동(배운 이름 포함). 없으면 null
  // 말로 고친 글을 AI가 풀어 준 답(AI.fix) → L.parseFix 와 같은 모양. e = 고칠 카드. 쓸 것이 없으면 null
  L.gateFix = function (raw, e) {
    if (!isObj(raw)) return null;
    var res = { no: raw.not_done === true, off: false, say: '', name: '', part: '', unit: '', known: false, v: 1, names: [], sets: null }, cur = e ? L.nameKey(e.name) : '', sets = raw.change_sets === true ? gateSets(raw.sets).filter(function (x) { return x.w != null || x.r != null; }) : [], seen = {}, x;
    if (res.no) return res;
    function take(n) { n = cut(n, 40); x = exExact(n) || (L.nameOk(n) ? nameOf(n) : null); return x ? { n: x.n || x.name, p: x.p || x.part, u: x.u, k: !!x.n } : null; }
    var nm = take(raw.name);
    if (nm && L.nameKey(nm.n) !== cur) { res.name = nm.n; res.part = nm.p; res.unit = nm.u; res.known = nm.k; res.say = nm.n; }
    seen[cur] = seen[res.name ? L.nameKey(res.name) : cur] = 1;
    list(raw.alts).forEach(function (n) { var a = take(n), k = a && L.nameKey(a.n); if (!a || seen[k] || res.names.length >= 5) return; seen[k] = 1; res.names.push({ n: a.n, p: a.p, u: a.u }); });
    if (sets.length) { res.sets = sets.map(function (s) { return { w: s.w, r: s.r }; }); res.unit = unitOf(raw.unit, (e && e.unit) || 'rep'); }
    return res.name || res.sets || res.names.length ? res : null;
  };
  L.fixSchema = function () {
    return sObj({ name: sStr(), alts: sArr(sStr()), change_sets: { type: 'boolean' }, unit: sEnum(['rep', 'sec', 'min']), sets: sArr(sObj({ w: sNum(), r: sNum() })), not_done: { type: 'boolean' } });
  };

  // ---------- 수업 중간 정리 ----------
  // 수업하는 동안 받아쓴 구간이 올 때마다 값싼 AI가 앞뒤 말을 견주어 메모를 적는다(mid.js). 그 메모에서 다음 구간의 받아쓰기에 알려 줄 말을 고르고(midWords), 수업 뒤의 정리가 견주어 볼 자료를 만든다(midNotes).
  // 메모는 틀릴 수 있다. 일지에 곧바로 넣지 않고, 글에 없는 말과 이 수업에서 하지 않은 운동의 이름이 받아쓰기로 흘러가지 않게 여기서 거른다
  // mid = { ex: [{ q: 구간, n: 이름('' = 알아듣지 못함), h: 들린 말, s: 2 또렷함 · 1 앞뒤로 보아 · 0 짐작, w: 이름을 모를 때 아는 것 }], fix: [[들린 말, 맞는 말]], w: [이어서 나올 만한 말] }
  L.midSchema = function () {
    return sObj({ exercises: sArr(sObj({ i: sNum(), name: sStr(), heard: sStr(), sure: sEnum(['high', 'medium', 'low']), why: sStr() })), fixes: sArr(sObj({ heard: sStr(), meant: sStr() })), words: sArr(sStr()) });
  };
  function plainWord(w) { return [JUNK_WORD, BODY_WORD, TALK_WORD, PLAIN_WORD].some(function (re) { return re.test(w); }); }
  // 받아쓰기에 미리 알려 줄 만한 꼴인가: 숫자 없는 짧은 말
  function term(t) { return t.length >= 2 && t.length <= 30 && /[가-힣a-z]{2}/i.test(t) && !/\d/.test(t) && t.split(' ').length <= 5; }
  // 운동에 쓰는 낱말이 하나는 들어 있는가. 몸의 부위나 보통 말(무릎, 천천히, 등받이)은 엔진이 이미 잘 알아듣고, 알려 주면 엉뚱한 자리에 적을 수 있다
  function gymWord(t) { return koWords(t).split(/[\s()\/,+·]+/).some(function (w) { var k = L.evNorm(w); return k.length > 1 && !plainWord(k) && madeOf(k); }); }
  function textOf(segs) { return list(segs).map(function (x) { return L.evNorm(stripSpk(x.t)); }).join(' '); }
  function saidIn(all, t) { var k = L.evNorm(t); return k.length > 1 && all.indexOf(k) >= 0; }
  // 받은 답에서 쓸 수 있는 것만 → { ex, fix, w } 또는 null. segs = 보낸 구간 [{ i, t }], people = 이 폰에 있는 회원과 선생님의 이름
  L.gateMid = function (raw, segs, people) {
    if (!isObj(raw) || !list(segs).length) return null;
    var lo = segs[0].i, hi = segs[segs.length - 1].i, all = textOf(segs), res = { ex: [], fix: [], w: [] };
    function clean(t, n) { t = nameTidy(cut(t, n)); return !t || hasHealth(t) || L.SICK_RE.test(t) || UNWELL.test(t) || hasPerson(t, people) ? '' : t; }
    list(raw.exercises).filter(isObj).slice(0, 12).forEach(function (x) {
      var n = clean(x.name, 30), h = clean(x.heard, 30), w = clean(x.why, 30), q = Math.round(Number(x.i)), k = n && exExact(n);
      if (!n && cut(x.name, 30)) return;   // 사람이나 병을 말하는 이름
      if (/^(?:스트레칭|마사지|호흡|휴식|워밍업|웜업|몸풀기|쿨다운|이완)(?: ?운동| ?동작)?$/.test(n)) return;   // 무엇을 했는지 말해 주지 않는 이름
      if (k) n = k.n; else if (n && !L.nameOk(n, people)) { if (CARE.test(n)) return; w = w || n; n = ''; }   // "운동"처럼 이름이 못 되는 것은 모르는 운동으로 둔다
      if (n || w) res.ex.push({ q: q >= lo && q <= hi ? q : hi, n: n, h: saidIn(all, h) ? h : '', s: x.sure === 'high' ? 2 : x.sure === 'medium' ? 1 : 0, w: n ? '' : w });
    });
    list(raw.fixes).filter(isObj).forEach(function (x) {
      var h = clean(x.heard, 30), m = clean(x.meant, 30);
      if (res.fix.length < 8 && term(m) && saidIn(all, h) && !plainWord(L.evNorm(h)) && L.evNorm(h) !== L.evNorm(m)) res.fix.push([h, m]);
    });
    list(raw.words).slice(0, 40).forEach(function (t) { t = clean(t, 30); if (res.w.length < 20 && res.w.indexOf(t) < 0 && term(t) && gymWord(t)) res.w.push(t); });
    return res;
  };
  // 앞의 메모(mid)에 새 메모를 더한다. 같은 운동은 하나로 모으고, 같은 말을 다른 이름으로 다시 읽었으면 더 확실한 쪽을 쓴다
  L.midMerge = function (mid, got) {
    var ex = list(mid.ex).slice(), fix = list(mid.fix).slice();
    got.ex.forEach(function (x) {
      var k = x.n && L.nameKey(x.n), h = L.evNorm(x.h), old;
      if (!k) { if (!ex.some(function (y) { return y.q === x.q; })) ex.push(x); return; }   // 그 구간에서 알아들은 운동이 있으면 모르는 운동은 적지 않는다
      ex = ex.filter(function (y) { return y.n || y.q !== x.q; });   // 이름을 알아냈다
      old = ex.filter(function (y) { return y.n && L.nameKey(y.n) === k; })[0];
      if (old) { old.q = Math.min(old.q, x.q); old.s = Math.max(old.s, x.s); old.h = old.h || x.h; return; }
      old = h && !plainWord(h) && ex.filter(function (y) { return y.n && L.evNorm(y.h) === h && (y.q === x.q || x.s > y.s); })[0];   // 다른 구간에서 똑같이 또렷하면 같은 말로 부른 다른 운동일 수 있다
      if (old) { if (x.s >= old.s) { old.n = x.n; old.s = x.s; } return; }
      ex.push(x);
    });
    got.fix.forEach(function (p) { fix = fix.filter(function (o) { return L.evNorm(o[0]) !== L.evNorm(p[0]); }); fix.push(p); });
    mid.ex = ex.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return a[0].q - b[0].q || a[1] - b[1]; }).map(function (p) { return p[0]; }).slice(0, 40);
    mid.fix = fix.slice(-40); mid.w = got.w;
    return mid;
  };
  // 목록과 조금 달리 적은 운동 이름("씨티드 로우")이면 그 운동. 도구만 적은 것("밸런스 패드")은 운동이 아니다
  function nearEx(t) {
    if (fitToks(t).every(function (w) { return FX_TOOL.test(w) || FX_POSE.test(w) || FX_KIND.test(w) || /볼$/.test(w); })) return null;
    var f = L.fitNames(t, { n: 1 })[0]; return f && f.v >= 0.8 ? f.x : null;
  }
  // 다음 구간의 받아쓰기에 먼저 알려 줄 말: 방금 한 운동, 바로잡은 말, 이어서 나올 만한 말, 앞서 한 운동의 차례. segs = 이 수업에서 받아쓴 구간 모두
  // 이 수업에서 부르지도 하지도 않은 운동의 이름은 넣지 않는다: 비슷한 소리가 그 이름으로 적혀 하지 않은 운동이 생긴다
  L.midWords = function (mid, segs, people, max) {
    if (!isObj(mid)) return [];
    var all = textOf(segs), ex = list(mid.ex).filter(function (x) { return x && x.n && (x.s > 0 || saidIn(all, x.n)); }).reverse(), did = {}, seen = {}, out = [];
    ex.forEach(function (x) { did[L.nameKey(x.n)] = 1; });
    function add(t, word) {
      var k = L.evNorm(t), x = word && (exExact(t) || nearEx(t));
      if (out.length >= (max || 40) || seen[k] || !term(t) || (x && !did[L.nameKey(x.n)] && !saidIn(all, t)) || hasPerson(t, people)) return;
      seen[k] = 1; out.push(t);
    }
    ex.slice(0, 5).forEach(function (x) { add(x.n); });
    list(mid.fix).slice(-10).reverse().forEach(function (p) { if (gymWord(p[1])) add(p[1]); });
    list(mid.w).forEach(function (t) { add(t, true); });
    ex.slice(5).forEach(function (x) { add(x.n); });
    return out;
  };
  // 수업 뒤의 AI 정리에 함께 보낼 메모. 적은 것이 없으면 null
  L.midNotes = function (mid) {
    var ex = list(mid && mid.ex).map(function (x) { return { i: x.q, name: x.n, heard: x.h, sure: ['low', 'medium', 'high'][x.s] || 'low', why: x.w }; });
    var fix = list(mid && mid.fix).map(function (p) { return { heard: p[0], meant: p[1] }; });
    return ex.length || fix.length ? { exercises: ex, fixes: fix } : null;
  };

  // 두 문장이 같은 말인가. 회원 리포트에서 같은 말이 두 번 나오지 않게 쓴다. "○○를 할 때"와 "주세요·안내했습니다" 같은 끝말을 걷고 이어진 두 글자씩 견준다.
  // 거의 같거나(72% 이상), a 가 말한 것이 b 에 거의 다 들어 있을 때(85% 이상)만 같은 말로 본다
  function sayGrams(t) {
    var x = L.evNorm(t).replace(/^.{2,14}?[을를]할때(?:에는|는)?/, '').replace(/(?:라고|다고|고)?(?:안내|말씀)(?:했|드렸|하셨)습니다$/, '')
      .replace(/(?:하는것을|해)?(?:주세요|주시면됩니다|보세요|하세요|하시면됩니다)$/, ''), o = {}, n = 0;
    for (var i = 0; i + 1 < x.length; i++) if (!o[x.substr(i, 2)]) { o[x.substr(i, 2)] = 1; n++; }
    return { o: o, n: n };
  }
  function sameSay(a, b) {
    var A = sayGrams(a), B = sayGrams(b), hit = 0;
    if (A.n < 3 || B.n < 3) return false;
    Object.keys(A.o).forEach(function (k) { if (B.o[k]) hit++; });
    return 2 * hit / (A.n + B.n) >= 0.72 || (A.n >= 5 && hit / A.n >= 0.85);
  }
  // 원문에서 부른 말(said)이 모델이 붙인 이름(nm)과 같은 운동을 가리키는가.
  // 2 = 같은 이름, 1 = 줄임말·받아쓰기 오타 수준, 0 = 이름이 직접 나오지 않음("이거"), -1 = 다른 운동 이름
  // 현장에서 운동 이름 대신 쓰는 짧은 말. 그 부위·그 동작의 운동일 때만 같은 말로 본다(결과는 늘 1 = 확신 낮춤).
  // part = 몸 부위를 부르는 말: "이두 할게요", "종아리 스무 개"처럼 운동으로 부른 말일 때만이다("이두에 힘 들어가죠"는 운동 이름이 아니다)
  var SAID_SHORT = [
    { re: /^이두(?:근|운동)?$/, to: /이두|바이셉|^(?!.*(?:레그|리스트|햄스트링|슬라이더|제퍼슨|노르딕|티컬|스컬)).*컬/, part: 1 },
    { re: /^(?:삼두|상도)(?:근|운동)?$/, to: /삼두|트라이셉|푸[쉬시]다운|프레스다운|^킥백|^딥스|스컬크러셔|클로즈그립(?:벤치|푸[쉬시]업)|오버헤드(?:덤벨|케이블|ez바)?익스텐션/, part: 1 },
    { re: /^종아리(?:운동)?$/, to: /카프|종아리|발뒤꿈치/, part: 1 },
    { re: /^(?:오버헤드프레스|오헤프|ohp|오에이치피|밀프)$/, to: /숄더프레스|오버헤드프레스|밀리터리프레스/ },
    { re: /^런닝$/, to: /러닝머신|런닝머신|트레드밀/ },
    // 줄임말과 기구의 별명. 받아쓴 글에 이 말이 있으면 그 운동을 부른 것이다(정식 이름이 글에 나오지 않는다고 "추정한 운동"으로 밀지 않는다)
    { re: /^사이드레이즈$/, to: /^(?!.*(?:벤트오버|프론트|리어)).*(?:[래레]터럴레이즈|사이드레이즈|사이드[래레]터럴$)/ },
    { re: /^[벤밴][레래]{2}$/, to: /벤트오버.*(?:레이즈|플라이)|리어델트/ },
    { re: /^프[레래]{2}$/, to: /프론트.*레이즈/ },
    { re: /^불(?:스스|쓰쓰|스플)$/, to: /불가리안|스플릿스쿼트/ },
    { re: /^[레래]익$/, to: /레그익스텐션/ },
    { re: /^레프$/, to: /레그프레스/ },
    { re: /^루[데대]$/, to: /루마니안/ },
    { re: /^컨(?:[데대]|벤)$/, to: /컨벤셔널|^(?:바벨)?데드리프트$/ },
    { re: /^브이스쿼트$/, to: /[v브]이?스쿼트/ },
    { re: /^(?:덤숄|숄프)$/, to: /숄더프레스|오버헤드프레스/ },
    { re: /^인클(?:벤치|벤프)$/, to: /인클라인.*(?:벤치|프레스)/ },
    { re: /^인클(?:덤벨|덤프)$/, to: /인클라인.*덤벨/ },
    { re: /^덤프$/, to: /덤벨(?:벤치)?프레스/ },
    { re: /^체프$/, to: /체스트프레스/ },
    { re: /^케크$/, to: /크로스오버|케이블.*플라이/ },
    { re: /^리펙$/, to: /리버스펙|리어델트/ },
    { re: /^(?:원암|한팔)로우$/, to: /(?:원암|한팔|싱글암).*로우/ },
    { re: /^(?:이너|인어)(?:타이|싸이|사이)$/, to: /어덕[션터]|이너[타싸]이/ },
    { re: /^(?:아웃|아우터|아웃터)(?:타이|싸이|사이)$/, to: /어브덕[션터]|아(?:웃|우터|웃터)[타싸]이/ },
    { re: /^(?:[렛랫]|[렛래]트)[풀플]$/, to: /[렛랫]풀/ },
    { re: /^행레$/, to: /행잉.*레이즈/ },
    { re: /^(?:ab|에이비|앱|복근)(?:슬라이드|휠|롤러|롤아웃)$/, to: /(?:ab|에이비|앱|복근)(?:슬라이드|휠|롤)|롤아웃/ },
    { re: /^고블[릿렛랫]$/, to: /고블[릿렛랫]/ },
    { re: /^프리[처쳐](?:컬)?$/, to: /프리[처쳐]/ },
    { re: /^(?:힙|골반|엉덩이)브[릿리]지$/, to: /브[릿리]지/ },
    { re: /^그[라래]비톤$/, to: /어시스트|풀업|친업/ },
    { re: /^팔벌려뛰기$/, to: /점핑잭|팔벌려/ },
    { re: /^(?:이두|암|바이셉스?)컬$/, to: /이두|바이셉|^(?!.*(?:레그|리스트|햄스트링|슬라이더|제퍼슨|노르딕|티컬|스컬)).*컬/ }
  ].concat(['인클라인', '시티드', '라잉', '원암', '스미스', '와이드', '사이드', '프론트'].map(function (w) { return { re: new RegExp('^' + w + '$'), to: new RegExp('^(?!.*사이드라잉).*' + w), part: 2 }; }));   // 꾸밈말만 부른 것: "인클라인 할게요"
  var PART_DO = /^\s*(?:운동|도|은|는|을|부터|한\s?번|먼저|마지막|\s)*(?:할게|할\s?거|하겠|하고|하자|합시|합니다|해\s?볼|해\s?봅|갈게|가겠|가자|갑시|갑니다|들어가|들어갈|시작|\d|(?:[일이삼사오육칠팔구십백]+)\s?(?:킬로|키로|회|세트|초)|(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|스물|서른)[가-힣\s]{0,3}\s?(?:개|번|세트|셋트))/;
  var PART_LEAD = /^(?:(?:[케테]이블|덤벨|바벨|머신|기구|밴드|로프|맨몸)(?:으?로)?\s+|(?:먼저|이제|자|우선|일단)\s+)+(?=\S)/;   // "케이블로 먼저 삼두(부터 할게요)": 부위 앞에 붙는 기구와 말머리
  var PART_END = /^(?:이?요)?\s*(?:[.,?!]|$)|^(?:이?랑|하고)\s/;   // "벤치프레스하고 인클라인이요."
  function isShort(t) { var k = L.evNorm(t); return SAID_SHORT.some(function (x) { return !x.part && x.re.test(k); }); }
  // 그 말 하나로 운동을 부르는 말(말끝을 뗀 꼴). 목록에는 "앉아 흉추 회전", "템포 런", "계단"처럼 보통 말이 든 이름도 많아서, 목록에 있는 낱말이라고 다 운동을 부른 것은 아니다
  // (목록에 있는 이름을 그대로 부른 것은 namesOf 가 찾는다. 여기에는 줄이거나 붙여 부른 말만 둔다)
  var CALL_WORD = /^(?:[랫렛]|데드|데드행|벤프|힙쓰|(?:[레래]그|렉|백|하이퍼)익스|백익|힙어브|밀리터리|러시안|팔로프|우드찹|파머스(?:캐리)?|겟업|롤아웃|볼슬램|슬램볼|코펜하겐|플러터킥|홀로우바디|밴드워크|노르딕|어썰트|루마니안|불가리안|스플릿|컨벤셔널|해머|티바|러닝|로잉|스내치|스커트|펙덱|[레래]그[프익]|점핑잭|배틀로프|[돈덩]키킥|카프|리어델트|스티프|슈퍼맨|바이크|스쿼|인버티드|업라이트|아놀드|벤트오버|행잉[레래]그|암풀|마운틴)$|(?:벤치|프레스|데드리프트|스쿼트|(?:^|[^그이저])런지|레이즈|익스텐션|[쓰스]러스트|브[릿리]지|풀다운|푸[쉬시](?:업|다운)|플라이|어브?덕[션터]|풀오버|크로스오버|(?:^|[^슬쓰스플홀내])로우|(?:^|[^티로지디])컬)$/;
  var OTHER = /^(?:인터벌|달리기|뛰기|조깅|타바타|매달리기|폼롤러|[서써]킷|슬레드|줄넘기|복싱|수영|요가|필라테스|등산|스피닝|크로스핏|체력\s?측정|인바디|측정|마사지)$/, BY_WAY = /^(?:벤치에|(?:인터벌|타바타|폼롤러)로|[서써]킷으로)$/, BY_NEXT = /^(?:위|위에서?|전에|후에|뒤에|매트|깔고|풀고|밴드)$/;   // 운동 목록에 없지만 다음에 할 일을 부르는 말
  // 목록에 따로 있지만 같은 운동을 달리 부르는 이름들. 부른 말과 모델이 적은 이름이 한 줄 안에서 갈리면 다른 운동으로 보지 않는다. 기구나 손잡이를 다르게 말한 것(원암 덤벨·원암 케이블, 로프·언더그립)은 한 줄에 두지 않는다
  var TWIN = [/^(?:바벨|벤트오버|펜들레이)+로우$/, /^(?:덤벨벤트오버|덤벨)로우$/, /^원암(?:덤벨)?로우$/, /^원암(?:케이블)?로우$/, /^(?:케이블|케이블시티드|시티드)로우$/, /^(?:언더그립|리버스그립|케이블|트라이셉)*(?:푸쉬|프레스)다운$/, /^(?:로프|케이블|트라이셉)*(?:푸쉬|프레스)다운$/, /^덤벨(?:벤치)?프레스$/, /^(?:바벨|시티드|스탠딩)?(?:오버헤드|숄더|밀리터리)프레스$/, /^(?:리버스플라이|리어델트플라이|벤트오버래터럴레이즈)$/];
  // 목록 이름이 꾸밈말을 앞에 붙인 것일 때의 본래 이름(라잉 레그 컬 → 레그 컬). 없으면 ''
  function baseOf(x) {
    for (var j = 1, b; x.b == null && j <= x.k.length - 3; j++) if ((b = _exByKey[x.k.slice(j)])) x.b = b.k;
    return x.b || (x.b = '');
  }
  function twin(a, B) { return TWIN.some(function (re) { return re.test(a) && B.some(function (b) { return re.test(b); }); }); }
  // 부른 말은 잘못 받아써서 알 수 없지만("언더브릭으로 프레스") 같은 근거 문장에서 그 부위의 운동을 하겠다고 했는가("케이블로 먼저 삼두부터 해볼 건데"). names = 모델이 적은 이름의 여러 꼴(주지 않으면 어느 부위든 부른 말이 있는가)
  function partCall(quote, names) {
    var q = stripSpk(quote).replace(/\s+/g, ' ');
    return SAID_SHORT.some(function (x) {
      if (x.part !== 1 || (names && !names.some(function (n) { return x.to.test(n); }))) return false;
      for (var re = /[가-힣]+/g, m; (m = re.exec(q));) for (var n = m[0].length; n >= 2; n--) if (x.re.test(m[0].slice(0, n)) && PART_DO.test(q.slice(m.index + n))) return true;
      return false;
    });
  }
  function saidFits(said, nm, rawName, quote) {
    var v = fitsAt(said, nm, rawName, quote), t = v ? '' : heardAs(said, quote);
    if (/내외반/.test(said) && !/내외반/.test(t) && !/골반|고관절|힙/.test(koWords(nm.name))) return v;   // 누워서 하는 골반 내회전이라고 볼 때만이다. 어깨의 내회전(케이블 내회전)은 아니다
    return t && t !== said ? Math.max(0, Math.min(1, fitsAt(t, nm, rawName, String(quote).split(said).join(t)))) : v;   // 받아쓰기가 자주 틀리게 적는 말("내외반 운동")은 맞는 말로 바꿔 한 번 더 견준다
  }
  function fitsAt(said, nm, rawName, quote) {
    said = koWords(said); quote = koWords(quote); rawName = koWords(rawName);   // 영어로 부른 말도 아래 규칙(부위·꾸밈말은 이름이 아니다 …)을 똑같이 거친다
    var a0 = L.evNorm(said), a = L.evNorm(spokenKey(said)), b = L.evNorm(nm.name), b1 = L.evNorm(rawName), b2 = L.evNorm(spokenKey(rawName));
    if (a0.length < 2) return 0;
    if (/골반내회전/.test(a) && /골반내회전/.test(b2)) return a === b || a === b2 ? 2 : 1;   // 누워서 했는지, 밴드를 썼는지까지 말하기도 하고 빼기도 한다. 모두 한 운동이다
    var same = a === b || a === b2 || a0 === b || a0 === b1, tail = said.replace(PART_LEAD, ''), t0 = L.evNorm(tail);
    for (var i = 0; i < SAID_SHORT.length; i++) {
      var sh = SAID_SHORT[i]; if (!sh.re.test(sh.part === 1 ? t0 : a0) || (!sh.part && same)) continue;
      if (sh.part) {
        var q = stripSpk(quote).replace(/\s+/g, ' '), p = q.indexOf(said), z = q.slice(p + said.length);
        if (p < 0 || !(PART_DO.test(z) || (sh.part > 1 && PART_END.test(z)))) return 0;
      }
      return [b, b1, b2].some(function (x) { return sh.to.test(x); }) ? 1 : 0;
    }
    if (same) return NOT_NAME.test(a0) ? 0 : a0 !== b && /rdl|알디엘|^밴치$|롱풀|사[레래]{2}/.test(a0) ? 1 : 2;
    if (NOT_NAME.test(a0)) return 0;
    var B = [b, b1, b2];
    // 꾸밈말이 붙은 이름(라잉 레그 컬·바벨 스쿼트)은 목록에 있는 본래 이름과도 견준다: 원문에는 "렉 컬", "스커트"만 있을 수 있다
    if (nm.base) B.push(L.evNorm(nm.base), L.evNorm(spokenKey(nm.base)));
    if (B.some(function (x) { return x.length >= 2 && (x.indexOf(a) >= 0 || x.indexOf(a0) >= 0 || (!NOT_NAME.test(x) && (a.indexOf(x) >= 0 || a0.indexOf(x) >= 0))); })) return 1;
    // "내회전 운동": 이름 뒤에 "운동"을 붙여 부른 것. "햄스트링 운동"처럼 부위를 부른 말은 아니다
    var a1 = a.replace(/운동$/, ''); if (a1 !== a && a1.length >= 3 && ![NOT_NAME, BODY_WORD, MUSCLE].some(function (re) { return re.test(a1); }) && B.some(function (x) { return x.indexOf(a1) >= 0; })) return 1;
    // 둘 다 목록에 있는 이름인데 서로 다르면 다른 운동이다(글자가 비슷해도: 풀업·푸쉬업)
    var xs = exExact(said);
    if (xs && nm.x) return xs.i === nm.x.i ? 2 : twin(xs.k, [nm.x.k]) ? 1 : -1;
    var ms = a0.length >= 3 ? L.matchExercise(said) : null, mn = ms && L.matchExercise(rawName);
    if (ms && mn && ms.i === mn.i) return 1;
    if (B.concat(xs || !nm.x ? [] : baseOf(nm.x) || []).some(function (x) { return similar(a, x, 0.7) || similar(a0, x, 0.7); })) return 1;   // 목록에 있는 이름(라잉 레그 컬)도, 부른 말이 목록에 없는 오타일 때는("렉 컬") 본래 이름과 견준다
    // 가운데 말을 줄여 부른 것: "원암 로우"(원 암 덤벨 로우). 부른 낱말이 모두 그 이름 안에 있고, 꾸밈말이 아닌 낱말이 하나는 있어야 한다
    var ws = String(said).replace(/(^|\s)(\S)\s+(?=\S)/g, '$1$2').split(/\s+/).map(function (w) { return L.evNorm(w.length > 3 ? w.replace(/으로$/, '') : w); }).filter(Boolean);   // "언더그립으로 프레스"
    if (!xs && ws.length >= 2 && ws.some(function (w) { return !NOT_NAME.test(w); }) && B.some(function (x) { return ws.every(function (w) { return w.length >= 2 && (x.indexOf(w) >= 0 || x.indexOf(L.evNorm(spokenKey(w))) >= 0); }); })) return 1;
    // 목록에 없는 영어 이름("jefferson curl" → "제퍼슨 컬"): 남은 영어는 견줄 수 없으므로 한글로 바뀐 낱말이 모두 그 이름 안에 있으면 맞는 것으로 본다
    if (!nm.x && /[a-z]{3}/i.test(said)) { ws = said.split(/\s+/).filter(function (w) { return !/[a-z]/i.test(w); }).map(L.evNorm); if (ws.some(function (w) { return w && !NOT_NAME.test(w); }) && ws.every(function (w) { return b.indexOf(w) >= 0; })) return 1; }
    return xs ? (twin(xs.k, B) ? 1 : -1) : partCall(quote, B) ? 1 : 0;
  }
  // 부른 말을 이름과 대볼 수 없을 때(saidFits 가 0), 운동 이름을 잘못 받아썼거나 동작을 풀어 부른 말로 볼 수 있는가("레버 파인드 스쿼트", "허벅지 안쪽 쓰는 거").
  // 말끝이 이어지거나 끝난 문장 토막("손 짚으시고"), 가리키기만 하는 말("이거", "저기 기구"), 부위·기구·자세뿐인 말, 아는 다른 운동을 부른 말("스커트"인데 바벨 로우), 종류가 다른 말("언더브릭으로 프레스"인데 레그 익스텐션)이면 아니다
  var POINTING = new RegExp('^(?:이|그|저|요|여기|저기|거기|[이그저]쪽|[이그저]렇게|[이그저]런|[이그저요]거|[이그저요]걸|거|것|하는|하던|했던|같은|똑같은|처음|마지막|with|위드|' +
    '디클라인|리버스|언더그립|오버그립|내로우|투암|양팔|양손|양쪽|한쪽|한손|번갈아|크게|작게|천천히|빨리|빠르게|가볍게|무겁게|안쪽|바깥쪽|왼쪽|오른쪽|반대쪽|위|아래|옆|뒤|앞|' +
    '(?:\\d+(?:\\.\\d+)?|[일이삼사오육칠팔구십백]+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|스물|서른)(?:킬로|키로|kg|개|번|번째|회|세트|셋트|초|분)?|번째|킬로|키로|kg)(?:은|는|이|가|을|를|도|만|로|으로|씩|요|예요|에요)?$', 'i');
  var KIND = /(?:벤치|프레스|데드리프트|스쿼트|런지|레이즈|익스텐션|러스트|브[릿리]지|풀다운|푸[쉬시](?:업|다운)|플라이|덕[션터]|풀오버|크로스오버|로우|컬)$/;
  // 몸의 느낌이나 자세를 고쳐 주는 말, 운동과 상관없는 이야기("엉덩이 꽉 조이는 느낌으로", "어제 술자리")
  var LIFE_WORD = /느낌|자극|위치|방향|각도|시선|조금|살짝|약속|학교|학원|친구|회사|직장|주차|아파트|동네|병원|여행|휴가|주말|평일|날씨|드라마|영화|뉴스|노래|커피|음식|가슴살|고기|술|저녁|점심|아침|어제|그저께|내일|모레|예전에|옛날|우리|남편|아내|와이프|아들|엄마|아빠|부모|동생/;
  function garbled(said, nm, rawName, quote) {
    said = koWords(said).replace(PART_LEAD, '');
    var a = L.evNorm(said), k = L.evNorm(spokenKey(said)), B = [L.evNorm(nm.name), L.evNorm(rawName), L.evNorm(spokenKey(rawName))], x, w;
    if (/(?:고|서|면서|며|다가|려고|으면|지만|는데|[요죠다까])$/.test(a) || LIFE_WORD.test(said) || /^(?:제|저|내(?!회전|외반|전근|로우)|네(?!발))\s?[가-힣]/.test(said)) return false;   // 자세를 설명하거나 시키는 말의 한 토막("무릎 쭉 펴시고", "제가 눌러 드릴게요")이나 사담이다
    function inName(t) { return B.some(function (b) { return b.indexOf(t) >= 0; }); }
    if (SAID_SHORT.some(function (s) { return s.re.test(a) || s.re.test(k); })) return false;
    if (said.split(/\s+/).every(function (t) { t = L.evNorm(t); return t.length < 2 || NOT_NAME.test(t) || POINTING.test(t); })) return false;
    if (CALL_WORD.test(a)) { w = KIND.exec(a); if (!w || !inName(w[0])) return false; }
    x = L.matchExercise(said);
    if (x && x.k.length >= 3 && k.indexOf(x.k) >= 0 && !inName(L.evNorm(x.n.split(' ').pop()))) return false;
    // 근거 글에서 부위를 불러 시켰는데("상도부터 해 볼 건데") 그 부위의 운동이 아니다
    return partCall(quote, B) || !partCall(quote);
  }
  // 이 운동을 부르는 말이 그 글에 있는가(정식 이름·줄임말·받아쓰기 오타). 세 낱말까지 붙여 견준다
  var CALL_JOSA = /(?:부터|까지|이랑|랑|하고|으로|로|은|는|을|를|도|이|가|와|과|에서|에|만|요|에요|예요|입니다|죠|고요|이고|이?라고|이라서?|니까|인데|네요|쪽)$/, CALL_DO = /^(?:하|할|합|해|했)[가-힣]{0,5}$/;
  // 낱말과, 뒤에 붙은 말을 떼어 본 꼴들: "벤치부터는" → 벤치부터, 벤치 · "해머해 (볼게요)" → 해머 · "해머했어요" → 해머했어, 해머(이름 안의 "해"부터 떼어 버리지 않게 모든 자리를 본다)
  function bares(w) {
    for (var o = [w], i = 0; i < o.length; i++) {
      var x = o[i], t = [x.replace(CALL_JOSA, ''), x.replace(/이랑$/, '이')];
      for (var j = Math.max(1, x.length - 6); j < x.length; j++) if (CALL_DO.test(x.slice(j))) t.push(x.slice(0, j));
      t.forEach(function (y) { if (y && o.indexOf(y) < 0) o.push(y); });
    }
    return o;
  }
  function calls(text, nm, rawName) {
    var t = L.evNorm(stripSpk(text)), ts = L.evNorm(spokenKey(stripSpk(text)));
    if ([nm.name, rawName, spokenKey(nm.name)].some(function (n) { var k = L.evNorm(n); return k.length >= 2 && (t.indexOf(k) >= 0 || ts.indexOf(k) >= 0); })) return true;
    var ws = stripSpk(text).split(/[^0-9A-Za-z\uac00-\ud7a3]+/).filter(Boolean);
    for (var i = 0; i < ws.length; i++) for (var n = 1; n <= 3 && i + n <= ws.length; n++) {
      if (bares(ws.slice(i, i + n).join(' ')).some(function (w) { return saidFits(w, nm, rawName, text) > 0; })) return true;
    }
    return false;
  }
  // 근거 글이 "우리도 언젠가 벤치프레스 합시다. 봉부터."처럼 때를 정하지 않은 말뿐인가. 그렇다면 다음 수업에 하기로 한 운동으로 올리지 않는다(계획에 끼어들지 않게).
  // 모델은 수업 전체를 읽고 "다음에 한다"고 적었고 이 검사는 근거 글만 본다. 그래서 근거 글이 처음부터 끝까지 아래 적어 둔 말로만 되어 있을 때만 거른다.
  // 적어 두지 않은 말이 하나라도 섞이면("담달에", "25일부터", "… 하자던 거", "언젠가가 아니라 바로", 뒤에 이어진 "넣을게요", 다른 운동 이름, 줄여 옮긴 자리 "…") 모델의 판단을 그대로 따른다.
  // (때를 정한 말을 적어 두고 그 말이 없으면 거르는 쪽은 쓰지 않는다: 빠뜨린 말마다 하기로 한 운동이 계획에서 사라진다.)
  // 견주는 글에서 N = 이 운동의 이름(목록 이름이나 모델이 적은 이름 그대로), 마침표 = 문장이 끝난 곳, | = 말하는 사람이 바뀐 곳. 띄어쓰기·쉼표·따옴표·괄호는 지운다.
  // 운동 줄(next_time)로 왔으면 "이름만 나온 운동"으로 확인 항목에 남고, 그렇지 않으면 확실하지 않은 점에 한 줄을 남긴다(L.gateAi 의 left).
  var SOMEDAY = (function () {
    var sd = '언젠[가간](?:는|은|도)?', j = '(?:도|은|는|을|를|이|가|만)?',
      w = '(?:우리|저희|저|나|회원님)(?:도|는|은)?|다?같이|함께|꼭|진짜|정말|한번쯤?|나중에|(?:꾸준히|열심히|이렇게|계속)하(?:시면|면|다보면)',   // 이름과 "언젠가" 둘레에 붙는 말
      kg = '(?:\\d+|[일이삼사오육칠팔구십백]+)(?:킬로|키로|kg)(?:로|도|까지|를|을)?',
      yes = '네|예|넵|응|아|음|어|그래요?|그럼요|그렇죠|그쵸|맞아요|좋아요|좋죠|좋습니다|알겠습니다',                                 // 맞장구
      how = '빈?봉부터|맨몸부터|가볍게|천천히|' + kg,                                                                          // 같은 사람이 곧바로 덧붙인 토막. 남의 바람에 답한 "네 봉부터"는 하기로 한 말일 수 있어 치지 않는다
      may = '[거꺼](?:예요|에요|야|죠)|[겁껍]니다', be = '(?:하|하시|해보|해보시|들|드시)',
      end = [
        '(?:합|해봅|하십|해보십)시다', '(?:하|해보)시?(?:죠|지요)', '(?:하|해보)자', '(?:해|해봐|하세|해보세)요?', '(?:하|해보)고싶(?:어요?|습니다|네요|은데요)',
        '(?:해|해봐|하셔|해보셔)야(?:죠|지요?|[돼되]요|해요|합니다|겠죠)',
        '(?:할|하실|해볼|해보실|들|드실)(?:까요?|게요?|께요?|' + may + '|수있(?:어요|습니다|겠죠|을(?:까요|' + may + ')))',
        be + '게(?:될|되실)(?:' + may + ')', be + '겠(?:죠|습니다|네요)', '(?:하|드)는날이(?:올(?:' + may + ')|오겠죠)'
      ].join('|'),
      m = '(?:' + w + ')*';
    return new RegExp('^\\|?(?:(?:' + yes + '|그럼|그러면)[.|]*)*' + m + '(?:' + sd + m + 'N' + j + '|N' + j + m + sd + ')(?:' + w + '|' + kg + ')*(?:' + end + ')\\.*(?:(?:' + how + ')\\.*)*\\|?(?:(?:' + yes + ')[.|]*)*$');
  })();
  function someday(quote, nm, rawName) {
    var q = cut(quote, 301); if (q.length > 300) return false;   // 300자를 넘는 근거는 "그 말뿐"이 아니다
    var mi = mentionIdx(q.replace(SPK_RE, '$1|'));               // mi.s 는 소문자라 N 은 이름 자리에만 있다
    return [nm.name, rawName].some(function (n) {
      return spansOf(mi, L.evNorm(n)).some(function (sp) {
        var t = mi.s.slice(0, mi.pos[sp[0]]) + 'N' + mi.s.slice(mi.pos[sp[1] - 1] + 1);
        return SOMEDAY.test(t.replace(/\.{2,}/g, '…').replace(/[?!;]/g, '.').replace(/[\s,~'"“”‘’()]/g, ''));
      });
    });
  }
  // 트레이너가 새로 말한 글이 이 운동을 부르는가(벤치 = 벤치프레스). 아님·빼기로 답한 운동을 다시 찾게 할지 정할 때 쓴다.
  // 다른 운동의 이름으로 쓰인 낱말은 치지 않는다: "숄더 프레스"의 프레스는 레그 프레스가 아니고, "고블릿 스쿼트"는 스쿼트를 부른 것이 아니다.
  // 제 이름이 그대로 나오면 그 안에 다른 운동의 이름이 들어 있어도 부른 것이다("사이드 플랭크"의 플랭크, "덤벨 벤치프레스"의 벤치프레스).
  // 줄여 부른 말에 다른 말이 붙어 있어도 알아듣는다: "벤치까지", "벤치했습니다", "벤치40킬로"
  var SAID_TAIL = /(?:까지|부터|요|(?:했|였|이었)[\uac00-\ud7a3]*|\d[0-9A-Za-z\uac00-\ud7a3.]*)$/, SAID_JOSA = /(?:이랑|랑|하고|으로|로|은|는|을|를|도|이|가|와|과|에서|에|만)$/;
  L.callsEx = function (text, name) {
    var nm = nameOf(name); if (!nm) return false;
    var ws = stripSpk(String(text || '')).split(/[^0-9A-Za-z\uac00-\ud7a3]+/).filter(Boolean), me = U.norm(nm.name), me2 = U.norm(name);
    var cut = function (w) { var b = w.replace(SAID_TAIL, '').trim(); return b.length >= 2 ? b : w; }, mine = function (w) { var k = U.norm(w); return !!k && (k === me || k === me2); };
    for (var n = 5; n; n--) for (var i = 0; i + n <= ws.length; i++) {   // 다섯 낱말까지: 긴 이름(싱글 레그 힙 쓰러스트)도 통째로 한 운동으로 본다
      var w = ws.slice(i, i + n).join(' '); if (w.indexOf('|') >= 0) continue;
      var fs = [w, w.replace(SAID_JOSA, ''), cut(w), cut(w).replace(SAID_JOSA, '')], x = null;   // "풀다운이요" → 풀다운, "벤치도요" → 벤치
      if (fs.some(mine)) return true;
      fs.some(function (f) { x = exExact(f); return !!x; });
      if (x) { if (U.norm(x.n) === me) return true; for (var j = 0; j < n; j++) ws[i + j] = '|'; }
    }
    var rest = function (l) { return l.join(' ').split('|').some(function (t) { return !!t.trim() && calls(t, nm, name); }); };
    return rest(ws) || rest(ws.map(function (w) { return w === '|' ? w : cut(w); }));
  };
  // 다음 수업 설명에서 하기로 한 말만 남긴다: "런지 말고 스쿼트", "스쿼트보다 가볍게", "데드리프트는 당분간 안 합니다"의 앞 이름은 하기로 한 운동이 아니다
  // (마디마다 본다. "무게 빼고", "무리하지 말고"는 그 말만 뺀다: 앞의 "스쿼트는"은 남는다)
  var NOT_DO = /(?:(?:^|\s)(?:안\s?(?:하(?!고\s?다음)|합|할|해|한)|못\s?(?:하(?!고\s?다음)|합|할|해(?!도|서?\s?다음)|한)|하지\s?(?:않(?!고\s?다음)|마|말|못(?!\s?(?:해서?|했으니|했으므로|했기에)\s?다음))|뺍니다|뺄|빼기로|쉽니다|쉴|쉬겠|쉬기로|제외(?!하고(?:\s|$)|$)|생략(?!하고\s?다음)|건너(?:뜁|뛸|뛰(?!고\s?다음)))|[은는]\s패스[하합할])[가-힣]*/;
  var HOW = /(?:(?:무게|중량|원판|힘|반동)[을를은는도만]?(?:\s?(?:\d+(?:\.\d+)?\s?(?:kg|킬로)(?:씩|만|\s?정도)?|하나|한 장|조금|살짝|좀|더))*|\d+(?:\.\d+)?\s?(?:kg|킬로|초|분)(?:씩|만|\s?정도)?(?:\s?더)?)\s?(?:뺍|뺄|빼|쉽|쉴|쉬)[가-힣]*|(?:웜업|워밍업|준비\s?운동|스트레칭|휴식|쉬는\s?시간|세트|동작)[을를은는도]?\s?(?:생략|건너[뛰뜁뛸])[가-힣]*/g;   // 하는 방법이다: 그 말만 지운다
  // "런지는 무릎이 아파서 당분간 쉬고": 이름과 "쉬고" 사이의 까닭과 기간은 건너뛴다. "잠깐 쉬고 이어서", "세트 사이에 쉬고", "벨트 빼고"는 하는 방법이라 그대로 둔다
  var REST_WHY = /([은는을를도만])\s(?!(?:잠깐|잠시|좀|조금|한\s?번)만?\s쉬고\s(?:이어|다시|계속|마저|\S+\s?세트))(?:(?:(?!하고\s|\S*[은는]\s)\S+\s){0,4}\S*(?:때문에|[^에]서|니까|때까지|라)\s)?(?:(?:당분간|한동안|잠시|잠깐|좀|조금|일단|우선|아예|그냥|이제|앞으로|다음|이번|(?:이번|다음|한|두|몇|일|\d+)\s?(?:주일?|달|번|수업|시간))(?:\s?(?:은|는|만|간|동안|정도|까지만?|에는?|에도|엔|부터))?\s)*(?=(?:빼고|쉬고|제외하고)요?(?:\s|$))/g;
  L.agreed = function (text) {
    return String(text == null ? '' : text).replace(HOW, ' ').replace(REST_WHY, '$1 ').split(/[.,()]/).map(function (c) {
      for (var m = NOT_DO.exec(c); m; m = NOT_DO.exec(c)) { var h = c.slice(0, m.index), k = h.lastIndexOf('하고 '); c = (k < 0 ? '' : h.slice(0, k + 3)) + ' | ' + c.slice(m.index + m[0].length); }
      var o = [];
      c.split(/\s+/).forEach(function (w, i, l) {
        var one = /^(?:대신에?|말고요?|빼고요?|쉬고요?|제외|제외하고)$/.test(w);
        if (!one && (!/[가-힣](?:보다|만큼|말고|대신에?)$/.test(w) || (/보다$/.test(w) && /^(?:먼저|나중)/.test(l[i + 1] || '')))) { o.push(w); return; }   // "런지보다 먼저"는 둘 다 한다
        if (one) o.pop();
        if (!/^(?:지난|저번|오늘|이번|평소|처음|전|예전|어제|지금)/.test(w)) while (o.length && !/(?:[은는을를로고게서에며면|]|[^라]이|까지|부터|만)$/.test(o[o.length - 1])) o.pop();   // "사이드 래터럴 레이즈 빼고"는 세 낱말이 한 이름이다
        o.push('|');
      });
      return o.join(' ');
    }).join(' . ').replace(/\|/g, ' . ');
  };
  // 모델이 "했다"고 적었지만 근거 문장 스스로가 오늘 한 일이 아니라고 말하는 경우. 사유를 돌려주고, 해당 없으면 ''
  // 하지 않는다("안 할게요", "빼고", "하려고 했는데 … 못 했네요"), 앞으로 한다("다음 시간에", "나중에"), 집에서 한다, 지난 일이다("어제 … 했어요")
  // 뒤에 있을 일이 까닭일 뿐인 말: "다음 주 여행 가시니까 스쿼트 많이 할게요", "나중에 풀업 하시려면 랫풀다운을", "제가 다음 수업이 있어서". 오늘인지 다음인지 글만으로는 알 수 없으니 트레이너에게 묻는다
  var WHY = /(?:나중에\s[^.?!]*?려면|다음\s?수업이?\s?있[가-힣]*|(?:다음|담)\s?(?:주|달|시간|번)(?:에|부터)?\s[^.?!]*?(?:여행|휴가|출장|결혼식|촬영|바프|프로필|시합|대회|마라톤|골프|등산|시즌|인바디|검진|못\s?오|안\s?오)[^.?!]*?(?:[^테]니까|라서?|때문에))\s/;
  function notToday(quote, said) {
    var q = stripSpk(quote).replace(/\s+/g, ' '), p = said ? q.indexOf(said) : -1;
    if (p < 0) return '';
    var pre = q.slice(0, p), post = q.slice(p + said.length), sent = post.split(/[.?!]/)[0];
    var go = /할게|갈게|하겠습|가겠|갑니다|시작|해\s*볼|하나\s*둘|\d\s*(?:개|회)/;
    if (/^\s*(?:은|는|을|를|이|가|도)?\s*(?:오늘은?\s*)?(?:하지\s*(?:않|말|마)|빼고|빼겠|뺄게|말고|생략|건너)/.test(post)) return '확실하지 않음';
    if (/(?:^|\s)(?:안|못)\s*(?:할게|할\s*거|하겠네|하겠습|하고\s*(?:갈|넘)|했네)|빼는\s*걸로|있다가\s*(?:할|하)|그때\s.*할\s*(?:거|게)|빼고\s*(?:갈게|하겠|할게)|당분간/.test(sent)) return '확실하지 않음';
    if (/하려고\s*했|하려다/.test(sent) && !go.test(sent)) return '확실하지 않음';
    if (/오늘|지금|이제/.test(q)) return '';
    if (/다음\s*(?:시간|수업|(?:주|달)(?=부터|에|엔|는|쯤|[^가-힣]|$)|번에는|번\s*수업|피티|pt)|나중에/i.test(pre) || /나중에/.test(sent)) return WHY.test(pre) && !/다음|나중에/.test(pre.replace(WHY, ' ') + sent) ? '확실하지 않음' : '다음에 하겠다고 말한 운동';
    if (/집에서(?!도)|숙제/.test(pre)) return '확실하지 않음';
    if (/어제|그저께|엊그제|주말에|지난\s*(?:주|번|시간|수업)|저번/.test(pre) && /^[^.?!]{0,12}(?:했|하셨|했었|하고\s*왔|뛰셨)/.test(post) && !go.test(post)) return '확실하지 않음';
    return '';
  }
  // 그 운동을 하고 있었다는 말이 근거 문장에 있는가(시작을 알림·횟수·무게·자세 지시·칭찬), 또는 바로 뒤에 숫자를 세는 말이 이어지는가.
  // 운동 이름이 든 질문·설명·남 이야기("스쿼트는 언제부터 해요?", "티바 로우는 허리 힘이 먼저예요")를 제안에서 뺀다.
  var ACT_RE = /\d|하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열 ?(?:개|번|걸음|두|세|네)|스무|스물|킬로|키로|세트|셋트|[두세네섯곱덟홉열무러] ?개|[일이삼사오육칠팔구십] ?초|게요|께요|하겠|가겠|갑니다|갑시다|합니다|합시다|하자|가자|봅시다|볼게|볼까|시작|세요|세여|십시오|버티|버텨|마지막|마무리|이번|이제|다음은|했습니다|하셨|했어|해냈|잘하|잘했|좋아요|좋습니다|좋았|그렇죠|천천히|않게|말고|내려|올려|올리|당기|당겨|밀어|펴고|잡고|들고/;
  var COUNT_RE = /하나둘|둘셋|셋넷|넷다섯|다섯여섯|여섯일곱|일곱여덟|여덟아홉|아홉열|오사삼/;
  function acted(quote, after) { return ACT_RE.test(stripSpk(quote)) || COUNT_RE.test(after || ''); }
  // 글 안에서 낱말의 첫머리에 나오는 운동 이름 찾기용 색인
  function mentionIdx(text) {
    var s = String(text == null ? '' : text), n = '', starts = {}, pos = [], fresh = true;
    try { s = s.normalize('NFC'); } catch (e) { }
    s = s.toLowerCase();
    for (var i = 0; i < s.length; i++) {
      if (/[0-9a-z\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/.test(s[i])) { if (fresh) starts[n.length] = 1; n += s[i]; pos.push(i); fresh = false; }
      else fresh = true;
    }
    return { n: n, starts: starts, s: s, pos: pos };   // s = 견준 글(NFC·소문자), pos[k] = n 의 k 번째 글자가 s 에서 있던 자리
  }
  // 낱말 첫머리에서 시작하는 key 의 자리들 [[시작, 끝]…]
  function spansOf(mi, key) {
    var out = [];
    if (!key || key.length < 2) return out;
    var p = mi.n.indexOf(key);
    while (p >= 0) { if (mi.starts[p]) out.push([p, p + key.length]); p = mi.n.indexOf(key, p + 1); }
    return out;
  }
  function mentions(mi, key) { return spansOf(mi, key).length > 0; }
  var _exHead = null;
  // 글에 나오는 목록 운동 이름들(낱말 첫머리에서 시작하는 가장 긴 이름만). covered = 이미 다른 이름으로 읽은 자리
  function listMentions(mi, covered) {
    if (!_exHead) {
      _exHead = {};
      L.exList().forEach(function (x) { var k = L.evNorm(x.n); if (k.length < 2) return; (_exHead[k.slice(0, 2)] = _exHead[k.slice(0, 2)] || []).push({ k: k, n: x.n }); });
      Object.keys(_exHead).forEach(function (h) { _exHead[h].sort(function (a, b) { return b.k.length - a.k.length; }); });
    }
    var out = [], until = 0;
    Object.keys(mi.starts).map(Number).sort(function (a, b) { return a - b; }).forEach(function (p) {
      if (p < until || (covered || []).some(function (sp) { return p >= sp[0] && p < sp[1]; })) return;
      var c = _exHead[mi.n.substr(p, 2)] || [];
      for (var i = 0; i < c.length; i++) if (mi.n.substr(p, c[i].k.length) === c[i].k) { if (out.indexOf(c[i].n) < 0) out.push(c[i].n); until = p + c[i].k.length; break; }
    });
    return out;
  }
  // 아직 이름으로 읽지 않은 자리만 남기고, 말버릇 표기(렛풀다운·RDL)를 목록 표기로 바꾼 색인
  function spokenIdx(mi, covered) {
    var a = mi.n.split(''), st = Object.keys(mi.starts).map(Number), n, starts = {};
    covered.forEach(function (sp) { for (var i = sp[0]; i < sp[1]; i++) a[i] = ' '; });
    n = a.join('');
    SPOKEN.forEach(function (p) {
      var hits = [];
      n = n.replace(p[0], function (m) {
        var a = arguments, r = typeof p[1] === 'function' ? p[1].apply(null, a) : p[1].replace(/\$(\d)/g, function (x, i) { return a[i] || ''; });   // '$1회전' 처럼 앞말을 남기는 것
        hits.push([a[a.length - 2], m.length, r.length]); return r;
      });
      if (hits.length) st = st.map(function (s) {
        var d = 0;
        for (var i = 0; i < hits.length; i++) { if (s >= hits[i][0] + hits[i][1]) d += hits[i][2] - hits[i][1]; else if (s > hits[i][0]) return -1; }
        return s + d;
      }).filter(function (s) { return s >= 0; });
    });
    st.forEach(function (s) { starts[s] = 1; });
    return { n: n, starts: starts };
  }
  // 한 글자만 다르게 적힌 목록 이름(랩풀다운·스콰트)과, 앞말을 뗀 이름(풀다운·레이즈). 이름 뒤에는 조사나 낱말 끝이 와야 한다
  var NAME_TAIL = /^(?:$|은|는|이|가|을|를|도|와|과|로|으로|에|의|만|까지|부터|랑|처럼|보다|하|할|했|때)/;
  function looseMentions(mi, covered) {
    var out = [], st = Object.keys(mi.starts).map(Number).sort(function (a, b) { return a - b; });
    st.forEach(function (p) {
      if (covered.some(function (sp) { return p >= sp[0] && p < sp[1]; })) return;
      function tail(e) { for (var i = 0; i < st.length; i++) if (st[i] >= e) return mi.n.slice(e, st[i]); return mi.n.slice(e); }
      var h = /^(?:풀다운|푸[쉬시]다운|로우|프레스|레이즈|익스텐션|플라이|쓰러스트|[래레]터럴)/.exec(mi.n.slice(p)), t = h ? tail(p + h[0].length) : '';
      if (h && (t || !/^(?:로우|플라이)$/.test(h[0])) && NAME_TAIL.test(t)) { out.push(h[0]); return; }
      var hit = L.exList().filter(function (x) {
        var k = L.evNorm(x.n), n = k.length, w = mi.n.substr(p, n), d = 0, at = -1;
        if (n < 3 || w.length !== n) return false;
        for (var i = 0; i < n; i++) if (w[i] !== k[i]) { at = i; if (++d > 1) return false; }
        if (d !== 1 || (at === n - 1 && /[은는이가을를도로에의만]/.test(w[at]))) return false;
        return NAME_TAIL.test(tail(p + n)) && similar(w, k, 0.8);
      }).sort(function (a, b) { return b.k.length - a.k.length; })[0];
      if (hit && out.indexOf(hit.n) < 0) out.push(hit.n);
    });
    return out;
  }
  // 이름 뒤에 붙는 조사: 받침이 있으면 a, 없으면 b. 끝의 괄호는 건너뛰고("돈키 킥 (머신)"), 숫자와 영문 약자는 읽는 소리로 본다(8 팔 · RDL 엘)
  function josa(t, a, b) {
    var c = String(t).replace(/[^0-9a-z가-힣]+$/i, '').slice(-1), k = c.charCodeAt(0) - 0xAC00, f = k >= 0 && k <= 11171 ? k % 28 : /[178lr]/i.test(c) ? 8 : /[036mn]/i.test(c) ? 1 : 0;
    return f && !(a === '으로' && f === 8) ? a : b;
  }
  L.josa = josa;
  // 새 이름의 받침에 맞는 조사
  function josaOf(name, j) {
    var c = name.charCodeAt(name.length - 1) - 0xAC00, f = c % 28;
    if (!(c >= 0 && c < 11172)) return j;
    var p = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['으로', '로']];
    for (var i = 0; i < p.length; i++) if (p[i].indexOf(j) >= 0) return i === 4 && f === 8 ? '로' : p[i][f ? 0 : 1];
    return j;
  }
  // 글 속의 운동 이름을 새 이름으로 바꾸는 함수. 띄어쓰기가 달라도 찾고, 더 긴 다른 운동 이름(바벨 스쿼트) 안에 든 이름(스쿼트)은 그 운동 이야기이므로 두며, 조사를 새 이름에 맞춘다.
  L.renamer = function (from, name, names) {
    function pat(k) { return k.split('').map(function (c) { return c.replace(/[^0-9a-z가-힣]/i, '\\$&'); }).join('[\\s\\-·_]*'); }
    if (from.length < 2 || from === U.norm(name)) return function (t) { return t; };
    var keep = {}, li = L.exList().map(function (x) { return x.n; }).filter(function (n) { return n.indexOf('(') < 0; });   // '랫풀다운 (뒤로)' 같은 이름은 보통 글("랫풀다운 뒤로 갈수록")과 구분되지 않는다
    names.concat(li, [name]).forEach(function (x) { var k = U.norm(x); if (k.length > from.length && k.indexOf(from) >= 0) keep[k] = 1; });
    var l = Object.keys(keep).sort(function (a, b) { return b.length - a.length; }).map(pat);
    var re = new RegExp('(' + (l.length ? l.join('|') : '(?!)') + ')|' + pat(from) + '(?:(은|는|이|가|을|를|과|와|으로|로)(?![가-힣]))?', 'gi');
    return function (t) { return typeof t === 'string' ? t.replace(re, function (all, other, j) { return other ? all : name + (j ? josaOf(name, j) : ''); }) : t; };
  };
  // about 에 적혔지만 운동 이름이 아닌 말(자세·호흡·하체 운동·생활 습관 …)
  var TOPIC = /^(?:오늘|전체|전반|공통|기타|일반|수업|생활|습관|식단|식사|수면|수분|컨디션|체력|유연성|가동성|균형|밸런스|근력|근육|자극|통증|자세|호흡|복압|동작|운동|스트레칭|마무리|준비|워밍업|웜업|정리|휴식|회복|마사지|유산소|전신|상체|하체|코어|복근|뱃살|가슴|등|어깨|팔꿈치|팔|손목|허리|골반|고관절|엉덩이|둔근|다리|무릎|발목|발|목|햄스트링|종아리|이두|삼두|걷기|산책|계단|자전거|집|숙제|목표|무게|중량|횟수|세트|시간|강도|속도|집중|출석|꾸준함|적인|부위|방향|관리|및|와|과|의)+$/;
  // 다음 수업에 하겠다고 말한 것이 운동 이름이 아니라 부위일 때("다음 주에는 등 할게요" → "등 운동"). 그대로 올려 계획을 짜는 AI 가 그 부위의 운동을 고르게 한다(ai.js 의 SYS_PLAN 1번)
  var PARTS = ['전신|온몸', '상체|상하체', '하체|상하체|다리|허벅지|벅지|대퇴|내전근|햄스트링|종아리', '엉덩이|대둔근|중둔근|둔근|힙업|힙', '코어|복근|뱃살|상복부|하복부|복부|복사근|옆구리|배', '가슴|대흉근|흉근', '등|광배|활배|승모', '어깨|삼각근', '팔뚝|팔|이두|삼두|전완', '허리|기립근', '유산소'],
    PART_SIDE = '(?:앞|뒤|뒷|옆|윗|위|아랫|아래|안쪽|바깥쪽|전면|측면|후면|상부|중부|하부)?',   // 뒷어깨, 윗배, 앞허벅지, 후면 어깨
    PART = '(?:' + PART_SIDE + '(?:' + PARTS.join('|') + '))';
  var PART_ONLY = new RegExp('^(?:다음(?:주|시간|수업)?|근력)?(?:' + PART + '(?:근육|근)?(?:운동)?(?:이랑|랑|하고|와|과|및)?)+(?:안쪽|바깥쪽|앞쪽|뒤쪽|옆쪽|위쪽|아래쪽|부위|파트|쪽|위주|보강|중심|근력|근육|집중|강화|웨이트)*(?:운동|수업|트레이닝|루틴|데이|날)?$');
  function partOnly(name) { return PART_ONLY.test(L.evNorm(name)); }
  // PARTS 의 차례대로, 그 부위를 맡는다고 볼 운동 목록의 부위(null = 견주지 않는다)
  var PART_OF = [null, /가슴|등|어깨|팔|상체/, /하체/, /하체/, /코어/, /가슴/, /등/, /어깨/, /팔/, /코어|백익스텐션|하이퍼|굿모닝|데드리프트/, /유산소/];
  // 그 글이 그 부위들을 모두 부르는가(하체를 "다리"라고 한 것, "등이두"처럼 붙여 부른 것도). 두 글자부터는 낱말의 앞에 있으면 된다("하체예요").
  // 한 글자(등·팔·힙·배)는 다른 부위나 "운동", 조사, "할게요"가 붙은 말이어야 한다: "등록", "등등", "등하교", "팔할은", "힙합"은 부위가 아니고, "등에 땀이"는 부위를 하겠다는 말이 아니다("등에 집중할게요"는 맞다)
  var PART_TAIL = '(?:' + PART + '|근육|운동|쪽|위주|데이|부위|중심|집중|날|수업|루틴|보강|좀\\s|한\\s?번|할\\s?[게께거건까]|하겠|하자|하시|하죠|하는|합시|합니|해요|해야|해\\s|에\\s(?:(?:좀|더|조금|많이)\\s)*(?:집중|신경)|일\\s?[거것겁]|' +
    '(?:부터|까지|이랑|랑|하고|으로|로|은|는|을|를|도|이|가|와|과|만|요|에요|예요|입니다|죠|이고|이라고|이라서?|이니까|이야|이지|거든|인데|네요)*\\s)';
  // "대퇴이두"의 이두는 팔이 아니고, "두 배로"의 배는 복부가 아니다
  var LEG2 = /대퇴\s?[이사]두/g;
  function saysPart(text, name) {
    var t = ' ' + stripSpk(text).replace(/[^0-9A-Za-z가-힣]+/g, ' ').replace(LEG2, '대퇴').replace(/(^|\s)(?:한|두|세|네|몇|\d+)\s?배/g, ' ') + ' ', ps = [];
    L.evNorm(name).replace(LEG2, '대퇴').replace(new RegExp(PART_SIDE + '(' + PARTS.join('|') + ')', 'g'), function (w, p) { ps.push(p); });
    return ps.every(function (p) {
      var like = PARTS.filter(function (g) { return g.split('|').indexOf(p) >= 0; })[0].split('|');
      return new RegExp('\\s(?!등등)' + PART + '*?' + PART_SIDE + '(?:' + like.map(function (w) {
        return w.length > 1 ? w : w + PART_TAIL;
      }).join('|') + ')').test(t);
    });
  }
  // 건강정보 동의가 없으면 이름에 든 건강 이야기도 뺀다("허리 통증 완화 운동" → "허리 운동", "재활 스쿼트" → "스쿼트"). 운동도 부위도 남지 않으면 ''. 운동 목록에 있는 이름("프리오셉션 디스크")은 그대로다
  var NOT_ILL = /회전근개(?!\s?(?:파열|손상|수술|봉합|부상|통증|염|재활|건염))|(?:밸런스|슬라이딩|프리오셉션|미끄럼)\s?디스크/g;   // 근육 이름과 도구 이름은 병 이야기가 아니다: "회전근개 운동", "밸런스 디스크 스쿼트"
  function plainName(name, healthOk) {
    if (healthOk !== false || !hasHealth(String(name).replace(NOT_ILL, ' ')) || exExact(name)) return name;
    var t = String(name).replace(new RegExp('(?:' + L.HEALTH_RE.source + ')[가-힣]*(?:\\s?(?:완화|관리|예방|개선|감소|회복|방지|줄이는|낮추는|부위))?', 'g'), ' ').replace(/\(\s*[,\s]*\)|,\s*(?=,|\)|$)/g, ' ').replace(/\s+/g, ' ').trim();
    return !hasHealth(t) && (new RegExp(PART).test(L.evNorm(t)) || !!exExact(t)) ? t : '';
  }
  function partCell(name) { var m = /^([^()]+)\(([^()]+)\)\s*$/.exec(name); return m && partOnly(m[1]) ? m : null; }   // "하체 운동 (스쿼트, 레그 컬)"
  function manner(t) { return /[게히]$/.test(L.evNorm(t)); }   // 가볍게, 천천히: 운동의 이름이 아니라 하는 모양이다
  // 다음 수업 이야기의 근거 글이 그 운동(또는 부위)을 부르는가. "하체 운동 (스쿼트·런지)"는 괄호 안의 운동을 불러도 되지만, "하체 운동 (가볍게)"는 하체를 불러야 한다
  // 꾸밈말만 부르기도 한다: "다음 시간엔 인클라인으로 할게요", "원암은 다음 주에 해요", "스미스로 바꿔 볼게요". 앞에서 다른 운동을 불렀으면("런지를 스미스로 할게요") 그 운동의 이야기다
  var HOW_ONLY = /(?:^|\s)(인클라인|시티드|라잉|원\s?암|스미스|와이드|사이드|프론트)(?:으?로|은|는|도|을|를|부터)?\s(?:(?:다음\s?(?:주|시간|번|수업)?(?:에는?|엔|부터는?)?|이제|좀|한\s?번|비면|자리\s?(?:나면|비면))\s)*(?:위주|진행|시작|할|하|해|갈|갑|가\s|가겠|가\s?볼|넣|들어가|들어갈|바꿔|바꾸|바꿀)/;
  function howOnly(text, nm) {
    var t = stripSpk(text), m = HOW_ONLY.exec(t), k = L.evNorm(nm.name); if (!m || k.indexOf(L.evNorm(m[1])) < 0) return false;
    return !t.slice(0, m.index).split(/[^0-9A-Za-z가-힣]+/).some(function (w) { return bares(w).some(function (b) { return CALL_WORD.test(L.evNorm(b)) && k.indexOf(L.evNorm(b)) < 0; }); });
  }
  function named(text, nm, rawName) {
    var m = partCell(nm.name); if (!m) return calls(text, nm, rawName) || (partOnly(nm.name) ? saysPart(text, nm.name) : howOnly(text, nm));
    return saysPart(text, m[1]) || m[2].split(/[,/·]/).some(function (t) { return !manner(t) && !!L.evNorm(t) && calls(text, nameOf(t), t); });
  }
  // 근거 글이 빼겠다고 말한 운동인가: "런지 말고 스쿼트로", "하체 대신 상체", "데드는 안 하고 랫풀다운". 이름이 빼는 말 바로 앞에 있을 때만 그렇게 본다("무게 빼고", "세 세트 말고", "스쿼트 말고도"는 아니다).
  // "오늘은 스쿼트 빼고 다음 주에"는 미룬 것이고, 같은 글의 다른 곳에서 그 운동을 하자고 부르면 빼는 것이 아니다
  var LEAVE = /(^|\s)((?:(?:이제|당분간|그냥|다음\s?(?:주|시간|번|수업)?(?:에는?|엔|부터는?)?)\s)*)(말고(?!도)|빼고(?!\s?싶)|대신|제외하고|그만하고|쉬고|쉴게|쉬겠|쉬죠|쉽시다|건너뛰고|생략하고|안\s(?:하고|할게|할\s?거예|할\s?겁|하겠|합니다|해도|하는\s?걸로)|하지\s(?:말|마시)고|하지\s?않고)/g;
  var GEAR = /^\s*(덤벨|바벨|케이블|스미스|머신|맨몸|밴드|케틀벨|핵)(?:\s?머신)?(?:으?로|에서|\s?들고|\s?잡고)\s(?:(?:좀|한\s?번|바로|가볍게|천천히)\s)*(?:하|할|해|갈|가|넘|들어|바꿔|바꾸|바꿀|진행|시작|도전)/;   // "바벨 벤치 말고 덤벨로 할게요": 도구만 바꾸는 말이다
  // "빼고 진행했으니까 다음 주에 넣을게요", "쉬고 다음 주에 컨디션 보고 할게요": 뒤에 다른 운동이나 부위를 부르지 않고 다음에 하겠다고 하면 뺀 것이 아니라 미룬 것이다("스쿼트랑 같이"의 스쿼트는 치지 않는다)
  function putOff(after) {
    var s = (/^[^]*?(?:다음|담)[^.?!]*/.exec(after) || [''])[0].replace(/\S+(?:이?랑|하고|[와과])\s(?:같이|함께|묶어서?)\s/g, '');
    return /(?:^|\s)(?:그\s?)?(?:다음|담)\s?(?:주|시간|번|수업|날)?(?:에는?|엔|부터는?)?\s(?:\S+\s){0,6}(?:할|하|해|갈|가|넣|들어|올려|챙|시작|진행|(?:[해하]|자세(?:\s위주로)?|다시|한\s?번|보고)\s(?:봐|봅|볼))/.test(s) && !/(?:다른|딴|새로운?)\s|근력|웨이트|[^세]\s위주/.test(s) &&
      !PARTS.some(function (g) { return saysPart(s, g.split('|')[0]); }) && !listMentions(mentionIdx(s)).length &&
      !s.split(' ').some(function (w) { return bares(w).some(function (b) { var k = L.evNorm(b); return isShort(k) || CALL_WORD.test(k) || OTHER.test(k); }); });
  }
  var AGAIN = /^[가-힣]{0,3}[,.]?\s*(?:[가-힣]{1,4}[요죠다][.,]\s*)?((?:[가-힣]+\s){0,3}?)(?:(?:그\s?)?다음|담)\s?(?:주|시간|번|수업|날)?(?:에는?|엔|부터는?)?\s([^.?!]*)/;
  function exNamed(w) { return bares(w).some(function (x) { var k = L.evNorm(x); return !!exExact(x) || isShort(x) || CALL_WORD.test(k) || OTHER.test(k) || partOnly(x); }); }
  function again(word, tail) {
    var m = /^(?:말고|대신)$/.test(word) ? null : AGAIN.exec(tail), ws = m ? (m[1] + m[2]).split(/[^0-9A-Za-z가-힣]+/).filter(Boolean) : [], see = m && /자세|다시|한\s?번|\S[해하]\s/.test(m[2]);
    return ws.some(function (w) { return /^(?:하|할|해|갈|가[요자죠는]|합|갑|넣|시작|들어|배[우워울])/.test(w) || (see && /^(?:볼|봐|봅|보[죠자])/.test(w)); }) && !ws.some(function (w) { return /^(?:위주|운동|다른|대신|수업)/.test(w) || bares(w).some(function (x) { var k = L.evNorm(x); return !!exExact(x) || isShort(x) || CALL_WORD.test(k) || OTHER.test(k) || (partOnly(x) && m[1].indexOf(w) < 0); }); });
  }   // "쉬고 다음 주에 다시 갈게요": 빼는 것이 아니라 미룬 것이다
  // "덤벨 벤치 말고 바벨로 할게요": 그 운동을 빼는 것이 아니라 도구나 방법을 바꾸는 것이다. 빼는 말에 든 도구가 이 이름에 없거나, 바꾼 도구가 이 이름에 있을 때만 그렇게 본다("스쿼트 말고 머신으로"는 아니다)
  var KIT = '바벨|덤벨|머신|기구|스미스|케이블|맨몸|프리|밴드|케틀벨|어시스트|고블릿|무릎|정자세|컨벤셔널|스모|와이드|내로우',
    SWAP = new RegExp('^\\s?(?:그냥\\s)?(' + KIT + ')(?:\\s?웨이트)?(?:으?로|\\s?(?:들고|잡고|메고))\\s(?:([가-힣]+)\\s)?(?:하|할|해|갈|가|합|갑|들어|넘어|바꾸|바꿀|바꿔)');
  function swapped(ws, n, word, tail, b) {
    var k = /^(?:말고|대신)$/.test(word) && SWAP.exec(tail), q = k && new RegExp('^(?:' + KIT + ')').exec(ws.slice(-n - 2).join(' ').replace(/^(?:\S*(?:은|는|에는?|엔|부터|오늘|이제)\s)+/, ''));
    return !!k && !(k[2] && exNamed(k[2])) && (b.indexOf(L.evNorm(k[1])) >= 0 || (!!q && b.indexOf(L.evNorm(q[0])) < 0));
  }
  function leftOut(text, nm, rawName) {
    var t = stripSpk(text).replace(/\s+/g, ' '), rest = t, cutAny = false, b = L.evNorm(nm.name) + '|' + L.evNorm(rawName), m;
    LEAVE.lastIndex = 0;
    while ((m = LEAVE.exec(t))) {
      var ws = t.slice(0, m.index).split(' '), last = ws[ws.length - 1];
      if (/[.?!]$/.test(last) || (/만$/.test(last) && /말고$|^하지/.test(m[3])) || !(named(last, nm, rawName) || bares(last.replace(/,$/, '')).some(function (w) { return (w.length > 1 || w === '컬') && b.indexOf(L.evNorm(w)) >= 0; }))) continue;
      for (var n = 1; n <= 5 && n <= ws.length; n++) if (named(ws.slice(-n).join(' '), nm, rawName)) {
        while (n < ws.length && ws[ws.length - n - 1].length > 1 && b.indexOf(L.evNorm(ws[ws.length - n - 1])) >= 0) n++;   // "티바 로우 말고": 앞말("티바")까지가 이름이다
        var h = ws.slice(0, -n).join(' ').split(/[.?!]|[가-힣](?:하고|는데|니까|지만)\s/);
        var g = GEAR.exec(t.slice(LEAVE.lastIndex));
        if (!/오늘|이번|지금|아까|방금/.test(h[h.length - 1]) && !again(m[3], t.slice(LEAVE.lastIndex)) && !swapped(ws, n, m[3], t.slice(LEAVE.lastIndex), b) && !(g && b.indexOf(g[1]) >= 0) && !(/^(?:빼|쉬|건너|생략|안\s하고|하지\s?않)/.test(m[3]) && !/다음|담\s?주|당분간|이제|앞으로/.test(h[h.length - 1] + m[2]) && putOff(t.slice(LEAVE.lastIndex)))) { cutAny = true; rest = rest.replace(ws.slice(-n).join(' ') + m[0], ' | '); }
        break;
      }
    }
    return cutAny && !rest.split(/[.?!|]|(?:하고|는데|니까|지만)\s/).some(function (c) { return !/오늘|이번|지금|아까|방금|지난|저번|(?:할까|하려고?)\s?했|하려다/.test(c) && named(c, nm, rawName); });
  }
  // 근거 글이 다음 수업보다 뒤에 하겠다고 말한 운동인가: "런지는 다음 다음에 하고", "데드리프트는 다음 달부터". 그 운동을 부른 마디로 가린다(이름 없이 "그건 다음 달부터"라고 했으면 글 전체로)
  // 달이 끝나 갈 때(at = 수업 시각, 남은 날이 이레 이하)의 "다음 달"은 다음 수업일 수 있어 모델의 판단을 따른다
  var FAR = /내년\s?(?:봄|여름|가을|겨울|말|중순|[상하]반기|목표|(?:[2-9]|1[0-2]|[이삼사오유칠팔구시]|십[일이]?)\s?월)|(?:반년|(?:몇|한|두|세|석|넉|서너|[일이삼사육]|\d+)\s?(?:달|개월))\s?(?:쯤|정도)?\s?(?:뒤|후|있다|지나)/, FAR_WEEK = /다음\s?다음|다다음/, NEXT_MONTH = /(?:다음|담)\s?달(?!\s?첫)|내달/;
  // "다음 달 촬영 전까지 매번 넣을게요"는 이제부터 하겠다는 말이고, "다음 주는 못 오시니까 다다음 주에"의 다다음 주는 다음 수업이다
  var UNTIL = /(?:(?:다음|담)\s?달|내달|내년|(?:몇|한|두|세|석|넉|\d+)\s?(?:달|개월)\s?(?:뒤|후))(?:까지|\s(?:\S+\s){0,2}\S*까지)/, NO_WEEK = /(?:^\s?|[^다\s]|[^음]\s)다음\s?주(?:에는?|엔|는|도)?\s(?:(?:제가|저|회원님|수업|설|추석|명절|연휴|아예|한\s?주)\S*\s)*(?:쉬|쉽|휴가|휴무|못|안\s?(?:오|계)|없|출장|교육|여행|연휴|명절|설|추석)/;
  // "다음 달 촬영이라서 …", "두 달 뒤 시합 때문에 …", "다음 달까지 …": 까닭이나 목표의 날이지 그 운동을 할 날이 아니다
  var FOR_DAY = /(?:(?:다음|담)\s?달|내달|내년|(?:반년|(?:몇|한|두|세|석|넉|서너|[일이삼사육]|\d+)\s?(?:달|개월))\s?(?:쯤|정도)?\s?(?:뒤|후))(?:에는?|엔|쯤)?(?:\s?[가-힣]{1,8}){0,3}?\s?(?:이라서?|이시?니까|[셔려겨해어]서|때문에|앞두고|준비로)(?:는|만)?\s/g;
  function farOff(text, nm, rawName, at) {
    var d = new Date(at), end = at > 0 && new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() <= 7, off = NO_WEEK.test(stripSpk(text));
    var cs = stripSpk(text).replace(FOR_DAY, ' ').split(/[.,?!]\s*|[가-힣](?:고|는데|지만|니까)\s+/), mine = cs.filter(function (c) { return named(c, nm, rawName); });
    return (mine.length ? mine : [cs.join(' ')]).every(function (c) { c = c.replace(UNTIL, ' '); return (FAR.test(c) || (!off && FAR_WEEK.test(c)) || (!(end && d.getMonth() === 11) && /내년/.test(c)) || (!end && NEXT_MONTH.test(c))) && !/다음\s?(?:주|시간|번|수업|에는?\s|엔\s|부터)|담\s?주/.test(c.replace(FAR, ' ').replace(FAR_WEEK, ' ')); });
  }
  // 그 글에 이 이름이 통째로 있는가(받아쓰기 오타까지: "고블렛 스쿼트" = 고블릿 스쿼트). q, f 는 L.evNorm 한 글
  function hasWhole(q, f) {
    if (q.indexOf(f) >= 0) return true;
    for (var n = f.length - 1; n <= f.length + 1; n++) for (var i = 0; n > 1 && i + n <= q.length; i++) if (similar(q.substr(i, n), f, 0.8)) return true;
    return false;
  }
  // 이름 칸에 운동 대신 수업을 적은 것("다음 주 수업", "다음 시간", "화요일 수업", "다음 수업 일정"). 하겠다고 말한 것은 설명에 있으므로 이름이 아니라 설명으로 가린다
  var LESSON = /^(?=.*(?:다음|이번|수업|레슨|피티|pt|회차|요일|시간|일정|예약|약속|날짜))(?:다다음|다음|이번|주|달|번|때|수업|레슨|피티|pt|\d+회차?|운동|일정|예약|약속|시간|날짜|방문|변경|이동|조정|계획|내용|방향|목표|[월화수목금토일]요일|오전|오후|저녁|아침|\d+(?:시|분|월|일)(?:반)?|및|과|와|의)+$/, APPOINT = /일정|예약|약속|날짜|방문|변경|이동|조정/;
  // 그 설명이 운동 이야기가 아니다: 상담·결제·약속을 말했거나, 때와 만남을 말하는 낱말을 지우면 남는 것이 없다("수요일 7시에 합니다").
  // 낱말을 되풀이하는 정규식("^(?:…)*$")으로 보면 숫자가 길게 이어진 글에서 멈추므로 지워서 본다. 긴 낱말부터 지운다
  var WHEN_WORDS = new RegExp('[일이삼사오유육칠팔구시십]+(?:월|일)|\\d+|[월화수목금토일]요일|' + ('다음|이번|주|달|번|수업|레슨|피티|pt|시간|일정|예약|약속|날짜|오전|오후|저녁|아침|점심|밤|낮|새벽|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|시|분|월|일|반|회차|회|에는|에|엔|으로|로|은|는|이|가|을|를|도|와|과|및|까지|부터|그대로|같은|똑같이|동일하게|평소|처럼|대로|일찍|늦게|' +
    '합니다|하기로|했습니다|하겠습니다|진행합니다|시작합니다|있습니다|없습니다|봅니다|뵙겠습니다|만납니다|예정입니다|예정|입니다|잡습니다|잡았습니다|정합니다|정했습니다|확정|변경|취소|옮깁니다|옮겼습니다|미룹니다|당깁니다|쉽니다|쉬고|그다음|휴무|휴강|방문|오십니다|옵니다|오시기로|늦지않게|맞춰서|맞춰').split('|').sort(function (a, b) { return b.length - a.length; }).join('|'), 'g'),
    APPT_TALK = /상담|결제|재?등록|회원권|계약|환불|출장|휴가|연락|예약|(?:요일|\d시|오전|오후|저녁|아침|다음주|시간)(?:대|시간)?(?:으?로|을|를)?(?:옮[기긴겨겼깁길]|바[꾸꿉꿔꿨뀌뀝]|변경|미[루룹뤄뤘]|당[기겨겼깁길])/;
  function notWorkout(text) { var t = L.evNorm(text); return APPT_TALK.test(t) || !t.replace(WHEN_WORDS, ''); }
  // ---- 말한 숫자 ----
  // 글에 나온 수(아라비아 숫자·한글 수 낱말)를 모두 모은다 → { '12': 1, '7.5': 1, … }. "이제"의 이, "팔"(신체) 같은 한 글자는 단위가 붙을 때만 센다.
  var TENS = { '열': 10, '스물': 20, '스무': 20, '서른': 30, '마흔': 40, '쉰': 50, '예순': 60, '일흔': 70, '여든': 80, '아흔': 90 };
  var ONES = { '하나': 1, '한': 1, '둘': 2, '두': 2, '셋': 3, '세': 3, '넷': 4, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '여덜': 8, '아홉': 9 };
  var ABOUT = { '한두': 1, '두세': 2, '서너': 3, '너댓': 4, '네댓': 4, '네다섯': 4, '대여섯': 5, '예닐곱': 6, '일고여덟': 7 };
  // 십·백이 든 한자어 수 → 숫자. 읽을 수 없으면 -1
  function sinoNum(w) {
    var t = 0, c = 0, prev = false;
    for (var i = 0; i < w.length; i++) {
      var ch = w[i];
      if (ch === '십' || ch === '백') { t += (c || 1) * (ch === '십' ? 10 : 100); c = 0; prev = false; }
      else if (ch in SINO) { if (prev) return -1; c = SINO[ch]; prev = true; }
    }
    return t + c;
  }
  // 수 낱말의 글자가 든 다른 말: "단백질"은 100이 아니고, "가슴 열고"는 10이 아니며, "네 배에 힘"은 네 배가 아니다
  var NOT_NUM = /단백질?|담백|[고공여자]백|백(?=화점|신|업|반)|피드백|컴백|여러분|십자(?=인대|가)|사회(?=생활|적|인|복지)|구분(?=해|하|되|\s?동작|없)|이분(?=은|이(?![가-힣])|이랑|도|들|께|한테)|백(?=\s?(?:스쿼트|스커트|런지|익스텐션|킥|로우))|쉰(?=\s?(?:다음|뒤|후|적|거|건|게))|열(?=심|고|어|려|린|리|정|받|이\s?(?:나|났|오르|올|많))|네\s배(?!로)|둘레|셋(?=업|팅)|넷플/g;
  L.numsIn = function (text) {
    var s = String(text == null ? '' : text), o = {}, D = '[일이삼사오육륙칠팔구]', U1 = '\\s?(?:킬로|키로|킬러|kg|초|분|회|세트|셋트|개|번|점)',
      END = '$|[^가-힣]|에|으?로|까지|부터|정도|쯤|씩|도(?![가-힣])|만(?![가-힣])|이?요|예요|짜리|입니다|인데|이고',   // 수가 여기서 끝났다: "십 이제", "이십 이렇게"의 이는 수가 아니다
      CNT = '\\s?(?:킬로|키로|킬러|kg|초|분|회|세트|셋트|개|번|장|칸|단계|라운드|바퀴|시간)';
    try { s = s.normalize('NFC'); } catch (e) { }
    s = s.toLowerCase().replace(/경사/g, '강도').replace(NOT_NUM, ' ');   // "경사 십오"의 사는 수가 아니다
    function add(n) { if (n > 0) o[Math.round(n * 100) / 100] = 1; }
    function each(re, fn) { var m, r = new RegExp(re, 'g'); while ((m = r.exec(s))) { if (!m[0]) { r.lastIndex++; continue; } fn(m); } }
    // 소수: "7.5", "1.25", "7,5", "7 점 5". 띄어 쓴 쉼표·마침표 뒤와 두 자리 수는 이어서 말한 다른 수다("20, 25, 30", "20,25", "20. 5개")
    each('(\\d+)(?:\\.(\\d\\d?)|(?:,|\\s?점\\s?)(\\d)(?!\\d))?', function (m) { add(+m[1]); if (m[2] || m[3]) add(+(m[1] + '.' + (m[2] || m[3]))); if (m[3]) add(+m[3]); });   // "8점 5개"의 5
    each('(\\d+(?:\\.\\d+)?)\\s?(?:킬로|키로|kg)\\s?반', function (m) { add(+m[1] + 0.5); });
    each('(열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔)\\s?(하나|한|둘|두|셋|세(?!트)|넷|네|다섯|여섯|일곱|여덟|여덜|아홉)?', function (m) { add(TENS[m[1]]); if (m[2]) add(TENS[m[1]] + ONES[m[2]]); });
    each('하나|둘|셋(?!트)|넷|다섯|여섯|일곱|여덟|여덜|아홉', function (m) { add(ONES[m[0]]); });
    each('(한|두|세|네)' + U1, function (m) { add(ONES[m[1]]); });
    // 원판 두 장, 한 칸 올려서, 세 라운드, 한 시간, 두 시에, 두 배로, 한 달 뒤. 한자어 수는 단계·라운드·주(이 주 뒤)에만 붙는다("사장님", "이 장비", "이 주에"는 수가 아니다)
    each('(한|두|세|네)\\s?(?:장|칸|단계|바퀴|라운드|시간|가지|종목|셋|(?:시|배|달)(?=' + END + '))|(' + D + ')\\s?(?:단계|라운드|주(?=\\s?(?:뒤|후|동안|간|정도|차)))', function (m) { add(m[1] ? ONES[m[1]] : SINO[m[2]]); });
    each('(?:강도|속도|레벨|난이도|알피이|rpe)[은는을를도]?\\s?(?!이\\s|이정도)(' + D + ')(?=' + END + ')', function (m) { add(SINO[m[1]]); });
    each('열댓|삼대', function (m) { add(m[0] === '삼대' ? 3 : 15); });   // 열댓 개, 삼대 운동
    each(D + '\\s?분의\\s?(' + D + ')', function (m) { add(SINO[m[1]]); });   // "삼분의 이 깊이로"의 이(삼은 "삼 분"으로 이미 읽는다)
    each('템포[는를도]?\\s?(' + D + '(?:\\s?' + D + '){1,3})(?=' + END + ')', function (m) { m[1].replace(/\s/g, '').split('').forEach(function (c) { add(SINO[c]); }); });   // 템포 삼 일 일로
    each('(원|' + D + ')\\s?알\\s?엠', function (m) { add(m[1] === '원' ? 1 : SINO[m[1]]); });
    // 다른 수와 나란히 부른 한 글자 수: "팔에서 십이 회", "십이, 십, 팔로", "오 바이 오"
    each('(?:^|[^가-힣])(' + D + ')(?:에서|부터|이나|나|,|\\s바이)\\s?(?=' + D + '?십|' + D + '(?:' + U1 + '|,|으?로)|열|\\d)', function (m) { add(SINO[m[1]]); });
    each('(?:[십\\d]|십' + D + '|회|,\\s?' + D + '|\\s바이)(?:,\\s?|\\s|에서\\s?)(' + D + ')(?=,|$|으?로|까지|\\s?드롭)', function (m) { add(SINO[m[1]]); });
    each('십((?:(?:,\\s?|\\s|에서\\s?)' + D + '){2,3})(?!,?\\s?' + D + ')(?=' + U1 + '|' + END + ')', function (m) { m[1].split('').forEach(function (c) { add(SINO[c]); }); });   // "십 팔 육으로"(10·8·6). "십 구 팔 칠 육 …"은 거꾸로 센 것이다
    each('첫\\s?(?:세트|셋트|번째)', function () { add(1); });
    // 덤벨을 부르는 한 글자 수: "육짜리", "칠로 갈게요". "일로 오세요", "이로", "팔로 당기세요"는 수가 아니다
    each('(?:^|[^가-힣])(?:(' + D + ')\\s?짜리|([삼육])으로(?![가-힣])|([사오칠구])로(?![가-힣]))', function (m) { add(SINO[m[1] || m[2] || m[3]]); });
    // 이어 부른 수: 붙여 쓴 뒤 글자는 앞 수의 것이고("십오 십이 십"), 띄어 쓴 뒤 글자는 다음 수의 앞 글자면(이+십) 떼어 둔다("이십 이십오 삼십")
    var JOSA = '을|를|은|는|가|이?랑|하고|과|와|보다|밖에|프로|퍼센트|이?나(?![가-힣])|고(?![가-힣])|고요|이(?![가-힣])|이?(?:면|니까|죠|거든|네요|에요|라고|었)|였', LAST = '(?:' + D + '(?!' + D + '?[십백])|\\s' + D + '(?!\\s?[십백])(?=' + U1 + '|' + END + ')|\\s(?!팔)' + D + '(?=' + JOSA + '))?';
    each('(?:' + D + '?\\s?백\\s?)?' + D + '?\\s?십' + LAST + '|' + D + '?\\s?백' + LAST, function (m) {
      if (m.index && /^[일이삼사오육륙칠팔구]\s/.test(m[0]) && /[가-힣]/.test(s[m.index - 1])) m[0] = m[0].slice(2);   // "회원님이 십오 킬로"의 이는 조사다
      var w = m[0].replace(/\s/g, ''), two = /^(.*백)\s(.*십.*)$/.exec(m[0]), far = /^[^십백]\s(십.*)$/.exec(m[0]);
      add(sinoNum(w)); add(sinoNum(w.replace(/[일이삼사오육륙칠팔구]$/, '')));   // "십 이제"처럼 뒤 글자가 다른 말일 수 있다
      if (two) { add(sinoNum(two[1])); add(sinoNum(two[2])); }   // "백 십오 회" = 115 또는 100 과 15
      if (far) add(sinoNum(far[1].replace(/\s/g, '')));   // "팔 십 회"의 팔은 몸일 수 있다
    });
    each('(?!이번)(' + D + ')' + U1, function (m) { add(SINO[m[1]]); });   // "이번에는"의 이는 수가 아니다
    each('((?:' + D + '?\\s?백\\s?)?' + D + '?\\s?십\\s' + D + '|[일이삼사오육륙칠팔구십백]+|영)\\s?[점쩜]\\s?(' + D + ')(?:(' + D + ')|\\s(' + D + ')(?=\\s?(?:킬로|키로|킬러|kg)))?', function (m) {
      var v = sinoNum(m[1].replace(/\s/g, '')) + SINO[m[2]] / 10, c = m[3] || m[4]; if (!(v >= 0)) return; add(v); if (c) add(v + SINO[c] / 100);   // "이십 이 점 오"는 22.5, "일 점 이 오 킬로"는 1.25
    });
    each('([일이삼사오육륙칠팔구십백]+)\\s?(?:킬로|키로)\\s?반', function (m) { var v = sinoNum(m[1]); if (v >= 0) add(v + 0.5); });
    // 어림수는 두 수를 다 말한 것이다: "두세 세트", "열두세 개", "삼사 세트", "십오륙 개", "사오십 킬로"("두세트"는 두 세트)
    each('(?:(' + Object.keys(TENS).join('|') + ')\\s?)?(' + Object.keys(ABOUT).join('|') + ')(?!트|요)', function (m) { var n = (TENS[m[1]] || 0) + ABOUT[m[2]]; add(n); add(n + 1); });
    // 받아쓰기가 띄어 적은 어림수("두 세 세트", "삼 사 세트", "사 오십 킬로")와 다른 말일 수 있는 것("두어 개", "세네 번", "너덧 개")은 세는 말이 붙은 것만. "이 삼십 초"의 이는 가리키는 말일 수 있다
    each('(?:(' + Object.keys(TENS).join('|') + ')\\s?)?(한\\s두|두\\s세|세\\s네|네\\s다섯|두어|세네|너덧)(?=' + CNT + ')', function (m) { var n = (TENS[m[1]] || 0) + (ONES[m[2][0]] || 4); add(n); add(n + 1); });
    each('(?:^|[^가-힣])(' + D + ')\\s(' + D + ')(십)?(?=' + CNT + ')', function (m) { var a = SINO[m[1]], k = m[3] ? 10 : 1; if (SINO[m[2]] !== a + 1 || (m[3] && a === 2)) return; add(a * k); add(a * k + k); });
    each('(' + D + '?백)?(' + D + '?십)?(' + D + ')(' + D + ')(?:(십)|' + U1 + ')', function (m) {
      var a = SINO[m[3]], h = m[1] ? sinoNum(m[1]) : 0, ten = m[2] ? sinoNum(m[2]) : 0; if (SINO[m[4]] !== a + 1) return;
      add(h + (m[5] ? a * 10 : ten + a)); add(h + (m[5] ? a * 10 + 10 : ten + a + 1));
    });
    return o;
  };
  // 설명글에 든 무게·횟수. 아라비아 숫자와, 누가 읽어도 수인 우리말만 본다: 세는 말이 붙은 것("다섯 개씩", "세 세트", "이십 킬로")과 그 자체로 수인 것("삼십으로", "열다섯까지", "스물").
  // 다른 말의 글자는 수로 읽지 않는다: "자세 점검", "열심히", "구분 동작", "백 스쿼트", "둘 다", "두 번째", "팔 회전", "오십견". "한 번 더", "한두 번"도 횟수가 아니다
  var NUM_WORD = (function () {
    var one = '(?:하나|한|둘|두|셋|세(?!트)|넷|네|다섯|여섯|일곱|여덟|아홉)', ten = '(?:열|스무|스물|서른|마흔|쉰|예순|일흔|여든|아흔)', d = '[일이삼사오육칠팔구]', kg = '(?:킬로|키로|kg|세트|셋트)',
      cnt = '(?:초|분|회|개|번)(?=$|[^가-힣]|씩|로|으로|을|를|은|는|이|가|도|만|까지|부터|에|정도|쯤|이상|이하|동안|간)';
    return new RegExp('\\d+(?:\\.\\d+|,\\d(?=\\s?(?:kg|킬로|키로)))?|(?:^|[^가-힣])(?:' + [
      ten + '\\s?' + one, '(?:스물|서른|마흔|예순|일흔|여든|아흔|다섯|여섯|일곱|여덟|아홉)(?!\\s?번째)',
      '(?!한\\s?번|한두)' + one + '+\\s?(?:' + kg + '|' + cnt + ')', ten + '\\s?(?:' + kg + '|' + cnt + ')',
      '(?!이\\s?(?:세트|셋트))[일이삼사오육칠팔구십백]+\\s?(?:' + kg + '|초)', '(?!이\\s[번분])(?:[일이삼사오육칠팔구십백]\\s|[일이삼사오육칠팔구십백]{2,}\\s?)' + cnt,
      '(?:' + d + '?백\\s?)?' + d + '십' + d + '?(?!견)', d + '백'].join('|') + ')', 'gi');
  })();
  function numsOf(t) { return (String(t).match(NUM_WORD) || []).map(function (w) { return Math.max.apply(null, Object.keys(L.numsIn(w)).map(Number)); }).filter(function (n) { return isFinite(n); }); }
  // 설명글에 초로 적은 수: "90초", "육십 초"
  function secsOf(t) { var o = {}; String(t).replace(/(\d+|[일이삼사오육칠팔구십백]+)\s?초/g, function (x, w) { o[/\d/.test(w) ? +w : sinoNum(w)] = 1; }); return o; }
  // 분으로 말한 수: "일 분 반" → 1, 1.5 · "한 시간" → 60. 횟수나 무게와 섞지 않는다: "하나 둘 셋"은 3분이 아니고, "한 시간 수업"은 60킬로가 아니며, "일 분 반대쪽"의 반은 30초가 아니다
  var HALF = '\\s?반(?=$|[^가-힣]|에|으?로|까지|정도|쯤|씩|만(?![가-힣])|이|예요|입니다|을|은|동안)';
  function minsIn(text) {
    var o = {}, t = String(text == null ? '' : text);
    t.replace(new RegExp('(\\d+(?:\\.\\d+)?|(?:[일이삼사오육칠팔구십]\\s?)+)분(?!위기|배|홍|할|의|량|리|명|노|야|류|석)(' + HALF + ')?', 'g'), function (w, n, h) { Object.keys(L.numsIn(n + '분')).forEach(function (v) { o[v] = 1; if (h) o[+v + 0.5] = 1; }); });
    t.replace(new RegExp('(한|두|세|네|\\d+)\\s?시간(' + HALF + ')?', 'g'), function (w, n, h) { n = (ONES[n] || +n) * 60; o[h ? n + 30 : n] = 1; });
    if (/반\s?시간/.test(t)) o[30] = 1;
    return o;
  }
  // 분으로 말한 시간인가: "일 분" = 60초, "일 분 반"·"일 분 삼십 초" = 90초. said·mins: 그 수를 말했는가, 그 분을 말했는가
  function inMin(v, unit, said, mins) { return unit === 'min' ? !!mins(v) : unit === 'sec' && (!!mins(v / 60) || (!!mins(Math.floor(v / 60)) && !!said(v % 60))); }
  // 이 운동의 무게·횟수 가운데 받아쓴 글에서 찾지 못한 것(e.ai.miss, 관문이 적어 둔다)을 "20kg", "15회"처럼 돌려준다. 고쳐 쓴 숫자는 빠진다.
  L.numMiss = function (e) {
    var a = e && isObj(e.ai) ? list(e.ai.miss) : [], sets = list(e && e.sets), out = [];
    a.forEach(function (m) {
      if (!isObj(m) || !sets.some(function (st) { return st && st[m.k] != null && st[m.k] !== '' && Number(st[m.k]) === m.v; })) return;
      out.push(U.fnum(m.v) + (m.k === 'w' ? 'kg' : L.unitLabel(e.unit)));
    });
    return out;
  };
  // ---- 말로 정리한 숫자와 기록 ----
  // 이미 확인한(또는 손으로 적은) 운동의 숫자를 트레이너가 말로 고쳐 말했을 때 쓴다. 앱이 기록을 스스로 바꾸지 않고 카드에서 묻는다(e.say).
  // 적힌 세트를 견주는 값: 단위와 무게·횟수. 완료 표시는 보지 않는다.
  L.numSig = function (e) {
    var f = function (v) { v = U.num(v); return v == null ? '' : String(Math.round(v * 100) / 100); };
    return ((e && e.unit) || 'rep') + '|' + L.filledSets(e || {}).map(function (x) { return f(x.w) + 'x' + f(x.r); }).join(' ');
  };
  // 두 근거 글이 같은 자리의 말인가: 한쪽이 다른 쪽을 품거나, 한쪽의 끝이 다른 쪽의 처음이다(모델은 답할 때마다 문장을 조금 앞이나 뒤에서 끊어 옮긴다). a, b 는 L.evNorm 을 거친 글
  // all = 이어 붙인 글, both = 끝과 처음이 겹쳤을 때 겹친 글(품고 있으면 ''). 겹치지 않으면 null
  L.joinQ = function (a, b) {
    if (a.indexOf(b.slice(0, 6)) < 0 && b.indexOf(a.slice(0, 6)) < 0) return null;   // 겹치면 한쪽의 첫머리가 다른 쪽에 있다. 대부분은 여기서 끝난다
    if (a.indexOf(b) >= 0) return { all: a, both: '' };
    if (b.indexOf(a) >= 0) return { all: b, both: '' };
    for (var n = Math.min(a.length, b.length) - 1; n > 5; n--) {
      if (a.slice(-n) === b.slice(0, n)) return { all: a + b.slice(n), both: b.slice(0, n) };
      if (b.slice(-n) === a.slice(0, n)) return { all: b + a.slice(n), both: a.slice(0, n) };
    }
    return null;
  };
  L.samePlace = function (a, b) { a = L.evNorm(a || ''); b = L.evNorm(b || ''); return a.length > 1 && (a === b || (a.length > 5 && b.length > 5 && !!L.joinQ(a, b))); };
  // 두 근거({ q, seg })가 같은 자리의 말인가. 글이 겹쳐도 한 구간 넘게 떨어져 있으면 같은 말을 나중에 또 한 것이다
  L.sameSpot = function (a, b) { return L.samePlace(a.q, b.q) && !(a.seg > 0 && b.seg > 0 && Math.abs(a.seg - b.seg) > 1); };
  // 카드의 근거들 [{ q, seg, said, sets }]. 한 운동으로 모은 줄들의 근거(ai.more)까지. sets = 그 대목에서 들은 세트(2.2.1 까지의 카드에는 없다)
  L.quotesOf = function (e) {
    var a = isObj(e && e.ai) ? e.ai : {};
    return [{ q: a.q, seg: a.seg, said: a.said, sets: a.sets }].concat(list(a.more)).filter(function (x) { return isObj(x) && !!x.q; });
  };
  L.onlyNums = function (sets) { return list(sets).filter(isObj).map(function (x) { return { w: x.w == null ? null : x.w, r: x.r == null ? null : x.r }; }); };   // 세트의 숫자만
  // 같은 세트인가. 한쪽이 말하지 않은 무게나 횟수는 견주지 않는다
  function sameSet(a, b) { return ['w', 'r'].every(function (f) { var x = U.num(a[f]), y = U.num(b[f]); return x == null || y == null || x === y; }); }
  // 세트 묶음 l 에서 t 와 같은 것 하나를 덜어 낸다. 숫자가 꼭 같은 것을 먼저 고른다
  function takeSet(l, t) {
    var i = l.map(function (b) { return U.num(b.w) === U.num(t.w) && U.num(b.r) === U.num(t.r); }).indexOf(true);
    if (i < 0) i = l.map(function (b) { return sameSet(t, b); }).indexOf(true);
    if (i >= 0) l.splice(i, 1);
    return i >= 0;
  }
  // 묶음 l 에서 sets 를 모두 덜어 낸 나머지. 하나라도 없으면 null
  function takeAll(l, sets) { var c = list(l).slice(); return list(sets).every(function (t) { return takeSet(c, t); }) ? c : null; }
  L.objs = function (l) { return list(l).filter(isObj); };   // 저장된 목록에서 읽을 수 있는 것만
  L.sameNums = function (a, b) { a = list(a); b = list(b); return a.length > 0 && a.length === b.length && !!takeAll(a, b); };
  L.hasSets = function (e, x) { var l = L.filledSets(e || {}); return list(x && x.sets).every(function (t) { return l.some(function (b) { return sameSet(t, b); }); }); };   // 줄(x)에서 말한 숫자가 모두 카드에 있는가
  // 전부터 아는 대목들(olds)과 이번 줄들(rows. 둘 다 { q, seg, unit, sets })의 짝: 줄마다 olds 의 자리, 없으면 -1.
  // 같은 자리의 말을 먼저 잇고, 남은 줄은 숫자가 같고 구간이 far 안이면 같은 대목의 옆 문장을 옮겨 적은 것으로 본다(대목 하나에 줄 하나)
  L.pairRows = function (olds, rows, far) {
    olds = L.objs(olds);
    var out = rows.map(function (x) { return olds.map(function (o) { return L.sameSpot(o, x); }).indexOf(true); });
    rows.forEach(function (x, n) {
      if (out[n] < 0 && x.seg > 0) out[n] = olds.map(function (o, i) {
        return out.indexOf(i) < 0 && o.seg > 0 && Math.abs(o.seg - x.seg) <= far && (!o.unit || !x.unit || o.unit === x.unit) && L.sameNums(o.sets, x.sets);
      }).indexOf(true);
    });
    return out;
  };
  // 이미 있는 카드(e)의 이름으로 이번 답에 나온 줄들(rows: [{ q, seg, sets, unit, ok }], ok -1 은 한 것이 아닌 말) 가운데 카드에 없는 세트를 말한 줄. 차례로 덜어 내고 남은 것이다:
  //  (1) 카드의 근거와 같은 자리의 말 (2) 카드가 그 자리들에서 들은 숫자를 다른 문장으로 옮긴 줄(모델은 답할 때마다 옆 문장을 고르기도 한다) (3) 근거 없이 카드에만 있는 세트(트레이너가 손으로 더한 것)
  //  카드에 남은 세트를 다 적고 더 적은 줄은 더한 세트만 남긴다(of = 본래 줄)
  // 근거를 모르는 카드(손으로 적은 것)와 말로 정리한 글에서만 나온 카드는 묻지 않는다. 말로 정리한 글(seg 0)의 숫자는 한 번 더 한 것이 아니라 고쳐 말한 것이다
  L.extraRows = function (e, rows) {
    var qs = L.quotesOf(e).filter(function (q) { return q.seg !== 0; }), left = L.filledSets(e || {}).slice(), heard = qs.map(function (q) { return list(q.sets).slice(); });
    if (!qs.length) return [];
    function same(x) { return (x.unit || 'rep') === (e.unit || 'rep'); }
    function use(l, sets) { sets.forEach(function (t) { if (!takeSet(l, t)) l.shift(); }); }   // 트레이너가 숫자를 고쳤어도 그 자리의 세트다
    function here(x) {
      var i = qs.map(function (q) { return L.sameSpot(q, x); }).indexOf(true); if (i < 0) return false;
      use(left, list(x.sets)); use(heard[i], list(x.sets)); return true;
    }
    function moved(x) {
      var c = heard.map(function (l) { return l.slice(); });
      if (!same(x) || !x.sets.every(function (t) { return c.some(function (l) { return takeSet(l, t); }); })) return false;
      heard = c; use(left, x.sets); return true;
    }
    function byHand(x) { var c = same(x) ? takeAll(left, x.sets) : null; if (c) left = c; return !!c; }
    var not = function (f) { return function (x) { return !f(x); }; }, sure = function (x) { return x.ok == null ? 1 : x.ok; };
    rows = list(rows).filter(function (x) { return isObj(x) && x.seg !== 0; });
    rows = rows.filter(function (x, i) { return !rows.some(function (y, j) { return j !== i && (sure(y) > sure(x) || (sure(y) === sure(x) && j < i)) && L.sameSpot(y, x) && L.sameNums(y.sets, x.sets); }); });   // 같은 자리를 조금 다르게 끊어 두 번 적은 줄은 더 분명한 하나만 본다
    return rows.filter(not(here)).filter(function (x) { return x.ok !== -1 && list(x.sets).length > 0; }).filter(not(moved)).filter(not(byHand)).map(function (x) {
      var c = same(x) && left.length ? takeAll(x.sets, left) : null; if (!c) return x;
      left = []; return Object.assign({}, x, { sets: c, of: x });
    });
  };
  L.MAYBE = '확실하지 않음';
  // 같은 운동의 다른 대목을 들었지만 한 것인지 분명하지 않다: 세트를 더하지 않고 알리기만 한다
  L.weakNote = function (name, unit, sets) {
    var t = L.setsSummary({ unit: unit, sets: sets }, false);
    return name + L.josa(name, '은', '는') + ' 녹음의 다른 부분에 ' + t + L.josa(t, '으로', '로') + '도 들렸지만 확실하지 않아 더하지 않았습니다. 실제로 더 했으면 세트를 더해 주세요.';
  };
  // 횟수로 한 운동을 다른 대목에서는 시간으로 했다(또는 거꾸로): 한 카드에 섞어 적을 수 없으므로 알린다
  L.unitNote = function (name, unit, sets) {
    var t = L.setsSummary({ unit: unit, sets: sets }, false);
    return name + L.josa(name, '은', '는') + ' 녹음의 다른 부분에 ' + t + L.josa(t, '으로', '로') + '도 나옵니다. 단위가 달라 세트를 더하지 않았습니다. 실제로 더 했으면 직접 추가해 주세요.';
  };
  // 카드에 물어볼 것: { rec: 기록한 숫자, said: 말한 숫자, q: 말로 정리한 글의 그 문장 } 또는 null. 물어본 뒤에 숫자를 손으로 고쳤으면 묻지 않는다.
  L.sayDiff = function (e) {
    var a = e && isObj(e.say) ? e.say : null;
    if (!a || !list(a.sets).length || a.was !== L.numSig(e)) return null;
    return { rec: L.setsSummary(e, !e.need), said: L.setsSummary({ unit: a.unit, sets: a.sets }, false) + (a.bare ? ' (맨몸)' : ''), q: String(a.q || '') };
  };
  // 녹음의 다른 대목에서 한 번 더 나온 세트를 더할지 묻는 것(e.again = { unit, from: [{ q, seg, said, unit, sets }], n }. n = 물을 때 적혀 있던 세트 수):
  // { rec: 기록, said: 더한 모습, sets: 더할 세트, from: 아직 답하지 않은 대목들, unit, q } 또는 null. 무게를 적거나 숫자를 고쳐도 묻던 것은 그대로고, 그 세트를 손으로 더해 적었으면 답한 것이다
  L.againDiff = function (e) {
    var a = e && isObj(e.again) ? e.again : null, f = L.filledSets(e || {}), add = f.slice(a ? a.n : 0), sets;
    var from = !a ? [] : L.objs(a.from).map(function (x) { return Object.assign({}, x, { sets: L.onlyNums(x.sets) }); }).filter(function (x) { var c = takeAll(add, x.sets); if (c) add = c; return !c; });
    if (!from.length) return null;
    sets = from.reduce(function (o, x) { return o.concat(x.sets); }, []).slice(0, 10);
    return {
      rec: L.setsSummary(e, !e.need), said: L.setsSummary({ unit: a.unit, sets: f.filter(function (x) { return e.need || x.done; }).concat(sets) }, false), sets: sets, from: from, unit: a.unit,
      q: from.map(function (x) { return String(x.q || ''); }).filter(Boolean).join(' … ')
    };
  };
  // 말로 정리한 글이 몇 번째 세트의 숫자를 말하는가 → 세트마다 sp(말한 세트들)의 하나, 말하지 않은 세트는 null(기록대로). 어느 세트인지 알 수 없으면 null
  //  "한 세트 더"는 뒤에 붙이고, "마지막 두 세트는"·"첫 세트는"·"두 번째 세트부터"는 그 세트만 바꾼다. "한 세트 줄였습니다", "오십까지 올렸습니다", "한 세트는 오십으로"는 어느 세트인지 모른다
  //  N = 기록의 세트 수, one = 말한 것이 한 벌(세트마다 같다), told(글) = 말한 숫자(무게나 횟수)가 하나라도 그 글에 있는가
  var SET_NO = '(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|[삼사오육칠팔구십]|\\d{1,2})\\s?', SETS = '(?:세트|셋트)', SET_NTH = '((?:첫|처음)(?:\\s?번째)?|마지막|' + SET_NO + '번째)\\s?';
  // "한 세트 더 하자고 하셔서 했습니다"는 한 것이고, "한 세트 더 하자고 하니까 싫다고 하셨어요"는 하지 않은 것이다
  var SET_DID = '\\s?(?:(?!\\S*(?:는데|지만|[했셨었]고)\\s)[^\\s.,?!]+\\s){0,4}?[^\\s.,?!]*(?:고\\s(?:하셔서|해서|하시길래|하길래|하시더니|하니까|했더니)|싶어\\s?(?:하셔서|하시길래|해서|서)|(?:같아|있어|남아|되셔|돼)서|(?:원|요청|부탁|제안)하(?:셔서|시길래|시니까))\\s(?:(?!세트|셋트|못|안\\s|싫|거절|거부|말[렸리려]|권[했하유]|제안|추천|물어|여쭤|고민|그만|대신|스트레칭|[^끝]까지\\s|[다라자냐]고\\s(?:했|하셨|하시))[^.,?!])*?(?:했|하셨|시켰|시켜\\s?드|진행|하고\\s?(?:끝|마)|끝[냈내]|마[쳤쳐무]|채[웠우]|갔)';
  var PAST_END = '고\\s|는데|텐데|지만|다가|보다|던\\s|대로|오늘|이번|처럼|만큼|랑\\s|똑같|이어|같이\\s|동일|\\s무게로|[가-힣](?:[은린]|한)\\s\\S+로\\s';
  var SET_MORE = new RegExp('추가로\\s?' + SET_NO + SETS + '|' + SET_NO + SETS + '(?:씩|를|만|\\s?정도)?\\s?(?:더|추가)'),
    // 하지 않은 세트: "한 세트 더 하려다", "한 세트 더 하셔도 될 것 같아요", "한 세트 정도는 더 할 수 있었을"
    SET_UNDONE = new RegExp(SET_NO + SETS + '(?:씩|를|만|는|\\s?정도는?)?\\s?(?:더는?|추가로?)(?!' + SET_DID + ')\\s?(?:못|안\\s|힘들|어려|무리[였일이라]|권[했하유]|필요|원하|욕심|가능(?!했|하셨)|\\S{0,4}려[고다했는던]|\\S{0,4}겠[다는지습]|\\S{0,4}고[는도]?\\s?싶|하기(?!도)|남[았는]|하는\\s?[거건게것]|(?:할|하실|해\\s?볼|해\\s?보실)래|(?:하|가|하시|가시|시키|늘리|추가하|진행하|채우|해\\s?보)(?:기로|자[고는\\s]|라고|시라고|시?죠)|(?:해|가|하셔|가셔|시켜|늘려|해\\s?[봐보])도\\s?[될되괜좋]|(?:하|했으|하시|하셨으|가|시키)면(?!서)|\\S{0,3}[할갈볼킬릴실을]\\s?(?:까|수|힘|여유|만|게|거|것|걸))', 'g'),
    // "한 세트 더" 바로 뒤에 온, 했다는 말
    SET_SURE = /^(?:[을를만]|로)?\s?(?:더\s?|추가로?\s?)?(?:\S*(?:로|게|히|개|씩|번|회|초)\s)*(?:(?:했|하셨)(?!으면|어야)|하시?고(?![는도]?\s?싶)|하시?니|해서|하셔서|하신|(?:진행|소화|수행|실시)\s?(?:했|하셨|하고|하니|해서)|추가|넣(?:었|으셨|고|어서)|끝[냈내]|마[쳤치]|갔|가셨|채[웠우]|버[텼티]|성공|완료|있습|있어요|도와|집중|이?요(?![가-힣])|입니다|[.,?!]|$)/,
    SET_BASE = new RegExp('^(?:(?!세트|셋트)[\\s\\S])*?' + SET_NO + SETS + '(?:씩|를|만|\\s?정도)?\\s?(?:더|추가)'),   // 바로 뒤에 "한 세트 더"가 이어지는가
    SET_AIM = new RegExp('(?:' + SET_NO + SETS + '(?:를|만)?\\s?더\\s?(?:해서|하고|하셔서)\\s)?' + SET_NO + SETS + '(?:를|만|까지|\\s?정도)?\\s?(?:\\S{0,4}려[고다했는던]|\\S{0,4}고\\s?싶었(?!던)|할\\s?(?:예정|계획|생각)|(?:목표|계획|예정)(?!대로|를?\\s?(?:채[웠우]|달성)))(?![^.,?!]*(?:는데|더니)\\s(?:(?!세트|셋트|없|못|안\\s|[^늘에][은는]\\s)[^.,?!])*?(?:다|모두|전부)\\s?(?:했|하셨|채[웠우]|성공|소화|완료))', 'g'),   // "네 세트 하려고 했는데 마지막 세트는 못 했습니다"의 네 세트는 한 것이 아니다
    // 하지 않은 차례: "마지막 세트는 못 했습니다", "네 번째 세트는 건너뛰었습니다". "못 하셨을 거예요", "못 하겠다고 하셨는데"는 아니다
    SET_SKIP = new RegExp(SET_NTH + '(?:' + SET_NO + ')?' + SETS + '(?:까지(?=는))?(?:를|는|은|도|만)?\\s?(?:(?:(?!\\S*(?:는데|지만|고(?!\\s[하해싶말]))\\s)[^\\s.,?!]+\\s){0,4}?(?!제대로|스스로|따로|혼자|힘으로)[^\\s.,?!]*(?:서|로|상|때문에|가지고|다가)\\s)?(?:(?:하지\\s?)?(?:못|안)\\s?(?:했|하셨|하고|하신|채[웠우]|들어갔|들어가셨|시켰|갔|가셨)(?!을)|말았|그만(?:했|하셨|뒀|두셨)|하지\\s?(?:않(?:았|으셨|고)|못(?:했|하))|뺐|뺍니다|빼고\\s(?:했|하셨|진행|끝|마쳤)|건너|생략|포기|스킵|패스)'),
    SET_PAST = new RegExp('((?:지난\\s?(?:주|번|시간|수업|달)|저번|예전(?!\\s?같)|처음\\s?[오왔])(?!(?:\\s?(?:주|시간|수업))?(?:이?랑|하고|과|와|처럼|만큼|에\\s?이어|에\\s?비해))(?:(?!' + PAST_END + ')[^.,?!])*?)' + SET_NO + SETS, 'g'),   // 지난 수업의 세트 수: "저번에 네 세트 하고 힘들어하셔서"
    SET_TIMES = new RegExp('((?:개|회|분|초)(?:\\s?씩)?|(?:번|열(?:하나|둘|셋|넷)|다섯|여섯|일곱|여덟|아홉|열|스물|서른|십[일이삼사오육칠팔구]?|\\d)\\s?씩)\\s?(?!한)' + SET_NO + '번(?!\\s?(?:(?:정도|쯤)\\s)?(?:째|쉬|끊|나눠))|((?:개|회|분|초)\\s?씩)\\s?(한)\\s?번(?!도|만?\\s?(?:째|쉬|끊|나눠))', 'g'),   // "열 개씩 네 번", "일 분 세 번"도 세트 수다. 쉬거나 끊은 횟수는 아니다
    SET_ROUND = new RegExp('((?:트랙|운동장|동네|공원|한강)\\S*\\s?)?' + SET_NO + '(?:바퀴|라운드|사이클)(?!\\s?(?:째|쉬|끊|걷|걸|뛰|달))', 'g'),   // "서킷으로 네 바퀴 돌았습니다"
    // 세트 수 뒤에 와서 때를 말하는 말
    SET_WHILE = /^\s?(?:쯤|정도)?\s?(?:부터(?![가-힣])|까지는?\s(?!못|안\s|무리|힘들|어려|어렵|(?:[^\s.,?!]+\s){0,3}?[^\s.,?!]*(?:(?:[했셨었있]을|할|실)\s?(?:것|거|겁|텐데|듯|까)|[할실]\s?수[도는]?\s?있(?:을|었을|겠))|(?:다\s)?(?:(?:했|하셨)(?!을)|하시?고\s|진행|소화|완료|성공|채[웠우]|끝[냈내]|마[쳤치무]|갔|가셨))|되(?:니|면|었|자|고)|됐|지나|넘|하(?:시)?니까?\s|하고부터|(?:하|끝내|마치)(?:시)?고\s?(?:나[서니면]|좀|잠깐|잠시|오래|한참|(?:\S+\s){0,2}쉬)|(?:할|하실|끝날|끝낼|마칠|(?:했|하셨|끝났|끝냈|마쳤)을)\s?때)/,
    SET_ODD = new RegExp(SET_NO + SETS + '(?:를|는|은|만|이|가|도)?\\s?(?:덜|빼|뺐|빠[졌져진]|못|안\\s?[했하]|적게|줄[이인였여었어]|늘[리린렸려었어]|건너|생략|패스|쉬[었셨])'),
    SET_TOP = /[\d일이삼사오육칠팔구십백개번회초로]\s?까지\s?(?:올|늘|갔|했|해|버[텼티틴]|채[웠우]|들었|성공)/,
    SET_ODD1 = /(?:개|번|회|초|킬로)\s?밖에|(?:에서|부터)\s\S*(?:\s\S+)?로\s?(?:올|내|늘|줄)/,
    SET_WHEN = /(?:처음|나중|마지막|막판|막바지|초반|중반|후반)에|(?:^|\s)끝에(?=\s)|마지막\s?(?:엔|은|만|거|건)|중간\s?(?:세트|셋트)|번째(?!\s?(?:운동|종목|동작|로))/g,
    SET_MOVE = /올[렸리려]|내[렸리려]|(?:^|[^오하])늘|줄[이였여]|바[꾸꿨꾼]|추가|무겁게|가볍게/,
    SENT = /[.?!](?=\s|$)|\n/, LATER = /(그\s?)?(?:다음|(?:^|[^가-힣])담)\s?(?:에|엔|으로\s?(?=[미넘])|(주|시간|번|수업|달|세션|레슨|피티|pt|회차|목표|부터))|나중에|(내일|모레|[월화수목금토일]요일)|(앞으로|이제부터)(?=[는도]?\s)/i;
  // 끝소리: ㄹ = 8, ㅂ = 17, ㅆ = 20
  function jong(c) { var n = c.charCodeAt(0) - 44032; return n >= 0 && n < 11172 ? n % 28 : -1; }
  // 지나간 말이 있는가: 했·하셨·갔·올렸(ㅆ 받침. "겠"과 "있"은 아니다)
  function past(t) { return t.split('').some(function (c) { return jong(c) === 20 && c !== '겠' && c !== '있'; }); }
  // 하려던 것, 하고 싶어한 것, 해 보고 안 된 것, 하지 못한 것은 오늘 한 것이 아니다("오십 도전하려다가 못 했고 다음에"). "여덟 개밖에 못 했고"는 한 것이다
  // 들은 말("힘들다고 하셨고")과 지난 일을 꾸미는 말("지난번에 했던")은 했다는 말이 아니다
  var NOT_YET = new RegExp('(?:[하가들보]고[는도]?\\s?)?싶[가-힣]*(?:\\s?(?:했|하[셨셔])[가-힣]*)?|[할갈볼들올릴]\\s?(?:거|건|것|계획|예정|생각|작정|참)(?:이)?[였었]\\S*|(?:기로|려[고구]?|[할갈볼들올릴]까|자[고구]|달라고|(?:겠|[한간린운든])다[고구])\\s?(?:말씀\\s?)?(?:했|하[셨셔]|드렸)[가-힣]*|려다가?(?:\\s?(?:못|안)\\s?\\S*)?' +
      '|(?:(?:도전|시도)[가-힣]*(?:\\s?봤[가-힣]*)?|봤는데|봤지만)\\s(?:(?:잘|아직|결국)\\s)?(?:안\\s?[되돼됐]|못|실패)\\s?\\S*|욕심[가-힣]*|말렸[가-힣]*|(?:상태|컨디션|경과)\\S*\\s?[보봐]\\S*|(^|[^에]\\s)(?:못|안)\\s?(?:했|하셨|갔)[가-힣]*', 'g'),
    HEARD = /[다라]고\s?(?:말씀\s?)?(?:했|하셨|드렸)[가-힣]*|[가-힣]*[했셨였었갔]던/g,
    DID = /성공|완료|마무리\s?하시?고|밖에|[더보]니|[해려]\s?보시?고|(?:세트|셋트|[개번회초분로씩다잘만게히])\s?(?:하셔서|해서|하시?고(?!\s?싶))|(?:(?:세트|셋트|[개번회초분로씩다잘만게히])\s?하시?니까|없이\s?(?:하셔서|해서|하시?니까)|(?:^|[^못안]\s)(?:(?:채우|버티|해내|끝내|마치|소화하)(?:셔서|시니까)|(?:채워|버텨|해내|끝내|마쳐|소화해)서))(?!.*(?:세트|셋트))/;
  // 하려는 말("갈게요", "올릴 거예요", "가겠습니다", "가기로 했어요", "해 보자고 했습니다", "미뤘습니다")이 끝나는 자리. 없으면 -1
  function wants(t) {
    var m, i = -1, re = /([가-힣])\s?(?:[게께](?=요|\s*$)|거[예에고구니라야죠]|겁니|건데|걸요|것\s?같|까(?=요|\s*$|\s?[합해하싶봐])|생각|수\s?있)/g;
    while (i < 0 && (m = re.exec(t))) if (jong(m[1]) === 8) i = re.lastIndex;
    if (i < 0 && (m = /(?:[자다라]고|[걸거]로|려[고구]|기로)(?:요|\s*$|\s?(?:정|결정|말씀|얘기|약속)?\s?(?:했|하셨|드렸|하였))|겠|기로|(?:예정|계획|목표)(?!한|했던|하신|하셨던|로\s?한)|도전(?!\s?(?:했|하셨|하셔|해서|하고|성공))|려\s?보(?!셨|았|였|니)|해\s?(?:보(?!셨|았|였|니)|봅|봐)|미(?:루|뤘|뤄|룰|룹)|넘[겼기길깁]/.exec(t))) i = m.index + m[0].length;
    return i < 0 ? i : i + /^[가-힣]*/.exec(t.slice(i))[0].length;
  }
  // 했다는 말이 있는가. 하려던 것과 들은 말은 빼고 본다
  function did(t) { t = t.replace(NOT_YET, '$1|').replace(HEARD, ' '); return past(t) || DID.test(t); }
  // 한 문장을 [오늘 이야기, 다음 이야기]로 나눈다: "다음에는 한 세트 더 하겠습니다"는 오늘 이야기가 아니고, "오십으로 했고 다음에는 육십으로 갈 거예요"는 앞 마디만, "다음 주에 대회 나갈 거라서 오십으로 했어요"는 뒷마디만 오늘 이야기다.
  // "다음에 오십으로 했고요", "그다음에 육십이요"는 차례를 말한 것이고, "다음 주에는 육십이요", "다음에는 육십으로 갑니다"는 다음 이야기다. 어느 쪽인지 모르면 오늘 이야기로 둔다: 말한 숫자가 말없이 사라지지 않게
  function later(t) {
    var m = LATER.exec(t); if (!m) return [t, ''];
    var h = t.slice(0, m.index), z = t.slice(m.index), e = wants(z), w = wants(h), rest = '', day = (m[2] || m[3]) && /^(?:에|엔|은|는|부터)/.test(z.slice(m[0].length));
    if (m[4] && e < 0 && !/(?:면\s?[되돼됩될]\S*|세요|시다)[\s,~.]*$/.test(z)) return [t, ''];   // "무릎이 앞으로 나갑니다"
    if (e >= 0) { if (past(z.slice(e))) { rest = z.slice(e); z = z.slice(0, e); } }
    else if (past(z) || !(day || /목표|계획|예정/.test(h) || (!m[1] && /^다음\s?에요?[\s,~]*$|(?:[^입\s]니다|시다|세요|[^이\s](?:죠|지요)|까요|[가해와봐려여워돼줘내]요|[하가보리]자)[\s,~]*$/.test(z)))) return [t, ''];
    // "오십으로 했고 육십은 다음으로 미뤘습니다": 한 일을 말하고 맺은 마디까지는 오늘 이야기이고, 그 뒤에 이어진 말만 어느 쪽인지 본다
    var p = /^(.*[^\s](?:고|는데|지만|며|[요다죠])[,.]?\s)\S/.exec(h.replace(NOT_YET, function (x, a) { a = a || ''; return a + x.slice(a.length).replace(/[^|]/g, '|'); })), b = '';
    if (p && did(h.slice(0, p[1].length))) { b = h.slice(0, p[1].length); h = h.slice(b.length); w = wants(h); }
    var q = h.replace(NOT_YET, '$1|'), heard = q.replace(HEARD, ' '), done = did(h), own = Object.keys(L.numsIn(z)).length > 0;
    var cut = done || /(?:[고며요다죠]|[^에]서|는데|지만|니까|(?:킬로|키로|kg|개|회|번|초|분|세트|셋트)씩?\s?,),?\s*$/i.test(h);
    if (!done && !own && (heard !== q || /(?:서|니|니까|때문에|라),?\s*$/.test(h))) cut = false;   // "오십은 힘드셔서 다음에 하기로 했습니다"는 다음 이야기이고, "오십이 가벼우셔서 다음에는 오십오로"의 앞은 오늘 이야기다
    if (!cut && !/(?:로|을|를|에|은|는|이|가|도|만|랑|까지|부터)\s*$/.test(h)) cut = own && Object.keys(L.numsIn(h)).length > 0;   // "오십 킬로 열두 개 다음에는 육십으로 갈게요"는 두 이야기이고, "육십 킬로 다음에 할게요"는 다음 이야기다
    return cut && (done || (q === h && w < 0)) ? [b + h + ' ' + rest, z] : [b + rest, h + z];
  }
  function setAt(text, sp, N, one, told, news, low) {
    var t = text.replace(/(^|[^지])막(?=(?:세트|셋트))/g, '$1마지막 ').replace(/(^|\s)끝\s(?=(?:세트|셋트))/g, '$1마지막 ').replace(/[^\s.,]+\s?(?:세트|셋트)(?:가|는)?\s?(?:아니(?:라|고)|말고)/g, function (w) { return /^(?:첫|처음|마지막|\S*번째)/.test(w) ? w : ' '; }).replace(SET_UNDONE, ' ').replace(SET_AIM, drop).replace(SET_PAST, function (w, a, b, i, s) { return /(?:[^에]서|니까|길래)\s/.test(a) && !/^\S+(?:\s\S+)?[는은엔]\s/.test(a) && !/오늘|이번|거든|잖아|[했었]었/.test(s.slice(i + w.length).split(SENT)[0]) && (sp.length > 1 ? no(b) === sp.length || no(b) + N === sp.length : !told(s.slice(0, i))) || SET_BASE.test(s.slice(i + w.length)) ? w : a + ' '; }).replace(SET_TIMES, function (w, a, b, c, d) { return (a || c) + ' ' + (b || d) + ' 세트'; }).replace(SET_ROUND, function (w, a, b) { return a ? w : b + ' 세트'; }).replace(/([한두])\s?세트\s\1\s?세트/g, '세트마다'), all = [], l = [], out = [], m, k, n, i, re, a, lost, vague = false, doubt = -1, mute = sp.every(function (x) { return x.w == null && x.r == null; });
    t = t.replace(new RegExp('(' + SETS + '\\s?(?:하|끝내|마치)(?:시)?고\\s(?:[^.,?!]{0,20}\\s)?)다시\\s' + SET_NO + SETS + '(?=\\s?(?:했|하셨|진행))', 'g'), '$1$2 세트 더');   // "두 세트 하고 쉬었다가 다시 두 세트 했어요"는 모두 네 세트다
    t = t.replace(/(첫|둘|셋|넷|다섯|여섯)째/g, function (w, k) { return ({ '둘': '두', '셋': '세', '넷': '네' }[k] || k) + ' 번째'; });   // "둘째 세트"
    t = t.replace(new RegExp(SET_NO + SETS + '째', 'g'), '$1 번째 세트');   // "세 세트째부터 자세가 무너졌습니다"
    t = t.replace(mute ? /(\d)\s?(?:세트|셋트)(?=\s?부터)/g : /(\d)\s?(?:세트|셋트)(?=\s?(?:부터|까지))/g, '$1번째 세트');   // "2세트부터"는 두 번째 세트부터다
    // "세 세트 하려고 했는데 한 세트 더", "지난번에 세 세트 했는데 오늘은 한 세트 더": 그 수에 더한 것이므로 지우지 않는다
    function drop(w) { var n = arguments.length; return (one && sp.length > 1 && /(?:서|때문에|이후로?|[거이]라)\s/.test(w) && no(new RegExp(SET_NO + SETS).exec(w)[1]) === sp.length) || SET_BASE.test(arguments[n - 1].slice(arguments[n - 2] + w.length)) ? w : w.replace(new RegExp(SET_NO + SETS + '.*$'), ' '); }
    function no(w) { return Number(w) || ONES[w] || TENS[w] || sinoNum(w); }
    function fill(n, f) { for (i = 0; i < n; i++) out.push(f(i) || null); return n > 0 && n <= 20 ? out : null; }
    function every() { return sp[0]; }
    function tell(x) { return one && news.length ? news.some(function (q) { return told(x, q); }) : told(x); }   // 기록과 다른 숫자를 말했는가
    function same(o) { return o.every(function (x) { return x.n === o[0].n; }) ? o[0].n : NaN; }
    // i~z 의 "세 세트"가 오늘 한 세트 수를 말한 것인가: 1 = 그렇다, 0 = 소감이다("두 세트쯤 되니까 땀이", "두 세트는 혼자 하셨습니다"), NaN = 모른다("두 세트 하고 물을 드셨습니다").
    // 세트 수로 맺은 말("세 세트 했습니다", "세 세트요", "세 세트 모두")이거나, 같은 마디에서 무게·횟수를 말했거나("오십으로 세 세트"), 처음 꺼낸 말이어야 한다
    function counted(i, z) {
      var h = t.slice(0, i), a = t.slice(z), c = h.split(/[.,?!]\s|(?:고|[는인]데|지만|다가|서|[요다죠])\s/), own = !mute && (told(c[c.length - 1]) || told(/^(?:\s?\S+){0,3}/.exec(a.split(/[.,?!]\s/)[0])[0]));
      if (SET_BASE.test(a) && (/^(?:에서|만?\s?(?:(?:하|끝내|마치)시?고|하려|할\s?(?:계획|예정|생각)|목표|계획|예정|(?:인|[이하]?였는|하시?는)데))/.test(a) || /목표|계획|예정|원래/.test(c[c.length - 1]))) return 1;   // "두 세트 하고 쉬었다가 한 세트 더", "세 세트 하려고 했는데 한 세트 더"
      if (/(?:웜\s?업|워밍업|몸\s?풀기)(?:[은는을]|으로)?\s?$/.test(h) || (/(?:빈\s?(?:봉|바)|맨몸)으?로\s?$/.test(h) && /^\s?하고\s(?!끝|마)/.test(a))) return 0;   // "웜업 두 세트 하고 오십으로", "빈 봉으로 한 세트 하고 벤치는"
      if (SET_WHILE.test(a)) return 2;
      if (/^\s?(?:쯤|정도)?(?:\s?만에|\s?남[^\s]*|\s?정도는\s|\s?이상은\s)/.test(a) || /(?:나머지|다른|개인|남은)\s?(?:운동|종목)|집에서|숙제|혼자(?!서도)|스트레칭|목표|계획|예정|원래/.test(c[c.length - 1])) return 0;
      if (own || /^(?:를|은|는|만|로|으로|씩|이나|까지[는만]?)?\s?(?:(?:오늘|이번)\S*\s)?(?:(?:다|모두|전부|내내|중)(?![가-힣])|중에|에서\s?(?:멈|끝|끊|그만|마)|하(?:고|시고)\s*(?:$|\.|끝|마[쳤치무]|그만|멈|나왔|넘어)|(?:정도|쯤)?\s?(?:(?:잘|[가-힣]+[게히])\s?)?(?:$|[.,?!]|했|하셨|하였|합니다|해서|해\s?(?:봤|보셨)|진행|실시|수행|소화|완료|끝[냈냅]|마[쳤쳐무]|채[웠우]|성공|이?요|이?네요|이?고요|입니다|이었|였|이고|이에요|예요|돌[았고]|갔|더|추가|덜|빼|뺐|빠|못|안|적게|줄|늘|건너|생략|패스|쉬[었셨]))/.test(a)) return 1;
      return /^\s?(?:하(?:고|시고|며)|한\s?(?:뒤|다음|후)|끝[내나])/.test(a) ? (mute && c.length < 2 ? 1 : NaN) : c.length < 2 ? 1 : 0;
    }
    // "한 세트 더"는 뒤이어 했다고 말했을 때 더한다. 했는지 모르는 말이면 답의 줄 수를 따르고, 한 줄짜리 답이면 알 수 없다(뒤에서 모두 몇 세트인지 말했으면 그것을 따른다)
    t = t.replace(new RegExp(SET_MORE.source, 'g'), function (w, x, y) {
      var i = arguments[arguments.length - 2], a = t.slice(i + w.length), p = t.slice(0, i).match(new RegExp(SET_NO + SETS, 'g'));
      if (SET_SURE.test(a) || new RegExp('^' + SET_DID).test(a) || (sp.length > 1 && !(!one && p && p.length === sp.length) && sp.length === (p ? no(new RegExp(SET_NO).exec(p.pop())[1]) : N) + no(x || y))) return w;
      if (sp.length < 2 && doubt < 0) doubt = i;
      return ' ';
    });
    // 모두 몇 세트인가: a~z 자리 밖에서 말한 세트 수. 말하지 않았으면 기록대로
    function total(a, z) { var o = all.filter(function (x) { return x.i < a || x.i >= z; }); return o.length ? same(o) : N; }
    // "한 세트에 열두 개", "한 세트씩 번갈아", "한 세트 끝날 때마다"는 세트 수가 아니다
    re = new RegExp(SET_NO + SETS + '(?!\\s?(?:에|당|씩(?!만)|마다|끝나면|\\S{1,3}\\s때))|(두|세|네|다섯|여섯|\\d{1,2})\\s?' + SETS, 'g');
    while ((m = re.exec(t))) {
      n = no(m[1] || m[2]); a = /(한|두|세|네|다섯|대|[이삼사오])\s?$/.exec(t.slice(0, m.index));
      // "세네 세트", "두 세 세트", "삼사 세트"는 어림수다: 기록이 그 안이면 묻지 않고, 아니면 어느 쪽인지 모른다
      if (a && (a[1] === '대' ? 5 : no(a[1])) === n - 1 && /[이삼사오]/.test(a[1]) === /[일이삼사오육]/.test(m[1] || m[2])) { if (N && N !== n && N !== n - 1) return null; continue; }
      if (n >= 1 && n <= 12) all.push({ n: n, i: m.index, z: re.lastIndex, k: counted(m.index, re.lastIndex), rest: /(?:나머지|남은)\s?$/.test(t.slice(0, m.index)) });
    }
    // 때를 말한 것("세 세트쯤 되니까", "네 세트 할 때까지")은 기록보다 많을 때만 세트 수다: 적어도 그만큼은 했다
    n = all.some(function (x) { return x.k === 1; }) ? 0 : all.reduce(function (o, x) { return x.k === 2 && x.n > Math.max(o, N) ? x.n : o; }, 0);
    if (N && (one || sp.length < N) && all.some(function (x) { return x.k === 2 && x.n < N && x.n !== sp.length && !mute && tell(t.slice(x.z).split(SENT)[0]); })) return null;   // "두 세트 하고 나서 오십으로 올렸습니다"
    all.forEach(function (x) { if (x.k === 2) x.k = x.n === n || (/^\s?(?:하|끝내|마치)(?:시)?고/.test(t.slice(x.z)) && SET_MORE.test(t.slice(x.z))) ? 1 : 0; });
    // 모델이 그 수만큼 줄을 적었으면 소감이 아니라 세트 수다("두 세트 남기고 그만했습니다"를 두 줄로 적은 답)
    if (sp.length > 1 && all.every(function (x) { return x.k !== 1; })) all.forEach(function (x) { if (x.n === sp.length) x.k = 1; });
    all = all.filter(function (x) { return x.k !== 0; });
    if (N && doubt >= 0 && !all.some(function (x) { return x.k === 1 && x.i >= doubt; })) return null;
    re = new RegExp(SET_NTH + '(?:(?:' + SET_NO + ')?' + SETS + '(?:째)?(\\s?부터|\\s?까지)?|(부터))', 'g');
    if (N) while ((m = re.exec(t))) l.push({ i: m.index, end: re.lastIndex, k: m[3] ? no(m[3]) : 1, nth: /^[첫처]/.test(m[1]) ? 0 : m[1] === '마지막' ? -1 : no(m[2]) - 1, from: /부터/.test(m[4] || m[5] || ''), bare: !!m[5], to: /까지/.test(m[4] || '') });
    // 차례는 말했지만 그 문장에 숫자가 없으면 소감이다: "오십으로 했습니다. 마지막 세트에서 힘들어하셨습니다"의 오십은 모든 세트의 것이다.
    // "오십으로 마지막 세트 했습니다"는 그 세트의 것이고, "오십으로 했고 마지막 세트는 내렸습니다"는 얼마로 내렸는지 모른다
    for (i = l.length - 1; i >= 0; i--) {
      a = l[i]; re = t.slice(a.end, l[i + 1] ? l[i + 1].i : t.length); m = re.split(SENT)[0];
      if (((/^만/.test(re) && a.to && mute) || /^에서\s?(?:멈|끝|그만|마[쳤무])/.test(re)) && a.nth >= 0) { all.push({ n: a.nth + a.k, i: a.end, z: a.end, k: 1 }); continue; }   // "세 번째 세트까지만 했습니다"
      // 기록과 다른 숫자를 말한 자리여야 한다: "사십오로 했고 마지막 세트는 열 개 겨우 채우셨습니다"의 열 개가 기록과 같으면 사십오는 모든 세트의 것이다
      a.join = !!l[i + 1] && /^\s?(?:이?랑|하고|과|와|및|,)\s?$/.test(re);
      a.has = a.join ? l[i + 1].has : !mute && tell(m);
      // "첫 세트는 웜업이었고 나머지 두 세트는 오십으로": 뒤 마디의 숫자는 그 세트가 아니라 나머지 세트의 것이다
      n = /^(.*?(?:고|며|는데|지만|서|,))\s(.*)$/.exec(m);
      if (a.has && !mute && !a.from && n && !told(n[1])) {
        a.warm = /웜\s?업|워밍업|몸\s?풀|가볍게|연습/.test(n[1]); k = /나머지|남은\s?(?:세트|셋트|[두세네])|그\s?(?:다음|뒤|후|이후)|이후/.test(n[2]); a.out = k || (a.warm && !((/(?:려고|[다라자]고|[^고]서)$/.test(n[1]) || (low && /가볍게,$/.test(n[1])) || /^싶/.test(n[2])) && told(n[2].split(/(?:[^다라자려]고|는데|지만)\s/)[0])));
        if (a.warm && !k && all.some(function (x) { return x.i > a.end && x.n === N; })) { a.out = a.has = false; continue; }   // "첫 세트는 웜업이었고 오십으로 세 세트": 몸 푼 세트는 기록에 없다
      }
      if (a.has || mute) continue;
      if (/^(?:은|는|를|을|만|도)?\s?(?:했|하셨|진행|올[렸리]|갔|끝)/.test(re) && told(t.slice(0, a.i).split(/[.,?!]\s|[다요죠음임고데며만서]\s/).pop())) a.has = true;
      else if (SET_MOVE.test(m) && !told(m)) vague = true;
    }
    lost = l.filter(function (x) { return !x.has; }); l = l.filter(function (x) { return x.has; });
    // 기록보다 뒤의 차례를 말했으면 적어도 그만큼은 했다: "네 세트째는 힘들어하셨어요". 하지 않은 차례는 아니다
    n = SET_SKIP.test(t) ? 0 : lost.reduce(function (o, x) { return x.bare ? o : Math.max(o, x.nth + x.k); }, 0); if (n > N && !all.some(function (x) { return x.k === 1; })) all.push({ n: n, i: t.length, z: t.length, k: 1 });
    function inNth(o) { return function (x) { return o.some(function (y) { return x.i >= y.i && x.i < y.end; }); }; }
    // "세 세트 했는데 두 세트는 열 개, 한 세트는 여덟 개"의 세 세트: 나머지(와 차례로 말한 k 세트)를 더한 것과 같으면 모두 몇 세트인지를 말한 것이다
    function whole(o, k) { var s = o.reduce(function (p, x) { return p + x.n; }, k), q = o.filter(function (x) { return x.n * 2 === s && !/^[은는]\s/.test(t.slice(x.z)); }); return o.length + (k ? 1 : 0) > 2 && q.length === 1 ? q[0] : null; }
    all = all.filter(function (x) { return !inNth(lost)(x); });
    m = null;
    if (N && (m = SET_MORE.exec(t))) {
      // "세 세트 하고 한 세트 더 해서 총 네 세트"의 네 세트는 모두 더한 것이다
      k = no(m[1] || m[2]); n = total(m.index, m.index + m[0].length); a = whole(all.filter(function (x) { return x.i < m.index || x.i >= m.index + m[0].length; }), k); n = a ? a.n : sp.length > 1 && n + k === sp.length ? n + k : n === N || n === N + k ? N + k : n + k === N ? N : 0;
      if (n && sp.length === n && n !== k) return sp;
      re = all.filter(function (x) { return x.i < m.index; }).pop();
      if (all.length < 2 && /(?:지난\s?(?:주|번|시간|수업|달)|저번|예전)\S*보다\s[^.,?!]*$/.test(t.slice(0, m.index))) return null;   // "지난주보다 한 세트 더 했습니다": 기록에 이미 넣었는지 모른다
      if (n && one) {
        // "오십으로 (세 세트) 하고 한 세트 더"의 오십은 모든 세트의 것이고, "오십으로 한 세트 더"의 오십은 더한 세트의 것이다. 새로 말한 무게와 횟수가 앞뒤로 갈리면 알 수 없다
        a = news.map(function (q) { return told(t.slice(re ? re.z : 0, m.index).split(/[.?!]\s|(?:하|했|하시|하셨|들었|드셨|이)고요?,?\s|[했셨렸갔](?:는데요?,?|더니)\s|하다가\s|(?:[요다죠]|개|회|번|씩),\s/).pop() + t.slice(m.index), q); });
        return a.indexOf(true) < 0 ? fill(n, every) : a.indexOf(false) < 0 ? fill(n, function (i) { return i < n - k ? null : sp[0]; }) : null;
      }
      if (n && sp.length === k && !(!one && all.length === k && all.reduce(function (o, x) { return o + x.n; }, 0) === n && told(t.slice(0, all[0].i)))) return fill(n, function (i) { return i < n - k ? null : sp[i - n + k]; });
      if (one) return null;
    }
    if (!m && (one || sp.length < N) && (vague || (N > 1 && /(?:세트|셋트)\s?마다\s[^.,?!]*(?:올[렸리려]|내[렸리]|내려(?!\s?[가간갈오온올앉])|늘[렸리려었어]|줄[이였여었어]|(?:씩|무게[가를]?|중량[이을]?)\s?(?:올라|내려))/.test(t)))) return null;   // "세트마다 오 킬로씩 올렸습니다"
    // "마지막 세트는 시간 때문에 못 했습니다": 답의 줄 수가 말한 세트 수(없으면 기록)와 같거나 그만큼 적으면 그 줄들이 한 세트이고, 아니면 몇 세트를 했는지 모른다
    if (N > 1 && !m && !l.length && (a = SET_SKIP.exec(t)) && !(sp.length < 2 && a[2] && no(a[2]) > N)) { n = all.length ? same(all) : N; k = a[3] ? no(a[3]) : 1; return sp.length > 1 && (sp.length === n || sp.length === n - k) ? sp : null; }
    if (N && !m && (a = SET_ODD.exec(t))) {
      // "한 세트 빼고 두 세트만", "한 세트 늘려서 네 세트", "두 세트만 하고 한 세트는 못 했습니다"는 모두 몇 세트인지 말한 것이다. "세 세트 중에 한 세트는 못 했습니다"는 아니다
      all = all.filter(function (x) { return x.i >= a.index + a[0].length || (x.i < a.index && (/^(?:만|로)/.test(t.slice(x.z)) || (x.n === sp.length && x.k === 1 && /[늘줄]/.test(a[0]) && !/^에서/.test(t.slice(x.z))))); });
      if (!all.length) return null;
    }
    if (m) l = [];
    if (l.length) {
      a = all.filter(function (x) { return !inNth(l)(x); }); k = l.reduce(function (o, x) { return o + x.k; }, 0); re = a.filter(function (x) { return x.rest; });
      // 모두 몇 세트인가: "첫 세트 열두 개, 나머지 두 세트는 여덟 개"는 세 세트, "두 세트 하고 마지막 세트는"은 그 세트까지 더해 기록과 같으면 기록대로
      i = re.length ? null : whole(a, k); n = i ? i.n : re.length ? k + same(re) : a.length ? same(a) : N;
      if (!i && !re.length && a.length && n < N) n = n + k === N ? N : NaN;
      l.forEach(function (x) {
        var p = x.nth < 0 ? n - x.k : x.nth; x.ok = p >= 0 && p + x.k <= n; x.p = p; x.z = x.from ? n : p + x.k; if (x.to) x.p = 0;
        if (/^(?:를|은|는)?\s?(?:하고|끝나고|끝내고|마치고|지나고|이?후|뒤|다음)(?!\s?(?:첫|처음|마지막|[한두세네다여일아열]\S*\s?번째))/.test(t.slice(x.end))) { x.p = x.z; x.z = n; }   // "첫 세트 하고 오십으로 올렸습니다"
        else if (/^\s?전까지/.test(t.slice(x.end))) { x.z = x.p; x.p = 0; }   // "마지막 세트 전까지는 열두 개씩"
        else if (/^(?:만|를)?\s?(?:빼고|제외|외에|말고)/.test(t.slice(x.end))) x.out = true;   // "첫 세트 빼고 다 삼십오로"
      });
      for (i = l.length - 2; i >= 0; i--) if (l[i].join && l[i + 1].out) l[i].out = true;   // "첫 세트랑 마지막 세트 빼고"
      if (n > N && l.some(function (x) { return x.warm; })) return null;   // 기록보다 많으면 몸 푼 세트의 무게를 모른다
      if (!l.every(function (x) { return x.ok; })) return !one && sp.length > N && l.every(function (x) { return x.nth < sp.length; }) ? sp : null;
      if (sp.length === n && n > 1) return sp;
      l.sort(function (a, b) { return a.p - b.p; });
      var at = function (i) { var o = -1, j, q; for (j = 0; j < l.length; j++) { q = i >= l[j].p && i < l[j].z; if (l[j].out ? q : false) return -1; if (o < 0 && (l[j].out || q)) o = j; } return o; };
      if (one) return fill(n, function (i) { return at(i) >= 0 ? sp[0] : null; });
      if (sp.length === l.length) return fill(n, function (i) { return at(i) >= 0 ? sp[at(i)] : null; });
      re = at(0) >= 0;
      if (l.length === 1 && sp.length === 2 && (!l[0].p || l[0].z === n)) return fill(n, function (i) { return sp[(at(i) >= 0) === re ? 0 : 1]; });   // "첫 세트는 사십, 나머지는 오십"
      return sp.length > n ? sp : null;
    }
    // 세트 수를 말한 것인지 모르는 말은 다른 말이 세트 수를 알려 주면 버리고, 그것뿐인데 기록과 다르면 묻지 않고 알리기만 한다
    a = all.filter(function (x) { return x.k === 1; });
    if (one && !a.length && all.some(function (x) { return x.n !== N; })) return null;
    all = a;
    if (!one) {
      // "사십으로 두 세트, 오십으로 한 세트"를 두 줄로 적은 답은 그 수만큼 늘린다. "1세트 사십, 2세트 오십"은 세트의 차례이고, 같은 줄이 이어진 답은 이미 세트마다 한 줄이다
      m = whole(all, 0); if (m && sp.length === m.n && !told(t.slice(0, m.i))) return sp;
      if (m && sp.length === all.length - 1) all = all.filter(function (x) { return x !== m; });
      if (all.length === sp.length && !sp.some(function (x, p) { return p && x.w === sp[p - 1].w && x.r === sp[p - 1].r; }) && (/[한두세네]\s?(?:세트|셋트)/.test(t) || !all.every(function (x, p) { return x.n === p + 1; }))) { all.forEach(function (x, p) { for (i = 0; i < x.n; i++) out.push(sp[p]); }); return out; }
      n = all.reduce(function (o, x) { return o + x.n; }, 0);
      return sp.length >= N || ((n === sp.length || all.some(function (x) { return x.n === sp.length; })) && !/마지막(?:에|엔|은)/.test(t)) ? sp : null;   // "오십으로 두 세트 하고 마지막은 사십으로"를 두 줄로 적은 답은 몇 세트인지 모른다
    }
    // 한 세트에만 붙는 말인가: "마지막에 여덟 개", "두 번째는 오십으로", "사십에서 오십으로 올렸습니다". 모두 몇 세트인지를 그 숫자에 붙여 말했으면("마지막에 스쿼트 오십으로 세 세트", "오십으로 올려서 세 세트") 모든 세트의 것이다
    function oneOf() {
      var q = t.replace(/(?:지난\s?(?:주|번|시간|수업|달)|저번|원래|기존|평소)[^.,?!]{0,14}?에서\s/g, ' '), c, m = SET_ODD1.exec(q);
      if (m && (/밖에/.test(m[0]) || !((c = new RegExp('^\\S*\\s(?:다\\s)?' + SET_NO + SETS).exec(q.slice(m.index + m[0].length))) && no(c[1]) >= N))) return true;
      SET_WHEN.lastIndex = 0;
      while ((m = SET_WHEN.exec(t))) {
        c = t.slice(m.index).split(SENT)[0].split(/,\s|(?:고|는데|지만|다가|서|[요죠])\s/).filter(tell)[0];
        if (c && !(c.match(new RegExp(SET_NO + SETS, 'g')) || []).some(function (w) { return no(new RegExp(SET_NO).exec(w)[1]) >= N; })) return true;
      }
      m = /그\s?다음에?\s/.exec(t);   // "사십으로 하고 그다음에 오십으로"를 오십으로만 적은 답
      return !!m && Object.keys(L.numsIn(t.slice(0, m.index))).length > 0 && told(t.slice(m.index).split(SENT)[0]);
    }
    var part = all.some(function (x) { return x.n < N && !(sp.length > 1 && sp.length === x.n && (mute || !(/^[은는]/.test(t.slice(x.z)) || /(?:앞|뒤|처음|중간|가운데|초반|후반|나중)\S{0,2}\s?$/.test(t.slice(0, x.i))))) && /^(?:(?:는|은|만)(?!\s?(?:했|하고|하셨|진행|끝))|\s?(?:하고\s나|끝나|끝내))/.test(t.slice(x.z)); });   // "두 세트 하고 나서 많이 힘들어하셨습니다"
    // "네 번 했습니다", "네 바퀴 돌았습니다": 그 수만큼 줄을 적은 답이면 세트 수를 말한 것이다
    // 답의 줄 수가 기록과 다른데 세트 수를 말하지 않았으면 몇 세트인지 모른다
    a = N && !all.length && (sp.length !== N || !mute) && (t.match(new RegExp('(?:^|[^가-힣\\d])' + SET_NO + '번(?!\\s?(?:째|쉬|끊|나눠|더|정도))', 'g')) || []).map(function (w) { return no(new RegExp(SET_NO).exec(w)[1]); });
    if (a && sp.length > 1 && sp.length !== N) return a.indexOf(sp.length) >= 0 ? sp : mute && !(text.match(new RegExp(SET_NO + SETS, 'g')) || []).some(function (w) { w = no(new RegExp(SET_NO).exec(w)[1]); return w === sp.length || w + N === sp.length; }) ? fill(N, every) : null;
    if (a && sp.length < 2 && sp[0].r != null && a.length && a.every(function (x) { return x !== N && x !== sp[0].r; }) && /번\s?(?:했|하셨|진행|반복|이?요|입니다)/.test(t)) return null;   // "네 번 했습니다, 열 개씩이요"
    if (sp[0].w == null && sp[0].r == null) { if (part || !all.length) return fill(N || 1, every); }   // 무게도 횟수도 세트 수도 말하지 않았다
    else if (N > 1 && (part || SET_TOP.test(t) || oneOf())) return null;
    m = whole(all, 0); n = m ? m.n : N || all.length ? total(0, 0) : new RegExp(SET_NTH + '(?:' + SET_NO + ')?' + SETS).test(t) ? 0 : sp.length;   // 숫자 없이 완료만 눌러 둔 줄: 말한 대로
    return fill(n || (sp.length > 1 && all.some(function (x) { return x.n === sp.length; }) ? sp.length : 0), every);
  }
  // 말한 숫자(모델이 옮긴 raw.sets)를 기록(rec = 완료한 세트들)과 합친다. 말하지 않은 무게·횟수·세트 수는 기록에서 가져온다.
  // text = 그 운동을 말한 부분. 거기에 없는 숫자가 있거나 어느 세트인지 알 수 없으면 { bad: true }, 기록과 같으면 null, 다르면 { unit, sets, bare }
  L.saidSets = function (rec, unit, raw, text) {
    rec = list(rec); raw = isObj(raw) ? raw : {}; unit = unit || 'rep'; text = String(text || '').split(SENT).map(function (x) { return later(x)[0]; }).join('. ');   // 다음 수업의 숫자를 오늘 것으로 적은 답은 말하지 않은 숫자를 적은 것과 같다
    var has = L.numsIn(text), mins = minsIn(text), noW = /맨몸|무게\s?없이|빈\s?손/, u = unitOf(raw.unit, unit), bad = false, rSaid = false;
    function mine(k, v) { return rec.some(function (x) { return U.num(x[k]) === v; }); }
    function saidR(v) { return !!has[v] || inMin(v, u, function (n) { return has[n]; }, function (n) { return mins[n]; }); }
    var sp = list(raw.sets).slice(0, 10).map(function (s) {
      var w = isObj(s) ? U.num(s.w) : null, r = isObj(s) ? U.num(s.r) : null;
      if (w === 0 && !noW.test(text)) w = null;
      if (w && !has[w]) { if (!mine('w', w)) bad = true; w = null; }   // 기록을 그대로 옮겨 적은 숫자는 말한 것으로 치지 않는다
      if (r != null && !(r > 0)) r = null;
      if (r && !saidR(r)) { if (!mine('r', r)) bad = true; r = null; }
      if (r) rSaid = true;
      return { w: w, r: r };
    });
    if (bad) return { bad: true };
    if (!sp.length) sp.push({ w: null, r: null });
    if (!rSaid) u = unit;
    function conv(v) { v = U.num(v); return v == null || u === unit ? v : unit === 'min' && u === 'sec' ? v * 60 : unit === 'sec' && u === 'min' ? v / 60 : null; }
    var one = sp.every(function (x) { return x.w === sp[0].w && x.r === sp[0].r; }), news = ['w', 'r'].filter(function (q) { return sp[0][q] != null && !(rec.length && rec.every(function (x) { return U.num(x[q]) === sp[0][q]; })); }), at = setAt(text, sp, rec.length, one, told, news, sp[0].w == null || rec.some(function (x) { return U.num(x.w) > sp[0].w; })), f = function (x) { return (x.w == null ? '' : x.w) + 'x' + (x.r == null ? '' : x.r); };
    function told(t, q) {   // q: 무게('w')나 횟수('r')만
      var h = L.numsIn(t), m = minsIn(t);
      return sp.some(function (x) { return (q !== 'r' && ((x.w === 0 && noW.test(t)) || (!!x.w && !!h[x.w]))) || (q !== 'w' && !!x.r && (!!h[x.r] || inMin(x.r, u, function (n) { return h[n]; }, function (n) { return m[n]; }))); });
    }
    // "오십 개 채웠습니다"가 기록(열 개씩)의 세 배가 넘으면 한 세트의 횟수가 아니라 모두 더한 수이기 쉽다
    var sumR = unit === 'rep' && u === unit && sp[0].r >= 3 * Math.max.apply(null, rec.map(function (x) { return U.num(x.r) || Infinity; })) && !/씩|(?:세트|셋트)/.test(text);
    if (!at || (rec.length > 1 && one && rSaid && at.length > 1 && (sumR || /(?:총합?|합쳐서?|합해서?|합계|토탈|통틀어|(?:다|전부|모두)\s해서)\s(?:[^\s.,]+\s)?[^\s.,]*\s?(?:개|회)(?!\s?씩)/.test(text)))) return { bad: true };   // "총 오십 개"는 한 세트의 횟수가 아니다
    var out = at.map(function (s, i) {
      var b = rec[i] || rec[rec.length - 1] || {}; s = s || {};
      return { w: s.w === 0 ? null : s.w != null ? s.w : U.num(b.w), r: s.r != null ? s.r : conv(b.r) };
    });
    // 빈 봉은 무게를 말하지 않은 것이 아니다: 기록의 무게를 채워 넣은 숫자로 묻지 않고 알리기만 한다("빈 봉으로 웜업하고 세 세트 했습니다"는 그대로 둔다)
    if (/빈\s?(?:봉|바|바벨)(?:으로|로|만|을|에|은|는|\s|,|$)|(?:^|\s)봉만\s?(?:들|잡|으로)/.test(text) && !(one && /웜업|워밍업|몸\s?풀|준비|연습|자세\S*\s(?:확인|점검)/.test(text)) && at.some(function (x, i) { return x && x.w == null && out[i].w && out[i].w !== 20 && out[i].w !== 15; })) return { bad: true };
    out = L.filledSets({ sets: out });
    if (!out.length || out.map(f).sort().join(' ') === rec.map(function (x) { return f({ w: U.num(x.w), r: conv(x.r) }); }).sort().join(' ')) return null;
    return { unit: u, sets: out, bare: sp.some(function (x) { return x.w === 0; }) };
  };

  var COND_PLAIN = /^(오늘\s*)?(컨디션\s*(은|이)?\s*)?(매우\s*|아주\s*|조금\s*|약간\s*|다소\s*)?(좋음|좋다|좋습니다|좋아요|좋은\s*편|보통|보통입니다|보통이에요|양호|양호합니다|괜찮음|괜찮습니다|괜찮아요|피곤|피곤함|피곤합니다|피곤해요|피곤한\s*편)(\s*(입니다|이에요|임))?[.\s]*$/;

  var ONLY = '이름만 나온 운동', VAGUE = '때를 정하지 않은 말이라', LEFT = '빼겠다고 말한 운동이라', FAR_OFF = '다음 수업보다 뒤에 하겠다고 말해';
  // AI 응답(raw)을 받아쓴 글과 대조해, 근거가 확인된 것만 남긴다. 운동은 "제안"(need:true)으로 돌려주고 트레이너가 맞음/아님으로 확인한다.
  // ctx = { segs:[{i,t}], recap:'', memos:[], manual:[이름], record:[{name,unit,sets}](손 입력 기록의 숫자, 없어도 된다), rejected:[이름], healthOk:bool, at:수업 시각("다음 달"을 가리는 데만 쓴다. 없어도 된다) }. 어떤 raw 가 와도 예외를 던지지 않는다.
  L.gateAi = function (raw, ctx) {
    raw = isObj(raw) ? raw : {};
    ctx = isObj(ctx) ? ctx : {};
    var idx = evIndex(ctx), healthOk = ctx.healthOk === true;
    var res = { v: 2, quality: 'partial', why: '', exercises: [], suspects: [], mine: [], more: [], fbManual: [], diff: [], coach: [], hw: [], hl: [], cond: '', sum: [], said: [], tnote: '', uncertain: [] };
    var manual = {}, rejected = {}, manKey = {};
    list(ctx.manual).forEach(function (n) { if (typeof n === 'string' && U.norm(n)) { manual[U.norm(n)] = n; var k = L.nameKey(n); manKey[k] = manKey[k] || n; } });
    list(ctx.manual).forEach(function (n) { var x = typeof n === 'string' ? exExact(n) : null; if (x && !manual[x.k]) manual[x.k] = n; });   // "렛풀다운"이라고 적어 넣은 것도 랫풀다운
    // 뺀 이름마다 무엇을 뺀 것인가(ctx.soft): 없으면 그 운동을 하지 않은 것이다 · { said } = 그렇게 들린 말을 그 이름으로 짐작한 것만 틀렸다(said 가 비면 부른 말이 없었다) · { q: [근거 글], to } = 카드의 이름을 to 로 고쳤다. 그 카드의 자리만 그 운동이 아니다
    var soft = isObj(ctx.soft) ? ctx.soft : {};
    list(ctx.rejected).forEach(function (n) { if (typeof n === 'string' && U.norm(n)) rejected[U.norm(n)] = isObj(soft[U.norm(n)]) ? soft[U.norm(n)] : 1; });
    list(ctx.rejected).forEach(function (n) { var x = typeof n === 'string' ? exExact(n) : null; if (x && rejected[x.k] !== 1) rejected[x.k] = isObj(soft[U.norm(n)]) ? soft[U.norm(n)] : 1; });
    // 이 줄이 트레이너가 뺀 그것인가. 이름을 제대로 부른 다른 대목은 받는다: 짐작한 카드를 뺐다고 나중에 나온 진짜 그 운동까지 말없이 사라지지 않게
    // 이름을 고친 카드의 예전 이름 그대로(own) 온 줄은 막지 않고 앱에 넘긴다: 그 카드의 자리인지, 한 번 더 한 것인지는 앱이 카드를 보고 가린다
    function refused(keys, nm, e, said, quote) {
      var own = [U.norm(nm.name), nm.keys[0], U.norm(cut(e.name, 40))];
      return keys.some(function (k) {
        var r = k && rejected[k]; if (!r || !isObj(r)) return !!r;
        if (r.to) return own.indexOf(k) < 0 && list(r.q).some(function (q) { return L.samePlace(q, quote); });
        return (!!r.said && U.norm(said) === U.norm(r.said)) || saidFits(said, nm, e.name, quote) < 1;
      });
    }
    // 이미 있는(손으로 넣었거나 확인한) 운동과 같은 운동인가. 없으면 null
    //  이름이 같음 → { name }, 부른 말은 그 운동인데 모델이 말하지 않은 꾸밈말을 붙임 → { name, added:1 }(같은 운동으로 본다)
    //  부른 말에 그 운동에 없는 낱말이 있음("맨몸 스쿼트"와 스쿼트) → { name, near:1 }(다른 운동일 수 있어 트레이너가 고른다)
    function manualOf(nm, said, quote) {
      var i, xs, m = '', full = nm.x ? nm.keys : nm.keys.slice(0, 1);
      for (i = 0; i < full.length; i++) if (manual[full[i]]) return { name: manual[full[i]] };
      if (manKey[L.nameKey(nm.name)]) return { name: manKey[L.nameKey(nm.name)] };   // 카드에는 글루트 브릿지, 답에는 힙 브릿지
      if (!nm.x && nm.keys[1]) m = manual[nm.keys[1]] || '';
      if (!m && said) { xs = exExact(said); m = manual[U.norm(said)] || (xs && manual[xs.k]) || ''; }
      var mk = L.evNorm(m), nk = L.evNorm(nm.name), ms = L.evNorm(spokenKey(m)), sk = L.evNorm(spokenKey(nm.name));
      if (!m || (nk.indexOf(mk) < 0 && sk.indexOf(ms) < 0)) return null;
      var heard = L.evNorm(stripSpk(said + ' ' + quote)), more = nm.name.split(/\s+/).map(L.evNorm).filter(function (w) { return w && mk.indexOf(w) < 0 && ms.indexOf(w) < 0; });
      if (more.length === 1 && more[0] === nk) more = [nk.indexOf(mk) >= 0 ? nk.split(mk).join('') : sk.split(ms).join('')];
      return more.some(function (w) { return w && heard.indexOf(w) >= 0; }) ? { name: m, near: 1 } : { name: m, added: 1 };
    }
    // 근거 문장 확인. 운동 이름만 늘어놓은 글은 받아쓰기 오류일 수 있어 근거가 아니다.
    // 다만 트레이너가 직접 정리한 글(recap)과 메모에 적힌 이름 나열은 사람이 쓴 것이므로 그 두 곳에서는 찾는다.
    function proof(q) {
      var quote = cut(q, 300);
      if (!quote) return { seg: -1, exact: false, list: false };
      var k = L.evNorm(stripSpk(quote)), isList = L.isNameList(quote);
      if (isList || onlyNames(quote)) {
        var own = findIn(k, { segs: [], rest: idx.rest });
        if (own.seg === 0 && own.exact) return own;
        if (isList) return { seg: -1, exact: false, list: true };
        own = findIn(k, idx); own.bare = own.seg >= 0;
        return own;
      }
      return findIn(k, idx);
    }
    // 근거 글에 바로 이어진 말(back 이면 바로 앞말까지, 2 면 바로 앞말만) 60자. 모델이 "다음 주에는 하체 할게요."까지만 옮기고 운동 이름은 이어진 문장("스쿼트랑 런지로 갈게요")에 있을 때가 있다.
    // 이름을 찾는 데만 쓴다. 숫자는 근거 글에서만 읽는다: 곁에는 오늘 센 수가 많다
    var whole = null, wk = '', at = [];   // at[견주는 글에서의 자리] = 원문에서의 자리
    function near(q, back) {
      var k = L.evNorm(stripSpk(q));
      if (whole == null) whole = stripSpk(cut(list(ctx.segs).map(function (x) { return isObj(x) ? x.t : ''; }).concat(ctx.recap, ctx.memos).filter(function (t) { return typeof t === 'string'; }).join(' '), 1e6));
      if (!wk) { wk = L.evNorm(whole); for (var i = 0; i < whole.length; i++) for (var n = L.evNorm(whole[i]).length; n > 0; n--) at.push(i); }
      // 같은 말을 두 번 했으면("다음 시간에 할게요") 두 자리를 다 본다. 짧은 말은 어디에나 있어 첫 자리만 본다
      for (var o = [], p = k ? wk.indexOf(k) : -1, m = k.length < 6 ? 1 : 4; p >= 0 && o.length < m; p = wk.indexOf(k, p + k.length)) o.push(whole.slice(back ? Math.max(0, at[p] - 60) : at[p], back > 1 ? at[p] : at[p + k.length - 1] + 61));
      return o.join(' , ');
    }
    // 다음 수업을 말한 근거인가 → 1 받는다 · 0 글에 있는 말이지만 그것만으로는 확인하기 어렵다(이름뿐인 짧은 말, 멀리 떨어진 말을 이은 글) · -1 글에 없는 말
    //  · 모델이 회원의 대답을 건너뛰고 앞뒤 말을 이어 옮긴 글("다음 주에는 하체 할게요. 레그프레스 사십부터 갈게요.")은 토막이 모두 원문에 그대로, 그 차례로 가까이(사이 80자 안) 있으면 받는다
    //  · 회원이 "다음엔 뭐 해요?"라고 물은 데 답한 말("하체요.", "스쿼트, 런지, 레그프레스.")은 이름뿐이어도 받는다
    function proofNext(q) {
      if (proof(q).seg >= 0) return 1;
      var ps = cut(q, 300).split(/\s*(?:…|\.{2,}|[.?!])\s*/).map(function (t) { return L.evNorm(stripSpk(t)); }).filter(Boolean), k = ps.join(''), p, n, i, e, a;
      if (k.length < 2) return -1;
      near(q);
      for (p = wk.indexOf(k), n = 0; p >= 0 && n < 8; p = wk.indexOf(k, p + 1), n++) if (/(?:다음|담).{0,14}(?:뭐|뭘|무슨|무엇|어디|어느|어떤)[가-힣]{0,8}$/.test(wk.slice(Math.max(0, p - 30), p))) return 1;
      if (ps.length > 1 && ps.every(function (t) { return t.length >= 4; })) for (p = wk.indexOf(ps[0]), n = 0; p >= 0 && n < 8; p = wk.indexOf(ps[0], p + 1), n++) {
        for (i = 1, e = p + ps[0].length; i < ps.length; i++) { a = wk.indexOf(ps[i], e); if (a < 0 || a - e > 80) break; e = a + ps[i].length; }
        if (i === ps.length) return 1;
      }
      return ps.every(function (t) { return wk.indexOf(t) >= 0; }) ? 0 : -1;
    }
    // 모델이 "앞 토막 … 뒤 토막"으로 줄여 옮긴 근거: 토막이 모두 원문에 그대로 있을 때, 운동을 부른 말이 든 토막만 근거로 쓴다
    function proofEx(quote, said) {
      var pf = proof(quote); pf.q = quote;
      if (pf.seg >= 0 || pf.list || !/…|\.{2,}/.test(quote)) return pf;
      var ps = quote.split(/\s*(?:…|\.{2,})\s*/).filter(Boolean), sn = L.evNorm(said), hit = null;
      if (ps.length < 2 || !sn) return pf;
      for (var i = 0; i < ps.length; i++) {
        var one = proof(ps[i]); if (one.seg < 0 || !one.exact) return pf;
        if (!hit && L.evNorm(ps[i]).indexOf(sn) >= 0) { hit = one; hit.q = ps[i]; }
      }
      return hit || pf;
    }
    // 회원이 읽는 글에 "트레이너가 잘했다고 했습니다"처럼 남의 말을 전하듯 적은 문장은 넣지 않는다: 회원은 그 자리에 있었던 사람이다
    var HEARSAY = /(?:트레이너|선생|강사|코치)(?:님|분)?(?:께서|은|는|이|가)\s.*(?:[다라자냐]고|도록|칭찬|지적|강조|언급|설명|지시|안내)/;
    function ok(t) { return !!t && (healthOk || !hasHealth(t)) && !HEARSAY.test(t); }
    function fbOf(e) {
      var w = cut(e.well, 200), f = cut(e.fix, 200);
      var c = list(e.cues).map(function (x) { return cut(x, 200); }).filter(ok).slice(0, 4);
      return { w: ok(w) ? w : '', f: ok(f) ? f : '', c: c };
    }
    function hasFb(fb) { return !!(fb.w || fb.f || fb.c.length); }
    // 이 답의 한 줄이 이미 있는 운동을 그 이름 그대로 적었는가. 그러면 비슷한 이름의 다른 줄은 그 운동이 아니라 다른 운동이다("플랭크"를 확인한 뒤 플랭크와 사이드 플랭크가 함께 나왔다)
    var taken = {};
    list(raw.exercises).forEach(function (e) { var nm = isObj(e) && e.status === 'done' && nameOf(e.name), m = nm && manualOf(nm, '', ''); if (m && !m.near && !m.added) taken[m.name] = 1; });
    function partOf(nm, e) { return nm.part === '기타' && L.PARTS.indexOf(e.part) >= 0 ? e.part : nm.part; }   // 목록에서 부위를 알 수 없는 운동은 모델이 적은 부위를 쓴다

    // ---- 운동 ----
    var byName = {}, spans = {}, alias = {}, notes = [], known = [], fixes = [], left = [];   // left: 다음 수업 운동으로 적혔지만 넣지 않은 것 { name, why } · fixes: 이미 넣은 운동인데 말로 정리한 글에서 숫자를 다르게 말했다고 모델이 적은 것 · known: 모델이 exercises 에 적은 모든 운동(상태와 관계없이) — 글에서 운동 이름을 찾을 때 쓴다
    var sq = 0;   // 모델이 운동을 적은 차례. 일지에 이 차례로 놓는다(L.orderEntries)
    // 이름이 틀렸을 때 카드에서 눌러 고를 이름. 같은 운동을 달리 적은 것과 운동 이름이 아닌 말은 뺀다
    function altsOf(e, nm) {
      var seen = {}; seen[L.nameKey(nm.name)] = 1;
      return list(e.alts).map(function (n) { n = cut(n, 40); var x = exExact(n); return x ? x.n : L.nameOk(n) ? n : ''; }).filter(function (n) { var k = n && L.nameKey(n); if (!k || seen[k]) return false; return (seen[k] = 1); }).slice(0, 3);
    }
    function suspect(nm, e, why, q, seg) {
      if (res.suspects.length >= 12) return;
      var fb = fbOf(e), said = cut(e.said_as, 40), x = { name: nm.name, part: partOf(nm, e), why: why, q: cut(q, 120), seg: seg, said: said, unit: unitOf(e.unit, nm.u), sets: gateSets(e.sets), fb: fb, sq: sq };
      var twin = res.suspects.filter(function (y) { return U.norm(y.name) === U.norm(nm.name); })[0];
      if (twin) return tellWeak(x, twin);
      twin = altsOf(e, nm); if (twin.length) x.alts = twin;
      if (saidFits(said, nm, e.name, q) <= 0) x.guess = 1;   // 그 이름을 부른 말이 아니다: 이름은 모델이 짐작한 것이라 한꺼번에 넣지 않고 하나씩 묻는다
      res.suspects.push(x);
    }
    // 확신하지 못한 줄(x)이 같은 이름의 카드나 항목(o)에 가려진다: 다른 자리에서 숫자까지 들었으면 넣지는 않아도 알린다
    function tellWeak(x, o) {
      if (x.why === L.MAYBE && x.sets.length && !L.quotesOf(o.ai ? o : { ai: o }).some(function (w) { return L.sameSpot(w, x); })) notes.push(L.weakNote(o.name, x.unit, x.sets));
    }
    // 다음 수업에 하겠다고 말한 것을 올린다. 같은 운동이 운동 줄과 next_said 두 곳으로 오면(안내문이 두 곳에 적게 한다) 설명은 어느 쪽에 있든 남긴다.
    // via[이름] = 그 운동을 올린 { 모델이 적은 이름, 근거 글 } 들(아래 left 를 정리할 때 본다) · td = 근거 문장에 이름은 없고 오늘 한 운동이라서 받아들인 것. 그 운동이 빠지면 계획에서도 빠진다(L.composeAi)
    var via = {};
    // 근거 글이 다음 수업에 하겠다는 말이 아닌 까닭. 운동 줄로 오든 next_said 로 오든 같은 규칙으로 가린다(한쪽만 막으면 "다음 달에는 풀업도"가 다른 쪽으로 들어온다)
    function offNext(q, nm, raw) { return someday(q, nm, raw) ? VAGUE : leftOut(q, nm, raw) ? LEFT : farOff(q, nm, raw, ctx.at) ? FAR_OFF : ''; }
    function saidNext(name) { return res.said.filter(function (x) { return U.norm(x.name) === U.norm(name); })[0]; }
    function sayNext(name, detail, quote, raw, td) {
      var o = saidNext(name), k = U.norm(name), pt = partOnly(name);
      if (!o) {
        if (!pt && res.said.filter(function (x) { return !partOnly(x.name); }).length >= 6) { left.push({ name: raw, why: '이미 여섯 개가 있어' }); return; }   // 계획은 운동 6개까지다
        if (pt && res.said.length >= 9) return;
        o = { name: name, detail: '' }; if (td) o.td = 1;
        res.said.push(o); via[k] = [];
      }
      if (!td) delete o.td;
      // 같은 운동의 설명이 두 군데로 나뉘어 왔으면 이어 붙인다("가볍게 합니다." + "20kg으로 합니다."). 한쪽이 다른 쪽을 품고 있으면 긴 것만 남긴다
      var a = L.evNorm(o.detail), b = L.evNorm(detail);
      if (b && b.indexOf(a) >= 0) o.detail = detail; else if (b && a.indexOf(b) < 0 && (o.detail + detail).length < 200) o.detail += ' ' + detail;
      via[k].push({ n: U.norm(raw), q: L.evNorm(stripSpk(quote)) });
    }
    // 이름 한 칸에 운동을 여럿 적은 답("런지, 숄더프레스")은 운동마다 나눠 본다(나누지 않으면 없는 이름의 운동 하나가 되어 같은 운동이 두 번 올라간다).
    // 조각이 모두 운동 이름일 때만 나눈다(목록에 있거나, 손으로 넣은 운동·이 답의 운동 줄에 있는 이름, 근거 글이 그대로 부른 "인클라인 덤벨 프레스" 같은 이름): 설명이 붙은 칸 "스쿼트, 20kg"은 그대로 둔다.
    // 손으로 넣은 운동의 이름이 통째로 쉼표가 든 이름이면("런지(좌, 우)", "버피, 점프 스쿼트") 나누지 않는다: 트레이너가 쓰는 그 이름의 한 운동이다.
    function bits(l, n) { return l.map(function (t) { return cut(t, n || 40); }).filter(function (t) { return !!L.evNorm(t); }); }   // 글자가 없는 조각(쉼표 사이 빈 칸, "…")은 이름이 아니다
    function exName(t) {
      return !!exExact(t) || isShort(t) || !!manual[U.norm(t)] || known.some(function (o) { return o.keys.indexOf(L.evNorm(t)) >= 0; });
    }
    // 부위를 적은 조각("등, 이두 운동", "등 운동, 스쿼트")도 나눈다. 괄호 안의 쉼표에서는 나누지 않는다.
    // 근거 글이 부르지 않아 뺀 괄호 안의 이름은 gone 에 담는다(넣지 않았다고 알린다).
    function pieces(name, quote, gone) {
      if (typeof name !== 'string') return [name];
      var ps = bits(name.split(/,(?![^(]*\))/), 160), one = list(ctx.manual).some(function (n) { return typeof n === 'string' && n.indexOf(',') >= 0 && U.norm(n) === U.norm(name); }), pc = partCell(name);
      if (one || (pc && bits(pc[2].split(',')).some(exName)) || !ps.every(function (t) { return exName(t) || partOnly(t) || partCell(t) || (CALL_WORD.test(L.evNorm(t)) && L.evNorm(stripSpk(quote)).indexOf(L.evNorm(t)) >= 0); })) ps = [name];
      return ps.reduce(function (o, t) { return o.concat(inPart(t, quote, gone)); }, []).filter(function (t, i, o) { return o.indexOf(t) === i; });
    }
    // 부위 뒤 괄호에 운동을 적은 이름("하체 운동 (스쿼트)")은 근거 글이 부른 쪽으로 읽는다: 부른 운동들(근거 글에 이어진 말까지 본다), 운동을 부르지 않았으면 부위. 괄호 안에 운동 이름이 없으면("하체 (둔근 위주)") 그대로 둔다.
    // 부른 것 가운데 목록에 없는 이름("덩키 머신")이 섞여 있으면 운동인지 설명인지("가볍게") 알 수 없으므로 한 칸 그대로 올린다.
    // 바깥 부위를 부르지 않았으면 부른 것끼리 나눈다("가슴이랑 등 할게요" → "상체 운동 (가슴, 등)"). "가볍게" 같은 말이 섞였으면 그 말이 떨어져 나가지 않게 한 칸 그대로 둔다
    function inPart(name, quote, gone) {
      var m = partCell(name); if (!m) return [name];
      var all = bits(m[2].split(',')), q = quote + ' ' + near(quote), said = all.filter(function (t) { return named(q, nameOf(t), t); });
      // 운동 하나를 적은 칸인데 근거 글이 부위도 운동도 부르지 않았으면("하체 운동 (스쿼트)" + "그건 다음에 하고요") 그 운동 이름만 적은 것과 같이 가린다
      if (all.length === 1 && exName(all[0]) && !said.length && !manual[U.norm(name)] && !saysPart(quote, m[1]) && (named(near(quote, 1), nameOf(all[0]), all[0]) || !saysPart(near(quote, 1), m[1]))) return all.concat(restParts(m[1], quote, all, gone));
      if (saysPart(quote, m[1]) ? !all.some(exName) || !said.every(exName) : said.some(manner) || !said.some(function (t) { return exName(t) || partOnly(t); })) return [name];
      if (gone) all.forEach(function (t) { if (said.indexOf(t) < 0) gone.push(t); });
      return said.length ? said.concat(restParts(m[1], quote, said, gone)) : bits(m[1].split(','), 160);
    }
    // 바깥에 부위를 여럿 적은 칸("등, 이두 운동 (랫풀다운)")에서, 근거 글이 부른 부위인데 부른 운동 가운데 그 부위의 것이 없는 부위(이두). 말한 부위가 흔적 없이 사라지지 않게 따로 올린다
    function restParts(outer, quote, said, gone) {
      var ps = [];
      L.evNorm(outer).replace(LEG2, '대퇴').replace(new RegExp(PART_SIDE + '(' + PARTS.join('|') + ')', 'g'), function (w, p) { ps.push({ w: w, g: PARTS.map(function (x) { return x.split('|').indexOf(p) >= 0; }).indexOf(true) }); });
      return ps.length < 2 ? [] : ps.filter(function (x) {
        var k = L.evNorm(x.w), sh = SAID_SHORT.filter(function (y) { return y.part === 1 && y.re.test(k); })[0];
        return !said.some(function (t) {
          var nm = nameOf(t), n = nm && L.evNorm(nm.name), ex = nm && L.matchExercise(nm.name);
          return !ex || partOnly(t) || (sh ? sh.to.test(n) : !PART_OF[x.g] || PART_OF[x.g].test(x.g === 9 ? ex.p + n : ex.p));   // 어느 부위인지 모르는 운동이 있으면 더하지 않는다
        });
      }).map(function (x) { return x.w + ' 운동'; }).filter(function (t) { var y = saysPart(quote, t); if (!y && gone) gone.push(t); return y; });
    }
    // 설명이 부른 운동. 이름을 글자 그대로 적었으면 긴 이름부터 본다: "플랭크는 1분"은 플랭크의 설명이지 사이드 플랭크의 설명이 아니다
    function toWhom(d, ps) {
      var k = L.evNorm(d), hit = ps.slice().sort(function (a, b) { return L.evNorm(b).length - L.evNorm(a).length; }).filter(function (t) { var n = L.evNorm(t), h = n.length > 1 && k.indexOf(n) >= 0; if (h) k = k.split(n).join('|'); return h; });
      // 그 이름들을 지우고 남은 말이 줄여 부른 운동도 함께 부른 것이다("벤치 40kg, 숄더프레스 10kg"). "벤치에 앉아서", "스쿼트 자세로", "스쿼트보다"는 부른 것이 아니다
      hit.forEach(function (t) { d = d.replace(new RegExp(L.evNorm(t).split('').join('[^0-9A-Za-z가-힣]*'), 'gi'), ' | '); });
      if (hit.length) d = d.replace(/[^\s.,|]+(?:에|에서|보다|\s*(?:위(?!주)|자세|각도)[^\s.,|]*)(?=[\s.,|]|$)/g, ' ');
      return ps.filter(function (t) { return hit.indexOf(t) >= 0 || (hit.length ? calls : named)(d, nameOf(t), t); });
    }
    // 설명의 숫자를 근거 글에서 찾아 그 바로 앞에서 부른 조각을 돌려준다: "벤치 하고 어깨는 오 킬로로 가볍게" + "5kg으로" → 어깨 운동. 네 낱말 안에서, 말이 끝난 자리를 넘지 않고 찾는다
    function whose(d, q, ps) {
      var ns = numsOf(d), ws = stripSpk(q).split(/\s+/).filter(Boolean), out = [];
      ws.forEach(function (w, i) {
        var h = L.numsIn(ws.slice(i, i + 2).join(' ')), one = L.numsIn(ws[i + 1] || ''); if (!ns.some(function (n) { return h[n] && !one[n]; })) return;
        for (var j = i; j >= 0 && j >= i - 4; j--) {
          if (j < i && /[.?!,]$|(?:[요다죠]|하고|할게|갈게)$/.test(ws[j]) && !ps.some(function (t) { return named(ws[j], nameOf(t), t); })) break;
          var hit = ps.filter(function (t) { return named(ws.slice(j, i + 1).join(' '), nameOf(t), t); }), pre = ws[j - 1] || '';
          // "스쿼트랑 런지 삼십 킬로로"는 둘 다의 것일 수 있다. "런지는 삼십 킬로로"는 런지의 것이다
          if (hit.length && pre !== '하고' && /(?:이?랑|와|과|하고|,)$/.test(pre) && !ws.slice(j, i).some(function (x) { return /[은는]$/.test(x); })) hit = hit.concat(ps.filter(function (t) { return hit.indexOf(t) < 0 && named(pre, nameOf(t), t); }));
          if (hit.length) { hit.forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); }); break; }
        }
      });
      return out;
    }
    list(raw.exercises).forEach(function (e) {
      var nm = isObj(e) && nameOf(e.name), said = nm ? cut(e.said_as, 40) : '';
      if (nm) known.push({ nm: nm, keys: [L.evNorm(nm.name), L.evNorm(cut(e.name, 40))].concat(L.evNorm(said).length >= 3 ? [L.evNorm(said)] : []) });
    });
    // 그 운동의 횟수나 시간을 근거 글이나 바로 곁에서 말했는가("… 할게요. 열다섯 개씩 세 세트", 세는 소리)
    function toldCount(e, nm, quote) {
      var t = stripSpk(quote) + ' , ' + near(quote, 1), n = L.numsIn(t), m = minsIn(t), u = unitOf(e.unit, nm.u);
      return gateSets(e.sets).some(function (x) { return x.r != null && (!!n[x.r] || inMin(x.r, u, function (v) { return !!n[v]; }, function (v) { return !!m[v]; })); });
    }
    // 이미 있는 운동의 이름으로 온 줄이 그 운동을 한 번 더 한 대목으로 볼 만큼 분명한가 → 1 원문 그대로의 문장이 그 운동을 부르고 횟수나 시간까지 말했다 · 0 그렇지만 모델이 확신하지 못하거나, 한 것이 분명하지 않은 말이거나, 문장이 원문과 조금 다르다 · -1 아니다
    function clear(e, nm, pf, said, quote) {
      var sn = L.evNorm(said), t = pf.exact ? L.evNorm(stripSpk(quote)) : String(pf.win || ''), fit;   // 글자가 조금 다른 문장이면 원문의 그 자리에서 부른 말을 찾는다
      if (pf.list || pf.bare || sn.length < 2 || t.indexOf(sn) < 0 || notToday(quote, said) || !toldCount(e, nm, quote)) return -1;
      fit = saidFits(said, nm, e.name, quote);
      return fit < 0 || (!fit && !garbled(said, nm, e.name, quote)) ? -1 : !pf.exact || e.confidence === 'low' || !acted(quote, pf.after) ? 0 : 1;
    }
    function notAdded(h, n) { return '“' + h + '”' + josa(h, '이라고', '라고') + ' 들린 부분은 이미 있는 ' + n + josa(n, '과', '와') + ' 같은 운동으로 보여 세트를 더하지 않았습니다. 더 한 세트가 있으면 카드에서 고쳐 주세요.'; }
    // 이름을 부른 쪽으로 바꿔 적으면(힙 브릿지 → 글루트 브릿지) 요약과 코칭의 글도 그 이름으로 적는다. 근거 문장(quote)은 실제로 한 말이므로 그대로 둔다
    var swaps = [];
    function asCalled(nm, x) { swaps.push(L.renamer(U.norm(nm.name), x.n, list(raw.exercises).map(function (e) { return isObj(e) ? e.name : ''; }))); return nameOf(x.n); }
    function asCard(v) {
      if (typeof v === 'string') return swaps.reduce(function (t, f) { return f(t); }, v);
      if (Array.isArray(v)) return v.map(asCard);
      if (!isObj(v)) return v;
      var o = {}; Object.keys(v).forEach(function (k) { o[k] = k === 'quote' ? v[k] : asCard(v[k]); }); return o;
    }
    list(raw.exercises).forEach(function (e, at) {
      if (!isObj(e)) return;
      var nm = nameOf(e.name); if (!nm) return;
      sq = at;
      var said = cut(e.said_as, 40), pf = proofEx(cut(e.quote, 300), said), quote = pf.q, full = exExact(said), sx = full || _exByKey[SHORT[spokenKey(said)]];
      // 같은 운동의 두 이름(와이드 스쿼트·스모 스쿼트)은 트레이너가 부른 쪽으로 적는다. 목록에 있는 이름을 그대로 불렀는데 모델이 사이에 말을 끼워 풀어 적은 것(하프 닐링 로테이션 → 하프 닐링 케이블 몸통 회전)도 부른 대로 적는다.
      // 이미 카드에 있는 운동이면 카드의 이름을 그대로 쓴다
      var had = sx && (nm.x ? sx.i !== nm.x.i && spokenKey(sx.n) === spokenKey(nm.name) : full && wordsIn(full.n, nm.name)) ? manualOf(nm, said, quote) || { near: 1 } : null;   // 줄여 부른 말(브릿지)로는 모델이 적은 꾸밈말을 버리지 않는다
      if (had && had.near) nm = asCalled(nm, sx);
      if (refused([U.norm(nm.name), nm.keys[0], U.norm(cut(e.name, 40))], nm, e, said, quote)) return;
      var mine = manualOf(nm, said, quote); if (mine && (mine.near || mine.added) && taken[mine.name]) mine = null;
      if (e.status === 'next_time') {
        var vague = someday(e.quote, nm, e.name);   // 모델이 옮긴 근거 전체로 본다: "앞 토막 … 뒤 토막"으로 줄여 옮긴 글의 뒤 토막에 다른 말이 있을 수 있다
        if (pf.seg >= 0) pieces(e.name, quote).forEach(function (t) { var one = nameOf(t), off = vague ? VAGUE : offNext(e.quote, one, t); if (off) left.push({ name: one.name, why: off }); else if (named(quote, one, t)) sayNext(one.name, '', quote, one.name); });
        if (!mine || mine.near) suspect(nm, e, vague ? ONLY : '다음에 하겠다고 말한 운동', quote, pf.seg);
        return;
      }
      if (mine && !mine.near) {
        // 이미 넣은 운동: 다시 넣지 않고, 근거가 확인된 피드백만 그 운동에 붙인다
        var mfb = fbOf(e);
        alias[U.norm(nm.name)] = mine.name; if (res.mine.indexOf(mine.name) < 0) res.mine.push(mine.name);
        if (e.status === 'done' && L.evNorm(ctx.recap)) fixes.push({ e: e, nm: nm, name: mine.name, quote: quote, own: pf.seg === 0 || Number(e.seg) === 0 });
        if (e.status !== 'done') return;
        // 받아쓴 글에서 찾지 못한 문장이어도, 카드에 없는 숫자를 말한 것이면 말없이 버리지 않고 알린다(ok 0)
        if (pf.seg < 0 && !pf.list && list(e.sets).length && res.more.length < 20) res.more.push({ name: mine.name, q: cut(quote, 120), seg: -1, said: said, unit: unitOf(e.unit, nm.u), sets: gateSets(e.sets), ok: 0 });
        if (pf.seg < 0) return;
        // 그 운동의 다른 대목일 수 있다. 세트를 말없이 버리지 않게 앱에 넘긴다: 카드에 있는 것인지 한 번 더 한 것인지는 앱이 근거 문장과 숫자를 견주어 가린다(L.extraRows)
        if (pf.seg > 0 && res.more.length < 20) res.more.push({ name: mine.name, q: cut(quote, 120), seg: pf.seg, said: said, unit: unitOf(e.unit, nm.u), sets: gateSets(e.sets), ok: clear(e, nm, pf, said, quote) });
        if (hasFb(mfb)) addFbManual(mine.name, mfb);
        if (mine.added) notes.push('‘' + nm.name + '’' + josa(nm.name, '으로', '로') + ' 정리된 부분은 이미 있는 ' + mine.name + josa(mine.name, '과', '와') + ' 같은 운동으로 보았습니다. 다른 운동이면 직접 추가해 주세요.');
        return;
      }
      if (e.status === 'mentioned') return suspect(nm, e, ONLY, quote, pf.seg);
      if (e.status !== 'done') return suspect(nm, e, L.MAYBE, quote, pf.seg);
      if (pf.list) return suspect(nm, e, '운동 이름만 나열된 부분(받아쓰기 오류 가능)', quote, -1);
      var qn = L.evNorm(stripSpk(quote)), sn = L.evNorm(said), kn = L.evNorm(spokenKey(said));
      // 근거 문장이 원문에 있고, 그 문장 안에 이 운동을 부른 말이 들어 있어야 한다(표기 차이 "렛풀다운/랫풀다운"은 같은 말로 본다).
      // 글자가 조금 달라 비슷한 자리로 찾은 경우에는 운동을 부른 말이 "원문의 그 자리"에 글자 그대로 있어야 한다(이름만 끼워 넣은 문장을 막는다).
      function has(t) { return t.indexOf(sn) >= 0 || (kn.length >= 3 && L.evNorm(spokenKey(t)).indexOf(kn) >= 0); }
      var win = String(pf.win || ''), fk = L.evNorm(cut(e.name, 40));
      // 모델이 옮긴 문장에는 정식 이름이 있는데 원문의 그 자리에는 없으면("시리드 로우 30킬로" → "바벨 로우 30킬로") 이름을 바꿔 끼운 것이다
      var swapped = !pf.exact && fk.length >= 2 && qn.indexOf(fk) >= 0 && win.indexOf(fk) < 0 && fk !== sn;
      if (pf.seg < 0 || sn.length < 2 || !has(qn) || swapped || (!pf.exact && !has(win))) return suspect(nm, e, '원문에서 근거를 찾지 못함', quote, -1);
      if (pf.bare) return suspect(nm, e, ONLY, quote, pf.seg);
      var fit = saidFits(said, nm, e.name, quote);
      if (fit < 0) return suspect(nm, e, '원문 표현과 운동 이름이 다름', quote, pf.seg);
      // 부른 말이 이름과 달라 대볼 수 없다. 잘못 받아쓴 이름으로 볼 수 있고 곁에서 횟수나 시간까지 말했으면 한 운동이다("레버 파인드 스쿼트 하겠습니다. 열다섯 개씩 세 세트"):
      // 오늘 한 운동에 순서대로 올리되 이름은 짐작한 것이라고 적어 두고(ai.guess) 하나씩 확인하게 한다. 횟수가 없는 말("목 옆으로 당기고", "밴드 잡으시고요")은 확인할 것으로만 둔다
      var guess = !fit, noName = 'AI가 추정한 운동(원문에 이름이 직접 나오지 않음)';
      if (guess && !(pf.exact && garbled(said, nm, e.name, quote) && toldCount(e, nm, quote))) return suspect(nm, e, noName, quote, pf.seg);
      var nt = notToday(quote, said);
      if (nt) { if (/^다음/.test(nt)) { var off = offNext(e.quote, nm, e.name); if (off) left.push({ name: nm.name, why: off }); else sayNext(nm.name, '', quote, nm.name); } return suspect(nm, e, nt, quote, pf.seg); }
      if (mine) return suspect(nm, e, '이미 있는 ' + mine.name + josa(mine.name, '과', '와') + ' 같은 운동일 수 있음', quote, pf.seg);
      if (e.confidence === 'low' || (pf.seg > 0 && !acted(quote, pf.after))) return suspect(nm, e, L.MAYBE, quote, pf.seg);
      // 트레이너가 아님이라고 한 운동의 다른 이름(스쿼트 → 바벨 스쿼트)일 수 있다: 제안으로 올리지 않고 확인할 것으로만 둔다
      if (refused(nm.keys.concat((full && full.k) || []), nm, e, said, quote)) return suspect(nm, e, L.MAYBE, quote, pf.seg);
      var sets = gateSets(e.sets), fb = fbOf(e), k = U.norm(nm.name), nk = '#' + L.nameKey(nm.name), first = byName[k] || byName[nk];
      if (first && guess && !first.ai.guess) {   // 제대로 부른 그 이름의 운동이 이미 있다. 이름을 짐작한 쪽의 세트는 잇지 않고 알리기만 한다
        notes.push(notAdded(said, first.name));
        return suspect(nm, e, noName, quote, pf.seg);
      }
      if (first && !guess && first.ai.guess) {   // 거꾸로, 앞의 카드가 짐작한 것이고 이번에 이름을 제대로 불렀다. 짐작이 틀렸으면 하지 않은 무게가 이 운동의 기록이 되므로, 제대로 부른 쪽만 카드로 둔다
        notes.push(notAdded(first.ai.said, nm.name));
        res.exercises.splice(res.exercises.indexOf(first), 1); delete spans[U.norm(first.name)];
        Object.keys(byName).forEach(function (x) { if (byName[x] === first) delete byName[x]; });
        Object.keys(alias).forEach(function (x) { if (alias[x] === first.name) alias[x] = nm.name; }); if (first.name !== nm.name) alias[U.norm(first.name)] = nm.name;
        first = null;
      }
      if (first) {
        var called = exExact(said), was = exExact(first.ai.said);   // 목록에 따로 있는 두 이름(스모 스쿼트 · 와이드 스쿼트)으로 불렀다: 한 카드로 모으되 그렇게 했다고 적는다
        // 같은 운동이 두 번 나오면 세트를 앞의 것에 잇는다(같은 근거로 두 번 적은 것은 세트를 더하지 않는다). 달리 부른 같은 운동(고관절 돌리기 · 고관절 회전)도 하나로 본다
        if (first.name !== nm.name) { alias[k] = first.name; k = U.norm(first.name); }
        var un = unitOf(e.unit, nm.u); if (!first.sets.length) first.unit = un;
        if (sets.length && un !== first.unit) notes.push(L.unitNote(first.name, un, sets));
        // 같은 근거로 두 번 적은 것, 같은 자리의 말을 조금 다르게 끊어 같은 숫자로 또 적은 것은 세트를 더하지 않는다
        else if (!(first.parts || [first.ai]).some(function (x, i) { return L.evNorm(x.q) === L.evNorm(cut(quote, 120)) && !i ? true : L.sameNums(x.sets, sets) && L.sameSpot(x, { q: quote, seg: pf.seg }); })) {
          // 줄마다의 근거를 적어 둔다: 다시 정리했을 때 어느 세트가 이미 있는 카드의 것인지 앱이 가린다. ai.more 는 카드에 남고 parts 는 앱이 읽고 버린다
          first.parts = first.parts || [{ q: first.ai.q, seg: first.ai.seg, said: first.ai.said, unit: first.unit, sets: first.sets, ok: 1 }];
          first.parts.push({ q: cut(quote, 120), seg: pf.seg, said: said, unit: first.unit, sets: sets, ok: 1 });
          first.ai.more = first.parts.slice(1, 10).map(function (x) { return { q: x.q, seg: x.seg, said: x.said, sets: L.onlyNums(x.sets) }; });
          first.sets = first.sets.concat(sets).slice(0, 10);
          if (called && was && called !== was) notes.push('‘' + said + '’' + josa(said, '으로', '로') + ' 부른 부분은 ' + first.name + josa(first.name, '과', '와') + ' 같은 운동으로 보아 한 카드에 모았습니다. 다른 운동이면 직접 추가해 주세요.');
        }
        if (!first.fb.w) first.fb.w = fb.w;
        if (!first.fb.f) first.fb.f = fb.f;
        fb.c.forEach(function (c) { if (first.fb.c.length < 4 && first.fb.c.indexOf(c) < 0) first.fb.c.push(c); });
        spans[k].push(pf.seg);
        return;
      }
      if (res.exercises.length >= 20) return;
      var en = {
        id: U.uid('e'), name: nm.name, part: partOf(nm, e), unit: unitOf(e.unit, nm.u), sets: sets, note: '', src: 'ai', aiNew: true, need: true, sq: at,
        ai: { q: cut(quote, 120), seg: pf.seg, conf: e.confidence === 'high' && fit === 2 && pf.exact ? 'high' : 'medium', said: said, sets: L.onlyNums(sets) }, fb: fb
      };
      if (guess) en.ai.guess = 1;
      var al = altsOf(e, nm); if (al.length) en.ai.alts = al;
      byName[k] = byName[nk] = en; spans[k] = [pf.seg]; res.exercises.push(en);
    });
    if (swaps.length) {
      raw = Object.assign({}, raw); ['summary', 'coaching', 'highlights', 'homework', 'condition', 'trainer_note', 'uncertain'].forEach(function (k) { raw[k] = asCard(raw[k]); });
      res.exercises.concat(res.suspects).forEach(function (x) { x.fb = asCard(x.fb); });
    }
    // 제안으로 올라간 운동은 "확인이 필요한 항목"에 또 두지 않는다
    res.suspects = res.suspects.filter(function (x) { var c = byName[U.norm(x.name)] || byName['#' + L.nameKey(x.name)]; if (c) tellWeak(x, c); return !c; });

    // ---- 숫자 대조 ----
    // 모델이 적은 무게·횟수가 그 운동을 하던 동안의 글(앞 운동의 근거 구간부터 다음 운동의 근거 구간까지)에 한 번도 나오지 않으면 표시해 둔다.
    // 지우지는 않는다: 받아쓰기가 숫자만 틀렸을 수 있어, 트레이너가 카드에서 보고 고르게 한다.
    // 레벨·속도·경사로 말한 숫자("경사 삼", "칠 단계")는 무게(kg)가 아니다. 스물이 넘으면 무게다("다음 단계 삼십오로", "강도를 삼십오까지")
    var DIAL = /(?:[일이삼사오육칠팔구]|십[일이삼사오육칠팔구]?|\d{1,2})\s?(?:단계|레벨)(?!별)|(?:강도|속도|경사|레벨|난이도|단계|저항|알피이|rpe)[은는을를도]?\s?(?:\d+(?:\.\d+)?|[일이삼사오육륙칠팔구십백]+)(?![\d.일이삼사오육륙칠팔구십백]|\s?(?:킬로|키로|킬러|kg|k(?![a-z])))/gi;
    // 세는 말("하나 둘 셋", "여덟 개", "세 세트", "십 분")에만 나온 수도 무게로 말한 것이 아니다
    var COUNTED = /(?:열\s?|스물\s?|서른\s?)?(?:하나|둘|셋|넷|다섯|여섯|일곱|여덟|여덜|아홉)(?!\s?(?:킬로|키로|킬러|kg))(?:\s?(?:개|회|번|분|초|세트|셋트))?|(?:열|스무|스물|서른|마흔|쉰)(?!\s?(?:킬로|키로|킬러|kg))\s?(?:(?:한|두|세|네)\s?)?(?:개|회|번|분|초|세트|셋트)|열(?![가-힣])(?!\s?(?:킬로|키로|킬러|kg))|(?:한|두|세|네)\s?(?:개|회|번|분|초|세트|셋트)|(?:\d+|[일이삼사오육륙칠팔구십백]+)\s?(?:개(?!수|월)|회(?!원)|번(?!갈|호)|분(?!명)|초(?!과)|세트|셋트)(?![가-힣]*\s?(?:킬로|키로|kg))/gi;
    // 한 글자로 부른 무게("오 열두 개", "양손 육씩 열 개", "육 들고", "무게는 팔이고요")는 L.numsIn 이 읽지 않는다: 팔(신체)이나 감탄하는 "오"일 때가 많아서다. 여기서는 맞는 무게에 표시가 붙지 않게 하는 데만 쓰므로 무게를 부르는 꼴이면 받는다
    var BARE = /(?:^|[\s,.])([삼사오육칠팔구])(?=(?:에|씩|으로|로)?,?\s(?:(?:열|스물|서른)\s?(?:한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|여덜|아홉)|다섯|여섯|일곱|여덟|여덜|아홉|열|스무|서른)\s?(?:개|회|번))|(?:^|[\s,.])([삼사오육칠구])(?=\s(?:들고|들게요))|(?:^|[\s,.])([삼사육칠구])(?=\s(?:그대로|할게요|갈게요))|무게[는은가를도]?\s?([삼사오육칠팔구])(?=이|으?로|예|입|요|[\s.,?!]|$)/g;
    function kgNums(t) {
      var gone = [], x = t.replace(DIAL, function (m) { return Object.keys(L.numsIn(m)).some(function (v) { return v > 20; }) ? m : ' '; }), rest = L.numsIn(x.replace(COUNTED, function (m) { gone.push(m); return ' , '; })), all = L.numsIn(x), cnt = L.numsIn(gone.join(' . '));
      Object.keys(all).forEach(function (v) { if (cnt[v] && !rest[v]) delete all[v]; });
      x.replace(BARE, function (m, c, d, e, f) { all['일이삼사오육칠팔구'.indexOf(c || d || e || f) + 1] = 1; });
      return all;
    }
    var marks = [], own = [ctx.recap].concat(list(ctx.memos)).filter(function (x) { return typeof x === 'string'; }).join(' '), ownNum = L.numsIn(own), ownMin = minsIn(own), ownKg = kgNums(own), segNum = {}, segKg = {}, segMin = {}, segText = {};
    list(ctx.segs).forEach(function (x, n) { if (isObj(x)) { var i = Math.floor(Number(x.i)) >= 1 ? Math.floor(Number(x.i)) : n + 1; segText[i] = (segText[i] ? segText[i] + ' , ' : '') + stripSpk(x.t); } });
    Object.keys(segText).forEach(function (i) { segNum[i] = L.numsIn(segText[i]); segKg[i] = kgNums(segText[i]); segMin[i] = minsIn(segText[i]); });
    // 그 운동을 부르는 구간들. 이름이나 부른 말의 첫 두 글자가 든 구간만 자세히 본다(구간마다 다 견주면 폰에서 몇 초가 걸린다)
    // 다른 날 이야기("다음 주에는 스쿼트 오십으로", "지난주에 삼십오로 했었죠")가 든 문장은 빼고 본다. 할 것을 미리 알리거나 묻는 말("이거 끝나면 런지 갈게요", "런지도 할 거니까", "오늘 런지도 해요?")과 운동을 셋 넘게 늘어놓은 말("스쿼트, 레그프레스, 런지 순서로")은 그 운동을 하는 자리가 아니다
    var OTHER_DAY = /다음\s?(?:에|엔|주|시간|번|수업|달)|나중에|언젠가|지난\s?(?:주|번|시간|수업|달)|저번|어제|그저께|엊그제|예전/, AHEAD = /끝나(?:면|고)|끝내고|[가-힣]도\s(?:할|하실)\s?(?:거니까|거라서?\s|건데)|이따|있다가|순서|차례(?!예요|이에요|입니다|죠|네요|고요)|오늘[은도]?\s(?:[^\s]+\s){0,4}(?:해요|하나요|합니까|하는 거|할 거|해야)/, segKey = null, dayText = {}, dayNum = {}, dayKg = {}, dayMin = {};
    function callsAt(name, saidAs) {
      if (!segKey) {
        segKey = {};
        Object.keys(segText).forEach(function (i) {
          var t = segText[i].split(SENT).filter(function (x) { return !OTHER_DAY.test(x); }).join('. ');
          dayText[i] = t; dayNum[i] = L.numsIn(t); dayKg[i] = kgNums(t); dayMin[i] = minsIn(t); segKey[i] = L.evNorm(t) + ' ' + spokenKey(t);
        });
      }
      var w = (name + ' ' + (saidAs || '')).split(/\s+/).concat(spokenKey(name)).map(function (t) { return L.evNorm(t).slice(0, 2); }).filter(function (t) { return t.length > 1; });
      return Object.keys(segText).filter(function (i) { return w.some(function (t) { return segKey[i].indexOf(t) >= 0; }) && dayText[i].split(SENT).some(function (q) {
        var kq = L.evNorm(q) + ' ' + spokenKey(q);   // 이름과 겹치는 두 글자가 없는 문장은 자세히 보지 않는다(한 시간 수업이면 이 비교가 1초를 넘긴다)
        if (!w.some(function (t) { return kq.indexOf(t) >= 0; }) || !L.callsEx(q, name)) return false;
        for (var ws = q.split(/\s+/), j = 0; j < ws.length; j++) if (L.callsEx(ws.slice(0, j + 1).join(' '), name)) {   // 이름 바로 뒤에 숫자를 말했으면 하는 자리다: "이거 끝나면 스쿼트 오십으로 여덟 개"
          if (Object.keys(L.numsIn(ws.slice(j + 1, j + 3).join(' ').replace(/(?:[한두세네]|\d+|[일이삼사오]|다섯)\s?(?:세트|셋트|바퀴|번|분)/g, ' '))).length) return true;
          break;
        }
        var k = AHEAD.test(q) ? 0 : res.exercises.concat(res.suspects).filter(function (x) { return L.callsEx(q, x.name); }).length;
        return k > 0 && (k < 3 || Object.keys(L.numsIn(q)).length >= k);   // "두 바퀴째는 스쿼트 오십, 런지 팔 킬로, 레그프레스 백이십으로 갈게요"는 저마다 숫자를 말했다
      }); }).map(Number);
    }
    function numMiss(sets, unit, at, name, saidAs) {
      var lo = Math.min.apply(null, at), hi = Math.max.apply(null, at), at2 = [wide(lo, hi)], out;
      function wide(a, b) { var f = 0, t = Infinity; if (a > 0) marks.forEach(function (m) { if (m < a && m > f) f = m; if (m > b && m < t) t = m; }); return [f, t]; }
      function has(own1, seg, day) { return function (v) { return !!own1[v] || at2.some(function (w, n) { var m = n ? day : seg; return Object.keys(m).some(function (i) { return +i >= w[0] && +i <= w[1] && m[i][v]; }); }); }; }
      var said = has(ownNum, segNum, dayNum), mins = has(ownMin, segMin, dayMin);
      function miss() {
        var o = [];
        sets.forEach(function (st) {
          [['w', has(ownKg, segKg, dayKg)], ['r', function (v) { return said(v) || inMin(v, unit, said, mins); }]].forEach(function (f) {
            var v = st[f[0]]; if (v == null || f[1](v) || o.some(function (m) { return m.k === f[0] && m.v === v; })) return;
            o.push({ k: f[0], v: v });
          });
        });
        return o;
      }
      out = miss();
      // 번갈아 한 운동은 두 번째 세트가 다음 운동의 뒤에 있다. 못 찾은 숫자가 있을 때만, 이 운동을 다시 부른 구간의 곁(앞 구간부터 두 구간 뒤까지)도 본다
      if (out.length && lo > 0) {
        callsAt(name, saidAs).forEach(function (i) { if (i >= at2[0][0] && i <= at2[0][1]) return; var w = wide(i, i); at2.push([Math.max(w[0], i - 1), Math.min(w[1], i + 2)]); });
        if (at2.length > 1) out = miss();
      }
      return out;
    }
    Object.keys(spans).forEach(function (k) { marks = marks.concat(spans[k]); });
    res.suspects.forEach(function (x) { if (x.sets.length) marks.push(x.seg); });
    marks = marks.filter(function (x) { return x > 0; });
    res.exercises.forEach(function (en) { var m = numMiss(en.sets, en.unit, spans[U.norm(en.name)] || [en.ai.seg], en.name, en.ai.said); if (m.length) en.ai.miss = m; });
    res.suspects.forEach(function (x) { var m = x.sets.length ? numMiss(x.sets, x.unit, [x.seg], x.name, x.said) : []; if (m.length) x.miss = m; });

    function addFbManual(name, fb) {
      if (!hasFb(fb) || res.fbManual.some(function (x) { return U.norm(x.name) === U.norm(name); })) return;
      res.fbManual.push({ name: name, fb: fb });
    }
    list(raw.feedback_manual).forEach(function (e) {
      if (!isObj(e)) return;
      var nm = nameOf(e.name), mine = nm && manualOf(nm, '', cut(e.quote, 300)); if (!mine || mine.near) return;
      if (proof(e.quote).seg < 0) return;
      addFbManual(mine.name, fbOf(e));
    });

    // ---- 말로 고쳐 말한 숫자 ----
    // 이미 넣은 운동의 숫자를 말로 정리한 글(recap)에서 다르게 말했으면 diff 에 적는다. 기록은 바꾸지 않는다(카드에서 트레이너가 고른다).
    // 근거 문장이 recap 에 그대로 있고, 그 운동을 말하는 자리(다음 운동 이름이 나오기 전까지)에 숫자가 모두 있을 때만 받는다.
    function recapSpan(quote) {
      var t = String(ctx.recap), q = L.evNorm(stripSpk(quote)), n = '', at = [], i, j, c;
      try { t = t.normalize('NFC'); } catch (e) { }
      for (i = 0; i < t.length; i++) { c = L.evNorm(t[i]); n += c; for (j = 0; j < c.length; j++) at.push(i); }
      // 같은 말이 두 번 나오면 마디의 첫머리인 자리를 고른다: "인클라인 벤치는 한 세트 더 했습니다. 벤치는 한 세트 더 했습니다"의 "벤치는 한 세트 더 했습니다"
      var ps = [], p = q.length >= 4 ? n.indexOf(q) : -1;
      for (; p >= 0; p = n.indexOf(q, p + 1)) ps.push(p);
      p = ps.filter(function (a) { return !a || /(?:[.,?!\n]|[고며]|는데|지만)\s*$/.test(t.slice(0, at[a])); }).concat(ps)[0];
      return p == null ? null : { pre: t.slice(0, at[p]), mid: t.slice(at[p], at[p + q.length - 1] + 1), post: t.slice(at[p + q.length - 1] + 1) };
    }
    var EACH = new RegExp('(?:전부|모두|다|각각|모든\\s?(?:운동|종목))\\s(?:[^\\s.,]+\\s)?' + SET_NO + SETS + '씩|^\\s*(?:세트|셋트|횟수|개수)(?:\\s?수)?는\\s(?:전부|모두|다)\\s'),   // "스쿼트는 오십, 벤치는 삼십오로 했어요. 다 네 세트씩이요"
      // "이두는 (마지막에) 두 세트만 했습니다", "어깨 운동은 전부 네 세트 했습니다". 사이에 꾸미는 말만 있어야 한다: "어깨는 내리고 네 세트", "하체는 힘이 좋으셔서 네 세트", "팔은 앞으로 뻗은 채로"는 이 운동 이야기다
      TOPIC = new RegExp('(?:^|\\s)(복근|코어|유산소|상체|하체|다리|엉덩이|종아리|가슴|등|어깨|팔|이두|삼두|인클라인|숄더|체스트|사이드|시티드|원암|덤벨|머신|케이블)(?:(?:\\s?운동)?[은는도]\\s(?:(?!\\S*(?:고|서|며|니|니까|데|지만|채|채로|은|른|게\\s[펴세])\\s|[앞뒤위옆안밖]\\S*로\\s|아래로\\s)\\S+\\s){0,3}?|(?:\\s?운동)?[을를]?\\s)(?:(?:전부|모두|다|각각|총|합쳐서?|합해서?)\\s)?(?:' + SET_NO + '(?:세트|셋트|개|회|번|초|분)|[일이삼사오육칠팔구십백\\d]+\\s?(?:킬로|키로|kg|으?로\\s))'),
      // 지난 수업 이야기. "지난주에 배운 대로 네 세트", "지난번에는 못 하셨던 네 세트를 오늘은", "예전보다 편하게 네 세트"는 오늘 이야기다
      PAST = /(?:지난\s?(?:주|번|시간|수업|달)|저번|예전(?!\s?같)|처음\s?(?:\S+\s)?때)(?!\S*보다)(?!.*(?:던\s|대로|처럼|만큼|[가-힣](?:[은린]|한)\s\S+로\s))/,
      // 집에서 할 것과 숙제. "집에서 연습해 오셔서 네 세트를", "숙제를 잘 해 오셔서", "혼자서도 네 세트 다 하셨어요"는 오늘 이야기다
      HOME = /(?:집에서|숙제|개인\s?운동)(?!(?:(?!세트|셋트)[^.,?!])*(?:오셔서|오셨|와서|왔|덕분|효과|연습하(?:셔서|신|셨)))|혼자.*(?:(?:세트|셋트)씩|하시?[라래]|하세|기로|하시면|(?:말씀|내)\s?드[렸릴리]|할게|하겠|해\s?오(?:세|시[라기]|기로|라))|(?:나머지|다른|개인|남은|보조)\s?(?:운동|종목)|나머지[는도]\s/;
    function fixWin(x) {
      var sp = recapSpan(x.quote); if (!sp) return '';
      var win = sp.mid, me = nameOf(x.name), i, l, ns;
      function mine(n) { var k = U.norm(n); return k === U.norm(x.name) || k === U.norm(x.nm.name) || alias[k] === x.name; }
      function hits(t) { return calls(t, x.nm, x.e.name) || (!!me && (me.name !== x.nm.name || x.e.name !== x.name) && calls(t, me, x.name)); }
      // 이름이 겹치는 다른 운동을 부른 말은 이 운동을 부른 것이 아니다: 벤치프레스를 볼 때의 "인클라인 벤치", 고블릿 스쿼트를 볼 때 함께 기록한 "스쿼트".
      // who: 그 낱말들이 이 운동이면 1, 다른 운동이면 -1, 모르면 0. 모델이 이 운동을 그렇게 불렀다고 적은 말(said_as)은 이 운동이다
      var said = L.evNorm(stripSpk(x.e.said_as)), my = exExact(x.name) || L.matchExercise(x.name), also = Object.keys(manual).map(function (k) { return manual[k]; }).filter(function (n) { return !mine(n); });
      // 함께 기록한 다른 운동을 줄여 부른 말("브이스쿼트", "원레그 프레스", "사레레")과 모델이 다른 운동의 said_as 로 적은 말은 이 운동이 아니다
      var theirs = list(raw.exercises).filter(function (e) { var o = isObj(e) && nameOf(e.name); return o && !mine(o.name); }).map(function (e) { return L.evNorm(stripSpk(e.said_as)); });
      function fits(f, o) {
        var k = L.evNorm(f); o = L.evNorm(o);
        return k.length > 2 && !NOT_NAME.test(k) && (f.trim().split(/\s+/).every(function (y) { y = L.evNorm(y); return y.length > 1 && o.indexOf(y) >= 0; }) || SAID_SHORT.some(function (h) { return !h.part && h.re.test(k) && h.to.test(o); }));
      }
      function who(w, n) {
        var fs = bares(w).filter(function (f) { return f.trim().split(/\s+/).length === n; }), xs = fs.map(exExact).filter(Boolean), m, o;
        if (fs.some(function (f) { return L.evNorm(f) === said || mine(f); }) || xs.some(function (r) { return my && r.n === my.n; })) return 1;
        if (fs.some(function (f) { var k = L.evNorm(f); return (k.length > 1 && theirs.indexOf(k) >= 0) || (!fits(f, x.name) && also.some(function (o) { return fits(f, o); })); })) return -1;
        if (also.some(function (o) { var k = L.evNorm(o); return fs.some(function (f) { return L.evNorm(f) === k || (n < 2 && L.evNorm(x.name).indexOf(k) >= 0 && saidFits(f, nameOf(o), o, w) > 0); }); })) return -1;
        // 목록의 다른 이름이거나 "인클라인 벤치"처럼 그것을 줄인 이름. 낱말이 모두 그 이름 안에 이어져 있어야 한다("했고 덤벨 벤치프레스", "스쿼트, 고블릿 스쿼트"는 한 이름이 아니다)
        m = n > 1 && fs[fs.length - 1]; o = m && L.matchExercise(m);
        var h = String(m).trim().split(/\s+/);
        if (!o || (my && o.n === my.n) || NOT_NAME.test(L.evNorm(m)) || [1, 2].some(function (j) { return j < n && (o.k !== U.norm(m) || NOT_NAME.test(L.evNorm(h.slice(j).join(' ')))) && who(h.slice(0, j).join(' '), j) > 0; })) return 0;
        return o.n.split(/\s+/).some(function (y, i, a) { y = U.norm(a.slice(i).join('')); return y && (y.indexOf(U.norm(m)) === 0 || y.indexOf(spokenKey(m)) === 0); }) ? -1 : 0;
      }
      var seen = Object.create(null);   // 같은 마디를 여러 번 묻는다
      function called(t) { return t in seen ? seen[t] : (seen[t] = callsMe(t) && !aside(t)); }
      // 이 운동을 부른 마디라도 세트 수는 다른 운동의 것인가: "스쿼트에서 힘을 많이 쓰셔서 레그컬은 두 세트만", "랫풀다운 다음에 로우 네 세트".
      // 세트 수의 임자는 바로 앞에 부른 운동, 아니면 "은·는·도·만"을 붙여 부른 마지막 운동이다. 나란히 부른 이름("벤치랑 로우는")은 한 덩이다
      function aside(t) {
        var re = new RegExp(SET_NO + SETS, 'g'), l = [], z = 0, m;
        function whose(y, rest) {   // 이 운동 1, 다른 운동 -1, 모르면 0. rest: 세트 수가 없는 마디나 마지막 세트 수의 뒤
          var w = y.replace(/,/g, ' , ').replace(/[.?!]/g, ' ').trim().split(/\s+/), o = 0, at = -1, i, n, v, k;
          for (i = 0; i < w.length; i++) for (n = Math.min(5, w.length - i); n > 0; n--) {
            k = w[i + n - 1];
            if (w[i] === ',') { if (at === i - 1) at = i; break; }
            v = k === ',' || w.slice(i, i + n - 1).some(function (e) { return e === ',' || CALL_JOSA.test(e); }) ? 0 : who(w.slice(i, i + n).join(' '), n) || (n > 1 ? 0 : hits(k) ? 1 : speaks(k) ? -1 : 0);
            if (!v) continue;
            if (v < 0 && i && at === i - 1 && !/(?:[은는을를에]|에서|보다|처럼|만큼)$/.test(w[at])) v = 1;
            i += n - 1; if (v > 0) at = i;
            if (/[은는도만]$/.test(k) || (/로$/.test(k) && /대신/.test(y)) || (rest ? (z && v > 0) || numsOf(w[i + 1] || '').length : i === w.length - 1 && !/에서?$/.test(k) && !(v < 0 && /로$/.test(k)))) o = rest ? Math.max(o || -1, v) : v;
            break;
          }
          return o;
        }
        t = stripSpk(t);
        while ((m = re.exec(t))) { l.push(whose(t.slice(0, m.index))); z = re.lastIndex; }
        m = whose(t.slice(z), true);
        return l.length ? m <= 0 && l.every(function (o) { return o < 0; }) : m < 0;
      }
      function callsMe(t) {
        if (!hits(t) && !(said.length > 1 && stripSpk(t).split(/[^0-9A-Za-z가-힣]+/).some(function (w) { return bares(w).some(function (f) { return L.evNorm(f) === said; }); }))) return false;
        var ws = [], re = /[0-9A-Za-z가-힣]+/g, o = '', at = 0, m, i, n, v;
        t = stripSpk(t);
        while ((m = re.exec(t))) ws.push(m);
        for (i = 0; i < ws.length; i++) for (n = Math.min(5, ws.length - i); n > 0; n--) {
          if (n > 1 && /[.,?!]/.test(t.slice(ws[i].index, ws[i + n - 1].index))) continue;
          m = ws.slice(i, i + n).map(function (w) { return w[0]; });
          v = m.slice(0, -1).some(function (w) { return CALL_JOSA.test(w); }) || (n > 1 && /[,.?!]/.test(t.slice(ws[i].index, ws[i + n - 1].index))) ? 0 : who(m.join(' '), n);
          if (v > 0) return true;
          if (v < 0) { o += t.slice(at, ws[i].index) + ' '; i += n - 1; at = ws[i].index + ws[i][0].length; break; }
        }
        return !o || hits(o + t.slice(at));
      }
      function cuts(t) { var o = [], re = /[?!\n]+|[.,](?!\d)/g, at = 0; while (re.exec(t)) { o.push(t.slice(at, re.lastIndex)); at = re.lastIndex; } return o.concat(t.slice(at)); }
      // 다른 운동만 부른 마디는 뺀다: "스쿼트는 네 세트 했고 벤치는 삼십오로 했습니다"의 네 세트는 벤치의 것이 아니다
      function other(c) {
        var m = TOPIC.exec(c), g = m ? PARTS.map(function (y) { return y.split('|').indexOf(m[1]) >= 0; }).indexOf(true) : -1;
        if (left(c)) return true;
        if (m && g > 0 && /(?:^|\s)(?:총|합쳐서?|합해서?)\s/.test(m[0]) && also.some(function (n) { var o = exExact(n) || L.matchExercise(n); return o && PART_OF[g].test(o.p); })) return !called(c);
        if (m && SAID_SHORT.some(function (h) { return h.part && h.re.test(m[1]) && !h.to.test(L.evNorm(x.name)); })) return !called(c);
        return !called(c) && (!namesOf(c).every(mine) || speaks(c) || stripSpk(c).split(/[^0-9A-Za-z가-힣]+/).some(function (w) { return w && who(w, 1) < 0; }) || /(?:마지막(?!\s?(?:바퀴|라운드|사이클))|마무리|끝으로|시간이\s?남|남[은는]\s?시간|시작\s?전|유산소|타바타|웜\s?업|워밍업)[^.,?!]*(?:바퀴|라운드|사이클)/.test(c) || (!!m && L.evNorm(x.name).indexOf(m[1]) < 0 && !(/덤벨|머신|케이블/.test(m[1]) && /(?:킬로|키로|kg|로\s)$/.test(m[0]) && !/세트|셋트/.test(c)) && !(g > 0 && !/종아리|엉덩이/.test(m[1]) && my && PART_OF[g].test(my.p))));   // 스쿼트를 하고 "하체는 네 세트"는 이 운동이고 "종아리도 두 세트"는 아니다
      }
      // 이름만 부르고 쉼표나 "그리고"로 이은 마디는 뒤와 한 마디다: "스쿼트, 벤치프레스 네 세트씩 했습니다"
      function lone(c) {
        var s = c.trim().replace(/^오늘은?\s/, '').replace(/^\S+\s?(?:세트|셋트)씩\s/, ''), bare = !/세트|셋트/.test(s) && !Object.keys(L.numsIn(s)).length;
        return s.split(/(?:이?랑|하고|[와과])\s+/).every(function (y) {
          return y.split(/\s+/).length < 4 && bares(y).some(function (b) { var k = L.evNorm(b); return exName(b) || (bare && (k === said || CALL_WORD.test(k))); });
        });
      }
      function bitsOf(t) {
        var b = t.replace(/^(\s*(?:(?:운동|수업|다)\s)?)끝나고\s/, '$1끝으로 ').replace(/(\S+)\s(?:빼|제외하|말)고(?=\s)/g, function (w, k) { return speaks(k) ? w + '는' : w; }).replace(/(\S+?)(?:하고|\s하고(?=[^.?!]*(?:세트|셋트)씩))(?=\s)/g, function (w, k) { return speaks(k) ? k + '랑' : w; }).replace(/([^\s.,?!]),?\s그리고(?=\s)/g, '$1,').split(/((?:[.,?!]|(?:[고며]|[했셨었았였갔]구|구(?=요)|는데|(?:[^런릿리\s]|[^브]리)지만)요?,?|니다|[가-힣]요|죠)\s+)/), i;
        for (i = b.length - 3; i >= 0; i -= 2) if (/^,/.test(b[i + 1]) && lone(b[i])) b.splice(i, 3, b[i] + b[i + 1] + b[i + 2]);
        return b;
      }
      // 오늘 한 운동을 모두 이르는 말인가. "레그컬이랑 런지는 다 네 세트씩", "벤치랑 레그컬은 각각 네 세트씩", "나머지는 다 네 세트씩"은 이 운동 이야기가 아니다
      // "양쪽 다 세 세트씩"은 부른 운동의 두 쪽이고, "둘 다"는 바로 앞의 두 운동이고, "어깨 운동은 전부"는 그 부위의 운동이고, "스쿼트 빼고 다"는 스쿼트가 아니다
      var far = 0;   // 이 운동을 부른 뒤에 부른 다른 운동의 수
      function each(c) {
        var k = /(?:^|\s)([둘셋])\s?다\s/.exec(c), m = TOPIC.exec(c);
        return EACH.test(c) && !HOME.test(c) && !left(c) && (called(c) || (namesOf(c).filter(function (n) { return !mine(n); }).length < 2 && !(/각각/.test(c) && speaks(c)) &&
          !/(?:양쪽|양발|양팔|양손|양다리|좌우)\S*\s(?:전부|모두|다|각각)\s/.test(c) && !(k && far > (k[1] === '둘' ? 1 : 2)) && !(m && /[은는도]?\s(?:전부|모두|다|각각)\s/.test(m[0]) && other(c))));
      }
      function left(c) { var m = /^(.*?\S)\s?(?:만\s)?(?:빼고|제외하고|말고)(?=[\s는은])/.exec(c), w = m && m[1].trim().split(/\s+/); return !!m && [1, 2, 3, 4, 5].some(function (n) { return n <= w.length && who(w.slice(-n).join(' '), n) > 0; }); }
      function turn(c) { if (called(c) && !left(c)) { ok = true; far = 0; } else if (other(c)) { ok = false; far += Math.max(1, namesOf(c).length); } return ok; }
      function mineOnly(t) { ok = true; return bitsOf(t).map(function (c) { if (!turn(c) && each(c)) ok = true; return ok ? c : '\u0000'; }).join(''); }
      function last(t, ns) { var b = bitsOf(t).filter(function (c) { return called(c) || other(c); }).pop(); return !!b && called(b) && (mine(ns[ns.length - 1]) || namesOf(b).every(mine)); }
      var ok = callsMe(sp.mid);
      // 앞쪽: 같은 문장에서 이 운동을 부른 말까지. 다른 운동 이름이 먼저 나오면 이 운동 이야기로 보지 않는다
      // (여럿을 잇달아 부른 뒤의 "네 세트씩이요"는 그 가운데 하나면 된다)
      l = cuts(sp.pre);
      for (i = l.length - 2; i >= 0; i--) if (/,$/.test(l[i]) && lone(l[i].slice(0, -1))) l.splice(i, 2, l[i] + l[i + 1]);
      for (i = l.length - 1; i >= 0 && !ok; i--) {
        ns = namesOf(l[i]);
        if (ns.length ? !(/씩|각각|[둘셋넷]\s?다\s/.test(sp.mid) ? ns.some(mine) || callsMe(l[i]) : last(l[i], ns)) : !called(l[i])) { if (ns.length) return ''; win = l[i] + win; continue; }
        win = l[i] + win; ok = true;
      }
      if (!ok) return '';
      win = mineOnly(win);
      // 근거 뒤의 말 가운데 다른 날이나 다른 운동 이야기("나머지 운동들은 세 세트씩 했습니다", "복근은 두 세트만 했어요")는 이 운동의 세트 수가 아니다. 다른 운동을 부른 뒤에는 "다 네 세트씩이요"만 본다
      cuts(sp.post).forEach(function (c) {
        var no = HOME.test(c), old = false;
        bitsOf(c).forEach(function (b) {
          if (/오늘|이번/.test(b)) { old = false; if (!HOME.test(b)) no = false; } else if (PAST.test(b)) old = true;
          win += (turn(b) ? !no && !old : each(b)) ? (/[.?!]$/.test(win) && /^\S/.test(b) ? ' ' : '') + b : '\u0000';
          if (/(?:[는은던텐인]데|지만)/.test(b)) old = false;   // "지난번엔 세 세트였는데 네 세트 했어요"
        });
      });
      return win.replace(/^\u0000+|\u0000+$/g, '').replace(/\u0000+/g, '. ');   // 다른 운동의 말을 뺀 자리에서 문장이 갈린다
    }
    fixes.forEach(function (x) {
      var recs = list(ctx.record).filter(function (r) { return isObj(r) && U.norm(r.name) === U.norm(x.name); }), r = recs[0], win, d;
      if (!r || res.diff.some(function (y) { return y.name === x.name; })) return;
      win = fixWin(x);
      d = win ? L.saidSets(L.filledSets(r), r.unit, x.e, win) : L.saidSets(L.filledSets(r), r.unit, x.e, '');
      if (!d && x.own && list(x.e.sets).length > 1 && list(x.e.sets).length !== L.filledSets(r).length) d = { bad: true };
      if (!d) return;
      if (win && !d.bad && recs.length === 1) { res.diff.push({ name: x.name, unit: d.unit, sets: d.sets, bare: d.bare, q: cut(x.quote, 120), seg: 0 }); return; }
      if (win || x.own) notes.push('말로 정리한 글의 ' + x.name + ' 숫자가 기록과 다를 수 있습니다. 카드의 무게·횟수를 확인해 주세요.');
    });

    // ---- 글 칸 ----
    var today = {};
    res.exercises.forEach(function (e) { today[U.norm(e.name)] = e.name; });
    Object.keys(manual).forEach(function (k) { today[k] = manual[k]; });
    // 글에 나온 이름이 오늘 운동의 다른 표기(더 긴 이름·줄인 이름)이면 그 운동으로 본다.
    // 더 긴 이름이 목록에 따로 있는 운동이면 다른 운동이다(불가리안 스플릿 스쿼트는 스쿼트가 아니다). 확인이 필요한 항목에 따로 올라간 이름도 그대로 둔다
    function todayFor(n) {
      var k = U.norm(n), ks = Object.keys(today), x = exExact(n), i;
      if (today[k] || alias[k]) return today[k] || alias[k];
      if (x && (today[x.k] || alias[x.k])) return today[x.k] || alias[x.k];
      if (x) for (i = 0, x = L.nameKey(x.n); i < ks.length; i++) if (ks[i] !== k && L.nameKey(today[ks[i]]) === x) return today[ks[i]];   // 카드는 글루트 브릿지, 글은 힙 브릿지
      x = exExact(n);
      if (res.suspects.some(function (s) { return U.norm(s.name) === k; })) return n;
      for (i = 0; i < ks.length; i++) if (k.length >= 2 && (ks[i].indexOf(k) >= 0 || (!x && k.indexOf(ks[i]) >= 0))) return today[ks[i]];
      return n;
    }
    // 오늘 한 운동의 이름에 든 더 짧은 이름이지만 다른 운동인가: "고블릿 스쿼트"를 한 날 "이제 그냥 스쿼트 하셔도 되겠어요. 다음 주에 해 볼게요"의 "스쿼트".
    // 오늘 한 것도 흔히 줄여 부르므로("런지 잘하셨어요. 다음 주에 할게요") 오늘 것은 꾸밈말까지 붙여 불렀고, 짧은 이름이 새로 하자는 앞말이나 다음 것을 이어 말하는 뒷말("스쿼트랑 런지로 갈게요")에 있을 때만 그렇게 본다
    var NEW_ASK = /[하가]셔도\s?[되될돼됩]|[해가]도\s?[되될돼됩]|수 있을|도전|이르|이른 것|안 해|해 본 적|[보하]고 싶(?!은 만큼)|배워 볼|가르쳐|도 해야|시작해야|들어가 볼|으?로 바[꿔꾸]|차례|다음 단계|준비 [되됐]|때가 [되됐]|(?:시간|자리)[이가] [없안부모애]|려고 했/, NEXT_ASK = /[할갈볼을]게|[할갈] 거|[할갈볼]까|[하가]겠|[하가]죠|가시죠|[봅합갑]시다|위주|메인|넘어가|배워|려고요/;
    // 다음에 할 것을 이제 말하겠다고 여는 말: "새로운 거 해 볼게요", "할 거 말씀드릴게요", "뭐 할 거냐면요". 그 뒤에 나온 이름은 다음 것이다
    var NEXT_OPEN = /새로|새\s?(?:운동|거|걸)|다른\s?(?:운동|거|걸)|뭐\s?(?:할|하)|이렇게|(?:할|하실)\s?(?:거|것|운동)(?:는|은|를|을)?(?:요|\s?(?:말씀|말해|얘기|이야기|알려|정해|미리|적어|보내))|계획/;
    function apart(nm, q) {
      var t0 = todayFor(nm.name), c = byName[U.norm(t0)], as = c ? (c.ai || {}).said || '' : t0, k = L.evNorm(nm.name), t = L.evNorm(t0), more = t.indexOf(k) >= 0 ? t.replace(k, '') : '';
      if (!more || more === '바벨' || L.evNorm(as).indexOf(more.slice(0, 2)) < 0) return false;
      function pick(x, re) { return x.split(as).join(' | ').split(/[.?!|]/).filter(function (y) { return re.test(y) && !numsOf(y).length && !/혼자|집에|다시|마무리|스트레칭|마지막|남았|세트|셋트|바퀴|[개번]\s?(?:만|더)|이 정도|이만큼|여기까지|더 하|계속/.test(y); }).join(' | '); }
      return L.callsEx(pick(near(q, 2), NEW_ASK) + ' | ' + (PARTS.some(function (g) { return saysPart(q, g.split('|')[0]); }) || NEXT_OPEN.test(q) ? pick(near(q), NEXT_ASK) : ''), nm.name);
    }
    function isToday(n) { var k = U.norm(todayFor(n)); return Object.keys(today).some(function (t) { return U.norm(today[t]) === k; }); }
    // about(어느 운동 이야기인지) 정리: 모델이 적은 운동·손 입력 운동·목록에 같은 이름이 있는 운동.
    // 그 밖의 이름은 글(t)이 그 이름을 그대로 말할 때만 남긴다 → 어느 카드에도 없는 운동이므로 그 줄은 회원에게 가지 않는다
    function aboutName(v, t) {
      var nm = nameOf(v); if (!nm) return '';
      var k = L.evNorm(nm.name), i;
      for (i = 0; i < known.length; i++) if (known[i].keys.indexOf(k) >= 0 || known[i].keys.indexOf(L.evNorm(cut(v, 40))) >= 0) return known[i].nm.name;
      for (i = 0; i < nm.keys.length; i++) if (manual[nm.keys[i]]) return manual[nm.keys[i]];
      return nm.x || (k.length >= 3 && !TOPIC.test(k) && !NOT_NAME.test(k) && L.evNorm(t).indexOf(k) >= 0) ? nm.name : '';
    }
    // 색인에서 찾은 이름들: 모델이 적은 운동·손 입력 운동·목록에 있는 운동. 겹치는 자리는 더 긴 이름 하나로만 읽는다
    // (불가리안 스플릿 스쿼트 안의 "스쿼트"는 스쿼트가 아니다). 길이가 같으면 이름이 부른 말(keys[2])보다 먼저다. cov 에는 읽은 자리를 더한다
    function spot(mi, cov) {
      var c = [], out = [];
      function put(k, n, rank) { spansOf(mi, k).forEach(function (x) { c.push({ s: x[0], e: x[1], n: n, r: rank }); }); }
      known.forEach(function (kn) { kn.keys.forEach(function (k, i) { put(k, kn.nm.name, i < 2 ? 0 : 2); }); });
      Object.keys(manual).forEach(function (k) { put(L.evNorm(manual[k]), manual[k], 0); });
      listMentions(mi, []).forEach(function (n) { put(L.evNorm(n), n, 1); });
      c.sort(function (x, y) { return (y.e - y.s) - (x.e - x.s) || x.r - y.r; });
      c = c.filter(function (x, i) {
        return !c.slice(0, i).some(function (y) { return y.on && x.s < y.e && y.s < x.e && !(x.s === y.s && x.e === y.e && x.r === y.r); }) && (x.on = true);
      }).sort(function (x, y) { return x.s - y.s; });
      c.forEach(function (x) { cov.push([x.s, x.e]); if (out.indexOf(x.n) < 0) out.push(x.n); });
      return out;
    }
    // 글에 나오는 운동 이름 모두: 위의 이름, 말버릇 표기(렛풀다운), 한 글자 틀린 이름. 같은 글을 운동마다 다시 물으므로 답을 기억해 둔다(운동이 늘면 버린다)
    var nmMemo, nmFor;
    function namesOf(t) {
      if (nmFor !== known.length) { nmMemo = Object.create(null); nmFor = known.length; }
      if (nmMemo[t]) return nmMemo[t].slice();
      var mi = mentionIdx(t), cov = [], out = spot(mi, cov), si = spokenIdx(mi, cov), sc = [];
      spot(si, sc).concat(looseMentions(si, sc)).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); });
      nmMemo[t] = out;
      return out.slice();
    }
    // 그 글이 스스로 부르는 운동이 있는가(줄여 부른 "벤치", "랫풀"도. 앉을 자리인 "벤치에"와 몸 푸는 스트레칭은 아니다).
    // 있으면 바로 앞말의 운동은 그 글이 말하는 운동이 아니다("플랭크 끝. 다음 주에는 벤치 할게요")
    function speaks(q) {
      return namesOf(q).some(function (n) { return n !== '스트레칭'; }) || stripSpk(q).split(/[^0-9A-Za-z가-힣]+/).some(function (w, i, ws) {
        return !/^벤치에/.test(w) && !BY_WAY.test(w) && !(OTHER.test(L.evNorm(w)) && BY_NEXT.test(ws[i + 1] || '')) && bares(w).concat(i ? bares(ws[i - 1] + w).filter(function (b) { return b.length > w.length; }) : []).some(function (b) { var k = L.evNorm(b); return isShort(k) || CALL_WORD.test(k) || OTHER.test(k); });
      });
    }
    // 모델이 운동 목록에 적은(또는 손으로 넣은) 운동, 또는 그 이름의 일부인가
    function isKnown(n) {
      var k = L.evNorm(n), s = L.evNorm(spokenKey(n));
      return isToday(n) || known.some(function (kn) { return kn.keys.concat(kn.nm.base ? [L.evNorm(kn.nm.base)] : []).some(function (x) { return x.length >= 2 && (x.indexOf(k) >= 0 || x.indexOf(s) >= 0 || k.indexOf(x) >= 0); }); });
    }
    // 모델이 운동으로 적지도 않았고 수업 글 어디에도 없는 운동 이름이 들어 있는가(지어낸 이야기)
    var allText = null;
    function foreign(t) {
      return namesOf(t).some(function (n) {
        if (isKnown(n)) return false;
        if (allText == null) allText = idx.segs.concat(idx.rest).map(function (x) { return x.n; }).join(' ');
        var k = L.evNorm(n), s = L.evNorm(spokenKey(n));
        return allText.indexOf(k) < 0 && allText.indexOf(s) < 0 && L.evNorm(spokenKey(allText)).indexOf(s) < 0;
      });
    }
    // 집에서·평소에 하라는 조언은 오늘 한 운동 이야기가 아니다. 근거 문장에 그 이름이 그대로 있으면 묶지 않는다("집에서 스쿼트는 하셔도 돼요")
    var LATER = /집에서|집에|평소|매일|하루|일주일|다음|나중|앞으로|혼자/;
    // "스쿼트를 20kg으로 12회씩 3세트 했습니다"처럼 운동 이름과 숫자뿐인 문장은 한 일이지 잘한 점이 아니다(운동 카드와 요약에 이미 있다). 다른 말이 하나라도 있으면 그대로 둔다
    var BARE_REC = /^(?:오늘은?|총|맨몸|무게|\d+|kg|킬로(?:그램)?|회|개|번|세트|셋트|초|분|한쪽|양쪽|각|한|두|세|네|다섯|여섯|열|씩|동안|으로|로|을|를|은|는|도|과|와)*(?:했습니다|하였습니다|하셨습니다|진행했습니다|수행했습니다|실시했습니다)$/;
    function bareRec(t, about) {
      var k = L.evNorm(t);
      namesOf(t).concat(typeof about === 'string' ? [about] : []).map(L.evNorm).filter(Boolean).sort(function (a, b) { return b.length - a.length; }).forEach(function (n) { k = k.split(n).join(''); });
      return BARE_REC.test(k);
    }
    function lines(v, max, kind) {
      var out = [];
      list(v).forEach(function (x) {
        if (out.length >= max || !isObj(x)) return;
        var t = cut(x.text, 200);
        if (!ok(t) || proof(x.quote).seg < 0) return;
        if (out.some(function (y) { return y.t === t; })) return;
        if (kind === 'hl' && bareRec(t, x.about)) return;
        if (kind === 'hw') {
          // 숙제는 오늘 하지 않은 운동일 수 있다. "오늘 한 ○○"인데 모델이 그 운동을 적지 않았으면 뺀다. nq = 운동 이름이 근거 문장에는 없음 → 그 운동을 아님으로 지우면 함께 뺀다
          var hn = namesOf(t);
          if (DONE_TODAY.test(t) && hn.some(function (n) { return !isKnown(n); })) return;
          out.push(hn.some(function (n) { return !calls(x.quote, nameOf(n), n); }) ? { t: t, nq: 1 } : { t: t });
          return;
        }
        // 글이 말하는 운동을 모두 묶는다(모델이 about 을 비워 두었거나 하나만 적었어도). 그 가운데 하나라도 확인되지 않으면 이 줄은 회원에게 가지 않는다
        var about = [], add = function (n) { if (n && !about.some(function (a) { return U.norm(a) === U.norm(n); })) about.push(n); };
        if (typeof x.about === 'string') { var ab = aboutName(x.about, t); if (ab) add(todayFor(ab)); }
        namesOf(t).forEach(function (n) {
          if (!isKnown(n) && (n === '스트레칭' || (n === '실내 사이클' && !/실내|사이클/.test(t)) || (kind === 'coach' && LATER.test(t) && calls(x.quote, nameOf(n), n)))) return;
          add(todayFor(n));
        });
        out.push({ t: t, about: about.length > 1 ? about.slice(0, 8) : about[0] || '' });
      });
      return out;
    }
    res.coach = lines(raw.coaching, 8, 'coach');
    res.hw = lines(raw.homework, 6, 'hw');
    res.hl = lines(raw.highlights, 6, 'hl');
    // 운동 칸의 피드백이 이 수업에 나오지 않은 운동을 말하면 그 줄을 뺀다
    [res.exercises, res.suspects, res.fbManual].forEach(function (l) {
      l.forEach(function (x) { var f = x.fb; if (f.w && foreign(f.w)) f.w = ''; if (f.f && foreign(f.f)) f.f = ''; f.c = f.c.filter(function (c) { return !foreign(c); }); });
    });
    res.fbManual = res.fbManual.filter(function (x) { return hasFb(x.fb); });
    // 다음에 하겠다고 말한 운동. 한 칸에 여럿 적은 답은 나누고, 설명은 그 설명이 이름을 부른 운동에만 붙인다(부른 이름이 없으면 모두에게).
    // 무게·횟수가 든 설명은 이름을 부른 운동이 하나일 때만 붙인다: 어느 운동의 것인지 알 수 없다
    var first = [], nexts = [], NONAME = '다음 수업을 말한 부분에 이름이 없어', HEALTHY = '건강정보 동의가 없어, 건강 이야기가 든 다음 수업 이야기는 넣지 않았습니다.', NO_NUM = '말한 부분에서 찾지 못한 숫자가 있어', NO_QUOTE = '말한 부분만으로는 확인하기 어려워', bare = [];   // bare: 넣지 않은 설명 { names, d, why }
    list(raw.next_said).forEach(function (x) {
      if (!isObj(x)) return;
      var pn = plainName(cut(x.name, 160), healthOk);
      if (!pn && hasHealth(cut(x.name, 160))) { first.push(HEALTHY); return; }
      var real = proofNext(x.quote);
      if (real < 1) { if (!real) bits(pn.split(/,(?![^(]*\))/), 160).forEach(function (t) { if (!LESSON.test(L.evNorm(t))) left.push({ name: nameOf(t).name, why: NO_QUOTE }); }); return; }
      var d = cut(x.detail, 200), part = partOnly(pn) && !saysPart(x.quote + ' ' + near(x.quote), pn);
      // 부위로 적었는데 근거 글은 그 부위가 아니라 설명에 적힌 운동이나 부위를 불렀다("하체 운동 | 런지와 레그 프레스로 진행합니다" ← "다음 주에는 런지랑 레그프레스로 갈게요"): 부른 것들로 읽는다
      if (part) {
        var called = namesOf(d).filter(function (n) { return n !== '스트레칭' && named(x.quote, nameOf(n), n); }).concat(PARTS.map(function (g) { return g.split('|').filter(function (w) { return saysPart(d, w + ' 운동') && L.evNorm(d).indexOf(w) >= 0; })[0]; }).filter(Boolean).map(function (w) { return w + ' 운동'; }).filter(function (n) { return saysPart(x.quote, n); }));
        if (called.length) pn = called.join(', ');
      }
      var gone = [], ps = pieces(pn, x.quote, gone), to = ps.length > 1 ? toWhom(d, ps) : ps;
      gone.forEach(function (t) { left.push({ name: nameOf(t).name, why: NONAME }); });
      var num = /\d/.test(d) || numsOf(d).length > 0, exs = ps.filter(function (t) { return exName(t) && !partOnly(t); });
      var own = num && ps.length > 1 && !to.length ? whose(d, x.quote, ps) : [];
      // 근거 글로 가릴 수 없는 무게·횟수는 부위의 것이 아니다: 칸에 운동이 하나면 그 운동의 것이다("가슴·삼두 운동 (벤치프레스)" + "40kg부터"). 다만 근거 글이 그 부위도 나란히 불렀으면 알 수 없다("벤치랑 어깨 할게요. 오 킬로로 가볍게요")
      if (own.length === 1) to = own; else if (num && !to.length && !own.length && exs.length === 1 && (partCell(pn) || !ps.some(function (t) { return partOnly(t) && saysPart(x.quote, t); }))) to = exs;
      if (to.length !== 1 && num) { to = []; bare.push({ names: ps, d: d, why: '어느 운동의 숫자인지 알 수 없어' }); } else if (!to.length) to = ps;
      // heard: 근거 글이 부위를 부르고("다음 주에는 하체 할게요") 괄호 안의 운동은 이어진 말이 불렀다. 다음에 하겠다고 말한 것이므로 오늘 카드가 아님이 되어도 남긴다(td 를 붙이지 않는다)
      var pc = partCell(pn), heard = !!pc && saysPart(x.quote, pc[1]);
      ps.forEach(function (t) { nexts.push({ name: t, detail: to.indexOf(t) >= 0 ? d : '', quote: x.quote, heard: heard }); });
    });
    nexts.forEach(function (x) {
      var nm = nameOf(x.name); if (!nm) return;
      // "다음 수업 | 인터벌로 땀을 냅니다", "화요일 수업 | 하체 위주로 합니다": 설명을 그대로 올려 계획을 짜는 AI 가 수업의 방향으로 쓰게 한다(ai.js 의 SYS_PLAN 1번). 약속 시간이나 상담 이야기는 말없이 뺀다
      var les = LESSON.test(L.evNorm(nm.name)), off = '';
      if (les && (notWorkout(x.detail) || APPOINT.test(nm.name)) && !speaks(x.detail) && !PARTS.some(function (g) { return saysPart(x.detail, g.split('|')[0]); })) return;
      if (partCell(cut(x.name, 160)) || String(x.name).indexOf(',') > 0) nm.name = cut(x.name, 160);   // 한 칸 그대로 올리는 "하체 운동 (운동, 운동, …)"과 "운동, 운동, …"은 가운데서 자르지 않는다
      if (!les) off = offNext(x.quote, nm, cut(x.name, 40));
      if (off) { left.push({ name: nm.name, why: off }); return; }
      // 근거 문장이 그 운동을(부위로 적었으면 그 부위를) 불러야 한다. "다음엔 여덟 개 두 번이 목표"처럼 이름이 빠진 말은 오늘 한 운동이거나 다른 근거로 이미 올라간 운동일 때만 받는다
      var td = !les && !named(x.quote, nm, cut(x.name, 40)), had = saidNext(nm.name), d = x.detail;
      if (les && namesOf(d).some(function (n) { return n !== '스트레칭' && !named(x.quote + ' ' + near(x.quote), nameOf(n), n); })) off = NONAME;   // 설명이 부른 운동을 근거 글이 부르지 않았다
      if (td && !had && (partCell(nm.name) || !isToday(nm.name) || apart(nm, x.quote))) {
        if (!named(near(x.quote, 1), nm, cut(x.name, 40)) || (speaks(x.quote) && !named(near(x.quote), nm, cut(x.name, 40)))) { left.push({ name: nm.name, why: NONAME }); return; }
        td = false;
      }
      // 말하지 않은 무게·횟수가 든 설명은 버린다(그 운동의 오늘 세트에 있는 숫자는 받는다: 확인할 제안이든 손으로 적은 기록이든)
      var q0 = stripSpk(x.quote), has = L.numsIn(q0), mins = minsIn(q0), tn = U.norm(todayFor(nm.name));
      if (new RegExp('시간?' + HALF).test(q0)) mins[30] = 1;   // "한 시간 반", "일곱 시 반"의 30분
      res.exercises.concat(list(ctx.record)).forEach(function (e) { if (isObj(e) && U.norm(e.name) === tn) list(e.sets).forEach(function (s, i, o) { has[o.length] = 1; }), list(e.sets).forEach(function (s) { ['w', 'r'].forEach(function (k) { var v = isObj(s) ? U.num(s[k]) : null; if (v) has[v] = 1; }); }); });
      // "육십 초"를 "1분"으로, "구십 초"를 "1분 30초"로, "한 시간"을 "60분"으로 적은 것은 말한 숫자다
      function time(v) { return has[v] || inMin(v, 'sec', function (n) { return has[n]; }, function (n) { return mins[n]; }); }
      if (numsOf(d.replace(/(\d+)\s?분(?:\s?(\d+)\s?초)?/g, function (w, m, c) { return time(m * 60 + (+c || 0)) ? '' : w; })).some(function (n) { return !has[n] && !(secsOf(d)[n] && time(n)); })) { bare.push({ names: [td && !had ? todayFor(nm.name) : nm.name], d: d, why: NO_NUM }); if (les) off = NO_NUM; d = ''; }
      if (les && !ok(x.detail)) { first.push(HEALTHY); return; }
      if (les && off) { first.push('다음 수업 이야기 “' + cut(x.detail, 60) + '”' + josa(cut(x.detail, 60), '은', '는') + ' ' + off + ' 넣지 않았습니다.'); return; }
      sayNext(td && !had ? todayFor(nm.name) : nm.name, ok(d) ? d : '', x.quote, nm.name, td && !x.heard);
    });
    // 운동은 올렸지만 넣지 않은 설명은 알린다(다른 근거로 온 설명에 그 숫자가 들어 있으면 알리지 않는다). 알림은 네 줄까지라 이것을 먼저 적는다: 조건이 빠진 것은 계획 칸을 봐서는 알 수 없다
    bare.forEach(function (x) {
      var up = x.names.map(function (t) { return saidNext(t) || saidNext(nameOf(t).name); }).filter(Boolean);
      if (up.length && ok(x.d) && up.some(function (y) { var h = L.numsIn(y.detail); return !y.detail || numsOf(x.d).some(function (n) { return !h[n]; }); })) first.push(up.map(function (y) { return y.name; }).join(', ') + '의 다음 수업 설명 “' + cut(x.d, 60) + '”' + josa(cut(x.d, 60), '은', '는') + ' ' + x.why + ' 넣지 않았습니다.');
    });
    // 넣지 않은 것은 흔적 없이 사라지지 않게 까닭마다 한 줄로 알린다. 다른 근거로 들어간 운동과 확인 항목에 "이름만 나온 운동"으로 보이는 것은 알리지 않는다.
    // 더 긴 이름으로 들어간 것도 같은 운동이면 알리지 않는다: 근거 글은 짧은 이름만 부르는데("런지") 모델이 길게 적은 것이다("덤벨 런지"). "스쿼트"와 "고블릿 스쿼트"를 따로 말했으면 다른 운동이라 알린다
    var out = {};
    left.forEach(function (x) {
      var k = U.norm(x.name), n = L.evNorm(x.name), l = out[x.why] = out[x.why] || [];
      function same(y) { var u = U.norm(y.name); return u === k || via[u].some(function (v) { return v.n === k || (u.indexOf(k) >= 0 && v.q.indexOf(n) >= 0 && !hasWhole(v.q, L.evNorm(y.name))); }); }
      function shown(y) { return y.why === ONLY && [y.name].concat(y.name.split(',')).some(function (t) { var o = nameOf(t); return !!o && U.norm(o.name) === k; }); }   // 확인 항목은 한 칸에 적은 이름("레그 컬, 힙 쓰러스트") 그대로 보인다
      if (x.name.indexOf(',') > 0 && !partCell(x.name) && x.name.split(',').every(function (t) { var o = nameOf(t); return !o || !!saidNext(o.name); })) return;   // 한 칸에 적은 이름이 저마다 다른 근거로 들어갔다
      if (res.said.some(same) || (x.why === VAGUE && res.suspects.some(shown))) return;
      if (l.every(function (y) { return U.norm(y) !== k; })) l.push(cut(x.name, 40));
    });
    Object.keys(out).forEach(function (w) { var l = out[w], t = cut(l.slice(0, 4).join(', '), 120) + (l.length > 4 ? ' 외 ' + (l.length - 4) + '개' : ''); if (l.length) notes.push('다음 수업 운동으로 적힌 ‘' + t + '’' + josa(t, '은', '는') + ' ' + w + ' 넣지 않았습니다.'); });

    var cd = isObj(raw.condition) ? raw.condition : { text: raw.condition, quote: '' };
    var ct = cut(cd.text, 200), cq = cut(cd.quote, 300);
    if (ct && ok(ct) && (cq ? proof(cq).seg >= 0 : COND_PLAIN.test(ct)) && !foreign(ct)) res.cond = ct;

    // 요약: 모델이 쓴 글이라 문장마다 근거 문장이 없다. 그래서 문장에 나오는 운동 이름을 코드로 찾아 about 에 묶어 두고,
    // 그 운동이 오늘 확인된 운동일 때만 회원에게 보이게 한다(L.composeAi). 모델이 about 을 비워 두어도, 운동 목록에 적지 않은 운동이어도 묶는다.
    // (다음에 할 운동과 숙제는 요약에 적지 않는다. 숙제는 숙제 칸으로 회원에게 가고, 다음 수업 계획은 앱 안에서 트레이너만 본다.)
    var sumIn = typeof raw.summary === 'string' ? [{ text: raw.summary, about: [] }] : list(raw.summary);
    sumIn.forEach(function (x) {
      if (res.sum.length >= 10) return;
      if (typeof x === 'string') x = { text: x, about: [] };
      if (!isObj(x)) return;
      var t = cut(x.text, 200); if (!ok(t)) return;
      var about = [], add = function (n) { if (n && !about.some(function (a) { return U.norm(a) === U.norm(n); })) about.push(n); };
      list(x.about).forEach(function (a) { var n = typeof a === 'string' ? aboutName(a, t) : ''; if (n) add(todayFor(n)); });
      namesOf(t).forEach(function (n) { add(todayFor(n)); });
      res.sum.push({ t: t, about: about.slice(0, 8) });
    });

    res.tnote = cut(raw.trainer_note, 400);
    res.uncertain = first.concat(notes).filter(function (x, i, o) { return o.indexOf(x) === i; }).slice(0, 4).concat(list(raw.uncertain)).map(function (x) { return cut(x, 200); }).filter(Boolean).slice(0, 8);
    // 건강정보 동의가 없으면 확인이 필요한 항목의 피드백에서도 건강 내용은 이미 빠져 있다(fbOf). 근거 문장(q)은 트레이너만 본다.

    // ---- 받아쓴 글 상태 ----
    var q = raw.transcript_quality;
    res.quality = q === 'good' || q === 'partial' || q === 'unusable' ? q : 'partial';
    res.why = cut(raw.quality_note, 200);
    var rich = idx.segs.filter(function (x) { return x.n.length >= 20; }).length;
    var hasRecap = typeof ctx.recap === 'string' && L.evNorm(ctx.recap).length >= 2;
    if (!rich && !hasRecap) { res.quality = 'unusable'; if (!res.why) res.why = '받아쓴 글이 거의 없습니다.'; }
    return res;
  };

  // "오늘 한 랫풀다운을 집에서도"처럼 숙제가 오늘 한 운동이라고 말하는 표현
  var DONE_TODAY = /오늘(?:은|도)?\s*(?:수업(?:에서|때)?\s*)?(?:한|하신|했던|하셨던|배운|배우신)(?![가-힣])/;

  // ---------- 글이 말하는 숫자 ↔ 운동 카드 ----------
  // 회원이 읽는 글이 운동 칸과 다른 무게·횟수·시간·세트 수를 말하지 않게, 문장마다 어느 운동의 어떤 숫자인지 읽어 카드와 견준다. 숫자는 25kg 도 이십오 킬로도, 12회도 열두 번씩도 읽는다.
  // 오늘 세트의 숫자가 아닌 것은 견주지 않는다: 늘거나 준 양(5kg 올렸습니다), 세트의 일부(마지막 3회·첫 두 세트·한 세트 더·세트 사이), 지난 기록, 앞으로의 계획.
  var NUM_ALIAS = [['트라이셉푸쉬다운', '트라이셉스푸쉬다운', '삼두푸쉬다운', '케이블푸쉬다운', '푸쉬다운'], ['랫풀다운', '렛풀다운', '랫플다운', '렛플다운'], ['사이드래터럴레이즈', '사레레', '사래래'], ['루마니안데드리프트', 'rdl', '알디엘'],
    ['시티드로우', '롱풀로우', '롱풀'], ['실내사이클', '사이클', '자전거'], ['러닝머신', '런닝머신', '트레드밀'], ['덤벨컬', '암컬', '이두컬', '바이셉컬'], ['싯업', '윗몸일으키기'], ['풀업', '턱걸이'], ['푸쉬업', '팔굽혀펴기'],
    ['푸쉬', '푸시', '푸싱'], ['래터럴', '레터럴'], ['벤치', '밴치'], ['쓰러스트', '스러스트', '트러스트'], ['스쿼트', '스쿼드', '스퀏'], ['익스텐션', '익스텐숀']];
  function nameKeys(n) {
    var l = [L.evNorm(n), L.evNorm(spokenKey(n))].filter(function (k, i, a) { return k.length >= 2 && a.indexOf(k) === i; });
    NUM_ALIAS.forEach(function (g) {
      l.slice().forEach(function (k) {
        for (var i = 0; i < g.length; i++) if (k.indexOf(g[i]) >= 0) { g.forEach(function (x) { var y = k.split(g[i]).join(x); if (l.indexOf(y) < 0 && l.length < 60) l.push(y); }); break; }
      });
    });
    return l.filter(function (k) { return k.length >= 2 && !NOT_NAME.test(k); });
  }
  var _numList = null, _numListOf = null, _numKeys = {};
  function keysOf(n) { return _numKeys[n] || (_numKeys[n] = nameKeys(n)); }
  function listKeys() {
    var x = L.exList();
    if (_numListOf !== x) { _numListOf = x; _numList = {}; x.forEach(function (o) { nameKeys(o.n).forEach(function (k) { (_numList[k[0]] = _numList[k[0]] || []).push({ k: k, c: [] }); }); }); }
    return _numList;
  }
  var N_NAT = '(?:열|스물|스무|서른|마흔|쉰|예순)(?:\\s?(?:하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|여덜|아홉))?|한|두|세|석|네|넉|다섯|여섯|일곱|여덟|여덜|아홉', N_SINO = '[일이삼사오육륙칠팔구십백]+(?:\\s?점\\s?[일이삼사오육칠팔구])?', N_DIG = '\\d+(?:\\.\\d+)?(?:\\s*[~∼〜–-]\\s*\\d+(?:\\.\\d+)?)?';
  var N_UNIT = '(kg|㎏|킬로그램|킬로(?!칼로리|미터)|키로(?!미터)|세트|셋트|회(?!차|원|전|복|의)|개(?!월|인|선)|번(?!째|갈|호|거)|분(?!들|위|께)|초(?!반|기|보))';
  function numOf(w) {
    var m;
    if (/^\d/.test(w)) { m = w.split(/\s*[~∼〜–-]\s*/).map(Number); return { lo: Math.min(m[0], m.length > 1 ? m[1] : m[0]), hi: Math.max(m[0], m.length > 1 ? m[1] : m[0]) }; }
    var v = -1; w = w.replace(/\s/g, '').replace('석', '세').replace('넉', '네');
    if ((m = /^(열|스물|스무|서른|마흔|쉰|예순)(.*)$/.exec(w))) v = TENS[m[1]] + (m[2] ? ONES[m[2]] || 0 : 0);
    else if (ONES[w]) v = ONES[w];
    else { m = w.split('점'); v = sinoNum(m[0]); if (v >= 0 && m[1]) v += SINO[m[1]] / 10; }
    return { lo: v, hi: v };
  }
  // s 의 운동 카드로 견주는 함수를 만든다. off(글, 어느 운동 이야기인지 아는 이름들, {prev: 앞 문장이 말한 운동(이어지는 글일 때), today: 오늘 것이라고 밝힌 숫자만}) → 카드와 다른 숫자를 말하면 true
  function numChecker(s) {
    var cards = [], by = {};
    list(s && s.entries).forEach(function (e) {
      var k = e && e.name ? U.norm(e.name) : ''; if (!k || !(e.need || L.performed(e))) return;
      var c = by[k]; if (!c) { c = by[k] = { n: e.name, unit: e.unit || 'rep', sets: [], none: {}, all: 0 }; cards.push(c); }
      var f = L.filledSets(e), d = e.need ? f : f.filter(function (x) { return x.done; }), mul = c.unit === 'min' ? 60 : 1;
      c.all += f.length;
      d.forEach(function (x) { var w = U.num(x.w), r = U.num(x.r); c.sets.push({ w: w, r: r == null ? null : r * mul }); });
      if (isObj(e.cut)) { if (e.cut.w) c.none.w = 1; if (e.cut.r) c.none.r = 1; }   // 트레이너가 지운 숫자(app.js 의 setVal)
    });
    cards.forEach(function (c) { c.hw = c.sets.some(function (x) { return x.w != null; }) || !!(c.none.w && c.sets.length); c.hr = c.sets.some(function (x) { return x.r != null; }) || !!(c.none.r && c.sets.length); });
    var keys = [];
    function addKey(k, c) { var o = null; keys.forEach(function (x) { if (x.k === k) o = x; }); if (!o) keys.push(o = { k: k, c: [] }); if (o.c.indexOf(c) < 0) o.c.push(c); }
    cards.forEach(function (c) { keysOf(c.n).forEach(function (k) { addKey(k, c); }); });
    var own = keys.map(function (x) { return x.k; });
    cards.forEach(function (c) {   // 바벨 스쿼트 카드를 글은 "스쿼트"라고, 스쿼트 카드를 글은 "바벨 스쿼트"라고 부를 수 있다. 그 이름의 카드가 따로 있으면 그 카드 이야기다
      var x = nameOf(c.n), l = x && x.base ? keysOf(x.base) : [];
      keysOf(c.n).forEach(function (k) { ['바벨', '덤벨', '스미스', '스미스머신', '머신', '케이블', '맨몸', '케틀벨'].forEach(function (p) { l = l.concat(p + k); }); });
      l.forEach(function (k) { if (own.indexOf(k) < 0) addKey(k, c); });
    });
    // 글에서 운동 이름을 찾아 한 글자 표시로 바꾼다. 가장 긴 이름으로 읽는다. 카드에 없는 운동도 찾아야 그 숫자를 다른 운동의 것으로 읽지 않는다
    function mark(t) {
      var P = '', at = [], i, all = listKeys(), out = '', names = [], end = 0;
      for (i = 0; i < t.length; i++) if (/[0-9a-z\uac00-\ud7a3]/.test(t[i])) { P += t[i]; at.push(i); }
      for (i = 0; i < P.length;) {
        var b = null, ks = keys.concat(all[P[i]] || []);
        for (var j = 0; j < ks.length; j++) if ((!b || ks[j].k.length > b.k.length) && P.substr(i, ks[j].k.length) === ks[j].k) b = ks[j];
        if (!b) { i++; continue; }
        out += t.slice(end, at[i]) + '\u0001'; end = at[i + b.k.length - 1] + 1; names.push({ i: out.length - 1, c: b.c }); i += b.k.length;
      }
      return { t: out + t.slice(end), names: names };
    }
    function tokens(t, today) {
      var re = new RegExp('(?:(^|[^0-9.])(' + N_DIG + ')|(^|[^가-힣0-9])(' + N_NAT + '|' + N_SINO + '))\\s?' + N_UNIT + '(\\s?반(?=으로|을|씩|[^가-힣]|$))?', 'g'), m, out = [];
      while ((m = re.exec(t))) {
        re.lastIndex = Math.max(m.index + 1, re.lastIndex - 1);
        var w = m[2] || m[4], u = m[5], v = numOf(w), x = { i: m.index + (m[2] ? m[1] : m[3]).length, end: m.index + m[0].length, lo: v.lo, hi: v.hi, dig: !!m[2] }, pre = t.slice(0, x.i), post = t.slice(x.end), nat = new RegExp('^(?:' + N_NAT + ')$').test(w), one = !x.dig && !nat && w.length === 1;
        if (!(v.lo > 0)) continue;
        x.each = /^\s?씩/.test(post);
        if (/^(kg|㎏|킬로|키로)/.test(u)) { x.k = 'w'; if (m[6]) { x.lo += 0.5; x.hi += 0.5; } if (nat) continue; }
        else if (/^[세셋]트/.test(u)) { x.k = 'c'; if (one && /[일이]/.test(w)) continue; }
        else if (u === '분' || u === '초') {
          x.k = 't'; if (nat) continue; if (u === '분') { x.lo *= 60; x.hi *= 60; }
          var s2 = out[out.length - 1]; if (u === '초' && s2 && s2.min && /^\s*$/.test(t.slice(s2.end, x.i))) { s2.lo += x.lo; s2.hi += x.hi; s2.end = x.end; s2.min = 0; continue; }
          x.min = u === '분';
        } else {
          x.k = 'r'; if (u !== '회' && one) continue;
          if (u !== '회' && x.hi < 5 && !x.each) { if (u === '번' && x.hi > 1 && /^\s?(?:하|했|진행|버티|버텼|반복|수행)/.test(post)) x.k = 'c'; else continue; }   // "플랭크를 세 번 하셨습니다"는 세트 수, "두 번 쉬었습니다"·"밴드 두 개"는 아니다
          if (x.hi === 1 && u !== '회') continue;
        }
        if (skip(x, pre, post, today)) continue;
        out.push(x);
      }
      // "1세트 20kg, 2세트 25kg"의 1·2 는 몇 번째 세트인지다
      var cs = out.filter(function (x) { return x.k === 'c'; });
      if (cs.length > 1 && cs.every(function (x, n) { return x.dig && x.lo === n + 1; })) cs.forEach(function (x) { x.part = 1; });
      return out;
    }
    function since(pre, re, end) { var m, at = -1, r = new RegExp(re.source, 'g'); while ((m = r.exec(pre))) at = m.index + m[0].length; return at >= 0 && !end.test(pre.slice(at)); }
    function skip(x, pre, post, today) {
      if (today && !/오늘|이번\s?수업/.test(pre)) return true;
      if (/^\s*(?:을|를|이|가|만|정도|씩)?\s*(?:보다|더|올|늘|높|증|추가|줄|낮|내려|내렸|많|적게|차이|감량|이상|이하|미만|넘|남기|남겨|남았)/.test(post) || /^\s*(?:정도|만|씩)?\s*(?:가벼|무거)/.test(post)) return true;
      if (/^\s*(?:으로|로|을|를|씩)?\s*(?:이었던|였던|이던|하던|하시던|했던|하셨던)/.test(post)) return true;
      if (/(?:^|[^가-힣])(?:매일|매주|주|하루(?:에)?|일주일(?:에)?|한\s?달(?:에)?)\s*$/.test(pre) || since(pre, /매일|하루에|일주일에|집에서(?:도|는)?|숙제/, /오늘|이번/)) return true;
      if (since(pre, /지난\s?(?:번|주|달|수업|시간|회)|저번|이전|예전|작년|어제|처음(?!\s?(?:한|두|세|네|\d|으로))(?!\s?세트)/, /오늘|이번|지금|현재|에서|보다|같|처럼|만큼|대비|지만|는데|다가|으나/)) return true;
      var near = post.split(/\u0001|다음\s?(?:번|시간|수업|에|엔|주)|앞으로/)[0], past = near.search(/했|셨|었|았|였|졌|됐|냈|봤/), fut = near.search(/겠|예정|계획|목표|도전|기로|시다(?!가)|려고|(?:올|늘|높|줄|낮)[가-힣]*\s?(?:[가-힣]+\s?)?(?:세요|십시오|면)/);
      if (fut >= 0 && (past < 0 || fut <= past)) return true;
      if (past < 0 && since(pre, /다음\s?(?:번|시간|수업|주|달|부터|에는|엔|에)|앞으로|목표|나중에|언젠가/, /오늘|이번/)) return true;
      if (/(?:쉬는\s?시간|휴식|세트\s?사이|세트\s?간)\S*\s*$/.test(pre)) return true;
      if (x.k !== 'w' && x.k !== 'c' && /^\s?(?:째|부터|까지[는만]|쯤|중|에서|이후|만에|지점|[이가]\s?(?:지나|넘|되))/.test(post)) return true;   // "8회부터 무릎이 모였습니다": 한 세트 안의 어느 때
      if (x.k === 't') return /^\s?(?:간|동안|만|씩)?\s?(?:멈|정지|쉬|휴식)/.test(post) || /(?:마지막|첫|처음|남은|초반|후반)\s*$/.test(pre);
      if (x.k === 'w') {
        if (/(?:체중|몸무게|체지방|근육량|골격근)[^\u0001]{0,14}$/.test(pre)) return true;
        if (/(?:총|합계|누적|전체|볼륨)\S*\s*$/.test(pre)) { x.sum = 1; return false; }
        if (/^\s?에서/.test(post) && /\d\s?(?:kg|킬로|키로)|킬로|키로|시작|출발|올|늘|높|바꿔|바꾸|줄|낮/.test(post.slice(2))) return true;
        if (/^\s?(?:에서|부터|까지|으로\s?시작|로\s?시작)/.test(post)) x.soft = 1;
        if (/(?:한쪽|양쪽|한\s?손|양손|한\s?팔|한\s?다리)(?:에|은|으로)?\s?(?:각각)?\s*$/.test(pre)) x.side = 1;
        return false;
      }
      if (x.k === 'r') {
        if (/(?:마지막|남은|처음|첫|초반|후반|앞|뒤)\s*$/.test(pre)) return true;
        if (/(?:총|합계|누적|모두|전체|합쳐|합해)\s*$/.test(pre)) { x.sum = 1; return false; }
        return false;
      }
      // 세트 수
      if (/^\s?(?:째|사이|간|마다|당|만에|후|뒤|전(?!부)|부터|이상|이하|쉬|연속)/.test(post) || /^\s?(?:를|을|만|는|은)?\s?(?:더|추가)/.test(post) || /^에(?!서)/.test(post)) return true;
      if (x.dig && /^\s?(?:에서|중|때)/.test(post)) return true;   // "3세트에서"는 세 번째 세트일 수 있다
      if (/(?:^|[^가-힣])(?:첫|처음|마지막|앞|뒤|앞쪽|뒤쪽|나머지|남은|이후|그중|중간|초반|후반|매|각|또|다시)\s*$/.test(pre)) x.part = 1;
      else if (/(?:총|합계|모두|전체|전부|합쳐|합해)\s*$/.test(pre)) x.sum = 1;
      else if (/^\s?(?:중|내내|모두)/.test(post)) x.sum = x.all = 1;
      if (/^\s?(?:는|은)(?![가-힣])/.test(post)) x.next = 1;
      return false;
    }
    function hit(v, x) { return v != null && v >= x.lo - 0.001 && v <= x.hi + 0.001; }
    function wHit(st, x) { return hit(st.w, x) || (x.side && st.w != null && (hit(st.w / 2, x) || hit(st.w * 2, x))); }
    function fits(c, st, ld) { return (!ld.w.length || st.w == null || ld.w.some(function (x) { return wHit(st, x); })) && (!ld.r.length || st.r == null || ld.r.some(function (x) { return hit(st.r, x); })); }
    function count(c, lds) { return c.sets.filter(function (st) { return lds.some(function (l) { return fits(c, st, l); }); }).length; }
    // 한 운동에 대해 말한 숫자들(글의 차례대로)이 그 카드와 다른가
    function wrong(c, tk, solo) {
      if (!c.all) return false;   // 숫자가 하나도 없는 카드: 견줄 것이 없다
      if (!c.sets.length) return tk.some(function (x) { return !x.part; });
      var timed = c.unit !== 'rep', lds = [{ w: [], r: [] }], seq = [], part = tk.some(function (x) { return x.part; });
      for (var i = 0; i < tk.length; i++) {
        var x = tk[i], cur = lds[lds.length - 1];
        if (x.k === 'c') { seq.push({ c: x, at: lds.length - 1 }); lds.push({ w: [], r: [] }); continue; }
        if ((x.k === 'w' && !c.hw) || (x.k !== 'w' && (!c.hr || (x.k === 't') !== timed))) continue;
        if (x.sum && solo) {
          var tot = 0; c.sets.forEach(function (st) { tot += x.k === 'w' ? (st.w || 0) * (st.r || 0) : st.r || 0; });
          if (hit(tot, x)) continue;
          if (x.k === 'r' && !x.each) return true;
        } else if (x.sum) continue;
        if (!c.sets.some(function (st) { return x.k === 'w' ? wHit(st, x) : hit(st.r, x); })) return true;
        if (x.soft) continue;
        if (x.k === 'w' && cur.r.length) lds.push(cur = { w: [], r: [] });
        (x.k === 'w' ? cur.w : cur.r).push(x); if (x.each) cur.each = 1;
      }
      var full = function (l) { return l.w.length || l.r.length; };
      // 무게와 횟수를 함께 말했으면 그런 세트가 있어야 한다. "12회씩"이라고만 하면 (그 무게의) 모든 세트가 그래야 한다
      for (var n = 0; n < lds.length; n++) {
        var l = lds[n]; if (!full(l)) continue;
        if (l.w.length && l.r.length && !l.r.every(function (r) { return count(c, [{ w: l.w, r: [r] }]); })) return true;
        if (l.each && !part && !seq.length && !c.sets.every(function (st) { return !fits(c, st, { w: l.w, r: [] }) || fits(c, st, l); })) return true;
      }
      return seq.some(function (q, m) {
        var a = q.c, from = m ? seq[m - 1].at + 1 : 0, prev = lds.slice(from, q.at + 1).filter(full), nx = lds.slice(q.at + 1, m + 1 < seq.length ? seq[m + 1].at + 1 : lds.length).filter(full);
        if (a.part) return a.lo > c.sets.length || !!(a.next && nx.length && count(c, [nx[0]]) < a.lo);
        var ok = function (v) { return v >= a.lo && v <= a.hi; };
        if (a.sum || !(prev.length || nx.length)) return !ok(c.sets.length) || !!(a.all && nx.length && !ok(count(c, [nx[0]])));
        if (a.next || !prev.length) return !(nx.length ? ok(count(c, [nx[0]])) || ok(count(c, nx)) : ok(c.sets.length)) && !(a.next && a.dig && a.lo <= c.sets.length && !nx.length);
        return !(ok(count(c, [prev[prev.length - 1]])) || ok(count(c, prev)));
      });
    }
    function off(text, about, o) {
      o = o || {};
      var t = String(text || ''); try { t = t.normalize('NFC'); } catch (e) { }
      t = t.toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
      var ab = list(about).map(function (n) { return by[U.norm(n)]; }).filter(Boolean), m = mark(t), was;
      t = m.t;
      do { was = t; t = t.replace(/(\d+(?:\.\d+)?)(\s*(?:,|·|\/)\s*)(?=\d+(?:\.\d+)?\s*(회|개|번|kg|킬로|키로|초))/g, '$1$3$2'); } while (t !== was);   // "12, 10, 8회" → 12회, 10회, 8회
      if (t !== m.t) { var z = 0; m.names.forEach(function (x) { x.i = z = t.indexOf('\u0001', z); z++; }); }
      var names = m.names.filter(function (x) { return !/^\s?(?:보다|처럼|만큼|대신|(?:하기\s?)?(?:전|후|뒤)(?:에|에는|로)?\s)/.test(t.slice(x.i + 1)); });
      // 어느 운동 이야기인지: 앞서 나온 가장 가까운 이름. 이어 적은 이름들("스쿼트와 런지를 12회씩")은 함께
      if (ab.length === 1 && !names.some(function (x) { return x.c.length && x.c.indexOf(ab[0]) < 0; })) names.forEach(function (x) { x.c = ab; });
      else if (ab.length) { var left = ab.filter(function (c) { return !names.some(function (x) { return x.c.indexOf(c) >= 0; }); }); if (left.length) names.forEach(function (x) { if (!x.c.length) x.c = left; }); }
      var said = names.filter(function (x) { return x.c.length === 1; }).map(function (x) { return x.c[0]; });
      if (o.out) o.out.prev = names.length ? (said.length ? said[said.length - 1] : null) : ab.length === 1 ? ab[0] : o.prev || null;
      if (!cards.length) return false;
      var tk = tokens(t, o.today), segs = [];
      if (!tk.length && !/맨몸|무게\s?없이/.test(t)) return false;
      if (!names.length) {
        var one = ab.length ? ab : o.prev ? [o.prev] : cards.length === 1 && tk.some(function (x) { return x.k === 'w' || x.k === 'c'; }) ? cards : [];
        if (!one.length) return false;
        segs.push({ g: [{ c: one }], tk: tk, a: 0, b: t.length });
      } else {
        names.forEach(function (x, n) {
          var p = segs[segs.length - 1], gap = p ? t.slice(p.last + 1, x.i) : '';
          if (p && /^(?:\s|,|·|\/|와|과|랑|이랑|하고|및|그리고)*$/.test(gap)) { p.g.push(x); p.last = x.i; } else segs.push({ g: [x], last: x.i, a: x.i, tk: [] });
        });
        segs.forEach(function (g, n) { g.b = n + 1 < segs.length ? segs[n + 1].a : t.length; });
        var early = tk.some(function (x) { return x.i < segs[0].a; });
        if (early && segs.length > 1) segs = [{ g: [{ c: [].concat.apply([], names.map(function (x) { return x.c; })), any: 1 }], tk: tk, a: 0, b: t.length }];   // "20kg로 스쿼트를, 10kg로 런지를": 숫자가 이름보다 앞서면 어느 것인지 알 수 없다
        else tk.forEach(function (x) { var g = segs[0]; segs.forEach(function (y) { if (y.a < x.i) g = y; }); g.tk.push(x); });
        if (segs.length === 1) segs[0].a = 0;
      }
      return segs.some(function (g) {
        var body = t.slice(g.a, g.b), bare = /(?:맨몸|무게\s?없이)(?!\s?(?:으로\s?(?:시작|자세|연습|먼저)|\u0001))/.test(body) && !g.tk.some(function (x) { return x.k === 'w'; }) && !(o.today && !/오늘/.test(body)) && !since(body.slice(0, body.search(/맨몸|무게\s?없이/)), /지난|저번|이전|처음|다음\s?(?:번|시간|수업|에는)|집에서|매일/, /오늘|이번|보다/);
        function bad(c, solo) { return (g.tk.length && wrong(c, g.tk, solo)) || (bare && c.sets.length > 0 && c.sets.every(function (st) { return st.w > 0; })); }
        var kinds = {}; g.tk.forEach(function (x) { kinds[x.k + ':' + x.lo] = 1; });
        var ks = Object.keys(kinds), multi = ks.filter(function (k) { return k[0] === 'w'; }).length > 1 || ks.filter(function (k) { return k[0] === 'c'; }).length > 1 || ks.filter(function (k) { return k[0] === 'r'; }).length > 1;
        var l = g.g.filter(function (x) { return x.c.length; }); if (!l.length) return false;
        if (l.length === 1 || !multi) return l.some(function (x) { return x.c.every(function (c) { return x.any ? loose(c, x.c, g.tk) : bad(c, l.length === 1 && x.c.length === 1); }); });
        var all = [].concat.apply([], l.map(function (x) { return x.c; })); return all.every(function (c) { return loose(c, all, g.tk); });
      });
    }
    // 어느 운동의 숫자인지 알 수 없을 때: 그 운동들 가운데 어디에도 없는 숫자만 다르다고 본다
    function loose(c, all, tk) {
      return tk.some(function (x) {
        if (x.part || x.sum || all.some(function (y) { return !y.sets.length || (x.k === 'w' ? !y.hw : x.k !== 'c' && !y.hr); })) return false;
        return !all.some(function (y) { return x.k === 'c' ? x.lo <= y.sets.length : y.sets.some(function (st) { return x.k === 'w' ? wHit(st, x) : hit(st.r, x); }); });
      });
    }
    return off;
  }
  // 글(여러 문장·여러 줄)에서 카드와 다른 숫자를 말하는 문장만 뺀다. 뺄 것이 없으면 받은 글 그대로
  // box.prev = 앞 문장이 말한 운동(요약처럼 이어지는 글). 줄이 바뀌면 이어지지 않는다
  function siftNums(off, text, about, o) {
    o = o || {}; var cut = false, box = o.box || { prev: null };
    var out = String(text).split('\n').map(function (line, n) {
      if (n) box.prev = null;
      var l = line.replace(/([.!?。])\s+/g, '$1\n').split('\n'), keep = l.filter(function (x) { return !off(x, about, { prev: box.prev, today: o.today, out: box }); });
      if (keep.length === l.length) return line;
      cut = true; return keep.length ? keep.join(' ') : null;
    });
    return cut ? out.filter(function (x) { return x != null; }).join('\n').trim() : text;
  }
  // t 가 원래 글들(l) 가운데 하나에서 문장을 빼고 남은 것인가
  function partOf(t, l) { return l.some(function (o) { return String(t).replace(/([.!?。])\s+/g, '$1\n').split('\n').every(function (x) { return o.indexOf(x) >= 0; }); }); }
  // 글이 카드와 다른 숫자를 말하는가(트레이너가 직접 쓴 글을 알려 줄 때 쓴다). name = 그 글이 어느 운동 칸에 있는지
  L.numOff = function (s, text, name, today) { var t = String(text || ''); return !!t && siftNums(numChecker(s), t, name ? [name] : [], { today: today }) !== t; };
  // 1.7 이 정리한 일지(ai2 없음): 글에서 카드와 다른 숫자를 말하는 문장을 뺀다. 직접 고친 칸은 둔다.
  // 숫자를 되돌리면 문장도 돌아오도록 빼기 전 글을 s.old17 에 둔다. 그 사이에 글이 달라졌으면(직접 고침·운동 삭제·이름 바꿈) 지금 글을 원래 글로 본다.
  function oldNums(s) {
    if (s.imp || s.status === 'live' || !list(s.entries).length) return s;
    var off = numChecker(s), ed = isObj(s.edited) ? s.edited : {}, was = isObj(s.old17) ? s.old17 : {}, now = {}, here = [], gone = [];
    list(s.entries).forEach(function (e) { if (e && e.name) here = here.concat(keysOf(e.name)); });
    Object.keys(isObj(s.gone) ? s.gone : {}).concat(isObj(s.aiNo) ? Object.keys(s.aiNo) : []).forEach(function (n) { gone = gone.concat(keysOf(n)); });
    gone = gone.filter(function (k) { return here.indexOf(k) < 0; }); here.sort(function (a, b) { return b.length - a.length; });
    // 그 사이에 뺀 운동의 문장이 되살아나지 않게
    function live(t) { var k = L.evNorm(t); here.forEach(function (n) { k = k.split(n).join(' '); }); return !gone.some(function (n) { return k.indexOf(n) >= 0; }); }
    function sift(key, cur, about, today, rule) {
      var w = was[key], from = isObj(w) && typeof w.from === 'string' && (w.out === cur || rule) ? w.from : cur;
      if (from !== cur) from = from.split('\n').map(function (l) { return l.replace(/([.!?])\s+/g, '$1\n').split('\n').filter(live).join(' '); }).filter(Boolean).join('\n');
      var out = siftNums(off, from, about, { today: today });
      if (out !== from) now[key] = { from: from, out: out };
      return out;
    }
    ['summary', 'coaching', 'high', 'cond', 'homework'].forEach(function (f) {
      if (ed[f] || !(s[f] || was[f])) return;
      s[f] = sift(f, String(s[f] || ''), [], f === 'homework', f === 'summary' && !!s.sumRule && s.summary === s.sumRule);
    });
    // 1.7 의 AI가 쓴 운동 메모(직접 쓴 메모와 구분할 수 있는 것만)
    list(s.entries).forEach(function (e) {
      if (!e || !e.id || e.src !== 'ai') return;
      var key = 'n:' + e.id, n = String(e.note || ''), w = was[key]; if (!n && !w) return;
      if (e.touched && !(isObj(e.ai) && e.ai.note === n) && e.aiNote !== n && !(isObj(w) && w.out === n)) return;
      e.note = sift(key, n, [e.name], false, false);
    });
    if (Object.keys(now).length) s.old17 = now; else delete s.old17;
    return s;
  }

  // ---------- 회원에게 보이는 글 조립 ----------
  // s.ai2(관문을 통과한 AI 결과)에서, 트레이너가 손대지 않은 칸만 다시 만든다.
  // 어떤 운동을 말하는 줄은 그 운동이 "한 운동"이거나 아직 확인 대기 중일 때만 넣는다 → 아님으로 지운 운동 이야기는 함께 사라진다.
  // 운동 카드의 숫자·완료 표시·세트 수를 고칠 때마다, 그리고 확정할 때 다시 부른다.
  L.composeAi = function (s) {
    if (!s) return s;
    if (!isObj(s.ai2)) return oldNums(s);
    var a = s.ai2, ed = isObj(s.edited) ? s.edited : {}, okNames = {}, done = 0;
    list(s.entries).forEach(function (e) {
      if (!e || !e.name) return;
      var p = L.performed(e);
      if (p) done++;
      if (p || e.need) okNames[U.norm(e.name)] = 1;
    });
    // 지금까지 일지에 올랐던 운동 이름을 적어 둔다 → 나중에 빠진 운동(지움·확정할 때까지 확인하지 않음)도 "빠진 이름"으로 알 수 있다
    var seen = list(a.seen).filter(function (n) { return typeof n === 'string' && n; });
    list(s.entries).forEach(function (e) { if (e && typeof e.name === 'string' && U.norm(e.name) && (L.performed(e) || e.need) && seen.indexOf(e.name) < 0) seen.push(e.name); });
    a.seen = seen.slice(-60);
    // 아님으로 지웠거나 아직 확인이 필요한 항목에만 있는 운동의 이름. about 이 비어 있어도 이 이름이 글에 나오면 그 줄을 뺀다
    // hard = 아님으로 지웠거나 일지에서 빠진 운동. 확인이 필요한 항목에만 있는 것은 정말 했을 수도 있어 회원 상태·피드백·숙제에서는 빼지 않는다
    var names = [], put = function (n, bad, hard) {
      [L.evNorm(n), L.evNorm(spokenKey(n))].forEach(function (k, v) { if (k.length >= 2) names.push({ k: k, bad: bad, v: v, hard: hard }); });
    };
    list(s.entries).forEach(function (e) { if (e && e.name && okNames[U.norm(e.name)]) put(e.name, false); });
    function putBad(hard) { return function (n) { if (typeof n === 'string' && !okNames[U.norm(n)] && !NOT_NAME.test(L.evNorm(n))) put(n, true, hard); }; }
    (isObj(s.aiNo) ? Object.keys(s.aiNo).filter(function (k) { return s.aiNo[k]; }) : list(s.aiNo)).concat(a.seen).forEach(putBad(1));
    list(a.suspects).map(function (x) { return x && x.name; }).forEach(putBad(0));
    names.sort(function (x, y) { return y.k.length - x.k.length || (x.bad ? 1 : 0) - (y.bad ? 1 : 0) || (y.hard ? 1 : 0) - (x.hard ? 1 : 0); });
    // 긴 이름부터 지워 가며 본다: "바벨 스쿼트"가 한 운동이면 그 안의 "스쿼트"(지운 운동)로 읽지 않는다
    function names0(t, v, hard) {
      var k = v ? L.evNorm(spokenKey(t)) : L.evNorm(t);
      for (var i = 0; i < names.length; i++) {
        if (names[i].v !== v || k.indexOf(names[i].k) < 0) continue;
        if (names[i].bad && (!hard || names[i].hard)) return true;
        k = k.split(names[i].k).join(' ');
      }
      return false;
    }
    function dropped(t, hard) { return names0(t, 0, hard) || names0(t, 1, hard); }
    // 운동 카드와 다른 무게·횟수·시간·세트 수를 말하는 문장은 어느 칸에서든 뺀다(트레이너가 고쳤거나 모델이 다르게 적었으면). 원래 줄은 s.ai2 에 그대로 있어 숫자를 되돌리면 돌아온다
    var off = numChecker(s);
    // AI 가 쓴 운동 칸 피드백: 트레이너가 고치지 않은 동안(fbEd 없음)에는 지운 운동을 말하는 줄과 카드와 다른 숫자를 말하는 문장을 뺀다. 원래 글은 box.fb 에 두었다가 그 운동이 돌아오면 되살린다.
    // box = e.ai, 근거가 없는 AI 운동·손 입력 운동에 붙은 AI 피드백은 e.fbAi
    list(s.entries).forEach(function (e) {
      if (!isObj(e) || e.fbEd || !isObj(e.fb) || !(isObj(e.ai) || e.src === 'ai' || e.fbAi)) return;
      var box = isObj(e.ai) ? e.ai : isObj(e.fbAi) ? e.fbAi : null, now = L.entryFb(e), old = box && isObj(box.fb) ? L.entryFb(box) : null;
      function all(f) { return [f.w, f.f].concat(f.c).filter(Boolean); }
      if (old && all(now).some(function (t) { return !partOf(t, all(old)); })) old = null;   // 그 사이에 새 피드백이 들어왔다
      var from = old || now, keep = function (t) { return t && !dropped(t, 1) ? siftNums(off, t, [e.name]) : ''; };
      if (all(from).every(function (t) { return keep(t) === t; })) { if (old) e.fb = old; if (box) delete box.fb; return; }
      if (!box) box = e.fbAi = {};
      box.fb = from;
      e.fb = { w: keep(from.w), f: keep(from.f), c: from.c.map(keep).filter(Boolean) };
    });
    // 이름은 말하지 않았지만 오늘 한 운동이라서 받아들인 "다음에 할 운동"(td)은 그 운동이 빠지면 함께 뺀다. 돌아오면 되살린다
    var td = list(a.said).concat(list(a.saidOff)).filter(function (x) { return isObj(x) && x.td; }), tdOff = td.filter(function (x) { return okNames[U.norm(x.name)] !== 1; });
    if (td.length) {
      a.said = list(a.said).filter(function (x) { return !isObj(x) || !x.td; }).concat(td.filter(function (x) { return tdOff.indexOf(x) < 0; }));
      if (tdOff.length) a.saidOff = tdOff; else delete a.saidOff;
    }
    // about 은 글자 하나(예전 결과)이거나 이름 여러 개다
    function abouts(x) { return (Array.isArray(x.about) ? x.about : [x.about]).filter(function (n) { return typeof n === 'string' && n; }); }
    function one(x) { return abouts(x).every(function (n) { return okNames[U.norm(n)] === 1; }); }
    function txt(x) { return isObj(x) && typeof x.t === 'string' ? x.t.trim() : ''; }
    function said(x, o) { return siftNums(off, txt(x), abouts(x), o); }
    var box = { prev: null }, sums = list(a.sum).filter(function (x) { return txt(x) && one(x) && !dropped(txt(x)); }).map(function (x) { return said(x, { box: box }); }).filter(Boolean);
    // 요약 바로 밑에 "오늘 잘한 점"이 나온다. 거기 있는 칭찬을 요약에서 똑같이 되풀이하지 않는다(그러면 빈 요약이 될 때는 그대로 둔다)
    var praise = list(a.hl).filter(function (x) { return txt(x) && one(x) && !dropped(txt(x)); }).map(function (x) { return said(x); }).filter(Boolean);
    var sum1 = sums.filter(function (t) { return !praise.some(function (h) { return sameSay(t, h); }); });
    var sum = (sum1.length ? sum1 : sums).join(' ');
    if (!ed.summary) {
      if (sum) s.summary = sum;
      else if (!done) s.summary = '';
      else {
        // 지금 적힌 요약이 지난번에 AI 문장으로만 만든 것이면(그 운동들이 지워졌으면) 비운다. 그 밖의 글(규칙 요약 등)은 둔다.
        var left = String(s.summary || '');
        var raw = list(a.sum).map(txt).filter(Boolean); raw.slice().forEach(function (t) { raw = raw.concat(t.replace(/([.!?。])\s+/g, '$1\n').split('\n')); });   // 문장 하나만 빠진 채 남아 있었을 수 있다
        raw.sort(function (x, y) { return y.length - x.length; }).forEach(function (t) { left = left.split(t).join(' '); });
        if (!left.trim()) s.summary = '';
      }
    }
    function join(v, about) { return list(v).filter(function (x) { return txt(x) && (!about || (one(x) && !dropped(txt(x)))); }).map(function (x) { return said(x, { today: !about }); }).filter(Boolean).join('\n'); }
    // 운동 칸의 피드백이 이미 한 말은 코칭 포인트에서 되풀이하지 않는다. 그 운동이 빠지면 다시 견주므로 잃는 말은 없다
    var fbs = [];
    list(s.entries).forEach(function (e) {
      var k = e && e.name ? U.norm(e.name) : '', fb = k && okNames[k] === 1 ? L.entryFb(e) : null;
      if (fb) [fb, e.fbEd && isObj(e.fb0) ? L.entryFb({ fb: e.fb0 }) : null].forEach(function (b) { if (b) [b.w, b.f].concat(b.c).forEach(function (t) { if (t) fbs.push({ k: k, t: t }); }); });
    });
    var coach = list(a.coach).filter(function (x) {
      var ks = isObj(x) ? abouts(x).map(U.norm) : [];
      return !fbs.some(function (f) { return (!ks.length || ks.indexOf(f.k) >= 0) && sameSay(txt(x), f.t); });
    });
    if (!ed.coaching) s.coaching = join(coach, true);
    // 숙제: 하지 않은 운동도 숙제가 될 수 있으므로 이름만으로 빼지 않는다. "오늘 한 ○○"이라고 하거나(nq) 근거 문장에 이름이 없던 줄만, 그 운동이 빠졌을 때 뺀다
    if (!ed.homework) s.homework = join(list(a.hw).filter(function (x) { var t = txt(x); return !(t && ((DONE_TODAY.test(t) && dropped(t)) || (x.nq && dropped(t, 1)))); }), false);
    if (!ed.high) s.high = join(a.hl, true);
    // 지운 운동을 말하는 회원 상태는 비운다. AI가 쓴 글이 아니면(컨디션 버튼 등) 그대로 둔다
    var cond = typeof a.cond === 'string' ? a.cond.trim() : '';
    if (!ed.cond && cond) {
      var cond1 = dropped(cond, 1) ? '' : siftNums(off, cond, []);
      if (cond1) s.cond = cond1;
      else if (s.cond && partOf(s.cond, [cond])) s.cond = '';
    }
    if (!ed.tnote && typeof a.tnote === 'string' && a.tnote.trim()) s.tnote = a.tnote.trim();
    s.uncertain = list(a.uncertain).filter(function (x) { return typeof x === 'string' && x.trim(); });
    return s;
  };

  // ---------- 운동의 차례 ----------
  // 그 줄이 수업을 시작하고 몇 ms 뒤의 일인가: 근거 문장이 받아쓴 글에 나오는 자리. 모르면 null
  function saidAt(s, e) { var r = spanOf(s, e); return r && r[0]; }
  // [이르면, 늦으면]. 문장이 글자 그대로 나오지 않으면(회원의 대답이 사이에 끼었다) 그 구간 가운데 언제인지 모른다
  function spanOf(s, e) {
    var a = e.ai || e, seg = Math.floor(Number(a.seg)), q = L.evNorm(a.q || ''), p = null, at = -1, end = 0, t;
    if (seg >= 1) list(s.tx).forEach(function (x) {
      if (!x || Math.floor(Number(x.q)) !== seg || at >= 0) return;
      var i = q ? L.evNorm(x.t).indexOf(q) : -1; if (!p || i >= 0) { p = x; at = i; }
      end = Math.max(end, Number(x.at) + (Number(x.dur) || 180000));
    });
    if (!p || !isFinite(p.at)) return null;
    t = Number(p.at) + (at > 0 ? (Number(p.dur) || 0) * at / L.evNorm(p.t).length : 0);
    return [t, at >= 0 ? t : end || t];
  }
  // 근거가 없으면 수업 중에 손으로 넣은 때(addAt: 하기 전에 미리 넣어 두기도 한다)
  function startOf(s, e) { var t = saidAt(s, e); return t != null ? t : e.addAt ? e.addAt - s.startAt : null; }
  // 두 줄의 앞뒤: 음수 = a 가 먼저, 양수 = b 가 먼저, 0 = 모름. 같은 정리가 적은 차례(sq) → 전부터 놓여 있던 차례(at) → 시작한 때
  function rowCmp(s, at) {
    var memo = [], st = function (e) { var x = memo.filter(function (y) { return y.e === e; })[0]; if (!x) memo.push(x = { e: e, t: startOf(s, e) }); return x.t; };
    return function (a, b) {
      if (a.sq != null && b.sq != null) return a.sq - b.sq;
      if (at && at[a.id] != null && at[b.id] != null) return at[a.id] - at[b.id];
      var t = st(a), u = st(b); return t == null || u == null ? 0 : t - u || 1;
    };
  }
  // ---------- 사진·영상이 든 곳 ----------
  // 운동마다(e.media), 그리고 아직 어느 운동인지 정하지 않은 수업 사진(s.pic.media: 수업 화면의 “사진·영상”으로 찍은 것). 사진을 훑는 곳은 모두 이것을 쓴다
  L.boxes = function (s) { return list(s && s.entries).concat((s && s.pic) || []).filter(function (e) { return e && Array.isArray(e.media) && e.media.length; }); };
  // 수업 사진에 넣고 빼기. 비면 s.pic 을 없앤다
  L.picAdd = function (s, l) { s.pic = s.pic || {}; s.pic.media = list(s.pic.media).concat(l).filter(Boolean).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }); if (!s.pic.media.length) delete s.pic; };
  // 수업 사진을 그때 하던 운동에 넣는다(x.au = 앱이 넣은 것): 찍기 전에 녹음에 나온 운동 가운데 가장 나중 것. only 가 있으면 그 운동에만. 돌려주는 값은 넣은 수
  // 또렷하지 않으면 넣지 않고 수업 사진으로 둔다(다른 운동에 들어가는 것보다 낫다): 12분 넘게 앞선 운동 · 새 운동이 나오기 바로 앞이나 뒤(45초)에 찍음(받아쓴 글에서 찾은 때는 그만큼 어긋날 수 있고, 이름을 나중에 말했을 수도 있다) ·
  // 두 운동을 번갈아 하는 중일 수 있음(그 앞의 운동과 2분 안에 이어 나왔거나, 그 사이에 다른 운동의 이름을 다시 말함) · 그 사이에 손으로 더한 운동이나 확인이 필요한 항목이 있음 ·
  // 언제 했는지 모르는 운동(말로 정리하며 더한 것)이 있는데 앞선 운동이 4분 넘게 지났음 · 그 3분 안에 나왔다는 것만 아는 운동이 있어(spanOf) 찍기 전인지 뒤인지, 어느 운동이 나중인지 모름 · 이미 여섯 개가 든 운동(회원에게는 여섯 개까지 나간다) · 앱이 정하지 않기로 한 사진(x.own: 트레이너가 운동 없이 두었거나, 들어 있던 운동을 뺐다)
  L.SHOTS = 6;
  // 그 운동을 부른 말이 그 사이(수업을 시작하고 a~b ms)에 또 나오는가. not 에 든 말이면 세지 않는다(와이드 스쿼트를 하는 중의 “스쿼트”)
  function calledIn(s, e, a, b, not) {
    var ws = [e.name, e.ai && e.ai.said].map(function (w) { return L.evNorm(w || ''); }).filter(function (w) { return w.length > 1 && not.indexOf(w) < 0; });
    return ws.length > 0 && list(s.tx).some(function (x) {
      if (!x || !x.t || !isFinite(x.at)) return false;
      var t = L.evNorm(x.t), d = (Number(x.dur) || 0) / (t.length || 1);
      return ws.some(function (w) { for (var i = t.indexOf(w), at; i >= 0; i = t.indexOf(w, i + 1)) { at = Number(x.at) + d * i; if (at > a && at <= b) return true; } return false; });
    });
  }
  L.placeShots = function (s, only) {
    var rows = [], hand = [], left, n = 0, lost = false;
    if (!s || s.imp || !s.pic) return 0;
    list(s.entries).forEach(function (e) {
      if (!e) return;
      var t = e.ai ? spanOf(s, e) : null, did = e.need || L.performed(e);
      if (t) { if (did) rows.push({ e: e, t: t[0], u: t[1] }); } else if (e.addAt) hand.push({ t: e.addAt - s.startAt, u: e.addAt - s.startAt, n: '' }); else if (did) lost = true;
    });
    list(s.ai2 && s.ai2.suspects).forEach(function (x) { var t = x && x.q ? spanOf(s, x) : null; if (t) hand.push({ t: t[0], u: t[1], n: U.norm(x.name || '') }); });
    rows.sort(function (a, b) { return a.t - b.t; });
    left = list(s.pic.media).filter(function (x) {
      var at = x && x.k && !x.own ? x.at - s.startAt : NaN, on = null, was = null, near = false, not;
      if (!(at >= 0)) return true;
      rows.forEach(function (r) { if (r.t <= at) { was = on; on = r; if (r.u > at) near = true; } else if (r.t - at < 45000) near = true; });
      if (!on || near || rows.some(function (r) { return r !== on && r.t <= at && r.u > on.t; }) || (only && on.e !== only) || at - on.t > 12 * 60000 || list(on.e.media).length >= L.SHOTS || hand.some(function (h) { return h.u >= on.t && h.t <= at && h.n !== U.norm(on.e.name || ''); })) return true;
      if ((lost && at - on.t > 4 * 60000) || (was && (at - on.t < 45000 || on.t - was.u < 120000))) return true;
      not = L.evNorm(on.e.name || '') + '|' + L.evNorm((on.e.ai && on.e.ai.said) || '');
      if (rows.some(function (r) { return r !== on && calledIn(s, r.e, on.t + 15000, at + 20000, not); })) return true;
      x.au = 1; on.e.media = list(on.e.media).concat(x); n++; return false;
    });
    if (n) { s.pic.media = left; if (!left.length) delete s.pic; }
    return n;
  };
  // 앱이 넣은 사진을 그 운동에서 꺼내 수업 사진으로 돌린다. 그 운동의 칸에서 찍은 것과 트레이너가 옮긴 것은 그대로다
  // out = 그 운동을 일지에서 뺀다: 그때 하던 것은 다른 운동이었으므로, 다시 정리해도 앞의 운동에 넣지 않는다(own)
  L.freeShots = function (s, e, out) {
    var l = list(e.media).filter(function (x) { return x && x.au; });
    if (l.length) { e.media = e.media.filter(function (x) { return !(x && x.au); }); l.forEach(function (x) { delete x.au; if (out) x.own = 1; }); L.picAdd(s, l); }
    return l.length;
  };
  // 놓여 있는 줄들(base)의 차례는 그대로 두고 그 사이에 줄들(add, 저희끼리는 이 차례)을 끼운다: 앞뒤가 어긋나는 짝이 가장 적은 자리로.
  // 같은 값이면 먼저 한 줄의 바로 뒤, 먼저 한 줄이 없으면 나중에 한 줄의 바로 앞, 견줄 것이 없으면 끝
  function weave(base, add, cmp) {
    var m = base.length, best = [], from = [], out = base.slice(), i, g;
    add.forEach(function (e, i) {
      var r = base.map(function (b) { return cmp(e, b); }), tie = r.some(function (x) { return x > 0; }) ? 1e-6 : -1e-6, k = 0, g;
      best[i] = []; from[i] = [];
      for (g = 0; g <= m; g++) {   // g = 앞에 놓인 base 의 줄 수. k = 바로 앞의 줄(add)이 놓이기에 가장 좋은 자리(g 이하)
        if (i && best[i - 1][g] <= best[i - 1][k]) k = g;
        best[i][g] = (i ? best[i - 1][k] : 0) + r.filter(function (x, j) { return j < g ? x < 0 : x > 0; }).length + g * tie; from[i][g] = k;
      }
    });
    if (add.length) for (i = add.length - 1, g = best[i].indexOf(Math.min.apply(null, best[i])); i >= 0; g = from[i][g], i--) out.splice(g, 0, add[i]);
    return out;
  }
  // 새 줄 하나를 제자리에 끼운다(자리를 모르면 끝에)
  L.placeEntry = function (s, e) {
    s.entries = weave(list(s.entries).filter(function (x) { return x !== e; }), [e], rowCmp(s)); return e;
  };
  // 정리를 반영한 뒤의 차례(수업에서 한 차례). was = 반영하기 전의 id 들.
  // 처음에는 모델이 적은 차례(sq)대로 놓고, 나머지(이미 맞음을 누른 운동은 정리가 다시 적지 않는다, 손으로 넣은 것)는 시작한 때로 견주어 끼운다. 언제 했는지 모르면 전에 바로 앞에 있던 줄의 뒤에 둔다.
  // 한 번 놓은 뒤(ord)에는 확인한 줄끼리의 차례를 바꾸지 않는다: 다시 정리해도 확인 전 제안과 새로 찾은 운동만 그 사이에 끼운다.
  // 트레이너가 차례를 직접 옮긴 일지(edited.order)는 있던 줄을 모두 그대로 두고 새로 온 줄만 끼운다.
  L.orderEntries = function (s, was) {
    var at = Object.create(null), own = !!(s.edited && s.edited.order), rows, out, add, cmp, sq = function (e) { return e.sq == null ? Infinity : e.sq; };
    list(was).forEach(function (id, i) { at[id] = i; });
    rows = list(s.entries).map(function (e, i) { return { e: e, i: at[e.id] != null ? at[e.id] : 1e6 + i }; }).sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.e; });
    if (own || s.ord) {
      out = rows.filter(function (e) { return at[e.id] != null && (own || e.sq == null); });
      add = rows.filter(function (e) { return out.indexOf(e) < 0; }).sort(function (a, b) { return sq(a) === sq(b) ? 0 : sq(a) - sq(b); });
      out = weave(out, add, rowCmp(s, at));
    } else {
      cmp = rowCmp(s); out = rows.filter(function (e) { return e.sq != null; }).sort(function (a, b) { return a.sq - b.sq; });
      rows.forEach(function (e, i) {
        if (out.indexOf(e) >= 0) return;
        if (out.some(function (x) { return cmp(e, x); })) out = weave(out, [e], cmp); else out.splice(i ? out.indexOf(rows[i - 1]) + 1 : 0, 0, e);
      });
    }
    s.entries = out; if (out.length) s.ord = 1;
  };

  // ---------- 수업 기록 보조 ----------
  // 실제로 한 운동인가. 확인 전인 AI 제안(need)은 아니다. 세트를 완료 표시했거나, 숫자 없이 "했다"고만 확인한(did) 운동이다.
  L.performed = function (e) {
    if (!e || e.need) return false;
    return e.did === true || L.filledSets(e).some(function (x) { return x && x.done === true; });
  };
  L.entryFb = function (e) {
    var fb = e && isObj(e.fb) ? e.fb : {};
    return { w: typeof fb.w === 'string' ? fb.w.trim() : '', f: typeof fb.f === 'string' ? fb.f.trim() : '', c: list(fb.c).filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim(); }) };
  };
  // 회원에게 보일 내용이 있는가. ex = 한 운동 수, sum = 요약 있음, coach = 코칭 포인트 있음. 옮긴 기록(imp)은 늘 ok
  L.reportReady = function (s) {
    s = s || {};
    var ex = list(s.entries).filter(function (e) { return e && String(e.name || '').trim() && L.performed(e); }).length;
    var sum = !!String(s.summary || '').trim(), coach = !!String(s.coaching || '').trim(), pic = list(s.pic && s.pic.media).filter(function (x) { return x && x.k && !x.bad; }).length;
    return { ok: !!s.imp || ex > 0 || sum || coach || pic > 0, ex: ex, sum: sum, coach: coach, pic: pic };
  };
  // 받아쓴 구간 목록 [{i,min,t}]. i = 구간 번호(1부터), min = 수업 시작 뒤 몇 분, t = 글(말한 사람 표시 포함).
  // 예전에 받아쓴 글(말차례 정보 없음)은 여기서 한 번 더 다듬는다 → 1.x 때 섞여 들어간 안내말 메아리도 AI 에 가지 않는다.
  L.segmentsOf = function (s) {
    return list(s && s.tx).map(function (x, n) { return { x: x, n: n }; }).filter(function (o) { return isObj(o.x); })
      .sort(function (a, b) { return (Number(a.x.q) || 0) - (Number(b.x.q) || 0) || a.n - b.n; })
      .map(function (o, n) {
        var x = o.x, q = Number(x.q);
        var t = Array.isArray(x.turns) && x.turns.length ? L.turnsText(x.turns) : L.cleanStt(x.t);
        return { i: q >= 1 ? Math.floor(q) : n + 1, min: x.at != null && isFinite(Number(x.at)) ? Math.round(Number(x.at) / 60000) : null, t: t };
      }).filter(function (x) { return x.t; });
  };
  // 받아쓴 글은 있는데 말소리가 작게 들어온 구간인가(마이크가 멀다). x = 구간의 소리(look.js 의 piece). 이런 구간에서는 운동 이름을 잘못 받아쓰는 일이 많다
  L.quietVoice = function (x) { return isObj(x) && x.rms95 > 0 && x.rms95 < 0.0025 && x.chars >= 100; };
  // 받아쓴 글의 양. segs = 글이 있는 구간 수, chars = 뜻 있는 글자 수, cpm = 녹음 1분당 글자 수, empty = 빈 구간, lost = 받아쓰지 못한 구간
  L.txQuality = function (s) {
    s = s || {};
    var segs = L.segmentsOf(s), chars = 0;
    segs.forEach(function (x) { chars += L.evNorm(stripSpk(x.t)).length; });
    var end = Number(s.endAt) || Date.now(), min = Math.max(1, (end - (Number(s.startAt) || end)) / 60000);
    return { segs: segs.length, chars: chars, cpm: Math.round(chars / min), empty: Number(s.sttEmpty) || 0, lost: Number(s.sttLost) || 0 };
  };
  // 같은 운동을 이 회원이 바로 앞서 한 확정 수업의 기록. { text:'20kg × 12회 × 3세트', at:<그 수업 시각> } 또는 null
  L.prevSets = function (sessions, s, e) {
    if (!s || !e || !e.name) return null;
    var k = U.norm(e.name), past = list(sessions).filter(function (x) {
      return x && x.id !== s.id && x.status === 'done' && (!s.memberId || !x.memberId || x.memberId === s.memberId) && x.startAt < s.startAt;
    }).sort(function (a, b) { return b.startAt - a.startAt; });
    for (var i = 0; i < past.length; i++) {
      var texts = [];
      list(past[i].entries).forEach(function (en) {
        if (!en || U.norm(en.name) !== k || !L.performed(en)) return;
        var t = L.setsSummary(en, true); if (t) texts.push(t);
      });
      if (texts.length) return { text: texts.join(', '), at: past[i].startAt };
    }
    return null;
  };
  // 회원 운동일지의 "누적 기록". sessions = 그 회원의 확정 수업들. 없으면 null
  // pack = 횟수 내역(L.packInfo). 주면 진행 회차와 등록 횟수는 여기서만 읽는다(앱의 회원 화면과 같은 수). 없으면 수업에 적힌 회차로 어림한다.
  // { done: 진행 회차, tot: 등록 횟수, m4: 최근 4주 수업 수, since: 첫 수업 시각,
  //   parts: [[부위, 세트 수]…](최근 4주, 6개까지), lifts: [[이름, 단위, 처음 기록, 최근 기록, 기록 횟수, [값…]]…](5개까지, 값은 오래된 것부터 8개까지) }
  L.memberStats = function (sessions, now, pack) {
    var ss = list(sessions).filter(function (x) { return x && x.status === 'done' && x.startAt; }).sort(function (a, b) { return a.startAt - b.startAt; });
    if (!ss.length) return null;
    now = now || Date.now();
    var real = ss.filter(function (x) { return !x.imp; }), last = null;
    for (var i = real.length - 1; i >= 0 && !last; i--) if (Number(real[i].no) > 0) last = real[i];
    var from = now - 28 * 86400000, recent = ss.filter(function (x) { return x.startAt >= from && x.startAt <= now + 86400000; });
    var pc = L.partSetCounts(recent);
    var parts = Object.keys(pc).map(function (k) { return [k, pc[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    var lifts = [];
    L.memberExercises(ss).forEach(function (m) {
      var rows = L.exHistory(ss, m.name), kind = rows.some(function (r) { return r.kind === 'w'; }) ? 'w' : (rows.length ? rows[rows.length - 1].kind : '');
      rows = rows.filter(function (r) { return r.kind === kind; });
      if (rows.length < 2) return;
      lifts.push({ row: [m.name, L.kindUnit(kind), rows[0].label, rows[rows.length - 1].label, rows.length, rows.slice(-8).map(function (r) { return r.v; })], w: kind === 'w' ? 1 : 0, n: rows.length, at: rows[rows.length - 1].at });
    });
    lifts.sort(function (a, b) { return b.w - a.w || b.n - a.n || b.at - a.at; });
    return {
      done: pack ? pack.used : last ? Number(last.no) : real.length, tot: pack ? (pack.total > 0 ? pack.total : null) : last && Number(last.tot) > 0 ? Number(last.tot) : null,
      m4: recent.filter(function (x) { return !x.imp; }).length, since: ss[0].startAt,
      parts: parts, lifts: lifts.slice(0, 5).map(function (x) { return x.row; })
    };
  };

  // ---------- 다음 수업 계획(AI) ----------
  // 다음 수업 계획을 따로 묻는 호출의 입력. 수업 정리 호출과 달리 회원 목표·지난 기록을 담는다(오늘 한 것은 확인된 사실만).
  // focus = 트레이너가 직접 적은 다음 수업 초점(적지 않았으면 비움)
  L.planInput = function (member, sessions, s, healthOk, focus) {
    member = member || {}; s = s || {};
    var ho = healthOk === true, all = list(sessions);
    var goal = cut(member.goal, 300);
    var mine = list(s.entries).filter(function (e) { return e && e.name && (L.performed(e) || e.need); });
    var prev = all.filter(function (x) { return x && x.id !== s.id && x.status === 'done' && (!s.startAt || x.startAt < s.startAt); })
      .sort(function (a, b) { return b.startAt - a.startAt; }).slice(0, 3);
    var tf = cut(focus, 200), o = {
      member: { goal: ho || !hasHealth(goal) ? goal : '', caution: ho ? cut(member.caution, 300) : '' },
      health_consent: ho,
      today: mine.map(function (e) { var o = { name: e.name, sets: L.setsSummary(e, !e.need) }; if (e.need) o.pending = true; return o; }),
      next_said: list(s.ai2 && s.ai2.said).filter(function (x) { return isObj(x) && typeof x.name === 'string' && x.name.trim(); })
        .map(function (x) { var d = cut(x.detail, 200); return { name: plainName(cut(x.name, 160), ho), detail: ho || !hasHealth(d) ? d : '' }; }).filter(function (x) { return x.name; }),
      recent_parts: L.recentParts(all, s.id, 4),
      today_parts: L.partSetCounts([s]),
      previous_lessons: prev.map(function (x) {
        return { date: U.ymd(x.startAt), entries: list(x.entries).filter(function (e) { return e && e.name && L.performed(e); }).map(function (e) { return (e.name + ' ' + L.setsSummary(e, true)).trim(); }) };
      }).filter(function (x) { return x.entries.length; }),
      known_exercises: L.knownExercises(all, 40)
    };
    if (tf && (ho || !hasHealth(tf))) o.trainer_focus = tf;   // 목표·다음에 하겠다는 말과 같은 규칙: 건강 정보 동의가 없으면 건강 낱말이 든 초점은 보내지 않는다
    return o;
  };
  // AI 가 준 계획(raw: {focus, items:[{name,sets,reps,weight,unit,note}]})을 앱 형식으로. healthOk 가 false 이면 건강 내용이 든 초점·메모는 비운다.
  // "등 운동"처럼 부위만 적힌 줄은 운동이 아니라서 뺀다(input 의 known_exercises·today 에 있으면 이 회원이 해 온 운동의 이름이라 둔다). "유산소 운동"은 그대로 할 수 있는 계획이라 둔다.
  L.normalizePlan = function (raw, healthOk, input) {
    var p = normPlan(isObj(raw) && isObj(raw.next_plan) ? raw.next_plan : raw), own = {};
    list(input && input.known_exercises).concat(list(input && input.today).map(function (x) { return x && x.name; })).forEach(function (n) { own[U.norm(n)] = 1; });
    p.items.forEach(function (it) { it.name = plainName(it.name, healthOk); });
    p.items = p.items.filter(function (it) { return own[U.norm(it.name)] || /^유산소(?:운동)?$/.test(L.evNorm(it.name)) || (!partOnly(it.name) && !LESSON.test(L.evNorm(it.name))); });
    p.focus = cut(p.focus, 200);
    p.items = p.items.slice(0, 8).map(function (it) { it.name = cut(it.name, 40); it.note = cut(it.note, 200); return it; }).filter(function (it) { return it.name; });
    if (healthOk === false) {
      if (hasHealth(p.focus)) p.focus = '';
      p.items.forEach(function (it) { if (hasHealth(it.note)) it.note = ''; });
    }
    return p;
  };

  // ---------- 기간 통계 ----------
  L.periodStats = function (sessions, inbody, fromTs, toTs) {
    var ss = (sessions || []).filter(function (s) { return s.status !== 'live' && s.startAt >= fromTs && s.startAt <= toTs; })
      .sort(function (a, b) { return a.startAt - b.startAt; });
    var minutes = 0, partSets = {}, exMap = {}, volume = 0;
    ss.forEach(function (s) {
      if (s.endAt) minutes += Math.max(0, Math.round((s.endAt - s.startAt) / 60000));
      volume += L.sessionVolume(s);
      (s.entries || []).forEach(function (e) {
        if (!e || e.need) return;
        var sets = L.filledSets(e).filter(function (x) { return x.done; });
        if (!sets.length) return;
        partSets[e.part || '기타'] = (partSets[e.part || '기타'] || 0) + sets.length;
        var ws = sets.map(function (x) { return Number(x.w) || 0; });
        var top = Math.max.apply(null, ws);
        var rec = exMap[e.name] || (exMap[e.name] = { name: e.name, part: e.part, n: 0, first: null, last: null, unit: e.unit || 'rep' });
        rec.n++;
        if (rec.first == null) rec.first = top;
        rec.last = top;
      });
    });
    var exs = Object.keys(exMap).map(function (k) { return exMap[k]; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
    var ib = (inbody || []).filter(function (r) { var t = new Date(r.date).getTime(); return t >= fromTs - 86400000 && t <= toTs + 86400000; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return {
      count: ss.length, minutes: minutes, volume: volume, partSets: partSets, exercises: exs,
      inbodyFirst: ib.length ? ib[0] : null, inbodyLast: ib.length > 1 ? ib[ib.length - 1] : null
    };
  };

  L.INBODY_FIELDS = [
    ['weight', '체중', 'kg'], ['smm', '골격근량', 'kg'], ['fatMass', '체지방량', 'kg'], ['fatPct', '체지방률', '%'],
    ['bmi', 'BMI', ''], ['bmr', '기초대사량', 'kcal'], ['visceral', '내장지방레벨', ''], ['score', '인바디 점수', '점']
  ];
  L.delta = function (cur, prev) {
    if (cur == null || prev == null) return '';
    var d = Math.round((Number(cur) - Number(prev)) * 10) / 10;
    if (!isFinite(d) || d === 0) return '변화 없음';
    return (d > 0 ? '+' : '') + d;
  };

  L.CONSENT_VER = 6;   // 동의 문구 판. 2 = 글 기록 기준(받아쓴 기록이 있어야 자동 확인), 3 = 회원 전용 운동일지 주소(서버 보관) 추가·한 번에 동의, 4 = 받아쓰기 업체(ElevenLabs) 추가, 5 = 받아쓰기 업체(Microsoft, OpenRouter) 추가, 6 = 받아쓴 글과 일지를 이름 없이 30일 동안 저장 서버에 두고 확인하는 기록 추가
  // 5판부터의 문구(views.js V.consent 의 국외 처리 업체)에 적힌 업체로만 가는 받아쓰기 엔진. 서버의 차례에 이 밖의 엔진이 들어 있으면 앱은 그 차례를 쓰지 않는다. 문구의 업체를 바꾸면 여기도 함께 고친다
  L.CONSENT_ENG = ['mai', 'scribe', 'large', 'turbo'];
  L.CONSENT_LEAD = '수업 녹음은 회원님의 정확한 운동 빈도와 강도 설정, 운동 목적에 맞춘 프로그램 구성, 부상 방지, 체력과 신체 능력 향상을 위해서만 사용됩니다. 녹음 파일은 글로 변환되어 내셔널짐의 업무용 기기와 저장 서버에 안전하게 보관되며, 정리된 수업 기록을 제외한 원본 녹음은 변환 즉시 파기됩니다.';
  // ---------- 회원 전용 운동일지 주소 ----------
  // 내셔널짐 주소(대표님이 도메인을 연결하면 열림). 열리기 전에는 지금 주소의 log.html 로 보낸다.
  L.PUBLIC_BASE = 'https://pt.nationalgym.kr';
  L.LOG_MAX = 20;   // 운동일지에 담는 최근 수업 수
  // 회원마다 하나. 짐작할 수 없는 무작위 22자(영문·숫자·-·_)
  L.newRid = function (rand) {
    var b = new Uint8Array(16), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', out = '';
    if (rand) rand(b); else if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    var bits = 0, acc = 0;
    for (var j = 0; j < b.length; j++) { acc = (acc << 8) | b[j]; bits += 8; while (bits >= 6) { bits -= 6; out += A[(acc >> bits) & 63]; } }
    if (bits) out += A[(acc << (6 - bits)) & 63];
    return out;
  };
  L.RID_RE = /^[A-Za-z0-9_-]{22,64}$/;
  // pub = 내셔널짐 주소가 열려 있는지, here = 지금 앱 주소(# 앞)
  L.logUrl = function (rid, pub, here) {
    if (!rid) return '';
    if (pub) return L.PUBLIC_BASE + '/log/' + rid;
    // 짧은 주소: 앱 폴더(pt/) 옆의 l/ 로 보낸다 → …/l/?<id> (그 화면이 운동일지로 넘긴다)
    return new URL('../l/', String(here || '').split('#')[0].split('?')[0]).href + '?' + rid;
  };

  L.confirmLabel = function (m) { return m === 'auto' ? '자동 확인' : m === 'sign' ? '회원 직접 서명' : m === 'paper' ? '종이 서명' : m === 'trainer' ? '트레이너 확인' : '확인 전'; };

  // ---------- 종목별 기록 ----------
  // 한 종목의 그날 대표 기록. 무게가 있으면 가장 무거운 무게, 없으면 가장 많이 한 횟수·시간. 완료 표시한 세트만 센다.
  L.entryBest = function (e) {
    var unit = (e && e.unit) || 'rep', w = null, wr = null, r = null;
    if (e && e.need) return null;   // 확인 전인 AI 제안은 기록으로 치지 않는다
    ((e && e.sets) || []).forEach(function (s) {
      if (!s || !s.done) return;
      var sw = Number(s.w) || 0, sr = Number(s.r) || 0;
      if (unit === 'rep' && sw > 0) {
        if (w == null || sw > w) { w = sw; wr = sr > 0 ? sr : null; }
        else if (sw === w && sr > (wr || 0)) wr = sr;
      }
      if (sr > 0 && (r == null || sr > r)) r = sr;
    });
    if (w != null) return { kind: 'w', v: w, reps: wr, label: U.fnum(w) + 'kg' + (wr ? ' × ' + U.fnum(wr) + '회' : '') };
    if (r != null) return { kind: unit === 'rep' ? 'r' : unit, v: r, reps: null, label: U.fnum(r) + L.unitLabel(unit) };
    return null;
  };
  L.kindUnit = function (kind) { return kind === 'w' ? 'kg' : L.unitLabel(kind === 'r' ? 'rep' : kind); };
  // 종목 하나의 볼륨(무게 × 횟수 합). 맨몸·시간 운동은 0. 참고용 값이다.
  L.entryVolume = function (e) {
    if (!e || e.need || (e.unit && e.unit !== 'rep')) return 0;
    var v = 0;
    (e.sets || []).forEach(function (s) { if (s && s.done && s.w && s.r) v += Number(s.w) * Number(s.r); });
    return Math.round(v * 10) / 10;
  };
  // 회원의 수업 목록에서 한 종목의 날짜별 기록(오래된 것부터). pr = 같은 종류의 앞선 기록을 모두 넘은 날(첫 기록은 견줄 것이 없어 표시하지 않는다)
  L.exHistory = function (sessions, name) {
    var k = L.nameKey(name), rows = [];   // 달리 적은 같은 운동(브릿지 · 글루트 브릿지)도 한 종목이다
    (sessions || []).filter(function (s) { return s && s.status !== 'live'; }).sort(function (a, b) { return a.startAt - b.startAt; }).forEach(function (s) {
      var best = null, vol = 0, texts = [], part = '', unit = 'rep', nm = '';
      (s.entries || []).forEach(function (e) {
        if (L.nameKey(e.name) !== k) return;
        var b = L.entryBest(e); if (!b) return;
        if (!best || (b.kind === 'w' && best.kind !== 'w') || (b.kind === best.kind && b.v > best.v)) best = b;
        vol += L.entryVolume(e); texts.push(L.setsSummary(e, true)); part = e.part || part; unit = e.unit || unit; nm = e.name;
      });
      if (best) rows.push({ sid: s.id, at: s.startAt, kind: best.kind, v: best.v, label: best.label, vol: Math.round(vol * 10) / 10, text: texts.filter(Boolean).join(', '), part: part, unit: unit, name: nm, imp: !!s.imp });
    });
    var top = {};
    rows.forEach(function (r) {
      var t = top[r.kind];
      r.prev = t != null ? t : null; r.pr = t != null && r.v > t;
      if (t == null || r.v > t) top[r.kind] = r.v;
    });
    return rows;
  };
  // 이 수업의 이 종목이 그때까지의 최고 기록을 넘었는지. 넘었으면 { kind, v, prev, label, prevLabel }
  L.prOf = function (sessions, session, entry) {
    var b = L.entryBest(entry); if (!b || !session) return null;
    var k = L.nameKey(entry.name), prev = null;
    (sessions || []).forEach(function (s) {
      if (!s || s.id === session.id || s.status === 'live' || !(s.startAt < session.startAt)) return;
      (s.entries || []).forEach(function (e) {
        if (L.nameKey(e.name) !== k) return;
        var x = L.entryBest(e);
        if (x && x.kind === b.kind && (prev == null || x.v > prev)) prev = x.v;
      });
    });
    if (prev == null || !(b.v > prev)) return null;
    return { kind: b.kind, v: b.v, prev: prev, label: b.label, prevLabel: U.fnum(prev) + L.kindUnit(b.kind) };
  };
  // 회원이 해 온 종목 목록(최근에 한 순)
  L.memberExercises = function (sessions) {
    var map = {};
    (sessions || []).filter(function (s) { return s && s.status !== 'live'; }).sort(function (a, b) { return a.startAt - b.startAt; }).forEach(function (s) {
      var seen = {};
      (s.entries || []).forEach(function (e) {
        var b = L.entryBest(e); if (!b) return;
        var k = L.nameKey(e.name), r = map[k] || (map[k] = { name: e.name, part: e.part || '기타', unit: e.unit || 'rep', n: 0, lastAt: 0, last: '', best: null, w: false });
        if (!seen[k]) { r.n++; seen[k] = 1; }
        r.name = e.name; r.part = e.part || r.part; r.lastAt = s.startAt; r.last = b.label;
        if (b.kind === 'w') r.w = true;
        if (!r.best || (b.kind === 'w' && r.best.kind !== 'w') || (b.kind === r.best.kind && b.v > r.best.v)) r.best = b;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.lastAt - a.lastAt || b.n - a.n; });
  };

  // ---------- 자료 합치기 ----------
  var SEG = ['sttOk', 'sttBad', 'sttDead', 'sttLost', 'sttRe'];   // 녹음 구간이 어떻게 됐는지 센 수. 다른 폰에 있거나 일부러 지운 것은 sttCut
  var FAR_AI = '이 수업을 녹음한 폰에서 정리하는 중에 옮긴 기록입니다.';   // 다른 폰에서 AI 정리를 멈춰 둔 까닭. 그 폰으로 돌아오면 다시 잇는다
  function segEnd(s) { return SEG.reduce(function (n, k) { return n + (Number(s[k]) || 0); }, 0); }
  function take(c, o, l) { l.forEach(function (k) { if (o[k] == null) delete c[k]; else c[k] = o[k]; }); }
  // 번호는 받았는데 글로도, 버린 것으로도 적히지 않은 녹음 구간의 수(기다리는 구간도 들어 있다)
  L.openSeg = function (s) { return (Number(s.seq) || 0) - segEnd(s) - (Number(s.sttCut) || 0); };
  // 파일로 들어온 수업: 아직 글이 되지 않은 구간과 올리지 못한 사진·영상은 그 파일을 만든 폰에 있다. 이 폰이 잃은 것으로 세지 않게 적어 둔다(sttCut · far)
  // 그 폰이 하던 AI 정리와 자동 확인도 이 폰이 스스로 이어서 하지 않는다: 덜 받아쓴 글로 정리한 사본이 더 나중 것이 되어, 그 폰에서 마친 일지를 덮는다. “다시 시도”를 누르면 정리한다
  // here = 이 폰이 그 수업에 대해 아는 것 { own: 이 폰에서 녹음한 수업(far 표시가 없다), seg: 기다리는 구간 수, ph: [기다리는 사진 이름], md: { 사진 이름: 이미 올렸거나 잃은 사진 }, wait: 자동 확인을 기다리는가, un: 확인을 취소한 때 }.
  // 이 폰에서 만든 파일을 되돌리거나, 다른 폰에 보냈던 수업이 돌아올 때다: 이 폰의 것을 다른 폰의 것으로 적지 않고, 그 폰이 멈춰 둔 AI 정리와 자동 확인을 다시 잇는다(확인 없이 확정했거나 그 폰에서 취소했으면 잇지 않는다)
  L.fromFile = function (s, here) {
    here = here || {};
    var n = L.openSeg(s) - (here.seg || 0), cut = Number(s.sttCut) || 0, ph = here.ph || [], md = here.md || {};
    if (n > 0 || cut) s.sttCut = Math.max(0, cut + n);
    if (here.own || here.seg) {
      delete s.far;
      if (s.status === 'draft' && s.aiState === 'fail' && s.aiErr === FAR_AI) { s.aiState = 'wait'; s.aiErr = ''; s.aiTry = 0; }
      if (s.status === 'draft' && here.wait && !s.confirm && !(Number(s.unAt) > (here.un || 0))) s.autoWait = true;
    } else {
      s.far = 1;
      if (s.aiState === 'run' || s.aiState === 'wait') { s.aiState = 'fail'; s.aiErr = FAR_AI; }
      if (s.planState === 'run') s.planState = '';
      delete s.autoWait;
    }
    L.boxes(s).forEach(function (e) {
      e.media.forEach(function (x) {
        if (!x || !x.k || x.up) return;
        var m = md[x.k];
        if (m && m.up) x.up = 1;
        if (x.up || ph.indexOf(x.k) >= 0) { delete x.far; delete x.bad; return; }   // 여기서 올렸거나 올리려고 들고 있다: 다른 폰이 서버에 물었을 때 아직 없었을 뿐이다
        if (x.bad) return;
        delete x.far; if (m && m.bad) x.bad = 1; else x.far = 1;
      });
    });
    return s;
  };
  // 수업 확인을 다른 사본(o)의 것으로 바꿀까: 확인과 취소 가운데 나중 것을 따른다(취소한 때 = unAt, 확인한 적이 없으면 0). 둘 다 확인했으면 앱이 저절로 남긴 확인보다 서명이 앞선다(M.confirm 과 같다).
  // 2.2.0 까지 시작한 수업에는 unAt 이 없어, 확인이 없는 것이 취소한 것인지 확인하기 전에 옮겨 간 것인지 모른다: 덜 받아쓴 사본(less)일 때만 다른 쪽의 확인을 따른다
  function cfFrom(o, w, less) {
    if (!o.confirm === !w.confirm) return !!o.confirm && w.confirm.m === 'auto' && o.confirm.m !== 'auto';
    var at = function (s) { return Number(s.confirm ? s.confirm.at || 1 : s.unAt) || 0; };
    return at(o) > at(w) && (!!w.confirm || w.unAt != null || less);
  }
  // 양쪽에 있는 같은 수업: 더 나중에 고친 쪽(w)을 남기되, 다른 쪽(o)에만 있고 잃으면 되살릴 수 없는 것은 옮겨 담은 사본을 돌려준다 { s, tx: 더한 구간 수, cf: 수업 확인이 달라졌는가 }
  // · 받아쓴 글: 소리는 글이 되면 지운다. 정리에는 아직 들어가지 않은 글이므로 늦게 온 글로 적는다(aiLate · txLate). 몇 마디뿐인 글은 알리지 않는다(app.js 의 realTx)
  // · 수업 확인: cfFrom. 확인하기 전에 옮겨 간 사본에 확인이 없는 것은 취소가 아니다
  L.keepBoth = function (w, o) {
    var ok = function (s) { return Number(s.sttOk) || 0; }, c = Object.assign({}, w), q = {}, more = segEnd(o) > segEnd(w) || (segEnd(o) === segEnd(w) && ok(o) > ok(w)), add, n, cf;
    (Array.isArray(w.tx) ? w.tx : []).forEach(function (x) { if (x) q[x.q] = 1; });
    add = (Array.isArray(o.tx) ? o.tx : []).filter(function (x) { return x && x.t && !q[x.q]; });
    if (add.length) {
      c.tx = (Array.isArray(w.tx) ? w.tx : []).concat(add);
      n = add.filter(function (x) { return L.evNorm(String(x.t).replace(/(^|\s)[A-Z]:\s/g, '$1')).length >= 15; }).length;
      if (n && c.status === 'done') c.txLate = (Number(c.txLate) || 0) + n; else if (n) c.aiLate = true; else if (c.aiTx != null) c.aiTx += add.length;
    }
    if (more) take(c, o, ['seq', 'sttCut', 'sttEmpty'].concat(SEG));   // 구간이 어떻게 됐는지는 더 많이 아는 쪽(녹음한 폰)의 수를 따른다. 아는 수가 같으면 글이 된 구간이 많은 쪽이다: 다른 쪽은 남의 구간을 잃은 것으로 세었다
    cf = cfFrom(o, w, more || add.length > 0);
    if (cf) { take(c, o, ['no', 'tot', 'unAt']); c.confirm = o.confirm || null; if (c.confirm) { delete c.autoWait; delete c.autoMiss; } }
    return { s: c, tx: add.length, cf: cf, more: more };
  };
  // 백업 파일의 자료로 모두 바꾸면(백업 파일 가져오기) 이 기기에서 사라지는 수업의 수: 파일에 없거나, 파일을 만든 뒤에 고쳤거나, 글이 더 들어온 수업
  L.lostBy = function (l, inc) {
    var by = {}, n = function (s) { return Array.isArray(s.tx) ? s.tx.length : 0; };
    (Array.isArray(inc) ? inc : []).forEach(function (s) { if (s) by[s.id] = s; });
    return l.filter(function (s) { var f = by[s.id]; return !f || (s.updatedAt || 0) > (f.updatedAt || 0) || n(s) > n(f); }).length;
  };
  // cur·inc = { members, sessions, inbody, ledger }. 이 기기의 자료(cur)는 지우지 않고 들어오는 자료(inc)를 더한다.
  // 백업 합치기: 번호(id)가 같은 것끼리만 같은 것으로 본다. 같은 수업은 더 나중에 고친 쪽을 남긴다(다른 쪽에만 있는 받아쓴 글과 수업 확인은 옮겨 담는다: L.keepBoth).
  // opt.here(수업 번호) = 그 수업에 대해 이 폰이 아는 것(L.fromFile). 합치면 어떻게 되는지 미리 볼 때는 없어도 된다
  // 지난 기록 옮기기(opt.history): 이름이 같은 회원이 한 명이면 그 회원에 붙이고, 수업은 '옮긴 기록'으로만 넣는다(수업 확인·횟수 차감 없음).
  // 횟수를 고친 회원의 자료를 합칠 때(L.afterFix):
  // · 고친 수에 들어 있던 수업을 고친 뒤에 어느 폰에서 취소했으면, 취소했다는 줄(undo)을 더한다
  // · 고친 사람이 보지 못한 앞의 수업은 회차에 더하지 않는다. 그런 회원은 st.fixed 에 적어 합치기 전에 알린다
  function fixMerge(cur, inc, put, del, ses, st) {
    var by = {}, has = {}, keyed = function (l) { return l && l.type === 'use' && l.sessionId; }, set = function (rows, k) { var o = {}; rows.forEach(function (l) { if (l && l[k]) o[l[k]] = 1; }); return o; };
    cur.concat(put).forEach(function (l) { if (l && del.indexOf(l.id) < 0) { (by[l.memberId] = by[l.memberId] || []).push(l); has[l.id] = 1; } });
    var inCur = set(cur.filter(keyed), 'sessionId'), inInc = set(inc.filter(keyed), 'sessionId'), idCur = set(cur, 'id'), idInc = set(inc, 'id');
    cur.concat(inc).filter(keyed).forEach(function (l) {
      var led = by[l.memberId], f = L.lastFix(led), s = f && ses(l.sessionId); if (!s) return;
      if (s.confirm) { if (!L.afterFix(f, l) && ((idCur[f.id] && !inCur[l.sessionId]) || (idInc[f.id] && !inInc[l.sessionId]))) st.fixed[l.memberId] = 1; return; }
      var u = L.undoRow(led, l, s.unAt || s.updatedAt || 0);
      if (u && u.at > f.at && !has[u.id]) { has[u.id] = 1; put.push(u); if (!inCur[l.sessionId]) st.lDel++; }
    });
  }
  // 대표의 승인을 기다리는 횟수 요청(m.cr)
  // · 파일에만 있으면 이 기기의 회원에도 적는다. 이미 고친 요청이면 적지 않고, 거절을 들은 요청은 그대로 둔다
  // · 요청한 뒤에 어느 폰에서 취소한 수업의 차감 줄을 요청에 적어 둔다: 승인될 때 하나씩 빠진다(store.js 의 M.applyCount)
  function crMerge(cur, inc, put, del, ses) {
    var use = function (l) { return l && l.type === 'use' && l.sessionId; };
    var all = (cur.ledger || []).concat(put.ledger).filter(function (l) { return l && del.indexOf(l.id) < 0; }), left = {};
    all.filter(use).forEach(function (l) { left[l.sessionId] = 1; });
    (cur.members || []).forEach(function (h) {
      var m = (inc.members || []).filter(function (x) { return x && x.id === h.id; })[0], a = h.cr, b = m && m.cr && m.cr.st === 'wait' ? m.cr : null, c = a || b; if (!m || !c) return;
      if (all.some(function (l) { return l.id === 'fix_' + c.id; })) return;
      var un = c.un.slice(), add = function (l) { if (!un.some(function (x) { return x.sessionId === l.sessionId && x.cq === l.cq; })) un.push(l); };   // cq: 두 폰에서 저마다 확인한 수업이면 요청 앞의 차감과 뒤의 차감을 가린다
      if (a && b && a.id === b.id) b.un.forEach(add);
      (cur.ledger || []).concat(inc.ledger || []).forEach(function (l) {
        var s = use(l) && l.memberId === h.id && !left[l.sessionId] && ses(l.sessionId);
        if (s && (s.unAt || s.updatedAt || 0) > c.row.at) add(l);
      });
      if (!a || un.length > c.un.length) put.members.push(Object.assign({}, h, { cr: Object.assign({}, c, { un: un }) }));
    });
  }
  // 두 기기에 다 있는 회원에게 파일의 인바디가 들어오면, 누가 잰 것인지(m.ibs, inbox.js)도 함께 들여온다. 없으면 이름으로 찾아 넣은 것인지 보이지 않고 도로 옮길 수도 없다
  function ibsMerge(cur, inc, put, idmap) {
    function key(q) { return q.p + '|' + String(q.nm || '').replace(/\s/g, '') + '|' + (q.k || ''); }
    (cur.members || []).forEach(function (h) {
      if (!put.inbody.some(function (r) { return r.memberId === h.id && (r.ph || r.nk); })) return;
      var l = h.ibs || [], n = l.length, c;
      (inc.members || []).forEach(function (m) {
        if (m && idmap[m.id] === h.id) (m.ibs || []).forEach(function (q) { if (!l.some(function (x) { return key(x) === key(q); })) { q = Object.assign({}, q); delete q.was; l = l.concat(q); } });
      });
      if (l.length === n) return;
      c = put.members.filter(function (x) { return x.id === h.id; })[0]; if (!c) put.members.push(c = Object.assign({}, h));
      c.ibs = l;
    });
  }
  L.mergeDump = function (cur, inc, opt) {
    opt = opt || {}; cur = cur || {}; inc = inc || {};
    var put = { members: [], sessions: [], inbody: [], ledger: [] }, del = { ledger: [] };
    var st = { mAdd: 0, mSame: 0, mDup: 0, sAdd: 0, sUpd: 0, sKeep: 0, sLive: 0, sLost: 0, tAdd: 0, segN: 0, iAdd: 0, lAdd: 0, lDel: 0, amb: [], fixed: {} };
    var mById = {}, mByName = {}, idmap = {};
    function nameKey(m) { return String((m && m.name) || '').trim(); }
    (cur.members || []).forEach(function (m) { mById[m.id] = m; var k = nameKey(m); (mByName[k] = mByName[k] || []).push(m); });
    (inc.members || []).forEach(function (m) {
      if (!m || !m.id || !nameKey(m)) return;
      if (mById[m.id]) { idmap[m.id] = m.id; st.mSame++; return; }
      var same = mByName[nameKey(m)] || [];
      if (opt.history && same.length === 1) { idmap[m.id] = same[0].id; st.mSame++; return; }
      if (opt.history && same.length > 1) { if (st.amb.indexOf(nameKey(m)) < 0) st.amb.push(nameKey(m)); return; }
      if (same.length) st.mDup++;
      idmap[m.id] = m.id; put.members.push(m); mById[m.id] = m; (mByName[nameKey(m)] = mByName[nameKey(m)] || []).push(m); st.mAdd++;
    });
    var sById = {}, fin = {};
    (cur.sessions || []).forEach(function (s) { sById[s.id] = s; });
    (inc.sessions || []).forEach(function (s) {
      if (!s || !s.id) return;
      var mid = idmap[s.memberId]; if (!mid) { st.sLost++; return; }
      if (s.status === 'live') { st.sLive++; return; }
      if (opt.here && !opt.history) s = L.fromFile(Object.assign({}, s), opt.here(s.id));
      var have = sById[s.id], c = s, r;
      if (have) {
        if (have.status === 'live') { st.sKeep++; return; }
        if (!((s.updatedAt || 0) > (have.updatedAt || 0))) {
          st.sKeep++; r = opt.history || have.imp ? null : L.keepBoth(have, s);
          if (r && (r.tx || r.cf || r.more)) { st.tAdd += r.tx; if (!r.tx && !r.cf) st.segN++; put.sessions.push(r.s); fin[s.id] = r.s; }
          return;
        }
        st.sUpd++; if (!opt.history && !have.imp) c = L.keepBoth(s, have).s;
      } else st.sAdd++;
      if (mid !== s.memberId || opt.history) { c = Object.assign({}, c, { memberId: mid }); if (opt.history) { c.imp = true; c.confirm = null; c.status = 'done'; } }
      put.sessions.push(c); fin[c.id] = c;
    });
    // 인바디 PC 에서 받은 것은 표식(k)으로 가린다: 다른 회원에게 있어도 같은 측정이다. 한쪽이라도 손으로 적은 것이면 같은 회원의 같은 날 기록을 같은 것으로 본다(저마다 손으로 적었을 때)
    var iKey = {}, iHand = {}, iAny = {}, took = function (r, d) { return r.time ? 'm|' + d + ' ' + r.time + '|' + r.weight : 'k|' + r.k; };   // 같은 측정이 한 폰에는 새로 잰 것으로, 다른 폰에는 지난 기록으로 들어와 표식이 다를 수 있다(잰 시각까지 같을 때만 같은 것으로 본다)
    (cur.inbody || []).forEach(function (r) { var d = r.memberId + '|' + r.date; iKey[r.id] = iAny[d] = 1; if (r.k) iKey['k|' + r.k] = iKey[took(r, d)] = 1; else iHand[d] = 1; });
    (inc.inbody || []).forEach(function (r) {
      if (!r || !r.id) return;
      var mid = idmap[r.memberId], d = mid + '|' + r.date; if (!mid) return;
      if (iKey[r.id] || (r.k ? iKey['k|' + r.k] || iKey[took(r, d)] || iHand[d] : iAny[d])) return;
      iKey[r.id] = 1; if (r.k) iKey['k|' + r.k] = iKey[took(r, d)] = 1; if (opt.history) iHand[d] = iAny[d] = 1;
      put.inbody.push(mid === r.memberId ? r : Object.assign({}, r, { memberId: mid })); st.iAdd++;
    });
    if (!opt.history) {
      var lById = {}, used = {};
      (cur.ledger || []).forEach(function (l) { lById[l.id] = l; if (l.type === 'use' && l.sessionId) used[l.sessionId] = 1; });
      (inc.ledger || []).forEach(function (l) {
        if (!l || !l.id || lById[l.id]) return;
        var mid = idmap[l.memberId]; if (!mid) return;
        if (l.type === 'use' && l.sessionId) {
          // 차감은 합친 뒤의 그 수업이 확인된 상태일 때만 들여온다. 두 폰이 따로 확인한 수업도 1회만 차감한다
          var s = fin[l.sessionId] || sById[l.sessionId];
          if (!s || !s.confirm || used[l.sessionId]) return;
          used[l.sessionId] = 1;
        }
        lById[l.id] = l; put.ledger.push(l); st.lAdd++;
      });
      // 들어온 쪽이 더 나중 기록인데 확인이 취소된 수업이면, 이 기기에 남아 있던 그 수업의 차감도 지운다
      (cur.ledger || []).forEach(function (l) {
        if (l.type === 'use' && l.sessionId && fin[l.sessionId] && !fin[l.sessionId].confirm) { del.ledger.push(l.id); st.lDel++; }
      });
      fixMerge(cur.ledger || [], inc.ledger || [], put.ledger, del.ledger, function (id) { return fin[id] || sById[id]; }, st);
      crMerge(cur, inc, put, del.ledger, function (id) { return fin[id] || sById[id]; });
    }
    ibsMerge(cur, inc, put, idmap);
    return { put: put, del: del, stat: st };
  };

  // ---------- 표로 된 지난 기록 읽기 ----------
  var COLS = {
    member: ['회원', '회원명', '이름', '성함', '성명', 'name', 'member'],
    date: ['날짜', '일자', '수업일', '운동일', '일시', 'date'],
    ex: ['운동', '종목', '운동명', '종목명', '동작', 'exercise'],
    w: ['무게', '중량', '무게(kg)', '중량(kg)', 'kg', 'weight'],
    r: ['횟수', '반복', '반복수', '회', '횟수(회)', 'reps', 'rep'],
    sets: ['세트', '세트수', 'sets', 'set'],
    note: ['메모', '비고', '특이사항', '코멘트', 'note', 'memo'],
    part: ['부위', 'part']
  };
  function hkey(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function splitLine(line, sep) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur === '') q = true;
      else if (c === sep) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(function (x) { return x.trim(); });
  }
  // 날짜 글자를 그날 낮 12시 시각으로. 읽지 못하면 null
  L.parseDate = function (v, now) {
    v = String(v == null ? '' : v).trim(); if (!v) return null;
    var y, mo, d, m;
    if ((m = v.match(/^(\d{4})\s*[-.\/년]\s*(\d{1,2})\s*[-.\/월]\s*(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{2})\s*[-.\/]\s*(\d{1,2})\s*[-.\/]\s*(\d{1,2})(?!\d)/))) { y = 2000 + (+m[1]); mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{4})(\d{2})(\d{2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{1,2})\s*[\/.월]\s*(\d{1,2})\s*일?(?!\d)/))) {
      // 연도가 없으면 올해로 보고, 그 날짜가 아직 오지 않았으면 지난해로 본다
      var n = new Date(now || Date.now()); y = n.getFullYear(); mo = +m[1]; d = +m[2];
      if (new Date(y, mo - 1, d, 12).getTime() > n.getTime() + 86400000) y--;
    }
    else if (/^\d{5}(\.\d+)?$/.test(v) && +v > 30000 && +v < 60000) {
      // 엑셀 날짜 번호(1900년 기준 일수)
      var t = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000);
      y = t.getUTCFullYear(); mo = t.getUTCMonth() + 1; d = t.getUTCDate();
    }
    else return null;
    if (!(y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    var dt = new Date(y, mo - 1, d, 12, 0, 0, 0);
    if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt.getTime();
  };
  function numList(v) {
    v = String(v == null ? '' : v).trim(); if (!v) return [];
    return v.split(/[\/,\-~\s]+/).map(function (x) { return U.num(String(x).replace(/[^0-9.]/g, '')); }).filter(function (x) { return x != null && x >= 0; });
  }
  // 표(첫 줄이 칸 이름) → { rows, bad, miss, cols }. 탭·쉼표로 나뉜 글을 읽는다.
  L.parseTable = function (text, now) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (x) { return x.trim(); });
    var res = { rows: [], bad: [], miss: [], cols: {}, lines: Math.max(0, lines.length - 1) };
    if (!lines.length) { res.miss = ['날짜', '운동']; return res; }
    var sep = lines[0].indexOf('\t') >= 0 ? '\t' : lines[0].indexOf(';') >= 0 && lines[0].indexOf(',') < 0 ? ';' : ',';
    var head = splitLine(lines[0], sep).map(hkey), ix = {};
    Object.keys(COLS).forEach(function (k) {
      for (var i = 0; i < head.length; i++) if (COLS[k].indexOf(head[i]) >= 0) { ix[k] = i; break; }
    });
    res.cols = ix;
    if (ix.date == null) res.miss.push('날짜');
    if (ix.ex == null) res.miss.push('운동');
    if (res.miss.length) return res;
    var lastMember = '', lastDate = null;
    for (var n = 1; n < lines.length; n++) {
      var c = splitLine(lines[n], sep);
      var get = function (k) { return ix[k] == null ? '' : (c[ix[k]] || ''); };
      var name = get('ex');
      // 병합한 칸처럼 회원·날짜가 빈 줄은 윗줄 값을 잇는다
      var member = get('member') || lastMember, at = get('date') ? L.parseDate(get('date'), now) : lastDate;
      if (get('member')) lastMember = get('member');
      if (!name) { if (get('date') && at) lastDate = at; continue; }
      if (!at) { res.bad.push({ n: n + 1, why: get('date') ? '날짜를 읽지 못함' : '날짜 없음', text: lines[n].slice(0, 60) }); continue; }
      lastDate = at;
      var rawR = get('r'), ws = numList(get('w')), rs = numList(rawR), sets = parseInt(String(get('sets')).replace(/[^0-9]/g, ''), 10) || 0;
      var cnt = Math.max(ws.length, rs.length, sets, 1);
      if (cnt > 20) cnt = 20;
      var list = [];
      for (var i = 0; i < cnt; i++) {
        var w = ws.length ? ws[Math.min(i, ws.length - 1)] : null, r = rs.length ? rs[Math.min(i, rs.length - 1)] : null;
        list.push({ w: w > 0 ? w : null, r: r > 0 ? r : null, done: true });
      }
      if (!list.some(function (x) { return x.w != null || x.r != null; })) { res.bad.push({ n: n + 1, why: '무게·횟수 없음', text: lines[n].slice(0, 60) }); continue; }
      res.rows.push({ member: member.trim(), at: at, name: name.slice(0, 40), sets: list, unit: /초/.test(rawR) ? 'sec' : /분/.test(rawR) ? 'min' : '', note: get('note').slice(0, 200), part: get('part') });
    }
    return res;
  };
  function shash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  // 읽은 줄을 이 앱의 자료 꼴로. fallbackMember = 표에 회원 칸이 없을 때 쓸 이름
  L.tableToDump = function (rows, fallbackMember, now) {
    now = now || Date.now();
    var members = {}, sessions = {}, skipped = 0;
    (rows || []).forEach(function (r) {
      var mn = String(r.member || fallbackMember || '').trim();
      if (!mn) { skipped++; return; }
      var mk = shash(mn), m = members[mk] || (members[mk] = { id: 'imp_m_' + mk, name: mn.slice(0, 30), phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: now, consent: null, nextPlan: null, imp: true });
      var sid = 'imp_' + mk + '_' + U.ymd(r.at);
      var s = sessions[sid] || (sessions[sid] = {
        id: sid, memberId: m.id, status: 'done', imp: true, startAt: r.at, endAt: r.at, planMin: 0, extraMin: 0, no: null, tot: null,
        trainer: '', branch: '', endedBy: 'import', rec: false, tx: [], memos: [], feel: '', pain: '', entries: [],
        coaching: '', cond: '', homework: '', summary: '', tnote: '', next: null, uncertain: [], aiState: '', edited: {}, confirm: null,
        createdAt: now, updatedAt: now, doneAt: now
      });
      var x = L.matchExercise(r.name), exact = x && U.norm(x.n) === U.norm(r.name);
      s.entries.push({
        id: 'e' + shash(sid + '|' + s.entries.length + '|' + r.name), name: exact ? x.n : r.name,
        part: exact ? x.p : (L.PARTS.indexOf(r.part) >= 0 ? r.part : '기타'), unit: r.unit || (exact ? x.u : 'rep'),
        sets: r.sets, note: r.note || '', src: 'import'
      });
    });
    return {
      app: 'ngpt', ver: 1, kind: 'migrate', at: new Date(now).toISOString(), skipped: skipped,
      data: { members: Object.keys(members).map(function (k) { return members[k]; }), sessions: Object.keys(sessions).map(function (k) { return sessions[k]; }), inbody: [], ledger: [] }
    };
  };

  // ---------- 받아쓰기 비교(설정 → 마이크): 같은 글을 읽은 녹음 하나를 여러 엔진에 보내 견준다 ----------
  // 소리 내어 읽을 글. 맞혀야 하는 말(운동 이름, 무게, 횟수, 세트)은 채점할 때 글에서 찾아 쓴다.
  L.CMP_TEXTS = [
    { k: 'legs', n: '하체', t: '오늘은 하체부터 하겠습니다. 스쿼트 이십 킬로로 열두 개씩 세 세트 할게요. 내려갈 때 무릎이 안으로 모이지 않게 해 주세요. 다음은 레그 익스텐션 삼십오 킬로로 열다섯 개 갑니다. 마지막으로 힙 쓰러스트 육십 킬로 열 개 두 세트 하고 마칠게요.' },
    { k: 'back', n: '등·어깨', t: '이번에는 랫풀다운 삼십 킬로로 열두 개 네 세트 하겠습니다. 어깨를 내리고 팔꿈치를 옆구리 쪽으로 당기세요. 다음은 시티드 로우 이십오 킬로로 열다섯 개 세 세트입니다. 덤벨 숄더프레스는 칠 킬로로 열 개만 할게요. 허리가 꺾이지 않게 배에 힘 주세요.' },
    { k: 'chest', n: '가슴·코어', t: '벤치프레스 사십 킬로로 여덟 개 네 세트 갑니다. 날개뼈를 모으고 천천히 내려오세요. 덤벨 플라이 육 킬로로 열다섯 개 세 세트 할게요. 집에서는 플랭크 삼십 초씩 세 번 해 주세요. 다음 시간에는 데드리프트를 해 보겠습니다.' },
    { k: 'like', n: '수업처럼(길게)', t: '안녕하세요, 오늘 컨디션 어떠세요? 물 한 잔 드시고 천천히 시작할게요. 먼저 스쿼트 이십 킬로로 열두 개, 세 세트 갑니다. 하나, 둘, 셋, 넷, 다섯. 좋아요, 허리 펴고 시선은 앞에. 이번에는 랫풀다운 삼십오 킬로로 열다섯 개, 네 세트 할게요. 어깨 내리고, 팔꿈치는 옆구리 쪽으로. 다음은 불가리안 스플릿 스쿼트, 칠 킬로 들고 한쪽에 여덟 개씩 두 세트. 덤벨 숄더프레스는 육 킬로로 열 개, 세 세트만 할게요. 마지막으로 플랭크 사십오 초 두 번 버텨 볼게요. 숨 참지 마시고, 조금만 더. 수고하셨어요. 집에서 런지 스무 개씩 세 세트 해 오시고, 다음 시간은 금요일 저녁 일곱 시에 봬요.' },
    { k: 'quiet', n: '말없이(음악만)', t: '', d: '아무 말도 하지 말고 음악과 주변 소리만 녹음하세요. 45초가 지나면 저절로 끝납니다. 엔진이 하지 않은 말을 지어내는지 봅니다. 아무것도 적지 않아야 맞습니다.' },
    { k: 'free', n: '자유롭게 말하기', t: '', d: '수업하듯이 하고 싶은 말을 해 보세요. 2분까지 녹음합니다. 읽을 글이 없어 점수는 매기지 않고, 받아쓴 글만 나란히 보여 줍니다.' }
  ];
  // 비교할 수 있는 엔진. usd = 소리 1시간 값(달러), free = 돈을 내지 않고 쓸 수 있는 만큼
  // 받아쓰기 엔진. id 는 서버의 STT_ENG 와 같다. 2026년 12월 24일에 확인한 공개 가격이다.
  // co = 소리가 가는 회사, usd = 소리 1시간 값, mo = 한 달에 50분 수업 500개일 때의 값(충전 수수료와 요금제 값을 더함), day = 무료로 하루에 받아쓸 수 있는 50분 수업 수
  // free = 무료로 쓸 수 있는 만큼, on = 켜는 방법(서버 안내 문서의 말과 같게), wav = 폰의 녹음 형식을 받지 않아 WAV 로 바꿔 보내야 하는 엔진
  L.STT_ENG = [
    { id: 'turbo', n: 'Groq turbo', co: 'Groq', d: 'Groq 의 두 엔진 가운데 빠르고 싼 쪽', usd: 0.04, mo: 17, day: 2, free: '무료로 하루 2수업쯤(골프 앱과 나눠 씀)', on: 'GROQ_API_KEY' },
    { id: 'large', n: 'Groq large-v3', co: 'Groq', d: 'Groq 의 두 엔진 가운데 더 정확한 쪽', usd: 0.111, mo: 46, day: 2, free: '무료로 하루 2수업쯤', on: 'GROQ_API_KEY' },
    { id: 'cf', n: 'Cloudflare Whisper', co: 'Cloudflare', d: '말이 없는 구간을 잘라 내고 받아쓰는 엔진', usd: 0.031, mo: 18, day: 4, free: '무료로 하루 4수업쯤', on: 'AI 연결(가입과 열쇠 없음)' },
    { id: 'gemini', n: 'Google Gemini', co: 'Google', d: '구글의 받아쓰기 엔진', usd: 0.19, mo: 79, day: 0, free: '시험은 무료지만 받은 소리를 구글이 제품 개선에 쓸 수 있음', on: 'GEMINI_API_KEY(무료로 만듦)' },
    { id: 'mai', n: 'Microsoft MAI 2.5', co: 'Microsoft', d: '한국어 대화 시험에서 틀린 글자가 가장 적었던 엔진', usd: 0.1, mo: 44, day: 0, free: '', till: '2026년 12월 31일까지의 행사 값이고, 그 뒤의 값은 아직 발표되지 않았습니다', on: 'OPENROUTER_API_KEY(5달러 충전)', wav: true },
    { id: 'scribe', n: 'ElevenLabs Scribe v3', co: 'ElevenLabs', d: '말한 사람을 나눠 주는 엔진', usd: 0.2, mo: 88, day: 0, free: '', on: 'OPENROUTER_API_KEY 또는 ELEVENLABS_API_KEY' },
    { id: 'gpt', n: 'OpenAI gpt-transcribe', co: 'OpenAI', d: 'OpenAI 의 받아쓰기 엔진', usd: 0.27, mo: 119, day: 0, free: '', on: 'OPENROUTER_API_KEY(5달러 충전)' }
  ];
  // 받아쓰기 업체가 밝힌 한도(서버가 'ASPH:1800' 처럼 알린다)를 화면에 쓸 말로. 모르는 것이면 빈 글
  L.sttLim = function (v) {
    var m = /^([A-Z]{3,5}):(\d+)$/.exec(String(v == null ? '' : v)), n = m ? Number(m[2]) : 0, k = n ? m[1] : '';
    var len = n >= 3600 ? Math.round(n / 360) / 10 + '시간' : Math.round(n / 60) + '분';
    return k === 'ASPH' ? '한 시간에 소리 ' + len + '까지' : k === 'ASPD' ? '하루에 소리 ' + len + '까지' : k === 'RPD' ? '하루에 ' + n + '번까지' : k === 'RPM' ? '1분에 ' + n + '번까지' : k === 'CFDAY' ? '하루에 소리 3시간 반쯤까지' : '';
  };
  // 엔진마다 다르게 적는 것(20킬로·이십 키로·20kg, 12회·열두 개, 영어로 적은 이름)을 한 가지로 맞춘 글
  var CMP_EN = [[/bulgarian\s?(?:split\s?)?squats?/g, '불가리안 스플릿 스쿼트'], [/squats?/g, '스쿼트'], [/lunges?/g, '런지'], [/leg\s?extensions?/g, '레그 익스텐션'], [/hip\s?thrusts?/g, '힙 쓰러스트'], [/lat\s?pull[\s-]?downs?/g, '랫풀다운'], [/seated\s?rows?/g, '시티드 로우'],
    [/dumb\s?bell\s?shoulder\s?press(?:es)?/g, '덤벨 숄더프레스'], [/shoulder\s?press(?:es)?/g, '숄더프레스'], [/bench\s?press(?:es)?/g, '벤치프레스'], [/dumb\s?bell\s?(?:fly|flies|flyes)/g, '덤벨 플라이'], [/dead\s?lifts?/g, '데드리프트'], [/planks?/g, '플랭크']];
  function cmpText(t) {
    var s = L.koNum(t).toLowerCase();
    CMP_EN.forEach(function (p) { s = s.replace(p[0], p[1]); });
    return s.replace(/(\d)\s?(?:킬로그램|키로그램|킬로|키로|킬러|kg|㎏|kilos?)/g, '$1kg').replace(/(\d)\s?(?:회(?!원)|번|reps?)/g, '$1개').replace(/(\d)\s?(?:셋트|sets?)/g, '$1세트')
      .replace(/(^|[\s,.])(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열)(?=[\s,.]|$)/g, function (m, a, w) { return a + (w === '열' ? 10 : NAT_ONE[w]); });
  }
  // 글 → 운동 이름과 "숫자+단위"를 말한 차례대로
  function cmpToks(text) {
    var ix = spokenIdx(mentionIdx(cmpText(text)), []), out = [], until = 0, re = /(\d+)(kg|개|세트|초|분)/g, m;
    listMentions(ix, []);   // 이름 첫머리 표(_exHead)를 만들어 둔다
    Object.keys(ix.starts).map(Number).sort(function (a, b) { return a - b; }).forEach(function (p) {
      var c = p < until ? [] : _exHead[ix.n.substr(p, 2)] || [];
      for (var i = 0; i < c.length; i++) if (ix.n.substr(p, c[i].k.length) === c[i].k) { out.push({ at: p, k: c[i].k, t: c[i].n, ex: true }); until = p + c[i].k.length; break; }
    });
    while ((m = re.exec(ix.n))) out.push({ at: m.index, k: m[0], t: m[1] + (m[2] === 'kg' ? '킬로' : m[2]) });
    return { n: ix.n, toks: out.sort(function (a, b) { return a.at - b.at; }) };
  }
  // 두 줄(글자나 토막의 줄)이 차례대로 얼마나 같은가. eq(i, j) = 같은가. 같은 것끼리 짝지은 표를 돌려준다
  function pairUp(n, m, same) {
    var t = [], i, j, a = [], b = [];
    for (i = 0; i <= n; i++) { t.push([]); for (j = 0; j <= m; j++) t[i].push(!i || !j ? 0 : same(i - 1, j - 1) ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1])); }
    for (i = n, j = m; i && j;) { if (same(i - 1, j - 1) && t[i][j] === t[i - 1][j - 1] + 1) { a[i - 1] = b[j - 1] = true; i--; j--; } else if (t[i - 1][j] >= t[i][j - 1]) i--; else j--; }
    return { n: t[n][m], a: a, b: b };
  }
  // 한 글을 다른 글로 고치는 데 필요한 글자 수(빠짐·더함·바뀜)
  function editDist(x, y) {
    var p = [], i, j, r;
    for (j = 0; j <= y.length; j++) p.push(j);
    for (i = 1; i <= x.length; i++) { r = [i]; for (j = 1; j <= y.length; j++) r.push(Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))); p = r; }
    return p[y.length];
  }
  // 읽은 글(a)에 없는 말이 여덟 글자 넘게 더 붙은 곳(지어낸 말, 옆에서 나온 노랫말)의 글. a, b = mentionIdx 의 결과.
  // 세 글자 넘게 이어 맞은 곳 사이마다 늘어난 글자 수를 본다: 낱말을 잘못 적은 곳은 길이가 거의 그대로라 걸리지 않는다
  function cmpMade(a, b) {
    var p = pairUp(a.n.length, b.n.length, function (i, j) { return a.n[i] === b.n[j]; }), out = [], i = 0, j = 0, i0 = 0, j0 = 0, run = 0;
    function cut(ie, je) { if (je - j0 - (ie - i0) >= 8) out.push(b.s.slice(b.pos[j0], b.pos[je - 1] + 1)); }
    while (i < a.n.length || j < b.n.length) {
      if (p.a[i] && p.b[j]) { i++; j++; if (++run === 3) cut(i - 3, j - 3); if (run >= 3) { i0 = i; j0 = j; } }
      else { run = 0; if (i < a.n.length && !p.a[i]) i++; else j++; }
    }
    cut(i, j);
    return out;
  }
  // 채점. want = 읽은 글, got = 받아쓴 글.
  // items: 맞혀야 하는 말마다 {t, ok, as} · hit/total · extra: 글에 없는데 받아쓴 운동 이름과 숫자, 그런 것이 들지 않은 지어낸 말 한 토막 · acc: 글자 정확도(%)
  // as = 수업 정리가 그 운동으로 알아듣는 오타("랩풀다운", "스커트"). 맞힌 것으로 센다
  L.cmpScore = function (want, got) {
    var a = cmpToks(want), b = cmpToks(got), p = pairUp(a.toks.length, b.toks.length, function (i, j) { return a.toks[i].k === b.toks[j].k; });
    var pair = b.toks.filter(function (x, i) { return p.b[i]; }), n = 0, near = 0;
    // 앞뒤로 맞힌 말 사이에서, 다른 운동 이름이나 숫자에 걸치지 않은 글자만 견준다
    function close(k, lo, hi) {
      for (var t = 0; t < 2; t++) for (var len = k.length - 1; len <= k.length + 1; len++) for (var q = lo; len > 1 && q + len <= hi; q++) {
        var w = b.n.substr(q, len);
        if (similar(w, k, t ? 0.8 : 0.9) && !b.toks.some(function (x) { return q < x.at + x.k.length && x.at < q + len; })) return w;
      }
      return '';
    }
    var items = a.toks.map(function (x, i) {
      if (p.a[i]) { n++; return { t: x.t, ok: true }; }
      var as = x.ex ? close(x.k, n ? pair[n - 1].at + pair[n - 1].k.length : 0, n < pair.length ? pair[n].at : b.n.length) : '';
      if (as) near++;
      return as ? { t: x.t, ok: true, as: as } : { t: x.t, ok: false };
    });
    return {
      items: items, hit: p.n + near, total: a.toks.length,
      extra: b.toks.filter(function (x, i) { return !p.b[i]; }).map(function (x) { return x.t; })
        .concat(cmpMade(mentionIdx(cmpText(want)), mentionIdx(cmpText(got))).filter(function (x) { return !cmpToks(x).toks.length; }).map(function (x) { return '“' + (x.length > 24 ? x.slice(0, 22) + '…' : x) + '”'; })),
      acc: a.n.length ? Math.max(0, Math.round((1 - editDist(a.n, b.n) / a.n.length) * 100)) : 0
    };
  };

  // 여러 번 비교한 점수를 엔진마다 모은다. runs = [{at, k: 읽은 글, r: {엔진: [맞힌 말, 맞혀야 하는 말, 읽지 않은 말, 글자 정확도, 걸린 시간]}}]. 말없이 녹음한 것(k: 'quiet')은 [적은 글자 수]
  // 나중에 켠 엔진이나 그때 답하지 못한 엔진은 듣지 못한 녹음이 있다. 조용한 데서 읽은 것이 한쪽에만 더해지면 견줄 수 없으므로, 같은 녹음을 함께 들은 엔진끼리 그 녹음들로만 센다.
  // → { rows: {엔진: {n, hit, total, extra, acc, q: 말없이 녹음한 횟수, qBad: 그때 말을 지어낸 횟수}}, n: 함께 들은 횟수, out: {함께 들은 것이 모자라 뺀 엔진: 들은 횟수} }
  L.cmpSum = function (runs) {
    var has = function (x, id) { return Array.isArray(x.r[id]); }, all = [], best = null, out = { rows: {}, n: 0, out: {} };
    runs = runs.filter(function (x) { return x && x.r; });
    var read = runs.filter(function (x) { return x.k !== 'quiet'; });
    runs.forEach(function (x) { Object.keys(x.r).forEach(function (id) { if (has(x, id) && all.indexOf(id) < 0) all.push(id); }); });
    // 엔진을 많이 견주되 함께 들은 녹음도 있어야 한다: 엔진 수 × 함께 들은 횟수(세 번까지만 침)가 가장 큰 묶음, 같으면 엔진이 많은 쪽. 새로 켠 엔진은 거의 두 번째 녹음부터 표에 들어온다
    for (var m = 1; m < (1 << all.length); m++) {
      var set = all.filter(function (id, i) { return m & (1 << i); }), n = read.filter(function (x) { return set.every(function (id) { return has(x, id); }); }).length, v = set.length * Math.min(n, 3);
      if (n && (!best || v > best.v || (v === best.v && (set.length > best.set.length || (set.length === best.set.length && n > best.n))))) best = { set: set, n: n, v: v };
    }
    all.forEach(function (id) {
      var o = { n: 0, hit: 0, total: 0, extra: 0, acc: 0, q: 0, qBad: 0 }, k = read.filter(function (x) { return has(x, id); }).length;
      if (best && best.set.indexOf(id) < 0 && k) { out.out[id] = k; return; }
      runs.forEach(function (x) {
        if (!has(x, id)) return;
        var v = x.r[id];
        if (x.k === 'quiet') { o.q++; if (v[0] > 0) o.qBad++; return; }
        if (!best.set.every(function (b) { return has(x, b); })) return;
        o.n++; o.hit += v[0]; o.total += v[1]; o.extra += v[2]; o.acc += v[3];
      });
      if (o.n) o.acc = Math.round(o.acc / o.n);
      out.rows[id] = o;
    });
    out.n = best ? best.n : 0;
    return out;
  };
  // l = 점수가 높은 차례로 놓은 엔진들의 {hit, total, extra}. 맨 위와 견주어 우연으로도 벌어질 만큼만 뒤진 엔진까지 돌려준다.
  // 실력이 같은 엔진끼리도 맞힐 말 34개(세 번 읽음)에서 3개쯤, 136개에서 7개쯤은 벌어진다. 그만큼을 차이로 치지 않는다
  L.cmpTop = function (l) {
    var v = function (x) { return x.hit - x.extra; }, m = l.length ? Math.max(4, Math.round(0.7 * Math.sqrt(l[0].total))) : 0;
    return l.filter(function (x) { return v(l[0]) - v(x) < m; });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
  NG.F = NG.F || {}; NG.F.logic = '2.3.0';   // 이 파일이 어느 판인지(index.html 이 견준다). 늘 맨 끝에 둔다
})(typeof window !== 'undefined' ? window : globalThis);
