# 인바디 자동 업로드 (지점 공용 PC)

지점 공용 PC에서 인바디를 재면, 그 결과가 앱의 회원 인바디 기록으로 자동으로 들어갑니다.

| 지점 | 보내는 곳 | 설정 파일 |
|---|---|---|
| 피티앤골프(3호점) | 피티앤골프 앱 + PT 수업일지 앱 | config.json(골프) + config.pt.json(PT) |
| 피티샵(1호점) | PT 수업일지 앱 | config.json 하나(config.pt-shop.sample.json 을 복사) |

PT 수업일지 앱으로 보내는 방법은 아래 "PT 수업일지 앱으로 보내기"에 있습니다.

## 흐름

1. 인바디 기계 → 공용 PC의 인바디 프로그램(LookinBody120)
2. LookinBody120이 측정마다 결과를 CSV 파일로 정해진 폴더에 저장
3. 이 프로그램이 그 폴더를 10초마다 보고 새 측정만 골라 앱 서버로 보냄
4. 앱에서
   - 번호가 맞는 회원이 1명이고 그 회원의 기록 보관 동의가 있으면: 회원의 인바디 기록에 바로 들어감
   - 그 밖의 경우: 앱 왼쪽 메뉴의 [인바디 대기함]에 쌓이고, 담당 프로·트레이너가 회원을 골라 [넣기]

이름만 같다고 넣지 않습니다. 동명이인에게 남의 몸 정보가 들어가는 일을 막기 위해서입니다.

## PT 수업일지 앱으로 보내기

1. 설정 파일의 PT_INBOX 가 "new" 이면, 프로그램이 처음 켤 때 지점 연결 코드(NGIB1. 로 시작하는 한 줄)를 만들어
   설정 파일과 이 폴더의 PT앱_인바디_연결코드.txt 에 적습니다.
2. 측정마다 이름·번호·측정값을 그 코드의 열쇠로 암호화해(AES-256-GCM) 저장 서버의 pti/<상자 이름>.json 한 파일에 더합니다.
   서버에는 암호문만 있고, 열쇠는 이 PC 설정 파일과 코드를 넣은 트레이너 폰에만 있습니다. 상자에는 최근 60일, 최대 300건만 둡니다.
3. 트레이너는 PT 앱 → 설정 → 인바디 자동 받기 → 연결 코드에 그 한 줄을 붙여 넣습니다(폰마다 한 번, 지점 3곳까지).
4. PT 앱이 상자를 받아 풀고, 휴대폰 번호가 같은 회원이 1명이고 그 회원이 건강 관련 내용 기록에 동의했으면 인바디 기록에 넣습니다.
   나머지는 PT 앱 오늘 화면의 인바디 대기함에 모이고(이름·번호 끝 4자리·측정 시각만 보임), 트레이너가 회원을 골라 넣습니다.

확인: `node inbody-agent.js --pt-check` (상자를 읽어 건수와 마지막 쓰기 시각만 보여 줌)
저장 서버(worker/golf-pt-storage-worker.js)가 pti/ 를 받는 버전이어야 합니다. 옛 버전이면 로그에 "받은편지함 쓰기 400 … 워커를 새 코드로 배포했는지 확인"이 남습니다.
연결 코드가 새면 그 코드로 이 지점 측정값을 읽을 수 있습니다. 코드를 바꾸려면 설정 파일의 PT_INBOX 를 "new" 로 고치고 다시 켠 뒤, 트레이너 폰에 새 코드를 넣습니다(옛 상자는 더 쓰지 않음).

## 회원 연결 규칙 (피티앤골프 앱)

- 인바디 측정 때 ID 칸(또는 휴대폰 칸)에 회원의 휴대폰 번호를 넣습니다. 하이픈은 있어도 없어도 됩니다.
- 앱 회원 정보의 연락처와 숫자가 같으면 같은 사람으로 봅니다.
- 처음 재는 회원은 대기함으로 갑니다. 담당자가 한 번 넣으면(이때 기록 보관 동의가 함께 기록됨) 다음부터는 바로 들어갑니다.
- 앱에서 직접 첫 기록을 입력할 때도 동의 체크가 있어야 저장됩니다.

## 설치 — 피티샵(1호점) 공용 PC

1. Node.js LTS 설치(https://nodejs.org).
2. 피티샵 설치 묶음(인바디_자동업로드_피티샵.zip)을 풀어 공용 PC에 둡니다(예: `C:\NationalGym\inbody`).
   묶음의 config.sample.json 은 PT 앱으로만 보내는 설정입니다.
   (저장소 폴더를 그대로 쓸 때는 config.pt.sample.json 을 지우고 config.pt-shop.sample.json 을 config.json 으로 복사합니다.)
3. 인바디_설치_자동시작.bat 더블클릭. config.json 이 생기고, 잠시 뒤 PT앱_인바디_연결코드.txt 가 생깁니다.
4. CSV 저장 폴더가 `C:\LookinBody120\EMR\CSV` 가 아니면 인바디_중지.bat → config.json 의 watchDir 수정 → 설치 bat 다시 실행.
5. 그 코드를 피티샵 트레이너 폰의 PT 앱에 넣고, 인바디 1건을 재서 PT 앱에 들어오는지 확인합니다.

## 피티앤골프(3호점) 공용 PC — PT 앱 보내기 추가

이미 설치한 PC 에서:
1. 인바디_중지.bat 실행(30초 안에 멈춤).
2. 새 inbody-agent.js, 인바디_설치_자동시작.bat, config.pt.sample.json 을 설치 폴더에 덮어씁니다. config.json 과 state.json 은 그대로 둡니다.
3. 인바디_설치_자동시작.bat 더블클릭. config.pt.json 이 생기고 다시 켜집니다. 골프 앱으로 보내는 것은 전과 같습니다.
4. PT앱_인바디_연결코드.txt 의 코드를 피티앤골프에서 PT 수업을 하는 트레이너 폰에 넣습니다.
이미 처리한 옛 측정은 PT 앱으로 보내지 않습니다. 다음 측정부터 갑니다.

## 설치 — 피티앤골프(3호점) 처음 설치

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
