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
        versionCode = 10
        versionName = "1.9"
    }

    signingConfigs {
        // A real key is only ever injected by CI from repository secrets; nothing is committed here.
        // Without it a release APK is unsigned and `assembleRelease` is not part of the default build.
        create("school") {
            val store = System.getenv("VCLASS_KEYSTORE_PATH")
            if (store != null && store.isNotEmpty()) {
                storeFile = file(store)
                storePassword = System.getenv("VCLASS_STORE_PASSWORD")
                keyAlias = System.getenv("VCLASS_KEY_ALIAS")
                keyPassword = System.getenv("VCLASS_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            val store = System.getenv("VCLASS_KEYSTORE_PATH")
            if (store != null && store.isNotEmpty()) {
                signingConfig = signingConfigs.getByName("school")
            }
        }
    }

    buildFeatures {
        buildConfig = true // the chooser shows its own version, and debug-only WebView inspection
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
    }
}
