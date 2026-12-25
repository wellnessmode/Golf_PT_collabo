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
        debug {
            applicationIdSuffix = ".trial"          // 시험판은 정식판과 나란히 깔린다
            versionNameSuffix = "-trial"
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
        // 한 가지 언어만 쓰는 앱이라 글을 코드에 두었다. 나머지는 까닭이 있어 고른 것이다(README)
        disable += setOf("SetTextI18n", "HardcodedText", "GradleDependency", "AndroidGradlePluginVersion", "OldTargetApi")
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
    testImplementation("junit:junit:4.13.2")
}
