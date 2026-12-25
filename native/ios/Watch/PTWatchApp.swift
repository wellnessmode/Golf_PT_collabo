import SwiftUI

/// 애플워치 앱의 자리. 화면과 폰 연결은 다음 작업에서 넣는다.
@main
struct PTWatchApp: App {
    var body: some Scene { WindowGroup { Text("폰에서 앱을 여세요").font(.headline) } }
}
