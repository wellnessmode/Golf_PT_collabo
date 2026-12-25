package kr.nationalgym.pt

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile

/** o번째 샘플이 t(ms, 1970년 기준)에 들어왔다. k: start 켬 · back 끊겼다 이어짐 · sync 시각 맞춤 */
class Mark(val o: Long, val t: Long, val k: String)

/** 녹음 하나의 요약(다리의 list 한 줄) */
class RecInfo(
    val rid: String, val total: Long, val kept: Long, val marks: List<Mark>, val on: Boolean,
    val t0: Long, val t1: Long, val end: String?, val startAt: Long, val endAt: Long, val until: Long
)

/** 다리에 돌려줄 오류. code 는 native/README.md 의 짧은 이름 */
class Fail(val code: String, msg: String) : Exception(msg)
class GoneException : Exception("이미 지운 자리")
class NoSuchRec : Exception("없는 녹음")

/**
 * 녹음 보관함. 안드로이드 기능을 쓰지 않아서 컴퓨터에서 그대로 시험한다(StoreTest).
 *
 * 녹음 하나 = 폴더 하나(root/rid/)
 *   000000000000.pcm …  소리 조각. 이름이 첫 샘플의 자리다. 16비트 리틀엔디언, 16,000Hz, 한 채널
 *   log                 짧은 기록(뒤에 덧붙이기만 한다). 한 줄이 ' .' 로 끝나야 온전한 줄이다
 *
 * 앱이나 폰이 어느 순간에 꺼져도 되도록 이렇게 한다.
 *   - 소리는 덧붙이기만 한다. 전체 길이는 따로 적지 않고 마지막 조각의 크기로 안다(홀수 바이트가 남으면 버린다).
 *   - 기록도 덧붙이기만 한다. 쓰다 만 줄은 읽을 때 건너뛴다.
 *   - 지울 때는 폴더 이름부터 바꾼다. 반쯤 지워진 녹음이 온전한 녹음처럼 보이지 않게.
 */
class Store(private val root: File, private val pieceLen: Long = 960_000L) {

    private class Rec(val rid: String, val dir: File) {
        val pieces = ArrayList<Long>()          // 남아 있는 조각의 첫 자리(오름차순)
        val marks = ArrayList<Mark>()
        var total = 0L
        var startAt = 0L
        var endAt = 0L
        var until = 0L
        var end: String? = null                 // 끈 까닭. null 이면 켜져 있던 채로 앱이 꺼졌다
        var endT = 0L
        val log get() = File(dir, "log")
        fun file(o: Long) = File(dir, String.format(java.util.Locale.ROOT, "%012d.pcm", o))
    }

    private val recs = LinkedHashMap<String, Rec>()
    private var cur: Rec? = null                // 지금 쓰고 있는 녹음
    private var out: FileOutputStream? = null
    private var outAt = 0L                      // 지금 조각의 첫 자리
    private var bytes = ByteArray(0)

    init {
        root.mkdirs()
        for (d in (root.listFiles() ?: emptyArray()).sortedBy { it.name }) {
            if (!d.isDirectory || !RID.matches(d.name)) { d.deleteRecursively(); continue }   // 지우다 만 것
            recs[d.name] = load(d)
        }
    }

    private fun load(d: File): Rec {
        val r = Rec(d.name, d)
        var floor = 0L
        for (line in readLog(r.log)) {
            val p = line.split(' ')
            if (p.size < 2 || p.last() != ".") continue
            when (p[0]) {
                "p" -> if (p.size == 5) {
                    val a = p[1].toLongOrNull(); val b = p[2].toLongOrNull(); val c = p[3].toLongOrNull()
                    if (a != null && b != null && c != null) { r.startAt = a; r.endAt = b; r.until = c }
                }
                "m" -> if (p.size == 5) {
                    val o = p[1].toLongOrNull(); val t = p[2].toLongOrNull()
                    if (o != null && t != null) { put(r, Mark(o, t, p[3])); if (p[3] == "start") r.end = null }
                }
                "e" -> if (p.size == 4) { val t = p[1].toLongOrNull(); if (t != null) { r.end = p[2]; r.endT = t } }
                "f" -> if (p.size == 3) p[1].toLongOrNull()?.let { if (it > floor) floor = it }
            }
        }
        for (f in d.listFiles() ?: emptyArray()) {
            val m = PIECE.matchEntire(f.name) ?: continue
            if (f.length() < 2) { f.delete(); continue }     // 만들자마자 꺼진 빈 조각
            r.pieces.add(m.groupValues[1].toLong())
        }
        r.pieces.sort()
        val last = r.pieces.lastOrNull()
        r.total = maxOf(floor, if (last == null) 0L else last + r.file(last).length() / 2)
        // 기록 파일이 통째로 없어졌어도 소리는 버리지 않는다. 파일을 마지막으로 쓴 때로 시각을 어림한다.
        if (r.marks.isEmpty() && last != null) {
            val first = r.pieces[0]
            r.marks.add(Mark(first, r.file(last).lastModified() - (r.total - first) / PER_MS, "start"))
        }
        return r
    }

    private fun readLog(f: File): List<String> =
        try { if (f.exists()) f.readText(Charsets.UTF_8).split('\n') else emptyList() } catch (e: IOException) { emptyList() }

    /** 같은 자리에 표시가 둘이면 나중 것만 남긴다(소리가 한 샘플도 들어오기 전에 다시 켠 경우) */
    private fun put(r: Rec, m: Mark) {
        while (r.marks.isNotEmpty() && r.marks.last().o >= m.o) r.marks.removeAt(r.marks.size - 1)
        r.marks.add(m)
    }

    private fun note(r: Rec, line: String) {
        RandomAccessFile(r.log, "rw").use { f ->
            val n = f.length()
            var fix = false
            if (n > 0) { f.seek(n - 1); fix = f.read() != '\n'.code }
            f.seek(n)
            f.write(((if (fix) "\n" else "") + line + " .\n").toByteArray(Charsets.UTF_8))
            f.fd.sync()
        }
    }

    /** 녹음을 새로 만들거나, 있으면 뒤에 이어 붙일 준비를 한다 */
    @Synchronized fun open(rid: String, startAt: Long, endAt: Long, until: Long) {
        require(RID.matches(rid)) { "rid" }
        close()
        val r = recs[rid] ?: Rec(rid, File(root, rid)).also { n ->
            if (!n.dir.isDirectory && !n.dir.mkdirs()) throw IOException("폴더를 만들지 못함")
            recs[rid] = n
        }
        cur = r
        plan(startAt, endAt, until)
    }

    @Synchronized fun plan(startAt: Long, endAt: Long, until: Long) {
        val r = cur ?: return
        if (r.startAt == startAt && r.endAt == endAt && r.until == until && r.log.exists()) return
        r.startAt = startAt; r.endAt = endAt; r.until = until
        note(r, "p $startAt $endAt $until")
    }

    /** 다음에 쓸 샘플이 t 에 들어왔다고 적는다. 소리보다 먼저 적어야 한다(꺼져도 시각을 모르는 소리가 남지 않게) */
    @Synchronized fun mark(t: Long, k: String) {
        val r = cur ?: return
        note(r, "m ${r.total} $t $k")
        put(r, Mark(r.total, t, k))
        if (k == "start") { r.end = null; r.endT = 0L }
    }

    @Synchronized fun append(buf: ShortArray, from: Int, n: Int) {
        val r = cur ?: throw IOException("열려 있지 않음")
        var i = from; val stop = from + n
        while (i < stop) {
            var o = out
            if (o == null || r.total - outAt >= pieceLen) {
                sync(); shut()
                outAt = r.total
                o = FileOutputStream(r.file(outAt))
                out = o
                r.pieces.add(outAt)
            }
            val m = minOf((stop - i).toLong(), pieceLen - (r.total - outAt)).toInt()
            if (bytes.size < m * 2) bytes = ByteArray(m * 2)
            for (j in 0 until m) { val s = buf[i + j].toInt(); bytes[j * 2] = s.toByte(); bytes[j * 2 + 1] = (s shr 8).toByte() }
            try {
                o.write(bytes, 0, m * 2)
            } catch (e: IOException) {
                // 저장 공간이 모자라 일부만 써졌을 수 있다. 써진 만큼만 남기고 자리를 다시 맞춘다.
                shut()
                val f = r.file(outAt); val len = f.length() / 2 * 2
                try { RandomAccessFile(f, "rw").use { it.setLength(len) } } catch (e2: IOException) { }
                if (len == 0L) { f.delete(); r.pieces.remove(outAt) }
                r.total = maxOf(r.total, outAt + len / 2)
                throw e
            }
            r.total += m; i += m
        }
    }

    /** 디스크에 확실히 내려쓴다(1초마다 부른다). 앱만 꺼지면 이것이 없어도 남지만, 폰이 꺼지면 이것까지만 남는다 */
    @Synchronized fun sync() { out?.fd?.sync() }

    private fun shut() { val o = out; out = null; try { o?.close() } catch (e: IOException) { } }

    /** 쓰던 조각을 닫는다. 녹음은 켜진 채로 둔다 */
    @Synchronized fun close() { try { sync() } catch (e: IOException) { }; shut(); cur = null }

    /** 녹음을 끈 까닭을 적고 닫는다 */
    @Synchronized fun end(t: Long, why: String) {
        val r = cur ?: return
        close()
        r.end = why; r.endT = t
        note(r, "e $t $why")
    }

    /** 켜져 있던 채로 앱이 꺼진 녹음에 끝난 까닭을 적는다 */
    @Synchronized fun endLost(rid: String, why: String) {
        val r = recs[rid] ?: return
        if (r === cur || r.end != null) return
        r.end = why; r.endT = t1(r)
        note(r, "e ${r.endT} $why")
    }

    private fun kept(r: Rec) = r.pieces.firstOrNull() ?: r.total
    private fun t1(r: Rec): Long { val m = r.marks.lastOrNull() ?: return 0L; return m.t + (r.total - m.o) / PER_MS }

    private fun info(r: Rec) = RecInfo(
        r.rid, r.total, kept(r), ArrayList(r.marks), r === cur, r.marks.firstOrNull()?.t ?: 0L, t1(r), r.end, r.startAt, r.endAt, r.until
    )

    @Synchronized fun get(rid: String): RecInfo? = recs[rid]?.let { info(it) }
    @Synchronized fun total(): Long = cur?.total ?: 0L
    @Synchronized fun list(): List<RecInfo> = recs.values.map { info(it) }.sortedBy { it.t0 }

    /** 켜져 있던 채로 앱이 꺼진 녹음(가장 나중 것) */
    @Synchronized fun lost(): RecInfo? = recs.values.filter { it !== cur && it.end == null && it.marks.isNotEmpty() }.maxByOrNull { t1(it) }?.let { info(it) }

    /** off 부터 len 샘플(끝을 넘으면 있는 만큼). 이미 지운 자리면 GoneException */
    fun read(rid: String, off: Long, len: Int): ByteArray = read(root, rid, off, len)

    /** off 앞은 지워도 된다. 통째로 끝난 조각만 지우므로 돌려주는 kept 가 off 보다 작을 수 있다 */
    @Synchronized fun free(rid: String, off: Long): Long {
        val r = recs[rid] ?: throw NoSuchRec()
        while (r.pieces.isNotEmpty()) {
            val a = r.pieces[0]
            if (r === cur && out != null && a == outAt) break                      // 지금 쓰고 있는 조각
            val b = if (r.pieces.size > 1) r.pieces[1] else r.total
            if (b > off) break
            if (r.pieces.size == 1) note(r, "f ${r.total}")                        // 조각이 하나도 남지 않아도 전체 길이는 안다
            r.file(a).delete()
            r.pieces.removeAt(0)
        }
        return kept(r)
    }

    @Synchronized fun drop(rid: String): Boolean {
        val r = recs[rid] ?: return false
        if (r === cur) return false
        recs.remove(rid)
        var i = 0
        var bin = File(root, "$rid.del")
        while (bin.exists()) bin = File(root, "$rid.${++i}.del")
        if (r.dir.renameTo(bin)) bin.deleteRecursively() else r.dir.deleteRecursively()
        return true
    }

    /** 마지막 소리에서 keepMs 가 지난 녹음을 지운다. 지운 rid 를 돌려준다 */
    @Synchronized fun purge(now: Long, keepMs: Long = KEEP_MS): List<String> {
        val old = recs.values.filter { it !== cur && now - lastAt(it) > keepMs }.map { it.rid }
        old.forEach { drop(it) }
        return old
    }
    private fun lastAt(r: Rec) = if (r.marks.isEmpty()) r.dir.lastModified() else maxOf(t1(r), r.endT)

    /** 다음에 purge 를 부를 때(가장 오래된 녹음을 지울 때). 지울 녹음이 없으면 null */
    @Synchronized fun due(keepMs: Long = KEEP_MS): Long? = recs.values.filter { it !== cur }.minOfOrNull { lastAt(it) + keepMs + 1 }

    companion object {
        /**
         * 파일만 보고 읽는다. 녹음기는 다른 프로세스(:rec)에서 쓰고 있어도, 이미 쓴 소리는 파일 크기로 알 수 있어 물어볼 필요가 없다.
         */
        fun read(root: File, rid: String, off: Long, len: Int): ByteArray {
            if (!RID.matches(rid)) throw NoSuchRec()
            val dir = File(root, rid)
            val names = dir.list() ?: throw NoSuchRec()
            val at0 = names.mapNotNull { PIECE.matchEntire(it)?.groupValues?.get(1)?.toLong() }.sorted()
            if (at0.isEmpty()) {
                var floor = 0L
                try { File(dir, "log").forEachLine { l -> val p = l.split(' '); if (p.size == 3 && p[0] == "f" && p[2] == ".") p[1].toLongOrNull()?.let { if (it > floor) floor = it } } } catch (e: IOException) { }
                if (off < floor) throw GoneException()
                return ByteArray(0)
            }
            if (off < at0[0]) throw GoneException()
            val files = at0.map { File(dir, String.format(java.util.Locale.ROOT, "%012d.pcm", it)) }
            val total = at0.last() + files.last().length() / 2
            val n = minOf(len.toLong(), total - off).coerceAtLeast(0L).toInt()
            val b = ByteArray(n * 2)
            var done = 0
            while (done < n) {
                val at = off + done
                val k = at0.indexOfLast { it <= at }
                val end = if (k + 1 < at0.size) at0[k + 1] else total
                val m = minOf((n - done).toLong(), end - at).toInt()
                try {
                    RandomAccessFile(files[k], "r").use { f ->
                        f.seek((at - at0[k]) * 2)
                        var x = 0
                        while (x < m * 2) { val y = f.read(b, done * 2 + x, m * 2 - x); if (y <= 0) break; x += y }   // 모자라면 빈 소리로 남는다
                    }
                } catch (e: java.io.FileNotFoundException) { throw GoneException() }                                    // 읽는 사이에 free 가 지웠다
                done += m
            }
            return b
        }

        /** 쓰지 못한 까닭이 저장 공간인가(ENOSPC, 앱마다 정해 둔 몫을 넘은 것은 EDQUOT) */
        fun full(e: IOException) = generateSequence<Throwable>(e) { it.cause }.take(5).any { NOROOM.containsMatchIn(it.message ?: "") }
        private val NOROOM = Regex("ENOSPC|EDQUOT|No space left|quota", RegexOption.IGNORE_CASE)

        val RID = Regex("[A-Za-z0-9_-]{1,64}")
        private val PIECE = Regex("(\\d{12,15})\\.pcm")
        const val RATE = 16_000
        const val PER_MS = 16L
        const val KEEP_MS = 3L * 24 * 3600 * 1000
    }
}
