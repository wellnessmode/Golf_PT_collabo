import XCTest

/// 화면을 떠나도, 다른 앱을 써도, 잠가도 녹음이 이어지는가
final class BackgroundTests: Base {
    func testKeepsRecording() throws {
        let mins = Double(Base.env["NG_MINUTES"] ?? "") ?? 5
        try open(["-ngSynth", "1"])
        let t0 = macNow
        try record("bg1", end: mins * 60 + 600, until: mins * 60 + 1500)
        // 갓 넣은 앱은 알림을 녹음을 켠 뒤에 묻는다. 허용하면 "갑자기 꺼짐" 알림이 바로 예약되어야 한다(앞서 맡긴 것은 시스템이 받지 않는다).
        // 갓 켠 시뮬레이터는 몇 초씩 늦으므로 기다려 준다. 15초마다 다시 맡기는 것 덕분에 예약된 것이 아닌지는 앱이 적은 때로 가린다.
        var set = ""
        for _ in 0 ..< 10 where !set.contains("[\"dead\"]") { rest(1); signal("stats"); rest(1); set = probe().last { $0.contains("예약한 알림") } ?? "" }
        let all = probe(); func at(_ s: String) -> Double? { all.first { $0.hasSuffix(s) }.flatMap { Double($0.prefix { $0 != " " }) } }
        let ok = at(" 알림이 허용됨"); say(set); XCTAssertTrue(set.contains("[\"dead\"]")); XCTAssertTrue(ok != nil || !all.contains { $0.hasSuffix(" 허용 ask") }, "앱이 허용된 것을 몰랐다")
        if let ok, let put = at(" 알림 예약됨") { say(String(format: "알림을 허용하고 %.2f초 뒤에 예약됨", (put - ok) / 1000)); XCTAssertLessThan(put - ok, 8000) }
        shot("app-rec")
        let a = disk("bg1")
        home(); rest(10); shot("island")                      // 갓 켠 시뮬레이터는 카드를 처음 그리는 데 몇 초가 걸린다
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.036)).press(forDuration: 1); rest(3); shot("island-big")
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).tap()
        rest(Base.full ? 36 : 12); let b = disk("bg1"); pace("홈 화면", a, b)
        signal("js"); rest(2)
        mac("launch", ["app": "com.apple.Preferences"]); let other = XCUIApplication(bundleIdentifier: "com.apple.Preferences").wait(for: .runningForeground, timeout: 30)
        rest(Base.full ? 45 : 15); let c = disk("bg1"); pace("다른 앱(설정 \(other ? "앞에 있음" : "앞에 없음"))", b, c); XCTAssertTrue(other)
        lock(); rest(3)
        let l0 = disk("bg1")
        lock(); rest(2); shot("lock-ask")                       // 잠금 화면을 켜서 카드를 본다. 처음에는 카드에 "실시간 현황을 허용하겠습니까"가 붙는다
        allow(); rest(1.5); shot("lock-rec"); lock(); rest(2)
        say("잠금 상태 " + mac("locked")); signal("js"); signal("stats")
        var last = l0, worst = 0.0; let c0 = Double(mac("cpu")) ?? 0
        while last.now - l0.now < mins * 60_000 {
            rest(min(60, max(1, (mins * 60_000 - (macNow - l0.now)) / 1000 + 0.2)))
            let n = disk("bg1"), d = Double(n.total - last.total) / 16 - (n.now - last.now)
            if abs(d) > 500 { pace("잠근 지 \(Int((n.now - l0.now) / 60_000))분", last, n) }
            worst = max(worst, abs(d)); last = n
        }
        pace("잠금 전체", l0, last)
        let off = webSlept(since: l0.now); say(String(format: "잠근 %.0f초 가운데 시스템이 화면(웹)을 재우기로 한 시간 %.1f초", (last.now - l0.now) / 1000, off))
        XCTAssertLessThan(off, 10, "녹음하는 동안은 화면(웹)도 깨어 있어야 한다"); if off < 0 { say("시스템의 기록을 읽지 못해 알 수 없음") }
        say(String(format: "1분마다 잰 어긋남 가운데 가장 큰 것 %.0fms, 그동안 앱이 쓴 처리 시간 %.1f초", worst, (Double(mac("cpu")) ?? 0) - c0))
        say("잠금 상태 " + mac("locked")); signal("js"); signal("stats"); rest(2)
        shot("lock-late"); lock(); rest(2); shot("lock-late2")    // 화면이 꺼져 있을 때와 켰을 때
        let end = disk("bg1")
        pace("처음부터 끝까지", a, end)
        // 돌아와서 화면(웹)이 보는 값
        home(); rest(1); front()
        let s = try state()
        XCTAssertEqual(s["cut"] as? String, ""); XCTAssertEqual(s["on"] as? Bool, true)
        let marks = s["marks"] as? [[String: Any]] ?? []
        XCTAssertEqual(marks.filter { $0["k"] as? String != "sync" }.count, 1, "끊긴 적이 없어야 한다: \(marks)")
        let first = (marks.first?["t"] as? NSNumber)?.doubleValue ?? 0, total = Double(s["total"] as? Int ?? 0), now = (s["now"] as? NSNumber)?.doubleValue ?? 0
        // 마지막 시각 표시에서 세어 나간 때가 지금과 맞아야 한다. 웹은 이것으로 글이 나온 때를 안다.
        let told = ((marks.last?["t"] as? NSNumber)?.doubleValue ?? 0) + (total - Double(marks.last?["o"] as? Int ?? 0)) / 16
        say(String(format: "앱이 센 값: 켠 지 %.1f초, 저장 %.1f초, 시각 표시 %d개, 표시로 셈한 때와 지금의 차이 %.0fms", (now - first) / 1000, total / 16000, marks.count, told - now))
        XCTAssertEqual(told, now, accuracy: 700)
        // 화면의 자바스크립트는 그동안 어땠나
        let g = try js("""
        var h = T.gaps.filter(function (g) { return g[2] === 'hidden'; }).map(function (g) { return g[1] - g[0]; });
        return JSON.stringify({ hidden: h.length, max: h.length ? Math.max.apply(null, h) : 0, over1500: h.filter(function (x) { return x > 1500; }).slice(0, 40), secs: Math.round((Date.now() - T.start) / 1000) })
        """)
        say("화면이 스스로 본 쉰 시간(ms, 화면 밖) \(g)")
        say("서버가 본 화면 소식 " + String(decoding: http("/ticks?since=\(Int(t0))"), as: UTF8.self))
        log("녹음하는 동안")
        // 소리의 내용: 정해진 물결이 한 샘플도 빠지지 않았나
        let pk = try js("var o = []; for (var i = 0; i < 8; i++) { var s = await N.call('state'); o.push([+s.pk.toFixed(3), +s.rms.toFixed(3), +s.lv.toFixed(2)]); await T.wait(250); } return o")
        say("크기(정해진 소리 0.5와 0.05) \(pk)".replacingOccurrences(of: "\n", with: ""))
        try packAndRead("bg1")
        let z = try js("return N.call('stop', { rid: 'bg1' })") as? [String: Any]
        XCTAssertEqual(z?["on"] as? Bool, false); XCTAssertEqual(z?["end"] as? String, "user")
        rest(1); home(); rest(2); shot("after-stop"); front()
        let w = json("/wave?rid=bg1", wait: 300)
        say("물결 검사 \(w)".replacingOccurrences(of: "\n", with: ""))
        XCTAssertEqual(w["breaks"] as? Int, 0); XCTAssertGreaterThan(w["known"] as? Int ?? 0, 100)
        sleepy("녹음하는 동안", since: t0)
    }

    private func packAndRead(_ rid: String) throws {
        let r = try js("""
        var t = Date.now(), p = await N.call('pack', { rid: '\(rid)', off: 16000, len: 16000 * 240 }), ms = Date.now() - t;
        var b = atob(p.b64), u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        var ac = new OfflineAudioContext(1, 16000, 16000), d = await ac.decodeAudioData(u.buffer), x = d.getChannelData(0), pk = 0, k;
        for (k = 16000; k < 48000; k++) pk = Math.max(pk, Math.abs(x[k]));
        var q = Date.now(), raw = await T.pcm('\(rid)', 16000, 480000), rms = Date.now() - q, rp = 0;
        for (k = 0; k < 32000; k++) rp = Math.max(rp, Math.abs(raw[k]));
        return { type: p.type, off: p.off, len: p.len, kb: Math.round(u.length / 1024), packMs: ms, secs: +(x.length / d.sampleRate).toFixed(2), rate: d.sampleRate, peak: +pk.toFixed(3), rawLen: raw.length, rawPeak: +(rp / 32768).toFixed(3), readMs: rms };
        """, wait: 60) as? [String: Any] ?? [:]
        say("줄인 파일 \(r)".replacingOccurrences(of: "\n", with: ""))
        XCTAssertEqual(r["type"] as? String, "audio/mp4"); XCTAssertEqual(r["rawLen"] as? Int, 480_000)
        XCTAssertEqual((r["secs"] as? NSNumber)?.doubleValue ?? 0, Double(r["len"] as? Int ?? 0) / 16000, accuracy: 0.3)
        XCTAssertEqual((r["rawPeak"] as? NSNumber)?.doubleValue ?? 0, 0.5, accuracy: 0.02); XCTAssertEqual((r["peak"] as? NSNumber)?.doubleValue ?? 0, 0.5, accuracy: 0.06)
    }
}
