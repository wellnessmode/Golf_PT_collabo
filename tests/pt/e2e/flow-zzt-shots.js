#!/usr/bin/env node
/* ZZT) 수업 중에 찍은 사진·영상이 가는 곳: 정리하면 그때 하던 운동에 저절로 들어가고, 모르는 것은 수업 사진으로 남는다 · 눌러서 운동을 고르거나 도로 뺀다 ·
 *      운동을 빼거나 확인하지 않은 채 확정해도 사진은 지워지지 않고 수업 사진으로 남는다 · 회원의 리포트와 운동일지에도 그대로 보인다 */
'use strict';
const D = require('./data'), H = require('./shots-lib');
require('./lib').flow('zzt-shots', '수업 사진이 가는 곳', { mode: 'scribe' }, async (t) => {
  const { page, ok, eq, step } = t, now = Date.now(), MIN = 60000, AT = now - 5 * 3600000, RID = 'e2eTestRid0123456789shots1', K = (s, n) => 'ptm/e2eMediaTok00007/' + s + '/' + n;
  const TX = ['안녕하세요. 오늘도 잘 부탁드립니다. 바벨 스쿼트 20킬로로 12개씩 3세트 할게요. 하나 둘 셋. 좋아요.', '무릎 방향 좋습니다. 하나 둘 셋 넷.', '이번에는 런지 맨몸으로 10개씩 2세트 할게요. 하나 둘 셋.', '마지막으로 플랭크 40초씩 2세트 갈게요. 버티세요.'];
  const n = (w, r, c) => Array.from({ length: c }, () => ({ w, r })), SQ = D.ex({ name: '바벨 스쿼트', part: '하체', said_as: '바벨 스쿼트', quote: '바벨 스쿼트 20킬로로 12개씩 3세트 할게요', seg: 1, sets: n(20, 12, 3) }), LU = D.ex({ name: '런지', part: '하체', said_as: '런지', quote: '이번에는 런지 맨몸으로 10개씩 2세트 할게요', seg: 3, sets: n(null, 10, 2) }), PL = D.ex({ name: '플랭크', part: '코어', said_as: '플랭크', quote: '마지막으로 플랭크 40초씩 2세트 갈게요', seg: 4, unit: 'sec', sets: n(null, 40, 2) });
  const box = await H.store(t), shot = (s, k, min, v) => ({ k: K(s, k + (v ? '.webm' : '.jpg')), t: v ? 'v' : 'p', at: AT + min * MIN, up: 1 });
  const mk = (id, mid, media) => { const s = D.session17(id, mid, AT, { status: 'draft', no: null, tot: 30, planState: 'ok', aiState: 'ok', aiAt: now - 4 * 3600000, entries: [], tx: TX.map((x, i) => ({ q: i + 1, at: i * 3 * MIN, dur: 3 * MIN, t: x })), seq: 4, sttOk: 4 }); s.confirm = { m: 'trainer', at: s.endAt, by: '박트레이너', consentAt: null, sig: null }; s.pic = { media }; return s; };
  await t.seed({ settings: D.SETTINGS17, sessions: [mk('s_a', 'm_a', [shot('s_a', 'first', 0.1), shot('s_a', 'squat', 3), shot('s_a', 'lunge', 8, 1), shot('s_a', 'plank', 11)]), mk('s_b', 'm_b', [shot('s_b', 'squat', 3), shot('s_b', 'lunge', 8)]), mk('s_c', 'm_b', [shot('s_c', 'first', 0.1), shot('s_c', 'next', 0.2)])],
    members: [D.member17('m_a', '김회원', { consent: D.consent(6, now - 40 * D.DAY), rid: RID, mtok: 'e2eMediaTok00007' }), D.member17('m_b', '이회원', { consent: D.consent(6, now - 40 * D.DAY), mtok: 'e2eMediaTok00007' })], ledger: [D.added('m_a', 30, now - 40 * D.DAY), D.added('m_b', 30, now - 40 * D.DAY)] });
  // 어디에 무엇이 들었는가: { 운동: 사진들, '': 수업 사진 } — 자료와 화면이 같은지도 함께 본다
  const where = async (sid) => {
    const a = await page.evaluate((i) => { const s = window.NG.M.session(i), f = (l) => (l || []).map((x) => x.k.replace(/^.*\/|\..*$/g, '')).join(' '), o = { '': f((s.pic || {}).media) }; s.entries.forEach((e) => { o[e.name] = f(e.media); }); return o; }, sid);
    const b = await page.evaluate(() => { const f = (q) => Array.from(q.querySelectorAll('[data-act="mediaView"]')).map((x) => x.getAttribute('data-k').replace(/^.*\/|\..*$/g, '')).join(' '), o = { '': f(document.querySelector('#shots')) }; document.querySelectorAll('#entries .ex').forEach((e) => { o[e.querySelector('.ex-n').textContent.trim()] = f(e); }); return o; });
    return JSON.stringify(a) === JSON.stringify(b) ? a : { '화면과 다르다': [a, b] };
  };
  const look = (k) => page.locator('#app [data-act="mediaView"][data-k="' + k + '"]').click(), say = () => page.evaluate(() => document.querySelector('#toast-root').innerText.trim()), head = () => page.evaluate(() => { const b = document.querySelector('#shots'); return b && b.offsetHeight ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const redo = async (list) => { t.script.organize = [{ json: D.organize({ exercises: list, summary: [{ text: '스쿼트로 시작해 플랭크까지 했습니다.', about: list.map((x) => x.name) }] }) }]; t.script.plan = [{ json: D.PLAN }]; const c = t.aiCalls('organize').length; await t.act('reorganize').click(); await t.until(() => t.aiCalls('organize').length > c, 10000, 'AI 정리 부름'); await t.sleep(300); await t.waitAi(await page.evaluate(() => decodeURIComponent(location.hash.split('/')[2])), 'ok'); await t.sleep(500); };
  const fin = async () => { await t.act('finalize').click(); await t.sleep(600); };

  step('1) 정리하기 전에는 모두 수업 사진이다');
  await t.go('#/review/s_a'); await page.waitForSelector('#ai-card'); eq([await where('s_a'), /^수업 사진·영상 4/.test(await head()), /누르면 운동을/.test(await head())], [{ '': 'first squat lunge plank' }, true, false], '운동이 없으면 고르라고 하지 않는다');

  step('2) 정리하면 그때 하던 운동에 들어간다');
  await redo([SQ, LU, PL]); eq(await where('s_a'), { '': 'first', '바벨 스쿼트': 'squat', '런지': 'lunge', '플랭크': 'plank' }, '첫 운동보다 먼저 찍은 한 장만 수업 사진으로 남는다'); ok(/^수업 사진 1개? 누르면 운동을 고를 수 있습니다\./.test(await head()), '제목과 도움말', await head()); await t.shot('1-placed');

  step('3) 눌러서 운동을 고르고, 도로 뺀다');
  await look(K('s_a', 'first.jpg')); await t.sheet(/사진·영상/); await t.act('shotMove').click(); await t.sheet(/어느 운동입니까/); eq(await page.$$eval('#sheet-b .row-t', (l) => l.map((x) => x.textContent)), ['바벨 스쿼트', '런지', '플랭크'], '고를 운동'); await t.shot('2-pick');
  await page.locator('#sheet-b .row', { hasText: '바벨 스쿼트' }).click(); await t.sleep(400); eq([await where('s_a'), await head(), /바벨 스쿼트에 넣었습니다/.test(await say())], [{ '': '', '바벨 스쿼트': 'squat first', '런지': 'lunge', '플랭크': 'plank' }, '', true], '넣으면 수업 사진 칸이 없어진다');
  await look(K('s_a', 'lunge.webm')); await t.act('shotMove').click(); await t.sheet(/어느 운동입니까/); eq(await page.$$eval('#sheet-b .row-t', (l) => l.map((x) => x.textContent)), ['바벨 스쿼트', '플랭크', '운동 없이 수업 사진으로'], '든 운동은 빼고 보인다');
  await page.locator('#sheet-b .row', { hasText: '운동 없이' }).click(); await t.sleep(400); eq(await where('s_a'), { '': 'lunge', '바벨 스쿼트': 'squat first', '런지': '', '플랭크': 'plank' }, '도로 빼면 수업 사진으로 돌아온다');

  step('4) 다시 정리해도 손으로 정한 것은 그대로다');
  await redo([SQ, LU, PL]); eq(await where('s_a'), { '': 'lunge', '바벨 스쿼트': 'first squat', '런지': '', '플랭크': 'plank' }, '운동 없이 둔 것은 남고, 넣은 것도 그대로다');

  step('5) 하지 않은 운동이라고 하면 사진은 지우지 않고 돌려 놓는다');
  await t.answer('플랭크', 'aiNo'); await t.sleep(400); eq([await where('s_a'), /플랭크 운동을 뺐습니다\. 수업 중에 찍은 사진은 “수업 사진”에 남습니다\./.test(await say()), await page.evaluate(() => !!document.querySelector('#sheet-root .sheet'))], [{ '': 'lunge plank', '바벨 스쿼트': 'first squat', '런지': '' }, true, false], '지운다고 묻지 않고, 남는다고 말한다');
  await redo([SQ, LU, PL]); eq(await where('s_a'), { '': 'lunge plank', '바벨 스쿼트': 'first squat', '런지': '' }, '다시 정리해도 그 사진이 앞의 운동에 들어가지 않는다'); eq(box.dels, [], '저장 서버에서 지운 것이 없다');

  step('6) 사진 하나를 지운다');
  await page.locator('#app [data-act="mediaDel"][data-k="' + K('s_a', 'squat.jpg') + '"]').click(); await t.sheet(/사진·영상 삭제/); await page.locator('#sheet-root [data-act="confirmOk"]').click(); await t.until(() => box.dels.length === 1, 5000, '지우기'); await t.sleep(300); eq([box.dels, await where('s_a')], [[K('s_a', 'squat.jpg')], { '': 'lunge plank', '바벨 스쿼트': 'first', '런지': '' }], '저장 서버에서도 지운다');

  step('7) 확정하면 회원에게도 운동의 사진과 수업 사진으로 나간다');
  await t.answer('바벨 스쿼트', 'aiOk'); await t.sleep(400); await t.answer('런지', 'aiOk'); await t.sleep(400); await fin(); const p = await t.payload('s_a'); eq([(await t.s('s_a')).status, p.ex.map((x) => [x[0], (x[7] || []).map((y) => y[0])]), p.sh], ['done', [['바벨 스쿼트', [K('s_a', 'first.jpg')]], ['런지', []]], [[K('s_a', 'lunge.webm'), 'v'], [K('s_a', 'plank.jpg'), 'p']]], '회원에게 나갈 내용');
  const seen = (q) => q.$$eval('.shots img, .shots video', (l) => l.map((x) => (x.getAttribute('src') || '').replace(/^.*\/|[#?].*$/g, ''))); { const q = await t.openReport(p); eq([await seen(q), /수업 사진·영상/.test(await t.text('#rp', q))], [['lunge.webm', 'plank.jpg'], true], '리포트'); await t.shot('3-report', q); await q.close(); }
  await t.until(() => t.requests('object').some((r) => r.method === 'PUT' && r.path === '/ptr/' + RID + '.json' && r.json.ss[0].sh), 12000, '운동일지 올리기'); { const q = await t.openPage(t.app + 'log.html?i=' + RID); await q.locator('summary, [data-act], .ls-h').first().click().catch(() => { }); eq((await seen(q)).slice(0, 2), ['lunge.webm', 'plank.jpg'], '회원 운동일지'); await q.close(); }
  await t.go('#/review/s_a'); await t.sleep(400); await look(K('s_a', 'plank.jpg')); await t.sheet(/사진·영상/); eq(await page.evaluate(() => !!document.querySelector('#sheet-root [data-act="shotMove"]')), false, '확정한 일지에서는 보기만 한다'); await t.closeSheet();

  step('8) 확인하지 않은 운동을 빼고 확정해도 그 사진은 수업 사진으로 나간다');
  await t.go('#/review/s_b'); await page.waitForSelector('#ai-card'); await redo([SQ, LU]); eq(await where('s_b'), { '': '', '바벨 스쿼트': 'squat', '런지': 'lunge' }, '둘 다 운동에 들어갔다'); await t.answer('바벨 스쿼트', 'aiOk'); await t.sleep(400); await fin();
  ok(!/사진·영상도/.test(await page.evaluate(() => document.querySelector('#sheet-root').innerText)), '지운다는 말이 없다', await page.evaluate(() => document.querySelector('#sheet-root').innerText)); await t.act('finDrop').click(); await t.sleep(600);
  { const q = await t.payload('s_b'); eq([(await t.s('s_b')).status, q.ex.map((x) => x[0]), q.sh, box.dels.length], ['done', ['바벨 스쿼트'], [[K('s_b', 'lunge.jpg'), 'p']], 1], '운동만 빠지고 사진은 남는다'); }

  step('9) 손으로 넣은 사진은 그 운동이 다음 정리에서 빠지거나 다른 카드와 겹쳐도 없어지지 않는다');
  await t.go('#/review/s_c'); await page.waitForSelector('#ai-card'); await redo([SQ, LU]); const give = async (k, name) => { await look(K('s_c', k + '.jpg')); await t.act('shotMove').click(); await t.sheet(/어느 운동입니까/); await page.locator('#sheet-b .row', { hasText: name }).click(); await t.sleep(400); };
  await give('first', '런지'); await give('next', '런지'); eq(await where('s_c'), { '': '', '바벨 스쿼트': '', '런지': 'first next' }, '확인하기 전인 런지에 손으로 넣었다');
  // 그사이 같은 이름의 런지를 트레이너가 직접 더해 두었다(사진 다섯 개). 다시 정리하면 확인하지 않은 카드는 그 카드와 하나가 된다
  await page.evaluate(() => { const s = window.NG.M.session('s_c'), T = s.startAt; s.entries.unshift({ id: 'hand', name: '런지', part: '하체', unit: 'rep', src: 'manual', addAt: T + 400000, sets: [{ w: null, r: 10, done: true }], note: '', media: [1, 2, 3, 4, 5].map((i) => ({ k: 'ptm/e2eMediaTok00007/s_c/h' + i + '.jpg', t: 'p', at: T + 400000 + i, up: 1 })) }); window.NG.M.putSession(s); window.NG.render(true); });
  await redo([SQ, LU]); eq(await where('s_c'), { '': 'next', '런지': 'h1 h2 h3 h4 h5 first', '바벨 스쿼트': '' }, '같은 운동의 카드로 옮기고, 여섯 개를 넘는 것은 수업 사진으로 둔다'); await redo([SQ, LU]); eq((await where('s_c'))[''], 'next', '그 뒤로는 저절로 옮기지 않는다'); eq(box.dels.length, 1, '저장 서버에서 지운 것이 없다');
});
