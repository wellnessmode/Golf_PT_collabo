#!/usr/bin/env node
/* B) 같은 수업을 지금 배포된 옛 워커에서. 앱이 먼저 올라가고 워커가 나중에 올라가는 동안에도 끝까지 되어야 한다. */
'use strict';
require('./lib').flow('b-legacy', '옛 워커: 같은 수업이 끝까지 된다', { mode: 'legacy' }, (t) => require('./lesson')(t, true));
