import CAudio
import Foundation

public let AVAudioSessionInterruptionTypeKey = "t", AVAudioSessionInterruptionReasonKey = "r", AVAudioSessionInterruptionOptionKey = "o"

/// 상황을 만드는 줄과 녹음기의 줄들이 함께 건드리는 값. 진짜 AVAudioSession 은 여러 줄에서 불러도 되므로 흉내도 그래야 한다(잠그지 않으면 가끔 시험 도구가 죽는다)
@propertyWrapper public final class Safe<T> {
    private let l = NSLock(); private var v: T; public init(wrappedValue: T) { v = wrappedValue }
    public var wrappedValue: T { get { l.lock(); defer { l.unlock() }; return v } set { l.lock(); let old = v; v = newValue; l.unlock(); withExtendedLifetime(old) {} } }
}
public final class AVAudioSessionPortDescription {
    public let uid: String, portName: String, portType: AVAudioSession.Port, most: Int
    public init(_ id: String, _ name: String, _ type: AVAudioSession.Port, _ most: Int) { uid = id; portName = name; portType = type; self.most = most }
}
public struct AVAudioSessionRouteDescription { public var inputs: [AVAudioSessionPortDescription] }

/// 흉내 낸 AVAudioSession. 화면 밖에서 무엇을 거절하는지는 애플의 AudioSessionTypes.h 에 적힌 대로다.
public final class AVAudioSession {
    public struct Port: Equatable { let v: String; public static let usbAudio = Port(v: "usb"), lineIn = Port(v: "line"), headsetMic = Port(v: "headset"), builtInMic = Port(v: "built"), bluetoothHFP = Port(v: "hfp") }
    public struct Category: Equatable { let v: String; public static let playAndRecord = Category(v: "both"), soloAmbient = Category(v: "solo") }
    public struct Mode: Equatable { let v: String; public static let `default` = Mode(v: "default") }
    public struct CategoryOptions: OptionSet {
        public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let mixWithOthers = CategoryOptions(rawValue: 1), defaultToSpeaker = CategoryOptions(rawValue: 8), allowBluetoothA2DP = CategoryOptions(rawValue: 0x20), allowAirPlay = CategoryOptions(rawValue: 0x40), bluetoothHighQualityRecording = CategoryOptions(rawValue: 0x80000)
    }
    public struct SetActiveOptions: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }; public static let notifyOthersOnDeactivation = SetActiveOptions(rawValue: 1) }
    public enum ErrorCode: Int { case insufficientPriority = 561017449, cannotInterruptOthers = 560557684, cannotStartRecording = 561145187, isBusy = 560030580, siriIsRecording = 1936290409, resourceNotAvailable = 561145203 }
    public enum InterruptionType: UInt { case began = 1, ended = 0 }
    public static let interruptionNotification = Notification.Name("int"), routeChangeNotification = Notification.Name("route"), mediaServicesWereResetNotification = Notification.Name("reset"), silenceSecondaryAudioHintNotification = Notification.Name("hint")

    private static let one = AVAudioSession()
    public static func sharedInstance() -> AVAudioSession { one }
    @Safe public private(set) var category = Category.soloAmbient
    @Safe public private(set) var mode = Mode.default
    @Safe public private(set) var categoryOptions = CategoryOptions()

    // ---- 바깥 사정 ----
    @Safe public var otherPlaying = false        // 다른 앱이 섞지 않는 소리를 내고 있다
    @Safe public var inCall = false
    @Safe public var strict = false              // 화면 밖에서 섞지 않는 세션을 켜는 것도 거절한다
    @Safe public var lazy = false                // 채널 수를 바꿔 달라는 부탁이 0.3초 뒤에 이루어진다
    @Safe public var hush = false                // 그러고도 아무 알림을 보내지 않는다
    @Safe public var held: AVAudioSessionPortDescription? = nil        // 마이크를 골라도 0.3초 동안은 아직 이것으로 듣는다
    @Safe public var outRate: Double? = nil            // 나가는 쪽(블루투스 스피커 따위)이 정하는 빠르기
    @Safe public var ports = [AVAudioSessionPortDescription("phone", "아이폰 마이크", .builtInMic, 1)]

    private func fail(_ c: ErrorCode) -> NSError { NSError(domain: "NSOSStatusErrorDomain", code: c.rawValue) }
    public func setCategory(_ c: Category, mode m: Mode, options o: CategoryOptions) throws { let was = now?.uid; sets += 1; category = c; mode = m; categoryOptions = o; fk.mix = o.contains(.mixWithOthers) ? 1 : 0; if fk.active == 1, now?.uid != was { rerouted() } }
    public func setActive(_ on: Bool, options: SetActiveOptions = []) throws {
        if !on { fk.active = 0; return }
        if let d = ProcessInfo.processInfo.environment["SLOW"].flatMap(Double.init) { Thread.sleep(forTimeInterval: d) }       // 폰에서 소리 기능을 켜는 데 걸리는 시간
        if inCall { throw fail(.insufficientPriority) }
        if fk.bg == 1, fk.mix == 0, fk.active == 0 || fk.running == 0, strict || otherPlaying { throw fail(.cannotInterruptOthers) }
        fk.active = 1; settle()
    }
    /// 마이크가 바뀔 때 하드웨어의 채널 수와 빠르기를 다시 정한다
    public func settle() { let most = now?.most ?? 0; fk.hwRate = outRate ?? 48000; fk.inCh = Int32(asked > 0 ? min(asked, most) : min(1, most)) }
    @Safe private var asked = 0
    @Safe private var preferred: AVAudioSessionPortDescription? = nil
    private var now: AVAudioSessionPortDescription? { held ?? seen.first { $0.uid == preferred?.uid } ?? seen.last { $0.portType != .bluetoothHFP } }
    public var preferredInput: AVAudioSessionPortDescription? { preferred }
    /// 통화용 무선 헤드셋은 그 기능을 켜 둔 동안에만 보인다
    private var seen: [AVAudioSessionPortDescription] { ports.filter { $0.portType != .bluetoothHFP || categoryOptions.contains(CategoryOptions(rawValue: 4)) } }
    public var availableInputs: [AVAudioSessionPortDescription]? { seen }
    @Safe public private(set) var sets = 0        // 쓰는 방식을 정한 횟수
    @Safe public var blank = false               // 듣기 시작하기 전에는 어떤 마이크인지 알려 주지 않는다
    public var currentRoute: AVAudioSessionRouteDescription { AVAudioSessionRouteDescription(inputs: blank && fk.running == 0 ? [] : now.map { [$0] } ?? []) }
    public var maximumInputNumberOfChannels: Int { now?.most ?? 0 }
    public var inputNumberOfChannels: Int { Int(fk.inCh) }
    public var sampleRate: Double { fk.hwRate }
    public func soon(_ f: @escaping () -> Void) { DispatchQueue.global().asyncAfter(deadline: .now() + 0.3) { f(); if self.hush { self.settle() } else { self.rerouted() } } }
    public func setPreferredInput(_ p: AVAudioSessionPortDescription?) throws { preferred = p; if held != nil { soon { self.held = nil }; return }; settle() }
    public func setPreferredInputNumberOfChannels(_ n: Int) throws {
        if lazy, n != asked { soon { self.asked = n }; return }
        asked = n; settle()
    }
    public func setPreferredSampleRate(_ r: Double) throws {}
    public func setPreferredIOBufferDuration(_ r: Double) throws {}
    public func setPrefersNoInterruptionsFromSystemAlerts(_ b: Bool) throws {}
    public func setPrefersInterruptionOnRouteDisconnect(_ b: Bool) throws {}
    public func setAllowHapticsAndSystemSoundsDuringRecording(_ b: Bool) throws {}

    // ---- 바깥에서 일으키는 일 ----
    /// 시스템이 끊는다. 녹음하다 끊긴 앱은 돌려받은 뒤 화면 밖에서도 한 번은 다시 켤 수 있다(permit)
    public func began() { if fk.running > 0 { fk.permit = 1 }; fk.active = 0; fkStopAll(); post(.began) }
    public func ended() { post(.ended) }
    private func post(_ t: InterruptionType) { NotificationCenter.default.post(name: Self.interruptionNotification, object: self, userInfo: [AVAudioSessionInterruptionTypeKey: NSNumber(value: t.rawValue)]) }
    public func rerouted() { settle(); NotificationCenter.default.post(name: Self.routeChangeNotification, object: self, userInfo: [:]) }
}
