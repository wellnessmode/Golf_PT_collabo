plugins {
    id("com.android.application")
}

val ver = providers.gradleProperty("ngpt.version").get()
// 스토어에 올릴 때마다 커져야 하는 번호. 올리는 쪽에서 NGPT_BUILD 로 정해 줄 수 있다
val num = (System.getenv("NGPT_BUILD") ?: providers.gradleProperty("ngpt.build").get()).toInt()

android {
    namespace = "kr.nationalgym.pt"
    compileSdk = 36

    defaultConfig {
        applicationId = "kr.nationalgym.pt"
        minSdk = 29
        targetSdk = 36
        versionCode = num
        versionName = ver
    }

    // 스토어에 올릴 서명 열쇠는 저장소에 없다. 만드는 컴퓨터의 환경 변수로만 받는다(없으면 서명하지 않은 채로 만든다).
    val key = System.getenv("NGPT_KEYSTORE")
    if (!key.isNullOrEmpty()) signingConfigs.create("upload") {
        storeFile = file(key)
        storePassword = System.getenv("NGPT_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("NGPT_KEY_ALIAS")
        keyPassword = System.getenv("NGPT_KEY_PASSWORD") ?: System.getenv("NGPT_KEYSTORE_PASSWORD")
    }

    buildTypes {
        // 시험판. 이름과 자리만 다르고 정식판과 똑같이 줄이고 다듬어 만든다. 그래야 에뮬레이터 시험이 스토어에 올라갈 코드를 시험한 것이 된다.
        // 실제 폰에도 까는 것이라 디버거가 붙을 수 없게 한다(붙을 수 있으면 USB 로 폰 속 녹음을 꺼낼 수 있다).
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

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint {
        abortOnError = true
        checkReleaseBuilds = false                  // 검사는 작업 흐름이 따로 부른다(lintRelease)
        warningsAsErrors = false
        // 까닭이 있어 그대로 두는 것들
        disable += setOf(
            "SetTextI18n", "HardcodedText",                                     // 한국어 하나만 쓴다
            "GradleDependency", "AndroidGradlePluginVersion", "OldTargetApi",   // 판은 사람이 정해서 올린다
            "LockedOrientationActivity", "DiscouragedApi",                      // 웹 앱이 세로 화면용이다. 큰 화면에서는 시스템이 알아서 무시한다
            "StaticFieldLeak",                                                  // 앱 전체의 Context 만 쥐고 있다
            "RequiresFeature",                                                  // 웹뷰를 만들 때 한 번에 확인한다(MainActivity.build)
            "SwitchIntDef", "UsableSpace"
        )
    }
    packaging { resources.excludes += setOf("META-INF/**", "kotlin/**", "DebugProbesKt.bin") }
}

/** 두 앱이 함께 쓰는 다리(native/shared/bridge.js)를 앱 안에 넣는다. 복사본을 따로 두면 어긋날 수 있어 만들 때마다 가져온다 */
abstract class CopyBridge : DefaultTask() {
    @get:InputFile @get:PathSensitive(PathSensitivity.NONE) abstract val from: RegularFileProperty
    @get:OutputDirectory abstract val out: DirectoryProperty
    @TaskAction fun copy() { from.get().asFile.copyTo(out.get().file("bridge.js").asFile, overwrite = true) }
}

androidComponents {
    onVariants { v ->
        val t = tasks.register<CopyBridge>("copyBridge" + v.name.replaceFirstChar { it.uppercase() }) { from.set(rootProject.layout.projectDirectory.file("../shared/bridge.js")) }
        v.sources.assets?.addGeneratedSourceDirectory(t, CopyBridge::out)
    }
}

dependencies {
    implementation("androidx.core:core:1.17.0")            // 알림 · 파일 공유 · 화면 여백을 안드로이드 판마다 같게
    implementation("androidx.webkit:webkit:1.15.0")        // 다리(addWebMessageListener, addDocumentStartJavaScript)
    implementation(project(":link"))                       // 워치와 주고받는 말
    implementation("com.google.android.gms:play-services-wearable:20.0.1")       // 워치로 보내는 길
    implementation("androidx.wear:wear-remote-interactions:1.2.0")               // 녹음을 켤 때 워치의 화면을 연다
    implementation("com.google.guava:listenablefuture:1.0")                      // 위의 것이 돌려주는 값의 형
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")           // 컴퓨터의 시험에서 폰에 들어 있는 org.json 을 대신한다
}
