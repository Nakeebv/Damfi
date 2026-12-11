# Native Platforms — iOS and Android

## 1. What exists in the repository

**No native projects exist.** There is no `ios/`, `android/`, `capacitor.config.*`, React Native, Flutter, Swift or Kotlin source tree. The product ships as a Next.js web application plus an installable PWA (manifest, service worker, maskable icons).

## 2. Environment capability

| Tool | Present | Note |
| --- | --- | --- |
| `xcodebuild` | Binary present | No Xcode project to build |
| `gradle` | Binary present | No Android project; Java runtime is not installed |
| Android SDK / `adb` / `sdkmanager` | Not present | APK build impossible in this environment |
| Capacitor / React Native | Not installed | No wrapper project |

Therefore:

- **iOS native:** **BLOCKED** — no project and no verified simulator build.
- **Android APK:** **BLOCKED** — no project, no SDK, no Java runtime.
- **PWA installation:** **PASS** — installable on Android/iOS browsers; this is not a native app and must not be reported as one.

## 3. Minimum viable architecture

### Option A — Capacitor wrapper (recommended for speed)

Keeps the Next.js web app as the product surface and adds genuine native shells:

1. Add `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, `@capacitor/android`.
2. `capacitor.config.ts` points `server.url` at the hosted HTTPS origin (or a static export if the product is fully client-rendered).
3. Add native plugins for secure storage (session token), biometrics, haptics and share.
4. Build:
   - Android: Android Studio + SDK 35 + JDK 17 → `./gradlew assembleRelease` (signed APK/AAB).
   - iOS: Xcode + an Apple developer team → archive and TestFlight.
5. Verify on real devices: safe areas, status bar, back gesture, keyboard, deep links, push.

Limitations: it is a web view, so native feel and performance depend on the web app; App Store review requires more than a wrapped website for some categories. This must be a deliberate product decision, not a silent substitute.

### Option B — React Native / Expo

A true native UI sharing the same tokens and API contracts, but a second component implementation. Recommended only if native performance, offline, or platform integrations are core to the roadmap.

### Option C — fully native (SwiftUI / Compose)

Highest fidelity, highest cost. Share the design tokens and API contracts, not the React components.

## 4. What would be required to claim native PASS

- A committed native project.
- A reproducible build on this machine or CI.
- Screenshots from the native runtime (not browser emulation).
- Device-level verification of navigation, keyboard, safe areas and accessibility.
- A signed artifact (APK/AAB/IPA) with a build log.

None of these are present, so the final report classifies native delivery as **BLOCKED**, not PASS.
