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
        minSdk = 30                                 // Wear OS 3: 갤럭시워치4 부터
        targetSdk = 36
        versionCode = 1_000_000 + num
        versionName = ver
    }

    // 폰 앱과 같은 열쇠. 저장소에는 없고, 만드는 컴퓨터의 환경 변수로만 받는다(app/build.gradle.kts 와 같다)
    val key = System.getenv("NGPT_KEYSTORE")
    if (!key.isNullOrEmpty()) signingConfigs.create("upload") {
        storeFile = file(key)
        storePassword = System.getenv("NGPT_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("NGPT_KEY_ALIAS")
        keyPassword = System.getenv("NGPT_KEY_PASSWORD") ?: System.getenv("NGPT_KEYSTORE_PASSWORD")
    }

    buildTypes {
        // 시험판도 정식판과 똑같이 줄이고 다듬는다. 에뮬레이터 시험이 스토어에 올라갈 코드를 시험한 것이 되도록
        debug {
            applicationIdSuffix = ".trial"
            versionNameSuffix = "-trial"
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "rules.pro")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "rules.pro")
            signingConfig = signingConfigs.findByName("upload")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint {
        abortOnError = true
        checkReleaseBuilds = false
        warningsAsErrors = false
        disable += setOf(
            "SetTextI18n", "HardcodedText",                                     // 한국어 하나만 쓴다
            "GradleDependency", "AndroidGradlePluginVersion", "OldTargetApi",   // 판은 사람이 정해서 올린다
            "StaticFieldLeak", "UseKtx"
        )
    }
    packaging { resources.excludes += setOf("META-INF/**", "kotlin/**", "DebugProbesKt.bin") }
}

dependencies {
    implementation(project(":link"))                                            // 폰과 주고받는 말, 무엇을 보일지
    implementation("androidx.core:core:1.17.0")
    implementation("androidx.activity:activity:1.12.4")                         // 어두운 화면(AmbientLifecycleObserver)이 화면의 때를 알아야 한다
    implementation("com.google.android.gms:play-services-wearable:20.0.1")      // 폰의 말을 듣는 길
    implementation("androidx.wear:wear:1.4.0")                                  // 어두운 화면(항상 켜진 화면)
    implementation("androidx.wear:wear-ongoing:1.1.1")                          // 시계 화면의 표시
    implementation("androidx.wear:wear-phone-interactions:1.1.1")               // 폰 알림이 두 번 오지 않게
}
