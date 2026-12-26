package kr.nationalgym.pt

import android.content.Context
import android.content.Intent

/** 정식판: 시험용 길이 하나도 없다(시험판의 것은 src/debug) */
object Variant {
    fun inspect(c: Context) = false
    fun startUrl(c: Context, i: Intent?): String? = null
    fun last(c: Context): String? = null
    fun went(c: Context, url: String) { }
    fun places(url: String): List<Place> = Places.LIVE
    inline fun note(f: () -> String) { }
    fun source(mic: String): Source? = null
    fun mics(): List<MicItem> = emptyList()
}
