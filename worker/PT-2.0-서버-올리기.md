# PT 수업일지 2.0 — 서버(워커) 올리기 (약 5분)

대상 파일: `worker/golf-pt-storage-worker.js` (지금 쓰는 `golf-pt-storage` 워커 그대로, 새 워커를 만들지 않습니다)

> 이 파일에는 **비밀키가 없습니다**(키는 Cloudflare 시크릿에만 있음). 그대로 복사·배포해도 안전합니다.
> 서버를 먼저 올려도, 앱을 먼저 올려도 됩니다. 어느 쪽이 먼저여도 지금 앱과 새 앱이 모두 동작합니다.

---

## 1. 서버에서 바뀌는 것

- **받아쓰기 엔진 추가 (PT 앱만)**: ElevenLabs Scribe → Groq `whisper-large-v3` → Groq `whisper-large-v3-turbo` 순서로 시도합니다. 운동 이름 힌트 문장을 더 이상 엔진에 보내지 않습니다(조용한 구간에 "랫풀다운" 같은 이름이 지어내지던 원인). `whisper-large-v3` 의 사용 한도가 찬 경우에는 `turbo` 로 넘기지 않고 잠시 뒤 다시 시도하게 합니다. 골프 앱이 쓰는 `turbo` 한도를 PT 녹음이 쓰지 않게 하기 위해서입니다.
- **AI 모델 추가 (PT 앱만)**: Claude Opus 5.6 · Opus 5.5 · Sonnet 5.6 · Haiku 5.5. 로그인한 PT 앱만 쓸 수 있습니다.
- **AI 답을 나눠서 보내기 (PT 앱만)**: 긴 수업은 AI 정리에 1~3분이 걸릴 수 있습니다. 그동안 연결이 끊기지 않도록 AI 가 쓰는 대로 앱에 바로 전달합니다. 서버는 내용을 만지지 않고 그대로 넘기므로 Cloudflare 무료 요금제의 처리 한도에 걸리지 않습니다(같은 실행 환경에서 재어 확인).
- **확인용 주소 추가**: `/__ver` (서버가 새 버전인지, 어떤 엔진이 켜졌는지 보여 줌. 키 값은 나오지 않음)
- **골프 앱 경로는 그대로입니다.** 골프 앱이 보내는 받아쓰기·AI 정리 요청은 예전과 똑같이 처리됩니다(같은 Groq 모델, 같은 골프 용어 사전, 같은 하루 한도). 예전 워커와 새 워커에 같은 요청을 넣어 결과가 같은지 비교하는 테스트(`node tests/pt/worker.test.mjs`)로 확인했습니다.

---

## 2. 올리는 방법 — Cloudflare 대시보드로 붙여넣기 (`STT-재배포.md` 와 같은 방법)

1. 새 워커 코드 열기 → 전체 선택(Ctrl+A) → 복사(Ctrl+C):
   - **PR 을 합치기 전**(앱 2.0 이 아직 올라가기 전)에는 이 주소:
     ```
     https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/claude/modest-bell-cf213h/worker/golf-pt-storage-worker.js
     ```
   - **PR 을 합친 뒤**에는 이 주소:
     ```
     https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/main/worker/golf-pt-storage-worker.js
     ```
   - 맞는 파일인지 확인: 복사한 글에서 `2026122201` 을 찾아(Ctrl+F) 나오면 새 코드입니다. 안 나오면 예전 코드이니 주소를 다시 봅니다.
2. **dash.cloudflare.com** 로그인 → **Workers & Pages** → **golf-pt-storage** 클릭.
3. **되돌릴 때를 위해 먼저 적어 둡니다**: **Deployments** 탭 → 맨 위(지금 쓰는) 배포의 **날짜·시각**과 버전 번호를 적거나 화면을 찍어 둡니다. 이것이 "예전 서버"입니다.
4. 우측 상단 **Edit code** → 편집기에서 Ctrl+A 로 기존 코드 전체 선택 → 붙여넣기(Ctrl+V) 로 교체.
5. **Deploy**(배포) 클릭.

---

## 3. 새로 넣는 값은 하나 — `ELEVENLABS_API_KEY` (선택)

**키 값은 채팅·문서·코드 어디에도 적지 말고 Cloudflare 화면에만 붙여 넣으세요.**

키 만들기:
1. **elevenlabs.io** → 로그인 → **Developers** → **API Keys** → 새 키 만들기.
2. 권한은 **Speech to Text 만** 켭니다(다른 권한은 끕니다).
3. 결제 수단 등록 또는 크레딧 충전이 필요합니다(없으면 받아쓰기 요청이 거절되고, 그때는 자동으로 Groq 로 넘어갑니다).

키 넣기:
1. Cloudflare → **Workers & Pages** → **golf-pt-storage** → **Settings** → **Variables and Secrets** → **Add**.
2. **Type: Secret**, 이름 `ELEVENLABS_API_KEY`, 값 칸에 키를 붙여 넣고 저장 → **Deploy**.

참고: 키를 넣어도, 새 동의서(ElevenLabs 가 적힌 판)에 서명하지 않은 회원의 수업은 예전처럼 Groq 로만 받아씁니다. 회원이 새 동의서에 서명하면 그때부터 Scribe 를 씁니다.

---

## 4. 확인

1. 브라우저에서 `<워커 주소>/__ver` 를 엽니다. 예: `https://golf-pt-storage.ceo-fc9.workers.dev/__ver`
   - `"rev":2026122201` 이 보이면 새 서버입니다. `"stream":true` 도 함께 보여야 합니다.
   - 키를 넣었다면 `"engines":["scribe","groq"]`, 넣지 않았다면 `"engines":["groq"]` 입니다.
2. PT 앱 → **설정** → **연결 확인** 에서 받아쓰기·AI 가 준비됨으로 나오는지 봅니다.
3. 골프 앱에서 수업 녹음 1번 → 받아쓰기와 AI 일지 정리가 예전처럼 되는지 봅니다.

---

## 5. 새 키를 넣지 않아도 됩니다

`ELEVENLABS_API_KEY` 없이 이 파일만 올려도 PT 앱은 한 단계 좋은 Groq 모델(`whisper-large-v3`, 힌트 문장 없음)로 받아쓰고, 새 AI 모델로 정리합니다. 키는 나중에 넣어도 됩니다.

다만 이때는 PT 받아쓰기가 모두 Groq 한도 안에서 돌아갑니다. 수업이 몰려 한도가 차면 글로 바뀌는 시간이 늦어질 수 있습니다(녹음은 휴대폰에 남아 있고 앱이 다시 시도합니다).

---

## 6. 선택 설정값 (안 넣으면 기본값)

| 이름 | 기본값 | 뜻 |
|---|---|---|
| `PT_STT_DAILY_CAP` | 3000 | PT 앱 받아쓰기 하루 최대 횟수 (골프 앱 한도와 따로 셈) |
| `PT_AI_DAILY_CAP` | 600 | PT 앱 새 AI 모델 하루 최대 횟수 (골프 앱 한도와 따로 셈) |
| `PT_AI_MODELS` | 네 모델 모두 | PT 앱에 허용할 새 AI 모델. 쉼표로 구분. 예: `claude-opus-5-6,claude-sonnet-5-6` |
| `PT_AI_MAX_TOKENS` | 32000 | AI 정리 1회의 최대 출력 길이(토큰). AI 가 생각하는 분량도 포함되므로 너무 줄이면 정리가 중간에 잘립니다 |
| `PT_SCRIBE_MODEL` | `scribe_v3` | ElevenLabs 받아쓰기 모델 이름 |

넣는 곳은 3번과 같습니다(Settings → Variables and Secrets → Add). 이 다섯 가지는 비밀값이 아니므로 Type 은 Text 로 둡니다.

---

## 7. 대략 비용 (추정)

- 받아쓰기: 50분 수업 1회 약 $0.2 (ElevenLabs Scribe 기준, 추정)
- AI 정리: 수업 1회 약 $0.3 (Claude Opus 5.6 기준, 추정. Sonnet 5.6 을 고르면 그 절반쯤)

실제 금액은 수업 길이·말의 양에 따라 달라집니다. 새 서버는 AI 사용량을 달러로도 기록하며, PT 앱의 사용량 화면에 표시됩니다(나눠서 보낸 답의 사용량은 앱이 받은 뒤 서버에 알려 줍니다).

---

## 8. 되돌리기

골프 앱이나 PT 앱에 문제가 생기면:

1. Cloudflare → **Workers & Pages** → **golf-pt-storage** → **Deployments** 를 엽니다.
2. **"2. 올리는 방법"에서 적어 둔 날짜·시각의 배포**(새 코드를 붙여넣기 전의 배포)를 찾아 **Rollback** 을 누릅니다.
   - **목록의 "바로 전 배포"를 누르면 안 됩니다.** 키나 설정값을 넣고 저장할 때마다 배포가 하나씩 더 생깁니다. 그래서 바로 전 배포는 "키만 없는 새 서버"일 수 있습니다.
   - 적어 두지 않았다면, 새 코드를 붙여넣은 날짜·시각보다 앞선 배포 가운데 가장 최근 것을 고릅니다.
3. **되돌아갔는지 확인합니다**: 브라우저에서 `<워커 주소>/__ver` 를 엽니다. `"rev":2026122201` 이 **안 보이고** `{"error":"not found"}` 같은 오류 글이 나오면 예전 서버입니다. `"rev":2026122201` 이 아직 보이면 새 서버가 그대로 돌고 있는 것이니, 더 앞선 배포를 골라 다시 합니다.

예전 서버로 돌아가면 새 PT 앱은 예전 방식으로 계속 동작합니다. `ELEVENLABS_API_KEY` 는 지우지 않아도 됩니다(예전 서버는 이 값을 쓰지 않음). 나중에 새 서버를 다시 올릴 때는 위의 "4. 확인"을 다시 하고, `"engines"` 에 `"scribe"` 가 없으면 키를 다시 넣습니다.
