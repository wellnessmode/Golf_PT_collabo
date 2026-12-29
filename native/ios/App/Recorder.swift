import AVFAudio
import CallKit
import PTCore
import UIKit

struct Oops: Error { let code: String; let msg: String }

/// 녹음기. 화면(웹)이 잠들어도, 다시 켜져도 이것은 그대로 돈다.
///
/// 줄이 두 개다. core 는 상태와 저장을 맡고 절대 오래 기다리지 않는다. 마이크를 잡고 놓는 일(gear)은 따로 돈다.
/// 끊김과 이어짐은 "실제로 소리가 들어왔는가"로만 정한다. 시스템이 된다고 했어도 소리가 오지 않으면 끊긴 것이다.
final class Recorder: NSObject, CXCallObserverDelegate {
    static let shared = Recorder()

    let core = DispatchQueue(label: "ng.core", qos: .userInitiated)
    let gear = Gear()
    let store: RecStore
    private let logic = RecLogic()
    private let meter = Meter(), down = Down3()
    private var mixer = Mixer()
    private let calls = CXCallObserver()
    private let card = Card()

    /// 상태가 바뀔 때마다(웹 화면)
    var tell: ((RecState) -> Void)?
    /// 바뀔 때와 15초마다(워치로 보낼 말). 받는 쪽은 Wrist 이고, 이 줄(core)을 잡아 두면 안 된다.
    var watch: ((Word) -> Void)?

    private struct Ask { var rid: String; var plan: Plan; var at: Double; var done: [(Result<RecState, Oops>) -> Void] }
    private var ask: Ask?                          // 켜는 중(첫 소리를 기다린다)
    private var mic: Mic?, route = Route(), channels = 1, lost: UInt64 = 0
    private var base = ""                          // 지금 듣는 것(mic)을 만들 때 꽂혀 있던 마이크
    private var opening = false { didSet { if !opening, moved { moved = false; look() } } }
    private var openedAt = 0.0, moved = false, first = false, turns = 0      // moved = 잡는 사이에 마이크가 또 바뀌었다, first = 새로 잡고 아직 아무것도 받지 못함, turns = 마이크가 더 바뀌지 않았는데 새로 잡아 본 횟수
    private var next: Gear.Open?                   // 켰지만 아직 소리가 오지 않은 새 마이크. 그동안은 앞의 것으로 계속 듣는다(opening 은 true 그대로)
    private var heard = 0.0, both = 0.0            // 꺼낸 소리의 끝, 앞의 마이크가 들은 데까지(mach 시각, ms). 바꿔 들을 때 두 마이크가 함께 들은 만큼을 두 번 저장하지 않으려고 쓴다
    private var timer: DispatchSourceTimer?, retry: DispatchWorkItem?
    private var tries = 0
    private var lastAt = 0.0                       // 마지막으로 받은 소리의 때
    private var notBefore = 0.0                    // 끊긴 뒤에는 이때보다 나중에 들어온 소리만 "이어짐"으로 친다
    private var visible = false, outAt = 0.0, full = false, leaving = false      // leaving = 앱이 꺼지는 중(dying)
    private var told = false                       // 켜지 못했다고 알렸다(앱을 다시 열 때까지 한 번만)
    private let slow = DispatchQueue(label: "ng.sync", qos: .utility)      // 디스크까지 밀어 넣는 일. 오래 걸려도 녹음을 막지 않는다.
    private var tickAt = 0.0, syncing = false, chasing = false
    private var syncO = 0, syncT = 0.0             // 마지막 시각 표시: syncO 번째 샘플이 syncT 에 들어왔다
    private var syncAt = 0.0, diskAt = 0.0, cardAt = 0.0, lookAt = 0.0, zeroTries = 0
    private var beat = Beat()                      // 워치에 말할 때
    private var l = [Float](repeating: 0, count: 9600), r = [Float](repeating: 0, count: 9600), m = [Float](repeating: 0, count: 9600)
    private var bg = UIBackgroundTaskIdentifier.invalid     // main 에서만

    static let keepMs = 3 * 86_400_000.0           // 동의서에 적은 기간
    /// 폰에 남은 공간(바이트): 이만큼은 있어야 켠다 · 이보다 적으면 멈춘다(1분에 2MB 씩 쓴다. 웹 앱이 수업을 마무리할 자리는 남긴다) · 이만큼 생기면 이어 간다
    static let roomStart = 80 << 20, roomLeast = 30 << 20, roomBack = 45 << 20
    private static let lookEvery = 5_000.0        // 지금 마이크를 견주는 간격(ms)
    private static let last = "last", lastPlan = "lastPlan"      // 앱이 갑자기 꺼졌는지 다음에 켤 때 알아보는 표시와 그 수업의 시각

    private override init() {
        if let s = try? RecStore(root: Files.place("rec")) { store = s } else {
            store = try! RecStore(root: FileManager.default.temporaryDirectory.appendingPathComponent("rec"))   // 여기까지 오는 일은 저장 공간이 하나도 없을 때뿐이다
        }
        super.init()
        store.later = { [slow] in slow.async(execute: $0) }
        if let rid = UserDefaults.standard.string(forKey: Recorder.last) {      // 이 표시는 앱을 열 때 지운다(front). 시스템이 앱을 화면 밖에서 잠깐 켰다 끄는 일도 있다.
            let p = UserDefaults.standard.array(forKey: Recorder.lastPlan) as? [Double] ?? [], i = store.info(rid)
            logic.recall(rid: rid, end: "err", plan: p.count == 2 ? Plan(startAt: p[0], endAt: p[1]) : Plan(), died: i?.t1 ?? 0)
            Log.note("지난 녹음이 끝나기 전에 앱이 꺼졌음")
        }
        tidy()
        let c = NotificationCenter.default
        c.addObserver(self, selector: #selector(onBreak), name: AVAudioSession.interruptionNotification, object: nil)
        c.addObserver(self, selector: #selector(onRoute), name: AVAudioSession.routeChangeNotification, object: nil)
        c.addObserver(self, selector: #selector(onReset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
        c.addObserver(self, selector: #selector(onHint), name: AVAudioSession.silenceSecondaryAudioHintNotification, object: nil)
        // iOS 27 부터: 끊은 쪽이 끝났으니 이어도 좋다는 알림(이 판의 도구에는 아직 이름이 없어 글자로 듣는다)
        c.addObserver(self, selector: #selector(onOver), name: Notification.Name("AVAudioSessionResumptionRecommendationNotification"), object: nil)
        calls.setDelegate(self, queue: core)
    }

    /// 기간이 지난 녹음을 지운다. 앱을 켤 때, 며칠씩 꺼지지 않고 남아 있던 앱을 다시 열 때, 그리고 시스템이 그때쯤 깨워 준 때(wake)
    private func tidy() {
        let n = store.purge(before: Self.ms() - Recorder.keepMs, except: logic.on ? logic.rid : nil)
        if n > 0 { Log.note("오래된 녹음 \(n)개 지움") }
    }
    func tidy(_ done: @escaping () -> Void) { core.async { self.tidy(); self.wake(); done() } }
    /// 앱을 다시 열지 않아도 제때 지우도록, 가장 오래된 녹음의 기간이 끝날 때쯤 깨워 달라고 맡긴다
    private func wake() {
        let at = store.list().map { $0.t1 + Recorder.keepMs }.min()
        slow.async { Waker.plan(at) }
    }

    static func ms() -> Double { Date().timeIntervalSince1970 * 1000 }
    private func wall(_ host: UInt64) -> Double { Self.ms() - (NGHostMs(mach_absolute_time()) - NGHostMs(host)) }

    // ---- 웹에서 부르는 것 ----

    /// again = 끊기지 않았어도 마이크를 닫았다가 다시 연다(빈 소리만 들어올 때)
    func start(rid: String, plan: Plan, mic want: String, again: Bool, _ done: @escaping (Result<RecState, Oops>) -> Void) {
        guard RecStore.valid(rid) else { done(.failure(Oops(code: "err", msg: "녹음 이름이 올바르지 않습니다"))); return }
        DispatchQueue.main.async { [self] in
            // 켜자마자 폰을 잠그면 이 부탁이 화면을 떠난 뒤에 올 수 있다. 그래도 한 번은 잡아 본다. 시스템이 거절하면 back 이다.
            let out = UIApplication.shared.applicationState == .background
            if out, Phone.mic == "ask" { core.async { self.late(); done(.failure(Recorder.back)) }; return }
            Phone.askMic { ok in
                guard ok else { done(.failure(Oops(code: "perm", msg: "마이크가 허용되지 않았습니다"))); return }
                if !out { Notes.ask { _ in } }     // 거절해도 녹음은 한다
                self.core.async { self.start2(rid, plan, want, again, done) }
            }
        }
    }
    /// 녹음을 켠 뒤에야 알림이 허용됐다
    func allowed() { core.async { [self] in Log.note("알림이 허용됨"); act(logic.allowed(now: Self.ms())) } }
    private static let back = Oops(code: "back", msg: "앱이 화면에 없어 켤 수 없습니다")
    private func start2(_ rid: String, _ plan: Plan, _ want: String, _ again: Bool, _ done: @escaping (Result<RecState, Oops>) -> Void) {
        if logic.on, logic.rid == rid {            // 웹 화면이 다시 켜져 붙는 것
            change(plan)
            self.want = want
            gear.rechoose(want) { r, ch in self.core.async { self.rerouted(r, ch) } }
            if !logic.cut.isEmpty { tries = 0; reopen(0) } else if again, !opening { Log.note("화면이 마이크를 새로 열라고 함"); drain(); open(anew: visible) }
            done(.success(snap())); return
        }
        if ask != nil {
            if ask!.rid == rid { ask!.plan = plan; ask!.done.append(done) } else { done(.failure(Oops(code: "busy", msg: "다른 녹음을 켜는 중입니다"))) }
            return
        }
        if logic.on, !visible { done(.failure(Recorder.back)); return }       // 새것을 켜지 못할 수 있으니 돌고 있는 다른 녹음을 끄지 않는다
        if logic.on { finish("user") }
        guard room() > Recorder.roomStart else { done(.failure(Oops(code: "disk", msg: "폰에 남은 저장 공간이 모자랍니다"))); return }
        ask = Ask(rid: rid, plan: plan, at: Self.ms(), done: [done])
        self.want = want; tries = 0; full = false; zeroTries = 0; turns = 0
        hold(true)                                 // 잡는 사이에 폰을 잠가도 첫 소리가 들어올 때까지는 시스템이 앱을 재우지 않게
        meter.reset(); run(); open()
    }
    /// 마이크를 잡지 못해 켜지 못함. 그사이 화면을 떠났으면 back 이다: 웹 화면은 앱이 다시 보일 때 또 켠다. 그때까지 녹음이 없다는 것을 사람에게 알린다.
    private func refuse(_ msg: String) {
        if visible { fail("busy", msg) } else { late(); fail("back", Recorder.back.msg) }
    }
    /// 방금 화면을 떠났을 때만 알린다(켜자마자 폰을 잠근 것). 시스템이 앱을 저 혼자 깨운 동안의 일은 알리지 않는다.
    private func late() { if !told, Self.ms() - outAt < 60_000 { told = true; Log.note("화면을 떠나 켜지 못함"); for (id, s) in zip(RecLogic.lates, RecLogic.again) { Notes.say(id, after: s, .late) } } }      // 앱이 곧 잠들므로 되풀이도 지금 맡긴다
    private var want = ""

    func plan(rid: String, _ p: Plan, _ done: @escaping (RecState) -> Void) {
        core.async { [self] in if logic.on, logic.rid == rid { change(p) }; done(snap()) }
    }
    private func change(_ p: Plan) { keep(p); act(logic.change(p, now: Self.ms())) }
    private func keep(_ p: Plan) { UserDefaults.standard.set([p.startAt, p.endAt], forKey: Recorder.lastPlan) }
    func state(_ done: @escaping (RecState) -> Void) { core.async { done(self.snap()) } }
    func stop(rid: String, _ done: @escaping (RecState) -> Void) {
        core.async { [self] in
            if let a = ask, a.rid == rid { fail("busy", "켜는 중에 껐습니다") }
            if logic.on, logic.rid == rid { finish("user") }
            done(snap())
        }
    }
    func drop(rid: String, _ done: @escaping () -> Void) {
        core.async { [self] in
            if logic.on, logic.rid == rid { finish("user") }
            store.drop(rid); logic.forget(rid)
            if UserDefaults.standard.string(forKey: Recorder.last) == rid { UserDefaults.standard.removeObject(forKey: Recorder.last) }
            done()
        }
    }
    func list(_ done: @escaping ([[String: Any]]) -> Void) {
        core.async { [self] in
            done(store.list().map { i in
                ["rid": i.rid, "total": i.total, "kept": i.kept, "marks": i.marks.map { $0.json }, "on": logic.on && logic.rid == i.rid, "t0": Int64(i.t0), "t1": Int64(i.t1)]
            })
        }
    }
    func mics(_ done: @escaping ([[String: Any]]) -> Void) { core.async { [self] in gear.mics(recording: logic.on || ask != nil, done) } }

    private func snap() -> RecState {
        var s = RecState(); let rid = logic.rid, i = store.info(rid), ok = logic.on && logic.cut.isEmpty
        s.on = logic.on; s.rid = rid; s.cut = logic.cut; s.cutAt = logic.cutAt; s.end = logic.end
        s.total = i?.total ?? 0; s.kept = i?.kept ?? 0; s.marks = i?.marks ?? []
        s.label = route.label; s.ext = route.ext
        s.lv = ok ? meter.lv : 0; s.pk = ok ? meter.pk : 0; s.rms = ok ? meter.rms : 0; s.real = meter.real; s.now = Self.ms()
        return s
    }

    // ---- 마이크 잡기 ----

    #if DEBUG
    var holdOff = false        // 시험: 다른 앱이 마이크를 쥔 것처럼 잡기를 막는다
    var noRoom = false         // 시험: 폰의 저장 공간이 다 찬 것처럼
    var onPhone = false        // 시험: 통화 중인 것처럼
    #endif
    /// 새 마이크를 먼저 켜고, 거기서 소리가 온 뒤에 앞의 것을 끈다(turn). 화면 밖에서는 앱이 스스로 끈 마이크를 iOS 가 다시 켜 주지 않을 수 있어, 먼저 끄면 남은 수업을 모두 잃는다. 거절되면 앞의 것이 그대로 듣는다.
    /// anew = 앞의 것과 소리 기능까지 놓았다가 새로 잡는다. 앱이 화면에 있을 때만 쓴다.
    private func open(anew: Bool = false) {
        guard logic.on || ask != nil, !opening else { return }
        #if DEBUG
        if holdOff { again(); return }
        #endif
        opening = true; retry?.cancel(); retry = nil
        if anew { let old = mic; mic = nil; gear.close(old) }
        gear.open(want, spare: mic == nil || !logic.cut.isEmpty) { res in self.core.async { self.opened(res) } }
    }
    private func opened(_ res: Result<Gear.Open, Gear.Failed>) {
        guard logic.on || ask != nil else {         // 잡는 사이에 껐다
            opening = false; if case .success(let o) = res { gear.close(o.mic) } else { gear.close(nil) }
            return
        }
        switch res {
        case .success(let o):
            Log.note("마이크 엶 채널 \(o.channels)/\(o.most) 바깥 \(o.route.ext) \(Int(o.rate))Hz")
            if mic == nil || ask != nil || !logic.cut.isEmpty { turn(o) } else { next = o; openedAt = Self.ms() }
        case .failure(.why(let w)):
            opening = false
            if mic != nil, ask != nil || logic.cut.isEmpty { openedAt = Self.ms(); return }       // 앞의 것이 아직 듣고 있다. 아니라면 소리가 오지 않는 것으로 곧 안다(tick)
            let why = inCall ? "call" : w
            if ask != nil { refuse("마이크를 잡지 못했습니다"); return }
            if logic.cut.isEmpty { cut(why) } else if logic.cut == "err" || why == "call" { act(logic.broke(why, at: lastAt, now: Self.ms())) }
            again()
        }
    }
    /// 새 마이크로 바꿔 듣는다. 앞의 것이 들은 데까지 꺼낸 뒤에 끈다.
    private func turn(_ o: Gear.Open) {
        next = nil; opening = false
        if let old = mic { drain(); both = heard; mic = nil; gear.rest(old) }
        guard logic.on || ask != nil else { gear.close(o.mic); return }      // 꺼내다가 저장하지 못해 그만두었다
        mic = o.mic; base = o.base.isEmpty ? o.route.id : o.base; channels = o.channels; openedAt = Self.ms(); lost = 0; first = true
        if o.route != route { route = o.route; if logic.on { act([.tell]) } }
    }
    /// 새 마이크에서 첫 소리가 왔는지 본다. 2초가 지나도 오지 않으면 앞의 것으로 계속 듣는다.
    private func settle(_ now: Double) {
        guard let o = next else { return }
        if o.mic.ready { turn(o); return }
        guard now - openedAt > 2000 else { return }
        // 앞의 것도 조용하면 바꿔 본다. 채널 수가 달라졌으면 앱이 화면에 있을 때만(잘못되어도 바로 다시 잡을 수 있다) 앞의 것을 놓고 기다려 본다.
        if now - lastAt > 1500 || visible && o.channels != channels { turn(o) } else { Log.note("새 마이크에서 소리가 오지 않아 앞의 것으로 계속 들음"); discard() }
    }
    private func discard() { guard let o = next else { return }; next = nil; opening = false; gear.rest(o.mic) }
    private func reopen(_ after: Double) {
        retry?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.retry = nil; self?.open() }
        retry = w; core.asyncAfter(deadline: .now() + after, execute: w)
    }
    /// 이어질 때까지 다시 해 본다. 앱이 화면에 있으면 3초마다, 아니면 점점 드물게(다른 앱이 마이크를 쓰는 것을 자꾸 막지 않게).
    private func again() {
        let steps = [1.0, 2, 3, 5, 5, 10, 10, 15, 20, 30], d = steps[min(tries, steps.count - 1)]
        tries += 1
        reopen(visible ? min(d, 3) : d)
    }
    private var inCall: Bool {
        #if DEBUG
        if onPhone { return true }
        #endif
        return calls.calls.contains { !$0.hasEnded }
    }

    private func fail(_ code: String, _ msg: String) {
        guard let a = ask else { return }
        ask = nil; quiet()
        a.done.forEach { $0(.failure(Oops(code: code, msg: msg))) }
    }
    /// 듣기를 모두 멈춘다
    private func quiet() {
        retry?.cancel(); retry = nil; timer?.cancel(); timer = nil
        discard(); let old = mic; mic = nil; if opening { gear.rest(old) } else { gear.close(old) }
        hold(false)
    }

    // ---- 소리 받기 ----

    private func run() {
        guard timer == nil else { return }
        tickAt = 0
        let t = DispatchSource.makeTimerSource(queue: core)
        t.schedule(deadline: .now() + 0.1, repeating: 0.2, leeway: .milliseconds(30))
        t.setEventHandler { [weak self] in self?.tick() }
        timer = t; t.resume()
    }

    private func tick() {
        let began = Self.ms()
        if tickAt > 0, began - tickAt > 1500 { Log.note("저장하는 줄이 \(Int(began - tickAt))ms 멈췄음") }
        tickAt = began; settle(began)
        // 폰이 느려 소리가 밀렸으면 3초씩 나눠 저장한다. 그사이에 끊김·끄기·웹의 물음이 끼어들 수 있어야 한다.
        let dry = drain(Sound.micRate * 3)
        if let n = mic?.lost, n > lost { Log.note("너무 밀려 버린 소리 \((n - lost) / 48)ms"); lost = n }       // 20초 넘게 꺼내지 못했을 때뿐이다
        if !dry, !chasing { chasing = true; core.async { [self] in chasing = false; tick() } }
        let now = Self.ms()
        if let a = ask, now - a.at > 8000 { refuse("마이크에서 소리가 오지 않습니다"); return }
        guard logic.on else { return }
        if logic.cut.isEmpty {
            // 소리가 2초 동안 오지 않으면 끊긴 것이다(밀린 것을 저장하는 중이면 아직 모른다). 곧바로 다시 잡아 본다. 이미 새로 잡는 중이면 조금 더 기다린다.
            if dry, now - lastAt > (opening ? 6000 : 2000) { Log.note("소리가 \(Int(now - lastAt))ms 동안 오지 않음 오류 \(mic?.error ?? 0)"); cut(route.id.isEmpty ? "route" : "err"); tries = 0; open() }
            else { careful(now) }
        } else if !full, mic != nil, !opening, retry == nil, now - openedAt > 2500 { again() }         // 잡았다고 했지만 소리가 오지 않음(저장할 자리가 없어 받지 않는 것이면 그대로 듣고 있는다)
        act(logic.tick(now: now))
        guard logic.on else { return }
        if !route.id.isEmpty { act(logic.hears(ext: route.ext, seen: visible)) }
        if beat.due(logic.cut.isEmpty ? meter.lv : 0, now: now) { act([.watch]) }
        if now - cardAt >= 20_000 { act([.card]) }
        if now - lookAt >= Recorder.lookEvery { lookAt = now; compare() }
        if now - syncAt >= 10_000 { syncAt = now; flush() }
        if now - diskAt >= 10_000 {
            diskAt = now; let left = room()
            if !full, left < Recorder.roomLeast { full = true; cut("disk") } else if full, left > Recorder.roomBack { full = false }      // 자리가 생기면 다음 소리부터 저절로 이어진다
        }
    }

    private func flush() {
        guard !syncing else { return }
        syncing = true; let rid = logic.rid
        slow.async { [self] in
            let t = Self.ms(); store.sync(rid); let d = Self.ms() - t
            if d > 1000 { Log.note("디스크가 느림 \(Int(d))ms") }
            core.async { self.syncing = false }
        }
    }

    /// 폰 마이크인데 완전한 0 만 10초 넘게 오면 시스템이 막아 둔 것일 수 있어 다시 잡아 본다(점점 드물게)
    private func careful(_ now: Double) {
        #if !targetEnvironment(simulator)
        guard !route.ext, meter.zeros > Sound.rate * 10 else { if meter.zeros == 0 { zeroTries = 0 }; return }
        let wait = [0.0, 20_000, 60_000][min(zeroTries, 2)]
        guard now - openedAt > 10_000 + wait, !opening else { return }
        zeroTries += 1; Log.note("소리가 모두 0, 다시 잡음"); open(anew: visible)
        #endif
    }

    /// 들어와 있는 소리를 꺼내 저장한다. most = 한 번에 꺼낼 만큼. 돌려주는 값: 다 꺼냈나
    @discardableResult private func drain(_ most: Int = .max) -> Bool {
        guard let q = mic else { return true }
        var host: UInt64 = 0, left = most
        while left > 0 {
            let n = q.read(&l, &r, l.count, &host)
            if n == 0 { return true }
            if first {
                first = false; lookAt = Self.ms() - Recorder.lookEvery + 1000; Log.note("한 조각 \(q.piece)")       // 켜는 사이에 바뀌었을 수 있으니 1초 뒤에 견준다
            }
            let from = NGHostMs(host), dup = both > from ? min(n, Int((both - from) * 48)) : 0
            heard = from + Double(n) / 48; left -= n
            if dup > 0 { for i in dup ..< n { l[i - dup] = l[i]; r[i - dup] = r[i] } }
            if dup < n { take(n - dup, at: wall(host) + Double(dup) / 48) }
            if mic !== q { return true }
        }
        return false
    }

    /// 이어진 소리 한 조각. at = 첫 샘플이 들어온 때
    private func take(_ n: Int, at: Double) {
        let end = at + Double(n) / 48, now = Self.ms()
        if full || (!logic.cut.isEmpty && at < notBefore) { return }
        let fresh = ask != nil || !logic.cut.isEmpty
        if fresh { down.reset(); mixer = Mixer(); meter.reset() }
        #if DEBUG
        Probe.shared.paint(&l, &r, n, at)
        #endif
        mixer.run(l, r, n, &m)
        let pcm = down.run(m, n).map { Sound.int16($0) }
        do {
            if let a = ask {
                try store.begin(a.rid); try store.mark(a.rid, t: at, k: "start")
                let from = store.info(a.rid)?.total ?? 0
                try pcm.withUnsafeBufferPointer { try store.append(a.rid, $0) }
                ask = nil; lastAt = end; syncO = from; syncT = at; syncAt = now; diskAt = now
                UserDefaults.standard.set(a.rid, forKey: Recorder.last); keep(a.plan)
                meter.since(now); pcm.withUnsafeBufferPointer { meter.add($0, at: at) }
                act(logic.begin(a.rid, a.plan, now: now)); hold(false)
                a.done.forEach { $0(.success(snap())) }
                Log.note("녹음 켬")
                wake()                              // 수업 중에 폰이 꺼지고 앱을 다시 열지 않아도 제때 지우도록 지금 맡겨 둔다
                return
            }
            guard logic.on else { return }
            let rid = logic.rid
            if !logic.cut.isEmpty {
                try sync(rid, at, "back")
                let a = logic.back(at: at, now: now); tries = 0; hold(false)
                retry?.cancel(); retry = nil        // 잡아 둔 "다시 열기"를 그대로 두면 방금 이어진 녹음을 스스로 건드린다
                if visible { gear.together() }; look()      // 대신 끊긴 사이에 바뀐 마이크와 쓰는 방식은 한 번 본다
                Log.note("다시 이어짐, 빠진 시간 \(Int(logic.gap))ms")
                lastAt = end; act(a)
            } else {
                // 끊겼다고 하기에는 짧지만 소리가 빠졌거나, 조금씩 빠진 것(마이크의 시계가 폰과 조금 다른 것도)이 쌓였으면 시각을 다시 적는다. 그 밖에는 10분마다.
                let n = (store.info(rid)?.total ?? 0) - syncO, off = at - syncT - Double(n) * 1000 / Double(Sound.rate)
                if abs(at - lastAt) > 250 || abs(off) > 250 {
                    try sync(rid, at, at - lastAt > 1000 ? "back" : "sync")
                    Log.note("소리가 \(Int(at - lastAt))ms 빠짐, 모두 \(Int(off))ms")
                } else if n >= Sound.rate * 600 { try sync(rid, at, "sync") }
            }
            try pcm.withUnsafeBufferPointer { b in
                try store.append(rid, b)
                let was = meter.real; meter.add(b, at: at); lastAt = end
                act(logic.wrote(real: meter.real > was, now: now))
            }
        } catch {
            Log.note("저장 실패 \(error)")
            var none = room() < Recorder.roomLeast
            if case RecStore.Fail.io(let e) = error, e == ENOSPC || e == EDQUOT { none = true }
            if let a = ask { store.finish(a.rid); fail(none ? "disk" : "err", "폰에 저장하지 못했습니다") } else if logic.cut.isEmpty { full = true; diskAt = now; cut(none ? "disk" : "err") }
        }
    }

    private func sync(_ rid: String, _ at: Double, _ k: String) throws {
        try store.mark(rid, t: at, k: k); syncO = store.info(rid)?.total ?? 0; syncT = at
    }

    // ---- 끊김과 끝 ----

    private func cut(_ why: String) {
        notBefore = Self.ms()
        hold(true)                                  // 시스템이 앱을 재우기 전에 조금 더 버는 시간
        act(logic.broke(why, at: lastAt, now: Self.ms()))
        flush()
        Log.note("끊김 \(why)")
    }

    private func finish(_ why: String) {
        drain()
        guard logic.on else { return }
        let a = logic.finish(why, now: Self.ms())
        store.finish(logic.rid)
        UserDefaults.standard.removeObject(forKey: Recorder.last)
        quiet(); act(a); if !visible { wake() }
        Log.note("녹음 끔 \(why)")
    }

    /// 폰에 지금 비어 있는 공간(바이트)
    func room() -> Int {
        #if DEBUG
        if noRoom { return 0 }
        #endif
        var s = statfs()
        guard statfs(store.root, &s) == 0 else { return Int.max }
        return Int(s.f_bavail) * Int(s.f_bsize)
    }

    private func act(_ a: [Act]) {
        if leaving { return }                       // 꺼지는 중에 낸 마지막 알림과 카드를 덮어쓰지 않게
        for x in a {
            switch x {
            case .hush(let ids): Notes.hush(ids)
            case .say(let id, let s, let n): Notes.say(id, after: s, n)
            case .tell: tell?(snap())
            case .watch: watch?(news())
            case .card: cardAt = Self.ms(); card.show(logic.on ? face() : nil)
            case .finish(let why): finish(why)
            }
        }
    }
    /// 워치에 지금 할 말. 차례가 하나 는다
    private func news() -> Word {
        let now = Self.ms(); return beat.fill(logic.word(first: store.info(logic.rid)?.t0 ?? now, now: now), bar: logic.on && logic.cut.isEmpty ? meter.lv : 0, now: now)
    }
    /// 워치가 물었거나 막 이어졌다
    func news(_ done: @escaping (Word) -> Void) { core.async { done(self.news()) } }
    private func face() -> CardFace {
        let first = store.info(logic.rid)?.t0 ?? Self.ms(), at = logic.origin(first, now: Self.ms())
        // 끊긴 카드는 앱이 잠들어도 그대로 맞는 말이라 바뀌지 않게 한다. 녹음 중이면 화면을 나간 지 1분 뒤부터만 짧은 기한을 건다(까닭은 Card).
        let now = Self.ms(), far = !logic.cut.isEmpty || visible || now - outAt < 60_000
        return CardFace(at: at, end: logic.plan.endAt, cutAt: logic.cut.isEmpty ? 0 : logic.cutAt, quiet: logic.mute, now: now, until: far ? max(logic.plan.until + 300_000, now + 3_600_000) : 0)
    }

    /// 끊긴 동안 시스템에 30초쯤 더 달라고 한다. 소리가 다시 들어오면 필요 없다. 앞서 부탁한 것이 있으면 새것으로 바꾼다(남은 시간이 얼마 없을 수 있다).
    private func hold(_ on: Bool) {
        DispatchQueue.main.async { [self] in
            let a = UIApplication.shared, old = bg
            bg = on ? a.beginBackgroundTask(withName: "resume") { [self] in a.endBackgroundTask(bg); bg = .invalid } : .invalid
            if old != .invalid { a.endBackgroundTask(old) }
        }
    }

    // ---- 바깥에서 일어나는 일 ----

    func front(_ on: Bool) {
        core.async { [self] in
            visible = on
            #if DEBUG
            gear.away = !on
            #endif
            guard on else { outAt = Self.ms(); act(logic.away(now: outAt)); wake(); return }
            told = false
            // 앱을 열었으니 떠 있는 알림은 치운다. 녹음 중이 아니면 앱이 꺼졌을 때 남은 예약과 카드까지 치운다.
            if logic.on { Notes.clear(); act(logic.seen() + [.card]) } else if ask == nil { UserDefaults.standard.removeObject(forKey: Recorder.last); Notes.hush(RecLogic.ids); card.show(nil); act(logic.seen()); tidy() }
            if logic.on, !logic.cut.isEmpty { tries = 0; reopen(0) } else if logic.on { turns = 0; gear.together(); look() }
        }
    }

    /// 사용자가 앱을 밀어서 껐을 때. 여기 있을 수 있는 시간은 몇 초뿐이다.
    func dying() {
        let done = DispatchSemaphore(value: 0)
        core.async { [self] in
            leaving = true; Notes.hush(RecLogic.mutes)
            guard logic.on else { done.signal(); return }
            Log.note("녹음 중에 앱이 꺼짐")
            drain(); store.sync(logic.rid)
            var f = face(), w = news(); let since = logic.cut.isEmpty ? f.now : logic.cutAt      // 이미 멈춰 있었으면 그때부터 센다
            f.cutAt = since; f.until = f.now + 3 * 3_600_000; card.show(f)
            w.s = .cut; w.why = "err"; w.cutAt = Int64(since); w.lv = 0; w.dead = false; watch?(w)
            Notes.swap("dead", for: "cut1", .cut("err")) { done.signal() }
        }
        _ = done.wait(timeout: .now() + 3)
        if card.busy { Thread.sleep(forTimeInterval: 0.5) }
    }

    @objc private func onBreak(_ n: Notification) {
        let u = n.userInfo ?? [:]
        guard let t = (u[AVAudioSessionInterruptionTypeKey] as? NSNumber).flatMap({ AVAudioSession.InterruptionType(rawValue: $0.uintValue) }) else { return }
        core.async { [self] in
            guard logic.on || ask != nil else { return }
            if t == .began {
                Log.note("시스템이 끊음 까닭 \((u[AVAudioSessionInterruptionReasonKey] as? NSNumber)?.intValue ?? -1)")
                drain()
                if ask != nil { return }            // 켜는 중이면 8초 안에 소리가 오는지로 정한다
                if logic.cut.isEmpty { cut(inCall ? "call" : "busy") }
                discard(); let old = mic; mic = nil; gear.rest(old)
                tries = 0; reopen(2)
            } else {
                Log.note("끊은 쪽이 끝남 옵션 \((u[AVAudioSessionInterruptionOptionKey] as? NSNumber)?.intValue ?? 0)")
                if ask != nil { tries = 0; reopen(0.1) } else { resume(0.1) }      // shouldResume 이 없어도 해 본다
            }
        }
    }
    /// 끊은 쪽이 끝났으니 곧바로 다시 잡아 본다. 잠든 앱을 시스템이 잠깐 깨운 것일 수 있어 시간을 더 달라고 하고, 그래도 이어지지 않으면 지금부터 다시 알린다.
    private func resume(_ after: Double) {
        guard logic.on, !logic.cut.isEmpty else { return }
        hold(true); act(logic.remind(logic.cut == "call" && !inCall ? "err" : logic.cut, now: Self.ms()))
        tries = 0; reopen(after)
    }
    @objc private func onRoute(_ n: Notification) {
        core.async { self.look() }
    }
    /// 지금 어떤 마이크인지 시스템에 물어, 듣고 있는 것이 다른 마이크로 켠 것이면 새로 잡는다.
    /// 시스템은 마이크나 채널 수를 조금 늦게, 때로는 말없이 바꾼다. 그래서 1초 뒤에 한 번 더, 그 뒤로는 5초마다 견준다(tick).
    private func look() { lookAt = Self.ms() - Recorder.lookEvery + 1000; compare() }
    private func compare() { if logic.on || ask != nil { gear.rechoose(nil) { r, ch in self.core.async { self.rerouted(r, ch) } } } }
    private func rerouted(_ r: Route, _ ch: Int) {
        guard logic.on || ask != nil else { return }
        if r.id.isEmpty, !logic.cut.isEmpty { return }        // 듣는 것이 없는 동안에는 어떤 마이크인지 알려 주지 않기도 한다. 앞의 이름을 그대로 둔다
        let new = r.id != route.id
        if new { turns = 0 }
        if r != route { route = r; Log.note("마이크 바뀜 바깥 \(r.ext) 채널 \(ch)"); act([.tell]) }
        guard logic.cut.isEmpty else { if new { tries = 0; reopen(0.2) }; return }
        guard !opening, mic != nil else { moved = opening; return }
        // 새로 잡아야 새 마이크의 두 채널을 모두 듣는다. 채널 수는 마이크가 바뀐 조금 뒤에 달라지기도 한다. 앞서 거절된 것도 여기서 다시 해 본다(같은 마이크로는 세 번까지).
        guard r.id != base || ch != channels else { return }
        if !new { turns += 1; if turns > 3 { return } }
        if !visible { hold(true) }                  // 듣던 것을 시스템이 조용히 멈춰도 다시 잡아 볼 수 있게 깨어 있는다
        open()
    }
    @objc private func onReset(_ n: Notification) {
        core.async { [self] in
            guard logic.on || ask != nil else { return }
            Log.note("시스템의 소리 기능이 다시 시작됨")
            drain(); mic = nil; next = nil; opening = false; tries = 0; reopen(0.2)
        }
    }
    @objc private func onHint(_ n: Notification) {
        core.async { [self] in if logic.on, !logic.cut.isEmpty, !opening { hold(true); tries = 0; reopen(0.3) } }
    }
    @objc private func onOver(_ n: Notification) { core.async { self.resume(0.3) } }
    func callObserver(_ o: CXCallObserver, callChanged call: CXCall) { phone(over: call.hasEnded) }
    func phone(over: Bool) {
        guard logic.on, !logic.cut.isEmpty else { return }
        if over { if !inCall { resume(0.5) } } else if logic.cut != "call" { act(logic.broke("call", at: lastAt, now: Self.ms())) }
    }
}
