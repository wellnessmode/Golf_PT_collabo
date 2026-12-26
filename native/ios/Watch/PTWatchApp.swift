import PTCore
import SwiftUI

/// 애플워치 앱. 화면은 하나뿐이다: 폰의 녹음이 지금 어떤가. 워치에서 켜거나 끄지는 않는다.
@main
struct PTWatchApp: App {
    init() { Hub.shared.begin() }
    var body: some Scene { WindowGroup { Screen(hub: .shared) } }
}

struct Screen: View {
    @ObservedObject var hub: Hub
    @Environment(\.scenePhase) private var phase
    @Environment(\.isLuminanceReduced) private var dark      // 손목을 내려 어두워진 화면(Always On)

    var body: some View {
        TimelineView(Beats(base: hub.watch.base, till: hub.watch.till)) { c in
            // 어두운 화면은 시스템이 몇 분 뒤의 그림까지 미리 받아 간다. 그때의 것을 그린다
            let now = mono(), m = now + max(0, Int64(c.date.timeIntervalSinceNow * 1000))
            let l = look(m, now)
            #if DEBUG
            let _ = dim ? Probe.line("어두운 그림 \((m - now) / 1000)초 뒤 것 \(l.top) \(l.big)") : ()
            #endif
            FaceView(look: l, dim: dim)
        }
        .ignoresSafeArea()
        .onChange(of: phase, initial: true) { _, p in hub.turned(p) }
        #if DEBUG
        .task { Probe.sheet() }
        #endif
    }
    private var dim: Bool {
        #if DEBUG
        if let s = Probe.still { return s.dim }
        #endif
        return dark || phase == .background
    }
    private func look(_ m: Int64, _ now: Int64) -> Look {
        #if DEBUG
        if let s = Probe.still { return s.look }
        #endif
        // 앱을 떠날 때 시스템이 찍어 두는 그림(앱 목록에 나온다)은 몇 시간 뒤에도 보인다. 그때의 상태를 남기지 않는다
        if phase == .background { return Look(big: "PT 수업일지", mid: "열면 지금 녹음이", small: "어떤지 보입니다", say: "PT 수업일지") }
        return hub.watch.look(at: m, dim: dark, now: now)
    }
}

/// 다시 그릴 때: 켜진 화면은 초가 바뀔 때마다, 어두운 화면은 분이 바뀔 때마다와 '확인 안 됨'이 될 때. base·till 은 Watch 의 것
struct Beats: TimelineSchedule {
    let base: Int64, till: Int64?
    func entries(from start: Date, mode: TimelineScheduleMode) -> AnyIterator<Date> {
        let now = mono(), wall = Date(), low = mode == .lowFrequency, step: Int64 = low ? 60_000 : 1_000
        var at = now + Int64(start.timeIntervalSince(wall) * 1000), first = true, end = low ? till : nil
        return AnyIterator {
            if first { first = false; return start }
            var next = base + (Int64((Double(at - base) / Double(step)).rounded(.down)) + 1) * step
            if let e = end, e > at, e <= next { next = e; end = nil }
            at = next
            return wall.addingTimeInterval(Double(next + 40 - now) / 1000)      // 바뀐 바로 뒤에 그려야 새 숫자가 나온다
        }
    }
}
