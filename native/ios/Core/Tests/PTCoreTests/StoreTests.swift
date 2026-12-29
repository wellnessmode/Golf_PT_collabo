import XCTest
@testable import PTCore

final class StoreTests: XCTestCase {
    var dir: URL!
    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("ngpt-" + UUID().uuidString)
    }
    override func tearDownWithError() throws { try? FileManager.default.removeItem(at: dir) }

    /// 자리마다 값이 다른 소리(어디가 빠지거나 밀리면 바로 드러난다)
    func wave(_ from: Int, _ n: Int) -> [Int16] { (from..<from + n).map { Int16(truncatingIfNeeded: ($0 &* 7919) ^ ($0 >> 5)) } }
    func ints(_ d: Data) -> [Int16] { d.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) } }
    func add(_ s: RecStore, _ rid: String, _ from: Int, _ n: Int) throws { try wave(from, n).withUnsafeBufferPointer { try s.append(rid, $0) } }

    /// 폰을 켠 뒤 처음 잠금을 풀기 전에 시스템이 앱을 깨우면 기록(log)을 읽지 못한다. 그 뒤에 읽게 되면 시각이 제대로 돌아와야 한다
    func testLogUnreadableAtFirst() throws {
        let s = try RecStore(root: dir, piece: 16000), log = dir.path + "/a/log", f = FileManager.default
        _ = try s.begin("a"); try s.mark("a", t: 1_000_000, k: "start"); try add(s, "a", 0, 32000); try s.mark("a", t: 1_200_000, k: "back"); try add(s, "a", 32000, 32000); s.finish("a"); _ = try s.free("a", off: 16000)
        let want = try XCTUnwrap(s.info("a")); try f.moveItem(atPath: log, toPath: log + "x"); try f.createDirectory(atPath: log, withIntermediateDirectories: false)
        try Data([1]).write(to: URL(fileURLWithPath: log + "/x"))
        let t = try RecStore(root: dir, piece: 16000); XCTAssertNotNil(t.info("a"))
        try f.removeItem(atPath: log); try f.moveItem(atPath: log + "x", toPath: log)
        XCTAssertEqual(t.info("a")?.marks, want.marks); XCTAssertEqual(t.info("a")?.kept, want.kept); XCTAssertEqual(t.list().first?.marks, want.marks)
    }

    func testRoundTripAcrossPieces() throws {
        let s = try RecStore(root: dir, piece: 1000)
        XCTAssertEqual(try s.begin("a1"), 0)
        try s.mark("a1", t: 1_000_000, k: "start")
        var o = 0
        for n in [1, 999, 1, 2500, 37, 4000, 13] { try add(s, "a1", o, n); o += n }
        let i = try XCTUnwrap(s.info("a1"))
        XCTAssertEqual(i.total, o); XCTAssertEqual(i.kept, 0)
        XCTAssertEqual(ints(try s.read("a1", off: 0, len: o)), wave(0, o))
        XCTAssertEqual(ints(try s.read("a1", off: 990, len: 30)), wave(990, 30))        // 두 파일에 걸침
        XCTAssertEqual(ints(try s.read("a1", off: o - 5, len: 100)), wave(o - 5, 5))    // 뒤가 모자라면 있는 만큼
        XCTAssertEqual(try s.read("a1", off: o + 10, len: 5).count, 0)
        XCTAssertEqual(i.t0, 1_000_000); XCTAssertEqual(i.t1, 1_000_000 + Double(o) / 16, accuracy: 0.01)
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: dir.path + "/a1").filter { $0.hasSuffix(".pcm") }.count, 8)
    }

    /// 언제 꺼져도: 마지막 소리 파일과 기록이 어느 바이트에서 잘려 있어도 그때까지의 소리가 맞고, 이어 녹음해도 자리가 맞다
    func testKillAtAnyByte() throws {
        let s = try RecStore(root: dir.appendingPathComponent("live"), piece: 40)
        try s.begin("k"); try s.mark("k", t: 5_000, k: "start")
        try add(s, "k", 0, 100)
        try s.free("k", off: 41)
        try s.mark("k", t: 90_000, k: "back")
        try add(s, "k", 100, 13)
        let src = dir.path + "/live/k", fm = FileManager.default
        let log = try XCTUnwrap(fm.contents(atPath: src + "/log")), last = RecStore.name(80)
        let pcm = try XCTUnwrap(fm.contents(atPath: src + "/" + last))
        XCTAssertEqual(pcm.count, 66)
        var tried = 0
        func check(_ logLen: Int, _ pcmLen: Int) throws {
            let root = dir.appendingPathComponent("t\(tried)"); tried += 1
            defer { try? fm.removeItem(at: root) }
            try fm.createDirectory(at: root, withIntermediateDirectories: true)
            try fm.copyItem(atPath: src, toPath: root.path + "/k")
            try log.prefix(logLen).write(to: root.appendingPathComponent("k/log"))
            try pcm.prefix(pcmLen).write(to: root.appendingPathComponent("k/" + last))
            let r = try RecStore(root: root, piece: 40), i = try XCTUnwrap(r.list().first)
            let total = 80 + pcmLen / 2
            XCTAssertEqual(i.total, total); XCTAssertTrue(i.kept == 0 || i.kept == 41)
            XCTAssertFalse(i.marks.isEmpty)
            let from = max(i.kept, 40)                              // 0..<40 조각은 free 가 지웠다
            XCTAssertEqual(ints(try r.read("k", off: from, len: 1000)), wave(from, total - from))
            // 이어 녹음
            XCTAssertEqual(try r.begin("k"), total)
            try r.mark("k", t: 200_000, k: "start"); try add(r, "k", total, 95); r.finish("k")
            let again = try RecStore(root: root, piece: 40), j = try XCTUnwrap(again.info("k"))
            XCTAssertEqual(j.total, total + 95); XCTAssertEqual(j.marks.last, Mark(o: total, t: 200_000, k: "start"))
            XCTAssertEqual(ints(try again.read("k", off: from, len: 1000)), wave(from, total + 95 - from))
        }
        for n in 0...log.count { try check(n, pcm.count) }
        for n in 0...pcm.count { try check(log.count, n) }
        print("NG kill-at-any-byte: \(tried) cuts checked")
    }

    /// 저장 공간이 모자라 반만 적혔을 때: 그때까지 적은 것은 맞고, 자리가 생기면 뒤에 바로 이어진다(파일 하나의 크기를 막아 흉내 낸다)
    func testHalfWritten() throws {
        #if canImport(Darwin)
        let size = RLIMIT_FSIZE
        #else
        let size = __rlimit_resource_t(RLIMIT_FSIZE.rawValue)
        #endif
        func most(_ n: rlim_t) { var l = rlimit(); getrlimit(size, &l); l.rlim_cur = min(n, l.rlim_max); XCTAssertEqual(setrlimit(size, &l), 0) }
        signal(SIGXFSZ, SIG_IGN); defer { most(.max) }
        let s = try RecStore(root: dir, piece: 1000)
        try s.begin("f"); try s.mark("f", t: 1_000, k: "start"); try add(s, "f", 0, 300)
        most(701); let a = Result { try add(s, "f", 300, 100) }; most(45); let b = Result { try s.mark("f", t: 2_000, k: "back") }; most(.max)
        XCTAssertThrowsError(try a.get()); XCTAssertThrowsError(try b.get())
        XCTAssertEqual(s.info("f")?.total, 300); XCTAssertEqual(ints(try s.read("f", off: 0, len: 999)), wave(0, 300))
        try s.mark("f", t: 3_000, k: "back"); try add(s, "f", 300, 50)
        for x in [s, try RecStore(root: dir, piece: 1000)] {                       // 앱을 다시 켠 뒤에도 같다
            let i = try XCTUnwrap(x.info("f")); XCTAssertEqual(i.total, 350); XCTAssertEqual(ints(try x.read("f", off: 0, len: 999)), wave(0, 350))
            XCTAssertEqual(i.marks, [Mark(o: 0, t: 1_000, k: "start"), Mark(o: 300, t: 3_000, k: "back")])
        }
    }

    func testFree() throws {
        let s = try RecStore(root: dir, piece: 100)
        try s.begin("f"); try s.mark("f", t: 1000, k: "start"); try add(s, "f", 0, 350)
        func files() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: dir.path + "/f")) ?? []).filter { $0.hasSuffix(".pcm") }.sorted() }
        XCTAssertEqual(files().count, 4)
        XCTAssertEqual(try s.free("f", off: 150), 150); XCTAssertEqual(files().count, 3)
        XCTAssertThrowsError(try s.read("f", off: 149, len: 1)) { XCTAssertEqual($0 as? RecStore.Fail, .gone) }
        XCTAssertEqual(ints(try s.read("f", off: 150, len: 3)), wave(150, 3))
        XCTAssertEqual(try s.free("f", off: 20), 150)               // 뒤로 가지 않는다
        XCTAssertEqual(try s.free("f", off: 9999), 350)             // 있는 만큼만
        XCTAssertEqual(files(), [RecStore.name(300)])               // 쓰는 중인 파일은 남긴다
        try add(s, "f", 350, 60)
        XCTAssertEqual(ints(try s.read("f", off: 350, len: 60)), wave(350, 60))
        s.finish("f")
        XCTAssertEqual(files(), [RecStore.name(300), RecStore.name(400)])
        XCTAssertEqual(try s.free("f", off: 410), 410); XCTAssertEqual(files(), [])
        let i = try XCTUnwrap(try RecStore(root: dir, piece: 100).info("f"))
        XCTAssertEqual(i.total, 410); XCTAssertEqual(i.kept, 410)   // 다 지운 뒤에도 자리는 이어진다
        let t = try RecStore(root: dir, piece: 100)
        XCTAssertEqual(try t.begin("f"), 410); try add(t, "f", 410, 5)
        XCTAssertEqual(ints(try t.read("f", off: 410, len: 50)), wave(410, 5))
    }

    func testListDropPurgeAndNames() throws {
        let day = 86_400_000.0, now = 1_800_000_000_000.0
        let s = try RecStore(root: dir, piece: 100)
        for (k, back) in [("old", 4 * day), ("edge", 3 * day - 60_000), ("new", 1000.0)] {
            try s.begin(k); try s.mark(k, t: now - back, k: "start"); try add(s, k, 0, 160); s.finish(k)
        }
        XCTAssertEqual(s.list().map { $0.rid }, ["old", "edge", "new"])
        XCTAssertEqual(s.purge(before: now - 3 * day), 1)
        XCTAssertEqual(try RecStore(root: dir).list().map { $0.rid }, ["edge", "new"])
        s.drop("edge"); s.drop("nothing")
        XCTAssertEqual(s.list().map { $0.rid }, ["new"])
        XCTAssertThrowsError(try s.read("edge", off: 0, len: 1)) { XCTAssertEqual($0 as? RecStore.Fail, .gone) }
        XCTAssertThrowsError(try s.free("edge", off: 0)) { XCTAssertEqual($0 as? RecStore.Fail, .gone) }
        for bad in ["", "../x", "a b", "가", String(repeating: "a", count: 65), ".", "a/b", "a\0b"] {
            XCTAssertFalse(RecStore.valid(bad)); XCTAssertThrowsError(try s.begin(bad)) { XCTAssertEqual($0 as? RecStore.Fail, .bad) }
        }
        XCTAssertTrue(RecStore.valid(String(repeating: "Z", count: 64))); XCTAssertTrue(RecStore.valid("s_1-Ab"))
        // 소리가 하나도 없는 녹음은 남기지 않는다
        try s.begin("empty"); s.finish("empty"); XCTAssertNil(s.info("empty"))
        try s.begin("empty2"); try s.mark("empty2", t: 5, k: "start")
        XCTAssertNil(try RecStore(root: dir).info("empty2"))
    }

    func testMarks() throws {
        let s = try RecStore(root: dir)
        try s.begin("m"); try s.mark("m", t: 1000.4, k: "start"); try add(s, "m", 0, 1600)
        try s.mark("m", t: 60_000, k: "back"); try s.mark("m", t: 61_000, k: "back")          // 이어지자마자 또 끊김
        try add(s, "m", 1600, 1600); try s.mark("m", t: 61_100, k: "sync")
        let i = try XCTUnwrap(s.info("m"))
        XCTAssertEqual(i.marks, [Mark(o: 0, t: 1000, k: "start"), Mark(o: 1600, t: 61_000, k: "back"), Mark(o: 3200, t: 61_100, k: "sync")])
        XCTAssertEqual(i.time(of: 800), 1050); XCTAssertEqual(i.time(of: 1600), 61_000); XCTAssertEqual(i.time(of: 2400), 61_050)
        XCTAssertEqual(try RecStore(root: dir).info("m")?.marks, i.marks)
        XCTAssertEqual(i.marks[1].json["k"] as? String, "back"); XCTAssertEqual(i.marks[1].json["o"] as? Int, 1600)
    }

    /// 읽고 지우는 일과 쓰는 일이 겹쳐도 어긋나지 않는다
    func testReadWhileWriting() throws {
        let s = try RecStore(root: dir, piece: 500)
        try s.begin("w"); try s.mark("w", t: 0, k: "start")
        let done = expectation(description: "쓰기"), q = DispatchQueue(label: "w")
        q.async { for i in 0..<400 { try? self.add(s, "w", i * 73, 73) }; done.fulfill() }
        var off = 0, bad = 0, tries = 0
        while off < 400 * 73, tries < 200_000 {
            tries += 1
            let d = ints(try s.read("w", off: off, len: 997))
            if d != wave(off, d.count) { bad += 1 }
            off += d.count
            if d.count > 0 { try s.free("w", off: off) }
        }
        wait(for: [done], timeout: 20)
        XCTAssertEqual(bad, 0); XCTAssertEqual(off, 400 * 73); XCTAssertEqual(s.info("w")?.kept, off)
    }
}
