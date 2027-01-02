/* PT 수업일지 — 인바디 PC 의 지난 기록을 누구에게 넣는가(pt/js/inbox.js). node tests/pt/inbox_past.test.js, 실패하면 종료 코드 1.
   대표님 2027-01-02: 다른 PC 에서 백업해 가져온 인바디도 저절로 들어와야 한다.
   지키는 것: 이미 회원인 사람의 것만 넣는다(사람을 새로 만들지 않고, 대기함에도 쌓지 않는다) · 남의 것이 들어가는 것이 안 들어가는 것보다 나쁘다: 이름만으로 정하지 못하면 회원 화면에서 고른다
   · 새로 잰 것과 트레이너가 적거나 고른 것이 지난 기록의 짐작보다 앞선다 · 한 측정은 한 번만 · 지운 것은 다시 들어오지 않는다.
   이름과 번호는 모두 지어낸 것이다. */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/');
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store', 'inbox'].forEach((f) => require(P + f + '.js'));
const NG = globalThis.NG, S = NG.S, M = NG.M, DB = NG.DB, IB = NG.IB, T = IB._t;
let n = 0; const ok = (name) => console.log('ok ' + (++n) + ' ' + name), eq = assert.deepStrictEqual, tick = (ms) => new Promise((r) => setTimeout(r, ms || 5)), cl = (o) => JSON.parse(JSON.stringify(o));

const P1 = '01000001111', P2 = '01000002222', P3 = '01000003333', NOW = Date.now(), day = (d) => new Date(NOW - d * 86400000 + 9 * 3600000).toISOString().slice(0, 10), dash = (p) => p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7);
const CODE = 'NGIB1.' + 'a'.repeat(24) + '.' + 'b'.repeat(43), C = () => [{ code: CODE, branch: '3호점' }], ID = 'a'.repeat(24);
let seq = 0;
const it = (name, phone, o) => Object.assign({ k: 'aaaa' + String(++seq).padStart(6, '0'), who: { name, phone: phone || '' }, rec: { date: day(0), time: '10:' + String(seq % 60).padStart(2, '0'), w: 60 + seq / 10, smm: 25, pbf: 20 }, branch: '3호점' }, o);
const mem = (id, name, o) => Object.assign({ id, name, phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: NOW, consent: null, nextPlan: null }, o);
const bare = (id, name, o) => mem(id, name, Object.assign({ src: 'inbody', ibAt: NOW }, o));
const add = (mid, q, used) => [{ id: 'l_' + mid, memberId: mid, type: 'add', qty: q, note: '', at: NOW - 9 }].concat(used ? [{ id: 'p_' + mid, memberId: mid, type: 'prior', qty: -used, note: '', at: NOW - 10 }] : []);
// 그 PC 에 있는 사람: 며칠 전들에 쟀다
let wt = 50; const ps = (name, phone, ...days) => { const w = ++wt; return { n: name, p: phone || '', r: days.map((d, i) => [day(d), '09:0' + (i % 10), w + i / 10, 25, 12, 20.5, 22, 1400, 5, 77]) }; };
const box = (...l) => ({ [ID]: { h: 'h' + l.length, s: '', people: l } });
function world(o) {
  T.reset(C()); IB.hold = null;
  Object.assign(S, { ready: true, members: o.members || [], sessions: o.sessions || [], ledger: o.ledger || [], inbody: o.inbody || [] }); T.set(o.items || []); T.past(box(...(o.past || [])));
  return IB.apply();
}
const of = (mid) => M.inbodyOf(mid).map((r) => r.date), cnt = (mid) => M.inbodyOf(mid).length, ids = () => S.members.map((m) => m.id).sort(), by = (id) => IB.links(M.member(id)).map((x) => x.by + ' ' + x.nm + ' ' + x.tail + ' ' + x.n + (x.old ? ' 지난' : '')), v = (id, i) => IB.links(M.member(id))[i || 0].v;
const tw = (id) => IB.twins(id).filter((x) => x.old).map((x) => (x.nm || '같은 이름') + ' ' + x.tail + ' ' + x.n), same = () => { const a = JSON.stringify([S.members, S.inbody]); IB.apply(); eq(JSON.stringify([S.members, S.inbody]), a, '다시 돌려도 그대로다'); };

(async () => {
  // ---- 번호 ----
  {
    const o = ps('김회원', P1, 700, 400, 30), m = mem('a', '김회원', { phone: dash(P1) });
    world({ members: [m, mem('b', '이회원')], past: [o, ps('박회원', P2, 10), ps('아무개', P3, 20)] });
    eq([of('a'), cnt('b'), ids(), by('a'), m.ibs.map((q) => q.by), IB.count(), IB.again().made], [[day(700), day(400), day(30)], 0, ['a', 'b'], [], [''], 0, 0], '번호가 맞는 회원에게 오래된 것까지 들어간다. 회원이 아닌 사람의 것으로는 사람을 만들지 않고 묻지도 않는다');
    const r = M.inbodyOf('a')[2]; eq([r.src, r.weight, r.smm, r.fatMass, r.fatPct, r.bmi, r.bmr, r.visceral, r.score, r.time, r.memo], ['auto', o.r[2][2], 25, 12, 20.5, 22, 1400, 5, 77, '09:02', '인바디 PC · 3호점'], '값이 제자리에 들어간다'); same();
    world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [ps('', P1, 10), ps('김 회원님', P1, 20)] }); eq([cnt('a'), by('a'), tw('a')], [2, [], []], '이름 없이 잰 것과 이름을 조금 달리 적은 것도 같은 번호면 그 회원이다');
    world({ members: [bare('x', '김회원', { phone: dash(P1) }), mem('s', '이회원', { phone: dash(P2), sample: true })], past: [ps('김회원', P1, 9), ps('이회원', P2, 9)] }); eq(S.inbody.length, 0, '인바디로 등록만 된 사람과 체험 회원의 것은 넣지 않는다');
  }
  ok('번호가 맞으면 지난 기록이 모두 들어가고, 회원이 아닌 사람의 것은 넣지 않는다');
  {
    world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [ps('이회원', P1, 9, 5), ps('김회원', P1, 30)] });
    eq([of('a'), by('a'), tw('a')], [[day(30)], [], ['이회원 1111 2']], '한 번호를 쓰는 다른 이름(가족)의 것은 넣지 않고 회원 화면에서 권한다');
    const r = IB.take(IB.twins('a')[0].id, 'a'); eq([r.n, cnt('a'), by('a'), tw('a')], [2, 3, ['t 이회원 1111 2 지난'], []], '고르면 들어가고 고른 것이라 보인다'); same();
    const s = IB.split('a', v('a'), null); eq([s, of('a'), by('a'), tw('a'), ids()], [{ ok: true, member: null, n: 2 }, [day(30)], [], [], ['a']], '도로 빼면 그 사람의 것만 나가고, 따로 둘 사람을 만들지 않으며, 다시 권하지 않는다'); same();
    world({ members: [mem('a', '김회원', { phone: dash(P1) }), mem('b', '이회원', { phone: dash(P1) })], past: [ps('이회원', P1, 9), ps('김회원', P1, 30)] }); eq([of('a'), of('b'), tw('a'), tw('b')], [[day(30)], [day(9)], [], []], '가족이 둘 다 회원이면 이름대로 간다');
  }
  ok('번호는 같고 이름이 다른 사람의 지난 기록은 트레이너가 골라야 들어간다');

  // ---- 이름 ----
  {
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 500, 40)] }); const a = M.member('a');
    eq([cnt('a'), by('a'), a.ibs[0].old, a.phone, IB.again().named], [2, ['n 김회원 1111 2 지난'], 1, '', []], '번호를 적지 않은 회원은 이름으로 찾아 넣고, 그렇게 넣었다고 보인다'); same();
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 500, 366)] }); eq([cnt('a'), tw('a')], [0, ['같은 이름 1111 2']], '한 해 안에 잰 적이 없는 사람이면 이름이 같아도 저절로 넣지 않고 권한다');
    world({ members: [mem('a', '김회원')], ledger: add('a', 10, 2), past: [ps('김회원', P1, 200)] }); eq([cnt('a'), tw('a')], [0, ['같은 이름 1111 1']], '수업을 시작한 지 얼마 안 된 회원이면 석 달 안에 잰 사람만 저절로 넣는다');
    world({ members: [mem('a', '김회원')], ledger: add('a', 10, 2), past: [ps('김회원', P1, 200, 60)] }); eq(cnt('a'), 2); world({ members: [mem('a', '김회원')], ledger: add('a', 30, 20), past: [ps('김회원', P1, 200)] }); eq(cnt('a'), 1, '오래 한 회원은 한 해 안이면 된다');
  }
  ok('이름으로 찾는 것은 요즘 잰 사람만이고, 오래된 사람은 고르게 한다');
  {
    const two = [ps('김회원', P1, 40, 20), ps('김회원', P2, 30)];
    world({ members: [mem('a', '김회원')], past: two }); eq([cnt('a'), by('a'), tw('a')], [0, [], ['같은 이름 1111 2', '같은 이름 2222 1']], '같은 이름으로 잰 사람이 둘이면 넣지 않고 둘 다 권한다(마지막에 잰 사람 먼저)');
    const r = IB.take(IB.twins('a')[1].id, 'a'); eq([r.n, of('a'), by('a'), tw('a')], [1, [day(30)], ['t 김회원 2222 1 지난'], []], '고른 사람의 것만 들어가고, 이제 이 회원의 번호를 아니 다른 번호는 권하지 않는다'); same();
    world({ members: [mem('a', '김회원')], past: two }); IB.apart(IB.twins('a')[0].id, 'a'); eq([of('a'), by('a'), tw('a')], [[day(30)], ['n 김회원 2222 1 지난'], []], '한 사람이 아니라고 하면 남은 사람의 것이 들어간다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '박회원', { phone: dash(P2) })], past: two }); eq([of('a'), cnt('b')], [[day(40), day(20)], 0], '다른 회원이 쓰는 번호는 세지 않는다');
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 40), ps('김회원', P2, 900)] }); eq([of('a'), tw('a')], [[day(40)], []], '다른 한 사람이 오래전에 그만둔 사람이면 요즘 잰 사람의 것이다'); IB.split('a', v('a'), null); eq([cnt('a'), tw('a')], [0, ['같은 이름 2222 1']], '그것을 빼면 남은 사람을 권한다');
    world({ members: [mem('a', '김회원'), mem('b', '김회원')], ledger: add('a', 10, 1).concat(add('b', 20, 3)), past: [ps('김회원', P1, 9)] }); eq([cnt('a'), cnt('b'), tw('a').length, tw('b').length, ids(), IB.count()], [0, 0, 1, 1, ['a', 'b'], 0], '같은 이름의 회원이 둘이면 어느 쪽에도 넣지 않는다');
    world({ members: [mem('a', '김회원2'), mem('b', '김회원3')], past: [ps('김회원3', P1, 9)] }); eq([cnt('a'), cnt('b')], [0, 1], '가르는 표시까지 본다');
  }
  ok('같은 이름이 여럿이면 넣지 않고 고르게 한다');
  {
    world({ members: [mem('a', '김회원')], past: [ps('김회원', '', 40, 20)] }); eq([cnt('a'), by('a')], [2, ['n 김회원  2 지난']], '번호 없이 잰 것도 이름이 같고 한 사람뿐이면 넣는다');
    world({ members: [mem('a', '김회원')], past: [ps('김회원', '', 40), ps('김회원', P1, 20)] }); eq([of('a'), by('a').length], [[day(40), day(20)], 2], '그 이름으로 잰 번호가 하나면 번호 없이 잰 것도 그 사람의 것이다'); same();
    world({ members: [mem('a', '김회원', { phone: dash(P3) })], past: [ps('김회원', '', 40), ps('김회원', P1, 20)] }); eq([cnt('a'), tw('a')], [0, ['같은 이름 1111 1', '같은 이름  1']], '같은 이름의 다른 번호가 이 회원의 것이 아니면 번호 없이 잰 것이 누구의 것인지 알 수 없다');
    world({ members: [mem('a', '김회원', { phone: '1111' })], past: [ps('김회원', P1, 40), ps('김회원', P2, 20)] }); eq([of('a'), tw('a')], [[day(40)], []], '연락처에 뒷자리만 적어 두었어도 가른다');
    world({ members: [mem('a', '김회원 저녁')], past: [ps('김회원', P1, 40)] }); eq([cnt('a'), tw('a')], [0, ['김회원 1111 1']], '이름에 다른 말이 붙어 있으면 저절로 넣지 않고 권한다');
    world({ members: [mem('a', '김회원', { phone: dash(P3) })], past: [ps('김회원', P1, 40), ps('김회원', P3, 800)] }); eq([of('a'), tw('a')], [[day(800)], []], '번호가 맞는 사람이 있으면 같은 이름의 다른 번호는 권하지 않는다');
  }
  ok('번호 없이 잰 것, 뒷자리만 적은 연락처, 다른 말이 붙은 이름');

  // ---- 새로 잰 것과 함께 ----
  {
    const o = ps('김회원', P1, 40, 20), a = it('김회원', P2);
    world({ members: [mem('a', '김회원')], past: [o] }); eq(cnt('a'), 2); T.set([a]); let r = IB.again();
    eq([M.inbodyOf('a').map((x) => x.k), by('a'), r.cut.map((x) => [x.id, x.tail, x.n]), tw('a')], [[a.k], ['n 김회원 2222 1'], [['a', '1111', 2]], ['같은 이름 1111 2']], '그 이름으로 다른 번호의 사람이 새로 쟀다: 지난 기록의 짐작은 물러나고 회원 화면에서 권한다'); same();
    world({ members: [mem('a', '김회원')], past: [o], items: [a] }); eq([cnt('a'), by('a'), tw('a')], [1, ['n 김회원 2222 1'], ['같은 이름 1111 2']], '함께 와도 같다');
    const b = it('김회원', P1); world({ members: [mem('a', '김회원')], past: [o] }); T.set([b]); r = IB.again(); eq([cnt('a'), by('a'), M.member('a').ibs[0].old, r.cut], [3, ['n 김회원 1111 3'], undefined, []], '그 사람이 새로 쟀으면 한 사람이고, 이제 지난 기록만의 짐작이 아니다'); same();
    world({ members: [mem('a', '김회원')], past: [o] }); M.member('a').phone = dash(P3); r = IB.again(); eq([cnt('a'), by('a'), r.cut.map((x) => x.n)], [0, [], [2]], '연락처에 다른 번호를 적었다: 도로 뺀다'); same();
    world({ members: [mem('a', '김회원')], past: [o] }); M.member('a').phone = dash(P1); r = IB.again(); eq([cnt('a'), by('a'), r.cut], [2, [], []], '연락처에 그 번호를 적었다: 맞는 것이라 표시가 없어진다'); M.member('a').phone = dash(P3); r = IB.again(); eq([cnt('a'), r.cut], [2, []], '맞는 것이 된 번호는 연락처를 또 바꾸어도 빼지 않는다');
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 40), ps('김회원', P2, 300)] }); IB.take(IB.twins('a').filter((x) => x.tail === '2222')[0].id, 'a'); eq(cnt('a'), 1, '둘이라 저절로 넣지 않았고 고른 것만 들어 있다'); M.member('a').phone = dash(P1); IB.again(); eq([cnt('a'), by('a')], [2, ['t 김회원 2222 1 지난']], '고른 것은 연락처를 적어도 그대로 둔다(옛 번호일 수 있다)');
  }
  ok('새로 잰 것, 적은 번호, 고른 것이 지난 기록의 짐작보다 앞선다');
  {
    const a = it('김회원', P1, { rec: { date: day(3), time: '10:30', w: 61.2, smm: 25, pbf: 20 } }), row = (t, w, x) => [Object.assign({ n: '김회원', p: P1, r: [[day(3), t, w, 25, 12, 20, 22, 1400, 5, 77], [day(50), '09:00', 62, 25, null, 20, null, null, null, null]] }, x)];
    for (const [t, w, c] of [['10:30', 61.2, 2], ['10:31', 61.24, 2], ['', 61.2, 2], ['10:30', 99, 2], ['10:45', 61.2, 3], ['10:31', 61.5, 3]]) {
      world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: row(t, w), items: [a] }); eq([cnt('a'), S.inbody.filter((r) => r.k === a.k).length], [c, 1], '받은편지함 먼저 ' + t + ' ' + w); same();
      world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: row(t, w) }); eq(cnt('a'), 2); T.set([a]); IB.apply(); const r = S.inbody.filter((x) => x.k === a.k); eq([cnt('a'), r.length, new Set(S.inbody.map((x) => x.id)).size], [c, 1, c], '지난 기록 먼저 ' + t + ' ' + w); same();
    }
    world({ members: [mem('a', '김회원')], past: row('10:30', 61.2), items: [a] }); T.set([]); same(); eq(cnt('a'), 2, '받은편지함에서 오래되어 없어진 뒤에도 그대로다');
    const h = { id: 'h1', memberId: 'a', date: day(50), time: '', weight: 62, smm: null, fatMass: null, fatPct: 21, memo: '손으로', src: 'hand' }; world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: row('10:30', 61.2), inbody: [h] });
    eq([cnt('a'), h.smm, h.fatPct, h.memo, h.src, h.fill.includes('smm')], [2, 25, 21, '손으로', 'hand', true], '결과지를 보고 손으로 적어 둔 날은 그 기록의 빈칸만 채운다'); same(); IB.split('a', IB.links(M.member('a')).length ? v('a') : '', null); eq(cnt('a'), 2);
    world({ members: [mem('a', '김회원')], past: row('10:30', 61.2), inbody: [Object.assign({}, h, { smm: null, fill: undefined, k: undefined, ph: undefined, nk: undefined })] }); IB.split('a', v('a'), null); const x = S.inbody[0]; eq([cnt('a'), x.smm, x.fatPct, x.k], [1, null, 21, undefined], '빼면 손으로 적은 것은 손으로 적은 그대로 남는다');
  }
  ok('같은 측정이 새로 잰 것과 지난 기록에 함께 있어도 한 번만 들어간다');

  // ---- 지우기와 빼기 ----
  {
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 40, 20, 10)] }); const del = (i) => { const r = M.inbodyOf('a')[i]; IB.forget(r); S.inbody = S.inbody.filter((x) => x !== r); };
    del(0); IB.apply(); eq(of('a'), [day(20), day(10)], '지운 지난 기록은 다시 들어오지 않는다'); T.past(box({ n: '김회원', p: P1, r: [[day(40), '09:00', wt, 30, 12, 20, 22, 1400, 5, 77]] }, { n: '김 회원', p: P1, r: [[day(40), '09:00', wt, 30, 12, 20, 22, 1400, 5, 77]] })); IB.apply(); eq(cnt('a'), 2, '이름을 달리 적어 표식이 바뀌어도 그렇다');
    const a = it('김회원', P1, { rec: { date: day(5), time: '11:00', w: 61 } }); world({ members: [mem('a', '김회원')], items: [a] }); del(0); T.past(box({ n: '김회원', p: P1, r: [[day(5), '11:00', 61]] })); IB.apply(); eq([cnt('a'), tw('a')], [0, []], '새로 잰 것을 지웠으면 지난 기록으로도 들어오지 않는다');
    world({ members: [mem('a', '김회원')], past: [ps('김회원', P1, 40), ps('박회원', P2, 9)] }); del(0); eq(M.member('a').ibs, undefined, '마지막 하나를 지우면 그 사람을 이 회원으로 보던 것도 그만둔다'); same();
  }
  {
    world({ members: [mem('a', '김회원', { phone: dash(P1) }), mem('b', '이회원', { phone: dash(P2) })], past: [ps('김회원', P1, 40), ps('이회원', P2, 9)] }); IB.dropMember(M.member('a')); M.deleteMember('a'); eq([ids(), S.inbody.map((r) => r.memberId), T.past()[ID].people.map((x) => x.n)], [['b'], ['b'], ['이회원']], '회원을 지우면 그 사람의 지난 기록도 이 폰에 남지 않는다'); same();
    S.members.push(mem('c', '김회원', { phone: dash(P1) })); T.past(box(ps('김회원', P1, 40), ps('이회원', P2, 9))); IB.apply(); eq(cnt('c'), 1, '다시 등록하면 다시 들어온다');
  }
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)], items: [a] }); eq(by('a'), ['n 김회원 1111 3']);
    let r = IB.split('a', v('a'), null); eq([r.n, r.member.name, cnt(r.member.id), cnt('a'), tw('a')], [1, '김회원', 1, 0, []], '새로 잰 것이 섞여 있으면 그것만 따로 둔 사람에게 가고 지난 기록은 뺀다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)], items: [a] }); r = IB.split('a', v('a'), 'b'); eq([r.n, cnt('b'), cnt('a'), by('b')], [3, 3, 0, ['t 김회원 1111 3']], '다른 회원을 고르면 지난 기록까지 모두 옮긴다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)] }); r = IB.split('a', v('a'), 'b'); eq([cnt('b'), cnt('a'), by('b'), tw('a')], [2, 0, ['t 김회원 1111 2 지난'], []]); same();
  }
  ok('지운 것과 뺀 것은 다시 들어오지 않고, 옮기면 함께 간다');
  {
    const o = ps('김회원', P1, 40, 20), a = it('김회원', P1, { rec: { date: day(20), time: '09:01', w: o.r[1][2], smm: 25, pbf: 20 } });
    world({ members: [mem('a', '김회원')], past: [o] }); const file = cl({ members: S.members, sessions: [], ledger: [], inbody: S.inbody });
    world({ members: [mem('a', '김회원')], items: [a] }); const r = NG.L.mergeDump({ members: S.members, sessions: [], ledger: [], inbody: S.inbody }, file, {}); eq(r.put.inbody.map((x) => x.date), [day(40)], '한 폰에는 새로 잰 것으로, 다른 폰에는 지난 기록으로 들어 있는 같은 측정은 합쳐도 하나다');
  }
  ok('백업 파일을 합쳐도 같은 측정이 둘이 되지 않는다');

  // ---- 아무렇게나 섞어도 지켜야 할 것 ----
  {
    let sd = 11; const rnd = (k) => { sd = (sd * 1103515245 + 12345) % 2147483648; return Math.floor(sd / 65536) % k; };
    for (let i = 0; i < 300; i++) {
      const nm = ['김회원', '이회원', i % 3 ? '박회원' : '김회원 저녁', ''], ph = [P1, P2, P3, '', ''], ms = [], led = [], its = [], past = [];
      for (let j = 0, c = 1 + rnd(4); j < c; j++) { ms.push((rnd(4) ? mem : bare)('m' + j, nm[rnd(3)], { phone: rnd(2) ? ph[rnd(5)] : '' })); if (ms[j].src !== 'inbody' && rnd(2)) led.push(...add('m' + j, 10, rnd(11))); }
      for (let j = 0, c = rnd(6); j < c; j++) past.push(ps(nm[rnd(4)], ph[rnd(5)], ...Array.from({ length: 1 + rnd(3) }, () => rnd(3) ? rnd(300) : 400 + rnd(300)))); const have = past.filter((x) => x.n || x.p);
      for (let j = 0, c = rnd(4); j < c; j++) { const a = it(nm[rnd(4)], ph[rnd(5)]); its.push(a); const o = have[rnd(have.length || 1)]; if (o && !o.used && rnd(2)) { const r = o.r[0]; o.used = true; a.who = { name: o.n, phone: o.p }; a.rec = { date: r[0], time: r[1], w: r[2] }; } }   // 같은 측정이 양쪽에 있다
      const real = ms.filter((m) => m.src !== 'inbody').map((m) => [m.id, m.phone]);
      world({ members: ms, ledger: led, items: [] }); IB.apply(); T.set(its); IB.apply(); const people = ids(); if (rnd(2)) T.set([]);
      T.past(box(...past)); IB.apply();
      const look = (t, free) => {
        if (!free) assert(ids().every((id) => people.includes(id)), t + ': 지난 기록으로 사람이 새로 생기지 않는다'); assert(real.every(([id, p]) => M.member(id) && M.member(id).phone === p), t + ': 회원과 연락처는 그대로다');
        assert(S.inbody.every((r) => M.member(r.memberId)), t + ': 임자 없는 기록이 없다'); eq(new Set(S.inbody.map((r) => r.k)).size, S.inbody.length, t + ': 한 측정은 한 번만');
        const k = S.inbody.map((r) => r.memberId + r.date + r.time + r.weight); eq(new Set(k).size, k.length, t + ': 받은편지함과 지난 기록의 같은 측정이 둘이 되지 않는다');
        have.forEach((o) => o.r.forEach((r) => S.inbody.filter((x) => x.k[0] === 'h' && x.date === r[0] && x.weight === r[2]).forEach((x) => {   // 지난 기록이 들어간 회원은 번호가 같거나, 이름이 같고 그렇게 찾았다고 보인다
          const m = M.member(x.memberId); assert(!IB.bare(m) || free, t + ': 등록만 된 사람에게는 넣지 않는다'); assert((o.p && T.digits(m.phone) === o.p && (!o.n || !IB.other(o.n, m) || IB.from(m, x))) || IB.from(m, x), t + ': 짐작한 것은 보인다 ' + JSON.stringify([m, o]));
        })));
        const snap = JSON.stringify([S.members, S.inbody]); eq([IB.apply(), JSON.stringify([S.members, S.inbody])], [0, snap], t + ': 다시 돌려도 달라지지 않는다');
      };
      look('처음 ' + i);
      for (let j = 0; j < 4; j++) {
        const l = S.members, a = l[rnd(l.length)], q = IB.links(a), t = IB.twins(a.id).filter((x) => x.old), c = rnd(3);
        if (c === 0 && q.length) IB.split(a.id, q[rnd(q.length)].v, rnd(2) ? l[rnd(l.length)].id : null); else if (c === 1 && t.length) { const k = t[rnd(t.length)], r = IB.take(k.id, a.id); assert(r.ok && r.n > 0, i + '-' + j + ': 권한 것을 고르면 들어간다 ' + JSON.stringify([a, k, r])); } else if (c === 2 && t.length) { IB.apart(t[0].id, a.id); assert(!IB.twins(a.id).some((x) => x.id === t[0].id), '아니라고 한 사람은 다시 권하지 않는다'); }
        look('고른 뒤 ' + i + '-' + j, true);
      }
    }
  }
  ok('아무렇게나 섞고 골라도 사람이 생기지 않고, 한 측정은 한 번만 들어가며, 짐작한 것은 늘 보인다');

  // ---- 빠르기 ----
  {
    const ms = [], past = []; for (let i = 0; i < 200; i++) { const nm = '회' + String.fromCharCode(0xac00 + i * 28) + String.fromCharCode(0xac00 + (i % 90) * 28), p = '0101000' + String(1000 + i); ms.push(mem('m' + i, nm, { phone: i % 2 ? p : '' })); past.push({ n: nm, p, r: Array.from({ length: 100 }, (_, j) => [day(j * 9 + i % 9), '09:' + String(j % 60).padStart(2, '0'), 50 + (i + j) % 40, 25, 12, 20, 22, 1400, 5, 77]) }); }
    let t0 = Date.now(); world({ members: ms, past }); const t1 = Date.now() - t0; eq(S.inbody.length, 20000); await tick(50); t0 = Date.now(); IB.apply(); const t2 = Date.now() - t0; t0 = Date.now(); IB.twins('m3'); IB.links(M.member('m4')); IB.count(); const t3 = Date.now() - t0;
    console.log('   2만 건: 처음 ' + t1 + 'ms, 다시 ' + t2 + 'ms, 회원 화면 ' + t3 + 'ms'); assert(t1 < 6000 && t2 < 2500 && t3 < 600, '느리다: ' + [t1, t2, t3]);
  }
  ok('회원 200명의 지난 기록 2만 건도 폰이 멈추지 않을 만큼 빨리 넣는다');

  // ---- 저장 서버로 주고받기 ----
  {
    const srv = { f: {}, puts: [], gets: [], bad: null }, real = globalThis.fetch, pc = T.parse(CODE); globalThis.APP_CONFIG = { R2_WORKER_URL: 'https://r2.example.test', R2_API_KEY: 'K' };
    globalThis.fetch = async (u, o) => {
      const k = /\/pti\/([A-Za-z0-9_-]+)\.json$/.exec(String(u)); if (!k) return new Response('{}', { status: 404 }); const s = k[1].slice(24);
      if (o && o.method === 'PUT') { if (srv.bad === 'put') return new Response('', { status: 500 }); assert.strictEqual(o.headers['X-API-Key'], 'K'); srv.f[s] = o.body; srv.puts.push(s); return new Response('{}'); }
      srv.gets.push(s); if (srv.bad === s) return new Response('', { status: 500 }); return srv.f[s] ? new Response(srv.f[s]) : new Response('{}', { status: 404 });
    };
    const put = async (s, o) => { srv.f[s] = JSON.stringify(await T.seal(pc, o, s)); }, want = async () => (srv.f['-w'] ? T.unseal(pc, JSON.parse(srv.f['-w']), '-w') : null), go = async () => { srv.puts = []; srv.gets = []; await IB.fetch(true); return [srv.gets, srv.puts]; };
    const main = (o) => put('', Object.assign({ v: 1, branch: '3호점', at: 'x', items: [] }, o)), HS = { n: 900, from: '2019-03-01', to: day(1) };
    const start = async (members) => { T.reset(); await DB.kvSet('ib', { codes: C() }); await DB.kvSet('ibPast', null); Object.assign(S, { ready: true, members, sessions: [], ledger: [], inbody: [] }); srv.f = {}; };
    await start([mem('a', '김회원'), mem('b', '이회원', { phone: dash(P2) })]);
    await main({}); eq([await go(), IB.codes()[0].old, IB.codes()[0].past], [[[''], []], true, undefined], '그 PC 의 프로그램이 옛 판이면 아무것도 적지 않는다');
    await main({ h: '', hs: HS, hw: {} }); eq(await go(), [['', '-w'], ['-w']], '기다리는 회원을 적는다'); let w = await want(), dev = Object.keys(w.dev)[0]; eq([w.dev[dev].m.slice().sort(), IB.codes()[0].past.wait, IB.codes()[0].old], [[T.mark('p:' + P2), T.mark('n:김회원'), T.mark('n:이회원')].sort(), true, undefined], '번호와 이름을 알아볼 수 없는 표식으로만 적는다'); assert(!/회원|0000/.test(JSON.stringify(w)) && !/회원|0000/.test(srv.f['-w']));
    eq(await go(), [[''], []], 'PC 가 읽기를 기다리는 동안 거듭 적지 않는다');
    const people = [ps('김회원', P1, 40, 20), ps('이회원', P2, 9), ps('남의회원', P3, 9)]; await put('-h', { v: 1, h: 'h1', people }); await main({ h: 'h1', hs: HS, hw: { [dev]: w.dev[dev].s } });
    eq([await go(), cnt('a'), cnt('b'), IB.codes()[0].past], [[['', '-h'], []], 2, 1, { n: 900, from: '2019-03-01', to: HS.to, why: '', t: '', wait: false, err: '' }], 'PC 가 올렸으면 받아 넣는다'); eq([T.past()[ID].people.map((x) => x.n), ids(), IB.olds()], [['김회원', '이회원'], ['a', 'b'], { m: 2, n: 3 }], '이 폰의 회원이 아닌 사람의 것은 받아도 두지 않는다');
    eq(await go(), [[''], []], '바뀐 것이 없으면 다시 받지 않는다'); await tick(20); eq((await DB.kvGet('ibPast'))[ID].h, 'h1', '받은 것을 저장해 둔다');
    T.reset(); S.inbody = []; eq([await go(), cnt('a')], [[[''], []], 2], '앱을 다시 열어도 다시 받지 않고 이어 쓴다');
    S.members.push(mem('c', '남의회원', { phone: P3 })); eq([await go(), cnt('c'), IB.codes()[0].past.wait], [[['', '-w', '-h'], ['-w']], 1, true], '회원을 더하면 새로 적고, 이미 올라와 있던 것이면 바로 들어간다');
    w = await want(); w.dev.other = { at: Date.now() - 86400000, s: 'z', m: ['#a'] }; w.dev.gone = { at: Date.now() - 50 * 86400000, s: 'y', m: ['#b'] }; await put('-w', w); S.members = S.members.filter((m) => m.id !== 'c'); await go(); w = await want(); eq(Object.keys(w.dev).sort(), [dev, 'other'].sort(), '다른 폰의 것은 그대로 두고, 오래 열지 않은 폰의 것은 치운다');
    await main({ h: 'h2', hs: HS, hw: { [dev]: w.dev[dev].s } }); srv.bad = '-h'; const keepN = S.inbody.length; await go(); eq([IB.codes()[0].err, IB.codes()[0].past.err, S.inbody.length], ['', '서버 오류(500)', keepN], '지난 기록을 받지 못해도 새로 잰 것을 받는 데에는 탈이 없다'); srv.bad = null;
    await put('-h', { v: 1, h: 'h2', people: people.slice(0, 1) }); await go(); eq([IB.codes()[0].past.err, S.inbody.filter((r) => r.memberId === 'b').length], ['', 1], '한 번 넣은 것은 PC 의 목록에서 빠져도 그대로 있다');
    await main({ h: 'h2', hs: Object.assign({ why: 'shape', t: '표 (3): A:10' }, HS), hw: {} }); await go(); eq([IB.codes()[0].past.why, IB.codes()[0].past.t], ['shape', '표 (3): A:10']);
    await IB.remove(ID); w = await want(); eq([Object.keys(w.dev), T.past(), IB.on()], [['other'], {}, false], '연결을 빼면 적어 둔 것과 받아 둔 것을 지운다'); assert(S.inbody.length > 0, '회원에게 넣은 것은 그대로다');
    await start([mem('a', '김회원')]); await main({ h: '', hs: HS, hw: {} }); await put('-w', { v: 1, dev: {} }); srv.f['-w'] = srv.f['-w'].replace(/"ct":"..../, '"ct":"AAAA'); await go(); w = await want(); eq(Object.keys(w.dev).length, 1, '표식 파일이 깨졌으면 새로 적는다');
    await start([]); await main({ h: '', hs: HS, hw: {} }); eq([await go(), IB.codes()[0].past.wait], [['', '-w'].length === 2 ? [['', '-w'], []] : 0, false], '회원이 하나도 없으면 적을 것도 기다릴 것도 없다');
    globalThis.fetch = real; delete globalThis.APP_CONFIG;
  }
  ok('이 폰의 회원 것만 표식으로 부탁하고, 바뀐 것만 받으며, 연결을 빼면 치운다');
  console.log('inbox_past: ' + n + '개 모두 통과');
  process.exit(0);
})().catch((e) => { console.log('실패 ' + (e && e.stack || e)); process.exit(1); });
