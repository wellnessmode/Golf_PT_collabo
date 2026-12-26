import XCTest
@testable import PTCore

/// 폰과 워치를 함께 놓고 시험한다. 폰의 녹음 상태(RecLogic)와 말할 때(Beat), 워치가 보일 것(Watch)은 앱에 들어가는 것 그대로이고, 그 사이에 늦게 닿는 길을 둔다.
/// 두 시계는 서로 다르다: 벽시계가 몇 분씩 어긋나고, 켜진 뒤로 흐른 시간도 다르다.
final class WatchTests: XCTestCase {
    private let t0: Int64 = 1_766_600_000_000, min: Int64 = 60_000
    /// 참 시간(ms). 폰과 워치의 시계는 여기에 저마다의 어긋남을 더한 것이다
    private var now: Int64 = 0, phoneSkew: Int64 = 0, watchSkew: Int64 = 0
    private var phone: Double { Double(t0 + now + phoneSkew) }
    private var mono: Int64 { 7_000_000 + now }
    private var wall: Int64 { t0 + now + watchSkew }

    // 폰
    private var logic = RecLogic(), beat = Beat(), first = 0.0, bar = 0.5
    private var alive = true, asleep = false             // 폰 앱이 켜져 있는가, 시스템이 재웠는가(통화 중). 재워진 앱은 워치가 물으면 깨어난다
    private var context: Word?                           // 폰이 놓아 둔 마지막 상태
    private var sent = [(at: Int64, w: Word)]()
    // 길
    private var linked = true { didSet { if linked, !oldValue { linkedAt = now } } }
    private var linkedAt: Int64 = 0, given: Int64 = 0, late: () -> Int64 = { 80 }
    private var way = [(at: Int64, w: Word)]()
    // 워치
    private var watch = Watch(), lit = false, asks = [Int64](), felt = [(at: Int64, b: Buzz)](), keys = [Int64]()       // keys = 떨릴 때 알고 있던 끊긴 때

    override func setUp() { super.setUp(); watch.awake(at: mono, away: true); lit = true }

    private func speak() {
        let w = Word(beat.fill(logic.word(first: first, now: phone), bar: logic.on && logic.cut.isEmpty ? bar : 0, now: phone).json)!
        if !w.same(context) { context = w }              // 바뀔 때마다 놓아 둔다
        sent.append((now, w)); if linked { way.append((now + late(), w)) }
    }
    private func act(_ a: [Act]) { if a.contains(.watch) { speak() } }
    private func rec(_ mins: Double = 50) { first = phone; act(logic.begin("r", Plan(startAt: phone, endAt: phone + mins * 60_000, until: phone + (mins + 20) * 60_000), now: phone)) }
    private func cut(_ why: String = "busy") { act(logic.broke(why, at: phone, now: phone)) }
    private func back() { act(logic.back(at: phone, now: phone)) }
    private func off() { act(logic.finish("user", now: phone)) }

    /// ms 만큼 흘려보낸다. 폰의 녹음기는 0.2초마다, 워치는 말이 닿을 때와 1초마다 본다
    private func go(_ ms: Int64) {
        let till = now + ms
        while now < till {
            now += 50
            if alive, !asleep, logic.on, now % 200 == 0 {
                for a in logic.tick(now: phone) { if case .finish(let w) = a { act(logic.finish(w, now: phone)) } }
                if logic.on, beat.due(logic.cut.isEmpty ? bar : 0, now: phone) { speak() }
            }
            for x in way where x.at <= now { if lit { if watch.heard(x.w, at: mono) { key = x.w.cutAt }; feel() } }       // 화면이 꺼져 앱이 멈춰 있으면 닿지 않는다
            way.removeAll { $0.at <= now }
            // 놓아 둔 상태는 길이 이어지면 시스템이 저절로 건넨다. 폰의 말보다 늦게 닿는 것으로 둔다
            if lit, linked, let c = context, c.n > given, now - (sent.last?.at ?? 0) > 1_500, now - linkedAt > 1_500 { given = c.n; if watch.kept(c, at: mono, wall: wall) { key = c.cutAt; feel() } }
            if lit, now % 1_000 == 0 { feel(); if watch.asks(at: mono) { ask() } }
        }
    }
    /// 워치가 폰에 묻는다. 폰 앱이 켜져 있으면(재워졌으면 깨어나) 지금 상태로 답한다
    private func ask() { asks.append(now); if linked, alive { let w = Word(beat.fill(logic.word(first: first, now: phone), bar: 0, now: phone).json)!; way.append((now + 200, w)) } }
    private func feel() { for b in watch.tick(at: mono) { felt.append((now, b)); keys.append(key) } }
    private var key: Int64 = 0
    private func buzz(_ b: Buzz) -> [Int64] { felt.filter { $0.b == b }.map { $0.at } }
    private func look(_ dim: Bool = false) -> Look { watch.look(at: mono, dim: dim) }
    private var face: Face { watch.face(at: mono) }
    /// 손목을 내린다. shown = 어두워진 채 앱이 앞에 남아 있다(그동안에도 말은 닿는다). 아니면 앱을 떠난 것이다
    private func lower(shown: Bool) { watch.asleep(); lit = shown }
    private func raise(away: Bool) { lit = true; watch.awake(at: mono, away: away); watch.didAsk(at: mono); ask(); feel() }
    /// 정한 때(초)보다 이르지 않고, 1초마다 보므로 그 뒤 1초 안쪽인가
    private func near(_ got: [Int64], _ want: [Int64], _ what: String, line: UInt = #line) { XCTAssertTrue(got.count == want.count && zip(got, want).allSatisfy { (0...1_300).contains($0 - $1 * 1_000) }, "\(what): \(got)", line: line) }
    /// 화면의 23:41 이 폰이 재는 시간과 1초 안으로 맞는가. 말이 오는 데 걸린 시간만큼 늦을 수는 있어도 앞서지는 않는다
    private func right(_ what: String, _ w: Watch? = nil, line: UInt = #line) {
        let a = (w ?? watch).look(at: mono).big.split(separator: ":").compactMap { Int64($0) }
        guard a.count == 2 else { XCTFail("\(what): \((w ?? watch).look(at: mono))", line: line); return }
        let e = Int64(phone - logic.plan.startAt) - a[0] * 60_000 - a[1] * 1_000
        XCTAssertTrue((0...1_200).contains(e), "\(what): \(a), \(e)ms 늦음", line: line)
    }

    // ---- 수업 하나 ----

    func testLesson() {
        XCTAssertEqual(face, .none); XCTAssertEqual(look().big, "확인 중"); rec(50); go(200)
        XCTAssertEqual(face, .rec); go(23 * min + 41_300)
        var l = look(); XCTAssertEqual(l.big, "23:41"); XCTAssertEqual(l.small, "26분 남음"); XCTAssertEqual(l.bars, 3); XCTAssertFalse(l.dead); XCTAssertEqual(l.say, "녹음 중. 23분 지남. 26분 남음.")
        l = look(true); XCTAssertEqual(l.big, "23분"); XCTAssertEqual(l.small, "26분 남음"); XCTAssertFalse(l.unsure)
        cut(); let c = now; go(1_200); l = look(); XCTAssertEqual(l.face, .cut); XCTAssertEqual(l.mid, "1초째"); XCTAssertTrue(felt.isEmpty, "3초가 되기 전에는 떨리지 않는다")
        go(71_500); l = look(); XCTAssertEqual(l.big, "녹음 멈춤"); XCTAssertEqual(l.mid, "1분 12초째"); XCTAssertEqual(l.small, "폰에서 앱을 여세요"); XCTAssertEqual(l.say, "녹음 멈춤. 1분째. 폰에서 앱을 여세요.")
        XCTAssertEqual(look(true).mid, "1분째"); near(buzz(.cut).map { $0 - c }, [3, 63], "폰의 알림과 같은 때")
        back(); go(200); l = look(); XCTAssertEqual(l.face, .back); XCTAssertEqual(l.big, "다시 녹음 중"); XCTAssertEqual(l.mid, "1분 12초 빠짐")
        XCTAssertEqual(buzz(.back).count, 1); XCTAssertEqual(look(true).face, .rec, "어두운 화면에는 8초짜리를 보이지 않는다")
        go(8_000); XCTAssertEqual(face, .rec)
        go(Int64(logic.plan.endAt - phone) - 5 * min + 1_000); l = look(); XCTAssertEqual(l.face, .end); XCTAssertEqual(l.big, "5분 남음"); XCTAssertTrue(l.mid.hasPrefix("녹음 45:0"), l.mid)
        XCTAssertEqual(look(true).mid, "녹음 45분"); XCTAssertEqual(buzz(.end).count, 1); go(3 * min); XCTAssertEqual(buzz(.end).count, 1, "한 번만"); XCTAssertEqual(look().big, "2분 남음")
        go(2 * min); XCTAssertEqual(look().big, "끝날 시간"); go(3 * min); XCTAssertEqual(look().big, "3분 지남")
        off(); go(200); XCTAssertEqual(face, .none); XCTAssertNil(watch.till); XCTAssertEqual(felt.map { $0.b }, [.cut, .cut, .back, .end]); XCTAssertTrue(asks.isEmpty, "소식이 이어지면 묻지 않는다")
    }

    func testSpeaksEvery15Seconds() {
        rec(); go(61_000); XCTAssertEqual(sent.map { $0.at / 1_000 }, [0, 15, 30, 45, 60]); XCTAssertTrue(zip(sent, sent.dropFirst()).allSatisfy { $0.w.n < $1.w.n }, "차례는 커지기만 한다")
        go(4_000); cut(); XCTAssertEqual(sent.last?.at, 65_000); XCTAssertEqual(sent.last?.w.s, .cut); XCTAssertEqual(sent.last?.w.lv, 0)
        go(60_000); let l = sent.map { $0.at }; XCTAssertTrue(zip(l, l.dropFirst()).allSatisfy { $1 - $0 <= 15_200 }, "\(l)")
        off(); let n = sent.count; go(60_000); XCTAssertEqual(sent.count, n, "꺼짐은 한 번"); XCTAssertEqual(sent.last?.w.why, "user")
    }

    func testLoudest() {
        bar = 0; rec(); go(1_000); bar = 0.5; go(40_000)
        XCTAssertEqual(sent.map { [$0.at / 1_000, Int64($0.w.lv)] }, [[0, 0], [2, 3], [17, 3], [32, 3]], "첫 말에 소리 크기가 없으면 2초 뒤에 한 번 더")
        let a = sent.last!.at; bar = 0; go(1_000); bar = 0.75; go(200); bar = 0; go(a + 15_400 - now); XCTAssertEqual(sent.last?.w.lv, 4, "말과 말 사이에서 가장 컸던 것"); XCTAssertEqual(look().bars, 4)
        go(15_200); XCTAssertEqual(sent.last?.w.lv, 0); XCTAssertEqual(look().bars, 0, "그 사이에 내내 조용했으면 조용한 것이다")
        act(logic.wrote(real: false, now: phone + 70_000)); go(200); XCTAssertTrue(look().dead); XCTAssertTrue(look().say.contains("소리가 들어오지 않습니다")); let n = sent.count; bar = 0.2; go(12_000); XCTAssertEqual(sent.count, n, "소리가 없다고 정해진 동안에는 자주 말하지 않는다")
        cut(); bar = 1; go(9_000); back(); XCTAssertEqual(sent.last?.w.lv, 5)
    }

    // ---- 소식이 끊김 ----

    func testLost() {
        rec(); go(100_100); linked = false; let m = sent.last!.at
        go(m + 44_000 - now); XCTAssertEqual(face, .rec); near(asks.map { $0 - m }, [32, 40], "끊겼다고 하기 전에 먼저 폰에 묻는다")
        go(2_000); var l = look(); XCTAssertEqual(l.face, .lost); XCTAssertEqual(l.big, "확인 안 됨"); XCTAssertEqual(l.mid, "폰을 확인하세요"); XCTAssertEqual(l.small, "1분째 소식 없음")
        XCTAssertEqual(buzz(.lost).count, 1); go(5 * min); XCTAssertEqual(look().small, "5분째 소식 없음"); XCTAssertEqual(buzz(.lost).count, 1, "한 번만"); XCTAssertTrue(asks.count > 15, "보고 있는 동안 계속 물어본다")
        linked = true; go(15_400); XCTAssertEqual(face, .rec); right("소식이 다시 온 뒤"); XCTAssertEqual(felt.count, 1, "소식이 다시 온 것으로는 떨리지 않는다")
        // 앱이 꺼져 폰이 아무 말도 하지 못한다
        alive = false; go(60_000); l = look(); XCTAssertEqual(l.face, .lost); XCTAssertEqual(buzz(.lost).count, 2)
    }

    /// 말 하나가 사라져도, 폰이 물음에 답하면 끊긴 것이 아니다
    func testAskSaves() {
        rec(); go(60_100); logic = { let l = RecLogic(); _ = l.begin("r", logic.plan, now: phone); return l }(); asleep = true        // 폰이 스스로는 말하지 못한다
        go(5 * min); XCTAssertEqual(face, .rec); XCTAssertTrue(felt.isEmpty); right("물어서 들은 것으로"); let l = asks; XCTAssertTrue(l.count >= 7 && l.count <= 10, "\(l)")
    }

    /// 통화 때문에 멈춘 폰 앱은 시스템이 재운다. 워치가 물으면 깨어나 멈췄다고 답하므로 '확인 안 됨'이 되지 않는다
    func testCallSuspendsPhone() {
        rec(); go(60_000); cut("call"); let c = now; go(30_000); asleep = true; go(10 * min + 500); XCTAssertEqual(face, .cut); XCTAssertEqual(look().mid, "10분 30초째")
        near(buzz(.cut).map { $0 - c }, [3, 63, 183, 603], "폰의 알림과 같은 때"); XCTAssertTrue(buzz(.lost).isEmpty)
        asleep = false; back(); go(200); XCTAssertEqual(face, .back)
    }

    func testGivesUp() {
        rec(50); go(40 * min); linked = false; go(20 * min); XCTAssertEqual(face, .lost, "끝날 때가 지났어도 20분은 기다린다"); go(11 * min); XCTAssertEqual(face, .none); XCTAssertEqual(buzz(.lost).count, 1)
    }

    /// 폰의 말을 한 번도 듣지 못했으면 녹음이 없다고 하지 않는다. 들을 때까지 묻는다
    func testNeverHeard() {
        alive = false; XCTAssertEqual(look().big, "확인 중"); go(9_000); XCTAssertEqual(look().big, "확인 중"); go(2_000)
        XCTAssertEqual(look().face, .lost); XCTAssertEqual(look().big, "확인 안 됨"); XCTAssertEqual(look().small, ""); XCTAssertFalse(look().say.contains("녹음 없음")); XCTAssertTrue(felt.isEmpty, "처음부터 모르던 것으로는 떨리지 않는다")
        go(60_000); XCTAssertTrue((7...10).contains(asks.count), "\(asks)"); alive = true; go(10_000); XCTAssertEqual(look().big, "녹음 없음", "폰이 답하면")
        let n = asks.count; go(60_000); XCTAssertEqual(asks.count, n)
    }

    // ---- 시계 ----

    /// 말이 몇 초씩 늦게 닿던 중에 놓아 둔 것이 바로 닿으면, 두 시계의 차이를 그것으로 고쳐 안다. 고치지 않으면 멈춤이 그만큼 늦게 떨린다
    func testKeptFixesClock() {
        late = { 9_000 }; rec(); go(60_000); let c = now; cut(); go(8_000)          // 놓아 둔 것은 2초 뒤에 닿는다
        XCTAssertEqual(buzz(.cut).count, 1); XCTAssertTrue((3_000...5_000).contains((buzz(.cut).first ?? 0) - c), "멈춘 것을 알고 3초: \(felt)"); XCTAssertTrue(["6초째", "7초째", "8초째"].contains(look().mid), look().mid)
        go(4_000); back(); go(20_000); let a = look().big.split(separator: ":").compactMap { Int64($0) }, e = Int64(phone - logic.plan.startAt) - a[0] * 60_000 - a[1] * 1_000
        XCTAssertTrue((0...3_000).contains(e), "늦은 말이 닿은 뒤에도 시계가 9초씩 늦지 않는다: \(e)")
    }

    func testSkewedClocks() {
        for d in [0, 190_000, -190_000, 86_400_000, -86_400_000] as [Int64] {
            watch = Watch(); watch.awake(at: mono, away: true); beat = Beat(); watchSkew = d; rec(50); go(10 * min)
            right("\(d)"); cut(); go(33_100); XCTAssertEqual(look().mid, "33초째", "\(d)"); back(); go(200); XCTAssertEqual(face, .back, "\(d)"); off(); go(1_100)
        }
    }
    func testLateWords() {
        let l: [Int64] = [80, 4_000, 300, 9_000, 1_500, 60]; var i = 0; late = { i += 1; return l[i % l.count] }
        rec(50); go(70_000); for k in 0..<60 { go(1_000); right("\(k)") }
    }
    func testPhoneClockChanges() {
        rec(50); go(5 * min); phoneSkew = 600_000; go(16_000); right("앞으로 돌리면 바로"); phoneSkew = -30_000; go(61_000); right("뒤로 돌리면 네 번 안에")
    }
    func testPhoneClockChangesBetweenLessons() {
        phoneSkew = 189_000; rec(50); go(min); off(); go(1_100); phoneSkew = 0; go(10 * min); rec(50); go(200); XCTAssertEqual(face, .rec); right("첫 말부터")
    }

    // ---- 나중에 연 앱 ----

    func testOpenedLater() {
        lit = false; rec(50); go(12 * min)
        var w = Watch(); w.awake(at: mono, away: true); XCTAssertTrue(w.kept(context!, at: mono, wall: wall)); XCTAssertEqual(w.look(at: mono).big, "12:00", "12분 앞에 놓아 둔 것이어도 바로 보인다")
        let slow = { () -> Watch in var v = Watch(); v.awake(at: self.mono, away: true); _ = v.kept(self.context!, at: self.mono, wall: self.wall - 20 * self.min); return v }()
        XCTAssertEqual(slow.look(at: mono).big, "0:00", "워치 시계가 폰보다 늦으면 적은 때부터라도"); XCTAssertEqual(slow.face(at: mono), .rec)
        var x = w; now += 9_900; XCTAssertEqual(x.face(at: mono), .rec); XCTAssertEqual(x.look(at: mono).top, "확인 중", "묵은 소식으로 녹음 중이라고 하지 않는다"); XCTAssertTrue(x.look(at: mono).unsure); XCTAssertFalse(x.look(at: mono).say.contains("녹음 중")); XCTAssertEqual(x.tick(at: mono), []); now += 200; XCTAssertEqual(x.face(at: mono), .lost, "폰이 답하지 않으면"); XCTAssertEqual(x.look(at: mono).small, "12분째 소식 없음"); XCTAssertEqual(x.tick(at: mono), [.lost])
        XCTAssertTrue(w.heard(beat.fill(logic.word(first: first, now: phone), bar: 0, now: phone), at: mono)); XCTAssertEqual(w.look(at: mono).top, "녹음 중"); right("물어서 들은 뒤", w); XCTAssertEqual(w.tick(at: mono), [])
    }
    func testYesterday() {
        lit = false; rec(50); go(min); alive = false; go(3 * 60 * min); var w = Watch(); w.awake(at: mono, away: true); _ = w.kept(context!, at: mono, wall: wall); XCTAssertEqual(w.face(at: mono), .none, "어제의 상태는 보이지 않는다"); XCTAssertEqual(w.tick(at: mono), []); XCTAssertFalse(w.asks(at: mono))
    }
    func testComesBackFromClockFace() {
        rec(50); go(min); lower(shown: false); go(20 * min); XCTAssertEqual(watch.news(mono) / min, 20)
        raise(away: true); XCTAssertEqual(face, .rec, "시계 화면에 가 있던 동안의 말은 닿지 않는다. 답을 기다려 본다"); go(400); right("답을 들은 뒤"); XCTAssertTrue(felt.isEmpty)
        lower(shown: false); go(5 * min); linked = false; raise(away: true); go(9_500); XCTAssertEqual(face, .rec); go(1_600); XCTAssertEqual(face, .lost); XCTAssertEqual(felt.map { $0.b }, [.lost])
        lower(shown: false); go(2 * min); raise(away: true); XCTAssertEqual(face, .lost, "끊긴 줄 알고 있었으면 다시 열어도 '녹음 중'이라고 하지 않는다"); go(20_000); XCTAssertEqual(felt.count, 1)
    }

    // ---- 떨림: 화면이 켜져 있을 때만, 폰의 알림과 겹치지 않게 ----

    func testCutWhileDark() {
        rec(50); go(min); lower(shown: true); cut(); go(70_000); XCTAssertTrue(felt.isEmpty, "어두운 화면에서는 떨릴 수 없다. 폰의 알림이 떨린다")
        raise(away: false); go(5_000); XCTAssertEqual(face, .cut); XCTAssertTrue(felt.isEmpty, "그동안 지나간 것은 알림이 이미 떨렸다"); XCTAssertFalse(watch.mine("cut2", at: mono), "늦게 넘어온 알림은 막지 않는다")
        go(110_000); XCTAssertEqual(felt.map { $0.b }, [.cut], "켜져 있는 동안에 오는 3분째는 앱이 떨린다"); XCTAssertTrue(watch.mine("cut3", at: mono)); XCTAssertFalse(watch.mine("over", at: mono)); XCTAssertFalse(watch.mine("dead", at: mono))
        back(); go(200); XCTAssertEqual(felt.map { $0.b }, [.cut, .back], "멈췄다고 알린 적이 있으면 이어진 것도 알린다")
    }
    func testCutJustBeforeRaise() {
        rec(50); go(min); lower(shown: false); cut(); go(1_500); raise(away: true); go(400); XCTAssertEqual(face, .cut); XCTAssertTrue(felt.isEmpty); XCTAssertTrue(watch.mine("cut1", at: mono), "곧 앱이 떨릴 것이므로"); go(2_500); XCTAssertEqual(felt.map { $0.b }, [.cut])
        XCTAssertTrue(watch.mine("cut1", at: mono)); go(20_000); XCTAssertFalse(watch.mine("cut1", at: mono), "통화가 끝난 뒤 폰이 새로 세어 낸 알림은 띄운다")
    }
    func testLearnedLate() {
        rec(50); go(min); linked = false; go(5_000); cut(); go(100_000); linked = true; felt = []; go(16_000)
        XCTAssertEqual(felt.map { $0.b }, [.cut], "켜 놓고 보던 중에 늦게 알았으면 밀린 것까지 한 번"); go(80_000); XCTAssertEqual(felt.count, 2)
    }
    func testShortCut() {
        rec(50); go(10_000); cut(); go(2_000); back(); go(200); XCTAssertEqual(face, .back); XCTAssertTrue(felt.isEmpty, "3초 안에 이어지면 떨리지 않는다"); go(10_000)
        cut("route"); go(300); back(); go(200); XCTAssertEqual(face, .rec, "마이크를 바꿔 잡은 것은 보이지 않는다")
        cut(); go(9_000); back(); go(200); XCTAssertEqual(face, .back); off(); go(200); XCTAssertEqual(face, .none); rec(); go(1_200); XCTAssertEqual(face, .rec, "앞 수업의 빠진 시간을 보이지 않는다"); XCTAssertEqual(look().big, "0:01")
    }
    func testLostWhileDark() {
        rec(50); go(min); lower(shown: true); go(min); linked = false; go(3 * min); raise(away: false); XCTAssertEqual(look().top, "확인 중", "밀린 말이 곧 닿을 수 있어 잠깐 기다린다"); go(2_000); XCTAssertTrue(felt.isEmpty)
        go(1_200); XCTAssertEqual(face, .lost, "어두운 동안에도 말은 닿았으므로 오래 기다리지 않는다"); XCTAssertEqual(felt.map { $0.b }, [.lost])
        // 폰의 "녹음이 멈췄습니다"(dead)가 이미 떴으면 또 떨리지 않는다
        linked = true; go(15_200); lower(shown: true); alive = false; go(70_000); watch.told("dead"); go(min); raise(away: false); go(10_000); XCTAssertEqual(face, .lost); XCTAssertEqual(felt.count, 1)
    }
    func testEnd() {
        rec(4); go(20_000); XCTAssertEqual(face, .end); XCTAssertTrue(felt.isEmpty, "4분 앞에서야 켜면 새삼 떨리지 않는다")
        let p = logic.plan; act(logic.change(Plan(startAt: p.startAt, endAt: p.endAt + 10 * 60_000, until: p.until + 10 * 60_000), now: phone)); go(200); XCTAssertEqual(face, .rec); go(9 * min); XCTAssertEqual(buzz(.end).count, 1, "연장하면 다시 떨린다")
        off(); go(200); felt = []; rec(50); go(44 * min); lower(shown: true); go(90_000); XCTAssertTrue(felt.isEmpty); raise(away: false); go(1_000); XCTAssertEqual(felt.map { $0.b }, [.end], "어두운 동안 5분 남음이 지났고 아직 4분 넘게 남았으면 화면을 켤 때 알린다")
    }

    // ---- 어두운 화면: 시스템이 몇 분 뒤의 그림까지 미리 받아 둔다 ----

    func testDrawnAhead() {
        rec(50); go(10 * min); lower(shown: true); let m = mono, news = watch.news(m)
        func ahead(_ s: Int64) -> Look { watch.look(at: m + s * 1_000, dim: true, now: m) }
        XCTAssertEqual(ahead(20).big, "10분"); XCTAssertFalse(ahead(20).unsure)
        let l = ahead(190); XCTAssertEqual(l.face, .rec); XCTAssertTrue(l.unsure, "아직 오지 않은 때의 소식은 모른다. 녹음 중이라고도 끊겼다고도 하지 않는다"); XCTAssertEqual(l.big, "13분"); XCTAssertEqual(l.mid, "손목을 들어 확인하세요"); XCTAssertEqual(l.small, "37분 남음"); XCTAssertFalse(l.say.contains("녹음 중")); XCTAssertEqual(l.top, "확인 안 됨")
        XCTAssertFalse(ahead((45_000 - news) / 1_000 - 1).unsure); XCTAssertTrue(ahead((45_000 - news) / 1_000 + 1).unsure)
        linked = false; go(3 * min); XCTAssertEqual(watch.look(at: mono, dim: true, now: mono).face, .lost, "그리는 지금 이미 끊겨 있으면 끊긴 것이다")
        linked = true; go(15_200); cut(); go(200); let c = mono; let k = watch.look(at: c + 4 * min, dim: true, now: c); XCTAssertEqual(k.face, .cut, "멈춘 채로 소식이 없으면 멈춘 것이다"); XCTAssertEqual(k.mid, "4분째"); XCTAssertFalse(k.unsure)
        XCTAssertEqual(watch.look(at: c + 30_000, dim: true, now: c).mid, "방금 멈춤")
    }

    // ---- 폰의 앱이 갑자기 꺼짐 ----

    func testPhoneAppDied() {
        rec(50); go(10 * min); let old = logic, last = phone; alive = false; go(20_000)
        // 워치가 물으면 시스템이 폰의 앱을 화면 밖에서 켠다. 새로 켜진 앱은 지난 녹음이 꺼졌다는 것만 안다
        logic = RecLogic(); beat = Beat(); logic.recall(rid: "r", end: "err", plan: Plan(startAt: old.plan.startAt, endAt: old.plan.endAt), died: last); alive = true
        go(25_000); XCTAssertEqual(face, .cut); XCTAssertEqual(watch.look(at: mono).mid.hasSuffix("초째"), true); let l = logic.word(first: 0, now: phone); XCTAssertEqual(l.why, "err"); XCTAssertEqual(l.cutAt, Int64(last)); XCTAssertEqual(l.end, Int64(old.plan.endAt)); XCTAssertFalse(l.dead)
        XCTAssertEqual(logic.word(first: 0, now: old.plan.endAt + 1_199_000).s, .cut); XCTAssertEqual(logic.word(first: 0, now: old.plan.endAt + 1_201_000).s, .off, "수업이 끝난 지 오래면 더 말하지 않는다")
        act(logic.seen()); go(200); XCTAssertEqual(face, .none, "사람이 앱을 열어 보았다"); XCTAssertEqual(logic.seen(), []); rec(); XCTAssertEqual(logic.seen(), []); XCTAssertEqual(logic.word(first: first, now: phone).s, .rec)
        logic = RecLogic(); logic.recall(rid: "r", end: "err", died: last); logic.forget("r"); XCTAssertEqual(logic.word(first: 0, now: phone).s, .off, "지운 녹음은 말하지 않는다")
    }
    func testOrder() {
        rec(); go(200); let a = sent.last!.w; cut(); go(200); XCTAssertFalse(watch.heard(a, at: mono), "앞서 보낸 것"); XCTAssertEqual(face, .cut); XCTAssertFalse(watch.kept(a, at: mono, wall: wall)); XCTAssertFalse(watch.kept(context!, at: mono, wall: wall), "이미 들은 것")
        // 폰의 시계를 뒤로 돌리고 앱이 새로 켜졌다: 차례가 크게 뒤로 가도 받아들인다
        phoneSkew = -5_000_000; beat = Beat(); let l = RecLogic(); _ = l.begin("r", Plan(startAt: phone, endAt: phone + 3e6, until: 0), now: phone); logic = l; first = phone; speak(); XCTAssertTrue(sent.last!.w.n < a.n); go(200); XCTAssertEqual(face, .rec)
        // 놓아 둔 것이 먼저 닿고 같은 말이 뒤따라 닿아도 한 번만 떨린다
        var w = Watch(); w.awake(at: mono, away: true); cut(); now += 3_500; XCTAssertTrue(w.kept(context!, at: mono, wall: wall)); XCTAssertTrue(w.heard(sent.last!.w, at: mono)); XCTAssertEqual(w.tick(at: mono), [], "막 연 앱이 알게 된 멈춤은 폰의 알림이 이미 떨렸다")
    }

    // ---- 온갖 일이 마구 겹침 ----

    /// 끊김, 이어짐, 끄기, 다시 켜기, 연장, 길 끊김, 손목 내리기, 폰 앱이 잠들거나 꺼짐이 마구 겹쳐도 워치가 거짓을 말하지 않는가
    func testChaos() {
        struct Dice { var x: UInt64; mutating func roll(_ n: UInt64) -> UInt64 { x &+= 0x9E37_79B9_7F4A_7C15; var z = x; z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9; z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB; return (z ^ (z >> 31)) % n } }
        var seen = Set<String>(), looks = 0
        for seed in 1...300 as ClosedRange<UInt64> {
            var d = Dice(x: seed), truth: Int64 = 0, clear: Int64 = 0, opened: Int64 = 0, dark = false, gone = false     // truth = 폰의 상태가 바뀐 때, clear = 길과 폰 앱이 모두 좋아진 때, opened = 화면이 켜진 때
            now = Int64(seed) * 7_350; phoneSkew = Int64(d.roll(600_000)) - 300_000; watchSkew = Int64(d.roll(600_000)) - 300_000; way = []; sent = []; felt = []; keys = []; key = 0; linked = true; linkedAt = 0; given = 0; alive = true; asleep = false
            logic = RecLogic(); beat = Beat(); watch = Watch(); context = nil; lit = true; watch.awake(at: mono, away: true); opened = now; let slow = Int64(d.roll(250)); late = { 50 + slow }
            let why = { (s: String) -> String in "씨앗 \(seed) \(self.now)ms: \(s) 폰 \(self.logic.on ? "켜짐" : "꺼짐") 끊김=\(self.logic.cut) 길=\(self.linked) 앱=\(self.alive)/\(self.asleep) 워치 \(self.look())" }
            for _ in 0..<60 {
                let k = d.roll(16); let was = (logic.on, logic.cut)
                switch k {
                case 0, 1: if alive, !asleep, !logic.on { rec([4, 12, 50][Int(d.roll(3))]) }
                case 2, 3, 4: if alive, !asleep, logic.on, logic.cut.isEmpty { cut(["busy", "call", "err"][Int(d.roll(3))]) }
                case 5, 6, 7: if alive, logic.on, !logic.cut.isEmpty { asleep = false; back() }
                case 8: if alive, !asleep, logic.on, d.roll(3) == 0 { off() }
                case 9: linked.toggle(); clear = now
                case 10: if lit { dark = d.roll(2) == 0; gone = !dark; lower(shown: dark) } else { raise(away: true); opened = now; dark = false }
                case 11: if dark { raise(away: false); dark = false; opened = now }
                case 12: if alive, logic.on, !logic.cut.isEmpty { asleep = true }
                case 13: if alive, logic.on, d.roll(3) == 0 { let o = logic; alive = false; go(Int64(d.roll(50_000))); logic = RecLogic(); beat = Beat(); logic.recall(rid: "r", end: "err", plan: o.plan, died: phone - 1); asleep = true; alive = true; clear = now; truth = now }
                case 14: if alive, !logic.on { act(logic.seen()) }
                default: if alive, !asleep, logic.on { let p = logic.plan; act(logic.change(Plan(startAt: p.startAt, endAt: p.endAt + 600_000, until: p.until + 600_000), now: phone)) }
                }
                if was != (logic.on, logic.cut) { truth = now }
                if gone { gone = false }
                let till = now + [300, 1_000, 4_000, 9_000, 20_000, 60_000][Int(d.roll(6))]
                while now < till {
                    let f0 = felt.count; go(1_000); if felt.count > f0 { XCTAssertFalse(dark, why("어두운데 떨림")) }
                    if !lit { continue }
                    let f = face, w = logic.word(first: first, now: phone), says = [Face.rec, .back, .end].contains(f); looks += 1; seen.insert("\(f)")
                    // 폰의 말이 45초 넘게 없으면 녹음 중이라고 하지 않는다. 막 연 앱이 답을 기다리는 10초 동안은 '확인 중'이다
                    if says, !dark, watch.news(mono) >= 45_000 { XCTAssertTrue(now - opened < 10_100 && look().top == "확인 중" && !look().say.contains("녹음 중"), why("묵은 것으로 녹음 중")) }
                    // 길과 폰이 모두 좋은 지 17초가 지났으면 폰의 참 상태와 같다. 폰의 앱이 잠들어 스스로 말하지 못하면 워치가 물을 때까지
                    let wait: Int64 = asleep ? 42_000 : 17_000
                    if !dark, linked, alive, now - clear > wait, now - opened > wait, now - truth > (asleep ? wait : 1_500) {
                        switch w.s {
                        case .rec: XCTAssertTrue(says, why("폰은 녹음 중")); if f == .rec { let a = look().big.split(separator: ":").compactMap { Int64($0) }, e = w.t - w.at - a[0] * 60_000 - a[1] * 1_000; XCTAssertTrue((0...1_600).contains(e), why("\(e)ms 늦음")) }
                        case .cut: XCTAssertEqual(f, .cut, why("폰은 끊김"))
                        case .off: XCTAssertEqual(f, .none, why("폰은 꺼짐"))
                        }
                    }
                    // 어두운 화면에 미리 그려 두는 것도 소식 뒤 45초를 넘긴 때에는 녹음 중이라고 하지 않는다
                    for s in [0, 30, 60, 120, 299] as [Int64] {
                        let l = watch.look(at: mono + s * 1_000, dim: true, now: mono); if watch.news(mono) + s * 1_000 >= 45_000, now + s * 1_000 - opened > 10_100 { XCTAssertFalse(l.say.contains("녹음 중"), why("\(s)초 뒤의 그림 \(l.say)")) }
                    }
                }
            }
            // 같은 끊김으로 네 번 넘게 떨리지 않고, 같은 순간에 두 번 떨리지도 않는다
            for k in Set(keys) where k > 0 { let l = zip(felt, keys).filter { $0.0.b == .cut && $0.1 == k }.map { $0.0.at }; XCTAssertTrue(l.count <= 4 && zip(l, l.dropFirst()).allSatisfy { $1 - $0 >= 20_000 }, why("같은 끊김으로 \(l)")) }
            for (a, b) in zip(felt, felt.dropFirst()) where a.b == b.b && a.b == .lost { XCTAssertTrue(b.at - a.at > 45_000, why("소식 없음이 \(b.at - a.at)ms 만에 또")) }
        }
        XCTAssertEqual(seen, ["none", "rec", "cut", "back", "end", "lost"]); print("NG watch chaos: 300 lessons, \(looks) seconds looked at")
    }

    // ---- 말의 모양과 글 ----

    func testWord() throws {
        var w = Word(); w.n = 9; w.s = .cut; w.at = 1; w.end = 2; w.cutAt = 3; w.why = "busy"; w.gap = 4; w.backAt = 5; w.lv = 3; w.dead = true; w.t = 1_766_600_000_123
        XCTAssertEqual(Word(w.json), w); XCTAssertEqual(Set(w.json.keys), ["v", "n", "s", "at", "end", "cutAt", "why", "gap", "backAt", "lv", "dead", "t"])
        let d = try JSONSerialization.data(withJSONObject: w.json); XCTAssertEqual(Word(try XCTUnwrap(JSONSerialization.jsonObject(with: d) as? [String: Any])), w, "글로 적었다가 읽어도 그대로")
        for x in [[:], ["s": 1], ["s": "x"], ["n": 3]] as [[String: Any]] { XCTAssertNil(Word(x)) }
        var r = Word(); r.n = 3; r.s = .rec; XCTAssertEqual(Word(["v": 2, "n": 3, "s": "rec", "new": [1], "lv": "?"]), r, "모르는 이름이 더 있거나 빠져 있어도"); XCTAssertEqual(Word(["s": "rec", "lv": 99, "gap": -4])?.lv, 5); XCTAssertEqual(Word(["s": "rec", "gap": -4])?.gap, 0)
        XCTAssertEqual(Word(["s": "rec", "t": Double.nan, "at": 1e30])?.t, 0)
        var o = w; o.n = 10; o.t = 7; o.lv = 0; XCTAssertTrue(w.same(o)); o.gap = 5; XCTAssertFalse(w.same(o)); XCTAssertFalse(w.same(nil))
    }
    func testWords() {
        XCTAssertEqual([0, 59_999, 4_509_900].map(Watch.clock), ["0:00", "0:59", "75:09"])
        XCTAssertEqual([1_579_000, 100, 300_000, 0, -59_000, -60_000].map(Watch.rest), ["26분 남음", "1분 남음", "5분 남음", "끝날 시간", "끝날 시간", "1분 지남"])
        XCTAssertEqual(Watch.age(12_999, false), "12초째"); XCTAssertEqual(Watch.age(59_000, true), "방금 멈춤"); XCTAssertEqual(Watch.age(3_723_000, false), "62분 3초째"); XCTAssertEqual(Watch.age(72_000, true), "1분째")
        var w = Watch(), x = Word(); x.s = .rec; x.n = 1; x.t = 10; _ = w.heard(x, at: 5); XCTAssertEqual(w.look(at: 5).small, "", "끝날 때를 모르면")
    }
}
