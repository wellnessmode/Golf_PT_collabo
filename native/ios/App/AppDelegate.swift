import BackgroundTasks
import PTCore
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Notes.setup(); Waker.setup()
        Files.sweepAll()
        _ = Recorder.shared
        Wrist.shared.begin()                       // 워치가 물으면 시스템이 앱을 화면 밖에서 켠다. 그때도 여기서 이어야 답할 수 있다
        Phone.info { _ in }                        // 오래 걸릴 수 있는 것을 미리 알아 둔다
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
    func applicationWillTerminate(_ app: UIApplication) { Recorder.shared.dying(); Wrist.shared.flush() }
}

/// 녹음의 기간(3일)이 끝날 때쯤 앱을 잠깐 깨워 지우게 한다.
/// 언제 깨울지는 시스템이 정한다(정한 때보다 늦을 수 있다). 앱을 밀어서 껐거나 폰 설정에서 "백그라운드 앱 새로 고침"을 껐으면 깨우지 않는다. 그때는 다음에 앱을 켤 때 지운다.
enum Waker {
    static let id = "kr.nationalgym.pt.tidy"       // Info.plist 의 BGTaskSchedulerPermittedIdentifiers 와 같아야 한다
    static func setup() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: id, using: nil) { t in Recorder.shared.tidy { t.setTaskCompleted(success: true) } }
    }
    /// at(ms) 뒤에 깨워 달라고 맡긴다. 앞서 맡긴 것은 바뀐다. nil 이면 거둔다.
    static func plan(_ at: Double?) {
        guard let at else { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: id); return }
        let r = BGAppRefreshTaskRequest(identifier: id); r.earliestBeginDate = Date(timeIntervalSince1970: at / 1000)
        do { try BGTaskScheduler.shared.submit(r) } catch { Log.note("깨우기를 맡기지 못함 \((error as NSError).code)") }      // 시뮬레이터에는 이 기능이 없어 언제나 1
    }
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
