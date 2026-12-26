import XCTest

/// 처음 설치한 폰: 마이크를 거절하면 녹음을 켤 수 없고(perm), 알림은 거절해도 녹음한다.
/// 앱을 지웠다 다시 넣으므로 맨 나중에 돌게 이름을 Z 로 시작한다.
final class ZFirstTests: Base {
    private func start(_ rid: String) throws {
        try js("T.res = null; N.call('start', { rid: '\(rid)', startAt: Date.now(), endAt: Date.now() + 3e6, until: Date.now() + 4e6, mic: '' }).then(function (s) { T.res = s.on ? 'on' : 'off'; }, function (e) { T.res = e.code; }); return 1")
    }
    private func result() throws -> String { try js("return T.until(function () { return T.res; }, 12000)") as? String ?? "" }
    private func refuse(_ n: String) {
        let a = board.alerts.firstMatch; XCTAssertTrue(a.waitForExistence(timeout: 20), n); rest(1); shot(n)
        say("묻는 글(\(n)) " + a.staticTexts.allElementsBoundByIndex.map { $0.label }.joined(separator: " / "))
        let b = a.buttons.matching(NSPredicate(format: "label IN {'허용 안 함', 'Don\u{2019}t Allow'}")).firstMatch; XCTAssertTrue(b.exists); b.tap(); rest(1)
    }
    private func info(_ k: String) throws -> String { (try js("return N.call('info')") as? [String: Any])?[k] as? String ?? "" }

    func testRefused() throws {
        XCTAssertEqual(mac("fresh", wait: 220), "ok")
        launch(["-ngSynth", "1"]); try ready()
        XCTAssertEqual(try info("mic"), "ask"); XCTAssertEqual(try info("notif"), "ask")
        try start("z1"); refuse("ask-mic")
        XCTAssertEqual(try result(), "perm"); XCTAssertEqual(try info("mic"), "no"); XCTAssertEqual(try state()["on"] as? Bool, false)
        mac("grant", ["what": "microphone"]); launch(["-ngSynth", "1"]); try ready()        // 폰 설정에서 켠 것과 같다. 그때 시스템이 앱을 껐다 켠다
        XCTAssertEqual(try info("mic"), "ok"); try start("z2"); refuse("ask-notif")
        XCTAssertEqual(try result(), "on"); XCTAssertEqual(try info("notif"), "no")
        rest(16); signal("stats"); rest(1); say(probe().last { $0.contains("예약한 알림") } ?? ""); log("알림을 거절한 뒤")
        let a = disk("z2"); home(); rest(8); pace("알림을 거절한 뒤 화면 밖", a, disk("z2")); front()
        let s = try js("return N.call('stop', { rid: 'z2' })") as? [String: Any] ?? [:]; XCTAssertEqual(s["end"] as? String, "user"); XCTAssertGreaterThan(s["total"] as? Int ?? 0, 16_000 * 8)
    }
}
