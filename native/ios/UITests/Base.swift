import XCTest

/// 시뮬레이터 시험의 바탕. 맥에서 도는 시험 서버(tests/server.py)를 거쳐 화면(웹)과 맥에 일을 시킨다.
class Base: XCTestCase {
    let app = XCUIApplication(), board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    static let env = ProcessInfo.processInfo.environment
    static let host = "http://localhost:" + (env["NG_PORT"] ?? "8088"), full = env["NG_FULL"] == "1"      // full = 커밋 설명에 [full]

    override func setUpWithError() throws { continueAfterFailure = true; executionTimeAllowance = 5400; say("---- " + name); seen = probe().count }
    override func tearDownWithError() throws { log("끝날 때까지") }
    private var seen = 0
    /// 앱의 기록 가운데 아직 적지 않은 것(1초 박동은 빼고)
    func log(_ why: String) {
        let all = probe(); if all.count < seen { seen = 0 }                  // 앱을 지웠다 다시 넣으면 기록도 새로 시작한다
        let new = all.dropFirst(seen).filter { !$0.hasSuffix("박동") }; seen = all.count
        let cut = new.count > 90 ? new.prefix(30) + ["… \(new.count - 90)줄 줄임"] + new.suffix(60) : Array(new)     // 앞쪽도 남긴다(켠 바로 뒤의 일)
        if !new.isEmpty { say("앱 기록(\(why))\n   " + cut.joined(separator: "\n   ")) }
    }

    // ---- 서버 ----

    @discardableResult
    func http(_ path: String, _ body: String? = nil, wait: Double = 60) -> Data {
        var r = URLRequest(url: URL(string: Base.host + path)!, timeoutInterval: wait)
        if let b = body { r.httpMethod = "POST"; r.httpBody = Data(b.utf8) }
        let done = DispatchSemaphore(value: 0); var out = Data()
        URLSession.shared.dataTask(with: r) { d, _, e in if let d { out = d } else { print("NG http \(path) \(e?.localizedDescription ?? "")") }; done.signal() }.resume()
        _ = done.wait(timeout: .now() + wait + 5)
        return out
    }
    func json(_ path: String, _ body: String? = nil, wait: Double = 60) -> [String: Any] { (try? JSONSerialization.jsonObject(with: http(path, body, wait: wait))) as? [String: Any] ?? [:] }
    func say(_ s: String) { print("NG " + s); http("/say", s) }
    @discardableResult func mac(_ w: String, _ q: [String: String] = [:], wait: Double = 60) -> String {
        var c = URLComponents(); c.path = "/do"; c.queryItems = [URLQueryItem(name: "w", value: w)] + q.map { URLQueryItem(name: $0.key, value: $0.value) }
        return json(c.string!, "", wait: wait)["r"] as? String ?? ""
    }
    /// 시스템이 앱이나 화면(웹)을 재우려 했는지. 시뮬레이터는 앱을 실제로 재우지 않지만 재우려던 때는 시스템의 기록에 남는다.
    func sleepy(_ n: String, since t: Double) { let s = (macNow - t) / 1000; say("시스템의 기록(\(n)) " + mac("board", ["n": n, "secs": String(Int(s) + 5)], wait: 200 + s / 8)) }
    /// since 부터 지금까지 시스템이 화면(웹)을 재우기로 한 시간(초). 읽지 못하면 -1
    func webSlept(since t: Double) -> Double { let s = (macNow - t) / 1000; return Double(mac("slept", ["secs": String(Int(s))], wait: 200 + s / 4).split(separator: " ").first ?? "") ?? -1 }
    /// 앱에 시험 신호를 보낸다(다윈 알림은 시뮬레이터 안의 모든 앱에 닿는다)
    func signal(_ n: String) { CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName("ng.\(n)" as CFString), nil, nil, true) }
    func shot(_ n: String) {
        // 맥에서 찍는 것(simctl)은 화면이 움직이는 동안 20초가 지나도 끝나지 않을 때가 있어 시험이 스스로 찍어 보낸다
        let p = XCUIScreen.main.screenshot().pngRepresentation
        if p.count > 20_000 { http("/shot?n=" + n, p.base64EncodedString()) } else { say("그림이 비어 맥에서 찍음 \(n) \(mac("shot", ["n": n]).prefix(80))") }
    }
    var macNow: Double { Double(mac("now")) ?? 0 }
    func probe() -> [String] { String(decoding: http("/probe"), as: UTF8.self).split(separator: "\n").map(String.init) }
    /// 앱이 그 일을 마지막으로 적은 때(ms)
    func when(_ s: String) -> Double? { probe().last { $0.hasSuffix(" " + s) }.flatMap { Double($0.prefix { $0 != " " }) } }
    /// 그 일이 있은 뒤 정한 때(초)에 시스템이 알림을 배달했는가. 시뮬레이터의 배너는 10초쯤 늦게 그려지므로 배너로는 알 수 없다(README).
    func onTime(_ id: String, _ what: String, after t: Double?, _ secs: ClosedRange<Double>, file: StaticString = #filePath, line: UInt = #line) {
        let l = probe().last { $0.contains(" 배달된 알림 ") } ?? "", at = l.range(of: " \(id)@").flatMap { Double(l[$0.upperBound...].prefix { $0 != " " }) }
        guard let t, let at else { return XCTFail("\(what): 알림이 배달된 때를 알 수 없음 \(l)", file: file, line: line) }
        let d = (at - t) / 1000; say(String(format: "[알림 배달] %@ %.2f초 뒤", what, d)); XCTAssertTrue(secs.contains(d), "\(what) \(d)초 뒤", file: file, line: line)
    }

    /// 화면(웹)에서 돌린다. 돌려주는 값은 return 으로.
    @discardableResult
    func js(_ code: String, wait: Double = 20, file: StaticString = #filePath, line: UInt = #line) throws -> Any {
        let d = json("/run?wait=\(wait)", code, wait: wait + 10)
        if let e = d["err"] { XCTFail("화면 오류 \(e) \(d["msg"] ?? "") ← \(code.prefix(80))", file: file, line: line); throw XCTSkip("화면 오류") }
        return d["r"] ?? NSNull()
    }
    func err(_ code: String) -> String { json("/run?wait=20", code)["err"] as? String ?? "" }
    func state() throws -> [String: Any] { try js("return N.call('state')") as? [String: Any] ?? [:] }
    /// skip = 앱을 켠 뒤로 마이크(시뮬레이터의 소리 장치)가 건네지 않고 건너뛴 소리(ms)
    struct Disk { let rid: String, total: Int, now: Double, marks: [[String: Any]], skip: Double }
    /// 끊김과 이어짐의 표시. "sync"(시각만 다시 적은 것)는 시험하는 맥이 잠깐 멎어도 생기므로 뺀다.
    func kinds(_ m: [[String: Any]]) -> [String] { m.map { $0["k"] as? String ?? "" }.filter { $0 != "sync" } }
    func disk(_ rid: String) -> Disk { let d = json("/disk?rid=" + rid); return Disk(rid: rid, total: d["total"] as? Int ?? 0, now: (d["now"] as? NSNumber)?.doubleValue ?? 0, marks: d["marks"] as? [[String: Any]] ?? [], skip: (d["skip"] as? NSNumber)?.doubleValue ?? 0) }

    // ---- 앱 ----

    func launch(_ args: [String] = [], page: String = "/t/page.html") {
        app.launchArguments = ["-ngURL", Base.host + page] + args
        app.launch()
    }
    /// 사람이 누른 것처럼 켠다. XCUITest 가 켠 앱은 시험 도구가 붙들고 있어 화면 밖에서도 잠들지 않으므로, "화면을 떠나도 돈다"는 시험은 모두 이것으로 켠다.
    func open(_ args: [String] = [], page: String = "/t/page.html") throws {
        var r = ""
        for i in 1...3 {                                    // 맥이 멎어 있으면 켜라는 말이 1분 안에 끝나지 않는 때가 있다
            r = mac("launch", ["fresh": "1", "args": (["-ngURL", Base.host + page] + args).joined(separator: " ")], wait: 70)
            if r.hasPrefix("kr.nationalgym.pt") { break }
            say("앱을 켜지 못함 \(i)번째 " + r); rest(10)
        }
        XCTAssertTrue(r.hasPrefix("kr.nationalgym.pt"), r); try ready()
    }
    /// 켜 둔 앱을 다시 화면으로
    func front() { let r = mac("launch"); if !r.hasPrefix("kr.nationalgym.pt") { say("앱을 앞으로 부르지 못함 " + r) }; rest(1.5) }
    /// 화면이 떠서 답할 때까지. 막 사라진 앞 화면이 일을 가져가 버리는 때가 있어 짧게 여러 번 묻는다.
    func ready(file: StaticString = #filePath, line: UInt = #line) throws {
        let t = Date(); var last = [String: Any]()
        while Date().timeIntervalSince(t) < 90 {
            last = json("/run?wait=6", "return document.hidden ? 'hidden' : N ? N.os : 'none'", wait: 15)
            if last["r"] as? String == "ios" { let s = Date().timeIntervalSince(t); if s > 8 { say(String(format: "화면이 뜨는 데 %.0f초", s)) }; return }
            if last["r"] as? String == "hidden" { rest(1); if Date().timeIntervalSince(t) > 6 { front() } }
        }
        shot("not-ready"); XCTFail("화면이 답하지 않음 \(last)", file: file, line: line); throw XCTSkip("화면이 답하지 않음")
    }

    /// 녹음을 켠다. 알림을 물으면 허용한다.
    @discardableResult
    func record(_ rid: String, start: Double = 0, end: Double = 3000, until: Double = 4500, more: String = "") throws -> [String: Any] {
        let s = try js("return N.call('start', { rid: '\(rid)', startAt: Date.now() + \(start) * 1000, endAt: Date.now() + \(end) * 1000, until: Date.now() + \(until) * 1000, mic: ''\(more) })", wait: 40) as? [String: Any] ?? [:]
        XCTAssertEqual(s["on"] as? Bool, true); XCTAssertEqual(s["rid"] as? String, rid)
        allow()
        return s
    }
    func allow() {
        for t in ["허용", "Allow"] { let b = board.buttons[t]; if b.waitForExistence(timeout: t == "허용" ? 4 : 1) { b.tap(); return } }
    }
    func home() { XCUIDevice.shared.press(.home) }
    func lock() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }
    func rest(_ s: Double) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }

    /// 알림 배너가 뜨기를 기다린다(다 내려온 뒤에 그림을 찍도록 잠깐 더 기다린다)
    func banner(_ text: String, _ wait: Double) -> Bool {
        let ok = board.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch.waitForExistence(timeout: wait)
        if ok { rest(0.7) }
        return ok
    }

    /// 두 때 사이에 저장된 샘플 수를 흐른 시간과 견준다(맥이 파일 크기를 밖에서 잰 값). 봐주는 만큼은 0.7초에 1000초마다 1초.
    /// 시험하는 맥이 바쁘거나 멎으면 시뮬레이터의 소리 장치가 소리를 건너뛴다. 건너뛴 만큼은 앱이 받은 조각에 붙은 시각에 드러나므로 빼고 견준다. 앱이 받아 놓고 버린 것이 있으면 틀린 것이다.
    @discardableResult
    func pace(_ what: String, _ a: Disk, _ b: Disk, slack: Double? = nil, file: StaticString = #filePath, line: UInt = #line) -> Double {
        // 맥이 멎었던 바로 뒤에는 저장이 몇 초 밀려 있을 수 있다. 늦은 것은 조금 뒤에 다시 재면 채워지고, 잃은 것은 채워지지 않는다.
        var b = b; func short() -> Bool { (b.now - a.now) / 1000 - Double(b.total - a.total) / 16000 > (slack ?? 0.7 + (b.now - a.now) / 1e6) + max(0, b.skip - a.skip) / 1000 }
        for i in 1 ... 2 where short() { say(String(format: "[%@] 아직 %.2f초 모자람, 조금 뒤에 다시 잼(%d)", what, (b.now - a.now) / 1000 - Double(b.total - a.total) / 16000, i)); rest(5); b = disk(b.rid) }
        let secs = (b.now - a.now) / 1000, got = Double(b.total - a.total) / 16000, slack = slack ?? 0.7 + secs / 1000, skip = max(0, b.skip - a.skip) / 1000
        say(String(format: "[%@] 흐른 시간 %.1f초, 저장된 소리 %.1f초 (차이 %+.2f초%@)", what, secs, got, got - secs, skip > 0 ? String(format: ", 소리 장치가 건너뛴 것 %.2f초", skip) : ""))
        if got - secs > slack || secs - got > slack + skip { log("어긋남") }
        XCTAssertLessThanOrEqual(got - secs, slack, what, file: file, line: line); XCTAssertLessThanOrEqual(secs - got, slack + skip, what, file: file, line: line)
        XCTAssertFalse(probe().contains { $0.contains("너무 밀려 버린 소리") }, "앱이 받은 소리를 버리면 안 된다", file: file, line: line)
        return got - secs
    }
}
