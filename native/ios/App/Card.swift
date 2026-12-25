import ActivityKit
import Foundation

/// 카드에 보일 것(ms). end·cutAt 은 없으면 0
struct CardFace: Equatable { var at: Double, end: Double, cutAt: Double, now: Double }

/// 잠금 화면·다이내믹 아일랜드·애플워치 스마트 스택에 뜨는 "녹음 중" 카드.
/// 시계는 카드가 스스로 세므로 자주 고치지 않는다. 고칠 때마다 "이때까지 소식이 없으면 확인 안 됨"(staleDate)을 뒤로 미룬다.
final class Card {
    private typealias A = Activity<CardAttributes>
    private enum Job { case show(CardFace), clear }
    private let lock = NSLock()
    private var next: Job?, running = false
    private var now: A?, last: CardAttributes.ContentState?, sentAt = Date.distantPast   // 아래 돌리는 일(work) 안에서만

    static let stale = 150.0, renew = 45.0

    /// 보일 것을 바꾼다. nil 이면 치운다. 어디서 불러도 되고 기다리지 않는다.
    func show(_ f: CardFace?) {
        lock.lock(); defer { lock.unlock() }
        next = f.map { .show($0) } ?? .clear
        if !running { running = true; Task { await self.work() } }
    }
    var busy: Bool { lock.lock(); defer { lock.unlock() }; return running }
    private func take() -> Job? {
        lock.lock(); defer { lock.unlock() }
        let j = next; next = nil
        if j == nil { running = false }
        return j
    }

    private func work() async {
        while let j = take() { switch j { case .show(let f): await put(f); case .clear: await clear() } }
    }

    private func clear() async {
        for a in A.activities { await a.end(nil, dismissalPolicy: .immediate) }
        now = nil; last = nil
    }

    private func put(_ f: CardFace) async {
        func date(_ ms: Double) -> Date? { ms > 0 ? Date(timeIntervalSince1970: ms / 1000) : nil }
        let left = f.end > f.now ? Int(((f.end - f.now) / 60_000).rounded(.up)) : nil
        let s = CardAttributes.ContentState(at: date(f.at) ?? Date(), end: date(f.end), cutAt: date(f.cutAt), left: left)
        let c = ActivityContent(state: s, staleDate: Date().addingTimeInterval(Card.stale), relevanceScore: 100)
        if let a = now {
            // 손으로 치운 카드는 이번 녹음 동안 다시 띄우지 않는다
            if a.activityState == .dismissed || a.activityState == .ended { return }
            if s == last, Date().timeIntervalSince(sentAt) < Card.renew { return }
            await a.update(c)
        } else {
            for a in A.activities { await a.end(nil, dismissalPolicy: .immediate) }     // 지난번에 남은 것
            guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
            do { now = try A.request(attributes: CardAttributes(), content: c) } catch { Log.note("카드를 띄우지 못함 \(error)"); return }   // 앱이 화면에 있을 때만 된다. 다음에 앱을 열면 다시 해 본다.
        }
        last = s; sentAt = Date()
    }
}
