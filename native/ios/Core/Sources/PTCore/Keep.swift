import Foundation

/// 웹 화면이 맡긴 자료의 사본(다리의 keep · kept). 웹 저장소가 지워져도 이 파일은 남아, 웹 앱이 이것으로 다시 채운다.
///   이름            다 쓴 사본
///   이름.번호.new    쓰고 있는 것. 디스크에 다 내린 뒤에 이름을 바꿔 앞의 사본과 한 번에 바꾼다. 도중에 꺼지면 앞의 사본이 그대로 남는다.
///                   번호는 문서마다 다르다. 화면이 새로 떴는데 앞 화면이 보낸 토막이 늦게 와도 섞이지 않는다.
/// 한 줄(큐)에서만 부른다.
public final class Keep {
    /// gone 은 둔 것이 정말 없을 때만이다: 웹 앱은 gone 이면 새 폰으로 보고 빈 자료로 시작한다
    public enum Fail: Error, Equatable { case bad, gone, full, io(Int32) }
    public struct Part { public let at: Double, size: Int, data: Data }

    /// 한 번에 주고받는 크기와 다 합친 크기의 한도(바이트)
    public static let part = 1_048_576, all = 1024 * 1_048_576
    private let root: String, spare: Int, room: () -> Int

    /// room 폰에 남은 공간(바이트) · spare 녹음할 자리로 남겨 두는 만큼
    public init(root: URL, spare: Int, room: @escaping () -> Int) { self.root = root.path; self.spare = spare; self.room = room }

    private static func valid(_ n: String) -> Bool {
        (1...32).contains(n.utf8.count) && n.utf8.allSatisfy { ($0 >= 48 && $0 <= 57) || ($0 >= 97 && $0 <= 122) || $0 == 45 }
    }

    /// off 자리에 b 를 이어 쓰고 지금까지 쓴 바이트 수를 돌려준다. end 면 앞의 사본과 바꾸고, 모두 0바이트면 사본을 지운다.
    public func put(_ name: String, off: Int, _ b: Data, end: Bool, page: Int = 0) throws -> Int {
        guard Keep.valid(name), b.count <= Keep.part, off >= 0 else { throw Fail.bad }
        let path = root + "/" + name, temp = path + ".\(page).new"
        var st = stat(), rest = 0
        for f in (try? FileManager.default.contentsOfDirectory(atPath: root)) ?? [] where f != name {
            if f.hasPrefix(name + ".") { if off == 0 { unlink(root + "/" + f) } }          // 쓰다 만 것은 버리고 처음부터
            else if lstat(root + "/" + f, &st) == 0 { rest += Int(st.st_size) }
        }
        if off > 0, stat(temp, &st) != 0 || Int(st.st_size) != off { throw Fail.bad }
        let size = off + b.count
        if size == 0, end {
            if unlink(path) != 0, errno != ENOENT { throw Fail.io(errno) }
            return 0
        }
        do {
            guard size + rest <= Keep.all else { throw Fail.bad }
            guard room() - b.count >= spare else { throw Fail.full }
            if off == 0 { try? FileManager.default.createDirectory(atPath: root, withIntermediateDirectories: true) }
            let fd = open(temp, O_WRONLY | O_CREAT | O_APPEND, 0o600)
            if fd < 0 { throw Fail.io(errno) }
            defer { close(fd) }
            try b.withUnsafeBytes { raw in
                var done = 0
                while done < raw.count {
                    let k = write(fd, raw.baseAddress! + done, raw.count - done)
                    if k < 0 { if errno == EINTR { continue }; throw Fail.io(errno) }
                    if k == 0 { throw Fail.full }
                    done += k
                }
            }
            if end {
                #if canImport(Darwin)
                if fcntl(fd, F_FULLFSYNC) != 0, fsync(fd) != 0 { throw Fail.io(errno) }     // 전원이 나가도 남게
                #else
                if fsync(fd) != 0 { throw Fail.io(errno) }
                #endif
                if rename(temp, path) != 0 { throw Fail.io(errno) }
            }
        } catch {
            unlink(temp)
            if case Fail.io(let e) = error, e == ENOSPC || e == EDQUOT { throw Fail.full }
            throw error
        }
        return size
    }

    /// 둔 사본의 off 부터 len 바이트(끝을 넘으면 있는 만큼)
    public func get(_ name: String, off: Int, len: Int) throws -> Part {
        guard Keep.valid(name), off >= 0, len >= 0 else { throw Fail.bad }
        let fd = open(root + "/" + name, O_RDONLY)
        if fd < 0 { throw errno == ENOENT ? Fail.gone : Fail.io(errno) }
        defer { close(fd) }
        var st = stat()
        if fstat(fd, &st) != 0 { throw Fail.io(errno) }
        let size = Int(st.st_size), n = max(0, min(len, Keep.part, size - off))
        var out = Data(count: n), done = 0
        try out.withUnsafeMutableBytes { raw in
            while done < n {
                let k = pread(fd, raw.baseAddress! + done, n - done, off_t(off + done))
                if k < 0 { if errno == EINTR { continue }; throw Fail.io(errno) }
                if k == 0 { throw Fail.io(EIO) }
                done += k
            }
        }
        return Part(at: RecStore.mtime(st), size: size, data: out)
    }
}
