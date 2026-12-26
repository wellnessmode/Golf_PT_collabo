package kr.nationalgym.pt

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.RandomAccessFile

/** 녹음 보관함: 어느 순간에 꺼져도 남아야 할 것이 남는가 */
class StoreTest {
    @get:Rule val tmp = TemporaryFolder()
    private lateinit var root: File
    private val t0 = 1_800_000_000_000L

    @Before fun set() { root = File(tmp.root, "rec") }

    /** 자리마다 값이 정해진 소리. 어디를 읽어도 맞는지 안다 */
    private fun v(i: Long) = ((i * 31 + i / 977) % 65_536 - 32_768).toShort()
    private fun pcm(from: Long, n: Int) = ShortArray(n) { v(from + it) }
    private fun wave(from: Long, n: Int): ByteArray { val b = ByteArray(n * 2); for (i in 0 until n) { val s = v(from + i).toInt(); b[i * 2] = s.toByte(); b[i * 2 + 1] = (s shr 8).toByte() }; return b }
    private fun put(s: Store, n: Int, step: Int = 1600) { var left = n; while (left > 0) { val m = minOf(step, left); s.append(pcm(s.total(), m), 0, m); left -= m } }
    private fun snap(d: File) = d.walkTopDown().filter { it.isFile }.associate { it.relativeTo(root).path to it.readBytes() }
    private fun restore(files: Map<String, ByteArray>) { root.deleteRecursively(); root.mkdirs(); for ((k, b) in files) File(root, k).apply { parentFile!!.mkdirs(); writeBytes(b) } }

    @Test fun `쓴 그대로 읽는다`() {
        val s = Store(root, 5_000)
        s.open("a", t0, t0 + 1, t0 + 2); s.mark(t0, "start"); put(s, 23_456, 700)
        assertEquals(23_456, s.total())
        assertArrayEquals(wave(0, 23_456), s.read("a", 0, 480_000))
        for (off in longArrayOf(0, 1, 4_999, 5_000, 5_001, 9_999, 14_000, 23_455)) for (len in intArrayOf(1, 2, 999, 5_000, 12_000))
            assertArrayEquals("$off+$len", wave(off, minOf(len.toLong(), 23_456 - off).toInt()), s.read("a", off, len))
        assertEquals(0, s.read("a", 23_456, 100).size)
        assertEquals(0, s.read("a", 99_999, 100).size)
        s.end(t0 + 5, "user")
        assertArrayEquals(wave(0, 23_456), s.read("a", 0, 480_000))
        assertArrayEquals(wave(0, 23_456), Store(root, 5_000).read("a", 0, 480_000))
    }

    @Test fun `같은 녹음을 다시 켜면 뒤에 이어 붙는다`() {
        var s = Store(root, 5_000)
        s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 7_001); s.end(t0 + 1_000, "user")
        s = Store(root, 5_000)
        s.open("a", 1, 2, 4); s.mark(t0 + 9_000, "start"); put(s, 3_000)
        assertEquals(10_001, s.total())
        assertArrayEquals(wave(0, 10_001), s.read("a", 0, 20_000))
        val i = s.get("a")!!
        assertEquals(listOf(0L, 7_001L), i.marks.map { it.o }); assertEquals(listOf("start", "start"), i.marks.map { it.k })
        assertEquals(t0, i.t0); assertEquals(t0 + 9_000 + 3_000 / 16, i.t1); assertNull(i.end); assertTrue(i.on); assertEquals(4, i.until)
    }

    @Test fun `소리 파일이 어느 바이트에서 끊겨도 그 앞은 남는다`() {
        val s = Store(root, 1_000)
        s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 2_500, 100)
        val all = snap(root)
        val last = all.keys.filter { it.endsWith(".pcm") }.maxOrNull()!!
        for (cut in 0..all[last]!!.size) {
            restore(all + (last to all[last]!!.copyOf(cut)))
            val r = Store(root, 1_000)
            val want = 2_000L + cut / 2
            assertEquals("$cut 바이트", want, r.get("a")!!.total)
            assertArrayEquals(wave(0, want.toInt()), r.read("a", 0, 9_999))
            if (cut % 97 == 0 || cut < 4) {       // 이어서 쓴 것도 어긋나지 않는다
                r.open("a", 1, 2, 3); r.mark(t0 + 60_000, "start"); put(r, 1_500, 333)
                assertEquals(want + 1_500, r.total()); assertArrayEquals(wave(0, want.toInt() + 1_500), r.read("a", 0, 9_999))
                assertEquals(want + 1_500, Store(root, 1_000).get("a")!!.total)
            }
        }
    }

    @Test fun `기록이 어느 바이트에서 끊겨도 온전한 줄만 믿는다`() {
        val s = Store(root, 1_000)
        s.open("a", 111, 222, 333); s.mark(t0, "start"); put(s, 500); s.mark(t0 + 5_000, "back"); put(s, 500)
        s.plan(111, 2_222, 3_333); s.mark(t0 + 600_000, "sync"); put(s, 400); s.end(t0 + 700_000, "until")
        val all = snap(root); val log = all["a/log"]!!
        val lines = String(log).split('\n')
        for (cut in 0..log.size) {
            restore(all + ("a/log" to log.copyOf(cut)))
            var r = Store(root, 1_000)
            val whole = String(log, 0, cut).split('\n').dropLast(1).size + if (cut < log.size && log[cut] == '\n'.code.toByte()) 1 else 0
            val i = r.get("a")!!
            assertEquals(1_400, i.total)
            val m = lines.take(whole).filter { it.startsWith("m ") }.map { it.split(' ')[1].toLong() }
            if (m.isEmpty()) { assertEquals(1, i.marks.size); assertEquals(0, i.marks[0].o) } else assertEquals("$cut", m, i.marks.map { it.o })
            assertEquals(if (lines.take(whole).any { it.startsWith("e ") }) "until" else null, i.end)
            // 쓰다 만 줄 뒤에 이어 써도 새 줄은 온전하다
            r.open("a", 7, 8, 9); r.mark(t0 + 900_000, "start"); put(r, 100); r.end(t0 + 901_000, "user")
            r = Store(root, 1_000)
            val j = r.get("a")!!
            assertEquals("user", j.end); assertEquals(1_500, j.total); assertEquals(1_400, j.marks.last().o); assertEquals(t0 + 900_000, j.marks.last().t); assertEquals(9, j.until)
            assertTrue(j.marks.zipWithNext().all { (x, y) -> x.o < y.o })
        }
    }

    @Test fun `기록이 뒤섞여도 멈추지 않는다`() {
        val s = Store(root, 1_000); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 300); s.close()
        File(root, "a/log").writeBytes(ByteArray(500) { (it * 37).toByte() })
        assertEquals(300, Store(root, 1_000).get("a")!!.total)
        assertEquals(1, Store(root, 1_000).get("a")!!.marks.size)
        File(root, "a/log").delete()
        val i = Store(root, 1_000).get("a")!!
        assertEquals(300, i.total); assertEquals(0, i.marks[0].o); assertNotNull(Store(root).lost())
    }

    @Test fun `free 는 통째로 끝난 조각만 지우고 다른 자리를 건드리지 않는다`() {
        val s = Store(root, 1_000); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 4_300)
        assertEquals(0, s.free("a", 0)); assertEquals(0, s.free("a", 999)); assertEquals(1_000, s.free("a", 1_000)); assertEquals(2_000, s.free("a", 2_999))
        assertEquals(2_000, s.get("a")!!.kept)
        assertArrayEquals(wave(2_000, 2_300), s.read("a", 2_000, 9_999))
        try { s.read("a", 1_999, 10); fail() } catch (e: GoneException) { }
        assertEquals("지금 쓰는 조각은 남는다", 4_000, s.free("a", 99_999))
        put(s, 100); assertArrayEquals(wave(4_000, 400), s.read("a", 4_000, 999))
        s.end(t0 + 9_999, "user")
        assertEquals("끈 뒤에는 모두 지울 수 있다", 4_400, s.free("a", 99_999))
        assertEquals(0, File(root, "a").listFiles()!!.count { it.name.endsWith(".pcm") })
        val r = Store(root, 1_000).get("a")!!
        assertEquals(4_400, r.total); assertEquals(4_400, r.kept)
        val z = Store(root, 1_000); z.open("a", 1, 2, 3); z.mark(t0 + 20_000, "start"); put(z, 10)
        assertEquals(4_410, z.total()); assertArrayEquals(wave(4_400, 10), z.read("a", 4_400, 99))
    }

    @Test fun `free 도중에 꺼져도 자리가 바뀌지 않는다`() {
        val s = Store(root, 1_000); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 3_000); s.end(t0 + 1, "user")
        val before = snap(root); s.free("a", 3_000); val after = snap(root)
        // 앞에서부터 하나씩 지우므로, 몇 개를 지운 채로 꺼졌든 남은 것은 뒤쪽이다
        val pcm = before.keys.filter { it.endsWith(".pcm") }.sorted()
        for (k in 0..pcm.size) for (log in listOf(before["a/log"]!!, after["a/log"]!!)) {
            if (k == pcm.size && log === before["a/log"]) continue               // 마지막 조각은 기록을 쓴 뒤에만 지운다
            restore(before - pcm.take(k).toSet() + ("a/log" to log))
            val i = Store(root, 1_000).get("a")!!
            assertEquals(3_000, i.total); assertEquals(minOf(3_000L, k * 1_000L), i.kept)
        }
    }

    @Test fun `지우다 만 녹음은 다시 나타나지 않는다`() {
        val s = Store(root, 1_000); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 100)
        assertFalse("켜져 있는 녹음은 지우지 않는다", s.drop("a")); assertNotNull(s.get("a"))
        s.end(t0, "user"); assertTrue(s.drop("a")); assertNull(s.get("a")); assertFalse(File(root, "a").exists()); assertFalse(s.drop("a"))
        File(root, "b.del").apply { mkdirs(); File(this, "000000000000.pcm").writeBytes(ByteArray(10)) }
        assertTrue(Store(root).list().isEmpty()); assertFalse(File(root, "b.del").exists())
    }

    @Test fun `3일이 지난 것만 지운다`() {
        val s = Store(root, 1_000); val day = 86_400_000L
        for ((rid, t) in listOf("old" to t0 - 4 * day, "edge" to t0 - 3 * day - 1_000, "new" to t0 - 3 * day + 60_000)) { s.open(rid, 0, 0, 0); s.mark(t, "start"); put(s, 1_600); s.end(t + 100, "user") }
        s.open("on", 0, 0, 0); s.mark(t0 - 5 * day, "start"); put(s, 100)
        assertEquals(setOf("old", "edge"), s.purge(t0).toSet())
        assertEquals(setOf("new", "on"), Store(root).list().map { it.rid }.toSet())
        File(root, "empty").mkdirs(); File(root, "empty").setLastModified(t0 - 9 * day)
        assertTrue("empty" in Store(root).purge(t0))
    }

    @Test fun `다음에 지울 때를 안다`() {
        val s = Store(root); assertEquals("녹음이 없으면 없다", null, s.due())
        fun rec(rid: String, t: Long) { s.open(rid, 0, 0, 0); s.mark(t, "start"); put(s, 16_000); s.end(t + 1_000, "user") }       // t 부터 1초
        rec("b", t0 + 50_000); rec("a", t0); rec("c", t0 + 90_000); val due = { t: Long -> t + 1_000 + Store.KEEP_MS + 1 }
        assertEquals("가장 오래된 것", due(t0), s.due())
        s.open("a", 0, 0, 0); assertEquals("켜져 있는 것은 치지 않는다", due(t0 + 50_000), s.due()); s.end(t0 + 1_000, "user")
        assertEquals("그 앞에는 지우지 않는다", emptyList<String>(), s.purge(due(t0) - 1)); assertEquals("바로 그때 지운다", listOf("a"), s.purge(due(t0))); assertEquals("다음 것으로 넘어간다", due(t0 + 50_000), s.due())
        assertEquals("앱을 다시 켜도 같다", due(t0 + 50_000), Store(root).due()); s.drop("b"); s.drop("c"); assertEquals(null, s.due())
    }

    @Test fun `소리가 들어오기 전에 다시 켠 표시는 나중 것만 남는다`() {
        val s = Store(root); s.open("a", 1, 2, 3); s.mark(t0, "start"); s.end(t0 + 1, "err")
        s.open("a", 1, 2, 3); s.mark(t0 + 5_000, "start"); put(s, 160)
        for (i in listOf(s.get("a")!!, Store(root).get("a")!!)) { assertEquals(1, i.marks.size); assertEquals(t0 + 5_000, i.marks[0].t); assertEquals(t0 + 5_010, i.t1) }
    }

    @Test fun `켜져 있던 채로 꺼진 녹음을 찾는다`() {
        var s = Store(root); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 1_600); s.end(t0, "user")
        s.open("b", 5, 6, 7); s.mark(t0 + 1_000, "start"); put(s, 3_200)
        s = Store(root)
        val l = s.lost()!!; assertEquals("b", l.rid); assertEquals(3_200, l.total); assertEquals(6, l.endAt); assertEquals(t0 + 1_200, l.t1)
        s.endLost("b", "err"); assertNull(s.lost()); assertNull(Store(root).lost()); assertEquals("err", Store(root).get("b")!!.end)
    }

    @Test fun `rid 로 폴더 밖을 건드릴 수 없다`() {
        val s = Store(root)
        for (bad in listOf("", "..", "a/b", "../x", "a.b", "a b", "가", "x".repeat(65))) try { s.open(bad, 0, 0, 0); fail(bad) } catch (e: IllegalArgumentException) { }
        s.open("x".repeat(64), 0, 0, 0); assertEquals(1, s.list().size)
        assertNull(s.get("../x")); try { s.read("..", 0, 1); fail() } catch (e: NoSuchRec) { }
    }

    @Test fun `쓰다가 자리가 모자라면 써진 만큼만 남는다`() {
        // 남은 공간을 흉내 낼 수 없으니, 일부만 써진 파일을 다시 열어 같은 모양을 확인한다
        val s = Store(root, 1_000); s.open("a", 1, 2, 3); s.mark(t0, "start"); put(s, 700); s.close()
        RandomAccessFile(File(root, "a/000000000000.pcm"), "rw").use { it.seek(it.length()); it.write(7) }
        val r = Store(root, 1_000); assertEquals(700, r.get("a")!!.total)
        r.open("a", 1, 2, 3); r.mark(t0 + 1_000, "start"); put(r, 50)
        assertArrayEquals(wave(0, 750), r.read("a", 0, 9_999)); assertArrayEquals(wave(0, 750), Store(root, 1_000).read("a", 0, 9_999))
    }

    @Test fun `쓰는 동안 다른 실에서 읽고 지워도 어긋나지 않는다`() {
        val s = Store(root, 2_000); s.open("a", 1, 2, 3); s.mark(t0, "start")
        var bad = ""
        val reader = Thread {
            var at = 0L
            while (at < 200_000) {
                val b = try { s.read("a", at, 3_000) } catch (e: GoneException) { bad = "없음 $at"; return@Thread }
                val n = b.size / 2
                if (!b.contentEquals(wave(at, n))) { bad = "다름 $at"; return@Thread }
                at += n
                if (n > 0) s.free("a", at)
            }
        }
        reader.start(); put(s, 200_000, 160); reader.join(30_000)
        assertEquals("", bad); assertFalse(reader.isAlive); assertTrue(s.get("a")!!.kept >= 196_000)
    }
}
