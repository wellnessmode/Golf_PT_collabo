# 인바디 자동 업로드 (3호점 공용 PC)

3호점 공용 PC에서 인바디를 재면, 그 결과가 피티앤골프 앱의 회원 인바디 기록으로 자동으로 들어갑니다.

## 흐름

1. 인바디 기계 → 공용 PC의 인바디 프로그램(LookinBody120)
2. LookinBody120이 측정마다 결과를 CSV 파일로 정해진 폴더에 저장
3. 이 프로그램이 그 폴더를 10초마다 보고 새 측정만 골라 앱 서버로 보냄
4. 앱에서
   - 번호가 같은 회원이 1명: 그 회원의 인바디 기록에 바로 들어감
   - 번호가 같은 회원이 여럿: 그중 이름까지 같은 1명에게 바로 들어감
   - 번호로 못 찾음: 이름이 같은 회원이 1명이고 앱에 그 회원 연락처가 비어 있으면 바로 들어감
   - 그 밖의 경우(번호·이름 모두 맞는 회원이 없음, 이름은 같은데 앱 연락처가 다른 번호): 앱 왼쪽 메뉴의 [인바디 대기함]으로 감

## 회원 연결 규칙

- 인바디 측정 때 ID 칸(또는 휴대폰 칸)에 회원의 휴대폰 번호를 넣습니다. 하이픈은 있어도 없어도 됩니다.
- 앱 회원 정보의 연락처와 숫자가 같으면 같은 사람으로 봅니다. 기록 보관 동의 기록은 따로 확인하지 않습니다(2026-12-18 대표님 지시).
- 대기함으로 가는 것은 넣을 회원을 정할 수 없는 경우뿐입니다. 앱의 회원 연락처를 고치면 다음 측정부터 바로 들어갑니다.

## 설치 (공용 PC에서 한 번)

준비물: Node.js LTS (https://nodejs.org), 이 폴더(agent/inbody) 전체

3호점(InBody270, LookinBody120 5.4)은 측정 한 번에 `C:\LookinBody120\EMR\CSV` 에 `회원번호_검사일시.csv` 파일이 하나씩 생깁니다.
칸 이름 앞에 번호가 붙은 영어 칸("15. Weight", "33. SMM (Skeletal Muscle Mass)" 등), EUC-KR 글자이며 그대로 읽습니다
(columns 설정 필요 없음, tests/inbody_agent.test.js 로 확인). config.sample.json 은 이 폴더와 앱 서버 주소·공개 키로 채워져 있습니다.

1. Node.js LTS 설치.
2. 이 폴더를 공용 PC에 복사(예: `C:\GolfPT\inbody`).
3. 인바디_설치_자동시작.bat 더블클릭. config.json 이 없으면 config.sample.json 을 복사해 만들고,
   PC를 켤 때마다 창 없이 실행되게 등록한 뒤 바로 실행합니다.
4. 다음 인바디 측정 1건 뒤 이 폴더의 inbody-agent.log 에 "회원 기록" 또는 "대기함" 줄이 생기는지 확인.

다른 매장·다른 폴더라면 config.json 의 watchDir 을 고칩니다(경로의 \ 는 \\ 로 두 번).
서버 잠금(worker/supabase_lock.sql)을 켠 뒤에는 STAFF_TOKEN 에 직원 토큰을 넣어야 올라갑니다.
칸을 못 읽는 CSV 는 `node inbody-agent.js --test "CSV파일경로"` 로 확인합니다. 서버에 보내지 않고 읽은 칸과 최근 측정 5건을 보여 줍니다.
칸이 (없음)으로 나오면 config.json 의 columns 에 실제 칸 이름을 적습니다. 예:
`"columns": {"w": "Weight(kg)", "smm": "SMM", "datetime": "Test Date"}`
(항목 이름: datetime, date, time, id, name, phone, w, smm, bfm, pbf, bmi, bmr, vfl, score)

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
