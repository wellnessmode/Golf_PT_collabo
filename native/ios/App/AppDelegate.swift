import PTCore
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Notes.setup()
        Files.sweepAll()
        _ = Recorder.shared
        #if DEBUG
        Probe.shared.begin()
        #endif
        return true
    }
    func application(_ app: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: s.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
    func applicationWillTerminate(_ app: UIApplication) { Recorder.shared.dying() }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var screen: WebScreen?

    func scene(_ scene: UIScene, willConnectTo s: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        var home = Site.home, site = Site()
        #if DEBUG
        if let u = Probe.shared.home { home = u; site.local = Probe.local }
        #endif
        let v = WebScreen(home: home, site: site), w = UIWindow(windowScene: scene)
        w.overrideUserInterfaceStyle = .dark
        w.rootViewController = v; w.makeKeyAndVisible()
        window = w; screen = v
    }
    func sceneWillEnterForeground(_ s: UIScene) { Recorder.shared.front(true); screen?.front(true) }
    func sceneDidEnterBackground(_ s: UIScene) { Recorder.shared.front(false); screen?.front(false) }
}
