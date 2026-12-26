import Network
import PTCore
import UIKit
import WebKit

/// 웹 앱을 화면 가득 띄운다. 안전 영역과 색은 웹 화면이 스스로 맞춘다.
final class WebScreen: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let home: URL, site: Site, bridge: Bridge
    private var web: WKWebView!
    private lazy var lost = Lost { [weak self] in self?.reload() }
    private var loaded = false, dead = false            // 한 번이라도 떴다 · 웹 화면이 꺼져 다시 불러와야 한다
    private let net = NWPathMonitor()
    private var files = [ObjectIdentifier: URL]()       // 받는 중인 파일

    init(home: URL, site: Site) {
        self.home = home; self.site = site; bridge = Bridge(site: site)
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    deinit { net.cancel() }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let back = UIColor(red: 10 / 255, green: 10 / 255, blue: 11 / 255, alpha: 1)
        view.backgroundColor = back
        web = WKWebView(frame: view.bounds, configuration: setup())
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self; web.uiDelegate = self
        web.isOpaque = false; web.backgroundColor = back; web.underPageBackgroundColor = back; web.scrollView.backgroundColor = back
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif
        view.addSubview(web)
        lost.frame = view.bounds; lost.autoresizingMask = [.flexibleWidth, .flexibleHeight]; lost.isHidden = true
        view.addSubview(lost)
        bridge.web = web; bridge.screen = self
        // 자판이 내려간 뒤 화면이 위로 밀린 채 남는 일을 막는다
        NotificationCenter.default.addObserver(self, selector: #selector(settle), name: UIResponder.keyboardDidHideNotification, object: nil)
        net.pathUpdateHandler = { [weak self] p in if p.status == .satisfied { DispatchQueue.main.async { if let s = self, !s.lost.isHidden { s.reload() } } } }
        net.start(queue: .global(qos: .utility))
        reload()
    }

    private func setup() -> WKWebViewConfiguration {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .default()                             // 앱을 꺼도 남는 저장소
        c.limitsNavigationsToAppBoundDomains = true                 // Info.plist 의 WKAppBoundDomains. 이것이 있어야 서비스 워커가 돈다.
        c.applicationNameForUserAgent = (c.applicationNameForUserAgent ?? "Mobile/15E148") + " NGPT/" + Phone.ver
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.allowsPictureInPictureMediaPlayback = false
        c.dataDetectorTypes = []
        c.preferences.javaScriptCanOpenWindowsAutomatically = false
        let u = c.userContentController
        u.add(bridge, name: Bridge.name)
        u.addUserScript(WKUserScript(source: script(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // 두 손가락 확대와 입력 칸을 누를 때의 확대를 막는다
        u.addUserScript(WKUserScript(source: "(function(){var v=document.querySelector('meta[name=viewport]');if(v&&!/maximum-scale/.test(v.content))v.content+=', maximum-scale=1, user-scalable=no'})()", injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        return c
    }

    /// 다리는 허락한 두 곳의 문서에만 넣는다(주소를 한 번 더 확인한다. 앱 쪽에서도 받을 때마다 확인한다).
    private func script() -> String {
        guard let u = Bundle.main.url(forResource: "bridge", withExtension: "js"), let js = try? String(contentsOf: u, encoding: .utf8) else { return "" }
        let local = site.local.map { "h===\"\($0)\"" }.joined(separator: "||")
        return "(function(h,p,s){if(!((s==='https:'&&(h==='pt.nationalgym.kr'||(h==='wellnessmode.github.io'&&/^\\/Golf_PT_collabo(\\/|$)/.test(p))))"
            + (local.isEmpty ? "" : "||" + local) + "))return;\n" + js.replacingOccurrences(of: "__OS__", with: "ios") + "\n})(location.hostname,location.pathname,location.protocol);"
    }

    // ---- 부르기 ----

    func reload() {
        dead = false
        if !lost.isHidden { lost.wait(true) }
        if let u = web.url, loaded, site.inside(u) { web.reload() } else { web.load(URLRequest(url: home, timeoutInterval: 30)) }
    }
    /// 앱이 화면에 나타남·사라짐
    func front(_ on: Bool) {
        bridge.emit("front", ["on": on])
        if on, dead || !lost.isHidden { reload() }
    }

    private func failed(_ e: Error) {
        let e = e as NSError
        // 다른 주소로 넘기거나 내려받기로 바꾼 것은 실패가 아니다
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" && e.code == 102 { return }
        Log.note("화면을 불러오지 못함 \(e.domain) \(e.code)")
        // 시간 초과, 주소를 찾지 못함, 이어지지 않음, 도중에 끊김, 인터넷 없음, 로밍·통화 중 데이터 꺼짐. -1200 대는 와이파이에 로그인해야 하는 곳에서 흔하다
        lost.show(net: e.domain == NSURLErrorDomain && ([-1001, -1003, -1004, -1005, -1006, -1009, -1018, -1019, -1020].contains(e.code) || (-1204 ... -1200).contains(e.code)))
    }
    func webView(_ w: WKWebView, didCommit n: WKNavigation!) {
        bridge.newPage(); loaded = true; lost.isHidden = true; lost.wait(false)
        #if DEBUG
        Probe.shared.page(w)
        #endif
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { w.scrollView.pinchGestureRecognizer?.isEnabled = false }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(e) }

    /// 폰의 기억이 모자라 웹 화면만 꺼진 것. 녹음은 앱이 하고 있어 그대로 이어진다. 열 때마다 꺼지면(1분에 네 번) 되풀이하지 않고 사람이 누르기를 기다린다.
    private var falls = [Date]()
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        Log.note("웹 화면이 꺼져 다시 부름")
        bridge.newPage()
        falls = falls.filter { $0.timeIntervalSinceNow > -60 } + [Date()]
        if falls.count > 3 { lost.show(net: false) } else if UIApplication.shared.applicationState == .background { dead = true } else { reload() }
    }

    @objc private func settle() {
        let s = web.scrollView, most = max(0, s.contentSize.height - s.bounds.height)
        if s.contentOffset.y > most || s.contentOffset.x != 0 { s.setContentOffset(CGPoint(x: 0, y: min(s.contentOffset.y, most)), animated: false) }
    }

    // ---- 어디로 갈 수 있나 ----

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { done(.cancel); return }
        if a.shouldPerformDownload { done(.download); return }
        if let f = a.targetFrame, !f.isMainFrame {                  // 화면 안의 작은 틀(리포트 미리보기)
            done(site.inside(u) || ["about", "blob", "data"].contains(u.scheme ?? "") ? .allow : .cancel); return
        }
        switch site.go(u, fresh: a.targetFrame == nil) {
        case .inside: done(.allow)
        case .outside: done(.cancel); out(u)
        case .none: done(.cancel)
        }
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler done: @escaping (WKNavigationResponsePolicy) -> Void) {
        // 서버가 오류로 답하면 그 글을 보여 주지 않는다. 서비스 워커가 저장해 둔 화면으로 열 수 있으면 여기에 오류가 오지 않는다.
        if r.isForMainFrame, let h = r.response as? HTTPURLResponse, h.statusCode >= 400 { Log.note("서버가 \(h.statusCode) 로 답함"); done(.cancel); lost.show(net: false); return }
        done(r.canShowMIMEType ? .allow : .download)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, site.go(u, fresh: true) == .outside { out(u) }
        return nil
    }
    private func out(_ u: URL) {
        UIApplication.hand(u) { [weak self] ok in
            if !ok, UIApplication.shared.applicationState != .background { self?.ask("이 링크를 열 수 있는 앱이 폰에 없습니다.") { $0.addAction(UIAlertAction(title: "확인", style: .default)) } }
        }
    }

    // ---- 카메라와 마이크(동작 영상, 시험 녹음) ----

    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler done: @escaping (WKPermissionDecision) -> Void) {
        done(site.trusted(scheme: o.protocol, host: o.host, port: o.port, url: w.url) ? .grant : .deny)
    }

    // ---- 묻는 창 ----

    private func ask(_ text: String, _ setup: (UIAlertController) -> Void) {
        guard view.window != nil else { return }
        let a = UIAlertController(title: nil, message: text, preferredStyle: .alert)
        setup(a); top.present(a, animated: true)
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let r = Once<Void>((), { done() })
        ask(m) { $0.addAction(UIAlertAction(title: "확인", style: .default) { _ in r.say(()) }) }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let r = Once(false, done)
        ask(m) { $0.addAction(UIAlertAction(title: "취소", style: .cancel) { _ in r.say(false) }); $0.addAction(UIAlertAction(title: "확인", style: .default) { _ in r.say(true) }) }
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt m: String, defaultText d: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        let r = Once<String?>(nil, done)
        ask(m) { a in
            a.addTextField { $0.text = d }
            a.addAction(UIAlertAction(title: "취소", style: .cancel) { _ in r.say(nil) })
            a.addAction(UIAlertAction(title: "확인", style: .default) { [weak a] _ in r.say(a?.textFields?.first?.text ?? "") })
        }
    }

    // ---- 내려받기 ----

    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String, completionHandler done: @escaping (URL?) -> Void) {
        let f = try? Files.temp(n); files[ObjectIdentifier(d)] = f; done(f)
    }
    func downloadDidFinish(_ d: WKDownload) {
        guard let f = files.removeValue(forKey: ObjectIdentifier(d)) else { return }
        let v = UIActivityViewController(activityItems: [f], applicationActivities: nil)
        v.completionWithItemsHandler = { _, _, _, _ in Files.sweep([f]) }
        top.present(v, animated: true)
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) {
        files.removeValue(forKey: ObjectIdentifier(d))
        ask("파일을 받지 못했습니다. 다시 시도하세요.") { $0.addAction(UIAlertAction(title: "확인", style: .default)) }
    }
}

/// 웹 화면이 물은 것에는 꼭 한 번 답해야 한다(답하지 않으면 앱이 꺼진다). 창이 단추를 누르지 않고 사라지면 "취소"로 답한다.
private final class Once<T> {
    private var f: ((T) -> Void)?, other: T
    init(_ other: T, _ f: @escaping (T) -> Void) { self.other = other; self.f = f }
    func say(_ v: T) { let g = f; f = nil; g?(v) }
    deinit { f?(other) }
}

/// 웹 화면을 열지 못했을 때: 인터넷이 없거나 서버가 오류로 답함
private final class Lost: UIView {
    private let again: () -> Void, button = UIButton(type: .system), wheel = UIActivityIndicatorView(style: .medium), t = UILabel(), s = UILabel()

    init(_ again: @escaping () -> Void) {
        self.again = again
        super.init(frame: .zero)
        let white = UIColor(red: 244 / 255, green: 244 / 255, blue: 241 / 255, alpha: 1), gray = UIColor(red: 180 / 255, green: 180 / 255, blue: 174 / 255, alpha: 1)
        backgroundColor = UIColor(red: 10 / 255, green: 10 / 255, blue: 11 / 255, alpha: 1)
        t.font = .systemFont(ofSize: 22, weight: .bold); t.textColor = white; s.font = .systemFont(ofSize: 16); s.textColor = gray
        for l in [t, s] { l.numberOfLines = 0; l.textAlignment = .center }
        var c = UIButton.Configuration.filled()
        c.title = "다시 시도"; c.baseBackgroundColor = UIColor(red: 1, green: 107 / 255, blue: 0, alpha: 1); c.baseForegroundColor = .black
        c.cornerStyle = .large; c.contentInsets = NSDirectionalEdgeInsets(top: 14, leading: 32, bottom: 14, trailing: 32)
        c.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { var a = $0; a.font = .systemFont(ofSize: 17, weight: .bold); return a }
        button.configuration = c
        button.addAction(UIAction { [weak self] _ in self?.again() }, for: .touchUpInside)
        let v = UIStackView(arrangedSubviews: [t, s, button, wheel])
        v.axis = .vertical; v.alignment = .center; v.spacing = 14; v.setCustomSpacing(26, after: s)
        v.translatesAutoresizingMaskIntoConstraints = false
        addSubview(v)
        NSLayoutConstraint.activate([v.centerYAnchor.constraint(equalTo: centerYAnchor), v.leadingAnchor.constraint(equalTo: safeAreaLayoutGuide.leadingAnchor, constant: 28), v.trailingAnchor.constraint(equalTo: safeAreaLayoutGuide.trailingAnchor, constant: -28)])
        wheel.color = gray
    }
    required init?(coder: NSCoder) { fatalError() }
    func wait(_ on: Bool) { button.isEnabled = !on; if on { wheel.startAnimating() } else { wheel.stopAnimating() } }
    func show(net: Bool) {
        t.text = net ? "인터넷 연결을 확인하세요" : "화면을 열지 못했습니다"
        s.text = net ? "와이파이나 데이터를 켠 뒤 다시 시도하세요." : "잠시 뒤에 다시 시도하세요."
        wait(false); isHidden = false
    }
}
