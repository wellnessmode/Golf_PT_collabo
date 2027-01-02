/* PT 수업일지 — 인바디를 누구에게 넣는가(pt/js/inbox.js). node tests/pt/inbox.test.js, 실패하면 종료 코드 1.
   대표님 2026-12-30: 이미 등록해 둔 회원에게 저절로 들어가야 하고, 번호를 적지 않았어도 이름이 같으면 일단 넣는다. 같은 이름이 여럿이면 횟수를 적고 수업하는 회원이다.
   지키는 것: 잰 것은 늘 저장한다 · 트레이너가 적거나 고른 것이 이름으로 찾은 것보다 앞선다 · 번호와 이름이 다 맞은 것이 아니면 보이고 도로 옮길 수 있다.
   이름과 번호는 모두 지어낸 것이다. */
'use strict';
const assert = require('assert'), path = require('path');
const P = path.join(__dirname, '../../pt/js/');
['exdata', 'util', 'logic', 'icons', 'db', 'sample', 'store', 'inbox'].forEach((f) => require(P + f + '.js'));
const NG = globalThis.NG, S = NG.S, M = NG.M, DB = NG.DB, IB = NG.IB, T = IB._t;
let n = 0; const ok = (name) => console.log('ok ' + (++n) + ' ' + name), eq = assert.deepStrictEqual, tick = () => new Promise((r) => setTimeout(r, 5));

const P1 = '010-0000-1111', P2 = '010-0000-2222', P3 = '010-0000-3333', NOW = Date.now(), num = (p) => p.replace(/\D/g, ''), TODAY = new Date(NOW + 9 * 3600000).toISOString().slice(0, 10);
let seq = 0;
const it = (name, phone, o) => Object.assign({ k: 'aaaa' + String(++seq).padStart(6, '0'), who: { name, phone: phone || '' }, rec: { date: TODAY, time: '10:' + String(seq % 60).padStart(2, '0'), w: 60 + seq / 10, smm: 25, pbf: 20 }, branch: '3호점' }, o);
const mem = (id, name, o) => Object.assign({ id, name, phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: NOW, consent: null, nextPlan: null }, o);
const bare = (id, name, o) => mem(id, name, Object.assign({ src: 'inbody', ibAt: NOW }, o));
const add = (mid, q, used) => [{ id: 'l_' + mid, memberId: mid, type: 'add', qty: q, note: '', at: NOW - 9 }].concat(used ? [{ id: 'p_' + mid, memberId: mid, type: 'prior', qty: -used, note: '', at: NOW - 10 }] : []);
const old = (id, mid, o) => Object.assign({ id, memberId: mid, date: '2026-12-01', time: '09:00', weight: 70, src: 'auto', k: 'bbbb' + id }, o);   // 2.2.3 이 넣어 둔 기록: 번호와 이름의 표식(ph, nk)이 없다
const was = (x, mid, o) => old('ib' + x.k, mid, Object.assign({ k: x.k }, o));   // 상자의 그 측정을 2.2.3 이 넣어 둔 것
// codes = 연결한 지점 · items 가 null 이면 앱을 연 뒤로 아직 받지 못했다
function world(o) {
  T.reset(o.codes); IB.hold = null;
  Object.assign(S, { ready: true, members: o.members || [], sessions: o.sessions || [], ledger: o.ledger || [], inbody: o.inbody || [] }); if (o.items !== null) T.set(o.items || []);
  return IB.apply();
}
const two = () => [mem('a', '김회원'), mem('b', '김회원')], both = () => add('a', 10, 1).concat(add('b', 20, 3));   // 둘 다 수업 중인 같은 이름의 회원
const of = (mid) => M.inbodyOf(mid).map((r) => r.k).sort(), ks = (...l) => l.map((x) => x.k).sort(), ids = () => S.members.map((m) => m.id).sort(), why = (x) => T.target(x).why || '';
const made = () => S.members.filter((m) => m.src === 'inbody').map((m) => m.name + ' ' + m.phone).sort(), auto = (tail) => S.members.filter((m) => m.src === 'inbody' && m.phone.slice(-4) === (tail || ''))[0];
const by = (id) => IB.links(M.member(id)).map((x) => x.by + ' ' + x.nm + ' ' + x.tail + ' ' + x.n), ask = () => IB.pending().mine.map((x) => [x.name, x.tail, x.reason]).sort(), v = (id, i) => IB.links(M.member(id))[i || 0].v;
const get = (l) => { T.set(l); return IB.apply(); };

(async () => {
  // ---- 번호 ----
  for (const p of [P1, num(P1), '+82 10-0000-1111', '010 0000 1111', '0000-1111', '10-0000-1111']) {
    const a = it('김회원', P1); eq([world({ members: [mem('a', '김회원', { phone: p })], items: [a] }), of('a'), ids(), by('a'), M.member('a').phone], [1, ks(a), ['a'], [], p], p);
  }
  ok('번호와 이름이 같으면 그 회원에게 들어가고 따로 보일 것이 없다(연락처를 어떻게 적었든)');
  {
    const a = it('이회원', P1); world({ members: [mem('a', '김회원', { phone: P1 })], items: [a] });
    eq([of('a'), ids(), by('a'), IB.links(M.member('a'))[0].other], [ks(a), ['a'], ['p 이회원 1111 1'], true], '번호만 같으면 넣되 이름이 다르다고 보인다');
    const b = it('김회원', P1), c = it('', P1); get([a, b, c]); eq([of('a'), by('a')], [ks(a, b, c), ['p 이회원 1111 1']], '이름까지 같은 것과 이름 없이 잰 것은 그 회원의 것이다');
    const y = IB.split('a', v('a'), null).member; eq([y.name, y.phone, of(y.id), of('a'), by('a')], ['이회원', P1, ks(a), ks(b, c), []], '한 번호를 둘이 쓴다: 옮기면 그 이름으로 잰 것만 나간다');
    const d = it('이회원', P1), e = it('김회원', P1); get([a, b, c, d, e]); eq([of(y.id), of('a'), IB.again().joined], [ks(a, d), ks(b, c, e), []], '다음부터도 이름대로 들어간다');
  }
  ok('번호는 같고 이름이 다르면 넣고 보이며, 옮기면 그 이름으로 잰 것만 나간다');
  {
    const a = it('이회원', P1), b = it('박회원', P1);
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '이회원', { phone: P1 })], items: [a, b] });
    eq([of('b'), of('a'), of(auto('1111').id), ask()], [ks(a), [], ks(b), [['박회원', '1111', 'many']]], '한 번호를 둘이 쓰면 이름이 같은 쪽, 둘 다 아니면 따로 저장하고 묻는다');
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '이회원')], items: [a] }); eq([of('b'), of('a'), by('b')], [ks(a), [], ['n 이회원 1111 1']], '번호를 적은 회원의 이름이 다르고 이름이 같은 회원이 따로 있으면(가족이 한 번호를 쓴다) 이름이 같은 회원이다');
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '김회원', { phone: P1 })], ledger: add('a', 10, 10).concat(add('b', 20, 3)), items: [it('김회원', P1)] }); eq([of('a').length, of('b').length, ask()], [0, 1, []], '한 사람을 두 번 등록했으면(재등록) 지금 수업하는 쪽이다');
  }
  {
    const a = it('이회원', P1), b = it('박회원', P1); world({ members: [mem('a', '김회원', { phone: P1 })], items: [a, b] }); eq(by('a'), ['p 이회원 1111 1', 'p 박회원 1111 1']); const y = IB.split('a', v('a'), null).member; eq([of(y.id), of('a')], [ks(a), ks(b)], '가족이 한 번호를 쓰면 이름마다 다른 사람이다: 고른 이름만 나간다');
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '이회원')] }); T.set([a]); eq([IB.again().joined, of('b')], [[], ks(a)], '이름이 같은 회원에게 처음부터 바로 들어간다');
    world({ members: [mem('a', '김회원')], items: [a] }); IB.merge(auto('1111').id, 'a'); IB.split('a', v('a'), null); M.member('a').phone = P1; const c = it('김회원', P1); get([a, c]); eq([of('a'), of(auto('1111').id)], [ks(c), ks(a)], '아니라고 한 것은 그 이름으로 잰 것뿐이다: 번호를 이 회원의 연락처에 적으면 이 회원의 이름으로 잰 것은 들어온다');
  }
  ok('한 번호를 여럿이 쓰면 이름까지 본다');
  {
    const a = it('김회원', P1), b = it('김회원', P1), c = it('김회원', P1), l = () => two().map((m) => Object.assign(m, { phone: P1 }));
    world({ members: l(), ledger: both(), items: [a] }); eq([of('a'), of('b'), ask()], [[], [], [['김회원', '1111', 'many']]]); IB.merge(auto('1111').id, 'b'); get([a, b]); eq([of('b'), by('b'), IB.count()], [ks(a, b), ['t 김회원 1111 2'], 0], '한 번 고르면 다음부터 묻지 않는다. 고른 것이라 보인다');
    IB.split('b', v('b'), 'a'); get([a, b, c]); eq([of('a'), of('b'), IB.count()], [ks(a, b, c), [], 0], '잘못 골랐으면 옮기고, 그 뒤로는 그쪽에 들어간다');
    world({ members: l(), ledger: both(), items: [a] }); IB.apart(auto('1111').id, 'a'); eq([of('b'), IB.count()], [ks(a), 0], '한 회원이 아니라고 하면 다른 회원의 것이다');
    world({ members: l().slice(0, 1), ledger: both(), items: [a] }); eq([of('a'), by('a')], [ks(a), []]); S.members.push(l()[1]); get([a, b]); eq(ask().length, 1); IB.merge(auto('1111').id, 'a'); get([a, b, c]); eq([of('a'), IB.count()], [ks(a, b, c), 0], '전부터 있던 회원을 골라도 다시 묻지 않는다');
  }
  ok('번호와 이름이 다 같은 회원이 둘이면 한 번 묻고, 고른 뒤에는 묻지 않는다');

  // ---- 이름 ----
  {
    const a = it('김 회원', P1), m = mem('a', '김회원', { memo: '그대로' });
    eq([world({ members: [m, mem('b', '이회원')], items: [a] }), of('a'), ids(), m.phone, by('a'), IB.from(m, M.inbodyOf('a')[0]).v === v('a')], [1, ks(a), ['a', 'b'], '', ['n 김 회원 1111 1'], true], '연락처는 트레이너가 적는 칸이라 채우지 않고 따로 적는다');
    const b = it('김회원', P1), c = it('', P1), d = it('아무개', P1); eq([get([a, b, c, d]), of('a'), made(), by('a')], [3, ks(a, b, c), ['아무개 ' + P1], ['n 김 회원 1111 3']], '다음부터는 그 번호로 들어간다(이름 없이 재어도). 옮길 때도 함께 나간다');
    eq([IB.twins('a').map((x) => x.nm + ' ' + x.tail + ' ' + x.n), IB.twins('b'), ask()], [['아무개 1111 1'], [], []], '이름으로 찾은 번호는 짐작이다: 그 번호를 함께 쓰는 다른 사람(어머니)까지 따라 들어가지 않고, 회원 화면에서 권한다');
    m.phone = P1; const r = IB.again(); eq([of('a').length, ids(), r.parted, by('a')], [4, ['a', 'b'], [], ['p 아무개 1111 1']], '연락처에 그 번호를 적으면 맞는 것이라 표시가 없어진다. 이름이 다른 것만 남아 보인다');
    IB.split('a', v('a'), null); eq([of('a'), by('a')], [ks(a, b, c), []]); m.phone = P2; IB.again(); eq([of('a'), by('a')], [ks(a, b, c), ['o 김 회원 1111 3']], '연락처에 적어 맞는 것이 된 번호는, 연락처를 또 바꾸어도 따로 빼지 않는다');
  }
  ok('연락처가 비어 있어도 이름이 같으면 들어간다');
  for (const [mine, theirs] of [['김회원', '김회원 님'], ['김회원 회원님', '김회원'], ['김회원(저녁)', '김회원'], ['김회원', '김회원2'], ['김회원A', '김회원'], ['김회원1111', '김회원'], ['김회원 1111', '김회원'], ['김회원(1111)', '김회원'], ['김회원', '김회원1111'], ['Kim Lee', 'KIMLEE']]) { const a = it(theirs, P1); world({ members: [mem('a', mine)], items: [a] }); eq(of('a'), ks(a), mine + ' / ' + theirs); }
  for (const [mine, theirs] of [['김회원', '김회언'], ['kim', 'kin'], ['', '김회원'], ['김회원', ''], ['김회원2222', '김회원'], ['김회원(2222)', '김회원'], ['김회원 어머니', '김회원'], ['저녁 김회원', '김회원']]) { const a = it(theirs, P1); world({ members: [mem('a', mine)], items: [a] }); eq([of('a'), S.inbody.length], [[], 1], mine + ' / ' + theirs); }
  world({ items: [it('김회원1111', ''), it('김회원2222', '')] }); eq(S.members.length, 2); world({ members: [mem('a', '김회원', { phone: P2 })], items: [it('김회원1111', '')] }); eq(of('a'), [], '뒷자리가 서로 다르면 다른 사람이다');
  world({ members: [mem('a', '저녁 김회원'), mem('b', '김회원 어머니'), mem('c', '이회원')], items: [it('김회원', P1)] }); eq(['a', 'b', 'c'].map((x) => IB.twins(x).length), [1, 1, 0]);
  ok("이름은 띄어쓰기, 괄호 안의 메모, 끝의 '님'·번호 뒷자리를 빼고 견준다. 다른 말이 더 붙은 이름은 회원 화면에서 권하기만 한다");
  {
    const a = it('김회원2', P1), b = it('김회원', P2), all = () => [of('a').length, of('b').length, S.members.length], l = add('a', 10, 1).concat(add('b', 10, 1)), m = (o) => [mem('a', '김회원'), mem('b', '김회원2', o)];
    world({ members: m(), ledger: l, items: [a] }); eq(all(), [0, 1, 2], '가르는 숫자까지 같은 회원이 있으면 그 회원이다');
    world({ members: m(), ledger: l, items: [b, a] }); eq(all(), [1, 1, 2], '한쪽이 정해지면 남은 쪽도 정해진다');
    world({ members: m({ phone: P3 }), items: [a] }); eq(all(), [0, 0, 3], '그 회원에게 다른 번호가 적혀 있다고 숫자가 없는 회원에게 넣지 않는다');
    world({ members: [mem('a', '김회원3')], items: [a] }); eq(all(), [0, 0, 2], '숫자가 서로 다르면 다른 사람이다'); world({ members: [mem('a', '김회원A')], items: [it('김회원B', P1)] }); eq(all(), [0, 0, 2]);
  }
  ok('같은 이름을 가르려고 붙인 숫자나 영문은 둘 다 있을 때만 견준다');
  {
    const a = it('김회원', P1); world({ members: [mem('a', '김회원', { phone: P2 })], items: [a] });
    eq([of('a'), made()], [[], ['김회원 ' + P1]], '연락처에 다른 번호가 적혀 있으면 다른 사람일 수 있다'); const x = auto('1111');
    eq([IB.twins('a'), IB.twins(x.id), ask()], [[{ id: x.id, nm: '', tail: '1111', n: 1, last: TODAY }], [], []], '대신 그 회원 화면에 보인다. 대기함에서 묻지는 않는다');
    IB.apart(x.id, 'a'); eq([IB.twins('a'), ids().length], [[], 2], '다른 사람이라고 하면 다시 권하지 않는다'); delete M.member('a').ibNo;
    eq(IB.merge(x.id, 'a').n, 1); const m = M.member('a'); eq([of('a'), ids(), m.phone, by('a')], [ks(a), ['a'], P2, ['t 김회원 1111 1']], '트레이너가 고르면 그 번호로 재는 것도 이 회원의 것이다. 연락처는 그대로다');
    const b = it('김회원', P1); eq([get([a, b]), of('a')], [1, ks(a, b)]);
    const y = IB.split('a', v('a'), null).member; eq([of('a'), of(y.id), m.phone, by('a'), IB.twins('a'), IB.again().joined], [[], ks(a, b), P2, [], [], []], '잘못 눌렀으면 도로 뺄 수 있고, 뺀 것은 다시 권하지 않는다');
  }
  ok('연락처에 다른 번호가 적힌 회원에게는 저절로 넣지 않고, 회원 화면에서 한 번 누르면 들어가고 도로 뺄 수 있다');
  for (const [tel, k] of [['1111', 1], ['배우자 1111', 1], ['010-****-1111', 1], ['010-****-9999', 0], ['9999', 0], ['카톡으로 연락', 1], ['02-555-1234 회사', 1]]) { world({ members: [mem('a', '김회원', { phone: tel })], items: [it('김회원', P1)] }); eq([of('a').length, M.member('a').phone], [k, tel], tel); }
  ok('연락처에 뒷자리만 적어 두었으면 그 뒷자리까지 같아야 하고, 휴대폰 번호가 아닌 글은 보지 않는다');

  // ---- 같은 이름이 여럿 ----
  {
    const a = it('김회원', P1), les = (mid) => ({ id: 's_' + mid, memberId: mid, status: 'done', startAt: NOW, entries: [], tx: [] });
    world({ members: two(), ledger: add('b', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '횟수를 적은 회원');
    world({ members: two(), sessions: [les('a')], items: [a] }); eq([of('a'), of('b')], [ks(a), []], '수업을 한 회원');
    world({ members: two(), ledger: add('a', 10, 10).concat(add('b', 20, 3)), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '횟수를 다 쓴 회원보다 수업 중인 회원');
    world({ members: [mem('a', '김회원', { out: NOW }), mem('b', '김회원')], ledger: add('a', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '만료회원으로 옮겨 둔 회원보다 유효회원');
    world({ members: [mem('a', '김회원', { phone: P2 }), mem('b', '김회원')], ledger: add('a', 20, 3), items: [a] }); eq([of('a'), of('b')], [[], ks(a)], '번호를 아는 쪽은 그 번호로만 들어간다');
    world({ members: [mem('a', '김회원1111'), mem('b', '김회원')], ledger: both(), items: [a] }); eq([of('a'), of('b')], [ks(a), []], '뒷자리까지 맞는 회원이 먼저다');
  }
  ok('같은 이름이 여럿이면 횟수를 적고 지금 수업하는 회원에게 들어간다');
  {
    const a = it('김회원', P1), b = it('김회원', P1), c = it('김회원', ''), d = it('김회원', ''), one = (o, led, l) => world({ members: [mem('o', '김회원', o)], ledger: led, items: l || [a] }), neu = (q) => { S.members.push(mem('w', '김회원')); if (q) S.ledger = S.ledger.concat(add('w', q)); };
    const then = (l) => { T.set(l); const r = IB.again(); return [of('o'), of('w'), r.named.length + r.joined.length]; };   // 끝의 수: 다른 회원을 거쳐서 들어갔으면 0 이 아니다
    one({}, add('o', 30, 30)); eq([of('o'), M.dirOf(M.member('o'))], [ks(a), 'done'], '만료회원뿐이면 그 회원에게 넣는다'); neu(20);
    { const r = IB.again(); eq([of('o'), of('w'), by('w'), r.joined.map((x) => [x.from, x.id, x.n])], [[], ks(a), ['n 김회원 1111 1'], [['', 'w', 1]]], '같은 이름으로 다시 등록해 수업하면 그쪽으로 모은다'); }
    get([a, b, c]); eq([of('o'), of('w'), ask()], [[], ks(a, b, c), []]); S.ledger = S.ledger.filter((x) => x.memberId !== 'w').concat(add('w', 20, 20)); IB.again(); eq([of('o'), of('w').length], [[], 3], '그 뒤에 끝나도 되돌아가지 않는다');
    one({}, add('o', 30, 30), [c]); eq(of('o'), ks(c)); neu(20); IB.again(); eq([of('o'), of('w')], [[], ks(c)], '번호 없이 잰 것도 같다');
    one({ phone: P2 }, add('o', 30, 30), [c]); IB.again(); eq([of('o'), S.members.length], [ks(c), 1], '연락처가 적힌 회원에게서 번호 없이 잰 것을 떼어 내지 않는다');
    one({}, []); neu(20); IB.again(); eq([of('o'), of('w')], [[], ks(a)], '횟수를 적지 않은 회원에게 넣어 두었다가, 횟수를 적은 같은 이름의 회원이 생겼다');
    one({}, []); S.ledger = add('o', 10, 1); IB.again(); neu(20); IB.again(); eq([of('o'), of('w')], [ks(a), []], '그 회원이 먼저 수업을 시작했으면 그대로 둔다'); S.ledger = add('o', 10, 10).concat(add('w', 20)); IB.again(); eq([of('o'), of('w')], [ks(a), []], '그 뒤에 끝나도 남는다');
    one({}, add('o', 30, 3), [a, c]); S.ledger = add('o', 30, 30); neu(20); IB.again(); eq([of('o'), of('w')], [ks(a, c), []], '수업하는 동안 들어온 것은 끝난 뒤에도 그 회원에게 남는다'); get([a, b, c, d]); eq([of('o'), of('w'), ask()], [ks(a, c), ks(b, d), []], '끝난 뒤에 재는 것은 같은 이름으로 지금 수업하는 회원에게 넣는다');
    { const f = it('김회원', P1); IB.split('w', v('w'), 'o'); get([a, b, c, d, f]); eq([of('o').includes(f.k), of('w').includes(f.k)], [true, false], '아니라고 옮기면 그 뒤로는 옮긴 쪽이다'); }
    one({}, add('o', 30, 3)); neu(20); eq(then([a, b]), [ks(a, b), [], 0], '아직 수업하는 회원이면 같은 이름의 회원이 또 생겨도 그대로다');
    one({}, add('o', 30, 3)); S.ledger = add('o', 30, 30); neu(); eq(then([a, b]).slice(0, 2), [ks(a), ks(b)], '횟수를 아직 적지 않은 유효회원이어도 만료회원보다 먼저다');
    one({}, add('o', 30, 3)); S.ledger = add('o', 30, 30).concat(add('w', 20, 20)); neu(); eq(then([a, b]), [ks(a, b), [], 0], '둘 다 만료회원이면 넣어 두었던 쪽이다');
    one({ phone: P1 }, add('o', 30, 30)); neu(20); eq(then([a, b]), [ks(a, b), [], 0], '연락처에 적은 번호면 만료회원이어도 그 회원이다');
    one({ phone: P1 }, add('o', 30, 3)); M.member('o').phone = P2; S.ledger = add('o', 30, 30); neu(20); eq(then([a, b]), [ks(a, b), [], 0], '전에 연락처에 적어 두었던 번호도 같다');
    world({ members: [mem('o', '김회원', { phone: P2 })], ledger: add('o', 30, 30), items: [a] }); IB.merge(auto('1111').id, 'o'); neu(20); eq(then([a, b]), [ks(a, b), [], 0], '골라서 넣은 것이면 그 회원이다');
  }
  ok('이름으로 넣어 둔 회원이 만료회원이면, 같은 이름으로 다시 등록해 수업하는 회원에게 들어간다');
  {
    const a = it('김회원', P1); world({ members: two(), ledger: both(), items: [a] }); let x = auto('1111');
    eq([of('a'), of('b'), of(x.id), ask(), IB.count(), ['a', 'b'].map((m) => IB.twins(m).length), IB.made()], [[], [], ks(a), [['김회원', '1111', 'many']], 1, [1, 1], 0], '둘 다 수업 중이면 정할 수 없다: 저장해 두고 대기함과 두 회원 화면에서 묻는다');
    T.set([]); IB.apply(); eq([S.inbody.length, IB.count()], [1, 1], '상자에서 지워진 뒤에도(최근 것만 있다) 남아 있고 계속 묻는다');
    eq([IB.merge(x.id, 'b').ok, of('b'), M.member('b').phone, by('b'), IB.count(), IB.twins('a')], [true, ks(a), '', ['t 김회원 1111 1'], 0, []], '한 번 고르면 끝난다');
    const b = it('김회원', P1); eq([get([a, b]), of('b')], [1, ks(a, b)], '다음부터는 묻지 않는다');
    world({ members: two(), ledger: both(), items: [a] }); x = auto('1111'); const r = IB.apart(x.id, 'a'); eq([of('b'), r.joined.map((j) => [j.from === x.id, j.id]), by('b'), IB.count()], [ks(a), [[true, 'b']], ['n 김회원 1111 1'], 0], '한 회원이 아니라고 하면 남은 회원의 것이다');
    world({ members: two(), ledger: both(), items: [a] }); x = auto('1111'); IB.apart(x.id); eq([IB.count(), of(x.id), ['a', 'b'].map((m) => IB.twins(m).length)], [0, ks(a), [0, 0]], '대기함에서 다른 사람이라고 하면 모두 아니다. 다시 묻지 않는다');
    eq([get([a, b]), of(x.id)], [1, ks(a, b)]);
    for (const [o, r, k] of [[{}, {}, 1], [{ memo: '오전' }, {}, 0], [{}, { date: new Date(NOW - 40 * 86400000).toISOString().slice(0, 10) }, 0]]) { world({ members: two().concat(bare('x', '김회원', Object.assign({ phone: P1 }, o))), ledger: both(), inbody: [old('r1', 'x', Object.assign({ date: TODAY }, r))] }); eq([IB.count(), IB.twins('a').length], [k, 1], '무엇을 적어 두었거나 한 달이 지난 사람은 대기함에서 묻지 않고 회원 화면에만 보인다'); }
  }
  ok('누구인지 정할 수 없으면 따로 저장해 두고 묻는다');
  {
    const a = it('김회원', P1), b = it('김회원', P2), w = () => world({ members: [mem('a', '김회원')], ledger: add('a', 10, 1), items: [a, b] });
    w(); eq([of('a'), S.inbody.length, ask()], [[], 2, [['김회원', '1111', 'many'], ['김회원', '2222', 'many']]], '이름이 같은 두 사람이 쟀다: 어느 쪽인지 이름으로는 알 수 없다');
    T.set([b]); IB.apply(); eq([of('a'), S.inbody.length, IB.count()], [[], 2, 2], '한쪽이 상자에서 먼저 지워졌다고 남은 쪽을 넣지 않는다');
    IB.merge(auto('1111').id, 'a'); eq([of('a'), of(auto('2222').id), IB.count(), IB.twins('a').length], [ks(a), ks(b), 0, 1], '한쪽을 고르면 다른 쪽은 다른 사람이다');
    w(); IB.apart(auto('2222').id, 'a'); eq([of('a'), of(auto('2222').id), by('a')], [ks(a), ks(b), ['n 김회원 1111 1']], '한쪽이 아니라고 하면 남은 쪽이 들어간다');
    w(); M.member('a').phone = P2; IB.again(); eq([of('a'), of(auto('1111').id), by('a')], [ks(b), ks(a), []], '연락처에 번호를 적어도 정해진다');
  }
  ok('같은 이름으로 두 사람이 재었으면 고를 때까지 어느 쪽도 넣지 않는다');

  // ---- 번호 없이 잰 것 ----
  {
    const a = it('김회원', ''), one = (id, m) => [of(id), by(id), ids().length === m];
    world({ members: [mem('a', '김회원', { phone: P2 })], items: [a] }); eq(one('a', 1), [ks(a), ['n 김회원  1'], true], '번호 없이 재면 이름으로만 찾고, 그렇게 넣었다고 보인다');
    const y = IB.split('a', v('a'), null).member; eq([y.phone, of(y.id), of('a'), M.member('a').phone], ['', ks(a), [], P2], '다른 사람의 것이면 옮긴다'); const a2 = it('김회원', ''); get([a, a2]); eq([of(y.id), of('a')], [ks(a, a2), []]);
    world({ members: [mem('a', '김회원', { phone: P2 }), mem('b', '김회원', { phone: P3 })], ledger: add('b', 10, 1), items: [a] }); eq(of('b'), ks(a));
    world({ members: two(), ledger: both(), items: [a] }); eq([S.inbody.length, ask()], [1, [['김회원', '', 'many']]], '정할 수 없으면 저장해 두고 묻는다'); IB.merge(auto('').id, 'a'); eq([of('a'), IB.count()], [ks(a), 0]); get([a, a2]); eq(of('a'), ks(a, a2), '다음부터는 묻지 않는다');
    world({ members: [bare('x', '김회원', { phone: P2 }), mem('a', '김회원', { phone: P3 })], items: [a], inbody: [old('r1', 'x')] }); eq([of('a'), of('x')], [ks(a), ['bbbbr1']], '인바디로 등록만 된 사람보다 회원');
    world({ members: [bare('x', '김회원', { phone: P2 })], items: [a] }); eq([of('x'), ids()], [ks(a), ['x']]);
    const b = it('이회원', ''); world({ items: [a, b, it('김회원', '')] }); eq([made(), S.inbody.length], [['김회원 ', '이회원 '], 3], '없는 사람은 한 번만 등록한다');
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P2 })], items: [a] }); eq([of('x'), of('y'), ids().length], [[], [], 3], '등록만 된 같은 이름이 둘이면 누구인지 몰라 따로 둔다');
    const e = it('', P1), f = it('이회원', P1), h = it('이회원', P2); world({ items: [e] }); eq(made(), ['이름 없음 1111 ' + P1]); get([e, f]); eq([made(), S.inbody.length], [['이회원 ' + P1], 2], '이름 없이 등록된 사람은 이름을 적어 재면 이름이 채워진다'); world({ items: [b] }); get([b, h]); eq([made(), S.inbody.length], [['이회원 ' + P2], 2], '번호 없이 등록된 사람은 번호가 채워진다');
    const c = it('', ''), d = it('', ''); world({ members: [mem('a', '김회원'), mem('b', '이회원')], items: [c, d] }); eq([why(c), IB.pending().none.length, S.inbody.length], ['none', 2, 0]);
    IB.assign(c.k, 'a'); IB.assign(d.k, 'a'); eq([of('a'), by('a'), IB.count()], [ks(c, d), ['t   1', 't   1'], 0], '이름도 번호도 없으면 고른 회원에게 넣고 하나씩 보인다');
    IB.split('a', v('a', 1), 'b'); eq([of('a'), of('b')], [ks(c), ks(d)], '잘못 골랐으면 그 측정만 옮긴다');
  }
  ok('번호 없이 이름만 적어 재어도 그 회원에게 들어가고, 옮길 수 있다');

  // ---- 2.2.3 이 따로 등록해 둔 사람 ----
  {
    const x = (o) => bare('x', '김회원', Object.assign({ phone: P1 }, o)), recs = () => [old('r1', 'x'), old('r2', 'x', { date: '2026-12-05' }), old('r3', 'b')];
    world({ members: [x(), mem('a', '김회원', { memo: '무릎' }), mem('b', '이회원')], inbody: recs() }); let a = M.member('a');
    eq([ids(), of('a'), of('b'), a.memo, a.phone, by('a'), IB.went('x')], [['a', 'b'], ['bbbbr1', 'bbbbr2'], ['bbbbr3'], '무릎', '', ['n 김회원 1111 2'], 'a'], '이름이 같은 회원에게 합친다');
    eq([IB.again(), of('a').length], [{ made: 0, named: [], joined: [], parted: [], past: [], cut: [], added: 0 }, 2], '다시 돌려도 그대로다');
    ok('따로 등록돼 있던 사람은 이름이 같은 기존 회원과 합쳐진다');
    for (const o of [{ goal: '체중 감량' }, { memo: '오전' }, { caution: '허리' }, { gender: 'F' }]) { world({ members: [x(o), mem('a', '김회원')], inbody: recs() }); eq([ids(), IB.twins('a').length, IB.count()], [['a', 'x'], 1, 0], '트레이너가 무엇을 적어 두었으면 이름만 보고 합치지 않고 회원 화면에서 고른다'); }
    world({ members: [x(), mem('a', '김회원')], inbody: recs().concat({ id: 'i9', memberId: 'x', date: '2026-11-01', weight: 55 }) }); eq(ids(), ['a', 'x'], '손으로 적은 인바디가 있어도 같다');
    const c = it('김회원', P1); get([c]); eq([of('x').includes(c.k), of('a')], [true, []], '그동안 그 사람이 재는 것은 그 사람에게 들어간다');
    IB.merge('x', 'a'); eq([M.inbodyOf('a').length, by('a')], [4, ['t 김회원 1111 4']]); let y = IB.split('a', v('a'), null).member; eq([M.inbodyOf('a').length, M.inbodyOf(y.id).length], [0, 4], '합쳤다가 도로 나누면 손으로 적은 것까지 함께 나간다');
    ok('트레이너가 따로 적어 둔 것이 있는 사람은 저절로 합치지 않는다');
    world({ members: [x({ goal: '체중 감량', memo: '오전 / 무릎', gender: 'F', birthYear: 1990 }), mem('a', '김회원', { phone: P1, memo: '무릎' })], inbody: recs() }); a = M.member('a');
    eq([ids(), a.goal, a.memo, a.gender, a.birthYear, by('a')], [['a'], '체중 감량', '무릎 / 오전', 'F', 1990, []], '번호와 이름이 다 맞으면 적어 둔 것까지 합친다');
    world({ members: [x({ goal: '체중 감량', caution: '허리', memo: '오전 / 무릎' }), mem('a', '김회원', { memo: '무릎', caution: '무릎 / 어깨' })], inbody: recs() }); IB.merge('x', 'a'); a = M.member('a'); eq([a.goal, a.caution, a.memo], ['체중 감량', '무릎 / 어깨 / 허리', '무릎 / 오전']);
    y = IB.split('a', v('a'), null).member; eq([[a.goal, a.caution, a.memo], [y.goal, y.caution, y.memo]], [['', '무릎 / 어깨', '무릎'], ['체중 감량', '허리', '오전 / 무릎']], '도로 나누면 글도 제자리로 간다');
    ok('합칠 때 적어 둔 글을 잃지 않고, 도로 나누면 제자리로 돌아간다');
  }
  {
    const w = (p) => world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원', { phone: p })], inbody: [old('r1', 'x'), old('r2', 'x')] });
    w(P2); eq([ids(), IB.twins('a').length], [['a', 'x'], 1], '연락처에 다른 번호가 있으면 합치지 않는다');
    M.member('a').phone = '0000 1111'; let r = IB.again(); eq([ids(), of('a').length, by('a'), r.joined], [['a'], 2, [], [{ from: 'x', id: 'a', name: '김회원', n: 2 }]], '연락처를 그 번호로 고치면 합쳐진다');
    w(''); eq(by('a'), ['n 김회원 1111 2']); M.member('a').phone = P2; r = IB.again(); const y = auto('1111'); eq([of('a'), of(y.id).length, r.parted, M.member('a').phone, IB.twins('a').length], [[], 2, [{ id: 'a', name: '김회원', to: y.id, tail: '1111', n: 2 }], P2, 1], '이름으로 넣은 뒤에 다른 번호를 적으면 따로 두고 회원 화면에서 다시 묻는다');
    const b = it('김회원', P1), c = it('김회원', P2); get([b, c]); eq([of(y.id).includes(b.k), of('a')], [true, ks(c)]);
    IB.merge(y.id, 'a'); eq([of('a').length, IB.again().parted, of('a').length], [4, [], 4], '그래도 이 회원의 것이라고 고르면 그 말을 따른다');
    const a = it('김회원', P1); world({ members: two(), ledger: add('a', 10, 3).concat(add('b', 10, 10)), items: [a] }); eq(of('a'), ks(a)); M.member('b').phone = P1; r = IB.again();
    eq([of('a'), of('b'), by('a'), by('b'), r.joined.map((j) => [j.from, j.id, j.n])], [[], ks(a), [], [], [['', 'b', 1]]], '이름이 같은 다른 회원에게 그 번호를 적으면 그 회원에게 옮긴다');
    world({ members: two(), ledger: add('b', 10, 3), items: [a] }); eq(of('b'), ks(a)); M.member('a').phone = P1; IB.hold = (id) => id === 'b'; get([a, b]); eq([of('a'), of('b')], [ks(b), ks(a)], '그 회원의 창이 열려 있어 아직 옮기지 못했어도, 새로 잰 것은 연락처를 적은 회원에게 들어간다'); IB.hold = null; IB.again(); eq([of('a'), of('b')], [ks(a, b), []]);
    world({ members: [mem('a', '김회원')], items: [a] }); IB.split('a', v('a'), null); eq([of('a'), IB.twins('a').length], [[], 0]); M.member('a').phone = P1; IB.again(); eq([of('a'), by('a'), ids(), M.member('a').ibNo], [ks(a), [], ['a'], undefined], '아니라고 한 뒤에 그 번호를 연락처에 적으면 나중에 적은 것을 따른다');
    world({ members: [mem('a', '김회원', { phone: P1 })], items: [it('이회원', P1)] }); eq(by('a'), ['p 이회원 1111 1']); S.members.push(mem('b', '이회원')); r = IB.again(); eq([of('a').length, of('b').length, by('b')], [0, 1, ['n 이회원 1111 1']], '번호만 같아 넣은 사람의 이름으로 회원을 새로 적으면 그 회원에게 옮긴다');
  }
  ok('트레이너가 연락처를 적으면 이름으로 찾은 것보다 그것을 따른다');
  {
    const a = it('김회원', P1), b = it('김회원', P1), e = it('김산', P1), eve = (o) => mem('a', '김회원 저녁', o), z = () => mem('z', '김회원');
    world({ members: [eve({ phone: P1 }), z()], items: [a] }); eq([of('a'), of('z'), by('a')], [ks(a), [], ['p 김회원 1111 1']], '이름만 같은 회원보다 그 번호를 적은 회원이다'); world({ members: [eve({ phone: P1 }), z()] }); T.set([a]); { const r = IB.again(); eq([of('a'), r.named, r.joined], [ks(a), [], []], '다른 회원을 거치지 않고 바로 들어간다'); }
    { const f = it('이모란', P1); world({ members: [mem('a', '이모란 저녁', { phone: P1 }), mem('z', '이모란')], items: [f] }); eq([of('a'), of('z')], [ks(f), []], '이름에 든 글자는 가족을 이르는 말로 보지 않는다'); }
    { const f = it('김회원 저녁', P1); world({ members: [eve()], items: [f] }); get([f, a]); eq([of('a'), by('a'), IB.twins('a').map((x) => x.nm)], [ks(f), ['n 김회원 저녁 1111 1'], ['김회원']], '번호를 적어 두지 않았으면 이름이 비슷해도 저절로 넣지 않고 권한다'); }
    world({ members: [mem('a', '이회원 (김회원 소개)')], items: [a] }); eq(IB.twins('a'), [], '괄호 안의 이름은 그 회원의 이름이 아니다');
    world({ members: [mem('b', '박회원', { phone: P1 })], items: [a] }); eq(by('b'), ['p 김회원 1111 1']); S.members.push(eve({ phone: P1 })); IB.again(); eq([of('a'), of('b')], [ks(a), []], '번호를 함께 쓰는 다른 이름의 회원에게 있던 것은, 그 이름의 회원을 적으면 그 회원에게 간다');
    S.members.push(mem('c', '김회원 오전', { phone: P1 })); eq([IB.again().joined, of('a'), of('c')], [[], ks(a), []], '비슷한 이름의 회원끼리 서로 넘기지 않는다');
    world({ members: [eve({ phone: P1 })], items: [a] }); IB.split('a', v('a'), null); S.members.push(z()); IB.again(); eq([of('a'), of('z')], [[], ks(a)], '아니라고 한 회원에게는 번호가 적혀 있어도 도로 가지 않는다');
    world({ members: [z()], items: [a] }); S.members.push(mem('b', '김회원', { phone: P1 }), mem('c', '김회원', { phone: P1 })); S.ledger = add('b', 10, 1).concat(add('c', 10, 1)); IB.again(); eq(of('z'), ks(a), '그 번호를 적은 회원이 둘이면 옮기지 않는다');
    world({ members: [eve({ phone: P1 })], items: [a] }); S.members.push(z()); get([a, b]); eq([of('a'), of('z'), IB.twins('z')], [ks(a, b), [], []], '같은 이름의 회원을 나중에 적어도 넘어가지 않는다');
    world({ members: [eve(), z()], items: [a] }); eq([of('z'), by('z')], [ks(a), ['n 김회원 1111 1']]); M.member('a').phone = P1; const r = IB.again(); eq([of('a'), of('z'), r.joined.map((x) => [x.from, x.id, x.n]), by('a')], [ks(a), [], [['', 'a', 1]], ['p 김회원 1111 1']], '이름으로 넣어 두었어도 나중에 적은 번호를 따른다');
    for (const w of ['어머니', '딸', '남편', '따님', '아드님', '사모님', '장모님', '장인어른', '처제', '형수', '맘', '모', '첫째', '보호자', '친구'].map((x) => '김회원 ' + x)) { world({ members: [mem('a', w, { phone: P1 }), z()], items: [a] }); eq([of('a'), of('z')], [[], ks(a)], w + ': 번호를 함께 쓰는 가족이다'); }
    for (const [w, to] of [['김산 저녁', 'a'], ['저녁 김산', 'a'], ['김산호', 'z']]) { world({ members: [mem('a', w, { phone: P1 }), mem('z', '김산')], items: [e] }); eq(of(to), ks(e), '두 글자 이름은 띄어 적은 것만 본다: ' + w); }
    world({ members: [mem('a', '김산 저녁'), mem('b', '김산호')], items: [e] }); eq(['a', 'b'].map((x) => IB.twins(x).length), [1, 0]);
    world({ members: [eve()], items: [a] }); IB.apart(auto('1111').id, 'a'); eq([IB.twins('a'), of('a')], [[], []]); M.member('a').phone = P1; get([a, b]); eq([of('a'), made()], [ks(a, b), []], '다른 사람이라고 한 뒤에 그 번호를 적었으면 나중에 적은 것을 따른다');
  }
  ok('이름에 다른 말이 더 붙어 있어도 그 번호를 연락처에 적은 회원의 것이고, 가족을 이르는 말이면 아니다');
  {
    const a = it('김회원', P1), b = it('', P1), c = it('이회원', P1), m = mem('a', '김회원', { phone: P1 }), all = [a, b, c]; world({ members: [m], items: all }); eq(by('a'), ['p 이회원 1111 1']);
    m.phone = P2; const r = IB.again(), y = auto('1111'); eq([of('a'), by('a'), y.name, of(y.id), r.parted.length], [ks(a, b), ['o 김회원 1111 2'], '이회원', ks(c), 1], '번호를 바꾸어 적으면: 그 번호와 이름으로 들어온 것은 남고, 이름이 다르던 것은 따로 둔다');
    const d = it('김회원', P1), e = it('김회원', P2), f = it('이회원', P1), g = it('박회원', P1); get(all.concat(d, e, f, g)); eq([of('a'), of(y.id), S.members.length], [ks(a, b, d, e), ks(c, f), 3], '전에 쓰던 번호로 재어도 이름이 같으면 이 회원의 것이고, 이름이 다르면 아니다'); IB.merge(S.members.find((x) => x.name === '박회원').id, 'a'); const w = it('최회원', P1); get(all.concat(d, e, f, g, w)); eq([of('a'), IB.twins('a').map((x) => x.nm).sort()], [ks(a, b, d, e, g), ['이회원', '최회원']], '그 가운데 한 사람을 골라 넣었어도 또 다른 이름은 따라 들어가지 않는다'); IB.split('a', IB.links(m).find((x) => x.nm === '박회원').v, null);
    IB.split('a', v('a'), null); eq([of('a'), by('a'), m.phone], [ks(e), [], P2], '다른 사람의 번호였으면 그 번호로 잰 것만 옮긴다'); eq(get(all.concat(d, e, f, g, it('김회원', P1))), 1); eq(of('a'), ks(e));
    const n = two(); n[0].phone = P1; world({ members: n, items: [a, b] }); eq([of('a'), by('a')], [ks(a, b), []]); n[0].phone = ''; IB.again(); eq([of('a'), by('a')], [ks(a, b), ['o 김회원 1111 2']], '번호를 지워도 측정은 남고, 옮길 수 있다');
    n[1].phone = P1; IB.again(); eq([of('a'), of('b'), by('a'), by('b')], [[], ks(a, b), [], []], '같은 이름의 다른 회원에게 잘못 적었던 번호를 제 회원에게 옮겨 적으면 측정도 따라간다');
    world({ members: [mem('a', '김회원', { phone: P1 })], items: [a] }); M.member('a').name = '이회원'; IB.again(); eq([of('a'), by('a')], [ks(a), ['p 김회원 1111 1']], '이름을 고치면 인바디에 적힌 이름과 다르다고 보인다');
    const x = bare('x', '김회원', { phone: P1 }); world({ members: [x], items: [a] }); x.phone = P2; S.members.push(mem('a', '김회원')); IB.again(); eq([of('x'), IB.twins('a').length], [ks(a), 1], '따로 등록된 사람의 연락처를 트레이너가 고쳤으면 이름만 보고 합치지 않는다');
    M.member('a').phone = P2; IB.again(); eq([of('a'), by('a')], [ks(a), ['o 김회원 1111 1']], '번호와 이름이 맞으면 합치고, 다른 번호로 잰 것은 보인다');
  }
  {
    const a = it('박회원', ''); world({ members: [mem('a', '김회원', { phone: P3 })], items: [a] }); auto('').phone = P3; IB.again(); eq([ids(), of('a')], [['a'], ks(a)]); M.member('a').phone = P1;
    eq([IB.again().parted, ids(), of('a')], [[], ['a'], ks(a)], '그 번호로 잰 것이 하나도 없으면 빈 사람을 따로 만들지 않는다');
  }
  ok('연락처를 바꾸거나 잘못 적은 번호를 고쳐도 측정이 남고, 다른 사람의 것이면 옮길 수 있다');
  for (const [name, o] of [['수업', { sessions: [{ id: 's1', memberId: 'x', status: 'done', startAt: NOW, entries: [], tx: [] }] }], ['횟수', { ledger: add('x', 10) }], ['동의', { m: { consent: { rec: true, at: 1 } } }], ['철회한 동의', { m: { consentWas: { at: 1 } } }], ['운동일지 주소', { m: { rid: 'r' } }], ['횟수 요청', { m: { cr: { id: 1 } } }], ['CRM 번호', { m: { crmId: 'C1' } }], ['다음 계획', { m: { nextPlan: [{}] } }], ['기간 총평', { m: { period: { text: '글' } } }]]) {
    world(Object.assign({ members: [bare('x', '김회원', Object.assign({ phone: P1 }, o.m)), mem('a', '김회원')], inbody: [old('r1', 'x')] }, { sessions: o.sessions, ledger: o.ledger }));
    eq([ids(), of('x'), IB.bare(M.member('x')), IB.merge('x', 'a').ok], [['a', 'x'], ['bbbbr1'], false, false], name + '이(가) 있으면 합치지 않는다');
  }
  ok('수업·횟수·동의·계획이 있는 사람은 합치거나 없애지 않는다');
  {
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P2 }), mem('a', '김회원')], inbody: [old('r1', 'x'), old('r2', 'y')] });
    eq([ids(), IB.twins('a').map((t) => t.tail).sort()], [['a', 'x', 'y'], ['1111', '2222']], '둘 가운데 누구인지 모르면 그대로 두고 회원 화면에서 고른다');
    IB.merge('y', 'a'); eq([ids(), of('a'), M.member('a').phone, IB.twins('a').map((t) => t.tail)], [['a', 'x'], ['bbbbr2'], '', ['1111']]);
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P2 }), mem('a', '김회원', { phone: P2 }), mem('b', '김회원')], inbody: [old('r1', 'x'), old('r2', 'y')] }); eq([ids(), of('a'), of('b')], [['a', 'b'], ['bbbbr2'], ['bbbbr1']], '한 사람이 정해지면 남은 사람도 바로 정해진다');
    world({ members: [bare('x', '이름 없음 1111', { phone: P1 }), mem('a', '김회원', { phone: P1 })], inbody: [old('r1', 'x')] }); eq([ids(), by('a')], [['a'], []], '이름 없이 잰 사람은 번호로 합치고 따로 표시하지 않는다');
    world({ members: [bare('x', '김회원', { phone: P1 }), Object.assign(mem('a', '김회원'), { sample: true }), Object.assign(mem('b', '김회원'), { archived: true })], inbody: [old('r1', 'x')] }); eq(ids(), ['a', 'b', 'x'], '샘플과 보관한 회원에게는 넣지 않는다');
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { phone: P1 }), bare('z', '이름 없음 1111', { phone: P1 }), bare('w', '이회원', { phone: P1 })], inbody: [old('r1', 'x'), old('r2', 'y'), old('r3', 'z'), old('r4', 'w')] }); eq([ids(), of('x')], [['w', 'x', 'z'], ['bbbbr1', 'bbbbr2']], '같은 번호와 이름으로 두 번 등록된 사람은 하나로 모은다(이름이 다르면 두고, 이름 없는 것은 누구 것인지 모르면 둔다)');
    S.members.push(bare('v', '이회원', { phone: P1 })); eq(IB.again().joined, [{ from: 'v', id: 'w', name: '이회원', n: 0, ib: true }], '회원과 합친 것이 아니라고 알린다');
  }
  {
    world({ members: [bare('x', '이회원', { phone: P1, memo: '오전' }), mem('a', '김회원', { phone: P1 })], inbody: [old('r1', 'x')] }); eq([ids(), IB.twins('a').map((t) => t.nm)], [['a', 'x'], ['이회원']], '번호는 같고 이름이 다른 사람도 따로 있으면 회원 화면에 보인다');
    world({ members: [bare('x', '김회원', { phone: P1 }), bare('y', '김회원', { memo: '오전' })], inbody: [old('r1', 'x'), old('r2', 'y')] }); eq(IB.merge('x', 'y').ok, true); eq([ids(), M.member('y').phone, by('y')], [['y'], P1, []], '등록만 된 사람끼리 합치면 번호가 채워지고 따로 보일 것이 없다');
  }
  ok('정할 수 없으면 합치지 않는다');
  {
    const w = () => { S.members = [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')]; S.inbody = [old('r1', 'x')]; }; world({}); w(); IB.hold = (id) => id === 'x'; const c = it('이회원', P2);
    get([c]); eq([ids().includes('x'), IB.late(), S.inbody.length, IB.went('x')], [true, true, 2, ''], '그 사람의 창이 열려 있으면 합치기를 미루고, 새 측정은 넣는다');
    IB.hold = null; const r = IB.again(); eq([ids().includes('x'), IB.late(), IB.went('x'), r.named.map((m) => m.id)], [false, false, 'a', ['a']], '닫힌 뒤에 합치고, 없어진 사람이 누구에게 갔는지 안다');
  }
  ok('창이 열려 있으면 합치기를 미루고, 미룬 것이 있다고 알린다');

  {
    // 2.2.3 까지는 번호만 보고 넣었고, 누가 쟀는지는 적지 않았다
    const a = it('김회원', P1), b = it('이회원', P1), c = it('이회원', P1), y0 = mem('a', '김회원', { phone: P1 });
    world({ members: [y0], inbody: [was(a, 'a'), was(b, 'a'), old('r1', 'a')], items: [a, b] }); eq([of('a').length, by('a')], [3, ['p 이회원 1111 1']], '다른 이름으로 잰 것이 섞여 있으면 보인다'); get([a, b, c]); eq(by('a'), ['p 이회원 1111 2']);
    { const y = IB.split('a', v('a'), null).member; eq([of(y.id), of('a').length, by('a')], [ks(b, c), 2, []], '옮기면 전에 들어온 것까지 함께 나간다'); }
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '이회원')], inbody: [was(a, 'a'), was(b, 'a')], items: [a, b] }); eq([of('a'), of('b'), by('b')], [ks(a), ks(b), ['n 이회원 1111 1']], '그 이름의 회원이 따로 있으면 그 회원에게 옮긴다');
    world({ members: [bare('x', '김회원', { phone: P1 })], inbody: [was(a, 'x'), was(b, 'x')], items: [a, b] }); eq([of('x'), made()], [ks(a), ['김회원 ' + P1, '이회원 ' + P1]], '등록만 된 사람에게 섞여 있던 것은 이름대로 나눈다');
    world({ members: [mem('a', '이회원')], inbody: [was(b, 'a')], items: [b] }); eq(by('a'), ['o 이회원 1111 1']);
    world({ members: [mem('a', '김회원', { phone: P1 })], inbody: [was(b, 'a')], items: [] }); eq([of('a'), by('a'), S.inbody[0].nk], [ks(b), [], undefined], '상자에 이미 없는 측정은 알 길이 없어 그대로 둔다');
  }
  {
    // 연락처에 없는 번호이고 이름도 다르다: 다른 사람의 번호를 잘못 적었다가 고친 것이거나, 대기함에서 골라 넣은 것이다
    const a = it('이회원', P1), b = it('이회원', P1), z = it('이회원', ''), w = (m, i) => { world({ members: [mem('a', '박회원', { phone: P3 })].concat(m || []), inbody: [was(i || a, 'a')] }); T.set([i || a]); return IB.again(); };
    let r = w(); eq([of('a'), of(auto('1111').id), r.parted.map((x) => [x.id, x.tail, x.n])], [[], ks(a), [['a', '1111', 1]]], '잘못 적었던 번호로 들어온 것은 따로 두고 알린다'); get([a, b]); eq([of('a'), of(auto('1111').id)], [[], ks(a, b)], '그 뒤로 그 사람이 잰 것도 따라 들어가지 않는다');
    r = w(mem('b', '이회원')); eq([of('a'), of('b'), r.joined.map((x) => [x.from, x.id, x.n])], [[], ks(a), [['', 'b', 1]]], '그 이름의 회원이 있으면 그 회원에게 간다');
    w([mem('b', '최회원', { phone: P1 }), mem('c', '정회원', { phone: P1 })]); eq(by('a'), ['t 이회원 1111 1'], '그 번호의 회원이 둘이라 대기함에서 골랐다'); w([], z); eq(by('a'), ['t 이회원  1'], '번호 없이 잰 것도 대기함에서 골랐다');
    w(mem('b', '최회원', { phone: P1 })); eq([of('a'), of('b'), by('b')], [[], ks(a), ['p 이회원 1111 1']], '그 번호를 제 회원에게 옮겨 적었으면 그 회원에게 간다. 회원이 하나면 대기함에서 묻지 않았다');
    T.reset(); IB.dropMember(bare('g', '이회원', { phone: P1 })); Object.assign(S, { members: [mem('a', '박회원', { phone: P3 })], inbody: [was(a, 'a')], sessions: [], ledger: [] }); T.set([a]); IB.apply(); eq(by('a'), ['t 이회원 1111 1'], '지운 번호도 대기함에서 골랐다');
    world({ members: [bare('a', '박회원', { phone: P3 })], ledger: add('a', 10), inbody: [was(a, 'a')], items: [a] }); eq(by('a'), ['t 이회원 1111 1'], '인바디로 등록된 뒤 이름과 번호를 고친 회원이면 그 회원이 잰 것이다');
  }
  ok('2.2.3 이 번호만 보고 넣어 둔 기록도 상자에 남아 있으면 누가 쟀는지 적고 지금 규칙으로 다시 본다');
  {
    for (const [typed, name] of [['김회언', '김회원'], ['KIM', '김회원'], ['김회원', '김회원 저녁반']]) {
      const l = [it(typed, P1), it(typed, P1), it(typed, P1)], e = it(typed, P1), up = l.slice(1);   // 맨 처음 것은 상자에 이미 없다
      world({ members: [bare('x', name, { phone: P1 })], inbody: l.map((y) => was(y, 'x')), items: up }); get(up.concat(e)); eq([ids(), of('x'), M.member('x').name, by('x')], [['x'], ks(...l, e), name, ['p ' + typed + ' 1111 3']], typed + ' → ' + name);
    }
    const a = it('김회언', P1), b = it('이회원', P1), c = it('김회언', P1); world({ members: [bare('x', '김회원', { phone: P1 })], inbody: [was(a, 'x'), was(b, 'x')], items: [a, b, c] }); eq([of('x'), made()], [ks(a, c), ['김회원 ' + P1, '이회원 ' + P1]], '번호를 함께 쓰는 다른 이름의 것이 섞여 있었으면 그것만 나눈다');
    world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [was(a, 'x')], items: [a, c] }); eq([ids(), of('a'), IB.links(M.member('a')).map((x) => [x.by, x.nm, x.more])], [['a'], ks(a, c), [['n', '김회원', ['김회언']]]], '고친 이름의 회원이 있으면 합친다');
  }
  ok('2.2.3 에서 이름을 고쳐 둔 사람은 인바디에 적힌 이름이 달라도 나누지 않는다');
  {
    const a = it('김회원', P1), b = it('이회원', P1), code = (c) => ({ code: 'NGIB1.' + c.repeat(24) + '.' + c.repeat(43) }), l = [code('A'), code('B')], w = (o) => world(Object.assign({ codes: l, members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [was(a, 'x'), was(b, 'x')], items: null }, o));
    w(); eq([ids(), of('x')], [['a', 'x'], ks(a, b)]); get([a, b]); eq([of('a'), of(auto('1111').id)], [ks(a), ks(b)], '받은 뒤에 누가 쟀는지 적고 합친다'); w(); IB.merge('x', 'a'); eq(of('a'), ks(a, b), '트레이너가 고른 것은 바로 합친다'); w({ codes: [] }); eq(ids(), ['a'], '연결한 지점이 없으면 기다리지 않는다');
    w({ inbody: [Object.assign(was(a, 'x'), { ph: T.mark('p:' + num(P1)), nk: T.nmark('김회원') }), { id: 'h', memberId: 'x', date: TODAY, weight: 50 }] }); eq(ids(), ['a', 'x'], '손으로 적은 것이 있으면 저절로 합치지 않는다'); w({ inbody: [Object.assign(was(a, 'x'), { ph: T.mark('p:' + num(P1)), nk: T.nmark('김회원') })] }); eq(ids(), ['a'], '누가 쟀는지 적혀 있으면 기다리지 않는다');
    const f = globalThis.fetch; let off = 'B'; globalThis.APP_CONFIG = { R2_WORKER_URL: 'https://box.test' }; globalThis.fetch = (u) => !off || u.indexOf(off.repeat(24)) < 0 ? Promise.resolve({ status: 404, ok: false }) : Promise.reject(new TypeError('끊김'));
    await DB.kvSet('ib', { codes: l }); w(); eq([(await IB.fetch(true)).ok, ids()], [false, ['a', 'x']], '한 지점이라도 읽지 못했으면 기다린다'); off = ''; const r = await IB.fetch(true); eq([r.ok, r.joined.length, ids()], [true, 1, ['a']], '모두 읽었으면 합친다');
    off = 'A'; await tick(); await DB.kvSet('ib', { codes: [] }); T.reset(); globalThis.fetch = f; delete globalThis.APP_CONFIG;
  }
  ok('앱을 연 뒤로 상자를 읽지 못했으면, 누가 쟀는지 모르는 기록이 있는 사람은 합치지 않고 기다린다');
  {
    const a = it('김회원', P1), b = it('김회원', P1); world({ members: [bare('x', '김회원', { phone: P1 })], inbody: [was(a, 'x')], items: [a] }); S.members.push(mem('a', '김회원'));
    IB.pause(true); eq([get([a, b]), ids(), S.inbody.length, IB.late(), IB.again().joined], [0, ['a', 'x'], 1, true, []]); IB.pause(false); const r = IB.again(); eq([ids(), of('a'), r.joined.length, r.added, IB.late()], [['a'], ks(a, b), 1, 1, false]);
  }
  ok('백업 파일을 적는 동안에는 맞추지 않고, 끝난 뒤에 한꺼번에 한다');

  // ---- 다른 사람의 것이었을 때 ----
  {
    const a = it('김회원', P1), m = mem('a', '김회원'), mine = { id: 'i1', memberId: 'a', date: '2026-11-01', weight: 80 };
    world({ members: [m], items: [a], inbody: [mine] }); eq(M.inbodyOf('a').length, 2);
    const r = IB.split('a', v('a'), null), y = r.member; eq([r.n, M.inbodyOf('a').map((x) => x.id), of(y.id), y.name, y.phone, by('a'), m.phone, IB.twins('a')], [1, ['i1'], ks(a), '김회원', P1, [], '', []], '그 번호로 잰 것만 나간다');
    const b = it('김회원', P1), c = it('김회원', P2); get([a, b, c]); eq([of(y.id), of('a').filter(Boolean), by('a')], [ks(a, b), ks(c), ['n 김회원 2222 1']], '그 번호는 따로 둔 사람에게, 새 번호는 회원에게 들어간다');
    eq([IB.split('b', v('a')).ok, IB.split('a', '없는 줄').ok, IB.split('a', v('a'), 'a').ok, IB.split('a', v('a'), '없는 회원').ok], [false, false, false, false]); eq(of('a').filter(Boolean), ks(c));
    IB.dropMember(y); S.members = S.members.filter((x) => x !== y); S.inbody = S.inbody.filter((x) => x.memberId !== y.id); const d = it('김회원', P1); get([a, b, c, d]); eq([why(d), of('a').filter(Boolean)], ['gone', ks(c)], '아니라고 한 사람을 지운 뒤에 또 재어도 그 회원에게 들어가지 않는다');
  }
  {
    const a = it('김회원', P1), w = () => world({ members: [mem('a', '김회원'), mem('b', '이회원', { phone: P3 }), mem('c', '박회원')], items: [a] });
    w(); IB.split('a', v('a'), 'b'); eq([of('a'), of('b'), M.member('b').phone, by('b'), by('a')], [[], ks(a), P3, ['t 김회원 1111 1'], []], '고른 회원에게 옮기고 연락처는 바꾸지 않는다'); IB.split('b', v('b'), 'c'); eq([of('b'), of('c'), M.member('c').phone], [[], ks(a), ''], '잘못 옮겼으면 또 옮긴다');
    IB.split('c', v('c'), 'a'); eq([of('a'), by('a'), M.member('a').ibNo], [ks(a), ['t 김회원 1111 1'], undefined], '처음 회원에게 되돌릴 수도 있다');
    const e = it('김회원2', P1); world({ members: two(), ledger: add('a', 10, 1), items: [a] }); let y = IB.split('a', v('a'), null).member; eq([of('a'), of('b'), of(y.id)], [[], [], ks(a)], '새 사람으로 따로 두면 이름이 같은 다른 회원에게도 가지 않는다');
    world({ members: [mem('a', '김회원')], items: [a] }); y = IB.split('a', v('a'), null).member; IB.dropMember(y); S.members.pop(); S.inbody = []; get([a, e]); eq([why(e), of('a')], ['gone', []], '아니라고 한 번호는 이름을 조금 달리 적어 재어도 들어오지 않는다');
    const b = it('김회원', P2); world({ members: [mem('a', '김회원')], items: [a] }); get([a, b]); const x = auto('2222'); eq([of('a'), of(x.id)], [ks(a), ks(b)]);
    IB.split('a', v('a'), x.id); eq([of('a'), of(x.id), IB.again().joined], [[], ks(a, b), []], '같은 이름으로 따로 등록된 사람에게 옮겨도 도로 합쳐지지 않는다');
    const q = IB.split(x.id, v(x.id), null); eq([q.ok, q.member.id === x.id, of(x.id), of(q.member.id)], [true, false, ks(b), ks(a)], '등록만 된 사람에게서도 뺄 수 있다');
    const c = it('이회원', P2); world({ members: [bare('x', '김회원', { phone: P1 }), mem('c', '박회원')], inbody: [was(b, 'x')], items: [c] }); IB.merge(auto('2222').id, 'x'); S.members.push(mem('a', '김회원')); IB.again(); eq([ids(), of('x').length], [['a', 'c', 'x'], 2], '다른 사람의 측정을 함께 둔 사람은 합치지 않는다');
    IB.split('x', v('x'), 'c'); await tick(); await tick(); eq([ids(), of('a'), of('c')], [['a', 'c'], ks(b), ks(c)], '그것을 옮긴 뒤에는 합쳐지고, 없어진 사람이 되살아나지 않는다');
  }
  {
    const l = [it('이회원', P1), it('이회원2', P1), it('표회원', P1)]; world({ members: [mem('a', '김회원', { phone: P3 })], items: [l[0]] }); IB.merge(auto('1111').id, 'a'); get(l);
    eq(IB.links(M.member('a')).map((x) => [x.by, x.nm, x.more, x.n]), [['t', '이회원', ['표회원'], 3]], '골라 넣은 번호로 잰 것은 이름이 달라도 함께 들어가고 함께 옮긴다. 다른 이름을 모두 알린다');
  }
  ok('다른 사람의 것이었으면 그 사람이 잰 것만 옮기고, 다시 섞이지 않는다');
  {
    const a = it('김회원', P1), b = it('김회원', P1); world({ members: [mem('a', '김회원')], items: [a, b] });
    const del = (x) => { const r = S.inbody.find((y) => y.k === x.k); IB.forget(r); S.inbody = S.inbody.filter((y) => y !== r); };
    del(a); eq([IB.apply(), of('a'), by('a')], [0, ks(b), ['n 김회원 1111 1']], '지운 측정은 다시 들어오지 않는다');
    del(b); const c = it('김회원', P2); eq([get([a, b, c]), of('a'), by('a')], [1, ks(c), ['n 김회원 2222 1']], '그 번호로 잰 것을 모두 지웠으면 그 번호는 이 회원의 것이 아니다: 다른 번호로 잰 것이 들어간다');
  }
  ok('잘못 들어온 기록을 지우면 이름으로 찾은 것도 그만둔다');

  // ---- 손으로 적어 둔 것 ----
  {
    const a = it('김회원', P1, { rec: { date: TODAY, time: '10:00', w: 61.25, smm: 25, pbf: 20 } }), hand = { id: 'i1', memberId: 'a', date: TODAY, weight: 61.3, fatPct: 21, smm: null, memo: '결과지' }, was = JSON.stringify(hand), m = mem('a', '김회원');
    world({ members: [m], items: [a], inbody: [hand] }); eq([M.inbodyOf('a').length, hand.k, hand.smm, hand.fatPct, hand.weight, hand.memo, hand.src], [1, a.k, 25, 21, 61.3, '결과지', undefined], '같은 날 같은 체중이면 하나로 두고 빈칸만 채운다');
    eq(IB.apply(), 0); T.set([]); const y = IB.split('a', v('a'), null).member; eq([M.inbodyOf('a').map((x) => x.id), hand.k, hand.smm, hand.fatPct, hand.weight, hand.memo, of(y.id), S.inbody.length, M.inbodyOf(y.id)[0].smm], [['i1'], undefined, null, 21, 61.3, '결과지', ks(a), 2, 25], '다른 사람의 것이었으면 손으로 적은 것만 남고 채운 칸은 도로 빈다(상자가 없어도 잰 것은 남는다)');
    eq(Object.keys(JSON.parse(was)).every((k) => hand[k] === JSON.parse(was)[k]), true);
    world({ members: [mem('a', '김회원')], items: [a], inbody: [{ id: 'i1', memberId: 'a', date: TODAY, weight: 65 }] }); eq(M.inbodyOf('a').length, 2, '숫자가 다르면 둘 다 둔다');
    world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [old('r1', 'x', { date: TODAY, weight: 61.3 }), { id: 'i1', memberId: 'a', date: TODAY, weight: 61.3 }] }); eq([S.inbody.map((r) => [r.id, r.k])], [[['i1', 'bbbbr1']]], '합칠 때도 같다');
  }
  {
    const a = it('김회원', P1), b = it('이회원', P1), hand = (id, mid, x, o) => Object.assign({ id, memberId: mid, date: TODAY, weight: x.rec.w, memo: '무릎 쉬는 중' }, o), auto1 = (mid) => S.inbody.push(Object.assign(old('ib' + a.k, mid, { k: a.k, date: TODAY, weight: a.rec.w }), { ph: T.mark('p:' + num(P1)), nk: T.nmark('김회원') }));
    world({ members: [bare('x', '김회원', { phone: P1 })], inbody: [hand('h', 'x', a)], items: [a] }); eq(S.inbody.map((r) => [r.id, r.k]), [['h', a.k]]); S.members.push(mem('a', '김회원')); auto1('a'); IB.apply();
    eq(S.inbody.map((r) => [r.id, r.memberId, r.k, r.memo]), [['h', 'a', a.k, '무릎 쉬는 중']], '같은 측정이 합칠 회원에게 이미 있으면(백업 파일을 합쳤다) 손으로 적은 쪽을 남긴다');
    world({ members: [bare('x', '김회원', { phone: P1 }), mem('b', '이회원')], inbody: [hand('h', 'x', a)], items: [a] }); auto1('b'); S.members.push(mem('a', '김회원')); IB.apply();
    eq(S.inbody.map((r) => [r.id, r.memberId, r.k, r.smm, r.memo]).sort(), [['h', 'a', undefined, null, '무릎 쉬는 중'], ['ib' + a.k, 'b', a.k, undefined, undefined]], '다른 회원에게 있으면 손으로 적은 것만 옮긴다');
    b.rec.w = a.rec.w; world({ members: [bare('x', '김회원'), mem('a', '김회원', { phone: P1 })], inbody: [hand('h', 'x', a)] }); IB.merge('x', 'a'); get([b]); eq([S.inbody.map((r) => [r.id, r.memberId, r.k]).sort(), by('a')], [[['h', 'a', undefined], ['ib' + b.k, 'a', b.k]], ['t 김회원  1', 'p 이회원 1111 1']], '다른 사람의 것으로 적어 둔 기록에는 체중이 같아도 합치지 않는다');
    const c = it('김회원', P2, { rec: a.rec }); world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원', { phone: P2 })], inbody: [hand('h', 'x', a)] }); IB.merge('x', 'a'); get([c]); eq(S.inbody.map((r) => [r.id, r.memberId, r.k]).sort(), [['h', 'a', undefined], ['ib' + c.k, 'a', c.k]], '이름이 같아도 번호가 다르면 같다');
  }
  {
    // 저절로 들어온 기록에 트레이너가 메모를 적어 두었는데, 손으로 적은 같은 측정이 있어 그 기록을 버린다
    const a = it('김회원', P1), auto1 = (mid, memo) => was(a, mid, { date: TODAY, weight: a.rec.w, memo }), hand = (mid, o) => Object.assign({ id: 'h', memberId: mid, date: TODAY, weight: a.rec.w, memo: '결과지' }, o);
    for (const [memo, left] of [['인바디 PC · 3호점', '결과지'], ['인바디 PC', '결과지'], ['', '결과지'], [undefined, '결과지'], ['인바디 PC · 3호점 무릎 통증', '결과지 / 무릎 통증'], ['인바디 PC, 무릎 통증', '결과지 / 무릎 통증'], ['인바디 PC · 옛지점', '결과지'], ['인바디 PC · 옛지점 무릎 통증', '결과지 / 무릎 통증'], ['인바디 PC · 3호점에서 다시 잼', '결과지 / 3호점에서 다시 잼'], ['인바디 PC에서 다시 잼', '결과지 / 인바디 PC에서 다시 잼'], ['무릎 통증', '결과지 / 무릎 통증'], ['결과지', '결과지']])
      for (const l of [[auto1('x', memo), hand('a')], [auto1('x', memo), hand('a', { k: a.k })], [hand('x', { k: a.k }), auto1('a', memo)]]) { world({ codes: [{ branch: '3호점' }], members: [bare('x', '김회원', { phone: P1, ibBranch: '옛지점' }), mem('a', '김회원')], inbody: l }); IB.merge('x', 'a'); eq(S.inbody.map((r) => [r.id, r.memberId, r.memo]), [['h', 'a', left]], memo); }
  }
  {
    const a = it('김회원', P1), hand = (id, mid, memo) => ({ id, memberId: mid, date: TODAY, weight: a.rec.w, memo }); world({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [hand('h', 'x', '무릎'), hand('i', 'a', '허리')], items: [a] });
    IB.merge('x', 'a'); eq(S.inbody.map((r) => [r.id, r.memberId, r.memo]).sort(), [['h', 'a', '무릎'], ['i', 'a', '허리']], '두 사람에게 저마다 손으로 적어 둔 것이면 글을 잃지 않게 둘 다 둔다');
  }
  ok('결과지를 보고 손으로 먼저 적어 둔 날은 두 번 들어가지 않고, 도로 나누면 손으로 적은 것만 남는다');

  // ---- 지운 회원 ----
  {
    const a = it('김회원', P1), del = (m) => { IB.dropMember(m); S.members = S.members.filter((x) => x !== m); S.inbody = S.inbody.filter((r) => r.memberId !== m.id); };
    world({ members: [mem('a', '김회원')], items: [a] }); del(M.member('a')); const b = it('김회원', P1), c = it('김회원', P2);
    get([a, b, c]); eq([why(b), made(), ask()], ['gone', ['김회원 ' + P2], [['김회원', '1111', 'gone']]], '지운 회원의 번호로 잰 것은 새로 등록하지 않는다(이름으로 찾은 번호도 함께 기억한다)');
    S.members.push(mem('z', '김회원')); IB.apply(); eq([why(b), of('z')], ['gone', ks(c)], '같은 이름의 회원을 새로 적어도 지운 번호는 넣지 않는다');
    const r = IB.register(b.k); eq([r.member.phone, of(r.member.id), of('z'), IB.count(), ids().length], [P1, ks(b), ks(c), 0, 2], '대기함에서 새로 등록하면 그 사람으로 따로 둔다');
    world({ members: [mem('a', '김회원')], items: [a] }); del(M.member('a')); get([a, b]); S.members.push(mem('z', '김회원')); const q = IB.register(b.k).member; eq([of(q.id), of('z'), IB.again().joined], [ks(b), [], []], '대기함에서 새로 등록한 사람은 이름이 같은 회원과 합치지 않는다');
    world({ members: [mem('a', '김회원')], items: [a] }); del(M.member('a')); get([a, b]); IB.register(b.k); const g = it('김회원', P2), h = it('김회원', ''); get([a, b, g, h]); eq([why(h), of(auto('').id), ids().length], ['', ks(h), 3], '새로 등록했으면 그 이름은 더는 지운 것이 아니다');
    world({ members: [mem('a', '김회원', { phone: P1 }), mem('b', '김회원')], ledger: both(), items: [a] }); del(M.member('a')); get([a, b]); eq([why(b), of('b')], ['gone', []], '같은 이름의 다른 회원이 있어도 지운 회원의 것은 넣지 않는다');
    world({ members: [mem('a', '김회원')], items: [] }); IB.dropMember(bare('x', '김회원', { phone: P1 })); T.set([b]); eq([IB.apply(), of('a')], [1, ks(b)], '따로 등록된 것을 지웠어도, 이름이 같은 회원이 있으면 그 회원에게 들어간다');
  }
  ok('지운 회원이 잰 것은 넣지 않고 대기함에 둔다');

  // ---- 저장: 어느 순간에 앱이 꺼져도 측정이 남고, 다시 열면 이어서 한다 ----
  {
    const put = DB.put, del = DB.del, log = []; let bad = false;
    DB.put = (s, o) => { if (s !== 'kv') log.push('put ' + s + ' ' + o.id); return bad && s === 'inbody' ? Promise.reject(new Error('꽉 참')) : new Promise((r) => setTimeout(r, 1)); }; DB.del = (s, id) => { log.push('del ' + s + ' ' + id); return Promise.resolve(); };
    const w = () => ({ members: [bare('x', '김회원', { phone: P1 }), mem('a', '김회원')], inbody: [old('r1', 'x'), old('r2', 'x')] });
    await tick(); log.length = 0;   // 앞의 시험들이 남긴 저장이 끝나기를 기다린다
    world(w()); eq(log.filter((x) => /^del/.test(x)), []); await tick(); eq(log.filter((x) => !/members a$/.test(x)), ['put inbody r1', 'put inbody r2', 'del members x'], '옮긴 기록이 다 적힌 뒤에 지운다');
    { const a = it('김회원', P1), b = it('김회원', P1); world({ members: [mem('a', '김회원')], items: [a] }); await tick(); log.length = 0; get([a, b]); await tick(); eq(log, ['put inbody ib' + b.k], '이미 아는 사람이 또 재면 측정만 적는다');
      log.length = 0; world({ members: [mem('a', '김회원', { phone: P1 })], inbody: [old('ib' + a.k, 'a', { k: a.k })], items: [a] }); await tick(); eq(log.filter((x) => /inbody/.test(x)), ['put inbody ib' + a.k], '2.2.3 이 넣어 둔 기록에 누가 쟀는지 적은 것도 저장한다'); }
    log.length = 0; bad = true; world(w()); await tick(); eq([log.filter((x) => /^del/.test(x)), of('a').length], [[], 2], '적지 못했으면 저장소에서 지우지 않는다: 다음에 이어서 합친다');
    DB.put = put; DB.del = del;
    S.ready = false; S.members = w().members; eq([IB.apply(), S.members.length], [0, 2], '회원을 읽기 전에는 아무것도 하지 않는다'); S.ready = true; DB.frozen = true; eq([IB.apply(), S.members.length], [0, 2]); DB.frozen = false;
  }
  {
    // 저장소를 흉내 내어, 한 줄을 적을 때마다 앱이 꺼진 것으로 보고 다시 연다
    const cl = (o) => JSON.parse(JSON.stringify(o)), put = DB.put, del = DB.del; let store = null, log = [];
    const one = (st, w) => { if (w.del) delete st[w.s][w.id]; else st[w.s][w.id] = w.o; }, late = (w) => new Promise((r) => setTimeout(() => { log.push(w); one(store, w); r(); }, 0));
    DB.put = (s, o) => late({ s, id: s === 'kv' ? o.key : o.id, o: cl(o) }); DB.del = (s, id) => late({ s, id, del: 1 });
    const boot = (st, items) => { store = st; T.reset(); IB.hold = null; Object.assign(S, { ready: true, members: Object.values(st.members).map(cl), inbody: Object.values(st.inbody).map(cl), ledger: Object.values(st.ledger).map(cl), sessions: [] }); T.set(items); };
    const x1 = it('김회원', P1), x2 = it('김회원', P1), cases = {
      '합치기': [[bare('x', '김회원', { phone: P1, memo: '오전' }), mem('a', '김회원', { phone: P1, memo: '무릎' })], [old('r1', 'x', { date: TODAY, weight: 61.3 }), old('r2', 'x'), { id: 'i1', memberId: 'a', date: TODAY, weight: 61.3 }], [], () => IB.apply()],
      '따로 두기': [[mem('a', '김회원')], [], [x1, x2], () => IB.split('a', v('a'), null)],
      '다른 회원에게 옮기기': [[mem('a', '김회원'), mem('b', '이회원')], [], [x1, x2], () => IB.split('a', v('a'), 'b')],
      '골라서 합치기': [[mem('a', '김회원', { phone: P3, memo: '무릎' })], [], [x1, x2], () => IB.merge(auto('1111').id, 'a')]
    };
    for (const [name, [ms, rs, items, act]] of Object.entries(cases)) {
      const st = { members: {}, inbody: {}, ledger: {}, sessions: {}, kv: {} }; ms.forEach((m) => { st.members[m.id] = m; if (!m.src) add(m.id, 10, 1).forEach((l) => { st.ledger[l.id] = l; }); }); rs.forEach((r) => { st.inbody[r.id] = r; });
      boot(cl(st), name === '합치기' ? [] : items); if (name !== '합치기') IB.apply(); await tick(); await tick(); const from = cl(store), all = S.inbody.map((r) => r.k).filter(Boolean).sort(); log = []; act(); await tick(); await tick(); const full = log.slice(); assert(full.length > 1, name);
      for (let i = 0; i <= full.length; i++) {
        const s2 = cl(from); full.slice(0, i).forEach((w) => one(s2, cl(w))); boot(s2, []); IB.apply(); await tick();   // 상자는 비어 있다: 저장해 둔 것만으로 이어 간다
        eq(S.inbody.map((r) => r.k).filter(Boolean).sort(), all, name + ' ' + i + '째에서 꺼짐: 측정이 그대로다'); assert(S.inbody.every((r) => M.member(r.memberId)), name + ': 임자 없는 기록이 없다');
        assert(S.members.every((m) => !/(\S+) \/ .*\1/.test(m.memo)), name + ': 글이 겹쳐 적히지 않는다'); const snap = JSON.stringify([S.members, S.inbody]); IB.apply(); eq(JSON.stringify([S.members, S.inbody]), snap, name + ' ' + i + ': 다시 돌려도 그대로다');
      }
    }
    DB.put = put; DB.del = del;
  }
  ok('옮긴 기록을 저장한 뒤에만 따로 있던 사람을 지우고, 도중에 꺼져도 측정이 사라지지 않는다');

  {
    const a = it('김회원', P1), b = it('김회원', P1), cl = (o) => JSON.parse(JSON.stringify(o)), dump = () => cl({ members: S.members, sessions: [], inbody: S.inbody, ledger: S.ledger }), up = (x, y) => [...new Map(x.concat(cl(y)).map((o) => [o.id, o])).values()];
    const into = (file, items) => { const c = dump(), r = NG.L.mergeDump(c, file, {}); world({ members: up(c.members, r.put.members), inbody: up(c.inbody, r.put.inbody), ledger: up(c.ledger, r.put.ledger), items }); };
    world({ members: [mem('a', '김회원', { memo: '저 폰' })], items: [a, b] }); const file = dump();
    world({ members: [mem('a', '김회원', { memo: '이 폰' })] }); into(file); eq([of('a'), by('a'), M.member('a').memo], [ks(a, b), ['n 김회원 1111 2'], '이 폰'], '이름으로 찾아 넣은 기록이 들어오면 그 표시도 함께 들어온다'); IB.split('a', v('a'), null); eq(of('a'), []);
    world({ members: [mem('a', '김회원'), mem('b', '박회원')], items: [a, b] }); IB.split('a', v('a'), 'b'); into(file); eq([of('a'), of('b'), by('a')], [[], ks(a, b), []], '이 폰에서 다른 회원에게 옮겨 둔 측정은 다시 들어오지 않는다');
    world({ members: [bare('y', '이회원', { phone: P2 })], items: [a, b, it('이회원', P2)] }); const n1 = S.inbody.length; into({ members: [bare('q', '이회원', { phone: P2 })], sessions: [], ledger: [], inbody: S.inbody.filter((r) => r.memberId === 'y').map((r) => Object.assign({}, r, { memberId: 'q' })) }); eq([S.inbody.length, made()], [n1, ['김회원 ' + P1, '이회원 ' + P2]], '두 폰에 저마다 등록돼 있던 같은 사람은 하나로 모인다');
  }
  ok('백업 파일을 합쳐도 무엇을 보고 넣은 것인지 남고, 한 측정은 한 번만 들어간다');

  // ---- 아무렇게나 섞어도 지켜야 할 것 ----
  let sd = 7; const rnd = (k) => { sd = (sd * 1103515245 + 12345) % 2147483648; return Math.floor(sd / 65536) % k; };
  for (let i = 0; i < 400; i++) {
    const nm = i % 2 ? ['김회원', '이회원', '박회원', ''] : i % 4 ? ['김회원', '김회원 저녁', '이회원', ''] : ['김회원', '김회원2', '김회원1111', ''], ph = [P1, P2, P3, '', '', '0000-2222'], ms = [], led = [], rs = [];
    for (let j = 0, c = 1 + rnd(5); j < c; j++) { const id = 'm' + j, b = rnd(3) === 0; ms.push((b ? bare : mem)(id, nm[rnd(3)], { phone: ph[rnd(6)], memo: rnd(4) ? '' : '글' + j })); if (!b && rnd(2)) led.push(...add(id, 10, rnd(11))); if (rnd(2)) rs.push(old('q' + j, id)); }
    const its = []; for (let j = 0, c = rnd(6); j < c; j++) its.push(it(nm[rnd(4)], ph[rnd(5)]));
    its.forEach((x) => { if ((x.who.name || x.who.phone) && rnd(5) === 0) rs.push(old('ib' + x.k, ms[rnd(ms.length)].id, { k: x.k })); });   // 2.2.3 이 넣어 둔 것
    const real = ms.filter((m) => m.src !== 'inbody').map((m) => [m.id, m.phone]), before = rs.filter((r) => !its.some((x) => x.k === r.k)).length, texts = ms.map((m) => m.memo).filter(Boolean);
    world({ members: ms, ledger: led, inbody: rs, items: its });
    const look = (t) => {
      const none = its.filter((x) => why(x) === 'none' && !S.inbody.some((r) => r.k === x.k)).length;
      assert(real.every(([id, p]) => M.member(id) && M.member(id).phone === p), t + ': 회원이 없어지거나 연락처가 바뀌지 않는다');
      assert(S.inbody.every((r) => M.member(r.memberId)), t + ': 임자 없는 기록이 없다'); eq(new Set(S.inbody.map((r) => r.k)).size, S.inbody.length, t + ': 한 측정은 한 번만'); eq(S.inbody.length + none, before + its.length, t + ': 이름도 번호도 없는 것 말고는 모두 저장한다');
      assert(texts.every((x) => S.members.some((m) => m.memo.split(' / ').includes(x))), t + ': 적어 둔 글이 사라지지 않는다');
      its.forEach((x) => {   // 번호와 이름이 다 맞지 않은 것은 표시가 있다
        const r = S.inbody.find((y) => y.k === x.k), m = r && M.member(r.memberId), p = m && T.digits(m.phone); if (!m || IB.bare(m) || !(x.who.name || x.who.phone)) return;
        assert(IB.from(m, r) || (x.who.phone && num(x.who.phone).endsWith(p) && p && (!x.who.name || !IB.other(x.who.name, m))), t + ': 짐작한 것은 보인다 ' + JSON.stringify([m, x]));
      });
      const snap = JSON.stringify([S.members, S.inbody]); eq([IB.apply(), JSON.stringify([S.members, S.inbody])], [0, snap], t + ': 다시 돌려도 달라지지 않는다');
    };
    look('처음 ' + i);
    for (let j = 0; j < 4; j++) {   // 트레이너가 아무렇게나 고른다
      const l = S.members, a = l[rnd(l.length)], q = IB.links(a), t = IB.twins(a.id), c = rnd(4);
      if (c === 0 && q.length) IB.split(a.id, q[rnd(q.length)].v, rnd(2) ? l[rnd(l.length)].id : null); else if (c === 1 && t.length) IB.merge(t[0].id, a.id); else if (c === 2 && t.length) IB.apart(t[0].id, rnd(2) ? a.id : ''); else if (c === 3 && IB.bare(a)) IB.merge(a.id, l[rnd(l.length)].id);
      look('고른 뒤 ' + i + '-' + j);
    }
  }
  ok('아무렇게나 섞고 골라도 측정과 글이 사라지거나 두 번 들어가지 않고, 짐작한 것은 늘 보인다');
  console.log('inbox: ' + n + '개 모두 통과');
})().catch((e) => { console.log('실패 ' + (e && e.stack || e)); process.exit(1); });
