import AVFAudio
import UIKit

/// 시험에만 쓰는 다른 앱. 켜지면 소리 기능을 가져갔다가(-secs 초 뒤) 놓는다. 출시판에는 들어가지 않는다.
///   -mode play : 소리를 낸다(함께 쓰지 않음)   -mode rec : 마이크를 쓴다(함께 쓰지 않음)   -mode mix : 마이크를 함께 쓴다
@main
final class Noise: UIResponder, UIApplicationDelegate {
    private let engine = AVAudioEngine(), text = UILabel()

    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
    func application(_ app: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: s.role); c.delegateClass = NoiseScene.self; return c
    }
    func go(_ show: @escaping (String) -> Void) {
        let d = UserDefaults.standard, mode = d.string(forKey: "mode") ?? "play", secs = max(1, d.double(forKey: "secs")), s = AVAudioSession.sharedInstance()
        do {
            switch mode {
            case "rec": try s.setCategory(.playAndRecord, mode: .default, options: [])
            case "mix": try s.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers])
            default: try s.setCategory(.playback)
            }
            try s.setActive(true)
            if mode == "play" {
                var k = 0.0; let f = engine.outputNode.outputFormat(forBus: 0), rate = f.sampleRate
                let n = AVAudioSourceNode { _, _, frames, list in
                    let b = UnsafeMutableAudioBufferListPointer(list)
                    for i in 0..<Int(frames) { let v = Float(0.05 * sin(2 * .pi * 300 * k / rate)); k += 1; for x in b { x.mData!.assumingMemoryBound(to: Float.self)[i] = v } }
                    return noErr
                }
                engine.attach(n); engine.connect(n, to: engine.mainMixerNode, format: nil)
            } else { engine.inputNode.installTap(onBus: 0, bufferSize: 4096, format: nil) { _, _ in } }
            try engine.start()
            show("켬 \(mode)")
        } catch { show("실패 \((error as NSError).code)") }
        DispatchQueue.main.asyncAfter(deadline: .now() + secs) { [self] in
            engine.stop()
            do { try s.setActive(false, options: .notifyOthersOnDeactivation); show("끔") } catch { show("끄기 실패 \((error as NSError).code)") }
        }
    }
}

final class NoiseScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo s: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let v = UIViewController(), l = UILabel(), w = UIWindow(windowScene: scene)
        l.frame = v.view.bounds; l.autoresizingMask = [.flexibleWidth, .flexibleHeight]; l.textAlignment = .center; l.text = "준비"; l.accessibilityIdentifier = "noise"
        v.view.backgroundColor = .systemBackground; v.view.addSubview(l); w.rootViewController = v; w.makeKeyAndVisible(); window = w
        (UIApplication.shared.delegate as? Noise)?.go { t in DispatchQueue.main.async { l.text = t } }
    }
}
