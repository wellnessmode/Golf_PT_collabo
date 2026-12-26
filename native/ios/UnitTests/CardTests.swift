import SwiftUI
import XCTest
@testable import PTLog

/// 카드를 그림으로 뽑는다. 애플워치용 작은 카드는 시뮬레이터에서 볼 곳이 없어 여기서만 볼 수 있다.
final class CardTests: XCTestCase {
    @MainActor func testDrawCards() throws {
        let now = Date(), at = now.addingTimeInterval(-(23 * 60 + 41)), end = now.addingTimeInterval(25 * 60 + 40), cut = now.addingTimeInterval(-72)
        let rec = CardAttributes.ContentState(at: at, end: end, cutAt: nil, left: 26), off = CardAttributes.ContentState(at: at, end: end, cutAt: cut, left: 26), mute = CardAttributes.ContentState(at: at, end: end, cutAt: nil, left: 26, quiet: true)
        let late = CardAttributes.ContentState(at: now.addingTimeInterval(-4000), end: now.addingTimeInterval(-60), cutAt: nil, left: nil)
        let all = [CardNow(s: rec, stale: false), CardNow(s: off, stale: false), CardNow(s: rec, stale: true), CardNow(s: late, stale: false), CardNow(s: mute, stale: false)]
        func card(_ v: some View, _ w: CGFloat, _ h: CGFloat) -> some View { v.frame(width: w, height: h).background(CardColor.back).clipShape(RoundedRectangle(cornerRadius: 20)) }
        // 아이폰 잠금 화면(폭 371)과 애플워치 46mm 스마트 스택(194×80.5), 42mm(174×76)
        let sheet = VStack(spacing: 14) { ForEach(0..<all.count, id: \.self) { i in HStack(spacing: 14) { card(PhoneCard(c: all[i]), 371, 100); card(WatchCard(c: all[i]), 194, 80.5); card(WatchCard(c: all[i]), 174, 76) } } }
            .padding(16).background(Color.black).environment(\.colorScheme, .dark)
        let r = ImageRenderer(content: sheet); r.scale = 2
        let png = try XCTUnwrap(r.uiImage?.pngData())
        try png.write(to: URL.documentsDirectory.appendingPathComponent("cards.png"))
        XCTAssertEqual(all.map { "\($0.look)" }, ["rec", "cut", "lost", "rec", "quiet"])
        // 앞 판의 앱이 띄워 둔 카드에는 quiet 가 없다. 그래도 읽혀야 한다
        let old = try JSONSerialization.jsonObject(with: JSONEncoder().encode(rec)) as! [String: Any]; XCTAssertNil(old["quiet"])
        XCTAssertEqual(try JSONDecoder().decode(CardAttributes.ContentState.self, from: JSONSerialization.data(withJSONObject: old)), rec)
    }
}
