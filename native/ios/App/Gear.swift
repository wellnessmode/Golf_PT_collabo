import AVFAudio
import Foundation
import PTCore

/// 지금 쓰는 마이크
struct Route: Equatable { var id = "", label = "", ext = false }

/// Mic.c 를 감싼 것. 마지막으로 쥔 쪽이 놓으면 스스로 정리된다.
final class Mic {
    private let p: OpaquePointer
    init(channels: Int) throws {
        var e: OSStatus = 0
        guard let m = NGMicNew(Int32(channels), &e) else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(e)) }
        p = m
    }
    deinit { NGMicFree(p) }
    func start() throws { let e = NGMicStart(p); if e != 0 { throw NSError(domain: NSOSStatusErrorDomain, code: Int(e)) } }
    func stop() { NGMicStop(p) }
    func read(_ l: UnsafeMutablePointer<Float>, _ r: UnsafeMutablePointer<Float>, _ max: Int, _ host: inout UInt64) -> Int { Int(NGMicRead(p, l, r, Int32(max), &host)) }
    var lost: UInt64 { NGMicLost(p) }
    var error: OSStatus { NGMicError(p) }
}

/// 마이크를 잡고 놓는 일. 시스템에 묻는 일은 몇 초씩 걸릴 수 있어 이 줄(q)에서만 한다. 소리를 저장하는 줄은 기다리지 않는다.
final class Gear {
    let q = DispatchQueue(label: "ng.gear", qos: .userInitiated)
    private let s = AVAudioSession.sharedInstance()
    private var want = ""                         // 고른 마이크. 비었으면 스스로 고른다
    private var known = [String: String]()        // 전에 본 무선 헤드셋: id → 이름

    enum Failed: Error { case why(String) }
    struct Open { let mic: Mic; let route: Route; let channels: Int }

    // 통화용 무선 헤드셋(HFP)은 고른 때에만 켠다. 켜 두면 무선 이어폰이 멋대로 통화 음질로 잡힌다.
    private static let hfp = AVAudioSession.CategoryOptions(rawValue: 0x4)
    private func category(blue: Bool, alone: Bool = false) throws {
        var o: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetoothA2DP, .allowAirPlay]
        if !alone { o.insert(.mixWithOthers) }
        if blue {
            o.insert(Gear.hfp)
            if #available(iOS 26.0, *) { o.insert(.bluetoothHighQualityRecording) }
        }
        if s.category != .playAndRecord || s.mode != .default || s.categoryOptions != o { try s.setCategory(.playAndRecord, mode: .default, options: o) }
    }
    private func has(_ id: String) -> Bool { (s.availableInputs ?? []).contains { $0.uid == id } }

    /// 마이크를 잡고 듣기 시작한다
    func open(_ want: String, _ done: @escaping (Result<Open, Failed>) -> Void) {
        q.async { [self] in
            self.want = want
            do {
                do { done(.success(try grab(alone: false))) } catch let e as NSError where e.code == AVAudioSession.ErrorCode.cannotStartRecording.rawValue {
                    // 화면 밖에서는 "다른 소리와 함께 쓰는" 녹음을 새로 켜지 못하게 되어 있다. 혼자 쓰는 것으로 한 번 더 해 본다(다른 앱이 소리를 내는 중이면 거절된다).
                    Log.note("함께 쓰기 거절됨, 혼자 쓰기로 다시")
                    done(.success(try grab(alone: true)))
                }
            } catch {
                let e = error as NSError
                Log.note("마이크 열기 실패 \(e.domain) \(e.code)")
                done(.failure(.why(Gear.reason(e))))
            }
        }
    }
    private func grab(alone: Bool) throws -> Open {
        try category(blue: false, alone: alone)
        if !want.isEmpty, !has(want) { try category(blue: true, alone: alone); if !has(want) { try category(blue: false, alone: alone) } }
        // 전화가 와도 받기 전에는 끊기지 않게(배너로 뜰 때), 알림이 진동할 수 있게
        try? s.setPrefersNoInterruptionsFromSystemAlerts(true)
        try? s.setAllowHapticsAndSystemSoundsDuringRecording(true)
        // 화면이 영상을 틀었던 앱이면 무선 수신기가 빠질 때 시스템이 녹음을 끊는다. 끊지 말고 폰 마이크로 이어 가게 한다.
        try? s.setPrefersInterruptionOnRouteDisconnect(false)
        try? s.setPreferredSampleRate(Double(Sound.micRate))
        try? s.setPreferredIOBufferDuration(0.08)
        try s.setActive(true)
        choose()
        try? s.setPreferredInputNumberOfChannels(min(2, max(1, s.maximumInputNumberOfChannels)))
        let ch = min(2, max(1, s.inputNumberOfChannels)), m = try Mic(channels: ch)
        try m.start()
        return Open(mic: m, route: route(), channels: ch)
    }

    func close(_ m: Mic?) {
        q.async { [self] in
            m?.stop()
            do { try s.setActive(false, options: .notifyOthersOnDeactivation) } catch { Log.note("마이크 놓기 실패 \((error as NSError).code)") }
        }
    }
    /// 끊긴 동안: 듣기만 멈춘다
    func rest(_ m: Mic?) { guard let m else { return }; q.async { m.stop() } }

    /// 마이크가 꽂히거나 빠졌을 때, 다른 것을 골랐을 때: 다시 고르고 지금 쓰는 것을 알려 준다
    func rechoose(_ want: String?, _ done: @escaping (Route, Int) -> Void) {
        q.async { [self] in
            if let w = want, w != self.want { self.want = w; if !w.isEmpty, !has(w) { try? category(blue: true) } }
            choose()
            var ch = min(2, max(1, s.inputNumberOfChannels))
            #if DEBUG
            if fake != nil { ch = 2 }
            #endif
            done(route(), ch)
        }
    }
    #if DEBUG
    var fake: Route?           // 시험: 채널이 둘인 무선 수신기를 꽂은 것처럼
    #endif

    private func pick(_ a: [AVAudioSessionPortDescription]) -> AVAudioSessionPortDescription? {
        if !want.isEmpty, let x = a.first(where: { $0.uid == want }) { return x }
        for t in [AVAudioSession.Port.usbAudio, .lineIn, .headsetMic, .builtInMic] { if let x = a.first(where: { $0.portType == t }) { return x } }
        return a.first
    }
    private func choose() {
        guard let x = pick(s.availableInputs ?? []), s.preferredInput?.uid != x.uid else { return }
        do { try s.setPreferredInput(x) } catch { Log.note("마이크 고르기 실패 \((error as NSError).code)") }
    }
    private func route() -> Route {
        #if DEBUG
        if let f = fake { return f }
        #endif
        guard let i = s.currentRoute.inputs.first else { return Route() }
        return Route(id: i.uid, label: i.portName, ext: i.portType != .builtInMic)
    }

    func mics(recording: Bool, _ done: @escaping ([[String: Any]]) -> Void) {
        q.async { [self] in
            // 녹음 중이 아닐 때만 무선 헤드셋까지 찾아본다(녹음 중에 바꾸면 소리가 끊길 수 있다)
            if !recording { try? category(blue: true) }
            let a = s.availableInputs ?? [], cur = recording ? s.currentRoute.inputs.first?.uid : pick(a.filter { $0.portType != .bluetoothHFP || $0.uid == want })?.uid
            var out = [[String: Any]]()
            for i in a {
                if i.portType == .bluetoothHFP { known[i.uid] = i.portName }
                out.append(["id": i.uid, "label": i.portName, "ext": i.portType != .builtInMic, "cur": i.uid == cur])
            }
            if recording { for (id, name) in known where !a.contains(where: { $0.uid == id }) { out.append(["id": id, "label": name, "ext": true, "cur": id == cur]) } }
            done(out)
        }
    }

    /// 잡지 못한 까닭. 통화 중이면 부르는 쪽에서 call 로 바꾼다.
    static func reason(_ e: NSError) -> String {
        switch AVAudioSession.ErrorCode(rawValue: e.code) {
        case .insufficientPriority, .cannotInterruptOthers, .cannotStartRecording, .isBusy, .siriIsRecording, .resourceNotAvailable: return "busy"
        default: return "err"
        }
    }
}
