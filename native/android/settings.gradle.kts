pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ngpt-android"

include(":app")      // 갤럭시 폰 앱
include(":wear")     // 갤럭시워치 앱
include(":link")     // 두 앱이 함께 쓰는 말과 시계
include(":rival")    // 시험에만 쓰는 '다른 녹음 앱'. 폰에 까는 묶음에는 들어가지 않는다
