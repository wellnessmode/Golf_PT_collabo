// 리포트 검토: 종 배지 · 저장 직후 검토 창 · 검토하면서 고치기 (v10.16) — node tests/review_bell.test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const js = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let pass = 0, fail = 0;
function ok(c, msg) { if (c) pass++; else { fail++; console.error('  ✗ ' + msg); } }
const P = '김프로', T = '박트레이너', today = new Date().toISOString();

function boot(role, user) {
  const timers = [], synced = [];
  const ctx = { console, Date, Math, JSON, Promise, clearTimeout() {}, clearInterval() {}, setInterval() { return 1; },
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; }, requestAnimationFrame(f) { f(); } };
  ctx.window = ctx;
  ctx.document = { visibilityState: 'visible', addEventListener() {}, getElementById() { return null }, querySelector() { return null }, querySelectorAll() { return [] } };
  ctx.S = { members: [], sessions: {}, currentUser: user || P, currentRole: role || 'pro' };
  Object.assign(ctx, { alert() {}, confirm: () => true, save: () => true, logActivity() {}, logAudit() {}, liveToastSafe() {}, syncSessionUp() {}, generateLocalSummary() {},
    syncMemberUp: (m, o) => synced.push(m.id), renders: 0, localStorage: { getItem: () => null, setItem() {} },
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), safeId: s => String(s), localDay: t => String(t).slice(0, 10), timeLabel: t => t,
    getRole: a => (a === T ? 'trainer' : 'pro'), mdLite: t => ctx.esc(t), sessionKind: () => 'regular', sessionStage: () => '', kindLabel: () => '', readSessionKind: () => ({ ok: true }),
    sessionCompare: (a, b) => String(b.date).localeCompare(String(a.date)) });
  ctx.render = () => { ctx.renders++; };
  vm.createContext(ctx);
  vm.runInContext(js('app_dashboard.js'), ctx);
  const ai = js('app_ai.js');
  vm.runInContext(ai.slice(ai.indexOf('function openEditSession('), ai.indexOf('// ============ 대시보드 ============')), ctx);
  const h = js('app_handlers.js');
  vm.runInContext(h.match(/function closeModal\(\)\{.*\}\n/)[0], ctx);
  timers.length = 0;
  return { ctx, timers, synced };
}
const mem = (id, o) => Object.assign({ id, name: '회원' + id, reportId: 'rpt_' + id, assignedTo: [P, T] }, o);

(async () => {
  { // 종 숫자: 내가 검토할 것만, 검토가 끝나면 줄어든다
    const { ctx } = boot();
    ctx.S.members = [mem('a', { reportDirty: today, reportDirtyBy: P }), mem('b', { reportDirty: today, reportDirtyBy: T }), mem('c')];
    ok(ctx.bellCount() === 1, '내가 검토할 1건만 센다');
    ok(/회원a/.test(ctx._bellReviewHtml()) && !/회원b/.test(ctx._bellReviewHtml()), '알림함에 내 검토 대기만 나온다');
    delete ctx.S.members[0].reportDirty;
    ok(ctx.bellCount() === 0 && ctx._bellReviewHtml() === '', '검토가 끝나면 종에서 사라진다');
    ctx.S.currentRole = 'infodesk'; ok(ctx.bellCount() === 0, '인포데스크는 세지 않는다');
  }
  { // 저장 직후 검토 창 — AI 정리 대기면 기다린다
    const { ctx, timers } = boot(); let nag = 0; ctx.showReviewNag = () => nag++;
    ctx.S.members = [mem('a')]; ctx.S.sessions.a = [{ id: 's', date: '2027-01-02', author: P, content: '[레슨 녹음 메모 · AI 정리 대기]' }];
    ctx.autoPublishReport('a', P); timers.filter(t => t.ms === 2500).forEach(t => t.fn());
    ok(nag === 0, 'AI 정리 대기 일지면 창을 띄우지 않는다');
    ctx.S.sessions.a[0].content = '정리된 일지'; timers.length = 0;
    ctx.autoPublishReport('a', P); timers.filter(t => t.ms === 2500).forEach(t => t.fn());
    ok(nag === 1, '정리가 끝나면(이미 대기 중이어도) 창을 띄운다');
    timers.length = 0; ctx.autoPublishReport('a', T); timers.filter(t => t.ms === 2500).forEach(t => t.fn());
    ok(nag === 1, '다른 담당자가 검토할 것이면 나에게 띄우지 않는다');
  }
  { // 검토 화면에서 수정 → 저장·취소하면 돌아온다, 검토 담당 유지
    const { ctx } = boot(); const S = ctx.S;
    S.members = [mem('a', { reportDirty: today, reportDirtyBy: P })];
    S.sessions.a = [{ id: 's1', date: today.slice(0, 10), author: P, content: '프로 일지' }, { id: 's2', date: '2026-12-01', author: T, content: '트레이너 일지' }];
    const h = ctx._reviewLogsHtml(S.members[0], S.sessions.a);
    ok(/프로 일지/.test(h) && !/트레이너 일지/.test(h) && /editLogFromPerf\('s1'\)/.test(h), '이번에 바뀐 일지만 전문 + 수정 버튼');
    S.selectedMember = S.perfMember = 'a'; S.showPerformance = true;
    ctx.editLogFromPerf('s2');
    ok(S.showAddSession && !S.showPerformance && S.editSessionId === 's2', '수정 창이 열리고 리포트는 내려간다');
    S.newSession.content = '고친 내용'; ctx.saveEditSession();
    ok(S.showPerformance && !S.showAddSession && S.sessions.a[1].content === '고친 내용', '저장하면 검토 화면으로 돌아온다');
    ok(S.members[0].reportDirtyBy === P, '트레이너 일지를 고쳐도 검토 담당은 그대로');
    ctx.editLogFromPerf('s1'); ctx.closeModal();
    ok(S.showPerformance && !S.showAddSession && !S.editSessionId, '취소해도 검토 화면으로 돌아온다');
    S.showPerformance = false; ctx.openEditSession('s2'); S.newSession.content = '또 고침'; ctx.saveEditSession();
    ok(!S.showPerformance && S.members[0].reportDirtyBy === T, '회원 화면에서 고치면 예전처럼 동작한다');
    S.members[0].reportDirtyBy = P; S.showPerformance = true; ctx.editLogFromPerf('s1'); S.selectedMember = 'z'; ctx.closeModal();
    ok(!S.showPerformance && !S._perfReturn, '그 사이 다른 회원이 열렸으면 돌아가지 않는다');
  }
  { // 서버 표시 받기
    const { ctx } = boot(); const S = ctx.S; let rows = [{ id: 'b', rd: today, rb: P, rid: 'rpt_b' }], q = [];
    ctx.cloud = { enabled: true, client: { from: () => ({ select: s => ({ neq: async (...a) => { q.push([s, ...a]); return { data: rows }; } }) }) } };
    S.members = [mem('a', { reportDirty: today, reportDirtyBy: P }), mem('b'), mem('c', { reportDirty: today, reportDirtyBy: P, _dirty: true })];
    await ctx._rvPoll(true);
    ok(!S.members[0].reportDirty, '다른 기기에서 검토가 끝난 회원은 사라진다');
    ok(S.members[1].reportDirty === today && S.members[1].reportDirtyBy === P, '다른 기기에서 켜진 대기가 들어온다');
    ok(!!S.members[2].reportDirty, '아직 못 올린 회원은 이 기기 값을 지킨다');
    ctx.markReportDirty('a', P); rows = []; await ctx._rvPoll(true);
    ok(!!S.members[0].reportDirty && q.length === 1, '방금 켠 표시를 서버의 옛 값이 지우지 않는다');
  }
  console.log(fail ? `실패 ${fail}건` : `ok — 통과 ${pass}건`); process.exit(fail ? 1 : 0);
})();
