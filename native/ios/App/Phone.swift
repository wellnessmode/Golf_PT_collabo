import AVFAudio
import UIKit

/// 폰과 앱에 대해 웹 화면에 알려 주는 것
enum Phone {
    static let ver = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    static let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0"
    static var model: String { var u = utsname(); uname(&u); return withUnsafeBytes(of: &u.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) } }

    static var mic: String {
        switch AVAudioApplication.shared.recordPermission { case .granted: return "ok"; case .denied: return "no"; default: return "ask" }
    }
    static func askMic(_ done: @escaping (Bool) -> Void) {
        if AVAudioApplication.shared.recordPermission != .undetermined { done(mic == "ok"); return }
        AVAudioApplication.requestRecordPermission { done($0) }
    }

    /// 워치 상태 {pair, app, seen}. 워치 연결을 만들 때 채운다.
    static var watch: () -> [String: Any]? = { nil }

    /// 폰에 남은 저장 공간(바이트). 필요하면 시스템이 스스로 비워 주는 자리까지 센 값이다: 폰 설정에 보이는 것과 같고, 그것까지 모자랄 때만 사람이 지워야 한다. 모르면 nil
    private static var free: Int64? {
        if let n = try? URL.homeDirectory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage, n > 0 { return n }
        let n = Recorder.shared.room(); return n == Int.max ? nil : Int64(n)
    }

    static func info(_ done: @escaping ([String: Any]) -> Void) {
        let ios = UIDevice.current.systemVersion
        Notes.state { n in
            DispatchQueue.global(qos: .userInitiated).async {           // 남은 공간을 묻는 일은 오래 걸릴 때가 있다
                var i: [String: Any] = ["ver": ver, "build": build, "os": "ios", "osVer": ios, "model": model,
                                        "mic": mic, "notif": n, "bat": "", "watch": watch() ?? NSNull()]
                if let f = free { i["free"] = f }
                done(i)
            }
        }
    }
}
