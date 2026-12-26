import XCTest
@testable import PTCore

final class LogicTests: XCTestCase {
    let t0 = 1_800_000_000_000.0
    func says(_ a: [Act]) -> [String: Double] { var d = [String: Double](); for case let .say(id, s, _) in a { d[id] = s }; return d }
    func hushed(_ a: [Act]) -> Set<String> { var d = Set<String>(); for case let .hush(l) in a { d.formUnion(l) }; return d }
    func note(_ a: [Act], _ id: String) -> Note? { for case let .say(i, _, n) in a where i == id { return n }; return nil }

    /// 알림 글은 native/README.md 의 표와 한 글자도 다르지 않아야 한다
    func testTextsMatchContract() throws {
        let f = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../../README.md").standardizedFileURL
        let doc = try String(contentsOf: f, encoding: .utf8)
        for n in [Note.cut("call"), .cut("busy"), .cut("disk"), .cut("route"), .mute, .late, .off] {
            XCTAssertTrue(doc.contains("| \(n.title) | \(n.body) |"), n.title + " / " + n.body)
        }
        let o = Note.over(cut: false); XCTAssertTrue(doc.contains("| \(o.title) | \(o.body) (끊겨 있으면 뒤 문장을 뺀다) |"))
        XCTAssertEqual(o.body, Note.over(cut: true).body + " 녹음은 아직 켜져 있습니다."); XCTAssertEqual(o.title, Note.over(cut: true).title)
        // 표에 아직 없는 글: 줄이 생기면 그때부터 글자까지 견준다
        let f2 = Note.fell; if doc.contains("| \(f2.title) |") { XCTAssertTrue(doc.contains("| \(f2.title) | \(f2.body) |"), f2.body) }
        XCTAssertEqual(Note.cut("err").body, Note.cut("route").body); XCTAssertEqual(Note.cut("perm").body, Note.cut("route").body)
    }

    func testCutAlertsAndBack() {
        let l = RecLogic()
        var a = l.begin("r1", Plan(startAt: t0, endAt: t0 + 3_000_000, until: t0 + 4_200_000), now: t0)
        XCTAssertEqual(says(a), ["dead": 60]); XCTAssertTrue(a.contains(.card) && a.contains(.tell))
        // 15초마다 뒤로 미룬다
        XCTAssertEqual(l.wrote(real: true, now: t0 + 14_000), [])
        XCTAssertEqual(says(l.wrote(real: true, now: t0 + 15_000)), ["dead": 60])
        // 끊김: 마지막 소리가 난 때에서 3초, 1분 3초, 3분 3초, 10분 3초. 끝날 시각의 알림도 미리 예약한다
        a = l.broke("busy", at: t0 + 20_000, now: t0 + 21_000)
        XCTAssertEqual(says(a), ["cut1": 2, "cut2": 62, "cut3": 182, "cut4": 602, "over": 2979]); XCTAssertTrue(hushed(a).contains("dead"))
        XCTAssertEqual(l.cutAt, t0 + 20_000)
        XCTAssertEqual(l.broke("busy", at: t0 + 30_000, now: t0 + 30_000), [])                       // 같은 까닭은 다시 알리지 않는다
        a = l.broke("call", at: t0 + 90_000, now: t0 + 90_000)                                        // 까닭이 밝혀짐: 남은 것의 글만 바꾼다
        XCTAssertEqual(says(a), ["cut3": 113, "cut4": 533]); XCTAssertEqual(note(a, "cut3"), .cut("call")); XCTAssertEqual(l.cutAt, t0 + 20_000)
        XCTAssertEqual(l.wrote(real: true, now: t0 + 95_000), [])                                     // 끊긴 동안에는 아무것도 하지 않는다
        a = l.back(at: t0 + 92_000, now: t0 + 92_300)
        XCTAssertEqual(hushed(a), Set(RecLogic.cuts + ["over"])); XCTAssertEqual(says(a), ["dead": 60])
        XCTAssertEqual(l.gap, 72_000); XCTAssertEqual(l.cut, ""); XCTAssertEqual(l.cutAt, 0); XCTAssertEqual(l.back(at: 0, now: 0), [])
    }

    /// 앱을 다시 켜면 지난 녹음을 말하고, 지운 녹음은 말하지 않는다
    func testRecallAndForget() {
        let l = RecLogic(); l.recall(rid: "a", end: "err"); XCTAssertEqual([l.rid, l.end], ["a", "err"])
        l.forget("b"); XCTAssertEqual([l.rid, l.end], ["a", "err"]); l.forget("a"); XCTAssertEqual([l.rid, l.end], ["", ""])
        _ = l.begin("c", Plan(), now: t0); l.forget("c"); XCTAssertEqual(l.rid, "c"); XCTAssertTrue(l.on)          // 녹음 중인 것은 그대로다
        _ = l.finish("until", now: t0 + 1000); XCTAssertEqual([l.rid, l.end], ["c", "until"]); l.forget("c"); XCTAssertEqual([l.rid, l.end], ["", ""])
    }

    /// 통화가 길어 세 번을 다 알린 뒤에 통화가 끝났는데도 이어지지 않으면, 그리고 끊긴 채로 화면을 떠나면 처음부터 다시 센다
    func testRemindAndAway() {
        let l = RecLogic(); _ = l.begin("r", Plan(), now: t0)
        XCTAssertEqual(l.remind("err", now: t0 + 1_000), []); XCTAssertEqual(l.away(now: t0 + 1_000), [])       // 끊기지 않았으면 할 말이 없다
        _ = l.broke("call", at: t0 + 10_000, now: t0 + 10_000)
        var a = l.remind("err", now: t0 + 610_000)
        XCTAssertEqual(says(a), ["cut1": 3, "cut2": 63, "cut3": 183, "cut4": 603]); XCTAssertEqual(note(a, "cut1"), .cut("err")); XCTAssertTrue(a.contains(.tell))
        XCTAssertEqual(l.cut, "err"); XCTAssertEqual(l.cutAt, t0 + 10_000)                                       // 끊긴 때는 그대로다
        a = l.broke("busy", at: t0 + 612_000, now: t0 + 612_000)                                                 // 까닭이 밝혀지면 남은 것의 글만 바꾼다
        XCTAssertEqual(says(a), ["cut1": 1, "cut2": 61, "cut3": 181, "cut4": 601]); XCTAssertEqual(l.cutAt, t0 + 10_000)
        a = l.away(now: t0 + 700_000)
        XCTAssertEqual(says(a), ["cut1": 3, "cut2": 63, "cut3": 183, "cut4": 603]); XCTAssertEqual(note(a, "cut3"), .cut("busy")); XCTAssertFalse(a.contains(.tell))
        XCTAssertTrue(hushed(l.back(at: t0 + 800_000, now: t0 + 800_000)).isSuperset(of: RecLogic.cuts)); XCTAssertEqual(l.gap, 790_000)
        _ = l.wrote(real: false, now: t0 + 860_000); XCTAssertTrue(l.mute)
        XCTAssertEqual(says(l.away(now: t0 + 900_000)), ["mute": 3, "mute2": 63, "mute3": 183])                  // 소리 없음도 같다
        XCTAssertEqual(hushed(l.wrote(real: true, now: t0 + 901_000)), Set(RecLogic.mutes)); XCTAssertEqual(l.away(now: t0 + 902_000), [])
    }

    func testAllowedLater() {
        let l = RecLogic(); XCTAssertEqual(l.allowed(now: t0), [])
        _ = l.begin("a", Plan(startAt: t0, endAt: t0 + 3_000_000, until: t0 + 4_500_000), now: t0)
        XCTAssertEqual(l.allowed(now: t0 + 4_000), [.say("dead", after: 60, .cut("err"))])
        XCTAssertEqual(l.wrote(real: true, now: t0 + 15_000), []); XCTAssertEqual(l.wrote(real: true, now: t0 + 19_000).count, 1)      // 15초마다 미루는 것도 그때부터 센다
        _ = l.broke("busy", at: t0 + 30_000, now: t0 + 30_000)
        XCTAssertEqual(l.allowed(now: t0 + 40_000), [.say("over", after: 2_960, .over(cut: true))] + zip(RecLogic.cuts, RecLogic.cutAfter).map { .say($0, after: $1, .cut("busy")) })
    }
    func testMute() {
        let l = RecLogic(); _ = l.begin("r", Plan(), now: t0)
        XCTAssertEqual(says(l.wrote(real: false, now: t0 + 59_000)), ["dead": 60])
        XCTAssertEqual(says(l.wrote(real: false, now: t0 + 60_000)), ["mute": 0, "mute2": 60, "mute3": 180]); XCTAssertTrue(l.mute)       // 처음, 1분 뒤, 3분 뒤
        XCTAssertEqual(says(l.wrote(real: false, now: t0 + 120_000)), ["dead": 60])                                 // 더 예약하지 않는다
        XCTAssertEqual(hushed(l.wrote(real: true, now: t0 + 121_000)), Set(RecLogic.mutes))                          // 소리가 나면 남은 것까지 거둔다
        XCTAssertNil(says(l.wrote(real: false, now: t0 + 180_000))["mute"])
        XCTAssertEqual(says(l.wrote(real: false, now: t0 + 181_000))["mute"], 0)                                     // 다시 60초가 지나면 또 알린다
        XCTAssertTrue(hushed(l.broke("busy", at: t0 + 182_000, now: t0 + 182_000)).isSuperset(of: RecLogic.mutes))   // 끊기면 끊김만 알린다
        XCTAssertTrue(Set(RecLogic.ids).isSuperset(of: RecLogic.mutes + RecLogic.cuts + RecLogic.fells + RecLogic.lates + ["dead", "over", "off"]))
    }
    /// 잠금 화면 카드는 소리가 없어진 때와 돌아온 때에 다시 그린다
    func testMuteCard() {
        let l = RecLogic(); _ = l.begin("r", Plan(), now: t0)
        XCTAssertTrue(l.wrote(real: false, now: t0 + 60_000).contains(.card)); XCTAssertFalse(l.wrote(real: false, now: t0 + 61_000).contains(.card))
        XCTAssertTrue(l.wrote(real: true, now: t0 + 62_000).contains(.card)); XCTAssertFalse(l.wrote(real: true, now: t0 + 63_000).contains(.card))
    }
    /// 화면 밖에서 바깥 마이크가 빠지면 5초 뒤부터 세 번 알린다
    func testFell() {
        let l = RecLogic(), fell = ["mic": 5.0, "mic2": 65, "mic3": 185]
        XCTAssertEqual(l.hears(ext: true, seen: false), []); _ = l.begin("r", Plan(), now: t0)
        XCTAssertEqual(l.hears(ext: false, seen: false), [])                                    // 처음부터 폰 마이크
        XCTAssertEqual(says(l.hears(ext: true, seen: false)), [:]); XCTAssertEqual(says(l.hears(ext: false, seen: false)), fell); XCTAssertEqual(l.hears(ext: false, seen: false), [])
        XCTAssertEqual(hushed(l.hears(ext: true, seen: false)), Set(RecLogic.fells))            // 다시 꽂음
        let a = l.hears(ext: false, seen: false); XCTAssertEqual(note(a, "mic2"), .fell)
        XCTAssertTrue(hushed(l.broke("call", at: t0 + 9_000, now: t0 + 9_000)).isSuperset(of: RecLogic.fells))      // 끊긴 동안에는 녹음한다고 하지 않는다
        XCTAssertEqual(l.hears(ext: true, seen: false), [])                                     // 끊긴 동안 보이는 마이크는 믿지 않는다
        XCTAssertEqual(says(l.back(at: t0 + 20_000, now: t0 + 20_000)).filter { $0.key != "dead" }, fell)
        XCTAssertEqual(l.seen(), [.hush(RecLogic.fells)]); XCTAssertEqual(l.seen(), [])         // 앱을 열어 보았다
        _ = l.broke("call", at: t0 + 30_000, now: t0 + 30_000); XCTAssertEqual(says(l.back(at: t0 + 40_000, now: t0 + 40_000)), ["dead": 60])
        _ = l.hears(ext: true, seen: true); XCTAssertEqual(says(l.hears(ext: false, seen: true)), [:])              // 보는 앞에서 빠짐
    }

    func testEndAndUntil() {
        let l = RecLogic(); _ = l.begin("r", Plan(startAt: t0, endAt: t0 + 100_000, until: t0 + 200_000), now: t0)
        XCTAssertEqual(l.tick(now: t0 + 99_999), [])
        XCTAssertEqual(l.tick(now: t0 + 100_000), [.say("over", after: 0, .over(cut: false))])
        XCTAssertEqual(l.tick(now: t0 + 101_000), []); XCTAssertEqual(l.tick(now: t0 + 199_000), [])
        XCTAssertTrue(hushed(l.change(Plan(startAt: t0, endAt: t0 + 150_000, until: t0 + 250_000), now: t0 + 110_000)).contains("over"))  // 연장
        XCTAssertEqual(l.change(Plan(startAt: t0, endAt: t0 + 150_000, until: t0 + 250_000), now: t0 + 111_000), [])
        XCTAssertEqual(note(l.tick(now: t0 + 150_000), "over"), .over(cut: false))
        XCTAssertNil(says(l.broke("call", at: t0 + 160_000, now: t0 + 160_000))["over"])                                                 // 이미 알렸다
        XCTAssertEqual(l.tick(now: t0 + 249_999), []); XCTAssertEqual(l.tick(now: t0 + 250_000), [.finish("until")])                     // 끊겨 있어도 끈다
        let a = l.finish("until", now: t0 + 250_000)
        XCTAssertEqual(note(a, "off"), .off); XCTAssertEqual(hushed(a), Set(RecLogic.ids)); XCTAssertEqual(l.end, "until"); XCTAssertFalse(l.on)
        XCTAssertEqual(l.finish("user", now: 0), []); XCTAssertEqual(l.end, "until"); XCTAssertEqual(l.tick(now: t0 * 2), [])
        // 이미 지난 끝 시각으로 다시 켜면(앱이 꺼졌다 켜짐) 끝났다는 알림을 또 내지 않는다
        _ = l.begin("r", Plan(startAt: t0, endAt: t0 + 100, until: t0 + 9e6), now: t0 + 300_000)
        XCTAssertEqual(l.tick(now: t0 + 301_000), []); XCTAssertNil(says(l.broke("busy", at: t0 + 301_500, now: t0 + 301_500))["over"])
        XCTAssertEqual(says(l.finish("user", now: t0 + 302_000)), [:])
        _ = l.begin("r", Plan(), now: t0); XCTAssertEqual(note(l.finish("perm", now: t0), "cut1"), .cut("perm"))
    }

    /// 끊겨 있는 동안 끝날 시각이 될 때. 앱이 잠들었어도 알림이 가고, 두 번 가지 않는다
    func testEndWhileCut() {
        let p = Plan(startAt: t0, endAt: t0 + 100_000, until: t0 + 900_000)
        func cut() -> RecLogic { let l = RecLogic(); _ = l.begin("r", p, now: t0); XCTAssertEqual(note(l.broke("call", at: t0 + 40_000, now: t0 + 40_000), "over"), .over(cut: true)); return l }
        // 끝나기 전에 이어지면 예약을 거두고 제때 보통 글로 알린다
        var l = cut(); XCTAssertTrue(hushed(l.back(at: t0 + 60_000, now: t0 + 60_000)).contains("over")); XCTAssertEqual(l.tick(now: t0 + 100_000), [.say("over", after: 0, .over(cut: false))])
        // 끊긴 채로 끝날 시각이 지남: 예약한 것이 나갔으므로 또 내지 않고, 떠 있는 것도 지우지 않는다
        l = cut(); XCTAssertEqual(l.tick(now: t0 + 100_000), []); XCTAssertFalse(hushed(l.back(at: t0 + 120_000, now: t0 + 120_000)).contains("over")); XCTAssertEqual(l.tick(now: t0 + 121_000), [])
        // 앱이 잠들어 있다가 끝날 시각이 지난 뒤에 깨어 바로 이어짐
        l = cut(); XCTAssertFalse(hushed(l.back(at: t0 + 120_000, now: t0 + 120_000)).contains("over")); XCTAssertEqual(l.tick(now: t0 + 121_000), [])
        // 끊긴 동안 연장: 새 시각으로 다시 예약한다
        l = cut(); let a = l.change(Plan(startAt: t0, endAt: t0 + 200_000, until: t0 + 900_000), now: t0 + 50_000)
        XCTAssertTrue(hushed(a).contains("over")); XCTAssertEqual(says(a), ["over": 150])
        // 끝날 시각이 된 바로 그 순간에 끊김
        l = RecLogic(); _ = l.begin("r", p, now: t0); XCTAssertEqual(says(l.broke("busy", at: t0 + 99_900, now: t0 + 100_100))["over"], 0); XCTAssertEqual(l.tick(now: t0 + 100_200), [])
    }

    /// 워치에 하는 말은 카드와 같은 때부터 센다: 수업이 시작된 때, 아직 시작 전이거나 모르면 첫 소리가 들어온 때
    func testWatchWord() {
        let l = RecLogic(); _ = l.begin("r", Plan(startAt: t0, endAt: t0 + 50, until: 0), now: t0)
        var w = l.word(first: t0 - 3, now: t0 + 7); XCTAssertEqual(w.s, .rec); XCTAssertEqual(w.at, Int64(t0)); XCTAssertEqual(w.end, Int64(t0) + 50); XCTAssertEqual(w.why, "")
        _ = l.broke("route", at: t0 + 10, now: t0 + 10); w = l.word(first: t0, now: t0 + 20); XCTAssertEqual(w.s, .cut); XCTAssertEqual(w.why, "route"); XCTAssertEqual(w.cutAt, Int64(t0) + 10)
        _ = l.finish("user", now: t0 + 30); w = l.word(first: t0, now: t0 + 31); XCTAssertEqual(w.s, .off); XCTAssertEqual(w.why, "user"); XCTAssertEqual(w.t, Int64(t0) + 31)
        for start in [0, t0 + 600_000] { _ = l.begin("r", Plan(startAt: start), now: t0); XCTAssertEqual(l.word(first: t0 - 3, now: t0 + 7).at, Int64(t0) - 3, "모르거나 아직 오지 않은 시작"); _ = l.finish("user", now: t0) }
    }

    func testStateKeys() throws {
        var s = RecState(); s.marks = [Mark(o: 0, t: 1, k: "start")]; s.lv = 0.123456789
        XCTAssertEqual(Set(s.json.keys), ["on", "rid", "cut", "cutAt", "end", "total", "kept", "marks", "label", "ext", "lv", "pk", "rms", "real", "now"])
        let d = try JSONSerialization.data(withJSONObject: s.json); XCTAssertFalse(d.isEmpty)
        XCTAssertEqual(s.json["lv"] as? Double, 0.12346)
    }

    func testSites() {
        let s = Site(), d = Site(local: ["localhost"])
        func u(_ x: String) -> URL { URL(string: x)! }
        for ok in ["https://wellnessmode.github.io/Golf_PT_collabo/pt/", "https://wellnessmode.github.io/Golf_PT_collabo/pt/#/m/1", "https://pt.nationalgym.kr/", "https://pt.nationalgym.kr/a?b=1", "https://PT.nationalgym.kr:443/"] {
            XCTAssertTrue(s.inside(u(ok)), ok); XCTAssertEqual(s.go(u(ok), fresh: false), .inside, ok)
        }
        for no in ["https://wellnessmode.github.io/", "https://wellnessmode.github.io/Golf_PT_collabo_evil/", "https://wellnessmode.github.io/Other/", "http://pt.nationalgym.kr/", "https://nationalgym.kr/",
                   "https://pt.nationalgym.kr.evil.com/", "https://evil.com/https://pt.nationalgym.kr/", "https://pt.nationalgym.kr@evil.com/", "https://a:b@pt.nationalgym.kr/", "https://pt.nationalgym.kr:8443/", "http://localhost:8088/", "https://sub.pt.nationalgym.kr/"] {
            XCTAssertFalse(s.inside(u(no)), no); XCTAssertEqual(s.go(u(no), fresh: false), .outside, no)
        }
        XCTAssertTrue(d.inside(u("http://localhost:8088/x")))
        XCTAssertEqual(s.go(u("https://pt.nationalgym.kr/"), fresh: true), .outside)          // 새 창은 언제나 브라우저
        for out in ["tel:0212345678", "sms:010", "kakaotalk://web/openExternal?url=x", "mailto:a@b.c", "itms-apps://x"] { XCTAssertEqual(s.go(u(out), fresh: false), .outside, out) }
        for none in ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd"] { XCTAssertEqual(s.go(u(none), fresh: false), .none, none) }
        let home = u("https://wellnessmode.github.io/Golf_PT_collabo/pt/")
        XCTAssertTrue(s.trusted(scheme: "https", host: "wellnessmode.github.io", port: 0, url: home))
        XCTAssertFalse(s.trusted(scheme: "https", host: "evil.com", port: 0, url: home))
        XCTAssertFalse(s.trusted(scheme: "https", host: "wellnessmode.github.io", port: 0, url: u("https://wellnessmode.github.io/x/")))
        XCTAssertFalse(s.trusted(scheme: "https", host: "wellnessmode.github.io", port: 0, url: nil))
        XCTAssertTrue(d.trusted(scheme: "http", host: "localhost", port: 8088, url: u("http://localhost:8088/t"))); XCTAssertFalse(d.trusted(scheme: "http", host: "localhost", port: 99, url: u("http://localhost:8088/t")))
    }
}
