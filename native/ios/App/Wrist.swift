import Foundation
import PTCore
import WatchConnectivity

/// 애플워치와 잇는 일. 워치나 워치 앱이 없으면 아무 일도 하지 않는다. 보내는 글의 모양은 native/README.md 의 '워치로 보내는 것'.
///   - 상태가 바뀌면 마지막 상태를 놓아 둔다(applicationContext). 워치 앱을 나중에 열어도 바로 보인다. 워치 앱이 보이고 있으면 말도 한다(sendMessage).
///   - 그대로면 15초마다 말만 한다.
///   - 워치가 물으면(소식이 뜸하거나 앱을 막 열었다) 지금 상태로 답한다. 이 앱이 잠들었거나 꺼져 있으면 시스템이 화면 밖에서 켜 준다.
/// 녹음을 저장하는 줄을 잡아 두지 않게 제 줄(q)에서만 일한다. 폰을 잠가도 녹음하는 동안에는 앱이 돌고 있어 똑같이 보낸다.
final class Wrist: NSObject, WCSessionDelegate {
    static let shared = Wrist()
    private let q = DispatchQueue(label: "ng.wrist", qos: .userInitiated)
    private var s: WCSession { .default }
    private var kept: Word?, keptAt = 0.0          // 마지막으로 놓아 둔 것과 그때
    private var front: Bool { s.receivedApplicationContext["front"] as? Bool ?? false }      // 워치 앱이 앞에 있다(손목을 내려 어두워진 것도 앞이다). 워치가 놓아 둔 말이라 이 앱이 꺼졌다 켜져도 남아 있다
    private var busy = 0, fails = 0                // 답을 기다리는 말, 잇달아 닿지 못한 말
    private var idle: DispatchSemaphore?           // 기다리는 말이 없어지면 울린다(앱이 꺼지기 직전)
    private var lastBad = 0                        // 놓아 두지 못한 까닭. 같은 것은 한 번만 적는다
    private var was = ""                           // 마지막으로 적은 연결 상태

    private let lock = NSLock()
    private var known: [String: Any]?              // 웹 화면에 알려 줄 것. nil = 아직 모름
    private static let seenKey = "wrist"           // 워치 앱이 마지막으로 답하거나 물은 때(ms)
    private var seen = UserDefaults.standard.double(forKey: seenKey), saved = 0.0

    func begin() {
        guard WCSession.isSupported() else { return }          // 아이패드. Phone.watch 는 처음부터 '워치 없음'이다
        Phone.watch = { [self] in lock.lock(); defer { lock.unlock() }; return known }
        Recorder.shared.watch = { [self] w in q.async { self.say(w) } }
        s.delegate = self; s.activate()
    }

    /// 앱이 꺼지기 직전: 방금 한 말이 워치에 닿을 때까지 잠깐 기다린다
    func flush() {
        let d = DispatchSemaphore(value: 0)
        q.async { if self.busy == 0 { d.signal() } else { self.idle = d } }
        _ = d.wait(timeout: .now() + 1)
    }

    // ---- 말하기(q 에서만) ----

    /// 워치 앱이 있는가. 시스템은 깔려 있는 앱을 없다고 할 때가 있다(시뮬레이터에서 두 번 보았다). 방금 물었거나 답한 앱은 있는 것이다
    private var there: Bool { let d = Recorder.ms() - seen; return s.isPaired && (s.isWatchAppInstalled || d >= 0 && d < 600_000) }
    private func say(_ w: Word) {
        guard s.activationState == .activated, there else { return }       // 이어지면 again 이 지금 상태를 새로 묻는다
        let now = Recorder.ms(), near = s.isReachable
        // 손목을 내려 어두워진 워치에는 말이 닿지 않을 수 있다. 놓아 둔 것은 앱이 앞에 있으면 바로 건네진다(애플 설명). 그래서 그동안에는 녹음 중이면 30초마다 새로 놓는다. 그러지 않으면 어두운 화면이 금방 '확인 안 됨'이 된다.
        // 앱을 떠났으면 바뀔 때만 놓아 워치의 배터리를 아낀다. 떠났다는 소식을 놓쳤어도 한 시간이면 그만둔다(앱이 앞에 남아 있을 수 있는 시간이 길어야 한 시간이다).
        if !w.same(kept) || !near && front && w.s != .off && now - seen < 3_600_000 && now - keptAt >= 29_000 {
            do { try s.updateApplicationContext(w.json); kept = w; keptAt = now; lastBad = 0; trace("놓음", w) } catch { let c = (error as NSError).code; if c != lastBad { lastBad = c; Log.note("워치에 놓아 두지 못함 \(c)") } }
        }
        guard near else { return }
        busy += 1; trace("말함", w)
        s.sendMessage(w.json, replyHandler: { _ in self.q.async { self.fails = 0; self.met(); self.done() } }) { e in
            self.q.async {
                Log.note("워치에 말이 닿지 않음 \((e as NSError).code)"); self.done()
                if self.fails < 3 { self.fails += 1; self.q.asyncAfter(deadline: .now() + 2) { self.again() } }
            }
        }
    }
    private func done() { busy -= 1; if busy == 0 { idle?.signal(); idle = nil } }
    /// 묵은 말을 다시 보내면 워치가 때를 틀리게 안다. 언제나 지금 상태를 새로 묻는다
    private func again() { Recorder.shared.news { w in self.q.async { self.say(w) } } }

    /// 워치 앱이 답하거나 물었다
    private func met() {
        let now = Recorder.ms(); seen = now
        if now - saved > 60_000 || now < saved { saved = now; UserDefaults.standard.set(now, forKey: Self.seenKey) }
        if look() { again() }
    }
    /// 워치가 있는지, 워치 앱이 깔려 있는지. 바뀌었으면 true
    @discardableResult private func look() -> Bool {
        guard s.activationState == .activated else { return false }
        let pair = s.isPaired, app = there
        lock.lock(); known = ["pair": pair, "app": app, "seen": Int64(seen)]; lock.unlock()
        let t = "워치 \(pair ? app ? "있음" : "있음(앱 없음)" : "없음")"; if t == was { return false }
        was = t; Log.note(t); return true
    }
    private func trace(_ how: String, _ w: Word) {
        #if DEBUG
        Probe.shared.line("워치에 \(how) \(w.s) n=\(w.n) 막대=\(w.lv) t=\(w.t)\(w.why.isEmpty ? "" : " " + w.why)")
        #endif
    }

    // ---- 시스템이 부르는 것(제 줄에서 하나씩) ----

    func session(_ s: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        q.async {
            guard state == .activated else { Log.note("워치와 이을 수 없음 \((error as NSError?)?.code ?? 0)"); self.q.asyncAfter(deadline: .now() + 30) { s.activate() }; return }
            self.kept = nil; self.look(); self.again()
        }
    }
    // 워치를 다른 것으로 바꾸는 동안. 새 워치에도 보내려면 다시 켜야 한다
    func sessionDidBecomeInactive(_ s: WCSession) {}
    func sessionDidDeactivate(_ s: WCSession) { s.activate() }
    /// 워치를 짝짓거나 풀었다. 워치 앱을 깔거나 지웠다
    func sessionWatchStateDidChange(_ s: WCSession) { q.async { if self.look() { self.kept = nil; self.again() } } }
    /// 워치 앱이 앞에 나왔거나 사라졌다
    func sessionReachabilityDidChange(_ s: WCSession) {
        let near = s.isReachable
        q.async { Log.note("워치 앱이 \(near ? "앞에 나옴" : "보이지 않음")"); self.look(); if near { self.fails = 0; self.again() } }
    }
    func session(_ s: WCSession, didReceiveApplicationContext d: [String: Any]) { q.async { Log.note("워치 앱을 \(self.front ? "보는 중" : "떠남")") } }
    func session(_ s: WCSession, didReceiveMessage m: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        Recorder.shared.news { w in self.q.async { replyHandler(w.json); self.met(); self.trace("답함", w) } }
    }
    func session(_ s: WCSession, didReceiveMessage m: [String: Any]) { q.async { self.met(); self.again() } }
}
