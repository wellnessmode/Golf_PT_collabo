import XCTest

/// 웹 화면을 띄우는 껍데기: 저장소, 서비스 워커, 링크, 묻는 창, 파일, 카메라, 화면이 꺼졌을 때
final class WebTests: Base {
    private var safari: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.mobilesafari") }

    func testStorageAndServiceWorker() throws {
        launch(); try ready()
        let ua = try js("return navigator.userAgent") as? String ?? ""; say("사용자 에이전트 " + ua)
        XCTAssertTrue(ua.contains("Mobile/15E148 NGPT/1.0.0")); XCTAssertTrue(ua.contains("AppleWebKit"))
        let i = try js("return N.call('info')") as? [String: Any] ?? [:]; say("info " + String(data: try JSONSerialization.data(withJSONObject: i, options: .sortedKeys), encoding: .utf8)!)
        XCTAssertEqual(i["mic"] as? String, "ok"); XCTAssertTrue(["ask", "ok"].contains(i["notif"] as? String ?? ""))
        // 짝지은 워치가 없는 폰이다. 워치와 잇는 일은 앱이 뜬 조금 뒤에 되고, 그 전에는 아직 모른다고 한다(없는 것)
        var w: [String: Any]?; for _ in 0..<40 { w = try js("return (await N.call('info')).watch || null") as? [String: Any]; if w != nil { break }; rest(0.5) }
        XCTAssertEqual(w?["pair"] as? Bool, false); XCTAssertEqual(w?["app"] as? Bool, false)
        XCTAssertGreaterThan((i["free"] as? NSNumber)?.doubleValue ?? 0, 1e9); say("info 가 걸린 시간 \(try js("var t = Date.now(); await N.call('info'); return Date.now() - t"))ms")
        say("마이크 \(try js("return N.call('mics')"))".replacingOccurrences(of: "\n", with: ""))
        let r = try js("""
        if (!navigator.serviceWorker) return 'none';
        await navigator.serviceWorker.register('/t/sw.js'); var g = await navigator.serviceWorker.ready; await T.wait(500);
        localStorage.setItem('k', '남음');
        await new Promise(function (ok, no) { var o = indexedDB.open('t', 1); o.onupgradeneeded = function () { o.result.createObjectStore('s'); }; o.onerror = no; o.onsuccess = function () { var x = o.result.transaction('s', 'readwrite'); x.objectStore('s').put(new Blob(['abc']), 'b'); x.oncomplete = ok; x.onerror = no; }; });
        return [g.active && g.active.state, await (await fetch('/t/kept.txt')).text(), !!navigator.serviceWorker.controller, await navigator.storage.persisted ? await navigator.storage.persisted() : null]
        """)
        say("서비스 워커 \(r)".replacingOccurrences(of: "\n", with: "")); XCTAssertEqual((r as? [Any])?[1] as? String, "남아 있음")
        rest(4); app.terminate(); launch(); try ready()       // localStorage 는 웹 엔진이 조금 뒤에 디스크에 쓴다(쓰자마자 앱을 없애면 사라진다)
        let z = try js("""
        var c = !!(navigator.serviceWorker && navigator.serviceWorker.controller), t = await (await fetch('/t/kept.txt')).text();
        var b = await new Promise(function (ok) { var o = indexedDB.open('t', 1); o.onsuccess = function () { var q = o.result.transaction('s').objectStore('s').get('b'); q.onsuccess = function () { ok(q.result ? q.result.size : 0); }; }; });
        return [c, t, localStorage.getItem('k'), b]
        """) as? [Any] ?? []
        say("앱을 껐다 켠 뒤 \(z)"); XCTAssertEqual(z.first as? Bool, true); XCTAssertEqual(z[1] as? String, "남아 있음"); XCTAssertEqual(z[2] as? String, "남음"); XCTAssertEqual(z[3] as? Int, 3)
        say("폰에 둔 것 " + mac("files"))
    }

    /// 웹 자료의 사본(keep · kept): 나누어 두고 읽기, 새것을 쓰다가 앱이 꺼져도 앞의 것이 남음, 지우기
    func testKeptCopy() throws {
        try open(); let same = "k[0] === u.length && k[1] === T.sum(u)"
        try js("await N.call('keep', { name: 'test-1', off: 0, b64: '', end: true }); return 1"); XCTAssertEqual(err("return N.call('kept', { name: 'test-1', off: 0, len: 10 })"), "gone")
        let a = try js("var u = T.fill(2500000, 7), t = Date.now(); await T.keep('test-1', u); var w = Date.now() - t, k = await T.kept('test-1'); return [\(same), k[2], w, Date.now() - t - w]", wait: 40) as? [Any] ?? []
        say("사본 2.5MB (같은가, 둔 지 ms, 쓰는 데 ms, 읽는 데 ms) \(a)"); XCTAssertEqual(a.first as? Bool, true); XCTAssertLessThan(abs(a.count > 1 ? a[1] as? Int ?? 99_999 : 99_999), 10_000)
        for bad in ["name: 'test-1', off: 5, b64: 'AAAA', end: true", "name: '../x', off: 0, b64: 'AAAA', end: true", "name: 'test-1', off: 0, b64: '?', end: true", "name: 'test-1', off: 0, b64: btoa(Array(1048578).join('a')), end: true"] {
            XCTAssertEqual(err("return N.call('keep', { \(bad) })"), "err", bad)
        }
        XCTAssertEqual(try js("return T.keep('test-1', T.fill(2500000, 8), 1500000)", wait: 40) as? Int, 1_572_864)
        say("새것을 쓰다가 " + mac("kill")); rest(1); try open()
        XCTAssertEqual(try js("var u = T.fill(2500000, 7), k = await T.kept('test-1'); return \(same)", wait: 40) as? Bool, true, "앞의 사본이 그대로 있어야 한다")
        say("폰에 둔 것 " + mac("files"))
        XCTAssertEqual(try js("var u = T.fill(1000, 9); await T.keep('test-1', u); var k = await T.kept('test-1'); return \(same)") as? Bool, true)
        try js("return T.keep('test-1', new Uint8Array(0))"); XCTAssertEqual(err("return N.call('kept', { name: 'test-1', off: 0, len: 10 })"), "gone")
    }

    func testLinksAndFrames() throws {
        launch(); try ready(); let born = try js("return T.start") as? Double
        // 앱이 화면을 떠났는지, 다 돌아왔는지는 앱의 화면에 묻는다. 시험 도구가 아는 것은 느린 맥에서 늦을 때가 있어, 떠나는 중인 앱에 다음 일을 시키게 된다
        func seen(_ want: String) throws -> Bool { for _ in 0 ..< 30 { if try js("return document.visibilityState") as? String == want { return true }; rest(0.5) }; return false }
        func away(_ name: String) throws { XCTAssertTrue(try seen("hidden"), name); XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 15), name) }
        func same() throws { app.activate(); XCTAssertTrue(try seen("visible")); rest(1); XCTAssertEqual(try js("return T.start") as? Double, born, "앱 화면은 그대로여야 한다") }
        for name in ["바깥 링크", "새 창"] { app.webViews.links[name].tap(); try away(name); try same() }
        try js("setTimeout(function () { location.href = 'https://example.com/moved'; }, 50); return 1"); try away("주소를 바꿈"); try same()
        try js("await N.call('open', { url: 'https://example.com/open' }); return 1"); try away("open"); try same()
        XCTAssertEqual(err("return N.call('open', { url: 'javascript:1' })"), "err")
        // 폰에 없는 앱의 주소(시뮬레이터에는 카카오톡이 없다)는 열 수 없다고 말해 준다
        try js("setTimeout(function () { location.href = 'kakaotalk://test'; }, 50); return 1")
        XCTAssertTrue(app.alerts.staticTexts["이 링크를 열 수 있는 앱이 폰에 없습니다."].waitForExistence(timeout: 10)); app.alerts.buttons["확인"].tap(); rest(1); try same()
        app.webViews.links["전화"].tap(); rest(2); try same()
        // 화면 안의 틀(iframe)에는 다리가 없고, 틀에서 직접 보내도 받지 않는다
        let f = try js("""
        var i = document.createElement('iframe'); i.src = '/t/frame.html'; document.body.appendChild(i);
        return await new Promise(function (ok) { window.addEventListener('message', function (e) { ok(e.data); }); setTimeout(function () { ok('no answer'); }, 6000); })
        """) as? [String: Any] ?? [:]
        say("틀 안 \(f)".replacingOccurrences(of: "\n", with: "")); XCTAssertEqual(f["bridge"] as? Bool, false); XCTAssertEqual(f["answered"] as? Bool, false)
        // 확대 막기
        say("보기 설정 \(try js("return [document.querySelector('meta[name=viewport]').content, visualViewport.scale, innerWidth, innerHeight, getComputedStyle(document.body).paddingTop]"))".replacingOccurrences(of: "\n", with: ""))
        app.webViews.textFields.element(boundBy: 0).tap(); rest(1.5); shot("keyboard"); XCTAssertEqual((try js("return visualViewport.scale") as? NSNumber)?.doubleValue, 1)
        try js("document.activeElement.blur(); return 1"); rest(1); XCTAssertEqual((try js("return [scrollX, visualViewport.offsetTop]") as? [NSNumber])?.map { $0.doubleValue }, [0, 0])
        XCUIDevice.shared.orientation = .landscapeLeft; rest(2); shot("landscape"); XCUIDevice.shared.orientation = .portrait; rest(1)
    }

    func testDialogsAndFiles() throws {
        launch(); try ready()
        app.webViews.buttons["묻기"].tap()
        XCTAssertTrue(app.alerts.staticTexts["지울까요?"].waitForExistence(timeout: 5)); shot("confirm"); app.alerts.buttons["확인"].tap()
        XCTAssertTrue(app.alerts.textFields.firstMatch.waitForExistence(timeout: 5)); app.alerts.buttons["확인"].tap()
        XCTAssertTrue(app.alerts.staticTexts["답을 받았습니다"].waitForExistence(timeout: 5)); app.alerts.buttons["확인"].tap()
        let a = try js("return T.ans") as? [Any] ?? []; XCTAssertEqual(a.first as? Bool, true); XCTAssertEqual(a.last as? String, "회원A")
        func sheet(_ n: String) { XCTAssertTrue(app.otherElements["ActivityListView"].waitForExistence(timeout: 10), n); rest(1); shot(n) }
        func close() {
            let b = app.buttons.matching(NSPredicate(format: "identifier == 'header.closeButton' OR label IN {'닫기', 'Close'}")).firstMatch
            if b.waitForExistence(timeout: 2) { say("닫기 단추"); b.tap() } else { app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25)).tap() }; rest(1.5)
            XCTAssertFalse(app.otherElements["ActivityListView"].exists, "창이 닫혀야 한다")
        }
        app.webViews.buttons["파일 받기"].tap(); sheet("download"); close()
        try js("T.saved = ''; N.call('save', { name: '시험 기록.csv', type: 'text/csv', b64: btoa('a,b') }).then(function () { T.saved = 'ok'; }, function (e) { T.saved = e.code; }); return 1"); sheet("save"); close()
        XCTAssertEqual(try js("return T.until(function () { return T.saved; }, 5000)") as? String, "cancel")
        // 큰 파일은 웹이 나누어 넘긴다. 창은 끝 토막에서 한 번만 뜨고, 모인 파일은 넘긴 것과 똑같아야 한다
        let big = "시험 묶음.json"; try js("T.saved = ''; T.save('\(big)', 'application/json', T.fill(2000000, 5)).then(function () { T.saved = 'ok'; }, function (e) { T.saved = e.code; }); return 1"); sheet("save-big")
        let made = mac("out", ["n": big]), sum = (try js("return T.sum(T.fill(2000000, 5))") as? NSNumber)?.int64Value ?? 0
        say("나누어 넘긴 파일 \(made)"); XCTAssertEqual(made, "\(big) 2000000 \(sum)"); XCTAssertEqual(try js("return T.sizes") as? [Int], [786_432, 1_572_864]); close()
        XCTAssertEqual(try js("return T.until(function () { return T.saved; }, 5000)") as? String, "cancel")
        XCTAssertEqual(err("return N.call('save', { name: 'a', type: 'text/csv', off: 5, b64: 'AAAA', end: true })"), "err")
        try js("T.saved = ''; N.call('share', { title: '리포트', text: '운동 리포트', url: 'https://pt.nationalgym.kr/r' }).then(function () { T.saved = 'ok'; }, function (e) { T.saved = e.code; }); return 1"); sheet("share"); close()
        XCTAssertEqual(try js("return T.until(function () { return T.saved; }, 5000)") as? String, "cancel")
        try js("await N.call('awake', { on: true }); await N.call('awake', { on: false }); return 1")
        // 파일 고르기(백업 가져오기): 폰의 "파일" 앱에 둔 파일을 골라 화면이 그 내용을 읽는다
        say("파일을 둠 " + (json("/do?w=place&f=" + "시험 백업.json".addingPercentEncoding(withAllowedCharacters: .alphanumerics)!, "{\"test\":\"회원A\"}")["r"] as? String ?? ""))
        app.webViews.firstMatch.swipeUp(); let pick = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS '파일' AND NOT label CONTAINS '받기'")).firstMatch
        XCTAssertTrue(pick.waitForExistence(timeout: 5)); pick.tap()
        func find(_ f: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: f)).firstMatch }
        let look = find("label == '둘러보기' AND elementType == \(XCUIElement.ElementType.button.rawValue)")
        XCTAssertTrue(look.waitForExistence(timeout: 30), "파일 고르기 창"); rest(1); shot("file-pick"); look.tap(); rest(2)
        let file = find("label BEGINSWITH '시험 백업'"), phone = find("label BEGINSWITH '나의 iPhone'")
        if !file.waitForExistence(timeout: 5), phone.exists { phone.tap() }
        if file.waitForExistence(timeout: 10) { shot("file-list"); file.tap() } else { shot("file-list"); say("파일을 찾지 못함 " + app.debugDescription.suffix(5000)) }
        let got = try js("return T.until(function () { return T.picked; }, 10000)") as? [Any] ?? []
        say("고른 파일 \(got)"); XCTAssertEqual(got.last as? String, "{\"test\":\"회원A\"}")
    }

    /// "파일에 저장"을 골랐다가 취소하면 창은 그대로 남는다. 그 창에서 다시 저장할 수 있어야 하고, 웹 화면은 창이 정말 끝난 뒤에 한 번만 답을 들어야 한다
    func testSaveAfterCancel() throws {
        launch(); try ready()
        let list = app.otherElements["ActivityListView"], pick = app.descendants(matching: .any).matching(NSPredicate(format: "label IN {'파일에 저장', 'Save to Files'}")).firstMatch
        try js("T.saved = ''; N.call('save', { name: '다시 저장.csv', type: 'text/csv', b64: btoa('a,b') }).then(function (x) { T.saved = 'ok ' + x.size; }, function (e) { T.saved = e.code; }); return 1")
        XCTAssertTrue(list.waitForExistence(timeout: 15)); rest(1)
        if !pick.waitForExistence(timeout: 5) || !pick.isHittable { app.swipeUp(); rest(1) }
        XCTAssertTrue(pick.exists, "파일에 저장 " + app.debugDescription.suffix(3000)); pick.tap()
        // 폴더 안이 열리면 취소 단추가 없다. 그때는 위로 나온 뒤에 취소한다
        let no = app.buttons.matching(NSPredicate(format: "label IN {'취소', 'Cancel', '닫기', 'Close'} AND identifier != 'header.closeButton'")).firstMatch, go = app.buttons.matching(NSPredicate(format: "label IN {'저장', 'Save'}")).firstMatch
        XCTAssertTrue(go.waitForExistence(timeout: 30), "저장할 곳을 고르는 화면 " + app.debugDescription.suffix(3000)); rest(1); shot("save-where")
        for _ in 0..<3 where !no.exists { app.coordinate(withNormalizedOffset: CGVector(dx: 0.094, dy: 0.126)).tap(); rest(2) }
        shot("save-up"); if !no.exists { say("단추 " + app.buttons.allElementsBoundByIndex.prefix(40).map { "\($0.label)|\($0.identifier)" }.joined(separator: ", ")) }
        no.tap()
        rest(3); shot("save-cancelled"); XCTAssertFalse(go.exists, "저장할 곳을 고르는 화면이 닫혀야 한다")
        let still = list.exists; say("취소한 뒤 창이 남아 있음 \(still) · 답 '\(try js("return T.saved") ?? "")'")
        guard still else { XCTAssertEqual(try js("return T.until(function () { return T.saved; }, 5000)") as? String, "cancel", "창이 닫혔으면 답해야 한다"); return }
        XCTAssertEqual(try js("return T.saved") as? String, "", "창이 남아 있는데 답했다")
        rest(65); XCTAssertTrue(pick.waitForExistence(timeout: 5)); pick.tap(); XCTAssertTrue(go.waitForExistence(timeout: 30)); rest(1)
        go.tap(); rest(2); shot("save-again")
        XCTAssertEqual(try js("return T.until(function () { return T.saved; }, 15000)") as? String, "ok 3", "다시 저장한 것을 알려야 한다")
    }

    /// 녹음하는 동안 화면이 영상·소리·마이크·카메라를 써도 녹음은 끊기지 않는다
    func testPageMediaWhileRecording() throws {
        launch(["-ngSynth", "1"]); try ready(); try record("w1"); rest(2); let a = disk("w1")
        func check(_ what: String, _ code: String) throws {
            let x = disk("w1"), r = try js(code, wait: 40); rest(1)
            let s = try state(), y = disk("w1")
            say("[녹음 중 \(what)] 결과 \(r) · cut='\(s["cut"] ?? "")' 표시 \((s["marks"] as? [Any])?.count ?? 0)개".replacingOccurrences(of: "\n", with: ""))
            log(what)
            pace(what, x, y); XCTAssertEqual(s["cut"] as? String, "", what)
        }
        try check("소리 있는 영상", "var v = document.getElementById('v'); v.src = '/t/tone.wav'; v.loop = true; await v.play(); await T.wait(6000); var t = v.currentTime; v.pause(); return [v.muted, +t.toFixed(1)]")
        try check("화면의 마이크", "var s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); await T.wait(5000); var t = s.getAudioTracks()[0], o = [t.label, t.readyState, t.muted]; t.stop(); return o")
        try check("화면의 마이크(소리 다듬기 켬)", "var s = await navigator.mediaDevices.getUserMedia({ audio: true }); await T.wait(4000); var t = s.getAudioTracks()[0], o = [t.readyState, t.muted]; t.stop(); return o")
        try check("카메라", "try { var s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } }); await T.wait(4000); var t = s.getVideoTracks()[0], o = [t.label, t.readyState]; t.stop(); return o } catch (e) { return e.name }")
        try check("소리 내기(AudioContext)", "var c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); g.gain.value = 0.05; o.connect(g); g.connect(c.destination); await c.resume(); o.start(); await T.wait(3000); o.stop(); var s = c.state; await c.close(); return s")
        pace("모두 합쳐", a, disk("w1"), slack: 1.2)
        // 웹 화면이 통째로 꺼져도(기억이 모자랄 때) 녹음은 이어지고, 화면은 저절로 다시 뜬다
        let born = try js("return T.start") as? Double, x = disk("w1"); signal("killweb"); rest(4)
        try ready(); let s = try state(); XCTAssertNotEqual(try js("return T.start") as? Double, born); XCTAssertEqual(s["on"] as? Bool, true); XCTAssertEqual(s["rid"] as? String, "w1")
        pace("웹 화면이 꺼졌다 뜨는 동안", x, disk("w1"))
        // 화면 밖에서 꺼지면 앱을 다시 열 때 뜬다
        let next = try js("return T.start") as? Double, y = disk("w1"); home(); rest(2); signal("killweb"); rest(6); front(); try ready()
        XCTAssertNotEqual(try js("return T.start") as? Double, next); XCTAssertEqual(try state()["on"] as? Bool, true)
        pace("화면 밖에서 웹 화면이 꺼짐", y, disk("w1")); try js("return N.call('stop', { rid: 'w1' })")
        // 녹음하지 않을 때의 화면 마이크(시험 녹음)도 된다
        say("녹음을 끈 뒤 화면의 마이크 \(try js("var s = await navigator.mediaDevices.getUserMedia({ audio: true }); await T.wait(1500); var t = s.getAudioTracks()[0], o = [t.readyState, t.muted]; t.stop(); return o"))".replacingOccurrences(of: "\n", with: ""))
    }

    func testOfflineScreen() throws {
        app.launchArguments = ["-ngURL", "http://localhost:8099/t/page.html"]; app.launch()
        XCTAssertTrue(app.staticTexts["인터넷 연결을 확인하세요"].waitForExistence(timeout: 20)); shot("offline")
        app.buttons["다시 시도"].tap(); rest(2); XCTAssertTrue(app.staticTexts["인터넷 연결을 확인하세요"].exists)
        mac("listen", ["p": "8099"]); app.buttons["다시 시도"].tap()
        XCTAssertTrue(app.webViews.staticTexts["PT 앱 시험 화면"].waitForExistence(timeout: 15)); XCTAssertFalse(app.staticTexts["인터넷 연결을 확인하세요"].exists)
        // 한 번이라도 열어 본 뒤에는 인터넷이 없어도 서비스 워커가 저장해 둔 화면으로 열린다
        XCTAssertEqual(try js("await navigator.serviceWorker.register('/t/sw.js'); var g = await navigator.serviceWorker.ready; await T.wait(800); return g.active.state") as? String, "activated")
        rest(2); app.terminate(); mac("unlisten", ["p": "8099"]); app.launch()
        let kept = app.webViews.staticTexts["PT 앱 시험 화면"].waitForExistence(timeout: 20); say("인터넷 없이 다시 켬: 저장해 둔 화면이 \(kept ? "뜸" : "안 뜸")"); shot("offline-kept")
        XCTAssertTrue(kept); XCTAssertFalse(app.staticTexts["인터넷 연결을 확인하세요"].exists)
        // 서버가 오류로 답하면(여기서는 404) 그 글 대신 안내가 보인다
        launch(page: "/t/none.html"); XCTAssertTrue(app.staticTexts["화면을 열지 못했습니다"].waitForExistence(timeout: 20)); shot("server-error")
        app.buttons["다시 시도"].tap(); rest(2); XCTAssertTrue(app.staticTexts["화면을 열지 못했습니다"].exists); XCTAssertTrue(app.buttons["다시 시도"].isEnabled)
    }

    /// 실제 주소를 열어 본다. 화면 그림은 남기지 않고, 되는지 안 되는지만 적는다.
    func testLiveAddress() throws {
        app.launchArguments = []; app.launch(); rest(12); signal("live"); rest(3)
        let r = probe().last { $0.contains("실제 주소") } ?? ""; say(r)
        XCTAssertTrue(r.contains("bridge=true")); XCTAssertTrue(r.contains("ua=true")); XCTAssertTrue(r.contains("sw=true"))
        app.terminate(); app.launch(); rest(6); signal("live"); rest(2)
        let z = probe().last { $0.contains("실제 주소") } ?? ""; say("다시 켠 뒤 " + z); XCTAssertTrue(z.contains("controlled=true"))
    }

    /// 녹음하는 동안은 웹 화면도 깨워 두는가(Bridge.stay). 깨워 두지 않을 때와 견준다.
    /// 시뮬레이터는 프로세스를 실제로 재우지 않으므로, 시스템이 재우기로 정했는지를 시스템의 기록에서 본다.
    func testPageAwake() throws {
        var off = [Double]()
        for sleep in ["1", "0"] {
            try open(["-ngSynth", "1", "-ngSleep", sleep]); try record("s" + sleep); rest(3); home(); rest(5); let t = macNow; rest(40)
            off.append(webSlept(since: t)); say(String(format: "[웹 화면을 깨워 %@] 화면 밖 40초 가운데 시스템이 재우기로 한 시간 %.1f초", sleep == "1" ? "두지 않음" : "둠", off.last!))
            sleepy("깨워 두기 " + sleep, since: t); front(); try js("return N.call('stop', { rid: 's\(sleep)' })")
        }
        XCTAssertGreaterThan(off[0], 15); XCTAssertTrue((0 ..< 3).contains(off[1]))
    }

    /// 견주기: 녹음하지 않을 때 앱은 화면 밖에서 어떻게 되는가. 재기만 한다. 시뮬레이터는 녹음하지 않는 앱도 실제로는 재우지 않으므로
    /// "녹음 덕분에 잠들지 않는다"는 것은 앱의 박동이 아니라 시스템의 기록에서 본다(재우기로 정한 때가 남는다).
    func testWithoutRecording() throws {
        try open(["-ngBeat", "1"]); let t0 = macNow; rest(3); home(); rest(100); front(); rest(2)
        let b = probe().filter { $0.contains("박동") }.compactMap { Double($0.split(separator: " ")[0]) }.filter { $0 >= t0 }
        let gaps = zip(b, b.dropFirst()).map { ($1 - $0) / 1000 }.filter { $0 > 2.5 }
        say("녹음하지 않고 100초 동안 화면 밖: 앱의 1초 박동이 멎은 시간 \(gaps.map { String(format: "%.1f초", $0) }), 화면 소식 " + String(decoding: http("/ticks?since=\(Int(t0))"), as: UTF8.self))
        sleepy("녹음하지 않을 때", since: t0)
    }
}
