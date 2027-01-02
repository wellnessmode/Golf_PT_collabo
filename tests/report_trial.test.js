// 체험 회원에게도 리포트를 공유한다 (v10.14) — node tests/report_trial.test.js
//  js/app_dashboard.js 를 화면 없이 올려, 체험 회원이 등록 회원과 똑같이 [리포트 공유] · [검토 완료] · 검토 대기 표시를 타는지 본다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'app_dashboard.js'), 'utf8');
let pass = 0, fail = 0;
function ok(c, msg) { if (c) pass++; else { fail++; console.error('  ✗ ' + msg); } }

function boot() {
  const calls = { alerts: [], synced: [] };
  const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {} };
  ctx.window = ctx;
  ctx.document = { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; } };
  ctx.S = { members: [], sessions: {}, currentUser: '김프로', currentRole: 'pro' };
  ctx.alert = m => calls.alerts.push(String(m));
  ctx.confirm = () => true;
  ctx.isTrialMember = m => !!m && m.memberType === 'trial';
  ctx.syncMemberUp = (m, opt) => calls.synced.push({ id: m.id, opt: opt || null });
  ctx.save = () => {};
  ctx.sessionCompare = () => 0;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'app_dashboard.js' });
  return { ctx, calls };
}

// 1) 막는 코드가 남아 있지 않다
ok(src.indexOf('reportLinkBlocked') === -1 && src.indexOf('REPORT_BLOCK_MSG') === -1, '체험 회원을 막는 코드가 남아 있음');
ok(src.indexOf('체험 회원에게는 리포트 링크를 보내지 않습니다') === -1, '체험 회원을 막는 안내 문구가 남아 있음');

// 2) 검토 대기 표시 — 링크를 받은 체험 회원도 등록 회원과 같다
{
  const { ctx, calls } = boot();
  const t = { id: 't', memberType: 'trial', reportId: 'rpt_a', assignedTo: ['김프로'] };
  const r = { id: 'r', memberType: 'pt_lesson', reportId: 'rpt_b', assignedTo: ['김프로'] };
  ctx.S.members = [t, r];
  ctx.markReportDirty('t', '김프로');
  ctx.markReportDirty('r', '김프로');
  ok(!!t.reportDirty && t.reportDirtyBy === '김프로', '체험 회원 → 검토 대기 표시가 생긴다');
  ok(!!r.reportDirty && r.reportDirtyBy === '김프로', '등록 회원 → 검토 대기 표시가 생긴다');
  ok(calls.synced.length === 2 && !calls.synced[0].opt && !calls.synced[1].opt, '둘 다 같은 방식으로 저장한다');
  const ids = ctx._rvPending('김프로', 'pro').map(x => x.id).sort().join(',');
  ok(ids === 'r,t', '검토 독촉 목록에 체험 회원도 들어간다: ' + ids);
}

// 3) 성과 화면의 [리포트 공유] 버튼 코드는 회원 유형을 따지지 않는다
{
  const share = src.slice(src.indexOf('async function sharePerfSummary'), src.indexOf('function _memberFixedReportId'));
  const review = src.slice(src.indexOf('async function reviewPublishReport'), src.indexOf('async function _saveReportRow'));
  ok(share.length > 200 && share.indexOf('isTrialMember') === -1 && share.indexOf("'trial'") === -1, '[리포트 공유]가 회원 유형을 따짐');
  ok(review.length > 200 && review.indexOf('isTrialMember') === -1 && review.indexOf("'trial'") === -1, '[검토 완료]가 회원 유형을 따짐');
}

console.log(fail ? ('실패 ' + fail + '건 / 통과 ' + pass + '건') : ('ok — 통과 ' + pass + '건'));
process.exit(fail ? 1 : 0);
