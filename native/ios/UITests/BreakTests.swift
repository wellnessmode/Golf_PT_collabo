import XCTest

/// 끊김과 이어짐. 시뮬레이터에서는 전화를 걸 수 없으므로 시스템이 보내는 것과 같은 알림을 앱에 넣어 흉내 낸다(끊긴 동안 마이크를 다시 잡지 못하게 막는다).
final class BreakTests: Base {
    /// 시험 신호를 보내고 그것이 앱의 상태로 나타날 때까지 기다린다
    private func waitCut(_ want: String, _ ms: Int = 6000) throws -> [String: Any] {
        try js("return T.until(async function () { var s = await N.call('state'); return s.cut === '\(want)' ? s : null; }, \(ms))") as? [String: Any] ?? [:]
    }

    func testInFront() throws {
        try open(["-ngSynth", "1"])
        try record("br1"); rest(4)
        try js("T.ev.length = 0; return 1")
        signal("began")
        var s = try waitCut("busy")
        XCTAssertEqual(s["on"] as? Bool, true); XCTAssertGreaterThan((s["cutAt"] as? NSNumber)?.doubleValue ?? 0, 1_000_000)
        rest(5); shot("cut-app")
        XCTAssertFalse(banner("녹음이 멈췄습니다", 1), "앱이 화면에 있으면 폰 알림을 내지 않는다")
        let frozen = disk("br1").total; rest(2); XCTAssertEqual(disk("br1").total, frozen, "끊긴 동안 빈 소리로 채우지 않는다")
        signal("ended")
        s = try waitCut(""); rest(3)
        s = try state()
        let marks = s["marks"] as? [[String: Any]] ?? []
        XCTAssertEqual(kinds(marks), ["start", "back"]); let back = marks.first { $0["k"] as? String == "back" }
        let o = back?["o"] as? Int ?? 0, t = (back?["t"] as? NSNumber)?.doubleValue ?? 0, t0 = (marks.first?["t"] as? NSNumber)?.doubleValue ?? 0
        say(String(format: "[앞에서 끊김] 이어진 자리 %d샘플(%.1f초), 그때까지 흐른 시간 %.1f초 → 빠진 시간 %.1f초", o, Double(o) / 16000, (t - t0) / 1000, (t - t0) / 1000 - Double(o) / 16000))
        XCTAssertEqual(o, frozen)
        say("화면에 온 알림 " + (String(data: try JSONSerialization.data(withJSONObject: try js("return T.ev")), encoding: .utf8) ?? ""))
        // 소리 기능이 통째로 다시 시작됨, 마이크가 바뀜
        let a = disk("br1"); signal("reset"); rest(4); signal("route"); rest(3)
        pace("소리 기능 다시 시작 뒤", a, disk("br1"), slack: 2.5)
        XCTAssertEqual(try state()["cut"] as? String, "")
        // 채널이 둘인 무선 수신기를 꽂았다 뺌(흉내: 시스템의 알림과 마이크 이름만 바꾼다. 앱은 마이크를 새로 잡는다)
        let p = disk("br1"); signal("plug")
        s = try js("return T.until(async function () { var s = await N.call('state'); return s.ext ? s : null; }, 6000)") as? [String: Any] ?? [:]
        XCTAssertEqual(s["label"] as? String, "시험 수신기"); XCTAssertEqual(s["cut"] as? String, ""); rest(4)
        signal("unplug"); s = try js("return T.until(async function () { var s = await N.call('state'); return s.ext ? null : s; }, 6000)") as? [String: Any] ?? [:]
        XCTAssertNotEqual(s["label"] as? String ?? "시험 수신기", "시험 수신기"); rest(3)
        pace("수신기를 꽂았다 뺌(흉내)", p, disk("br1")); XCTAssertEqual(try state()["cut"] as? String, "")
        // 끊기지 않았는데 다시 열라고 하면(빈 소리만 들어올 때) 소리 기능까지 놓았다가 새로 잡는다
        let q = disk("br1"); try record("br1", more: ", again: true"); rest(5)
        pace("마이크를 새로 엶(again)", q, disk("br1"), slack: 2); XCTAssertEqual(try state()["cut"] as? String, ""); log("again")
        // 폰의 저장 공간이 다 참(흉내) → 멈췄다고 알리고, 자리가 생기면 저절로 이어진다
        signal("full"); s = try waitCut("disk", 15_000); XCTAssertEqual(s["cut"] as? String, "disk"); XCTAssertEqual(s["on"] as? Bool, true)
        let stuck = disk("br1").total; rest(8); XCTAssertEqual(disk("br1").total, stuck); log("저장 공간이 참")
        signal("roomy"); s = try waitCut("", 15_000); rest(2)
        let after = kinds(try state()["marks"] as? [[String: Any]] ?? []); say("저장 공간이 찼다 풀린 뒤 표시 \(after)")
        XCTAssertEqual(after.last, "back"); XCTAssertGreaterThan(disk("br1").total, stuck)
        // 같은 이름으로 다시 켜면 이어 붙인다. 화면이 새로 떠도 그대로 이어진다.
        let before = disk("br1").total
        let again = try record("br1", end: 5000)
        XCTAssertGreaterThanOrEqual(again["total"] as? Int ?? 0, before)
        XCTAssertEqual(err("return N.call('start', { rid: '../x' })"), "err"); XCTAssertEqual(err("return N.call('read', { rid: 'br1', off: 0, len: 480001 })"), "err")
        XCTAssertEqual(err("return N.call('read', { rid: 'none', off: 0, len: 10 })"), "gone"); XCTAssertEqual(err("return N.call('nothing')"), "err")
        // 가져간 만큼 지우기
        let f = try js("var s = await N.call('state'); var r = await N.call('free', { rid: 'br1', off: 16000 }); return [r.kept, (await N.call('state')).kept, s.total]") as? [Int] ?? []
        XCTAssertEqual(f.prefix(2), [16000, 16000]); XCTAssertEqual(err("return N.call('read', { rid: 'br1', off: 15999, len: 10 })"), "gone")
        // 다른 이름으로 켜면 앞의 것은 끝난다
        try record("br2"); rest(2)
        let l = try js("return N.call('list')") as? [[String: Any]] ?? []
        XCTAssertEqual(l.first { $0["rid"] as? String == "br1" }?["on"] as? Bool, false); XCTAssertEqual(l.first { $0["rid"] as? String == "br2" }?["on"] as? Bool, true)
        try js("await N.call('drop', { rid: 'br1' }); return N.call('stop', { rid: 'br2' })")
        let left = (try js("return N.call('list')") as? [[String: Any]] ?? []).map { $0["rid"] as? String ?? "" }
        XCTAssertTrue(left.contains("br2")); XCTAssertFalse(left.contains("br1"))
        // 지운 녹음은 더 말하지 않는다
        XCTAssertEqual(try state()["rid"] as? String, "br2"); try js("return N.call('drop', { rid: 'br2' })")
        s = try state(); XCTAssertEqual(s["rid"] as? String, ""); XCTAssertEqual(s["end"] as? String, ""); XCTAssertEqual(s["total"] as? Int, 0); XCTAssertEqual((s["marks"] as? [Any])?.count, 0)
        // 저장 공간이 모자라면 켜지지 않고 까닭을 알려 준다
        signal("full"); rest(1); XCTAssertEqual(err("return N.call('start', { rid: 'br9', until: Date.now() + 60000 })"), "disk")
        XCTAssertEqual(err("return N.call('keep', { name: 'test-2', off: 0, b64: 'AAAA', end: true })"), "disk"); XCTAssertEqual(try state()["on"] as? Bool, false); signal("roomy")
    }

    /// 화면 밖에서 끊김 → 알림 → 저절로 이어짐 → 알림 지워짐. 카드도 바뀐다.
    func testInBackground() throws {
        try open(["-ngSynth", "1"])
        try record("br3"); rest(3); home(); rest(3)
        signal("began")
        // 배너는 몇 초만 떠 있어 바쁜 맥에서는 못 보고 지나칠 수 있다. 잠금 화면에는 남아 있으므로 거기서 확인한다.
        let seen = banner("녹음이 멈췄습니다", 25); say("끊긴 뒤 배너 \(seen ? "보임" : "못 봄")"); shot("cut-banner")
        rest(6); shot("cut-island")
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.036)).press(forDuration: 1); rest(1.5); shot("cut-big")
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).tap(); rest(1)
        lock(); rest(2); lock(); rest(2); shot("cut-lock")
        XCTAssertTrue(banner("녹음이 멈췄습니다", 20), "잠금 화면에 알림이 있어야 한다")
        let word = board.descendants(matching: .any).matching(NSPredicate(format: "label == '녹음 멈춤'")).firstMatch
        say("잠금 화면 카드의 '녹음 멈춤' \(word.exists ? "\(word.frame)" : "이름으로 찾지 못함")"); if word.exists { XCTAssertGreaterThan(word.frame.width, 40) }
        allow(); rest(1); shot("cut-lock2")
        rest(40); signal("stats"); rest(2); log("끊긴 지 1분")
        signal("endedno"); rest(5)
        signal("stats"); rest(1); shot("back-lock")
        let a = disk("br3"); rest(15); pace("이어진 뒤(잠금)", a, disk("br3"))
        XCTAssertEqual(kinds(a.marks), ["start", "back"])
        XCTAssertFalse(probe().last { $0.contains("떠 있는 알림") }?.contains("cut") ?? true, "이어지면 알림을 지운다")
        home(); rest(1); front()
        XCTAssertEqual(try state()["cut"] as? String, ""); try js("return N.call('stop', { rid: 'br3' })")
    }

    /// 화면 밖에서 끝날 시각과 끄는 시각이 됨
    func testEndTimes() throws {
        try open(["-ngSynth", "1"])
        try record("br4", end: 20, until: 45); rest(2); home()
        XCTAssertTrue(banner("수업 시간이 끝났습니다", 30)); shot("end-banner")
        XCTAssertTrue(banner("녹음을 껐습니다", 40)); shot("until-banner")
        rest(2); front()
        let s = try state()
        XCTAssertEqual(s["on"] as? Bool, false); XCTAssertEqual(s["end"] as? String, "until")
        let secs = Double(s["total"] as? Int ?? 0) / 16000; say(String(format: "[정한 시각에 끔] 45초로 정함 → 저장 %.1f초", secs)); XCTAssertEqual(secs, 45, accuracy: 1.5)
        // 끊겨 있는 동안 끝날 시각이 됨: 녹음이 켜져 있다고 말하지 않는다
        try record("br7", end: 16); rest(1); home(); rest(1); signal("began")
        XCTAssertTrue(banner("수업 시간이 끝났습니다", 40)); shot("end-cut-banner")
        let text = board.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '수업 시간이 끝났습니다'")).firstMatch.label
        say("끊긴 채 끝날 시각이 된 알림 " + text.replacingOccurrences(of: "\n", with: " / ")); XCTAssertFalse(text.contains("아직 켜져"))
        signal("ended"); rest(2); front(); try js("return N.call('stop', { rid: 'br7' })")
        // 소리가 없는 마이크: 60초 뒤에 알리고, 그대로면 1분 뒤와 3분 뒤에 한 번씩 더(예약해 둔 것을 본다)
        try open(["-ngSynth", "2"]); try record("br5"); rest(1); home()
        XCTAssertTrue(banner("소리가 들어오지 않습니다", 75)); shot("mute-banner")
        XCTAssertTrue(try alarms().contains("\"mute2\", \"mute3\""))
        front(); let m = try state()
        XCTAssertEqual(m["cut"] as? String, "", "소리가 없어도 녹음은 이어진다"); XCTAssertEqual((m["pk"] as? NSNumber)?.doubleValue, 0)
        try js("return N.call('stop', { rid: 'br5' })"); XCTAssertFalse(try alarms().contains("mute"))
    }
    /// 앱이 예약해 둔 알림
    private func alarms() throws -> String {
        signal("stats"); rest(2); let s = probe().last { $0.contains("예약한 알림") } ?? ""; say(s)
        return s.components(separatedBy: " / ").first ?? ""
    }

    /// 재기만 한다: 알림을 맡긴 때부터 배너가 화면에 그려질 때까지. 시뮬레이터에서는 언제나 10초쯤 늦는데, 우리 알림의 모양 탓인지,
    /// 시뮬레이터가 늦게 그리는지, 글자를 찾는 쪽(banner)이 늦게 아는지 가린다. 그려진 때는 그림으로 본다.
    func testAlertDelay() throws {
        try open(["-ngSynth", "1"]); try record("al")
        for on in [true, false] {
            if !on { front(); try js("return N.call('stop', { rid: 'al' })") }
            home(); rest(5); let bare = top()
            for n in 1 ... 6 {
                let t = macNow; var up = -1.0, gone = -1.0, shots = 0
                func drawn() -> Bool { shots += 1; return zip(top(), bare).reduce(0) { $0 + abs(Int($1.0) - Int($1.1)) } > 15 * bare.count }
                signal("say\(n)")
                if n == 6 { if banner("시험 알림 6", 25) { up = (macNow - t) / 1000 - 0.7 } }
                else { while up < 0 && macNow - t < 25_000 { if drawn() { up = (macNow - t) / 1000 } else { rest(0.2) } } }
                while up >= 0 && gone < 0 && macNow - t < 60_000 { if drawn() { rest(0.3) } else { gone = (macNow - t) / 1000 } }
                say(String(format: "[알림, %@, 모양 %d] 그려짐 %.1f초, 사라짐 %.1f초, 그림 %d장", on ? "녹음 중" : "녹음 끔", n, up, gone, shots)); signal("stats")
                if n >= 4 { say("시스템의 기록 " + mac("alerts", ["secs": "\(Int((macNow - t) / 1000) + 2)", "n": "\(on ? "녹음 중" : "녹음 끔") \(n)"], wait: 130)) }
                rest(2)
            }
        }
        log("알림 재기")
    }

    /// 통화가 끝났는데도 이어지지 않으면 그때부터 다시 알린다. 끊긴 채로 앱을 열었다가 나가도 그렇다.
    func testNotBackAfterCall() throws {
        try open(["-ngSynth", "1"]); try record("br10"); rest(2); home(); rest(2)
        signal("call"); XCTAssertTrue(banner("통화가 끝나면 이어서 녹음합니다", 25)); shot("call-banner"); rest(8)
        let first = try alarms(); XCTAssertFalse(first.contains("cut1")); XCTAssertTrue(first.contains("\"cut2\", \"cut3\""))
        signal("hangup"); XCTAssertTrue(banner("앱을 열고 녹음 표시를 확인하세요", 25), "통화가 끝났는데 이어지지 않으면 다른 글로 다시 알린다"); shot("call-over-banner"); rest(8)
        front(); let s = try state(); XCTAssertEqual(s["cut"] as? String, "err"); XCTAssertEqual(s["on"] as? Bool, true)
        home(); var again = false; for _ in 0 ..< 6 where !again { rest(1); _ = try alarms(); again = probe().last { $0.contains("예약한 알림") }?.contains("cut1") ?? false }       // 앱이 화면을 떠났다는 것을 아는 데 몇 초 걸릴 때가 있다
        XCTAssertTrue(again, "끊긴 채로 떠나면 처음부터 다시 센다(예약했거나 막 떴다)")
        signal("endedno"); rest(4); XCTAssertFalse(try alarms().contains("cut"))
        let a = disk("br10"); rest(5); pace("통화 뒤에 이어짐", a, disk("br10")); front(); XCTAssertEqual(try state()["cut"] as? String, ""); try js("return N.call('stop', { rid: 'br10' })")
    }

    /// 폰을 잠근 채 수신기를 꽂고 빼거나 통화가 끝났을 때. 아이폰은 앱이 스스로 끈 마이크를 화면 밖에서 다시 켜 주지 않는다. 시뮬레이터는 켜 주므로 -ngStrict 로 거절을 흉내 낸다.
    func testLockedMicChange() throws {
        try open(["-ngSynth", "1", "-ngStrict", "1"]); try record("br11"); rest(3); home(); rest(1); lock(); rest(2)
        var a = disk("br11"); let from = probe().count
        for s in ["plug", "unplug", "plug", "unplug"] { signal(s); rest(4) }
        pace("잠근 채 수신기를 두 번 꽂았다 뺌(흉내)", a, disk("br11")); log("수신기")
        let p = probe().dropFirst(from)
        XCTAssertFalse(p.contains { $0.contains("끊김") }); XCTAssertEqual(p.filter { $0.contains("마이크 엶") }.count, 4, "바뀔 때마다 새 마이크를 잡는다"); XCTAssertEqual(kinds(disk("br11").marks), ["start"])
        // 거절을 제대로 흉내 내는가: 끊긴 채로는 켜지지 않고, 통화가 끝나야 이어진다. 이어진 뒤에 남은 "다시 열기"가 녹음을 또 건드리면 안 된다
        signal("call"); rest(8); let n = disk("br11").total; signal("over"); rest(6); log("통화"); a = disk("br11")
        XCTAssertGreaterThan(a.total, n); XCTAssertEqual(kinds(a.marks), ["start", "back"])
        let all = probe(), i = all.lastIndex { $0.contains("다시 이어짐") } ?? all.count - 1
        XCTAssertFalse(all[(i + 1)...].contains { $0.contains("마이크 엶") || $0.contains("거절됨") }, "이어진 뒤에 마이크를 또 열면 안 된다")
        rest(8); pace("잠근 채 통화가 끝난 뒤", a, disk("br11")); lock(); rest(1); home(); rest(1); front()
        XCTAssertEqual(try state()["cut"] as? String, ""); try js("return N.call('stop', { rid: 'br11' })"); say("물결 검사 \(json("/wave?rid=br11", wait: 60))".replacingOccurrences(of: "\n", with: ""))
    }

    /// 켜자마자 폰을 잠가(또는 다른 앱으로 가) 켜라는 부탁이 화면을 떠난 뒤에 왔을 때
    func testStartAfterLeaving() throws {
        try open(["-ngSynth", "1"]); home(); rest(2)
        func start(_ rid: String) -> [String: Any] { json("/run?wait=20", "return N.call('start', { rid: '\(rid)', startAt: Date.now(), endAt: Date.now() + 3e6, until: Date.now() + 4e6, mic: '' })") }
        // 잡을 수 있으면 그대로 녹음한다. 시뮬레이터는 화면 밖에서도 잡게 해 준다(아이폰은 거절할 수 있다)
        let r = start("br8")
        if let s = r["r"] as? [String: Any] {
            XCTAssertEqual(s["on"] as? Bool, true); let a = disk("br8"); rest(10); pace("화면을 떠난 뒤에 켠 녹음", a, disk("br8"))
            XCTAssertEqual(start("br9")["err"] as? String, "back", "화면 밖에서는 돌고 있는 다른 녹음을 끄지 않는다"); XCTAssertEqual(try state()["rid"] as? String, "br8")
            front(); try js("return N.call('stop', { rid: 'br8' })"); home(); rest(2)
        } else { say("화면을 떠난 뒤에 켜지 못함 \(r)"); XCTAssertEqual(r["err"] as? String, "back") }
        // 잡지 못하면 back 이고, 녹음이 켜지지 않았다고 알린다. 앱을 열면 알림은 사라지고 다시 켤 수 있다
        signal("began"); rest(1)
        XCTAssertEqual(start("br9")["err"] as? String, "back"); XCTAssertTrue(banner("녹음이 켜지지 않았습니다", 25)); shot("late-banner")
        signal("endedno"); front(); rest(1); signal("stats"); rest(1)
        XCTAssertFalse(probe().last { $0.contains("떠 있는 알림") }?.contains("late") ?? true)
        try record("br9"); try js("return N.call('stop', { rid: 'br9' })")
    }

    /// 다른 앱이 실제로 소리 기능을 가져갈 때(시뮬레이터가 흉내 내는 만큼)
    func testOtherAppTakesAudio() throws {
        try open(["-ngSynth", "1"]); try record("br6"); rest(3)
        let noise = XCUIApplication(bundleIdentifier: "kr.nationalgym.pt.noise")
        for mode in ["play", "rec", "mix"] {
            let a = disk("br6")
            noise.launchArguments = ["-mode", mode, "-secs", "12"]; noise.launch()
            rest(6); let during = disk("br6"), label = noise.staticTexts.firstMatch.label
            rest(12); let b = disk("br6")
            let secs = (b.now - a.now) / 1000, got = Double(b.total - a.total) / 16000
            say(String(format: "[다른 앱 %@ → '%@'] 흐른 시간 %.1f초, 저장 %.1f초, 그동안 %.1f초/%.1f초", mode, label, secs, got, Double(during.total - a.total) / 16000, (during.now - a.now) / 1000))
            log("다른 앱 " + mode)
            noise.terminate()
        }
        front(); rest(3)
        let s = try state(); say("끝난 뒤 상태 cut=\(s["cut"] ?? "") marks=\((s["marks"] as? [Any])?.count ?? 0)")
        XCTAssertEqual(s["on"] as? Bool, true); XCTAssertEqual(s["cut"] as? String, "", "앱을 열면 이어져야 한다")
        try js("return N.call('stop', { rid: 'br6' })")
    }
}
