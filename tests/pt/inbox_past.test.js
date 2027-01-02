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
const dice = (a) => (k) => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % k; };   // 씨앗이 같으면 늘 같은 수
const it = (name, phone, o) => Object.assign({ k: 'aaaa' + String(++seq).padStart(6, '0'), who: { name, phone: phone || '' }, rec: { date: day(0), time: '10:' + String(seq % 60).padStart(2, '0'), w: 60 + seq / 10, smm: 25, pbf: 20 }, branch: '3호점' }, o);
const mem = (id, name, o) => Object.assign({ id, name, phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: NOW, consent: null, nextPlan: null }, o);
const bare = (id, name, o) => mem(id, name, Object.assign({ src: 'inbody', ibAt: NOW }, o));
const add = (mid, q, used) => [{ id: 'l_' + mid, memberId: mid, type: 'add', qty: q, note: '', at: NOW - 9 }].concat(used ? [{ id: 'p_' + mid, memberId: mid, type: 'prior', qty: -used, note: '', at: NOW - 10 }] : []);
// 그 PC 에 있는 사람: 며칠 전들에 쟀다
let wt = 50; const ps = (name, phone, ...days) => { const w = ++wt; return { n: name, p: phone || '', r: days.map((d, i) => [day(d), '09:0' + (i % 10), w + i / 10, 25, 12, 20.5, 22, 1400, 5, 77]) }; };
const reg = (o, u) => Object.assign(o, o.p ? {} : { u });   // 번호 없이 등록한 사람이면 그 PC 의 어느 등록인지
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
    world({ members: [mem('a', '김회원')], past: [reg(ps('김회원', '', 500, 40), '#1')] }); eq([cnt('a'), by('a')], [2, ['n 김회원  2 지난']], '번호 없이 등록한 사람도 그 이름이 하나뿐이면 이름으로 찾아 넣는다');
    world({ members: [mem('a', '김회원')], past: [reg(ps('김회원', '', 40), '#1'), reg(ps('김회원', '', 30), '#2')] }); eq([cnt('a'), tw('a')], [0, []], '같은 이름이 번호 없이 따로 둘 등록되어 있으면 누구인지 알 수 없다: 넣지도 권하지도 않는다');
    const two = () => [reg(ps('김회원', '', 40), '#1'), ps('김회원', P1, 30)]; world({ members: [mem('a', '김회원')], past: two() }); eq([cnt('a'), tw('a').sort()], [0, ['같은 이름  1', '같은 이름 1111 1']], '번호 없이 등록한 사람과 번호로 등록한 사람은 다른 사람일 수 있다: 둘 다 고르게 한다');
    world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: two() }); eq([of('a'), tw('a')], [[day(30)], ['같은 이름  1']], '번호가 맞는 사람의 것만 저절로 들어간다');
    world({ members: [mem('a', '김회원')], past: [ps('김회원', '', 40), ps('김회원', P1, 30)] }); eq(cnt('a'), 2, '따로 등록된 사람인지 모르면(측정 파일에만 있다) 이름이 같은 한 사람으로 본다');
    T.reset([{ code: CODE, branch: '3호점' }, { code: 'NGIB1.' + 'c'.repeat(24) + '.' + 'b'.repeat(43), branch: '1호점' }]); Object.assign(S, { ready: true, members: [mem('a', '김회원')], sessions: [], ledger: [], inbody: [] }); T.set([]); T.past(Object.assign(box(reg(ps('김회원', '', 40), '#1')), { ['c'.repeat(24)]: { h: 'h', s: '', people: [reg(ps('김회원', '', 30), '#2')] } })); IB.apply(); eq([cnt('a'), tw('a')], [0, ['같은 이름  2']], '두 지점에 하나씩이면 같은 사람일 수도 있다: 저절로 넣지 않고 고르게 한다');
  }
  {
    const go = (...l) => { world({ members: [mem('a', '김회원', { phone: dash(P3) })], past: l }); return [of('a'), tw('a').sort()]; }, un = () => reg(ps('김회원', '', 40), '#1');
    eq(go(un()), [[day(40)], []], '그 이름이 하나뿐이면 연락처에 다른 번호가 있어도 들어간다');
    eq(go(un(), ps('김회원', P1, 30)), [[], ['같은 이름  1', '같은 이름 1111 1']], '번호가 다른 같은 이름의 사람이 번호 없이 한 번 더 등록된 것일 수 있다: 고르게 한다'); eq(go(un(), ps('김회원', P1, 400))[0], [day(40)], '한 해 넘게 재지 않은 사람은 견주지 않는다');
    eq(go(un(), ps('김회원', P3, 30)), [[day(30)], ['같은 이름  1']]); eq(go(un(), ps('김회원', P3, 400)), [[day(400)], ['같은 이름  1']], '회원의 번호로 잰 것이 한 해 넘게 지났어도 그렇다');
    world({ members: [mem('a', '김회원', { phone: dash(P3) })] }); T.past(box(un(), ps('김회원', P3, 400))); const r = IB.again(); eq([r.past.map((x) => x.n), r.cut], [[1], []], '넣었다가 도로 빼는 일도 없다');
    world({ members: [mem('a', '김회원', { phone: dash(P3) })], past: [un()], items: [it('김회원', P3)] }); eq([of('a'), tw('a')], [[day(0)], ['같은 이름  1']], '그 번호로 새로 잰 사람도 그렇다');
  }
  ok('번호 없이 따로 등록한 사람들을 이름만 보고 한 사람으로 섞지 않는다');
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
    const who = (a, b) => [ps(a, a.p || '', 400, 40), ps(b, b.p || '', 300, 20)], m = (o) => mem('a', '김회원', o);
    world({ members: [m()], past: [ps('김회원A', P1, 400, 40), ps('김회원B', P2, 300, 20)] }); eq([cnt('a'), tw('a')], [0, ['김회원B 2222 2', '김회원A 1111 2']], '김회원A 와 김회원B 는 서로 이름이 다르지만 둘 다 회원 김회원일 수 있다. 권할 때는 인바디에 적힌 이름대로 보인다');
    world({ members: [m()], past: [ps('김회원1111', P1, 400, 40), ps('김회원2222', P2, 300, 20)] }); eq([cnt('a'), tw('a')], [0, ['같은 이름 2222 2', '같은 이름 1111 2']], '이름 끝에 뒷자리를 적어 갈랐어도 그렇다');
    world({ members: [m()], past: who('김회원A', '김회원B') }); eq([cnt('a'), tw('a')], [0, ['김회원B  2', '김회원A  2']], '번호 없이 이름만으로 가른 사람들도 그렇다'); IB.take(IB.twins('a')[1].id, 'a'); eq([of('a'), by('a'), tw('a')], [[day(400), day(40)], ['t 김회원A  2 지난'], ['김회원B  2']], '고른 사람의 것만 들어간다'); same();
    world({ members: [m()], past: who('김회원', '김회원A') }); eq([cnt('a'), tw('a')], [0, ['김회원A  2', '같은 이름  2']]); world({ members: [m()], past: [ps('김회원', P1, 40), ps('김회원A', '', 20)] }); eq([cnt('a'), tw('a')], [0, ['김회원A  1', '같은 이름 1111 1']], '한쪽에만 표시가 있어도 가르려고 붙인 것이다');
    world({ members: [m()], past: [ps('김회원A', P1, 40), ps('김회원B', P2, 900)] }); eq(of('a'), [day(40)], '다른 한 사람이 오래전에 그만둔 사람이면 요즘 잰 사람의 것이다');
    world({ members: [m(), mem('b', '김회원3')], past: [ps('김회원2', P1, 40), ps('김회원3', P2, 20)] }); eq([of('a'), of('b')], [[day(40)], [day(20)]], '다른 쪽의 임자가 정해지면 남은 쪽은 하나다');
    for (const l of [who('김회원1111', '김회원2222'), who('김회원2222', '김회원1111'), who('김회원', '김회원1111').concat(ps('김회원2222', '', 9))]) { world({ members: [m()], past: l }); eq([cnt('a'), tw('a')], [0, []], '번호가 없고 이름 끝의 뒷자리만 다른 사람들은 표식이 같아 한번 정하면 가를 수 없다: 넣지도 권하지도 않는다'); }
    world({ members: [m()], past: [ps('김회원', P3, 40)].concat(who('김회원1111', '김회원2222')) }); eq([cnt('a'), tw('a')], [0, ['같은 이름 3333 1']], '그런 사람들이 요즘에 쟀으면 그 이름은 여럿의 것이다');
    world({ members: [m()], past: [ps('김회원A', P1, 40), ps('김회원B', P1, 20)] }); eq([cnt('a'), tw('a')], [0, ['김회원B 1111 1', '김회원A 1111 1']], '한 번호를 함께 쓰는 두 사람');
  }
  ok('이름 끝에 표시나 뒷자리를 붙여 가른 사람들도 서로 다른 사람으로 본다');
  {
    // 다른 지점을 나중에 연결했다: 무엇이 먼저 들어왔는지에 따라 달라지지 않는다
    const ID2 = 'c'.repeat(24), two = (a, b) => ({ [ID]: { h: '1', s: '', people: a }, [ID2]: { h: '1', s: '', people: b } }), C2 = [{ code: CODE, branch: '3호점' }, { code: 'NGIB1.' + ID2 + '.' + 'b'.repeat(43), branch: '1호점' }], start = (ms) => { T.reset(C2); Object.assign(S, { ready: true, members: ms, sessions: [], ledger: [], inbody: [] }); T.set([]); }, cut = (r) => r.cut.map((x) => [x.id, x.tail, x.n]);
    const a = ps('김회원', P1, 40, 20), b = ps('김회원', P2, 30);
    start([mem('a', '김회원')]); T.past(two([a], [])); IB.apply(); eq(cnt('a'), 2); T.past(two([a], [b])); eq([cut(IB.again()), cnt('a'), tw('a')], [[['a', '1111', 2]], 0, ['같은 이름 1111 2', '같은 이름 2222 1']], '나중에 연결한 지점에 같은 이름의 다른 사람이 있다: 도로 빼고 둘 다 권한다'); same();
    start([mem('a', '김회원')]); T.past(two([a], [])); IB.apply(); IB.take(IB.twins('a').concat({ id: IB._t.olds()[0].id })[0].id, 'a'); T.past(two([a], [b])); eq([cut(IB.again()), cnt('a'), tw('a')], [[], 2, []], '골라 둔 것은 그대로다');
    const c = ps('김회원', '', 40, 20), d = ps('김회원', '', 30), e = { n: '김회원', p: '', r: [c.r[1], d.r[0]] };
    start([mem('a', '김회원')]); T.past(two([c], [d])); IB.apply(); eq([cnt('a'), tw('a')], [0, ['같은 이름  3']], '번호 없이 두 지점에서 쟀고 함께 있는 측정이 없다: 한 사람인지 알 수 없어 권하기만 한다'); IB.take(IB.twins('a')[0].id, 'a'); eq(cnt('a'), 3); same();
    start([mem('a', '김회원')]); T.past(two([c], [e])); IB.apply(); eq(of('a'), [day(40), day(30), day(20)], '같은 측정이 양쪽에 있으면(백업해 옮긴 PC) 한 사람이다'); same();
    start([mem('a', '김회원')]); T.past(two([c], [])); IB.apply(); eq(cnt('a'), 2); T.past(two([c], [d])); eq([cut(IB.again()), cnt('a'), tw('a')], [[['a', '', 2]], 0, ['같은 이름  3']]); same();
  }
  ok('지점을 나중에 연결해도 처음부터 함께 연결한 것과 같다');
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
  {
    const o = ps('김회원', P1, 200), a = it('김회원', P1), c = it('김회원', P3), line = () => S.members.map((m) => (m.src ? '등록 ' + m.phone.slice(-4) : m.id) + ' ' + M.inbodyOf(m.id).map((r) => (r.k[0] === 'h' ? '지난' : r.k === a.k ? 'P1' : 'P3')).join(' ')).sort();
    world({ members: [mem('a', '김회원')], items: [a, c] }); const plain = line(); eq([plain, IB.count()], [['a ', '등록 1111 P1', '등록 3333 P3'], 2], '이름이 같은 두 사람이 새로 쟀다: 대기함에서 고른다');
    world({ members: [mem('a', '김회원')], past: [o] }); eq(cnt('a'), 1); T.set([a, c]); const r = IB.again(); eq([line(), IB.count(), r.cut.map((x) => x.n)], [plain, 2, [1]], '지난 기록으로 한 사람을 짐작해 두었어도 새로 잰 것은 똑같이 묻는다. 누구인지 알 수 없게 되었으니 지난 기록도 도로 뺀다'); same();
    IB.merge(S.members.filter((m) => m.phone.slice(-4) === '3333')[0].id, 'a'); eq([line(), tw('a')], [['a P3', '등록 1111 P1'], []], '고른 사람의 것만 들어가고, 다른 사람의 지난 기록은 들어오지 않는다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '박회원')], past: [o] }); const f = it('박회원', P2); T.set([f]); IB.apply(); IB.split('b', v('b'), 'a'); eq([cnt('a'), by('a')], [2, ['n 김회원 1111 1 지난', 't 박회원 2222 1']], '다른 이름으로 잰 것을 옮겨 두어도 이 회원의 번호로 보지 않는다: 이름으로 찾은 지난 기록은 그대로다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [o] }); const g = it('김회원', P3); S.members[1].name = '김회원'; T.set([g]); IB.apply(); eq(cnt('a') + cnt('b'), 0, '그사이 같은 이름의 회원이 하나 더 생겼다'); S.members[1].name = '이회원'; IB.apply();
  }
  {
    const u = () => reg(ps('김회원', '', 40), '#1'), all = (m) => M.member(m).ibs.map((q) => [q.p, q.nm, q.by, q.old, q.h]);
    world({ members: [mem('a', '김회원')], items: [it('김회원', ''), it('김회원', P1)], past: [u()] }); eq([cnt('a'), tw('a')], [2, []], '번호로도 잰 회원이다: 번호 없이 따로 등록한 사람은 다른 사람일 수 있어 지난 기록까지 넣지는 않는다');
    world({ members: [mem('a', '김회원')], items: [it('김회원', '')], past: [u()] }); eq(cnt('a'), 2, '번호 없이 잰 사람이 그 사람뿐이면 넣는다');
    const t1 = ps('김회원1111', P1, 40), t2 = ps('김회원2222', P1, 20); world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [t1, t2] }); eq([cnt('a'), tw('a')], [0, []], '한 번호에 뒷자리를 달리 적은 둘은 번호가 맞아도 누구인지 모른다');
    world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [t1] }); eq(cnt('a'), 1); T.past(box(t1, t2)); eq([IB.again().cut.length, cnt('a')], [1, 0], '둘째 사람이 나중에 드러나도 그렇다'); same();
    world({ members: [mem('a', '김회원')], items: [it('김회원', P1), it('김회원', P2)], past: [ps('김회원', '', 40)] }); eq([cnt('a'), IB.count()], [0, 2], '같은 이름의 두 사람이 대기함에 있으면 번호 없이 잰 지난 기록은 그 가운데 누구의 것일 수도 있다');
    const two = [mem('a', '김회원 저녁', { phone: dash(P2) }), mem('b', '김회원2222', { phone: dash(P2) })], h1 = [ps('김회원 저녁', P1, 50), ps('김회원', P2, 45)], h2 = [ps('김회원1111', P2, 30), ps('김회원2222', '', 20)]; world({ members: cl(two), past: h1.concat(h2) }); const at = [of('a'), of('b')]; world({ members: cl(two), past: h1 }); T.past(box(...h1, ...h2)); IB.again(); IB.apply(); eq([of('a'), of('b')], at, '한 번호를 적어 둔 회원이 둘이어도 먼저 들어온 지난 기록이 다음 것이 갈 곳을 정하지 않는다');
    const nm = (past) => { world({ members: [mem('a', '김회원B'), mem('b', '김회원', { phone: dash(P2) })], past }); T.set([it('김회원B', P3)]); IB.apply(); IB.apply(); const r = S.inbody.filter((x) => x.k[0] !== 'h')[0]; return IB.split('a', IB.from(M.member('a'), r).v, null).member.name; }; eq([nm([]), nm([ps('김회원', P3, 30), ps('김회원B', P3, 40)])], ['김회원B', '김회원B'], '따로 둘 때의 이름은 새로 잰 사람의 이름이다');
    world({ members: [mem('a', '이회원', { phone: dash(P1) })], items: [it('박회원', P1)], past: [ps('박회원', P1, 40), ps('이회원', P1, 30)] }); eq([cnt('a'), of('a')[0]], [2, day(30)], '이름이 다른 사람이 그 번호로 새로 재서 이 회원에게 보여도, 그 사람의 지난 기록까지 넣지는 않는다(가족일 수 있다)'); same();
    world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [ps('김회원1111', P1, 40)] }); eq(all('a'), [[P1, '김회원1111', '', undefined, 1]]); T.set([it('김 회원', P1)]); IB.apply(); eq(all('a'), [[P1, '김 회원', '', undefined, undefined]], '번호가 맞아 넣은 지난 기록에 이름을 달리 적었어도, 새로 재면 그 이름으로 적는다'); same();
    const o = ps('김회원', P1, 40, 20), b = ps('김회원', P2, 30); world({ members: [mem('a', '김회원')], past: [o] }); M.inbodyOf('a')[0].memo += ' · 무릎이 아픈 날'; T.past(box(o, b)); eq([IB.again().cut, cnt('a')], [[], 2], '트레이너가 메모를 적어 둔 지난 기록은 이 회원의 것으로 본 것이라 빼지 않는다'); same();
  }
  ok('지난 기록의 짐작은 새로 잰 것이 갈 곳을 바꾸지 않는다');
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
    for (const [time, w] of [['11:01', 61], ['11:00', 61.1]]) {
      const b = it('김회원', P1, { rec: { date: day(5), time: '11:00', w: 61 } }); world({ members: [mem('a', '김회원')], items: [b], past: [{ n: '김회원', p: P1, r: [[day(5), '18:00', 61], [day(5), time, w]] }] }); eq(M.inbodyOf('a').map((r) => r.time), ['11:00', '18:00']);
      del(0); IB.apply(); eq(M.inbodyOf('a').map((r) => r.time), ['18:00'], '시각이나 값이 조금 다르게 적혀 있어도 지운 것은 다시 들어오지 않고, 같은 날의 다른 측정은 그대로다');
      T.set([b, it('김회원', P1, { rec: { date: day(5), time, w } })]); IB.apply(); eq(M.inbodyOf('a').map((r) => r.time), [time, '18:00'], '지우고 곧바로 다시 잰 것은 들어온다');
    }
    // 새로 잰 것을 지우면 잰 적이 없던 때와 같다: 지난 기록으로 짐작한 것은 도로 짐작이고, 그 뒤에 재는 사람이 앞선다
    for (const [phone, name] of [['', '김회원'], [dash(P1), '김회원'], ['', '김 회원']]) {
      const b = it('김회원', P1), p = ps(name, P1, 80, 40), look = () => JSON.stringify([S.members, S.inbody]).replace(/김 회원/g, '김회원'), one = (items) => world({ members: [mem('a', '김회원', phone ? { phone } : null)], items, past: [p] }); one([]); const was = look(); one([b]); eq(cnt('a'), 3); del(2); IB.apply(); eq(look(), was);
      T.set([b, it('김회원', P2)]); IB.apply(); eq([by('a'), cnt('a'), ids().length], phone ? [[], 2, 2] : [['n 김회원 2222 1'], 1, 1]); same();
    }
  }
  {
    world({ members: [mem('a', '김회원', { phone: dash(P1) }), mem('b', '이회원', { phone: dash(P2) })], past: [ps('김회원', P1, 40), ps('이회원', P2, 9)] }); IB.dropMember(M.member('a')); M.deleteMember('a'); eq([ids(), S.inbody.map((r) => r.memberId), T.past()[ID].people.map((x) => x.n)], [['b'], ['b'], ['이회원']], '회원을 지우면 그 사람의 지난 기록도 이 폰에 남지 않는다'); same();
    S.members.push(mem('c', '김회원', { phone: dash(P1) })); T.past(box(ps('김회원', P1, 40), ps('이회원', P2, 9))); IB.apply(); eq(cnt('c'), 1, '다시 등록하면 다시 들어온다');
    const go = (past, items) => { world({ members: [mem('a', '김회원')], past, items }); eq(cnt('a'), 1); IB.dropMember(M.member('a')); M.deleteMember('a'); T.set([it('김회원', P1)]); IB.apply(); return [S.members.map((m) => m.src + ' ' + m.phone), IB.pending().mine.map((x) => x.reason)]; };
    eq([go([ps('김회원', P1, 40)], []), go([], [it('김회원', P1)])], [[['inbody ' + dash(P1)], []], [[], ['gone']]], '이름만 보고 짐작한 번호는 지운 회원의 번호가 아니다: 그 번호로 재는 사람의 것을 막지 않는다');
  }
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)], items: [a] }); eq(by('a'), ['n 김회원 1111 3']);
    let r = IB.split('a', v('a'), null); eq([r.n, r.member.name, cnt(r.member.id), cnt('a'), tw('a')], [1, '김회원', 1, 0, []], '새로 잰 것이 섞여 있으면 그것만 따로 둔 사람에게 가고 지난 기록은 뺀다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)], items: [a] }); r = IB.split('a', v('a'), 'b'); eq([r.n, cnt('b'), cnt('a'), by('b')], [3, 3, 0, ['t 김회원 1111 3']], '다른 회원을 고르면 지난 기록까지 모두 옮긴다'); same();
    world({ members: [mem('a', '김회원'), mem('b', '이회원')], past: [ps('김회원', P1, 40, 20)] }); r = IB.split('a', v('a'), 'b'); eq([cnt('b'), cnt('a'), by('b'), tw('a')], [2, 0, ['t 김회원 1111 2 지난'], []]); same();
  }
  {
    const was = DB.merge; DB.merge = () => Promise.reject(new Error('자리가 없다')); world({ members: [mem('a', '김회원', { phone: dash(P1) })], past: [ps('김회원', P1, 40, 20)], inbody: [{ id: 'h1', memberId: 'a', date: day(3), time: '', weight: 60, memo: '', src: 'hand' }] });
    await tick(10); eq([of('a'), IB.apply(), of('a')], [[day(3)], 0, [day(3)]], '폰에 자리가 없어 저장하지 못했으면 도로 빼고, 곧바로 거듭하지 않는다'); DB.merge = was; T.past(T.past()); IB.apply(); eq(cnt('a'), 3, '자리가 나면 다시 들어온다');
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
    const rnd = dice(11);
    for (let i = 0; i < 300; i++) {
      const nm = ['김회원', '이회원', i % 3 ? '박회원' : '김회원 저녁', ''], ph = [P1, P2, P3, '', ''], ms = [], led = [], its = [], past = [];
      for (let j = 0, c = 1 + rnd(4); j < c; j++) { ms.push((rnd(4) ? mem : bare)('m' + j, nm[rnd(3)], { phone: rnd(2) ? ph[rnd(5)] : '' })); if (ms[j].src !== 'inbody' && rnd(2)) led.push(...add('m' + j, 10, rnd(11))); }
      for (let j = 0, c = rnd(6); j < c; j++) past.push(reg(ps(nm[rnd(4)], ph[rnd(5)], ...Array.from({ length: 1 + rnd(3) }, () => rnd(3) ? rnd(300) : 400 + rnd(300))), ['', '#1', '#2'][rnd(3)])); const have = past.filter((x) => x.n || x.p);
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

  // ---- 지난 기록은 새로 잰 것의 임자를 바꾸지 않고, 들어온 차례에 따라 달라지지 않는다 ----
  {
    const rnd = dice(Number(process.env.IB_SEED || 5)), mix = (l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1), x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
    const NM = ['김회원', '김회원', '김회원A', '김회원B', '김회원1111', '김회원2222', '이회원', '김회원 저녁'], PH = [P1, P2, P3, '', ''], ID2 = 'c'.repeat(24), C2 = [{ code: CODE, branch: '3호점' }, { code: 'NGIB1.' + ID2 + '.' + 'b'.repeat(43), branch: '1호점' }];
    let put = 0, kept = 0, moved = 0, many = 0, one = 0, acts = 0;
    for (let i = 0; i < Number(process.env.IB_RUNS || 400); i++) {
      const ms = [], led = [], its = [], past = [], solo = !rnd(3); for (let j = 0, c = solo ? 1 : 1 + rnd(3); j < c; j++) { ms.push((solo || rnd(5) ? mem : bare)('m' + j, NM[solo ? 0 : rnd(8)], { phone: rnd(3) ? '' : PH[rnd(5)] })); if (ms[j].src !== 'inbody' && rnd(2)) led.push(...add('m' + j, 10, rnd(11))); }
      for (let j = 0, c = 1 + rnd(4); j < c; j++) past.push(reg(ps(NM[rnd(8)], PH[rnd(5)], ...Array.from({ length: 1 + rnd(3) }, () => 1 + (rnd(4) ? rnd(300) : 400 + rnd(300)))), ['', '#1', '#1', '#2'][rnd(4)]));
      let hm = 360; past.forEach((x) => x.r.forEach((y) => { hm++; y[1] = String(Math.floor(hm / 60)).padStart(2, '0') + ':' + String(hm % 60).padStart(2, '0'); }));   // 같은 시각에 잰 것이 없게
      for (let j = 0, c = rnd(4); j < c; j++) { const o = past[rnd(past.length)]; its.push(rnd(2) ? it(NM[rnd(8)], PH[rnd(5)]) : it(o.n, o.p)); }
      const start = () => { T.reset(C2); IB.hold = null; Object.assign(S, { ready: true, members: cl(ms), sessions: [], ledger: cl(led), inbody: [] }); T.set([]); IB.apply(); }, half = past.map(() => rnd(2)), B = (l) => ({ [ID]: { h: '1', s: '', people: l.filter((x) => !half[past.indexOf(x)]) }, [ID2]: { h: '1', s: '', people: l.filter((x) => half[past.indexOf(x)]) } });
      const own = (id) => { const m = M.member(id); return /^m\d$/.test(id) ? id : m.name + ' ' + m.phone; }, neu = () => [S.inbody.filter((r) => r.k[0] !== 'h').map((r) => r.k + ' ' + own(r.memberId)).sort(), S.members.map((m) => own(m.id)).sort(), IB.count()], old = () => [S.inbody.filter((r) => r.k[0] === 'h').map((r) => own(r.memberId) + ' ' + r.date + ' ' + r.weight).sort(), ms.filter((m) => M.member(m.id)).map((m) => tw(m.id).sort())];
      start(); T.set(its); IB.apply(); IB.apply(); const plain = neu();
      // 트레이너가 새로 잰 것 하나를 다른 회원에게 옮기거나 따로 두고, 그 사람들이 또 쟀다
      const pick = its.length && !rnd(2) ? [its[rnd(its.length)].k, rnd(4) ? 'm' + rnd(ms.length) : null, its.concat(past.map((x) => it(x.n, x.p)))] : null, act = () => { const r = S.inbody.filter((x) => x.k === pick[0])[0], m = r && M.member(r.memberId), q = m && !IB.bare(m) && IB.from(m, r), ok = q && (!pick[1] || (M.member(pick[1]) && pick[1] !== m.id)); if (ok) IB.split(m.id, q.v, pick[1]); T.set(pick[2]); IB.apply(); IB.apply(); return [!!ok, neu()]; }, after = pick && act(); if (after && after[0]) acts++;
      start(); T.past(B(past)); IB.apply(); const first = old(); T.set(its); IB.apply(); IB.apply(); eq(neu(), plain, i + ': 지난 기록이 먼저 들어와 있어도 새로 잰 것은 같은 곳으로 간다 ' + JSON.stringify([ms, past, its])); const end = old(); const then = pick && act(); if (pick && then[0] === after[0]) eq(then, after, i + ': 옮긴 뒤에도 새로 잰 것은 같은 곳으로 간다 ' + JSON.stringify([ms, past, its, pick]));
      start(); T.past(B(mix(past))); T.set(its); IB.apply(); IB.apply(); eq([neu(), old()], [plain, end], i + ': 함께 와도 같다 ' + JSON.stringify([ms, past, its]));
      start(); T.past(B(past.filter((x) => !half[past.indexOf(x)]))); IB.apply(); const some = S.inbody.length; T.past(B(mix(past))); const r = IB.again(); IB.apply(); eq(old(), first, i + ': 지점을 나중에 연결해도 같다 ' + JSON.stringify([ms, past, half]));
      // 이 회원일 수 있는 서로 다른 사람이 한 해 안에 둘 넘게 쟀으면 아무것도 넣지 않는다(번호도 뒷자리도 가르는 표시도 적지 않은 회원, 다른 회원이 없을 때)
      ms.forEach((m) => {
        if (m.src === 'inbody' || m.phone || ms.length > 1 || T.pure(m.name).q || T.pure(m.name).t) return;
        const l = past.filter((x) => !IB.other(x.n, m) && x.r.some((y) => y[0] >= day(365))), two = (x, y) => (!x.p !== !y.p && !!(x.u || y.u)) || (x.p && y.p ? x.p !== y.p || !T.alike(x.n, y.n) : T.nmark(x.n) !== T.nmark(y.n) || !T.alike(x.n, y.n));
        if (l.some((x) => l.some((y) => two(x, y)))) { many++; eq(first[0], [], i + ': 둘 가운데 하나를 짐작했다 ' + JSON.stringify([m, l])); } else if (first[0].length) one++;
      });
      put += first[0].length; kept += end[0].length; moved += r.cut.length;
    }
    assert(put > 200 && kept > 100 && moved > 5 && many > 20 && one > 20 && acts > 20, '고루 섞이지 않았다 ' + [put, kept, moved, many, one, acts]);
  }
  ok('새로 잰 것은 지난 기록이 있든 없든 같은 곳으로 가고, 들어온 차례나 지점을 연결한 차례에 따라 달라지지 않는다');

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
    await start([mem('a', '김회원'), mem('b', '이회원', { phone: dash(P2) }), bare('x', '박회원', { phone: dash(P3) }), mem('s', '최회원', { phone: dash('01000004444'), sample: true })]);
    await main({}); eq([await go(), IB.codes()[0].old, IB.codes()[0].past], [[[''], []], true, undefined], '그 PC 의 프로그램이 옛 판이면 아무것도 적지 않는다');
    await main({ h: '', hs: HS, hw: {} }); eq(await go(), [['', '-w'], ['-w']], '기다리는 회원을 적는다'); let w = await want(), dev = Object.keys(w.dev)[0]; eq([w.dev[dev].m.slice().sort(), IB.codes()[0].past.wait, IB.codes()[0].old], [[T.mark('p:' + P2), T.mark('n:김회원'), T.mark('n:이회원')].sort(), true, undefined], '번호와 이름을 알아볼 수 없는 표식으로만 적는다. 인바디로 등록만 된 사람과 체험 회원은 적지 않는다'); S.members = S.members.filter((m) => m.id === 'a' || m.id === 'b'); assert(!/회원|0000/.test(JSON.stringify(w)) && !/회원|0000/.test(srv.f['-w']));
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
    // 지난 기록이 늦거나 받지 못해도 방금 잰 것은 먼저 들어가고 먼저 알린다. 같은 것을 두 번 알리지 않는다
    const told = [], f1 = globalThis.fetch, hist = [ps('김회원', P1, 40, 20)]; IB.onChange = (r) => told.push([r.added, r.past.map((x) => x.n)]); let free; const wait = new Promise((r) => { free = r; });
    await start([mem('a', '김회원', { phone: dash(P1) })]); await put('-h', { v: 1, h: 'h1', people: hist }); await main({ h: 'h1', hs: HS, hw: {}, items: [it('김회원', P1)] });
    globalThis.fetch = async (u, o) => { if (/-w\.json/.test(String(u))) await wait; return f1(u, o); }; const going = IB.fetch(true); await tick(40); eq([cnt('a'), told], [1, [[1, []]]], '지난 기록의 답을 기다리는 동안에도 새로 잰 것은 들어가 있다');
    free(); const both = await going; eq([cnt('a'), told, both.added, both.past.map((x) => x.n)], [3, [[1, []], [0, [2]]], 1, [2]], '지난 기록은 뒤에 따로 알린다'); await go(); eq([cnt('a'), told.slice(2)], [3, [[0, []]]], '다시 받아도 알릴 것이 없다');
    await start([mem('a', '김회원', { phone: dash(P1) })]); await main({ h: 'h1', hs: HS, hw: {}, items: [it('김회원', P1)] }); told.length = 0; globalThis.fetch = async (u, o) => { if (/-[wh]\.json/.test(String(u))) throw new TypeError('끊김'); return f1(u, o); }; await IB.fetch(true); eq([cnt('a'), told, IB.codes()[0].err, !!IB.codes()[0].past.err], [1, [[1, []], [0, []]], '', true], '지난 기록을 받지 못해도 새로 잰 것은 들어간다'); globalThis.fetch = f1; IB.onChange = null;
    await start([mem('a', '김회원')]); await main({ h: '', hs: HS, hw: {} }); await put('-w', { v: 1, dev: {} }); srv.f['-w'] = srv.f['-w'].replace(/"ct":"..../, '"ct":"AAAA'); await go(); w = await want(); eq(Object.keys(w.dev).length, 1, '표식 파일이 깨졌으면 새로 적는다');
    await start([]); await main({ h: '', hs: HS, hw: {} }); eq([await go(), IB.codes()[0].past.wait], [['', '-w'].length === 2 ? [['', '-w'], []] : 0, false], '회원이 하나도 없으면 적을 것도 기다릴 것도 없다');
    globalThis.fetch = real; delete globalThis.APP_CONFIG;
  }
  ok('이 폰의 회원 것만 표식으로 부탁하고, 바뀐 것만 받으며, 연결을 빼면 치운다');
  console.log('inbox_past: ' + n + '개 모두 통과');
  process.exit(0);
})().catch((e) => { console.log('실패 ' + (e && e.stack || e)); process.exit(1); });
