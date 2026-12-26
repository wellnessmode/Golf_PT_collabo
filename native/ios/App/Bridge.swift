import PTCore
import UIKit
import WebKit

/// 웹 화면과 주고받는 다리(약속은 native/README.md, 웹 쪽은 native/shared/bridge.js).
/// 받는 것은 허락한 두 곳의 맨 위 문서뿐이다.
final class Bridge: NSObject, WKScriptMessageHandler {
    static let name = "NGNativeHost"
    let site: Site
    weak var web: WKWebView?
    weak var screen: UIViewController?
    private var doc = 0                 // 문서가 바뀔 때마다 는다. 앞 문서가 물은 것의 답이 새 문서로 가지 않게 한다.
    private let rec = Recorder.shared
    private let io = DispatchQueue(label: "ng.io", qos: .userInitiated)
    private let keep = Keep(root: Files.place("keep"), spare: Recorder.roomLeast) { Recorder.shared.room() }      // io 에서만
    private let parcel = Parcel(spare: Recorder.roomLeast, room: { Recorder.shared.room() }, make: Files.temp)         // io 에서만
    private typealias A = [String: Any]
    private typealias Reply = (Result<Any, Oops>) -> Void

    init(site: Site) {
        self.site = site
        super.init()
        rec.tell = { [weak self] s in
            self?.emit("state", s.json)
            DispatchQueue.main.async { self?.stay(s.on) }
        }
    }
    deinit { awake?.invalidate() }

    func newPage() {
        doc += 1
        rec.state { [weak self] s in DispatchQueue.main.async { self?.stay(s.on) } }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        let f = m.frameInfo, o = f.securityOrigin
        guard m.name == Bridge.name, f.isMainFrame, m.webView === web, site.trusted(scheme: o.protocol, host: o.host, port: o.port, url: web?.url) else { return }
        guard let d = m.body as? A, let id = d["id"] as? NSNumber, let name = d["m"] as? String else { return }
        let now = doc
        call(name, d["a"] as? A ?? [:]) { [weak self] r in
            let out: A
            switch r {
            case .success(let v): out = ["id": id, "r": v]
            case .failure(let e): out = ["id": id, "err": e.code, "msg": e.msg]
            }
            let text = Bridge.json(out)
            DispatchQueue.main.async { if let s = self, s.doc == now { s.push(text) } }
        }
    }

    func emit(_ ev: String, _ d: [String: Any]) {
        let text = Bridge.json(["ev": ev, "d": d])
        DispatchQueue.main.async { self.push(text) }
    }
    private static func json(_ v: A) -> String {
        (try? JSONSerialization.data(withJSONObject: v, options: [.withoutEscapingSlashes])).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
    }
    private func push(_ text: String) {
        guard let w = web, let u = w.url, site.inside(u) else { return }
        w.callAsyncJavaScript("if (window.NGNative) NGNative._in(m)", arguments: ["m": text], in: nil, in: .page, completionHandler: nil)
    }

    // ---- 녹음하는 동안 웹 화면도 깨워 두기 ----

    // 앱이 화면 밖으로 나가면 녹음은 이어져도 시스템이 웹 화면은 몇 초 만에 재운다. 그러면 수업 중에 글로 옮기는 일이 멈추고, 앱을 다시 열 때 몰아서 하게 된다.
    // 웹 엔진은 앱이 시킨 글(스크립트)이 끝날 때까지는 웹 화면을 재우지 않는다. 그래서 녹음하는 동안 끝나지 않는 일을 하나 시켜 둔다.
    // 끊긴 동안(통화 따위) 시스템이 이것을 거둬 갈 수 있어 1분마다 새것으로 바꾼다. 웹 앱은 이것을 믿고 만들지 않는다: 잠들었다 깨어나도 밀린 것을 이어 한다.
    private var awake: Timer?
    private func stay(_ on: Bool) {
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "ngSleep") { return }        // 시험: 깨워 두지 않으면 어떻게 되는지 견준다
        #endif
        if on == (awake != nil) { if on { pin(true) }; return }
        awake?.invalidate(); awake = on ? Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in self?.pin(true) } : nil
        pin(on)
    }
    /// 앞의 것을 놓고(on 이면) 새것을 시킨다. 웹 앱의 글과 섞이지 않는 따로 떨어진 자리에서 한다.
    private func pin(_ on: Bool) {
        web?.callAsyncJavaScript("if (window.ngFree) window.ngFree(); window.ngFree = null; if (on) return new Promise(function (ok) { window.ngFree = ok; })",
                                 arguments: ["on": on], in: nil, in: .defaultClient, completionHandler: nil)
    }

    // ---- 부를 수 있는 것 ----

    private func num(_ a: A, _ k: String) -> Double { let d = (a[k] as? NSNumber)?.doubleValue ?? 0; return d.isFinite ? d : 0 }
    private func str(_ a: A, _ k: String) -> String { a[k] as? String ?? "" }
    private func yes(_ a: A, _ k: String) -> Bool { (a[k] as? NSNumber)?.boolValue ?? false }
    private func at(_ a: A, _ k: String) -> Int { let d = num(a, k); return d >= 0 && d < 1e12 ? Int(d) : -1 }
    private func plan(_ a: A) -> Plan { Plan(startAt: num(a, "startAt"), endAt: num(a, "endAt"), until: num(a, "until")) }

    private func call(_ name: String, _ a: A, _ done: @escaping Reply) {
        let rid = str(a, "rid")
        switch name {
        case "info": Phone.info { done(.success($0)) }
        case "ask":
            switch str(a, "what") {
            case "mic": Phone.askMic { done(.success(["state": $0 ? "ok" : "no"])) }
            case "notif": Notes.ask { done(.success(["state": $0 ? "ok" : "no"])) }
            default: done(.failure(Oops(code: "err", msg: "무엇을 물을지 알 수 없습니다")))
            }
        case "settings":
            let to = str(a, "what") == "notif" ? UIApplication.openNotificationSettingsURLString : UIApplication.openSettingsURLString
            if let u = URL(string: to) { UIApplication.shared.open(u) }
            done(.success([:] as A))
        case "mics": rec.mics { done(.success($0)) }
        case "start": rec.start(rid: rid, plan: plan(a), mic: str(a, "mic"), again: yes(a, "again")) { done($0.map { $0.json }) }
        case "plan": rec.plan(rid: rid, plan(a)) { done(.success($0.json)) }
        case "state": rec.state { done(.success($0.json)) }
        case "stop": rec.stop(rid: rid) { done(.success($0.json)) }
        case "list": rec.list { done(.success($0)) }
        case "drop": rec.drop(rid: rid) { done(.success([:] as A)) }
        case "read", "pack", "free": io.async { self.sound(name, rid, off: self.at(a, "off"), len: self.at(a, "len"), done) }
        case "keep", "kept": let page = doc; io.async { self.copy(name, a, page, done) }
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = yes(a, "on")
            done(.success([:] as A))
        case "share":
            var items = [Any]()
            let text = [str(a, "text"), str(a, "title")].first { !$0.isEmpty }
            if let t = text { items.append(t) }
            if let u = URL(string: str(a, "url")), u.scheme != nil { items.append(u) }
            sheet(items, [:], done)
        case "save": let page = doc; io.async { self.save(a, page, done) }
        case "open":
            guard let u = URL(string: str(a, "url")), site.go(u, fresh: true) == .outside else { done(.failure(Oops(code: "err", msg: "열 수 없는 주소입니다"))); return }
            UIApplication.hand(u) { ok in done(ok ? .success([:] as A) : .failure(Oops(code: "err", msg: "열지 못했습니다"))) }
        default: done(.failure(Oops(code: "err", msg: "모르는 이름입니다: " + name.prefix(20))))
        }
    }

    private func sound(_ name: String, _ rid: String, off: Int, len: Int, _ done: @escaping Reply) {
        let s = rec.store
        do {
            guard off >= 0 else { throw RecStore.Fail.bad }
            switch name {
            case "free": done(.success(["kept": try s.free(rid, off: off)]))
            case "read":
                guard len >= 0, len <= 480_000 else { throw RecStore.Fail.bad }
                let d = try s.read(rid, off: off, len: len)
                done(.success(["off": off, "len": d.count / 2, "b64": d.base64EncodedString()] as A))
            default:
                guard len > 0, len <= Pack.maxLen else { throw RecStore.Fail.bad }
                _ = try s.read(rid, off: off, len: 0)                      // 이미 지운 자리면 gone
                let n = max(0, min(len, (s.info(rid)?.total ?? 0) - off))
                guard n > 0 else { throw RecStore.Fail.bad }
                let d = try Pack.m4a(len: n) { try s.read(rid, off: off + $0, len: $1) }
                done(.success(["off": off, "len": n, "type": "audio/mp4", "b64": d.base64EncodedString()] as A))
            }
        } catch RecStore.Fail.gone { done(.failure(Oops(code: "gone", msg: "이미 지운 자리입니다"))) }
        catch RecStore.Fail.bad { done(.failure(Oops(code: "err", msg: "자리나 길이가 올바르지 않습니다"))) }
        catch let e as Oops { done(.failure(e)) }
        catch { done(.failure(Oops(code: "err", msg: "읽지 못했습니다"))) }
    }

    /// 웹 자료의 사본을 두고(keep) 읽는다(kept)
    private func copy(_ name: String, _ a: A, _ page: Int, _ done: @escaping Reply) {
        let who = str(a, "name"), off = at(a, "off")
        do {
            if name == "kept" {
                let p = try keep.get(who, off: off, len: at(a, "len"))
                done(.success(["at": Int64(p.at), "size": p.size, "off": off, "len": p.data.count, "b64": p.data.base64EncodedString()] as A)); return
            }
            guard let d = Data(base64Encoded: str(a, "b64")) else { throw Keep.Fail.bad }
            if off == 0 { Files.place("keep") }                            // 폴더가 없으면 만든다(백업에서 빼는 표시까지)
            done(.success(["size": try keep.put(who, off: off, d, end: yes(a, "end"), page: page)]))
        } catch Keep.Fail.gone { done(.failure(Oops(code: "gone", msg: "둔 사본이 없습니다"))) }
        catch Keep.Fail.full { done(.failure(Oops(code: "disk", msg: "폰에 남은 저장 공간이 모자랍니다"))) }
        catch Keep.Fail.bad { done(.failure(Oops(code: "err", msg: "이름이나 자리, 크기가 올바르지 않습니다"))) }
        catch { Log.note("사본 실패 \(error)"); done(.failure(Oops(code: "err", msg: "사본을 두거나 읽지 못했습니다"))) }
    }

    /// 나누어 온 파일을 모은다. 다 모이면 저장하거나 보내는 창을 띄우고, 창이 끝난 뒤에 답한다. end 가 없으면 한 번에 온 파일 하나다.
    private func save(_ a: A, _ page: Int, _ done: @escaping Reply) {
        do {
            guard let d = Data(base64Encoded: str(a, "b64")) else { throw Parcel.Fail.bad }
            let r = try parcel.add(str(a, "name"), off: at(a, "off"), d, end: (a["end"] as? NSNumber)?.boolValue ?? true, page: page), size: A = ["size": r.size]
            guard let f = r.file else { done(.success(size)); return }
            DispatchQueue.main.async { self.sheet([f], size, done) }
        } catch Parcel.Fail.full { done(.failure(Oops(code: "disk", msg: "폰에 남은 저장 공간이 모자랍니다"))) }
        catch Parcel.Fail.bad { done(.failure(Oops(code: "err", msg: "파일의 토막이 이어지지 않습니다"))) }
        catch { done(.failure(Oops(code: "err", msg: "파일을 만들지 못했습니다"))) }
    }

    /// 공유·저장 창. 그만두면 cancel
    private func sheet(_ items: [Any], _ answer: A, _ done: @escaping Reply) {
        guard !items.isEmpty, let top = screen?.top else { done(.failure(Oops(code: "err", msg: "보낼 것이 없습니다"))); return }
        top.give(items) { ok in done(ok ? .success(answer) : .failure(Oops(code: "cancel", msg: "그만두었습니다"))) }
    }
}

extension UIApplication {
    /// 주소를 폰에 맡긴다. 시스템은 앱이 화면에 있을 때만 받아 준다. 막 돌아오는 중이면 다 뜰 때까지 기다리고, 그래도 거절하면 0.7초 뒤에 다시 해 본다. 화면을 떠났으면 그만둔다(나중에 돌아왔을 때 느닷없이 열리지 않게).
    /// 웹 주소는 언제나 열 수 있는 것이라 몇 번 더 하고, 그 밖의 것은 열 앱이 없는 것일 수 있어 한 번만 더 한다.
    static func hand(_ u: URL, _ done: @escaping (Bool) -> Void) { hand(u, u.scheme?.lowercased().hasPrefix("http") == true ? 5 : 1, 12, done) }
    private static func hand(_ u: URL, _ more: Int, _ wait: Int, _ done: @escaping (Bool) -> Void) {
        func again(_ m: Int, _ w: Int) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { hand(u, m, w, done) } }
        switch shared.applicationState {
        case .background: done(false)
        case .inactive where wait > 0: again(more, wait - 1)
        default:
            shared.open(u) { ok in
                if !ok { Log.note("주소를 맡기지 못함, 앱 상태 \(shared.applicationState.rawValue)") }
                if ok || more == 0 { done(ok) } else { again(more - 1, wait) }
            }
        }
    }
}

extension UIViewController {
    /// 지금 맨 위에 떠 있는 화면
    var top: UIViewController { var v = self; while let p = v.presentedViewController, !p.isBeingDismissed { v = p }; return v }

    /// 공유·저장 창을 띄우고, 창이 정말 끝난 뒤에 한 번만 답한다.
    /// "파일에 저장"을 골랐다가 취소하면 iOS 는 끝났다고 말하지만 창은 그대로 남아 다시 저장할 수 있다. 그때 답하고 파일을 지우면 두 번째 저장이 조용히 실패한다.
    func give(_ items: [Any], _ done: @escaping (Bool) -> Void = { _ in }) {
        let v = UIActivityViewController(activityItems: items, applicationActivities: nil); var over = false
        func end(_ ok: Bool) { if over { return }; over = true; Files.sweep(items); done(ok) }
        v.completionWithItemsHandler = { [weak v] type, ok, _, e in
            if ok || type == nil || e != nil { end(ok); return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { if v?.presentingViewController == nil { end(false) } }      // 취소와 함께 창도 닫혔을 때
        }
        present(v, animated: true)
    }
}

/// 파일을 두는 곳
enum Files {
    /// 앱만 보는 자리(Application Support 아래). 잠근 동안에도 쓸 수 있게 하고(폰을 켠 뒤 한 번이라도 잠금을 풀었으면), iCloud 백업에는 넣지 않는다.
    @discardableResult static func place(_ name: String) -> URL {
        var u = URL.applicationSupportDirectory.appendingPathComponent(name, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication], ofItemAtPath: u.path)
        var v = URLResourceValues(); v.isExcludedFromBackup = true; try? u.setResourceValues(v)
        return u
    }

    // 내보낼 파일은 잠깐만 둔다
    private static var root: URL { FileManager.default.temporaryDirectory.appendingPathComponent("out", isDirectory: true) }
    static func temp(_ name: String) throws -> URL {
        let d = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        let bad = CharacterSet(charactersIn: "/\\:\0").union(.controlCharacters)
        var n = name.components(separatedBy: bad).joined(separator: "_").trimmingCharacters(in: CharacterSet(charactersIn: " ."))
        if n.isEmpty { n = "file" }
        n = String(n.suffix(120)).precomposedStringWithCanonicalMapping
        // 주소를 이렇게 만들어야 한글이 자모로 풀리지 않는다. 풀린 이름은 윈도우 컴퓨터에서 "ㅅㅜㅇㅓㅂ"처럼 보인다.
        return URL(string: d.absoluteString + (n.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "file")) ?? d.appendingPathComponent(n)
    }
    /// 보내고 나면 지운다(받는 앱이 다 읽을 때까지 잠깐 둔다)
    static func sweep(_ items: [Any]) {
        let d = items.compactMap { ($0 as? URL)?.deletingLastPathComponent() }.filter { $0.path.hasPrefix(root.path) }
        DispatchQueue.global().asyncAfter(deadline: .now() + 60) { d.forEach { try? FileManager.default.removeItem(at: $0) } }
    }
    static func sweepAll() { try? FileManager.default.removeItem(at: root) }
}
