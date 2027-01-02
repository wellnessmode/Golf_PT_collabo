package kr.nationalgym.pt

/** 앱 안에서 열어도 되는 곳. 안드로이드 기능을 쓰지 않아서 컴퓨터에서 시험한다(PlacesTest) */
class Place(val scheme: String, val host: String, val port: Int, val path: String) {
    /** 다리를 넣을 곳(안드로이드 웹뷰가 받는 모양). 기본 포트는 적지 않는다 */
    val origin: String get() = "$scheme://$host" + if (port == 443 && scheme == "https" || port == 80 && scheme == "http") "" else ":$port"
}

object Places {
    const val HOME = "https://wellnessmode.github.io/Golf_PT_collabo/pt/"
    val LIVE = listOf(
        Place("https", "wellnessmode.github.io", 443, "/Golf_PT_collabo"),
        Place("https", "pt.nationalgym.kr", 443, "")
    )
    private val URL = Regex("^(https?)://([A-Za-z0-9.-]+)(?::(\\d{1,5}))?(/.*)?$", RegexOption.IGNORE_CASE)

    fun inside(url: String?, places: List<Place>): Boolean {
        if (url == null) return false
        val i = url.indexOfFirst { it == '#' || it == '?' }
        val base = if (i < 0) url else url.substring(0, i)
        if (base.any { it <= ' ' || it == '\\' || it == '@' }) return false
        val m = URL.matchEntire(base) ?: return false
        val scheme = m.groupValues[1].lowercase()
        val host = m.groupValues[2].lowercase()
        val port = m.groupValues[3].toIntOrNull() ?: if (scheme == "https") 443 else 80
        val path = m.groupValues[4].ifEmpty { "/" }
        if (path.split('/').any { val s = it.lowercase().replace("%2e", "."); s == ".." }) return false
        return places.any { it.scheme == scheme && it.host == host && it.port == port && (path == it.path || path.startsWith(it.path + "/")) }
    }
}
