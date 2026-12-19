# vendor/mediapipe

자세 자동 판별(js/app_swing.js)이 쓰는 자세 추정 프로그램. 앱과 같은 주소에서 내려받도록 저장소에 그대로 넣어 둔다(외부 CDN 을 거치지 않음).

| 파일 | 출처 | 버전 |
|---|---|---|
| vision_bundle.js | npm `@mediapipe/tasks-vision` 의 `vision_bundle.js` (끝의 sourceMappingURL 줄만 뺌) | 1.5.0 |
| wasm/vision_wasm_internal.js · .wasm | 같은 패키지의 `wasm/` | 1.5.0 |
| pose_landmarker_full.task | MediaPipe Pose Landmarker (full, float16) 모델 | 2026-12-20 내려받음 |
| LICENSE · NOTICE | 같은 패키지 (Apache-2.0) | 1.5.0 |

버전을 올릴 때는 세 파일(vision_bundle.js, wasm 두 개)을 같은 버전으로 함께 바꾼다.
