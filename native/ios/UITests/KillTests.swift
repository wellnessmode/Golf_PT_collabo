import XCTest

/// 앱이 갑자기 없어졌을 때: 마지막 1초까지 남는가, 알림이 뜨는가, 이어 붙일 수 있는가
final class KillTests: Base {
    func testKilledInBackground() throws {
        try open(["-ngSynth", "1"])
        try record("k1", start: -60); rest(2); home(); rest(20)
        let r = mac("kill"), at = Double(r.split(separator: " ").dropFirst().first ?? "") ?? macNow
        say("시스템이 없앤 것처럼: " + r); XCTAssertTrue(r.hasPrefix("killed"))
        let d = disk("k1"), t0 = (d.marks.first?["t"] as? NSNumber)?.doubleValue ?? 0
        let secs = (at - t0) / 1000, got = Double(d.total) / 16000
        say(String(format: "[갑자기 꺼짐] 켠 지 %.2f초에 꺼짐, 디스크에 남은 소리 %.2f초 → 잃은 것 %.2f초", secs, got, secs - got))
        XCTAssertLessThan(secs - got, 1.0)
        XCTAssertTrue(banner("녹음이 멈췄습니다", 75), "앱이 꺼지면 1분 안에 알림이 뜬다")
        say(String(format: "꺼진 지 %.0f초 뒤 알림이 뜸", (macNow - at) / 1000)); shot("dead-banner")
        lock(); rest(1); lock(); rest(2); shot("dead-lock")
        home(); rest(1); mac("old", ["rid": "k0"])
        try open(["-ngSynth", "1"])
        onTime("dead", "갑자기 꺼진 지", after: at, 43 ... 62)         // 마지막으로 미룬 때(꺼지기 0~15초 전)부터 60초
        let s = try state(), all = try js("return N.call('list')") as? [[String: Any]] ?? [], l = all.first { $0["rid"] as? String == "k1" } ?? [:]
        XCTAssertFalse(all.contains { $0["rid"] as? String == "k0" }); XCTAssertEqual(json("/disk?rid=k0")["there"] as? Bool, false, "나흘 전의 녹음은 앱을 켤 때 지운다")
        say("다시 켠 뒤 on=\(s["on"] ?? "") end=\(s["end"] ?? "") rid=\(s["rid"] ?? "") total=\(s["total"] ?? "") / list total=\(l["total"] ?? "") kept=\(l["kept"] ?? "")")
        XCTAssertEqual(s["on"] as? Bool, false); XCTAssertEqual(s["end"] as? String, "err"); XCTAssertEqual(s["rid"] as? String, "k1"); XCTAssertEqual(l["total"] as? Int, d.total)
        XCTAssertEqual((try js("return T.pcm('k1', 0, 16000)") as? [String: Any])?.count ?? 16000, 16000)
        // 같은 이름으로 다시 켜면 뒤에 이어진다
        let b = try record("k1"); XCTAssertGreaterThanOrEqual(b["total"] as? Int ?? 0, d.total); rest(3)
        let m = (try state())["marks"] as? [[String: Any]] ?? []
        XCTAssertEqual(kinds(m), ["start", "start"]); XCTAssertEqual(m.last { $0["k"] as? String == "start" }?["o"] as? Int, d.total)
        let z = try js("return N.call('stop', { rid: 'k1' })") as? [String: Any]; XCTAssertEqual(z?["end"] as? String, "user")
        // 일부러 끈 뒤에는 알림이 오지 않는다
        if Base.full { home(); XCTAssertFalse(banner("녹음이 멈췄습니다", 65)); say("일부러 끈 뒤 65초 동안 알림 없음") }
    }

    /// 사용자가 앱 전환 화면에서 밀어 껐을 때
    func testSwipedAway() throws {
        try open(["-ngSynth", "1"]); try record("k2"); rest(5)
        let bottom = board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.999)), mid = board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.55))
        bottom.press(forDuration: 0.05, thenDragTo: mid, withVelocity: .slow, thenHoldForDuration: 1.2); rest(1.5); shot("switcher")
        // 앱 전환 화면의 우리 카드를 찾아 위로 민다. 이름으로 찾지 못하면 오른쪽 끝(가장 나중에 쓴 앱)을 민다.
        let card = board.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'card:kr.nationalgym.pt:'")).firstMatch
        if card.waitForExistence(timeout: 3) { say("카드를 찾음 \(card.identifier.prefix(40)) \(card.frame)"); card.swipeUp(velocity: .fast) } else {
            say("카드를 이름으로 찾지 못함"); board.coordinate(withNormalizedOffset: CGVector(dx: 0.88, dy: 0.5)).press(forDuration: 0.03, thenDragTo: board.coordinate(withNormalizedOffset: CGVector(dx: 0.88, dy: 0.02)), withVelocity: .fast, thenHoldForDuration: 0)
        }
        rest(1.5); shot("swiped")
        // 배너를 못 보고 지나쳤으면 잠금 화면에서 찾는다(거기에는 남아 있다)
        let at = macNow; var ok = banner("녹음이 멈췄습니다", 10), spot = "배너"; shot("swiped-banner")
        if !ok { lock(); rest(2); lock(); rest(2); spot = "잠금 화면"; ok = banner("녹음이 멈췄습니다", 75); shot("swiped-lock") }
        say(String(format: "[밀어서 끔] 알림 %@(%@), %.0f초 뒤, 앱 상태 %d", ok ? "뜸" : "안 뜸", spot, (macNow - at) / 1000, app.state.rawValue))
        say("앱을 켜고 끈 것 " + mac("who", ["secs": String(Int((macNow - at) / 1000) + 30)], wait: 200))
        XCTAssertTrue(ok)
        try open(); onTime("cut1", "밀어서 끈 지", after: when("녹음 중에 앱이 꺼짐"), 0 ... 4)
    }
}
