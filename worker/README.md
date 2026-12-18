# R2 워커에 Claude 프록시 넣기

음성 세션카드 AI 정리를 **키 노출 없이** 쓰는 가장 안전한 방법.
Anthropic 키가 **Cloudflare 시크릿에만** 저장되고, 브라우저·git 어디에도 안 남습니다.
모든 기기(프로/트레이너 폰·아이패드)가 키 입력 없이 공유합니다.

## 동작
```
앱  ──POST {R2_WORKER_URL}/claude  (헤더: X-API-Key = 기존 R2 키)
                       │
                       ▼
   워커 (env.ANTHROPIC_API_KEY 주입) ──▶ api.anthropic.com
```

## 1단계 — 워커에 키 시크릿 등록 (한 번만)
로컬에서 워커 폴더 들어가서:
```bash
wrangler secret put ANTHROPIC_API_KEY
# 프롬프트 뜨면 sk-ant-... 붙여넣고 엔터
```
> Cloudflare 대시보드로도 가능: Workers & Pages → 해당 워커 → Settings → Variables and Secrets → **Add secret** → 이름 `ANTHROPIC_API_KEY`, 값 `sk-ant-...`

## 2단계 — 워커 코드에 `/claude` 추가
`worker/claude-proxy.js` 의 **A) 블록**을 기존 워커 `fetch` 핸들러 맨 위에 붙이고,
`corsHeaders` 헬퍼(**B**)가 없으면 추가. 그리고 배포:
```bash
wrangler deploy
```
> `env.R2_API_KEY` 는 기존 워커가 X-API-Key 검증에 쓰는 변수명으로 맞추세요.

## 3단계 — 앱 설정 켜기
`config.js`:
```js
AI_VIA_WORKER: true,   // false → true
```
커밋·푸시 (키 아니라서 push 차단 안 됨).

## 4단계 — 확인
배포 후 터미널에서:
```bash
curl -X POST https://golf-pt-storage.ceo-fc9.workers.dev/claude \
  -H "X-API-Key: <기존 R2 키>" \
  -H "Content-Type: application/json" \
  -d '{"model":"claude-haiku-4-5","max_tokens":20,"messages":[{"role":"user","content":"핑(퐁이라고만)"}]}'
```
`"text":"퐁"` 나오면 성공. 이제 앱에서 세션 종료 시 자동으로 워커 경유 정리됩니다.

## 폴백 순서 (앱이 자동 처리)
1. `AI_VIA_WORKER=true` → 워커 프록시 (권장)
2. 워커 실패 / 미설정 → 기기에 입력한 localStorage 키 (🤖 AI 정리 설정)
3. 둘 다 없음 → 앱 내장 로컬 엔진 (무료, 항상 동작)

→ 어느 경우에도 앱은 멈추지 않습니다.

## 비용
Claude Haiku 4.5 단가(입력 100만 토큰당 $1, 출력 $5) 기준, 코드로 계산한 50분 레슨 1회 정리 상한(재시도 제외):
- 피티앤골프 앱: 입력 약 9천~1만9천 토큰, 출력 최대 2,600 → 최대 약 $0.032
- PT 앱: 입력 약 1만~2만1천 토큰, 출력 최대 4,096 → 최대 약 $0.041 (JSON 복구 호출이 붙으면 약 $0.066)
실제 사용량은 저장 서버가 `/claude` 응답의 usage 를 R2 `__meta/aiuse/<KST 날짜>.json` 에 앱별·PT 사용자별로 쌓고,
PT 앱 최현승 계정의 설정 → 로그인 → AI 사용량에서 봅니다. 청구 기준은 Anthropic 콘솔입니다.
콘솔에서 사용량 알람/한도 걸어두면 안전합니다.

## PT 앱 로그인 (`/pt-auth`, `/pt-ib`, `/pt-usage`)
- 계정은 오경석·이하은·최현승·이상렬 네 개(코드에 고정). 비밀번호 해시는 R2 `__meta/ptacct/<0~3>.json`, 토큰 서명 열쇠는 `__meta/ptkey.json`(처음 한 번 저절로 생성).
- PT 로그인 처음 비밀번호는 없습니다. 각자 처음 로그인할 때 이름을 누르고 자기 비밀번호(6자 이상)를 정합니다. 잊으면 최현승 계정이 앱 설정에서 초기화합니다.
- 시크릿 `PT_INIT_PW`는 넣지 않아도 됩니다(넣어 두면 예전처럼 처음 비밀번호로 동작).
- 선택 변수 `PT_AUTH_DAILY_CAP`(기본 300): 하루 로그인 시도 상한.
- `/pt-ib`: 로그인 토큰(`X-PT-Token`)으로 인바디 연결 코드 목록(최대 6개)을 읽고 더하고 뺍니다.
- `/pt-usage`: 최근 31일 AI 사용량. 관리 키 또는 최현승 토큰만.
- 피티앤골프 앱이 쓰는 경로·응답은 바뀌지 않습니다.

## AI 정리 모델 (/claude)

- 기본 허용 모델: `claude-haiku-4-5`, `claude-sonnet-5-5`. 환경 변수 `AI_MODELS`(쉼표 목록)를 넣으면 그 목록만 허용한다. Sonnet 을 쓰려면 대시보드에 `AI_MODELS` 가 없거나 `claude-sonnet-5-5` 가 들어 있어야 한다.
- 골프 앱은 `config.js` 의 `ANTHROPIC_MODEL`(Haiku 4.5)을 그대로 쓴다. PT 앱만 `PT_ANTHROPIC_MODEL`(Sonnet 5.5)을 쓴다.
- Sonnet 5.5 요청은 워커가 temperature·마지막 assistant(첫머리 지정)를 빼고 `thinking: {type: "between_tools"}`(생각 끔)를 붙여 보낸다. 응답은 글 블록만 남겨 돌려준다.
- Sonnet 이 400·거절(refusal)·연결 실패면 같은 요청을 원래 모양 그대로 Haiku 4.5 로 한 번 더 보낸다. 하루 한도는 1회만 센다.
- 사용량 기록(`__meta/aiuse/<날짜>.json`)에 모델별(`models`)과 추정 금액(`ud`, 백만분의 1달러, 모델 단가 적용)을 함께 남긴다.
