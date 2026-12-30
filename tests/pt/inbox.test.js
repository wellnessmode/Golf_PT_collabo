/* PT 수업일지 — 인바디를 누구에게 넣는가(pt/js/inbox.js). node tests/pt/inbox.test.js, 실패하면 종료 코드 1.
   대표님 2026-12-30: 이미 등록해 둔 회원에게 저절로 들어가야 하고, 번호를 적지 않았어도 이름이 같으면 일단 넣는다. 같은 이름이 여럿이면 횟수를 적고 수업하는 회원이다.
   이름과 번호는 모두 지어낸 것이다. */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/');
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store', 'inbox'].forEach((f) => require(P + f + '.js'));
const NG = globalThis.NG, S = NG.S, M = NG.M, DB = NG.DB, IB = NG.IB, T = IB._t;
let n = 0; const ok = (name) => console.log('ok ' + (++n) + ' ' + name), eq = assert.deepStrictEqual, tick = () => new Promise((r) => setTimeout(r, 5));

const P1 = '010-0000-1111', P2 = '010-0000-2222', P3 = '010-0000-3333', NOW = Date.now(), num = (p) => p.replace(/\D/g, '');
let seq = 0;
const it = (name, phone, o) => Object.assign({ k: 'aaaa' + String(++seq).padStart(6, '0'), who: { name, phone: phone || '' }, rec: { date: '2026-12-30', time: '10:' + String(seq % 60).padStart(2, '0'), w: 60 + seq / 10, smm: 25, pbf: 20 }, branch: '3호점' }, o);
const mem = (id, name, o) => Object.assign({ id, name, phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: NOW, consent: null, nextPlan: null }, o);
const bare = (id, name, o) => mem(id, name, Object.assign({ src: 'inbody', ibAt: NOW }, o));
const add = (mid, q, used) => [{ id: 'l_' + mid, memberId: mid, type: 'add', qty: q, note: '', at: NOW - 9 }].concat(used ? [{ id: 'p_' + mid, memberId: mid, type: 'prior', qty: -used, note: '', at: NOW - 10 }] : []);
const old = (id, mid, o) => Object.assign({ id, memberId: mid, date: '2026-12-01', time: '09:00', weight: 70, src: 'auto', k: 'bbbb' + id }, o);   // 2.2.3 이 넣어 둔 기록: 번호의 표식(ph)이 없다
function world(o) {
  T.reset(); IB.hold = null;
  Object.assign(S, { ready: true, members: o.members || [], sessions: o.sessions || [], ledger: o.ledger || [], inbody: o.inbody || [] }); T.set(o.items || []);
  return IB.apply();
}
const of = (mid) => M.inbodyOf(mid).map((r) => r.k).sort(), ks = (...l) => l.map((x) => x.k).sort(), ids = () => S.members.map((m) => m.id).sort(), why = (x) => T.target(x).why || '', made = () => S.members.filter((m) => m.src === 'inbody').map((m) => m.name + ' ' + m.phone).sort();

(async () => {
  // ---- 번호 ----
  for (const p of [P1, num(P1), '+82 10-0000-1111', '010 0000 1111', '0000-1111', '10-0000-1111']) {
    const a = it('다른 이름', P1); eq([world({ members: [mem('a', '김회원', { phone: p })], items: [a] }), of('a'), ids(), M.member('a').ibNm], [1, ks(a), ['a'], undefined], p);
  }
  ok('번호가 같으면 이름과 상관없이 그 회원에게 들어간다(연락처를 어떻게 적었든)');
  {
    const a = it('이회원', P1), b = it('박회원', P1);
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '이회원', { phone: P1 })], items: [a, b] });
    eq([of('b'), of('a'), why(b)], [ks(a), [], 'many'], '한 번호를 둘이 쓰면 이름이 같은 쪽, 둘 다 아니면 대기함');
    eq(IB.pending().mine.map((x) => [x.name, x.tail, x.reason]), [['박회원', '1111', 'many']]);
  }
  ok('한 번호를 여럿이 쓰면 이름까지 본다');

  // ---- 이름 ----
  {
    const a = it('김 회원', P1), m = mem('a', '김회원', { memo: '그대로' });
    eq([world({ members: [m, mem('b', '이회원')], items: [a] }), of('a'), ids(), m.phone, m.ibNm.p, m.ibNm.k === M.inbodyOf('a')[0].ph], [1, ks(a), ['a', 'b'], '', num(P1), true], '연락처는 트레이너가 적는 칸이라 채우지 않고 따로 적는다');
    const b = it('김회원', P1), c = it('', P1); T.set([a, b, c]); eq([IB.apply(), of('a'), ids()], [2, ks(a, b, c), ['a', 'b']], '다음부터는 그 번호로 들어간다(이름 없이 재어도)');
    m.phone = P1; IB.again(); eq([m.ibNm, of('a').length], [undefined, 3], '연락처에 그 번호를 적으면 이름으로 찾았다는 표시가 없어진다');
  }
  ok('연락처가 비어 있어도 이름이 같으면 들어간다');
  for (const [mine, theirs] of [['김회원', '김회원 님'], ['김회원 회원님', '김회원'], ['김회원(저녁)', '김회원'], ['김회원', '김회원2'], ['김회원A', '김회원'], ['Kim Lee', 'KIMLEE']]) { const a = it(theirs, P1); world({ members: [mem('a', mine)], items: [a] }); eq(of('a'), ks(a), mine + ' / ' + theirs); }
  for (const [mine, theirs] of [['김회원', '김회언'], ['kim', 'kin'], ['', '김회원'], ['김회원', '']]) { const a = it(theirs, P1); world({ members: [mem('a', mine)], items: [a] }); eq(of('a'), [], mine + ' / ' + theirs); }
  {
    const a = it('김회원2', P1), b = it('김회원', P2), all = () => [of('a').length, of('b').length, S.members.length];
    world({ members: [mem('a', '김회원'), mem('b', '김회원2')], ledger: add('a', 10, 1).concat(add('b', 10, 1)), items: [a] }); eq(all(), [0, 1, 2], '가르는 숫자까지 같은 회원이 있으면 그 회원이다');
    world({ members: [mem('a', '김회원'), mem('b', '김회원2')], ledger: add('a', 10, 1).concat(add('b', 10, 1)), items: [b, a] }); eq(all(), [1, 1, 2], '한쪽이 정해지면 남은 쪽도 정해진다');
    world({ members: [mem('a', '김회원'), mem('b', '김회원2', { phone: P3 })], items: [a] }); eq(all(), [0, 0, 3], '그 회원에게 다른 번호가 적혀 있다고 숫자가 없는 회원에게 넣지 않는다');
    world({ members: [mem('a', '김회원3')], items: [a] }); eq(all(), [0, 0, 2], '숫자가 서로 다르면 다른 사람이다'); world({ members: [mem('a', '김회원A')], items: [it('김회원B', P1)] }); eq(all(), [0, 0, 2]);
  }
  ok("이름은 띄어쓰기, 괄호 안의 메모, 끝의 '님', 같은 이름을 가르는 숫자를 빼고 견준다");
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원', { phone: P2 })], items: [a] });
    eq([of('a'), made()], [[], ['김회원 ' + P1]], '연락처에 다른 번호가 적혀 있으면 다른 사람일 수 있다');
    const x = S.members.filter((m) => m.src)[0]; eq(IB.twins('a'), [{ id: x.id, tail: '1111', n: 1, last: '2026-12-30' }], '대신 그 회원 화면에 보인다'); eq(IB.twins(x.id), []);
    IB.apart(x.id); eq([IB.twins('a'), M.member(x.id).ibSep], [[], 1], '다른 사람이라고 하면 다시 권하지 않는다'); delete x.ibSep;
    eq(IB.merge(x.id, 'a').n, 1); const m = M.member('a'); eq([of('a'), ids(), m.phone, m.ibPhone, m.ibNm], [ks(a), ['a'], P2, P1, undefined], '트레이너가 고르면 그 번호도 이 회원의 것이다. 연락처는 그대로다');
    const b = it('아무개', P1); T.set([a, b]); eq([IB.apply(), of('a')], [1, ks(a, b)]);
  }
  ok('연락처에 다른 번호가 적힌 회원에게는 저절로 넣지 않고, 회원 화면에서 한 번 누르면 들어간다');
  world({ members: [mem('a', '김회원', { phone: '1111' })], items: [it('김회원', P1)] }); eq(of('a').length, 1); world({ members: [mem('a', '김회원', { phone: '010-****-9999' })], items: [it('김회원', P1)] }); eq(of('a').length, 0);
  ok('연락처에 뒷자리만 적어 두었으면 그 뒷자리까지 같아야 한다');

  // ---- 같은 이름이 여럿 ----
  {
    const two = () => [mem('a', '김회원'), mem('b', '김회원')], a = it('김회원', P1), les = (mid) => ({ id: 's_' + mid, memberId: mid, status: 'done', startAt: NOW, entries: [], tx: [] });
    world({ members: two(), ledger: add('b', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '횟수를 적은 회원');
    world({ members: two(), sessions: [les('a')], items: [a] }); eq([of('a'), of('b')], [ks(a), []], '수업을 한 회원');
    world({ members: two(), ledger: add('a', 10, 10).concat(add('b', 20, 3)), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '횟수를 다 쓴 회원보다 수업 중인 회원');
    world({ members: [mem('a', '김회원', { out: NOW }), mem('b', '김회원')], ledger: add('a', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '만료회원으로 옮겨 둔 회원보다 유효회원');
    world({ members: two(), ledger: add('a', 10, 1).concat(add('b', 20, 3)), items: [a] }); eq([of('a'), of('b'), why(a), ids()], [[], [], 'many', ['a', 'b']], '둘 다 수업 중이면 정할 수 없다: 대기함');
    const r = IB.assign(a.k, 'b'); eq([r.ok, r.tel, M.member('b').phone, of('b'), IB.count()], [true, true, P1, ks(a), 0], '한 번 고르면 그 번호가 적힌다');
    const b = it('김회원', P1); T.set([a, b]); eq([IB.apply(), of('b')], [1, ks(a, b)], '다음부터는 묻지 않는다');
    world({ members: [mem('a', '김회원', { phone: P2 }), mem('b', '김회원')], ledger: add('a', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '번호를 아는 쪽은 그 번호로만 들어간다');
  }
  ok('같은 이름이 여럿이면 횟수를 적고 지금 수업하는 회원에게 들어간다');
  {
    const a = it('김회원', P1), b = it('김회원', P2);
    world({ members: [mem('a', '김회원')], items: [a, b] }); eq([of('a'), why(a), why(b), ids()], [[], 'many', 'many', ['a']], '이름이 같은 두 사람이 쟀다: 어느 쪽인지 이름으로는 알 수 없다');
    IB.assign(a.k, 'a'); eq([of('a'), M.member('a').phone, made()], [ks(a), P1, ['김회원 ' + P2]], '한쪽을 고르면 다른 쪽은 새 사람이다');
    world({ members: [mem('a', '김회원')], items: [a, b] }); IB.dismiss(b.k); eq([IB.apply(), of('a')], [1, ks(a)], '한쪽을 숨기면 남은 쪽이 들어간다');
    world({ members: [mem('a', '김회원')], items: [a, b] }); const r = IB.register(b.k); eq([r.member.ibSep, of(r.member.id), of('a')], [1, ks(b), ks(a)], '한쪽을 새로 등록하면 남은 쪽이 들어가고, 새로 등록한 사람은 합치지 않는다');
  }
  ok('같은 이름으로 두 사람이 재었으면 대기함에서 고른다');

  // ---- 번호 없이 잰 것 ----
  {
    const a = it('김회원', '');
    world({ members: [mem('a', '김회원', { phone: P2 })], items: [a] }); eq([of('a'), ids()], [ks(a), ['a']], '번호 없이 재면 이름으로만 찾는다');
    world({ members: [mem('a', '김회원', { phone: P2 }), mem('b', '김회원', { phone: P3 })], ledger: add('b', 10, 1), items: [a] }); eq(of('b'), ks(a));
    world({ members: [bare('x', '김회원', { phone: P2 }), mem('a', '김회원')], items: [a] }); eq([of('a'), of('x')], [ks(a), []], '인바디로 등록만 된 사람보다 회원');
    world({ members: [bare('x', '김회원', { phone: P2 })], items: [a] }); eq([of('x'), ids()], [ks(a), ['x']]);
    const b = it('이회원', ''); world({ items: [a, b, it('김회원', '')] }); eq([made(), S.inbody.length], [['김회원 ', '이회원 '], 3], '없는 사람은 한 번만 등록한다');
    const c = it('', ''); world({ members: [mem('a', '김회원')], items: [c] }); eq(why(c), 'none');
  }
  ok('번호 없이 이름만 적어 재어도 그 회원에게 들어간다');

  // ---- 2.2.3 이 따로 등록해 둔 사람 ----
  {
    const x = () => bare('x', '김회원', { phone: P1, goal: '체중 감량', memo: '오전' }), recs = () => [old('r1', 'x'), old('r2', 'x', { date: '2026-12-05' }), old('r3', 'b')];
    world({ members: [x(), mem('a', '김회원', { memo: '무릎' }), mem('b', '이회원')], inbody: recs() });
    let a = M.member('a'); eq([ids(), of('a'), of('b'), a.goal, a.memo, a.phone, a.ibNm.p], [['a', 'b'], ['bbbbr1', 'bbbbr2'], ['bbbbr3'], '체중 감량', '무릎 / 오전', '', num(P1)], '이름이 같은 회원에게 합친다');
    ok('따로 등록돼 있던 사람은 이름이 같은 기존 회원과 합쳐진다');
    eq([IB.again(), of('a').length], [{ made: 0, named: [], joined: [], added: 0 }, 2], '다시 돌려도 그대로다');
    world({ members: [x(), mem('a', '김회원', { phone: P2 })], inbody: recs() }); eq([ids(), IB.twins('a').length], [['a', 'x'], 1], '연락처에 다른 번호가 있으면 합치지 않는다');
    M.member('a').phone = '0000 1111'; const r = IB.again(); a = M.member('a'); eq([ids(), of('a').length, a.ibNm, r.joined.map((j) => [j.from, j.id, j.name, j.n])], [['a'], 2, undefined, [['x', 'a', '김회원', 2]]], '연락처를 그 번호로 고치면 합쳐진다');
    ok('연락처를 나중에 적으면 따로 등록돼 있던 인바디가 그 회원에게 온다');
    world({ members: [x(), mem('a', '박회원', { phone: P1 })], inbody: recs() }); a = M.member('a'); eq([ids(), a.ibNm.nm, IB.other(a.ibNm.nm, a)], [['a'], '김회원', true], '번호는 같고 이름이 다르면 합치되 표시를 남긴다');
    const sp = IB.split('a', null); eq([sp.member.name, sp.n, of('a'), a.phone, a.ibNm], ['김회원', 2, [], P1, undefined]); eq([IB.again().joined, ids().length], [[], 2], '따로 두기로 하면 다시 합치지 않는다');
    const f = it('김회원', P1), g = it('박회원', P1); T.set([f, g]); IB.apply(); eq([of(sp.member.id).includes(f.k), of('a')], [true, ks(g)], '한 번호를 둘이 쓴다: 이름대로 들어간다');
    ok('번호는 같은데 이름이 다르면 합친 뒤에도 도로 나눌 수 있다');
  }
  for (const [name, o] of [['수업', { sessions: [{ id: 's1', memberId: 'x', status: 'done', startAt: NOW, entries: [], tx: [] }] }], ['횟수', { ledger: add('x', 10) }], ['동의', { m: { consent: { rec: true, at: 1 } } }], ['철회한 동의', { m: { consentWas: { at: 1 } } }], ['운동일지 주소', { m: { rid: 'r' } }], ['횟수 요청', { m: { cr: { id: 1 } } }], ['CRM 번호', { m: { crmId: 'C1' } }], ['다음 계획', { m: { nextPlan: { items: [] } } }], ['총평', { m: { period: { text: '글' } } }]]) {
    world(Object.assign({ members: [bare('x', '김회원', Object.assign({ phone: P1 }, o.m)), mem('a', '김회원')], inbody: [old('r1', 'x')] }, { sessions: o.sessions, ledger: o.ledger }));
    eq([ids(), of('x'), IB.bare(M.member('x')), IB.merge('x', 'a').ok], [['a', 'x'], ['bbbbr1'], false, false], name + '이(가) 있으면 합치지 않는다');
  }
  ok('수업·횟수·동의·계획이 있는 사람은 합치거나 없애지 않는다');
  {
    const two = { members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P2 }), mem('a', '김회원')], inbody: [old('r1', 'x'), old('r2', 'y')] };
    world(two); eq([ids(), IB.twins('a').map((t) => t.tail).sort()], [['a', 'x', 'y'], ['1111', '2222']], '둘 가운데 누구인지 모르면 그대로 두고 회원 화면에서 고른다');
    IB.merge('y', 'a'); eq([ids(), of('a'), M.member('a').phone, IB.twins('a').map((t) => t.tail)], [['a', 'x'], ['bbbbr2'], P2, ['1111']]);
    world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [old('r1', 'x')] }); eq(ids(), ['a']);
    S.members = [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')]; S.inbody = [old('r1', 'x')]; IB.hold = (id) => id === 'x'; IB.again(); eq(ids(), ['a', 'x'], '그 사람의 창이 열려 있으면 기다린다'); IB.hold = null; IB.again(); eq(ids(), ['a']);
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P2 }), mem('a', '김회원', { phone: P2 }), mem('b', '김회원')], inbody: [old('r1', 'x'), old('r2', 'y')] }); eq([ids(), of('a'), of('b')], [['a', 'b'], ['bbbbr2'], ['bbbbr1']], '한 사람이 정해지면 남은 사람도 바로 정해진다');
    world({ members: [bare('x', '김회원'), bare('y', '김회원', { phone: P2 })], inbody: [old('r1', 'x'), old('r2', 'y')] }); eq(ids(), ['x', 'y'], '회원이 아닌 사람끼리는 합치지 않는다');
    world({ members: [bare('x', '이름 없음 1111', { phone: P1 }), mem('a', '김회원', { phone: P1 })], inbody: [old('r1', 'x')] }); eq([ids(), M.member('a').ibNm], [['a'], undefined], '이름 없이 잰 사람은 번호로 합치고 따로 표시하지 않는다');
    world({ members: [bare('x', '김회원', { phone: P1 }), Object.assign(mem('a', '김회원'), { sample: true }), Object.assign(mem('b', '김회원'), { archived: true })], inbody: [old('r1', 'x')] }); eq(ids(), ['a', 'b', 'x'], '샘플과 보관한 회원에게는 넣지 않는다');
  }
  ok('정할 수 없으면 합치지 않고, 창이 열려 있으면 기다린다');

  // ---- 다른 사람의 것이었을 때 ----
  {
    const a = it('김회원', P1), m = mem('a', '김회원'), mine = { id: 'i1', memberId: 'a', date: '2026-11-01', weight: 80 };
    world({ members: [m], items: [a], inbody: [mine] }); eq(M.inbodyOf('a').length, 2);
    const r = IB.split('a', null), y = r.member; eq([r.n, M.inbodyOf('a').map((x) => x.id), of(y.id), y.name, y.phone, y.ibSep, m.ibNm, m.phone], [1, ['i1'], ks(a), '김회원', P1, 1, undefined, ''], '그 번호로 잰 것만 나간다');
    const b = it('김회원', P1), c = it('김회원', P2); T.set([a, b, c]); IB.apply(); eq([of(y.id), of('a').filter(Boolean), m.ibNm.p], [ks(a, b), ks(c), num(P2)], '그 번호는 따로 둔 사람에게, 새 번호는 회원에게 들어간다');
    eq([IB.split('b', null).ok, IB.split('a', 'a').ok, IB.split('a', '없는 회원').ok], [false, false, false]); eq(of('a').filter(Boolean), ks(c));
  }
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원'), mem('b', '이회원', { phone: P3 }), mem('c', '박회원')], items: [a] });
    IB.split('a', 'b'); eq([of('a'), of('b'), M.member('b').phone, M.member('b').ibPhone], [[], ks(a), P3, P1], '번호가 있는 회원에게 옮기면 연락처를 바꾸지 않고 인바디 번호로 적는다');
    world({ members: [mem('a', '김회원'), mem('b', '이회원', { phone: P3 }), mem('c', '박회원')], items: [a] }); IB.split('a', 'c'); eq([of('c'), M.member('c').phone, M.member('c').ibPhone], [ks(a), P1, undefined]);
    const b = it('김회원', P2); world({ members: [mem('a', '김회원')], items: [a] }); T.set([a, b]); IB.apply(); const x = S.members.filter((m) => m.src)[0]; eq([of('a'), of(x.id)], [ks(a), ks(b)]);
    IB.split('a', x.id); eq([of('a'), of(x.id), IB.again().joined], [[], ks(a, b), []], '같은 이름으로 따로 등록된 사람에게 옮겨도 도로 합쳐지지 않는다');
  }
  ok('다른 사람의 것이었으면 그 번호로 잰 것만 옮기고, 다시 섞이지 않는다');

  // ---- 손으로 적어 둔 것 ----
  {
    const a = it('김회원', P1, { rec: { date: '2026-12-30', time: '10:00', w: 61.25, smm: 25, pbf: 20 } }), hand = { id: 'i1', memberId: 'a', date: '2026-12-30', weight: 61.3, fatPct: 21, memo: '결과지' }, m = mem('a', '김회원');
    world({ members: [m], items: [a], inbody: [hand] }); eq([M.inbodyOf('a').length, hand.k, hand.smm, hand.fatPct, hand.weight, hand.memo, hand.src], [1, a.k, 25, 21, 61.3, '결과지', undefined], '같은 날 같은 체중이면 하나로 두고 빈칸만 채운다');
    eq(IB.apply(), 0); const y = IB.split('a', null).member; eq([M.inbodyOf('a').map((x) => x.id), hand.k, of(y.id)], [['i1'], undefined, ks(a)], '다른 사람의 것이었으면 손으로 적은 것은 남는다');
    world({ members: [mem('a', '김회원')], items: [a], inbody: [{ id: 'i1', memberId: 'a', date: '2026-12-30', weight: 65 }] }); eq(M.inbodyOf('a').length, 2, '숫자가 다르면 둘 다 둔다');
    world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [old('r1', 'x', { date: '2026-12-30', weight: 61.3 }), { id: 'i1', memberId: 'a', date: '2026-12-30', weight: 61.3 }] }); eq([S.inbody.map((r) => [r.id, r.k])], [[['i1', 'bbbbr1']]], '합칠 때도 같다');
  }
  ok('결과지를 보고 손으로 먼저 적어 둔 날은 두 번 들어가지 않는다');

  // ---- 지운 회원, 저장 ----
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원')], items: [a] }); IB.dropMember(M.member('a')); S.members = []; S.inbody = [];
    const b = it('김회원', P1), c = it('김회원', P2); T.set([a, b, c]); IB.apply(); eq([why(b), made()], ['gone', ['김회원 ' + P2]], '지운 회원의 번호로 잰 것은 새로 등록하지 않는다(이름으로 찾은 번호도 함께 기억한다)');
    S.members.push(mem('z', '김회원')); IB.apply(); eq([why(b), of('z'), ids()], ['gone', ks(c), ['z']], '같은 이름의 회원을 새로 적어도 지운 번호는 넣지 않는다');
    world({ members: [mem('a', '김회원')], items: [] }); IB.dropMember(bare('x', '김회원', { phone: P1 })); T.set([b]); eq([IB.apply(), of('a')], [1, ks(b)], '따로 등록된 것을 지웠어도, 이름이 같은 회원이 있으면 그 회원에게 들어간다');
  }
  {
    const put = DB.put, del = DB.del, log = []; let bad = false;
    DB.put = (s, o) => { if (s !== 'kv') log.push('put ' + s + ' ' + o.id); return bad && s === 'inbody' ? Promise.reject(new Error('꽉 참')) : new Promise((r) => setTimeout(r, 1)); }; DB.del = (s, id) => { log.push('del ' + s + ' ' + id); return Promise.resolve(); };
    const w = () => ({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [old('r1', 'x'), old('r2', 'x')] });
    await tick(); log.length = 0;   // 앞의 시험들이 남긴 저장이 끝나기를 기다린다
    world(w()); eq(log.filter((x) => /^del/.test(x)), []); await tick(); eq(log.filter((x) => !/members a$/.test(x)), ['put inbody r1', 'put inbody r2', 'del members x'], '옮긴 기록이 다 적힌 뒤에 지운다');
    log.length = 0; bad = true; world(w()); await tick(); eq([log.filter((x) => /^del/.test(x)), of('a').length], [[], 2], '적지 못했으면 저장소에서 지우지 않는다: 다음에 이어서 합친다');
    DB.put = put; DB.del = del;
    S.ready = false; S.members = w().members; eq([IB.apply(), S.members.length], [0, 2], '회원을 읽기 전에는 아무것도 하지 않는다'); S.ready = true; DB.frozen = true; eq([IB.apply(), S.members.length], [0, 2]); DB.frozen = false;
  }
  ok('옮긴 기록을 저장한 뒤에만 따로 있던 사람을 지운다');

  // ---- 아무렇게나 섞어도 지켜야 할 것 ----
  let sd = 7; const rnd = (k) => { sd = (sd * 1103515245 + 12345) % 2147483648; return Math.floor(sd / 65536) % k; };
  for (let i = 0; i < 400; i++) {
    const nm = i % 2 ? ['김회원', '이회원', '박회원', ''] : ['김회원', '김회원2', '김회원3', ''], ph = [P1, P2, P3, '', '', '0000-2222'], ms = [], led = [], rs = [];
    for (let j = 0, c = 1 + rnd(5); j < c; j++) { const id = 'm' + j, b = rnd(3) === 0; ms.push((b ? bare : mem)(id, nm[rnd(3)], { phone: ph[rnd(6)] })); if (!b && rnd(2)) led.push(...add(id, 10, rnd(11))); if (rnd(2)) rs.push(old('q' + j, id)); }
    const its = []; for (let j = 0, c = rnd(6); j < c; j++) its.push(it(nm[rnd(4)], ph[rnd(5)]));
    const real = ms.filter((m) => m.src !== 'inbody').map((m) => [m.id, m.phone]), before = rs.length;
    world({ members: ms, ledger: led, inbody: rs, items: its }); const wait = its.filter((x) => why(x) && !S.inbody.some((r) => r.k === x.k)).length, snap = JSON.stringify([S.members, S.inbody]);
    assert(real.every(([id, p]) => M.member(id) && M.member(id).phone === p), '회원이 없어지거나 연락처가 바뀌지 않는다');
    assert(S.inbody.every((r) => M.member(r.memberId)), '임자 없는 기록이 없다'); eq(new Set(S.inbody.map((r) => r.k)).size, S.inbody.length, '한 측정은 한 번만'); eq(S.inbody.length + wait, before + its.length, '없어지는 측정이 없다');
    its.forEach((x) => { const r = S.inbody.find((y) => y.k === x.k), m = r && M.member(r.memberId), p = m && T.digits(m.phone); if (m && x.who.phone && p) assert(num(x.who.phone).endsWith(p), '연락처가 다른 회원에게 들어가지 않는다'); });
    eq([IB.apply(), JSON.stringify([S.members, S.inbody])], [0, snap], '다시 돌려도 달라지지 않는다');
  }
  ok('아무렇게나 섞은 400가지에서도 측정이 사라지거나 두 번 들어가지 않는다');
  console.log('inbox: ' + n + '개 모두 통과');
})().catch((e) => { console.log('실패 ' + (e && e.stack || e)); process.exit(1); });
