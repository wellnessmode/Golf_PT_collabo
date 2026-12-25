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
        // 소리를 줄이다가(Packer) 화면 쪽이 꺼지면 회원의 목소리가 든 파일이 남는다. 줄이는 일은 이 프로세스에서만 하므로 막 켜진 지금은 모두 남은 것이다
        else if (getProcessName() == packageName) cacheDir.listFiles { f -> f.name.startsWith("pack") }?.forEach { it.delete() }
    }
}
