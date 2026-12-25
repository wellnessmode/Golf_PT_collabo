import Foundation

/// 웹 화면이 나누어 넘기는 파일을 하나로 모은다(다리의 save). 백업은 수십 MB 가 될 수 있어 한 번에 넘기지 못한다.
/// 다 모으면 그 파일을 돌려주고, 앱이 저장하거나 보내는 창을 띄운다. 한 줄(큐)에서만 부른다.
public final class Parcel {
    public enum Fail: Error, Equatable { case bad, full, io }
    private let spare: Int, room: () -> Int, make: (String) throws -> URL
    private var file: URL?, size = 0, page = 0

    /// room 폰에 남은 공간(바이트) · spare 녹음할 자리로 남겨 두는 만큼 · make 이름을 받아 새 파일의 자리를 정한다(파일 하나에 폴더 하나)
    public init(spare: Int, room: @escaping () -> Int, make: @escaping (String) throws -> URL) { self.spare = spare; self.room = room; self.make = make }

    /// off 자리에 b 를 이어 쓴다. off 0 이면 새 파일이다. 돌려주는 값: 지금까지의 크기, 끝났으면 다 모은 파일
    /// page 는 문서의 번호다. 화면이 새로 떴는데 앞 화면이 보낸 토막이 늦게 와도 섞이지 않는다.
    public func add(_ name: String, off: Int, _ b: Data, end: Bool, page: Int = 0) throws -> (size: Int, file: URL?) {
        if off == 0 { drop(); self.page = page } else if off < 0 || page != self.page { throw Fail.bad }
        do {
            guard off == size, off == 0 || file != nil, !end || off + b.count > 0 else { throw Fail.bad }
            guard room() - b.count >= spare else { throw Fail.full }
            if off == 0 { file = try make(name) }
            let fd = open(file!.path, O_WRONLY | O_CREAT | O_APPEND, 0o600)
            if fd < 0 { throw Fail.io }
            defer { close(fd) }
            try b.withUnsafeBytes { raw in
                var done = 0
                while done < raw.count {
                    let k = write(fd, raw.baseAddress! + done, raw.count - done)
                    if k < 0, errno == EINTR { continue }
                    if k <= 0 { throw k == 0 || errno == ENOSPC || errno == EDQUOT ? Fail.full : Fail.io }
                    done += k
                }
            }
        } catch { drop(); throw error as? Fail ?? .io }
        size += b.count
        guard end else { return (size, nil) }
        defer { file = nil; size = 0 }
        return (size, file)
    }
    /// 모으다 만 것을 버린다
    private func drop() { if let f = file { try? FileManager.default.removeItem(at: f.deletingLastPathComponent()) }; file = nil; size = 0 }
}
