import Foundation

/// 폰이 워치로 보내는 한 마디. 모양은 native/README.md 의 '워치로 보내는 것' 그대로다. 때는 모두 폰의 시계(ms)다. 회원 이름은 들어갈 자리가 없다.
/// 워치에는 Int 가 32비트인 것이 많다. 때(ms)는 반드시 Int64 로 다룬다.
public struct Word: Equatable {
    public enum Kind: String { case rec, cut, off }      // 녹음 중 · 끊김 · 꺼짐
    public var n: Int64 = 0                              // 차례. 늘 커진다
    public var s = Kind.off
    public var at: Int64 = 0, end: Int64 = 0             // 시작한 때, 끝날 때(모르면 0)
    public var cutAt: Int64 = 0, why = ""                // 끊긴 때와 까닭. off 이면 꺼진 까닭
    public var gap: Int64 = 0, backAt: Int64 = 0         // 마지막으로 빠진 시간, 그것이 이어진 때
    public var lv = 0, dead = false                      // 소리 크기 0~5, 소리가 들어오지 않는다
    public var t: Int64 = 0                              // 보낸 때

    public init() {}
    /// 읽을 수 없는 것이면 nil. 모르는 이름은 넘기고, 없는 것은 0 으로 본다(폰과 워치 앱의 판이 다를 때)
    public init?(_ d: [String: Any]) {
        guard let k = (d["s"] as? String).flatMap(Kind.init) else { return nil }
        func i(_ x: String) -> Int64 {
            switch d[x] {
            case let v as Int64: return v
            case let v as Int: return Int64(v)
            case let v as Double: return v.isFinite && abs(v) < 9e15 ? Int64(v) : 0
            case let v as NSNumber: return v.int64Value
            default: return 0
            }
        }
        n = i("n"); s = k; at = i("at"); end = i("end"); cutAt = i("cutAt"); why = d["why"] as? String ?? ""
        gap = max(0, i("gap")); backAt = i("backAt"); lv = Int(min(5, max(0, i("lv")))); dead = d["dead"] as? Bool ?? false; t = i("t")
    }
    public var json: [String: Any] {
        ["v": 1, "n": n, "s": s.rawValue, "at": at, "end": end, "cutAt": cutAt, "why": why, "gap": gap, "backAt": backAt, "lv": lv, "dead": dead, "t": t]
    }
    /// 때와 소리 크기를 뺀 나머지가 같은가. 다르면 바로 알려야 한다
    public func same(_ o: Word?) -> Bool {
        guard var a = o else { return false }
        a.n = n; a.t = t; a.lv = lv; return a == self
    }
}

/// 폰이 언제 워치에 말할지. 바뀌면 바로(RecLogic 의 .watch), 그대로면 15초마다. 이어서 두 가지를 맡는다.
///   - 소리 크기는 앞의 말 뒤로 가장 컸던 것을 보낸다. 말과 말 사이의 조용한 순간이 걸려 소리가 없는 것처럼 보이지 않게.
///   - 막 켜졌거나 막 이어진 때의 첫 말에는 소리 크기가 없을 수 있다. 그러면 2초 뒤에 한 번 더 보낸다. 그러지 않으면 15초 동안 막대가 비어 보인다.
public struct Beat {
    public static let every = 15_000.0, soon = 2_000.0
    private var n: Int64 = 0, at = 0.0, bar = 0.0, bare = false
    public init() {}

    /// 자주 부른다(0.2초마다). bar = 지금 소리 크기 0~1. 지금 말할 때이면 true
    public mutating func due(_ bar: Double, now: Double) -> Bool {
        self.bar = max(self.bar, bar)
        let d = now - at
        return d >= Beat.every || d < 0 || bare && self.bar > 0 && d >= Beat.soon         // d < 0: 폰의 시계를 뒤로 돌렸다
    }
    /// 보낼 말에 차례와 소리 크기를 채운다. 차례는 시각에서 시작해, 앱이 꺼졌다 켜져도 앞의 것보다 크다
    public mutating func fill(_ w: Word, bar b: Double, now: Double) -> Word {
        var w = w
        n = n == 0 ? Int64(now) : n + 1; w.n = n
        let on = w.s == .rec && !w.dead
        w.lv = on ? min(5, max(0, Int((max(bar, b) * 5).rounded(.up)))) : 0
        at = now; bar = 0; bare = on && w.lv == 0
        return w
    }
}

public enum Face: Equatable { case none, rec, cut, back, end, lost }
public enum Buzz: Equatable { case cut, back, end, lost }

/// 워치에 보일 것 하나. 그리는 일은 FaceView 가 한다
public struct Look: Equatable {
    public var face = Face.none
    public var top = "녹음 중"                // 맨 윗줄(녹음 중 · 5분 남음에서만)
    public var big = "", mid = "", small = ""
    public var bars = 0, dead = false        // 소리 막대 0~5, 소리가 들어오지 않는다
    public var unsure = false                // 소식이 묵어 녹음 중이라고 할 수 없다: 폰에 묻는 중이거나, 어두운 화면에 미리 그려 두는 것이라 그때 소식이 끊겨 있을지 모른다
    public var say = ""                      // 화면을 읽어 주는 말. 1초마다 바뀌지 않게 분까지만 말한다
    public init(face: Face = .none, big: String = "", mid: String = "", small: String = "", say: String = "") { self.face = face; self.big = big; self.mid = mid; self.small = small; self.say = say }
}

/// 워치가 지금 무엇을 보일지, 언제 떨릴지 정한다. 화면도 폰과의 연결도 모른다(WatchTests).
/// m = 워치가 켜진 뒤로 흐른 시간(ms). 잠든 동안에도 가고, 워치의 시계를 고쳐도 바뀌지 않는 것이어야 한다.
///
/// 시계: 폰과 워치의 시계는 서로 다를 수 있고, 어느 쪽이든 갑자기 바뀔 수 있다. 그래서 워치의 벽시계로 폰의 때를 재지 않는다.
/// 말이 닿을 때마다 (폰이 보낸 때 − m)을 적어 두고, 가까운 네 번 가운데 가장 큰 것을 쓴다.
/// 오는 데 걸린 시간만큼 작아질 뿐 커지는 일은 없어서, 가장 큰 것이 참에 가장 가깝다. 폰의 시계를 뒤로 돌려도 네 번(1분)이면 따라간다.
/// 2분보다 오래된 것은 쓰지 않는다. 앞 수업 뒤에 폰의 시계를 고쳤으면 그 어긋남이 새 수업에 남기 때문이다.
///
/// 떨림: 애플워치는 화면이 켜져 있고 앱이 앞에 있을 때만 앱이 떨릴 수 있다. 그 밖의 때는 폰의 알림이 워치로 넘어와 떨린다.
/// 그래서 화면이 꺼져 있던 동안에 지나간 멈춤은 화면을 켰을 때 새삼 떨리지 않는다. 이미 알림으로 떨렸다.
public struct Watch {
    public static let minute: Int64 = 60_000
    public static let quiet: Int64 = 45_000              // 이만큼 소식이 없으면 '확인 안 됨'
    public static let ask: Int64 = 32_000                // 이만큼 소식이 없으면(폰은 15초마다 말한다) 먼저 폰에 묻는다
    public static let again: Int64 = 8_000               // 답이 없으면 이만큼 뒤에 또 묻는다
    public static let grace: Int64 = 10_000              // 앱을 막 열었으면 '확인 중'이라 하고 이만큼 답을 기다려 본다(폰의 앱이 꺼져 있으면 켜지는 데 시간이 든다)
    public static let raise: Int64 = 3_000               // 손목을 내렸다 다시 들었을 때는 이만큼만. 어두운 동안에도 소식은 닿았다
    public static let back: Int64 = 8_000                // '다시 녹음 중'을 보이는 동안
    public static let last: Int64 = 5 * minute           // '5분 남음'
    public static let giveUp: Int64 = 30 * minute
    /// 멈췄다고 떨리는 때: 끊긴 때부터. 폰의 알림과 같다
    public static let cuts: [Int64] = RecLogic.cutAfter.map { Int64($0 * 1000) }

    private var w: Word?
    private var live = false                             // 이 앱이 켜진 뒤로 폰의 말을 직접 들었는가
    private var news: Int64 = 0                          // 마지막 소식이 폰을 떠난 때(m 으로)
    private var offs = [(m: Int64, d: Int64)]()          // 들은 때, 폰의 시각 − m
    private var off: Int64 = 0                           // 폰의 시각 − m
    private var backTill: Int64 = 0, hold: Int64 = 0     // 이때까지 '다시 녹음 중', 이때까지는 묵었어도 '확인 안 됨'이 아니라 '확인 중'이다
    private var due = [Buzz]()
    private var cutKey: Int64 = 0, cutBuzz = 0           // 어느 끊김에 몇 번째까지 알렸나(폰의 알림에 맡긴 것도 센다)
    private var feltAt: Int64 = .min                     // 멈췄다고 앱이 스스로 떨린 때
    private var endKey: Int64 = 0, lostKey: Int64?       // lostKey: 이 소식을 끝으로 끊겼다고 이미 알렸다
    private var since: Int64?                            // 화면이 켜져 앱이 앞에 나온 때. 꺼져 있으면 nil
    private var asked: Int64 = .min / 2                  // 폰에 마지막으로 물은 때

    public init() {}

    // ---- 들은 것 ----

    /// 폰의 말이 닿았다. 새로 받아들였으면 true
    public mutating func heard(_ x: Word, at m: Int64) -> Bool {
        // 같은 때에 보낸 말들은 차례가 뒤바뀌어 닿기도 한다. 차례가 크게 뒤로 갔으면 시계를 뒤로 돌린 폰에서 앱이 새로 켜진 것이다. 앞서 잰 것은 버린다
        if live, let o = w, x.n <= o.n { if o.n - x.n < 1_000 { return false }; live = false }
        if !live { offs = [] }
        live = true
        offs.append((m, x.t - m)); offs.removeAll { m - $0.m > 2 * Watch.minute }
        if offs.count > 4 { offs.removeFirst(offs.count - 4) }
        off = offs.map { $0.d }.max() ?? 0
        take(x, m, m); return true
    }

    /// 폰이 놓아 둔 마지막 상태(applicationContext). wall = 워치의 벽시계(ms). 언제 적은 것인지는 그 안의 때로 안다
    public mutating func kept(_ x: Word, at m: Int64, wall: Int64) -> Bool {
        if let o = w, x.n <= o.n { return false }
        // 폰의 말을 직접 듣기 전까지는 두 시계가 같다고 본다. 다만 적은 때보다 앞일 수는 없다
        // 들은 말이 모두 늦게 닿은 것이었으면 시계의 차이를 작게 알고 있다. 이것이 더 일찍 닿았으면 이것으로 고친다
        if !live { off = max(wall - m, x.t - m) } else if x.t - m > off { off = x.t - m; offs.append((m, off)) }
        take(x, max(news, min(m, x.t - off)), m); return true
    }

    private mutating func take(_ x: Word, _ sent: Int64, _ m: Int64) {
        let o = w
        if lostKey == news, m - sent >= Watch.quiet { lostKey = sent }         // 끊긴 동안에 놓아 두었던 것이 뒤늦게 닿았다. 그것도 묵은 것이면 끊긴 것은 그대로이니 또 떨리지 않는다
        w = x; news = sent
        if x.s != .rec || x.gap < 1_000 { backTill = 0 }
        if x.s == .off { due = []; cutBuzz = 0; return }
        // 이어졌다는 소식이 조금 늦게 닿아도 그때부터 8초를 보인다. 1초도 안 빠진 것(마이크를 바꿔 잡은 때)은 보이지 않는다
        if x.s == .rec, x.gap >= 1_000, x.backAt > 0, x.backAt != o?.backAt, m + off - x.backAt < (o == nil ? Watch.back : 30_000) {
            backTill = m + Watch.back
            if cutBuzz > 0, since != nil { due.append(.back) }                 // 멈췄다고 알린 적이 있을 때만. 잠깐 끊긴 것은 화면으로만 알린다
        }
        if x.s == .rec { cutBuzz = 0 } else if x.cutAt != cutKey {
            cutKey = x.cutAt; cutBuzz = 0; feltAt = .min
            // 화면이 꺼져 있거나 막 켠 때에 알게 된 멈춤은 폰의 알림이 이미 떨렸다. 켜 놓고 보던 중에 늦게 닿은 것은 밀린 것까지 한 번 떨린다
            if since.map({ m - $0 < Watch.grace / 2 }) ?? true { cutBuzz = passed(m) }
        }
    }

    // ---- 화면이 켜지고 꺼질 때 ----

    /// 화면이 켜져 앱이 앞에 나왔다. away = 앱을 떠나 있었다(막 켰거나 시계 화면에서 다시 열었다). 그동안의 말은 닿지 않았으므로 답을 더 기다려 본다
    public mutating func awake(at m: Int64, away: Bool) {
        since = m; due = []; hold = m + (away ? Watch.grace : Watch.raise)
        if w?.s == .cut { cutBuzz = max(cutBuzz, passed(m)) }
    }
    /// 화면이 꺼졌거나 어두워졌다. 이제 앱은 떨릴 수 없다
    public mutating func asleep() { since = nil; due = [] }

    /// 폰의 알림이 이 화면에 떴다(이름은 RecLogic.ids). 앱이 꺼졌다는 것이면 '확인 안 됨'으로 또 떨리지 않는다
    public mutating func told(_ id: String) { if id == "dead" { lostKey = news } }
    /// 폰의 이 알림은 앱이 방금 스스로 떨렸거나 곧 떨릴 것과 같은가. 같으면 띄우지 않는다
    public func mine(_ id: String, at m: Int64) -> Bool {
        guard since != nil, RecLogic.cuts.contains(id), let x = w, face(at: m) == .cut else { return false }
        if feltAt != .min, m - feltAt < 10_000 { return true }
        return cutBuzz < Watch.cuts.count && Watch.cuts[cutBuzz] - (m + off - x.cutAt) < 10_000
    }

    /// 화면이 켜져 있는 동안 1초마다 부른다. 떨릴 것이 있으면 돌려준다
    public mutating func tick(at m: Int64) -> [Buzz] {
        guard since != nil, let x = w else { due = []; return [] }
        let f = face(at: m)
        // 늦게 알고 방금 떨렸으면 곧바로 이어지는 다음 때는 건너뛴다
        if f == .cut { let k = passed(m); if k > cutBuzz { cutBuzz = k; if feltAt == .min || m - feltAt >= 20_000 { feltAt = m; due.append(.cut) } } }
        // 끝나기 5분 전. 4분 아래로 남아서야 알게 된 것은 새삼 떨리지 않는다
        if x.end > 0, x.end != endKey, f == .end || f == .back && left(x, m) <= Watch.last { endKey = x.end; if left(x, m) > Watch.last - Watch.minute { due.append(.end) } }
        if f == .lost, lostKey != news { lostKey = news; due.append(.lost) }
        defer { due = [] }; return due
    }

    /// 지금 폰에 물어볼 때인가. true 를 돌려주면 물은 것으로 친다
    public mutating func asks(at m: Int64) -> Bool {
        if since != nil, w == nil, m - asked >= Watch.again { asked = m; return true }       // 아직 아무 말도 듣지 못했다
        guard since != nil, face(at: m) != .none, m - news >= Watch.ask, m - asked >= (face(at: m) == .lost ? 15_000 : Watch.again) else { return false }
        asked = m; return true
    }
    public mutating func didAsk(at m: Int64) { asked = m }

    // ---- 보일 것 ----

    private func left(_ x: Word, _ m: Int64) -> Int64 { x.end - m - off }
    private func passed(_ m: Int64) -> Int { let x = w?.cutAt ?? 0; return Watch.cuts.filter { m + off - x >= $0 }.count }
    /// 소식이 끊긴 것으로 보는 때. 이미 끊긴 줄 알고 있으면 다시 열어도 기다리지 않는다
    private var lostAt: Int64 { lostKey == news ? news + Watch.quiet : max(news + Watch.quiet, hold) }
    /// 소식이 끊긴 채로 언제까지 붙들고 있을지. 예정 끝에서 20분(폰이 스스로 끄는 때)이 지나고도 30분 동안 소식이 없으면 끝난 수업이다
    private func over(_ x: Word) -> Int64 { max(news + Watch.giveUp, x.end > 0 ? x.end - off + 20 * Watch.minute : 0) }

    public func face(at m: Int64) -> Face {
        guard let x = w, x.s != .off, m < over(x) else { return .none }
        if m >= lostAt { return .lost }
        if x.s == .cut { return .cut }
        if m < backTill { return .back }
        return x.end > 0 && left(x, m) <= Watch.last ? .end : .rec
    }

    /// 화면의 글이 바뀌는 박자의 기준(m 으로): 녹음 시간이나 끊긴 시간의 0초
    public var base: Int64 {
        guard let x = w else { return 0 }
        return (x.s == .cut ? x.cutAt : x.at) - off
    }
    /// 마지막 소식에서 얼마나 지났는가
    public func news(_ m: Int64) -> Int64 { m - news }
    /// 폰의 말이 더 없으면 '확인 안 됨'이 되는 때(m 으로). 보일 것이 없으면 nil
    public var till: Int64? { w == nil || w?.s == .off ? nil : lostAt }

    /// 때 m 에 보일 것. dim = 어두운 화면(초를 보이지 않는다). now = 그리는 지금.
    /// 어두운 화면은 시스템이 몇 분 뒤의 그림까지 미리 받아 둔다. 그 뒤로 닿은 소식을 시스템이 다시 그려 주는지는 문서에 없다.
    /// 그래서 아직 오지 않은 때의 '소식 없음'은 단정하지 않는다: 녹음 중이라고도, 폰을 확인하라고도 하지 않고 손목을 들어 보라고 한다. 들면 앱이 폰에 물어 바로 안다.
    public func look(at m: Int64, dim: Bool = false, now: Int64? = nil) -> Look {
        var f = face(at: m), l = Look()
        // 폰의 말을 한 번도 듣지 못했다(막 깔았거나 폰이 멀다). 모르는 것을 녹음이 없다고 하지 않는다
        if w == nil, since != nil || dim {
            return m < hold ? Look(face: .none, big: "확인 중", mid: "폰에 묻고 있습니다", say: "확인 중. 폰에 묻고 있습니다.") : Look(face: .lost, big: "확인 안 됨", mid: "폰을 확인하세요", say: "확인 안 됨. 폰을 확인하세요.")
        }
        guard let x = w, f != .none else { return Look(face: .none, big: "녹음 없음", mid: "폰에서 녹음을 켜면", small: "여기에 보입니다", say: "녹음 없음. 폰에서 녹음을 켜면 여기에 보입니다.") }
        if dim, f == .lost, (now ?? m) < lostAt { l.unsure = x.s == .rec; f = x.s == .cut ? .cut : .rec }      // 멈춘 채로 소식이 없으면 멈춘 것이다
        if dim, f == .back { f = .rec }                                        // 1분에 한 번만 그려서 8초짜리를 보일 수 없다
        if f == .rec, !l.unsure, x.end > 0, left(x, m) <= Watch.last { f = .end }
        let asking = !dim && f != .lost && f != .cut && m - news >= Watch.quiet      // 막 켠 화면이 답을 기다리는 몇 초. 묵은 소식으로 녹음 중이라고 하지 않는다
        let gone = max(0, m + off - x.at), mins = "\(gone / Watch.minute)분", rest = x.end > 0 ? Watch.rest(left(x, m)) : ""
        l.face = f
        switch f {
        case .cut:
            let a = m + off - x.cutAt
            l.big = "녹음 멈춤"; l.mid = Watch.age(a, dim); l.small = "폰에서 앱을 여세요"; l.say = "녹음 멈춤. \(Watch.age(a, true)). 폰에서 앱을 여세요."
        case .back:
            l.big = "다시 녹음 중"; l.mid = Watch.time(x.gap) + " 빠짐"; l.say = "다시 녹음 중. \(l.mid)."
        case .lost:
            l.big = "확인 안 됨"; l.mid = "폰을 확인하세요"; l.small = "\(max(1, (m - news) / Watch.minute))분째 소식 없음"; l.say = "확인 안 됨. 폰을 확인하세요. \(l.small)."
        default:
            let sound = x.dead ? " 소리가 들어오지 않습니다." : ""
            if !l.unsure, !asking { l.bars = x.lv; l.dead = x.dead }
            if f == .end { l.big = rest; l.mid = "녹음 " + (dim ? mins : Watch.clock(gone)); l.say = "녹음 중. \(rest). 녹음 \(mins).\(sound)" }
            else { l.big = dim ? mins : Watch.clock(gone); l.small = rest; l.say = "녹음 중. \(mins) 지남.\(rest.isEmpty ? "" : " \(rest).")\(sound)" }
            if l.unsure { l.top = "확인 안 됨"; l.mid = "손목을 들어 확인하세요"; l.say = "확인 안 됨. 손목을 들어 확인하세요." }
            if asking { l.unsure = true; l.top = "확인 중"; l.say = "확인 중. 폰에 묻고 있습니다." }
        }
        return l
    }

    // ---- 글 ----

    /// 23:41. 한 시간이 넘어도 분으로 센다
    public static func clock(_ ms: Int64) -> String { let s = ms / 1_000 % 60; return "\(ms / minute):\(s < 10 ? "0" : "")\(s)" }
    /// 1분 12초
    public static func time(_ ms: Int64) -> String { let s = max(0, ms / 1_000); return s < 60 ? "\(s)초" : "\(s / 60)분 \(s % 60)초" }
    /// 1분 12초째. 어두운 화면에서는 1분째
    public static func age(_ ms: Int64, _ dim: Bool) -> String { !dim ? time(ms) + "째" : ms < minute ? "방금 멈춤" : "\(ms / minute)분째" }
    /// 26분 남음. 가까운 분으로 맞춘다. 끝날 때가 지나면 얼마나 지났는지
    public static func rest(_ ms: Int64) -> String { ms > 0 ? "\(max(1, (ms + 30_000) / minute))분 남음" : ms > -minute ? "끝날 시간" : "\(-ms / minute)분 지남" }
}
