# Pharmamate Mobile App Guide (Capacitor)

## Ready to build your Android `.apk` (No Android Studio needed!)
This repo includes **`.github/workflows/build-android-apk.yml`**, which compiles your real **`pharmamate-debug.apk`** in the cloud using GitHub Actions.

### 3 quick steps to get your APK
1. **Register the Android app in Firebase** (needed for native Google Sign-In & push alerts):
   - Open your **Pharmamate** Firebase Console → **`+ Add app`** → **Android**.
   - Package name: **`com.Xenox.Pharmamate`**
   - Download **`google-services.json`**.
   - Either place it at **`android/app/google-services.json`** in your repo OR add its full contents as a GitHub repo secret named **`GOOGLE_SERVICES_JSON`** (**GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**).
2. **Run the cloud APK builder:**
   - Push these changes to GitHub.
   - Open your GitHub repo → **`Actions`** tab → **`Build Android APK`** → **`Run workflow`**.
3. **Download your APK:**
   - When the build turns green (~3 minutes), scroll down to **Artifacts** and download **`pharmamate-debug-apk`**.
   - Unzip it to get **`pharmamate-debug.apk`** — share it straight from your site or install it on your Android phone!

> **Tip for Google Sign-In inside the APK:** In Firebase Console → **Project settings → Your apps → Android**, also add your **SHA-1** and **SHA-256** signing fingerprints (for debug APKs, Android's default debug keystore SHA-1 is used; for Google Play releases, copy it from Google Play Console → App integrity).

## What's already wired up inside the app
- **`@capacitor-firebase/authentication`** — Opens the native Google account picker on Android/iOS (no WebView popup block).
- **`@capacitor/local-notifications`** — Schedules exact, offline daily medicine alarms right on the phone.
- **`@capacitor/push-notifications`** — Registers devices for real-time pharmacist/patient message & refill alerts via Firebase Cloud Messaging (FCM).
- **Live Render updates** — Loads `https://pharmamate-yon4.onrender.com`, so UI/feature updates appear inside the APK without rebuilding.

## Direct web download: Android vs iPhone
- **Android (`.apk`): Yes.** Host it free on your site for pilot testing (users tap past Android's *"Install unknown apps"* warning).
- **iPhone (iOS): No.** Apple blocks `.ipa` web downloads. iPhone users tap **Share → Add to Home Screen** in Safari for free until you publish via **TestFlight / Apple App Store** ($99/yr).

## Optional: Build locally with Android Studio
```bash
npm install
npm run build
npx cap sync android
npx cap open android
```
Then click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
