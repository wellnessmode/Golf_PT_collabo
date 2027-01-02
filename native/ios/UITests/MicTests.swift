import XCTest

/// 마이크로 들어온 진짜 소리. 맥이 내는 500Hz 소리를 가상 장치로 되돌려 시뮬레이터의 마이크에 넣는다(정해진 소리를 끼워 넣지 않는다).
final class MicTests: Base {
    func testRealSound() throws {
        try open()
        let s0 = try record("m1"); say("마이크 이름 \(s0["label"] ?? "") 바깥 \(s0["ext"] ?? "")")
        rest(2); mac("play", ["f": "tone.wav"]); rest(3)
        let a = disk("m1")
        say("들어온 크기 \(try js("var o = []; for (var i = 0; i < 6; i++) { var s = await N.call('state'); o.push([+s.pk.toFixed(4), +s.rms.toFixed(4), +s.lv.toFixed(2), s.now - s.real]); await T.wait(300); } return o"))".replacingOccurrences(of: "\n", with: ""))
        home(); rest(15); lock(); rest(15); pace("진짜 마이크, 화면 밖", a, disk("m1"))
        lock(); rest(1); home(); rest(1); front()
        let s = try js("return N.call('stop', { rid: 'm1' })") as? [String: Any] ?? [:]
        say("끝 total=\(s["total"] ?? "") cut='\(s["cut"] ?? "")' 표시 \((s["marks"] as? [Any])?.count ?? 0)개")
        let w = json("/wave?rid=m1", wait: 120), n = { (k: String) in (w[k] as? NSNumber)?.intValue ?? 0 }; say("물결 검사 \(w)".replacingOccurrences(of: "\n", with: ""))
        // GitHub 의 맥에서는 되돌린 소리가 마이크로 들어오지 않아 여기까지다(녹음이 끊기지 않는다는 것만 확인)
        if n("peak") == 0 { throw XCTSkip("이 맥의 마이크는 조용함") }
        XCTAssertGreaterThan(n("known"), n("checked") - 60, "틀어 준 소리가 끝까지 들려야 한다"); XCTAssertEqual(n("breaks"), 0)
    }
}
