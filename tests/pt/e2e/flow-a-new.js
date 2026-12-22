#!/usr/bin/env node
/* A) 새 워커(Scribe 키 있음)에서 수업 하나를 처음부터 회원 리포트까지. */
'use strict';
require('./lib').flow('a-new', '새 워커: 녹음 → 정리 → 맞음/아님 → 확정 → 회원 리포트', { mode: 'scribe' }, (t) => require('./lesson')(t, false));
