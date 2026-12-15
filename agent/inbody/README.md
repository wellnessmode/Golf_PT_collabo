# 인바디 자동 업로드 (3호점 공용 PC)

3호점 공용 PC에서 인바디를 재면, 그 결과가 피티앤골프 앱의 회원 인바디 기록으로 자동으로 들어갑니다.

## 흐름

1. 인바디 기계 → 공용 PC의 인바디 프로그램(LookinBody120)
2. LookinBody120이 측정마다 결과를 CSV 파일로 정해진 폴더에 저장
3. 이 프로그램이 그 폴더를 10초마다 보고 새 측정만 골라 앱 서버로 보냄
4. 앱에서
   - 번호가 맞는 회원이 1명이고 그 회원의 기록 보관 동의가 있으면: 회원의 인바디 기록에 바로 들어감
   - 그 밖의 경우: 앱 왼쪽 메뉴의 [인바디 대기함]에 쌓이고, 담당 프로·트레이너가 회원을 골라 [넣기]

이름만 같다고 넣지 않습니다. 동명이인에게 남의 몸 정보가 들어가는 일을 막기 위해서입니다.

## 회원 연결 규칙

- 인바디 측정 때 ID 칸(또는 휴대폰 칸)에 회원의 휴대폰 번호를 넣습니다. 하이픈은 있어도 없어도 됩니다.
- 앱 회원 정보의 연락처와 숫자가 같으면 같은 사람으로 봅니다.
- 처음 재는 회원은 대기함으로 갑니다. 담당자가 한 번 넣으면(이때 기록 보관 동의가 함께 기록됨) 다음부터는 바로 들어갑니다.
- 앱에서 직접 첫 기록을 입력할 때도 동의 체크가 있어야 저장됩니다.

## 설치 (공용 PC에서 한 번)

준비물: Node.js LTS (https://nodejs.org), 이 폴더(agent/inbody) 전체

1. LookinBody120 설정에서 측정 결과를 CSV로 자동 저장하도록 켜고, 저장 폴더를 정합니다.
   (메뉴 이름은 버전마다 다를 수 있습니다. 인바디 고객센터에 "LookinBody120 CSV 자동 저장 폴더 설정"을 물어보면 됩니다.)
   3호점(InBody270, LookinBody120 5.4)은 측정 한 번에 `회원번호_검사일시.csv` 파일이 하나씩 생기고,
   칸 이름 앞에 번호가 붙은 영어 칸("15. Weight", "33. SMM (Skeletal Muscle Mass)" 등), EUC-KR 글자입니다.
   이 형식은 그대로 읽습니다(columns 설정 필요 없음, tests/inbody_agent.test.js 로 확인).
2. 이 폴더의 config.sample.json 을 복사해 config.json 을 만들고 채웁니다.
   - SUPABASE_URL, SUPABASE_ANON_KEY: 타석 PC의 agent/config.json 과 같은 값
   - STAFF_TOKEN: 서버 잠금(supabase_lock.sql)을 켜 둔 경우에만, 직원 토큰
   - watchDir: 1번에서 정한 CSV 저장 폴더 (경로의 \ 는 \\ 로 두 번)
3. 시험: 명령 프롬프트에서 이 폴더로 가서
   `node inbody-agent.js --test "CSV파일경로"`
   서버에 아무것도 보내지 않고, 어느 칸을 체중·골격근량 등으로 읽었는지와 최근 측정 5건을 보여 줍니다.
   칸이 (없음)으로 나오면 config.json 의 columns 에 실제 칸 이름을 적습니다. 예:
   `"columns": {"w": "Weight(kg)", "smm": "SMM", "datetime": "Test Date"}`
   (항목 이름: datetime, date, time, id, name, phone, w, smm, bfm, pbf, bmi, bmr, vfl, score)
4. 인바디_설치_자동시작.bat 더블클릭. PC를 켤 때마다 창 없이 실행됩니다.

처음 켤 때 폴더에 이미 있던 옛 측정은 올리지 않습니다. 옛 측정까지 올리려면 처음 켜기 전에 config.json 의 processExisting 을 true 로 둡니다.

## 확인과 중지

- 기록: 이 폴더의 inbody-agent.log (올린 날짜·체중·회원 기록/대기함 여부, 오류)
- 시작 실패: node-crash.log
- 중지: 인바디_중지.bat (이 프로그램만 멈춤, 타석 프로그램 등 다른 것은 그대로)
- 자동 실행 끄기: 시작프로그램 폴더(Win+R → shell:startup)의 GolfPT-InBody 바로가기 삭제

## 하는 일과 안 하는 일

- 인바디 프로그램 폴더는 읽기만 합니다. 파일을 지우거나 바꾸지 않습니다.
- 한 번 보낸 측정은 다시 보내지 않습니다(state.json). 앱에서 고치거나 지운 기록을 되돌려 쓰지 않습니다.
- 회원 기록에는 이름·전화번호를 싣지 않습니다. 대기함에는 이름과 번호 끝 4자리만 남깁니다.
- 앱 서버 구조(표)는 바꾸지 않습니다. 기존 assessments, reports 표를 씁니다.

## 저장 형식 (개발용)

- 회원 기록: assessments, item_key = 'inbody_ab<측정키>', result = '인바디', note = 기록 JSON(js/app_inbody.js 와 같은 형식, src 'auto')
- 대기함: reports, id = 'ibx_<측정키>', member_id = 'inbody_inbox', content.type = 'inbody_pending'
- 측정키: ID·이름·번호·날짜·시간·체중·골격근량·체지방률로 만든 해시 16자리
