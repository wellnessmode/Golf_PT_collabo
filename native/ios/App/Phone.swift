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

    static func info(_ done: @escaping ([String: Any]) -> Void) {
        Notes.state { n in
            done(["ver": ver, "build": build, "os": "ios", "osVer": UIDevice.current.systemVersion, "model": model,
                  "mic": mic, "notif": n, "bat": "", "watch": watch() ?? NSNull()])
        }
    }
}
