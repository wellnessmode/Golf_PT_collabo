package kr.nationalgym.pt

import android.app.Application

/**
 * 프로세스가 둘이다.
 *   기본      화면(웹뷰)
 *   …:rec     녹음기. 웹뷰가 죽거나, 폰이 웹뷰를 새 판으로 바꾸느라 화면 쪽을 끄더라도 녹음은 이어진다
 */
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        if (getProcessName().endsWith(":rec")) Recorder.init(this)
    }
}
