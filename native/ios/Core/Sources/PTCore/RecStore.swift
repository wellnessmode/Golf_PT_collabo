import Foundation

/// 몇 번째 샘플이 몇 시에 들어왔는지. k: start 켬 · back 끊겼다 이어짐 · sync 맞춤
public struct Mark: Equatable {
    public var o: Int
    public var t: Double
    public var k: String
    public init(o: Int, t: Double, k: String) { self.o = o; self.t = t; self.k = k }
    public var json: [String: Any] { ["o": o, "t": Int64(t.rounded()), "k": k] }
}

/// 폰에 있는 녹음 하나
public struct RecInfo {
    public var rid: String
    public var total = 0        // 지금까지 저장한 샘플 수
    public var kept = 0         // 아직 폰에 있는 첫 샘플의 자리
    public var marks = [Mark]()
    public var t0 = 0.0, t1 = 0.0
    /// o 번째 샘플이 들어온 때(ms)
    public func time(of o: Int) -> Double {
        var m: Mark?
        for x in marks { if x.o <= o || m == nil { m = x } else { break } }
        guard let b = m else { return 0 }
        return b.t + Sound.ms(samples: o - b.o)
    }
}

/// 녹음을 디스크에 두는 곳. 녹음 하나 = 폴더 하나(이름은 rid).
///   000000000000.pcm  소리 조각. 이름은 첫 샘플의 자리, 내용은 소리 그대로. 1분마다 새 파일
///   log               한 줄에 하나씩 덧붙이는 기록(JSON): {"o":..,"t":..,"k":".."} 시각 표시 · {"f":..} 여기까지 지워도 됨
/// 길이는 어디에도 따로 적지 않고 파일 크기에서 알아낸다. 그래서 언제 꺼져도 적힌 것까지는 그대로 남고, 반만 적힌 끝(홀수 바이트, 덜 적힌 줄)은 버린다.
public final class RecStore {
    public enum Fail: Error, Equatable { case gone, bad, io(Int32) }

    struct Piece: Equatable { var o: Int; var n: Int }
    final class Rec {
        let rid: String, dir: String
        var pieces = [Piece](), kept = 0, marks = [Mark](), touched = 0.0
        var fd: Int32 = -1, jfd: Int32 = -1, blind = false      // blind = log 가 있는데 읽지 못했다
        init(rid: String, dir: String) { self.rid = rid; self.dir = dir }
        var total: Int { max(kept, pieces.last.map { $0.o + $0.n } ?? 0) }
        var writing: Bool { fd >= 0 }
    }

    public let root: String
    let piece: Int                    // 한 파일의 샘플 수
    private let lock = NSRecursiveLock()
    private var recs = [String: Rec]()
    /// 디스크까지 밀어 넣는 일(fsync)은 폰이 바쁘면 몇 초씩 걸린다. 앱은 이것을 다른 줄에서 하게 바꿔 소리를 받아 적는 일이 기다리지 않게 한다.
    public var later: (@escaping () -> Void) -> Void = { $0() }

    /// piece 는 시험에서만 바꾼다
    public init(root: URL, piece: Int = Sound.rate * 60) throws {
        self.root = root.path; self.piece = piece
        do { try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true) } catch { throw Fail.io(errno) }
        for name in (try? FileManager.default.contentsOfDirectory(atPath: self.root)) ?? [] where RecStore.valid(name) {
            var isDir: ObjCBool = false
            guard FileManager.default.fileExists(atPath: self.root + "/" + name, isDirectory: &isDir), isDir.boolValue else { continue }
            let r = load(name)
            // 켜자마자 꺼져 소리가 하나도 없는 폴더는 치운다
            if r.total == 0 { try? FileManager.default.removeItem(atPath: r.dir) } else { recs[name] = r }
        }
    }

    public static func valid(_ rid: String) -> Bool {
        let u = rid.utf8
        guard (1...64).contains(u.count) else { return false }
        return u.allSatisfy { ($0 >= 48 && $0 <= 57) || ($0 >= 65 && $0 <= 90) || ($0 >= 97 && $0 <= 122) || $0 == 95 || $0 == 45 }
    }

    // ---- 읽어 들이기 ----

    static func name(_ o: Int) -> String { let s = String(o); return String(repeating: "0", count: max(0, 12 - s.count)) + s + ".pcm" }

    private func load(_ rid: String) -> Rec {
        let r = Rec(rid: rid, dir: root + "/" + rid)
        for f in (try? FileManager.default.contentsOfDirectory(atPath: r.dir)) ?? [] {
            guard f.hasSuffix(".pcm"), let o = Int(f.dropLast(4)), o >= 0 else { continue }
            var st = stat()
            guard stat(r.dir + "/" + f, &st) == 0 else { continue }
            r.touched = max(r.touched, RecStore.mtime(st))
            r.pieces.append(Piece(o: o, n: Int(st.st_size) / 2))
        }
        r.pieces.sort { $0.o < $1.o }
        if let d = FileManager.default.contents(atPath: r.dir + "/log") {
            for line in d.split(separator: 10) {
                guard let j = (try? JSONSerialization.jsonObject(with: Data(line))) as? [String: Any] else { continue }
                if let f = (j["f"] as? NSNumber)?.intValue { r.kept = max(r.kept, f) }
                else if let o = (j["o"] as? NSNumber)?.intValue, let t = (j["t"] as? NSNumber)?.doubleValue, let k = j["k"] as? String {
                    RecStore.put(&r.marks, Mark(o: o, t: t, k: k))
                }
            }
        } else { var x = stat(); r.blind = stat(r.dir + "/log", &x) == 0 && x.st_size > 0 }
        // 지우다가 꺼졌으면 마저 지운다
        r.pieces.removeAll { p in
            guard p.o + p.n <= r.kept else { return false }
            unlink(r.dir + "/" + RecStore.name(p.o)); return true
        }
        // 시각 표시가 하나도 없으면(첫 줄을 쓰다 꺼짐) 파일이 마지막으로 바뀐 때에서 거꾸로 센다
        if r.marks.isEmpty, let p = r.pieces.first, r.total > p.o {
            r.marks = [Mark(o: p.o, t: r.touched - Sound.ms(samples: r.total - p.o), k: "start")]
        }
        return r
    }

    static func mtime(_ st: stat) -> Double {
        #if canImport(Darwin)
        return Double(st.st_mtimespec.tv_sec) * 1000 + Double(st.st_mtimespec.tv_nsec) / 1e6
        #else
        return Double(st.st_mtim.tv_sec) * 1000 + Double(st.st_mtim.tv_nsec) / 1e6
        #endif
    }

    /// 같은 자리에 표시가 또 오면(켜자마자 끊김) 시각은 나중 것이 맞고, 종류는 앞선 것(켬 > 이어짐 > 맞춤)을 남긴다.
    private static func put(_ list: inout [Mark], _ m: Mark) {
        let rank = ["start": 2, "back": 1]
        var m = m
        while let l = list.last, l.o >= m.o {
            if l.o == m.o, (rank[l.k] ?? 0) > (rank[m.k] ?? 0) { m.k = l.k }
            list.removeLast()
        }
        list.append(m)
    }

    // ---- 알아보기 ----

    /// 폰을 켠 뒤 처음 잠금을 풀기 전에는 log 를 읽을 수 없다. 그때 읽어 들인 것은 시각이 틀리므로 물을 때마다 다시 읽어 본다.
    private func reread() { for (k, r) in recs where r.blind && !r.writing && r.jfd < 0 { recs[k] = load(k) } }
    public func info(_ rid: String) -> RecInfo? {
        lock.lock(); defer { lock.unlock() }; reread()
        guard let r = recs[rid] else { return nil }
        return info(r)
    }
    public func list() -> [RecInfo] {
        lock.lock(); defer { lock.unlock() }; reread()
        return recs.values.map { info($0) }.sorted { ($0.t0, $0.rid) < ($1.t0, $1.rid) }
    }
    private func info(_ r: Rec) -> RecInfo {
        var i = RecInfo(rid: r.rid, total: r.total, kept: r.kept, marks: r.marks)
        i.t0 = r.marks.first?.t ?? r.touched
        i.t1 = r.marks.isEmpty ? r.touched : max(i.t0, i.time(of: r.total))
        return i
    }

    /// 지금 있는 자리만 돌려준다. 이미 지운 자리(또는 모르는 녹음)는 gone. 뒤가 모자라면 있는 만큼.
    public func read(_ rid: String, off: Int, len: Int) throws -> Data {
        lock.lock()
        guard let r = recs[rid] else { lock.unlock(); throw Fail.gone }
        guard off >= 0, len >= 0 else { lock.unlock(); throw Fail.bad }
        if off < r.kept { lock.unlock(); throw Fail.gone }
        let end = min(r.total, off + len), list = r.pieces, dir = r.dir
        lock.unlock()
        guard end > off else { return Data() }
        // 파일이 상해 빈 곳이 있으면 0 으로 둔다(자리가 밀리지 않게)
        var out = Data(count: (end - off) * 2)
        try out.withUnsafeMutableBytes { (raw: UnsafeMutableRawBufferPointer) in
            for p in list where p.o < end && p.o + p.n > off {
                let a = max(off, p.o), b = min(end, p.o + p.n)
                let fd = open(dir + "/" + RecStore.name(p.o), O_RDONLY)
                if fd < 0 { throw errno == ENOENT ? Fail.gone : Fail.io(errno) }
                defer { close(fd) }
                var done = 0; let want = (b - a) * 2
                while done < want {
                    let k = pread(fd, raw.baseAddress! + (a - off) * 2 + done, want - done, off_t((a - p.o) * 2 + done))
                    if k < 0 { if errno == EINTR { continue }; throw Fail.io(errno) }
                    if k == 0 { break }
                    done += k
                }
            }
        }
        return out
    }

    // ---- 지우기 ----

    /// 이 자리 앞은 지워도 된다. 다 지나간 파일만 실제로 지운다(쓰는 중인 파일은 남긴다).
    @discardableResult
    public func free(_ rid: String, off: Int) throws -> Int {
        lock.lock(); defer { lock.unlock() }
        guard let r = recs[rid] else { throw Fail.gone }
        let to = min(max(off, r.kept), r.total)
        if to > r.kept { try note(r, ["f": to]); r.kept = to }
        let last = r.writing ? r.pieces.last : nil
        r.pieces.removeAll { p in
            guard p.o + p.n <= r.kept, p != last else { return false }
            unlink(r.dir + "/" + RecStore.name(p.o)); return true
        }
        return r.kept
    }

    public func drop(_ rid: String) {
        lock.lock(); defer { lock.unlock() }
        guard let r = recs.removeValue(forKey: rid) else { return }
        shut(r)
        try? FileManager.default.removeItem(atPath: r.dir)
    }

    /// 마지막 소리가 before(ms)보다 오래된 녹음을 지운다. 지운 수를 돌려준다.
    @discardableResult
    public func purge(before: Double, except: String? = nil) -> Int {
        let old = list().filter { $0.rid != except && $0.t1 < before }
        old.forEach { drop($0.rid) }
        return old.count
    }

    // ---- 쓰기(한 곳에서만 부른다) ----

    /// 새로 만들거나 뒤에 이어 붙일 준비를 한다. 지금까지의 길이를 돌려준다.
    @discardableResult
    public func begin(_ rid: String) throws -> Int {
        guard RecStore.valid(rid) else { throw Fail.bad }
        lock.lock(); defer { lock.unlock() }
        reread()
        let r: Rec
        if let have = recs[rid] { r = have } else {
            let dir = root + "/" + rid
            do { try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true) } catch { throw Fail.io(errno) }
            r = load(rid); recs[rid] = r
        }
        if r.jfd < 0 {
            let path = r.dir + "/log"
            r.jfd = open(path, O_RDWR | O_CREAT | O_APPEND, 0o600)
            if r.jfd < 0 { throw Fail.io(errno) }
            // 줄을 쓰다 꺼졌으면 줄을 닫아 다음 줄이 상하지 않게 한다
            var st = stat(), c: UInt8 = 0
            if fstat(r.jfd, &st) == 0, st.st_size > 0, pread(r.jfd, &c, 1, st.st_size - 1) == 1, c != 10 { try put(r.jfd, [10]) }
        }
        return r.total
    }

    /// 다음 샘플(자리 = 지금 길이)이 들어온 때를 적는다
    public func mark(_ rid: String, t: Double, k: String) throws {
        lock.lock(); defer { lock.unlock() }
        guard let r = recs[rid], r.jfd >= 0 else { throw Fail.gone }
        let m = Mark(o: r.total, t: t.rounded(), k: k)
        try note(r, m.json)
        RecStore.put(&r.marks, m)
    }

    public func append(_ rid: String, _ s: UnsafeBufferPointer<Int16>) throws {
        guard s.count > 0, let base = s.baseAddress else { return }
        lock.lock(); defer { lock.unlock() }
        guard let r = recs[rid], r.jfd >= 0 else { throw Fail.gone }
        var i = 0
        while i < s.count {
            if r.fd < 0 || (r.pieces.last?.n ?? 0) >= piece { try turn(r) }
            let k = min(piece - r.pieces[r.pieces.count - 1].n, s.count - i)
            do { try put(r.fd, UnsafeRawBufferPointer(start: base + i, count: k * 2)) } catch {
                // 다 쓰지 못한 조각은 되돌린다(자리가 이미 센 것과 어긋나지 않게)
                let p = r.pieces[r.pieces.count - 1]
                if ftruncate(r.fd, off_t(p.n * 2)) == 0 { lseek(r.fd, off_t(p.n * 2), SEEK_SET) }
                throw error
            }
            r.pieces[r.pieces.count - 1].n += k
            i += k
        }
    }

    /// 새 조각 파일
    private func turn(_ r: Rec) throws {
        if r.fd >= 0 { let old = r.fd; r.fd = -1; later { fsync(old); close(old) } }
        let o = r.total
        let fd = open(r.dir + "/" + RecStore.name(o), O_WRONLY | O_CREAT | O_TRUNC, 0o600)
        if fd < 0 { throw Fail.io(errno) }
        r.fd = fd
        r.pieces.removeAll { $0.o == o }          // 비어 있던 같은 이름
        r.pieces.append(Piece(o: o, n: 0))
    }

    /// 전원이 갑자기 나가도 남게 디스크까지 밀어 넣는다(앱만 꺼지는 것에는 필요 없다)
    public func sync(_ rid: String) {
        lock.lock(); let a = recs[rid]?.fd ?? -1, b = recs[rid]?.jfd ?? -1; lock.unlock()
        if a >= 0 { fsync(a) }
        if b >= 0 { fsync(b) }
    }

    public func finish(_ rid: String) {
        lock.lock(); defer { lock.unlock() }
        guard let r = recs[rid] else { return }
        shut(r)
        if r.total == 0 { drop(rid); return }
        _ = try? free(rid, off: r.kept)           // 쓰는 중이라 남겨 두었던 파일
    }
    private func shut(_ r: Rec) {
        for old in [r.fd, r.jfd] where old >= 0 { later { fsync(old); close(old) } }
        r.fd = -1; r.jfd = -1
    }

    private func note(_ r: Rec, _ j: [String: Any]) throws {
        var d = try JSONSerialization.data(withJSONObject: j, options: [.sortedKeys]); d.append(10)
        if r.jfd >= 0 {
            let was = lseek(r.jfd, 0, SEEK_END)
            do { try put(r.jfd, [UInt8](d)) } catch { if was >= 0 { ftruncate(r.jfd, was) }; throw error }      // 반만 적힌 줄이 다음 줄을 상하게 하지 않도록
            return
        }
        let fd = open(r.dir + "/log", O_WRONLY | O_CREAT | O_APPEND, 0o600)
        if fd < 0 { throw Fail.io(errno) }
        defer { close(fd) }
        try put(fd, [10] + [UInt8](d))            // 앞줄이 덜 적혔을 수 있으므로 새 줄에서 시작한다(빈 줄은 읽을 때 건너뛴다)
    }
    private func put(_ fd: Int32, _ b: [UInt8]) throws { try b.withUnsafeBytes { try put(fd, $0) } }
    private func put(_ fd: Int32, _ b: UnsafeRawBufferPointer) throws {
        var done = 0
        while done < b.count {
            let k = write(fd, b.baseAddress! + done, b.count - done)
            if k < 0 { if errno == EINTR { continue }; throw Fail.io(errno) }
            if k == 0 { throw Fail.io(ENOSPC) }
            done += k
        }
    }
}
