# 갤럭시 앱 (PT 수업일지)

웹 화면(`pt/`)을 그대로 띄우고 **녹음만 폰이 직접** 한다. 화면을 꺼도, 다른 앱을 써도, 앱을 밀어서 닫아도 이어서 녹음한다.
웹과의 약속은 [`native/README.md`](../README.md), 트레이너 폰에 넣는 순서는 [`올리기.md`](올리기.md).

| 자리 | 내용 |
|---|---|
| `app/` | 폰 앱. 안드로이드 10(API 29)부터. 쓰는 라이브러리는 androidx 의 `core` 와 `webkit` 둘뿐이다 |
| `wear/` | 갤럭시워치 앱(지금은 자리만) |
| `rival/` | 시험에만 쓰는 "다른 녹음 앱". 폰에 까는 묶음에는 들어가지 않는다 |
| `tools/` | 가상 폰 시험 `emulator.sh` `emu.py` `mic.py` · 만든 파일 검사 `apkcheck.py` · 정식판 만들기 `release.sh` |

## 짜임

프로세스가 둘이다. 무거운 웹 화면이 꺼져도 녹음은 따로 산다.

- **화면 쪽**: `MainActivity` 웹뷰 하나 · `Bridge` 웹과 말하기 · `Outside` 밖으로 열기와 저장 · `Packer` 소리 줄이기 · `RecClient` 녹음기 부르기. 소리 파일은 여기서 바로 읽는다.
- **녹음기(`:rec`)**: `RecService` 마이크를 쓰는 앞면 서비스 · `Recorder` 이어 주는 곳 · `MicSource` 마이크 · `Notes` 알림 · `Watchdog` 꺼졌는지 보는 알람.
- 안드로이드를 모르는 순수한 코드라 컴퓨터에서 시험하는 것: `Engine` 끊김과 이어짐 · `Store` 1분 조각과 장부 · `Alerts` 언제 알릴지 · `MicPick` 어느 마이크로 · `Places` 여는 주소.
- 워치로 보내는 쪽은 `Recorder.watchers` 에 붙인다. 녹음하는 동안 1초마다, 상태가 바뀌면 바로 불린다.

## 녹음이 이어지게 하는 방법

- 녹음은 **앱이 화면에 있을 때만 켤 수 있다**(안드로이드의 규칙). 켠 뒤에는 앱을 닫아도 이어진다.
- 보통 녹음 앱에는 마이크를 빼앗기지 않는다. 통화와 동영상 촬영에는 빼앗긴다. 끝나면 스스로 잇고, 앱을 열면 바로 되찾는다. (안드로이드 10에는 '빼앗지 말라'는 부탁이 없어, 같은 대접을 받는 동영상 찍기용 길로 녹음한다.)
- 막혀 있는 동안 들어오는 빈 소리는 저장하지 않는다. 몇 번째 샘플이 몇 시에 들어왔는지는 `marks` 에 남는다.
- 누가 마이크를 가져갔는지는 폰이 조금 늦게 알려 준다. 까닭(`cut`)은 0.5초까지 지켜보고 정한다.
- 녹음기가 통째로 꺼지면 시스템이 되살리거나 1분 30초 알람이 울려 사람에게 알린다. 화면에 없는 채로는 마이크를 다시 켤 수 없어, 앱을 열었을 때 웹 앱이 이어 붙인다. 녹음 중에 마이크 허용을 거두어도 이렇게 된다(폰이 앱을 통째로 끈다).
- 블루투스 마이크는 고를 수 없다. 통화용 길로만 소리가 들어와 받아쓰기에 맞지 않는다. USB 수신기와 유선 마이크는 스스로 먼저 고른다.
- 꽂혀 있는데 켜지지 않거나 아무것도 주지 않는 마이크에는 매달리지 않는다. 뺐다 꽂을 때까지 폰 마이크로 녹음한다(`label` 과 `ext` 가 실제로 쓰는 마이크를 말한다).

## 알림

- '녹음이 멈췄습니다'와 '소리가 들어오지 않습니다'는 **알람**으로 보낸다. 폰이 스스로 약하게 하지 않고, 방해 금지여도 알람을 허용해 두었으면 울린다. 폰을 무음이나 진동으로 둔 것은 그대로 따른다.
- 통화하는 동안에는 폰이 진동 없이 짧은 신호음만 낸다. 막을 길이 없다.
- 다시 알리는 때는 앞의 알림에서 1분을 넘긴다. 요즘 안드로이드는 같은 앱의 알림이 1분 안에 또 오면 약하게 한다.
- 끊김 알림은 워치로도 넘어가게 둔다. 늘 떠 있는 `PT 수업 녹음 중` 은 폰에만 둔다(워치 앱이 따로 보인다).

## 웹 앱이 알아야 할 것

- **앱이 화면에서 사라지면 웹 화면은 곧 잠든다.** 웹뷰가 하는 일이라 앱이 막지 못한다. 처음에는 시계가 1초에 한 번, 조금 뒤 1분에 한 번으로 느려지고, 그 다음에는 통째로 멈춘다(통째로 멈추는 때: 요즘 웹뷰 1분, 옛 웹뷰 5분). 그동안의 소식은 다시 보일 때 한꺼번에 온다. 수업 중에 무엇을 해 두려고 하지 말고, `visible` 이나 `front` 에서 `state` 를 물어 밀린 것을 하면 된다.
- 옛 웹뷰(115판까지)에서는 Play 서비스가 스스로 다시 켜질 때 화면 쪽이 함께 꺼지는 일이 있다. 녹음은 이어지고, 앱을 열면 웹 화면이 보던 주소(`#/…`)로 새로 열린다. 메모리가 모자라 폰이 화면 쪽을 껐을 때도 같다.
- `info().mic` 이 `no` 인 것은 물어도 창이 뜨지 않는다는 뜻이다(두 번 거절했거나 폰 설정에서 끔). '이번만 허용'이 끝난 것은 `ask` 다.
- 약속에 없는 값을 더 준다. 쓰지 않아도 된다: `S` 의 `mic` `until` `endAt` `note`, `list` 의 `end` `startAt` `endAt`, `info` 의 `batFree` `sdk` `web`.
- 저장 공간이 모자라면 `cut:'err'`, `note:'disk'` 이다. 자리가 생기면 스스로 잇는다.
- 소리에 1초가 넘는 빈틈이 생기면 `cut` 이 없었어도 `back` 표시가 붙는다. 그보다 짧은 것은 표시하지 않아 시각이 1초 안에서 어긋날 수 있고, 10분마다의 `sync` 표시에서 맞춰진다.
- `free` 는 1분 조각이 통째로 지나가야 지운다. 돌려주는 `kept` 가 넣은 `off` 보다 작을 수 있다.
- `pack` 으로 줄인 파일의 앞에는 0.13초의 빈 소리가 붙는다(압축 방식의 성질). 뒤는 잘리지 않는다.
- `info().bat` 이 `limited` 이면 꼭 알려야 한다. 안드로이드 16에서는 화면 밖으로 나간 지 4초 만에 녹음이 멈춘다(`cut:'perm'`).
- 웹뷰는 모든 요청에 앱 이름을 붙인다(`X-Requested-With`). 끌 수 없지만, 저장 서버의 허락 목록에 없어도 막히지 않는다. 시험에 쓰는 흉내 서버는 이 머리말을 못 본 척해야 한다.
- 웹뷰에는 `navigator.share`, 웹 푸시, 웹 알림이 없다. 공유는 다리의 `share` 로, 알림은 앱이 한다.

## 만들기와 시험

`native/android`, `native/shared` 아래를 고쳐 올리면 GitHub Actions 의 `Native Android (build & test)` 가 만들고 가상 폰(안드로이드 14 · 16)에서 시험한다. 여기에 Gradle 9.9.4 와 자바 21을 쓴다.
커밋 설명(맨 위 커밋)에 넣는 말로 더 고른다.

| 말 | 더 하는 시험 |
|---|---|
| `[long]` | 50분 녹음(안드로이드 14 · 16) |
| `[wide]` | 다른 판(안드로이드 10~13 · 15 · 16의 뒤 판 · 17) |
| `[app]` | 진짜 수업일지 화면(`pt/`)으로 수업 두 개를 끝까지(`native/e2e`, 화면을 5분 끈 수업과 그 사이에 화면 쪽이 꺼진 수업) |

- `keep` 홈 · 다른 앱 · 화면 끔 · 잠든 폰 · 밀어서 닫기 동안 저장된 샘플 수를 폰의 시계와 견준다. 끝으로 폰의 소리 서버를 껐다 켜고, 유선 마이크를 꽂고 뺀다(가상 폰의 소리 장치 목록에 하나 적어 넣는다. 열리는 것과 열리지 않는 것 둘 다).
- `cut` 전화 · 다른 녹음 앱 · 마이크 끄기 · 프로세스 죽이기 · 시각 알림.
- `page` 허용 묻기 · 이번만 허용 · 허용 거두기 · 바깥 링크 · 창 · 자판 · 뒤로 · 인터넷 없음 · 파일 · 공유 · 다른 주소의 서버 부르기 · 시스템이 화면을 새로 만듦 · 재워진 웹 화면 · 진짜 주소.
- `old` 웹뷰가 오래된 가상 폰(안드로이드 10~12): 안내 화면과, 화면을 거치지 않고 부리는 녹음기.
- 잰 값은 모두 기록 끝의 `==== … 통과 … 실패 …` 아래에 찍힌다. 화면 그림은 기록에 글자로 들어 있다(`native/tools/fromlog.py`).
- 컴퓨터만으로: `gradle :app:testDebugUnitTest`

어느 시험이 어떤 소리를 쓰는가: 이어짐은 모두 **진짜 마이크 길**로 녹음해 저장된 샘플 수로 가른다. 가상 폰의 마이크는 빈 소리만 주므로, `keep` 과 `old` 에서는 에뮬레이터에 1초마다 '딱' 소리를 넣고(`mic.py`) 그것이 녹음에 1초 간격으로 남았는지도 적는다(에뮬레이터가 소리를 건너뛰는 때가 있어 합격을 가르는 데는 쓰지 않는다). 한 샘플도 빠지지 않는지와 크기 값(`lv` `pk` `rms`)은 `cut` 끝에서 **앱이 만든 시험용 소리**로 본다.

시험판(`.trial`)은 이름만 다르고 정식판과 똑같이 줄이고 다듬어 만든다. 시험용 주소와 시험용 소리는 시험판에만 들어 있고, 정식판에 없다는 것을 `apkcheck.py` 가 매번 본다.

## 판 번호

`gradle.properties` 의 `ngpt.version`(사람이 보는 번호)과 `ngpt.build`(스토어가 보는 번호). 스토어에 올릴 때는 `NGPT_BUILD` 로 앞의 것보다 큰 수를 준다. 워치 앱은 같은 수에 1,000,000 을 더해 쓴다(한 앱 안에서 번호가 겹치면 안 된다).
구글은 2026년 8월 31일부터 새로 올리는 폰 앱에 `targetSdk 36` 을 요구한다. 해마다 하나씩 오른다.

## 서명

- 열쇠는 저장소에 없다. 만드는 컴퓨터의 환경 변수로만 받는다: `NGPT_KEYSTORE`(파일 자리) `NGPT_KEYSTORE_PASSWORD` `NGPT_KEY_ALIAS`(안 적으면 `upload`) `NGPT_BUILD`.
- `bash native/android/tools/release.sh` 가 정식판을 만들고 서명을 확인한다. 작업 흐름은 매번 버리는 열쇠로 이것을 돌려 본다.
- 시험판은 만들 때마다 서명이 달라, 새 시험판을 깔려면 앞의 것을 지워야 한다.
- **스토어에 올릴 파일을 만드는 단추는 아직 없다.** 대표님이 비밀값 두 개(`NGPT_KEYSTORE_B64` `NGPT_KEYSTORE_PASSWORD`)를 넣은 뒤 아래를 `.github/workflows/native-android-release.yml` 로 넣으면 된다. 사람이 눌러야만 돈다.

```yaml
name: Native Android (스토어에 올릴 파일 만들기)
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  release:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v5
        with: { distribution: temurin, java-version: '21' }
      - uses: gradle/actions/setup-gradle@v6
        with: { gradle-version: '9.9.4', cache-provider: basic }
      - name: 만들고 서명하기
        env:
          KEY: ${{ secrets.NGPT_KEYSTORE_B64 }}
          NGPT_KEYSTORE_PASSWORD: ${{ secrets.NGPT_KEYSTORE_PASSWORD }}
          NGPT_BUILD: ${{ github.run_number }}
        run: |
          export NGPT_KEYSTORE="$RUNNER_TEMP/upload.p12"; trap 'rm -f "$NGPT_KEYSTORE"' EXIT
          (umask 077; printf %s "$KEY" | base64 -d > "$NGPT_KEYSTORE")
          bash native/android/tools/release.sh
      - uses: actions/upload-artifact@v4
        with:
          name: app-release
          path: native/android/app/build/outputs/bundle/release/app-release.aab
          retention-days: 7
```
