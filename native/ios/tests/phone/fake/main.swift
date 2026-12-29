import AVFAudio
import CAudio
import CallKit
import Foundation
import PTCore
import UIKit
import UserNotifications

// 상황 하나를 겪게 하고 소리를 잃지 않았는지 본다. 쓰는 법은 phone.py
setvbuf(stdout, nil, _IOLBF, 0)
let s = AVAudioSession.sharedInstance(), app = UIApplication.shared, rec = Recorder.shared
let what = CommandLine.arguments.dropFirst().first ?? "", opt = Set(CommandLine.arguments.dropFirst(2)), env = ProcessInfo.processInfo.environment
let usb = AVAudioSessionPortDescription("usb", "수신기", .usbAudio, 2), one = AVAudioSessionPortDescription("one", "한 채널 수신기", .usbAudio, 1)
var wrong = 0
func num(_ k: String, _ d: Double) -> Double { env[k].flatMap(Double.init) ?? d }
func say(_ t: String) { print(stamp(), "◆", t) }
func rest(_ x: Double) { Thread.sleep(forTimeInterval: x) }
func expect(_ ok: Bool, _ t: String) { if !ok { wrong += 1; print("틀림:", t) } }
func onMain(_ f: @escaping () -> Void) { let d = DispatchSemaphore(value: 0); DispatchQueue.main.async { f(); d.signal() }; d.wait() }

/// 워치로 보낸 말. 언제 보아도 폰의 상태와 같아야 하고 차례는 늘 커져야 한다
let ears = NSLock(); var words = [Word]()
rec.watch = { w in ears.lock(); if let o = words.last, w.n <= o.n { wrong += 1; print("틀림: 워치에 한 말의 차례 \(o.n) → \(w.n)") }; words.append(w); ears.unlock() }
func word() -> Word { ears.lock(); defer { ears.unlock() }; return words.last ?? Word() }
func wrist(_ x: RecState?) {
    guard let x else { return }
    let w = word(), t = Int64(Recorder.ms()); expect(w.s == (!x.on ? .off : x.cut.isEmpty ? .rec : .cut) && (x.cut.isEmpty || w.why == x.cut), "워치에는 \(w.s) \(w.why) 라고 했다")
    if x.on { expect(t - w.t < 16_000, "워치에 \(t - w.t)ms 동안 말하지 않았다"); if x.cut.isEmpty { expect(w.lv > 0 || t - w.t < 3_500 || w.dead || fk.zero == 1 || fk.silent == 1 || what == "chaos", "소리가 들어오는데 워치의 막대가 비어 있다") } }
}

func start(_ mic: String = "") -> Bool {
    let d = DispatchSemaphore(value: 0), n = Recorder.ms(); var ok = false
    rec.start(rid: "les1", plan: Plan(startAt: n, endAt: n + 3e6, until: n + 4.2e6), mic: mic, again: false) { r in if case .success = r { ok = true } else { print(stamp(), "  켜지 못함 \(r)") }; d.signal() }
    d.wait(); return ok
}
/// "마이크가 빠졌습니다"가 울린 횟수. 어떤 알림도 녹음이 끊긴 때에 폰 마이크로 녹음한다고 해서는 안 된다
func slips() -> Int { Box.log.filter { $0.contains("마이크가 빠졌") || $0.contains("폰 마이크로 녹음") }.count }
func report() { print(stamp(), "  울린 알림 \(Box.log), 떠 있는 것 \(Box.up), 예약한 것 \(Box.pending), 카드 \(Card.looks)") }
/// 화면이 마이크 목록을 물었다
func look() { let d = DispatchSemaphore(value: 0); rec.mics { print("  목록 \($0.map { $0["label"]! })"); d.signal() }; d.wait() }
func stop() { let d = DispatchSemaphore(value: 0); rec.stop(rid: "les1") { _ in d.signal() }; d.wait() }
/// 앱이 잠들어 있으면 nil
func state() -> RecState? { if Sleep.on { return nil }; let d = DispatchSemaphore(value: 0); var x = RecState(); rec.state { x = $0; d.signal() }; d.wait(); return x }
func lock() { onMain { app.applicationState = .background; fk.bg = 1 }; rec.front(false); say("폰을 잠금") }
func unlock() { onMain { app.applicationState = .active; fk.bg = 0; Sleep.wake() }; rec.front(true); say("앱을 엶") }
func plug(_ p: AVAudioSessionPortDescription) { say(p.portName + "를 꽂음"); s.ports.append(p); s.rerouted() }
func pull() { say("수신기가 빠짐"); s.ports.removeLast(); s.rerouted() }
func ring() { say("전화를 받음"); s.inCall = true; CXCallObserver.now = [CXCall()]; s.began() }
/// 통화가 끝나면 "끊은 쪽이 끝남"과 통화 기능의 소식이 잇달아 온다. 사이가 얼마나 벌어지는지는 정해져 있지 않다.
func hangUp(_ gap: Double) {
    say("전화가 끝남"); s.inCall = false; CXCallObserver.now = []; onMain { Sleep.wake() }; s.ended(); rest(gap)
    let c = CXCall(); c.hasEnded = true; rec.core.async { rec.callObserver(CXCallObserver(), callChanged: c) }
}

func line(_ x: RecState?) -> String {
    guard let x else { return "앱이 잠듦, 듣는 유닛 \(fk.running)개" }
    return String(format: "%@ 저장 %.1f초/%.1f초", !x.on ? "꺼짐" : x.cut.isEmpty ? "녹음 중" : "끊김(\(x.cut))", Double(x.total) / 16000, (Recorder.ms() - (x.marks.first?.t ?? 0)) / 1000) + " 표시 \(x.marks.map { $0.k })"
}
/// 지금 녹음 중이고, 켠 때부터 지금까지 잃은 소리가 lost 초를 넘지 않는다
func whole(_ lost: Double = 0, _ kinds: [String]? = ["start"]) {
    let x = state(); print(stamp(), "  [지금]", line(x)); wrist(x)
    guard let x, x.on, x.cut.isEmpty else { expect(false, "녹음이 이어지고 있지 않다"); return }
    let got = Double(x.total) / 16000, secs = (Recorder.ms() - (x.marks.first?.t ?? 0)) / 1000
    expect(got > secs - lost - 0.4 && got < secs + 0.1, String(format: "흐른 시간 %.1f초, 저장된 소리 %.1f초", secs, got))
    if let kinds { expect(x.marks.map { $0.k } == kinds, "표시가 다르다") }
    // 샘플 자리로 셈한 끝의 시각이 지금과 맞는가(끊겼던 만큼 표시가 시각을 바로잡는다)
    if let m = x.marks.last { let end = m.t + Double(x.total - m.o) / 16; expect(abs(Recorder.ms() - end) < 500, "표시로 셈한 끝이 지금과 \(Int(Recorder.ms() - end))ms 어긋난다") }
}
func sound() -> [Double] {
    guard let i = rec.store.info("les1"), let d = try? rec.store.read("les1", off: max(0, i.total - 480_000), len: min(i.total, 480_000)) else { return [] }
    return d.withUnsafeBytes { $0.bindMemory(to: Int16.self).map { Double($0) / 32768 } }
}
/// 마지막 1초에 두 송신기의 소리가 다 있는가
func both() {
    let x = Array(sound().suffix(16_000))
    func size(_ hz: Double) -> Double { var a = 0.0, b = 0.0; for (k, v) in x.enumerated() { a += v * cos(2 * .pi * hz * Double(k) / 16000); b += v * sin(2 * .pi * hz * Double(k) / 16000) }; return 2 * (a * a + b * b).squareRoot() / Double(max(1, x.count)) }
    print(stamp(), String(format: "  첫 송신기 %.3f, 둘째 송신기 %.3f", size(500), size(1000))); expect(size(500) > 0.05 && size(1000) > 0.05, "두 송신기의 소리가 다 있어야 한다")
}
/// 물결이 한 번도 어긋나지 않았는가(어긋난 만큼을 ms 로. 샘플 하나는 0.02ms)
func smooth() {
    let x = sound(); var last = Double.nan, most = 0.0
    for w in stride(from: 640, to: x.count - 320, by: 320) {
        var a = 0.0, b = 0.0; for k in 0 ..< 320 { let c = 2 * .pi * Double(k % 32) / 32; a += x[w + k] * cos(c); b += x[w + k] * sin(c) }
        let p = atan2(a, b); if !last.isNaN { let j = (p - last).remainder(dividingBy: 2 * .pi); most = max(most, abs(j) / .pi) }; last = p
    }
    print(stamp(), String(format: "  가장 크게 어긋난 물결 %.3fms", most)); expect(most < 0.05, "바꿔 듣는 자리에서 소리가 빠지거나 겹쳤다")
}

/// 정해진 씨앗에서 나오는 마구잡이 수(같은 씨앗이면 늘 같은 차례)
struct Dice { var x: UInt64; mutating func roll(_ n: Int) -> Int { x &+= 0x9E37_79B9_7F4A_7C15; var z = x; z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9; z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB; return Int((z ^ (z >> 31)) % UInt64(n)) } }
/// 45초 동안 온갖 일을 마구 겪게 하고, 모두 끝난 뒤 앱을 열면 녹음이 이어지는지 본다. 그 사이에 멎거나, 마이크를 겹쳐 쥔 채로 남거나, 같은 소리를 두 번 저장하면 안 된다.
func chaos(_ seed: UInt64) {
    var d = Dice(x: seed), busy = "", out = false; if d.roll(2) == 0 { setenv("HARD", "1", 1) }; if seed % 5 == 2 { setenv("START", "0.3", 1) }
    s.hush = [1, 4].contains(seed % 7); let late = [2, 4].contains(seed % 7)       // 채널 수나 마이크가 늦게, 때로는 아무 말 없이 바뀌는 폰
    s.blank = seed % 7 == 5; if s.blank { s.hush = false }
    s.strict = d.roll(3) > 0; s.lazy = d.roll(2) == 0; if d.roll(2) == 0 { s.ports.append(usb) }
    expect(start(), "켜져야 한다"); let end = Date().addingTimeInterval(45)
    while Date() < end {
        rest([0.02, 0.05, 0.1, 0.25, 0.6, 1.2, 2.5, 5][d.roll(8)])
        switch d.roll(16) {
        case 0, 1, 2: if s.ports.count > 1 { pull() } else { if late { s.held = s.ports[0] }; plug(d.roll(3) > 0 ? usb : one); if late { s.soon { s.held = nil } } }
        case 3, 4: out.toggle(); out ? lock() : unlock()
        case 5: if busy.isEmpty { busy = "call"; ring() }
        case 6: if busy.isEmpty { busy = "siri"; say("다른 것이 끊음"); s.inCall = true; s.began() }
        case 7, 8, 9: if busy == "call" { hangUp([0, 0.1, 0.2, 0.35, 0.5][d.roll(5)]) } else if busy == "siri" { say("끊은 쪽이 끝남"); s.inCall = false; onMain { Sleep.wake() }; s.ended() }; busy = ""
        case 10: fk.silent = 1 - fk.silent; say("소리를 \(fk.silent == 1 ? "주지 않음" : "다시 줌")")
        case 11: fk.zero = 1 - fk.zero; say(fk.zero == 1 ? "0 만 줌" : "0 이 아닌 소리를 줌")
        case 12: s.outRate = s.outRate == nil ? 44100 : nil; say("빠르기 \(s.outRate ?? 48000)"); s.rerouted()
        case 13: if d.roll(2) == 0 { say("시스템이 듣던 것을 끔"); fkStopAll() } else { say("소리 기능이 다시 시작됨"); fkStopAll(); NotificationCenter.default.post(name: AVAudioSession.mediaServicesWereResetNotification, object: s) }
        case 14: s.otherPlaying.toggle(); say("다른 앱 소리 \(s.otherPlaying)"); if s.otherPlaying, fk.mix == 0, fk.running > 0, busy.isEmpty { s.began(); fk.permit = 0; s.ended() }
        default: if !out { say("화면이 다시 잡으라고 함"); let w = DispatchSemaphore(value: 0); rec.start(rid: "les1", plan: Plan(startAt: 1, endAt: Recorder.ms() + 3e6, until: Recorder.ms() + 4e6), mic: "", again: d.roll(2) == 0) { _ in w.signal() }; expect(w.wait(timeout: .now() + 9) == .success, "답하지 않는다") }
        }
    }
    say("모두 끝남"); s.inCall = false; CXCallObserver.now = []; s.otherPlaying = false; fk.silent = 0; fk.zero = 0
    if !busy.isEmpty { onMain { Sleep.wake() }; s.ended() }
    if !out { lock(); rest(0.3) }; unlock(); rest(8); whole(1e9, nil); if s.ports.last === usb { both() }
    expect(fk.running == 1, "듣는 유닛이 \(fk.running)개"); expect(fk.mix == 1, "함께 쓰는 것으로 돌아가야 한다")
    let m = state()?.marks ?? []; print("  표시 \(m.map { "\($0.k) \($0.o) \(Int($0.t - m[0].t))" })")
    for (a, b) in zip(m, m.dropFirst()) { expect(b.o >= a.o && b.t > a.t - 60 + Double(b.o - a.o) / 16, "\(a.o)~\(b.o) 에서 소리가 겹쳤다") }
    stop(); rest(1); expect(fk.running == 0 && fk.active == 0, "끄면 마이크를 놓아야 한다(\(fk.running), \(fk.active))")
}

s.strict = opt.contains("strict"); s.blank = opt.contains("blank"); s.otherPlaying = opt.contains("music"); let bg = opt.contains("bg")
Sleep.watch()
DispatchQueue.global().async {
    if what != "after" { rec.front(true) }
    switch what {
    case "unplug":          // 수신기로 녹음하다 잠근 채 수신기가 빠진다. 듣던 유닛은 폰 마이크로 그대로 이어진다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); pull(); rest(opt.contains("long") ? 38 : 8); whole()
    case "pause":           // 채널 수가 같은 마이크로 바뀌는데, 바뀌는 동안 소리가 쉰다
        let p = num("PAUSE", 1); s.ports.append(one); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); fk.silent = 1; pull(); rest(p); fk.silent = 0; rest(6); whole(p + 0.3, nil)
    case "zeros":           // 시스템이 14초 동안 0 만 주다가 다시 소리를 준다
        expect(start(), "켜져야 한다"); rest(3); lock(); rest(1); say("마이크가 0 만 줌"); fk.zero = 1; rest(14); say("다시 소리를 줌"); fk.zero = 0; rest(4); whole()
    case "late":            // 스스로 이어진 한참 뒤에야 "끊은 쪽이 끝남"이 온다
        expect(start(), "켜져야 한다"); rest(3); say("시스템이 끊음"); s.began(); rest(4); lock(); rest(0.5); say("끊은 쪽이 끝남"); s.ended(); rest(5); whole(2.6, ["start", "back"])
    case "dies":            // 수신기가 빠지고 0.75초 뒤에 시스템이 앞의 유닛을 끈다
        s.ports.append(opt.contains("two") ? usb : one); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); let n = fkMark(); pull(); rest(0.75); say("시스템이 앞의 유닛을 끔"); fkKill(n); rest(7)
        if env["HARD"] == nil { whole(0.6, nil) } else { print(stamp(), "  [지금]", line(state()), "울린 알림 \(Box.out)"); expect(Box.out.contains("cut1"), "새로 켜는 것을 iOS 가 모두 거절하면 알리기라도 해야 한다") }
    case "call":            // 잠근 채 통화가 끝난다
        expect(start(), "켜져야 한다"); rest(3); lock(); rest(1); ring(); rest(6); expect(state()?.label == "아이폰 마이크", "끊긴 동안 마이크 이름이 사라졌다"); hangUp(num("DELTA", 0.2)); rest(5); whole(8, ["start", "back"])
    case "longcall":        // 통화가 길어 앱이 잠들었다가, 끝나면 시스템이 깨운다
        expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); ring(); rest(40); expect(Sleep.on, "통화하는 동안 앱이 잠들어야 한다"); print("  울린 알림 \(Box.out), 예약한 알림 \(Box.pending)")
        expect(Box.out == ["cut1"] && Box.pending == ["cut2", "cut3", "cut4", "over"], "잠들기 전에 모두 예약해 두어야 한다"); hangUp(0.3); rest(8); whole(43, ["start", "back"]); expect(!Box.pending.contains { $0.hasPrefix("cut") }, "이어지면 거둔다")
    case "startcut":        // 켜는 도중에 끊겼다가 1초 뒤에 돌려받는다
        DispatchQueue.global().asyncAfter(deadline: .now() + 0.05) { say("시스템이 끊음"); s.began(); rest(1); say("끊은 쪽이 끝남"); s.ended() }
        expect(start(), "켜져야 한다"); rest(2); whole()
    case "reset":           // 시스템의 소리 기능이 다시 시작된다
        expect(start(), "켜져야 한다"); rest(3); say("소리 기능이 다시 시작됨"); fkStopAll(); NotificationCenter.default.post(name: AVAudioSession.mediaServicesWereResetNotification, object: s); rest(5); whole(0.8, nil)
    case "rate":            // 하드웨어가 44.1kHz 로 돈다(블루투스 스피커를 붙인 때 따위). 조각이 4096 보다 커진다
        if opt.contains("mid") { expect(start(), "켜져야 한다"); rest(3); say("44.1kHz 로 바뀜"); s.outRate = 44100; s.rerouted() } else { s.outRate = 44100; s.settle(); expect(start(), "켜져야 한다") }
        rest(6); print(stamp(), "  마지막 조각 \(fk.last)"); expect(fk.last > 4096, "흉내가 바르지 않다"); whole()
    case "plug":            // 녹음 중에 두 채널 수신기를 꽂는다
        s.lazy = opt.contains("lazy"); s.hush = opt.contains("hush"); expect(start(), "켜져야 한다"); rest(2); if bg { lock(); rest(1) }; if s.hush { rest(4) }
        if opt.contains("held") { s.held = s.ports[0]; plug(usb); s.soon { s.held = nil } } else if opt.contains("mum") { say("수신기를 꽂음(아무 말 없이)"); s.ports.append(usb); s.settle() } else { plug(usb) }
        rest(opt.contains("mum") ? 9 : 4)
        if opt.contains("open") { for _ in 0 ..< 4 { s.rerouted(); rest(0.3) }; whole(); unlock(); rest(3) }     // 잠근 동안에는 새것이 모두 거절되고, 앱을 열면 된다
        whole(); both()
    case "plugged":         // 처음부터 꽂고 켠다
        s.lazy = opt.contains("lazy"); s.hush = opt.contains("hush"); if opt.contains("held") { s.held = s.ports[0] }
        if !opt.contains("none") { s.ports.append(usb) }; expect(start(), "켜져야 한다"); rest(7); whole(); if !opt.contains("none") { both() }
        print("  켠 유닛 \(fkMark())개"); expect(fkMark() <= (s.lazy || opt.contains("held") ? 3 : 1), "까닭 없이 마이크를 새로 잡았다")
    case "flap":            // 꽂는 자리가 헐거워 짧게 여러 번 바뀐다
        expect(start(), "켜져야 한다"); rest(2); if bg { lock(); rest(1) }
        for _ in 0 ..< 5 { plug(usb); rest(0.12); pull(); rest(0.09) }
        plug(usb); rest(4); whole(); both(); expect(state()?.label == "수신기", "지금 마이크의 이름이 다르다")
    case "swap":            // 채널 수가 같은 마이크로 여섯 번 바꿔 듣는다
        s.ports.append(one); expect(start(), "켜져야 한다"); rest(3); if bg { lock(); rest(1) }
        for _ in 0 ..< 3 { pull(); rest(1.3); plug(one); rest(1.7) }
        whole(); smooth()
    case "newdead":         // 새로 켠 유닛이 켜지기만 하고 소리를 주지 않는다. 앞의 것은 잘 듣고 있다
        s.ports.append(one); expect(start(), "켜져야 한다"); rest(3); if !opt.contains("fg") { lock(); rest(1) }
        fk.mute = fkMark(); pull(); rest(6); whole(); smooth()
    case "stop":            // 새 마이크를 잡는 도중에 끈다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); if opt.contains("mute") { fk.mute = fkMark() }; pull(); rest(0.2); stop(); rest(1.5)
        print("  듣는 유닛 \(fk.running)개, 세션 \(fk.active)"); expect(fk.running == 0 && fk.active == 0, "끄면 마이크를 놓아야 한다"); expect(state()?.on == false, "꺼져야 한다")
    case "video":           // 트레이너가 유튜브를 본다. 혼자 쓰는 것으로 잡혀 있으면 그때 끊긴다
        expect(start(), "켜져야 한다"); rest(2); lock()
        if opt.contains("alone") { rest(1); s.began(); fk.permit = 0; rest(1); s.ended(); rest(2); expect(fk.mix == 0, "흉내가 바르지 않다"); unlock(); rest(1); lock() }
        rest(1); say("유튜브를 봄"); s.otherPlaying = true; if fk.mix == 0 { s.began() }; rest(5); whole(2.5, nil); expect(fk.mix == 1, "앱을 열면 함께 쓰는 것으로 돌아가야 한다")
    case "notif":           // 녹음이 켜진 뒤에야 알림을 허용한다. 그때 바로 "갑자기 꺼짐" 알림이 예약되어야 한다
        Box.may = "ask"; expect(start(), "켜져야 한다"); rest(4); expect(Box.pending.isEmpty, "흉내가 바르지 않다"); let ok = !opt.contains("no")
        say(ok ? "알림을 허용함" : "알림을 거절함"); Box.answer(ok); rest(0.3); print("  예약한 알림 \(Box.pending)"); expect(Box.pending == (ok ? ["dead"] : []), "허용하면 바로, 거절하면 아무것도")
        rest(2); if ok { lock(); rest(1); ring(); rest(4); expect(Box.out == ["cut1"], "끊기면 알려야 한다"); hangUp(0.2); rest(3); whole(6, ["start", "back"]) } else { whole() }
    case "dying":           // 녹음 중에 앱을 밀어서 끈다. 워치에도 멈췄다고 말한 뒤에 꺼진다
        expect(start(), "켜져야 한다"); rest(2); lock(); rest(1); let at = Recorder.ms(); if opt.contains("cut") { ring(); rest(6) }
        say("앱을 밀어서 끔"); rec.dying(); let w = word(); print("  워치에 한 말 \(w)"); expect(w.s == .cut && w.why == "err", "멈췄다고 말해야 한다"); expect(abs(Double(w.cutAt) - at) < 700, "멈춘 때가 \(Double(w.cutAt) - at)ms 다르다"); expect(w.at > 0 && w.end > w.at, "수업 시각이 빠졌다"); print("끝 워치에 \(w.s) \(w.why)"); exit(wrong == 0 ? 0 : 1)
    case "crash":           // 아무 말 없이 꺼진다(다음 상황 "after" 의 앞 이야기)
        expect(start(), "켜져야 한다"); rest(4); lock(); rest(12); UserDefaults.standard.synchronize(); print("끝 아무 말 없이 꺼짐"); fflush(stdout); _exit(0)
    case "after":           // 갑자기 꺼진 뒤에 시스템이 앱을 화면 밖에서 켠다(워치가 물었다). 녹음 중이라고도 꺼졌다고도 하지 않고 멈췄다고 답한다
        func ask() -> Word { let d = DispatchSemaphore(value: 0); var x = Word(); rec.news { x = $0; d.signal() }; d.wait(); return x }
        let old = rec.store.info("les1"), a = ask(); print("  답 \(a)"); expect(a.s == .cut && a.why == "err", "멈췄다고 답해야 한다"); expect(abs(Double(a.cutAt) - (old?.t1 ?? 0)) < 50, "마지막 소리의 때여야 한다"); expect(a.end - a.at == 3_000_000, "수업 시각을 잊었다")
        say("사람이 앱을 엶"); rec.front(true); rest(0.3); expect(word().s == .off, "연 뒤에는 꺼졌다고 말해야 한다"); expect(ask().s == .off, "다시 물어도 같아야 한다"); expect(start(), "켜져야 한다"); rest(3); whole(1e9, nil); expect(word().n > a.n, "차례")
    // ---- 바깥 마이크가 빠진 것을 알리는가 ----
    case "slip":            // 잠근 채 수신기가 빠져 그대로 있다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); pull(); rest(3); expect(Box.log.isEmpty, "헐거워 잠깐 빠진 것일 수 있다"); for _ in 0 ..< 50 where slips() == 0 { rest(0.1) }; expect(slips() == 1, "5초 뒤에 알려야 한다"); rest(60.5); report(); expect(slips() == 2 && Box.pending == ["dead", "mic3"], "1분 뒤에 한 번 더"); whole()
    case "slipcall":        // 빠진 뒤에 전화가 온다. 녹음하지 않는 동안에 녹음한다고 말하면 안 된다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); pull(); rest(10); expect(slips() == 1, "알려야 한다"); ring(); rest(62); report()
        expect(slips() == 1 && !Box.up.contains { $0.hasPrefix("mic") }, "통화하는 동안에 폰 마이크로 녹음한다고 한다"); hangUp(0.3); rest(9); report(); expect(slips() == 2, "이어지면 처음부터 다시 알린다"); whole(66, nil)
    case "callroute":       // 통화하는 동안 시스템이 폰 마이크를 보여 준다. 수신기는 그대로 꽂혀 있다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(1); s.held = s.ports[0]; ring(); s.rerouted(); rest(20); s.held = nil; hangUp(0.3); s.rerouted(); rest(12); report(); expect(slips() == 0, "꽂혀 있는데 빠졌다고 한다"); whole(24, nil); expect(state()?.label == "수신기", "수신기로 돌아와야 한다")
    case "loose":           // 자리가 헐거워 3초 빠졌다가 2초 붙기를 네 번
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(1); for _ in 0 ..< 4 { pull(); rest(3); plug(usb); rest(2) }; rest(8); report(); expect(Box.log.isEmpty && Box.pending == ["dead"], "잠깐 빠진 것은 알리지 않는다"); whole(); both()
    case "again":           // 알린 뒤에 다시 꽂는다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); pull(); rest(15); expect(slips() == 1, "알려야 한다"); plug(usb); rest(4); report(); expect(Box.up.isEmpty && Box.pending == ["dead"], "다시 꽂으면 모두 거둔다"); whole(); both()
    case "slipopen":        // 알림을 보고 앱을 열었다가 다시 잠근다. 본 것은 더 말하지 않는다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(2); pull(); rest(10); expect(slips() == 1, "알려야 한다"); unlock(); rest(2); expect(Box.up.isEmpty && Box.pending == ["dead"], "열면 거둔다"); lock(); rest(12); report(); expect(slips() == 1, "본 것을 또 알린다"); whole()
    case "slipseen":        // 앱이 화면에 있을 때 빠진다. 화면이 말한다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); pull(); rest(3); lock(); rest(9); report(); expect(Box.log.isEmpty, "화면에서 본 것을 또 알린다"); whole()
    case "phoneonly":       // 처음부터 폰 마이크다
        expect(start(), "켜져야 한다"); rest(3); lock(); rest(12); report(); expect(Box.log.isEmpty, "빠진 것이 없다"); whole()

    case "talk":            // 두 사람이 송신기를 하나씩 달고 번갈아 말한다. 짧은 대답도 빠지면 안 된다
        s.ports.append(usb); fk.talk = num("NOISE", 0.0002); expect(start(), "켜져야 한다"); if bg { rest(2); lock() }; rest(30); let x = sound(); var one = 0, two = 0
        func size(_ hz: Double, _ a: Int) -> Double { var p = 0.0, q = 0.0; for k in a ..< a + 160 { p += x[k] * cos(2 * .pi * hz * Double(k) / 16000); q += x[k] * sin(2 * .pi * hz * Double(k) / 16000) }; return (p * p + q * q).squareRoot() / 80 }
        for a in stride(from: 0, to: x.count - 160, by: 160) { if size(500, a) > 0.05 { one += 1 } else if size(1000, a) > 0.05 { two += 1 } }
        let all = Double(x.count) / 16000; print(String(format: "  첫 사람 %.1f초, 둘째 사람 %.1f초 / 모두 %.1f초", Double(one) / 100, Double(two) / 100, all)); expect(Double(two) / 100 > all / 6 * 1.7 * 0.8, "둘째 사람의 말이 빠졌다"); expect(Double(one) / 100 > all / 6 * 3 * 0.8, "첫 사람의 말이 빠졌다")
    case "mute":            // 송신기가 꺼져 빈 소리만 온다. 잠금 화면 카드도 그렇게 말해야 한다
        s.ports.append(usb); expect(start(), "켜져야 한다"); rest(3); lock(); rest(1); fk.zero = 1; rest(63); report(); expect(Card.looks.last == "quiet" && Box.out == ["mute"], "소리가 없는데 카드가 녹음 중이라고 한다"); fk.zero = 0; rest(2); report(); expect(Card.looks.last == "rec" && Box.up.isEmpty, "소리가 나면 거둔다"); whole()
    case "locked":          // 켜자마자 폰을 잠가 켜지 못한다. 앱이 잠들어도 되풀이해 알리도록 미리 맡긴다
        lock(); rest(0.3); expect(!start(), "흉내가 바르지 않다"); rest(4); report(); expect(Box.out == ["late"] && Box.pending == ["late2", "late3"], "1분 뒤와 3분 뒤에도 알려야 한다")
        unlock(); rest(1); expect(Box.pending.isEmpty && Box.up.isEmpty, "앱을 열면 모두 거둔다"); expect(start(), "켜져야 한다"); rest(3); expect(Box.pending == ["dead"], "켜지면 갑자기 꺼짐만 남는다"); whole()
    case "headset":         // 고른 무선 헤드셋이 잠깐 끊겼다 돌아온다(tell = 시스템이 돌아온 것을 알려 준다)
        let h = AVAudioSessionPortDescription("bt", "헤드셋", .bluetoothHFP, 1); s.ports.append(h); look(); expect(start("bt"), "켜져야 한다"); rest(3); expect(state()?.label == "헤드셋", "흉내가 바르지 않다")
        say("헤드셋이 끊김"); s.ports.removeLast(); s.rerouted(); rest(8); expect(state()?.label == "아이폰 마이크", "폰 마이크로 이어 간다"); say("헤드셋이 돌아옴"); s.ports.append(h); if opt.contains("tell") { s.rerouted() }; for _ in 0 ..< 2 { rest(5); look(); _ = start("bt") }; rest(4); whole(3, nil); expect(state()?.label == "헤드셋", "돌아온 헤드셋을 쓰지 않는다")
    case "headsetgone":     // 돌아오지 않는다. 듣고 있는 것을 자꾸 건드리면 안 된다
        let h = AVAudioSessionPortDescription("bt", "헤드셋", .bluetoothHFP, 1); s.ports.append(h); look(); expect(start("bt"), "켜져야 한다"); rest(3); lock(); rest(1); s.ports.removeLast(); s.rerouted(); rest(6); let a = s.sets, b = fkMark(); rest(20); print("  그 뒤 20초 동안 쓰는 방식 \(s.sets - a)번, 새 유닛 \(fkMark() - b)개"); expect(s.sets == a && fkMark() == b, "까닭 없이 마이크를 건드린다"); whole(3, nil)
    case "headsetusb":      // 돌아오지 않는 대신 수신기를 꽂는다
        let h = AVAudioSessionPortDescription("bt", "헤드셋", .bluetoothHFP, 1); s.ports.append(h); look(); expect(start("bt"), "켜져야 한다"); rest(3); s.ports.removeLast(); s.rerouted(); rest(4); plug(usb); rest(4); expect(state()?.label == "수신기", "수신기로 들어야 한다"); whole(3, nil); both()
    case "chaos": chaos(UInt64(num("SEED", 1)))
    default: expect(false, "모르는 상황 \(what)")
    }
    let end = state(); wrist(end); print("끝 " + line(end)); exit(wrong == 0 ? 0 : 1)
}
dispatchMain()
