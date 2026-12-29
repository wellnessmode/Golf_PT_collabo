import ActivityKit
import Foundation

/// 잠금 화면 카드에 보내는 것. 회원 이름은 넣지 않는다.
struct CardAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var at: Date            // 시계가 세기 시작한 때(카드가 스스로 센다)
        var end: Date?          // 끝날 시각
        var cutAt: Date?        // 끊겼으면 그때
        var left: Int?          // 끝날 시각까지 남은 분(보낸 때 기준)
        var quiet: Bool? = nil  // 소리가 들어오지 않는다(없으면 들어온다)
    }
}
