#if DEBUG
import PTCore
import SwiftUI

/// 시험판에만 들어가는 도구. 앱스토어에 올리는 판(Release)에는 이 파일의 내용이 하나도 들어가지 않는다.
///   -ngFace rec|cut|back|end|dim|lost|none|dead|asking|unsure|dimcut   디자인(native/shared/faces/apple-*.svg)의 숫자 그대로 멈춰 세운 화면
///   -ngSheet 1      모든 크기의 워치에서 모든 화면을 한 장에 그려 Documents/faces.png 에 둔다
/// 한 일은 Documents/probe.log 에 때(ms)와 함께 적는다. 시험(tests/watch.py)이 폰의 기록과 견준다.
enum Probe {
    private static let q = DispatchQueue(label: "ng.probe"), file = URL.documentsDirectory.appendingPathComponent("probe.log")
    static func line(_ s: String) {
        let t = Int64(Date().timeIntervalSince1970 * 1000)
        q.async {
            let d = Data("\(t) \(s)\n".utf8)
            if let h = try? FileHandle(forWritingTo: file) { h.seekToEndOfFile(); h.write(d); try? h.close() } else { try? d.write(to: file) }
        }
    }

    static let still: (look: Look, dim: Bool)? = UserDefaults.standard.string(forKey: "ngFace").map(still)
    static let all = ["rec", "cut", "back", "end", "dim", "lost", "none", "dead", "asking", "unsure", "dimcut"]
    /// 진짜 규칙(Watch)에 폰의 말을 넣어 만든다. 글까지 진짜 것이다
    static func still(_ name: String) -> (look: Look, dim: Bool) {
        let m: Int64 = 10_000_000, min: Int64 = 60_000, t: Int64 = 1_800_000_000_000
        var w = Watch(), x = Word(); x.n = 1; x.s = .rec; x.t = t; x.at = t - 23 * min - 41_000; x.end = x.at + 50 * min; x.lv = 3
        var at = m, now = m, dim = false
        switch name {
        case "cut": x.s = .cut; x.why = "call"; x.cutAt = t - 72_000
        case "dimcut": x.s = .cut; x.why = "call"; x.cutAt = t - 72_000; dim = true
        case "back": x.gap = 72_000; x.backAt = t
        case "end": x.at = t - 45 * min; x.end = t + 5 * min
        case "dead": x.dead = true; x.lv = 0
        case "dim": dim = true
        case "lost": at = m + 61_000; now = at
        case "unsure": at = m + 61_000; dim = true
        case "asking": at = m + 61_000; now = at
        case "none": x.s = .off
        default: break
        }
        _ = w.heard(x, at: m); if name == "asking" { w.awake(at: at, away: true) }
        return (w.look(at: at, dim: dim, now: now), dim)
    }

    /// 워치마다의 화면 크기(pt). 위에 그린 시계는 watchOS 가 그리는 자리를 흉내 낸 것이다
    static let sizes: [(String, CGFloat, CGFloat)] = [("40", 162, 197), ("41", 176, 215), ("42", 187, 223), ("44", 184, 224), ("45", 198, 242), ("46", 208, 248), ("49", 205, 251), ("49 (3)", 211, 257)]
    @MainActor static func sheet() {
        guard UserDefaults.standard.bool(forKey: "ngSheet") else { return }
        let r = ImageRenderer(content: VStack(alignment: .leading, spacing: 10) { ForEach(sizes, id: \.0) { z in HStack(spacing: 10) { ForEach(all, id: \.self) { n in
            let s = still(n)
            FaceView(look: s.look, dim: s.dim).frame(width: z.1, height: z.2)
                .overlay(alignment: .topTrailing) { Text("14:23").font(.system(size: 15 * z.1 / 187, weight: .medium)).foregroundStyle(.white.opacity(0.6)).padding(.trailing, 15).padding(.top, 15) }
                .clipShape(RoundedRectangle(cornerRadius: z.1 * 0.22, style: .continuous))
        } } } }.padding(10).background(Color(white: 0.35)))
        r.scale = 1; r.isOpaque = true
        let d = r.uiImage?.pngData(); try? d?.write(to: URL.documentsDirectory.appendingPathComponent("faces.png")); line("그림 \(d?.count ?? 0)")
    }
}
#endif
