import AVFAudio
import UIKit

/// 폰과 앱에 대해 웹 화면에 알려 주는 것
enum Phone {
    static let ver = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    static let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0"
    /// 만든 때(ms). TestFlight 로 깐 판만: 90일이 지나면 열리지 않는다. 앱스토어 판과 시험판은 nil
    static let built: Double? = Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" ? (Bundle.main.object(forInfoDictionaryKey: "NGBuilt") as? NSNumber).map { $0.doubleValue * 1000 } : nil
    static var model: String { var u = utsname(); uname(&u); return withUnsafeBytes(of: &u.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) } }

    static var mic: String {
        switch AVAudioApplication.shared.recordPermission { case .granted: return "ok"; case .denied: return "no"; default: return "ask" }
    }
    static func askMic(_ done: @escaping (Bool) -> Void) {
        if AVAudioApplication.shared.recordPermission != .undetermined { done(mic == "ok"); return }
        AVAudioApplication.requestRecordPermission { done($0) }
    }

    /// 워치 상태 {pair, app, seen}. 채우는 것은 Wrist 다. 빈 것 = 워치를 쓸 수 없는 기기, nil = 아직 모름(그동안 웹 화면은 "확인 중"이라고 하고 다시 묻는다)
    static var watch: () -> [String: Any]? = { [:] }

    /// 폰에 남은 저장 공간(바이트). 필요하면 시스템이 스스로 비워 주는 자리까지 센 값이다: 폰 설정에 보이는 것과 같고, 그것까지 모자랄 때만 사람이 지워야 한다. 모르면 nil
    private static var free: Int64? {
        if let n = try? URL.homeDirectory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage, n > 0 { return n }
        let n = Recorder.shared.room(); return n == Int.max ? nil : Int64(n)
    }

    private static let q = DispatchQueue(label: "ng.info", qos: .userInitiated)
    private static var notif = "ask", room: Int64?                       // 마지막으로 안 것. q 에서만

    /// 알림 허용과 남은 공간은 시스템에 물어야 하고 오래 걸릴 때가 있다. 웹 화면은 녹음을 켜기 직전에 이것을 부르므로,
    /// 기다리는 사이에 폰을 잠그면 수업이 녹음되지 않는다. 그래서 0.3초가 지나면 전에 알던 것으로 답한다. 워치도 묻지 않고 아는 것만 말한다.
    static func info(_ done: @escaping ([String: Any]) -> Void) {
        let ios = UIDevice.current.systemVersion
        q.async {
            var left = 2, over = false
            func answer() {
                if over { return }
                over = true
                var i: [String: Any] = ["ver": ver, "build": build, "os": "ios", "osVer": ios, "model": model,
                                        "mic": mic, "notif": notif, "bat": ""]
                if let w = watch() { i["watch"] = w.isEmpty ? NSNull() : w }
                if let f = room { i["free"] = f }
                if let b = built { i["built"] = b }
                done(i)
            }
            func got() { left -= 1; if left == 0 { answer() } }
            Notes.state { n in q.async { notif = n; got() } }
            DispatchQueue.global(qos: .userInitiated).async { let f = free; q.async { room = f; got() } }
            q.asyncAfter(deadline: .now() + 0.3) { answer() }
        }
    }
}
