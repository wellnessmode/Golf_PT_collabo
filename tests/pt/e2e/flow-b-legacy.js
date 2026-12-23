#!/usr/bin/env node
/* B) 앱을 서버보다 먼저 올린 날: 저장 서버는 옛 워커이고 AI 전용 서버(golf-pt-ai)는 올라가 있지 않다(2026-12-15 에 확인한 실제 모습).
 * 비어 있는 주소는 다른 사이트에서 부른 것을 허락하지 않으므로 화면에서는 끊긴 것과 같다. 예전 받아쓰기와 예전 모델로 끝까지 되어야 한다. */
'use strict';
require('./lib').flow('b-legacy', '앱만 먼저 올린 날, AI 전용 서버가 비어 있을 때: 예전 받아쓰기·예전 모델로 끝까지', { mode: 'legacy', aiHost: 'down' }, (t) => require('./lesson')(t, true));
