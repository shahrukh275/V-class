plugins {
    id("com.android.application")
}

// The app is a shell around the classroom the school already runs on its own server: no AndroidX,
// no analytics, no Google Play services, no network calls of its own. One Activity, one WebView.
android {
    namespace = "dev.vclass.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "dev.vclass.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            // debug signing is enough for a school installing an APK by hand; see apps/android/README.md
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
    }
}
