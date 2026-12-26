@_exported import Foundation

/// 예약한 알림과 울린 알림
public enum Box {
    static let l = NSLock(); static var wait = [String: Date](), rang = [String](), text = [String: String](), shown = [String](), said = [String]()
    /// up = 지금 폰 화면에 떠 있는 것, log = 울린 차례대로 "이름 | 제목 / 글"
    public static var up: [String] { see { shown } }
    public static var log: [String] { see { said } }
    static func off(_ i: [String]?) { on { shown.removeAll { i?.contains($0) ?? true } } }
    static func settle() { let n = Date(); for (k, t) in wait.sorted(by: { $0.value < $1.value }) where t <= n { rang.append(k); shown.removeAll { $0 == k }; shown.append(k); wait[k] = nil; said.append(k + " | " + (text[k] ?? "")) } }
    static func on(_ f: () -> Void) { l.lock(); settle(); f(); settle(); l.unlock() }
    static func see(_ f: () -> [String]) -> [String] { l.lock(); defer { l.unlock() }; settle(); return f() }
    public static var out: [String] { see { rang } }
    public static var pending: [String] { see { wait.keys.sorted() } }
    /// 알림 허용. ask = 아직 답하지 않음. 허용되지 않은 동안에 맡긴 것은 iOS 27 처럼 거절한다.
    public static var may = "ok"; static var asked = [(Bool, Error?) -> Void]()
    public static func answer(_ ok: Bool) { may = ok ? "ok" : "no"; let a = asked; asked = []; a.forEach { $0(ok, nil) } }
}
public protocol UNUserNotificationCenterDelegate: AnyObject {}
public final class UNMutableNotificationContent { public enum Level { case timeSensitive }; public init() {}; public var title = "", body = "", threadIdentifier = "", relevanceScore = 0.0, userInfo = [AnyHashable: Any](), sound: UNNotificationSound?, interruptionLevel = Level.timeSensitive }
public final class UNNotificationSound { public static let `default` = UNNotificationSound() }
public final class UNTimeIntervalNotificationTrigger { let s: Double; public init(timeInterval: Double, repeats: Bool) { s = timeInterval } }
public final class UNNotificationRequest { let id: String, s: Double, text: String; public init(identifier: String, content: UNMutableNotificationContent, trigger: UNTimeIntervalNotificationTrigger?) { id = identifier; s = trigger?.s ?? 0; text = content.title + " / " + content.body } }
public final class UNNotification {}
public final class UNNotificationResponse {}
public struct UNNotificationPresentationOptions: OptionSet { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue } }
public struct UNAuthorizationOptions: OptionSet { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue }; public static let alert = UNAuthorizationOptions(rawValue: 1), sound = UNAuthorizationOptions(rawValue: 2) }
public struct UNNotificationSettings { public enum S { case notDetermined, denied, authorized }; public var authorizationStatus = S.authorized }
public final class UNUserNotificationCenter {
    static let one = UNUserNotificationCenter(); public static func current() -> UNUserNotificationCenter { one }
    public weak var delegate: UNUserNotificationCenterDelegate?
    public func requestAuthorization(options: UNAuthorizationOptions, _ f: @escaping (Bool, Error?) -> Void) { if Box.may == "ask" { Box.asked.append(f) } else { f(Box.may == "ok", nil) } }
    public func getNotificationSettings(_ f: @escaping (UNNotificationSettings) -> Void) { var x = UNNotificationSettings(); x.authorizationStatus = Box.may == "ask" ? .notDetermined : Box.may == "no" ? .denied : .authorized; f(x) }
    public func add(_ r: UNNotificationRequest, _ f: ((Error?) -> Void)? = nil) { if Box.may != "ok" { f?(NSError(domain: "UNErrorDomain", code: 2003)); return }; Box.on { Box.wait[r.id] = Date().addingTimeInterval(r.s); Box.text[r.id] = r.text }; f?(nil) }
    public func removePendingNotificationRequests(withIdentifiers i: [String]) { Box.on { i.forEach { Box.wait[$0] = nil } } }
    public func removeDeliveredNotifications(withIdentifiers i: [String]) { Box.off(i) }
    public func removeAllDeliveredNotifications() { Box.off(nil) }
    public func getPendingNotificationRequests(_ f: @escaping ([UNNotificationRequest]) -> Void) { f([]) }
}
