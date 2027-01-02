// swift-tools-version:5.9
// 화면·마이크와 상관없는 계산만 모은 꾸러미. 아이폰 앱과 워치 앱이 함께 쓰고, 맥 없이(리눅스에서도) 시험할 수 있다.
import PackageDescription

let package = Package(
    name: "PTCore",
    platforms: [.iOS(.v17), .watchOS(.v10), .macOS(.v13)],
    products: [.library(name: "PTCore", targets: ["PTCore"])],
    targets: [
        .target(name: "PTCore"),
        .testTarget(name: "PTCoreTests", dependencies: ["PTCore"]),
    ]
)
