import Foundation

/// 수업 시각(ms). 0 은 정하지 않음
public struct Plan: Equatable {
    public var startAt = 0.0, endAt = 0.0, until = 0.0
    public init(startAt: Double = 0, endAt: Double = 0, until: Double = 0) { self.startAt = startAt; self.endAt = endAt; self.until = until }
}

/// 알림 글(native/README.md 의 표와 똑같아야 한다). 회원 이름은 넣지 않는다.
public enum Note: Equatable {
    case cut(String)     // 끊김: call · busy · disk · 그 밖
    case mute            // 60초 동안 진짜 소리가 없음
    case fell            // 화면 밖에서 바깥 마이크가 빠져 폰 마이크로 듣는다
    case late            // 켜자마자 폰을 잠가 마이크를 잡지 못함
    case over(cut: Bool) // 끝날 시각이 됨. 끊겨 있으면 녹음이 켜져 있다고 말하지 않는다
    case off             // 정한 시각이 되어 녹음을 껐음

    public var title: String {
        switch self {
        case .cut: return "녹음이 멈췄습니다"
        case .mute: return "소리가 들어오지 않습니다"
        case .fell: return "마이크가 빠졌습니다"
        case .late: return "녹음이 켜지지 않았습니다"
        case .over: return "수업 시간이 끝났습니다"
        case .off: return "녹음을 껐습니다"
        }
    }
    public var body: String {
        switch self {
        case .cut("call"): return "통화가 끝나면 이어서 녹음합니다. 이어지지 않으면 앱을 여세요."
        case .cut("busy"): return "다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫거나 이 앱을 여세요."
        case .cut("disk"): return "폰의 저장 공간이 모자랍니다. 사진이나 동영상을 지우면 이어집니다."
        case .cut: return "앱을 열고 녹음 표시를 확인하세요."
        case .mute: return "마이크 전원과 연결을 확인하세요."
        case .fell: return "폰 마이크로 녹음하고 있습니다. 수신기를 다시 꽂고 폰 잠금을 푸세요."
        case .late: return "앱을 여세요. 열면 녹음을 시작합니다."
        case .over(cut: true): return "앱을 열어 수업을 종료하세요."
        case .over: return "앱을 열어 수업을 종료하세요. 녹음은 아직 켜져 있습니다."
        case .off: return "수업이 끝난 지 오래되어 녹음을 껐습니다. 앱을 열어 마무리하세요."
        }
    }
}

/// 상태가 바뀌었을 때 앱이 할 일
public enum Act: Equatable {
    case say(String, after: Double, Note)   // 알림 예약(초 뒤). 같은 이름이면 앞의 것을 바꾼다
    case hush([String])                     // 예약한 것과 이미 떠 있는 것을 지운다
    case card                               // 잠금 화면 카드 고치기
    case tell                               // 웹 화면에 state 알리기
    case watch                              // 워치에 보내기
    case finish(String)                     // 정한 시각이 됨: 녹음을 꺼라
}

/// 녹음 상태. 마이크·화면은 모르고 시각과 일어난 일만 받아 무엇을 할지 돌려준다.
public final class RecLogic {
    public static let cuts = ["cut1", "cut2", "cut3", "cut4"], mutes = ["mute", "mute2", "mute3"], fells = ["mic", "mic2", "mic3"], lates = ["late", "late2", "late3"]
    public static let ids = ["dead", "over", "off"] + cuts + mutes + fells + lates
    /// 끊김 알림: 3초 넘게 이어질 때, 1분 뒤, 3분 뒤. 10분 뒤에 한 번 더: 긴 통화가 끝나도 시스템이 앱을 깨우지 않으면 앱은 새로 알릴 수 없다.
    /// 소리 없음과 켜지 못함은 처음 알린 뒤 1분, 3분에 한 번씩 더
    public static let cutAfter: [Double] = [3, 63, 183, 603], again: [Double] = [0, 60, 180]
    /// 마이크가 빠짐: 헐거워 잠깐 빠졌다 붙는 것은 알리지 않게 5초 뒤부터
    public static let fellAfter: [Double] = [5, 65, 185]
    /// 앱이 갑자기 꺼졌을 때의 알림. 소리가 저장되는 동안 15초마다 60초 뒤로 미룬다.
    public static let deadAfter = 60.0, deadEvery = 15_000.0
    public static let muteAfter = 60_000.0

    public private(set) var on = false, rid = "", cut = "", cutAt = 0.0, end = ""
    public private(set) var plan = Plan()
    public private(set) var gap = 0.0, backAt = 0.0         // 마지막으로 빠진 시간, 다시 이어진 때
    public private(set) var mute = false                    // 소리 없음
    private var ext = false, fell = false                   // 바깥 마이크로 듣고 있다, 그것이 빠졌는데 아직 아무도 보지 못했다
    private var over = false, deadAt = 0.0, soundAt = 0.0, from = 0.0       // from = 끊김 알림을 세기 시작한 때
    private var died = 0.0                                  // 지난번 녹음이 앱이 갑자기 꺼져 끝났으면 마지막 소리의 때. 사람이 앱을 열면(seen) 0 이다

    public init() {}

    /// 앱을 다시 켰을 때: 지난번 녹음이 어떻게 끝났는지만 되살린다. died = 앱이 갑자기 꺼졌으면 마지막 소리의 때
    public func recall(rid: String, end: String, plan: Plan = Plan(), died: Double = 0) { guard !on else { return }; self.rid = rid; self.end = end; self.plan = plan; self.died = died }
    /// 지운 녹음은 더 말하지 않는다
    public func forget(_ rid: String) { guard !on, self.rid == rid else { return }; self.rid = ""; end = ""; gap = 0; backAt = 0; died = 0 }
    /// 사람이 앱을 열었다. 녹음 중이면 어느 마이크인지 화면에서 보았고, 꺼져 있으면 꺼진 것을 보았다(워치가 멈췄다고 하고 있으면 거둔다)
    public func seen() -> [Act] {
        if on { defer { fell = false }; return fell ? [.hush(RecLogic.fells)] : [] }
        guard died > 0 else { return [] }; died = 0; return [.watch]
    }

    /// 지금 듣는 것이 바깥 마이크인가. 이어서 듣는 동안에만 정한다: 통화 중에는 수신기가 꽂혀 있어도 시스템이 폰 마이크를 보여 주기도 한다.
    /// 화면 밖에서 빠지면 남은 수업이 모두 주머니 속 폰 마이크로 녹음되므로 세 번까지 알린다. seen = 앱이 화면에 있다(웹 화면이 말한다)
    public func hears(ext e: Bool, seen: Bool) -> [Act] {
        guard on, cut.isEmpty, e != ext else { return [] }
        ext = e; fell = !e && !seen
        return fell ? fall() : [.hush(RecLogic.fells)]
    }
    private func fall() -> [Act] { zip(RecLogic.fells, RecLogic.fellAfter).map { .say($0, after: $1, .fell) } }

    public func begin(_ rid: String, _ plan: Plan, now: Double) -> [Act] {
        on = true; self.rid = rid; self.plan = plan; cut = ""; cutAt = 0; end = ""; gap = 0; backAt = 0; died = 0
        mute = false; ext = false; fell = false; soundAt = now; deadAt = now
        over = plan.endAt > 0 && now >= plan.endAt          // 이미 지난 끝 시각은 알리지 않는다
        return [.hush(RecLogic.ids), .say("dead", after: RecLogic.deadAfter, .cut("err")), .card, .tell, .watch]
    }

    /// 수업 시간이 바뀜(연장)
    public func change(_ p: Plan, now: Double) -> [Act] {
        guard on, p != plan else { return [] }
        let moved = p.endAt != plan.endAt
        plan = p
        if moved { over = p.endAt > 0 && now >= p.endAt }
        return (moved && !over ? [.hush(["over"])] + soon(now) : []) + [.card, .watch]
    }
    /// 끝날 시각의 알림은 그때가 되면 낸다(tick). 끊긴 동안에는 앱이 잠들어 그때를 모를 수 있어 미리 예약해 둔다.
    private func soon(_ now: Double) -> [Act] { cut.isEmpty || over || plan.endAt <= 0 ? [] : [.say("over", after: max(0, plan.endAt - now) / 1000, .over(cut: true))] }

    /// 소리가 디스크에 저장됐다. real = 그 안에 진짜 소리가 있었다
    public func wrote(real: Bool, now: Double) -> [Act] {
        guard on, cut.isEmpty else { return [] }
        var a = [Act]()
        if now - deadAt >= RecLogic.deadEvery || now < deadAt { deadAt = now; a.append(.say("dead", after: RecLogic.deadAfter, .cut("err"))) }
        if real {
            soundAt = now
            if mute { mute = false; a += [.hush(RecLogic.mutes), .card, .watch] }
        } else if !mute, now - soundAt >= RecLogic.muteAfter { mute = true; a += zip(RecLogic.mutes, RecLogic.again).map { .say($0, after: $1, .mute) } + [.card, .watch] }
        return a
    }

    /// 소리가 끊겼다. at = 마지막 소리가 들어온 때. 이미 끊긴 동안 까닭이 더 분명해지면 글만 바꾼다.
    public func broke(_ why: String, at: Double, now: Double) -> [Act] {
        guard on, why != cut else { return [] }
        let first = cut.isEmpty
        cut = why
        if first { cutAt = min(at, now); from = cutAt; mute = false }
        var a: [Act] = first ? [.hush(["dead"] + RecLogic.mutes + RecLogic.fells + RecLogic.cuts)] + soon(now) : []
        for (i, s) in RecLogic.cutAfter.enumerated() {
            let left = s - (now - from) / 1000
            if first || left > 0 { a.append(.say(RecLogic.cuts[i], after: max(0, left), .cut(why))) }
        }
        return a + [.card, .tell, .watch]
    }

    /// 끊은 쪽(통화)이 끝났는데 아직 이어지지 않는다. 알림을 지금부터 다시 센다.
    /// 통화가 길면 앞의 세 번은 통화하는 동안 다 지나간다. 다시 세지 않으면 정작 녹음이 이어지지 않을 때 아무 말도 하지 않게 된다.
    public func remind(_ why: String, now: Double) -> [Act] {
        guard on, !cut.isEmpty else { return [] }
        let new = why != cut
        cut = why; from = now
        return zip(RecLogic.cuts, RecLogic.cutAfter).map { .say($0, after: $1, .cut(why)) } + (new ? [.card, .tell, .watch] : [])
    }

    /// 알림이 방금 허용됐다. 허용되기 전에 맡긴 것은 시스템이 받지 않으므로 다시 맡긴다.
    public func allowed(now: Double) -> [Act] {
        guard on else { return [] }
        if !cut.isEmpty { return soon(now) + remind(cut, now: now) }
        deadAt = now
        return [.say("dead", after: RecLogic.deadAfter, .cut("err"))]
    }

    /// 앱이 화면을 떠난다. 앱이 보이는 동안에는 알림을 내지 않으므로, 끊겼거나 소리가 없는 채로 떠나면 지금부터 다시 센다.
    public func away(now: Double) -> [Act] {
        guard on, !cut.isEmpty || mute else { return [] }
        return !cut.isEmpty ? remind(cut, now: now) : zip(RecLogic.mutes, RecLogic.cutAfter).map { .say($0, after: $1, .mute) }
    }

    /// 다시 소리가 저장된다. at = 다시 들어온 첫 샘플의 시각
    public func back(at: Double, now: Double) -> [Act] {
        guard on, !cut.isEmpty else { return [] }
        gap = max(0, at - cutAt); backAt = at
        cut = ""; cutAt = 0; mute = false; soundAt = now; deadAt = now
        let past = plan.endAt > 0 && now >= plan.endAt          // 끊긴 동안 끝날 시각이 지났으면 그 알림은 이미 나갔다
        if past { over = true }
        return [.hush(RecLogic.cuts + (past ? [] : ["over"])), .say("dead", after: RecLogic.deadAfter, .cut("err")), .card, .tell, .watch] + (fell ? fall() : [])
    }

    /// 자주 부른다. 끝날 시각이 되면 알리고, 정한 시각이 되면 끈다. 끊겨 있는 동안에도 한다.
    public func tick(now: Double) -> [Act] {
        guard on else { return [] }
        if plan.until > 0, now >= plan.until { return [.finish("until")] }
        guard plan.endAt > 0, now >= plan.endAt, !over else { return [] }
        over = true
        return cut.isEmpty ? [.say("over", after: 0, .over(cut: false))] : []          // 끊긴 동안의 것은 미리 예약해 두었다
    }

    public func finish(_ why: String, now: Double) -> [Act] {
        guard on else { return [] }
        on = false; end = why; cut = ""; cutAt = 0; mute = false
        var a: [Act] = [.hush(RecLogic.ids)]
        if why == "until" { a.append(.say("off", after: 0, .off)) }
        if why == "perm" || why == "err" { a.append(.say("cut1", after: 0, .cut(why))) }
        return a + [.card, .tell, .watch]
    }

    /// 시계가 세기 시작하는 때: 수업이 시작된 때. 아직 시작 전이거나 모르면 첫 소리가 들어온 때(first). 카드와 워치가 함께 쓴다
    public func origin(_ first: Double, now: Double) -> Double { plan.startAt > 0 && plan.startAt <= now ? plan.startAt : first }

    /// 워치로 보내는 말(native/README.md). 차례와 소리 크기는 보낼 때 채운다(Beat).
    /// 앱이 갑자기 꺼져 끝난 녹음은 사람이 앱을 열 때까지 멈춘 것이다. 수업이 끝날 때쯤 지나면 더 말하지 않는다.
    public func word(first: Double, now: Double) -> Word {
        func i(_ x: Double) -> Int64 { Int64(x.rounded()) }
        var w = Word(); let lost = !on && died > 0 && now < max(plan.endAt + 1_200_000, died + 1_800_000)
        w.t = i(now); w.gap = i(gap); w.backAt = i(backAt); w.dead = mute
        w.s = lost || on && !cut.isEmpty ? .cut : on ? .rec : .off
        w.why = lost ? "err" : on ? cut : end
        if w.s != .off { w.at = i(origin(first, now: now)); w.end = i(plan.endAt); w.cutAt = i(lost ? died : cutAt) }
        return w
    }
}

/// 웹에 돌려주는 상태 S
public struct RecState {
    public var on = false, rid = "", cut = "", cutAt = 0.0, end = ""
    public var total = 0, kept = 0, marks = [Mark]()
    public var label = "", ext = false
    public var lv = 0.0, pk = 0.0, rms = 0.0, real = 0.0, now = 0.0
    public init() {}
    public var json: [String: Any] {
        func r(_ x: Double) -> Double { (x * 100_000).rounded() / 100_000 }
        return ["on": on, "rid": rid, "cut": cut, "cutAt": Int64(cutAt.rounded()), "end": end, "total": total, "kept": kept,
                "marks": marks.map { $0.json }, "label": label, "ext": ext, "lv": r(lv), "pk": r(pk), "rms": r(rms),
                "real": Int64(real.rounded()), "now": Int64(now.rounded())]
    }
}
