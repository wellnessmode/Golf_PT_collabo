package kr.nationalgym.pt

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class PartsTest {
    @get:Rule val tmp = TemporaryFolder()
    private lateinit var dir: File; private lateinit var share: File
    private var room = 1_000_000_000L
    @Before fun begin() { dir = File(tmp.root, "save"); share = File(tmp.root, "share") }
    private fun parts() = Parts(dir, share) { room }
    private fun bytes(n: Int, seed: Int = 1) = ByteArray(n) { (it * 31 + seed).toByte() }
    private fun fails(code: String, f: () -> Unit) { try { f() } catch (e: Fail) { assertEquals(code, e.code); return }; fail("$code 이어야 한다") }
    private fun left() = dir.listFiles()?.size ?: 0

    @Test fun `나누어 온 것을 차례로 이어 진짜 이름으로 내놓는다`() {
        val p = parts(); val all = bytes(2_000_003); var off = 0
        while (off < all.size) { val n = minOf(786_432, all.size - off); assertEquals((off + n).toLong(), p.put(off.toLong(), all.copyOfRange(off, off + n))); off += n }
        val f = p.done("PT 백업.json"); assertEquals("PT 백업.json", f.name); assertEquals(share, f.parentFile); assertArrayEquals(all, f.readBytes()); assertEquals(0, left())
    }

    @Test fun `자리가 맞지 않으면 err, 앞서 모은 것은 그대로`() {
        val p = parts(); fails("err") { p.put(5, bytes(3)) }; p.put(0, bytes(10)); fails("err") { p.put(9, bytes(3)) }; fails("err") { p.put(11, bytes(3)) }; assertEquals(13, p.put(10, bytes(3, 7)))
        assertArrayEquals(bytes(10) + bytes(3, 7), p.done("a").readBytes())
    }

    @Test fun `처음부터 다시 오면 쓰다 만 것을 버리고, 같은 이름은 바꾼다`() {
        val p = parts(); p.put(0, bytes(100)); p.put(0, bytes(20, 3)); assertEquals(1, left()); assertArrayEquals(bytes(20, 3), p.done("a").readBytes()); p.put(0, bytes(5, 9)); assertArrayEquals(bytes(5, 9), p.done("a").readBytes()); assertEquals(1, share.list()!!.size)
        assertEquals(0, p.put(0, ByteArray(0))); assertEquals("빈 파일도 파일이다", 0, p.done("빈 것").length()); fails("err") { p.done("모은 것이 없음") }
    }

    @Test fun `화면이 새로 열리면 쓰다 만 것을 치우고, 앞 화면의 늦은 토막과 섞이지 않는다`() {
        val old = parts(); old.put(0, bytes(100)); val p = parts(); assertEquals(0, left()); p.put(0, bytes(10)); fails("err") { old.put(100, bytes(50, 5)) }; assertEquals(20, p.put(10, bytes(10, 2))); assertArrayEquals(bytes(10) + bytes(10, 2), p.done("a").readBytes())
    }

    @Test fun `저장 공간이 모자라면 disk, 쓰다 만 것은 남기지 않는다`() {
        val p = parts(); p.put(0, bytes(1_000)); room = Engine.ROOM_MIN + 999; fails("disk") { p.put(1_000, bytes(1_000)) }; assertEquals(0, left()); room = 1_000_000_000L; fails("err") { p.put(1_000, bytes(10)) }; assertEquals(10, p.put(0, bytes(10)))
    }

    @Test fun `파일 이름`() {
        assertEquals("a_b_c", Parts.clean("a/b\\c")); assertEquals("파일", Parts.clean(" .. ")); assertEquals("숨은 것", Parts.clean(".숨은 것")); assertEquals(100, Parts.clean("가".repeat(300)).length); assertFalse(Parts.clean("a\nb").contains('\n')); assertTrue(File(share, Parts.clean("../../x")).parentFile == share)
    }
}
