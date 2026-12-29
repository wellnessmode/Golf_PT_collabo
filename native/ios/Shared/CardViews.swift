import SwiftUI

// 잠금 화면 카드의 모양. 카드(Live)가 쓰고, 앱의 시험이 그림으로 뽑아 본다. 원본 그림: native/shared/faces/apple-card-*.svg

/// 카드가 보이는 네 가지. quiet = 녹음은 켜져 있지만 소리가 들어오지 않는다. lost = 앱에서 소식이 끊김(앱이 꺼졌을 수 있다). 이때 "녹음 중"이라고 계속 말하지 않는다.
enum CardLook { case rec, cut, quiet, lost }
struct CardNow {
    let s: CardAttributes.ContentState, stale: Bool
    var look: CardLook { stale ? .lost : s.cutAt != nil ? .cut : s.quiet == true ? .quiet : .rec }
}

enum CardColor {
    static let orange = Color(red: 1, green: 107 / 255, blue: 0), white = Color(red: 244 / 255, green: 244 / 255, blue: 241 / 255)
    static let gray = Color(red: 180 / 255, green: 180 / 255, blue: 174 / 255), back = Color(red: 28 / 255, green: 28 / 255, blue: 30 / 255)
}

/// 아이폰 잠금 화면
struct PhoneCard: View {
    let c: CardNow
    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            if c.look == .rec {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) { CardDot(size: 11); Text("PT 수업 녹음 중").font(.system(size: 17, weight: .semibold)).foregroundStyle(CardColor.white) }
                    CardClock(from: c.s.at, size: 42).foregroundStyle(CardColor.white)
                }
                Spacer(minLength: 0)
                CardRing(s: c.s, size: 58)
            } else {
                CardLead(c: c, size: 44)
                CardWords(c: c, big: 24, small: 16)
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 15)
    }
}

/// 애플워치 스마트 스택
struct WatchCard: View {
    let c: CardNow
    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            if c.look == .rec {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 5) { CardDot(size: 10); Text("녹음 중").font(.system(size: 16, weight: .semibold)).foregroundStyle(CardColor.white) }
                    CardClock(from: c.s.at, size: 36).foregroundStyle(CardColor.white)
                }
                Spacer(minLength: 0)
                CardRing(s: c.s, size: 44)
            } else {
                CardLead(c: c, size: 34)
                CardWords(c: c, big: 21, small: 15.5, watch: true)
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 8)
    }
}

/// 끊김·소리 없음·확인 안 됨의 글 두 줄
struct CardWords: View {
    let c: CardNow, big: CGFloat, small: CGFloat
    var watch = false
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            switch c.look {
            case .rec:
                Text("PT 수업 녹음 중").font(.system(size: big * 0.85, weight: .semibold)).foregroundStyle(CardColor.white)
            case .cut:
                // 진짜 카드 안의 시계는 남는 폭을 모두 차지하려 든다. 폭을 정해 두지 않으면 "녹음 멈춤"이 밀려 보이지 않는다(그림으로 뽑을 때는 드러나지 않는다).
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("녹음 멈춤").font(.system(size: big, weight: .bold)).foregroundStyle(CardColor.white).layoutPriority(1)
                    CardClock(from: c.s.cutAt ?? c.s.at, size: big * 0.66).foregroundStyle(CardColor.orange).frame(width: big * 1.9, alignment: .leading)
                }
                Text(watch ? "폰에서 앱을 여세요" : "앱을 여세요").font(.system(size: small)).foregroundStyle(CardColor.gray)
            case .quiet:
                Text("소리 없음").font(.system(size: big, weight: .bold)).foregroundStyle(CardColor.white)
                Text("마이크를 확인하세요").font(.system(size: small)).foregroundStyle(CardColor.gray)
            case .lost:
                Text("확인 안 됨").font(.system(size: big, weight: .bold)).foregroundStyle(CardColor.white)
                Text(watch ? "폰을 확인하세요" : "앱을 열어 확인하세요").font(.system(size: small)).foregroundStyle(CardColor.gray)
            }
        }
        .lineLimit(1).minimumScaleFactor(0.7)
    }
}

/// 스스로 흐르는 시간
struct CardClock: View {
    let from: Date, size: CGFloat
    private var text: Text {
        let to = from.addingTimeInterval(9 * 3600)
        // 새 방식은 글자 폭만큼만 자리를 차지한다(옛 방식은 가장 긴 시간만큼 넓게 잡는다)
        if #available(iOS 18.0, *) { return Text(.currentDate, format: .timer(countingUpIn: from..<to)) }
        return Text(timerInterval: from...to, countsDown: false)
    }
    var body: some View {
        text.font(.system(size: size, weight: .semibold)).monospacedDigit().tracking(size > 30 ? -0.8 : 0)
            .lineLimit(1).minimumScaleFactor(0.6).multilineTextAlignment(.leading)
    }
}

struct CardDot: View {
    let size: CGFloat
    var body: some View { Circle().fill(CardColor.orange).frame(width: size, height: size) }
}

/// 왼쪽 그림: 녹음 중이면 점, 끊기거나 소리가 없으면 느낌표, 모르면 물음표
struct CardLead: View {
    let c: CardNow, size: CGFloat
    var body: some View {
        switch c.look {
        case .rec: CardDot(size: size * 0.6).frame(width: size, height: size)
        case .cut, .quiet: Image(systemName: "exclamationmark.circle.fill").resizable().symbolRenderingMode(.palette).foregroundStyle(CardColor.back, CardColor.orange).frame(width: size, height: size)
        case .lost: Image(systemName: "questionmark.circle").resizable().foregroundStyle(CardColor.gray).frame(width: size, height: size)
        }
    }
}

/// 끝날 때까지 남은 시간. 고리도 숫자도 카드가 스스로 센다(iOS 17 에서는 숫자만 앱이 1분마다 고친다).
struct CardRing: View {
    let s: CardAttributes.ContentState, size: CGFloat
    var body: some View {
        if let end = s.end, end > s.at {
            ProgressView(timerInterval: s.at...end, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                .progressViewStyle(.circular).tint(CardColor.orange).frame(width: size, height: size)
                .overlay {
                    left(end).font(.system(size: size * 0.3, weight: .semibold)).foregroundStyle(CardColor.white)
                        .lineLimit(1).minimumScaleFactor(0.6).multilineTextAlignment(.center).padding(size * 0.14)
                }
        }
    }
    @ViewBuilder private func left(_ end: Date) -> some View {
        if #available(iOS 18.0, *), s.left != nil { Text(.currentDate, format: .timer(countingDownIn: s.at..<end, showsHours: false, maxPrecision: .seconds(60))) } else { Text(s.left.map { "\($0)분" } ?? "끝") }
    }
}
