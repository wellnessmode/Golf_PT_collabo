import XCTest
@testable import PTCore

final class SoundTests: XCTestCase {
    func sine(_ hz: Double, _ n: Int, rate: Double = 48_000, amp: Double = 0.5) -> [Float] { (0..<n).map { Float(amp * sin(2 * .pi * hz * Double($0) / rate)) } }
    func rms(_ x: ArraySlice<Float>) -> Double { (x.reduce(0.0) { $0 + Double($1) * Double($1) } / Double(x.count)).squareRoot() }
    func gain(_ hz: Double) -> Double {
        let d = Down3(), x = sine(hz, 48_000)
        let y = x.withUnsafeBufferPointer { d.run($0.baseAddress!, x.count) }
        return 20 * log10(max(1e-9, rms(y[2000...]) / (0.5 / 2.0.squareRoot())))
    }

    func testDownPassAndStop() {
        for hz in [50.0, 300, 1000, 3400, 6000, 7000] { XCTAssertEqual(gain(hz), 0, accuracy: 0.1, "\(hz)") }
        for hz in [8300.0, 9000, 12_000, 15_000, 20_000] { XCTAssertLessThan(gain(hz), -75, "\(hz)") }
    }

    /// 조각을 어떻게 나눠 넣어도 결과가 같다(실수 계산의 끝자리만 다를 수 있다. 저장하는 값의 한 눈금은 0.00003)
    func testDownSplitsAreSeamless() {
        let x = sine(440, 30_011), whole = Down3(), parts = Down3()
        let a = x.withUnsafeBufferPointer { whole.run($0.baseAddress!, x.count) }
        var b = [Float](), i = 0, k = 1
        x.withUnsafeBufferPointer { p in
            while i < x.count { let n = min(k, x.count - i); b += parts.run(p.baseAddress! + i, n); i += n; k = k * 7 % 1021 + 1 }
        }
        XCTAssertEqual(a.count, 30_011 / 3); XCTAssertEqual(a.count, b.count)
        XCTAssertLessThan(zip(a, b).map { abs($0 - $1) }.max()!, 1e-6)
        XCTAssertLessThan(Down3.differ(x, (0..<192).map { Float(sin(Double($0))) }), 1e-4)
    }

    func mix(_ m: Mixer, _ l: [Float], _ r: [Float]) -> [Float] {
        var o = [Float](repeating: 0, count: l.count)
        l.withUnsafeBufferPointer { a in r.withUnsafeBufferPointer { b in o.withUnsafeMutableBufferPointer { m.run(a.baseAddress!, b.baseAddress!, l.count, $0.baseAddress!) } } }
        return o
    }
    func testMixer() {
        let one = [Float](repeating: 0.4, count: 4800), zero = [Float](repeating: 0, count: 4800), m = Mixer()
        XCTAssertEqual(mix(m, one, one).last!, 0.4, accuracy: 1e-6)                // 한 채널 마이크: 크기 그대로
        for _ in 0..<19 { XCTAssertEqual(mix(m, one, zero).last!, 0.2, accuracy: 1e-6) }
        for _ in 0..<3 { _ = mix(m, one, zero) }
        XCTAssertEqual(mix(m, one, zero).last!, 0.4, accuracy: 1e-6)               // 오른쪽이 2초 조용하면 왼쪽만
        let y = mix(m, one, one)
        XCTAssertEqual(y.last!, 0.4, accuracy: 1e-6)                               // 둘 다 나면 다시 섞는다
        XCTAssertLessThan(zip(y, y.dropFirst()).map { abs($0 - $1) }.max()!, 0.001)
        for _ in 0..<30 { _ = mix(m, zero, zero) }
        XCTAssertEqual(mix(m, zero, one).last!, 0.4, accuracy: 0.21)               // 둘 다 조용하던 뒤에는 앞의 몫을 쓴다
    }

    /// 두 사람이 3초씩 번갈아 말할 때 말머리가 빠지지 않는다(짧은 대답은 말머리가 전부다)
    func testTurnsAreHeard() {
        let m = Mixer(); var k = 0
        for turn in 0 ..< 6 { for p in 0 ..< 300 {
            let l = (0 ..< 480).map { Float(sin(2 * Double.pi * 500 * Double(k + $0) / 48000)) }; k += 480
            let loud = l.map { $0 * 0.2 }, low = l.map { $0 * 0.0002 }, o = turn % 2 == 0 ? mix(m, loud, low) : mix(m, low, loud)
            if p >= 10 { let rms = (o.reduce(0) { $0 + $1 * $1 } / 480).squareRoot(); if rms < 0.05 { XCTFail("\(turn)번째 사람이 말한 지 \(p * 10)ms 뒤의 크기 \(rms)"); break } }
        } }
    }

    func testMeterAndLevels() {
        let m = Meter(); m.since(500)
        let quiet = [Int16](repeating: 10, count: 16_000), loud = [Int16](repeating: 16_384, count: 1600), zero = [Int16](repeating: 0, count: 4000)
        quiet.withUnsafeBufferPointer { m.add($0, at: 1000) }
        XCTAssertEqual(m.real, 500); XCTAssertEqual(m.pk, 10.0 / 32768, accuracy: 1e-9)       // 0.0005 를 넘지 않음
        loud.withUnsafeBufferPointer { m.add($0, at: 2000) }
        XCTAssertEqual(m.real, 2000 + 1599.0 / 16, accuracy: 0.01); XCTAssertEqual(m.pk, 0.5); XCTAssertEqual(m.lv, 0.9, accuracy: 0.002)
        zero.withUnsafeBufferPointer { m.add($0, at: 2100) }
        XCTAssertEqual(m.pk, 0); XCTAssertEqual(m.zeros, 4000); XCTAssertEqual(m.lv, 0)
        XCTAssertEqual(Sound.bar(1), 1); XCTAssertEqual(Sound.bar(0.001), 0, accuracy: 1e-9)
        XCTAssertEqual(Sound.int16(1.5), 32767); XCTAssertEqual(Sound.int16(-1.5), -32768); XCTAssertEqual(Sound.int16(.nan), 0); XCTAssertEqual(Sound.int16(0.5), 16384)
    }
}
