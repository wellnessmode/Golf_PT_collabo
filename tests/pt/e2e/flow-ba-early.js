#!/usr/bin/env node
/* BA) 앱을 서버보다 먼저 올린 날, AI 전용 서버(golf-pt-ai)가 이미 올라가 있을 때: 그 서버(worker/golf-pt-ai-worker.js)는 받은 모델을 가리지 않고 그대로 넘긴다.
 * 받아쓰기는 옛 길로, 정리와 다음 수업 계획은 그날부터 새 모델로 간다. */
'use strict';
require('./lib').flow('ba-early', '앱만 먼저 올린 날, AI 전용 서버가 올라가 있을 때: 받아쓰기는 옛 길, 정리는 새 모델', { mode: 'legacy', aiHost: 'pass' }, (t) => require('./lesson')(t, true, true));
