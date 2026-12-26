import PTCore
import SwiftUI
import UserNotifications
import WatchConnectivity
import WatchKit

/// 워치가 켜진 뒤로 흐른 시간(ms). 잠든 동안에도 가고, 워치의 시계를 고쳐도 바뀌지 않는다
func mono() -> Int64 { Int64(clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) / 1_000_000) }

/// 폰의 말을 받아 화면과 진동으로 잇는다. 무엇을 보이고 언제 떨릴지는 모두 Watch(PTCore)가 정한다. 화면과 같은 줄(main)에서만 일한다.
///
/// 앱이 뒤로 가 있는 동안에는 하는 일이 없다: 그동안의 멈춤은 폰의 알림이 워치로 넘어와 알리고, 다시 열면 폰이 놓아 둔 마지막 상태를 바로 보이면서 폰에 묻는다.
final class Hub: NSObject, ObservableObject, WCSessionDelegate, UNUserNotificationCenterDelegate {
    static let shared = Hub()
    private(set) var watch = Watch()
    private var on = false, away = true, timer: Timer?, tried: Int64 = 0      // 화면이 켜져 있고 앱이 앞에 있다 · 앱을 떠나 있었다
    private var face = Face.none
    private var s: WCSession { .default }

    /// 앱이 켜지자마자. 알림을 맡는 쪽이 늦거나 없으면 폰에서 넘어온 알림이 제대로 뜨지 않는다
    func begin() {
        note("앱 시작 " + WKInterfaceDevice.current().systemVersion)
        UNUserNotificationCenter.current().delegate = self
        guard WCSession.isSupported() else { return }
        s.delegate = self; link()
    }

    /// 폰과 잇는다. 앱을 막 깔고 바로 열면 시스템이 아직 앱을 몰라 되었다는 답도 안 되었다는 답도 하지 않는다. 답이 없으면 5초마다 다시 부탁한다
    private func link() { tried = mono(); s.activate() }

    /// 앱이 앞에 나왔다(active), 손목을 내려 어두워졌다(inactive), 앱을 떠났다(background)
    func turned(_ p: ScenePhase) {
        note("화면 상태 \(p)")
        if p == .background { away = true; tell(front: false) }
        guard on != (p == .active) else { return }
        on = p == .active; timer?.invalidate(); timer = nil
        if on {
            watch.awake(at: mono(), away: away); away = false
            let t = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
            RunLoop.main.add(t, forMode: .common); timer = t
            tell(front: true); pick(); ask()
        } else { watch.asleep() }
        objectWillChange.send()
    }

    private func tick() {
        guard on else { return }
        let m = mono()
        if s.activationState != .activated, m - tried >= 5_000 { note("다시 이어 봄"); link() }
        buzz(watch.tick(at: m))
        if watch.asks(at: m) { ask() }
        let f = watch.face(at: m)
        if f != face {
            face = f; note("보임 \(f)")
            AccessibilityNotification.Announcement(watch.look(at: m).say).post()        // 화면을 읽어 주는 기능: 상태가 바뀔 때만 스스로 읽는다
        }
    }

    /// 앱이 앞에 있을 때만 떨린다. 멈춤은 강하게 두 번, 이어짐과 5분 전은 짧게 한 번, 소식 없음은 강하게 한 번
    private func buzz(_ l: [Buzz]) {
        var h = [WKHapticType]()
        for b in l {
            note("떨림 \(b)")
            switch b { case .cut: h += [.notification, .notification]; case .lost: h.append(.notification); case .back: h.append(.start); case .end: h.append(.directionDown) }
        }
        for (i, x) in h.enumerated() { DispatchQueue.main.asyncAfter(deadline: .now() + Double(i)) { WKInterfaceDevice.current().play(x) } }
    }

    // ---- 폰의 말 ----

    /// 폰에 지금 상태를 묻는다. 폰의 앱이 잠들었거나 꺼져 있으면 시스템이 화면 밖에서 켜 준다
    private func ask() {
        watch.didAsk(at: mono())
        guard s.activationState == .activated, s.isReachable else { note("물을 수 없음"); return }
        note("물음"); let t = mono()
        s.sendMessage(["ask": 1], replyHandler: { [weak self] d in self?.got(d, "답 \(mono() - t)ms") }) { [weak self] e in self?.note("답을 받지 못함 \((e as NSError).code)") }
    }
    /// 앱이 앞에 있는지(손목을 내려 어두워진 것도 앞이다) 폰에 알린다. 앞에 있는 동안에는 폰이 놓아 두는 것도 자주 새로 한다
    private func tell(front: Bool) { if s.activationState == .activated { try? s.updateApplicationContext(["front": front]) } }
    private func got(_ d: [String: Any], _ how: String) {
        let m = mono()                                       // 닿은 때. main 이 바빠도 어긋나지 않게 여기서 잰다
        DispatchQueue.main.async { [self] in
            guard let w = Word(d) else { return }
            let new = watch.heard(w, at: m); note("\(how) \(w.s) n=\(w.n) 막대=\(w.lv) t=\(w.t)\(new ? "" : " 묵은 것")")
            if new { objectWillChange.send(); tick() }
        }
    }
    /// 폰이 놓아 둔 마지막 상태
    private func pick() {
        guard s.activationState == .activated, let w = Word(s.receivedApplicationContext) else { return }
        if watch.kept(w, at: mono(), wall: Int64(Date().timeIntervalSince1970 * 1000)) { note("놓아 둔 것 \(w.s) n=\(w.n) t=\(w.t)"); objectWillChange.send(); tick() }
    }

    func session(_ s: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        DispatchQueue.main.async { [self] in note("폰과 이음 \(state.rawValue) 닿음=\(s.isReachable) \((error as NSError?)?.code ?? 0)"); pick(); if on { tell(front: true); ask() } }
    }
    func sessionReachabilityDidChange(_ s: WCSession) { let y = s.isReachable; DispatchQueue.main.async { [self] in note("폰 닿음=\(y)"); if on, y { ask() } } }
    func session(_ s: WCSession, didReceiveApplicationContext d: [String: Any]) { DispatchQueue.main.async { self.pick() } }
    /// 답은 폰이 "워치가 받았다"를 아는 데 쓴다
    func session(_ s: WCSession, didReceiveMessage d: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) { replyHandler(["ok": 1]); got(d, "들음") }
    func session(_ s: WCSession, didReceiveMessage d: [String: Any]) { got(d, "들음") }

    // ---- 폰에서 넘어온 알림 ----

    /// 앱이 보이거나 어두워진 채 앞에 있을 때 온 알림. 여기서 띄우라고 하지 않으면 소리도 진동도 없이 사라진다. 앱이 방금 스스로 떨린 멈춤만 빼고 모두 띄운다
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        let id = n.request.content.userInfo["id"] as? String ?? n.request.identifier
        DispatchQueue.main.async { [self] in
            let mine = watch.mine(id, at: mono()); note("알림 \(id) \(mine ? "겹쳐서 띄우지 않음" : "띄움")")
            if mine { done([]) } else { watch.told(id); done([.banner, .sound, .list]) }
        }
    }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) { done() }

    private func note(_ s: @autoclosure () -> String) {
        #if DEBUG
        Probe.line(s())
        #endif
    }
}
