import PTCore
import UserNotifications

/// 폰 알림. 앱이 화면에 보이는 동안에는 내지 않는다(웹 화면이 띄운다).
final class Notes: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notes()
    private static var c: UNUserNotificationCenter { .current() }
    /// 알림 서비스가 느릴 때 소리를 저장하는 줄이 기다리지 않게 따로 둔다. 차례는 그대로 지켜진다.
    private static let q = DispatchQueue(label: "ng.notes", qos: .userInitiated)
    private static var bad = "", no = false        // 마지막으로 적은 실패, 바로 앞의 것이 거절되었나(q 에서만)

    static func setup() { c.delegate = shared }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) { done([]) }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) { done() }

    /// 아직 묻지 않았으면 묻는다. 이미 답한 것이면 바로 그 답이다.
    static func ask(_ done: @escaping (Bool) -> Void) {
        state { was in c.requestAuthorization(options: [.alert, .sound]) { ok, _ in done(ok); if ok, was == "ask" { Recorder.shared.allowed() } } }
    }
    static func state(_ done: @escaping (String) -> Void) {
        c.getNotificationSettings { s in
            switch s.authorizationStatus {
            case .notDetermined: done("ask")
            case .denied: done("no")
            default: done("ok")
            }
        }
    }

    /// after 초 뒤에 알린다. 같은 이름으로 또 부르면 앞의 예약을 대신한다. done = 시스템이 받아들였는가
    static func say(_ id: String, after: Double, _ n: Note, _ done: ((Bool) -> Void)? = nil) {
        let when = Date().addingTimeInterval(after)
        q.async {
            let k = UNMutableNotificationContent()
            k.title = n.title; k.body = n.body; k.sound = .default
            k.interruptionLevel = .timeSensitive; k.relevanceScore = 1
            k.threadIdentifier = "rec"; k.userInfo = ["id": id]      // 워치로 넘어간 알림이 어느 것인지 워치 앱이 알아본다(Hub)
            let left = when.timeIntervalSinceNow, t = after > 0 && left > 0.1 ? UNTimeIntervalNotificationTrigger(timeInterval: left, repeats: false) : nil
            c.add(UNNotificationRequest(identifier: id, content: k, trigger: t)) { e in
                q.async { if e == nil, no { bad = ""; Log.note("알림 예약됨") }; no = e != nil }
                // 허용하지 않은 동안에는 15초마다 거절된다. 까닭이 달라질 때만 적는다
                if let e { state { s in let t = "알림 예약 실패 \((e as NSError).code) 허용 \(s)"; q.async { if t != bad { bad = t; Log.note(t) } } } }
                done?(e == nil)
            }
        }
    }
    static func hush(_ ids: [String]) {
        q.async {
            c.removePendingNotificationRequests(withIdentifiers: ids)
            c.removeDeliveredNotifications(withIdentifiers: ids)
        }
    }
    static func clear() { q.async { c.removeAllDeliveredNotifications() } }
    /// 앱이 꺼지기 직전: 새 알림(id)이 받아들여진 것을 본 뒤에야 앞서 예약한 것(old)을 치운다. 폰이 느려 새것이 제때 전해지지 못하면 앞의 것이 남아 조금 늦게라도 뜬다.
    static func swap(_ old: String, for id: String, _ n: Note, _ done: @escaping () -> Void) {
        say(id, after: 1, n) { ok in
            guard ok else { done(); return }
            c.removePendingNotificationRequests(withIdentifiers: [old])
            c.getPendingNotificationRequests { _ in done() }       // 치우라는 말이 건네졌는지
        }
    }
}
