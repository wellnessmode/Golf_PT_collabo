import Foundation
import os

/// 기록에는 상태를 나타내는 말과 숫자만 남긴다. 수업 이름·글·소리는 남기지 않는다.
enum Log {
    private static let l = Logger(subsystem: "kr.nationalgym.pt", category: "app")
    static func note(_ s: String) {
        l.log("\(s, privacy: .public)")
        #if DEBUG
        Probe.shared.line(s)
        #endif
    }
}
