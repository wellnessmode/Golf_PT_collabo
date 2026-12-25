package kr.nationalgym.pt

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** 자료의 사본: 쓰다가 꺼져도 앞의 사본이 남는가, 없을 때만 없다고 하는가 */
class KeepTest {
    @get:Rule val tmp = TemporaryFolder()
    private lateinit var dir: File
    private var room = 10_000_000_000L
    private lateinit var k: Keep
    /** 앱이 꺼졌다가 켜진 것처럼 새로 만든다 */
    private fun again() = Keep(dir) { room }
    @Before fun set() { dir = File(tmp.root, "files/keep"); k = again() }

    private fun err(f: () -> Unit): String { try { f() } catch (e: Fail) { return e.code }; fail("오류가 나야 한다"); return "" }
    /** 웹 앱이 하는 것처럼 나누어 넣는다 */
    private fun put(name: String, b: ByteArray, k: Keep = this.k) { var o = 0; do { val n = minOf(PART, b.size - o); assertEquals((o + n).toLong(), k.put(name, o.toLong(), b.copyOfRange(o, o + n), o + n >= b.size)); o += n } while (o < b.size) }
    private fun get(name: String, k: Keep = this.k): ByteArray { var a = ByteArray(0); do { val p = k.get(name, a.size.toLong(), PART); assertTrue(p.b.isNotEmpty()); a += p.b } while (a.size < p.size); return a }
    /** 한글이 든 글 n 바이트 남짓 */
    private fun text(n: Int, from: Int = 0): ByteArray { val o = java.io.ByteArrayOutputStream(); var i = from; while (o.size() < n) o.write("회원A 스쿼트 ${i++}kg 무릎 · ".toByteArray()); return o.toByteArray() }
    private val left get() = dir.list()!!.sorted()

    @Test fun `한글이 든 3MB 가 그대로 돌아온다`() {
        val a = text(3_000_000); val t = System.currentTimeMillis(); put("data", a)
        assertArrayEquals(a, get("data")); assertArrayEquals("앱을 껐다 켜도", a, get("data", again())); assertEquals(listOf("data"), left)
        val p = k.get("data", 0, 10); assertEquals(a.size.toLong(), p.size); assertTrue("둔 때 ${p.at - t}", p.at - t in -2_000..60_000)
        assertEquals("끝을 넘으면 빈 것", 0, k.get("data", a.size + 5L, 100).b.size); assertEquals("끝에 걸치면 있는 만큼", 7, k.get("data", a.size - 7L, 100).b.size)
    }

    @Test fun `둔 것이 없을 때만 gone`() {
        assertEquals("폴더도 없음", "gone", err { k.get("data", 0, 10) }); put("live", text(100)); assertEquals("gone", err { k.get("data", 0, 10) })
        k.put("data", 0, text(100), false); assertEquals("쓰다 만 것은 사본이 아니다", "gone", err { k.get("data", 0, 10) })
        File(dir, "data").mkdirs(); try { k.get("data", 0, 10); fail() } catch (e: Fail) { fail("읽지 못한 것을 ${e.code} 라고 하면 안 된다") } catch (e: java.io.IOException) { }       // 다리는 이것을 err 로 답한다
    }

    @Test fun `쓰는 도중에 앱이 꺼지면 앞의 사본이 그대로 남는다`() {
        val a = text(2_000_000); val b = text(2_500_000, 777); put("data", a)
        for (cut in listOf(0, 1, PART - 1, PART, PART + 1, b.size - 1, b.size)) {              // 어느 바이트까지 쓰다가 꺼지든(이름을 바꾸기 바로 앞까지)
            val dead = again(); dead.put("data", 0, ByteArray(1), false); val f = dir.listFiles()!!.single { it.name.endsWith(".new") }; f.writeBytes(b.copyOf(cut))
            val next = again(); assertArrayEquals("$cut", a, get("data", next))
            if (cut > 0) assertEquals("앞의 앱이 쓰다 만 것에 이어 쓰지 않는다", "err", err { next.put("data", cut.toLong(), ByteArray(5), true) })
            assertArrayEquals("$cut", a, get("data", next))
        }
        val next = again(); put("data", b, next); assertArrayEquals(b, get("data", again())); assertEquals("쓰다 만 것이 남지 않는다", listOf("data"), left)
    }

    @Test fun `자리가 어긋나면 err, 맞는 자리로는 이어진다`() {
        val a = text(1_000); put("data", text(500)); k.put("data", 0, a.copyOf(400), false)
        for (o in listOf(399L, 401L, 1L, 1_000_000_000_000L, -1L)) assertEquals("$o", "err", err { k.put("data", o, ByteArray(3), true) })
        assertEquals(a.size.toLong(), k.put("data", 400, a.copyOfRange(400, a.size), true)); assertArrayEquals(a, get("data"))
        assertEquals("끝낸 뒤에는 처음부터", "err", err { k.put("data", a.size.toLong(), ByteArray(3), true) })
    }

    @Test fun `모두 0바이트로 끝내면 지운다`() {
        put("live", text(100)); put("data", text(300)); assertEquals(0, k.put("live", 0, ByteArray(0), true)); assertEquals("gone", err { k.get("live", 0, 1) }); assertEquals(listOf("data"), left)
        assertEquals("없는 것을 지워도 된다", 0, k.put("live", 0, ByteArray(0), true)); k.put("data", 0, ByteArray(9), false); assertEquals("쓰다 만 것도 함께", 0, k.put("data", 0, ByteArray(0), true)); assertTrue(left.isEmpty())
    }

    @Test fun `이름과 크기를 지킨다`() {
        for (n in listOf("", "Data", "a.b", "../x", "a/b", "가", "a".repeat(33))) { assertEquals(n, "err", err { k.put(n, 0, ByteArray(1), true) }); assertEquals(n, "err", err { k.get(n, 0, 1) }) }
        put("a-1", ByteArray(3)); put("a".repeat(32), ByteArray(3)); assertEquals("err", err { k.get("a-1", -1, 1) }); assertEquals("err", err { k.get("a-1", 0, -1) })
        assertEquals("err", err { k.put("big", 0, ByteArray(Keep.PART + 1), true) }); val m = ByteArray(Keep.PART) { (it * 31).toByte() }
        assertEquals(Keep.PART.toLong(), k.put("big", 0, m, true)); assertArrayEquals("달라는 것이 많아도 한 번에 줄 만큼만", m, k.get("big", 0, Int.MAX_VALUE).b)
        // 다 합쳐 1GB 까지. 자리만 큰 파일로 흉내 낸다
        java.io.RandomAccessFile(File(dir, "huge"), "rw").use { it.setLength(1_020L * 1024 * 1024) }; assertEquals(200, k.put("z", 0, ByteArray(200), true)); assertEquals(0, k.put("z", 0, ByteArray(0), true))
        java.io.RandomAccessFile(File(dir, "huge"), "rw").use { it.setLength(1_024L * 1024 * 1024 - Keep.PART - 40) }; assertEquals("err", err { k.put("z", 0, ByteArray(200), true) }); assertEquals(5, k.put("z", 0, ByteArray(5), true))
    }

    @Test fun `저장 공간이 모자라면 disk 이고 앞의 사본은 그대로다`() {
        val a = text(900); put("data", a); room = Engine.ROOM_MIN + 100
        assertEquals("disk", err { k.put("data", 0, ByteArray(500), true) }); assertArrayEquals(a, get("data")); assertEquals(listOf("data"), left)
        assertEquals("지우는 것은 언제나 된다", 0, k.put("data", 0, ByteArray(0), true)); assertEquals(50, k.put("data", 0, ByteArray(50), true))
    }

    @Test fun `새로 열린 화면이 쓰는 것에 앞 화면의 늦은 토막이 섞이지 않는다`() {
        val old = again(); val new = again(); val a = text(3_000); val b = text(3_000, 500)
        old.put("data", 0, a.copyOf(1_000), false); new.put("data", 0, b.copyOf(1_000), false)
        assertEquals("err", err { old.put("data", 1_000, a.copyOfRange(1_000, 2_000), false) })
        new.put("data", 1_000, b.copyOfRange(1_000, b.size), true); assertArrayEquals(b, get("data")); assertEquals(listOf("data"), left)
    }

    companion object { const val PART = 786_432 }                        // 웹 앱(recnative.js)이 한 번에 보내는 크기
}
