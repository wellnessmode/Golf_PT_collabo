plugins {
    id("com.android.library")
}

// 폰 앱과 워치 앱이 함께 쓰는 것: 주고받는 말(Word), 언제 말할지(Beat), 무엇을 보일지(Watch). 안드로이드를 거의 모르는 코드라 컴퓨터에서 시험한다
android {
    namespace = "kr.nationalgym.pt.link"
    compileSdk = 36
    defaultConfig { minSdk = 29 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")           // 컴퓨터의 시험에서 폰에 들어 있는 org.json 을 대신한다
}
