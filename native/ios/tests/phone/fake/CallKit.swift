import Foundation

public final class CXCall { public var hasEnded = false; public init() {} }
public protocol CXCallObserverDelegate: AnyObject { func callObserver(_ o: CXCallObserver, callChanged call: CXCall) }
public final class CXCallObserver { private static let l = NSLock(); private static var v = [CXCall]()
    public static var now: [CXCall] { get { l.lock(); defer { l.unlock() }; return v } set { l.lock(); v = newValue; l.unlock() } }
    public init() {}; public var calls: [CXCall] { Self.now }; public func setDelegate(_ d: CXCallObserverDelegate?, queue: DispatchQueue?) {} }
