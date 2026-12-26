#if DEBUG
import ActivityKit
import AVFAudio
import PTCore
import UIKit
import UserNotifications
import WebKit

/// 시험판에만 들어가는 도구. 앱스토어에 올리는 판(Release)에는 이 파일의 내용이 하나도 들어가지 않는다.
///   -ngURL http://localhost:8088/…   여는 주소를 시험 화면으로 바꾼다
///   -ngStrict 1                      화면 밖에서 새로 켜기를 아이폰처럼 거절한다(Gear)
///   -ngSynth 1 | 2                   마이크가 준 소리의 내용만 정해진 소리(1) · 아무 소리 없음(2)으로 바꾼다. 들어온 때와 수는 마이크의 것 그대로다.
/// 바깥(맥)에서 xcrun simctl spawn … notifyutil -p ng.… 로 끊김 따위를 흉내 낸다.
final class Probe {
    static let shared = Probe()
    static let local: Set<String> = ["localhost", "127.0.0.1"]

    var home: URL? { UserDefaults.standard.string(forKey: "ngURL").flatMap { URL(string: $0) } }
    private let synth = UserDefaults.standard.integer(forKey: "ngSynth")
    private let q = DispatchQueue(label: "ng.probe")
    private let file = URL.documentsDirectory.appendingPathComponent("probe.log")
    private var k = 0

    func line(_ s: String) {
        let t = Int64(Recorder.ms())
        q.async { [file] in
            let d = Data("\(t) \(s)\n".utf8)
            if let h = try? FileHandle(forWritingTo: file) { h.seekToEndOfFile(); h.write(d); try? h.close() } else { try? d.write(to: file) }
        }
    }

    /// 500Hz 소리. 1초마다 크게(0.5) 작게(0.05). 샘플 하나만 빠지거나 겹쳐도 물결이 어긋나 드러난다.
    func paint(_ l: inout [Float], _ r: inout [Float], _ n: Int, _ at: Double) {
        guard synth > 0 else { return }
        for i in 0..<n {
            let v = synth == 1 ? Float((k / 48_000) % 2 == 0 ? 0.5 : 0.05) * Float(sin(2 * .pi * 500 * Double(k % 96) / 48_000)) : 0
            l[i] = v; r[i] = v; k += 1
        }
    }

    func begin() {
        // 사람이 열지 않았는데 시스템이 앱을 화면 밖에서 켜는 일이 있다(미리 데우기 따위). 그때 상태가 2(화면 밖)로 남는다.
        line("앱 시작 " + UIDevice.current.systemVersion + (ProcessInfo.processInfo.environment["ActivePrewarm"] == "1" ? " 미리 데움" : ""))
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if UIApplication.shared.applicationState == .background { Probe.shared.line("화면 밖에서 켜짐") } }
        if UserDefaults.standard.bool(forKey: "ngBeat") { Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in Probe.shared.line("박동") } }
        for name in ["began", "ended", "endedno", "call", "hangup", "over", "reset", "route", "plug", "unplug", "full", "roomy", "js", "killweb", "stats", "live", "say1", "say2", "say3", "say4", "say5", "say6"] {
            let c = CFNotificationCenterGetDarwinNotifyCenter()
            CFNotificationCenterAddObserver(c, nil, { _, _, n, _, _ in if let n { Probe.shared.told(String((n.rawValue as String).dropFirst(3))) } }, "ng.\(name)" as CFString, nil, .deliverImmediately)
        }
    }

    private func told(_ what: String) {
        line("시험 신호 " + what)
        let c = NotificationCenter.default, s = AVAudioSession.sharedInstance()
        switch what {
        case "began", "call":
            // 시스템이 끊은 것과 같은 알림. 실제로 끊길 때처럼 마이크도 멈춘다(gear.rest).
            Recorder.shared.onPhone = what == "call"
            c.post(name: AVAudioSession.interruptionNotification, object: s, userInfo: [AVAudioSessionInterruptionTypeKey: NSNumber(value: AVAudioSession.InterruptionType.began.rawValue)])
            Recorder.shared.holdOff = true
        case "ended", "endedno", "hangup", "over":
            // hangup = 통화가 끝났다고 하는데 마이크는 아직 잡히지 않는다. over = 진짜 전화처럼, "끊은 쪽이 끝남"에 이어 통화 기능의 소식이 한 번 더 온다
            Recorder.shared.onPhone = false; Recorder.shared.holdOff = what == "hangup"; Recorder.shared.gear.permit = true
            if what == "over" { Recorder.shared.core.asyncAfter(deadline: .now() + 0.2) { Recorder.shared.phone(over: true) } }
            c.post(name: AVAudioSession.interruptionNotification, object: s, userInfo: [AVAudioSessionInterruptionTypeKey: NSNumber(value: AVAudioSession.InterruptionType.ended.rawValue), AVAudioSessionInterruptionOptionKey: NSNumber(value: what == "ended" ? 1 : 0)])
        case "reset": c.post(name: AVAudioSession.mediaServicesWereResetNotification, object: s)
        case "route", "plug", "unplug":
            if what != "route" { Recorder.shared.gear.fake = what == "plug" ? Route(id: "test-usb", label: "시험 수신기", ext: true) : nil }
            c.post(name: AVAudioSession.routeChangeNotification, object: s, userInfo: [AVAudioSessionRouteChangeReasonKey: NSNumber(value: AVAudioSession.RouteChangeReason.newDeviceAvailable.rawValue)])
        case "full", "roomy": Recorder.shared.noRoom = what == "full"
        case "js":
            DispatchQueue.main.async {
                let t = Date()
                Probe.web?.evaluateJavaScript("String(Date.now())") { v, e in
                    Probe.shared.line("화면에 물음: 답 \(v as? String ?? "없음") 걸린 시간 \(Int(Date().timeIntervalSince(t) * 1000))ms 오류 \((e as NSError?)?.code ?? 0) 상태 \(UIApplication.shared.applicationState.rawValue)")
                }
            }
        case "stats":
            for a in Activity<CardAttributes>.activities { line("카드 \(a.activityState) 끊김=\(a.content.state.cutAt != nil) 남은 분 \(a.content.state.left ?? -1) 기한 \(Int(a.content.staleDate?.timeIntervalSinceNow ?? -1))초") }
            let c = UNUserNotificationCenter.current()
            c.getPendingNotificationRequests { p in c.getDeliveredNotifications { d in
                Probe.shared.line("예약한 알림 \(p.map { $0.identifier }.sorted()) / 떠 있는 알림 \(d.map { $0.request.identifier }.sorted())")
                if !d.isEmpty { Probe.shared.line("시스템이 적은 배달 때 " + d.map { "\($0.request.identifier)@\(Int64($0.date.timeIntervalSince1970 * 1000))" }.sorted().joined(separator: " ")) }
            } }
        case "say1", "say2", "say3", "say4", "say5", "say6":
            // 재기: 알림을 맡기고 화면에 뜰 때까지. 1 글만, 2 소리도, 3 긴급, 4·6 우리가 쓰는 그대로 곧바로, 5 그대로 3초 뒤(Notes.say 와 같은 꼴)
            let k = UNMutableNotificationContent(), n = Int(what.suffix(1)) ?? 0, t = Recorder.ms()
            k.title = "시험 알림 \(n)"; k.body = "글"
            if n != 1 && n != 3 { k.sound = .default }
            if n >= 3 { k.interruptionLevel = .timeSensitive }
            if n >= 4 { k.relevanceScore = 1; k.threadIdentifier = "rec" }
            let after = n == 5 ? UNTimeIntervalNotificationTrigger(timeInterval: 3, repeats: false) : nil
            UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: what, content: k, trigger: after)) { e in Probe.shared.line("\(what) 받아들임 \(e == nil) \(Int(Recorder.ms() - t))ms") }
        case "live":
            let ask = """
            var n = navigator.serviceWorker, g = n ? await Promise.race([n.ready, new Promise(function (k) { setTimeout(k, 8000); })]) : null;
            return 'bridge=' + !!window.NGNative + ' os=' + (window.NGNative && NGNative.os) + ' ua=' + /NGPT\\//.test(navigator.userAgent) + ' sw=' + !!(g && g.active) + ' controlled=' + !!(n && n.controller) + ' path=' + location.pathname + ' caches=' + (await caches.keys()).length;
            """
            DispatchQueue.main.async { Probe.web?.callAsyncJavaScript(ask, arguments: [:], in: nil, in: .page) { r in
                switch r { case .success(let v): Probe.shared.line("실제 주소 " + (v as? String ?? "")); case .failure(let e): Probe.shared.line("실제 주소 오류 \((e as NSError).code)") }
            } }
        case "killweb": DispatchQueue.main.async { Probe.web?.perform(NSSelectorFromString("_killWebContentProcessAndResetState")) }
        default: break
        }
    }

    /// 화면(웹)을 그리는 프로세스의 번호. 시험이 시스템의 기록에서 그 프로세스를 재웠는지 찾을 때 쓴다.
    func page(_ w: WKWebView) {
        let k = "_webProcessIdentifier"; if w.responds(to: NSSelectorFromString(k)), let n = w.value(forKey: k) as? Int { line("웹 프로세스 \(n)") }
    }
    private static var web: WKWebView? {
        func find(_ v: UIView) -> WKWebView? { if let w = v as? WKWebView { return w }; for s in v.subviews { if let w = find(s) { return w } }; return nil }
        for case let s as UIWindowScene in UIApplication.shared.connectedScenes { for w in s.windows { if let x = find(w) { return x } } }
        return nil
    }
}
#endif
