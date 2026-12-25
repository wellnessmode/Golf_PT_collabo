package kr.nationalgym.pt.link

import org.json.JSONException
import org.json.JSONObject

/**
 * 폰이 워치로 보내는 한 마디. 모양은 native/README.md 의 '워치로 보내는 것' 그대로다. 때는 모두 폰의 시계(ms)다.
 * 회원 이름은 들어갈 자리가 없다.
 */
data class Word(
    val n: Long,                     // 차례. 늘 커진다
    val s: String,                   // 'rec' 녹음 중 · 'cut' 끊김 · 'off' 꺼짐
    val at: Long = 0,                // 시작한 때
    val end: Long = 0,               // 끝날 때(모르면 0)
    val cutAt: Long = 0,             // 끊긴 때
    val why: String = "",            // 끊긴 까닭. 'off' 이면 꺼진 까닭
    val gap: Long = 0,               // 마지막으로 빠진 시간
    val backAt: Long = 0,            // 마지막으로 이어진 때
    val lv: Int = 0,                 // 소리 크기 0~5
    val dead: Boolean = false,       // 소리가 들어오지 않는다
    val t: Long = 0                  // 보낸 때
) {
    fun bytes(): ByteArray = JSONObject().put("v", 1).put("n", n).put("s", s).put("at", at).put("end", end).put("cutAt", cutAt).put("why", why)
        .put("gap", gap).put("backAt", backAt).put("lv", lv).put("dead", dead).put("t", t).toString().toByteArray()

    /** 때와 소리 크기를 뺀 나머지가 같은가. 다르면 바로 알려야 한다 */
    fun same(o: Word?) = o != null && copy(n = 0, t = 0, lv = 0) == o.copy(n = 0, t = 0, lv = 0)

    companion object {
        /** 읽을 수 없는 글이면 null. 모르는 이름은 넘기고, 없는 것은 0 으로 본다(폰과 워치 앱의 판이 다를 때) */
        fun parse(b: ByteArray?): Word? {
            if (b == null || b.size !in 2..4_000) return null
            val o = try { JSONObject(String(b, Charsets.UTF_8)) } catch (e: JSONException) { return null }
            val s = o.optString("s"); if (s != "rec" && s != "cut" && s != "off") return null
            return Word(o.optLong("n"), s, o.optLong("at"), o.optLong("end"), o.optLong("cutAt"), o.optString("why"), o.optLong("gap").coerceAtLeast(0), o.optLong("backAt"), o.optInt("lv").coerceIn(0, 5), o.optBoolean("dead"), o.optLong("t"))
        }
    }
}

/** 두 앱이 서로를 찾고 부르는 이름. 어느 한쪽만 바꾸면 끊긴다 */
object Link {
    const val NOW = "/ngpt/now"      // 폰 → 워치: 지금 상태(메시지와 데이터 항목이 같은 이름을 쓴다)
    const val ASK = "/ngpt/ask"      // 워치 → 폰: 지금 상태를 알려 달라
    const val SEEN = "/ngpt/seen"    // 워치 → 폰: 받았다. info().watch.seen 이 이것이다
    const val WATCH = "ngpt_watch"   // 워치 앱이 깔려 있다는 표(wear/src/main/res/values/wear.xml)
    const val OPEN = "://now"        // 폰이 워치 화면을 여는 주소. 앞에 앱의 식별자가 붙는다
    const val BRIDGE = "ngpt-cut"    // 폰의 끊김 알림에 붙이는 표. 워치 앱이 있으면 이 알림은 워치로 넘기지 않는다
}
