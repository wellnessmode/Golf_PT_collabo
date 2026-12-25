package kr.nationalgym.pt.wear

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** 워치 앱 자리. 화면은 다음 작업에서 만든다 */
class WatchActivity : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        setContentView(TextView(this).apply { text = "PT 수업일지"; gravity = android.view.Gravity.CENTER })
    }
}
