import XCTest
@testable import PTCore

/// 웹 자료의 사본(keep · kept)
final class KeepTests: XCTestCase {
    var dir: URL!, free = Int.max
    override func setUpWithError() throws { dir = FileManager.default.temporaryDirectory.appendingPathComponent("ngpt-" + UUID().uuidString); free = 1 << 40 }
    override func tearDownWithError() throws { try? FileManager.default.removeItem(at: dir) }

    func keep() -> Keep { Keep(root: dir, spare: 1000) { self.free } }
    func bytes(_ n: Int, _ seed: Int = 0) -> Data { Data((0..<n).map { UInt8(truncatingIfNeeded: ($0 &* 31) ^ ($0 >> 7) ^ seed) }) }
    var files: [String] { ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).sorted() }
    /// 웹이 하는 것과 같은 차례로 나누어 둔다
    @discardableResult func store(_ k: Keep, _ name: String, _ d: Data, part: Int, page: Int = 0) throws -> Int {
        var o = 0, last = -1
        repeat { let n = min(part, d.count - o); last = try k.put(name, off: o, d.subdata(in: o..<o + n), end: o + n == d.count, page: page); o += n } while o < d.count
        return last
    }
    func load(_ k: Keep, _ name: String, part: Int = 700) throws -> Data {
        var d = Data(), p: Keep.Part
        repeat { p = try k.get(name, off: d.count, len: part); d.append(p.data) } while d.count < p.size
        return d
    }
    func fails(_ f: @autoclosure () throws -> Any, _ e: Keep.Fail, line: UInt = #line) { XCTAssertThrowsError(try f(), line: line) { XCTAssertEqual($0 as? Keep.Fail, e, line: line) } }

    func testKeepAndRead() throws {
        let k = keep(), a = bytes(5000), b = bytes(1234, 9)
        fails(try k.get("data", off: 0, len: 10), .gone)                                    // 폴더도 없을 때
        XCTAssertEqual(try store(k, "data", a, part: 700), 5000); XCTAssertEqual(try load(k, "data"), a); XCTAssertEqual(files, ["data"])
        XCTAssertEqual(try k.get("data", off: 0, len: 1).at, Date().timeIntervalSince1970 * 1000, accuracy: 5000)
        XCTAssertEqual(try k.get("data", off: 4990, len: 100).data, a.suffix(10)); XCTAssertEqual(try k.get("data", off: 6000, len: 100).data.count, 0)
        XCTAssertEqual(try store(k, "live", b, part: 5000), 1234); XCTAssertEqual(try load(k, "live"), b); XCTAssertEqual(try load(k, "data"), a)
        // 앱을 다시 켜도 그대로다. 새것을 다 쓰기 전에는 앞의 것이 보인다.
        let n = keep(), c = bytes(3000, 3)
        XCTAssertEqual(try n.put("data", off: 0, c.prefix(2000), end: false), 2000); XCTAssertEqual(try load(n, "data"), a)
        XCTAssertEqual(try n.put("data", off: 2000, c.suffix(1000), end: true), 3000); XCTAssertEqual(try load(n, "data"), c)
        // 0바이트로 끝내면 지운다. 없는 것을 지워도 된다.
        XCTAssertEqual(try n.put("live", off: 0, Data(), end: true), 0); fails(try n.get("live", off: 0, len: 10), .gone)
        XCTAssertEqual(try n.put("live", off: 0, Data(), end: true), 0); XCTAssertEqual(files, ["data"])
    }

    func testRefusals() throws {
        let k = keep(), a = bytes(2000); try store(k, "data", a, part: 2000)
        for n in ["", "../x", "a.b", "A", "한", "a/b", String(repeating: "a", count: 33)] { fails(try k.put(n, off: 0, a, end: true), .bad); fails(try k.get(n, off: 0, len: 1), .bad) }
        fails(try k.put("data", off: 5, a, end: true), .bad)                                // 앞부분이 없다
        XCTAssertEqual(try k.put("data", off: 0, a, end: false), 2000)
        fails(try k.put("data", off: 1999, a, end: true), .bad); fails(try k.put("data", off: 2001, a, end: true), .bad); fails(try k.put("data", off: -1, a, end: true), .bad)
        fails(try k.put("data", off: 0, Data(count: Keep.part + 1), end: true), .bad)
        fails(try k.get("data", off: -1, len: 1), .bad); XCTAssertEqual(try load(k, "data"), a)
        // 앞 화면이 보낸 토막이 늦게 와도 새 화면의 것에 섞이지 않는다
        XCTAssertEqual(try k.put("data", off: 0, a.prefix(500), end: false, page: 1), 500)
        XCTAssertEqual(try k.put("data", off: 0, bytes(600, 7), end: false, page: 2), 600)
        fails(try k.put("data", off: 500, a.suffix(1500), end: true, page: 1), .bad)
        XCTAssertEqual(try k.put("data", off: 600, bytes(10, 8), end: true, page: 2), 610); XCTAssertEqual(try load(k, "data"), bytes(600, 7) + bytes(10, 8)); XCTAssertEqual(files, ["data"])
        // 공간이 모자라면 쓰다 만 것을 버리고 앞의 사본을 남긴다. 녹음할 자리(1000)는 건드리지 않는다.
        XCTAssertEqual(try k.put("data", off: 0, a, end: false), 2000); free = 2999; fails(try k.put("data", off: 2000, a, end: true), .full)
        XCTAssertEqual(files, ["data"]); XCTAssertEqual(try load(k, "data").count, 610); free = 3000; XCTAssertEqual(try k.put("data", off: 0, a, end: true), 2000)
        // 모두 200MB 까지(빈 구멍이 있는 파일로 크기만 만든다)
        let big = open(dir.path + "/old", O_WRONLY | O_CREAT, 0o600); XCTAssertEqual(ftruncate(big, off_t(Keep.all - 2000)), 0); close(big); free = 1 << 40
        XCTAssertEqual(try k.put("data", off: 0, a, end: true), 2000); fails(try k.put("data", off: 0, bytes(2001), end: true), .bad); XCTAssertEqual(try load(k, "data"), a)
    }

    /// 쓰는 도중 언제 꺼져도 앞의 사본이 그대로 있고, 다시 처음부터 둘 수 있다
    func testKillAtAnyByte() throws {
        let a = bytes(90, 1), b = bytes(70, 2)
        for cut in 0...b.count {
            try? FileManager.default.removeItem(at: dir); let k = keep(); try store(k, "data", a, part: 40)
            _ = try k.put("data", off: 0, b.prefix(cut), end: false, page: 3)                // 여기까지 쓰고 꺼짐
            let n = keep(); XCTAssertEqual(try load(n, "data", part: 33), a); XCTAssertEqual(files, ["data", "data.3.new"])
            XCTAssertEqual(try store(n, "data", b, part: 30), 70); XCTAssertEqual(try load(n, "data"), b); XCTAssertEqual(files, ["data"])
        }
    }
}
