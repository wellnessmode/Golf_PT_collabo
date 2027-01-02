package kr.nationalgym.pt

import kr.nationalgym.pt.link.Word

/** 녹음기의 상태를 워치에 보낼 말로 옮긴다. 안드로이드를 모르는 부분이라 컴퓨터에서 시험한다(SayingTest). 회원 이름은 녹음기도 모른다 */
class Saying {
    private var rid = ""; private var from = 0L

    fun of(s: Snap, t: Long): Word {
        if (!s.on) return Word(0, "off", why = s.end, t = t)
        // 시작한 때는 폰의 알림(Notes)과 같게: 수업이 시작된 때, 아직 시작 전이거나 모르면 녹음을 켠 때
        from = if (s.startAt in 1..s.now) s.startAt else s.marks.firstOrNull()?.t ?: if (rid == s.rid && from > 0) from else s.now
        rid = s.rid
        val cut = s.cut != ""
        return Word(0, if (cut) "cut" else "rec", from, s.endAt, if (cut) s.cutAt else 0, s.cut, s.gap, s.backAt, if (s.lv <= 0) 0 else Math.ceil(s.lv * 5).toInt().coerceIn(1, 5), s.dead, t)
    }
}
