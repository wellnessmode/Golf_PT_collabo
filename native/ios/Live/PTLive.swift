import ActivityKit
import SwiftUI
import WidgetKit

@main
struct PTLiveBundle: WidgetBundle {
    var body: some Widget { RecCard() }
}

private let orange = Color(red: 1, green: 107 / 255, blue: 0), white = Color(red: 244 / 255, green: 244 / 255, blue: 241 / 255)
private let gray = Color(red: 180 / 255, green: 180 / 255, blue: 174 / 255), back = Color(red: 28 / 255, green: 28 / 255, blue: 30 / 255)

/// 카드가 보이는 세 가지. lost = 앱에서 소식이 끊김(앱이 꺼졌을 수 있다). 이때 "녹음 중"이라고 계속 말하지 않는다.
private enum Look { case rec, cut, lost }
private typealias Ctx = ActivityViewContext<CardAttributes>
private extension ActivityViewContext where Attributes == CardAttributes {
    var look: Look { isStale ? .lost : state.cutAt != nil ? .cut : .rec }
}

struct RecCard: Widget {
    private var base: some WidgetConfiguration {
        ActivityConfiguration(for: CardAttributes.self) { c in
            Group { if #available(iOS 18.0, *) { Fit(c: c) } else { Phone(c: c) } }
                .activityBackgroundTint(back).activitySystemActionForegroundColor(white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Lead(c: c, size: 30).padding(.leading, 6) }
                DynamicIslandExpandedRegion(.trailing) { if c.look == .rec { Ring(s: c.state, size: 44).padding(.trailing, 4) } }
                DynamicIslandExpandedRegion(.center) { Words(c: c, big: 20, small: 14).frame(maxWidth: .infinity, alignment: .leading) }
                DynamicIslandExpandedRegion(.bottom) { if c.look == .rec { Clock(from: c.state.at, size: 34).foregroundStyle(white).frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 6) } }
            } compactLeading: {
                Lead(c: c, size: 18).padding(.leading, 2)
            } compactTrailing: {
                switch c.look {
                case .rec: Clock(from: c.state.at, size: 15).foregroundStyle(white).frame(width: 52)
                case .cut: Clock(from: c.state.cutAt ?? c.state.at, size: 15).foregroundStyle(orange).frame(width: 46)
                case .lost: Text("확인").font(.system(size: 14, weight: .semibold)).foregroundStyle(gray)
                }
            } minimal: {
                Lead(c: c, size: 18)
            }
            .keylineTint(orange)
        }
        .configurationDisplayName("PT 수업 녹음").description("녹음이 켜져 있는지 보여 줍니다.")
    }
    var body: some WidgetConfiguration {
        // 애플워치 스마트 스택용 작은 카드(iOS 18, watchOS 11 부터)
        if #available(iOS 18.0, *) { return base.supplementalActivityFamilies([.small]) }
        return base
    }
}

@available(iOS 18.0, *)
private struct Fit: View {
    let c: Ctx
    @Environment(\.activityFamily) private var family
    var body: some View { if family == .small { Watch(c: c) } else { Phone(c: c) } }
}

/// 아이폰 잠금 화면
private struct Phone: View {
    let c: Ctx
    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            if c.look == .rec {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) { Dot(size: 11); Text("PT 수업 녹음 중").font(.system(size: 17, weight: .semibold)).foregroundStyle(white) }
                    Clock(from: c.state.at, size: 42).foregroundStyle(white)
                }
                Spacer(minLength: 0)
                Ring(s: c.state, size: 58)
            } else {
                Lead(c: c, size: 44)
                Words(c: c, big: 24, small: 16)
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 15)
    }
}

/// 애플워치 스마트 스택(native/shared/faces/apple-card-*.svg)
private struct Watch: View {
    let c: Ctx
    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            if c.look == .rec {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 5) { Dot(size: 10); Text("녹음 중").font(.system(size: 16, weight: .semibold)).foregroundStyle(white) }
                    Clock(from: c.state.at, size: 36).foregroundStyle(white)
                }
                Spacer(minLength: 0)
                Ring(s: c.state, size: 44)
            } else {
                Lead(c: c, size: 34)
                Words(c: c, big: 23, small: 15.5, watch: true)
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 8)
    }
}

/// 끊김·확인 안 됨의 글 두 줄
private struct Words: View {
    let c: Ctx, big: CGFloat, small: CGFloat
    var watch = false
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            switch c.look {
            case .rec:
                Text("PT 수업 녹음 중").font(.system(size: big * 0.85, weight: .semibold)).foregroundStyle(white)
            case .cut:
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("녹음 멈춤").font(.system(size: big, weight: .bold)).foregroundStyle(white).layoutPriority(1)
                    Clock(from: c.state.cutAt ?? c.state.at, size: big * 0.66).foregroundStyle(orange)
                }
                Text(watch ? "폰에서 앱을 여세요" : "앱을 여세요").font(.system(size: small)).foregroundStyle(gray)
            case .lost:
                Text("확인 안 됨").font(.system(size: big, weight: .bold)).foregroundStyle(white)
                Text(watch ? "폰을 확인하세요" : "앱을 열어 확인하세요").font(.system(size: small)).foregroundStyle(gray)
            }
        }
        .lineLimit(1).minimumScaleFactor(0.7)
    }
}

/// 스스로 흐르는 시간
private struct Clock: View {
    let from: Date, size: CGFloat
    var body: some View {
        Text(timerInterval: from...from.addingTimeInterval(9 * 3600), countsDown: false)
            .font(.system(size: size, weight: .semibold)).monospacedDigit().tracking(size > 30 ? -0.8 : 0)
            .lineLimit(1).minimumScaleFactor(0.6).multilineTextAlignment(.leading)
    }
}

private struct Dot: View {
    let size: CGFloat
    var body: some View { Circle().fill(orange).frame(width: size, height: size) }
}

/// 왼쪽 그림: 녹음 중이면 점, 끊기면 느낌표, 모르면 물음표
private struct Lead: View {
    let c: Ctx, size: CGFloat
    var body: some View {
        switch c.look {
        case .rec: Dot(size: size * 0.6).frame(width: size, height: size)
        case .cut: Image(systemName: "exclamationmark.circle.fill").resizable().symbolRenderingMode(.palette).foregroundStyle(back, orange).frame(width: size, height: size)
        case .lost: Image(systemName: "questionmark.circle").resizable().foregroundStyle(gray).frame(width: size, height: size)
        }
    }
}

/// 끝날 때까지 남은 시간. 고리는 스스로 차고, 가운데 숫자는 앱이 1분마다 고친다.
private struct Ring: View {
    let s: CardAttributes.ContentState, size: CGFloat
    var body: some View {
        if let end = s.end, end > s.at {
            ProgressView(timerInterval: s.at...end, countsDown: false, label: { EmptyView() }, currentValueLabel: {
                Text(s.left.map { "\($0)분" } ?? "끝").font(.system(size: size * 0.3, weight: .semibold)).foregroundStyle(white).lineLimit(1).minimumScaleFactor(0.6)
            })
            .progressViewStyle(.circular).tint(orange).frame(width: size, height: size)
        }
    }
}
