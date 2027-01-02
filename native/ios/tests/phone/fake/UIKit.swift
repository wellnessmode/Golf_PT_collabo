@_exported import Foundation

public struct UIBackgroundTaskIdentifier: Equatable { public let v: Int; public static let invalid = UIBackgroundTaskIdentifier(v: 0) }
/// 화면 밖에서 더 버는 시간은 30초다
public final class UIApplication {
    public enum State { case active, inactive, background }
    public static let shared = UIApplication()
    public var applicationState = State.active
    public private(set) var tasks = [Int: () -> Void](); private var n = 0
    public func beginBackgroundTask(withName: String, expirationHandler: (() -> Void)? = nil) -> UIBackgroundTaskIdentifier {
        n += 1; let k = n; tasks[k] = expirationHandler ?? {}
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) { self.tasks[k]?() }
        return UIBackgroundTaskIdentifier(v: k)
    }
    public func endBackgroundTask(_ i: UIBackgroundTaskIdentifier) { tasks[i.v] = nil }
}
