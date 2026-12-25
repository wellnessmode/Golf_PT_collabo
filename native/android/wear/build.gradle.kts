plugins {
    id("com.android.application")
}

val ver = providers.gradleProperty("ngpt.version").get()
val num = (System.getenv("NGPT_BUILD") ?: providers.gradleProperty("ngpt.build").get()).toInt()

android {
    namespace = "kr.nationalgym.pt.wear"
    compileSdk = 36

    defaultConfig {
        // 폰 앱과 이름과 서명이 같아야 워치와 폰이 서로 말할 수 있다. 번호는 스토어에서 겹치면 안 되어 따로 매긴다.
        applicationId = "kr.nationalgym.pt"
        minSdk = 30
        targetSdk = 36
        versionCode = 1_000_000 + num
        versionName = ver
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".trial"
            versionNameSuffix = "-trial"
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
