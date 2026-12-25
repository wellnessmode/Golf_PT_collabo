import Foundation

/// 소리의 약속(native/README.md): PCM 16비트 리틀엔디언, 16,000Hz, 한 채널. 자리와 길이는 모두 샘플 수.
public enum Sound {
    public static let rate = 16_000
    public static let perMs = 16
    /// 이보다 큰 값이 있어야 "진짜 소리"로 친다(0~1)
    public static let realPeak = 0.0005
    /// 마이크에서 받는 빠르기. 폰의 실제 빠르기가 달라도 입출력 장치가 여기에 맞춰 준다.
    public static let micRate = 48_000

    public static func samples(ms: Double) -> Int { Int((ms * Double(perMs)).rounded()) }
    public static func ms(samples: Int) -> Double { Double(samples) / Double(perMs) }

    /// 0~1 크기를 dBFS 로(웹 rec.js 의 db 와 같다)
    public static func db(_ x: Double) -> Double {
        guard x > 0 else { return -100 }
        return max(-100, 20 * log10(x))
    }
    /// 막대 길이 0~1: -60..0 dBFS(웹 rec.js 의 lvl 과 같다)
    public static func bar(_ peak: Double) -> Double { min(1, max(0, (db(peak) + 60) / 60)) }

    public static func int16(_ x: Float) -> Int16 {
        let v = (x * 32768).rounded()
        if v >= 32767 { return 32767 }
        if v <= -32768 { return -32768 }
        return v.isNaN ? 0 : Int16(v)
    }
}

/// 두 채널을 하나로. 무선 수신기는 송신기 둘을 왼쪽·오른쪽으로 나눠 주기도 하고 한쪽만 쓰기도 한다.
/// 한쪽이 2초 넘게 조용하면 소리 나는 쪽만 쓰고(반으로 줄지 않게), 둘 다 나면 가운데로 섞는다.
public final class Mixer {
    private var gl: Float = 0.5, gr: Float = 0.5
    private var quietL = 0, quietR = 0
    private let wait: Int
    public init(rate: Int = Sound.micRate) { wait = rate * 2 }

    public func run(_ l: UnsafePointer<Float>, _ r: UnsafePointer<Float>, _ n: Int, _ out: UnsafeMutablePointer<Float>) {
        guard n > 0 else { return }
        var pl: Float = 0, pr: Float = 0
        for i in 0..<n { pl = max(pl, abs(l[i])); pr = max(pr, abs(r[i])) }
        let thr = Float(Sound.realPeak)
        quietL = pl > thr ? 0 : quietL + n
        quietR = pr > thr ? 0 : quietR + n
        var tl = gl, tr = gr
        if quietL == 0 && quietR == 0 { tl = 0.5; tr = 0.5 }
        else if quietL >= wait && quietR == 0 { tl = 0; tr = 1 }
        else if quietR >= wait && quietL == 0 { tl = 1; tr = 0 }
        // 크기가 갑자기 바뀌어 딱 소리가 나지 않게 이 조각 안에서 서서히 옮긴다
        let dl = (tl - gl) / Float(n), dr = (tr - gr) / Float(n)
        for i in 0..<n { let k = Float(i + 1); out[i] = l[i] * (gl + dl * k) + r[i] * (gr + dr * k) }
        gl = tl; gr = tr
    }
}

/// 48,000Hz → 16,000Hz. 8,000Hz 위를 걸러 내고 셋 중 하나를 남긴다. 조각을 어떻게 나눠 넣어도 결과가 같다.
public final class Down3 {
    private let taps: [Float]
    private var hist: [Float]
    private var phase = 0

    public init(taps n: Int = 192, cut: Double = 7630, rate: Double = Double(Sound.micRate), beta: Double = 7.86) {
        // 카이저 창을 씌운 싱크. 7kHz 까지 그대로, 8.3kHz 부터 80dB 아래
        func bessel(_ x: Double) -> Double {
            var s = 1.0, t = 1.0, k = 1.0
            while t > s * 1e-12 { t *= (x / (2 * k)) * (x / (2 * k)); s += t; k += 1 }
            return s
        }
        let mid = Double(n - 1) / 2, f = cut / rate, den = bessel(beta)
        var h = [Double](repeating: 0, count: n)
        for i in 0..<n {
            let x = Double(i) - mid
            let s = x == 0 ? 2 * f : sin(2 * .pi * f * x) / (.pi * x)
            let r = x / mid
            h[i] = s * bessel(beta * max(0, 1 - r * r).squareRoot()) / den
        }
        let sum = h.reduce(0, +)
        taps = h.map { Float($0 / sum) }
        hist = [Float](repeating: 0, count: n - 1)
    }

    /// 이 부품 때문에 늦어지는 시간(ms). 2ms 안팎이라 시각 계산에서는 빼지 않는다.
    public var delayMs: Double { Double(taps.count - 1) / 2 / Double(Sound.micRate) * 1000 }

    public func reset() { for i in hist.indices { hist[i] = 0 }; phase = 0 }

    public func run(_ x: UnsafePointer<Float>, _ n: Int) -> [Float] {
        guard n > 0 else { return [] }
        let m = taps.count, keep = m - 1
        var buf = [Float](repeating: 0, count: keep + n)
        var out = [Float](); out.reserveCapacity(n / 3 + 1)
        buf.withUnsafeMutableBufferPointer { b in
            hist.withUnsafeBufferPointer { h in b.baseAddress!.update(from: h.baseAddress!, count: keep) }
            (b.baseAddress! + keep).update(from: x, count: n)
            taps.withUnsafeBufferPointer { t in
                var i = 2 - phase                       // 셋째마다 하나
                while i < n {
                    var s: Float = 0
                    let p = b.baseAddress! + i          // p[0...m-1] 이 새 샘플 i 에서 끝나는 창(대칭이라 뒤집지 않는다)
                    for k in 0..<m { s += p[k] * t[k] }
                    out.append(s)
                    i += 3
                }
            }
            hist.withUnsafeMutableBufferPointer { h in h.baseAddress!.update(from: b.baseAddress! + n, count: keep) }
        }
        phase = (phase + n) % 3
        return out
    }
}

/// 소리 크기. 마지막 0.25초의 가장 큰 값과 평균, 진짜 소리가 마지막으로 들어온 때.
public final class Meter {
    private struct Bit { var pk = 0; var sq = 0.0; var n = 0 }
    private var bits = [Bit](), cur = Bit()
    private static let bit = Sound.rate / 20      // 50ms
    public private(set) var pk = 0.0, rms = 0.0
    public private(set) var real = 0.0            // ms, 1970년 기준
    public private(set) var zeros = 0             // 완전한 0 이 이어진 샘플 수
    public var lv: Double { Sound.bar(pk) }
    public init() {}

    public func reset() { bits = []; cur = Bit(); pk = 0; rms = 0; zeros = 0 }
    public func since(_ ms: Double) { real = ms }

    /// at = 이 조각의 첫 샘플이 들어온 때(ms)
    public func add(_ s: UnsafeBufferPointer<Int16>, at: Double) {
        let floor = Int(Sound.realPeak * 32768)
        for i in 0..<s.count {
            let v = abs(Int(s[i]))
            if v == 0 { zeros += 1 } else { zeros = 0 }
            if v > floor { real = max(real, at + Double(i) / Double(Sound.perMs)) }
            if v > cur.pk { cur.pk = v }
            cur.sq += Double(v * v); cur.n += 1
            if cur.n >= Meter.bit { bits.append(cur); if bits.count > 5 { bits.removeFirst() }; cur = Bit() }
        }
        guard !bits.isEmpty else { return }
        var p = 0, q = 0.0, n = 0
        for b in bits { p = max(p, b.pk); q += b.sq; n += b.n }
        pk = Double(p) / 32768; rms = (q / Double(n)).squareRoot() / 32768
    }
}
