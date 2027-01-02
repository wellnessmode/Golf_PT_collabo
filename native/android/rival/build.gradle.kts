plugins {
    id("com.android.application")
}

// 시험에만 쓰는 앱: 수업 중에 다른 앱이 마이크를 쓰는 일을 흉내 낸다. 폰에 깔 것이 아니다.
android {
    namespace = "kr.nationalgym.pt.rival"
    compileSdk = 36
    defaultConfig {
        applicationId = "kr.nationalgym.pt.rival"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
