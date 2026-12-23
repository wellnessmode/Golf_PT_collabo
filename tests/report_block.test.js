// 체험 회원에게는 리포트 링크를 보내지 않는다 (v10.13) — node tests/report_block.test.js
//  js/app_dashboard.js 를 화면 없이 올려, 링크를 만드는 길 세 곳([리포트 공유] · [검토 완료] · 검토 대기 표시)이
//  체험 회원에게는 막히고 등록 회원에게는 그대로인지 본다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'app_dashboard.js'), 'utf8');
let pass = 0, fail = 0;
function ok(c, msg) { if (c) pass++; else { fail++; console.error('  ✗ ' + msg); } }

function boot() {
  const calls = { alerts: [], saved: [], synced: [], built: 0 };
  const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {} };
  ctx.window = ctx;
  ctx.document = { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; } };
  ctx.S = { members: [], sessions: {}, currentUser: '김프로', currentRole: 'pro' };
  ctx.alert = m => calls.alerts.push(String(m));
  ctx.confirm = () => true;
  ctx.isTrialMember = m => !!m && m.memberType === 'trial';       // js/app_core.js 와 같은 기준
  ctx.syncMemberUp = (m, opt) => calls.synced.push({ id: m.id, opt: opt || null });
  ctx.save = () => {};
  ctx.sessionCompare = () => 0;
  ctx.cloud = { enabled: true };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'app_dashboard.js' });
  // 링크를 실제로 만드는 함수 — 불리면 기록만 한다(막혀야 할 때 불리면 실패)
  ctx.buildPerfData = () => { calls.built++; return { member: {}, shots: [] }; };
  ctx._saveReportRow = async row => { calls.saved.push(row); };
  ctx._buildReportContent = async () => ({});
  ctx._withMemberShots = async () => {};
  ctx._confirmPendingExcluded = () => true;
  return { ctx, calls };
}

(async function () {
  // 1) 기준
  {
    const { ctx } = boot();
    ok(ctx.reportLinkBlocked({ memberType: 'trial' }) === true, '체험 회원은 막는다');
    ok(ctx.reportLinkBlocked({ memberType: 'pt_lesson' }) === false, '등록 회원(PT+레슨)은 막지 않는다');
    ok(ctx.reportLinkBlocked({ memberType: 'lesson' }) === false, '등록 회원(레슨)은 막지 않는다');
    ok(ctx.reportLinkBlocked({}) === false, '유형이 비어 있는 예전 회원은 막지 않는다');
    ok(ctx.reportLinkBlocked({ memberType: 'trial', demo: true }) === false, '상담 예시(데모)는 대상이 아니다');
    ok(ctx.reportLinkBlocked(null) === false, '회원이 없으면 false');
    ok(typeof ctx.REPORT_BLOCK_MSG === 'string' && ctx.REPORT_BLOCK_MSG.indexOf('체험 회원') >= 0, '안내 문구가 있다');
  }
  // 2) [리포트 공유] — 체험 회원: 안내만 뜨고 링크가 만들어지지 않는다
  {
    const { ctx, calls } = boot();
    const m = { id: 'm1', name: '체험', memberType: 'trial', assignedTo: ['김프로'] };
    ctx.S.members = [m]; ctx.S.selectedMember = 'm1'; ctx.S.perfMember = 'm1';
    await ctx.sharePerfSummary();
    ok(calls.alerts.length === 1 && calls.alerts[0] === ctx.REPORT_BLOCK_MSG, '[리포트 공유] 체험 회원 → 안내가 뜬다');
    ok(calls.saved.length === 0, '[리포트 공유] 체험 회원 → 리포트가 저장되지 않는다');
    ok(m.reportId === undefined, '[리포트 공유] 체험 회원 → 링크 번호가 만들어지지 않는다');
    ok(calls.synced.length === 0, '[리포트 공유] 체험 회원 → 회원 자료를 건드리지 않는다');
  }
  // 3) [검토 완료] — 전에 링크를 받은 체험 회원: 새 내용을 반영하지 않는다
  {
    const { ctx, calls } = boot();
    const m = { id: 'm2', name: '체험2', memberType: 'trial', reportId: 'rpt_old', reportDirty: '2026-12-01T00:00:00.000Z', reportDirtyBy: '김프로', assignedTo: ['김프로'] };
    ctx.S.members = [m];
    await ctx.reviewPublishReport('m2');
    ok(calls.alerts.length === 1 && calls.alerts[0] === ctx.REPORT_BLOCK_MSG, '[검토 완료] 체험 회원 → 안내가 뜬다');
    ok(calls.saved.length === 0, '[검토 완료] 체험 회원 → 전에 보낸 링크에 반영하지 않는다');
    ok(m.reportId === 'rpt_old', '[검토 완료] 체험 회원 → 링크 번호는 그대로 둔다(등록하면 같은 링크를 다시 쓴다)');
  }
  // 4) 검토 대기 표시
  {
    const { ctx, calls } = boot();
    const t1 = { id: 't1', memberType: 'trial', reportId: 'rpt_a', assignedTo: ['김프로'] };
    const t2 = { id: 't2', memberType: 'trial', reportId: 'rpt_b', reportDirty: '2026-12-01T00:00:00.000Z', reportDirtyBy: '김프로', assignedTo: ['김프로'] };
    const t3 = { id: 't3', memberType: 'trial', assignedTo: ['김프로'] };
    const r1 = { id: 'r1', memberType: 'pt_lesson', reportId: 'rpt_c', assignedTo: ['김프로'] };
    ctx.S.members = [t1, t2, t3, r1];
    ctx.markReportDirty('t1', '김프로');
    ok(!t1.reportDirty && calls.synced.length === 0, '체험 회원 → 검토 대기 표시를 만들지 않는다');
    ctx.markReportDirty('t2', '김프로');
    ok(!t2.reportDirty && !t2.reportDirtyBy, '체험 회원에게 남아 있던 검토 대기 표시는 지운다');
    ok(calls.synced.length === 1 && calls.synced[0].id === 't2' && calls.synced[0].opt && calls.synced[0].opt.clearReportDirty === true, '지운 것을 다른 기기에도 알린다');
    ctx.markReportDirty('t3', '김프로');
    ok(!t3.reportDirty && calls.synced.length === 1, '링크가 없던 체험 회원 → 아무 일도 없다');
    ctx.markReportDirty('r1', '김프로');
    ok(!!r1.reportDirty && r1.reportDirtyBy === '김프로', '등록 회원 → 검토 대기 표시는 전과 같다');
    ok(calls.synced.length === 2 && calls.synced[1].id === 'r1' && !calls.synced[1].opt, '등록 회원 → 전과 같이 저장한다');
  }
  // 5) 검토 독촉 목록 — 체험 회원은 빠진다
  {
    const { ctx } = boot();
    const d = '2026-12-01T00:00:00.000Z';
    ctx.S.members = [
      { id: 'a', name: '등록', memberType: 'pt_lesson', reportId: 'x', reportDirty: d, reportDirtyBy: '김프로', assignedTo: ['김프로'] },
      { id: 'b', name: '체험', memberType: 'trial', reportId: 'y', reportDirty: d, reportDirtyBy: '김프로', assignedTo: ['김프로'] }
    ];
    const mine = ctx._rvPending('김프로', 'pro').map(x => x.id);
    const all = ctx._rvPending('관리자', 'admin').map(x => x.id);
    ok(mine.length === 1 && mine[0] === 'a', '담당자 목록에 등록 회원만 남는다');
    ok(all.length === 1 && all[0] === 'a', '관리자 목록에도 체험 회원은 없다');
  }
  // 6) 등록 회원의 [리포트 공유]는 막는 안내가 뜨지 않는다(뒤 단계는 서버가 필요해 여기서 보지 않는다)
  {
    const { ctx, calls } = boot();
    const m = { id: 'm3', name: '등록', memberType: 'pt_lesson', assignedTo: ['김프로'] };
    ctx.S.members = [m]; ctx.S.selectedMember = 'm3'; ctx.S.perfMember = 'm3';
    try { await ctx.sharePerfSummary(); } catch (e) { /* 서버 연결 뒤 단계 — 이 시험의 대상이 아님 */ }
    ok(calls.alerts.indexOf(ctx.REPORT_BLOCK_MSG) === -1, '등록 회원 → 막는 안내가 뜨지 않는다');
  }
  console.log(fail ? ('실패 ' + fail + '건 / 통과 ' + pass + '건') : ('ok — 통과 ' + pass + '건'));
  process.exit(fail ? 1 : 0);
})();
