package kr.nationalgym.pt

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import kotlin.math.PI
import kotlin.math.sin

/** 시험판(.trial)에만 있는 것: 시험용 주소와 시험용 소리 */
object Variant {
    /** 개발자용 USB 디버깅이 켜진 폰인가. 아래 시험용 길은 그런 폰에서만 열린다 */
    fun inspect(c: Context) = Settings.Global.getInt(c.contentResolver, Settings.Global.ADB_ENABLED, 0) == 1

    /** adb 로 켤 때 준 주소 */
    fun startUrl(c: Context, i: Intent?): String? {
        val u = i?.dataString ?: return null
        if (!inspect(c)) return null
        return u.takeIf { test(it) != null || Places.inside(it, Places.LIVE) }
    }

    /**
     * 가상 폰에서만: 마지막에 보던 시험 주소. 시험 도중에 폰이 앱을 껐다가 주소 없이 다시 열면 진짜 주소의 로그인 화면이 열린다.
     * 시험의 그림과 기록은 누구나 볼 수 있으므로 거기로 가면 안 된다
     */
    fun last(c: Context): String? = if (virtual && inspect(c)) c.getSharedPreferences("trial", Context.MODE_PRIVATE).getString("at", null) else null
    fun went(c: Context, url: String) { if (virtual && test(url) != null) c.getSharedPreferences("trial", Context.MODE_PRIVATE).edit().putString("at", url).apply() }
    private val virtual = Build.HARDWARE == "ranchu" || Build.HARDWARE == "goldfish"

    fun places(url: String): List<Place> = Places.LIVE + listOfNotNull(test(url))

    /** 시험판만 남기는 기록. 주소처럼 정식판의 기록에는 남기지 않을 것을 적는다 */
    fun note(f: () -> String) { android.util.Log.i("ngpt", f()) }

    private fun test(url: String): Place? {
        val u = Uri.parse(url)
        return if (u.scheme == "http" && u.host in setOf("localhost", "10.0.2.2")) Place("http", u.host!!, if (u.port < 0) 80 else u.port, "") else null
    }

    fun source(mic: String): Source? = if (mic == "test" || mic.startsWith("test:")) ToneSource(mic) else null
    fun mics(): List<MicItem> = listOf(MicItem("test", "시험용 소리", true))
}

/**
 * 시험용 소리. 에뮬레이터 마이크로는 빠진 곳을 샘플 단위로 가려낼 수 없어서 쓴다.
 *   test        n번째 샘플의 값이 (n*7919) mod 20011 - 10005. 한 샘플이라도 빠지거나 겹치면 드러난다
 *   test:0.1    크기 0.1 의 400Hz 소리(막대와 크기 값 시험)
 *   test:0      빈 소리("소리가 들어오지 않습니다" 시험)
 * 시계에 맞춰 1초에 16,000개씩 나온다. 끊김 시험에는 쓰지 않는다(그것은 진짜 마이크 길로 한다).
 */
class ToneSource(override val id: String) : Source {
    override val label = "시험용 소리"
    override val ext = true
    private val amp = id.substringAfter(':', "").toDoubleOrNull()
    private val from = SystemClock.elapsedRealtime()
    private var made = 0L

    override fun read(buf: ShortArray): Int {
        val n = minOf((SystemClock.elapsedRealtime() - from) * 16 - made, buf.size.toLong()).toInt()
        for (i in 0 until n) { val k = made + i; buf[i] = (if (amp == null) (k * 7919 % 20011 - 10005).toInt() else (sin(2 * PI * 400 * (k % 16_000) / 16_000) * amp * 32767).toInt()).toShort() }
        made += n
        return n
    }
    override fun muted(now: Boolean) = ""
    override fun moved() = false
    override fun close() {}
}
