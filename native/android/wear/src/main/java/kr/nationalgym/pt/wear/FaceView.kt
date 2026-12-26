package kr.nationalgym.pt.wear

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.text.format.DateFormat
import android.view.View
import kr.nationalgym.pt.link.Face
import kr.nationalgym.pt.link.Look
import java.util.Date
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * 워치 화면을 그린다. 자리와 크기는 native/shared/faces/galaxy-*.svg(226×226)와 숫자까지 같다.
 * 짧은 변에 맞춰 통째로 늘이고 줄이므로 둥근 화면과 네모난 화면에서 모두 잘리지 않고, 폰트 크기 설정에도 흐트러지지 않는다.
 */
class FaceView(c: Context) : View(c) {
    private var l = Look(Face.NONE)
    private var dim = false; private var safe = false; private var low = false
    private var drawn = 0L                                   // 마지막으로 그린 때(분)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { fontFeatureSettings = "tnum" }       // 숫자가 바뀌어도 글이 흔들리지 않게
    private val fonts = HashMap<Int, Typeface>()
    private val check = Path().apply { moveTo(103.76f, 76.88f); rLineTo(7.04f, 7.48f); rLineTo(12.32f, -14.52f) }

    init { setBackgroundColor(Color.BLACK); importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES; isFocusable = true }

    /** safe: 화면이 타지 않게 조금씩 옮겨 그려야 하는 워치. low: 어두운 화면에서 색을 몇 가지밖에 못 내는 워치 */
    fun show(x: Look, dim: Boolean, safe: Boolean, low: Boolean) {
        // 화면을 읽어 주는 기능(TalkBack): 상태가 바뀔 때만 스스로 읽고, 흐르는 시간은 짚었을 때 읽는다
        accessibilityLiveRegion = if (x.face != l.face) ACCESSIBILITY_LIVE_REGION_POLITE else ACCESSIBILITY_LIVE_REGION_NONE
        if (contentDescription != x.say) contentDescription = x.say
        // 어두운 화면은 1분에 한 번만 그린다. 폰의 말은 15초마다 닿지만, 멈춤처럼 보이는 것이 달라졌을 때만 그 자리에서 다시 그린다
        val min = System.currentTimeMillis() / 60_000
        val same = dim && this.dim && min == drawn && x.face == l.face && x.dead == l.dead
        l = x; this.dim = dim; this.safe = safe; this.low = low
        if (!same) { drawn = min; invalidate() }
    }

    override fun onDraw(c: Canvas) {
        val k = minOf(width, height) / 226f
        for (p in listOf(fill, line, text)) p.isAntiAlias = !(dim && low)
        c.save()
        c.translate((width - 226 * k) / 2, (height - 226 * k) / 2); c.scale(k, k)
        if (dim && safe) (System.currentTimeMillis() / 60_000 % 4).toInt().let { c.translate(SHIFT[it][0], SHIFT[it][1]) }
        when (l.face) {
            Face.CUT -> cut(c); Face.BACK -> back(c); Face.LOST -> lost(c); Face.NONE -> none(c)
            else -> rec(c)
        }
        c.restore()
    }

    // 어두운 화면에서는 한 단계 가늘고 흐리게
    private fun thin(w: Int) = if (dim) 500 else w
    private val one get() = if (dim) GRAY else WHITE
    private val two get() = if (dim) GRAY2 else GRAY

    // ---- 녹음 중 · 5분 남음 · 어두운 화면
    private fun rec(c: Canvas) {
        clock(c, two)
        ring(c, 1f, if (dim) 0xFF26262A.toInt() else OFF); if (l.turn > 0) ring(c, l.turn, if (dim) AC_DIM else AC)
        if (dim) circle(c, 86f, 60f, 4f, 2f, GRAY) else { fill.color = AC; c.drawCircle(86f, 60f, 5f, fill) }
        say(c, "녹음 중", 97f, 66f, 16f, thin(600), one, Paint.Align.LEFT)
        val quiet = if (dim) GRAY else AC
        if (l.face == Face.END) {
            mid(c, l.big, 124f, 41f, thin(700), one, -1f)
            if (l.dead) mid(c, QUIET, 156f, 17f, thin(600), quiet) else mid(c, l.mid, 156f, 17f, thin(600), two)
            return
        }
        mid(c, l.big, 120f, if (dim) 48f else 51f, thin(600), one, -1.2f)
        if (l.dead) mid(c, QUIET, 153f, 16f, thin(600), quiet)
        else if (!dim) for (i in 0 until 5) { fill.color = if (i < l.bars) AC else OFF; val x = 90f + 9.5f * i; c.drawRoundRect(x, 156f - BARS[i], x + 5.7f, 156f, 2.85f, 2.85f, fill) }
        mid(c, l.small, 184f, if (dim) 18f else 19f, thin(600), if (dim) GRAY2 else WHITE)
    }

    // ---- 녹음 멈춤: 화면 전체를 주황으로. 어두운 화면에서는 테두리만 두고 글을 밝게
    private fun cut(c: Canvas) {
        val ink = if (dim) WHITE else INK; val sub = if (dim) GRAY else INK
        if (dim) { line.color = AC; line.strokeWidth = 3f; c.drawCircle(113f, 113f, 107f, line); circle(c, 113f, 58f, 15f, 2f, GRAY) }
        else { fill.color = AC; c.drawCircle(113f, 113f, 113f, fill); fill.color = INK; c.drawCircle(113f, 58f, 15f, fill) }
        val mark = if (dim) GRAY else AC
        line.color = mark; line.strokeWidth = if (dim) 2.4f else 3.3f; c.drawLine(113f, 50.5f, 113f, 58.9f, line); fill.color = mark; c.drawCircle(113f, 65.05f, 2.1f, fill)
        clock(c, if (dim) GRAY2 else INK)
        mid(c, l.big, 110f, 35f, thin(700), ink, -0.8f); mid(c, l.mid, 136f, 17f, thin(600), sub); mid(c, l.small, 168f, 17.5f, thin(700), sub)
    }

    // ---- 다시 녹음 중(8초). 어두운 화면에는 나오지 않는다
    private fun back(c: Canvas) {
        clock(c, GRAY); circle(c, 113f, 76f, 22f, 3f, WHITE); line.strokeWidth = 3.6f; c.drawPath(check, line)
        mid(c, l.big, 138f, 29f, 700, WHITE, -0.5f); mid(c, l.mid, 166f, 17f, 600, GRAY)
    }

    // ---- 확인 안 됨
    private fun lost(c: Canvas) {
        clock(c, two); circle(c, 113f, 72f, 17f, if (dim) 2f else 2.6f, GRAY); mid(c, "?", 80f, 22f, thin(700), GRAY)
        mid(c, l.big, 129f, 34f, thin(700), one, -0.6f); mid(c, l.mid, 157f, 17f, thin(600), one); mid(c, l.small, 180f, 14.5f, thin(600), two)
    }

    // ---- 녹음하지 않는 때(앱을 그냥 열었을 때)
    private fun none(c: Canvas) {
        clock(c, two); mid(c, l.big, 104f, 29f, thin(700), one, -0.5f); mid(c, l.mid, 138f, 16f, thin(600), two); mid(c, l.small, 160f, 16f, thin(600), two)
    }

    /** 둘레 고리. 맨 위 시계 자리를 비우고 26°에서 334°까지 */
    private fun ring(c: Canvas, turn: Float, color: Int) { line.color = color; line.strokeWidth = if (dim) 2f else 6f; c.drawArc(6f, 6f, 220f, 220f, -64f, 308f * turn, false, line) }
    private fun circle(c: Canvas, x: Float, y: Float, r: Float, w: Float, color: Int) { line.color = color; line.strokeWidth = w; c.drawCircle(x, y, r, line) }
    private fun clock(c: Canvas, color: Int) = mid(c, DateFormat.format(if (DateFormat.is24HourFormat(context)) "HH:mm" else "h:mm", Date()).toString(), 30f, 15f, 600, color)
    private fun mid(c: Canvas, s: String, y: Float, size: Float, weight: Int, color: Int, space: Float = 0f) = say(c, s, 113f, y, size, weight, color, Paint.Align.CENTER, space)
    private fun say(c: Canvas, s: String, x: Float, y: Float, size: Float, weight: Int, color: Int, align: Paint.Align, space: Float = 0f) {
        if (s == "") return
        text.typeface = fonts.getOrPut(weight) { Typeface.create(Typeface.DEFAULT, weight, false) }
        text.color = color; text.textAlign = align; text.textSize = size; text.letterSpacing = space / size
        // 글이 둥근 테두리에 닿으면(긴 글, 넓은 글꼴) 그 줄만 줄인다
        val far = maxOf(abs(y - size * 0.75f - 113), abs(y + size * 0.2f - 113)); val room = if (align == Paint.Align.CENTER) 2 * sqrt((EDGE * EDGE - far * far).coerceAtLeast(400f)) else 113 + EDGE - x
        val w = text.measureText(s); if (w > room) text.textSize = size * room / w
        c.drawText(s, x, y, text)
    }

    private companion object {
        const val EDGE = 101f                                // 고리 안쪽에서 조금 더 안으로
        val WHITE = 0xFFF4F4F1.toInt(); val GRAY = 0xFFB4B4AE.toInt(); val GRAY2 = 0xFF8C8C86.toInt(); val AC = 0xFFFF6B00.toInt(); val AC_DIM = 0xFFA34500.toInt(); val INK = 0xFF0A0A0B.toInt(); val OFF = 0xFF2B2B30.toInt()
        val BARS = floatArrayOf(9.5f, 13.3f, 17.1f, 21.85f, 26.6f)
        val SHIFT = arrayOf(floatArrayOf(0f, 0f), floatArrayOf(2f, 0f), floatArrayOf(2f, 2f), floatArrayOf(0f, 2f))
        const val QUIET = "소리 없음"
    }
}
