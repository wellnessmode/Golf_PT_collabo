package kr.nationalgym.pt

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile

/**
 * 웹 화면이 맡긴 자료의 사본(다리의 keep · kept). 안드로이드 기능을 쓰지 않아서 컴퓨터에서 시험한다(KeepTest).
 * 폰은 빈 공간이 모자라면 웹 저장소를 통째로 지울 수 있다. 그래도 이 파일은 남아, 웹 앱이 이것으로 다시 채운다.
 *
 *   이름           다 쓴 사본
 *   이름.번호.new   쓰고 있는 것. 디스크에 다 내린 뒤에 이름을 바꿔 앞의 사본과 한 번에 바꾼다. 도중에 꺼지면 앞의 사본이 그대로 남는다.
 *                  번호는 이 물건마다 다르다. 웹 화면이 새로 열렸는데 앞 화면이 보낸 토막이 늦게 와도 섞이지 않는다.
 */
class Keep(private val dir: File, private val room: () -> Long) {
    private val no = synchronized(LOCK) { ++made }

    class Part(val at: Long, val size: Long, val b: ByteArray)

    /** off 자리에 b 를 이어 쓴다. 지금까지 쓴 바이트 수를 돌려준다. end 면 앞의 사본과 바꾸고, 모두 0바이트면 사본을 지운다 */
    fun put(name: String, off: Long, b: ByteArray, end: Boolean): Long = synchronized(LOCK) {
        named(name)
        if (b.size > PART) throw Fail("err", "한 번에 넣을 수 있는 크기를 넘음")
        val f = File(dir, "$name.$no.new")
        if (off == 0L) dir.listFiles()?.forEach { if (it.name.startsWith("$name.")) it.delete() }        // 쓰다 만 것은 버리고 처음부터
        else if (off != f.length()) throw Fail("err", "자리가 맞지 않음: $off, 지금까지 ${f.length()}")
        val size = off + b.size
        if (size == 0L && end) {
            val old = File(dir, name)
            if (old.exists() && !old.delete()) throw Fail("err", "지우지 못함")
            return 0
        }
        val rest = dir.listFiles()?.sumOf { if (it.name == name || it.name.startsWith("$name.")) 0L else it.length() } ?: 0L
        try {
            if (size + rest > ALL) throw Fail("err", "사본이 너무 큼")
            if (room() - b.size < Engine.ROOM_MIN) throw Fail("disk", "저장 공간이 모자람")                   // 녹음할 자리는 남긴다
            if (!dir.isDirectory && !dir.mkdirs()) throw IOException("폴더를 만들지 못함")
            FileOutputStream(f, true).use { o -> o.write(b); if (end) o.fd.sync() }
            if (end && !f.renameTo(File(dir, name))) throw IOException("이름을 바꾸지 못함")
        } catch (e: IOException) {
            f.delete(); throw Fail(if (Store.full(e)) "disk" else "err", "쓰지 못함: ${e.message}")
        } catch (e: Fail) { f.delete(); throw e }
        size
    }

    /** 둔 사본의 off 부터 len 바이트. 둔 것이 없을 때만 gone 이다: 웹 앱은 gone 이면 새 폰으로 보고 빈 자료로 시작한다 */
    fun get(name: String, off: Long, len: Int): Part = synchronized(LOCK) {
        named(name)
        if (off < 0 || len < 0) throw Fail("err", "자리")
        if (dir.exists() && dir.list().let { it == null || name in it }) RandomAccessFile(File(dir, name), "r").use { r ->
            val size = r.length(); val b = ByteArray(minOf(len.toLong(), PART.toLong(), maxOf(0L, size - off)).toInt())
            r.seek(off); r.readFully(b)
            return Part(File(dir, name).lastModified(), size, b)
        }
        throw Fail("gone", "둔 사본이 없음")
    }

    private fun named(n: String) { if (!NAME.matches(n)) throw Fail("err", "이름") }

    companion object {
        const val PART = 1_048_576
        const val ALL = 1_024L * 1024 * 1024                 // 다 합쳐 1GB. 바쁜 트레이너의 1년 반 치가 200MB 쯤이다
        private val NAME = Regex("[a-z0-9-]{1,32}")
        private val LOCK = Any()
        private var made = 0
    }
}
