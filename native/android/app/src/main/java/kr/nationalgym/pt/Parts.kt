package kr.nationalgym.pt

import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * 웹 화면이 나누어 건네는 파일 하나를 디스크에 모은다(다리의 save). 백업 파일은 갈수록 커져서, 통째로 들면 메모리가 모자라 앱이 꺼진다.
 * 안드로이드 기능을 쓰지 않아서 컴퓨터에서 시험한다(PartsTest). 모으는 자리(dir)에는 쓰다 만 것만 있고, 다 모으면 share 에 진짜 이름으로 옮긴다.
 */
class Parts(private val dir: File, private val share: File, private val room: () -> Long) {
    private val f = File(dir, "${synchronized(LOCK) { ++made }}.part")                  // 번호는 이 물건마다 다르다. 앞 화면이 보낸 토막이 늦게 와도 섞이지 않는다

    init { sweep() }                                                                      // 앞에서 쓰다 만 것은 이어 쓸 길이 없다
    private fun sweep() { dir.listFiles()?.forEach { it.delete() } }

    /** off 자리에 b 를 이어 쓴다. off 가 0 이면 새 파일이다. 지금까지 모은 바이트 수를 돌려준다 */
    @Synchronized fun put(off: Long, b: ByteArray): Long {
        if (off == 0L) sweep()
        if (off != f.length()) throw Fail("err", "자리가 맞지 않음: $off, 지금까지 ${f.length()}")
        if (room() - b.size < Engine.ROOM_MIN) { f.delete(); throw Fail("disk", "저장 공간이 모자람") }     // 녹음할 자리는 남긴다
        try {
            dir.mkdirs(); FileOutputStream(f, true).use { it.write(b) }
        } catch (e: IOException) { f.delete(); throw Fail(if (Store.full(e)) "disk" else "err", "쓰지 못함: ${e.message}") }
        return f.length()
    }

    /** 다 모았다. 저장하거나 보낼 파일을 진짜 이름으로 돌려준다. 같은 이름의 앞의 것은 바뀐다 */
    @Synchronized fun done(name: String): File {
        val to = File(share, clean(name)); share.mkdirs()
        if (!f.renameTo(to)) { f.delete(); throw Fail("err", "파일을 만들지 못함") }
        return to
    }

    companion object {
        private val LOCK = Any()
        private var made = 0
        /** 어느 폰에서나 쓸 수 있는 파일 이름으로 */
        fun clean(n: String) = n.map { if (it < ' ' || it in "/\\:*?\"<>|") '_' else it }.joinToString("").trim('.', ' ').take(100).ifEmpty { "파일" }
    }
}
