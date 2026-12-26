import PTCore
import SwiftUI

/// 워치 화면을 그린다. 자리와 크기는 native/shared/faces/apple-*.svg(46mm, 208×248)와 숫자까지 같다.
/// 화면 폭에 맞춰 통째로 늘이고 줄이므로 40mm 에서 49mm 까지 같은 모양이다. 크기를 정해 둔 글꼴만 써서 글자 크기 설정에도 흐트러지지 않는다.
/// 오른쪽 위의 시계는 watchOS 가 그린다. 맨 윗줄의 오른쪽은 비워 둔다.
struct FaceView: View {
    let look: Look, dim: Bool
    var body: some View {
        Canvas { c, size in Pen(c, size, dim).draw(look) }
            .background(Color.black)
            .accessibilityElement(children: .ignore).accessibilityLabel(look.say).accessibilityAddTraits(.updatesFrequently)
    }
}

private struct Pen {
    static let orange = Color(red: 1, green: 107 / 255, blue: 0), off = Color(red: 43 / 255, green: 43 / 255, blue: 48 / 255), ink = Color(red: 10 / 255, green: 10 / 255, blue: 11 / 255)
    static let white = Color(red: 244 / 255, green: 244 / 255, blue: 241 / 255), gray = Color(red: 180 / 255, green: 180 / 255, blue: 174 / 255), low = Color(red: 140 / 255, green: 140 / 255, blue: 134 / 255)
    let c: GraphicsContext, dim: Bool, k: CGFloat, dx: CGFloat, dy: CGFloat
    // 어두운 화면에서는 한 단계 가늘고 흐리게
    let one: Color, two: Color

    init(_ c: GraphicsContext, _ size: CGSize, _ dim: Bool) {
        self.c = c; self.dim = dim; k = min(size.width / 208, size.height / 248); dx = (size.width - 208 * k) / 2; dy = (size.height - 248 * k) / 2
        one = dim ? Self.gray : Self.white; two = dim ? Self.low : Self.gray
    }

    func draw(_ l: Look) {
        switch l.face {
        case .cut: cut(l)
        case .back:
            ring(104, 96, 25, 3, Self.white)
            var p = Path(); p.move(to: at(93.5, 97)); p.addLine(to: at(101.5, 105.5)); p.addLine(to: at(115.5, 89)); line(p, 3.6, Self.white)
            mid(l.big, 164, 31, .bold, Self.white, -0.5); mid(l.mid, 195, 19, .semibold, Self.gray)
        case .lost:
            ring(104, 84, 18, dim ? 2 : 2.6, Self.gray); mid("?", 92, 22, .bold, Self.gray)
            mid(l.big, 148, 34, .bold, one, -0.6); mid(l.mid, 178, 18, .semibold, one); mid(l.small, 204, 15, .semibold, two)
        case .none:
            mid(l.big, 122, 31, .bold, one, -0.5); mid(l.mid, 156, 17, .semibold, two); mid(l.small, 180, 17, .semibold, two)
        case .rec, .end: rec(l)
        }
    }

    // ---- 녹음 중 · 5분 남음 · 어두운 화면
    private func rec(_ l: Look) {
        if dim { ring(20, 27, 4, 2, Self.gray) } else { dot(20, 27, 5, Self.orange) }
        left(l.unsure ? "확인 안 됨" : "녹음 중", 30, 33, 17, .semibold, one, to: 138)
        let quiet = dim ? Self.gray : Self.orange
        if l.face == .end {
            left(l.big, 14, 128, 45, .bold, one, -1)
            if l.dead { left("소리 없음", 16, 163, 20, .semibold, quiet) } else { left(l.mid, 16, 163, 20, .semibold, two) }
            return
        }
        left(l.big, 14, 111, dim ? 56 : 60, .semibold, one, -1.5)
        if l.unsure { left(l.mid, 15, 157, 16, .semibold, Self.gray) }
        else if dim { if l.dead { left("소리 없음", 15, 157, 16, .semibold, quiet) } }
        else {
            for (i, h) in [10, 14, 18, 23, 28].enumerated() { bar(16 + 10 * CGFloat(i), 158, 6, CGFloat(h), i < l.bars ? Self.orange : Self.off) }
            if l.dead { left("소리 없음", 72, 157, 16, .semibold, quiet) } else { left(l.bars > 0 ? "소리 들어옴" : "조용함", 72, 157, 16, .semibold, Self.gray) }
        }
        left(l.small, 15, 205, dim ? 28 : 30, .semibold, dim ? Self.low : Self.white)
    }

    // ---- 녹음 멈춤: 시계 아래를 모두 주황으로. 어두운 화면에서는 테두리만 두고 글을 밝게
    private func cut(_ l: Look) {
        let r = CGRect(origin: at(6, 44), size: CGSize(width: 196 * k, height: 194 * k)), ink = dim ? Self.white : Self.ink, sub = dim ? Self.gray : Self.ink, mark = dim ? Self.gray : Self.orange
        if dim { c.stroke(Path(roundedRect: r.insetBy(dx: 1.5 * k, dy: 1.5 * k), cornerRadius: 36.5 * k, style: .continuous), with: .color(Self.orange), lineWidth: 3 * k); ring(104, 76, 18, 2, Self.gray) }
        else { c.fill(Path(roundedRect: r, cornerRadius: 38 * k, style: .continuous), with: .color(Self.orange)); dot(104, 76, 18, Self.ink) }
        var p = Path(); p.move(to: at(104, 67)); p.addLine(to: at(104, 77.1)); line(p, dim ? 3 : 4, mark); dot(104, 84.5, dim ? 2 : 2.5, mark)
        mid(l.big, 134, 37, .bold, ink, -0.8); mid(l.mid, 164, 19, .semibold, sub); mid(l.small, 202, 20, .bold, sub)
    }

    // ---- 그리는 연장. 넣는 숫자는 모두 디자인(208×248)의 것
    /// 맨 윗줄은 시계와 나란해야 하므로 그대로 두고, 그 아래는 화면이 조금 더 긴 워치에서 가운데로 내린다
    private func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: dx + x * k, y: y * k + (y > 40 ? dy : 0)) }
    private func box(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat) -> Path { let o = at(x, y); return Path(ellipseIn: CGRect(x: o.x - r * k, y: o.y - r * k, width: 2 * r * k, height: 2 * r * k)) }
    private func dot(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ color: Color) { c.fill(box(x, y, r), with: .color(color)) }
    private func ring(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ w: CGFloat, _ color: Color) { c.stroke(box(x, y, r), with: .color(color), lineWidth: w * k) }
    private func line(_ p: Path, _ w: CGFloat, _ color: Color) { c.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: w * k, lineCap: .round, lineJoin: .round)) }
    private func bar(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ color: Color) { let o = at(x, y); c.fill(Path(roundedRect: CGRect(x: o.x, y: o.y - h * k, width: w * k, height: h * k), cornerRadius: w * k / 2), with: .color(color)) }
    private func left(_ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ w: Font.Weight, _ color: Color, _ space: CGFloat = 0, to: CGFloat = 196) { text(s, x, y, size, w, color, space, to - x, 0) }
    private func mid(_ s: String, _ y: CGFloat, _ size: CGFloat, _ w: Font.Weight, _ color: Color, _ space: CGFloat = 0) { text(s, 104, y, size, w, color, space, 178, 0.5) }
    /// y = 글의 밑줄. 자리(room)보다 넓으면 그 줄만 줄인다. 작은 워치에서도 13 보다 작게는 쓰지 않는다
    private func text(_ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ w: Font.Weight, _ color: Color, _ space: CGFloat, _ room: CGFloat, _ side: CGFloat) {
        guard !s.isEmpty else { return }
        let weight = dim ? Font.Weight.medium : w, huge = CGSize(width: 2000, height: 500)
        func make(_ z: CGFloat) -> (GraphicsContext.ResolvedText, CGSize) {
            let t = c.resolve(Text(s).font(.system(size: z, weight: weight)).monospacedDigit().tracking(space * k).foregroundColor(color)); return (t, t.measure(in: huge))
        }
        let z = max(13, size * k); var (t, n) = make(z)
        if n.width > room * k { (t, n) = make(z * room * k / n.width) }
        let o = at(x, y); c.draw(t, at: CGPoint(x: o.x - n.width * side, y: o.y - t.firstBaseline(in: n)), anchor: .topLeading)
    }
}
