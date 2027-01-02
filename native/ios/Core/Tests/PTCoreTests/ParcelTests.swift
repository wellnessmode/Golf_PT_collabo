import XCTest
@testable import PTCore

/// 나누어 넘기는 파일(save)
final class ParcelTests: XCTestCase {
    var dir: URL!, free = 1 << 40
    override func setUpWithError() throws { dir = FileManager.default.temporaryDirectory.appendingPathComponent("ngpt-" + UUID().uuidString) }
    override func tearDownWithError() throws { try? FileManager.default.removeItem(at: dir) }

    func parcel() -> Parcel {
        Parcel(spare: 1000, room: { self.free }) { n in
            let d = self.dir.appendingPathComponent(UUID().uuidString); try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d.appendingPathComponent(n)
        }
    }
    var left: Int { ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).count }
    func bytes(_ n: Int, _ seed: Int = 0) -> Data { Data((0..<n).map { UInt8(truncatingIfNeeded: ($0 &* 31) ^ ($0 >> 7) ^ seed) }) }
    func fails(_ f: @autoclosure () throws -> Any, _ e: Parcel.Fail, line: UInt = #line) { XCTAssertThrowsError(try f(), line: line) { XCTAssertEqual($0 as? Parcel.Fail, e, line: line) } }

    func testPieces() throws {
        let p = parcel(), a = bytes(5000)
        var r = try p.add("백업.json", off: 0, a[0..<2000], end: false); XCTAssertEqual(r.size, 2000); XCTAssertNil(r.file)
        r = try p.add("백업.json", off: 2000, a[2000..<4000], end: false); XCTAssertEqual(r.size, 4000)
        r = try p.add("백업.json", off: 4000, a[4000..<5000], end: true); XCTAssertEqual(r.size, 5000)
        XCTAssertEqual(try Data(contentsOf: XCTUnwrap(r.file)), a); XCTAssertEqual(r.file?.lastPathComponent, "백업.json")
        // 다음 파일은 앞의 것을 건드리지 않는다. 작은 파일은 한 번에 끝난다.
        let s = try p.add("표.csv", off: 0, bytes(3), end: true); XCTAssertEqual(try Data(contentsOf: XCTUnwrap(s.file)), bytes(3)); XCTAssertEqual(try Data(contentsOf: XCTUnwrap(r.file)), a); XCTAssertEqual(left, 2)
        // 크기가 딱 나누어떨어져 빈 토막으로 끝나도 된다
        _ = try p.add("c", off: 0, bytes(10), end: false); let c = try p.add("c", off: 10, Data(), end: true); XCTAssertEqual(try Data(contentsOf: XCTUnwrap(c.file)), bytes(10))
    }

    func testRefusals() throws {
        let p = parcel()
        fails(try p.add("a", off: 5, bytes(5), end: true), .bad); fails(try p.add("a", off: -1, bytes(5), end: true), .bad); fails(try p.add("a", off: 0, Data(), end: true), .bad)
        // 자리가 어긋나면 모으던 것을 버린다. 그 뒤로는 처음부터만 된다.
        _ = try p.add("a", off: 0, bytes(50), end: false); XCTAssertEqual(left, 1); fails(try p.add("a", off: 40, bytes(5), end: true), .bad); XCTAssertEqual(left, 0); fails(try p.add("a", off: 50, bytes(5), end: true), .bad)
        // 새로 시작하면 쓰다 만 것은 지운다
        _ = try p.add("a", off: 0, bytes(50), end: false); _ = try p.add("b", off: 0, bytes(60, 1), end: false); XCTAssertEqual(left, 1)
        let r = try p.add("b", off: 60, bytes(5, 2), end: true); XCTAssertEqual(try Data(contentsOf: XCTUnwrap(r.file)), bytes(60, 1) + bytes(5, 2))
        // 앞 화면이 보낸 토막이 늦게 와도 새 화면이 모으는 것은 그대로다
        _ = try p.add("a", off: 0, bytes(50), end: false, page: 1); _ = try p.add("a", off: 0, bytes(70, 3), end: false, page: 2)
        fails(try p.add("a", off: 50, bytes(5), end: true, page: 1), .bad)
        XCTAssertEqual(try p.add("a", off: 70, bytes(5), end: true, page: 2).size, 75)
        // 공간이 모자라면 모으던 것을 버리고 알린다. 녹음할 자리(1000)는 남긴다.
        let n = left; _ = try p.add("a", off: 0, bytes(500), end: false); free = 1499; fails(try p.add("a", off: 500, bytes(500), end: true), .full); XCTAssertEqual(left, n)
        free = 1500; XCTAssertEqual(try p.add("a", off: 0, bytes(500), end: true).size, 500)
        // 쓸 수 없는 자리
        try FileManager.default.removeItem(at: dir); try Data().write(to: dir); fails(try p.add("a", off: 0, bytes(5), end: true), .io)
    }
}
