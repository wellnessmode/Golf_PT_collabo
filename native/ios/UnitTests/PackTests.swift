import AVFAudio
import PTCore
import XCTest
@testable import PTLog

/// 저장 → 줄이기(AAC) → 다시 풀기. 길이와 소리가 그대로인가
final class PackTests: XCTestCase {
    func testStoreAndPackRoundTrip() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("t-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let s = try RecStore(root: dir), secs = 75, n = Sound.rate * secs
        // 0.5초마다 높이가 바뀌는 소리: 밀리면 바로 드러난다
        var ph = 0.0
        let x: [Int16] = (0..<n).map { i in ph += 2 * .pi * (300 + 100 * Double((i / 8000) % 9)) / 16000; return Int16(9000 * sin(ph)) }
        try s.begin("p"); try s.mark("p", t: 1_000_000, k: "start")
        var o = 0
        while o < n { let k = min(3200, n - o); try x[o..<o + k].withUnsafeBufferPointer { try s.append("p", $0) }; o += k }
        XCTAssertEqual(try s.read("p", off: 0, len: n), x.withUnsafeBytes { Data($0) })
        let t = Date(), off = 12_345, len = n - 20_000
        let d = try Pack.m4a(len: len) { try s.read("p", off: off + $0, len: $1) }
        let ms = Date().timeIntervalSince(t) * 1000
        let f = dir.appendingPathComponent("x.m4a"); try d.write(to: f)
        let a = try AVAudioFile(forReading: f), b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length) + 4096)!
        try a.read(into: b)
        let y = UnsafeBufferPointer(start: b.floatChannelData![0], count: Int(b.frameLength))
        XCTAssertEqual(a.fileFormat.settings[AVFormatIDKey] as? UInt32, kAudioFormatMPEG4AAC); XCTAssertEqual(a.fileFormat.channelCount, 1); XCTAssertEqual(a.fileFormat.sampleRate, 16000)
        XCTAssertEqual(Double(y.count), Double(len), accuracy: 2200)
        // 자리마다 가장 잘 맞는 밀림을 찾아 소리가 같은지 본다
        var worst = 1.0, shift = 0
        for at in stride(from: 16_000, to: len - 32_000, by: 160_000) {
            var best = -1.0, bs = 0
            for d in stride(from: -2400, through: 2400, by: 1) {
                var c = 0.0, p = 0.0, q = 0.0
                for i in stride(from: 0, to: 4000, by: 3) { let u = Double(x[off + at + i]) / 32768, v = Double(y[at + i + d]); c += u * v; p += u * u; q += v * v }
                let r = c / (p * q).squareRoot(); if r > best { best = r; bs = d }
            }
            worst = min(worst, best); shift = max(shift, abs(bs))
        }
        print("NG 줄이기: \(secs)초 → \(d.count / 1024)KB, \(Int(ms))ms, 비트레이트 \(d.count * 8 / (len / 16000) / 1000)kbps, 가장 나쁜 닮음 \(worst), 밀림 \(shift)샘플")
        XCTAssertGreaterThan(worst, 0.95); XCTAssertLessThan(shift, 200)
    }

    func testInfoAndScript() throws {
        let ex = expectation(description: "info")
        Phone.info { i in
            XCTAssertEqual(i["os"] as? String, "ios"); XCTAssertEqual(i["ver"] as? String, "1.0.0"); XCTAssertNotNil(try? JSONSerialization.data(withJSONObject: i))
            XCTAssertEqual(Set(i.keys), ["ver", "build", "os", "osVer", "model", "mic", "notif", "bat", "free", "watch"]); ex.fulfill()
        }
        wait(for: [ex], timeout: 10)
        let js = try String(contentsOf: XCTUnwrap(Bundle.main.url(forResource: "bridge", withExtension: "js")), encoding: .utf8)
        XCTAssertTrue(js.contains("NGNative"))
        XCTAssertNotNil(Bundle.main.url(forResource: "PrivacyInfo", withExtension: "xcprivacy"))
    }
}
