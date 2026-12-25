import Foundation

public final class CXCall { public var hasEnded = false; public init() {} }
public protocol CXCallObserverDelegate: AnyObject { func callObserver(_ o: CXCallObserver, callChanged call: CXCall) }
public final class CXCallObserver { public static var now: [CXCall] = []; public init() {}; public var calls: [CXCall] { Self.now }; public func setDelegate(_ d: CXCallObserverDelegate?, queue: DispatchQueue?) {} }
