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
- 안드로이드를 모르는 순수한 코드라 컴퓨터에서 시험하는 것: `Engine` 끊김과 이어짐 · `Store` 1분 조각과 장부 · `Alerts` 언제 알릴지 · `Places` 여는 주소.
- 워치로 보내는 쪽은 `Recorder.watchers` 에 붙인다. 녹음하는 동안 1초마다, 상태가 바뀌면 바로 불린다.

## 녹음이 이어지게 하는 방법

- 녹음은 **앱이 화면에 있을 때만 켤 수 있다**(안드로이드의 규칙). 켠 뒤에는 앱을 닫아도 이어진다.
- 보통 녹음 앱에는 마이크를 빼앗기지 않는다(안드로이드 11부터). 통화와 동영상 촬영에는 빼앗긴다. 끝나면 스스로 잇고, 앱을 열면 바로 되찾는다.
- 막혀 있는 동안 들어오는 빈 소리는 저장하지 않는다. 몇 번째 샘플이 몇 시에 들어왔는지는 `marks` 에 남는다.
- 녹음기가 통째로 꺼지면 시스템이 되살리거나 1분 30초 알람이 울려 사람에게 알린다. 화면에 없는 채로는 마이크를 다시 켤 수 없어, 앱을 열었을 때 웹 앱이 이어 붙인다.
- 다시 알리는 때는 앞의 알림에서 1분을 넘긴다. 요즘 안드로이드는 같은 앱의 알림이 1분 안에 또 오면 소리와 진동을 스스로 약하게 한다.
- 블루투스 마이크는 고를 수 없다. 통화용 길로만 소리가 들어와 받아쓰기에 맞지 않는다. USB 수신기와 유선 마이크는 스스로 먼저 고른다.

## 웹 앱이 알아야 할 것

- **앱이 화면에서 사라지면 웹 화면은 곧 잠든다.** 웹뷰가 하는 일이라 앱이 막지 못한다. 처음에는 시계가 1초에 한 번, 조금 뒤 1분에 한 번으로 느려지고, 그 다음에는 통째로 멈춘다(통째로 멈추는 때: 요즘 웹뷰 1분, 옛 웹뷰 5분). 그동안의 소식은 다시 보일 때 한꺼번에 온다. 수업 중에 무엇을 해 두려고 하지 말고, `visible` 이나 `front` 에서 `state` 를 물어 밀린 것을 하면 된다.
- 약속에 없는 값을 더 준다. 쓰지 않아도 된다: `S` 의 `mic` `until` `endAt` `note`, `list` 의 `end` `startAt` `endAt`, `info` 의 `batFree` `sdk` `web`.
- 저장 공간이 모자라면 `cut:'err'`, `note:'disk'` 이다. 자리가 생기면 스스로 잇는다.
- `free` 는 1분 조각이 통째로 지나가야 지운다. 돌려주는 `kept` 가 넣은 `off` 보다 작을 수 있다.
- `pack` 으로 줄인 파일의 앞에는 0.13초의 빈 소리가 붙는다(압축 방식의 성질). 뒤는 잘리지 않는다.
- `info().bat` 이 `limited` 이면 꼭 알려야 한다. 안드로이드 16에서는 화면 밖으로 나간 지 4초 만에 녹음이 멈춘다(`cut:'perm'`).
- 웹뷰에는 `navigator.share`, 웹 푸시, 웹 알림이 없다. 공유는 다리의 `share` 로, 알림은 앱이 한다.

## 만들기와 시험

`native/android`, `native/shared` 아래를 고쳐 올리면 GitHub Actions 의 `Native Android (build & test)` 가 만들고 가상 폰(안드로이드 14 · 16)에서 시험한다. 여기에 Gradle 9.9.4 와 자바 21을 쓴다.
커밋 설명(맨 위 커밋)에 넣는 말로 더 고른다.

| 말 | 더 하는 시험 |
|---|---|
| `[long]` | 50분 녹음(안드로이드 14 · 16) |
| `[wide]` | 다른 판(안드로이드 10~13 · 15 · 16의 뒤 판 · 17) |

- `keep` 홈 · 다른 앱 · 화면 끔 · 잠든 폰 · 밀어서 닫기 동안 저장된 샘플 수를 폰의 시계와 견준다.
- `cut` 전화 · 다른 녹음 앱 · 마이크 끄기 · 프로세스 죽이기 · 시각 알림.
- `page` 허용 묻기 · 바깥 링크 · 창 · 자판 · 뒤로 · 인터넷 없음 · 파일 · 공유 · 재워진 웹 화면 · 진짜 주소.
- `old` 웹뷰가 오래된 가상 폰(안드로이드 10~12): 안내 화면과, 화면을 거치지 않고 부리는 녹음기.
- 잰 값은 모두 기록 끝의 `==== … 통과 … 실패 …` 아래에 찍힌다. 화면 그림은 기록에 글자로 들어 있다(`native/tools/fromlog.py`).
- 컴퓨터만으로: `gradle :app:testDebugUnitTest`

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
