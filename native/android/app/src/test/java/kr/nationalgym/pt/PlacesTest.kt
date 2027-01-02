package kr.nationalgym.pt

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlacesTest {
    @Test fun `앱 안에서 여는 곳`() {
        for (u in listOf(
            Places.HOME, "https://wellnessmode.github.io/Golf_PT_collabo", "https://wellnessmode.github.io/Golf_PT_collabo/pt/#/member/가 나|다",
            "https://wellnessmode.github.io/Golf_PT_collabo/pt/log.html?x=https://evil.example/", "https://WELLNESSMODE.github.io:443/Golf_PT_collabo/pt/",
            "https://pt.nationalgym.kr", "https://pt.nationalgym.kr/", "https://pt.nationalgym.kr/a/b?c#d"
        )) assertTrue(u, Places.inside(u, Places.LIVE))
    }

    @Test fun `밖으로 여는 곳`() {
        for (u in listOf(
            null, "", "about:blank", "http://wellnessmode.github.io/Golf_PT_collabo/pt/", "https://wellnessmode.github.io/", "https://wellnessmode.github.io/other/",
            "https://wellnessmode.github.io/Golf_PT_collabo2/", "https://wellnessmode.github.io/Golf_PT_collabo/../other/", "https://wellnessmode.github.io/Golf_PT_collabo/%2e%2E/other/",
            "https://wellnessmode.github.io.evil.example/Golf_PT_collabo/", "https://evil.example/https://wellnessmode.github.io/Golf_PT_collabo/",
            "https://wellnessmode.github.io@evil.example/Golf_PT_collabo/", "https://evil.example\\@wellnessmode.github.io/Golf_PT_collabo/", "https://wellnessmode.github.io:8443/Golf_PT_collabo/",
            "https://nationalgym.kr/", "https://a.pt.nationalgym.kr/", "javascript:alert(1)", "file:///sdcard/a.html", "intent://x#Intent;end", "blob:https://pt.nationalgym.kr/1", "http://localhost:8080/"
        )) assertFalse("$u", Places.inside(u, Places.LIVE))
    }

    @Test fun `다리를 넣을 곳의 모양`() {
        assertEquals(listOf("https://wellnessmode.github.io", "https://pt.nationalgym.kr"), Places.LIVE.map { it.origin })
        assertEquals("http://10.0.2.2:8080", Place("http", "10.0.2.2", 8080, "").origin)
        assertTrue(Places.inside("http://10.0.2.2:8080/selftest.html", listOf(Place("http", "10.0.2.2", 8080, ""))))
        assertFalse(Places.inside("http://10.0.2.2:8081/", listOf(Place("http", "10.0.2.2", 8080, ""))))
    }
}
