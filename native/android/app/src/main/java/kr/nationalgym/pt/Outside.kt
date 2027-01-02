package kr.nationalgym.pt

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.widget.Toast
import java.io.File
import java.io.IOException

/** 앱 밖으로 나가는 것: 주소(브라우저, 전화, 문자, 카카오톡 따위)와 저장하는 파일 */
object Outside {
    /** 열었으면 true */
    fun open(a: Activity, url: String): Boolean {
        val u = Uri.parse(url)
        val i: Intent = when (u.scheme?.lowercase()) {
            "http", "https" -> Intent(Intent.ACTION_VIEW, u)
            "tel" -> Intent(Intent.ACTION_DIAL, u)
            "sms", "smsto", "mailto" -> Intent(Intent.ACTION_SENDTO, u)
            "intent" -> {
                // 웹 화면이 앱을 부르는 주소. 우리 앱이나 다른 앱의 숨은 화면을 바로 열지 못하게 부품 이름은 지운다.
                val p = try { Intent.parseUri(url, Intent.URI_INTENT_SCHEME) } catch (e: java.net.URISyntaxException) { return none(a) }
                p.component = null; p.selector = null
                p.flags = 0
                val alt = p.getStringExtra("browser_fallback_url")
                if (go(a, p.addCategory(Intent.CATEGORY_BROWSABLE))) return true
                if (alt != null && (alt.startsWith("https://") || alt.startsWith("http://"))) return open(a, alt)
                p.`package`?.let { return go(a, Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$it"))) || none(a) }
                return none(a)
            }
            "javascript", "file", "content", "data", "blob", "about", null -> return false
            else -> Intent(Intent.ACTION_VIEW, u)               // kakaotalk: 따위
        }
        return go(a, i.addCategory(if (i.action == Intent.ACTION_VIEW) Intent.CATEGORY_BROWSABLE else Intent.CATEGORY_DEFAULT)) || none(a)
    }

    /** 사람이 골라 준 자리(빈 문서)에 파일을 옮긴다. 쓰지 못하면 빈 문서나 반만 쓴 문서를 남기지 않는다 */
    fun write(c: Context, f: File, to: Uri) {
        try {
            (c.contentResolver.openOutputStream(to, "wt") ?: throw IOException("열지 못함")).use { o -> f.inputStream().use { it.copyTo(o) } }
        } catch (e: Exception) {
            try { DocumentsContract.deleteDocument(c.contentResolver, to) } catch (x: Exception) { }
            throw if (e is IOException && Store.full(e)) Fail("disk", "저장 공간이 모자람") else e
        }
        f.delete()
    }

    private fun go(a: Activity, i: Intent): Boolean =
        try { a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (e: ActivityNotFoundException) { false } catch (e: SecurityException) { false }

    private fun none(a: Activity): Boolean { Toast.makeText(a, "열 수 있는 앱이 없습니다.", Toast.LENGTH_LONG).show(); return false }
}
