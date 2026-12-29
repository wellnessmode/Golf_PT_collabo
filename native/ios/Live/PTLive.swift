import ActivityKit
import SwiftUI
import WidgetKit

@main
struct PTLiveBundle: WidgetBundle {
    var body: some Widget { RecCard() }
}

private typealias Ctx = ActivityViewContext<CardAttributes>
private extension ActivityViewContext where Attributes == CardAttributes {
    var now: CardNow { CardNow(s: state, stale: isStale) }
}

/// 잠금 화면·다이내믹 아일랜드·애플워치 스마트 스택의 "녹음 중" 카드. 모양은 Shared/CardViews.swift
struct RecCard: Widget {
    private var base: some WidgetConfiguration {
        ActivityConfiguration(for: CardAttributes.self) { c in
            Group { if #available(iOS 18.0, *) { Fit(c: c.now) } else { PhoneCard(c: c.now) } }
                .activityBackgroundTint(CardColor.back).activitySystemActionForegroundColor(CardColor.white)
        } dynamicIsland: { x in
            let c = x.now
            return DynamicIsland {
                // 그림은 카메라 옆에, 글은 카메라 아래에 놓인다. 그림을 글의 높이까지 내려야 한 줄로 보인다(글이 두 줄이면 그 가운데)
                DynamicIslandExpandedRegion(.leading) { CardLead(c: c, size: 30).padding(.leading, 6).padding(.top, c.look == .rec ? 14 : 25) }
                DynamicIslandExpandedRegion(.trailing) { if c.look == .rec { CardRing(s: c.s, size: 44).padding(.trailing, 4) } }
                DynamicIslandExpandedRegion(.center) { CardWords(c: c, big: 20, small: 14).frame(maxWidth: .infinity, alignment: .leading) }
                DynamicIslandExpandedRegion(.bottom) {
                    if c.look == .rec { CardClock(from: c.s.at, size: 34).foregroundStyle(CardColor.white).frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 6) }
                }
            } compactLeading: {
                CardLead(c: c, size: 18).padding(.leading, 2)
            } compactTrailing: {
                switch c.look {
                case .rec: CardClock(from: c.s.at, size: 15).foregroundStyle(CardColor.white).frame(width: 52)
                case .cut: CardClock(from: c.s.cutAt ?? c.s.at, size: 15).foregroundStyle(CardColor.orange).frame(width: 46)
                case .quiet: Text("소리 없음").font(.system(size: 13, weight: .semibold)).foregroundStyle(CardColor.orange)
                case .lost: Text("확인").font(.system(size: 14, weight: .semibold)).foregroundStyle(CardColor.gray)
                }
            } minimal: {
                CardLead(c: c, size: 18)
            }
            .keylineTint(CardColor.orange)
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
    let c: CardNow
    @Environment(\.activityFamily) private var family
    var body: some View { if family == .small { WatchCard(c: c) } else { PhoneCard(c: c) } }
}
