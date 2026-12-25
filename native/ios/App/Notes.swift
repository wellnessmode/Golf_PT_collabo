import PTCore
import UserNotifications

/// 폰 알림. 앱이 화면에 보이는 동안에는 내지 않는다(웹 화면이 띄운다).
final class Notes: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notes()
    private static var c: UNUserNotificationCenter { .current() }

    static func setup() { c.delegate = shared }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) { done([]) }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) { done() }

    static func ask(_ done: @escaping (Bool) -> Void) { c.requestAuthorization(options: [.alert, .sound]) { ok, _ in done(ok) } }
    static func state(_ done: @escaping (String) -> Void) {
        c.getNotificationSettings { s in
            switch s.authorizationStatus {
            case .notDetermined: done("ask")
            case .denied: done("no")
            default: done("ok")
            }
        }
    }

    /// after 초 뒤에 알린다. 같은 이름으로 또 부르면 앞의 예약을 대신한다.
    static func say(_ id: String, after: Double, _ n: Note) {
        let k = UNMutableNotificationContent()
        k.title = n.title; k.body = n.body; k.sound = .default
        k.interruptionLevel = .timeSensitive; k.relevanceScore = 1
        k.threadIdentifier = "rec"
        let t = after > 0 ? UNTimeIntervalNotificationTrigger(timeInterval: after, repeats: false) : nil
        c.add(UNNotificationRequest(identifier: id, content: k, trigger: t)) { e in if let e { Log.note("알림 예약 실패 \((e as NSError).code)") } }
    }
    static func hush(_ ids: [String]) {
        c.removePendingNotificationRequests(withIdentifiers: ids)
        c.removeDeliveredNotifications(withIdentifiers: ids)
    }
    static func clear() { c.removeAllDeliveredNotifications() }
}
