// The wrapper is not committed (no binary in git); the CI job runs `gradle assembleDebug`
// with the Gradle version pinned in .github/workflows/android.yml.
plugins {
    id("com.android.application") version "8.5.2" apply false
}
