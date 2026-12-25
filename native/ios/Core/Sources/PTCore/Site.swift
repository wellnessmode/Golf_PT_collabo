import Foundation

/// 앱 안에서 여는 곳은 두 곳뿐이다. 나머지는 폰의 브라우저나 그 앱으로 보낸다.
public struct Site {
    public static let home = URL(string: "https://wellnessmode.github.io/Golf_PT_collabo/pt/")!
    /// 시험판에서만 더 받는 주소(http)
    public var local: Set<String>
    public init(local: Set<String> = []) { self.local = local }

    public enum Go: Equatable { case inside, outside, none }

    public func inside(_ u: URL) -> Bool {
        guard let c = URLComponents(url: u, resolvingAgainstBaseURL: true), let host = c.host?.lowercased(), c.user == nil, c.password == nil else { return false }
        switch c.scheme?.lowercased() {
        case "https":
            guard c.port == nil || c.port == 443 else { return false }
            if host == "pt.nationalgym.kr" { return true }
            return host == "wellnessmode.github.io" && (c.path == "/Golf_PT_collabo" || c.path.hasPrefix("/Golf_PT_collabo/"))
        case "http": return local.contains(host)
        default: return false
        }
    }

    /// 다리를 쓸 수 있는 문서인가(보낸 틀의 주소로 본다)
    public func trusted(scheme: String, host: String, port: Int, url: URL?) -> Bool {
        guard let u = url, inside(u), u.scheme?.lowercased() == scheme.lowercased(), u.host?.lowercased() == host.lowercased() else { return false }
        return port == 0 || port == (u.port ?? (scheme == "https" ? 443 : 80))
    }

    /// 맨 위 화면이 이 주소로 가려 할 때. fresh = 새 창(target=_blank)
    public func go(_ u: URL, fresh: Bool) -> Go {
        switch u.scheme?.lowercased() ?? "" {
        case "https", "http": return !fresh && inside(u) ? .inside : .outside
        case "about": return fresh ? .none : .inside
        case "javascript", "data", "file", "blob", "": return .none
        default: return .outside                       // tel: sms: mailto: kakaotalk: …
        }
    }
}
